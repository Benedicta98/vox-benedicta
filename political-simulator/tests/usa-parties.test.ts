/** Az amerikai mély modell pártjai: kezdőállapot, áramlatok hosszú távú mozgása, kiválás, beolvadás, a valós személyekre vonatkozó szabály. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { Rng } from '../src/core/rng.ts';
import type { World } from '../src/world/types.ts';
import { buildRoot } from '../src/usa/init.ts';
import { run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { validate } from '../src/usa/check.ts';
import { encYear, enp } from '../src/usa/util.ts';
import { CAPS, UNKNOWN, type UsState } from '../src/usa/types.ts';
import { OF, USPS, stOf } from '../src/usa/office.ts';
import { houseSeats, partyCodes, realKey, realNames, senateSeats } from '../src/usa/data.ts';
import * as P from '../src/usa/parties.ts';
import * as PP from '../src/usa/people.ts';
import * as RU from '../src/usa/rules.ts';
import * as SE from '../src/usa/seats.ts';

setStrict(true);
const D = 'USA-0', R = 'USA-1';
/** A körzetszámokat a népszámlálási modul tölti; a próba a dokumentált 2020-as beosztást adja meg, amíg azt nem tölti be senki. */
const root = (w: World): UsState => { const us = buildRoot(w), n = new Array<number>(56).fill(0); for (const s of houseSeats(119)) n[s.st]++; us.geo.cd.n = n; for (let i = 0; i < 56; i++) us.st[i].hs = n[i]; return us; };
const BASE = newGame({ seed: 'usa-parties', mode: 'observer', country: 'HUN' });
/** `full`: a dokumentált kezdőállapottal (start.ts); különben csak a gyökér és a pártok. */
function world(seed = 'usa-parties', full = false): { w: World; us: UsState } {
  const w = structuredClone(BASE); w.seed = seed; const us = root(w); PARTY_INIT(w, full); return { w, us };
}
/** A `run('init')` minden betöltött modult futtat; a tiszta pártpróbákhoz a helyek nem kellenek, ezért a pártok kezdőállapota egyszer, még a dokumentált kezdőállapot moduljának betöltése előtt készül el. */
const par0 = ((): string => { const v = structuredClone(BASE), u = root(v); run('init', v); return JSON.stringify([u.par, u.x!.parties, u.st.map((s) => s.org)]); })();
await import('../src/usa/start.ts');
function PARTY_INIT(w: World, full: boolean): void {
  if (full) { run('init', w); return; }
  const [par, x, org] = JSON.parse(par0) as [UsState['par'], NonNullable<NonNullable<UsState['x']>['parties']>, UsState['st'][number]['org'][]], us = w.us!;
  us.par = par; (us.x ??= {}).parties = x; us.st.forEach((s, i) => { s.org = org[i]; });
}
const nextMonth = (w: World): void => { const t = ymd(w.day); w.day = t.m === 12 ? dayOf(t.y + 1, 1, 1) : dayOf(t.y, t.m + 1, 1); };
const month = (w: World): void => { nextMonth(w); run('month', w); w.us!.at.m = w.day; };
const own = (w: World): string[] => validate(w).filter((e) => /^parties:|^core:parties/.test(e) || /áramlat|szervezet/.test(e));
const near = (a: readonly number[], b: readonly number[], e: number, m: string): void => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= e, `${m}: ${a} ≠ ${b}`));
const sum = (a: readonly number[]): number => a.reduce((s, v) => s + v, 0);
/** Kitalált képviselő egy a kezdőnapon betöltetlen képviselőházi helyen (CA-34, CO-4, FL-20, TX-23); foglalt helyről valós személyt a próba sem távolít el. */
function member(w: World, of: string, party: string, cu: string): string {
  const a = PP.create(w, { st: stOf(of.slice(2, 4)), party, cu, key: of + '@próba' })!; SE.seat(w, of, a.id, party, { by: 'el', src: 'sim', why: ['próba: 1 hely'] }); return a.id;
}

test('kezdőállapot: a program a motor pártprofilja és egyben az áramlatok súlyozott átlaga', () => {
  const { w, us } = world(), v = (i: number): number[] => w.countries.USA.parties.find((p) => p.id === 'USA-' + i)!.ideo!.v;
  for (const [i, id] of [[0, D], [1, R]] as const) {
    const p = P.party(us, id), c = P.currents(p); near(p.pos, v(i).slice(0, 4), 0.0005, id); near(p.sty, [v(i)[4], v(i)[7], v(i)[6], v(i)[5]], 0.0005, id);
    for (let a = 0; a < 4; a++) assert.ok(Math.abs(sum(c.map((x) => x.w * x.pos[a])) - p.pos[a]) < 0.001);
    assert.equal(c.length, 4); const e = enp(c.map((x) => x.w)); assert.ok(e > 2.5 && e < 4, `${id}: ${e}`); assert.equal(p.eng, 1);
  }
  assert.ok(Math.abs(P.polarisation(us) - 0.925) < 0.005, String(P.polarisation(us)));
  assert.ok(Math.abs(P.dist(P.party(us, D).pos, P.party(us, R).pos) - 0.347) < 0.005);
  const col = partyCodes(); for (const p of us.par) { const c = col.find((x) => x.code === p.code)!; assert.equal(p.n, c.hu); assert.equal(p.only, c.only); assert.equal(p.real, 1); }
  assert.ok(us.par.length <= CAPS.parties); assert.deepEqual(own(w), []);
});

test('tagállami szervezetek: összetétel, irány, területi pártok, jelöltállítás', () => {
  const { w, us } = world(), id = (c: string): string => us.par.find((p) => p.code === c)!.id, PR = stOf('PR'), VT = stOf('VT');
  for (let st = 0; st < 56; st++) for (const p of [D, R]) { const m = P.stateMix(us, st, p); assert.equal(m.length, 4); assert.ok(Math.abs(sum(m) - 1) < 1e-9); }
  // a tagállami pártok iránya eltér: az északkeleti republikánus szervezet mérsékeltebb a délinél
  assert.ok(P.mainAxis(P.statePos(us, stOf('MA'), R)) < P.mainAxis(P.statePos(us, stOf('AL'), R)));
  assert.ok(P.orgOf(us, stOf('WY'), R) > P.orgOf(us, stOf('WY'), D) && P.orgOf(us, stOf('HI'), D) > P.orgOf(us, stOf('HI'), R));
  for (let st = 0; st < 51; st++) { const v = P.viable(w, st); assert.ok(v.includes(D) && v.includes(R) && v.includes(id('L')) && v.includes(id('G')), String(st)); assert.ok(!v.includes(id('PNP'))); assert.equal(v.includes(id('PRG')), st === VT); }
  assert.deepEqual(P.viable(w, PR).filter((p) => us.par.find((q) => q.id === p)!.only === PR).length, 4); assert.equal(P.viable(w, PR)[0], id('PNP'));
});

test('címkék, frakciók, áramlat sorsolása', () => {
  const { us } = world(); assert.equal(P.label(us, '').n, 'független'); assert.equal(P.label(us, UNKNOWN).n, 'nincs dokumentált adat'); assert.throws(() => P.party(us, 'nincs'));
  let ind = 0;
  // a két független szenátor dokumentáltan a demokrata frakcióhoz csatlakozott; ismeretlen személy és megszűnt párt: 'oth'
  for (const s of senateSeats(119)) if (s.party === 'I') { ind++; assert.equal(P.groupOf(us, 'r' + realKey(s.gi), ''), D); } assert.equal(ind, 2); assert.equal(P.groupOf(us, 'f999', ''), 'oth'); assert.equal(P.groupOf(us, 'f999', 'USA-X'), 'oth'); assert.equal(P.groupOf(us, 'f999', R), R);
  assert.equal(P.caucusWith(us, D), D); assert.equal(P.caucusWith(us, '', [0.3, 0.3, 0.3, 0.4]), D); assert.equal(P.caucusWith(us, '', [0.7, 0.6, 0.6, 0.7]), R); assert.equal(P.caucusWith(us, ''), '');
  const n: Record<string, number> = {}, N = 20_000, r = new Rng('sorsolás'); for (let i = 0; i < N; i++) { const c = P.drawCurrent(us, 4, D, r.f()); n[c] = (n[c] ?? 0) + 1; }
  const m = P.stateMix(us, 4, D); P.party(us, D).cur.forEach((c, i) => assert.ok(Math.abs(n[c.id] / N - m[i]) < 0.015)); assert.ok(P.drawCurrent(us, 4, D, 0) && P.drawCurrent(us, 4, D, 1));
  assert.equal(P.drawCurrent(us, 4, D, 0.1, [0, 0, 0, 0]) !== '', true);
});

test('feedMix: a kezdőnapon közvetlen és a programot nem mozdítja, később lassú', () => {
  const { w, us } = world(), p = P.party(us, D), pos = [...p.pos], sty = [...p.sty], nat = [0.4, 0.3, 0.2, 0.1];
  P.feedMix(w, D, nat, us.st.map(() => [0.1, 0.2, 0.3, 0.4])); near(p.cur.map((c) => c.wb), nat, 1e-9, 'wb'); near(p.pos, pos, 0.0005, 'program'); near(p.sty, sty, 0.0005, 'stílus'); near(us.st[7].org[D].c, [0.1, 0.2, 0.3, 0.4], 1e-9, 'tagállam');
  P.feedMix(w, D, [1, 0, 0, 0], []); assert.ok(p.cur[0].wb > 0.4 && p.cur[0].wb < 0.41, String(p.cur[0].wb));
  month(w); for (let i = 0; i < 12; i++) P.feedMix(w, D, [1, 0, 0, 0], us.st.map(() => [1, 0, 0, 0])); assert.ok(p.cur[0].wb < 0.5 && us.st[7].org[D].c[0] < 0.25); assert.deepEqual(own(w), []);
});

test('lendület és hitelvesztés: korlátos és lecseng', () => {
  const { w, us } = world(); P.pushCurrent(w, D, 'a', { mom: 5, lost: 3 }); const c = P.current(us, D, 'a')!; assert.equal(c.mom, 1); assert.equal(c.lost, 3);
  P.discredit(w, D, 0.4, ['próba: 40 pont']); for (let i = 0; i < 36; i++) month(w);
  assert.ok(Math.abs(c.mom - 0.5) < 0.02, String(c.mom)); assert.ok(P.party(us, D).dis < 0.4 * 0.62 && P.party(us, D).dis > 0.4 * 0.56); assert.ok(c.lost! < 3); assert.equal(us.log.e.length, 1);
});

/** Mesterséges választók: pártonként 160 pont a saját középpontja körül, amely lassan bolyong; a havi visszajelzés a legközelebbi fülke szerinti arány. */
function synth(seed: string, years: number): { good: number; ser: number[]; w: World } {
  const { w, us } = world(seed), r = new Rng('választók/' + seed), top = P.majors(us), add = new Map<string, number>();
  const cl = top.map((p) => ({ c: [...p.pos], a: [...p.pos], pts: Array.from({ length: 160 }, () => [0, 1, 2, 3].map(() => r.n(0, 0.11))) }));
  const mix = (k: number): { o: number[]; f: { w: number; pos: number[] }; mean: number[] } => {
    const L = top[k].cur, o = L.map(() => 0), fp = [0, 0, 0, 0]; let f = 0; const n = cl[k].pts.length;
    for (const q of cl[k].pts) {
      const x = q.map((v, a) => v + cl[k].c[a]); let b = -1, bd = 9, rd = 9;
      L.forEach((c, i) => { if (c.end !== undefined) return; const d = P.dist(c.nb, x), e = d - (add.get(k + c.id) ?? 0); if (e < bd) { bd = e; b = i; } rd = Math.min(rd, d); });
      o[b] += 1 / n; if (rd > 0.16) { f++; x.forEach((v, a) => { fp[a] += v; }); }
    }
    return { o, f: { w: f / n, pos: fp.map((v) => (f ? v / f : 0)) }, mean: cl[k].c.map((v, a) => v + cl[k].pts.reduce((t, q) => t + q[a], 0) / n) }; // a saját szavazók átlaga a választói modell visszajelzésének része
  };
  for (const k of [0, 1]) for (let i = 0; i < 120; i++) { const m = mix(k); top[k].cur.forEach((c, j) => add.set(k + c.id, (add.get(k + c.id) ?? 0) + 0.02 * (c.wb - m.o[j]))); }
  const feed = (): void => { for (const k of [0, 1]) { const m = mix(k); P.feedMix(w, top[k].id, m.o, us.st.map(() => m.o), m.f, m.mean); } };
  feed(); let good = 0; const ser: number[] = [];
  for (let y = 0; y < years; y++) {
    for (let m = 0; m < 12; m++) { for (const c of cl) c.c = c.c.map((v, a) => v + 0.0023 * (c.a[a] - v) + r.n(0, 0.004)); month(w); if (m % 3 === 0) feed(); }
    ser.push(P.polarisation(us)); for (const p of top) { const e = enp(P.currents(p).map((c) => c.w)); if (e >= 2 && e <= 4) good++; }
  }
  return { good: good / (2 * years), ser, w };
}
test('100 év, 40 mag: 2–4 érdemi áramlat pártonként, a programtávolság korlátos és nem egyirányú', () => {
  let ok = 0, up = 0; const all: number[] = [];
  for (let s = 0; s < 40; s++) {
    const o = synth('mag' + s, 100); if (o.good >= 0.9) ok++; assert.deepEqual(own(o.w), []);
    const lo = Math.min(...o.ser), hi = Math.max(...o.ser); assert.ok(lo > 0.45 && hi < 1.2, `${s}: ${lo}…${hi}`);
    let a = 0, b = 0; for (let i = 10; i < 100; i += 10) if (o.ser[i] > o.ser[i - 10]) a++; else b++; assert.ok(a > 0 && b > 0, `${s}: egyirányú`); if (o.ser[99] > o.ser[0]) up++; all.push(hi - lo);
    assert.ok(P.currents(P.party(o.w.us!, D)).length <= CAPS.currents);
  }
  assert.ok(ok >= 36, `${ok}/40`); assert.ok(up >= 3 && up <= 37, `növekvő: ${up}/40`); assert.ok(Math.max(...all) > 0.15, 'a programtávolság nem dermedt meg');
});

test('ismételhetőség és mentés: azonos magból és visszatöltött állapotból azonos folytatás', () => {
  const a = synth('ism', 6).w, b = synth('ism', 6).w; assert.equal(JSON.stringify(a.us), JSON.stringify(b.us)); assert.notEqual(JSON.stringify(a.us!.par), JSON.stringify(synth('más', 6).w.us!.par));
  const c = JSON.parse(JSON.stringify(a)) as World; for (let i = 0; i < 24; i++) { month(a); month(c); } assert.equal(JSON.stringify(a.us), JSON.stringify(c.us));
});

test('kiváló áramlat kockázata: feltételekhez kötött, és a választási szabályoktól függ', () => {
  const { us } = world(), p = P.party(us, R), c = p.cur[1]; c.head = 'f1'; c.lost = 4; c.wb = 0.34; c.w = 0.26; c.pos = [0.62, 0.72, 0.75, 0.9];
  const h = (perm: number, y = 4): number => P.exitHazard(p, c, perm, y), plur = h(0.08), rcv = h(0.7), pr = h(1);
  // mérce: 1860 és 2024 között évi kb. 4% kiválás a két pártban együtt, többségi szabályok mellett; minden feltételt erősen teljesítő áramlatnál ennek a két-háromszorosa
  assert.ok(plur > 0.03 && plur < 0.12, String(plur)); assert.ok(rcv > 2.5 * plur && pr > rcv && pr <= 0.4); assert.equal(h(1, 1), 0);
  c.lost = 0.3; assert.equal(h(1), 0); c.lost = 4; c.head = undefined; assert.equal(h(1), 0); c.head = 'rX'; assert.equal(h(1), 0); c.head = 'f1'; c.w = 0.33; assert.equal(h(1), 0);
});

test('kiválás az éves lépésben: azonos feltételek mellett megengedő szabályoknál jóval gyakoribb, többségi rendben ritka', () => {
  const split = (sys: string): number => {
    let n = 0;
    for (let s = 0; s < 120; s++) {
      const { w, us } = world('év' + s), p = P.party(us, R); if (sys !== 'smd') RU.setRule(w, -1, 'house.sys', sys, ['próba: 1'], { quiet: 1 }); us.st.forEach((u) => { u.hs = 8; });
      const h = PP.create(w, { st: 43, party: R, cu: 'b', key: 'él' + s, fame: 0.9 })!, set = [0.15, 0.4, 0.3, 0.15], wt = [0.18, 0.3, 0.34, 0.18];
      p.cur.forEach((c, i) => { c.wb = set[i]; c.w = wt[i]; }); const c = p.cur[1]; c.lost = 4; c.head = h.id; c.pos = [0.62, 0.72, 0.75, 0.9]; us.x!.parties!.mm[R + '/b'] = 3; w.day += 365; run('year', w); n += us.log.s['par.split'] ?? 0;
      if (us.log.s['par.split']) { const q = us.par[us.par.length - 1]; assert.equal(q.from, R); assert.equal(q.cur[0].head, h.id); assert.equal(P.party(us, R).cur[1].end, w.day); assert.deepEqual(own(w), []); }
    } return n;
  };
  const a = split('smd'), b = split('rcv'), c = split('pr'); assert.ok(a <= 12 && b > 2 * a && b >= 15 && c >= b, `${a} ${b} ${c}`);
});

test('áramlat elsorvadása és keletkezése: csak tartósan kiürült fülkénél, illetve tartósan lefedetlen választóknál', () => {
  const { w, us } = world('áramlatok'), p = P.party(us, D), fade = PP.create(w, { st: 3, party: D, cu: 'd', key: 'x1', fame: 0.9 })!;
  let y = 0; for (; y < 60 && P.current(us, D, 'd')!.end === undefined; y++) { for (let m = 0; m < 12; m++) { month(w); P.feedMix(w, D, [0.35, 0.45, 0.2, 0], us.st.map(() => [0.35, 0.45, 0.2, 0])); us.x!.parties!.w0[D].d = 0; } }
  assert.ok(y >= 10 && y < 60, `${y} év`); assert.equal(PP.person(us, fade.id)!.cu, P.currentNow(us, D, 'd')!.id); assert.ok(P.currentNow(us, D, 'd')!.end === undefined); assert.equal(us.log.s['par.curEnd'], 1); assert.deepEqual(own(w), []);
  const born = (free: number): number => {
    let n = 0;
    for (let s = 0; s < 6; s++) {
      const { w, us } = world('szül' + s), at = [0.3, 0.45, 0.45, 0.5];
      for (let m = 0; m < 180; m++) { if (m % 24 === 0) for (let i = 0; i < 8; i++) PP.create(w, { st: 10 + i, party: D, cu: 'c', key: `n${m}-${i}`, fame: 0.95 }); month(w); P.feedMix(w, D, P.party(us, D).cur.map((c) => (c.end === undefined ? c.wb : 0)), [], { w: free, pos: at }); }
      const q = P.currents(P.party(us, D)); n += us.log.s['par.curNew'] ?? 0; assert.ok(q.length <= CAPS.currents); for (const c of q) if (c.since > us.d0 && c.head) assert.equal(PP.person(us, c.head)!.cu, c.id); assert.deepEqual(own(w), []);
    } return n;
  };
  assert.equal(born(0.1), 0); const n = born(0.35); assert.ok(n >= 3 && n <= 18, `${n}`); assert.equal(p.end, undefined);
});

test('választási események: arányok, lendület a győztesnél és a vesztesnél, korlátos programlépés; valós jelölt nem számít', () => {
  const { w, us } = world('esemény'), d = P.party(us, D), r = P.party(us, R), rp = [...r.pos], big = (p: typeof d): (typeof d.cur)[number] => [...p.cur].sort((a, b) => b.w - a.w)[0], gap = P.dist(d.pos, r.pos);
  us.el.hist.push({ y: 2028, d: w.day, k: 'pres', hv: { [D]: 0.54, [R]: 0.43 }, pv: { [D]: 0.53, [R]: 0.44 } }); run('cycle', w, '2028');
  assert.equal(d.v, 0.54); assert.equal(r.v, 0.43); assert.ok(big(d).mom > 0.05 && big(r).mom < -0.1); month(w); assert.ok(P.dist(r.pos, rp) < 0.03 * gap / 0.347 && P.dist(d.pos, r.pos) < gap); assert.deepEqual(own(w), []);
  const m0 = P.current(us, D, 'c')!.mom, real = 'r' + realKey(houseSeats(119)[0].gi);
  us.el.races.push({ id: 'q', of: 'S:CA-1', lv: 'F', st: 4, u: 'CA', day: w.day, stg: 'done', c: [{ p: 'f5', pa: D, cu: 'c', g: 0.6, w: 1 }, { p: real, pa: R, cu: 'c', g: 0.4 }] } as unknown as UsState['el']['races'][number]);
  const r0 = P.current(us, R, 'c')!.mom; run('elected', w, 'S:CA-1'); assert.ok(P.current(us, D, 'c')!.mom > m0); assert.equal(P.current(us, R, 'c')!.mom, r0);
});

test('kiválás és beolvadás a dokumentált kezdőállapoton: valós személy nem mozdul, a kitalált tagok és helyek igen', () => {
  const { w, us } = world('kiválás', true), TX = stOf('TX'), ch = us.st[TX].leg.find((c) => c.k === 'L')!;
  const head = member(w, 'H:TX-23', R, 'b'), other = member(w, 'H:CO-4', R, 'c'), rch = P.party(us, R).ch;
  let k = 0; for (let i = 0; i < ch.n; i++) if (ch.p[i] === rch && !ch.h[i]) { SE.putSeat(w, OF.leg(TX, 'L', i), rch, 2030, ch.o[i], { cu: 'b' }); k++; }
  assert.ok(k > 40); month(w); assert.equal(P.current(us, R, 'b')!.head, head);
  const real = (): string => JSON.stringify([us.fed.hou, us.fed.sen].map((a) => a.filter((s) => s.h[0] === 'r').map((s) => [s.h, s.p]))), r0 = real(), org0 = P.orgOf(us, TX, R), c = P.current(us, R, 'b')!, log0 = us.log.s['par.split'] ?? 0;
  const q = P.found(w, { n: 'Nemzeti Önállóság Pártja', s: 'NÖP', pos: c.pos, sty: c.sty, from: R, cu: 'b', why: ['próba: 3 elvesztett jelölés'] });
  assert.equal(real(), r0); assert.equal(PP.person(us, head)!.p, q.id); assert.equal(PP.person(us, other)!.p, R); assert.equal(q.cur[0].head, head); assert.ok(us.log.s['par.split'] === log0 + 1);
  const cnt = (): number => us.st[TX].leg.find((x) => x.k === 'L')!.p.split(q.ch).length - 1; assert.ok(cnt() > 0.35 * k && cnt() < 0.75 * k, `${cnt()}/${k}`);
  assert.ok(P.current(us, R, 'b')!.end !== undefined); assert.ok(P.currentNow(us, R, 'b')!.end === undefined); assert.ok(P.orgOf(us, TX, R) < org0 && P.orgOf(us, TX, q.id) > 0.05);
  assert.equal(us.par.filter((p) => p.ch === q.ch).length, 1); assert.deepEqual(own(w), []);
  for (let i = 0; i < 12; i++) month(w); run('year', w); assert.deepEqual(own(w), []);
  P.dissolve(w, q.id, { into: R, why: ['próba: 1,2% szavazat'] });
  assert.equal(cnt(), 0); assert.equal(PP.person(us, head)!.p, R); assert.ok(P.current(us, R, PP.person(us, head)!.cu!)!.end === undefined); assert.equal(us.st[TX].org[q.id], undefined); assert.equal(P.label(us, q.id).n, q.n);
  assert.equal(real(), r0); assert.deepEqual(own(w), []); assert.throws(() => P.dissolve(w, D, { into: q.id, why: ['próba'] }));
});

test('megszűnő párt kódjának cseréje minden tömörített oszlopban, a várakozó összetételben is; a dokumentált valós betöltők jelölése marad', () => {
  const { w, us } = world('kódcsere', true); month(w); const TX = stOf('TX'), nc = us.cty.sh.length, nt = us.loc.t2.m.length;
  const q = P.found(w, { n: 'Középutas Unió', s: 'KU', pos: [0.5, 0.5, 0.5, 0.5], sty: [0.8, 0.3, 0.3, 0.7], why: ['próba: 1 alapító'], src: 'user' }), Y = encYear(2030), dch = P.party(us, D).ch;
  // a megadott sorszámú (nem valós betöltőjű) helyekre szimulált győztes kerül
  const mix = (p: string, y: string, o: string, at: number[]): { p: string; y: string; o: string } => { const a = p.split(''), b = o.split(''), c = y.match(/../g) ?? []; for (const i of at) { a[i] = q.ch; b[i] = 'e'; c[i] = Y; } return { p: a.join(''), y: c.join(''), o: b.join('') }; };
  const free = (p: string, of: (i: number) => string, n: number): number[] => { const o: number[] = []; for (let i = 0; o.length < n; i++) if (p[i] !== '!' && (SE.holder(us, of(i))?.h ?? '')[0] !== 'r') o.push(i); return o; };
  const got: Record<string, number> = {}, T1 = us.loc.city.length, bs = Array.from({ length: nc }, (_, i) => i).find((i) => SE.bodySeats('CB', i).n > 2)!, sb = us.loc.sb, last = sb.p.length - 1;
  for (const [f, K] of [['ex', 'CE'], ['sh', 'SH'], ['da', 'DA']] as const) SE.putCol(w, `cty.${f}`, mix(us.cty[f], us.cty.y[f], us.cty.o[f], free(us.cty[f], (i) => `${K}:${i}`, 5)));
  SE.putCol(w, 't2.m', mix(us.loc.t2.m, us.loc.t2.y, us.loc.t2.o, free(us.loc.t2.m, (i) => 'M:' + (T1 + i), 5)));
  const nb = SE.bodySeats('CB', bs).n; SE.putCol(w, 'cty.bs', mix('?'.repeat(nb), encYear(0).repeat(nb), '?'.repeat(nb), [0, 1]), bs); SE.putCol(w, 'city.cs', mix(us.loc.city[3].cs.p, us.loc.city[3].cs.y, us.loc.city[3].cs.o, [0, 2]), 3);
  SE.putCol(w, 'seat.p', mix(sb.p, sb.y, sb.o, [0, 7, 4321, last]));
  const so = us.st[TX].so, K3 = ['TR', 'AU', 'SP'], at = [0, 1, 2].find((i) => so.p[i] === '?' && (SE.holder(us, `${K3[i]}:TX`)?.h ?? '')[0] !== 'r');
  const sst = at === undefined ? us.st.findIndex((u, i) => u.so.p[2] === '?' && (SE.holder(us, `SP:${USPS[i]}`)?.h ?? '')[0] !== 'r') : TX, ss = us.st[sst].so, si = at ?? 2; SE.putCol(w, 'so.p', { p: ss.p.slice(0, si) + q.ch + ss.p.slice(si + 1), y: ss.y.slice(0, 2 * si) + Y + ss.y.slice(2 * si + 2), o: '' }, sst);
  const ch = us.st[TX].leg.find((c) => c.k === 'L')!, n = ch.n; SE.electChamber(w, TX, 'L', { d: w.day + 900, p: q.ch.repeat(3) + dch.repeat(n - 3), y: Y.repeat(n), o: 'e'.repeat(n), c: 'a'.repeat(n), r: '0'.repeat(n), h: {} });
  const cols = (): Record<string, string> => ({ ex: us.cty.ex, sh: us.cty.sh, da: us.cty.da, t2: us.loc.t2.m, bs: us.cty.bs[bs].p, cs: us.loc.city[3].cs.p, sb: us.loc.sb.p, so: us.st[sst].so.p, nx: us.st[TX].leg.find((c) => c.k === 'L')!.nx!.p });
  const has = (x: string): number => x.split(q.ch).length - 1; for (const [k, v] of Object.entries(cols())) got[k] = has(v);
  assert.deepEqual(got, { ex: 5, sh: 5, da: 5, t2: 5, bs: 2, cs: 2, sb: 4, so: 1, nx: 3 });
  const before = cols(); P.dissolve(w, q.id, { into: D, why: ['próba: 0 hely'] });
  for (const [k, v] of Object.entries(cols())) { assert.equal(has(v), 0, k); assert.equal(v, before[k].replaceAll(q.ch, dch), k + ': csak a megszűnt párt helyei változnak'); }
  assert.equal(us.cty.sh.length, nc); assert.equal(us.loc.t2.m.length, nt); assert.deepEqual(own(w), []);
  // dokumentált párt megszűnésekor a valós tagok helye a következő választásig megtartja a jelölését
  const rch = P.party(us, R).ch, real = (): string => JSON.stringify([us.st.map((u) => u.leg.map((c) => Object.keys(c.h).filter((i) => c.h[Number(i)][0] === 'r' && c.p[Number(i)] === rch))), us.fed.hou.filter((s) => s.p === R).map((s) => s.h)]), r0 = real();
  assert.ok(r0.length > 5000); P.dissolve(w, R, { into: D, why: ['próba: 0 hely'] }); assert.equal(real(), r0); assert.deepEqual(own(w), []);
});

test('pártok száma korlátos; befogadó nélkül a kitalált tag független lesz; a megszűnt nagy párt helyére a legnagyobb lép', () => {
  const { w, us } = world('korlát', true); let n = 0; const ids: string[] = [];
  while (P.canFound(us)) { ids.push(P.found(w, { n: 'Középutas Unió', s: 'KU', pos: [0.5, 0.5, 0.5, 0.5], sty: [0.8, 0.3, 0.3, 0.7], why: ['próba: 1 alapító'], src: 'user' }).id); assert.ok(++n < 20); }
  assert.ok(ids.length > 0); assert.throws(() => P.found(w, { n: 'X', s: 'X', pos: [0.5, 0.5, 0.5, 0.5], sty: [0.5, 0.5, 0.5, 0.5], why: ['próba: 1'] })); assert.equal(new Set(us.par.map((p) => p.n)).size, us.par.length); assert.deepEqual(own(w), []);
  const who = member(w, 'H:CA-34', ids[0], 'a'); P.dissolve(w, ids[0], { why: ['próba: 0 hely'] }); assert.equal(PP.person(us, who)!.p, ''); assert.deepEqual(own(w), []);
  P.dissolve(w, R, { into: D, why: ['próba: 0 hely'] }); const t = P.majors(us); assert.equal(t[0].id, D); assert.ok(t[1].end === undefined && t[1].id !== D);
});

test('valós személy: nem vezető alak, nincs áramlata, a naplóban csak helyőrzővel szerepelhet', () => {
  const { w, us } = world('valós', true); member(w, 'H:FL-20', D, 'a'); for (let y = 0; y < 3; y++) { for (let i = 0; i < 12; i++) month(w); run('year', w); }
  for (const p of us.par) for (const c of p.cur) if (c.head) assert.equal(c.head[0], 'f');
  const txt = JSON.stringify([us.par, us.x!.parties]), names = realNames().filter((n) => n.length > 9); let hit = 0; for (const n of names) if (txt.includes(n)) hit++; assert.equal(hit, 0);
  assert.doesNotMatch(txt, /freedom caucus|squad|blue dog|maga|tea party|main street/i); assert.deepEqual(own(w), []);
});
