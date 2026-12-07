// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice Fixed supply demonstration units. No conversion or redemption rights.
contract DemoAsset is ERC20 {
    constructor(address initialHolder) ERC20("Fundora Demo Units", "FDO-DEMO") {
        _mint(initialHolder, 10_000_000 * 10 ** decimals());
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }
}
