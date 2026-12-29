import React, { useLayoutEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import {
  COLOR_TOKENS,
  DEFAULT_TYPOGRAPHY,
  FONT_FAMILY_OPTIONS,
  applyCustomTypography,
  changeColor,
  loadCustomTypography,
  resetCustomTheme,
  shownColors,
} from '../utils/customTheme';

export const AppearanceCard: React.FC = () => {
  const { theme, showToast } = useOrchestrator();
  const [colors, setColors] = useState(shownColors);
  const [typography, setTypography] = useState(loadCustomTypography);

  // This runs before the parent has put the new theme on the page, so look on the next frame.
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setColors(shownColors()));
    return () => cancelAnimationFrame(frame);
  }, [theme]);

  const change = (cssVar: string, hex: string) => {
    changeColor(theme, cssVar, hex);
    setColors(shownColors());
  };
  const changeFont = (patch: Partial<typeof typography>) => {
    const next = { ...typography, ...patch };
    setTypography(next);
    applyCustomTypography(next);
  };
  const reset = () => {
    resetCustomTheme(theme);
    setColors(shownColors());
    setTypography(DEFAULT_TYPOGRAPHY);
    showToast(`The ${theme} theme and the font are as they were`);
  };

  return (
    <section className="p-4 rounded-xl bg-[var(--color-card)] border border-[var(--color-border-hairline)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold">Colors & font</h3>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            Each theme has its own colors. You are changing the {theme} one.
          </p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-elevated)] hover:bg-[var(--color-input)] border border-[var(--color-border-hairline)] text-[12px] font-medium transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset this theme
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <div className="text-[12px] font-semibold text-[var(--color-text-muted)] mb-2.5">
            Colors
          </div>
          <div className="grid grid-cols-2 gap-2.5 font-mono text-[12px]">
            {COLOR_TOKENS.map((t) => {
              const activeHex = colors[t.cssVar];
              return (
                <label
                  key={t.cssVar}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] hover:border-[var(--color-primary)]/60 transition-colors cursor-pointer"
                >
                  <input
                    type="color"
                    value={activeHex}
                    onChange={(e) => change(t.cssVar, e.target.value)}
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
            Font & text size
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-muted)]">Font</span>
              <select
                value={typography.fontFamily}
                onChange={(e) => changeFont({ fontFamily: e.target.value })}
                aria-label="Font"
                className="w-full px-3 py-2 rounded-lg bg-[var(--color-elevated)] border border-[var(--color-border-hairline)] text-[12px] focus:border-[var(--color-primary)] cursor-pointer"
              >
                {FONT_FAMILY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-[var(--color-text-muted)]">Text size</span>
              <div className="flex items-center gap-1.5">
                {[12, 13, 14, 15].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    aria-label={`Text size ${sz}`}
                    aria-pressed={typography.fontSizePx === sz}
                    onClick={() => changeFont({ fontSizePx: sz })}
                    className={`flex-1 py-2 rounded-lg border text-[12px] font-mono transition-colors cursor-pointer ${
                      typography.fontSizePx === sz
                        ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white font-semibold'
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
            <div className="text-[15px] font-semibold">This is how a title looks</div>
            <div className="text-[var(--color-text-muted)]">
              And this is normal text.
            </div>
            <div className="font-mono text-[12px] text-[var(--color-primary-secondary)]">
              Figures and logs: 0123456789
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
