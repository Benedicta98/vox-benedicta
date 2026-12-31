import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { AREAS, BOOST, DEEP_DOWN, IDLE, MOM_DAYS, RATE, SOFT, contest, reachDown, type ContestIn } from '../src/polity/contest.ts';
import { D, I, NI } from '../src/polity/dims.ts';
import { isElected, openUp, presidentialVote } from '../src/polity/regime.ts';
import { rngOf } from '../src/game/context.ts';
import { stepPolity } from '../src/polity/regime.ts';
import type { Country, World } from '../src/world/types.ts';

// Mechanizmustesztek a vitatott intézményi átalakításokhoz (src/polity/contest.ts). A világ nem lép: csak a nap megy előre harmincasával, és a modul kapja meg
// ugyanazt a szándékot és ugyanazokat az erőviszonyokat hónapról hónapra. Így a szabályok hatása önmagában látszik, nem egy-egy világ pályája.
type Ev = { d: number; k: string; t: string; why: string[]; fx: string[] };
const first = newGame({ seed: 'vita', mode: 'observer', country: 'DEU' });
const world = (): World => structuredClone(first);
const area = (a: number, per: number, b = new Array<number>(NI).fill(0)): number[] => { for (const k of AREAS[a].ks) b[k] = per; return b; };
const input = (base: number[], o: Partial<ContestIn> = {}): ContestIn => ({ base, names: 'Próba Párt', share: 0.6, power: 0.8, resist: 0.4, commit: 0.3, eu: 0, ...o });
function months(w: World, c: Country, o: ContestIn, n: number): { ev: Ev[]; mult: number[][]; extra: number[][]; reach: number[][]; /** a szakasz üteme a hónap elején */ pace: number[]; on: boolean[] } {
  const ev: Ev[] = [], mult: number[][] = [], extra: number[][] = [], reach: number[][] = [], pace: number[] = [], on: boolean[] = [];
  for (let i = 0; i < n; i++) { w.day += 30; const g0 = c.pol!.cg?.p ?? 1, n0 = ev.length, r = contest(w, c, o, (e) => ev.push({ ...e, d: w.day })); mult.push(r.mult); extra.push(r.extra); reach.push(r.reach);
    const last = ev.slice(n0).map((e) => e.k); pace.push(last.includes('stall') ? 0.5 * g0 : last.includes('drive-') ? 1 : g0); on.push(!!c.pol!.cg); }
  return { ev, mult, extra, reach, pace, on };
}
const areaOf = (e: Ev): number => AREAS.findIndex((A) => e.t.endsWith(A.down) || e.t.endsWith(A.up));
const count = (ev: Ev[], k: string): number => ev.filter((e) => e.k === k).length;

test('szándék és alkalom nélkül nem történik semmi: a mutatók csak szivárognak, esemény nincs', () => {
  const w = world(), c = w.countries.SWE, r = months(w, c, input(new Array<number>(NI).fill(0)), 240);
  assert.equal(r.ev.length, 0); assert.ok(r.mult.every((m) => m.every((x) => x === IDLE))); assert.ok(r.extra.every((m) => m.every((x) => x === 0)));
  assert.ok(!c.pol!.cg && !c.pol!.cb && !c.pol!.cm);
});

test('erős szándék, gyenge ellenállás: az átalakítás időről időre elindul, a területén felgyorsul, máshol nem; minden indulásnak számokkal megadott oka van', () => {
  const w = world(), c = w.countries.SWE, r = months(w, c, input(area(0, -0.003), { power: 1.2, resist: 0.1 }), 240);
  assert.ok(count(r.ev, 'drive-') >= 4, `indulások: ${count(r.ev, 'drive-')}`); assert.ok(r.ev.every((e) => e.k === 'drive-' || e.k === 'stall'));
  for (const e of r.ev.filter((x) => x.k === 'drive-')) { assert.ok(e.t.startsWith('Átalakítás') && e.t.endsWith(AREAS[0].down), e.t); assert.ok(e.why.length >= 3 && e.fx.length === 3, e.why.join(' | ')); assert.match(e.fx[1], /a többi területet is eléri: .+; .+; /);
    assert.match(e.why[0], /Próba Párt.*elkötelezettsége 30\/100/); assert.match(e.why[1], /mandátumaránya 60%/); assert.match(e.why[2], /ellenállás.*10\/100/); }
  r.on.forEach((run, i) => { assert.equal(r.mult[i][I.courts], run ? BOOST : IDLE); assert.equal(r.mult[i][I.checks], run ? BOOST : IDLE); assert.equal(r.mult[i][I.press], IDLE); assert.equal(r.mult[i][I.elect], IDLE); });
  const share = r.on.filter(Boolean).length / r.on.length; assert.ok(share > 0.3 && share < 0.9, `az idő ${Math.round(100 * share)}%-ában fut átalakítás`);
  assert.ok(r.extra.every((m) => m.every((x) => x === 0)), 'a szándékból fakadó átalakítás a szándékot gyorsítja, nem ad hozzá');
});

test('erős ellenállás: az átalakítás többnyire elbukik; a bukásnak ára van, és ugyanazon a területen évekig nincs új kísérlet', () => {
  const w = world(), c = w.countries.SWE, mood0 = c.lever.mood ?? 0, mob0 = c.pol!.mob, r = months(w, c, input(area(0, -0.003), { power: 0.2, resist: 0.85 }), 600);
  const stalls = r.ev.filter((e) => e.k === 'stall'), drives = count(r.ev, 'drive-');
  assert.ok(stalls.length >= 5 && stalls.length > 2 * drives, `elakadt ${stalls.length}, elindult ${drives}`);
  for (const e of stalls) { assert.ok(e.t.startsWith('Elakadt')); assert.ok(e.why.length >= 3); assert.match(e.why[e.why.length - 1], /ellenállása|uniós|mozgósítás|szűk többség/); assert.match(e.fx.join(' '), /évekig nem próbálkozik újra/); }
  r.ev.forEach((e, i) => { if (i && r.ev[i - 1].k === 'stall') assert.ok(e.d - r.ev[i - 1].d >= 24 * 30, `a bukás után ${e.d - r.ev[i - 1].d} nappal új kísérlet`); });
  assert.ok(c.pol!.mob > mob0 + 0.3, 'a mozgósítás erősödött'); assert.ok(Math.abs((c.lever.mood ?? 0) - (mood0 - 0.6 * stalls.length)) < 1e-9, 'a kormány megítélése minden bukással romlik');
});

test('a bukás csak azt a területet zárja le, ahol történt: máshol a kormány tovább próbálkozhat', () => {
  const w = world(), c = w.countries.SWE, r = months(w, c, input(area(1, -0.003, area(0, -0.003)), { power: 0.2, resist: 0.85 }), 600);
  let other = 0; r.ev.forEach((e, i) => { for (let j = i - 1; j >= 0; j--) { const p = r.ev[j]; if (e.d - p.d >= 24 * 30) break; if (p.k !== 'stall') continue;
    if (areaOf(p) === areaOf(e)) assert.fail('lezárt területen új kísérlet'); else other++; } });
  assert.ok(other >= 3, `más területen a lezárás ideje alatt indult kísérletek: ${other}`); assert.deepEqual([...new Set(r.ev.map(areaOf))].sort(), [0, 1]);
});

test('kormányváltáskor a futó átalakítás megszakad, a lezárások és a lendület az előző kormánnyal együtt megszűnnek', () => {
  const w = world(), c = w.countries.SWE, o = input(area(0, -0.003), { power: 1.2, resist: 0.1 }), P = c.pol!;
  for (let i = 0; i < 200 && !P.cg; i++) months(w, c, o, 1); assert.ok(P.cg && P.cg.gn === c.govNo);
  P.cb = { gn: c.govNo, u: { '1-': w.day + 9999 } }; P.cm = { gn: c.govNo, until: w.day + 9999 }; c.govNo++;
  months(w, c, input(new Array<number>(NI).fill(0)), 1); assert.ok(!P.cg && !P.cb && !P.cm);
});

test('a gyenge szándék ritkán vezet átalakításhoz, az erős gyakran', () => {
  const n = (per: number): number => { const w = world(), r = months(w, w.countries.SWE, input(area(0, per), { power: 1.2, resist: 0.1 }), 360); return r.ev.length; };
  const weak = n(-0.0002), strong = n(-0.003); assert.ok(weak >= 1 && weak <= 8 && strong >= 2 * weak, `gyenge ${weak}, erős ${strong}`);
});

test('helyreállítás: ami a kormány magatartásán múlik, reform nélkül is rendeződik; a szerkezeti reformot a többség hiánya megakaszthatja', () => {
  // a sajtó és a civil tér (a kormány magatartásán múlik): reform nélkül is teljes ütemben, reform alatt gyorsítva
  const w = world(), c = w.countries.SWE, r = months(w, c, input(area(1, 0.003), { share: 0.7 }), 240);
  assert.ok(SOFT.has(I.press) && SOFT.has(I.civil) && !SOFT.has(I.courts));
  r.on.forEach((run, i) => { assert.equal(r.mult[i][I.press], run ? BOOST : 1); assert.equal(r.mult[i][I.courts], IDLE); });
  const up = r.ev.filter((e) => e.k === 'drive+'); assert.ok(up.length >= 3); for (const e of up) { assert.ok(e.t.startsWith('Reform') && e.t.endsWith(AREAS[1].up)); assert.match(e.why[0], /erősebb korlátokat akar/); assert.match(e.why[e.why.length - 1], /többsége elég hozzá/); }
  // a bíróságok és az ellensúlyok (szerkezeti): reform nélkül csak szivárog; szűk többséggel a reform többnyire elakad a minősített többség hiányán
  const w2 = world(), c2 = w2.countries.SWE, r2 = months(w2, c2, input(area(0, 0.003), { share: 0.5 }), 600), st = r2.ev.filter((e) => e.k === 'stall');
  r2.on.forEach((run, i) => assert.equal(r2.mult[i][I.courts], run ? BOOST : IDLE));
  assert.ok(st.length > count(r2.ev, 'drive+'), `elakadt ${st.length}, elindult ${count(r2.ev, 'drive+')}`); for (const e of st) { assert.match(e.why[e.why.length - 1], /minősített többség hiánya \(50%\)/); assert.match(e.fx[0], /lekerül a napirendről/); }
  assert.equal(c2.pol!.mob, w2.countries.SWE.pol!.mob); assert.equal(c2.lever.mood ?? 0, first.countries.SWE.lever.mood ?? 0, 'az elakadt reform nem vált ki tiltakozást');
});

test('hatalomféltő átalakítás: a kiinduló szinthez mért szándék nélkül is elindulhat; a mutatókat a szintjükkel arányosan viszi le, és a siker felbátorít', () => {
  const w = world(), c = w.countries.SWE, P = c.pol!, why = ['a kormányoldal gyengén elkötelezett (30/100)', 'a támogatottsága 31%: a hatalom megtartása forog kockán'];
  const r = months(w, c, input(new Array<number>(NI).fill(0), { power: 0.9, resist: 0.3, opp: 0.05, oppWhy: why }), 240), dr = r.ev.filter((e) => e.k === 'drive-');
  assert.ok(dr.length >= 3, `indulások: ${dr.length}`); for (const e of dr) { assert.deepEqual(e.why.slice(0, 2), why); assert.match(e.why[e.why.length - 1], /ellenállás.*30\/100/); }
  assert.ok(dr.some((e) => e.why.includes('a korábbi átalakítás sikere felbátorította')), 'a lendület oka megjelenik'); assert.ok(!dr[0].why.includes('a korábbi átalakítás sikere felbátorította'));
  // a hatás: a vezető területen teljes erővel, a szinttel arányosan (mélység: 0,6 + erő − ellenállás = 1,2), a többi területen a havonta számolt hatókör arányában; a szándék szorzója közben változatlan.
  // (Az elért terület egyben a kormány saját leépítése: ott a helyreállítás szünetel, a szándék lefelé nem változik.)
  const br = reachDown(0.9, 0.3, 0.3); assert.ok(br > 0.5);
  let seen = 0; r.on.forEach((run, i) => { const hit = r.extra[i].map((x, k) => (x < 0 ? k : -1)).filter((k) => k >= 0); if (!run) { assert.equal(hit.length, 0); return; } seen++;
    const A = AREAS.find((a) => [...a.ks].sort((p, q) => p - q).join() === hit.join()); assert.ok(A, `terület: ${hit}`); for (const k of hit) assert.ok(Math.abs(r.extra[i][k] + RATE * DEEP_DOWN[k] * 1.2 * r.pace[i] * P.i[k]) < 1e-12); assert.ok(r.mult[i].every((x) => x === IDLE));
    for (let k = 0; k < NI; k++) assert.ok(Math.abs(r.reach[i][k] - (k === I.corr || hit.includes(k) ? 0 : -br * RATE * DEEP_DOWN[k] * 1.2 * r.pace[i] * P.i[k])) < 1e-12); });
  assert.ok(seen > 30);
  assert.ok(new Set(dr.map(areaOf)).size >= 2, 'több területen is');
  // K2: a szakasz addig tart, amíg az erőfölény hordozza (húsz évig is), és magától nem jár le; az erőfölény elvesztése után hónapokon belül lezárul, és a lendület a végétől MOM_DAYS napig tart
  const w2 = world(), c2 = w2.countries.SWE, o2 = input(new Array<number>(NI).fill(0), { power: 0.9, resist: 0.3, opp: 0.05, oppWhy: why }); for (let i = 0; i < 300 && !c2.pol!.cg; i++) months(w2, c2, o2, 1);
  assert.ok(months(w2, c2, { ...o2, opp: 0 }, 240).on.every(Boolean), 'erőfölény mellett nem jár le'); let n = 0; while (c2.pol!.cg && n < 60) { months(w2, c2, { ...o2, opp: 0, resist: 0.95 }, 1); n++; } assert.ok(n >= 1 && n <= 5, `az erőfölény nélkül ${n} hónap után zárul`);
  assert.ok(c2.pol!.cm && c2.pol!.cm.until === w2.day + MOM_DAYS);
  // erősen elkötelezett kormányoldal (az állapotból számolt esély elenyésző): gyakorlatilag soha
  const w3 = world(), r3 = months(w3, w3.countries.SWE, input(new Array<number>(NI).fill(0), { power: 0.9, resist: 0.3, opp: 0.0003, oppWhy: why }), 240); assert.ok(r3.ev.length <= 1);
});

test('nincs előre eldöntött sorrend: ugyanabból a helyzetből más magnál más területen és más kimenetellel indul; azonos magnál a pálya azonos', () => {
  const all = area(3, -0.002, area(2, -0.002, area(1, -0.002, area(0, -0.002)))), o = input(all, { power: 0.7, resist: 0.45 });
  const seq = (w: World): string => months(w, w.countries.SWE, o, 240).ev.map((e) => `${e.d}${e.k}${areaOf(e)}`).join();
  const a = seq(world()), b = seq(world()); assert.equal(a, b);
  const other = newGame({ seed: 'vita-2', mode: 'observer', country: 'DEU' }), third = newGame({ seed: 'vita-3', mode: 'observer', country: 'DEU' }); other.day = first.day; third.day = first.day;
  const S = [a, seq(other), seq(third)]; assert.equal(new Set(S).size, 3, 'három mag, három pálya');
  const firstArea = (s: string): string => s.split(',')[0].slice(-1), kinds = new Set(S.map((s) => s.split(',').slice(0, 4).map((x) => x.replace(/^\d+/, '')).join()));
  assert.ok(kinds.size >= 2, `az első lépések sem egyformák: ${[...kinds].join(' | ')}`); assert.ok(S.every((s) => new Set(s.split(',').map((x) => x.slice(-1))).size >= 3), 'egy pályán belül is több terület kerül sorra'); void firstArea;
});

// --- elnökválasztás és a megnyitás kormányformája (regime.ts) ---
test('elnökválasztás: többség híján a két legerősebb jelölt között a többi párt szavazói döntenek; a megosztott ellenzékkel szemben a legnagyobb párt nem nyer automatikusan', () => {
  const w = newGame({ seed: 'elnök-a', mode: 'observer', country: 'DEU' }), c = w.countries.TUR, ps = c.parties.filter((p) => p.ideo); assert.ok(ps.length >= 4, 'négy profilos párt kell');
  const [a, b, x, y] = ps, set = (p: typeof a, econ: number, soc: number, nat: number, dem: number): void => { p.ideo!.v[D.econ] = econ; p.ideo!.v[D.soc] = soc; p.ideo!.v[D.nat] = nat; p.ideo!.v[D.dem] = dem; p.ideo!.v[D.auth] = 0.5; };
  set(a, 0.6, 0.8, 0.8, 0.15); set(b, 0.4, 0.3, 0.4, 0.8); set(x, 0.45, 0.35, 0.45, 0.75); set(y, 0.35, 0.25, 0.35, 0.85);
  const votes = (va: number, vb: number, vx: number, vy: number): Map<string, number> => new Map(c.parties.map((p) => [p.id, p === a ? va : p === b ? vb : p === x ? vx : p === y ? vy : 0]));
  // a legnagyobb párt 32%-kal az első, de a többi párt szavazói a második helyezetthez állnak közelebb
  const r1 = presidentialVote(c, votes(0.32, 0.26, 0.22, 0.2))!; assert.equal(r1.win.id, b.id); assert.equal(r1.round2, true); assert.ok(r1.share > 0.6, `második forduló: ${r1.share}`); assert.deepEqual(r1.from.map((p) => p.id).sort(), [x.id, y.id].sort());
  // abszolút többséggel nincs második forduló
  const r2 = presidentialVote(c, votes(0.55, 0.2, 0.15, 0.1))!; assert.equal(r2.win.id, a.id); assert.equal(r2.round2, false);
  // ha a kisebb pártok az első helyezetthez állnak közelebb, ő nyer a második fordulóban is
  set(x, 0.6, 0.75, 0.8, 0.2); set(y, 0.55, 0.8, 0.75, 0.2);
  const r3 = presidentialVote(c, votes(0.32, 0.3, 0.2, 0.18))!; assert.equal(r3.win.id, a.id); assert.equal(r3.round2, true);
  // azonos bemenetre azonos eredmény (a kimenetelben nincs külön sorsolás)
  assert.equal(presidentialVote(c, votes(0.32, 0.3, 0.2, 0.18))!.share, r3.share);
});

test('megnyitás: az elnöki és a félelnöki kormányforma megmarad, csak a verseny nyílik meg; az állampárti és az uralkodói rendszer kormányformája változik', () => {
  const w = newGame({ seed: 'megnyitás-forma', mode: 'observer', country: 'DEU' }); stepPolity(w); const r = rngOf(w, 'teszt');
  const closed = Object.values(w.countries).filter((c) => c.pol && !isElected(c) && c.id !== w.focus), by = (s: string): Country | undefined => closed.find((c) => c.inst.system === s);
  const pres = by('presidential'), one = by('oneparty'), abs = closed.find((c) => c.inst.system === 'absolute' && c.pol!.form === 'monarchy');
  assert.ok(pres && one && abs, `kell elnöki (${pres?.id}), állampárti (${one?.id}) és abszolút monarchia (${abs?.id}) választott törvényhozás nélkül`);
  openUp(w, pres!, r, 'restore', ['teszt']); assert.equal(pres!.inst.system, 'presidential', pres!.id); assert.equal(pres!.inst.lower.elected, true);
  openUp(w, one!, r, 'opening', ['teszt']); assert.equal(one!.inst.system, 'parliamentary', one!.id); assert.equal(one!.inst.lower.elected, true);
  openUp(w, abs!, r, 'pact', ['teszt']); assert.equal(abs!.inst.system, 'monarchy', abs!.id); assert.equal(abs!.pol!.form, 'monarchy');
  for (const c of [pres!, one!, abs!]) assert.ok(c.pol!.og === undefined || c.pol!.og.every((id) => c.parties.some((p) => p.id === id)), 'a régi hatalom pártja a nyilvántartásban');
});
