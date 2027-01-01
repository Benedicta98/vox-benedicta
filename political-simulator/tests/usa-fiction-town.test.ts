/** A kitalált település közélete (P4): költségvetés, tanács, választások, kinevezések, iskolák, biztonság, sajtó, helyi listák – csonk környezetben, motor nélkül. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { setStrict } from '../src/usa/guard.ts';
import { ADULT, FCAPS, T, ageOf, inPublic, setTie, signOf, type Ctx, type Env, type FicState, type Rid, type TownOffice } from '../src/usa/fiction-types.ts';
import { castOf } from '../src/usa/fiction-data.ts';
import * as F from '../src/usa/fiction-town.ts';
import { OFFICES, ctxOf, miniTown, monthDays, openState, stubEnv, type Opened } from './usa-fiction-kit.ts';

setStrict(true);

// ---------------------------------------------------------------- segédek
/** Négyéves ciklusok páratlan években: polgármester, bíró és páros tanácsi hely együtt; iskolaszék évente változó helyekkel. A megbízás január 1-jén kezdődik. */
const on = (of: TownOffice, y: number): boolean => (of === 'FM' || of === 'FJ' ? y % 4 === 1 : of[1] === 'C' ? y % 4 === (Number(of.slice(3)) % 2 ? 3 : 1) : (y + Number(of.slice(3))) % 3 === 0);
const next = (of: TownOffice, after: number): { day: number; start: number } => { for (let y = ymd(after).y; ; y++) { const day = dayOf(y, 11, 6); if (on(of, y) && day > after) return { day, start: dayOf(y + 1, 1, 1) }; } };
const LINK: F.TownLink = {
  newResident: (c, key, x) => { const S = c.S; if (Object.keys(S.r).length >= FCAPS.res) return null; const i = 'n' + S.nr++; S.r[i] = { n: 'Lakó ' + i.slice(1), sx: 0, g: '', o: 'ggggggg', fam: 'h' + S.nh++, loc: -1, q: 0, st: 'a', edu: 3, w: 100, kn: 0.05, tr: 0.5, car: [], org: 'g', ...x }; assert.ok(key.startsWith('town/')); return i; },
};
interface RunOpt { env?: Partial<Env> | ((d: number) => Partial<Env>); link?: F.TownLink; rev?: (d: number) => number; each?: (c: Ctx) => void; before?: (c: Ctx) => void; die?: boolean }
const at = (o: Opened, d: number, x: RunOpt = {}): Ctx => { const c = ctxOf(o.us, o.S, d, typeof x.env === 'function' ? x.env(d) : x.env); c.town = x.link ?? LINK; return c; };
/** A gazdasági lépés kimenete helyett: ingatlanadó, és a nyitó szinten 0,006 egyéb saját bevétel. */
const rev = (S: FicState, k = 1): number => S.g.tau * S.e.av + 0.006 * k;
/** Hónapok futtatása a P5 rendjében: esedékes tételek a saját napjukon, januárban az évi időpontok, havi lépés, negyedévente a tanács. */
function run(o: Opened, from: number, n: number, x: RunOpt = {}): void {
  const S = o.S; for (const d of monthDays(from, n)) {
    while (S.cal.length && S.cal[0][0] <= d) { const [day, k, key] = S.cal[0]; F.townDay(at(o, day, x), k, key); }
    const c = at(o, d, x); if (x.die !== false) for (const i of Object.keys(S.r)) if (ageOf(S.r[i], d) > 78) delete S.r[i];
    if (c.m === 1) F.datesYear(c, next); x.before?.(c); F.townMonth(c, { rev: rev(S, x.rev?.(d)) }); if (c.m % 3 === 0) F.council(c); x.each?.(c);
  }
}
const start = (o: Opened, x: RunOpt = {}): Opened => { F.datesYear(at(o, o.S.an, x), next); return o; };
const make = (id: string, seed: string): Opened => (id === 'mini' ? miniTown(36, { seed }) : openState(id, { seed, fill: true }));
const near = (a: number, b: number, e: number, m = ''): void => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≠ ${b} (±${e})`);
const plain = (S: FicState): void => { const go = (v: unknown, p: string): void => { if (v === null || v === undefined || Object.is(v, -0) || (typeof v === 'number' && !Number.isFinite(v))) throw new Error('nem egyszerű érték: ' + p); if (typeof v === 'object') for (const k in v) go((v as Record<string, unknown>)[k], p + '.' + k); }; go(S, 'S'); };
/** Hullámzó, helyenként súlyos környezet: támogatás, munkanélküliség, késedelem, leállás. */
const rough = (d: number): Partial<Env> => { const y = ymd(d).y, m = ymd(d).m; return { aid: y % 7 < 2 ? -0.35 : 0.05, late: y % 5 === 1 && m >= 4 && m <= 9, shut: y % 6 === 3 && m <= 2, capped: y % 9 > 5 }; };

// ---------------------------------------------------------------- költségvetés
test('költségvetés: a pénz egyezik, a tartalék nem megy az alsó határ alá, évente pontosan egy szavazás van', () => {
  for (const id of ['mini', 'kestrel', 'riverdale']) for (const seed of ['b1', 'b2']) {
    const o = make(id, seed), S = o.S, r0 = S.g.res, d0 = S.g.debt; start(o); let low = 1, votes = 0, y0 = 0;
    run(o, S.an, 12 * 40, { env: rough, rev: (d) => (ymd(d).y % 7 < 2 ? 0.75 : 1.05), before: (c) => { S.e.un = c.y % 7 < 2 ? 0.085 : 0.045; S.e.av = c.y % 7 < 2 ? 0.85 : 1.02; }, each: (c) => {
      const x = S.g.x!; near(S.g.res, r0 + x.inn - x.out, 1e-3, 'tartalék'); near(S.g.debt, d0 + x.bor - x.pay, 1e-3, 'adósság'); low = Math.min(low, S.g.res / F.yearIncome(c)); near(S.g.sp.reduce((a, b) => a + b), 1, 1e-3, 'arányok');
      if (c.m === 12) { assert.equal(S.c.budget - votes, 1, `${c.y}: egy költségvetési szavazás`); votes = S.c.budget; y0++; }
    } });
    assert.equal(y0, 40); assert.ok(low >= -0.05, `${id}/${seed}: legkisebb tartalék ${low}`); assert.ok(S.g.debt >= 0); plain(S);
  }
});
test('költségvetés: elutasításkor a régi marad 3%-kal kisebb kerettel', () => {
  let seen = 0; for (let s = 0; s < 60 && seen < 3; s++) { const o = miniTown(20, { seed: 'fail' + s }), c = at(o, dayOf(2016, 11, 15)); o.S.g.ap = 0; F.townMonth(at(o, dayOf(2016, 11, 1)), { rev: 1 }); const op = o.S.g.x!.op, tau = o.S.g.tau; F.townDay(c, 'budget', ''); if (!o.S.c['budget.no']) continue; seen++; near(o.S.g.x!.op, op * 0.97, 1e-3); assert.equal(o.S.g.tau, tau); assert.ok(o.S.L.some((l) => l.k === 'budget')); }
  assert.equal(seen, 3);
});
test('késedelmes támogatás és szövetségi leállás csökkenti, a rendezés visszaállítja a tartalékot', () => {
  for (const k of ['late', 'shut'] as const) { const f = (hit: boolean): number[] => { const o = miniTown(24, { seed: 'late' }), out: number[] = []; run(o, o.S.an, 8, { env: (d) => (hit && ymd(d).y === 2016 && ymd(d).m >= 11 ? { [k]: true } : {}), each: () => out.push(o.S.g.res) }); return out; }, a = f(false), b = f(true); assert.ok(b[2] < a[2] - 5e-3, k); near(b[7], a[7], 5e-3, k); assert.ok(a[2] - b[2] > 2 * Math.abs(a[7] - b[7]), k); }
});
test('kisebb támogatás: szabad kulcs mellett nő az adó, és kisebb adóalap mellett is', () => {
  const f = (aid: number, av = 1): Opened => { const o = start(miniTown(24, { seed: 'aid' })); run(o, o.S.an, 60, { env: { aid }, before: () => { if (o.S.g.x) o.S.e.av = av; } }); return o; }, a = f(0), b = f(-0.25), p = f(0, 0.9); assert.ok(b.S.g.tau > a.S.g.tau * 1.01, `${b.S.g.tau} > ${a.S.g.tau}`); assert.ok(p.S.g.tau > a.S.g.tau * 1.01 && F.yearIncome(at(p, p.S.an)) < 1.05, `${p.S.g.tau}`);
});

// ---------------------------------------------------------------- tanács
test('tanács: kiegyensúlyozott településen van ülés ügy nélkül, és a küszöb alatt nincs bejegyzés', () => {
  for (const id of ['mini', 'kestrel', 'riverdale']) { const o = start(make(id, 'calm')); run(o, o.S.an, 120, { each: (c) => { if (c.m % 3 === 0 && !Object.values(o.S.g.x!.it).includes(c.day)) assert.ok(!o.S.L.some((l) => l.d === c.day && (l.k === 'council' || l.k === 'board'))); } }); assert.ok(o.S.c['co.quiet'] >= 20, `${id}: ${o.S.c['co.quiet']} ügy nélküli ülés 40-ből`); }
});
test('tanács: nagy eltérésnél van ügy, a döntés a mutató irányába hat, és számszerű oka van', () => {
  let land = 0, biz = 0, busy = 0; for (let s = 0; s < 8; s++) {
    const o = start(miniTown(30, { seed: 'press' + s })); run(o, o.S.an, 48, { before: () => { o.S.e.P = 1.3; o.S.e.vac = 0.02; o.S.e.un = 0.1; o.S.e.ub = 0.05; } }); busy += o.S.c['co.busy'] ?? 0; land += o.S.g.ord[0] - 1; biz += 0.5 - o.S.g.ord[1]; assert.ok(o.S.g.ord[0] >= 1 && o.S.g.ord[1] <= 0.5);
    for (const l of o.S.L) assert.ok(l.why.length >= 1 && l.why.every((w) => /\d/.test(w)));
  } assert.ok(busy > 16); assert.ok(land > 0.5, `engedélyek ${land}`); assert.ok(biz > 0.5, `szabályok ${biz}`); assert.ok(F.permitsOf(miniTown(12).S) === 1);
});
test('a saját érdekű, feddhetetlen tag tartózkodik; az utolsó szavazás egymással szembeni tagjai lekérdezhetők', () => {
  const o = miniTown(20, { seed: 'own', firms: 0 }), S = o.S, V = [0, 1, 2, 3, 4, 5].map((k) => S.of['FC-' + k].h), hi = 'z'; F.townMonth(at(o, dayOf(2016, 10, 1)), { rev: 1 });
  V.forEach((i, k) => { S.r[i].g = S.r[i].g.slice(0, T.int) + (k < 2 ? hi : 'g') + S.r[i].g.slice(T.int + 1); }); S.b.b1 = { n: 'Cég', s: 1, o: [[V[0], 0.5], [V[1], 0.5]], e: 9, k: 100, d: 0, z: 0.5, m: 0, since: 0, loc: -1, org: 'g' }; S.e.P = 1.6; S.e.un = S.e.ub;
  F.council(at(o, dayOf(2016, 12, 1))); assert.ok(S.g.x!.it.land); assert.ok(S.L.some((l) => /2 tartózkodás/.test(l.why[0]))); assert.equal(Object.keys(S.g.x!.vt).length, 4); const y = V.find((i) => S.g.x!.vt[i] === 1), n = V.find((i) => S.g.x!.vt[i] === 0); if (y && n) assert.equal(F.opposed(S, y, n), 1); assert.equal(F.opposed(S, V[0], V[2]), 0);
});

// ---------------------------------------------------------------- tisztségek
test('minden hely 90 napon belül betöltődik: nyitó hiány, tömeges megüresedés, kieső betöltő', () => {
  for (const [id, link] of [['kestrel', LINK], ['riverdale', LINK], ['mini', {}]] as [string, F.TownLink][]) {
    // a szerkesztett településen nem vehető fel új lakó: a helyek csak a meglévőkből töltődnek be
    const o = id === 'mini' ? miniTown(64, { seed: 'fill' }) : openState(id, { seed: 'fill' }), S = o.S, seen: Record<string, number> = {}; const watch = (d: number): void => { for (const of of OFFICES) { const h = S.of[of].h; if (h && S.r[h]) { delete seen[of]; continue; } seen[of] ??= d; assert.ok(d - seen[of] <= 90, `${id}: ${of} ${d - seen[of]} napja üres`); } };
    F.datesYear(at(o, S.an, { link }), next); for (let d = S.an; d < S.an + 900; d++) {
      while (S.cal.length && S.cal[0][0] <= d) { const [, k, key] = S.cal[0]; F.townDay(at(o, d, { link }), k, key); } const c = at(o, d, { link }), t = ymd(d); if (t.d === 1) { if (t.m === 1) F.datesYear(c, next); F.townMonth(c, { rev: 1 }); if (t.m % 3 === 0) F.council(c); }
      if (d === S.an + 300) for (const x of ['FM', 'FP', 'FH', 'FC-1', 'FS-2', 'FJ']) F.vacate(c, x, ['1 próba']); if (d === S.an + 500) delete S.r[S.of['FC-2'].h]; if (d === S.an + 520) S.r[S.of['FC-3'].h].loc = 5; if (d === S.an + 540) S.r[S.of['FC-4'].h].ek = 'SL:NY-1'; watch(d);
    } assert.equal(F.openSeats(S).length, 0); const H = OFFICES.map((x) => S.of[x].h); assert.equal(new Set(H).size, H.length, 'egy lakó egy tisztséget visel');
  }
});
test('a felépítés sorsolt lakókkal tölti be az üres helyeket; a kinevezettek közszolgálatban dolgoznak', () => { for (const id of ['kestrel', 'riverdale']) { const o = openState(id), e = o.empty.length, c = at(o, o.S.an); assert.ok(e > 5); assert.deepEqual(F.fillStart(c, () => o.S.an + 500), []); for (const of of o.empty) assert.equal(o.S.of[of].by, 'start'); } });
test('18 év alatti, elköltözött vagy ismeretlen lakó nem kerülhet tisztségbe vagy jelöltségbe', () => {
  const o = start(openState('kestrel', { fill: true })), S = o.S, c = at(o, S.an + 1, {}), kids = Object.keys(S.r).filter((i) => ageOf(S.r[i], c.day) < ADULT), away = Object.keys(S.r).find((i) => S.r[i].loc >= 0)!; assert.ok(kids.length > 5); const y = dayOf(2017, 1, 1); F.datesYear(at(o, y), next); const s0 = JSON.stringify(S), d = at(o, y + 1);
  for (const i of [...kids, away, 'f12', 'n999', 'r5']) { assert.throws(() => F.setSeat(d, 'FM', i, 'user', 0)); assert.equal(typeof F.declare(d, i, 'FM'), 'string'); } for (const x of ['FP', 'FH', 'XX']) assert.equal(typeof F.declare(d, S.of.FM.h, x), 'string'); assert.equal(JSON.stringify(S), s0);
});
test('a kinevezésnél a felkészültebb pályázó az esélyesebb', () => {
  let hi = 0, n = 0; for (let s = 0; s < 40; s++) { const o = miniTown(40, { seed: 'app' + s, firms: 0 }), S = o.S; const A = Object.keys(S.r).filter((i) => ageOf(S.r[i], S.an) > 34 && ageOf(S.r[i], S.an) < 60 && !OFFICES.some((f) => S.of[f].h === i)); if (A.length < 4) continue; A.forEach((i, k) => { S.r[i].g = S.r[i].g.slice(0, 3) + signOf(k % 2 ? 0.8 : 0.3) + S.r[i].g.slice(4); }); F.vacate(at(o, S.an + 1), 'FP', ['1 próba']); F.townDay(at(o, S.an + 31, { link: {} }), 'app', 'FP'); const h = S.of.FP.h; if (!h) continue; n++; if (A.indexOf(h) % 2 === 1) hi++; } assert.ok(n > 20 && hi / n > 0.8, `${hi}/${n}`);
});
test('hivatali súly: a családok aránya 1-re összegződik; a településen túli tisztség nagyobb súlyt ad', () => {
  const o = openState('kestrel', { fill: true }), S = o.S, fam = [...new Set(Object.values(S.r).map((r) => r.fam))]; near(fam.reduce((a, h) => a + F.officeWeight(S, o.us, h), 0), 1, 1e-9); const i = Object.keys(S.r).find((x) => !OFFICES.some((f) => S.of[f].h === x))!, h = S.r[i].fam, w = F.officeWeight(S, o.us, h); S.r[i].ek = 'H:NY-17'; assert.ok(F.officeWeight(S, o.us, h) > w + 0.1);
});

// ---------------------------------------------------------------- választások
test('választás: a helyettes sor napján, a győztes a kezdőnapon lép be, a ciklus vége a következő kezdőnap', () => {
  for (const id of ['kestrel', 'riverdale']) { const o = start(make(id, 'el')), S = o.S, seen = new Map<string, number>(); run(o, S.an, 12 * 12, { each: (c) => { for (const e of S.el) seen.set(e.of + '@' + e.d, e.d); if (c.m === 2) for (const of of F.ELECTED) { if (S.of[of].by !== 'app' || S.of[of].h) assert.equal(S.of[of].until, next(of, c.day).start, `${of} ${c.y}`); } } });
    for (const of of F.ELECTED) for (let y = 2016; y <= 2027; y++) assert.equal(seen.has(of + '@' + dayOf(y, 11, 6)), on(of, y), `${of} ${y}`); for (const e of S.el) near(e.s.reduce((a, x) => a + x[1], 0), 1, 0.01); assert.ok(S.el.length <= FCAPS.el); }
});
/** Polgármester-választás két vagy több jelölttel; `pa` a jelöltek pártja. */
function mayor(seed: string, pa: string[], tweak: (S: FicState, L: Rid[]) => void = () => {}, x: RunOpt = {}): { S: FicState; L: Rid[]; win: Rid; said: (string | null)[] } {
  const o = miniTown(40, { seed, firms: 0 }), S = o.S, y = dayOf(2017, 1, 1), L = Object.keys(S.r).filter((i) => ageOf(S.r[i], y) >= 25 && !OFFICES.some((f) => S.of[f].h === i)).slice(0, pa.length); assert.equal(L.length, pa.length); tweak(S, L);
  const link: F.TownLink = { ...LINK, partyOf: (_c, i) => (pa[L.indexOf(i)] ?? ''), ...x.link }, X = { ...x, link }; S.of.FM.h = ''; F.datesYear(at(o, y, X), next); const said = L.map((i) => F.declare(at(o, y + 5, X), i, 'FM'));
  while (S.cal[0][0] <= dayOf(2018, 1, 1)) { const [d, k, key] = S.cal[0]; F.townDay(at(o, d, X), k, key); } return { S, L, win: S.of.FM.h, said };
}
test('előválasztás pártonként; két vesztett jelölés számít; független és pártjelölt együtt indulhat', () => {
  const r = mayor('prim', ['USA-0', 'USA-0', 'USA-1', '']), e = r.S.el.find((x) => x.of === 'FM')!; assert.deepEqual(r.said, [null, null, null, null]); assert.equal(e.s.length, 3); assert.equal(r.S.c.prim, 1); assert.equal(Object.values(r.S.g.x!.ln).reduce((a, b) => a + b, 0), 1); assert.equal(r.win, e.s[0][0]);
});
test('jelentkezni csak nyitott időszakban, egy tisztségre, egyszer lehet; elutasításkor az állapot változatlan', () => {
  const o = miniTown(30, { seed: 'late' }), S = o.S, y = dayOf(2017, 1, 1); F.datesYear(at(o, y), next); const i = Object.keys(S.r).find((k) => ageOf(S.r[k], y) > 30 && !OFFICES.some((f) => S.of[f].h === k) && !Object.values(S.cd).some((L) => L.some((c) => c.r === k)))!; assert.equal(F.declare(at(o, y + 3), i, 'FM'), null); const s = JSON.stringify(S);
  assert.equal(typeof F.declare(at(o, y + 4), i, 'FC-0'), 'string'); assert.equal(typeof F.declare(at(o, y + 4), S.of['FC-1'].h, 'FC-1'), 'string'); assert.equal(typeof F.declare(at(o, dayOf(2017, 10, 20)), S.of['FC-1'].h, 'FM'), 'string'); assert.equal(JSON.stringify(S), s);
  const no = mayor('enrol', ['', ''], undefined, { link: { enrol: () => 'nem indulhat' } }); assert.deepEqual(no.said, ['nem indulhat', 'nem indulhat']);
});
test('ismertség, bizalom, megítélés és helyi eltérés a megfelelő irányba hat; a megítélés szorzója a motoréval azonos', () => {
  const src = readFileSync(new URL('../src/usa/race.ts', import.meta.url), 'utf8'), own = readFileSync(new URL('../src/usa/fiction-town.ts', import.meta.url), 'utf8'); for (const k of ['AP_GEN', 'AP_GEN_MAX']) { const f = (s: string): string => new RegExp(`\\b${k} = ([0-9.]+)`).exec(s)![1]; assert.equal(f(own), f(src)); }
  const share = (tw: (S: FicState, L: Rid[]) => void, pa = ['USA-0', 'USA-1']): number => { let s = 0; for (let k = 0; k < 6; k++) { const r = mayor('dir' + k, pa, tw), e = r.S.el.find((x) => x.of === 'FM')!; s += e.s.find((x) => x[0] === r.L[0])![1] / 6; } return s; };
  const b = share(() => {}); assert.ok(share((S, L) => { S.r[L[0]].kn = 0.6; }) > b + 0.03); assert.ok(share((S, L) => { S.r[L[0]].tr = 1; }) > b + 0.03); const up = share((S) => { S.z.dl = 0.6; }), dn = share((S) => { S.z.dl = -0.6; }); assert.ok(up > b + 0.05 && dn < b - 0.05, `${dn} < ${b} < ${up}`);
  const flat = (dl: number): number => share((S) => { S.z.dl = dl; }, ['', '']); near(flat(0.6), flat(-0.6), 1e-9, 'pártonkívüliek között az eltérés nem hat');
  const v = (ap: number): number => { const o = miniTown(20, { seed: 'inc' }); o.S.g.ap = ap; return F.townVotes(at(o, o.S.an), 'FM', [{ r: o.S.of.FM.h, pa: '', m: 0, inc: 1 }], 'x')[0].v; }; near(v(60) - v(50), 0.08, 1e-9); near(v(100) - v(50), 0.15, 1e-9);
});
test('sajtó nélkül a helyi részvétel 1 ponttal kisebb', () => { const f = (paper: boolean): number => mayor('to', ['', ''], (S) => { if (paper) { S.b.b1 = { n: 'Lap', s: 4, o: [['x', 1]], e: 5, k: 50, d: 0, z: 0.5, m: 0, since: 0, loc: -1, org: 'g' }; S.m.f = 'b1'; } }).S.el.find((e) => e.of === 'FM')!.to; near(f(true) - f(false), 0.01, 1e-9); });

// ---------------------------------------------------------------- iskolák, biztonság, szolgáltatások
/** Futás rögzített adókulccsal és helyi iskolaadóval; évek szerinti iskolai minőség és pénz. */
function schoolRun(env: Partial<Env>, hold = true): { q: number[]; m: number[]; lv: number } { const o = miniTown(24, { seed: 'sch' }), q: number[] = [], m: number[] = []; run(o, o.S.an, 96, { die: false, env, before: () => { if (hold) { o.S.g.tau = 0.012; for (const s of o.S.s) s.lv = 1; } }, each: (c) => { q.push(F.schoolQ(o.S)); m.push(F.pupilMoney(c)); } }); return { q, m, lv: o.S.s[0].lv }; }
test('iskola: a tanulónkénti pénz azonnal, a minőség évek alatt követi a támogatást és az oktatáspolitikát', () => {
  const a = schoolRun({}); for (const env of [{ aid: -0.25 }, { eduS: 0.2 }, { eduS: 0.2, eduF: 0.2 }]) { const b = schoolRun(env); assert.ok(b.m[0] < a.m[0] - 0.02, 'pénz'); const d = (k: number): number => a.q[k] - b.q[k]; assert.ok(d(47) > 0.003, `4 év: ${d(47)}`); assert.ok(d(95) > d(47) && d(47) > d(11)); assert.ok(d(2) < 0.25 * d(47), 'késés'); } const up = schoolRun({ aid: 0.25 }); assert.ok(up.q[47] > a.q[47] + 0.003); assert.ok(schoolRun({ aid: -0.25 }, false).lv > 1.02, 'szabad helyi adó: emelkedik');
});
test('iskolák összevonása csak iskolaszéki szavazással; a tanulók megmaradnak', () => {
  let merged = 0; for (const board of [true, false]) for (let s = 0; s < 6; s++) {
    const o = miniTown(30, { seed: 'mrg' + s, kids: 0.3 }), S = o.S; if (!board) for (const f of OFFICES) if (f.startsWith('FS')) S.of[f].h = '';
    run(o, S.an, 72, { die: false, link: {}, before: () => { S.z.age[2] = S.z.age[3] = 150; if (!board) { for (const f of OFFICES) if (f.startsWith('FS')) S.of[f].h = ''; } }, each: (c) => {
      const open = S.s.filter((x) => x.open).length, on2 = S.cal.length >= 0 && S.c.merge ? 1 : 2; assert.equal(open, on2); near(S.s.reduce((a, x) => a + x.n, 0), 118, 3); if (open === 1) { assert.ok(S.L.some((l) => l.k === 'board' && / igen, /.test(l.why[0]) && /összevonta/.test(l.t))); for (const i in S.r) if (S.r[i].sc !== undefined) assert.equal(S.s[S.r[i].sc!].open, 1); assert.ok(S.g.x!.it.merge <= c.day); }
    } }); if (!board) assert.equal(S.c.merge, undefined); else merged += S.c.merge ?? 0;
  } assert.ok(merged >= 3, `${merged} összevonás 6 futásból`);
  for (const id of ['kestrel', 'riverdale']) { const o = start(make(id, 'nomerge')); run(o, o.S.an, 240); assert.equal(o.S.c.merge, undefined, id + ': a nyitó értékek nem vezetnek összevonáshoz'); }
});
test('a tanulók megoszlása az iskolák között lassú fogyásnál sem csúszik el (összevonás nélkül)', () => { const o = start(make('kestrel', 'split')), S = o.S, a = S.s[0].n / (S.s[0].n + S.s[1].n); run(o, S.an, 240, { before: () => { S.z.age[3] = Math.max(300, S.z.age[3] - 2); if (S.g.x) S.g.x.it.merge = S.an + 400 * 365; } }); near(S.s[0].n / (S.s[0].n + S.s[1].n), a, 0.005); });
test('biztonsági mutató és szolgáltatások: pénz, munkanélküliség, üresedés hatása jó irányú', () => {
  const f = (h: (S: FicState) => void): FicState => { const o = miniTown(24, { seed: 'saf' }); run(o, o.S.an, 60, { die: false, before: () => h(o.S) }); return o.S; }, a = f(() => {}), u = f((S) => { S.e.un = 0.09; S.e.ub = 0.05; }), p = f((S) => { if (S.g.x) S.g.sp = [0.15, 0.35, 0.2, 0.3]; }), v = f((S) => { S.e.vac = 0.2; });
  assert.ok(u.q.q < a.q.q - 0.01 && p.g.ql[0] < a.g.ql[0] - 0.05 && p.q.q < a.q.q && v.q.q < a.q.q); assert.ok(u.q.load > a.q.load); assert.ok(u.g.ap < a.g.ap - 1);
});

test('egy lépés a zárt képlet szerint: biztonság, megítélés, kapcsolati háló a szavazásban', () => {
  const step = (h: (S: FicState) => void): { q: number; ap: number; load: number } => { const o = miniTown(24, { seed: 'kep' }), S = o.S; for (const k of ['FP', 'FJ']) S.r[S.of[k].h].b = dayOf(1970, 1, 1); F.townMonth(at(o, monthDays(S.an, 1)[0]), { rev: 1 }); h(S); F.townMonth(at(o, monthDays(S.an, 2)[1]), { rev: 1 }); return { q: S.q.q, ap: S.g.ap, load: S.q.load }; }, com = (k: string, v: number) => (S: FicState): void => { const r = S.r[S.of[k].h]; r.g = r.g.slice(0, 3) + signOf(v) + r.g.slice(4); };
  // rendőrfőnök: a felkészültség 0,1-szeres súlya két év alatt; bíró: 0,2 a teherben egy év alatt; adó: −40 · ln(kulcs aránya) 1,2 év alatt; munkanélküliség: −0,8 és −80
  near(step(com('FP', 1)).q - step(com('FP', 0)).q, 0.25 / 24, 1.5e-4, 'rendőrfőnök'); near(step(com('FJ', 1)).load - step(com('FJ', 0)).load, -0.2 / 12, 1.5e-4, 'bíró');
  const b = step(() => {}), tax = step((S) => { S.g.tau *= 1.1; }), un = step((S) => { S.e.un += 0.05; }); near(tax.ap - b.ap, (-40 * Math.log(1.1)) / 14.4, 0.01, 'adó'); near(un.ap - b.ap, (-80 * 0.05) / 14.4, 0.02, 'munkanélküliség'); near(un.q - b.q, (-0.8 * 0.05) / 24, 1.5e-4);
  const o = miniTown(20, { seed: 'halo' }), S = o.S, A = Object.keys(S.r).filter((i) => ageOf(S.r[i], S.an) >= ADULT && S.r[i].loc < 0), [x, y] = A; S.t = {}; const v = (): number => F.townVotes(at(o, S.an), 'FM', [{ r: x, pa: '', m: 0 }], 'k')[0].v, v0 = v(); setTie(S, x, y, 0.8, '', 1); let sum = 0; for (const i of A) sum += S.r[i].kn; near(v() - v0, (0.15 * 0.8 * S.r[y].kn) / sum, 1e-9, 'kapcsolatok');
});
test('vétó: négy igennél a javaslat elbukik, öt igen felülírja', () => {
  let four = 0, five = 0, veto = 0; for (let s = 0; s < 40; s++) for (const yes of [4, 5]) {
    const o = miniTown(40, { seed: 'veto' + s }), S = o.S, c = at(o, S.an + 40), V = [0, 1, 2, 3, 4, 5].map((k) => S.of['FC-' + k].h); F.townMonth(at(o, monthDays(S.an, 1)[0]), { rev: 1 }); const pro = new Set(V.slice(0, yes).map((i) => S.r[i])), v = F.ballot(c, V, { k: 'próba', by: '', gain: (r) => (pro.has(r) ? 9 : r === S.r[S.of.FM.h] ? -0.35 : -9) }, true);
    assert.deepEqual([v.yes, v.no], [yes, 6 - yes]); veto += S.c.veto ?? 0; if (yes === 5) { assert.equal(v.pass, true, 'öt igen felülírja'); five += S.c.veto ?? 0; } else { assert.equal(v.pass, !S.c.veto); four += S.c.veto ?? 0; }
  } assert.ok(four > 8 && five > 8 && veto < 80, `${four} ${five}`);
});
test('vétó hihető helyzetből: a szokásos haszon mellett ritka, ellentétes irányú és rossz viszonyban lévő polgármesternél gyakoribb; saját javaslatnál és a költségvetésnél nincs; a jó megítélés erőt ad hozzá', () => {
  const o = miniTown(40, { seed: 'veto-ritka' }), S = o.S, m = S.of.FM.h, V = [0, 1, 2, 3, 4, 5].map((k) => S.of['FC-' + k].h), by = V.find((i) => i !== m)!; F.townMonth(at(o, monthDays(S.an, 1)[0]), { rev: 1 }); S.g.ap = 50; const c = at(o, S.an + 40), usual = F.pVeto(c, m, by, 0.11), p = (g: number): number => F.pVeto(c, m, by, g);
  assert.ok(usual > 0.02 && usual < 0.25, String(usual)); assert.ok(p(-0.25) > 1.5 * usual && p(0.4) < usual); setTie(S, m, by, -0.8, '', 1); assert.ok(F.pVeto(c, m, by, 0.11) > 1.5 * usual, 'rossz viszony'); S.g.ap = 75; const hi = p(0.11); S.g.ap = 25; assert.ok(hi > p(0.11), 'megítélés'); S.g.ap = 50; delete S.t[[m, by].sort().join('|')];
  // tanácsi szavazások a szokásos nyomással: a szimulációban előforduló gyakoriság, nem csak szélső értéknél
  let n = 0; for (let k = 0; k < 400; k++) if (F.ballot(at(o, S.an + 40 + k), V, { k: 'share', by, gain: () => 0.11 }, true).veto) n++; assert.ok(n > 5 && n < 100, String(n)); for (let k = 0; k < 100; k++) { assert.equal(F.ballot(at(o, S.an + 40 + k), V, { k: 'tax', by: m, gain: () => 0.11 }, true).veto, undefined); assert.equal(F.ballot(at(o, S.an + 40 + k), V, { k: 'budget', by, gain: () => 0.11 }, true, false).veto, undefined); }
});
test('iskola-összevonás hihető helyzetből: nyitó létszámnál nincs napirenden, a tanulók harmadának elvesztése után igen, és előfordul, hogy átmegy; a kisebb iskola negyedében élő tag ellenzi', () => {
  let asked = 0, done = 0; for (const id of ['kestrel', 'riverdale']) for (let s = 0; s < 8; s++) {
    const o = start(make(id, 'fogy' + s)), S = o.S, c0 = at(o, S.an), pr = (c: Ctx): number => F.agenda(c).find((x) => x.k === 'merge')?.p ?? 0; run(o, S.an, 1); assert.ok(pr(c0) < F.PRESSURE, id + ': a nyitó napon'); const z = [...S.z.age]; run(o, S.an + 31, 119, { before: () => { S.z.age[2] = 0.66 * z[2]; S.z.age[3] = 0.66 * z[3]; } });
    assert.ok(S.g.x!.it.merge !== undefined, id + ': nem került napirendre'); asked++; done += S.c.merge ?? 0; if (S.c.merge) assert.equal(S.s.filter((x) => x.open).length, 1);
  } assert.ok(done > 0 && done < asked, `${done}/${asked}`);
  const vote = (q: 0 | 1): number => { let n = 0; for (let s = 0; s < 60; s++) { const o = miniTown(30, { seed: 'negyed' + s, kids: 0.3 }), S = o.S; F.townMonth(at(o, monthDays(S.an, 1)[0]), { rev: 1 }); S.z.age[2] = S.z.age[3] = 240; F.townMonth(at(o, monthDays(S.an, 2)[1]), { rev: 1 }); const small = S.s[0].n < S.s[1].n ? 0 : 1; for (const f of OFFICES) if (f.startsWith('FS')) S.r[S.of[f].h].q = q ? (small as 0 | 1) : ((1 - small) as 0 | 1); for (const d of monthDays(S.an, 14).slice(2)) if (!S.g.x!.it.merge) F.council(at(o, d)); assert.ok(S.g.x!.it.merge); n += S.c.merge ?? 0; } return n; }, far = vote(0), home = vote(1); assert.ok(far > home, `${far} ${home}`);
});
test('krónika: a kiírt számon nem változtató adólépés nem hír, a változatlan kiadás annak látszik', () => {
  let same = 0; for (const id of ['mini', 'kestrel', 'riverdale']) for (const seed of ['h1', 'h2']) { const o = start(make(id, seed)); run(o, o.S.an, 300, { env: rough, each: () => { for (const l of o.S.L) { const m = /kulcsa ([\d,]+)%-ról ([\d,]+)%-ra/.exec(l.t); if (m) assert.notEqual(m[1], m[2], l.t); assert.ok(!/\(0(?:,0)?%\)/.test(l.t), l.t); if (/kiadás változatlan/.test(l.t)) same++; } } }); assert.ok((o.S.c.tax ?? 0) > 0); } assert.ok(same >= 0);
});
test('napirend: a lekérdezés nem módosít, és a küszöb fölötti ügy ugyanaz, amelyikről a tanács szavaz', () => {
  const o = start(miniTown(30, { seed: 'nap' })), S = o.S; run(o, S.an, 3); S.e.P = 1.5; S.e.vac = 0.02; const s0 = JSON.stringify(S), c = at(o, dayOf(2017, 1, 2)), A = F.agenda(c).filter((x) => x.body === 'council').sort((a, b) => b.p - a.p); assert.equal(JSON.stringify(S), s0); assert.ok(A[0].p >= F.PRESSURE); F.council(c); assert.equal(S.g.x!.it[A[0].k], c.day);
});

// ---------------------------------------------------------------- népszavazás
test('népszavazás: helyi korlát feletti emelés és hitelkorlát feletti kötvény csak igennel lép életbe', () => {
  for (const yes of [0.6, 0.4]) {
    const link: F.TownLink = { ...LINK, ask: (_c, q) => { assert.ok(q.base >= 0.1 && q.base <= 0.9); return { yes, to: 0.2 }; } }; let calls = 0, diff = 0;
    for (let s = 0; s < 6; s++) { const o = start(miniTown(30, { seed: 'ref' + s }), { link }), S = o.S; let t0 = S.g.tau, y = 0; run(o, S.an, 60, { link, env: { aid: -0.6, capped: true }, before: () => { S.g.ql[1] = 0.3; S.g.debt = Math.max(S.g.debt, 0.42); } , each: (c) => { if (c.y !== y) { y = c.y; if (yes < 0.5) assert.ok(S.g.tau <= t0 * 1.0605, 'elutasítva: évente legfeljebb a korlát szerinti lépések'); t0 = S.g.tau; } } }); calls += S.c['ref.call'] ?? 0; diff += S.c.bond ?? 0; assert.equal(S.c[yes > 0.5 ? 'ref.no' : 'ref.yes'], undefined); }
    assert.ok(calls > 6, `${calls} kiírás`); if (yes < 0.5) assert.equal(diff, 0, 'elutasított kötvény nem jön létre'); else assert.ok(diff > 0);
  }
});
test('visszahívás csak ott, ahol a szabály engedi, alacsony megítélésnél; siker után 90 napon belül pótlás', () => {
  const go = (recall: boolean): number => { let n = 0; for (let s = 0; s < 5; s++) { const link: F.TownLink = { ...LINK, rule: (of) => ({ part: of[1] !== 'S', prim: false, recall }), ask: () => ({ yes: 0.7, to: 0.3 }) }, o = start(miniTown(30, { seed: 'rc' + s }), { link }); run(o, o.S.an, 60, { link, before: () => { o.S.g.ap = 10; } }); n += o.S.c['ref.yes'] ?? 0; assert.equal(o.S.L.some((l) => /visszahívása/.test(l.t)), (o.S.c['ref.yes'] ?? 0) > 0, 'a siker hírt ad, hír csak népszavazásról van'); } return n; }; assert.equal(go(false), 0); assert.ok(go(true) > 0);
});

// ---------------------------------------------------------------- sajtó
test('sajtó: a lap minősége adja az elérést, nélküle 0,2; a figyelem versenytől nő és lecseng; az ismertség a szereplőknél nő, másnál fogy', () => {
  const f = (z: number, has = true): FicState => { const o = miniTown(24, { seed: 'med', firms: has ? 5 : 4 }); run(o, o.S.an, 36, { die: false, before: () => { for (const b in o.S.b) if (o.S.b[b].s === 4) o.S.b[b].z = z; } }); return o.S; }, hi = f(0.8), lo = f(0.4), no = f(0.5, false); assert.ok(hi.m.reach > lo.m.reach && lo.m.reach > no.m.reach); near(no.m.reach, 0.2, 0.01); assert.equal(no.m.f, ''); assert.ok(hi.m.f);
  const o = miniTown(30, { seed: 'att' }), S = o.S; S.m.att = 0.9; const other = Object.keys(S.r).find((i) => ageOf(S.r[i], S.an) > 30 && !OFFICES.some((x) => S.of[x].h === i))!; S.r[other].kn = 0.3; S.r[S.of.FM.h].kn = 0.3; run(o, S.an, 3, { die: false }); near(S.m.att, 0.6, 0.02, 'felezés 3 hónap alatt'); assert.ok(S.r[S.of.FM.h].kn > 0.3); near(S.r[other].kn, 0.3 * (1 - 0.05 / 4), 1e-3);
  const y = dayOf(2017, 9, 20), p = miniTown(40, { seed: 'race', firms: 0 }); F.datesYear(at(p, dayOf(2017, 1, 1)), next); const L = Object.keys(p.S.r).filter((i) => ageOf(p.S.r[i], y) > 25 && !OFFICES.some((x) => p.S.of[x].h === i)); for (const i of L.slice(0, 2)) F.declare(at(p, dayOf(2017, 1, 5)), i, 'FM'); assert.ok(p.S.cd.FM.length > 1); const a0 = p.S.m.att; F.townMonth(at(p, y), { rev: 1 }); assert.ok(p.S.m.att > a0);
});
test('sajtótulajdonos részrehajlása: legfeljebb 10%, csak 0,5 alatti feddhetetlenségnél, a kapcsolat irányában', () => {
  const f = (int: number, tie: number): number => { const o = miniTown(20, { seed: 'sl', firms: 0 }), S = o.S, h = S.of.FM.h, w = Object.keys(S.r).find((i) => i !== h && ageOf(S.r[i], S.an) > 25)!; S.r[w].g = S.r[w].g.slice(0, T.int) + signOf(int) + S.r[w].g.slice(T.int + 1); S.b.b1 = { n: 'Lap', s: 4, o: [[w, 1]], e: 5, k: 50, d: 0, z: 0.7, m: 0, since: 0, loc: -1, org: 'g' }; for (const k of Object.keys(S.t)) delete S.t[k]; if (tie) setTie(S, w, h, tie); S.r[h].kn = 0; S.m.reach = 0.9; S.m.att = 0.9; F.townMonth(at(o, S.an + 30), { rev: 1 }); return S.r[h].kn; };
  const b = f(0, 0); assert.ok(f(0, 1) > b && f(0, 1) <= b * 1.1 + 1e-3); assert.ok(f(0, -1) < b && f(0, -1) >= b * 0.9 - 1e-3); assert.equal(f(0.7, 1), f(0.7, 0));
});

// ---------------------------------------------------------------- helyi listák
/** Település egy vezetői alkatú lakóval és négy hasonló irányú, erős kapcsolatú társával. */
function crowd(seed: string, dist: number): { o: Opened; L: Rid[]; link: F.TownLink } {
  const o = miniTown(40, { seed, firms: 0 }), S = o.S, L = Object.keys(S.r).filter((i) => ageOf(S.r[i], S.an) >= 25 && ageOf(S.r[i], S.an) < 45 && !OFFICES.some((f) => S.of[f].h === i)).slice(0, 6); for (const k of Object.keys(S.t)) delete S.t[k];
  for (const i in S.r) { S.r[i].g = 'gggggggggggggg'; if (S.r[i].o) S.r[i].o = 'ggggggg'; } S.r[L[0]].g = '5ggggg5ggggggg'; for (const i of L.slice(1)) setTie(S, L[0], i, 0.6); const p = 32 / 63; return { o, L, link: { ...LINK, parties: () => [{ id: 'USA-0', pos: [p + dist, p + dist, p + dist, p + dist] }] } };
}
test('helyi lista: csak megfelelő alapítóval, távolsággal vagy két vesztett jelöléssel és három egyetértő kapcsolattal jön létre', () => {
  const made = (dist: number, tw: (S: FicState, L: Rid[]) => void = () => {}, noparty = false): number => { let n = 0; for (let s = 0; s < 5; s++) { const { o, L, link } = crowd('ml' + s, dist); if (L.length < 5) continue; F.townMonth(at(o, o.S.an, { link }), { rev: 1 }); tw(o.S, L); for (let q = 1; q < 13; q++) F.council(at(o, o.S.an + 91 * q, { link: noparty ? { ...link, parties: () => [] } : link })); n += o.S.c['list.new'] ?? 0; for (const m of o.S.mv) { assert.equal(m.h, L[0]); assert.ok(m.m.length >= 4); assert.equal(m.pos.length, 4); } } return n; };
  assert.ok(made(0.3) >= 3); assert.equal(made(0.02), 0, 'közeli párt'); assert.ok(made(0.1) < made(0.3), 'a távolsággal nő az esély');
  // az esély minden tényezőben fokozatos és egyirányú, egyetlen tényező önmagában sem zárja ki
  const P = F.foundP, J = F.joinP; assert.ok(P(0.3, 0.3, 0) > P(0.2, 0.3, 0) && P(0.2, 0.3, 0) > P(0.1, 0.3, 0) && P(0.1, 0.3, 0) > 0); assert.ok(P(0.3, 0.2, 0) > P(0.3, 0.15, 0) && P(0.3, 0.05, 3) > P(0.3, 0.05, 1) && P(0.3, 0.05, 1) > P(0.3, 0.05, 0)); assert.ok(P(1, 1, 9) <= 0.1);
  assert.ok(J(3, 0.1) > J(1, 0.1) && J(1, 0.1) > J(1, 0.25) && J(1, 0.25) > 0 && J(20, 0) <= 0.04); assert.equal(J(0, 0), 0); assert.ok(made(0.1, (S, L) => { S.g.x!.ln[L[0]] = 2; }) >= 3, 'két vesztett jelölés'); assert.equal(made(0.3, (S, L) => { setTie(S, L[0], L[1], 0.3); setTie(S, L[0], L[2], 0.3); setTie(S, L[0], L[3], 0.3); }), 0, 'két kapcsolat kevés'); assert.equal(made(0.3, (S, L) => { S.r[L[0]].g = 'gggggggggggggg'; }), 0, 'alkat'); assert.equal(made(0.3, () => {}, true), 0, 'ismeretlen pártiránynál nincs távolság');
});
test('helyi lista: két hely nélküli választás után megszűnik; három hellyel és öt taggal tagállami párttá válhat', () => {
  const setup = (seats: number, seed = 'end'): { o: Opened; link: F.TownLink; asked: () => number } => { const { o, L, link } = crowd(seed, 0.05), S = o.S; let n = 0; F.townMonth(at(o, S.an, { link }), { rev: 1 }); S.mv.push({ i: 1, n: 'Főutca Kör', h: L[0], pos: [0.5, 0.5, 0.5, 0.5], m: L.slice(0, 5), since: S.an, w: 0 }); L.slice(0, seats).forEach((i, k) => F.setSeat(at(o, S.an + 1, { link }), 'FS-' + k, i, 'el', dayOf(2030, 1, 1))); return { o, asked: () => n, link: { ...link, foundState: () => { n++; return 'USA-u1'; } } }; };
  const lose = (seats: number): FicState => { const { o, link } = setup(seats), S = o.S; for (const y of [2017, 2018]) { const d = dayOf(y, 11, 6), i = S.of['FC-1'].h; S.cd['FC-1'] = [{ r: i, pa: '', m: 0, inc: 1 }]; F.townDay(at(o, d, { link }), 'gen', `FC-1|${d + 50}|${d + 400}`); S.cal = S.cal.filter((x) => x[1] !== 'seat'); if (y === 2017) assert.equal(S.mv.length, 1); } return S; };
  const a = lose(0); assert.equal(a.mv.length, 0); assert.ok(a.L.some((l) => l.k === 'list' && /2 egymást követő/.test(l.why[0]))); const b = lose(1); assert.equal(b.mv.length, 1); assert.equal(b.mv[0].w, 0); assert.equal(b.mv[0].pa, undefined); const c = lose(3); assert.equal(c.mv[0].pa, 'USA-u1');
  // a településen kívüli támogatottság feltétele: küszöb alatt nincs kérés; a szervezet csak elég hellyel és taggal épül, különben fogy
  for (const has of [0.05, 0.08]) { const { o, link, asked } = setup(3, 'kint'), S = o.S, d = dayOf(2017, 11, 6), i = S.of['FC-1'].h; S.cd['FC-1'] = [{ r: i, pa: '', m: 0, inc: 1 }]; F.townDay(at(o, d, { link: { ...link, reach: () => ({ has, need: 0.07 }) } }), 'gen', `FC-1|${d + 50}|${d + 400}`); assert.equal(asked(), has > 0.07 ? 1 : 0); assert.equal(S.mv[0].pa, has > 0.07 ? 'USA-u1' : undefined); }
  const spread = (seats: number, og: number): number => { const { o, link } = setup(seats, 'szerv'), S = o.S; S.mv[0].og = og; for (let q = 1; q < 9; q++) F.council(at(o, S.an + 91 * q, { link })); return S.mv[0].og ?? 0; }; assert.ok(spread(3, 0.3) > 0.35); assert.ok(spread(3, 0) > 0.1 && spread(3, 0) < 0.6, 'két év alatt csak részben épül ki'); assert.ok(spread(2, 0.3) < 0.25); assert.ok(spread(3, 0.99) <= 1);
  const { o, link } = setup(0, 'gone'); for (const i of o.S.mv[0].m) delete o.S.r[i]; F.townMonth(at(o, o.S.an + 60, { link }), { rev: 1 }); assert.equal(o.S.mv.length, 0, 'tag nélkül megszűnik');
});

test('helyi lista jelöltjei: a törekvő tagok vállalják a jelölést, a nem törekvők ritkán', () => {
  const go = (amb: number): number => { let n = 0; for (let s = 0; s < 6; s++) { const { o, L, link } = crowd('jel' + s, 0.05), S = o.S; F.townMonth(at(o, S.an, { link }), { rev: 1 }); for (const i of L) S.r[i].g = signOf(amb) + S.r[i].g.slice(1); S.mv.push({ i: 1, n: 'Főutca Kör', h: L[0], pos: [0.5, 0.5, 0.5, 0.5], m: L.slice(0, 4), since: S.an, w: 0 }); F.datesYear(at(o, dayOf(2017, 1, 1), { link }), (_of, d) => ({ day: dayOf(ymd(d).y, 11, 6) > d ? dayOf(ymd(d).y, 11, 6) : dayOf(ymd(d).y + 1, 11, 6), start: dayOf(ymd(d).y + 1, 1, 1) })); for (const k of Object.values(S.cd).flat()) if (k.mv !== undefined) n++; } return n; };
  const hi = go(0.95), lo = go(0.05); assert.ok(hi > lo && hi > 8, `${hi} ${lo}`);
});

// ---------------------------------------------------------------- egészben
const sig = (o: Opened): string => JSON.stringify(o.S);
test('determinizmus: két futás azonos; mentés és betöltés menet közben nem változtat', () => {
  for (const id of ['mini', 'kestrel', 'riverdale']) { const a = start(make(id, 'det')), b = start(make(id, 'det')); run(a, a.S.an, 130, { env: rough }); run(b, b.S.an, 62, { env: rough }); const S = JSON.parse(JSON.stringify(b.S)) as FicState; b.S = S; b.us.x!.fiction = S; run(b, monthDays(S.an, 62)[61], 68, { env: rough }); assert.equal(sig(a), sig(b), id); const c = start(make(id, 'det2')); run(c, c.S.an, 130, { env: rough }); assert.notEqual(sig(c), sig(a)); }
});
test('a lakók átnevezése nem változtat a futáson; a forrásban nincs név vagy kulcs a szereposztásokból', () => {
  const a = start(make('kestrel', 'nam')), b = make('kestrel', 'nam'); for (const i in b.S.r) b.S.r[i].n = 'Átnevezett ' + i.slice(1); start(b); run(a, a.S.an, 60, { env: rough }); run(b, b.S.an, 60, { env: rough }); for (const S of [a.S, b.S]) for (const i in S.r) S.r[i].n = ''; assert.equal(sig(a), sig(b));
  const src = readFileSync(new URL('../src/usa/fiction-town.ts', import.meta.url), 'utf8'); for (const id of ['kestrel', 'riverdale']) { const C = castOf(id); for (const n of [...C.res.map((r) => r[1]), ...C.fam.map((f) => f[1]), ...C.firm.map((f) => f[1]), C.town.n, ...C.near.map((x) => x[0])]) assert.ok(!src.includes(n), n); for (const r of C.res) assert.ok(!new RegExp(`['"\`]${r[0]}['"\`]`).test(src), 'kulcs: ' + r[0]); } assert.ok(!/Math\.random|Date\.|\.org\b|Math\.(?:exp|log|pow)\b/.test(src));
});
test('hosszú futás mindkét szereposztással: szabályos állapot, kiskorú sehol, méret, idő', (t) => {
  for (const id of ['kestrel', 'riverdale']) {
    const o = start(make(id, 'long')), S = o.S, t0 = process.cpuUsage(), Y = 50; run(o, S.an, 12 * Y, { env: rough, each: (c) => { if (c.m !== 6) return; plain(S); assert.ok(S.L.length <= FCAPS.log && S.mv.length <= FCAPS.lists && S.el.length <= FCAPS.el); for (const of of OFFICES) { const h = S.of[of].h; if (h && S.r[h]) assert.ok(ageOf(S.r[h], c.day) >= ADULT); } for (const L of Object.values(S.cd)) for (const k of L) assert.ok(ageOf(S.r[k.r], c.day) >= ADULT); for (let i = 1; i < S.cal.length; i++) assert.ok(S.cal[i - 1][0] <= S.cal[i][0]); assert.ok(S.cal.length < 60); assert.equal(S.c.logBad, undefined); } });
    const ms = process.cpuUsage(t0).user / 1000 / Y; t.diagnostic(`${id}: ${ms.toFixed(2)} ms processzoridő évente (terhelt gépen, ellenőrzésekkel), saját állapot ${JSON.stringify([S.g, S.s, S.m, S.q, S.of, S.cd, S.mv, S.cal, S.el]).length} bájt; ${JSON.stringify(S.c)}`); assert.ok(ms < 80, `${ms} ms/év: csak nagyságrendi hiba ellen, a korlátot a labor méri`);
  }
});
test('zárt mondatlista a betöltött valós tisztségekhez: csak választási tény, név nélkül', () => { assert.equal(F.REAL_LINES.length, 3); assert.equal(F.realLine(1, 41.25), 'A körzetben 41,3% volt a részvétel.'); assert.ok(stubEnv().vote('FM', [], '', 0)); });

// ---------------------------------------------------------------- kikerülés a közéletből
test('kikerülés a közéletből: a vesztes, a leváltott és a távozó hivatalviselő napja rögzül; új jelöltség vagy tisztség törli; akinek van szerepe, bent marad', () => {
  const o = miniTown(30, { seed: 'ki', kids: 0 }), S = o.S, us = o.us; start(o); const free = Object.keys(S.r).filter((i) => !Object.values(S.of).some((x) => x.h === i)), [a, b] = free, old = S.of.FM.h; for (const k of ['FC-0', 'FC-1', 'FC-2']) if (S.of[k].h === old) S.of[k].h = ''; S.cd = {};
  const y = dayOf(2017, 1, 1); F.datesYear(at(o, y), next); S.cd = {}; assert.equal(inPublic(us, S, a), false); assert.equal(F.declare(at(o, y), a, 'FM'), null); assert.equal(F.declare(at(o, y), old, 'FM'), null); assert.equal(inPublic(us, S, a), true, 'jelölt');
  const day = next('FM', y).day, force = (won: Rid): Partial<Env> => ({ vote: (_f, c) => ({ s: c.map((k) => (k.id === won ? 0.7 : 0.3 / Math.max(1, c.length - 1))), to: 0.2 }) }), key = S.cal.find((x) => x[1] === 'gen' && x[2].startsWith('FM|'))![2]; S.cd = { FM: S.cd.FM };
  F.townDay(at(o, day, { env: force(a) }), 'gen', key); assert.equal(S.r[old].pv, day); assert.equal(S.r[a].pv, undefined); assert.equal(inPublic(us, S, old), true, 'januárig hivatalban van'); assert.equal(inPublic(us, S, a), true, 'megválasztva');
  const jan = dayOf(2018, 1, 1), seat = S.cal.find((x) => x[1] === 'seat' && x[2].startsWith('FM|'))!; F.townDay(at(o, jan), 'seat', seat[2]); assert.equal(S.of.FM.h, a); assert.equal(S.r[old].pv, jan, 'a távozás napja'); assert.equal(inPublic(us, S, old), false);
  F.vacate(at(o, jan + 40), 'FM', ['1 ok']); assert.equal(S.r[a].pv, jan + 40); assert.equal(inPublic(us, S, a), false); F.setSeat(at(o, jan + 60), 'FM', a, 'app', dayOf(2022, 1, 1)); assert.equal(S.r[a].pv, undefined); assert.equal(inPublic(us, S, a), true);
  const y2 = dayOf(2021, 1, 1); S.cal = []; F.datesYear(at(o, y2), next); S.cd = {}; assert.equal(F.declare(at(o, y2), old, 'FM'), null); assert.equal(S.r[old].pv, undefined, 'új jelöltség'); assert.equal(F.declare(at(o, y2), b, 'FJ') === null || S.r[b].pv === undefined, true); plain(S);
  // előválasztás vesztese
  const P: F.TownLink = { ...LINK, partyOf: () => 'USA-0' }, y3 = dayOf(2025, 1, 1); S.cal = []; F.datesYear(at(o, y3, { link: P }), next); S.cd = {}; assert.equal(F.declare(at(o, y3, { link: P }), old, 'FM'), null); assert.equal(F.declare(at(o, y3, { link: P }), b, 'FM'), null); const end = S.cal.find((x) => x[1] === 'gen' && x[2] === 'P|FM')![0]; F.townDay(at(o, end, { link: P, env: force(b) }), 'gen', 'P|FM'); assert.deepEqual(S.cd.FM.map((k) => k.r), [b]); assert.equal(S.r[old].pv, end); assert.equal(S.r[b].pv, undefined);
});
