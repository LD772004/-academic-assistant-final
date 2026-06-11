// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract AcknowledgmentLog {
    struct Acknowledgment {
        uint256 announcementId;
        address student;
        uint256 timestamp;
    }

    mapping(uint256 => Acknowledgment[]) public acknowledgments;

    event Acknowledged(uint256 indexed announcementId, address indexed student, uint256 timestamp);

    function acknowledge(uint256 announcementId) external {
        acknowledgments[announcementId].push(Acknowledgment(announcementId, msg.sender, block.timestamp));
        emit Acknowledged(announcementId, msg.sender, block.timestamp);
    }
}
