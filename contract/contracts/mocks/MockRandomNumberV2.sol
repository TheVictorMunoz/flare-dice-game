// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract MockRandomNumberV2 {
    uint256 private _randomNumber;
    bool private _isSecure;
    uint256 private _randomTimestamp;

    constructor() {
        _randomNumber = 12345;
        _isSecure = true;
        _randomTimestamp = block.timestamp;
    }

    function setRandom(uint256 value) external {
        _randomNumber = value;
        _randomTimestamp = block.timestamp;
    }

    function setSecure(bool secure) external {
        _isSecure = secure;
    }

    function getRandomNumber()
        external
        view
        returns (
            uint256 randomNumber,
            bool isSecure,
            uint256 randomTimestamp
        )
    {
        return (_randomNumber, _isSecure, _randomTimestamp);
    }
}
