import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  avgBuyPrice,
  autoValue,
  contribUnits,
  contribUnpriced,
  investmentCostOnly,
  investmentCurrentValue,
  investmentTotalUnits,
  investmentsTotal,
  patrimonioTotal,
  priceFromUnits,
  unitsFor,
} from '../src/lib/calc.ts';
import { formatUnits, parseUnits, unitsToInput } from '../src/lib/money.ts';
import { validateBackup } from '../src/lib/importXlsx.ts';
import { DatabaseSync } from 'node:sqlite';

test('parseUnits: coma o punto, hasta muchos decimales', () => {
  assert.equal(parseUnits('2,34812'), 2.34812);
  assert.equal(parseUnits('2.34812'), 2.34812);
  assert.equal(parseUnits('0,000001'), 0.000001);
  assert.equal(parseUnits('10'), 10);
  assert.equal(parseUnits(''), null);
  assert.equal(parseUnits('abc'), null);
  assert.equal(parseUnits('-1'), null);
  assert.equal(unitsToInput(2.34812), '2,34812');
  assert.equal(parseUnits(unitsToInput(2.34812)), 2.34812);
  assert.equal(formatUnits(2.34812), '2,34812');
});

test('contribUnits: unidades exactas ganan al precio; si no, importe/precio', () => {
  assert.equal(contribUnits({ amount: 10000, price: 2500, units: 3.5 }), 3.5);
  assert.equal(contribUnits({ amount: 10000, price: 2500, units: null }), 4);
  assert.equal(contribUnits({ amount: 10000, price: null, units: 2.34812 }), 2.34812);
  assert.equal(contribUnits({ amount: 10000, price: null, units: null }), null);
  assert.equal(contribUnits({ amount: 10000, price: 0, units: 0 }), null);
  assert.equal(contribUnpriced({ amount: 10000, price: null, units: null }), true);
  assert.equal(contribUnpriced({ amount: 10000, price: null, units: 1.2 }), false);
  assert.equal(priceFromUnits(10000, 2.5), 4000);
});

test('aportación con unidades exactas: no deriva de un precio redondeado', () => {
  // 100 € y 2,34812 uds. amount/price redondeado no recupera 2,34812.
  const units = 2.34812;
  const price = priceFromUnits(10000, units)!;
  assert.notEqual(unitsFor(10000, price), units);
  assert.equal(contribUnits({ amount: 10000, price, units }), units);
});

test('compatibilidad: aportación solo con precio sigue usando importe/precio', () => {
  assert.equal(contribUnits({ amount: 10000, price: 2500 }), 4);
  assert.equal(avgBuyPrice([{ amount: 10000, price: 2500 }, { amount: 10000, price: 5000 }]), 3333);
});

test('avgBuyPrice: unidades exactas e inicial + initial_units', () => {
  // 100 € / 2,5 uds = 40 €
  assert.equal(avgBuyPrice([{ amount: 10000, price: null, units: 2.5 }]), 4000);
  // inicial 50 € / 2 uds + aportación 100 € / 2,5 uds → 150 € / 4,5 uds = 33,33 €
  assert.equal(
    avgBuyPrice([{ amount: 10000, price: 4000, units: 2.5 }], { amount: 5000, units: 2 }),
    3333,
  );
  // sin unidades iniciales, el inicial no entra en el precio medio
  assert.equal(avgBuyPrice([{ amount: 10000, price: 2500 }], { amount: 5000, units: null }), 2500);
});

test('autoValue: initial_units se valoran a mercado y el inicial no cuenta a coste', () => {
  // 2 uds iniciales + 4 de aportaciones = 6 × 50 € = 300 €; inicial 10 € no se suma
  assert.equal(autoValue({ initial: 1000, initial_units: 2, unpriced: 0, units: 4 }, 5000), 30000);
  // sin initial_units, el inicial sigue a coste (comportamiento anterior)
  assert.equal(autoValue({ initial: 1000, unpriced: 500, units: 4 }, 5000), 20000 + 1500);
  assert.equal(investmentCostOnly({ initial: 1000, initial_units: 2, unpriced: 500 }), 500);
  assert.equal(investmentCostOnly({ initial: 1000, initial_units: null, unpriced: 500 }), 1500);
  assert.equal(investmentTotalUnits({ units: 4, initial_units: 2.34812 }), 6.34812);
});

test('investmentCurrentValue: ticker usa unidades exactas de aportaciones e iniciales', () => {
  const inv = {
    ticker: 'VWCE',
    quote_cents: 10000,
    initial: 20000,
    initial_units: 1.5,
    unpriced: 0,
    units: 2.34812,
    current_value: 0,
    value_date: null as string | null,
    contrib: 25000,
    contrib_after: 0,
  };
  // (1,5 + 2,34812) × 100 € = 384,812 € → 38481 céntimos
  assert.equal(investmentCurrentValue(inv), Math.round(3.84812 * 10000));
});

test('Patrimonio total refleja investmentCurrentValue con unidades exactas', () => {
  const investments = investmentsTotal([
    {
      ticker: 'NVDA',
      quote_cents: 5000,
      initial: 10000,
      initial_units: 2,
      unpriced: 0,
      units: 1,
      current_value: 0,
      value_date: null,
      contrib: 5000,
      contrib_after: 0,
    },
  ]);
  // 3 uds × 50 € = 150 € (el inicial 100 € no se suma a coste)
  assert.equal(investments, 15000);
  assert.equal(patrimonioTotal(0, investments, 0), 15000);
  // sin unidades iniciales el mismo activo valdría 1×50 € + 100 € a coste = 150 € también aquí;
  // con cotización distinta se nota: 3 × 40 € = 120 € frente a 40 € + 100 € = 140 €
  const withUnits = investmentCurrentValue({
    ticker: 'NVDA', quote_cents: 4000, initial: 10000, initial_units: 2, unpriced: 0, units: 1,
    current_value: 0, value_date: null, contrib: 5000, contrib_after: 0,
  });
  const atCost = investmentCurrentValue({
    ticker: 'NVDA', quote_cents: 4000, initial: 10000, initial_units: null, unpriced: 0, units: 1,
    current_value: 0, value_date: null, contrib: 5000, contrib_after: 0,
  });
  assert.equal(withUnits, 12000);
  assert.equal(atCost, 14000);
  assert.equal(patrimonioTotal(2000, withUnits, 3000), 17000);
});

const TABLES = ['settings', 'investment', 'contribution'] as const;

test('validateBackup: units e initial_units REAL; copia antigua sin esos campos', () => {
  const neu = {
    app: 'mny',
    schema: 7,
    tables: {
      settings: [{ key: 'currency', value: '€' }],
      investment: [{ id: 1, name: 'ETF', initial: 10000, initial_units: 2.34812 }],
      contribution: [{ id: 1, date: '2026-01-02', kind: 'investment', target_id: 1, amount: 5000, price: 2100, units: 2.38095 }],
    },
  };
  assert.doesNotThrow(() => validateBackup(neu, TABLES, 7));
  const old = {
    app: 'mny',
    schema: 6,
    tables: {
      settings: [{ key: 'currency', value: '€' }],
      investment: [{ id: 1, name: 'ETF', initial: 10000 }],
      contribution: [{ id: 1, date: '2026-01-02', kind: 'investment', target_id: 1, amount: 5000, price: 2500 }],
    },
  };
  assert.doesNotThrow(() => validateBackup(old, TABLES, 7));
  assert.throws(() => validateBackup({ ...neu, tables: { ...neu.tables, contribution: [{ units: { n: 1 } }] } }, TABLES, 7));
});

/** Restaura filas como restoreBackup: INSERT de las columnas presentes; las que falten quedan NULL. */
function restoreRows(db: DatabaseSync, table: string, rows: Record<string, string | number | null>[]) {
  db.exec(`DELETE FROM ${table}`);
  for (const row of rows) {
    const cols = Object.keys(row);
    db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => row[c]));
  }
}

test('JSON backup/restore: units e initial_units round-trip; copia antigua → null', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE investment (id INTEGER PRIMARY KEY, name TEXT NOT NULL, initial INTEGER NOT NULL DEFAULT 0, initial_units REAL);
    CREATE TABLE contribution (id INTEGER PRIMARY KEY, date TEXT NOT NULL, kind TEXT NOT NULL, target_id INTEGER NOT NULL,
      amount INTEGER NOT NULL, price INTEGER, units REAL);
  `);

  const exported = {
    investment: [{ id: 1, name: 'ETF', initial: 10000, initial_units: 2.34812 }],
    contribution: [{ id: 1, date: '2026-01-02', kind: 'investment', target_id: 1, amount: 5000, price: 2100, units: 2.38095123 }],
  };
  const roundtrip = JSON.parse(JSON.stringify(exported));
  restoreRows(db, 'investment', roundtrip.investment);
  restoreRows(db, 'contribution', roundtrip.contribution);
  const inv = db.prepare('SELECT initial_units FROM investment WHERE id = 1').get() as { initial_units: number };
  const c = db.prepare('SELECT units, price FROM contribution WHERE id = 1').get() as { units: number; price: number };
  assert.equal(inv.initial_units, 2.34812);
  assert.equal(c.units, 2.38095123);
  assert.equal(c.price, 2100);

  const old = JSON.parse(JSON.stringify({
    investment: [{ id: 1, name: 'ETF', initial: 10000 }],
    contribution: [{ id: 1, date: '2026-01-02', kind: 'investment', target_id: 1, amount: 5000, price: 2500 }],
  }));
  restoreRows(db, 'investment', old.investment);
  restoreRows(db, 'contribution', old.contribution);
  const invOld = db.prepare('SELECT initial_units FROM investment WHERE id = 1').get() as { initial_units: number | null };
  const cOld = db.prepare('SELECT units FROM contribution WHERE id = 1').get() as { units: number | null };
  assert.equal(invOld.initial_units, null);
  assert.equal(cOld.units, null);
});
