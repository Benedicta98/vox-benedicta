import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAME_GROUPS, givenFreq, givenNames, namesMeta, namesSourcesOf, surnameCount, surnameCounts, surnameOther, surnameShares, surnameTotal, surnames } from '../src/usa/pack-names.ts';

test('amerikai névtáblák: méret, fejléc, státuszok', () => {
  const bytes = readFileSync(new URL('../data/usa/names.json', import.meta.url)).length;
  assert.ok(bytes <= 60000, `names.json ${bytes} bájt, a keret 60 000`);
  const m = namesMeta();
  assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  assert.ok(m.sources.length === 2 && m.sources.every((s) => s.kind === 'official' && s.url.startsWith('https://www2.census.gov/topics/genealogy/')));
  assert.ok(Object.values(m.status).every((s) => s === 'doc'), 'a névtáblák minden oszlopa dokumentált');
  // minden oszlophoz tartozik forrás: a vezetéknevek a 2010-es, a keresztnevek az 1990-es népszámlálásból
  for (const k of Object.keys(m.status)) assert.deepEqual(namesSourcesOf(k), [k.startsWith('sur.') ? 'sur2010' : 'giv1990'], `forrás: ${k}`);
  assert.deepEqual(namesSourcesOf('nincs.ilyen'), []);
});

test('amerikai vezetéknevek: a 2010-es népszámlálás hivatalos számai', () => {
  const n = surnames(), c = surnameCounts();
  assert.equal(surnameCount(), 2000); assert.equal(n.length, 2000); assert.equal(c.length, 2000);
  assert.equal(new Set(n).size, 2000, 'nincs ismétlődő név');
  // kézzel a nyers fájlból (Names_2010Census.csv): rang, név, darabszám, arányok
  assert.equal(n[0], 'Smith'); assert.equal(c[0], 2442977);
  assert.equal(n[1], 'Johnson'); assert.equal(c[1], 1932812);
  assert.equal(n[5], 'Garcia'); assert.equal(c[5], 1166120);
  assert.equal(n[1999], 'Kincaid'); assert.equal(c[1999], 18075);
  assert.equal(surnameTotal(), 294979229);
  for (let i = 1; i < 2000; i++) assert.ok(c[i] <= c[i - 1], `csökkenő sorrend sérül a(z) ${i}. sorban`);
  const sum = c.reduce((a, b) => a + b, 0);
  assert.ok(sum / surnameTotal() > 0.49 && sum / surnameTotal() < 0.5, `a 2000 név lefedettsége ${(sum / surnameTotal() * 100).toFixed(2)} %`);
  // SMITH: 70,9 % fehér, 23,11 % fekete, 0,5 % ázsiai, 0,89 % őslakos, 2,19 % több rassz, 2,4 % spanyol ajkú
  assert.deepEqual(NAME_GROUPS.map((g) => surnameShares(g)[0]), [709, 231, 5, 9, 22, 24]);
  // GARCIA: 5,38 / 0,45 / 1,41 / 0,47 / 0,26 / 92,03
  assert.deepEqual(NAME_GROUPS.map((g) => surnameShares(g)[5]), [54, 5, 14, 5, 3, 920]);
  const o = surnameOther(); assert.equal(o.count, 29312001); assert.equal(o.shares.w, 667); assert.equal(o.shares.h, 137);
});

test('amerikai vezetéknevek: írásmód, elnyomott cellák, arányok épsége', () => {
  const n = surnames(), has = (x: string): boolean => n.includes(x);
  for (const x of ['McDonald', "O'Brien", "O'Connor", 'De La Cruz', 'De Leon', 'LeBlanc', 'MacDonald', 'Nguyen', 'Dubois', 'Fitzgerald']) assert.ok(has(x), `hiányzik: ${x}`);
  for (const x of n) { assert.ok(/^[A-Z][A-Za-z' ]+$/.test(x) && !x.includes('|'), `váratlan írásmód: ${x}`); assert.notEqual(x, x.toUpperCase(), `csupa nagybetűs maradt: ${x}`); }
  let supp = 0;
  for (let i = 0; i < 2000; i++) {
    const v = NAME_GROUPS.map((g) => surnameShares(g)[i]);
    for (const x of v) { assert.ok(x === -1 || (Number.isInteger(x) && x >= 0 && x <= 1000), `arány a tartományon kívül: ${n[i]}`); if (x === -1) supp++; }
    if (v.every((x) => x >= 0)) { const t = v.reduce((a, b) => a + b, 0); assert.ok(Math.abs(t - 1000) <= 3, `${n[i]}: a csoportok összege ${t / 10} %`); }
  }
  assert.equal(supp, 26, 'a forrás „(S)” cellái hiányként maradnak meg');
});

test('amerikai keresztnevek: az 1990-es népszámlálási minta gyakoriságai', () => {
  const f = givenNames(1), m = givenNames(0), ff = givenFreq(1), mf = givenFreq(0);
  assert.equal(f.length, 600); assert.equal(m.length, 600); assert.equal(ff.length, 600); assert.equal(mf.length, 600);
  // kézzel a nyers fájlokból (dist.female.first, dist.male.first)
  assert.equal(f[0], 'Mary'); assert.equal(ff[0], 2629); assert.equal(f[1], 'Patricia'); assert.equal(ff[1], 1073); assert.equal(f[599], 'Janine'); assert.equal(ff[599], 20);
  assert.equal(m[0], 'James'); assert.equal(mf[0], 3318); assert.equal(m[1], 'John'); assert.equal(mf[1], 3271); assert.equal(m[599], 'Quinton'); assert.equal(mf[599], 13);
  for (const [names, fq] of [[f, ff], [m, mf]] as const) {
    assert.equal(new Set(names).size, 600);
    for (let i = 0; i < 600; i++) { assert.ok(/^[A-Z][a-z]+$/.test(names[i]), `váratlan keresztnév: ${names[i]}`); assert.ok(fq[i] > 0 && (i === 0 || fq[i] <= fq[i - 1])); }
  }
  // a forrás halmozott oszlopa a 600. sorban: nők 76,756 %, férfiak 86,007 % (soronkénti kerekítés miatt ±0,4 %-pont)
  assert.ok(Math.abs(ff.reduce((a, b) => a + b, 0) / 1000 - 76.756) < 0.4); assert.ok(Math.abs(mf.reduce((a, b) => a + b, 0) / 1000 - 86.007) < 0.4);
});
