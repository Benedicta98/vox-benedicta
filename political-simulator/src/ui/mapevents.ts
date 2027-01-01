/**
 * A világ eseményei a térképen: a közös eseményfolyam (world/mapfeed.ts és a térképmodulok) szűrése, jelei a földgömbön és a síktérképen, a kezelő, az eseménykártya
 * és ugyanannak a listának a panelen olvasható, billentyűzettel bejárható változata. Csak a Világ képernyőn látszik. A világállapotot csak olvassa.
 */
import '../maplayers/us-module.ts';
import type { App, ScreenId } from '../app/app.ts';
import { calm } from '../app/motion.ts';
import { fmtDate } from '../core/calendar.ts';
import { arcPoint } from '../globe/arcs.ts';
import { many } from '../i18n/plural.ts';
import { getLang, L } from '../i18n/ui.ts';
import { townName } from '../local/gov.ts';
import { anchorOf, areaOf, CAT_DEF, catName, catsOf, drawMarks, type Hit, hitAt, type Mark, marksOf, rgb, shapePath, terrOf, topOf } from '../maplayers/marks.ts';
import { allMapEvents, type MapTarget, mapTargets } from '../maplayers/registry.ts';
import { FlatMap } from '../maplayers/flat.ts';
import { ring } from '../geo/topology.ts';
import { GEO, ROW } from '../world/data.ts';
import { MAP_CATS, type MapCat, type MapEvent, newsOf, type Place } from '../world/mapfeed.ts';
import type { World } from '../world/types.ts';
import { esc, hideTip, showTip } from './charts.ts';
import { flyTo, THEMES } from './globeview.ts';
import { prov, provWord } from './blocks.ts';
import { isNarrow } from './layout.ts';
import { btn, empty, icon, iconBtn, note, seg } from './kit.ts';
import { firstOf, refocus } from './refocus.ts';
import { type Child, h, type V } from './vdom.ts';

/** a rétegen egyszerre látható események: a kisebb színpadon kevesebb */
const capOf = (): number => (isNarrow() ? 14 : innerWidth < 1200 ? 30 : 42);
const PERIODS = [30, 90, 365] as const;
interface State { w: World | null; sig: string; at: number; last: number; all: MapEvent[]; list: MapEvent[]; /** a mostani távolságnak megfelelő készlet: közelről a pontos helyek, messziről országonként összevonva */ marks: Mark[]; near: Mark[]; far: Mark[]; /** a jelekből kimaradó események száma közelről és messziről */ more: [number, number]; hits: Hit[]; over: string | null; targets: MapTarget[]; tbox: { x: number; y: number; w: number; h: number; t: MapTarget }[]; drawn: boolean; after: MapEvent | null; flat: FlatMap | null; host: HTMLElement | null; fsig: string }
const S: State = { w: null, sig: '', at: 0, last: -1, all: [], list: [], marks: [], near: [], far: [], more: [0, 0], hits: [], over: null, targets: [], tbox: [], drawn: false, after: null, flat: null, host: null, fsig: '' };

export const layerOn = (a: App): boolean => a.settings.mapEvents ?? !isNarrow();
const here = (a: App): boolean => !!a.w && a.screen === 'world' && a.stage.place !== 'tv';
const period = (a: App): number => a.v<number>('mev.p', 90);
const hidden = (a: App): MapCat[] => a.v<MapCat[]>('mev.off', []);
const sel = (a: App): MapEvent | undefined => { const id = a.v<string>('mev.id', ''); return id ? S.list.find((e) => e.id === id) : undefined; };
const markOf = (e: MapEvent): Mark | undefined => S.marks.find((m) => m.items.some((x) => x.id === e.id));
const no3d = (a: App): boolean => !!a.stage.failed || a.stage.quality === 'off';

/** ország neve a felület nyelvén */
const country = (id: string): string => { const r = ROW.get(id); return (getLang() === 'en' ? r?.en : r?.hu) ?? id; };
/** hely neve, a bejegyzés részletességével */
export function placeText(w: World, p: Place): string {
  const c = country;
  return p.k === 'country' ? c(p.c) : p.k === 'region' ? `${w.nation.regions.find((r) => r.id === p.r)?.name ?? p.r}` : p.k === 'town' ? townName(p.key) : p.k === 'state' ? `${GEO.regions.find((g) => g.id === 'US-' + p.st)?.n ?? c(terrOf(p.st) ?? p.st)}, ${c('USA')}` : p.k === 'pair' ? `${c(p.a)} – ${c(p.b)}` : p.k === 'group' ? p.c.map(c).join(', ') : c('USA');
}
const dateOf = (d: number): string => fmtDate(d, getLang(), true);

// ---------- a látható készlet ----------
const setArcs = (a: App, isNew: (m: Mark) => boolean = () => false): void => a.stage.globe.setArcs(S.marks.filter((m) => m.arc).map((m) => ({ a: m.arc![0], b: m.arc![1], color: rgb(CAT_DEF[catsOf(m)[0]].color), alpha: 0.95 - 0.5 * m.age, width: 1.5 + 1.3 * m.w, fresh: !calm() && isNew(m) })));
/** Közelről a pontos helyek, messziről az országonkénti jelek látszanak; a síktérkép mindig országonkénti. Igaz, ha a készlet váltott. */
function range(a: App): boolean { const G = a.stage.globe, v = !no3d(a) && G?.ready && G.view.dist < 1.6 ? S.near : S.far; if (v === S.marks) return false; S.marks = v; return true; }
/** Az események és jelek frissítése, ha változott a nap, az időszak vagy a szűrő. Futó idő mellett legfeljebb néhányszor másodpercenként. */
export function syncMapEvents(a: App): void {
  const w = a.w, G = a.stage?.globe, on = here(a) && layerOn(a); if (!on || !w) { if (S.drawn) { S.drawn = false; S.sig = ''; S.marks = S.near = S.far = []; S.hits = []; S.targets = []; S.tbox = []; S.over = null; if (G?.ready) G.setArcs([]); } if (!w) S.w = null; return; }
  const P = period(a), off = hidden(a), cap = capOf(), sig = `${w.day}|${P}|${off.join()}|${cap}|${getLang()}`, now = performance.now(); if (S.w === w && S.drawn && (sig === S.sig || (a.speed > 0 && now - S.at < 700))) return;
  const fresh = S.w === w && S.drawn && w.day > S.last ? S.last : Infinity; S.w = w; S.sig = sig; S.at = now; S.drawn = true; S.last = w.day;
  S.all = allMapEvents(w, w.day - P, w.day); S.list = off.length ? S.all.filter((e) => !off.includes(e.cat)) : S.all; const q = marksOf(topOf(S.list, w.day, P, cap, cap * 0.7), w.day, P), f = marksOf(topOf(S.list, w.day, P, cap, cap / 4), w.day, P, true); S.near = q.marks; S.far = f.marks; S.more = [S.list.length - q.shown, S.list.length - f.shown]; range(a); S.targets = mapTargets(w);
  if (S.flat && no3d(a)) { S.fsig = ''; return; } if (!G?.ready) return;
  const isNew = (m: Mark): boolean => m.items.some((e) => e.day > fresh); let n = 0;
  setArcs(a, isNew);
  if (!calm() && a.stage.tier > 0) for (const m of S.marks) if (m.at && isNew(m) && n++ < 8) G.pulse(m.at[0], m.at[1], rgb(CAT_DEF[catsOf(m)[0]].color), 0.7 + 0.6 * m.w);
  for (const e of S.list) if (e.day > fresh && e.turn && e.place.k === 'country' && markOf(e)) G.flash(e.place.c, rgb(CAT_DEF[e.cat].color));
}

// ---------- rajz ----------
/** Jelek a földgömb feliratvásznán. A lefoglalt helyekre a feliratok nem kerülnek (`take`). */
export function paintMarks(a: App, x: CanvasRenderingContext2D, W: number, H: number, px: number, take: (X: number, Y: number, w: number, h: number) => boolean): void {
  if (!S.drawn || !here(a)) { S.hits = []; S.tbox = []; return; } const G = a.stage.globe, alt = G.view.dist - 1, at = (p: [number, number]): [number, number, boolean] => { const [u, v, ok] = G.project(p[0], p[1]); return [u * W, v * H, ok]; };
  // az „Odarepülés” végén a határ csak akkor villan fel, ha még mindig az az esemény van nyitva: közben választott másik esemény, becsukott kártya vagy másik játszma mellett nem lenne, ami megmagyarázza
  if (S.after && !G.moving) { const e = S.after; S.after = null; if (e.place.k === 'country' && sel(a)?.id === e.id) G.flash(e.place.c, rgb(CAT_DEF[e.cat].color)); }
  if (range(a)) { setArcs(a); a.redraw(); } const e = sel(a), on = S.over ?? (e ? markOf(e)?.key : null) ?? null;
  for (const m of S.marks) if (m.at) { const g = [...new Set(m.items.flatMap((e) => areaOf(e.place)))]; if (g.length && at(m.at)[2] && alt < 0.6) area(x, g, at, CAT_DEF[catsOf(m)[0]].color, px, m.key === on); }
  S.hits = drawMarks(x, S.marks, at, { px, size: isNarrow() ? 0.9 : 1, rise: alt < 1.6 ? 19 : 12, on, mid: (m) => { const [u, v, ok] = G.lift(arcPoint(m.arc![0], m.arc![1], 0.5)); return [u * W, v * H, ok]; } }); for (const q of S.hits) take(q.x, q.y, q.w, q.h);
  S.tbox = alt < 1.7 ? drawTargets(x, at, px) : []; for (const q of S.tbox) take(q.x, q.y, q.w, q.h);
}
/** Régió vagy tagállam, amelyre a bejegyzés vonatkozik: halvány kitöltés és szaggatott körvonal. */
function area(x: CanvasRenderingContext2D, l: ReturnType<typeof areaOf>, at: (p: [number, number]) => [number, number, boolean], color: string, px: number, on: boolean): void {
  x.beginPath(); for (const g of l) for (const p of g.a) for (const r0 of p) { const r = ring(r0), s = Math.max(1, Math.floor(r.length / 2 / 400)); for (let i = 0; i < r.length; i += 2 * s) { const [X, Y] = at([r[i], r[i + 1]]); if (i) x.lineTo(X, Y); else x.moveTo(X, Y); } x.closePath(); }
  x.globalAlpha = on ? 0.34 : 0.2; x.fillStyle = color; x.fill('evenodd'); x.globalAlpha = 1; x.strokeStyle = color; x.lineWidth = (on ? 2 : 1.3) * px; x.setLineDash([5 * px, 4 * px]); x.stroke(); x.setLineDash([]);
}
/** állandó úti célok (például a fiktív település): üres négyzet, név és jelvény */
function drawTargets(x: CanvasRenderingContext2D, at: (p: [number, number]) => [number, number, boolean], px: number): State['tbox'] {
  const o: State['tbox'] = []; for (const t of S.targets) {
    const p = anchorOf(t.place); if (!p) continue; const [X, Y, ok] = at(p); if (!ok) continue; const f = `640 ${12.5 * px}px Archivo, sans-serif`, g = `600 ${10.5 * px}px Archivo, sans-serif`; x.font = f; const w = x.measureText(t.label).width; x.font = g; const b = t.badge ? x.measureText(t.badge).width + 10 * px : 0;
    x.strokeStyle = '#fff'; x.lineWidth = 1.8 * px; x.fillStyle = 'rgba(9,12,18,.9)'; x.fillRect(X - 4.5 * px, Y - 4.5 * px, 9 * px, 9 * px); x.strokeRect(X - 4.5 * px, Y - 4.5 * px, 9 * px, 9 * px); const tw = w + b + 20 * px, x0 = X + 9 * px; x.fillRect(x0, Y - 10 * px, tw, 20 * px);
    x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = f; x.fillText(t.label, x0 + 6 * px, Y + 0.5 * px); if (t.badge) { x.font = g; x.setLineDash([3 * px, 2 * px]); x.lineWidth = px; x.strokeRect(x0 + w + 11 * px, Y - 7 * px, b, 14 * px); x.setLineDash([]); x.fillText(t.badge, x0 + w + 16 * px, Y + 0.5 * px); }
    o.push({ x: X + tw / 2, y: Y, w: tw + 18 * px, h: 24 * px, t });
  } return o;
}

// ---------- rámutatás, kattintás ----------
const ratio = (a: App): number => { const o = a.stage.ov; return o.width / Math.max(1, o.clientWidth); };
function tipHtml(w: World, m: Mark): string { const l = m.items.slice(0, 3); return l.map((e) => `<b>${esc(e.title)}</b><span class="mtip">${esc(dateOf(e.day))} · ${esc(placeText(w, e.place))} · ${esc(provWord('sim'))}</span>`).join('') + (m.items.length > 3 ? `<span class="mtip">+${m.items.length - 3} ${L('további', 'more')}</span>` : ''); }
/** közös rámutatás; igaz, ha jel vagy úti cél van a mutató alatt (a térkép alatta lévő országa ekkor nem szól) */
function pointed(a: App, X: number, Y: number, k: number, e: PointerEvent | null): boolean {
  const t = e && S.tbox.find((b) => Math.abs(b.x - X) < b.w / 2 && Math.abs(b.y - Y) < b.h / 2), m = e && !t ? hitAt(S.hits, X, Y, 2 * k) : null, key = m?.key ?? null; if (key !== S.over) { S.over = key; if (a.stage.globe) a.stage.globe.dirty = true; S.flat?.draw(); }
  if (!e || (!m && !t)) return false; showTip(e.clientX, e.clientY, t ? `<b>${esc(t.t.label)}${t.t.badge ? ` (${esc(t.t.badge)})` : ''}</b><span class="mtip">${esc(t.t.note ?? '')}</span>` : tipHtml(a.w!, m!)); return true;
}
export function markHover(a: App, u: number, v: number, e: PointerEvent | null): boolean {
  if (!S.drawn) return false; const o = a.stage.ov; if (!pointed(a, u * o.width, v * o.height, ratio(a), e?.pointerType === 'touch' ? null : e)) return false; a.stage.globe.hover(-1, false); a.stage.gl.style.cursor = 'pointer'; return true;
}
function clicked(a: App, X: number, Y: number, k: number): boolean {
  const t = S.tbox.find((b) => Math.abs(b.x - X) < b.w / 2 && Math.abs(b.y - Y) < b.h / 2); if (t) { hideTip(); const q = t.t.open; if (q) a.go(q[0] as ScreenId, q[1]); return true; }
  const m = hitAt(S.hits, X, Y, (isNarrow() ? 12 : 3) * k); if (!m) { if (a.v('mev.id', '')) { a.ui['mev.id'] = ''; a.redraw(); } return false; } hideTip(); S.over = null; open(a, m.items[0]); return true;
}
export function markPick(a: App, u: number, v: number): boolean { if (!S.drawn || !here(a)) return false; const o = a.stage.ov; if (!clicked(a, u * o.width, v * o.height, ratio(a))) return false; a.ui.oevk = ''; return true; }

/** Keskeny képernyőn, nyitott panelnél a kártya a panel listájában nyílik ki, hogy ne takarja el a kis színpadot. */
const inline = (a: App): boolean => isNarrow() && a.panel !== 'closed';
function open(a: App, e: MapEvent): void { a.ui['mev.id'] = e.id; if (inline(a)) { a.ui.sel = ''; a.ui['tab.world'] = 'ev'; a.ui['mev.show'] = true; } if (a.stage.globe) a.stage.globe.dirty = true; a.redraw(); }
/** A kamera az esemény helyére megy; a távolság a hely részletességéhez igazodik. */
export function flyToPlace(a: App, p: Place): void {
  const G = a.stage.globe; if (!G?.ready) return; if (p.k === 'country') { flyTo(a, p.c); return; } if (p.k === 'group') { flyTo(a, p.c[0]); return; }
  if (p.k === 'pair') { const A = anchorOf({ k: 'country', c: p.a }), B = anchorOf({ k: 'country', c: p.b }); if (!A || !B) return; const m = arcPoint(A, B, 0.5), l = Math.hypot(...m), d = Math.hypot(...arcPoint(A, B, 0).map((x, i) => x - arcPoint(A, B, 1)[i])); G.fly((Math.atan2(m[0], m[2]) * 180) / Math.PI, (Math.asin(m[1] / l) * 180) / Math.PI, 1 + Math.max(0.35, Math.min(2.3, d * 2.1))); return; }
  const c = anchorOf(p); if (c) G.fly(c[0], c[1], p.k === 'state' ? 1.3 : p.k === 'region' ? 1.11 : 1.07);
}

// ---------- felületi elemek ----------
const ico = (c: MapCat, size = 20): V => h('svg', { viewBox: '0 0 24 24', width: size, height: size, class: 'mic', 'aria-hidden': 'true' }, h('path', { d: shapePath(c), fill: '#0b0f16', stroke: CAT_DEF[c].color, 'stroke-width': 2, 'stroke-linejoin': 'round' }), h('path', { d: CAT_DEF[c].d, transform: 'translate(3 3.4) scale(.75)', fill: 'none', stroke: '#f4f6fa', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
/** az esemény sora a listában; ha a lista nincs nyitva, a térképi réteg gombja, amelyről a kártya billentyűzettel elérhető */
const rowOf = (id: string): HTMLElement | null => document.querySelector<HTMLElement>(`.mlist [data-e="${CSS.escape(id)}"]`) ?? firstOf('.mev .btn');
const setOn = (a: App, v: boolean): void => { a.settings.mapEvents = v; a.saveSettings(); syncMapEvents(a); };
const openList = (a: App): void => { a.ui.sel = ''; a.ui['mev.open'] = false; if (a.panel === 'closed') a.panel = 'open'; a.set('tab.world', 'ev'); refocus(() => firstOf('.mlist .li', '.mev .btn')); };
/** időszak és csoportok: ugyanaz a szűrő a térkép fölött és a panelen */
function filters(a: App): Child {
  const off = hidden(a), n = new Map<MapCat, number>(); for (const e of S.all) n.set(e.cat, (n.get(e.cat) ?? 0) + 1);
  return [seg(PERIODS.map((p): [number, string] => [p, L(`${p} nap`, `${p} days`)]), period(a), (p) => a.set('mev.p', p), L('Időszak', 'Period')),
    h('div', { class: 'mcats', role: 'group', 'aria-label': L('Eseménycsoportok', 'Event categories') }, MAP_CATS.map((c) => h('button', { key: c, type: 'button', class: `mcat${off.includes(c) ? '' : ' on'}`, 'aria-pressed': off.includes(c) ? 'false' : 'true', onclick: () => a.set('mev.off', off.includes(c) ? off.filter((x) => x !== c) : [...off, c]) }, ico(c), h('span', null, catName(c)), h('i', null, n.get(c) ?? 0))))];
}
/** A térkép fölötti kezelő: be- és kikapcsolás, szűrő, a ki nem férő események száma. */
export function mapEventsBox(a: App): Child {
  if (!here(a)) return null; syncMapEvents(a); const on = layerOn(a), op = a.v('mev.open', false) && !isNarrow(), more = S.more[S.marks === S.near ? 0 : 1];
  return h('div', { class: 'box mev', key: 'mev' }, h('div', { class: 'mevh' }, h('button', { type: 'button', class: `btn sm${on ? ' on' : ''}`, 'aria-pressed': on ? 'true' : 'false', 'aria-label': L('Események a térképen', 'Events on the map'), title: L('Eseményjelek a térképen be vagy ki', 'Show or hide event marks on the map'), onclick: () => setOn(a, !on) }, icon('chron', 16), h('span', null, L('Események', 'Events')), on ? h('i', { class: 'mn' }, S.list.length) : null),
    on && !isNarrow() ? iconBtn('gear', L('Események szűrése', 'Filter events'), () => a.set('mev.open', !op), op) : null, on && (more > 0 || isNarrow()) ? h('button', { type: 'button', class: 'lnk', onclick: () => openList(a) }, more > 0 ? L(`+${more} további`, `+${more} more`) : L('Lista', 'List')) : null),
    on && op ? h('div', { class: 'mevf' }, filters(a), h('p', { class: 'note' }, L('Az országot érintő esemény jele a fővárosnál áll, és az egész országra szól; a régiót színezés mutatja. A szaggatott ív két ország ügye. Minden esemény a szimulációból való.', 'The mark of a country-wide event stands at the capital and covers the whole country; a region is tinted. A dashed arc links two countries. Every event comes from the simulation.')), btn(L('Események listája', 'List of events'), () => openList(a), { small: true })) : null);
}
/** az esemény részletei: cím, dátum, hely, a hír szövege, műveletek */
function detail(a: App, e: MapEvent): Child {
  const w = a.w!, x = newsOf(w, e), p = e.place, c = p.k === 'country' || p.k === 'region' ? p.c : p.k === 'state' ? 'USA' : p.k === 'town' ? 'HUN' : null, cs = p.k === 'pair' ? [p.a, p.b] : p.k === 'group' ? p.c.slice(0, 4) : c ? [c] : [], rd = a.v('mev.read', '') === e.id;
  const go = (id: string): void => { a.ui.sel = id; a.ui['mev.id'] = ''; if (a.panel === 'closed') a.panel = 'open'; a.stage.globe?.select(id); S.flat?.select(id); a.redraw(); refocus(() => firstOf('#panel .pb')); };
  return [p.k === 'region' || p.k === 'state' ? h('p', { class: 'note' }, L('A bejegyzés a terület egészére szól; pontosabb helyet a szimuláció nem tárol.', 'The record covers the whole area; the simulation stores no finer location.')) : null, rd && x ? h('p', { class: 'mbody' }, x.body) : null,
    h('div', { class: 'acts' }, x ? btn(rd ? L('A hír becsukása', 'Hide the news') : L('A hír szövege', 'Read the news'), () => a.set('mev.read', rd ? '' : e.id), { small: true }) : null, no3d(a) ? null : btn(L('Odarepülés', 'Fly there'), () => { if (e.turn) S.after = e; flyToPlace(a, p); }, { small: true }), cs.map((id) => btn(L(`${country(id)} adatlapja`, `${country(id)}: country page`), () => go(id), { small: true, kind: 'ghost', key: id })))];
}
const head = (w: World, e: MapEvent): Child => h('small', { class: 'mmeta' }, `${dateOf(e.day)} · ${placeText(w, e.place)} `, prov('sim'));
/** Az eseménykártya a színpadon; több esemény esetén lapozható. */
export function mapEventCard(a: App): Child {
  if (!here(a) || !layerOn(a) || inline(a) || (a.paused && innerWidth < 1280)) return null; const e = sel(a); if (!e) return null; const l = markOf(e)?.items ?? [e], i = Math.max(0, l.findIndex((x) => x.id === e.id)), step = (d: number): void => a.set('mev.id', l[(i + d + l.length) % l.length].id), close = (): void => { a.set('mev.id', ''); if (a.stage.globe) a.stage.globe.dirty = true; refocus(() => rowOf(e.id)); };
  return h('div', { class: 'mcard', key: 'mcard', role: 'region', 'aria-label': L('Esemény', 'Event'), onkeydown: (q: KeyboardEvent) => { if (q.key === 'Escape') close(); } }, h('div', { class: 'mch' }, ico(e.cat, 22), h('span', null, catName(e.cat)), l.length > 1 ? h('span', { class: 'mpg' }, iconBtn('left', L('Előző esemény itt', 'Previous event here'), () => step(-1)), `${i + 1}/${l.length}`, iconBtn('right', L('Következő esemény itt', 'Next event here'), () => step(1))) : null, iconBtn('x', L('Bezárás', 'Close'), close)), h('h4', null, e.title), head(a.w!, e), detail(a, e));
}
/** „Események” lap a Világ panelen: a térképi réteg teljes, billentyűzettel bejárható listája. */
export function eventsTab(a: App): Child {
  const w = a.w!, on = layerOn(a); if (!on || !S.drawn) { S.all = allMapEvents(w, w.day - period(a), w.day); S.list = S.all.filter((e) => !hidden(a).includes(e.cat)); } const n = a.v('mev.n', 60), cur = a.v<string>('mev.id', ''), at = S.list.findIndex((e) => e.id === cur), top = Math.max(n, at + 1);
  return [h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: on, onchange: () => setOn(a, !on) }), h('span', null, L('Események a térképen', 'Events on the map'), h('small', null, L('A lista a réteg nélkül is teljes.', 'The list is complete without the layer, too.')))), h('div', { class: 'mevf' }, filters(a)),
    h('h3', { class: 'mlh' }, L('Események listája', 'List of events'), h('small', null, `${S.list.length}`)), S.list.length ? h('div', { class: 'list mlist' }, S.list.slice(0, top).map((e) => { const o = e.id === cur; return h('div', { key: e.id, class: `mli${o ? ' on' : ''}`, ref: o && a.v('mev.show', false) ? (q: HTMLElement) => { a.ui['mev.show'] = false; requestAnimationFrame(() => q.scrollIntoView({ block: 'nearest' })); } : undefined },
      h('button', { type: 'button', class: 'li', 'data-e': e.id, 'aria-expanded': o ? 'true' : 'false', onclick: () => { a.ui['mev.id'] = o ? '' : e.id; if (!o && on) flyToPlace(a, e.place); if (a.stage.globe) a.stage.globe.dirty = true; a.redraw(); } }, ico(e.cat, 24), h('span', { class: 'm' }, h('b', null, e.title), h('small', null, `${dateOf(e.day)} · ${placeText(w, e.place)} · ${catName(e.cat)}`))), o && (inline(a) || !on) ? h('div', { class: 'mld' }, head(w, e), detail(a, e)) : null); })) : empty(L('Ebben az időszakban nincs a szűrőnek megfelelő esemény.', 'No event in this period matches the filter.')),
    S.list.length > top ? btn(L(`További ${S.list.length - top} esemény`, `${S.list.length - top} more ${many(S.list.length - top, 'event')}`), () => { a.set('mev.n', top + 60); const next = S.list[top].id; refocus(() => rowOf(next)); }, { small: true }) : null, note(L('Az események a motor naplóiból, híreiből és krónikáiból valók, a saját címükkel. Ami a naplókból már kiesett, itt sem szerepel.', 'The events come from the engine’s logs, news and chronicles, under their own titles. What the logs no longer hold is absent here, too.'))];
}

// ---------- síktérkép kikapcsolt 3D mellett ----------
/** A Világ képernyő színpada 3D nélkül: a választott téma síktérképen, ugyanazokkal az eseményjelekkel. */
export function worldFlat(a: App, box: () => Child): Child {
  if (!a.w || a.screen !== 'world') return null; return [h('div', { class: 'mflat', key: 'mflat', ref: (e: HTMLElement) => { S.host = e; mount(a); } }), box()];
}
function mount(a: App): void {
  const w = a.w, e = S.host; if (!w || !e) return;
  if (!S.flat) {
    const F = (S.flat = new FlatMap(L('A világ síktérképe az eseményekkel; ugyanezek listája a Világ panel Események lapján', 'Flat map of the world with events; the same list is on the Events tab of the World panel')));
    F.before = (X, Y, q, click) => { const b = a.stage.ov ? F.ratio : 1; return click ? clicked(a, X * b, Y * b, b) : pointed(a, X * b, Y * b, b, q as PointerEvent); };
    F.over = (c, at, px) => { S.hits = []; S.tbox = []; if (!S.drawn) return; const E = sel(a), on = S.over ?? (E ? markOf(E)?.key : null) ?? null, mid = (m: Mark): [number, number, boolean] => { const A = at(m.arc![0]), B = at(m.arc![1]), d = Math.hypot(A[0] - B[0], A[1] - B[1]); return [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 0.16 * d, true]; };
      for (const m of S.marks) if (m.arc) { const A = at(m.arc[0]), B = at(m.arc[1]), M = mid(m); c.globalAlpha = 0.95 - 0.5 * m.age; c.strokeStyle = CAT_DEF[catsOf(m)[0]].color; c.lineWidth = (1.3 + m.w) * px; c.setLineDash([6 * px, 4 * px]); c.beginPath(); c.moveTo(A[0], A[1]); c.quadraticCurveTo(M[0], 2 * M[1] - (A[1] + B[1]) / 2, B[0], B[1]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
      S.hits = drawMarks(c, S.marks, at, { px, size: isNarrow() ? 0.72 : 0.82, rise: 5, on, mid }); S.tbox = drawTargets(c, at, px); };
    F.onHover = (c, q) => { if (!c) { hideTip(); return; } const t = THEMES.find((x) => x.id === a.v<string>('theme', 'relief')); showTip(q.clientX, q.clientY, `<b>${esc(country(c))}</b>${t?.val ? `<div>${esc(t.name)}<b>${esc(t.val(c, a.w!))}</b></div>` : ''}`); };
    F.onPick = (c) => { if (!a.w?.countries[c]) return; a.ui.sel = c; F.select(c); a.redraw(); };
  }
  const F = S.flat; if (F.cv.parentElement !== e) e.prepend(F.cv); const cs = getComputedStyle(document.documentElement), v = (k: string, d: string): string => cs.getPropertyValue(k).trim() || d, th = a.v<string>('theme', 'relief'), sig = `${a.theme}|${th}|${Math.floor(w.day / 28)}|${w.id}|${S.sig}|${a.v('mev.id', '')}|${S.drawn}`;
  F.sea = v('--stage', '#07090d'); F.ink = v('--ink', '#fff'); F.line = v('--p1', '#12161d'); F.select(a.v<string>('sel', '') || null); const big = F.fit(e.clientWidth, e.clientHeight, [isNarrow() ? 8 : 20, 34]);
  if (sig !== S.fsig || big) { S.fsig = sig; const t = THEMES.find((x) => x.id === th) ?? THEMES[0]; F.paint((c) => t.color(c, w) ?? (a.theme === 'light' ? [176, 184, 194] : [58, 66, 78])); }
}
