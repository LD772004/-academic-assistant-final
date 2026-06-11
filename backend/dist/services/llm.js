/**
 * Lightweight LLM and RAG service for the student assistant.
 */
import axios from "axios";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
const VECTOR_STORE_PATH = path.join(process.cwd(), "backend", "data", "vectorStore.json");
function getLlmApiKey() {
    return process.env.LLM_API_KEY || process.env.MISTRAL_KEY || "";
}
function getMistralModel() {
    return process.env.MISTRAL_MODEL || "mistral-large-latest";
}
function extractGroup(text) {
    const explicit = /targetGroup[:= ]*([A-Za-z0-9_-]+)/i.exec(text);
    if (explicit)
        return explicit[1];
    const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
    const lastLine = lines[lines.length - 1];
    return /^[A-Za-z0-9_-]+$/.test(lastLine || "") ? lastLine : undefined;
}
function normalize(text) {
    return text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}
function formatContextLine(text) {
    const [content = "", category = "", group = ""] = text.split(/\r?\n/).map((line) => line.trim());
    const details = [category && `categorie: ${category}`, group && `groupe: ${group}`].filter(Boolean);
    return details.length ? `${content} (${details.join(", ")})` : content || text;
}
function isGreeting(question) {
    return /^(salut|bonjour|bonsoir|hello|hi|salam|cc|coucou)\b/i.test(question.trim());
}
function hasSpecificAcademicIntent(question) {
    const q = normalize(question);
    return /\b(examen|exam|controle|rattrapage|cours|classe|td|tp|travaux diriges|travaux pratiques|projet|devoir|deadline|date|heure|salle|absence)\b/.test(q);
}
function relevanceScore(question, text) {
    const q = normalize(question);
    const t = normalize(text);
    let score = 0;
    if ((q.includes("examen") || q.includes("exam")) && t.includes("exam"))
        score += 10;
    if ((q.includes("controle") || q.includes("rattrapage")) && (t.includes("controle") || t.includes("rattrapage")))
        score += 10;
    if ((q.includes("cours") || q.includes("classe")) && t.includes("cours"))
        score += 10;
    if ((q.includes("td") || q.includes("travaux diriges")) && /\btd\b/.test(t))
        score += 10;
    if ((/\btp\b/.test(q) || q.includes("travaux pratiques")) && (/\btp\b/.test(t) || t.includes("travaux pratiques")))
        score += 10;
    if (q.includes("projet") && t.includes("projet"))
        score += 10;
    if ((q.includes("devoir") || q.includes("deadline")) && (t.includes("devoir") || t.includes("deadline")))
        score += 10;
    if (q.includes("salle") && t.includes("salle"))
        score += 8;
    if (/\b\d{1,2}\s*(janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)\b/.test(t))
        score += 4;
    if (/\b\d{1,2}\s*h\b/.test(t))
        score += 3;
    if (/\b(test|bonjour|annonce)\b/.test(t))
        score -= 2;
    return score;
}
function localAnswer(prompt) {
    const question = /Question:\s*([\s\S]*?)\nContext:/i.exec(prompt)?.[1]?.trim() || "";
    const contextRaw = /Context:\s*([\s\S]*)$/i.exec(prompt)?.[1]?.trim() || "";
    if (isGreeting(question)) {
        return "Bonjour. Posez-moi une question sur vos annonces, examens, cours, TD, TP ou projets.";
    }
    if (!hasSpecificAcademicIntent(question)) {
        return "Je peux repondre aux questions sur vos annonces, examens, cours, TD, TP ou projets. Reformulez votre question avec le sujet recherche.";
    }
    const contextItems = contextRaw
        .split(/\n(?=[^\n]+\n[^\n]+\n[A-Za-z0-9_-]+\s*$)/)
        .map((item) => item.trim())
        .filter(Boolean)
        .filter((item) => !/^No context available/i.test(item));
    if (contextItems.length === 0) {
        return "Je n'ai trouve aucune annonce ou document correspondant a votre groupe. Verifiez le groupe choisi ou demandez a votre professeur de publier l'information.";
    }
    const ranked = contextItems
        .map((item) => ({ item, score: relevanceScore(question, item) }))
        .sort((a, b) => b.score - a.score);
    const preferred = ranked[0];
    if (hasSpecificAcademicIntent(question) && (!preferred || preferred.score <= 0)) {
        return "Je n'ai trouve aucune information publiee qui reponde a cette question pour votre groupe.";
    }
    return `D'apres les informations disponibles: ${formatContextLine(preferred?.item || contextItems[0])}.`;
}
async function ensureStore() {
    try {
        const dir = path.dirname(VECTOR_STORE_PATH);
        if (!fs.existsSync(dir))
            fs.mkdirSync(dir, { recursive: true });
        if (!fs.existsSync(VECTOR_STORE_PATH)) {
            fs.writeFileSync(VECTOR_STORE_PATH, JSON.stringify([]));
            return [];
        }
        const raw = fs.readFileSync(VECTOR_STORE_PATH, "utf8");
        return JSON.parse(raw);
    }
    catch (err) {
        return [];
    }
}
async function saveStore(entries) {
    fs.writeFileSync(VECTOR_STORE_PATH, JSON.stringify(entries, null, 2));
}
async function getEmbedding(text) {
    const apiKey = getLlmApiKey();
    if (!apiKey) {
        const h = [...text].map((c) => c.charCodeAt(0));
        return new Array(1024).fill(0).map((_, i) => h[i % h.length] / 255);
    }
    try {
        const resp = await axios.post("https://api.mistral.ai/v1/embeddings", { model: "mistral-embed", input: text }, { headers: { Authorization: `Bearer ${apiKey}` } });
        return resp.data.data[0].embedding;
    }
    catch (err) {
        console.error("embedding error:", err?.message || err);
        return [];
    }
}
function cosine(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    if (na === 0 || nb === 0)
        return 0;
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
export async function indexDocument(id, text) {
    const entries = await ensureStore();
    const embedding = await getEmbedding(text);
    const group = extractGroup(text);
    const entry = { id, text, embedding, group };
    entries.push(entry);
    await saveStore(entries);
    console.log("[llm] indexed", id, "group=", group);
    return { ok: true };
}
export async function retrieveContext(group, question, k = 3) {
    const entries = await ensureStore();
    if (isGreeting(question))
        return [`No context available for group=${group}`];
    if (!hasSpecificAcademicIntent(question))
        return [`No context available for group=${group}`];
    const qemb = await getEmbedding(question);
    const requireKeywordMatch = hasSpecificAcademicIntent(question);
    const scored = entries
        .filter((e) => {
        const entryGroup = e.group || extractGroup(e.text);
        return !group || entryGroup === group;
    })
        .map((e) => {
        const lexicalScore = relevanceScore(question, e.text);
        return { e, lexicalScore, s: lexicalScore + cosine(qemb, e.embedding) };
    })
        .filter((x) => !requireKeywordMatch || x.lexicalScore > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, k)
        .map((x) => x.e.text);
    if (scored.length === 0)
        return [`No context available for group=${group}`];
    return scored;
}
export async function callLLM(prompt) {
    const apiKey = getLlmApiKey();
    if (!apiKey) {
        console.warn("[llm] No LLM_API_KEY or MISTRAL_KEY found; using local fallback.");
        return localAnswer(prompt);
    }
    try {
        const resp = await axios.post("https://api.mistral.ai/v1/chat/completions", {
            model: getMistralModel(),
            messages: [
                {
                    role: "system",
                    content: "Tu es l'assistant IA de l'espace etudiant. Reponds en francais, clairement, uniquement avec le contexte fourni. Si l'information manque, dis-le simplement.",
                },
                { role: "user", content: prompt },
            ],
        }, { headers: { Authorization: `Bearer ${apiKey}` } });
        const msg = resp.data?.choices?.[0]?.message?.content || resp.data;
        return typeof msg === "string" ? msg : JSON.stringify(msg);
    }
    catch (err) {
        console.error("LLM call failed:", err?.message || err);
        return localAnswer(prompt);
    }
}
