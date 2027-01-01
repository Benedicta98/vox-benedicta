/**
 * Az amerikai választási éjszaka bemutatójának tiszta része: a motor lezárt eredményeiből egységenként megnyitható sorozatot készít.
 * Nem szavazatszámlálás: minden egység a valódi, tárolt eredményével nyílik, részarány, várható végeredmény vagy országos részösszeg nem készül. A view.ts olvasófüggvényeire és a kamarák választási rendjére (elect-state.ts: seatsUp) épül, az állapotba nem ír.
 *
 * Szakaszok: `P` elnök, `S` Szenátus, `G` kormányzók, `H` Képviselőház, `L` tagállami kamarák. Ami a motorban még nem végleges (`count` összesítés, vitatott tagállam, újraszámlálás, második forduló), az itt is így jelenik meg; a bemutató nem dönt el semmit.
 * `exact`: a megnyitott egységek és a nem választó helyek összege hely szerint egyezik a motor összesítésével. Ahol a részletek már nem maradtak meg, ott nincs futó összeg, csak a tárolt végeredmény (`total`).
 */
import type { World } from '../world/types.ts';
import { seatsUp } from './elect-state.ts';
import * as V from './view.ts';
import type { PartyTag, PersonRef, RaceView, ResultRow, SeatCount, VBasis, Val } from './view.ts';

export type PhaseId = 'P' | 'S' | 'G' | 'H' | 'L';
export type Order = 'margin' | 'size' | 'abc' | 'region';
/** `disp` vitatott tagállam, `rec` újraszámlálás vagy jogvita, `run` második forduló előtt: a párt és a különbség ilyenkor a pillanatnyi állás. */
export type Mark = 'disp' | 'rec' | 'run';
export interface Tally { p: PartyTag; n: number }
/** Egy képviselőházi hely; `m`: előjel nélküli különbség, ahol a motor őrzi. */
export interface SeatRow { of: string; d: number; p: PartyTag; m: number | null; h?: PersonRef; mark?: Mark }
/** Hogyan változott egy kamara többsége: más párté lett, megszűnt (egyik párté sem), vagy most alakult ki. A motor ciklusonkénti összesítése (`flips.ch`) csak az elsőt számolja. */
export type Turn = 'party' | 'lost' | 'won';
/**
 * Egy tagállami kamara; `ctl`: a többséget adó párt a választás után (`null`: nincs többség, vagy pártonkívüli kamara – `np`), `from`: az ülésező kamaráé (`undefined`: nem ismert, mert az új összetétel már hivatalban van).
 * `voted`: ezen a választási napon választott, és az összetétele ismert; `sworn`: választott, de már megalakult.
 */
export interface ChamberRow { k: 'U' | 'L'; uni?: 1; n: number; by: SeatCount[]; ctl: PartyTag | null; np?: 1; from?: PartyTag | null; flip?: Turn; voted: boolean; sworn?: 1 }
/**
 * Egy megnyitható egység. `p`: a győztes (jelölés mellett az élen álló) párt, `null`, ha az egység több helyből áll; `m`: a győztes előnye; `add`: amit az egység a táblához ad;
 * `from`: a korábbi párt, `undefined`, ha nem ismert; `near`: a legszorosabb hely különbsége a képviselőházi egységeknél.
 */
export interface Unit {
  key: string; st: number; hu: string; en: string; p: PartyTag | null; m: Val | null; add: Tally[]; size: number; marks: Mark[]; flip?: 1; from?: PartyTag;
  split?: Tally[]; w?: PersonRef; sh?: { p: PartyTag; x: Val }[]; to?: Val; sp?: 1; why?: string[]; seats?: SeatRow[]; was?: Tally[]; ch?: ChamberRow[]; near?: number;
}
export interface Phase {
  id: PhaseId; units: Unit[]; /** a most nem választó helyek */ base: Tally[]; /** a motor összesítése */ total: SeatCount[]; seats: number; need: number; exact: boolean;
  /** a részletek hiányának vagy a tábla eltérésének oka */ gap?: 'old' | 'seated' | 'sum' | 'noev'; faithless?: number; compact?: 1;
}
export interface Night { y: number; d: number; k: 'pres' | 'mid'; phases: Phase[]; /** az elnökválasztási eljárás szakasza (csak a legutóbbinál) */ stg?: string; prelim: boolean; tickets: { p: PartyTag; pres: PersonRef }[]; win: PartyTag | null; prev: number }

/** A második forduló, az újraszámlálás és a hivatalba lépés ennyi napon belül követi a választást; ami később esedékes, az egy másik választásé. */
const LATE = 120;
const follows = (d: number, x: number): boolean => x > d && x <= d + LATE;
/** Az összeg pártonként, a nagyobb elöl. */
export function add(...L: readonly (readonly Tally[])[]): Tally[] {
  const m = new Map<string, Tally>(); for (const l of L) for (const x of l) { if (!x.n) continue; const o = m.get(x.p.id); if (o) o.n += x.n; else m.set(x.p.id, { p: x.p, n: x.n }); }
  return [...m.values()].sort((a, b) => b.n - a.n || (a.p.id < b.p.id ? -1 : 1));
}
const same = (a: readonly Tally[], b: readonly Tally[]): boolean => { const q = new Map(b.filter((x) => x.n).map((x) => [x.p.id, x.n])), l = a.filter((x) => x.n); return l.length === q.size && l.every((x) => q.get(x.p.id) === x.n); };
const count = (l: readonly Tally[]): number => l.reduce((s, x) => s + x.n, 0);
const unitName = (st: number): { hu: string; en: string } => ({ hu: V.stateName(st), en: V.stateRegion(st).en });

// ---------------------------------------------------------------- különbségek évenként
/** Egy elnökválasztás különbségei egységenként, előjelesen (a két nagy tömb közül az elsőnek a javára); `NaN`: nincs adat. */
export interface Margins { y: number; b: VBasis; v: Float64Array }
export function margins(w: World, lv: 'st' | 'cty', y: number): Margins {
  const l = V.layer(w, lv, 'pres', undefined, { year: y })!, n = l.ix.length ? Math.max(...l.ix) + 1 : 0, v = new Float64Array(n).fill(NaN); let b = 0;
  l.ix.forEach((i, k) => { v[i] = l.v[k]; if (l.bs[k] > b) b = l.bs[k]; }); return { y, b: V.LAYER_BASES[b], v };
}
export interface PresYear { y: number; b: 'doc' | 'sim'; cty: boolean }
export const presYears = (w: World): PresYear[] => V.presYears(w.us!);
/** Egy tagállam különbsége minden ismert elnökválasztáson, időrendben; `null`: abban az évben nincs adat. */
export const stateHistory = (w: World, st: number): { y: number; b: 'doc' | 'sim'; m: number | null }[] => presYears(w).map(({ y, b }) => { const m = margins(w, 'st', y).v[st]; return { y, b, m: m === m ? m : null }; });
/** Két elnökválasztás összevetése tagállamonként; `swing`: az `a` évi különbség mínusz a `b` évi. */
export function compare(w: World, a: number, b: number): { st: number; hu: string; en: string; a: number; b: number | null; swing: number | null }[] {
  const A = margins(w, 'st', a), B = margins(w, 'st', b), o: ReturnType<typeof compare> = [];
  for (const s of V.stateList(w)) { const x = A.v[s.st], y = B.v[s.st]; if (s.k === 'terr' || !(x === x)) continue; o.push({ st: s.st, ...unitName(s.st), a: x, b: y === y ? y : null, swing: y === y ? x - y : null }); } return o;
}

// ---------------------------------------------------------------- szakaszok
/** A kollégium létszáma egy régebbi választáson: a mai, ha a Képviselőház és a Szenátus mérete azóta nem változott (az elektorok száma ezekből adódik); különben nem ismert. */
function oldCollege(w: World, c: V.CycleRow, C: V.CollegeView): { n: number; need: number } | null {
  const same = (k: 'H' | 'S', l: SeatCount[] | undefined): boolean => !!l && count(l) === V.chamberBody(w, k).seats.length; return same('H', c.h) && same('S', c.s) && count(c.ev ?? []) <= C.n ? { n: C.n, need: C.need } : null;
}
function president(w: World, y: number, prev: number): Phase {
  const C = V.electoralCollege(w), L = C.last?.y === y ? C.last : null, S = V.cycleSheet(w, y)!, top = V.partySystem(w).top, P = margins(w, 'st', prev).v, kinds = V.stateList(w);
  const was = (st: number): PartyTag | undefined => { const v = P[st]; return v === v && v !== 0 ? top[v > 0 ? 0 : 1] : undefined; }, total = S.c.ev ?? [];
  const mk = (st: number, p: PartyTag, m: Val, x: Partial<Unit>): Unit => { const from = was(st), u: Unit = { key: 'st:' + st, st, ...unitName(st), p, m, add: [], size: 0, marks: [], ...x }; if (from) { u.from = from; if (from.id !== p.id) u.flip = 1; } return u; };
  if (!L) {
    // régebbi ciklus: a tagállami különbség megmaradt, az elektorok tagállami megoszlása nem
    const units = S.st.filter((s) => s.m.v !== null && kinds[s.st]?.k !== 'terr').map((s) => mk(s.st, top[s.m.v! >= 0 ? 0 : 1], { ...s.m, v: Math.abs(s.m.v!) }, {}));
    // a tárolt szavazatokból a hűtlen elektorok hiányoznak: a többség a kollégium létszámához mérendő, nem a leadott szavazatok összegéhez
    const K = total.length ? oldCollege(w, S.c, C) : null, o: Phase = { id: 'P', units, base: [], total, seats: K?.n ?? count(total), need: K?.need ?? 0, exact: false, gap: 'old' }; if (K && K.n > count(total)) o.faithless = K.n - count(total); return o;
  }
  const evs = (r: V.CollegeRow): Tally[] => (r.split ? r.split.map((s) => ({ p: s.p, n: s.n })) : [{ p: r.p, n: r.ev }]);
  let units = L.rows.map((r) => mk(r.st, r.p, r.m, { add: evs(r), size: r.ev, marks: r.disp && L.stg === 'count' ? ['disp'] : [], ...(r.split ? { split: evs(r) } : {}) })), compact = false;
  const direct = !total.length, off = (U: Unit[]): number => { const s = add(...U.map((u) => u.add)); return s.reduce((n, x) => n + Math.abs(x.n - (L.ev.find((e) => e.p.id === x.p.id)?.n ?? 0)), 0) + L.ev.reduce((n, e) => n + (s.some((x) => x.p.id === e.p.id) ? 0 : e.n), 0); };
  if (!direct && off(units) > 2 * L.faithless && C.compact.st.length && L.pv[0]) {
    // népszavazati megállapodás: a tagok elektorai az országos szavazás győzteséé
    const T = new Set(C.compact.st), U = units.map((u) => (T.has(u.hu) ? { ...u, add: [{ p: L.pv[0].p, n: u.size }] } : u)); if (off(U) <= 2 * L.faithless) { units = U; compact = true; }
  }
  if (direct) units = units.map((u) => ({ ...u, add: [], size: 0 }));
  const ok = !direct && off(units) <= 2 * L.faithless, o: Phase = { id: 'P', units, base: [], total: direct ? [] : L.ev, seats: direct ? 0 : C.n, need: direct ? 0 : C.need, exact: ok }; if (direct) o.gap = 'noev'; else if (!ok) o.gap = 'sum'; if (L.faithless) o.faithless = L.faithless; if (compact) o.compact = 1; return o;
}

/** Egy verseny tárolt eredménye a választási naphoz tartozik-e (a második fordulóé és az újraszámlálásé későbbi napon zárul). */
const late = (d: number, r: { d: number; runoff?: 1; recount?: 1 }): boolean => r.d === d || (!!(r.runoff || r.recount) && follows(d, r.d));
function fromResult(r: ResultRow): Unit {
  const u: Unit = { key: r.of, st: r.st, ...unitName(r.st), p: r.p, m: r.m, add: [{ p: r.p, n: 1 }], size: 1, marks: [], w: r.w, sh: r.sh, why: r.why }; if (r.to.v !== null) u.to = r.to;
  if (r.flip) { u.flip = 1; u.from = r.flip.from; } else u.from = r.p; if (r.special) u.sp = 1; return u;
}
/** Követett verseny: lezárva a győztessel; újraszámlálás vagy második forduló előtt az élen állóval és a jelöléssel. */
function fromRace(r: RaceView): Unit | null {
  const G = r.c.filter((c) => c.g?.v != null).sort((a, b) => b.g!.v! - a.g!.v! || (a.h.id < b.h.id ? -1 : 1)), W = r.stg === 'done' ? r.c.find((c) => c.through) ?? G[0] : G[0]; if (!W || !['done', 'rec', 'run'].includes(r.stg)) return null;
  const o = G.find((c) => c !== W), m = r.stg === 'rec' && r.rc ? Math.abs(r.rc.m) : W.g?.v != null && o ? W.g.v - o.g!.v! : null, sh = new Map<string, { p: PartyTag; x: Val }>();
  for (const c of G) { const q = sh.get(c.p.id); if (q) q.x = { ...q.x, v: q.x.v! + c.g!.v! }; else sh.set(c.p.id, { p: c.p, x: c.g! }); }
  const u: Unit = { key: r.of, st: r.st, ...unitName(r.st), p: W.p, m: m === null ? null : { v: m, b: 'sim' }, add: [{ p: W.p, n: 1 }], size: 1, marks: r.stg === 'rec' ? ['rec'] : r.stg === 'run' ? ['run'] : [], w: W.h }; if (sh.size) u.sh = [...sh.values()]; if (r.special) u.sp = 1; return u;
}
/** Az egyes helyekért futó versenyek: a tárolt eredmény, ennek híján a követett verseny, végül a hivatalba lépésre váró megválasztott. `now`: az ülésező betöltő pártja (csak a beiktatás előtt érvényes előzmény). */
function contests(w: World, d: number, k: 'S' | 'G' | 'H', now: Map<string, PartyTag>): Map<string, Unit> {
  const U = new Map<string, Unit>(), known = (u: Unit): Unit => { const f = now.get(u.key); if (f && u.from === undefined) { u.from = f; if (!u.marks.length && u.p && f.id !== u.p.id) u.flip = 1; } return u; };
  for (const r of V.results(w, { k })) if (late(d, r) && !U.has(r.of)) U.set(r.of, fromResult(r));
  for (const r of V.races(w, { k })) if (r.day === d && !U.has(r.of)) { const u = fromRace(r); if (u) U.set(r.of, known(u)); }
  for (const e of V.winnersElect(w, [k])) if (follows(d, e.d)) { const o = U.get(e.of); if (o) { if (!o.sh || !o.why) o.m = e.m.v === null ? o.m : e.m; } else U.set(e.of, known({ key: e.of, st: e.st, ...unitName(e.st), p: e.p, m: e.m.v === null ? null : e.m, add: [{ p: e.p, n: 1 }], size: 1, marks: [], w: e.h })); }
  return U;
}
function single(w: World, d: number, k: 'S' | 'G', total: SeatCount[], seated: boolean): Phase {
  const hold: { of: string; st: number; p: PartyTag }[] = k === 'S' ? V.chamberBody(w, 'S').seats.map((s) => ({ of: s.of, st: 0, p: V.partyTag(w.us!, s.p) })) : V.stateList(w).filter((s) => s.k === 'state' && s.gov).map((s) => ({ of: s.gov!.of, st: s.st, p: s.gov!.p }));
  const U = contests(w, d, k, seated ? new Map() : new Map(hold.map((x) => [x.of, x.p]))), units = [...U.values()].filter((u) => k === 'S' || V.stateList(w)[u.st].k === 'state');
  // a motor az el nem dőlt kormányzói versenyt a döntésig a hivatalban lévő pártjánál tartja számon
  if (k === 'G') for (const u of units) if (u.marks.length && u.from) u.add = [{ p: u.from, n: 1 }];
  // a megüresedett hely a motor összesítésében is a korábbi pártjánál áll
  const base = seated ? [] : add(hold.filter((x) => !U.has(x.of)).map((x) => ({ p: x.p, n: 1 }))), seats = Math.max(count(total), hold.length), exact = !seated && same(add(base, ...units.map((u) => u.add)), total);
  const o: Phase = { id: k, units, base: exact ? base : [], total, seats, need: k === 'S' ? Math.floor(seats / 2) + 1 : 0, exact }; if (!exact) o.gap = seated ? 'seated' : 'sum'; return o;
}
function house(w: World, y: number, d: number, total: SeatCount[], seated: boolean): Phase {
  const body = V.chamberBody(w, 'H').seats, now = seated ? new Map<string, PartyTag>() : new Map(body.map((s) => [s.of as string, V.partyTag(w.us!, s.p)])), C = contests(w, d, 'H', now), at = (of: string): [number, number] => { const q = V.officeBrief(w.us!, of); return q ? [q.st, Number(of.slice(of.indexOf('-') + 1))] : [-1, 0]; };
  let L: SeatRow[] = [], st = new Map<string, number>();
  if (seated) for (const s of body) { const [a, b] = at(s.of), u = C.get(s.of); st.set(s.of, a); L.push({ of: s.of, d: b, p: u?.p ?? V.partyTag(w.us!, s.p), m: null, ...(u?.w ? { h: u.w } : {}) }); }
  else for (const u of C.values()) { st.set(u.key, u.st); L.push({ of: u.key, d: Number(u.key.slice(u.key.indexOf('-') + 1)), p: u.p!, m: u.m?.v ?? null, ...(u.w ? { h: u.w } : {}), ...(u.marks[0] ? { mark: u.marks[0] } : {}) }); }
  L = L.filter((s) => (st.get(s.of) ?? -1) >= 0).sort((a, b) => st.get(a.of)! - st.get(b.of)! || a.d - b.d);
  const hm = V.houseMargins(w).find((h) => h.y === y)?.m; if (hm && hm.length === L.length) L.forEach((s, i) => { s.m ??= Math.abs(hm[i]); });
  const by = new Map<number, SeatRow[]>(); for (const s of L) { const a = st.get(s.of)!; by.set(a, [...(by.get(a) ?? []), s]); }
  const pre = new Map<number, Tally[]>(); if (!seated) for (const s of body) if (!s.vac) { const a = at(s.of)[0]; pre.set(a, add(pre.get(a) ?? [], [{ p: V.partyTag(w.us!, s.p), n: 1 }])); }
  const units = [...by].map(([a, seats]): Unit => { const ms = seats.flatMap((s) => (s.m === null ? [] : [s.m])), sum = add(seats.map((s) => ({ p: s.p, n: 1 }))), u: Unit = { key: 'st:' + a, st: a, ...unitName(a), p: null, m: null, add: sum, size: seats.length, marks: [...new Set(seats.flatMap((s) => (s.mark ? [s.mark] : [])))], seats }; if (ms.length) u.near = Math.min(...ms); const q = pre.get(a); if (q) u.was = q; return u; });
  const exact = same(add(...units.map((u) => u.add)), total), seats = count(total), o: Phase = { id: 'H', units: exact ? units : [], base: [], total, seats, need: Math.floor(seats / 2) + 1, exact }; if (!exact) o.gap = seated ? 'seated' : 'sum'; return o;
}
/**
 * A kamarák pártja a választás után: a megválasztott összetétel többsége, a most nem választóknál az ülésező kamaráé. Hogy egy kamara ezen a napon választott-e, azt a választási rend mondja meg;
 * a hivatalba lépésre váró összetétel csak akkor ezé a választásé, ha a napja ezt követi (`follows`). Ami már megalakult (van, ahol a mandátum a választás napján kezdődik), annak az összetétele ismert,
 * a korábbi többsége nem; a beiktatások után (`gone`) pedig az ülésező kamara már nem azonos biztosan a megválasztottal, ezért az ilyen kamara kimarad, és a futó összeg sem képezhető.
 */
function chambers(w: World, y: number, d: number, total: SeatCount[], gone: boolean): Phase {
  const units: Unit[] = [], base: Tally[] = []; let lost = false;
  for (const s of V.stateList(w)) {
    if (s.k !== 'state') continue; const ch: ChamberRow[] = [];
    for (const k of ['U', 'L'] as const) {
      const c = V.stateChamber(w, s.st, k); if (!c) continue;
      const next = c.next && follows(d, c.next.d) ? c.next : null, sworn = !next && seatsUp(w, s.st, k, y).length > 0, sits = c.ctl.length && !c.np ? c.ctl[0] : null, by = next?.by ?? c.by, n = count(by), np = next ? n > 0 && by.every((x) => x.p.id === '~') : c.np;
      const maj = next && !np ? by.find((x) => 2 * x.n > n && x.p.id !== '~' && x.p.id !== '')?.p ?? null : next ? null : sits, r: ChamberRow = { k, n: c.n, by, ctl: np ? null : maj, voted: !!next || (sworn && !gone) };
      if (np) r.np = 1; if (sworn) { r.sworn = 1; if (gone) lost = true; } else r.from = sits;
      if (next && maj?.id !== sits?.id) r.flip = maj && sits ? 'party' : maj ? 'won' : 'lost'; ch.push(r);
    }
    if (ch.length === 1) ch[0].uni = 1; const own = ch.filter((c) => c.voted), rest = add(ch.filter((c) => !c.voted && c.ctl).map((c) => ({ p: c.ctl!, n: 1 }))); base.push(...rest); if (!own.length) continue;
    const u: Unit = { key: 'st:' + s.st, st: s.st, ...unitName(s.st), p: null, m: null, add: add(own.filter((c) => c.ctl).map((c) => ({ p: c.ctl!, n: 1 }))), size: own.reduce((n, c) => n + c.n, 0), marks: [], ch }; if (own.some((c) => c.flip)) u.flip = 1; units.push(u);
  }
  const exact = !lost && units.length > 0 && same(add(base, ...units.map((u) => u.add)), total), o: Phase = { id: 'L', units, base: exact ? add(base) : [], total, seats: count(total), need: 0, exact }; if (!exact) o.gap = gone ? 'seated' : 'sum'; return o;
}
/** A kamarák többségváltásai fajtánként a megadott egységekben; `blank`: ahol a korábbi többség nem ismert. */
export function turns(U: readonly Unit[]): Record<Turn | 'blank', number> {
  const o = { party: 0, lost: 0, won: 0, blank: 0 }; for (const u of U) for (const c of u.ch ?? []) { if (c.flip) o[c.flip]++; else if (c.voted && c.sworn && !c.np) o.blank++; } return o;
}

// ---------------------------------------------------------------- az éjszaka
/** Egy szövetségi választási nap bemutatója; `null`, ha a szimulációban abban az évben nem volt ilyen választás. */
export function nightOf(w: World, y: number): Night | null {
  const S = V.cycles(w).sim, i = S.findIndex((c) => c.y === y && (c.k === 'pres' || c.k === 'mid')), c = S[i]; if (!c) return null;
  const last = !S.slice(0, i).some((x) => x.k === 'pres' || x.k === 'mid'), seated = !last || !V.winnersElect(w, ['H']).some((e) => follows(c.d, e.d)), py = presYears(w).filter((p) => p.y < y), prev = py.at(-1)?.y ?? 0, E = V.electoralCollege(w).last, L = E?.y === y ? E : null;
  const old = (id: PhaseId, total: SeatCount[] | undefined): Phase => ({ id, units: [], base: [], total: total ?? [], seats: count(total ?? []), need: id === 'S' || id === 'H' ? Math.floor(count(total ?? []) / 2) + 1 : 0, exact: false, gap: 'old' }), phases: Phase[] = [];
  if (c.k === 'pres') phases.push(president(w, y, prev));
  // a választás utáni hetekben a győztesek egy része már hivatalba lépett: a kormányzóknál és a Szenátusnál ekkor csak a megőrzött eredmények nyílnak meg
  const gone = seated || w.day >= c.d + 14;
  if (c.s) phases.push(last ? single(w, c.d, 'S', c.s, gone) : { ...old('S', c.s), units: [...contests(w, c.d, 'S', new Map()).values()] });
  if (c.gov) phases.push(last ? single(w, c.d, 'G', c.gov, gone) : { ...old('G', c.gov), units: [...contests(w, c.d, 'G', new Map()).values()] });
  if (c.h) phases.push(last ? house(w, y, c.d, c.h, seated) : old('H', c.h)); if (c.ch) phases.push(last ? chambers(w, y, c.d, c.ch, gone) : old('L', c.ch));
  const need = phases.find((p) => p.id === 'P')?.need, pick = L?.win ?? (c.ev && (need ? c.ev[0].n >= need : 2 * c.ev[0].n > count(c.ev)) ? c.ev[0].p : null);
  return { y, d: c.d, k: c.k as 'pres' | 'mid', phases, ...(L ? { stg: L.stg } : {}), prelim: last && !seated && (L ? L.stg === 'count' : w.day < c.d + 28), tickets: (L?.tickets ?? []).map((t) => ({ p: t.p, pres: t.pres })), win: pick, prev };
}
/** A bemutatható választási napok, a legfrissebb elöl; `full`: a részletes sorozat még elérhető. */
export const nights = (w: World): { y: number; d: number; k: 'pres' | 'mid'; full: boolean }[] => V.cycles(w).sim.filter((c) => c.k === 'pres' || c.k === 'mid').map((c, i) => ({ y: c.y, d: c.d, k: c.k as 'pres' | 'mid', full: i === 0 }));

// ---------------------------------------------------------------- sorrend
/** Az egység szorossága: a győztes előnye, több helyes egységnél a legszorosabb helyé. */
export const closeness = (u: Unit): number | null => u.m?.v ?? u.near ?? null;
/** A szakaszban értelmes sorrendek; az első az alapértelmezett. A hivatalos urnazárási idők nem részei az adatcsomagnak, ezért ilyen sorrend nincs. */
export const ordersOf = (ph: Phase): Order[] => (ph.id === 'L' ? ['abc', 'size', 'region'] : ph.id === 'H' ? ['margin', 'size', 'abc', 'region'] : ph.id === 'P' ? (ph.exact ? ['margin', 'size', 'abc', 'region'] : ['margin', 'abc', 'region']) : ['margin', 'abc', 'region']);
/** A kért sorrend, ha a szakaszban értelmes, különben az alapértelmezett. */
export const orderIn = (ph: Phase, o: Order): Order => (ordersOf(ph).includes(o) ? o : ordersOf(ph)[0]);
/** Az egységek megnyitási sorrendje: `margin` a legszorosabb a végén (az ismeretlen különbségűek elöl), `size` a legtöbb hely a végén, `region` népszámlálási régiónként, azon belül betűrendben. */
export function ordered(ph: Phase, o: Order): Unit[] {
  const abc = (a: Unit, b: Unit): number => a.hu.localeCompare(b.hu, 'hu') || (a.key < b.key ? -1 : 1), k = orderIn(ph, o), c = (u: Unit): number => closeness(u) ?? 9, r = (u: Unit): number => V.stateRegion(u.st).k || 9;
  return [...ph.units].sort((a, b) => (k === 'margin' ? c(b) - c(a) : k === 'size' ? a.size - b.size : k === 'region' ? r(a) - r(b) : 0) || abc(a, b));
}

// ---------------------------------------------------------------- állás a megnyitott egységekből
export interface Board { open: number; of: number; /** a nem választó helyek és a megnyitott egységek összege; `null`, ha a szakaszból nem képezhető futó összeg */ sum: Tally[] | null; /** ebből a még nem végleges egységeké (a Képviselőházban csak az érintett helyek) */ soft: Tally[] }
export function board(ph: Phase, L: readonly Unit[], k: number): Board { const o = L.slice(0, k); return { open: o.length, of: L.length, sum: ph.exact ? add(ph.base, ...o.map((u) => u.add)) : null, soft: add(...o.filter((u) => u.marks.length).map((u) => (u.seats ? u.seats.filter((s) => s.mark).map((s) => ({ p: s.p, n: 1 })) : u.add))) }; }
/** A párt, amely a megnyitott egységekkel eléri a szükséges számot. `firm`: a vitatott, illetve újraszámlált egységek nélkül is eléri. Kivetítés nincs: a még nem nyitott egységek nem számítanak. */
export function reached(ph: Phase, b: Board): { p: PartyTag; n: number; firm: boolean } | null {
  if (!ph.need || !b.sum) return null; const x = b.sum.find((q) => q.n >= ph.need); if (!x || x.p.id === '') return null; return { p: x.p, n: x.n, firm: x.n - (b.soft.find((q) => q.p.id === x.p.id)?.n ?? 0) >= ph.need };
}
/** Hányadik egység megnyitásakor éri el először valamelyik párt a szükséges számot; −1: egyszer sem. */
export function crossing(ph: Phase, L: readonly Unit[]): number { for (let k = 0; k <= L.length; k++) if (reached(ph, board(ph, L, k))) return k; return -1; }
