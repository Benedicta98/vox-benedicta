/**
 * A 3. hullám hangolásakor javított mechanizmusok próbái: a tagállamok választóinak saját arculata nem kopik el, a pártok tagállami programja a helyi választókhoz igazodik, új vándorlási célpontok alakulnak ki,
 * az elnöki megítélés összetevői csökkenő hozadékkal adódnak össze, és az ellenzéki Szenátus elé kerülő bírójelölt mérsékeltebb (a megerősítése a Szenátustól vett távolságán és a pártok távolságán múlik).
 */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { initUs, validate } from '../src/usa/index.ts';
import { isolate, on, run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { UsState } from '../src/usa/types.ts';
import { stOf } from '../src/usa/office.ts';
import { create, die, isFict, lean4, ownPos, person, retire } from '../src/usa/people.ts';
import { dist } from '../src/usa/parties.ts';
import { holder, seat } from '../src/usa/seats.ts';
import { midtermLoss } from '../src/usa/elect-federal.ts';
import { measure, propose } from '../src/usa/congress.ts';
import { DOMAIN_AXES, baseShare, stateIdeal } from '../src/usa/voters.ts';
import * as S from '../src/usa/states.ts';

setStrict(true); afterEach(() => isolate(null));
const A = 'USA-0', B = 'USA-1', BASE = newGame({ seed: 'usa-calibration', mode: 'observer', country: 'HUN' }); initUs(BASE);
const world = (): { w: World; us: UsState } => { const w = structuredClone(BASE); return { w, us: w.us! }; };
const mean = (a: readonly number[]): number => a.reduce((s, x) => s + x, 0) / a.length, sd = (a: readonly number[]): number => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const states = (us: UsState): number[] => us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state');
const on1 = (p: readonly number[], d: number): number => DOMAIN_AXES[d].reduce((s, x, a) => s + x * p[a], 0);
/** A tagállamok választóinak szórása, a 12 terület átlagában. */
const spread = (us: UsState): number => { const I = states(us).map((i) => stateIdeal(us, i)); return mean(DOMAIN_AXES.map((_, d) => sd(I.map((h) => on1(h, d))))); };

test('a választók álláspontjának tagállami szórása száz év alatt nem kopik el, de a térkép átrendeződik', () => {
  const r: number[] = [], move: number[] = [];
  for (let k = 0; k < 6; k++) {
    const { w, us } = world(), s0 = spread(us), V0 = us.env.V.slice(), first = states(us).map((i) => stateIdeal(us, i)[1]); w.seed += k; w.rng = {}; isolate(['voters']);
    for (let y = 0; y < 100; y++) { w.day += 365; for (let m = 0; m < 12; m++) if (m % 3 === 0) run('month', w); run('year', w); }
    r.push(spread(us) / s0); const now = states(us).map((i) => stateIdeal(us, i)[1]), a = mean(first), b = mean(now); move.push(mean(first.map((x, i) => (x - a) * (now[i] - b))) / (sd(first) * sd(now)));
    assert.ok(us.env.V.some((v, i) => Math.abs(v - V0[i]) > 0.02), 'a csoportok helye változik'); isolate(null);
  }
  assert.ok(mean(r) > 0.75 && mean(r) < 1.5, 'szórás a kezdetihez képest: ' + r.map((x) => x.toFixed(2)).join(' ')); assert.ok(r.every((x) => x > 0.5), r.join(' ')); assert.ok(mean(move) < 0.9, 'nincs visszahúzás a kezdőnapi térképhez: ' + move.map((x) => x.toFixed(2)).join(' '));
});

test('a tagállam tartós eltolódása a választók nézeteibe épül, a szavazatarányt az átadás nem mozdítja', () => {
  const i = stOf('PA'), a = world(), b = world(); isolate(['voters']); b.us.env.st[i] = 0.4;
  const gap = (): number => baseShare(b.w, 'st:' + i, [A, B], 'pres')[0] - baseShare(a.w, 'st:' + i, [A, B], 'pres')[0], left = (us: UsState): number => on1(stateIdeal(us, i), 1), g0 = gap(); assert.ok(g0 > 0.05); assert.equal(left(a.us), left(b.us));
  for (const x of [a, b]) { x.w.day += 365; run('year', x.w); }
  assert.ok(b.us.env.st[i] < 0.33 && b.us.env.st[i] > 0.31); assert.ok(Math.abs(gap() - g0) < 0.004, `${g0} → ${gap()}`); assert.ok(left(b.us) < left(a.us) - 0.001, 'a nézetek a szavazatok irányába mozdulnak');
});

test('ugyanaz a párt azonos áramlatösszetétellel is más politikát visz egy bal és egy jobb felé húzó tagállamban', () => {
  const { w, us } = world(), i = stOf('CO'), j = stOf('TN'); isolate(['states', 'rules']);
  for (const k of [i, j]) { const u = us.st[k]; u.off.G.p = B; u.leg.forEach((c) => { c.ctl = [B]; }); u.org[B] = structuredClone(us.st[i].org[B]); u.pol = us.st[i].pol.slice(); u.mood = us.st[i].mood.slice(); }
  assert.equal(S.policyDist(us, i, j), 0); const want = Math.sign(S.publicPos(us, j, 7) - S.publicPos(us, i, 7)); assert.equal(want, 1);
  for (let m = 0; m < 96; m++) { w.day += 30; for (const k of [i, j]) us.st[k].leg.forEach((c) => { c.ctl = [B]; }); run('month', w); }
  assert.ok(us.st[j].pol[7] > us.st[i].pol[7] + 0.02, `${us.st[i].pol[7]} ${us.st[j].pol[7]}`);
});

test('a belföldi vándorlás célpontjai változnak, a tagállamok közti különbsége nem tűnik el', () => {
  const { w, us } = world(), S0 = states(us), m0 = S0.map((i) => us.st[i].eco.mig); isolate(['states', 'rules']); us.el.cal = [];
  for (let m = 0; m < 720; m++) { w.day += 30.4375 * (m + 1) - 30.4375 * m; w.day = Math.floor(w.day); run('month', w); }
  const m1 = S0.map((i) => us.st[i].eco.mig); assert.ok(sd(m1) > 0.55 * sd(m0) && sd(m1) < 1.8 * sd(m0), `${sd(m0)} → ${sd(m1)}`); assert.equal(us.x!.states!.va!.length, 56);
});

test('az elnöki megítélés összetevői csökkenő hozadékkal adódnak össze: sok rossz együtt sem viszi irreális mélységbe', () => {
  const at = (x: number): number => { const { w, us } = world(); isolate(['voters']); for (let k = 0; k < 40; k++) { us.env.apd[5] = x; us.env.apd[6] = x; us.env.apd[7] = 0; w.day += 7; run('week', w); } return us.env.ap; };
  const a = at(0), b = at(-10), c = at(-25); assert.ok(b < a - 8 && c < b - 5, `${a} ${b} ${c}`); assert.ok((a - b) / 20 > (b - c) / 30, 'az első pontok többet számítanak'); assert.ok(c > 12);
});

test('ellenzéki Szenátusnál a bírójelölt közelebb áll a középhez; a szélső jelöltet ritkábban erősítik meg; tisztségben lévő személy iránya nem írható', () => {
  const { w, us } = world(), by = us.fed.pres.p, opp = by === A ? B : A, P = us.par.find((p) => p.id === by)!, O = us.par.find((p) => p.id === opp)!, mid = P.pos.map((x, a) => (x + O.pos[a]) / 2);
  // a két kamara az ellenzéké (csak a szavazás próbájához)
  us.fed.sen.forEach((s, i) => { if (i < 45) s.p = by; else s.p = opp; }); us.sv++; us.fed.ctl.s = [opp]; us.x!.scotus!.nm = {};
  isolate(['congress']); const ok = { near: 0, far: 0 }, N = 16; w.day += 40;
  for (const kind of ['near', 'far'] as const) for (let k = 0; k < N; k++) {
    const x = structuredClone(w); x.day += 3 * k; const u = x.us!, p = create(x, { st: 5, party: by, key: `J:3@${kind}${k}`, cu: P.cur[0].id })!; lean4(x, p.id, kind === 'near' ? mid : P.pos, 1); assert.ok(isFict(p.id));
    assert.ok(dist(ownPos(person(u, p.id)!), kind === 'near' ? mid : P.pos) < 0.02); const m = propose(x, { k: 'nom', ch: 'S', t: 'legfelsőbb bírósági jelölés megerősítése', by, wt: 0.8, why: ['a hely 30 napja betöltetlen'], nom: { p: p.id, of: 'J:3' } })!;
    for (let d = 0; d < 260 && measure(u, m.id)?.res === undefined; d++) { x.day++; run('day', x); if (x.day % 7 === 0) run('week', x); } if (measure(u, m.id)!.res === 'ok') ok[kind]++;
  }
  assert.ok(ok.near > ok.far + 2, `középen: ${ok.near}/${N}, a párt programjánál: ${ok.far}/${N}`); assert.ok(ok.near >= 3 && ok.near < N);
  const q = create(w, { st: 5, party: by, key: 'J:3@ülő' })!; q.of = 'J:3'; assert.throws(() => lean4(w, q.id, mid, 0.5), /tisztséget nem viselt/);
});

test('újraszámlálás után az összesítés minden része követi a végeredményt: helyek, az elnök pártjának mérlege, induló és újraválasztott hivatalban lévők', () => {
  const go = (ran: boolean): UsState => {
    const { w, us } = world(), x = us.x!['elect-federal']!; w.day += 400; us.el.hist.push({ d: w.day - 20, y: 2028, k: 'mid', h: { [A]: 218, [B]: 217 }, s: { [A]: 50, [B]: 50 }, inc: [10, 9, 0, 0], fl: [3, 0, 0, 0] }); x.ml = { y: 2028, p: B, d: -5 };
    x.wait = { 'H:AL-1': ran ? [A, B, 1] : [A, B] }; us.el.res.push({ d: w.day, of: 'H:AL-1', lv: 'F', st: stOf('AL'), w: 'f1', wp: B, sh: [[B, 0.501], [A, 0.499]], m: 0.002, to: 0.4, inc: 'w', why: ['próba 1'] }); isolate(['elect-federal']); run('elected', w, 'H:AL-1'); isolate(null); return us;
  };
  const a = go(true), c = a.el.hist.at(-1)!; assert.deepEqual(c.h, { [A]: 217, [B]: 218 }); assert.equal(midtermLoss(a), -4); assert.deepEqual(c.inc!.slice(0, 2), [10, 10]); assert.equal(c.fl![0], 2); assert.equal(a.x!['elect-federal']!.wait, undefined);
  assert.deepEqual(go(false).el.hist.at(-1)!.inc!.slice(0, 2), [11, 10], 'az eldöntésig kinevezett jelölt hivatalban lévőként is számít');
});

/** A tisztségváltozás értesítésekor az érintett személy már elhunytként vagy visszavonultként áll-e (`check`: a sorban utolsó, itt nem működő modul nevén). */
const SEEN: (boolean | undefined)[] = []; let WATCH = ''; on('seated', 'check', (w, key) => { if (key === 'G:DC' && WATCH) { const p = person(w.us!, WATCH)!; SEEN.push(p.dead !== undefined || p.out !== undefined); } });
test('halál és visszavonulás: a megüresedés értesítésekor a távozó már nem jelölhető, így az azonnal betöltött hely nem kerül vissza hozzá', () => {
  for (const leave of [die, (w: World, id: string): void => retire(w, id, ['próba 1'])]) {
    const { w, us } = world(), r = create(w, { st: stOf('DC'), party: A, key: 'SU:DC-1@próba', fame: 1, q: 1 })!; us.st[stOf('DC')].off.G = { h: '', p: '', since: w.day }; us.sv++; seat(w, 'G:DC', r.id, A, { by: 'app', why: ['próba: 1 hely'] });
    SEEN.length = 0; WATCH = r.id; leave(w, r.id); WATCH = ''; assert.ok(SEEN.length > 0 && SEEN.every(Boolean), SEEN.join()); assert.notEqual(holder(us, 'G:DC')!.h, r.id); assert.deepEqual(validate(w).filter((e) => e.startsWith('people:dead')), []);
  }
});

test('a mechanizmusok után az állapot hibátlan marad', () => { const { w } = world(); run('year', w); assert.deepEqual(validate(w), []); });
