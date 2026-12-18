import { describe, expect, it } from 'vitest';
import { scheduleTasks } from '../src/core/prioritizer';
import { TaskItem } from '../src/core/types';

describe('prioritizer', () => {
  it('orders read tasks before write tasks and verify tasks last', () => {
    const tasks: TaskItem[] = [
      { id: 'v', title: 'Run tests', phase: 'verify', dependsOn: [] },
      { id: 'w', title: 'Edit handler', phase: 'write', dependsOn: ['r'] },
      { id: 'r', title: 'Read handler', phase: 'read', dependsOn: [] },
    ];

    const plan = scheduleTasks(tasks);
    expect(plan.error).toBeUndefined();
    expect(plan.waves).toHaveLength(3);
    expect(plan.waves[0].tasks.map((t) => t.id)).toEqual(['r']);
    expect(plan.waves[1].tasks.map((t) => t.id)).toEqual(['w']);
    expect(plan.waves[2].tasks.map((t) => t.id)).toEqual(['v']);
  });

  it('groups independent tasks in the same phase into a parallel wave', () => {
    const tasks: TaskItem[] = [
      { id: 'r1', title: 'Read file A', phase: 'read', dependsOn: [] },
      { id: 'r2', title: 'Read file B', phase: 'read', dependsOn: [] },
      { id: 'w1', title: 'Write combined module', phase: 'write', dependsOn: ['r1', 'r2'] },
    ];

    const plan = scheduleTasks(tasks);
    expect(plan.error).toBeUndefined();
    expect(plan.waves[0].tasks).toHaveLength(2);
    expect(plan.waves[0].tasks.map((t) => t.id)).toEqual(['r1', 'r2']);
    expect(plan.waves[1].tasks.map((t) => t.id)).toEqual(['w1']);
  });

  it('respects userPriority ordering within a wave', () => {
    const tasks: TaskItem[] = [
      { id: 'b', title: 'Read Beta', phase: 'read', dependsOn: [], userPriority: 3 },
      { id: 'a', title: 'Read Alpha', phase: 'read', dependsOn: [], userPriority: 1 },
      { id: 'c', title: 'Read Gamma', phase: 'read', dependsOn: [], userPriority: 2 },
    ];

    const plan = scheduleTasks(tasks);
    expect(plan.waves[0].tasks.map((t) => t.id)).toEqual(['a', 'c', 'b']);
  });

  it('returns an error on circular dependencies instead of hanging', () => {
    const tasks: TaskItem[] = [
      { id: 'a', title: 'Task A', phase: 'read', dependsOn: ['b'] },
      { id: 'b', title: 'Task B', phase: 'write', dependsOn: ['a'] },
    ];

    const plan = scheduleTasks(tasks);
    expect(plan.waves).toHaveLength(0);
    expect(plan.error).toMatch(/Circular dependency/i);
  });
});
