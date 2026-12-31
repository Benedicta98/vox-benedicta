/**
 * A zárt és a felfüggesztett rendek megnyílása (src/polity/court.ts, regime.ts, seed.ts): felfüggesztett alkotmányos rend és helyreállása, választás nyomás alatt, a megnyitás
 * folytatódása, tartós mozgósításhoz kötött váltás, világirányzat. A próbák állapotot állítanak be, és azt nézik, hogy az esély és a hatás az állapottal a várt irányban változik,
 * a kapuk nyílnak és zárulnak; kimenetet egyik sem ír elő.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { seedState, Rng } from '../src/core/rng.ts';
import { D, I, INDS, classify } from '../src/polity/dims.ts';
import { DRIVERS, LOW, ONWARD, TREND, afterElection, annul, coupKeep, crisisOf, govOf, noContest, onCoup, onwardWill, openUp, stepOnward, susOf, tilt, worldTrend, type Gov } from '../src/polity/regime.ts';
import { COURT_KINDS, LASTING, PRESSED, RESUME, courtOf, pressedHazard, resumeHazard, stepCourt } from '../src/polity/court.ts';
import { dayOf } from '../src/core/calendar.ts';
import { SUS_NOW, SUS_WAS, headSince, vdemAt, vdemSuspended } from '../src/polity/seed.ts';
import type { Country, Court, World } from '../src/world/types.ts';

const game = (seed: string, days = 35): World => { const w = newGame({ seed, mode: 'observer', country: 'DEU' }); for (let i = 0; i < days; i++) tick(w); return w; };
const W = game('nyitás-a');
/** próba egy ország másolatán: a világ és a véletlenfolyamok utána visszaállnak */
function on<T>(id: string, f: (c: Country, rc: Court, w: World) => T, seed = 'x'): T {
  const w = W, keep = structuredClone(w.countries[id]), day = w.day, rng = structuredClone(w.rng), nn = w.nation.news.length, demo = w.demo3 ? [...w.demo3] : undefined;
  for (const s of ['court', 'resume', 'pressed', 'annul']) w.rng[s] = seedState('próba/' + s + seed);
  try { return f(w.countries[id], w.countries[id].pol!.rc!, w); } finally { w.countries[id] = keep; w.day = day; w.rng = rng; w.nation.news.length = nn; w.demo3 = demo; }
}
const months = (c: Country, w: World, n: number, each: (m: number) => boolean | void): void => { for (let m = 0; m < n; m++) { w.day += 30; if (each(m) === false) return; stepCourt(w, c, govOf(w, c), crisisOf(c)); } };
const last = (c: Country, k: string) => [...c.pol!.log].reverse().find((e) => e.k === k);
const flat = (w: World): void => { w.demo3 = [0.5, 0.5]; };

test('felfüggesztett rend a kezdőnapon: a dokumentált idősorból, szabály szerint; a szintek a törés előtti évből valók', () => {
  let n = 0; for (const c of Object.values(W.countries)) { const P = c.pol!, s = vdemSuspended(c.id, W.start); if (c.id === W.focus) continue;
    if (P.sus?.k === 'doc') { n++; assert.ok(s, c.id); assert.ok(P.regime >= 4, c.id); assert.ok((vdemAt(c.id, 'elect', 2025) ?? 1) < SUS_NOW); assert.equal(P.sus.y, s.y); assert.ok(P.pre![I.elect] >= SUS_WAS, `${c.id}: ${P.pre![I.elect]}`); assert.equal(P.pre![I.opp], vdemAt(c.id, 'opp', s.y - 1)); assert.equal(P.junta, undefined, `${c.id}: a program nem állít katonai vezetést a kezdőnapon`); assert.ok(P.sus.d < W.start);
      assert.notEqual(courtOf(W, c.id)!.kind, 'katonai vezetés', c.id); }
    else if (s) assert.ok(P.regime < 4 || ['oneparty', 'absolute', 'theocratic'].includes(c.inst.system) || P.log.length > 0 || headSince(c.id, W.start) >= dayOf(2026, 1, 1), `${c.id}: a szabály felfüggesztett rendet ad, az állapot hiányzik`); }
  assert.ok(n >= 8, `felfüggesztett rendek: ${n}`);
  for (const id of ['CHN', 'SAU', 'PRK', 'CUB', 'RUS']) assert.equal(W.countries[id].pol!.sus, undefined, `${id}: nem volt a közelmúltban felfüggesztett választás`);
});

test('a helyreállás esélye az állapotból: a törés utáni félévben nulla, utána a legnagyobb és az évekkel fogy; ellenzéki jogok, mozgósítás, elégedetlenség és gyenge szorítás növeli', () => {
  on('NER', (c, rc, w) => { flat(w); const P = c.pol!, h = (): number => resumeHazard(w, c, rc); P.i[I.opp] = 0.45; P.mob = 0.1; c.satisfaction = 45; rc.g = 0.45; rc.soc = 0.4;
    P.sus = { d: w.day - RESUME.wait + 10, k: 'coup' }; assert.equal(h(), 0, 'fél éven belül nincs'); P.sus.d = w.day - 250; const y1 = h(); P.sus.d = w.day - 3 * 365; const y3 = h(); P.sus.d = w.day - 10 * 365; const y10 = h();
    assert.ok(y1 > 1.5 * y3 && y3 > 1.2 * y10 && y10 > 0, `${y1} ${y3} ${y10}`); P.sus.d = w.day - 2 * 365; const b = h(), up = (f: () => void, why: string, r = 1.1): void => { const k = structuredClone([P, c.satisfaction, rc]) as [typeof P, number, Court]; f(); assert.ok(h() > r * b, why); P.i = k[0].i; P.mob = k[0].mob; c.satisfaction = k[1]; rc.g = k[2].g; };
    up(() => { P.i[I.opp] = 0.6; }, 'ellenzéki jogok'); up(() => { P.mob = 0.5; }, 'mozgósítás', 2); up(() => { c.satisfaction = 34; }, 'elégedetlenség'); up(() => { rc.g = 0.2; }, 'gyenge szorítás');
    P.i[I.opp] = 0.05; assert.ok(h() < 0.15 * b, 'szervezett ellenzék nélkül alig'); P.tr = { k: 'opening', until: w.day + 9 }; assert.equal(h(), 0); });
  // sok ismétlés: ötéves próbákban a szervezkedni tudó ellenzék mellett jóval gyakoribb a visszatérés
  const back = (opp: number): number => { let n = 0; for (let s = 0; s < 60; s++) on('NER', (c, rc, w) => { flat(w); const P = c.pol!; P.sus = { d: w.day, k: 'coup' }; months(c, w, 60, () => { P.i[I.opp] = opp; P.mob = 0.1; c.satisfaction = 45; rc.g = 0.45; return !P.tr; }); if (last(c, 'restore')) n++; }, 's' + s); return n; };
  const hi = back(0.6), lo = back(0.1); assert.ok(hi >= 20 && lo <= 10 && hi > lo + 15, `ellenzéki jogok 60: ${hi}/60, 10: ${lo}/60`);
});

test('hatalomátvétel és megsemmisített választás felfüggeszti a rendet; a helyreállás a törés előtti szinteket állítja vissza, a szöveg csak a modell saját hatalomátvételénél katonai', () => {
  const mil = on('GHA', (c, _rc, w) => { const P = c.pol!, i = [...P.i]; onCoup(w, c, ['próba: 1']); assert.equal(P.sus!.k, 'coup'); assert.equal(P.sus!.d, w.day); assert.deepEqual(P.pre, i); assert.ok(Math.abs(P.i[I.elect] - coupKeep(i) * i[I.elect]) < 1e-9 && P.i[I.elect] < 0.35, 'K9: a megmaradó választási keret a törés előtti ellensúlyokból'); assert.equal(noContest(c), true, 'katonai vezetés alatt nincs kormányt adó választás');
    w.day += 400; onCoup(w, c, ['próba: 2']); assert.deepEqual(P.pre, i, 'újabb törés után is az eredeti rend a mérce'); assert.equal(P.sus!.d, w.day);
    P.regime = 4; openUp(w, c, new Rng('r'), 'restore', ['próba 1']); assert.equal(P.sus, undefined); assert.equal(P.junta, undefined); assert.equal(P.pre, undefined); assert.ok(P.i[I.elect] >= 0.89 * i[I.elect]); return last(c, 'restore')!.t; });
  assert.match(mil, /katonai vezetés átadja a hatalmat/);
  const doc = on('BFA', (c, _r, w) => { assert.equal(c.pol!.sus?.k, 'doc'); openUp(w, c, new Rng('r'), 'restore', ['próba 1']); return last(c, 'restore')!.t; });
  assert.match(doc, /felfüggesztett alkotmányos rend/); assert.doesNotMatch(doc, /katona/);
  const weak: Gov = { dem: 0.05, law: 0.05, pop: 0.6, share: 0.7, tenure: 12, names: 'próba', party: true }; let hit = 0;
  for (let s = 0; s < 12; s++) on('TUR', (c, _r, w) => { const P = c.pol!; P.regime = 3; P.mob = 0; for (const k of [I.courts, I.parl, I.checks, I.press, I.civil]) P.i[k] = 0.15; const i = [...P.i]; c.stability = 0.7; delete P.tr; if (annul(w, c, weak)) { hit++; assert.equal(P.sus!.k, 'annul'); assert.deepEqual(P.pre, i); assert.equal(P.junta, undefined); assert.ok(govOf(w, c).party, 'a kormányoldal hivatalban marad'); } }, 'a' + s);
  assert.ok(hit > 3, `megsemmisített választás: ${hit}/12`);
  // a törés után megmaradt, tényleg megtartott választás is véget vet a felfüggesztett rendnek
  on('TUR', (c, _r, w) => { const P = c.pol!; P.regime = 3; delete P.tr; P.junta = w.day - 800; delete P.sus; assert.equal(susOf(P)!.k, 'coup', 'régi mentés: a katonai vezetés kezdetéből'); afterElection(w, c, new Rng('v'), { change: true, stolen: false, before: {}, wasGov: [] }); assert.equal(P.junta, undefined); assert.ok(last(c, 'resume')!.why.every((x) => /\d/.test(x))); });
});

test('választás nyomás alatt: szervezett ellenzék nélkül, megtorlás után, átmenetben és felfüggesztett rendben nincs; az esélyt minden mozgató növeli', () => {
  on('EGY', (c, rc, w) => { flat(w); const P = c.pol!, K = 0.3, h = (k = K): number => pressedHazard(w, c, rc, k); P.regime = 4; P.mob = 0.1; rc.g = 0.45; rc.soc = 0.4; P.i[I.opp] = 0.5; const b = h(); assert.ok(b > 0.004 && b < 0.05, `havi esély: ${b}`);
    P.i[I.opp] = PRESSED.from; assert.equal(h(), 0, 'küszöb'); P.i[I.opp] = 0.03; assert.equal(h(), 0); P.i[I.opp] = 0.3; assert.ok(h() > 0 && h() < 0.35 * b); P.i[I.opp] = 0.5;
    assert.ok(h(0.7) > 1.2 * b, 'válság'); P.mob = 0.4; assert.ok(h() > 1.3 * b, 'mozgósítás'); P.mob = 0.1; rc.soc = 0.8; assert.ok(h() > 1.1 * b, 'részvétel iránti igény'); rc.soc = 0.4; rc.g = 0.75; assert.ok(h() < 0.7 * b, 'szorítás'); rc.g = 0.45;
    (P.last ??= {}).crack = w.day - 200; assert.equal(h(), 0, 'megtorlás utáni év'); P.last.crack = w.day - 500; assert.equal(h(), b); P.tr = { k: 'opening', until: w.day + 5 }; assert.equal(h(), 0, 'átmenet'); delete P.tr; P.sus = { d: w.day - 900, k: 'annul' }; assert.equal(h(), 0, 'felfüggesztett rend'); delete P.sus;
    { const s0 = P.since, d0 = w.day; w.day += 60 * 365; (P.last ??= {}).crack = d0 - 5000; P.since = w.day - 365; const young = h(); P.since = w.day - 8 * 365; const mid = h(); P.since = w.day - 30 * 365; const old = h(); assert.ok(young > 1.3 * mid && mid > 1.5 * old && old > 0, `a rendszer korával csökken: ${young} ${mid} ${old}`); w.day = d0; P.since = s0; P.last.crack = d0 - 500; } P.regime = 3; assert.equal(h(), 0, 'csak zárt rendszerben'); });
  const w0 = W.countries.CHN; assert.equal(pressedHazard(W, w0, w0.pol!.rc!, 1), 0, 'ahol az ellenzéki jogok szintje a kínai kezdőérték közelében van, a mechanizmus zárva marad');
  // próbasorozat: tíz év alatt erős ellenzéki jogok mellett többnyire megtörténik, küszöb alatt soha
  const run = (opp: number): number => { let n = 0; for (let s = 0; s < 40; s++) on('EGY', (c, rc, w) => { flat(w); const P = c.pol!; months(c, w, 60, () => { P.i[I.opp] = opp; P.mob = 0.1; c.satisfaction = 44; c.stability = 0.6; rc.g = 0.45; return !P.tr; }); if (last(c, 'pressed')) { n++; assert.ok(last(c, 'pressed')!.why.every((x) => /\d/.test(x)), 'az okok számszerűek'); } }, 'p' + s); return n; };
  const hi = run(0.55), lo = run(0.12); assert.ok(hi >= 14, `erős ellenzéki jogok: ${hi}/40`); assert.equal(lo, 0);
});

test('a nyomás alatt engedett választás korlátozott: a vezetés marad, a feltételek egyenlőtlenek, a választás után versengő autoriter rendszer áll elő; a szabad megnyitás ennél többet ad', () => {
  const go = (kind: 'pressed' | 'opening'): { t: number; cls: number; el: number; gov: boolean; el0: number } => on('EGY', (c, _r, w) => { const P = c.pol!; P.i = INDS.map((k) => (k === 'corr' ? 0.8 : k === 'opp' ? 0.35 : k === 'elect' ? 0.05 : 0.22)); openUp(w, c, new Rng('o'), kind, ['próba 1']); assert.equal(noContest(c), false, 'a választást megtartják'); const t = tilt(c), el0 = P.i[I.elect], gov = c.parties.some((p) => p.inGov);
    afterElection(w, c, new Rng('v'), { change: false, stolen: false, before: {}, wasGov: [] }); assert.equal(P.tr, undefined); assert.equal(P.on, w.day); assert.ok(last(c, 'founding')); return { t, cls: classify(P.i, !!P.unel), el: P.i[I.elect], gov, el0 }; });
  const a = go('pressed'), b = go('opening'); assert.ok(a.t > 1.1 && b.t === 1, `a hivatalban lévők előnye: ${a.t.toFixed(2)} / ${b.t}`); assert.ok(a.gov); assert.equal(a.cls, 3); assert.ok(Math.abs(a.el - LOW.found) < 0.01 && a.el0 <= LOW.elect && b.el >= 0.6 && b.cls <= 2, JSON.stringify([a, b]));
  on('KWT', (c, _r, w) => { const P = c.pol!; delete P.sus; openUp(w, c, new Rng('o'), 'pressed', ['próba 1']); assert.equal(P.unel, 1, 'az uralkodó tovább kormányoz'); assert.equal(P.form, 'monarchy'); assert.ok(c.inst.lower.elected); assert.ok(classify(P.i, true) >= 3); assert.ok(last(c, 'pressed')!.fx.some((x) => /uralkodónál marad/.test(x))); });
});

test('a megnyitás folytatódása az új kormány elkötelezettségétől és a réstől függ; hatalomátvétel és három év megállítja', () => {
  const g = (v: number): Gov => ({ dem: v, law: v, pop: 0.4, share: 0.6, tenure: 0, names: 'próba', party: true });
  const year = (commit: number, lvl: number): number => on('EGY', (c, _r, w) => { const P = c.pol!; delete P.unel; P.i = INDS.map((k) => (k === 'corr' ? 0.6 : lvl)); P.on = w.day; const x = P.i[I.press]; for (let m = 0; m < 12; m++) { w.day += 30; stepOnward(w, c, g(commit)); } if (commit > 0.5) assert.ok(P.cum!.onward[I.press] > 0); assert.equal(P.i[I.elect], lvl, 'a választások tisztaságát nem ez mozgatja'); return P.i[I.press] - x; });
  assert.equal(year(0.35, 0.3), 0, 'gyenge elkötelezettség'); const mid = year(0.58, 0.2), hi = year(0.85, 0.2), high = year(0.85, 0.6); assert.ok(hi > mid + 0.03 && mid > 0.02, `${mid} ${hi}`); assert.ok(high < 0.6 * hi && high > 0, `alacsony szintről ${hi}, magasról ${high}`);
  assert.equal(onwardWill({ ...g(0.9), party: false }), 0);
  // az alapító választásig az átmenet politikai erőinek elkötelezettsége számít
  const interim = (v: number): number => on('EGY', (c, _r, w) => { const P = c.pol!; P.i = INDS.map(() => 0.2); openUp(w, c, new Rng('i'), 'pact', ['próba 1']); assert.equal(P.on, w.day); for (const p of c.parties) if (p.ideo) { p.ideo.v[D.dem] = v; p.ideo.v[D.law] = v; } const x = P.i[I.courts]; for (let m = 0; m < 10; m++) { w.day += 30; stepOnward(w, c, g(0.1)); } return P.i[I.courts] - x; });
  assert.equal(interim(0.3), 0); assert.ok(interim(0.8) > 0.05, `${interim(0.8)}`);
  on('EGY', (c, _r, w) => { const P = c.pol!; P.on = w.day - ONWARD.years * 366; stepOnward(w, c, g(0.9)); assert.equal(P.on, undefined, 'a lendület elfogyott'); P.on = w.day; onCoup(w, c, ['próba 1']); assert.equal(P.on, undefined, 'a hatalomátvétel megszakítja'); });
});

test('a tüntetésekkel kikényszerített váltáshoz tartós mozgósítás kell: az első hónapokban nem következhet be, hónapok után igen; a számláló megszakad', () => {
  const run = (n: number): { rev: number; first: number } => { let rev = 0, first = 99; for (let s = 0; s < 60; s++) on('EGY', (c, rc, w) => { flat(w); const P = c.pol!; delete rc.hot; months(c, w, n, () => { P.mob = 0.8; P.i[I.opp] = 0.1; rc.g = 0.15; c.satisfaction = 40; c.stability = 0.4; for (const b of rc.b) { b.loy = 0.3; b.m = 0; } (P.last ??= {}).crack = w.day; P.last.concede = w.day; P.last.palace = w.day; P.last.succ = w.day; return !P.tr && !rc.cr; });
    if (last(c, 'revolt')) { rev++; first = Math.min(first, rc.hot ?? 99); assert.match(last(c, 'revolt')!.why[0], /\d+ hónapja nagy a mozgósítás/); } }, 'm' + s); return { rev, first }; };
  assert.equal(run(LASTING.from).rev, 0, 'az első hónapokban nincs'); const long = run(12); assert.ok(long.rev >= 30, `tartós mozgósítás: ${long.rev}/60`); assert.ok(long.first > LASTING.from);
  on('EGY', (c, rc, w) => { flat(w); const P = c.pol!; delete rc.hot; P.tr = undefined; months(c, w, 2, (m) => { P.mob = m ? 0.1 : 0.6; }); assert.equal(rc.hot, undefined, 'a lankadó tiltakozás nullázza'); });
});

test('világirányzat: változatlan világban a szorzó 1, emelkedőben nagyobb, süllyedőben kisebb, korlátok között; három évnyi havi érték kerül a mentésbe', () => {
  const w = { demo3: [0.55, 0.55] } as World, f = (a: number, b: number): number => { w.demo3 = [a, b]; return worldTrend(w); };
  assert.equal(f(0.55, 0.55), 1); assert.ok(Math.abs(f(0.55, 0.5599) - 1.69) < 0.02, 'a dokumentált esélyhányados'); assert.ok(f(0.55, 0.545) < 0.8); assert.equal(f(0.5, 0.9), TREND.hi); assert.equal(f(0.9, 0.5), TREND.lo); assert.equal(worldTrend({} as World), 1);
  assert.ok(W.demo3!.length >= 1 && W.demo3!.every((x) => x > 0.4 && x < 0.7)); on('EGY', (c, rc, v) => { const P = c.pol!; P.regime = 4; P.i[I.opp] = 0.5; v.demo3 = [0.5, 0.5]; const a = pressedHazard(v, c, rc, 0.3); v.demo3 = [0.5, 0.51]; assert.ok(pressedHazard(v, c, rc, 0.3) > 1.5 * a); });
});

test('régi mentés: az új mezők nélkül is betölthető és fut; a felfüggesztett rend pótlódik; megszakítva és folytatva ugyanaz a világ', () => {
  const w = game('nyitás-b', 200); for (const c of Object.values(w.countries)) { const P = c.pol!; delete P.sus; delete P.on; delete P.rc?.hot; if (!P.junta) delete P.pre; } delete w.demo3; delete w.sus0; delete w.rng.resume; delete w.rng.pressed;
  const a = JSON.parse(JSON.stringify(w)) as World; for (let i = 0; i < 70; i++) tick(a); assert.ok(Object.values(a.countries).some((c) => c.pol!.sus?.k === 'doc' && c.pol!.pre)); assert.ok(a.demo3!.length >= 2 && a.demo3!.length <= TREND.months + 1);
  const b = JSON.parse(JSON.stringify(a)) as World; for (let i = 0; i < 70; i++) { tick(a); tick(b); } assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('a krónika és a felület ismeri az új fajtákat és mozgatókat', () => {
  const ui = readFileSync(new URL('../src/ui/s-ideo.ts', import.meta.url), 'utf8'); for (const k of ['pressed', 'resume']) { assert.ok(COURT_KINDS.has(k)); assert.ok(new RegExp(`\\b${k}: '`).test(ui), k); } for (const k of ['pressed', 'onward', 'entrench', 'restore']) assert.ok(DRIVERS[k]?.length > 10, k);
});
