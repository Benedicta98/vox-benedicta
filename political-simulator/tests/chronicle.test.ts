import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { stateHash } from '../src/core/hash.ts'; import type { World } from '../src/world/types.ts';
import { dayOf, ymd } from '../src/core/calendar.ts'; import { ROW, VDEM } from '../src/world/data.ts'; import { regimeYears, track, worldChanges } from '../src/polity/view.ts'; import { scores } from '../src/polity/dims.ts';
import { CH, packRow, rowOf, stepYearbook, unpackRow, ybRow, ybYears, type YbRow } from '../src/world/yearbook.ts';
import { exec } from '../src/game/commands.ts';
import { changesPerYear, countryAt, demAt, endedAbroad, govList, headList, historyOf, homeAt, homeLine, marksOf, monthIx, partySpans, pmList, regimeAt, worldAt, yearLine } from '../src/world/chronicle.ts';
import { layerOf, layers } from '../src/maplayers/registry.ts'; import { colorsAt, mix } from '../src/maplayers/paint.ts'; import { project } from '../src/maplayers/flat.ts';
import { nextMarked, tickStep } from '../src/ui/scrub.ts'; import { digestOf, divergence, related } from '../src/save/digest.ts';

const clone = (w: World): World => JSON.parse(JSON.stringify(w)) as World, run = (w: World, day: number): World => { while (w.day < day) tick(w); return w; };
const bare = (w: World): string => { const { yb: _, ...r } = w; return stateHash(r); };
/* egy hosszabb világ az egész fájlhoz: 2027-től 2032 tavaszáig, közben évzáró másolatokkal */
const W = newGame({ seed: 'kronika-1', mode: 'observer', country: 'HUN' }), ends = new Map<number, World>();
for (let y = 2027; y <= 2031; y++) { run(W, dayOf(y, 12, 31)); ends.set(y, clone(W)); } run(W, dayOf(2032, 4, 20));

test('évkönyvsor: csomagolás és kibontás a lépésközön belül pontos, a tartományon kívüli érték „nincs adat”', () => {
  const r: YbRow = { regime: 5, dem: 0.873, sat: 48.3, stab: 0.512, growth: -0.0634, unemp: 0.1271, infl: 0.0333, debt: 1.2344, gdppc: 51.7346, pop: 1463.865 }, s = packRow(r), q = unpackRow(s);
  assert.equal(s.length, CH); assert.ok(!/["\\]/.test(s)); assert.equal(JSON.stringify(s).length, CH + 2);
  const step: Partial<Record<keyof YbRow, number>> = { dem: 0.0026, sat: 0.26, stab: 0.0026, growth: 0.00051, unemp: 0.00051, infl: 0.00051, debt: 0.00051 }; assert.equal(q.regime, 5);
  for (const k in step) assert.ok(Math.abs(q[k as 'dem']! - r[k as 'dem']!) <= step[k as 'dem']!, k); for (const k of ['gdppc', 'pop'] as const) assert.ok(Math.abs(q[k]! / r[k]! - 1) < 1e-4, k);
  for (const x of [0.00091, 0.0108, 9.99996, 10, 99999e-1]) assert.ok(Math.abs(unpackRow(packRow({ ...r, pop: x })).pop! / x - 1) < 1e-4, String(x));
  const none = unpackRow(packRow({ regime: null, dem: NaN, sat: 200, stab: -1, growth: 3, unemp: null, infl: 99, debt: 999, gdppc: 0, pop: 1e9 })); for (const k in none) assert.equal(none[k as 'dem'], null, k);
});
test('évkönyv: évente egy sor, az előző év végi állapottal; csak január 1-jén lép', () => {
  assert.deepEqual(ybYears(W), [2027, 2031]); assert.equal(W.yb!.r.length, 5); for (const s of W.yb!.r) assert.equal(s.length, W.yb!.c.length * CH);
  for (const [y, e] of ends) for (const id of ['HUN', 'FRA', 'IND', 'TUV', 'VEN']) { const a = ybRow(W, id, y)!, b = rowOf(e.countries[id]); assert.equal(a.regime, b.regime); assert.ok(Math.abs(a.growth! - b.growth!) < 0.0006); assert.ok(Math.abs(a.pop! / b.pop! - 1) < 1e-3); assert.ok(Math.abs(a.dem! - b.dem!) < 0.0026, `${id} ${y}`); }
  const v = clone(W), h = stateHash(v); stepYearbook(v); assert.equal(stateHash(v), h);
});
test('évkönyv: a világ többi része bitre azonos vele és nélküle, és a sorhoz nem kell véletlen', () => {
  const a = clone(ends.get(2027)!), b = clone(a); assert.equal(a.yb, undefined); run(a, dayOf(2028, 3, 5)); run(b, dayOf(2028, 1, 1)); assert.ok(b.yb); delete b.yb; run(b, dayOf(2028, 3, 5)); assert.ok(a.yb); assert.equal(b.yb, undefined); assert.equal(bare(a), bare(b));
  const c = clone(ends.get(2027)!), rng = JSON.stringify(c.rng); c.day = dayOf(2028, 1, 1); const before = bare(c); stepYearbook(c); assert.equal(JSON.stringify(c.rng), rng); assert.equal(bare(c), before); assert.ok(c.yb);
});
test('évkönyv: régi mentésnél a betöltés utáni első január 1-jén indul, kimaradt év üres marad', () => {
  const w = clone(ends.get(2030)!); delete w.yb; run(w, dayOf(2031, 1, 2)); assert.deepEqual(ybYears(w), [2030, 2030]); assert.equal(countryAt(w, 'FRA', 2029)!.leader, null); assert.equal(countryAt(w, 'FRA', 2029)!.eco.growth, null); assert.ok(countryAt(w, 'FRA', 2030)!.leader);
  w.day = dayOf(2034, 1, 1); stepYearbook(w); assert.equal(w.yb!.r.length, 4); assert.equal(w.yb!.r[1], ''); assert.equal(ybRow(w, 'FRA', 2031), null); assert.ok(ybRow(w, 'FRA', 2033)); assert.equal(endedAbroad(w, 2033), null);
});
test('historyOf: dokumentált és szimulált évek, lefedettség', () => {
  const H = historyOf(W), at = (y: number) => H.years.find((q) => q.y === y)!; assert.equal(H.first, VDEM.y0); assert.equal(H.last, 2032); assert.equal(H.start, 2027); assert.deepEqual(H.book, [2027, 2031]); assert.equal(H.years.length, H.last - H.first + 1);
  assert.deepEqual(at(1990), { y: 1990, src: 'doc', has: ['dem'] }); assert.equal(at(2027).src, 'sim'); assert.ok(at(2026).has.includes('elect')); assert.ok(!at(2026).has.includes('dem')); for (const k of ['regime', 'dem', 'book', 'gov', 'series'] as const) assert.ok(at(2029).has.includes(k), k);
});
test('worldAt: a rezsimtípusok száma és a váltások egyeznek a regimeYears és a worldChanges eredményével', () => {
  const R = regimeYears(W); R.years.forEach((y, i) => { assert.deepEqual(worldAt(W, y)!.counts, R.n.map((r) => r[i]), String(y)); }); const ch = worldChanges(W); for (const y of R.years) { const l = worldAt(W, y)!.changes; assert.equal(l.length, ch.filter((c) => ymd(c.d).y === y).length); assert.equal(l.length, changesPerYear(W).get(y) ?? 0); }
  for (const [y, e] of ends) for (const c of Object.values(e.countries)) if (c.pol) assert.equal(regimeAt(W, c.id, y)!.v, c.pol.regime, `${c.id} ${y}`);
});
/* A track() a január 1-jei pillanatképet rajzolja a saját napjára; a lezárt év értéke viszont az év végi állapot, ezért az évkönyv sorával egyezik (0,005-ös lépésköz), nem a pillanatképpel. */
test('demokráciaindex: a dokumentált szakasz a track()-é, a lezárt év az évkönyv év végi értéke; a kettő külön', () => {
  for (const id of ['HUN', 'FRA', 'CHN', 'BRA']) {
    const t = track(W, id, 'dem'); for (const [y, v] of t.doc) if (y < 2027) assert.deepEqual(demAt(W, id, y), { v, src: 'doc' });
    for (const [y, e] of ends) { assert.deepEqual(demAt(W, id, y), { v: ybRow(W, id, y)!.dem, src: 'sim' }, `${id} ${y}`); assert.ok(Math.abs(demAt(W, id, y)!.v - scores(e.countries[id].pol!.i).dem) < 0.0026); } assert.deepEqual(demAt(W, id, 2032), { v: scores(W.countries[id].pol!.i).dem, src: 'sim' });
    const l = yearLine(W, id, 'dem'); assert.ok(l.doc.every(([y]) => y < 2027) && l.sim.every(([y]) => y >= 2027)); assert.equal(l.sim.length, 6);
  }
});
test('demokráciaindex: a január 1-jei váltás a következő évé, nem az előzőé; évkönyv nélkül a pillanatkép marad', () => {
  const w = clone(W), P = w.countries.FRA.pol!, i = P.ser.findIndex((r) => r[0] === dayOf(2030, 1, 1)), book = ybRow(w, 'FRA', 2029)!.dem; assert.ok(i > 0); P.ser[i] = [P.ser[i][0], ...P.ser[i].slice(1).map((x) => Math.round(x * 0.5))]; assert.equal(demAt(w, 'FRA', 2029)!.v, book);
  delete w.yb; assert.ok(demAt(w, 'FRA', 2029)!.v < book! - 0.1);
});
test('homokozó: az összevont párt nem a kezdőnapon alakult, és a tagpárt támogatottsága egyszer számít', () => {
  const w = clone(ends.get(2029)!); w.mode = 'sandbox'; const n = w.nation, l = n.parties.filter((p) => p.active && !p.rest && p.id !== 'EGYEB').sort((a, b) => (n.support[b.id] ?? 0) - (n.support[a.id] ?? 0)), sum = (y: number): number => homeAt(w, y)!.parties.reduce((a, p) => a + (p.support?.v ?? 0), 0), was = new Map(homeAt(w, 2028)!.parties.map((p) => [p.id, p.support?.v])), s0 = sum(2028);
  assert.ok(l.length >= 4); assert.ok(exec(w, { k: 'merge', ids: [l[2].id, l[3].id], lead: l[2].id }).ok); const k2 = l[2].active ? l[2].id : l[3].id, out2 = k2 === l[2].id ? l[3].id : l[2].id; run(w, dayOf(2030, 2, 3)); assert.ok(exec(w, { k: 'merge', ids: [l[1].id, k2], lead: l[1].id }).ok); run(w, dayOf(2031, 2, 3)); // egymásba ágyazott összevonás
  const K = n.parties.find((p) => p.active && p.allianceOf?.includes(out2))!, span = partySpans(w).find((s) => s.p.id === K.id)!; assert.equal(span.born, null); assert.ok(!homeAt(w, 2027)!.rose.some((p) => p.id === K.id)); assert.ok(!marksOf(w).some((m) => m.d === w.start && m.k === 'party'));
  for (const p of homeAt(w, 2028)!.parties) assert.ok(Math.abs((p.support?.v ?? 0) - (was.get(p.id) ?? 0)) < 3e-4, `${p.short}: ${p.support?.v} / ${was.get(p.id)}`); assert.ok(Math.abs(sum(2028) - s0) < 5e-4); assert.ok(sum(2029) < 1.02); assert.ok(sum(2030) < 1.02);
});
test('a mutatósorból kiesett évet az évkönyv adja, annak híján nincs adat', () => { const w = clone(W), P = w.countries.FRA.pol!, a = demAt(w, 'FRA', 2028)!.v; P.ser = P.ser.slice(-2); assert.ok(Math.abs(demAt(w, 'FRA', 2028)!.v - a) < 0.02); delete w.yb; assert.equal(demAt(w, 'FRA', 2028), null); });
test('ahol nincs tárolt érték, ott kifejezetten nincs adat', () => {
  assert.equal(worldAt(W, 1989), null); assert.equal(worldAt(W, 2033), null); const d = worldAt(W, 2000)!; assert.equal(d.src, 'doc'); assert.equal(d.counts, null); const f = d.countries.FRA; assert.equal(f.regime, null); assert.equal(f.leader, null); assert.equal(f.party, null); for (const v of Object.values(f.eco)) assert.equal(v, null); assert.equal(f.dem!.src, 'doc');
  assert.equal(demAt(W, 'AND', 2000), null); assert.equal(demAt(W, 'FRA', 2026), null); assert.deepEqual(d.home!.parties, []); assert.deepEqual(d.home!.series, {}); assert.equal(countryAt(W, 'XXX', 2030), null);
  const w = clone(W); delete w.yb; const o = worldAt(w, 2029)!; assert.ok(o.counts); assert.equal(o.countries.FRA.leader, null); assert.equal(o.countries.FRA.eco.growth, null); assert.equal(endedAbroad(w, 2029), null); assert.ok(worldAt(w, 2032)!.countries.FRA.leader); assert.equal(historyOf(w).book, null);
});
test('a játszott ország: kormányfő, pártok, idősorok az évzáró állapottal egyeznek', () => {
  for (const [y, e] of ends) {
    const q = worldAt(W, y)!, n = e.nation, m = q.home!; assert.equal(m.pm?.name, n.actors[n.government!.pm].name, `kormányfő ${y}`); assert.equal(q.countries.HUN.leader!.v, m.pm!.name); assert.equal(m.head?.name, n.actors[n.president.actor].name, `államfő ${y}`);
    assert.deepEqual(m.parties.map((p) => p.id).sort(), n.parties.filter((p) => p.active && p.id !== 'EGYEB' && !p.rest).map((p) => p.id).sort(), `pártok ${y}`); assert.equal(m.series.growth.v, n.series.v.growth.at(-1)); assert.equal(m.elections.length, n.elections.filter((x) => ymd(x.day).y === y).length);
    for (const p of m.parties) if (p.support) assert.equal(p.support.v, n.series.v['p:' + p.id].at(-1));
  }
  assert.equal(monthIx(W, 2032), W.nation.series.v.gdp.length - 1); assert.equal(homeLine(W, 'infl').length, 6);
  const w = clone(W); w.mode = 'sandbox'; worldAt(w, 2032); assert.ok(exec(w, { k: 'sandbox', s: { eco: { growth: 0.09, infl: 0.2 } } }).ok); const s = worldAt(w, 2032)!.home!.series; assert.equal(s.growth.v, w.countries.HUN.eco.growth, 'a folyó év a mai állapot, nem a hónap elsejéé'); assert.equal(s.infl.v, 0.2); assert.equal(homeLine(w, 'growth').at(-1)![1], s.growth.v); assert.equal(worldAt(w, 2031)!.home!.series.growth.v, worldAt(W, 2031)!.home!.series.growth.v);
});
test('a krónika minden bejegyzése elérhető az évek valamelyikén, pontosan egyszer', () => { const H = historyOf(W), all = H.years.flatMap((y) => worldAt(W, y.y)!.home!.chron); assert.equal(all.length, W.nation.chron!.length); });
test('kormányok, tisztségviselők, pártok: hézag nélküli időrend, a kezdőnapi dokumentált', () => {
  const G = govList(W); assert.equal(G[0].src, 'doc'); assert.ok(G[0].since < W.start); G.slice(1).forEach((g, i) => { assert.equal(g.src, 'sim'); assert.equal(G[i].until, g.since); }); for (const l of [pmList(W), headList(W)]) l.slice(1).forEach((x, i) => assert.equal(l[i].until, x.since)); for (const g of G) assert.ok(g.pms.length && g.pms.every((p) => p.name));
  const S = partySpans(W); assert.ok(S.filter((s) => s.born === null).length >= 4); for (const s of S) if (s.born !== null) assert.ok(s.born >= W.start); const M = marksOf(W); assert.ok(M.every((m, i) => !i || M[i - 1].d <= m.d)); assert.equal(M.filter((m) => m.k === 'gov').length, G.length); assert.ok(M.some((m) => m.k === 'el' && m.src === 'doc'));
});
test('megszűnt külföldi pártok: aki eltűnt a névsorból, az egyszer szerepel', () => {
  const y0 = ends.get(2029)!, y1 = ends.get(2030)!, want = Object.values(y0.countries).filter((c) => c.id !== 'HUN').flatMap((c) => c.parties.filter((p) => !y1.countries[c.id].parties.some((q) => q.id === p.id) && p.rest !== 1 && p.name !== 'Egyéb erők').map((p) => `${c.id} ${p.name}`)).sort(), got = endedAbroad(W, 2030)!.map((e) => `${e.c} ${e.name}`).sort();
  for (const g of got) assert.ok(want.includes(g), g); assert.ok(got.length >= want.length - 2, `${got.length} / ${want.length}`);
});
test('térképrétegek: érték és szín ugyanabból az évből, adat nélkül null', () => {
  assert.ok(layers().length >= 11); for (const l of layers()) { const ys = l.years(W); assert.ok(ys.length, l.id); const c = l.value(W, 'FRA', ys[ys.length - 1]); assert.ok(c && c.text && c.color.length === 3, l.id); const g = l.legend(W, 2030); assert.ok(g.keys || g.scale); }
  assert.equal(layerOf('regime').value(W, 'FRA', 2000), null); assert.equal(layerOf('dem').value(W, 'FRA', 2000)!.src, 'doc'); assert.equal(layerOf('growth').value(W, 'FRA', 2026), null); assert.equal(layerOf('regime').value(W, 'SAU', 2030)!.v, regimeAt(W, 'SAU', 2030)!.v); assert.equal(layerOf('dem').years(W)[0], 1990); assert.ok(!layerOf('dem').years(W).includes(2026)); assert.equal(layerOf('nincs ilyen').id, 'regime');
  const m = colorsAt(W, layerOf('regime'), 2030); assert.equal(m.size, Object.keys(W.countries).length); assert.deepEqual(mix([0, 0, 0], [100, 50, 20], 0.5), [50, 25, 10]); assert.ok(project(180, 0)[0] > project(90, 0)[0]); assert.ok(project(0, 60)[1] > project(0, 30)[1]);
});
test('idősáv: következő jelölt év és feliratlépés', () => { const l = [{ y: 2030 }, { y: 2034 }, { y: 2034 }]; assert.equal(nextMarked(l, 2030, 1), 2034); assert.equal(nextMarked(l, 2030, -1), null); assert.equal(nextMarked(l, 2040, -1), 2034); assert.equal(tickStep(137, 700), 10); assert.equal(tickStep(137, 330), 20); assert.equal(tickStep(5, 700), 1); });
test('idővonalak: az azonos ág nem tér el, az új véletlenű ág első eltérése az elágazás után van', () => {
  const a = digestOf(W, 'a'), b = digestOf(clone(W), 'b'); assert.equal(divergence(a, b), null); assert.ok(JSON.stringify(a).length < 150000);
  const early = digestOf(ends.get(2030)!, 'korábbi'); assert.equal(divergence(a, early), null); // a közös szakasz azonos, a rövidebb idővonal nem eltérés
  const f = clone(ends.get(2028)!), fork = f.day; f.parent = f.id; f.id = 'vteszt'; f.seed += '~x'; f.rng = {}; run(f, dayOf(2030, 2, 1)); const d = divergence(a, digestOf(f, 'ág')); assert.ok(d && d.day > fork && d.day < fork + 400, JSON.stringify(d));
  const H = [{ branch: 'a', parent: null }, { branch: 'b', parent: 'a' }, { branch: 'c', parent: 'b' }, { branch: 'z', parent: null }]; assert.ok(related(H, 'c', 'a')); assert.ok(related(H, 'b', 'c')); assert.ok(!related(H, 'z', 'a')); assert.ok(related([{ branch: 'a', parent: null }], 'uj', 'a', 'a'));
});
void ROW;
