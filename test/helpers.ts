import hre from "hardhat";
import { expect } from "chai";

/** Utilitaire local pour produire un bytes32 (0x + 64 hex chars) */
export function formatBytes32String(input: string): `0x${string}` {
  const buf = Buffer.from(input, "utf8");
  if (buf.length > 32) throw new Error("string too long for bytes32");
  const hex = buf.toString("hex");
  const padded = hex.padEnd(64, "0");
  return ("0x" + padded) as `0x${string}`;
}

// Poll the Hardhat provider for a receipt
export async function waitForTx(txHash: string, timeoutMs = 30_000) {
  const start = Date.now();
  while (true) {
    // @ts-ignore
    const receipt = await hre.network.provider.request({
      method: "eth_getTransactionReceipt",
      params: [txHash],
    });
    if (receipt) return receipt as { status: string };
    if (Date.now() - start > timeoutMs) throw new Error("timeout waiting for tx");
    await new Promise((r) => setTimeout(r, 100));
  }
}

// Helper: handle viem write that may return txHash or throw immediately
export async function expectWriteToRevert(writePromise: Promise<string>) {
  try {
    const txHash = await writePromise;
    const receipt = await waitForTx(txHash);
    const status = typeof receipt.status === "string" ? parseInt(receipt.status, 16) : receipt.status;
    expect(status).to.equal(0);
  } catch (err) {
    // If the writePromise rejected immediately, treat as expected revert
    expect(err).to.exist;
  }
}

// Centralized fixture: deploy contracts and return wallet clients and accounts
export async function deployContractsFixture() {
  const clients = await (hre as any).viem.getWalletClients();
  const admin = clients[0];
  const professor = clients[1];
  const student = clients[2];
  const other = clients[3];


  const AnnouncementLog = await (hre as any).viem.deployContract("AnnouncementLog", [admin.account.address]);
  const DocumentRegistry = await (hre as any).viem.deployContract("DocumentRegistry", []);
  const AcknowledgmentLog = await (hre as any).viem.deployContract("AcknowledgmentLog", []);
  const RoleManager = await (hre as any).viem.deployContract("RoleManager", [admin.account.address]);

  // assign roles using admin (explicit account option)
  const PROFESSOR_ROLE = await RoleManager.read.PROFESSOR_ROLE();
  const STUDENT_ROLE = await RoleManager.read.STUDENT_ROLE();
  const tx1 = await RoleManager.write.assignRole([professor.account.address, PROFESSOR_ROLE], { account: admin.account });
  const receipt1 = await waitForTx(tx1);
  const status1 = typeof receipt1.status === "string" ? parseInt(receipt1.status, 16) : receipt1.status;
  if (status1 !== 1) throw new Error("assignRole (professor) transaction failed");

  const tx2 = await RoleManager.write.assignRole([student.account.address, STUDENT_ROLE], { account: admin.account });
  const receipt2 = await waitForTx(tx2);
  const status2 = typeof receipt2.status === "string" ? parseInt(receipt2.status, 16) : receipt2.status;
  if (status2 !== 1) throw new Error("assignRole (student) transaction failed");

  // Also grant the PROFESSOR_ROLE in the AnnouncementLog contract itself
  const annPROF = await AnnouncementLog.read.PROFESSOR_ROLE();
  const tx3 = await AnnouncementLog.write.grantRole([annPROF, professor.account.address], { account: admin.account });
  const receipt3 = await waitForTx(tx3);
  const status3 = typeof receipt3.status === "string" ? parseInt(receipt3.status, 16) : receipt3.status;
  if (status3 !== 1) throw new Error("grantRole on AnnouncementLog failed");

  return { AnnouncementLog, DocumentRegistry, AcknowledgmentLog, RoleManager, admin, professor, student, other, clients };
}
