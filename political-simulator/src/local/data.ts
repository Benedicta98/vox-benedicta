/**
 * A magyar települések hivatalos adatai: a 2014., a 2019. és a 2024. évi általános önkormányzati választás eredménye (NVI) és a KSH 2024. január 1-jei népességadata.
 * A településlista, a határok és a népesség a 2024-es állapot; a 2014-es és a 2019-es eredmény sorai ehhez a listához igazodnak (data/hu/local-2014.json, local-2019.json).
 * Csak dokumentált tényt tartalmaz; a játék a szimulált állapotot külön tárolja (src/local/sim.ts).
 */
import localJson from '../../data/hu/local-2024.json' with { type: 'json' };
import arch14 from '../../data/hu/local-2014.json' with { type: 'json' };
import arch19 from '../../data/hu/local-2019.json' with { type: 'json' };
import changesJson from '../../data/hu/local-changes.json' with { type: 'json' };
import geoJson from '../../data/hu/telep-geo.json' with { type: 'json' };
import { parseDay } from '../core/calendar.ts';

/** Polgármester: [név, jelölőcsoport, szavazat, érvényes, megjelent, jelöltek száma, a második jelölőcsoportja?, a második szavazata?] */
export type MayorRow = [string, number, number, number, number, number, number?, number?];
export interface Ward { v: number; c: [number, number][]; w: number | null }
export interface Settlement {
  /** vármegyekód (01 = Budapest) és településkód az NVI szerint */ m: string; t: string; /** név */ n: string; /** 1 fővárosi kerület, 2 megyei jogú város, 3 város, 4 község */ k: 1 | 2 | 3 | 4;
  /** választópolgárok száma */ v: number; /** testület: [összes, egyéni kerület, kompenzációs] a polgármester nélkül */ s: [number, number, number];
  /** KSH: lakónépesség, terület (hektár), helységkód */ p?: number; a?: number; c?: string;
  /** az országgyűlési egyéni választókerület sorszáma a játék körzetlistájában (a település középpontja alapján) */ o: number;
  pm?: MayorRow; /** a testület összetétele: [jelölőcsoport, mandátum] */ b: [number, number][];
  /** a településen leadott listás szavazatok (vármegyei vagy fővárosi lista): [jelölőcsoport, szavazat], és az érvényes szavazatok száma */ l?: [number, number][]; lv?: number;
  /** egyéni választókerületek és a kompenzációs listák: [jelölőcsoport, töredékszavazat, mandátum, szervezetek száma] */ w?: (Ward | null)[]; x?: [number, number, number, number][];
}
/** Lista: [jelölőcsoport, szavazat, mandátum, szervezetek száma] */
export interface County { m: string; n: string; s: number; v: number; cast: number; valid: number; l: [number, number, number, number][] }
export interface LocalData {
  status: string; source: string; url: string; election: string; final: string; retrieved: string; population: { source: string; url: string; date: string };
  /** jelölőcsoport: [név, országos tömb, szervezetek száma] */ groups: [string, string, number][];
  counties: County[]; bp: { v: number; cast: number; valid: number; c: [string, number, number, number][] }; rows: Settlement[];
}
/**
 * Egy dokumentált választás települési sora. A 2024-es sor (Settlement) ennek bővebb változata.
 * f: a Fidesz–KDNP és az összes országos párt szavazata a vármegyei listákon (ahol nincs listás szavazás: az egyéni kerületekben) – a 2014-es és a 2019-es adatban ez helyettesíti a listánkénti bontást.
 * b hiányzik, ha a testület minden tagja független.
 */
export interface DocRow { v: number; s: [number, number, number]; pm?: MayorRow; b?: [number, number][]; f?: [number, number]; l?: [number, number][]; lv?: number; w?: (Ward | null)[]; x?: [number, number, number, number][] }
export type DocCounty = Omit<County, 'n'>;
/** A Fővárosi Közgyűlés összetétele a 2014 és 2019 közötti szabály szerint: kerületi polgármesterek [jelölőcsoport, fő], a főpolgármester jelölőcsoportja, kompenzációs listák [jelölőcsoport, töredékszavazat, mandátum]. */
export interface CapitalParts { mayors: [number, number][]; top: number; comp: [number, number, number][] }
interface ArchiveFile { source: string; url: string; election: string; retrieved: string; groups: [string, string, number][]; counties: DocCounty[]; capital: CapitalParts; bp: LocalData['bp']; rows: (DocRow | null)[]; missing: string[]; notes: string[] }
/** Egy hivatalos (dokumentált) általános választás egységes nézete. A sorok a 2024-es településlista sorrendjében állnak; null, ahol a település akkor nem létezett önállóan. */
export interface Doc {
  year: number; day: number; election: string; source: string; url: string; retrieved: string; groups: [string, string, number][]; rows: (DocRow | null)[]; counties: Record<string, DocCounty>; bp: LocalData['bp'];
  capital?: CapitalParts; missing: string[]; notes: string[]; /** a jelölőcsoport országos tömbje és olvasható neve */ bloc(g: number): string; name(g: number): string;
}
export const LOCAL = localJson as unknown as LocalData;
const pretty = (n: string): string => (n === n.toUpperCase() && n.length > 14 && !/[-–]/.test(n) ? n.charAt(0) + n.slice(1).toLowerCase() : n);
function mkDoc(f: { source: string; url: string; election: string; retrieved: string; groups: [string, string, number][]; counties: DocCounty[]; bp: LocalData['bp']; rows: (DocRow | null)[]; capital?: CapitalParts; missing?: string[]; notes?: string[] }): Doc {
  const day = parseDay(f.election);
  return { year: +f.election.slice(0, 4), day, election: f.election, source: f.source, url: f.url, retrieved: f.retrieved, groups: f.groups, rows: f.rows, counties: Object.fromEntries(f.counties.map((c) => [c.m, c])), bp: f.bp, capital: f.capital, missing: f.missing ?? [], notes: f.notes ?? [],
    bloc: (g) => f.groups[g]?.[1] ?? 'CIV', name: (g) => { const x = f.groups[g]; return x ? pretty(x[0]) : 'ismeretlen'; } };
}
/** A betöltött hivatalos választások időrendben: 2014, 2019, 2024. */
export const DOCS: Doc[] = [mkDoc(arch14 as unknown as ArchiveFile), mkDoc(arch19 as unknown as ArchiveFile), mkDoc(LOCAL)];
/** Az adott év hivatalos eredménye; ismeretlen évre a legutóbbi. */
export const docOf = (year?: number): Doc => DOCS.find((d) => d.year === year) ?? DOCS[DOCS.length - 1];
/** A megadott napon érvényes (legutóbbi korábbi) hivatalos eredmény; null, ha a nap az első betöltött választás előtt van. */
export const docAt = (day: number): Doc | null => { let r: Doc | null = null; for (const d of DOCS) if (d.day <= day) r = d; return r; };
/** Azonos személy-e a két hivatalos névalak (a doktori cím és az írásmód kis eltérései nélkül). */
const key = (n: string): string => n.toLowerCase().replace(/\bdr\.?\s*/g, '').replace(/[^a-záéíóöőúüű]+/g, ' ').trim();
export const samePerson = (a: string, b: string): boolean => { const x = key(a), y = key(b); if (!x || !y) return false; if (x === y) return true; const p = x.split(' '), q = y.split(' '), n = Math.min(p.length, q.length); return n >= 2 && p.slice(0, n).join(' ') === q.slice(0, n).join(' '); };
export const ROWS = LOCAL.rows, GROUPS = LOCAL.groups, COUNTIES = LOCAL.counties;
export const KIND_HU: Record<number, string> = { 1: 'fővárosi kerület', 2: 'megyei jogú város', 3: 'város', 4: 'község' };
/** A jelölőcsoportok országos tömbjeinek neve. */
export const BLOC_HU: Record<string, string> = { FUGG: 'Független', CIV: 'Helyi szervezet', FIDESZ: 'Fidesz–KDNP', TISZA: 'Tisza', MH: 'Mi Hazánk', DK: 'DK', MSZP: 'MSZP', MOM: 'Momentum', JOBBIK: 'Jobbik', LMP: 'LMP', PM: 'Párbeszéd', MKKP: 'MKKP', MEMO: 'MEMO', MMN: 'Mindenki Magyarországa', '2RK': 'Második Reformkor', ELL: 'Ellenzéki összefogás', EGYUTT: 'Együtt', MLP: 'Liberálisok', NA: 'Jelölő szervezete nincs betöltve' };
export const BLOC_COLOR: Record<string, string> = { FUGG: '#8d8f96', CIV: '#b79a5a', FIDESZ: '#f58d42', TISZA: '#1ba8b8', MH: '#5d7a3a', DK: '#2f6fd0', MSZP: '#d8352a', MOM: '#8c5fd0', JOBBIK: '#3d8f7a', LMP: '#6cae3a', PM: '#3fae6c', MKKP: '#c44a8a', MEMO: '#2d9fd8', MMN: '#4b6fa8', '2RK': '#c79a2a', ELL: '#4a7fd6', EGYUTT: '#2aa39a', MLP: '#d6a21e', NA: '#6f7480' };
export const blocOf = (g: number): string => GROUPS[g]?.[1] ?? 'CIV';
/** Olvasható név a csupa nagybetűs hivatalos megnevezésből; a pártok rövidítése megmarad. */
export const groupName = (g: number): string => { const x = GROUPS[g]; return x ? pretty(x[0]) : 'ismeretlen'; };
export const isMixed = (s: Settlement): boolean => s.s[1] > 0;
/** Sorszám a vármegye- és településkódból. */
const INDEX = new Map(ROWS.map((r, i) => [r.m + r.t, i]));
export const indexOf = (m: string, t: string): number => INDEX.get(m + t) ?? -1;
export const COUNTY_OF = new Map(COUNTIES.map((c) => [c.m, c]));
/** Vármegyekód → a játék régióazonosítójának betűjele (a körzetkódok előtagja). */
export const MAZ: Record<string, string> = { '01': 'BU', '02': 'BA', '03': 'BK', '04': 'BE', '05': 'BZ', '06': 'CS', '07': 'FE', '08': 'GS', '09': 'HB', '10': 'HE', '11': 'JN', '12': 'KE', '13': 'NO', '14': 'PE', '15': 'SO', '16': 'SZ', '17': 'TO', '18': 'VA', '19': 'VE', '20': 'ZA' };

interface GeoFile { scale: number; rows: [number, number, number[]][]; county: number[][]; nation: number[][] }
const GEO = geoJson as unknown as GeoFile;
/** A település középpontja: [hosszúság, szélesség]. */
export const center = (i: number): [number, number] => [GEO.rows[i][0] / GEO.scale, GEO.rows[i][1] / GEO.scale];
const rings: (number[] | undefined)[] = [];
/** A település határa lapos [hosszúság, szélesség, …] tömbként (egyszerűsített, a hivatalos határból). */
export function ring(i: number): number[] {
  let r = rings[i]; if (r) return r; const f = GEO.rows[i][2], k = GEO.scale; r = [f[0] / k, f[1] / k]; let x = f[0], y = f[1];
  for (let j = 2; j < f.length; j += 2) { x += f[j]; y += f[j + 1]; r.push(x / k, y / k); } rings[i] = r; return r;
}
const unpack = (f: number[]): number[] => { const k = GEO.scale, r = [f[0] / k, f[1] / k]; let x = f[0], y = f[1]; for (let j = 2; j < f.length; j += 2) { x += f[j]; y += f[j + 1]; r.push(x / k, y / k); } return r; };
/** Vármegyehatárok és az országhatár vonalai, lapos [hosszúság, szélesség, …] tömbökként. */
export const borders = (): { county: number[][]; nation: number[][] } => ({ county: GEO.county.map(unpack), nation: GEO.nation.map(unpack) });
/** A település rövid térképi neve: a fővárosi kerületeknél római szám. */
const ROMAN = ['', 'I.', 'II.', 'III.', 'IV.', 'V.', 'VI.', 'VII.', 'VIII.', 'IX.', 'X.', 'XI.', 'XII.', 'XIII.', 'XIV.', 'XV.', 'XVI.', 'XVII.', 'XVIII.', 'XIX.', 'XX.', 'XXI.', 'XXII.', 'XXIII.'];
export const shortName = (r: Settlement): string => (r.k === 1 ? ROMAN[+r.n.replace(/\D/g, '')] ?? r.n : r.n);
export const fullName = (r: Settlement): string => (r.k === 1 ? `Budapest ${ROMAN[+r.n.replace(/\D/g, '')] ?? ''} kerület` : r.n);

/**
 * A polgármesteri tisztség ismert változása két általános választás között (data/hu/local-changes.json, tools/data/onk_changes.py).
 * kind: vacant = megüresedés (lemondás, haláleset – az időközi választás kitűzéséből), death = a polgármester halála, end = a megbízatás vége,
 * succ = utód (Wikidata; a jelölő szervezet nem ismert), by = időközi választás hivatalos eredménye (NVI).
 * from: a legkorábbi nap, amikor a változás már bekövetkezhetett; sure: amikortól biztosan érvényes (évre szóló adatnál az év vége).
 */
export interface Change { y: number; m: string; t: string; from: string; sure: string; kind: 'vacant' | 'death' | 'end' | 'succ' | 'by'; n?: string; g?: [string, string]; share?: number; votes?: number; valid?: number; why?: string; src: 'nvi' | 'wikidata'; q?: string }
interface ChangesFile { retrieved: string; note: string; sources: { id: string; name: string; url: string; covers: string; licence?: string }[]; ok: Record<string, { cap: boolean; rows: [string, string][] }>; changes: Change[] }
export const CHANGES = changesJson as unknown as ChangesFile;
let CH: Map<string, Change[]> | null = null, OK: Set<string> | null = null;
/** Az adott évi általános választás óta ismert változások egy településen, időrendben. */
export function changesOf(year: number, i: number): Change[] {
  if (!CH) { CH = new Map(); for (const c of CHANGES.changes) { const k = `${c.y}:${indexOf(c.m, c.t)}`, l = CH.get(k); if (l) l.push(c); else CH.set(k, [c]); } }
  return CH.get(`${year}:${i}`) ?? [];
}
/**
 * A tisztség betöltője a megadott napon az ismert változások szerint. null: nincs ismert változás (a választás győztese szerepel).
 * e: az a változás, amelyből az új polgármester ismert; e nélkül a tisztség betöltője a megadott napon nem ismert (megüresedett, vagy az utód kezdőnapja bizonytalan).
 */
export function holderAt(year: number, i: number, day: number): { e?: Change; past: Change[] } | null {
  const past = changesOf(year, i).filter((c) => parseDay(c.from) <= day); if (!past.length) return null;
  let e: Change | undefined; for (const c of past) e = c.n && parseDay(c.sure) <= day ? c : undefined;
  return { e, past };
}
/**
 * Megerősített-e, hogy az általános választás győztese a ciklusban végig hivatalban volt (Wikidata; a 2024-es ciklusban a lekérdezés napjáig).
 * Ahol nincs megerősítés, ott nincs adat arról, hogy a kezdőnapon is ő volt-e a polgármester – a műsor az ilyen személyt nem nevezi meg.
 */
export function confirmed(year: number, i: number): boolean {
  if (!OK) { OK = new Set(); for (const [y, v] of Object.entries(CHANGES.ok)) for (const [m, t] of v.rows) OK.add(`${y}:${indexOf(m, t)}`); }
  return OK.has(`${year}:${i}`);
}
export const capitalConfirmed = (year: number): boolean => !!CHANGES.ok[String(year)]?.cap;
