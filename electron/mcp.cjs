/**
 * MCP servers: works out what to start or call, checks that it answers, and asks which tools it has.
 * Protocol: modelcontextprotocol.io/specification/2025-06-18 (basic/lifecycle, basic/transports, server/tools).
 */
const path = require('path');
const os = require('os');
const { startProcess } = require('./runProcess.cjs');
const { readCommand, showWords, visible } = require('./commandLine.cjs');
const { readJson } = require('./files.cjs');

const PROTOCOL = '2025-06-18';
const CHECK_MS = 60000; // the first start of an npx server downloads it
const KEEP_MS = 5 * 60000;
const MAX_ANSWER = 8 * 1024 * 1024;

const fail = (message, more = {}) => Object.assign(new Error(message), more);

/** Where each tool keeps its own servers. Codex uses TOML, which is not read here. */
const CONFIGS = {
  claude: (home) => [path.join(home, '.claude.json')],
  agy: (home) => [path.join(home, '.gemini', 'config', 'mcp_config.json'), path.join(home, '.agy', 'mcp_config.json')],
  gemini: (home) => [path.join(home, '.gemini', 'settings.json')],
};
function ownServers(source, home) {
  for (const file of CONFIGS[source]?.(home) ?? []) {
    const servers = readJson(file)?.mcpServers;
    if (servers && typeof servers === 'object') return servers;
  }
  return {};
}

/** The tools fill in ${NAME} and ${NAME:-something else} in their own settings, so it is done here as well. */
const fill = (text, env) =>
  String(text).replace(/\$\{(\w+)(?::-([^}]*))?\}/g, (_all, name, other) => {
    const value = env[name] ?? other;
    if (value === undefined) throw fail(`${name} is used in the settings but not set on this computer`);
    return value;
  });

const strings = (v) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).map(([k, x]) => [k, String(x)]));

/** One form for all: { url, headers } or { file, args, env }. Throws with a text for the user. */
async function resolveServer(spec, { home, env, platform, keys }) {
  if (spec.from) {
    const servers = ownServers(spec.from.source, home);
    const saved = Object.prototype.hasOwnProperty.call(servers, spec.from.key) ? servers[spec.from.key] : null;
    const val = saved && JSON.parse(JSON.stringify(saved), (_k, v) => (typeof v === 'string' ? fill(v, env) : v));
    if (!val) throw fail(`${spec.from.key} is no longer in the settings of ${spec.from.source}`);
    const url = val.httpUrl || val.url || val.serverUrl;
    if (url) return { url: goodUrl(url), headers: strings(val.headers) };
    if (typeof val.command !== 'string') throw fail(`${spec.from.key} has no command and no address`);
    const quoted = `"${val.command.replace(/"/g, '\\"')}"`;
    const cmd = readCommand(quoted, { env, platform });
    if (cmd.error) throw fail(cmd.error);
    const args = (Array.isArray(val.args) ? val.args : []).map(String);
    return { file: cmd.file, args: [...cmd.args, ...args], env: strings(val.env), shown: [val.command, ...args] };
  }
  const secrets = {};
  for (const name of spec.secrets) {
    const saved = await keys.get(`mcp:${spec.id}:${name}`);
    if (saved?.provider !== 'mcp') throw fail(`The value of ${name} is not saved on this computer. Enter it again.`);
    secrets[name] = saved.value;
  }
  if (spec.transport === 'http') return { url: goodUrl(spec.target), headers: secrets };
  const cmd = readCommand(spec.target, { env, platform });
  if (cmd.error) throw fail(cmd.error);
  return { file: cmd.file, args: cmd.args, env: secrets, shown: cmd.shown };
}

function goodUrl(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    throw fail('The address of the server is not valid');
  }
  const here = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && here)) throw fail('The address has to start with https://. Only a server on this computer may use http://.');
  if (url.username || url.password) throw fail('Put the password in a header, not in the address');
  return url.href;
}

/** What the user is asked. Values of variables are never shown, only their names. */
function question(spec, server) {
  const names = Object.keys(server.url ? server.headers : server.env);
  return {
    title: server.url ? `Let AI tools use the server ${spec.key}?` : `Start the MCP server ${spec.key}?`,
    text: server.url ? visible(server.url) : showWords(server.shown),
    detail: [
      server.url ? 'What the AI sends to it goes to this address.' : 'This program runs with your rights and can do whatever you can do. Allow it only if you know where it comes from.',
      names.length ? `It gets the saved values: ${names.map(visible).join(', ')}.` : '',
    ].filter(Boolean).join('\n'),
  };
}

const clientInfo = { name: 'smart-ai', version: '2' };
const hello = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: PROTOCOL, capabilities: {}, clientInfo } };

/** The same conversation for both ways of talking: say hello, then ask for the tools, page by page. */
async function talk(request, notify) {
  const first = await request(hello);
  if (!first?.protocolVersion) throw fail('It answered, but not like an MCP server');
  await notify({ jsonrpc: '2.0', method: 'notifications/initialized' }, first.protocolVersion);
  const tools = [];
  let cursor;
  if (first.capabilities?.tools) {
    for (let page = 0; page < 50; page++) {
      const res = await request({ jsonrpc: '2.0', id: page + 2, method: 'tools/list', params: cursor ? { cursor } : {} }, first.protocolVersion);
      for (const t of Array.isArray(res?.tools) ? res.tools : []) {
        if (typeof t?.name === 'string') tools.push({ name: t.name, readOnly: t.annotations?.readOnlyHint === true });
      }
      cursor = res?.nextCursor;
      if (!cursor) break;
    }
  }
  return { name: String(first.serverInfo?.name || ''), tools };
}

const answerOf = (msg) => {
  if (msg.error) throw fail(`The server said: ${String(msg.error.message || msg.error.code).slice(0, 300)}`);
  return msg.result;
};

async function talkToProgram(server, { cwd, env, signal }) {
  const waiting = new Map();
  let ended = null;
  const runEnv = { ...env, ...server.env };
  delete runEnv.ELECTRON_RUN_AS_NODE;
  const job = startProcess({
    file: server.file,
    args: server.args,
    cwd,
    env: runEnv,
    keepOpen: true,
    timeoutMs: CHECK_MS,
    onLine(line) {
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        return; // servers should not, but some print a greeting here
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.method && msg.id !== undefined) {
        job.write(`${JSON.stringify(msg.method === 'ping' ? { jsonrpc: '2.0', id: msg.id, result: {} } : { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'not supported' } })}\n`);
      } else if (waiting.has(msg.id)) {
        waiting.get(msg.id).resolve(msg);
        waiting.delete(msg.id);
      }
    },
  });
  const over = job.result.then((out) => {
    const why = out.stderr.trim().slice(-600);
    ended = fail(
      out.ended === 'timeout' ? `No answer within ${CHECK_MS / 1000} seconds${why ? `: ${why}` : ''}`
      : out.ended === 'error' ? `It could not be started: ${out.error}`
      : out.ended === 'stopped' ? 'Stopped'
      : `It ended right away${out.code ? ` with code ${out.code}` : ''}${why ? `: ${why}` : ''}`
    );
    for (const w of waiting.values()) w.reject(ended);
    waiting.clear();
  });
  const stop = () => job.stop();
  signal?.addEventListener('abort', stop, { once: true });
  if (signal?.aborted) stop();
  try {
    return await talk(
      (message) =>
        new Promise((resolve, reject) => {
          if (ended) return reject(ended);
          waiting.set(message.id, { resolve, reject });
          job.write(`${JSON.stringify(message)}\n`);
        }).then(answerOf),
      async (message) => job.write(`${JSON.stringify(message)}\n`)
    );
  } finally {
    signal?.removeEventListener('abort', stop);
    job.stop();
    await over;
  }
}

/** The answer to one request, which comes as JSON or as a stream of events. */
async function readAnswer(res, id) {
  const events = /text\/event-stream/i.test(res.headers.get('content-type') || '');
  if (!events) return JSON.parse((await res.text()).slice(0, MAX_ANSWER));
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_ANSWER) break;
      const parts = (rest + decoder.decode(value, { stream: true })).split(/\r?\n\r?\n/);
      rest = parts.pop();
      for (const part of parts) {
        const data = part.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('\n');
        if (!data.trim()) continue;
        const msg = JSON.parse(data);
        if (msg.id === id && !msg.method) return msg;
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  throw fail('The connection ended before the answer came');
}

async function talkToAddress(server, { fetch, signal }) {
  let session;
  const limit = AbortSignal.timeout(CHECK_MS / 2);
  const post = async (message, version) => {
    const res = await fetch(server.url, {
      method: 'POST',
      // A redirect could carry the headers, and with them a password, to somebody else.
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
      headers: {
        ...server.headers,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(version ? { 'MCP-Protocol-Version': version } : {}),
        ...(session ? { 'Mcp-Session-Id': session } : {}),
      },
      body: JSON.stringify(message),
    }).catch((err) => {
      throw fail(signal?.aborted ? 'Stopped' : limit.aborted ? 'No answer in time' : `Not reachable: ${err.cause?.message || err.message}`);
    });
    if (res.status === 401 || res.status === 403) throw fail(`The server wants a sign-in (HTTP ${res.status}). Add the header it needs, for example Authorization.`);
    if (!res.ok) throw fail(`The server answered with HTTP ${res.status}`);
    session ??= res.headers.get('mcp-session-id') || undefined;
    return res;
  };
  return talk(
    async (message, version) => {
      const res = await post(message, version);
      let msg;
      try {
        msg = await readAnswer(res, message.id);
      } catch (err) {
        throw err instanceof SyntaxError ? fail('It answered, but not like an MCP server') : err;
      }
      return answerOf(msg);
    },
    async (message, version) => void (await post(message, version)).body?.cancel().catch(() => {})
  );
}

function createMcp({ home = os.homedir(), env, platform, fetch, keys, approvals }) {
  const known = new Map();

  /** Resolved, allowed by the user and answering. Otherwise an error, or one with `.ask` for the page. */
  async function prepare(spec, { cwd, signal, fresh = false }) {
    const server = await resolveServer(spec, { home, env, platform, keys });
    const no = await approvals.need({ kind: 'mcp', key: spec.key, ...server }, question(spec, server));
    if (no?.ask) throw fail('This server has to be allowed first', { reason: 'approval', ask: no.ask });
    if (no) throw fail(`${spec.key} was not allowed, so nothing was started`, { reason: 'refused' });
    const id = approvals.hashOf([server, cwd]);
    const old = known.get(id);
    if (!fresh && old && Date.now() - old.at < KEEP_MS) return { ...server, ...old.info };
    known.delete(id);
    const info = await (server.url ? talkToAddress(server, { fetch, signal }) : talkToProgram(server, { cwd, env, signal }));
    known.set(id, { at: Date.now(), info });
    return { ...server, ...info };
  }

  return { prepare, ownServers: (source) => ownServers(source, home) };
}

module.exports = { createMcp, ownServers };
