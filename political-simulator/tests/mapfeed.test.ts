/** Térképesemények: minden esemény meglévő motorbejegyzés, a helye nem pontosabb a bejegyzésénél, a folyam semmit nem ír a világba; jelek, korlát, repülés, körvonal. */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { World } from '../src/world/types.ts';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import '../src/usa/index.ts';
import { stateHash } from '../src/core/hash.ts';
import { MAP_CATS, mapEvents, type MapEvent, newsOf, placeKey, tidy } from '../src/world/mapfeed.ts';
import { allMapEvents, mapRecord, mapTargets, registerMapModule } from '../src/maplayers/registry.ts';
import '../src/maplayers/us-module.ts';
import { anchorOf, areaOf, CAT_DEF, marksOf, topOf } from '../src/maplayers/marks.ts';
import { planFlight } from '../src/globe/flight.ts';
import { orderedOutline } from '../src/globe/outline.ts';
import { countryOutline } from '../src/globe/mesh.ts';
import { arcPoint } from '../src/globe/arcs.ts';
import { GlobeCamera } from '../src/globe/camera.ts';
import { CITIES, GEO, ROW, SOVEREIGN } from '../src/world/data.ts';
import { regionAt } from '../src/globe/pick.ts';

const run = (o: Parameters<typeof newGame>[0], days: number): World => { const w = newGame(o); for (let i = 0; i < days; i++) tick(w); return w; };
const WORLDS: [string, World][] = [['Magyarország', run({ seed: 'mf-hun', mode: 'observer', country: 'HUN' }, 1200)], ['Lengyelország', run({ seed: 'mf-pol', mode: 'observer', country: 'POL' }, 1200)], ['Egyesült Államok', run({ seed: 'mf-usa', mode: 'observer', country: 'USA', us: true, fic: { id: 'riverdale' } }, 760)]];
/** a bejegyzés napja és szövege a saját mezőiből */
const dayOf = (r: unknown): number => { const x = r as { day?: number; d?: number }; return x.day ?? x.d!; };
const textOf = (r: unknown): string | undefined => { const x = r as Record<string, unknown>; return (x.title ?? x.text ?? x.t) as string | undefined; };

for (const [name, w] of WORLDS) {
  const all = allMapEvents(w, w.start, w.day);
  test(`${name}: minden esemény egy meglévő motorbejegyzésé, ugyanazzal a nappal és a motor címével`, () => {
    assert.ok(all.length > 150, `${all.length} esemény`); assert.equal(new Set(all.map((e) => e.id)).size, all.length, 'egyedi azonosítók');
    for (const e of all) {
      const r = mapRecord(w, e.id); assert.ok(r, e.id); assert.equal(dayOf(r), e.day, e.id); assert.ok(e.day > w.start && e.day <= w.day); assert.ok(MAP_CATS.includes(e.cat) && e.title && e.w > 0 && e.w <= 1, JSON.stringify(e));
      const t = textOf(r), src = e.id.split(':')[0]; if (src === 'us') continue; // az amerikai napló szövege helyőrzős: a címet a modell saját feloldója adja
      if (t !== undefined && src !== 'summit' && src !== 'crisis') assert.equal(e.title, t, e.id);
      if (src === 'archive') assert.equal(newsOf(w, e)?.title, e.title); if (src === 'summit' || src === 'crisis') assert.ok(w.intl!.log.some((l) => l.day === e.day && l.text === e.title), e.id);
      if (e.news) assert.equal(newsOf(w, e)?.day, e.day);
    }
  });
  test(`${name}: a hely nem pontosabb a bejegyzésénél`, () => {
    for (const e of all) {
      const p = e.place, r = mapRecord(w, e.id) as Record<string, unknown>, n = w.nation;
      if (p.k === 'region') { assert.equal(r.region, p.r); assert.deepEqual(p.geo, n.regions.find((x) => x.id === p.r)!.geo); } else if (e.id.startsWith('news:')) assert.ok(!r.region, `régiós hír régió nélkül: ${e.id}`);
      if (p.k === 'town') assert.ok(w.local!.gov![p.key].log.includes(r as never)); if (p.k === 'state') assert.equal(r.u, p.st); if (p.k === 'pair' && e.id.startsWith('intl:')) assert.deepEqual([...new Set(r.c as string[])].sort(), [p.a, p.b].sort());
      if (p.k !== 'pair' && p.k !== 'group') { const a = anchorOf(p); assert.ok(a && Math.abs(a[0]) <= 180 && Math.abs(a[1]) <= 90, placeKey(p)); }
    }
  });
  test(`${name}: a folyam semmit nem ír a világba, és kétszer ugyanazt adja`, () => { const h = stateHash(w), a = allMapEvents(w, w.day - 365, w.day), b = allMapEvents(w, w.day - 365, w.day); mapTargets(w); assert.deepEqual(a, b); assert.equal(stateHash(w), h); });
  test(`${name}: szűkebb időszak a bővebb része, a legfrissebb elöl`, () => { const y = all.filter((e) => e.day >= w.day - 365), q = allMapEvents(w, w.day - 365, w.day); assert.deepEqual(q.map((e) => `${e.day}|${placeKey(e.place)}|${e.cat}`).sort(), y.map((e) => `${e.day}|${placeKey(e.place)}|${e.cat}`).sort()); for (let i = 1; i < q.length; i++) assert.ok(q[i - 1].day >= q[i].day); });
}
test('a magyar világban a hazai szálak és a települési beruházások is a térképre kerülnek; a kategóriák száma', () => {
  const c = (w: World): Record<string, number> => { const o: Record<string, number> = {}; for (const e of allMapEvents(w, w.start, w.day)) o[e.cat] = (o[e.cat] ?? 0) + 1; return o; }, h = c(WORLDS[0][1]), u = c(WORLDS[2][1]);
  for (const k of ['economy', 'government', 'reform', 'movement', 'infrastructure', 'cooperation', 'conflict']) assert.ok(h[k] > 0, k); assert.ok(u.government > 20 && !u.infrastructure); for (const [n, w] of WORLDS) console.log(n, JSON.stringify(c(w)));
});
test('az amerikai modul tagállami eseményt ad; a fiktív település a befogadó megyéjén áll, jelvénnyel', () => {
  const w = WORLDS[2][1], l = allMapEvents(w, w.start, w.day).filter((e) => e.place.k === 'state'); assert.ok(l.length > 0); const t = mapTargets(w); assert.equal(t.length, 1); assert.equal(t[0].badge, 'fiktív'); assert.equal(t[0].place.k, 'county'); assert.ok(anchorOf(t[0].place)![0] < -66); assert.equal(mapTargets(WORLDS[0][1]).length, 0);
});
test('háború és fegyverszünet: minden országpárnál a cím két országa áll, akkor is, ha az egyik neve egy harmadikét tartalmazza (Dél-Szudán, Egyenlítői-Guinea)', () => {
  const w = run({ seed: 'mf-war', mode: 'observer', country: 'HUN' }, 3), n = w.nation, hu = (c: string): string => ROW.get(c)!.hu, ids = SOVEREIGN.map((r) => r.id).filter((c) => w.countries[c] && c !== w.focus); w.intl = undefined; for (const c of Object.values(w.countries)) { c.pol = undefined; c.elite = undefined; } n.chron = []; w.archive = {};
  /* a 8 ismert hibás pár, mindkét irányból */ for (const [a, b] of [['SDS', 'UGA'], ['SDS', 'KEN'], ['GNB', 'GMB'], ['GNQ', 'GAB'], ['SDN', 'SDS']].filter((p) => p.every((c) => w.countries[c]))) for (const [p, q] of [[a, b], [b, a]]) { n.news = [{ id: 'h', day: w.day, topic: 'world', w: 0.6, title: `Fegyverszünet: ${hu(p)} és ${hu(q)}`, body: '', country: p, actors: [], tone: 0 } as never]; const e = mapEvents(w, w.day, w.day); assert.deepEqual(e.map((x) => x.place), [{ k: 'pair', a: p, b: q }], `${hu(p)}–${hu(q)}`); }
  const names = ids.filter((c) => ids.some((o) => o !== c && (hu(o).includes(hu(c)) || hu(c).includes(hu(o))))), bad: string[] = []; assert.ok(names.length >= 6);
  n.news = names.flatMap((a) => ids.flatMap((b) => (a === b ? [] : [[a, b], [b, a]]))).map(([a, b], i) => ({ id: 'h' + i, day: w.day, topic: 'world', w: 0.6, title: i % 2 ? `Fegyveres konfliktus tört ki: ${hu(a)} és ${hu(b)}` : `Elhallgattak a fegyverek ${hu(a)} és ${hu(b)} között`, body: `${a}|${b}`, country: a, actors: [], tone: 0 }) as never);
  for (const e of mapEvents(w, w.day, w.day)) { const x = newsOf(w, e)!; if (placeKey(e.place) !== x.body.split('|').sort().join('|')) bad.push(x.title + ' → ' + placeKey(e.place)); } assert.deepEqual(bad.slice(0, 5), []); assert.ok(mapEvents(w, w.day, w.day).length > 500);
});
test('a lakott amerikai területeknek is van helyük a térképen: közepük, területük és nevük van', () => {
  for (const [st, c] of [['GU', 'GUM'], ['MP', 'MNP'], ['VI', 'VIR'], ['AS', 'ASM'], ['PR', 'PRI']]) { const a = anchorOf({ k: 'state', st }), g = areaOf({ k: 'state', st }); assert.ok(a && Math.abs(a[1]) < 30, st); assert.ok(g.length > 0 && g.every((x) => x.c === c), `${st}: ${g.map((x) => x.c)}`); }
  assert.equal(anchorOf({ k: 'state', st: 'XX' }), null); assert.deepEqual(areaOf({ k: 'state', st: 'XX' }), []);
});
test('új modul ugyanúgy csatlakozik; a modul eseménye a saját naplójából keresődik vissza', () => {
  const w = WORLDS[1][1], rec = { day: w.day, t: 'próba' }; registerMapModule({ id: 'proba', events: () => [{ id: 'proba:1', day: w.day, cat: 'movement', kind: 'x', place: { k: 'country', c: 'FRA' }, w: 0.5, title: 'próba' }], record: (_, id) => (id === 'proba:1' ? rec : null), targets: () => [{ id: 'p', label: 'P', place: { k: 'country', c: 'FRA' } }] });
  assert.ok(allMapEvents(w, w.day, w.day).some((e) => e.id === 'proba:1')); assert.equal(mapRecord(w, 'proba:1'), rec); assert.equal(mapTargets(w).length, 1); registerMapModule({ id: 'proba' }); assert.equal(mapTargets(w).length, 0);
});
test('ugyanaz az ügy egyszer szerepel, a kormányváltás jele nem vész el', () => {
  const e = (id: string, o: Partial<MapEvent> = {}): MapEvent => ({ id, day: 5, cat: 'government', kind: 'x', place: { k: 'country', c: 'FRA' }, w: 0.4, title: id, ...o }); const r = tidy([e('a', { turn: 1 }), e('b', { news: 'n1' }), e('c', { cat: 'reform' })]); assert.equal(r.length, 2); assert.deepEqual(r.find((x) => x.id === 'b')?.turn, 1);
});
test('jelek: a korlát, a „további” szám és a messziről összevont helyek', () => {
  const w = WORLDS[0][1], l = allMapEvents(w, w.day - 365, w.day), t = topOf(l, w.day, 365, 42, 10); assert.equal(t.length, 42); assert.ok(t.filter((e) => e.place.k === 'town').length <= 10);
  const q = marksOf(t, w.day, 365), f = marksOf(t, w.day, 365, true); assert.equal(q.shown, 42); assert.ok(f.marks.length <= q.marks.length); assert.ok(f.marks.every((m) => !/[/:]/.test(m.key)), 'messziről csak országok és országpárok'); for (const m of q.marks) assert.ok(m.age >= 0 && m.age <= 1 && (m.at || m.arc));
});
test('az ország jele a fővárosnál, nem a tengeren; főváros adata nélkül a felirat helyén', () => {
  const caps = new Map(CITIES.filter((c) => c[5]).reverse().map((c) => [c[0], [c[2], c[3]]])), off: string[] = [], was: string[] = []; let n = 0; const land = (a: number[], c: string): boolean => [[0, 0], [0.15, 0], [-0.15, 0], [0, 0.15], [0, -0.15]].some(([x, y]) => { const i = regionAt(a[0] + x, a[1] + y); return i >= 0 && GEO.regions[i].c === c; });
  for (const r of SOVEREIGN) { const a = anchorOf({ k: 'country', c: r.id })!; assert.ok(a, r.id); const q = caps.get(r.id); if (!q) { const f = new GlobeCamera().frame(r.id); assert.deepEqual(a, [f.lon, f.lat]); continue; } n++; assert.deepEqual(a, q); if (!land(a, r.id)) off.push(r.id); const f = new GlobeCamera().frame(r.id); if (!land([f.lon, f.lat], r.id)) was.push(r.id); }
  /* a térkép körvonala egyszerűsített: a kis szigetek és a parti fővárosok néhány kilométerre kívül eshetnek */
  console.log(`főváros: ${n}/${SOVEREIGN.length}; 15 km-en belül sem a saját területén: ${off.length} (${off.join()}), a felirat helyével ${was.length} volna (${was.join()})`); assert.ok(n > 180 && off.length < was.length);
});
test('a csoportok alakja és ábrája mind különböző: a jel szín nélkül is azonosítható', () => { assert.equal(new Set(MAP_CATS.map((c) => JSON.stringify(CAT_DEF[c].shape))).size, 8); assert.equal(new Set(MAP_CATS.map((c) => CAT_DEF[c].d)).size, 8); });
test('repülés: pontosan megérkezik, távoli célnál hátrál, a dátumvonalon a rövidebb úton megy át', () => {
  const a = { lon: 19, lat: 47, dist: 1.15 }, f = planFlight(a, { lon: -96, lat: 38, dist: 1.3 }); a.lon = 50; /* a nézet közben változik */ assert.deepEqual(f.at(1), { lon: -96, lat: 38, dist: 1.3 }); assert.ok(Math.abs(f.at(0).lon - 19) < 1e-6); assert.ok(f.at(0.5).dist > 1.9, String(f.at(0.5).dist)); assert.ok(f.ms <= 3.4); let p = 19; for (let k = 0.05; k <= 1; k += 0.05) { const v = f.at(k); assert.ok(v.lon <= p + 1e-9 && v.dist > 1.02 && v.dist <= 5); p = v.lon; }
  const d = planFlight({ lon: 170, lat: 0, dist: 1.3 }, { lon: -170, lat: 0, dist: 1.3 }); assert.ok(d.at(0.5).lon > 175 && d.at(0.5).lon < 185); assert.ok(planFlight({ lon: 19, lat: 47, dist: 1.5 }, { lon: 19.5, lat: 47, dist: 1.52 }).len < 0.8, 'közeli cél nem repülés');
});
test('a repülést bármely beavatkozás megszakítja, és a nézet ott marad', () => {
  class C extends GlobeCamera { go(): void { this.w = 700; this.h = 800; this.view = { lon: 19, lat: 47, dist: 1.2 }; this.goal = { lon: 120, lat: 10, dist: 1.3 }; this.takeoff(); } s(d: number): boolean { return this.step(d); } }
  const c = new C(); c.go(); assert.ok(c.flying && c.moving); assert.ok(c.s(0.9)); const v = { ...c.view }; c.goal.dist = 1 + (c.goal.dist - 1) * 2; assert.equal(c.s(0.1), false); assert.equal(c.flying, false); assert.deepEqual(c.view, v); assert.ok(Math.abs(c.goal.lon - v.lon) < 1e-9 && c.goal.dist > v.dist);
  c.go(); c.s(0.5); c.goal = { ...c.view }; assert.equal(c.s(0.1), false); c.go(); for (let i = 0; i < 60; i++) c.s(0.1); assert.equal(c.flying, false); assert.deepEqual(c.view, { lon: 120, lat: 10, dist: 1.3 });
});
test('a kirajzolható körvonal ugyanazokból a szakaszokból áll, mint a határ, és folytonos', () => {
  for (const c of ['ITA', 'HUN', 'USA', 'NOR', 'LSO']) { const a = countryOutline(c).d.length, L = orderedOutline(c).d; assert.equal(L.length, a, c); let jumps = 0; for (let i = 7; i < L.length; i += 7) if (Math.hypot(L[i] - L[i - 4], L[i + 1] - L[i - 3], L[i + 2] - L[i - 2]) > 1e-6) jumps++; assert.ok(jumps < 40 + GEO.regions.filter((r) => r.c === c).reduce((s, r) => s + r.a.length, 0), `${c}: ${jumps}`); } 
  const p = arcPoint([0, 0], [90, 0], 0.5); assert.ok(Math.hypot(...p) > 1.2); assert.ok(Math.abs(Math.hypot(...arcPoint([0, 0], [90, 0], 0)) - 1.0015) < 1e-6);
});
