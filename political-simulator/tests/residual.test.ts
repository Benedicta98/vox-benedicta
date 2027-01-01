import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { seatsOf } from '../src/game/context.ts';
import { REST_BLOC, RULING_BLOC, isResidual, isRulingBloc, residualId, residualName } from '../src/world/residual.ts';
import { lightCoalition, noContest, presidentialVote } from '../src/polity/regime.ts'; import { entryChance, unorganised } from '../src/polity/renewal.ts';
import { parliamentaryElection, presidentVote } from '../src/politics/election.ts'; import { rngOf } from '../src/game/context.ts'; import { refreshSupport } from '../src/society/model.ts';
import type { World } from '../src/world/types.ts';

// Gyűjtősor („egyéb”, függetlenek): egyetlen meghatározás, nem kormányoz egyik modellben sem, és ha nagyra nő, a meglévő folyamatokon át valódi párt születik belőle.
const two = (w: World): string[] => Object.values(w.countries).filter((c) => c.parties.some((p) => p.name === REST_BLOC)).map((c) => c.id);

test('a meghatározás: a jelölt sor, a régi mentés sorai, és ami nem gyűjtősor', () => {
  const yes: [string, string][] = [['EGYEB', 'Other'], ['EGYEB', 'Others'], ['EGYEB', 'Egyéb'], ['EGYEB', 'Független és egyéb képviselők'], ['NEMZ', 'Independents'], ['NEMZ', 'Independent Deputies'], ['NEMZ', 'Nemzetiségi képviselő (MNOÖ)'], ['NEMZ', 'Other: nemzetiségi listák'], ['TUN-1', REST_BLOC], ['BLR-3', 'Non-partisans'], ['ABC-4', 'Other']];
  for (const [id, name] of yes) assert.ok(isResidual({ id, name }), `${id} ${name}`);
  const no: [string, string][] = [['TUN-0', RULING_BLOC], ['NEMZ', 'Independent Democratic Alliance'], ['NEMZ', 'Independent Patriots of Change'], ['ISL-1', 'Independence Party'], ['CZE-2', 'Mayors and Independents'], ['FKGP', 'Független Kisgazda-, Földmunkás- és Polgári Párt'], ['P12', 'Independents'], ['TUN-n203004', 'Új Lendület']];
  for (const [id, name] of no) assert.ok(!isResidual({ id, name }), `${id} ${name}`);
  assert.ok(isResidual({ id: 'X', name: 'X', rest: 1 })); assert.ok(isRulingBloc({ id: 'TUN-0', name: RULING_BLOC })); assert.ok(!residualName('Independence Party')); assert.ok(residualId([], 'EGYEB')); assert.ok(!residualId([{ id: 'A', name: 'A' }], 'A'));
});
test('a kezdőnapon minden gyűjtősor meg van jelölve, egyik sem kormányoz, és nincs elnöke, profilja, áramlata', () => {
  const w = newGame({ seed: 'gyujto-1', mode: 'observer', country: 'TUN' }); for (let d = 0; d < 40; d++) tick(w); let k = 0;
  for (const c of Object.values(w.countries)) { assert.ok(c.parties.some((p) => !isResidual(p)), `${c.id}: van legalább egy párt`);
    for (const p of c.parties) if (isResidual(p)) { k++; assert.equal(p.rest, 1, c.id + p.name); assert.ok(!p.inGov && !p.ideo && !p.leader && !p.fac?.length, `${c.id} ${p.name}`); } }
  assert.ok(k > 120, String(k)); assert.equal(two(w).length, 32); /* pártadat nélküli országok; Banglades, Guinea és Venezuela 2027 januárjától pártsorokkal áll */
  for (const p of w.nation.parties) if (isResidual(p)) assert.ok(!p.leader && !p.factions.length && !p.ideo && !p.pledges.length, p.name);
});
test('könnyű modell: a legnagyobb gyűjtősor sem alakít kormányt, nem lép be, és elnököt sem ad', () => {
  const w = newGame({ seed: 'gyujto-2', mode: 'observer', country: 'HUN' });
  for (const c of Object.values(w.countries)) { if (!c.parties.some(isResidual)) continue;
    for (const p of c.parties) { p.seats = isResidual(p) ? 100 : 5; p.support = isResidual(p) ? 0.8 : 0.1; }
    const o = [...c.parties].sort((a, b) => b.seats - a.seats), S = o.reduce((a, p) => a + p.seats, 0), res = new Set(c.parties.filter(isResidual).map((p) => p.id));
    for (const single of [true, false]) { const g = lightCoalition(c, o, S, single); assert.ok(g.size > 0 && [...g].every((id) => !res.has(id)), c.id); }
    const v = presidentialVote(c, new Map(c.parties.map((p) => [p.id, p.support])))!; assert.ok(!isResidual(v.win), c.id); assert.ok(v.share < 1, `${c.id}: az „egyéb” szavazatok beleszámítanak az arányba`); }
});
test('játszott ország: a gyűjtősor a legtöbb mandátummal sem kap felkérést, nem nyer választást, és elnököt sem ad; a rá adott szavazat számít', () => {
  for (const id of ['TUN', 'KIR']) { const w = newGame({ seed: 'gyujto-3', mode: 'observer', country: id }), n = w.nation; for (let d = 0; d < 5; d++) tick(w);
    const rest = n.parties.find(isResidual)!; for (const c of n.cons) c.base[rest.id] = (c.base[rest.id] ?? 0) + 2; refreshSupport(w);
    assert.ok(n.support[rest.id] > 0.6, `${id}: ${n.support[rest.id]}`);
    const v = presidentVote(w, rngOf(w, 'proba')); assert.notEqual(v.winner, rest.id); assert.ok(v.first[rest.id] > 0.5);
    parliamentaryElection(w); assert.ok(seatsOf(n, rest.id) * 2 > n.mps.length, `${id}: a mandátumok többsége a gyűjtősoré`); assert.notEqual(n.formation?.formateur, rest.id);
    for (let d = 0; d < 260; d++) { tick(w); assert.ok(!n.government!.parties.includes(rest.id)); }
    assert.ok(!n.government!.caretaker && !n.formation, `${id}: kisebbségi kormány alakult, nincs végtelen választási sor`); assert.ok(!n.chron!.some((x) => x.kind === 'election' && x.party === rest.id)); }
});
test('a nagyra nőtt gyűjtősorból a meglévő megújulás alapít pártot: versenyben van esélye, zárt rendszerben nincs', () => {
  const w = newGame({ seed: 'gyujto-4', mode: 'observer', country: 'HUN' }); for (let d = 0; d < 40; d++) tick(w); let open = 0;
  for (const id of two(w)) { const c = w.countries[id], free = !noContest(c) && c.inst.lower.elected && c.inst.electoral.kind !== 'none' && c.inst.system !== 'oneparty', h = entryChance(w, c).h;
    if (!free) { assert.equal(h, 0, id); continue; } open++; assert.ok(h > 0, id);
    const A = c.parties.find((p) => !isResidual(p))!, B = c.parties.find(isResidual)!, t = A.support + B.support; B.support = 0.1 * t; A.support = 0.9 * t; const lo = entryChance(w, c).h; B.support = 0.7 * t; A.support = 0.3 * t; assert.ok(unorganised(c) > 0.6); assert.ok(entryChance(w, c).h > lo, `${id}: nagyobb gyűjtősor, nagyobb esély`); }
  assert.ok(open >= 8, String(open));
  const born = new Set<string>(); for (let d = 0; d < 6 * 365; d++) { tick(w); if (d % 30) continue; for (const c of Object.values(w.countries)) for (const p of c.parties) { assert.ok(!(p.inGov && isResidual(p)), `${c.id}: gyűjtősor a kormányban`); if (/-n\d{6}$/.test(p.id) && c.parties.some((q) => q.name === REST_BLOC)) { born.add(c.id); if (c.id !== w.focus && p.ideo) assert.ok(p.leader, p.name); } } }
  assert.ok(born.size >= 4, `új párt a kétsoros országokban: ${[...born].join(' ')}`);
});
test('régi mentés: a kormányzó gyűjtősor a betöltés után kikerül a kormányból', () => {
  const w = newGame({ seed: 'gyujto-5', mode: 'observer', country: 'JOR' }); for (let d = 0; d < 40; d++) tick(w);
  const c = w.countries.TUN; for (const p of c.parties) { delete p.rest; p.inGov = isResidual(p); } for (const p of w.nation.parties) delete p.rest;
  w.nation.government!.parties = [w.nation.parties.find(isResidual)!.id]; for (let d = 0; d < 120; d++) tick(w);
  assert.ok(c.parties.every((p) => p.inGov === !isResidual(p) || p.born)); assert.ok(!residualId(w.nation.parties, w.nation.government!.parties[0]));
});
