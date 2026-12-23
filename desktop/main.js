// open HoDroid Desktop - janela nativa (Electron)
// Licenca: AGPL-3.0-or-later
'use strict';

const { app, BrowserWindow, shell } = require('electron');
const http = require('http');
const path = require('path');

const PORT = process.env.PORT || 8780;
const URL = 'http://127.0.0.1:' + PORT;

function serverIsUp() {
  return new Promise((resolve) => {
    const req = http.get(URL + '/api/status', () => { resolve(true); req.destroy(); });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => { req.destroy(); resolve(false); });
  });
}

let win = null;

async function createWindow() {
  if (!(await serverIsUp())) {
    // sobe o servidor embutido se ainda nao tiver um rodando na porta
    try { require(path.join(__dirname, '..', 'server', 'server.js')); } catch (e) { console.error(e); }
    await new Promise((r) => setTimeout(r, 800));
  }

  win = new BrowserWindow({
    width: 1120,
    height: 820,
    minWidth: 420,
    minHeight: 600,
    backgroundColor: '#0e0205',
    autoHideMenuBar: true,
    title: 'open HoDroid',
  });

  // links externos abrem no navegador, nao dentro do app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(URL)) { shell.openExternal(url); return { action: 'deny' }; }
    return { action: 'allow' };
  });

  win.loadURL(URL);
  win.on('closed', () => { win = null; });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('activate', () => { if (!win) createWindow(); });
