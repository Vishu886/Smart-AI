/** Plans a task and runs every step of it, each with the results of the ones before. */
import type { RouteStepPlan, StepOutput, TaskRun } from '../types/orchestrator';
import type { FailoverResult } from './failover';
import type { Turn } from './conversation';
import { Pick, RouteInput, isAuto, pickAgent, providerOf, quotaText, rankAgents } from './routing';
import { classifyPromptTier } from './routingProtocol';

export const MODES = ['Smart Auto-Distribute', 'Single Best Agent', 'Parallel Consensus'] as const;
export type TaskMode = (typeof MODES)[number];

export type Plan = { steps: RouteStepPlan[] } | { problem: string };

export function planTask(input: RouteInput, prompt: string, mode: string, target: string): Plan {
  const tier = classifyPromptTier(prompt);
  const step = (n: number, kind: RouteStepPlan['kind'], label: string, p: Pick, reason = p.reason): RouteStepPlan => ({
    stepId: `step-${n}`,
    kind,
    label: `${n}. ${label}`,
    agentId: p.agent.id,
    accountLabel: p.account?.label ?? (p.agent.id === 'ollama-local' ? 'This computer' : 'Signed-in tool'),
    skillMatch: kind === 'work' ? `${tier.tier} • ${tier.effortLevel}` : 'Reads only',
    quotaLeft: p.paid ? 'Paid by use' : quotaText(p.agent),
    reason,
  });

  if (mode === 'Parallel Consensus') {
    // One per company: two tools with the same models behind them agree with each other too easily.
    const used = new Set<string>();
    const team = rankAgents(input).filter((p) => !used.has(providerOf(p.agent.id)) && used.add(providerOf(p.agent.id))).slice(0, 3);
    if (team.length < 2) return { problem: `Parallel Consensus needs at least two ready AIs from different providers${input.needs ? ` that can use ${input.needs.what}` : ''}.` };
    return {
      steps: [
        ...team.map((p, i) => step(i + 1, 'opinion', 'Own answer', p)),
        step(team.length + 1, 'compare', 'Compare the answers', team[0], 'Reads all answers and says where they differ'),
      ],
    };
  }

  const first = pickAgent(input, target);
  if ('problem' in first) return first;
  // Whoever checks only reads the result, so it does not need the servers.
  const work = step(1, 'work', tier.agentRole, first);
  if (mode === 'Single Best Agent') return { steps: [work] };
  const other = isAuto(target) ? rankAgents({ ...input, needs: undefined }).find((p) => providerOf(p.agent.id) !== providerOf(first.agent.id)) : undefined;
  return {
    steps: [work, step(2, 'check', 'Check the result', other ?? first, other ? 'A different AI looks at it' : isAuto(target) ? 'No second AI is ready, so the same one checks' : 'You chose this AI')],
  };
}

/** Whoever checks or compares only reads the results. */
export const usesServers = (kind: RouteStepPlan['kind']): boolean => kind === 'work' || kind === 'opinion';

const quote = (o: StepOutput) => `--- Answer from ${o.agentId} ---\n${o.output}\n--- end ---`;

export function promptFor(kind: RouteStepPlan['kind'], prompt: string, before: StepOutput[], after = ''): string {
  const results = [...before.map(quote), after].filter(Boolean).join('\n\n');
  if (kind === 'check') {
    return `Another assistant was given this task:\n\n${prompt}\n\n${results}\n\nCheck that result against the task. Read the files if there are any. Do not change anything. Start with one line that says whether it is right, then list what is wrong or missing.`;
  }
  if (kind === 'compare') {
    return `Several assistants answered this independently:\n\n${prompt}\n\n${results}\n\nCompare them. Say where they agree, where they differ and who is right, then give one final answer.`;
  }
  return prompt;
}

export interface TaskDeps {
  /** One step, including a possible switch to another AI. `avoid` are the AIs that answer in parallel; whoever joins is added to it. */
  run: (step: RouteStepPlan, turns: Turn[], mayEdit: boolean, avoid: string[]) => Promise<FailoverResult>;
  /** Commands that run once the work is done. What they printed goes to the AI that checks or compares. */
  after?: () => Promise<string>;
  /** For the steps that do the work. Only they get the MCP servers, so only they are told about them. */
  forWork?: { prompt: string; tags: string[] };
  onStep: (output: StepOutput) => void;
  stopped: () => boolean;
  costText: (result: FailoverResult) => string;
}

export interface TaskResult {
  status: Exclude<TaskRun['status'], 'Running'>;
  errorReason?: string;
  outputs: StepOutput[];
}

export async function runTask(steps: RouteStepPlan[], prompt: string, mayEdit: boolean, tags: string[], deps: TaskDeps): Promise<TaskResult> {
  const outputs = new Map<string, StepOutput>();
  const put = (o: StepOutput) => {
    outputs.set(o.stepId, o);
    deps.onStep(o);
    return o;
  };
  const works = (s: RouteStepPlan) => usesServers(s.kind);
  const blank = (s: RouteStepPlan, status: StepOutput['status']): StepOutput => ({
    stepId: s.stepId, label: s.label, agentId: s.agentId, accountLabel: s.accountLabel, tags: works(s) ? deps.forWork?.tags ?? tags : tags, status, cost: '', latencyMs: 0, output: '',
  });

  let after = '';
  const one = async (s: RouteStepPlan, before: StepOutput[], avoid: string[]): Promise<StepOutput> => {
    put(blank(s, 'running'));
    const began = Date.now();
    // Only the step that does the work may change files. Several AIs writing at once would undo each other.
    const res = await deps.run(s, [{ role: 'user', content: promptFor(s.kind, works(s) ? deps.forWork?.prompt ?? prompt : prompt, before, after) }], mayEdit && s.kind === 'work', avoid);
    return put({
      ...blank(s, res.ok ? 'done' : 'failed'),
      agentId: res.pick.agent.id,
      accountLabel: res.pick.agent.id === s.agentId ? s.accountLabel : res.pick.account?.label ?? 'Signed-in tool',
      failoverFrom: res.from.length ? res.from : undefined,
      tokensIn: res.tokensIn,
      tokensOut: res.tokensOut,
      cost: deps.costText(res),
      latencyMs: Date.now() - began,
      output: res.output ?? '',
      error: res.ok ? undefined : res.error || 'It failed without saying why',
    });
  };

  const end = (status: TaskResult['status'], errorReason?: string): TaskResult => {
    for (const s of steps) if (!outputs.has(s.stepId)) put(blank(s, 'skipped'));
    return { status, errorReason, outputs: steps.map((s) => outputs.get(s.stepId)!) };
  };

  const opinions = steps.filter((s) => s.kind === 'opinion');
  if (opinions.length) {
    const team = opinions.map((s) => s.agentId);
    const answers = await Promise.all(opinions.map((s) => one(s, [], team)));
    if (deps.stopped()) return end('Stopped');
    const good = answers.filter((a) => a.status === 'done');
    if (!good.length) return end('Failed', answers[0].error);
    if (new Set(good.map((a) => providerOf(a.agentId))).size < 2) return end('Partial', 'Only one provider answered, so there was nothing to compare.');
    after = (await deps.after?.()) ?? '';
    if (deps.stopped()) return end('Stopped');
    const compared = await one(steps.find((s) => s.kind === 'compare')!, good, []);
    if (deps.stopped()) return end('Stopped');
    return compared.status === 'done' ? end('Completed') : end('Partial', `The answers were not compared: ${compared.error}`);
  }

  const done: StepOutput[] = [];
  for (const s of steps) {
    const out = await one(s, done, []);
    if (deps.stopped()) return end('Stopped');
    if (out.status === 'failed') return s.kind === 'check' ? end('Partial', `The result was not checked: ${out.error}`) : end('Failed', out.error);
    done.push(out);
    if (s.kind === 'work') after = (await deps.after?.()) ?? '';
    if (deps.stopped()) return end('Stopped');
  }
  return end('Completed');
}
