import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contrastRatio, inkOn } from '../src/lib/contrast.ts';
import {
  CHART_PATRIMONIO,
  ICON_CHOICES,
  MONTH_BLOCKS,
  SEEDED_CATEGORIES,
  categoryAppearance,
  groupExpenses,
  validHex,
  validIcon,
  withCategoryDefaults,
} from '../src/lib/categoryStyle.ts';
import { validateBackup } from '../src/lib/importXlsx.ts';
import { PALETTE_IDS, PALETTES } from '../src/lib/palette.ts';

const SURFACES = PALETTE_IDS.flatMap((id) => [
  PALETTES[id].light.background,
  PALETTES[id].light.surface,
  PALETTES[id].dark.background,
  PALETTES[id].dark.surface,
]);

test('schema v9: color e icono de categoría, idempotente por versión', () => {
  const schema = readFileSync(new URL('../src/db/schema.ts', import.meta.url), 'utf8');
  assert.match(schema, /LATEST = 10/);
  assert.match(schema, /if \(v < 9\)/);
  assert.match(schema, /ALTER TABLE category ADD COLUMN color TEXT/);
  assert.match(schema, /ALTER TABLE category ADD COLUMN icon TEXT/);
  assert.equal(schema.match(/if \(v < 9\)/g)?.length, 1);
});

test('la semilla cubre las 12 categorías del Excel, con icono y color únicos', () => {
  assert.equal(SEEDED_CATEGORIES.length, 12);
  assert.deepEqual(
    SEEDED_CATEGORIES.map((c) => c.name),
    [
      'Mercado', 'Transporte', 'Restaurante', 'Entretenimiento', 'Salud', 'Cuidado personal',
      'Hogar', 'Compras', 'Educación', 'Vacaciones', 'Mascotas', 'Otros',
    ],
  );
  assert.equal(new Set(SEEDED_CATEGORIES.map((c) => c.color)).size, 12);
  assert.equal(new Set(SEEDED_CATEGORIES.map((c) => c.icon)).size, 12);
  for (const c of SEEDED_CATEGORIES) assert.ok(ICON_CHOICES.some((i) => i.icon === c.icon), c.icon);
});

test('colores de categoría, bloques y gráfico: WCAG en claro y oscuro', () => {
  const colors = [
    ...SEEDED_CATEGORIES.map((c) => c.color),
    ...MONTH_BLOCKS.map((b) => b.color),
    CHART_PATRIMONIO,
  ];
  for (const color of colors) {
    const ink = inkOn(color);
    const text = contrastRatio(ink, color);
    assert.ok(text >= 4.5, `tinta ${ink} sobre ${color} = ${text.toFixed(2)}`);
    for (const bg of SURFACES) {
      const ui = contrastRatio(color, bg);
      assert.ok(ui >= 3, `${color} sobre ${bg} = ${ui.toFixed(2)}`);
    }
  }
});

test('categoryAppearance: semilla por nombre, respeta un valor válido y cubre copias antiguas', () => {
  assert.deepEqual(categoryAppearance({ name: 'Mercado' }), { color: '#15803D', icon: 'cart-outline' });
  assert.deepEqual(categoryAppearance({ name: '  educación ' }), { color: '#4D7C0F', icon: 'school' });
  assert.deepEqual(categoryAppearance({ name: 'Mercado', color: '#0f766e', icon: 'PAW' }), {
    color: '#0F766E',
    icon: 'paw',
  });
  assert.equal(categoryAppearance({ name: 'Mercado', color: 'verde', icon: '' }).color, '#15803D');
  assert.equal(categoryAppearance({ name: 'Mercado', icon: 'no icon' }).icon, 'cart-outline');
  const custom = categoryAppearance({ name: 'Café', sort: 1 });
  assert.equal(custom.color, SEEDED_CATEGORIES[1].color);
  assert.equal(custom.icon, SEEDED_CATEGORIES[1].icon);
  assert.equal(validHex('#aabbcc'), '#AABBCC');
  assert.equal(validHex('aabbcc'), null);
  assert.equal(validIcon('face-man'), 'face-man');
  assert.equal(validIcon('../x'), null);
});

test('copias JSON antiguas sin color ni icono siguen siendo válidas y se rellenan', () => {
  const old = {
    app: 'mny',
    schema: 8,
    tables: {
      category: [{ id: 1, name: 'Mercado', kind: 'needs', sort: 1 }, { id: 2, name: 'Café', kind: 'needs', sort: 2 }],
    },
  };
  assert.doesNotThrow(() => validateBackup(old, ['category'], 10));
  const [mercado, cafe] = old.tables.category.map((row) => withCategoryDefaults(row));
  assert.equal(mercado.color, '#15803D');
  assert.equal(mercado.icon, 'cart-outline');
  assert.equal(mercado.id, 1);
  assert.equal(cafe.color, SEEDED_CATEGORIES[2].color);
  const kept = withCategoryDefaults({ id: 3, name: 'Mercado', color: '#377FBE', icon: 'bus', sort: 1 });
  assert.equal(kept.color, '#377FBE');
  assert.equal(kept.icon, 'bus');
});

test('groupExpenses suma por categoría y ordena por importe', () => {
  const rows = groupExpenses([
    { amount: 100, category_id: 1, category_name: 'Mercado', category_color: null, category_icon: null },
    { amount: 50, category_id: 1, category_name: 'Mercado', category_color: '#15803D', category_icon: 'cart-outline' },
    { amount: 400, category_id: null, category_name: null, category_color: null, category_icon: null },
    { amount: 0, category_id: 3, category_name: 'Salud', category_color: null, category_icon: null },
  ]);
  assert.deepEqual(rows.map((r) => [r.name, r.amount]), [
    ['Sin categoría', 400],
    ['Mercado', 150],
  ]);
  assert.equal(rows[1].color, '#15803D');
  assert.equal(rows[1].icon, 'cart-outline');
});
