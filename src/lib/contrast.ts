// Contraste WCAG 2.x. Sin imports: corre bajo `node --test`.

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** Luminancia relativa de un color `#RRGGBB`. */
export function relativeLuminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = channel((n >> 16) & 255);
  const g = channel((n >> 8) & 255);
  const b = channel(n & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relación de contraste entre dos colores `#RRGGBB` (1..21). */
export function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/** Tinta (blanco o casi negro) que más contrasta sobre `color`. */
export function inkOn(color: string, light = '#FFFFFF', dark = '#09090B'): string {
  return contrastRatio(light, color) >= contrastRatio(dark, color) ? light : dark;
}
