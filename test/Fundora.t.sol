// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Fundora, ITapeOut} from "../contracts/Fundora.sol";
import {DemoAsset} from "../contracts/DemoAsset.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";

interface Vm {
    function prank(address sender) external;
    function warp(uint256 timestamp) external;
    function etch(address target, bytes calldata bytecode) external;
    function expectRevert(bytes4 selector) external;
    function mockCall(address target, bytes calldata data, bytes calldata returnData) external;
}

contract LocalAnd is ITapeOut {
    function eval(uint256 id, bytes calldata data) external pure returns (bytes memory) {
        require(id == 1 && data.length == 1);
        return abi.encodePacked(data[0] == 0x03 ? bytes1(0x01) : bytes1(0x00));
    }
}

contract FeeAsset is DemoAsset {
    constructor(address initialHolder) DemoAsset(initialHolder) {}

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            super._update(from, address(0), 1);
            super._update(from, to, value - 1);
        } else {
            super._update(from, to, value);
        }
    }
}

abstract contract FundoraFixture {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address internal constant merchant = address(0xA1);
    address internal constant customer = address(0xB2);
    address internal constant resolver = address(0xC3);
    address internal constant stranger = address(0xD4);
    uint128 internal constant total = 100_000 * 1e6;
    uint128 internal constant upfront = 40_000 * 1e6;
    uint128 internal constant held = total - upfront;
    DemoAsset internal asset;
    Fundora internal vault;

    function initialize() internal {
        asset = new DemoAsset(customer);
        vault = new Fundora(asset);
    }

    function newOrder(uint128 amount, uint128 advance) internal returns (uint256 id) {
        vm.prank(merchant);
        return vault.create(
            Fundora.Terms(
                customer,
                resolver,
                amount,
                advance,
                uint64(block.timestamp + 1 days),
                1 days,
                "Custom outfit",
                "Agree the fit at collection"
            )
        );
    }

    function fundOrder(uint256 id, uint256 amount) internal {
        bytes32 commitment = vault.getOrder(id).termsHash;
        vm.prank(customer);
        asset.approve(address(vault), amount);
        vm.prank(customer);
        vault.accept(id, commitment);
        vm.prank(customer);
        vault.fund(id, commitment);
    }

    function closeAs(uint256 id, Fundora.Action action, address actor) internal {
        bytes32 commitment = vault.actionCommitment(id, action);
        vm.prank(actor);
        vault.execute(id, action, commitment);
    }

    function assertAccounting(
        uint256 id,
        uint256 fundedAmount,
        uint256 released,
        uint256 settled,
        uint256 refunded,
        uint256 protectedAmount
    ) internal view {
        Fundora.Order memory order = vault.getOrder(id);
        require(
            order.released == released && order.settled == settled && order.refunded == refunded, "accounting fields"
        );
        require(vault.protectedBalance(id) == protectedAmount, "order liability");
        require(released + settled + refunded + protectedAmount == fundedAmount, "order conservation");
        require(asset.balanceOf(address(vault)) == vault.liability(), "vault solvency");
    }

    function funded() internal returns (uint256 id) {
        id = newOrder(total, upfront);
        fundOrder(id, total);
        assertAccounting(id, total, upfront, 0, 0, held);
    }

    function delivered(uint256 id) internal {
        vm.prank(merchant);
        vault.submitDelivery(id);
    }

    function outcomes() internal {
        uint256 paid = funded();
        uint256 returned = funded();
        delivered(paid);
        closeAs(paid, Fundora.Action.AcceptDelivery, customer);
        assertAccounting(paid, total, upfront, held, 0, 0);
        assertAccounting(returned, total, upfront, 0, 0, held);
        closeAs(returned, Fundora.Action.MerchantCancel, merchant);
        assertAccounting(returned, total, upfront, 0, held, 0);
        require(asset.balanceOf(merchant) == total + upfront, "merchant balance");
    }
}

contract FundoraTest is FundoraFixture {
    function setUp() external {
        initialize();
        vm.etch(vault.CEREBR(), address(new LocalAnd()).code);
    }

    function testBothOutcomesAndIsolation() external {
        outcomes();
    }

    function testZeroAmountsAndEmptyProtectedBalance() external {
        vm.expectRevert(Fundora.InvalidTerms.selector);
        newOrder(1, 1);
        vm.expectRevert(Fundora.InvalidTerms.selector);
        newOrder(1, 0);
        vm.expectRevert(Fundora.InvalidTerms.selector);
        newOrder(0, 0);
    }

    function testTermsMismatchAndSecondAcceptance() external {
        uint256 id = newOrder(total, upfront);
        bytes32 commitment = vault.getOrder(id).termsHash;
        vm.prank(customer);
        vm.expectRevert(Fundora.TermsMismatch.selector);
        vault.accept(id, bytes32(uint256(7)));
        vm.prank(customer);
        vault.accept(id, commitment);
        vm.prank(customer);
        vm.expectRevert(Fundora.InvalidState.selector);
        vault.accept(id, commitment);
    }

    function testFundingOnlyByCustomerAndOnlyOnce() external {
        uint256 id = funded();
        bytes32 commitment = vault.getOrder(id).termsHash;
        vm.prank(stranger);
        vm.expectRevert(Fundora.NotAuthorized.selector);
        vault.fund(id, commitment);
        vm.prank(customer);
        vm.expectRevert(Fundora.InvalidState.selector);
        vault.fund(id, commitment);
        assertAccounting(id, total, upfront, 0, 0, held);
    }

    function testPrematureSettlement() external {
        uint256 id = funded();
        bytes32 commitment = vault.actionCommitment(id, Fundora.Action.AcceptDelivery);
        vm.prank(merchant);
        vm.expectRevert(Fundora.NotAuthorized.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, commitment);
        vm.prank(customer);
        vm.expectRevert(Fundora.InvalidState.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, commitment);
        assertAccounting(id, total, upfront, 0, 0, held);
    }

    function testUnauthorizedApprovalAndRefund() external {
        uint256 id = funded();
        delivered(id);
        bytes32 pay = vault.actionCommitment(id, Fundora.Action.AcceptDelivery);
        bytes32 refund = vault.actionCommitment(id, Fundora.Action.MerchantCancel);
        vm.prank(stranger);
        vm.expectRevert(Fundora.NotAuthorized.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, pay);
        vm.prank(stranger);
        vm.expectRevert(Fundora.NotAuthorized.selector);
        vault.execute(id, Fundora.Action.MerchantCancel, refund);
        assertAccounting(id, total, upfront, 0, 0, held);
    }

    function testPrematureCancellationAndReviewBoundary() external {
        uint256 id = funded();
        Fundora.Terms memory terms = vault.getOrder(id).terms;
        uint256 end = uint256(terms.deadline) + terms.reviewPeriod;
        vm.warp(terms.deadline);
        delivered(id);
        bytes32 refund = vault.actionCommitment(id, Fundora.Action.ExpiredRefund);
        vm.warp(end - 1);
        vm.prank(customer);
        vm.expectRevert(Fundora.WindowOpen.selector);
        vault.execute(id, Fundora.Action.ExpiredRefund, refund);
        vm.warp(end);
        bytes32 pay = vault.actionCommitment(id, Fundora.Action.AcceptDelivery);
        vm.prank(customer);
        vm.expectRevert(Fundora.InvalidState.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, pay);
        closeAs(id, Fundora.Action.ExpiredRefund, customer);
        assertAccounting(id, total, upfront, 0, held, 0);
    }

    function testLateDeliveryCannotResetRefundClock() external {
        uint256 id = funded();
        vm.warp(vault.getOrder(id).terms.deadline + 1);
        vm.prank(merchant);
        vm.expectRevert(Fundora.WindowClosed.selector);
        vault.submitDelivery(id);
    }

    function testDuplicateSettlementAndReplay() external {
        uint256 id = funded();
        delivered(id);
        bytes32 old = vault.actionCommitment(id, Fundora.Action.AcceptDelivery);
        closeAs(id, Fundora.Action.AcceptDelivery, customer);
        bytes32 latest = vault.actionCommitment(id, Fundora.Action.AcceptDelivery);
        vm.prank(customer);
        vm.expectRevert(Fundora.ActionMismatch.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, old);
        vm.prank(customer);
        vm.expectRevert(Fundora.InvalidState.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, latest);
        assertAccounting(id, total, upfront, held, 0, 0);
    }

    function testDuplicateRefundAndSettlementAfterCancellation() external {
        uint256 id = funded();
        delivered(id);
        closeAs(id, Fundora.Action.MerchantCancel, merchant);
        bytes32 refund = vault.actionCommitment(id, Fundora.Action.MerchantCancel);
        bytes32 pay = vault.actionCommitment(id, Fundora.Action.AcceptDelivery);
        vm.prank(merchant);
        vm.expectRevert(Fundora.InvalidState.selector);
        vault.execute(id, Fundora.Action.MerchantCancel, refund);
        vm.prank(customer);
        vm.expectRevert(Fundora.InvalidState.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, pay);
        assertAccounting(id, total, upfront, 0, held, 0);
    }

    function testCrossOrderAuthorizationAndActionBinding() external {
        uint256 first = funded();
        uint256 second = funded();
        delivered(first);
        delivered(second);
        bytes32 commitment = vault.actionCommitment(first, Fundora.Action.AcceptDelivery);
        vm.prank(customer);
        vm.expectRevert(Fundora.ActionMismatch.selector);
        vault.execute(second, Fundora.Action.AcceptDelivery, commitment);
        vm.prank(merchant);
        vm.expectRevert(Fundora.ActionMismatch.selector);
        vault.execute(first, Fundora.Action.MerchantCancel, commitment);
        assertAccounting(first, total, upfront, 0, 0, held);
        assertAccounting(second, total, upfront, 0, 0, held);
    }

    function testAlteredCommitmentAndRejectedTapeOutResult() external {
        uint256 id = funded();
        delivered(id);
        bytes32 expected = vault.actionCommitment(id, Fundora.Action.AcceptDelivery);
        vm.prank(customer);
        vm.expectRevert(Fundora.ActionMismatch.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, expected ^ bytes32(uint256(1)));
        vm.mockCall(vault.CEREBR(), abi.encodeCall(ITapeOut.eval, (1, bytes(hex"03"))), abi.encode(bytes(hex"00")));
        vm.prank(customer);
        vm.expectRevert(Fundora.CircuitRejected.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, expected);
        assertAccounting(id, total, upfront, 0, 0, held);
    }

    function testDisputedFundsWaitForResolverAndHaveTimeout() external {
        uint256 id = funded();
        delivered(id);
        vm.prank(customer);
        vault.dispute(id);
        uint64 resolveBy = vault.getOrder(id).resolveBy;
        bytes32 release = vault.actionCommitment(id, Fundora.Action.AcceptDelivery);
        vm.prank(customer);
        vm.expectRevert(Fundora.InvalidState.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, release);
        assertAccounting(id, total, upfront, 0, 0, held);
        vm.warp(resolveBy);
        closeAs(id, Fundora.Action.ExpiredRefund, customer);
        assertAccounting(id, total, upfront, 0, held, 0);
    }

    function testResolverCanOnlyPayFixedRecipient() external {
        uint256 id = funded();
        vm.prank(merchant);
        vault.dispute(id);
        closeAs(id, Fundora.Action.ResolveForMerchant, resolver);
        require(asset.balanceOf(merchant) == total, "resolver recipient");
        assertAccounting(id, total, upfront, held, 0, 0);
    }

    function testFeeAssetCannotLeavePartiallyFundedOrder() external {
        asset = new FeeAsset(customer);
        vault = new Fundora(asset);
        uint256 id = newOrder(total, upfront);
        bytes32 terms = vault.getOrder(id).termsHash;
        vm.prank(customer);
        vault.accept(id, terms);
        vm.prank(customer);
        asset.approve(address(vault), total);
        vm.prank(customer);
        vm.expectRevert(Fundora.UnsupportedAsset.selector);
        vault.fund(id, terms);
        assertAccounting(id, 0, 0, 0, 0, 0);
        require(vault.getOrder(id).status == Fundora.Status.Accepted, "funding atomicity");
    }

    function testFuzzExactIntegerAccounting(uint128 seed, uint128 split) external {
        uint128 amount = uint128(2 + uint256(seed) % (100_000 * 1e6));
        uint128 advance = uint128(1 + uint256(split) % (amount - 1));
        uint256 id = newOrder(amount, advance);
        fundOrder(id, amount);
        assertAccounting(id, amount, advance, 0, 0, amount - advance);
        closeAs(id, Fundora.Action.MerchantCancel, merchant);
        assertAccounting(id, amount, advance, 0, amount - advance, 0);
    }
}

contract TapeOutForkTest is FundoraFixture {
    function testForkAuthenticCircuitAndBothOutcomes() external {
        require(block.chainid == 196, "run on the X Layer fork");
        initialize();
        for (uint8 input = 0; input < 4; ++input) {
            bytes memory result = ITapeOut(vault.CEREBR()).eval(1, abi.encodePacked(input));
            require(result.length == 1 && result[0] == (input == 3 ? bytes1(0x01) : bytes1(0x00)), "live truth table");
        }
        outcomes();
    }

    function testForkWrongActorAndReplay() external {
        require(block.chainid == 196, "run on the X Layer fork");
        initialize();
        uint256 id = funded();
        delivered(id);
        bytes32 expected = vault.actionCommitment(id, Fundora.Action.AcceptDelivery);
        vm.prank(stranger);
        vm.expectRevert(Fundora.NotAuthorized.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, expected);
        closeAs(id, Fundora.Action.AcceptDelivery, customer);
        vm.prank(customer);
        vm.expectRevert(Fundora.ActionMismatch.selector);
        vault.execute(id, Fundora.Action.AcceptDelivery, expected);
        assertAccounting(id, total, upfront, held, 0, 0);
    }
}
