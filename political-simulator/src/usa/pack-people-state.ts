/**
 * people-state.json olvasója: a tagállami és helyi szint valós személyei és a tagállami intézmények dokumentált összetétele
 * (építő: tools/data/us/build-people-state.mjs, leírás: tools/data/us/README-people-state.md).
 *
 * Közös szabályok:
 *  - minden index a közös sorrend indexe: tagállam 0…55 (FIPS-sorrend), megye 0…3234, felső- és alsóházi körzet a körzetsorrendben;
 *  - minden nap napsorszám (1970-01-01 = 0, a játék naptárával azonos); −1 = nincs dokumentált nap;
 *  - személyre a `ppl` tábla sorszáma mutat; −1 = nincs dokumentált személy (betöltetlen hely vagy hiányzó adat);
 *  - pártra a `par` lista sorszáma mutat; −1 = nincs dokumentált párt (betöltetlen helynél sincs);
 *  - a státusz `doc` (dokumentált, a megnevezett forrásból), `est` (levezetés, a módszer a fejléc megjegyzéseiben) vagy `mixed`
 *    (soronkénti státuszoszlop dönt). Minden személyi adat harmadlagos forrásból való (Open States, Wikidata, Wikipedia, NGA).
 * A visszafejtés az első használatkor történik (import idején nincs munka); az eredményeket a modul megjegyzi.
 * Ami a forrásokban nincs meg, az itt sincs: a felület ilyenkor a „nincs dokumentált adat” feliratot mutatja.
 */
import raw from '../../data/usa/people-state.json' with { type: 'json' };
import type { IntCol, StrCol } from './pack.ts';
import { col, nameForms, txt } from './pack.ts';

// ---- a fájl nyers szerkezete ------------------------------------------------------------------------------------------

/** Forrásleírás a csomag fejlécében. */
export interface PeopleStateSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A csomag fejléce: változat, állapotnap, források, oszloponkénti státusz, megjegyzések (a becslések módszere). */
export interface PeopleStateMeta { v: number; asOf: string; sources: PeopleStateSource[]; status: Record<string, string>; notes: string[] }

/** Személytár: minden valós személy egy sor; a többi tábla sorszámmal hivatkozik rá. */
export interface PersonTable {
  /** Név a forrás írásmódjával; dokumentált. */
  n: StrCol;
  /** Születési év − 1960 (egység: év); −64 = nincs dokumentált születési év; dokumentált (Open States, Wikidata, NGA). */
  b: IntCol;
  /** Nem, személyenként egy karakter: 0 férfi, 1 nő, 2 a forrás más értéket közöl, 3 a forrás nem közli; dokumentált. */
  x: string;
  /** Wikidata-azonosító száma (a „Q” nélkül); 0 = nincs; dokumentált. */
  q: IntCol;
  /** Az azonosítás alapja, személyenként egy karakter: 0 egy forrássor, 1 közös Wikidata-azonosító, 2 átnézett névazonosság, 3 névszabály; becslés (az építő összevonása). */
  k: string;
}
/** Kormányzói hivatali idők (a fővárosnál polgármesteri), tagállam, majd kezdőnap szerint; egy sor = egy megszakítás nélküli szolgálat. */
export interface GovTermTable {
  /** Tagállam indexe (0…55); dokumentált. */
  st: IntCol;
  /** Személy sorszáma; dokumentált. */
  p: IntCol;
  /** A szolgálat első napja (napsorszám); dokumentált (Wikidata, NGA). */
  s: IntCol;
  /** A szolgálat utolsó napja utáni nap, vagyis az utód kezdőnapja (napsorszám); −1 = nyitott; dokumentált. */
  e: IntCol;
  /** Párt a szolgálat kezdetén, soronként egy karakter (a `par` lista sorszáma 36-os számjegyként; `?` = nincs dokumentált párt); dokumentált. */
  par: string;
  /** A párt forrása: n NGA-adatlap, d Wikidata keltezett párttagság, w Wikidata keltezés nélkül, e NGA 2026-os választási oldala, b NGA és Wikidata, m az NGA névsora, a Wikipedia és a kutatási tábla egyezően (az NGA személyes oldalával szemben), l a Wikipedia dátumozott kormányzólistája (a helyi párt, az NGA országos megjelölése helyett), - nincs. */
  ps: string;
  /** A hivatali idő forrása: w Wikidata, e Wikidata az NGA szerinti véggel, n NGA. */
  src: string;
}
/** Megválasztott, 2026-12-31-én még be nem iktatott kormányzók (és a főváros megválasztott polgármestere), tagállam szerint. */
export interface GovElectTable {
  /** Tagállam indexe; dokumentált. */
  st: number[];
  /** Személy sorszáma; dokumentált (NGA választási oldala, kutatási jegyzet). */
  p: number[];
  /** Párt, soronként egy karakter; dokumentált. */
  par: string;
  /** A beiktatás napja (napsorszám); vegyes státusz, soronként a `ds` dönt. */
  s: number[];
  /** A nap státusza: w Wikidata napra pontos állítása, i Wikipedia-adatlap a kutatási jegyzeten át, r szabályból levezetett nap. */
  ds: string;
  /** A jövőbeli hivatali idő sora a hivatali idők táblájában; −1 = nincs ilyen sor. */
  t: number[];
}
/** Újraválasztott kormányzók új ciklusának jövőbeli kezdete, tagállam szerint. */
export interface GovReelectTable {
  /** Tagállam indexe; dokumentált. */
  st: number[];
  /** Az új ciklus első napja (napsorszám); vegyes státusz, soronként a `ds` dönt. */
  s: number[];
  /** A nap státusza: i Wikipedia a kutatási jegyzeten át, r szabályból levezetett nap. */
  ds: string;
}
/** Kormányzók. */
export interface GovBlock {
  /** A tábla forrásainak azonosítói a fejléc forráslistájából. */
  sid: string[];
  t: GovTermTable;
  /** Pártváltás hivatali időn belül: [a hivatali idő sora, a váltás napja (napsorszám), az új párt sorszáma, a nap pontossága, ha nem napra pontos: 1 hónap, 2 év]; dokumentált. */
  sw: (readonly [number, number, number, (1 | 2)?])[];
  /** Tagállamonként (56) a 2026-12-31-én hivatalban lévő kormányzó hivatali idejének sora; dokumentált. */
  cur: number[];
  /** Tagállamonként (56) a futó ciklus első napja (napsorszám, NGA); −1 = nincs dokumentált adat (főváros); dokumentált. */
  cts: number[];
  el: GovElectTable;
  re: GovReelectTable;
}
/** Más tagállami tisztségviselők 2026-12-31-én: tisztség (kormányzóhelyettes, főügyész, államtitkár, kincstárnok, számvevő), azon belül tagállam szerint. */
export interface OfficerTable {
  sid: string[];
  /** Tisztség, soronként egy karakter: L kormányzóhelyettes, A főügyész, S államtitkár, T kincstárnok, U számvevő vagy állami ellenőr. */
  k: string;
  /** Tagállam indexe; dokumentált. */
  st: IntCol;
  /** Személy sorszáma; dokumentált. */
  p: IntCol;
  /** Párt, soronként egy karakter (`?` = nincs dokumentált párt); dokumentált. */
  par: string;
  /** A hivatalba lépés napja (napsorszám); dokumentált. */
  s: IntCol;
  /** A kezdőnap pontossága: 0 nap, 1 hónap (a hónap első napja áll az oszlopban), 2 év (január 1.), 3 nincs nap. */
  sp: string;
  /** A tisztség betöltésének módja (lásd SELECTION_HU); `?` = nincs dokumentált adat; dokumentált. */
  sel: string;
  /** 1 = megbízottként tölti be; dokumentált. */
  act: string;
  /** A futó megbízatás végének éve, ahogy a forrástábla közli (egység: év); 0 = nincs megadva; dokumentált. */
  te: IntCol;
  /** Megjegyzés a megbízatás végéhez: l nem indulhatott újra, r nem indult újra, d vereséget szenvedett, - nincs; dokumentált. */
  tn: string;
  /** A tisztség angol megnevezésének sorszáma a `ttl` listában; dokumentált. */
  ti: IntCol;
  /** A sor forrása: p Wikipedia-tábla, w csak Wikidata (keresztellenőrzés nélkül). */
  src: string;
  /** Wikidata-egyezés: 1 a Wikidata ugyanazt a személyt adja, 0 mást ad, - nincs Wikidata-sor. */
  ag: string;
  /** A tisztségek angol megnevezései. */
  ttl: string[];
}
/** Megválasztott vagy kijelölt utódok (nem kormányzók), akik 2026-12-31 után lépnek hivatalba: tisztség, azon belül tagállam szerint. */
export interface IncomingTable {
  sid: string[];
  /** Tisztség (mint az `OfficerTable.k`). */
  k: string;
  /** Tagállam indexe; dokumentált. */
  st: number[];
  /** Személy sorszáma; dokumentált. */
  p: number[];
  /** Párt, soronként egy karakter; csak akkor van megadva, ha a személy más, e fájlban szereplő tisztségéből dokumentált, különben `?`. */
  par: string;
  /** A hivatalba lépés napja (napsorszám); vegyes státusz, soronként a `ds` dönt. */
  s: number[];
  /** A nap státusza: w Wikidata napra pontos állítása, r szabály (a kormányzó beiktatásának napja). */
  ds: string;
  /** A név forrása: i kutatási jegyzet (Wikipedia), w Wikidata, b mindkettő. */
  src: string;
}
/** Törvényhozási kamarák: tagállam szerint, a felsőház (vagy az egykamarás testület) az alsóház előtt. */
export interface ChamberTable {
  sid: string[];
  /** Tagállam indexe; dokumentált. */
  st: number[];
  /** Kamara: U felsőház vagy egykamarás testület, L alsóház. */
  k: string;
  /** 1 = egykamarás törvényhozás (Nebraska, a főváros tanácsa, Guam, Virgin-szigetek). */
  uni: string;
  /** Szavazati jogú helyek száma (egység: hely); dokumentált. */
  n: number[];
  /** Szavazati jog nélküli helyek száma (Maine törzsi képviselői); dokumentált. */
  nv: number[];
  /** A kamara első körzetének indexe a körzetsorrendben (U: felsőházi, L: alsóházi sorrend); −1 = nincs körzetadat. */
  d0: number[];
  /** A kamara körzeteinek száma a körzetsorrendben. */
  nd: number[];
  /** A kamara első helyének sorszáma a helytáblában. */
  s0: number[];
  /** A kamara helysorainak száma (szavazati jog nélküliekkel együtt); 0 = nincs névsor. */
  ns: number[];
  /** A kamara első körzetsorrenden kívüli körzetének sorszáma az `xd` táblában. */
  x0: number[];
  /** A körzetsorrenden kívüli körzetek száma. */
  nx: number[];
  /** A névsor évjárata (lásd VINTAGE_HU); becslés: a névsor és a Wikipedia-tábla két állapotának összevetése. */
  vin: string;
  /** A 2027-re megválasztott összetétel: [a párt sorszáma, helyek] párok; dokumentált, harmadlagos forrásból. */
  e27: [number, number][][];
  /** A megválasztott összetételben betöltetlenként jelölt helyek száma; dokumentált. */
  e27v: number[];
  /** A megválasztott összetétel minősége: d a két forrás egyezik, c a források eltérnek, a pártonkívüli testület pártkötődései, t területi tábla. */
  e27s: string;
  /** Volt-e rendes választás 2026 novemberében: y minden helyre, n nem, h a helyek egy részére, - nincs adat; dokumentált. */
  up: string;
  /** A 2026 novemberében soros helyek száma; −1 = nincs adat; dokumentált (Wikipedia). */
  nu: number[];
  /** A második forrás eltérő számai: kamarasor → [D, R]; dokumentált. */
  alt: Record<string, [number, number]>;
  /** Kormányzó koalíció és ellenzéke a forrástáblában: kamarasor → [koalíció, ellenzék] (Alaszka); dokumentált. */
  coal: Record<string, [number, number]>;
  /** A kamara angol neve; dokumentált. */
  nm: StrCol;
  /** A tagok angol megszólításának sorszáma a `ttl` listában; −1 = nincs adat. */
  ti: number[];
  /** A tagok angol megszólításai (Senator, Representative, Delegate…). */
  ttl: string[];
}
/** Körzetenkénti helyszám (létszám) a körzetsorrendben. */
export interface MagnitudeTable {
  /** Felsőházi körzetek helyszáma (egység: hely); dokumentált (Open States körzetleíró). */
  u: IntCol;
  /** Alsóházi körzetek helyszáma (egység: hely); dokumentált. */
  l: IntCol;
}
/** Törvényhozási helyek kamaránként: körzetsorrend, azon belül helyszám szerint, a végén a körzetsorrenden kívüli körzetek helyei. */
export interface SeatTable {
  /** A hely betöltőjének személysorszáma; −1 = betöltetlen; dokumentált (Open States). */
  p: IntCol;
  /** A hely pártja, helyenként egy karakter (a `par` lista sorszáma 36-os számjegyként; `-` = betöltetlen); dokumentált. */
  par: string;
}
/** A körzetsorrendben nem szereplő körzetek (TIGER-határ nélkül). */
export interface ExtraDistrictTable {
  /** A kamara sora. */
  ch: number[];
  /** Fajta: f lebegő körzet (New Hampshire), c a tanács elnöke, a listás (egész területre szóló) helyek, t törzsi képviselő szavazati jog nélkül. */
  k: string;
  /** A körzet angol neve az Open States szerint; dokumentált. */
  lab: StrCol;
  /** Helyek száma; dokumentált. */
  n: number[];
  /** A megye indexe, amelyben a lebegő körzet fekszik; −1 = nincs; becslés (a körzet nevéből). */
  cty: number[];
}
/** Kamarai vezetők (házelnök, szenátusi elnök, ideiglenes elnök), kamara szerint. */
export interface LeaderTable {
  sid: string[];
  /** A kamara sora. */
  ch: number[];
  /** Tisztség: S házelnök, P a szenátus elnöke, T a szenátus ideiglenes elnöke. */
  r: string;
  /** Személy sorszáma (a kamara névsorának tagja); vegyes: a vezető személye dokumentált (Wikidata), a névsorhoz kötés státusza az `m` oszlopban. */
  p: number[];
  /** A tisztség kezdete (napsorszám); 2026-12-31 utáni nap = megválasztott, még hivatalba nem lépett vezető; dokumentált. */
  s: number[];
  /** A kezdőnap pontossága: 0 nap, 1 hónap. */
  sp: string;
  /** 1 = az állítás a 2026-os választás előtti, a névsor viszont már a megválasztott tagoké; ? = választás előtti állítás, a névsor évjárata nem dönthető el; 0 = más eset; becslés. */
  pre: string;
  /** A névsorhoz kötés módja soronként: e a név pontosan egyezik (dokumentált), r névszabály – azonos vezetéknév, a keresztnév első három betűje egyetlen tagra illik (következtetés). */
  m: string;
}
/** Tagállami legfelső fokú bíróságok, tagállam szerint (Oklahomában és Texasban kettő). */
export interface CourtTable {
  sid: string[];
  /** Tagállam indexe; dokumentált. */
  st: number[];
  /** A bíróság angol neve; dokumentált. */
  nm: StrCol;
  /** Bírói helyek száma; dokumentált. */
  n: number[];
  /** Pártmegoszlás a kinevező kormányzó, illetve a bíró pártja szerint: [D, R, független, betöltetlen]; null = a forrás nem közli; dokumentált. */
  bd: ([number, number, number, number] | null)[];
  /** A bíróság elnökének személysorszáma; −1 = nincs dokumentált név; dokumentált. */
  cj: number[];
  /** Az elnök hivatalba lépésének éve (egység: év); 0 = nincs adat; dokumentált. */
  cjy: number[];
  /** 1 = megbízott elnök. */
  cja: string;
  /** A bírák kiválasztásának módja (lásd COURT_SELECTION_HU); dokumentált. */
  sel: string;
  /** A megbízatás hossza (egység: év); −1 = élethosszig; dokumentált. */
  ty: number[];
  /** 1 = az első megbízatás után a korhatárig szól a megbízatás (New Jersey). */
  tt: string;
  /** Kötelező nyugdíjkorhatár (egység: év); 0 = nincs; dokumentált. */
  ra: number[];
}
/** A legalább 50 000 lakosú városok és települések vezetői, csökkenő 2025-ös népesség szerint (982 sor). */
export interface CityTable {
  sid: string[];
  /** A település 7 jegyű népszámlálási azonosítója számként (tagállam FIPS + helykód, illetve + megyerész-kód); dokumentált. */
  g: IntCol;
  /** Az egység fajtája: p bejegyzett hely (place), m megyerész (town, township). */
  kd: string;
  /** A vezető személysorszáma; −1 = nincs dokumentált vezető; dokumentált. */
  p: IntCol;
  /** A vezető pártmegjelölése, soronként egy karakter (`?` = nincs dokumentált megjelölés); dokumentált megjelölés, többnyire pártonkívüli tisztséghez. */
  par: string;
  /** A pártmegjelölés forrása: w az 50 legnagyobb város listája, i a város adatlapja, b a polgármester szócikke, 6 és 9 Wikidata, - nincs. */
  ps: string;
  /** A hivatalba lépés napja (napsorszám); −1 = nincs dokumentált nap; dokumentált. */
  s: IntCol;
  /** A kezdőnap pontossága: 0 nap, 1 hónap, 2 év, 3 nincs nap. */
  sp: string;
  /** A kezdőnap forrása (mint a `ps`). */
  ss: string;
  /** A tisztség megnevezésének sorszáma a `ttl` listában, soronként egy karakter; `-` = nincs adat. */
  t: string;
  /** Az önkormányzat formája (lásd FORM_HU); dokumentált. */
  f: string;
  /** A forma forrása: w az 50 legnagyobb város listája, i a város adatlapja, - nincs. */
  fs: string;
  /** Jogilag pártonkívüli-e a tisztség: 1 igen, 0 nem, ? nincs dokumentált adat (csak az 50 legnagyobb városra van). */
  nj: string;
  /** A következő polgármester-választás éve (egység: év); 0 = nincs dokumentált adat; dokumentált. */
  ne: IntCol;
  /** Megjegyzés a következő választáshoz: l a hivatalban lévő nem indulhat újra, r nem indul újra, - nincs. */
  nn: string;
  /** Megbízhatóság: h több forrás egyezik, m egy forrás, l gyenge, n nincs megnevezett vezető; becslés (a felderítő lépés szabálya). */
  c: string;
  /** A vezető nevének forrásütközése, soronként egy karakter: `-` nincs, `r` megoldott, `u` megoldatlan (lásd CITY_CONFLICT_HU); becslés (az építő szabálya). */
  cn: string;
  /** A tisztségek angol megnevezései. */
  ttl: string[];
  /** Megnevezett utódok: [város sora, személy sorszáma, hivatalba lépés napja vagy −1, forrás (w Wikidata, i adatlap, r kutatási jegyzet), párt sorszáma vagy −1]. */
  inc: [number, number, number, string, number][];
}
/** Az 50 legnagyobb város polgármesterlistája, a lista sorrendjében. */
export interface Top50Table {
  /** A város sora a várostáblában; dokumentált. */
  row: number[];
  /** A megnyert választások évei szóközzel elválasztva; az év utáni `s` időközi választást, az `e` választás nélküli hivatalba lépést jelöl; dokumentált. */
  el: string[];
  /** 1 = a következő választás évét a kutatási jegyzet frissítette a 2026-os eredmény alapján. */
  fix: string;
}
/** Megyei vezetők, megye szerint. */
export interface CountyHeadTable {
  sid: string[];
  /** Megye indexe; dokumentált. */
  c: number[];
  /** 1 = a megye szerepel a választott megyei vezetők táblájában; 0 = a vezetőt csak a megye adatlapja nevezi meg. */
  x: string;
  /** A választott megyei vezetői tisztség angol megnevezésének sorszáma a `ttl` listában; −1 = nincs. */
  t: number[];
  /** A megnevezett vezető adatlap szerinti címének sorszáma a `ttl` listában; −1 = nincs. */
  ht: number[];
  /** Személy sorszáma; −1 = nincs dokumentált vezető; dokumentált. */
  p: number[];
  /** Párt, soronként egy karakter (`?` = nincs dokumentált párt); dokumentált. */
  par: string;
  /** A hivatalba lépés napja (napsorszám); −1 = nincs dokumentált nap; dokumentált. */
  s: number[];
  /** A kezdőnap pontossága: 0 nap, 3 nincs nap. */
  sp: string;
  /** Megbízhatóság (mint a városoknál); becslés. */
  cf: string;
  /** A tisztségek és címek angol megnevezései. */
  ttl: string[];
}
export interface PeopleStatePack {
  meta: PeopleStateMeta;
  /** Pártkódok; a sorszám minden pártoszlopban ugyanaz. */
  par: string[];
  ppl: PersonTable; gov: GovBlock; off: OfficerTable; inc: IncomingTable; ch: ChamberTable; mag: MagnitudeTable; seat: SeatTable;
  xd: ExtraDistrictTable; lead: LeaderTable; ct: CourtTable; city: CityTable; t50: Top50Table; cx: CountyHeadTable;
}

const P = raw as unknown as PeopleStatePack;

// ---- kódok és magyar megnevezések --------------------------------------------------------------------------------------

/** A pártkódok magyar megnevezése (a felület ezt mutatja). */
export const STATE_PARTY_HU: Record<string, string> = {
  D: 'Demokrata Párt', R: 'Republikánus Párt', I: 'független', NP: 'pártonkívüli tisztség', PNP: 'Új Haladó Párt (Puerto Rico)', PPD: 'Népi Demokrata Párt (Puerto Rico)',
  PIP: 'Puerto Ricó-i Függetlenségi Párt', PD: 'Méltóság Projekt (Puerto Rico)', G: 'Zöld Párt', FWD: 'Előre Párt', L: 'Libertárius Párt', AIP: 'Alaszkai Függetlenségi Párt',
  IPM: 'Minnesotai Függetlenségi Párt', DSA: 'Amerikai Demokratikus Szocialisták', PRG: 'Vermonti Haladó Párt', O: 'egyéb párt',
};
/** Nem: 0 férfi, 1 nő (ugyanaz a kódolás, mint a többi személytáblában), 2 a forrás más értéket közöl, 3 a forrás nem közli. */
export type StateSex = 0 | 1 | 2 | 3;
export const STATE_SEX_HU: Record<StateSex, string> = { 0: 'férfi', 1: 'nő', 2: 'más (a forrás szerint)', 3: 'nincs dokumentált adat' };
/** A személy azonosításának alapja. */
export type PersonLink = 0 | 1 | 2 | 3;
export const PERSON_LINK_HU: Record<PersonLink, string> = {
  0: 'egyetlen forrássor', 1: 'több forrás, közös Wikidata-azonosítóval', 2: 'több forrás, kézzel átnézett névazonossággal', 3: 'kamarai vezető, névszabállyal egyeztetve',
};
/** A dátum pontossága: 0 nap, 1 hónap, 2 év, 3 nincs dátum. */
export type DatePrecision = 0 | 1 | 2 | 3;
export const DATE_PRECISION_HU: Record<DatePrecision, string> = { 0: 'napra pontos', 1: 'hónapra pontos', 2: 'évre pontos', 3: 'nincs dokumentált nap' };
/** Egy jövőbeli hivatalba lépés napjának státusza. */
export type DateStatus = 'w' | 'i' | 'r';
export const DATE_STATUS_HU: Record<DateStatus, string> = {
  w: 'dokumentált nap (Wikidata)', i: 'dokumentált nap (Wikipedia, a kutatási jegyzeten át)', r: 'szabályból levezetett nap',
};
/** Tagállami tisztségek. */
export type StateOfficeKind = 'L' | 'A' | 'S' | 'T' | 'U';
/** Az `U` sor kétféle tisztséget fog össze (a forrás közös csoportja): számvevő (auditor) és pénzügyi ellenőr (comptroller, controller). Az utóbbi szabálykulcsa `exec.comp`, az előbbié `exec.aud`; a sor címe (`title`) dönti el, melyik. */
export function officerRuleKey(o: { kind: StateOfficeKind; title: string }): 'exec.ag' | 'exec.sos' | 'exec.treas' | 'exec.aud' | 'exec.comp' | '' {
  return o.kind === 'A' ? 'exec.ag' : o.kind === 'S' ? 'exec.sos' : o.kind === 'T' ? 'exec.treas' : o.kind === 'U' ? (/\b(comptroller|controller)\b/i.test(o.title) ? 'exec.comp' : 'exec.aud') : '';
}
export const STATE_OFFICE_HU: Record<StateOfficeKind, string> = {
  L: 'kormányzóhelyettes', A: 'főügyész', S: 'államtitkár', T: 'kincstárnok', U: 'számvevő vagy állami pénzügyi ellenőr',
};
/** A tisztség betöltésének módja. */
export const SELECTION_HU: Record<string, string> = {
  e: 'közvetlenül választott', t: 'a kormányzóval közös listán választott', p: 'a kormányzóval közös listán választott, külön előválasztással',
  n: 'a kormányzóval közös listán választott, pártgyűlési jelöléssel', s: 'a szenátus elnökeként tölti be', a: 'kinevezett', l: 'a törvényhozás választja',
  c: 'a tagállami legfelsőbb bíróság nevezi ki', '?': 'nincs dokumentált adat',
};
/** Megjegyzés a megbízatás végéhez. */
export const TERM_NOTE_HU: Record<string, string> = { l: 'nem indulhat újra', r: 'nem indul újra', d: 'vereséget szenvedett', '-': '' };
/** A törvényhozási névsor évjárata. */
export type Vintage = 'p' | 'q' | 'o' | 's' | 'u' | 'x' | '-';
export const VINTAGE_HU: Record<Vintage, string> = {
  p: 'a 2026-ban megválasztott tagok', q: 'a pártmegoszlás szerint a 2026-ban megválasztott tagok', o: 'a leköszönő tagok', s: 'nem dönthető el (a pártmegoszlás nem változott)',
  u: 'nem dönthető el', x: 'nem dönthető el (koalíciós vagy pártonkívüli számok)', '-': 'nincs dokumentált névsor',
};
/**
 * A névsor évjáratának játékban megjeleníthető leírása. A `vintage` jelzést a `electionIn2026` mezővel együtt kell olvasni:
 * ahol 2026 novemberében nem volt rendes választás, a névsor a hivatalban lévő tagoké, bármi a jelzés.
 */
export function chamberVintageHu(c: { vintage: Vintage; electionIn2026: string; hasRoster: boolean }): string {
  if (!c.hasRoster) return VINTAGE_HU['-'];
  if (c.electionIn2026 === 'n') return 'a hivatalban lévő tagok (2026-ban nem volt rendes választás)';
  if (c.vintage === 'o') return 'a leköszönő tagok (a 2026-ban megválasztottak neve nincs dokumentálva)';
  return VINTAGE_HU[c.vintage];
}
/** A 2027-re megválasztott összetétel minősége. */
export const ELECTED_STATUS_HU: Record<string, string> = {
  d: 'két forrás egyezik', c: 'a források eltérnek', a: 'pártonkívüli testület, a tagok pártkötődése szerint', t: 'területi tábla', '-': 'nincs dokumentált adat',
};
/** A körzetsorrenden kívüli körzetek fajtái. */
export type ExtraKind = 'f' | 'c' | 'a' | 't';
export const EXTRA_KIND_HU: Record<ExtraKind, string> = {
  f: 'lebegő körzet (több alapkörzetet fed, határa nincs dokumentálva)', c: 'a tanács elnöke (az egész területen választják)', a: 'listás helyek (az egész területen választják)',
  t: 'törzsi képviselő szavazati jog nélkül',
};
/** Kamarai vezetői tisztségek. */
export type LeaderRole = 'S' | 'P' | 'T';
export const LEADER_HU: Record<LeaderRole, string> = { S: 'házelnök', P: 'a szenátus elnöke', T: 'a szenátus ideiglenes elnöke' };
/** A tagállami legfelsőbb bírák kiválasztásának módjai. */
export const COURT_SELECTION_HU: Record<string, string> = {
  M: 'érdemalapú kinevezés megerősítő szavazással (Missouri-terv)', N: 'pártjelölés nélküli választás', P: 'pártalapú választás', S: 'félig pártalapú választás',
  G: 'a kormányzó nevezi ki', g: 'a kormányzó nevezi ki a szenátus jóváhagyásával', a: 'a kormányzó nevezi ki a törvényhozás jóváhagyásával',
  c: 'a kormányzó nevezi ki a bírói kinevezési bizottság jóváhagyásával', k: 'a kormányzó nevezi ki a kormányzói tanács jóváhagyásával', L: 'a törvényhozás választja',
};
/** A városi tisztségek magyar megnevezése a `CityTable.ttl` sorrendjében. */
export const CITY_TITLE_HU = ['polgármester', 'elöljáró', 'városi elöljáró', 'községi elöljáró', 'polgármester-elnök', 'első tanácsnok'];
/** Az önkormányzat formái. */
export const FORM_HU: Record<string, string> = {
  c: 'tanács és városigazgató', m: 'polgármester és tanács', o: 'egyéb', t: 'községi igazgatás', k: 'bizottsági igazgatás', g: 'városgyűlés', x: 'egyesített város és megye',
  '-': 'nincs dokumentált adat',
};
/** Megbízhatósági betűk. */
export type Confidence = 'h' | 'm' | 'l' | 'n';
/** Egy városvezető nevének forrásütközése. */
export type CityConflict = '-' | 'r' | 'u';
export const CITY_CONFLICT_HU: Record<CityConflict, string> = { '-': 'a források nem mondanak ellent', r: 'az eltérés megoldott (írásváltozat vagy nyilvánvalóan elavult állítás)', u: 'a források más-más vezetőt neveznek meg' };
export const CONFIDENCE_HU: Record<Confidence, string> = { h: 'több forrás egyezik', m: 'egy forrás', l: 'gyenge (csak Wikidata vagy ellentmondó források)', n: 'nincs megnevezett vezető' };
/** A városi adatok forrásjelei. */
export const CITY_SOURCE_HU: Record<string, string> = {
  w: 'az 50 legnagyobb város polgármesterlistája (Wikipedia)', i: 'a település Wikipedia-adatlapja', b: 'a polgármester Wikipedia-szócikke', '6': 'Wikidata (a település vezetője)',
  '9': 'Wikidata (betöltött tisztség)', r: 'kutatási jegyzet', '-': 'nincs dokumentált adat',
};

// ---- segédek ----------------------------------------------------------------------------------------------------------

const PCH = '0123456789abcdefghijklmnopqrstuvwxyz';
/** Pártkarakter → a `par` lista sorszáma; `?` és `-` → −1. */
function partyOf(ch: string): number { return PCH.indexOf(ch); }
const cache = new Map<string, unknown>();
function once<T>(key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}
function prec(ch: string): DatePrecision { return (+ch) as DatePrecision; }

// ---- fejléc, pártok, személyek -----------------------------------------------------------------------------------------

/** A csomag fejléce (források, státuszok, megjegyzések). */
export function peopleStateMeta(): PeopleStateMeta { return P.meta; }
/** A pártkódok a csomag sorrendjében (a pártindexek erre mutatnak); magyar nevük: STATE_PARTY_HU. */
export function stateParties(): string[] { return P.par; }
/** Egy pártkód sorszáma; −1, ha a csomag nem ismeri. */
export function statePartyIndex(code: string): number { return P.par.indexOf(code); }

/** Egy valós személy: csak név, születési év, nem, Wikidata-azonosító; életrajzi szöveg nincs. */
export interface StatePerson {
  /** Név a forrás írásmódjával. */
  name: string;
  /** Születési év; 0 = nincs dokumentált adat. */
  born: number;
  /** Nem (lásd STATE_SEX_HU). */
  sex: StateSex;
  /** Wikidata-azonosító száma (a „Q” nélkül); 0 = nincs. Ezzel köthető össze a szövetségi személytár soraival. */
  qid: number;
  /** Az azonosítás alapja (lásd PERSON_LINK_HU). */
  link: PersonLink;
}
/** A személyek száma. */
export function statePersonCount(): number { return P.ppl.n.n; }
/** A személyek nevei a személytár sorrendjében. */
export function statePersonNames(): string[] { return txt(P.ppl.n); }
/** A személyek születési évei (0 = nincs dokumentált adat), a személytár sorrendjében. */
export function statePersonBirthYears(): Float64Array {
  return once('ppl.b', () => col(P.ppl.b).map((v) => (v === -64 ? 0 : v + 1960)));
}
/** A személyek Wikidata-azonosítói (0 = nincs), a személytár sorrendjében. */
export function statePersonQids(): Float64Array { return col(P.ppl.q); }
/** Egy személy adatai. */
export function statePerson(row: number): StatePerson {
  return { name: statePersonNames()[row], born: statePersonBirthYears()[row], sex: (+P.ppl.x[row]) as StateSex, qid: statePersonQids()[row], link: (+P.ppl.k[row]) as PersonLink };
}
/**
 * Minden valós személy neve a csomagból (ismétlődés nélkül): a kitalált nevek ezekkel nem eshetnek egybe. A forrás szerinti alak mellett a szövetségi névsorral (`fedRealNames`) azonos
 * szabállyal képzett alakok is benne vannak: „keresztnév vezetéknév”, idézőjeles becenév + vezetéknév, és mindezek ékezet nélkül.
 */
export function realNames(): string[] { return once('realNames', () => [...new Set(statePersonNames().flatMap(nameForms))]); }

// ---- kormányzók --------------------------------------------------------------------------------------------------------

/** Egy megszakítás nélküli kormányzói (a fővárosban polgármesteri) szolgálat. */
export interface GovernorTerm {
  /** Tagállam indexe. */
  st: number;
  /** Személy sorszáma. */
  person: number;
  /** Első nap (napsorszám). */
  start: number;
  /** Az utód kezdőnapja (napsorszám); −1 = nyitott. */
  end: number;
  /** Párt a szolgálat kezdetén; −1 = nincs dokumentált párt. */
  party: number;
  /** A párt forrásjele (lásd `GovTermTable.ps`). */
  partySource: string;
  /** A hivatali idő forrásjele (lásd `GovTermTable.src`). */
  source: string;
}
/** A kormányzói hivatali idők 1989-től, tagállam, majd kezdőnap szerint (a jövőbeli, már dokumentált hivatali időkkel együtt). */
export function governorTerms(): GovernorTerm[] {
  return once('gov.t', () => {
    const t = P.gov.t, st = col(t.st), p = col(t.p), s = col(t.s), e = col(t.e), out: GovernorTerm[] = [];
    for (let i = 0; i < st.length; i++) out.push({ st: st[i], person: p[i], start: s[i], end: e[i], party: partyOf(t.par[i]), partySource: t.ps[i], source: t.src[i] });
    return out;
  });
}
/** Pártváltások hivatali időn belül: a hivatali idő sora, a váltás napja, az új párt, a nap pontossága (hónapra vagy évre pontos adatnál az időszak első napja áll). */
export function governorPartySwitches(): { term: number; day: number; party: number; precision: DatePrecision }[] {
  return once('gov.sw', () => P.gov.sw.map(([term, day, party, precision]) => ({ term, day, party, precision: precision ?? 0 })));
}
/** Egy hivatali idő pártja egy adott napon (a hivatali időn belüli pártváltásokkal). */
export function governorPartyOn(term: number, day: number): number {
  let party = governorTerms()[term].party;
  for (const s of governorPartySwitches()) if (s.term === term && s.day <= day) party = s.party;
  return party;
}
/** A 2026-12-31-én hivatalban lévő kormányzó (a fővárosban polgármester). */
export interface GovernorNow {
  /** Tagállam indexe. */
  st: number;
  /** A hivatali idő sora a `governorTerms()` listában. */
  term: number;
  /** Személy sorszáma. */
  person: number;
  /** Párt 2026-12-31-én. */
  party: number;
  /** A megszakítás nélküli szolgálat első napja (napsorszám). */
  since: number;
  /** A futó ciklus első napja (napsorszám); −1 = nincs dokumentált adat. */
  termStart: number;
}
/** Az 56 egység kormányzója 2026-12-31-én, tagállamindex szerint. */
export function governorsNow(): GovernorNow[] {
  return once('gov.cur', () => {
    const t = governorTerms(), day = Date.UTC(2026, 11, 31) / 864e5;
    return P.gov.cur.map((term, st) => ({ st, term, person: t[term].person, party: governorPartyOn(term, day), since: t[term].start, termStart: P.gov.cts[st] }));
  });
}
/** Megválasztott, még be nem iktatott kormányzó (vagy a főváros megválasztott polgármestere). */
export interface GovernorElect {
  /** Tagállam indexe. */
  st: number;
  /** Személy sorszáma. */
  person: number;
  /** Párt. */
  party: number;
  /** A beiktatás napja (napsorszám). */
  start: number;
  /** A nap státusza (lásd DATE_STATUS_HU). */
  dateStatus: DateStatus;
  /** A jövőbeli hivatali idő sora a `governorTerms()` listában; −1 = nincs. */
  term: number;
}
/** A megválasztott kormányzók tagállam szerint: 23 kormányzó (20 tagállam, 3 terület) és a főváros megválasztott polgármestere. */
export function governorsElect(): GovernorElect[] {
  return once('gov.el', () => {
    const e = P.gov.el;
    return e.st.map((st, i) => ({ st, person: e.p[i], party: partyOf(e.par[i]), start: e.s[i], dateStatus: e.ds[i] as DateStatus, term: e.t[i] }));
  });
}
/** Az újraválasztott kormányzók új ciklusának jövőbeli kezdete (aki már letette az esküt, annál a `termStart` mutatja). */
export function governorsReelected(): { st: number; start: number; dateStatus: DateStatus }[] {
  return once('gov.re', () => P.gov.re.st.map((st, i) => ({ st, start: P.gov.re.s[i], dateStatus: P.gov.re.ds[i] as DateStatus })));
}

// ---- más tagállami tisztségviselők --------------------------------------------------------------------------------------

/** Tagállami tisztségviselő 2026-12-31-én. */
export interface StateOfficer {
  /** Tisztség (lásd STATE_OFFICE_HU). */
  kind: StateOfficeKind;
  /** Tagállam indexe. */
  st: number;
  /** Személy sorszáma. */
  person: number;
  /** Párt; −1 = nincs dokumentált párt. */
  party: number;
  /** A hivatalba lépés napja (napsorszám). */
  start: number;
  /** A kezdőnap pontossága. */
  startPrecision: DatePrecision;
  /** A tisztség betöltésének módja (lásd SELECTION_HU). */
  selection: string;
  /** Megbízottként tölti-e be. */
  acting: boolean;
  /** A futó megbízatás végének éve a forrás szerint; 0 = nincs megadva. */
  termEndYear: number;
  /** Megjegyzés a megbízatás végéhez (lásd TERM_NOTE_HU). */
  termEndNote: string;
  /** A tisztség angol megnevezése a forrásban. */
  title: string;
  /** A sor forrása: p Wikipedia-tábla, w csak Wikidata. */
  source: string;
  /** Wikidata-egyezés: 1 egyezik, 0 eltér, −1 nincs Wikidata-sor. */
  wikidata: -1 | 0 | 1;
}
/** A tagállami tisztségviselők: kormányzóhelyettes (49), főügyész (56), államtitkár (56), a dokumentált kincstárnokok és számvevők. */
export function stateOfficers(): StateOfficer[] {
  return once('off', () => {
    const o = P.off, st = col(o.st), p = col(o.p), s = col(o.s), te = col(o.te), ti = col(o.ti), out: StateOfficer[] = [];
    for (let i = 0; i < st.length; i++) {
      out.push({ kind: o.k[i] as StateOfficeKind, st: st[i], person: p[i], party: partyOf(o.par[i]), start: s[i], startPrecision: prec(o.sp[i]), selection: o.sel[i], acting: o.act[i] === '1',
        termEndYear: te[i], termEndNote: o.tn[i], title: o.ttl[ti[i]], source: o.src[i], wikidata: o.ag[i] === '1' ? 1 : o.ag[i] === '0' ? 0 : -1 });
    }
    return out;
  });
}
/** Megválasztott vagy kijelölt utód (nem kormányzó). */
export interface IncomingOfficer {
  /** Tisztség. */
  kind: StateOfficeKind;
  /** Tagállam indexe. */
  st: number;
  /** Személy sorszáma. */
  person: number;
  /** Párt; −1 = nincs dokumentált párt (a közös lista pártját az építő nem vetíti rá). */
  party: number;
  /** A hivatalba lépés napja (napsorszám). */
  start: number;
  /** A nap státusza: w dokumentált (Wikidata), r szabály (a kormányzó beiktatásának napja). */
  dateStatus: DateStatus;
  /** A név forrása: i kutatási jegyzet, w Wikidata, b mindkettő. */
  source: string;
}
/** A 2026-12-31 után hivatalba lépő, megnevezett utódok. */
export function incomingOfficers(): IncomingOfficer[] {
  return once('inc', () => {
    const o = P.inc;
    return o.st.map((st, i) => ({ kind: o.k[i] as StateOfficeKind, st, person: o.p[i], party: partyOf(o.par[i]), start: o.s[i], dateStatus: o.ds[i] as DateStatus, source: o.src[i] }));
  });
}

// ---- törvényhozások ----------------------------------------------------------------------------------------------------

/** Egy törvényhozási kamara. */
export interface StateChamber {
  /** A kamara sora (a többi tábla erre hivatkozik). */
  row: number;
  /** Tagállam indexe. */
  st: number;
  /** U felsőház vagy egykamarás testület, L alsóház. */
  kind: 'U' | 'L';
  /** Egykamarás törvényhozás-e. */
  unicameral: boolean;
  /** A kamara angol neve. */
  name: string;
  /** A tagok angol megszólítása; üres, ha nincs adat. */
  memberTitle: string;
  /** Szavazati jogú helyek száma. */
  seats: number;
  /** Szavazati jog nélküli helyek száma. */
  nonVoting: number;
  /** Az első körzet indexe a körzetsorrendben (U: felsőházi, L: alsóházi); −1 = nincs körzetadat. */
  dist0: number;
  /** A körzetek száma a körzetsorrendben. */
  nDist: number;
  /** Van-e név szerinti névsor. */
  hasRoster: boolean;
  /** A névsor évjárata (lásd VINTAGE_HU). */
  vintage: Vintage;
  /** A névsor pártonkénti összege (szavazati jogú helyek): a pártindex szerinti tömb. */
  seated: number[];
  /** Betöltetlen szavazati jogú helyek a névsorban. */
  vacant: number;
  /** A 2027-re megválasztott összetétel pártonként: [pártindex, helyek]. */
  elected: [number, number][];
  /** A megválasztott összetételben betöltetlenként jelölt helyek. */
  electedVacant: number;
  /** A megválasztott összetétel minősége (lásd ELECTED_STATUS_HU). */
  electedStatus: string;
  /** A második forrás eltérő [D, R] számai, ha vannak. */
  electedAlt: [number, number] | null;
  /** A forrástábla [koalíció, ellenzék] számai, ha a kamarát pártokon átnyúló koalíció vezeti. */
  coalition: [number, number] | null;
  /** Rendes választás 2026 novemberében: y minden helyre, n nem, h a helyek egy részére (hogy melyekre, nincs adat), - nincs adat. */
  electionIn2026: string;
  /** A 2026 novemberében soros helyek száma; −1 = nincs adat (területek, főváros). */
  seatsUp2026: number;
}
/** A kamarák: 99 tagállami, a főváros tanácsa, Puerto Rico két háza névsorral; Amerikai Szamoa, Guam, az Északi-Mariana-szigetek és a Virgin-szigetek névsor nélkül. */
export function stateChambers(): StateChamber[] {
  return once('ch', () => {
    const c = P.ch, nm = txt(c.nm), sp = col(P.seat.p), np = P.par.length;
    return c.st.map((st, i) => {
      const seated = new Array<number>(np).fill(0); let vacant = 0;
      for (let s = c.s0[i]; s < c.s0[i] + c.n[i] && s < c.s0[i] + c.ns[i]; s++) { if (sp[s] < 0) vacant++; else seated[partyOf(P.seat.par[s])]++; }
      return { row: i, st, kind: c.k[i] as 'U' | 'L', unicameral: c.uni[i] === '1', name: nm[i], memberTitle: c.ti[i] < 0 ? '' : c.ttl[c.ti[i]], seats: c.n[i], nonVoting: c.nv[i], dist0: c.d0[i], nDist: c.nd[i],
        hasRoster: c.ns[i] > 0, vintage: c.vin[i] as Vintage, seated, vacant, elected: c.e27[i], electedVacant: c.e27v[i], electedStatus: c.e27s[i], electedAlt: c.alt[String(i)] ?? null,
        coalition: c.coal[String(i)] ?? null, electionIn2026: c.up[i], seatsUp2026: c.nu[i] };
    });
  });
}
/** Egy tagállam adott kamarájának sora; −1, ha nincs (egykamarás testületnél a `U` adja meg). */
export function stateChamberRow(st: number, kind: 'U' | 'L'): number {
  return stateChambers().findIndex((c) => c.st === st && c.kind === kind);
}
/** A körzetek helyszáma a körzetsorrendben (U: 1958 felsőházi, L: 4873 alsóházi körzet). */
export function districtMagnitudes(kind: 'U' | 'L'): Float64Array { return col(kind === 'U' ? P.mag.u : P.mag.l); }
/** A körzetsorrendben nem szereplő körzet. */
export interface ExtraDistrict {
  /** A kamara sora. */
  chamber: number;
  /** Fajta (lásd EXTRA_KIND_HU). */
  kind: ExtraKind;
  /** A körzet angol neve. */
  label: string;
  /** Helyek száma. */
  seats: number;
  /** A lebegő körzet megyéjének indexe; −1 = nincs. */
  county: number;
}
/** A körzetsorrenden kívüli körzetek: New Hampshire 39 lebegő körzete, a fővárosi és Puerto Ricó-i listás helyek, Maine törzsi képviselői. */
export function extraDistricts(): ExtraDistrict[] {
  return once('xd', () => {
    const x = P.xd, lab = txt(x.lab);
    return x.ch.map((chamber, i) => ({ chamber, kind: x.k[i] as ExtraKind, label: lab[i], seats: x.n[i], county: x.cty[i] }));
  });
}
/** Egy törvényhozási hely. */
export interface ChamberSeat {
  /** A körzet indexe a körzetsorrendben (U: felsőházi, L: alsóházi); −1 = körzetsorrenden kívüli körzet. */
  district: number;
  /** A körzetsorrenden kívüli körzet sorszáma az `extraDistricts()` listában; −1 = rendes körzet. */
  extra: number;
  /** A hely sorszáma a körzeten belül (1-től). */
  seatNo: number;
  /** A betöltő személy sorszáma; −1 = betöltetlen. */
  person: number;
  /** A hely pártja; −1 = betöltetlen. */
  party: number;
  /** Szavazati jogú hely-e. */
  voting: boolean;
  /** A hely betöltésének napja: a forrásokban nincs meg, ezért mindig −1 (nincs dokumentált adat). */
  since: number;
}
/** Egy kamara helyei a rögzített sorrendben: körzetsorrend, azon belül helyszám, a végén a körzetsorrenden kívüli körzetek. Névsor nélküli kamaránál üres. */
export function chamberSeats(chamber: number): ChamberSeat[] {
  return once('seats.' + chamber, () => {
    const c = P.ch, out: ChamberSeat[] = [];
    if (!c.ns[chamber]) return out;
    const mag = districtMagnitudes(c.k[chamber] as 'U' | 'L'), sp = col(P.seat.p), xd = extraDistricts();
    let s = c.s0[chamber];
    for (let d = c.d0[chamber]; d < c.d0[chamber] + c.nd[chamber]; d++) {
      for (let j = 1; j <= mag[d]; j++, s++) out.push({ district: d, extra: -1, seatNo: j, person: sp[s], party: partyOf(P.seat.par[s]), voting: true, since: -1 });
    }
    for (let x = c.x0[chamber]; x < c.x0[chamber] + c.nx[chamber]; x++) {
      for (let j = 1; j <= xd[x].seats; j++, s++) out.push({ district: -1, extra: x, seatNo: j, person: sp[s], party: partyOf(P.seat.par[s]), voting: xd[x].kind !== 't', since: -1 });
    }
    return out;
  });
}
/** Kamarai vezető. */
export interface ChamberLeader {
  /** A kamara sora. */
  chamber: number;
  /** Tisztség (lásd LEADER_HU). */
  role: LeaderRole;
  /** Személy sorszáma (a kamara névsorának tagja). */
  person: number;
  /** A tisztség kezdete (napsorszám); 2026-12-31 utáni nap = megválasztott, még hivatalba nem lépett vezető. */
  start: number;
  /** A kezdőnap pontossága. */
  startPrecision: DatePrecision;
  /**
   * A vezetői állítás kezdete megelőzi a 2026-11-03-i választást, a névsor viszont már a megválasztott tagoké (a vezetőt az előző
   * összetétel választotta, az állítás elavult lehet): 1 igen, 0 nem, −1 az állítás választás előtti és a névsor évjárata nem dönthető el.
   */
  predatesElection: -1 | 0 | 1;
  /** Névszabállyal (nem pontos névvel) egyeztetett sor-e. */
  byRule: boolean;
}
/** A dokumentált kamarai vezetők kamara szerint (csak ahol a Wikidata állítása a kamara névsorával egyeztethető). */
export function chamberLeaders(): ChamberLeader[] {
  return once('lead', () => {
    const l = P.lead;
    return l.ch.map((chamber, i) => ({ chamber, role: l.r[i] as LeaderRole, person: l.p[i], start: l.s[i], startPrecision: prec(l.sp[i]),
      predatesElection: l.pre[i] === '1' ? 1 : l.pre[i] === '0' ? 0 : -1, byRule: l.m[i] === 'r' }));
  });
}

// ---- bíróságok ---------------------------------------------------------------------------------------------------------

/** Tagállami legfelső fokú bíróság. */
export interface StateCourt {
  /** Tagállam indexe. */
  st: number;
  /** A bíróság angol neve. */
  name: string;
  /** Bírói helyek száma. */
  seats: number;
  /** Pártmegoszlás a kinevező kormányzó, illetve a bíró pártja szerint; null = a forrás nem közli. */
  balance: { d: number; r: number; ind: number; vacant: number } | null;
  /** Az elnök személysorszáma; −1 = nincs dokumentált név. */
  chief: number;
  /** Az elnök hivatalba lépésének éve; 0 = nincs adat. */
  chiefSince: number;
  /** Megbízott elnök-e. */
  chiefActing: boolean;
  /** A bírák kiválasztásának módja (lásd COURT_SELECTION_HU). */
  selection: string;
  /** A megbízatás hossza években; −1 = élethosszig. */
  termYears: number;
  /** Az első megbízatás után a korhatárig szól-e a megbízatás. */
  thenUntilRetirement: boolean;
  /** Kötelező nyugdíjkorhatár; 0 = nincs. */
  retirementAge: number;
}
/** Az 52 tagállami legfelső fokú bíróság (Oklahomában és Texasban külön polgári és büntető legfelső bíróság működik). */
export function stateCourts(): StateCourt[] {
  return once('ct', () => {
    const c = P.ct, nm = txt(c.nm);
    return c.st.map((st, i) => {
      const b = c.bd[i];
      return { st, name: nm[i], seats: c.n[i], balance: b ? { d: b[0], r: b[1], ind: b[2], vacant: b[3] } : null, chief: c.cj[i], chiefSince: c.cjy[i], chiefActing: c.cja[i] === '1',
        selection: c.sel[i], termYears: c.ty[i], thenUntilRetirement: c.tt[i] === '1', retirementAge: c.ra[i] };
    });
  });
}

// ---- városok és megyék -------------------------------------------------------------------------------------------------

/** Megnevezett utód egy város élén. */
export interface IncomingCityHead {
  /** Személy sorszáma. */
  person: number;
  /** A hivatalba lépés napja (napsorszám); −1 = nincs dokumentált nap. */
  start: number;
  /** Párt; −1 = nincs dokumentált párt. */
  party: number;
  /** Forrás: w Wikidata, i a település adatlapja, r kutatási jegyzet. */
  source: string;
}
/** Egy legalább 50 000 lakosú város vagy település vezetője. */
export interface CityHead {
  /** A település 7 jegyű népszámlálási azonosítója (tagállam FIPS + helykód, megyerésznél + megyerész-kód). */
  geoid: string;
  /** p bejegyzett hely, m megyerész (town, township). */
  unitKind: 'p' | 'm';
  /** Tagállam indexe. */
  st: number;
  /** A vezető személysorszáma; −1 = nincs dokumentált vezető. */
  person: number;
  /** Pártmegjelölés; −1 = nincs dokumentált megjelölés. A tisztség többnyire jogilag pártonkívüli. */
  party: number;
  /** A pártmegjelölés forrása (lásd CITY_SOURCE_HU). */
  partySource: string;
  /** A hivatalba lépés napja (napsorszám); −1 = nincs dokumentált nap. */
  start: number;
  /** A kezdőnap pontossága. */
  startPrecision: DatePrecision;
  /** A kezdőnap forrása (lásd CITY_SOURCE_HU). */
  startSource: string;
  /** A tisztség sorszáma (CITY_TITLE_HU, illetve `cityTitles()`); −1 = nincs adat. */
  title: number;
  /** Az önkormányzat formája (lásd FORM_HU). */
  form: string;
  /** Jogilag pártonkívüli-e a tisztség: 1 igen, 0 nem, −1 nincs dokumentált adat. */
  nonpartisan: -1 | 0 | 1;
  /** A következő választás éve; 0 = nincs dokumentált adat. */
  nextElection: number;
  /** Megjegyzés a következő választáshoz (lásd TERM_NOTE_HU). */
  nextNote: string;
  /** Megbízhatóság (lásd CONFIDENCE_HU). */
  confidence: Confidence;
  /** Ellentmondanak-e a források a vezető nevében (lásd CITY_CONFLICT_HU). A megbízhatósági betűtől független: `h` és `m` mellett is lehet megoldatlan. */
  conflict: CityConflict;
  /** A megnevezett utód, ha van. */
  incoming: IncomingCityHead | null;
}
/** A városi tisztségek angol megnevezései (a `CityHead.title` erre mutat; magyarul: CITY_TITLE_HU). */
export function cityTitles(): string[] { return P.city.ttl; }
/** A 982 város és település vezetői csökkenő 2025-ös népesség szerint. */
export function cityHeads(): CityHead[] {
  return once('city', () => {
    const c = P.city, g = col(c.g), p = col(c.p), s = col(c.s), ne = col(c.ne), out: CityHead[] = [];
    const inc = new Map<number, IncomingCityHead>();
    for (const [row, person, start, source, party] of c.inc) inc.set(row, { person, start, party, source });
    for (let i = 0; i < g.length; i++) {
      const geoid = String(g[i]).padStart(7, '0');
      out.push({ geoid, unitKind: c.kd[i] as 'p' | 'm', st: stateOfFips(geoid.slice(0, 2)), person: p[i], party: partyOf(c.par[i]), partySource: c.ps[i], start: s[i], startPrecision: prec(c.sp[i]),
        startSource: c.ss[i], title: c.t[i] === '-' ? -1 : +c.t[i], form: c.f[i], nonpartisan: c.nj[i] === '1' ? 1 : c.nj[i] === '0' ? 0 : -1, nextElection: ne[i], nextNote: c.nn[i],
        confidence: c.c[i] as Confidence, conflict: c.cn[i] as CityConflict, incoming: inc.get(i) ?? null });
    }
    return out;
  });
}
/** A tagállamok FIPS-kódjai a közös sorrendben (a városazonosítók első két jegye). */
const STATE_FIPS = ['01', '02', '04', '05', '06', '08', '09', '10', '11', '12', '13', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34',
  '35', '36', '37', '38', '39', '40', '41', '42', '44', '45', '46', '47', '48', '49', '50', '51', '53', '54', '55', '56', '60', '66', '69', '72', '78'];
function stateOfFips(fips: string): number { return STATE_FIPS.indexOf(fips); }
/** Az 50 legnagyobb város polgármesterlistájának egy sora. */
export interface Top50Mayor {
  /** Helyezés a listán (1…50). */
  rank: number;
  /** A város sora a `cityHeads()` listában. */
  city: number;
  /** A megnyert választások évei. */
  elections: { year: number; special: boolean; elevated: boolean }[];
  /** A következő választás évét a kutatási jegyzet frissítette-e a 2026-os eredmény alapján. */
  nextElectionUpdated: boolean;
}
/** Az 50 legnagyobb város polgármesterlistája a lista sorrendjében (pártmegoszlás: 41 D, 7 R, 2 független). */
export function top50Mayors(): Top50Mayor[] {
  return once('t50', () => P.t50.row.map((city, i) => ({
    rank: i + 1, city, nextElectionUpdated: P.t50.fix[i] === '1',
    elections: P.t50.el[i].split(' ').map((e) => ({ year: +e.slice(0, 4), special: e.endsWith('s'), elevated: e.endsWith('e') })),
  })));
}
/** Megyei vezető. */
export interface CountyHead {
  /** Megye indexe. */
  county: number;
  /** A megye szerepel-e a választott megyei vezetők táblájában (123 tisztség); ha nem, a vezetőt csak a megye adatlapja nevezi meg (lehet soros testületi elnök is). */
  executiveOffice: boolean;
  /** A választott megyei vezetői tisztség angol megnevezése; üres, ha nincs. */
  officeTitle: string;
  /** A megnevezett vezető adatlap szerinti angol címe; üres, ha nincs. */
  headTitle: string;
  /** Személy sorszáma; −1 = nincs dokumentált vezető. */
  person: number;
  /** Párt; −1 = nincs dokumentált párt. */
  party: number;
  /** A hivatalba lépés napja (napsorszám); −1 = nincs dokumentált nap. */
  start: number;
  /** Megbízhatóság (lásd CONFIDENCE_HU). */
  confidence: Confidence;
}
/** A megyei vezetők megye szerint: a 123 választott megyei vezetői tisztség (ahol van, a betöltővel) és a megyék adatlapján megnevezett további választott vezetők. */
export function countyHeads(): CountyHead[] {
  return once('cx', () => {
    const c = P.cx;
    return c.c.map((county, i) => ({ county, executiveOffice: c.x[i] === '1', officeTitle: c.t[i] < 0 ? '' : c.ttl[c.t[i]], headTitle: c.ht[i] < 0 ? '' : c.ttl[c.ht[i]], person: c.p[i],
      party: partyOf(c.par[i]), start: c.s[i], confidence: c.cf[i] as Confidence }));
  });
}
