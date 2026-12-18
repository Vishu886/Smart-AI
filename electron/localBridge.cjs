const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile, spawn } = require('child_process');

function execPromise(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 8000, windowsHide: true, maxBuffer: 4 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: (stdout || '').trim(), stderr: (stderr || '').trim(), err });
    });
  });
}

async function checkBinary(binName) {
  const finder = process.platform === 'win32' ? 'where.exe' : 'which';
  const res = await execPromise(finder, [binName]);
  if (!res.ok || !res.stdout) return null;
  const lines = res.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (process.platform === 'win32') {
    const preferred = lines.find((l) => /\.(exe|cmd|bat)$/i.test(l));
    return preferred || lines[0] || null;
  }
  return lines[0] || null;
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

function resolveWorkingDir(folderPath) {
  if (!folderPath || typeof folderPath !== 'string') return process.cwd();
  const expanded = folderPath.startsWith('~')
    ? path.join(os.homedir(), folderPath.slice(1))
    : folderPath;
  try {
    if (fs.existsSync(expanded) && fs.statSync(expanded).isDirectory()) {
      return expanded;
    }
  } catch {
    // fallback to cwd
  }
  return process.cwd();
}

async function scanLocalEnv() {
  const home = os.homedir();
  const [agyBin, claudeBin, codexBin, geminiBin, ollamaBin] = await Promise.all([
    checkBinary('agy'),
    checkBinary('claude'),
    checkBinary('codex'),
    checkBinary('gemini'),
    checkBinary('ollama'),
  ]);

  const claudeCfg = readJsonSafe(path.join(home, '.claude.json'));
  const agyMcpCfg =
    readJsonSafe(path.join(home, '.gemini', 'config', 'mcp_config.json')) ||
    readJsonSafe(path.join(home, '.agy', 'mcp_config.json'));
  const geminiAccounts = readJsonSafe(path.join(home, '.gemini', 'google_accounts.json'));
  const geminiOauth = readJsonSafe(path.join(home, '.gemini', 'oauth_creds.json'));
  const codexAuth = readJsonSafe(path.join(home, '.codex', 'auth.json'));

  const googleAccount = geminiAccounts?.active || null;
  const geminiSettings = readJsonSafe(path.join(home, '.gemini', 'settings.json'));
  const agyAuthenticated = Boolean(
    googleAccount || geminiOauth || fs.existsSync(path.join(home, '.gemini', 'antigravity-unified-session'))
  );

  // Real plan status from ~/.claude.json and ~/.gemini/settings.json
  const rawClaudeOrgType = String(claudeCfg?.oauthAccount?.organizationType || '').toLowerCase();
  const rawClaudeSeat = String(claudeCfg?.oauthAccount?.seatTier || '').toLowerCase();
  let claudePlan = 'FREE';
  if (rawClaudeOrgType.includes('max') || rawClaudeSeat.includes('max')) claudePlan = 'MAX';
  else if (rawClaudeOrgType.includes('pro') || rawClaudeSeat.includes('pro')) claudePlan = 'PRO';
  else if (rawClaudeOrgType.includes('team') || rawClaudeSeat.includes('team')) claudePlan = 'TEAM';
  else if (rawClaudeOrgType.includes('enterprise')) claudePlan = 'ENTERPRISE';
  else if (claudeCfg?.oauthAccount?.billingType) claudePlan = 'SUBSCRIBED';

  const geminiAuthType = String(geminiSettings?.security?.auth?.selectedType || '');
  const agyPlan = geminiAuthType === 'oauth-personal' ? 'PERSONAL' : agyAuthenticated ? 'OAUTH' : 'FREE';

  const discoveredMcps = [];
  const rawAgyMcps = agyMcpCfg?.mcpServers || {};
  for (const [key, val] of Object.entries(rawAgyMcps)) {
    const cmd = val?.command
      ? `${val.command} ${(val.args || []).join(' ')}`.trim()
      : val?.url || val?.serverUrl || 'configured';
    discoveredMcps.push({
      id: `mcp-agy-${key}`,
      name: key,
      trigger: `@${key.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase()}`,
      transport: val?.url || val?.serverUrl ? 'http' : 'stdio',
      commandOrUrl: cmd,
      source: 'agy',
    });
  }

  const rawClaudeMcps = claudeCfg?.mcpServers || {};
  for (const [key, val] of Object.entries(rawClaudeMcps)) {
    const cmd = val?.command ? `${val.command} ${(val.args || []).join(' ')}`.trim() : val?.url || 'configured';
    discoveredMcps.push({
      id: `mcp-claude-${key}`,
      name: key,
      trigger: `@${key.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase()}`,
      transport: val?.url ? 'http' : 'stdio',
      commandOrUrl: cmd,
      source: 'claude',
    });
  }

  const discoveredPlugins = [];
  const pluginsDir = path.join(home, '.gemini', 'config', 'plugins');
  try {
    if (fs.existsSync(pluginsDir)) {
      for (const entry of fs.readdirSync(pluginsDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        discoveredPlugins.push({
          id: `plug-agy-${entry.name}`,
          name: `${entry.name} (Antigravity Plugin)`,
          trigger: `/${entry.name.toLowerCase()}`,
          source: 'agy',
        });
      }
    }
  } catch {
    // ignore plugin scan errors
  }

  let ollamaModels = [];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const resp = await fetch('http://localhost:11434/api/tags', { signal: controller.signal });
    clearTimeout(timer);
    if (resp.ok) {
      const json = await resp.json();
      ollamaModels = (json.models || []).map((m) => m.name);
    }
  } catch {
    // Ollama not running
  }

  return {
    workspacePath: process.cwd(),
    binaries: {
      'agy-cli': agyBin,
      'claude-cli': claudeBin,
      'chatgpt-cli': codexBin,
      'gemini-cli': geminiBin,
      'ollama-local': ollamaBin,
    },
    configs: {
      googleAccount,
      agyAuthenticated,
      agyPlan,
      claudeAccount: claudeCfg?.oauthAccount?.emailAddress || null,
      claudePlan,
      geminiAuthenticated: Boolean(geminiOauth || googleAccount),
      codexAuthenticated: Boolean(codexAuth),
      agyMcpCount: Object.keys(rawAgyMcps).length,
      ollamaModels,
      discoveredMcps,
      discoveredPlugins,
    },
  };
}

async function verifyApiKey({ provider, apiKey }) {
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
    if (provider === 'gemini') {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      return { ok: true, count: (data.models || []).length };
    }
    return { ok: false, error: 'Unsupported provider' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function testOllama(url) {
  try {
    const clean = (url || 'http://localhost:11434').replace(/\/+$/, '');
    const res = await fetch(`${clean}/api/tags`);
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = await res.json();
    return { ok: true, models: (data.models || []).map((m) => m.name) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function triggerCliLogin(providerId, openExternalFn, forceNew = false) {
  const home = os.homedir();
  const geminiAccounts = readJsonSafe(path.join(home, '.gemini', 'google_accounts.json'));

  if (providerId === 'agy-cli') {
    if (!forceNew && geminiAccounts?.active) {
      return { ok: true, method: 'session', message: `Already signed in as ${geminiAccounts.active}` };
    }
    const bin = await checkBinary('agy');
    if (bin) {
      spawn(bin, ['login'], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
      return { ok: true, method: 'cli', message: 'Launched agy login in browser for new account' };
    }
  }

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

  const oauthUrls = {
    'agy-cli': 'https://antigravity.google/',
    'claude-cli': 'https://claude.ai/login',
    'chatgpt-cli': 'https://chatgpt.com/auth/login',
    'gemini-cli': 'https://aistudio.google.com/',
  };

  const url = oauthUrls[providerId];
  if (url && openExternalFn) {
    await openExternalFn(url);
    return { ok: true, method: 'browser', message: `Opened ${url} for sign-in` };
  }
  return { ok: false, message: 'No local CLI binary found for sign-in' };
}

async function runAgentPrompt({ agentId, prompt, apiKey, endpointUrl, folderPath }) {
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
          max_tokens: 800,
        }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error?.message || `HTTP ${res.status}` };
      return {
        ok: true,
        output: data.choices?.[0]?.message?.content || '',
        modelUsed: 'gpt-4o-mini',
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
      return { ok: true, output: data.response || '', modelUsed: 'llama3.2 (Ollama)', tokensIn: 0, tokensOut: 0 };
    }

    const cwd = resolveWorkingDir(folderPath);
    const cliMap = {
      'agy-cli': { bin: 'agy', args: ['-p', prompt, '--output-format', 'json'], json: true },
      'claude-cli': { bin: 'claude', args: ['-p', prompt], json: false },
      'chatgpt-cli': { bin: 'codex', args: ['exec', prompt], json: false },
      'gemini-cli': { bin: 'gemini', args: ['-p', prompt], json: false },
    };

    const targetCli = cliMap[agentId];
    if (targetCli) {
      const binPath = await checkBinary(targetCli.bin);
      if (!binPath) {
        return { ok: false, error: `CLI binary '${targetCli.bin}' not found in PATH` };
      }
      const needsShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(binPath);
      const cliRes = await execPromise(binPath, targetCli.args, {
        timeout: 120000,
        cwd,
        shell: needsShell,
        env: { ...process.env, GEMINI_CLI_TRUST_WORKSPACE: 'true' },
      });

      if (!cliRes.ok && !cliRes.stdout) {
        return { ok: false, error: cliRes.stderr || `${targetCli.bin} exited with error` };
      }

      if (targetCli.json && cliRes.stdout) {
        try {
          const parsed = JSON.parse(cliRes.stdout);
          const modelKeys = parsed.stats?.models ? Object.keys(parsed.stats.models) : [];
          return {
            ok: true,
            output: (parsed.response || cliRes.stdout).trim(),
            modelUsed: modelKeys[0] || `${targetCli.bin} (CLI)`,
            tokensIn: parsed.usage?.input_tokens || 0,
            tokensOut: parsed.usage?.output_tokens || 0,
          };
        } catch {
          // fallback to plain stdout
        }
      }

      return {
        ok: true,
        output: cliRes.stdout || '(Empty response)',
        modelUsed: `${targetCli.bin} (CLI)`,
        tokensIn: 0,
        tokensOut: 0,
      };
    }

    return { ok: false, error: 'CLI execution requires local binary or API key' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function runAgentPromptStream(payload, onEvent) {
  const { agentId, prompt, apiKey, endpointUrl, folderPath } = payload;
  const startedAt = Date.now();
  const elapsed = () => Number(((Date.now() - startedAt) / 1000).toFixed(1));

  const emit = (evt) => {
    try {
      onEvent({ ...evt, elapsedSec: elapsed() });
    } catch {
      // ignore listener errors
    }
  };

  // For HTTP APIs (OpenAI / Ollama) or non-stream CLIs, emit lifecycle events around runAgentPrompt
  if (apiKey || agentId === 'openai-api' || agentId === 'ollama-local') {
    emit({ type: 'thought', text: `Preparing ${agentId} request...` });
    emit({ type: 'tool', status: 'running', label: `${agentId} inference` });
    const res = await runAgentPrompt(payload);
    emit({ type: 'tool', status: 'done', label: `${agentId} inference` });
    emit({ type: 'done', ...res });
    return res;
  }

  const cwd = resolveWorkingDir(folderPath);
  if (agentId === 'agy-cli') {
    const binPath = await checkBinary('agy');
    if (!binPath) {
      const errRes = { ok: false, error: "CLI binary 'agy' not found in PATH" };
      emit({ type: 'done', ...errRes });
      return errRes;
    }

    return new Promise((resolve) => {
      emit({ type: 'thought', text: 'Initializing Antigravity CLI session...' });
      const child = spawn(binPath, ['-p', prompt, '--output-format', 'stream-json'], {
        cwd,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let buffer = '';
      let stderrBuf = '';
      let fullResponse = '';
      let finalResult = null;
      const activeTools = new Set();

      const ticker = setInterval(() => {
        emit({ type: 'tick' });
      }, 500);

      const handleLine = (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        try {
          const msg = JSON.parse(trimmed);
          if (msg.event === 'init') {
            emit({ type: 'thought', text: `Loaded workspace context (${msg.init?.cwd || cwd})` });
          } else if (msg.event === 'step_update' && msg.step_update) {
            const su = msg.step_update;
            if (su.step_type === 'thought' || su.thought_delta) {
              emit({ type: 'thought', kind: 'thought', text: su.thought_delta || 'Reasoning...', detail: su.thought_delta });
            } else if (su.step_type === 'tool_call' || su.tool_name) {
              const rawName = String(su.tool_name || '');
              const tLabel = su.command || su.path || rawName || 'tool call';
              let kind = 'command';
              if (/view|read|list|grep|find|search|explore/i.test(rawName)) kind = 'explore';
              else if (/write|edit|replace|patch/i.test(rawName)) kind = 'edit';

              const status = su.error ? 'error' : su.state === 'DONE' ? 'done' : 'running';
              if (status === 'running' && !activeTools.has(tLabel)) {
                activeTools.add(tLabel);
                emit({ type: 'tool', kind, status: 'running', label: tLabel, detail: su.command || su.output || su.error });
              } else if (status === 'done' || status === 'error') {
                emit({ type: 'tool', kind, status, label: tLabel, detail: su.output || su.error || su.command });
              }
            } else if (su.step_type === 'agent_response' && su.text_delta) {
              fullResponse += su.text_delta;
              emit({ type: 'delta', text: su.text_delta });
            }
          } else if (msg.event === 'result' && msg.result) {
            finalResult = msg.result;
          }
        } catch {
          // ignore non-JSON line
        }
      };

      child.stdout.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const l of lines) handleLine(l);
      });

      child.stderr.on('data', (chunk) => {
        stderrBuf += chunk.toString('utf8');
      });

      child.on('close', (code) => {
        clearInterval(ticker);
        if (buffer.trim()) handleLine(buffer);

        if (finalResult) {
          const modelKeys = finalResult.stats?.models ? Object.keys(finalResult.stats.models) : [];
          const doneRes = {
            ok: finalResult.status === 'SUCCESS' || code === 0,
            output: (finalResult.response || fullResponse || '').trim(),
            modelUsed: modelKeys[0] || 'agy (Antigravity CLI)',
            tokensIn: finalResult.usage?.input_tokens || 0,
            tokensOut: finalResult.usage?.output_tokens || 0,
            thinkingTokens: finalResult.usage?.thinking_tokens || 0,
          };
          emit({ type: 'done', ...doneRes });
          resolve(doneRes);
        } else if (fullResponse) {
          const doneRes = {
            ok: true,
            output: fullResponse.trim(),
            modelUsed: 'agy (Antigravity CLI)',
            tokensIn: 0,
            tokensOut: 0,
          };
          emit({ type: 'done', ...doneRes });
          resolve(doneRes);
        } else {
          const errRes = { ok: false, error: stderrBuf.trim() || `agy exited with code ${code}` };
          emit({ type: 'done', ...errRes });
          resolve(errRes);
        }
      });

      child.on('error', (err) => {
        clearInterval(ticker);
        const errRes = { ok: false, error: err.message };
        emit({ type: 'done', ...errRes });
        resolve(errRes);
      });
    });
  }

  // Other CLIs (claude-cli, chatgpt-cli, gemini-cli)
  emit({ type: 'thought', kind: 'thought', text: `Starting ${agentId}...` });
  emit({ type: 'tool', kind: 'command', status: 'running', label: `${agentId} -p` });
  const res = await runAgentPrompt(payload);
  emit({
    type: 'tool',
    kind: 'command',
    status: res.ok ? 'done' : 'error',
    label: `${agentId} -p`,
    detail: res.ok ? res.output : res.error,
  });
  emit({ type: 'done', ...res });
  return res;
}

function formatResetDelta(isoStr) {
  if (!isoStr) return 'Live CLI';
  const target = Date.parse(isoStr);
  if (Number.isNaN(target)) return isoStr;
  const diffMs = target - Date.now();
  if (diffMs <= 0) return 'Resetting soon';
  const totalMins = Math.round(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hrs = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hrs}h`;
  return `${hrs}h ${mins}m`;
}

function getClaudeUsage() {
  const home = os.homedir();
  const claudeCfg = readJsonSafe(path.join(home, '.claude.json'));
  const rawOrg = String(claudeCfg?.oauthAccount?.organizationType || '').toLowerCase();
  const rawSeat = String(claudeCfg?.oauthAccount?.seatTier || '').toLowerCase();
  let plan = 'FREE';
  if (rawOrg.includes('max') || rawSeat.includes('max')) plan = 'MAX';
  else if (rawOrg.includes('pro') || rawSeat.includes('pro')) plan = 'PRO';
  else if (rawOrg.includes('team') || rawSeat.includes('team')) plan = 'TEAM';
  else if (rawOrg.includes('enterprise')) plan = 'ENTERPRISE';
  else if (claudeCfg?.oauthAccount?.billingType) plan = 'PRO';

  const caps = {
    MAX: { fiveHour: 225, weekly: 2250 },
    PRO: { fiveHour: 45, weekly: 450 },
    TEAM: { fiveHour: 100, weekly: 1000 },
    ENTERPRISE: { fiveHour: 100, weekly: 1000 },
    FREE: { fiveHour: 10, weekly: 70 },
  }[plan] || { fiveHour: 45, weekly: 450 };

  const now = Date.now();
  const fiveHourCutoff = now - 5 * 3600 * 1000;
  const weeklyCutoff = now - 7 * 24 * 3600 * 1000;
  const fiveHourEvents = [];
  const weeklyEvents = [];

  try {
    const historyPath = path.join(home, '.claude', 'history.jsonl');
    if (fs.existsSync(historyPath)) {
      const raw = fs.readFileSync(historyPath, 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        if (!line.trim()) continue;
        try {
          const entry = JSON.parse(line);
          const ts = typeof entry.timestamp === 'number' ? entry.timestamp : Date.parse(entry.timestamp);
          if (!Number.isFinite(ts)) continue;
          if (ts >= weeklyCutoff && ts <= now + 60000) {
            weeklyEvents.push(ts);
            if (ts >= fiveHourCutoff) fiveHourEvents.push(ts);
          }
        } catch {
          // ignore malformed line
        }
      }
    }
  } catch {
    // ignore read error
  }

  const fiveHourResetIso =
    fiveHourEvents.length > 0 ? new Date(Math.min(...fiveHourEvents) + 5 * 3600 * 1000).toISOString() : null;
  const weeklyResetIso =
    weeklyEvents.length > 0 ? new Date(Math.min(...weeklyEvents) + 7 * 24 * 3600 * 1000).toISOString() : null;

  const fiveHourRemainingPct = Math.max(0, Math.round(((caps.fiveHour - fiveHourEvents.length) / caps.fiveHour) * 100));
  const weeklyRemainingPct = Math.max(0, Math.round(((caps.weekly - weeklyEvents.length) / caps.weekly) * 100));

  return {
    plan,
    fiveHourRemainingPct,
    fiveHourResetIn: fiveHourResetIso ? formatResetDelta(fiveHourResetIso) : 'Ready',
    fiveHourResetIso,
    weeklyRemainingPct,
    weeklyResetIn: weeklyResetIso ? formatResetDelta(weeklyResetIso) : '7d window',
    weeklyResetIso,
    fiveHourUsedCount: fiveHourEvents.length,
    weeklyUsedCount: weeklyEvents.length,
  };
}

async function getLiveUsage() {
  const claude = getClaudeUsage();
  const agyBin = await checkBinary('agy');
  if (!agyBin) return { ok: true, agy: null, claude };

  const res = await execPromise(agyBin, ['usage', '--json'], { timeout: 10000 });
  if (!res.ok || !res.stdout) {
    return { ok: true, agy: null, claude, error: res.stderr || 'Failed to read agy usage' };
  }

  let fiveHourRemainingPct = null;
  let fiveHourResetIso = null;
  let weeklyRemainingPct = null;
  let weeklyResetIso = null;

  try {
    const json = JSON.parse(res.stdout);
    const groups = json?.command?.data?.groups || [];
    for (const g of groups) {
      for (const b of g.buckets || []) {
        const pct = typeof b.remaining_fraction === 'number' ? Math.round(b.remaining_fraction * 100) : null;
        if (b.window === '5h' && pct !== null) {
          fiveHourRemainingPct = pct;
          fiveHourResetIso = b.reset_time || null;
        } else if (b.window === 'weekly' && pct !== null) {
          weeklyRemainingPct = pct;
          weeklyResetIso = b.reset_time || null;
        }
      }
    }
  } catch {
    // Fallback to plain text parsing
    for (const line of res.stdout.split(/\r?\n/)) {
      const parts = line.split(/\t+/).map((p) => p.trim()).filter(Boolean);
      if (parts.length < 3) continue;
      const label = parts[1].toLowerCase();
      const pctMatch = parts[2].match(/(\d+)%/);
      const pct = pctMatch ? Number(pctMatch[1]) : null;
      const resetIso = parts[3] || null;

      if (label.includes('five hour') && pct !== null) {
        fiveHourRemainingPct = pct;
        fiveHourResetIso = resetIso;
      } else if (label.includes('weekly') && pct !== null) {
        weeklyRemainingPct = pct;
        weeklyResetIso = resetIso;
      }
    }
  }

  return {
    ok: true,
    agy: {
      fiveHourRemainingPct,
      fiveHourResetIn: formatResetDelta(fiveHourResetIso),
      fiveHourResetIso,
      weeklyRemainingPct,
      weeklyResetIn: formatResetDelta(weeklyResetIso),
      weeklyResetIso,
    },
    claude,
  };
}

function saveHandoverFile({ content, folderPath }) {
  try {
    const dir = resolveWorkingDir(folderPath);
    const targetPath = path.join(dir, 'HANDOVER.md');
    fs.writeFileSync(targetPath, content, 'utf8');
    return { ok: true, path: targetPath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = {
  scanLocalEnv,
  verifyApiKey,
  testOllama,
  triggerCliLogin,
  runAgentPrompt,
  runAgentPromptStream,
  getLiveUsage,
  saveHandoverFile,
};
