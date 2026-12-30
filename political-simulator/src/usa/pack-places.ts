/**
 * places.json olvasója (építő: tools/data/us/build-places.mjs): az Egyesült Államok települései, nagy iskolarendszerei és a
 * megyék helyi önkormányzati összesítői.
 *  - `pl`: a 10 000 főnél népesebb bejegyzett települések és a településként működő town/township egységek egy táblában,
 *    a 2025-ös népesség csökkenő sorrendjében. T1 = az első `n1` sor (legalább 100 000 fő), T2 = a következők `n12`-ig
 *    (25 000–99 999 fő), T3 = a többi. Az első 982 sor az 50 000 főnél népesebb egységek köre (a polgármesterek táblájának sorai).
 *  - `sd`: a legalább 10 000 tanulós iskolarendszerek, a tanulólétszám csökkenő sorrendjében.
 *  - `ca`: megyénként (a közös megyesorrendben) a helyi önkormányzatok száma, pénzügyei, létszáma, és az 1992-es választott tisztségviselők.
 * Minden oszlop hivatalos forrásból származik; a többség dokumentált (`doc`), hat oszlop és a pontok `mixed`: a települések pénzügyeinél
 * (`pl.fin`) a soronkénti `q`, a megyei `ca.own`, `ca.exp` oszlopnál az `fq`, a `ca.emp` oszlopnál az `eq` jelző mondja meg, hogy az egység
 * tételeit többségében jelentették-e (1), vagy legalább felerészt a Census imputálta (2). A pontok 17 parti településnél (`pl.snap`)
 * számított helyek, mert a Gazetteer belső pontja ott vízre esik.
 * A −1 mindenütt azt jelenti: nincs dokumentált adat. A visszafejtés az első használatkor történik (import idején nincs munka).
 */
import raw from '../../data/usa/places.json' with { type: 'json' };
import type { IntCol, StrCol } from './pack.ts';
import { col, txt } from './pack.ts';

/** Forrásleírás a csomag fejlécében. */
export interface PlacesSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A csomag fejléce: változat, állapotnap, források, oszloponkénti státusz, oszlop → forrásazonosítók (a leghosszabb illeszkedő előtag érvényes), megjegyzések. */
export interface PlacesMeta { v: number; asOf: string; sources: PlacesSource[]; status: Record<string, string>; src: Record<string, string[]>; notes: string[] }

/** A T1/T2 települések társadalmi képe (ACS 2020–2024, ötéves becslés); minden oszlop `n12` hosszú, dokumentált; −1 = nincs dokumentált adat. */
export interface PlaceProfileTable {
  /** A forrás azonosítója a fejlécben. */
  src: string;
  /** Nem spanyol ajkú fehérek aránya a népességben, 0,1 %; dokumentált. */
  wh: IntCol;
  /** Nem spanyol ajkú feketék aránya, 0,1 %; dokumentált. */
  bl: IntCol;
  /** Spanyol ajkúak (hispánok) aránya, 0,1 %; dokumentált. */
  hi: IntCol;
  /** Nem spanyol ajkú ázsiaiak aránya, 0,1 %; dokumentált. */
  as: IntCol;
  /** Legalább alapdiplomások (BA+) aránya a 25 éves és idősebb népességben, 0,1 %; dokumentált. */
  ba: IntCol;
  /** A háztartások mediánjövedelme, dollár (2024-es dollár); 250001 = a forrás felső kódja (250 000 dollár fölött); dokumentált. */
  inc: IntCol;
  /** A szegénységi küszöb alatt élők aránya (akikre a szegénységi státusz megállapítható), 0,1 %; dokumentált. */
  pov: IntCol;
  /** A 65 éves és idősebbek aránya, 0,1 %; dokumentált. */
  a65: IntCol;
}
/** A T1/T2 települések önkormányzatának pénzügyei (2022-es önkormányzati cenzus); minden oszlop `n12` hosszú. */
export interface PlaceFinanceTable {
  /** Pénzügyi év. */
  fy: number;
  /**
   * Általános bevétel egy főre, dollár (a szövetségi, tagállami és más helyi önkormányzattól kapott pénzzel együtt; a 2022. július 1-jei
   * népességbecsléssel osztva); −1 = nincs adat; vegyes státusz: lásd `q`.
   */
  rev: IntCol;
  /** Közvetlen általános kiadás egy főre, dollár; −1 = nincs adat; vegyes státusz: lásd `q`. */
  exp: IntCol;
  /** Fennálló adósság egy főre, dollár; −1 = nincs adat (vagy a forrás negatív értéket közöl); vegyes státusz: lásd `q`. */
  debt: IntCol;
  /**
   * Soronkénti jelző, egy számjegy: 0 = nincs dokumentált adat (az egységnek nincs sora a forrásban, vagy a rekordja hibás: az egyik
   * oldala nulla, illetve a bevétele és a kiadása több mint háromszorosan eltér), 1 = a tételek többsége jelentett (dokumentált),
   * 2 = a tételek legalább fele a Census imputálása (becslés).
   */
  q: string;
}
/** Települések (bejegyzett települések és town/township egységek). */
export interface PlaceTable {
  /** Sorok száma. */
  n: number;
  /** A T1 sorok száma (2025-ben legalább 100 000 fő): az első `n1` sor. */
  n1: number;
  /** A T1 és T2 sorok száma együtt (legalább 25 000 fő): az első `n12` sor; a `prof` és a `fin` oszlopai ilyen hosszúak. */
  n12: number;
  /** A town/township sorok száma (az `own` oszlop hossza). */
  nTown: number;
  /** A térkép rácsa: x km = x0 + gx·q, y km = y0 + gy·q (összetett Albers-vászon, y lefelé nő). */
  tr: { q: number; x0: number; y0: number };
  /** Megjelenített név a jogállást jelölő utótag nélkül (pl. New York, Hempstead); dokumentált. */
  name: StrCol;
  /** Soronként egy betű: a település fajtája (lásd `PLACE_KIND_HU`); kisbetű = bejegyzett település, nagybetű = town/township; dokumentált. */
  kind: string;
  /** A tagállam indexe a közös tagállamsorrendben; dokumentált. */
  st: IntCol;
  /** A fő megye indexe a közös megyesorrendben (több megyére kiterjedő településnél a legnépesebb rész megyéje); dokumentált. */
  cty: IntCol;
  /** Az 5 jegyű FIPS-kód számként (település- vagy megye alatti egység kódja); a 7 jegyű kód = tagállam FIPS + ez öt jegyre kiegészítve; dokumentált. */
  code: IntCol;
  /** Népesség 2025. július 1-jén, fő (Census Vintage 2025 becslés); dokumentált; nem növekvő sorrendben. */
  p25: IntCol;
  /** A 2020. április 1-jei becslési alap, fő (a népszámlálás száma a 2025-ös határokra és javításokkal; nem a közzétett népszámlálási adat); dokumentált. */
  p20: IntCol;
  /** A belső pont vízszintes rácskoordinátája (rácsegység, lásd `tr`); dokumentált pontból számolva. */
  gx: IntCol;
  /** A belső pont függőleges rácskoordinátája (rácsegység, lásd `tr`); dokumentált pontból számolva. */
  gy: IntCol;
  /** Azoknak a soroknak az indexe, ahol a Gazetteer belső pontja vízre esett, és számított (becsült) szárazföldi pont áll helyette. */
  snap: number[];
  /** Csak a town/township sorokra, azok sorrendjében: a 2025-ös népességből a bejegyzett településeken kívül élők, fő; dokumentált. */
  own: IntCol;
  /** Társadalmi kép az első `n12` sorra. */
  prof: PlaceProfileTable;
  /** Önkormányzati pénzügyek az első `n12` sorra. */
  fin: PlaceFinanceTable;
}
/** Nagy iskolarendszerek (F-33, 2024-es pénzügyi év). */
export interface SchoolTable {
  /** Sorok száma. */
  n: number;
  /** Pénzügyi év. */
  fy: number;
  /** Az iskolarendszer neve (a forrás rövidített, nagybetűs nevéből kibontva); dokumentált. */
  name: StrCol;
  /** A tagállam indexe a közös tagállamsorrendben; dokumentált. */
  st: IntCol;
  /** A megye indexe a közös megyesorrendben (a forrás megyekódja; New York City: New York megye); dokumentált. */
  cty: IntCol;
  /** Őszi tanulólétszám, fő; dokumentált; nem növekvő sorrendben. */
  enr: IntCol;
  /** Összes bevétel tanulónként, dollár (összes bevétel / tanulólétszám); dokumentált számokból. */
  rev: IntCol;
  /** Folyó kiadás tanulónként, dollár (a forrás saját mutatója); dokumentált. */
  cur: IntCol;
  /** Soronként egy számjegy: a fenntartó kormányzat típusa (0 tagállam, 1 megye, 2 település, 3 township, 5 önálló iskolakörzet); dokumentált. */
  typ: string;
}
/** Megyei összesítők a közös megyesorrendben; −1 = nincs dokumentált adat (Kalawao megye, Puerto Rico és a szigetterületek). */
export interface CountyAreaTable {
  /** Sorok száma (= a megyék száma). */
  n: number;
  /** A darabszámok éve (a 2026. június 30-án végződő pénzügyi évben működő önkormányzatok). */
  yCount: number;
  /** A pénzügyi és létszámadatok éve. */
  yFin: number;
  /** A választott tisztségviselők felmérésének éve. */
  yEo: number;
  /** New York City egyetlen megyei terület: `host` = a darabszámokat hordozó sor (New York megye), `parts` = a másik négy megye sorai. */
  nyc: { host: number; parts: number[] };
  /** Megyei önkormányzatok száma (0 vagy 1); dokumentált. */
  co: IntCol;
  /** Települési önkormányzatok száma; dokumentált. */
  mu: IntCol;
  /** Township-önkormányzatok száma; dokumentált. */
  tw: IntCol;
  /** Különleges célú körzetek száma; dokumentált. */
  sp: IntCol;
  /** Önálló iskolakörzetek száma; dokumentált. */
  si: IntCol;
  /** Más önkormányzattól függő iskolarendszerek száma; dokumentált. */
  sdp: IntCol;
  /**
   * A megye területén működő összes helyi önkormányzat saját általános bevétele (adók, díjak, egyéb) egy főre, dollár, 2022;
   * az egységrekordok összege; −1 = nincs dokumentált adat; vegyes státusz: lásd `fq`.
   */
  own: IntCol;
  /** Ugyanezek közvetlen általános kiadása egy főre, dollár, 2022; −1 = nincs dokumentált adat; vegyes státusz: lásd `fq`. */
  exp: IntCol;
  /**
   * A két pénzügyi oszlop minősége megyénként, egy számjegy: 0 = nincs dokumentált adat (nincs sor, vagy a megyei önkormányzat,
   * illetve egy a népesség legalább tizedét adó település rekordja hiányos a forrásban), 1 = az általános bevétel többsége
   * jelentett rekordokból áll össze (dokumentált), 2 = legalább a fele többségében imputált egységektől származik (becslés).
   */
  fq: string;
  /** Ugyanezek teljes munkaidős alkalmazottai 10 000 lakosra, 2022. március; −1 = nincs dokumentált adat; vegyes státusz: lásd `eq`. */
  emp: IntCol;
  /**
   * Megyénként egy számjegy a létszámadat minőségéről: 0 = nincs dokumentált adat (nincs sor; a megyei önkormányzat rekordjában nincs
   * teljes munkaidős alkalmazott; vagy üres egy a népesség legalább tizedét adó település rekordja), 1 = a létszám többsége nem
   * imputált tétel (dokumentált), 2 = legalább a fele a Census imputálása (becslés).
   */
  eq: string;
  /** Választott megyei tisztségviselők száma, 1992; dokumentált. */
  eoC: IntCol;
  /** Választott települési tisztségviselők száma, 1992; dokumentált. */
  eoM: IntCol;
  /** Választott township-tisztségviselők száma, 1992; dokumentált. */
  eoT: IntCol;
  /** Választott iskolakörzeti tisztségviselők száma, 1992; dokumentált. */
  eoS: IntCol;
  /** Választott különleges körzeti tisztségviselők száma, 1992; dokumentált. */
  eoD: IntCol;
  /** Ugyanez tagállamonként a közös tagállamsorrendben (c megye, m település, t township, s iskolakörzet, d különleges körzet), fő; −1 = nincs adat; dokumentált. */
  eoSt: { c: number[]; m: number[]; t: number[]; s: number[]; d: number[] };
}
export interface PlacesPack {
  meta: PlacesMeta;
  /** A tagállamok kétjegyű FIPS-kódja a közös tagállamsorrendben (a 7 jegyű településkód előállításához). */
  stFips: string[];
  pl: PlaceTable;
  sd: SchoolTable;
  ca: CountyAreaTable;
}

const P = raw as unknown as PlacesPack;

/** A településfajták betűjele: kisbetű = bejegyzett település, nagybetű = town/township (megye alatti közigazgatási egység). */
export type PlaceKind = 'c' | 't' | 'v' | 'b' | 'm' | 'u' | 'd' | 'T' | 'C' | 'N';
/** A fajták magyar megnevezése (a felület ezt mutatja). */
export const PLACE_KIND_HU: Record<PlaceKind, string> = {
  c: 'város (city)', t: 'kisváros (town)', v: 'község (village)', b: 'borough', m: 'municipality', u: 'összevont város–megye', d: 'népszámlálási kijelölt hely',
  T: 'township', C: 'charter township', N: 'town (megye alatti egység)',
};
/** A fenntartó kormányzat típusa az iskolarendszereknél (a Census kódja szerint). */
export const SCHOOL_TYPE_HU: Record<number, string> = { 0: 'tagállami fenntartású', 1: 'megyei fenntartású', 2: 'települési fenntartású', 3: 'township-fenntartású', 5: 'önálló iskolakörzet' };

export type PlaceColKey = 'st' | 'cty' | 'code' | 'p25' | 'p20';
export type PlaceProfileKey = 'wh' | 'bl' | 'hi' | 'as' | 'ba' | 'inc' | 'pov' | 'a65';
export type PlaceFinanceKey = 'rev' | 'exp' | 'debt';
export type SchoolColKey = 'st' | 'cty' | 'enr' | 'rev' | 'cur';
export type CountyAreaKey = 'co' | 'mu' | 'tw' | 'sp' | 'si' | 'sdp' | 'own' | 'exp' | 'emp' | 'eoC' | 'eoM' | 'eoT' | 'eoS' | 'eoD';
export type ElectedKey = 'c' | 'm' | 't' | 's' | 'd';

/** A csomag fejléce (források, státuszok). */
export function placesMeta(): PlacesMeta { return P.meta; }
/** Egy oszlop (pl. `pl.fin.rev`, `ca.eoC`) forrásazonosítói: a fejléc `src` táblájának leghosszabb illeszkedő előtagja. */
export function placesSourcesOf(column: string): string[] {
  let best = '';
  for (const k of Object.keys(P.meta.src)) if ((column === k || column.startsWith(k + '.')) && k.length > best.length) best = k;
  return best ? P.meta.src[best] : [];
}

// ---- települések ------------------------------------------------------------------------------------------------------------
/** A települések száma (minden szint együtt). */
export function placeCount(): number { return P.pl.n; }
/** Egy szint sorainak száma: 1 = legalább 100 000 fő, 2 = 25 000–99 999, 3 = 10 000–24 999. */
export function placeTierCount(tier: 1 | 2 | 3): number { return tier === 1 ? P.pl.n1 : tier === 2 ? P.pl.n12 - P.pl.n1 : P.pl.n - P.pl.n12; }
/** A társadalmi képpel és pénzügyi adatokkal ellátott sorok száma (T1 + T2): ezek a tábla első sorai. */
export function placeProfiledCount(): number { return P.pl.n12; }
/** Az `i`. település szintje (1, 2 vagy 3) a 2025-ös népesség alapján. */
export function placeTier(i: number): 1 | 2 | 3 { return i < P.pl.n1 ? 1 : i < P.pl.n12 ? 2 : 3; }
/** A települések megjelenített neve, a tábla sorrendjében. */
export function placeNames(): string[] { return txt(P.pl.name); }
/** Az `i`. település fajtája (lásd `PLACE_KIND_HU`). */
export function placeKind(i: number): PlaceKind { return P.pl.kind[i] as PlaceKind; }
/** Igaz, ha az `i`. sor town/township (megye alatti közigazgatási egység), nem bejegyzett település. */
export function placeIsTown(i: number): boolean { const k = P.pl.kind[i]; return k === 'T' || k === 'C' || k === 'N'; }
/**
 * Igaz, ha az `i`. sor olyan town/township, amelynek a lakói többségükben (a felénél kevesebben a „saját” népesség) bejegyzett településeken
 * élnek: a sor lényegében más sorok megismétlése (például Niles township, Capital township). A várostérképről, a rangsorokból és az
 * összegekből ki kell hagyni; az összegekhez a `placeOwnPop` az átfedés nélküli népesség. Dokumentált számokból (`own` / `p25` < 0,5).
 */
export function placeIsOverlay(i: number): boolean { return placeIsTown(i) && placeOwnPop()[i] < 0.5 * col(P.pl.p25)[i]; }
/** Igaz, ha az `i`. sor pontja számított (becsült) szárazföldi hely, mert a Gazetteer belső pontja vízre esett (17 parti település). */
export function placePointEstimated(i: number): boolean { return P.pl.snap.includes(i); }
/**
 * Egy települési oszlop: `st` tagállamindex, `cty` a fő megye indexe, `code` 5 jegyű FIPS-kód számként,
 * `p25` népesség 2025. július 1-jén (fő), `p20` a 2020. április 1-jei becslési alap (fő). Mind dokumentált.
 */
export function placeCol(k: PlaceColKey): Float64Array { return col(P.pl[k]); }
let xy: { x: Float64Array; y: Float64Array } | undefined;
/** A települések vetített pontja a térkép vásznán, kilométerben (x keletre, y délre nő): ugyanaz a vetület és rács, mint a térképé. */
export function placeXY(): { x: Float64Array; y: Float64Array } {
  if (!xy) { const { q, x0, y0 } = P.pl.tr, gx = col(P.pl.gx), gy = col(P.pl.gy); xy = { x: gx.map((v) => x0 + v * q), y: gy.map((v) => y0 + v * q) }; }
  return xy;
}
/** Az `i`. település 7 jegyű kódja: a tagállam FIPS-kódja + a település vagy town/township 5 jegyű kódja (a polgármesterek táblájának kulcsa). */
export function placeGeoid(i: number): string { return P.stFips[col(P.pl.st)[i]] + String(col(P.pl.code)[i]).padStart(5, '0'); }
let byGeoid: Map<string, number> | undefined;
/** A 7 jegyű kódhoz tartozó sor indexe; −1, ha a település nincs a táblában (10 000 fő alatti vagy ismeretlen). */
export function placeIndexByGeoid(geoid: string): number {
  if (!byGeoid) { byGeoid = new Map(); for (let i = 0; i < P.pl.n; i++) byGeoid.set(placeGeoid(i), i); }
  return byGeoid.get(geoid) ?? -1;
}
let ownPop: Float64Array | undefined;
/**
 * Átfedés nélküli népesség 2025-ben (fő): bejegyzett településnél a teljes népesség, town/township sornál csak a területén
 * fekvő bejegyzett településeken kívül élők (a town/township népessége a benne fekvő településekét is tartalmazza).
 */
export function placeOwnPop(): Float64Array {
  if (!ownPop) { const p25 = col(P.pl.p25), own = col(P.pl.own); ownPop = new Float64Array(P.pl.n); let t = 0; for (let i = 0; i < P.pl.n; i++) ownPop[i] = placeIsTown(i) ? own[t++] : p25[i]; }
  return ownPop;
}
/**
 * A társadalmi kép egy oszlopa az első `placeProfiledCount()` sorra (ACS 2020–2024): arányok 0,1 %-ban (`wh` fehér, `bl` fekete,
 * `hi` spanyol ajkú, `as` ázsiai, `ba` diplomások a 25+ évesek között, `pov` szegénységi arány, `a65` 65 évesek és idősebbek),
 * `inc` a háztartások mediánjövedelme dollárban (250001 = 250 000 fölött). −1 = nincs dokumentált adat.
 */
export function placeProfile(k: PlaceProfileKey): Float64Array { return col(P.pl.prof[k]); }
/**
 * A pénzügyek egy oszlopa az első `placeProfiledCount()` sorra, dollár/fő, 2022-es pénzügyi év: `rev` általános bevétel,
 * `exp` közvetlen általános kiadás, `debt` fennálló adósság. −1 = nincs dokumentált adat. Town/township sornál a township
 * saját (jellemzően kicsi) költségvetése áll itt, nem a területén fekvő városoké.
 */
export function placeFinance(k: PlaceFinanceKey): Float64Array { return col(P.pl.fin[k]); }
/** Az `i`. sor pénzügyi adatainak minősége: 0 = nincs adat (vagy a sor T3), 1 = többségében jelentett tételek (dokumentált), 2 = legalább felerészt a Census imputálása (becslés). */
export function placeFinanceQuality(i: number): 0 | 1 | 2 { return i < P.pl.n12 ? (+P.pl.fin.q[i] as 0 | 1 | 2) : 0; }
/** A települési pénzügyek pénzügyi éve. */
export function placeFinanceYear(): number { return P.pl.fin.fy; }

// ---- iskolarendszerek ---------------------------------------------------------------------------------------------------------
/** A legalább 10 000 tanulós iskolarendszerek száma. */
export function schoolCount(): number { return P.sd.n; }
/** Az iskolarendszerek neve, a tanulólétszám csökkenő sorrendjében. */
export function schoolNames(): string[] { return txt(P.sd.name); }
/**
 * Egy iskolarendszer-oszlop: `st` tagállamindex, `cty` megyeindex, `enr` őszi tanulólétszám (fő), `rev` összes bevétel
 * tanulónként (dollár), `cur` folyó kiadás tanulónként (dollár); 2024-es pénzügyi év, mind dokumentált.
 */
export function schoolCol(k: SchoolColKey): Float64Array { return col(P.sd[k]); }
/** Az `i`. iskolarendszer fenntartójának típusa (lásd `SCHOOL_TYPE_HU`): 5 = önálló iskolakörzet, a többi más önkormányzattól függ. */
export function schoolType(i: number): number { return +P.sd.typ[i]; }
/** Az iskolarendszerek pénzügyi éve. */
export function schoolYear(): number { return P.sd.fy; }

// ---- megyei összesítők ----------------------------------------------------------------------------------------------------------
/**
 * Egy megyei oszlop a közös megyesorrendben; −1 = nincs dokumentált adat. Darabszámok (2026): `co` megyei, `mu` települési,
 * `tw` township-önkormányzat, `sp` különleges körzet, `si` önálló, `sdp` függő iskolarendszer. Pénzügy (2022): `own` saját
 * általános bevétel, `exp` közvetlen általános kiadás, dollár/fő; `emp` teljes munkaidős alkalmazott 10 000 lakosra.
 * 1992: `eoC`, `eoM`, `eoT`, `eoS`, `eoD` választott tisztségviselők száma (megye, település, township, iskolakörzet, különleges körzet).
 */
export function countyAreaCol(k: CountyAreaKey): Float64Array { return col(P.ca[k]); }
/**
 * Az `i`. megye pénzügyi oszlopainak (`own`, `exp`) minősége: 0 = nincs dokumentált adat, 1 = többségében jelentett rekordok
 * (dokumentált), 2 = többségében a Census imputálása (becslés). A Census az egységszintű rekordokat egyenként nem ellenőrzi:
 * az értékek tájékoztató jellegűek.
 */
export function countyAreaFinanceQuality(i: number): 0 | 1 | 2 { return +P.ca.fq[i] as 0 | 1 | 2; }
/**
 * Az `i`. megye létszámadatának (`emp`) minősége: 0 = nincs dokumentált adat, 1 = a teljes munkaidős létszám többsége nem imputált
 * tétel (dokumentált), 2 = legalább a fele a Census imputálása (becslés). Az érték az egységrekordok összege, tájékoztató jellegű.
 */
export function countyAreaEmploymentQuality(i: number): 0 | 1 | 2 { return +P.ca.eq[i] as 0 | 1 | 2; }
/** Az évek, amelyekre a megyei oszlopok vonatkoznak: darabszámok, pénzügy és létszám, választott tisztségviselők. */
export function countyAreaYears(): { count: number; fin: number; eo: number } { return { count: P.ca.yCount, fin: P.ca.yFin, eo: P.ca.yEo }; }
/**
 * A megye darabszámait hordozó sor indexe: rendszerint maga a megye; New York City négy megyéjénél New York megye sora
 * (a Census egy megyei területként kezeli az öt megyét); −1, ha a megyére nincs dokumentált adat.
 */
export function countyAreaHost(i: number): number { return P.ca.nyc.parts.includes(i) ? P.ca.nyc.host : col(P.ca.co)[i] < 0 ? -1 : i; }
/** Az 1992-ben választott helyi tisztségviselők száma összesen az `i`. megyében; −1 = nincs dokumentált adat. */
export function countyElected92(i: number): number {
  const c = col(P.ca.eoC)[i]; if (c < 0) return -1;
  return c + col(P.ca.eoM)[i] + col(P.ca.eoT)[i] + col(P.ca.eoS)[i] + col(P.ca.eoD)[i];
}
/** Az 1992-ben választott helyi tisztségviselők száma tagállamonként, a kormányzat típusa szerint (a közös tagállamsorrendben; −1 = nincs adat). */
export function stateElected92(k: ElectedKey): number[] { return P.ca.eoSt[k]; }
