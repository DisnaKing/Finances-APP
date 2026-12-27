import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bankBalance,
  calibrateBankInitial,
  investmentCurrentValue,
  investmentsTotal,
  monthSummary,
  parseBankInitial,
  patrimonioTotal,
  savingsTotal,
  savingsValue,
} from '../src/lib/calc.ts';
import { validateBackup } from '../src/lib/importXlsx.ts';

test('savingsValue: inicial + aportaciones + interés', () => {
  assert.equal(savingsValue({ initial: 10000 }, 2500, 0), 12500);
  assert.equal(savingsValue({ initial: 10000 }, 2500, 120), 12620);
});

test('savingsTotal: suma metas, con y sin interés', () => {
  const goals = [
    { id: 1, initial: 10000, contrib: 2000 },
    { id: 2, initial: 0, contrib: 5000 },
  ];
  assert.equal(savingsTotal(goals), 17000);
  assert.equal(savingsTotal(goals, { 1: 80 }), 17080);
  assert.equal(savingsTotal([]), 0);
});

const inv = (over: Partial<Parameters<typeof investmentCurrentValue>[0]> = {}) => ({
  ticker: null as string | null,
  quote_cents: null as number | null,
  initial: 1000,
  unpriced: 0,
  units: 0,
  current_value: 0,
  value_date: null as string | null,
  contrib: 500,
  contrib_after: 0,
  ...over,
});

test('investmentCurrentValue: sin valorar = aportado', () => {
  assert.equal(investmentCurrentValue(inv()), 1500);
});

test('investmentCurrentValue: valorada + aportación posterior', () => {
  assert.equal(investmentCurrentValue(inv({ current_value: 2000, value_date: '2026-05-10', contrib_after: 300 })), 2300);
});

test('investmentCurrentValue: ticker con cotización usa precio de mercado', () => {
  // 4 uds a 50 € = 200 € + inicial 10 € + 5 € sin precio
  assert.equal(
    investmentCurrentValue(inv({ ticker: 'NVDA', quote_cents: 5000, initial: 1000, unpriced: 500, units: 4 })),
    21500,
  );
});

test('investmentCurrentValue: initial_units se valoran a mercado, no a coste', () => {
  assert.equal(
    investmentCurrentValue(inv({ ticker: 'NVDA', quote_cents: 5000, initial: 1000, initial_units: 2, unpriced: 0, units: 4 })),
    30000,
  );
});

test('investmentCurrentValue: ticker sin cotización cae a valoración manual o aportado', () => {
  assert.equal(investmentCurrentValue(inv({ ticker: 'NVDA', quote_cents: null })), 1500);
  assert.equal(
    investmentCurrentValue(inv({ ticker: 'NVDA', quote_cents: null, current_value: 1800, value_date: '2026-06-01', contrib_after: 200 })),
    2000,
  );
});

test('investmentsTotal: suma el valor actual de cada activo', () => {
  assert.equal(
    investmentsTotal([
      inv(),
      inv({ ticker: 'VWCE', quote_cents: 10000, initial: 0, unpriced: 0, units: 2, contrib: 0 }),
    ]),
    1500 + 20000,
  );
  assert.equal(investmentsTotal([]), 0);
});

test('parseBankInitial: céntimos enteros, también negativos; ausente o inválido → 0', () => {
  assert.equal(parseBankInitial('150000'), 150000);
  assert.equal(parseBankInitial('-2500'), -2500);
  assert.equal(parseBankInitial('-80000'), -80000);
  assert.equal(parseBankInitial('0'), 0);
  assert.equal(parseBankInitial(undefined), 0);
  assert.equal(parseBankInitial(null), 0);
  assert.equal(parseBankInitial(''), 0);
  assert.equal(parseBankInitial('12,50'), 0);
  assert.equal(parseBankInitial('abc'), 0);
});

test('bankBalance: offset interno + restante acumulado', () => {
  assert.equal(bankBalance(100000, 25000), 125000);
  assert.equal(bankBalance(100000, -30000), 70000);
  assert.equal(bankBalance(0, 0), 0);
  assert.equal(bankBalance(-5000, 1000), -4000);
  assert.equal(bankBalance(-80000, 200000), 120000);
});

test('calibrateBankInitial: el saldo de hoy menos el restante; el offset puede ser negativo', () => {
  // restante 2.000 € y saldo real 1.200 € → offset −800 €
  assert.equal(calibrateBankInitial(120000, 200000), -80000);
  assert.equal(bankBalance(calibrateBankInitial(120000, 200000), 200000), 120000);
  // offset positivo: el banco tiene más de lo que suman los movimientos
  assert.equal(calibrateBankInitial(150000, 50000), 100000);
  assert.equal(bankBalance(calibrateBankInitial(150000, 50000), 50000), 150000);
  assert.equal(calibrateBankInitial(0, 0), 0);
});

test('tras calibrar, los movimientos posteriores actualizan el saldo del banco', () => {
  const remaining0 = 200000; // 2.000 € acumulados
  const desired = 120000; // hoy hay 1.200 € en el banco
  const initial = calibrateBankInitial(desired, remaining0);
  assert.equal(initial, -80000);
  assert.equal(bankBalance(initial, remaining0), desired);

  const afterIncome = monthSummary({
    incomes: [{ amount: 10000 }],
    bills: [],
    expenses: [],
    contributions: [],
  }).remaining;
  const remaining1 = remaining0 + afterIncome;
  assert.equal(bankBalance(initial, remaining1), desired + 10000);

  const afterSpend = monthSummary({
    incomes: [],
    bills: [{ amount: 2500 }],
    expenses: [{ amount: 1500 }],
    contributions: [{ kind: 'savings', amount: 3000 }],
  }).remaining;
  const remaining2 = remaining1 + afterSpend;
  assert.equal(afterSpend, -7000);
  assert.equal(bankBalance(initial, remaining2), desired + 10000 - 7000);
});

test('JSON backup/restore: bank_initial negativo se valida, no se recorta y se parsea', () => {
  const backup = {
    app: 'mny' as const,
    schema: 6,
    exported_at: '2026-12-27T00:00:00.000Z',
    tables: {
      settings: [
        { key: 'currency', value: '€' },
        { key: 'bank_initial', value: '-80000' },
      ],
    },
  };
  const roundtrip = JSON.parse(JSON.stringify(backup));
  const v = validateBackup(roundtrip, ['settings'], 6);
  const raw = v.tables.settings.find((r) => r.key === 'bank_initial')?.value;
  assert.equal(raw, '-80000');
  assert.equal(parseBankInitial(typeof raw === 'string' ? raw : String(raw)), -80000);
  assert.equal(bankBalance(parseBankInitial(String(raw)), 200000), 120000);
});

test('patrimonioTotal: ahorros + inversiones + banco; no resta deudas', () => {
  assert.equal(patrimonioTotal(17080, 21500, 125000), 163580);
  assert.equal(patrimonioTotal(0, 0, 0), 0);
  // aunque hubiera deudas, el patrimonio de esta vista no las incluye
  const debtsIgnored = 50000;
  assert.equal(patrimonioTotal(1000, 2000, 3000), 6000);
  assert.notEqual(patrimonioTotal(1000, 2000, 3000), 6000 - debtsIgnored);
});

test('patrimonio: inversión con unidades exactas entra por investmentCurrentValue', () => {
  const investments = investmentsTotal([
    inv({ ticker: 'VWCE', quote_cents: 10000, initial: 20000, initial_units: 2, unpriced: 0, units: 0.5, contrib: 5000 }),
  ]);
  assert.equal(investments, 25000); // 2,5 uds × 100 €
  assert.equal(patrimonioTotal(10000, investments, 5000), 40000);
});

test('patrimonio sin movimientos mensuales: iniciales de ahorro, inversión y banco', () => {
  const savings = savingsTotal([{ id: 1, initial: 50000, contrib: 0 }]);
  const investments = investmentsTotal([inv({ initial: 20000, contrib: 0 })]);
  const bank = bankBalance(100000, 0); // restante acumulado 0
  assert.equal(savings, 50000);
  assert.equal(investments, 20000);
  assert.equal(bank, 100000);
  assert.equal(patrimonioTotal(savings, investments, bank), 170000);
});
