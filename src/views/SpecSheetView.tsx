import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { FullAgentStateCard, StatusBadge, TierBadge } from '../components/AgentCard';
import { AutocompleteComposer } from '../components/AutocompleteComposer';
import { useOrchestrator } from '../context/OrchestratorContext';
import {
  COLOR_TOKEN_DEFS,
  DEFAULT_TYPOGRAPHY,
  FONT_FAMILY_OPTIONS,
  applyCustomColors,
  applyCustomTypography,
  loadCustomColors,
  loadCustomTypography,
  resetCustomTheme,
} from '../utils/customTheme';

export const SpecSheetView: React.FC = () => {
  const {
    agents,
    accounts,
    mcps,
    plugins,
    signInAgent,
    toggleTheme,
    showToast,
  } = useOrchestrator();
  const [selectedAcctByAgent, setSelectedAcctByAgent] = useState<Record<string, string>>({});
  const [selectedMcp, setSelectedMcp] = useState<string>('');
  const [selectedPlugin, setSelectedPlugin] = useState<string>('');
  const [sandboxPrompt, setSandboxPrompt] = useState<string>('');
  const [customColors, setCustomColors] = useState<Record<string, string>>(() => loadCustomColors());
  const [typography, setTypography] = useState(() => loadCustomTypography());

  const getMissingReason = (ag: (typeof agents)[number]) => {
    if (ag.status === 'MISSING_CLI') {
      const bin = ag.id === 'chatgpt-cli' ? 'codex' : ag.id.replace('-cli', '');
      return `Missing \`${bin}\` binary in PATH`;
    }
    if (ag.status === 'NEEDS_LOGIN') {
      return ag.tier === 'PAID' ? 'Missing API key (add in Accounts)' : 'Sign-in required (Accounts)';
    }
    if (ag.status === 'DISABLED') {
      return ag.id === 'ollama-local' ? 'Ollama not running on localhost:11434' : 'Disabled by user';
    }
    return null;
  };

  const handleColorChange = (cssVar: string, hex: string) => {
    const next = { ...customColors, [cssVar]: hex };
    setCustomColors(next);
    applyCustomColors(next);
  };

  const handleTypographyChange = (patch: Partial<typeof typography>) => {
    const next = { ...typography, ...patch };
    setTypography(next);
    applyCustomTypography(next);
  };

  const handleResetTheme = () => {
    resetCustomTheme();
    setCustomColors({});
    setTypography(DEFAULT_TYPOGRAPHY);
    showToast('Reset UI colors & typography to defaults');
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
            Dashboard compact cards, all 6 Agent Card states, @MCP & /Plugin popovers, and W3C DTCG token reference.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            className="px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border-hairline)] text-[12px] cursor-pointer"
          >
            Theme
          </button>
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
            const leftPct =
              ag.fiveHourLeftPct ??
              Math.max(0, Math.round(((ag.rpdLimit - ag.rpdUsed) / Math.max(1, ag.rpdLimit)) * 100));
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
                  <StatusBadge status={ag.status} cooldownSeconds={ag.cooldownSeconds} compact />
                </div>

                {missing ? (
                  <div className="font-mono text-[11px] text-[#F4B740]">{missing}</div>
                ) : (
                  <>
                    <div className="flex justify-between font-mono text-[11px] text-[var(--color-text-muted)]">
                      <span>{ag.fiveHourLeftPct !== undefined ? `5h: ${leftPct}% left` : `RPM ${ag.rpmUsed}/${ag.rpmLimit}`}</span>
                      <span>{ag.weeklyLeftPct !== undefined ? `Weekly: ${ag.weeklyLeftPct}% left` : `RPD ${ag.rpdUsed}/${ag.rpdLimit}`}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--color-input)] overflow-hidden">
                      <div className="h-full rounded-full bg-[#16C784]" style={{ width: `${leftPct}%` }} />
                    </div>
                  </>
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
          {agents.map((ag) => {
            const agAccounts = accounts.filter((a) => a.providerId === ag.id);
            const selectedId = selectedAcctByAgent[ag.id] ?? agAccounts[0]?.id;
            const missing = getMissingReason(ag);
            const leftPct =
              ag.fiveHourLeftPct ??
              Math.max(0, Math.round(((ag.rpdLimit - ag.rpdUsed) / Math.max(1, ag.rpdLimit)) * 100));
            const metaText =
              missing ??
              (ag.status === 'COOLDOWN'
                ? `Cooldown: ${ag.cooldownSeconds ?? 0}s remaining`
                : ag.tier === 'PAID' && ag.spendCap !== undefined
                ? `$${Math.max(0, ag.spendCap - (ag.spendUsed ?? 0)).toFixed(2)} left of $${ag.spendCap.toFixed(2)}/day`
                : ag.fiveHourLeftPct !== undefined
                ? `${leftPct}% left • ${ag.fiveHourResetIn ?? 'Ready'}`
                : `${leftPct}% left • ${ag.rpdUsed}/${ag.rpdLimit} RPD`);

            return (
              <FullAgentStateCard
                key={ag.id}
                name={ag.name}
                status={ag.status}
                cooldownSeconds={ag.cooldownSeconds}
                accounts={agAccounts}
                selectedAccountId={selectedId}
                onSelectAccount={(id) => setSelectedAcctByAgent((prev) => ({ ...prev, [ag.id]: id }))}
                onSignIn={() => signInAgent(ag.id)}
                missingBinary={ag.id === 'chatgpt-cli' ? 'codex' : ag.id.replace('-cli', '')}
                progressPct={leftPct}
                metaText={metaText}
              />
            );
          })}
        </div>
      </section>

      {/* 03 Composer @MCP & /Plugin Autocomplete Popovers */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold">03 • Composer @MCP & /Plugin Autocomplete Popovers</h2>
          <span className="text-[11px] text-[var(--color-text-muted)]">
            Click any item below to insert it, or type <code className="text-[#A36AFF]">@</code> /{' '}
            <code className="text-[#A36AFF]">/</code> in the live test box
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#111827] border border-[var(--color-border-hairline)] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#1E293B] flex justify-between text-[11px] text-[#AAB5C9]">
              <span className="font-semibold">MCP SERVERS & FILES (@)</span>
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
                        ? 'bg-[#231B42] border border-[#8755F5]/60 text-[#A36AFF]'
                        : 'text-[#E2E8F0] hover:bg-[#19243A] border border-transparent'
                    }`}
                  >
                    <span>{item.handle}</span>
                    <span className="text-[#AAB5C9] text-[11px] truncate ml-2">{item.meta}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[#111827] border border-[var(--color-border-hairline)] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#1E293B] flex justify-between text-[11px] text-[#AAB5C9]">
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
                        ? 'bg-[#231B42] border border-[#8755F5]/60 text-[#A36AFF]'
                        : 'text-[#E2E8F0] hover:bg-[#19243A] border border-transparent'
                    }`}
                  >
                    <span>{item.handle}</span>
                    <span className="text-[#AAB5C9] text-[11px] truncate ml-2">{item.meta}</span>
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
                className="text-[#A36AFF] hover:underline cursor-pointer"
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

      {/* 04 Custom UI Colors & Typography */}
      <section className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold">04 • Custom UI Colors & Typography</h3>
            <p className="text-[11px] text-[var(--color-text-muted)]">
              Click any color swatch or change font/size below to customize the live app UI.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetTheme}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <div className="text-[12px] font-semibold text-[var(--color-text-muted)] mb-2.5">
              UI Color Palette
            </div>
            <div className="grid grid-cols-2 gap-2.5 font-mono text-[12px]">
              {COLOR_TOKEN_DEFS.map((t) => {
                const activeHex = customColors[t.cssVar] || t.defaultHex;
                return (
                  <label
                    key={t.cssVar}
                    className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] hover:border-[#8755F5]/60 transition-colors cursor-pointer"
                  >
                    <input
                      type="color"
                      value={activeHex}
                      onChange={(e) => handleColorChange(t.cssVar, e.target.value)}
                      aria-label={`${t.name} color`}
                      className="w-5 h-5 rounded-full border-0 bg-transparent p-0 cursor-pointer shrink-0"
                    />
                    <span className="truncate">
                      {t.name} <span className="text-[var(--color-text-muted)]">{activeHex.toUpperCase()}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-[12px] font-semibold text-[var(--color-text-muted)]">
              UI Font & Text Size
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--color-text-muted)]">Font Family</label>
                <select
                  value={typography.fontFamily}
                  onChange={(e) => handleTypographyChange({ fontFamily: e.target.value })}
                  aria-label="UI Font Family"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] focus:outline-none focus:border-[#8755F5] cursor-pointer"
                >
                  {FONT_FAMILY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-[var(--color-text-muted)]">
                  Base Text Size ({typography.fontSizePx}px)
                </label>
                <div className="flex items-center gap-1.5">
                  {[12, 13, 14, 15].map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => handleTypographyChange({ fontSizePx: sz })}
                      className={`flex-1 py-2 rounded-lg border text-[12px] font-mono transition-colors cursor-pointer ${
                        typography.fontSizePx === sz
                          ? 'bg-[#8755F5] border-[#8755F5] text-white font-semibold'
                          : 'bg-[var(--color-elevated)] border-[var(--color-border-hairline)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] space-y-1">
              <div className="text-[15px] font-semibold">App Title Preview — {typography.fontFamily}</div>
              <div className="text-[var(--color-text-muted)]">
                Body text preview at {typography.fontSizePx}px • Radius: 12px cards • 8px buttons
              </div>
              <div className="font-mono text-[12px] text-[var(--color-primary-secondary)]">
                Metrics / Logs — JetBrains Mono 12px (tabular-nums)
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
