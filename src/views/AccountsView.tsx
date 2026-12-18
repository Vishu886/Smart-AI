import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
  Server,
  UserPlus,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { TierBadge } from '../components/AgentCard';

export const AccountsView: React.FC = () => {
  const {
    accounts,
    addAccount,
    removeAccount,
    reauthAccount,
    autoRotateAccounts,
    setAutoRotateAccounts,
    showToast,
  } = useOrchestrator();

  const [openAiKey, setOpenAiKey] = useState('sk-proj-••••••••••••••••••••••••••••');
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newProvider, setNewProvider] = useState<'agy-cli' | 'claude-cli' | 'chatgpt-cli' | 'gemini-cli'>('agy-cli');
  const [newEmail, setNewEmail] = useState('');

  const handleQuickAdd = (providerId: 'agy-cli' | 'claude-cli' | 'chatgpt-cli' | 'gemini-cli') => {
    setNewProvider(providerId);
    setNewEmail('');
    setShowAddModal(true);
  };

  const handleSubmitNewAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    const providerNames: Record<string, string> = {
      'agy-cli': 'Antigravity',
      'claude-cli': 'Claude Code',
      'chatgpt-cli': 'ChatGPT / Codex',
      'gemini-cli': 'Gemini CLI',
    };
    addAccount({
      label: newEmail.trim(),
      emailOrHandle: newEmail.trim(),
      providerId: newProvider,
      providerName: providerNames[newProvider],
      tier: 'FREE',
      authStatus: 'Authenticated',
      remainingPct: 100,
      resetIn: '6h 00m',
    });
    setShowAddModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">Accounts & One-Click Login</h1>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Manage multi-account OAuth sessions, API keys, and automatic quota rotation.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setAutoRotateAccounts(!autoRotateAccounts)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
          >
            <span>Auto-Rotate Accounts on Limit</span>
            <span
              className={`w-4 h-4 rounded flex items-center justify-center ${
                autoRotateAccounts ? 'bg-[#8755F5] text-white' : 'bg-[var(--color-input)]'
              }`}
            >
              {autoRotateAccounts && <CheckCircle2 className="w-3 h-3" />}
            </span>
          </button>

          <button
            onClick={() => handleQuickAdd('agy-cli')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Connect Provider
          </button>
        </div>
      </div>

      {/* Add Account Inline Form Modal */}
      {showAddModal && (
        <form
          onSubmit={handleSubmitNewAccount}
          className="p-4 rounded-xl bg-[var(--color-card)] border border-[#8755F5] space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold">Connect OAuth Account</h3>
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="text-[12px] text-[var(--color-text-muted)] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={newProvider}
              onChange={(e) => setNewProvider(e.target.value as typeof newProvider)}
              aria-label="Provider"
              className="px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px]"
            >
              <option value="agy-cli">Antigravity (agy)</option>
              <option value="claude-cli">Claude Code (claude)</option>
              <option value="chatgpt-cli">ChatGPT / Codex (codex)</option>
              <option value="gemini-cli">Gemini CLI</option>
            </select>
            <input
              type="text"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Account email or label (e.g. dev2@studio.io)"
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[#8755F5] focus:outline-none"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium cursor-pointer"
            >
              Authorize & Save Account
            </button>
          </div>
        </form>
      )}

      {/* Provider Cards Grid (3x2) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* Antigravity */}
        <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[14px] font-semibold">Antigravity (agy)</h3>
              <p className="text-[12px] text-[var(--color-text-muted)] mt-0.5">
                Browser OAuth • {accounts.filter((a) => a.providerId === 'agy-cli').length} accounts connected
              </p>
            </div>
            <TierBadge tier="FREE" />
          </div>
          <button
            onClick={() => handleQuickAdd('agy-cli')}
            className="w-full py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Another Account
          </button>
        </div>

        {/* Claude Code */}
        <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[14px] font-semibold">Claude Code (claude)</h3>
              <p className="text-[12px] text-[var(--color-text-muted)] mt-0.5">
                Browser OAuth • {accounts.filter((a) => a.providerId === 'claude-cli').length} accounts connected
              </p>
            </div>
            <TierBadge tier="FREE" />
          </div>
          <button
            onClick={() => handleQuickAdd('claude-cli')}
            className="w-full py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Another Account
          </button>
        </div>

        {/* ChatGPT / Codex */}
        <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[14px] font-semibold">ChatGPT / Codex (codex)</h3>
              <p className="text-[12px] text-[#F4B740] mt-0.5">Session expired • Sign in required</p>
            </div>
            <TierBadge tier="FREE" />
          </div>
          <button
            onClick={() => {
              const expired = accounts.find((a) => a.providerId === 'chatgpt-cli');
              if (expired) reauthAccount(expired.id);
            }}
            className="w-full py-2 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] text-white text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            One-Click Browser OAuth
          </button>
        </div>

        {/* Gemini CLI */}
        <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[14px] font-semibold">Gemini CLI</h3>
              <p className="text-[12px] text-[var(--color-text-muted)] mt-0.5">
                Google OAuth • {accounts.filter((a) => a.providerId === 'gemini-cli').length} account active
              </p>
            </div>
            <TierBadge tier="FREE" />
          </div>
          <button
            onClick={() => handleQuickAdd('gemini-cli')}
            className="w-full py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Another Account
          </button>
        </div>

        {/* OpenAI API */}
        <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[14px] font-semibold">OpenAI API</h3>
              <p className="text-[12px] text-[var(--color-text-muted)] mt-0.5">API Key • $2.00/day cap</p>
            </div>
            <TierBadge tier="PAID" />
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <KeyRound className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={openAiKey}
                onChange={(e) => setOpenAiKey(e.target.value)}
                aria-label="OpenAI API Key"
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:outline-none focus:border-[#8755F5]"
              />
            </div>
            <button
              onClick={() => showToast('OpenAI API key verified ($1.86/day remaining)')}
              className="px-3 py-1.5 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium cursor-pointer"
            >
              Verify
            </button>
          </div>
        </div>

        {/* Ollama Local */}
        <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[14px] font-semibold">Ollama Local</h3>
              <p className="font-mono text-[11px] text-[var(--color-text-muted)] mt-0.5">{ollamaUrl}</p>
            </div>
            <TierBadge tier="LOCAL" />
          </div>
          <button
            onClick={() => showToast(`Connected to Ollama at ${ollamaUrl} (3 models ready)`)}
            className="w-full py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Test Local Endpoint
          </button>
        </div>
      </div>

      {/* Connected Accounts & Remaining Usage Table */}
      <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-semibold">Connected Accounts & Remaining Usage</h3>
          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
            {accounts.length} active • {autoRotateAccounts ? 'Auto-rotate enabled' : 'Manual rotation'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-[var(--color-border-subtle)] text-[var(--color-text-muted)] text-[11px]">
                <th className="py-2 px-3 font-medium">Account Label / Email</th>
                <th className="py-2 px-3 font-medium">Provider</th>
                <th className="py-2 px-3 font-medium">Tier</th>
                <th className="py-2 px-3 font-medium">Auth Status</th>
                <th className="py-2 px-3 font-medium">Usage Remaining</th>
                <th className="py-2 px-3 font-medium">Order</th>
                <th className="py-2 px-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {accounts.map((acct) => {
                const statusColor =
                  acct.authStatus === 'Authenticated'
                    ? 'text-[#16C784]'
                    : acct.authStatus === 'Cooldown'
                    ? 'text-[#F4B740]'
                    : 'text-[#F05868]';
                const barColor =
                  acct.remainingPct > 50
                    ? 'bg-[#16C784]'
                    : acct.remainingPct > 15
                    ? 'bg-[#F4B740]'
                    : 'bg-[#F05868]';

                return (
                  <tr key={acct.id} className="hover:bg-[var(--color-elevated)]/40">
                    <td className="py-2.5 px-3 font-mono text-[12px]">{acct.label}</td>
                    <td className="py-2.5 px-3 text-[var(--color-text-muted)] font-mono text-[11px]">
                      {acct.providerId}
                    </td>
                    <td className="py-2.5 px-3">
                      <TierBadge tier={acct.tier} />
                    </td>
                    <td className={`py-2.5 px-3 font-medium ${statusColor}`}>
                      {acct.authStatus === 'Cooldown'
                        ? `Cooldown ${acct.cooldownSeconds ?? 18}s`
                        : acct.authStatus}
                    </td>
                    <td className="py-2.5 px-3">
                      {acct.authStatus === 'Expired' ? (
                        <span className="text-[var(--color-text-muted)] font-mono">—</span>
                      ) : (
                        <div className="flex items-center gap-2.5 min-w-[160px]">
                          <div className="flex-1 h-1.5 rounded-full bg-[var(--color-input)] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${acct.remainingPct}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                            {acct.remainingPct}% ({acct.resetIn})
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">#{acct.order}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-3 text-[11px]">
                        {acct.authStatus === 'Authenticated' ? (
                          <button
                            onClick={() => showToast(`Verified ${acct.label} (${acct.remainingPct}% left)`)}
                            className="text-[#A36AFF] hover:underline cursor-pointer"
                          >
                            Test
                          </button>
                        ) : (
                          <button
                            onClick={() => reauthAccount(acct.id)}
                            className="text-[#A36AFF] hover:underline cursor-pointer"
                          >
                            {acct.authStatus === 'Expired' ? 'Sign In' : 'Re-auth'}
                          </button>
                        )}
                        <button
                          onClick={() => removeAccount(acct.id)}
                          className="text-[var(--color-text-muted)] hover:text-[#F05868] cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
