/**
 * names.json olvasója: a kitalált amerikai szereplők névgenerátorának forrástáblái (építő: tools/data/us/build-names.mjs).
 * Minden oszlop dokumentált (`doc`): a 2010-es népszámlálás leggyakoribb vezetéknevei és az 1990-es népszámlálási minta leggyakoribb
 * keresztnevei, változtatás nélkül; csak a kis- és nagybetűs írásmódot állítja elő az építő (a forrás csupa nagybetűs).
 * A visszafejtés az első használatkor történik (import idején nincs munka).
 */
import raw from '../../data/usa/names.json' with { type: 'json' };
import type { IntCol, StrCol } from './pack.ts';
import { col, txt } from './pack.ts';

/** Forrásleírás a csomag fejlécében. */
export interface NamesSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A csomag fejléce: változat, állapotnap, források, oszloponkénti státusz (`doc`), megjegyzések. */
/** `src`: oszlop → forrásazonosítók; egy oszlopra a leghosszabb illeszkedő előtag érvényes (lásd `namesSourcesOf`). */
export interface NamesMeta { v: number; asOf: string; sources: NamesSource[]; status: Record<string, string>; src: Record<string, string[]>; notes: string[] }
/** Vezetéknevek (2010-es népszámlálás), csökkenő darabszám szerint. */
export interface SurnameTable {
  /** Sorok száma. */
  n: number;
  /** A forrásfájl által lefedett teljes népesség, fő (az „ALL OTHER NAMES” sorral együtt); dokumentált. */
  tot: number;
  /** Az írásmód bizonytalansága miatt kihagyott nevek száma a kiválasztott rangtartományban. */
  drop: number;
  /** Az „ALL OTHER NAMES” sor: [darabszám fő, majd a hat csoport aránya 0,1 %-ban, a `NAME_GROUPS` sorrendjében]; dokumentált. */
  oth: number[];
  /** A név játékbeli írásmódja (pl. McDonald, O'Brien, De La Cruz); dokumentált név, az írásmód az építőé. */
  name: StrCol;
  /** A név viselőinek száma, fő; dokumentált. */
  cnt: IntCol;
  /** Nem spanyol ajkú fehér arány, 0,1 %; −1 = a forrás elnyomott „(S)” cellája; dokumentált. */
  w: IntCol;
  /** Nem spanyol ajkú fekete arány, 0,1 %; −1 = elnyomott; dokumentált. */
  b: IntCol;
  /** Nem spanyol ajkú ázsiai és csendes-óceáni arány, 0,1 %; −1 = elnyomott; dokumentált. */
  a: IntCol;
  /** Nem spanyol ajkú amerikai indián és alaszkai őslakos arány, 0,1 %; −1 = elnyomott; dokumentált. */
  i: IntCol;
  /** Nem spanyol ajkú, két vagy több rasszhoz tartozók aránya, 0,1 %; −1 = elnyomott; dokumentált. */
  m: IntCol;
  /** Spanyol ajkú (hispán) arány, 0,1 %; −1 = elnyomott; dokumentált. */
  h: IntCol;
}
/** Keresztnevek (1990-es népszámlálási minta) egy nemre, csökkenő gyakoriság szerint. */
export interface GivenTable {
  /** Sorok száma. */
  n: number;
  /** A név nagy kezdőbetűvel; dokumentált. */
  name: StrCol;
  /** A név gyakorisága az adott nem körében, 0,001 % (a forrás három tizedesre kerekített százaléka); dokumentált. */
  fq: IntCol;
}
export interface NamesPack { meta: NamesMeta; sur: SurnameTable; f: GivenTable; m: GivenTable }

const P = raw as unknown as NamesPack;

/** A hat csoport kódja a forrás oszlopsorrendjében: fehér, fekete, ázsiai és csendes-óceáni, amerikai indián és alaszkai őslakos, két vagy több rassz, spanyol ajkú. */
export const NAME_GROUPS = ['w', 'b', 'a', 'i', 'm', 'h'] as const;
export type NameGroup = (typeof NAME_GROUPS)[number];
/** A csoportkódok magyar megnevezése (a felület ezt mutatja). */
export const NAME_GROUP_HU: Record<NameGroup, string> = {
  w: 'nem spanyol ajkú fehér', b: 'nem spanyol ajkú fekete', a: 'ázsiai és csendes-óceáni', i: 'amerikai indián és alaszkai őslakos', m: 'két vagy több rassz', h: 'spanyol ajkú',
};

/** A csomag fejléce (források, státuszok). */
export function namesMeta(): NamesMeta { return P.meta; }
/** Egy oszlop (pl. `sur.cnt`, `f.fq`) forrásazonosítói: a fejléc `src` táblájának leghosszabb illeszkedő előtagja. */
export function namesSourcesOf(column: string): string[] {
  let best = '';
  for (const k of Object.keys(P.meta.src)) if ((column === k || column.startsWith(k + '.')) && k.length > best.length) best = k;
  return best ? P.meta.src[best] : [];
}
/** A vezetéknevek száma. */
export function surnameCount(): number { return P.sur.n; }
/** A vezetéknevek csökkenő gyakoriság szerint (index = rang − 1 a kiválasztott listában). */
export function surnames(): string[] { return txt(P.sur.name); }
/** A vezetéknevek viselőinek száma (fő), a `surnames()` sorrendjében. */
export function surnameCounts(): Float64Array { return col(P.sur.cnt); }
/** Egy csoport aránya a név viselői között, 0,1 %-ban (0–1000); −1 = a forrás elnyomott cellája (nincs dokumentált adat). */
export function surnameShares(g: NameGroup): Float64Array { return col(P.sur[g]); }
/** A forrásfájl által lefedett teljes népesség (fő): a darabszámok ehhez viszonyítva adnak népességi arányt. */
export function surnameTotal(): number { return P.sur.tot; }
/** A listán kívüli nevek összesítő sora: darabszám (fő) és a hat csoport aránya 0,1 %-ban. */
export function surnameOther(): { count: number; shares: Record<NameGroup, number> } {
  const o = P.sur.oth; return { count: o[0], shares: { w: o[1], b: o[2], a: o[3], i: o[4], m: o[5], h: o[6] } };
}
/** Keresztnevek nem szerint (0 = férfi, 1 = nő – ugyanaz a kódolás, mint a személytáblák `x` oszlopa), csökkenő gyakoriság szerint. */
export function givenNames(sex: 0 | 1): string[] { return txt((sex ? P.f : P.m).name); }
/** A keresztnevek gyakorisága az adott nem körében, 0,001 %-ban, a `givenNames(sex)` sorrendjében. */
export function givenFreq(sex: 0 | 1): Float64Array { return col((sex ? P.f : P.m).fq); }
