/** Az amerikai térkép tiszta részei: sokszögkeretek és egyszerűsítés, pontkeresés, lefúrás, színezés és feliratok (DOM nélkül). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { initUs } from '../src/usa/index.ts';
import * as D from '../src/usa/data.ts';
import * as V from '../src/usa/view.ts';
import * as C from '../src/ui/usmap-core.ts';

const w = newGame({ seed: 'térkép', mode: 'observer', country: 'HUN' }); initUs(w);
const TX = D.stAll().findIndex((s) => s.usps === 'TX'), NE = D.stAll().findIndex((s) => s.usps === 'NE'), big = w.us!.env.top, S0 = C.START as C.MapState;
const layerOf = (lv: V.Lv, k: string, st?: number, o?: V.LayerOpts): V.Layer => { const l = V.layer(w, lv, k, st, o); assert.ok(l, `${lv} ${k}`); return l; };

test('az országos rétegek beleférnek a sokszög- és pontkeretbe, a tagállamiak egyszerűsítés nélkül is', () => {
  for (const lim of [C.BUDGET.narrow, C.BUDGET.wide]) for (const k of [0.066, 0.13, 0.5, 5]) {
    for (const lv of ['cty', 'cd'] as const) { const q = C.national(V.mapShapes(w, lv), V.mapShapes(w, 'st'), lim, C.tolFor(k)); assert.ok(q, `${lv} nem fér bele`); assert.ok(q.g.points + q.st.points <= lim.points && q.g.polys + q.st.polys <= lim.polys, `${lv}: ${q.g.polys} / ${q.g.points}`); }
  }
  for (let s = 0; s < 56; s++) for (const lv of ['cty', 'cd', 'su', 'sl'] as const) { const g = C.geometry(V.mapShapes(w, lv, s), 0); assert.ok(g.points + C.geometry(V.mapShapes(w, 'st'), 0).points <= C.BUDGET.narrow.points && g.polys <= 420, `${s} ${lv}: ${g.polys} / ${g.points}`); }
  assert.equal(C.detail(V.mapShapes(w, 'cty'), { polys: 10, points: 1e9 }), null);
});

test('az egyszerűsített vonal végpontjai állnak, zárt ívből sokszög marad, és minden egység megmarad', () => {
  assert.deepEqual([...C.simplify([0, 0, 1, 0.01, 2, 0], 0.5)], [0, 0, 2, 0]); assert.ok(C.simplify([0, 0, 1, 0, 1, 1, 0, 1, 0, 0], 50).length >= 8);
  for (const lv of ['cty', 'cd'] as const) { const a = C.geometry(V.mapShapes(w, lv), 0), b = C.geometry(V.mapShapes(w, lv), 3); assert.equal(b.polys, a.polys); assert.ok(b.points < 0.6 * a.points); for (const u of b.rings) for (const r of u) assert.ok(r.length >= 6); }
});

test('a pontkeresés a megfelelő egységet adja minden szinten', () => {
  for (const lv of ['st', 'cty', 'cd', 'su', 'sl'] as const) { const S = V.mapShapes(w, lv, lv === 'st' ? undefined : TX); let n = 0; S.pieces.forEach((pc, u) => { const p = pc.find((q) => D.hasShape(q)); if (p === undefined) return; const [x, y] = D.labelPoint(p); assert.equal(C.unitAtPiece(S, D.pieceAt(x, y)), u); n++; }); assert.ok(n > 20); }
  assert.equal(C.unitAtPiece(V.mapShapes(w, 'st'), D.pieceAt(0, 5000)), -1); assert.equal(C.stateAtPiece(w, -1), '');
  const P = V.placePoints(w, TX); assert.equal(C.nearest(P, P.x[0] + 0.1, P.y[0], 5, () => true), 0); assert.equal(C.nearest(P, P.x[0], P.y[0], 5, () => false), -1);
  assert.equal(C.neighbour([0, 0, 10, 1, -10, 0, 0, 9], 0, 1, 0), 1); assert.equal(C.neighbour([0, 0, 10, 1, -10, 0, 0, 9], 0, 0, 1), 3); assert.equal(C.neighbour([0, 0, 10, 1], 0, -1, 0), -1);
});

test('lefúrás az országtól a településig és vissza, minden körzetfajtán át', () => {
  const tx = 'st:' + TX, P = V.placePoints(w, TX), pl = P.keys[0], cty = V.homeCounty(w, pl); let s = C.select(w, S0, tx); assert.deepEqual([s.path, s.sel], [['us'], tx]);
  s = C.drill(w, s, tx); assert.deepEqual([s.path, s.lv, s.sel], [['us', tx], 'cty', '']); assert.deepEqual(C.levelsAt(w, s), ['cty', 'cd', 'su', 'sl', 'pl']);
  for (const lv of ['cty', 'cd', 'su', 'sl'] as const) {
    const L = C.setLevel(w, s, lv), key = V.mapShapes(w, lv, TX).keys[3], a = C.drill(w, C.select(w, L, key), key); assert.deepEqual(a.path, ['us', tx, key]); assert.equal(a.lv, lv);
    const b = C.drill(w, C.select(w, a, pl), pl); assert.deepEqual(b.path, ['us', tx, key, pl]); let c = C.up(b); assert.deepEqual([c.path.length, c.sel], [3, pl]); c = C.up(c); assert.deepEqual([c.path, c.sel, c.lv], [['us', tx], key, lv]); c = C.up(c); assert.deepEqual([c.path, c.lv, c.sel], [['us'], 'st', tx]); assert.equal(C.up(C.up(c)).sel, '');
  }
  assert.deepEqual(C.drill(w, S0, pl).path, ['us', tx, cty, pl]); assert.equal(C.drill(w, S0, 'st:99'), S0);
  const ne = C.drill(w, { ...s, lv: 'sl' }, 'st:' + NE); assert.ok(!C.levelsAt(w, ne).includes('sl')); assert.equal(ne.lv, 'cty');
  const nat = C.drill(w, C.setLevel(w, S0, 'cty'), cty); assert.deepEqual(nat.path, ['us', tx, cty]); assert.equal(C.up(C.up(nat)).lv, 'cty');
  assert.equal(C.setLevel(w, C.setMetric(S0, 'gov'), 'cty').metric, 'winner'); assert.equal(C.setLevel(w, C.setMetric(S0, 'lean'), 'cd').metric, 'lean'); assert.deepEqual(C.settle(w, { ...S0, path: ['us', 'st:77'], sel: 'cd:TX-99' }).path, ['us']); assert.equal(C.settle(w, { ...S0, path: ['us', 'st:' + NE], lv: 'sl' }).lv, 'cty'); assert.equal(C.settle(w, s), s);
});

test('minden réteg minden sora színt, feliratot és állapotot kap; a hiányzó adat külön jelölt', () => {
  for (const th of ['dark', 'light'] as const) for (const m of V.metrics()) for (const lv of m.lv) {
    const l = layerOf(lv, m.k, lv === 'st' ? undefined : TX), p = C.paint(w, l, th, big); assert.equal(p.fills.length, l.ix.length); assert.equal(p.rows.reduce((q, r) => q + r.n, 0), l.ix.length, `${lv} ${m.k}: a jelmagyarázat darabszámai`);
    p.keys.forEach((k, i) => { const x = C.valueOf(p, k)!; assert.ok(x.value && x.status); assert.ok(!/NaN|undefined|Infinity/.test(x.value), `${m.k}: ${x.value}`); if (!l.bs[i]) { assert.equal(x.value, 'nincs dokumentált adat'); assert.equal(p.fills[i].pat, 'void'); } else assert.ok(p.fills[i].pat !== 'void'); });
    assert.equal(new Set(p.rows.map((r) => r.f.c + r.f.pat)).size, p.rows.length, `${lv} ${m.k} ${th}: két jelmagyarázat-sor azonos kitöltéssel`); assert.ok(C.summary(p, 'ország', 'szint').length > 40);
  }
});

test('szomszédos osztályok felirata különbözik, és a kis pártok rétege sem csupa 0,0%', () => {
  for (const p of V.parties(w)) for (const lv of ['st', 'cty'] as const) { const P = C.paint(w, layerOf(lv, 'support', lv === 'cty' ? TX : undefined, { party: p.p.id }), 'light', big); assert.equal(new Set(P.rows.map((r) => r.hu)).size, P.rows.length, `${p.p.n}: ${P.rows.map((r) => r.hu).join('; ')}`); for (const r of P.rows) assert.ok(!/(^|\s)0,0+%/.test(r.hu), `${p.p.n}: ${r.hu}`); }
  const pr = C.paint(w, layerOf('st', 'current', undefined, { party: 'USA-PNP' }), 'light', big); assert.equal(pr.rows.find((r) => /itt nem működik/.test(r.hu))?.n, 55);
});
test('a hiányzó adat jele minta, és minden osztály színétől messze van; az áramlat színe minden rétegben ugyanaz', () => {
  const lab = (h: string): number[] => { const [L, c, H] = C.toLch(h); return [L, c * Math.cos(H), c * Math.sin(H)]; }, far = (a: string, b: string): number => { const x = lab(a), y = lab(b); return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  for (const th of ['dark', 'light'] as const) {
    assert.equal(C.voidFill(th).pat, 'void'); const mean = C.COLORS[th].land; for (const m of ['pres', 'swing', 'lean', 'pop', 'winner', 'current', 'gov', 'turnout']) for (const r of C.paint(w, layerOf('st', m), th, big).rows) if (r.f.pat === 'flat') assert.ok(far(r.f.c, mean) > 10, `${th} ${m} ${r.hu}: ${far(r.f.c, mean).toFixed(1)}`);
    const at = new Map<string, string>(); for (const [lv, st] of [['st'], ['cty'], ['cd'], ['cty', TX], ['cd', TX]] as [V.Lv, number?][]) { const P = C.paint(w, layerOf(lv, 'current', st), th, big); P.l.v.forEach((v, i) => { const k = P.l.cats![v]?.k; if (!k) return; const c = P.fills[i].c + P.fills[i].pat; assert.equal(at.get(k) ?? c, c, k); at.set(k, c); }); } assert.ok(new Set(at.values()).size === at.size && at.size >= 4);
  }
});
test('kicsinyítés: egy egység csak a szülője illesztett nézeténél zárul be, több lépésen át sem esik át több szinten', () => {
  // Houston, Harris megye, Texas, ország illesztett nagyításai; a görgetés lépései 0,715-szörösére kicsinyítenek
  const fit = [9.8, 3.4, 0.39, 0.2]; let k = fit[0], lv = 0, ups = 0; for (let i = 0; i < 40 && lv < 3; i++) { k *= 0.715; if (C.closes(k, fit[lv], fit[lv + 1])) { lv++; ups++; assert.ok(k <= fit[lv] * 1.15, `${lv}: ${k}`); if (lv < 3) assert.ok(!C.closes(k, fit[lv], fit[lv + 1]), 'a következő szint nem zárul be ugyanitt'); } } assert.equal(ups, 3);
  assert.ok(!C.closes(0.38, 0.39, 0.39) && C.closes(0.3, 0.39, 0.39), 'a tagállammal azonos méretű körzet');
});
test('a választási év azon a szinten értelmezett, ahol van róla adat', () => {
  const Y = [{ y: 1976, cty: false }, { y: 2020, cty: true }, { y: 2024, cty: true }, { y: 2028, cty: false }, { y: 2032, cty: true }]; assert.equal(C.yearOn(Y, 'st', 1976), 1976); assert.equal(C.yearOn(Y, 'cty', 1976), 2032); assert.equal(C.yearOn(Y, 'cty', 2028), 2032); assert.equal(C.yearOn(Y, 'cty', 2020), 2020); assert.equal(C.yearOn(Y, 'st', 0), 2032); assert.equal(C.yearOn([], 'st', 0), 0);
});
test('nem pártos és üres helyek semleges mintát kapnak, a kisebb pártok csíkozást', () => {
  const p = C.paint(w, layerOf('st', 'upper'), 'dark', big), cat = p.l.cats!; for (const [k, c] of p.keys.entries()) { const v = p.l.v[k]; if (!(v === v)) continue; void c; const id = cat[v].k, f = p.fills[k]; if (id === '~') assert.deepEqual([f.c, f.pat], [C.COLORS.dark.grey, 'mirror']); else if (big.includes(id)) assert.equal(f.pat, 'flat'); else if (id.startsWith('USA')) assert.equal(f.pat, 'stripe'); }
  assert.ok(cat.some((x) => x.k === '~'));
});

test('az alakzatok és a réteg sorai egymáshoz illenek a körzeteknél is; a település megyéje a táblázatból jön', () => {
  for (const m of ['winner', 'lean']) { const l = layerOf('cd', m), S = V.mapShapes(w, 'cd', undefined, l.plan), at = new Set(S.keys); for (const k of V.layerKeys(w, l)) assert.ok(at.has(k), k); }
  assert.equal(V.mapShapes(w, 'cd'), V.mapShapes(w, 'cd')); const c = V.mapShapes(w, 'cd', TX); V.refresh(w); assert.equal(V.mapShapes(w, 'cd', TX), c, 'változatlan beosztásra ugyanaz a tárgy');
  const P = V.placePoints(w, TX); P.keys.forEach((k, i) => assert.equal(V.homeCounty(w, k), 'cty:' + P.cty[i]));
});
