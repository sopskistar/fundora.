// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface ITapeOut {
    function eval(uint256 id, bytes calldata input) external view returns (bytes memory);
}

/// @notice Fixed-asset protected orders with direct wallet authorization and no administrative custody.
contract Fundora is ReentrancyGuard {
    using SafeERC20 for IERC20;

    address public constant CEREBR = 0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF;
    uint256 public constant CIRCUIT_ID = 1;
    uint64 public constant RESOLUTION_PERIOD = 7 days;

    enum Status {
        None,
        Created,
        Accepted,
        Funded,
        DeliverySubmitted,
        Disputed,
        Completed,
        Cancelled
    }
    enum Action {
        AcceptDelivery,
        MerchantCancel,
        ResolveForMerchant,
        ResolveForCustomer,
        ExpiredRefund
    }

    struct Terms {
        address customer;
        address resolver;
        uint128 total;
        uint128 upfront;
        uint64 deadline;
        uint64 reviewPeriod;
        string service;
        string acceptance;
    }

    struct Order {
        address merchant;
        Terms terms;
        bytes32 termsHash;
        uint128 released;
        uint128 settled;
        uint128 refunded;
        uint64 resolveBy;
        Status status;
    }

    IERC20 public immutable asset;
    uint8 public immutable decimals;
    uint256 public orderCount;
    uint256 public liability;
    mapping(uint256 => Order) private orders;

    error InvalidTerms();
    error UnknownOrder();
    error InvalidState();
    error NotAuthorized();
    error TermsMismatch();
    error ActionMismatch();
    error WindowClosed();
    error WindowOpen();
    error CircuitRejected();
    error UnsupportedAsset();

    event OrderCreated(uint256 indexed id, address indexed merchant, address indexed customer, bytes32 termsHash);
    event TermsAccepted(uint256 indexed id, bytes32 termsHash);
    event OrderFunded(uint256 indexed id, uint256 total, uint256 released, uint256 protectedAmount);
    event DeliverySubmitted(uint256 indexed id);
    event DisputeOpened(uint256 indexed id, address indexed actor, uint64 resolveBy);
    event TapeOutDecision(uint256 indexed id, bytes32 indexed commitment, Action action, uint8 input, bytes1 output);
    event OrderClosed(uint256 indexed id, Action indexed action, address indexed recipient, uint256 amount);

    constructor(IERC20Metadata token) {
        if (address(token).code.length == 0) revert UnsupportedAsset();
        uint8 precision = token.decimals();
        if (precision > 18) revert UnsupportedAsset();
        asset = IERC20(address(token));
        decimals = precision;
    }

    function create(Terms calldata terms) external nonReentrant returns (uint256 id) {
        if (
            terms.customer == address(0) || terms.customer == msg.sender || terms.customer == address(this)
                || terms.resolver == terms.customer || terms.resolver == msg.sender || terms.resolver == address(this)
                || terms.upfront == 0 || terms.upfront >= terms.total || terms.deadline <= block.timestamp
                || terms.reviewPeriod < 60 || terms.reviewPeriod > 30 days || bytes(terms.service).length == 0
                || bytes(terms.service).length > 280 || bytes(terms.acceptance).length == 0
                || bytes(terms.acceptance).length > 560
        ) revert InvalidTerms();

        id = ++orderCount;
        bytes32 commitment = keccak256(abi.encode(block.chainid, address(this), address(asset), id, msg.sender, terms));
        Order storage order = orders[id];
        order.merchant = msg.sender;
        order.terms = terms;
        order.termsHash = commitment;
        order.status = Status.Created;
        emit OrderCreated(id, msg.sender, terms.customer, commitment);
    }

    function getOrder(uint256 id) external view returns (Order memory) {
        return _order(id);
    }

    function protectedBalance(uint256 id) public view returns (uint256) {
        Order storage order = _order(id);
        if (!_active(order.status)) return 0;
        return order.terms.total - order.released - order.settled - order.refunded;
    }

    function accept(uint256 id, bytes32 expectedTerms) external nonReentrant {
        Order storage order = _order(id);
        if (msg.sender != order.terms.customer) revert NotAuthorized();
        if (order.status != Status.Created) revert InvalidState();
        if (block.timestamp >= order.terms.deadline) revert WindowClosed();
        if (expectedTerms != order.termsHash) revert TermsMismatch();
        order.status = Status.Accepted;
        emit TermsAccepted(id, expectedTerms);
    }

    function fund(uint256 id, bytes32 expectedTerms) external nonReentrant {
        Order storage order = _order(id);
        if (msg.sender != order.terms.customer) revert NotAuthorized();
        if (order.status != Status.Accepted) revert InvalidState();
        if (block.timestamp >= order.terms.deadline) revert WindowClosed();
        if (expectedTerms != order.termsHash) revert TermsMismatch();

        uint256 total = order.terms.total;
        uint256 upfront = order.terms.upfront;
        order.status = Status.Funded;
        order.released = order.terms.upfront;
        liability += total - upfront;
        _transferExact(msg.sender, address(this), total);
        _transferExact(address(this), order.merchant, upfront);
        emit OrderFunded(id, total, upfront, total - upfront);
    }

    function submitDelivery(uint256 id) external nonReentrant {
        Order storage order = _order(id);
        if (msg.sender != order.merchant) revert NotAuthorized();
        if (order.status != Status.Funded) revert InvalidState();
        if (block.timestamp > order.terms.deadline) revert WindowClosed();
        order.status = Status.DeliverySubmitted;
        emit DeliverySubmitted(id);
    }

    function dispute(uint256 id) external nonReentrant {
        Order storage order = _order(id);
        if (msg.sender != order.terms.customer && msg.sender != order.merchant) revert NotAuthorized();
        if (
            order.terms.resolver == address(0)
                || (order.status != Status.Funded && order.status != Status.DeliverySubmitted)
        ) {
            revert InvalidState();
        }
        if (block.timestamp >= _reviewEnds(order)) revert WindowClosed();
        order.status = Status.Disputed;
        order.resolveBy = uint64(block.timestamp) + RESOLUTION_PERIOD;
        emit DisputeOpened(id, msg.sender, order.resolveBy);
    }

    function actionCommitment(uint256 id, Action action) external view returns (bytes32) {
        return _commitment(id, action, _order(id));
    }

    /// @notice The signed transaction names a single action and commitment. The circuit receives derived pins only.
    function execute(uint256 id, Action action, bytes32 expectedAction) external nonReentrant {
        Order storage order = _order(id);
        bytes32 commitment = _commitment(id, action, order);
        if (commitment != expectedAction) revert ActionMismatch();
        (bool actor, bool eligible) = _policy(order, action);

        if (action == Action.ExpiredRefund) {
            if (!actor) revert NotAuthorized();
            if (!eligible) revert WindowOpen();
        } else {
            uint8 input = (actor ? 1 : 0) | (eligible ? 2 : 0);
            (bool success, bytes memory result) =
                CEREBR.staticcall{gas: 100_000}(abi.encodeCall(ITapeOut.eval, (CIRCUIT_ID, abi.encodePacked(input))));
            // Independent checks prevent a processor upgrade from granting unauthorized access.
            if (!actor) revert NotAuthorized();
            if (!eligible) revert InvalidState();
            if (!success || keccak256(result) != keccak256(abi.encode(bytes(hex"01")))) revert CircuitRejected();
            emit TapeOutDecision(id, commitment, action, input, 0x01);
        }

        uint128 amount = order.terms.total - order.terms.upfront;
        bool settle = action == Action.AcceptDelivery || action == Action.ResolveForMerchant;
        address recipient = settle ? order.merchant : order.terms.customer;
        if (settle) {
            order.settled = amount;
            order.status = Status.Completed;
        } else {
            order.refunded = amount;
            order.status = Status.Cancelled;
        }
        liability -= amount;
        _transferExact(address(this), recipient, amount);
        emit OrderClosed(id, action, recipient, amount);
    }

    function _policy(Order storage order, Action action) private view returns (bool actor, bool eligible) {
        Status status = order.status;
        if (action == Action.AcceptDelivery) {
            return (
                msg.sender == order.terms.customer,
                status == Status.DeliverySubmitted && block.timestamp < _reviewEnds(order)
            );
        }
        if (action == Action.MerchantCancel) {
            return (msg.sender == order.merchant, status == Status.Funded || status == Status.DeliverySubmitted);
        }
        if (action == Action.ExpiredRefund) {
            bool matured =
                status == Status.Disputed ? block.timestamp >= order.resolveBy : block.timestamp >= _reviewEnds(order);
            return (msg.sender == order.terms.customer, _active(status) && matured);
        }
        return (msg.sender == order.terms.resolver, status == Status.Disputed && block.timestamp < order.resolveBy);
    }

    function _commitment(uint256 id, Action action, Order storage order) private view returns (bytes32) {
        bool settle = action == Action.AcceptDelivery || action == Action.ResolveForMerchant;
        return keccak256(
            abi.encode(
                block.chainid,
                address(this),
                id,
                order.termsHash,
                action,
                order.status,
                order.resolveBy,
                settle ? order.merchant : order.terms.customer,
                order.terms.total - order.terms.upfront
            )
        );
    }

    function _active(Status status) private pure returns (bool) {
        return status == Status.Funded || status == Status.DeliverySubmitted || status == Status.Disputed;
    }

    function _reviewEnds(Order storage order) private view returns (uint256) {
        return uint256(order.terms.deadline) + order.terms.reviewPeriod;
    }

    function _order(uint256 id) private view returns (Order storage order) {
        order = orders[id];
        if (order.status == Status.None) revert UnknownOrder();
    }

    function _transferExact(address from, address to, uint256 amount) private {
        uint256 source = asset.balanceOf(from);
        uint256 destination = asset.balanceOf(to);
        if (from == address(this)) asset.safeTransfer(to, amount);
        else asset.safeTransferFrom(from, to, amount);
        if (asset.balanceOf(from) + amount != source || asset.balanceOf(to) != destination + amount) {
            revert UnsupportedAsset();
        }
    }
}
