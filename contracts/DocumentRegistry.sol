// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract DocumentRegistry {
    struct Document {
        bytes32 fileHash;
        string fileName;
        string targetGroup;
        uint256 timestamp;
    }

    mapping(bytes32 => Document) public documents;

    event DocumentRegistered(bytes32 indexed fileHash, string fileName, string targetGroup, uint256 timestamp);

    function register(bytes32 fileHash, string memory fileName, string memory targetGroup) external {
        documents[fileHash] = Document(fileHash, fileName, targetGroup, block.timestamp);
        emit DocumentRegistered(fileHash, fileName, targetGroup, block.timestamp);
    }

    function verifyDocument(bytes32 fileHash) external view returns (bool) {
        return documents[fileHash].fileHash == fileHash;
    }
}
