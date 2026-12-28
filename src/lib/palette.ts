// Paleta Fintech de alto contraste. Sin imports de React Native: corre bajo `node --test`.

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

/** Oscuro: fondo casi negro, tarjetas un punto más claras, texto casi blanco. */
export const darkPalette: Palette = {
  background: '#09090B',
  surface: '#141418',
  border: '#27272A',
  text: '#FAFAFA',
  textSecondary: '#A1A1AA',
  primary: '#3DDC97',
  onPrimary: '#062117',
  primaryContainer: '#0F3D2A',
  onPrimaryContainer: '#B6F5D4',
  secondary: '#D4D4D8',
  onSecondary: '#18181B',
  secondaryContainer: '#27272A',
  onSecondaryContainer: '#FAFAFA',
  tertiary: '#60A5FA',
  onTertiary: '#082F49',
  tertiaryContainer: '#1E3A5F',
  onTertiaryContainer: '#DBEAFE',
  positive: '#3DDC97',
  negative: '#FF8A7A',
  onError: '#3B0C08',
  errorContainer: '#4A1814',
  onErrorContainer: '#FFD5CF',
  outline: '#A1A1AA',
  inversePrimary: '#15803D',
  inverseSurface: '#F8F9FA',
  inverseOnSurface: '#09090B',
  navBar: '#141418',
  hero: '#141418',
  onHero: '#FAFAFA',
  onHeroMuted: '#A1A1AA',
  heroAccent: '#3DDC97',
  heroTrack: '#3F3F46',
  heroError: '#FF8A7A',
  elevation: ['#141418', '#19191E', '#1E1E24', '#222228', '#27272A'],
};

/** Claro: fondo gris frío, tarjetas blancas, texto casi negro. */
export const lightPalette: Palette = {
  background: '#F8F9FA',
  surface: '#FFFFFF',
  border: '#E4E4E7',
  text: '#09090B',
  textSecondary: '#52525B',
  primary: '#15803D',
  onPrimary: '#FFFFFF',
  primaryContainer: '#DCFCE7',
  onPrimaryContainer: '#14532D',
  secondary: '#3F3F46',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#F4F4F5',
  onSecondaryContainer: '#18181B',
  tertiary: '#1D4ED8',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#DBEAFE',
  onTertiaryContainer: '#1E3A8A',
  positive: '#15803D',
  negative: '#C2413A',
  onError: '#FFFFFF',
  errorContainer: '#FDE8E6',
  onErrorContainer: '#7F1D1D',
  outline: '#52525B',
  inversePrimary: '#3DDC97',
  inverseSurface: '#141418',
  inverseOnSurface: '#FAFAFA',
  navBar: '#FFFFFF',
  hero: '#09090B',
  onHero: '#FAFAFA',
  onHeroMuted: '#A1A1AA',
  heroAccent: '#3DDC97',
  heroTrack: '#3F3F46',
  heroError: '#FF8A7A',
  elevation: ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF'],
};

/** Pares de texto que deben cumplir WCAG AA (4,5:1) en cada modo. */
export function textContrastPairs(p: Palette): [string, string, string][] {
  return [
    ['texto / fondo', p.text, p.background],
    ['texto / tarjeta', p.text, p.surface],
    ['secundario / fondo', p.textSecondary, p.background],
    ['secundario / tarjeta', p.textSecondary, p.surface],
    ['positivo / fondo', p.positive, p.background],
    ['positivo / tarjeta', p.positive, p.surface],
    ['negativo / fondo', p.negative, p.background],
    ['negativo / tarjeta', p.negative, p.surface],
    ['onPrimary / primary', p.onPrimary, p.primary],
    ['onPrimaryContainer / primaryContainer', p.onPrimaryContainer, p.primaryContainer],
    ['onError / error', p.onError, p.negative],
    ['onErrorContainer / errorContainer', p.onErrorContainer, p.errorContainer],
    ['onSecondary / secondary', p.onSecondary, p.secondary],
    ['onTertiary / tertiary', p.onTertiary, p.tertiary],
    ['onHero / hero', p.onHero, p.hero],
    ['onHeroMuted / hero', p.onHeroMuted, p.hero],
    ['heroAccent / hero', p.heroAccent, p.hero],
    ['heroError / hero', p.heroError, p.hero],
    ['tertiary / fondo', p.tertiary, p.background],
  ];
}
