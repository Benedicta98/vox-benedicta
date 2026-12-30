/**
 * Szakmai (művészeti és pedagógiai) profil: tizenöt dimenzió, mindegyik 0…1 közötti érték vagy ISMERETLEN (null).
 *
 * Három réteg, amelyet a program végig külön tart:
 *   1. dokumentált megnyilvánulás – valós oktató nyilvános interjúja, írása, mesterkurzusa vagy dokumentált gyakorlata, szó szerinti idézettel
 *      és forrással (a kutatási réteg „profiles” szakasza; a játék csak olvassa);
 *   2. modellbecslés – a megnyilvánulásokból rögzített szabállyal számolt érték (tools/research/profil.mjs), indoklással; amihez nincs
 *      megnyilvánulás, az ismeretlen marad, nem semleges és nem elutasító;
 *   3. szimulált állapot – a szereplő `ap` tömbje a játékban: a kezdőnapon a modellbecslés másolata, utána a szimuláció eseményei mozdítják.
 *      A dokumentált érték ettől nem változik; a felület a kettőt egymás mellett, megkülönböztetve mutatja.
 *
 * Generált szereplő profilja a jellemvonásaiból, az álláspontjából és az érdeklődéséből képzett érték (minden dimenziója ismert).
 * Valós személy ismeretlen dimenziója a játék végéig ismeretlen marad: a program nem ad a szájába véleményt. Az ilyen szavazó a műfaji
 * kérdésekben nem vesz részt a szavazásban, a többi kérdésben – mint eddig – a tanszéke vonalát követi.
 */
import { clamp, hashString } from '../engine/index.ts';
import { NPD, PD, TR } from './dims.ts';
import type { P } from './types.ts';

export const ADIMS = ['trad', 'rep', 'vers', 'techd', 'interp', 'improv', 'hip', 'flex', 'popview', 'film', 'genres', 'cross', 'popint', 'aud', 'prim'] as const;
export type ADim = (typeof ADIMS)[number];
export const AD = Object.fromEntries(ADIMS.map((d, i) => [d, i])) as Record<ADim, number>;
export const NAD = ADIMS.length;
export type AP = (number | null)[];
export const ADIM: Record<ADim, { name: string; lo: string; hi: string; group: 'ped' | 'genre'; /** megítélést kifejező dimenzió: csak saját megnyilvánulásból becsülhető */ opinion?: boolean }> = {
  trad: { name: 'Hagyomány és innováció', lo: 'hagyományőrző', hi: 'újító', group: 'ped' },
  rep: { name: 'Repertoárbeli nyitottság', lo: 'szűk törzsrepertoár', hi: 'széles, kortárs és ritkán játszott művek is', group: 'ped' },
  vers: { name: 'Specializáció és sokoldalúság', lo: 'specialista', hi: 'sokoldalú előadó és alkotó', group: 'ped' },
  techd: { name: 'Technikai követelmények', lo: 'engedékeny', hi: 'szigorú', group: 'ped' },
  interp: { name: 'Interpretációs szabadság', lo: 'kottahű, kötött', hi: 'szabad, egyéni', group: 'ped' },
  improv: { name: 'A rögtönzés és a komponálás szerepe', lo: 'mellékes', hi: 'központi', group: 'ped' },
  hip: { name: 'Történetileg informált előadásmód', lo: 'nem tekinti mércének', hi: 'elkötelezett híve', group: 'ped' },
  flex: { name: 'Pedagógiai rugalmasság', lo: 'egységes követelmény és módszer', hi: 'a hallgatóhoz igazított út', group: 'ped' },
  popview: { name: 'A klasszikus és a populáris zene viszonya', lo: 'értékkülönbséget lát', hi: 'egyenrangúnak tekinti', group: 'genre', opinion: true },
  film: { name: 'A filmzene művészeti értéke', lo: 'alkalmazott zenének tartja', hi: 'önálló művészetnek tartja', group: 'genre', opinion: true },
  genres: { name: 'Nyitottság a jazz, a rock, az elektronikus és a könnyűzene iránt', lo: 'távolságtartó', hi: 'nyitott', group: 'genre' },
  cross: { name: 'Műfajközi együttműködés', lo: 'nem támogatja', hi: 'támogatja, maga is műveli', group: 'genre' },
  popint: { name: 'Populáris művek a hangversenyen és az oktatásban', lo: 'kívül tartaná', hi: 'beemelné', group: 'genre' },
  aud: { name: 'Művészeti autonómia és közönségközpontúság', lo: 'a művészi mérce az első', hi: 'a közönség igénye az első', group: 'genre', opinion: true },
  prim: { name: 'A klasszikus zene kulturális elsőbbsége', lo: 'nem vall elsőbbséget', hi: 'elsőbbséget vall', group: 'genre', opinion: true },
};
const r3 = (x: number): number => Math.round(x * 1000) / 1000;
const c = (x: number): number => clamp(x, 0.03, 0.97);
export const knownCount = (ap: AP | null | undefined): number => (ap ? ap.reduce((a: number, x) => a + (x == null ? 0 : 1), 0) : 0);
export const apOf = (p: P | undefined | null): AP | null => (p?.ap && p.ap.length === NAD ? p.ap : null);

// ---------------------------------------------------------------- a profil és a pedagógiai tér
/** Melyik profildimenzió melyik pedagógiai dimenzióról mond valamit (súllyal), és mekkora az eltérítés ereje. A többi pedagógiai dimenzióban a tanszék vonala marad. */
const TO_POS: [number, [ADim, number][], /** a skála közepétől mért eltérés hányszorosa lesz az elmozdulás a tanszék vonalától */ number][] = [
  [PD.canon, [['rep', 1]], 0.7], [PD.auton, [['flex', 1], ['interp', 1]], 0.7], [PD.creat, [['improv', 1]], 0.7],
  [PD.breadth, [['vers', 1]], 0.7], [PD.select, [['techd', 1]], 0.4], [PD.reform, [['trad', 1]], 0.7],
];
/**
 * Egy valós oktató helye a pedagógiai térben: a tanszéke vonala, a profilja ismert dimenziói mentén eltérítve. Az eltérítés a profilérték és a skála
 * közepe közti különbséggel arányos: a közép (50) azt jelenti, hogy a megnyilvánulások egyik irányba sem mutatnak, ilyenkor az oktató a tanszéke vonalán marad.
 */
export function apToPos(line: readonly number[], ap: AP): number[] {
  const v = line.slice(0, NPD);
  for (const [k, src, gain] of TO_POS) { let s = 0, w = 0; for (const [d, ww] of src) { const x = ap[AD[d]]; if (x != null) { s += ww * x; w += ww; } } if (w) v[k] = r3(clamp(line[k] + gain * (s / w - 0.5), 0.02, 0.98)); }
  return v;
}

// ---------------------------------------------------------------- műfaji kérdések
export type Topic = 'pop' | 'film' | 'cross' | 'jazz' | 'early';
/** Egy kérdésben mely dimenziók számítanak: [dimenzió, súly, fordított-e]; a `core` közül legalább egynek ismertnek kell lennie, különben nincs álláspont. */
export const TOPIC: Record<Topic, { use: [ADim, number, boolean?][]; core: ADim[] }> = {
  // a populáris művek arányáról csak az foglal állást, akinek magáról a kérdésről (a beemelésről vagy a két zenei világ viszonyáról) ismert az álláspontja;
  // a műfaji nyitottság, a közönséghez való viszony és a klasszikus zene elsőbbségéről vallott nézet csak árnyalja ezt
  pop: { use: [['popint', 2], ['popview', 1], ['genres', 1], ['prim', 1, true], ['aud', 0.5]], core: ['popint', 'popview'] },
  film: { use: [['film', 2], ['popint', 1], ['aud', 0.5]], core: ['film', 'popint'] },
  cross: { use: [['cross', 2], ['genres', 1], ['vers', 0.5]], core: ['cross'] },
  jazz: { use: [['genres', 2], ['cross', 1], ['improv', 0.5]], core: ['genres', 'cross'] },
  early: { use: [['hip', 2], ['rep', 0.5]], core: ['hip'] },
};
export const TOPIC_HU: Record<Topic, string> = { pop: 'populáris zene a műsorban és az oktatásban', film: 'filmzene a műsorban és az oktatásban', cross: 'műfajközi együttműködés', jazz: 'jazz és rögtönzött zene', early: 'régizene, historikus előadásmód' };
/** Álláspont egy műfaji kérdésben 0…1 (0,5 fölött támogató), vagy null, ha a kérdésről nincs ismert álláspont. */
export function topicView(ap: AP | null, t: Topic): number | null {
  if (!ap) return null; const T = TOPIC[t]; if (!T.core.some((d) => ap[AD[d]] != null)) return null;
  let s = 0, w = 0; for (const [d, ww, inv] of T.use) { const x = ap[AD[d]]; if (x != null) { s += ww * (inv ? 1 - x : x); w += ww; } }
  return w ? s / w : null;
}
/** Mekkora arányt tartana helyesnek a műsorban valaki, akinek a kérdésről `x` az álláspontja (0…0,25). Modellfeltevés. */
export const wantShare = (x: number): number => 0.25 * Math.pow(clamp((x - 0.3) / 0.7, 0, 1), 1.5);
/** A műfajközi projektek kívánt támogatási szintje (0 nincs, 1 alkalmi, 2 rendszeres). */
export const wantCross = (x: number): number => (x > 0.62 ? 2 : x > 0.4 ? 1 : 0);
const lerp = (y: number, pts: [number, number][]): number => { if (y <= pts[0][0]) return pts[0][1]; for (let k = 1; k < pts.length; k++) if (y <= pts[k][0]) { const [a, va] = pts[k - 1], [b, vb] = pts[k]; return va + ((vb - va) * (y - a)) / (b - a); } return pts[pts.length - 1][1]; };
/**
 * A korszak szakmai közegében elfogadott arány a zeneakadémiai műsorokban (modellfeltevés a 20–21. század nagy vonalairól): a filmzene a hangosfilm,
 * a populáris zene a rockkorszak után jelenik meg; e fölött az intézmény szakmai megítélése romlik, ez alatt a kérdés nem kerül napirendre.
 */
export const eraShare = (y: number, t: 'pop' | 'film'): number => (t === 'film' ? lerp(y, [[1935, 0], [1980, 0.02], [2020, 0.06], [2060, 0.1]]) : lerp(y, [[1962, 0], [1990, 0.02], [2020, 0.05], [2060, 0.09]]));
/** A műsorpolitika kiinduló értéke a kezdőév szerint (modellfeltevés): a filmzene és a populáris művek a 21. században jelennek meg kis arányban az akadémiai műsorokban. */
export const repDefault = (y: number): { pop: number; film: number; cross: number } => ({ pop: y >= 2015 ? 0.01 : 0, film: y >= 2005 ? 0.02 : 0, cross: y >= 1995 ? 1 : 0 });
/** Mennyivel haladja meg az intézmény műsorpolitikája a korszak szakmai közegében elfogadott arányt (0, ha nem haladja meg). */
export const overShare = (y: number, rep: { pop: number; film: number }): number => Math.max(0, rep.pop - eraShare(y, 'pop') - 0.02) + Math.max(0, rep.film - eraShare(y, 'film') - 0.02);
export const CROSS_HU = ['nincs', 'alkalmi', 'rendszeres program'];

// ---------------------------------------------------------------- szakmai közelség
/** Két profil közelsége 0…1 a mindkettőjüknél ismert dimenziókon; null, ha kettőnél kevesebb közös ismert dimenzió van. Számított érték, nem személyes viszony. */
export function affinity(a: AP | null, b: AP | null): number | null {
  if (!a || !b) return null; let s = 0, n = 0; for (let k = 0; k < NAD; k++) { const x = a[k], y = b[k]; if (x != null && y != null) { s += (x - y) * (x - y); n++; } }
  return n >= 2 ? clamp(1 - 1.6 * Math.sqrt(s / n), 0, 1) : null;
}

// ---------------------------------------------------------------- generált szereplő profilja
/** Ismételhető eltérés a szereplő azonosítójából (nem fogyaszt véletlenszámot). */
const jit = (id: string, k: number, sd: number): number => (((hashString(id + ':' + k) % 2001) - 1000) / 1000) * sd;
/**
 * Generált oktató szakmai profilja: a jellemvonásaiból, a pedagógiai álláspontjából, az érdeklődéséből és a születési évéből képzett érték.
 * A később született nemzedék a modellben nyitottabb a populáris műfajokra (a 20. századi zenei köznevelés és médiakörnyezet változása: modellfeltevés).
 */
export function genAp(p: P, pos: readonly number[]): AP {
  const t = p.tr, ta = p.taste, d = t[TR.innov] - t[TR.trad], coh = clamp((p.born - 1900) / 300, -0.1, 0.4), v: number[] = new Array(NAD).fill(0.5), j = (k: number, sd = 0.07): number => jit(p.id, k, sd);
  v[AD.trad] = 0.6 * pos[PD.reform] + 0.2 + 0.2 * d + j(0);
  v[AD.rep] = pos[PD.canon] + j(1);
  v[AD.vers] = pos[PD.breadth] + j(2);
  v[AD.techd] = 0.3 + 0.45 * pos[PD.select] + 0.25 * (1 - pos[PD.auton]) + j(3);
  v[AD.interp] = 0.5 + 0.5 * (pos[PD.auton] - 0.5) + 0.25 * d + j(4);
  v[AD.improv] = pos[PD.creat] + j(5);
  v[AD.hip] = 0.22 + 1.3 * (ta[0] ?? 0) + (p.born < 1930 ? -0.12 : 0) + j(6, 0.1);
  v[AD.flex] = 0.5 + 0.6 * (pos[PD.auton] - 0.5) + 0.2 * (t[TR.coop] - 0.5) + j(7);
  v[AD.genres] = 0.18 + coh + 1.1 * ((ta[7] ?? 0) + 0.5 * (ta[6] ?? 0)) + 0.3 * d + j(8, 0.1);
  v[AD.popview] = v[AD.genres] - 0.08 + j(9, 0.1);
  v[AD.film] = 0.22 + coh + 0.25 * d + 0.2 * (pos[PD.tech] - 0.5) + j(10, 0.12);
  v[AD.cross] = 0.45 * v[AD.genres] + 0.25 * pos[PD.breadth] + 0.25 * t[TR.coop] + 0.05 + j(11);
  v[AD.popint] = 0.75 * v[AD.popview] + 0.2 * (1 - pos[PD.select]) - 0.02 + j(12);
  v[AD.aud] = 0.38 + 0.3 * (pos[PD.breadth] - 0.5) + 0.25 * (t[TR.coop] - 0.5) - 0.15 * (t[TR.amb] - 0.5) + j(13, 0.1);
  v[AD.prim] = 0.95 - v[AD.popview] + 0.2 * (t[TR.trad] - 0.5) + j(14, 0.08);
  return v.map((x) => r3(c(x)));
}
/** Hallgató (például a szenátus hallgatói küldötte) nézete műfaji kérdésben: az elvárásaiból képzett érték; valós hallgatónak nincs ismert álláspontja. */
export function studentAp(p: P, pref: readonly number[]): AP | null {
  if (p.q) return null; const pos = new Array(NPD).fill(0.5); for (let k = 0; k < 5; k++) pos[k] = pref[k]; pos[PD.reform] = 0.6; pos[PD.select] = 0.4; return genAp(p, pos);
}

// ---------------------------------------------------------------- repertoár
/** A dokumentált profilból következő eltolás a repertoárban (STYLES sorrendje): a historikus előadásmód a régizene, a repertoárbeli nyitottság a 20. századi és kortárs zene, a műfaji nyitottság a jazz és a népzene felé. */
export function tasteWith(taste: readonly number[], ap: AP): number[] {
  const t = taste.slice(), add = (k: number, x: number | null, w: number): void => { if (x != null) t[k] = Math.max(0.004, t[k] + w * (x - 0.5)); };
  add(0, ap[AD.hip], 0.3); add(4, ap[AD.rep], 0.24); add(3, ap[AD.rep], 0.12); add(7, ap[AD.genres], 0.16); add(7, ap[AD.cross], 0.08); add(6, ap[AD.cross], 0.06);
  const s = t.reduce((a, b) => a + b, 0) || 1; return t.map((x) => r3(x / s));
}

// ---------------------------------------------------------------- a szimulált állapot elmozdulása
/** Valós személy szimulált értéke legfeljebb ennyivel távolodhat a dokumentált becsléstől, és a skála közepén nem léphet át: a szimuláció árnyalhatja, de nem fordíthatja meg a dokumentált álláspontot. */
export const DRIFT_MAX = 0.2;
/** Valós személy évi fogékonysága a tanszéki társak átlaga iránt (a generált szereplőké ennél nagyobb, és a jellemükből következik). */
export const DRIFT_REAL = 0.012;
/** Egy év alatti elmozdulás a tanszéki társak (ismert) átlaga felé. `open`: mennyire fogékony (generált szereplőnél az együttműködési készségből); `doc`: a dokumentált érték (valós személynél). */
export function driftAp(ap: AP, mean: (number | null)[], open: number, id: string, year: number, doc?: (number | null)[]): void {
  for (let k = 0; k < NAD; k++) { const x = ap[k], mm = mean[k]; if (x == null) continue; let y = x + (mm == null ? 0 : open * (mm - x)) + jit(id + year, k, doc ? 0.005 : 0.012); if (doc && doc[k] != null) { const d = doc[k]!; y = clamp(y, Math.max(d - DRIFT_MAX, d > 0.5 ? 0.5 : 0), Math.min(d + DRIFT_MAX, d < 0.5 ? 0.5 : 1)); } ap[k] = r3(c(y)); }
}
