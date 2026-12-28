import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fabIntent,
  fabModeForTab,
  legacyPathRedirect,
  parsePatrimonioVista,
  pickOrSingle,
  TAB_LABELS,
} from '../src/lib/nav.ts';

test('parsePatrimonioVista: inversion o ahorro por defecto', () => {
  assert.equal(parsePatrimonioVista('inversion'), 'inversion');
  assert.equal(parsePatrimonioVista('ahorro'), 'ahorro');
  assert.equal(parsePatrimonioVista(['inversion']), 'inversion');
  assert.equal(parsePatrimonioVista('otra'), 'ahorro');
  assert.equal(parsePatrimonioVista(undefined), 'ahorro');
  assert.equal(parsePatrimonioVista(null), 'ahorro');
});

test('fabModeForTab: gasto, menú u oculto', () => {
  assert.equal(fabModeForTab('index'), 'expense');
  assert.equal(fabModeForTab('mes'), 'expense');
  assert.equal(fabModeForTab('patrimonio'), 'menu');
  assert.equal(fabModeForTab('deudas'), 'menu');
  assert.equal(fabModeForTab('totales'), 'hidden');
  assert.equal(fabModeForTab('ajustes'), 'hidden');
});

test('legacyPathRedirect: ahorro e inversión van a Patrimonio', () => {
  assert.deepEqual(legacyPathRedirect('/ahorro'), { pathname: '/patrimonio', params: { vista: 'ahorro' } });
  assert.deepEqual(legacyPathRedirect('/inversion'), { pathname: '/patrimonio', params: { vista: 'inversion' } });
  assert.deepEqual(legacyPathRedirect('ahorro'), { pathname: '/patrimonio', params: { vista: 'ahorro' } });
  assert.equal(legacyPathRedirect('/deudas'), null);
  assert.equal(legacyPathRedirect('/patrimonio'), null);
});

test('fabIntent: crear si no hay elementos; menú si los hay', () => {
  assert.deepEqual(fabIntent(0), { kind: 'create' });
  assert.deepEqual(fabIntent(2), { kind: 'menu', canContribute: true });
  assert.deepEqual(fabIntent(2, 0), { kind: 'menu', canContribute: false });
});

test('pickOrSingle: ninguno, uno o varios destinos', () => {
  assert.deepEqual(pickOrSingle([]), { mode: 'none' });
  assert.deepEqual(pickOrSingle([{ id: 1 }]), { mode: 'single', item: { id: 1 } });
  assert.deepEqual(pickOrSingle([{ id: 1 }, { id: 2 }]), { mode: 'pick', items: [{ id: 1 }, { id: 2 }] });
});

test('las 5 pestañas tienen etiqueta en español', () => {
  assert.deepEqual(Object.values(TAB_LABELS), ['Inicio', 'Mes', 'Patrimonio', 'Deudas', 'Totales']);
});
