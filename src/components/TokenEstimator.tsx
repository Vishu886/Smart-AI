import React, { useMemo, useState } from 'react';
import { Coins, Lightbulb, Sparkles } from 'lucide-react';
import { estimateTokens } from '../core/tokenizer';
import { ContentMode, CostTier } from '../core/types';
import { PROMPT_PRESETS } from '../core/presets';

interface TokenEstimatorProps {
  roundTrips: number;
  onRoundTripsChange: (n: number) => void;
}

const TIER_STYLES: Record<CostTier, string> = {
  low: 'bg-[var(--color-ready-bg)] text-[var(--color-ready)] border-[var(--color-ready)]/40',
  medium: 'bg-[var(--color-cooldown-bg)] text-[var(--color-cooldown)] border-[var(--color-cooldown)]/40',
  high: 'bg-[var(--color-limit-bg)] text-[var(--color-limit)] border-[var(--color-limit)]/40',
};

export const TokenEstimator: React.FC<TokenEstimatorProps> = ({
  roundTrips,
  onRoundTripsChange,
}) => {
  const [prompt, setPrompt] = useState(PROMPT_PRESETS[0].prompt);
  const [contentMode, setContentMode] = useState<ContentMode>('code');
  const [overheadTokens, setOverheadTokens] = useState(2500);
  const [historyTokens, setHistoryTokens] = useState(1200);
  const [avgToolOutputTokens, setAvgToolOutputTokens] = useState(600);
  const [avgModelOutputTokens, setAvgModelOutputTokens] = useState(350);

  const breakdown = useMemo(
    () =>
      estimateTokens({
        prompt,
        contentMode,
        overheadTokens,
        historyTokens,
        roundTrips,
        avgToolOutputTokens,
        avgModelOutputTokens,
      }),
    [prompt, contentMode, overheadTokens, historyTokens, roundTrips, avgToolOutputTokens, avgModelOutputTokens]
  );

  const maxCumulative = Math.max(
    1,
    breakdown.rounds[breakdown.rounds.length - 1]?.cumulativeTokens ?? 1
  );

  return (
    <div className="space-y-4">
      {/* Presets & Mode */}
      <div className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[12px] font-semibold">Sample Prompts:</span>
            {PROMPT_PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  setPrompt(p.prompt);
                  setContentMode(p.contentMode);
                  onRoundTripsChange(p.roundTrips);
                  setHistoryTokens(p.historyTokens);
                }}
                className="px-2.5 py-1 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[11px] cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)]">
            {(['prose', 'code', 'mixed'] as ContentMode[]).map((mode) => (
              <button
                key={mode}
                onClick={() => setContentMode(mode)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium capitalize cursor-pointer ${
                  contentMode === mode
                    ? 'bg-[var(--color-primary)] text-white'
                    : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Paste or type your agent prompt..."
          className="w-full rounded-xl bg-[var(--color-input)] border border-[var(--color-border-hairline)] focus:border-[var(--color-primary)] px-3.5 py-2.5 text-[13px] resize-none"
        />

        {/* Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          {[
            {
              label: 'Overhead',
              value: overheadTokens,
              min: 0,
              max: 8000,
              step: 250,
              onChange: setOverheadTokens,
            },
            {
              label: 'History',
              value: historyTokens,
              min: 0,
              max: 25000,
              step: 500,
              onChange: setHistoryTokens,
            },
            {
              label: 'Round-Trips',
              value: roundTrips,
              min: 1,
              max: 10,
              step: 1,
              onChange: onRoundTripsChange,
            },
            {
              label: 'Avg Tool Output',
              value: avgToolOutputTokens,
              min: 0,
              max: 3000,
              step: 100,
              onChange: setAvgToolOutputTokens,
            },
            {
              label: 'Avg Model Output',
              value: avgModelOutputTokens,
              min: 50,
              max: 2000,
              step: 50,
              onChange: setAvgModelOutputTokens,
            },
          ].map((ctrl) => (
            <div
              key={ctrl.label}
              className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)] space-y-1"
            >
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--color-text-muted)]">{ctrl.label}</span>
                <span className="font-mono font-semibold text-[var(--color-primary-secondary)]">
                  {ctrl.value.toLocaleString()}
                </span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                step={ctrl.step}
                value={ctrl.value}
                onChange={(e) => ctrl.onChange(Number(e.target.value))}
                aria-label={ctrl.label}
                className="w-full accent-[var(--color-primary)] cursor-pointer"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)]">
          <div className="text-[11px] text-[var(--color-text-muted)]">Prompt Tokens</div>
          <div className="font-mono text-[18px] font-semibold mt-0.5">
            {breakdown.promptTokens.toLocaleString()}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)]">
          <div className="text-[11px] text-[var(--color-text-muted)]">Total Input</div>
          <div className="font-mono text-[18px] font-semibold mt-0.5 text-[var(--color-accent-blue)]">
            {breakdown.totalInputTokens.toLocaleString()}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)]">
          <div className="text-[11px] text-[var(--color-text-muted)]">Total Output</div>
          <div className="font-mono text-[18px] font-semibold mt-0.5 text-[var(--color-primary-secondary)]">
            {breakdown.totalOutputTokens.toLocaleString()}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)]">
          <div className="text-[11px] text-[var(--color-text-muted)]">Grand Total</div>
          <div className="font-mono text-[18px] font-semibold mt-0.5">
            {breakdown.grandTotalTokens.toLocaleString()}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] flex flex-col justify-between">
          <div className="text-[11px] text-[var(--color-text-muted)] flex items-center gap-1">
            <Coins className="w-3.5 h-3.5" />
            Cost Tier
          </div>
          <span
            className={`mt-1 self-start px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase border ${
              TIER_STYLES[breakdown.costTier]
            }`}
          >
            {breakdown.costTier}
          </span>
        </div>
      </div>

      {/* Round-by-Round Breakdown + Optimization Tips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-3">
          <h3 className="text-[14px] font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--color-primary-secondary)]" />
            Round-by-Round Compounding Breakdown
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-[var(--color-border-subtle)] text-[var(--color-text-muted)] text-[11px]">
                  <th className="py-2 px-2">Round</th>
                  <th className="py-2 px-2">Input</th>
                  <th className="py-2 px-2">Output</th>
                  <th className="py-2 px-2">Cumulative</th>
                  <th className="py-2 px-2 w-1/3">Growth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)] font-mono">
                {breakdown.rounds.map((r) => (
                  <tr key={r.step}>
                    <td className="py-2 px-2">#{r.step}</td>
                    <td className="py-2 px-2 text-[var(--color-accent-blue)]">{r.inputTokens.toLocaleString()}</td>
                    <td className="py-2 px-2 text-[var(--color-primary-secondary)]">{r.outputTokens.toLocaleString()}</td>
                    <td className="py-2 px-2">{r.cumulativeTokens.toLocaleString()}</td>
                    <td className="py-2 px-2">
                      <div className="h-2 rounded-full bg-[var(--color-input)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-accent-blue)]"
                          style={{ width: `${Math.round((r.cumulativeTokens / maxCumulative) * 100)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-2.5">
          <h3 className="text-[14px] font-semibold flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-[var(--color-cooldown)]" />
            Optimization Tips
          </h3>
          <ul className="space-y-2 text-[12px] text-[var(--color-text-muted)]">
            {breakdown.tips.map((tip, i) => (
              <li
                key={i}
                className="p-2.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-subtle)]"
              >
                {tip}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
