/**
 * A magyar települések hivatalos adatai: a 2024. június 9-i önkormányzati választás jogerős eredménye (NVI) és a KSH 2024. január 1-jei népességadata.
 * Csak dokumentált tényt tartalmaz; a játék a szimulált állapotot külön tárolja (src/local/sim.ts).
 */
import localJson from '../../data/hu/local-2024.json' with { type: 'json' };
import geoJson from '../../data/hu/telep-geo.json' with { type: 'json' };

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
export const LOCAL = localJson as unknown as LocalData;
export const ROWS = LOCAL.rows, GROUPS = LOCAL.groups, COUNTIES = LOCAL.counties;
export const KIND_HU: Record<number, string> = { 1: 'fővárosi kerület', 2: 'megyei jogú város', 3: 'város', 4: 'község' };
/** A jelölőcsoportok országos tömbjeinek neve. */
export const BLOC_HU: Record<string, string> = { FUGG: 'Független', CIV: 'Helyi szervezet', FIDESZ: 'Fidesz–KDNP', TISZA: 'Tisza', MH: 'Mi Hazánk', DK: 'DK', MSZP: 'MSZP', MOM: 'Momentum', JOBBIK: 'Jobbik', LMP: 'LMP', PM: 'Párbeszéd', MKKP: 'MKKP', MEMO: 'MEMO', MMN: 'Mindenki Magyarországa', '2RK': 'Második Reformkor', ELL: 'Ellenzéki összefogás' };
export const BLOC_COLOR: Record<string, string> = { FUGG: '#8d8f96', CIV: '#b79a5a', FIDESZ: '#f58d42', TISZA: '#1ba8b8', MH: '#5d7a3a', DK: '#2f6fd0', MSZP: '#d8352a', MOM: '#8c5fd0', JOBBIK: '#3d8f7a', LMP: '#6cae3a', PM: '#3fae6c', MKKP: '#c44a8a', MEMO: '#2d9fd8', MMN: '#4b6fa8', '2RK': '#c79a2a', ELL: '#4a7fd6' };
export const blocOf = (g: number): string => GROUPS[g]?.[1] ?? 'CIV';
/** Olvasható név a csupa nagybetűs hivatalos megnevezésből; a pártok rövidítése megmarad. */
export const groupName = (g: number): string => { const x = GROUPS[g]; if (!x) return 'ismeretlen'; const n = x[0]; if (n === n.toUpperCase() && n.length > 14 && !/[-–]/.test(n)) return n.charAt(0) + n.slice(1).toLowerCase(); return n; };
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
