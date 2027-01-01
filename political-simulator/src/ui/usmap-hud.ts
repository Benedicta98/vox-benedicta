/**
 * Az amerikai térkép illesztése az alkalmazáshoz: állapot (`ui['us.map']`), a vászon beállítása, a lebegő vezérlők, a jelmagyarázat és a réteg táblázata. A képernyők csak ebből a fájlból importálnak
 * (leírás: U/spec/w5-map-api.md). Minden érték a view.ts rétegeiből jön; a térkép csak akkor látszik, ha a világban fut a részletes modell.
 */
import type { App } from '../app/app.ts';
import type { World } from '../world/types.ts';
import { num } from '../i18n/hungarian.ts';
import { L } from '../i18n/ui.ts';
import { type PlanSel, LV_HU, federalPolicy, hasView, homeCounty, layer, mapShapes, metrics, nameT, parties, placePoints, presYears, stateName, unitRef, unitsAt, type Layer, type PlacePoints, type UnitRef } from '../usa/view.ts';
import { geoBounds, pieceAt } from '../usa/data.ts';
import { links } from '../usa/fiction-view.ts';
import { esc, hideTip, showTip } from './charts.ts';
import { btn, icon, iconBtn, select, seg } from './kit.ts';
import { isNarrow, scaleType } from './layout.ts';
import { sealNote, sealText, usSealed } from './sealed.ts';
import { type Child, h, type V } from './vdom.ts';
import { UsMap, type Hit, type Scene } from './usmap.ts';
import * as C from './usmap-core.ts';
import type { MapLv, MapState, Paint, Theme } from './usmap-core.ts';

export type { MapLv, MapState } from './usmap-core.ts';
/** A térkép saját stílusa; csak a felület meglévő változóit használja. A `mountUsMap` illeszti be. */
const CSS = `.hl:has(.usm){max-width:min(366px,calc(100% - 28px))}.usm{width:366px;max-width:100%;isolation:isolate}.usm .bc{display:flex;flex-wrap:wrap;align-items:center;gap:0 2px;margin:-3px -4px 5px;font-size:13px}.usm .bc button{padding:4px 5px;border-radius:5px;color:var(--dim);max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.usm .bc button:hover{background:var(--p3);color:var(--ink)}.usm .bc button[aria-current]{color:var(--ink);font-weight:640}.usm .bc .ico{color:var(--faint);flex:none}
.usm .seg{display:flex;margin-bottom:7px}.usm .seg button{flex:1 1 auto;padding-left:5px;padding-right:5px;text-align:center;font-size:12px;white-space:nowrap}.usm .fr{gap:6px;flex-wrap:wrap}.usm .selw{flex:1 1 130px}
.uml{display:grid;grid-template-columns:auto 1fr auto;gap:2px 8px;margin:8px 0 0;font-size:12.5px;color:var(--dim);line-height:1.35}.uml>div{display:contents}.uml b{font-weight:560;text-align:right;color:var(--ink);font-variant-numeric:tabular-nums}.uml .sws{display:inline-flex;gap:2px;align-items:center;height:17px}.uml .all{grid-column:1/-1}
.usw{display:inline-block;width:14px;height:12px;border-radius:2px;flex:none;vertical-align:-1px;background:var(--c)}.usw.stripe{background:repeating-linear-gradient(135deg,var(--c) 0 2.5px,transparent 2.5px 5px);box-shadow:inset 0 0 0 1px var(--c)}.usw.mirror{background:repeating-linear-gradient(45deg,var(--c) 0 2.5px,transparent 2.5px 5px);box-shadow:inset 0 0 0 1px var(--c)}.usw.void{background:repeating-linear-gradient(135deg,var(--c) 0 1px,transparent 1px 5px);box-shadow:inset 0 0 0 1px var(--c)}.usw.dots{background:radial-gradient(var(--c) 1.3px,transparent 1.6px) 0 0/5px 5px;box-shadow:inset 0 0 0 1px var(--c)}
.usm .st{all:unset;display:block;font-size:12px;color:var(--dim);margin-top:7px}.usm .st b{color:var(--ink);font-weight:600}.usm details{font-size:12px;color:var(--dim);margin-top:4px}.usm details p{margin:3px 0 0}.usm summary{cursor:pointer;padding:2px 0}.usm .idl b{display:block;font-size:13px;font-weight:600;line-height:1.25}.usm .idl small{display:block;font-size:12px;color:var(--dim);line-height:1.35}.usm .idl small b{display:inline;font-size:12px;color:var(--ink)}.usm .idl .lg{display:flex;flex-wrap:wrap;gap:0 9px}.usm .idl .lg .usw{width:11px;height:10px}.usm .psz span{display:inline-flex;align-items:center;gap:4px;margin-right:9px}.usm .psz i{display:inline-block;border-radius:50%;background:var(--faint);flex:none}.usm .hint{all:unset;display:block;font-size:12.5px;margin-top:7px;color:var(--ink)}
.usc{position:absolute;left:14px;bottom:44px;max-width:min(340px,calc(100% - 28px));min-width:200px}.usc.side{left:394px;top:14px;bottom:auto;min-width:180px;max-width:calc(100% - 460px)}.usc b{display:block;font-weight:640}.usc small{display:block;color:var(--dim);font-size:12.5px;line-height:1.4}.usc small.v{color:var(--ink);font-size:13px}.usc .acts{margin-top:7px;display:flex;gap:6px}
.umt{width:100%;border-collapse:collapse;font-size:13px}.umt th{font-weight:560;color:var(--dim);text-align:left;border-bottom:1px solid var(--ln2);padding:4px 6px 4px 0;position:static}.umt th button{font-weight:inherit;padding:4px 0}.umt td{border-bottom:1px solid var(--ln);padding:5px 6px 5px 0;vertical-align:top;text-align:left}.umt td:nth-child(2){font-variant-numeric:tabular-nums}.umt td,.umt th{white-space:normal}.umt td:last-child{color:var(--dim)}.umt tr.on td{background:var(--p3)}.umt td button{font-weight:560;text-align:left}.umt td button:hover{text-decoration:underline}.umt small{display:block;color:var(--dim)}
@media (max-width:760px),(max-aspect-ratio:9/10),(max-height:560px){.hl:has(.usm){max-width:calc(100% - 66px)}.usm .seg{flex-wrap:wrap}.usm{width:auto;min-width:min(250px,100%)}.usm .bc{margin:0;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;font-size:13px}.usm .bc button{min-height:40px;max-width:150px;padding:4px 7px;flex:none}.usm .bc .ib{min-width:40px;color:var(--ink);position:sticky;left:0;z-index:1;background:var(--p1)}.usm .bc .ib.on{background:var(--on);color:var(--on-ink)}.usm .seg button{min-height:40px;font-size:12px;padding-left:5px;padding-right:5px}.usm select{min-height:40px}.usm .selw:after{top:16px}.usm .more{max-height:min(46vh,calc(var(--ush,600px) - 130px));overflow:auto}.usi{position:absolute;left:8px;right:8px;bottom:4px;padding:3px 8px}#hud:has(.tick) .usi{bottom:43px}.usi .idl b{display:inline;font-size:12px}.usi .idl small{display:block;font-size:12px;color:var(--dim);line-height:1.35}.usi .idl .lg{display:flex;flex-wrap:wrap;gap:0 9px;max-height:calc(16.5px*var(--ts,1));overflow:hidden}.usi .idl .usw{width:11px;height:10px}.usc{left:8px;right:8px;bottom:44px;max-width:none;padding:7px 9px}.usc .acts .btn{min-height:40px}.uhr .ib{width:40px;height:40px}.umt td button,.umt th button{min-height:40px}.usm summary{line-height:40px;padding:0}}
`;

// ================================================================ állapot
interface Live { m: UsMap | null; w: World | null; l: Layer | null; id: string; t: number; wait: boolean; old: string; paint: Paint | null; pth: Theme | null; pl: Layer | null; pts: readonly number[]; ptsId: string; ptsS: unknown; fills: readonly C.Fill[]; fillsOf: unknown; pf: readonly C.Fill[] | null; pfOf: unknown; far: boolean; /** a világ, amelyre a nézet utoljára illeszkedett */ fitW: World | null; /** a megnyitott körzet és az a téglalap, amelyre a nézet illesztve van */ area: string; areaBox: string }
/** Közös üres lista: a vászon azonosság szerint veszi észre a változást. */
const NO_PTS: readonly number[] = [];
const LIVE = new WeakMap<App, Live>();
const live = (a: App): Live => { let v = LIVE.get(a); if (!v) LIVE.set(a, (v = { m: null, w: null, l: null, id: '', t: 0, wait: false, old: '', paint: null, pth: null, pl: null, pts: [], ptsId: '', ptsS: null, fills: [], fillsOf: null, pf: null, pfOf: null, far: false, fitW: null, area: '', areaBox: '' })); return v; };
const narrow = isNarrow;
const clock = (): number => performance.now();
/** Látszik-e a térkép: az amerikai képernyőn, ha a világban fut a részletes modell, és nincs tévéadás. */
export const usMapOn = (a: App): boolean => a.screen === 'usa' && !!a.w && hasView(a.w) && !a.stage?.tv;
export function usMapState(a: App): MapState { return a.v<MapState>('us.map', C.START as MapState); }
/** Az egység, amelynek az adatlapja a Térkép fülön áll: a kijelölt, különben a legmélyebben megnyitott. */
export function usMapKey(a: App): string { const s = usMapState(a); return s.sel || C.focusOf(s); }
let listener: ((a: App, key: string) => void) | null = null;
/** A térképi kijelölés alapértelmezett következményének cseréje. */
export function onUsMapSelect(f: ((a: App, key: string) => void) | null): void { listener = f; }

/** Egy egység befoglaló téglalapja vászon-km-ben; településnél a pont körüli 24 km. */
function boxOf(w: World, key: string, plan: PlanSel = 'run'): number[] | null {
  const u = unitRef(w, key); if (!u || u.lv === 'us' || u.lv === 'sd') return null;
  if (u.lv === 'pl') { const P = placePoints(w, u.st), i = P.keys.indexOf(key); return i < 0 || !(P.x[i] === P.x[i]) ? null : [P.x[i] - 24, P.y[i] - 24, P.x[i] + 24, P.y[i] + 24]; }
  const S = mapShapes(w, u.lv, u.lv === 'st' ? undefined : u.st, plan), k = S.keys.findIndex((x) => x === key || unitRef(w, x)?.i === u.i); if (k < 0) return null; const B = C.geometry(S, 0).box; return B[4 * k] === B[4 * k] ? [B[4 * k], B[4 * k + 1], B[4 * k + 2], B[4 * k + 3]] : null;
}
/** A kirajzolt körzetréteg beosztása: a körvonal, az illesztés és a belső települések ugyanabból jönnek. */
const planOf = (a: App): PlanSel => { const l = paintOf(a)?.l; return l?.lv === 'cd' ? l.plan ?? 'run' : 'run'; };
function focus(a: App, key: string, jump = false): void { const m = live(a).m, w = a.w; if (!m || !w) return; const b = boxOf(w, key, planOf(a)); live(a).area = C.areaOf(usMapState(a)); live(a).areaBox = boxOf(w, C.areaOf(usMapState(a)), planOf(a))?.join() ?? ''; if (b) m.fit(b, jump); else m.home(jump); }
/** A kijelölt egység környezete: háromszoros kivágat, hogy a szomszédai is látszódjanak. */
function near(a: App, key: string): void { const b = boxOf(a.w!, key, planOf(a)), m = live(a).m; if (!b || !m) return; const x = Math.max(12, b[2] - b[0]), y = Math.max(12, b[3] - b[1]); m.fit([b[0] - x, b[1] - y, b[2] + x, b[3] + y], false, 12); }
function put(a: App, s: MapState): void { a.ui['us.map'] = s; a.redraw(); }
const same = (x: MapState, y: MapState): boolean => x.path.join() === y.path.join();
export function usMapSelect(a: App, key: string, fly = true): void {
  if (!a.w) return; const w = a.w, s = usMapState(a), k = key.startsWith('sd:') ? homeCounty(w, key) : key, n = C.select(w, s, k); put(a, n); const u = unitRef(w, k); if (!fly || !u) return;
  if (u.lv === 'st') focus(a, 'us'); else if (u.lv === 'us') focus(a, 'us'); else near(a, k);
}
export function usMapDrill(a: App, key: string): void { if (!a.w) return; const s = usMapState(a), n = C.drill(a.w, s, key.startsWith('sd:') ? homeCounty(a.w, key) : key); if (n === s) return; hideTip(); put(a, n); focus(a, C.focusOf(n)); }
export function usMapBack(a: App, fit = true): void { const s = usMapState(a), n = C.up(s); if (n === s) return; hideTip(); put(a, n); if (fit && !same(s, n)) focus(a, C.focusOf(n)); }
export function usMapHome(a: App): void { if (a.w) usMapDrill(a, 'us'); }
export function usMapSetLayer(a: App, lv: MapLv): void {
  if (!a.w) return; const s = usMapState(a), n = C.setLevel(a.w, s, lv); if (n === s) return; put(a, n); if (!same(s, n)) focus(a, C.focusOf(n)); else if (n.path.length < 2 && lv !== 'st') live(a).m?.atLeast(C.NATIONAL_MIN_K * 1.1);
}
export function usMapSetMetric(a: App, metric: string, o: { party?: string; year?: number; dom?: number } = {}): void { put(a, C.setMetric(usMapState(a), metric, o)); }
/** Hivatkozás más fülekről: a Térkép fül az egységgel. */
export function usMapShow(a: App, key: string, metric?: string): void { a.go('usa', { 'tab.usa': 'map' }); if (metric) usMapSetMetric(a, metric); usMapSelect(a, key); }

// ================================================================ réteg és színezés
/** Lassabban számolódó országos rétegek: az első kép után készülnek el, addig az előző marad a térképen. */
const slow = (w: World, s: MapState, lv: MapLv): boolean => s.path.length < 2 && lv !== 'st' && (s.metric === 'current' || (s.metric === 'support' && !!s.party && !tops(w).includes(s.party)));
const TOPS = new WeakMap<object, string[]>();
/** A két nagy tömb pártja (az áttekintésből). */
function tops(w: World): string[] { const l = layer(w, 'st', 'lean'); if (!l) return []; let t = TOPS.get(l); if (!t) TOPS.set(l, (t = [l.pos?.id ?? '', l.neg?.id ?? ''])); return t; }
/** Amit a térkép ténylegesen rajzol: az országos megye- és körzetréteg távolról túl sűrű, ott a tagállamok látszanak. */
function shownLv(a: App, s: MapState): { lv: MapLv; far: boolean } { const m = live(a).m, far = s.path.length < 2 && s.lv !== 'st' && !!m && m.visible && Math.max(m.goal.k, m.view.k) < C.NATIONAL_MIN_K; return { lv: far ? 'st' : s.lv, far }; }
/** A kiválasztott elnökválasztási év ezen a szinten: ha itt nincs róla eredmény, a legutóbbi elérhető. */
const yearAt = (w: World, lv: string, s: MapState): number => C.yearOn(presYears(w.us!), lv, s.year);
function paintOf(a: App): Paint | null {
  const w = a.w!, v = live(a), s = usMapState(a), { lv, far } = shownLv(a, s), st = C.stateOf(s), th = a.theme, big = tops(w), M = metrics(lv), year = yearAt(w, lv, s), metric = M.some((m) => m.k === s.metric) ? s.metric : 'winner', opt = M.find((m) => m.k === metric)?.opt;
  const id = [lv, metric, st, opt === 'party' ? s.party : '', opt === 'year' ? year : '', opt === 'dom' ? s.dom : ''].join('|'), now = clock(); v.far = far;
  if (v.w !== w) { v.w = w; v.l = null; v.paint = null; v.id = ''; v.wait = false; }
  const get = (): Layer | null => layer(w, lv, metric, st < 0 ? undefined : st, { ...(opt === 'party' && s.party ? { party: s.party } : {}), ...(opt === 'year' && year ? { year } : {}), ...(opt === 'dom' ? { dom: s.dom } : {}) }), late = slow(w, s, lv) && v.m?.visible;
  if (id !== v.id && late && v.l) {
    // az új réteg az első kép után számolódik; addig az előző réteg látszik, és a felirat ezt jelzi
    if (!v.wait || v.old !== id) { v.wait = true; v.old = id; setTimeout(() => { if (v.old !== id || !v.wait) return; v.l = get(); v.id = id; v.t = clock(); v.wait = false; a.redraw(); }, 30); }
  } else if (id !== v.id || !v.l || !a.speed || now - v.t > (late ? 3000 : 600)) { v.wait = false; v.old = ''; const l = get(); if (l) { v.l = l; v.id = id; v.t = now; } }
  if (!v.l) return null; if (v.pl !== v.l || v.pth !== th || !v.paint) { const party = v.l.metric === 'support' ? parties(w).find((p) => p.p.id === (s.party || big[0]))?.p.col : undefined; v.paint = C.paint(w, v.l, th, big, party); v.pl = v.l; v.pth = th; } return v.paint;
}
/** A választás napján, a meg nem nyitott eredmény dobozánál a réteg az új eredményt árulná el (sealed.ts). */
const hush = (a: App, lv: string, metric: string): boolean => usSealed(a, lv, metric, metric === 'pres' ? yearAt(a.w!, lv, usMapState(a)) : undefined);
/** Ugyanez egy egységre: a buborék, a kártya és a panel „a térkép mai rétegén” sora azt mondja, amit a térkép mutat. */
export const usMapShut = (a: App, lv: string): boolean => !!a.w && hush(a, lv, live(a).paint?.l.metric ?? usMapState(a).metric);
const HUSH = new WeakMap<Paint, Paint>();
/** A színpadra kerülő festés: lezárt eredménynél minden egység ugyanolyan semleges színű. A panel táblázata mindig a valódi réteget mutatja. */
function shownPaint(a: App): Paint | null {
  const p = paintOf(a); if (!p || !hush(a, p.l.lv, p.l.metric)) return p; let q = HUSH.get(p);
  if (!q) { const f: C.Fill = { c: C.COLORS[a.theme].weak, pat: 'flat' }; HUSH.set(p, (q = { ...p, fills: p.fills.map(() => f), rows: [], tight: false })); } return q;
}
/** Egy egység értéke a mostani mutatóval, akkor is, ha a térkép más szintet színez. */
export function usMapValue(a: App, key: string): { value: string; status: string; margin?: string } | null {
  const w = a.w; if (!w) return null; const p = paintOf(a), hit = p && C.valueOf(p, key); if (hit) return hit; const u = unitRef(w, key), s = usMapState(a), metric = p?.l.metric ?? s.metric; if (!u || u.lv === 'us' || u.lv === 'sd' || !metrics(u.lv).some((m) => m.k === metric)) return null;
  const l = layer(w, u.lv, metric, u.lv === 'st' ? undefined : u.st, { ...(s.party ? { party: s.party } : {}), ...(((y) => (metric === 'pres' && y ? { year: y } : {}))(yearAt(w, u.lv, s))), dom: s.dom }); if (!l) return null; let q = SIDE.get(l); if (!q) SIDE.set(l, (q = C.paint(w, l, a.theme, tops(w)))); return C.valueOf(q, key);
}
/** A nem kirajzolt szintek rétegei a kijelölés kártyájához (csak a feliratuk kell, a színük nem). */
const SIDE = new WeakMap<Layer, Paint>();
/** A megnyitott egységhez tartozó települések sorszámai: megyénél a táblázat szerint, körzetnél a belső pont helye szerint. */
function pointsFor(a: App, w: World, s: MapState, P: PlacePoints, plan: PlanSel): readonly number[] {
  const v = live(a), area = C.areaOf(s), id = `${s.path[1]}|${area}|${s.lv}`, S = mapShapes(w, s.lv === 'pl' ? 'cty' : (s.lv as C.ShapeLv), C.stateOf(s), plan); if (v.ptsId === id && v.ptsS === S) return v.pts; let o: readonly number[];
  if (!area.startsWith('pl:') && area) { const k = S.keys.indexOf(area), c = area.startsWith('cty:') ? Number(area.slice(4)) : -1; o = P.keys.flatMap((_, i) => ((c >= 0 ? P.cty[i] === c : k >= 0 && S.at[pieceAt(P.x[i], P.y[i])] === k) ? [i] : [])); }
  else o = s.lv === 'pl' ? P.keys.map((_, i) => i) : NO_PTS; v.ptsId = id; v.ptsS = S; v.pts = o.length ? o.filter((i) => P.x[i] === P.x[i]) : NO_PTS; return v.pts;
}
/** Azonos tartalmú színezésnél a régi tömb marad, hogy a vászon ne rajzoljon újra (a réteg naponta új tárgy, a színei ritkán változnak). */
export function keep(old: readonly C.Fill[] | null, now: readonly C.Fill[] | null): readonly C.Fill[] | null { return old && now && old.length === now.length && now.every((f, i) => f === old[i] || (f.c === old[i].c && f.pat === old[i].pat)) ? old : now; }
/** A vászon hozzáigazítása az állapothoz. Minden kirajzolás után fut; csak a tényleges változás rajzol újra. */
export function syncUsMap(a: App): void {
  const v = live(a), m = v.m; if (!m) return; const on = usMapOn(a), first = on && v.fitW !== a.w; m.show(on); if (!on) return; const w = a.w!; let s = usMapState(a); const t = C.settle(w, s); if (t !== s) { a.ui['us.map'] = s = t; }
  if (first) { v.fitW = w; v.ptsId = ''; v.ptsS = null; HELD.id = ''; } margins(m, s); if (first) focus(a, C.focusOf(s), true); m.parentBox = s.path.length > 1 ? boxOf(w, s.path[s.path.length - 2], planOf(a)) ?? geoBounds() : null;
  // újrarajzolt beosztás vagy másik beosztású réteg: a nyitott körzet új helyére igazodik a nézet
  const ar = C.areaOf(s); if (!first && ar.startsWith('cd:') && ar === v.area && s.path.length === 3) { const b = boxOf(w, ar, planOf(a))?.join() ?? ''; if (b && v.areaBox && b !== v.areaBox) focus(a, ar); }
  const p = shownPaint(a); if (!p) return; const pl = p.l.lv === 'pl', st = Number(p.l.parent ?? -1), lv = (pl ? 'cty' : p.l.lv) as C.ShapeLv, states = mapShapes(w, 'st'), S = lv === 'st' ? states : mapShapes(w, lv, st < 0 ? undefined : st, p.l.plan ?? 'run');
  if (v.fillsOf !== p || v.fills.length !== S.keys.length) { v.fillsOf = p; const none = C.voidFill(a.theme), land = { c: C.COLORS[a.theme].land, pat: 'flat' as const }; v.fills = keep(v.fills, pl ? S.keys.map(() => land) : S.keys.map((k) => { const i = p.index.get(k); return i === undefined ? none : p.fills[i]; }))!; }
  const P = st >= 0 ? placePoints(w, st) : null, pts = P && C.stateOf(s) === st ? pointsFor(a, w, s, P, p.l.lv === 'cd' ? p.l.plan ?? 'run' : 'run') : NO_PTS; if (v.pfOf !== p) { v.pfOf = p; v.pf = keep(v.pf, pl && P ? P.keys.map((k) => { const i = p.index.get(k); return i === undefined ? C.voidFill(a.theme) : p.fills[i]; }) : null); }
  const area = C.areaOf(s), last = C.focusOf(s), sc: Scene = { S, states, parent: st, fills: v.fills, area: area && !area.startsWith('pl:') ? S.keys.indexOf(area) : -1, P, pts, pf: v.pf, pickPts: pts.length > 0, sel: s.sel || (last.startsWith('pl:') ? last : ''), narrow: narrow(), th: a.theme, aria: hush(a, p.l.lv, p.l.metric) ? `${L('Térkép', 'Map')}: ${sealText()}` : C.summary(p, st < 0 ? 'Egyesült Államok' : stateName(st), C.LEVEL_NAMES[p.l.lv as MapLv]) }; m.setScene(sc);
}
/** A vezérlők által takart sáv: fent a doboz teljes magassága, ha a színpad magas, különben oldalt a szélessége. Amíg a megnyitott egység nem változik, a legnagyobb eddigi magasság számít: a mutató cseréje nem mozdítja el a térképet. */
const HELD = { id: '', h: 0 };
function margins(m: UsMap, s: MapState): void {
  const box = document.querySelector<HTMLElement>('#hud .usm'), card = document.querySelector<HTMLElement>('#hud .usc'), id0 = document.querySelector<HTMLElement>('#hud .usi'), H = m.cv.clientHeight, W = m.cv.clientWidth, nar = narrow(); if (!box) return; document.documentElement.style.setProperty('--ush', `${H}px`);
  const id = `${W}|${H}|${C.focusOf(s)}`; if (id !== HELD.id) { HELD.id = id; HELD.h = 0; } HELD.h = Math.max(HELD.h, box.offsetHeight);
  const open = !!box.querySelector('.more'), b = (nar ? box.offsetHeight : HELD.h) + (nar ? 10 : 20), below = !nar ? b : !open || H - b > 230 ? Math.min(b, H * 0.6) : 62, c = (nar ? 46 : 34) + (card && nar && H > 330 ? card.offsetHeight + 6 : 0) + (id0 ? id0.offsetHeight - 24 + (document.querySelector('#hud .tick') ? 39 : 0) : 0); if (nar) { m.setInset(below, 50, c, 4); return; }
  // széles színpadon az kap több helyet, amelyik elrendezésben nagyobb a térkép
  const side = Math.min((W - box.offsetWidth - 90) / 1.52, H - 60), top = Math.min((W - 80) / 1.52, H - below - 40); if (side > top) m.setInset(14, 58, 40, box.offsetWidth + 26); else m.setInset(below, 54, 40, 10);
}

// ================================================================ műveletek a vásznon
function placeOf(w: World, u: UnitRef): string { return `${LV_HU[u.lv]}${u.st >= 0 && u.lv !== 'st' ? `, ${stateName(u.st)}` : ''}`; }
function tapped(a: App, hit: Hit, touch: boolean): void {
  const w = a.w; if (!w) return; const s = usMapState(a), st = C.stateOf(s), far = live(a).far; hideTip();
  if (hit.piece >= 0 && st >= 0 && unitsAt(w, hit.piece).st !== 'st:' + st) { usMapDrill(a, unitsAt(w, hit.piece).st!); done(a, touch); return; }
  if (hit.key.startsWith('st:') && s.path[1] === hit.key) return; // dupla kattintás egy kijelölt tagállamon: a második kattintás még a régi képet éri
  if (!hit.key) { if (s.sel) put(a, { ...s, sel: '' }); return; }
  if (far) { usMapDrill(a, hit.key); done(a, touch); return; }
  if (s.sel === hit.key) { usMapDrill(a, hit.key); done(a, touch); return; }
  if (hit.key === C.areaOf(s)) { put(a, { ...s, path: s.path.slice(0, 3), sel: '' }); return; }
  usMapSelect(a, hit.key, false); done(a, touch);
}
/** A kijelölés következménye: széles képernyőn a Térkép fül nyílik meg; keskeny képernyőn a panel marad, a kijelölés kártyája visz tovább. */
function done(a: App, touch: boolean): void { const k = usMapKey(a); if (listener) { listener(a, k); return; } if (narrow()) { a.redraw(); return; } void touch; a.ui['tab.usa'] = 'map'; if (a.panel === 'closed') a.panel = 'open'; a.redraw(); }
function tipHtml(a: App, hit: Hit): string {
  const w = a.w!, s = usMapState(a), st = C.stateOf(s), at = hit.piece >= 0 ? unitsAt(w, hit.piece).st : undefined; if (at && st >= 0 && at !== 'st:' + st) return `<b>${esc(unitRef(w, at)?.n ?? '')}</b>kattintásra megnyílik`; if (!hit.key) return '';
  const u = unitRef(w, hit.key), x = usMapValue(a, hit.key); if (!u) return ''; if (usMapShut(a, u.lv)) return `<b>${esc(u.n)}</b><span style="color:var(--dim)">${esc(placeOf(w, u))}</span><br>${esc(sealText())}`; return `<b>${esc(u.n)}</b><span style="color:var(--dim)">${esc(placeOf(w, u))}</span>${x ? `<br><strong>${esc(x.value)}</strong>${x.margin ? ` · ${esc(x.margin)}` : ''}<br><span style="color:var(--dim)">${esc(x.status)}</span>` : ''}`;
}
/** Létrehozás: egyszer, induláskor (main.ts). */
export function mountUsMap(a: App, host: HTMLElement, before: Element | null): UsMap {
  const st = document.createElement('style'); st.textContent = scaleType(CSS); document.head.append(st); const keys = document.createElement('p'); keys.id = 'usm-keys'; keys.hidden = true; keys.textContent = 'Nyilak: mozgatás; Shift és nyíl: a szomszédos egység kijelölése; Enter: megnyitás; Escape: egy szinttel följebb; plusz, mínusz: nagyítás; Home: a megnyitott egység illesztése.'; host.append(keys);
  const m = new UsMap(host, before); live(a).m = m; let wasFar = false;
  m.onPick = (hit, touch) => tapped(a, hit, touch); m.onHover = (hit, x, y) => { const t = hit && !narrow() ? tipHtml(a, hit) : ''; if (t) showTip(x, y, t); else hideTip(); }; m.onUp = () => usMapBack(a, false); m.onEnter = () => { const s = usMapState(a); if (s.sel) usMapDrill(a, s.sel); }; m.onEscape = () => usMapBack(a); m.onMove = (k) => usMapSelect(a, k, false);
  m.onView = () => { const f = shownLv(a, usMapState(a)).far; if (f !== wasFar) { wasFar = f; a.redraw(); } };
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.defaultPrevented || !usMapOn(a) || (e.target as Element | null)?.closest?.('input,select,textarea,#panel')) return; const s = usMapState(a); if (s.path.length > 1 || s.sel) { e.preventDefault(); usMapBack(a); } });
  return m;
}

// ================================================================ vezérlők
const swatch = (f: C.Fill, key?: string): V => h('i', { class: `usw ${f.pat}`, style: `--c:${f.c}`, key, 'aria-hidden': 'true' });
const POL = ['lean', 'winner', 'pres', 'swing', 'support', 'current', 'axis', 'turnout', 'turnout.exp', 'next', 'skew'], OFFICE = ['gov', 'upper', 'lower', 'tri', 'sen', 'ex', 'sheriff', 'da', 'board', 'appr', 'conflict', 'pol', 'mood', 'seats'], ECO = ['income', 'fiscal', 'x:inc', 'x:pov', 'x:une', 'x:uni', 'x:own', 'x:mfg', 'x:agm', 'x:gov'];
/** Legördülő csoportokkal; a kit.ts `select` eleme nem ismeri a csoportot. */
const grouped = (value: string, G: [string, [string, string][]][], f: (v: string) => void, label: string): V => h('span', { class: 'selw' }, h('select', { value, 'aria-label': label, onchange: (e: Event) => f((e.target as HTMLSelectElement).value) }, G.filter((g) => g[1].length).map(([g, l]) => h('optgroup', { label: g, key: g }, l.map(([k, n]) => h('option', { key: k, value: k, selected: k === value }, n))))));
/** Rövid nevek a választóban; a teljes megnevezés a táblázat címében áll. */
const SHORT: Record<string, string> = { lean: 'Pártállás (várható különbség)', pres: 'Elnökválasztási eredmény', swing: 'Elmozdulás két elnökválasztás között', support: 'Egy párt várható támogatottsága', current: 'Legerősebb áramlat a párt választói közt', axis: 'Választók helye a bal–jobb tengelyen', next: 'A következő választás éve', tri: 'Egységes vagy megosztott kormányzás', pol: 'Tagállami szakpolitika egy területen', mood: 'Közhangulat egy területen', board: 'A megyei testület megoszlása' };
const cap = (x: string): string => x.slice(0, 1).toUpperCase() + x.slice(1);
const MENU = new Map<MapLv, [string, [string, string][]][]>();
function menu(lv: MapLv): [string, [string, string][]][] {
  let m = MENU.get(lv); if (m) return m; const L = metrics(lv), pick = (keys: readonly string[]): [string, string][] => keys.flatMap((k) => { const x = L.find((q) => q.k === k); return x ? [[k, SHORT[k] ?? cap(x.hu)] as [string, string]] : []; }), used = new Set([...POL, ...OFFICE, ...ECO]);
  MENU.set(lv, (m = [['Választások és pártok', pick(POL)], ['Tisztségek és kormányzás', pick(OFFICE)], ['Népesség', pick(L.map((x) => x.k).filter((k) => !used.has(k)))], ['Gazdaság és megélhetés', pick(ECO)]])); return m;
}
function options(a: App, w: World, s: MapState): Child {
  const M = metrics(s.lv).find((m) => m.k === s.metric); if (!M?.opt) return null;
  if (M.opt === 'party') { const L = parties(w).filter((p) => !p.p.end && !p.end && (s.metric !== 'current' || p.main.v !== null || tops(w).includes(p.p.id))), top = tops(w); return select(s.party || (s.metric === 'support' ? top[0] : ''), [...(s.metric === 'current' ? [['', 'A helyben erősebb párt'] as [string, string]] : []), ...L.map((p): [string, string] => [p.p.id, nameT(p.p)])], (v) => usMapSetMetric(a, s.metric, { party: v }), 'Párt'); }
  if (M.opt === 'dom') return select(String(s.dom), federalPolicy(w).map((r): [string, string] => [String(r.dom), cap(r.hu)]), (v) => usMapSetMetric(a, s.metric, { dom: +v }), 'Szakpolitikai terület');
  const Y = presYears(w.us!).filter((y) => s.lv === 'st' || y.cty).sort((p, q) => q.y - p.y), at = Y.find((y) => y.y === yearAt(w, s.lv, s)); if (!at) return null; return grouped(String(at.y), [['Szimulált választások', Y.filter((y) => y.b === 'sim').map((y) => [String(y.y), `${y.y} – szimuláció`])], ['Dokumentált eredmények', Y.filter((y) => y.b === 'doc').map((y) => [String(y.y), `${y.y} – dokumentált`])]], (v) => usMapSetMetric(a, s.metric, { year: +v }), 'Választás éve');
}
function legend(p: Paint): V {
  const L = p.rows.slice(0, 12); return h('div', { class: 'uml', role: 'list', 'aria-label': 'Jelmagyarázat' }, L.map((r, i) => h('div', { key: i + r.hu, role: 'listitem' }, h('span', { class: 'sws' }, swatch(r.f), r.weak ? swatch(r.weak) : null), h('span', null, r.hu), h('b', null, num(r.n)))), p.rows.length > 12 ? h('div', null, h('span', { class: 'all' }, `és további ${p.rows.length - 12} a táblázatban`)) : null,
    p.tight ? h('div', null, h('span', { class: 'all' }, `Halványabb árnyalat: ${num(C.NARROW * 100)} pontnál szűkebb győzelem`)) : null);
}
/** A réteg állapota: az adatok eredete darabszámmal és az adat éve (csak ha van adat). */
const status = (p: Paint, n: boolean): Child => p.b.every(([b]) => b === 'none') ? h('b', null, C.STATUS.none) : [p.b.filter(([b]) => b !== 'none').map(([b, k], i) => [i ? ', ' : '', h('b', { key: b }, C.STATUS[b]), n && p.b.length > 1 ? ` (${num(k)})` : '']), p.l.y ? `, ${p.l.y}. évi adat` : ''];
/** Összecsukott vezérlőknél is látszik, mit mutat a térkép: mutató, állapot, év, és legfeljebb négy osztálynál a színek neve. */
function idLine(p: Paint, low: boolean, shut: boolean): V { const name = h('b', null, SHORT[p.l.metric] ?? cap(p.l.hu)), st = shut ? sealText() : status(p, false); return h('div', { class: 'idl', key: 'id' }, low ? h('small', null, name, ' · ', st) : [name, h('small', null, st)], p.rows.length && p.rows.length <= 4 ? h('small', { class: 'lg' }, p.rows.map((r, i) => h('span', { key: i + r.hu }, swatch(r.f), ' ', r.hu))) : null); }
/** A településpontok méretének magyarázata, amíg pontok látszanak. */
const sizes = (a: App): V => { void a; return h('p', { class: 'st psz', key: 'psz' }, 'A pont mérete a népesség: ', ([[3.5, '25 ezer alatt'], [5.5, '100–300 ezer'], [8, '1 millió fölött']] as const).map(([r, t]) => h('span', { key: t }, h('i', { style: `width:${2 * r}px;height:${2 * r}px` }), t))); };
/** A térkép vezérlői: útvonal, szint, mutató, jelmagyarázat, nagyítás, a kijelölés kártyája. A shell.ts `hud()` függvénye hívja, amikor `usMapOn(a)`. */
export function usMapHud(a: App): Child {
  const w = a.w!, v = live(a), s = usMapState(a), p = shownPaint(a), m = v.m, nar = narrow(), shut = !!p && hush(a, p.l.lv, p.l.metric), open = a.v('us.map.leg', !nar), L = C.levelsAt(w, s), sel = s.sel ? unitRef(w, s.sel) : null, last = C.focusOf(s), low = (m?.H ?? 999) < 400; if (!p) return null;
  const crumb = h('nav', { class: 'bc', 'aria-label': 'Területi szint', ref: (e: HTMLElement) => { if (nar && e.dataset.at !== last) { e.dataset.at = last; requestAnimationFrame(() => { e.scrollLeft = e.scrollWidth; }); } } }, nar ? iconBtn(open ? 'up' : 'gear', open ? 'Vezérlők és jelmagyarázat elrejtése' : 'Réteg, mutató és jelmagyarázat', () => a.set('us.map.leg', !open), open) : null, s.path.flatMap((k, i) => nar && !i && s.path.length > 3 ? [] : [i > (nar && s.path.length > 3 ? 1 : 0) ? h('span', { key: 's' + k, 'aria-hidden': 'true' }, icon('right', 12)) : null, h('button', { key: k, type: 'button', 'aria-current': k === last ? 'location' : undefined, title: unitRef(w, k)?.n, onclick: () => { let n = s; while (n.path.length > i + 1) n = C.up(n); put(a, { ...n, sel: i + 1 < s.path.length ? n.sel : '' }); focus(a, k); } }, nar && k === 'us' && s.path.length > 1 ? 'USA' : crumbName(w, k))]));
  const card = nar && open ? null : sel ? cardOf(a, w, sel, nar) : last === 'us' || !nar ? null : cardOf(a, w, unitRef(w, last)!, nar);
  const say: Child = [v.wait ? h('p', { class: 'hint', key: 'w', role: 'status' }, 'A választott réteg számítása folyik; addig az előző látszik.') : null, v.far ? h('p', { class: 'hint', key: 'far' }, `Ebből a távolságból a tagállamok látszanak. A ${s.lv === 'cty' ? 'megyékhez' : 'kongresszusi körzetekhez'} nagyíts rá a térképre, vagy nyiss meg egy tagállamot.`) : null];
  return [h('div', { class: 'hl', key: 'uhl' }, h('div', { class: 'box usm' }, crumb, open ? h('div', { class: 'more', key: 'mo' },
    seg(L.map((x): [MapLv, string] => [x, C.LEVEL_SHORT[x]]), s.lv, (x) => usMapSetLayer(a, x), 'Kirajzolt egységek'),
    h('div', { class: 'fr' }, grouped(s.metric, menu(s.lv), (k) => usMapSetMetric(a, k), 'Mutató')), ((o) => (o ? h('div', { class: 'fr', style: 'margin-top:6px', key: 'opt' }, o) : null))(options(a, w, s)),
    say,
    shut ? sealNote() : legend(p), m?.scene?.pts.length && p.l.lv !== 'st' ? sizes(a) : null, shut ? null : h('p', { class: 'st', key: 'st' }, 'Állapot: ', status(p, true)),
    p.l.note ? h('details', { key: 'n' + p.l.metric }, h('summary', null, 'Megjegyzés'), h('p', null, p.l.note)) : null) : [low ? null : idLine(p, false, shut), say])), nar && !open && low && !card ? h('div', { class: 'box usi', key: 'usi' }, idLine(p, true, shut)) : null,
    m ? h('div', { class: 'hr uhr', key: 'uhr' }, iconBtn('plus', 'Nagyítás', () => m.zoomBy(1.7)), iconBtn('flat', 'Kicsinyítés', () => m.zoomBy(1 / 1.7)), iconBtn('expand', s.path.length > 1 ? 'A megnyitott egység illesztése' : 'Egész ország', () => focus(a, last)), s.path.length > 1 ? iconBtn('left', 'Egy szinttel följebb', () => usMapBack(a)) : null) : null, card];
}
const crumbName = (w: World, k: string): string => { const u = unitRef(w, k); if (!u) return k; const p = u.st >= 0 && u.lv !== 'st' ? stateName(u.st) : ''; return cap(p && u.n.startsWith(p) ? u.n.slice(p.length).replace(/^[,\s]+/, '') : u.n); };
function cardOf(a: App, w: World, u: UnitRef, nar: boolean): V {
  const s = usMapState(a), shut = usMapShut(a, u.lv), x = shut ? null : usMapValue(a, u.key), can = C.focusOf(s) !== u.key, L = u.lv === 'cty' ? links(w) : null, fic = L && L.key === u.key && !(nar && a.panel === 'open') /* telefonon a nyitott lap ugyanezt a gombot mutatja, a kártyán nem férne el */ ? L : null; return h('div', { class: `box usc${!nar && (live(a).m?.W ?? 0) >= 690 ? ' side' : ''}`, key: 'usc', role: 'status' }, h('b', null, u.n), h('small', null, placeOf(w, u)), x ? h('small', { class: 'v' }, nar ? `${SHORT[s.metric] ?? cap(metrics(u.lv).find((q) => q.k === s.metric)?.hu ?? '')}: ` : '', x.value, x.margin ? ` · ${x.margin}` : '') : null, x && x.status === x.value ? null : h('small', null, x ? x.status : shut ? sealText() : 'ez a mutató ezen a szinten nem értelmezett'),
    fic ? h('div', { class: 'acts' }, btn(nameT({ n: fic.n, fic: 1 }), () => { a.panel = 'open'; a.go('usa', { 'tab.usa': 'fic', 'fic.tab': 'over' }); }, { ico: 'town' })) : null,
    can || nar ? h('div', { class: 'acts' }, can ? btn('Megnyitás', () => usMapDrill(a, u.key), { small: !nar, ico: 'search' }) : null, nar ? btn('Adatlap', () => { a.ui['tab.usa'] = 'map'; a.panel = 'open'; a.redraw(); }, { kind: 'ghost' }) : null) : null);
}

// ================================================================ táblázat
const ROWS = new WeakMap<Paint, { key: string; n: string; st: string; v: number; i: number }[]>(), SORTED = new WeakMap<Paint, Map<string, number[]>>();
function rowsOf(w: World, p: Paint): { key: string; n: string; st: string; v: number; i: number }[] { let r = ROWS.get(p); if (!r) ROWS.set(p, (r = p.keys.map((key, i) => { const u = unitRef(w, key); return { key, n: u?.n ?? key, st: u && u.st >= 0 && p.l.lv !== 'st' && p.l.parent === undefined ? stateName(u.st) : '', v: p.l.v[i], i }; }))); return r; }
/** A mostani réteg táblázata: egység, érték, állapot; rendezhető, 60 soros lapokban. */
export function usMapTable(a: App): V {
  const w = a.w!, open = a.v('us.map.tbl', false), p = open ? paintOf(a) : live(a).paint ?? paintOf(a); if (!p) return h('div', { class: 'utw' }); const lv = p.l.lv as MapLv, head = h('div', { class: 'acts', key: 'h' }, btn(open ? 'Táblázat elrejtése' : `Táblázat: ${C.LEVEL_NAMES[lv].toLowerCase()} (${num(p.keys.length)})`, () => a.set('us.map.tbl', !open), { kind: 'ghost', small: true, ico: open ? 'up' : 'down' })); if (!open) return h('div', { class: 'utw' }, head);
  const by = a.v<'n' | 'v'>('us.map.by', 'n'), dir = a.v('us.map.dir', 1), R = rowsOf(w, p), id = `${by}${dir}`; let m = SORTED.get(p); if (!m) SORTED.set(p, (m = new Map())); let o = m.get(id);
  if (!o) { o = R.map((_, i) => i).sort((x, y) => { if (by === 'v') { const q = R[x].v, z = R[y].v, nx = !(q === q), nz = !(z === z); if (nx || nz) return nx === nz ? 0 : nx ? 1 : -1; if (q !== z) return (q - z) * dir; } return R[x].n.localeCompare(R[y].n, 'hu', { numeric: true }) * (by === 'n' ? dir : 1); }); m.set(id, o); }
  const N = 60, pages = Math.max(1, Math.ceil(o.length / N)), pk = `${p.l.lv}|${p.l.parent ?? ''}|${p.l.metric}`, pg0 = a.v<{ k: string; n: number } | 0>('us.map.pg', 0), pg = pg0 && pg0.k === pk ? Math.min(pages - 1, pg0.n) : 0, turn = (n: number): void => a.set('us.map.pg', { k: pk, n }), s = usMapState(a), sort = (k: 'n' | 'v', l: string): V => h('th', { scope: 'col', 'aria-sort': by === k ? (dir > 0 ? 'ascending' : 'descending') : 'none' }, h('button', { type: 'button', onclick: () => { a.ui['us.map.by'] = k; a.ui['us.map.dir'] = by === k ? -dir : k === 'n' ? 1 : -1; a.set('us.map.pg', 0); } }, l, by === k ? (dir > 0 ? ' ↑' : ' ↓') : ''));
  return h('div', { class: 'utw' }, head, h('table', { class: 'umt', key: 't' }, h('caption', { style: 'text-align:left;padding:8px 0 4px;color:var(--dim)' }, `${cap(p.l.hu)} · ${C.LEVEL_NAMES[lv].toLowerCase()}${p.l.parent === undefined ? '' : `, ${stateName(p.l.parent)}`}`), h('thead', null, h('tr', null, sort('n', 'Egység'), sort('v', 'Érték'), h('th', { scope: 'col' }, 'Állapot'))),
    h('tbody', null, o.slice(pg * N, pg * N + N).map((i) => { const r = R[i], x = C.valueOf(p, r.key)!; return h('tr', { key: r.key, class: s.sel === r.key ? 'on' : '' }, h('td', null, h('button', { type: 'button', onclick: () => usMapSelect(a, r.key) }, r.n), r.st ? h('small', null, r.st) : null), h('td', null, swatch(x.fill), ' ', x.value, x.margin ? h('small', null, x.margin) : null), h('td', null, x.status)); }))),
    pages > 1 ? h('div', { class: 'acts', key: 'p' }, btn('Előző', () => turn(pg - 1), { small: true, off: pg < 1 }), h('span', { style: 'align-self:center;color:var(--dim)' }, `${pg + 1}. lap / ${pages}`), btn('Következő', () => turn(pg + 1), { small: true, off: pg >= pages - 1 })) : null, p.l.note ? h('p', { class: 'note', key: 'nt' }, p.l.note) : null);
}
