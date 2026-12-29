/**
 * Valós politikusok dokumentált ideológiai besorolása és annak tengelyértékei.
 * Forrás: Wikidata (CC0), a „politikai ideológia” (P1142) és a „politikai irányultság” (P1387) állítások (data/people/stances.json,
 * előállítja: tools/data/stances.mjs). A besorolás a Wikidata szerkesztőinek besorolása, nem a személy önmeghatározása és nem a program állítása.
 * A tengelyértékek a program modellbecslései (tools/data/ideology-map.json): a kijelzésben becslésként kell jelölni őket.
 * Személyiségjegy, értékelés vagy életrajzból levont következtetés itt nincs; akiről a forrás nem mond semmit, arról ez a modul sem.
 * Tiszta függvények: a motor állapotát nem olvassák és nem módosítják.
 */
import stancesJson from '../../data/people/stances.json' with { type: 'json' };

/** Egy dokumentált állítás: i = a Wikidata-elem; a: 1 = politikai irányultság (P1387), különben ideológia (P1142); s, e = kezdet és vég, t = időpont; r: 1 = a Wikidatában forráshivatkozás is áll mellette. */
export interface StanceItem { i: string; a?: 1; s?: string; e?: string; t?: string; r?: 1 }
/** Egy ideológiai tétel: v = a négy irány-tengely becsült értéke (0…100, null = a tétel arról a tengelyről nem mond semmit); own: 1 = a magyar megnevezés a programé; x = miért nincs tengelyértéke. */
export interface IdeologyDef { en: string; hu: string; own?: 1; v: (number | null)[]; pop?: number; rad?: number; x?: string }
interface Coverage { n: number; own: number; party: number }
interface StancesFile {
  status: string; mapping: string; source: string; url: string; license: string; retrieved: string; note: string; axes: string[];
  coverage: Record<'hu' | 'world' | 'hist' | 'all', Coverage>; checked: { deprecated: number[]; beforeCareer: number; duplicates: number[]; parties: Record<string, number> };
  ideologies: Record<string, IdeologyDef>; reasons: Record<string, string>; excluded: Record<string, { en: string; hu?: string; why: string; n: number[] }>;
  people: Record<string, StanceItem[]>; party: Record<string, { p: string; s?: string; e?: string }>; parties: Record<string, { n: string; i: StanceItem[] }>;
}
export const STANCES = stancesJson as unknown as StancesFile;
/** A tengelyek sorrendje a `v` tömbben; megegyezik a pártprofil első négy dimenziójával (dims.ts: AXES). */
export const STANCE_AXES = ['econ', 'soc', 'auth', 'nat'] as const;
/** Kijelzéshez: a forrás és a becslés megnevezése, hogy a felület mindenütt ugyanúgy jelölje. */
export const STANCE_NOTE = {
  own: 'dokumentált besorolás (a Wikidata szerkesztőinek besorolása; nem a személy önmeghatározása)',
  party: 'a személy pártjának dokumentált besorolása (Wikidata); nem a személy saját álláspontja',
  axes: 'a tengelyértékek a program becslései a dokumentált besorolásból',
} as const;

export interface StanceSrc { id: string; hu: string; en: string; kind: 'ideológia' | 'irányultság'; mapped: boolean; own?: true; cited?: true; from?: string; until?: string }
/**
 * v: a négy irány-tengely 0…1 közötti modellértéke (null, ha egyik dokumentált tétel sem szól a tengelyről); n: tengelyenként hány tétel áll az érték mögött
 * (egyetlen tételre támaszkodó érték gyenge alap); pop, rad: 0…1, csak ha a tételek maguk populizmust, illetve radikalizmust vagy mérsékletet jelölnek; src: a dokumentált tételek a kijelzéshez.
 */
export interface Stance { v: (number | null)[]; n: number[]; pop?: number; rad?: number; src: StanceSrc[] }
/** party.former: a tagság a forrás szerint már lezárult (a megadott nap előtt, nap nélkül: a lekérdezés előtt); ilyenkor a párt a személy LEGUTÓBBI, nem a jelenlegi pártja. */
export interface PartyStance extends Stance { party: { id: string; name: string; since?: string; until?: string; former?: true } }

export const ideologyDef = (id: string): IdeologyDef | undefined => (Object.hasOwn(STANCES.ideologies, id) ? STANCES.ideologies[id] : undefined);
/**
 * Érvényes-e az állítás a megadott napon (éééé-hh-nn). Nap nélkül a forrás szerint le nem zárt állítások érvényesek.
 * Az időponttal (t) rögzített állítás attól a naptól számít; a dátum nélküli állítás minden napra érvényes.
 */
export const stanceValid = (it: StanceItem, day?: string): boolean => (day ? (it.s ?? it.t ?? '') <= day && (!it.e || day <= it.e) : !it.e);
const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
/**
 * Dokumentált tételek összevonása: tengelyenként a megfeleltetett értékek egyszerű átlaga (minden tétel egyforma súllyal).
 * `undefined`, ha a megadott napon egy tétel sem érvényes.
 */
export function stanceFrom(items: StanceItem[], day?: string): Stance | undefined {
  const src: StanceSrc[] = [], ax: number[][] = STANCE_AXES.map(() => []), pop: number[] = [], rad: number[] = [];
  for (const it of items) {
    const d = ideologyDef(it.i); if (!d || !stanceValid(it, day)) continue;
    d.v.forEach((x, k) => { if (x !== null) ax[k].push(x / 100); }); if (d.pop !== undefined) pop.push(d.pop / 100); if (d.rad !== undefined) rad.push(d.rad / 100);
    const from = it.s ?? it.t;
    src.push({ id: it.i, hu: d.hu, en: d.en, kind: it.a ? 'irányultság' : 'ideológia', mapped: !d.x, ...(d.own ? { own: true as const } : {}), ...(it.r ? { cited: true as const } : {}), ...(from ? { from } : {}), ...(it.e ? { until: it.e } : {}) });
  }
  if (!src.length) return undefined;
  return { v: ax.map((l) => (l.length ? mean(l) : null)), n: ax.map((l) => l.length), ...(pop.length ? { pop: mean(pop) } : {}), ...(rad.length ? { rad: mean(rad) } : {}), src };
}
/**
 * A valós személy SAJÁT dokumentált ideológiai besorolása és az abból becsült tengelyértékek.
 * `undefined`, ha a személyről a forrás nem közöl besorolást (ez a személyek nagy többsége): ilyenkor a program semmit nem feltételez róla.
 */
export function stanceOfReal(q: string | null | undefined, day?: string): Stance | undefined {
  const l = q && Object.hasOwn(STANCES.people, q) ? STANCES.people[q] : undefined; return l ? stanceFrom(l, day) : undefined;
}
/**
 * Pártszintű háttér: a személy Wikidata szerinti jelenlegi vagy legutóbbi pártjának dokumentált besorolása. Ez NEM a személy saját álláspontja,
 * és a párt mai besorolását tükrözi (történelmi kezdőnapra nem feltétlenül érvényes). `undefined`, ha nincs ilyen adat, vagy ha a megadott nap a dokumentált belépés előtti.
 * Lezárult tagságnál az eredmény `party.former` jelzést kap: a hívó döntse el, megjeleníti-e a legutóbbi pártot.
 */
export function partyStanceOfReal(q: string | null | undefined, day?: string): PartyStance | undefined {
  const m = q && Object.hasOwn(STANCES.party, q) ? STANCES.party[q] : undefined, p = m && Object.hasOwn(STANCES.parties, m.p) ? STANCES.parties[m.p] : undefined;
  if (!m || !p || (day && m.s && day < m.s)) return undefined;
  const s = stanceFrom(p.i, day), former = !!m.e && (!day || day > m.e);
  return s ? { ...s, party: { id: m.p, name: p.n, ...(m.s ? { since: m.s } : {}), ...(m.e ? { until: m.e } : {}), ...(former ? { former: true as const } : {}) } } : undefined;
}
