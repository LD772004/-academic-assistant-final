// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/access/AccessControl.sol";

contract AnnouncementLog is AccessControl {
    bytes32 public constant PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE");

    struct Announcement {
        uint256 id;
        bytes32 contentHash;
        string category;
        string targetGroup;
        uint256 timestamp;
        address publisher;
    }

    uint256 public announcementCount;
    mapping(uint256 => Announcement) public announcements;

    event AnnouncementPublished(
        uint256 indexed id,
        bytes32 indexed contentHash,
        string category,
        string targetGroup,
        uint256 timestamp,
        address indexed publisher
    );

    constructor(address admin) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    function publish(bytes32 contentHash, string memory category, string memory targetGroup)
        external
        onlyRole(PROFESSOR_ROLE)
    {
        announcementCount++;
        announcements[announcementCount] = Announcement(
            announcementCount,
            contentHash,
            category,
            targetGroup,
            block.timestamp,
            msg.sender
        );
        emit AnnouncementPublished(announcementCount, contentHash, category, targetGroup, block.timestamp, msg.sender);
    }

    function verify(uint256 id, bytes32 contentHash) external view returns (bool) {
        return announcements[id].contentHash == contentHash;
    }
}
