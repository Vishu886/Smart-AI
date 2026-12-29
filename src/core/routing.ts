/** Which AI gets a job. The preview, chat, tasks and the switch at a limit all ask here, so they always agree. */
import type { AIAgent, AgentAccount, RoutingPolicy, RunRecord } from '../types/orchestrator';

export const POLICIES: RoutingPolicy[] = [
  'CLI-First (Highest Quota Left)',
  'Strict Local / CLI Only',
  'Lowest Latency',
  'Round-Robin Quota Balance',
];

const PROVIDER: Record<string, string> = {
  'claude-cli': 'anthropic',
  'claude-api': 'anthropic',
  'chatgpt-cli': 'openai',
  'openai-api': 'openai',
  'gemini-cli': 'google',
  'agy-cli': 'google',
  'ollama-local': 'local',
};
export const providerOf = (agentId: string): string => PROVIDER[agentId] ?? agentId;

export interface Pick {
  agent: AIAgent;
  /** The saved key to use, or undefined for the tool's own sign-in */
  account?: AgentAccount;
  paid: boolean;
  reason: string;
}

export interface RouteInput {
  agents: AIAgent[];
  accounts: AgentAccount[];
  policy: RoutingPolicy;
  runs: RunRecord[];
  /** Use a paid key although a free AI exists that is only waiting for its limit */
  allowPaid: boolean;
  /** Only these AIs can do it, and only through their own tool, because MCP servers do not work with a key */
  needs?: { agents: string[]; what: string };
  now?: number;
}

/** The key account in use for an agent. What the user chose counts, '' being the tool's own sign-in. */
export function accountFor(agent: AIAgent, accounts: AgentAccount[]): AgentAccount | undefined {
  const withKey = accounts.filter((a) => a.providerId === agent.id && a.hasKey);
  if (agent.activeAccountId === '') return undefined;
  return withKey.find((a) => a.id === agent.activeAccountId) ?? withKey[0];
}

/** The known usage windows. A figure from before its reset says nothing about now, so it is left out. */
export function limitsOf(agent: AIAgent, now = Date.now()): { name: string; left: number; resetsAt?: number; resetText?: string }[] {
  return [
    { name: '5h limit', left: agent.fiveHourLeftPct, iso: agent.fiveHourResetIso, resetText: agent.fiveHourResetIn },
    { name: 'Weekly limit', left: agent.weeklyLeftPct, iso: agent.weeklyResetIso, resetText: agent.weeklyResetIn },
  ].flatMap(({ name, left, iso, resetText }) => {
    const at = iso ? Date.parse(iso) : NaN;
    return left === undefined || at <= now ? [] : [{ name, left, resetText, resetsAt: Number.isNaN(at) ? undefined : at }];
  });
}

/** Only what the tool itself reported. An estimate or a missing figure is "unknown". */
export function quotaLeft(agent: AIAgent, now = Date.now()): number | undefined {
  const known = agent.usageIsEstimate ? [] : limitsOf(agent, now).map((w) => w.left);
  return known.length ? Math.min(...known) : undefined;
}

export function quotaText(agent: AIAgent): string {
  const left = quotaLeft(agent);
  if (left !== undefined) return `${left}% left`;
  if (agent.id === 'ollama-local') return 'No limit';
  return agent.fiveHourLeftPct !== undefined ? `About ${agent.fiveHourLeftPct}% (estimate)` : 'Not reported';
}

const canDo = (p: { agent: AIAgent; account?: AgentAccount }, needs: RouteInput['needs']): boolean => !needs || (needs.agents.includes(p.agent.id) && !p.account);

export const isLimited = (agent: AIAgent, now = Date.now()): boolean => (agent.limitedUntil ?? 0) > now;

const isUsable = (agent: AIAgent, now: number): boolean => agent.enabled && agent.status === 'READY' && !isLimited(agent, now);

/** The middle of the last ten finished runs */
export function usualMs(agentId: string, runs: RunRecord[]): number | undefined {
  const times = runs.filter((r) => r.agentId === agentId && r.ok).slice(-10).map((r) => r.ms).sort((a, b) => a - b);
  return times.length ? times[Math.floor(times.length / 2)] : undefined;
}

const lastUsed = (agentId: string, runs: RunRecord[]): number => runs.reduce((at, r) => (r.agentId === agentId ? Math.max(at, r.at) : at), 0);

/** Every AI that may be used now, best first. */
export function rankAgents(input: RouteInput, skipProviders: ReadonlySet<string> = new Set()): Pick[] {
  const { agents, accounts, policy, runs, allowPaid, now = Date.now() } = input;
  const all = agents.map((agent) => {
    const account = accountFor(agent, accounts);
    return { agent, account, paid: agent.tier === 'PAID' || Boolean(account), reason: '' };
  });
  // Something that costs money is only picked by itself when it is all there is, or when the user allowed it.
  const hasFree = all.some((p) => !p.paid && p.agent.enabled && (p.agent.status === 'READY' || p.agent.status === 'COOLDOWN'));
  const paidOk = policy !== 'Strict Local / CLI Only' && (allowPaid || !hasFree);

  const picks = all.filter((p) => isUsable(p.agent, now) && canDo(p, input.needs) && !skipProviders.has(providerOf(p.agent.id)) && (!p.paid || paidOk));
  const group = (p: Pick) => (p.paid ? 2 : p.agent.id === 'ollama-local' ? 1 : 0);

  if (policy === 'Lowest Latency') {
    const ms = (p: Pick) => usualMs(p.agent.id, runs);
    picks.sort((a, b) => Number(a.paid) - Number(b.paid) || (ms(a) ?? Infinity) - (ms(b) ?? Infinity) || group(a) - group(b) || 0);
    for (const p of picks) {
      const t = ms(p);
      p.reason = t === undefined ? 'No finished run yet to measure its speed' : `Usually answers in ${(t / 1000).toFixed(1)} s`;
    }
  } else if (policy === 'Round-Robin Quota Balance') {
    picks.sort((a, b) => Number(a.paid) - Number(b.paid) || lastUsed(a.agent.id, runs) - lastUsed(b.agent.id, runs));
    for (const p of picks) p.reason = lastUsed(p.agent.id, runs) ? 'Used the longest time ago' : 'Not used yet';
  } else {
    // An unknown figure sits in the middle: better than a nearly empty AI, worse than a nearly full one.
    const left = (p: Pick) => quotaLeft(p.agent, now) ?? 50;
    picks.sort((a, b) => group(a) - group(b) || left(b) - left(a));
    for (const p of picks) {
      p.reason = p.paid ? 'Paid key, used after the free ones' : p.agent.id === 'ollama-local' ? 'Runs on this computer' : `Signed-in tool, limit: ${quotaText(p.agent).toLowerCase()}`;
    }
  }
  return picks;
}

export const isAuto = (target: string): boolean => /^auto/i.test(target);

/** The AI for one job, or why there is none. */
export function pickAgent(input: RouteInput, target = 'Auto'): Pick | { problem: string } {
  const { agents, accounts, now = Date.now() } = input;
  if (!isAuto(target)) {
    const agent = agents.find((a) => a.id === target);
    if (!agent) return { problem: `${target} does not exist` };
    if (isLimited(agent, now)) return { problem: `${agent.id} is waiting for its limit. Choose another AI, or Auto.` };
    if (!isUsable(agent, now)) return { problem: `${agent.id} is not ready. Set it up in Agents & Accounts, or choose Auto.` };
    const account = accountFor(agent, accounts);
    if (!canDo({ agent, account }, input.needs)) {
      const { agents: able, what } = input.needs!;
      return { problem: able.includes(agent.id) ? `${agent.id} uses an API key now, and ${what} only works with its own sign-in.` : `${agent.id} cannot use ${what}. ${able.length ? `Choose ${able.join(' or ')}, or change it in MCPs.` : 'No AI can use all of them together. See MCPs.'}` };
    }
    return { agent, account, paid: agent.tier === 'PAID' || Boolean(account), reason: 'You chose it' };
  }
  const best = rankAgents(input)[0];
  if (best) return best;
  if (input.needs && rankAgents({ ...input, needs: undefined }).length) {
    const { agents: able, what } = input.needs;
    return { problem: able.length ? `${what} works with ${able.join(' or ')}, and none of those is ready.` : `No AI can use ${what}. See MCPs.` };
  }
  if (agents.some((a) => a.enabled && a.status === 'READY' && isLimited(a, now))) {
    return { problem: 'Every AI that may be used is waiting for its limit.' };
  }
  return {
    problem:
      input.policy === 'Strict Local / CLI Only' && rankAgents({ ...input, policy: POLICIES[0] }).length
        ? 'Only a paid key is ready, and the policy "Strict Local / CLI Only" does not use those.'
        : 'No AI is ready. Sign in to a tool or add a key in Agents & Accounts.',
  };
}
