/**
 * Nemzetközi kapcsolatok: közös állapot és segédek.
 * A modul eseményei a világ állapotából következnek (viszonyok, kereskedelmi súlyok, háborúk, válságok, kormányváltások),
 * és vissza is hatnak rá (gazdasági sokkok, viszonyok, vándorlás, tagságok). A szereplők országok és szervezetek:
 * a modul valós személyről semmit nem állít, vezetőt név szerint nem említ.
 */
import type { Country, CountryId, Intl, IntlKind, NewsTopic, World } from '../world/types.ts';
import { COUNTRIES, ROW, type CountryRow } from '../world/data.ts';
import { distKm } from '../world/build.ts';
import { relation, weightOf } from '../world/diplomacy.ts';
import { news, relKey } from '../game/context.ts';
import { clamp } from '../core/dmath.ts';
import { cap, fixArt } from '../i18n/hungarian.ts';
import { seedIntl } from './seed.ts';

export const VERSION = 1;
/** Ország vagy szervezet magyar neve. */
export const NM = (id: string): string => (id === 'EU' ? 'Európai Unió' : ROW.get(id)?.hu ?? id);
const SOV: CountryRow[] = COUNTRIES.filter((r) => r.sov);

/** A nemzetközi állapot; ha hiányzik (új játék vagy régi mentés), létrejön, és betöltődnek a kezdőnapon érvényes dokumentált tételek. */
export function intlOf(w: World): Intl {
  if (w.intl) return w.intl;
  const pop0: Record<string, number> = {}, gov: Record<string, number> = {};
  for (const c of Object.values(w.countries)) { pop0[c.id] = Math.round(c.demo.pop * 1e4) / 1e4; gov[c.id] = c.govNo; }
  w.intl = { v: VERSION, seq: 1, sanctions: [], pacts: [], disputes: [], crises: [], log: [], eu: { dossiers: [], votes: [], cand: {}, mff: { from: 0, to: 0, size: 1.1, round: 0, done: true }, last: {} }, next: {}, summits: [], trade: {}, fp: {}, gov, migr: {}, flow: {}, away: {}, groups: {}, pop0, m: { gw: 0.03, low: 0, high: 0 } };
  seedIntl(w, w.intl);
  return w.intl;
}
export const uidI = (I: Intl, p: string): string => p + I.seq++;

// ---------- országok, oldalak, távolság ----------
export const isEU = (c: Country | undefined): boolean => !!c && c.orgs.includes('EU');
export const euList = (w: World): Country[] => Object.values(w.countries).filter(isEU);
/** A kereskedelempolitika alanya: az uniós tagállamok helyett az Unió tárgyal. */
export const sideOf = (w: World, id: CountryId): string => (isEU(w.countries[id]) ? 'EU' : id);
export const membersOf = (w: World, side: string): CountryId[] => (side === 'EU' ? euList(w).map((c) => c.id) : w.countries[side] ? [side] : []);
export const hasSide = (w: World, side: string, id: CountryId): boolean => (side === 'EU' ? isEU(w.countries[id]) : side === id);
const distCache = new Map<string, number>();
/** Távolság kilométerben a fővárosok között (ha a főváros helye nem ismert, az ország középpontjától): a nagy kiterjedésű országoknál a középpont félrevezető volna. */
export function dist(a: CountryId, b: CountryId): number {
  const k = relKey(a, b), h = distCache.get(k); if (h !== undefined) return h;
  const x = ROW.get(a), y = ROW.get(b); if (!x || !y) return 20000;
  const P = (r: CountryRow) => ({ lon: r.cap?.[1] ?? r.lon, lat: r.cap?.[2] ?? r.lat }) as CountryRow, v = distKm(P(x), P(y)); distCache.set(k, v); return v;
}
export const pcOf = (c: Country): number => c.eco.real / Math.max(1e-6, c.demo.pop);
export const atWar = (w: World, id: CountryId): boolean => w.wars.some((x) => x.intensity > 0 && (x.a === id || x.b === id));
/** A legnagyobb gazdaságok (nominális GDP szerint), a legnagyobb elöl. */
export const bigOnes = (w: World, n: number): Country[] => Object.values(w.countries).sort((a, b) => b.eco.gdp - a.eco.gdp).slice(0, n);

// ---------- kereskedelmi súlyok ----------
const g0 = (r: CountryRow): number => Math.max(0.05, r.gdp?.[1] ?? (r.ppp?.[1] ?? 2) * 0.45);
/** A becsült részesedések gyorsítótára világonként külön él: a történelmi kezdőpontok országlistája és partnerei eltérnek. */
const shareCaches = new WeakMap<World, { share: Map<string, number>; norm: Map<string, number> }>();
/**
 * b részesedése a kivitelében. A forrás öt legnagyobb partnere dokumentált; a többi pár becslés:
 * a maradék kivitel a gazdaság méretével egyenes, a távolsággal fordított arányban oszlik el (gravitációs közelítés).
 * A kiinduló adatokból számol, ezért játék közben nem változik: a változást a szorzó (tradeMult) hordozza.
 */
export function share(w: World, a: CountryId, b: CountryId): number {
  const A = w.countries[a]; if (!A || a === b || !w.countries[b]) return 0;
  const l = A.partners.find((x) => x[0] === b); if (l) return l[1];
  let cc = shareCaches.get(w); if (!cc) { cc = { share: new Map(), norm: new Map() }; shareCaches.set(w, cc); } const shareCache = cc.share, normCache = cc.norm;
  const k = a + '>' + b, h = shareCache.get(k); if (h !== undefined) return h;
  const ra = ROW.get(a), rb = ROW.get(b); if (!ra || !rb) return 0;
  const listed = A.partners.reduce((s, x) => s + x[1], 0), rest = clamp(1 - listed, 0.08, 1), low = A.partners.reduce((s, x) => Math.min(s, x[1]), 1);
  let G = normCache.get(a);
  if (G === undefined) { G = 0; const L = new Set(A.partners.map((x) => x[0])); for (const r of SOV) if (r.id !== a && !L.has(r.id) && w.countries[r.id]) G += g0(r) / Math.max(400, distKm(ra, r)); normCache.set(a, G); }
  const v = G > 0 ? Math.min(low, (rest * (g0(rb) / Math.max(400, distKm(ra, rb)))) / G) : 0;
  shareCache.set(k, v); return v;
}
/** Egy oldal (ország vagy az Unió) kivitelének aránya a másik oldal felé: az Uniónál a tagállamok GDP-vel súlyozott átlaga, az Unió felé a tagállamok összege. */
export function link(w: World, A: string, B: string): number {
  const ma = membersOf(w, A), mb = membersOf(w, B); let s = 0, g = 0;
  for (const a of ma) { const wa = w.countries[a].eco.gdp; let x = 0; for (const b of mb) x += share(w, a, b); s += wa * x; g += wa; }
  return g ? s / g : 0;
}
/** A kétoldalú kereskedelem szorzója a kiinduló szinthez képest. */
export const tradeMult = (w: World, a: CountryId, b: CountryId): number => w.intl?.trade[relKey(a, b)] ?? 1;

// ---------- viszonyok ----------
/** Két oldal viszonya: az Uniónál a hat legnagyobb tagállam GDP-vel súlyozott átlaga. */
export function relS(w: World, A: string, B: string): number {
  const top = (s: string): CountryId[] => (s === 'EU' ? euList(w).sort((x, y) => y.eco.gdp - x.eco.gdp).slice(0, 6).map((c) => c.id) : membersOf(w, s));
  let s = 0, g = 0; for (const a of top(A)) for (const b of top(B)) { if (a === b) continue; const q = w.countries[a].eco.gdp * w.countries[b].eco.gdp; s += q * relation(w, a, b); g += q; }
  return g ? s / g : 0;
}
export function bump(w: World, a: CountryId, b: CountryId, v: number): void { if (a === b || !w.countries[a] || !w.countries[b]) return; const k = relKey(a, b); w.rel[k] = clamp((w.rel[k] ?? 0) + v, -100, 100); }
/** A kormány külpolitikai iránya: −1 különutas, +1 a közös fellépés híve. A kezdő kormányoké adat híján 0; a játékban hivatalba lépő kormányoké a szimuláció értéke. */
export const fp = (w: World, id: CountryId): number => w.intl?.fp[id] ?? 0;
/** A kormányok költségvetési és intézményi irányának hasonlósága (−1…1). */
export function affinity(w: World, a: CountryId, b: CountryId): number {
  const A = w.countries[a], B = w.countries[b]; if (!A || !B) return 0;
  return 1 - (Math.abs(A.policyStance.fiscal - B.policyStance.fiscal) + Math.abs(A.policyStance.reform - B.policyStance.reform) + Math.abs(fp(w, a) - fp(w, b))) / 2.4;
}

// ---------- krónika és hírek ----------
/** Mennyire tartozik egy esemény a játszott ország híreihez: a saját ügy a legfontosabb, az Unió ügyei a tagállamban, egyébként az érintettek súlya. */
export function relevance(w: World, ids: string[], pair = false): number {
  const v: number[] = [];
  for (const id of ids) { if (id === w.focus) return 0.78; if (id === 'EU') v.push(isEU(w.countries[w.focus]) ? 0.62 : 0.36); else if (w.countries[id]) v.push(weightOf(w, id)); }
  if (!v.length) return 0.1; v.sort((a, b) => b - a);
  return pair && v.length > 1 ? (v[0] + v[1]) / 2 : v[0];
}
/** Bejegyzés a nemzetközi krónikába; ha elég fontos a játszott ország szempontjából, hír is lesz belőle. */
export function tellI(w: World, k: IntlKind, title: string, body: string, o: { c?: string[]; w?: number; tone?: number; topic?: NewsTopic; pair?: boolean; quiet?: boolean } = {}): void {
  const I = intlOf(w), ids = (o.c ?? []).filter((x) => x !== 'EU'), wt = o.w ?? relevance(w, o.c ?? [], o.pair);
  I.log.push({ day: w.day, k, text: cap(fixArt(title)), c: ids.length ? ids : undefined, w: Math.round(wt * 100) / 100 });
  if (I.log.length > 900) I.log = I.log.filter((x, i) => x.w >= 0.55 || i >= I.log.length - 600);
  if (!o.quiet && wt >= 0.33) news(w, { topic: o.topic ?? (k === 'crisis' ? 'economy' : k === 'migr' || k === 'un' ? 'world' : 'diplomacy'), w: Math.min(0.92, wt), title, body, country: ids.find((x) => x !== w.focus), tone: o.tone ?? 0, data: { intl: k } });
}
/** Magyar felsorolás: „A, B és C”. */
export const list = (l: string[]): string => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' és ' + l[l.length - 1]);
export const names = (ids: CountryId[], max = 4): string => (ids.length > max ? list(ids.slice(0, max).map(NM)) + ` (és további ${ids.length - max})` : list(ids.map(NM)));
