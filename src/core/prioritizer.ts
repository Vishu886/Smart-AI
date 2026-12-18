import { ExecutionPlan, ExecutionWave, TaskItem, TaskPhase } from './types';

const PHASE_WEIGHT: Record<TaskPhase, number> = {
  clarify: 0,
  read: 1,
  write: 2,
  verify: 3,
};

function compareTasks(a: TaskItem, b: TaskItem): number {
  const pa = a.userPriority ?? Number.MAX_SAFE_INTEGER;
  const pb = b.userPriority ?? Number.MAX_SAFE_INTEGER;
  if (pa !== pb) return pa - pb;

  const wa = PHASE_WEIGHT[a.phase];
  const wb = PHASE_WEIGHT[b.phase];
  if (wa !== wb) return wa - wb;

  return a.title.localeCompare(b.title);
}

export function scheduleTasks(tasks: TaskItem[]): ExecutionPlan {
  if (tasks.length === 0) return { waves: [] };

  const taskMap = new Map<string, TaskItem>();
  for (const t of tasks) {
    if (taskMap.has(t.id)) {
      return { waves: [], error: `Duplicate task ID detected: "${t.id}".` };
    }
    taskMap.set(t.id, t);
  }

  // 1. Validate dependency IDs & build Kahn's in-degree table
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  for (const t of tasks) {
    inDegree.set(t.id, 0);
    dependents.set(t.id, []);
  }

  for (const t of tasks) {
    for (const depId of t.dependsOn) {
      if (!taskMap.has(depId)) {
        return {
          waves: [],
          error: `Task "${t.title}" depends on missing task ID "${depId}".`,
        };
      }
      if (depId === t.id) {
        return {
          waves: [],
          error: `Circular dependency detected: "${t.title}" depends on itself.`,
        };
      }
      inDegree.set(t.id, (inDegree.get(t.id) ?? 0) + 1);
      dependents.get(depId)!.push(t.id);
    }
  }

  // Kahn's cycle check
  const kahnIn = new Map(inDegree);
  const queue: string[] = [];
  for (const [id, deg] of kahnIn.entries()) {
    if (deg === 0) queue.push(id);
  }
  let visitedCount = 0;
  while (queue.length > 0) {
    const curr = queue.shift()!;
    visitedCount++;
    for (const nxt of dependents.get(curr) ?? []) {
      const nextDeg = (kahnIn.get(nxt) ?? 0) - 1;
      kahnIn.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }
  if (visitedCount !== tasks.length) {
    return {
      waves: [],
      error: 'Circular dependency detected in task graph. Remove the cycle to generate a valid plan.',
    };
  }

  // 2. Phase-aware wave grouping
  const completed = new Set<string>();
  const remaining = new Map(taskMap);
  const waves: ExecutionWave[] = [];
  let waveIndex = 1;

  const hasClarifyGate = tasks.some((t) => t.phase === 'clarify');

  while (remaining.size > 0) {
    const remainingList = Array.from(remaining.values());

    // Find all tasks whose explicit dependsOn are already completed
    const depReady = remainingList.filter((t) =>
      t.dependsOn.every((depId) => completed.has(depId))
    );

    const hasRemainingClarify = remainingList.some((t) => t.phase === 'clarify');
    const hasRemainingRead = remainingList.some((t) => t.phase === 'read');
    const hasRemainingWrite = remainingList.some((t) => t.phase === 'write');

    const hasUnblockedClarify = depReady.some((t) => t.phase === 'clarify');
    const hasUnblockedRead = depReady.some((t) => t.phase === 'read');

    // Wave 1 gate: surface risky/ambiguous tasks without an explicit clarify gate
    const needsClarifyGateWave1 =
      waveIndex === 1 &&
      !hasClarifyGate &&
      depReady.some((t) => t.isRisky || t.isAmbiguous);

    let eligible = depReady.filter((t) => {
      if (needsClarifyGateWave1 && (t.isRisky || t.isAmbiguous)) return true;
      if (hasUnblockedClarify && t.phase !== 'clarify') return false;
      if (t.phase === 'write' && (hasRemainingClarify || hasUnblockedRead || hasRemainingRead)) {
        // Do not schedule write while unblocked read tasks remain
        if (hasUnblockedRead) return false;
      }
      if (t.phase === 'verify' && (hasRemainingClarify || hasRemainingRead || hasRemainingWrite)) {
        return false;
      }
      return true;
    });

    // Fallback: if phase gating filtered everything out (e.g. a read depends on a write), allow depReady
    if (eligible.length === 0) {
      eligible = depReady;
    }

    // Refine: strictly keep write behind unblocked read if any read is in eligible
    if (eligible.some((t) => t.phase === 'read') && eligible.some((t) => t.phase === 'write')) {
      eligible = eligible.filter((t) => t.phase !== 'write');
    }

    eligible.sort(compareTasks);

    const phasesInWave = Array.from(new Set(eligible.map((t) => t.phase)));
    let reason = `Parallel ${phasesInWave.join(' + ')} wave`;
    if (needsClarifyGateWave1) {
      reason = 'Wave 1 risk/ambiguity gate — confirm risky or ambiguous items before execution';
    } else if (phasesInWave.includes('clarify')) {
      reason = 'Clarification gate runs first before reading or editing';
    } else if (phasesInWave.includes('read') && eligible.length > 1) {
      reason = 'Read-before-write: independent context reads grouped in parallel';
    } else if (phasesInWave.includes('write')) {
      reason = 'Write/edit phase runs after required context reads complete';
    } else if (phasesInWave.includes('verify')) {
      reason = 'Verify-last: run tests & checks after all writes finish';
    }

    waves.push({
      waveIndex,
      tasks: eligible,
      reason,
    });

    for (const t of eligible) {
      completed.add(t.id);
      remaining.delete(t.id);
    }
    waveIndex++;
  }

  return { waves };
}
