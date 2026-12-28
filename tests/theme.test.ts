import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio } from '../src/lib/contrast.ts';
import { darkPalette, lightPalette, textContrastPairs } from '../src/lib/palette.ts';
import { parseThemePreference, resolveDark } from '../src/lib/themePref.ts';

test('contraste WCAG AA de la paleta clara y oscura', () => {
  for (const [mode, palette] of [['claro', lightPalette], ['oscuro', darkPalette]] as const) {
    for (const [name, fg, bg] of textContrastPairs(palette)) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(ratio >= 4.5, `${mode}: ${name} ${fg} sobre ${bg} = ${ratio.toFixed(2)}`);
    }
  }
});

test('parseThemePreference: solo system, light y dark', () => {
  assert.equal(parseThemePreference('system'), 'system');
  assert.equal(parseThemePreference('light'), 'light');
  assert.equal(parseThemePreference('dark'), 'dark');
  assert.equal(parseThemePreference('Claro'), 'system');
  assert.equal(parseThemePreference(''), 'system');
  assert.equal(parseThemePreference(undefined), 'system');
  assert.equal(parseThemePreference(null), 'system');
});

test('resolveDark respeta la preferencia y el sistema', () => {
  assert.equal(resolveDark('dark', false), true);
  assert.equal(resolveDark('light', true), false);
  assert.equal(resolveDark('system', true), true);
  assert.equal(resolveDark('system', false), false);
});
