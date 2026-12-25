import type { Palette, Settings } from '@/db/types';

/** A collection is a set of stationery: colours, the cloth and foil of the binding, and the flowers painted to go with it. */
export interface PaletteDef { id: string; name: string; mood: string; colors: Palette; cloth: string; foil: string; flower: string; dark?: boolean }

const p = (primary: string, secondary: string, background: string, page: string, accent: string, text: string, border: string, button: string): Palette =>
  ({ primary, secondary, background, page, accent, text, border, button });

export const PALETTES: PaletteDef[] = [
  { id: 'botanical', name: 'Earthy botanical', mood: 'Fern, anemone and daisy', cloth: '#37462f', foil: '#dcbf7d', flower: 'Fern and anemone', colors: p('#3d4f35', '#a3ab82', '#c8c4a3', '#faf4e4', '#b4503f', '#2e2a20', '#dcd2b4', '#3d4f35') },
  { id: 'neutral', name: 'Warm vintage', mood: 'Wheat and chrysanthemum', cloth: '#5f3524', foil: '#e3c07c', flower: 'Wheat and chrysanthemum', colors: p('#74462c', '#c79b63', '#cdb48d', '#f9efdb', '#a8452d', '#37271a', '#e0cba6', '#74462c') },
  { id: 'cream', name: 'Cream stationery', mood: 'White anemone and daisy', cloth: '#e8dab8', foil: '#73502e', flower: 'White anemone', colors: p('#6a5138', '#d0b98f', '#e2d5b8', '#fffbef', '#b5683a', '#3a2f22', '#e8dcc0', '#6a5138') },
  { id: 'lavender', name: 'Lavender', mood: 'Aster and lavender', cloth: '#54477f', foil: '#ead6a4', flower: 'Lavender and aster', colors: p('#5b4c90', '#a99cd0', '#cdc5e0', '#fbf8fb', '#b97a24', '#2d2642', '#ddd5e8', '#5b4c90') },
  { id: 'rose', name: 'Rose', mood: 'Garden rose and cosmos', cloth: '#8a3b4c', foil: '#f0d3a6', flower: 'Garden rose', colors: p('#94404f', '#d7a09c', '#e5c8bf', '#fdf5ef', '#7c7a3a', '#42232a', '#ecd6cb', '#94404f') },
  { id: 'sage', name: 'Sage', mood: 'Clover, daisy and fern', cloth: '#5a7359', foil: '#fbf1d3', flower: 'Daisy and clover', colors: p('#3f6045', '#97ad88', '#c5d0b6', '#f8f8ec', '#b77327', '#242f23', '#d3dcc4', '#3f6045') },
  { id: 'ocean', name: 'Ocean', mood: 'Sea holly and hydrangea', cloth: '#1f4a63', foil: '#ecd7a4', flower: 'Sea holly', colors: p('#1f5673', '#78abbd', '#b7cfd6', '#f7f9f4', '#c5623a', '#18303c', '#cadadd', '#1f5673') },
  { id: 'pastel', name: 'Pastel', mood: 'Sweet pea and cosmos', cloth: '#f1bfae', foil: '#4a3f72', flower: 'Sweet pea', colors: p('#50559d', '#f0aa94', '#cfe2e2', '#fffdf5', '#2d8571', '#2c2c48', '#e2dfe0', '#50559d') },
  { id: 'mono', name: 'Minimal monochrome', mood: 'Ink and white anemone', cloth: '#2b2a29', foil: '#e9e6de', flower: 'White anemone', colors: p('#2b2a29', '#94918b', '#d0cdc7', '#fbfaf7', '#55524d', '#1d1c1b', '#dad7d0', '#2b2a29') },
  { id: 'marigold', name: 'Marigold', mood: 'Marigold and poppy', cloth: '#9a3d1f', foil: '#ffdf94', flower: 'Marigold', colors: p('#7a3b12', '#3b8274', '#ecbd58', '#fff7de', '#b3361f', '#38200c', '#ecd590', '#8a3d16') },
  { id: 'elegant', name: 'Dark and elegant', mood: 'Moonflower and lavender', dark: true, cloth: '#18202f', foil: '#d9ba79', flower: 'Moonflower', colors: p('#d7b878', '#7f8fa8', '#11141a', '#1e232c', '#d9825f', '#ece6da', '#363d4a', '#d7b878') },
];

export const PALETTE_FIELDS: { key: keyof Palette; label: string; hint: string }[] = [
  { key: 'primary', label: 'Primary', hint: 'Headings and the open tab' },
  { key: 'secondary', label: 'Secondary', hint: 'Tabs, tape and markers' },
  { key: 'background', label: 'Desk', hint: 'Behind the diary' },
  { key: 'page', label: 'Page', hint: 'Paper and cards' },
  { key: 'accent', label: 'Accent', hint: 'Today, favourites, highlights' },
  { key: 'text', label: 'Text', hint: 'Everything you read' },
  { key: 'border', label: 'Lines', hint: 'Rules and edges' },
  { key: 'button', label: 'Button', hint: 'Main actions' },
];

/* ---------- colour maths ---------- */
type RGB = [number, number, number];
export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = ([r, g, b]: RGB) => '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

export function mix(a: string, b: string, amountOfB: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * amountOfB) as RGB);
}
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
export const inkOn = (bg: string) => (contrast(bg, '#ffffff') >= contrast(bg, '#16181d') ? '#ffffff' : '#16181d');

/** Nudges a colour toward black or white until it can be read on `bg`. */
export function readable(color: string, bg: string, min = 4.5): string {
  const target = luminance(bg) > 0.35 ? '#000000' : '#ffffff';
  for (let i = 0; i <= 20; i++) {
    const c = mix(color, target, i / 20);
    if (contrast(c, bg) >= min) return c;
  }
  return target;
}

/** A night version of any palette, keeping its own hue instead of one shared dark theme. */
export function toDark(c: Palette): Palette {
  if (luminance(c.page) < 0.2) return c;
  const background = mix(c.primary, '#0b0c0f', 0.84);
  const page = mix(c.primary, '#191b20', 0.82);
  const lift = (x: string) => readable(mix(x, '#ffffff', 0.35), page, 5);
  return {
    background, page,
    primary: lift(c.primary), secondary: mix(c.secondary, page, 0.25), accent: lift(c.accent),
    text: mix(c.page, '#ffffff', 0.1), border: mix(page, c.page, 0.2), button: lift(c.button),
  };
}

export const basePalette = (s: Pick<Settings, 'paletteId' | 'customPalette'>): Palette =>
  s.paletteId === 'custom' && s.customPalette ? s.customPalette : (PALETTES.find((x) => x.id === s.paletteId) ?? PALETTES[0]).colors;

export function resolvePalette(s: Pick<Settings, 'paletteId' | 'customPalette' | 'appearance'>, systemDark: boolean): Palette {
  const base = basePalette(s);
  const dark = s.appearance === 'dark' || (s.appearance === 'auto' && systemDark);
  return dark ? toDark(base) : base;
}

export interface Binding { cloth: string; foil: string; motif: string }
/** The cloth, foil and flowers that go with a set of colours. Colours someone mixed get a binding worked out for them. */
export function resolveBinding(s: Pick<Settings, 'paletteId' | 'customPalette' | 'appearance'> & { motif?: string | null }, systemDark: boolean): Binding {
  const def = s.paletteId === 'custom' ? null : (PALETTES.find((x) => x.id === s.paletteId) ?? PALETTES[0]);
  const c = basePalette(s), own = luminance(c.primary) < 0.2 ? c.primary : mix(c.primary, '#1c1a20', 0.5);
  let cloth = def?.cloth ?? own;
  const foil = def?.foil ?? mix(c.accent, '#fff0c9', 0.72);
  if (!def?.dark && (s.appearance === 'dark' || (s.appearance === 'auto' && systemDark))) cloth = mix(cloth, '#0d0e12', luminance(cloth) > 0.4 ? 0.74 : 0.45);
  return { cloth, foil: readable(foil, cloth, 4.6), motif: s.motif ?? def?.id ?? 'botanical' };
}
export const bindingVars = (b: Binding): Record<string, string> => ({ '--cloth': b.cloth, '--foil': b.foil });

/** Turns eight chosen colours into every token the interface uses. */
export function paletteVars(c: Palette): Record<string, string> {
  const dark = luminance(c.page) < 0.2;
  const washAccent = mix(c.page, c.accent, dark ? 0.2 : 0.16), washPrimary = mix(c.page, c.primary, dark ? 0.16 : 0.1);
  // Inks are also set on their own tinted washes (today's date, chosen chips), so they must read on those too.
  const both = (color: string, wash: string) => readable(readable(color, c.page), wash);
  const wash = mix(c.page, c.secondary, dark ? 0.2 : 0.16), deep = mix(c.page, c.background, dark ? 0.45 : 0.28);
  // Quiet text also sits on cards and the deeper paper, so it is checked against those as well.
  const muted = [wash, deep].reduce((m, bg) => readable(m, bg), readable(mix(c.text, c.page, 0.36), c.page));
  return {
    '--bg': c.background, '--page': c.page, '--primary': c.primary, '--secondary': c.secondary,
    '--accent': c.accent, '--text': c.text, '--border': c.border, '--button': c.button,
    '--on-button': inkOn(c.button), '--on-primary': inkOn(c.primary), '--on-accent': inkOn(c.accent), '--on-secondary': inkOn(c.secondary),
    '--primary-ink': both(c.primary, washPrimary), '--accent-ink': both(c.accent, washAccent),
    '--danger': readable('#b3372a', c.page),
    '--muted': muted,
    '--on-bg': readable(c.text, c.background), '--on-bg-muted': readable(mix(c.text, c.background, 0.25), c.background),
    '--page-deep': deep,
    '--wash': wash,
    '--wash-primary': washPrimary,
    '--wash-accent': washAccent,
    '--line': mix(c.border, c.page, 0.35),
    '--shadow': dark ? '0 0% 0%' : shadowHsl(c.text),
    '--shadow-strength': dark ? '0.5' : '0.16',
  };
}
function shadowHsl(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const h = !d ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `${Math.round(h * 60 + 360) % 360} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

/* ---------- fonts ---------- */
export interface FontDef { id: string; name: string; css: string; note?: string }
export const HEADING_FONTS: FontDef[] = [
  { id: 'fell', name: 'Fell', css: "'IM Fell DW Pica', serif", note: 'Old letterpress' },
  { id: 'goudy', name: 'Goudy', css: "'Sorts Mill Goudy', serif", note: 'Fine book type' },
  { id: 'young', name: 'Young Serif', css: "'Young Serif', serif", note: 'Warm and sturdy' },
  { id: 'newsreader', name: 'Newsreader', css: "'Newsreader Variable', serif", note: 'Quiet and literary' },
  { id: 'gloock', name: 'Gloock', css: "'Gloock', serif", note: 'High contrast' },
  { id: 'bitter', name: 'Bitter', css: "'Bitter Variable', serif", note: 'Plain and bookish' },
];
export const DIARY_FONTS: FontDef[] = [
  { id: 'aurore', name: 'Aurore', css: "'La Belle Aurore', 'Kalam', cursive", note: 'A kept letter' },
  { id: 'apple', name: 'Fountain pen', css: "'Homemade Apple', 'Kalam', cursive", note: 'Broad nib' },
  { id: 'quick', name: 'Field notes', css: "'Nothing You Could Do', 'Kalam', cursive", note: 'Light and slanted' },
  { id: 'shadows', name: 'Margin', css: "'Shadows Into Light Two', 'Kalam', cursive", note: 'Narrow and tidy' },
  { id: 'kalam', name: 'Kalam', css: "'Kalam', cursive", note: 'Ballpoint' },
  { id: 'patrick', name: 'Patrick Hand', css: "'Patrick Hand', cursive", note: 'Neat print' },
  { id: 'caveat', name: 'Caveat', css: "'Caveat Variable', cursive", note: 'Quick notes' },
  { id: 'gaegu', name: 'Gaegu', css: "'Gaegu', cursive", note: 'Soft pencil' },
  { id: 'reenie', name: 'Reenie Beanie', css: "'Reenie Beanie', cursive", note: 'Scribbled' },
  { id: 'newsreader', name: 'Newsreader', css: "'Newsreader Variable', serif", note: 'Typeset' },
];
export const UI_FONTS: FontDef[] = [
  { id: 'alegreya', name: 'Alegreya Sans', css: "'Alegreya Sans', sans-serif" },
  { id: 'figtree', name: 'Figtree', css: "'Figtree Variable', sans-serif" },
  { id: 'nunito', name: 'Nunito Sans', css: "'Nunito Sans Variable', sans-serif" },
  { id: 'system', name: 'This device', css: 'system-ui, sans-serif' },
];
export const DECOR_FONTS: FontDef[] = [
  { id: 'pacifico', name: 'Pacifico', css: "'Pacifico', cursive" },
  { id: 'limelight', name: 'Limelight', css: "'Limelight', serif" },
  { id: 'chewy', name: 'Chewy', css: "'Chewy', cursive" },
  { id: 'gloock', name: 'Gloock', css: "'Gloock', serif" },
];
export const ALL_WRITING_FONTS: FontDef[] = [...DIARY_FONTS, ...HEADING_FONTS.filter((f) => f.id !== 'newsreader'), ...DECOR_FONTS.filter((f) => f.id !== 'gloock')];
export const fontCss = (list: FontDef[], id: string | null | undefined) => (list.find((f) => f.id === id) ?? list[0]).css;

/** Handwriting faces draw small, so each gets its own size to read evenly. */
const DIARY_SIZE: Record<string, string> = { aurore: '1.42rem', apple: '1.02rem', quick: '1.14rem', shadows: '1.3rem', kalam: '1.12rem', patrick: '1.25rem', caveat: '1.5rem', gaegu: '1.3rem', reenie: '1.7rem', newsreader: '1.16rem' };
export const diarySize = (id: string | null | undefined) => DIARY_SIZE[id ?? ''] ?? '1.15rem';

export function fontVars(f: Settings['fonts']): Record<string, string> {
  return {
    '--font-heading': fontCss(HEADING_FONTS, f.heading),
    '--font-diary': fontCss(DIARY_FONTS, f.diary),
    '--diary-size': diarySize(f.diary),
    '--font-ui': fontCss(UI_FONTS, f.ui),
    '--ui-size': f.ui === 'alegreya' ? '1.0625rem' : '1rem',
    '--font-decor': fontCss(DECOR_FONTS, f.decor),
  };
}
