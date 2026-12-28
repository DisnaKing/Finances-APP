import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHART_HEIGHT, axisMax, barHeight, defaultPointIndex, shareOf } from '../src/lib/charts.ts';

test('barHeight: escala, cero y negativos hacia arriba', () => {
  assert.equal(barHeight(0, 100), 0);
  assert.equal(barHeight(-50, 100), barHeight(50, 100));
  assert.equal(barHeight(100, 100), CHART_HEIGHT);
  assert.equal(barHeight(50, 100, 100), 50);
  assert.equal(barHeight(1, 1000), 4);
  assert.equal(barHeight(10, 0), 0);
});

test('axisMax ignora null y usa 1 si no hay datos', () => {
  assert.equal(axisMax([]), 1);
  assert.equal(axisMax([null, undefined, 0]), 1);
  assert.equal(axisMax([10, -40, null]), 40);
});

test('defaultPointIndex y shareOf', () => {
  assert.equal(defaultPointIndex(0, 0), 0);
  assert.equal(defaultPointIndex(12, 3), 3);
  assert.equal(defaultPointIndex(12, null), 11);
  assert.equal(defaultPointIndex(12, 20), 11);
  assert.equal(shareOf(25, 100), 0.25);
  assert.equal(shareOf(-1, 100), 0);
  assert.equal(shareOf(5, 0), 0);
  assert.equal(shareOf(200, 100), 1);
});
