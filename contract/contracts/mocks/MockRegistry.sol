// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract MockRegistry {
    mapping(string => address) private _addresses;

    constructor(address rngAddress) {
        _addresses["RandomNumberV2"] = rngAddress;
    }

    function setAddress(string calldata name, address addr) external {
        _addresses[name] = addr;
    }

    function getContractAddressByName(string calldata name) external view returns (address) {
        return _addresses[name];
    }
}
