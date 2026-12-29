import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Eye,
  GitBranch,
  Play,
  Square,
  Terminal,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { FolderButton } from '../components/FolderButton';
import { AutocompleteComposer } from '../components/AutocompleteComposer';
import { MarkdownResponse } from '../components/MarkdownResponse';
import { MODES } from '../core/taskRunner';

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
    stopTask,
    showToast,
  } = useOrchestrator();

  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<string>(MODES[0]);
  const [target, setTarget] = useState('Auto: Best Ready CLI');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const run = () => assignAndRunTask(prompt, mode, target, activeFolder || 'No folder');

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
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
          Give one AI the work and let another check it, or ask several for their opinion and compare.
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
        </div>

        <AutocompleteComposer
          value={prompt}
          onChange={setPrompt}
          onSubmit={run}
          rows={3}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--color-text-muted)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate">Context: {activeFolder || 'No folder selected'}</span>
            <FolderButton label="Change" className="text-[#A36AFF] bg-transparent hover:underline cursor-pointer shrink-0" />
            {activeFolder && (
              <button
                type="button"
                onClick={() => setActiveFolder('')}
                className="hover:text-[#F05868] cursor-pointer shrink-0"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--color-border-subtle)]">
          <div className="flex flex-wrap items-center gap-2">
            <ComposerDropdown
              label="Mode"
              ariaLabel="Execution Mode"
              value={mode}
              onChange={setMode}
              options={MODES.map((m) => ({ value: m, label: m }))}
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
              disabled={isExecuting || !prompt.trim()}
              onClick={() => {
                previewRouteForPrompt(prompt, target, mode);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] disabled:opacity-50 border border-[var(--color-border-hairline)] text-[12px] font-medium transition-colors cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview Route
            </button>
            {isExecuting ? (
              <button
                onClick={stopTask}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2E151E] hover:bg-[#F05868]/30 text-[#F05868] border border-[#F05868]/40 text-[12px] font-medium transition-colors cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Stop
              </button>
            ) : (
              <button
                disabled={!prompt.trim()}
                onClick={run}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] disabled:opacity-50 text-white text-[12px] font-medium transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Assign & Run
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Route Preview & Smart Distribution Table */}
      <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#A36AFF]" />
            Plan
          </h3>
          <span className="font-mono text-[12px] text-[#16C784]">
            {activeRoutePlan.length === 0
              ? 'No route planned'
              : `${activeRoutePlan.length} ${activeRoutePlan.length === 1 ? 'step' : 'steps'} planned`}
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
                <th className="py-2 px-3 font-medium">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {activeRoutePlan.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 px-3 text-center text-[var(--color-text-muted)]">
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
            Log
          </h3>
          <span className="font-mono text-[11px] text-[#16C784]">
            {isExecuting
              ? 'Running...'
              : traceLogs.length > 0
              ? 'Finished'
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
                : log.type === 'error'
                ? 'text-[#F05868]'
                : log.type === 'success'
                ? 'text-[#16C784]'
                : 'text-[#438FEA]';
            return (
              <div key={log.id} className="flex items-start gap-2.5">
                <span className="text-[#77849C] shrink-0">{log.timestamp}</span>
                <span className={`${dotColor} shrink-0`}>●</span>
                <span className={log.type === 'warning' ? 'text-[#F4B740]' : log.type === 'error' ? 'text-[#F05868]' : 'text-[#E2E8F0]'}>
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
                <span className="text-[12px] font-semibold">{step.label}</span>
                <span className={`px-2.5 py-0.5 rounded-full border font-mono text-[11px] ${step.error || step.exitCode ? 'bg-[#2B2214] text-[#F4B740] border-[#F4B740]/30' : 'bg-[#0F2924] text-[#16C784] border-[#16C784]/30'}`}>
                  {step.agentId} • {step.accountLabel}
                </span>
                {step.status !== 'done' && <span className="font-mono text-[11px] text-[#F4B740]">{step.status === 'running' ? 'running...' : step.status === 'skipped' ? 'not run' : 'did not finish'}</span>}
                {step.failoverFrom && step.failoverFrom.length > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#2B2214] text-[#F4B740] border border-[#F4B740]/30 font-mono text-[11px]">
                    Limit reached: {step.failoverFrom.join(', ')} → {step.agentId}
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
                  {step.agentId === 'command' ? 'run on this computer' : step.tokensIn === undefined && step.tokensOut === undefined
                    ? 'tokens not reported'
                    : `${(step.tokensIn ?? 0).toLocaleString()} in + ${(step.tokensOut ?? 0).toLocaleString()} out`}{' '}
                  {step.cost && `• ${step.cost} `}• {(step.latencyMs / 1000).toFixed(1)} s
                </span>
                <button
                  disabled={!step.output}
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

            {step.output &&
              (step.status === 'running' ? (
                <div className="p-3 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] text-[13px] whitespace-pre-wrap">{step.output}</div>
              ) : (
                <MarkdownResponse content={step.output} userPrompt="" onToast={showToast} />
              ))}
            {step.error && <div className="text-[12px] text-[#F05868] whitespace-pre-wrap">{step.error}</div>}
          </div>
        ))}
      </div>
    </div>
  );
};
