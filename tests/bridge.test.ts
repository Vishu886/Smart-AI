import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { load, sandbox } from './standIn';

const { createBridge, shownCommand } = load('../electron/localBridge.cjs');
const { createFolderStore } = load('../electron/folders.cjs');
const { createKeyStore } = load('../electron/keys.cjs');

let box: ReturnType<typeof sandbox>;
const fetchFake = vi.fn();
const askGeminiTrust = vi.fn();
let keys: any;
let bridge: any;
let events: any[];

beforeEach(() => {
  box = sandbox();
  fetchFake.mockReset().mockRejectedValue(new Error('no web in tests'));
  askGeminiTrust.mockReset();
  keys = createKeyStore();
  const folders = createFolderStore({ allowed: [box.project], home: box.home, scratch: path.join(box.root, 'scratch') });
  bridge = createBridge({ home: box.home, env: box.env, platform: 'win32', fetch: fetchFake, folders, keys, askGeminiTrust });
  events = [];
});
afterEach(() => {
  bridge.stopAll();
  box.clean();
});

const run = (agentId: string, more: object = {}) =>
  bridge.runAgentPromptStream(
    { runId: 'run-1', agentId, messages: [{ role: 'user', content: 'hi' }], folderPath: box.project, ...more },
    (e: any) => e.type !== 'tick' && events.push(e)
  );
const text = () => events.filter((e) => e.type === 'delta').map((e) => e.text).join('');

describe('reading what each tool prints', () => {
  it('claude', async () => {
    const seen = box.tool(
      'claude',
      `say({ type: 'system', subtype: 'init', session_id: 's-1', model: 'model-x' });
say({ type: 'stream_event', session_id: 's-1', event: { delta: { type: 'text_delta', text: 'Hel' } } });
say({ type: 'stream_event', session_id: 's-1', event: { delta: { type: 'text_delta', text: 'lo' } } });
say({ type: 'assistant', message: { content: [{ type: 'text', text: 'Hello' }, { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'ls' } }] } });
say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: 'a.txt' }] } });
say({ type: 'result', subtype: 'success', result: 'Hello', total_cost_usd: 0.01, usage: { input_tokens: 5, cache_read_input_tokens: 7, output_tokens: 2 } });`
    );
    expect(await run('claude-cli', { sessionId: 's-1', model: 'model-x' })).toMatchObject({
      ok: true, output: 'Hello', modelUsed: 'model-x', sessionId: 's-1', tokensIn: 12, tokensOut: 2, costUsd: 0.01,
    });
    expect(text()).toBe('Hello');
    expect(events.filter((e) => e.type === 'tool').map((e) => [e.status, e.kind, e.label])).toEqual([['running', 'command', 'ls'], ['done', 'command', 'ls']]);
    expect(events.every((e) => e.runId === 'run-1')).toBe(true);
    expect(seen()).toMatchObject({ input: 'hi', cwd: box.project });
    expect(seen().args).toEqual(expect.arrayContaining(['-p', '--resume', 's-1', '--model', 'model-x']));
  });

  it('codex', async () => {
    const seen = box.tool(
      'codex',
      `say({ type: 'thread.started', thread_id: 'c-1' });
say({ type: 'item.completed', item: { id: 'i1', type: 'command_execution', command: 'ls', status: 'failed', aggregated_output: 'no' } });
say({ type: 'item.completed', item: { id: 'i2', type: 'agent_message', text: 'Hello' } });
say({ type: 'turn.completed', usage: { input_tokens: 3, output_tokens: 4 } });`
    );
    expect(await run('chatgpt-cli')).toMatchObject({ ok: true, output: 'Hello', sessionId: 'c-1', tokensIn: 3, tokensOut: 4 });
    expect(events.filter((e) => e.type === 'tool').map((e) => e.status)).toEqual(['running', 'error']);
    expect(seen().args).toEqual(['exec', '--json', '--skip-git-repo-check', '-']);
  });

  it('agy', async () => {
    const seen = box.tool(
      'agy',
      `say({ event: 'init', conversation_id: 'g-1', init: { model: 'model-y' } });
say({ event: 'step_update', step_update: { step_index: 1, step_type: 'tool', state: 'DONE', tool_info: { name: 'view_file', parameters: { path: 'a.txt' }, output: 'x' } } });
say({ event: 'step_update', step_update: { step_index: 2, step_type: 'agent_response', text_delta: 'Hello' } });
say({ event: 'result', result: { status: 'SUCCESS', response: 'Hello', usage: { input_tokens: 1, output_tokens: 2 } } });`
    );
    expect(await run('agy-cli')).toMatchObject({ ok: true, output: 'Hello', sessionId: 'g-1', modelUsed: 'model-y' });
    expect(events.filter((e) => e.type === 'tool').map((e) => [e.status, e.kind, e.label])).toEqual([['running', 'explore', 'a.txt'], ['done', 'explore', 'a.txt']]);
    expect(JSON.parse(seen().input)).toEqual({ event: 'user', message: { content: 'hi' } });
  });

  it('gemini, which must be allowed once for each folder', async () => {
    const seen = box.tool('gemini', "say({ type: 'message', role: 'assistant', content: 'Hello' }); say({ type: 'result', status: 'success', stats: {} });");
    expect(await run('gemini-cli')).toMatchObject({ ok: false, reason: 'trust' });
    expect(seen).toThrow();
    askGeminiTrust.mockResolvedValue(true);
    expect(await run('gemini-cli')).toMatchObject({ ok: true, output: 'Hello' });
    expect(await run('gemini-cli')).toMatchObject({ ok: true });
    expect(askGeminiTrust).toHaveBeenCalledTimes(2);
    expect(seen().trust).toBe('true');
  });
});

describe('when it does not work', () => {
  it('sends the whole conversation to a tool without a session', async () => {
    const seen = box.tool('claude', "say({ type: 'result', subtype: 'success', result: 'ok' })");
    await run('claude-cli', { system: 'Be brief', messages: [{ role: 'user', content: 'My dog is Rex' }, { role: 'assistant', content: 'Nice' }, { role: 'user', content: 'His name?' }] });
    expect(seen().input).toBe('Be brief\n\nConversation so far:\n\nUser:\nMy dog is Rex\n\nAssistant:\nNice\n\nUser: His name?');
  });

  it.each([
    ['limit', "say({ type: 'result', subtype: 'success', is_error: true, result: 'You have hit your usage limit' })"],
    ['login', "process.stderr.write('Not logged in. Please run /login'); process.exitCode = 1"],
    ['other', "say({ type: 'stream_event', event: { delta: { type: 'text_delta', text: 'half' } } })"],
    ['timeout', 'setInterval(() => {}, 1000)'],
  ])('says why: %s', async (reason, code) => {
    box.tool('claude', code);
    const job = run('claude-cli', reason === 'timeout' ? { timeoutSec: 10 } : {});
    expect(await job).toMatchObject({ ok: false, reason });
  });

  it('keeps the part that had arrived when it is stopped', async () => {
    box.tool('claude', "say({ type: 'stream_event', event: { delta: { type: 'text_delta', text: 'half' } } }); setInterval(() => {}, 1000)");
    const job = run('claude-cli');
    await vi.waitFor(() => expect(text()).toBe('half'), { timeout: 5000 });
    expect(bridge.stopRun({ runId: 'run-1' })).toEqual({ ok: true });
    expect(await job).toMatchObject({ ok: false, reason: 'stopped', output: 'half' });
  });

  it('names a missing tool, a missing key and a wrong folder', async () => {
    expect(await run('claude-cli')).toMatchObject({ reason: 'missing' });
    expect(await run('openai-api')).toMatchObject({ reason: 'login' });
    box.tool('claude', '');
    expect(await run('claude-cli', { folderPath: box.home })).toMatchObject({ reason: 'folder' });
  });

  it('does not follow a link out of an allowed folder', async () => {
    fs.symlinkSync(box.home, path.join(box.project, 'link'), 'junction');
    box.tool('claude', '');
    expect(await run('claude-cli', { folderPath: path.join(box.project, 'link') })).toMatchObject({ reason: 'folder' });
  });
});

describe('web APIs', () => {
  const answer = (status: number, body: object) => ({ ok: status < 400, status, json: async () => body });

  it('uses the key of the chosen account, and only for its own provider', async () => {
    keys.set({ id: 'k1', provider: 'openai', value: 'sk-1' });
    await vi.waitFor(async () => expect(await keys.get('k1')).toBeTruthy());
    fetchFake.mockResolvedValue(answer(200, { model: 'm', choices: [{ message: { content: 'Hello' } }], usage: { prompt_tokens: 1, completion_tokens: 2 } }));
    expect(await run('openai-api', { accountId: 'k1' })).toMatchObject({ ok: true, output: 'Hello', tokensIn: 1 });
    expect(fetchFake.mock.calls[0][0]).toMatch(/^https:\/\/api\.openai\.com\//);
    expect(fetchFake.mock.calls[0][1].headers.Authorization).toBe('Bearer sk-1');
    fetchFake.mockClear();
    expect(await run('claude-api', { accountId: 'k1' })).toMatchObject({ ok: false, reason: 'login' });
    expect(fetchFake).not.toHaveBeenCalled();
  });

  it('knows a limit from a wrong key', async () => {
    await keys.set({ id: 'k1', provider: 'openai', value: 'sk-1' });
    fetchFake.mockResolvedValue(answer(429, { error: { message: 'slow down' } }));
    expect(await run('openai-api', { accountId: 'k1' })).toMatchObject({ reason: 'limit', error: 'slow down' });
    fetchFake.mockResolvedValue(answer(401, {}));
    expect(await run('openai-api', { accountId: 'k1' })).toMatchObject({ reason: 'login' });
  });
});

it('shows MCP commands without their secrets', () => {
  expect(shownCommand({ command: 'npx', args: ['-y', 'server', '--api-key', 'abc123', '--token=def456'] })).toBe('npx -y server --api-key ••• --token=•••');
  expect(shownCommand({ url: 'https://user:pw@host.example/mcp?key=abc' })).toBe('https://host.example/mcp');
});

it('writes HANDOVER.md only into an allowed folder', () => {
  expect(bridge.saveHandoverFile({ content: 'x', folderPath: box.project })).toMatchObject({ ok: true });
  expect(bridge.saveHandoverFile({ content: 'x', folderPath: box.home })).toMatchObject({ ok: false });
  expect(fs.existsSync(path.join(box.home, 'HANDOVER.md'))).toBe(false);
});
