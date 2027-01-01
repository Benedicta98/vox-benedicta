/**
 * A választási éjszaka térképei: a fő térkép és a megnyitott tagállam közelképe. A rajzolást az usmap.ts vászna végzi; itt csak az dől el, melyik egység milyen kitöltést kap.
 * A még nem nyitott egység semleges: a színe nem árulja el az eredményt. Ami nem végleges (vitatott, újraszámlált), ferde csíkozást kap.
 */
import type { World } from '../world/types.ts';
import * as V from '../usa/view.ts';
import type { MapShapes, PartyTag } from '../usa/view.ts';
import { geoBounds } from '../usa/data.ts';
import { margins, type Phase, type SeatRow, type Unit } from '../usa/reveal.ts';
import { UsMap, type Scene } from './usmap.ts';
import { COLORS, diverging, geometry, NARROW, partyColor, voidFill, type Fill, type Theme } from './usmap-core.ts';
import { mix } from './s-usa-kit.ts';
import { L } from '../i18n/ui.ts';

export type Look = 'now' | 'old' | 'swing';
export type Level = 'st' | 'cty';
/** Amit a térkép mutat. `open`: a megnyitott egységek; `fade`: az éppen nyíló tagállam és az átmenet állása (0…1). */
export interface MapAsk { w: World; ph: Phase; open: readonly Unit[]; y: number; cmp: number; look: Look; lv: Level; th: Theme; sel: number; narrow: boolean; plan: V.PlanSel; fade?: { st: number; t: number } }

/** Az osztályhatárok: különbség és elmozdulás (azonosak a Térkép fül rétegeivel). */
export const CUTS = { m: [0.05, 0.15, 0.3], s: [0.01, 0.03, 0.06] } as const;
const CLOSED: Record<Theme, string> = { dark: '#343d4d', light: '#b9c2ce' }, SPLIT: Record<Theme, string> = { dark: '#868c97', light: '#7b828d' };
const flat = (c: string): Fill => ({ c, pat: 'flat' });
export const closedFill = (th: Theme): Fill => flat(CLOSED[th]);
export const landFill = (th: Theme): Fill => flat(COLORS[th].land);
/** A győztes kitöltése: szűk győzelem halványabb, kisebb párt ritkább csíkozású, a nem végleges eredmény ellentétes irányú csíkozású. */
export const winFill = (p: PartyTag, m: number | null, soft: boolean, th: Theme): Fill => ({ c: partyColor(p.col, th, m !== null && m < NARROW ? 1 : 0), pat: soft ? 'mirror' : p.big ? 'flat' : 'stripe' });
/** Előjeles érték kitöltése a széttartó skálán. */
export function signFill(v: number, top: readonly [PartyTag, PartyTag], th: Theme, cuts: readonly number[]): Fill { if (!(v === v)) return voidFill(th); const c = diverging(top[1].col, top[0].col, th, 3); let i = 0; while (i < 3 && Math.abs(v) >= cuts[i]) i++; return flat(c[v >= 0 ? 3 + i : 3 - i]); }

const index = (k: string): number => Number(k.slice(k.indexOf(':') + 1));
/** A tagállam színe a kamarák szakaszában: mindkét megválasztott kamara azonos párté, különben semleges. */
function chamberFill(u: Unit, th: Theme): Fill { const c = (u.ch ?? []).map((x) => x.ctl); return c.length && c[0] && c.every((x) => x?.id === c[0]!.id) ? winFill(c[0], null, false, th) : flat(SPLIT[th]); }
/** A választási nap kitöltései egy alakzatkészletre. */
export function fillsOf(q: MapAsk, S: MapShapes): Fill[] {
  const { w, ph, th } = q, top = V.partySystem(w).top, by = new Map<number, Unit[]>(), none = closedFill(th), all = new Set(ph.units.map((u) => u.st)); for (const u of q.open) by.set(u.st, [...(by.get(u.st) ?? []), u]);
  if (ph.id === 'P' && (q.look !== 'now' || S.lv === 'cty')) {
    const A = margins(w, S.lv === 'cty' ? 'cty' : 'st', q.y).v, B = q.look === 'now' ? null : margins(w, S.lv === 'cty' ? 'cty' : 'st', q.cmp).v;
    return S.keys.map((k, u) => { const i = index(k), st = S.st[u]; if (q.look === 'old') { const v = B![i]; return S.lv === 'st' && v === v ? winFill(top[v >= 0 ? 0 : 1], Math.abs(v), false, th) : signFill(v, top, th, CUTS.m); } if (!by.has(st)) return all.has(st) ? none : voidFill(th); return q.look === 'swing' ? signFill(A[i] - B![i], top, th, CUTS.s) : signFill(A[i], top, th, CUTS.m); });
  }
  if (S.lv === 'cd') { const seat = new Map<string, SeatRow>(); for (const u of q.open) for (const s of u.seats ?? []) seat.set('cd:' + s.of.slice(2), s); return S.keys.map((k, u) => { const s = seat.get(k); return s ? winFill(s.p, s.m, !!s.mark, th) : by.has(S.st[u]) ? voidFill(th) : none; }); }
  return S.keys.map((_k, u) => {
    const st = S.st[u], L = by.get(st); if (!L) return all.has(st) ? none : landFill(th); const x = L.find((y) => !y.sp) ?? L[0];
    const f = ph.id === 'L' ? chamberFill(x, th) : x.p ? winFill(x.p, x.m?.v ?? null, x.marks.length > 0, th) : flat(SPLIT[th]); return q.fade?.st === st && q.fade.t < 1 ? flat(mix(none.c, f.c, q.fade.t)) : f;
  });
}
/** Van-e megyei eredmény az adott évről. */
export const hasCounty = (w: World, y: number): boolean => !!V.presYears(w.us!).find((x) => x.y === y)?.cty;
const shapesFor = (q: MapAsk): MapShapes => (q.ph.id === 'H' ? V.mapShapes(q.w, 'cd', undefined, q.plan) : q.ph.id === 'P' && q.lv === 'cty' ? V.mapShapes(q.w, 'cty') : V.mapShapes(q.w, 'st'));
const NO: readonly number[] = [];
export function mainScene(q: MapAsk, aria: string): Scene { const S = shapesFor(q), states = V.mapShapes(q.w, 'st'); return { S, states, parent: -1, fills: fillsOf(q, S), area: -1, P: null, pts: NO, pf: null, pickPts: false, sel: S === states && q.sel >= 0 ? 'st:' + q.sel : '', narrow: q.narrow, th: q.th, aria }; }
/** A tagállam, amelyre a mutató esett; a megye és a körzet a tagállamát adja. */
export const stateAt = (w: World, key: string, piece: number): number => (key.startsWith('st:') ? index(key) : piece >= 0 ? index(V.unitsAt(w, piece).st ?? 'st:-1') : -1);

/** A megnyitott tagállam közelképe: megyék az elnökválasztásnál, kongresszusi körzetek a képviselőházi szakaszban. `k`: a már kiszínezett egységek aránya (a nagyobb különbségűek elöl). */
export function spotScene(q: MapAsk, st: number, k: number, aria: string): Scene | null {
  const cd = q.ph.id === 'H'; if (!cd && !(q.ph.id === 'P' && hasCounty(q.w, q.look === 'old' ? q.cmp : q.y))) return null;
  const S = cd ? V.mapShapes(q.w, 'cd', st, q.plan) : V.mapShapes(q.w, 'cty', st); if (!S.keys.length) return null; let fills = fillsOf({ ...q, lv: 'cty', look: q.look === 'swing' && !hasCounty(q.w, q.cmp) ? 'now' : q.look }, S);
  if (k < 1) { const v = cd ? null : margins(q.w, 'cty', q.y).v, o = S.keys.map((x, i) => [v ? Math.abs(v[index(x)]) || 0 : -i, i]).sort((a, b) => b[0] - a[0]), on = new Set(o.slice(0, Math.round(o.length * k)).map((x) => x[1])); fills = fills.map((f, i) => (on.has(i) ? f : closedFill(q.th))); }
  return { S, states: V.mapShapes(q.w, 'st'), parent: st, fills, area: -1, P: null, pts: NO, pf: null, pickPts: false, sel: '', narrow: q.narrow, th: q.th, aria };
}
export function boxOf(S: MapShapes): number[] { const B = geometry(S, 0).box, o = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < S.keys.length; i++) { if (!(B[4 * i] === B[4 * i])) continue; o[0] = Math.min(o[0], B[4 * i]); o[1] = Math.min(o[1], B[4 * i + 1]); o[2] = Math.max(o[2], B[4 * i + 2]); o[3] = Math.max(o[3], B[4 * i + 3]); } return o[0] < o[2] ? o : [...geoBounds()]; }

/** Egy egység nélküli tagállam felirata: a csak részben megőrzött választásnál nem állítható, hogy ott nem volt verseny. */
export const noneText = (ph: Phase): string => (ph.gap ? L('nincs megőrzött részlet', 'no details kept') : L('itt most nem volt ilyen választás', 'no such election here this time'));
/** A jelmagyarázat sorai. */
export function legendOf(q: MapAsk): { f: Fill; t: string }[] {
  const { w, ph, th } = q, top = V.partySystem(w).top, out: { f: Fill; t: string }[] = [], shut = { f: closedFill(th), t: L('még nem nyitottuk meg', 'not opened yet') };
  const scale = (c: readonly number[]): void => { for (const s of [0, 1] as const) out.push({ f: signFill(s ? -c[2] : c[2], top, th, c), t: `${top[s].s} +${c[2] * 100}` }, { f: signFill(s ? -c[0] : c[0], top, th, c), t: `${top[s].s} +${c[0] * 100}` }); out.push({ f: signFill(0, top, th, c), t: L(`${c[0] * 100} pont alatt`, `under ${c[0] * 100} pts`) }); };
  if (ph.id === 'P' && q.look === 'swing') { scale(CUTS.s); out.push(shut); return out; } if (ph.id === 'P' && q.lv === 'cty') { scale(CUTS.m); if (q.look === 'now') out.push(shut); return out; }
  const P = new Map<string, PartyTag>([top[0], top[1]].map((p) => [p.id, p])); if (q.look === 'now') for (const u of q.open) for (const x of u.add) P.set(x.p.id, x.p);
  for (const p of P.values()) { out.push({ f: winFill(p, null, false, th), t: p.n }); if (p.big && ph.id !== 'L') out.push({ f: winFill(p, 0, false, th), t: L(`${p.s}, 5 pont alatt`, `${p.s}, under 5 pts`) }); }
  if (ph.id === 'L') out.push({ f: flat(SPLIT[th]), t: L('megosztott, vagy nincs többség', 'split, or no majority') });
  if (q.look === 'now') { if (q.open.some((u) => u.marks.length)) out.push({ f: { c: SPLIT[th], pat: 'mirror' }, t: L('nem végleges (vitatott, újraszámlált)', 'not final (disputed, recount)') }); out.push(shut); if (ph.id !== 'P' && ph.id !== 'H') out.push({ f: landFill(th), t: noneText(ph) }); }
  return out;
}
/** Vászon egy gazdaelemben; a gazdaelem méretét követi. */
export function mountMap(host: HTMLElement): { m: UsMap; off: () => void } { const m = new UsMap(host, null), R = new ResizeObserver(() => m.resize()); m.show(true); R.observe(host); return { m, off: () => { R.disconnect(); m.show(false); } }; }
