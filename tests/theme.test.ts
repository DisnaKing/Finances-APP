import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { contrastRatio } from '../src/lib/contrast.ts';
import {
  DEFAULT_PALETTE,
  PALETTE_IDS,
  PALETTE_LABELS,
  PALETTE_REFERENCE,
  PALETTES,
  darkPalette,
  lightPalette,
  paletteOf,
  parsePalette,
  textContrastPairs,
  uiContrastPairs,
} from '../src/lib/palette.ts';
import { validateBackup } from '../src/lib/importXlsx.ts';
import { parseThemePreference, resolveDark } from '../src/lib/themePref.ts';

test('contraste WCAG AA de las 4 paletas en claro y oscuro', () => {
  for (const id of PALETTE_IDS) {
    for (const [mode, dark] of [['claro', false], ['oscuro', true]] as const) {
      const palette = paletteOf(id, dark);
      for (const [name, fg, bg] of textContrastPairs(palette)) {
        const ratio = contrastRatio(fg, bg);
        assert.ok(ratio >= 4.5, `${id} ${mode}: ${name} ${fg} sobre ${bg} = ${ratio.toFixed(2)}`);
      }
      for (const [name, fg, bg] of uiContrastPairs(palette)) {
        const ratio = contrastRatio(fg, bg);
        assert.ok(ratio >= 3, `${id} ${mode} UI: ${name} ${fg} sobre ${bg} = ${ratio.toFixed(2)}`);
      }
    }
  }
});

test('la paleta por defecto es Azul Cobalto y Grafito y conserva la identidad de referencia', () => {
  assert.equal(DEFAULT_PALETTE, 'cobalto');
  assert.equal(PALETTE_IDS.length, 4);
  assert.equal(PALETTE_LABELS.cobalto.label, 'Azul Cobalto y Grafito');
  assert.equal(lightPalette, PALETTES.cobalto.light);
  assert.equal(darkPalette, PALETTES.cobalto.dark);
  for (const id of PALETTE_IDS) {
    for (const mode of ['light', 'dark'] as const) {
      const ref = PALETTE_REFERENCE[id][mode];
      const p = PALETTES[id][mode];
      assert.equal(p.background, ref.bg, `${id} ${mode} bg`);
      assert.equal(p.surface, ref.card, `${id} ${mode} card`);
      assert.equal(p.border, ref.border, `${id} ${mode} border`);
      assert.equal(p.track, ref.track, `${id} ${mode} track`);
    }
  }
});

test('parsePalette: solo las 4 paletas; el resto cae en cobalto', () => {
  assert.equal(parsePalette('cobalto'), 'cobalto');
  assert.equal(parsePalette('indigo'), 'indigo');
  assert.equal(parsePalette('ambar'), 'ambar');
  assert.equal(parsePalette('bosque'), 'bosque');
  assert.equal(parsePalette('fintech'), 'cobalto');
  assert.equal(parsePalette('Índigo'), 'cobalto');
  assert.equal(parsePalette(''), 'cobalto');
  assert.equal(parsePalette(undefined), 'cobalto');
  assert.equal(parsePalette(null), 'cobalto');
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

test('schema v10 y copia JSON: paleta persistida, copias antiguas e inválidas', () => {
  const schema = readFileSync(new URL('../src/db/schema.ts', import.meta.url), 'utf8');
  const queries = readFileSync(new URL('../src/db/queries.ts', import.meta.url), 'utf8');
  assert.match(schema, /LATEST = 10/);
  assert.match(schema, /if \(v < 10\)/);
  assert.match(schema, /INSERT OR IGNORE INTO settings \(key, value\) VALUES \('palette', 'cobalto'\)/);
  assert.match(queries, /parsePalette/);
  assert.match(queries, /INSERT OR IGNORE INTO settings \(key, value\) VALUES \('palette', 'cobalto'\)/);
  assert.match(queries, /UPDATE settings SET value = \? WHERE key = 'palette'/);
});

test('SQLite v10: migración idempotente, copia antigua y paleta inválida', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO settings (key, value) VALUES ('currency', '€'), ('theme', 'dark');
    PRAGMA user_version = 9;
  `);
  const migrate = () => {
    const v = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (v >= 10) return;
    db.exec("INSERT OR IGNORE INTO settings (key, value) VALUES ('palette', 'cobalto')");
    db.exec('PRAGMA user_version = 10');
  };
  migrate();
  migrate();
  assert.equal((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 10);
  assert.equal((db.prepare("SELECT value FROM settings WHERE key = 'palette'").get() as { value: string }).value, 'cobalto');
  assert.equal((db.prepare("SELECT value FROM settings WHERE key = 'theme'").get() as { value: string }).value, 'dark');

  db.exec('DELETE FROM settings');
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('currency', '€');
  db.exec("INSERT OR IGNORE INTO settings (key, value) VALUES ('palette', 'cobalto')");
  assert.equal(parsePalette((db.prepare("SELECT value FROM settings WHERE key = 'palette'").get() as { value: string }).value), 'cobalto');

  db.exec('DELETE FROM settings');
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('currency', '€');
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('palette', 'bosque');
  const exported = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  assert.equal(exported.find((r) => r.key === 'palette')?.value, 'bosque');

  db.exec('DELETE FROM settings');
  for (const row of exported) db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(row.key, row.value);
  assert.equal(parsePalette((db.prepare("SELECT value FROM settings WHERE key = 'palette'").get() as { value: string }).value), 'bosque');

  db.prepare("UPDATE settings SET value = ? WHERE key = 'palette'").run('neon');
  const stored = (db.prepare("SELECT value FROM settings WHERE key = 'palette'").get() as { value: string }).value;
  const palette = parsePalette(stored);
  if (stored !== palette) db.prepare("UPDATE settings SET value = ? WHERE key = 'palette'").run(palette);
  assert.equal((db.prepare("SELECT value FROM settings WHERE key = 'palette'").get() as { value: string }).value, 'cobalto');
});

test('validateBackup: copia v9 sin paleta y copia v10 con paleta', () => {
  const tables = ['settings'];
  const old = {
    app: 'mny',
    schema: 9,
    tables: { settings: [{ key: 'currency', value: '€' }, { key: 'theme', value: 'dark' }] },
  };
  const neu = {
    app: 'mny',
    schema: 10,
    tables: { settings: [{ key: 'currency', value: '€' }, { key: 'theme', value: 'light' }, { key: 'palette', value: 'bosque' }] },
  };
  assert.doesNotThrow(() => validateBackup(old, tables, 10));
  assert.doesNotThrow(() => validateBackup(neu, tables, 10));
  assert.equal(parsePalette(undefined), DEFAULT_PALETTE);
  assert.equal(parsePalette('neon'), DEFAULT_PALETTE);
  assert.equal(parsePalette('bosque'), 'bosque');
});
