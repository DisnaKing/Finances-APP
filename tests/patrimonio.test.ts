import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bankBalance,
  investmentCurrentValue,
  investmentsTotal,
  parseBankInitial,
  patrimonioTotal,
  savingsTotal,
  savingsValue,
} from '../src/lib/calc.ts';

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

test('parseBankInitial: céntimos enteros; ausente o inválido → 0', () => {
  assert.equal(parseBankInitial('150000'), 150000);
  assert.equal(parseBankInitial('-2500'), -2500);
  assert.equal(parseBankInitial('0'), 0);
  assert.equal(parseBankInitial(undefined), 0);
  assert.equal(parseBankInitial(null), 0);
  assert.equal(parseBankInitial(''), 0);
  assert.equal(parseBankInitial('12,50'), 0);
  assert.equal(parseBankInitial('abc'), 0);
});

test('bankBalance: saldo inicial + restante acumulado', () => {
  assert.equal(bankBalance(100000, 25000), 125000);
  assert.equal(bankBalance(100000, -30000), 70000);
  assert.equal(bankBalance(0, 0), 0);
  assert.equal(bankBalance(-5000, 1000), -4000);
});

test('patrimonioTotal: ahorros + inversiones + banco; no resta deudas', () => {
  assert.equal(patrimonioTotal(17080, 21500, 125000), 163580);
  assert.equal(patrimonioTotal(0, 0, 0), 0);
  // aunque hubiera deudas, el patrimonio de esta vista no las incluye
  const debtsIgnored = 50000;
  assert.equal(patrimonioTotal(1000, 2000, 3000), 6000);
  assert.notEqual(patrimonioTotal(1000, 2000, 3000), 6000 - debtsIgnored);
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
