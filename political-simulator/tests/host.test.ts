/**
 * A játszott ország a közös rendszerváltó motorban (src/polity/host.ts): a motor egy nézeten fut, a varrat zárva van.
 *  1. vakság: a rendes út kódja nem tudja, melyik a játszott ország;
 *  2. írásfelület: a motor a nézetnek csak a zárt listán (WRITES) szereplő mezőit írja, és a lezárás mindet visszaviszi;
 *  3. ikerpróba: ugyanazokból a tényekből épített közönséges országra a motor ugyanazokat az esélyeket adja, mint a nézetre.
 * A motort a játszott országban itt az `openSeam` nyitja ki, egyetlen világra; a tettek valódi következményei (politics/turning.ts) későbbi csomagban készülnek el.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { rngOf } from '../src/game/context.ts';
import { seedState } from '../src/core/rng.ts';
import { D, I, NI } from '../src/polity/dims.ts';
import { type Act, act, actsOf, closeSeam, embody, govSide, hostOf, isView, onView, openSeam, SCALE, streamOf, viewOf, WRITES } from '../src/polity/host.ts';
import { afterElection, aimOf, annul, annulChance, crisisOf, forceOf, fragile, govOf, openUp, seizeGround, seizeHazard, stepPolity, tilt } from '../src/polity/regime.ts';
import { ownLoss } from '../src/polity/contest.ts';
import { breakdown, militaryCoup, pressedHazard, resumeHazard, stepCourt } from '../src/polity/court.ts';
import { alignForm } from '../src/polity/constitution.ts';
import { persona } from '../src/polity/ideology.ts';
import type { Country, Court, Pol, World } from '../src/world/types.ts';

const game = (country: string, seed: string): World => newGame({ seed, mode: 'observer', country });
const go = (w: World, days: number): World => { for (let i = 0; i < days; i++) tick(w); return w; };
const home = (w: World): Country => w.countries[w.focus];
const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
/** egy világ nyitott varrattal, az első havi lépések után; a kész állapot másolatai olcsók */
const made = new Map<string, string>();
function opened(country: string, days = 70): World {
  const k = country + days; let s = made.get(k); if (!s) { const w = game(country, 'p-e1-' + country); openSeam(w); go(w, days); made.set(k, s = JSON.stringify(w)); }
  const w = JSON.parse(s) as World; openSeam(w); return w;
}
/** a nézet figyelő burka: a listán kívüli mező írása hiba */
const ALLOWED = new Set<string>([...WRITES.carried, ...WRITES.acted]);
function guard(v: Country, seen?: Set<string>): Country {
  const on = (k: string | symbol): void => { if (!ALLOWED.has(String(k))) throw new Error(`a motor a nézet nem követett mezőjét írja: ${String(k)}`); seen?.add(String(k)); };
  return new Proxy(v, { set: (t, k, x) => { on(k); return Reflect.set(t, k, x); }, deleteProperty: (t, k) => { on(k); return Reflect.deleteProperty(t, k); }, defineProperty: (t, k, d) => { on(k); return Reflect.defineProperty(t, k, d); } });
}

test('vakság: a rendes út kódjában nincs játszott ország', () => {
  const src = (f: string): string => readFileSync(new URL(`../src/polity/${f}.ts`, import.meta.url), 'utf8');
  const path = (f: string): string => { const s = src(f), out: string[] = []; let at = 0; for (;;) { const a = s.indexOf('// >>> rendes út', at); if (a < 0) break; const b = s.indexOf('// <<< rendes út', a); assert.ok(b > a, `${f}: lezáratlan szakasz`); out.push(s.slice(a, b)); at = b + 1; }
    assert.ok(out.length, f); return out.join('\n'); };
  const regime = path('regime'), court = path('court'), contest = src('contest');
  for (const [f, s] of [['regime', regime], ['court', court], ['contest', contest]]) { const hit = s.match(/.{0,60}(\bw\.focus\b|\bw\.nation\b|\bisNation\b|\.player\b).{0,40}/); assert.equal(hit, null, `${f}: ${hit?.[0]}`); }
  // a jelzők között van minden döntés: a jelző áthelyezésével a próba nem játszható ki
  for (const f of ['rulingSide', 'tilt', 'ownEdge', 'hardWon', 'fragile', 'reclass', 'openUp', 'onCoup', 'afterElection', 'annul', 'stepOnward', 'worldTrend', 'forceOf', 'aimOf', 'stepCountry', 'seizeHazard', 'turning']) assert.match(regime, new RegExp(`(function|const) ${f}\\b`), f);
  for (const f of ['seatOf', 'seedCourt', 'militaryCoup', 'breakdown', 'courtAfterOpen', 'courtElection', 'stepCourt', 'pressedHazard', 'resumeHazard', 'crack', 'palace', 'succession', 'crisisStep']) assert.match(court, new RegExp(`(function|const) ${f}\\b`), f);
});

test('a varrat zárva van: új mező és új véletlenfolyam nem keletkezik; a mély amerikai modell alatt ki sem nyitható', () => {
  const w = go(game('HUN', 'p-e1-zart'), 65), n = w.nation, c = home(w); assert.equal(hostOf(w), undefined);
  for (const k of ['power', 'circle', 'count', 'memo', 'offers']) assert.ok(!(k in n), k); assert.ok(!('mood' in c) && !('sus1' in w) && !('rec' in c) && !('gt' in c) && !('elite' in c)); assert.ok(!('trRest' in n.effect)); assert.ok(!c.pol!.rc && c.pol!.xr === undefined);
  assert.deepEqual(Object.keys(w.rng).filter((k) => k.endsWith('/own')), []); assert.ok(Object.values(n.actors).every((a) => !('cm' in a)));
  const u = { ...w, focus: 'USA', us: {} } as unknown as World; openSeam(u); assert.equal(hostOf(u), undefined); delete u.us; assert.equal(hostOf(u), onView); closeSeam(u); assert.equal(hostOf(u), undefined);
});

test('a nézet előállítása semmit nem ír a világba; közönséges országon a tett nem hagy nyomot', () => {
  for (const w of [go(game('BRA', 'p-e1-tiszta'), 40), opened('BRA')]) { const s = JSON.stringify(w), v = viewOf(w); assert.equal(JSON.stringify(w), s); assert.ok(isView(v) && !isView(home(w))); assert.equal(streamOf(v, 'court'), 'court/own'); assert.equal(streamOf(home(w), 'court'), 'court');
    assert.equal(v.pol, home(w).pol); assert.equal(v.inst, home(w).inst); for (const p of v.parties) assert.equal(p.ideo, w.nation.parties.find((q) => q.id === p.id)!.ideo);
    const c = w.countries.FRA; act(c, { k: 'entrench' }); assert.deepEqual(actsOf(c), []); }
});

test('írásfelület: a motor a játszott ország nézetének csak a követett mezőit írja, minden végrehajtó függvényével', () => {
  const seen = new Set<string>(), acts = new Set<string>(), kinds = new Set<string>(), run = (w: World, f: (v: Country) => void): void => { onView(w, (v) => { f(v); for (const x of actsOf(v)) acts.add(x.k); }); for (const e of home(w).pol!.log) kinds.add(e.k); };
  const on = (id: string): World => { const w = opened(id); openSeam(w, { watch: (v) => guard(v, seen) }); return w; };
  const flat = (w: World, x: number): void => { const P = home(w).pol!; for (let k = 0; k < NI; k++) P.i[k] = x; };
  // a) a teljes havi lépés, a világgal együtt
  for (const id of ['HUN', 'CHN', 'TUR', 'JOR']) { const w = on(id); go(w, 130); for (const k of Object.keys(home(w).pol!.last ?? {})) kinds.add(k); }
  // b) minden végrehajtó, a saját feltételei szerinti állapotból indítva
  for (const id of ['BRA', 'MLI', 'JOR', 'GBR']) { const w = on(id); run(w, (v) => militaryCoup(w, v, rngOf(w, 'próba/own'))); }
  for (const id of ['CHN', 'SAU', 'TUR', 'JOR']) for (const kind of ['opening', 'pact', 'revolt', 'restore', 'pressed'] as const) { const w = on(id); run(w, (v) => openUp(w, v, rngOf(w, 'próba/own'), kind, ['próba 1'])); w.day += 300;
    run(w, (v) => afterElection(w, v, rngOf(w, 'próba/own'), { change: true, stolen: false, before: {}, wasGov: [] })); }
  for (const change of [true, false]) { const w = on('TUR'), P = home(w).pol!; P.regime = 3; delete P.tr; run(w, (v) => afterElection(w, v, rngOf(w, 'próba/own'), { change, stolen: !change, before: {}, wasGov: [] })); }
  let voided = 0; for (let s = 0; s < 40 && voided < 3; s++) { const w = on('TUR'), P = home(w).pol!; delete P.tr; P.regime = 3; flat(w, 0.15); P.mob = 0; w.rng['annul/own'] = seedState('p-annul/' + s); run(w, (v) => { if (annul(w, v, { ...govOf(w, v), dem: 0.15, law: 0.15, party: true })) voided++; }); } assert.ok(voided >= 3, 'megsemmisítés');
  // c) rendkívüli jogrend: gyengén elkötelezett, leépítő, vereség előtt álló kormány; a havi lépésen át
  let V: Country | undefined;
  for (let s = 0; s < 400 && !acts.has('emergency'); s++) { const w = on('TUR'), n = w.nation, c = home(w), P = c.pol!; delete P.rc; delete P.tr; delete P.sus; delete P.junta; P.regime = 2; flat(w, 0.3); P.mob = 0; P.last = {}; for (const p of n.parties) if (p.ideo) { p.ideo.v[D.dem] = p.ideo.v[D.law] = 0.15; }
    for (const p of n.government!.parties) n.support[p] = 0.1; c.nextElection = w.day + 200; n.power!.no = 3; P.dz = { gn: 3, l: new Array<number>(NI).fill(0.2) }; for (const a of Object.values(n.actors)) delete a.cm; w.rng['seize/own'] = seedState('p-seize/' + s); w.rng['court/own'] = seedState('p-c/' + s);
    openSeam(w, { watch: (v) => { V = guard(v, seen); return V; } }); stepPolity(w); for (const x of actsOf(V!)) acts.add(x.k); for (const e of home(w).pol!.log) kinds.add(e.k); }
  // d) a hatalmi kör hosszú futása sokféle helyzetből
  for (const [id, reg, lvl, sat, stab] of [['TUR', 3, 0.3, 30, 0.3], ['TUR', 2, 0.45, 38, 0.45], ['CHN', 4, 0.1, 40, 0.5], ['MLI', 4, 0.2, 55, 0.7], ['JOR', 3, 0.35, 28, 0.35], ['BRA', 3, 0.25, 33, 0.3]] as [string, number, number, number, number][]) for (let s = 0; s < 6; s++) {
    const w = on(id), c = home(w), P = c.pol!; P.regime = reg; flat(w, lvl); for (const k of ['court', 'resume', 'pressed', 'elite']) w.rng[k + '/own'] = seedState(`p-${k}/${id}/${s}`); if (s % 3 === 2) { P.junta = w.day - 1200; P.sus = { d: w.day - 1200, k: 'coup' }; c.stability = 0.8; }
    for (let m = 0; m < 90; m++) { w.day += 30; c.mood = sat; c.stability = s % 3 === 2 ? 0.8 : stab; P.mob *= 0.93; if (s > 3) for (const b of P.rc?.b ?? []) if (b.k !== 'army' && b.k !== 'sec') b.loy = 0.2; /* hűtlen tömbök: átállás az ellenzékhez */ run(w, (v) => stepCourt(w, v, govOf(w, v), crisisOf(v))); if (P.tr && w.day > P.tr.until) delete P.tr; } }
  for (const k of ['coup', 'open', 'seat', 'vacant', 'aside', 'entrench', 'emergency', 'form', 'defect']) assert.ok(acts.has(k), `a próba nem érte el a tettet: ${k}`);
  for (const k of ['coup', 'annul', 'emergency', 'opening', 'pact', 'revolt', 'restore', 'pressed', 'founding', 'breakthrough', 'disputed', 'entrench', 'palace', 'crisis', 'crack', 'concede', 'protest', 'defect', 'plot', 'harden']) assert.ok(kinds.has(k), `a próba nem érte el az eseményt: ${k}`);
  for (const k of ['stability', 'satisfaction', 'nextElection', 'govNo', 'govSince', 'leader', 'head', 'leaderActing', 'headActing']) assert.ok(seen.has(k), `a próba nem látta az írást: ${k}`);
});

test('lezárás: a nézet minden követett mezője visszakerül a világba', () => {
  const w = opened('IDN'), c = home(w), n = w.nation, no = n.power!.no, mood = c.mood!, sat = n.satisfaction, g0 = n.groups.map((g) => g.sat), first = n.government!.parties[0], other = n.parties.find((p) => p.active && !n.government!.parties.includes(p.id) && n.support[p.id] > 0.02) ?? n.parties.find((p) => p.active && p.id !== first && n.support[p.id] > 0.02)!, a0 = n.groups.map((g) => [g.aff[first] ?? 0, g.aff[other.id] ?? 0]);
  onView(w, (v) => { v.stability = 0.1234; v.nextElection += 77; v.govNo += 1; v.govSince = w.day - 3; v.satisfaction -= 6; v.leaderActing = 'próba'; v.headActing = 'próba 2'; v.elite!.p.e999 = { id: 'e999', name: 'Próba', sex: 0, born: 1970, party: null, role: 'B', fame: 0.3, since: w.day }; v.parties.find((p) => p.id === first)!.support *= 0.5; });
  assert.equal(c.stability, 0.1234); assert.equal(c.leaderActing, 'próba'); assert.equal(c.headActing, 'próba 2'); assert.equal(n.power!.no, no + 1); assert.equal(n.power!.since, w.day - 3); assert.ok(n.circle!.p.e999);
  assert.ok(Math.abs(c.mood! - (mood - 6)) < 1e-9); assert.ok(Math.abs(n.satisfaction - (sat - 6 * SCALE.third)) < 1e-9); n.groups.forEach((g, i) => { assert.ok(Math.abs(g.sat - (g0[i] - 6 * SCALE.third)) < 1e-9); assert.ok(Math.abs(g.aff[first] - (a0[i][0] + Math.log(0.5))) < 1e-6 || g.aff[first] === -4); assert.equal(g.aff[other.id] ?? 0, a0[i][1]); });
  const next = c.nextElection; onView(w, (v) => { assert.equal(v.nextElection, next); assert.ok(v.elite!.p.e999); delete v.leaderActing; }); assert.equal(c.nextElection, next); assert.ok(!('leaderActing' in c));
  // új párt felvétele: a régi sorok közös kicsinyítése nem elmozdulás
  const b0 = JSON.stringify(n.groups); onView(w, (v) => { for (const p of v.parties) p.support *= 0.7; v.parties.push({ id: 'X-új', name: 'Új', short: 'Ú', color: '#000', seats: 0, support: 0.3, inGov: false, documented: false }); }); assert.equal(JSON.stringify(n.groups), b0);
});

test('tükörkép: valós személyről és a játékosról nincs szimulált érték; a kitalált vezető elkötelezettsége egyszer készül el', () => {
  const real = opened('HUN'), vr = viewOf(real), hog = vr.elite!.p[vr.elite!.hog!]; assert.ok(hog.q, 'a kezdőnapi magyar kormányfő dokumentált'); assert.equal(vr.leaderQ, hog.q);
  const KEYS = ['id', 'name', 'sex', 'born', 'party', 'role', 'fame', 'since', 'q'].sort(); for (const a of Object.values(vr.elite!.p)) if (a.q) { assert.deepEqual(Object.keys(a).sort(), KEYS); assert.equal(a.fame, 0.8); } assert.ok(Object.values(real.nation.actors).every((a) => !a.q || !a.cm));
  for (const a of Object.values(vr.elite!.p)) if (a.role === 'B') assert.ok(!a.q);
  const w = opened('BRA'), id = w.nation.government!.pm, A = w.nation.actors[id], v = viewOf(w), m = v.elite!.p[v.elite!.hog!], p = persona(w.nation, A)!; assert.equal(m.t!.length, 7); assert.ok(Math.abs(m.t![0] - p.ambition) < 0.006 && Math.abs(m.t![3] - p.competence) < 0.006); assert.equal(m.cm, A.cm, 'ugyanaz a tömb: az irányvonal elmozdulása a személyen marad'); assert.equal(A.cm!.length, 4);
  const was = [...A.cm!], party = w.nation.parties.find((q) => q.id === A.party)!; party.ideo!.v[D.dem] = 0.5; onView(w, () => {}); assert.deepEqual(A.cm, was);
  // a személyes elkötelezettség beleszámít a kormányoldaléba, ahogy a többi országban
  const g1 = govOf(w, viewOf(w)); A.cm![0] = 0.02; const g2 = govOf(w, viewOf(w)); assert.ok(g2.dem < g1.dem); w.player = { actor: id } as World['player']; const me = viewOf(w).elite!.p['a' + id]; assert.ok(!me.t && !me.cm && !me.st && !me.pos); assert.ok(govOf(w, viewOf(w)).dem > g2.dem);
});

test('a motor szereplőjéből lett valódi szereplőt a kör ugyanannak a személynek tekinti', () => {
  const w = opened('TUR'), n = w.nation; onView(w, (v) => { home(w).pol!.regime = 3; stepCourt(w, v, govOf(w, v), crisisOf(v)); });
  onView(w, (v) => { militaryCoup(w, v, rngOf(w, 'próba/own')); const a = (actsOf(v).find((x) => x.k === 'coup') as Extract<Act, { k: 'coup' }>).a, pm = n.actors[n.government!.pm]; assert.equal(v.elite!.hog, a.id); assert.equal(v.pol!.rc!.r, a.id); embody(w, v, a, pm.id); assert.equal(v.elite!.hog, 'a' + pm.id); assert.equal(v.pol!.rc!.r, 'a' + pm.id); });
  const v = viewOf(w); assert.equal(v.elite!.hog, home(w).pol!.rc!.r); assert.equal(v.elite!.p[v.elite!.hog!].since, w.day);
});

test('saját véletlenfolyamok: a többi ország húzásait a játszott országban futó motor nem tolja el, rendkívüli jogrendben sem', () => {
  for (const id of ['CHN', 'TUR']) { const a = go(game(id, 'p-e1-folyam'), 2), b = copy(a), P = home(b).pol; openSeam(b); if (P) { P.tr = { k: 'emergency', until: b.day + 900 }; } const A = home(a).pol; if (A) A.tr = { k: 'opening', until: a.day + 900 };
    const d = (w: World): void => { while (!w.rng.polity || w.day < w.start + 33) tick(w); }; d(a); d(b);
    for (const k of ['polity', 'world', 'contest', 'court', 'elite', 'fragile', 'mood', 'stab', 'recession', 'constitution', 'renewal', 'resume', 'pressed', 'seize']) assert.deepEqual(b.rng[k], a.rng[k], `${id}: ${k}`);
    assert.ok(Object.keys(b.rng).some((k) => k.endsWith('/own'))); assert.ok(!Object.keys(a.rng).some((k) => k.endsWith('/own'))); }
});

test('a mentés folytatása azonos, ha a varrat a betöltés után újra nyitva van', () => {
  const w = opened('MLI'), x = copy(w); openSeam(x); go(w, 65); go(x, 65); assert.equal(JSON.stringify(x), JSON.stringify(w)); assert.equal(w.sus1, 1); assert.equal(home(w).pol!.sus?.k ?? 'vége', home(x).pol!.sus?.k ?? 'vége');
});

test('a játékos kormányának törvénye a kormány saját leépítésébe számít; zárt varratnál nem', () => {
  const run = (open: boolean): World => { const w = opened('BRA'); if (!open) closeSeam(w); w.player = { actor: w.nation.government!.pm } as World['player']; w.nation.government!.caretaker = false; w.nation.policy.courts = Math.max(0, (w.nation.policy.courts ?? 6) - 3); delete home(w).pol!.dz; stepPolity(w); return w; };
  const a = home(run(true)).pol!, b = home(run(false)).pol!; assert.ok(a.dz && a.dz.l[I.courts] >= 0.08 && a.dz.l[I.checks] > 0.03); assert.equal(b.dz, undefined); assert.ok(a.cum!.law && b.cum!.law);
});

test('választás utáni államfőváltás ott, ahol a hatalom az államfőé: a játszott országban tett születik, a jelölő párttal', () => {
  const w = opened('MLI'), P = home(w).pol!; home(w).inst.system = 'semipresidential'; home(w).inst.head.by = 'people'; delete home(w).inst.rules; delete P.sus; delete P.junta; delete P.tr; P.regime = 3; onView(w, (v) => { stepCourt(w, v, govOf(w, v), crisisOf(v)); });
  onView(w, (v) => { assert.equal(P.rc!.seat, 'H'); const was = v.head; afterElection(w, v, rngOf(w, 'próba/own'), { change: true, stolen: false, before: {}, wasGov: [] }); const s = actsOf(v).find((x) => x.k === 'seat') as Extract<Act, { k: 'seat' }>; assert.equal(s.seat, 'H'); assert.equal(s.a.party, v.parties.filter((p) => p.inGov).sort((a, b) => b.seats - a.seats)[0].id); assert.ok(!s.a.q); assert.notEqual(v.head, was); assert.equal(P.rc!.r, s.a.id); });
});

test('az államforma igazítása ugyanazokat a mezőket adja, mint a többi országban', () => {
  const w = opened('BRA'), c = w.countries.SAU, was: [string, string] = [c.pol!.form, c.inst.system]; openUp(w, c, rngOf(w, 'próba'), 'revolt', ['próba 1']); const twin = structuredClone(c); alignForm(twin, was); w.day += 1; stepPolity(w);
  assert.deepEqual(twin.inst.head, c.inst.head); assert.equal(twin.inst.head.by, 'parliament'); assert.equal(twin.inst.investiture, 'all');
});

// ---------------------------------------------------------------- iker
/** Közönséges ország ugyanazokból a tényekből, a nézet kódja nélkül: a pártsorok, a hatalom kezdete és a két csúcstisztség betöltője közvetlenül a teljes modellből. */
function plain(w: World): Country {
  const c = structuredClone(home(w)), n = w.nation, g = n.government!, who = (id: string, role: string, since: number): Pol => { const a = n.actors[id], o: Pol = { id: role, name: a.name, sex: a.sex, born: a.born, party: a.party, role, fame: 0.5, since }; if (a.q) return { ...o, q: a.q }; const p = persona(n, a)!;
    return { ...o, t: [p.ambition, p.loyalty, p.charisma, p.competence, p.integrity, p.negotiation, p.leadership].map((x) => Math.round(100 * x) / 100), ...(a.cm ? { cm: a.cm.slice(0, 2), st: a.cm.slice(2) } : {}) }; };
  c.parties = n.parties.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name, short: p.short, color: p.color, seats: n.mps.filter((m) => m.party === p.id && !m.vacant).length, support: n.support[p.id] ?? 0, inGov: !c.pol!.junta && g.parties.includes(p.id), documented: p.real, ...(p.rest ? { rest: 1 as const } : {}), ideo: structuredClone(p.ideo) }));
  c.satisfaction = c.mood!; c.govNo = n.power!.no; c.govSince = n.power!.since; c.leader = n.actors[g.pm].name; const E = (c.elite = { p: { G: who(g.pm, 'G', g.since) } as Record<string, Pol>, n: 1, log: [], s: {}, hog: 'G' } as NonNullable<Country['elite']>);
  if (n.president.actor !== g.pm && n.actors[n.president.actor]) { c.head = n.actors[n.president.actor].name; E.p.H = who(n.president.actor, 'H', n.president.since); E.hos = 'H'; } else E.hos = 'G'; return c;
}
const COURT = (w: World): Court => ({ b: [{ k: 'army', w: 0.5, loy: 0.3, st: 0.3, head: '', m: 0, fear: 0, res: 0 }, { k: 'tech', w: 0.5, loy: 0.5, st: 0.6, head: '', m: 0, fear: 0, res: 0 }], seat: 'G', since: w.day - 900, g: 0.35, gd: [], per: 0.5, course: 0.5, soc: 0.6, rep: 0, kx: 0.3, stale: 0, pm: 0, sig: 'pers', s: {}, d: w.day });
/** állapotok, amelyekben a vizsgált esélyek nem nullák; a közös mezőkbe ír, ezért a nézet és az iker ugyanazt látja */
const STATES: Record<string, (w: World, c: Country) => void> = {
  'ahogy van': () => {},
  'leépítés vereség előtt': (w, c) => { const P = c.pol!; P.regime = 3; for (const k of [I.courts, I.parl, I.checks, I.press, I.civil, I.elect, I.opp]) P.i[k] *= 0.5; P.dz = { gn: w.nation.power!.no, l: new Array<number>(NI).fill(0.12) }; P.cs = { gn: w.nation.power!.no, a: [0] }; delete P.tr; delete P.junta; delete P.sus; c.mood = 31; c.nextElection = w.day + 200; for (const p of w.nation.parties) if (p.ideo) { p.ideo.v[D.dem] *= 0.5; p.ideo.v[D.law] *= 0.5; } },
  'megingott hibrid': (w, c) => { const P = c.pol!; P.regime = 2; P.hist = [...P.hist, [w.day - 400, 3, 2]]; delete P.tr; delete P.junta; delete P.sus; delete P.unel; P.i[I.checks] = P.i[I.elect] = 0.45; c.stability = 0.15; c.mood = 30; c.eco.real *= 0.15; },
  'katonai vezetés': (w, c) => { const P = c.pol!; P.regime = 4; P.junta = w.day - 500; P.sus = { d: w.day - 500, k: 'coup' }; delete P.tr; P.mob = 0.3; P.i[I.opp] = 0.35; P.rc = COURT(w); c.mood = 35; },
  'zárt rendszer': (w, c) => { const P = c.pol!; P.regime = 4; delete P.tr; delete P.junta; delete P.sus; P.mob = 0.3; P.i[I.opp] = 0.4; P.last = {}; P.rc = COURT(w); c.mood = 35; },
};
/** a motor számai egy országra */
function numbers(w: World, c: Country): Record<string, number> {
  const P = c.pol!, g = govOf(w, c), K = crisisOf(c), F = forceOf(w, c, g), a = aimOf(w, c, g, F, K), z = seizeHazard(w, c, g, K, F.resist), rc = P.rc;
  return { dem: g.dem, law: g.law, pop: g.pop, share: g.share, tenure: g.tenure, K, resist: F.resist, power: F.power, won: F.won, attempt: a.opp, accepted: a.acc, left: a.lvl, novel: a.novel, tilt: tilt(c), ground: seizeGround(ownLoss(P, c.govNo), (g.dem + g.law) / 2, F.resist), seize: z.h, annul: annulChance(c, g), fragile: fragile(w, c).h, resume: rc ? resumeHazard(w, c, rc) : 0, pressed: rc ? pressedHazard(w, c, rc, K) : 0 };
}
test('ikerpróba: ugyanazokból a tényekből a nézet és egy közönséges ország ugyanazokat az esélyeket kapja, kilenc tizedesre (tíz játszott világ, öt állapot)', () => {
  const some: Record<string, number> = {}; let n = 0;
  for (const id of ['HUN', 'DEU', 'FRA', 'BRA', 'IDN', 'TUR', 'JOR', 'CHN', 'MLI', 'NGA']) for (const [name, set] of Object.entries(STATES)) {
    const w = opened(id); for (const p of w.nation.parties) if (p.ideo) p.ideo.v = [...p.ideo.v]; set(w, home(w)); const v = viewOf(w), other = { ...w, focus: 'ISL', countries: { ...w.countries } } as World, twin = (other.countries[id] = plain(w)); assert.ok(isView(v) && !isView(twin));
    const a = numbers(w, v), b = numbers(other, twin), ga = govOf(w, v), gb = govOf(other, twin); for (const k in a) { assert.equal(a[k].toFixed(9), b[k].toFixed(9), `${id}, ${name}: ${k}`); if (Math.abs(a[k]) > 1e-6) some[k] = (some[k] ?? 0) + 1; n++; } assert.equal(ga.names, gb.names); assert.equal(ga.party, gb.party); }
  assert.equal(n, 10 * 5 * 20); for (const k of ['attempt', 'accepted', 'ground', 'seize', 'annul', 'fragile', 'resume', 'pressed', 'won']) assert.ok((some[k] ?? 0) >= 3, `${k}: ${some[k] ?? 0} nem nulla eset`);
});

test('szövegek: a közhangulat a saját nevén szerepel, és dokumentált politikusok mellett a törés szövege nem nevez meg pártot', () => {
  const w = opened('BRA'), P = home(w).pol!, n0 = P.log.length; home(w).mood = 31; onView(w, (v) => militaryCoup(w, v, rngOf(w, 'próba/own'))); const why = P.log.slice(n0).flatMap((e) => e.why).join('; '); assert.match(why, /közhangulat az országok közös mércéjén: 31\/100/); assert.ok(!/elégedettség/.test(why));
  const c = w.countries.NGA, m0 = c.pol!.log.length; militaryCoup(w, c, rngOf(w, 'próba')); assert.ok(!/közös mérc/.test(c.pol!.log.slice(m0).flatMap((e) => e.why).join()));
  assert.equal(govSide(viewOf(w), 'ABC'), 'a kormányoldal (ABC)'); assert.equal(govSide(viewOf(opened('HUN')), 'ABC'), 'a kormányoldal');
});

test('a hatalom erőszakos átvételének esélye egyetlen függvény: a játszott ország a saját folyamaiból húz', () => {
  let hit = 0; for (let s = 0; s < 60; s++) { const w = opened('MLI'), P = home(w).pol!; delete P.tr; delete P.junta; delete P.sus; P.regime = 4; home(w).stability = 0.05; w.rng['turn/own'] = seedState('p-turn/' + s); const before = JSON.stringify(w.rng.world), no = w.nation.power!.no;
    onView(w, (v) => { if (breakdown(w, v)) { hit++; assert.equal(actsOf(v)[0].k, 'coup'); assert.ok(v.pol!.junta); } }); assert.equal(JSON.stringify(w.rng.world), before); if (P.junta) assert.equal(w.nation.power!.no, no + 1); }
  assert.ok(hit >= 1, `hatalomátvétel ${hit} a 60-ból`);
});

test('régi állás: a varrat kinyitásakor a hiányzó mezők egyszer pótlódnak, visszafelé semmi nem számolódik újra', () => {
  const w = go(game('HUN', 'p-e1-regi'), 400), c = home(w), P = c.pol!, sat = c.satisfaction; assert.ok(P.gl?.length); openSeam(w); const i = [...P.i], last = c.lastElection; while (!w.nation.power) tick(w);
  assert.equal(w.nation.power.no, w.nation.effect.leadSince! <= w.start ? 1 : 2); assert.equal(w.nation.power.since, w.nation.effect.leadSince); assert.ok(Math.abs(c.mood! - c.satisfaction) < 12 && Math.abs(c.mood! - sat) < 15); assert.equal(c.lastContest, last); assert.ok(!P.gl || P.gl.every((g) => g.gn === w.nation.power!.no)); assert.ok(P.i.every((x, k) => Math.abs(x - i[k]) < 0.05)); assert.ok(w.nation.circle && c.rec && c.gt && w.sus1 === 1);
  const no = w.nation.power.no, mood = c.mood!; onView(w, () => {}); assert.equal(w.nation.power.no, no); w.nation.power.lead = 'más párt'; onView(w, () => {}); assert.equal(w.nation.power.no, no + 1, 'új vezető párt: új hatalom'); assert.ok(Math.abs(c.mood! - mood - 7) < 1e-9);
});
