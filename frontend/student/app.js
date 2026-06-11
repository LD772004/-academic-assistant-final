/**
 * Student app — announcements, MetaMask acknowledgment, document verifier, AI chat.
 */
const API = 'http://localhost:3001';
let currentAccount = null;

// ── Tabs ──────────────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`tab-${tab.dataset.tab}`)?.classList.add('active');
  });
});

// ── Health ────────────────────────────────────────────────────────────────────
const netDot = document.getElementById('netDot');
async function checkHealth() {
  try {
    const r = await fetch(`${API}/api/health`);
    netDot.className = r.ok ? 'net-dot ok' : 'net-dot err';
  } catch { netDot.className = 'net-dot err'; }
}
checkHealth();
setInterval(checkHealth, 15000);

// ── MetaMask wallet ────────────────────────────────────────────────────────────
const walletBtn = document.getElementById('walletBtn');
const walletAddrEl = document.getElementById('walletAddress');

walletBtn?.addEventListener('click', async () => {
  if (!window.ethereum) return alert('MetaMask non détecté. Installez l\'extension MetaMask.');
  try {
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    currentAccount = accounts[0];
    walletBtn.textContent = currentAccount.slice(0, 6) + '…' + currentAccount.slice(-4);
    walletBtn.classList.add('connected');
    walletAddrEl.textContent = currentAccount;
  } catch (err) {
    alert('Connexion wallet refusée: ' + err.message);
  }
});

if (window.ethereum) {
  window.ethereum.on('accountsChanged', (accounts) => {
    currentAccount = accounts[0] || null;
    walletAddrEl.textContent = currentAccount || '';
    if (currentAccount) {
      walletBtn.textContent = currentAccount.slice(0, 6) + '…' + currentAccount.slice(-4);
      walletBtn.classList.add('connected');
    } else {
      walletBtn.textContent = 'Connecter wallet';
      walletBtn.classList.remove('connected');
    }
  });
}

// ── Feed ──────────────────────────────────────────────────────────────────────
const feedList = document.getElementById('feedList');
const acknowledged = new Set();

async function loadFeed() {
  const group = document.getElementById('groupFilter').value.trim();
  feedList.innerHTML = '<div class="loading">Chargement…</div>';
  try {
    const url = `${API}/api/announcements${group ? `?group=${encodeURIComponent(group)}` : ''}`;
    const resp = await fetch(url);
    const { items, error } = await resp.json();
    if (error) throw new Error(error);
    if (!items?.length) { feedList.innerHTML = '<div class="loading">Aucune annonce pour ce groupe.</div>'; return; }

    feedList.innerHTML = '';
    items.forEach(it => {
      const ts = it.timestamp ? new Date(it.timestamp * 1000).toLocaleString('fr-FR') : '—';
      const item = document.createElement('div');
      item.className = 'feed-item';
      item.dataset.id = it.id;
      const isDone = acknowledged.has(it.id);
      item.innerHTML = `
        <span class="feed-id">#${it.id}</span>
        <div class="feed-body">
          <div class="feed-hash">${it.contentHash}</div>
          <div class="feed-tags">
            <span class="tag tag-category">${it.category}</span>
            <span class="tag tag-group">${it.targetGroup}</span>
          </div>
          <div class="feed-time">${ts}</div>
        </div>
        <button class="ack-btn ${isDone ? 'done' : ''}" data-id="${it.id}" ${isDone ? 'disabled' : ''}>
          ${isDone ? '✓ Lu' : "J'ai lu"}
        </button>`;
      feedList.appendChild(item);
    });

    feedList.querySelectorAll('.ack-btn:not(.done)').forEach(btn => {
      btn.addEventListener('click', () => handleAcknowledge(Number(btn.dataset.id), btn));
    });
  } catch (err) {
    feedList.innerHTML = `<div class="loading" style="color:var(--danger)">Erreur: ${err.message}</div>`;
  }
}

async function handleAcknowledge(id, btn) {
  if (!window.ethereum) { await submitAck(id, btn, null, null); return; }
  if (!currentAccount) {
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' }).catch(() => []);
    currentAccount = accounts[0] || null;
    if (!currentAccount) return alert('Connectez votre wallet pour signer.');
    walletBtn.textContent = currentAccount.slice(0, 6) + '…' + currentAccount.slice(-4);
    walletBtn.classList.add('connected');
    walletAddrEl.textContent = currentAccount;
  }
  btn.disabled = true;
  btn.textContent = 'Signature…';
  try {
    const message = `I acknowledge announcement ${id}`;
    const sig = await window.ethereum.request({ method: 'personal_sign', params: [message, currentAccount] });
    await submitAck(id, btn, sig, currentAccount);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "J'ai lu";
    alert('Signature refusée: ' + err.message);
  }
}

async function submitAck(id, btn, signature, signer) {
  btn.disabled = true;
  btn.textContent = 'Envoi…';
  try {
    const body = { senderIndex: 2 };
    if (signature && signer) { body.signature = signature; body.signer = signer; }
    const resp = await fetch(`${API}/api/acknowledge/${id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || resp.statusText);
    acknowledged.add(id);
    btn.textContent = '✓ Lu';
    btn.classList.add('done');
    btn.disabled = true;
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "J'ai lu";
    alert('Erreur acknowledgment: ' + err.message);
  }
}

document.getElementById('refreshFeedBtn')?.addEventListener('click', loadFeed);
document.getElementById('groupFilter')?.addEventListener('keyup', e => { if (e.key === 'Enter') loadFeed(); });
loadFeed();

// ── Document verifier ─────────────────────────────────────────────────────────
const verifyDrop = document.getElementById('verifyDrop');
const verifyFileInput = document.getElementById('verifyFile');
const verifySelected = document.getElementById('verifySelected');
const verifyHashDisplay = document.getElementById('verifyHashDisplay');
const verifyHashValue = document.getElementById('verifyHashValue');
const verifyBtn = document.getElementById('verifyBtn');
const verifyResult = document.getElementById('verifyResult');

let currentFileHash = null;

// Compute SHA-256 using Web Crypto API
async function sha256Hex(buffer) {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function handleVerifyFile(file) {
  if (!file) return;
  verifySelected.textContent = file.name;
  verifyResult.hidden = true;
  verifyBtn.disabled = true;
  currentFileHash = null;

  try {
    const buf = await file.arrayBuffer();
    const hex = await sha256Hex(buf);
    currentFileHash = '0x' + hex;
    verifyHashValue.textContent = currentFileHash;
    verifyHashDisplay.hidden = false;
    verifyBtn.disabled = false;
  } catch (err) {
    verifySelected.textContent = 'Erreur lecture fichier: ' + err.message;
  }
}

verifyDrop?.addEventListener('dragover', e => { e.preventDefault(); verifyDrop.classList.add('dragging'); });
verifyDrop?.addEventListener('dragleave', () => verifyDrop.classList.remove('dragging'));
verifyDrop?.addEventListener('drop', e => {
  e.preventDefault();
  verifyDrop.classList.remove('dragging');
  if (e.dataTransfer.files[0]) handleVerifyFile(e.dataTransfer.files[0]);
});
verifyFileInput?.addEventListener('change', () => {
  if (verifyFileInput.files[0]) handleVerifyFile(verifyFileInput.files[0]);
});

verifyBtn?.addEventListener('click', async () => {
  if (!currentFileHash) return;
  verifyBtn.disabled = true;
  verifyBtn.textContent = 'Vérification…';
  verifyResult.hidden = true;

  try {
    // Check against all announcements (try verify endpoint for id 1..N)
    // We use /api/verify/:id?content=... — but for documents we check DocumentRegistry directly
    // via the document hash. We try each announcement id up to 20.
    const listResp = await fetch(`${API}/api/announcements`);
    const { items } = await listResp.json();
    const total = items?.length || 0;

    let found = false;
    // Check as document hash via /api/document-verify endpoint
    // Fallback: compare hash with each announcement contentHash directly
    for (const it of (items || [])) {
      if (it.contentHash && it.contentHash.toLowerCase() === currentFileHash.toLowerCase()) {
        found = true;
        break;
      }
    }

    // Also try the verify endpoint for document (using backend document check)
    if (!found) {
      const docResp = await fetch(`${API}/api/document-verify?hash=${encodeURIComponent(currentFileHash)}`);
      if (docResp.ok) {
        const docData = await docResp.json();
        if (docData.verified) found = true;
      }
    }

    verifyResult.hidden = false;
    if (found) {
      verifyResult.className = 'verify-result ok';
      verifyResult.innerHTML = '<span class="vr-icon">✅</span><span>Document vérifié — hash enregistré on-chain. Ce fichier n\'a pas été modifié.</span>';
    } else {
      verifyResult.className = 'verify-result fail';
      verifyResult.innerHTML = '<span class="vr-icon">❌</span><span>Document introuvable on-chain — hash non enregistré ou fichier modifié.</span>';
    }
  } catch (err) {
    verifyResult.hidden = false;
    verifyResult.className = 'verify-result fail';
    verifyResult.innerHTML = `<span class="vr-icon">⚠️</span><span>Erreur: ${err.message}</span>`;
  } finally {
    verifyBtn.disabled = false;
    verifyBtn.textContent = '⛓ Vérifier on-chain';
  }
});

// ── Chat ──────────────────────────────────────────────────────────────────────
const chatMessages = document.getElementById('chatMessages');
const chatForm = document.getElementById('chatForm');
const questionInput = document.getElementById('questionInput');
const sendBtn = document.getElementById('sendBtn');

function appendBubble(text, role) {
  const div = document.createElement('div');
  div.className = `chat-bubble ${role}`;
  div.innerHTML = `<div class="text">${escapeHtml(text)}</div>
    <div class="meta">${role === 'user' ? 'Vous' : 'Assistant IA'} · ${new Date().toLocaleTimeString('fr-FR')}</div>`;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return div;
}

function escapeHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>');
}

chatForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const question = questionInput.value.trim();
  const group = document.getElementById('groupInput').value.trim() || 'MF1';
  if (!question) return;
  questionInput.value = '';
  chatMessages.querySelector('.chat-intro')?.remove();
  appendBubble(question, 'user');
  sendBtn.disabled = true;
  const thinkingBubble = appendBubble('…', 'ai');
  try {
    const resp = await fetch(`${API}/api/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, group }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || resp.statusText);
    thinkingBubble.innerHTML = `<div class="text">${escapeHtml(data.answer || '')}</div>
      <div class="meta">Assistant IA · ${new Date().toLocaleTimeString('fr-FR')}</div>`;
  } catch (err) {
    thinkingBubble.innerHTML = `<div class="text" style="color:var(--danger)">Erreur: ${err.message}</div>`;
  } finally {
    sendBtn.disabled = false;
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }
});
