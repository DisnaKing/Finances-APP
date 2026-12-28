import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accruedInterest, patrimonioAsOf, savingsAsOf } from '../src/lib/calc.ts';

const base = {
  bankInitial: 500,
  flows: [
    { month: '2026-01', remaining: 100 },
    { month: '2026-02', remaining: -40 },
  ],
  goals: [
    {
      initial: 10_000,
      interestRate: 0,
      startDate: '2026-01-01',
      contribs: [{ date: '2026-03-15', amount: 5_000 }],
    },
  ],
  investments: [
    {
      initial: 2_000,
      contribs: [{ date: '2026-02-01', amount: 1_000 }],
    },
  ],
};

test('patrimonioAsOf suma ahorro, coste de inversión y banco, y no proyecta el futuro', () => {
  const jan = patrimonioAsOf('2026-01', '2026-03-20', base);
  // El inicial de la inversión entra con la primera aportación (febrero), no en enero.
  assert.deepEqual(jan, { savings: 10_000, investments: 0, bank: 600, total: 10_600 });
  const feb = patrimonioAsOf('2026-02', '2026-03-20', base);
  assert.deepEqual(feb, { savings: 10_000, investments: 3_000, bank: 560, total: 13_560 });
  const mar = patrimonioAsOf('2026-03', '2026-03-20', base);
  assert.equal(mar?.savings, 15_000);
  assert.equal(patrimonioAsOf('2026-04', '2026-03-20', base), null);
  assert.equal(patrimonioAsOf('2026', '2026-03-20', base), null);
});

test('el mes en curso cierra hoy: una aportación posterior no cuenta', () => {
  const mid = patrimonioAsOf('2026-03', '2026-03-10', base);
  assert.equal(mid?.savings, 10_000);
  assert.equal(mid?.investments, 3_000);
});

test('el inicial de una meta no cuenta antes de su fecha', () => {
  assert.equal(savingsAsOf(base.goals[0], '2025-12-31'), 0);
});

test('el interés abonado entra en el saldo de la meta', () => {
  const goal = { initial: 10_000, interestRate: 12, startDate: '2026-01-01', contribs: [] as { date: string; amount: number }[] };
  const until = '2026-02-28';
  const expected = 10_000 + accruedInterest(12, 10_000, [], until, '2026-01-01');
  assert.equal(savingsAsOf(goal, until), expected);
  assert.ok(expected > 10_000);
});
