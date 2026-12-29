/** DEMO mode: shows how the app works. Nothing leaves the page and no AI is asked. */
import type { AIAgent } from '../types/orchestrator';
import type { AgentStreamEvent, RunRequest, RunResult } from '../utils/realBridge';
import { INITIAL_AGENTS } from '../data/mockData';

export const demoAgents = (agents: AIAgent[]): AIAgent[] =>
  INITIAL_AGENTS.map((a) => {
    const enabled = agents.find((x) => x.id === a.id)?.enabled ?? true;
    return { ...a, enabled, status: !enabled ? 'DISABLED' : a.tier === 'PAID' ? 'NEEDS_LOGIN' : 'READY' };
  });

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stopped = new Set<string>();
export const stopDemo = (runId: string): void => void stopped.add(runId);

export async function runDemo(request: RunRequest, onEvent: (evt: AgentStreamEvent) => void): Promise<RunResult> {
  const { runId } = request;
  const asked = request.messages[request.messages.length - 1].content.replace(/\s+/g, ' ').slice(0, 80);
  onEvent({ type: 'thought', runId, kind: 'thought', text: 'Demo: pretending to think' });
  let output = '';
  for (const word of `**This is a demo answer.** No AI was asked and nothing was sent.\n\nIn LIVE mode, ${request.agentId} would now answer: "${asked}"`.split(/(?<= )/)) {
    await wait(25);
    if (stopped.delete(runId)) return { ok: false, reason: 'stopped', output, error: 'Stopped' };
    output += word;
    onEvent({ type: 'delta', runId, text: word });
  }
  return { ok: true, output, modelUsed: 'demo' };
}
