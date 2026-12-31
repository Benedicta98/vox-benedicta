/** Tisztségkulcsok kezelése (a formátum leírása: types.ts OfficeKey). */
import type { OfficeKey, UsLevel } from './types.ts';

/** Az 56 egység postai kódja az adatcsomag (FIPS) sorrendjében: 50 tagállam és a főváros, majd az öt terület. */
export const USPS = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'AS', 'GU', 'MP', 'PR', 'VI'] as const;
/** Kétbetűs (A–Z) kód sorszáma egy 26×26-os táblában; más alakra −1. */
const two = (s: string, at = 0): number => { const a = s.charCodeAt(at) - 65, b = s.charCodeAt(at + 1) - 65; return a >= 0 && a < 26 && b >= 0 && b < 26 ? 26 * a + b : -1; };
const ST_IDX = new Int8Array(676).fill(-1); USPS.forEach((c, i) => { ST_IDX[two(c)] = i; });
/** A tagállam sorszáma a postai kódból (−1: ismeretlen). */
export const stOf = (usps: string): number => { const i = usps.length === 2 ? two(usps) : -1; return i < 0 ? -1 : ST_IDX[i]; };
/** A főváros (Columbia kerület) sorszáma. */
export const DC = USPS.indexOf('DC');

/** Tisztségfajták. Szövetségi: P, VP, C, J, H, D, S; tagállami: G, LG, AG, SS, TR, AU, SP, SU, SL; helyi: CE, SH, DA, CB, M, CC, SB. */
export const KINDS_OF = ['P', 'VP', 'C', 'J', 'H', 'D', 'S', 'G', 'LG', 'AG', 'SS', 'TR', 'AU', 'SP', 'SU', 'SL', 'CE', 'SH', 'DA', 'CB', 'M', 'CC', 'SB'] as const;
export type OfficeKind = (typeof KINDS_OF)[number];
/** Fajta a kulcs betűiből: 0–25 az egybetűs, onnan a kétbetűs jelek. */
const KIND_AT: (OfficeKind | undefined)[] = new Array<OfficeKind | undefined>(702).fill(undefined); for (const k of KINDS_OF) KIND_AT[k.length === 1 ? k.charCodeAt(0) - 65 : 26 + two(k)] = k;
const LEVEL: Record<OfficeKind, UsLevel> = { P: 'F', VP: 'F', C: 'F', J: 'F', H: 'F', D: 'F', S: 'F', G: 'S', LG: 'S', AG: 'S', SS: 'S', TR: 'S', AU: 'S', SP: 'S', SU: 'S', SL: 'S', CE: 'L', SH: 'L', DA: 'L', CB: 'L', M: 'L', CC: 'L', SB: 'L' };
/** Az egész tagállamra szóló tisztségek: a névvel követettek, majd a tömörítve vezetettek (`UsStateUnit.so` sorrendje). */
export const STATEWIDE = ['G', 'LG', 'AG', 'SS'] as const;
export const STATEWIDE_SO = ['TR', 'AU', 'SP'] as const;
/** A megyei tisztségek (a `UsCounties` oszlopai: `ex`, `sh`, `da`). */
export const COUNTY_OF = { CE: 'ex', SH: 'sh', DA: 'da' } as const;
/**
 * A pályalépcső foka tisztségfajtánként (0 = helyi testület … 6 = elnök): a jelöltek jellemzően a közvetlenül alacsonyabb fokokról érkeznek (race.ts: emerge).
 */
export const RUNG: Record<OfficeKind, number> = { SB: 0, CC: 0, CB: 0, CE: 1, SH: 1, DA: 1, M: 1, SL: 2, SU: 2, TR: 3, AU: 3, SP: 3, SS: 3, AG: 3, LG: 3, H: 4, D: 4, C: 4, J: 4, G: 5, S: 5, VP: 6, P: 6 };

/**
 * Felbontott tisztségkulcs. `st`: tagállam sorszáma (−1, ha a kulcsból nem következik: P, VP, C, J és a helyi kulcsok – ezeknél a megye, település vagy iskolakörzet sorszámából
 * az adatcsomag adja meg: data.ts);
 * `i`: a kulcs száma – képviselőházi körzetszám a tagállamon belül (1-től), szenátusi osztály (1–3), tagállami kamarai hely (0-tól), bírói hely (0 = főbíró),
 * megye, település vagy iskolakörzet sorszáma; `seat`: testületi hely a helyi testületben (0-tól; CB, CC, SB); `code`: a kormánytag tisztségkódja.
 */
export interface OfficeRef { readonly k: OfficeKind; readonly st: number; readonly i: number; readonly seat?: number; readonly code?: string }

const LOCAL_BODY = new Set<string>(['CB', 'CC', 'SB']), LOCAL_ONE = new Set<string>(['CE', 'SH', 'DA', 'M', 'J']);
/** Szám a kulcsban: csak a szabályos alak (vezető nulla, előjel, üres szöveg nélkül) fogadható el, így egy tisztségnek pontosan egy kulcsa van. */
const idx = (s: string, of: OfficeKey, min = 0): number => {
  let n = 0, ok = s.length > 0 && s.length < 10 && (s.length === 1 || s.charCodeAt(0) !== 48); for (let i = 0; ok && i < s.length; i++) { const d = s.charCodeAt(i) - 48; if (d < 0 || d > 9) ok = false; n = 10 * n + d; }
  if (!ok || n < min) throw new Error('hibás tisztségkulcs: ' + of); return n;
};
const NO_INDEX = new Set<string>(['P', 'VP', 'G', 'LG', 'AG', 'SS', 'TR', 'AU', 'SP', 'D']), WITH_INDEX = new Set<string>(['H', 'S', 'SU', 'SL']);
/** A kulcs felbontása. Nem szabályos alakú kulcsra (`H:AL-01`, `CC:0`, `P:1`) hibát dob: két különböző szöveg nem jelölheti ugyanazt a tisztséget. */
export function parseOffice(of: OfficeKey): OfficeRef { return direct(of) ?? mapped(of); }
function mapped(of: OfficeKey): OfficeRef { let r = PARSED.get(of); if (!r) { r = parse(of); if (PARSED.size >= 60000) PARSED.clear(); PARSED.set(of, r); } return r; }
/** A már felbontott kulcsok (a kulcs tiszta függvénye; a visszaadott tárgy közös, ezért csak olvasható). */
const PARSED = new Map<OfficeKey, OfficeRef>();
/**
 * A gyakori, szabályos alakú kulcsok (tagállami tisztségek, `H/S/SU/SL:<ÁL>-<n>`, megyei tisztségek, polgármester, nagyvárosi tanács) közvetlen címzéssel, szövegkivonat nélkül: fajtánként egy tár, a sorszám szerint.
 * Bármely más alakra (hibás kulcs, ismeretlen tagállam, nagy sorszám, megyei testület, iskolaszék) `undefined`: azt a `parse` bontja fel vagy utasítja el. A tár mérete a fajták számával és a `SPAN` értékekkel korlátos.
 */
const ONE = 1, SEATS = 2, PLACE = 3, COUNCIL = 4, SEAT_SPAN = 512, PLACE_SPAN = 40000, CITY_SPAN = 1024, CHAIR_SPAN = 64;
const SHAPE = new Uint8Array(702); for (const k of ['G', 'LG', 'AG', 'SS', 'TR', 'AU', 'SP', 'D']) SHAPE[slotOf(k)] = ONE; for (const k of ['H', 'S', 'SU', 'SL']) SHAPE[slotOf(k)] = SEATS; for (const k of ['CE', 'SH', 'DA', 'M']) SHAPE[slotOf(k)] = PLACE; SHAPE[slotOf('CC')] = COUNCIL;
function slotOf(k: string): number { return k.length === 1 ? k.charCodeAt(0) - 65 : 26 + two(k); }
const REFS: ((OfficeRef | undefined)[] | undefined)[] = new Array<(OfficeRef | undefined)[] | undefined>(702).fill(undefined);
function direct(of: OfficeKey): OfficeRef | undefined {
  const n = of.length; if (n < 3) return undefined;
  const a = of.charCodeAt(0) - 65; if (a < 0 || a > 25) return undefined; let k = a, p = 2;
  if (of.charCodeAt(1) !== 58) { const b = of.charCodeAt(1) - 65; if (b < 0 || b > 25 || of.charCodeAt(2) !== 58) return undefined; k = 26 + 26 * a + b; p = 3; }
  const sh = SHAPE[k]; if (sh === 0) return undefined; let at = 0;
  if (sh === ONE || sh === SEATS) {
    if (n < p + 2) return undefined; const x = of.charCodeAt(p) - 65, y = of.charCodeAt(p + 1) - 65; if (x < 0 || x > 25 || y < 0 || y > 25) return undefined;
    at = ST_IDX[26 * x + y]; if (at < 0) return undefined; p += 2;
    if (sh === ONE) { if (n !== p) return undefined; } else { if (n < p + 2 || of.charCodeAt(p) !== 45) return undefined; p++; at *= SEAT_SPAN; }
  }
  if (sh === COUNCIL) {
    let i = 0, q = p, d = 0; for (; q < n && (d = of.charCodeAt(q)) !== 45; q++) { if (d < 48 || d > 57 || q - p > 3) return undefined; i = 10 * i + d - 48; }
    if (q === p || q >= n - 1 || i >= CITY_SPAN || (q - p > 1 && of.charCodeAt(p) === 48)) return undefined; p = q + 1; if (n - p > 2 || (n - p > 1 && of.charCodeAt(p) === 48)) return undefined;
    let s = 0; for (; p < n; p++) { d = of.charCodeAt(p); if (d < 48 || d > 57) return undefined; s = 10 * s + d - 48; } if (s >= CHAIR_SPAN) return undefined; at = i * CHAIR_SPAN + s;
  } else if (sh !== ONE) {
    if (p >= n || n - p > 5 || (n - p > 1 && of.charCodeAt(p) === 48)) return undefined; let i = 0; for (; p < n; p++) { const d = of.charCodeAt(p) - 48; if (d < 0 || d > 9) return undefined; i = 10 * i + d; }
    if (i >= (sh === SEATS ? SEAT_SPAN : PLACE_SPAN)) return undefined; at += i;
  }
  const T = (REFS[k] ??= new Array<OfficeRef | undefined>(sh === ONE ? USPS.length : sh === SEATS ? USPS.length * SEAT_SPAN : sh === PLACE ? PLACE_SPAN : CITY_SPAN * CHAIR_SPAN).fill(undefined));
  return (T[at] ??= parse(of));
}
function parse(of: OfficeKey): OfficeRef {
  const c = of.indexOf(':');
  if (c < 0) { if (of !== 'P' && of !== 'VP') throw new Error('hibás tisztségkulcs: ' + of); return { k: of as OfficeKind, st: -1, i: -1 }; }
  const k = kindOf(of), rest = of.slice(c + 1);
  if (k === 'C') return { k, st: -1, i: -1, code: rest };
  if (LOCAL_ONE.has(k)) return { k, st: -1, i: idx(rest, of) };
  const d = rest.indexOf('-');
  if (LOCAL_BODY.has(k)) return { k, st: -1, i: idx(d < 0 ? '' : rest.slice(0, d), of), seat: idx(rest.slice(d + 1), of) };
  if (d < 0 ? !NO_INDEX.has(k) || k === 'P' || k === 'VP' : !WITH_INDEX.has(k)) throw new Error('hibás tisztségkulcs: ' + of);
  if (d < 0) return { k, st: stOf(rest), i: -1 };
  return { k, st: stOf(rest.slice(0, d)), i: idx(rest.slice(d + 1), of, k === 'H' || k === 'S' ? 1 : 0) };
}

/** A kulcs fajtája. Az ismert fajtákra mindig a `KINDS_OF` közös szövegét adja (a táblák így gyorsan olvashatók vele). */
export function kindOf(of: OfficeKey): OfficeKind {
  if (of.charCodeAt(1) === 58) { const k = KIND_AT[of.charCodeAt(0) - 65]; if (k !== undefined) return k; } // egybetűs jel (a leggyakoribb alak)
  const c = of.indexOf(':'), n = c < 0 ? of.length : c, i = n === 1 ? of.charCodeAt(0) - 65 : n === 2 ? 26 + two(of) : -1, k = i >= 0 ? KIND_AT[i] : undefined;
  return k ?? ((c < 0 ? of : of.slice(0, c)) as OfficeKind);
}
export const levelOf = (of: OfficeKey): UsLevel => LEVEL[kindOf(of)] ?? 'L';
/** Testületi kulcs-e (`B:cong`, `B:leg:<ÁL>`) – a hivatalba lépésre váró tételekben fordul elő. */
export const isBody = (of: OfficeKey): boolean => of.charCodeAt(0) === 66 && of.charCodeAt(1) === 58;

/** Kulcsok előállítása. */
export const OF = {
  P: 'P' as OfficeKey, VP: 'VP' as OfficeKey,
  cab: (code: string): OfficeKey => 'C:' + code,
  just: (n: number): OfficeKey => 'J:' + n,
  /** képviselőházi hely: tagállam és körzetszám (1-től; az egyetlen körzetű tagállamé 1) */
  house: (st: number, d: number): OfficeKey => `H:${USPS[st]}-${d}`,
  del: (st: number): OfficeKey => 'D:' + USPS[st],
  sen: (st: number, cl: number): OfficeKey => `S:${USPS[st]}-${cl}`,
  /** egész tagállamra szóló tisztség (G, LG, AG, SS, TR, AU, SP) */
  st: (k: 'G' | 'LG' | 'AG' | 'SS' | 'TR' | 'AU' | 'SP', st: number): OfficeKey => `${k}:${USPS[st]}`,
  /** tagállami kamarai hely: `ch` a kamara fajtája (`U` felsőház vagy az egyetlen kamara, `L` alsóház); `seat` a kamara helysorszáma (0-tól) */
  leg: (st: number, ch: 'U' | 'L', seat: number): OfficeKey => `${ch === 'U' ? 'SU' : 'SL'}:${USPS[st]}-${seat}`,
  cty: (k: 'CE' | 'SH' | 'DA', cty: number): OfficeKey => `${k}:${cty}`,
  board: (cty: number, seat: number): OfficeKey => `CB:${cty}-${seat}`,
  mayor: (place: number): OfficeKey => 'M:' + place,
  council: (place: number, seat: number): OfficeKey => `CC:${place}-${seat}`,
  school: (sd: number, seat: number): OfficeKey => `SB:${sd}-${seat}`,
  /** testületek a hivatalba lépésre váró tételekben */
  bodyCong: 'B:cong' as OfficeKey,
  bodyLeg: (st: number): OfficeKey => 'B:leg:' + USPS[st],
};
