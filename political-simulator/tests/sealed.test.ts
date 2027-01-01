/**
 * A megállás doboza és ami mögötte van: a meg nem nyitott választási eredményt a térkép nem árulja el, a doboz 3D nélkül nem kínál tévéműsort,
 * és a bezárt sáv, illetve a mozi nézet váltása után a billentyűzet fókusza a helyén marad.
 */
import { registerHooks } from 'node:module';
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { App as AppT } from '../src/app/app.ts';
import type { World } from '../src/world/types.ts';
import type { Child, V } from '../src/ui/vdom.ts';

/** annyi a böngészőből, amennyi a fókusz követéséhez kell: a megnevezett elemek kiválasztóval kereshetők */
interface Node { q: string[]; on: boolean }
const page: Node[] = [], frames: (() => void)[] = [], BODY: Node = { q: [], on: true };
const el = (n: Node): object => ({ get isConnected() { return n.on; }, focus() { if (n.on) doc.activeElement = this; }, n });
const els = new Map<Node, object>(); const put = (...q: string[]): object => { const n = { q, on: true }, e = el(n); page.push(n); els.set(n, e); return e; };
const body = el(BODY), doc: Record<string, unknown> & { activeElement: unknown } = { body, documentElement: {}, activeElement: body, getElementById: () => null, querySelector: (s: string) => { const n = page.find((x) => x.on && x.q.includes(s)); return n ? els.get(n) : null; } };
Object.assign(globalThis as Record<string, unknown>, { document: doc, innerWidth: 1440, innerHeight: 860, requestAnimationFrame: (f: () => void) => frames.push(f) });
const gone = (e: object): void => { const n = (e as { n: Node }).n; n.on = false; if (doc.activeElement === e) doc.activeElement = body; }, frame = (): void => { for (const f of frames.splice(0)) f(); };

registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { newGame } = await import('../src/game/newgame.ts');
const { tick } = await import('../src/game/tick.ts');
const { homeSealed, sealedVote, townsSealed, usSealed, voteAt } = await import('../src/ui/sealed.ts');
const { legend } = await import('../src/ui/globeview.ts');
const { localPaint } = await import('../src/ui/s-local.ts');
const { alertBox } = await import('../src/ui/shell.ts');
const { tv } = await import('../src/ui/s-media.ts');
const { markOpened, strip, stripOn } = await import('../src/ui/breaking.ts');
const { closeAir, setTheatre, tvHud } = await import('../src/ui/tv-hud.ts');
const { setLang } = await import('../src/i18n/ui.ts');

const flat = (c: Child): (V | string)[] => (c === null || c === undefined || c === false ? [] : Array.isArray(c) ? c.flatMap(flat) : typeof c === 'object' ? [c] : [String(c)]);
const text = (c: Child): string => flat(c).map((x) => (typeof x === 'string' ? x : text(x.c))).join(' ').replace(/\s+/g, ' ');
const buttons = (c: Child): V[] => flat(c).flatMap((x) => (typeof x === 'string' ? [] : [...(x.t === 'button' ? [x] : []), ...buttons(x.c)])), names = (c: Child): string[] => buttons(c).map((b) => (text(b.c).trim() || String(b.p['aria-label'])));
const press = (c: Child, n: string): void => { const b = buttons(c).find((x) => text(x.c).trim() === n || x.p['aria-label'] === n); assert.ok(b, `nincs ilyen gomb: ${n}`); (b.p.onclick as () => void)(); };
function app(w: World, ui: Record<string, unknown> = {}, o: Record<string, unknown> = {}): AppT { const a = { w, ui, panel: 'open', screen: 'country', theme: 'dark', speed: 0, lastSpeed: 2, paused: null, settings: { strip: true }, meta: { shows: [] }, went: '', v: (k: string, d: unknown) => ui[k] ?? d, set: (k: string, v: unknown) => { ui[k] = v; }, redraw: () => {}, onScreen: () => {}, setSpeed: () => {}, air: async () => {}, shrink: () => {}, endAir: () => {}, go: (s: string, sub?: object) => { a.went = s; Object.assign(ui, sub ?? {}); }, stage: { failed: '', quality: 'high', place: 'globe', tv: null }, ...o }; return a as unknown as AppT; }

/** a játék addig fut, amíg az adott választásnál meg nem áll */
function runTo(w: World, kind: string): { why: string; day: number } { for (let i = 0; i < 2200; i++) { const p = tick(w); if (p === 'election' && w.nation.elections.at(-1)?.kind === kind) return { why: p, day: w.day }; } throw new Error(`nem volt választás: ${kind}`); }
const L = newGame({ seed: 'lezart-1', mode: 'observer', country: 'HUN' }), PL = runTo(L, 'local'), G = structuredClone(L), PG = runTo(G, 'parliament');

test('a megállás napján a választás azonosítható; más megálláskor és más napon nincs lezárt eredmény', () => {
  assert.deepEqual(voteAt(G, PG), { id: G.nation.elections.at(-1)!.id, kind: 'parliament' }); assert.equal(voteAt(L, PL)?.kind, 'local'); assert.equal(voteAt(G, null), null); assert.equal(voteAt(G, { why: 'government', day: PG.day }), null); assert.equal(voteAt(G, { why: 'election', day: PG.day - 1 }), null);
  const e = G.nation.elections, w = { ...G, nation: { ...G.nation, elections: [...e.slice(0, -1), { ...e.at(-1)!, kind: 'ep' as const }] } } as World; assert.equal(voteAt(w, PG), null, 'az EP-választásnak nincs bemutatója');
});
test('a hazai térkép és a jelmagyarázata csak addig semleges, amíg a doboz nyitva van, és az eredményt nem nyitották meg', () => {
  const ui: Record<string, unknown> = { mapHome: true }, a = app(G, ui, { paused: PG }); assert.ok(homeSealed(a)); assert.match(text(legend(a)), /^Az eredmény a megnyitás után látható$/); assert.match(text(legend(a, true)), /\d/, 'a panel jelmagyarázata a valódi adat marad');
  ui.homeTheme = 'party'; assert.ok(homeSealed(a), 'a párt támogatottsága is a friss eredményből készül'); ui.homeTheme = 'unemp'; assert.ok(!homeSealed(a)); assert.doesNotMatch(text(legend(a)), /megnyitás után/); ui.homeTheme = 'winner'; ui.mapHome = false; assert.ok(!homeSealed(a)); ui.mapHome = true;
  a.paused = null; assert.ok(!homeSealed(a), 'a doboz bezárása feloldja'); assert.match(text(legend(a)), /\d/); a.paused = PG as AppT['paused']; assert.ok(homeSealed(a));
  ui.elId = G.nation.elections.at(-1)!.id; assert.ok(!homeSealed(a), 'a választási központban megnyitva'); delete ui.elId; assert.ok(!homeSealed(a), 'egyszer megnyitva nyitva marad');
  const b = app(structuredClone(G), { mapHome: true }, { paused: PG }); assert.ok(homeSealed(b)); (b.stage as unknown as Record<string, unknown>).tv = { prog: { election: G.nation.elections.at(-1)!.id } }; assert.ok(!homeSealed(b), 'a választás éjszakája feloldja');
});
test('3D nélkül a világ síktérképének jelmagyarázata nem a hazai térképé, akkor sem, ha a hazai térkép volt beállítva', () => {
  const ui: Record<string, unknown> = { mapHome: true }, a = app(G, ui, { paused: PG, stage: { failed: '', quality: 'off', place: 'globe', tv: null } }); assert.equal(legend(a, false, true), null, 'az országhatárokhoz nem tartozik jelmagyarázat'); ui.theme = 'growth'; const t = text(legend(a, false, true)); assert.match(t, /−6%.*\+6%/); assert.doesNotMatch(t, /megnyitás után/);
  a.paused = null; delete ui.theme; assert.equal(legend(a, false, true), null, 'a doboz nélkül sem a hazai mandátumok állnak ott'); assert.match(text(legend(a)), /\d/, 'a földgömbön a hazai jelmagyarázat marad');
});
test('önkormányzati választásnál a településtérkép semleges, a doboz bezárása után színes', () => {
  const a = app(L, {}, { paused: PL, screen: 'local' }); assert.ok(townsSealed(a)); assert.ok(!homeSealed(app(L, { mapHome: true }, { paused: PL }))); const p = localPaint(a); assert.equal(new Set(p.colors).size, 1); assert.equal(p.note, 'Az eredmény a megnyitás után látható'); assert.equal(p.cat, undefined);
  a.ui['loc.theme'] = 'pop'; assert.ok(new Set(localPaint(a).colors).size > 3, 'a népesség nem eredmény'); delete a.ui['loc.theme']; a.paused = null; assert.ok(new Set(localPaint(a).colors).size > 2);
});
test('amerikai térkép: csak az aznapi eredményből készülő mutatók zárulnak, a választott évtől függően', () => {
  const us = (k: string, y: number): AppT => app({ focus: 'USA', day: 100, us: { el: { hist: [{ y, k, d: 100 }] } }, nation: { elections: [], news: [] } } as unknown as World, {}, { paused: { why: 'election', day: 100 } });
  const a = us('pres', 2028); assert.deepEqual(sealedVote(a), { id: 'us2028', kind: 'us', year: 2028, pres: true }); for (const m of ['winner', 'swing']) for (const lv of ['st', 'cty']) assert.ok(usSealed(a, lv, m), `${lv} ${m}`); assert.ok(usSealed(a, 'st', 'pres', 2028)); assert.ok(!usSealed(a, 'st', 'pres', 2024), 'a dokumentált 2024-es eredmény látható marad');
  for (const m of ['sheriff', 'da', 'board', 'ex']) assert.ok(usSealed(a, 'cty', m), m); for (const m of ['lean', 'pop', 'gov', 'sen', 'next']) assert.ok(!usSealed(a, 'st', m), m); assert.ok(!usSealed(a, 'cd', 'winner'), 'a körzeteknél a hivatalban lévő képviselő látszik'); assert.ok(usSealed(a, 'sl', 'winner'));
  const m = us('mid', 2030); assert.ok(!usSealed(m, 'st', 'winner'), 'félidős évben a 2028-as elnökválasztás győztese áll ott'); assert.ok(!usSealed(m, 'st', 'pres', 2028)); assert.ok(usSealed(m, 'cty', 'board')); markOpened(m, 'us2030'); assert.ok(!usSealed(m, 'cty', 'board'), 'az összefoglaló elolvasása is megnyitás');
});

test('a megállás doboza: bekapcsolt 3D-nézettel tévéműsort kínál, anélkül a helyén megmondja, miért nincs', () => {
  const box = (w: World, p: object, st: object): V => alertBox(app(w, {}, { paused: p, stage: { failed: '', quality: 'high', place: 'globe', tv: null, ...st } }))!;
  const on = box(G, PG, {}); assert.ok(names(on).some((x) => /éjszakája a tévében/.test(x))); assert.doesNotMatch(text(on), /3D-nézet/);
  const off = box(G, PG, { quality: 'off' }); assert.ok(!names(off).some((x) => /tévé/i.test(x))); assert.match(text(off), /A tévéműsorhoz a 3D-nézet kell; a Beállításokban kapcsolható be\./); assert.match(String(buttons(off).find((b) => text(b.c).trim() === 'Választási központ')!.p.class), /pri/); assert.ok(names(off).includes('Tovább'));
  const bad = box(L, PL, { failed: 'nincs WebGL' }); assert.ok(!names(bad).some((x) => /tévé/i.test(x))); assert.match(text(bad), /amely most nem működik/); assert.match(String(buttons(bad).find((b) => text(b.c).trim() === 'Települések és vármegyék')!.p.class), /pri/);
  assert.deepEqual(names(box(G, { why: 'debate', day: PG.day }, { quality: 'off' })), ['Tovább']); setLang('en'); try { assert.doesNotMatch(names(box(G, PG, {})).join(), /[áéíóöőúüű]/); } finally { setLang('hu'); }
});

test('a rendkívüli sáv bezárása után a fókusz a helyére lépő hírcsíkra, annak híján a panelre kerül', () => {
  const w = structuredClone(G), pb = put('#panel .pb'); w.nation.news = []; const a = app(w); assert.ok(!stripOn(a)); w.day++; w.nation.news.push({ id: 'proba', day: w.day, topic: 'world', title: 'Próbahír', body: '', w: 0.9, tone: 0, tags: [] } as unknown as World['nation']['news'][0]); assert.ok(stripOn(a));
  for (const tick of [put('#hud .tick'), null]) { const bar = put('.brk .ib'); (bar as { focus(): void }).focus(); press(strip(a), 'Hírsáv bezárása'); gone(bar); frame(); assert.equal(doc.activeElement, tick ?? pb); if (tick) { gone(tick); w.nation.news.push({ ...w.nation.news[0], id: 'proba2', w: 0.95 }); assert.ok(stripOn(a)); } }
  gone(pb);
});
test('mozi nézet: a kapcsoló mindkét irányban megtartja a fókuszt, pedig a panel és a kép vezérlői is újraépülnek', () => {
  const a = app(G), t = put('#panel .ph .btn'), big = put('.tvc [aria-label="Panel vissza"]'), back = put('.tvc [aria-label="Mozi nézet: panel nélkül"]');
  (t as { focus(): void }).focus(); setTheatre(a, true); assert.equal(a.panel, 'closed'); gone(t); frame(); assert.equal(doc.activeElement, big); setTheatre(a, false); assert.equal(a.panel, 'open'); gone(big); frame(); assert.equal(doc.activeElement, back);
});
test('az adás bezárása után a fókusz a panel tartalmára kerül: a képről, a mozi nézetből és a panel saját gombjaival is', () => {
  const B = { ready: true, prog: { title: 'Próba', day: G.day, cast: [], lines: [], ticker: [], id: 'p' }, idx: 0, log: [], hud: {}, paused: false, done: true };
  const play = (theatre: boolean): { a: AppT; ended: () => number } => { let n = 0; const a = app(G, {}, { screen: 'tv', settings: { subs: false }, snd: { mode: 'off' }, stage: { failed: '', quality: 'high', place: 'tv', tv: B, poke: () => {} }, endAir: () => { n++; (a.stage as unknown as { tv: unknown }).tv = null; } }); if (theatre) setTheatre(a, true); frame(); return { a, ended: () => n }; };
  for (const [theatre, name, at] of [[false, 'Adás bezárása', 'hud'], [true, 'Adás bezárása', 'hud'], [false, 'Vége', 'right'], [false, 'Adás vége, vissza', 'body']] as const) {
    const { a, ended } = play(theatre); assert.equal(a.panel, theatre ? 'closed' : 'open'); const btn = put('.x'), pb = theatre ? null : put('#panel .pb'); (btn as { focus(): void }).focus(); press(at === 'hud' ? tvHud(a) : at === 'right' ? (tv(a).right as Child) : tv(a).body, name); assert.equal(ended(), 1); assert.equal(a.panel, 'open', 'a mozi nézet panelje azonnal visszajön');
    frame(); assert.equal(doc.activeElement, btn, 'amíg a gomb megvan, a fókusz nem mozdul'); const q = pb ?? put('#panel .pb'); gone(btn); frame(); assert.equal(doc.activeElement, q, `${name}${theatre ? ', mozi nézet' : ''}`); gone(q);
  }
  /* a panelt a játékos maga csukta be: csukva marad, a fókusz a térkép vezérlőjére kerül */ const { a } = play(false); a.panel = 'closed'; const btn = put('.x'), map = put('#hud .hl button'); (btn as { focus(): void }).focus(); closeAir(a); gone(btn); frame(); assert.equal(a.panel, 'closed'); assert.equal(doc.activeElement, map); gone(map);
});
