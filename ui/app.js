// open HoDroid - painel web (v0.4)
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
  $$('[data-role="time"]').forEach((el) => { el.textContent = now.toLocaleTimeString('pt-BR'); });
  $$('[data-role="date"]').forEach((el) => { el.textContent = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); });
}
tickClock();
setInterval(tickClock, 1000);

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
      $$('[data-role="disk"]').forEach((el) => { el.style.width = pct + '%'; });
      $$('[data-role="disktext"]').forEach((el) => { el.textContent = `${humanSize(st.disk.used)} de ${humanSize(st.disk.total)} (${pct}%)`; });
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
    // mini widgets do deck
    $$('[data-role="cpu"]').forEach((el) => { el.style.width = s.cpu + '%'; });
    $$('[data-role="cpuv"]').forEach((el) => { el.textContent = s.cpu + '%'; });
    $$('[data-role="mem"]').forEach((el) => { el.style.width = memPct + '%'; });
    $$('[data-role="memv"]').forEach((el) => { el.textContent = memPct + '%'; });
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

// ---------- deck / widgets ----------
let deck = { widgets: [] };
let saveTimer = null;
let editWidgetId = null;

const CATALOG = [
  { type: 'clock', name: 'Relógio', icon: '🕐' },
  { type: 'music', name: 'Música', icon: '🎵' },
  { type: 'system', name: 'Sistema (CPU/RAM)', icon: '📊' },
  { type: 'storage', name: 'Armazenamento', icon: '💾' },
  { type: 'shortcut', action: 'url', name: 'Atalho: abrir link', icon: '🌐' },
  { type: 'shortcut', action: 'text', name: 'Atalho: copiar texto', icon: '📋' },
  { type: 'shortcut', action: 'goto', name: 'Atalho: ir para aba', icon: '🧭' },
  { type: 'shortcut', action: 'cmd', name: 'Atalho: rodar comando', icon: '⌨️' },
  { type: 'shortcut', action: 'app', name: 'Atalho: abrir programa', icon: '🚀' },
  { type: 'shortcut', action: 'keys', name: 'Atalho: pressionar teclas', icon: '⌨️' },
  { type: 'shortcut', action: 'media', name: 'Atalho: mídia', icon: '🎵' },
  { type: 'shortcut', action: 'sys', name: 'Atalho: sistema', icon: '🔒' },
];

const WF_PLACEHOLDERS = {
  url: 'https://exemplo.com',
  text: 'Texto que será copiado',
  goto: 'files | deck | terminal | system | notes | screen | settings',
  cmd: 'ex.: explorer .',
  app: 'ex.: C:\\Windows\\System32\\notepad.exe',
  keys: 'ex.: ctrl+shift+m',
  media: 'playpause | next | prev | stop | mute | volup | voldown',
  sys: 'lock | sleep',
};

const DEFAULT_VALUES = {
  url: 'https://example.com',
  text: 'Ola!',
  goto: 'home',
  cmd: 'echo ola',
  app: 'C:\\Windows\\System32\\notepad.exe',
  keys: 'ctrl+s',
  media: 'playpause',
  sys: 'lock',
};

function uid() { return 'w' + Math.random().toString(36).slice(2, 9); }

async function loadDeck() {
  try { deck = await api('/api/deck'); } catch (e) { deck = { widgets: [] }; }
  if (!Array.isArray(deck.widgets)) deck.widgets = [];
  renderWidgets();
}
function saveDeck() {
  $('#deckState').textContent = 'salvando…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await api('/api/deck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deck),
      });
      $('#deckState').textContent = 'salvo';
    } catch (e) {
      $('#deckState').textContent = 'erro';
      toast('Erro ao salvar: ' + e.message);
    }
  }, 500);
}

// executa acoes no servidor
async function runAction(type, value) {
  const r = await api('/api/action', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, value }),
  });
  if (r.code !== 0 || r.stderr) throw new Error((r.stderr || '').trim() || 'falhou');
  return r;
}

async function runWidgetShortcut(w) {
  const a = w.action, v = w.value || '';
  if (a === 'url') return window.open(v, '_blank');
  if (a === 'text') {
    try { await navigator.clipboard.writeText(v); toast('Copiado: ' + v); }
    catch (_) { toast('Não consegui copiar 😕'); }
    return;
  }
  if (a === 'goto') return go(v);
  toast('Executando…', 1200);
  try {
    const r = await runAction(a, v);
    const out = (r.stdout || '').trim();
    toast(out ? 'OK: ' + out.slice(0, 60) : 'Feito ✅');
  } catch (e) { toast('Erro: ' + e.message, 3200); }
}

const WIDGET_RENDER = {
  clock(box) {
    box.innerHTML = `<div class="w-clock">
      <div class="w-time" data-role="time">--:--:--</div>
      <div class="w-date" data-role="date"></div>
    </div>`;
    tickClock();
  },
  music(box) {
    box.innerHTML = `<h3>🎵 Música</h3>
      <div class="music-row">
        <button class="glass-btn" data-media="prev" title="Anterior">⏮️</button>
        <button class="glass-btn big" data-media="playpause" title="Play/Pause">⏯️</button>
        <button class="glass-btn" data-media="next" title="Próxima">⏭️</button>
        <button class="glass-btn" data-media="mute" title="Mudo">🔇</button>
        <button class="glass-btn" data-media="voldown" title="Volume -">🔉</button>
        <button class="glass-btn" data-media="volup" title="Volume +">🔊</button>
      </div>`;
    box.querySelectorAll('[data-media]').forEach((b) => b.addEventListener('click', async () => {
      try { await runAction('media', b.dataset.media); toast('Feito ✅', 1200); }
      catch (e) { toast('Erro: ' + e.message, 3000); }
    }));
  },
  system(box) {
    box.innerHTML = `<h3>📊 Sistema</h3>
      <div class="w-line"><span>CPU</span><div class="bar"><div class="bar-fill" data-role="cpu"></div></div><span class="vod" data-role="cpuv">–</span></div>
      <div class="w-line"><span>RAM</span><div class="bar"><div class="bar-fill" data-role="mem"></div></div><span class="vod" data-role="memv">–</span></div>`;
    refreshSystem();
  },
  storage(box) {
    box.innerHTML = `<h3>💾 Armazenamento</h3>
      <div class="bar"><div class="bar-fill" data-role="disk"></div></div>
      <div class="sub" data-role="disktext">…</div>`;
    refreshStatus();
  },
  shortcut(box, w) {
    const btn = document.createElement('button');
    btn.className = 'glass-btn shortcut';
    btn.innerHTML = `<span class="di">${w.icon || '🔘'}</span><span class="dl">${w.label || w.action}</span>`;
    btn.addEventListener('click', () => runWidgetShortcut(w));
    box.appendChild(btn);
  },
};

function renderWidgets() {
  const el = $('#widgets');
  el.innerHTML = '';
  for (const w of deck.widgets) {
    const card = document.createElement('article');
    card.className = 'card widget widget-' + w.type;
    const tools = document.createElement('div');
    tools.className = 'widget-tools';
    tools.innerHTML = (w.type === 'shortcut' ? '<button data-t="edit" title="Editar">✏️</button>' : '') +
      '<button data-t="del" title="Remover">✕</button>';
    tools.addEventListener('click', (e) => {
      const t = e.target.dataset.t;
      if (t === 'edit') openWidgetForm(w.id);
      if (t === 'del') {
        deck.widgets = deck.widgets.filter((x) => x.id !== w.id);
        saveDeck();
        renderWidgets();
      }
    });
    const box = document.createElement('div');
    box.className = 'widget-body';
    (WIDGET_RENDER[w.type] || ((b) => { b.textContent = 'Widget desconhecido: ' + w.type; }))(box, w);
    card.append(tools, box);
    el.appendChild(card);
  }
  if (!deck.widgets.length) {
    el.innerHTML = '<p class="sub">Nenhum widget ainda. Toque em “＋ Adicionar”.</p>';
  }
}

// catálogo
$('#addWidgetBtn').addEventListener('click', () => {
  const list = $('#catalog');
  list.innerHTML = '';
  for (const entry of CATALOG) {
    const b = document.createElement('button');
    b.className = 'glass-btn catalog-item';
    b.innerHTML = `<span class="ci">${entry.icon}</span><span>${entry.name}</span>`;
    b.addEventListener('click', () => {
      addWidget(entry);
      $('#catalogSheet').hidden = true;
    });
    list.appendChild(b);
  }
  $('#catalogSheet').hidden = false;
});
$('#closeCatalog').addEventListener('click', () => { $('#catalogSheet').hidden = true; });
$('#catalogSheet').addEventListener('click', (e) => {
  if (e.target.id === 'catalogSheet') $('#catalogSheet').hidden = true;
});

function addWidget(entry) {
  const w = { id: uid(), type: entry.type };
  if (entry.type === 'shortcut') {
    w.action = entry.action;
    w.icon = entry.icon;
    w.label = entry.name.replace('Atalho: ', '');
    w.value = DEFAULT_VALUES[entry.action] || '';
  }
  deck.widgets.push(w);
  saveDeck();
  renderWidgets();
  toast('Widget adicionado ✅');
  if (w.type === 'shortcut') openWidgetForm(w.id);
}

// formulário do atalho
function updateWfPlaceholder() {
  $('#wfValue').placeholder = WF_PLACEHOLDERS[$('#wfAction').value] || '';
}
$('#wfAction').addEventListener('change', updateWfPlaceholder);
function openWidgetForm(id) {
  const w = deck.widgets.find((x) => x.id === id);
  if (!w) return;
  editWidgetId = id;
  $('#widgetForm').hidden = false;
  $('#wfIcon').value = w.icon || '';
  $('#wfLabel').value = w.label || '';
  $('#wfAction').value = w.action || 'url';
  $('#wfValue').value = w.value || '';
  updateWfPlaceholder();
}
$('#wfCancel').addEventListener('click', () => { $('#widgetForm').hidden = true; });
$('#widgetForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const w = deck.widgets.find((x) => x.id === editWidgetId);
  if (!w) return;
  w.icon = $('#wfIcon').value.trim() || '🔘';
  w.label = $('#wfLabel').value.trim();
  w.action = $('#wfAction').value;
  w.value = $('#wfValue').value.trim();
  saveDeck();
  renderWidgets();
  $('#widgetForm').hidden = true;
  toast('Atalho salvo');
});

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
