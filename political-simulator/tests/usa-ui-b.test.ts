/**
 * Az amerikai képernyő Térkép, Tagállamok, Helyi, Intézmények, Napló és Adatok füle: a fülek tiszta függvények, ezért böngésző nélkül, a virtuális DOM fáján ellenőrizhetők.
 * Minden fül és adatlap elkészül a kezdőnapon, négy és tizenkét év után; az értékek eredete ki van írva; valós személy mellett nem áll szimulált jellemző; a pártszín csak adatjel;
 * a listák ablakozottak; a rajzolás nem írja a világot, és ismételve olcsó.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
import { newGame } from '../src/game/newgame.ts';
import { initUs } from '../src/usa/index.ts';
import { labRun } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import type { World } from '../src/world/types.ts';
import type { App } from '../src/app/app.ts';
import type { Child, V } from '../src/ui/vdom.ts';
import * as US from '../src/usa/view.ts';
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { tabMap } = await import('../src/ui/s-usa-map.ts'), { tabStates } = await import('../src/ui/s-usa-states.ts'), { tabLocal } = await import('../src/ui/s-usa-local.ts'), { tabInst } = await import('../src/ui/s-usa-inst.ts'), { tabLog } = await import('../src/ui/s-usa-log.ts'), { tabData } = await import('../src/ui/s-usa-data.ts'), bits = await import('../src/ui/s-usa-bits.ts');
setStrict(true);

const worlds = ((): { y: number; w: World }[] => { const w = newGame({ seed: 'felület-b', mode: 'observer', country: 'HUN' }); initUs(w); const o = [{ y: 0, w: structuredClone(w) }]; labRun(w, 4); o.push({ y: 4, w: structuredClone(w) }); labRun(w, 8); o.push({ y: 12, w }); return o; })();
const app = (w: World, ui: Record<string, unknown> = {}, theme = 'dark'): App => { const a = { w, ui, theme, screen: 'usa', panel: 'open', settings: {}, stage: {}, v: (k: string, d: unknown) => ui[k] ?? d, set: (k: string, v: unknown) => { ui[k] = v; }, go: (s: string, u: object) => { a.screen = s; Object.assign(ui, u); }, redraw: () => {} }; return a as unknown as App; };
const walk = (c: Child, f: (v: V) => void): void => { if (Array.isArray(c)) for (const x of c) walk(x, f); else if (c && typeof c === 'object') { f(c); walk(c.c, f); } };
const text = (c: Child): string => (c === null || c === undefined || c === false ? '' : Array.isArray(c) ? c.map(text).join('') : typeof c === 'object' ? text(c.c) + ' ' : String(c));
const find = (c: Child, p: (v: V) => boolean): V[] => { const o: V[] = []; walk(c, (v) => { if (p(v)) o.push(v); }); return o; };
const has = (v: V, cls: string): boolean => String(v.p.class ?? '').split(' ').includes(cls);
const click = (c: Child, label: string): void => { const b = find(c, (v) => v.t === 'button' && text(v).trim().startsWith(label))[0]; assert.ok(b, 'nincs ilyen gomb: ' + label); (b.p.onclick as (e: unknown) => void)({ stopPropagation() {} }); };

/** Minden összecsukható rész nyitva: a felületi tár az `usa.o.` kulcsokra igent mond. */
const openAll = (a: App): App => { const v = a.v.bind(a); (a as { v: unknown }).v = (k: string, d: unknown) => (k.startsWith('usa.o.') ? true : v(k, d)); return a; };
const sel = (st: number, lv: string, key: string): Record<string, unknown> => ({ 'us.map': { path: ['us', 'st:' + st], lv, nat: 'st', sel: key, metric: 'lean', party: '', year: 0, dom: 0 } });
const PAGES: [string, (a: App) => V, Record<string, unknown>][] = [
  ['térkép: ország', tabMap, {}], ['térkép: tagállam', tabMap, sel(43, 'cty', 'st:43')], ['térkép: megye', tabMap, sel(4, 'cty', 'cty:205')], ['térkép: kongresszusi körzet', tabMap, sel(43, 'cd', 'cd:TX-7')], ['térkép: felsőházi körzet', tabMap, sel(35, 'su', 'su:OH-3')], ['térkép: alsóházi körzet', tabMap, sel(29, 'sl', 'sl:NH-390')], ['térkép: település', tabMap, sel(43, 'pl', 'pl:3')], ['térkép: terület', tabMap, sel(54, 'cty', 'st:54')],
  ['tagállamok', tabStates, {}], ...[43, 4, 26, 8, 51, 54].flatMap((st) => ['over', 'leg', 'rule', 'pol', 'party', 'soc'].map((s): [string, (a: App) => V, Record<string, unknown>] => [`tagállam ${st} ${s}`, tabStates, { 'usa.st': st, 'usa.st.sec': s }])),
  ['helyi: városok', tabLocal, {}], ['helyi: megyék', tabLocal, { 'usa.loc.lv': 'cty', 'usa.loc.st': '43' }], ['helyi: iskolakörzetek', tabLocal, { 'usa.loc.lv': 'sd', 'usa.loc.st': '43' }], ['helyi: keresés', tabLocal, { 'usa.loc.q': 'springfield' }], ...['cty:205', 'cty:1000', 'cty:3170', 'pl:0', 'pl:3', 'pl:900', 'pl:3900', 'sd:3'].map((k): [string, (a: App) => V, Record<string, unknown>] => ['helyi: ' + k, tabLocal, { 'usa.loc': k }]),
  ...['state', 'rules', 'amend', 'census', 'hist'].map((s): [string, (a: App) => V, Record<string, unknown>] => ['intézmények: ' + s, tabInst, { 'usa.in': s, 'usa.in.st': '32' }]), ['napló', tabLog, {}], ['napló: szűrve', tabLog, { 'usa.log': { lv: 'S', st: 43 } }], ['adatok', tabData, {}],
];

test('minden fül és adatlap elkészül mindhárom időpontban, hibás szöveg nélkül, és a rajzolás nem írja a világot', () => {
  for (const { y, w } of worlds) {
    const hash = (): string => createHash('sha1').update(JSON.stringify(w)).digest('hex'), before = hash();
    for (const [n, f, ui] of PAGES) { const t = openAll(app(w, { ...ui })), v = f(t), s = n === 'adatok' ? text(v).replace(/\bnull\b/g, '') : text(v); assert.ok(s.length > 60, `${n}: üres`); assert.ok(!/undefined|NaN|\[object|\bnull\b|a\(z\)/.test(s), `${y}. év, ${n}: ${/.{0,60}(undefined|NaN|\[object|\bnull\b|a\(z\)).{0,30}/.exec(s)?.[0]}`); }
    assert.equal(hash(), before, `${y}. év: a rajzolás módosította a világot`);
  }
});
test('az értékek mellett ott áll az eredet: minden adatsor vagy a csoportja jelölt', () => {
  const LABEL = /dokumentált|modellbecslés|modellfeltevés|szimuláció|a kezdőnap előtt eldőlt/;
  for (const { y, w } of worlds) for (const [n, f, ui] of PAGES) { if (n.startsWith('napló') || n === 'helyi: keresés') continue; const v = f(openAll(app(w, { ...ui }))); assert.match(text(v), LABEL, `${y}. év, ${n}`);
    if (n !== 'adatok') for (const q of find(v, (x) => x.t === 'section' && has(x, 'sec'))) if (find(q, (x) => has(x, 'uzk') || has(x, 'stat') || has(x, 'uzb') || has(x, 'uzr')).length) assert.ok(find(q, (x) => has(x, 'ub')).length, `${y}. év, ${n}: jelöletlen szakasz: ${text(q).slice(0, 80)}`); }
  const s0 = text(tabStates(app(worlds[0].w, { 'usa.st': 43, 'usa.st.sec': 'leg' }))); assert.match(s0, /A legutóbbi, legkésőbb 2026-ban tartott választás dokumentált összesítése/); assert.match(s0, /modellbecslés, az összesítéshez igazítva/);
  assert.match(text(tabLocal(app(worlds[0].w, { 'usa.loc': 'cty:1000' }))), /nincs dokumentált adat/);
});
test('valós személy sorában nincs áramlat, megítélés vagy más szimulált jellemző', () => {
  let real = 0;
  for (const { w } of worlds) for (const [n, f, ui] of PAGES) for (const r of find(f(openAll(app(w, { ...ui }))), (v) => has(v, 'li') && find(v, (x) => has(x, 'ub') && has(x, 'real')).length > 0)) { const nx = find(r, (x) => has(x, 'uzx')).map(text).join(' '), own = text(r).replace(nx, ''); if (!/valós/.test(own) || n.startsWith('napló')) continue; real++; assert.doesNotMatch(own, /áramlat|megítélés|esély|ismertség|közéleten kívül/i, `${n}: ${own}`); }
  assert.ok(real > 100, `kevés vizsgált sor: ${real}`);
});
test('a pártszín csak adatjel: jelölőpont, sáv vagy ülés, és a pártonkívüli testület semleges', () => {
  for (const { w } of worlds) { const cols = new Set(w.us!.par.map((p) => p.col.toLowerCase()));
    for (const [n, f, ui] of PAGES) { const v = f(openAll(app(w, { ...ui }))); walk(v, (x) => { const s = String(x.p.style ?? '').toLowerCase(); for (const c of cols) if (s.includes(c)) { assert.equal(x.t, 'i', `${n}: pártszín nem adatjelen`); assert.ok(!/(^|;)color:/.test(s), n); } }); } }
  const w = worlds[2].w, c = US.citySheet(w, 3)!.council!; assert.ok(c.np); const bar = bits.seatBar(app(w), c.by), cols = w.us!.par.map((p) => p.col.toLowerCase()); walk(bar, (x) => { for (const q of cols) assert.ok(!String(x.p.style ?? '').toLowerCase().includes(q), 'pártszín a pártonkívüli testületen'); }); assert.match(text(bar), /pártonkívüli/);
});
test('a listák ablakozottak, a lapozó léptet', () => {
  for (const { w } of worlds) for (const [n, f, ui] of PAGES) { const k = find(f(app(w, { ...ui })), (v) => has(v, 'li')).length; assert.ok(k <= 200, `${n}: ${k} sor`); }
  const w = worlds[2].w, ui: Record<string, unknown> = {}, a = app(w, ui), first = text(tabLog(a)); click(tabLog(a), 'Régebbiek'); assert.equal((ui['usa.log'] as { at: number }).at, 50); assert.notEqual(text(tabLog(a)), first); click(tabLog(a), 'Újabbak'); assert.equal(text(tabLog(a)), first);
});
test('a tagállamok listája minden oszlop szerint rendezhető, és az adatlap a kiválasztott tagállamé', () => {
  const w = worlds[0].w, ui: Record<string, unknown> = {}, a = app(w, ui), names = (): string[] => find(tabStates(a), (v) => v.t === 'tbody')[0].c.flat(9).map((r) => text((r as V).c[0]).trim());
  assert.equal(names().length, 56); assert.equal(names()[0], 'Kalifornia'); click(tabStates(a), 'Tagállam'); assert.equal(names()[0], 'Alabama'); click(tabStates(a), 'Pártállás'); const L = US.stateList(w); assert.equal(names()[0], [...L].sort((x, y) => y.lean.v! - x.lean.v!)[0].hu); click(tabStates(a), 'Pártállás'); assert.equal(names()[0], [...L].sort((x, y) => x.lean.v! - y.lean.v!)[0].hu);
  click(tabStates(a), 'Wyoming'); assert.match(text(tabStates(a)), /Wyoming/); assert.equal(ui['usa.st'], L.find((s) => s.hu === 'Wyoming')!.st);
});
test('a Helyi fül: keresés, szint, tagállam és a megnyitott egység', () => {
  const w = worlds[0].w, ui: Record<string, unknown> = { 'usa.loc.q': 'houston' }, a = app(w, ui); click(tabLocal(a), 'Houston'); assert.match(String(ui['usa.loc']), /^(pl|cty|sd):/); const u = US.unitRef(w, String(ui['usa.loc']))!; assert.match(text(tabLocal(a)), new RegExp(u.n)); click(tabLocal(a), 'Vissza a listához'); assert.equal(ui['usa.loc'], '');
  ui['usa.loc.q'] = ''; click(tabLocal(a), 'Megyék'); assert.match(text(tabLocal(a)), /válassz tagállamot/); ui['usa.loc.st'] = '43'; assert.match(text(tabLocal(a)), /Megyék: 254/);
});
test('a napló szűrői: szint, személy és törlés', () => {
  const w = worlds[1].w, ui: Record<string, unknown> = { 'usa.log': { lv: 'F' } }, a = app(w, ui); assert.match(text(tabLog(a)), new RegExp(`${bits.fmt(US.logView(w, { lv: 'F' }).total, 'fő')} bejegyzés`)); const p = US.logView(w, {}).rows.find((r) => r.a.length)!.a[0]; ui['usa.log'] = { person: p.id }; assert.match(text(tabLog(a)), new RegExp('személy: ' + p.n)); click(tabLog(a), 'Minden szűrő törlése'); assert.deepEqual(ui['usa.log'], {});
  const y = 2028; ui['usa.log'] = { from: Date.UTC(y, 0, 1) / 864e5, to: Date.UTC(y, 11, 31) / 864e5 }; for (const r of find(tabLog(a), (v) => has(v, 'uzlg'))) assert.match(text(r), new RegExp(`${y}\\. `));
});
test('a népszámlálás utáni szimulált elosztás és térkép külön jelölt', () => { const s = text(tabInst(app(worlds[2].w, { 'usa.in': 'census' }))); assert.match(s, /2030/); assert.match(s, /szimulált beosztás/); assert.match(s, /2020-as népszámlálás dokumentált elosztása/); });
test('mértékegységek és előjelek', () => {
  assert.equal(bits.fmt(0.1234, 'arány'), '12,3%'); assert.equal(bits.fmt(0.012, 'arány', 'bal'), '+1,2%'); assert.equal(bits.fmt(208147, 'millió dollár'), '208,1 milliárd dollár'); assert.equal(bits.fmt(-0.17, 'skála −1…+1'), '−0,17 (−1…+1)'); assert.equal(bits.txt({ v: null, b: 'none' }, 'fő'), 'nincs dokumentált adat');
});
test('az ismételt rajzolás olcsó (a megjelenítő réteg gyorsítótárából)', () => {
  const w = worlds[2].w, slow: string[] = []; for (const [n, f, ui] of PAGES) { const a = app(w, { ...ui }); f(a); f(a); const t: number[] = []; for (let i = 0; i < 9; i++) { const t0 = performance.now(); f(a); t.push(performance.now() - t0); } t.sort((x, y) => x - y); if (t[4] > 12) slow.push(`${n}: ${t[4].toFixed(1)} ms`); } assert.deepEqual(slow, []);
});
