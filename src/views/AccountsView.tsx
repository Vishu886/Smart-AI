import React, { useState } from 'react';
import { ExternalLink, KeyRound, Plus, RefreshCw } from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { KEY_PROVIDERS } from '../context/useAccounts';
import { AccountSelect, StatusBadge, TierBadge } from '../components/AgentCard';
import { ModelPicker } from '../components/ModelPicker';
import { binaryName } from '../core/agentStatus';
import type { AIAgent } from '../types/orchestrator';

const BUTTON =
  'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium cursor-pointer disabled:opacity-50';
const PRIMARY = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-[12px] font-medium cursor-pointer disabled:opacity-50';
const FIELD = 'px-3 py-2 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[var(--color-primary)]';

const canUseKey = (id: string) => KEY_PROVIDERS.some((p) => p.agentId === id);

const KeyForm: React.FC<{ agentId: string; onClose: () => void }> = ({ agentId: initial, onClose }) => {
  const { addKey } = useOrchestrator();
  const [agentId, setAgentId] = useState(initial);
  const [label, setLabel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [checking, setChecking] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim() || checking) return;
    setChecking(true);
    const ok = await addKey(agentId, label, apiKey.trim());
    setChecking(false);
    if (ok) onClose();
  };

  return (
    <form onSubmit={submit} className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-primary)] space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-[14px] font-semibold">Add an API key</h3>
        <button type="button" onClick={onClose} className="text-[12px] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer">
          Cancel
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select value={agentId} onChange={(e) => setAgentId(e.target.value)} aria-label="Provider" className={FIELD}>
          {KEY_PROVIDERS.map((p) => (
            <option key={p.agentId} value={p.agentId}>
              {p.name}
            </option>
          ))}
        </select>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Name for this key (optional)" aria-label="Name for this key" className={FIELD} />
        <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste the key" aria-label="API key" autoComplete="off" className={`${FIELD} font-mono`} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] text-[var(--color-text-muted)]">
          The key is checked with the provider, then stored encrypted. Requests made with it are billed by the provider.
        </span>
        <button type="submit" disabled={checking || !apiKey.trim()} className={`${PRIMARY} shrink-0`}>
          {checking ? 'Checking...' : 'Check & save'}
        </button>
      </div>
    </form>
  );
};

const OllamaAddress: React.FC = () => {
  const { settings, testOllama } = useOrchestrator();
  const [url, setUrl] = useState(settings.ollamaUrl);
  const [testing, setTesting] = useState(false);
  const test = async () => {
    setTesting(true);
    await testOllama(url.trim());
    setTesting(false);
  };
  return (
    <div className="flex items-center gap-2">
      <input value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Ollama address" className={`${FIELD} font-mono flex-1 min-w-0`} />
      <button onClick={test} disabled={testing} className={BUTTON}>
        <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
        Test
      </button>
    </div>
  );
};

export const AccountsView: React.FC = () => {
  const { agents, accounts, removeAccount, testAccount, signIn, setAgentActiveAccount, setAgentModel, syncLocalEnvironment, oldKeysLeft, forgetOldKeys } = useOrchestrator();
  const [keyFor, setKeyFor] = useState<string | null>(null);

  const stateText = (ag: AIAgent) =>
    ag.id === 'ollama-local'
      ? 'Free, runs on this computer'
      : ag.status === 'MISSING_CLI'
      ? `The program "${binaryName(ag.id)}" was not found on this computer`
      : ag.status === 'NEEDS_LOGIN'
      ? ag.tier === 'PAID'
        ? 'No key yet • pay per use'
        : 'Sign in to the tool first'
      : ag.tier === 'PAID'
      ? 'Key saved • pay per use'
      : ag.provider;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">Agents & Accounts</h1>
          <p className="text-[12px] text-[var(--color-text-muted)]">Choose the account and the model each AI works with.</p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <button onClick={syncLocalEnvironment} className={BUTTON}>
            <RefreshCw className="w-3.5 h-3.5 text-[var(--color-ready)]" />
            Sync Real CLIs
          </button>
          <button onClick={() => setKeyFor(KEY_PROVIDERS[0].agentId)} className={PRIMARY}>
            <Plus className="w-3.5 h-3.5" />
            Add API key
          </button>
        </div>
      </div>

      {oldKeysLeft > 0 && (
        <div role="status" className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-cooldown)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] flex-1 min-w-[240px]">
            An earlier version saved {oldKeysLeft === 1 ? 'an API key' : `${oldKeysLeft} API keys`} as plain text, and this
            computer has no encrypted store to move {oldKeysLeft === 1 ? 'it' : 'them'} to. You can erase the old copy. The
            app then asks for the key again after each start.
          </p>
          <button onClick={forgetOldKeys} className={BUTTON}>
            Erase old keys
          </button>
        </div>
      )}

      {keyFor && <KeyForm key={keyFor} agentId={keyFor} onClose={() => setKeyFor(null)} />}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {agents.map((ag) => (
          <div key={ag.id} className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col gap-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[14px] font-semibold truncate">{ag.name}</h3>
                <span className="flex items-center gap-1.5 shrink-0">
                  <TierBadge tier={ag.tier} label={ag.planLabel} />
                  <StatusBadge status={ag.status} limitedUntil={ag.limitedUntil} />
                </span>
              </div>
              <p className="text-[12px] text-[var(--color-text-muted)] mt-0.5">{stateText(ag)}</p>
            </div>
            <AccountSelect agent={ag} accounts={accounts} onSelect={(id) => setAgentActiveAccount(ag.id, id)} />
            <ModelPicker agent={ag} onChange={(model) => setAgentModel(ag.id, model)} />
            <div className="mt-auto flex gap-2">
              {ag.id === 'ollama-local' && <OllamaAddress />}
              {ag.id !== 'ollama-local' && ag.tier !== 'PAID' && (
                <button onClick={() => signIn(ag.id)} className={`${ag.status === 'NEEDS_LOGIN' ? PRIMARY : BUTTON} flex-1`}>
                  <ExternalLink className="w-3.5 h-3.5" />
                  Sign in
                </button>
              )}
              {canUseKey(ag.id) && (
                <button onClick={() => setKeyFor(ag.id)} className={`${ag.tier === 'PAID' && ag.status === 'NEEDS_LOGIN' ? PRIMARY : BUTTON} flex-1`}>
                  <KeyRound className="w-3.5 h-3.5" />
                  Add key
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
        <h3 className="text-[14px] font-semibold">Sign-ins & keys</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[12px]">
            <thead>
              <tr className="border-b border-[var(--color-border-subtle)] text-[var(--color-text-muted)] text-[11px]">
                {['Name', 'Used by', 'Kind', 'State', 'Actions'].map((h) => (
                  <th key={h} className="py-2 px-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {accounts.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 px-3 text-center text-[var(--color-text-muted)]">
                    Nothing found yet. Sign in to a tool, or add a key.
                  </td>
                </tr>
              )}
              {accounts.map((acct) => {
                const isKey = acct.tier === 'PAID';
                const missing = isKey && !acct.hasKey;
                return (
                  <tr key={acct.id} className="hover:bg-[var(--color-elevated)]/40">
                    <td className="py-2.5 px-3 font-mono">{acct.label}</td>
                    <td className="py-2.5 px-3 text-[var(--color-text-muted)] font-mono text-[11px]">{acct.providerId}</td>
                    <td className="py-2.5 px-3">{isKey ? 'API key' : `Sign-in of the tool${acct.planLabel ? ` • ${acct.planLabel}` : ''}`}</td>
                    <td className={`py-2.5 px-3 ${missing ? 'text-[var(--color-cooldown)]' : 'text-[var(--color-ready)]'}`}>{missing ? 'Key has to be entered again' : isKey ? 'Saved' : 'Found'}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-3 text-[11px]">
                        {isKey && !missing && (
                          <button onClick={() => testAccount(acct.id)} className="text-[var(--color-primary-secondary)] hover:underline cursor-pointer">
                            Test
                          </button>
                        )}
                        {missing && canUseKey(acct.providerId) && (
                          <button onClick={() => setKeyFor(acct.providerId)} className="text-[var(--color-primary-secondary)] hover:underline cursor-pointer">
                            Enter key
                          </button>
                        )}
                        {isKey && (
                          <button onClick={() => removeAccount(acct.id)} className="text-[var(--color-text-muted)] hover:text-[var(--color-limit)] cursor-pointer">
                            Remove
                          </button>
                        )}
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
