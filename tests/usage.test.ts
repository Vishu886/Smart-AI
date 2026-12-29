import { describe, expect, it } from 'vitest';
import type { RunRecord } from '../src/types/orchestrator';
import { applyEvent, finishSteps, startLive } from '../src/core/activity';
import { addRun, ago, costText, dayStart, lastSevenDays, runsIn, tokensOf, until } from '../src/core/usage';

const NOW = new Date(2027, 2, 10, 15).getTime();
const HOUR = 3600_000;
const run = (at: number, more: Partial<RunRecord> = {}): RunRecord => ({ at, agentId: 'a', ok: true, paid: false, ms: 1, ...more });

describe('usage figures', () => {
  const runs = [run(NOW - 100 * 24 * HOUR), run(NOW - 20 * 24 * HOUR), run(dayStart(NOW) - 1), run(dayStart(NOW), { tokensIn: 5, tokensOut: 2 }), run(NOW)];
  it('count real runs per period', () => {
    expect([runsIn(runs, 'Today', NOW), runsIn(runs, 'This Week', NOW), runsIn(runs, 'Last 30 Days', NOW)].map((r) => r.length)).toEqual([2, 3, 4]);
    expect(lastSevenDays(runs, NOW).map((d) => d.requests)).toEqual([0, 0, 0, 0, 0, 1, 2]);
    expect(tokensOf(runsIn(runs, 'Today', NOW))).toEqual({ total: 7, unknown: 1 });
    expect(addRun(runs, run(NOW))).toHaveLength(5);
  });
  it('never turn an unknown price into an amount', () => {
    expect(costText({}, true, 'openai-api')).toBe('paid, amount not reported');
    expect(costText({ costUsd: 0.5 }, false, 'claude-cli')).toBe('worth about $0.50 at API prices');
    expect(costText({}, false, 'chatgpt-cli')).toBe('part of your plan');
  });
  it('are short', () => {
    expect([18, 250, 7500, 180000].map((s) => until(NOW + s * 1000, NOW))).toEqual(['18s', '4m 10s', '2h 05m', '2d 2h']);
    expect([0, NOW, NOW - 5 * 60_000, NOW - 3 * HOUR].map((t) => ago(t, NOW))).toEqual(['earlier', 'just now', '5 min ago', '3 h ago']);
  });
});

it('shows a run from its events, and nothing keeps running afterwards', () => {
  let live = startLive('claude-cli', 'm');
  const send = (e: object, at: number) => (live = applyEvent(live, { runId: 'r', ...e } as any, at));
  send({ type: 'thought', text: 'Hm' }, 1000);
  send({ type: 'thought', text: 'Hm hm' }, 1500);
  send({ type: 'tool', label: 'ls', stepId: '1', status: 'running' }, 3000);
  send({ type: 'tool', label: 'ls', stepId: '1', status: 'done', detail: 'a.txt' }, 5000);
  send({ type: 'tool', label: 'pwd', stepId: '2', status: 'running' }, 5000);
  send({ type: 'delta', text: 'Hel' }, 6000);
  send({ type: 'delta', text: 'lo' }, 6000);
  expect(live.streamingText).toBe('Hello');
  expect(live.activitySteps).toMatchObject([
    { kind: 'thought', status: 'done', label: 'Hm hm', durationSec: 2 }, { label: 'ls', status: 'done', detail: 'a.txt', durationSec: 2 }, { label: 'pwd', status: 'running' },
  ]);
  expect(finishSteps(live.activitySteps, false, 7000).map((s) => s.status)).toEqual(['done', 'done', 'error']);
});
