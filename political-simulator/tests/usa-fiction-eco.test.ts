/**
 * A kitalált település gazdasága: cégek, munkaerő, lakáspiac, népesség. Szerkesztett településeken és mindkét szereposztás nyitó cégein.
 * Az életpályát itt pótlás helyettesíti (`life`): halálozás a hivatalos ráta szerint, az elhunytak helyére új felnőttek, alapítás a D 6.1 képletével. A valódi életpályával a P7 mér.
 * `FIC_ECO_BULK=<magok száma>`: a hosszú futások táblázata nagyobb mintán (alapértelmezés: kevés mag).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ymd } from '../src/core/calendar.ts';
import { dexp } from '../src/core/dmath.ts';
import { clamp, r4, rngFor } from '../src/usa/util.ts';
import { setStrict } from '../src/usa/guard.ts';
import { realNameIn } from '../src/usa/realkeys.ts';
import { yearRate } from '../src/usa/people.ts';
import { FCAPS, T, ageOf, mayHold, signOf, trait, type EcoOut, type Env, type FicState, type Rid, type Sector } from '../src/usa/fiction-types.ts';
import { ENTRY_COST, OUT_BAND, openingFirm } from '../src/usa/fiction-data.ts';
import { MONEY, addFirm, cityPull, closeFirm, countyCost, ecoMonth, firmName, foundNew, gapsOf, jobsOf, nearTown, popMonth, popOf, priceOf, quartersOf, shareOf } from '../src/usa/fiction-eco.ts';
import { ctxOf, miniTown, monthDays, openState, stubEnv, stubUs, type Opened } from './usa-fiction-kit.ts';

setStrict(true);
const BULK = Number(process.env.FIC_ECO_BULK ?? 0), sum = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0), mean = (a: readonly number[]): number => sum(a) / a.length;
const q = (a: readonly number[], p: number): number => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
const range = (a: readonly number[], d = 2): string => [0.05, 0.5, 0.95].map((p) => q(a, p).toFixed(d)).join('/');

// ---------------------------------------------------------------- pótolt környezet és életpálya
/** Üzleti ciklus, mint az önálló modellben: nyolcévente egy másfél éves visszaesés; `shock`: kétéves visszaesés kezdő hónapja; `calm`: más visszaesés nincs. */
function cycle(us: Opened['us'], n: number, o: { calm?: boolean; shock?: number } = {}): Partial<Env>[] {
  const r = rngFor(us, 'fic:test', 'cycle'), L: Partial<Env>[] = []; let g = 0.022, u = 0.045, cyc = 0;
  for (let m = 0; m < n; m++) {
    const x = r.f(); if (o.shock !== undefined && m === o.shock) cyc = 24; if (cyc > 0) cyc--; else if (!o.calm && x < 1 / 96) cyc = 18;
    g += ((cyc ? -0.02 : 0.026) - g) / 4; u += ((cyc ? 0.075 : 0.043) - u) / 10; L.push({ g: { v: g, k: 'sim' }, u: { v: u, k: 'sim' } });
  }
  return L;
}
function person(o: Opened, key: string, day: number, age: number, w: number): Rid | null {
  const S = o.S; if (Object.keys(S.r).length >= FCAPS.res) return null; const i = 'n' + S.nr++, r = rngFor(o.us, 'fic:test', key); let g = ''; for (let k = 0; k < 14; k++) g += signOf(clamp(r.n(0.5, 0.18), 0.05, 0.95));
  S.r[i] = { n: 'Lakó Teszt' + i.slice(1), sx: r.bool() ? 1 : 0, b: day - Math.round(age * 365.25) - r.int(1, 300), g, o: '', fam: 'h' + S.nh++, loc: -1, q: 0, st: 'a', edu: 2, j: 'x3', w: r4(w), kn: 0.05, tr: 0.5, car: [], org: 'g' }; return i;
}
interface Life { out: number; inn: number }
/** Halálozás és pótlás évente; a lakó vagyona az elhunyttal távozik (`out`), a pótlásé érkezik (`inn`). Alapítás havonta a D 6.1 képlete szerint. */
function life(o: Opened, day: number, un: number, x: Life): { r: Rid; s: Sector; k: number }[] {
  const S = o.S, t = ymd(day), R = rngFor(o.us, 'fic:test', 'life', day), gap = gapsOf(S), F: { r: Rid; s: Sector; k: number }[] = [];
  for (const i of Object.keys(S.r).sort()) {
    const r = S.r[i], age = ageOf(r, day); if (age >= 18 && r.st === 's') { r.st = 'a'; delete r.sc; } if (r.st === 'a' && age >= 67 && !(r.j && S.b[r.j])) { r.st = 'r'; delete r.j; }
    if (r.st === 'a' && !r.j && R.f() < 0.25) r.j = 'x3';
    if (R.f() < 1 - dexp(-yearRate(r.sx, age, t.y) / 12)) { x.out += r.w; delete S.r[i]; for (const k of Object.keys(S.t)) if (k.split('|').includes(i)) delete S.t[k]; for (const k in S.r) if (S.r[k].pr === i) { delete S.r[k].pr; delete S.r[k].pk; } const w = 20 + 200 * R.f(); if (person(o, 'uj' + day + i, day, 19 + 20 * R.f(), w)) x.inn += r4(w); continue; }
    if (age < 18 || r.loc >= 0 || r.st === 'r') continue; const v = (k: number): number => trait(o.us, r, k) - 0.5, s = R.int(0, 5) as Sector, busy = Object.values(S.b).some((f) => f.o.some((z) => z[0] === i));
    const h = 0.01 * dexp(2.4 * (v(T.biz) + v(T.risk) + 0.5 * v(T.amb)) + 0.25 * Math.log(1 + r.w / 60) + 1.5 * gap[s] - 3 * (un - 0.045)) * (busy ? 0.25 : 1); if (r.w >= 0.5 * ENTRY_COST[s] && R.f() < 1 - dexp(-h / 12)) F.push({ r: i, s, k: Math.min(r.w * 0.8, 1.6 * ENTRY_COST[s]) });
  }
  return F.filter((f) => f.k >= 0.5 * ENTRY_COST[f.s]);
}
interface Run { o: Opened; n: number[]; closed: number; firmYears: number; opened: number; cap: number; P: number[]; un: number[]; vac: number[]; pop: number[]; emp: number[]; mix: number[]; lost: number[]; ms: number; x: Life }
interface RunOpts { env?: (m: number) => Partial<Env>; people?: boolean; permits?: number; tau?: (m: number) => number; calm?: boolean; shock?: number; each?: (o: Opened, m: number, r: EcoOut) => void; from?: number }
function run(o: Opened, years: number, a: RunOpts = {}): Run {
  const S = o.S, days = monthDays(S.an, years * 12), C = cycle(o.us, days.length, a), z: Run = { o, n: [], closed: 0, firmYears: 0, opened: 0, cap: 0, P: [], un: [], vac: [], pop: [], emp: [], mix: [], lost: [], ms: 0, x: { out: 0, inn: 0 } };
  for (let m = a.from ?? 0; m < days.length; m++) {
    const day = days[m], c = ctxOf(o.us, S, day, { ...C[m], ...a.env?.(m) }), F = a.people === false ? [] : life(o, day, S.e.un, z.x), t0 = performance.now();
    const r = ecoMonth(c, { founders: F, shares: [], permits: a.permits ?? 1, tau: a.tau ? a.tau(m) : S.g.tau }); z.ms += performance.now() - t0;
    for (const f of r.newFounder) { const id = a.people === false ? null : person(o, f.key, day, 25 + 25 * rngFor(o.us, 'fic:test', f.key).f(), f.k); if (id) z.x.inn += f.k; foundNew(c, f, id); }
    const t1 = performance.now(); popMonth(c); z.ms += performance.now() - t1; const n = Object.keys(S.b).length;
    z.n.push(n); z.closed += r.closed.length; z.firmYears += n / 12; z.P.push(S.e.P); z.un.push(S.e.un); z.vac.push(S.e.vac); z.pop.push(popOf(S)); z.emp.push(jobsOf(S)); if (n) z.mix.push(mean(Object.values(S.b).map((f) => bds(f.e)))); z.lost.push(r.lost); a.each?.(o, m, r);
  }
  z.opened = S.c['eco.open'] ?? 0; z.cap = S.c['eco.cap'] ?? 0; return z;
}
const towns: Record<string, (seed: string) => Opened> = { kestrel: (seed) => openState('kestrel', { seed, fill: true }), riverdale: (seed) => openState('riverdale', { seed, fill: true }), mini: (seed) => miniTown(40, { seed, firms: 10 }) };

/** A hosszú futások táblázatának egy sora. */
/** A dokumentált megszűnési arány ugyanerre a létszám-összetételre: BDS 2023 (`bds2023_ifz.csv`), 1999–2023 átlaga az induló létszám szerint. */
const bds = (e: number): number => (e < 5 ? 11.1 : e < 10 ? 5.2 : e < 20 ? 4.5 : e < 100 ? 3.6 : 2.3);
const row = (id: string, Y: number, R: Run[]): string => `${id} ${Y} év, ${R.length} mag | cégek ${range(R.map((r) => mean(r.n)), 1)} | BDS ugyanerre a létszám-összetételre ${mean(R.map((r) => mean(r.mix))).toFixed(1)} | megszűnés %/év ${range(R.map((r) => (100 * r.closed) / r.firmYears), 1)} | belépés/év ${range(R.map((r) => r.opened / Y))} | elutasítva/év ${range(R.map((r) => r.cap / Y))} | ár/jöv. vég ${range(R.map((r) => r.P[r.P.length - 1]))} min ${range(R.map((r) => Math.min(...r.P)))} max ${range(R.map((r) => Math.max(...r.P)))} | üres ${range(R.map((r) => 100 * r.vac[r.vac.length - 1]), 1)} | népesség ${range(R.map((r) => r.pop[r.pop.length - 1]), 0)} | létszám ${range(R.map((r) => r.emp[r.emp.length - 1]), 0)} | eladás/év ${range(R.map((r) => (r.o.S.c['eco.sale'] ?? 0) / Y))} | ms/év ${mean(R.map((r) => r.ms / Y)).toFixed(2)}`;

if (BULK) test('táblázat', () => {
  for (const id of (process.env.FIC_ECO_TOWN ?? 'riverdale,kestrel,mini').split(',')) for (const Y of (process.env.FIC_ECO_YEARS ?? '25,50,100').split(',').map(Number)) { const R: Run[] = []; for (let s = 0; s < BULK; s++) R.push(run(towns[id]('b' + s), Y)); console.log(row(id, Y, R)); }
});

// ---------------------------------------------------------------- szerkezeti szabályok
/** Minden hónapban igaz szabályok: hányadok összege 1, tulajdonos csak élő nagykorú lakó vagy külső fél, korlátok, sima JSON, négy tizedes. */
function sound(o: Opened, day: number): void {
  const S = o.S, B = Object.keys(S.b); assert.ok(B.length <= FCAPS.firms);
  for (const b of B) {
    const f = S.b[b]; assert.ok(Math.abs(sum(f.o.map((x) => x[1])) - 1) < 1e-9, b + ': a hányadok összege'); assert.equal(new Set(f.o.map((x) => x[0])).size, f.o.length);
    for (const [i, w] of f.o) { assert.ok(w > 0); if (i !== 'x') assert.equal(mayHold(S, i, 'firm', day), null, 'tulajdonos'); } assert.ok(f.k > 0 && f.d >= 0 && f.e >= 1 && f.z >= 0 && f.z <= 1);
  }
  for (const i in S.r) { const r = S.r[i]; assert.ok(r.w >= 0, 'negatív vagyon'); assert.ok(r.car.length <= 6); if (r.j?.[0] === 'b') assert.ok(S.b[r.j], 'megszűnt munkahely'); }
  const num = (x: unknown): void => { if (typeof x === 'number') { assert.ok(Number.isFinite(x) && !Object.is(x, -0) && Math.abs(x * 1e4 - Math.round(x * 1e4)) < 1e-3, String(x)); } else if (x && typeof x === 'object') for (const v of Object.values(x)) num(v); else assert.ok(x !== undefined && x !== null); };
  num(S.b); num(S.e); num(S.z); num(S.c);
}
const wealth = (S: FicState): number => sum(Object.values(S.r).map((r) => r.w)) + sum(Object.values(S.b).map((f) => f.k - f.d));
const ledger = (S: FicState): number => { const c = (k: string): number => S.c[k] ?? 0; return c(MONEY.profit) + c(MONEY.xin) - c(MONEY.wear) - c(MONEY.xdiv) - c(MONEY.use) - c(MONEY.xout) - c(MONEY.liq); };

test('hosszú futás minden településen: hányadok, tulajdonosok, korlátok; a pénz csak megnevezett forrásból és nyelőn mozog', () => {
  for (const id in towns) for (const s of ['a', 'b']) {
    const o = towns[id](s), w0 = wealth(o.S); let paid = 0; const r = run(o, 30, { each: (x, m) => { if (m % 5 === 0) sound(x, monthDays(x.S.an, m + 1)[m]); paid = m; } }); assert.equal(paid, 359);
    const gap = wealth(o.S) - w0 - ledger(o.S) - r.x.inn + r.x.out; assert.ok(Math.abs(gap) < 1, `${id}: eltérés ${gap} ezer dollár ${wealth(o.S).toFixed(0)} mellett`); assert.ok(r.closed > 0 && r.opened > 0);
  }
});

test('egy cég egy hónapja a terv képletei szerint', () => {
  const o = miniTown(20, { seed: 'k', firms: 1 }), S = o.S, f = S.b.b1, day = monthDays(S.an, 1)[0]; S.r[f.o[0][0]].w = 0; f.k = 400; f.d = 200; f.z = 0.6; f.e = 20;
  const a = dexp(1.2 * 0.1) * Math.sqrt(400 / 300), R = (9000 * (1 + 3.7 * (0.03 - 0.022)) * (0.9 + 0.1)) * a / (2.2 + a);
  ecoMonth(ctxOf(o.us, S, day, { g: { v: 0.03, k: 'sim' } }), { founders: [], shares: [], permits: 1, tau: S.g.tau }); const g = S.b.b1; assert.ok(g, 'ezzel a maggal a cég marad');
  const inc = S.e.inc, R1 = R * (0.9 + 0.1 * inc), p = R1 * (0.26 + 0.16 * (g.z - 0.5)) - 0.4125 * 300 - 0.07 * 200;
  assert.ok(Math.abs(g.m - p / R1) < 2e-4); assert.ok(Math.abs(g.k - (400 + p / 24) * 0.9945) < 0.05); assert.ok(Math.abs(g.d - (200 - p / 48)) < 0.05); assert.ok(Math.abs(S.r[f.o[0][0]].w - 0.12 * p / 48) < 0.05, 'a nyereség fele a cégé, a másik felének fele törleszt, a többi a tulajdonosé, adó és fogyasztás után');
});

// ---------------------------------------------------------------- mércék
test('megszűnés, belépés, korlát, lakásár 25, 50 és 100 modulévre', (t) => {
  // Mérce: BDS 2023, 1999–2023: összes cég 8,2%/év; induló létszám szerint 1–4 fő 11,1%, 5–9 fő 5,2%, 10–19 fő 4,5%, 20–99 fő 3,6%; a D 6.4 sávja 5–12%.
  for (const id in towns) for (const [Y, n] of [[25, 10], [50, 4], [100, 2]] as const) {
    const R = Array.from({ length: n }, (_, s) => run(towns[id]('r' + s), Y)); t.diagnostic(row(id, Y, R));
    const rate = sum(R.map((r) => r.closed)) / sum(R.map((r) => r.firmYears)); assert.ok(rate > 0.045 && rate < 0.12, `${id} ${Y}: megszűnés ${rate}`);
    assert.ok(mean(R.map((r) => r.cap / Y)) <= 0.5, `${id} ${Y}: elutasított belépés`); const P = R.map((r) => r.P[r.P.length - 1]); assert.ok(q(P, 0.5) > 0.9 && q(P, 0.5) < 1.3);
    for (const r of R) { assert.ok(Math.min(...r.P) < 0.995 && Math.max(...r.P) > 1.005, 'mindkét irányú mozgás'); assert.ok(r.vac.every((v) => v > 0.02 && v < 0.12)); assert.ok(Math.min(...r.n.slice(120)) >= 6); }
    // nem egyirányú: van olyan ötéves szakasz, amelyben nőtt, és olyan is, amelyben csökkent az ár
    for (const r of R) { let up = 0, dn = 0; for (let m = 60; m < r.P.length; m += 60) { if (r.P[m] > r.P[m - 60]) up++; else dn++; } assert.ok(Y < 50 || (up > 0 && dn > 0)); }
  }
});

test('kétéves visszaesés ugyanazzal a maggal: több megszűnés, kevesebb állás, alacsonyabb ár, adóalap és bevétel; később felzárkózás', (t) => {
  // megszűnések: sok rövid futás, a visszaesés kezdetétől három évig
  const win = (id: string, s: number, shock?: number): number => { const w: number[] = []; run(towns[id]('z' + s), 5, { calm: true, shock, each: (_o, _m, e) => w.push(e.closed.length) }); return sum(w.slice(24)); };
  const d: number[] = [], base: number[] = []; for (let s = 0; s < 120; s++) { const id = ['kestrel', 'riverdale', 'mini'][s % 3], a = win(id, s); base.push(a); d.push(win(id, s, 24) - a); }
  const se = Math.sqrt(mean(d.map((x) => (x - mean(d)) ** 2)) / d.length); t.diagnostic(`megszűnés a visszaesés kezdetétől 3 év alatt, 120 mag: ${mean(base).toFixed(2)} helyett ${(mean(base) + mean(d)).toFixed(2)} (különbség ${mean(d).toFixed(2)} ± ${se.toFixed(2)})`); assert.ok(mean(d) > 2 * se);
  const D = { emp: [] as number[], P: [] as number[], late: [] as number[], un: [] as number[], av: [] as number[], rev: [] as number[] }, N = 24;
  for (let s = 0; s < N; s++) {
    const go = (shock?: number) => { const av: number[] = [], rev: number[] = []; const z = run(towns.kestrel('s' + s), 13, { calm: true, shock, each: (o, _m, e) => { av.push(o.S.e.av); rev.push(e.rev); } }); return { ...z, av, rev }; };
    const a = go(), b = go(24); assert.deepEqual(a.P.slice(0, 24), b.P.slice(0, 24), 'az eltérés előtt azonos');
    D.P.push(b.P[50] / a.P[50]); D.late.push(b.P[155] / a.P[155]); D.emp.push(b.emp[48] / a.emp[48]); D.un.push(b.un[47] - a.un[47]); D.av.push(b.av[60] / a.av[60]); D.rev.push(b.rev[60] / a.rev[60]);
  }
  t.diagnostic(`visszaesés, ${N} mag: állás ${mean(D.emp).toFixed(3)}; ár/jövedelem ${mean(D.P).toFixed(3)}, 9 évvel később ${mean(D.late).toFixed(3)}; munkanélküliség ${(100 * mean(D.un)).toFixed(1)} pont; adóalap ${mean(D.av).toFixed(3)}; bevétel ${mean(D.rev).toFixed(3)}`);
  assert.ok(mean(D.emp) < 0.97); assert.ok(mean(D.P) < 0.985 && mean(D.P) > 0.9); assert.ok(mean(D.late) > mean(D.P) + 0.01); assert.ok(mean(D.un) > 0.015); assert.ok(mean(D.av) < 0.99); assert.ok(mean(D.rev) < 0.99);
});

test('egy lépés a zárt képlet szerint: lakásár, népesség, politikai eltérés, pártpár cseréje, munkanélküliség mindkét irányban', () => {
  const go = (h: (o: Opened) => void, f: (o: Opened) => number, both = true): number => { const o = towns.mini('kep'), S = o.S, d = monthDays(S.an, 2), eco = (k: number): void => { ecoMonth(ctxOf(o.us, S, d[k]), { founders: [], shares: [], permits: 1, tau: S.g.tau }); if (both) popMonth(ctxOf(o.us, S, d[k])); }; eco(0); h(o); eco(1); return f(o); }, eq = (a: number, b: number, e: number, m: string): void => assert.ok(Math.abs(a - b) <= e, `${m}: ${a}, képlet ${b}`), none = (): void => {};
  const dp = (o: Opened): number => o.S.e.dp, d0 = go(none, dp); eq(go((o) => { o.S.q.q += 0.4; }, dp) - d0, (0.2 * 0.4) / 50, 1.1e-4, 'biztonság'); eq(go((o) => { o.S.g.ql[2] += 0.4; }, dp) - d0, (0.15 * 0.4) / 50, 1.1e-4, 'környezet'); eq(go((o) => { for (const s of o.S.s) s.q += 0.4; }, dp) - d0, (0.35 * 0.4) / 50, 1.1e-4, 'iskola'); eq(go((o) => { o.S.g.tau *= 1.2; }, dp) - d0, (-0.6 * Math.log(1.2)) / 50, 1.1e-4, 'adó');
  const pop = (P: number): number => { const o = towns.mini('np'), S = o.S, d = monthDays(S.an, 1)[0]; ecoMonth(ctxOf(o.us, S, d), { founders: [], shares: [], permits: 1, tau: S.g.tau }); S.e.P = P; popMonth(ctxOf(o.us, S, d)); return popOf(S); }; eq(pop(1.03) / pop(1) - 1, (0.01 * Math.tanh((-0.4 * 0.5 * Math.log(1.03)) / 0.01)) / 12, 2e-5, 'drágulás és népesség');
  const dl = (h: (S: FicState) => void): number => { const o = towns.mini('dl'), S = o.S; for (const d of monthDays(S.an, 24)) { popMonth(ctxOf(o.us, S, d)); S.e.inc = 1; S.e.P = 1; S.z.grad = S.c['eco.d0']; h(S); } return S.z.dl; }, b = dl(() => {}), k = 1 - (1 - 0.08 / 12) ** 23;
  eq(dl((S) => { S.z.grad = S.c['eco.d0'] + 0.25; }) - b, 0.8 * 0.25 * k, 4e-3, 'diplomások'); eq(dl((S) => { S.e.inc = 0.7; }) - b, -0.25 * Math.log(0.7) * k, 2e-3, 'jövedelem'); eq(dl((S) => { S.e.P = 2; }) - b, 0.3 * 0.15 * Math.log(2) * k, 2e-3, 'bérlők');
  // a megye pártpárjának cseréje: az eltérés és a célja is előjelet vált, a harmadik párt belépése az első helyre nem
  // két azonos település: az egyikben a megye pártpárja helyet cserél; a havi véletlen hatás mindkettőben ugyanaz, ezért a két eltérés egymás tükörképe
  const o = towns.mini('par'), S = o.S, D = monthDays(S.an, 40), [p, q] = S.z.top, step = (x: typeof o, i: number, top: [string, string]): void => { popMonth(ctxOf(x.us, x.S, D[i], { top })); x.S.z.grad = 0.7; }, l0 = S.z.dl; for (let i = 0; i < 20; i++) step(o, i, [p, q]); const z = JSON.parse(JSON.stringify(o)) as typeof o;
  const lo = towns.mini('par'); for (let i = 0; i < 20; i++) popMonth(ctxOf(lo.us, lo.S, D[i], { top: [p, q] })); assert.ok(S.z.dl - lo.S.z.dl > 0.02, 'a diplomások többlete az első párt felé visz: ' + l0);
  step(o, 20, [q, p]); step(z, 20, [p, q]); eq(S.z.dl, -z.S.z.dl, 4e-3, 'csere'); assert.deepEqual(S.z.top, [q, p]); for (let i = 21; i < 40; i++) { step(o, i, [q, p]); step(z, i, [p, q]); } eq(S.z.dl, -z.S.z.dl, 8e-3, 'a cél is fordult'); const y = JSON.parse(JSON.stringify(o)) as typeof o; popMonth(ctxOf(o.us, S, D[39] + 31, { top: ['USA-9', p] })); popMonth(ctxOf(y.us, y.S, D[39] + 31, { top: [q, p] })); eq(S.z.dl, y.S.z.dl, 4e-3, 'új első párt, a második marad');
  const un = (net: number): number => go((z) => { z.S.c['eco.net'] = net; z.S.c['eco.j'] = r4(jobsOf(z.S)); }, (z) => z.S.e.un, false), u0 = un(0); eq(un(300) - u0, (0.5 * 300) / (0.5 * 12000) / 6, 2e-4, 'megszűnt állások'); eq(un(-150) - u0, (-0.5 * 150) / (0.5 * 12000) / 6, 2e-4, 'új állások');
});

test('megszűnés: az eladósodott, illetve a veszteséges cég kockázata a képlet szerint', () => {
  // két minta, egyenként 24 azonos külső tulajdonú cég: nagy adósság nyereséggel (üzletek), illetve veszteség adósság nélkül (média); kilépéskor eladás csak nyereséges, adósság nélküli cégnél jöhet szóba
  const go = (s: Sector, k: number, d: number): { n: number; want: number } => { let n = 0, want = 0; for (let i = 0; i < 60; i++) { const o = miniTown(12, { seed: 'kilep' + i, firms: 0, kids: 0 }), S = o.S; for (let b = 1; b <= 24; b++) S.b['b' + b] = { n: 'Bolt ' + b, s, o: [['x', 1]], e: 5, k, d, z: 0.5, m: 0, since: 0, loc: -1, org: 'g' };
    const day = monthDays(S.an, 1)[0], a = Math.sqrt(k / ENTRY_COST[s]), R = ([9000, 6000, 9000, 7000, 700, 1500][s] * a) / (2.2 + 24 * a), m = (R * 0.26 - 0.4125 * ENTRY_COST[s] - 0.07 * d) / R, sg = (x: number): number => 1 / (1 + dexp(-x)); want += 24 * (1 - dexp(-(0.055 + 0.36 * sg(5 * (d / k - 0.8)) + 0.24 * sg(-30 * (m + 0.12))) / 12)); n += ecoMonth(ctxOf(o.us, S, day), { founders: [], shares: [], permits: 1, tau: 0.012 }).closed.length; } return { n, want }; };
  const debt = go(2, 60, 120), loss = go(4, 50, 0); for (const x of [debt, loss]) assert.ok(Math.abs(x.n - x.want) < 3.5 * Math.sqrt(x.want), `megszűnt ${x.n}, képlet ${x.want}`); assert.ok(debt.want > 40 && loss.want > 25, `${debt.want} ${loss.want}`);
});

test('versenytárs ajánlata: csak a becsült ár 1,2-szeresétől kel el a cég', () => {
  let n = 0; for (let s = 0; s < 6; s++) { const o = miniTown(40, { seed: 'ajanlat' + s, firms: 20, kids: 0 }), S = o.S; for (const b in S.b) S.b[b].s = 2; run(o, 15, { people: false, calm: true, each: (x) => { for (const i in x.S.r) x.S.r[i].w = Math.max(x.S.r[i].w, 90000); for (const l of x.S.L) { const m = /becsült ár (\d+)%-a/.exec(l.why.join('|')); if (m) { n++; assert.ok(Number(m[1].replace(',', '.')) >= 120, l.why.join('|')); } } } }); assert.ok((S.c['eco.bid'] ?? 0) > 0); } assert.ok(n > 0);
});

test('a cég tőkéje a létszámához szükséges tőkénél megáll: a nyereség többi része kifizetés', () => {
  const o = miniTown(20, { seed: 'toke', firms: 1 }), S = o.S, f = S.b.b1; f.e = 20; f.k = 3000; f.d = 0; const [i] = f.o[0], w = S.r[i].w; ecoMonth(ctxOf(o.us, S, monthDays(S.an, 1)[0]), { founders: [], shares: [], permits: 1, tau: S.g.tau }); assert.ok(Math.abs(S.b.b1.k - 3000 * 0.9945) < 0.01, 'csak kopik'); assert.ok(S.r[i].w > w); assert.equal(S.b.b1.d, 0);
  const need = (e: number): number => openingFirm(0, e, OUT_BAND).k; assert.ok(need(20) < 3000 && need(20) > need(10));
});

test('a nyitó gazdaság a képlet egyensúlya közelében van: a létszám egy évig nem ugrik', (t) => {
  for (const id of ['kestrel', 'riverdale']) {
    const e0 = jobsOf(towns[id]('n').S), e1 = mean(Array.from({ length: 8 }, (_, s) => { const o = towns[id]('n' + s); run(o, 1, { calm: true, people: false }); return jobsOf(o.S); }));
    t.diagnostic(`${id}: nyitó létszám ${e0}, egy év múlva ${e1.toFixed(0)}`); assert.ok(e1 / e0 > 0.7 && e1 / e0 < 1.5);
  }
});

// ---------------------------------------------------------------- hatások iránya
test('csatornák (az ár hatása három év után, mielőtt az építkezés ellensúlyozza): adó, munkaügy, engedélyek, adókulcs, leállás, iskola, vándorlás a várt irányban hatnak', () => {
  const N = 6, avg = (a: RunOpts, f: (r: Run) => number, pre?: (o: Opened) => void): number => mean(Array.from({ length: N }, (_, s) => { const o = towns.mini('c' + s); pre?.(o); return f(run(o, 8, { calm: true, people: false, ...a })); }));
  const profit = (r: Run): number => r.o.S.c[MONEY.profit], end = (a: readonly number[]): number => a[a.length - 1], none = (): Partial<Env> => ({}), base = avg({}, profit);
  assert.ok(avg({ env: () => ({ taxF: 0.3 }) }, profit) > base, 'kisebb szövetségi adó'); assert.ok(avg({ env: () => ({ cor: 0.01 }) }, profit) < base, 'nagyobb tagállami teher'); assert.ok(avg({ env: () => ({ labF: 0.4 }) }, profit) > base, 'kisebb állandó költség'); assert.ok(avg({ env: () => ({ shut: true }) }, profit) < base, 'leállás');
  const P = (r: Run): number => r.P[35], P0 = avg({}, P); assert.ok(avg({ tau: (m) => (m < 1 ? 0.012 : 0.018) }, P) < P0 - 0.02, 'magasabb adókulcs'); assert.ok(avg({ env: () => ({ hou: { v: 0.1, k: 'sim' } }) }, P) > P0 + 0.02, 'országos drágulás');
  assert.ok(avg({}, P, (o) => { ecoMonth(ctxOf(o.us, o.S, o.S.an), { founders: [], shares: [], permits: 1, tau: 0.012 }); for (const x of o.S.s) x.q = 0.8; }) > P0 + 0.02, 'jobb iskola');
  assert.ok(avg({ permits: 1.5 }, (r) => r.o.S.e.H) > avg({ permits: 0.5 }, (r) => r.o.S.e.H), 'engedélyek'); const pop = (r: Run): number => end(r.pop); assert.ok(avg({ env: () => ({ mig: 5 }) }, pop) > avg({ env: none }, pop) * 1.01, 'vándorlás');
  assert.ok(avg({ env: () => ({ welF: 0.5 }) }, (r) => r.o.S.e.inc) < avg({}, (r) => r.o.S.e.inc), 'jóléti politika');
});

// ---------------------------------------------------------------- folyamatosság
test('ugyanaz a mag ugyanazt adja; félúton elmentve és betöltve is; a nevek nem számítanak', () => {
  const o1 = towns.riverdale('d'), o2 = towns.riverdale('d'); run(o1, 12); run(o2, 6); const S = JSON.parse(JSON.stringify(o2.S)) as FicState, us = stubUs('d'); us.x = { fiction: S }; run({ ...o2, us, S }, 12, { from: 72 });
  assert.equal(JSON.stringify(S), JSON.stringify(o1.S)); const nums = (o: Opened): unknown => [o.S.e, o.S.z, Object.values(o.S.b).map((f) => [f.s, f.o, f.e, f.k, f.d, f.z]), Object.values(o.S.r).map((r) => r.w)];
  const o3 = towns.riverdale('d'); Object.values(o3.S.r).forEach((r, i) => (r.n = 'Más Név' + i)); for (const f of Object.values(o3.S.b)) f.org = 'g'; run(o3, 12); assert.deepEqual(nums(o3), nums(o1));
});

// ---------------------------------------------------------------- alapítás, öröklés, bővülés
test('addFirm és closeFirm: jogosultság, tőke, korlát, maradék', () => {
  const o = miniTown(40, { seed: 'f', firms: 2 }), S = o.S, c = ctxOf(o.us, S, S.an + 30), A = Object.keys(S.r).filter((i) => ageOf(S.r[i], c.day) >= 18), kid = Object.keys(S.r).find((i) => ageOf(S.r[i], c.day) < 18)!, bad = (own: [string, number][], k: number): void => { const s = JSON.stringify(S); assert.equal(addFirm(c, { n: 'Próba', s: 2, own, k }), null); assert.equal(JSON.stringify(S), s, 'elutasításkor semmi nem változik'); };
  const a = A[0], b = A[1]; S.r[a].w = 100; S.r[b].w = 100; bad([[kid, 1]], 0); bad([[a, 1]], 101); bad([[a, 0.5], [b, 0.4]], 50); bad([[a, 0.5], [a, 0.5]], 50); bad([['n9999', 1]], 10); bad([[a, 1.2], [b, -0.2]], 10);
  const w0 = wealth(S), id = addFirm(c, { n: 'Próba', s: 2, own: [[a, 0.6], [b, 0.4]], k: 100 })!; assert.deepEqual([S.r[a].w, S.r[b].w], [40, 60]); const f = S.b[id]; assert.ok(Math.abs(f.k - f.d - 100) < 1e-6); assert.ok(Math.abs(wealth(S) - w0) < 1e-6); assert.equal(S.r[a].j, id); assert.match(S.t[Object.keys(S.t).find((k) => k.split('|').includes(a) && k.split('|').includes(b))!][0], /c/);
  closeFirm(c, id, ['próba: 1. ok']); assert.equal(S.b[id], undefined); assert.equal(S.r[a].j, undefined); assert.ok(S.L.some((l) => l.k === 'firm.end' && l.b?.[0] === id)); assert.ok(Object.values(S.t).every((x) => !x[0].includes('c')));
  for (let i = 0; Object.keys(S.b).length < FCAPS.firms; i++) assert.ok(addFirm(c, { n: 'X' + i, s: 2, own: [['x', 1]], k: 60 })); bad([['x', 1]], 60);
});

test('gazdátlan cég: a társtulajdonos átveheti, különben vevő vagy egy éven belül megszűnés', () => {
  let co = 0, end = 0, sold = 0;
  for (let s = 0; s < 40; s++) {
    const o = miniTown(20, { seed: 'e' + s, firms: 1 }), S = o.S, f = S.b.b1, [a] = f.o[0], b = Object.keys(S.r).find((i) => i !== a && ageOf(S.r[i], S.an) >= 25)!, two = s % 2 === 0; if (two) { f.o = [[a, 0.5], [b, 0.5]]; S.r[b].w = 5000; }
    for (const i in S.r) if (S.r[i].pr === a) delete S.r[i].pr; delete S.r[a]; let gone = false; for (const day of monthDays(S.an, 14)) { const r = ecoMonth(ctxOf(o.us, S, day), { founders: [], shares: s % 4 ? [] : [['b1', two ? 0.5 : 1]], permits: 1, tau: 0.012 }); gone ||= r.closed.includes('b1'); if (S.b.b1) assert.ok(Math.abs(sum(S.b.b1.o.map((x) => x[1])) - 1) < 1e-9); }
    if (gone) end++; else { assert.equal(S.c['es:b1'], undefined, 'egy év után lezárult'); if (two && S.b.b1.o.some((x) => x[0] === b && x[1] === 1)) co++; else sold++; }
  }
  assert.ok(co > 5 && end > 3 && sold > 0, `${co} társ, ${end} megszűnt, ${sold} más`);
});

test('bővülés: tartósan jó eredmény és kockázatvállaló tulajdonos kell hozzá; a fiók városban van, a tulajdonosok azonosak', () => {
  const go = (risk: number): { n: number; ok: boolean } => { let n = 0, ok = true; for (let s = 0; s < 12; s++) { const o = openState('kestrel', { seed: 'g' + s, fill: true }), S = o.S; for (const i in S.r) S.r[i].g = S.r[i].g.slice(0, 8) + signOf(risk) + S.r[i].g.slice(9); run(o, 12, { people: false, calm: true }); n += S.c['eco.branch'] ?? 0; for (const f of Object.values(S.b)) if (f.loc >= 0) ok &&= f.o.every((x) => x[1] > 0); } return { n, ok }; };
  const hi = go(0.95), lo = go(0.2); assert.ok(hi.n > 3 && hi.ok); assert.equal(lo.n, 0);
});

test('krónika: a cégesemények szövege névvel olvasható akkor is, ha a cég már nincs; az ok becslése jelölt', () => {
  const o = towns.kestrel('l'), seen = new Set<string>(); run(o, 25, { env: () => ({}), each: (x) => { for (const l of x.S.L) { seen.add(l.k); assert.ok(l.why.length >= 1 && !l.t.includes('{b')); } } }); for (const k of ['firm.new', 'firm.end']) assert.ok(seen.has(k), k);
  const c = ctxOf(o.us, o.S, o.S.an + 9999, { g: { v: 0.02, k: 'est' } }, true); foundNew(c, { s: 3, k: 70, key: 'p' }, null); const l = o.S.L.find((x) => x.d === c.day)!; assert.equal(l.pre, 1); assert.ok(l.why.some((w) => w.endsWith('(modellbecslés)')));
  for (let s = 0; s < 6; s++) for (const own of ['x', Object.keys(o.S.r)[s]]) { const n = firmName(c, s as Sector, 'q' + s, own); assert.equal(realNameIn(n), null); assert.ok(!Object.values(o.S.b).some((f) => f.n === n)); }
});

// ---------------------------------------------------------------- népesség, térség, befolyás
test('népesség: a korcsoportok összege a megye népességének tárolt hányada; korlátok; a politikai eltérés lassú', () => {
  const o = towns.kestrel('p'), S = o.S; run(o, 40, { env: () => ({ mig: 2 }) }); assert.ok(Math.abs(popOf(S) / S.c['eco.cp'] - S.z.sh) < 1e-4); assert.ok(S.z.age.every((x) => x > 0) && S.z.sh <= 0.2 && Math.abs(S.z.dl) < 0.3);
  const a = S.z.age, kids = sum(a.slice(0, 4)) / popOf(S), old = sum(a.slice(13)) / popOf(S); assert.ok(kids > 0.15 && kids < 0.3 && old > 0.1 && old < 0.3, `${kids} ${old}`); assert.ok(quartersOf(S).every((x) => x.own > 0.05 && x.own < 0.95));
  const lim = towns.mini('h'); lim.S.z.sh = 0.1999; run(lim, 5, { env: () => ({ u: { v: 0.12, k: 'sim' } }) }); assert.ok(lim.S.z.sh <= 0.2);
});

test('népesség: tartósan jobb iskola véges átköltözést okoz, nem örökké tartó növekedést', () => {
  const go = (q0: number, years: number): number => { const o = towns.mini('vonz'), S = o.S; for (const x of S.s) x.q = q0; for (const d of monthDays(S.an, 12 * years)) { S.e.P = 1; popMonth(ctxOf(o.us, S, d)); } return S.z.sh; }, up = (y: number): number => go(0.7, y) / go(0.5, y) - 1;
  // évi 0,4 · 0,3 · 0,2 = 2,4% indul, 15 éves megszokással összesen legfeljebb 36%-ig, az évi 1%-os korláttal
  const a = up(2), b = up(60), c = up(90); assert.ok(a > 0.015 && a < 0.021, String(a)); assert.ok(b > a && b < 0.4 && c - b < 0.02, `${a} ${b} ${c}`);
});

test('térség: szomszédok tiszta függvényből, jelölt névvel; a megyei ár csonk állapotban semleges', () => {
  const o = openState('riverdale', { seed: 't' }), s = JSON.stringify(o.S), a = nearTown(o.us, o.S, 0, 2060); assert.deepEqual(a, nearTown(o.us, o.S, 0, 2060)); assert.ok(a.n.endsWith(' (kitalált)') && a.pop > 5000 && a.P > 0.7 && a.P < 1.4 && a.tau > 0.008 && a.tau < 0.016); assert.equal(JSON.stringify(o.S), s);
  assert.equal(countyCost(o.us, o.S), 1); assert.equal(new Set(cityPull(o.S)).size, 2); assert.deepEqual(priceOf(o.S), { rel: 1, real: 1 }); assert.ok(gapsOf(o.S).every((g) => g > 0 && g <= 1)); assert.equal(stubEnv().g.v, 0.022);
});

test('befolyás bemenete: a családok részei legfeljebb 1-et adnak, vagyon szerint nőnek, a külső tulajdon nem számít', () => {
  for (const id of ['kestrel', 'riverdale']) { const o = openState(id, { seed: 'w' }), S = o.S, H = [...new Set(Object.values(S.r).map((r) => r.fam))].map((h) => shareOf(S, h)); assert.ok(Math.abs(sum(H.map((x) => x.wealth)) - 1) < 0.01); assert.ok(sum(H.map((x) => x.jobs)) < 1 && sum(H.map((x) => x.jobs)) > 0.3); assert.ok(H.every((x) => x.media <= S.m.reach)); }
  const o = miniTown(20, { seed: 'w', firms: 5 }), S = o.S, [i] = S.b.b1.o[0], h = S.r[i].fam, a = shareOf(S, h); S.r[i].w += 5000; assert.ok(shareOf(S, h).wealth > a.wealth); S.b.b1.o = [['x', 1]]; assert.ok(shareOf(S, h).jobs < a.jobs);
});
