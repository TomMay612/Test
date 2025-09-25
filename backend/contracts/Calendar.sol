// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint32, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {SepoliaConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title Calendar - Encrypted on-chain calendar (single-contract)
/// @notice Aligns with Zama's official FHEVM usage pattern:
/// - Frontend generates (handle, inputProof) via
///   instance.createEncryptedInput(...).add32(x).encrypt()
/// - Contract restores encrypted input with FHE.fromExternal(...) and performs
///   homomorphic operations (e.g., FHE.add)
/// - After updating a ciphertext, the contract grants decryption rights via
///   FHE.allowThis / FHE.allow so the returned handle can be decrypted
contract Calendar is SepoliaConfig {
    enum EventType { Birthday, Anniversary, Meeting, Custom }

    struct EventItem {
        address owner;
        uint64 timestamp; // Unix seconds
        EventType eventType;
        bytes32 titleHash; // 标题哈希（前端可存明文到链下，链上仅存 hash）
        bytes32 noteHash;  // 备注哈希
        bool isPublic;     // 公开/私密
        uint64 createdAt;
    }

    // eventId => EventItem
    mapping(bytes32 => EventItem) private _events;
    // owner => list of eventIds
    mapping(address => bytes32[]) private _userEvents;

    // Public events counter (encrypted counter example)
    euint32 private _publicEventCount;

    event EventAdded(bytes32 indexed eventId, address indexed owner, bool isPublic, EventType eventType, uint64 timestamp);

    /// @notice Add an event
    /// @param eventId Suggested: keccak256(owner, titleHash, timestamp, salt) on frontend
    /// @param titleHash Title hash (store plaintext off-chain, only hash on-chain)
    /// @param noteHash Note hash
    /// @param eventType Event type
    /// @param timestamp Event timestamp (seconds)
    /// @param isPublic Whether the event is public
    /// @param deltaE Encrypted delta: +1 if public, +0 otherwise
    /// @param inputProof FHE input proof
    function addEvent(
        bytes32 eventId,
        bytes32 titleHash,
        bytes32 noteHash,
        EventType eventType,
        uint64 timestamp,
        bool isPublic,
        externalEuint32 deltaE,
        bytes calldata inputProof
    ) external {
        require(eventId != bytes32(0), "invalid id");
        require(_events[eventId].owner == address(0), "exists");
        require(timestamp > 0, "invalid time");

        _events[eventId] = EventItem({
            owner: msg.sender,
            timestamp: timestamp,
            eventType: eventType,
            titleHash: titleHash,
            noteHash: noteHash,
            isPublic: isPublic,
            createdAt: uint64(block.timestamp)
        });
        _userEvents[msg.sender].push(eventId);

        // Update public counter in the encrypted domain
        // Frontend passes isPublic ? 1 : 0 as encrypted deltaE
        euint32 delta = FHE.fromExternal(deltaE, inputProof);
        _publicEventCount = FHE.add(_publicEventCount, delta);

        // Grant decryption rights to this contract and the caller
        // (returned euint32 is an encrypted handle)
        FHE.allowThis(_publicEventCount);
        FHE.allow(_publicEventCount, msg.sender);

        emit EventAdded(eventId, msg.sender, isPublic, eventType, timestamp);
    }

    /// @notice Get encrypted public events total (handle)
    function getEncryptedPublicEventCount() external view returns (euint32) {
        return _publicEventCount;
    }

    /// @notice Get an event (public fields)
    function getEvent(bytes32 eventId) external view returns (
        address owner,
        uint64 timestamp,
        EventType eventType,
        bytes32 titleHash,
        bytes32 noteHash,
        bool isPublic,
        uint64 createdAt
    ) {
        EventItem storage e = _events[eventId];
        require(e.owner != address(0), "not found");
        return (e.owner, e.timestamp, e.eventType, e.titleHash, e.noteHash, e.isPublic, e.createdAt);
    }

    /// @notice Get eventId list for a user
    function getUserEventIds(address user) external view returns (bytes32[] memory) {
        return _userEvents[user];
    }
}


