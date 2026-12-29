import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Coins,
  Layers,
  Play,
  Plug,
  Plus,
  Search,
  Server,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { CompactAgentCard } from '../components/AgentCard';
import { TaskStatusIcon } from '../components/TaskStatusIcon';
import { Period, greeting, lastSevenDays, runsIn, tokensOf } from '../core/usage';

export const DashboardView: React.FC = () => {
  const {
    userName,
    agents,
    toggleAgentEnabled,
    setActiveView,
    tasks,
    openTask,
    runs,
    searchQuery,
    setSearchQuery,
  } = useOrchestrator();

  const [showAllAgents, setShowAllAgents] = useState(false);
  const [usageFilter, setUsageFilter] = useState<Period>('This Week');

  const readyCount = agents.filter((a) => a.status === 'READY' && a.enabled).length;
  const freeCliCount = agents.filter((a) => a.tier === 'FREE' || a.tier === 'LOCAL').length;

  const totalTasks = tasks.filter((t) => !t.demo).length;
  const shownRuns = runsIn(runs, usageFilter);
  const totalRequests = shownRuns.length;
  const failedRequests = shownRuns.filter((r) => !r.ok).length;
  const tokens = tokensOf(shownRuns);
  const paidRequests = shownRuns.filter((r) => r.paid).length;
  const bars = lastSevenDays(runs);

  const filteredAgents = agents.filter(
    (a) =>
      a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.description.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const visibleAgents = showAllAgents ? filteredAgents : filteredAgents.slice(0, 4);

  const maxBar = Math.max(1, ...bars.map((b) => b.requests));

  return (
    <div className="space-y-5">
      {/* Top View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">Dashboard</h1>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Your AIs, what they did and how much of their limits is left.
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search agents, tasks, plugins, MCPs..."
            className="w-full pl-9 pr-14 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] focus:border-[var(--color-primary)] text-[12px]"
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] font-mono text-[10px] text-[var(--color-text-muted)]">
            Ctrl K
          </span>
        </div>
      </div>

      {/* Hero Welcome Card + 2x2 KPI Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 p-5 rounded-xl bg-gradient-to-br from-[var(--color-elevated)] via-[var(--color-card)] to-[var(--color-primary-bg)]/70 border border-[var(--color-border-hairline)] flex flex-col sm:flex-row items-start sm:items-center gap-4 justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[var(--color-primary)] to-[var(--color-accent-blue)] p-0.5 shrink-0 shadow-lg shadow-[var(--color-primary)]/20">
              <div className="w-full h-full rounded-[14px] bg-[var(--color-card)] flex items-center justify-center text-xl font-bold text-[var(--color-text-primary)]">
                {userName.charAt(0).toUpperCase()}
              </div>
            </div>
            <div>
              <h2 className="text-[18px] font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--color-primary-secondary)]" />
                {greeting()}, {userName}!
              </h2>
              <p className="text-[13px] text-[var(--color-text-muted)] mt-0.5 max-w-md">
                {readyCount ? `${readyCount} of your AIs ${readyCount === 1 ? 'is' : 'are'} ready.` : 'No AI is ready yet. Sign in to a tool or add a key in Agents & Accounts.'}
              </p>
              <div className="flex items-center gap-2.5 mt-3.5">
                <button
                  onClick={() => setActiveView('tasks')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  New Task
                </button>
                <button
                  onClick={() => setActiveView('tasks')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium transition-colors cursor-pointer"
                >
                  Preview Route
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Top-Right 2x2 KPI Grid */}
        <div className="xl:col-span-5 grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <div className="font-mono text-[18px] font-semibold">
                {readyCount} / {agents.length}
              </div>
              <div className="text-[11px] text-[var(--color-text-muted)]">Agents Ready</div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[var(--color-ready-bg)] text-[var(--color-ready)] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <div className="font-mono text-[18px] font-semibold">{freeCliCount}</div>
              <div className="text-[11px] text-[var(--color-text-muted)]">Free / CLI</div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[var(--color-accent-blue-bg)] text-[var(--color-accent-blue)] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="font-mono text-[18px] font-semibold">{totalTasks}</div>
              <div className="text-[11px] text-[var(--color-text-muted)]">Tasks Run</div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <div className="font-mono text-[18px] font-semibold">{runsIn(runs, 'Last 30 Days').filter((r) => r.paid).length}</div>
              <div className="text-[11px] text-[var(--color-text-muted)]">Paid requests, 30 days</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main 3-Column Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Managed AI Agents (7) */}
        <div className="lg:col-span-4 p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14px] font-semibold">Managed AI Agents ({agents.length})</h3>
              <button
                onClick={() => setActiveView('accounts')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[11px] font-medium cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Add Agent
              </button>
            </div>
            <div className="space-y-2.5">
              {visibleAgents.map((agent) => (
                <CompactAgentCard key={agent.id} agent={agent} onToggle={toggleAgentEnabled} />
              ))}
            </div>
          </div>

          <button
            onClick={() => setShowAllAgents((prev) => !prev)}
            className="mt-3 w-full py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {showAllAgents ? 'Show Compact (4)' : `View All Agents (${agents.length})`}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center Column: Quick Actions + Usage Overview */}
        <div className="lg:col-span-4 space-y-5">
          {/* Quick Actions Strip */}
          <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)]">
            <h3 className="text-[14px] font-semibold mb-3">Quick Actions</h3>
            <div className="grid grid-cols-5 gap-2">
              {[
                { label: 'Run Task', icon: Play, primary: true, action: () => setActiveView('tasks') },
                { label: 'Manage Plugins', icon: Plug, action: () => setActiveView('plugins') },
                { label: 'Manage MCPs', icon: Server, action: () => setActiveView('mcps') },
                { label: 'View Usage', icon: BarChart3, action: () => setActiveView('history') },
                { label: 'Settings & Policy', icon: Sliders, action: () => setActiveView('settings') },
              ].map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.label}
                    onClick={tile.action}
                    className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer ${
                      tile.primary
                        ? 'bg-[var(--color-primary)] border-[var(--color-primary-secondary)] text-white hover:bg-[var(--color-primary-hover)]'
                        : 'bg-[var(--color-elevated)] border-[var(--color-border-hairline)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-primary)]/50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[10px] leading-tight font-medium">{tile.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Usage Overview Card */}
          <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold">Usage Overview</h3>
              <select
                value={usageFilter}
                onChange={(e) => {
                  setUsageFilter(e.target.value as Period);
                }}
                aria-label="Usage timeframe"
                className="px-2.5 py-1 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[11px]"
              >
                <option>This Week</option>
                <option>Last 30 Days</option>
                <option>Today</option>
              </select>
            </div>

            {/* 3 Mini KPIs */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]">
                <div className="text-[10px] text-[var(--color-text-muted)]">Requests</div>
                <div className="font-mono text-[13px] font-semibold mt-0.5">{totalRequests}</div>
                <div className="font-mono text-[10px] text-[var(--color-text-muted)] mt-1">{failedRequests ? `${failedRequests} not finished` : 'all finished'}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]">
                <div className="text-[10px] text-[var(--color-text-muted)]">Tokens</div>
                <div className="font-mono text-[13px] font-semibold mt-0.5">{tokens.total.toLocaleString()}</div>
                <div className="font-mono text-[10px] text-[var(--color-text-muted)] mt-1">{tokens.unknown ? `${tokens.unknown} not reported` : 'as reported'}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]">
                <div className="text-[10px] text-[var(--color-text-muted)]">Paid requests</div>
                <div className="font-mono text-[13px] font-semibold mt-0.5">{paidRequests}</div>
                <div className="font-mono text-[10px] text-[var(--color-text-muted)] mt-1">billed by provider</div>
              </div>
            </div>

            {/* Bar Chart + Donut Chart */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]">
                <div className="text-[11px] font-medium mb-3">Requests by Day</div>
                <div className="h-28 flex items-end justify-between gap-1.5">
                  {bars.map((bar, idx) => (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-[var(--color-primary)] to-[var(--color-primary-secondary)] transition-all"
                        style={{ height: `${Math.round((bar.requests / maxBar) * 100)}%` }}
                        title={`${bar.requests} requests`}
                      />
                      <span className="font-mono text-[10px] text-[var(--color-text-muted)]">{bar.day}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] flex flex-col justify-between">
                <div className="text-[11px] font-medium">Agent Usage</div>
                {(() => {
                  const colors = [
                    { color: 'var(--color-primary)', textClass: 'text-[var(--color-primary-secondary)]' },
                    { color: 'var(--color-ready)', textClass: 'text-[var(--color-ready)]' },
                    { color: 'var(--color-accent-blue)', textClass: 'text-[var(--color-accent-blue)]' },
                    { color: 'var(--color-cooldown)', textClass: 'text-[var(--color-cooldown)]' },
                  ];
                  const counts = new Map<string, number>();
                  for (const r of shownRuns) counts.set(r.agentId, (counts.get(r.agentId) ?? 0) + 1);
                  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
                  // The fourth colour is for all the others together, so that the ring always closes.
                  const rest = sorted.slice(3).reduce((sum, [, n]) => sum + n, 0);
                  const parts: [string, number][] = sorted.length > 4 ? [...sorted.slice(0, 3), ['others', rest]] : sorted;
                  const shares = parts.map(([id, n], i) => ({ ...colors[i], id, pct: (n / totalRequests) * 100 }));
                  let offset = 0;

                  return (
                    <>
                      <div className="relative w-20 h-20 mx-auto my-1.5">
                        <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                          <circle cx="18" cy="18" r="14" fill="none" stroke="var(--color-input)" strokeWidth="4" />
                          {shares.map((s) => {
                            if (s.pct <= 0) return null;
                            const currentOffset = offset;
                            offset += s.pct;
                            return (
                              <circle
                                key={s.id}
                                cx="18"
                                cy="18"
                                r="14"
                                pathLength={100}
                                fill="none"
                                stroke={s.color}
                                strokeWidth="4"
                                strokeDasharray={`${s.pct} ${100 - s.pct}`}
                                strokeDashoffset={-currentOffset}
                              />
                            );
                          })}
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-semibold">
                          {totalRequests}
                        </div>
                      </div>
                      <div className="space-y-0.5 text-[10px] font-mono">
                        {shares.length === 0 && <div className="text-center text-[var(--color-text-muted)]">No requests yet</div>}
                        {shares.map((s) => (
                          <div key={s.id} className="flex justify-between">
                            <span className={s.textClass}>• {s.id}</span>
                            <span>{Math.round(s.pct)}%</span>
                          </div>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Routing Activity + Recent Tasks */}
        <div className="lg:col-span-4 space-y-5">
          {/* Live Routing Activity Feed */}
          <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14px] font-semibold flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[var(--color-primary-secondary)]" />
                Activity
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-elevated)] text-[var(--color-text-muted)] border border-[var(--color-border-hairline)] font-mono text-[11px]">
                {tasks.length > 0 ? `${tasks.length} logged` : 'Idle'}
              </span>
            </div>

            {tasks.length === 0 ? (
              <div className="text-[12px] text-[var(--color-text-muted)] py-3">
                Nothing has run yet.
              </div>
            ) : (
              <div className="space-y-2 font-mono text-[11px]">
                {tasks.slice(0, 3).map((t) => (
                  <div key={t.id} className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <TaskStatusIcon status={t.status} />
                      <span className="truncate">{t.demo ? `Demo: ${t.title}` : t.title}</span>
                    </span>
                    <span className="text-[var(--color-text-muted)] shrink-0 ml-2">{t.durationSec}s</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Tasks List */}
          <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14px] font-semibold">Recent Tasks</h3>
              <button
                onClick={() => setActiveView('history')}
                className="text-[11px] text-[var(--color-primary-secondary)] hover:underline cursor-pointer"
              >
                See All
              </button>
            </div>

            {tasks.length === 0 ? (
              <div className="text-[12px] text-[var(--color-text-muted)] py-3">
                No tasks run yet. Click <strong>New Task</strong> to assign work to your agents.
              </div>
            ) : (
              <div className="space-y-2.5">
                {tasks.slice(0, 3).map((task) => (
                <button
                  key={task.id}
                  onClick={() => {
                    openTask(task.id);
                    setActiveView('tasks');
                  }}
                  className="w-full text-left p-3 rounded-xl bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-subtle)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium truncate">{task.demo ? `Demo: ${task.title}` : task.title}</span>
                    <TaskStatusIcon status={task.status} />
                  </div>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] text-[10px] font-medium">
                      {task.agentSummary}
                    </span>
                  </div>
                  <div
                    className={`font-mono text-[11px] mt-1.5 ${
                      task.status === 'Failed' ? 'text-[var(--color-limit)]' : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {task.errorReason
                      ? `${task.status} • ${task.errorReason}`
                      : `${task.stepsCount} step${task.stepsCount === 1 ? '' : 's'} • ${task.durationSec}s • ${task.tokens === undefined ? 'tokens not reported' : `${task.tokens.toLocaleString()} tokens`}`}
                  </div>
                </button>
              ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
