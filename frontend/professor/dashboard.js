/**
 * Professor dashboard — publish announcements, upload documents, list all announcements.
 */
const API = 'http://localhost:3001';

// ── Tabs ──────────────────────────────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`tab-${tab.dataset.tab}`)?.classList.add('active');
    if (tab.dataset.tab === 'list') loadAnnouncements();
  });
});

// ── Network health ────────────────────────────────────────────────────────────
async function checkHealth() {
  const dot = document.getElementById('networkStatus');
  try {
    const r = await fetch(`${API}/api/health`);
    dot.className = r.ok ? 'network-dot ok' : 'network-dot err';
  } catch { dot.className = 'network-dot err'; }
}
checkHealth();
setInterval(checkHealth, 15000);

// ── Char counter ──────────────────────────────────────────────────────────────
const contentInput = document.getElementById('content');
const counter = document.getElementById('contentCounter');
contentInput?.addEventListener('input', () => {
  const len = new TextEncoder().encode(contentInput.value).length;
  counter.textContent = `${len}/32`;
  counter.style.color = len > 28 ? '#f06c6c' : '';
});

// ── Result helper ─────────────────────────────────────────────────────────────
function showResult(id, data, isError = false) {
  const box = document.getElementById(id);
  if (!box) return;
  box.hidden = false;
  box.className = 'result-box ' + (isError ? 'error' : 'success');
  box.textContent = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
}

// ── Publish form ──────────────────────────────────────────────────────────────
document.getElementById('publishForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('publishBtn');
  const content = document.getElementById('content').value.trim();
  const category = document.getElementById('category').value;
  const targetGroup = document.getElementById('targetGroup').value.trim() || 'MF1';
  const senderIndex = Number(document.getElementById('senderIndex').value || 1);

  if (!content || !category) return showResult('publishResult', 'Remplissez tous les champs requis.', true);
  if (new TextEncoder().encode(content).length > 32)
    return showResult('publishResult', 'Contenu trop long (> 32 octets).', true);

  btn.disabled = true;
  btn.classList.add('btn-loading');
  try {
    const resp = await fetch(`${API}/api/announcement`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, category, targetGroup, senderIndex }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || resp.statusText);
    showResult('publishResult', data);
    e.target.reset();
    counter.textContent = '0/32';
  } catch (err) {
    showResult('publishResult', err.message, true);
  } finally {
    btn.disabled = false;
    btn.classList.remove('btn-loading');
  }
});

// ── File drop ─────────────────────────────────────────────────────────────────
const fileDrop = document.getElementById('fileDrop');
const fileInput = document.getElementById('docFile');
const fileSelected = document.getElementById('fileSelected');

fileDrop?.addEventListener('dragover', e => { e.preventDefault(); fileDrop.classList.add('dragging'); });
fileDrop?.addEventListener('dragleave', () => fileDrop.classList.remove('dragging'));
fileDrop?.addEventListener('drop', e => {
  e.preventDefault();
  fileDrop.classList.remove('dragging');
  if (e.dataTransfer.files[0]) {
    fileInput.files = e.dataTransfer.files;
    fileSelected.textContent = e.dataTransfer.files[0].name;
  }
});
fileInput?.addEventListener('change', () => {
  fileSelected.textContent = fileInput.files[0]?.name || '';
});

// ── Document form ─────────────────────────────────────────────────────────────
document.getElementById('docForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('docBtn');
  const file = fileInput.files[0];
  if (!file) return showResult('docResult', 'Veuillez sélectionner un fichier.', true);

  const targetGroup = document.getElementById('docGroup').value.trim() || 'MF1';
  const senderIndex = Number(document.getElementById('docSenderIndex').value || 1);

  btn.disabled = true;
  btn.classList.add('btn-loading');
  try {
    const buf = await file.arrayBuffer();
    const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
    const resp = await fetch(`${API}/api/document`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, fileBufferBase64: b64, targetGroup, senderIndex }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || resp.statusText);
    showResult('docResult', data);
  } catch (err) {
    showResult('docResult', err.message, true);
  } finally {
    btn.disabled = false;
    btn.classList.remove('btn-loading');
  }
});

// ── List announcements ────────────────────────────────────────────────────────
async function loadAnnouncements() {
  const group = document.getElementById('filterGroup')?.value.trim();
  const grid = document.getElementById('announcements');
  grid.innerHTML = '<div class="empty-state">Chargement…</div>';
  try {
    const url = `${API}/api/announcements${group ? `?group=${encodeURIComponent(group)}` : ''}`;
    const resp = await fetch(url);
    const { items, error } = await resp.json();
    if (error) throw new Error(error);
    if (!items?.length) { grid.innerHTML = '<div class="empty-state">Aucune annonce trouvée.</div>'; return; }
    grid.innerHTML = '';
    items.forEach(it => {
      const card = document.createElement('div');
      card.className = 'announcement-card';
      const ts = it.timestamp ? new Date(it.timestamp * 1000).toLocaleString('fr-FR') : '—';
      card.innerHTML = `
        <div class="card-header">
          <span class="card-id">#${it.id}</span>
          <span class="card-category">${it.category}</span>
        </div>
        <div class="card-hash">${it.contentHash}</div>
        <div class="card-meta">
          <span class="card-group">${it.targetGroup}</span>
          <span class="card-time">${ts}</span>
        </div>`;
      grid.appendChild(card);
    });
  } catch (err) {
    grid.innerHTML = `<div class="empty-state" style="color:var(--danger)">Erreur: ${err.message}</div>`;
  }
}

document.getElementById('refreshBtn')?.addEventListener('click', loadAnnouncements);
document.getElementById('filterGroup')?.addEventListener('keyup', (e) => {
  if (e.key === 'Enter') loadAnnouncements();
});
