/**
 * One adapter per command line tool: how to ask it something, how to go on with an earlier session, and how to read
 * what it prints. The prompt always travels through stdin, never as an argument.
 *
 * `mayEdit` is the user's choice. It is always passed on, also when it is "no": some of these tools change files without
 * asking when they run without a screen.
 *
 * Flags checked on 2026-12-29:
 *   claude  `claude --help` 2.1.356 and code.claude.com/docs/en/cli-reference
 *   codex   github.com/openai/codex codex-rs/exec/src/cli.rs, exec_events.rs and utils/cli/src/shared_options.rs
 *   gemini  github.com/google-gemini/gemini-cli docs/cli/cli-reference.md and packages/core/src/output/types.ts
 *   agy     antigravity.google/docs/cli/headless, /reference, /settings and /permissions
 *
 * read(message, state, emit) looks at one JSON line. It fills in state: text, sessionId, model, tokensIn, tokensOut,
 * costUsd, limit, error, finished.
 */
const path = require('path');

/**
 * MCP servers for one run: `servers` is [{ key, name, own, url, headers, file, args, env, tools }]. `own` is set when the
 * tool has the server in its own settings, `tools` are the names it may use. Nothing is written to the user's settings.
 * Sources, 2026-12-29: code.claude.com/docs/en/mcp and /permissions; codex-rs/config/src/mcp_types.rs and the Codex
 * config-advanced page; gemini-cli docs/tools/mcp-server.md and docs/reference/configuration.md;
 * antigravity.google/docs/cli/mcp and /permissions. Antigravity has no way to get a server for one run only.
 */
const clash = (message) => Object.assign(new Error(message), { reason: 'mcp' });
const kindOf = (tool) => {
  if (/view|read|list|grep|glob|find|search|explore|fetch/i.test(tool)) return 'explore';
  if (/write|edit|replace|patch|file_change/i.test(tool)) return 'edit';
  return 'command';
};
const short = (value) => {
  const text = typeof value === 'string' ? value : value === undefined ? '' : JSON.stringify(value);
  return text.length > 4000 ? `${text.slice(0, 4000)}…` : text;
};
const labelOf = (tool, input = {}) =>
  short(input.command || input.CommandLine || input.file_path || input.path || input.pattern || input.query || input.url || tool).slice(0, 200);
const say = (state, emit, text) => {
  if (!text) return;
  state.text += text;
  emit({ type: 'delta', text });
};
const tool = (state, emit, id, name, input) => {
  const step = { kind: kindOf(name), label: labelOf(name, input), stepId: String(id) };
  state.tools.set(String(id), step);
  emit({ type: 'tool', status: 'running', ...step, detail: short(input) });
};
const toolDone = (state, emit, id, failed, output) => {
  const step = state.tools.get(String(id));
  if (step) emit({ type: 'tool', status: failed ? 'error' : 'done', ...step, detail: short(output) });
};

/** resetsAt is in seconds. How much is used is only sometimes given, and then as a part of 1. */
function claudeLimit(info) {
  const used = info.utilization;
  return {
    reached: info.status === 'rejected',
    resetsAt: Number.isFinite(info.resetsAt) ? (info.resetsAt < 1e12 ? info.resetsAt * 1000 : info.resetsAt) : undefined,
    usedPct: Number.isFinite(used) && used >= 0 && used <= 1 ? Math.round(used * 100) : undefined,
    window: { five_hour: '5h', seven_day: 'weekly' }[info.rateLimitType],
  };
}

const claude = {
  bin: 'claude',
  login: ['auth', 'login'],
  mcp(servers, { writeFile }) {
    const added = servers.filter((s) => !s.own);
    const config = Object.fromEntries(added.map((s) => [s.name, s.url ? { type: 'http', url: s.url, headers: s.headers } : { type: 'stdio', command: s.file, args: s.args, env: s.env }]));
    const allowed = servers.flatMap((s) => s.tools.map((t) => `mcp__${s.name.replace(/[^\w-]/g, '_')}__${t}`));
    return { extra: [...(added.length ? ['--mcp-config', writeFile('mcp.json', { mcpServers: config })] : []), '--allowedTools', allowed.join(',')] };
  },
  start: ({ prompt, sessionId, model, mayEdit, extra = [] }) => ({
    args: [
      ...(mayEdit ? ['--permission-mode', 'acceptEdits'] : ['--permission-mode', 'dontAsk', '--tools', 'Read,Grep,Glob']),
      '-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
      ...(model ? ['--model', model] : []),
      ...(sessionId ? ['--resume', sessionId] : []),
      ...extra,
    ],
    input: prompt,
  }),
  read(m, state, emit) {
    if (m.session_id) state.sessionId = m.session_id;
    if (m.type === 'system' && m.subtype === 'init') state.model = m.model || state.model;
    else if (m.type === 'stream_event' && !m.parent_tool_use_id) {
      const d = m.event?.delta;
      if (d?.type === 'text_delta') {
        state.streamed = true;
        say(state, emit, d.text);
      } else if (d?.type === 'thinking_delta') emit({ type: 'thought', kind: 'thought', text: 'Thinking…' });
      else if (m.event?.type === 'content_block_start' && m.event.content_block?.type === 'text' && state.text) say(state, emit, '\n\n');
    } else if (m.type === 'assistant' && !m.parent_tool_use_id) {
      for (const part of m.message?.content || []) {
        if (part.type === 'tool_use') tool(state, emit, part.id, part.name, part.input);
        else if (part.type === 'text' && !state.streamed) say(state, emit, part.text);
      }
    } else if (m.type === 'user' && Array.isArray(m.message?.content)) {
      for (const part of m.message.content) {
        if (part.type === 'tool_result') toolDone(state, emit, part.tool_use_id, part.is_error, part.content);
      }
    } else if (m.type === 'rate_limit_event' && m.rate_limit_info) state.limit = claudeLimit(m.rate_limit_info);
    else if (m.type === 'result') {
      state.finished = true;
      const u = m.usage || {};
      if (m.usage) {
        state.tokensIn = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
        state.tokensOut = u.output_tokens || 0;
      }
      if (typeof m.total_cost_usd === 'number') state.costUsd = m.total_cost_usd;
      if (m.is_error || m.subtype !== 'success') state.error = m.result || (m.errors || []).join('\n') || `Claude stopped: ${m.subtype}`;
      else if (typeof m.result === 'string' && !state.text) state.text = m.result;
    }
  },
};

const codex = {
  bin: 'codex',
  login: ['login'],
  /** Passwords go through the environment, because other programs can read the arguments of a running one. */
  mcp(servers) {
    const env = {};
    const extra = [];
    const put = (name, value) => {
      if (/^(?:OPENAI|CODEX)_/i.test(name) || (name in env && env[name] !== value)) throw clash(`Codex cannot pass ${name} on to this server. Use another AI for it.`);
      env[name] = value;
    };
    servers.forEach((s, n) => {
      const set = (key, value) => extra.push('-c', `mcp_servers.${s.name}.${key}=${toml(value)}`);
      if (s.url) {
        set('url', s.url);
        const names = Object.keys(s.headers).map((h, i) => [h, `SMART_AI_HEADER_${n}_${i}`]);
        for (const [h, name] of names) put(name, s.headers[h]);
        if (names.length) set('env_http_headers', Object.fromEntries(names));
      } else {
        set('command', s.file);
        set('args', s.args);
        for (const [k, v] of Object.entries(s.env)) put(k, v);
        if (Object.keys(s.env).length) set('env_vars', Object.keys(s.env));
      }
      set('enabled_tools', s.tools);
      set('default_tools_approval_mode', 'approve');
      set('required', true);
    });
    return { extra, env };
  },
  start: ({ prompt, sessionId, model, mayEdit, extra = [] }) => ({
    // --sandbox belongs to `exec` and has to stand before `resume`.
    // The folder was already approved in Smart AI, so it does not have to be a git repository as well.
    args: ['exec', '--sandbox', mayEdit ? 'workspace-write' : 'read-only', ...extra, ...(sessionId ? ['resume', sessionId] : []), '--json', '--skip-git-repo-check', ...(model ? ['--model', model] : []), '-'],
    input: prompt,
  }),
  read(m, state, emit) {
    const item = m.item || {};
    if (m.type === 'thread.started') state.sessionId = m.thread_id;
    else if (m.type === 'item.started' || m.type === 'item.completed') {
      const done = m.type === 'item.completed';
      if (item.type === 'agent_message' && done) say(state, emit, (state.text ? '\n\n' : '') + item.text);
      else if (item.type === 'reasoning') emit({ type: 'thought', kind: 'thought', text: short(item.text).slice(0, 200), detail: short(item.text) });
      else if (['command_execution', 'file_change', 'mcp_tool_call', 'web_search'].includes(item.type)) {
        const input =
          item.type === 'command_execution' ? { command: item.command }
          : item.type === 'file_change' ? { path: (item.changes || []).map((c) => c.path).join(', ') }
          : { query: item.query || item.tool };
        if (!state.tools.has(String(item.id))) tool(state, emit, item.id, item.type, input);
        if (done) toolDone(state, emit, item.id, /failed|declined/.test(item.status || ''), item.aggregated_output || item.changes || item.result);
      }
    } else if (m.type === 'turn.completed') {
      state.finished = true;
      state.tokensIn = m.usage?.input_tokens;
      state.tokensOut = m.usage?.output_tokens;
    } else if (m.type === 'turn.failed') {
      state.finished = true;
      state.error = m.error?.message || 'Codex could not finish';
    } else if (m.type === 'error') state.notice = m.message;
  },
};

const gemini = {
  bin: 'gemini',
  // Gemini signs in from its own terminal screen; there is no separate login command.
  login: null,
  // `--resume` takes a list number, not a session id, so the whole conversation is sent each time.
  resumes: false,
  /**
   * There is no flag for it. The lowest layer of settings can be read from another file, so the servers are added there,
   * next to what that layer already holds. `trust` only means that these tools are not asked about again.
   */
  mcp(servers, { writeFile, readFile, platform, env }) {
    const base = platform === 'win32' ? 'C:\\ProgramData\\gemini-cli' : platform === 'darwin' ? '/Library/Application Support/GeminiCli' : '/etc/gemini-cli';
    const system = env.GEMINI_CLI_SYSTEM_SETTINGS_PATH;
    const old = readFile(env.GEMINI_CLI_SYSTEM_DEFAULTS_PATH || path.join(system ? path.dirname(system) : base, 'system-defaults.json')) || {};
    const mine = Object.fromEntries(servers.map((s) => [
      s.name,
      { ...(s.url ? { httpUrl: s.url, headers: s.headers } : { command: s.file, args: s.args, env: s.env }), trust: true, includeTools: s.tools },
    ]));
    return { env: { GEMINI_CLI_SYSTEM_DEFAULTS_PATH: writeFile('gemini.json', { ...old, mcpServers: { ...old.mcpServers, ...mine } }) } };
  },
  start: ({ prompt, model, mayEdit }) => ({
    // In `default` everything that would need a question is refused, because nobody can answer it.
    args: ['--approval-mode', mayEdit ? 'auto_edit' : 'default', '--output-format', 'stream-json', ...(model ? ['--model', model] : [])],
    input: prompt,
  }),
  read(m, state, emit) {
    if (m.type === 'init') {
      state.model = m.model || state.model;
    } else if (m.type === 'message' && m.role === 'assistant') say(state, emit, m.content);
    else if (m.type === 'tool_use') tool(state, emit, m.tool_id, m.tool_name, m.parameters);
    else if (m.type === 'tool_result') toolDone(state, emit, m.tool_id, m.status === 'error', m.output || m.error?.message);
    else if (m.type === 'error') state.notice = m.message;
    else if (m.type === 'result') {
      state.finished = true;
      state.tokensIn = m.stats?.input_tokens;
      state.tokensOut = m.stats?.output_tokens;
      if (m.status !== 'success') state.error = m.error?.message || state.notice || 'Gemini could not finish';
    }
  },
};

const agy = {
  bin: 'agy',
  login: ['login'],
  /**
   * Without --mode it changes files by itself, so "no" is a rule for this one run. Such a rule replaces the user's own
   * list of permissions, which is why that list is passed along in `permissions`.
   */
  mcp(servers) {
    const other = servers.find((s) => !s.own);
    if (other) throw clash(`Antigravity only uses servers from its own settings. Add ${other.key} there with "agy mcp add", or choose another AI.`);
    return { allow: servers.flatMap((s) => s.tools.map((t) => `mcp(${s.name}/${t})`)) };
  },
  start: ({ prompt, sessionId, model, mayEdit, permissions = {}, allow = [] }) => ({
    args: [
      ...(mayEdit ? ['--mode', 'accept-edits'] : []),
      ...(mayEdit && !allow.length
        ? []
        : ['--settings', JSON.stringify({
            ...(mayEdit ? {} : { agentMode: '' }),
            permissions: {
              ...permissions,
              ...(allow.length ? { allow: [...(permissions.allow || []), ...allow] } : {}),
              ...(mayEdit ? {} : { deny: [...(permissions.deny || []), 'write_file(*)', 'command(*)'] }),
            },
          })]),
      '--input-format', 'stream-json', '--output-format', 'stream-json',
      ...(model ? ['--model', model] : []),
      ...(sessionId ? ['--conversation', sessionId] : []),
    ],
    input: `${JSON.stringify({ event: 'user', message: { content: prompt } })}\n`,
  }),
  read(m, state, emit) {
    if (m.event === 'init') {
      state.sessionId = m.conversation_id;
      state.model = m.init?.model || state.model;
    } else if (m.event === 'step_update') {
      const s = m.step_update || {};
      if (s.step_type === 'agent_response') say(state, emit, s.text_delta);
      else if (s.thought_delta) emit({ type: 'thought', kind: 'thought', text: short(s.thought_delta).slice(0, 200), detail: short(s.thought_delta) });
      else if (s.tool_name || s.tool_info) {
        const name = s.tool_name || s.tool_info.name;
        if (!state.tools.has(String(s.step_index))) tool(state, emit, s.step_index, name, s.tool_info?.parameters);
        if (s.state === 'DONE') toolDone(state, emit, s.step_index, Boolean(s.tool_info?.error), s.tool_info?.error?.message || s.tool_info?.output);
      }
    } else if (m.event === 'result') {
      const r = m.result || {};
      state.finished = true;
      state.sessionId = r.conversation_id || state.sessionId;
      state.tokensIn = r.usage?.input_tokens;
      state.tokensOut = r.usage?.output_tokens;
      if (r.status !== 'SUCCESS') state.error = r.error || `Antigravity stopped: ${r.status}`;
      else if (!state.text) state.text = r.response || '';
    }
  },
};

/** A TOML value. JSON strings are valid TOML strings except for the character DEL, which JSON leaves as it is. */
const toml = (v) =>
  Array.isArray(v) ? `[${v.map(toml).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, x]) => `${toml(k)}=${toml(x)}`).join(',')}}`
  : JSON.stringify(v).replace(/\x7f/g, '\\u007f');

const ADAPTERS = { 'claude-cli': claude, 'chatgpt-cli': codex, 'gemini-cli': gemini, 'agy-cli': agy };

/** Why something failed, so that the app can offer the right next step. */
function reasonFor(text = '') {
  if (/\b429\b|rate.?limit|usage limit|quota|hit your .*limit|too many requests|resource.?exhausted|insufficient credit/i.test(text)) return 'limit';
  if (/\b401\b|unauthori[sz]ed|not (?:logged|signed) in|not authenticated|authentication required|invalid (?:api key|authentication)|please run .*login|session expired|token (?:has )?expired/i.test(text)) return 'login';
  return 'other';
}

module.exports = { ADAPTERS, reasonFor };
