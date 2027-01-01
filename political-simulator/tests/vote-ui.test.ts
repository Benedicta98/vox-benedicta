/**
 * A választási központ, az amerikai választási éjszaka és a térképes eseménylista felületi szabályai Node-ban, böngésző nélkül: a képernyőfüggvények tiszták, a kimenetük a vdom fája.
 * A fókusz megmaradását egy néhány soros DOM-pótlék ellenőrzi: ugyanaz a gomb-elem marad-e a helyén két rajzolás között.
 */
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { App as AppT } from '../src/app/app.ts';
import type { Child, V } from '../src/ui/vdom.ts';
import type { ElectionRecord, World } from '../src/world/types.ts';
import type { Phase, Turn, Unit } from '../src/usa/reveal.ts';

// ---------- környezet ----------
/** Annyi a DOM-ból, amennyit a vdom.ts használ. */
class El {
  tagName: string; attrs: Record<string, string> = {}; kids: (El | Txt)[] = []; up: El | null = null; disabled = false; data = ''; dataset: Record<string, string> = {};
  constructor(t: string) { this.tagName = t.toUpperCase(); }
  setAttribute(k: string, v: string): void { this.attrs[k] = v; }
  removeAttribute(k: string): void { delete this.attrs[k]; }
  get firstChild(): El | Txt | null { return this.kids[0] ?? null; }
  get nextSibling(): El | Txt | null { const l = this.up?.kids ?? []; return l[l.indexOf(this) + 1] ?? null; }
  insertBefore(n: El, at: El | null): void { n.remove(); const i = at ? this.kids.indexOf(at) : this.kids.length; this.kids.splice(i, 0, n); n.up = this; }
  /** a kivett (és az áthelyezett) elem a böngészőben elveszti a fókuszt */
  remove(): void { if (this.up) { if (doc.activeElement && this.all((e) => e === doc.activeElement).length) doc.activeElement = doc.body; this.up.kids = this.up.kids.filter((x) => x !== this); this.up = null; } }
  set textContent(_: string) { this.kids = []; }
  get isConnected(): boolean { let e: El | null = this; while (e) { if (e === doc.body) return true; e = e.up; } return false; }
  focus(): void { if (!this.disabled) doc.activeElement = this; }
  all(f: (e: El) => boolean): El[] { return [...(f(this) ? [this] : []), ...this.kids.flatMap((k) => (k instanceof El ? k.all(f) : []))]; }
}
type Txt = El;
/** Egyszerű kiválasztó: szóközzel elválasztott részek, részenként címke, osztály, [jellemző=érték] és :last-child. */
const fits = (e: El, q: string): boolean => (q.match(/^\w+|\.[\w-]+|\[[^\]]+\]|:last-child/g) ?? []).every((t) => (t[0] === '.' ? (e.attrs.class ?? '').split(' ').includes(t.slice(1)) : t[0] === '[' ? (() => { const [k, v] = t.slice(1, -1).split('='); return e.attrs[k] === v.replace(/"/g, ''); })() : t[0] === ':' ? e.up?.kids.at(-1) === e : e.tagName === t.toUpperCase()));
const query = (s: string): El[] => { const q = s.split(' '); return body.all((e) => { if (!fits(e, q.at(-1)!)) return false; let i = q.length - 2; for (let u = e.up; u && i >= 0; u = u.up) if (fits(u, q[i])) i--; return i < 0; }); };
const body = new El('body');
const doc = { body, documentElement: new El('html'), activeElement: body as El | null, createElement: (t: string) => new El(t), createElementNS: (_: string, t: string) => new El(t), createTextNode: (s: string) => { const e = new El('#'); e.data = s; return e; }, getElementById: () => null, querySelector: (s: string) => query(s)[0] ?? null, querySelectorAll: (s: string) => query(s) };
const G = globalThis as Record<string, unknown>, frames: (() => void)[] = [];
Object.assign(G, { document: doc, window: globalThis, innerWidth: 1440, innerHeight: 860, requestAnimationFrame: (f: () => void) => frames.push(f), CSS: { escape: (s: string) => s }, Path2D: class {} });
/** a várakozó képkockák lefuttatása */
const paint = (n = 1): void => { for (let i = 0; i < n; i++) for (const f of frames.splice(0)) f(); };
/** kis ablak a megadott mérettel */
const size = (w: number, h: number): void => { G.innerWidth = w; G.innerHeight = h; };

registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { newGame } = await import('../src/game/newgame.ts');
const { tick } = await import('../src/game/tick.ts');
const { App } = await import('../src/app/app.ts');
const { render } = await import('../src/ui/vdom.ts');
const { setLang } = await import('../src/i18n/ui.ts');
const { setMotion } = await import('../src/app/motion.ts');
const { board, ctxOf, electStage, spoken, stopPlay } = await import('../src/ui/elect-board.ts');
const { electionCentre, mergedOf, openElection } = await import('../src/ui/s-election.ts');
const { mergeInto } = await import('../src/events/kinds.ts');
const { flipsText } = await import('../src/ui/s-usa-night.ts');
const { turns } = await import('../src/usa/reveal.ts');
const { mapEventCard, paintMarks, placeText, syncMapEvents } = await import('../src/ui/mapevents.ts');
const { startScreen } = await import('../src/ui/start.ts');
const { GlobeCamera } = await import('../src/globe/camera.ts');
const { refocus } = await import('../src/ui/refocus.ts');
const { many } = await import('../src/i18n/plural.ts');

const flat = (c: Child): (V | string)[] => (c === null || c === undefined || c === false ? [] : Array.isArray(c) ? c.flatMap(flat) : typeof c === 'object' ? [c] : [String(c)]);
const text = (c: Child): string => flat(c).map((x) => (typeof x === 'string' ? x : text(x.c))).join(' ').replace(/\s+/g, ' ');
const all = (c: Child, f: (v: V) => boolean): V[] => flat(c).flatMap((x) => (typeof x === 'string' ? [] : [...(f(x) ? [x] : []), ...all(x.c, f)]));
const button = (c: Child, name: string): V | undefined => all(c, (v) => v.t === 'button' && (text(v.c).trim() === name || v.p['aria-label'] === name))[0];
const press = (c: Child, name: string): void => { const b = button(c, name); assert.ok(b, `nincs ilyen gomb: ${name}`); assert.ok(!b.p.disabled, `letiltott gomb: ${name}`); (b.p.onclick as () => void)(); };

/** Az alkalmazás magja színpad nélkül: a képernyőváltás és a műsorindítás az igazi, a színpad csak feljegyzi, mit kértek tőle. */
function app(w: World | null, ui: Record<string, unknown> = {}, stage: Record<string, unknown> = {}): AppT & { aired: string[] } {
  const a = Object.create(App.prototype) as AppT & { aired: string[] }, aired: string[] = [];
  Object.assign(a, { w, ui, aired, toasts: [], saves: [], panel: 'open', screen: 'elections', speed: 0, paused: null, settings: { nightLen: 150, mapEvents: true }, snd: { unlock() {} }, onScreen() {}, draw() {}, saveSettings() {}, stage: { failed: '', quality: 'high', place: 'globe', tier: 1, tv: null, globe: null, broadcast: async (_: World, p: { title: string }) => { aired.push(p.title); return {}; }, ...stage } });
  return a;
}
const W = newGame({ seed: 'valasztas-ui', mode: 'observer', country: 'HUN' }); while (!W.nation.elections.some((e) => e.kind === 'parliament' && e.simulated)) tick(W);
const last = (w: World, k: ElectionRecord['kind']): ElectionRecord => w.nation.elections.filter((e) => e.kind === k).at(-1)!;
const P = last(W, 'parliament'), T = last(W, 'local');
const NL = newGame({ seed: 'valasztas-nl', mode: 'observer', country: 'NLD' }); while (!NL.nation.elections.some((e) => e.kind === 'parliament' && e.simulated)) tick(NL);

// ---------- az eredmény megnyitása ----------
test('a megnyitás vezérlője ugyanaz az elem marad az első egység megnyitásakor és újrakezdéskor: a billentyűzet fókusza nem vész el', () => {
  const root = new El('div'), a = app(W, { elId: P.id, 'el.step': 0, 'tab.elections': 'res' }), draw = (): El => { render(root as never, board(a)); return root.all((e) => (e.attrs.class ?? '').startsWith('btn pri'))[0]; };
  const b = draw(); for (const s of [1, 2, 0, 106, undefined, 0]) { if (s === undefined) delete a.ui['el.step']; else a.ui['el.step'] = s; assert.equal(draw(), b, `lépés: ${s}`); }
});
test('a szöveg a választás egységeit nevezi meg: település, térség, körzet', () => {
  const at0 = (w: World, e: ElectionRecord): [AppT, V] => { const a = app(w, { elId: e.id, 'el.step': 0, 'tab.elections': 'res' }); return [a, board(a)!]; };
  const map = (b: V): string => String(all(b, (v) => v.t === 'svg' && /^(elmapv|elmos)$/.test(String(v.p.class)))[0].p['aria-label']);
  const [, t] = at0(W, T); assert.match(text(t), /a települések egymás után/); assert.ok(!/körzetek egymás/.test(text(t))); assert.match(map(t), /^Települések: 0 \/ \d+$/);
  const [an, n] = at0(NL, last(NL, 'parliament')); assert.match(text(n), /a térségek egymás után/); assert.match(map(n), /^Térségek: 0 \/ 15$/); assert.match(text(electionCentre(an)), /az összes térség megnyitása után/);
  const [ap, p] = at0(W, P); assert.match(text(p), /a körzetek egymás után/); assert.match(map(p), /^Választókerületek: 0 \/ 106$/); assert.match(text(electionCentre(ap)), /az összes körzet megnyitása után/);
});
test('megszámolt egységek: magyarul „nincs megnyitva”, angolul a szám szerinti alak, és a mozaik neve is körzet', () => {
  const a = app(W, { elId: P.id, 'el.step': 14, 'el.tab': 'list', 'tab.elections': 'res' }), line = (): string => text(electionCentre(a)).match(/14 \S+ · [^0-9]*92[^0-9]*/)?.[0] ?? ''; assert.match(line(), /^14 körzet · 92 még nincs megnyitva/);
  setLang('en'); try { assert.match(line(), /^14 constituencies · 92 not opened yet/); a.ui['el.step'] = 1; assert.match(text(electionCentre(a)), /1 constituency · 105 not opened yet/);
    /* ahol a mozaik és a térkép között váltani lehet (Egyesült Királyság), a gomb neve ugyanaz, mint az egységeké */ const g = newGame({ seed: 'x', mode: 'observer', country: 'GBR' }), n = g.nation, p = n.parties[0].id, e = { ...n.elections[0], id: 'proba', winners: Object.fromEntries(n.cons.map((c) => [c.id, p])), shares: undefined, seats: { [p]: n.cons.length } } as ElectionRecord; n.elections.push(e); const s = all(board(app(g, { elId: 'proba', 'tab.elections': 'res' })), (v) => v.p['aria-label'] === 'View')[0]; assert.equal(text(s.c).trim(), 'Constituencies Regions'); } finally { setLang('hu'); }
  assert.equal(many(1, 'seat'), 'seat'); assert.equal(many(2, 'seat'), 'seats'); assert.equal(many(0, 'constituency', 'constituencies'), 'constituencies');
});
test('a mandátumsávnak minden választásnál van szöveges neve; a lejátszás állása élő szövegben is olvasható', () => {
  for (const e of [P, T]) for (const s of [0, 20, 9999]) { const a = app(W, { elId: e.id, 'el.step': s, 'tab.elections': 'res' }), b = board(a); for (const c of ['elmaj', 'elhemi']) { const m = all(b, (v) => v.p.class === c)[0]; assert.equal(m.p.role, 'img'); assert.ok(String(m.p['aria-label']).length > 8, `${e.kind} ${s} ${c}`); } }
  const a = app(W, { elId: P.id, 'el.step': 0, 'tab.elections': 'res' }), C = (s: number): ReturnType<typeof ctxOf> => { a.ui['el.step'] = s; return ctxOf(a, P); }; assert.equal(all(board(a), (v) => v.p['aria-live'] === 'polite').length, 1);
  assert.equal(spoken(C(0), true), ''); const q = new Set(Array.from({ length: 106 }, (_, i) => spoken(C(i + 1), true).replace(/ Megvan.*/, ''))); assert.ok(q.size <= 6, `lejátszás közben legfeljebb negyedenként változik: ${[...q].join(' | ')}`); assert.match(spoken(C(53), true), /megnyitva: 53 \/ 106 körzet/);
  const u = C(7).S.last!; assert.match(spoken(C(7), false), new RegExp(`^megnyitva: 7 / 106 körzet\\. ${u.name.replace(/\./g, '\\.')}: .+`)); assert.match(spoken(C(9999), false), /^Minden megnyitva\. .*199 \/ 199 mandátum$/);
});

test('régi önkormányzati választás: a térség nem mandátum és nem polgármester; arányok nélkül a rendezés név szerinti, és a választómező nem üres', () => {
  const e = { ...T, id: 'regi', day: T.day - 1 }, w = { ...W, nation: { ...W.nation, elections: [e, ...W.nation.elections] } } as World, a = app(w, { elId: 'regi', 'el.tab': 'list', 'tab.elections': 'res' }), R = ctxOf(a, e).R; assert.equal(R.hasShares, false); assert.equal(R.units.length, 20); a.ui['el.unit'] = R.units[0].id;
  const s = text(electionCentre(a)) + text(board(a)); assert.match(s, /[Aa]z első helyen végzett párt/); assert.ok(!/mandátum nyertese|polgármester jelölője/.test(s)); assert.match(s, /térségenkénti szavazatarányokat a játék nem őrzi/); for (const q of all(electionCentre(a), (v) => v.t === 'select')) assert.ok(all(q.c, (v) => v.t === 'option').some((o) => o.p.value === q.p.value || o.p.selected), `üres választómező: ${q.p['aria-label']}`);
});

// ---------- összehasonlítás ----------
test('összehasonlítás: az egyesülésről szóló megjegyzés csak akkor áll ott, ha egy pártnál valóban több tagpárt eredménye adódik össze, és megnevezi őket', () => {
  const a = app(W, { elId: P.id, 'el.tab': 'cmp', 'tab.elections': 'res' }); assert.ok(!/tagpárt/.test(text(electionCentre(a))), 'egyesülés nélkül nincs ilyen mondat');
  const w = JSON.parse(JSON.stringify(W)) as World, n = w.nation, e = last(w, 'parliament'), B = n.elections.filter((x) => x.kind === 'parliament' && x.day < e.day).pop()!, [A, K] = Object.entries(B.list).sort((x, y) => y[1] - x[1]).map((x) => x[0]), p = n.parties.find((x) => x.id === K)!; mergeInto(w, A, K, false); p.ended = e.day - 100; delete e.list[K]; delete e.seats[K];
  const s = text(electionCentre(app(w, { elId: e.id, 'el.tab': 'cmp', 'tab.elections': 'res' }))); assert.match(s, /a tagpártok együttes eredménye/); assert.ok(s.includes(`${n.parties.find((x) => x.id === A)!.short} + ${p.short}`), s); assert.deepEqual(mergedOf(n, e, B, [B.list], Object.keys(e.list)).map((x) => x[0]), [A]); assert.ok(!s.includes('nem indult') || !new RegExp(`${p.name}[^.]{0,40}nem indult`).test(s));
});

test('összehasonlítás: az új pártba olvadt párt dokumentált eredménye a saját nevén marad, az új pártnak nincs korábbi adata', () => {
  const w = JSON.parse(JSON.stringify(W)) as World, n = w.nation, e = last(w, 'parliament'), B = n.elections.filter((x) => x.kind === 'parliament' && x.day < e.day).pop()!; assert.equal(B.simulated, false); const old = Object.entries(B.list).sort((x, y) => y[1] - x[1])[1][0], keep = n.parties.find((x) => x.id === Object.keys(e.list).find((q) => q !== old && e.list[q] > 0.01))!;
  /* „Új Párt” a két választás között alakult, és a dokumentált eredményű párt ebbe olvadt be */ n.parties.push({ ...keep, id: 'UJ', short: 'Új Párt', name: 'Új Párt', founded: 2028, allianceOf: undefined }); const p = n.parties.find((x) => x.id === old)!; Object.assign(p, { active: false, into: 'UJ', ended: e.day - 300 });
  for (const o of [e.list, e.seats]) { o.UJ = o[old] ?? 0.1; delete o[old]; } e.names.UJ = ['Új Párt', '#123456']; delete e.names[old]; for (const k of Object.keys(e.winners!)) if (e.winners![k] === old) e.winners![k] = 'UJ'; const unit = Object.keys(B.winners!).find((k) => B.winners![k] === old)!; e.winners![unit] = 'UJ'; delete e.shares;
  const at = (ui: Record<string, unknown>): string => text(electionCentre(app(w, { elId: e.id, 'tab.elections': 'res', ...ui }))), cmp = at({ 'el.tab': 'cmp' }), was = `${(B.list[old] * 100).toFixed(1).replace('.', ',')}%`;
  assert.match(cmp, /Új Párt [\d,]+% – nincs korábbi adat/); assert.match(cmp, new RegExp(`${B.names[old][0]} – ${was} nem indult`)); assert.ok(!/tagpárt/.test(cmp)); assert.ok(!new RegExp(`Új Párt [\\d,]+% ${was}`).test(cmp)); assert.deepEqual(mergedOf(n, e, B, [B.list, B.seats], ['UJ']), []);
  const row = at({ 'el.tab': 'sum' }).match(/Új Párt [\d,]+%( [▲▼=])?/); assert.ok(row && !row[1], 'az összképen sincs nyíl az új pártnál');
  /* a kártya a valódi győztest írja, és megmondja, hová lett; a beolvadással átvett körzet nem gazdacsere */
  const card = at({ 'el.tab': 'list', 'el.unit': unit }); assert.ok(card.includes(`Legutóbbi győztes ${p.short} azóta az Új Párt része`), card.slice(0, 600)); const R = ctxOf(app(w, { elId: e.id }), e).R; assert.equal(R.units.find((u) => u.id === unit)!.flip, false);
  /* ha a körzetet egy harmadik párt vitte el, a lista és a tábla is a valódi korábbi győztest nevezi meg */
  e.winners![unit] = keep.id; e.seats.UJ--; e.seats[keep.id]++; w.id += 'b'; const ui = { 'el.tab': 'list', 'el.unit': unit, 'el.more': 200 }, want = `legutóbb: ${p.short} (azóta az Új Párt része)`; assert.ok(at(ui).includes(`· ${want}`)); assert.ok(text(board(app(w, { elId: e.id, ...ui }))).includes(want));
});

// ---------- panel és műsorindítás ----------
test('telefonon a központ által nagyított panel visszaáll: becsukáskor, képernyőváltáskor és a tévéműsor előtt is', async () => {
  setMotion('off'); size(390, 844); try {
    const a = app(W); openElection(a, P, true); assert.equal(a.panel, 'full'); a.go('office'); assert.equal(a.panel, 'open');
    a.screen = 'elections'; openElection(a, P, true); assert.equal(a.panel, 'full'); press(electionCentre(a), 'Összes választás'); assert.equal(a.panel, 'open');
    openElection(a, P, true); press(electionCentre(a), 'A tévéműsor'); await 0; assert.equal(a.panel, 'open'); assert.equal(a.screen, 'tv'); assert.equal(a.aired.length, 1);
    a.screen = 'elections'; a.panel = 'full'; openElection(a, P, true); a.go('office'); assert.equal(a.panel, 'full', 'a játékos saját nagyítása megmarad'); await a.air({ title: 'x' } as never); assert.equal(a.panel, 'open', 'a műsorhoz a színpadnak hely kell');
  } finally { stopPlay(app(W)); size(1440, 860); setMotion('auto'); }
});
test('kikapcsolt vagy nem működő 3D-nézetnél nem indul láthatatlan műsor, és a központ sem kínálja', async () => {
  for (const st of [{ quality: 'off' }, { failed: 'hiba' }]) { const a = app(W, { elId: P.id, 'tab.elections': 'res' }, st); assert.equal(button(electionCentre(a), 'A tévéműsor'), undefined); await a.air({ title: 'x' } as never); assert.equal(a.aired.length, 0); assert.equal(a.screen, 'elections'); assert.equal(a.toasts.length, 1); assert.match(a.toasts[0].text, /3D-nézet kell/); }
  const b = app(W, { elId: P.id, 'tab.elections': 'res' }); assert.ok(button(electionCentre(b), 'A tévéműsor')); await b.air({ title: 'x' } as never); assert.deepEqual(b.aired, ['x']);
});

// ---------- amerikai éjszaka ----------
test('tagállami kamarák: a záró szám ugyanannyi, ahány jelölés a listában van, a megszűnt és a kialakult többség külön', () => {
  const ch = (...f: (Turn | undefined)[]): Unit => ({ key: 'k', st: 1, hu: 'x', en: 'x', p: null, m: null, add: [], size: 1, marks: [], ch: f.map((flip) => ({ k: 'U', n: 1, by: [], ctl: null, from: null, voted: true, ...(flip ? { flip } : {}) })) }), ph = (units: Unit[], o: Partial<Phase> = {}): Phase => ({ id: 'L', units, base: [], total: [], seats: 99, need: 0, exact: true, ...o });
  const U = [ch('party', 'lost'), ch('party', undefined), ch('won', 'lost')]; assert.deepEqual(turns(U), { party: 2, lost: 2, won: 1, blank: 0 }); assert.deepEqual(flipsText(ph(U), 2), ['Többségváltás: 2 kamarában lett más párté a többség, 2 kamarában megszűnt, 1 kamarában most alakult ki.']);
  assert.deepEqual(flipsText(ph([ch('party')]), 1), ['Többségváltás: 1 kamarában lett más párté a többség.']); const sworn = ch('party'); sworn.ch!.push({ k: 'L', n: 1, by: [], ctl: null, voted: true, sworn: 1 }); assert.match(flipsText(ph([sworn]), 2)[1], /^1 kamara már megalakult/);
  assert.match(flipsText(ph([ch('party')], { exact: false, gap: 'seated' }), 5)[0], /tárolt összesítés szerint 5 kamarában/); assert.deepEqual(flipsText(ph([]), undefined), []);
  const tag = (id: string) => ({ id }) as never, race = (o: Partial<Unit>): Unit => ({ ...ch(), ch: undefined, p: tag('D'), from: tag('R'), ...o }); assert.deepEqual(flipsText(ph([race({ flip: 1 }), race({ marks: ['rec'] }), race({ from: tag('D') })], { id: 'S' }), 2), ['Pártváltás: 2 hely, ebből 1 még nem végleges']);
});

// ---------- események a térképen ----------
test('az „Odarepülés” végén a határ csak akkor villan fel, ha még ugyanaz az esemény van nyitva', () => {
  const w = newGame({ seed: 'felvillanas', mode: 'observer', country: 'HUN' }); for (let i = 0; i < 5; i++) tick(w); w.countries.BIH.pol!.log.push({ d: w.day, k: 'succ', t: 'Próba: az új elnök' } as never); w.countries.CHN.pol!.log.push({ d: w.day, k: 'recess', t: 'Próba: megtorpanó gazdaság' } as never);
  const ctx = new Proxy({ measureText: () => ({ width: 10 }) } as Record<string, unknown>, { get: (o, k) => o[k as string] ?? (() => undefined), set: () => true }), go = (after: (a: AppT) => void, on = w): string[] => {
    const flash: string[] = [], globe = { ready: true, moving: false, view: { lon: 0, lat: 0, dist: 2 }, setArcs() {}, pulse() {}, flash: (c: string) => flash.push(c), frame: () => ({ lon: 0, lat: 0, dist: 1.3 }), fly() { globe.moving = true; }, project: () => [0.5, 0.5, true], lift: () => [0.5, 0.5, true], select() {} }, a = app(w, {}, { globe, ov: { width: 100, clientWidth: 100 } }); a.screen = 'world';
    syncMapEvents(a); const pass = (): void => { syncMapEvents(a); paintMarks(a, ctx as never, 100, 100, 1, () => true); }; flash.length = 0; a.ui['mev.id'] = 'pol:BIH:' + w.day + ':succ:0'; const card = mapEventCard(a); assert.ok(card, 'az eseménykártya nyitva'); press(card, 'Odarepülés'); pass(); assert.deepEqual(flash, [], 'repülés közben nem villan'); after(a); if (on !== w) a.w = on; globe.moving = false; pass(); pass(); return flash;
  };
  assert.deepEqual(go(() => {}), ['BIH']); assert.deepEqual(go((a) => { a.ui['mev.id'] = 'pol:CHN:' + w.day + ':recess:0'; }), []); assert.deepEqual(go((a) => { a.ui['mev.id'] = ''; }), []); assert.deepEqual(go((a) => { a.ui = {}; }, JSON.parse(JSON.stringify(w)) as World), []);
});
test('a lakott amerikai területek neve áll a kártyán, nem a postai kód', () => {
  assert.equal(placeText(W, { k: 'state', st: 'GU' }), 'Guam, Egyesült Államok'); assert.equal(placeText(W, { k: 'state', st: 'MP' }), 'Északi-Mariana-szigetek, Egyesült Államok'); assert.equal(placeText(W, { k: 'state', st: 'PR' }), 'Puerto Rico, Egyesült Államok'); setLang('en'); try { assert.equal(placeText(W, { k: 'state', st: 'VI' }), 'United States Virgin Islands, United States of America'); } finally { setLang('hu'); }
});

// ---------- kezdőlap ----------
test('a kezdőlapon a repülés közben visszalépő játékosnál a földgömb az alaptávolságra áll be', () => {
  class C extends GlobeCamera { ready = true; spin = 0; select(): void {} fly(lon: number, lat: number, dist: number): void { this.goal = { lon, lat, dist }; this.takeoff(); } s(d: number): boolean { return this.step(d); } }
  const g = new C(), a = app(null, { st: 'mode' }, { globe: g, go: async () => {} }); press(startScreen(a), 'Tovább'); assert.equal(a.ui.st, 'where'); assert.ok(g.flying, 'a kamera az országhoz indult'); g.s(0.35); press(startScreen(a), 'Vissza'); assert.equal(g.s(0.016), false); assert.equal(g.goal.dist, 3.4); assert.equal(g.flying, false);
});

// ---------- fókusz, stílus ----------
test('fókusz: ha a megnyomott gomb eltűnik vagy letiltódik, a megadott elemre kerül; különben nem mozdul', () => {
  const a = new El('button'), b = new El('button'), c = new El('button'); for (const x of [a, b, c]) body.insertBefore(x, null); const find = (): HTMLElement => b as unknown as HTMLElement, start = (): void => { doc.activeElement = a; refocus(find); };
  start(); paint(3); assert.equal(doc.activeElement, a, 'amíg a helyén van, nem nyúl hozzá'); a.remove(); doc.activeElement = body; paint(); assert.equal(doc.activeElement, b);
  body.insertBefore(a, null); start(); a.disabled = true; paint(); assert.equal(doc.activeElement, b); a.disabled = false; start(); c.focus(); a.remove(); paint(3); assert.equal(doc.activeElement, c, 'ahová a játékos lépett, ott marad'); body.insertBefore(a, null); start(); body.insertBefore(a, b); assert.equal(doc.activeElement, body); paint(); assert.equal(doc.activeElement, b, 'az áthelyezett gomb a helyén van, de a fókuszt elvesztette');
  doc.activeElement = body; refocus(find); paint(3); assert.equal(doc.activeElement, body, 'egérrel, fókusz nélkül nem kerül fókusz sehová'); body.kids = [];
});
test('fókusz a választási központban: nyitás, becsukás, szűrősáv és körzetkártya után is a folytatásnál marad', () => {
  const root = new El('div'); body.insertBefore(root, null); const a = app(W, { 'tab.elections': 'res' }), draw = (): void => render(root as never, electionCentre(a)), words = (e: El): string => e.data + e.kids.map(words).join(' ');
  /* megnyomás billentyűzettel: fókusz, kattintás, újrarajzolás, a következő képkocka */ const act = (e: El | undefined): string => { assert.ok(e, 'nincs ilyen vezérlő'); e.focus(); (e as unknown as { onclick(): void }).onclick(); draw(); paint(2); const f = doc.activeElement!; assert.ok(f !== body && f.isConnected && !f.disabled, 'a fókusz elveszett'); return `${f.attrs['data-e'] ?? ''}${f.attrs.role ?? ''}|${words(f).trim()}`; }, b = (t: string): El | undefined => root.all((e) => e.tagName === 'BUTTON' && words(e).trim() === t)[0];
  draw(); assert.equal(act(query(`.ellist [data-e=${P.id}]`)[0]), '|Összes választás'); assert.match(act(query('.elbin button')[0]), /^tab\|Körzetek/); assert.match(act(b('szűrők törlése')), /^tab\|Körzetek/);
  const u = query('.ellist .li')[4], id = u.attrs['data-e']; assert.match(act(u), new RegExp(`^${id}\\|`)); assert.match(act(b('Bezárás')), new RegExp(`^${id}\\|`)); assert.match(act(b('Összes választás')), new RegExp(`^${P.id}\\|`)); body.kids = []; doc.activeElement = body;
});
test('fókusz a bemutató közben: a zárolt nézet gombja után a fülön marad; a magától induló bemutatónál a Szünet gombra kerül', () => {
  const words = (e: El): string => e.data + e.kids.map(words).join(' '), now = (): string => `${doc.activeElement!.attrs.role ?? ''}|${words(doc.activeElement!).trim()}`;
  for (const [tab, name] of [['cmp', 'Összehasonlítás'], ['coal', 'Többségek']]) {
    const root = new El('div'); body.insertBefore(root, null); const a = app(W, { elId: P.id, 'tab.elections': 'res', 'el.step': 5, 'el.tab': tab }), draw = (): void => render(root as never, electStage(a), electionCentre(a)); draw();
    const b = root.all((e) => e.tagName === 'BUTTON' && words(e).trim() === 'Végeredmény megnyitása')[0]; b.focus(); (b as unknown as { onclick(): void }).onclick(); draw(); paint(2); assert.equal(now(), `tab|${name}`); body.kids = []; doc.activeElement = body;
  }
  for (const [w, h] of [[1440, 860], [390, 844]]) { size(w, h); const root = new El('div'), box = new El('button'); body.insertBefore(root, null); body.insertBefore(box, null); const a = app(W), draw = (): void => render(root as never, w > 1000 ? electStage(a) : null, electionCentre(a)); try {
    box.focus(); openElection(a, P, true); box.remove(); draw(); paint(2); assert.equal(now(), '|Szünet', `${w}`); (doc.activeElement as unknown as { onclick(): void }).onclick(); draw(); assert.equal(a.ui.elId, P.id); assert.equal(a.ui['el.play'], false); assert.equal(now(), '|Megnyitás indítása');
  } finally { stopPlay(a); size(1440, 860); body.kids = []; doc.activeElement = body; } }
});
test('stílus: a kikapcsolt eseménycsoport nem halványabb az olvashatónál; telefonon a rövid fülek és a forráshivatkozások is 40 képpontosak', () => {
  const css = (f: string): string => readFileSync(new URL(`../src/ui/css/${f}`, import.meta.url), 'utf8'); assert.ok(!/\.mcat:not\(\.on\)\{[^}]*opacity/.test(css('globe.css'))); const phone = css('person.css').split('@media (max-width:760px)')[1]; assert.match(phone, /\.tabs button\{[^}]*flex-shrink:0;min-width:40px/); assert.match(phone, /\.note a\[target=_blank\]\{[^}]*min-height:40px/);
});
