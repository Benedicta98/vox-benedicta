/** Az eredménybemutató: minden lépés minden száma a választási jegyzőkönyvből való; nincs részleges arány, becslés vagy számlálási százalék. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts';
import { majorityOf, minimalWinning, sumOf } from '../src/politics/coalitions.ts';
import { buildReveal, majorityStep, type Order, previousWinners, type Reveal, revealAt } from '../src/politics/reveal.ts';
import { counted, heirs, members, together } from '../src/politics/merge.ts'; import { mergeInto } from '../src/events/kinds.ts';
import { electGeo, mosaic } from '../src/tv/elect-geo.ts'; import { liveChart, stepNow } from '../src/tv/live-gfx.ts';
import { NightDesk } from '../src/tv/rundown.ts';
import type { ElectionRecord, World } from '../src/world/types.ts';

const clean = (o: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(o).filter((x) => x[1]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
function play(o: Partial<NewGame>, n = 1): { w: World; e: ElectionRecord } { const w = newGame({ seed: 'nyit', mode: 'observer', country: 'HUN', ...o } as NewGame), l = (): ElectionRecord[] => w.nation.elections.filter((e) => e.kind === 'parliament' && e.simulated); for (let i = 0; i < 4200 && l().length < n; i++) tick(w); assert.ok(l().length >= n); return { w, e: l()[n - 1] }; }

/** minden lépés a jegyzőkönyvből újraszámolva */
function check(w: World, e: ElectionRecord, R: Reveal): void {
  const win = e.winners ?? {}; let opened: Record<string, number> = {}, prev = revealAt(R, 0); assert.equal(prev.opened, 0); assert.equal(prev.seatsOpen, 0); assert.equal(prev.national, false);
  for (let s = 1; s <= R.steps; s++) {
    const S = revealAt(R, s);
    if (s <= R.units.length) {
      const u = R.units[s - 1]; assert.equal(S.last, u); assert.equal(S.opened, s); assert.equal(u.winner, win[u.id] ?? null);
      if (e.shares?.[u.id]) { assert.deepEqual(Object.fromEntries(u.shares!), e.shares[u.id]); const o = Object.values(e.shares[u.id]).sort((a, b) => b - a); assert.ok(Math.abs(u.margin! - (o[0] - (o[1] ?? 0))) < 1e-12); } else assert.equal(u.shares, null);
      if (u.winner) opened = { ...opened, [u.winner]: (opened[u.winner] ?? 0) + 1 };
      assert.deepEqual(clean(S.seats), clean(opened), 'az állás a megnyitott egységek végleges mandátumainak összege'); assert.equal(S.national, false, 'országos arány csak a körzetek után');
    }
    for (const [p, v] of Object.entries(S.seats)) { assert.ok(v <= (e.seats[p] ?? 0)); assert.ok(v >= (prev.seats[p] ?? 0)); }
    const maj = Object.entries(S.seats).filter((x) => x[1] >= R.maj).map((x) => x[0]); assert.deepEqual(S.majority ? [S.majority] : [], maj, 'többség csak megnyitott végleges helyekből'); prev = S;
  }
  const F = revealAt(R, R.steps); assert.ok(F.done); assert.deepEqual(clean(F.seats), clean(e.seats)); assert.deepEqual(R.list, e.list); assert.equal(R.total, Object.values(e.seats).reduce((a, b) => a + b, 0)); assert.equal(R.total, w.countries[w.nation.id].inst.lower.seats);
  const k = majorityStep(R); if (k > 0) { assert.ok(revealAt(R, k).majority); assert.equal(revealAt(R, k - 1).majority, null); } else assert.ok(!Object.values(e.seats).some((v) => v >= R.maj));
}
const CASES: [string, Partial<NewGame>, string, number][] = [['HUN egy', { seed: 'nyit-1' }, 'mixed', 106], ['HUN kettő', { seed: 'nyit-2', scenario: 'hu-2022-05' }, 'mixed', 106], ['HUN 1990', { scenario: 'hu-1990-05' }, 'mixed', 176], ['FRA', { country: 'FRA' }, 'tworound', 577], ['NLD', { country: 'NLD' }, 'regional', 15], ['DEU', { country: 'DEU' }, 'mixed', 299], ['GBR', { country: 'GBR' }, 'fptp', 650], ['POL', { country: 'POL' }, 'regional', 16], ['AUS', { country: 'AUS' }, 'irv', 150]];
for (const [name, o, family, units] of CASES) test(`bemutató, ${name}: minden lépés egyezik a jegyzőkönyvvel, minden sorrendben`, () => {
  const { w, e } = play(o), n = w.nation, before = JSON.stringify(w); const R = buildReveal(n, e); assert.equal(R.family, family); assert.equal(R.units.length, units); assert.equal(R.reason, null); assert.equal(R.order, 'margin');
  for (const order of ['margin', 'region', 'alpha', 'size'] as Order[]) { const Q = buildReveal(n, e, order); assert.equal(Q.order, order); assert.equal(new Set(Q.units.map((u) => u.id)).size, units); check(w, e, Q); }
  for (let i = 1; i < R.units.length; i++) assert.ok(R.units[i - 1].margin! >= R.units[i].margin!, 'a legszorosabb a végén');
  const size = buildReveal(n, e, 'size').units; for (let i = 1; i < size.length; i++) assert.ok(size[i - 1].electors <= size[i].electors);
  // a tévéműsor: minden ábra az aktuális lépésből, a mondatokban nincs számlálás, becslés vagy megismételt mondat
  const D = new NightDesk(w, e), seen = new Set<string>(), real = Object.values(n.actors).filter((a) => a.q).map((a) => a.name); let t = 0;
  for (let i = 0; i < 200; i++) {
    const l = D.next(Math.min(1, t)); if (!l) break; assert.ok(!seen.has(l.text), l.text); seen.add(l.text); const V = D.live(), S = revealAt(V.R, V.step);
    assert.ok(!/undefined|NaN|\[object|\s{2,}/.test(l.text), l.text); assert.ok(!/feldolgoz|számolták|fej fej|fordult a kocka|becsl|beérkez|urnák|szavazókör/i.test(l.text + JSON.stringify(l.g ?? '')), l.text); for (const nm of real) if (l.g?.k === 'quote' || l.who === 2) assert.ok(!l.text.includes(nm) && l.lower?.[0] !== nm, `${nm}: ${l.text}`);
    if (l.g?.k === 'live') { assert.ok(l.g.mode !== 'bars' || S.national, 'országos arány csak a megnyitása után'); if (l.g.mode !== 'map') for (const at of [0, 0.5, 1.3, 9]) { const g = liveChart(l.g.mode, V, at), Q = revealAt(V.R, stepNow(V, at)); if (g.k === 'seats') { assert.equal(g.total, R.total); assert.deepEqual(g.rows.map((r) => r[2]).sort((a, b) => b - a), Object.values(Q.seats).sort((a, b) => b - a)); } else if (g.k === 'bars') for (const r of g.rows) assert.ok(Object.values(e.list).includes(r[2])); } }
    t += (l.text.length / 14 + 0.6) / 170;
  }
  assert.ok(seen.size > 12); assert.equal(D.state().step, R.steps, 'az adás végére minden megnyílt'); assert.equal(JSON.stringify(w), before, 'a bemutató csak olvassa az állapotot');
});
test('régi választás: körzeti arányok nélkül csak a győztesek, körzeti adat nélkül csak az országos eredmény', () => {
  const { w, e } = play({ seed: 'nyit-1' }), n = w.nation, old = { ...e, shares: undefined } as ElectionRecord, R = buildReveal(n, old, 'margin'); assert.equal(R.hasShares, false); assert.equal(R.order, 'region', 'különbség nélkül nincs szoros sorrend'); assert.ok(!R.orders.includes('margin')); check(w, old, R);
  const bare = buildReveal(n, { ...old, winners: {} }); assert.equal(bare.family, 'national'); assert.equal(bare.reason, 'none'); assert.equal(bare.units.length, 0); assert.deepEqual(clean(revealAt(bare, bare.steps).seats), clean(e.seats));
  const moved = buildReveal(n, { ...e, winners: { ...e.winners, xx99: 'FIDESZ' } }); assert.equal(moved.reason, 'redrawn'); const P = Object.keys(e.seats)[0], odd = buildReveal(n, { ...e, seats: { ...e.seats, [P]: 1 } }); assert.equal(odd.reason, 'mismatch');
  const F = newGame({ seed: 'x', mode: 'observer', country: 'FRA' } as NewGame), d = buildReveal(F.nation, F.nation.elections[0]); assert.equal(d.reason, 'none'); assert.deepEqual(d.tail, ['list'], 'hiányzó országos arány nem jelenik meg');
});
test('a szimuláció saját egyesülése: a befogadó korábbi eredménye a tagpártok összege, a már birtokolt körzet nem gazdacsere', () => {
  const { w, e } = play({ seed: 'nyit-1' }), n = w.nation, B = n.elections.filter((q) => q.kind === 'parliament' && q.day < e.day).pop()!, [A, G] = Object.entries(B.seats).sort((a, b) => b[1] - a[1]).map((x) => x[0]), win = Object.fromEntries(Object.entries(B.winners!)); assert.ok(Object.values(win).includes(G), 'a kisebbik párt is nyert körzetet');
  /* a motor egyesülése a két választás között; a későbbi jegyzőkönyvben már csak a befogadó szerepel */
  const day = Math.round((B.day + e.day) / 2); mergeInto(w, A, G, false); n.parties.find((p) => p.id === G)!.ended = day; const P = n.parties.find((p) => p.id === A)!; assert.equal(P.allianceOf, undefined);
  const now = { ...e, list: { ...e.list, [A]: (e.list[A] ?? 0) + (e.list[G] ?? 0) }, seats: { ...e.seats, [A]: (e.seats[A] ?? 0) + (e.seats[G] ?? 0) }, winners: Object.fromEntries(Object.keys(win).map((k) => [k, A])) } as ElectionRecord; delete now.list[G]; delete now.seats[G];
  assert.deepEqual(members(n, now, A).sort(), [A, G].sort()); assert.equal(together(B.list, members(n, now, A)), B.list[A] + B.list[G]); assert.equal(together(B.seats, members(n, now, A)), B.seats[A] + B.seats[G]);
  assert.deepEqual(previousWinners(n, now), B.winners, 'a korábbi győztes a jegyzőkönyv szerinti párt'); assert.deepEqual([...heirs(n, now)], [[G, A]]);
  for (const u of buildReveal(n, { ...now, seats: { [A]: 199 }, shares: undefined } as ElectionRecord, 'region').units) { assert.equal(u.prev, win[u.id]); assert.equal(u.heir, win[u.id] === G ? A : undefined); assert.equal(u.flip, ![A, G].includes(win[u.id]), u.id); }
  /* láncban: ha a befogadót később egy harmadik párt olvasztja be, mindkettő korábbi eredménye az övé */
  const C = Object.keys(now.seats).find((p) => p !== A && n.parties.some((q) => q.id === p && q.active))!; mergeInto(w, C, A, false); P.ended = e.day - 5; const last = { ...now, list: { [C]: 1 }, seats: { [C]: 199 } } as ElectionRecord; assert.deepEqual(members(n, last, C).sort(), [A, C, G].sort()); assert.deepEqual(new Map([...heirs(n, last)].sort()), new Map([[A, C], [G, C]].sort() as [string, string][]), 'láncban a végső befogadó');
  /* a beolvadás előtti választásnál még mind önálló, a helyi választásnál (nincs hozzá szavazatarány) is a nap dönt */
  assert.deepEqual(members(n, { day: day - 1, list: {} }, A), [A]); assert.deepEqual(members(n, { day: day, list: {} }, A).sort(), [A, G].sort()); assert.deepEqual(members(n, { ...now, list: { ...now.list, [G]: 0.1 } }, A), [A], 'aki önállóan indult, az nem tag');
});
test('egyesülés olyan pártba, amely a korábbi választáson még nem indult: a beolvadt párt eredménye nem kerül az új párt neve alá', () => {
  const { w, e } = play({ seed: 'nyit-1' }), n = w.nation, B = n.elections.filter((q) => q.kind === 'parliament' && q.day < e.day).pop()!, [, G, K] = Object.entries(B.seats).sort((a, b) => b[1] - a[1]).map((x) => x[0]), P = n.parties.find((p) => p.id === K)!;
  /* K a két választás között alakult: a korábbi jegyzőkönyvben nem szerepel; G ebbe olvadt be */
  for (const o of [B.list, B.seats, ...Object.values(B.shares ?? {})]) delete o[K]; mergeInto(w, K, G, false); n.parties.find((p) => p.id === G)!.ended = e.day - 200; const now = { ...e, list: { ...e.list }, seats: { ...e.seats, [K]: e.seats[K] ?? 1 } }; delete now.list[G]; delete now.seats[G];
  assert.deepEqual(members(n, now, K).sort(), [G, K].sort()); assert.deepEqual(counted(n, now, B, K), []); assert.equal(together(B.list, counted(n, now, B, K)), undefined); assert.deepEqual([...heirs(n, now)], [[G, K]], 'a körzeteit ettől még a befogadó vitte tovább');
  /* ha a befogadó maga is indult, a két eredmény összeadódik; aki mellett nincs beolvadt párt, ahhoz csak a saját eredménye számít */
  const ran = { ...B, list: { ...B.list, [K]: 0.03 } }; assert.deepEqual(counted(n, now, ran, K).sort(), [G, K].sort()); const T = Object.keys(B.list).find((p) => p !== G)!; assert.deepEqual(counted(n, now, B, T), [T]); assert.deepEqual(counted(n, now, B, 'nincs'), []);
  /* a homokozó közös pártja a tagpártok uniója: az új azonosító alatt is az ő együttes eredményükhöz mér */
  delete n.parties.find((p) => p.id === G)!.into; P.allianceOf = [G]; assert.deepEqual(counted(n, now, B, K), [G]);
});
test('az éjszakai műsor az összevont korábbi eredménynél megmondja, kiké számít bele, és a körzet valódi korábbi győztesét nevezi meg', () => {
  const lines = (w: World, e: ElectionRecord): string[] => { const D = new NightDesk(w, e), o: string[] = []; let t = 0; for (let l = D.next(0); l && t < 4; l = D.next(Math.min(1, t))) { o.push(l.text); t += 0.004; } return o; };
  const { w, e } = play({ seed: 'nyit-1' }), n = w.nation, B = n.elections.filter((q) => q.kind === 'parliament' && q.day < e.day).pop()!, by = Object.entries(e.seats).sort((a, b) => b[1] - a[1]).map((x) => x[0]), [X, Y] = by, G = 'PROBA', nm = (p: string): string => e.names[p]?.[0] ?? n.parties.find((q) => q.id === p)!.short;
  n.parties.push({ ...n.parties.find((p) => p.id === Y)!, id: G, short: 'Próbapárt', name: 'Próbapárt', allianceOf: undefined, active: false, into: Y, ended: e.day - 200 }); B.names[G] = ['Próbapárt', '#888888'];
  /* G korábban 30 ponttal és húsz hellyel szerepelt, és a mostani győztes egyik körzetét is ő birtokolta */
  B.list[G] = 0.3; B.seats[G] = 20; const c = Object.keys(e.winners!).find((k) => e.winners![k] === X)!; for (const k of Object.keys(B.winners!)) B.winners![k] = e.winners![k] ?? X; B.winners![c] = G;
  const both = lines(w, e), swing = both.find((s) => s.startsWith('A legnagyobb változás')), second = both.find((s) => s.startsWith('A második helyen'));
  assert.match(swing ?? '', new RegExp(`${nm(Y)}.*Ebbe beleszámít az azóta beolvadt pártok akkori eredménye is: Próbapárt\\.$`)); assert.match(second ?? '', new RegExp(`${(B.seats[Y] ?? 0) + 20} helyet szerzett\\. Ebbe beleszámít .*: Próbapárt\\.$`));
  const flip = both.find((s) => s.includes('jelöltje nyert, most')); assert.ok(flip?.includes('legutóbb a Próbapárt jelöltje nyert'), flip);
  /* ha Y akkor nem indult, a műsor nem tulajdonítja neki a beolvadt párt eredményét */
  delete B.list[Y]; delete B.seats[Y]; const alone = lines(w, e); assert.ok(!alone.some((s) => /Ebbe beleszámít/.test(s))); assert.ok(alone.some((s) => s.startsWith('A második helyen') && !s.includes('legutóbbi választáson')));
});
test('koalíciós számtan: az összegek a mandátumok összegei, minden kombináció minimális, és egy sem hiányzik', () => {
  for (const o of [{ country: 'NLD' }, { country: 'DEU' }, { country: 'FRA' }, { seed: 'nyit-1' }] as Partial<NewGame>[]) {
    const { w, e } = play(o), total = Object.values(e.seats).reduce((a, b) => a + b, 0), need = majorityOf(total), ids = Object.keys(e.seats), M = minimalWinning(e.seats, need); assert.equal(total, w.nation.mps.length); assert.ok(need * 2 > total && (need - 1) * 2 <= total); assert.equal(M.cut, false);
    // ellenőrzés az összes részhalmazzal
    let k = 0; for (let m = 1; m < 1 << ids.length; m++) { const S = ids.filter((_, i) => m >> i & 1), s = sumOf(e.seats, S); if (s >= need && S.every((p) => s - e.seats[p] < need)) k++; } assert.equal(M.list.length, k);
    for (const c of M.list) { assert.equal(c.seats, c.parties.reduce((a, p) => a + e.seats[p], 0)); assert.equal(c.spare, c.seats - need); for (const p of c.parties) assert.ok(c.seats - e.seats[p] < need); } assert.equal(sumOf(e.seats, ids), total);
  }
  assert.deepEqual(minimalWinning({ A: 40, B: 30, EGYEB: 30 }, 51, { skip: (p) => p === 'EGYEB' }).list, [{ parties: ['A', 'B'], seats: 70, spare: 19 }]); assert.deepEqual(minimalWinning({ A: 10 }, 51).list, []); assert.equal(minimalWinning(Object.fromEntries(Array.from({ length: 20 }, (_, i) => ['p' + i, 5])), 51, { limit: 100 }).cut, true);
});
test('térkép és mozaik: minden körzetnek pontosan egy helye van, érvényes koordinátákkal', () => {
  for (const country of ['HUN', 'FRA', 'USA', 'NLD', 'RUS', 'FJI']) { const n = newGame({ seed: 'x', mode: 'observer', country } as NewGame).nation, g = electGeo(n); assert.deepEqual(g.shapes.flatMap((s) => s.units).sort(), n.cons.map((c) => c.id).sort()); assert.ok(g.shapes.every((s) => s.rings.every((r) => r.every(([x, y]) => x >= -1 && x <= g.w + 1 && y >= -1 && y <= g.h + 1))), country);
    for (const [w, h] of [[400, 350], [170, 220], [900, 500]]) { const m = mosaic(n.regions.map((r) => ({ region: r.id, name: r.name, ids: n.cons.filter((c) => c.region === r.id).map((c) => c.id) })), w, h); assert.equal(m.tiles.length, n.cons.length); assert.ok(m.h <= h + 1, `${country} ${w}×${h}: ${m.h}`); assert.equal(new Set(m.tiles.map((t) => `${t.x}|${t.y}`)).size, n.cons.length); } }
});
