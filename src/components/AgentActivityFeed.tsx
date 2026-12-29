import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { ActivityStep, ActivityStepKind, ActivityStepStatus } from '../types/orchestrator';

interface AgentActivityFeedProps {
  steps: ActivityStep[];
  isStreaming: boolean;
  defaultCollapsed?: boolean;
}

interface GroupedEntry {
  key: string;
  kind: ActivityStepKind;
  status: ActivityStepStatus;
  items: ActivityStep[];
}

function groupConsecutiveSteps(steps: ActivityStep[]): GroupedEntry[] {
  const groups: GroupedEntry[] = [];
  for (const step of steps) {
    const prev = groups[groups.length - 1];
    const canGroup =
      prev &&
      prev.kind === step.kind &&
      step.kind !== 'thought' &&
      prev.status === 'done' &&
      step.status === 'done';

    if (canGroup) {
      prev.items.push(step);
    } else {
      groups.push({
        key: step.id,
        kind: step.kind,
        status: step.status,
        items: [step],
      });
    }
  }
  return groups;
}

function formatRowHeadline(
  group: GroupedEntry,
  nowMs: number
): { boldLabel: string; summary: string; activeSubline?: string } {
  const count = group.items.length;
  const first = group.items[0];
  const elapsedSec =
    first.durationSec !== undefined
      ? first.durationSec
      : Math.max(1, Math.floor((nowMs - first.startedAtMs) / 1000));

  const joinedLabels = group.items.map((i) => i.label).join(', ');

  if (group.kind === 'thought') {
    if (group.status === 'running') {
      return {
        boldLabel: `Thinking... ${elapsedSec}s`,
        summary: first.label ? `(${first.label})` : '',
      };
    }
    return {
      boldLabel: `Thought for ${elapsedSec.toFixed(1)}s`,
      summary: first.label ? `(${first.label})` : '',
    };
  }

  if (group.kind === 'explore') {
    if (group.status === 'running') {
      return { boldLabel: 'Exploring files...', summary: first.label ? `(${first.label})` : '' };
    }
    return {
      boldLabel: `Explored ${count} ${count === 1 ? 'file' : 'files'}`,
      summary: `(${joinedLabels})`,
    };
  }

  if (group.kind === 'edit') {
    if (group.status === 'running') {
      return { boldLabel: 'Editing files...', summary: first.label ? `(${first.label})` : '' };
    }
    return {
      boldLabel: `Edited ${count} ${count === 1 ? 'file' : 'files'}`,
      summary: `(${joinedLabels})`,
    };
  }

  // command
  if (group.status === 'running') {
    return {
      boldLabel: 'Running',
      summary: `(${first.label})`,
      activeSubline: `Running command... ${elapsedSec}s`,
    };
  }
  if (group.status === 'error') {
    return {
      boldLabel: 'Failed',
      summary: `(${first.label})`,
    };
  }
  if (count > 1) {
    return {
      boldLabel: `Ran ${count} commands`,
      summary: `(${joinedLabels})`,
    };
  }
  return {
    boldLabel: 'Ran',
    summary: `(${first.label})`,
  };
}

export const AgentActivityFeed: React.FC<AgentActivityFeedProps> = ({
  steps,
  isStreaming,
  defaultCollapsed = false,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const scrollRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef(false);

  const hasRunning = steps.some((s) => s.status === 'running');

  // Lightweight 1-second live timer when any step is running
  useEffect(() => {
    if (!isStreaming && !hasRunning) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isStreaming, hasRunning]);

  // Smooth auto-scroll unless the user manually scrolled up
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || collapsed || userScrolledUpRef.current) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [steps, nowMs, collapsed]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
    userScrolledUpRef.current = !nearBottom;
  };

  const groups = useMemo(() => groupConsecutiveSteps(steps), [steps]);

  const toggleGroup = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      if (groups.length === 0) return;
      const allExpanded = groups.every((g) => expandedKeys[g.key]);
      const next: Record<string, boolean> = {};
      for (const g of groups) next[g.key] = !allExpanded;
      setExpandedKeys(next);
    }
  };

  if (steps.length === 0) return null;

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[var(--color-primary)]/60"
    >
      {/* Compact Header (collapsible once final response arrives) */}
      <div className="px-3 py-1.5 border-b border-[var(--color-border-subtle)] flex items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="inline-flex items-center gap-1.5 hover:text-[var(--color-text-primary)] cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span className="font-semibold text-[var(--color-text-primary)]">Execution Log</span>
          <span>({steps.length} {steps.length === 1 ? 'step' : 'steps'})</span>
        </button>
        <span className="text-[10px]">ctrl+o to expand</span>
      </div>

      {!collapsed && (
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="max-h-56 overflow-y-auto px-3 py-2 space-y-1.5"
        >
          {groups.map((group) => {
            const { boldLabel, summary, activeSubline } = formatRowHeadline(group, nowMs);
            const isExpanded = Boolean(expandedKeys[group.key]);
            const hasExpandable = group.items.some((i) => Boolean(i.detail) || group.items.length > 1);

            const dotClass =
              group.kind === 'thought' && group.status !== 'error'
                ? 'bg-[var(--color-disabled)]'
                : group.status === 'running'
                ? 'bg-[var(--color-cooldown)] animate-pulse'
                : group.status === 'error'
                ? 'bg-[var(--color-limit)]'
                : 'bg-[var(--color-ready)]';

            return (
              <div key={group.key} className="space-y-1">
                <button
                  type="button"
                  onClick={() => hasExpandable && toggleGroup(group.key)}
                  className={`w-full flex items-center gap-2 text-left min-w-0 ${
                    hasExpandable ? 'cursor-pointer hover:bg-[var(--color-elevated)]/60 rounded px-1 -mx-1 py-0.5' : ''
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                  <span
                    className={`font-semibold shrink-0 tabular-nums ${
                      group.status === 'error'
                        ? 'text-[var(--color-limit)]'
                        : group.kind === 'thought'
                        ? 'text-[var(--color-text-muted)]'
                        : 'text-[var(--color-text-primary)]'
                    }`}
                  >
                    {boldLabel}
                  </span>
                  {summary && (
                    <span className="text-[var(--color-text-muted)] truncate flex-1 min-w-0">
                      {summary}
                    </span>
                  )}
                </button>

                {activeSubline && (
                  <div className="pl-4 flex items-center gap-2 text-[11px] text-[var(--color-accent-blue)] tabular-nums">
                    <span className="text-[var(--color-disabled)]">└</span>
                    <span>{activeSubline}</span>
                  </div>
                )}

                {isExpanded && (
                  <div className="ml-4 pl-2.5 border-l border-[var(--color-border-hairline)] space-y-1.5 py-1 text-[11px] text-[var(--color-text-muted)]">
                    {group.items.map((item) => (
                      <div key={item.id} className="space-y-1">
                        <div className="text-[var(--color-text-primary)] break-all">{item.label}</div>
                        {item.detail && (
                          <pre className="p-2 rounded bg-[var(--color-canvas)] border border-[var(--color-border-subtle)] text-[11px] overflow-x-auto whitespace-pre-wrap text-[var(--color-text-muted)]">
                            {item.detail}
                          </pre>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
