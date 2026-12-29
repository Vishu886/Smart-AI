const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage, session } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { createBridge, LOGIN_PAGES } = require('./localBridge.cjs');
const { createFolderStore } = require('./folders.cjs');
const { createKeyStore, electronCrypto, withoutKeys, cleanOldStateFile } = require('./keys.cjs');
const { readJson, writeJson } = require('./files.cjs');
const validate = require('./validate.cjs');

// Keep this file and the app name: a new address or name would make the browser storage of version 1 unreachable.
const PAGE = path.join(__dirname, '../dist/index.html');
const PAGE_URL = pathToFileURL(PAGE).href;
const LOGIN_HOSTS = Object.values(LOGIN_PAGES).map((u) => new URL(u).host);

let win = null;

const isOurPage = (url) => String(url).split(/[?#]/)[0] === PAGE_URL;

function openLoginPage(url) {
  const target = new URL(url);
  if (target.protocol === 'https:' && LOGIN_HOSTS.includes(target.host)) return shell.openExternal(target.href);
  return undefined;
}

function createWindow() {
  win = new BrowserWindow({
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
      sandbox: true,
      webviewTag: false,
    },
  });
  const contents = win.webContents;
  contents.on('will-navigate', (event, url) => {
    if (!isOurPage(url)) event.preventDefault();
  });
  contents.on('will-redirect', (event) => event.preventDefault());
  // Links in answers open in the normal browser, never inside the app.
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.on('closed', () => {
    win = null;
  });
  win.loadFile(PAGE);
}

function start() {
  const data = app.getPath('userData');
  const stateFile = path.join(data, 'smart-ai-state.json');
  const keys = createKeyStore({ file: path.join(data, 'keys.json'), crypto: electronCrypto(safeStorage) });
  const folders = createFolderStore({ file: path.join(data, 'folders.json'), scratch: path.join(data, 'scratch') });
  const bridge = createBridge({
    folders,
    keys,
    async askGeminiTrust(folder) {
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        buttons: ['Not now', 'Allow'],
        defaultId: 0,
        cancelId: 0,
        title: 'Smart AI',
        message: 'Let Gemini work in this folder?',
        detail: `${folder}\n\nGemini will read the project's own settings, and those can start programs. Allow it only for folders you trust.`,
      });
      return response === 1 ? true : undefined; // "Not now" is asked again next time
    },
  });
  let cleaned = cleanOldStateFile(stateFile, keys).catch(() => ({ moved: 0, left: 0 }));

  /** Only our own page may ask, and what it sends is checked in validate.cjs or in the bridge. */
  const on = (name, fn) =>
    ipcMain.handle(name, async (event, input) => {
      if (event.senderFrame !== event.sender.mainFrame || !isOurPage(event.senderFrame?.url)) return { ok: false, error: 'not allowed' };
      try {
        return await fn(input, event);
      } catch (err) {
        return { ok: false, error: err.message };
      }
    });

  on('load-disk-state', async () => withoutKeys(readJson(stateFile)));
  on('save-disk-state', async (input) => {
    if ((await cleaned).left) return { ok: false, error: 'Old keys are still in the saved state' };
    writeJson(stateFile, withoutKeys(validate.state(input)));
    return { ok: true };
  });
  on('select-folder', async () => {
    const res = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    return res.canceled || !res.filePaths.length ? null : folders.approve(res.filePaths[0]);
  });
  on('keys-info', async () => ({ canSave: await keys.canSave(), keys: keys.list(), oldKeysLeft: (await cleaned).left }));
  on('save-key', async (input) => keys.set(validate.saveKey(input)));
  on('remove-key', async (input) => keys.remove(validate.removeKey(input)));
  on('erase-old-keys', async () => {
    await cleaned;
    writeJson(stateFile, withoutKeys(readJson(stateFile, {})));
    cleaned = Promise.resolve({ moved: 0, left: 0 });
    return { ok: true };
  });
  on('verify-api-key', bridge.verifyApiKey);
  on('list-models', bridge.modelsFor);
  on('scan-local-env', () => bridge.scanLocalEnv());
  on('get-live-usage', () => bridge.getLiveUsage());
  on('test-ollama', (input) => bridge.testOllama(validate.ollama(input)));
  on('trigger-cli-login', (input) => bridge.triggerCliLogin(input, openLoginPage));
  on('run-agent-stream', (input, event) =>
    bridge.runAgentPromptStream(input, (evt) => {
      if (!event.sender.isDestroyed()) event.sender.send('agent-stream-event', evt);
    })
  );
  on('stop-run', async (input) => bridge.stopRun(input));
  on('save-handover', async (input) => bridge.saveHandoverFile(input));

  // The page needs none of the browser's extra powers except writing to the clipboard.
  session.defaultSession.setPermissionRequestHandler((_contents, name, answer) => answer(name === 'clipboard-sanitized-write'));
  app.on('before-quit', () => bridge.stopAll());

  createWindow();
  app.on('activate', () => {
    if (!win) createWindow();
  });
}

// Two copies would overwrite each other's files.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(start);
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
