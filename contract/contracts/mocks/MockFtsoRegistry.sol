// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract MockFtsoRegistry {
    uint256 private _price = 2000; // $0.02000 with 5 decimals
    uint256 private _decimals = 5;

    function setPrice(uint256 price) external {
        _price = price;
    }

    function setDecimals(uint256 decimals) external {
        _decimals = decimals;
    }

    function getCurrentPriceWithDecimals(string calldata)
        external
        view
        returns (uint256, uint256, uint256)
    {
        return (_price, block.timestamp, _decimals);
    }
}
