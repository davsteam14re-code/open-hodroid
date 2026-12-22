#!/usr/bin/env node
// open HoDroid - servidor local
// Licenca: AGPL-3.0-or-later
// Junta ideias de: Homedroid (GPL-3.0), Weylus (AGPL-3.0), PhoneBox (MIT).

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const UI = path.join(ROOT, 'ui');
const STORAGE = path.join(ROOT, 'storage');
const DATA = path.join(ROOT, 'data');
const DECK_FILE = path.join(DATA, 'deck.json');
const PORT = Number(process.env.PORT || 8780);
const HOST = process.env.HOST || '127.0.0.1';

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

function apiFiles(res, url) {
  const rel = url.searchParams.get('path') || '';
  const dir = safeJoin(STORAGE, rel);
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
  json(res, 200, { path: rel.replace(/\\/g, '/'), items });
}

function apiDownload(res, url) {
  const file = safeJoin(STORAGE, url.searchParams.get('path'));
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
  const target = safeJoin(STORAGE, url.searchParams.get('path'));
  if (!target || target === STORAGE) return json(res, 400, { error: 'caminho invalido' });
  if (!fs.existsSync(target)) return json(res, 404, { error: 'nao existe' });
  fs.rmSync(target, { recursive: true, force: true });
  json(res, 200, { ok: true });
}

function apiUpload(req, res, url) {
  const name = url.searchParams.get('name');
  if (!name) return json(res, 400, { error: 'nome obrigatorio' });
  const dirRel = url.searchParams.get('path') || '';
  const dir = safeJoin(STORAGE, dirRel);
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
  buttons: [
    { icon: '🌐', label: 'Navegador', type: 'url', value: 'https://example.com' },
    { icon: '📋', label: 'Copiar', type: 'text', value: 'Ola do open HoDroid!' },
    { icon: '🎵', label: 'YouTube', type: 'url', value: 'https://youtube.com' },
  ],
};

function apiDeck(req, res) {
  if (req.method === 'GET') {
    let deck = DEFAULT_DECK;
    try { deck = JSON.parse(fs.readFileSync(DECK_FILE, 'utf8')); } catch (_) {}
    return json(res, 200, deck);
  }
  if (req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try {
        const deck = JSON.parse(body);
        if (!deck || !Array.isArray(deck.buttons)) throw new Error('formato invalido');
        fs.writeFileSync(DECK_FILE, JSON.stringify(deck, null, 2));
        json(res, 200, { ok: true });
      } catch (e) { json(res, 400, { error: String(e.message || e) }); }
    });
    return;
  }
  json(res, 405, { error: 'metodo nao suportado' });
}

// ---------- Estatico ----------

function staticFile(res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  const file = safeJoin(UI, rel);
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(res, 404, '404 - nao encontrado');
  }
  const ext = path.extname(file).toLowerCase();
  send(res, 200, fs.readFileSync(file), MIME[ext] || 'application/octet-stream');
}

// ---------- Servidor ----------

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (p === '/api/status') return apiStatus(res);
    if (p === '/api/files') return apiFiles(res, url);
    if (p === '/api/file' && req.method === 'GET') return apiDownload(res, url);
    if (p === '/api/file' && req.method === 'DELETE') return apiDelete(res, url);
    if (p === '/api/upload' && req.method === 'POST') return apiUpload(req, res, url);
    if (p === '/api/deck') return apiDeck(req, res);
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
