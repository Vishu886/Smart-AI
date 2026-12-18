import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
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
  XCircle,
  Zap,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { CompactAgentCard } from '../components/AgentCard';
import { WEEKLY_USAGE_BARS } from '../data/mockData';

export const DashboardView: React.FC = () => {
  const {
    agents,
    toggleAgentEnabled,
    setActiveView,
    tasks,
    searchQuery,
    setSearchQuery,
    showToast,
  } = useOrchestrator();

  const [showAllAgents, setShowAllAgents] = useState(false);
  const [usageFilter, setUsageFilter] = useState('This Week');

  const readyCount = agents.filter((a) => a.status === 'READY' && a.enabled).length;
  const freeCliCount = agents.filter((a) => a.tier === 'FREE' || a.tier === 'LOCAL').length;

  const filteredAgents = agents.filter(
    (a) =>
      a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.description.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const visibleAgents = showAllAgents ? filteredAgents : filteredAgents.slice(0, 4);

  const maxBar = Math.max(...WEEKLY_USAGE_BARS.map((b) => b.requests));

  return (
    <div className="space-y-5">
      {/* Top View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">Dashboard</h1>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Unified control center for local AI CLIs, quota rotation, and failover telemetry.
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search agents, tasks, plugins, MCPs..."
            className="w-full pl-9 pr-14 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] focus:border-[#8755F5] focus:outline-none text-[12px]"
          />
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] font-mono text-[10px] text-[var(--color-text-muted)]">
            Ctrl K
          </span>
        </div>
      </div>

      {/* Hero Welcome Card + 2x2 KPI Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 p-5 rounded-xl bg-gradient-to-br from-[#19243A] via-[#151F32] to-[#231B42]/70 border border-[var(--color-border-hairline)] flex flex-col sm:flex-row items-start sm:items-center gap-4 justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#8755F5] to-[#438FEA] p-0.5 shrink-0 shadow-lg shadow-[#8755F5]/20">
              <div className="w-full h-full rounded-[14px] bg-[#151F32] flex items-center justify-center text-xl font-bold text-white">
                V
              </div>
            </div>
            <div>
              <h2 className="text-[18px] font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#A36AFF]" />
                Good Evening, Vishal!
              </h2>
              <p className="text-[13px] text-[var(--color-text-muted)] mt-0.5 max-w-md">
                Your AI Agent Fleet is ready. Create, route, and run multi-step tasks across your local CLIs and APIs.
              </p>
              <div className="flex items-center gap-2.5 mt-3.5">
                <button
                  onClick={() => setActiveView('tasks')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium transition-colors cursor-pointer"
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
            <div className="w-9 h-9 rounded-lg bg-[#231B42] text-[#A36AFF] flex items-center justify-center shrink-0">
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
            <div className="w-9 h-9 rounded-lg bg-[#0F2924] text-[#16C784] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <div className="font-mono text-[18px] font-semibold">{freeCliCount}</div>
              <div className="text-[11px] text-[var(--color-text-muted)]">Free / CLI</div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#15253E] text-[#438FEA] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div>
              <div className="font-mono text-[18px] font-semibold">1,248</div>
              <div className="text-[11px] text-[var(--color-text-muted)] flex items-center gap-1">
                Tasks (30d)
                <span className="text-[#16C784] inline-flex items-center font-mono">
                  <ArrowUpRight className="w-3 h-3" />
                  +16%
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#2B2214] text-[#F4B740] flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <div className="font-mono text-[18px] font-semibold">$4.28</div>
              <div className="text-[11px] text-[var(--color-text-muted)] flex items-center gap-1">
                Spend (30d)
                <span className="text-[#16C784] inline-flex items-center font-mono">
                  <ArrowDownRight className="w-3 h-3" />
                  -18%
                </span>
              </div>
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
                        ? 'bg-[#8755F5] border-[#A36AFF] text-white hover:bg-[#A36AFF]'
                        : 'bg-[var(--color-elevated)] border-[var(--color-border-hairline)] text-[var(--color-text-muted)] hover:text-white hover:border-[#8755F5]/50'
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
                  setUsageFilter(e.target.value);
                  showToast(`Usage filter: ${e.target.value}`);
                }}
                aria-label="Usage timeframe"
                className="px-2.5 py-1 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[11px] focus:outline-none"
              >
                <option>This Week</option>
                <option>Last 30 Days</option>
                <option>Today</option>
              </select>
            </div>

            {/* 3 Mini KPIs */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]">
                <div className="text-[10px] text-[var(--color-text-muted)]">Requests (RPD)</div>
                <div className="font-mono text-[13px] font-semibold mt-0.5">3,420 / 10k</div>
                <div className="h-1 rounded-full bg-[var(--color-input)] mt-1.5">
                  <div className="h-full rounded-full bg-[#8755F5] w-[34%]" />
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]">
                <div className="text-[10px] text-[var(--color-text-muted)]">Tokens (30d)</div>
                <div className="font-mono text-[13px] font-semibold mt-0.5">2.18M</div>
                <div className="font-mono text-[10px] text-[#16C784] mt-1">↑ +12%</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]">
                <div className="text-[10px] text-[var(--color-text-muted)]">Spend (30d)</div>
                <div className="font-mono text-[13px] font-semibold mt-0.5">$4.28 / $50</div>
                <div className="h-1 rounded-full bg-[var(--color-input)] mt-1.5">
                  <div className="h-full rounded-full bg-[#438FEA] w-[8.6%]" />
                </div>
              </div>
            </div>

            {/* Bar Chart + Donut Chart */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]">
                <div className="text-[11px] font-medium mb-3">Requests by Day</div>
                <div className="h-28 flex items-end justify-between gap-1.5">
                  {WEEKLY_USAGE_BARS.map((bar, idx) => (
                    <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-[#8755F5] to-[#A36AFF] transition-all"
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
                <div className="relative w-20 h-20 mx-auto my-1.5">
                  <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                    <circle cx="18" cy="18" r="14" fill="none" stroke="#282C45" strokeWidth="4" />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#8755F5"
                      strokeWidth="4"
                      strokeDasharray="34 66"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#16C784"
                      strokeWidth="4"
                      strokeDasharray="22 78"
                      strokeDashoffset="-34"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#438FEA"
                      strokeWidth="4"
                      strokeDasharray="18 82"
                      strokeDashoffset="-56"
                    />
                    <circle
                      cx="18"
                      cy="18"
                      r="14"
                      fill="none"
                      stroke="#F4B740"
                      strokeWidth="4"
                      strokeDasharray="14 86"
                      strokeDashoffset="-74"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-semibold">
                    2.18M
                  </div>
                </div>
                <div className="space-y-0.5 text-[10px] font-mono">
                  <div className="flex justify-between">
                    <span className="text-[#A36AFF]">• agy-cli</span>
                    <span>34%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#16C784]">• claude-cli</span>
                    <span>22%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#438FEA]">• chatgpt-cli</span>
                    <span>18%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#F4B740]">• gemini-cli</span>
                    <span>14%</span>
                  </div>
                </div>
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
                <Activity className="w-4 h-4 text-[#A36AFF]" />
                Live Routing Activity
              </h3>
              <span className="px-2.5 py-0.5 rounded-full bg-[#0F2924] text-[#16C784] border border-[#16C784]/30 font-mono text-[11px]">
                • Running • 3/3 (18.4s)
              </span>
            </div>

            <div className="space-y-2.5 font-mono text-[11px]">
              <div className="flex items-center justify-between text-[#16C784]">
                <span>✓ Planner</span>
                <span>0.6s</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#16C784]">✓ [step-1] → agy-cli</span>
                <span className="text-[var(--color-text-muted)]">4.2s</span>
              </div>
              <div className="p-2 rounded-lg bg-[#2B2214] border border-[#F4B740]/30 text-[#F4B740]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    [step-2] → chatgpt-cli
                  </span>
                  <span>2.1s</span>
                </div>
                <div className="text-[10px] mt-0.5 opacity-90">
                  Rate limited (429) → failover to claude-cli
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#16C784]">✓ [step-2] → claude-cli (failover)</span>
                <span className="text-[var(--color-text-muted)]">5.8s</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#16C784]">✓ [step-3] → agy-cli</span>
                <span className="text-[var(--color-text-muted)]">5.7s</span>
              </div>
            </div>
          </div>

          {/* Recent Tasks List */}
          <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[14px] font-semibold">Recent Tasks</h3>
              <button
                onClick={() => setActiveView('history')}
                className="text-[11px] text-[#A36AFF] hover:underline cursor-pointer"
              >
                See All
              </button>
            </div>

            <div className="space-y-2.5">
              {tasks.slice(0, 3).map((task) => (
                <button
                  key={task.id}
                  onClick={() => setActiveView('tasks')}
                  className="w-full text-left p-3 rounded-xl bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-subtle)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium truncate">{task.title}</span>
                    {task.status === 'Failed' ? (
                      <XCircle className="w-4 h-4 text-[#F05868] shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-[#16C784] shrink-0" />
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-[#231B42] text-[#A36AFF] text-[10px] font-medium">
                      {task.agentSummary}
                    </span>
                  </div>
                  <div
                    className={`font-mono text-[11px] mt-1.5 ${
                      task.status === 'Failed' ? 'text-[#F05868]' : 'text-[var(--color-text-muted)]'
                    }`}
                  >
                    {task.status === 'Failed'
                      ? `Failed • ${task.errorReason}`
                      : `${task.stepsCount} steps • ${task.durationSec}s • ${task.tokens.toLocaleString()} tokens`}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
