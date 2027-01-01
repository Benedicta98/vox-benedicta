/**
 * Az amerikai képernyő (szövetségi, választási, párt- és személylapok), a füljegyzék és a fejlesztői kapocs. A képernyőfüggvények tiszták: rögzített világokon Node-ban futnak, a kimenetük a vdom fája.
 * Ellenőrzött szabályok: a képernyő csak a részletes modellel érhető el; minden lap jelölést visel; valós személyhez nem kerül szimulált tulajdonság; pártonkívüli versenyben nincs párt; a lap nem ír a világba.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { App } from '../src/app/app.ts';
import type { World } from '../src/world/types.ts';
import type { Child, V } from '../src/ui/vdom.ts';
import { newGame } from '../src/game/newgame.ts';
import { initUs, usExec } from '../src/usa/index.ts';
import { labRun } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import * as US from '../src/usa/view.ts';
// a böngészős csomagoló képként és betűként kezelt fájljai itt üres modulok
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { usa, usTab } = await import('../src/ui/s-usa.ts');
const { registerUsTab, usTabs, hemi } = await import('../src/ui/s-usa-kit.ts');
const { currentFill } = await import('../src/ui/usmap-core.ts');
const { keep } = await import('../src/ui/usmap-hud.ts');
const { usScreen } = await import('../src/ui/s-usa-nav.ts');
const { navGroups } = await import('../src/ui/shell.ts');
setStrict(true);

const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const W = ((): Record<string, World> => { const w = newGame({ seed: 'usa-ui', mode: 'observer', country: 'HUN' }), plain = copy(w); initUs(w); const y0 = copy(w); labRun(w, 1.8); const y2 = copy(w); labRun(w, 2.2); const y4 = copy(w); return { plain, y0, y2, y4 }; })();
type Fake = App & { ui: Record<string, unknown> };
const app = (w: World, ui: Record<string, unknown> = {}, theme = 'dark'): Fake => ({ w, ui, theme, settings: {}, screen: 'usa', panel: 'open', stage: {}, v: (k: string, d: unknown) => ui[k] ?? d, set: (k: string, v: unknown) => { ui[k] = v; }, go: (_s: string, sub?: Record<string, unknown>) => { Object.assign(ui, sub ?? {}); }, redraw: () => {} }) as unknown as Fake;
const flat = (c: Child, out: (V | string)[] = []): (V | string)[] => { if (Array.isArray(c)) for (const x of c) flat(x, out); else if (c !== null && c !== undefined && c !== false) out.push(typeof c === 'object' ? c : String(c)); return out; };
const text = (c: Child): string => flat(c).map((x) => (typeof x === 'string' ? x : text(x.c))).join(' ').replace(/\s+/g, ' ');
const all = (c: Child, f: (v: V) => boolean, out: V[] = []): V[] => { for (const x of flat(c)) if (typeof x !== 'string') { if (f(x)) out.push(x); all(x.c, f, out); } return out; };
const show = (w: World, tab: string, ui: Record<string, unknown> = {}, theme = 'dark'): Child => { const p = usa(app(w, { 'tab.usa': tab, ...ui }, theme)); return [p.title, p.sub, p.body]; };
const FED = ['main', 'pres', 'cong', 'msr', 'bud', 'pol', 'court', 'rel'], EL = ['cal', 'race', 'nom', 'ec', 'res', 'doc', 'bal'];
/** Minden saját lap minden alfüle, a táblázatos nézetekkel együtt. */
const views = (w: World): [string, Record<string, unknown>][] => [...FED.map((x): [string, Record<string, unknown>] => ['fed', { 'usa.fed': x }]), ['fed', { 'usa.fed': 'cong', 'usa.hm': 'c', 'usa.ch': 'S' }], ['fed', { 'usa.fed': 'cong', 'usa.hm': 'c', 'usa.t.hemi': true }], ['fed', { 'usa.fed': 'msr', 'usa.m.done': true }], ['fed', { 'usa.fed': 'pol', 'usa.t.pol': true }], ['fed', { 'usa.fed': 'bud', 'usa.t.shut': true }],
  ...EL.map((x): [string, Record<string, unknown>] => ['elect', { 'usa.el': x }]), ['elect', { 'usa.el': 'ec', 'usa.ec': 'doc' }], ['elect', { 'usa.el': 'ec', 'usa.ec': 'doc', 'usa.ec.y': 1824 }], ['elect', { 'usa.el': 'ec', 'usa.ec': 'exp', 'o.ec-exp': true }], ...['26', 'race', 'mid'].map((x): [string, Record<string, unknown>] => ['elect', { 'usa.el': 'doc', 'usa.d': x }]), ...w.us!.el.hist.map((c): [string, Record<string, unknown>] => ['elect', { 'usa.el': 'res', 'usa.cy': c.y }]),
  ['party', {}], ['party', { 'usa.pt': 'sys' }], ...w.us!.par.slice(0, 3).map((p): [string, Record<string, unknown>] => ['party', { 'usa.party': p.id }]), ['ppl', {}], ['ppl', { 'usa.pp': 'gen' }], ['ppl', { 'usa.p.q': 'smith' }], ['ppl', { 'usa.p.k': 'SH' }], ['ppl', { 'usa.p.k': 'SL', 'usa.p.st': '43' }]];

test('füljegyzék: a tíz beépített fül sorrendje, új fül felvétele és láthatósága', () => {
  assert.deepEqual(usTabs(W.y0).map((t) => t.id), ['map', 'fed', 'states', 'local', 'elect', 'party', 'ppl', 'inst', 'log', 'data']);
  registerUsTab({ id: 'proba', label: 'Próba', render: () => 'próbafül', visible: (w) => w.day > W.y0.day, order: 15 });
  assert.ok(!usTabs(W.y0).some((t) => t.id === 'proba')); assert.equal(usTabs(W.y4)[1].id, 'proba'); assert.equal(usTab(app(W.y0, { 'tab.usa': 'proba' }), W.y0).id, 'map'); assert.match(text(show(W.y4, 'proba')), /próbafül/);
  registerUsTab({ id: 'proba', label: 'Próba', render: () => '', visible: () => false, order: 15 });
});
test('a képernyő csak a részletes modellel látszik; amerikai játékban az a kezdőlap, és a nemzeti motor képernyői eltűnnek', () => {
  const ids = (w: World): string[] => navGroups(app(w)).flatMap((g) => g.items.map((x) => x[0]));
  assert.ok(!ids(W.plain).includes('usa')); assert.ok(ids(W.y0).includes('usa')); assert.deepEqual(ids(W.y0).filter((x) => x !== 'usa'), ids(W.plain)); assert.match(text(show(W.plain, 'fed')), /nem fut/);
  const us = copy(W.y0); us.focus = 'USA'; const l = ids(us); assert.equal(l[0], 'usa'); for (const x of ['country', 'office', 'house', 'gov', 'local', 'elections', 'eco', 'society', 'people', 'tv', 'archive', 'sandbox']) assert.ok(!l.includes(x), x); for (const x of ['world', 'dipl', 'net', 'ideo', 'settings']) assert.ok(l.includes(x), x); assert.equal(usScreen(us, 'gov'), 'usa'); assert.equal(usScreen(W.y0, 'gov'), 'gov'); assert.equal(usScreen(W.plain, 'archive'), 'archive');
});
test('minden lap minden világban és mindkét megjelenésben kirajzolódik, hiba és hibás érték nélkül, és nem ír a világba', () => {
  for (const [y, w] of Object.entries(W)) { if (y === 'plain') continue; const before = JSON.stringify(w); for (const [tab, ui] of views(w)) for (const th of ['dark', 'light']) { const c = show(w, tab, { ...ui }, th), t = text(c), at = `${y} ${tab} ${JSON.stringify(ui)}`; assert.ok(t.length > 60, at); assert.ok(!/undefined|NaN|\[object|Infinity/.test(t), at + ': ' + t.match(/.{40}(undefined|NaN|\[object|Infinity).{20}/)?.[0]);
    for (const v of all(c, (x) => typeof x.p.style === 'string')) assert.ok(!/undefined|NaN/.test(v.p.style as string), at + ' ' + String(v.p.style)); } assert.equal(JSON.stringify(w), before, y); }
});
test('minden lapon áll eredetjelölés, és a jelölés a megjelenítő réteg jelölése', () => {
  const mark = /dokumentált|modellbecslés|modellfeltevés|szimuláció|nincs dokumentált adat/; for (const y of ['y0', 'y4']) for (const [tab, ui] of views(W[y])) if (!(tab === 'ppl' && ui['usa.p.k'] === 'SH')) assert.match(text(all(show(W[y], tab, ui), (v) => v.p.class === 'usa')), mark, `${y} ${tab} ${JSON.stringify(ui)}`);
  assert.match(text(show(W.y0, 'fed', { 'usa.fed': 'main' })), /Képviselőház dokumentált/); assert.match(text(show(W.y4, 'fed', { 'usa.fed': 'main' })), /Képviselőház szimuláció/);
  assert.match(text(show(W.y4, 'fed', { 'usa.fed': 'msr', 'usa.m.done': true })), /Egyes tagok szavazata nincs tárolva/); assert.match(text(show(W.y0, 'fed', { 'usa.fed': 'pres' })), /nem a betöltő személyé/); assert.match(text(show(W.y0, 'fed', { 'usa.fed': 'court' })), /nem az egyes bírák álláspontja/);
});
test('valós személy kártyáján nincs szimulált tulajdonság; a kitaláltén igen', () => {
  const bad = /Ismertség|Megítélés|Jelölti erő|Kampánykassza|Tulajdonságok|Saját irány|Politikai stílus|Áramlat|éves\b|botrány/; let real = 0, fict = 0;
  for (const y of ['y0', 'y2', 'y4']) { const w = W[y], F = w.us!.fed, L = [F.pres.h, F.vp.h, ...F.cab.slice(0, 5).map((c) => c.h), ...F.sc.j.map((j) => j.h), ...F.sen.slice(0, 40).map((s) => s.h), ...F.hou.slice(0, 60).map((s) => s.h)].filter((x) => x);
    for (const id of L) { const c = US.personCard(w, id)!, t = text(show(w, 'ppl', { 'usa.person': id })); if (c.tag === 'valós') { real++; assert.ok(!bad.test(t), `${y} ${c.n}: ${t.match(bad)?.[0]}`); assert.match(t, /valós személy: csak dokumentált adatok/); if (c.voteview) assert.ok(t.includes(US.voteviewCitation())); } else { fict++; assert.match(t, /kitalált személy/); assert.match(t, /Ismertség/); } } }
  assert.ok(real > 150 && fict > 5, `${real} valós, ${fict} kitalált`);
});
test('az ülésrend: valós tag gyűrűvel, áramlat nélkül; a helyek száma és a pártszínek a kamaráéi', () => {
  for (const y of ['y0', 'y4']) for (const ch of ['H', 'S'] as const) { const w = W[y], B = US.chamberBody(w, ch), svg = all(show(w, 'fed', { 'usa.fed': 'cong', 'usa.ch': ch, 'usa.hm': 'c' }), (v) => v.t === 'g' && typeof v.p.html === 'string')[0].p.html as string; assert.equal(svg.match(/<circle/g)!.length, B.n); assert.equal(svg.match(/class="rg"/g)?.length ?? 0, B.real); assert.equal(svg.match(/class="vc"/g)?.length ?? 0, B.vac); }
  const m = [{ col: '#2f6fbf', tip: 'a' }]; assert.equal((all(hemi(m, '1', '', ''), (v) => v.t === 'g')[0].p.html), (all(hemi(m, '1', '', ''), (v) => v.t === 'g')[0].p.html), 'az SVG szövege a jelek tömbjéhez kötve egyszer készül el');
});
test('versenylap: valós személyt tartalmazó mezőnynél nincs állás, erő, kassza; pártonkívüli versenyben nincs párt', () => {
  let real = 0, np = 0, fict = 0; for (const y of ['y0', 'y2', 'y4']) for (const r of US.races(W[y])) { const t = text(show(W[y], 'elect', { 'usa.el': 'race', 'usa.race': r.id })), cand = t.slice(t.indexOf('Jelöltek'), t.indexOf('Szabályok')); if (r.nameless) { real++; assert.ok(!/jelölti erő \S*\d|kassza \(|állás \S*\d/.test(cand), r.title); assert.match(cand, /valós személy is van/); } else fict++; if (!r.rules.partisan) { np++; for (const c of r.c) if (c.p.id && c.p.id !== '~') assert.ok(!cand.includes(c.p.n), `${r.title}: ${c.p.n}`); assert.match(t, /jogilag pártonkívüli/); } }
  assert.ok(real > 20 && np > 5 && fict > 5, `${real}, ${np}, ${fict}`);
});
test('Elektori Kollégium: az 51 egység egy-egy csempe, a dokumentált és a szimulált nézet elválik', () => {
  const g = (c: Child): number => all(c, (v) => v.t === 'svg' && v.p.class === 'ute').reduce((s, v) => s + all(v.c, (x) => x.t === 'rect').length, 0);
  assert.equal(g(show(W.y0, 'elect', { 'usa.el': 'ec' })), 51); const last = show(W.y4, 'elect', { 'usa.el': 'ec' }); assert.equal(g(last), 51); assert.match(text(last), /2028\. évi elnökválasztás szimuláció/); const doc = show(W.y4, 'elect', { 'usa.el': 'ec', 'usa.ec': 'doc', 'usa.ec.y': 2024 }); assert.equal(g(doc), 51); assert.match(text(doc), /2024\. évi elnökválasztás dokumentált/); assert.ok(!text(all(doc, (v) => v.p.class === 'docb')).includes('szimuláció'));
  assert.match(text(show(W.y0, 'elect', { 'usa.el': 'res' })), /még nem volt választás/); assert.ok(!/szimuláció(?! )/.test(text(all(show(W.y4, 'elect', { 'usa.el': 'doc', 'usa.d': '26' }), (v) => v.t === 'table'))));
});
test('a pályaív szakaszai: hivatalba lépés és távozás jelölve, a jelöltség és a vereség nem számít tisztségnek', () => {
  let n = 0; for (const y of ['y0', 'y4']) for (const s of [...W[y].us!.fed.sen, ...W[y].us!.fed.hou]) if (s.h) for (const x of US.careerPath(W[y], s.h)) { if (x.b === 'doc') assert.equal(x.ev, 'in'); if (/^(jelölt lett|alulmaradt)/.test(x.t)) { assert.equal(x.ev, undefined, x.t); n++; } if (/^(megválasztották|újraválasztották|kinevezték)/.test(x.t)) assert.equal(x.ev, 'in', x.t); if (/^(megbízatása lejárt|távozott)/.test(x.t)) assert.equal(x.ev, 'out', x.t); } assert.ok(n > 0);
});
test('parancs után a frissített megjelenítő réteg a homokozó jelölését mutatja', () => {
  const w = copy(W.y0); assert.ok(!text(show(w, 'fed')).includes('Homokozóban')); assert.equal(usExec(w, { c: 'sb-env', party: w.us!.env.top[0], shift: 0.2 }), null); US.refresh(w); assert.match(text(show(w, 'fed')), /Homokozóban módosított világ/);
});
test('gyors újrarajzolás: meleg gyorsítótárral egy lap mediánban legfeljebb 12 ms', () => {
  const w = W.y4, slow: string[] = []; for (const [tab, ui] of views(w)) { show(w, tab, ui); const t = Array.from({ length: 7 }, () => { const t0 = performance.now(); show(w, tab, ui); return performance.now() - t0; }).sort((a, b) => a - b)[3]; if (t > 12) slow.push(`${tab} ${JSON.stringify(ui)}: ${t.toFixed(1)} ms`); } assert.deepEqual(slow, []);
});
test('a fejlesztői kapocs csak a --usdev kapcsolóval készült oldalban van benne; a kiadási oldal a méretkorlát alatt marad', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'usa-ui-')), tool = fileURLToPath(new URL('../tools/build.mjs', import.meta.url)), make = (f: string, ...o: string[]): string => { const p = path.join(dir, f); execFileSync(process.execPath, [tool, '--out', p, ...o], { stdio: 'pipe' }); return readFileSync(p, 'utf8'); };
  try { const prod = make('index.html'), dev = make('dev.html', '--dev', '--usdev'); assert.ok(!/__usDev|__USDEV__|installUsDev/.test(prod)); assert.ok(dev.includes('__usDev')); assert.ok(Buffer.byteLength(prod) <= 16777216); assert.ok(prod.includes('usa.ec.st')); } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- az 5a. hullám bírálatának javításai
test('minden alfül, lista és adatlap a lap tetején nyílik: a gyökérelem kulcsa a nyitott lappal változik', () => {
  const key = (tab: string, ui: Record<string, unknown>): string => { const root = flat(all(show(W.y4, tab, ui), (v) => v.p.class === 'usa')[0].c)[0] as V; assert.equal(typeof root.p.ref, 'function', `${tab} ${JSON.stringify(ui)}`); const e = { dataset: {} as Record<string, string>, closest: () => null }; (globalThis as Record<string, unknown>).requestAnimationFrame ??= () => 0; (root.p.ref as (e: unknown) => void)(e); return e.dataset.k; };
  const pid = W.y4.us!.fed.pres.h; for (const [tab, a, b] of [['fed', {}, { 'usa.fed': 'pres' }], ['elect', {}, { 'usa.el': 'ec' }], ['party', {}, { 'usa.party': 'USA-0' }], ['ppl', {}, { 'usa.person': pid }], ['states', {}, { 'usa.st': 43 }]] as [string, Record<string, unknown>, Record<string, unknown>][]) assert.notEqual(key(tab, a), key(tab, b), tab);
});
test('a kisebb pártok jele a sávokban és a jelmagyarázatban csíkozott, a két nagy párté teli; egy áramlat színe az ülésrendben a térképé', () => {
  const marks = all(show(W.y0, 'fed', { 'usa.fed': 'main' }), (v) => v.t === 'span' && v.p.title !== undefined && /^(Új Progresszív|Demokrata|Republikánus)/.test(String(v.p.title))); let n = 0, m = 0; for (const s of marks) for (const i of all(s.c, (v) => v.t === 'i')) { const big = !/^Új/.test(String(s.p.title)); if (big) m++; else n++; assert.equal(/repeating-linear-gradient/.test(String(i.p.style)), !big, String(s.p.title)); } assert.ok(n > 0 && m > 5);
  for (const th of ['dark', 'light'] as const) { const svg = all(show(W.y4, 'fed', { 'usa.fed': 'cong', 'usa.hm': 'c' }, th), (v) => v.t === 'g' && typeof v.p.html === 'string')[0].p.html as string, us = W.y4.us!; for (const c of US.chamberBody(W.y4, 'H').cur) { const id = US.partySheet(W.y4, c.p.id)!.currents.find((x) => x.n === c.cu)!.id, f = currentFill(c.p.col, th, US.currentIndex(us, c.p.id, id)); assert.ok(svg.includes(f.c), `${c.cu} ${f.c}`); } }
});
test('a dokumentált képviselőházi ábra időtengelyén választási évek állnak', () => {
  const svg = all(show(W.y0, 'elect', { 'usa.el': 'doc' }), (v) => v.t === 'svg' && v.p.class === 'chart')[0], Y = all(svg.c, (v) => v.t === 'text').map((v) => text(v.c).trim()).filter((s) => /^\d{4}$/.test(s)).map(Number); assert.equal(Y[0], 1976); assert.equal(Y[Y.length - 1], 2026); assert.ok(Y.length >= 4 && Y.every((y) => y % 2 === 0), Y.join());
});
test('változatlan színezésnél a régi tömb marad, ezért a vászon nem rajzol újra', () => {
  const a = [{ c: '#111111', pat: 'flat' as const }, { c: '#222222', pat: 'dots' as const }], b = a.map((x) => ({ ...x })); assert.equal(keep(a, b), a); b[1].pat = 'dots'; b[0].c = '#333333'; assert.equal(keep(a, b), b); assert.equal(keep(null, b), b); assert.equal(keep(a, null), null);
});
test('félidős mérleg, kamarai vezetők és hiányzó párt felirata', () => {
  assert.ok(!text(show(W.y4, 'elect', { 'usa.el': 'res' })).includes('vesztesége')); const t = text(show(W.y0, 'states', { 'usa.st': 43, 'usa.st.sec': 'leg' })); assert.match(t, /a kamara vezetői nincs dokumentált adat/);
  const r = US.officials(W.y0, { k: 'TR', n: 200 }).rows.find((x) => x.p.id === '?' && x.h.id); if (r) assert.match(text(show(W.y0, 'states', { 'usa.st': r.st })), /párt: nincs dokumentált adat/);
});
