/** Everything the page sends is checked here before it is used. Unknown fields are dropped. */
const AGENTS = ['agy-cli', 'claude-cli', 'chatgpt-cli', 'gemini-cli', 'openai-api', 'claude-api', 'ollama-local'];
const PROVIDERS = ['openai', 'anthropic', 'gemini'];
const MAX_TEXT = 2 * 1024 * 1024;

const fail = (what) => {
  throw Object.assign(new Error(`Not accepted: ${what}`), { invalid: true });
};
const object = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : fail('the message has the wrong form'));
const text = (v, name, max) => (typeof v === 'string' && v.length <= max && !(max < MAX_TEXT && v.includes('\0')) ? v : fail(name));
const optional = (v, check) => (v === undefined || v === null || v === '' ? undefined : check(v));
const oneOf = (v, list, name) => (list.includes(v) ? v : fail(name));
// These become arguments of a program, so they may not look like an option.
const word = (v, name) => (typeof v === 'string' && /^[A-Za-z0-9][\w.:/@-]{0,150}$/.test(v) ? v : fail(name));

const id = (v) => word(v, 'id');

function run(input) {
  const p = object(input);
  const messages = Array.isArray(p.messages) ? p.messages : [{ role: 'user', content: p.prompt }];
  if (!messages.length || messages.length > 2000) fail('messages');
  const clean = messages.map((m) => ({ role: oneOf(object(m).role, ['user', 'assistant'], 'role'), content: text(m.content, 'message text', MAX_TEXT) }));
  if (clean.reduce((n, m) => n + m.content.length, 0) > MAX_TEXT) fail('the conversation is too long');
  const last = clean[clean.length - 1];
  if (last.role !== 'user' || !last.content.trim()) fail('the message is empty');
  const seconds = optional(p.timeoutSec, Number);
  return {
    runId: id(p.runId),
    agentId: oneOf(p.agentId, AGENTS, 'agent'),
    messages: clean,
    system: optional(p.system, (v) => text(v, 'instructions', 20000)),
    accountId: optional(p.accountId, id),
    sessionId: optional(p.sessionId, id),
    model: optional(p.model, (v) => word(v, 'model')),
    folderPath: optional(p.folderPath, (v) => text(v, 'folder', 4096)),
    endpointUrl: optional(p.endpointUrl, (v) => text(v, 'address', 2048)),
    mayEdit: p.mayEdit === true,
    servers: optional(p.servers, serverList) ?? [],
    timeoutSec: seconds === undefined ? 600 : Number.isFinite(seconds) ? Math.min(7200, Math.max(10, seconds)) : fail('time limit'),
  };
}

const NAME = /^[A-Za-z_][A-Za-z0-9_-]{0,60}$/;

/** An MCP server as the page knows it. `from` points at one in the settings of a tool, and its values stay out of the page. */
function server(input) {
  const p = object(input);
  const from = p.from ? { source: oneOf(object(p.from).source, ['claude', 'agy', 'gemini'], 'source'), key: text(p.from.key, 'server', 200) } : undefined;
  const secrets = Array.isArray(p.secrets) ? p.secrets : [];
  if (secrets.length > 20 || !secrets.every((n) => typeof n === 'string' && NAME.test(n))) fail('the names of the values');
  return {
    id: id(p.id),
    key: /^[a-z0-9][a-z0-9-]{0,40}$/.test(p.key) ? p.key : fail('the @name of the server'),
    allTools: p.allTools === true,
    secrets: from ? [] : secrets,
    from,
    transport: from ? undefined : oneOf(p.transport, ['stdio', 'http'], 'transport'),
    target: from ? undefined : text(p.target, 'command or address', 4096).trim(),
  };
}
function serverList(v) {
  if (!Array.isArray(v) || v.length > 20) fail('servers');
  const all = v.map(server);
  return new Set(all.map((s) => s.key)).size === all.length ? all : fail('two servers with the same @name');
}

const saveKey = (input) => {
  const p = object(input);
  if (p.provider === 'mcp') {
    const keyId = id(p.id);
    if (!keyId.startsWith('mcp:')) fail('id');
    const secret = text(p.value, 'value', 4096).trim();
    if (!secret || /[\r\n]/.test(secret)) fail('the value is empty or has more than one line');
    return { id: keyId, provider: 'mcp', value: secret };
  }
  const value = text(p.value, 'key', 4096).trim();
  if (!value || /\s/.test(value)) fail('the key is empty or has spaces in it');
  if (id(p.id).startsWith('mcp:')) fail('id');
  return { id: p.id, provider: oneOf(p.provider, PROVIDERS, 'provider'), value };
};

module.exports = {
  AGENTS,
  run,
  saveKey,
  server,
  checkServer: (p) => ({ runId: id(object(p).runId), server: server(p.server), folderPath: optional(p.folderPath, (v) => text(v, 'folder', 4096)) }),
  command: (p) => ({
    runId: id(object(p).runId),
    command: text(p.command, 'command', 2000).trim(),
    folderPath: text(p.folderPath, 'folder', 4096),
    timeoutSec: Math.min(7200, Math.max(10, Number(p.timeoutSec) || 600)),
  }),
  commands: (p) => (Array.isArray(object(p).commands) && p.commands.length <= 200 ? p.commands.map((c) => text(c, 'command', 2000)) : fail('commands')),
  answer: (p) => ({ id: /^[0-9a-f]{64}$/.test(object(p).id) ? p.id : fail('id'), reply: oneOf(p.reply, ['always', 'once', 'no'], 'answer') }),
  stop: (p) => id(object(p).runId),
  removeKey: (p) => id(object(p).id),
  verifyKey: (p) => {
    const q = object(p);
    return q.id ? { id: id(q.id) } : { provider: oneOf(q.provider, PROVIDERS, 'provider'), value: saveKey({ ...q, id: 'check' }).value };
  },
  login: (p) => ({ providerId: oneOf(object(p).providerId, AGENTS, 'agent'), forceNew: Boolean(p.forceNew) }),
  ollama: (p) => optional(object(p).url, (v) => text(v, 'address', 2048)),
  models: (p) => ({ provider: oneOf(object(p).provider, [...PROVIDERS, 'ollama'], 'provider'), accountId: optional(p.accountId, id), endpointUrl: optional(p.endpointUrl, (v) => text(v, 'address', 2048)) }),
  handover: (p) => ({ content: text(object(p).content, 'text', MAX_TEXT), folderPath: text(p.folderPath, 'folder', 4096) }),
  state: (p) => (JSON.stringify(object(p)).length <= 20 * 1024 * 1024 ? p : fail('the saved state is too large')),
};
