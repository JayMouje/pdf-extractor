/* =============================================
   DocuExtract — Frontend Application Logic
   ============================================= */

const API = '/.netlify/functions';
let authToken = localStorage.getItem('de_token') || null;
let currentUser = null;
let currentDocId = null;
let currentDocText = '';
let currentDocFilename = '';

// ─── INIT ────────────────────────────────────────
window.addEventListener('DOMContentLoaded', async () => {
  if (authToken) {
    await loadDashboard();
  } else {
    showPage('auth');
  }
});

// ─── PAGE ROUTING ───────────────────────────────
function showPage(page) {
  document.getElementById('auth-page').classList.toggle('active', page === 'auth');
  document.getElementById('auth-page').classList.toggle('hidden', page !== 'auth');
  document.getElementById('dashboard-page').classList.toggle('hidden', page !== 'dashboard');
}

function showLogin() {
  document.getElementById('login-form').classList.remove('hidden');
  document.getElementById('register-form').classList.add('hidden');
  clearError('login-error');
}

function showRegister() {
  document.getElementById('register-form').classList.remove('hidden');
  document.getElementById('login-form').classList.add('hidden');
  clearError('register-error');
}

function showTab(tab) {
  ['upload', 'history', 'activity'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.toggle('active', t === tab);
    document.getElementById(`tab-${t}`).classList.toggle('hidden', t !== tab);
    document.getElementById(`nav-${t}`).classList.toggle('active', t === tab);
  });
  if (tab === 'history') loadHistory();
  if (tab === 'activity') loadActivity();
}

// ─── AUTH ────────────────────────────────────────
async function handleLogin() {
  const email = val('login-email');
  const password = val('login-password');
  if (!email || !password) return showError('login-error', 'Please fill in all fields');

  setLoading('login-btn', true);
  clearError('login-error');
  try {
    const res = await api('POST', '/auth-login', { email, password });
    authToken = res.token;
    currentUser = res.user;
    localStorage.setItem('de_token', authToken);
    await loadDashboard();
  } catch (e) {
    showError('login-error', e.message);
  } finally {
    setLoading('login-btn', false);
  }
}

async function handleRegister() {
  const fullName = val('reg-name');
  const email = val('reg-email');
  const password = val('reg-password');
  if (!email || !password) return showError('register-error', 'Please fill in all fields');
  if (password.length < 8) return showError('register-error', 'Password must be at least 8 characters');

  setLoading('register-btn', true);
  clearError('register-error');
  try {
    const res = await api('POST', '/auth-register', { email, password, fullName });
    authToken = res.token;
    currentUser = res.user;
    localStorage.setItem('de_token', authToken);
    await loadDashboard();
  } catch (e) {
    showError('register-error', e.message);
  } finally {
    setLoading('register-btn', false);
  }
}

async function handleLogout() {
  authToken = null;
  currentUser = null;
  localStorage.removeItem('de_token');
  showPage('auth');
  showLogin();
}

// ─── DASHBOARD LOAD ─────────────────────────────
async function loadDashboard() {
  showPage('dashboard');
  try {
    const data = await api('GET', '/auth-me');
    currentUser = data.user;
    const name = currentUser.fullName || currentUser.email.split('@')[0];
    document.getElementById('sidebar-user-name').textContent = name;
    document.getElementById('sidebar-user-email').textContent = currentUser.email;
    document.getElementById('user-avatar-text').textContent = name[0].toUpperCase();
    document.getElementById('stat-total').textContent = data.stats.totalPdfs;
    document.getElementById('stat-done').textContent = data.stats.completedPdfs;
    document.getElementById('stat-words').textContent = formatNumber(data.stats.totalWords);
  } catch {
    handleLogout();
  }
}

// ─── PDF UPLOAD ──────────────────────────────────
let selectedFile = null;

function handleFileSelect(event) {
  const file = event.target.files[0];
  if (file) setFile(file);
}

function handleDrop(event) {
  event.preventDefault();
  document.getElementById('drop-zone').classList.remove('drag-over');
  const file = event.dataTransfer.files[0];
  if (!file) return;
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    return toast('Only PDF files are supported', 'error');
  }
  setFile(file);
}

function setFile(file) {
  selectedFile = file;
  document.getElementById('drop-zone').classList.add('hidden');
  document.getElementById('file-preview').classList.remove('hidden');
  document.getElementById('preview-name').textContent = file.name;
  document.getElementById('preview-size').textContent = formatBytes(file.size);
  document.getElementById('result-card').classList.add('hidden');
}

function clearFile() {
  selectedFile = null;
  document.getElementById('drop-zone').classList.remove('hidden');
  document.getElementById('file-preview').classList.add('hidden');
  document.getElementById('pdf-file-input').value = '';
  document.getElementById('result-card').classList.add('hidden');
}

async function extractPDF() {
  if (!selectedFile) return;
  if (selectedFile.size > 10 * 1024 * 1024) return toast('File exceeds 10MB limit', 'error');

  setLoading('extract-btn', true);
  try {
    const base64 = await fileToBase64(selectedFile);
    const res = await api('POST', '/pdf-extract', {
      fileData: base64,
      filename: selectedFile.name,
      fileSize: selectedFile.size,
    });

    currentDocText = res.extractedText;
    currentDocFilename = selectedFile.name;
    showResult(res);
    await loadDashboard(); // refresh stats
    toast('Text extracted successfully!', 'success');
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    setLoading('extract-btn', false);
  }
}

function showResult(res) {
  const doc = res.document;
  document.getElementById('result-card').classList.remove('hidden');
  document.getElementById('result-meta').textContent = doc.filename;
  document.getElementById('result-stats').innerHTML = `
    <div class="result-stat">Pages: <span>${doc.pageCount}</span></div>
    <div class="result-stat">Words: <span>${formatNumber(doc.wordCount)}</span></div>
    <div class="result-stat">Characters: <span>${formatNumber(doc.charCount)}</span></div>
    <div class="result-stat">Size: <span>${formatBytes(doc.fileSize)}</span></div>
  `;
  document.getElementById('result-text').textContent = res.extractedText || '(No text found in this PDF)';
  document.getElementById('result-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function copyText() {
  navigator.clipboard.writeText(currentDocText).then(() => toast('Copied to clipboard!', 'success'));
}

function downloadText() {
  downloadFile(currentDocText, currentDocFilename.replace('.pdf', '.txt'));
}

// ─── HISTORY ─────────────────────────────────────
async function loadHistory() {
  show('history-loading'); hide('history-empty'); hide('history-grid');
  try {
    const res = await api('GET', '/pdf-list');
    hide('history-loading');
    if (!res.documents.length) { show('history-empty'); return; }
    show('history-grid');
    document.getElementById('history-grid').innerHTML = res.documents.map(d => `
      <div class="doc-card" onclick="openDoc('${d.id}')">
        <div class="doc-card-icon">📄</div>
        <div class="doc-card-name">${escapeHtml(d.filename)}</div>
        <div class="doc-card-meta">${formatDate(d.createdAt)}</div>
        <div class="doc-card-footer">
          <span class="doc-status status-${d.status}">${d.status}</span>
          <span style="font-size:0.78rem;color:var(--text-muted)">${d.wordCount ? formatNumber(d.wordCount) + ' words' : ''}</span>
        </div>
      </div>
    `).join('');
  } catch (e) {
    hide('history-loading');
    toast(e.message, 'error');
  }
}

async function openDoc(docId) {
  currentDocId = docId;
  try {
    const res = await api('GET', `/pdf-document?id=${docId}`);
    const doc = res.document;
    currentDocText = doc.extractedText || '';
    currentDocFilename = doc.filename;

    document.getElementById('modal-title').textContent = doc.filename;
    document.getElementById('modal-meta').innerHTML = `
      <span>📄 ${doc.pageCount || '?'} pages</span>
      <span>📝 ${formatNumber(doc.wordCount || 0)} words</span>
      <span>📦 ${formatBytes(doc.fileSize || 0)}</span>
      <span>🕑 ${formatDate(doc.createdAt)}</span>
    `;
    document.getElementById('modal-text').textContent = doc.extractedText || '(No text available)';
    document.getElementById('doc-modal').classList.remove('hidden');
  } catch (e) {
    toast(e.message, 'error');
  }
}

function closeModal() {
  document.getElementById('doc-modal').classList.add('hidden');
  currentDocId = null;
}

function copyModalText() {
  navigator.clipboard.writeText(currentDocText).then(() => toast('Copied!', 'success'));
}

function downloadModalText() {
  downloadFile(currentDocText, currentDocFilename.replace('.pdf', '.txt'));
}

async function deleteDoc() {
  if (!currentDocId) return;
  if (!confirm('Delete this document? This cannot be undone.')) return;
  try {
    await api('DELETE', `/pdf-delete?id=${currentDocId}`);
    closeModal();
    toast('Document deleted', 'success');
    loadHistory();
    loadDashboard();
  } catch (e) {
    toast(e.message, 'error');
  }
}

// ─── ACTIVITY ────────────────────────────────────
const ACTION_LABELS = {
  USER_REGISTERED: { label: '🎉 Account created', dot: 'register' },
  USER_LOGIN: { label: '🔑 Signed in', dot: 'login' },
  PDF_UPLOADED: { label: '⬆ PDF uploaded', dot: 'upload' },
  PDF_EXTRACTED: { label: '⚡ Text extracted', dot: 'extract' },
  PDF_VIEWED: { label: '👁 Document viewed', dot: 'view' },
  PDF_DELETED: { label: '🗑 Document deleted', dot: 'delete' },
};

async function loadActivity() {
  show('activity-loading'); hide('activity-empty'); hide('activity-list');
  try {
    const res = await api('GET', '/user-activity?limit=50');
    hide('activity-loading');
    if (!res.activities.length) { show('activity-empty'); return; }
    show('activity-list');
    document.getElementById('activity-list').innerHTML = res.activities.map(a => {
      const info = ACTION_LABELS[a.action] || { label: a.action, dot: 'other' };
      const meta = a.metadata?.filename ? ` — ${escapeHtml(a.metadata.filename)}` : '';
      return `
        <div class="activity-item">
          <div class="activity-dot ${info.dot}"></div>
          <div class="activity-action">${info.label}${meta}</div>
          <div class="activity-time">${formatDate(a.createdAt)}</div>
        </div>
      `;
    }).join('');
  } catch (e) {
    hide('activity-loading');
    toast(e.message, 'error');
  }
}

// ─── API HELPER ──────────────────────────────────
async function api(method, path, body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (authToken) opts.headers['Authorization'] = `Bearer ${authToken}`;
  if (body) opts.body = JSON.stringify(body);

  const res = await fetch(`${API}${path}`, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// ─── UTILITIES ───────────────────────────────────
function val(id) { return document.getElementById(id).value.trim(); }
function show(id) { document.getElementById(id).classList.remove('hidden'); }
function hide(id) { document.getElementById(id).classList.add('hidden'); }
function showError(id, msg) { const el = document.getElementById(id); el.textContent = msg; el.classList.remove('hidden'); }
function clearError(id) { const el = document.getElementById(id); el.textContent = ''; el.classList.add('hidden'); }

function setLoading(btnId, loading) {
  const btn = document.getElementById(btnId);
  btn.querySelector('.btn-text').classList.toggle('hidden', loading);
  btn.querySelector('.btn-spinner').classList.toggle('hidden', !loading);
  btn.disabled = loading;
}

function togglePass(inputId, btn) {
  const inp = document.getElementById(inputId);
  inp.type = inp.type === 'password' ? 'text' : 'password';
  btn.textContent = inp.type === 'password' ? '👁' : '🙈';
}

function formatBytes(b) {
  if (!b) return '0 B';
  const units = ['B', 'KB', 'MB'];
  let i = 0;
  while (b >= 1024 && i < units.length - 1) { b /= 1024; i++; }
  return `${b.toFixed(1)} ${units[i]}`;
}

function formatNumber(n) {
  return (n || 0).toLocaleString();
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function downloadFile(text, filename) {
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

let toastTimer = null;
function toast(msg, type = 'info') {
  const el = document.getElementById('toast');
  el.textContent = (type === 'success' ? '✅ ' : type === 'error' ? '❌ ' : 'ℹ️ ') + msg;
  el.className = `toast ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast hidden'; }, 3500);
}
