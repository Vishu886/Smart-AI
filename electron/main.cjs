const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile, spawn } = require('child_process');

const STATE_FILE = () => path.join(app.getPath('userData'), 'smart-ai-state.json');

function execPromise(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 8000, windowsHide: true, ...opts }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: (stdout || '').trim(), stderr: (stderr || '').trim() });
    });
  });
}

async function checkBinary(binName) {
  const res = await execPromise('where.exe', [binName]);
  return res.ok && res.stdout.length > 0 ? res.stdout.split(/\r?\n/)[0] : null;
}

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

ipcMain.handle('load-disk-state', async () => {
  return readJsonSafe(STATE_FILE());
});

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

ipcMain.handle('scan-local-env', async () => {
  const home = os.homedir();
  const [agyBin, claudeBin, codexBin, geminiBin, ollamaBin] = await Promise.all([
    checkBinary('agy'),
    checkBinary('claude'),
    checkBinary('codex'),
    checkBinary('gemini'),
    checkBinary('ollama'),
  ]);

  const claudeCfg = readJsonSafe(path.join(home, '.claude.json'));
  const agyMcpCfg = readJsonSafe(path.join(home, '.agy', 'mcp_config.json'));
  const geminiOauth = readJsonSafe(path.join(home, '.gemini', 'oauth_creds.json'));
  const codexAuth = readJsonSafe(path.join(home, '.codex', 'auth.json'));

  let ollamaModels = [];
  try {
    const resp = await fetch('http://localhost:11434/api/tags');
    if (resp.ok) {
      const json = await resp.json();
      ollamaModels = (json.models || []).map((m) => m.name);
    }
  } catch {
    // Ollama not running
  }

  return {
    binaries: {
      'agy-cli': agyBin,
      'claude-cli': claudeBin,
      'chatgpt-cli': codexBin,
      'gemini-cli': geminiBin,
      'ollama-local': ollamaBin,
    },
    configs: {
      claudeAccount: claudeCfg?.oauthAccount?.emailAddress || null,
      geminiAuthenticated: Boolean(geminiOauth),
      codexAuthenticated: Boolean(codexAuth),
      agyMcpCount: agyMcpCfg?.mcpServers ? Object.keys(agyMcpCfg.mcpServers).length : 0,
      ollamaModels,
    },
  };
});

ipcMain.handle('verify-api-key', async (_event, { provider, apiKey }) => {
  try {
    if (provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      return { ok: true, count: (data.data || []).length };
    }
    if (provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/models', {
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      return { ok: true };
    }
    return { ok: false, error: 'Unsupported provider' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('test-ollama', async (_event, url) => {
  try {
    const clean = (url || 'http://localhost:11434').replace(/\/+$/, '');
    const res = await fetch(`${clean}/api/tags`);
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    return { ok: true, models: (data.models || []).map((m) => m.name) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('trigger-cli-login', async (_event, providerId) => {
  const oauthUrls = {
    'agy-cli': 'https://antigravity.google/',
    'claude-cli': 'https://claude.ai/login',
    'chatgpt-cli': 'https://chatgpt.com/auth/login',
    'gemini-cli': 'https://aistudio.google.com/',
  };

  if (providerId === 'claude-cli') {
    const bin = await checkBinary('claude');
    if (bin) {
      spawn(bin, ['login'], { detached: true, stdio: 'ignore', shell: true }).unref();
      return { ok: true, method: 'cli', message: 'Launched claude login in browser' };
    }
  }
  if (providerId === 'chatgpt-cli') {
    const bin = await checkBinary('codex');
    if (bin) {
      spawn(bin, ['login'], { detached: true, stdio: 'ignore', shell: true }).unref();
      return { ok: true, method: 'cli', message: 'Launched codex login in browser' };
    }
  }

  const url = oauthUrls[providerId];
  if (url) {
    await shell.openExternal(url);
    return { ok: true, method: 'browser', message: `Opened ${url} for sign-in` };
  }
  return { ok: false, message: 'Unknown provider' };
});

ipcMain.handle('run-agent-prompt', async (_event, { agentId, prompt, apiKey, endpointUrl }) => {
  try {
    if (agentId === 'openai-api' && apiKey) {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 600,
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error?.message || `HTTP ${res.status}` };
      return {
        ok: true,
        output: data.choices?.[0]?.message?.content || '',
        tokensIn: data.usage?.prompt_tokens || 0,
        tokensOut: data.usage?.completion_tokens || 0,
      };
    }

    if (agentId === 'ollama-local') {
      const clean = (endpointUrl || 'http://localhost:11434').replace(/\/+$/, '');
      const res = await fetch(`${clean}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'llama3.2', prompt, stream: false }),
      });
      if (!res.ok) return { ok: false, error: `Ollama HTTP ${res.status}` };
      const data = await res.json();
      return { ok: true, output: data.response || '', tokensIn: 0, tokensOut: 0 };
    }

    const cliMap = {
      'agy-cli': { bin: 'agy', args: ['-p', prompt] },
      'claude-cli': { bin: 'claude', args: ['-p', prompt] },
      'chatgpt-cli': { bin: 'codex', args: ['exec', prompt] },
      'gemini-cli': { bin: 'gemini', args: ['-p', prompt] },
    };

    const targetCli = cliMap[agentId];
    if (targetCli) {
      const binPath = await checkBinary(targetCli.bin);
      if (!binPath) {
        return { ok: false, error: `CLI binary '${targetCli.bin}' not found in PATH` };
      }
      const cliRes = await execPromise(binPath, targetCli.args, { timeout: 60000 });
      if (!cliRes.ok) {
        return { ok: false, error: cliRes.stderr || `${targetCli.bin} exited with error` };
      }
      return { ok: true, output: cliRes.stdout, tokensIn: 0, tokensOut: 0 };
    }

    return { ok: false, error: 'CLI execution requires local binary or API key' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
