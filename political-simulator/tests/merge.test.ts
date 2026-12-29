import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec } from '../src/game/commands.ts'; import { stateHash } from '../src/core/hash.ts';
import { kin, members, mergeable, together } from '../src/politics/merge.ts'; import { activeParties, tally } from '../src/society/model.ts'; import { inGov, seatsOf } from '../src/game/context.ts'; import { NightDesk } from '../src/tv/rundown.ts'; import type { World } from '../src/world/types.ts';

const cfg = (o: Partial<NewGame> = {}): NewGame => ({ seed: 'egyesülés', mode: 'sandbox', country: 'HUN', scenario: 'hu-2018-05', character: { name: 'Próba Klára', sex: 1, age: 41, focus: 'orator', issue: 'health' }, party: { id: 'MSZP' }, ...o });
const opposition = (w: World): string[] => mergeable(w.nation).filter((p) => !inGov(w.nation, p.id)).map((p) => p.id);
const until = (w: World, f: () => boolean, max: number): void => { let k = 0; while (!f() && k++ < max) tick(w); assert.ok(f(), `a várt állapot nem állt be ${max} nap alatt`); };
/** a beolvadt pártra az élő állapot egyetlen pontja sem hivatkozhat */
function clean(w: World, gone: string[]): void {
  const n = w.nation, bad: string[] = [], G = new Set(gone), walk = (x: unknown, p: string): void => { if (typeof x === 'string') { if (G.has(x)) bad.push(p); } else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (G.has(k)) bad.push(`${p}.${k}`); walk(v, `${p}.${k}`); } };
  walk({ support: n.support, mps: n.mps, cons: n.cons, groups: n.groups, regions: n.regions, local: n.localControl, gov: n.government, form: n.formation, camp: n.campaign, polls: n.polls, sit: n.situations, sched: n.schedule, thr: n.threads.filter((t) => !t.over), bills: n.bills.filter((b) => !['law', 'rejected', 'withdrawn'].includes(b.stage)), act: Object.values(n.actors).map((a) => a.party), rel: n.parties.filter((p) => p.active).map((p) => p.relations) }, '');
  assert.deepEqual(bad.slice(0, 5), []); assert.equal(n.mps.length, w.countries[n.id].inst.lower.seats); assert.ok(Math.abs(Object.values(n.support).reduce((a, b) => a + b, 0) - 1) < 1e-9);
}

test('2018: a teljes ellenzék egy pártban, körzetenként pontosan összeadva', () => {
  const w = newGame(cfg()), n = w.nation, ids = opposition(w), live = activeParties(n), t0 = tally(n, live, 'list'), seats = ids.reduce((s, p) => s + seatsOf(n, p), 0), e0 = JSON.stringify(n.elections), sum = ids.reduce((s, p) => s + t0.national[p], 0), s0 = ids.reduce((s, p) => s + (n.series.v['p:' + p]?.at(-1) ?? 0), 0);
  assert.deepEqual([...ids].sort(), ['DK', 'JOBBIK', 'LMP', 'MKKP', 'MOM', 'MSZP']);
  const r = exec(w, { k: 'merge', ids, lead: 'JOBBIK', name: 'Közös Ellenzék', short: 'Közös Ellenzék', color: '#2f8f6b' }); assert.ok(r.ok, r.text);
  const P = n.parties.find((p) => p.id === 'MSZP')!, now = activeParties(n), t1 = tally(n, now, 'list'); assert.equal(P.leader, w.player!.actor, 'a játékos vezeti az új pártot'); assert.equal(P.name, 'Közös Ellenzék'); assert.equal(P.color, '#2f8f6b'); assert.equal(P.threshold, 0.05);
  n.cons.forEach((_, i) => now.forEach((p, k) => { const was = (p === 'MSZP' ? ids : [p]).reduce((s, q) => s + t0.cons[i][live.indexOf(q)], 0); assert.ok(Math.abs(t1.cons[i][k] - was) < 1e-4, `${n.cons[i].id} ${p}: ${was} → ${t1.cons[i][k]}`); }));
  assert.ok(Math.abs(n.support.MSZP - sum) < 1e-4); assert.equal(seatsOf(n, 'MSZP'), seats); assert.equal(JSON.stringify(n.elections), e0, 'a dokumentált eredmény nem változhat'); assert.ok(Math.abs((n.series.v['p:MSZP']?.at(-1) ?? 0) - s0) < 1e-3);
  assert.ok(n.effect.loose < 0.6, 'két tábor mellett szorosabb a pártkötődés');
  clean(w, ids.filter((x) => x !== 'MSZP')); assert.ok(Math.abs(together(n.elections[0].list, kin(n, 'MSZP'))! - 0.482) < 1e-9);
  until(w, () => n.elections.some((e) => e.kind === 'parliament' && e.simulated), 1500); const e = n.elections.at(-1)!; assert.equal(Object.values(e.seats).reduce((a, b) => a + b, 0), 199); assert.ok(!Object.keys(e.list).some((p) => ids.includes(p) && p !== 'MSZP')); assert.ok(e.seats.MSZP > 40);
  assert.deepEqual(members(n, e, 'MSZP').sort(), [...ids].sort()); assert.ok(new NightDesk(w, e).prog); for (let i = 0; i < 400; i++) tick(w);
});
test('feltételek: csak homokozóban, legalább két párt, és valakinek kívül kell maradnia', () => {
  const real = newGame(cfg({ mode: 'alt' })); assert.equal(exec(real, { k: 'merge', ids: ['DK', 'LMP'] }).ok, false);
  const w = newGame(cfg()), h = stateHash(w); for (const ids of [[], ['DK'], ['DK', 'DK'], ['DK', 'EGYEB'], ['DK', 'nincs'], mergeable(w.nation).map((p) => p.id)]) assert.equal(exec(w, { k: 'merge', ids }).ok, false); assert.equal(stateHash(w), h, 'az elutasított parancs nem változtathat a világon');
  assert.ok(exec(w, { k: 'merge', ids: ['LMP', 'DK'], lead: 'DK' }).ok); const P = w.nation.parties.find((p) => p.id === 'DK')!; assert.equal(P.short, 'LMP–DK'); assert.equal(w.player!.party, 'MSZP'); assert.ok(exec(w, { k: 'merge', ids: ['DK', 'MOM'], short: 'Hárman' }).ok); assert.deepEqual([...kin(w.nation, 'DK')].sort(), ['DK', 'LMP', 'MOM']); clean(w, ['LMP', 'MOM']);
});
test('összevonás kampányban, kormányalakítás alatt és kormánypártok között, mentéssel és visszajátszással', () => {
  const o = cfg({ seed: 'közben', scenario: 'hu-2022-05', party: { id: 'DK' } }), a = newGame(o), n = a.nation, small = (): string[] => mergeable(n).sort((x, y) => n.support[x.id] - n.support[y.id]).slice(0, 2).map((p) => p.id), go = (ids: string[]): void => { const r = exec(a, { k: 'merge', ids }); assert.ok(r.ok, r.text); clean(a, ids.filter((x) => !activeParties(n).includes(x))); };
  until(a, () => !!n.campaign && n.campaign.kind === 'parliament', 1500); go(small()); for (let i = 0; i < 9; i++) tick(a);
  until(a, () => !!n.formation, 120); go(small()); until(a, () => !n.formation && !!n.government && !n.government.caretaker, 400); const rest = mergeable(n); if (rest.length > 2) go([n.government!.parties[0], rest.find((p) => p.id !== n.government!.parties[0])!.id]); for (let i = 0; i < 200; i++) tick(a);
  const b = newGame(o), q = [...a.commands], c = JSON.parse(JSON.stringify(a)) as World; while (b.day < a.day) { tick(b); while (q.length && q[0].day === b.day) exec(b, q.shift()!.c); } assert.equal(stateHash(a), stateHash(b)); for (let i = 0; i < 60; i++) { tick(a); tick(c); } assert.equal(stateHash(a), stateHash(c));
});
