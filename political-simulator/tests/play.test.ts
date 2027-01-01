import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec } from '../src/game/commands.ts'; import { buildReveal, revealAt } from '../src/politics/reveal.ts'; import { demands } from '../src/politics/formation.ts';
import type { World } from '../src/world/types.ts';
const until = (w: World, f: () => boolean, max: number) => { let k = 0; while (!f() && k++ < max) tick(w); assert.ok(f(), 'a várt állapot nem állt be ' + max + ' nap alatt'); };

test('teljes ciklus: kampány → választás → kormányalakítás → költségvetés és törvények → következő választás', () => {
  const w = newGame({ seed: 'cycle', mode: 'real', country: 'HUN', character: { name: 'Próba Klára', sex: 1, age: 41, focus: 'expert', issue: 'health' }, party: { id: 'TISZA' } }), n = w.nation;
  assert.equal(n.government!.pm, w.player!.actor); assert.ok(exec(w, { k: 'bill', changes: [{ policy: 'hospitals', to: n.policy.hospitals + 0.3 }] }).ok); const b = n.bills.at(-1)!; until(w, () => ['law', 'rejected'].includes(b.stage), 160); assert.ok(b.votes && b.votes.yes + b.votes.no + b.votes.abstain <= 199); assert.equal(b.votes!.seats!.length, 199);
  until(w, () => n.campaign?.kind === 'parliament', 1400); assert.ok(exec(w, { k: 'plan', plan: { message: 'health', ground: 0.6, media: 0.3, digital: 0.1 } }).ok);
  until(w, () => n.elections.some((e) => e.kind === 'parliament' && e.simulated), 90); const e = n.elections.at(-1)!; assert.equal(Object.values(e.seats).reduce((a, x) => a + x, 0), 199); assert.equal(n.mps.length, 199);
  const R = buildReveal(n, e), half = revealAt(R, 53), full = revealAt(R, R.steps); assert.equal(half.opened, 53); assert.equal(half.seatsOpen, 53); assert.deepEqual(full.seats, e.seats);
  const no = n.government!.no; until(w, () => n.government!.no > no && !n.government!.caretaker, 220); assert.equal(n.government!.ministers.length, 13); until(w, () => n.budget.year === new Date(w.day * 864e5).getUTCFullYear() && n.budget.day > e.day, 420);
});
test('új párt alapítása, kampányolás, megmérettetés', () => {
  const w = newGame({ seed: 'founder', mode: 'alt', scenario: 'hu-2022-05', country: 'HUN', character: { name: 'Alapító Áron', sex: 0, age: 38, focus: 'orator', issue: 'housing' }, party: { name: 'Lakható Ország', short: 'LO', color: '#d8a13a', issue: 'housing', urban: 0.5 } }), n = w.nation, p = w.player!.party!;
  const s0 = n.support[p]; assert.ok(s0 > 0.005 && s0 < 0.12, `induló ${s0}`);
  for (let d = 0; d < 900; d++) { tick(w); exec(w, { k: 'act', id: d % 3 ? 'visit' : 'speech', issue: 'housing', region: n.regions[d % 20].id }); if (d % 40 === 0) exec(w, { k: 'act', id: 'organise', region: n.regions[(d / 40) % 20].id }); const s = n.situations.find((x) => x.mine); if (s) exec(w, { k: 'decide', id: s.id, opt: s.options[0].id }); }
  console.log(`   saját párt: ${(s0 * 100).toFixed(1)}% → ${(n.support[p] * 100).toFixed(1)}%, szervezet ${(n.parties.find((x) => x.id === p)!.org * 100).toFixed(0)}%`); assert.ok(n.support[p] > s0);
});
test('koalíciós alku: többség nélkül a partner a kívánságaihoz méri az ajánlatot', () => {
  let hit = false; for (let k = 0; k < 14 && !hit; k++) { const w = newGame({ seed: 'coal' + k, mode: 'observer', country: 'DEU' }), n = w.nation; let g = 0; while (!n.formation && g++ < 1500) tick(w); if (!n.formation || n.formation.done) continue; const f = n.formation, q = n.parties.find((p) => p.id !== f.formateur && n.mps.some((m) => m.party === p.id))!; assert.ok(demands(w, q).posts.length >= 1); until(w, () => !n.formation, 260); hit = true; assert.ok(n.government!.parties.length >= 1); }
  assert.ok(hit);
});
for (const id of ['DEU', 'FRA', 'GBR', 'USA', 'POL', 'JPN', 'BRA', 'IND', 'SWE', 'KEN']) test(`általános országmodul egy teljes cikluson át: ${id}`, () => { const w = newGame({ seed: 'g' + id, mode: 'observer', country: id }), n = w.nation, S = w.countries[id].inst.lower.seats; for (let d = 0; d < 365 * 6; d++) tick(w); const e = n.elections.filter((x) => x.kind === 'parliament' && x.simulated).at(-1); assert.ok(e, 'volt választás'); assert.equal(Object.values(e!.seats).reduce((a, b) => a + b, 0), S); assert.ok(n.government!.pm && n.actors[n.government!.pm]); });
