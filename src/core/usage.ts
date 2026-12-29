/** Usage figures, counted from the runs that really happened. */
import type { RunRecord } from '../types/orchestrator';
import type { RunResult } from '../utils/realBridge';

const DAY = 24 * 3600 * 1000;
export const KEEP_DAYS = 90;

export function dayStart(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export const addRun = (runs: RunRecord[], run: RunRecord): RunRecord[] => [...runs.filter((r) => r.at > run.at - KEEP_DAYS * DAY), run].slice(-5000);

export type Period = 'Today' | 'This Week' | 'Last 30 Days';
export function runsIn(runs: RunRecord[], period: Period, now = Date.now()): RunRecord[] {
  const days = { Today: 1, 'This Week': 7, 'Last 30 Days': 30 }[period];
  const from = new Date(dayStart(now));
  from.setDate(from.getDate() - (days - 1));
  return runs.filter((r) => r.at >= from.getTime());
}

/** Requests for each of the last seven days, today last */
export function lastSevenDays(runs: RunRecord[], now = Date.now()): { day: string; requests: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const from = new Date(dayStart(now));
    from.setDate(from.getDate() - (6 - i));
    const to = new Date(from);
    to.setDate(to.getDate() + 1);
    return {
      day: from.toLocaleDateString('en', { weekday: 'narrow' }),
      requests: runs.filter((r) => r.at >= from.getTime() && r.at < to.getTime()).length,
    };
  });
}

/** Tokens, and how many runs did not say how many they used */
export function tokensOf(runs: RunRecord[]): { total: number; unknown: number } {
  let total = 0;
  let unknown = 0;
  for (const r of runs) {
    if (r.tokensIn === undefined && r.tokensOut === undefined) unknown++;
    else total += (r.tokensIn ?? 0) + (r.tokensOut ?? 0);
  }
  return { total, unknown };
}

export const sumTokens = (r: { tokensIn?: number; tokensOut?: number }): number | undefined =>
  r.tokensIn === undefined && r.tokensOut === undefined ? undefined : (r.tokensIn ?? 0) + (r.tokensOut ?? 0);

/** What is known about the price of one run. No provider sends the amount it charged. */
export function costText(result: Pick<RunResult, 'costUsd'>, paid: boolean, agentId: string): string {
  if (agentId === 'ollama-local') return 'no cost, runs here';
  if (paid) return 'paid, amount not reported';
  // Claude Code works out what the run would cost with a key. With a subscription nobody pays that.
  if (typeof result.costUsd === 'number') return `worth about $${result.costUsd.toFixed(result.costUsd < 0.1 ? 4 : 2)} at API prices`;
  return 'part of your plan';
}

export function ago(at: number, now = Date.now()): string {
  if (!at) return 'earlier';
  const min = Math.floor((now - at) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  return new Date(at).toLocaleDateString();
}

/** How long until then, short enough for a badge */
export function until(at: number, now = Date.now()): string {
  const sec = Math.max(0, Math.ceil((at - now) / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${two(sec % 60)}s`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ${two(Math.floor((sec % 3600) / 60))}m`;
  return `${Math.floor(sec / 86400)}d ${Math.floor((sec % 86400) / 3600)}h`;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 5 || h >= 18 ? 'Good evening' : h < 12 ? 'Good morning' : 'Good afternoon';
}
