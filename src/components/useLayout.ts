import { PixelRatio, useWindowDimensions } from 'react-native';
import { preferSingleColumn } from '@/src/lib/layout';

/** True cuando una rejilla de 2 columnas debe pasar a 1 (ancho estrecho o letra grande). */
export function useSingleColumn(): boolean {
  const { width } = useWindowDimensions();
  return preferSingleColumn(width, PixelRatio.getFontScale());
}
