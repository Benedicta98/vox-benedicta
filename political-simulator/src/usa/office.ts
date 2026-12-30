/** Tisztségkulcsok kezelése (a formátum leírása: types.ts OfficeKey). */
import type { OfficeKey, UsLevel } from './types.ts';

/** Az 56 egység postai kódja az adatcsomag (FIPS) sorrendjében: 50 tagállam és a főváros, majd az öt terület. */
export const USPS = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'AS', 'GU', 'MP', 'PR', 'VI'] as const;
const ST_IDX: Record<string, number> = {}; USPS.forEach((c, i) => { ST_IDX[c] = i; });
/** A tagállam sorszáma a postai kódból (−1: ismeretlen). */
export const stOf = (usps: string): number => ST_IDX[usps] ?? -1;
/** A főváros (Columbia kerület) sorszáma. */
export const DC = ST_IDX.DC;

/** Tisztségfajták. Szövetségi: P, VP, C, J, H, D, S; tagállami: G, LG, AG, SS, TR, AU, SP, SU, SL, SJ; helyi: CE, SH, DA, CB, M, CC, SB. */
export type OfficeKind = 'P' | 'VP' | 'C' | 'J' | 'H' | 'D' | 'S' | 'G' | 'LG' | 'AG' | 'SS' | 'TR' | 'AU' | 'SP' | 'SU' | 'SL' | 'SJ' | 'CE' | 'SH' | 'DA' | 'CB' | 'M' | 'CC' | 'SB';
const LEVEL: Record<OfficeKind, UsLevel> = { P: 'F', VP: 'F', C: 'F', J: 'F', H: 'F', D: 'F', S: 'F', G: 'S', LG: 'S', AG: 'S', SS: 'S', TR: 'S', AU: 'S', SP: 'S', SU: 'S', SL: 'S', SJ: 'S', CE: 'L', SH: 'L', DA: 'L', CB: 'L', M: 'L', CC: 'L', SB: 'L' };
/** A tagállami szinten választott, egész tagállamra szóló tisztségek sorrendje. */
export const STATEWIDE: OfficeKind[] = ['G', 'LG', 'AG', 'SS', 'TR', 'AU', 'SP'];

/**
 * Felbontott tisztségkulcs. `st`: tagállam sorszáma (−1, ha a kulcs nem tagállamhoz kötött: P, VP, C, J, illetve a helyi kulcsoknál, ahol az egység sorszámából következik);
 * `i`: a kulcs száma – képviselőházi körzet a tagállamon belül (1-től), szenátusi osztály (1–3), tagállami kamarai hely (0-tól), bírói hely, megye, város vagy iskolakörzet sorszáma; `code`: a kormánytag tisztségkódja.
 */
export interface OfficeRef { k: OfficeKind; st: number; i: number; code?: string }

export function parseOffice(of: OfficeKey): OfficeRef {
  const c = of.indexOf(':');
  if (c < 0) return { k: of as OfficeKind, st: -1, i: -1 };
  const k = of.slice(0, c) as OfficeKind, rest = of.slice(c + 1);
  if (k === 'C') return { k, st: -1, i: -1, code: rest };
  if (k === 'J' || k === 'CE' || k === 'SH' || k === 'DA' || k === 'CB' || k === 'M' || k === 'CC' || k === 'SB') return { k, st: -1, i: Number(rest) };
  const d = rest.indexOf('-');
  if (d < 0) return { k, st: stOf(rest), i: -1 };
  return { k, st: stOf(rest.slice(0, d)), i: Number(rest.slice(d + 1)) };
}

export const kindOf = (of: OfficeKey): OfficeKind => { const c = of.indexOf(':'); return (c < 0 ? of : of.slice(0, c)) as OfficeKind; };
export const levelOf = (of: OfficeKey): UsLevel => LEVEL[kindOf(of)] ?? 'L';

/** Kulcsok előállítása. */
export const OF = {
  P: 'P' as OfficeKey, VP: 'VP' as OfficeKey,
  cab: (code: string): OfficeKey => 'C:' + code,
  just: (n: number): OfficeKey => 'J:' + n,
  /** képviselőházi hely: tagállam és körzetszám (1-től; az egyetlen körzetű tagállamé 1) */
  house: (st: number, n: number): OfficeKey => `H:${USPS[st]}-${n}`,
  del: (st: number): OfficeKey => 'D:' + USPS[st],
  sen: (st: number, cl: number): OfficeKey => `S:${USPS[st]}-${cl}`,
  /** egész tagállamra szóló tisztség (G, LG, AG, SS, TR, AU, SP) és tagállami legfelsőbb bíróság */
  st: (k: OfficeKind, st: number): OfficeKey => `${k}:${USPS[st]}`,
  /** tagállami kamarai hely: `ch` 0 = felsőház (vagy az egyetlen kamara), 1 = alsóház; `seat` a kamara helysorszáma (0-tól) */
  leg: (st: number, ch: 0 | 1, seat: number): OfficeKey => `${ch === 0 ? 'SU' : 'SL'}:${USPS[st]}-${seat}`,
  cty: (k: 'CE' | 'SH' | 'DA' | 'CB', cty: number): OfficeKey => `${k}:${cty}`,
  mayor: (place: number): OfficeKey => 'M:' + place,
  council: (place: number): OfficeKey => 'CC:' + place,
  school: (sd: number): OfficeKey => 'SB:' + sd,
};
