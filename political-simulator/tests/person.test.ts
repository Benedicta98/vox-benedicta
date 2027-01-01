/** Politikusi adatlap: a pálya olvasómodellje (dokumentált és szimulált állomások, hézagok, átfedések), a „nincs adat” esetek és a valós személyek alakjának szabálya. */
import { registerHooks } from 'node:module';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs';
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { newGame } = await import('../src/game/newgame.ts');
const L = await import('../src/people/life.ts');
const { castOf, pressProgram, interviewProgram, debateProgram, newsProgram } = await import('../src/tv/rundown.ts');
const { figureKey, figureLook, PLAIN } = await import('../src/characters/figure.ts');
const { dayOf } = await import('../src/core/calendar.ts');
const { goneIn, nameOf } = L;
import type { Station } from '../src/people/life.ts';
import type { Chron, World } from '../src/world/types.ts';
const fresh = (): World => newGame({ seed: 'person-1', mode: 'observer', country: 'HUN' });
const W0 = fresh(), D = dayOf;
const st = (o: Partial<Station>): Station => ({ k: 'min', lane: 'min', t: 'x', from: 0, to: 10, now: false, src: 'sim', ...o });
/** Kitalált szereplők és krónikasorok egy friss világban: a 100 éves futás hordaléka nélkül, kézzel ellenőrizhető napokkal. */
function staged(): { w: World; ids: string[] } {
  const w = fresh(), n = w.nation, ids = Object.values(n.actors).filter((a) => !a.q && a.active && a.kind !== 'institution').slice(0, 3).map((a) => a.id), s = w.start, pm0 = n.government!.pm, [a, b, c] = ids, nm = (i: string): string => n.actors[i].name, P = n.parties[0];
  const C: Chron[] = [
    { day: s + 100, kind: 'minister', text: `Pénzügyminisztérium: ${nm(a)} váltja ${nm(b)} minisztert`, actors: [a, b] },
    { day: s + 400, kind: 'leader', text: `${P.short}: ${nm(a)} az új pártelnök, elődje ${nm(P.leader)}`, party: P.id, actors: [a, P.leader] },
    { day: s + 500, kind: 'pm', text: `${nm(a)} az új kormányfő, elődje ${nm(pm0)}`, actors: [a, pm0] },
    { day: s + 900, kind: 'gov', text: `Megalakult Régi Elemér kormánya: ${P.short}`, actors: ['a-torolt'], party: n.government!.parties[0] }, // ugyanaz a vezető párt: a motor megtarthatta a minisztereit
    { day: s + 1000, kind: 'reshuffle', text: 'Kormányátalakítás: 3 tárca élén csere (Belügyminisztérium, Agrárminisztérium, Kulturális minisztérium)', actors: [b, c, a] },
  ];
  n.chron = C; w.day = s + 1500; n.government!.pm = 'a-torolt'; n.government!.ministers = []; P.leader = a; return { w, ids };
}

test('a krónikából: kormányfő, pártelnök és miniszter kezdettel, véggel, elődökkel; az átfedő tisztségek megmaradnak', () => {
  const { w, ids: [a, b, c] } = staged(), s = w.start, A = L.simStations(w, a);
  assert.deepEqual(A.map((x) => [x.k, x.from! - s, x.to === null ? null : x.to - s, x.now]), [['min', 100, 1500, false], ['lead', 400, null, true], ['pm', 500, 900, false], ['min', 1000, 1500, false]]);
  assert.equal(A[0].late, true, 'azonos vezető pártú újraalakításkor a miniszter maradhatott: a vége csak a legkésőbbi lehetséges nap');
  assert.equal(A[3].late, true, 'a mai kormányban nem szereplő miniszter vége csak legkésőbbi nap'); assert.equal(A[2].next?.name, 'Régi Elemér'); assert.equal(A[2].next?.gone, true); assert.equal(A[2].prev?.gone, false);
  const B = L.simStations(w, b); assert.deepEqual(B.map((x) => [x.from! - s, x.to! - s, !!x.held]), [[0, 100, true], [1000, 1500, false]], 'a leváltott miniszter a kezdőnapon már hivatalban volt');
  assert.equal(L.simStations(w, c)[0].t, 'miniszter: Agrárminisztérium'); assert.ok(A.every((x) => x.src === 'sim'));
});
test('dokumentált és szimulált rész: a forrásból vett megbízatás a kezdőnapon véget ér, a folytatás szimuláció', () => {
  const w = fresh(), n = w.nation, pm = n.actors[n.government!.pm]; assert.ok(pm.q); const day0 = L.homeLife(w, pm); assert.ok(day0.some((x) => x.k === 'pm' && x.src === 'doc' && x.open)); assert.ok(day0.every((x) => x.src === 'doc'), 'a kezdőnapon nincs szimulált állomás');
  w.day += 700; const l = L.homeLife(w, pm), p = l.filter((x) => x.k === 'pm'); assert.deepEqual(p.map((x) => x.src), ['doc', 'sim']); assert.equal(p[0].to, w.start); assert.equal(p[1].from, w.start); assert.equal(p[1].held, true); assert.equal(p[1].now, true);
  for (const x of l) if (x.src === 'doc') assert.ok(x.from! <= w.start && x.to! <= w.start, 'dokumentumként semmi sem nyúlhat a kezdőnap mögé'); else assert.ok(x.from === null || x.from >= w.start);
  assert.equal(L.tally(l, w.day).find((t) => t.k === 'pm')!.n, 1, 'a kezdőnapon átnyúló megbízatás egynek számít');
});
test('a sávos pályarajz: sorrend, egymást fedő azonos tisztségek külön sávban, kezdet nélküli állomás kimarad és számolva van', () => {
  const C = L.careerLine([st({ from: 0, to: 50 }), st({ from: 20, to: 60 }), st({ from: 60, to: 80 }), st({ k: 'pm', lane: 'pm', from: 30, to: null, now: true }), st({ k: 'mp', lane: 'mp', from: null, to: null, now: true })], 400)!;
  assert.deepEqual(C.lanes.map((l) => [l.key, l.st.length]), [['pm0', 1], ['min0', 2], ['min1', 1]]); assert.equal(C.hidden, 1); assert.deepEqual([C.from, C.to], [0, 400]);
  assert.equal(L.careerLine([], 10), null); assert.equal(L.careerLine([st({ from: null, to: null, now: true })], 10), null);
  const byLane = L.careerLine([st({ k: 'oth', lane: '2' }), st({ k: 'oth', lane: '5', from: 20, to: 30 })], 40, (_k, l) => 'fok ' + l, true)!; assert.deepEqual(byLane.lanes.map((l) => l.name), ['fok 5', 'fok 2']);
});
test('összesítés: az egymást fedő napok egyszer számítanak, a hiányos adat jelölve van', () => {
  const [t] = L.tally([st({ from: 0, to: 100 }), st({ from: 50, to: 150 }), st({ from: 200, to: 210 }), st({ from: null, to: 300 })], 400); assert.deepEqual([t.n, t.sim, t.doc, t.gap], [4, 160, 0, true]);
});
test('nincs adat: aki nem vezetett pártot, annak nincs pártelnöki eredménye; ismeretlen születési év, hiányzó évkönyv, ismeretlen szereplő', () => {
  const { w, ids: [a, b] } = staged(), n = w.nation; assert.deepEqual(L.ledElections(w, n.actors[b]), []);
  n.elections.push({ ...n.elections[0], id: 'e-t', day: w.start + 600, simulated: true, list: { [n.parties[0].id]: 0.4, x: 0.5 }, seats: { [n.parties[0].id]: 80, x: 119 } }); const led = L.ledElections(w, n.actors[a]); assert.deepEqual(led.map((e) => [e.day - w.start, e.share, e.seats, e.total, e.src, e.first]), [[600, 0.4, 80, 199, 'sim', false]]);
  assert.equal(L.cohortOf(w, null), null); assert.deepEqual(L.partyPath(w, undefined, 0, null), []); assert.deepEqual(L.foreignLife(w, 'FRA', 'nincs'), []); assert.deepEqual(L.simStations(w, 'nincs'), []);
  delete w.yb; assert.deepEqual(L.reigns(w, 'FRA', 'Bárki'), []);
});
test('törölt szereplő: a neve a krónika szövegéből olvasható, és a bejegyzés kimondja, hogy nincs adatlapja', () => {
  const { w } = staged(), c = w.nation.chron![3]; assert.deepEqual(nameOf(w, 'a-torolt'), { id: 'a-torolt', name: 'Régi Elemér', gone: true }); assert.deepEqual(goneIn(w, c), ['Régi Elemér']); assert.deepEqual(goneIn(w, w.nation.chron![0]), []); assert.equal(nameOf(w, 'a-semmi'), null);
});
test('külföldi vezető: dokumentált kezdet, szimulált folytatás; a kiesett kezdetű állomásnak nincs kitalált napja', () => {
  const w = fresh(), c = w.countries.FRA, E = c.elite!, id = E.hog!, a = E.p[id]; assert.ok(a.q); assert.deepEqual(L.foreignLife(w, 'FRA', id).map((x) => [x.k, x.src]), [['pm', 'doc']]);
  w.day += 400; a.car = [[w.start + 300, 'g']]; a.role = 'X'; delete E.hog; const l = L.foreignLife(w, 'FRA', id); assert.deepEqual(l.map((x) => [x.src, x.from === null ? null : x.from >= w.start, x.to! - w.start]), [['doc', false, 0], ['sim', true, 300]]);
  const p = Object.values(E.p).find((x) => !x.q)!; p.role = 'F'; p.since = w.start + 380; for (const q of c.parties) if (q.leader === p.id) delete q.leader; p.car = [[w.start + 20, 'C'], [w.start + 30, 'g'], [w.start + 40, 'L'], [w.start + 50, 'l'], [w.start + 380, 'C']];
  const o = L.foreignLife(w, 'FRA', p.id); assert.deepEqual(o.map((x) => [x.k, x.from === null ? null : x.from - w.start, x.to! - w.start]), [['pm', null, 30], ['lead', 40, 50]]); assert.equal(L.foreignMarks(w, 'FRA', p.id).length, 2);
  assert.ok(L.foreignElections(w, 'FRA', a.name, L.foreignLife(w, 'FRA', id)).every((e) => e.sim || e.day >= D(2025, 9, 9)), 'a hivatalba lépése előtti választás nem az övé');
});

test('évkönyv: ki kitől vette át az ország vezetését; a szomszédos sorokból áll össze, a hiányzó szomszéd null', () => {
  const w = fresh(), y = 2027; w.yb = { ...(w.yb ?? { c: [], p: [], g: {}, r: [], e: [] }), y0: y, l: { FRA: [[0, 'A B', 1], [2, 'C D'], [5, 'A B']] } } as unknown as NonNullable<World['yb']>; w.yb.g ??= {};
  assert.deepEqual(L.reigns(w, 'FRA', 'A B'), [{ from: 2027, to: 2028, prev: null, next: 'C D' }, { from: 2032, to: null, prev: 'C D', next: null }]); assert.deepEqual(L.reigns(w, 'FRA', 'C D').map((r) => [r.from, r.to]), [[2029, 2031]]);
});
test('a lapok minden fülön kirajzolódnak: külföldi vezetők, a saját ország valós és kitalált szereplői, törölt szereplő', async () => {
  const { foreignPage, personStage } = await import('../src/ui/s-person.ts'), { people } = await import('../src/ui/s-people.ts'); const { w, ids } = staged(), text = (v: unknown): string => (Array.isArray(v) ? v.map(text).join(' ') : v && typeof v === 'object' ? text((v as { c: unknown }).c) : v === null || v === undefined || v === false ? '' : String(v)), bad = /undefined|NaN|\[object|\bnull\b/;
  const app = (ui: Record<string, unknown>): any => ({ w, ui, screen: 'people', theme: 'dark', settings: {}, v: (k: string, d: unknown) => ui[k] ?? d, set: () => {}, go: () => {} }); let n = 0;
  for (const tab of ['sum', 'car', 'pol', 'rel']) {
    for (const c of ['FRA', 'DEU', 'GBR', 'RUS', 'CHN', 'SAU', 'USA', 'POL']) for (const id of Object.keys(w.countries[c].elite?.p ?? {}).slice(0, 6)) { const fl = `${c}|${id}`, t = text(Object.values(foreignPage(app({ 'ppl.for': 'f|' + fl, 'ppl.tab': tab }), fl)!)); n++; assert.doesNotMatch(t, bad, `${fl} ${tab}`); }
    for (const a of [...Object.values(w.nation.actors).filter((x) => x.q).slice(0, 12).map((x) => x.id), ...ids]) { const A = app({ actor: a, 'ppl.for': 'a|' + a, 'ppl.tab': tab }), t = text(Object.values(people(A))); assert.doesNotMatch(t, bad, `${a} ${tab}`); assert.equal(!!personStage(A), !!w.nation.actors[a].q, 'valós személynél kártya, kitaláltnál 3D-alak'); }
  } assert.ok(n > 60); assert.match(text(Object.values(people(app({ actor: 'a-torolt' })))), /Régi Elemér.*adatlap már nem érhető el/s);
});

// ---------- a valós személyek alakja ----------
test('valós személy soha nem jut el magvetett külsővel az arcgenerátorig: minden valós szereplő ugyanazt a semleges alakot kapja', () => {
  let real = 0, fict = 0; for (const a of Object.values(W0.nation.actors)) { const c = castOf(W0, a), l = figureLook(c, 'eu'); if (a.q) { real++; assert.equal(l, PLAIN, a.name); assert.equal(c.look, 0); assert.equal(c.real, true); } else { fict++; assert.notEqual(l, PLAIN); assert.equal(c.look, a.look); assert.equal(c.real, undefined); } } assert.ok(real > 20 && fict > 0);
  assert.equal(PLAIN.plain, true); assert.equal(PLAIN.beard, 0); assert.equal(PLAIN.glasses, false); assert.ok(Object.isFrozen(PLAIN)); assert.ok(['jaw', 'len', 'nose', 'noseW', 'brow', 'cheek', 'lip', 'eye', 'fat'].every((k) => PLAIN[k as 'jaw'] === 0));
  const two = Object.values(W0.nation.actors).filter((a) => a.q).slice(0, 2).map((a) => castOf(W0, a)); assert.notEqual(figureKey(two[0], 'eu'), figureKey(two[1], 'eu'), 'két személy két külön alak ugyanabban a teremben'); assert.equal(figureLook({ look: 777, sex: 1, age: 70, real: true }, 'af'), PLAIN, 'a mag akkor sem számít, ha mégis átadják');
});
test('a műsorokban valós személy helyett kitalált szóvivő áll, aki kaphat arcot', () => {
  const w = W0, n = w.nation, pm = n.actors[n.government!.pm], realNames = new Set(Object.values(n.actors).filter((a) => a.q).map((a) => a.name));
  for (const p of [pressProgram(w, pm), interviewProgram(w, pm), debateProgram(w), newsProgram(w)]) for (const c of p.cast) { if (realNames.has(c.name)) assert.equal(figureLook(c, 'eu'), PLAIN, `${p.kind}: ${c.name}`); else assert.ok(!c.real); }
});
test('őrszem: név szerint szereplő alakot csak a társulat (Troupe) hoz létre, és az arcgenerátort a kapun kívül más nem hívja', () => {
  const root = new URL('../src/', import.meta.url), files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\\/g, '/')), who = (re: RegExp): string[] => files.filter((f) => re.test(readFileSync(new URL(f, root), 'utf8'))).sort();
  assert.deepEqual(who(/new Human\(/), ['app/dev.ts', 'tv/director.ts']); assert.deepEqual(who(/\bmakeLook\(/), ['app/dev.ts', 'characters/figure.ts', 'characters/head.ts', 'characters/human.ts']);
  assert.match(readFileSync(new URL('tv/director.ts', root), 'utf8'), /new Human\(this\.r, figureLook\(/); assert.match(readFileSync(new URL('app/main.ts', root), 'utf8'), /hasFigure\(w, id\) && rooms\) void stage\.go\('portrait'/);
});
