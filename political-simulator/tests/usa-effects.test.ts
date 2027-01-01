/**
 * Az amerikai intézmények hatása egymásra és a választásokra: minden próba két azonos világot hasonlít össze, amelyek egyetlen beavatkozásban térnek el, vagy a folyamat két végpontját egy hosszabb futásban.
 * A beavatkozás a modulok nyilvános függvényein vagy a kezdőállapot megszerkesztésén át történik, a hatást mindig a nyilvános állapotból olvassuk (szakpolitika, mérleg, megítélés, eredmények, tisztségek).
 *
 * Sorrend: törvény → tagállami mozgástér és választói válasz; leállás; bírósági ítélet; bírósági többség; tagállami irányítás; tagállami költségvetés → önkormányzatok; népszámlálás → helyek, elektorok, körzetek;
 * alkotmánymódosítás és szabályváltozás → az eredmény számítása; új tagállam; választás → többség, vezetés, napirend; pályafutás a szintek között.
 */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, usDay, usMonth, validate } from '../src/usa/index.ts';
import { isolate, run, type Mod } from '../src/usa/hooks.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { DOMAINS, type UsAmendment, type UsMeasure, type UsPerson, type UsState } from '../src/usa/types.ts';
import { isReal } from '../src/usa/log.ts';
import { OF, kindOf, stOf } from '../src/usa/office.ts';
import { A64 } from '../src/usa/util.ts';
import { chOf, cityFin } from '../src/usa/cols.ts';
import { electionDay, fedRule, setRule, stRule } from '../src/usa/rules.ts';
import { holder } from '../src/usa/seats.ts';
import { create } from '../src/usa/people.ts';
import { statePos } from '../src/usa/parties.ts';
import { DOMAIN_AXES, approval, nudge } from '../src/usa/voters.ts';
import { college, cycleOf } from '../src/usa/elect-federal.ts';
import { applyPolicy, inShutdown, measure, propose, publicPos, shutdownDays, type Proposal } from '../src/usa/congress.ts';
import { judge, petition, rulingOf } from '../src/usa/scotus.ts';
import * as S from '../src/usa/states.ts';
import { countySummary } from '../src/usa/local.ts';
import { power, room } from '../src/usa/federalism.ts';
import { shareSeats } from '../src/usa/census.ts';
import * as E from '../src/usa/evolution.ts';
import { placeCol } from '../src/usa/data.ts';

setStrict(true); afterEach(() => isolate(null));
const A = 'USA-0', B = 'USA-1', P2 = [A, B] as const, GUNS = DOMAINS.indexOf('guns'), HEALTH = DOMAINS.indexOf('health');
const copy = (s: string): World => JSON.parse(s) as World, mean = (a: readonly number[]): number => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const on1 = (p: readonly number[], d: number): number => DOMAIN_AXES[d].reduce((s, x, i) => s + x * p[i], 0), other = (p: string): string => (p === A ? B : A);

// ---------------------------------------------------------------- a közös hosszú futás és pillanatképei
/** Egyetlen hat éves teljes futás; a próbák ennek a pillanatképeiből ágaznak el, így az összehasonlított világok az elágazás napjáig azonosak. */
const STOPS = { start: 0, y30: dayOf(2030, 8, 15), y31: dayOf(2031, 12, 1), eve: electionDay(2032) - 1, end: dayOf(2033, 3, 10) } as const;
const SNAP: Partial<Record<keyof typeof STOPS, string>> = {}; let CUR: World | null = null;
/** Magasabb tisztségért induló kitalált jelöltek, akiket korábban alacsonyabb szinten választottak meg: [személy, korábbi tisztség, megpályázott tisztség]. */
const LADDER = new Map<string, [string, string, string]>();
function snap(k: keyof typeof STOPS): string {
  if (!CUR) { CUR = newGame({ seed: 'usa-effects', mode: 'observer', country: 'HUN' }); initUs(CUR); SNAP.start = JSON.stringify(CUR); }
  for (const s of ['y30', 'y31', 'eve', 'end'] as const) { if (SNAP[k] !== undefined) break; if (SNAP[s] !== undefined) continue; to(CUR, STOPS[s], (w) => { if (ymd(w.day).d === 5) climbers(w); }); SNAP[s] = JSON.stringify(CUR); } return SNAP[k]!;
}
const at = (k: keyof typeof STOPS): World => copy(snap(k));
function to(w: World, day: number, each?: (w: World) => void): void { while (w.day < day) { labStep(w); each?.(w); } }
/** A tisztségek szintje a pályán: városvezetés → tagállami tisztség vagy képviselőházi hely → kormányzó vagy szenátor → elnök. */
const LEVEL: Partial<Record<string, number>> = { CC: 0, CB: 0, SB: 0, M: 1, CE: 1, SU: 1, SL: 1, LG: 2, AG: 2, SS: 2, H: 2, G: 3, S: 3, P: 4 };
function climbers(w: World): void {
  const us = w.us!, look = (pid: string, of: string): void => { const p = us.ppl.a[pid]; if (!p) return; for (const s of p.car) { const a = LEVEL[kindOf(s[2])], b = LEVEL[kindOf(of)]; if ('ER'.includes(s[1]) && a !== undefined && b !== undefined && a < b) LADDER.set(pid + of, [pid, s[2], of]); } };
  for (const r of us.el.races) for (const c of r.c) look(c.p, r.of); for (const n of us.el.nom) for (const c of n.c) look(c.p, 'P');
}

// ---------------------------------------------------------------- szerkesztett világok
const pos = (v: readonly number[]): string => v.map((x) => A64[Math.max(0, Math.min(63, Math.round(x * 63)))]).join('');
function fake(us: UsState, id: string, of: string, party: string, cu: number, st: number): UsPerson {
  const P = us.par.find((p) => p.id === party)!, c = P.cur[cu % P.cur.length], p: UsPerson = { id, n: 'Próba Személy', sx: 0, b: 1975, g: 'g'.repeat(7) + pos(c.pos) + 'ggg', st, p: party, cu: c.id, of, since: us.d0, car: [], fame: 0.3, q: 0 }; us.ppl.a[id] = p; return p;
}
/** Csupa kitalált tagú Kongresszus és elnök a kezdőnapon: `h`, `s` az A párt helyeinek száma. A napirend nem indít új ügyet, így csak a próba javaslata fut. */
function made(o: { h: number; s: number; pres: 0 | 1 }, mods: readonly Mod[], seed = ''): World {
  const w = at('start'), us = w.us!, f = us.fed; isolate(mods); if (seed) us.seed = seed; us.nx = []; us.el.cal = us.el.cal.filter((c) => c[1] === 'fund' || c[1] === 'debt');
  f.hou.forEach((s, i) => { const of = OF.house(s.st, s.d), p = P2[(i * 271) % 435 < o.h ? 0 : 1]; s.h = fake(us, 'f9' + of, of, p, i, s.st).id; s.p = p; delete s.vac; delete s.doc; });
  f.sen.forEach((s, i) => { const of = OF.sen(s.st, s.cl), p = P2[(i * 37) % 100 < o.s ? 0 : 1]; s.h = fake(us, 'f9' + of, of, p, i, s.st).id; s.p = p; delete s.vac; delete s.doc; });
  const pr = P2[o.pres]; f.pres = { h: fake(us, 'f9P', 'P', pr, 1, 1).id, p: pr, since: w.day }; f.vp = { h: fake(us, 'f9VP', 'VP', pr, 1, 1).id, p: pr, since: w.day };
  us.sv++; run('seated', w, 'B:cong'); us.x!.congress!.cd = us.x!.congress!.cd.map(() => 1e9); return w;
}
const step = (w: World, n = 1): void => { for (let i = 0; i < n; i++) { w.day++; if (ymd(w.day).d === 1) usMonth(w); usDay(w); } };
function finish(w: World, m: UsMeasure): UsMeasure { for (let i = 0; i < 500; i++) { const x = measure(w.us!, m.id)!; if (x.st === 'done') return x; step(w); } throw new Error('az ügy nem zárult le'); }
/** A Kongresszus elé került intézményi ügy lezárása elfogadással (a szavazás maga a congress.ts próbája). */
function accept(w: World, m: UsMeasure): void { const f = w.us!.fed; f.msr = f.msr.filter((x) => x !== m); m.st = 'done'; m.res = 'ok'; m.d1 = w.day; f.done.push(m); run('law', w, m.id); }
/** Tagállami kormányzás megadott pártállással. */
function setGov(us: UsState, i: number, p: string, share = 0.62): void { const u = us.st[i]; u.off.G.p = p; for (const c of u.leg) { const n = Math.round(share * c.n); c.ctl = [p]; c.m = { [chOf(us, p)]: n, [chOf(us, other(p))]: c.n - n }; } u.tri = p; }
/** Csak a megadott modulok havi és éves lépése (a választások és a naptári tételek nélkül). */
function months(w: World, n: number, mods: readonly Mod[]): void { isolate(mods); try { for (let i = 0; i < n; i++) { const t = ymd(w.day); w.day = t.m === 12 ? dayOf(t.y + 1, 1, 1) : dayOf(t.y, t.m + 1, 1); run('month', w); w.us!.at.m = w.day; if (ymd(w.day).m === 1) run('year', w); } } finally { isolate(null); } }
const errs = (w: World, k: RegExp): string[] => validate(w).filter((x) => k.test(x));

// ================================================================ szövetségi szint
test('egy elfogadott törvény átírja a szövetségi szakpolitikát, szűkíti a tagállamok mozgásterét, és a közvéleményen túllépve rontja az elnöki hivatal megítélését', () => {
  const go = (pass: boolean): World => { const w = made({ h: 300, s: 70, pres: 0 }, ['congress', 'federalism', 'states', 'voters', 'check']), us = w.us!; us.fed.pol[HEALTH] = Math.min(0.5, publicPos(us, HEALTH)); us.x!.federalism!.pol[HEALTH] = us.fed.pol[HEALTH]; const p: Proposal = { k: 'law', t: 'próbajavaslat', by: A, ch: 'H', dom: HEALTH, to: us.fed.pol[HEALTH] - 0.12, wt: 0.8, why: ['a próba indoka 1'] }; const m = propose(w, p)!; if (pass) assert.equal(finish(w, m).res, 'law'); else { us.fed.msr = []; } return w; };
  const w = go(true), v = go(false), a = w.us!, b = v.us!, tx = stOf('TX'); isolate(['congress', 'federalism', 'states', 'voters', 'check']); while (v.day < w.day) step(v);
  assert.ok(a.fed.pol[HEALTH] < b.fed.pol[HEALTH] - 0.05, `szakpolitika: ${b.fed.pol[HEALTH]} → ${a.fed.pol[HEALTH]}`); assert.ok(power(a, HEALTH) > power(b, HEALTH) + 0.005, 'a szövetségi szabályozás bővült');
  for (const st of [tx, stOf('CA')]) assert.ok(room(a, st, HEALTH) < room(b, st, HEALTH) - 0.003, `mozgástér: ${room(b, st, HEALTH)} → ${room(a, st, HEALTH)}`); assert.ok(approval(a) < approval(b) - 0.5, `megítélés: ${approval(b)} → ${approval(a)}`);
  const e = a.log.e.filter((x) => x.k === 'law' && x.fx?.some((f) => f.includes('ellenhatás'))); assert.ok(e.length && e.every((x) => x.why.length > 0));
});

test('a túllövés a következő választáson a kormányzó pártnak árt, a törvény nélküli világhoz képest', (t) => {
  const v = at('y31'), w = at('y30'), us = w.us!, p = us.fed.pres.p, s = p === A ? -1 : 1; let n = 0; // `v`: ugyanaz a világ a beavatkozás nélkül, a közös futás későbbi pontján
  for (let d = 0; d < DOMAINS.length && n < 4; d++) { const q = us.fed.pol[d]; if (s * (q - publicPos(us, d)) < -0.02) continue; n++; applyPolicy(w, d, q + 0.13 * s, 'law', ['próba 1']); } assert.ok(n >= 3); const ap = approval(us);
  to(w, electionDay(2030) + 1); const x = cycleOf(us, 2030)!, y = cycleOf(v.us!, 2030)!, share = (c: typeof x): number => c.hv![p] / (c.hv![A] + c.hv![B]);
  t.diagnostic(`megítélés az elágazáskor ${ap}; országos arány ${share(y).toFixed(4)} → ${share(x).toFixed(4)}, helyek ${y.h![p]} → ${x.h![p]}`); assert.ok(share(x) < share(y) - 0.003); assert.ok(x.h![p] < y.h![p]);
});

test('a leállás a felelősnek tartott oldalnak árt, és engedménnyel, rendes szavazással ér véget', () => {
  let long = 0; for (let i = 0; i < 10 && long < 2; i++) {
    const go = (shut: boolean): World => { const w = made({ h: 225, s: 53, pres: 0 }, ['congress', 'voters', 'check'], 'le' + i), us = w.us!, X = us.x!.congress!; us.fed.msr = []; X.next = 0; us.el.cal = us.el.cal.filter((c) => c[1] !== 'fund'); us.fed.bud.until = w.day + (shut ? 0 : 300); X.fight = shut ? { [i % 2 ? B : A]: 1.6 } : {}; if (shut) run('due:fund', w, '2027'); return w; };
    const w = go(true), v = go(false), us = w.us!; assert.ok(inShutdown(us)); const blame = us.fed.bud.shut!.blame, from = us.fed.bud.shut!.from, d0 = shutdownDays(us, 2027); let n = 0; while (inShutdown(us) && n++ < 400) step(w);
    assert.ok(n < 400, 'véget ér'); assert.equal(shutdownDays(us, 2027) - d0, w.day - from); const L = us.log.e.filter((e) => e.k === 'shutdown'); assert.ok(L.some((e) => e.t.startsWith('Engedmény') && e.why.length > 0)); assert.ok(us.fed.done.some((m) => m.k === 'cr' && m.res === 'law' && m.v!.hf && m.v!.sf));
    if (w.day - from < 8) continue; long++; while (v.day < w.day) step(v); assert.ok(!inShutdown(v.us!));
    const pres = approval(v.us!) - approval(us), opp = v.us!.env.p[B] - us.env.p[B]; assert.ok(pres > 0 && opp > 0, `az elnök hivatala ${pres}, az ellenzék ${opp}`); LOSS.push([blame, pres / (w.day - from), opp / (w.day - from)]);
  } assert.ok(long >= 2, 'legalább két, egy hétnél hosszabb leállás');
  // amelyik oldalt inkább okolják, arányosan nagyobb veszteséget visel: a felelősség mutatója −1 (elnök) … +1 (ellenzék)
  LOSS.sort((a, b) => a[0] - b[0]); const [p, q] = [LOSS[0], LOSS.at(-1)!]; assert.ok(p[0] < q[0] - 0.1, JSON.stringify(LOSS)); assert.ok(p[1] / p[2] > q[1] / q[2], JSON.stringify(LOSS));
});
const LOSS: [number, number, number][] = [];

// ================================================================ a Legfelsőbb Bíróság
const COURT: Mod[] = ['scotus', 'congress', 'states', 'federalism', 'evolution', 'check'];
/** Egy ügy felvétele és eldöntése húsz nappal később, a rendes naptári úton. */
function decide(w: World, c: Parameters<typeof petition>[1]): string { const us = w.us!, q = petition(w, { ...c, due: w.day + 20 })!; assert.ok(q); w.day += 20; us.el.cal = us.el.cal.filter((e) => e[2] !== 'c:' + q.id); isolate(COURT); try { run('due:scterm', w, 'c:' + q.id); } finally { isolate(null); } return q.id; }

test('az ítélet a szakpolitikát és a szövetségi–tagállami mérleget is mozdítja: tagállami szabálynál és szövetségi törvénynél, helyt adó és elutasító döntésnél', () => {
  const tx = stOf('TX'), seen = new Set<string>();
  for (let i = 0; i < 60 && seen.size < 4; i++) for (const lv of ['st', 'us'] as const) {
    const w = at('start'), us = w.us!; us.seed = 'it' + i; us.st[tx].pol[GUNS] = 0.92; const F = us.fed.pol[GUNS], p0 = us.st[tx].pol[GUNS], pw = power(us, GUNS), rm = room(us, tx, GUNS);
    const id = decide(w, lv === 'st' ? { k: 'rights', t: 'próbaügy', from: 'TX', dom: GUNS, dir: -1, ref: `st:TX:${GUNS}`, why: ['próba 1'] } : { k: 'reg', t: 'próbaügy', from: 'US', dom: GUNS, dir: -1, ref: `m:x1:${F - 0.1}`, why: ['próba 1'] }), R = rulingOf(us, id)!; seen.add(lv + R.out);
    if (lv === 'st' && R.out > 0) { assert.ok(us.st[tx].pol[GUNS] < p0 - 0.03 && us.st[tx].pol[GUNS] >= F - 1e-9); assert.equal(us.fed.pol[GUNS], F); assert.ok(power(us, GUNS) > pw && room(us, tx, GUNS) < rm); }
    if (lv === 'st' && R.out < 0) { assert.equal(us.st[tx].pol[GUNS], p0); assert.ok(power(us, GUNS) < pw && room(us, tx, GUNS) > rm); }
    if (lv === 'us' && R.out > 0) { assert.ok(us.fed.pol[GUNS] < F - 0.05); assert.equal(us.st[tx].pol[GUNS], p0); assert.ok(power(us, GUNS) < pw); }
    if (lv === 'us' && R.out < 0) { assert.equal(us.fed.pol[GUNS], F); assert.ok(power(us, GUNS) > pw); }
    assert.ok(us.log.e.some((e) => e.k === 'court.dec' && e.d === w.day && e.why.length >= 2)); assert.deepEqual(errs(w, /^(scotus|states|federalism|congress|core:json)/), []);
  } assert.deepEqual([...seen].sort(), ['st-1', 'st1', 'us-1', 'us1']);
});

test('új bírósági többség ugyanabban az ügyben más kimenetet és más tagállami szakpolitikát ad', (t) => {
  const plant = (w: World, nB: number): void => { const us = w.us!; us.fed.sc.j = []; for (let i = 0; i < 9; i++) { const by = i < nB ? B : A, p = create(w, { st: 4, party: by, b: 1980, key: `J:${i}@próba` })!; p.of = 'J:' + i; p.since = w.day - 900; us.fed.sc.j.push({ h: p.id, by, since: w.day - 900, ...(i ? {} : { cj: 1 as const }) }); } us.sv++; };
  const ca = stOf('CA'), W = [6, 3].map((n) => { const w = at('start'); plant(w, n); w.us!.st[ca].pol[GUNS] = 0.12; return w; }); let grant = [0, 0], flip = 0, wrong = 0; const n = 300;
  const c = { k: 'rights' as const, t: 'próbaügy', from: 'CA', dom: GUNS, dir: 1, ref: `st:CA:${GUNS}`, why: ['próba 1'] };
  for (let i = 0; i < n; i++) { const o = W.map((w) => judge(w, { ...c, id: 'p' + i, d0: w.day, due: w.day }).out); grant = grant.map((g, k) => g + (o[k] > 0 ? 1 : 0)); if (o[0] !== o[1]) { flip++; if (o[0] < o[1]) wrong++; } }
  t.diagnostic(`helyt adott: 6–3 a B párt kinevezettjeivel ${grant[0]}/${n}, 3–6 ${grant[1]}/${n}; eltérő kimenet ${flip}, ebből a várttal ellentétes ${wrong}`); assert.ok(grant[0] > grant[1] + 0.1 * n); assert.ok(wrong < 0.25 * flip);
  // a teljes út egy olyan magon, ahol a két testület eltérően dönt: a szigorú tagállami szabály csak az egyik világban lazul
  let done = 0; for (let i = 0; i < 40 && !done; i++) { const X = W.map((w) => { const v = copy(JSON.stringify(w)); v.us!.seed = 'tö' + i; return { v, id: decide(v, c) }; }), R = X.map(({ v, id }) => rulingOf(v.us!, id)!); if (R[0].out <= R[1].out) continue; done++; assert.ok(X[0].v.us!.st[ca].pol[GUNS] > 0.15); assert.equal(X[1].v.us!.st[ca].pol[GUNS], 0.12); assert.ok(power(X[0].v.us!, GUNS) > power(X[1].v.us!, GUNS)); } assert.equal(done, 1);
});

// ================================================================ tagállami és helyi szint
const STATE: Mod[] = ['rules', 'states', 'federalism'];
test('a tagállami kormányzás a saját pártszervezet programja felé viszi a szakpolitikát, és az azonos pártú tagállamok közös kiindulópontból is szétválnak', () => {
  const pa = stOf('PA'), far = (us: UsState, i: number, p: string): number => mean(DOMAINS.map((_, d) => Math.abs(us.st[i].pol[d] - on1(statePos(us, i, p), d))));
  const go = (p: string): UsState => { const w = at('start'); setGov(w.us!, pa, p); months(w, 72, STATE); return w.us!; }, a = go(A), b = go(B), s = at('start').us!;
  assert.ok(far(a, pa, A) < 0.75 * far(s, pa, A), `${far(s, pa, A)} → ${far(a, pa, A)}`); assert.ok(far(b, pa, B) < 0.75 * far(s, pa, B), `${far(s, pa, B)} → ${far(b, pa, B)}`); assert.ok(far(a, pa, A) < far(b, pa, A) && far(b, pa, B) < far(a, pa, B)); assert.ok(S.policyDist({ ...a, st: [a.st[pa], b.st[pa]] } as UsState, 0, 1) > 0.05);
  // tíz, a B párt által vezetett tagállam azonos szakpolitikából indul; a saját szervezetük és választóik tartják őket külön pályán
  const w = at('start'), us = w.us!, T = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state' && us.st[i].tri === B).slice(0, 10); assert.equal(T.length, 10); for (const i of T) us.st[i].pol = us.st[T[0]].pol.slice(); months(w, 96, STATE);
  const D: number[] = []; for (const i of T) { assert.equal(us.st[i].tri, B); for (const j of T) if (i < j) D.push(S.policyDist(us, i, j)); } assert.ok(mean(D) > 0.015 && Math.max(...D) > 0.03, `átlagos távolság ${mean(D)}, legnagyobb ${Math.max(...D)}`); assert.deepEqual(errs(w, /^states/), []);
});

test('a tagállami költségvetés megszorítása csökkenti a helyi támogatást, és rontja a megyék és a városok költségvetési helyzetét', (t) => {
  const T = ['OH', 'WI', 'GA', 'NC', 'MN', 'CA', 'TX', 'PA'].map(stOf), rest = ['MI', 'IL', 'FL', 'VA', 'NY', 'IN', 'WA', 'MO'].map(stOf);
  // a próbavilágban a tartalék elfogyott és az adóbevétel negyedével esett; a gazdaság pályája a két világban azonos
  const go = (hit: boolean): UsState => { const w = at('start'), us = w.us!; if (hit) for (const i of T) { const b = us.st[i].bud; b.res = 0; b.tax = b.tax.map((x) => 0.75 * x); } months(w, 30, ['rules', 'states', 'local']); assert.deepEqual(errs(w, /^(states|local)/), []); return us; };
  const a = go(true), b = go(false), city = (us: UsState, L: number[]): number => { const st = placeCol('st'); return mean(us.loc.city.map((c, i) => (L.includes(st[i]) ? cityFin(c).bal : NaN)).filter((x) => x === x)); }, fis = (us: UsState, L: number[]): number => mean(L.map((i) => countySummary(us, i).fis)), exp = (us: UsState, L: number[]): number => mean(L.map((i) => us.st[i].bud.exp));
  t.diagnostic(`kiadás ${exp(b, T).toFixed(4)} → ${exp(a, T).toFixed(4)}; megyék ${fis(b, T).toFixed(3)} → ${fis(a, T).toFixed(3)} (a többi tagállamban ${fis(b, rest).toFixed(3)} → ${fis(a, rest).toFixed(3)}); városok ${city(b, T).toFixed(4)} → ${city(a, T).toFixed(4)}`);
  assert.ok(exp(a, T) < 0.97 * exp(b, T)); assert.ok(fis(a, T) < fis(b, T) - 0.01); assert.ok(city(a, T) < city(b, T)); assert.ok(Math.abs(fis(a, rest) - fis(b, rest)) < 0.5 * (fis(b, T) - fis(a, T)));
});

// ================================================================ népszámlálás, elektorok, körzetek
test('a népszámlálás átrendezi a képviselői helyeket, az elektorokat és a következő választás körzeteit', () => {
  const s = at('start').us!, w = at('end'), us = w.us!, e = us.el.ec!, base = us.st.map((_, i) => s.st[i].hs), now = us.st.map((u) => u.hs), S1 = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state'); assert.equal(us.geo.cen, 2030); assert.equal(s.geo.cen, 2020);
  const up = S1.filter((i) => now[i] > base[i]), down = S1.filter((i) => now[i] < base[i]); assert.ok(up.length >= 2 && down.length >= 2); assert.equal(now.reduce((a, b) => a + b, 0), 435); for (const i of S1) assert.equal(us.st[i].ev, now[i] + 2);
  // az új elosztás a mért népességből következik: a nyertesek gyorsabban nőttek
  const g = (L: number[]): number => mean(L.map((i) => us.geo.cp[i] / s.geo.cp[i])); assert.ok(g(up) > g(down)); assert.equal(us.geo.cd.base, 0); assert.equal(us.geo.cd.y, 2032); for (const i of S1) assert.equal(us.geo.cd.n[i], now[i]);
  for (const i of up) { const of = OF.house(i, now[i]); assert.ok(!holder(s, of), of + ' korábban nem létezett'); assert.ok(holder(us, of)); } for (const i of down) assert.equal(holder(us, OF.house(i, base[i])), null);
  // a 2032-es elektori összesítés az új számokkal jön ki, a régiekkel nem
  assert.equal(e.y, 2032); const sum = (ev: (i: number) => number): Record<string, number> => { const o: Record<string, number> = {}; e.stv.forEach(([p], i) => { if (!p) return; const q = e.sev?.[i]; if (q) for (const k of Object.keys(q)) o[k] = (o[k] ?? 0) + q[k]; else o[p] = (o[p] ?? 0) + ev(i); }); return o; }, c = cycleOf(us, 2032)!; 
  // a tagállama eredményétől eltérő elektor (a modell ritka, törvényes eseménye) nem kerül egyik párthoz sem: a hiányuk megegyezik a naplózott számukkal
  const dev = Number(/szavazásán (\d+) elektor/.exec(us.log.e.filter((x) => x.d >= electionDay(2032)).map((x) => x.t).join(' '))?.[1] ?? 0), want = sum((i) => (us.st[i].k === 'state' ? now[i] + 2 : us.st[i].ev)); assert.equal(Object.values(c.ev!).reduce((a, b) => a + b, 0), 538 - dev);
  assert.equal(Object.values(want).reduce((a, b) => a + b, 0), 538); let off = 0; for (const p of Object.keys(want)) { assert.ok(want[p] >= (c.ev![p] ?? 0)); off += want[p] - (c.ev![p] ?? 0); } assert.equal(off, dev); assert.notDeepEqual(sum((i) => s.st[i].ev), c.ev);
});

// ================================================================ alkotmányos és intézményi változás
/** A választás előestéjén kialakított helyzet, amelyben az országos szavazás és az elektori szám győztese eltér: a B párt sok tagállamban kevéssel, az A párt néhány nagyban nagyon vezet. */
/**
 * A megépített helyzet: az egyik nagy tömb (`pack`) szavazói hét nagy tagállamba tömörülnek (ott nagy előnye van), a többi tagállamban kis hátrányba kerül (`small`), ezért országosan több szavazatot,
 * de kevesebb elektort szerezhet. A tagállami eltérések a két tömb országos eltolásának különbségét is kiegyenlítik.
 */
function split(w: World, pack: string, small: number): void { const us = w.us!, T = us.env.top, sg = pack === T[0] ? 1 : -1, nat = (us.env.p[T[0]] ?? 0) - (us.env.p[T[1]] ?? 0), big = ['CA', 'NY', 'IL', 'MA', 'MD', 'NJ', 'WA'].map(stOf); us.st.forEach((_, i) => { if (i < 51) nudge(w, { st: i, p: { [T[0]]: sg * (big.includes(i) ? 1.5 : small) - nat - us.env.st[i] } }); }); }
const best = (o: Record<string, number>): string => Object.keys(o).sort((a, b) => o[b] - o[a])[0];

test('elfogadott alkotmánymódosítás után az országos szavazás dönt; ugyanabban a helyzetben a mai rend szerint a másik jelölt nyer', (t) => {
  const v = at('eve'), w = at('y31'), us = w.us!; assert.equal(fedRule(w, 'ec.mode'), 'college'); const a = E.startAmendment(w, 'npv', 'congress', A, ['próba 1']) as UsAmendment; assert.ok(a); accept(w, us.fed.msr.find((m) => m.k === 'amend' && m.ref === a.id)!); assert.equal(a.stg, 'rat'); assert.equal(fedRule(w, 'ec.mode'), 'college', 'a javaslat önmagában nem hatályos');
  a.rat = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state').slice(0, E.statesNeeded(w, 'ratify')); a.rej = []; us.el.cal = us.el.cal.filter((c) => c[2] !== a.id); run('due:rat', w, a.id); assert.equal(a.stg, 'ok'); assert.equal(fedRule(w, 'ec.mode'), 'npv');
  // Hogy melyik tömb tömörítésével és mekkora hátránnyal válik szét a szavazatok és az elektorok többsége, az a jelöltek erejétől és a hangulattól is függ (azok pedig a világ pályájától): a próba a mai rend
  // világán néhány beállítást kipróbál, és azt használja, amelyikkel a helyzet létrejön (korábban egyetlen rögzített beállítás állt itt, amely egy másik pályán már nem adott szétválást).
  const vote = (x: World, pack: string, small: number): void => { split(x, pack, small); to(x, electionDay(2032)); for (let i = 0; i < 90 && x.us!.el.ec!.stg !== 'done'; i++) labStep(x); };
  let cfg: [string, number] | null = null; for (const small of [-0.25, -0.1, -0.4, 0, 0.1]) { for (const p of P2) { const q = at('eve'); vote(q, p, small); const e = q.us!.el.ec!; if (best(e.pv) === p && best(e.ev) !== p) { cfg = [p, small]; break; } } if (cfg) break; }
  assert.ok(cfg, 'a szavazatok és az elektorok többsége egyik kipróbált beállítással sem válik szét'); const [X, small] = cfg!, Y = X === A ? B : A;
  to(w, STOPS.eve); for (const x of [v, w]) vote(x, X, small); const x = v.us!.el.ec!, y = us.el.ec!, cv = cycleOf(v.us!, 2032)!, cw = cycleOf(us, 2032)!;
  t.diagnostic(`tömörített tömb: ${X}, a többi tagállamban ${small}; mai rend: szavazatok ${JSON.stringify(x.pv)}, elektorok ${JSON.stringify(x.ev)}; módosítás után: szavazatok ${JSON.stringify(y.pv)}`); assert.equal(best(x.pv), X); assert.equal(best(x.ev), Y); assert.equal(x.win, Y); assert.equal(best(y.pv), X); assert.equal(y.win, X); assert.ok(cv.ev && !cw.ev);
});

test('egy tagállami szabályváltozás megváltoztatja az elektorok elosztását a következő választáson', () => {
  const ca = stOf('CA'), go = (d: boolean): World => { const w = at('eve'); if (d) setRule(w, ca, 'ec.alloc', 'd', ['próba 1']); to(w, electionDay(2032)); return w; }, w = go(true), v = go(false), x = w.us!.el.ec!, y = v.us!.el.ec!; assert.equal(stRule(v, ca, 'ec.alloc'), 'w'); assert.equal(y.sev?.[ca], undefined);
  const q = x.sev![ca]; assert.ok(q && Object.keys(q).length >= 2, 'megosztott elektorok'); assert.equal(Object.values(q).reduce((a, b) => a + b, 0), Object.values(y.ev).reduce((a, b) => a + b, 0) - 538 + w.us!.geo.nx!.cd.n[ca] + 2); assert.notDeepEqual(x.ev, y.ev); assert.deepEqual(x.pv, y.pv, 'a szavazatok azonosak, csak a számításuk más');
});

test('a felvett tagállam szenátorokat, képviselőt és elektorokat kap, és a helyeit választás tölti be', () => {
  const w = at('y30'), us = w.us!, pr = stOf('PR'), n0 = college(w).n, s0 = us.fed.sen.length; us.evo.adm = us.evo.adm.filter((a) => a.st !== pr); us.fed.msr = us.fed.msr.filter((m) => m.ref !== 'adm:PR'); us.el.cal = us.el.cal.filter((c) => !c[2].startsWith('adm:PR')); assert.ok(E.admit(w, pr, ['próba 1']));
  // a helyi népszavazás és a kongresszusi szavazás kimenete a próbában adott; innen minden a rendes úton megy
  const a = us.evo.adm.at(-1)!; a.stg = 'act'; a.yes = 0.56; us.el.cal = us.el.cal.filter((c) => c[2] !== 'adm:PR'); accept(w, propose(w, { k: 'admit', t: 'felvétel', by: A, ch: 'H', wt: 0.7, ref: 'adm:PR', why: ['próba 1'] })!); assert.equal(iso(a.due), '2031-01-03');
  to(w, a.due); assert.equal(us.st[pr].k, 'state'); assert.equal(us.fed.sen.length, s0 + 2); assert.equal(us.fed.hou.filter((s) => s.st === pr).length, 1); assert.equal(us.st[pr].ev, 3); assert.equal(college(w).n, n0 + 3); assert.ok(!us.fed.del.some((d) => d.st === pr)); assert.ok(shareSeats(w)[pr] >= 1);
  to(w, a.due + 420); for (const s of [...us.fed.sen, ...us.fed.hou]) if (s.st === pr) assert.ok(s.h && !isReal(s.h), 'betöltött hely'); assert.equal(us.geo.nx!.cd.n[pr], shareSeats(w)[pr], 'részt vesz a népszámlálás utáni elosztásban'); assert.deepEqual(errs(w, /^(evolution|seats|core:json)/), []);
});

// ================================================================ választás → intézmények
test('a választás eredménye megváltoztatja a kongresszusi többséget, a vezetést és a napirendet', (t) => {
  const go = (p: string): World => { const w = at('y30'); nudge(w, { p: { [p]: 0.4, [other(p)]: -0.4 }, half: 400 }); to(w, dayOf(2031, 12, 1)); return w; }, W = [go(A), go(B)]; // tizenegy hónap: megosztott kormányzásnál fél év alatt csak néhány javaslat születik
  const L = W.map((w, i) => { const us = w.us!, p = P2[i], c = cycleOf(us, 2030)!; assert.ok(c.h![p] > 218, `${p}: ${c.h![p]}`); assert.deepEqual(us.fed.ctl.h, [p]); const h = us.fed.hou.find((s) => s.h === us.fed.lead.spk); assert.ok(h, 'a házelnök a Ház tagja'); assert.equal(h.p, p); assert.equal(us.fed.lead.hmaj === us.fed.lead.hmin, false);
    // a napirend: az új Kongresszusban benyújtott jelentős javaslatok iránya a szövetségi szakpolitika akkori állásához képest
    const M = [...us.fed.msr, ...us.fed.done].filter((m) => (m.k === 'law' || m.k === 'recon') && m.d0 >= us.fed.cong.from && m.dom !== undefined), side = M.map((m) => m.side ?? Math.sign(m.to! - us.fed.pol[m.dom!])); return { by: M.filter((m) => m.by === p).length / Math.max(1, M.length), n: M.length, dir: mean(side) }; });
  t.diagnostic(JSON.stringify(L)); for (const x of L) assert.ok(x.n >= 2 && x.by >= 0.5, JSON.stringify(L)); assert.ok(L[0].dir < L[1].dir, 'az A párt többsége balra, a B párté jobbra visz: ' + JSON.stringify(L));
});

test('pályafutás a szintek között: helyi és tagállami választott tisztségből indulnak magasabb tisztségért, és a korábbi tisztségek az életútban maradnak', (t) => {
  snap('end'); const L = [...LADDER.values()], K = new Map<string, number>(); for (const [, a, b] of L) { const k = kindOf(a) + '→' + kindOf(b); K.set(k, (K.get(k) ?? 0) + 1); } t.diagnostic([...K].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
  const has = (from: string[], to: string[]): boolean => L.some(([, a, b]) => from.includes(kindOf(a)) && to.includes(kindOf(b))); assert.ok(has(['M'], ['G', 'S', 'H', 'LG', 'AG', 'SS']), 'polgármester tagállami vagy szövetségi tisztségért'); assert.ok(has(['G'], ['S', 'P']), 'kormányzó szövetségi tisztségért'); assert.ok(has(['SU', 'SL'], ['H', 'G', 'S']), 'tagállami törvényhozó');
  // a magasabb tisztséget elnyerők életútjában a korábbi megválasztás is szerepel, időrendben
  const us = at('end').us!; let n = 0; for (const p of Object.values(us.ppl.a)) { if (!p.of || LEVEL[kindOf(p.of)] === undefined) continue; const i = p.car.findIndex((s) => 'ER'.includes(s[1]) && (LEVEL[kindOf(s[2])] ?? 9) < LEVEL[kindOf(p.of!)]!), j = p.car.findIndex((s) => 'ERAS'.includes(s[1]) && s[2] === p.of); if (i >= 0 && j > i) { n++; assert.ok(!isReal(p.id)); } } assert.ok(n >= 5, `feljebb lépők hivatalban: ${n}`);
});

// HIBA (U/spec/w3b-faults.md, E1): race.ts `bring` a lappangó tisztségviselő tárolttá tételekor a megválasztását a szolgálat kezdőévének november 5-ére írja; a januárban vagy tavasszal kezdődő szolgálatnál
// ez a megválasztás valódi napja utáni, az év nagy részében jövőbeli dátum. A próba addig hibázik, amíg a hiba fennáll.
test('minden pályaállomás a bekövetkezése napján vagy előtte áll az életútban', () => {
  let bad = ''; const w = at('start'), us = w.us!; to(w, dayOf(2029, 8, 1), () => { if (ymd(w.day).d !== 1 || bad) return; for (const p of Object.values(us.ppl.a)) for (const s of p.car) if (s[0] > w.day) bad ||= `${iso(w.day)}: ${p.id} ${iso(s[0])} ${s[1]} ${s[2]}`; }); assert.equal(bad, '');
});
