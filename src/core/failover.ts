/** Runs one request and moves it to another AI when a limit is reached. Used by chat and tasks. */
import type { RunResult } from '../utils/realBridge';
import { Turn, carryOn } from './conversation';
import { Pick, providerOf } from './routing';

export interface FailoverInput {
  first: Pick;
  turns: Turn[];
  mayEdit: boolean;
  /** The user's setting */
  maySwitch: boolean;
  /** Starts exactly one run. `isFirst` is false after a switch: the new AI knows nothing of an earlier session. */
  call: (pick: Pick, turns: Turn[], isFirst: boolean) => Promise<RunResult>;
  /** The best AI that is left, asked again each time because others may have reached their limit meanwhile */
  next: (skipProviders: ReadonlySet<string>) => Pick | undefined;
  onLimit: (pick: Pick, result: RunResult) => void;
  onSwitch: (from: Pick, to: Pick) => void;
  stopped: () => boolean;
}

export interface FailoverResult extends RunResult {
  pick: Pick;
  /** AIs that reached their limit on the way */
  from: string[];
}

export async function runWithFailover(input: FailoverInput): Promise<FailoverResult> {
  // The whole provider is left out afterwards, so the app never hops between accounts of the same company.
  const skip = new Set<string>();
  const from: string[] = [];
  let { first: pick, turns } = input;
  for (;;) {
    const result = await input.call(pick, turns, from.length === 0);
    if (result.reason !== 'limit') return { ...result, pick, from };
    input.onLimit(pick, result);
    skip.add(providerOf(pick.agent.id));
    const to = input.maySwitch && !input.stopped() ? input.next(skip) : undefined;
    if (!to) return { ...result, pick, from };
    turns = carryOn(turns, pick.agent.id, result.output, input.mayEdit);
    from.push(pick.agent.id);
    input.onSwitch(pick, to);
    pick = to;
  }
}
