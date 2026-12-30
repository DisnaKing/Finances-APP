// Ritmo vertical y recortes de listas. Puro: corre bajo `node --test`.

/** Tokens de espaciado compartidos. */
export const SPACE = {
  screen: 16,
  cardPad: 12,
  heroPad: 12,
  cardGap: 8,
  sectionTop: 14,
  sectionBottom: 6,
  rowPadV: 8,
  rowPadH: 12,
  /** FAB 56 + margen 16 + holgura para que el último ítem no quede tapado. */
  fabClearance: 88,
  scrollBottom: 24,
} as const;

export const HISTORY_PREVIEW = 3;
export const CATEGORY_PREVIEW = 5;
export const PRIMARY_CATEGORIES = 5;

/** Ancho de ventana por debajo del cual una rejilla pasa a 1 columna. */
export const NARROW_WINDOW = 360;
/** Ancho útil del contenedor (ventana menos paddings) para el mismo corte. */
export const NARROW_CONTAINER = 300;

/** Una columna si el ancho es estrecho o la letra del sistema es grande. */
export function preferSingleColumn(width: number, fontScale: number, minWidth = NARROW_WINDOW, maxScale = 1.3): boolean {
  return width < minWidth || fontScale >= maxScale;
}

/** Recorte de vista previa; si está expandido o cabe entero, devuelve la lista completa. */
export function previewSlice<T>(items: readonly T[], expanded: boolean, limit: number): T[] {
  if (expanded || items.length <= limit) return items.slice();
  return items.slice(0, limit);
}

export type MonthActivity = {
  income: number;
  spent: number;
  saved: number;
  invested: number;
  debtPaid: number;
  patrimonio?: number | null;
};

export function isEmptyMonth(row: MonthActivity): boolean {
  return (
    row.income === 0 &&
    row.spent === 0 &&
    row.saved === 0 &&
    row.invested === 0 &&
    row.debtPaid === 0 &&
    (row.patrimonio ?? 0) === 0
  );
}

/** Meses `YYYY-MM` posteriores al mes actual. */
export function isFutureMonth(monthKey: string, current: string): boolean {
  return monthKey > current;
}

/**
 * Por defecto oculta meses futuros y meses vacíos, salvo el mes actual
 * (para poder abrirlo aunque aún no tenga movimientos).
 */
export function visibleAnnualMonths<T extends MonthActivity & { id: string }>(
  rows: readonly T[],
  showHidden: boolean,
  current: string,
): T[] {
  if (showHidden) return rows.slice();
  return rows.filter((r) => r.id === current || (!isFutureMonth(r.id, current) && !isEmptyMonth(r)));
}

export function hiddenAnnualCount<T extends MonthActivity & { id: string }>(rows: readonly T[], current: string): number {
  return rows.length - visibleAnnualMonths(rows, false, current).length;
}
