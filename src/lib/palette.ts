// Paletas seleccionables. Sin imports de React Native: corre bajo `node --test`.
// Los hex de referencia se conservan; si un par texto/superficie queda bajo WCAG AA,
// se ajusta el tono lo mínimo para que las 8 combinaciones pasen.

export type PaletteId = 'cobalto' | 'indigo' | 'ambar' | 'bosque';

export const DEFAULT_PALETTE: PaletteId = 'cobalto';

export const PALETTE_IDS: readonly PaletteId[] = ['cobalto', 'indigo', 'ambar', 'bosque'];

export const PALETTE_LABELS: Record<PaletteId, { label: string; a11y: string }> = {
  cobalto: { label: 'Azul Cobalto y Grafito', a11y: 'Paleta Azul Cobalto y Grafito' },
  indigo: { label: 'Índigo y Violeta', a11y: 'Paleta Índigo y Violeta' },
  ambar: { label: 'Ámbar / Dorado y Carbón', a11y: 'Paleta Ámbar, Dorado y Carbón' },
  bosque: { label: 'Verde Bosque y Arena', a11y: 'Paleta Verde Bosque y Arena' },
};

/** Valor desconocido o ausente → Azul Cobalto y Grafito. */
export function parsePalette(value: string | null | undefined): PaletteId {
  return value === 'cobalto' || value === 'indigo' || value === 'ambar' || value === 'bosque' ? value : DEFAULT_PALETTE;
}

export type Palette = {
  background: string;
  surface: string;
  border: string;
  text: string;
  textSecondary: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
  positive: string;
  negative: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;
  outline: string;
  track: string;
  inversePrimary: string;
  inverseSurface: string;
  inverseOnSurface: string;
  navBar: string;
  hero: string;
  onHero: string;
  onHeroMuted: string;
  heroAccent: string;
  heroTrack: string;
  heroError: string;
  elevation: [string, string, string, string, string];
};

type Ref = {
  bg: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  pos: string;
  neg: string;
  track: string;
};

type Mode = 'light' | 'dark';

/** Hex de la especificación, antes del ajuste mínimo de contraste. */
export const PALETTE_REFERENCE: Record<PaletteId, { light: Ref; dark: Ref }> = {
  cobalto: {
    dark: { bg: '#0E1117', card: '#161B22', border: '#262E3D', text: '#F8FAFC', muted: '#94A3B8', accent: '#3B82F6', pos: '#22C55E', neg: '#EF4444', track: '#232B38' },
    light: { bg: '#F5F7FA', card: '#FFFFFF', border: '#E2E8F0', text: '#0F172A', muted: '#64748B', accent: '#1D4ED8', pos: '#16A34A', neg: '#DC2626', track: '#E2E8F0' },
  },
  indigo: {
    dark: { bg: '#0D0B14', card: '#171424', border: '#2A2440', text: '#FAF9FF', muted: '#A59EC0', accent: '#8B5CF6', pos: '#14B8A6', neg: '#F43F5E', track: '#251F3A' },
    light: { bg: '#F7F6FB', card: '#FFFFFF', border: '#E7E4F3', text: '#161129', muted: '#6B6487', accent: '#6D28D9', pos: '#0D9488', neg: '#E11D48', track: '#E7E4F3' },
  },
  ambar: {
    dark: { bg: '#11100E', card: '#1C1A17', border: '#302C26', text: '#FAF8F5', muted: '#A8A095', accent: '#F59E0B', pos: '#22C55E', neg: '#F87171', track: '#2B2721' },
    light: { bg: '#FAF8F5', card: '#FFFFFF', border: '#EAE4DA', text: '#1C1917', muted: '#78716C', accent: '#B45309', pos: '#15803D', neg: '#DC2626', track: '#EAE4DA' },
  },
  bosque: {
    dark: { bg: '#0C1210', card: '#141F1B', border: '#22352E', text: '#F2F7F4', muted: '#92ACA0', accent: '#34D399', pos: '#34D399', neg: '#F07167', track: '#1E2F29' },
    light: { bg: '#F6F4EF', card: '#FFFFFF', border: '#E5E0D5', text: '#15221D', muted: '#617069', accent: '#1B5E4A', pos: '#15803D', neg: '#D6453A', track: '#E5E0D5' },
  },
};

const TERTIARY: Record<PaletteId, { light: string; dark: string }> = {
  cobalto: { light: '#0E7490', dark: '#22D3EE' },
  indigo: { light: '#1D4ED8', dark: '#60A5FA' },
  ambar: { light: '#1D4ED8', dark: '#60A5FA' },
  bosque: { light: '#B45309', dark: '#F59E0B' },
};

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function contrast(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function toHex(n: number): string {
  return `#${(n >>> 0).toString(16).padStart(6, '0').toUpperCase()}`;
}

function rgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: string, b: string, t: number): string {
  const A = rgb(a);
  const B = rgb(b);
  return toHex((Math.round(A[0] + (B[0] - A[0]) * t) << 16) | (Math.round(A[1] + (B[1] - A[1]) * t) << 8) | Math.round(A[2] + (B[2] - A[2]) * t));
}

/** Acerca `fg` a blanco o negro hasta que contraste `min` sobre cada fondo. */
function ensure(fg: string, backgrounds: string[], min: number, toward: string): string {
  if (backgrounds.every((bg) => contrast(fg, bg) >= min)) return fg;
  for (let i = 1; i <= 100; i++) {
    const next = mix(fg, toward, i / 100);
    if (backgrounds.every((bg) => contrast(next, bg) >= min)) return next;
  }
  return toward;
}

function onColor(bg: string, lightInk: string, darkInk: string): string {
  const light = contrast(lightInk, bg);
  const dark = contrast(darkInk, bg);
  if (light >= 4.5 && light >= dark) return lightInk;
  if (dark >= 4.5) return darkInk;
  if (light >= 4.5) return lightInk;
  return light >= dark ? lightInk : darkInk;
}

function fitAccent(accent: string, surfaces: string[], mode: Mode, darkInk: string): string {
  const towardText = mode === 'light' ? '#000000' : '#FFFFFF';
  let next = ensure(accent, surfaces, 4.5, towardText);
  const readable = (c: string) => Math.max(contrast('#FFFFFF', c), contrast(darkInk, c)) >= 4.5;
  if (readable(next) && surfaces.every((s) => contrast(next, s) >= 4.5)) return next;
  for (const toward of ['#FFFFFF', '#000000'] as const) {
    for (let i = 1; i <= 40; i++) {
      const candidate = mix(next, toward, i / 100);
      if (readable(candidate) && surfaces.every((s) => contrast(candidate, s) >= 4.5)) return candidate;
    }
  }
  return next;
}

function adjustRef(ref: Ref, mode: Mode, darkInk: string): Ref {
  const surfaces = [ref.bg, ref.card];
  const toward = mode === 'light' ? '#000000' : '#FFFFFF';
  return {
    ...ref,
    text: ensure(ref.text, surfaces, 4.5, toward),
    muted: ensure(ref.muted, surfaces, 4.5, toward),
    accent: fitAccent(ref.accent, surfaces, mode, darkInk),
    pos: ensure(ref.pos, surfaces, 4.5, toward),
    neg: ensure(ref.neg, surfaces, 4.5, toward),
  };
}

function build(ref: Ref, mode: Mode, dark: Ref, tertiaryRaw: string): Palette {
  const lightInk = '#FFFFFF';
  const darkInk = mode === 'light' ? ref.text : dark.bg;
  const tones = adjustRef(ref, mode, darkInk);
  const tert = ensure(tertiaryRaw, [tones.bg, tones.card], 4.5, mode === 'light' ? '#000000' : '#FFFFFF');
  const onPrimary = onColor(tones.accent, lightInk, darkInk);
  const primaryContainer = mode === 'light' ? mix(tones.accent, '#FFFFFF', 0.86) : mix(tones.accent, tones.card, 0.72);
  const onPrimaryContainer = ensure(
    mode === 'light' ? mix(tones.accent, '#000000', 0.35) : mix(tones.accent, '#FFFFFF', 0.72),
    [primaryContainer],
    4.5,
    mode === 'light' ? '#000000' : '#FFFFFF',
  );
  const secondary = mode === 'light' ? mix(tones.text, tones.bg, 0.25) : mix(tones.text, tones.card, 0.15);
  const secondaryContainer = mode === 'light' ? mix(tones.border, '#FFFFFF', 0.35) : mix(tones.border, tones.card, 0.25);
  const tertiaryContainer = mode === 'light' ? mix(tert, '#FFFFFF', 0.86) : mix(tert, tones.card, 0.72);
  const onTertiaryContainer = ensure(
    mode === 'light' ? mix(tert, '#000000', 0.35) : mix(tert, '#FFFFFF', 0.72),
    [tertiaryContainer],
    4.5,
    mode === 'light' ? '#000000' : '#FFFFFF',
  );
  const errorContainer = mode === 'light' ? mix(tones.neg, '#FFFFFF', 0.88) : mix(tones.neg, tones.card, 0.7);
  const onErrorContainer = ensure(
    mode === 'light' ? mix(tones.neg, '#000000', 0.4) : mix(tones.neg, '#FFFFFF', 0.7),
    [errorContainer],
    4.5,
    mode === 'light' ? '#000000' : '#FFFFFF',
  );
  const elevation: Palette['elevation'] =
    mode === 'light'
      ? [tones.card, tones.card, tones.card, tones.card, tones.card]
      : [
          tones.card,
          mix(tones.card, tones.border, 0.35),
          mix(tones.card, tones.border, 0.55),
          mix(tones.card, tones.border, 0.75),
          tones.border,
        ];

  return {
    background: tones.bg,
    surface: tones.card,
    border: tones.border,
    text: tones.text,
    textSecondary: tones.muted,
    primary: tones.accent,
    onPrimary,
    primaryContainer,
    onPrimaryContainer,
    secondary,
    onSecondary: onColor(secondary, lightInk, darkInk),
    secondaryContainer,
    onSecondaryContainer: ensure(tones.text, [secondaryContainer], 4.5, mode === 'light' ? '#000000' : '#FFFFFF'),
    tertiary: tert,
    onTertiary: onColor(tert, lightInk, darkInk),
    tertiaryContainer,
    onTertiaryContainer,
    positive: tones.pos,
    negative: tones.neg,
    onError: onColor(tones.neg, lightInk, darkInk),
    errorContainer,
    onErrorContainer,
    outline: tones.muted,
    track: tones.track,
    inversePrimary: '',
    inverseSurface: '',
    inverseOnSurface: '',
    navBar: tones.card,
    hero: dark.card,
    onHero: dark.text,
    onHeroMuted: dark.muted,
    heroAccent: dark.pos,
    heroTrack: dark.track,
    heroError: dark.neg,
    elevation,
  };
}

function pair(id: PaletteId): { light: Palette; dark: Palette } {
  const raw = PALETTE_REFERENCE[id];
  const darkInk = raw.dark.bg;
  const darkRef = adjustRef(raw.dark, 'dark', darkInk);
  const light = build(raw.light, 'light', darkRef, TERTIARY[id].light);
  const dark = build(raw.dark, 'dark', darkRef, TERTIARY[id].dark);
  light.inversePrimary = dark.primary;
  dark.inversePrimary = light.primary;
  light.inverseSurface = dark.surface;
  dark.inverseSurface = light.surface;
  light.inverseOnSurface = dark.text;
  dark.inverseOnSurface = light.text;
  return { light, dark };
}

export const PALETTES: Record<PaletteId, { light: Palette; dark: Palette }> = {
  cobalto: pair('cobalto'),
  indigo: pair('indigo'),
  ambar: pair('ambar'),
  bosque: pair('bosque'),
};

export function paletteOf(id: PaletteId, dark: boolean): Palette {
  return dark ? PALETTES[id].dark : PALETTES[id].light;
}

/** Muestras del selector: fondo/tarjeta, acento, positivo y negativo del modo activo. */
export function paletteSwatches(id: PaletteId, dark: boolean): [string, string, string, string] {
  const p = paletteOf(id, dark);
  return [p.background, p.primary, p.positive, p.negative];
}

/** Oscuro por defecto (Azul Cobalto y Grafito). */
export const darkPalette: Palette = PALETTES.cobalto.dark;
/** Claro por defecto (Azul Cobalto y Grafito). */
export const lightPalette: Palette = PALETTES.cobalto.light;

/** Pares de texto que deben cumplir WCAG AA (4,5:1) en cada modo. */
export function textContrastPairs(p: Palette): [string, string, string][] {
  return [
    ['texto / fondo', p.text, p.background],
    ['texto / tarjeta', p.text, p.surface],
    ['secundario / fondo', p.textSecondary, p.background],
    ['secundario / tarjeta', p.textSecondary, p.surface],
    ['primario / fondo', p.primary, p.background],
    ['primario / tarjeta', p.primary, p.surface],
    ['positivo / fondo', p.positive, p.background],
    ['positivo / tarjeta', p.positive, p.surface],
    ['negativo / fondo', p.negative, p.background],
    ['negativo / tarjeta', p.negative, p.surface],
    ['onPrimary / primary', p.onPrimary, p.primary],
    ['onPrimaryContainer / primaryContainer', p.onPrimaryContainer, p.primaryContainer],
    ['onError / error', p.onError, p.negative],
    ['onErrorContainer / errorContainer', p.onErrorContainer, p.errorContainer],
    ['onSecondary / secondary', p.onSecondary, p.secondary],
    ['onSecondaryContainer / secondaryContainer', p.onSecondaryContainer, p.secondaryContainer],
    ['onTertiary / tertiary', p.onTertiary, p.tertiary],
    ['onTertiaryContainer / tertiaryContainer', p.onTertiaryContainer, p.tertiaryContainer],
    ['onHero / hero', p.onHero, p.hero],
    ['onHeroMuted / hero', p.onHeroMuted, p.hero],
    ['heroAccent / hero', p.heroAccent, p.hero],
    ['heroError / hero', p.heroError, p.hero],
    ['tertiary / fondo', p.tertiary, p.background],
    ['tertiary / tarjeta', p.tertiary, p.surface],
  ];
}

/** Pares de gráficos e iconos: WCAG AA 3:1. */
export function uiContrastPairs(p: Palette): [string, string, string][] {
  return [
    ['acento / fondo', p.primary, p.background],
    ['acento / tarjeta', p.primary, p.surface],
    ['positivo / fondo', p.positive, p.background],
    ['positivo / tarjeta', p.positive, p.surface],
    ['negativo / fondo', p.negative, p.background],
    ['negativo / tarjeta', p.negative, p.surface],
    ['tertiary / fondo', p.tertiary, p.background],
    ['tertiary / tarjeta', p.tertiary, p.surface],
  ];
}
