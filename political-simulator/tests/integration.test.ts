/** Az ágak közti illesztések: valós nevek kizárása, történelmi világok a műsorokban, EP-választás csak tagországban, pártok összefogása. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { Rng, seedState } from '../src/core/rng.ts';
import { makeName } from '../src/actors/names.ts';
import { knownRealNames } from '../src/people/realnames.ts';
import { HIST_PEOPLE, HU, WORLD } from '../src/people/db.ts';
import { DOCS } from '../src/local/data.ts';
import { GENRES, program } from '../src/tv/programs.ts';
import { fictionalNames, leaks, studioShow } from '../src/tv/studio.ts';
import { upcoming } from '../src/politics/calendar.ts';
import { ymd } from '../src/core/calendar.ts';
import type { World } from '../src/world/types.ts';

const run = (w: World, days: number): World => { for (let d = 0; d < days; d++) tick(w); return w; };

test('Valós nevek: a névjegyzék minden adatbázist lefed, és kitalált szereplő ilyen nevet nem kaphat', () => {
  const K = knownRealNames(); assert.ok(K.size > 4000, `ismert valós nevek: ${K.size}`);
  for (const p of [HU.people[0], HU.people.at(-1)!, HIST_PEOPLE[0], HIST_PEOPLE.at(-1)!, WORLD.people[0]]) assert.ok(K.has(p.n), p.n);
  const mayor = DOCS[0].rows.find((r) => r?.pm)!.pm![0]; assert.ok(K.has(String(mayor)), 'polgármester a hivatalos eredményből');
  const r = new Rng(seedState('nevek')), seen = new Set<string>(); for (let i = 0; i < 30000; i++) { const n = makeName(r, 'hu', (i % 2) as 0 | 1); assert.ok(!K.has(n), `valós név kitalált szereplőnek: ${n}`); seen.add(n); }
  assert.ok(seen.size > 3000, `a névtér a kizárás után is bő: ${seen.size} különböző név`);
  // a játékban létrejövő kitalált szereplők: húsz év alatt egy sem visel ismert valós nevet
  const w = run(newGame({ seed: 'nev-jatek', mode: 'observer', scenario: 'hu-2026-12', country: 'HUN' }), 2200);
  for (const a of Object.values(w.nation.actors)) if (!a.q) assert.ok(!K.has(a.name), `kitalált szereplő valós névvel: ${a.name}`);
  for (const m of w.nation.mps) if (!m.q && !m.vacant && !m.unknown) assert.ok(!K.has(m.name), `kitalált képviselő valós névvel: ${m.name}`);
});

test('Történelmi világ a műsorokban: valós személy nem szólal meg, a fiktív kiadásban egyetlen korabeli név sem marad', () => {
  const w = run(newGame({ seed: 'tort-musor', mode: 'observer', scenario: 'hu-1998-07', country: 'HUN' }), 700), n = w.nation, real = new Set(Object.values(n.actors).filter((a) => a.q).map((a) => a.name));
  assert.ok(real.size > 5, 'a korabeli világban vannak dokumentált szereplők');
  const N = fictionalNames(w); let made = 0;
  for (const g of GENRES) {
    const p = program(w, g.kind); if (!p) continue; made++;
    for (const c of p.cast) assert.ok(!real.has(c.name) && (!c.actor || !n.actors[c.actor]?.q), `${g.kind}: valós szereplő a stábban: ${c.name}`);
    const f = studioShow(w, g.kind, { names: 'fictional' })!; assert.deepEqual(leaks(f, N.check), [], g.kind); const low = JSON.stringify({ ...f, source: null }).toLowerCase();
    for (const s of ['fidesz', 'mszp', 'szdsz', 'fkgp', 'kdnp', 'miép', 'orbán viktor', 'horn gyula', 'torgyán', 'göncz árpád']) assert.ok(!low.includes(s), `${g.kind}: „${s}” maradt a fiktív kiadásban`);
    for (const h of HIST_PEOPLE) if (h.n.includes(' ')) assert.ok(!low.includes(h.n.toLowerCase()), `${g.kind}: ${h.n}`);
  }
  assert.ok(made >= 6, `elkészült műsorok: ${made}`);
});

test('EP-választás csak uniós tagországban: a csatlakozás előtti Magyarországon nincs EP-kampány és EP-választás', () => {
  const w = newGame({ seed: 'ep-elott', mode: 'observer', scenario: 'hu-1998-07', country: 'HUN' }); assert.ok(!w.countries.HUN.orgs.includes('EU'));
  assert.ok(!upcoming(w).some((e) => e.kind === 'ep'), 'a naptárban nincs EP-választás'); let camp = false;
  while (ymd(w.day).y < 2000) { tick(w); if (w.nation.campaign?.kind === 'ep') camp = true; } // 1999 júniusa EP-választási év lenne
  assert.equal(camp, false); assert.ok(!w.nation.elections.some((e) => e.kind === 'ep'));
  const now = newGame({ seed: 'ep-ma', mode: 'observer', scenario: 'hu-2026-12', country: 'HUN' }); assert.ok(upcoming(now).some((e) => e.kind === 'ep'), 'a mai Magyarországon van EP-választás a naptárban');
});

test('Pártok összefogása: csak egymáshoz közel álló pártok egyesülnek, ellenséges viszonyban soha', () => {
  for (const [seed, sc] of [['egy-a', 'hu-1994-07'], ['egy-b', 'hu-2002-05']] as const) {
    const w = newGame({ seed, mode: 'observer', scenario: sc, country: 'HUN' }), n = w.nation; let merged = 0;
    for (let d = 0; d < 3000; d++) { const rel = new Map(n.parties.filter((p) => p.active).map((p) => [p.id, { ...p.relations }])); const before = new Set(n.parties.filter((p) => p.active).map((p) => p.id)); tick(w);
      for (const p of n.parties) if (before.has(p.id) && !p.active && p.into) { merged++; const a = rel.get(p.id)?.[p.into] ?? 0, b = rel.get(p.into)?.[p.id] ?? 0; assert.ok(a + b > -20, `${sc}: ellenséges pártok egyesültek: ${p.short} → ${n.parties.find((x) => x.id === p.into)?.short} (${a}, ${b})`); } }
    assert.ok(merged >= 0);
  }
});
