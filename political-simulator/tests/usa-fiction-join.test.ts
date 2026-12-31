/**
 * A kitalált település moduljainak összekapcsolt futása motor nélkül: a havi szabályok, a pénz és a hányadok egyezése, megismételhetőség, folytatás mentett állapotból, és a csomagok közötti átadások
 * (a kiskorú örököst illető vételár, a gazdátlan hányad nagysága, a megválasztott lakó helye a névsorban, a közös pályaállomás-szabály). A mechanizmusok próbái nevet, kulcsot nem olvasnak.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setStrict } from '../src/usa/guard.ts';
import { r4 } from '../src/usa/util.ts';
import { ADULT, CAR_MAX, FCAPS, ageOf, station, type FicState, type Res, type Rid } from '../src/usa/fiction-types.ts';
import { FICTIONS } from '../src/usa/fiction-data.ts';
import { foldPeople, rolesOf } from '../src/usa/fiction-life.ts';
import { MONEY, closeFirm, ecoMonth, shareOf } from '../src/usa/fiction-eco.ts';
import { officeWeight, townMonth } from '../src/usa/fiction-town.ts';
import { ROW, ctxOf, cycleEnv, goTown, miniTown, monthDays, openTown, runTown, sizeOf, townBad, type Stage } from './usa-fiction-kit.ts';

setStrict(true);
const IDS = Object.keys(FICTIONS), copy = <X>(x: X): X => JSON.parse(JSON.stringify(x)) as X;
const near = (a: number, b: number, e: number, m: string): void => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} ≠ ${b} (±${e})`);
/** A névvel követettek pénze: a lakók vagyona és a cégek saját tőkéje együtt (ezer dollár). */
const wealth = (S: FicState): number => { let s = 0; for (const i in S.r) s += S.r[i].w; return s; }, equity = (S: FicState): number => { let s = 0; for (const b in S.b) s += S.b[b].k - S.b[b].d; return s; };
const ledger = (S: FicState): number => { const c = (k: string): number => S.c[k] ?? 0; return c(MONEY.profit) + c(MONEY.xin) - c(MONEY.wear) - c(MONEY.xdiv) - c(MONEY.use) - c(MONEY.xout) - c(MONEY.liq); };
const count = (S: FicState, ...K: string[]): number => K.reduce((s, k) => s + (S.c[k] ?? 0), 0);

test('30 év mindkét szereposztással: minden havi szabály teljesül, a pénz egyezik, minden hely betölthető', () => {
  for (const id of IDS) for (const [seed, cyc] of [['e1', false], ['e2', true]] as const) {
    let res0 = 0, debt0 = 0, empty = 0, vote = 0, months = 0; const lab = `${id}/${seed}`;
    // pénzállás az előző szakasz végén: vagyon, vagyon és saját tőke, pénzszámlálók, hagyatéki számlálók, a névsor változásának számlálói
    const purse = (S: FicState): number[] => { const w = wealth(S); return [w, w + equity(S), ledger(S), count(S, 'estCost', 'estOut', 'estRound', 'estDebt'), count(S, 'newW') - count(S, 'foldW')]; }; let P: number[] = [];
    const each = (s: Stage): void => {
      const S = s.c.S, N = purse(S), d = N.map((v, i) => v - (P[i] ?? 0)); P = N;
      if (s.name === 'open') { assert.deepEqual(Object.values(S.of).filter((x) => !x.h), [], `${lab}: a nyitó helyek betöltve`); res0 = S.g.res; debt0 = S.g.debt; let sum = 0, off = 0; for (const h in S.h) { sum += S.h[h].inf; off += officeWeight(S, s.c.us, h); assert.ok(shareOf(S, h).wealth <= 1); } assert.ok(sum > 0.5 && sum <= 1.001 && off > 0 && off <= 1.001, `${lab}: nyitó befolyás ${sum}`); }
      // haláleset: a hagyaték a listán marad, vagy a megnevezett számlálókba kerül
      if (s.name === 'death') near(d[0], -d[3], 0.02, lab + ' öröklés');
      // gazdaság: a vagyon és a saját tőke változása pontosan a pénzszámlálóké; az új alapítók hozott vagyona és az összevontaké külön számláló
      if (s.name === 'eco') near(d[1], d[2], 0.5, lab + ' gazdaság'); if (s.name === 'found') near(d[1], d[2] + d[4], 0.5, lab + ' alapítók');
      if (s.name === 'month') {
        months++; assert.deepEqual(townBad(S, s.c.day), [], lab); const x = S.g.x!; near(S.g.res, res0 + x.inn - x.out, 2e-3, lab + ' tartalék'); near(S.g.debt, debt0 + x.bor - x.pay, 2e-3, lab + ' adósság');
        for (const k in S.of) if (!S.of[k].h && s.c.day - S.of[k].since > 92) empty++; if (s.c.m === 12) { assert.equal(count(S, 'budget') - vote, 1, `${lab} ${s.c.y}: egy költségvetési szavazás`); vote = count(S, 'budget'); }
      }
    };
    const R = openTown(id, seed, { each }); if (cyc) R.x.env = cycleEnv(seed, R.o.S.an, 360); goTown(R, 360); const S = R.o.S;
    assert.equal(months, 360); assert.equal(empty, 0, lab + ': 90 napnál tovább üres hely'); assert.equal(S.c.logBad, undefined); assert.ok(S.L.length > 20 && S.y.length === 30 && S.y.every((r) => r.length === ROW.length));
    assert.ok(count(S, 'eco.open') > 5 && count(S, 'eco.close') > 5 && count(S, 'ev.child') > 0 && count(S, 'el') > 60 && count(S, 'dead') > 0, lab + ': minden folyamat működik');
  }
});

test('nyitó egyensúly: állandó környezetben tíz évig a cégenkénti saját tőke és létszám a nyitó 35%-án belül marad; a cégek korlátja ritkán utasít el', () => {
  // a magok cégei együtt: egy-egy futás átlagát a kevés cég ágazati összetétele mozgatná
  for (const id of IDS) {
    const N = 10, Y = [0, 2, 5, 10], Q = Y.map(() => [0, 0, 0]); let cap = 0, full = 0, months = 0; const add = (S: FicState, k: number): void => { for (const b in S.b) { Q[k][0]++; Q[k][1] += S.b[b].k - S.b[b].d; Q[k][2] += S.b[b].e; } };
    for (let s = 0; s < N; s++) {
      const R = openTown(id, 'egy' + s, { each: (z) => { if (z.name === 'month') { months++; if (Object.keys(z.c.S.b).length >= FCAPS.firms - 1) full++; } } }), S = R.o.S; add(S, 0); for (let k = 1; k < Y.length; k++) { goTown(R, 12 * (Y[k] - Y[k - 1])); add(S, k); } if (s % 2) continue; goTown(R, 180); cap += (S.c['eco.cap'] ?? 0) / 25 / (N / 2);
    }
    for (const [k, m] of [[1, 'saját tőke'], [2, 'létszám']] as const) for (let y = 1; y < Y.length; y++) { const r = Q[y][k] / Q[y][0] / (Q[0][k] / Q[0][0]); assert.ok(Math.abs(r - 1) < 0.35, `${id} ${Y[y]}. év: cégenkénti ${m} a nyitó ${r.toFixed(2)}-szerese`); }
    assert.ok(cap <= 0.5, `${id}: elutasított alapítás ${cap} évente`); assert.ok(full / months < 0.4, `${id}: a korlát közelében töltött idő ${full / months}`);
  }
});

test('megismételhető: két azonos futás és a mentett állapotból folytatott futás bájtra egyezik', () => {
  for (const id of IDS) {
    const x = { env: cycleEnv('det', openTown(id, 'det').o.S.an, 156) }, a = runTown(id, 'det', 12, x), b = openTown(id, 'det', x); goTown(b, 53);
    // mentés év közben: a futás a visszaolvasott állapotból megy tovább
    b.o.S = copy(b.o.S); b.o.us.x = { fiction: b.o.S }; goTown(b, 144 - 53); assert.equal(JSON.stringify(b.o.S), JSON.stringify(a.o.S), id); assert.notEqual(JSON.stringify(runTown(id, 'det2', 12, x).o.S), JSON.stringify(a.o.S));
  }
});

test('választás és hivatalba lépés között a megválasztott lakó a névsorban marad', () => {
  let n = 0; for (let s = 0; s < 6; s++) {
    const o = miniTown(63, { seed: 'el' + s, kids: 0, firms: 0 }), S = o.S, day = S.an + 400, c = ctxOf(o.us, S, day), held = new Set(Object.values(S.of).map((x) => x.h)); S.t = {}; for (const i in S.r) S.r[i].kn = 0.01;
    const who = Object.keys(S.r).find((i) => !held.has(i) && !S.r[i].pr)!; S.r[who].kn = 0; S.r[who].b = day - 95 * 366; const T0 = copy(S); S.cal = [[day + 40, 'seat', `FC-1|${who}|${day + 1500}`]]; foldPeople(c); assert.ok(S.r[who], 'megválasztott lakó'); const c2 = ctxOf(o.us, T0, day); foldPeople(c2); if (!T0.r[who]) n++;
  }
  assert.ok(n > 0, 'megválasztás nélkül ugyanő összevonható');
});

test('gazdátlan hányad: csak a megörökölt rész kel el, és a kiskorú örökös megkapja a részének árát', () => {
  let paid = 0, kept = 0; for (let s = 0; s < 40; s++) {
    const o = miniTown(30, { seed: 'owe' + s, firms: 1 }), S = o.S, kid = Object.keys(S.r).find((i) => ageOf(S.r[i], S.an) < ADULT - 4)!, [own] = S.b.b1.o[0]; assert.notEqual(own, 'x'); S.b.b1.o = [['x', 1]]; for (const i in S.r) if (ageOf(S.r[i], S.an) >= ADULT) S.r[i].w = 3000;
    // 60% régi külső tulajdon, 40% gazdátlan, ennek fele kiskorú örökösé
    const w0 = S.r[kid].w; let first = true, end = false; for (const day of monthDays(S.an, 14)) {
      const before = wealth(S) + equity(S), l0 = ledger(S); ecoMonth(ctxOf(o.us, S, day), { founders: [], shares: first ? [['b1', 0.4]] : [], owed: first ? [['b1', 0.2, kid]] : [], permits: 1, tau: S.g.tau }); first = false; near(wealth(S) + equity(S) - before, ledger(S) - l0, 0.05, 'pénz');
      if (S.b.b1 && S.c['es:b1'] !== undefined) near(S.c['eq:b1'], 0.4, 1e-9, 'gazdátlan rész'); if (S.c['es:b1'] === undefined && !end) { end = true; if (S.r[kid].w > w0) paid++; if (S.b.b1) { const x = S.b.b1.o.find((q) => q[0] === 'x')?.[1] ?? 0; if (S.b.b1.o.length > 1) { near(x, 0.6, 1e-9, 'a régi külső tulajdonos része'); kept++; } } }
    }
    assert.ok(end, 'egy év után lezárult'); assert.equal(Object.keys(S.c).filter((k) => /^(?:es|eq|ow):/.test(k)).length, 0, 'nem marad segédérték'); assert.ok(S.b.b1 || S.r[kid].w >= w0);
  }
  assert.ok(paid >= 35, `kifizetve ${paid}/40`); assert.ok(kept >= 5, `részleges eladás ${kept}/40`);
});

test('pályaállomások: a közéleti belépés és a megválasztás a tele listából sem esik ki, amíg más sor van', () => {
  const r = { car: [[1, 'K', 'b1']] } as unknown as Res; station(r, 2, 'P'); station(r, 3, 'E', 'FM'); for (let d = 4; d < 30; d++) station(r, d, d % 3 ? 'F' : 'M', d % 3 ? 'b' + d : undefined);
  assert.equal(r.car.length, CAR_MAX); assert.deepEqual(r.car[0], [1, 'K', 'b1']); assert.ok(r.car.some((x) => x[1] === 'P') && r.car.some((x) => x[1] === 'E')); station(undefined, 5, 'P');
});

test('cégzárás: a helyi figyelem akkor is nő, ha a krónika tele van fontosabb bejegyzésekkel', () => {
  const f = (close: boolean): number => {
    const o = miniTown(30, { seed: 'news' }), S = o.S, c = (k: number): ReturnType<typeof ctxOf> => ctxOf(o.us, S, monthDays(S.an, 3)[k]); for (let i = 0; i < FCAPS.log; i++) S.L.push({ d: S.an, k: 'eco', t: 'Változás', why: ['1'], wt: 9, src: 'sim' });
    townMonth(c(0), { rev: 1 }); if (close) { closeFirm(c(1), 'b1', []); assert.ok(!S.L.some((l) => l.k === 'firm.end')); } townMonth(c(1), { rev: 1 }); return S.m.att;
  }; assert.ok(f(true) > f(false) + 0.01);
});

test('tele névsorral és hosszú futással is a méretkorlát alatt', () => {
  const R = runTown(IDS[0], 'big', 60), S = R.o.S; assert.ok(sizeOf(S) <= 54000 && sizeOf(S) > 20000, String(sizeOf(S))); assert.deepEqual(townBad(S, R.day), []); const gone = Object.keys(S.r).filter((i: Rid) => { const z = rolesOf(S, i); return z.seats.length > 1; }); assert.deepEqual(gone, []); assert.equal(r4(S.y[S.y.length - 1][0]), 2076);
});
