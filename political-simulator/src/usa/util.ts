/** Az amerikai modell közös segédfüggvényei: az állapot elérése, a 64 jelű kódolás, determinisztikus számítás és sorsolás. (A tömörített oszlopok jelentése és tartománya: cols.ts.) */
import type { World } from '../world/types.ts';
import { dexp, dlog } from '../core/dmath.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { Rng, seedState } from '../core/rng.ts';
import type { UsCommand, UsState } from './types.ts';

// ---------------------------------------------------------------- az állapot elérése
/** Van-e mély modell a világban (régi mentésben, a támogatott időszakon kívüli kezdőnapnál és kérésre nincs). */
export const usHas = (w: World): boolean => !!w.us;
/**
 * Fut-e a mély modell szövetségi rétege. Élő feltétel: a világ amerikai országsorának intézményei az alkotmányos rendet mutatják
 * (elnöki rendszer, elektori államfőválasztás, választott alsóház, nincs junta, nincs választás nélküli hatalom, nincs rendkívüli állapot).
 * A `us.on` csak az átmenetet rögzíti (link.ts írja); ha a kettő eltér, a link.ts a következő lépésben felfüggeszt vagy újraindít.
 */
export function usOn(w: World): boolean { const us = w.us; return !!us && us.on === 1 && lawful(w); }
/** Az országsor intézményei az alkotmányos rendet mutatják-e (a `usOn` feltétele a `us.on` nélkül; a felfüggesztésről és az újraindulásról a link.ts ebből dönt). */
export function lawful(w: World): boolean {
  const c = w.countries.USA; if (!c) return true; // mérőkörnyezet országsor nélkül
  const I = c.inst, P = c.pol;
  if (I.system !== 'presidential' || I.rules?.head?.by !== 'college' || !I.lower.elected) return false;
  return !(P && (P.junta || P.unel || P.tr?.k === 'emergency'));
}
/**
 * Várakozik-e a felfüggesztett szövetségi réteg az újraindulásra: az alkotmányos rend már helyreállt, de a mély modell csak a következő törvényes szövetségi választással indul újra (link.ts: resume). Ebben az
 * időszakban a motor általános modellje sem tart országos választást: az alapító választás a mély modellé.
 */
export function usIdle(w: World): boolean { const us = w.us; return !!us && us.on === 0 && lawful(w); }
/** Az állapot elérése; csak ott hívható, ahol a mély modell létezik. */
export function usOf(w: World): UsState { const u = w.us; if (!u) throw new Error('nincs amerikai modell ebben a világban'); return u; }
/**
 * A megjelenített érték eredete: `doc` dokumentált, `est` dokumentált adatból számolt becslés, `asm` modellfeltevés (nincs hozzá dokumentált adat), `sim` a szimuláció eredménye. Az intézményi modulok `…Src` és `…Basis` függvényei ezt adják:
 * a négy jelölés soha nem keverhető.
 */
export type Basis = 'doc' | 'est' | 'asm' | 'sim';
export const BASIS_HU: Readonly<Record<Basis, string>> = { doc: 'dokumentált adat', est: 'becslés dokumentált adatból', asm: 'modellfeltevés (nincs dokumentált adat)', sim: 'szimulált érték' };
/**
 * Az adatcsomag pártkódjához tartozó párt azonosítója. Nem párt jellegű kódokra: `''` független, `'~'` pártonkívüli tisztség, `'?'` nincs dokumentált adat
 * (a hívó adja meg, mely kódok ezek – az adatcsomag pártlistája szerint); ismeretlen kódra `'?'`. Pártot soha nem talál ki.
 */
export function partyByCode(us: UsState, code: string, special?: Readonly<Record<string, '' | '~' | '?'>>): string {
  const sp = special?.[code]; if (sp !== undefined) return sp;
  for (const p of us.par) if (p.code === code) return p.id;
  return '?';
}
/** A játszott ország az Egyesült Államok, és a mély modell viszi (ekkor a motor nemzeti rétege nem lép; link.ts). */
export const usPlay = (w: World): boolean => !!w.us && w.focus === 'USA';
/** A két saját szereplő (országos pálya: career.ts; a fiktív város saját lakója: fiction-cmd.ts) kölcsönös kizárásának közös mondata. */
export const ONE_ME = 'Egy játszmában egyszerre egy saját szereplő lehet.';
/**
 * Az `id` ország-e az, amelyet a motor teljes nemzeti rétege (`w.nation`) visz: a játszott ország, kivéve ha az Egyesült Államokat a mély modell viszi (ekkor a világ kódja háttérországként kezeli).
 * Mély modell nélküli világban pontosan `id === w.focus`.
 */
export const isNation = (w: World, id: string): boolean => id === w.focus && !(id === 'USA' && w.us);

/**
 * A motor kapuja a mély modellhez. A `src/game` csak ezen át hívja, hogy a mély modell nélküli világok (régi játszmák, eszközök, tesztek) az amerikai modulokat és az adatcsomagot be se töltsék;
 * az index.ts a betöltésekor köti be magát. Aki mély modellel indít vagy léptet világot, annak az index.ts-t importálnia kell (az alkalmazásban az app.ts teszi): különben az első hívás hibát dob.
 */
export interface UsPort {
  supported(day: number): boolean; initUs(w: World, o?: { fic?: { id: string; host?: string; shift?: number } }): void; usDay(w: World): void; usMonth(w: World): void;
  /** a parancs végrehajtása és a nézet gyorsítótárának ürítése */ usExec(w: World, c: UsCommand): string | null; useNames(w: World | null): void;
}
let PORT: UsPort | null = null;
export const plugUs = (p: UsPort): void => { PORT = p; };
export function usPort(): UsPort { if (!PORT) throw new Error('Az amerikai mély modell nincs betöltve: importálni kell a src/usa/index.ts-t.'); return PORT; }
/** A valós nevek készlete a világhoz igazodik (link.ts: useNames); betöltetlen mély modellnél nincs teendő. */
export const nameScope = (w: World | null): void => { if (w?.us) usPort().useNames(w); else PORT?.useNames(w); };

/**
 * Egy modul folyamatos sorsolási folyama (`us:<modul>`): a mentett `w.rng` állapotát lépteti, ugyanazzal a kezdőértékkel, mint a game/context.ts `rngOf` függvénye.
 * A modulok a réteghatár miatt innen veszik; világonként és folyamonként egyetlen író modul használhatja.
 */
export const usRng = (w: World, stream: string): Rng => new Rng((w.rng[stream] ??= seedState(w.seed + '/' + stream)));
/**
 * Kizárólag a bemenetétől függő kezdőnapi számítás megőrzése világok között: ha a bemenet szövege megegyezik a legutóbbival, az eredmény a tárolt szövegből áll elő (friss, meg nem osztott objektum),
 * különben lefut a számítás. Az eredményt soha nem változtatja meg, csak az időt; sorsolást használó vagy naplózó számításra nem alkalmazható.
 */
export function recall<T>(name: string, input: string, run: () => T): T {
  const o = RECALL.get(name); if (o && o.k === input) return JSON.parse(o.v) as T;
  const r = run(); RECALL.set(name, { k: input, v: JSON.stringify(r) }); return r;
}
const RECALL = new Map<string, { k: string; v: string }>();

// ---------------------------------------------------------------- a 64 jelű kódolás
/** A 64 jelű ábécé: egy karakter 0…63, két karakter 0…4095 (az első a nagyobb helyiérték). Csak számoszlopokban használatos; a pártkódok ábécéje más (types.ts: PCH). */
export const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const REV = new Int16Array(128).fill(-1); for (let i = 0; i < 64; i++) REV[A64.charCodeAt(i)] = i;
const c64 = (v: number): string => A64[v < 0 ? 0 : v > 63 ? 63 : v | 0];

/** Egy karakteres oszlop minden eleme (0…63; idegen karakter −1). Egy lépés egy oszlopot egyszer fejt ki és egyszer ír vissza. */
export function dec1(s: string): Int16Array { const a = new Int16Array(s.length); for (let i = 0; i < s.length; i++) a[i] = REV[s.charCodeAt(i) & 127]; return a; }
export function enc1(a: ArrayLike<number>): string { let s = ''; for (let i = 0; i < a.length; i++) s += a[i] < 0 ? '?' : c64(Math.round(a[i])); return s; }
/** Két karakteres oszlop minden eleme (0…4095). */
export function dec2(s: string): Int16Array { const n = s.length >> 1, a = new Int16Array(n); for (let i = 0; i < n; i++) a[i] = REV[s.charCodeAt(2 * i) & 127] * 64 + REV[s.charCodeAt(2 * i + 1) & 127]; return a; }
export function enc2(a: ArrayLike<number>): string { let s = ''; for (let i = 0; i < a.length; i++) { const v = Math.max(0, Math.min(4095, Math.round(a[i]))); s += A64[v >> 6] + A64[v & 63]; } return s; }
export const get1 = (s: string, i: number): number => REV[s.charCodeAt(i) & 127];
export const get2 = (s: string, i: number): number => REV[s.charCodeAt(2 * i) & 127] * 64 + REV[s.charCodeAt(2 * i + 1) & 127];
/** Egyetlen elem cseréje (új szöveget ad). Ciklusban tilos: sok elem cseréjéhez dec/enc való. */
export const set1 = (s: string, i: number, v: number): string => s.slice(0, i) + c64(Math.round(v)) + s.slice(i + 1);
export const set2 = (s: string, i: number, v: number): string => { const q = Math.max(0, Math.min(4095, Math.round(v))); return s.slice(0, 2 * i) + A64[q >> 6] + A64[q & 63] + s.slice(2 * i + 2); };
/** Tetszőleges karakter cseréje egy oszlopban (pártkódokhoz). Ciklusban tilos: tömbbe bontva (`split('')`), a végén `join('')`. */
export const setCh = (s: string, i: number, ch: string): string => s.slice(0, i) + ch + s.slice(i + 1);
/** Az év két karakteren (1900-tól; 0 = nincs adat) a megválasztás-évek oszlopaiban. */
export const encYear = (y: number): string => { const v = y <= 1900 ? 0 : Math.min(4095, y - 1900); return A64[v >> 6] + A64[v & 63]; };
export const yearAt = (s: string, i: number): number => { const v = get2(s, i); return v <= 0 ? 0 : 1900 + v; };

// ---------------------------------------------------------------- számítás
export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Kerekítés négy tizedesre: minden tárolt törtszám ezen megy át (a mentés mérete és a betöltés utáni azonosság miatt). */
export const r4 = (x: number): number => Math.round(x * 1e4) / 1e4 + 0;
export const r4s = (a: ArrayLike<number>): number[] => { const o: number[] = new Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.round(a[i] * 1e4) / 1e4 + 0; return o; };
/** logit és inverze (determinisztikus; a széleken levágva) */
export const logit = (p: number): number => { const q = clamp(p, 1e-6, 1 - 1e-6); return dlog(q / (1 - q)); };
export const expit = (x: number): number => 1 / (1 + dexp(-x));
/** Softmax a log-hasznosságokra (a visszatérő tömb az arányok). */
export function softmax(u: ArrayLike<number>): number[] {
  let m = -Infinity; for (let i = 0; i < u.length; i++) if (u[i] > m) m = u[i];
  const out: number[] = new Array(u.length); let s = 0; for (let i = 0; i < u.length; i++) { out[i] = dexp(u[i] - m); s += out[i]; }
  for (let i = 0; i < u.length; i++) out[i] /= s; return out;
}
export function yearOf(day: number): number { if (!(day >= YR.a && day < YR.b)) { const y = ymd(day).y; YR.y = y; YR.a = dayOf(y, 1, 1); YR.b = dayOf(y + 1, 1, 1); } return YR.y; }
/** Az utoljára kért év és a napjai (a nap tiszta függvénye; a kérések többsége ugyanarra az évre szól). */
const YR = { y: 0, a: 0, b: 0 };
/** Rendezett kulcsok (a determinisztikus bejáráshoz: objektumot mindig ezzel kell bejárni, ha a sorrend számít). */
export function keys<T extends object>(o: T): string[] {
  const k = Object.keys(o), n = k.length;
  if (n > 12) { for (let i = 1; i < n; i++) if (k[i] < k[i - 1]) return k.sort(); return k; }
  // rövid listánál beszúró rendezés; a sorrend a `sort()` alapértelmezett (kódegység szerinti) rendje
  for (let i = 1; i < n; i++) { const x = k[i]; let j = i; while (j > 0 && x < k[j - 1]) { k[j] = k[j - 1]; j--; } k[j] = x; }
  return k;
}
/** A pártok effektív száma arányokból (Laakso–Taagepera). */
export function enp(shares: ArrayLike<number>): number { let s = 0, t = 0; for (let i = 0; i < shares.length; i++) { t += shares[i]; s += shares[i] * shares[i]; } return s > 0 ? (t * t) / s : 0; }

// ---------------------------------------------------------------- sorsolás
/**
 * Egyszeri, a világ folyamaitól független sorsolás forrása: a mentett `us.seed`-ből, a fajtából, a kulcsból és a napból képzett mag.
 * Ugyanarra a (fajta, kulcs, nap) hármasra mindig ugyanazt adja, ezért megjelenítő kód is használhatja (állapotot nem ír).
 * A szimuláció folyamatos sorsolásaihoz a `rngOf(w, 'us:<modul>')` folyam való (game/context.ts).
 */
export function rngFor(us: UsState, kind: string, key: string, day = 0): Rng {
  // ugyanaz az állapot, mint `new Rng(<mag szövege>)` (core/rng.ts: seedState), de a három részmag közös előtagját egyszer járja be
  let m = HEAD.get(us); if (!m || m.seed !== us.seed) HEAD.set(us, (m = { seed: us.seed, k: new Map() })); let p = m.k.get(kind); if (p === undefined) m.k.set(kind, (p = hashOpen(`${us.seed}/us/${kind}/`)));
  const h = feedDay(feed(p, key), day);
  // a `next` (core/rng.ts) első tizenkét lépése helyi változókban: a négy szó a végén ugyanaz az előjeles 32 bites egész
  let a = closeTwo(h, 97), b = closeTwo(h, 98), c = closeTwo(h, 99), d = 1;
  for (let i = 0; i < 12; i++) { const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0; }
  return new Rng([a, b, c, d]);
}
/** `feed(h, '/' + day)` a szám szöveggé alakítása nélkül (nem negatív, 2^31-nél kisebb egész napra; más értékre a szöveges út). */
function feedDay(h: number, day: number): number {
  if (!(day >= 0 && day < 2147483648 && day === (day | 0)) || Object.is(day, -0)) return feed(h, '/' + day);
  h = Math.imul(h ^ 47, 16777619); let q = 1; while (day / q >= 10) q *= 10;
  for (; q >= 1; q /= 10) h = Math.imul(h ^ (48 + (Math.floor(day / q) % 10)), 16777619);
  return h;
}
/** `hashClose(h, ':' + <a c kódú betű>) | 0` */
function closeTwo(h: number, c: number): number {
  h = Math.imul(h ^ 58, 16777619); h = Math.imul(h ^ c, 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return h ^ (h >>> 16);
}
/**
 * Sok, közös előtagú kulcs kivonata: `hashClose(hashOpen(előtag), vég)` = `hashString(előtag + vég)` (core/rng.ts) az előtag újraszámítása és a szövegek összefűzése nélkül – tömeges sorsolásokhoz.
 */
export const hashOpen = (pre: string): number => feed(2166136261, pre);
const feed = (h: number, s: string): number => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h; };
/** Az `rngFor` közös előtagjának kivonata fajtánként (a `us.seed` tiszta függvénye). */
const HEAD = new WeakMap<UsState, { seed: string; k: Map<string, number> }>();
export function hashClose(h: number, s: string): number {
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return (h ^ (h >>> 16)) >>> 0;
}
/** Valószínűségi kerekítés: az érték egész része, a törtrésznek megfelelő eséllyel eggyel több (durva oszlopok lassú elmozdulásához; a `u` egy 0…1 közötti sorsolt szám). */
export const stoch = (x: number, u: number): number => { const f = Math.floor(x); return x - f > u ? f + 1 : f; };
