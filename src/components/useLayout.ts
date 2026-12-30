import { useState } from 'react';
import { PixelRatio, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { NARROW_CONTAINER, preferSingleColumn } from '@/src/lib/layout';

/** True cuando una rejilla de 2 columnas debe pasar a 1 (ancho estrecho o letra grande). */
export function useSingleColumn(): boolean {
  const { width } = useWindowDimensions();
  return preferSingleColumn(width, PixelRatio.getFontScale());
}

/** Igual que `useSingleColumn`, pero mide el ancho real del contenedor (más fiable en web). */
export function useMeasuredSingleColumn(): { single: boolean; onLayout: (e: LayoutChangeEvent) => void } {
  const windowSingle = useSingleColumn();
  const [box, setBox] = useState(0);
  const measured = box > 0 ? preferSingleColumn(box, PixelRatio.getFontScale(), NARROW_CONTAINER) : windowSingle;
  return {
    single: windowSingle || measured,
    onLayout: (e) => setBox(e.nativeEvent.layout.width),
  };
}
