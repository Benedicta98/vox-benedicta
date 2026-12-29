import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countPlurality, dhondt, hungarian, largestRemainder, mmp, passes, sainteLague } from '../src/institutions/electoral.ts';
import { Rng } from '../src/core/rng.ts';
import { newGame } from '../src/game/newgame.ts';
import { SCENARIOS } from '../src/institutions/modules/hungary.ts';
import { OEVK } from '../src/world/nation.ts';

test("d'Hondt: tankönyvi példa (100/80/30/20 ezer, 8 hely)", () => {
  const r = dhondt([{ id: 'A', votes: 100000 }, { id: 'B', votes: 80000 }, { id: 'C', votes: 30000 }, { id: 'D', votes: 20000 }], 8);
  assert.deepEqual([...r.values()], [4, 3, 1, 0]);
});
test('Sainte-Laguë és Hare: tankönyvi példák', () => {
  const l = [{ id: 'A', votes: 53000 }, { id: 'B', votes: 24000 }, { id: 'C', votes: 23000 }];
  assert.deepEqual([...sainteLague(l, 7).values()], [3, 2, 2]);
  const h = largestRemainder([{ id: 'Y', votes: 47000 }, { id: 'W', votes: 16000 }, { id: 'R', votes: 15800 }, { id: 'G', votes: 12000 }, { id: 'B', votes: 6100 }, { id: 'P', votes: 3100 }], 10);
  assert.deepEqual([...h.values()], [5, 2, 1, 1, 1, 0]);
});

// A 2022-es és a 2026-os hivatalos adatok forrása: docs/ADATFORRASOK.md
test('2022: a hivatalos lista- és töredékszavazatokból a hivatalos listás mandátumok (48/38/6 + 1 német)', () => {
  const r = hungarian({
    lists: [{ id: 'FIDESZ', votes: 3060706, parties: 2 }, { id: 'EGYSEG', votes: 1947331, threshold: 0.15 }, { id: 'MH', votes: 332487 }, { id: 'MKKP', votes: 185052 }, { id: 'EGYEB', votes: 98649, threshold: 0.99 }, { id: 'MNOO', votes: 24630, minority: true }],
    constituencies: [], fragments: { FIDESZ: 1330256, EGYSEG: 1579149, MH: 307064 },
  });
  assert.deepEqual(r.list, { MNOO: 1, FIDESZ: 48, EGYSEG: 38, MH: 6 });
  assert.equal(Object.values(r.list).reduce((a, b) => a + b, 0), 93);
});
// Nyers bemenet: az NVI körzeti egyéni és vármegyei listás szavazatai (data/hu/oevk.json) és a levélszavazatok.
test('2026: a 106 körzet hivatalos szavazataiból a motor a kihirdetett eredményt adja (töredék, kvóta, 141/52/6)', () => {
  const post: Record<string, number> = SCENARIOS.find((x) => x.id === 'hu-2026-12')!.postal, votes: Record<string, number> = { ...post };
  for (const v of Object.values(OEVK.results.list26)) for (const [k, x] of Object.entries(v)) votes[k] = (votes[k] ?? 0) + x;
  assert.deepEqual(votes, { TISZA: 3385890, FIDESZ: 2458337, MH: 358372, DK: 70298, MKKP: 51965, EGYEB: 41871 }); // az utóbbi a tizenkét nemzetiségi lista
  const r = hungarian({
    lists: [{ id: 'TISZA', votes: votes.TISZA }, { id: 'FIDESZ', votes: votes.FIDESZ, parties: 2 }, { id: 'MH', votes: votes.MH }, { id: 'DK', votes: votes.DK }, { id: 'MKKP', votes: votes.MKKP }, { id: 'N1', votes: 20935, minority: true }, { id: 'N2', votes: 20936, minority: true }],
    constituencies: OEVK.rows.map((o) => countPlurality(o.id, o.region, OEVK.results.smc26[o.id])),
  });
  assert.deepEqual(r.smc, { TISZA: 96, FIDESZ: 10 });
  assert.deepEqual([votes.TISZA + r.fragments.TISZA, votes.FIDESZ + r.fragments.FIDESZ, votes.MH + r.fragments.MH], [4750673, 4440872, 703624]);
  assert.equal(r.preferentialQuota, 26712);
  assert.deepEqual(r.list, { TISZA: 45, FIDESZ: 42, MH: 6 });
});
test('a kiinduló támogatottság a dokumentált arányokat, a térkép a hivatalos győzteseket adja', () => {
  for (const sc of SCENARIOS) {
    const n = newGame({ seed: 'doc', mode: 'observer', country: 'HUN', scenario: sc.id }).nation, w = n.elections[0].winners!, cnt: Record<string, number> = {};
    for (const p of Object.values(w)) cnt[p] = (cnt[p] ?? 0) + 1;
    assert.equal(Object.keys(w).length, 106); for (const p of sc.parties) if (p.smc) assert.equal(cnt[p.id], p.smc, sc.id + ' ' + p.id);
    const total = sc.parties.reduce((a, p) => a + p.list, 0);
    if (sc.id !== 'hu-2026-12') { for (const p of sc.parties) assert.ok(Math.abs(n.support[p.id] - p.list / total) < 0.006, `${sc.id} ${p.id}: ${n.support[p.id]} / ${p.list / total}`); continue; }
    const home: Record<string, number> = {}; for (const v of Object.values(OEVK.results.list26)) for (const [k, x] of Object.entries(v)) if (k !== 'EGYEB') home[k] = (home[k] ?? 0) + x;
    const all = Object.values(home).reduce((a, b) => a + b, 0); for (const k in home) assert.ok(Math.abs(n.support[k] - home[k] / all) < 0.006, `${k}: ${n.support[k]} / ${home[k] / all}`);
    for (const [id, v] of Object.entries(OEVK.results.smc26)) assert.equal(w[id], Object.entries(v).sort((a, b) => b[1] - a[1])[0][0]);
  }
});
test('töredékszavazat: vesztes szavazat + győztes többlete a második hely + 1 fölött', () => {
  const c = countPlurality('X', 'r', { A: 30000, B: 20000, C: 5000 });
  const r = hungarian({ lists: [{ id: 'A', votes: 100 }, { id: 'B', votes: 100 }, { id: 'C', votes: 100 }], constituencies: [c] });
  assert.deepEqual(r.fragments, { A: 9999, B: 20000, C: 5000 });
  assert.equal(r.smc.A, 1);
});
test('küszöbök: 5 / 10 / 15 százalék a listaállítók száma szerint', () => {
  const mk = (parties: number, v: number) => hungarian({ lists: [{ id: 'A', votes: 1000 - v }, { id: 'K', votes: v, parties }], constituencies: [] }).qualified.includes('K');
  assert.deepEqual([mk(1, 49), mk(1, 50), mk(2, 99), mk(2, 100), mk(3, 149), mk(3, 150)], [false, true, false, true, false, true]);
});
test('tulajdonságteszt: 3000 véletlen választás mindig pontosan a kiosztható mandátumot adja', () => {
  const r = new Rng('prop');
  for (let k = 0; k < 3000; k++) {
    const n = r.int(2, 9), ids = Array.from({ length: n }, (_, i) => 'P' + i);
    const cs = Array.from({ length: 106 }, (_, i) => countPlurality('c' + i, 'r', Object.fromEntries(ids.map((p) => [p, r.int(0, 30000)]))));
    const res = hungarian({ lists: ids.map((id) => ({ id, votes: r.int(0, 900000) })), constituencies: cs });
    assert.equal(Object.values(res.total).reduce((a, b) => a + b, 0), 199);
    assert.equal(Object.values(res.smc).reduce((a, b) => a + b, 0), 106);
  }
});
test('monotonitás: több szavazat sosem jelent kevesebb d\'Hondt-mandátumot', () => {
  const r = new Rng('mono');
  for (let k = 0; k < 500; k++) {
    const l = Array.from({ length: 6 }, (_, i) => ({ id: 'P' + i, votes: r.int(1000, 900000) }));
    const a = dhondt(l, 93).get('P2')!;
    l[2] = { ...l[2], votes: l[2].votes + r.int(1, 200000) };
    assert.ok(dhondt(l, 93).get('P2')! >= a);
  }
});
test('német típusú vegyes rendszer és parlamenti többségek', () => {
  const s = mmp([{ id: 'A', votes: 400 }, { id: 'B', votes: 350 }, { id: 'C', votes: 210 }, { id: 'D', votes: 40 }], { A: 100 }, 630, 0.05);
  assert.equal(Object.values(s).reduce((a, b) => a + b, 0), 630); assert.equal(s.D, undefined);
  assert.equal(passes(100, 99, 0, 199, 'all').ok, true); assert.equal(passes(132, 60, 0, 199, 'twothirds_all').ok, false);
  assert.equal(passes(133, 60, 0, 199, 'twothirds_all').ok, true); assert.equal(passes(60, 30, 0, 199, 'present').ok, false);
});
