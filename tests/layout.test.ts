import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATEGORY_PREVIEW,
  HISTORY_PREVIEW,
  NARROW_CONTAINER,
  NARROW_WINDOW,
  SPACE,
  hiddenAnnualCount,
  isEmptyMonth,
  isFutureMonth,
  preferSingleColumn,
  previewSlice,
  visibleAnnualMonths,
} from '../src/lib/layout.ts';

test('tokens de ritmo vertical más compactos que el diseño anterior', () => {
  assert.equal(SPACE.cardPad, 12);
  assert.equal(SPACE.heroPad, 12);
  assert.equal(SPACE.cardGap, 8);
  assert.ok(SPACE.sectionTop >= 12 && SPACE.sectionTop <= 16);
  assert.ok(SPACE.fabClearance >= 80);
});

test('preferSingleColumn: ancho estrecho o letra grande', () => {
  assert.equal(preferSingleColumn(390, 1), false);
  assert.equal(preferSingleColumn(320, 1), true);
  assert.equal(preferSingleColumn(390, 1.3), true);
  assert.equal(preferSingleColumn(390, 1.29), false);
  assert.equal(preferSingleColumn(358, 1, NARROW_CONTAINER), false);
  assert.equal(preferSingleColumn(288, 1, NARROW_CONTAINER), true);
  assert.equal(NARROW_WINDOW, 360);
});

test('previewSlice recorta y respeta la expansión', () => {
  const xs = [1, 2, 3, 4, 5, 6];
  assert.deepEqual(previewSlice(xs, false, HISTORY_PREVIEW), [1, 2, 3]);
  assert.deepEqual(previewSlice(xs, true, HISTORY_PREVIEW), xs);
  assert.deepEqual(previewSlice([1, 2], false, CATEGORY_PREVIEW), [1, 2]);
});

test('meses vacíos y futuros se ocultan salvo el mes actual', () => {
  const empty = { income: 0, spent: 0, saved: 0, invested: 0, debtPaid: 0, patrimonio: 0 };
  const used = { income: 100, spent: 0, saved: 0, invested: 0, debtPaid: 0, patrimonio: 0 };
  assert.equal(isEmptyMonth(empty), true);
  assert.equal(isEmptyMonth(used), false);
  assert.equal(isFutureMonth('2026-12', '2026-11'), true);
  assert.equal(isFutureMonth('2026-11', '2026-11'), false);

  const rows = [
    { id: '2026-10', ...used },
    { id: '2026-11', ...empty },
    { id: '2026-12', ...empty },
  ];
  assert.deepEqual(visibleAnnualMonths(rows, false, '2026-11').map((r) => r.id), ['2026-10', '2026-11']);
  assert.equal(hiddenAnnualCount(rows, '2026-11'), 1);
  assert.equal(visibleAnnualMonths(rows, true, '2026-11').length, 3);
});
