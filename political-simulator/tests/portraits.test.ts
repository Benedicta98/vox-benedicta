/** Portrék: a jegyzék következetes az adatbázissal, az atlaszkészítő csak kivág és átméretez, a forrásmegjelölés megvan. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import sharp from 'sharp';
import { HU, WORLD } from '../src/people/db.ts';
import { allPortraits, atlasStyle, creditOf, PORTRAITS, portraitOf } from '../src/people/portraits.ts';
// @ts-expect-error a letöltő és az atlaszkészítő sima JavaScript-modul
import { buildAtlas, FILE, SIZE } from '../tools/data/portraits-atlas.mjs';

const FREE = /^(cc[ -]?by|cc[ -]?0|cc-zero|public domain|pd|gfdl|attribution|ogl|godl|kogl type 1|licence ouverte|kopimi|no restrictions|copyrighted free use|fal|wtfpl|mit|geograph)/i;

test('portrék: a jegyzék minden képe az adatbázis egy személyéhez tartozik, szabad licencű, szerzővel és forrásoldallal', () => {
  const img = new Map<string, string>(); for (const p of [...HU.people, ...WORLD.people]) if (p.img) img.set(p.q, p.img);
  const seen = new Set<string>(), cnt: Record<string, number> = { hu: 0, w: 0 };
  for (const p of allPortraits()) {
    assert.ok(img.has(p.q), `${p.q}: nincs ilyen személy vagy nincs rögzített arcképe`); assert.equal(p.file.replace(/_/g, ' '), img.get(p.q)!.replace(/_/g, ' '), `${p.q}: a kép a Wikidata szerinti arckép`);
    assert.match(p.lic, FREE, `${p.q}: ${p.lic}`); assert.ok(p.author.length > 0); assert.match(p.page, /^https:\/\/commons\.wikimedia\.org\//);
    const s = PORTRAITS.sets[p.set]; assert.ok(p.i >= 0 && p.i < s.n && p.i < s.cols * s.rows); assert.ok(!seen.has(p.set + p.i)); seen.add(p.set + p.i); cnt[p.set]++;
    assert.ok(creditOf(p).includes('Wikimedia Commons'));
  }
  assert.equal(cnt.hu, PORTRAITS.sets.hu.n); assert.equal(cnt.w, PORTRAITS.sets.w.n); assert.equal(portraitOf('Q0'), undefined); assert.equal(portraitOf(null), undefined);
  assert.equal(PORTRAITS.status === 'empty', allPortraits().length === 0);
});

test('portrék: az atlaszkészítő egységes méretre vág, a hiányzó képet jelenti, és a jegyzék helye megfelel az atlasznak', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gps-portre-')), img = path.join(dir, 'img'), out = path.join(dir, 'out'); fs.mkdirSync(img); fs.mkdirSync(out);
  // mesterséges tesztképek (nem valódi fényképek): álló, fekvő és négyzetes, mindegyik más színnel
  const cols: [number, number, number][] = [[200, 40, 40], [40, 200, 40], [40, 40, 200], [200, 200, 40], [40, 200, 200]], dims: [number, number][] = [[200, 300], [320, 200], [150, 150], [240, 400], [500, 260]];
  const meta: { q: string; n: string; set: string; file: string; author: string; lic: string; licUrl: string; page: string }[] = []; for (let k = 0; k < 5; k++) { const q = `QT${k}`; await sharp({ create: { width: dims[k][0], height: dims[k][1], channels: 3, background: { r: cols[k][0], g: cols[k][1], b: cols[k][2] } } }).jpeg().toFile(path.join(img, q + '.jpg')); meta.push({ q, n: `Teszt ${k}`, set: k < 3 ? 'hu' : 'w', file: `Teszt ${k}.jpg`, author: `Szerző ${k}`, lic: 'CC BY-SA 4.0', licUrl: 'https://creativecommons.org/licenses/by-sa/4.0', page: `https://commons.wikimedia.org/wiki/File:Teszt_${k}.jpg` }); }
  meta.push({ q: 'QT9', n: 'Hiányzó', set: 'hu', file: 'x.jpg', author: 'x', lic: 'CC0', licUrl: '', page: 'https://commons.wikimedia.org/wiki/File:x.jpg' });
  const { out: idx, bad } = await buildAtlas(meta, img, out, '2026-12-28');
  assert.deepEqual(bad, ['Hiányzó: nincs letöltött kép']); assert.equal(idx.sets.hu.n, 3); assert.equal(idx.sets.w.n, 2); assert.equal(idx.status, 'official'); assert.deepEqual(Object.keys(idx.items).sort(), ['QT0', 'QT1', 'QT2', 'QT3', 'QT4']);
  for (const s of ['hu', 'w'] as const) {
    const S = SIZE[s], info = idx.sets[s], { data, info: m } = await sharp(fs.readFileSync(path.join(out, FILE[s]))).raw().toBuffer({ resolveWithObject: true });
    assert.equal(m.width, info.cols * S); assert.equal(m.height, info.rows * S);
    // minden csempe közepe a saját tesztképének színe: a hely megfelel a jegyzéknek, a kép torzítás nélkül, kitöltve került be
    for (const [q, v] of Object.entries(idx.items) as [string, [string, number, string, string, string, string, string, number]][]) { if (v[0] !== s) continue; const k = +q.slice(2), x = (v[1] % info.cols) * S + S / 2, y = Math.floor(v[1] / info.cols) * S + S / 2, o = (y * m.width + x) * m.channels; for (let c = 0; c < 3; c++) assert.ok(Math.abs(data[o + c] - cols[k][c]) < 28, `${q} ${c}: ${data[o + c]} ↔ ${cols[k][c]}`); assert.equal(v[2], `Szerző ${k}`); assert.equal(v[3], 'CC BY-SA 4.0'); }
  }
  // arckereséssel: a kivágás a megadott arcra igazodik; két hasonló méretű arcnál és arc nélküli fekvő képnél a kép kimarad
  await sharp({ create: { width: 400, height: 200, channels: 3, background: { r: 10, g: 10, b: 10 } } }).composite([{ input: { create: { width: 100, height: 100, channels: 3, background: { r: 250, g: 250, b: 250 } } }, left: 280, top: 60 }]).jpeg().toFile(path.join(img, 'QF1.jpg'));
  for (const q of ['QF2', 'QF3']) await sharp({ create: { width: 400, height: 200, channels: 3, background: { r: 90, g: 90, b: 90 } } }).jpeg().toFile(path.join(img, q + '.jpg'));
  const mk = (q: string): typeof meta[number] => ({ q, n: q, set: 'hu', file: q + '.jpg', author: 'x', lic: 'CC0', licUrl: '', page: 'https://commons.wikimedia.org/wiki/File:' + q + '.jpg' });
  const f = await buildAtlas([mk('QF1'), mk('QF2'), mk('QF3')], img, out, '2026-12-28', { QF1: [[0.7, 0.3, 0.25, 0.5]], QF2: [[0.1, 0.2, 0.2, 0.4], [0.6, 0.2, 0.19, 0.4]], QF3: [] });
  assert.deepEqual(f.bad, ['QF2: több arc látható a képen', 'QF3: fekvő kép, amelyen nem található arc']); assert.deepEqual(Object.keys(f.out.items), ['QF1']);
  { const S = SIZE.hu, { data, info: m } = await sharp(fs.readFileSync(path.join(out, FILE.hu))).raw().toBuffer({ resolveWithObject: true }), o = (Math.round(S / 2) * m.width + Math.round(S / 2)) * m.channels; assert.ok(data[o] > 200, `az arc helye került középre (${data[o]})`); assert.ok(data[(4 * m.width + 4) * m.channels] < 60, 'a sarokban a háttér látszik'); }
  fs.rmSync(dir, { recursive: true });
});

test('portrék: a kép helye az atlaszban százalékos háttérpozícióként számolódik', () => {
  const save = { ...PORTRAITS.sets.hu }; Object.assign(PORTRAITS.sets.hu, { size: 96, cols: 3, rows: 2, n: 6 });
  try {
    const st = (i: number): string => atlasStyle({ q: 'x', set: 'hu', i, author: '', lic: '', licUrl: '', page: '', file: '', dep: false });
    assert.match(st(0), /background-size:300% 200%;background-position:0\.000% 0\.000%/); assert.match(st(4), /background-position:50\.000% 100\.000%/); assert.match(st(2), /background-position:100\.000% 0\.000%/); assert.match(st(0), /var\(--pa-hu\)/);
  } finally { Object.assign(PORTRAITS.sets.hu, save); }
});
