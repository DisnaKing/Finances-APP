import type { TextStyle } from 'react-native';

/** Familias registradas con expo-font. Cada peso es un archivo distinto (Android no sintetiza bien el peso). */
export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const interFontMap = {
  [font.regular]: require('../assets/fonts/Inter-Regular.ttf'),
  [font.medium]: require('../assets/fonts/Inter-Medium.ttf'),
  [font.semibold]: require('../assets/fonts/Inter-SemiBold.ttf'),
  [font.bold]: require('../assets/fonts/Inter-Bold.ttf'),
};

/** Cifras de ancho fijo: importes, saldos y porcentajes alinean columnas. */
export const tabularNums: TextStyle = { fontVariant: ['tabular-nums'] };

/** Cifra protagonista en Inter Bold. `fontWeight` 400 evita el falso negrita sobre el archivo ya bold. */
export const figureText: TextStyle = {
  fontFamily: font.bold,
  fontWeight: '400',
  fontVariant: ['tabular-nums'],
};
