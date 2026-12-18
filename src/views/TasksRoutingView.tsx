import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  GitBranch,
  Play,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { AutocompleteComposer } from '../components/AutocompleteComposer';

interface DropdownOption {
  value: string;
  label: string;
}

const ComposerDropdown: React.FC<{
  label: string;
  ariaLabel: string;
  value: string;
  options: DropdownOption[];
  onChange: (val: string) => void;
}> = ({ label, ariaLabel, value, options, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const currentLabel = options.find((o) => o.value === value)?.label ?? value;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border text-[12px] transition-colors cursor-pointer ${
          open ? 'border-[#8755F5]' : 'border-[var(--color-border-hairline)]'
        }`}
      >
        <span className="flex items-center gap-1.5">
          <span className="text-[var(--color-text-muted)]">{label}:</span>
          <span className="font-medium text-[var(--color-text-primary)]">{currentLabel}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--color-text-muted)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 bottom-full mb-1.5 min-w-[220px] rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] shadow-2xl py-1.5 z-50"
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-[12px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#8755F5]/20 text-[#A36AFF] font-medium'
                    : 'text-[var(--color-text-primary)] hover:bg-[var(--color-elevated)]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 shrink-0 text-[#A36AFF]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const TasksRoutingView: React.FC = () => {
  const {
    agents,
    activeFolder,
    setActiveFolder,
    activeRoutePlan,
    traceLogs,
    stepOutputs,
    isExecuting,
    previewRouteForPrompt,
    assignAndRunTask,
    showToast,
  } = useOrchestrator();

  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState('Smart Auto-Distribute');
  const [target, setTarget] = useState('Auto: Best Ready CLI');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const dirInputRef = React.useRef<HTMLInputElement>(null);

  const handleChooseFolder = async () => {
    if (window.smartAi?.selectFolder) {
      const picked = await window.smartAi.selectFolder();
      if (picked) {
        setActiveFolder(picked);
        showToast(`Working folder: ${picked}`);
        return;
      }
    }
    if (typeof window.showDirectoryPicker === 'function') {
      try {
        const dirHandle = await window.showDirectoryPicker();
        setActiveFolder(dirHandle.name);
        showToast(`Working folder: ${dirHandle.name}`);
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    dirInputRef.current?.click();
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast('Copied step output to clipboard');
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">Tasks & Routing</h1>
        <p className="text-[12px] text-[var(--color-text-muted)]">
          Compose multi-step tasks with @MCPs and /Plugins, preview scored routing, and inspect live failover traces.
        </p>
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
          onSubmit={() => assignAndRunTask(prompt, mode, target, activeFolder || 'Current Workspace')}
          rows={3}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--color-text-muted)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate">Context: {activeFolder || 'No folder selected'}</span>
            <button
              type="button"
              onClick={handleChooseFolder}
              className="text-[#A36AFF] hover:underline cursor-pointer shrink-0"
            >
              Change
            </button>
            {activeFolder && (
              <button
                type="button"
                onClick={() => setActiveFolder('')}
                className="hover:text-[#F05868] cursor-pointer shrink-0"
              >
                Clear
              </button>
            )}
            <input
              ref={dirInputRef}
              type="file"
              onChange={(e) => {
                const files = e.target.files;
                if (files && files.length > 0) {
                  const top = (files[0].webkitRelativePath || files[0].name).split('/')[0];
                  if (top) setActiveFolder(top);
                }
              }}
              className="hidden"
              {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border-subtle)]">
          <div className="flex flex-wrap items-center gap-2">
            <ComposerDropdown
              label="Mode"
              ariaLabel="Execution Mode"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'Smart Auto-Distribute', label: 'Smart Auto-Distribute' },
                { value: 'Single Best Agent', label: 'Single Best Agent' },
                { value: 'Parallel Consensus', label: 'Parallel Consensus' },
              ]}
            />

            <ComposerDropdown
              label="Target"
              ariaLabel="Target Agent"
              value={target}
              onChange={setTarget}
              options={[
                { value: 'Auto: Best Ready CLI', label: 'Auto: Best Ready CLI' },
                ...agents
                  .filter((a) => a.enabled && a.status === 'READY')
                  .map((a) => ({
                    value: a.id,
                    label: `${a.id} (${a.planLabel || a.tier})`,
                  })),
              ]}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              disabled={!prompt.trim()}
              onClick={() => {
                previewRouteForPrompt(prompt, target);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] disabled:opacity-50 border border-[var(--color-border-hairline)] text-[12px] font-medium transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview Route
            </button>
            <button
              disabled={isExecuting || !prompt.trim()}
              onClick={() => assignAndRunTask(prompt, mode, target, activeFolder || 'Current Workspace')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] disabled:opacity-50 text-white text-[12px] font-medium transition-colors cursor-pointer"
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
            {activeRoutePlan.length === 0
              ? 'No route planned'
              : `${activeRoutePlan.length} ${activeRoutePlan.length === 1 ? 'step' : 'steps'} planned • CLI / Local ($0.00)`}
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
            {isExecuting
              ? 'Streaming live events...'
              : stepOutputs.length > 0
              ? `Completed in ${(stepOutputs[0].latencyMs / 1000).toFixed(2)}s`
              : 'Idle'}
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
