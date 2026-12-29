import { describe, expect, it } from 'vitest';
import type { AIAgent, AgentAccount, RoutingPolicy, RunRecord } from '../src/types/orchestrator';
import { INITIAL_AGENTS } from '../src/data/mockData';
import { statusOf } from '../src/core/agentStatus';
import { POLICIES, RouteInput, accountFor, pickAgent, quotaLeft, quotaText, rankAgents } from '../src/core/routing';
import { detectQuotaAlerts } from '../src/core/routingProtocol';

const NOW = 1_800_000_000_000;
const [QUOTA, STRICT, FAST, TURNS] = POLICIES;
const fleet = (changes: Record<string, Partial<AIAgent>> = {}): AIAgent[] => INITIAL_AGENTS.map((a) => ({ ...a, status: 'READY', ...changes[a.id] }));
const key = (providerId: string, id = `k-${providerId}`): AgentAccount => ({ id, label: id, emailOrHandle: '', providerId, providerName: '', tier: 'PAID', authStatus: 'Authenticated', hasKey: true });
const paid = [key('openai-api'), key('claude-api')];
const input = (policy: RoutingPolicy, more: Partial<RouteInput> = {}): RouteInput => ({ agents: fleet(), accounts: paid, runs: [], policy, allowPaid: false, now: NOW, ...more });
const ids = (i: RouteInput, skip?: Set<string>) => rankAgents(i, skip).map((p) => p.agent.id);
const ran = (agentId: string, at: number, ms = 1000): RunRecord => ({ agentId, at, ms, ok: true, paid: false });

describe('the four policies', () => {
  const agents = fleet({
    'agy-cli': { fiveHourLeftPct: 20 },
    'claude-cli': { fiveHourLeftPct: 90, weeklyLeftPct: 80 },
    'chatgpt-cli': {},
    'gemini-cli': { fiveHourLeftPct: 99, usageIsEstimate: true },
  });
  const runs = [ran('claude-cli', 5, 9000), ran('chatgpt-cli', 3, 2000), ran('agy-cli', 4, 4000), ran('gemini-cli', 2, 3000), ran('ollama-local', 1, 1000)];

  it('most quota left first, then the local AI; an estimate counts as unknown', () => {
    expect(ids(input(QUOTA, { agents, runs }))).toEqual(['claude-cli', 'chatgpt-cli', 'gemini-cli', 'agy-cli', 'ollama-local']);
  });
  it('fastest first', () => {
    expect(ids(input(FAST, { agents, runs }))).toEqual(['ollama-local', 'chatgpt-cli', 'gemini-cli', 'agy-cli', 'claude-cli']);
  });
  it('the one that was not used for the longest time first', () => {
    expect(ids(input(TURNS, { agents, runs }))).toEqual(['ollama-local', 'gemini-cli', 'chatgpt-cli', 'agy-cli', 'claude-cli']);
  });
  it('paid keys come last when they are allowed, and never with the strict policy', () => {
    for (const policy of [QUOTA, FAST, TURNS]) expect(ids(input(policy, { agents, runs, allowPaid: true })).slice(-2).sort()).toEqual(['claude-api', 'openai-api']);
    expect(ids(input(STRICT, { agents, runs, allowPaid: true }))).not.toContain('openai-api');
  });
});

describe('money', () => {
  const only = (id: string, more = {}) => fleet(Object.fromEntries(INITIAL_AGENTS.filter((a) => a.id !== id && a.tier !== 'PAID').map((a) => [a.id, { status: 'MISSING_CLI' as const }]).concat([[id, more as any]])));
  it('uses a paid key by itself only when nothing free is set up', () => {
    expect(ids(input(QUOTA, { agents: only('none') }))).toEqual(['openai-api', 'claude-api']);
    // Waiting for a limit is no reason to start spending.
    const waiting = only('claude-cli', { status: 'COOLDOWN', limitedUntil: NOW + 1000 });
    expect(ids(input(QUOTA, { agents: waiting }))).toEqual([]);
    expect(ids(input(QUOTA, { agents: waiting, allowPaid: true }), new Set(['anthropic']))).toEqual(['openai-api']);
  });
  it('knows that a tool with a chosen key costs money, and that the sign-in does not', () => {
    const accounts = [key('gemini-cli', 'g1'), key('gemini-cli', 'g2')];
    const agent = (activeAccountId?: string) => ({ ...INITIAL_AGENTS[3], activeAccountId });
    expect(accountFor(agent('g2'), accounts)?.id).toBe('g2');
    expect(accountFor(agent(), accounts)?.id).toBe('g1');
    expect(accountFor(agent(''), accounts)).toBeUndefined();
    expect(ids(input(QUOTA, { agents: fleet({ 'gemini-cli': { activeAccountId: 'g2' } }), accounts }))).not.toContain('gemini-cli');
  });
});

describe('choosing one', () => {
  it('takes what the user chose, or says why not', () => {
    expect(pickAgent(input(QUOTA), 'openai-api')).toMatchObject({ agent: { id: 'openai-api' }, paid: true });
    const agents = fleet({ 'claude-cli': { limitedUntil: NOW + 1 }, 'agy-cli': { enabled: false, status: 'DISABLED' } });
    expect(pickAgent(input(QUOTA, { agents }), 'claude-cli')).toMatchObject({ problem: expect.stringContaining('limit') });
    expect(pickAgent(input(QUOTA, { agents }), 'agy-cli')).toMatchObject({ problem: expect.stringContaining('not ready') });
  });
  it('explains an empty list', () => {
    const none = INITIAL_AGENTS.map((a) => ({ ...a, status: a.tier === 'PAID' ? ('READY' as const) : ('MISSING_CLI' as const) }));
    expect(pickAgent(input(STRICT, { agents: none }))).toMatchObject({ problem: expect.stringContaining('paid key') });
    expect(pickAgent(input(QUOTA, { agents: none.map((a) => ({ ...a, status: 'MISSING_CLI' as const })) }))).toMatchObject({ problem: expect.stringContaining('No AI is ready') });
  });
});

it('works out the state of an AI from what was found', () => {
  const claude = INITIAL_AGENTS[1];
  const found = { ollama: false, signedOut: new Set<string>(), binaries: { 'claude-cli': '/bin/claude' } };
  const st = (agent: AIAgent, f: object = {}, accounts: AgentAccount[] = []) => statusOf(agent, accounts, { ...found, ...f }, NOW);
  expect(st(claude)).toBe('READY');
  expect(st(claude, { binaries: { 'claude-cli': null } })).toBe('MISSING_CLI');
  expect(st(claude, { signedOut: new Set(['claude-cli']) })).toBe('NEEDS_LOGIN');
  expect(st({ ...claude, limitedUntil: NOW + 1 })).toBe('COOLDOWN');
  expect(st({ ...claude, limitedUntil: NOW })).toBe('READY');
  expect(st({ ...claude, enabled: false })).toBe('DISABLED');
  expect(st(INITIAL_AGENTS[4])).toBe('NEEDS_LOGIN');
  expect(st(INITIAL_AGENTS[4], {}, paid)).toBe('READY');
});

it('never shows or warns with an invented figure', () => {
  const [agy, claude] = fleet({ 'agy-cli': { fiveHourLeftPct: 5 }, 'claude-cli': { fiveHourLeftPct: 5, usageIsEstimate: true } });
  expect(detectQuotaAlerts([agy, claude]).map((a) => a.agentId)).toEqual(['agy-cli']);
  const at = (ms: number) => detectQuotaAlerts([{ ...agy, fiveHourResetIso: new Date(NOW + ms).toISOString() }], NOW).map((a) => a.windowLabel);
  expect([at(90_000), at(-1)]).toEqual([['5h limit, resets in 1m 30s'], []]);
  // After the reset the old figure is worth nothing.
  const old = { ...agy, fiveHourResetIso: new Date(NOW - 1).toISOString() };
  expect([quotaLeft(agy, NOW), quotaLeft(old, NOW)]).toEqual([5, undefined]);
  expect([quotaText(agy), quotaText(claude), quotaText(fleet()[2])]).toEqual(['5% left', 'About 5% (estimate)', 'Not reported']);
});
