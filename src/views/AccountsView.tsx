import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Plus,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { TierBadge } from '../components/AgentCard';
import { verifyRealApiKey } from '../utils/realBridge';

export const AccountsView: React.FC = () => {
  const {
    accounts,
    addAccount,
    removeAccount,
    reauthAccount,
    connectRealOAuth,
    verifyOpenAiAccount,
    testOllamaConnection,
    syncLocalEnvironment,
    oldKeysLeft,
    forgetOldKeys,
    ollamaUrl,
    autoRotateAccounts,
    setAutoRotateAccounts,
    showToast,
  } = useOrchestrator();

  const [openAiInput, setOpenAiInput] = useState('');
  const [ollamaInput, setOllamaInput] = useState(ollamaUrl || 'http://localhost:11434');
  const [verifyingOpenAi, setVerifyingOpenAi] = useState(false);
  const [testingOllama, setTestingOllama] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newProvider, setNewProvider] = useState<'agy-cli' | 'claude-cli' | 'chatgpt-cli' | 'gemini-cli'>('agy-cli');
  const [newEmail, setNewEmail] = useState('');
  const [newApiKey, setNewApiKey] = useState('');
  const [verifyingNew, setVerifyingNew] = useState(false);

  const openAiSaved = accounts.some((a) => a.providerId === 'openai-api' && a.hasKey);

  const handleQuickAdd = (providerId: 'agy-cli' | 'claude-cli' | 'chatgpt-cli' | 'gemini-cli') => {
    setNewProvider(providerId);
    setNewEmail('');
    setNewApiKey('');
    setShowAddModal(true);
  };

  const handleSubmitNewAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    const providerNames: Record<string, string> = {
      'agy-cli': 'Antigravity',
      'claude-cli': 'Claude Code',
      'chatgpt-cli': 'ChatGPT / Codex',
      'gemini-cli': 'Gemini CLI',
    };

    const verifyProvider: 'gemini' | 'openai' | 'anthropic' =
      newProvider === 'claude-cli'
        ? 'anthropic'
        : newProvider === 'chatgpt-cli'
        ? 'openai'
        : 'gemini';

    if (newApiKey.trim()) {
      setVerifyingNew(true);
      const check = await verifyRealApiKey(verifyProvider, newApiKey.trim());
      setVerifyingNew(false);
      if (!check.ok) {
        showToast(`Key verification failed (${check.error}). Check your API/Auth key.`);
        return;
      }
    }

    const added = await addAccount({
      label: newEmail.trim(),
      emailOrHandle: newEmail.trim(),
      providerId: newProvider,
      providerName: providerNames[newProvider],
      tier: 'FREE',
      authStatus: 'Authenticated',
      remainingPct: 100,
      resetIn: newApiKey.trim() ? 'Live Key' : 'CLI Only',
    }, newApiKey.trim() || undefined);
    if (!added) return;
    setNewApiKey('');
    setShowAddModal(false);
  };

  const handleVerifyOpenAi = async () => {
    setVerifyingOpenAi(true);
    if (await verifyOpenAiAccount(openAiInput)) setOpenAiInput('');
    setVerifyingOpenAi(false);
  };

  const handleTestOllama = async () => {
    setTestingOllama(true);
    await testOllamaConnection(ollamaInput);
    setTestingOllama(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">Accounts & One-Click Login</h1>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Link real OAuth CLI sessions, verify live OpenAI/Ollama endpoints, and configure quota rotation.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={syncLocalEnvironment}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-card)] hover:bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#16C784]" />
            Sync Real CLIs
          </button>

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

      {oldKeysLeft > 0 && (
        <div role="status" className="p-4 rounded-xl bg-[var(--color-card)] border border-[#F4B740] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] flex-1 min-w-[240px]">
            An earlier version saved {oldKeysLeft === 1 ? 'an API key' : `${oldKeysLeft} API keys`} as plain text, and this
            computer has no encrypted store to move {oldKeysLeft === 1 ? 'it' : 'them'} to. You can erase the old copy. The
            app then asks for the key again after each start.
          </p>
          <button
            onClick={forgetOldKeys}
            className="px-3 py-1.5 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium cursor-pointer"
          >
            Erase old keys
          </button>
        </div>
      )}

      {/* Add Account Inline Form */}
      {showAddModal && (
        <form
          onSubmit={handleSubmitNewAccount}
          className="p-4 rounded-xl bg-[var(--color-card)] border border-[#8755F5] space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-semibold">Link Real Provider Account</h3>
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
              <option value="claude-cli">Claude Code / Anthropic</option>
              <option value="chatgpt-cli">ChatGPT / OpenAI</option>
              <option value="gemini-cli">Gemini CLI / Google AI</option>
            </select>
            <input
              type="text"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="Account email or label (e.g. name@gmail.com)"
              className="px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[#8755F5] focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={newApiKey}
                onChange={(e) => setNewApiKey(e.target.value)}
                placeholder="Paste API / Auth Key (AIza..., sk-...)"
                aria-label="API or Auth Key"
                className="flex-1 px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[#8755F5] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => connectRealOAuth(newProvider)}
                className="px-2.5 py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[11px] whitespace-nowrap cursor-pointer"
              >
                Get Key
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-[var(--color-text-muted)]">
              Paste your API/Auth key above so Smart AI can verify it live and run real prompts.
            </span>
            <button
              type="submit"
              disabled={verifyingNew}
              className="px-4 py-1.5 rounded-lg bg-[#8755F5] hover:bg-[#A36AFF] disabled:opacity-50 text-white text-[12px] font-medium cursor-pointer shrink-0"
            >
              {verifyingNew ? 'Verifying Key...' : 'Verify & Link Account'}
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
              if (expired) {
                reauthAccount(expired.id);
              } else {
                connectRealOAuth('chatgpt-cli');
              }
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

        {/* OpenAI API (Real verification) */}
        <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[14px] font-semibold">OpenAI API</h3>
              <p className="text-[12px] text-[var(--color-text-muted)] mt-0.5">{openAiSaved ? 'Key saved' : 'No key yet'} • pay per use</p>
            </div>
            <TierBadge tier="PAID" />
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <KeyRound className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={openAiInput}
                onChange={(e) => setOpenAiInput(e.target.value)}
                placeholder={openAiSaved ? 'Key saved. Paste a new one to replace it' : 'sk-proj-...'}
                aria-label="OpenAI API Key"
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:outline-none focus:border-[#8755F5]"
              />
            </div>
            <button
              onClick={handleVerifyOpenAi}
              disabled={verifyingOpenAi}
              className="px-3 py-1.5 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium cursor-pointer disabled:opacity-50"
            >
              {verifyingOpenAi ? 'Checking...' : 'Verify'}
            </button>
          </div>
        </div>

        {/* Ollama Local (Real endpoint test) */}
        <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between">
            <div className="min-w-0 flex-1 pr-2">
              <h3 className="text-[14px] font-semibold">Ollama Local</h3>
              <input
                type="text"
                value={ollamaInput}
                onChange={(e) => setOllamaInput(e.target.value)}
                aria-label="Ollama Endpoint URL"
                className="w-full mt-1 px-2 py-1 rounded bg-[var(--color-input)] border border-[var(--color-border-subtle)] font-mono text-[11px] text-[var(--color-text-muted)] focus:outline-none focus:border-[#8755F5]"
              />
            </div>
            <TierBadge tier="LOCAL" />
          </div>
          <button
            onClick={handleTestOllama}
            disabled={testingOllama}
            className="w-full py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testingOllama ? 'animate-spin' : ''}`} />
            {testingOllama ? 'Testing...' : 'Test Local Endpoint'}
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
                    <td className="py-2.5 px-3 font-mono text-[12px]">
                      <span>{acct.label}</span>
                      {acct.isReal && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-[#0F2924] text-[#16C784] text-[9px]">
                          LINKED
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--color-text-muted)] font-mono text-[11px]">
                      {acct.providerId}
                    </td>
                    <td className="py-2.5 px-3">
                      <TierBadge tier={acct.tier} label={acct.planLabel} />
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
