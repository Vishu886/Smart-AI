import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock,
  Terminal,
  XCircle,
} from 'lucide-react';
import { AIAgent, AgentAccount, AgentStatus, AgentTier } from '../types/orchestrator';

export const TierBadge: React.FC<{ tier: AgentTier; label?: string }> = ({ tier, label }) => {
  const styles: Record<AgentTier, string> = {
    LOCAL: 'bg-[#0F2924] text-[#16C784] border-[#16C784]/30',
    FREE: 'bg-[#15253E] text-[#438FEA] border-[#438FEA]/30',
    PAID: 'bg-[#231B42] text-[#A36AFF] border-[#8755F5]/40',
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${styles[tier]}`}>
      {label || tier}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: AgentStatus; cooldownSeconds?: number; compact?: boolean }> = ({
  status,
  cooldownSeconds = 18,
  compact = false,
}) => {
  switch (status) {
    case 'READY':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#0F2924] text-[#16C784] border border-[#16C784]/30">
          <CheckCircle2 className="w-3 h-3" />
          READY
        </span>
      );
    case 'COOLDOWN':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#2B2214] text-[#F4B740] border border-[#F4B740]/30 font-mono">
          <Clock className="w-3 h-3" />
          COOLDOWN {cooldownSeconds}s
        </span>
      );
    case 'LIMIT':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#2E151E] text-[#F05868] border border-[#F05868]/30">
          <XCircle className="w-3 h-3" />
          {compact ? 'LIMIT' : 'LIMIT REACHED'}
        </span>
      );
    case 'NEEDS_LOGIN':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#2B2214] text-[#F4B740] border border-[#F4B740]/30">
          <AlertTriangle className="w-3 h-3" />
          NEEDS LOGIN
        </span>
      );
    case 'MISSING_CLI':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#2B2214] text-[#F4B740] border border-[#F4B740]/30">
          <Terminal className="w-3 h-3" />
          MISSING CLI
        </span>
      );
    case 'DISABLED':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#19243A] text-[#77849C] border border-[#293751]">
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

export const CompactAgentCard: React.FC<CompactAgentCardProps> = ({ agent, onToggle }) => {
  const rpdPct = Math.min(100, Math.round((agent.rpdUsed / Math.max(1, agent.rpdLimit)) * 100));
  const computedLeftPct =
    agent.status === 'DISABLED'
      ? 0
      : agent.status === 'LIMIT'
      ? 0
      : Math.max(0, 100 - rpdPct);

  const fiveHourLeft = agent.fiveHourLeftPct ?? computedLeftPct;
  const fiveHourReset = agent.fiveHourResetIn ?? (agent.resetIn !== '—' ? agent.resetIn : '5h window');
  const weeklyLeft = agent.weeklyLeftPct ?? computedLeftPct;
  const weeklyReset = agent.weeklyResetIn ?? 'Weekly window';

  const colorForPct = (pct: number) =>
    agent.status === 'DISABLED'
      ? { text: 'text-[#77849C]', bar: 'bg-[#77849C]' }
      : pct <= 15
      ? { text: 'text-[#F05868]', bar: 'bg-[#F05868]' }
      : pct <= 35
      ? { text: 'text-[#F4B740]', bar: 'bg-[#F4B740]' }
      : { text: 'text-[#16C784]', bar: 'bg-[#16C784]' };

  const fiveColor = colorForPct(fiveHourLeft);
  const weekColor = colorForPct(weeklyLeft);

  return (
    <div
      className={`p-3.5 rounded-xl border transition-colors ${
        agent.status === 'DISABLED'
          ? 'bg-[var(--color-elevated)]/60 border-[var(--color-border-subtle)] opacity-75'
          : 'bg-[var(--color-card)] border-[var(--color-border-hairline)] hover:border-[#8755F5]/50'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[14px] font-semibold truncate">{agent.name}</span>
          <TierBadge tier={agent.tier} label={agent.planLabel} />
          <StatusBadge status={agent.status} cooldownSeconds={agent.cooldownSeconds} compact />
        </div>
        {/* Toggle Switch */}
        <button
          type="button"
          role="switch"
          aria-checked={agent.enabled}
          aria-label={`Toggle ${agent.name}`}
          onClick={() => onToggle(agent.id)}
          className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
            agent.enabled ? 'bg-[#16C784]' : 'bg-[#293751]'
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

      {/* Live 5h & Weekly Limits for every agent */}
      <div className="space-y-1.5 font-mono text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[var(--color-text-muted)]">
            5h Limit Left ({fiveHourReset})
          </span>
          <span className={fiveColor.text}>{fiveHourLeft}% left</span>
        </div>
        <div className="h-1.5 rounded-full bg-[var(--color-input)] overflow-hidden">
          <div className={`h-full rounded-full transition-all ${fiveColor.bar}`} style={{ width: `${fiveHourLeft}%` }} />
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[var(--color-text-muted)]">
            Weekly Left ({weeklyReset})
          </span>
          <span className={weekColor.text}>{weeklyLeft}% left</span>
        </div>
        <div className="h-1.5 rounded-full bg-[var(--color-input)] overflow-hidden">
          <div className={`h-full rounded-full transition-all ${weekColor.bar}`} style={{ width: `${weeklyLeft}%` }} />
        </div>
      </div>
    </div>
  );
};

interface FullAgentStateCardProps {
  name: string;
  status: AgentStatus;
  cooldownSeconds?: number;
  accounts?: AgentAccount[];
  selectedAccountId?: string;
  onSelectAccount?: (id: string) => void;
  onSignIn?: () => void;
  missingBinary?: string;
  metaText: string;
  progressPct?: number;
}

export const FullAgentStateCard: React.FC<FullAgentStateCardProps> = ({
  name,
  status,
  cooldownSeconds = 18,
  accounts = [],
  selectedAccountId,
  onSelectAccount,
  onSignIn,
  missingBinary = 'codex',
  metaText,
  progressPct = 0,
}) => {
  const barColor =
    status === 'READY'
      ? 'bg-[#16C784]'
      : status === 'COOLDOWN'
      ? 'bg-[#F4B740]'
      : status === 'LIMIT'
      ? 'bg-[#F05868]'
      : 'bg-[#77849C]';

  return (
    <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[14px] font-semibold">{name}</span>
        <StatusBadge status={status} cooldownSeconds={cooldownSeconds} />
      </div>

      {status === 'READY' && accounts.length > 0 && (
        <div className="relative">
          <select
            value={selectedAccountId ?? accounts[0].id}
            onChange={(e) => onSelectAccount?.(e.target.value)}
            aria-label={`${name} account selector`}
            className="w-full appearance-none pl-3 pr-8 py-1.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] text-white focus:outline-none focus:border-[#8755F5]"
          >
            {accounts.map((acct) => (
              <option key={acct.id} value={acct.id}>
                {acct.label} ({accounts.length} accts)
              </option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      )}

      {status === 'NEEDS_LOGIN' && (
        <button
          onClick={onSignIn}
          className="w-full py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium transition-colors cursor-pointer"
        >
          One-Click Sign In
        </button>
      )}

      {(status === 'READY' || status === 'COOLDOWN' || status === 'LIMIT') && (
        <div className="space-y-1.5">
          <div className="h-1.5 rounded-full bg-[var(--color-input)] overflow-hidden">
            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${progressPct}%` }} />
          </div>
          <div
            className={`font-mono text-[11px] ${
              status === 'LIMIT' ? 'text-[#F05868]' : 'text-[var(--color-text-muted)]'
            }`}
          >
            {metaText}
          </div>
        </div>
      )}

      {status === 'MISSING_CLI' && (
        <div className="font-mono text-[12px] text-[var(--color-text-muted)]">
          Binary <code className="text-[#F4B740]">`{missingBinary}`</code> not found in PATH
        </div>
      )}

      {status === 'DISABLED' && (
        <div className="text-[12px] text-[#77849C]">{metaText}</div>
      )}
    </div>
  );
};
