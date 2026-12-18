import React, { useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  FolderGit2,
  GitBranch,
  Play,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { AutocompleteComposer } from '../components/AutocompleteComposer';

export const TasksRoutingView: React.FC = () => {
  const {
    activeRoutePlan,
    traceLogs,
    stepOutputs,
    isExecuting,
    previewRouteForPrompt,
    assignAndRunTask,
    showToast,
  } = useOrchestrator();

  const [project, setProject] = useState('Current Workspace');
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState('Smart Auto-Distribute');
  const [target, setTarget] = useState('Auto: Best Free & Quota Available');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast('Copied step output to clipboard');
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">Tasks & Routing</h1>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Compose multi-step tasks with @MCPs and /Plugins, preview scored routing, and inspect live failover traces.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[12px]">
          <FolderGit2 className="w-4 h-4 text-[#A36AFF]" />
          <select
            value={project}
            onChange={(e) => setProject(e.target.value)}
            aria-label="Project Context"
            className="bg-transparent focus:outline-none cursor-pointer"
          >
            <option value="agent-orchestrator-rs (Rust)" className="bg-[#111827]">
              agent-orchestrator-rs (Rust)
            </option>
            <option value="Lightshift (Unreal)" className="bg-[#111827]">
              Lightshift (Unreal)
            </option>
            <option value="website-redesign (React)" className="bg-[#111827]">
              website-redesign (React)
            </option>
          </select>
        </div>
      </div>

      {/* Task Composer Card */}
      <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[14px] font-semibold">Task Composer</span>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              Type <code className="text-[#A36AFF]">@</code> for MCPs/files •{' '}
              <code className="text-[#A36AFF]">/</code> for Plugins
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#231B42] text-[#A36AFF] border border-[#8755F5]/40 text-[11px] font-medium">
            <Sparkles className="w-3.5 h-3.5" />
            Smart Auto-Distribute: Splitting across 3 agents by strength & quota
          </span>
        </div>

        <AutocompleteComposer
          value={prompt}
          onChange={setPrompt}
          onSubmit={() => assignAndRunTask(prompt, mode, target, project)}
          rows={3}
        />

        <div className="flex items-center justify-between text-[11px] font-mono text-[var(--color-text-muted)]">
          <span>Context: ~/Projects/agent-orchestrator-rs</span>
          <span>Ctrl+Enter to run</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border-subtle)]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px]">
              <span className="text-[var(--color-text-muted)]">Mode:</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                aria-label="Execution Mode"
                className="bg-transparent font-medium focus:outline-none cursor-pointer"
              >
                <option value="Smart Auto-Distribute" className="bg-[#111827]">
                  Smart Auto-Distribute
                </option>
                <option value="Single Best Agent" className="bg-[#111827]">
                  Single Best Agent
                </option>
                <option value="Parallel Consensus" className="bg-[#111827]">
                  Parallel Consensus
                </option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px]">
              <span className="text-[var(--color-text-muted)]">Target:</span>
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                aria-label="Target Agent"
                className="bg-transparent font-medium focus:outline-none cursor-pointer"
              >
                <option value="Auto: Best Free & Quota Available" className="bg-[#111827]">
                  Auto: Best Free & Quota Available
                </option>
                <option value="agy-cli (Local)" className="bg-[#111827]">
                  agy-cli (Local)
                </option>
                <option value="claude-cli (acct-2)" className="bg-[#111827]">
                  claude-cli (acct-2)
                </option>
                <option value="chatgpt-cli (Free)" className="bg-[#111827]">
                  chatgpt-cli (Free)
                </option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                previewRouteForPrompt(prompt, target);
                showToast('Route preview recalculated');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview Route
            </button>
            <button
              disabled={isExecuting}
              onClick={() => assignAndRunTask(prompt, mode, target, project)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] disabled:opacity-60 text-white text-[12px] font-medium transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {isExecuting ? 'Orchestrating...' : 'Assign & Run'}
            </button>
          </div>
        </div>
      </div>

      {/* Route Preview & Smart Distribution Table */}
      <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#A36AFF]" />
            Route Preview & Smart Distribution
          </h3>
          <span className="font-mono text-[12px] text-[#16C784]">
            {activeRoutePlan.length} steps planned • Est. $0.00 (Free Tier)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-[var(--color-border-subtle)] text-[var(--color-text-muted)] text-[11px]">
                <th className="py-2 px-3 font-medium">Step</th>
                <th className="py-2 px-3 font-medium">Agent & Account</th>
                <th className="py-2 px-3 font-medium">Skill Match</th>
                <th className="py-2 px-3 font-medium">Quota Left</th>
                <th className="py-2 px-3 font-medium">Score</th>
                <th className="py-2 px-3 font-medium">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {activeRoutePlan.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-4 px-3 text-center text-[var(--color-text-muted)]">
                    Enter a task prompt above and click <strong>Preview Route</strong> or{' '}
                    <strong>Assign & Run</strong> to plan agent distribution.
                  </td>
                </tr>
              ) : (
                activeRoutePlan.map((row) => (
                <tr key={row.stepId} className="hover:bg-[var(--color-elevated)]/50">
                  <td className="py-2.5 px-3 font-medium">{row.label}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px]">
                    {row.agentId} ({row.accountLabel})
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-md bg-[#15253E] text-[#438FEA] border border-[#438FEA]/30 text-[11px] font-mono">
                      {row.skillMatch}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[#16C784]">{row.quotaLeft}</td>
                  <td className="py-2.5 px-3 font-mono text-[#A36AFF] font-semibold">
                    {row.score.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-[var(--color-text-muted)]">{row.reason}</td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Assignment & Failover Trace */}
      <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-semibold flex items-center gap-2">
            <Terminal className="w-4 h-4 text-[#16C784]" />
            Live Assignment & Failover Trace
          </h3>
          <span className="font-mono text-[11px] text-[#16C784]">
            {isExecuting ? 'Streaming live events...' : 'Completed in 4.82s'}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-[#080D19] border border-[var(--color-border-subtle)] font-mono text-[12px] space-y-1.5">
          {traceLogs.length === 0 ? (
            <div className="text-[#77849C]">Waiting for task execution...</div>
          ) : (
            traceLogs.map((log) => {
            const dotColor =
              log.type === 'planner'
                ? 'text-[#A36AFF]'
                : log.type === 'warning'
                ? 'text-[#F4B740]'
                : log.type === 'success'
                ? 'text-[#16C784]'
                : 'text-[#438FEA]';
            return (
              <div key={log.id} className="flex items-start gap-2.5">
                <span className="text-[#77849C] shrink-0">{log.timestamp}</span>
                <span className={`${dotColor} shrink-0`}>●</span>
                <span className={log.type === 'warning' ? 'text-[#F4B740]' : 'text-[#E2E8F0]'}>
                  {log.message}
                </span>
              </div>
            );
          })
          )}
        </div>
      </div>

      {/* Step Output Cards */}
      <div className="space-y-3">
        {stepOutputs.map((step) => (
          <div
            key={step.stepId}
            className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] font-semibold">{step.stepId}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#0F2924] text-[#16C784] border border-[#16C784]/30 font-mono text-[11px]">
                  {step.agentId} • {step.accountLabel}
                </span>
                {step.failoverFrom && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#2B2214] text-[#F4B740] border border-[#F4B740]/30 font-mono text-[11px]">
                    Failover: {step.failoverFrom} → {step.agentId}
                  </span>
                )}
                {step.tags.map((t) => (
                  <span
                    key={t}
                    className="px-2 py-0.5 rounded-md bg-[#231B42] text-[#A36AFF] font-mono text-[11px]"
                  >
                    {t}
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  {step.tokensIn.toLocaleString()} in + {step.tokensOut} out • {step.cost} •{' '}
                  {step.latencyMs.toLocaleString()}ms
                </span>
                <button
                  onClick={() => handleCopy(step.stepId, step.output)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[11px] cursor-pointer"
                >
                  {copiedId === step.stepId ? (
                    <Check className="w-3 h-3 text-[#16C784]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  Copy
                </button>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#080D19] border border-[var(--color-border-subtle)] text-[13px] text-[#E2E8F0]">
              {step.output}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
