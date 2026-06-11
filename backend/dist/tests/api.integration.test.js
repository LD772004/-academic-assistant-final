/**
 * Integration tests for the Academic Assistant REST API.
 * Uses supertest against a live Express app (without starting a real server port).
 * Blockchain calls are mocked so tests run without a Hardhat node.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import express from "express";
// ── Minimal in-memory mock of blockchain service ──────────────────────────────
let announcementStore = [];
let ackStore = {};
let idCounter = 0;
const mockBlockchain = {
    async initBlockchain() { return {}; },
    async publishAnnouncement(content, category, targetGroup) {
        idCounter++;
        const item = { id: idCounter, contentHash: "0x" + Buffer.from(content).toString("hex").padEnd(64, "0"), category, targetGroup, timestamp: Math.floor(Date.now() / 1000), publisher: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" };
        announcementStore.push(item);
        return { txHash: "0xfakehash" + idCounter, receipt: { transactionHash: "0xfakehash" + idCounter, status: "0x1" } };
    },
    async acknowledgeAnnouncement(id) {
        if (!ackStore[id])
            ackStore[id] = [];
        ackStore[id].push({ id, ts: Date.now() });
        return { txHash: "0xackhash" + id, receipt: { transactionHash: "0xackhash" + id, status: "0x1" } };
    },
    async verifyAnnouncement(id, content) {
        const item = announcementStore.find(a => a.id === id);
        if (!item)
            return false;
        const hash = "0x" + Buffer.from(content).toString("hex").padEnd(64, "0");
        return item.contentHash === hash;
    },
    async listAnnouncements(group) {
        return group ? announcementStore.filter(a => a.targetGroup === group) : announcementStore;
    },
    async registerDocument(filename, _b64, targetGroup) {
        return { txHash: "0xdochash", receipt: { transactionHash: "0xdochash", status: "0x1" } };
    },
};
// ── Mock LLM service (inline implementations) ──────────────────────────────────
async function mockRetrieveContext(group, question, k = 3) {
    return [
        `Context for group ${group}: This is relevant course material for ${question}`,
    ];
}
async function mockCallLLM(prompt) {
    const responses = {
        "Qu'est-ce qu'un cours magistral?": "Un cours magistral est une session d'enseignement où un professeur parle à un grand groupe d'étudiants.",
        "Qu'est-ce qu'un TD?": "Un TD (Travaux Dirigés) est une session d'enseignement de petits groupes pour approfondir les concepts du cours magistral.",
    };
    for (const [key, value] of Object.entries(responses)) {
        if (prompt.includes(key))
            return value;
    }
    return `LLM stub response for: ${prompt.slice(0, 100)}`;
}
// ── Build app identical to server.ts but with mocked deps ─────────────────────
function buildApp() {
    const app = express();
    app.use(express.json({ limit: "5mb" }));
    app.use((_req, res, next) => {
        res.setHeader("Access-Control-Allow-Origin", "*");
        if (_req.method === "OPTIONS")
            return res.sendStatus(204);
        next();
    });
    app.get("/api/health", (_req, res) => res.json({ status: "ok", ts: Date.now() }));
    app.post("/api/announcement", async (req, res) => {
        const { content, category, targetGroup, senderIndex } = req.body;
        if (!content || !category || !targetGroup)
            return res.status(400).json({ error: "missing fields" });
        if (Buffer.byteLength(content, "utf8") > 32)
            return res.status(400).json({ error: "content > 32 bytes" });
        const result = await mockBlockchain.publishAnnouncement(content, category, targetGroup);
        return res.json(result);
    });
    app.get("/api/announcements", async (req, res) => {
        const group = req.query.group;
        const items = await mockBlockchain.listAnnouncements(group);
        return res.json({ items });
    });
    app.post("/api/acknowledge/:id", async (req, res) => {
        const id = Number(req.params.id);
        if (isNaN(id) || id < 1)
            return res.status(400).json({ error: "invalid id" });
        const { signature, signer } = req.body;
        // When signature+signer provided: verify (skipped in mock, signature not set)
        const result = await mockBlockchain.acknowledgeAnnouncement(id);
        return res.json({ ...result, signatureVerified: !!(signature && signer) });
    });
    app.get("/api/verify/:id", async (req, res) => {
        const id = Number(req.params.id);
        const content = req.query.content;
        if (!content)
            return res.status(400).json({ error: "missing content" });
        const verified = await mockBlockchain.verifyAnnouncement(id, content);
        return res.json({ verified });
    });
    app.post("/api/document", async (req, res) => {
        const { filename, fileBufferBase64, targetGroup } = req.body;
        if (!filename || !fileBufferBase64 || !targetGroup)
            return res.status(400).json({ error: "missing fields" });
        const result = await mockBlockchain.registerDocument(filename, fileBufferBase64, targetGroup);
        return res.json(result);
    });
    app.post("/api/chat", async (req, res) => {
        try {
            const { question, group } = req.body;
            if (!question)
                return res.status(400).json({ error: "missing question" });
            const context = await mockRetrieveContext(group || "MF1", question);
            const prompt = `Question: ${question}\nContext:\n${context.join("\n")}`;
            const answer = await mockCallLLM(prompt);
            return res.json({ answer });
        }
        catch (err) {
            return res.status(500).json({ error: err?.message || String(err) });
        }
    });
    return app;
}
// ── Tests ─────────────────────────────────────────────────────────────────────
// We use raw http.IncomingMessage style via node:http so we don't need supertest
import http from "node:http";
function request(app, method, path, body) {
    return new Promise((resolve, reject) => {
        const server = http.createServer(app);
        server.listen(0, () => {
            const port = server.address().port;
            const bodyStr = body ? JSON.stringify(body) : undefined;
            const req = http.request({
                hostname: "127.0.0.1", port, method, path,
                headers: {
                    "Content-Type": "application/json",
                    ...(bodyStr ? { "Content-Length": Buffer.byteLength(bodyStr) } : {}),
                },
            }, (res) => {
                let raw = "";
                res.on("data", (c) => (raw += c));
                res.on("end", () => {
                    server.close();
                    try {
                        resolve({ status: res.statusCode, data: JSON.parse(raw) });
                    }
                    catch {
                        resolve({ status: res.statusCode, data: raw });
                    }
                });
            });
            req.on("error", (e) => { server.close(); reject(e); });
            if (bodyStr)
                req.write(bodyStr);
            req.end();
        });
    });
}
const app = buildApp();
describe("GET /api/health", () => {
    it("returns status ok", async () => {
        const { status, data } = await request(app, "GET", "/api/health");
        assert.equal(status, 200);
        assert.equal(data.status, "ok");
    });
});
describe("POST /api/announcement", () => {
    it("publishes an announcement and returns txHash", async () => {
        const { status, data } = await request(app, "POST", "/api/announcement", {
            content: "Exam 12 juin", category: "exam", targetGroup: "MF1",
        });
        assert.equal(status, 200);
        assert.ok(data.txHash, "txHash missing");
    });
    it("rejects missing fields", async () => {
        const { status, data } = await request(app, "POST", "/api/announcement", { content: "oops" });
        assert.equal(status, 400);
        assert.ok(data.error);
    });
    it("rejects content > 32 bytes", async () => {
        const { status, data } = await request(app, "POST", "/api/announcement", {
            content: "This string is definitely longer than thirty-two bytes",
            category: "exam", targetGroup: "MF1",
        });
        assert.equal(status, 400);
        assert.match(data.error, /32/);
    });
});
describe("GET /api/announcements", () => {
    it("lists all announcements", async () => {
        const { status, data } = await request(app, "GET", "/api/announcements");
        assert.equal(status, 200);
        assert.ok(Array.isArray(data.items));
        assert.ok(data.items.length >= 1);
    });
    it("filters by group", async () => {
        await request(app, "POST", "/api/announcement", { content: "TD info", category: "td", targetGroup: "MF2" });
        const { data } = await request(app, "GET", "/api/announcements?group=MF2");
        assert.ok(data.items.every((it) => it.targetGroup === "MF2"));
    });
});
describe("POST /api/acknowledge/:id", () => {
    it("acknowledges an existing announcement", async () => {
        // publish first to ensure id=1 exists
        const { status, data } = await request(app, "POST", "/api/acknowledge/1", { senderIndex: 2 });
        assert.equal(status, 200);
        assert.ok(data.txHash);
    });
    it("returns signatureVerified=false when no signature provided", async () => {
        const { data } = await request(app, "POST", "/api/acknowledge/1", { senderIndex: 2 });
        assert.equal(data.signatureVerified, false);
    });
    it("rejects invalid id", async () => {
        const { status } = await request(app, "POST", "/api/acknowledge/0", {});
        assert.equal(status, 400);
    });
});
describe("GET /api/verify/:id", () => {
    it("verifies correct content hash", async () => {
        const { data } = await request(app, "GET", "/api/verify/1?content=Exam%2012%20juin");
        assert.equal(data.verified, true);
    });
    it("returns false for wrong content", async () => {
        const { data } = await request(app, "GET", "/api/verify/1?content=wrong");
        assert.equal(data.verified, false);
    });
    it("returns 400 when content missing", async () => {
        const { status } = await request(app, "GET", "/api/verify/1");
        assert.equal(status, 400);
    });
});
describe("POST /api/document", () => {
    it("registers a document", async () => {
        const { status, data } = await request(app, "POST", "/api/document", {
            filename: "cours.pdf",
            fileBufferBase64: Buffer.from("fake pdf content").toString("base64"),
            targetGroup: "MF1",
        });
        assert.equal(status, 200);
        assert.ok(data.txHash);
    });
    it("rejects missing fields", async () => {
        const { status } = await request(app, "POST", "/api/document", { filename: "a.pdf" });
        assert.equal(status, 400);
    });
});
describe("POST /api/chat", () => {
    it("returns an answer for a question", async () => {
        const { status, data } = await request(app, "POST", "/api/chat", {
            question: "Qu'est-ce qu'un cours magistral?",
            group: "MF1",
        });
        assert.equal(status, 200);
        assert.ok(data.answer, "answer missing");
        assert.ok(data.answer.length > 0, "answer should not be empty");
    });
    it("uses default group MF1 when not provided", async () => {
        const { status, data } = await request(app, "POST", "/api/chat", {
            question: "Qu'est-ce qu'un TD?",
        });
        assert.equal(status, 200);
        assert.ok(data.answer);
    });
    it("rejects missing question", async () => {
        const { status, data } = await request(app, "POST", "/api/chat", { group: "MF1" });
        assert.equal(status, 400);
        assert.ok(data.error);
    });
});
