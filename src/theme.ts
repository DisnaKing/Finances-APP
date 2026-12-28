import { MD3DarkTheme, MD3LightTheme, adaptNavigationTheme, configureFonts, useTheme, type MD3Theme } from 'react-native-paper';
import { DarkTheme as NavDark, DefaultTheme as NavLight } from 'expo-router';
import { darkPalette, lightPalette, type Palette } from '@/src/lib/palette';
import { font } from '@/src/typography';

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

export const lightTheme: AppTheme = build(MD3LightTheme, lightPalette, true);
export const darkTheme: AppTheme = build(MD3DarkTheme, darkPalette, true);
export const lightThemeSystem: AppTheme = build(MD3LightTheme, lightPalette, false);
export const darkThemeSystem: AppTheme = build(MD3DarkTheme, darkPalette, false);

const adapted = adaptNavigationTheme({
  reactNavigationLight: NavLight as unknown as NavTheme,
  reactNavigationDark: NavDark as unknown as NavTheme,
  materialLight: lightTheme,
  materialDark: darkTheme,
});

const navFonts = (inter: boolean, fallback: typeof NavLight.fonts) =>
  inter
    ? {
        regular: { fontFamily: font.regular, fontWeight: '400' as const },
        medium: { fontFamily: font.medium, fontWeight: '500' as const },
        bold: { fontFamily: font.bold, fontWeight: '700' as const },
        heavy: { fontFamily: font.bold, fontWeight: '700' as const },
      }
    : fallback;

const nav = (t: typeof adapted.LightTheme, { colors }: AppTheme) => ({
  ...t,
  colors: { ...t.colors, card: colors.background, border: colors.outlineVariant },
});

export const navLightTheme = { ...nav(adapted.LightTheme, lightTheme), fonts: navFonts(true, NavLight.fonts) };
export const navDarkTheme = { ...nav(adapted.DarkTheme, darkTheme), fonts: navFonts(true, NavDark.fonts) };
export const navLightThemeSystem = { ...nav(adapted.LightTheme, lightThemeSystem), fonts: navFonts(false, NavLight.fonts) };
export const navDarkThemeSystem = { ...nav(adapted.DarkTheme, darkThemeSystem), fonts: navFonts(false, NavDark.fonts) };
