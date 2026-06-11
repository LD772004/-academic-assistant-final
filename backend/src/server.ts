/**
 * Backend server exposing REST endpoints to interact with smart contracts.
 * Express server using Hardhat/viem clients via hre.
 */
import express from "express";
import type { Request, Response } from "express";
import dotenv from "dotenv";
import {
  initBlockchain,
  publishAnnouncement,
  registerDocument,
  acknowledgeAnnouncement,
  verifyAnnouncement,
  verifyDocumentHash,
  listAnnouncements,
} from "./services/blockchain.js";
import { retrieveContext, callLLM } from "./services/llm.js";
import { verifyMetaMaskSignature, buildAckMessage } from "./utils/signature.js";

dotenv.config();

const app = express();
app.use(express.json({ limit: "5mb" }));

// CORS – allow local frontend dev
app.use((_req: Request, res: Response, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (_req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// ── Health ────────────────────────────────────────────────────────────────────
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", ts: Date.now() });
});

// ── Announcements ─────────────────────────────────────────────────────────────
app.post("/api/announcement", async (req: Request, res: Response) => {
  try {
    const { content, category, targetGroup, senderIndex } = req.body;
    if (!content || !category || !targetGroup)
      return res.status(400).json({ error: "missing fields: content, category, targetGroup" });
    if (typeof content === "string" && Buffer.byteLength(content, "utf8") > 32)
      return res.status(400).json({ error: "content must be ≤ 32 bytes (bytes32 limit)" });
    const { txHash, receipt } = await publishAnnouncement(content, category, targetGroup, senderIndex ?? undefined);
    return res.json({ txHash, receipt });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

app.get("/api/announcements", async (req: Request, res: Response) => {
  try {
    const group = req.query?.group as string | undefined;
    const items = await listAnnouncements(group);
    return res.json({ items });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// ── Acknowledge (with MetaMask signature verification) ────────────────────────
app.post("/api/acknowledge/:id", async (req: Request, res: Response) => {
  try {
    const id = Number(req.params?.id);
    if (isNaN(id) || id < 1) return res.status(400).json({ error: "invalid id" });

    const { senderIndex, signature, signer } = req.body;

    // If a MetaMask signature is provided, verify it before writing on-chain.
    if (signature && signer) {
      const message = buildAckMessage(id);
      const isValid = await verifyMetaMaskSignature(
        message,
        signature as `0x${string}`,
        signer as string
      );
      if (!isValid) {
        return res.status(401).json({ error: "invalid signature: signer mismatch" });
      }
      console.log(`[ack] signature verified for signer=${signer} on announcement #${id}`);
    }

    const { txHash, receipt } = await acknowledgeAnnouncement(id, senderIndex ?? undefined);
    return res.json({ txHash, receipt, signatureVerified: !!(signature && signer) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// ── Verify ────────────────────────────────────────────────────────────────────
app.get("/api/verify/:id", async (req: Request, res: Response) => {
  try {
    const id = Number(req.params?.id);
    const content = req.query?.content as string | undefined;
    if (!content) return res.status(400).json({ error: "missing content query param" });
    const verified = await verifyAnnouncement(id, content);
    return res.json({ verified });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// ── Document hash verify (for student frontend) ───────────────────────────────
app.get("/api/document-verify", async (req: Request, res: Response) => {
  try {
    const hash = req.query?.hash as string | undefined;
    if (!hash) return res.status(400).json({ error: "missing hash query param" });
    const verified = await verifyDocumentHash(hash as `0x${string}`);
    return res.json({ verified });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// ── Document ──────────────────────────────────────────────────────────────────
app.post("/api/document", async (req: Request, res: Response) => {
  try {
    const { filename, fileBufferBase64, targetGroup, senderIndex } = req.body;
    if (!filename || !fileBufferBase64 || !targetGroup)
      return res.status(400).json({ error: "missing fields: filename, fileBufferBase64, targetGroup" });
    const { txHash, receipt } = await registerDocument(filename, fileBufferBase64, targetGroup, senderIndex ?? undefined);
    return res.json({ txHash, receipt });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// ── Chat / RAG ────────────────────────────────────────────────────────────────
app.post("/api/chat", async (req: Request, res: Response) => {
  try {
    const { question, group } = req.body;
    if (!question) return res.status(400).json({ error: "missing question" });
    const context = await retrieveContext(group || "MF1", question);
    const prompt = `Question: ${question}\nContext:\n${context.join("\n")}`;
    const answer = await callLLM(prompt);
    return res.json({ answer });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || String(err) });
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────
async function start() {
  try {
    await initBlockchain();
    const port = Number(process.env.PORT) || 3001;
    app.listen(port, () =>
      console.log(`✅  Backend listening on http://localhost:${port}`)
    );
  } catch (err) {
    console.error("❌  Failed to initialize blockchain service:", err);
    process.exit(1);
  }
}

start();
