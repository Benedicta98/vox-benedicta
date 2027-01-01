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
/* `reveal`: a választási éjszaka megnyitási sora; csak olvas, a nézetrétegre (`view`) épül, és motormodul nem importálhatja */
const TOP = new Set(['index', 'wire', 'init', 'view', 'lab', 'fiction-view', 'fiction-cmd', 'reveal']);
/** A fiktív világmodul fájljai: a `fiction-*.ts` a `fiction` modulhoz tartozik, ugyanazzal az importszabállyal (egymást is importálhatják); a nézet és a parancsok felső fájlok. */
const isFic = (n: string): boolean => n === 'fiction' || n.startsWith('fiction-');
const rank = (n: string): number => (MODS as readonly string[]).indexOf(isFic(n) && !TOP.has(n) ? 'fiction' : n);
/** Megengedett-e, hogy az `n` fájl az `i` fájlt importálja; '' = igen, különben az ok. */
function barred(n: string, i: string): string {
  if (TOP.has(i) && !TOP.has(n)) return 'felső fájl';
  if (isBase(n) && n !== 'check' && rank(i) >= 0 && !isBase(i)) return 'alapfájl modult importál';
  if (isFic(n) && isFic(i)) return '';
  if (rank(n) >= 0 && !isBase(n) && rank(i) >= 0 && !isBase(i) && rank(i) >= rank(n)) return 'a sorban később áll';
  return isBase(n) && isFic(i) ? 'alapfájl a fiktív modult importálja' : '';
}

test('minden forrásfájl besorolt: modul, alapfájl vagy felső fájl', () => {
  for (const f of files) { const n = f.slice(0, -3); assert.ok(rank(n) >= 0 || isBase(n) || TOP.has(n), 'besorolatlan fájl: ' + f); }
  for (const m of MODS) assert.ok(files.includes(m + '.ts'), 'hiányzó modulfájl: ' + m);
});

test('egy modul csak a sorban előtte álló modulokat és az alapfájlokat importálja', () => {
  const bad: string[] = [];
  for (const f of files) {
    const n = f.slice(0, -3);
    for (const i of imports(f)) { const why = barred(n, i); if (why) bad.push(`${n} → ${i} (${why})`); }
  }
  assert.deepEqual(bad, []);
});

test('a fiktív modul fájljaira ugyanaz a szabály áll, akkor is, ha ma még csak a csonk létezik', () => {
  for (const n of ['fiction', 'fiction-life', 'fiction-types', 'fiction-data', 'fiction-view', 'fiction-cmd']) {
    assert.ok(rank(n) >= 0 || TOP.has(n), 'besorolatlan: ' + n);
    // korábbi modul, alapfájl (a `check` is) és az adatcsomag olvasói nem importálhatják
    for (const m of [...MODS.slice(0, MODS.indexOf('fiction')), ...BASE, 'pack-places', 'pack-fed']) assert.notEqual(barred(m, n), '', `${m} → ${n}`);
  }
  for (const i of ['start', 'race', 'local', 'types', 'data', 'pack-places', 'fiction', 'fiction-types']) assert.equal(barred('fiction-life', i), '', i);
  for (const i of ['link', 'career', 'sandbox', 'index', 'view', 'fiction-view', 'fiction-cmd']) { assert.notEqual(barred('fiction-life', i), '', i); assert.notEqual(barred('fiction', i), '', i); }
  for (const n of ['link', 'career', 'sandbox', 'index', 'view', 'fiction-cmd']) assert.equal(barred(n, 'fiction'), '', n); assert.equal(barred('fiction-view', 'fiction-types'), '');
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
