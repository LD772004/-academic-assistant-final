// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/access/AccessControl.sol";

contract RoleManager is AccessControl {
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE");
    bytes32 public constant STUDENT_ROLE = keccak256("STUDENT_ROLE");

    mapping(address => string) private groups;

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ADMIN_ROLE, admin);
    }

    function assignRole(address account, bytes32 role) external onlyRole(ADMIN_ROLE) {
        _grantRole(role, account);
    }

    function assignGroup(address account, string memory group) external onlyRole(ADMIN_ROLE) {
        groups[account] = group;
    }

    function getRole(address account) external view returns (string memory) {
        if (hasRole(ADMIN_ROLE, account)) return "ADMIN";
        if (hasRole(PROFESSOR_ROLE, account)) return "PROFESSOR";
        if (hasRole(STUDENT_ROLE, account)) return "STUDENT";
        return "NONE";
    }

    function getGroup(address account) external view returns (string memory) {
        return groups[account];
    }
}
