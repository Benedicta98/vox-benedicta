/**
 * lean.json olvasója: a dokumentált választási alapvonal és az illesztett pártmodell
 * (építő: tools/data/us/build-lean.mjs, leírás: tools/data/us/README-lean.md).
 *
 * Tartalom:
 *   – megyei elnökválasztási eredmények: 2016, 2020, 2024 szavazatszámmal (D, R, egyéb), 2000–2012 kétpárti demokrata aránnyal (0,1 %);
 *   – a pártmodell (modellbecslés): évenkénti regresszió a megyei kétpárti logitra nyolc standardizált profildimenzióval és kilenc
 *     körzeti (Census division) állandóval; ebből a 2024-hez rögzített megyei maradék, az együtthatók évsora (az átrendeződés adata),
 *     a megyén belüli eltérések felületdarabonként (face), a körzetek becsült kétpárti aránya és a részvétel;
 *   – a 2026-os képviselőházi eredmények körzetenként (harmadlagos forrás) és a belőlük adódó országos környezet;
 *   – az országos részvételi sor 1976–2024.
 *
 * Sorrendek: minden tábla a közös sorrendben áll (stage/spine.json): `st` 56, `cty` 3 235, `cd120` és `cd119` 435–435, `sldu` 1 958,
 * `sldl` 4 873 sor; a face-ek a `faces_blocks.csv` sorai (14 441), megye szerint rendezve – a megye darabjai egymást követik.
 *
 * Adatállapot: a szavazatszámok soronként dokumentáltak vagy becsültek (`leanCountyStatus()`); a 2000–2016-os megyei sorok tudományos
 * (MEDSL), a 2020-as és 2024-es sorok harmadlagos (médiából gyűjtött) forrásból valók – ezt a `leanYearSource()` adja. Minden, ami a
 * modellből jön (maradék, együtthatók, face- és körzetértékek, részvételi arány), modellbecslés: a felületen „modellbecslés” felirattal
 * jelenhet meg. Hiányzó érték mindenütt `NaN` (a felület ilyenkor azt írja ki: „nincs dokumentált adat”).
 * A visszafejtés az első használatkor történik; import idején nincs munka. A visszaadott tömbök közösek: nem szabad módosítani őket.
 */
import raw from '../../data/usa/lean.json' with { type: 'json' };
import type { IntCol } from './pack.ts';
import { col } from './pack.ts';
import { clamp, dlog, sigmoid } from '../core/dmath.ts';

// ------------------------------------------------------------------ a fájl szerkezete

/** Forrásleírás a csomag fejlécében; `kind`: `official` hivatalos, `academic` tudományos összeállítás, `tertiary` harmadlagos. */
export interface LeanSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A csomag fejléce: változat, állapotnap, források, oszloponkénti státusz (`doc` | `est` | `mixed`), megjegyzések. */
export interface LeanMeta { v: number; asOf: string; sources: LeanSource[]; status: Record<string, string>; notes: string[] }

/** Megyék (3 235 sor). A szavazatoszlopok állapota soronként a `q` jel szerint dokumentált vagy becsült (`mixed`). */
export interface LeanCountyTable {
  /**
   * Sorállapot, megyénként egy betű: `d` minden év dokumentált; `n` ugyanaz, de a 2004-es és 2012-es arány a hivatalos tagállami
   * összegre skálázott (New York fúziós listái: becslés); `b` a 2000-es érték hiányzik (Broomfield); `c` 2024 dokumentált, 2000–2020
   * becslés (Connecticut tervezési régiói); `a` minden év becslés (Alaszka); `k` nincs külön eredmény (Kalawao: a szavazatok az `al`
   * szerinti megyében vannak); `x` nincs elnökválasztás (területek).
   */
  q: string;
  /** Demokrata szavazatok 2016-ban; darab; dokumentált vagy becsült a `q` szerint (ahol nincs adat: 0). */
  d16: IntCol;
  /** Republikánus szavazatok 2016-ban; darab; dokumentált vagy becsült a `q` szerint. */
  r16: IntCol;
  /** Egyéb jelöltekre adott szavazatok 2016-ban (összes − D − R); darab; dokumentált vagy becsült a `q` szerint. */
  o16: IntCol;
  /** Demokrata szavazatok 2020-ban; darab; dokumentált (harmadlagos forrás) vagy becsült a `q` szerint. */
  d20: IntCol;
  /** Republikánus szavazatok 2020-ban; darab; dokumentált (harmadlagos forrás) vagy becsült a `q` szerint. */
  r20: IntCol;
  /** Egyéb szavazatok 2020-ban; darab; dokumentált (harmadlagos forrás) vagy becsült a `q` szerint. */
  o20: IntCol;
  /** Demokrata szavazatok 2024-ben; darab; dokumentált (harmadlagos forrás), Alaszkában becsült. */
  d24: IntCol;
  /** Republikánus szavazatok 2024-ben; darab; dokumentált (harmadlagos forrás), Alaszkában becsült. */
  r24: IntCol;
  /** Egyéb szavazatok 2024-ben; darab; dokumentált (harmadlagos forrás), Alaszkában becsült. */
  o24: IntCol;
  /** A 2012-es kétpárti demokrata arány eltérése a 2016-ostól; 0,1 százalékpont; dokumentált vagy becsült a `q` szerint. */
  s12: IntCol;
  /** A 2008-as kétpárti demokrata arány eltérése a 2012-estől; 0,1 százalékpont; dokumentált vagy becsült a `q` szerint. */
  s08: IntCol;
  /** A 2004-es kétpárti demokrata arány eltérése a 2008-astól; 0,1 százalékpont; dokumentált vagy becsült a `q` szerint. */
  s04: IntCol;
  /** A 2000-es kétpárti demokrata arány eltérése a 2004-estől; 0,1 százalékpont; dokumentált vagy becsült a `q` szerint. */
  s00: IntCol;
  /** A 2024-hez rögzített megyei maradék: a 2024-es kétpárti logit és a modell különbsége; ezredlogit; modellbecslés. */
  b: IntCol;
  /** A 2016-os regresszió maradéka a `b` századlogitra kerekített értékéhez képest; századlogit; modellbecslés. */
  b16: IntCol;
  /** A 2020-as regresszió maradéka a `b` századlogitra kerekített értékéhez képest; századlogit; modellbecslés. */
  b20: IntCol;
  /** Részvétel 2024-ben: összes szavazat / választókorú állampolgárok (CVAP) becsült száma; 0,1 %; −1 = nincs; modellbecslés. */
  t24: IntCol;
  /** A 2020-as részvétel eltérése a 2024-estől; 0,1 százalékpont; modellbecslés. */
  t20: IntCol;
  /** A 2016-os részvétel eltérése a 2024-estől; 0,1 százalékpont; modellbecslés. */
  t16: IntCol;
  /** A megye face-einek száma (a face-ek megye szerint rendezettek); darab; dokumentált. */
  nf: IntCol;
  /** [külön eredmény nélküli megye sora, az a megye, amelyben a szavazatai szerepelnek] (Kalawao → Maui); dokumentált. */
  al: [number, number];
}
/** Face-ek (14 441 sor): a megyén belüli szerkezet; modellbecslés. */
export interface LeanFaceTable {
  /** A face 2024-es kétpárti logitjának eltérése a megyéétől az igazítás előtt; `oq` logit egységben; modellbecslés. */
  o: IntCol;
  /** A face becsült kétpárti (D + R) szavazatszáma 2024-ben; darab; megyénként a megye kétpárti szavazatát adja ki; modellbecslés. */
  v: IntCol;
  /** Az `o` oszlop egysége logitban (0,01). */
  oq: number;
}
/** Egy körzetréteg becsült kétpárti demokrata aránya az elnökválasztáson; modellbecslés. */
export interface LeanDistrictTable {
  /** 2024-es kétpárti demokrata arány; 0,1 %; −1 = nincs elnökválasztás a körzetben; modellbecslés. */
  s24: IntCol;
  /** A 2020-as arány eltérése a 2024-estől; 0,1 százalékpont; modellbecslés. */
  d20: IntCol;
  /** A 2016-os arány eltérése a 2024-estől; 0,1 százalékpont; modellbecslés. */
  d16: IntCol;
}
/** Tagállamok és területek (56 sor). */
export interface LeanStateTable {
  /** A Census Bureau körzete (division) 1–9; 0 = terület (nincs elnökválasztás); dokumentált. */
  div: number[];
  /** A tagállam megyéinek száma a közös sorrendben (a megyék tagállamonként összefüggő tartományt alkotnak); dokumentált. */
  nc: number[];
  /** Demokrata szavazatok [2016, 2020, 2024][tagállam]: a megyei sorok összege, Alaszkában a hivatalos tagállami összeg; darab; dokumentált. */
  d: number[][];
  /** Republikánus szavazatok ugyanígy; darab; dokumentált. */
  r: number[][];
  /** Egyéb szavazatok ugyanígy; darab; dokumentált. */
  o: number[][];
}
/** Az illesztett modell; minden eleme modellbecslés. */
export interface LeanModel {
  /** A nyolc dimenzió kulcsa a units.json profilkulcsaival: ba, dens, blk, his, asn, ain, a65, inc. */
  dims: string[];
  /** A dimenziók népességgel súlyozott megyei átlaga (50 tagállam + DC); arány (0–1), `dens`: log10(fő/km²), `inc`: ln(dollár). */
  m: number[];
  /** A dimenziók népességgel súlyozott megyei szórása ugyanabban az egységben. */
  s: number[];
  /** Együtthatók [év][dimenzió]: a kétpárti demokrata logit változása a dimenzió egy szórásnyi növekedésére. */
  beta: number[][];
  /** Körzeti állandók [év][division − 1]; logit. */
  fe: number[][];
  /** Illeszkedés évenként: megfigyelések száma, súlyozott R², maradék szórás (logit), ötszörös keresztellenőrzés R²-e. */
  fit: { n: number[]; r2: number[]; sd: number[]; cv: number[] };
  /** A megyén belüli gradiens (a 2024-es együtthatók körzeti adatra kalibrált megfelelője); logit / szórás. */
  g: number[];
  /**
   * A megyén belüli szerkezet kalibrációja: `rho` és `lam` a két gerincbüntetés; `rmse` a körzeti index (Cook PVI) négyzetes középhibája
   * pontban [megyei együtthatókkal, kalibrált gradienssel, a végleges oszlopokból]; `whole` [egész megyékből álló körzetek száma, hibájuk].
   */
  cal: { rho: number; lam: number; rmse: number[]; whole: number[] };
  /** Részvételi modell 2024-re: logit(szavazat / CVAP) együtthatói ugyanazokra a dimenziókra, körzeti állandók, R², maradék szórás. */
  turn: { beta: number[]; fe: number[]; r2: number; sd: number };
  /**
   * Becsült medián háztartási jövedelem ott, ahol a forrás (ACS) nem közöl értéket: [megyesor, dollár] párok; a tagállami medián ×
   * a megye és a tagállam egy főre jutó jövedelmének aránya. A modell ezzel az értékkel számolt.
   */
  imp: number[][];
}
/** A 2026. november 3-i képviselőházi választás körzetenként (a `cd120` sorrendjében); dokumentált, harmadlagos forrásból. */
export interface LeanHouse2026 {
  /** A forrás azonosítója a fejlécben. */
  src: string;
  /** A győztes pártja körzetenként egy betűvel: `D` vagy `R`; dokumentált (harmadlagos). */
  w: string;
  /** A demokrata jelölt(ek) szavazataránya; 0,1 %; 0 = nincs demokrata jelölt vagy a forrás nem közöl százalékot; dokumentált (harmadlagos). */
  dp: IntCol;
  /** A republikánus jelölt(ek) szavazataránya; 0,1 %; 0 = nincs republikánus jelölt vagy nincs százalék; dokumentált (harmadlagos). */
  rp: IntCol;
  /** Hivatalban lévő képviselő az általános választáson: `D`, `R`, `B` mindkét pártból, `I` független, `0` nyílt hely; dokumentált (harmadlagos). */
  inc: string;
  /** Pártváltás: `D` demokrata nyereség, `R` republikánus nyereség, `0` nincs; dokumentált (harmadlagos). */
  fl: string;
  /** `1`, ha a hely második fordulóban dőlt el; dokumentált (harmadlagos). */
  ro: string;
  /** A szavazati jog nélküli küldöttek választása: tagállamindex, győztes párt (`''` = 2026-ban nem volt választás), a győztes aránya (0,1 %). */
  del: { st: number[]; w: string[]; p: number[] };
  /** Országos képviselőházi szavazatösszeg: D és R szavazat (darab), arányuk (0,1 %), részvétel a választásra jogosultak körében (0,1 %); harmadlagos. */
  nat: { d: number; r: number; dp: number; rp: number; turn: number };
  /**
   * A 2026-os országos környezet a 2024-es elnökválasztási alapvonalhoz képest (logit; modellbecslés): `e` a megvívott körzetek átlagos
   * eltolódása a hivatalban lévők előnyének kiszűrése után, `inc` a hivatalban lévő jelölt előnye, `raw` a nyers átlag, `med` a medián,
   * `nat` az országos szavazatarányból számolt érték, `n` a megvívott körzetek száma, `sd` a körzeti eltérések szórása.
   */
  env: { e: number; inc: number; raw: number; med: number; nat: number; n: number; sd: number };
}
/** Országos részvételi sor (elnökválasztások és félidős választások). */
export interface LeanTurnoutSeries {
  /** Év. */
  y: number[];
  /** Választástípus évenként egy betűvel: `P` elnökválasztás, `M` félidős választás. */
  k: string;
  /** A legmagasabb tisztségre leadott szavazatok (elnök, félidőben a képviselőház); ezer darab; dokumentált. */
  b: number[];
  /** Választókorú népesség a CPS szerint; ezer fő; dokumentált. */
  vap: number[];
  /** A szavazatszám forrásának fajtája évenként egy betűvel: `a` tudományos összeállítás, `o` hivatalos. */
  s: string;
  /** Félidőben azoknak a képviselőházi körzeteknek a száma, amelyekben nem közöltek szavazatszámot (kimaradnak a `b` összegéből); máskor 0; dokumentált. */
  nr: number[];
}
/** A teljes csomag. */
export interface LeanPack {
  meta: LeanMeta;
  /** A megyei eredmények évei (2000 … 2024). */
  yrs: number[];
  /** A dokumentált megyei sorok forrásazonosítója évenként. */
  ysrc: string[];
  cty: LeanCountyTable;
  face: LeanFaceTable;
  cd120: LeanDistrictTable;
  cd119: LeanDistrictTable;
  sldu: LeanDistrictTable;
  sldl: LeanDistrictTable;
  st: LeanStateTable;
  model: LeanModel;
  /** A megyei fájl és a hivatalos tagállami összeg 0,5 %-nál nagyobb eltérései: [év, tagállamindex, D, R, összes eltérés ezrelékben]; dokumentált (két forrás különbsége). */
  exc: number[][];
  h26: LeanHouse2026;
  tn: LeanTurnoutSeries;
}

const P = raw as unknown as LeanPack;

// ------------------------------------------------------------------ állandók és típusok

/** A szavazatszámmal kiszállított évek. */
export const LEAN_VOTE_YEARS = [2016, 2020, 2024] as const;
export type LeanVoteYear = (typeof LEAN_VOTE_YEARS)[number];
/** A körzetrétegek: a 120. és a 119. Kongresszus körzetei, a tagállami felső- és alsóházi körzetek. */
export const LEAN_LAYERS = ['cd120', 'cd119', 'sldu', 'sldl'] as const;
export type LeanLayer = (typeof LEAN_LAYERS)[number];
/** Egy érték adatállapota: dokumentált, modellbecslés, vagy nincs dokumentált adat. */
export type LeanStatus = 'doc' | 'est' | 'none';
/** Az adatállapotok magyar felirata (a felület ezt mutatja). */
export const LEAN_STATUS_HU: Record<LeanStatus, string> = { doc: 'dokumentált', est: 'modellbecslés', none: 'nincs dokumentált adat' };
/** A modell dimenzióinak magyar megnevezése (a kulcsok a units.json profilkulcsai). */
export const LEAN_DIM_HU: Record<string, string> = {
  ba: 'felsőfokú végzettségűek aránya', dens: 'népsűrűség (logaritmus)', blk: 'feketék aránya', his: 'spanyol ajkúak aránya', asn: 'ázsiaiak aránya',
  ain: 'amerikai indiánok és alaszkai őslakosok aránya', a65: '65 évesek és idősebbek aránya', inc: 'medián háztartási jövedelem (logaritmus)',
};

// ------------------------------------------------------------------ belső segédek

const LN10 = 2.302585092994046;
const cache = new Map<string, unknown>();
function memo<T>(key: string, make: () => T): T { let v = cache.get(key) as T | undefined; if (v === undefined) cache.set(key, (v = make())); return v; }
/** Az adott év három szavazatoszlopa: [D, R, egyéb]. */
const voteCols = (y: LeanVoteYear): [IntCol, IntCol, IntCol] => (y === 2016 ? [P.cty.d16, P.cty.r16, P.cty.o16] : y === 2020 ? [P.cty.d20, P.cty.r20, P.cty.o20] : [P.cty.d24, P.cty.r24, P.cty.o24]);
function voteYearIndex(year: number): number { const k = (LEAN_VOTE_YEARS as readonly number[]).indexOf(year); if (k < 0) throw new Error(`nincs szavazatszám erre az évre: ${year}`); return k; }
function yearIndex(year: number): number { const k = P.yrs.indexOf(year); if (k < 0) throw new Error(`nincs megyei eredmény erre az évre: ${year}`); return k; }
/** Van-e a megyének saját elnökválasztási eredménye (nem terület, és nem a külön eredmény nélküli megye). */
const hasVote = (row: number): boolean => { const q = P.cty.q[row]; return q !== 'x' && q !== 'k'; };
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < b.length; i++) s += a[i] * b[i]; return s; };
/** κ, amelyre Σ n·σ(base + κ) = target: az építő `shiftFor` függvényének pontos megfelelője (Newton-lépés felezéses védelemmel). */
function shiftFor(n: number[], base: number[], target: number): number {
  let tot = 0; for (let i = 0; i < n.length; i++) tot += n[i];
  if (!(tot > 0)) return 0;
  let lo = -40, hi = 40, k = 0;
  for (let it = 0; it < 200; it++) {
    let g = -target, d = 0;
    for (let i = 0; i < n.length; i++) { if (!n[i]) continue; const p = sigmoid(base[i] + k); g += n[i] * p; d += n[i] * p * (1 - p); }
    if (Math.abs(g) <= 1e-10 * tot) return k;
    if (g > 0) hi = k; else lo = k;
    let nk = d > 0 ? k - g / d : NaN;
    if (!(nk > lo && nk < hi)) nk = (lo + hi) / 2;
    if (nk === k) return k;
    k = nk;
  }
  return k;
}

// ------------------------------------------------------------------ fejléc, évek, források

/** A csomag fejléce (források, oszlopstátuszok, megjegyzések). */
export function leanMeta(): LeanMeta { return P.meta; }
/** A megyei eredmények évei: 2000, 2004, …, 2024. */
export function leanYears(): number[] { return P.yrs; }
/** A dokumentált megyei sorok forrásazonosítója az adott évre (a fejléc `sources` listájában): 2000–2016 tudományos, 2020 és 2024 harmadlagos. */
export function leanYearSource(year: number): string { return P.ysrc[yearIndex(year)]; }
/** A megyei sorok száma (3 235). */
export function leanCountyCount(): number { return P.cty.q.length; }

// ------------------------------------------------------------------ tagállamok

/** A Census Bureau körzete (division) tagállamonként: 1–9; 0 = terület. Dokumentált. */
export function leanStateDivisions(): number[] { return P.st.div; }
/** A megyék tagállamindexe a közös sorrendben. Dokumentált. */
export function leanCountyStates(): Uint8Array {
  return memo('cst', () => { const out = new Uint8Array(P.cty.q.length); let p = 0; P.st.nc.forEach((n, s) => { out.fill(s, p, p + n); p += n; }); return out; });
}
/** Egy tagállam megyéinek sortartománya: [első sor, az utolsó utáni sor]. */
export function leanStateCountyRange(st: number): [number, number] { let a = 0; for (let s = 0; s < st; s++) a += P.st.nc[s]; return [a, a + P.st.nc[st]]; }
/** Szavazatszámok egy táblában: demokrata, republikánus, egyéb; darab; `NaN` = nincs adat. */
export interface LeanVotes { d: Float64Array; r: Float64Array; o: Float64Array }
/**
 * Tagállami elnökválasztási szavazatok (56 sor; a területeken `NaN`): a megyei sorok összege a megyei forrásból, Alaszkában a hivatalos
 * tagállami összeg. Dokumentált; a hivatalos tagállami összegtől való ismert eltéréseket a `leanSourceExceptions()` sorolja fel
 * (a hivatalos tagállami eredmények az elections.json csomagban vannak).
 */
export function leanStateVotes(year: LeanVoteYear): LeanVotes {
  const k = voteYearIndex(year);
  return memo('stv' + k, () => { const f = (a: number[]): Float64Array => Float64Array.from(a, (x, s) => (P.st.div[s] > 0 ? x : NaN)); return { d: f(P.st.d[k]), r: f(P.st.r[k]), o: f(P.st.o[k]) }; });
}
/** Tagállami kétpárti demokrata arány (0–1; a területeken `NaN`) a megyei sorok összegéből. Dokumentált. */
export function leanStateShare(year: LeanVoteYear): Float64Array {
  return memo('sts' + year, () => { const v = leanStateVotes(year); return v.d.map((d, s) => d / (d + v.r[s])); });
}
/** Országos kétpárti demokrata arány (0–1) a megyei sorok összegéből (Alaszka a hivatalos összeggel): 2024-ben 0,4925. Dokumentált. */
export function leanNationalShare(year: LeanVoteYear): number {
  return memo('nat' + year, () => { const v = leanStateVotes(year); let d = 0, r = 0; for (let s = 0; s < v.d.length; s++) if (P.st.div[s] > 0) { d += v.d[s]; r += v.r[s]; } return d / (d + r); });
}
/** A megyei forrás és a hivatalos tagállami összeg 0,5 %-nál nagyobb eltérése egy tagállam-évben (relatív eltérés, pl. −0,016 = −1,6 %). */
export interface LeanSourceException { year: number; st: number; d: number; r: number; total: number }
/**
 * Az ismert eltérések listája (a megyei fájl tagállami összege a hivatalos tagállami összeghez képest). Dokumentált források számtani különbsége.
 * 2000-ben a tagállami összes szavazat az érvényes szavazatok összege (üres és érvénytelen szavazólapok nélkül) – ugyanaz, mint az elections.json-ban.
 */
export function leanSourceExceptions(): LeanSourceException[] {
  return memo('exc', () => P.exc.map(([year, st, d, r, t]) => ({ year, st, d: d / 1000, r: r / 1000, total: t / 1000 })));
}

// ------------------------------------------------------------------ megyék

/** A megyei sorok állapotjelei egy karakterláncban (a jelek magyarázata: `LeanCountyTable.q`). */
export function leanCountyFlags(): string { return P.cty.q; }
/**
 * Egy megye adott évi elnökválasztási eredményének adatállapota: `doc` dokumentált, `est` modellbecslés (Alaszka minden évben,
 * Connecticut 2000–2020, New York 2004 és 2012), `none` nincs dokumentált adat (területek, Kalawao, Broomfield 2000).
 */
export function leanCountyStatus(row: number, year: number): LeanStatus {
  yearIndex(year);
  const q = P.cty.q[row];
  if (q === 'x' || q === 'k' || (q === 'b' && year === 2000)) return 'none';
  if (q === 'a' || (q === 'c' && year !== 2024) || (q === 'n' && (year === 2004 || year === 2012))) return 'est';
  return 'doc';
}
/** [külön eredmény nélküli megye sora, az a megye, amelynek eredménye az ő szavazatait is tartalmazza] – Kalawao és Maui (Hawaii). */
export function leanCountyAlias(): [number, number] { return P.cty.al; }
/**
 * Megyei elnökválasztási szavazatok (darab) 2016-ra, 2020-ra vagy 2024-re; `NaN`, ahol nincs adat. Állapot soronként: `leanCountyStatus()`.
 * Forrás: `leanYearSource()` (2016 tudományos, 2020 és 2024 harmadlagos); a becsült sorok (Alaszka, Connecticut 2016 és 2020)
 * tagállamonként a dokumentált tagállami összeget adják ki.
 */
export function leanCountyVotes(year: LeanVoteYear): LeanVotes {
  return memo('cv' + year, () => {
    const [d, r, o] = voteCols(year), mask = (c: IntCol): Float64Array => col(c).map((x, i) => (hasVote(i) ? x : NaN));
    return { d: mask(d), r: mask(r), o: mask(o) };
  });
}
/** Megyei összes szavazat (D + R + egyéb; darab); `NaN`, ahol nincs adat. */
export function leanCountyTotal(year: LeanVoteYear): Float64Array {
  return memo('ct' + year, () => { const v = leanCountyVotes(year); return v.d.map((d, i) => d + v.r[i] + v.o[i]); });
}
/**
 * Megyei kétpárti demokrata arány (0–1) a hét év bármelyikére; `NaN`, ahol nincs adat. 2016–2024: a szavazatszámokból (pontos);
 * 2000–2012: 0,1 % pontossággal tárolt érték. Állapot soronként: `leanCountyStatus()`.
 */
export function leanCountyShare(year: number): Float64Array {
  const yi = yearIndex(year);
  return memo('cs' + yi, () => {
    if ((LEAN_VOTE_YEARS as readonly number[]).includes(year)) { const v = leanCountyVotes(year as LeanVoteYear); return v.d.map((d, i) => d / (d + v.r[i])); }
    // láncolt különbségek 2016-tól visszafelé, ezrelékben (az építő ugyanígy kerekít)
    const v = leanCountyVotes(2016), chain = [P.cty.s12, P.cty.s08, P.cty.s04, P.cty.s00], steps = 4 - yi, n = v.d.length, out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      if (!hasVote(i) || (P.cty.q[i] === 'b' && year === 2000)) { out[i] = NaN; continue; }
      let s = Math.round(1000 * (v.d[i] / (v.d[i] + v.r[i])));
      for (let k = 0; k < steps; k++) s += col(chain[k])[i];
      out[i] = s / 1000;
    }
    return out;
  });
}
/**
 * Megyei maradék (logit): a megye kétpárti logitja mínusz a modell előrejelzése az adott év együtthatóival. A 2024-es érték a `b`:
 * a modell + `b` pontosan (ezredlogitra) visszaadja a 2024-es megyei eredményt; a 2016-os és 2020-as érték századlogit pontosságú.
 * `NaN`, ahol nincs eredmény. Modellbecslés. A maradék az építő saját (kerekítetlen ACS-adatokból számolt) profiljához tartozik:
 * ha a motor a units.json kerekített profiljával számol, a pontos illesztéshez a `leanCountyResidualFor()` való.
 */
export function leanCountyResidual(year: LeanVoteYear = 2024): Float64Array {
  return memo('cb' + year, () => {
    const b = col(P.cty.b);
    if (year === 2024) return b.map((x, i) => (hasVote(i) ? x / 1000 : NaN));
    const d = col(year === 2016 ? P.cty.b16 : P.cty.b20);
    return b.map((x, i) => (hasVote(i) ? (Math.round(x / 10) + d[i]) / 100 : NaN));
  });
}
/**
 * Megyei részvétel (arány): összes szavazat / a választókorú állampolgárok becsült száma (ACS 2020–2024 CVAP a megye népességváltozásával
 * az adott évre skálázva); `NaN`, ahol nincs adat. Modellbecslés. Néhány nagyon kis megyében az érték meghaladja az 1-et (a CVAP mintavételi
 * hibája miatt): megjelenítéskor és a motorban 0,98-nál érdemes levágni.
 */
export function leanCountyTurnout(year: LeanVoteYear): Float64Array {
  return memo('ctn' + year, () => {
    const t = col(P.cty.t24);
    if (year === 2024) return t.map((x) => (x < 0 ? NaN : x / 1000));
    const d = col(year === 2016 ? P.cty.t16 : P.cty.t20);
    return t.map((x, i) => (x < 0 ? NaN : (x + d[i]) / 1000));
  });
}

// ------------------------------------------------------------------ a modell

/** A modell nyolc dimenziójának kulcsa (a units.json profilkulcsai): ba, dens, blk, his, asn, ain, a65, inc. */
export function leanDims(): string[] { return P.model.dims; }
/** A dimenziók átlaga és szórása a nyers egységben (arány 0–1; `dens`: log10(fő/km²); `inc`: ln(dollár)). Modellbecslés. */
export function leanDimScale(): { mean: number[]; sd: number[] } { return { mean: P.model.m, sd: P.model.s }; }
/**
 * Bemenet a profilból a units.json egységeiben (a `UnitProfile` közvetlenül átadható): az arányok 0,1 %-ban (0–1000),
 * `dens` fő/km², `inc` dollár.
 */
export interface LeanProfileInput { ba: number; dens: number; blk: number; his: number; asn: number; ain: number; a65: number; inc: number }
/** A profil a modell nyers egységeiben, a `leanDims()` sorrendjében: arányok 0–1, log10(sűrűség 0,05 és 40 000 közé vágva), ln(jövedelem). */
export function leanRawDims(p: LeanProfileInput): number[] {
  return [p.ba / 1000, dlog(clamp(p.dens, 0.05, 40000)) / LN10, p.blk / 1000, p.his / 1000, p.asn / 1000, p.ain / 1000, p.a65 / 1000, dlog(p.inc)];
}
/** A profil standardizált vektora (z-értékek) a `leanDims()` sorrendjében; hiányzó bemenetnél `NaN`. */
export function leanZ(p: LeanProfileInput): number[] { return leanRawDims(p).map((x, k) => (x - P.model.m[k]) / P.model.s[k]); }
/** Egy megye becsült medián háztartási jövedelme (ahol a forrás nem közöl értéket): megyesor és dollár. */
export interface LeanIncomeEstimate { row: number; inc: number }
/**
 * Azok a megyék, amelyekre az ACS nem közöl medián háztartási jövedelmet (a units.json profiljában ezért hiány áll), a modellben
 * használt becsült értékkel (dollár): tagállami medián × a megye és a tagállam egy főre jutó jövedelmének aránya. Modellbecslés.
 */
export function leanIncomeEstimates(): LeanIncomeEstimate[] {
  return memo('imp', () => P.model.imp.map(([row, inc]) => ({ row, inc })));
}
/**
 * Egy megye standardizált vektora a units.json profiljából: ugyanaz, mint a `leanZ`, de ahol a profilban nincs medián jövedelem
 * (nem pozitív vagy `NaN`), ott a modell becsült értékével (`leanIncomeEstimates`) számol – így minden szavazó megyére véges vektort ad.
 */
export function leanCountyZ(row: number, p: LeanProfileInput): number[] {
  if (p.inc > 0) return leanZ(p);
  const e = leanIncomeEstimates().find((x) => x.row === row);
  return leanZ(e ? { ba: p.ba, dens: p.dens, blk: p.blk, his: p.his, asn: p.asn, ain: p.ain, a65: p.a65, inc: e.inc } : p);
}
/** Az adott év együtthatói: `beta` dimenziónként (logit / szórás), `fe` körzetenként (division 1–9; logit). Modellbecslés. */
export function leanCoef(year: number): { beta: number[]; fe: number[] } { const yi = yearIndex(year); return { beta: P.model.beta[yi], fe: P.model.fe[yi] }; }
/** Egy dimenzió együtthatójának évsora (2000 … 2024): ez az átrendeződés adata. Modellbecslés. */
export function leanCoefSeries(dim: string): number[] {
  const k = P.model.dims.indexOf(dim); if (k < 0) throw new Error(`ismeretlen dimenzió: ${dim}`);
  return P.model.beta.map((b) => b[k]);
}
/** A megyei modell előrejelzése (kétpárti demokrata logit) standardizált profilra és körzetre (division 1–9); területre `NaN`. Modellbecslés. */
export function leanModelLogit(year: number, z: ArrayLike<number>, division: number): number {
  const c = leanCoef(year);
  return division >= 1 && division <= 9 ? c.fe[division - 1] + dot(z, c.beta) : NaN;
}
/** Egy év regressziójának illeszkedése. */
export interface LeanFitRow { year: number; n: number; r2: number; sd: number; cv: number }
/** Illeszkedés évenként: megfigyelések száma, szavazattal súlyozott R², maradék szórás (logit), ötszörös keresztellenőrzés R²-e. Modellbecslés. */
export function leanFit(): LeanFitRow[] {
  const f = P.model.fit;
  return P.yrs.map((year, i) => ({ year, n: f.n[i], r2: f.r2[i], sd: f.sd[i], cv: f.cv[i] }));
}
/**
 * A megyén belüli gradiens (logit / szórás): ezzel – nem a megyei együtthatókkal – készültek a face-eltérések; a 2024-es együtthatók
 * felé húzó büntetéssel a körzeti indexre kalibrált érték. Modellbecslés.
 */
export function leanWithinGradient(): number[] { return P.model.g; }
/** A megyén belüli szerkezet kalibrációjának adatai (magyarázat: `LeanModel.cal`). */
export function leanCalibration(): LeanModel['cal'] { return P.model.cal; }
/** A 2024-es részvételi modell: logit(szavazat / CVAP) együtthatói dimenziónként és körzetenként, R², maradék szórás. Modellbecslés. */
export function leanTurnoutModel(): LeanModel['turn'] { return P.model.turn; }
/** A részvételi modell előrejelzése (arány 0–1) standardizált profilra és körzetre; megyén belüli egységekhez. Modellbecslés. */
export function leanTurnoutModelRate(z: ArrayLike<number>, division: number): number {
  const t = P.model.turn;
  return division >= 1 && division <= 9 ? sigmoid(t.fe[division - 1] + dot(z, t.beta)) : NaN;
}
/**
 * A megye 2024-hez rögzített maradéka a hívó saját standardizált profiljával: a 2024-es megyei kétpárti logit mínusz a modell.
 * Így a modell + maradék a hívó profiljával is pontosan a megyei eredményt adja. `NaN`, ahol nincs eredmény. Modellbecslés.
 */
export function leanCountyResidualFor(row: number, z: ArrayLike<number>): number {
  if (!hasVote(row)) return NaN;
  return leanCountyLogit()[row] - leanModelLogit(2024, z, P.st.div[leanCountyStates()[row]]);
}
/** A megyék 2024-es kétpárti demokrata logitja (ln(D/R)); `NaN`, ahol nincs eredmény. */
export function leanCountyLogit(): Float64Array {
  return memo('cl', () => { const d = col(P.cty.d24), r = col(P.cty.r24); return d.map((x, i) => (hasVote(i) ? dlog(x / r[i]) : NaN)); });
}

// ------------------------------------------------------------------ face-ek (a megyén belüli szerkezet)

interface FaceDecode { n: number; start: Int32Array; county: Int32Array; logit: Float64Array; offset: Float64Array }
/** A face-oszlopok visszafejtése: megyénként egy eltolás (κ), hogy a darabok összege pontosan a megye demokrata szavazatszáma legyen. */
function faces(): FaceDecode {
  return memo('faces', () => {
    const nf = col(P.cty.nf), nc = nf.length, d = col(P.cty.d24), r = col(P.cty.r24), o = col(P.face.o), v = col(P.face.v), [lone, host] = P.cty.al;
    const start = new Int32Array(nc + 1); for (let i = 0; i < nc; i++) start[i + 1] = start[i] + nf[i];
    const n = start[nc], county = new Int32Array(n), logit = new Float64Array(n).fill(NaN), offset = new Float64Array(n).fill(NaN);
    for (let i = 0; i < nc; i++) {
      const a = start[i], m = nf[i];
      for (let j = 0; j < m; j++) county[a + j] = i;
      const src = hasVote(i) ? i : i === lone ? host : -1; if (src < 0 || m === 0) continue;
      const L = dlog(d[src] / r[src]), w: number[] = [], base: number[] = [];
      for (let j = 0; j < m; j++) { w.push(v[a + j]); base.push(L + o[a + j] * P.face.oq); }
      const k = src === i && m > 1 ? shiftFor(w, base, d[i]) : 0;
      for (let j = 0; j < m; j++) { logit[a + j] = base[j] + k; offset[a + j] = base[j] + k - L; }
    }
    return { n, start, county, logit, offset };
  });
}
/** A face-ek száma (14 441). */
export function leanFaceCount(): number { return faces().n; }
/** A megyék első face-ének sorszáma; a tömb egy elemmel hosszabb a megyék számánál (az utolsó elem a face-ek száma). */
export function leanCountyFaceStart(): Int32Array { return faces().start; }
/** A face-ek megyéje (megyesor). */
export function leanFaceCounty(): Int32Array { return faces().county; }
/**
 * A face becsült kétpárti (D + R) szavazatszáma 2024-ben (darab): a megye kétpárti szavazata a darabok becsült választókorú állampolgári
 * népessége és a részvételi modell arányában szétosztva; megyénként pontosan a megye kétpárti szavazatát adja. Területeken és Kalawao megyében 0.
 * Modellbecslés.
 */
export function leanFaceVotes(): Float64Array { return col(P.face.v); }
/**
 * A face 2024-es kétpárti demokrata logitja; `NaN` a területeken. A megye szavazattal súlyozott face-ei pontosan a megye dokumentált
 * demokrata szavazatszámát adják ki. Alaszkában a képviselőházi körzetek, Columbia kerületben a városi kerületek (ward) eredménye a horgony.
 * Modellbecslés.
 */
export function leanFaceLogit(): Float64Array { return faces().logit; }
/**
 * A face megyén belüli eltérése (logit): a face logitja mínusz a megye 2024-es logitja – ez a választói modell `o(f)` tagja, ha a megyei
 * tag a megye teljes logitja. Egyetlen face-ből álló megyében 0; `NaN` a területeken. Modellbecslés.
 */
export function leanFaceOffset(): Float64Array { return faces().offset; }
/** A face 2024-es kétpárti demokrata aránya (0–1); `NaN` a területeken. Modellbecslés. */
export function leanFaceShare(): Float64Array { return memo('fs', () => faces().logit.map((x) => sigmoid(x))); }
/**
 * Tetszőleges face-uniók (például újrarajzolt körzetek) 2024-es kétpárti demokrata aránya: `unitOfFace[f]` a face egysége (negatív = kimarad),
 * `n` az egységek száma. `share`: arány (0–1; `NaN`, ahol nincs szavazat), `votes`: becsült kétpárti szavazat (darab). Modellbecslés.
 */
export function leanAggregate(unitOfFace: ArrayLike<number>, n: number): { share: Float64Array; votes: Float64Array } {
  const F = faces(), v = col(P.face.v), D = new Float64Array(n), V = new Float64Array(n);
  for (let f = 0; f < F.n; f++) { const u = unitOfFace[f]; if (!(u >= 0 && u < n) || !(v[f] > 0)) continue; D[u] += v[f] * sigmoid(F.logit[f]); V[u] += v[f]; }
  return { share: D.map((x, u) => (V[u] > 0 ? x / V[u] : NaN)), votes: V };
}

// ------------------------------------------------------------------ körzetek

/**
 * Egy körzetréteg becsült kétpárti demokrata aránya az elnökválasztáson (0–1, 0,1 % pontossággal) a réteg közös sorrendjében;
 * `NaN`, ahol nincs elnökválasztás (Puerto Rico körzetei). A 2024-es érték a face-ek összege; 2016 és 2020 ugyanazzal a megyén belüli
 * szerkezettel, az adott évi megyei eredményre igazítva. Modellbecslés.
 */
export function leanDistrictShare(layer: LeanLayer, year: LeanVoteYear = 2024): Float64Array {
  return memo('ds' + layer + year, () => {
    const s = col(P[layer].s24);
    if (year === 2024) return s.map((x) => (x < 0 ? NaN : x / 1000));
    const d = col(year === 2016 ? P[layer].d16 : P[layer].d20);
    return s.map((x, i) => (x < 0 ? NaN : (x + d[i]) / 1000));
  });
}
/** A körzet becsült pártállása: a kétpárti demokrata arány mínusz az országos arány ugyanabban az évben (pozitív = demokrata irányú). Modellbecslés. */
export function leanDistrictLean(layer: LeanLayer, year: LeanVoteYear = 2024): Float64Array {
  return memo('dl' + layer + year, () => { const nat = leanNationalShare(year); return leanDistrictShare(layer, year).map((x) => x - nat); });
}

// ------------------------------------------------------------------ a 2026-os képviselőházi választás

/** Egy körzet 2026-os eredménye. A tények harmadlagos forrásból dokumentáltak; a `lean` és az `over` modellbecslés. */
export interface LeanHouseRow {
  /** A győztes pártja. */
  winner: 'D' | 'R';
  /** A demokrata, illetve republikánus jelölt(ek) szavazataránya (0–1); `NaN`, ha a pártnak nem volt jelöltje vagy a forrás nem közöl százalékot. */
  dShare: number; rShare: number;
  /** Mindkét nagy pártnak volt jelöltje, és a forrás közli a százalékokat. */
  contested: boolean;
  /** Kétpárti demokrata arány (0–1); `NaN`, ha a körzet nem megvívott. */
  share2p: number;
  /** Hivatalban lévő képviselő az általános választáson: `D`, `R`, `B` (mindkét pártból), `I` (független), `''` nyílt hely. */
  incumbent: '' | 'D' | 'R' | 'B' | 'I';
  /** Pártváltás: `D` demokrata, `R` republikánus nyereség, `''` nincs. */
  flip: '' | 'D' | 'R';
  /** A hely második fordulóban dőlt el. */
  runoff: boolean;
  /** A körzet becsült 2024-es elnökválasztási kétpárti demokrata aránya (0–1); modellbecslés. */
  lean: number;
  /**
   * Felül- vagy alulteljesítés (logit): a 2026-os kétpárti logit mínusz (az alapvonal logitja + az országos környezet + a hivatalban lévő
   * jelölt előnye); pozitív = a demokrata jelölt a vártnál jobban szerepelt. `NaN`, ha a körzet nem megvívott. Modellbecslés.
   */
  over: number;
}
/** A 2026-os képviselőházi eredmények a 435 körzetre, a `cd120` sorrendjében. */
export function leanHouse2026(): LeanHouseRow[] {
  return memo('h26', () => {
    const H = P.h26, dp = col(H.dp), rp = col(H.rp), lean = leanDistrictShare('cd120', 2024), { e, inc } = H.env, out: LeanHouseRow[] = [];
    for (let u = 0; u < H.w.length; u++) {
      const contested = dp[u] > 0 && rp[u] > 0, share2p = contested ? dp[u] / (dp[u] + rp[u]) : NaN, ic = H.inc[u], sign = ic === 'D' ? 1 : ic === 'R' ? -1 : 0;
      out.push({
        winner: H.w[u] as 'D' | 'R', dShare: dp[u] > 0 ? dp[u] / 1000 : NaN, rShare: rp[u] > 0 ? rp[u] / 1000 : NaN, contested, share2p,
        incumbent: (ic === '0' ? '' : ic) as LeanHouseRow['incumbent'], flip: (H.fl[u] === '0' ? '' : H.fl[u]) as LeanHouseRow['flip'], runoff: H.ro[u] === '1', lean: lean[u],
        over: contested ? dlog(share2p / (1 - share2p)) - dlog(lean[u] / (1 - lean[u])) - e - inc * sign : NaN,
      });
    }
    return out;
  });
}
/** A 2026-os képviselőházi adatok forrásazonosítója a fejlécben (harmadlagos forrás). */
export function leanHouse2026Source(): string { return P.h26.src; }
/** Egy szavazati jog nélküli küldött 2026-os választása: tagállamindex, a győztes pártja (`''` = nem volt választás), a győztes aránya (0–1; `NaN`). */
export interface LeanDelegateRow { st: number; winner: string; share: number }
/** A hat küldötti hely (DC, AS, GU, MP, PR, VI) 2026-os eredménye; Puerto Ricóban 2026-ban nem volt választás. Dokumentált (harmadlagos). */
export function leanDelegates2026(): LeanDelegateRow[] {
  const D = P.h26.del;
  return D.st.map((st, i) => ({ st, winner: D.w[i], share: D.w[i] ? D.p[i] / 1000 : NaN }));
}
/** A 2026-os országos képviselőházi szavazatösszeg és részvétel. */
export interface LeanHouseNational { d: number; r: number; dShare: number; rShare: number; share2p: number; turnout: number }
/**
 * Országos képviselőházi szavazatok 2026-ban: D és R szavazat (darab), arányuk az összes szavazatból (0–1), kétpárti demokrata arány,
 * részvétel a választásra jogosultak körében (0–1). Dokumentált, harmadlagos forrásból.
 */
export function leanHouse2026National(): LeanHouseNational {
  const n = P.h26.nat;
  return { d: n.d, r: n.r, dShare: n.dp / 1000, rShare: n.rp / 1000, share2p: n.d / (n.d + n.r), turnout: n.turn / 1000 };
}
/**
 * A 2026. novemberi országos környezet a 2024-es elnökválasztási alapvonalhoz képest, logitban (pozitív = demokrata irányú); modellbecslés.
 * `e`: a megvívott körzetek átlagos eltolódása a hivatalban lévők előnyének kiszűrése után – a motor ehhez rögzítheti a kezdő környezetet;
 * `inc`: a hivatalban lévő jelölt előnye; `raw`: nyers átlag; `med`: medián; `nat`: az országos szavazatarányból; `n`: a megvívott körzetek
 * száma; `sd`: a körzeti felül- és alulteljesítés szórása.
 */
export function leanEnv2026(): LeanHouse2026['env'] { return P.h26.env; }

// ------------------------------------------------------------------ országos részvételi sor

/** Egy országos választás részvételi adata. */
export interface LeanTurnoutRow {
  year: number;
  /** `P` elnökválasztás, `M` félidős választás. */
  kind: 'P' | 'M';
  /** A legmagasabb tisztségre leadott szavazatok, ezer darab (félidőben a képviselőházi szavazatok összege). */
  ballots: number;
  /** Választókorú népesség a CPS szerint, ezer fő (nem állampolgárokkal együtt). */
  vap: number;
  /** Szavazat / választókorú népesség (0–1). */
  rate: number;
  /** A szavazatszám forrásának fajtája. */
  kindOfSource: 'academic' | 'official';
  /** Képviselőházi körzetek közölt szavazatszám nélkül (egyetlen jelölt). Ha nagyobb nullánál, a `ballots` és a `rate` alsó határ. */
  unreported: number;
}
/**
 * Az országos részvételi sor 1976–2024 (2022 hiányzik: a forrástáblában nincs hozzá választókorú népesség; a 2026-os részvétel
 * a `leanHouse2026National().turnout`, más nevezővel). Dokumentált.
 */
export function leanNationalTurnout(): LeanTurnoutRow[] {
  return memo('tn', () => P.tn.y.map((year, i) => ({
    year, kind: P.tn.k[i] as 'P' | 'M', ballots: P.tn.b[i], vap: P.tn.vap[i], rate: P.tn.b[i] / P.tn.vap[i], kindOfSource: P.tn.s[i] === 'a' ? 'academic' as const : 'official' as const, unreported: P.tn.nr[i],
  })));
}
