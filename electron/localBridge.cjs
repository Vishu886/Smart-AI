/**
 * What the app does on this computer: finds the AI tools, runs them, talks to the web APIs and reads their limits.
 * Used by the desktop app (main.cjs) and by `npm run dev` (vite.config.ts).
 *
 * Everything it touches comes in through createBridge(), so tests can give it an empty home folder and stand-in tools.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { findTool } = require('./findTool.cjs');
const { startProcess } = require('./runProcess.cjs');
const { ADAPTERS, reasonFor } = require('./adapters.cjs');
const { ask, listModels, PROVIDER_OF } = require('./providers.cjs');
const { readJson } = require('./files.cjs');
const { createApprovals } = require('./approvals.cjs');
const { createMcp } = require('./mcp.cjs');
const { readCommand, showWords, visible } = require('./commandLine.cjs');
const validate = require('./validate.cjs');

const LOGIN_PAGES = {
  'agy-cli': 'https://antigravity.google/',
  'claude-cli': 'https://claude.ai/login',
  'chatgpt-cli': 'https://chatgpt.com/auth/login',
  'gemini-cli': 'https://aistudio.google.com/apikey',
};

/** Which settings file belongs to which tool, see CONFIGS in mcp.cjs */
const SOURCE_OF = { claude: 'claude', agy: 'agy', gemini: 'gemini' };

/** One text for tools that take a single prompt. */
function asPrompt(system, messages) {
  const last = messages[messages.length - 1].content;
  const parts = system ? [system] : [];
  if (messages.length > 1) {
    const talk = messages.slice(0, -1).map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}:\n${m.content}`);
    parts.push(`Conversation so far:\n\n${talk.join('\n\n')}`);
  }
  return parts.length ? `${parts.join('\n\n')}\n\nUser: ${last}` : last;
}

/** A command as shown on the screen, with passwords and tokens left out. */
function shownCommand(val) {
  const url = val?.httpUrl || val?.url || val?.serverUrl;
  if (url) return String(url).replace(/[?#].*$/, '').replace(/\/\/[^/@]*@/, '//');
  let hideNext = false;
  const args = (Array.isArray(val?.args) ? val.args : []).map((a) => {
    const arg = String(a);
    if (hideNext) {
      hideNext = false;
      return '•••';
    }
    if (/key|token|secret|password|auth|header/i.test(arg)) {
      hideNext = arg.startsWith('-') && !/[=:]/.test(arg);
      return arg.replace(/([=:]).*$/, '$1•••');
    }
    return arg;
  });
  return val?.command ? [val.command, ...args].join(' ') : 'configured';
}

/** The end of a long output says more than its beginning. */
const tail = (text, max = 20000) => (text.length > max ? `[… ${text.length - max} characters left out]\n${text.slice(-max)}` : text);

function createBridge({
  home = os.homedir(),
  env = process.env,
  platform = process.platform,
  fetch = globalThis.fetch,
  folders,
  keys,
  askGeminiTrust = async () => false,
  approvals = createApprovals(),
}) {
  const runs = new Map();
  const tool = (name) => findTool(name, { env, platform });
  const mcp = createMcp({ home, env, platform, fetch, keys, approvals });

  /** Leaves out what the app itself needs and the programs it starts must not see. */
  const cleanEnv = () => {
    const copy = { ...env };
    delete copy.ELECTRON_RUN_AS_NODE;
    return copy;
  };

  /** Runs `job` under a name that stopRun knows. */
  async function underName(runId, job) {
    if (runs.has(runId)) return { ok: false, reason: 'other', error: 'This run was already started' };
    const control = new AbortController();
    const run = { stopped: false, stop: () => control.abort() };
    runs.set(runId, run);
    try {
      return await job(run, control.signal);
    } catch (err) {
      return run.stopped ? { ok: false, reason: 'stopped', error: 'Stopped' } : { ok: false, reason: err.reason || 'other', error: err.message, ask: err.ask };
    } finally {
      runs.delete(runId);
    }
  }

  /** Starts or calls the server for real and says which tools it has. */
  async function checkServer(input) {
    const p = validate.checkServer(input);
    return underName(p.runId, async (_run, signal) => {
      const folder = folders.use(p.folderPath);
      if (folder.error) return { ok: false, reason: 'folder', error: folder.error };
      const { name, tools } = await mcp.prepare(p.server, { cwd: folder.path, signal, fresh: true });
      return { ok: true, name, tools };
    });
  }

  /** One command of a plugin, without a shell, in a folder the user chose, after they allowed exactly this. */
  async function runCommand(input) {
    const p = validate.command(input);
    return underName(p.runId, async (run) => {
      const folder = folders.use(p.folderPath);
      if (folder.error) return { ok: false, reason: 'folder', error: folder.error };
      const cmd = readCommand(p.command, { env, platform });
      if (cmd.error) return { ok: false, reason: cmd.missing ? 'missing' : 'other', error: cmd.error };
      const no = await approvals.need(
        { kind: 'command', words: cmd.shown, file: cmd.file, folder: folder.path },
        {
          title: 'Run this command?',
          text: showWords(cmd.shown),
          detail: `In the folder ${visible(folder.path)}\nIt runs with your rights and can change files. It may also start programs that belong to the project in that folder.`,
        }
      );
      if (no?.ask) return { ok: false, reason: 'approval', error: 'This command has to be allowed first', ask: no.ask };
      if (no) return { ok: false, reason: 'refused', error: 'The command was not allowed' };
      if (run.stopped) return { ok: false, reason: 'stopped', error: 'Stopped' };
      const job = startProcess({ file: cmd.file, args: cmd.args, cwd: folder.path, env: { ...cleanEnv(), NO_COLOR: '1' }, timeoutMs: p.timeoutSec * 1000 });
      run.stop = job.stop;
      const out = await job.result;
      const output = tail([out.stdout, out.stderr].map((t) => t.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').trim()).filter(Boolean).join('\n'));
      if (out.ended === 'stopped') return { ok: false, reason: 'stopped', error: 'Stopped', output };
      if (out.ended === 'timeout') return { ok: false, reason: 'timeout', error: `Still busy after ${p.timeoutSec} seconds, so it was stopped`, output };
      if (out.ended === 'error') return { ok: false, reason: 'other', error: out.error, output };
      return { ok: true, code: out.code ?? -1, output };
    });
  }

  /** For each command whether its program is on this computer. Starts nothing. */
  const canRun = (input) => ({ ok: true, can: validate.commands(input).map((c) => !readCommand(c, { env, platform }).error) });

  async function scanLocalEnv() {
    const shown = (name) => tool(name)?.shown || null;
    const [agyBin, claudeBin, codexBin, geminiBin, ollamaBin] = ['agy', 'claude', 'codex', 'gemini', 'ollama'].map(shown);

    const claudeCfg = readJson(path.join(home, '.claude.json'));
    const geminiAccounts = readJson(path.join(home, '.gemini', 'google_accounts.json'));
    const geminiOauth = readJson(path.join(home, '.gemini', 'oauth_creds.json'));
    const codexAuth = readJson(path.join(home, '.codex', 'auth.json'));

    const googleAccount = geminiAccounts?.active || null;
    const geminiSettings = readJson(path.join(home, '.gemini', 'settings.json'));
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

    const discoveredMcps = ['agy', 'claude', 'gemini'].flatMap((source) =>
      Object.entries(mcp.ownServers(source)).map(([key, val]) => ({
        id: `mcp-${source}-${key.replace(/[^\w.-]/g, '-')}`,
        name: key,
        trigger: `@${key.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()}`,
        transport: val?.httpUrl || val?.url || val?.serverUrl ? 'http' : 'stdio',
        commandOrUrl: shownCommand(val),
        source,
      }))
    );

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
      workspacePath: folders.list()[0] || '',
      allowedFolders: folders.list(),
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
        agyMcpCount: Object.keys(mcp.ownServers('agy')).length,
        ollamaModels,
        discoveredMcps,
        discoveredPlugins,
      },
    };
  }

  async function verifyApiKey(input) {
    try {
      const p = validate.verifyKey(input);
      const key = p.id ? await keys.get(p.id) : p;
      if (!key) return { ok: false, error: 'No key saved for this account' };
      const models = await listModels({ provider: key.provider, key: key.value, fetch, signal: AbortSignal.timeout(20000) });
      return { ok: true, count: models.length };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function testOllama(url) {
    try {
      return { ok: true, models: await listModels({ provider: 'ollama', endpointUrl: url, fetch, signal: AbortSignal.timeout(8000) }) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function modelsFor(input) {
    try {
      const p = validate.models(input);
      const key = p.accountId ? await keys.get(p.accountId) : null;
      if (p.provider !== 'ollama' && key?.provider !== p.provider) return { ok: false, error: 'No key saved for this provider' };
      return { ok: true, models: await listModels({ ...p, key: key?.value, fetch, signal: AbortSignal.timeout(20000) }) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function triggerCliLogin(input, openPage) {
    const { providerId, forceNew } = validate.login(input);
    if (providerId === 'agy-cli' && !forceNew) {
      const active = readJson(path.join(home, '.gemini', 'google_accounts.json'))?.active;
      if (active) return { ok: true, method: 'session', message: `Already signed in as ${active}` };
    }
    const adapter = ADAPTERS[providerId];
    const found = adapter?.login ? tool(adapter.bin) : null;
    if (found?.error) return { ok: false, message: found.error };
    if (found) {
      const started = await new Promise((resolve) => {
        const child = spawn(found.file, [...found.args, ...adapter.login], { cwd: home, env, detached: true, stdio: 'ignore', shell: false });
        child.once('spawn', () => resolve(true));
        child.once('error', () => resolve(false));
        child.unref();
      });
      if (started) return { ok: true, method: 'cli', message: `Started the ${adapter.bin} sign-in. Finish it in your browser, then try again.` };
    }
    const page = LOGIN_PAGES[providerId];
    if (page && openPage) {
      await openPage(page);
      return { ok: true, method: 'browser', message: `Opened ${new URL(page).host} for sign-in` };
    }
    return { ok: false, message: 'This tool is not installed on this computer' };
  }

  /** Runs one request. Every event carries its runId, so two runs at the same time are never mixed up. */
  async function runAgentPromptStream(input, onEvent = () => {}) {
    let p;
    try {
      p = validate.run(input);
    } catch (err) {
      return { ok: false, reason: 'other', error: err.message };
    }
    if (runs.has(p.runId)) return { ok: false, reason: 'other', error: 'This run was already started' };
    const began = Date.now();
    const emit = (evt) => {
      try {
        onEvent({ ...evt, runId: p.runId, elapsedSec: Number(((Date.now() - began) / 1000).toFixed(1)) });
      } catch {
        // the window may have been closed
      }
    };
    const run = { stopped: false, stop: () => {} };
    runs.set(p.runId, run);
    const ticker = setInterval(() => emit({ type: 'tick' }), 500);
    let res;
    try {
      const key = p.accountId ? await keys.get(p.accountId) : null;
      const provider = p.agentId === 'ollama-local' ? 'ollama' : key ? PROVIDER_OF[p.agentId] : null;
      if (key && key.provider !== provider) res = { ok: false, reason: 'login', error: 'The saved key belongs to another provider' };
      else if (provider && p.servers.length) res = { ok: false, reason: 'mcp', error: 'MCP servers only work with the installed tools, not with an API key or Ollama' };
      else if (provider) res = await runApi(p, run, provider, key, emit);
      else if (ADAPTERS[p.agentId]) res = await runTool(p, run, ADAPTERS[p.agentId], emit);
      else res = { ok: false, reason: 'login', error: `Add an API key for ${p.agentId} in Agents & Accounts.` };
    } catch (err) {
      res = { ok: false, reason: err.reason || reasonFor(err.message), error: err.message };
    } finally {
      clearInterval(ticker);
      runs.delete(p.runId);
    }
    emit({ type: 'done', ...res });
    return res;
  }

  async function runApi(p, run, provider, key, emit) {
    const control = new AbortController();
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      control.abort();
    }, p.timeoutSec * 1000);
    run.stop = () => control.abort();
    if (run.stopped) control.abort();
    let soFar = '';
    const onText = (text) => {
      soFar += text;
      emit({ type: 'delta', text });
    };
    emit({ type: 'tool', kind: 'command', status: 'running', stepId: 'api', label: `Asking ${provider}` });
    try {
      const res = await ask({ provider, key: key?.value, endpointUrl: p.endpointUrl, model: p.model, system: p.system, messages: p.messages, fetch, signal: control.signal, onText });
      emit({ type: 'tool', kind: 'command', status: 'done', stepId: 'api', label: `Asking ${provider}` });
      if (!res.output) return { ok: false, reason: 'other', error: `${provider} sent an empty answer`, ...res };
      return { ok: true, ...res };
    } catch (err) {
      emit({ type: 'tool', kind: 'command', status: 'error', stepId: 'api', label: `Asking ${provider}`, detail: err.message });
      if (run.stopped) return { ok: false, reason: 'stopped', output: soFar, error: 'Stopped' };
      if (late) return { ok: false, reason: 'timeout', output: soFar, error: `No complete answer within ${p.timeoutSec} seconds` };
      return { ok: false, reason: err.reason || reasonFor(err.message), output: soFar, error: err.message };
    } finally {
      clearTimeout(timer);
    }
  }

  async function runTool(p, run, adapter, emit) {
    const found = tool(adapter.bin);
    if (!found) return { ok: false, reason: 'missing', error: `${adapter.bin} is not installed, or not in PATH` };
    if (found.error) return { ok: false, reason: 'missing', error: found.error };
    const folder = folders.use(p.folderPath);
    if (folder.error) return { ok: false, reason: 'folder', error: folder.error };

    const runEnv = cleanEnv();
    if (adapter.bin === 'gemini') {
      // Gemini refuses to work without a screen in a folder it does not trust. That is the user's decision, once per folder.
      let trust = folder.scratch || folders.geminiTrust(folder.path);
      if (trust === undefined) {
        trust = await askGeminiTrust(folder.path);
        if (trust !== undefined) folders.setGeminiTrust(folder.path, trust);
      }
      if (!trust) return { ok: false, reason: 'trust', error: `Gemini may not work in ${folder.path} yet` };
      runEnv.GEMINI_CLI_TRUST_WORKSPACE = 'true';
    }
    // The servers come first: when one of them does not work, nothing is sent to the AI.
    const servers = [];
    for (const spec of p.servers) {
      const control = new AbortController();
      run.stop = () => control.abort();
      if (run.stopped) break;
      emit({ type: 'tool', kind: 'command', status: 'running', stepId: `mcp-${spec.key}`, label: `Connecting @${spec.key}` });
      try {
        const own = SOURCE_OF[adapter.bin] !== undefined && spec.from?.source === SOURCE_OF[adapter.bin];
        const server = await mcp.prepare(spec, { cwd: folder.path, signal: control.signal });
        const tools = server.tools.filter((t) => (p.mayEdit || spec.allTools || t.readOnly) && /^[\w./-]+$/.test(t.name)).map((t) => t.name);
        if (!tools.length) {
          throw Object.assign(new Error(server.tools.length ? 'None of its tools is marked as only reading, and AI tools may not change anything now. Allow all its tools in MCPs if you trust it.' : 'It has no tools'), { reason: 'mcp' });
        }
        servers.push({ ...server, key: spec.key, own, name: own ? spec.from.key : `smart-ai-${spec.key}`, tools });
        emit({ type: 'tool', kind: 'command', status: 'done', stepId: `mcp-${spec.key}`, label: `Connecting @${spec.key}`, detail: `Tools it may use: ${tools.join(', ')}` });
      } catch (err) {
        // An open question is not an error yet: the page asks it and tries again.
        if (!err.ask) emit({ type: 'tool', kind: 'command', status: 'error', stepId: `mcp-${spec.key}`, label: `Connecting @${spec.key}`, detail: err.message });
        if (run.stopped) break;
        return { ok: false, reason: ['approval', 'refused'].includes(err.reason) ? err.reason : 'mcp', error: `@${spec.key}: ${err.message}`, ask: err.ask };
      }
    }
    run.stop = () => {};
    if (run.stopped) return { ok: false, reason: 'stopped', error: 'Stopped' };

    // What the tool reads for this run only. It may hold passwords, so nobody else can open it and it is deleted at the end.
    let temp = null;
    const writeFile = (name, data) => {
      temp ??= fs.mkdtempSync(path.join(os.tmpdir(), 'smart-ai-'));
      const file = path.join(temp, name);
      fs.writeFileSync(file, JSON.stringify(data), { mode: 0o600 });
      return file;
    };
    try {
      const more = servers.length ? adapter.mcp(servers, { writeFile, readFile: (f) => readJson(f), platform, env }) : {};
      Object.assign(runEnv, more.env);
      return await askTool(p, run, adapter, emit, { found, folder, runEnv, more });
    } finally {
      if (temp) fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  }

  async function askTool(p, run, adapter, emit, { found, folder, runEnv, more }) {
    const goOn = p.sessionId && adapter.resumes !== false;
    const prompt = goOn ? p.messages[p.messages.length - 1].content : asPrompt(p.system, p.messages);
    const { args, input } = adapter.start({
      prompt,
      sessionId: goOn ? p.sessionId : undefined,
      model: p.model,
      mayEdit: p.mayEdit,
      extra: more.extra,
      allow: more.allow,
      permissions: adapter.bin === 'agy' ? readJson(path.join(home, '.gemini', 'antigravity-cli', 'settings.json'))?.permissions : undefined,
    });
    const state = { text: '', tools: new Map() };
    emit({ type: 'thought', kind: 'thought', text: `Starting ${adapter.bin}…` });
    const job = startProcess({
      file: found.file,
      args: [...found.args, ...args],
      cwd: folder.path,
      env: runEnv,
      input,
      timeoutMs: p.timeoutSec * 1000,
      onLine(line) {
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          return; // a notice for people, not an event
        }
        if (message && typeof message === 'object') adapter.read(message, state, emit);
      },
    });
    run.stop = job.stop;
    const out = await job.result;

    const seen = {
      output: state.text.trim(),
      modelUsed: state.model || p.model,
      tokensIn: state.tokensIn,
      tokensOut: state.tokensOut,
      costUsd: state.costUsd,
      limit: state.limit,
      sessionId: adapter.resumes === false ? undefined : state.sessionId,
    };
    const bad = (reason, error) => ({ ok: false, ...seen, reason, error });
    if (out.ended === 'stopped') return bad('stopped', 'Stopped');
    if (out.ended === 'timeout') return bad('timeout', `${adapter.bin} was still busy after ${p.timeoutSec} seconds and was stopped`);
    if (out.ended === 'error') return bad('other', out.error);
    const error = state.error || (out.code !== 0 && (state.notice || out.stderr.trim().slice(-2000) || `${adapter.bin} ended with code ${out.code}`));
    if (error) return bad(state.limit?.reached ? 'limit' : reasonFor(`${error}\n${out.stderr}`), error);
    if (!state.finished) return bad('other', `${adapter.bin} ended without finishing its answer`);
    if (!seen.output) return bad('other', `${adapter.bin} sent an empty answer`);
    return { ok: true, ...seen };
  }

  function stopRun(input) {
    const run = runs.get(validate.stop(input));
    if (!run) return { ok: false };
    run.stopped = true;
    run.stop();
    return { ok: true };
  }

  function stopAll() {
    for (const runId of [...runs.keys()]) stopRun({ runId });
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
    const claudeCfg = readJson(path.join(home, '.claude.json'));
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
      // Counted from the local history against assumed allowances. The tool does not say how much is really left.
      estimated: true,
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
    const agyTool = tool('agy');
    if (!agyTool?.file) return { ok: true, agy: null, claude };

    const res = await startProcess({ file: agyTool.file, args: [...agyTool.args, 'usage', '--json'], cwd: home, env, timeoutMs: 10000 }).result;
    if (res.code !== 0 || !res.stdout) {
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

  function saveHandoverFile(input) {
    try {
      const { content, folderPath } = validate.handover(input);
      const folder = folders.use(folderPath);
      if (folder.error) return { ok: false, error: folder.error };
      const target = path.join(folder.path, 'HANDOVER.md');
      const there = fs.lstatSync(target, { throwIfNoEntry: false });
      if (there && !there.isFile()) return { ok: false, error: 'HANDOVER.md in that folder is not a normal file' };
      fs.writeFileSync(target, content, 'utf8');
      return { ok: true, path: target };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  return { checkServer, runCommand, canRun, scanLocalEnv, verifyApiKey, testOllama, modelsFor, triggerCliLogin, runAgentPromptStream, stopRun, stopAll, getLiveUsage, saveHandoverFile };
}

module.exports = { createBridge, asPrompt, shownCommand, LOGIN_PAGES };
