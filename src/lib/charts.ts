// Geometría de los gráficos de Totales. Puro: corre bajo `node --test`.

export const CHART_HEIGHT = 108;

/** Alto de una barra. Los valores negativos se dibujan hacia arriba (el signo va en el texto). 0 → sin barra. */
export function barHeight(value: number, max: number, height = CHART_HEIGHT): number {
  const v = Math.abs(value);
  if (!(v > 0) || !(max > 0) || !(height > 0)) return 0;
  return Math.min(height, Math.max(4, Math.round((v / max) * height)));
}

/** Máximo absoluto de la serie. Sin datos → 1 para no dividir por cero. */
export function axisMax(values: Array<number | null | undefined>): number {
  let m = 0;
  for (const v of values) if (typeof v === 'number' && Number.isFinite(v)) m = Math.max(m, Math.abs(v));
  return m > 0 ? m : 1;
}

/** Índice inicial: el preferido si cae dentro; si no, el último. */
export function defaultPointIndex(length: number, prefer: number | null): number {
  if (length <= 0) return 0;
  if (prefer !== null && prefer >= 0 && prefer < length) return prefer;
  return length - 1;
}

/** Parte de un importe sobre un total, acotada a 0..1. */
export function shareOf(part: number, total: number): number {
  if (!(total > 0) || !Number.isFinite(part)) return 0;
  return Math.max(0, Math.min(1, part / total));
}
