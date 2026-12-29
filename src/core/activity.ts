/** Turns the events of one run into what the screen shows. */
import type { ActivityStep } from '../types/orchestrator';
import type { AgentStreamEvent } from '../utils/realBridge';

export interface LiveRun {
  agentId: string;
  modelLabel: string;
  currentAction: string;
  elapsedSec: number;
  streamingText: string;
  activitySteps: ActivityStep[];
}

export const startLive = (agentId: string, modelLabel: string, before: ActivityStep[] = []): LiveRun => ({
  agentId, modelLabel, currentAction: `Asking ${agentId}…`, elapsedSec: 0, streamingText: '', activitySteps: before,
});

const seconds = (from: number, to: number) => Number(((to - from) / 1000).toFixed(1));
const endThoughts = (steps: ActivityStep[], now: number): ActivityStep[] =>
  steps.map((s) => (s.kind === 'thought' && s.status === 'running' ? { ...s, status: 'done', durationSec: seconds(s.startedAtMs, now) } : s));

export function applyEvent(live: LiveRun, evt: AgentStreamEvent, now = Date.now()): LiveRun {
  const next = { ...live, elapsedSec: evt.elapsedSec ?? live.elapsedSec };
  if (evt.type === 'thought' && evt.text) {
    const steps = [...live.activitySteps];
    const last = steps[steps.length - 1];
    if (last?.kind === 'thought' && last.status === 'running') steps[steps.length - 1] = { ...last, label: evt.text, detail: evt.detail || last.detail };
    else steps.push({ id: `act-${now}-${steps.length}`, kind: 'thought', status: 'running', label: evt.text, detail: evt.detail || evt.text, startedAtMs: now });
    return { ...next, activitySteps: steps, currentAction: evt.text };
  }
  if (evt.type === 'tool' && evt.label) {
    const status = evt.status || 'running';
    const steps = endThoughts(live.activitySteps, now);
    const id = `tool-${evt.runId}-${evt.stepId ?? evt.label}`;
    const at = steps.findIndex((s) => s.id === id);
    const ended = status !== 'running';
    if (at >= 0) steps[at] = { ...steps[at], status, detail: evt.detail || steps[at].detail, durationSec: ended ? seconds(steps[at].startedAtMs, now) : undefined };
    else steps.push({ id, kind: evt.kind || 'command', status, label: evt.label, detail: evt.detail, startedAtMs: now });
    return { ...next, activitySteps: steps, currentAction: `${ended ? 'Ran' : 'Running'} ${evt.label}` };
  }
  if (evt.type === 'delta' && evt.text) {
    return { ...next, activitySteps: endThoughts(live.activitySteps, now), streamingText: live.streamingText + evt.text, currentAction: `${live.agentId} is answering…` };
  }
  return next;
}

/** Nothing may look as if it is still running once the run is over. */
export const finishSteps = (steps: ActivityStep[], ok: boolean, now = Date.now()): ActivityStep[] =>
  steps.map((s) => (s.status === 'running' ? { ...s, status: ok ? 'done' : 'error', durationSec: seconds(s.startedAtMs, now) } : s));
