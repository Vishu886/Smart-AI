import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { COLOR_TOKENS, readColors } from '../src/utils/customTheme';

const src = path.join(__dirname, '../src');
const css = fs.readFileSync(path.join(src, 'index.css'), 'utf8');

const colorsIn = (selector: string): Record<string, string> => {
  const block = css.slice(css.indexOf(selector)).split('}')[0];
  return Object.fromEntries([...block.matchAll(/--color-([\w-]+): (#[0-9A-F]{6});/g)].map((m) => [m[1], m[2]]));
};
const dark = colorsIn('.always-dark {');
const themes = { dark, light: { ...dark, ...colorsIn('html.light {') } };

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const SURFACES = ['canvas', 'sidebar', 'card', 'elevated', 'input'];
const PAIRS: [text: string, on: string[]][] = [
  ['text-primary', [...SURFACES, 'primary-bg', 'ready-bg', 'cooldown-bg', 'limit-bg', 'accent-blue-bg']],
  ['text-muted', [...SURFACES, 'primary-bg']],
  ['primary-secondary', ['canvas', 'sidebar', 'card', 'elevated', 'primary-bg']],
  ['ready', ['canvas', 'sidebar', 'card', 'elevated', 'ready-bg']],
  ['cooldown', ['canvas', 'sidebar', 'card', 'elevated', 'cooldown-bg']],
  ['limit', ['canvas', 'sidebar', 'card', 'elevated', 'limit-bg']],
  ['accent-blue', ['canvas', 'sidebar', 'card', 'elevated', 'accent-blue-bg']],
  ['disabled', ['canvas', 'sidebar', 'card', 'elevated']],
  ['on-cooldown', ['cooldown']],
];

describe('the colors', () => {
  for (const [theme, colors] of Object.entries(themes)) {
    it(`can be read in the ${theme} theme`, () => {
      const weak = PAIRS.flatMap(([text, on]) => on.map((bg) => [`${text} on ${bg}`, contrast(colors[text], colors[bg])] as const)).filter(([, c]) => !(c >= 4.5));
      expect(weak).toEqual([]);
      for (const button of ['primary', 'primary-hover']) expect(contrast('#FFFFFF', colors[button])).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('are only written in index.css, so that both themes know them', () => {
    const files = (fs.readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
    const own = files.filter((f) => /#[0-9A-Fa-f]{6}\b|(?:text|bg|border)-(?:gray|slate|zinc|purple|violet|green|red|amber|blue)-\d/.test(fs.readFileSync(path.join(src, f), 'utf8')));
    expect(own).toEqual([]);
  });

  it('that components ask for all exist', () => {
    const files = (fs.readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
    const used = new Set(files.flatMap((f) => [...fs.readFileSync(path.join(src, f), 'utf8').matchAll(/--color-([\w-]+)/g)].map((m) => m[1])));
    expect([...used].filter((name) => !themes.light[name])).toEqual([]);
  });
});

describe('own colors', () => {
  const canvas = COLOR_TOKENS[0].cssVar;
  const storage = (entries: Record<string, string>) => ({ getItem: (k: string) => entries[k] ?? null });

  it('belong to one theme', () => {
    const saved = storage({ smart_ai_custom_colors_v2: JSON.stringify({ dark: { [canvas]: '#000000' }, light: {} }), smart_ai_custom_colors: `{"${canvas}":"#111111"}` });
    expect(readColors(saved, 'light')).toEqual({ dark: { [canvas]: '#000000' }, light: {} });
  });
  it('of an earlier version go to the theme that was in use', () => {
    expect(readColors(storage({ smart_ai_custom_colors: `{"${canvas}":"#111111","--other":"#111111"}` }), 'dark')).toEqual({ dark: { [canvas]: '#111111' }, light: {} });
  });
  it('that are damaged are left out', () => {
    expect(readColors(storage({ smart_ai_custom_colors_v2: 'x{' }), 'dark')).toEqual({ dark: {}, light: {} });
    expect(readColors(storage({ smart_ai_custom_colors_v2: `{"dark":{"${canvas}":"red;}"}}` }), 'dark').dark).toEqual({});
  });
});
