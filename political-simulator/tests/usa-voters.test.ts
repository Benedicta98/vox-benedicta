/** Az amerikai mély modell választói modellje: a kezdőnapi pontosság, az átrendeződés iránya, a szavazási rendszerek hatása, a lassú folyamatok, a párttömbök cseréje, determinizmus és költség. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import type { UsParty, UsState } from '../src/usa/types.ts';
import { initUs } from '../src/usa/index.ts';
import { labEconomy } from '../src/usa/lab.ts';
import { isolate, note, run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { validate } from '../src/usa/check.ts';
import { weekday, ymd } from '../src/core/calendar.ts';
import { encQ, decQ } from '../src/usa/cols.ts';
import * as D from '../src/usa/data.ts';
import * as V from '../src/usa/voters.ts';
import { USPS } from '../src/usa/office.ts';

setStrict(true);
// a léptetés csak a választói modellt és a pártokat viszi: a választásokat lebonyolító modulok kezelői itt nem futnak (az együttes futást a tests/usa-cycle.test.ts ellenőrzi)
isolate(['rules', 'calendar', 'seats', 'people', 'parties', 'voters', 'census', 'start', 'check']);
let PROTO = '';
/** Új világ a dokumentált kezdőállapottal (a felépítés egyszer fut, a példányok a mentésből másolódnak – ez egyben a mentés utáni azonosság állandó próbája). */
function world(seed = 'usa-voters'): World {
  if (!PROTO) { const w = newGame({ seed: 'usa-voters', mode: 'observer', country: 'HUN' }); initUs(w); PROTO = JSON.stringify(w); }
  if (seed === 'usa-voters') return JSON.parse(PROTO) as World;
  const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w;
}
const U = (w: World): UsState => w.us!;
/** A választói modell és a pártok heti, havi és évi lépései a többi modul napi teendői nélkül. */
function step(w: World, days: number): void {
  for (let i = 0; i < days; i++) { w.day++; const t = ymd(w.day); if (t.d === 1) { labEconomy(w); run('month', w); U(w).at.m = w.day; } if (weekday(w.day) === 0) { run('week', w); U(w).at.w = w.day; } if (t.d === 1 && t.m === 1) run('year', w); }
}
const lg = (p: number): number => Math.log(p / (1 - p));
const sum = (a: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
const zeroEnv = (w: World): void => { const E = U(w).env; for (const k of Object.keys(E.p)) E.p[k] = 0; E.st.fill(0); E.to = 0; };
const newParty = (us: UsState, id: string, pos: number[], org: number, since: number): UsParty => { const p: UsParty = { id, n: 'Próbapárt', s: id, col: '#777777', ch: 'z', eng: 0, real: 0, since, pos, sty: [0.5, 0.5, 0.5, 0.5], cur: [], org, dis: 0, v: 0 }; us.par.push(p); for (const s of us.st) s.org[id] = { s: org, c: [] }; return p; };
const TWO: V.VCand[] = [{ pa: 'USA-0', v: 0 }, { pa: 'USA-1', v: 0 }];

test('a kezdőnapon a modell az adatcsomag 2024-es értékeit adja vissza megyében, tagállamban és körzetben', () => {
  const w = world(), L = D.leanCountyLogit(), c = V.baseShares(w, 'cty'); let n = 0, m = 0;
  for (let i = 0; i < c.length; i++) if (c[i] === c[i]) { n++; m = Math.max(m, Math.abs(lg(c[i]) - L[i])); }
  assert.ok(n > 3100 && m < 1e-6, `${n} megye, legnagyobb eltérés ${m}`);
  const s = V.baseShares(w, 'st'), doc = D.leanStateShare(2024); for (let i = 0; i < 51; i++) assert.ok(Math.abs(s[i] - doc[i]) < 5e-4, D.stateUnits()[i].usps);
  const nat = D.leanNationalShare(2024);
  for (const [a, b] of [['cd', 'cd120'], ['su', 'sldu'], ['sl', 'sldl']] as const) { const x = V.baseShares(w, a), y = D.leanDistrictLean(b); let k = 0; for (let i = 0; i < x.length; i++) if (x[i] === x[i] && y[i] === y[i]) { k++; assert.ok(Math.abs(x[i] - nat - y[i]) < 1e-3, `${a} ${i}`); } assert.ok(k > 400); }
  // környezet és kilengés nélkül a pontos lapszintű számítás ugyanezt adja
  zeroEnv(w); for (const i of [5, 10, 42]) { const r = V.baseline(w, 'st:' + i, ['USA-0', 'USA-1'], 'pres'); assert.ok(Math.abs(r.s[0] - doc[i]) < 1e-3); }
  // az együtthatók a dokumentált keresztmetszet becslései
  const co = D.leanCoef(2024), g = V.coefficients(U(w)); co.beta.forEach((b, k) => assert.ok(Math.abs(g[k] - b) < 0.004, V.GROUPS[k].hu)); co.fe.forEach((b, k) => assert.ok(Math.abs(g[8 + k] - b) < 0.004));
  assert.deepEqual(validate(w).filter((x) => x.includes('voters')), []);
});

test('várakozás és eredmény: az arányok összege 1, a kettő a kilengésen belül egyezik, a számlálás ismételhető', () => {
  const w = world(), us = U(w), ids = us.par.filter((p) => p.only === undefined).map((p) => p.id);
  for (const u of ['us', 'st:5', 'cd:TX-5', 'su:CA-3', 'sl:NH-390', 'cty:100', 'pl:7', 'sd:11', 'st:53', 'st:54']) {
    const list = u === 'st:54' ? us.par.filter((p) => p.only === 54).map((p) => p.id) : ids, b = V.baseline(w, u, list), r = V.resolve(w, u, list.map((pa) => ({ pa, v: 0 })), { kind: 'mid', sys: 'plur', day: w.day + 9, key: 'k' });
    assert.ok(Math.abs(sum(b.s) - 1) < 1e-9 && Math.abs(sum(r.s) - 1) < 1e-9, u); assert.ok(b.to > 0.1 && b.to < 0.95 && r.n > 0, `${u} részvétel ${b.to}`);
    assert.ok(Math.abs(b.s[0] - (r.raw ?? r.s)[0]) < 0.06, `${u}: ${b.s[0]} ${r.raw?.[0]}`); assert.ok(V.electorate(w, u) > 0);
    assert.deepEqual(r, V.resolve(w, u, list.map((pa) => ({ pa, v: 0 })), { kind: 'mid', sys: 'plur', day: w.day + 9, key: 'k' }));
  }
  assert.throws(() => V.baseline(w, 'cd:TX-99', ids)); assert.throws(() => V.lean(w, 'xx:1'));
  const el = V.electorate(w, 'us'); assert.ok(el > 2.3e8 && el < 2.6e8, String(el));
  // félidőben kevesebben szavaznak, mint elnökválasztáson; a szintek a dokumentált sávban
  const p = V.baseline(w, 'us', ids, 'pres').to, m = V.baseline(w, 'us', ids, 'mid').to; assert.ok(p > 0.55 && p < 0.66 && m > 0.33 && m < 0.5, `${p} ${m}`);
  const L = V.leanLayer(w, 'st'); assert.ok(Math.abs(L[5] - V.lean(w, 'st:5')) < 1e-6); assert.equal(V.leanLayer(w, 'cd', 43).length, U(w).geo.cd.n[43]);
});

test('elnökválasztás: a területek nem szavaznak, a tagállamok összege az országos eredmény, a körzeti bontás összege a tagállam', () => {
  const w = world(), r = V.resolveNation(w, TWO, { kind: 'pres', sys: 'plur', day: w.day + 677, key: 'P', cdFor: [19, 27], counties: true });
  for (let s = 51; s < 56; s++) assert.equal(r.st[s], null); assert.equal(sum(r.st.map((x) => x?.n ?? 0)), r.nat.n);
  for (const s of [19, 27]) { const cd = r.cd![s]; assert.ok(cd.length >= 2); assert.ok(Math.abs(sum(cd.map((x) => x.n)) / r.st[s]!.n - 1) < 1e-3); assert.ok(Math.abs(sum(cd.map((x) => x.s[0] * x.n)) / sum(cd.map((x) => x.n)) - r.st[s]!.s[0]) < 0.004); }
  assert.ok(r.cty!.every((x) => Math.abs(x) <= 1)); assert.ok(r.nat.n > 1.2e8 && r.nat.n < 1.8e8);
  // ugyanaz a napi kilengés minden versenyben
  assert.deepEqual(V.dayShock(w, w.day + 3), V.dayShock(w, w.day + 3)); assert.notDeepEqual(V.dayShock(w, w.day + 3), V.dayShock(w, w.day + 4));
});

test('átrendeződés: a társadalmi irány változása a végzettség szerinti megoszlást mozdítja, az országos arányt kevésbé', () => {
  const w = world(), us = U(w), ba0 = V.coefficients(us)[0], c0 = V.baseShares(w, 'cty'), n0 = V.baseline(w, 'us', us.env.top, 'pres').s[0];
  const p = us.par[0]; p.pos = [p.pos[0], p.pos[1] + 0.1, p.pos[2], p.pos[3]]; // a két párt közelebb kerül a társadalmi tengelyen
  const x = us.x!.voters!; const nn = [...p.pos, p.pos[0] ** 2 + p.pos[1] ** 2 + 0.6 * p.pos[2] ** 2 + 0.8 * p.pos[3] ** 2]; x.E[p.id] = nn; x.M[p.id] = nn.slice(); us.env.V = us.env.V.slice();
  const ba1 = V.coefficients(us)[0], c1 = V.baseShares(w, 'cty'), n1 = V.baseline(w, 'us', us.env.top, 'pres').s[0]; assert.ok(ba1 < ba0 - 0.03, `${ba0} → ${ba1}`);
  const Z = D.xUnit('cty')[0], hi: number[] = [], lo: number[] = []; for (let i = 0; i < c0.length; i++) if (c0[i] === c0[i]) { const d = lg(c1[i]) - lg(c0[i]); if (Z[i] > 1) hi.push(d); else if (Z[i] < -1) lo.push(d); }
  const spread = Math.abs(sum(hi) / hi.length - sum(lo) / lo.length); assert.ok(sum(hi) / hi.length < sum(lo) / lo.length); assert.ok(spread > 0.08); assert.ok(Math.abs(lg(n1) - lg(n0)) < 3 * spread, `${lg(n1) - lg(n0)} ${spread}`);
});

test('új, szervezetlen párt nem mozdítja el a két nagy pártot; szervezett, közeli párt a közelebbiktől vesz el többet', () => {
  const w = world(), us = U(w), T = us.env.top, b0 = V.baseline(w, 'us', T).s, l0 = V.lean(w, 'us');
  newParty(us, 'USA-u9', [0.3, 0.2, 0.25, 0.35], 0, w.day); note(w, 'party', 'USA-u9');
  const b1 = V.baseline(w, 'us', [...T, 'USA-u9']).s; assert.ok(b1[2] < 0.002); assert.ok(Math.abs(b1[0] / (b1[0] + b1[1]) - b0[0]) < 0.002); assert.deepEqual(validate(w).filter((x) => x.includes('voters')), []);
  for (const s of us.st) s.org['USA-u9'].s = 0.8; us.par.at(-1)!.org = 0.8; const b2 = V.baseline(w, 'us', [...T, 'USA-u9']).s; assert.ok(b2[2] > 0.01, String(b2[2])); assert.ok(V.lean(w, 'us') < l0 - 0.005);
  us.par.at(-1)!.end = w.day; note(w, 'party', 'USA-u9'); assert.ok(!('USA-u9' in us.env.p) && !('USA-u9' in us.env.T)); assert.ok(Math.abs(V.lean(w, 'us') - l0) < 1e-9);
});

test('szavazási rendszer: az átpártolás egyfordulós többségi rendszerben erős, rangsorolásosban és arányosban gyenge', () => {
  const s = [0.42, 0.4, 0.18], pos = [[0.35, 0.3, 0.3, 0.4], [0.75, 0.6, 0.6, 0.7], [0.3, 0.2, 0.25, 0.35]];
  const pl = V.desert(s, pos, 'plur'), ru = V.desert(s, pos, 'runoff'), rc = V.desert(s, pos, 'rcv'), pr = V.desert(s, pos, 'pr');
  for (const a of [pl, ru, rc, pr]) assert.ok(Math.abs(sum(a) - 1) < 1e-9);
  assert.ok(pl[2] < ru[2] && ru[2] < rc[2] && rc[2] <= pr[2]); assert.ok(pl[2] < 0.11); assert.ok(pl[0] - s[0] > pl[1] - s[1], 'a közelebbi esélyes kap többet');
  // esélytelen második mellett (biztos győztes) nincs miért átpártolni; esélyes harmadik nem veszít
  assert.ok(V.desert([0.8, 0.12, 0.08], pos, 'plur')[2] > 0.95 * 0.08); assert.ok(V.desert([0.36, 0.33, 0.31], pos, 'plur')[2] > 0.3);
  // rangsorolás: a kiesett jelölt szavazatai a közelebbihez kerülnek
  const w = world(), us = U(w); zeroEnv(w); newParty(us, 'USA-u9', [0.3, 0.2, 0.25, 0.35], 1, 0); note(w, 'party', 'USA-u9'); us.x!.voters!.q['USA-u9'] = 0; run('week', w);
  const c: V.VCand[] = [...TWO, { pa: 'USA-u9', v: 0 }], r = V.resolve(w, 'st:38', c, { kind: 'mid', sys: 'rcv', day: w.day + 1, key: 'r' }), q = V.resolve(w, 'st:38', c, { kind: 'mid', sys: 'plur', day: w.day + 1, key: 'r' });
  assert.ok(r.rounds && r.rounds.length === 2 && r.s[2] === 0 && r.s[0] > r.rounds[0][0]); assert.ok(q.s[2] < q.raw![2]); assert.ok(r.rounds[0][2] > q.s[2]);
});

test('jelöltek: többlet, azonos párt több jelöltje, hiányzó nagy párt, független, több pártsor', () => {
  const w = world(), o = { kind: 'mid', sys: 'plur', day: w.day + 5, key: 'j' } as const, f = (c: V.VCand[], sys: V.VOpts['sys'] = 'plur') => V.resolve(w, 'st:38', c, { ...o, sys }), b = f(TWO).s[0];
  assert.ok(f([{ pa: 'USA-0', v: 0.3 }, TWO[1]]).s[0] > b + 0.01);
  // három azonos párti jelölt nem növeli a tömb együttes arányát
  const t = f([{ pa: 'USA-0', v: 0 }, { pa: 'USA-0', v: 0 }, { pa: 'USA-0', v: 0.1 }, TWO[1]], 'top2').raw!; assert.ok(Math.abs(t[0] + t[1] + t[2] - b) < 0.03); assert.ok(t[2] > t[0]);
  // egyetlen nagy párt: a másik szavazóinak egy része távol marad
  const one = f([TWO[0], { pa: '', v: 0 }]); assert.ok(one.s[0] > 0.6 && one.to < f(TWO).to); assert.equal(f([TWO[0]]).s[0], 1);
  const fu = f([{ pa: 'USA-0', fu: ['USA-G'], v: 0 }, TWO[1]]); assert.ok(fu.s[0] >= b - 0.002);
});

test('előválasztás: az áramlatok aránya a kezdősúly, a mezőny szerint oszlik, nyitott szavazáson mások is döntenek', () => {
  const w = world(), us = U(w);
  for (const p of us.par.slice(0, 2)) { const m = V.primaryMix(w, 'us', p.id), W = sum(p.cur.map((c) => c.wb)); assert.ok(Math.abs(sum(m) - 1) < 2e-3); p.cur.forEach((c, i) => assert.ok(Math.abs(m[i] - c.wb / W) < 0.02, `${p.id} ${c.id} ${m[i]} ${c.wb}`)); }
  const p = us.par[1], c = p.cur.map((x): V.VCand => ({ pa: p.id, v: 0, cu: x.id })), o = { kind: 'prim', sys: 'plur', day: w.day + 400, key: 'e', party: p.id } as const, r = V.resolveNation(w, c, o);
  p.cur.forEach((x, i) => assert.ok(Math.abs(r.nat.s[i] - x.wb) < 0.05)); const op = V.resolveNation(w, c, { ...o, open: 1 }); assert.ok(op.nat.n > r.nat.n);
  const mod = p.cur.map((x, i) => [x.pos[1], i]).sort((a, b) => a[0] - b[0])[0][1]; assert.ok(op.nat.s[mod] > r.nat.s[mod], 'nyitott előválasztáson a mérsékeltebb jelölt jobban szerepel');
});

test('népszavazás: a fennálló helyzet előnye, a baloldalibb állam nagyobb támogatása, ismert országos szint', () => {
  const w = world(), y = (u: string, to: number) => V.question(w, u, { dom: 1, to, from: 0.6, key: 'q', day: w.day }).yes;
  assert.ok(y('st:46', 0.45) > y('st:50', 0.45)); const same = V.question(w, 'st:38', { key: 'z', day: w.day }); assert.ok(same.yes > 0.36 && same.yes < 0.6 && same.to > 0.2);
  assert.ok(Math.abs(V.question(w, 'us', { dom: 7, to: 0.2, from: 0.5, base: 0.6, key: 'y', day: w.day }).yes - 0.6) < 0.09); assert.equal(V.DOMAIN_AXES.length, 12); for (const a of V.DOMAIN_AXES) assert.ok(Math.abs(sum(a) - 1) < 1e-9);
});

test('lökések és megítélés: lecsengenek, a tagállami lökés csak ott hat', () => {
  const w = world(), us = U(w), e0 = us.env.p['USA-0'];
  V.nudge(w, { p: { 'USA-0': 0.1 }, half: 60 }); assert.ok(Math.abs(us.env.p['USA-0'] - e0 - 0.1) < 1e-9); for (let i = 0; i < 40; i++) V.nudge(w, { p: { 'USA-1': 0.001 }, half: 10 + i }); assert.ok(us.x!.voters!.nd.length <= 24);
  const L = V.lean(w, 'st:4'); V.nudge(w, { p: { 'USA-1': 0.2 }, st: 3 }); assert.equal(us.env.st[3], -0.2); assert.equal(V.lean(w, 'st:4'), L);
  V.nudge(w, { ap: 10 }); const a = us.env.apd[4]; step(w, 200); assert.ok(us.env.apd[4] < 0.3 * a); assert.throws(() => V.nudge(w, { ap: 3, apk: 0 })); assert.ok(V.approval(us) >= 5 && V.approval(us) <= 95 && V.approval(us, 3) === us.st[3].ap);
  step(w, 900); assert.equal(us.x!.voters!.nd.length, 0);
});

test('a két tömb vezető pártjának helycseréje visszafordítható, és a várakozásokat nem változtatja meg', () => {
  const w = world(), us = U(w); step(w, 400); us.cty.bd = encQ('cty.bd', decQ('cty.bd', us.cty.bd).map((_, i) => (i % 3 ? (i % 60) / 63 : NaN)));
  const snap = JSON.stringify({ env: us.env, x: us.x!.voters, cty: us.cty, ct: us.st.map((s) => s.ct), loc: us.loc }), b = V.baseline(w, 'st:9', ['USA-0', 'USA-1']).s, cs = V.baseShares(w, 'cty');
  V.rebaseTop(w, 'USA-1', 'USA-0'); assert.deepEqual(us.env.top, ['USA-1', 'USA-0']); const b1 = V.baseline(w, 'st:9', ['USA-0', 'USA-1']).s; assert.ok(Math.abs(b1[0] - b[0]) < 1e-6);
  const c1 = V.baseShares(w, 'cty'); for (let i = 0; i < 500; i++) if (cs[i] === cs[i]) assert.ok(Math.abs(cs[i] + c1[i] - 1) < 1e-6);
  V.rebaseTop(w, 'USA-0', 'USA-1'); assert.equal(JSON.stringify({ env: us.env, x: us.x!.voters, cty: us.cty, ct: us.st.map((s) => s.ct), loc: us.loc }), snap);
});

test('helycserénél az egyszemélyes helyi tisztségek tömbjele is fordul', () => {
  const w = world(), us = U(w), put = (s: string): string => 'AB' + s.slice(2); for (const k of ['ex', 'sh', 'da'] as const) us.cty[k] = put(us.cty[k]); us.loc.t2.m = put(us.loc.t2.m);
  V.rebaseTop(w, 'USA-1', 'USA-0'); for (const s of [us.cty.ex, us.cty.sh, us.cty.da, us.loc.t2.m]) assert.equal(s.slice(0, 2), 'BA');
});

test('határok nélküli korabeli beosztás: a körzet a tagállam alapértékéből és a saját eltéréséből számolt, a szavazatok a tagállam egyenlő részei', () => {
  const w = world(), us = U(w), n = us.geo.cd.n.slice(), tot = sum(n), at = sum(n.slice(0, 5)); zeroEnv(w);
  delete us.geo.nx; us.geo.cd = { y: 1990, base: 2, n, by: {}, ln: encQ('plan.ln', Array.from({ length: tot }, (_, i) => (i === at ? 0.8 : i === at + 1 ? -0.8 : 0))) }; note(w, 'plan', '');
  const o = { kind: 'pres', sys: 'plur', day: w.day, key: 'h' } as const, st = USPS[5], a = V.resolve(w, `cd:${st}-1`, TWO, o), b = V.resolve(w, `cd:${st}-2`, TWO, o), c = V.resolve(w, `cd:${st}-3`, TWO, o), s = V.resolve(w, 'st:5', TWO, o);
  assert.ok(a.s[0] > c.s[0] + 0.1 && c.s[0] > b.s[0] + 0.1, `${a.s[0]} ${c.s[0]} ${b.s[0]}`); assert.ok(Math.abs(c.s[0] - s.s[0]) < 0.01); assert.ok(Math.abs(a.n * n[5] / s.n - 1) < 0.02, `${a.n} ${s.n}`);
  assert.ok(Math.abs(V.baseline(w, `cd:${st}-1`, us.env.top, 'pres').s[0] - a.s[0]) < 0.03); assert.ok(a.to > 0.3 && a.to < 0.8);
});

test('megszűnő nagy párt helyére a befogadó párt lép, az országos szintje közben nem ugrik', () => {
  const w = world(), us = U(w); newParty(us, 'USA-u9', [0.72, 0.5, 0.5, 0.6], 0.7, w.day - 9000); note(w, 'party', 'USA-u9'); us.x!.voters!.q['USA-u9'] = 2; run('week', w);
  const ids = ['USA-0', 'USA-1', 'USA-u9'], b = V.baseline(w, 'us', ids, 'pres').s; V.rebaseTop(w, 'USA-0', 'USA-u9'); const a = V.baseline(w, 'us', ids, 'pres').s; ids.forEach((id, i) => assert.ok(Math.abs(a[i] - b[i]) < 0.025, `${id} ${b[i]} → ${a[i]}`));
  us.par[1].end = w.day; us.par[1].into = 'USA-u9'; note(w, 'party', 'USA-1'); assert.deepEqual(us.env.top, ['USA-0', 'USA-u9']); assert.deepEqual(validate(w).filter((x) => x.includes('voters')), []); step(w, 60);
});

test('tartós előny: a harmadik párt a második egymást követő évkezdeten veszi át a helyet, egyszeri előny nem elég', () => {
  const w = world(), us = U(w), x = us.x!.voters!, id = 'USA-u9', c0 = 7; newParty(us, id, [0.45, 0.45, 0.45, 0.5], 0.7, w.day - 9000); note(w, 'party', id);
  const top = (): string => us.env.top.join(), jan = (n: number): void => { let k = 0; while (k < n) { step(w, 1); const t = ymd(w.day); if (t.m === 1 && t.d === 1) k++; } }, log = (): number => us.log.e.filter((e) => e.k === 'party' && e.t.includes('vezető pártja lett')).length;
  x.c[id] = c0; jan(1); assert.equal(top(), 'USA-0,USA-1'); assert.deepEqual(x.ov, { p: id, n: 1 });
  x.c[id] = -6; jan(1); assert.equal(top(), 'USA-0,USA-1'); assert.equal(x.ov, undefined); assert.equal(log(), 0);
  x.c[id] = c0; jan(1); assert.deepEqual(x.ov, { p: id, n: 1 }); assert.equal(log(), 0); const ids = ['USA-0', 'USA-1', id];
  jan(1); assert.ok(us.env.top.includes(id)); assert.equal(log(), 1); assert.equal(x.ov, undefined); const s = V.baseline(w, 'us', ids, 'mid').s, gone = ids.findIndex((q) => !us.env.top.includes(q)); assert.ok(s[gone] < s[2] && gone < 2, s.join());
  assert.deepEqual(validate(w).filter((e) => e.includes('voters')), []); step(w, 90);
});

test('determinizmus: azonos mag azonos állapot, és mentés közben is ugyanúgy folytatódik', () => {
  const a = world(), b = world(); step(a, 500); step(b, 250); const c = JSON.parse(JSON.stringify(b)) as World; V.leanLayer(c, 'sl'); V.primaryMix(c, 'st:3', 'USA-0'); step(b, 250); step(c, 250);
  assert.equal(JSON.stringify(a.us), JSON.stringify(b.us)); assert.equal(JSON.stringify(b.us), JSON.stringify(c.us)); assert.ok(!/null|NaN/.test(JSON.stringify(a.us!.env) + JSON.stringify(a.us!.x!.voters)));
  // a megjelenítő függvények nem írnak
  const s = JSON.stringify(a); for (const u of ['us', 'st:4', 'cty:9', 'cd:CA-3', 'pl:3', 'sl:TX-4', 'sd:5', 'st:54']) { const p = V.profile(a, u); assert.equal(p.x.length, 8); assert.ok(p.x.every(Number.isFinite) && Number.isFinite(p.drift)); const g = V.groupSupport(a, u, 'USA-0'); assert.equal(g.length, V.GROUPS.length); assert.ok(g.every((v) => v >= 0 && v <= 1)); V.lean(a, u); } assert.equal(JSON.stringify(a), s);
  assert.equal(V.profile(world(), 'cty:9').drift, 0);
});

test('hosszú futás: a térkép lassan rendeződik át, a szórások a dokumentált sávban, az állapot korlátos', () => {
  const w = world('usa-voters-hosszu'), us = U(w), s0 = V.baseShares(w, 'st').slice(0, 51), sh = (): Float64Array => { const L = V.leanLayer(w, 'st'); return Float64Array.from({ length: 51 }, (_, i) => (L[i] + 1) / 2); };
  const cor = (a: ArrayLike<number>, b: ArrayLike<number>): number => { const n = a.length, x = sum(a) / n, y = sum(b) / n; let p = 0, q = 0, r = 0; for (let i = 0; i < n; i++) { p += (a[i] - x) * (b[i] - y); q += (a[i] - x) ** 2; r += (b[i] - y) ** 2; } return p / Math.sqrt(q * r); };
  step(w, 4 * 365); const s4 = sh(); step(w, 20 * 365); const s24 = sh(), r4 = cor(s0, s4), r24 = cor(s0, s24), m = sum(s24) / 51, sd = Math.sqrt(sum(s24.map((x) => (x - m) ** 2)) / 51);
  assert.ok(r4 > 0.92 && r4 < 0.995, `4 év: ${r4}`); assert.ok(r24 > 0.6 && r24 < 0.95 && r24 < r4, `24 év: ${r24}`); assert.ok(sd > 0.07 && sd < 0.16, `szórás ${sd}`);
  assert.ok(us.env.h.length <= 240); assert.ok(JSON.stringify(us.env).length + JSON.stringify(us.x!.voters).length < 16000); assert.deepEqual(validate(w).filter((x) => x.includes('voters')), []);
});

test('költség: a szerkezeti számítás ritka, a várakozás nem jár be lapokat', () => {
  const w = world(); V.lean(w, 'cd:TX-5'); const n = V.passCount.n; for (let i = 0; i < 200; i++) { V.baseline(w, 'cd:TX-5', ['USA-0', 'USA-1']); V.lean(w, 'st:7'); } step(w, 25); V.lean(w, 'st:7'); assert.equal(V.passCount.n, n, 'a heti lépés nem számít újra');
  step(w, 365); assert.ok(V.passCount.n - n <= 16, `${V.passCount.n - n} számítás egy év alatt`);
  const units = Array.from({ length: 435 }, (_, i) => i).flatMap(() => ['sl:TX-3', 'su:CA-2']), r = V.resolveMany(w, units, { kind: 'mid', day: w.day }); assert.equal(r.length, 870); assert.ok(r.every((x) => x > 0 && x < 1)); assert.deepEqual(r, V.resolveMany(w, units, { kind: 'mid', day: w.day }));
});
