/**
 * Blockchain service using Hardhat's hre.viem client.
 * Auto-deploys contracts and grants PROFESSOR_ROLE to accounts[1] on init.
 */
import hre from "hardhat";
import { formatBytes32String, waitForTx } from "../utils/tx.js";
import { indexDocument } from "./llm.js";
const ANN_ADDRESS = process.env.ANNOUNCEMENT_LOG_ADDRESS;
const DOC_ADDRESS = process.env.DOCUMENT_REGISTRY_ADDRESS;
const ACK_ADDRESS = process.env.ACKNOWLEDGMENT_LOG_ADDRESS;
const ROLE_ADDRESS = process.env.ROLE_MANAGER_ADDRESS;
// PROFESSOR_ROLE = keccak256("PROFESSOR_ROLE")
const PROFESSOR_ROLE = "0x577f08e4a510a24c05fb531f78cace5d373d442eb2ba1e22f5bcf2bf4248c21e";
let clients = [];
let AnnouncementLog;
let DocumentRegistry;
let AcknowledgmentLog;
let RoleManager;
export async function initBlockchain() {
    clients = await hre.viem.getWalletClients();
    const admin = clients[0]; // account #0 = DEFAULT_ADMIN_ROLE
    // Deploy or attach contracts
    if (!ANN_ADDRESS) {
        AnnouncementLog = await hre.viem.deployContract("AnnouncementLog", [admin.account.address]);
    }
    else {
        AnnouncementLog = await hre.viem.getContractAt("AnnouncementLog", ANN_ADDRESS);
    }
    if (!DOC_ADDRESS) {
        DocumentRegistry = await hre.viem.deployContract("DocumentRegistry", []);
    }
    else {
        DocumentRegistry = await hre.viem.getContractAt("DocumentRegistry", DOC_ADDRESS);
    }
    if (!ACK_ADDRESS) {
        AcknowledgmentLog = await hre.viem.deployContract("AcknowledgmentLog", []);
    }
    else {
        AcknowledgmentLog = await hre.viem.getContractAt("AcknowledgmentLog", ACK_ADDRESS);
    }
    if (!ROLE_ADDRESS) {
        RoleManager = await hre.viem.deployContract("RoleManager", [admin.account.address]);
    }
    else {
        RoleManager = await hre.viem.getContractAt("RoleManager", ROLE_ADDRESS);
    }
    // Grant PROFESSOR_ROLE to accounts[1] and accounts[2] if not already granted
    await grantProfessorRole(admin, clients[1].account.address);
    await grantProfessorRole(admin, clients[2].account.address);
    console.log("✅  Contracts deployed, PROFESSOR_ROLE granted to accounts[1] and accounts[2]");
    return { clients, AnnouncementLog, DocumentRegistry, AcknowledgmentLog, RoleManager };
}
async function grantProfessorRole(admin, address) {
    try {
        const hasRole = await AnnouncementLog.read.hasRole([PROFESSOR_ROLE, address]);
        if (!hasRole) {
            const txHash = await AnnouncementLog.write.grantRole([PROFESSOR_ROLE, address], { account: admin.account });
            await waitForTx(txHash);
            console.log(`✅  PROFESSOR_ROLE granted to ${address}`);
        }
        else {
            console.log(`ℹ️   PROFESSOR_ROLE already set for ${address}`);
        }
    }
    catch (err) {
        console.error(`⚠️  grantProfessorRole failed for ${address}:`, err?.message || err);
    }
}
export async function publishAnnouncement(content, category, targetGroup, senderIndex = 1) {
    const hash = formatBytes32String(content);
    const client = clients[senderIndex] || clients[1];
    const txHash = await AnnouncementLog.write.publish([hash, category, targetGroup], { account: client.account });
    const receipt = await waitForTx(txHash);
    await indexDocument(`${receipt.transactionHash || txHash}`, `${content}\n${category}\n${targetGroup}`);
    return { txHash, receipt };
}
export async function registerDocument(filename, fileBufferBase64, targetGroup, senderIndex = 1) {
    const buf = Buffer.from(fileBufferBase64, "base64");
    const crypto = await import("crypto");
    const sha = crypto.createHash("sha256").update(buf).digest("hex");
    const fileHash = ("0x" + sha);
    const client = clients[senderIndex] || clients[1];
    const txHash = await DocumentRegistry.write.register([fileHash, filename, targetGroup], { account: client.account });
    const receipt = await waitForTx(txHash);
    await indexDocument(`${receipt.transactionHash || txHash}`, filename);
    return { txHash, receipt };
}
export async function acknowledgeAnnouncement(id, senderIndex = 2) {
    const client = clients[senderIndex] || clients[2];
    const txHash = await AcknowledgmentLog.write.acknowledge([BigInt(id)], { account: client.account });
    const receipt = await waitForTx(txHash);
    return { txHash, receipt };
}
export async function verifyAnnouncement(id, content) {
    const hash = formatBytes32String(content);
    const result = await AnnouncementLog.read.verify([BigInt(id), hash]);
    return result;
}
export async function listAnnouncements(group) {
    try {
        const count = await AnnouncementLog.read.announcementCount();
        const n = Number(count);
        const out = [];
        for (let i = 1; i <= n; i++) {
            const t = await AnnouncementLog.read.announcements([BigInt(i)]);
            const obj = {
                id: Number(t[0]),
                contentHash: t[1],
                category: t[2],
                targetGroup: t[3],
                timestamp: Number(t[4]),
                publisher: t[5],
            };
            if (!group || obj.targetGroup === group)
                out.push(obj);
        }
        return out;
    }
    catch (err) {
        console.error("[listAnnouncements] error:", err);
        return [];
    }
}
export async function verifyDocumentHash(fileHash) {
    try {
        const result = await DocumentRegistry.read.verifyDocument([fileHash]);
        return result;
    }
    catch (err) {
        console.error("[verifyDocumentHash] error:", err);
        return false;
    }
}
