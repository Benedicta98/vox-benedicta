/**
 * Az önkormányzati választás éjszakája: a szavazatszámlálás menete a szimulált végeredményből.
 * A végeredményt a települési szimuláció adja (src/local/sim.ts, w.local); itt csak az készül, hogy az eredmények
 * milyen sorrendben érkeznek be, és a részeredmények hogyan közelítenek a végeredményhez. Minden determinisztikus:
 * ugyanarra a t-re mindig ugyanaz az állás, t = 1-nél pedig minden érték pontosan a végeredmény.
 * A szimulált számlálás nem valós választási adat és nem előrejelzés.
 */
import type { ElectionRecord, LocalLast, LocalState, Nation, World } from '../world/types.ts';
import { clamp } from '../core/dmath.ts';
import { COUNTIES, ROWS, isMixed } from './data.ts';
import { capitalListSeats, capitalRule, countyListSeats } from './rules.ts';
import { capitalIsConfirmed, capitalIsDocumented, mayorIsConfirmed, mayorIsDocumented, mayorName, partyOfBloc } from './sim.ts';

/** Egy polgármester-választás állása: jelöltek [tömb, ezrelék], az élen álló elöl. */
export interface Race { i: number; p: number; c: [string, number][]; called: boolean }
export interface CountyView { m: string; name: string; p: number; list: [string, number][]; seats: [string, number][]; size: number; final: boolean }
export interface NightView {
  t: number;
  /** feldolgozottság: a beérkezett jegyzőkönyvek aránya, a választópolgárok számával súlyozva */ counted: number;
  /** az eldőlt polgármesteri székek: szám, összes, tömbönként */ done: number; total: number; mayors: Record<string, number>;
  /** a tízezer lakos fölötti települések és a fővárosi kerületek közül az eldőltek */ towns: Record<string, number>; townsDone: number; townsTotal: number;
  /** ebből a fővárosi kerületek */ districts: Record<string, number>; districtsDone: number; districtsTotal: number;
  /** az eldőlt nagyobb települések az eldőlés sorrendjében, és közülük azok, ahol más tömb jelöltje nyert, mint legutóbb */ called: number[]; flips: number[];
  /** a főpolgármester-választás és a fővárosi lista */ capital: { p: number; c: [string, number][]; called: boolean; list: [string, number][]; seats: [string, number][] | null } | null;
  counties: CountyView[];
}

const hash = (a: number, b = 0): number => { let x = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b); x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; x = Math.imul(x, 0x297a2d39); x ^= x >>> 15; return (x >>> 0) / 4294967296; };
const merge = (l: [string, number][]): [string, number][] => { const m = new Map<string, number>(); for (const [b, k] of l) if (k > 0) m.set(b, (m.get(b) ?? 0) + k); return [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); };
/** Részeredmény: a végső arányok körül ingadozik, az ingadozás a feldolgozottsággal eltűnik. Az összeg változatlan. */
function partial(fin: [string, number][], p: number, amp: number, key: number): { b: string; x: number; j: number }[] {
  const sum = fin.reduce((a, c) => a + c[1], 0), raw = fin.map(([, v], j) => v * (1 + amp * (1 - p) * (2 * hash(key, 10 + j) - 1))), rs = raw.reduce((a, x) => a + x, 0) || 1;
  return fin.map(([b], j) => ({ b, x: Math.round((raw[j] * sum) / rs), j }));
}
const lead = (c: { b: string; x: number; j: number }[]): [string, number][] => [...c].sort((a, b) => b.x - a.x || a.j - b.j).map((q) => [q.b, q.x]);
/** Mikor mondható ki a győztes: minél nagyobb a különbség, annál korábban. */
const callAt = (fin: [string, number][]): number => clamp(1.02 - (fin.length > 1 ? (fin[0][1] - fin[1][1]) / 1000 : 1) * 4.2, 0.2, 0.985);

export class LocalNight {
  /** van-e a műsorhoz elég adat: a w.local állapot épp ennek a választásnak az eredménye */ readonly ok: boolean;
  readonly st: LocalState; readonly n: Nation; readonly day: number; readonly mixed: number[] = []; private last: LocalLast;
  private at: Float64Array; private len: Float64Array; private small: number[] = []; private totalV = 0; private capV = 0; private cache: NightView | null = null;
  /** megnevezhető-e a műsorban a dokumentált (valós) polgármester; hamis értéknél minden valós személy helyett általános megfogalmazás áll */ real = true;
  constructor(w: World, e: ElectionRecord) {
    const st = w.local; this.n = w.nation; this.day = e.day; this.ok = !!st && e.kind === 'local' && st.kind === 'sim' && st.day === e.day && !!st.last; this.st = st!; this.last = st?.last ?? { prev: {}, race: {}, inc: {}, lists: {}, capital: null };
    this.at = new Float64Array(ROWS.length); this.len = new Float64Array(ROWS.length); if (!this.ok) return;
    const lo = Math.log(60), hi = Math.log(150000);
    ROWS.forEach((r, i) => {
      // a kis települések korán, a városok később végeznek; a vegyes rendszerű településeken a számlálás hosszabb ideig tart
      const f = clamp((Math.log(Math.max(1, r.v)) - lo) / (hi - lo), 0, 1); this.at[i] = 0.05 + 0.86 * (0.72 * f + 0.28 * hash(i)); this.totalV += r.v; if (r.k === 1) this.capV += r.v;
      if (isMixed(r) && this.last.race[i]) { this.len[i] = 0.14 + 0.16 * hash(i, 1); this.mixed.push(i); } else this.small.push(i);
    });
    this.small.sort((a, b) => this.at[a] - this.at[b]); this.mixed.sort((a, b) => this.callTime(a) - this.callTime(b));
  }
  private prog(i: number, t: number): number { return this.len[i] ? clamp((t - (this.at[i] - this.len[i])) / this.len[i], 0, 1) : t >= this.at[i] ? 1 : 0; }
  private callTime(i: number): number { return this.at[i] - this.len[i] * (1 - callAt(this.last.race[i])); }
  /** a hivatalban lévő tömb helyett más tömb jelöltje nyert-e */
  isFlip(i: number): boolean { const a = this.last.prev[i] ?? '', b = this.st.mayor[i]; return !!a && a !== b && !(partyOfBloc(this.n, a) && partyOfBloc(this.n, a) === b); }
  /** a hivatalban lévő polgármester maradt-e; lost: indult, de alulmaradt */
  kept(i: number): boolean { return this.last.inc[i] === 0; }
  lost(i: number): boolean { return (this.last.inc[i] ?? -1) > 0; }
  /** a főváros: maradt-e a főpolgármester, alulmaradt-e, és valós, dokumentált személy-e a megválasztott */
  get capKept(): boolean { return this.last.capital?.inc === 0; }
  get capLost(): boolean { return (this.last.capital?.inc ?? -1) > 0; }
  get capPrev(): string { return this.last.capital?.prev ?? ''; }
  get capDocumented(): boolean { return capitalIsDocumented(this.st) && this.capKept; }
  /** megnevezhető-e a megválasztott főpolgármester: kitalált szereplő, vagy olyan valós személy, akinek a kezdőnapi tisztsége adattal igazolt */
  get capNamed(): boolean { return !capitalIsDocumented(this.st) || this.real && capitalIsConfirmed(this.st); }
  /** megnevezhető-e a megválasztott polgármester: kitalált szereplő, vagy olyan valós személy, akinek a kezdőnapi tisztsége adattal igazolt */
  named(i: number): boolean { return !mayorIsDocumented(this.st, i) || this.real && mayorIsConfirmed(this.st, i); }
  prev(i: number): string { return this.last.prev[i] ?? ''; }
  name(i: number): string { return mayorName(this.st, i); }
  /** a megválasztott polgármester valós, dokumentált személy-e (a kiinduló hivatalos eredmény győztese) */
  documented(i: number): boolean { return mayorIsDocumented(this.st, i); }
  /** egy nagyobb település polgármester-választásának állása a t pillanatban */
  race(i: number, t: number): Race {
    const fin = this.last.race[i] ?? [], p = this.prog(i, t), called = fin.length > 0 && p >= callAt(fin), c = partial(fin, p, 0.18, i);
    // kimondott eredménynél a sorrend már a végső
    if (called) { const xs = c.map((q) => q.x).sort((a, b) => b - a); c.forEach((q, j) => { q.x = xs[j]; }); }
    return { i, p, c: called ? c.map((q) => [q.b, q.x]) : lead(c), called };
  }
  view(t0: number): NightView {
    const t = Math.round(clamp(t0, 0, 1) * 4000) / 4000; if (this.cache && this.cache.t === t) return this.cache;
    const st = this.st, mayors: Record<string, number> = {}, towns: Record<string, number> = {}, districts: Record<string, number> = {}, called: number[] = [], flips: number[] = [], add = (o: Record<string, number>, k: string): void => { o[k] = (o[k] ?? 0) + 1; };
    let done = 0, v = 0, townsDone = 0, districtsDone = 0, capDone = 0; const cv: Record<string, [number, number]> = {};
    const county = (i: number, p: number): void => { const r = ROWS[i]; if (r.k === 2 || r.m === '01') return; const q = (cv[r.m] ??= [0, 0]); q[0] += r.v * p; q[1] += r.v; };
    for (const i of this.small) { const p = t >= this.at[i] ? 1 : 0; county(i, p); if (!p) continue; v += ROWS[i].v; if (st.mayor[i]) { done++; add(mayors, st.mayor[i]); } }
    for (const i of this.mixed) {
      const r = ROWS[i], p = this.prog(i, t); v += r.v * p; county(i, p); if (r.k === 1) capDone += r.v * p; if (p < callAt(this.last.race[i])) continue;
      const b = st.mayor[i]; done++; townsDone++; add(mayors, b); add(towns, b); called.push(i); if (r.k === 1) { districtsDone++; add(districts, b); } if (this.isFlip(i)) flips.push(i);
    }
    const counties: CountyView[] = COUNTIES.filter((c) => c.m !== '01').map((c) => {
      const q = cv[c.m] ?? [0, 1], p = q[1] ? q[0] / q[1] : 0, fin = this.last.lists[c.m] ?? [], final = p >= 0.9995, list = lead(partial(fin, p, 0.12, 5000 + +c.m)), size = (st.counties[c.m] ?? []).reduce((a, x) => a + x[1], 0) || c.s;
      const seats = final ? st.counties[c.m] ?? [] : p > 0 ? merge(countyListSeats(list.map(([, x]) => ({ votes: x })), size).seats.map((k, j) => [list[j][0], k])) : [];
      return { m: c.m, name: c.n, p, list: final ? fin : list, seats, size, final };
    });
    let capital: NightView['capital'] = null; const L = this.last.capital;
    if (L && st.capital) {
      const p = this.capV ? capDone / this.capV : 0, cl = L.race.length > 0 && p >= callAt(L.race), c = partial(L.race, p, 0.14, 9001); if (cl) { const xs = c.map((q) => q.x).sort((a, b) => b - a); c.forEach((q, j) => { q.x = xs[j]; }); }
      const final = p >= 0.9995, list = final ? L.list : lead(partial(L.list, p, 0.12, 9002));
      const seats = final ? st.capital.seats : capitalRule(this.day) === 'list' && p > 0 ? merge(capitalListSeats(list.map(([, x]) => ({ votes: x }))).seats.map((k, j) => [list[j][0], k])) : null;
      capital = { p, c: cl ? c.map((q) => [q.b, q.x]) : lead(c), called: cl, list, seats };
    }
    return (this.cache = { t, counted: this.totalV ? v / this.totalV : 0, done, total: st.mayor.filter((b) => b).length, mayors, towns, townsDone, townsTotal: this.mixed.length, districts, districtsDone, districtsTotal: this.mixed.filter((i) => ROWS[i].k === 1).length, called, flips, capital, counties });
  }
}
