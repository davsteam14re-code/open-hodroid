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
    window.cpuHistory = window.cpuHistory || [];
    window.cpuHistory.push(s.cpu);
    if (window.cpuHistory.length > 60) window.cpuHistory.shift();
    drawCpuCharts();
    $$('[data-role="gauge-cpu"]').forEach((el) => { el.style.strokeDasharray = `${(s.cpu / 100) * 157} 157`; });
    $$('[data-role="gauge-v"]').forEach((el) => { el.textContent = s.cpu + '%'; });
  } catch (e) { /* servidor fora */ }
}
refreshSystem();
setInterval(refreshSystem, 4000);

// ---------- arquivos ----------
let cwd = '', sourceRoot = '';
function rootQuery() { return sourceRoot ? '&root=' + encodeURIComponent(sourceRoot) : ''; }
async function loadSources() {
  try {
    const r = await api('/api/drives');
    const sel = $('#sourceSelect');
    sel.innerHTML = r.drives.map((d) =>
      `<option value="${d.path}">${d.name}${d.free != null ? ' · ' + humanSize(d.free) + ' livres' : ''}</option>`).join('');
    const phone = r.drives.find((d) => d.path.startsWith('adb://'));
    if (phone) sel.value = phone.path;
    sourceRoot = sel.value;
  } catch (_) {}
}
$('#sourceSelect').addEventListener('change', (e) => { sourceRoot = e.target.value; loadFiles(''); });
async function loadFiles(rel = '') {
  try {
    const data = await api('/api/files?path=' + encodeURIComponent(rel) + rootQuery());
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
        else window.open('/api/file?path=' + encodeURIComponent(joinPath(cwd, it.name)) + rootQuery(), '_blank');
      });
      row.querySelector('.del').addEventListener('click', async () => {
        if (!confirm('Apagar "' + it.name + '"?')) return;
        try {
          await api('/api/file?path=' + encodeURIComponent(joinPath(cwd, it.name)) + rootQuery(), { method: 'DELETE' });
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
      await api('/api/upload?path=' + encodeURIComponent(cwd) + '&name=' + encodeURIComponent(f.name) + rootQuery(), {
        method: 'POST',
        body: f,
      });
      toast('Enviado: ' + f.name);
    } catch (err) { toast('Falha em ' + f.name + ': ' + err.message); }
  }
  e.target.value = '';
  loadFiles(cwd);
});
loadSources().then(() => loadFiles(''));

// ---------- servidor na rede ----------
async function loadNetwork() {
  try {
    const n = await api('/api/network');
    const el = $('#netAddrs');
    el.innerHTML = n.addrs.length
      ? n.addrs.map((a) => `<code>http://${a.address}:${n.port}</code>`).join('<br>')
      : '<span class="sub">sem rede local</span>';
  } catch (_) {}
}
loadNetwork();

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

// ---------- lote 1: widgets extras ----------
const WMO = {
  0: 'Céu limpo', 1: 'Quase limpo', 2: 'Parcial. nublado', 3: 'Nublado',
  45: 'Névoa', 48: 'Névoa gelada', 51: 'Garoa fraca', 53: 'Garoa', 55: 'Garoa forte',
  61: 'Chuva fraca', 63: 'Chuva', 65: 'Chuva forte', 71: 'Neve fraca', 73: 'Neve', 75: 'Neve forte',
  80: 'Pancadas', 81: 'Pancadas', 82: 'Pancadas fortes', 95: 'Tempestade', 96: 'Tempestade', 99: 'Tempestade',
};

const QUOTES = [
  ['A simplicidade é o último grau de sofisticação.', 'Leonardo da Vinci'],
  ['O que não pode ser criado não pode ser entendido.', 'Richard Feynman'],
  ['Nada é tão poderoso quanto uma ideia cuja hora chegou.', 'Victor Hugo'],
  ['Fique faminto, fique tolo.', 'Steve Jobs'],
  ['A melhor forma de prever o futuro é inventá-lo.', 'Alan Kay'],
  ['Devagar se vai ao longe.', 'Provérbio popular'],
];

function wordClock(now) {
  const h = now.getHours(), m = now.getMinutes();
  const horas = ['meia-noite', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'meio-dia', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze'];
  const h12 = h % 12;
  let base = horas[h === 12 ? 12 : h === 0 ? 0 : h12 === 0 && m >= 30 ? h12 + 1 : h12];
  if (m < 5) return base + ' em ponto';
  if (m < 20) return base + ' e ' + m;
  if (m < 30) return base + ' e vinte' + (m > 20 ? ' e ' + (m - 20) : '');
  if (m < 35) return 'quase meia hora depois da ' + base;
  if (m < 50) return 'quarenta e quinze? não: ' + base;
  // simplificação: minutos restantes para a próxima hora
  const next = h === 23 ? 0 : h + 1;
  const falta = 60 - m;
  return falta + ' para ' + horas[next === 0 ? 0 : next === 12 ? 12 : next % 12 || 12];
}

Object.assign(WIDGET_RENDER, {
  analog(box) {
    let ticks = '';
    for (let i = 0; i < 60; i++) {
      const a = (i * 6 * Math.PI) / 180;
      const x = 50 + 46 * Math.sin(a), y = 50 - 46 * Math.cos(a);
      ticks += `<span class="tick${i % 5 === 0 ? ' major' : ''}" style="left:${x}%;top:${y}%;transform:translate(-50%,-50%) rotate(${i * 6}deg)"></span>`;
    }
    let nums = '';
    for (let n = 1; n <= 12; n++) {
      const a = (n * 30 * Math.PI) / 180;
      const x = 50 + 36 * Math.sin(a), y = 50 - 36 * Math.cos(a);
      nums += `<span class="num" style="left:${x}%;top:${y}%">${n}</span>`;
    }
    box.innerHTML = `<h3>🕐 Relógio</h3><div class="analog">${ticks}${nums}
      <div class="hand hour" data-role="hand-h"></div>
      <div class="hand min" data-role="hand-m"></div>
      <div class="hand sec" data-role="hand-s"></div>
      <div class="pin"></div>
      <div class="analog-digital" data-role="analogtime">--:--</div></div>`;
    extraTick();
  },
  wordclock(box) {
    box.innerHTML = `<h3>🕐 Hora em palavras</h3><div class="w-word" data-role="wordclock">…</div>`;
    extraTick();
  },
  worldclocks(box) {
    const zones = [['São Paulo', 'America/Sao_Paulo'], ['Lisboa', 'Europe/Lisbon'], ['Nova York', 'America/New_York'], ['Tóquio', 'Asia/Tokyo']];
    box.innerHTML = `<h3>🌍 Fusos horários</h3><div class="w-grid2">${zones.map(([n, tz]) =>
      `<div class="w-chip"><span class="w-tz">${n}</span><span class="w-tv" data-role="world" data-tz="${tz}">--:--</span></div>`).join('')}</div>`;
    extraTick();
  },
  countdown(box, w) {
    box.innerHTML = `<h3>⏳ Contagem</h3>
      <div class="w-big" data-role="countdown" data-until="${w.until || ''}">…</div>
      <input type="date" class="w-input" value="${(w.until || '').slice(0, 10)}">`;
    box.querySelector('input').addEventListener('change', (e) => {
      w.until = e.target.value ? e.target.value + 'T00:00:00' : '';
      saveDeck();
      renderWidgets();
    });
    extraTick();
  },
  timer(box, w) {
    w.duration = w.duration || 300;
    box.innerHTML = `<h3>⏱️ Timer</h3>
      <div class="w-big" data-role="timer" data-start="${w.startedAt || 0}" data-dur="${w.duration}">--:--</div>
      <div class="row">
        <button class="glass-btn" data-t="go">▶ Iniciar</button>
        <button class="glass-btn" data-t="stop">⏸ Pausar</button>
        <button class="glass-btn" data-t="reset">↺ Zerar</button>
      </div>`;
    box.querySelector('[data-t="go"]').addEventListener('click', () => { w.startedAt = Date.now(); saveDeck(); renderWidgets(); });
    box.querySelector('[data-t="stop"]').addEventListener('click', () => { w.pausedLeft = Math.max(0, w.duration - Math.floor((Date.now() - w.startedAt) / 1000)); w.startedAt = 0; saveDeck(); renderWidgets(); });
    box.querySelector('[data-t="reset"]').addEventListener('click', () => { w.startedAt = 0; w.pausedLeft = w.duration; saveDeck(); renderWidgets(); });
    extraTick();
  },
  stopwatch(box, w) {
    box.innerHTML = `<h3>⏲️ Cronômetro</h3>
      <div class="w-big" data-role="stopwatch" data-start="${w.startedAt || 0}">00:00</div>
      <div class="row">
        <button class="glass-btn" data-t="go">▶</button>
        <button class="glass-btn" data-t="reset">↺</button>
      </div>`;
    box.querySelector('[data-t="go"]').addEventListener('click', () => { w.startedAt = w.startedAt ? 0 : Date.now(); saveDeck(); renderWidgets(); });
    box.querySelector('[data-t="reset"]').addEventListener('click', () => { w.startedAt = 0; saveDeck(); renderWidgets(); });
    extraTick();
  },
  timeprogress(box) {
    box.innerHTML = `<h3>📈 Progresso do tempo</h3>
      <div class="w-line"><span>Dia</span><div class="bar"><div class="bar-fill" data-role="tp-day"></div></div><span class="vod" data-role="tp-dayv">–</span></div>
      <div class="w-line"><span>Semana</span><div class="bar"><div class="bar-fill" data-role="tp-week"></div></div><span class="vod" data-role="tp-weekv">–</span></div>
      <div class="w-line"><span>Mês</span><div class="bar"><div class="bar-fill" data-role="tp-month"></div></div><span class="vod" data-role="tp-monthv">–</span></div>
      <div class="w-line"><span>Ano</span><div class="bar"><div class="bar-fill" data-role="tp-year"></div></div><span class="vod" data-role="tp-yearv">–</span></div>`;
    extraTick();
  },
  weather(box) {
    box.innerHTML = `<h3>🌤️ Clima</h3><div class="sub">carregando…</div>`;
    const lat = -23.55, lon = -46.63; // São Paulo
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3`)
      .then((r) => r.json())
      .then((d) => {
        const cur = Math.round(d.current.temperature_2m);
        const desc = WMO[d.current.weather_code] || 'Tempo';
        const dias = d.daily.time.map((t, i) => {
          const dd = new Date(t + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' });
          return `<div class="w-item"><span>${dd}</span><span>${Math.round(d.daily.temperature_2m_max[i])}° / ${Math.round(d.daily.temperature_2m_min[i])}°</span></div>`;
        }).join('');
        box.innerHTML = `<h3>🌤️ Clima · São Paulo</h3>
          <div class="w-row"><span class="temp">${cur}°</span><span class="sub">${desc}</span></div>
          <div class="w-list">${dias}</div>`;
      })
      .catch(() => { box.innerHTML = `<h3>🌤️ Clima</h3><div class="sub">sem conexão 😕</div>`; });
  },
  crypto(box) {
    box.innerHTML = `<h3>🪙 Cripto (BRL)</h3><div class="sub">carregando…</div>`;
    fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=brl&include_24hr_change=true')
      .then((r) => r.json())
      .then((d) => {
        const nomes = { bitcoin: '₿ BTC', ethereum: 'Ξ ETH', solana: '◎ SOL' };
        const fmt = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
        box.innerHTML = `<h3>🪙 Cripto (BRL)</h3><div class="w-list">` +
          Object.entries(d).map(([k, v]) => {
            const ch = v.brl_24h_change ?? 0;
            return `<div class="w-item"><span>${nomes[k] || k}</span><span><b>${fmt(v.brl)}</b> <span class="${ch >= 0 ? 'up' : 'down'}">${ch >= 0 ? '▲' : '▼'} ${Math.abs(ch).toFixed(1)}%</span></span></div>`;
          }).join('') + '</div>';
      })
      .catch(() => { box.innerHTML = `<h3>🪙 Cripto</h3><div class="sub">sem conexão 😕</div>`; });
  },
  rates(box) {
    box.innerHTML = `<h3>💱 Câmbio (BRL)</h3><div class="sub">carregando…</div>`;
    fetch('https://api.frankfurter.dev/v1/latest?base=BRL&symbols=USD,EUR')
      .then((r) => r.json())
      .then((d) => {
        box.innerHTML = `<h3>💱 Câmbio</h3><div class="w-list">
          <div class="w-item"><span>🇺🇸 USD</span><span>1 US$ = R$ ${(1 / d.rates.USD).toFixed(2)}</span></div>
          <div class="w-item"><span>🇪🇺 EUR</span><span>1 € = R$ ${(1 / d.rates.EUR).toFixed(2)}</span></div>
        </div>`;
      })
      .catch(() => { box.innerHTML = `<h3>💱 Câmbio</h3><div class="sub">sem conexão 😕</div>`; });
  },
  hn(box) {
    box.innerHTML = `<h3>📰 Hacker News</h3><div class="sub">carregando…</div>`;
    fetch('https://hacker-news.firebaseio.com/v0/topstories.json')
      .then((r) => r.json())
      .then(async (ids) => {
        const items = await Promise.all(ids.slice(0, 5).map((id) =>
          fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`).then((r) => r.json())));
        box.innerHTML = `<h3>📰 Hacker News</h3><div class="w-list">` +
          items.map((it) => `<div class="w-item"><a href="${it.url || 'https://news.ycombinator.com/item?id=' + it.id}" target="_blank" rel="noopener">${it.title}</a></div>`).join('') + '</div>';
      })
      .catch(() => { box.innerHTML = `<h3>📰 Hacker News</h3><div class="sub">sem conexão 😕</div>`; });
  },
  quote(box) {
    const draw = () => {
      const [q, a] = QUOTES[Math.floor(Math.random() * QUOTES.length)];
      box.innerHTML = `<h3>💬 Frase</h3><div class="quote">“${q}”</div><div class="quote-author">— ${a}</div>
        <button class="glass-btn" data-t="outra" style="margin-top:8px">Outra</button>`;
      box.querySelector('[data-t="outra"]').addEventListener('click', draw);
    };
    draw();
  },
  breathe(box) {
    box.innerHTML = `<h3>🧘 Respire</h3><div class="breathe-circle"></div><div class="sub" style="text-align:center">inspire fundo… solte devagar</div>`;
  },
  counter(box, w) {
    w.n = w.n || 0;
    box.innerHTML = `<h3>🔢 Contador</h3><div class="w-big" data-role="n">${w.n}</div>
      <div class="row"><button class="glass-btn" data-t="minus">−</button><button class="glass-btn" data-t="plus">＋</button><button class="glass-btn" data-t="zero">0</button></div>`;
    box.querySelector('[data-t="minus"]').addEventListener('click', () => { w.n--; saveDeck(); box.querySelector('[data-role="n"]').textContent = w.n; });
    box.querySelector('[data-t="plus"]').addEventListener('click', () => { w.n++; saveDeck(); box.querySelector('[data-role="n"]').textContent = w.n; });
    box.querySelector('[data-t="zero"]').addEventListener('click', () => { w.n = 0; saveDeck(); box.querySelector('[data-role="n"]').textContent = w.n; });
  },
  checklist(box, w) {
    w.items = w.items || [{ text: 'Primeira tarefa', done: false }];
    const draw = () => {
      box.innerHTML = `<h3>☑️ Lista</h3><div class="w-list">${w.items.map((it, i) =>
        `<label class="chk ${it.done ? 'done' : ''}"><input type="checkbox" data-i="${i}" ${it.done ? 'checked' : ''}><span>${it.text}</span><button data-del="${i}" class="chk-del">✕</button></label>`).join('')}</div>
        <div class="row"><input class="w-input" placeholder="nova tarefa"><button class="glass-btn" data-t="add">＋</button></div>`;
      box.querySelectorAll('input[type="checkbox"]').forEach((c) => c.addEventListener('change', () => {
        w.items[+c.dataset.i].done = c.checked; saveDeck(); draw();
      }));
      box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => {
        w.items.splice(+b.dataset.del, 1); saveDeck(); draw();
      }));
      const add = () => {
        const inp = box.querySelector('.w-input');
        if (!inp.value.trim()) return;
        w.items.push({ text: inp.value.trim(), done: false }); saveDeck(); draw();
      };
      box.querySelector('[data-t="add"]').addEventListener('click', add);
      box.querySelector('.w-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    };
    draw();
  },
});

CATALOG.push(
  { type: 'analog', name: 'Relógio analógico', icon: '🕐' },
  { type: 'wordclock', name: 'Hora em palavras', icon: '🕐' },
  { type: 'worldclocks', name: 'Fusos horários', icon: '🌍' },
  { type: 'countdown', name: 'Contagem regressiva', icon: '⏳' },
  { type: 'timer', name: 'Timer', icon: '⏱️' },
  { type: 'stopwatch', name: 'Cronômetro', icon: '⏲️' },
  { type: 'timeprogress', name: 'Progresso do tempo', icon: '📈' },
  { type: 'weather', name: 'Clima', icon: '🌤️' },
  { type: 'crypto', name: 'Cripto (BRL)', icon: '🪙' },
  { type: 'rates', name: 'Câmbio', icon: '💱' },
  { type: 'hn', name: 'Hacker News', icon: '📰' },
  { type: 'quote', name: 'Frase do dia', icon: '💬' },
  { type: 'breathe', name: 'Respirar', icon: '🧘' },
  { type: 'counter', name: 'Contador', icon: '🔢' },
  { type: 'checklist', name: 'Lista de tarefas', icon: '☑️' },
);

function extraTick() {
  const now = new Date();
  const h = now.getHours() % 12, m = now.getMinutes(), s = now.getSeconds();
  $$('[data-role="hand-h"]').forEach((el) => { el.style.transform = `rotate(${(h + m / 60) * 30}deg)`; });
  $$('[data-role="hand-m"]').forEach((el) => { el.style.transform = `rotate(${(m + s / 60) * 6}deg)`; });
  $$('[data-role="hand-s"]').forEach((el) => { el.style.transform = `rotate(${s * 6}deg)`; });
  $$('[data-role="analogtime"]').forEach((el) => {
    el.textContent = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  });
  $$('[data-role="wordclock"]').forEach((el) => { el.textContent = wordClock(now); });
  $$('[data-role="world"]').forEach((el) => {
    el.textContent = now.toLocaleTimeString('pt-BR', { timeZone: el.dataset.tz, hour: '2-digit', minute: '2-digit' });
  });
  $$('[data-role="countdown"]').forEach((el) => {
    if (!el.dataset.until) { el.textContent = 'escolha a data'; return; }
    const diff = new Date(el.dataset.until).getTime() - now.getTime();
    if (diff <= 0) { el.textContent = '🎉 chegou!'; return; }
    const d = Math.floor(diff / 86400000), hh = Math.floor(diff % 86400000 / 3600000), mm = Math.floor(diff % 3600000 / 60000);
    el.textContent = `${d}d ${hh}h ${mm}min`;
  });
  $$('[data-role="timer"]').forEach((el) => {
    const dur = +el.dataset.dur, start = +el.dataset.start;
    let left = dur;
    if (start) left = Math.max(0, dur - Math.floor((Date.now() - start) / 1000));
    el.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  });
  $$('[data-role="stopwatch"]').forEach((el) => {
    const start = +el.dataset.start;
    const sec = start ? Math.floor((Date.now() - start) / 1000) : 0;
    el.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  });
  const dayMs = 86400000;
  const startDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = (now - startDay) / dayMs;
  const weekStart = new Date(startDay); weekStart.setDate(startDay.getDate() - ((startDay.getDay() + 6) % 7));
  const week = (now - weekStart) / (7 * dayMs);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const month = (now - monthStart) / (monthEnd - monthStart);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const yearEnd = new Date(now.getFullYear() + 1, 0, 1);
  const year = (now - yearStart) / (yearEnd - yearStart);
  [['day', day], ['week', week], ['month', month], ['year', year]].forEach(([k, v]) => {
    const pct = Math.min(100, Math.round(v * 100));
    $$(`[data-role="tp-${k}"]`).forEach((el) => { el.style.width = pct + '%'; });
    $$(`[data-role="tp-${k}v"]`).forEach((el) => { el.textContent = pct + '%'; });
  });
}
extraTick();
setInterval(extraTick, 1000);

// ---------- lote 2: mais widgets ----------
Object.assign(WIDGET_RENDER, {
  numpad(box) {
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '⏎'];
    box.innerHTML = `<h3>🔢 Numpad</h3><div class="numpad">${keys.map((k) => `<button class="glass-btn" data-k="${k}">${k}</button>`).join('')}</div>`;
    box.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.k;
      const value = k === '⌫' ? 'backspace' : k === '⏎' ? 'enter' : k;
      try { await runAction('keys', value); } catch (e) { toast('Erro: ' + e.message); }
    }));
  },
  snippets(box) {
    const snips = ['Bom dia! ☀️', 'Obrigado! 🙏', 'Já vejo e te respondo.', 'Depois te chamo.'];
    box.innerHTML = `<h3>✂️ Trechos</h3><div class="w-list">${snips.map((s) => `<button class="glass-btn snip" data-s="${s}">${s}</button>`).join('')}</div>`;
    box.querySelectorAll('.snip').forEach((b) => b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.s); toast('Copiado ✅'); } catch (_) { toast('Não deu pra copiar 😕'); }
    }));
  },
  clipboard(box) {
    box.innerHTML = `<h3>📋 Área de transferência</h3>
      <div class="clip-text" data-role="clip">…</div>
      <div class="row"><button class="glass-btn" data-t="read">🔄 Ler</button><button class="glass-btn" data-t="push">📤 Enviar</button></div>
      <input class="w-input" placeholder="texto pra mandar pro PC">`;
    const read = async () => {
      try { const r = await api('/api/clipboard'); box.querySelector('[data-role="clip"]').textContent = r.text || '(vazio)'; }
      catch (e) { box.querySelector('[data-role="clip"]').textContent = 'erro ao ler'; }
    };
    box.querySelector('[data-t="read"]').addEventListener('click', read);
    box.querySelector('[data-t="push"]').addEventListener('click', async () => {
      const text = box.querySelector('input').value;
      if (!text) return;
      try {
        await api('/api/clipboard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
        toast('Enviado pro PC ✅');
        read();
      } catch (e) { toast('Erro: ' + e.message); }
    });
    read();
  },
  processes(box) {
    box.innerHTML = `<h3>⚙️ Processos</h3><div class="w-list" data-role="procs"><span class="sub">carregando…</span></div>
      <button class="glass-btn" data-t="atu" style="margin-top:8px">↻ Atualizar</button>`;
    const load = async () => {
      try {
        const r = await api('/api/procs');
        const items = Array.isArray(r.items) ? r.items : [r.items];
        box.querySelector('[data-role="procs"]').innerHTML = items.map((p) => `<div class="w-item"><span>${p.Name}</span><span class="sub">${p.mb} MB</span></div>`).join('');
      } catch (_) { box.querySelector('[data-role="procs"]').textContent = 'erro'; }
    };
    box.querySelector('[data-t="atu"]').addEventListener('click', load);
    load();
  },
  gauge(box) {
    box.innerHTML = `<h3>🎯 CPU</h3><div class="gauge">
      <svg viewBox="0 0 120 70"><path class="gauge-bg" d="M10 60 A50 50 0 0 1 110 60"/><path class="gauge-fill" data-role="gauge-cpu" d="M10 60 A50 50 0 0 1 110 60"/></svg>
      <div class="gauge-val" data-role="gauge-v">–%</div></div>`;
    refreshSystem();
  },
  chart(box) {
    box.innerHTML = `<h3>📉 Histórico CPU</h3><canvas class="w-chart" data-role="cpuChart" width="300" height="80"></canvas>`;
    drawCpuCharts();
  },
  radio(box) {
    box.innerHTML = `<h3>📻 Rádio</h3><div class="w-list" data-role="st"><span class="sub">carregando…</span></div><audio data-role="audio" hidden></audio>`;
    fetch('https://de1.api.radio-browser.info/json/stations/topclick/6')
      .then((r) => r.json())
      .then((list) => {
        box.querySelector('[data-role="st"]').innerHTML = list.map((s) =>
          `<button class="glass-btn snip" data-u="${encodeURIComponent(s.url_resolved)}" data-n="${s.name.replace(/"/g, '')}">▶ ${s.name.slice(0, 30)}</button>`).join('');
        box.querySelectorAll('[data-u]').forEach((b) => b.addEventListener('click', () => {
          const a = box.querySelector('audio');
          a.src = decodeURIComponent(b.dataset.u);
          a.play().then(() => toast('Tocando: ' + b.dataset.n)).catch(() => toast('Não deu pra tocar 😕'));
        }));
      })
      .catch(() => { box.querySelector('[data-role="st"]').textContent = 'sem conexão'; });
  },
  image(box, w) {
    w.src = w.src || 'https://picsum.photos/400/240';
    box.innerHTML = `<h3>🖼️ Imagem</h3><img class="w-img" src="${w.src}" alt="imagem"><input class="w-input" value="${w.src}" placeholder="URL da imagem">`;
    box.querySelector('input').addEventListener('change', (e) => { w.src = e.target.value.trim(); saveDeck(); renderWidgets(); });
  },
  moon(box) {
    const now = new Date();
    const lp = 2551443;
    const newMoon = new Date('2000-01-06T18:14:00Z').getTime() / 1000;
    const phase = ((((now.getTime() / 1000 - newMoon) % lp) + lp) % lp) / lp;
    const emoji = phase < .0625 || phase >= .9375 ? '🌑' : phase < .1875 ? '🌒' : phase < .3125 ? '🌓' : phase < .4375 ? '🌔' : phase < .5625 ? '🌕' : phase < .6875 ? '🌖' : phase < .8125 ? '🌗' : '🌘';
    const name = phase < .0625 || phase >= .9375 ? 'Lua nova' : phase < .1875 ? 'Crescente fina' : phase < .3125 ? 'Quarto crescente' : phase < .4375 ? 'Crescente gibosa' : phase < .5625 ? 'Lua cheia' : phase < .6875 ? 'Minguante gibosa' : phase < .8125 ? 'Quarto minguante' : 'Minguante fina';
    box.innerHTML = `<h3>🌙 Lua</h3><div class="w-center"><div class="moon-emoji">${emoji}</div><div class="sub">${name}</div></div>`;
  },
  water(box, w) {
    w.ml = w.ml || 0;
    box.innerHTML = `<h3>💧 Água</h3><div class="w-big">${w.ml} ml</div>
      <div class="bar"><div class="bar-fill" style="width:${Math.min(100, w.ml / 20)}%"></div></div>
      <div class="row"><button class="glass-btn" data-ml="250">+250</button><button class="glass-btn" data-ml="500">+500</button><button class="glass-btn" data-ml="0">↺</button></div>`;
    box.querySelectorAll('[data-ml]').forEach((b) => b.addEventListener('click', () => {
      w.ml = +b.dataset.ml ? w.ml + +b.dataset.ml : 0;
      saveDeck();
      renderWidgets();
    }));
  },
  note(box) {
    box.innerHTML = `<h3>📝 Nota rápida</h3><textarea class="w-input" rows="4" placeholder="escreva…"></textarea>`;
    const ta = box.querySelector('textarea');
    api('/api/notes').then((n) => { ta.value = n.text || ''; }).catch(() => {});
    ta.addEventListener('change', () => {
      api('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: ta.value }) })
        .then(() => toast('Nota salva')).catch(() => toast('Erro ao salvar'));
    });
  },
  power(box) {
    box.innerHTML = `<h3>⚡ Energia</h3><div class="row">
      <button class="glass-btn" data-s="lock">🔒 Bloquear</button>
      <button class="glass-btn" data-s="sleep">😴 Dormir</button></div>`;
    box.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Executar "' + b.dataset.s + '" no PC?')) return;
      try { await runAction('sys', b.dataset.s); } catch (e) { toast('Erro: ' + e.message); }
    }));
  },
  title(box) {
    box.innerHTML = `<div class="w-title">open HoDroid</div><div class="sub">seu celular velho, novo de novo ◈</div>`;
  },
  pomodoro(box, w) {
    w.duration = w.duration || 1500;
    box.innerHTML = `<h3>🍅 Pomodoro</h3>
      <div class="w-big" data-role="timer" data-start="${w.startedAt || 0}" data-dur="${w.duration}">25:00</div>
      <div class="row"><button class="glass-btn" data-t="focus">▶ Foco 25</button><button class="glass-btn" data-t="break">☕ Pausa 5</button></div>`;
    box.querySelector('[data-t="focus"]').addEventListener('click', () => { w.duration = 1500; w.startedAt = Date.now(); saveDeck(); renderWidgets(); });
    box.querySelector('[data-t="break"]').addEventListener('click', () => { w.duration = 300; w.startedAt = Date.now(); saveDeck(); renderWidgets(); });
    extraTick();
  },
});

CATALOG.push(
  { type: 'numpad', name: 'Numpad', icon: '🔢' },
  { type: 'snippets', name: 'Trechos de texto', icon: '✂️' },
  { type: 'clipboard', name: 'Área de transferência', icon: '📋' },
  { type: 'processes', name: 'Processos do PC', icon: '⚙️' },
  { type: 'gauge', name: 'Gauge CPU', icon: '🎯' },
  { type: 'chart', name: 'Gráfico CPU', icon: '📉' },
  { type: 'radio', name: 'Rádio online', icon: '📻' },
  { type: 'image', name: 'Imagem / moldura', icon: '🖼️' },
  { type: 'moon', name: 'Fase da lua', icon: '🌙' },
  { type: 'water', name: 'Água', icon: '💧' },
  { type: 'note', name: 'Nota rápida', icon: '📝' },
  { type: 'power', name: 'Energia do PC', icon: '⚡' },
  { type: 'title', name: 'Título', icon: '🔠' },
  { type: 'pomodoro', name: 'Pomodoro', icon: '🍅' },
);

function drawCpuCharts() {
  const hist = window.cpuHistory || [];
  $$('[data-role="cpuChart"]').forEach((cv) => {
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    if (!hist.length) return;
    const n = Math.max(59, hist.length - 1);
    ctx.beginPath();
    hist.forEach((v, i) => {
      const x = (i / n) * W;
      const y = H - (v / 100) * H;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.strokeStyle = '#ff3b5c';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineTo((hist.length / n) * W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, 'rgba(255, 59, 92, .5)');
    grad.addColorStop(1, 'rgba(255, 59, 92, 0)');
    ctx.fillStyle = grad;
    ctx.fill();
  });
}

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

// weylus local (baixar/iniciar)
async function refreshWeylusState() {
  try {
    const s = await api('/api/weylus/status');
    $('#weylusState').textContent = s.installed ? 'Weylus pronto ✅ (' + s.exe + ')' : 'Weylus ainda não baixado';
  } catch (_) { $('#weylusState').textContent = ''; }
}
$('#dlWeylus').addEventListener('click', async () => {
  $('#weylusState').textContent = 'baixando… pode demorar um pouco';
  try {
    const s = await api('/api/weylus/download', { method: 'POST' });
    $('#weylusState').textContent = 'pronto ✅ (' + (s.exe || '') + ')';
    toast('Weylus baixado!');
  } catch (e) { $('#weylusState').textContent = 'erro: ' + e.message; }
});
$('#runWeylus').addEventListener('click', async () => {
  try { await api('/api/weylus/start', { method: 'POST' }); toast('Weylus iniciado ▶'); }
  catch (e) { toast('Erro: ' + e.message); }
});
refreshWeylusState();

// ---------- screensaver (2 min parado -> gatinho do GitHub) ----------
const SS_TIMEOUT = 120000;
let ssTimer = null;
function armScreensaver() {
  $('#screensaver').classList.remove('on');
  clearTimeout(ssTimer);
  ssTimer = setTimeout(() => { $('#screensaver').classList.add('on'); }, SS_TIMEOUT);
}
['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'].forEach((ev) =>
  window.addEventListener(ev, armScreensaver, { passive: true }));
armScreensaver();

// ---------- assistente ----------
const chatMessages = [];
function addMsg(text, who) {
  const div = document.createElement('div');
  div.className = 'msg ' + who;
  div.textContent = text;
  $('#chat').appendChild(div);
  $('#chat').scrollTop = $('#chat').scrollHeight;
  return div;
}
async function sendChat(text) {
  if (!text.trim()) return;
  addMsg(text, 'user');
  chatMessages.push({ role: 'user', content: text });
  const loading = addMsg('pensando…', 'bot loading');
  try {
    const r = await api('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: chatMessages }),
    });
    loading.remove();
    addMsg(r.reply || '(sem resposta)', 'bot');
    chatMessages.push({ role: 'assistant', content: r.reply || '' });
  } catch (e) {
    loading.remove();
    addMsg('⚠️ ' + e.message, 'bot');
  }
}
$('#chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#chatInput');
  const text = input.value;
  input.value = '';
  sendChat(text);
});
$$('[data-prompt]').forEach((b) => b.addEventListener('click', () => { $('#chatInput').value = b.dataset.prompt; $('#chatInput').focus(); }));
$$('[data-prompt-clip]').forEach((b) => b.addEventListener('click', async () => {
  try {
    const r = await api('/api/clipboard');
    $('#chatInput').value = b.dataset.promptClip + '\n\n' + (r.text || '');
  } catch (_) {
    $('#chatInput').value = b.dataset.promptClip;
  }
  $('#chatInput').focus();
}));

// ---------- lote 3: mais widgets ----------
Object.assign(WIDGET_RENDER, {
  shortcuts(box) {
    const ks = [['Copiar', 'ctrl+c'], ['Colar', 'ctrl+v'], ['Recortar', 'ctrl+x'], ['Desfazer', 'ctrl+z'], ['Refazer', 'ctrl+y'], ['Alt+Tab', 'alt+tab'], ['Enter', 'enter'], ['Fechar janela', 'alt+f4']];
    box.innerHTML = `<h3>⌨️ Teclas rápidas</h3><div class="numpad">${ks.map(([l, k]) => `<button class="glass-btn" data-k="${k}">${l}</button>`).join('')}</div>`;
    box.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', async () => {
      if (b.dataset.k === 'alt+f4' && !confirm('Fechar a janela ativa do PC?')) return;
      try { await runAction('keys', b.dataset.k); toast('Feito ✅', 1200); } catch (e) { toast('Erro: ' + e.message); }
    }));
  },
  presentation(box) {
    box.innerHTML = `<h3>📽️ Apresentação</h3>
      <div class="row"><button class="glass-btn" data-k="left">◀ Anterior</button><button class="glass-btn" data-k="right">Próximo ▶</button></div>
      <div class="row" style="margin-top:8px"><button class="glass-btn" data-k="f5">▶ Iniciar (F5)</button><button class="glass-btn" data-k="esc">⏹ Sair (Esc)</button></div>`;
    box.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', async () => {
      try { await runAction('keys', b.dataset.k); } catch (e) { toast('Erro: ' + e.message); }
    }));
  },
  pet(box, w) {
    w.hunger = w.hunger ?? 70;
    const draw = () => {
      const face = w.hunger > 60 ? '😺' : w.hunger > 30 ? '😿' : '🙀';
      box.innerHTML = `<h3>🐾 Pet</h3><div class="w-center">
        <div class="moon-emoji">${face}</div>
        <div class="bar" style="width:80%"><div class="bar-fill" style="width:${w.hunger}%"></div></div>
        <div class="sub">felicidade: ${w.hunger}%</div>
        <button class="glass-btn" data-t="feed">🍖 Alimentar</button></div>`;
      box.querySelector('[data-t="feed"]').addEventListener('click', () => {
        w.hunger = Math.min(100, w.hunger + 15);
        saveDeck();
        draw();
      });
    };
    draw();
  },
  photoframe(box) {
    const show = () => {
      box.innerHTML = `<h3>🖼️ Moldura</h3><img class="w-img" src="https://picsum.photos/seed/${Math.floor(Math.random() * 1000)}/400/240" alt="foto"><button class="glass-btn" data-t="new">🔄 Outra foto</button>`;
      box.querySelector('[data-t="new"]').addEventListener('click', show);
    };
    show();
  },
  pagebuttons(box) {
    const tabs = [['home', '🏠 Início'], ['assistant', '🤖 Assistente'], ['files', '📁 Arquivos'], ['deck', '🎛️ Deck'], ['terminal', '⌨️ Terminal'], ['system', '📊 Sistema'], ['notes', '📝 Notas'], ['screen', '🖥️ Tela'], ['settings', '⚙️ Ajustes']];
    box.innerHTML = `<h3>🧭 Páginas</h3><div class="quick-actions">${tabs.map(([t, l]) => `<button class="qbtn" data-goto="${t}">${l}</button>`).join('')}</div>`;
  },
});
CATALOG.push(
  { type: 'shortcuts', name: 'Teclas rápidas', icon: '⌨️' },
  { type: 'presentation', name: 'Controle de apresentação', icon: '📽️' },
  { type: 'pet', name: 'Pet', icon: '🐾' },
  { type: 'photoframe', name: 'Moldura de fotos', icon: '🖼️' },
  { type: 'pagebuttons', name: 'Botões de páginas', icon: '🧭' },
);

// ---------- lote 4: Home Assistant ----------
Object.assign(WIDGET_RENDER, {
  homeassistant(box, w) {
    w.url = w.url || 'http://homeassistant.local:8123';
    w.token = w.token || '';
    box.innerHTML = `<h3>🏠 Home Assistant</h3>
      <input class="w-input" data-f="url" value="${w.url}" placeholder="http://homeassistant.local:8123">
      <input class="w-input" data-f="token" value="${w.token}" placeholder="token de acesso (Long-Lived)" style="margin-top:6px">
      <button class="glass-btn" data-t="load" style="margin-top:6px">Conectar</button>
      <div class="w-list" data-role="ha" style="margin-top:8px"></div>`;
    const out = box.querySelector('[data-role="ha"]');
    const load = async () => {
      w.url = box.querySelector('[data-f="url"]').value.trim();
      w.token = box.querySelector('[data-f="token"]').value.trim();
      saveDeck();
      if (!w.token) { out.innerHTML = '<span class="sub">cole o token pra conectar</span>'; return; }
      out.innerHTML = '<span class="sub">carregando…</span>';
      try {
        const r = await api('/api/ha?url=' + encodeURIComponent(w.url) + '&token=' + encodeURIComponent(w.token));
        out.innerHTML = (r.states.slice(0, 12).map((s) =>
          `<button class="glass-btn ha-item" data-e="${s.id}"><span>${s.name}</span><span class="sub">${s.state}</span></button>`).join('')) || '<span class="sub">nenhuma entidade</span>';
        out.querySelectorAll('[data-e]').forEach((b) => b.addEventListener('click', async () => {
          try {
            await api('/api/ha?url=' + encodeURIComponent(w.url) + '&token=' + encodeURIComponent(w.token), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ entity: b.dataset.e }),
            });
            toast('Alternado ✅');
            load();
          } catch (e) { toast('Erro: ' + e.message); }
        }));
      } catch (e) { out.innerHTML = '<span class="sub">erro: ' + e.message + '</span>'; }
    };
    box.querySelector('[data-t="load"]').addEventListener('click', load);
  },
});
CATALOG.push({ type: 'homeassistant', name: 'Home Assistant', icon: '🏠' });

// ---------- lote 5: wordcraft ----------
Object.assign(WIDGET_RENDER, {
  wordcraft(box) {
    const words = ['vidro', 'nuvem', 'pedra', 'chama', 'luzes', 'sonho', 'terra', 'vento', 'fonte', 'letra'];
    let word = words[Math.floor(Math.random() * words.length)];
    let revealed = 1;
    const draw = () => {
      box.innerHTML = `<h3>🔤 Wordcraft</h3>
        <div class="w-center">
          <div class="wc-word">${[...word].map((c, i) => `<span class="wc-letter ${i < revealed ? 'on' : ''}">${i < revealed ? c : '•'}</span>`).join('')}</div>
          <div class="row">
            <button class="glass-btn" data-t="hint">💡 Dica</button>
            <button class="glass-btn" data-t="new">🔄 Outra</button>
          </div>
        </div>`;
      box.querySelector('[data-t="hint"]').addEventListener('click', () => { revealed = Math.min(word.length, revealed + 1); draw(); });
      box.querySelector('[data-t="new"]').addEventListener('click', () => { word = words[Math.floor(Math.random() * words.length)]; revealed = 1; draw(); });
    };
    draw();
  },
});
CATALOG.push({ type: 'wordcraft', name: 'Wordcraft (jogo de palavras)', icon: '🔤' });

// ---------- lote 6: trackpad (celular como mouse do PC) ----------
Object.assign(WIDGET_RENDER, {
  trackpad(box) {
    box.innerHTML = `<h3>🖱️ Trackpad</h3>
      <div class="trackpad" data-role="pad"><span class="hint">arraste o dedo aqui pra mover o mouse</span></div>
      <div class="row" style="margin-top:8px">
        <button class="glass-btn" data-m="left">👆 Esquerdo</button>
        <button class="glass-btn" data-m="right">👉 Direito</button>
      </div>
      <div class="row" style="margin-top:8px">
        <button class="glass-btn" data-m="scrollup">🔼 Rolar</button>
        <button class="glass-btn" data-m="scrolldown">🔽 Rolar</button>
      </div>`;
    const pad = box.querySelector('[data-role="pad"]');
    let last = null, acc = { dx: 0, dy: 0 }, pending = false;
    const send = (payload) => api('/api/mouse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
    const flush = () => {
      if (!acc.dx && !acc.dy) { pending = false; return; }
      const { dx, dy } = acc;
      acc = { dx: 0, dy: 0 };
      send({ action: 'move', dx, dy }).finally(() => { pending = false; });
    };
    const move = (x, y) => {
      if (!last) { last = { x, y }; return; }
      acc.dx += Math.round((x - last.x) * 1.6);
      acc.dy += Math.round((y - last.y) * 1.6);
      last = { x, y };
      if (!pending) { pending = true; setTimeout(flush, 150); }
    };
    pad.addEventListener('touchstart', (e) => { last = null; move(e.touches[0].clientX, e.touches[0].clientY); e.preventDefault(); }, { passive: false });
    pad.addEventListener('touchmove', (e) => { move(e.touches[0].clientX, e.touches[0].clientY); e.preventDefault(); }, { passive: false });
    pad.addEventListener('touchend', () => { last = null; });
    // mouse (teste no PC)
    let dragging = false;
    pad.addEventListener('mousedown', (e) => { dragging = true; last = null; move(e.clientX, e.clientY); });
    window.addEventListener('mousemove', (e) => { if (dragging) move(e.clientX, e.clientY); });
    window.addEventListener('mouseup', () => { dragging = false; last = null; });
    box.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.m;
      if (m === 'left' || m === 'right') send({ action: 'click', button: m });
      else send({ action: 'scroll', dy: m === 'scrollup' ? 3 : -3 });
      toast('Enviado ✅', 900);
    }));
  },
});
CATALOG.push({ type: 'trackpad', name: 'Trackpad (mouse do PC)', icon: '🖱️' });

// ---------- lote 7: diversão e utilidades ----------
Object.assign(WIDGET_RENDER, {
  dice(box) {
    const faces = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
    box.innerHTML = `<h3>🎲 Dado</h3><div class="w-center">
      <div class="moon-emoji" data-role="face">🎲</div>
      <button class="glass-btn" data-t="roll">Rolar</button></div>`;
    box.querySelector('[data-t="roll"]').addEventListener('click', () => {
      box.querySelector('[data-role="face"]').textContent = faces[Math.floor(Math.random() * 6)];
    });
  },
  coin(box) {
    box.innerHTML = `<h3>🪙 Cara ou coroa</h3><div class="w-center">
      <div class="moon-emoji" data-role="res">🪙</div>
      <button class="glass-btn" data-t="flip">Jogar</button></div>`;
    box.querySelector('[data-t="flip"]').addEventListener('click', () => {
      box.querySelector('[data-role="res"]').textContent = Math.random() < 0.5 ? '🙂 Cara' : '👑 Coroa';
    });
  },
  cliphistory(box) {
    box.innerHTML = `<h3>📋 Histórico de cópias</h3>
      <div class="w-list" data-role="hist"><span class="sub">carregando…</span></div>
      <button class="glass-btn" data-t="read" style="margin-top:8px">↻ Ler agora</button>`;
    const load = async () => {
      try {
        const r = await api('/api/clipboard');
        const list = r.history || [];
        box.querySelector('[data-role="hist"]').innerHTML = list.length
          ? list.map((t) => `<div class="w-item"><span class="clip-item">${t.replace(/</g, '&lt;').slice(0, 80)}</span></div>`).join('')
          : '<span class="sub">nada copiado ainda</span>';
      } catch (_) { box.querySelector('[data-role="hist"]').textContent = 'erro'; }
    };
    box.querySelector('[data-t="read"]').addEventListener('click', load);
    load();
  },
  netinfo(box) {
    box.innerHTML = `<h3>🌐 Rede</h3><div class="w-list" data-role="net"><span class="sub">…</span></div>`;
    api('/api/network').then((n) => {
      box.querySelector('[data-role="net"]').innerHTML = n.addrs.length
        ? n.addrs.map((a) => `<div class="w-item"><span>${a.iface}</span><span>${a.address}:${n.port}</span></div>`).join('')
        : '<span class="sub">sem rede</span>';
    }).catch(() => {});
  },
});
CATALOG.push(
  { type: 'dice', name: 'Dado', icon: '🎲' },
  { type: 'coin', name: 'Cara ou coroa', icon: '🪙' },
  { type: 'cliphistory', name: 'Histórico de cópias', icon: '📋' },
  { type: 'netinfo', name: 'Rede / IPs', icon: '🌐' },
);
