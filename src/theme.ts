import { MD3DarkTheme, MD3LightTheme, adaptNavigationTheme, configureFonts, useTheme, type MD3Theme } from 'react-native-paper';
import { DarkTheme as NavDark, DefaultTheme as NavLight } from 'expo-router';
import { DEFAULT_PALETTE, paletteOf, type Palette, type PaletteId } from '@/src/lib/palette';
import { SPACE } from '@/src/lib/layout';
import { font } from '@/src/typography';

/** Ritmo vertical compartido (padding de tarjeta, hueco entre bloques, holgura del FAB). */
export { SPACE };

type NavTheme = Parameters<typeof adaptNavigationTheme>[0]['reactNavigationLight'] & {};

export type AppTheme = MD3Theme & {
  colors: MD3Theme['colors'] & {
    navBar: string;
    // Tarjeta protagonista: oscura en ambos modos, con sus propios colores de contenido.
    hero: string;
    onHero: string;
    onHeroMuted: string;
    heroAccent: string;
    heroTrack: string;
    heroError: string;
    positive: string;
    negative: string;
    track: string;
  };
};

/** Tema de Paper con los colores propios ya tipados. */
export const useAppTheme = () => useTheme<AppTheme>();

/** Color semántico: positivo, negativo o neutro si el importe es 0. */
export function toneColor(n: number, colors: AppTheme['colors'], onHero = false): string {
  if (n > 0) return onHero ? colors.heroAccent : colors.positive;
  if (n < 0) return onHero ? colors.heroError : colors.negative;
  return onHero ? colors.onHero : colors.onSurface;
}

function colorsFrom(p: Palette, base: MD3Theme): AppTheme['colors'] {
  return {
    ...base.colors,
    primary: p.primary,
    onPrimary: p.onPrimary,
    primaryContainer: p.primaryContainer,
    onPrimaryContainer: p.onPrimaryContainer,
    secondary: p.secondary,
    onSecondary: p.onSecondary,
    secondaryContainer: p.secondaryContainer,
    onSecondaryContainer: p.onSecondaryContainer,
    tertiary: p.tertiary,
    onTertiary: p.onTertiary,
    tertiaryContainer: p.tertiaryContainer,
    onTertiaryContainer: p.onTertiaryContainer,
    background: p.background,
    onBackground: p.text,
    surface: p.surface,
    onSurface: p.text,
    surfaceVariant: p.secondaryContainer,
    onSurfaceVariant: p.textSecondary,
    outline: p.outline,
    outlineVariant: p.border,
    error: p.negative,
    onError: p.onError,
    errorContainer: p.errorContainer,
    onErrorContainer: p.onErrorContainer,
    inversePrimary: p.inversePrimary,
    inverseSurface: p.inverseSurface,
    inverseOnSurface: p.inverseOnSurface,
    elevation: {
      level0: 'transparent',
      level1: p.elevation[0],
      level2: p.elevation[1],
      level3: p.elevation[2],
      level4: p.elevation[3],
      level5: p.elevation[4],
    },
    navBar: p.navBar,
    hero: p.hero,
    onHero: p.onHero,
    onHeroMuted: p.onHeroMuted,
    heroAccent: p.heroAccent,
    heroTrack: p.heroTrack,
    heroError: p.heroError,
    positive: p.positive,
    negative: p.negative,
    track: p.track,
  };
}

/** Inter por variante MD3. Peso 400 en el estilo: el archivo ya trae el grosor. */
function interFonts(): MD3Theme['fonts'] {
  const config: Record<string, { fontFamily: string; fontWeight: '400' }> = {};
  for (const [key, variant] of Object.entries(MD3LightTheme.fonts)) {
    const medium = String(variant.fontWeight) === '500';
    config[key] = { fontFamily: medium ? font.medium : font.regular, fontWeight: '400' };
  }
  return configureFonts({ config }) as MD3Theme['fonts'];
}

function build(base: MD3Theme, palette: Palette, inter: boolean): AppTheme {
  return {
    ...base,
    fonts: inter ? interFonts() : base.fonts,
    colors: colorsFrom(palette, base),
  };
}

const navFonts = (inter: boolean, fallback: typeof NavLight.fonts) =>
  inter
    ? {
        regular: { fontFamily: font.regular, fontWeight: '400' as const },
        medium: { fontFamily: font.medium, fontWeight: '500' as const },
        bold: { fontFamily: font.bold, fontWeight: '700' as const },
        heavy: { fontFamily: font.bold, fontWeight: '700' as const },
      }
    : fallback;

const nav = (t: typeof NavLight, { colors }: AppTheme, inter: boolean, dark: boolean) => ({
  ...t,
  fonts: navFonts(inter, dark ? NavDark.fonts : NavLight.fonts),
  colors: { ...t.colors, card: colors.background, border: colors.outlineVariant },
});

type Resolved = { paper: AppTheme; nav: ReturnType<typeof nav> };

const cache = new Map<string, Resolved>();

/** Tema Paper + navegación para una paleta, modo y tipografía. */
export function resolveThemes(palette: PaletteId, dark: boolean, inter: boolean): Resolved {
  const key = `${palette}:${dark ? 'd' : 'l'}:${inter ? 'i' : 's'}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const light = build(MD3LightTheme, paletteOf(palette, false), inter);
  const darkTheme = build(MD3DarkTheme, paletteOf(palette, true), inter);
  const adapted = adaptNavigationTheme({
    reactNavigationLight: NavLight as unknown as NavTheme,
    reactNavigationDark: NavDark as unknown as NavTheme,
    materialLight: light,
    materialDark: darkTheme,
  });
  const paper = dark ? darkTheme : light;
  const navTheme = dark
    ? nav(adapted.DarkTheme as typeof NavLight, paper, inter, true)
    : nav(adapted.LightTheme as typeof NavLight, paper, inter, false);
  const resolved = { paper, nav: navTheme };
  cache.set(key, resolved);
  return resolved;
}

export const lightTheme: AppTheme = resolveThemes(DEFAULT_PALETTE, false, true).paper;
export const darkTheme: AppTheme = resolveThemes(DEFAULT_PALETTE, true, true).paper;
export const lightThemeSystem: AppTheme = resolveThemes(DEFAULT_PALETTE, false, false).paper;
export const darkThemeSystem: AppTheme = resolveThemes(DEFAULT_PALETTE, true, false).paper;
export const navLightTheme = resolveThemes(DEFAULT_PALETTE, false, true).nav;
export const navDarkTheme = resolveThemes(DEFAULT_PALETTE, true, true).nav;
export const navLightThemeSystem = resolveThemes(DEFAULT_PALETTE, false, false).nav;
export const navDarkThemeSystem = resolveThemes(DEFAULT_PALETTE, true, false).nav;
