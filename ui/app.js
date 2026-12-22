// open HoDroid - painel web (v0.2)
// Licenca: AGPL-3.0-or-later
'use strict';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

// ---------- util ----------
async function api(path, opts) {
  const res = await fetch(path, opts);
  if (!res.ok) {
    let msg = res.status + ' ' + res.statusText;
    try { msg = (await res.json()).error || msg; } catch (_) {}
    throw new Error(msg);
  }
  return res.headers.get('content-type')?.includes('json') ? res.json() : res;
}

function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, ms);
}

function humanSize(n) {
  if (!n) return '0 B';
  if (n < 1024) return n + ' B';
  const u = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return n.toFixed(1) + ' ' + u[i];
}

function fmtDate(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function iconFor(name, dir) {
  if (dir) return '📁';
  const ext = name.split('.').pop().toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) return '🖼️';
  if (['mp4', 'mkv', 'webm'].includes(ext)) return '🎬';
  if (['mp3', 'ogg', 'wav', 'm4a'].includes(ext)) return '🎵';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return '🗜️';
  if (['apk', 'exe', 'msi'].includes(ext)) return '📦';
  if (['pdf'].includes(ext)) return '📕';
  if (['txt', 'md', 'json', 'js', 'ts', 'html', 'css', 'py', 'sh', 'kt', 'java'].includes(ext)) return '📄';
  return '📎';
}

// ---------- tema ----------
const SKIN_KEY = 'openhobroid.skin.v2';
const GLASS_KEY = 'openhobroid.glass';
function applySkin(skin) {
  document.documentElement.dataset.skin = skin;
  $('#skinSelect').value = skin;
  localStorage.setItem(SKIN_KEY, skin);
}
function applyGlass(on) {
  document.documentElement.dataset.glass = on ? 'on' : 'off';
  $('#glassToggle').checked = on;
  localStorage.setItem(GLASS_KEY, on ? '1' : '0');
}
applySkin(localStorage.getItem(SKIN_KEY) || 'openhobroid-red');
applyGlass(localStorage.getItem(GLASS_KEY) !== '0');
$('#skinSelect').addEventListener('change', (e) => applySkin(e.target.value));
$('#glassToggle').addEventListener('change', (e) => applyGlass(e.target.checked));

// ---------- navegação ----------
function go(tab) {
  $$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  $$('.tab').forEach((s) => s.classList.toggle('active', s.id === 'tab-' + tab));
  location.hash = tab;
}
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b) go(b.dataset.tab);
});
document.addEventListener('click', (e) => {
  const q = e.target.closest('[data-goto]');
  if (q) go(q.dataset.goto);
});
window.addEventListener('hashchange', () => {
  const tab = location.hash.slice(1);
  if (tab) go(tab);
});
if (location.hash) go(location.hash.slice(1));

// ---------- relógio ----------
function tickClock() {
  const now = new Date();
  $('#clock').textContent = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  $('#clockDate').textContent = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}
tickClock();
setInterval(tickClock, 10_000);

// ---------- status ----------
function uptimeText(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return (h ? h + ' h ' : '') + m + ' min';
}
async function refreshStatus() {
  const pill = $('#statusPill');
  try {
    const st = await api('/api/status');
    pill.textContent = 'online';
    pill.className = 'pill ok';
    $('#stHost').textContent = st.host;
    $('#stPlatform').textContent = st.platform;
    $('#stPort').textContent = st.port;
    $('#stUptime').textContent = uptimeText(st.uptime);
    if (st.disk) {
      const pct = Math.round((st.disk.used / st.disk.total) * 100);
      $('#diskBar').style.width = pct + '%';
      $('#diskText').textContent = `${humanSize(st.disk.used)} usados de ${humanSize(st.disk.total)} (${pct}%) · ${humanSize(st.disk.free)} livres`;
    }
  } catch (e) {
    pill.textContent = 'offline';
    pill.className = 'pill bad';
  }
}
refreshStatus();
setInterval(refreshStatus, 30_000);

// ---------- sistema ----------
async function refreshSystem() {
  try {
    const s = await api('/api/sysinfo');
    $('#cpuPct').textContent = s.cpu + '%';
    $('#cpuBar').style.width = s.cpu + '%';
    $('#cpuSub').textContent = `${s.cores} núcleos · ${s.arch}`;
    const memUsed = s.memTotal - s.memFree;
    const memPct = Math.round((memUsed / s.memTotal) * 100);
    $('#memBar').style.width = memPct + '%';
    $('#memText').textContent = `${humanSize(memUsed)} de ${humanSize(s.memTotal)} (${memPct}%) · ${humanSize(s.memFree)} livres`;
    $('#syHost').textContent = s.host;
    $('#syPlatform').textContent = s.platform;
    $('#syArch').textContent = s.arch;
    $('#syUptime').textContent = uptimeText(s.uptime);
    $('#syNode').textContent = s.node;
  } catch (e) { /* servidor fora */ }
}
refreshSystem();
setInterval(refreshSystem, 4000);

// ---------- arquivos ----------
let cwd = '';
async function loadFiles(rel = '') {
  try {
    const data = await api('/api/files?path=' + encodeURIComponent(rel));
    cwd = data.path;
    $('#crumbs').textContent = '/' + cwd;
    const list = $('#fileList');
    list.innerHTML = '';
    for (const it of data.items) {
      const row = document.createElement('div');
      row.className = 'file' + (it.dir ? ' dir' : '');
      row.innerHTML = `
        <span class="fi">${iconFor(it.name, it.dir)}</span>
        <span class="fn">${it.name}</span>
        <span class="fm">${it.dir ? 'pasta' : humanSize(it.size)} · ${fmtDate(it.mtime)}</span>
        <button class="del" title="Apagar">🗑️</button>`;
      row.addEventListener('click', (e) => {
        if (e.target.closest('.del')) return;
        if (it.dir) loadFiles(joinPath(cwd, it.name));
        else window.open('/api/file?path=' + encodeURIComponent(joinPath(cwd, it.name)), '_blank');
      });
      row.querySelector('.del').addEventListener('click', async () => {
        if (!confirm('Apagar "' + it.name + '"?')) return;
        try {
          await api('/api/file?path=' + encodeURIComponent(joinPath(cwd, it.name)), { method: 'DELETE' });
          toast('Apagado: ' + it.name);
          loadFiles(cwd);
        } catch (err) { toast('Erro: ' + err.message); }
      });
      list.appendChild(row);
    }
    if (!data.items.length) list.innerHTML = '<p class="sub">Pasta vazia — envie um arquivo pra começar.</p>';
  } catch (e) { toast('Erro: ' + e.message); }
}
function joinPath(a, b) { return (a ? a + '/' : '') + b; }
$('#upBtn').addEventListener('click', () => {
  if (!cwd) return;
  const parts = cwd.split('/');
  parts.pop();
  loadFiles(parts.join('/'));
});
$('#fileInput').addEventListener('change', async (e) => {
  for (const f of e.target.files) {
    try {
      await api('/api/upload?path=' + encodeURIComponent(cwd) + '&name=' + encodeURIComponent(f.name), {
        method: 'POST',
        body: f,
      });
      toast('Enviado: ' + f.name);
    } catch (err) { toast('Falha em ' + f.name + ': ' + err.message); }
  }
  e.target.value = '';
  loadFiles(cwd);
});
loadFiles('');

// ---------- painel / deck ----------
let deck = { buttons: [] };
let editing = false;
let editIndex = -1;

async function loadDeck() {
  try { deck = await api('/api/deck'); } catch (e) { deck = { buttons: [] }; }
  renderDeck();
}
function renderDeck() {
  const el = $('#deck');
  el.innerHTML = '';
  el.classList.toggle('editing', editing);
  deck.buttons.forEach((b, i) => {
    const btn = document.createElement('button');
    btn.className = 'deck-btn';
    btn.innerHTML = `<span class="di">${b.icon || '🔘'}</span><span class="dl">${b.label || ''}</span>
      <span class="edit"><button title="Editar" data-act="edit">✏️</button><button title="Apagar" data-act="del">🗑️</button></span>`;
    btn.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'edit') return openDeckForm(i);
      if (act === 'del') return deleteDeckButton(i);
      if (editing) return;
      runDeckButton(b);
    });
    el.appendChild(btn);
  });
  if (editing) {
    const add = document.createElement('button');
    add.className = 'deck-btn add';
    add.innerHTML = '<span class="di">＋</span><span class="dl">Novo botão</span>';
    add.addEventListener('click', () => openDeckForm(-1));
    el.appendChild(add);
  }
}
async function runDeckButton(b) {
  if (b.type === 'url') return window.open(b.value, '_blank');
  if (b.type === 'text') {
    try { await navigator.clipboard.writeText(b.value); toast('Copiado: ' + b.value); }
    catch (_) { toast('Não consegui copiar 😕'); }
    return;
  }
  if (b.type === 'goto') return go(b.value);
  // acoes executadas pelo servidor
  toast('Executando…', 1200);
  try {
    const r = await api('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: b.type, value: b.value }),
    });
    const out = (r.stdout || '').trim();
    if (r.code !== 0 || r.stderr) toast('Erro: ' + ((r.stderr || out).slice(0, 80) || 'falhou'), 3200);
    else toast(out ? 'OK: ' + out.slice(0, 60) : 'Feito ✅');
  } catch (e) { toast('Erro: ' + e.message, 3200); }
}
$('#editDeckBtn').addEventListener('click', () => {
  editing = !editing;
  $('#editDeckBtn').textContent = editing ? '✔ Pronto' : '✏️ Editar';
  $('#deckForm').hidden = true;
  renderDeck();
});
const DECK_PLACEHOLDERS = {
  url: 'https://exemplo.com',
  text: 'Texto que será copiado',
  goto: 'files | deck | terminal | system | notes | screen | settings',
  cmd: 'ex.: explorer .',
  app: 'ex.: C:\\Windows\\System32\\notepad.exe',
  keys: 'ex.: ctrl+shift+m',
  media: 'playpause | next | prev | stop | mute | volup | voldown',
  sys: 'lock | sleep',
};
function updateDeckPlaceholder() {
  const t = $('#deckType').value;
  $('#deckValue').placeholder = DECK_PLACEHOLDERS[t] || '';
}
$('#deckType').addEventListener('change', updateDeckPlaceholder);
function openDeckForm(i) {
  editIndex = i;
  const f = $('#deckForm');
  f.hidden = false;
  $('#deckFormTitle').textContent = i >= 0 ? 'Editar botão' : 'Novo botão';
  const b = i >= 0 ? deck.buttons[i] : { icon: '', label: '', type: 'url', value: '' };
  $('#deckIcon').value = b.icon || '';
  $('#deckLabel').value = b.label || '';
  $('#deckType').value = b.type || 'url';
  $('#deckValue').value = b.value || '';
  updateDeckPlaceholder();
}
$('#deckCancel').addEventListener('click', () => { $('#deckForm').hidden = true; });
$('#deckForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = {
    icon: $('#deckIcon').value.trim() || '🔘',
    label: $('#deckLabel').value.trim(),
    type: $('#deckType').value,
    value: $('#deckValue').value.trim(),
  };
  if (editIndex >= 0) deck.buttons[editIndex] = b;
  else deck.buttons.push(b);
  await saveDeck();
  $('#deckForm').hidden = true;
  renderDeck();
});
async function deleteDeckButton(i) {
  deck.buttons.splice(i, 1);
  await saveDeck();
  renderDeck();
}
async function saveDeck() {
  try {
    await api('/api/deck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(deck),
    });
    toast('Painel salvo');
  } catch (e) { toast('Erro ao salvar: ' + e.message); }
}
loadDeck();

// ---------- terminal ----------
const termOut = $('#termOut');
const history = [];
let histIdx = -1;

function termAppend(text, cls) {
  const span = document.createElement('span');
  if (cls) span.className = cls;
  span.textContent = text;
  termOut.appendChild(span);
  termOut.scrollTop = termOut.scrollHeight;
}

$('#termForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#termInput');
  const cmd = input.value.trim();
  if (!cmd) return;
  history.push(cmd);
  histIdx = history.length;
  input.value = '';
  termAppend('\n$ ' + cmd + '\n', 'cmd');
  try {
    const r = await api('/api/exec', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cmd }),
    });
    if (r.stdout) termAppend(r.stdout.replace(/\s+$/, '') + '\n');
    if (r.stderr) termAppend(r.stderr.replace(/\s+$/, '') + '\n', 'err');
    if (r.code !== 0) termAppend('[saiu com código ' + r.code + ']\n', 'err');
  } catch (err) {
    termAppend('[erro: ' + err.message + ']\n', 'err');
  }
});

$('#termInput').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' && histIdx > 0) {
    histIdx--;
    $('#termInput').value = history[histIdx] || '';
    e.preventDefault();
  } else if (e.key === 'ArrowDown') {
    histIdx = Math.min(history.length, histIdx + 1);
    $('#termInput').value = history[histIdx] || '';
    e.preventDefault();
  }
});

$('#clearTerm').addEventListener('click', () => { termOut.textContent = ''; });

// ---------- notas ----------
const notesArea = $('#notesArea');
let notesTimer = null;
async function loadNotes() {
  try {
    const n = await api('/api/notes');
    notesArea.value = n.text || '';
  } catch (_) { /* servidor fora */ }
}
notesArea.addEventListener('input', () => {
  $('#notesState').textContent = 'salvando…';
  clearTimeout(notesTimer);
  notesTimer = setTimeout(async () => {
    try {
      await api('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: notesArea.value }),
      });
      $('#notesState').textContent = 'salvo';
    } catch (e) {
      $('#notesState').textContent = 'erro: ' + e.message;
    }
  }, 700);
});
loadNotes();

// ---------- tela (Weylus) ----------
const WEYLUS_KEY = 'openhobroid.weylus';
function applyWeylus(url) {
  $('#weylusUrl').value = url || '';
  const f = $('#weylusFrame');
  if (url) { f.src = url; f.hidden = false; } else { f.src = 'about:blank'; f.hidden = true; }
}
applyWeylus(localStorage.getItem(WEYLUS_KEY) || '');
$('#saveWeylus').addEventListener('click', () => {
  const url = $('#weylusUrl').value.trim();
  localStorage.setItem(WEYLUS_KEY, url);
  applyWeylus(url);
  toast(url ? 'Conectando ao Weylus…' : 'Endereço limpo');
});
$('#clearWeylus').addEventListener('click', () => {
  localStorage.removeItem(WEYLUS_KEY);
  applyWeylus('');
});
