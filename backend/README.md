# Academic Assistant — Backend

Express + TypeScript backend qui expose une API REST pour interagir avec les smart contracts Solidity (via Hardhat/viem) et un pipeline RAG/LLM minimal.

---

## Variables d'environnement

Copiez `.env.example` → `.env` et remplissez :

| Variable                    | Défaut    | Description                              |
|-----------------------------|-----------|------------------------------------------|
| `PORT`                      | `3001`    | Port du serveur Express                  |
| `LLM_API_KEY`               | *(vide)*  | Clé OpenAI — si absent, mode stub        |
| `ANNOUNCEMENT_LOG_ADDRESS`  | *(vide)*  | Adresse du contrat (si déjà déployé)     |
| `DOCUMENT_REGISTRY_ADDRESS` | *(vide)*  | Adresse du contrat (si déjà déployé)     |
| `ACKNOWLEDGMENT_LOG_ADDRESS`| *(vide)*  | Adresse du contrat (si déjà déployé)     |
| `ROLE_MANAGER_ADDRESS`      | *(vide)*  | Adresse du contrat (si déjà déployé)     |

Si les adresses ne sont pas fournies, le backend déploie les contrats automatiquement au démarrage sur le nœud Hardhat local.

---

## Démarrage rapide

### 1. Dépendances
```bash
cd backend
npm install
```

### 2. Nœud Hardhat (dans un terminal séparé)
```bash
# depuis la racine du projet
npx hardhat node
```

### 3. Backend dev (ESM / ts-node)
```bash
cd backend
npm run dev
# → Backend listening on http://localhost:3001
```

### 4. Build + run (production)
```bash
cd backend
npm run build
npm start
```

---

## Endpoints REST

| Méthode | Route                    | Description                                      |
|---------|--------------------------|--------------------------------------------------|
| GET     | `/api/health`            | Sanity check — `{ status: "ok" }`               |
| POST    | `/api/announcement`      | Publier une annonce on-chain                     |
| GET     | `/api/announcements`     | Lister les annonces (filtre `?group=MF1`)        |
| POST    | `/api/acknowledge/:id`   | Acquitter une annonce (+ vérification signature) |
| GET     | `/api/verify/:id`        | Vérifier le hash d'une annonce                   |
| POST    | `/api/document`          | Enregistrer le hash SHA-256 d'un document        |
| POST    | `/api/chat`              | Question → réponse RAG/LLM                       |

### Corps des requêtes clés

**POST /api/announcement**
```json
{ "content": "Exam 12 juin", "category": "exam", "targetGroup": "MF1", "senderIndex": 1 }
```
> `content` est limité à **32 octets** (format `bytes32` Solidity).

**POST /api/acknowledge/:id**
```json
{ "senderIndex": 2, "signature": "0x...", "signer": "0xADDRESS" }
```
> `signature` et `signer` sont optionnels. Si présents, la signature MetaMask (`personal_sign`) est vérifiée côté backend avant l'écriture on-chain.

**POST /api/document**
```json
{ "filename": "cours.pdf", "fileBufferBase64": "<base64>", "targetGroup": "MF1", "senderIndex": 1 }
```

---

## Vérification des signatures MetaMask

Le backend utilise `viem.verifyMessage` pour valider les signatures `personal_sign` (EIP-191).

Le message signé côté frontend doit être **exactement** :
```
I acknowledge announcement <id>
```

Si la signature ne correspond pas au `signer` déclaré, le backend retourne `HTTP 401`.

---

## Tests

### Tests Solidity (Hardhat)
```bash
# depuis la racine
npx hardhat test
```

### Tests d'intégration API (sans Hardhat)
```bash
cd backend
npm run test:integration
```
Les tests utilisent `node:test` + `node:assert` (inclus dans Node ≥ 18) avec un mock in-memory du blockchain service — aucun nœud externe requis.

### Script de test API manuel (nécessite backend démarré)
```bash
cd backend
npm run test:api
```

---

## Architecture

```
backend/
├── src/
│   ├── server.ts          # Express app + routes
│   ├── services/
│   │   ├── blockchain.ts  # Hardhat/viem — deploy/read/write contracts
│   │   └── llm.ts         # Pipeline RAG minimal (embeddings + LLM)
│   ├── utils/
│   │   ├── tx.ts          # waitForTx, formatBytes32String
│   │   └── signature.ts   # verifyMetaMaskSignature (viem)
│   └── tests/
│       └── api.integration.test.ts
├── scripts/
│   └── api_test.js        # Test API automatisé (live server)
├── data/
│   └── vectorStore.json   # Store local embeddings (auto-créé)
├── .env.example
├── package.json
└── tsconfig.json
```

---

## Port occupé (Windows)

```cmd
netstat -ano | findstr :3001
taskkill /PID <PID> /F
```

## Port occupé (macOS/Linux)

```bash
lsof -ti:3001 | xargs kill -9
```
