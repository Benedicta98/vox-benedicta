/**
 * Az önkormányzati választás éjszakája: a szimulált végeredmény megnyitása településről településre.
 * A végeredményt a települési szimuláció adja (src/local/sim.ts, w.local); itt csak a bemutatás sorrendje készül.
 * Nem szavazatszámlálás: minden megnyitott település, közgyűlés és a főváros rögtön a végleges eredményével jelenik meg,
 * részeredmény, feldolgozottság és becslés nincs. A közgyűlési helyek mindig a végleges kiosztásból valók.
 */
import type { ElectionRecord, LocalLast, LocalState, Nation, World } from '../world/types.ts';
import { clamp } from '../core/dmath.ts';
import { type Order, type Reveal, type RevUnit, sortUnits } from '../politics/reveal.ts';
import { COUNTIES, COUNTY_OF, MAZ, ROWS, fullName, isMixed } from './data.ts';
import { capitalIsConfirmed, capitalIsDocumented, mayorIsConfirmed, mayorIsDocumented, mayorName, partyOfBloc } from './sim.ts';

/**
 * A bemutató lépései: small = egy vármegye tízezer lakos alatti települései együtt (csak a győztes jelölő szervezet),
 * town = egy nagyobb település vagy fővárosi kerület, county = egy vármegyei közgyűlés, mayor = a főpolgármester, assembly = a Fővárosi Közgyűlés.
 */
export type LocalStep = { k: 'small'; m: string; ids: number[] } | { k: 'town'; i: number } | { k: 'county'; m: string } | { k: 'mayor' } | { k: 'assembly' };
/** Egy polgármester-választás végeredménye: jelöltek [tömb, ezrelék], a győztes elöl. */
export interface Race { i: number; c: [string, number][]; margin: number }
export interface CountyView { m: string; name: string; /** megnyitottuk-e már; addig a helyek nem láthatók */ open: boolean; seats: [string, number][]; list: [string, number][]; size: number }
export interface NightView {
  /** megnyitott lépések száma és az összes lépés */ step: number; steps: number;
  /** a megnyitott polgármesteri székek: szám, összes, tömbönként */ done: number; total: number; mayors: Record<string, number>;
  /** a tízezer lakos fölötti települések és a fővárosi kerületek közül a megnyitottak */ towns: Record<string, number>; townsDone: number; townsTotal: number;
  /** ebből a fővárosi kerületek */ districts: Record<string, number>; districtsDone: number; districtsTotal: number;
  /** a megnyitott nagyobb települések a megnyitás sorrendjében, és közülük azok, ahol más tömb jelöltje nyert, mint legutóbb */ called: number[]; flips: number[];
  /** a főváros: null, amíg a főpolgármester-választás eredményét nem nyitottuk meg; seats: null, amíg a közgyűlést nem */ capital: { race: [string, number][]; list: [string, number][]; seats: [string, number][] | null } | null;
  counties: CountyView[]; countiesDone: number; last: LocalStep | null; complete: boolean;
}

const marginOf = (c: [string, number][]): number => (c[0]?.[1] ?? 0) - (c[1]?.[1] ?? 0);
/** a műsoridő felosztása: kis települések, nagyobb települések, vármegyék, főváros */
const PACE: [number, LocalStep['k'][]][] = [[0.14, ['small']], [0.6, ['town']], [0.9, ['county']], [1, ['mayor', 'assembly']]];

export class LocalNight {
  /** van-e a műsorhoz elég adat: a w.local állapot épp ennek a választásnak az eredménye */ readonly ok: boolean;
  readonly st: LocalState; readonly n: Nation; readonly day: number;
  /** a nagyobb települések a megnyitás sorrendjében: a legszorosabbak a végén */ readonly mixed: number[] = [];
  readonly steps: LocalStep[] = []; private last: LocalLast; private cache: NightView | null = null;
  /** megnevezhető-e a műsorban a dokumentált (valós) polgármester; hamis értéknél minden valós személy helyett általános megfogalmazás áll */ real = true;
  constructor(w: World, e: ElectionRecord) {
    const st = w.local; this.n = w.nation; this.day = e.day; this.ok = !!st && e.kind === 'local' && st.kind === 'sim' && st.day === e.day && !!st.last; this.st = st!; this.last = st?.last ?? { prev: {}, race: {}, inc: {}, lists: {}, capital: null };
    if (!this.ok) return;
    const small = new Map<string, number[]>();
    ROWS.forEach((r, i) => { if (isMixed(r) && this.last.race[i]) this.mixed.push(i); else (small.get(r.m) ?? small.set(r.m, []).get(r.m)!).push(i); });
    this.mixed.sort((a, b) => marginOf(this.last.race[b]) - marginOf(this.last.race[a]) || a - b);
    const by = [...COUNTIES].sort((a, b) => a.n.localeCompare(b.n, 'hu'));
    for (const c of by) { const ids = small.get(c.m); if (ids?.length) this.steps.push({ k: 'small', m: c.m, ids }); }
    for (const i of this.mixed) this.steps.push({ k: 'town', i });
    for (const c of by) if (c.m !== '01') this.steps.push({ k: 'county', m: c.m });
    if (this.last.capital && st!.capital) this.steps.push({ k: 'mayor' }, { k: 'assembly' });
  }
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
  /** egy nagyobb település polgármester-választásának végeredménye */
  race(i: number): Race { const c = this.last.race[i] ?? []; return { i, c, margin: marginOf(c) }; }
  /** a t ∈ [0,1] műsoridőhöz tartozó lépésszám: minden szakasz a saját időkeretén belül egyenletesen halad */
  stepAt(t0: number): number {
    const t = clamp(t0, 0, 1); let a = 0, n = 0;
    for (const [b, ks] of PACE) { const k = this.steps.filter((s) => ks.includes(s.k)).length; if (t < b) return n + Math.floor((k * (t - a)) / (b - a) + 1e-9); n += k; a = b; }
    return this.steps.length;
  }
  view(t: number): NightView { return this.at(this.stepAt(t)); }
  /** az állás `step` megnyitott lépés után */
  at(step: number): NightView {
    const k = Math.max(0, Math.min(this.steps.length, Math.floor(step))); if (this.cache && this.cache.step === k) return this.cache;
    const st = this.st, mayors: Record<string, number> = {}, towns: Record<string, number> = {}, districts: Record<string, number> = {}, called: number[] = [], flips: number[] = [], open = new Set<string>(), add = (o: Record<string, number>, b: string): void => { o[b] = (o[b] ?? 0) + 1; };
    let done = 0, districtsDone = 0, mayor = false, assembly = false;
    for (const s of this.steps.slice(0, k)) {
      if (s.k === 'small') { for (const i of s.ids) if (st.mayor[i]) { done++; add(mayors, st.mayor[i]); } }
      else if (s.k === 'town') { const b = st.mayor[s.i]; done++; add(mayors, b); add(towns, b); called.push(s.i); if (ROWS[s.i].k === 1) { districtsDone++; add(districts, b); } if (this.isFlip(s.i)) flips.push(s.i); }
      else if (s.k === 'county') open.add(s.m); else if (s.k === 'mayor') mayor = true; else assembly = true;
    }
    const counties: CountyView[] = COUNTIES.filter((c) => c.m !== '01').map((c) => { const seats = st.counties[c.m] ?? [], o = open.has(c.m); return { m: c.m, name: c.n, open: o, seats: o ? seats : [], list: o ? this.last.lists[c.m] ?? [] : [], size: seats.reduce((a, x) => a + x[1], 0) || c.s }; });
    const C = this.last.capital;
    return (this.cache = {
      step: k, steps: this.steps.length, done, total: st.mayor.filter((b) => b).length, mayors, towns, townsDone: called.length, townsTotal: this.mixed.length, districts, districtsDone, districtsTotal: this.mixed.filter((i) => ROWS[i].k === 1).length, called, flips,
      capital: mayor && C && st.capital ? { race: C.race, list: assembly ? C.list : [], seats: assembly ? st.capital.seats : null } : null, counties, countiesDone: open.size, last: this.steps[k - 1] ?? null, complete: k >= this.steps.length,
    });
  }
}

/** A tízezer lakos fölötti települések és a fővárosi kerületek polgármester-választása a választási központ bemutatójához; null, ha nincs részletes adat. */
export function townReveal(w: World, e: ElectionRecord, order: Order = 'margin'): Reveal | null {
  const N = new LocalNight(w, e); if (!N.ok || !N.mixed.length) return null; const st = N.st, seats: Record<string, number> = {};
  const units = N.mixed.map((i): RevUnit => {
    const r = ROWS[i], c = N.race(i).c, b = st.mayor[i], prev = N.prev(i); seats[b] = (seats[b] ?? 0) + 1;
    return { id: 't' + i, name: fullName(r), seat: '', region: 'HU-' + MAZ[r.m], regionName: r.m === '01' ? 'Budapest' : COUNTY_OF.get(r.m)?.n ?? '', electors: r.v, winner: b, shares: c.map(([p, v]): [string, number] => [p, v / 1000]), top: c[0]?.[0] ?? null, margin: N.race(i).margin / 1000, prev: prev || null, flip: N.isFlip(i) };
  });
  return { id: e.id, kind: 'local', simulated: e.simulated, family: 'fptp', reason: null, units: sortUnits(N.mixed.map((i) => 't' + i), units, order), order, orders: ['margin', 'region', 'alpha', 'size'], tail: [], steps: units.length, unitSeats: seats, rest: {}, seats, list: {}, total: units.length, maj: Math.floor(units.length / 2) + 1, hasShares: true };
}
