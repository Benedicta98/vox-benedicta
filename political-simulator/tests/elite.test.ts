/**
 * Szereplők a játszott országon kívül (src/polity/elite.ts): pártelnökök, vezető politikusok, áramlatok, kormány- és államfő személyként.
 * A tesztek a kiinduló állapotot, a valós személyekre vonatkozó tartalmi szabályt, az ismételhetőséget, a régi mentések pótlását,
 * és az egyes folyamatokat (az elnök húzása, elnökválasztás, szakadás, kormányváltás, a kormányfő személyének hatása) ellenőrzik.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { rngOf } from '../src/game/context.ts';
import { knownRealNames } from '../src/people/realnames.ts';
import { ROW } from '../src/world/data.ts';
import { D } from '../src/polity/dims.ts';
import { ensurePolity } from '../src/polity/seed.ts';
import { DRIVERS, centreOf, govOf } from '../src/polity/regime.ts';
import { contest, eligible, eliteAfterElection, flushT, hogOf, splitWing, stanceOfReal, stepElite } from '../src/polity/elite.ts';
import { careerOf, eliteLog, eliteStats, elitesOf, lightFactions } from '../src/polity/view.ts';
import type { Country, LightParty, Pol, World } from '../src/world/types.ts';

const game = (seed: string, country = 'HUN'): World => newGame({ seed, mode: 'observer', country, ...(country === 'HUN' ? { scenario: 'hu-2026-12' } : {}) });
const run = (w: World, years: number): void => { const end = w.day + Math.round(years * 365.25); while (w.day < end) tick(w); };
const others = (w: World): Country[] => Object.values(w.countries).filter((c) => c.id !== w.focus);
const withParties = (c: Country): LightParty[] => c.parties.filter((p) => p.ideo && eligible(p));
const big = (c: Country): LightParty => [...withParties(c)].sort((a, b) => b.support - a.support)[0];
const figs = (c: Country, p: LightParty): Pol[] => Object.values(c.elite!.p).filter((a) => a.party === p.id && a.role === 'F');
/** A szerkezet épsége: a név és a tisztséget viselő szereplő együtt mozog, minden pártnak van elnöke, az áramlatok élén a párt kitalált politikusa áll. */
function invariants(w: World, tag: string): void {
  for (const c of others(w)) { const E = c.elite; assert.ok(E, `${tag} ${c.id}: nincsenek szereplők`);
    assert.equal(E.hog ? E.p[E.hog]?.name : '', c.leader || '', `${tag} ${c.id}: a kormányfő neve és személye eltér`);
    if (c.head && E.hos) assert.equal(E.p[E.hos]?.name, c.head, `${tag} ${c.id}: az államfő neve és személye eltér`);
    if (c.leaderQ) assert.equal(E.p[E.hog!].q, c.leaderQ, `${tag} ${c.id}`); else if (E.hog) assert.ok(!E.p[E.hog].q, `${tag} ${c.id}: valós kormányfő azonosító nélkül`);
    const names = new Set<string>(); for (const a of Object.values(E.p)) { if (a.role === 'X') continue; assert.ok(!names.has(a.name), `${tag} ${c.id}: két szereplő azonos néven: ${a.name}`); names.add(a.name);
      if (a.q) assert.ok(!a.t && !a.pos && !a.st && !a.cm && a.party === null, `${tag} ${c.id}: valós személy jellemzővel vagy pártállással: ${a.name}`);
      else { assert.ok(a.t?.length === 7 && a.t.every((x) => x >= 0 && x <= 1), `${tag} ${c.id}: ${a.name} jellemzői`); assert.ok(a.name !== 'N. N.' && a.name.length > 3); if (a.party) assert.ok(c.parties.some((p) => p.id === a.party) || a.id === E.hog || a.id === E.hos, `${tag} ${c.id}: ${a.name} pártja nem létezik`); } }
    for (const p of withParties(c)) { const L: Pol | undefined = p.leader ? E.p[p.leader] : undefined; assert.ok(L && !L.q && L.role === 'L' && L.party === p.id, `${tag} ${c.id}/${p.short}: nincs érvényes pártelnök`);
      assert.ok(L.pos?.length === 4 && L.st?.length === 2 && L.cm?.length === 2, `${tag} ${c.id}/${p.short}: az elnök profilja hiányos`);
      assert.ok(p.fac && p.fac.length >= 1 && p.fac.length <= 4, `${tag} ${c.id}/${p.short}: áramlatok`); const s = p.fac.reduce((a, f) => a + f.share, 0); assert.ok(Math.abs(s - 1) < 0.01, `${tag} ${c.id}/${p.short}: az áramlatok súlya ${s}`);
      for (const f of p.fac) { const h: Pol | undefined = E.p[f.head]; assert.ok(h && !h.q && h.party === p.id && h.role !== 'X', `${tag} ${c.id}/${p.short}: ${f.name} vezetője érvénytelen`); assert.ok(f.loyalty >= 0.05 && f.loyalty <= 0.95 && f.lean?.length === 4); } }
  }
}

test('kezdőnap: minden szuverén országban, ahol vannak pártok, vannak szereplők és áramlatok; a valós személyeknek nincs jellemvonásuk', () => {
  const w = game('elit-a'); invariants(w, 'kezdet');
  let countries = 0, parties = 0, persons = 0, real = 0;
  for (const c of others(w)) { if (!ROW.get(c.id)?.sov) continue; const ps = withParties(c); if (!ps.length) continue; countries++; const E = c.elite!;
    for (const p of ps) { parties++; const n = figs(c, p).length; assert.ok(n >= 1 && n <= 5, `${c.id}/${p.short}: ${n} vezető politikus`); if (p.support >= 0.08) assert.ok(n >= 2, `${c.id}/${p.short}`); assert.ok(p.fac!.length <= 3 && p.fac![0].name === 'derékhad'); }
    for (const a of Object.values(E.p)) { persons++; if (a.q) real++; }
    assert.ok(Object.keys(E.p).length <= 40, `${c.id}: ${Object.keys(E.p).length} szereplő`); assert.equal(E.log.length, 0, 'a kezdőnapon nincs szimulált esemény'); }
  assert.ok(countries >= 150, `országok pártokkal: ${countries}`); assert.ok(parties >= 550 && persons >= 2200, `pártok ${parties}, szereplők ${persons}`); assert.ok(real >= 250, `valós tisztségviselők: ${real}`);
  // a dokumentált kormány- és államfő valós személy marad: csak név, tisztség, hivatali kezdet és (ha ismert) születési év
  const g = w.countries.GBR, E = g.elite!, pm = E.p[E.hog!], king = E.p[E.hos!]; assert.equal(pm.name, g.leader); assert.equal(pm.q, g.leaderQ); assert.equal(king.name, g.head); assert.equal(king.q, g.headQ);
  assert.deepEqual(Object.keys(pm).sort(), ['born', 'fame', 'id', 'name', 'party', 'q', 'role', 'sex', 'since']); assert.ok(pm.since <= w.day);
  const rows = elitesOf(w, 'GBR'); assert.equal(rows[0].name, g.leader); assert.ok(rows[0].real && rows[0].hog && rows[0].traits.length === 0 && rows[0].pos === undefined && rows[0].style === undefined && rows[0].commit === undefined);
  assert.match(rows[0].note, /valós személy/); const fic = rows.find((x) => x.leader)!; assert.ok(!fic.real && fic.traits.length === 7 && fic.pos?.length === 4 && fic.note === 'kitalált szereplő');
  assert.equal(stanceOfReal(g.leaderQ!), undefined, 'valós személyhez nincs betöltött álláspont');
  // kitalált szereplő nem kaphatja ismert valós személy nevét
  const known = knownRealNames(); for (const c of others(w)) for (const a of Object.values(c.elite!.p)) if (!a.q) assert.ok(!known.has(a.name), `${c.id}: kitalált szereplő valós néven: ${a.name}`);
  // az elnöki rendszer államfője egyben a kormány vezetője
  const us = w.countries.USA.elite!; assert.equal(us.hos, us.hog); assert.equal(us.p[us.hog!].name, w.countries.USA.leader);
  // áramlatok a felületnek: az élükön kitalált szereplő
  const lf = lightFactions(w, 'GBR', big(g).id); assert.ok(lf.length >= 2 && lf.every((f) => f.head && f.share > 0)); assert.equal(careerOf(w, 'GBR', E.hog!).length, 0);
});

test('ismételhetőség: azonos mag azonos szereplőket és történetet ad, más mag másokat', () => {
  const a = game('elit-m1', 'DEU'), b = game('elit-m1', 'DEU'), c = game('elit-m2', 'DEU');
  const snap = (w: World): string => JSON.stringify(others(w).map((x) => [x.id, x.elite, x.leader, x.parties.map((p) => [p.id, p.leader, p.fac, p.coh])]));
  assert.equal(snap(a), snap(b)); run(a, 3); run(b, 3); assert.equal(snap(a), snap(b), 'három év után is azonos');
  assert.ok(eliteStats(a).events > 20, `események három év alatt: ${eliteStats(a).events}`);
  let same = 0, n = 0; const c0 = game('elit-m1', 'DEU');
  for (const x of others(c0)) for (const p of withParties(x)) { const q = c.countries[x.id].parties.find((y) => y.id === p.id); if (!q?.leader) continue; n++; if (x.elite!.p[p.leader!].name === c.countries[x.id].elite!.p[q.leader].name) same++; }
  assert.ok(n > 500 && same / n < 0.05, `más magnál azonos nevű pártelnök: ${same}/${n}`);
  invariants(a, '3 év');
});

test('régi mentés: a hiányzó réteg betöltéskor pótlódik, ugyanazzal az eredménnyel', () => {
  const w = game('elit-r'), before = JSON.stringify(w.countries.FRA.elite), facs = JSON.stringify(w.countries.FRA.parties.map((p) => [p.leader, p.fac]));
  for (const c of Object.values(w.countries)) { delete c.elite; for (const p of c.parties) { for (const k of ['leader', 'fac', 'coh', 'pk', 'lb', 'la', 'lc', 'fd', 'sd', 'lm'] as const) delete p[k]; } }
  ensurePolity(w); invariants(w, 'pótlás');
  assert.equal(JSON.stringify(w.countries.FRA.elite), before); assert.equal(JSON.stringify(w.countries.FRA.parties.map((p) => [p.leader, p.fac])), facs);
  assert.equal(w.countries[w.focus].elite, undefined, 'a játszott országban a teljes modell fut');
  // régi mentés, amelyben a szimuláció már kitalált kormányfőt nevezett meg: a név megmarad, a személy a kormány vezető pártjának elnöke lesz
  const c = w.countries.SWE; delete c.elite; for (const p of c.parties) { delete p.leader; delete p.fac; } delete c.leaderQ; c.leader = 'Próba Elnök';
  ensurePolity(w); const E = c.elite!, a = E.p[E.hog!], lead = [...c.parties].filter((p) => p.inGov).sort((x, y) => y.seats - x.seats)[0];
  assert.equal(a.name, 'Próba Elnök'); assert.ok(!a.q && a.t && a.role === 'L' && a.party === lead.id && lead.leader === a.id);
  run(w, 1); invariants(w, 'pótlás után egy évvel');
});

test('az elnök a saját álláspontja felé húzza a pártját, és a napló megnevezi az okot', () => {
  const w = game('elit-h'), c = w.countries.SWE, p = big(c), x = p.ideo!, L = c.elite!.p[p.leader!], e0 = x.v[D.econ], r0 = x.v[D.rad];
  L.pos![0] = Math.min(0.95, e0 + 0.25); L.st![0] = Math.min(0.95, r0 + 0.2); L.since = w.day; // új elnök, a pártjánál jóval piacpártibb és élesebb hangú
  for (let i = 0; i < 36; i++) { w.day += 30; stepElite(w, c, centreOf(c.parties)); flushT(x, w.day, 8); }
  assert.ok(x.v[D.econ] - e0 > 0.06, `gazdasági tengely: ${e0.toFixed(3)} → ${x.v[D.econ].toFixed(3)}`); assert.ok(x.v[D.econ] < L.pos![0], 'a párt nem ugrik át az elnök álláspontján');
  assert.ok(x.v[D.rad] - r0 > 0.03, `radikalizmus: ${r0.toFixed(3)} → ${x.v[D.rad].toFixed(3)}`);
  const ev = x.log.filter((e) => e.k === 'drift' && e.why?.includes(DRIVERS.leader)); assert.ok(ev.length >= 1, `napló: ${JSON.stringify(x.log)}`); assert.equal(DRIVERS.leader, 'a pártelnök irányvonala');
  // gyenge tekintélyű elnök megosztott pártban kevésbé húz
  const w2 = game('elit-h'), c2 = w2.countries.SWE, p2 = big(c2), x2 = p2.ideo!, L2 = c2.elite!.p[p2.leader!]; L2.pos![0] = L.pos![0]; L2.st![0] = L.st![0]; L2.since = w2.day; L2.t![2] = 0.1; L2.t![6] = 0.1; L2.el = [0, 3]; for (const f of p2.fac!) f.loyalty = 0.2;
  for (let i = 0; i < 12; i++) { w2.day += 30; stepElite(w2, c2, centreOf(c2.parties)); }
  const w3 = game('elit-h'), c3 = w3.countries.SWE, p3 = big(c3), x3 = p3.ideo!, L3 = c3.elite!.p[p3.leader!]; L3.pos![0] = L.pos![0]; L3.st![0] = L.st![0]; L3.since = w3.day; L3.t![2] = 0.9; L3.t![6] = 0.9; L3.el = [3, 0]; for (const f of p3.fac!) f.loyalty = 0.9;
  for (let i = 0; i < 12; i++) { w3.day += 30; stepElite(w3, c3, centreOf(c3.parties)); }
  assert.ok(x3.v[D.econ] - e0 > 1.5 * (x2.v[D.econ] - e0), `erős elnök ${(x3.v[D.econ] - e0).toFixed(4)}, gyenge elnök ${(x2.v[D.econ] - e0).toFixed(4)}`);
});

test('elnökválasztás: világos vereségből következik, és a kimenetele a jelöltektől és a párt profiljától függ', () => {
  // a) vereség nélkül nincs elnökválasztás; súlyos vereség és kormányvesztés után a pártok nagy részében van
  let none = 0, some = 0, n = 0;
  for (const seed of ['elit-c1', 'elit-c2']) { const w = game(seed);
    for (const id of ['GBR', 'FRA', 'ITA', 'ESP', 'POL', 'SWE', 'JPN', 'BRA', 'IND', 'CAN', 'AUS', 'NLD']) { const c = w.countries[id]; if (!c || id === w.focus) continue; const p = big(c), E = c.elite!, x = p.ideo!, centre = centreOf(c.parties), gains = c.parties.map((q) => ({ id: q.id, ideo: q.ideo, gain: q === p ? -0.1 : 0.02 }));
      const k0 = E.s.contest ?? 0; assert.equal(eliteAfterElection(w, c, p, { was: p.support, rel: 0.05, lostGov: false, gains, centre, year: 2030 }), null); if ((E.s.contest ?? 0) === k0) none++;
      const was = p.support; p.support = was * 0.5; x.lost = 1; n++;
      eliteAfterElection(w, c, p, { was, rel: -0.5, lostGov: true, gains, centre, year: 2030 }); if ((E.s.contest ?? 0) > k0) { some++; const e = E.log[E.log.length - 1]; assert.ok(e.why.some((t) => /választási vereség 2030/.test(t)), JSON.stringify(E.log.slice(-2))); } } }
  assert.equal(none, n, 'vereség nélkül nem volt elnökválasztás'); assert.ok(some >= 0.6 * n, `súlyos vereség után elnökválasztás: ${some}/${n}`);
  // b) két jelölt: az egyik a tagság súlypontján áll, a másik ott, ahová a szavazók távoztak. Elvhű pártban az első, gyakorlatias, kormányra törő pártban a második nyer.
  const wins = { hard: 0, prag: 0 };
  for (const mode of ['hard', 'prag'] as const) for (let i = 0; i < 6; i++) { const w = game('elit-d' + i), c = w.countries.SWE, p = big(c), E = c.elite!, x = p.ideo!, v = x.v, r = rngOf(w, 'elite');
    const centre = centreOf(c.parties), sg = centre[D.econ] >= v[D.econ] ? 1 : -1, rival = [...v]; rival[D.econ] = v[D.econ] + sg * 0.3; rival[D.rad] = v[D.rad]; v[D.prag] = mode === 'hard' ? 0.08 : 0.95; v[D.amb] = mode === 'hard' ? 0.2 : 0.95; // a szavazók a közép felé távoztak
    const fs = figs(c, p).slice(0, 2), [a, b] = fs; for (const o of figs(c, p).slice(2)) o.role = 'X'; for (const f of p.fac!) f.lean = [0, 0, 0, 0];
    for (const o of fs) { o.t = [0.7, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]; o.fame = 0.4; o.st = [v[D.rad], v[D.pop]]; } p.fac = [{ name: 'derékhad', share: 1, loyalty: 0.7, head: '', lean: [0, 0, 0, 0] }];
    a.pos = [v[0], v[1], v[2], v[3]]; b.pos = [v[0] + sg * 0.15, v[1], v[2], v[3]]; // b félúton a versenytárs felé
    const kind = contest(w, c, p, r, { why: ['próba'], resign: true, centre, rival });
    assert.ok(kind !== null); assert.ok([a.id, b.id].includes(p.leader!)); if (p.leader === (mode === 'hard' ? a.id : b.id)) wins[mode]++;
    const ev = eliteLog(w, 'SWE')[0]; assert.equal(ev.k, 'leader'); assert.ok(ev.why.length >= 2 && ev.why[0] === 'próba'); assert.match(ev.t, /kitalált szereplő/);
    assert.equal(E.p[p.leader!].role, 'L'); assert.ok(careerOf(w, 'SWE', p.leader!).some((s) => s.code === 'L')); }
  assert.ok(wins.hard >= 5 && wins.prag >= 5, `elvhű pártban a tagság jelöltje ${wins.hard}/6, gyakorlatias pártban a választható jelölt ${wins.prag}/6`);
  // b2) mély válságban az elvhű párt tagsága az élesebb hangú jelöltet választja; a gyakorlatias, kormányra törő párt ugyanott a szelídebbet
  const tone = { hard: 0, prag: 0 };
  for (const mode of ['hard', 'prag'] as const) for (let i = 0; i < 6; i++) { const w = game('elit-t' + i), c = w.countries.SWE, p = big(c), x = p.ideo!, v = x.v; c.satisfaction = 15; c.eco.unemp = 0.2;
    v[D.rad] = 0.6; v[D.prag] = mode === 'hard' ? 0.08 : 0.95; v[D.amb] = mode === 'hard' ? 0.2 : 0.95; const [a, b] = figs(c, p); for (const o of figs(c, p).slice(2)) o.role = 'X';
    for (const o of [a, b]) { o.t = [0.7, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5]; o.fame = 0.4; o.pos = [v[0], v[1], v[2], v[3]]; } p.fac = [{ name: 'derékhad', share: 1, loyalty: 0.7, head: '', lean: [0, 0, 0, 0] }];
    a.st = [0.7, v[D.pop]]; b.st = [0.5, v[D.pop]]; const kind = contest(w, c, p, rngOf(w, 'elite'), { why: ['próba'], resign: true, centre: centreOf(c.parties) });
    if (p.leader === a.id) { assert.equal(kind, 'rad'); if (mode === 'hard') tone.hard++; } else { assert.equal(kind, 'mod'); if (mode === 'prag') tone.prag++; } }
  assert.ok(tone.hard >= 5 && tone.prag >= 5, `válságban az elvhű párt élesebb hangú elnököt választott ${tone.hard}/6, a gyakorlatias szelídebbet ${tone.prag}/6`);
  // c) az irány a győztesből következik: a pártjánál szelídebb és a középhez közelebb álló elnök mérsékel, az élesebb és távolabb álló radikalizál
  for (const dir of [-1, 1]) { const w = game('elit-e'), c = w.countries.SWE, p = big(c), x = p.ideo!, v = x.v, centre = centreOf(c.parties), a = figs(c, p)[0]; for (const o of figs(c, p).slice(1)) o.role = 'X';
    a.pos = [0, 1, 2, 3].map((j) => v[j] - dir * 0.6 * (centre[j] - v[j])); a.st = [v[D.rad] + dir * 0.15, v[D.pop]]; const an0 = (x.an ?? [x.v0[D.rad], x.v0[D.pop]])[0];
    assert.equal(contest(w, c, p, rngOf(w, 'elite'), { why: ['próba'], resign: true, centre }), dir > 0 ? 'rad' : 'mod'); assert.ok((x.an![0] - an0) * dir > 0.05, 'a stílus alapvonala az új elnökkel mozdul'); }
});

test('szakadás: a hűtlen áramlat a vezetője mögött kiválik, az új párt az áramlat irányát viszi és a szülőpárt elkötelezettségét örökli', () => {
  const w = game('elit-s'), c = w.countries.SWE, p = big(c), E = c.elite!, x = p.ideo!; p.support = Math.max(p.support, 0.3);
  const head = figs(c, p).find((a) => a.id !== p.fac![0].head)!; head.pos = [x.v[0] + 0.14, x.v[1], x.v[2], x.v[3]]; head.t![0] = 0.9; head.t![1] = 0.1;
  p.fac = [{ ...p.fac![0], share: 0.6 }, { name: 'piacpárti szárny', share: 0.4, loyalty: 0.06, head: head.id, lean: [0.14, 0, 0, 0] }];
  const n0 = c.parties.length, sup0 = p.support, v0 = [...x.v]; let ok = false; for (let i = 0; i < 40 && !ok; i++) ok = splitWing(w, c, p, ['próba: eldöntetlen irányvita']);
  assert.ok(ok, 'a kiválás megtörtént'); assert.equal(c.parties.length, n0 + 1); const q = c.parties[c.parties.length - 1], y = q.ideo!;
  assert.equal(q.leader, head.id); assert.equal(head.party, q.id); assert.equal(head.role, 'L'); assert.ok(!q.documented && q.seats === 0);
  assert.ok(y.v[D.econ] - v0[D.econ] > 0.1, `az új párt az áramlat irányában áll: ${v0[D.econ].toFixed(2)} → ${y.v[D.econ].toFixed(2)}`); assert.ok(Math.abs(y.v[D.soc] - v0[D.soc]) < 0.05);
  assert.equal(y.v[D.dem], v0[D.dem]); assert.equal(y.v[D.law], v0[D.law]); // örökölt elkötelezettség
  assert.ok(q.support > 0.02 && Math.abs(q.support + p.support - sup0) < 1e-9, 'a támogatottság egy részét viszi magával'); assert.ok(!p.fac!.some((f) => f.head === head.id) && Math.abs(p.fac!.reduce((a, f) => a + f.share, 0) - 1) < 0.01);
  assert.ok(q.fac?.length === 1 && E.p[q.fac[0].head].party === q.id);
  const ev = eliteLog(w, 'SWE')[0]; assert.equal(ev.k, 'split'); assert.ok(ev.why.length >= 2 && ev.why.every((t) => t.length > 5)); assert.match(ev.t, /kitalált szereplő/);
  assert.ok(x.log.some((e) => e.k === 'split' && e.why?.length) && y.log.some((e) => e.k === 'founded' && e.why?.length)); assert.ok(careerOf(w, 'SWE', head.id).some((s) => s.code === 'S'));
  // szilárd hűségű áramlat nem válik ki
  const w2 = game('elit-s'), c2 = w2.countries.SWE, p2 = big(c2); for (const f of p2.fac!) f.loyalty = 0.9; let any = false; for (let i = 0; i < 40; i++) any = any || splitWing(w2, c2, p2, ['próba']); assert.ok(!any);
  invariants(w, 'szakadás után');
});

test('kormányváltás: a győztes párt elnöke lesz a kormányfő, ugyanaz a személy; valós elődjéről csak semleges esemény készül', () => {
  const w = game('elit-k'), c = w.countries.GBR, E = c.elite!, old = E.p[E.hog!], opp = [...withParties(c)].filter((p) => !p.inGov).sort((a, b) => b.support - a.support)[0], L = E.p[opp.leader!], q = c.leaderQ!;
  delete c.leaderQ; c.leader = hogOf(w, c, opp.id, ['próba: kormányváltás a választás után']);
  assert.equal(c.leader, L.name); assert.equal(E.hog, L.id); assert.equal(opp.leader, L.id); assert.equal(L.role, 'L'); assert.equal(c.leaderQ, undefined);
  assert.equal(old.q, q); assert.equal(old.role, 'X'); assert.ok(!old.t && !old.pos);
  const ev = eliteLog(w, 'GBR')[0]; assert.equal(ev.k, 'hog'); assert.ok(ev.t.includes(L.name) && ev.t.includes('kitalált szereplő') && ev.t.includes(`${old.name} távozott hivatalából (szimulált esemény)`)); assert.deepEqual(ev.why, ['az előző kormányfő távozott a tisztségből', 'próba: kormányváltás a választás után']);
  assert.ok(!/beteg|halál|elhunyt|botrány|bűn|lemond/i.test(ev.t)); assert.deepEqual(careerOf(w, 'GBR', old.id).map((s) => s.code), ['g']); assert.ok(careerOf(w, 'GBR', L.id).some((s) => s.code === 'G'));
  // teljes futás: a választáson kormányra kerülő párt elnöke lesz a kormányfő (nem új, véletlen név)
  const v = game('elit-k2', 'DEU'); run(v, 8); invariants(v, '8 év'); let changes = 0, byLeader = 0;
  // a krónika szerint: akit a választás után kormányfőnek neveztek, az a pártja elnöke volt (kezdettől, megválasztva, alapítóként vagy kiválás után); helykitöltő tömbnél párt nélküli új szereplő
  for (const x of others(v)) for (const e of x.elite!.log) if (e.k === 'hog' && e.why.some((t) => /kormányváltás a választás után|elnökválasztás/.test(t))) { const a: Pol | undefined = x.elite!.p[e.a![0]]; if (!a) continue; changes++;
    const codes = (a.car ?? []).map((s) => s[1]), wasLeader = a.role === 'L' || codes.some((k) => 'LNSl'.includes(k)); if (e.p ? wasLeader && codes.includes('G') : !a.party || wasLeader) byLeader++; }
  assert.ok(changes >= 20, `kormányváltások a krónikákban: ${changes}`); assert.equal(byLeader, changes, `pártelnökből lett kormányfő: ${byLeader}/${changes}`);
  // minden eseménynek van oka, és a valós személyekről csak a távozás ténye szerepel
  const st = eliteStats(v); assert.ok(st.events > 150 && st.whyShare === 1, `események ${st.events}, okkal ${st.withWhy}`); assert.ok(st.leaders > 20 && st.contests >= st.leaders && st.retirements > 20 && st.newFactions > 5, JSON.stringify(st));
  const real = new Set<string>(); for (const x of others(v)) for (const a of Object.values(x.elite!.p)) if (a.q) real.add(a.name);
  for (const x of others(v)) { for (const e of x.elite!.log) { assert.ok(e.why.length >= 1 && e.why.every((t) => typeof t === 'string' && t.length > 3), `${x.id}: ok nélküli esemény: ${e.t}`); assert.ok(!/undefined|NaN|\[object/.test(e.t + e.why.join(' ')), e.t);
      for (const nm of real) if (e.t.includes(nm)) assert.match(e.t, /távozott hivatalából \(szimulált esemény\)/, `valós személy nem semleges eseményben: ${e.t}`); if (e.k !== 'exit' && e.k !== 'hog' && e.k !== 'head') for (const id of e.a ?? []) assert.ok(!x.elite!.p[id]?.q, `valós személy pártesemenyben: ${e.t}`); }
    for (const p of x.parties) for (const e of p.ideo?.log ?? []) if (['leader', 'faction', 'split', 'merge'].includes(e.k) || (e.k === 'founded' && /Alapító|Kiválás .*vezetésével/.test(e.t))) assert.ok(e.why && e.why.length >= 1, `${x.id}/${p.short}: ${e.t}`); }
});

test('a kitalált kormányfő saját elkötelezettsége beleszámít a kormányoldaléba, a valósé nem', () => {
  const w = game('elit-g'), c = w.countries.SWE, lead = [...c.parties].filter((p) => p.inGov).sort((a, b) => b.seats - a.seats)[0];
  // a próba a mechanizmust vizsgálja, nem egy pálya véletlen értékeit: a kormánypártok elkötelezettsége legfeljebb 0,78, hogy az erősebb elkötelezettségű kormányfőnek legyen tere
  for (const p of c.parties) if (p.inGov && p.ideo) { p.ideo.v[D.dem] = Math.min(p.ideo.v[D.dem], 0.78); p.ideo.v[D.law] = Math.min(p.ideo.v[D.law], 0.78); }
  let s = 0, d = 0, l = 0; for (const p of c.parties) if (p.inGov && p.ideo) { const k = Math.max(1, p.seats); s += k; d += k * p.ideo.v[D.dem]; l += k * p.ideo.v[D.law]; }
  const g0 = govOf(w, c); assert.ok(c.leaderQ, 'a kezdőnapon dokumentált kormányfő'); assert.ok(Math.abs(g0.dem - d / s) < 1e-12 && Math.abs(g0.law - l / s) < 1e-12 && g0.hog === undefined, 'valós kormányfőnél csak a pártok értékei számítanak');
  delete c.leaderQ; c.leader = hogOf(w, c, lead.id, ['próba']); const a = c.elite!.p[c.elite!.hog!]; assert.ok(!a.q && a.cm);
  a.cm = [lead.ideo!.v[D.dem], lead.ideo!.v[D.law]]; const same = govOf(w, c); assert.equal(same.hog, undefined);
  a.cm = [Math.max(0.02, lead.ideo!.v[D.dem] - 0.4), Math.max(0.02, lead.ideo!.v[D.law] - 0.4)]; const weak = govOf(w, c);
  assert.ok(weak.dem < same.dem - 0.05 && weak.law < same.law - 0.05, `gyengébb elkötelezettségű kormányfő: ${same.dem.toFixed(2)} → ${weak.dem.toFixed(2)}`); assert.ok(weak.dem > a.cm[0], 'a pártok értéke továbbra is számít');
  assert.equal(weak.hog, `a kormányfő (${a.name}, kitalált szereplő) elkötelezettsége gyengébb a pártjáénál`); assert.ok((weak.hd ?? 0) < 0);
  a.cm = [Math.min(0.98, lead.ideo!.v[D.dem] + 0.15), Math.min(0.98, lead.ideo!.v[D.law] + 0.15)]; const strong = govOf(w, c); assert.ok(strong.dem > same.dem && /erősebb a pártjáénál/.test(strong.hog ?? ''));
  // erősebb vezetői képességű kormányfő személye többet számít
  a.cm = [0.1, 0.1]; a.t![6] = 0.1; const lo = govOf(w, c).dem; a.t![6] = 0.9; const hi = govOf(w, c).dem; assert.ok(hi < lo, `vezetői képesség 10/100: ${lo.toFixed(3)}, 90/100: ${hi.toFixed(3)}`);
});
