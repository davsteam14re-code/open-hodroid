#!/usr/bin/env node
// open HoDroid - servidor local
// Licenca: AGPL-3.0-or-later
// Junta ideias de: Homedroid (GPL-3.0), Weylus (AGPL-3.0), PhoneBox (MIT).

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec, spawn, execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
// Quando empacotado como .exe (pkg/SEA), arquivos graváveis vão pra pasta do usuário
const IS_PKG = !!process.pkg;
const BASE = IS_PKG ? path.join(process.env.LOCALAPPDATA || os.homedir(), 'open-hodroid') : ROOT;
const UI = path.join(ROOT, 'ui');
const STORAGE = path.join(BASE, 'storage');
const DATA = path.join(BASE, 'data');
const DECK_FILE = path.join(DATA, 'deck.json');
const NOTES_FILE = path.join(DATA, 'notes.json');
const PORT = Number(process.env.PORT || 8780);
const HOST = process.env.HOST || '0.0.0.0';

fs.mkdirSync(STORAGE, { recursive: true });
fs.mkdirSync(DATA, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.apk': 'application/vnd.android.package-archive',
};

function safeJoin(base, rel) {
  const clean = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const p = path.normalize(path.join(base, clean));
  if (p !== base && !p.startsWith(base + path.sep)) return null;
  return p;
}

function send(res, code, body, type) {
  res.writeHead(code, {
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function json(res, code, obj) {
  send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');
}

function readBody(req, limit = 1e6) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > limit) { req.destroy(); reject(new Error('corpo grande demais')); }
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function humanSize(n) {
  if (n < 1024) return n + ' B';
  const units = ['KB', 'MB', 'GB', 'TB'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
  return n.toFixed(1) + ' ' + units[i];
}

// ---------- API ----------

function apiStatus(res) {
  let disk = null;
  try {
    const st = fs.statfsSync(STORAGE);
    const total = st.bsize * st.blocks;
    const free = st.bsize * st.bavail;
    disk = { total, free, used: total - free };
  } catch (_) { /* statfs indisponivel */ }
  json(res, 200, {
    name: 'open HoDroid',
    host: os.hostname(),
    platform: os.platform() + ' ' + os.release(),
    uptime: Math.floor(process.uptime()),
    port: PORT,
    storage: STORAGE,
    disk,
  });
}

let lastCpu = os.cpus();
function apiSysinfo(res) {
  const now = os.cpus();
  let idle = 0, total = 0;
  now.forEach((c, i) => {
    const p = lastCpu[i];
    if (!p) return;
    const n = c.times, o = p.times;
    idle += n.idle - o.idle;
    total += (n.user + n.nice + n.sys + n.irq + n.idle) - (o.user + o.nice + o.sys + o.irq + o.idle);
  });
  lastCpu = now;
  json(res, 200, {
    cpu: total ? Math.round(100 * (1 - idle / total)) : 0,
    cores: os.cpus().length,
    arch: os.arch(),
    memTotal: os.totalmem(),
    memFree: os.freemem(),
    uptime: Math.floor(os.uptime()),
    host: os.hostname(),
    platform: os.platform() + ' ' + os.release(),
    node: process.version,
  });
}

function apiFiles(res, url) {
  const base = resolveSource(url.searchParams.get('root'));
  if (!base) return json(res, 400, { error: 'fonte invalida' });
  const rel = url.searchParams.get('path') || '';
  if (isAdbRoot(base)) {
    try {
      const items = adbList(base, rel);
      items.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1));
      return json(res, 200, { path: rel.replace(/\\/g, '/'), root: base, items });
    } catch (e) { return json(res, 503, { error: String(e.message || e) }); }
  }
  const dir = safeJoin(base, rel);
  if (!dir) return json(res, 400, { error: 'caminho invalido' });
  if (!fs.existsSync(dir)) return json(res, 404, { error: 'nao existe' });
  if (!fs.statSync(dir).isDirectory()) return json(res, 400, { error: 'nao e pasta' });
  const items = fs.readdirSync(dir, { withFileTypes: true }).map((e) => {
    const full = path.join(dir, e.name);
    let size = 0, mtime = 0;
    try { const st = fs.statSync(full); size = st.size; mtime = st.mtimeMs; } catch (_) {}
    return { name: e.name, dir: e.isDirectory(), size, mtime };
  });
  items.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1));
  json(res, 200, { path: rel.replace(/\\/g, '/'), root: base, items });
}

function apiDownload(res, url) {
  const base = resolveSource(url.searchParams.get('root'));
  if (!base) return json(res, 400, { error: 'fonte invalida' });
  if (isAdbRoot(base)) {
    const dev = adbDevice();
    if (!dev) return json(res, 503, { error: 'celular desconectado' });
    const p = adbPath(base, url.searchParams.get('path'));
    const ext = path.extname(p).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="' + encodeURIComponent(p.split('/').pop()) + '"',
    });
    const proc = spawn(ADB, ['-s', dev, 'exec-out', 'cat', p]);
    proc.stdout.pipe(res);
    proc.on('error', () => res.destroy());
    return;
  }
  const file = safeJoin(base, url.searchParams.get('path'));
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return json(res, 404, { error: 'arquivo nao encontrado' });
  }
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Disposition': 'attachment; filename="' + encodeURIComponent(path.basename(file)) + '"',
    'Content-Length': fs.statSync(file).size,
  });
  fs.createReadStream(file).pipe(res);
}

function apiDelete(res, url) {
  const base = resolveSource(url.searchParams.get('root'));
  if (!base) return json(res, 400, { error: 'fonte invalida' });
  if (isAdbRoot(base)) {
    const dev = adbDevice();
    if (!dev) return json(res, 503, { error: 'celular desconectado' });
    if (!url.searchParams.get('path')) return json(res, 400, { error: 'caminho invalido' });
    try {
      const p = adbPath(base, url.searchParams.get('path'));
      execSync(`"${ADB}" -s ${dev} shell "rm -rf '${p}'"`);
      return json(res, 200, { ok: true });
    } catch (e) { return json(res, 500, { error: String(e.message || e) }); }
  }
  const target = safeJoin(base, url.searchParams.get('path'));
  if (!target || target === base) return json(res, 400, { error: 'caminho invalido' });
  if (!fs.existsSync(target)) return json(res, 404, { error: 'nao existe' });
  fs.rmSync(target, { recursive: true, force: true });
  json(res, 200, { ok: true });
}

function apiUpload(req, res, url) {
  const name = url.searchParams.get('name');
  if (!name) return json(res, 400, { error: 'nome obrigatorio' });
  const base = resolveSource(url.searchParams.get('root'));
  if (!base) return json(res, 400, { error: 'fonte invalida' });
  if (isAdbRoot(base)) {
    const dev = adbDevice();
    if (!dev) return json(res, 503, { error: 'celular desconectado' });
    const destino = adbPath(base, url.searchParams.get('path') || '') + '/' + path.basename(name);
    const tmp = path.join(os.tmpdir(), 'ohd-up-' + Date.now() + '-' + path.basename(name));
    const ws = fs.createWriteStream(tmp);
    req.pipe(ws);
    ws.on('finish', () => {
      exec(`"${ADB}" -s ${dev} push "${tmp}" "${destino}"`, { windowsHide: true }, (err, stdout, stderr) => {
        try { fs.unlinkSync(tmp); } catch (_) {}
        if (err) return json(res, 500, { error: String(stderr || err.message).slice(0, 300) });
        json(res, 200, { ok: true, saved: destino });
      });
    });
    return;
  }
  const dir = safeJoin(base, url.searchParams.get('path') || '');
  if (!dir) return json(res, 400, { error: 'caminho invalido' });
  fs.mkdirSync(dir, { recursive: true });
  const dest = safeJoin(dir, path.basename(name));
  if (!dest) return json(res, 400, { error: 'nome invalido' });
  const out = fs.createWriteStream(dest);
  req.pipe(out);
  out.on('finish', () => json(res, 200, { ok: true, saved: dest }));
  out.on('error', (e) => json(res, 500, { error: String(e) }));
}

const DEFAULT_DECK = {
  widgets: [
    { id: 'w-clock', type: 'clock' },
    { id: 'w-music', type: 'music' },
    { id: 'w-system', type: 'system' },
    { id: 'w-storage', type: 'storage' },
    { id: 'w-1', type: 'shortcut', action: 'goto', icon: '📁', label: 'Arquivos', value: 'files' },
    { id: 'w-2', type: 'shortcut', action: 'goto', icon: '⌨️', label: 'Terminal', value: 'terminal' },
    { id: 'w-3', type: 'shortcut', action: 'media', icon: '🔇', label: 'Mudo', value: 'mute' },
    { id: 'w-4', type: 'shortcut', action: 'sys', icon: '🔒', label: 'Bloquear', value: 'lock' },
    { id: 'w-5', type: 'shortcut', action: 'text', icon: '📋', label: 'Copiar', value: 'Ola do open HoDroid!' },
    { id: 'w-6', type: 'shortcut', action: 'app', icon: '🧮', label: 'Calculadora', value: 'C:\\Windows\\System32\\calc.exe' },
  ],
};

function migrateDeck(raw) {
  if (raw && Array.isArray(raw.widgets)) return raw;
  if (raw && Array.isArray(raw.buttons)) {
    return {
      widgets: raw.buttons.map((b, i) => ({
        id: 'm' + i, type: 'shortcut', action: b.type,
        icon: b.icon, label: b.label, value: b.value,
      })),
    };
  }
  return DEFAULT_DECK;
}

async function apiDeck(req, res) {
  if (req.method === 'GET') {
    let deck = DEFAULT_DECK;
    try { deck = migrateDeck(JSON.parse(fs.readFileSync(DECK_FILE, 'utf8'))); } catch (_) {}
    return json(res, 200, deck);
  }
  if (req.method === 'POST') {
    try {
      const deck = JSON.parse(await readBody(req));
      if (!deck || !Array.isArray(deck.widgets)) throw new Error('formato invalido');
      fs.writeFileSync(DECK_FILE, JSON.stringify(deck, null, 2));
      json(res, 200, { ok: true });
    } catch (e) { json(res, 400, { error: String(e.message || e) }); }
    return;
  }
  json(res, 405, { error: 'metodo nao suportado' });
}

async function apiNotes(req, res) {
  if (req.method === 'GET') {
    let notes = { text: '' };
    try { notes = JSON.parse(fs.readFileSync(NOTES_FILE, 'utf8')); } catch (_) {}
    return json(res, 200, notes);
  }
  if (req.method === 'POST') {
    try {
      const body = JSON.parse(await readBody(req));
      const text = String(body.text ?? '');
      fs.writeFileSync(NOTES_FILE, JSON.stringify({ text }, null, 2));
      return json(res, 200, { ok: true });
    } catch (e) { return json(res, 400, { error: String(e.message || e) }); }
  }
  json(res, 405, { error: 'metodo nao suportado' });
}

async function apiExec(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'use POST' });
  let cmd = '';
  try { cmd = String(JSON.parse(await readBody(req, 1e5)).cmd || ''); } catch (_) {}
  if (!cmd.trim()) return json(res, 400, { error: 'comando vazio' });
  exec(cmd, { timeout: 15000, maxBuffer: 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
    json(res, 200, {
      code: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
      stdout: String(stdout || ''),
      stderr: String(stderr || ''),
    });
  });
}

// Converte "ctrl+shift+m" na sintaxe do SendKeys ("^+m")
function toSendKeys(combo) {
  const mods = { ctrl: '^', control: '^', shift: '+', alt: '%' };
  const special = {
    enter: '{ENTER}', esc: '{ESC}', escape: '{ESC}', tab: '{TAB}', space: ' ',
    backspace: '{BACKSPACE}', delete: '{DELETE}', insert: '{INSERT}',
    up: '{UP}', down: '{DOWN}', left: '{LEFT}', right: '{RIGHT}',
    home: '{HOME}', end: '{END}', pageup: '{PGUP}', pagedown: '{PGDN}',
    f1: '{F1}', f2: '{F2}', f3: '{F3}', f4: '{F4}', f5: '{F5}', f6: '{F6}',
    f7: '{F7}', f8: '{F8}', f9: '{F9}', f10: '{F10}', f11: '{F11}', f12: '{F12}',
  };
  let prefix = '', key = '';
  for (const part of combo.toLowerCase().split('+').map((s) => s.trim()).filter(Boolean)) {
    if (mods[part] !== undefined) prefix += mods[part];
    else key = part;
  }
  return prefix + (special[key] || key);
}

const WIN_ONLY = new Set(['app', 'keys', 'media', 'sys']);
const MEDIA_ACTIONS = new Set(['playpause', 'next', 'prev', 'stop', 'mute', 'volup', 'voldown']);
const SYS_ACTIONS = new Set(['lock', 'sleep']);

async function apiAction(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'use POST' });
  let body = {};
  try { body = JSON.parse(await readBody(req, 1e5)); } catch (_) {}
  const type = String(body.type || '');
  const value = String(body.value || '');

  if (WIN_ONLY.has(type) && process.platform !== 'win32') {
    return json(res, 400, { error: 'esta acao so funciona no Windows' });
  }
  const done = (err, stdout, stderr) => json(res, 200, {
    code: err ? 1 : 0,
    stdout: String(stdout || ''),
    stderr: String(stderr || ''),
  });
  const opts = { timeout: 15000, maxBuffer: 1024 * 1024, windowsHide: true };

  if (type === 'cmd') {
    if (!value.trim()) return json(res, 400, { error: 'comando vazio' });
    return exec(value, opts, done);
  }
  if (type === 'app') {
    if (!value.trim()) return json(res, 400, { error: 'programa vazio' });
    return exec(`Start-Process "${value.replace(/"/g, '')}"`, { ...opts, shell: 'powershell.exe' }, done);
  }
  if (type === 'keys') {
    if (!/^[a-zA-Z0-9+^%~(){}\[\] ]+$/.test(value)) return json(res, 400, { error: 'teclas invalidas' });
    const send = toSendKeys(value).replace(/'/g, "''");
    const ps = `$ws = New-Object -ComObject WScript.Shell; $ws.SendKeys('${send}')`;
    return exec(ps, { ...opts, shell: 'powershell.exe' }, done);
  }
  if (type === 'media') {
    if (!MEDIA_ACTIONS.has(value)) return json(res, 400, { error: 'acao de midia invalida: ' + value });
    const script = path.join(ACTIONS_DIR, 'media.ps1');
    return exec(`powershell -NoProfile -ExecutionPolicy Bypass -File "${script}" -Action ${value}`, opts, done);
  }
  if (type === 'sys') {
    if (!SYS_ACTIONS.has(value)) return json(res, 400, { error: 'acao de sistema invalida: ' + value });
    const script = path.join(ACTIONS_DIR, 'sys.ps1');
    return exec(`powershell -NoProfile -ExecutionPolicy Bypass -File "${script}" -Action ${value}`, opts, done);
  }
  json(res, 400, { error: 'tipo de acao desconhecido: ' + type });
}

const clipHistory = [];

function apiClipboard(req, res) {
  if (req.method === 'GET') {
    exec('powershell -NoProfile -Command Get-Clipboard -Raw', { windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout) => {
      const text = err ? '' : String(stdout).replace(/\r?\n$/, '');
      if (text && clipHistory[0] !== text) {
        clipHistory.unshift(text);
        if (clipHistory.length > 12) clipHistory.pop();
      }
      json(res, 200, { text, history: clipHistory });
    });
    return;
  }
  if (req.method === 'POST') {
    readBody(req, 1e5).then((body) => {
      let text = '';
      try { text = String(JSON.parse(body).text ?? ''); } catch (_) {}
      const b64 = Buffer.from(text, 'utf8').toString('base64');
      const ps = `[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${b64}')) | Set-Clipboard`;
      exec(ps, { shell: 'powershell.exe', windowsHide: true }, (err) => {
        json(res, err ? 500 : 200, err ? { error: 'falhou' } : { ok: true });
      });
    }).catch((e) => json(res, 400, { error: String(e.message || e) }));
    return;
  }
  json(res, 405, { error: 'metodo nao suportado' });
}

function apiProcs(res) {
  const ps = "Get-Process | Sort-Object WS -Descending | Select-Object -First 10 Name, Id, @{n='mb';e={[int]($_.WS/1MB)}} | ConvertTo-Json -Compress";
  exec(ps, { shell: 'powershell.exe', windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout) => {
    if (err) return json(res, 500, { error: 'falhou ao listar processos' });
    try { json(res, 200, { items: JSON.parse(stdout) }); } catch (_) { json(res, 200, { items: [] }); }
  });
}

async function fetchJson(url, opts = {}, timeout = 10000) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

const ASSISTANT_SYSTEM = 'Você é o Assistente do open HoDroid, um app open source (AGPL-3.0) que transforma um celular Android antigo em servidor caseiro, painel/Stream Deck e segunda tela do PC. Responda em português do Brasil, de forma curta e direta.';

async function apiAssistant(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'use POST' });
  let body = {};
  try { body = JSON.parse(await readBody(req, 2e5)); } catch (_) {}
  const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
  if (!messages.length) return json(res, 400, { error: 'mensagens vazias' });

  // 1) Ollama local (sem chave)
  const ollama = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
  try {
    const tags = await fetchJson(ollama + '/api/tags', {}, 1500);
    const models = (tags.models || []).map((m) => m.name);
    if (models.length) {
      const model = process.env.OLLAMA_MODEL || models.find((m) => /llama|qwen|mistral|phi|gemma/i.test(m)) || models[0];
      const out = await fetchJson(ollama + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [{ role: 'system', content: ASSISTANT_SYSTEM }, ...messages],
        }),
      }, 120000);
      return json(res, 200, { reply: (out.message && out.message.content) || '', provider: 'ollama · ' + model });
    }
  } catch (_) { /* sem ollama */ }

  // 2) Qualquer API compatível com OpenAI
  const key = process.env.OPENAI_API_KEY;
  const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  if (key) {
    try {
      const out = await fetchJson(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: ASSISTANT_SYSTEM }, ...messages],
        }),
      }, 120000);
      return json(res, 200, { reply: (out.choices && out.choices[0] && out.choices[0].message.content) || '', provider: model });
    } catch (e) {
      return json(res, 502, { error: 'falha no provedor de IA: ' + e.message });
    }
  }

  json(res, 503, {
    error: 'Nenhuma IA configurada. Instale o Ollama (ollama.com) e rode "ollama run llama3.2", ou defina OPENAI_API_KEY no ambiente do servidor.',
  });
}

function apiNetwork(res) {
  const addrs = [];
  for (const [iface, list] of Object.entries(os.networkInterfaces())) {
    for (const n of list || []) {
      if (n.family === 'IPv4' && !n.internal) addrs.push({ iface, address: n.address });
    }
  }
  json(res, 200, { port: PORT, addrs });
}

function apiDrives(res) {
  const drives = [{ name: 'open HoDroid', path: STORAGE }];
  const dev = adbDevice();
  if (dev) drives.push({ name: 'Celular (' + dev + ')', path: 'adb:///sdcard', total: null, free: null });
  if (process.platform === 'win32') {
    for (let i = 67; i <= 90; i++) {
      const letter = String.fromCharCode(i) + ':\\';
      if (!fs.existsSync(letter)) continue;
      let total = null, free = null;
      try {
        const st = fs.statfsSync(letter);
        total = st.bsize * st.blocks;
        free = st.bsize * st.bavail;
      } catch (_) {}
      drives.push({ name: letter.replace('\\', ''), path: letter, total, free });
    }
  } else {
    drives.push({ name: '/', path: '/', total: null, free: null });
    try {
      if (fs.existsSync('/mnt')) for (const d of fs.readdirSync('/mnt')) drives.push({ name: '/mnt/' + d, path: '/mnt/' + d });
    } catch (_) {}
  }
  json(res, 200, { drives });
}

// ---------- celular via adb ----------
function findAdb() {
  const candidates = [
    process.env.ADB,
    path.join(process.env.LOCALAPPDATA || '', 'platform-tools', 'adb.exe'),
    'adb',
  ];
  for (const c of candidates) {
    if (!c) continue;
    try {
      if (c === 'adb') { execSync('adb version', { stdio: 'ignore' }); return 'adb'; }
      if (fs.existsSync(c)) return c;
    } catch (_) { /* tenta o proximo */ }
  }
  return null;
}
const ADB = findAdb();

function adbDevice() {
  if (!ADB) return null;
  try {
    const out = execSync(`"${ADB}" devices`, { encoding: 'utf8' });
    const line = out.split('\n').slice(1).find((l) => /\tdevice$/.test(l.trim()) || /\s+device$/.test(l));
    return line ? line.split('\t')[0].trim() : null;
  } catch (_) { return null; }
}

function isAdbRoot(base) { return typeof base === 'string' && base.startsWith('adb://'); }

function adbPath(root, rel) {
  const base = root.replace(/^adb:\/\//, '') || '/sdcard';
  const clean = String(rel || '').replace(/\\/g, '/').split('/').filter((s) => s && s !== '.' && s !== '..');
  if (/['"]/.test(base)) throw new Error('caminho invalido');
  return (base + (clean.length ? '/' + clean.join('/') : '')).replace(/\/+/g, '/');
}

function adbList(base, rel) {
  const dev = adbDevice();
  if (!dev) throw new Error('celular desconectado');
  const p = adbPath(base, rel);
  const out = execSync(`"${ADB}" -s ${dev} shell "cd '${p}' && stat -c '%F|%s|%Y|%n' * 2>/dev/null"`, { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
  return out.split('\n').filter(Boolean).map((line) => {
    const [tipo, size, mtime, ...resto] = line.split('|');
    return { name: resto.join('|'), dir: /diretor/i.test(tipo), size: Number(size) || 0, mtime: (Number(mtime) || 0) * 1000 };
  });
}

function resolveSource(rootParam) {
  if (!rootParam) return STORAGE;
  if (rootParam.startsWith('adb://')) return rootParam;
  const p = path.resolve(rootParam);
  if (p === STORAGE) return STORAGE;
  if (process.platform === 'win32' && /^[A-Za-z]:\\?$/.test(rootParam)) return p;
  if (process.platform !== 'win32' && (rootParam === '/' || rootParam.startsWith('/mnt/'))) return p;
  return null;
}

async function apiHA(req, res, url) {
  const haUrl = (url.searchParams.get('url') || '').replace(/\/$/, '');
  const token = url.searchParams.get('token') || '';
  if (!haUrl || !token) return json(res, 400, { error: 'url e token obrigatorios' });
  try {
    if (req.method === 'GET') {
      const r = await fetch(haUrl + '/api/states', {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) return json(res, r.status, { error: 'Home Assistant respondeu ' + r.status });
      const states = await r.json();
      const known = /^(light|switch|fan|media_player|binary_sensor|sensor|climate)\./;
      json(res, 200, {
        states: states.filter((s) => known.test(s.entity_id)).slice(0, 200).map((s) => ({
          id: s.entity_id,
          state: s.state,
          name: (s.attributes && s.attributes.friendly_name) || s.entity_id,
        })),
      });
      return;
    }
    if (req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
      const entity = String(body.entity || '');
      if (!/^[a-z_]+\.[a-z0-9_]+$/.test(entity)) return json(res, 400, { error: 'entidade invalida' });
      const domain = entity.split('.')[0];
      const r = await fetch(`${haUrl}/api/services/${domain}/toggle`, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity_id: entity }),
        signal: AbortSignal.timeout(8000),
      });
      return json(res, r.ok ? 200 : r.status, r.ok ? { ok: true } : { error: 'Home Assistant respondeu ' + r.status });
    }
  } catch (e) {
    return json(res, 502, { error: 'falha ao falar com o Home Assistant: ' + e.message });
  }
  json(res, 405, { error: 'metodo nao suportado' });
}

const TOOLS = path.join(BASE, 'tools');
const ACTIONS_DIR = IS_PKG ? path.join(BASE, 'actions') : path.join(__dirname, 'actions');
if (IS_PKG) {
  try {
    fs.mkdirSync(ACTIONS_DIR, { recursive: true });
    for (const f of ['media.ps1', 'sys.ps1', 'mouse.ps1']) {
      fs.writeFileSync(path.join(ACTIONS_DIR, f), fs.readFileSync(path.join(__dirname, 'actions', f), 'utf8'));
    }
  } catch (_) { /* segue sem */ }
}
const WEYLUS_DIR = path.join(TOOLS, 'weylus');
const WEYLUS_ZIP_URL = 'https://github.com/H-M-H/Weylus/releases/download/v0.11.4/Windows.zip';

function findWeylusExe() {
  try {
    const stack = [WEYLUS_DIR];
    while (stack.length) {
      const d = stack.pop();
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, e.name);
        if (e.isDirectory()) stack.push(full);
        else if (/^weylus\.exe$/i.test(e.name)) return full;
      }
    }
  } catch (_) {}
  return null;
}

function apiWeylusStatus(res) {
  const exe = findWeylusExe();
  json(res, 200, { installed: !!exe, exe, dir: WEYLUS_DIR });
}

function apiWeylusDownload(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'use POST' });
  fs.mkdirSync(WEYLUS_DIR, { recursive: true });
  const zip = path.join(TOOLS, 'weylus.zip');
  const ps = `Invoke-WebRequest -Uri '${WEYLUS_ZIP_URL}' -OutFile '${zip}'; Expand-Archive -Path '${zip}' -DestinationPath '${WEYLUS_DIR}' -Force; Remove-Item '${zip}' -Force`;
  exec(ps, { shell: 'powershell.exe', timeout: 300000, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
    if (err) return json(res, 500, { error: 'falha no download: ' + String(stderr || err.message).slice(0, 300) });
    const exe = findWeylusExe();
    json(res, 200, { installed: !!exe, exe, dir: WEYLUS_DIR });
  });
}

function apiWeylusStart(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'use POST' });
  const exe = findWeylusExe();
  if (!exe) return json(res, 404, { error: 'Weylus nao instalado ainda' });
  exec(`Start-Process "${exe}"`, { shell: 'powershell.exe', windowsHide: true }, (err) => {
    json(res, err ? 500 : 200, err ? { error: String(err) } : { ok: true });
  });
}

function apiMouse(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'use POST' });
  if (process.platform !== 'win32') return json(res, 400, { error: 'so funciona no Windows' });
  readBody(req, 1e4).then((body) => {
    let b = {};
    try { b = JSON.parse(body || '{}'); } catch (_) {}
    const action = String(b.action || 'move');
    if (!['move', 'click', 'scroll'].includes(action)) return json(res, 400, { error: 'acao invalida' });
    const clamp = (v) => Math.max(-500, Math.min(500, parseInt(v, 10) || 0));
    const dx = clamp(b.dx);
    const dy = clamp(b.dy);
    const button = b.button === 'right' ? 'right' : 'left';
    const script = path.join(ACTIONS_DIR, 'mouse.ps1');
    exec(
      `powershell -NoProfile -ExecutionPolicy Bypass -File "${script}" -Action ${action} -Dx ${dx} -Dy ${dy} -Button ${button}`,
      { timeout: 10000, windowsHide: true },
      (err, stdout, stderr) => json(res, err ? 500 : 200, err ? { error: String(stderr || err.message) } : { ok: true })
    );
  }).catch((e) => json(res, 400, { error: String(e.message || e) }));
}

// ---------- Estatico ----------

function staticFile(res, pathname) {
  const rel = pathname === '/' ? '/index.html' : pathname;
  const file = safeJoin(UI, rel);
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(res, 404, '404 - nao encontrado');
  }
  const ext = path.extname(file).toLowerCase();
  send(res, 200, fs.readFileSync(file), MIME[ext] || 'application/octet-stream');
}

// ---------- Servidor ----------

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (p === '/api/status') return apiStatus(res);
    if (p === '/api/sysinfo') return apiSysinfo(res);
    if (p === '/api/files') return apiFiles(res, url);
    if (p === '/api/file' && req.method === 'GET') return apiDownload(res, url);
    if (p === '/api/file' && req.method === 'DELETE') return apiDelete(res, url);
    if (p === '/api/upload' && req.method === 'POST') return apiUpload(req, res, url);
    if (p === '/api/deck') return apiDeck(req, res);
    if (p === '/api/notes') return apiNotes(req, res);
    if (p === '/api/exec') return apiExec(req, res);
    if (p === '/api/action') return apiAction(req, res);
    if (p === '/api/clipboard') return apiClipboard(req, res);
    if (p === '/api/procs') return apiProcs(res);
    if (p === '/api/assistant') return apiAssistant(req, res);
    if (p === '/api/network') return apiNetwork(res);
    if (p === '/api/drives') return apiDrives(res);
    if (p === '/api/ha') return apiHA(req, res, url);
    if (p === '/api/weylus/status') return apiWeylusStatus(res);
    if (p === '/api/weylus/download') return apiWeylusDownload(req, res);
    if (p === '/api/weylus/start') return apiWeylusStart(req, res);
    if (p === '/api/mouse') return apiMouse(req, res);
    if (p.startsWith('/api/')) return json(res, 404, { error: 'api desconhecida' });
    return staticFile(res, p);
  } catch (e) {
    json(res, 500, { error: String((e && e.message) || e) });
  }
});

server.listen(PORT, HOST, () => {
  console.log('open HoDroid no ar em http://' + HOST + ':' + PORT);
  console.log('Armazenamento: ' + STORAGE);
  console.log('Pare com Ctrl+C.');
});
