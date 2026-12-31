/** A kitalált település lakói: az életesemények aránya a zárt képlethez képest, kiskorúak, gyámság, öröklés, rokonság százéves futásban, összevonás, kapcsolatok, befolyás, megismételhetőség, költség. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { dexp, sigmoid } from '../src/core/dmath.ts';
import { setStrict } from '../src/usa/guard.ts';
import { rngFor } from '../src/usa/util.ts';
import { FICTIONS, castOf } from '../src/usa/fiction-data.ts';
import { ADULT, FCAPS, T, ageOf, getTie, inPublic, kin, mayHold, setTie, signOf, tieKey, trait, type Ctx, type CtxStep, type Env, type FicState, type GuardianOf, type LifeMonth, type NewResident, type OnDeath, type Res, type Rid } from '../src/usa/fiction-types.ts';
import { PAIR_RULE_HU, SAME_SEX, driftYear, foldPeople, guardianOf, homeOf, houseTie, influenceOf, influenceYear, lifeMonth, newResident, onDeath, optionsOf, relationOf, rolesOf, stepKin, stepParents, tiesMonth, type Option } from '../src/usa/fiction-life.ts';
import { yearRate } from '../src/usa/people.ts';
import { ctxOf, miniTown, monthDays, openState, type Opened } from './usa-fiction-kit.ts';

setStrict(true);
/** A kiegészítő bemenetek elhagyhatók: a függvények a közös szerződés alakjában is használhatók (a típusellenőrzés próbája). */
export const CONTRACT: { a: NewResident; b: LifeMonth; c: OnDeath; d: CtxStep[]; e: GuardianOf } = { a: newResident, b: lifeMonth, c: onDeath, d: [tiesMonth, influenceYear, driftYear, foldPeople], e: guardianOf };
const IDS = Object.keys(FICTIONS), FLAT = signOf(0.5).repeat(14), G0 = 32 / 63 - 0.5;
const copy = <X>(x: X): X => JSON.parse(JSON.stringify(x)) as X;
const near = (a: number, b: number, tol: number, m: string): void => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${m}: mért ${a.toFixed(2)}, képlet ${b.toFixed(2)}`);

// ---------------------------------------------------------------- teljes modulfutás a gazdaság és a település egyszerű pótlásával (csak teszt)
interface Seen { b: number; pa: Rid[] }
interface Run { dead: Set<Rid>; o: Opened; tree: Map<Rid, Seen>; pairs: Map<string, [Rid, Rid]>; day: number; heirs: number; minorsInFirm: number }
const start = (o: Opened): Run => ({ dead: new Set(), o, tree: new Map(), pairs: new Map(), day: o.S.an, heirs: 0, minorsInFirm: 0 });
/** A szerepek elengedése haláleset előtt (a P4 dolga lesz). */
function release(S: FicState, i: Rid): void { const z = rolesOf(S, i); for (const k of z.seats) S.of[k].h = ''; for (const k of z.cand) S.cd[k] = S.cd[k].filter((x) => x.r !== i); for (const n of z.lists) S.mv = S.mv.filter((m) => m.i !== n); }
function step(R: Run, day: number, env: Partial<Env> = {}): Ctx {
  const S = R.o.S, c = ctxOf(R.o.us, S, day, env), out = lifeMonth(c, [0.4, 0.4, 0.8, 0.7, 0.1, 0.1, 0.4]);
  for (const i of out.dead) { R.dead.add(i); release(S, i); R.heirs += onDeath(c, i).shares.length; }
  for (const f of out.founders) if (S.r[f.r] && Object.keys(S.b).length < FCAPS.firms && mayHold(S, f.r, 'firm', day) === null) { const b = 'b' + S.nb++; S.b[b] = { n: 'Cég ' + b, s: f.s, o: [[f.r, 1]], e: 4, k: f.k, d: 0, z: 0.5, m: 0.05, since: day, loc: -1, org: 'g' }; S.r[f.r].w -= f.k; }
  const e = rngFor(R.o.us, 'fic:test-eco', 'm', day); for (const b of Object.keys(S.b)) if (e.f() < 0.005) { if (S.m.f === b) S.m.f = ''; delete S.b[b]; } else S.b[b].e = Math.max(1, Math.round(S.b[b].e + e.n(0, 0.5)));
  for (const k of Object.keys(S.of)) { const h = S.of[k].h; if (h === '' || (e.f() < 1 / 60)) { const A = Object.keys(S.r).filter((i) => mayHold(S, i, 'office', day) === null && !rolesOf(S, i).seats.length && ageOf(S.r[i], day) < 75 && (S.r[i].car.some((x) => x[1] === 'P') || k[1] === 'S')); if (A.length) { S.of[k] = { h: e.pick(A), since: day, until: 0, by: 'el' }; S.r[S.of[k].h].kn = 0.3; } } }
  for (const i in S.r) S.r[i].kn = Math.round(S.r[i].kn * 9957) / 10000;
  tiesMonth(c); if (c.m === 1) { influenceYear(c); driftYear(c); foldPeople(c); }
  note(R); R.day = day; return c;
}
function note(R: Run): void { const S = R.o.S; for (const i in S.r) { if (!R.tree.has(i)) R.tree.set(i, { b: S.r[i].b, pa: [...(S.r[i].pa ?? [])] }); const p = S.r[i].pr; if (p) R.pairs.set(tieKey(i, p), [i, p]); } for (const o of S.a) if (!R.tree.has(o.i)) R.tree.set(o.i, { b: o.b, pa: [...(o.pa ?? [])] }); }
const run = (R: Run, months: number, f?: (c: Ctx) => void): void => { for (const d of monthDays(R.day, months)) { const c = step(R, d); f?.(c); } };
/** Minden lépés után érvényes szabályok. */
function legal(c: Ctx): void {
  const S = c.S, ids = new Set(Object.keys(S.r)), at = (m: string): string => `${ymd(c.day).y}-${c.m}: ${m}`; assert.ok(ids.size <= FCAPS.res, at('lakók')); assert.ok(S.a.length <= FCAPS.old); assert.ok(Object.keys(S.t).length <= FCAPS.ties); assert.ok(Object.keys(S.h).length <= FCAPS.houses); assert.ok(S.L.length <= FCAPS.log);
  const deg = new Map<Rid, number>(); for (const k in S.t) for (const i of k.split('|')) { assert.ok(ids.has(i), at('kapcsolat gazdátlan: ' + k)); deg.set(i, (deg.get(i) ?? 0) + 1); } for (const n of deg.values()) assert.ok(n <= FCAPS.per);
  for (const i of ids) {
    const r = S.r[i], a = ageOf(r, c.day); assert.ok(r.b <= c.day); assert.ok(r.g.length === 14 && (r.o.length === 7 || (r.o === '' && a < ADULT + 1)), at('jelek')); assert.ok(r.car.length <= 6);
    if (r.pr) { assert.equal(S.r[r.pr]?.pr, i, at('a pár kölcsönös')); assert.equal(S.r[r.pr].pk, r.pk); } if (r.gd) assert.ok(ids.has(r.gd) && a < ADULT, at('gyám'));
    if (a < ADULT) { assert.equal(r.st, 's'); for (const k of ['pr', 'pk', 'j', 'pid', 'own'] as const) assert.equal(r[k], undefined, at(`kiskorú: ${i}.${k}`)); assert.equal(r.car.length, 0); assert.ok(!Object.values(S.b).some((f) => f.o.some((x) => x[0] === i))); assert.deepEqual(rolesOf(S, i), { seats: [], cand: [], lists: [] }); const h = homeOf(S, i); if (h) assert.equal(r.loc, S.r[h].loc, at('a gyermek a háztartással él')); }
  }
  for (const b in S.b) { const f = S.b[b]; assert.ok(Math.abs(f.o.reduce((s, x) => s + x[1], 0) - 1) < 1e-6, at('hányadok')); for (const [i] of f.o) assert.ok(i === 'x' || ids.has(i), at('tulajdonos')); }
  for (const k in S.t) { const [a, b] = k.split('|').map((i) => ageOf(S.r[i], c.day)); if (a < ADULT || b < ADULT) { assert.ok(S.t[k][1] >= 0, at('kiskorúval nincs vetélkedés')); assert.equal(S.t[k][2], undefined); if (a >= ADULT || b >= ADULT) assert.ok(S.t[k][0].includes('s') || kin(S, ...(k.split('|') as [Rid, Rid])), at('kiskorú és nagykorú: csak család vagy korábbi iskolai barátság')); } }
}
/** Rokonság a teljes, soha nem törölt családfán. */
function related(M: Map<Rid, Seen>, a: Rid, b: Rid): boolean {
  const pa = (i: Rid): Rid[] => M.get(i)?.pa ?? [], two = (i: Rid): Set<Rid> => new Set([i, ...pa(i), ...pa(i).flatMap(pa)]), up = (i: Rid): Set<Rid> => { const s = new Set<Rid>(), q = [i]; while (q.length) for (const p of pa(q.pop()!)) if (!s.has(p)) { s.add(p); q.push(p); } return s; };
  const A = two(a), B = two(b); return [...A].some((i) => B.has(i)) || up(a).has(b) || up(b).has(a);
}

// ---------------------------------------------------------------- arányok
/** Semleges népesség: középső vonások, nincs kapcsolat, cég, tisztség; a képlet így csak az életkortól függ. */
function flat(seed: string, set: (r: Res, i: number) => void): Opened {
  const o = miniTown(48, { seed, kids: 0, firms: 0 }), S = o.S; S.t = {}; S.h = {}; for (const k in S.of) S.of[k].h = ''; S.e.un = 0.045;
  Object.keys(S.r).forEach((i, n) => { const r = S.r[i]; delete r.pr; delete r.pk; delete r.own; r.g = FLAT; r.w = 0; r.kn = 0; r.j = 'x3'; r.car = []; r.fam = 'h' + (n + 1); set(r, n); }); return o;
}
const born = (day: number, age: number): number => dayOf(ymd(day).y - age, 3, 3);
test('az életesemények aránya a zárt képlet ±20%-án belül', () => {
  const got: Record<string, number> = {}, want: Record<string, number> = {}, N = 260, add = (m: Record<string, number>, k: string, v: number): void => { m[k] = (m[k] ?? 0) + v; };
  // két minta: egyedülállók 20–60 év között; párok 24–43 évesen, 0,1,2 gyermekkel (a gyermek nem névvel követett: a számát az archívum adja)
  for (let n = 0; n < N; n++) for (const couples of [false, true]) {
    const day = dayOf(2030, 2, 1), o = flat(`arany-${n}`, (r, i) => { r.b = born(day, couples ? 24 + (i >> 1) % 20 : 20 + i % 41); r.w = 60; r.edu = 3; if (couples) { const me = 'n' + (i + 1), p = 'n' + (i % 2 ? i : i + 2); void me; r.pr = p; r.pk = (i >> 1) % 2 ? 2 : 1; } });
    const S = o.S; if (couples) Object.keys(S.r).forEach((i, k) => { if (k % 2 === 0) for (let q = 0; q < (k >> 1) % 3; q++) S.a.push({ i: `n${900 + k * 3 + q}`, n: 'Régi', b: day - 5000, fam: 'h1', pa: [i], car: [] }); });
    for (const d of [2, 3, 4, 5, 6, 7].map((m) => dayOf(2030, m, 1))) {
      const c = ctxOf(o.us, S, d), S1 = copy(S), c1 = { ...c, S: S1, us: { ...o.us, x: { fiction: S1 } } };
      for (const i of Object.keys(S.r)) {
        const k = Number(i.slice(1)), r = S.r[i], a = ageOf(r, d); if (k % 6 !== c.m % 6) continue; const h: Partial<Record<Option, number>> = {}, both = couples ? 0.5 : 1;
        h.found = 0.010 * dexp(2.4 * 2.5 * G0 + 0.25 * Math.log(2)); if (a >= 21) h.public = 0.006 * dexp(4.6 * G0 + 0.8 * Math.abs(trait(o.us, r, 0) * 0 + posEco(r) - 0.5)); h.move = both * (0.05 * dexp(-0.07 * Math.max(0, a - 22)) + 0.004) * (a < 30 ? dexp(1.2 * G0) : 1);
        if (a <= 40) h.more = 0.03 * dexp(4 * G0); if (!couples) h.pair = 0.09 * dexp(G0) * (a <= 45 ? Math.min(1, (a - 19) / 6) : 0.15);
        else if (k % 2) { if (r.pk === 1) h.marry = 0.25; h.split = 0.02; if (a <= 43) h.child = [0.13, 0.16, 0.05][(k >> 1) % 3]; }
        let H = 0; for (const v of Object.values(h)) H += v; for (const e in h) add(want, (couples ? 'pár.' : 'egy.') + e, (1 - dexp(-H / 2)) * h[e as Option]! / H);
      }
      const out = lifeMonth(c1, [0, 0, 0, 0, 0, 0]); for (const e in S1.c) if (e.startsWith('ev.')) add(got, (couples ? 'pár.' : 'egy.') + e.slice(3), S1.c[e]); assert.equal(out.dead.every((i) => S1.r[i]), true, 'a halálesetet az onDeath hajtja végre');
    }
  }
  const T0: string[] = []; for (const k of Object.keys(want).sort()) { T0.push(`${k} ${got[k] ?? 0}/${want[k].toFixed(0)}`); if (want[k] >= 150) near(got[k] ?? 0, want[k], 0.2, k); else assert.ok(Math.abs((got[k] ?? 0) - want[k]) < 3 * Math.sqrt(want[k]), `${k}: mért ${got[k] ?? 0}, képlet ${want[k]}`); } console.log('  mért/képlet:', T0.join(' · '));
  assert.ok(want['egy.pair'] > 150 && want['egy.move'] > 150 && want['pár.child'] > 150 && want['egy.found'] > 40);
});
const posEco = (r: Res): number => A64V(r.o[0]);
const A64V = (ch: string): number => { for (let k = 0; k <= 63; k++) if (signOf(k / 63) === ch) return k / 63; return 0.5; };

test('érettségi, továbbtanulás és halálozás a zárt képlet szerint', () => {
  let n = 0, grad = 0, study = 0, away = 0, dead = 0, wantDead = 0; const g = sigmoid(2.2 + 2 * G0 + 1.2 * (0.7 - 0.5) + 0.25 * Math.log(60 / 60)), s = sigmoid(-0.2 + 4.4 * G0 + 1.2 * 0.2 - 0.1);
  for (let k = 0; k < 300; k++) {
    const day = dayOf(2030, 7, 1), q = flat('kor-' + k, (r) => { r.b = born(day, 80); r.st = 'r'; delete r.j; }); for (const i in q.S.r) wantDead += yearRate(q.S.r[i].sx, 80, 2030) / 12; dead += lifeMonth(ctxOf(q.us, q.S, day), []).dead.length; if (k >= 40) continue;
    const o = flat('iskola-' + k, (r) => { r.b = dayOf(2012, 2, 2); r.st = 's'; r.sc = 0; r.w = 60; r.edu = 0; delete r.j; r.o = ''; }); o.S.s[0].q = 0.7; for (const i in o.S.r) assert.equal(lifeMonthDry(o, dayOf(2030, 6, 1)).st[i], 's', 'júniusban még iskolás');
    lifeMonth(ctxOf(o.us, o.S, day, { eduS: 0.1 }), [0, 0, 0, 0, 0, 0]); for (const i in o.S.r) { const r = o.S.r[i]; if (r.st === 's') continue; n++; grad += r.edu; if (r.st === 'u') { study++; if (r.loc >= 0) away++; assert.ok([2032, 2034].includes(ymd(r.until!).y)); } assert.equal(r.o.length, 7); }
  }
  near(grad / n, g, 0.03, 'érettségi'); near(study / grad, s, 0.1, 'továbbtanulás'); near(away / study, 0.7, 0.1, 'máshol tanul'); assert.ok(wantDead > 5 && Math.abs(dead - wantDead) < 3.5 * Math.sqrt(wantDead), `80 évesek havi halálozása: ${dead}, várt ${wantDead}`);
});
const lifeMonthDry = (o: Opened, d: number): { st: Record<Rid, string> } => { const S = copy(o.S); lifeMonth(ctxOf({ ...o.us, x: { fiction: S } }, S, d), []); return { st: Object.fromEntries(Object.keys(S.r).map((i) => [i, S.r[i].st])) }; };

test('a hazárdok iránya: vonás, vagyon, munkanélküliség, kapcsolat, politika', () => {
  const o = flat('irany', (r) => { r.b = born(dayOf(2030, 2, 1), 27); r.w = 200; }), S = o.S, d = dayOf(2030, 2, 1), h = (k: Option, x = {}, env: Partial<Env> = {}): number => optionsOf(ctxOf(o.us, S, d, env), 'n1', x, { s: 2, dest: 0 }).find((q) => q[0] === k)?.[1] ?? 0, set = (k: number, v: number): void => { S.r.n1.g = FLAT.slice(0, k) + signOf(v) + FLAT.slice(k + 1); };
  const base = { found: h('found'), public: h('public'), move: h('move'), pair: h('pair') }; set(T.biz, 0.9); assert.ok(h('found') > 2 * base.found); set(T.amb, 0.9); assert.ok(h('public') > 3 * base.public && h('move') > 1.4 * base.move); set(T.soc, 0.9); assert.ok(h('pair') > base.pair); S.r.n1.g = FLAT;
  near(h('found', { gap: [0, 0, 0.4, 0, 0, 0] }), base.found * dexp(0.6), 1e-6, 'kielégítetlen kereslet'); near(h('move', { u: () => 0.025 }), base.move * dexp(16 * 0.02), 1e-6, 'kedvezőbb úti cél'); near(h('found', {}, { u: { v: 0.095, k: 'sim' } }), base.found * dexp(-0.15), 1e-6, 'válság');
  setTie(S, 'n1', 'n2', 0.8, '', d - 1); assert.ok(h('move') < base.move * 0.4, 'gyökerek'); S.of.FM.h = 'n2'; near(h('public'), base.public * dexp(0.48), 1e-6, 'tevékeny ismerős hívása'); S.of.FM.h = 'n1'; assert.equal(h('public'), 0); assert.equal(h('move'), 0, 'tisztségviselő a megbízatás alatt nem költözik'); S.of.FM.h = '';
  S.r.n1.w = 10; assert.equal(optionsOf(ctxOf(o.us, S, d), 'n1').some((q) => q[0] === 'found'), false, 'tőke nélkül nincs alapítás'); S.r.n1.loc = 0; assert.ok(h('back') > 0 && h('move') === 0 && h('found') === 0 && h('public') === 0);
  S.r.n1.b = born(d, 70); S.r.n1.w = 150; near(h('retire'), sigmoid(3 / 2.5), 1e-6, 'nyugdíj'); assert.equal(h('more'), 0);
});

test('egy lépés a zárt képlet szerint: hazatérés, pótló végzettség, tulajdonosi szorzók, diploma, állásvesztés, megtakarítás, felélés', () => {
  const d = dayOf(2030, 2, 1), o = flat('keplet', (r) => { r.b = born(d, 40); r.w = 200; r.edu = 3; }), S = o.S, h = (k: Option): number => optionsOf(ctxOf(o.us, S, d), 'n1', {}, { s: 2, dest: 0 }).find((q) => q[0] === k)?.[1] ?? 0, f0 = h('found'), m0 = h('move');
  S.b.b1 = { n: 'Bolt', s: 2, o: [['n1', 1]], e: 9, k: 100, d: 0, z: 0.5, m: 0.1, since: 0, loc: -1, org: 'g' }; near(h('found'), 0.25 * f0, 1e-6, 'működő cég mellett'); near(h('move'), 0.25 * m0, 1e-6, 'a cég helyben tart'); delete S.b.b1;
  S.r.n1.edu = 0; near(h('again'), 0.08, 1e-6, 'pótló végzettség'); S.r.n1.loc = 0; near(h('back'), 0.03 * dexp(1.5 * G0), 1e-6, 'hazatérés'); S.r.n1.fam = S.r.n2.fam; S.r.n1.pa = ['n2']; near(h('back'), 0.03 * dexp(1.5 * G0 + 1.2), 1e-6, 'hazatérés a családhoz');
  // pénz: közszolgálati bér 8%-a, a nyugdíjas vagyonának évi 3%-a
  const p = flat('penz', (r, i) => { r.b = born(d, i % 2 ? 70 : 45); r.w = 200; r.edu = 3; r.j = 'p'; if (i % 2) { r.st = 'r'; delete r.j; } }), wage = 48 * 1.64 * dexp(0.5 * G0) * p.S.e.inc; lifeMonth(ctxOf(p.us, p.S, d), []); let n = 0;
  for (const i in p.S.r) { const r = p.S.r[i]; if (r.st === 'r' && Number(i.slice(1)) % 2 === 0) { near(r.w, 200 * (1 - 0.03 / 12), 1e-5, 'felélés'); n++; } else if (r.j === 'p') { near(r.w - 200, (0.08 * wage) / 12, 1e-3, 'megtakarítás'); n++; } } assert.ok(n > 35);
  let deg = 0, all = 0, lost = 0, seen = 0; for (let k = 0; k < 400; k++) {
    if (k < 40) { const q = flat('diploma' + k, (r) => { r.b = born(d, 23); r.st = 'u'; r.until = d - 1; r.edu = 1; r.w = 60; delete r.j; }); lifeMonth(ctxOf(q.us, q.S, d), []); for (const i in q.S.r) { all++; if (q.S.r[i].edu > 1) deg++; } }
    const q = flat('munka' + k, (r) => { r.b = born(d, 45); r.w = 60; }); q.S.e.un = 0.09; lifeMonth(ctxOf(q.us, q.S, d), []); for (const i in q.S.r) { seen++; if (q.S.r[i].j === undefined && q.S.r[i].st === 'a' && q.S.r[i].loc < 0) lost++; }
  } near(deg / all, sigmoid(1 + 2 * G0), 0.05, 'diploma'); const want = seen * (1 - dexp(-0.1 / 12)); assert.ok(Math.abs(lost - want) < 4 * Math.sqrt(want), `állásvesztés ${lost}, képlet ${want}`);
});

// ---------------------------------------------------------------- kiskorúak, gyámság, öröklés
/** Két tulajdonos szülő, 5 és 16 éves gyermek, nagyszülő, nagynéni; a többiek idegenek. */
function family(seed: string): { o: Opened; d: number; c: Ctx } {
  const d = dayOf(2030, 3, 1), o = flat(seed, (r, i) => { r.b = born(d, 40 + i); r.w = 100; }), S = o.S, R = S.r; R.n1.pr = 'n2'; R.n2.pr = 'n1'; R.n1.pk = R.n2.pk = 2; R.n5.b = born(d, 70); R.n1.pa = R.n6.pa = ['n5']; R.n6.b = born(d, 38);
  for (const [i, a] of [['n3', 5], ['n4', 16]] as const) { Object.assign(R[i], { b: born(d, a), st: 's', edu: 0, w: 0, o: '', pa: ['n1', 'n2'], gp: ['n5'] }); delete R[i].j; }
  S.b.b1 = { n: 'Közös Bolt', s: 2, o: [['n1', 0.5], ['n2', 0.5]], e: 9, k: 100, d: 20, z: 0.5, m: 0.1, since: d - 900, loc: -1, org: 'g' }; return { o, d, c: ctxOf(o.us, S, d) };
}
test('két tulajdonos szülő halála 5 és 16 éves gyermekkel: gyám, vagyon, cégrész', () => {
  let toGuardian = 0, sold = 0;
  for (let n = 0; n < 40; n++) {
    const { o, c } = family('arva-' + n), S = o.S, W = (): number => Object.values(S.r).reduce((s, r) => s + r.w, 0) + (S.c.estCost ?? 0) + (S.c.estOut ?? 0) + (S.c.estRound ?? 0), w0 = W(); S.of.FM.h = 'n1'; assert.deepEqual(rolesOf(S, 'n1').seats, ['FM']); release(S, 'n1');
    const a = onDeath(c, 'n1'); assert.equal(S.r.n1, undefined); assert.equal(S.r.n2.pr, undefined); assert.equal(S.r.n2.w, 190, 'a hagyaték 90%-a a páré'); assert.equal(S.r.n3.w, 0); assert.equal(S.r.n3.gd, undefined, 'a másik szülő él'); assert.equal(guardianOf(c, 'n3'), 'n2');
    const s2 = S.b.b1.o.find((x) => x[0] === 'n2')![1], b = onDeath(c, 'n2'); assert.ok(Math.abs(W() - w0) < 0.01, 'a pénz nem vész el'); assert.equal(S.r.n3.w, 85.5); assert.equal(S.r.n4.w, 85.5);
    for (const i of ['n3', 'n4']) { assert.equal(S.r[i].gd, 'n5', 'a nagyszülő a gyám'); assert.equal(S.r[i].pr, undefined); } legal(c);
    for (const x of S.b.b1.o) assert.ok(x[0] === 'x' || ageOf(S.r[x[0]], c.day) >= 18); const unc = b.shares.reduce((s, x) => s + x[1], 0), held = S.b.b1.o.filter((x) => x[0] !== 'x').reduce((s, x) => s + x[1], 0), rest = a.shares.reduce((s, x) => s + x[1], 0) + unc; assert.ok(Math.abs(held + rest - 1) < 1e-3, `${held} + ${rest}`); assert.ok(s2 >= 0.5);
    assert.ok(b.owed.length <= 2 && new Set(b.owed.map((x) => x[2])).size === b.owed.length && b.owed.every((x) => ['n3', 'n4'].includes(x[2]) && b.shares.some((y) => y[0] === x[0] && y[1] === x[1])), 'csak a két gyermek részének ára jár, és az eladó hányadok között áll'); toGuardian += S.b.b1.o.some((x) => x[0] === 'n5') ? 1 : 0; sold += b.owed.length;
    // a gyám halála után a következő rokon, végül névtelen háztartás; a pénz a gyermeknél marad
    onDeath(c, 'n5'); assert.equal(S.r.n3.gd, 'n6'); onDeath(c, 'n6'); assert.equal(S.r.n3.gd, undefined); assert.equal(guardianOf(c, 'n3'), ''); assert.ok(S.r.n3.w >= 85.5);
    const grown = ctxOf(o.us, S, dayOf(2032, 4, 1)); assert.equal(guardianOf(grown, 'n3'), 'n4', 'a nagykorú testvér');
  }
  assert.ok(toGuardian > 5 && sold > 5, `gyám vállalta ${toGuardian}, eladott rész ${sold}`);
});
test('külön élő szülők, elköltözés, hazatérés: a gyermek a háztartással él', () => {
  const { o, d, c } = family('kulon'), S = o.S; S.r.n1.loc = 7; assert.equal(homeOf(S, 'n3'), 'n2'); S.r.n3.loc = 7; assert.equal(homeOf(S, 'n3'), 'n1', 'akinél lakik, annál marad'); S.r.n3.loc = -1; delete S.r.n1.pr; delete S.r.n2.pr; delete S.r.n1.pk; delete S.r.n2.pk; S.r.n1.loc = -1;
  setTie(S, 'n1', 'n3', 0.8); setTie(S, 'n2', 'n3', 0.3); assert.equal(homeOf(S, 'n3'), 'n1', 'egy helyen élő, különvált szülők: a szorosabb kapcsolat'); S.r.n1.loc = 9; S.r.n3.loc = 9; assert.equal(homeOf(S, 'n3'), 'n1'); onDeath(c, 'n1'); assert.equal(S.r.n3.loc, -1, 'az életben maradt szülőhöz kerül'); assert.equal(S.r.n3.q, S.r.n2.q); assert.ok(d > 0);
});
test('párválasztás: iskolai kapcsolat nem előny, rokon és kiskorú nem jöhet szóba', () => {
  // a jelölt 21 éves, iskolai barátja és egy ugyanolyan korú, nagykorúként megismert lakó közül választ
  let school = 0, adult = 0, minor = 0, kinPair = 0;
  for (let n = 0; n < 1500; n++) {
    const d = dayOf(2030, 1 + (n % 6), 1), o = flat('par-' + n, (r, i) => { r.b = born(d, i < 5 ? 21 : 60); r.w = 0; r.edu = 4; if (i >= 5) r.loc = 5; }), S = o.S; S.r.n5.b = born(d, 17); S.r.n5.st = 's'; S.r.n4.pa = ['n99']; S.r.n1.pa = ['n99']; S.r.n5.o = ''; delete S.r.n5.j;
    S.r.n1.sx = 0; for (const i of ['n2', 'n3', 'n4', 'n5']) S.r[i].sx = 1; setTie(S, 'n1', 'n2', 0.9, 's', d - 900); setTie(S, 'n1', 'n3', 0.9, '', d - 900); setTie(S, 'n1', 'n5', 0.9, 's'); setTie(S, 'n1', 'n4', 0.9, '', d - 900); S.r.n1.g = FLAT.slice(0, 7) + signOf(1) + FLAT.slice(8); lifeMonth(ctxOf(o.us, S, d), []);
    const p = S.r.n1.pr; if (p === 'n2') school++; if (p === 'n3') adult++; if (S.r.n5.pr) minor++; if (p === 'n4') kinPair++;
  }
  assert.equal(minor + kinPair, 0); assert.ok(adult > 2.5 * Math.max(1, school), `nagykorúként ismert ${adult}, iskolából ismert ${school}`);
});

test('új pár: az azonos nemű felek aránya a dokumentált arány, a lakó semmilyen adatától nem függ, és semmi nem tárolódik róla', () => {
  let all = 0, same = 0, known = 0, newer = 0; for (let n = 0; n < 2600; n++) {
    const d = dayOf(2030, 1 + (n % 6), 1), o = flat('nem-' + n, (r, i) => { r.b = born(d, 27); r.w = 0; r.edu = 4; r.sx = (i % 2) as 0 | 1; }), S = o.S, had = new Set(Object.keys(S.r)), keys0 = new Set(Object.values(S.r).flatMap((r) => Object.keys(r))); lifeMonth(ctxOf(o.us, S, d), [0, 0, 0, 0, 0, 0]);
    for (const i in S.r) { const p = S.r[i].pr; if (p !== undefined && i < p) { all++; if (S.r[p].sx === S.r[i].sx) same++; if (had.has(p) && had.has(i)) known++; else newer++; } for (const k of Object.keys(S.r[i])) assert.ok(keys0.has(k) || ['pr', 'pk', 'sp', 'own', 'until', 'ls', 'gd'].includes(k), 'új mező: ' + k); }
  }
  const e = all * SAME_SEX; console.log(`  új pár ${all}, azonos nemű ${same} (várt ${e.toFixed(1)}); ismerőssel ${known}, jövevénnyel ${newer}`); assert.ok(all > 300 && known > 20 && newer > 100); assert.ok(Math.abs(same - e) < 3.5 * Math.sqrt(e), `${same} / ${e}`); assert.ok(!/[xX]\.sx|orient/.test(PAIR_RULE_HU) && PAIR_RULE_HU.includes('1,84%'));
});

test('máshol élő lakó: évente egy lépés, az eltelt idővel arányos esélyekkel és pénzzel; az iskola és a tanulmányok vége a saját hónapjában jön', () => {
  let back = 0, want = 0, dead = 0, wantDead = 0; const days = monthDays(dayOf(2030, 1, 1), 12);
  for (let n = 0; n < 120; n++) {
    const o = flat('masutt-' + n, (r, i) => { r.b = born(dayOf(2030, 1, 1), i % 2 ? 50 : 82); r.loc = 5; r.w = 100; r.edu = 4; if (!(i % 2)) { r.st = 'r'; delete r.j; } }), S = o.S, step1 = new Map<Rid, number>();
    for (const d of days) { const w0 = new Map(Object.keys(S.r).map((i) => [i, S.r[i].w])), out = lifeMonth(ctxOf(o.us, S, d), [0, 0, 0, 0, 0, 0]); for (const i of w0.keys()) if (S.r[i].ls === d || out.dead.includes(i)) step1.set(i, (step1.get(i) ?? 0) + 1); else if (S.r[i].loc >= 0) assert.equal(S.r[i].w, w0.get(i), 'lépés nélkül nincs pénzmozgás'); for (const i of out.dead) { dead++; delete S.r[i]; } }
    assert.ok([...step1.values()].every((v) => v === 1)); back += S.c['ev.back'] ?? 0;
    for (let k = 1; k <= 48; k++) { const i = 'n' + k, old = k % 2 === 1, q = old ? 1 - dexp(-yearRate(o.S.r[i]?.sx ?? 0, 82, 2030)) : 0; if (old) wantDead += q; const h = 0.03 * dexp(1.5 * G0), pr = 0.09 * dexp(G0) * 0.15, H = h + pr * (old ? 0 : 1); want += (1 - q) * (1 - dexp(-H)) * h / H; }
  }
  console.log(`  hazatérés ${back}, képlet ${want.toFixed(0)}; haláleset ${dead}, képlet ${wantDead.toFixed(0)}`); assert.ok(Math.abs(back - want) < 3.5 * Math.sqrt(want)); assert.ok(Math.abs(dead - wantDead) < 0.12 * wantDead, 'halálozás');
  // pénz: tizenkét helybeli havi lépés összege egy évi lépésben; elköltözés után csak az eltelt hónapok számítanak
  const run1 = (loc: number, ls?: number): number => { const d0 = dayOf(2030, 1, 1), o = flat('penz2', (r, i) => { r.b = born(d0, 75); r.st = 'r'; delete r.j; r.loc = loc; r.w = 1200; if (ls !== undefined) r.ls = ls; void i; }); for (const d of monthDays(d0, 12)) lifeMonth(ctxOf(o.us, o.S, d), []); return o.S.r.n3?.w ?? NaN; };
  near(run1(5), 1200 * 0.97, 1e-6, 'évi felélés'); near(1200 - run1(-1), 1200 - run1(5), 0.02, 'helyben ugyanannyi'); near(1200 - run1(5, dayOf(2029, 11, 1)), 1200 * 0.03 * 4 / 12, 1e-4, 'négy hónapja költözött el (a lépés márciusban esedékes)');
  const s = flat('iskola-masutt', (r, i) => { r.loc = 5; r.b = i < 24 ? dayOf(2012, 2, 2) : born(dayOf(2030, 2, 1), 21); r.o = ''; if (i < 24) { r.st = 's'; r.edu = 0; delete r.j; } else { r.st = 'u'; r.until = dayOf(2030, 6, 30); r.o = 'gggffff'; delete r.j; } }); lifeMonth(ctxOf(s.us, s.S, dayOf(2030, 7, 1)), []); for (const i in s.S.r) { const r = s.S.r[i]; assert.notEqual(r.st, 's'); if (Number(i.slice(1)) > 24) { assert.equal(r.until, undefined); assert.equal(r.st, 'a'); } }
});

test('visszatérés a közéletbe: vereség vagy visszavonulás után, az eltelt idő, a becsvágy, az ismertség, a bizalom és a nyitott hely szerint', () => {
  const d = dayOf(2030, 2, 1), o = flat('vissza', (r) => { r.b = born(d, 45); r.w = 200; r.kn = 0.15; }), S = o.S, us = o.us, r = S.r.n1, h = (): number => optionsOf(ctxOf(us, S, d), 'n1', {}, { s: 2, dest: 0 }).find((q) => q[0] === 'public')?.[1] ?? 0; for (const k in S.of) S.of[k].h = 'n9';
  const urge = 4.6 * G0 + 0.8 * Math.abs(posEco(r) - 0.5); r.car.push([d - 3000, 'P']); assert.equal(inPublic(us, S, 'n1'), true); assert.equal(h(), 0, 'aki bent van, nem léphet be újra');
  r.pv = d - 1461; assert.equal(inPublic(us, S, 'n1'), false); const v = h(); near(v, 0.2 * dexp(urge) * (1 - dexp(-1461 / 365.25 / 2)), 1e-4, 'négy éve kikerült'); r.pv = d - 30; assert.ok(h() < 0.06 * v, 'közvetlenül a vereség után alig'); r.pv = d - 1461;
  r.kn = 0.45; near(h(), v * dexp(0.6), 1e-6, 'ismertség'); r.kn = 0.15; r.tr = 0.8; near(h(), v * dexp(0.3), 1e-6, 'bizalom'); r.tr = 0.5; S.of['FC-2'].h = ''; near(h(), v * dexp(0.5), 1e-6, 'nyitott hely'); S.of['FC-2'].h = 'n9'; r.g = FLAT.slice(0, T.amb) + signOf(0.9) + FLAT.slice(T.amb + 1); assert.ok(h() > 2.5 * v, 'becsvágy'); r.g = FLAT;
  S.cal.push([d + 90, 'gen', 'P|FM']); near(h(), v * dexp(0.5), 1e-6, 'az idei jelentkezésnél nem indul a hivatalban lévő'); S.cd.FM = [{ r: 'n9', pa: '', m: 0, inc: 1 }]; near(h(), v, 1e-6, 'indul a hivatalban lévő'); r.b = born(d, 80); assert.equal(h(), 0, 'felső korhatár'); r.b = born(d, 45);
  // a motor személye: a modul szerint kikerült lakó visszatérhet akkor is, ha a motor nem vonultatta vissza
  r.pid = 'f1'; us.ppl.a.f1 = { g: FLAT.slice(0, 7) + 'gggffff' } as never; assert.ok(h() > 0); delete r.pv; assert.equal(h(), 0); (us.ppl.a.f1 as { out?: string }).out = 'x'; assert.equal(inPublic(us, S, 'n1'), false); assert.ok(h() > 0, 'a motorban visszavonult személy'); delete r.pid; r.pv = d - 1461;
  let n = 0; for (let k = 0; k < 400 && !n; k++) { const S1 = copy(S), us1 = { ...us, seed: 'v' + k, x: { fiction: S1 } }, out = lifeMonth(ctxOf(us1, S1, dayOf(2030, 1, 1) + 0), []); if (!out.public.includes('n1')) continue; n++; assert.equal(S1.r.n1.pv, undefined); assert.equal(S1.r.n1.car.at(-1)![1], 'V'); assert.equal(S1.c['ev.return'], 1); assert.equal(inPublic(us1, S1, 'n1'), true); assert.ok(S1.L.some((l) => l.t.includes('visszatér'))); } assert.ok(n > 0);
});

test('mostohatestvér, mostohaszülő és egykori pár gyermeke nem lehet pár; az új pár gyermekei jelet kapnak', () => {
  const d = dayOf(2030, 1, 1), o = flat('mostoha', (r) => { r.b = born(d, 30); r.w = 0; r.edu = 4; }), S = o.S, R = S.r; R.n1.b = R.n2.b = born(d, 52); R.n3.pa = ['n1']; R.n4.pa = ['n2']; R.n5.pa = ['n2', 'n1'];
  assert.equal(stepKin(S, 'n3', 'n4'), false); stepParents(S, 'n1', 'n2'); assert.deepEqual([R.n3.sp, R.n4.sp, R.n5.sp], [['n2'], ['n1'], undefined]); stepParents(S, 'n2', 'n1'); assert.equal(R.n3.sp!.length, 1);
  assert.ok(stepKin(S, 'n3', 'n4') && stepKin(S, 'n4', 'n3') && stepKin(S, 'n1', 'n4') && stepKin(S, 'n4', 'n1')); assert.equal(stepKin(S, 'n3', 'n6'), false); assert.equal(stepKin(S, 'n1', 'n2'), false);
  // havi lépésben: a két mostohatestvér akkor sem választja egymást, ha senki más nincs a közelben, és a legerősebb kapcsolat fűzi őket össze
  let step = 0, free = 0; for (const mark of [true, false]) for (let n = 0; n < 900; n++) {
    const q = flat('m' + n, (r, i) => { r.b = born(d, 27); r.w = 0; r.edu = 4; if (i > 1) r.loc = 5; }), Q = q.S; Q.r.n1.pa = ['n91']; Q.r.n2.pa = ['n92']; if (mark) { Q.r.n1.sp = ['n92']; Q.r.n2.sp = ['n91']; } setTie(Q, 'n1', 'n2', 0.9, '', d - 900); lifeMonth(ctxOf(q.us, Q, d), []); if (Q.r.n1.pr === 'n2') { if (mark) step++; else free++; }
  } assert.equal(step, 0); assert.ok(free > 5, String(free));
  // új pár a teljes lépésben: a gyermeket nevelő fél gyermekéhez bekerül a másik fél
  let kids = 0; for (let n = 0; n < 900 && !kids; n++) { const q = flat('uj' + n, (r) => { r.b = born(d, 30); r.w = 0; r.edu = 4; }), Q = q.S; Object.assign(Q.r.n48, { b: born(d, 6), st: 's', edu: 0, o: '', pa: ['n1'] }); delete Q.r.n48.j; lifeMonth(ctxOf(q.us, Q, d), []); if (Q.r.n1.pr) { kids++; assert.deepEqual(Q.r.n48.sp, [Q.r.n1.pr]); } } assert.equal(kids, 1);
});
test('öröklés a krónikában: a cég nevével olvasható akkor is, ha a cég már megszűnt', () => {
  let n = 0; for (let k = 0; k < 20; k++) { const { o, c } = family('hir' + k), S = o.S; onDeath(c, 'n1'); const l = S.L.find((x) => x.k === 'heir'); if (!l) continue; n++; delete S.b.b1; assert.ok(l.t.startsWith('Közös Bolt: ') && !/\{b/.test(l.t)); } assert.ok(n > 5);
});
test('születés: csak a névsorba került gyermek számít, és tele névsornál is van helye', () => {
  let ev = 0, kids = 0; for (let n = 0; n < 60; n++) { const d = dayOf(2030, 1, 1), o = flat('szul' + n, (r, i) => { r.b = born(d, 30); r.kn = 0.5; const p = 'n' + (i % 2 ? i : i + 2); r.pr = p; r.pk = 2; }), S = o.S, c = ctxOf(o.us, S, d); while (Object.keys(S.r).length < 61) assert.ok(newResident(c, 't', { b: dayOf(1960, 1, 1), kn: 0.5, loc: 3 })); lifeMonth(c, []); ev += S.c['ev.child'] ?? 0; for (const i in S.r) if (S.r[i].pa) kids++; assert.ok(!S.c.fullKid || Object.keys(S.r).length === 64); }
  assert.equal(ev, kids); assert.ok(kids > 20, String(kids));
});

// ---------------------------------------------------------------- hosszú futás
for (const id of IDS) test(`száz év modulfutás: ${id}: rokonság, kiskorúak, összevonás, archívum`, () => {
  const o = openState(id, { seed: 'szaz', fill: true }), R = start(o), S = o.S, C = castOf(id), cast = Object.keys(S.r).filter((i) => S.r[i].org === 'c'); note(R); const t0 = process.cpuUsage(); let own = 0, low = 0; const pop: number[] = [];
  run(R, 1200, (c) => { const t = process.cpuUsage(); legal(c); for (const i of cast) assert.ok(S.r[i] !== undefined || R.dead.has(i), 'a szereplő csak halálával kerülhet ki a névsorból'); if (c.m === 1) { pop.push(Object.keys(S.r).length); for (const k in S.t) low = Math.min(low, S.t[k][1]); } own += process.cpuUsage(t).user; });
  const cpu = (process.cpuUsage(t0).user - own) / 1000 / 100, opening = new Set(C.pair.map(([a, b]) => tieKey(o.id[a], o.id[b]))); let bad = 0; for (const [k, [a, b]] of R.pairs) if (!opening.has(k) && related(R.tree, a, b)) bad++; assert.equal(bad, 0, 'rokon pár a teljes családfán');
  // a nyitó szereplők 2050-ben: mindenki a névsorban van, aki él (elhunytként jelölt vagy élő)
  assert.ok(R.pairs.size > 40); assert.ok((S.c['ev.child'] ?? 0) > 20 && S.c.dead > 45, JSON.stringify(S.c)); assert.ok(Math.min(...pop.slice(1)) >= 30, `legkisebb névsor: ${Math.min(...pop)}`);
  assert.ok(!Object.keys(S.r).some((i) => S.r[i].org === 'c' && ageOf(S.r[i], R.day) > 118)); assert.ok(low <= -0.3, `vetélytársak a száz évben: a leggyengébb kapcsolat ${low}`);
  const kindsN = S.L.reduce<Record<string, number>>((m, l) => { m[l.k] = (m[l.k] ?? 0) + 1; return m; }, {}); console.log(`  ${id}: ${cpu.toFixed(2)} ms CPU/év (terhelt gépen, a teszt pótlásaival); párok ${R.pairs.size}; névsor ${Math.min(...pop)}–${Math.max(...pop)}; ${Object.entries(S.c).map(([k, v]) => k + ' ' + Math.round(v)).join(', ')}; krónika ${JSON.stringify(kindsN)}; negatív kapcsolat ${Object.values(S.t).filter((t) => t[1] < 0).length}; ${Object.keys(S.t).length} kapcsolat; családok ${Object.values(S.h).map((h) => h.n + ' ' + h.inf).join(', ')}`);
});
test('a szereposztás élő tagjai nem vonhatók össze; a nem szereplők ismertség szerint, a rangsorolt családból kettő marad', () => {
  for (const id of IDS) {
    const o = openState(id, { seed: 'fold' }), S = o.S, c = ctxOf(o.us, S, dayOf(2020, 1, 1)); let n = 0; while (newResident(c, 'x' + n, { b: dayOf(1985, 5, 5), kn: 0.02 * (n % 7) }) !== null && n < 80) n++; assert.equal(Object.keys(S.r).length, 61, 'három hely a gyermekeké'); assert.equal(n, 80, 'mindig van összevonható névtelen');
    foldPeople(c); assert.equal(Object.keys(S.r).length, 60); for (const k of Object.values(o.id)) if (castOf(id).res.some((r) => o.id[r[0]] === k)) assert.ok(S.r[k], k); assert.ok(S.a.length <= 60); for (const a of S.a) assert.equal(a.d, undefined); assert.ok(Object.keys(S.r).filter((i) => S.r[i].org === 'g').every((i) => S.r[i].kn >= 0.05), 'a legkevésbé ismertek sávja megy előbb');
  }
  const o = miniTown(64, { seed: 'csalad', kids: 0 }), S = o.S, c = ctxOf(o.us, S, dayOf(2020, 1, 1)); for (const i in S.r) { S.r[i].kn = 0; S.r[i].b = dayOf(1985, 1, 1); S.r[i].fam = 'h1'; delete S.r[i].pr; delete S.r[i].pk; } S.t = {}; S.b = {}; for (const k in S.of) S.of[k].h = ''; S.h = { h1: { n: 'Család', inf: 0.5, pt: [0, 0, 0, 0, 0], pk: 0.5, since: S.an } };
  for (const i of Object.keys(S.r).slice(0, 4)) S.r[i].kn = 0.5; foldPeople(c); assert.equal(Object.keys(S.r).length, 60);
  for (const i in S.r) S.r[i].kn = 0.5; assert.equal(Object.keys(S.r).length, 60); assert.ok(newResident(c, 'y', { b: dayOf(1980, 1, 1), kn: 0.5 })); assert.equal(newResident(c, 'z', { b: dayOf(1980, 1, 1) }), null, 'tele névsor: a jövevény névtelen marad'); assert.equal(S.c.full, 1);
  for (let k = 0; k < 3; k++) assert.ok(newResident(c, 'gy' + k, { b: c.day - 5, w: 0, kn: 0.5 }), 'a gyermekek helye'); assert.equal(newResident(c, 'gy3', { b: c.day - 5 }), null); assert.deepEqual([S.c.full, S.c.fullKid], [2, 1]);
});

// ---------------------------------------------------------------- megismételhetőség, semlegesség
test('két futás azonos; mentés és betöltés menet közben nem változtat; a név és a származás nem számít', () => {
  for (const id of IDS) {
    const A = start(openState(id, { seed: 'det', fill: true })), B = start(openState(id, { seed: 'det', fill: true })); run(A, 90); run(B, 41); const S = copy(B.o.S); B.o = { ...B.o, S, us: copy({ ...B.o.us, x: { fiction: S } }) }; B.o.S = B.o.us.x!.fiction!; run(B, 49); assert.equal(JSON.stringify(A.o.S), JSON.stringify(B.o.S));
    assert.ok(!/null|undefined|NaN/.test(JSON.stringify(A.o.S))); const Z = start(openState(id, { seed: 'más', fill: true })); run(Z, 90); assert.notEqual(JSON.stringify(A.o.S.r), JSON.stringify(Z.o.S.r));
  }
  const strip = (S: FicState): string => JSON.stringify([Object.values(S.r).map(({ n: _n, org: _o, ...r }) => r), S.t, S.b, S.of]); const go = (f: (S: FicState) => void): string => { const o = miniTown(30, { seed: 'nev' }); f(o.S); const R = start(o); run(R, 60); return strip(o.S); };
  const base = go(() => {}); assert.equal(go((S) => { Object.values(S.r).forEach((r, i) => { r.n = 'Másik ' + String.fromCharCode(65 + i); }); }), base, 'átnevezés'); assert.equal(go((S) => { for (const i in S.r) S.r[i].org = 'c'; }), base, 'származás nem zsúfolt településen');
});
test('a kódban nincs szereplő neve vagy kulcsa; a származást csak az összevonás olvassa', () => {
  const src = readFileSync(new URL('../src/usa/fiction-life.ts', import.meta.url), 'utf8').replaceAll("placeCol('p25')", '').replace(/\/\*\*[\s\S]*?\*\//g, ''); for (const id of IDS) for (const r of castOf(id).res) { assert.ok(!src.includes(r[1]), r[1]); for (const w of r[1].split(' ')) if (w.length > 3) assert.ok(!new RegExp(`\\b${w}\\b`).test(src), w); assert.ok(!src.includes(`'${r[0]}'`), r[0]); }
  assert.ok(!/Math\.(random|exp|log|pow)|Date|rngOf/.test(src)); const at = [...src.matchAll(/\.org\b/g)].map((m) => src.slice(0, m.index).lastIndexOf('\nfunction ')); for (const i of at) assert.match(src.slice(i + 1, i + 20), /^function fold\(/); assert.equal(at.length, 1);
});

// ---------------------------------------------------------------- kapcsolatok, befolyás, vonások
test('kapcsolatok: közös színtér erősít, versengés ront, a távolság halványít; a határok megmaradnak', () => {
  const d0 = dayOf(2030, 1, 1), o = flat('kapocs', (r, i) => { r.b = born(d0, 40); r.q = i % 2 ? 1 : 0; if (i >= 4) r.loc = 3; r.g = FLAT; }), S = o.S; const firm = (b: string, i: Rid): void => { S.b[b] = { n: b, s: 2, o: [[i, 1]], e: 20, k: 100, d: 0, z: 0.5, m: 0.1, since: 0, loc: -1, org: 'g' }; S.r[i].j = b; };
  firm('b1', 'n1'); firm('b2', 'n2'); S.r.n3.j = S.r.n4.j = 'p'; setTie(S, 'n10', 'n11', 0.25, '', 1); S.r.n12.pa = ['n13']; setTie(S, 'n12', 'n13', 0.5, '', 1); const seen: number[] = [];
  for (const d of monthDays(d0, 300)) { tiesMonth(ctxOf(o.us, S, d)); seen.push(getTie(S, 'n1', 'n2')); } assert.ok(Math.min(...seen) <= -0.3, `versengő tulajdonosok: ${Math.min(...seen)}`); assert.ok(getTie(S, 'n3', 'n4') > 0.35); assert.equal(S.t['n10|n11'], undefined, 'a közös színtér nélküli kapcsolat elhal'); assert.ok(getTie(S, 'n12', 'n13') > 0.25, 'a család lassabban halványul');
  assert.ok(S.L.some((l) => l.k === 'tie')); const c = ctxOf(o.us, S, d0); assert.ok(relationOf(c, 'n3', 'n4').includes('friend')); setTie(S, 'n1', 'n2', -0.5); assert.deepEqual(relationOf(c, 'n1', 'n2'), ['rival']);
});
test('egy máshol élő, senkihez nem kötődő lakó felvétele nem változtat a többiek hónapján', () => {
  for (const id of IDS) for (let m = 0; m < 12; m++) {
    const go = (add: boolean): string => { const o = openState(id, { seed: 'fgt', fill: true }), S = o.S, d = monthDays(S.an, 12)[m], c = ctxOf(o.us, S, d); if (add) S.r.n9000 = { n: 'Lakó Távoli', sx: 0, b: born(d, 19), g: FLAT, o: 'ggggggg', fam: 'h900', loc: 251, q: 0, st: 'a', edu: 2, j: 'x3', w: 60, kn: 0, tr: 0.5, car: [], org: 'g' }; lifeMonth(c, []); tiesMonth(c); delete S.r.n9000; return JSON.stringify([S.r, S.t]); }; assert.equal(go(true), go(false), `${id} ${m}`);
  }
});
test('kiskorúak kapcsolatai: nagykorúval csak család, az iskolai barátság a nagykorúságig áll', () => {
  const d0 = dayOf(2030, 1, 1), o = flat('kis', (r, i) => { r.b = born(d0, i < 10 ? 16 : 45); if (i < 10) { r.st = 's'; r.sc = 0; r.o = ''; delete r.j; } }), S = o.S; S.r.n2.b = born(d0, 20); setTie(S, 'n1', 'n2', 0.4, 's'); for (const d of monthDays(d0, 11)) tiesMonth(ctxOf(o.us, S, d)); assert.equal(getTie(S, 'n1', 'n2'), 0.4, 'változatlan');
  const kid = Array.from({ length: 10 }, (_, i) => 'n' + (i + 1)); let kk = 0; for (const k in S.t) { const [a, b] = k.split('|'), m = Number(kid.includes(a)) + Number(kid.includes(b)); if (m === 2) { kk++; assert.ok(S.t[k][0].includes('s') && S.t[k][1] >= 0); } else assert.equal(m, 0, k); } assert.ok(kk > 5);
  for (const d of monthDays(dayOf(2032, 4, 1), 2)) tiesMonth(ctxOf(o.us, S, d)); assert.ok(S.t['n1|n2'][2]! > 0 && S.t['n1|n2'][0].includes('s'), 'a nagykorúság napja rögzül, az eredet marad');
});
test('befolyás: a részek összege 1, a nyitó rangsor a képletből következik, új család bekerül, a régi kieshet', () => {
  for (const id of IDS) {
    const o = openState(id, { seed: 'bef', fill: true }), S = o.S, c = ctxOf(o.us, S, dayOf(2017, 1, 1)), L = influenceOf(c); assert.ok(Math.abs(L.reduce((s, x) => s + x.I, 0) - 1) < 1e-3); for (const x of L) assert.ok(Math.abs(x.pt.reduce((a, b) => a + b, 0) - x.I) < 1e-9); influenceYear(c); for (const h in S.h) if (S.h[h].since === S.an) assert.ok(Math.abs(S.h[h].inf - L.find((x) => x.h === h)!.I) < 1e-3);
    console.log(`  ${id} nyitó rangsor: ${Object.values(S.h).sort((a, b) => b.inf - a.inf).slice(0, 7).map((h) => h.n + ' ' + h.inf.toFixed(3)).join(', ')}`);
    const cb = influenceOf(c, { share: () => ({ wealth: 1, jobs: 0, media: 0 }), office: () => 0 }); assert.ok(Math.abs(cb.reduce((s, x) => s + x.I, 0) - 1) < 1e-3, 'a kívülről kapott részekkel is');
  }
  const o = miniTown(20, { seed: 'uj', kids: 0, firms: 0 }), S = o.S; S.t = {}; for (const k in S.of) S.of[k].h = ''; const ids = Object.keys(S.r); for (const i of ids) { S.r[i].w = 10; delete S.r[i].pr; delete S.r[i].pk; } S.r[ids[0]].fam = 'h90'; S.r[ids[1]].fam = 'h91'; S.h = { h90: { n: 'Régi', inf: 0.6, pt: [0.6, 0, 0, 0, 0], pk: 0.6, since: 0 } };
  S.b.b9 = { n: 'Új Cég', s: 0, o: [[ids[1], 1]], e: 30, k: 400, d: 0, z: 0.6, m: 0.1, since: 0, loc: -1, org: 'g' }; S.r[ids[0]].w = 0; for (let y = 2020; y < 2030; y++) influenceYear(ctxOf(o.us, S, dayOf(y, 1, 1)));
  assert.ok(S.h.h91.inf > 0.4, 'az új vállalkozó megelőzi a régit'); assert.equal(S.h.h90, undefined, 'öt év után kiesik'); assert.ok(S.L.some((l) => l.k === 'house' && l.why.every((w) => /\d/.test(w))));
  setTie(S, ids[2], ids[1], 0.5, '', 1); assert.equal(houseTie(ctxOf(o.us, S, dayOf(2030, 1, 1)), S.r[ids[2]].fam, 'h91'), 0.5);
});
test('befolyás: az öt rész súlya a tervé, a tárolt részek összege mindig a tárolt befolyás; változatlan értéknél a hír a rangsorról szól', () => {
  const o = openState('kestrel', { seed: 'suly', fill: true }), S = o.S; for (const k in S.b) if (S.b[k].s === 4) S.b[k].o = [[o.id.t1, 1]]; const L = influenceOf(ctxOf(o.us, S, dayOf(2017, 1, 1))); [0.3, 0.25, 0.2, 0.1, 0.15].forEach((v, k) => assert.ok(Math.abs(L.reduce((s, x) => s + x.pt[k], 0) - v) < 1e-9, 'rész ' + k));
  for (let y = 2017; y < 2030; y++) { influenceYear(ctxOf(o.us, S, dayOf(y, 1, 1))); for (const i in S.r) S.r[i].w *= 1 + ((Number(i.slice(1)) * y) % 7) / 10; for (const h in S.h) assert.ok(Math.abs(S.h[h].pt.reduce((a, b) => a + b, 0) - S.h[h].inf) < 4e-4, `${y} ${h}`); }
  for (const l of S.L) if (l.k === 'house') { const m = /([\d,]+)% után ([\d,]+)%/.exec(l.why[0]); if (m) assert.notEqual(m[1], m[2], l.t); }
});
test('vonások: januárban legfeljebb egy jel, csak a modul vonásai, a célérték fölött nincs hatás', () => {
  const o = openState('kestrel', { seed: 'drift', fill: true }), S = o.S, own = o.id[castOf('kestrel').firm[0][3][0][0]]; const g0 = Object.fromEntries(Object.keys(S.r).map((i) => [i, S.r[i].g])); let moved = 0; const val = (g: string, k: number): number => Math.round(A64V(g[k]) * 63);
  for (let y = 2017; y < 2067; y++) { const was = Object.fromEntries(Object.keys(S.r).map((i) => [i, S.r[i].g])); driftYear(ctxOf(o.us, S, dayOf(y, 1, 1))); for (const i in S.r) for (let k = 0; k < 14; k++) { const d = val(S.r[i].g, k) - val(was[i], k); assert.ok(Math.abs(d) <= 1); if (k < 7) assert.equal(d, 0); if (d) { moved++; assert.ok(val(was[i], k) / 63 < 0.75); } } }
  assert.ok(moved > 50); assert.ok(val(S.r[own].g, T.biz) >= Math.min(47, val(g0[own], T.biz)));
});

test('költség: egy szimulált év teli névsorral', () => {
  const R = start(openState('kestrel', { seed: 'ido', fill: true })); run(R, 240); const S = R.o.S, us = R.o.us; let life = 0, tie = 0, year = 0; const t = (f: () => void): number => { const a = process.cpuUsage(); f(); const b = process.cpuUsage(a); return (b.user + b.system) / 1000; }, Y = 40;
  for (const d of monthDays(R.day, 12 * Y)) { const c = ctxOf(us, S, d); life += t(() => { for (const i of lifeMonth(c, [0.4, 0.4, 0.8, 0.7, 0.1, 0.1]).dead) { release(S, i); onDeath(c, i); } }); tie += t(() => tiesMonth(c)); if (c.m === 1) year += t(() => { influenceYear(c); driftYear(c); foldPeople(c); }); }
  const all = (life + tie + year) / Y; console.log(`  élet ${(life / Y).toFixed(2)}, kapcsolatok ${(tie / Y).toFixed(2)}, év eleje ${(year / Y).toFixed(2)}, összesen ${all.toFixed(2)} ms CPU/év (terhelt gép; ${Object.keys(S.r).length} lakó, ${Object.keys(S.t).length} kapcsolat)`); assert.ok(all < 80, 'csak nagyságrendi hiba ellen: a terhelt gép ideje többszörösen ingadozik, a korlátot (2,5 ms) a labor méri');
});
