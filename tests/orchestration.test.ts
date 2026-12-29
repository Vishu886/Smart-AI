/** Whole chats and tasks against stand-in tools: the app's own code, real processes, no real AI. */
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AIAgent, ChatMessage, ChatThread, RouteStepPlan, StepOutput } from '../src/types/orchestrator';
import { INITIAL_AGENTS } from '../src/data/mockData';
import { Turn, historyFor, sessionFor } from '../src/core/conversation';
import { FailoverResult, runWithFailover } from '../src/core/failover';
import { POLICIES, Pick, RouteInput, pickAgent, rankAgents } from '../src/core/routing';
import { planTask, promptFor, runTask, usesServers } from '../src/core/taskRunner';
import { load, sandbox } from './standIn';

const { createBridge } = load('../electron/localBridge.cjs');
const { createFolderStore } = load('../electron/folders.cjs');
const { createKeyStore } = load('../electron/keys.cjs');

let box: ReturnType<typeof sandbox>;
let bridge: any;
beforeEach(() => {
  box = sandbox();
  const folders = createFolderStore({ allowed: [box.project], home: box.home, scratch: path.join(box.root, 'scratch') });
  bridge = createBridge({ home: box.home, env: box.env, platform: 'win32', fetch: () => Promise.reject(new Error('no web')), folders, keys: createKeyStore(), askGeminiTrust: async () => true });
});
afterEach(() => {
  bridge.stopAll();
  box.clean();
});

const agents = (more: Record<string, Partial<AIAgent>> = {}): AIAgent[] =>
  INITIAL_AGENTS.map((a) => ({ ...a, status: ['claude-cli', 'chatgpt-cli'].includes(a.id) ? 'READY' : 'MISSING_CLI', ...more[a.id] }));
const input = (list = agents()): RouteInput => ({ agents: list, accounts: [], runs: [], policy: POLICIES[0], allowPaid: false });
const user = (content: string): ChatMessage => ({ id: content, role: 'user', content, at: 1 });

/** Remembers per session what it was told, as the real tools do, and answers with all it knows. */
const REMEMBERS = `const at = args.indexOf('--resume');
const id = at < 0 ? 's-' + Date.now() + Math.random() : args[at + 1];
const file = require('path').join(process.env.HOME, id + '.memory');
fs.appendFileSync(file, input + '\\n');
fs.appendFileSync(require('path').join(process.env.HOME, 'calls.log'), JSON.stringify({ input, resumed: at >= 0 }) + '\\n');
const known = fs.readFileSync(file, 'utf8');
say({ type: 'system', subtype: 'init', session_id: id });
say({ type: 'result', subtype: 'success', result: /what is my dog called/i.test(input) ? (/Rex/.test(known) ? 'Rex' : 'I do not know') : 'ok' });`;
const LIMIT = `say({ type: 'stream_event', event: { delta: { type: 'text_delta', text: 'The first half.' } } });
say({ type: 'result', subtype: 'success', is_error: true, result: 'You have hit your usage limit' });`;
const CODEX_OK = `say({ type: 'thread.started', thread_id: 'c-1' });
say({ type: 'item.completed', item: { id: 'i', type: 'agent_message', text: 'The whole answer.' } });
say({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } });`;

let n = 0;
const execute = (first: Pick, turns: Turn[], opts: { sessionId?: string; maySwitch?: boolean; avoid?: string[]; mayEdit?: boolean; calls?: string[] } = {}): Promise<FailoverResult> =>
  runWithFailover({
    first,
    turns,
    mayEdit: opts.mayEdit ?? false,
    maySwitch: opts.maySwitch ?? true,
    call: (by, t, isFirst) => {
      opts.calls?.push(by.agent.id);
      return bridge.runAgentPromptStream(
        { runId: `run-${++n}`, agentId: by.agent.id, messages: t, sessionId: isFirst ? opts.sessionId : undefined, folderPath: box.project, mayEdit: opts.mayEdit },
        () => {}
      );
    },
    next: (skip) => rankAgents(input(), skip).find((p) => !opts.avoid?.includes(p.agent.id)),
    onLimit: () => {},
    onSwitch: () => {},
    stopped: () => false,
  });

describe('a chat', () => {
  const five = ['My dog is called Rex.', 'He is brown.', 'I live in a small town.', 'It rains today.', 'What is my dog called?'];

  it.each([['with the memory of the tool', true], ['with the whole chat sent again', false]])('of five messages remembers the first one, %s', async (_name, useSession) => {
    box.tool('claude', REMEMBERS);
    let thread: ChatThread = { id: 't', title: '', project: '', folderPath: box.project, messages: [] };
    for (const text of five) {
      const first = pickAgent(input(), 'claude-cli') as Pick;
      const messages = [...thread.messages, user(text)];
      const sessionId = useSession ? sessionFor(thread, 'claude-cli', '', box.project) : undefined;
      const res = await execute(first, historyFor(messages), { sessionId });
      expect(res).toMatchObject({ ok: true });
      messages.push({ id: `a-${messages.length}`, role: 'assistant', content: res.output!, at: 1 });
      thread = { ...thread, messages, session: { id: res.sessionId!, agentId: 'claude-cli', accountId: '', folderPath: box.project, upTo: messages.length } };
    }
    expect(thread.messages.at(-1)!.content).toBe('Rex');
    const calls = load('fs').readFileSync(path.join(box.home, 'calls.log'), 'utf8').trim().split('\n').map((l: string) => JSON.parse(l));
    expect(calls.map((c: any) => c.resumed)).toEqual(useSession ? [false, true, true, true, true] : Array(5).fill(false));
    // Not told twice: with a session the tool gets only the new message.
    expect(/Rex/.test(calls[4].input)).toBe(!useSession);
  });

  it('goes on with another AI at a limit, which gets the chat, the part that was there and the new question', async () => {
    box.tool('claude', LIMIT);
    const codex = box.tool('codex', CODEX_OK);
    const turns = historyFor([user('My dog is called Rex.'), { id: 'a', role: 'assistant', content: 'Nice name.', at: 1 }, user('Write a poem about him.')]);
    const res = await execute(pickAgent(input(), 'claude-cli') as Pick, turns, { sessionId: 'old-session' });
    expect(res).toMatchObject({ ok: true, output: 'The whole answer.', from: ['claude-cli'], pick: { agent: { id: 'chatgpt-cli' } } });
    const got = codex();
    for (const part of ['My dog is called Rex.', 'Nice name.', 'Write a poem about him.', 'The first half.', 'claude-cli started on this']) expect(got.input).toContain(part);
    expect(got.args).not.toContain('old-session');
  });

  it('does not switch when the user does not want that, or for any other failure', async () => {
    box.tool('claude', LIMIT);
    const codex = box.tool('codex', CODEX_OK);
    const first = pickAgent(input(), 'claude-cli') as Pick;
    expect(await execute(first, [{ role: 'user', content: 'x' }], { maySwitch: false })).toMatchObject({ reason: 'limit', output: 'The first half.', from: [] });
    box.tool('claude', "process.stderr.write('Not logged in'); process.exitCode = 1");
    expect(await execute(first, [{ role: 'user', content: 'x' }])).toMatchObject({ reason: 'login', from: [] });
    expect(codex).toThrow();
  });

  it('keeps an answer that was finished although the limit is reached now', async () => {
    box.tool('claude', "say({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected' } }); say({ type: 'result', subtype: 'success', result: 'All of it' })");
    const codex = box.tool('codex', CODEX_OK);
    expect(await execute(pickAgent(input(), 'claude-cli') as Pick, [{ role: 'user', content: 'x' }])).toMatchObject({ ok: true, output: 'All of it', from: [] });
    expect(codex).toThrow();
  });

  it('asks each provider at most once', async () => {
    const calls: string[] = [];
    const list = agents({ 'claude-api': { status: 'READY' }, 'gemini-cli': { status: 'READY' }, 'agy-cli': { status: 'READY' } });
    const limit = async () => ({ ok: false, reason: 'limit' as const, error: 'limit' });
    await runWithFailover({
      first: pickAgent(input(list), 'claude-cli') as Pick, turns: [{ role: 'user', content: 'x' }], mayEdit: false, maySwitch: true,
      call: (by) => (calls.push(by.agent.id), limit()), next: (skip) => rankAgents({ ...input(list), allowPaid: true }, skip)[0], onLimit: () => {}, onSwitch: () => {}, stopped: () => false,
    });
    expect(calls).toHaveLength(3);
    expect(calls[0]).toBe('claude-cli');
    expect(calls).not.toContain('claude-api');
  });
});

describe('what an AI is told of a chat', () => {
  it('leaves out our own error texts and the demo, and never has one side speak twice', () => {
    expect(historyFor([
      user('one'), { id: 'x', role: 'assistant', content: '⚠️ failed', failed: true, at: 1 }, user('two'),
      { id: 'y', role: 'assistant', content: 'half ⚠️', partial: 'half', failed: true, at: 1 }, { ...user('demo'), demo: true }, user('three'),
    ])).toEqual([
      { role: 'user', content: 'one\n\ntwo' }, { role: 'assistant', content: 'half\n\n[This answer was cut off.]' }, { role: 'user', content: 'three' },
    ]);
  });

  it('shortens a long chat in the middle and says so', () => {
    const long = Array.from({ length: 21 }, (_, i): ChatMessage => ({ id: `${i}`, role: i % 2 ? 'assistant' : 'user', content: `${i}:`.padEnd(100, 'x'), at: 1 }));
    const turns = historyFor(long, 800);
    expect(turns[0].content).toMatch(/^0:x+\n\n\[Part of the conversation is left out/);
    expect(turns.at(-1)!.content).toMatch(/^20:/);
    expect(turns.map((t) => t.role)).toEqual(turns.map((_, i) => (i % 2 ? 'assistant' : 'user')));
    expect(turns.reduce((sum, t) => sum + t.content.length, 0)).toBeLessThan(950);
  });

  it('uses a session only when nothing changed since', () => {
    const thread: ChatThread = { id: 't', title: '', project: '', folderPath: '/p', messages: [user('a'), user('b')], session: { id: 's', agentId: 'claude-cli', accountId: '', folderPath: '/p', upTo: 2 } };
    expect(sessionFor(thread, 'claude-cli', '', '/p')).toBe('s');
    expect(sessionFor(thread, 'chatgpt-cli', '', '/p')).toBeUndefined();
    expect(sessionFor(thread, 'claude-cli', 'key', '/p')).toBeUndefined();
    expect(sessionFor(thread, 'claude-cli', '', '/other')).toBeUndefined();
    expect(sessionFor({ ...thread, messages: [...thread.messages, user('c')] }, 'claude-cli', '', '/p')).toBeUndefined();
  });
});

describe('a task', () => {
  const steps = (mode: string, target = 'Auto', list = agents()): RouteStepPlan[] => {
    const plan = planTask(input(list), 'Fix the bug', mode, target);
    if ('problem' in plan) throw new Error(plan.problem);
    return plan.steps;
  };
  const start = (plan: RouteStepPlan[], shown: StepOutput[] = [], mayEdit = true) =>
    runTask(plan, 'Fix the bug', mayEdit, [], {
      stopped: () => false,
      costText: () => '',
      onStep: (o) => shown.push(o),
      run: (step, turns, may, avoid) => execute(pickAgent(input(), step.agentId) as Pick, turns, { mayEdit: may, avoid }),
    });

  it('is checked by a different AI, which sees the result and may not change files', async () => {
    const claude = box.tool('claude', "say({ type: 'result', subtype: 'success', result: 'I fixed it' })");
    const codex = box.tool('codex', CODEX_OK);
    const plan = steps('Smart Auto-Distribute');
    expect(plan.map((s) => [s.kind, s.agentId])).toEqual([['work', 'claude-cli'], ['check', 'chatgpt-cli']]);
    expect(await start(plan)).toMatchObject({ status: 'Completed', outputs: [{ output: 'I fixed it' }, { output: 'The whole answer.' }] });
    expect(claude().args).toContain('acceptEdits');
    expect(codex().args).toContain('read-only');
    expect(codex().input).toContain('I fixed it');
    expect(codex().input).toContain('Fix the bug');
  });

  it('tells only the steps that get the MCP servers about them', async () => {
    for (const mode of ['Smart Auto-Distribute', 'Parallel Consensus']) {
      const plan = steps(mode);
      const told: [string, boolean][] = [];
      const shown: StepOutput[] = [];
      await runTask(plan, 'Fix the bug', false, ['/lint'], {
        forWork: { prompt: 'Fix the bug with SERVER', tags: ['@notes', '/lint'] },
        stopped: () => false,
        costText: () => '',
        onStep: (o) => shown.push(o),
        run: async (step, turns) => {
          told.push([step.kind, turns[0].content.includes('SERVER')]);
          return { ok: true, output: 'ok', from: [], pick: pickAgent(input(), step.agentId) as Pick };
        },
      });
      expect(told.length).toBe(plan.length);
      for (const [kind, server] of told) expect(server, kind).toBe(usesServers(kind as RouteStepPlan['kind']));
      for (const o of shown) expect(o.tags.includes('@notes'), o.label).toBe(usesServers(plan.find((s) => s.stepId === o.stepId)!.kind));
    }
  });

  it('is not lost when the AI of the second step reaches its limit', async () => {
    box.tool('claude', LIMIT);
    const codex = box.tool('codex', CODEX_OK);
    const plan: RouteStepPlan[] = steps('Smart Auto-Distribute').map((s) => ({ ...s, agentId: s.kind === 'work' ? 'chatgpt-cli' : 'claude-cli' }));
    const res = await start(plan);
    expect(res).toMatchObject({ status: 'Completed', outputs: [{ agentId: 'chatgpt-cli' }, { agentId: 'chatgpt-cli', failoverFrom: ['claude-cli'], status: 'done' }] });
    for (const part of ['Fix the bug', 'The whole answer.', 'The first half.', 'Check that result']) expect(codex().input).toContain(part);
  });

  it('is partly done when only the check failed, and failed when the work did', async () => {
    box.tool('claude', "say({ type: 'result', subtype: 'success', result: 'I fixed it' })");
    box.tool('codex', "say({ type: 'turn.failed', error: { message: 'broken' } })");
    expect(await start(steps('Smart Auto-Distribute'))).toMatchObject({ status: 'Partial', errorReason: expect.stringContaining('broken'), outputs: [{ status: 'done' }, { status: 'failed' }] });
    box.tool('claude', "say({ type: 'result', subtype: 'success', is_error: true, result: 'broken' })");
    expect(await start(steps('Smart Auto-Distribute'))).toMatchObject({ status: 'Failed', outputs: [{ status: 'failed' }, { status: 'skipped' }] });
  });

  it('compares the answers of different providers, reading only', async () => {
    const claude = box.tool('claude', "say({ type: 'result', subtype: 'success', result: /Compare them/.test(input) ? 'They agree' : 'Answer A' })");
    const codex = box.tool('codex', CODEX_OK);
    const plan = steps('Parallel Consensus', 'Auto', agents({ 'claude-api': { status: 'READY' } }));
    expect(plan.map((s) => [s.kind, s.agentId])).toEqual([['opinion', 'claude-cli'], ['opinion', 'chatgpt-cli'], ['compare', 'claude-cli']]);
    expect(await start(plan)).toMatchObject({ status: 'Completed', outputs: [{ output: 'Answer A' }, { output: 'The whole answer.' }, { output: 'They agree' }] });
    expect(claude().args).toContain('dontAsk');
    expect(codex().args).toContain('read-only');
    for (const part of ['Answer A', 'The whole answer.']) expect(claude().input).toContain(part);
  });

  it('compares nothing when a limit left only one provider', async () => {
    const res = await runTask(steps('Parallel Consensus'), 'x', false, [], {
      stopped: () => false, costText: () => '', onStep: () => {},
      // Both ended up with the same company, whatever the tools are called.
      run: async (step) => ({ ok: true, output: 'yes', from: [], pick: pickAgent(input(agents({ 'claude-api': { status: 'READY' } })), step.agentId === 'claude-cli' ? 'claude-cli' : 'claude-api') as Pick }),
    });
    expect(res).toMatchObject({ status: 'Partial', outputs: [{ status: 'done' }, { status: 'done' }, { status: 'skipped' }] });
  });

  it('needs two providers for a comparison', () => {
    expect(planTask(input(agents({ 'chatgpt-cli': { status: 'MISSING_CLI' }, 'claude-api': { status: 'READY' } })), 'x', 'Parallel Consensus', 'Auto')).toHaveProperty('problem');
  });

  it('runs one step only when asked for one', () => {
    expect(steps('Single Best Agent', 'chatgpt-cli').map((s) => s.agentId)).toEqual(['chatgpt-cli']);
    expect(promptFor('work', 'Fix the bug', [])).toBe('Fix the bug');
  });
});
