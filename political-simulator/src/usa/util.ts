/** Az amerikai modell közös segédfüggvényei: tömörített oszlopok, pártkódok, determinisztikus számítás. */
import type { PartyId, World } from '../world/types.ts';
import { dexp, dlog } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { PCH, type UsState } from './types.ts';

// ---------------------------------------------------------------- tömörített oszlopok
/** A 64 jelű ábécé: egy karakter 0…63, két karakter 0…4095 (az első a nagyobb helyiérték). */
export const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const REV = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) REV[A64.charCodeAt(i)] = i;
const c64 = (v: number): string => A64[v < 0 ? 0 : v > 63 ? 63 : v | 0];

/** Egy karakteres oszlop minden eleme (0…63; idegen karakter −1). */
export function dec1(s: string): Int16Array { const a = new Int16Array(s.length); for (let i = 0; i < s.length; i++) a[i] = REV[s.charCodeAt(i) & 127]; return a; }
export function enc1(a: ArrayLike<number>): string { let s = ''; for (let i = 0; i < a.length; i++) s += c64(Math.round(a[i])); return s; }
/** Két karakteres oszlop minden eleme (0…4095). */
export function dec2(s: string): Int16Array { const n = s.length >> 1, a = new Int16Array(n); for (let i = 0; i < n; i++) a[i] = REV[s.charCodeAt(2 * i) & 127] * 64 + REV[s.charCodeAt(2 * i + 1) & 127]; return a; }
export function enc2(a: ArrayLike<number>): string { let s = ''; for (let i = 0; i < a.length; i++) { const v = Math.max(0, Math.min(4095, Math.round(a[i]))); s += A64[v >> 6] + A64[v & 63]; } return s; }
export const get1 = (s: string, i: number): number => REV[s.charCodeAt(i) & 127];
export const get2 = (s: string, i: number): number => REV[s.charCodeAt(2 * i) & 127] * 64 + REV[s.charCodeAt(2 * i + 1) & 127];
/** Egyetlen elem cseréje (új szöveget ad; sok elem cseréjéhez dec/enc való). */
export const set1 = (s: string, i: number, v: number): string => s.slice(0, i) + c64(Math.round(v)) + s.slice(i + 1);
export const set2 = (s: string, i: number, v: number): string => { const q = Math.max(0, Math.min(4095, Math.round(v))); return s.slice(0, 2 * i) + A64[q >> 6] + A64[q & 63] + s.slice(2 * i + 2); };
/** Tetszőleges karakter cseréje egy oszlopban (pártkódokhoz). */
export const setCh = (s: string, i: number, ch: string): string => s.slice(0, i) + ch + s.slice(i + 1);
/** Valós érték kvantálása [lo, hi] tartományból 0…max lépcsőre, és vissza. */
export const quant = (x: number, lo: number, hi: number, max = 4095): number => Math.max(0, Math.min(max, Math.round(((x - lo) / (hi - lo)) * max)));
export const unquant = (q: number, lo: number, hi: number, max = 4095): number => lo + (q / max) * (hi - lo);
/** Az év két karakteren (1900-tól) a megválasztás-évek oszlopaiban. */
export const encYear = (y: number): string => { const v = Math.max(0, Math.min(4095, y - 1900)); return A64[v >> 6] + A64[v & 63]; };
export const yearAt = (s: string, i: number): number => 1900 + get2(s, i);

// ---------------------------------------------------------------- pártkódok
/** Pártkód egy tömörített oszlopban: a párt sorszáma a `par` tömbben; `_` független, `~` pártonkívüli tisztség, `-` betöltetlen, `?` nincs dokumentált adat. */
export function pcOf(us: UsState, id: PartyId | '' | null | undefined): string {
  if (id === null || id === undefined) return '?'; if (id === '') return '_';
  const i = us.par.findIndex((p) => p.id === id); return i < 0 || i >= PCH.length ? '_' : PCH[i];
}
/** A kód pártja: azonosító, '' (független vagy pártonkívüli), vagy null (betöltetlen, nincs adat). */
export function partyOfCh(us: UsState, ch: string): PartyId | '' | null {
  if (ch === '_' || ch === '~') return ''; const i = PCH.indexOf(ch); return i < 0 || i >= us.par.length ? null : us.par[i].id;
}
/** Egy pártkód-oszlop megszámolása: párt → helyek ('' a függetlenek és pártonkívüliek; a betöltetlen és adat nélküli hely kimarad). */
export function tallyCol(us: UsState, col: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (let i = 0; i < col.length; i++) { const p = partyOfCh(us, col[i]); if (p !== null) out[p] = (out[p] ?? 0) + 1; }
  return out;
}

// ---------------------------------------------------------------- számítás
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** logit és inverze (determinisztikus; a széleken levágva) */
export const logit = (p: number): number => dlog(clamp(p, 1e-6, 1 - 1e-6) / (1 - clamp(p, 1e-6, 1 - 1e-6)));
export const expit = (x: number): number => 1 / (1 + dexp(-x));
/** Softmax a log-hasznosságokra (helyben normál; a visszatérő tömb az arányok). */
export function softmax(u: ArrayLike<number>): number[] {
  let m = -Infinity; for (let i = 0; i < u.length; i++) if (u[i] > m) m = u[i];
  const out: number[] = new Array(u.length); let s = 0; for (let i = 0; i < u.length; i++) { out[i] = dexp(u[i] - m); s += out[i]; }
  for (let i = 0; i < u.length; i++) out[i] /= s; return out;
}
export const yearOf = (day: number): number => ymd(day).y;
/** Az állapot elérése; csak ott hívható, ahol a mély modell létezik. */
export function usOf(w: World): UsState { const u = w.us; if (!u) throw new Error('nincs amerikai modell ebben a világban'); return u; }
/** Rendezett kulcsok (a determinisztikus bejáráshoz: az objektumok kulcssorrendje mentés és betöltés után is ugyanaz, de a beszúrás sorrendjétől függ). */
export const keys = <T extends object>(o: T): string[] => Object.keys(o).sort();
