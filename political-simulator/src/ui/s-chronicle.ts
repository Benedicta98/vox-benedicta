/**
 * Világkrónika: a tárolt múlt visszajátszása. A színpadon a választott év térképe (földgömb vagy síktérkép) az idősávval, a panelen ugyanannak az évnek
 * az adatai. Az évet egyetlen hely tárolja (`S.year`), a térkép, az idősáv és a panel ebből frissül. Lejátszáskor a teljes felület nem rajzolódik újra:
 * a térkép, a jelmagyarázat és a panel belseje külön gyökérként frissül, a panel legfeljebb néhányszor másodpercenként.
 * Adatforrás: world/chronicle.ts és maplayers/registry.ts; a panel lapjai: s-chron-panel.ts.
 */
import type { App } from '../app/app.ts';
import type { World } from '../world/types.ts';
import type { Page } from './shell.ts';
import { isNarrow } from './layout.ts';
import { h, render, type V } from './vdom.ts';
import { dot, iconBtn, select, seg, tabs } from './kit.ts';
import { esc, gradient, hideTip, rgb, showTip } from './charts.ts';
import { flyTo, past } from './globeview.ts';
import { GEO, ROW } from '../world/data.ts';
import { ymd } from '../core/calendar.ts';
import { getLang, L } from '../i18n/ui.ts';
import { changesPerYear, historyOf, type History, marksOf, revOf, worldAt } from '../world/chronicle.ts';
import { layerOf, layers, NODATA } from '../maplayers/registry.ts';
import { colorsAt, Painter, type Target } from '../maplayers/paint.ts';
import { FlatMap } from '../maplayers/flat.ts';
import { Scrub, type ScrubModel } from './scrub.ts';
import { panelBody, type Ctx, TABS } from './s-chron-panel.ts';

interface State { a: App; hud: HTMLElement | null; box: HTMLElement; zoom: HTMLElement; scrub: Scrub | null; flat: FlatMap | null; year: number; /** a megnyitott világ sorszáma (worldNo) */ world: number; model: string; painted: string; panel: HTMLElement | null; drawn: string; rev: number; due: number; at: number; wrapped: unknown }
const S: State = { a: null as never, hud: null, box: null as never, zoom: null as never, scrub: null, flat: null, year: 0, world: 0, model: '', painted: '', panel: null, drawn: '', rev: 0, due: 0, at: 0, wrapped: null };
/** Betöltéskor új világobjektum jön létre, akkor is, ha ugyanannak a játszmának egy másik mentése: a sorszám ezt mutatja, a régi világot pedig nem tartja a memóriában. */
const numbers = new WeakMap<World, number>(); let count = 0;
const worldNo = (w: World): number => { let k = numbers.get(w); if (!k) numbers.set(w, (k = ++count)); return k; };
const narrow = isNarrow;
const noGlobe = (a: App): boolean => !!a.stage.failed || a.stage.quality === 'off' || !a.stage.globe;
const isFlat = (a: App): boolean => noGlobe(a) || a.v('ch.flat', false);
const layerId = (a: App): string => a.v<string>('ch.layer', 'regime');
const here = (a: App): boolean => !!a.w && a.screen === 'chronicle';

const painter = new Painter((): Target | null => {
  const a = S.a; if (!a || !here(a)) return null; if (isFlat(a)) return S.flat;
  const G = a.stage.globe; if (a.stage.place !== 'globe' || !G?.ready) return null;
  return { paint: (of) => { G.oevk = false; G.paint((i, o) => (o ? null : of(GEO.regions[i].c))); } };
});
/* a földgömb közös kifestője a krónika képernyőjén átadja a helyét (globeview.ts: paintGlobe) */
let was = false;
past.on = (a) => { if (!here(a)) { if (was) { was = false; hideTip(); } return false; } was = true; if (S.a === a && !isFlat(a)) painter.repaint(); return true; };

/** az év jelvénye: dokumentált vagy szimuláció */
const badge = (H: History) => (y: number): { text: string; doc: boolean } => (y < H.start ? { text: L('dokumentált', 'documented'), doc: true } : { text: L('szimuláció', 'simulation'), doc: false });
function model(a: App): ScrubModel {
  const w = a.w!, H = historyOf(w), hu = getLang() !== 'en', lane = { el: 0, gov: 1, reg: 2, party: 3 } as const, on = a.v<string>('ch.marks', 'all');
  return {
    first: H.first, last: H.last, start: H.start, from: layerOf(layerId(a)).years(w)[0], badge: badge(H), label: L('Idősáv', 'Timeline'),
    lanes: [{ name: L('választás', 'election'), shape: 'tri' }, { name: L('új kormány', 'new government'), shape: 'sq' }, { name: L('rezsimváltás', 'regime change'), shape: 'dia' }, { name: L('párt alakul vagy megszűnik', 'party founded or ended'), shape: 'bar' }],
    marks: marksOf(w, hu).filter((m) => on === 'all' || on === m.k).map((m) => ({ y: m.y, lane: lane[m.k], text: m.t, ...(m.k === 'gov' && m.color ? { color: m.color } : {}) })),
    bars: changesPerYear(w), barName: L('rezsimváltás a világban', 'regime changes worldwide'),
  };
}

// ---------- színpad ----------
/** a térkép és az idősáv tartalmának változatszáma: havonta, és minden végrehajtott parancs után új (a homokozó nap közben is átírja a mai értékeket, a pártok nevét és színét) */
const edition = (w: World): string => `${w.id}|${Math.floor(w.day / 28)}|${w.commands.length}`;
/** az év beállítása: innen frissül a térkép, a jelmagyarázat és a panel */
function setYear(y: number, o: { playing?: boolean; ms?: number; from?: 'scrub' } = {}): void {
  const a = S.a, w = a.w; if (!w) return; S.year = y; a.ui['ch.y'] = y; if (o.from !== 'scrub') S.scrub?.to(y, true);
  paintYear(o.ms ?? 420); drawBox(); if (o.playing && narrow()) { schedule(480); return; } schedule(o.playing ? 220 : 0);
}
function paintYear(ms: number): void { const a = S.a, w = a.w!, id = layerId(a); S.painted = `${edition(w)}|${S.year}|${id}|${isFlat(a)}`; painter.set(colorsAt(w, layerOf(id), S.year), ms); }
/** a panel belsejének frissítése legalább `gap` ezredmásodpercenként egyszer, a legutolsó évvel */
function schedule(gap: number): void { if (S.due) return; const t = Math.max(0, S.at + gap - performance.now()); S.due = window.setTimeout(() => { S.due = 0; drawPanel(); }, t); }

function setLayer(id: string): void { const a = S.a; a.ui['ch.layer'] = id; S.scrub?.setFrom(layerOf(id).years(a.w!)[0]); paintYear(420); drawBox(); }
/** az egész Föld a képen: a krónika a világot mutatja, nem egy országot */
const wholeEarth = (a: App): void => { flyTo(a, null); const G = a.stage?.globe; if (G?.ready) G.goal.dist = narrow() ? 4.4 : 4.9; };
function drawBox(): void {
  const a = S.a, w = a.w!, l = layerOf(layerId(a)), g = l.legend(w, S.year), W = worldAt(w, S.year), ys = l.years(w), has = ys.includes(S.year), nar = narrow(), open = !nar || a.v('ch.leg', false), cnt = l.id === 'regime' ? W?.counts : null;
  const miss = has ? null : h('p', { class: 'chm', role: 'status' }, !ys.length ? L('Ehhez a réteghez ebben a mentésben még nincs adat.', 'This save has no data for this layer yet.') : S.year < ys[0] ? L(`${S.year}: nincs adat. A réteg első éve: ${ys[0]}.`, `${S.year}: no data. First year of this layer: ${ys[0]}.`) : L(`${S.year}: nincs adat ebben a rétegben.`, `${S.year}: no data in this layer.`), l.id === 'regime' && S.year < historyOf(w).start ? h('button', { type: 'button', class: 'lnk', onclick: () => setLayer('dem') }, L('Váltás a demokráciaindexre', 'Switch to the democracy index')) : null);
  const first = ys.length && l.id !== 'dem' && l.id !== 'regime' && ys[0] > historyOf(w).start ? h('p', { class: 'chn' }, L(`A világévkönyv első éve ebben a mentésben: ${ys[0]}; a korábbi évekről nincs adat.`, `In this save the world yearbook starts in ${ys[0]}; there is no data for earlier years.`)) : null;
  render(S.box, h('div', { class: 'box' }, h('div', { class: 'fr' }, select(l.id, layers().map((x) => [x.id, x.label()]), (v) => { setLayer(v); }, L('Térképréteg', 'Map layer')), nar ? iconBtn(open ? 'up' : 'down', L('Jelmagyarázat', 'Legend'), () => { a.ui['ch.leg'] = !open; drawBox(); }) : null),
    noGlobe(a) || nar ? null : h('div', { class: 'chv' }, seg([['g', L('Földgömb', 'Globe')], ['f', L('Síktérkép', 'Flat map')]], isFlat(a) ? 'f' : 'g', (k) => setFlat(a, k === 'f'), L('Térkép', 'Map'))),
    miss, open && has ? h('div', null, g.keys ? h('div', { class: 'leg sq' }, g.keys.map(([n, c], i) => h('span', { key: i }, dot(c), n, cnt ? h('b', null, String(cnt[i])) : null)), h('span', { key: 'nd' }, dot(rgb(NODATA)), L('nincs adat', 'no data')))
      : h('div', null, h('div', { class: 'grad', style: `background:${gradient(g.scale!.f, g.scale!.div ? -1 : 0, 1)}` }), h('div', { class: 'gl' }, h('span', null, g.scale!.a), g.scale!.m ? h('span', null, g.scale!.m) : null, h('span', null, g.scale!.b)), h('div', { class: 'leg sq' }, h('span', null, dot(rgb(NODATA)), L('nincs adat', 'no data')))),
    nar ? null : h('p', { class: 'chn' }, l.note?.() ?? ''), first) : null));
}
function setFlat(a: App, v: boolean): void { a.ui['ch.flat'] = v; syncFlat(a); painter.repaint(); drawBox(); drawZoom(); }
function drawZoom(): void {
  const a = S.a, nar = narrow(), f = isFlat(a);
  render(S.zoom, h('div', { class: 'hr' }, f || nar ? null : [iconBtn('up', L('Nagyítás', 'Zoom in'), () => a.stage.zoom(0.6)), iconBtn('down', L('Kicsinyítés', 'Zoom out'), () => a.stage.zoom(1.6)), iconBtn('globe', L('Teljes Föld', 'Whole Earth'), () => wholeEarth(a))], nar && !noGlobe(a) ? iconBtn(f ? 'globe' : 'map', f ? L('Földgömb', 'Globe') : L('Síktérkép', 'Flat map'), () => setFlat(a, !f)) : null));
  S.zoom.style.display = f && (!nar || noGlobe(a)) ? 'none' : '';
}
function syncFlat(a: App): void {
  const on = isFlat(a), el = S.hud!; if (!on) { if (S.flat) { S.flat.cv.style.display = 'none'; delete S.flat.cv.dataset.cover; } return; }
  if (!S.flat) { const F = (S.flat = new FlatMap(L('A világ síktérképe a választott évben; az országok listája a Világ lapon', 'Flat map of the world in the chosen year; the list of countries is on the World tab'))); F.onPick = (c) => pick(c); F.onHover = (c, e) => tipOf(c, e); }
  const F = S.flat; F.cv.style.display = ''; F.cv.dataset.cover = ''; if (F.cv.parentElement !== el) el.prepend(F.cv); const cs = getComputedStyle(document.documentElement), v = (k: string, d: string): string => cs.getPropertyValue(k).trim() || d; F.sea = v('--stage', '#07090d'); F.ink = v('--ink', '#fff'); F.line = v('--p1', '#12161d');
  /* a kijelölés a képernyőé, nem a térképé: a rajzvászon egy másik játszma betöltése után is megmarad */ F.select(a.v<string>('ch.c', '') || null);
  const r = el.getBoundingClientRect(); const foot = (S.scrub?.el.offsetHeight ?? 100) + 6, head = narrow() ? 4 : Math.max(10, r.height - foot - r.width * 0.44 - 12); /* széles színpadon a térkép alulra igazodik, a jelmagyarázat fölötte marad */
  if (!F.fit(r.width, r.height, [head, foot])) F.draw();
}
function pick(c: string): void { const a = S.a; if (!a.w?.countries[c]) return; a.ui['ch.c'] = c; S.flat?.select(c); a.stage.globe?.select?.(c); a.ui['tab.chronicle'] = 'world'; if (a.panel === 'closed') a.panel = 'open'; a.redraw(); }
function tipOf(c: string | null, e: PointerEvent): void {
  const a = S.a, w = a.w; if (!c || !w || !w.countries[c]) { hideTip(); return; } const l = layerOf(layerId(a)), v = l.value(w, c, S.year), r = ROW.get(c);
  showTip(e.clientX, e.clientY, `<b>${esc((getLang() === 'en' ? r?.en : r?.hu) ?? c)} · ${S.year}</b><div>${esc(l.label())}<b>${esc(v?.text ?? L('nincs adat', 'no data'))}</b></div>`);
}
/** a színpad eseményei ezen a képernyőn a krónikáé: rámutatásra az adott év értéke, kattintásra az ország adatlapja a Világ lapon */
function wrap(a: App): void {
  if (S.wrapped === a.stage) return; S.wrapped = a.stage; const hov = a.stage.onHover, pk = a.stage.onPick, cid = (u: number, v: number): string | null => { const G = a.stage.globe, i = G?.ready ? G.pick(u, v) : -1; return i < 0 ? null : GEO.regions[i]?.c ?? null; };
  a.stage.onHover = (u, v, e) => { if (!here(a)) { hov(u, v, e); return; } const c = e && e.pointerType !== 'touch' ? cid(u, v) : null; a.stage.gl.style.cursor = c ? 'pointer' : 'grab'; if (e) tipOf(c, e); else hideTip(); };
  a.stage.onPick = (u, v) => { if (!here(a)) { pk(u, v); return; } const c = cid(u, v); if (c) pick(c); };
}
/** A krónika vezérlői a színpad fölött. A keret minden rajzoláskor meghívja; a felépítés csak egyszer történik. */
function mountHud(a: App, el: HTMLElement): void {
  const w = a.w!, H = historyOf(w), fresh = S.hud !== el || !S.scrub; S.a = a; if (S.world !== worldNo(w)) { S.world = worldNo(w); S.model = ''; S.painted = ''; S.year = a.v('ch.y', H.last); painter.stop(); }
  if (fresh) {
    S.scrub?.destroy(); S.hud = el; el.textContent = ''; S.box = document.createElement('div'); S.box.className = 'hl'; S.zoom = document.createElement('div'); S.scrub = new Scrub(model(a), S.year, { onYear: (y, o) => setYear(y, { ...o, from: 'scrub' }), onPlay: (on) => { if (on && a.speed) a.setSpeed(0); if (!on) schedule(0); } });
    el.append(S.box, S.zoom, S.scrub.el); wrap(a); S.painted = ''; if (!noGlobe(a)) wholeEarth(a); new ResizeObserver(() => { if (S.hud === el && el.isConnected && here(a)) { syncFlat(a); drawBox(); drawZoom(); } }).observe(el);
  }
  const key = `${edition(w)}|${H.last}|${w.nation.chron?.length ?? 0}|${w.nation.elections.length}|${getLang()}|${a.v('ch.marks', 'all')}`; if (key !== S.model) { const was = S.year; S.model = key; if (!fresh) S.scrub!.update(model(a)); S.year = S.scrub!.year; a.ui['ch.y'] = S.year; if (was !== S.year) S.painted = ''; }
  syncFlat(a); if (S.painted !== `${edition(w)}|${S.year}|${layerId(a)}|${isFlat(a)}` || !painter.paints) paintYear(420); drawBox(); drawZoom();
}
export const chronHud = (a: App): V => h('div', { class: 'chh', key: 'chr', ref: (e: HTMLElement) => mountHud(a, e) });

// ---------- panel ----------
const ctx = (a: App): Ctx => ({ a, w: a.w!, H: historyOf(a.w!), y: S.year, tab: a.v<string>('tab.chronicle', 'year'), go: (y) => { S.scrub?.pause(); setYear(y); drawPanel(); }, set: (k, v) => { a.ui[k] = v; S.rev++; if (k === 'ch.marks') { S.model = ''; a.redraw(); } if (k === 'ch.c') { S.flat?.select((v as string) || null); a.stage.globe?.select?.((v as string) || null); } drawPanel(); } });
/** `mount`: a keret éppen most illeszti be az elemet (a hivatkozás a beillesztés előtt fut le) */
function drawPanel(mount = false): void {
  const a = S.a, el = S.panel; if (!a?.w || !el || !(mount || el.isConnected) || !here(a)) return; S.at = performance.now();
  const sig = `${revOf(a.w)}|${S.year}|${a.v('tab.chronicle', 'year')}|${getLang()}|${a.theme}|${S.rev}|${a.v('ch.c', '')}|${a.saves.length}`; if (sig === S.drawn) return; S.drawn = sig; render(el, panelBody(ctx(a)));
}
export function chronicle(a: App): Page {
  const w = a.w!, H = historyOf(w); S.a = a; if (S.world !== worldNo(w)) { S.world = worldNo(w); S.model = ''; S.painted = ''; S.year = a.v('ch.y', H.last); painter.stop(); S.drawn = ''; } const tab = a.v<string>('tab.chronicle', 'year');
  return {
    title: L('Világkrónika', 'World chronicle'),
    sub: L(`${H.first}–${H.last}, szimuláció ${ymd(H.startDay).y} óta`, `${H.first}–${H.last}, simulation since ${ymd(H.startDay).y}`),
    tabs: tabs(TABS.map(([id, hu, en]) => [id, L(hu, en)] as [string, string]), tab, (x) => a.set('tab.chronicle', x)),
    body: h('div', { class: 'chp', key: 'chp' + tab, ref: (e: HTMLElement) => { if (S.panel !== e) { S.panel = e; S.drawn = ''; } drawPanel(true); } }),
  };
}
/** a visszajátszás pillanatnyi állapota (ellenőrzéshez) */
export const chronState = (): { year: number; paints: number; playing: boolean } => ({ year: S.year, paints: painter.paints, playing: !!S.scrub?.playing });
