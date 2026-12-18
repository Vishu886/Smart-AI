import React, { useState } from 'react';
import { FullAgentStateCard, StatusBadge, TierBadge } from '../components/AgentCard';
import { useOrchestrator } from '../context/OrchestratorContext';

export const SpecSheetView: React.FC = () => {
  const { agents, accounts, signInAgent, toggleTheme } = useOrchestrator();
  const [selectedAcct, setSelectedAcct] = useState(accounts[0]?.id ?? '');

  const agyAgent = agents.find((a) => a.id === 'agy-cli');
  const agyLeftPct = agyAgent
    ? Math.max(0, Math.round(((agyAgent.rpdLimit - agyAgent.rpdUsed) / agyAgent.rpdLimit) * 100))
    : 100;
  const agyMeta = agyAgent
    ? `${agyLeftPct}% left • ${agyAgent.rpdUsed}/${agyAgent.rpdLimit} RPD • ${agyAgent.resetIn}`
    : '100% left';

  const colorTokens = [
    { name: 'Canvas', hex: '#080D19', swatch: 'bg-[#080D19]' },
    { name: 'Sidebar', hex: '#111827', swatch: 'bg-[#111827]' },
    { name: 'Card', hex: '#151F32', swatch: 'bg-[#151F32]' },
    { name: 'Elevated', hex: '#19243A', swatch: 'bg-[#19243A]' },
    { name: 'Primary', hex: '#8755F5', swatch: 'bg-[#8755F5]' },
    { name: 'Violet', hex: '#A36AFF', swatch: 'bg-[#A36AFF]' },
    { name: 'Ready', hex: '#16C784', swatch: 'bg-[#16C784]' },
    { name: 'Cooldown', hex: '#F4B740', swatch: 'bg-[#F4B740]' },
    { name: 'Limit', hex: '#F05868', swatch: 'bg-[#F05868]' },
    { name: 'Input', hex: '#282C45', swatch: 'bg-[#282C45]' },
  ];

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

      {/* 01 Dashboard Card Specification */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold">01 • Dashboard Card Specification</h2>
          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
            299px compact fleet cards • RPM / RPD meters
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-semibold">ollama-local</span>
                <TierBadge tier="LOCAL" />
              </div>
              <StatusBadge status="READY" />
            </div>
            <div className="flex justify-between font-mono text-[11px] text-[var(--color-text-muted)]">
              <span>RPM 12/60</span>
              <span>RPD 182/200</span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--color-input)]">
              <div className="h-full rounded-full bg-[#16C784] w-[82%]" />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-semibold">claude-cli</span>
                <TierBadge tier="FREE" />
              </div>
              <StatusBadge status="COOLDOWN" cooldownSeconds={18} />
            </div>
            <div className="flex justify-between font-mono text-[11px] text-[#F4B740]">
              <span>RPM 10/10</span>
              <span className="text-[var(--color-text-muted)]">RPD 63/150</span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--color-input)]">
              <div className="h-full rounded-full bg-[#F4B740] w-[42%]" />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-semibold">claude-api</span>
                <TierBadge tier="PAID" />
              </div>
              <StatusBadge status="LIMIT" compact />
            </div>
            <div className="flex justify-between font-mono text-[11px] text-[#F05868]">
              <span>$0.00 left</span>
              <span className="text-[var(--color-text-muted)]">Resets 00:00</span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--color-input)]">
              <div className="h-full rounded-full bg-[#F05868] w-[14%]" />
            </div>
          </div>
        </div>
      </section>

      {/* 02 Agent Card States (6/6) */}
      <section className="space-y-2.5">
        <h2 className="text-[14px] font-semibold">02 • Agent Card States (6/6)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <FullAgentStateCard
            name="agy-cli"
            status={agyAgent?.status ?? 'READY'}
            accounts={accounts.filter((a) => a.providerId === 'agy-cli')}
            selectedAccountId={selectedAcct}
            onSelectAccount={setSelectedAcct}
            progressPct={agyLeftPct}
            metaText={agyMeta}
          />
          <FullAgentStateCard
            name="claude-cli"
            status="COOLDOWN"
            cooldownSeconds={18}
            progressPct={42}
            metaText="42% left • 2/10 RPM • Auto-unblocks"
          />
          <FullAgentStateCard
            name="claude-api"
            status="LIMIT"
            progressPct={12}
            metaText="$0.00 left of $2.00/day • Resets 00:00"
          />
          <FullAgentStateCard
            name="chatgpt-cli"
            status="NEEDS_LOGIN"
            onSignIn={() => signInAgent('chatgpt-cli')}
            metaText=""
          />
          <FullAgentStateCard
            name="codex-cli"
            status="MISSING_CLI"
            missingBinary="codex"
            metaText=""
          />
          <FullAgentStateCard
            name="ollama-local"
            status="DISABLED"
            metaText="Excluded from auto-routing"
          />
        </div>
      </section>

      {/* 03 Composer @MCP & /Plugin Autocomplete Popovers */}
      <section className="space-y-2.5">
        <h2 className="text-[14px] font-semibold">03 • Composer @MCP & /Plugin Autocomplete Popovers</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#111827] border border-[var(--color-border-hairline)] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#1E293B] flex justify-between text-[11px] text-[#AAB5C9]">
              <span className="font-semibold">MCP SERVERS & FILES (@)</span>
              <span className="font-mono">Tab to insert</span>
            </div>
            <div className="p-2 space-y-1 font-mono text-[12px]">
              <div className="flex justify-between px-3 py-1.5 rounded-lg bg-[#231B42] border border-[#8755F5]/60 text-[#A36AFF]">
                <span>@filesystem</span>
                <span className="text-[#AAB5C9] text-[11px]">stdio • ~/Projects/website-redesign</span>
              </div>
              <div className="flex justify-between px-3 py-1.5 text-[#E2E8F0]">
                <span>@github</span>
                <span className="text-[#77849C] text-[11px]">http • Issues & PRs</span>
              </div>
              <div className="flex justify-between px-3 py-1.5 text-[#E2E8F0]">
                <span>@postgres</span>
                <span className="text-[#77849C] text-[11px]">stdio • Local DB</span>
              </div>
              <div className="flex justify-between px-3 py-1.5 text-[#E2E8F0]">
                <span>@agy-mcp</span>
                <span className="text-[#77849C] text-[11px]">agy • Discovered</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#111827] border border-[var(--color-border-hairline)] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[#1E293B] flex justify-between text-[11px] text-[#AAB5C9]">
              <span className="font-semibold">PLUGINS & WORKFLOWS (/)</span>
              <span className="font-mono">Enter to attach</span>
            </div>
            <div className="p-2 space-y-1 font-mono text-[12px]">
              <div className="flex justify-between px-3 py-1.5 rounded-lg bg-[#231B42] border border-[#8755F5]/60 text-[#A36AFF]">
                <span>/security-audit</span>
                <span className="text-[#AAB5C9] text-[11px]">Post-Response Hook</span>
              </div>
              <div className="flex justify-between px-3 py-1.5 text-[#E2E8F0]">
                <span>/refactor</span>
                <span className="text-[#77849C] text-[11px]">agy • AST Refactor</span>
              </div>
              <div className="flex justify-between px-3 py-1.5 text-[#E2E8F0]">
                <span>/docs-sync</span>
                <span className="text-[#77849C] text-[11px]">System Addon</span>
              </div>
              <div className="flex justify-between px-3 py-1.5 text-[#E2E8F0]">
                <span>/pre-prompt-lint</span>
                <span className="text-[#77849C] text-[11px]">cargo clippy</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 04 Surface & Semantic Color Tokens */}
      <section className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <h3 className="text-[14px] font-semibold mb-3">04 • Surface & Semantic Color Tokens</h3>
          <div className="grid grid-cols-2 gap-2.5 font-mono text-[12px]">
            {colorTokens.map((t) => (
              <div key={t.name} className="flex items-center gap-2.5">
                <span className={`w-4 h-4 rounded-full border border-white/20 ${t.swatch}`} />
                <span>
                  {t.name} {t.hex}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-[14px] font-semibold mb-3">Typography & Radius Tokens</h3>
          <div className="text-[16px] font-semibold">App Title — Inter 16px SemiBold</div>
          <div className="text-[14px] font-semibold">Section Header — Inter 14px SemiBold</div>
          <div className="text-[13px] text-[var(--color-text-muted)]">
            Body / Inputs — Inter 13px Regular (#AAB5C9)
          </div>
          <div className="font-mono text-[12px] text-[#A36AFF]">
            Metrics / Logs — JetBrains Mono 12px (tabular-nums)
          </div>
          <div className="text-[12px] text-[var(--color-text-muted)]">
            Radius: 12px cards • 8px buttons/inputs • 9999px pills
          </div>
        </div>
      </section>
    </div>
  );
};
