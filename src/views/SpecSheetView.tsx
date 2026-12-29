import React, { useState } from 'react';
import { AgentUsage, FullAgentStateCard, StatusBadge, TierBadge } from '../components/AgentCard';
import { AutocompleteComposer } from '../components/AutocompleteComposer';
import { binaryName } from '../core/agentStatus';
import { useOrchestrator } from '../context/OrchestratorContext';

export const SpecSheetView: React.FC = () => {
  const {
    agents,
    accounts,
    mcps,
    plugins,
    signIn,
    setAgentActiveAccount,
    setActiveView,
    showToast,
  } = useOrchestrator();
  const [selectedMcp, setSelectedMcp] = useState<string>('');
  const [selectedPlugin, setSelectedPlugin] = useState<string>('');
  const [sandboxPrompt, setSandboxPrompt] = useState<string>('');

  const getMissingReason = (ag: (typeof agents)[number]) => {
    if (ag.status === 'MISSING_CLI') {
      return `Missing \`${binaryName(ag.id)}\` binary in PATH`;
    }
    if (ag.status === 'NEEDS_LOGIN') {
      return ag.tier === 'PAID' ? 'Missing API key (add in Accounts)' : 'Sign-in required (Accounts)';
    }
    if (ag.status === 'DISABLED') {
      return ag.enabled ? 'Ollama is not running' : 'Disabled by user';
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight">
            Component Spec Sheet & Design Tokens
          </h1>
          <p className="text-[12px] text-[var(--color-text-muted)]">
            Dashboard compact cards, all 5 Agent Card states, @MCP & /Plugin popovers, and W3C DTCG token reference.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full bg-[var(--color-card)] border border-[var(--color-border-hairline)] font-mono text-[11px] text-[var(--color-text-muted)]">
            WCAG 2.2 AA • 8px Grid • Lucide
          </span>
        </div>
      </div>

      {/* 01 Tier Meaning & Live Fleet Summary */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold">01 • Tier Meaning & Live Agent Status</h2>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--color-text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <TierBadge tier="LOCAL" /> On-device (free)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <TierBadge tier="FREE" /> CLI / Subscription (no API bill)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <TierBadge tier="PAID" /> API Key (billed per token)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {agents.slice(0, 3).map((ag) => {
            const missing = getMissingReason(ag);
            return (
              <div
                key={ag.id}
                className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold truncate">{ag.name}</span>
                    <TierBadge tier={ag.tier} label={ag.planLabel} />
                  </div>
                  <StatusBadge status={ag.status} limitedUntil={ag.limitedUntil} />
                </div>

                {missing ? (
                  <div className="font-mono text-[11px] text-[var(--color-cooldown)]">{missing}</div>
                ) : (
                  <AgentUsage agent={ag} />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 02 Live Agent Card States */}
      <section className="space-y-2.5">
        <h2 className="text-[14px] font-semibold">02 • Live Agent Card States ({agents.length}/{agents.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {agents.map((ag) => (
            <FullAgentStateCard
              key={ag.id}
              agent={ag}
              accounts={accounts}
              onSelectAccount={(id) => setAgentActiveAccount(ag.id, id)}
              onSignIn={() => (ag.tier === 'PAID' ? setActiveView('accounts') : signIn(ag.id))}
            />
          ))}
        </div>
      </section>

      {/* 03 Composer @MCP & /Plugin Autocomplete Popovers */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold">03 • Composer @MCP & /Plugin Autocomplete Popovers</h2>
          <span className="text-[11px] text-[var(--color-text-muted)]">
            Click any item below to insert it, or type <code className="text-[var(--color-primary-secondary)]">@</code> /{' '}
            <code className="text-[var(--color-primary-secondary)]">/</code> in the live test box
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[var(--color-sidebar)] border border-[var(--color-border-hairline)] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[var(--color-border-subtle)] flex justify-between text-[11px] text-[var(--color-text-muted)]">
              <span className="font-semibold">MCP SERVERS (@)</span>
              <span className="font-mono">Click or Tab to insert</span>
            </div>
            <div className="p-2 space-y-1 font-mono text-[12px]">
              {(mcps.length > 0
                ? mcps.slice(0, 6).map((m) => ({
                    handle: m.trigger.startsWith('@') ? m.trigger : `@${m.trigger}`,
                    meta: `${m.transport} • ${m.source}`,
                  }))
                : [{ handle: '@filesystem', meta: 'stdio • Local workspace' }]
              ).map((item, idx) => {
                const active = (selectedMcp || (idx === 0 ? item.handle : '')) === item.handle;
                return (
                  <button
                    key={item.handle}
                    type="button"
                    onClick={() => {
                      setSelectedMcp(item.handle);
                      setSandboxPrompt((prev) => `${prev ? prev.trimEnd() + ' ' : ''}${item.handle} `);
                      navigator.clipboard?.writeText(item.handle).catch(() => {});
                      showToast(`Inserted ${item.handle}`);
                    }}
                    className={`w-full flex justify-between px-3 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--color-primary-bg)] border border-[var(--color-primary)]/60 text-[var(--color-primary-secondary)]'
                        : 'text-[var(--color-text-primary)] hover:bg-[var(--color-elevated)] border border-transparent'
                    }`}
                  >
                    <span>{item.handle}</span>
                    <span className="text-[var(--color-text-muted)] text-[11px] truncate ml-2">{item.meta}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--color-sidebar)] border border-[var(--color-border-hairline)] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[var(--color-border-subtle)] flex justify-between text-[11px] text-[var(--color-text-muted)]">
              <span className="font-semibold">PLUGINS & WORKFLOWS (/)</span>
              <span className="font-mono">Click or Enter to attach</span>
            </div>
            <div className="p-2 space-y-1 font-mono text-[12px]">
              {(plugins.length > 0
                ? plugins.slice(0, 6).map((p) => ({
                    handle: p.trigger.startsWith('/') ? p.trigger : `/${p.trigger}`,
                    meta: `${p.hookType} • ${p.source}`,
                  }))
                : [{ handle: '/security-audit', meta: 'Post-Response Hook' }]
              ).map((item, idx) => {
                const active = (selectedPlugin || (idx === 0 ? item.handle : '')) === item.handle;
                return (
                  <button
                    key={item.handle}
                    type="button"
                    onClick={() => {
                      setSelectedPlugin(item.handle);
                      setSandboxPrompt((prev) => `${prev ? prev.trimEnd() + ' ' : ''}${item.handle} `);
                      navigator.clipboard?.writeText(item.handle).catch(() => {});
                      showToast(`Attached ${item.handle}`);
                    }}
                    className={`w-full flex justify-between px-3 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--color-primary-bg)] border border-[var(--color-primary)]/60 text-[var(--color-primary-secondary)]'
                        : 'text-[var(--color-text-primary)] hover:bg-[var(--color-elevated)] border border-transparent'
                    }`}
                  >
                    <span>{item.handle}</span>
                    <span className="text-[var(--color-text-muted)] text-[11px] truncate ml-2">{item.meta}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
            <span>Interactive Autocomplete Test Box</span>
            {sandboxPrompt && (
              <button
                type="button"
                onClick={() => setSandboxPrompt('')}
                className="text-[var(--color-primary-secondary)] hover:underline cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <AutocompleteComposer
            value={sandboxPrompt}
            onChange={setSandboxPrompt}
            onSubmit={() => {
              if (!sandboxPrompt.trim()) return;
              navigator.clipboard?.writeText(sandboxPrompt.trim()).catch(() => {});
              showToast('Copied composed prompt with @MCP / /Plugin tokens');
            }}
            rows={2}
            placeholder="Type @ for MCPs or / for Plugins, or click items above..."
          />
        </div>
      </section>
    </div>
  );
};
