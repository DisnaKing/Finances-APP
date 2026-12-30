// Color e icono de cada categoría. Puro: corre bajo `node --test`.
// El color es el fondo de la insignia; el icono usa `inkOn` (nunca el color como único texto).

export type CategoryLook = { color: string; icon: string; colorName: string };
export type SeedCategory = CategoryLook & { name: string };

/** Semilla del Excel, en el mismo orden que `schema.ts`. Cada color aguanta contraste en claro y oscuro. */
export const SEEDED_CATEGORIES: readonly SeedCategory[] = [
  { name: 'Mercado', color: '#15803D', icon: 'cart-outline', colorName: 'Verde' },
  { name: 'Transporte', color: '#377FBE', icon: 'bus', colorName: 'Azul' },
  { name: 'Restaurante', color: '#C2410C', icon: 'silverware-fork-knife', colorName: 'Naranja' },
  { name: 'Entretenimiento', color: '#A019E3', icon: 'movie-open', colorName: 'Violeta' },
  { name: 'Salud', color: '#0F766E', icon: 'medical-bag', colorName: 'Verde azulado' },
  { name: 'Cuidado personal', color: '#E2129D', icon: 'spa', colorName: 'Rosa' },
  { name: 'Hogar', color: '#B45309', icon: 'home-outline', colorName: 'Ámbar' },
  { name: 'Compras', color: '#0E7490', icon: 'shopping', colorName: 'Cian' },
  { name: 'Educación', color: '#4D7C0F', icon: 'school', colorName: 'Lima' },
  { name: 'Vacaciones', color: '#0B6EA4', icon: 'airplane', colorName: 'Azul cielo' },
  { name: 'Mascotas', color: '#A16207', icon: 'paw', colorName: 'Dorado' },
  { name: 'Otros', color: '#E22E12', icon: 'tag-outline', colorName: 'Rojo' },
];

/** Bloques del desglose de Inicio (no son categorías de gasto). */
export const MONTH_BLOCKS = [
  { key: 'billsSpent', label: 'Facturas', icon: 'file-document-outline', color: '#377FBE' },
  { key: 'expensesSpent', label: 'Gastos', icon: 'cash', color: '#C2410C' },
  { key: 'saved', label: 'Ahorros', icon: 'piggy-bank', color: '#15803D' },
  { key: 'invested', label: 'Inversión', icon: 'chart-line', color: '#A019E3' },
  { key: 'debtPaid', label: 'Deuda', icon: 'credit-card-outline', color: '#E22E12' },
] as const;

/** Serie «patrimonio a coste» del gráfico. Distinta del primario (verde) y del terciario (azul). */
export const CHART_PATRIMONIO = '#0F766E';

export const ICON_CHOICES: readonly { icon: string; label: string }[] = [
  { icon: 'cart-outline', label: 'Compra' },
  { icon: 'bus', label: 'Transporte' },
  { icon: 'silverware-fork-knife', label: 'Comida' },
  { icon: 'movie-open', label: 'Ocio' },
  { icon: 'medical-bag', label: 'Salud' },
  { icon: 'spa', label: 'Cuidado' },
  { icon: 'home-outline', label: 'Hogar' },
  { icon: 'shopping', label: 'Compras' },
  { icon: 'school', label: 'Estudios' },
  { icon: 'airplane', label: 'Viaje' },
  { icon: 'paw', label: 'Mascota' },
  { icon: 'tag-outline', label: 'Etiqueta' },
  { icon: 'cash', label: 'Dinero' },
  { icon: 'heart-outline', label: 'Corazón' },
  { icon: 'tshirt-crew', label: 'Ropa' },
  { icon: 'coffee', label: 'Café' },
  { icon: 'gift', label: 'Regalo' },
  { icon: 'dumbbell', label: 'Deporte' },
  { icon: 'car', label: 'Coche' },
  { icon: 'lightning-bolt', label: 'Suministros' },
  { icon: 'phone', label: 'Teléfono' },
  { icon: 'baby-carriage', label: 'Infancia' },
];

const HEX = /^#[0-9A-Fa-f]{6}$/;
const ICON = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const BY_NAME = new Map(SEEDED_CATEGORIES.map((c) => [fold(c.name), c]));

/** `#rrggbb` → `#RRGGBB`; cualquier otra cosa → null. */
export function validHex(v: unknown): string | null {
  if (typeof v !== 'string' || !HEX.test(v.trim())) return null;
  return v.trim().toUpperCase();
}

/** Nombre de icono (Material Community). Vacío o raro → null. No exige que esté en el selector. */
export function validIcon(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  if (!ICON.test(s) || s.length > 48) return null;
  return s;
}

/**
 * Apariencia a mostrar o a guardar. Un color o icono válido de la copia se respeta;
 * si falta o no vale, se usa la semilla por nombre y, si el nombre es nuevo, la paleta según `sort`.
 */
export function categoryAppearance(input: {
  name?: string | null;
  color?: unknown;
  icon?: unknown;
  sort?: unknown;
}): { color: string; icon: string } {
  const name = input.name?.trim() ?? '';
  if (!name) {
    const otros = BY_NAME.get('otros') ?? SEEDED_CATEGORIES[SEEDED_CATEGORIES.length - 1];
    return { color: validHex(input.color) ?? otros.color, icon: validIcon(input.icon) ?? 'tag-outline' };
  }
  const named = BY_NAME.get(fold(name));
  const sortN = typeof input.sort === 'number' && Number.isFinite(input.sort) ? Math.abs(Math.trunc(input.sort)) : 0;
  const fallback = SEEDED_CATEGORIES[sortN % SEEDED_CATEGORIES.length] ?? SEEDED_CATEGORIES[0];
  const base = named ?? fallback;
  return { color: validHex(input.color) ?? base.color, icon: validIcon(input.icon) ?? base.icon };
}

/** Fila de categoría de una copia JSON: rellena color e icono sin perder el resto de columnas. */
export function withCategoryDefaults<T extends { name?: unknown; color?: unknown; icon?: unknown; sort?: unknown }>(
  row: T,
): T & { color: string; icon: string } {
  const look = categoryAppearance({
    name: typeof row.name === 'string' ? row.name : '',
    color: row.color,
    icon: row.icon,
    sort: typeof row.sort === 'number' ? row.sort : undefined,
  });
  return { ...row, color: look.color, icon: look.icon };
}

export type ExpenseGroup = { id: number | null; name: string; amount: number; color: string; icon: string };

/** Gastos del mes agrupados por categoría, de mayor a menor importe. */
export function groupExpenses(
  rows: {
    amount: number;
    category_id: number | null;
    category_name: string | null;
    category_color: string | null;
    category_icon: string | null;
  }[],
): ExpenseGroup[] {
  const map = new Map<string, ExpenseGroup>();
  for (const e of rows) {
    const key = e.category_id == null ? 'none' : String(e.category_id);
    const look = categoryAppearance({
      name: e.category_name ?? '',
      color: e.category_color,
      icon: e.category_icon,
      sort: e.category_id ?? 0,
    });
    const cur = map.get(key);
    if (cur) cur.amount += e.amount;
    else map.set(key, { id: e.category_id, name: e.category_name ?? 'Sin categoría', amount: e.amount, ...look });
  }
  return [...map.values()]
    .filter((x) => x.amount !== 0)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'es'));
}
