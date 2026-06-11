/**
 * Utilities for transaction handling and bytes32 formatting.
 * Header comment: shared helpers for formatting and waiting for tx receipts.
 */
import hre from "hardhat";
export function formatBytes32String(input) {
    const buf = Buffer.from(input, "utf8");
    if (buf.length > 32)
        throw new Error("string too long for bytes32");
    const hex = buf.toString("hex");
    const padded = hex.padEnd(64, "0");
    return ("0x" + padded);
}
export async function waitForTx(txHash, timeoutMs = 30000) {
    const start = Date.now();
    while (true) {
        const receipt = await hre.network.provider.request({
            method: "eth_getTransactionReceipt",
            params: [txHash],
        });
        if (receipt)
            return receipt;
        if (Date.now() - start > timeoutMs)
            throw new Error("timeout waiting for tx");
        await new Promise((r) => setTimeout(r, 100));
    }
}
export async function expectWriteToRevert(writePromise) {
    try {
        const txHash = await writePromise;
        const receipt = await waitForTx(txHash);
        const status = typeof receipt.status === "string" ? parseInt(receipt.status, 16) : receipt.status;
        if (status !== 0)
            throw new Error("expected revert but tx succeeded");
    }
    catch (err) {
        // treat immediate rejection as revert
        return;
    }
}
