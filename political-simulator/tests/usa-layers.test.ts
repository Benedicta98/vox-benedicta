/** Az amerikai mély modell függőségi rendje a forrásból ellenőrizve: egy modul csak a sorban előtte álló modulokat és az alapfájlokat importálhatja; a megjelenítő réteg nem ír. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { MODS } from '../src/usa/hooks.ts';

const DIR = new URL('../src/usa/', import.meta.url);
const files = readdirSync(DIR).filter((f) => f.endsWith('.ts'));
const src = (f: string): string => readFileSync(new URL(f, DIR), 'utf8');
const imports = (f: string): string[] => [...src(f).matchAll(/from '\.\/([a-z0-9-]+)\.ts'|import '\.\/([a-z0-9-]+)\.ts'/g)].map((m) => m[1] ?? m[2]);
/** Alapfájlok: bármely modul importálhatja őket; ők maguk modult nem importálhatnak. */
const BASE = new Set(['types', 'util', 'cols', 'plan', 'hooks', 'log', 'guard', 'namekey', 'office', 'data', 'pack', 'realkeys', 'check', 'todo']);
const isBase = (n: string): boolean => BASE.has(n) || n.startsWith('pack-');
/** Felső fájlok: bármit importálhatnak, de modul és alapfájl nem importálhatja őket. */
const TOP = new Set(['index', 'wire', 'init', 'view', 'lab']);
const rank = (n: string): number => (MODS as readonly string[]).indexOf(n);

test('minden forrásfájl besorolt: modul, alapfájl vagy felső fájl', () => {
  for (const f of files) { const n = f.slice(0, -3); assert.ok(rank(n) >= 0 || isBase(n) || TOP.has(n), 'besorolatlan fájl: ' + f); }
  for (const m of MODS) assert.ok(files.includes(m + '.ts'), 'hiányzó modulfájl: ' + m);
});

test('egy modul csak a sorban előtte álló modulokat és az alapfájlokat importálja', () => {
  const bad: string[] = [];
  for (const f of files) {
    const n = f.slice(0, -3);
    for (const i of imports(f)) {
      if (TOP.has(i) && !TOP.has(n)) bad.push(`${n} → ${i} (felső fájl)`);
      else if (isBase(n) && n !== 'check' && rank(i) >= 0 && !isBase(i)) bad.push(`${n} → ${i} (alapfájl modult importál)`);
      else if (rank(n) >= 0 && !isBase(n) && rank(i) >= 0 && !isBase(i) && rank(i) >= rank(n)) bad.push(`${n} → ${i} (a sorban később áll)`);
    }
  }
  assert.deepEqual(bad, []);
});

test('a motor más részeit csak az illesztő és a belépési pontok érik el; a felületet semmi', () => {
  const bad: string[] = [];
  for (const f of files) {
    const n = f.slice(0, -3), s = src(f);
    for (const m of s.matchAll(/from '\.\.\/([a-z]+)\//g)) {
      const dir = m[1];
      if (dir === 'ui' || dir === 'render' || dir === 'app') bad.push(`${n} → ../${dir}`);
      // a világ típusai és az alapkönyvtár mindenhol megengedett; a játékmotor többi része csak az illesztőben, a kezdőállapotban és a laborban
      else if (!['world', 'core'].includes(dir) && !['link', 'start', 'lab', 'index', 'career', 'sandbox', 'pack', 'data'].includes(n) && !n.startsWith('pack-')) bad.push(`${n} → ../${dir}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('a megjelenítő réteg és a körzetbeosztás-olvasó nem ír állapotot és nem használ véletlenszámot', () => {
  for (const f of ['view.ts', 'plan.ts']) {
    const s = src(f);
    assert.ok(!/rngOf\(|rngFor\(|new Rng\(/.test(s), f + ': véletlenszám');
    assert.ok(!/from '\.\/(seats|people|parties)\.ts'[^;]*\b(seat|vacate|create|promote|found|dissolve)\b/.test(s), f + ': író függvény importja');
  }
});
