/**
 * units.json olvasója: az Egyesült Államok területi egységei (építő: tools/data/us/build-units.mjs, leírás: tools/data/us/README-units.md).
 *
 * Öt szint, mindegyik a közös sorrendben (stage/spine.json):
 *   `st`   56 egység: az 50 tagállam, Columbia kerület és az 5 terület (FIPS-sorrend);
 *   `cty`  3 235 megye és megyének megfelelő egység (GEOID-sorrend; Connecticut 9 tervezési régiója, Puerto Rico 78 községe, 13 szigetterületi egység);
 *   `cd`   a 120. Kongresszus 435 szavazati jogú körzete, utána a 6 szavazati jog nélküli küldött körzete (DC, AS, GU, MP, PR, VI);
 *   `sldu` 1 958 tagállami felsőházi, `sldl` 4 873 alsóházi körzet (2026-os beosztás; Nebraskának és Columbia kerületnek nincs alsóházi körzete).
 *
 * Adatállapot: minden oszlop dokumentált (`doc`), kivéve a profilvektort azokban a körzetekben, amelyeket az ACS 2020–2024 vonatkozási
 * ideje után rajzoltak át (139 kongresszusi, 37 felsőházi, 26 alsóházi körzet): ott a profil modellbecslés (`est`); a sorok állapotát a
 * `profileStatus()` adja, azt pedig, hogy a körzet népességének mekkora része változott, a `redrawnShare()`. A szigetterületek profilja a 2020-as
 * szigetterületi népszámlálásból való (dokumentált, de más meghatározásokkal és vonatkozási évvel: `profileSource()` = 'ia20').
 * Hiányzó érték mindenütt `NaN` (a felület ilyenkor azt írja ki: „nincs dokumentált adat”).
 * A visszafejtés az első használatkor történik; import idején nincs munka.
 */
import raw from '../../data/usa/units.json' with { type: 'json' };
import type { IntCol, StrCol } from './pack.ts';
import { ints, txt } from './pack.ts';

// ------------------------------------------------------------------ a fájl szerkezete

/** Forrásleírás a csomag fejlécében. */
export interface UnitsSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A csomag fejléce: változat, állapotnap, források, oszloponkénti státusz (`doc` | `mixed`), megjegyzések. */
export interface UnitsMeta { v: number; asOf: string; sources: UnitsSource[]; status: Record<string, string>; notes: string[] }
/** Egész oszlop eltolással: a tényleges érték = a visszafejtett érték + `o`; a csomag `na` értéke hiányt jelöl. */
export interface OffCol extends IntCol { o?: number }
/** Futáshossz-kódolt sorállapot: [jel, darab, jel, darab, …]; jelek: `a` ACS (doc), `e` becslés (est), `i` szigetterületi népszámlálás (doc), `n` nincs adat. */
export type StatusRuns = (string | number)[];

/** Tagállamok és területek (56 sor). Rövid tábla: az oszlopok egyszerű tömbök, a hiány `null`. */
export interface StateTable {
  /** Sorok száma (56). */
  n: number;
  /** Kétjegyű FIPS-kód; dokumentált (TIGER 2026). */
  fips: string[];
  /** Kétbetűs postai rövidítés; dokumentált. */
  usps: string[];
  /** Angol név a TIGER szerint; dokumentált. */
  name: string[];
  /** Magyar név: bevett magyar névalak, ahol van, különben az angol név; szerkesztői névalak, nem forrásadat. */
  hu: string[];
  /** Jogállás soronként egy betűvel: `s` tagállam, `d` szövetségi főváros, `t` terület; dokumentált. */
  kind: string;
  /** A tagállammá válás napja (éééé-hh-nn); a fővárosnál és a területeknél `null`; dokumentált (Census Bureau, GSLCG). */
  adm: (string | null)[];
  /** Főváros (székhely) neve; üres, ha a forrás nem ad meg (Columbia kerület); vegyes: lásd `capSrc`. */
  cap: string[];
  /** A `cap` forrása soronként: `g` hivatalos (GSLCG), `w` harmadlagos (Wikipedia, a négy szigetterület), `-` nincs. */
  capSrc: string;
  /** Népszámlálási körzet (division) 1–9; a területeknél 0; dokumentált (Vintage 2026). */
  div: number[];
  /** Szárazföldi terület, hektár (0,01 km²); dokumentált (TIGER 2026). */
  area: number[];
  /** Belső pont hosszúsága, ezredfok; dokumentált (TIGER 2026; szigetterületek: a 2020-as népszámlálás földrajzi fejléce). */
  lon: number[];
  /** Belső pont szélessége, ezredfok; dokumentált. */
  lat: number[];
  /** Népesség a 2020-as népszámlálás szerint (2020. április 1.), fő; dokumentált (tömbösszeg, a szigetterületeken a szigetterületi népszámlálás). */
  pop20: number[];
  /** A népességbecslések 2020. április 1-jei bázisa, fő; a szigetterületeken `null`; dokumentált (Vintage 2026). */
  base20: (number | null)[];
  /** A becslések évei (július 1.): 2020…2026. */
  ey: number[];
  /** Népességbecslés évenként [év][tagállam], fő; a szigetterületeken `null`; dokumentált (Vintage 2026). */
  est: (number | null)[][];
  /** A népmozgalmi összetevők évei (az előző év július 1-jétől az adott év június 30-ig): 2021…2026. */
  cy: number[];
  /** Élveszületések, fő; tagállamonként a `cy` évei egymás után; dokumentált (Vintage 2026). */
  births: OffCol;
  /** Halálozások, fő; ugyanígy; dokumentált. */
  deaths: OffCol;
  /** Nemzetközi vándorlási egyenleg, fő; ugyanígy; dokumentált. */
  intl: OffCol;
  /** Belföldi vándorlási egyenleg, fő; ugyanígy (Puerto Ricónál a forrás nem közli: hiány); dokumentált. */
  dom: OffCol;
  /** Városi népesség aránya 2020-ban, 0,1 %; dokumentált (2020-as népszámlálás, városi területek). */
  urb: number[];
  /** Profilvektor oszloponként [`pk` kulcs][tagállam]; egységek: lásd `UnitProfile`; dokumentált (ACS 2020–2024; szigetterületek: 2020-as népszámlálás). */
  p: (number | null)[][];
  /** A profil sorállapota. */
  ps: StatusRuns;
}
/** A megyetípus jelmagyarázatának egy sora: [LSAD-kód, CLASSFP-kód, FUNCSTAT-kód, megyei kormányzat: 1 van, 0 nincs, 2 a felmérés nem terjed ki rá]. */
export type CountyKindRow = [string, string, string, number];
/** Megyék és megfelelőik (3 235 sor). */
export interface CountyTable {
  /** Sorok száma. */
  n: number;
  /** Megyék száma tagállamonként (a sorok tagállamonként összefüggők). */
  sn: number[];
  /** Ötjegyű GEOID egész számként; dokumentált (TIGER 2026). */
  id: OffCol;
  /** Név a típusszó nélkül (pl. „Autauga”); dokumentált (TIGER 2026). */
  name: StrCol;
  /** A megyetípus sorszáma a `kinds` jelmagyarázatban; dokumentált. */
  k: OffCol;
  /** Jelmagyarázat: típus (LSAD), osztály (CLASSFP), működési állapot (FUNCSTAT) és megyei kormányzat (2026-os kormányzati egységfelmérés; Kalawao: ISD 2012). */
  kinds: CountyKindRow[];
  /** A nagyvárosi vagy kisvárosi statisztikai térség (CBSA) ötjegyű kódja; 0 = egyikhez sem tartozik; dokumentált (TIGER 2026). */
  cbsa: OffCol;
  /** Szárazföldi terület, hektár; dokumentált. */
  area: OffCol;
  /** Belső pont hosszúsága, ezredfok; dokumentált. */
  lon: OffCol;
  /** Belső pont szélessége, ezredfok; dokumentált. */
  lat: OffCol;
  /** Népesség 2020-ban, fő; dokumentált (tömbösszeg a 2026-os megyehatárokra; szigetterületek: szigetterületi népszámlálás). */
  pop20: OffCol;
  /** Népességbecslés 2025. július 1-jére, fő; a 13 szigetterületi egységnél hiány; dokumentált (Vintage 2025). */
  pop25: OffCol;
  /** Népességváltozás a 2020. április 1-jei becslési bázistól 2025. július 1-jéig, a bázis ezrelékében; szigetterületeken hiány; dokumentált (számolt arány). */
  gr: OffCol;
  /** Természetes szaporodás (születések − halálozások) 2020–2025, a bázis ezrelékében; Puerto Rico és a szigetterületek: hiány; dokumentált. */
  nat: OffCol;
  /** Vándorlási egyenleg (nemzetközi + belföldi) 2020–2025, a bázis ezrelékében; Puerto Rico és a szigetterületek: hiány; dokumentált. */
  mig: OffCol;
  /** Városi népesség aránya 2020-ban, 0,1 %; dokumentált. */
  urb: OffCol;
  /** Profilvektor oszloponként (`pk` sorrendben); dokumentált (ACS 2020–2024; szigetterületek: 2020-as népszámlálás). */
  p: OffCol[];
  /** A profil sorállapota. */
  ps: StatusRuns;
}
/** Kongresszusi körzetek: 435 szavazati jogú körzet a tagállamok sorrendjében, utána a 6 küldötti körzet. */
export interface CdTable {
  /** Sorok száma (441). */
  n: number;
  /** Szavazati jogú körzetek száma tagállamonként (összesen 435). */
  sn: number[];
  /** A 6 küldötti sor tagállamindexe (DC, AS, GU, MP, PR, VI). */
  del: number[];
  /** Szárazföldi terület, hektár; dokumentált (TIGER 2026). */
  area: OffCol;
  /** Belső pont hosszúsága, ezredfok; dokumentált. */
  lon: OffCol;
  /** Belső pont szélessége, ezredfok; dokumentált. */
  lat: OffCol;
  /** Népesség 2020-ban, fő: a 2026-os körzethatárokra összegzett 2020-as tömbnépesség (pontos); dokumentált. */
  pop20: OffCol;
  /** Profilvektor oszloponként; vegyes: a változatlan körzetekben dokumentált (ACS 2020–2024), az átrajzoltakban becslés (`ps`). */
  p: OffCol[];
  /** A profil sorállapota. */
  ps: StatusRuns;
  /** A becsült (`e`) sorok sorrendjében: a körzet 2020-as népességének a 119. Kongresszus legnagyobb átfedésű körzetén kívül élő része, 0,1 %; dokumentált (tömbökből számolt). */
  pe: number[];
}
/** Tagállami törvényhozási körzetek (felső- vagy alsóház), a 2026-os beosztás szerint. */
export interface SldTable {
  /** Sorok száma. */
  n: number;
  /** Körzetek száma tagállamonként. */
  sn: number[];
  /** Körzetkódok szóközzel elválasztva azokban a tagállamokban (index szerint), ahol a kód nem 001…n; dokumentált (TIGER 2026). */
  code: Record<string, string>;
  /** A körzetnév előtagja és utótagja tagállamonként: név = előtag + címke + utótag; dokumentált (TIGER 2026). */
  pat: Record<string, [string, string]>;
  /** Címkék `|` jellel elválasztva ott, ahol a címke nem a kód vezető nullák nélkül; dokumentált. */
  lab: Record<string, string>;
  /** Szárazföldi terület, hektár; dokumentált. */
  area: OffCol;
  /** Belső pont hosszúsága, ezredfok; dokumentált. */
  lon: OffCol;
  /** Belső pont szélessége, ezredfok; dokumentált. */
  lat: OffCol;
  /** Népesség 2020-ban, fő: a 2026-os körzethatárokra összegzett 2020-as tömbnépesség (pontos); dokumentált. */
  pop20: OffCol;
  /** Profilvektor oszloponként; vegyes: a 2024 óta változatlan körzetekben dokumentált, az átrajzoltakban becslés (`ps`). */
  p: OffCol[];
  /** A profil sorállapota. */
  ps: StatusRuns;
  /** A becsült (`e`) sorok sorrendjében: a körzet 2020-as népességének a 2024-es beosztás legnagyobb átfedésű körzetén kívül élő része, 0,1 %; dokumentált (tömbökből számolt). */
  pe: number[];
}
export interface UnitsPack {
  meta: UnitsMeta;
  /** A hiány jele az egész oszlopokban (a visszafejtő `NaN`-ra cseréli). */
  na: number;
  /** A tárolt profiloszlopok kulcsai a `p` tömbök sorrendjében (a népsűrűség számolt, nem tárolt). */
  pk: string[];
  st: StateTable; cty: CountyTable; cd: CdTable; sldu: SldTable; sldl: SldTable;
}

const P = raw as unknown as UnitsPack;

// ------------------------------------------------------------------ közös fogalmak

/** A területi szintek kulcsai. */
export const UNIT_LEVELS = ['st', 'cty', 'cd', 'sldu', 'sldl'] as const;
export type UnitLevel = (typeof UNIT_LEVELS)[number];
/** A szintek magyar megnevezése (a felület ezt mutatja). */
export const UNIT_LEVEL_HU: Record<UnitLevel, string> = {
  st: 'tagállam vagy terület', cty: 'megye vagy megfelelője', cd: 'kongresszusi körzet', sldu: 'tagállami felsőházi körzet', sldl: 'tagállami alsóházi körzet',
};
/** A szavazati jogú kongresszusi körzetek száma; a `cd` szint ennél nagyobb sorszámú sorai a küldötti körzetek. */
export const CD_VOTING = 435;

/**
 * A profilvektor kulcsai. Az arányok egysége 0,1 % (0–1000), a többi külön jelölve:
 *  u18 18 év alattiak · a65 65 évesek és idősebbek · age medián életkor (0,1 év) · nhw nem spanyol ajkú fehérek · blk nem spanyol ajkú feketék ·
 *  his spanyol ajkúak · asn nem spanyol ajkú ázsiaiak · ain nem spanyol ajkú amerikai indiánok és alaszkai őslakosok ·
 *  ba felsőfokú (legalább alapfokozatú) végzettségűek a 25 évesek és idősebbek között · inc a háztartások medián jövedelme (dollár, 2024-es áron;
 *  a becsült sorokban három értékes jegyre kerekítve; a szigetterületeken 2019-es jövedelem akkori áron) ·
 *  pov szegénységi küszöb alatt élők · une munkanélküliek a polgári munkaerőben · fb külföldön születettek · vet veteránok a 18 éves és idősebb polgári népességben ·
 *  uni egészségbiztosítás nélküliek · own a lakott lakások közül a tulajdonos által lakottak · mfg feldolgozóiparban, agm mezőgazdaságban és bányászatban
 *  dolgozók a foglalkoztatottak között · gov közszférában (helyi, tagállami, szövetségi) dolgozók · cvap szavazókorú állampolgárok a népességben ·
 *  dens népsűrűség (fő/km², a 2020-as népességből és a szárazföldi területből számolt, nem egész).
 */
export const PROFILE_KEYS = ['u18', 'a65', 'age', 'nhw', 'blk', 'his', 'asn', 'ain', 'ba', 'inc', 'pov', 'une', 'fb', 'vet', 'uni', 'own', 'mfg', 'agm', 'gov', 'cvap', 'dens'] as const;
export type ProfileKey = (typeof PROFILE_KEYS)[number];
/** Egy egység profilja: kulcsonként egy szám a `PROFILE_KEYS` egységeiben; `NaN` = nincs dokumentált adat. */
export type UnitProfile = Record<ProfileKey, number>;
/** A profilkulcsok magyar megnevezése és mértékegysége. */
export const PROFILE_HU: Record<ProfileKey, string> = {
  u18: '18 év alattiak aránya (0,1 %)', a65: '65 évesek és idősebbek aránya (0,1 %)', age: 'medián életkor (0,1 év)', nhw: 'nem spanyol ajkú fehérek aránya (0,1 %)',
  blk: 'nem spanyol ajkú feketék aránya (0,1 %)', his: 'spanyol ajkúak aránya (0,1 %)', asn: 'nem spanyol ajkú ázsiaiak aránya (0,1 %)',
  ain: 'amerikai indiánok és alaszkai őslakosok aránya (0,1 %)', ba: 'felsőfokú végzettségűek aránya a 25 évesek és idősebbek között (0,1 %)',
  inc: 'a háztartások medián jövedelme (dollár)', pov: 'szegénységi küszöb alatt élők aránya (0,1 %)', une: 'munkanélküliségi ráta (0,1 %)',
  fb: 'külföldön születettek aránya (0,1 %)', vet: 'veteránok aránya a felnőtt polgári népességben (0,1 %)', uni: 'egészségbiztosítás nélküliek aránya (0,1 %)',
  own: 'tulajdonos által lakott lakások aránya (0,1 %)', mfg: 'feldolgozóipari foglalkoztatottak aránya (0,1 %)', agm: 'mezőgazdasági és bányászati foglalkoztatottak aránya (0,1 %)',
  gov: 'közszférában dolgozók aránya (0,1 %)', cvap: 'szavazókorú állampolgárok aránya a népességben (0,1 %)', dens: 'népsűrűség (fő/km²)',
};
/** Egy profilsor adatállapota: dokumentált, modellbecslés, vagy nincs adat. */
export type ProfileStatus = 'doc' | 'est' | 'none';
/** Egy profilsor forrása a fejléc forrásazonosítójával: ACS 2020–2024 vagy a 2020-as szigetterületi népszámlálás; becslésnél is az ACS az alap. */
export type ProfileSourceId = 'acs5' | 'ia20' | null;

// ------------------------------------------------------------------ belső segédek

const cache = new Map<string, unknown>();
function memo<T>(key: string, make: () => T): T { let v = cache.get(key) as T | undefined; if (v === undefined) cache.set(key, (v = make())); return v; }
const shifted = new WeakMap<object, Float64Array>();
/** Egész oszlop visszafejtése az első használatkor (gyorsítótárazva, mint a közös `col`), eltolással; a hiány jeléből `NaN` lesz. */
function val(c: OffCol): Float64Array {
  let v = shifted.get(c);
  if (!v) { const o = c.o ?? 0, na = P.na; v = ints(c); for (let i = 0; i < v.length; i++) { const x = v[i] + o; v[i] = x === na ? NaN : x; } shifted.set(c, v); }
  return v;
}
/** Rövid, `null`-t is tartalmazó tömbből számtömb (`null` → `NaN`). */
const f64 = (a: (number | null)[]): Float64Array => Float64Array.from(a, (x) => x ?? NaN);
/** Egész egységben tárolt oszlop osztva (hektár → km², ezredfok → fok); az osztás a legközelebbi tizedes értéket adja. */
const scaled = (key: string, src: () => Float64Array, div: number): Float64Array => memo(key, () => src().map((x) => x / div));
type Table = StateTable | CountyTable | CdTable | SldTable;
const T = (lv: UnitLevel): Table => P[lv];
const stCol = (key: string, a: () => (number | null)[]): Float64Array => memo('st.' + key, () => f64(a()));
const pad = (n: number, w: number): string => String(n).padStart(w, '0');
/** A tagállamonkénti darabszámokból a sorok tagállamindexe. */
function expand(sn: number[], extra: number[] = []): Uint8Array {
  const out = new Uint8Array(sn.reduce((a, b) => a + b, 0) + extra.length); let p = 0;
  sn.forEach((n, s) => { out.fill(s, p, p + n); p += n; }); extra.forEach((s) => { out[p++] = s; }); return out;
}
function runsToChars(r: StatusRuns): string { let s = ''; for (let i = 0; i < r.length; i += 2) s += String(r[i]).repeat(r[i + 1] as number); return s; }

// ------------------------------------------------------------------ fejléc, méretek, azonosítók

/** A csomag fejléce (források, státuszok, megjegyzések). */
export function unitsMeta(): UnitsMeta { return P.meta; }
/** Egy szint sorainak száma (56, 3 235, 441, 1 958, 4 873). */
export function unitCount(lv: UnitLevel): number { return T(lv).n; }
/** A sorok tagállamindexe (0…55, a `st` szint sorrendje). */
export function unitStates(lv: UnitLevel): Uint8Array {
  return memo('s.' + lv, () => (lv === 'st' ? Uint8Array.from({ length: P.st.n }, (_, i) => i) : lv === 'cd' ? expand(P.cd.sn, P.cd.del) : expand(P[lv].sn)));
}
/**
 * Egy tagállam sorainak tartománya a szinten: [első sor, az utolsó utáni sor). A `cd` szinten a szavazati jogú körzeteket adja
 * (a küldötti sor külön: `cdDelegateRow`); ha a tagállamnak nincs ilyen egysége, a tartomány üres.
 */
export function unitRange(lv: UnitLevel, st: number): [number, number] {
  if (lv === 'st') return [st, st + 1];
  const start = memo('r.' + lv, () => { const sn = P[lv].sn, a = new Int32Array(sn.length + 1); sn.forEach((n, i) => { a[i + 1] = a[i] + n; }); return a; });
  return [start[st], start[st + 1]];
}
/** A tagállami körzetek kódjai (pl. `001`, `00A`, `D01`), a szint sorrendjében. */
export function sldCodes(lv: 'sldu' | 'sldl'): string[] {
  return memo('c.' + lv, () => { const t = P[lv], out: string[] = []; t.sn.forEach((n, s) => { const c = t.code[s]; if (c) out.push(...c.split(' ')); else for (let i = 1; i <= n; i++) out.push(pad(i, 3)); }); return out; });
}
/** A kongresszusi körzetek száma a sorok sorrendjében: 1…n; 0 = a tagállam egyetlen (at-large) körzete vagy küldötti körzet. */
export function cdNumbers(): Uint8Array {
  return memo('cd.no', () => { const out = new Uint8Array(P.cd.n); let p = 0; for (const n of P.cd.sn) { for (let i = 1; i <= n; i++) out[p++] = n === 1 ? 0 : i; } return out; });
}
/** Igaz, ha a `cd` szint adott sora szavazati jog nélküli küldött (vagy Puerto Rico rezidens biztosának) körzete. */
export function cdIsDelegate(row: number): boolean { return row >= CD_VOTING; }
/** Egy tagállam vagy terület küldötti sorának sorszáma a `cd` szinten; −1, ha nincs küldötte. */
export function cdDelegateRow(st: number): number { const i = P.cd.del.indexOf(st); return i < 0 ? -1 : CD_VOTING + i; }
/** Rövid, nyelvfüggetlen körzetjel: `CA-12`, egyetlen körzetnél és küldöttnél `WY-AL`. */
export function cdLabels(): string[] {
  return memo('cd.lab', () => { const s = unitStates('cd'), no = cdNumbers(); return Array.from({ length: P.cd.n }, (_, i) => `${P.st.usps[s[i]]}-${no[i] ? pad(no[i], 2) : 'AL'}`); });
}
/**
 * GEOID-ok a szint sorrendjében: tagállam 2 jegy (FIPS), megye 5 jegy, kongresszusi körzet tagállam + 2 jegy (`00` egyetlen körzet, `98` küldött),
 * tagállami körzet tagállam + 3 jegyű kód.
 */
export function unitGeoids(lv: UnitLevel): string[] {
  return memo('g.' + lv, () => {
    if (lv === 'st') return P.st.fips.slice();
    if (lv === 'cty') return Array.from(val(P.cty.id), (x) => pad(x, 5));
    const s = unitStates(lv), f = P.st.fips;
    if (lv === 'cd') { const no = cdNumbers(); return Array.from({ length: P.cd.n }, (_, i) => f[s[i]] + (i >= CD_VOTING ? '98' : pad(no[i], 2))); }
    return sldCodes(lv).map((c, i) => f[s[i]] + c);
  });
}
/** Egy GEOID sorszáma a szinten; −1, ha nincs ilyen egység. */
export function unitRow(lv: UnitLevel, geoid: string): number {
  return memo('i.' + lv, () => new Map(unitGeoids(lv).map((g, i): [string, number] => [g, i]))).get(geoid) ?? -1;
}
/** Tagállam sorszáma postai rövidítés (pl. `CA`) vagy FIPS-kód (pl. `06`) alapján; −1, ha nincs. */
export function stateIndex(code: string): number {
  return memo('st.ix', () => new Map<string, number>([...P.st.usps.map((u, i): [string, number] => [u, i]), ...P.st.fips.map((f, i): [string, number] => [f, i])])).get(code) ?? -1;
}

// ------------------------------------------------------------------ nevek

/** A megyetípusok (LSAD) angol utótagja a teljes névben és magyar megnevezése. */
const LSAD: Record<string, [string, string]> = {
  '06': [' County', 'megye'], '15': [' Parish', 'parish (louisianai megye)'], '04': [' Borough', 'borough (alaszkai megye)'], '05': [' Census Area', 'népszámlálási körzet (Alaszka)'],
  '03': [' City and Borough', 'város és borough (Alaszka)'], '12': [' Municipality', 'önkormányzat (municipality)'], '25': [' city', 'megyétől független város'],
  PL: [' Planning Region', 'tervezési régió (Connecticut)'], '13': [' Municipio', 'község (municipio, Puerto Rico)'], '07': [' District', 'kerület (Amerikai Szamoa)'],
  '10': [' Island', 'sziget (Amerikai Virgin-szigetek)'], '00': ['', 'megyének megfelelő egység'],
};
/** A működési állapot (FUNCSTAT) kódjainak magyar megnevezése. */
export const FUNCSTAT_HU: Record<string, string> = {
  A: 'működő, általános hatáskörű kormányzat', B: 'működő kormányzat, részben összevonva egy másikkal', C: 'másik kormányzattal teljesen összevont egység',
  F: 'a földrajzi rendszert kitöltő névleges egység', G: 'másik kormányzatnak alárendelt működő kormányzat', N: 'kormányzat nélküli jogi egység', S: 'statisztikai egység',
};
/** Egy megyetípus leírása. */
export interface CountyKind {
  /** A típus kódja a TIGER szerint (LSAD), pl. `06` megye, `15` parish, `25` független város. */
  lsad: string;
  /** Az egység osztálya (CLASSFP): H1 működő megye, H4 nem működő, H5 statisztikai, H6 várossal összevont, C7 független város. */
  classfp: string;
  /** Működési állapot (FUNCSTAT), megnevezése: `FUNCSTAT_HU`. */
  funcstat: string;
  /** Van-e megyei kormányzat a 2026-os kormányzati egységfelmérés szerint; `null`: a felmérés nem terjed ki rá (Puerto Rico, szigetterületek) – nincs dokumentált adat. */
  gov: boolean | null;
  /** A típus angol utótagja a teljes névben (pl. ` County`). */
  suffix: string;
  /** A típus magyar megnevezése. */
  hu: string;
}
/** A megyetípusok jelmagyarázata (a `countyKindIndex()` ebbe mutat). */
export function countyKinds(): CountyKind[] {
  return memo('cty.kinds', () => P.cty.kinds.map(([lsad, classfp, funcstat, g]): CountyKind => ({ lsad, classfp, funcstat, gov: g === 2 ? null : g === 1, suffix: LSAD[lsad][0], hu: LSAD[lsad][1] })));
}
/** A megyék típusának sorszáma a `countyKinds()` jelmagyarázatban. */
export function countyKindIndex(): Float64Array { return val(P.cty.k); }
/** Egy megye típusa. */
export function countyKind(row: number): CountyKind { return countyKinds()[countyKindIndex()[row]]; }
/** A megyék neve típusszó nélkül (pl. „Autauga”, „Baltimore”). */
export function countyShortNames(): string[] { return txt(P.cty.name); }
/** A tagállami körzetek hivatalos angol neve (pl. „State Senate District 12”, „Assembly District 7”). */
function sldNames(lv: 'sldu' | 'sldl'): string[] {
  const t = P[lv], codes = sldCodes(lv), out: string[] = []; let p = 0;
  t.sn.forEach((n, s) => {
    if (!n) return;
    const [pre, suf] = t.pat[s], lab = t.lab[s]?.split('|');
    for (let i = 0; i < n; i++) out.push(pre + (lab ? lab[i] : codes[p + i].replace(/^0+(?=.)/, '')) + suf);
    p += n;
  });
  return out;
}
/**
 * Hivatalos angol nevek a szint sorrendjében: tagállam neve; megye teljes neve (pl. „Autauga County”); kongresszusi körzet
 * („Congressional District 12”, „Congressional District (at Large)”, „Delegate District (at Large)”, Puerto Ricónál
 * „Resident Commissioner District (at Large)”); tagállami körzet a TIGER szerinti névvel.
 */
export function unitNames(lv: UnitLevel): string[] {
  return memo('n.' + lv, () => {
    if (lv === 'st') return P.st.name.slice();
    if (lv === 'cty') { const k = countyKindIndex(), kinds = countyKinds(); return countyShortNames().map((n, i) => n + kinds[k[i]].suffix); }
    if (lv === 'cd') { const no = cdNumbers(), s = unitStates('cd'); return Array.from({ length: P.cd.n }, (_, i) => (i >= CD_VOTING ? (P.st.usps[s[i]] === 'PR' ? 'Resident Commissioner District (at Large)' : 'Delegate District (at Large)') : no[i] ? `Congressional District ${no[i]}` : 'Congressional District (at Large)')); }
    return sldNames(lv);
  });
}

// ------------------------------------------------------------------ tagállamok

/** Egy tagállam vagy terület alapadatai. */
export interface StateUnit {
  /** Sorszám a csomag sorrendjében (0…55). */
  i: number;
  /** Kétjegyű FIPS-kód. */
  fips: string;
  /** Postai rövidítés. */
  usps: string;
  /** Angol név. */
  name: string;
  /** Magyar név (a felület ezt mutatja). */
  hu: string;
  /** Jogállás: tagállam, szövetségi főváros, terület. */
  kind: 'state' | 'dc' | 'terr';
  /** A tagállammá válás napja (éééé-hh-nn); a fővárosnál és a területeknél `null`. */
  admitted: string | null;
  /** Főváros (székhely); `null`: nincs dokumentált adat (Columbia kerület). */
  capital: string | null;
  /** A főváros adatának forrása: `doc` hivatalos, `tertiary` harmadlagos forrásból dokumentált, `null` nincs adat. */
  capitalSrc: 'doc' | 'tertiary' | null;
  /** Népszámlálási körzet (division) 1–9; területeknél 0. */
  division: number;
  /** Népszámlálási régió: 1 Északkelet, 2 Középnyugat, 3 Dél, 4 Nyugat; területeknél 0. */
  region: number;
}
/** A népszámlálási körzetek (division) magyar neve; a 0. elem a területeké. */
export const DIVISION_HU = ['körzeten kívüli terület', 'Új-Anglia', 'Közép-atlanti', 'Keleti északi-középső', 'Nyugati északi-középső', 'Dél-atlanti', 'Keleti déli-középső', 'Nyugati déli-középső', 'Hegyvidéki', 'Csendes-óceáni'];
/** A népszámlálási régiók magyar neve; a 0. elem a területeké. */
export const REGION_HU = ['régión kívüli terület', 'Északkelet', 'Középnyugat', 'Dél', 'Nyugat'];
/** Az 56 tagállam és terület alapadatai a csomag sorrendjében. */
export function stateUnits(): StateUnit[] {
  return memo('st.units', () => {
    const s = P.st, kind = { s: 'state', d: 'dc', t: 'terr' } as const, src = { g: 'doc', w: 'tertiary', '-': null } as const, reg = [0, 1, 1, 2, 2, 3, 3, 3, 4, 4];
    return s.fips.map((fips, i): StateUnit => ({
      i, fips, usps: s.usps[i], name: s.name[i], hu: s.hu[i], kind: kind[s.kind[i] as 's' | 'd' | 't'], admitted: s.adm[i], capital: s.cap[i] || null,
      capitalSrc: src[s.capSrc[i] as 'g' | 'w' | '-'], division: s.div[i], region: reg[s.div[i]],
    }));
  });
}
/** A tagállami népességbecslések évei (július 1-jei állapot). */
export function stateEstimateYears(): number[] { return P.st.ey; }
/** Tagállami népességbecslés egy évre (2020…2026, július 1.), fő; a négy szigetterületen `NaN`. Ismeretlen évre kivételt dob. */
export function stateEstimate(year: number): Float64Array {
  const k = P.st.ey.indexOf(year); if (k < 0) throw new Error(`nincs népességbecslés erre az évre: ${year}`);
  return stCol('est.' + year, () => P.st.est[k]);
}
/** A népességbecslések 2020. április 1-jei bázisa tagállamonként, fő; a szigetterületeken `NaN`. */
export function stateBase2020(): Float64Array { return stCol('base20', () => P.st.base20); }
/** A népmozgalmi összetevők évei (az előző év július 1-jétől az adott év június 30-ig). */
export function stateComponentYears(): number[] { return P.st.cy; }
/**
 * Egy népmozgalmi összetevő tagállamonként egy évre, fő: `births` élveszületések, `deaths` halálozások, `intl` nemzetközi, `dom` belföldi
 * vándorlási egyenleg. A szigetterületeken `NaN`; Puerto Rico belföldi vándorlását a forrás nem közli (`NaN`).
 */
export function stateComponent(kind: 'births' | 'deaths' | 'intl' | 'dom', year: number): Float64Array {
  const k = P.st.cy.indexOf(year), ny = P.st.cy.length; if (k < 0) throw new Error(`nincs népmozgalmi adat erre az évre: ${year}`);
  return memo(`st.${kind}.${year}`, () => { const all = val(P.st[kind]); return Float64Array.from({ length: P.st.n }, (_, i) => all[i * ny + k]); });
}

// ------------------------------------------------------------------ megyék

/** A megye statisztikai térségének (CBSA) kódja; 0 = nem tartozik nagyvárosi vagy kisvárosi térséghez. */
export function countyCbsa(): Float64Array { return val(P.cty.cbsa); }
/** Megyei népességbecslés 2025. július 1-jére, fő; a 13 szigetterületi egységnél `NaN`. */
export function countyPop2025(): Float64Array { return val(P.cty.pop25); }
/** Népességváltozás 2020. április 1. és 2025. július 1. között a becslési bázis ezrelékében; szigetterületeken `NaN`. */
export function countyGrowth(): Float64Array { return val(P.cty.gr); }
/** Természetes szaporodás 2020–2025 a bázis ezrelékében; Puerto Ricóban és a szigetterületeken `NaN`. */
export function countyNatural(): Float64Array { return val(P.cty.nat); }
/** Vándorlási egyenleg (nemzetközi + belföldi) 2020–2025 a bázis ezrelékében; Puerto Ricóban és a szigetterületeken `NaN`. */
export function countyMigration(): Float64Array { return val(P.cty.mig); }

// ------------------------------------------------------------------ minden szinten elérhető oszlopok

/** Népesség a 2020-as népszámlálás szerint, fő (a 2026-os határokra összegzett tömbnépesség; szigetterületek: szigetterületi népszámlálás). */
export function pop2020(lv: UnitLevel): Float64Array { return lv === 'st' ? stCol('pop20', () => P.st.pop20) : val(P[lv].pop20); }
/** Szárazföldi terület, km². */
export function landKm2(lv: UnitLevel): Float64Array { return scaled('km2.' + lv, () => (lv === 'st' ? stCol('area', () => P.st.area) : val(P[lv].area)), 100); }
/** A belső pont (a TIGER szerinti, biztosan az egységen belüli pont) földrajzi hosszúsága, fok. */
export function centroidLon(lv: UnitLevel): Float64Array { return scaled('lon.' + lv, () => (lv === 'st' ? stCol('lon', () => P.st.lon) : val(P[lv].lon)), 1000); }
/** A belső pont földrajzi szélessége, fok. */
export function centroidLat(lv: UnitLevel): Float64Array { return scaled('lat.' + lv, () => (lv === 'st' ? stCol('lat', () => P.st.lat) : val(P[lv].lat)), 1000); }
/** Városi népesség aránya 2020-ban, 0,1 % (csak tagállamra és megyére van dokumentált adat). */
export function urbanShare(lv: 'st' | 'cty'): Float64Array { return lv === 'st' ? stCol('urb', () => P.st.urb) : val(P.cty.urb); }

/**
 * A profilvektor egy oszlopa a szint sorrendjében, a `PROFILE_KEYS` egységeiben; `NaN` = nincs dokumentált adat.
 * Az érték állapota soronként a `profileStatus()` szerint dokumentált vagy becslés.
 */
export function profileColumn(lv: UnitLevel, key: ProfileKey): Float64Array {
  if (key === 'dens') return memo('dens.' + lv, () => { const p = pop2020(lv), a = landKm2(lv); return p.map((x, i) => (a[i] > 0 ? x / a[i] : NaN)); });
  const k = P.pk.indexOf(key); if (k < 0) throw new Error(`ismeretlen profilkulcs: ${key}`);
  return lv === 'st' ? stCol('p.' + key, () => P.st.p[k]) : val(P[lv].p[k]);
}
/** Egy egység teljes profilja. */
export function profileOf(lv: UnitLevel, row: number): UnitProfile {
  const o = {} as UnitProfile; for (const k of PROFILE_KEYS) o[k] = profileColumn(lv, k)[row]; return o;
}
/** A profilsorok állapotjelei egy karakterláncban (soronként egy betű): `a` ACS, `e` becslés, `i` szigetterületi népszámlálás, `n` nincs adat. */
export function profileFlags(lv: UnitLevel): string { return memo('ps.' + lv, () => runsToChars(T(lv).ps)); }
/** Egy profilsor adatállapota: `doc` dokumentált, `est` modellbecslés (átrajzolt körzet), `none` nincs dokumentált adat (lakatlan egység). */
export function profileStatus(lv: UnitLevel, row: number): ProfileStatus { const f = profileFlags(lv)[row]; return f === 'e' ? 'est' : f === 'n' ? 'none' : 'doc'; }
/**
 * Az átrajzolt (becsült profilú) körzetek 2020-as népességének az a része (0,1 %), amely a körzet elődjén – a régi beosztás (119. Kongresszus,
 * illetve 2024-es tagállami beosztás) legnagyobb átfedésű körzetén – kívül él; a nem becsült sorokon `NaN`. Minél kisebb, annál közelebb áll a
 * becslés a dokumentált értékhez (0: a változás a népesség 0,05 %-ánál kisebb). Becsült sor csak a `cd`, `sldu` és `sldl` szinten van.
 */
export function redrawnShare(lv: UnitLevel): Float64Array {
  return memo('pe.' + lv, () => {
    const f = profileFlags(lv), out = new Float64Array(f.length).fill(NaN); if (lv === 'st' || lv === 'cty') return out;
    const pe = P[lv].pe; let k = 0; for (let i = 0; i < f.length; i++) if (f[i] === 'e') out[i] = pe[k++];
    return out;
  });
}
/**
 * Egy profilsor forrása: `acs5` (ACS 2020–2024; a becsült soroknak is ez az alapja), `ia20` (2020-as szigetterületi népszámlálás:
 * a jövedelem 2019-re vonatkozik, a rasszadatok a spanyol ajkú eredettől függetlenek – kivéve az Amerikai Virgin-szigeteket –,
 * a „külföldön született” a máshol születetteket jelenti, szavazókorú állampolgári arány nincs), `null` nincs adat.
 */
export function profileSource(lv: UnitLevel, row: number): ProfileSourceId { const f = profileFlags(lv)[row]; return f === 'i' ? 'ia20' : f === 'n' ? null : 'acs5'; }
