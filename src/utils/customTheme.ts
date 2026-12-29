import type { Settings } from '../core/savedState';

type Theme = Settings['theme'];

/** The colors that can be changed. What they are without a change is in index.css. */
export const COLOR_TOKENS = [
  { name: 'Canvas', cssVar: '--color-canvas' },
  { name: 'Sidebar', cssVar: '--color-sidebar' },
  { name: 'Card', cssVar: '--color-card' },
  { name: 'Elevated', cssVar: '--color-elevated' },
  { name: 'Primary', cssVar: '--color-primary' },
  { name: 'Violet', cssVar: '--color-primary-secondary' },
  { name: 'Ready', cssVar: '--color-ready' },
  { name: 'Cooldown', cssVar: '--color-cooldown' },
  { name: 'Limit', cssVar: '--color-limit' },
  { name: 'Input', cssVar: '--color-input' },
  { name: 'Text Primary', cssVar: '--color-text-primary' },
  { name: 'Text Muted', cssVar: '--color-text-muted' },
];

type Colors = Record<string, string>;

export interface CustomTypography {
  fontFamily: string;
  fontSizePx: number;
}

export const DEFAULT_TYPOGRAPHY: CustomTypography = {
  fontFamily: 'Inter',
  fontSizePx: 13,
};

export const FONT_FAMILY_OPTIONS = [
  { label: 'Inter (Default)', value: 'Inter', stack: "'Inter Variable', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" },
  { label: 'System Sans', value: 'System', stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" },
  { label: 'JetBrains Mono', value: 'JetBrains Mono', stack: "'JetBrains Mono Variable', ui-monospace, SFMono-Regular, Menlo, monospace" },
  { label: 'Segoe UI', value: 'Segoe UI', stack: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif" },
];

const COLORS_KEY = 'smart_ai_custom_colors_v2';
/** Until 1.4.0 one set was used for both themes, so a dark set made the light theme unreadable. */
const OLD_COLORS_KEY = 'smart_ai_custom_colors';
const TYPO_KEY = 'smart_ai_custom_typography';

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
/** The build shortens double digits to #fff, which a color field does not take. */
const longHex = (v: string) => v.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
const cleanColors = (raw: any): Colors =>
  Object.fromEntries(COLOR_TOKENS.flatMap(({ cssVar }) => (isHex(raw?.[cssVar]) ? [[cssVar, raw[cssVar]]] : [])));

/** The own colors of each theme. An old set belongs to the theme it was seen in last. */
export function readColors(storage: Pick<Storage, 'getItem'>, current: Theme): Record<Theme, Colors> {
  const read = (name: string) => {
    try {
      return JSON.parse(storage.getItem(name) || 'null');
    } catch {
      return null;
    }
  };
  const saved = read(COLORS_KEY) ?? { [current]: read(OLD_COLORS_KEY) };
  return { dark: cleanColors(saved.dark), light: cleanColors(saved.light) };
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

function showColors(colors: Colors) {
  const { style } = document.documentElement;
  for (const { cssVar } of COLOR_TOKENS) {
    if (colors[cssVar]) style.setProperty(cssVar, colors[cssVar]);
    else style.removeProperty(cssVar);
  }
}

/** Shows a theme with the colors that were chosen for it */
export function applyTheme(theme: Theme) {
  const { classList } = document.documentElement;
  classList.toggle('light', theme === 'light');
  classList.toggle('dark', theme !== 'light');
  const colors = readColors(localStorage, theme);
  store(COLORS_KEY, colors);
  showColors(colors[theme]);
}

export function changeColor(theme: Theme, cssVar: string, hex: string) {
  const colors = readColors(localStorage, theme);
  colors[theme][cssVar] = hex;
  store(COLORS_KEY, colors);
  showColors(colors[theme]);
}

/** What is on the screen now, also for a color that was never changed */
export function shownColors(): Colors {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(COLOR_TOKENS.map(({ cssVar }) => [cssVar, longHex(style.getPropertyValue(cssVar).trim())]));
}

function store(name: string, value: unknown) {
  try {
    localStorage.setItem(name, JSON.stringify(value));
  } catch {
    // It only lasts until the app closes then
  }
}

export function applyCustomTypography(typo: CustomTypography) {
  const option = FONT_FAMILY_OPTIONS.find((o) => o.value === typo.fontFamily) ?? FONT_FAMILY_OPTIONS[0];
  document.documentElement.style.setProperty('--font-sans', option.stack);
  // Every text has its own size, so the whole page grows with it.
  document.documentElement.style.setProperty('--zoom', String(typo.fontSizePx / DEFAULT_TYPOGRAPHY.fontSizePx));
  store(TYPO_KEY, typo);
}

export const applySavedTypography = () => applyCustomTypography(loadCustomTypography());

/** Back to the colors of the app in this theme, and to its font */
export function resetCustomTheme(theme: Theme) {
  store(COLORS_KEY, { ...readColors(localStorage, theme), [theme]: {} });
  showColors({});
  applyCustomTypography(DEFAULT_TYPOGRAPHY);
}
