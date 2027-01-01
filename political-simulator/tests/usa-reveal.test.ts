/**
 * A választási éjszaka bemutatója (src/usa/reveal.ts): minden megnyitott szám a megjelenítő réteg (view.ts) értéke, a futó összeg csak a megnyitott egységekből áll, a teljes megnyitás a motor összesítését adja,
 * a nem végleges eredmény jelölve marad, és a bemutató nem ír az állapotba.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { initUs, usLoad } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { seatsUp } from '../src/usa/elect-state.ts';
import * as V from '../src/usa/view.ts';
import { add, board, closeness, compare, crossing, margins, nightOf, nights, ordered, ordersOf, presYears, reached, stateHistory, turns, type Night, type Phase, type PhaseId, type Tally } from '../src/usa/reveal.ts';

const copy = (w: World): World => { const c = JSON.parse(JSON.stringify(w)) as World; usLoad(c); return c; };
const day = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d) / 864e5;
function freeze(x: unknown): void { if (!x || typeof x !== 'object' || Object.isFrozen(x)) return; Object.freeze(x); for (const k of Object.keys(x)) freeze((x as Record<string, unknown>)[k]); }
/** A 2030-as éjszaka 2031 decemberében: közben a páratlan évi tagállami választások is lezajlottak. */
let ODD: World;
/** Két mag: az egyikben vitatott tagállammal éri el a győztes a 270-et, a másikban szenátusi második forduló jön. A 2028-as és a 2030-as választási napon, valamint a beiktatás után. */
const W = ((): { id: string; y: number; w: World }[] => {
  const o: { id: string; y: number; w: World }[] = []; for (const seed of ['ej-7', 'ej-10']) { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); const to = (d: number): void => { while (w.day < d) labStep(w); }; to(day(2028, 11, 7)); o.push({ id: seed + ' 2028', y: 2028, w: copy(w) }); to(day(2029, 2, 10)); o.push({ id: seed + ' 2029', y: 2028, w: copy(w) }); to(day(2030, 11, 5)); o.push({ id: seed + ' 2030', y: 2030, w: copy(w) }); if (seed === 'ej-7') { to(day(2031, 12, 15)); ODD = copy(w); } } return o;
})();
const E = W.filter((x) => !x.id.endsWith('2029')), flat = (l: readonly Tally[]): Record<string, number> => Object.fromEntries(l.filter((x) => x.n).map((x) => [x.p.id, x.n]).sort());
const ph = (N: Night, id: PhaseId): Phase => N.phases.find((p) => p.id === id)!;

test('a választás napján minden szakasz teljes, és a megnyitás vége a motor összesítése', () => {
  for (const { id, y, w } of E) {
    const N = nightOf(w, y)!, c = V.cycleSheet(w, y)!.c; assert.deepEqual(N.phases.map((p) => p.id), y === 2028 ? ['P', 'S', 'G', 'H', 'L'] : ['S', 'G', 'H', 'L'], id); assert.equal(N.k, y === 2028 ? 'pres' : 'mid'); assert.ok(N.prelim);
    const want: Partial<Record<PhaseId, V.SeatCount[]>> = { P: c.ev, S: c.s, G: c.gov, H: c.h, L: c.ch };
    for (const p of N.phases) { assert.ok(p.exact, `${id} ${p.id}: ${p.gap}`); assert.equal(p.gap, undefined); for (const o of ordersOf(p)) { const L = ordered(p, o); assert.deepEqual(flat(board(p, L, L.length).sum!), flat(want[p.id]!), `${id} ${p.id} ${o}`); } }
  }
});
test('elnökválasztás: egységenként a párt, a különbség, az elektor és a megosztás az electoralCollege sora', () => {
  for (const { id, y, w } of W) {
    if (y !== 2028) continue; const N = nightOf(w, y)!, P = ph(N, 'P'), L = V.electoralCollege(w).last!; assert.equal(P.units.length, L.rows.length); assert.equal(P.need, 270);
    for (const r of L.rows) { const u = P.units.find((x) => x.st === r.st)!; assert.equal(u.p!.id, r.p.id); assert.equal(u.m!.v, r.m.v); assert.equal(u.size, r.ev); assert.deepEqual(flat(u.add), flat(r.split ?? [{ p: r.p, n: r.ev }])); assert.equal(u.marks.includes('disp'), !!r.disp && L.stg === 'count', id); const q = margins(w, 'st', 2024).v[r.st], t = V.partySystem(w).top; assert.equal(!!u.flip, r.p.id !== t[q > 0 ? 0 : 1].id); }
  }
});
test('szenátusi, kormányzói és képviselőházi egységek a tárolt eredményből, a követett versenyből vagy a megválasztottakból', () => {
  for (const { id, y, w } of E) {
    const N = nightOf(w, y)!; for (const k of ['S', 'G'] as const) {
      const P = ph(N, k), R = V.results(w, { y, k }); assert.equal(new Set(P.units.map((u) => u.key)).size, P.units.length); assert.ok(R.length); let n = 0;
      for (const r of R) { const u = P.units.find((x) => x.key === r.of); if (!u || r.d !== N.d) continue; n++; assert.equal(u.p!.id, r.p.id); assert.equal(u.m!.v, r.m.v); assert.equal(u.w!.id, r.w.id); assert.deepEqual(u.sh, r.sh); assert.equal(!!u.flip, !!r.flip, id + r.of); } assert.ok(n);
      for (const e of V.winnersElect(w, [k])) if (e.d > N.d) { const u = P.units.find((x) => x.key === e.of); if (u) { assert.equal(u.p!.id, e.p.id); assert.equal(u.w!.id, e.h.id); } else assert.notEqual(V.stateList(w)[e.st].k, 'state'); }
      for (const r of V.races(w, { k })) if (r.day === N.d && (r.stg === 'rec' || r.stg === 'run')) { const u = P.units.find((x) => x.key === r.of)!; assert.deepEqual(u.marks, [r.stg]); assert.equal(u.flip, undefined); if (k === 'G') assert.equal(u.add[0].p.id, u.from!.id); }
      if (k === 'S') assert.equal(P.units.filter((u) => u.flip || (u.marks.length && u.from?.id !== u.p!.id)).length, V.cycleSheet(w, y)!.c.flips!.s);
    }
    const H = ph(N, 'H'), S = H.units.flatMap((u) => u.seats!), hm = V.houseMargins(w).find((h) => h.y === y)!; assert.equal(S.length, 435); assert.equal(hm.m.length, 435);
    for (const e of V.winnersElect(w, ['H'])) { const s = S.find((x) => x.of === e.of)!; assert.equal(s.p.id, e.p.id); assert.equal(s.m, e.m.v); }
    const top = V.partySystem(w).top; S.forEach((s, i) => { if (s.p.big && Math.abs(hm.m[i]) > 0.002) assert.equal(s.p.id, top[hm.m[i] > 0 ? 0 : 1].id, s.of); }); assert.deepEqual(S.filter((s) => s.mark).map((s) => s.of).sort(), V.races(w, { k: 'H' }).filter((r) => r.day === N.d && r.stg !== 'done').map((r) => r.of as string).sort());
  }
});
test('tagállami kamarák: a többség a megválasztott összetételből, a váltások száma a ciklusé', () => {
  for (const { y, w } of E) { const P = ph(nightOf(w, y)!, 'L'); for (const u of P.units) for (const c of u.ch!) { const q = V.stateChamber(w, u.st, c.k)!; assert.deepEqual(c.by, q.next?.by ?? q.by); if (c.ctl) assert.ok(!c.voted || 2 * c.by.find((x) => x.p.id === c.ctl!.id)!.n > c.by.reduce((s, x) => s + x.n, 0)); } }
});
/** a megadott évben rendes választást tartó kamarák, tagállamonként */
const voting = (w: World, y: number): string[] => V.stateList(w).filter((s) => s.k === 'state').flatMap((s) => (['U', 'L'] as const).filter((k) => V.stateChamber(w, s.st, k) && seatsUp(w, s.st, k, y).length > 0).map((k) => s.st + k)).sort();
const listed = (P: Phase): string[] => P.units.flatMap((u) => u.ch!.filter((c) => c.voted).map((c) => u.st + c.k)).sort();
test('tagállami kamarák: az éjszakán minden választó kamara szerepel, az is, amelyik azonnal megalakult; a beiktatások után a hiányos lista nem számít teljesnek', () => {
  for (const { id, y, w } of E) {
    const P = ph(nightOf(w, y)!, 'L'); assert.deepEqual(listed(P), voting(w, y), id); assert.equal(listed(P).length, y === 2030 ? 88 : listed(P).length);
    /* Florida, Hawaii és Tennessee kamaráiban a mandátum a választás napján kezdődik: az összetétel ismert, a korábbi többség nem */
    const in0 = P.units.flatMap((u) => u.ch!.filter((c) => c.sworn).map((c) => ({ u, c }))); assert.ok(in0.length >= 5, id); for (const { u, c } of in0) { assert.equal(V.stateChamber(w, u.st, c.k)!.next, undefined); assert.equal(c.from, undefined); assert.equal(c.flip, undefined); } assert.equal(turns(P.units).blank, in0.filter((x) => !x.c.np).length);
  }
  const w = copy(W[2].w), y = 2030; for (let i = 0; i < 6; i++) labStep(w); const a = ph(nightOf(w, y)!, 'L'); assert.ok(a.exact); assert.deepEqual(listed(a), voting(w, y), 'az első napokban megalakult kamarák sem tűnnek el');
  for (let i = 0; i < 20; i++) labStep(w); const b = ph(nightOf(w, y)!, 'L'); assert.equal(b.exact, false); assert.equal(b.gap, 'seated'); assert.ok(listed(b).length < 88); for (const u of b.units) for (const c of u.ch!) if (c.voted) assert.ok(V.stateChamber(w, u.st, c.k)!.next); else if (seatsUp(w, u.st, c.k, y).length) assert.equal(c.sworn, 1);
});
test('a páratlan évi választások nem kerülnek az előző éjszakára: sem a kamaráké, sem egy időközi képviselőé', () => {
  const w = copy(ODD), next = V.stateList(w).flatMap((s) => (['U', 'L'] as const).filter((k) => s.k === 'state' && V.stateChamber(w, s.st, k)?.next)); assert.ok(next.length >= 4, 'van hivatalba lépésre váró, 2031-ben választott kamara');
  const N = nightOf(w, 2030)!, P = ph(N, 'L'); assert.equal(N.d, day(2030, 11, 5)); assert.deepEqual(P.units, []); assert.equal(P.gap, 'seated'); assert.equal(P.exact, false); assert.equal(board(P, [], 0).sum, null);
  const H = ph(N, 'H'), nx = W[2].w.us!.nx.find((e) => e.by === 'el' && e.src === 'sim' && String(e.of).startsWith('H:'))!; assert.ok(nx, 'minta egy megválasztott képviselőhöz'); w.us!.nx.push({ ...nx, d: w.day + 20 }); const q = copy(w); assert.ok(V.winnersElect(q, ['H']).length === 1); const M = nightOf(q, 2030)!; assert.deepEqual(flat(ph(M, 'H').total), flat(H.total)); assert.equal(ph(M, 'H').units.length, H.units.length); assert.equal(M.prelim, false, 'egy később megválasztott képviselő nem teszi újra előzetessé a régi éjszakát');
});
test('régi elnökválasztás: a többség a kollégium létszámához mérendő, a hiányzó szavazat hűtlen elektoré', () => {
  const old = (f: (c: NonNullable<World['us']>['el']['hist'][number]) => void): Night => { const w = copy(W[1].w); delete w.us!.el.ec; f(w.us!.el.hist.find((c) => c.y === 2028)!); return nightOf(copy(w), 2028)!; }, lead = (e: Record<string, number>): string => Object.keys(e).sort((a, b) => e[b] - e[a])[0];
  const A = old(() => {}), P = ph(A, 'P'); assert.equal(P.gap, 'old'); assert.equal(P.seats, 538); assert.equal(P.need, 270); assert.equal(P.faithless, undefined); assert.ok(A.win);
  const B = old((c) => { c.ev![lead(c.ev!)]--; }), Q = ph(B, 'P'); assert.equal(Q.seats, 538); assert.equal(Q.need, 270); assert.equal(Q.faithless, 1); assert.equal(Q.total.reduce((s, x) => s + x.n, 0), 537);
  /* 269 : 268 a leadott szavazatok többsége, de nem a kollégiumé */ const T = old((c) => { const [a, b] = Object.keys(c.ev!).sort((x, y) => c.ev![y] - c.ev![x]); c.ev = { [a]: 269, [b]: 268 }; }); assert.equal(T.win, null);
  /* ha a Képviselőház mérete azóta megváltozott, a kollégium akkori létszáma nem ismert: nincs többségi vonal */ const C = ph(old((c) => { c.h![lead(c.h!)] += 10; }), 'P'); assert.equal(C.need, 0); assert.equal(C.seats, 538); assert.equal(C.faithless, undefined);
});
test('a futó összeg minden lépésben a megnyitott egységeké; a 270 és a többség csak ezekből jelenik meg', () => {
  for (const { y, w } of E) for (const p of nightOf(w, y)!.phases) for (const o of ordersOf(p)) {
    const L = ordered(p, o); assert.equal(new Set(L.map((u) => u.key)).size, p.units.length); let seen = false;
    for (let k = 0; k <= L.length; k++) { const b = board(p, L, k), want: Record<string, number> = {}; for (const x of [...p.base, ...L.slice(0, k).flatMap((u) => u.add)]) want[x.p.id] = (want[x.p.id] ?? 0) + x.n; assert.deepEqual(flat(b.sum!), Object.fromEntries(Object.entries(want).sort())); const r = reached(p, b), m = Math.max(0, ...Object.values(want)); assert.equal(!!r, p.need > 0 && m >= p.need); if (p.id === 'H') assert.equal(b.soft.reduce((s, x) => s + x.n, 0), L.slice(0, k).flatMap((u) => u.seats!).filter((s) => s.mark).length); if (r && !seen) { seen = true; assert.equal(crossing(p, L), k); } }
    if (o === 'margin') for (let i = 1; i < L.length; i++) assert.ok((closeness(L[i - 1]) ?? 9) >= (closeness(L[i]) ?? 9)); if (o === 'size') for (let i = 1; i < L.length; i++) assert.ok(L[i - 1].size <= L[i].size);
  }
});
test('vitatott tagállam: a 270 csak vele együtt van meg, ezt a bejelentés jelzi; az előzetes eredményt a bemutató nem dönti el', () => {
  const w = W[0].w, P = ph(nightOf(w, 2028)!, 'P'), L = ordered(P, 'margin'), r = reached(P, board(P, L, L.length))!; assert.deepEqual(P.units.filter((u) => u.marks.includes('disp')).map((u) => u.st), w.us!.el.ec!.disp); assert.ok(r.n >= 270); assert.equal(r.firm, false); assert.equal(crossing(P, L), L.length);
  const f = nightOf(W[1].w, 2028)!; assert.equal(f.prelim, false); assert.ok(ph(f, 'P').units.every((u) => !u.marks.length)); assert.ok(ph(f, 'P').exact);
  const run = ph(nightOf(W[3].w, 2028)!, 'S').units.find((u) => u.marks.includes('run'))!; assert.equal(run.flip, undefined); assert.ok(run.m!.v! > 0);
});
test('régebbi vagy már beiktatott ciklus: ami nem maradt meg, ahhoz nincs futó összeg, a tárolt végeredmény áll', () => {
  for (const { id, w } of W) {
    assert.equal(nightOf(w, 2026), null); for (const n of nights(w)) {
      const N = nightOf(w, n.y)!, c = V.cycleSheet(w, n.y)!.c; assert.equal(N.d, c.d); for (const p of N.phases) { assert.deepEqual(flat(p.total), flat(({ P: c.ev, S: c.s, G: c.gov, H: c.h, L: c.ch })[p.id]!), id); const L = ordered(p, 'margin'); if (!p.exact) { assert.ok(p.gap, `${id} ${n.y} ${p.id}`); assert.equal(board(p, L, L.length).sum, null); assert.equal(reached(p, board(p, L, L.length)), null); } for (const u of L) for (const s of u.sh ?? []) assert.equal(s.x.b, 'sim'); }
    }
  }
  const s = ph(nightOf(W[1].w, 2028)!, 'H'); assert.ok(s.exact || s.gap === 'seated');
});
test('összevetés: az évek különbségei a térképréteg értékei, az elmozdulás a különbségük, az eredet jelölt', () => {
  for (const { y, w } of W) {
    const Y = presYears(w); assert.deepEqual(Y.filter((x) => x.b === 'sim').map((x) => x.y), [2028]); assert.ok(Y.some((x) => x.y === 1976) && Y.some((x) => x.y === 2000 && x.cty)); const S = V.cycleSheet(w, 2028)!.st, L = V.layer(w, 'st', 'pres', undefined, { year: 2024 })!, C = compare(w, 2028, 2024); assert.equal(C.length, 51);
    for (const r of C) { assert.equal(r.a, S[r.st].m.v); assert.equal(r.b, L.v[L.ix.indexOf(r.st)]); assert.equal(r.swing, r.a - r.b!); } const h = stateHistory(w, 38); assert.equal(h.length, Y.length); assert.equal(h.at(-1)!.b, 'sim'); assert.equal(h.at(-1)!.m, S[38].m.v); assert.equal(h.at(-2)!.b, 'doc'); void y;
    const cty = margins(w, 'cty', 2028), l = V.layer(w, 'cty', 'pres', undefined, { year: 2028 })!; l.ix.forEach((i, k) => assert.ok(Object.is(cty.v[i], l.v[k])));
  }
});
test('a bemutató csak olvas: befagyasztott világon is fut, és ugyanazt adja', () => {
  const w = copy(W[0].w), before = JSON.stringify(w), a = JSON.stringify(nightOf(w, 2028)); assert.equal(JSON.stringify(w), before); const f = copy(w); freeze(f); assert.equal(JSON.stringify(nightOf(f, 2028)), a); stateHistory(f, 3); compare(f, 2028, 2000); assert.deepEqual(add([]), []);
});
