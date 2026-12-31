/** A kitalált település adatai és közös függvényei: a két szereposztás fájlja és építője, az eredet teljessége, a nyitó állapot, a krónika írója, rokonság, jogosultság, vonások. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, mkdtempSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dayOf } from '../src/core/calendar.ts';
import { Rng } from '../src/core/rng.ts';
import { dexp } from '../src/core/dmath.ts';
import type { UsPerson } from '../src/usa/types.ts';
import { rngFor } from '../src/usa/util.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isRealName, realNameIn } from '../src/usa/realkeys.ts';
import { placeNames } from '../src/usa/data.ts';
import { ADULT, EST_MARK, FCAPS, FIC_BAD, FIC_KINDS, OLD_NAME, T, TRAITS, ageOf, childSigns, compEff, ficLog, ficLogBad, ficText, getTie, kin, mayHold, posOf, setTie, styOf, tieKey, tieKinds, tiesOf, trait, type EnvVal, type FicLogIn, type FicState, type HoldKind, type Res } from '../src/usa/fiction-types.ts';
import { A64 } from '../src/usa/util.ts';
import { BAND_WEALTH, ENTRY_COST, FICTIONS, KIND_COLS, OUT_BAND, PROV_HU, castNames, castOf, ficOf, kindOf, openingFirm, provText, sectorOf, sourcesOf, type CastFile } from '../src/usa/fiction-data.ts';
import { OFFICES, ctxOf, hostAt, hostBad, miniTown, monthDays, openState, stubEnv, stubUs } from './usa-fiction-kit.ts';

setStrict(true);
const APP = new URL('../', import.meta.url), text = (f: string): string => readFileSync(new URL(f, APP), 'utf8');
const IDS = Object.keys(FICTIONS), SPEC: Record<string, { people: number; bytes: number; tool: string }> = { riverdale: { people: 32, bytes: 14000, tool: 'cast-riverdale.mjs' }, kestrel: { people: 38, bytes: 12000, tool: 'cast.mjs' } };
const HOLDS: HoldKind[] = ['job', 'firm', 'office', 'cand', 'partner', 'list', 'pid'];
const born = (C: CastFile, k: string): number => C.res.find((r) => r[0] === k)![3], minorRow = (C: CastFile, k: string): boolean => Number(C.town.anchor.slice(0, 4)) - born(C, k) < 18;
/** Minden szöveg az adatban. */
const strings = (x: unknown): string[] => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);

test('mindkét fájl a zárt oszloplistát követi, a méretkorláton belül', () => {
  const S = (x: unknown): boolean => typeof x === 'string', N = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x), oneOf = (...a: unknown[]) => (x: unknown): boolean => a.includes(x), L = (f: (x: unknown) => boolean) => (x: unknown): boolean => Array.isArray(x) && x.every(f);
  const tup = (...f: ((x: unknown) => boolean)[]) => (x: unknown): boolean => Array.isArray(x) && x.length <= f.length && f.every((g, i) => g(x[i])), opt = (g: (x: unknown) => boolean) => (x: unknown): boolean => x === undefined || g(x);
  const signs = (x: unknown): boolean => x === '' || (typeof x === 'string' && /^[A-Za-z0-9_-]{14}$/.test(x)), key = (x: unknown): boolean => typeof x === 'string' && /^[a-z]([A-Z]|\d+)$/.test(x);
  const ROW: Record<string, (x: unknown) => boolean> = {
    fam: tup(key, S), anc: tup(key, key, opt(L(key))), pair: tup(key, key, oneOf(1, 2)), tie: tup(key, key, (x) => N(x) && Number.isInteger(x) && Math.abs(x as number) <= 100),
    res: tup(key, S, oneOf(0, 1), N, (x) => x === '' || key(x), signs, oneOf(1, 2, 3, 4, 5), oneOf(0, 1, 2, 3, 4), oneOf(0, 1), S, (x) => typeof x === 'string' && /^(w\d+|x[0-5]|p|s[01]?|r|)$/.test(x), L(key)),
    firm: tup(key, S, S, L(tup((x) => x === 'x' || key(x), N)), N, opt(S)), school: tup(S, N), near: tup(S, N, N), src: tup((x) => typeof x === 'string' && /^S\d+$/.test(x), S, N), prov: tup(S, S, oneOf('s', 'a'), S),
  };
  for (const id of IDS) {
    const raw = text(`data/fiction/${id}.json`), C = JSON.parse(raw) as CastFile & Record<string, unknown>;
    assert.ok(Buffer.byteLength(raw) <= SPEC[id].bytes, id + ' mérete'); assert.equal(C.id, id); assert.equal(C.lang, 'hu'); assert.equal(C.res.length, SPEC[id].people);
    for (const k of Object.keys(C)) assert.ok(['v', 'id', 'lang', 'town', 'office', ...Object.keys(ROW)].includes(k), `${id}: listán kívüli mező: ${k}`);
    for (const k of Object.keys(ROW)) for (const r of (C[k] as unknown[] | undefined) ?? []) assert.ok(ROW[k](r), `${id}.${k}: ${JSON.stringify(r)}`);
    assert.deepEqual(Object.keys(C.town).sort(), ['anchor', 'hosts', 'n', 'off', 'pop', 'quarters']); assert.ok(C.town.quarters.every(tup(S, N, N, N)));
    assert.ok(Math.abs(C.town.quarters.reduce((a, q) => a + q[1], 0) - 1) < 1e-9); assert.ok(Math.abs(C.town.quarters.reduce((a, q) => a + q[1] * q[2], 0) - 1) < 0.01, 'a jövedelmi szorzók átlaga 1'); assert.ok(Math.abs(C.school.reduce((a, q) => a + q[1], 0) - 1) < 1e-9);
    for (const k of Object.keys(C.office)) assert.ok(OFFICES.includes(k), k);
    assert.deepEqual(C, castOf(id)); assert.ok(Object.isFrozen(castOf(id).res[0][11]), 'a közös objektum nem módosítható');
  }
  assert.throws(() => castOf('nincs')); assert.throws(() => castOf('toString'));
});

test('az építők bájtra ugyanezt a két fájlt adják; a közös táblában nincs szereplő', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fic-'));
  try {
    for (const id of IDS) {
      const out = join(dir, id + '.json'), r = spawnSync(process.execPath, [fileURLToPath(new URL('tools/fiction/' + SPEC[id].tool, APP)), out], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr); assert.equal(readFileSync(out, 'utf8'), text(`data/fiction/${id}.json`));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const { DESC } = await import(new URL('tools/fiction/cast-riverdale.mjs', APP).href) as { DESC: Record<string, Record<string, number>> };
  const words = new Set(IDS.flatMap((id) => castOf(id).res.flatMap((r) => [r[0], r[1], ...r[1].split(' ')]))), C = castOf('riverdale');
  for (const d of Object.keys(DESC)) {
    assert.ok(!words.has(d) && !d.split(/[^A-Za-z]+/).some((x) => words.has(x)), d); const e = Object.entries(DESC[d]); assert.ok(e.length >= 1 && e.length <= 3);
    for (const [k, v] of e) assert.ok((TRAITS as readonly string[]).includes(k) && v !== 0 && Math.abs(v) <= 0.3, d);
  }
  assert.ok(text('tools/fiction/cast-riverdale.mjs').includes(`const TR = [${TRAITS.map((t) => `'${t}'`).join(', ')}];`), 'azonos vonássorrend');
  // a lap kézzel írt számai nem kerültek a fájlba; a profilok a közös határok között vannak
  const P = C.res.filter((r) => r[5]).map((r) => [...r[5]].map((_, k) => trait(stubUs('x'), { g: r[5] } as Res, k)));
  for (const v of P) { const m = v.reduce((a, b) => a + b, 0) / 14; assert.ok(m >= 0.395 && m <= 0.625); assert.ok(v.filter((x) => x > 0.56).length <= 9 && v.filter((x) => x < 0.44).length <= 9); for (const x of v) assert.ok(x > 0.09 && x < 0.91); }
  assert.equal(C.res.filter((r) => !r[5]).length, C.prov!.filter((p) => p[3] === 'd').length);
  // a szereplőlap nem hordozott sora: aki a nyitó helyzetben nem él, semmilyen alakban nem szerepel
  const canon = JSON.parse(text('tools/fiction/canon/riverdale-canon.json')) as { characters: { name: { v: string }; agent: boolean; presence: string }[] };
  const gone = canon.characters.filter((c) => !c.agent || c.presence === 'dead'); assert.equal(gone.length, 1); for (const c of gone) assert.ok(!text('data/fiction/riverdale.json').includes(c.name.v.split(' ')[0]));
});

test('hivatkozások, kiskorúak, tulajdon: minden sor következetes', () => {
  for (const id of IDS) {
    const C = castOf(id), res = new Set(C.res.map((r) => r[0])), anc = new Set(C.anc.map((a) => a[0])), fam = new Set(C.fam.map((f) => f[0])), firm = new Set(C.firm.map((f) => f[0]));
    assert.equal(res.size, C.res.length); assert.equal(new Set(C.res.map((r) => r[1])).size, C.res.length, 'egyedi nevek'); assert.equal(new Set([...res, ...anc, ...fam, ...firm]).size, res.size + anc.size + fam.size + firm.size, 'a kulcsok nem ütköznek');
    for (const r of C.res) {
      assert.ok(r[4] === '' || fam.has(r[4])); if (r[10][0] === 'w') assert.ok(firm.has(r[10])); assert.ok(r[9] === '' || r[9] === '*' || placeNames().includes(r[9]), r[9]);
      for (const p of r[11]) { assert.ok(res.has(p) || anc.has(p)); if (res.has(p)) assert.ok(r[3] - born(C, p) >= 17, 'szülő kora'); }
      const m = minorRow(C, r[0]); assert.equal(m, r[10][0] === 's', r[0] + ': tanuló = 18 év alatti'); if (m) { assert.equal(r[7], 0); const pa = r[11].filter((p) => res.has(p)); if (pa.length) assert.ok(pa.some((p) => C.res.find((x) => x[0] === p)![9] === r[9]), 'a gyermek valamelyik szülőjével él'); }
      if (r[9] !== '') assert.ok(r[10] !== 's0' && r[10] !== 's1' && r[10] !== 'p', 'máshol élőnek nincs helyi iskolája és közszolgálata');
    }
    const pairs = C.pair.flatMap(([a, b]) => [a, b]); assert.equal(new Set(pairs).size, pairs.length, 'mindenkinek egy párja lehet'); for (const k of pairs) assert.ok(res.has(k) && !minorRow(C, k));
    for (const [a, b, v] of C.tie) { assert.ok(res.has(a) && res.has(b) && a !== b); if (minorRow(C, a) || minorRow(C, b)) { assert.ok(v >= 0, 'kiskorú kapcsolata nem lehet negatív'); assert.ok(minorRow(C, a) && minorRow(C, b)); } }
    for (const f of C.firm) { assert.ok(Math.abs(f[3].reduce((a, o) => a + o[1], 0) - 100) < 1e-9); sectorOf(f[2]); for (const [o] of f[3]) if (o !== 'x') assert.ok(res.has(o) && !minorRow(C, o)); }
    for (const k of Object.values(C.office)) assert.ok(res.has(k) && !minorRow(C, k));
    assert.ok(C.firm.length <= FCAPS.firms && C.fam.length <= FCAPS.houses);
  }
});

test('nincs valós név, tiltott szótő és felirat nélküli azonos nevű település', () => {
  for (const id of IDS) {
    const C = castOf(id); assert.equal(castNames(id).size, C.res.length); for (const n of castNames(id)) assert.equal(isRealName(n), false, 'valós személy neve: ' + n);
    const { src, prov, ...rest } = C; void prov; void src;   // a forráscikkek címe idézet, nem a modul szövege
    for (const s of [...strings(rest), ...strings(FICTIONS[id])]) { assert.equal(realNameIn(s), null, s); assert.equal(FIC_BAD.exec(s), null, s); }
    for (const s of strings(src ?? [])) assert.equal(FIC_BAD.exec(s), null);
    const D = ficOf(id); assert.match(D.hu, /\(fiktív település\)$/); assert.equal(D.badge, 'fiktív – ' + C.town.n); assert.match(D.notice, /szimuláció/); assert.match(D.grade, /^fikció – .*nem dokumentált adat$/); assert.match(D.traits, /fikció|kitalált/);
  }
  for (const s of ['gyilkosság', 'Bűnügy', 'a drogos', 'öngyilkos', 'börtön']) assert.ok(FIC_BAD.test(s)); for (const s of ['megterhelés', 'abroncs', 'szabadnap']) assert.ok(!FIC_BAD.test(s));
});

test('az eredet teljes: minden oszlopnak és kivételnek van fajtája és szövege', () => {
  for (const id of IDS) {
    const C = castOf(id), own = ficOf(id).own; for (const c of KIND_COLS) { assert.ok([own, 'assumption'].includes(kindOf(id, c))); assert.ok(provText(id, c).length > 5); }
    assert.throws(() => kindOf(id, 'res.valami')); assert.throws(() => kindOf(id, 'toString'));
    for (const c of ['res.b', 'res.band', 'res.edu', 'firm.e', 'firm.fin', 'tie.v', 'town.pop', 'town.anchor', 'town.hosts', 'quarter.share', 'school.share', 'near.pop']) assert.equal(kindOf(id, c), 'assumption', c);
    for (const c of ['res.n', 'res.pa', 'res.job', 'firm.n', 'firm.own', 'office', 'school.n', 'town.n', 'pair']) assert.equal(kindOf(id, c), own, c);
    const keys: Record<string, Set<string>> = { res: new Set(C.res.map((r) => r[0])), firm: new Set(C.firm.map((f) => f[0])), office: new Set(['FC', 'FS', 'FJ', 'FM', 'FP', 'FH']), quarter: new Set(C.town.quarters.map((q) => q[0])), near: new Set(C.near.map((n) => n[0])) };
    for (const [c, k, s, w] of C.prov ?? []) { assert.ok(KIND_COLS.includes(c), c); assert.ok(keys[c.split('.')[0]].has(k), `${c}/${k}`); assert.ok(w in PROV_HU); assert.equal(kindOf(id, c, k), s === 's' ? own : 'assumption'); assert.ok(provText(id, c, k).includes(PROV_HU[w])); }
    for (const s of sourcesOf(id)) assert.match(s.url, /^https:\/\/en\.wikipedia\.org\/w\/index\.php\?oldid=\d+$/);
  }
  assert.equal(kindOf('kestrel', 'res.g'), 'cast'); assert.equal(kindOf('riverdale', 'res.g'), 'assumption'); assert.equal(sourcesOf('kestrel').length, 0); assert.ok(sourcesOf('riverdale').length > 10);
  // ismeretlen tulajdonos = külső tulajdonos, és ezt jelöli is
  const C = castOf('riverdale'); assert.deepEqual(C.firm.filter((f) => f[3][0][0] === 'x').map((f) => f[0]), C.prov!.filter((p) => p[0] === 'firm.own').map((p) => p[1]));
  assert.deepEqual(C.res.filter((r) => r[9] === '*').map((r) => r[0]), C.prov!.filter((p) => p[0] === 'res.place').map((p) => p[1]));
});

test('szereplő neve vagy adatkulcsa nem áll a modul forrásában', () => {
  const names = IDS.flatMap((id) => [...castNames(id), ...castOf(id).firm.map((f) => f[1])]);
  for (const f of readdirSync(new URL('src/usa/', APP)).filter((x) => x.startsWith('fiction') && x.endsWith('.ts'))) { const s = text('src/usa/' + f); for (const n of names) assert.ok(!s.includes(n), `${f}: ${n}`); }
});

test('nyitó állapot: mindenki jelen van, a képletek, a rokonság és a párok a fájlból következnek', () => {
  for (const id of IDS) {
    const C = castOf(id), o = openState(id), S = o.S, an = dayOf(2016, 9, 1); assert.equal(S.an, an); assert.equal(o.us.x!.fiction, S);
    assert.equal(Object.keys(S.r).length, SPEC[id].people); assert.equal(Object.keys(S.b).length, C.firm.length); assert.equal(S.nr, C.res.length + C.anc.length + 1);
    assert.deepEqual(JSON.parse(JSON.stringify(S)), S, 'egyszerű JSON'); assert.ok(!/null/.test(JSON.stringify(S))); assert.ok(Buffer.byteLength(JSON.stringify(S)) < FCAPS.bytes / 2);
    for (const r of C.res) {
      const x = S.r[o.id[r[0]]], kid = ageOf(x, an) < ADULT; assert.equal(kid, minorRow(C, r[0])); assert.equal(x.n, r[1]); assert.match(x.g, /^[A-Za-z0-9_-]{14}$/); if (r[5]) assert.equal(x.g, r[5]);
      assert.equal(x.w, kid ? 0 : BAND_WEALTH[r[6]]); assert.equal(x.loc, r[9] === '' ? -1 : x.loc); assert.equal(x.loc >= 0, r[9] !== '');
      if (kid) { assert.ok(x.j === undefined && x.pr === undefined && x.pid === undefined && x.o === '' && x.own === undefined && x.st === 's'); for (const h of HOLDS) assert.notEqual(mayHold(S, o.id[r[0]], h, an), null); } else assert.equal(x.o.length, 7);
      if (x.pr) { assert.equal(S.r[x.pr].pr, o.id[r[0]]); assert.equal(tieKinds(S, o.id[r[0]], x.pr)[0], 'p'); }
      if (x.j && /^b/.test(x.j)) assert.ok(S.b[x.j]);
    }
    for (const f of C.firm) { const b = S.b[o.fid[f[0]]], main = f[3].reduce((x, y) => (y[1] > x[1] ? y : x))[0]; assert.deepEqual({ k: b.k, d: b.d, z: b.z }, openingFirm(sectorOf(f[2]), f[4], main === 'x' ? OUT_BAND : C.res.find((r) => r[0] === main)![6])); assert.ok(Math.abs(b.o.reduce((a, x) => a + x[1], 0) - 1) < 1e-9); }
    for (const [a, b, v] of C.tie) assert.equal(getTie(S, o.id[a], o.id[b]), v / 100, 'a fájl kapcsolata megvan');
    for (const r of Object.keys(S.r)) assert.ok(tiesOf(S, r).length <= FCAPS.per); for (const k of Object.keys(S.t)) { const [a, b] = k.split('|'); assert.ok(Number(a.slice(1)) < Number(b.slice(1)) && S.r[a] && S.r[b]); assert.equal(S.t[k].length === 3, ageOf(S.r[a], an) >= 18 && ageOf(S.r[b], an) >= 18); }
    for (const k of Object.keys(C.office)) assert.equal(S.of[k].h, o.id[C.office[k]]); assert.deepEqual(o.empty, OFFICES.filter((x) => !(x in C.office)));
    assert.ok(Object.keys(S.h).length <= FCAPS.houses); for (const f of C.fam) if (C.res.filter((r) => r[4] === f[0]).length > 1) assert.ok(S.h[o.hid[f[0]]], 'többtagú család rangsorolt'); assert.equal(S.b[S.m.f].s, 4);
  }
  // minden sorsolás a magból következik; az eltolás a nyitó napot és a születéseket együtt viszi
  const a = openState('riverdale', { seed: 's1' }).S, b = openState('riverdale', { seed: 's1' }).S, c = openState('riverdale', { seed: 's2' }).S, d = openState('riverdale', { seed: 's1', shift: 10 }).S;
  assert.deepEqual(a, b); assert.notDeepEqual(a, c); assert.equal(d.an, dayOf(2026, 9, 1)); for (const i of Object.keys(a.r)) assert.equal(ageOf(a.r[i], a.an), ageOf(d.r[i], d.an));
  // az üres jelsor a szülőkből készül, magonként másként
  const blank = castOf('riverdale').res.find((r) => !r[5])!, o = openState('riverdale', { seed: 's1' }), i = o.id[blank[0]], g = blank[11].map((p) => o.S.r[o.id[p]].g); assert.equal(o.S.r[i].g, childSigns(rngFor(o.us, 'fic:child', i), g)); assert.notEqual(a.r[i].g, c.r[i].g);
});

test('a három befogadó megye helye és a helyettes sorok; az alkalmatlan megye elutasítva', () => {
  const pl = [3941, 3954, 3615];   // D 6.6: a tervben a motorral megmért helyettes települések
  castOf('riverdale').town.hosts.forEach((h, i) => { const at = hostAt(h); assert.equal(at.px.pl, pl[i]); assert.ok(at.px.face >= 0 && at.pop > 40000); assert.equal(hostBad(at.pop, 12000), null); const big = at.loc('*'); assert.ok(big >= 0 && big < 387); const o = openState('riverdale', { host: h }); assert.ok(Object.values(o.S.r).some((r) => r.loc === big)); });
  assert.notEqual(hostBad(30000, 1000), null); assert.notEqual(hostBad(50000, 12000), null); assert.throws(() => hostAt('99999'));
});

test('rokonság: közös névtelen felmenő, nagyszülő, házaspár; az archívum törlése után is', () => {
  for (const id of IDS) {
    const C = castOf(id), o = openState(id), S = o.S; let shared = 0;
    for (const a of C.anc) { const k = C.res.filter((r) => r[11].includes(a[0])).map((r) => o.id[r[0]]); for (const x of k) for (const y of k) assert.ok(kin(S, x, y)); if (k.length > 1) shared++; for (const g of a[2] ?? []) for (const x of k) assert.ok(kin(S, x, o.id[g]) && kin(S, o.id[g], x)); }
    assert.ok(shared >= 1); for (const [a, b] of C.pair) assert.ok(!kin(S, o.id[a], o.id[b]), 'a házastársak nem rokonok');
  }
  // szerkesztett család: nagyszülő (n1, n2) – gyermekek (n3, n4) – unokák (n5, n6) – dédunoka (n7); n8 idegen
  const S = { r: {}, a: [] } as unknown as FicState, put = (i: number, pa: number[], gp: number[]): void => { S.r['n' + i] = { pa: pa.map((x) => 'n' + x), gp: gp.map((x) => 'n' + x) } as Res; };
  put(3, [1, 2], []); put(4, [1, 2], []); put(5, [3], [1, 2]); put(6, [4], [1, 2]); put(7, [5], [3]); put(8, [], []); S.a = [{ i: 'n1', n: 'x', b: 0, fam: 'h1', car: [] }];
  const all = (): boolean[] => [kin(S, 'n5', 'n6'), kin(S, 'n3', 'n6'), kin(S, 'n5', 'n3'), kin(S, 'n7', 'n1'), kin(S, 'n8', 'n5')]; assert.deepEqual(all(), [true, true, true, true, false]);
  S.a = []; assert.deepEqual(all(), [true, true, true, true, false], 'archívum nélkül'); assert.ok(kin(S, 'n8', 'n8'));
  // a szülő archívumba kerül, majd onnan is kiesik: az unokatestvérek a tárolt nagyszülők miatt rokonok maradnak
  delete S.r.n3; delete S.r.n4; assert.ok(kin(S, 'n5', 'n6')); assert.ok(kin(S, 'n7', 'n3'));
});

test('jogosultság: kiskorú, idegen azonosító és máshol élő', () => {
  const o = miniTown(24, { seed: 'm' }), S = o.S, day = S.an, kid = Object.keys(S.r).find((i) => ageOf(S.r[i], day) < 18)!, ad = Object.keys(S.r).find((i) => ageOf(S.r[i], day) > 30)!;
  for (const h of HOLDS) { assert.match(mayHold(S, kid, h, day)!, /éves kor alatt/); assert.equal(mayHold(S, ad, h, day), null); for (const x of ['f12', 'r5', '', 'n999', 'toString', '__proto__']) assert.notEqual(mayHold(S, x, h, day), null, x); }
  const r = S.r[kid]; r.b = dayOf(2000, 9, 1); assert.notEqual(mayHold(S, kid, 'job', dayOf(2018, 8, 31)), null); assert.equal(mayHold(S, kid, 'job', dayOf(2018, 9, 1)), null); assert.notEqual(mayHold(S, kid, 'partner', dayOf(2020, 8, 31)), null); assert.equal(mayHold(S, kid, 'partner', dayOf(2020, 9, 1)), null);
  S.r[ad].loc = 3; assert.notEqual(mayHold(S, ad, 'office', day), null); assert.equal(mayHold(S, ad, 'job', day), null);
});

test('életkor, tényleges felkészültség, vonások a motor személye előtt és után', () => {
  const leap = { b: dayOf(2000, 2, 29) }; assert.equal(ageOf(leap, dayOf(2018, 2, 28)), 17); assert.equal(ageOf(leap, dayOf(2018, 3, 1)), 18); assert.equal(ageOf(leap, dayOf(1999, 1, 1)), -2);
  assert.ok(Math.abs(compEff(0.8, 14) - 0.44) < 1e-12); assert.equal(compEff(0.8, 25), 0.8); assert.equal(compEff(0.8, 60), 0.8); assert.ok(Math.abs(compEff(0.8, 6) - 0.44) < 1e-12); assert.ok(compEff(0.8, 18) > compEff(0.8, 17));
  const o = openState('kestrel'), S = o.S, us = o.us, i = Object.keys(S.r).find((x) => ageOf(S.r[x], S.an) > 30)!, r = S.r[i], all = (): number[][] => [TRAITS.map((_, k) => trait(us, r, k)), posOf(us, r), styOf(us, r)], before = all();
  us.ppl.a.f0 = { id: 'f0', g: r.g.slice(0, 7) + r.o } as UsPerson; r.pid = 'f0'; assert.deepEqual(all(), before); assert.equal(before[1].length, 4); assert.equal(before[2].length, 3);
  us.ppl.a.f0.g = '_'.repeat(6) + 'A' + '_'.repeat(7); assert.equal(trait(us, r, T.amb), 63 / 63); assert.equal(trait(us, r, T.soc), before[0][T.soc], 'a modul hét vonása a lakóé marad'); delete us.ppl.a.f0; assert.deepEqual(all(), before, 'hiányzó személynél a lakó jelei');
  const kid = Object.values(S.r).find((x) => x.o === '')!; assert.deepEqual(posOf(us, kid), [0.5, 0.5, 0.5, 0.5]);
  // gyermek vonásai: a szülők átlaga 0,35-ös súllyal
  const rng = new Rng('child'), hi = '5'.repeat(14); let m = 0; for (let k = 0; k < 400; k++) { const g = childSigns(rng, [hi, hi]); for (let j = 0; j < 14; j++) m += trait(us, { g } as Res, j) / 5600; } assert.ok(Math.abs(m - (0.35 * 57 / 63 + 0.65 * 0.5)) < 0.01, String(m));
});

test('kapcsolatok: kulcs, kerekítés, fajták, korlátok', () => {
  const S = { t: {} } as unknown as FicState; setTie(S, 'n10', 'n9', 0.123456); assert.equal(tieKey('n10', 'n9'), 'n9|n10'); assert.deepEqual(S.t, { 'n9|n10': ['', 0.1235] }); setTie(S, 'n9', 'n10', 5, 'p', 77); assert.deepEqual(S.t['n9|n10'], ['p', 1, 77]);
  setTie(S, 'n9', 'n10', 0); assert.deepEqual(S.t['n9|n10'], ['p', 0, 77], 'tárolt fajtával megmarad'); setTie(S, 'n9', 'n10', 0, ''); assert.deepEqual(S.t, {}); setTie(S, 'n1', 'n1', 1); assert.deepEqual(S.t, {});
  for (let i = 2; i <= 9; i++) setTie(S, 'n1', 'n' + i, i / 10); assert.equal(tiesOf(S, 'n1').length, FCAPS.per); setTie(S, 'n1', 'n20', 0.1); assert.equal(getTie(S, 'n1', 'n20'), 0, 'a gyengébb új nem fér be'); assert.equal(tiesOf(S, 'n1').length, 8);
  setTie(S, 'n1', 'n21', -0.5); assert.equal(getTie(S, 'n1', 'n21'), -0.5); assert.equal(getTie(S, 'n1', 'n2'), 0, 'a leggyengébb kiesik'); setTie(S, 'n1', 'n22', 0.01, 'p'); assert.equal(getTie(S, 'n1', 'n22'), 0.01); assert.equal(tiesOf(S, 'n1').length, 8);
  for (const k of Object.keys(S.t)) S.t[k][0] = 'c'; const was = JSON.stringify(S.t); setTie(S, 'n1', 'n30', 1, 'p'); assert.equal(JSON.stringify(S.t), was, 'csupa tárolt fajta mellett nincs hely, és semmi nem törlődik');
  S.t = {}; for (let a = 1; a <= 60; a++) for (let j = 1; j <= 4; j++) setTie(S, 'n' + a, 'n' + (a + j * 60), 0.2 + a / 100); assert.equal(Object.keys(S.t).length, FCAPS.ties);
});

test('a krónika írója minden tiltott esetet elutasít', () => {
  const o = miniTown(20, { seed: 'log' }), S = o.S, day = S.an, kid = Object.keys(S.r).find((i) => ageOf(S.r[i], day) < 18)!, ad = Object.keys(S.r).find((i) => ageOf(S.r[i], day) > 30)!, est: EnvVal = { v: 0.05, k: 'est' }, doc: EnvVal = { v: 0.05, k: 'doc' };
  const ok: FicLogIn = { d: day, k: 'firm.new', t: '{r0} céget alapított: Próba Bolt.', why: ['életkora 41 év', ['a munkanélküliség 5,0%', est], ['az országos növekedés 2,1%', doc]], r: [ad], b: ['b1'], wt: 0.5 };
  assert.equal(ficLog(S, ok), true); assert.deepEqual(S.L[0], { d: day, k: 'firm.new', t: ok.t, why: ['életkora 41 év', 'a munkanélküliség 5,0%' + EST_MARK, 'az országos növekedés 2,1%'], wt: 0.5, src: 'sim', r: [ad], b: ['b1'] }); assert.deepEqual(JSON.parse(JSON.stringify(S.L)), S.L);
  const real = 'Joseph Biden'; assert.ok(isRealName(real));
  const bad: [string, Partial<FicLogIn>, RegExp][] = [
    ['ok nélkül', { why: [] }, /0 ok/], ['öt ok', { why: ['1', '2', '3', '4', '5'] }, /5 ok/], ['szám nélküli ok', { why: ['a rossz idő miatt'] }, /szám nélküli/], ['szám nélküli becsült ok', { why: [['a munkanélküliség nőtt', est]] }, /szám nélküli/],
    ['hosszú szöveg', { t: 'a'.repeat(161) }, /161 jel/], ['hosszú ok', { why: ['1' + 'a'.repeat(160)] }, /161 jel/], ['a jelöléssel hosszú ok', { why: [['1' + 'a'.repeat(150), est]] }, /jel \(/],
    ['valós név a szövegben', { t: `${real} céget alapított.` }, /valós személy/], ['valós név az okban', { why: [`${real} 3 szavazata`] }, /valós személy/], ['ismeretlen fajta', { k: 'fight' }, /ismeretlen eseményfajta/], ['öröklött kulcs', { k: 'toString' }, /ismeretlen eseményfajta/],
    ['tiltott szótő', { t: 'Bűnügyi hír' }, /tiltott szótő/], ['feloldhatatlan helyőrző', { t: '{r1} céget alapított.' }, /helyőrző/], ['cég helyőrzője: megszűnése után nem volna feloldható', { t: 'Új tulajdonos: {b0}.' }, /helyőrző/], ['idegen helyőrző', { t: '{p0} céget alapított.' }, /helyőrző/], ['lakó neve', { t: `${S.r[ad].n} céget alapított.` }, /helyőrző helyett/],
    ['kiskorú', { r: [kid] }, /18 év alatti/], ['súly', { wt: NaN }, /súly/], ['nulla súly', { wt: 0 }, /súly/], ['üres', { t: ' ' }, /üres/],
  ];
  setStrict(true); for (const [n, x, re] of bad) assert.throws(() => ficLog(S, { ...ok, ...x }), re, n); assert.equal(S.L.length, 1); assert.equal(S.c.logBad, undefined);
  setStrict(false); try { for (const [n, x] of bad) assert.equal(ficLog(S, { ...ok, ...x }), false, n); } finally { setStrict(true); } assert.equal(S.L.length, 1); assert.equal(S.c.logBad, bad.length);
  // kiskorúval csak iskola, család, barátság, költözés
  for (const k of Object.keys(FIC_KINDS)) assert.equal(ficLogBad(S, { ...ok, k, r: [kid] }) === null, ['birth', 'family', 'friend', 'school', 'move', 'back'].includes(k), k); for (const k of Object.keys(FIC_KINDS)) assert.equal(ficLogBad(S, { ...ok, k, t: FIC_KINDS[k].hu }), null, k);
});

test('a krónika szövege a megjelenítéshez: élő, archivált és az archívumból is kikerült lakó', () => {
  const o = miniTown(20, { seed: 'szöveg' }), S = o.S, [a, b, x] = Object.keys(S.r).filter((i) => ageOf(S.r[i], S.an) > 20); ficLog(S, { d: S.an, k: 'tie', t: '{r0} és {r1} vetélytársak lettek.', why: ['{r2} 1 kapcsolata'], r: [a, b, x], wt: 0.5 }); const n = [a, b].map((i) => S.r[i].n);
  S.a.push({ i: b, n: n[1], b: S.r[b].b, fam: S.r[b].fam, car: [] }); delete S.r[b]; delete S.r[x]; assert.deepEqual(ficText(S, S.L[0]), [`${n[0]} és ${n[1]} vetélytársak lettek.`, `${OLD_NAME} 1 kapcsolata`]);
});

test('Riverdale: két nagykorú szülő–gyermek és testvér nyitó kapcsolata a szereplőlapé, a haragos is; kiskorúnál a közös alapérték áll', () => {
  const L = JSON.parse(text('tools/fiction/canon/riverdale-canon.json')) as { characters: { id: string; name: { v: string } }[]; relations: { a: string; b: string; type: string; strength: { v: number } }[] }, o = openState('riverdale', { fill: true }), S = o.S;
  const at = (id: string): string => { const n = L.characters.find((x) => x.id === id)!.name.v; return Object.keys(S.r).find((i) => S.r[i].n === n) ?? ''; }; let adult = 0, neg = 0, kid = 0;
  for (const r of L.relations) { const a = at(r.a), b = at(r.b); if (!a || !b || (r.type !== 'parent' && r.type !== 'sibling')) continue; const grown = ageOf(S.r[a], S.an) >= 18 && ageOf(S.r[b], S.an) >= 18; if (grown) { adult++; if (r.strength.v < 0) neg++; assert.equal(getTie(S, a, b), r.strength.v); } else { kid++; assert.equal(getTie(S, a, b), r.type === 'parent' ? 0.6 : 0.4); } }
  assert.ok(adult >= 3 && neg >= 1 && kid > 10, `${adult} ${neg} ${kid}`);
});

test('bekötetlen valósnév-próbával a krónika nem ír; a típusfájl önmagában betölthető', () => {
  const url = new URL('src/usa/fiction-types.ts', APP).href, r = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(url)}); try { m.ficLog({ r: {}, a: [], L: [], c: {} }, { d: 1, k: 'eco', t: 'x', why: ['1'], wt: 1 }); } catch (e) { console.log(e.message); }`], { encoding: 'utf8' });
  assert.match(r.stdout, /nincs bekötve/, r.stderr);
  const from = [...text('src/usa/fiction-types.ts').matchAll(/from '([^']+)'/g)].map((m) => m[1]).sort(); assert.deepEqual(from, ['../core/calendar.ts', '../core/dmath.ts', '../core/rng.ts', '../world/types.ts', './guard.ts', './types.ts', './util.ts']);
});

test('a krónika korlátai: a súllyal és korral legkisebb értékű esik ki, az előtörténet kerete 15', () => {
  const S = miniTown(12).S, e = (d: number, wt: number, pre?: 1): boolean => ficLog(S, { d, k: 'eco', t: 'Változás', why: ['1'], wt, ...(pre ? { pre } : {}) });
  for (let i = 0; i < 20; i++) e(S.an + i, 0.5 + i / 100, 1); assert.equal(S.L.length, FCAPS.pre); assert.ok(S.L.every((l) => l.wt >= 0.55 - 1e-9)); assert.equal(e(S.an + 30, 0.01, 1), false, 'a megtelt keretből ő szorul ki');
  const d = S.an + 15 * 365; for (let i = 0; i < 60; i++) e(d + i, 0.4); assert.equal(S.L.length, FCAPS.log); assert.ok(0.69 * dexp(-1) < 0.4); assert.equal(S.L.filter((l) => l.pre).length, 0, 'a régi bejegyzés elhalványul');
});

test('a tesztkészlet: csonk környezet, lépésnapok, betöltött helyek, szerkesztett település', () => {
  const v = stubEnv().vote('FM', [{ id: 'n1', v: 1, pa: '' }, { id: 'n2', v: 0, pa: '' }], 'k', 1); assert.ok(Math.abs(v.s[0] + v.s[1] - 1) < 1e-12 && Math.abs(v.s[0] - 1 / (1 + dexp(-1))) < 1e-12);
  assert.deepEqual(monthDays(dayOf(2016, 11, 15), 3), [dayOf(2016, 12, 1), dayOf(2017, 1, 1), dayOf(2017, 2, 1)]);
  for (const id of IDS) { const o = openState(id, { fill: true }); assert.equal(o.empty.length, 0); assert.ok(Object.keys(o.S.r).length <= FCAPS.res); for (const x of OFFICES) assert.equal(mayHold(o.S, o.S.of[x].h, 'office', o.S.an), null, x); const c = ctxOf(o.us, o.S, dayOf(2020, 3, 1), { g: { v: -0.02, k: 'sim' } }); assert.deepEqual([c.y, c.m, c.env.g.v, c.env.y, c.pre], [2020, 3, -0.02, 2020, false]); }
  for (const n of [12, 30, 64]) for (const seed of ['a', 'b', 'c']) {
    const o = miniTown(n, { seed }), S = o.S, R = Object.values(S.r); assert.equal(R.length, n); assert.deepEqual(JSON.parse(JSON.stringify(S)), S); assert.deepEqual(miniTown(n, { seed }).S, S);
    for (const r of R) if (ageOf(r, S.an) < 18) { assert.equal(r.pa!.length, 2); for (const p of r.pa!) assert.ok(ageOf(S.r[p], S.an) - ageOf(r, S.an) >= 18, 'szülő kora'); assert.ok(!r.j && !r.pr); } else assert.equal(r.o.length, 7);
    for (const x of OFFICES) assert.equal(mayHold(S, S.of[x].h, 'office', S.an), null); for (const b of Object.values(S.b)) for (const [i] of b.o) assert.equal(mayHold(S, i, 'firm', S.an), null); for (const i of Object.keys(S.r)) assert.ok(tiesOf(S, i).length <= FCAPS.per);
  }
  assert.equal(ENTRY_COST.length, 6);
});

test('a jellemrajzok egyensúlya: egyetlen profil sem tolódik el a közép fölé vagy alá', () => {
  for (const id of IDS) { const P = castOf(id).res.filter((r) => r[5]).map((r) => TRAITS.map((_, k) => A64.indexOf(r[5][k]) / 63)); assert.ok(P.length > 20); for (const [i, p] of P.entries()) { const m = p.reduce((a, b) => a + b, 0) / 14, hi = p.filter((x) => x > 0.555).length, lo = p.filter((x) => x < 0.445).length; assert.ok(hi <= 9 && lo <= 9 && m >= 0.39 && m <= 0.63, `${id}/${i}: ${hi}, ${lo}, ${m}`); assert.ok(p.every((x) => x >= 0.095 && x <= 0.905)); if (id === 'kestrel') assert.ok(Math.abs(m - 0.5) < 0.01, 'középre igazítva'); } }
});
