// Helpers de navegación y FAB. Sin imports de React Native: corre bajo `node --test`.

export const MAIN_TABS = ['index', 'mes', 'patrimonio', 'deudas', 'totales'] as const;
export type MainTab = (typeof MAIN_TABS)[number];

export type PatrimonioVista = 'ahorro' | 'inversion';

export const TAB_LABELS: Record<MainTab, string> = {
  index: 'Inicio',
  mes: 'Mes',
  patrimonio: 'Patrimonio',
  deudas: 'Deudas',
  totales: 'Totales',
};

/** Interpreta `?vista=` de Patrimonio. Cualquier valor distinto de inversion cae en ahorro. */
export function parsePatrimonioVista(value: unknown): PatrimonioVista {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'inversion' ? 'inversion' : 'ahorro';
}

export type FabMode = 'expense' | 'menu' | 'hidden';

/** El FAB de Totales se oculta: no hay alta directa y taparía el gráfico y las tablas. */
export function fabModeForTab(tab: string): FabMode {
  if (tab === 'index' || tab === 'mes') return 'expense';
  if (tab === 'patrimonio' || tab === 'deudas') return 'menu';
  return 'hidden';
}

export type LegacyRedirect = { pathname: '/patrimonio'; params: { vista: PatrimonioVista } };

/** Rutas antiguas de Ahorro e Inversión → Patrimonio con la subpestaña correspondiente. */
export function legacyPathRedirect(path: string): LegacyRedirect | null {
  const clean = path.replace(/\/+$/, '') || '/';
  if (clean === '/ahorro' || clean === 'ahorro') return { pathname: '/patrimonio', params: { vista: 'ahorro' } };
  if (clean === '/inversion' || clean === 'inversion') return { pathname: '/patrimonio', params: { vista: 'inversion' } };
  return null;
}

export type FabIntent = { kind: 'create' } | { kind: 'menu'; canContribute: boolean };

/**
 * Sin elementos: el FAB crea directamente.
 * Con elementos: menú para aportar/pagar (si hay alguno elegible) o crear otro.
 */
export function fabIntent(itemCount: number, contributeCount = itemCount): FabIntent {
  if (itemCount <= 0) return { kind: 'create' };
  return { kind: 'menu', canContribute: contributeCount > 0 };
}

export type PickResult<T> = { mode: 'none' } | { mode: 'single'; item: T } | { mode: 'pick'; items: T[] };

/** Un solo destino: se abre el diálogo. Varios: hay que elegir. */
export function pickOrSingle<T>(items: T[]): PickResult<T> {
  if (items.length === 0) return { mode: 'none' };
  if (items.length === 1) return { mode: 'single', item: items[0] };
  return { mode: 'pick', items };
}
