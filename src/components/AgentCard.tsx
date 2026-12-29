import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock,
  Terminal,
} from 'lucide-react';
import { AIAgent, AgentAccount, AgentStatus, AgentTier } from '../types/orchestrator';
import { binaryName } from '../core/agentStatus';
import { accountFor, limitsOf } from '../core/routing';
import { until } from '../core/usage';

export const TierBadge: React.FC<{ tier: AgentTier; label?: string }> = ({ tier, label }) => {
  const styles: Record<AgentTier, string> = {
    LOCAL: 'bg-[var(--color-ready-bg)] text-[var(--color-ready)] border-[var(--color-ready)]/30',
    FREE: 'bg-[var(--color-accent-blue-bg)] text-[var(--color-accent-blue)] border-[var(--color-accent-blue)]/30',
    PAID: 'bg-[var(--color-primary-bg)] text-[var(--color-primary-secondary)] border-[var(--color-primary)]/40',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${styles[tier]}`}>
      {label || tier}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: AgentStatus; limitedUntil?: number }> = ({ status, limitedUntil }) => {
  switch (status) {
    case 'READY':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-ready-bg)] text-[var(--color-ready)] border border-[var(--color-ready)]/30">
          <CheckCircle2 className="w-3 h-3" />
          READY
        </span>
      );
    case 'COOLDOWN':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] border border-[var(--color-cooldown)]/30 font-mono">
          <Clock className="w-3 h-3" />
          LIMIT{limitedUntil ? ` • ${until(limitedUntil)}` : ''}
        </span>
      );
    case 'NEEDS_LOGIN':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] border border-[var(--color-cooldown)]/30">
          <AlertTriangle className="w-3 h-3" />
          NEEDS LOGIN
        </span>
      );
    case 'MISSING_CLI':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] border border-[var(--color-cooldown)]/30">
          <Terminal className="w-3 h-3" />
          MISSING CLI
        </span>
      );
    case 'DISABLED':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-elevated)] text-[var(--color-disabled)] border border-[var(--color-border-hairline)]">
          <Ban className="w-3 h-3" />
          DISABLED
        </span>
      );
  }
};

interface CompactAgentCardProps {
  agent: AIAgent;
  onToggle: (id: string) => void;
}

const Meter: React.FC<{ label: string; left: number; reset: string; estimate?: boolean }> = ({ label, left, reset, estimate }) => {
  const [text, bar] = left <= 15 ? ['text-[var(--color-limit)]', 'bg-[var(--color-limit)]'] : left <= 35 ? ['text-[var(--color-cooldown)]', 'bg-[var(--color-cooldown)]'] : ['text-[var(--color-ready)]', 'bg-[var(--color-ready)]'];
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[var(--color-text-muted)] tabular-nums truncate">
          {label}
          {reset && ` (${reset})`}
        </span>
        <span className={`shrink-0 ${text}`}>{estimate ? `~${left}% left, estimate` : `${left}% left`}</span>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--color-input)] overflow-hidden">
        <div className={`h-full rounded-full transition-all ${bar} ${estimate ? 'opacity-50' : ''}`} style={{ width: `${left}%` }} />
      </div>
    </div>
  );
};

/** What is known about an AI's limits. Nothing is shown as a figure unless the tool said it or it is marked as an estimate. */
export const AgentUsage: React.FC<{ agent: AIAgent }> = ({ agent }) => {
  const limits = limitsOf(agent);
  return (
    <div className="space-y-1.5 font-mono text-[11px]">
      {limits.map((w) => (
        <Meter key={w.name} label={w.name} left={w.left} reset={w.resetsAt ? `resets in ${until(w.resetsAt)}` : (w.resetText ?? '')} estimate={agent.usageIsEstimate} />
      ))}
      {limits.length === 0 && (
        <span className="text-[var(--color-text-muted)]">
          {agent.id === 'ollama-local' ? 'No limit, runs on this computer' : agent.tier === 'PAID' ? 'Billed by the provider, see your account there' : 'Remaining usage: not reported'}
        </span>
      )}
    </div>
  );
};

export const CompactAgentCard: React.FC<CompactAgentCardProps> = ({ agent, onToggle }) => {
  return (
    <div
      className={`p-3.5 rounded-xl border transition-colors ${
        agent.status === 'DISABLED'
          ? 'bg-[var(--color-elevated)]/60 border-[var(--color-border-subtle)]'
          : 'bg-[var(--color-card)] border-[var(--color-border-hairline)] hover:border-[var(--color-primary)]/50'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[14px] font-semibold truncate">{agent.name}</span>
          <TierBadge tier={agent.tier} label={agent.planLabel} />
          <StatusBadge status={agent.status} limitedUntil={agent.limitedUntil} />
        </div>
        {/* Toggle Switch */}
        <button
          type="button"
          role="switch"
          aria-checked={agent.enabled}
          aria-label={`Toggle ${agent.name}`}
          onClick={() => onToggle(agent.id)}
          className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
            agent.enabled ? 'bg-[var(--color-ready)]' : 'bg-[var(--color-border-hairline)]'
          }`}
        >
          <span
            className={`block w-4 h-4 rounded-full bg-white transition-transform ${
              agent.enabled ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      <p className="text-[12px] text-[var(--color-text-muted)] mb-2.5 truncate">{agent.description}</p>

      {agent.status !== 'DISABLED' && <AgentUsage agent={agent} />}
    </div>
  );
};

interface FullAgentStateCardProps {
  agent: AIAgent;
  /** The saved keys that can be used in place of the tool's own sign-in */
  accounts: AgentAccount[];
  onSelectAccount: (id: string) => void;
  onSignIn: () => void;
}

export const FullAgentStateCard: React.FC<FullAgentStateCardProps> = ({ agent, accounts, onSelectAccount, onSignIn }) => (
  <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[14px] font-semibold">{agent.name}</span>
      <StatusBadge status={agent.status} limitedUntil={agent.limitedUntil} />
    </div>

    <AccountSelect agent={agent} accounts={accounts} onSelect={onSelectAccount} />

    {agent.status === 'NEEDS_LOGIN' && (
      <button
        onClick={onSignIn}
        className="w-full py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium transition-colors cursor-pointer"
      >
        {agent.tier === 'PAID' ? 'Add a key' : 'Sign in'}
      </button>
    )}
    {(agent.status === 'READY' || agent.status === 'COOLDOWN') && <AgentUsage agent={agent} />}
    {agent.status === 'MISSING_CLI' && (
      <div className="font-mono text-[12px] text-[var(--color-text-muted)]">
        Binary <code className="text-[var(--color-cooldown)]">`{binaryName(agent.id)}`</code> not found in PATH
      </div>
    )}
    {agent.status === 'DISABLED' && (
      <div className="text-[12px] text-[var(--color-disabled)]">{agent.enabled ? 'Ollama is not running' : 'Turned off'}</div>
    )}
  </div>
);

/** Which account an AI works with. Hidden while there is nothing to choose. */
export const AccountSelect: React.FC<{ agent: AIAgent; accounts: AgentAccount[]; onSelect: (id: string) => void }> = ({ agent, accounts, onSelect }) => {
  const keys = accounts.filter((a) => a.providerId === agent.id && a.hasKey);
  const ownSignIn = agent.tier !== 'PAID';
  if (!keys.length || (!ownSignIn && keys.length === 1)) return null;
  return (
    <div className="relative">
      <select
        value={accountFor(agent, accounts)?.id ?? ''}
        onChange={(e) => onSelect(e.target.value)}
        aria-label={`Account for ${agent.id}`}
        className="w-full appearance-none pl-3 pr-8 py-1.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] text-[var(--color-text-primary)] focus:border-[var(--color-primary)]"
      >
        {ownSignIn && <option value="">Sign-in of the tool</option>}
        {keys.map((a) => (
          <option key={a.id} value={a.id}>
            {a.label} (key, paid)
          </option>
        ))}
      </select>
      <ChevronDown className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
    </div>
  );
};
