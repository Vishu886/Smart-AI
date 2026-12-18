const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const bridge = require('./localBridge.cjs');

const STATE_FILE = () => path.join(app.getPath('userData'), 'smart-ai-state.json');

function readJsonSafe(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {
    // ignore malformed config
  }
  return null;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Smart AI — AI Agent Orchestrator',
    backgroundColor: '#080D19',
    icon: path.join(__dirname, '../build/icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  win.loadFile(path.join(__dirname, '../dist/index.html'));
}

ipcMain.handle('load-disk-state', async () => readJsonSafe(STATE_FILE()));

ipcMain.handle('save-disk-state', async (_event, data) => {
  try {
    fs.writeFileSync(STATE_FILE(), JSON.stringify(data, null, 2), 'utf8');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('select-folder', async () => {
  const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
});

ipcMain.handle('scan-local-env', async () => bridge.scanLocalEnv());
ipcMain.handle('get-live-usage', async () => bridge.getLiveUsage());
ipcMain.handle('verify-api-key', async (_event, payload) => bridge.verifyApiKey(payload));
ipcMain.handle('test-ollama', async (_event, url) => bridge.testOllama(url));
ipcMain.handle('trigger-cli-login', async (_event, payload) => {
  const providerId = typeof payload === 'string' ? payload : payload?.providerId;
  const forceNew = typeof payload === 'object' ? Boolean(payload?.forceNew) : false;
  return bridge.triggerCliLogin(providerId, (u) => shell.openExternal(u), forceNew);
});
ipcMain.handle('run-agent-prompt', async (_event, payload) => bridge.runAgentPrompt(payload));
ipcMain.handle('run-agent-stream', async (event, payload) => {
  return bridge.runAgentPromptStream(payload, (evt) => {
    event.sender.send('agent-stream-event', evt);
  });
});
ipcMain.handle('save-handover', async (_event, payload) => bridge.saveHandoverFile(payload));

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
