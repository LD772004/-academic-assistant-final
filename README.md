<<<<<<< HEAD
# Academic Assistant Décentralisé

Plateforme de communication académique immuable combinant **smart contracts Solidity**, **backend Node.js/TypeScript**, et **agent IA RAG** pour garantir l'intégrité des annonces et automatiser les réponses aux étudiants.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                          INTERFACES                             │
│  ┌──────────────────────┐         ┌────────────────────────┐    │
│  │   Interface Étudiant  │         │  Dashboard Professeur   │    │
│  │   HTML / CSS / JS     │         │  HTML / CSS / JS        │    │
│  │  · Fil d'annonces     │         │  · Publier annonce      │    │
│  │  · Chat IA            │         │  · Déposer document     │    │
│  │  · Vérifier document  │         │  · Voir accusés récept. │    │
│  │  · Signer via MetaMask│         │  · Historique on-chain  │    │
│  └──────────┬────────────┘         └───────────┬─────────────┘    │
│             └──────────────┬───────────────────┘                  │
│                            ▼                                      │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │                   BACKEND NODE.JS (Express)                  │  │
│  │                                                             │  │
│  │  POST /api/announcement   GET  /api/announcements           │  │
│  │  POST /api/acknowledge/:id GET  /api/verify/:id             │  │
│  │  POST /api/document       GET  /api/document-verify         │  │
│  │  POST /api/chat           GET  /api/health                  │  │
│  │                                                             │  │
│  │  ┌─────────────────────┐   ┌───────────────────────────┐   │  │
│  │  │    Agent IA (RAG)    │   │   Blockchain Service      │   │  │
│  │  │  · Embeddings        │   │   · viem + Hardhat hre    │   │  │
│  │  │  · Similarité cosinus│   │   · Deploy contrats       │   │  │
│  │  │  · OpenAI / stub     │   │   · Read / Write on-chain │   │  │
│  │  └──────────┬──────────┘   └────────────┬──────────────┘   │  │
│  │             │                            │                  │  │
│  │  ┌──────────▼──────────┐                │                  │  │
│  │  │  vectorStore.json    │                │                  │  │
│  │  │  (embeddings locaux) │                │                  │  │
│  │  └─────────────────────┘                │                  │  │
│  │                                          │                  │  │
│  │  ┌───────────────────────────────────────▼───────────────┐  │  │
│  │  │         Vérification Signature MetaMask (EIP-191)      │  │  │
│  │  │         viem.verifyMessage → HTTP 401 si invalide      │  │  │
│  │  └───────────────────────────────────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                            │                                      │
│                            ▼                                      │
│  ┌─────────────────────────────────────────────────────────────┐  │
│  │              BLOCKCHAIN — Hardhat Network (localhost:8545)   │  │
│  │                                                             │  │
│  │  ┌──────────────────┐  ┌─────────────────────────────────┐  │  │
│  │  │ AnnouncementLog  │  │ RoleManager                     │  │  │
│  │  │ · publish()      │  │ · assignRole() / assignGroup()  │  │  │
│  │  │ · verify()       │  │ · getRole() / getGroup()        │  │  │
│  │  │ · PROFESSOR_ROLE │  │ · ADMIN / PROFESSOR / STUDENT   │  │  │
│  │  └──────────────────┘  └─────────────────────────────────┘  │  │
│  │  ┌──────────────────┐  ┌─────────────────────────────────┐  │  │
│  │  │ DocumentRegistry │  │ AcknowledgmentLog               │  │  │
│  │  │ · register()     │  │ · acknowledge()                 │  │  │
│  │  │ · verifyDocument()│  │ · Acknowledged event           │  │  │
│  │  └──────────────────┘  └─────────────────────────────────┘  │  │
│  └─────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Stack technique

| Couche | Technologies |
|--------|-------------|
| Smart contracts | Solidity 0.8+, OpenZeppelin AccessControl |
| Tests contrats | Hardhat v3, viem, Chai, TypeScript |
| Backend | Node.js, Express, TypeScript (ESM/NodeNext) |
| Blockchain client | viem + Hardhat hre |
| Agent IA | RAG (embeddings cosinus), OpenAI GPT-4o-mini |
| Frontend | HTML5, CSS3, JavaScript vanilla, MetaMask |

---

## Démarrage rapide

### Prérequis
- Node.js ≥ 18
- MetaMask (extension navigateur)

### 1 — Terminal 1 : Nœud Hardhat (blockchain locale)
```bash
cd academic-assistant-work
npm install
npx hardhat node
```
> Laissez ce terminal ouvert. Il affiche 20 comptes de test.

### 2 — Terminal 2 : Backend
```bash
cd academic-assistant-work/backend
npm install
npm run build
npm start
```
> Résultat attendu :
> ```
> ✅  PROFESSOR_ROLE granted to 0x709...
> ✅  Backend listening on http://localhost:3001
> ```

### 3 — Terminal 3 : Frontend
```bash
cd academic-assistant-work/frontend
npx serve .
```
Ouvrir dans Chrome :
- **Professeur** → http://localhost:3000/professor/index.html
- **Étudiant** → http://localhost:3000/student/index.html

---

## Tests

### Tests Solidity (Hardhat)
```bash
# depuis la racine
npx hardhat test
```
> 6 tests dans `test/contracts.test.ts` + tests détaillés dans `tests/`

### Tests d'intégration API (sans Hardhat)
```bash
cd backend
npm run test:integration
```

### Smoke test API (serveur démarré requis)
```bash
cd backend
node scripts/api_test.js
```

---

## Configuration MetaMask

| Champ | Valeur |
|-------|--------|
| Nom du réseau | `Hardhat Local` |
| URL RPC | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Symbole | `ETH` |

**Compte étudiant (importer dans MetaMask) :**
```
Clé privée : 0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a
```
> ⚠️ Comptes de test uniquement — ne jamais utiliser sur mainnet.

---

## Variables d'environnement (`backend/.env`)

```env
LLM_API_KEY=sk-proj-...   # Clé OpenAI (laisser vide = mode stub)
PORT=3001
```

---

## Endpoints API

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/api/health` | Sanity check |
| POST | `/api/announcement` | Publier une annonce on-chain |
| GET | `/api/announcements?group=MF1` | Lister les annonces |
| POST | `/api/acknowledge/:id` | Acquitter avec signature MetaMask |
| GET | `/api/verify/:id?content=...` | Vérifier hash d'une annonce |
| POST | `/api/document` | Enregistrer hash SHA-256 d'un fichier |
| GET | `/api/document-verify?hash=0x...` | Vérifier un document par son hash |
| POST | `/api/chat` | Question → réponse RAG/LLM |

---

## Structure du projet

```
academic-assistant-work/
├── contracts/
│   ├── AnnouncementLog.sol
│   ├── AcknowledgmentLog.sol
│   ├── DocumentRegistry.sol
│   └── RoleManager.sol
├── test/
│   ├── contracts.test.ts      # Tests principaux (6 scénarios)
│   └── helpers.ts
├── tests/
│   ├── announcement.test.ts   # Tests AnnouncementLog détaillés
│   ├── acknowledgment.test.ts # Tests AcknowledgmentLog détaillés
│   ├── document.test.ts       # Tests DocumentRegistry détaillés
│   └── rolemanager.test.ts    # Tests RoleManager détaillés
├── backend/
│   ├── src/
│   │   ├── server.ts
│   │   ├── services/
│   │   │   ├── blockchain.ts
│   │   │   └── llm.ts
│   │   ├── utils/
│   │   │   ├── signature.ts   # Vérification MetaMask EIP-191
│   │   │   └── tx.ts
│   │   └── tests/
│   │       └── api.integration.test.ts
│   ├── scripts/
│   │   └── api_test.js
│   └── .env.example
├── frontend/
│   ├── professor/
│   │   ├── index.html
│   │   ├── style.css
│   │   └── dashboard.js
│   └── student/
│       ├── index.html         # Annonces + Vérif doc + Chat IA
│       ├── style.css
│       └── app.js
└── hardhat.config.js
```

---

## Port occupé

**Windows :**
```cmd
netstat -ano | findstr :3001
taskkill /PID <PID> /F
```

**Mac/Linux :**
```bash
lsof -ti:3001 | xargs kill -9
```
=======
# -academic-assistant-final
>>>>>>> e77e192c7c5df0efb1c09b76cfab3cfdc532c046
