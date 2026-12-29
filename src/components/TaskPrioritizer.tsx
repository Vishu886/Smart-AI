import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, GitBranch, Plus, Trash2 } from 'lucide-react';
import { scheduleTasks } from '../core/prioritizer';
import { WORKFLOW_PRESETS } from '../core/presets';
import { TaskItem, TaskPhase } from '../core/types';

interface TaskPrioritizerProps {
  onWaveCountChange?: (count: number) => void;
}

const PHASE_BADGE: Record<TaskPhase, string> = {
  clarify: 'bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] border-[var(--color-cooldown)]/40',
  read: 'bg-[var(--color-accent-blue-bg)] text-[var(--color-accent-blue)] border-[var(--color-accent-blue)]/40',
  write: 'bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border-[var(--color-primary)]/40',
  verify: 'bg-[var(--color-ready-bg)] text-[var(--color-ready)] border-[var(--color-ready)]/40',
};

export const TaskPrioritizer: React.FC<TaskPrioritizerProps> = ({ onWaveCountChange }) => {
  const [tasks, setTasks] = useState<TaskItem[]>(WORKFLOW_PRESETS[0].tasks);
  const [title, setTitle] = useState('');
  const [phase, setPhase] = useState<TaskPhase>('read');
  const [dependsOn, setDependsOn] = useState<string[]>([]);
  const [isRisky, setIsRisky] = useState(false);
  const [isAmbiguous, setIsAmbiguous] = useState(false);
  const [userPriority, setUserPriority] = useState('1');

  const plan = useMemo(() => {
    const res = scheduleTasks(tasks);
    onWaveCountChange?.(res.waves.length);
    return res;
  }, [tasks, onWaveCountChange]);

  const toggleDep = (id: string) => {
    setDependsOn((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]));
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const newTask: TaskItem = {
      id: `task-${Date.now().toString().slice(-4)}`,
      title: title.trim(),
      phase,
      dependsOn,
      isRisky,
      isAmbiguous,
      userPriority: Number(userPriority) || undefined,
    };
    setTasks((prev) => [...prev, newTask]);
    setTitle('');
    setDependsOn([]);
    setIsRisky(false);
    setIsAmbiguous(false);
  };

  const removeTask = (id: string) => {
    setTasks((prev) =>
      prev
        .filter((t) => t.id !== id)
        .map((t) => ({ ...t, dependsOn: t.dependsOn.filter((d) => d !== id) }))
    );
  };

  return (
    <div className="space-y-4">
      {/* Presets + Task Builder */}
      <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[var(--color-primary-secondary)]" />
            Task Builder & Presets
          </h3>
          <div className="flex items-center gap-2 flex-wrap">
            {WORKFLOW_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => setTasks(preset.tasks)}
                className="px-2.5 py-1 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[11px] cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
            <button
              onClick={() => setTasks([])}
              className="px-2.5 py-1 rounded-lg bg-[var(--color-elevated)] hover:text-[var(--color-limit)] border border-[var(--color-border-hairline)] text-[11px] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>

        <form onSubmit={handleAddTask} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title (e.g. Inspect auth middleware)"
              className="md:col-span-2 px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[var(--color-primary)]"
            />
            <select
              value={phase}
              onChange={(e) => setPhase(e.target.value as TaskPhase)}
              aria-label="Task Phase"
              className="px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px]"
            >
              <option value="clarify">Phase: clarify</option>
              <option value="read">Phase: read</option>
              <option value="write">Phase: write</option>
              <option value="verify">Phase: verify</option>
            </select>
            <input
              type="number"
              min={1}
              max={99}
              value={userPriority}
              onChange={(e) => setUserPriority(e.target.value)}
              placeholder="Priority (1=high)"
              aria-label="User Priority"
              className="px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-[12px]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isRisky}
                  onChange={(e) => setIsRisky(e.target.checked)}
                  className="accent-[var(--color-primary)]"
                />
                <span>Risky</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAmbiguous}
                  onChange={(e) => setIsAmbiguous(e.target.checked)}
                  className="accent-[var(--color-primary)]"
                />
                <span>Ambiguous</span>
              </label>

              {tasks.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[var(--color-text-muted)]">Depends on:</span>
                  {tasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleDep(t.id)}
                      className={`px-2 py-0.5 rounded-full text-[11px] border cursor-pointer ${
                        dependsOn.includes(t.id)
                          ? 'bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border-[var(--color-primary)]'
                          : 'bg-[var(--color-elevated)] text-[var(--color-text-muted)] border-[var(--color-border-hairline)]'
                      }`}
                    >
                      {t.title}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Task
            </button>
          </div>
        </form>
      </div>

      {/* Circular Dependency / Error Alert */}
      {plan.error && (
        <div className="p-3.5 rounded-xl bg-[var(--color-limit-bg)] border border-[var(--color-limit)]/50 text-[var(--color-limit)] text-[12px] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{plan.error}</span>
        </div>
      )}

      {/* Execution Plan Waves */}
      <div className="space-y-3">
        {plan.waves.map((wave, idx) => (
          <React.Fragment key={wave.waveIndex}>
            <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] font-mono text-[11px] font-semibold">
                    Wave {wave.waveIndex}
                  </span>
                  {wave.tasks.length > 1 && (
                    <span className="px-2 py-0.5 rounded-full bg-[var(--color-ready-bg)] text-[var(--color-ready)] font-mono text-[10px]">
                      {wave.tasks.length} Parallel
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[var(--color-text-muted)]">{wave.reason}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {wave.tasks.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] flex items-start justify-between gap-2"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-[13px] font-medium truncate">{t.title}</div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${
                            PHASE_BADGE[t.phase]
                          }`}
                        >
                          {t.phase}
                        </span>
                        {t.userPriority !== undefined && (
                          <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                            P{t.userPriority}
                          </span>
                        )}
                        {(t.isRisky || t.isAmbiguous) && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] text-[10px]">
                            {t.isRisky ? 'Risky' : 'Ambiguous'}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => removeTask(t.id)}
                      aria-label={`Remove ${t.title}`}
                      className="text-[var(--color-text-muted)] hover:text-[var(--color-limit)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {idx < plan.waves.length - 1 && (
              <div className="flex justify-center text-[var(--color-text-muted)]">
                <ArrowDown className="w-4 h-4" />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
