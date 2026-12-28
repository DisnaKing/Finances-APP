import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// queries.ts importa expo-sqlite (no cargable en node): se lee como texto.
const list = (src: string) => src.match(/BACKUP_TABLES = \[([^\]]*)\]/)![1].match(/'(\w+)'/g)!.map((s) => s.slice(1, -1));

test('BACKUP_TABLES coincide con las tablas de schema.ts', () => {
  const schema = readFileSync(new URL('../src/db/schema.ts', import.meta.url), 'utf8');
  const queries = readFileSync(new URL('../src/db/queries.ts', import.meta.url), 'utf8');
  const created = [...schema.matchAll(/CREATE TABLE (\w+)/g)].map((m) => m[1]);
  assert.ok(created.length > 0);
  assert.deepEqual(list(queries).sort(), created.sort());
});

test('schema v7: initial_units y units en la migración', () => {
  const schema = readFileSync(new URL('../src/db/schema.ts', import.meta.url), 'utf8');
  assert.match(schema, /ALTER TABLE investment ADD COLUMN initial_units REAL/);
  assert.match(schema, /ALTER TABLE contribution ADD COLUMN units REAL/);
});

test('schema v8: preferencia de tema en settings', () => {
  const schema = readFileSync(new URL('../src/db/schema.ts', import.meta.url), 'utf8');
  const queries = readFileSync(new URL('../src/db/queries.ts', import.meta.url), 'utf8');
  assert.match(schema, /if \(v < 8\)/);
  assert.match(schema, /INSERT OR IGNORE INTO settings \(key, value\) VALUES \('theme', 'system'\)/);
  assert.match(queries, /INSERT OR IGNORE INTO settings \(key, value\) VALUES \('theme', 'system'\)/);
});

test('schema v10: paleta de color en settings y copias antiguas', () => {
  const schema = readFileSync(new URL('../src/db/schema.ts', import.meta.url), 'utf8');
  const queries = readFileSync(new URL('../src/db/queries.ts', import.meta.url), 'utf8');
  assert.match(schema, /LATEST = 10/);
  assert.match(schema, /if \(v < 10\)/);
  assert.match(schema, /INSERT OR IGNORE INTO settings \(key, value\) VALUES \('palette', 'cobalto'\)/);
  assert.match(queries, /INSERT OR IGNORE INTO settings \(key, value\) VALUES \('palette', 'cobalto'\)/);
  assert.match(queries, /parsePalette\(stored\?\.value\)/);
});

test('restaurar una copia rellena color e icono de categoría', () => {
  const queries = readFileSync(new URL('../src/db/queries.ts', import.meta.url), 'utf8');
  assert.match(queries, /withCategoryDefaults/);
});
