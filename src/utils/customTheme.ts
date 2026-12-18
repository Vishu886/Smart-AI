export interface ColorTokenDef {
  name: string;
  cssVar: string;
  defaultHex: string;
}

export const COLOR_TOKEN_DEFS: ColorTokenDef[] = [
  { name: 'Canvas', cssVar: '--color-canvas', defaultHex: '#080D19' },
  { name: 'Sidebar', cssVar: '--color-sidebar', defaultHex: '#111827' },
  { name: 'Card', cssVar: '--color-card', defaultHex: '#151F32' },
  { name: 'Elevated', cssVar: '--color-elevated', defaultHex: '#19243A' },
  { name: 'Primary', cssVar: '--color-primary', defaultHex: '#8755F5' },
  { name: 'Violet', cssVar: '--color-primary-secondary', defaultHex: '#A36AFF' },
  { name: 'Ready', cssVar: '--color-ready', defaultHex: '#16C784' },
  { name: 'Cooldown', cssVar: '--color-cooldown', defaultHex: '#F4B740' },
  { name: 'Limit', cssVar: '--color-limit', defaultHex: '#F05868' },
  { name: 'Input', cssVar: '--color-input', defaultHex: '#282C45' },
  { name: 'Text Primary', cssVar: '--color-text-primary', defaultHex: '#F8FAFC' },
  { name: 'Text Muted', cssVar: '--color-text-muted', defaultHex: '#AAB5C9' },
];

export interface CustomTypography {
  fontFamily: string;
  fontSizePx: number;
}

export const DEFAULT_TYPOGRAPHY: CustomTypography = {
  fontFamily: 'Inter',
  fontSizePx: 13,
};

export const FONT_FAMILY_OPTIONS = [
  { label: 'Inter (Default)', value: 'Inter', stack: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" },
  { label: 'System Sans', value: 'System', stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" },
  { label: 'JetBrains Mono', value: 'JetBrains Mono', stack: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace" },
  { label: 'Segoe UI', value: 'Segoe UI', stack: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif" },
];

const COLORS_KEY = 'smart_ai_custom_colors';
const TYPO_KEY = 'smart_ai_custom_typography';

export function loadCustomColors(): Record<string, string> {
  try {
    const raw = localStorage.getItem(COLORS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function loadCustomTypography(): CustomTypography {
  try {
    const raw = localStorage.getItem(TYPO_KEY);
    if (!raw) return DEFAULT_TYPOGRAPHY;
    const parsed = JSON.parse(raw) as Partial<CustomTypography>;
    return {
      fontFamily: parsed.fontFamily || DEFAULT_TYPOGRAPHY.fontFamily,
      fontSizePx: typeof parsed.fontSizePx === 'number' ? parsed.fontSizePx : DEFAULT_TYPOGRAPHY.fontSizePx,
    };
  } catch {
    return DEFAULT_TYPOGRAPHY;
  }
}

export function applyCustomColors(colors: Record<string, string>) {
  const root = document.documentElement;
  for (const def of COLOR_TOKEN_DEFS) {
    const custom = colors[def.cssVar];
    if (custom) {
      root.style.setProperty(def.cssVar, custom);
    } else {
      root.style.removeProperty(def.cssVar);
    }
  }
  try {
    localStorage.setItem(COLORS_KEY, JSON.stringify(colors));
  } catch {
    // ignore storage errors
  }
}

export function applyCustomTypography(typo: CustomTypography) {
  const option = FONT_FAMILY_OPTIONS.find((o) => o.value === typo.fontFamily) ?? FONT_FAMILY_OPTIONS[0];
  document.body.style.fontFamily = option.stack;
  document.body.style.fontSize = `${typo.fontSizePx}px`;
  try {
    localStorage.setItem(TYPO_KEY, JSON.stringify(typo));
  } catch {
    // ignore storage errors
  }
}

export function applySavedCustomTheme() {
  applyCustomColors(loadCustomColors());
  applyCustomTypography(loadCustomTypography());
}

export function resetCustomTheme() {
  applyCustomColors({});
  applyCustomTypography(DEFAULT_TYPOGRAPHY);
  try {
    localStorage.removeItem(COLORS_KEY);
    localStorage.removeItem(TYPO_KEY);
  } catch {
    // ignore
  }
}
