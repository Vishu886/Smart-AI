import React, { useState } from 'react';
import { CheckCircle2, Clock, Database, ShieldCheck, XCircle } from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';

export const HistoryView: React.FC = () => {
  const { tasks, setActiveView } = useOrchestrator();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">Execution History</h1>
        <p className="text-[12px] text-[var(--color-text-muted)]">
          Persisted multi-agent task runs, failover events, and token telemetry.
        </p>
      </div>

      <div className="space-y-3">
        {tasks.map((task) => (
          <div
            key={task.id}
            onClick={() => setActiveView('tasks')}
            className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] hover:border-[#8755F5]/60 transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                {task.status === 'Failed' ? (
                  <XCircle className="w-4 h-4 text-[#F05868]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[#16C784]" />
                )}
                <span className="text-[14px] font-semibold">{task.title}</span>
                <span className="px-2 py-0.5 rounded-full bg-[#231B42] text-[#A36AFF] text-[11px] font-medium">
                  {task.agentSummary}
                </span>
              </div>
              <p className="text-[12px] text-[var(--color-text-muted)]">{task.prompt}</p>
            </div>

            <div className="flex items-center gap-4 font-mono text-[11px] text-[var(--color-text-muted)] shrink-0">
              <span>{task.stepsCount} steps</span>
              <span>{task.durationSec}s</span>
              <span>{task.tokens.toLocaleString()} tok</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {task.timestamp}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const SettingsView: React.FC = () => {
  const {
    appMode,
    setAppMode,
    routingPolicy,
    setRoutingPolicy,
    autoRotateAccounts,
    setAutoRotateAccounts,
    showToast,
  } = useOrchestrator();

  const [dailyBudgetCap, setDailyBudgetCap] = useState('2.00');
  const [cooldownWindow, setCooldownWindow] = useState('18');

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">Settings & Policy</h1>
        <p className="text-[12px] text-[var(--color-text-muted)]">
          Configure Tauri IPC / SQLite persistence, failover cooldowns, and budget caps.
        </p>
      </div>

      <div className="p-5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-4">
        <h3 className="text-[14px] font-semibold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#A36AFF]" />
          Routing & Quota Guardrails
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
              Default Routing Policy
            </label>
            <select
              value={routingPolicy}
              onChange={(e) => setRoutingPolicy(e.target.value as typeof routingPolicy)}
              aria-label="Default Routing Policy"
              className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px]"
            >
              <option>Free-First + Paid Fallback</option>
              <option>Strict Free / Local Only</option>
              <option>Lowest Latency</option>
              <option>Round-Robin Quota Balance</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
              Paid API Daily Cap (USD)
            </label>
            <input
              type="text"
              value={dailyBudgetCap}
              onChange={(e) => setDailyBudgetCap(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-[var(--color-text-muted)] mb-1">
              429 Cooldown Window (seconds)
            </label>
            <input
              type="text"
              value={cooldownWindow}
              onChange={(e) => setCooldownWindow(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px]"
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]">
            <span className="text-[12px]">Auto-Rotate Accounts on 429</span>
            <input
              type="checkbox"
              checked={autoRotateAccounts}
              onChange={(e) => setAutoRotateAccounts(e.target.checked)}
              aria-label="Auto-Rotate Accounts on 429"
              className="accent-[#8755F5] w-4 h-4 cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="p-5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
        <h3 className="text-[14px] font-semibold flex items-center gap-2">
          <Database className="w-4 h-4 text-[#16C784]" />
          Runtime Backend & Persistence
        </h3>
        <p className="text-[12px] text-[var(--color-text-muted)]">
          Switch between standalone offline demo state and Tauri IPC + SQLite (
          <code className="font-mono text-[#A36AFF]">orchestrator.db</code>).
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setAppMode('LIVE')}
            className={`px-3.5 py-2 rounded-lg text-[12px] font-medium border cursor-pointer ${
              appMode === 'LIVE'
                ? 'bg-[#8755F5] text-white border-[#A36AFF]'
                : 'bg-[var(--color-elevated)] text-[var(--color-text-muted)] border-[var(--color-border-hairline)]'
            }`}
          >
            LIVE (Tauri IPC + SQLite)
          </button>
          <button
            onClick={() => setAppMode('DEMO')}
            className={`px-3.5 py-2 rounded-lg text-[12px] font-medium border cursor-pointer ${
              appMode === 'DEMO'
                ? 'bg-[#8755F5] text-white border-[#A36AFF]'
                : 'bg-[var(--color-elevated)] text-[var(--color-text-muted)] border-[var(--color-border-hairline)]'
            }`}
          >
            DEMO (Offline Sandbox)
          </button>
        </div>

        <div className="pt-2">
          <button
            onClick={() => showToast('Settings saved to orchestrator.db')}
            className="px-4 py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium cursor-pointer"
          >
            Save Policy
          </button>
        </div>
      </div>
    </div>
  );
};
