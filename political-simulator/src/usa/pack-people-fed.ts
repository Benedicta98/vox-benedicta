/**
 * people-fed.json olvasója: a szövetségi szint valós személyei és dokumentált tisztségeik
 * (építő: tools/data/us/build-people-fed.mjs, leírás: tools/data/us/README-people-fed.md).
 *
 * Közös szabályok:
 *  - személyre a személytábla sorszáma (`row`) mutat; −1 = betöltetlen hely vagy nincs dokumentált személy;
 *  - minden nap napsorszám (1970-01-01 = 0, a játék naptárával azonos; 1970 előtt negatív); a hiányzó nap az olvasóban `null`;
 *  - tagállamra a közös sorrend indexe mutat (0…55, FIPS-sorrend), a postai kód az `usps` mezőben vagy a `fedStates()` listában van;
 *  - a pártkód a csomag saját kódja: D demokrata, R republikánus, I független, PPD, L, DR, W, F, N (lásd `fedParties()`);
 *  - a státusz `doc` (forrásból átvett érték), `est` (becslés vagy szabállyal származtatott érték) vagy `mixed` (soronként eltér);
 *    a harmadlagos forrásból (Wikipédia, Wikidata) vett érték `doc`, de a forrása soronként vagy táblánként jelölt.
 * Valós személyről csak név, születési év, nem, azonosító, párt, tisztség dátumokkal, bizottsági és vezetői poszt, dokumentált
 * csoporttagság és pontszám van a csomagban. Ami a forrásokban nincs meg, az itt sincs: a felület ilyenkor a
 * „nincs dokumentált adat” feliratot mutatja.
 * A visszafejtés az első használatkor történik (import idején nincs munka); az eredményeket a modul megjegyzi.
 */
import raw from '../../data/usa/people-fed.json' with { type: 'json' };
import type { IntCol, StrCol } from './pack.ts';
import { col, nameForms, txt } from './pack.ts';

// ---- a fájl nyers szerkezete ------------------------------------------------------------------------------------------

/** Forrásleírás a csomag fejlécében; `kind`: official (hivatalos), academic (tudományos vagy gondozott adatkészlet), tertiary (Wikipédia, Wikidata). */
export interface FedSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A csomag fejléce. */
export interface FedMeta {
  /** A szerkezet változatszáma. */
  v: number;
  /** A források lekérésének napja (ISO). */
  asOf: string;
  sources: FedSource[];
  /** A személysor forráskódja (`P.src`) → [az azonosság és a név forrása, a születési év és a nem forrása] (forrásazonosítók; '' = nincs ilyen adat). */
  psrc: [string, string][];
  /** Kötelező hivatkozások: `vv` a Voteview DW-NOMINATE pontszámaihoz (a pontszám mellett meg kell jeleníteni). */
  cite: { vv: string };
  /** Oszloponkénti státusz: doc, est vagy mixed. */
  status: Record<string, string>;
  /** Táblánkénti forrásazonosítók; ahol soronként változik, ott szöveg mondja meg, melyik oszlop hordozza. */
  src: Record<string, string | string[]>;
  /** Megjegyzések: a becslések szabályai, a forrás javított elírásai, a hiányok. */
  notes: string[];
}
/** Személytár: minden valós személy egy sor. */
export interface FedPersonTable {
  /** Közismert névalak (a forrásban rögzített Wikipédia-szócikkcím egyértelműsítő zárójel nélkül, annak híján a hivatalos névalak); dokumentált. */
  n: StrCol;
  /** Formális névalak (a kiadó teljes neve), csak ha lényegesen eltér a közismerttől; '' = nincs külön alak; dokumentált. */
  a: StrCol;
  /** Születési év (naptári év); 0 = nincs dokumentált év; dokumentált, a forrás a `src` kód szerint (az új tagoknál és a bíráknál harmadlagos). */
  b: IntCol;
  /** Nem: 0 férfi, 1 nő, 2 = a forrás nem közli; dokumentált. */
  x: IntCol;
  /** Bioguide-azonosító egész számként: betű (A = 1 … Z = 26) × 1 000 000 + sorszám; 0 = nincs; dokumentált. */
  g: IntCol;
  /** Wikidata-azonosító száma (a Q utáni rész); 0 = nincs; dokumentált. */
  w: IntCol;
  /** DW-NOMINATE 1. dimenzió × 1000 (−1000 … 1000; gazdasági bal–jobb); 9999 = nincs pontszám; becslés (Voteview). */
  d1: IntCol;
  /** DW-NOMINATE 2. dimenzió × 1000; 9999 = nincs pontszám; becslés (Voteview). */
  d2: IntCol;
  /**
   * Forráskód: 0 congress-legislators; 1 a Clerk megválasztott-listája + Wikidata; 2 Wikipédia + Wikidata; 3 executive.yaml;
   * 4 a Fehér Ház kormányoldala; 5 Legfelsőbb Bíróság + Wikipédia; 6 a Szenátus kabinetjelölési táblái; 7 a Wikipédia kormányoldala (harmadlagos);
   * 8–12 egy kabinetrangú poszt Wikipédia-oldala (harmadlagos; a történelmi kezdőnapok hét betöltője, a tábla végén; a nyolcadik 6 kódú, mert miniszterként már szerepelt).
   * A 4 és a 6–12 kódú személy csak kormánytagként (vagy jelöltként) szerepel: a 4, 6 és 7 kódúnak a születési éve és a neme, a 8–12 kódúnak a neme nincs dokumentálva.
   */
  src: IntCol;
}
/** Kongresszusi ciklusok 1993-tól (a 103. Kongresszustól), személy, majd kezdet szerint rendezve; dokumentált (congress-legislators). */
export interface FedTermTable {
  /** Személysor. */
  p: IntCol;
  /** Összevont kulcs: ((tagállam × 64 + körzet vagy osztály) × 2 + kamara) × 16 + párt; kamara: 0 Képviselőház, 1 Szenátus. */
  k: IntCol;
  /** A ciklus első napja (napsorszám). */
  s: IntCol;
  /** A ciklus hossza napban (a vég a ciklus utáni első nap). */
  u: IntCol;
}
/** Egy kamara helyei a 119. Kongresszusban, 2026-12-31-én. */
export interface FedSeatCols119 {
  /** Személysor; −1 = betöltetlen hely; dokumentált (Clerk, senate.gov). */
  p: IntCol;
  /** Párt (a `par` lista sorszáma); −1 = betöltetlen; dokumentált. */
  q: IntCol;
  /** Frakció pártja (a függetleneknél az, amelyikkel együtt ülnek); −1 = betöltetlen; dokumentált. */
  c: IntCol;
  /** A futó ciklus sorszáma a ciklustáblában; −1 = betöltetlen; dokumentált kapcsolat. */
  t: IntCol;
}
/** A Képviselőház helyei (szavazó és küldötti): a Clerk szolgálati táblázatának (2026-12-21) két oszlopával. */
export interface FedHouseCols119 extends FedSeatCols119 {
  /** A jelenlegi megszakítás nélküli képviselőházi szolgálat kezdete (napsorszám); 0 = betöltetlen hely; dokumentált (Clerk). */
  b: IntCol;
  /** A szolgálati ciklusok száma (darab, a megszakított szolgálat korábbi ciklusaival együtt); 0 = betöltetlen hely; dokumentált (Clerk). */
  n: IntCol;
}
/** A Szenátus helyei: tagállam szerint, azon belül osztály szerint rendezve. */
export interface FedSenCols119 extends FedSeatCols119 {
  /** Tagállam (a közös sorrend indexe); dokumentált. */
  st: IntCol;
  /** Osztály (1, 2 vagy 3); dokumentált (senate.gov). */
  cl: IntCol;
}
/** A 119. Kongresszus a `day` napon (2026-12-31). */
export interface FedC119 {
  day: number;
  /** A 435 szavazó hely a közös körzetsorrendben. */
  H: FedHouseCols119;
  /** A hat nem szavazó hely (DC, AS, GU, MP, PR, VI). */
  D: FedHouseCols119;
  S: FedSenCols119;
  /** Betöltetlen helyek: [hely (0…434 körzet, 435…440 küldötti hely), az előd személysora, a megüresedés napja]; dokumentált (Clerk). */
  vac: [number, number, number][];
  /**
   * Négyéves ciklusú hely (Puerto Rico képviselője): [hely (435 + a küldötti hely sorszáma), a ciklus első napja, a ciklus vége].
   * A négyéves ciklus ténye dokumentált (harmadlagos: kutatási jegyzet), a zárónap ebből számolt érték (becslés); a hely 2026-ban nem volt választáson.
   */
  long: [number, number, number][];
}
/** A 120. Kongresszus a megválasztás szerint; `day` az alakulás napja (2027-01-03). */
export interface FedC120 {
  day: number;
  /** Személysor és párt a közös körzetsorrendben; dokumentált (a Clerk nem hivatalos megválasztott-listája). */
  H: { p: IntCol; q: IntCol };
  D: { p: IntCol; q: IntCol };
  /** A Szenátus a 119. Kongresszus helysorrendjében: személy, párt, frakció; dokumentált, harmadlagos (Wikipédia). */
  S: { p: IntCol; q: IntCol; c: IntCol };
  /** Bejelentett időközi szenátusi választás: [a szenátusi hely sorszáma, nap]; dokumentált, harmadlagos. */
  sp: [number, number][];
}
/** Bizottsági tagság (119. Kongresszus); dokumentált (Clerk, senate.gov). */
export interface FedMemberCols {
  /** A bizottság sorszáma a `K` listában. */
  c: IntCol;
  /** Személysor. */
  p: IntCol;
  /** Oldal: 0 többség, 1 kisebbség, 2 hivatalból tag (nem számít a létszámba). */
  sd: IntCol;
  /** Rangsor az oldalon belül (1 = első); 0 = a forrás nem ad rangsort (Szenátus). */
  rk: IntCol;
}
/** Elnökök és alelnökök ciklusai 1789–2029; dokumentált (executive.yaml). */
export interface FedExecCols {
  /** Személysor. */
  p: IntCol;
  /** Tisztség: 0 elnök, 1 alelnök. */
  t: IntCol;
  /** Párt (a `par` lista sorszáma), a forrás besorolása szerint. */
  q: IntCol;
  /** A ciklus első napja. */
  s: IntCol;
  /** A ciklus vége (az utód első napja). */
  e: IntCol;
  /** A hivatalba kerülés módja: 0 választás, 1 utódlás, 2 kinevezés (25. alkotmánykiegészítés). */
  h: IntCol;
}
/** A Legfelsőbb Bíróság bírái 1789–2026, az eskü napja szerint; egy sor egy megbízatás (a főbíróvá előléptetett bíró két sor). */
export interface FedCourtCols {
  /** Személysor. */
  p: IntCol;
  /** Bírói hely: 0 főbíró, 1…10 társbírói helyek; becslés (a Szenátus „To Replace” oszlopának láncolása, nem hivatalos számozás). */
  seat: IntCol;
  /** A kinevező elnök személysora; dokumentált. */
  by: IntCol;
  /** A kinevező elnök pártja a jelölés napján (a `par` lista sorszáma); dokumentált (az elnöki ciklusokból). */
  bq: IntCol;
  /** A bírói eskü napja; dokumentált (supremecourt.gov). */
  o: IntCol;
  /** A szolgálat utolsó napja; 0 = hivatalban van; dokumentált. */
  e: IntCol;
  /** A jelölés napja; 0 = nincs adat; dokumentált (Szenátus). */
  nm: IntCol;
  /** A szenátusi megerősítés napja; 0 = nincs adat; dokumentált. */
  cf: IntCol;
  /** Igen szavazatok; −1 = nem név szerinti szavazás vagy nincs adat; dokumentált. */
  y: IntCol;
  /** Nem szavazatok; −1 = nem név szerinti szavazás vagy nincs adat; dokumentált. */
  n: IntCol;
  /** Az eskü napjának forrásjele a supremecourt.gov oldalán: 0 a Bíróság jegyzőkönyve, 1 (a) más bíróság jegyzőkönyve, 2 (b) más, kétségtelen forrás, 3 (c) kétséges forrás. */
  om: IntCol;
}
/**
 * A teljes fájl. A rövid táblák sima tömbök, elemeik sorrendje:
 *  - `par`: [kód, angol név, magyar név];
 *  - `TH`: [ciklus, mód (1 kinevezés, 2 időközi választás)]; `TC`: [ciklus, frakciópárt]; `TA`: [ciklus, kezdet, vég, párt, frakciópárt vagy −1] (pártváltás a cikluson belül);
 *  - `TP`: [a személy első itt szereplő ciklusa, a megszakítás nélküli szolgálat első napja 1993 előttről] (becslés: a teljes ciklustörténetből a 31 napos hézagszabállyal);
 *  - `CL`: [osztály, a 119. Kongresszusban futó ciklus lejáratának éve (doc), a következő rendes választás éve 2027-01-01-jén (est)];
 *  - `K`: [kód, kamara, fajta (0 állandó, 1 külön- vagy egyéb, 2 közös, 3 csoport), angol név, magyar név, többségi helyek, kisebbségi helyek,
 *          elnök, rangidős kisebbségi tag, alelnök vagy társelnök, a közös bizottság másik kamarai felének kódja];
 *  - `LT`: [kulcs, kamara, pártoldal, magyar megnevezés]; `L`: [kongresszus, poszt (LT sorszáma), személy, állapot, forrás];
 *  - `LHT`: [a forrás megnevezése, kulcs vagy '']; `LH`: [megnevezés (LHT sorszáma), személy, kezdet, vég (0 = nyitott), 1 ha a véget szabály adta];
 *  - `CA`: [kód, angol név, magyar név, pártoldal, létszám a 119. Kongresszusban, a 120.-ra bejelentett létszám (0 = nincs adat), közzétett taglista (1/0), a Wikipédia-változat száma];
 *  - `CP`: [kód, angol megnevezés, magyar megnevezés, hely az utódlási sorban a minisztériumok között (0 = nincs benne), 1 ha kabinetrangú, de nem minisztérium vezetője];
 *  - `CC`: [poszt, személy, állapot, a megerősítés napja, igen, nem, a hivatalba lépés napja, megbízottként ettől a naptól, a Fehér Ház megnevezése, a betöltő forrása, a megerősítés forrása];
 *  - `CE`: [kezdőnap, poszt, személy, a hivatalba lépés napja, a szenátusi megerősítés napja (0 = nincs dokumentálva vagy nem kell hozzá), forrás] (kabinetrangú betöltők, akiknek ez a posztja máshol nem szerepel);
 *  - `ADM`: [az elnök személysora, a kormányzat első napja]; `CH`: [kormányzat, poszt, személy, a bejelentés napja, a döntés napja, eredmény, igen, nem, a szavazás módja, lábjegyzetjel];
 *  - `PEND`: [nap, fajta, kulcs, tisztségkulcs, művelet, személy, állapot, megbízhatóság, forrás]; `REC`: [kör, hely, mező, az egyik forrás értéke, a másik forrás értéke].
 */
export interface FedPack {
  meta: FedMeta;
  /** Földrajzi kulcsok: a tagállamok postai kódja; a 435 körzet tagállama és száma (0 = egyetlen körzet); a hat küldötti hely tagállama; dokumentált. */
  geo: { st: string[]; h: { st: IntCol; n: IntCol }; d: number[] };
  par: [string, string, string][];
  P: FedPersonTable;
  /** Kongresszusonkénti Nokken–Poole-pontszám, 1. dimenzió: `n` személyenként a sorok száma, `c` a Kongresszus sorszáma (103–119), `v` pontszám × 1000; becslés (Voteview). */
  NP: { n: IntCol; c: IntCol; v: IntCol };
  T: FedTermTable;
  TH: [number, number][];
  TC: [number, number][];
  TA: [number, number, number, number, number][];
  TP: [number, number][];
  C119: FedC119;
  C120: FedC120;
  CL: [number, number, number][];
  K: [string, string, number, string, string, number, number, number, number, number, string][];
  KM: FedMemberCols;
  LT: [string, string, string, string][];
  L: [number, number, number, number, string][];
  LHT: [string, string][];
  LH: [number, number, number, number, number][];
  CA: [string, string, string, string, number, number, number, number][];
  /** Csoporttagság: a csoport sorszáma a `CA` listában és a személysor; dokumentált, harmadlagos (Wikipédia). */
  CM: { c: IntCol; p: IntCol };
  EX: FedExecCols;
  CP: [string, string, string, number, number][];
  CC: [number, number, number, number, number, number, number, number, string, string, string][];
  CE: [number, number, number, number, number, string][];
  ADM: [number, number][];
  CH: [number, number, number, number, number, number, number, number, number, string][];
  SC: FedCourtCols;
  PEND: [number, string, string, string, string, number, string, string, string][];
  /** A 119. és a 120. Kongresszus azon tagjai, akiknek nincs dokumentált születési évük (`b`), illetve nemük (`x`). */
  miss: { b: number[]; x: number[] };
  REC: [string, string, string, string, string][];
}

const F = raw as unknown as FedPack;

// ---- segédek --------------------------------------------------------------------------------------------------------

/** Napsorszám naptári napból (1970-01-01 = 0). */
function dayOf(y: number, m: number, d: number): number { return Math.round(Date.UTC(y, m - 1, d) / 86400000); }
/** A 0 jelzőérték helyett `null` (a csomag nap-oszlopaiban a 0 hiányt jelent; valódi adat egyik ilyen oszlopban sem esik 1970-01-01-re). */
function dayOrNull(v: number): number | null { return v === 0 ? null : v; }
function partyCode(i: number): string { return i < 0 ? '' : F.par[i][0]; }

/** A csomag fejléce: források, státuszok, megjegyzések. */
export function fedMeta(): FedMeta { return F.meta; }
/** A Voteview kötelező hivatkozása: a DW-NOMINATE pontszám mellett meg kell jeleníteni. */
export function fedVoteviewCitation(): string { return F.meta.cite.vv; }
/** A tagállamok és területek postai kódja a közös sorrendben (56 elem). */
export function fedStates(): readonly string[] { return F.geo.st; }

/** Egy párt: kód, a források angol megnevezése, magyar név (saját fordítás). */
export interface FedParty { code: string; en: string; hu: string }
let PARTIES: FedParty[] | null = null;
/** A csomagban előforduló pártok (a kongresszusi tagok, az elnökök és az alelnökök pártjai). */
export function fedParties(): readonly FedParty[] { return (PARTIES ??= F.par.map(([code, en, hu]) => ({ code, en, hu }))); }

// ---- személyek ------------------------------------------------------------------------------------------------------

/** Egy valós személy. */
export interface FedPerson {
  /** A személytábla sorszáma. */
  row: number;
  /** Közismert névalak; dokumentált. */
  name: string;
  /** Formális vagy más ismert névalak, ha lényegesen eltér; különben ''. */
  formal: string;
  /** Születési év; 0 = nincs dokumentált adat. */
  born: number;
  /** Nem: 0 férfi, 1 nő, 2 = a forrás nem közli. */
  sex: 0 | 1 | 2;
  /** Bioguide-azonosító (pl. S000033); '' = nincs. */
  bioguide: string;
  /** Wikidata-azonosító (pl. Q359442); '' = nincs. */
  wikidata: string;
  /** Forráskód (0…12), a `fedMeta().psrc` táblához; lásd `FedPersonTable.src`. */
  src: number;
}
let PEOPLE: FedPerson[] | null = null;
/** Minden személy, sorszám szerint. */
export function fedPeople(): readonly FedPerson[] {
  if (PEOPLE) return PEOPLE;
  const t = F.P, n = txt(t.n), a = txt(t.a), b = col(t.b), x = col(t.x), g = col(t.g), w = col(t.w), s = col(t.src), out: FedPerson[] = [];
  for (let i = 0; i < n.length; i++) {
    const gi = g[i];
    out.push({ row: i, name: n[i], formal: a[i], born: b[i], sex: x[i] as 0 | 1 | 2, src: s[i],
      bioguide: gi ? String.fromCharCode(64 + Math.floor(gi / 1e6)) + String(gi % 1e6).padStart(6, '0') : '', wikidata: w[i] ? 'Q' + w[i] : '' });
  }
  return (PEOPLE = out);
}
/** A személyek száma. */
export function fedPersonCount(): number { return F.P.n.n; }
/** Egy személy a sorszáma szerint. */
export function fedPerson(row: number): FedPerson { const p = fedPeople()[row]; if (!p) throw new Error('nincs ilyen személysor: ' + row); return p; }
let BY_BIO: Map<string, number> | null = null;
/** Személysor a bioguide-azonosító szerint; −1 = nincs a csomagban. */
export function fedRowByBioguide(id: string): number {
  if (!BY_BIO) { BY_BIO = new Map(); for (const p of fedPeople()) if (p.bioguide) BY_BIO.set(p.bioguide, p.row); }
  return BY_BIO.get(id) ?? -1;
}
/** A személy adatainak forrásazonosítói: az azonosság és a név, illetve a születési év és a nem forrása ('' = nincs ilyen adat). */
export function fedPersonSources(row: number): { identity: string; birth: string } { const s = F.meta.psrc[fedPerson(row).src]; return { identity: s[0], birth: s[1] }; }
/**
 * DW-NOMINATE [1. dimenzió, 2. dimenzió], −1 … 1; `null` = nincs pontszám (a 120. Kongresszus új tagjai, nem törvényhozók).
 * Becslés: a Voteview statisztikai skálázása a név szerinti szavazásokból; megjelenítéskor a `fedVoteviewCitation()` szövege kötelező.
 */
export function fedNominate(row: number): [number, number] | null {
  const a = col(F.P.d1)[row], b = col(F.P.d2)[row];
  return a === undefined || a === 9999 ? null : [a / 1000, b / 1000];
}
let NP_OFF: Int32Array | null = null;
/**
 * Kongresszusonkénti Nokken–Poole-pontszám (1. dimenzió, −1 … 1) 1993 óta, a Kongresszus sorszáma szerint növekvően; üres lista = nincs.
 * Becslés: a Voteview statisztikai skálázása; megjelenítéskor a `fedVoteviewCitation()` szövege kötelező.
 */
export function fedNokkenPoole(row: number): { congress: number; score: number }[] {
  const n = col(F.NP.n); if (!NP_OFF) { NP_OFF = new Int32Array(n.length + 1); for (let i = 0; i < n.length; i++) NP_OFF[i + 1] = NP_OFF[i] + n[i]; }
  const out: { congress: number; score: number }[] = [], c = col(F.NP.c), v = col(F.NP.v);
  for (let i = NP_OFF[row] ?? 0; i < (NP_OFF[row + 1] ?? 0); i++) out.push({ congress: c[i], score: v[i] / 1000 });
  return out;
}
/** A 119. és a 120. Kongresszus tagjai közül azok sorszáma, akiknek nincs dokumentált születési évük, illetve nemük. */
export function fedMissing(): { born: readonly number[]; sex: readonly number[] } { return { born: F.miss.b, sex: F.miss.x }; }

// ---- kongresszusi ciklusok 1993-tól -----------------------------------------------------------------------------------

/** Pártállás egy cikluson belüli szakaszban (pártváltás); dokumentált. */
export interface FedPartySpan { start: number; end: number; party: string; caucus: string }
/** Egy kongresszusi ciklus; dokumentált (congress-legislators). */
export interface FedTerm {
  /** A ciklus sorszáma a ciklustáblában. */
  i: number;
  /** Személysor. */
  row: number;
  /** Kamara: H Képviselőház (a küldöttekkel), S Szenátus. */
  ch: 'H' | 'S';
  /** Tagállam (a közös sorrend indexe). */
  st: number;
  /** Képviselőnél a körzet száma (0 = egyetlen körzet vagy küldötti hely), szenátornál az osztály (1…3). */
  n: number;
  /** Pártkód a ciklus végén. */
  party: string;
  /** A frakció pártkódja (a függetleneknél az, amelyikkel együtt ülnek; különben a párt). */
  caucus: string;
  /** A ciklus első napja. */
  start: number;
  /** A ciklus vége: az első nap, amelyen már nem tag. */
  end: number;
  /** A mandátum eredete: 1 kinevezés, 2 időközi választás, 0 = a forrás nem jelöli (jellemzően rendes választás; a képviselőházi időközi választásokat a forrás nem jelöli). */
  how: 0 | 1 | 2;
  /** Pártváltás a cikluson belül, időrendben; üres, ha nem volt. */
  spans: FedPartySpan[];
}
let TERMS: FedTerm[] | null = null, TERMS_OF: Map<number, FedTerm[]> | null = null;
/** Minden ciklus 1993-tól, személy, majd kezdet szerint rendezve. */
export function fedAllTerms(): readonly FedTerm[] {
  if (TERMS) return TERMS;
  const p = col(F.T.p), k = col(F.T.k), s = col(F.T.s), u = col(F.T.u), how = new Map(F.TH), cau = new Map(F.TC), out: FedTerm[] = [];
  for (let i = 0; i < p.length; i++) {
    const kk = k[i], q = kk % 16, ch = Math.floor(kk / 16) % 2, sd = Math.floor(kk / 32), c = cau.get(i);
    out.push({ i, row: p[i], ch: ch ? 'S' : 'H', st: Math.floor(sd / 64), n: sd % 64, party: partyCode(q), caucus: partyCode(c ?? q), start: s[i], end: s[i] + u[i], how: (how.get(i) ?? 0) as 0 | 1 | 2, spans: [] });
  }
  for (const [t, a, b, q, c] of F.TA) out[t].spans.push({ start: a, end: b, party: partyCode(q), caucus: partyCode(c < 0 ? q : c) });
  const by = new Map<number, FedTerm[]>();
  for (const t of out) { const l = by.get(t.row); if (l) l.push(t); else by.set(t.row, [t]); }
  TERMS_OF = by;
  return (TERMS = out);
}
/** Egy személy kongresszusi ciklusai 1993-tól, időrendben (üres, ha nem volt tag). */
export function fedTerms(row: number): readonly FedTerm[] { fedAllTerms(); return TERMS_OF!.get(row) ?? []; }
/** A ciklus pártja és frakciója az adott napon (a cikluson belüli pártváltásokkal). */
export function fedTermParty(t: FedTerm, day: number): { party: string; caucus: string } {
  for (const s of t.spans) if (s.start <= day && day < s.end) return { party: s.party, caucus: s.caucus };
  return { party: t.party, caucus: t.caucus };
}
let PRE: Map<number, number> | null = null;
/**
 * A megszakítás nélküli szolgálat kezdete ugyanabban a kamarában és tagállamban: az egymást legfeljebb 31 nap hézaggal követő ciklusok
 * láncának első napja (a kongresszusok közti néhány napos hézag a forrás rögzítési sajátossága; a valódi megszakítások 217 napnál kezdődnek).
 * Az 1993 előtt kezdődött szolgálatnál a lánc elejét a csomag `TP` táblája adja (a teljes ciklustörténetből számolva). Becslés (szabály).
 * A forrás a ciklust az alakuló ülés, illetve az eskü napjától rögzíti, néhány régi, ciklus közben kezdődött mandátumnál pedig a Kongresszus
 * első napjától (a `fedReconciliation` három ilyen sort hoz); a képviselői helyek `since` mezője ezért a Clerk dokumentált értékét adja.
 */
export function fedServiceStart(t: FedTerm): number {
  const l = fedTerms(t.row); let cur = t;
  for (let i = l.indexOf(t) - 1; i >= 0; i--) { const pv = l[i]; if (pv.ch === cur.ch && pv.st === cur.st && cur.start - pv.end <= 31) cur = pv; else break; }
  return (PRE ??= new Map(F.TP)).get(cur.i) ?? cur.start;
}
/**
 * A Kongresszus névsora egy tetszőleges napon 1993-01-03 óta, a ciklusokból (a történelmi kezdőévekhez): minden ciklus, amely a napon fut.
 * A körzetszám az akkori körzetbeosztás szerinti; a betöltetlen helyek nem szerepelnek. Dokumentált.
 */
export function fedSeatsOn(day: number): FedTerm[] { return fedAllTerms().filter((t) => t.start <= day && day < t.end); }

// ---- a 119. és a 120. Kongresszus helyei -------------------------------------------------------------------------------

/** Egy képviselőházi, küldötti vagy szenátusi hely. */
export interface FedSeat {
  /** Tisztségkulcs: `H:<ST>-<n>` szavazó hely, `D:<ST>` küldötti hely, `S:<ST>-<osztály>` szenátusi hely. */
  key: string;
  /** H szavazó képviselői hely, D nem szavazó küldötti hely, S szenátusi hely. */
  ch: 'H' | 'D' | 'S';
  /** Tagállam (a közös sorrend indexe) és postai kódja. */
  st: number;
  usps: string;
  /** Körzetszám (0 = egyetlen körzet vagy küldötti hely), szenátusi helynél az osztály. */
  n: number;
  /** Személysor; −1 = betöltetlen. */
  row: number;
  /** Pártkód; '' = betöltetlen. Dokumentált. */
  party: string;
  /** A frakció pártkódja; '' = betöltetlen. Dokumentált. */
  caucus: string;
  /**
   * A jelenlegi megszakítás nélküli szolgálat kezdete a kamarában (napsorszám); `null` = betöltetlen.
   * Képviselői és küldötti helynél dokumentált: a Clerk szolgálati táblázatának értéke (a rendes ciklust január 3-tól, az időközi
   * választáson nyert mandátumot a választás napjától számítja); a 120. Kongresszus tábláján a 2026-12-31-én is tag képviselőknél ugyanez,
   * az új tagoknál az alakulás napja. Szenátusi helynél becslés: a cikluslánc első napja (`fedServiceStart`).
   */
  since: number | null;
  /**
   * A képviselőházi szolgálati ciklusok száma (darab) a Clerk 2026-12-21-i szolgálati táblázata szerint, a megszakított szolgálat korábbi
   * ciklusaival együtt; dokumentált. 0 = nincs dokumentálva (szenátusi hely, betöltetlen hely, a 120. Kongresszus táblája).
   */
  termCount: number;
  /** A futó ciklus első napja; `null` = betöltetlen. Dokumentált; a 120. Kongresszus új ciklusainál az alakulás napja. */
  termStart: number | null;
  /**
   * A futó ciklus vége; `null` = betöltetlen. Dokumentált; a 120. Kongresszus új ciklusainál szabály (január 3.), becslés.
   * Puerto Rico képviselőjének ciklusa négyéves (2025-01-03 → 2029-01-03): a hely mindkét Kongresszus tábláján ezt a ciklust mutatja,
   * a ciklustábla (`fedTerms`) viszont a forrás kongresszusonkénti rekordját (2027-01-03-ig).
   */
  termEnd: number | null;
  /** A futó mandátum eredete: 1 kinevezés, 2 időközi választás, 0 = a forrás nem jelöli (lásd `FedTerm.how`). */
  how: 0 | 1 | 2;
}
/** Szenátusi hely. */
export interface FedSenSeat extends FedSeat {
  /** Osztály; dokumentált (senate.gov). */
  cls: 1 | 2 | 3;
  /** A hely ciklusának lejárati éve (január 3.); a 119. Kongresszusnál dokumentált, a 120.-nál az osztályból számolt. */
  expires: number;
  /** A következő rendes választás éve a helyen; becslés (az osztályból számolt). */
  next: number;
  /** Bejelentett időközi választás napja a helyen; `null` = nincs dokumentálva. Csak a 120. Kongresszus tábláján (harmadlagos forrás). */
  special: number | null;
}
/** Betöltetlen hely a 119. Kongresszusban; dokumentált (Clerk). */
export interface FedVacancy { key: string; prevRow: number; vacated: number }

interface SeatSets { H: FedSeat[]; D: FedSeat[]; S: FedSenSeat[] }
const SEATS: { [c: number]: SeatSets | undefined } = {};
function emptySeat(key: string, ch: 'H' | 'D' | 'S', st: number, n: number): FedSeat {
  return { key, ch, st, usps: F.geo.st[st], n, row: -1, party: '', caucus: '', since: null, termCount: 0, termStart: null, termEnd: null, how: 0 };
}
function buildSeats(congress: 119 | 120): SeatSets {
  const all = fedAllTerms(), g = F.geo, hst = col(g.h.st), hn = col(g.h.n), cl = F.CL, c119 = F.C119, c120 = F.C120;
  const open = congress === 120 ? c120.day : c119.day;
  /** a 120. Kongresszusban a személy már futó (vagy az alakulás napján záruló) ciklusa ugyanabban a kamarában és tagállamban */
  const prior = (row: number, ch: 'H' | 'S', st: number): FedTerm | undefined => fedTerms(row).filter((t) => t.ch === ch && t.st === st && t.end >= open - 31 && t.start <= open).at(-1);
  const fill = (s: FedSeat, row: number, q: number, c: number, ti: number, newEnd: number): void => {
    if (row < 0) return;
    s.row = row; s.party = partyCode(q); s.caucus = partyCode(c);
    if (congress === 119) { const t = all[ti]; if (t) { s.termStart = t.start; s.termEnd = t.end; s.how = t.how; s.since = fedServiceStart(t); } return; }
    const pv = prior(row, s.ch === 'S' ? 'S' : 'H', s.st);
    if (pv && pv.end > open) { s.termStart = pv.start; s.termEnd = pv.end; s.how = pv.how; s.since = fedServiceStart(pv); }
    else { s.termStart = open; s.termEnd = newEnd; s.since = pv ? fedServiceStart(pv) : open; }
  };
  const hEnd = dayOf(2029, 1, 3);
  const src = congress === 119 ? c119 : c120;
  /** a Clerk szolgálati táblázata: a 2026-12-31-én betöltött képviselői és küldötti helyek személye → [tagállam, a szolgálat kezdete, ciklusszám] */
  const svc = new Map<number, [number, number, number]>();
  { const p = [col(c119.H.p), col(c119.D.p)], b = [col(c119.H.b), col(c119.D.b)], n = [col(c119.H.n), col(c119.D.n)];
    for (let k = 0; k < 2; k++) for (let i = 0; i < p[k].length; i++) if (p[k][i] >= 0 && b[k][i] > 0) svc.set(p[k][i], [k ? g.d[i] : hst[i], b[k][i], n[k][i]]); }
  const official = (s: FedSeat): void => {
    const v = s.ch === 'S' ? undefined : svc.get(s.row); if (!v || v[0] !== s.st) return;
    s.since = v[1]; if (congress === 119) s.termCount = v[2];
  };
  const hp = col(src.H.p), hq = col(src.H.q), dp = col(src.D.p), dq = col(src.D.q), sp = col(src.S.p), sq = col(src.S.q), sc = col(src.S.c);
  const hc = congress === 119 ? col(c119.H.c) : hq, dc = congress === 119 ? col(c119.D.c) : dq;
  const ht = congress === 119 ? col(c119.H.t) : null, dt = congress === 119 ? col(c119.D.t) : null, stt = congress === 119 ? col(c119.S.t) : null;
  const H: FedSeat[] = [], D: FedSeat[] = [], S: FedSenSeat[] = [];
  for (let i = 0; i < hp.length; i++) { const s = emptySeat(`H:${g.st[hst[i]]}-${hn[i]}`, 'H', hst[i], hn[i]); fill(s, hp[i], hq[i], hc[i], ht ? ht[i] : -1, hEnd); official(s); H.push(s); }
  for (let i = 0; i < dp.length; i++) { const s = emptySeat(`D:${g.st[g.d[i]]}`, 'D', g.d[i], 0); fill(s, dp[i], dq[i], dc[i], dt ? dt[i] : -1, hEnd); official(s); D.push(s); }
  // a négyéves ciklusú hely (Puerto Rico) futó ciklusa mindkét Kongresszusban ugyanaz, ha ugyanaz a személy ül ott
  const holder119 = col(c119.D.p);
  for (const [i, a, b] of c119.long) { const s = D[i - 435]; if (s && s.row >= 0 && s.row === holder119[i - 435]) { s.termStart = a; s.termEnd = b; } }
  const sst = col(c119.S.st), scl = col(c119.S.cl), special = new Map(congress === 120 ? c120.sp : []);
  for (let i = 0; i < sp.length; i++) {
    const k = scl[i] as 1 | 2 | 3, row = cl.find((r) => r[0] === k)!, next = row[2], expires = congress === 119 ? row[1] : next + 1;
    const s: FedSenSeat = { ...emptySeat(`S:${g.st[sst[i]]}-${k}`, 'S', sst[i], k), cls: k, expires, next, special: special.get(i) ?? null };
    fill(s, sp[i], sq[i], sc[i], stt ? stt[i] : -1, dayOf(expires, 1, 3)); S.push(s);
  }
  return { H, D, S };
}
function seats(congress: 119 | 120): SeatSets { return (SEATS[congress] ??= buildSeats(congress)); }
/** A Képviselőház 435 szavazó helye a közös körzetsorrendben: 119 = a 2026-12-31-i állapot (négy betöltetlen hellyel), 120 = a megválasztott névsor. */
export function fedHouse(congress: 119 | 120): readonly FedSeat[] { return seats(congress).H; }
/** A hat nem szavazó hely (DC, AS, GU, MP, PR, VI) a közös sorrendben. */
export function fedDelegates(congress: 119 | 120): readonly FedSeat[] { return seats(congress).D; }
/**
 * A Szenátus 100 helye tagállam, azon belül osztály szerint. 119 = a 2026-12-31-i állapot (senate.gov, dokumentált);
 * 120 = az alakuláskor (2027-01-03) várt névsor a Wikipédia szerint (dokumentált, harmadlagos); a bejelentett változások a `fedPending()` sorai.
 */
export function fedSenate(congress: 119 | 120): readonly FedSenSeat[] { return seats(congress).S; }
/** A 119. Kongresszus napja (2026-12-31), illetve a 120. alakulásának napja (2027-01-03). */
export function fedCongressDay(congress: 119 | 120): number { return congress === 119 ? F.C119.day : F.C120.day; }
/** A 119. Kongresszus betöltetlen helyei 2026-12-31-én: az előd és a megüresedés napja; dokumentált (Clerk). Az ok nincs a csomagban. */
export function fedVacancies(): FedVacancy[] {
  const s = seats(119);
  return F.C119.vac.map(([i, prevRow, vacated]) => ({ key: i < 435 ? s.H[i].key : s.D[i - 435].key, prevRow, vacated }));
}
/** A megadott Kongresszus tagjainak személysorai (képviselők, küldöttek, szenátorok); a 119.-nél ez a „jelenlegi tag” jelző. */
export function fedMembers(congress: 119 | 120): Set<number> {
  const s = seats(congress), out = new Set<number>();
  for (const l of [s.H, s.D, s.S]) for (const x of l) if (x.row >= 0) out.add(x.row);
  return out;
}
/** Bejelentett időközi szenátusi választások: tisztségkulcs és nap; dokumentált, harmadlagos (a hely megüresedése maga is csak bejelentett). */
export function fedSpecialElections(): { key: string; day: number }[] { const s = seats(120).S; return F.C120.sp.map(([i, day]) => ({ key: s[i].key, day })); }

// ---- bizottságok ------------------------------------------------------------------------------------------------------

/** Bizottsági tag. */
export interface FedCommitteeMember {
  row: number;
  /** 0 többség, 1 kisebbség, 2 hivatalból tag (nem számít a létszámba). */
  side: 0 | 1 | 2;
  /** Rangsor az oldalon belül (1 = első); 0 = a forrás nem ad rangsort (Szenátus). */
  rank: number;
}
/** Egy bizottság a 119. Kongresszusban; a közös bizottságok kamaránként külön sorban szerepelnek (`pair` a másik fél kódja). */
export interface FedCommittee {
  /** A kiadó kódja (pl. AP00, SSFI00). */
  code: string;
  ch: 'H' | 'S';
  /** 0 állandó, 1 külön- vagy egyéb, 2 közös, 3 csoport (caucus). */
  type: 0 | 1 | 2 | 3;
  /** Angol név; dokumentált. */
  en: string;
  /** Magyar név; saját fordítás. */
  hu: string;
  /** Többségi és kisebbségi helyek: a Képviselőházban a Clerk hivatalos aránya (dokumentált; közös bizottságnál 0), a Szenátusban a tagokból számolt (becslés). */
  maj: number;
  min: number;
  /** Az elnök személysora; −1 = nincs ebben a kamarában. Dokumentált. */
  chair: number;
  /** A rangidős kisebbségi tag; −1 = nincs. A Szenátusban dokumentált, a Képviselőházban a kisebbségi lista első helye (becslés). */
  ranking: number;
  /** Alelnök vagy társelnök; −1 = nincs. Dokumentált. */
  vice: number;
  /** Közös bizottságnál a másik kamarai fél kódja; különben ''. */
  pair: string;
  members: FedCommitteeMember[];
}
let COMMITTEES: FedCommittee[] | null = null;
/** A 119. Kongresszus bizottságai (27 képviselőházi és 27 szenátusi sor) a tagokkal; albizottság nincs a csomagban. */
export function fedCommittees(): readonly FedCommittee[] {
  if (COMMITTEES) return COMMITTEES;
  const out: FedCommittee[] = F.K.map(([code, ch, type, en, hu, maj, min, chair, ranking, vice, pair]) => ({ code, ch: ch as 'H' | 'S', type: type as 0 | 1 | 2 | 3, en, hu, maj, min, chair, ranking, vice, pair, members: [] }));
  const c = col(F.KM.c), p = col(F.KM.p), sd = col(F.KM.sd), rk = col(F.KM.rk);
  for (let i = 0; i < c.length; i++) out[c[i]].members.push({ row: p[i], side: sd[i] as 0 | 1 | 2, rank: rk[i] });
  return (COMMITTEES = out);
}
/** Egy személy bizottsági kódjai a 119. Kongresszusban. */
export function fedCommitteesOf(row: number): string[] { return fedCommittees().filter((k) => k.members.some((m) => m.row === row)).map((k) => k.code); }

// ---- vezetői posztok --------------------------------------------------------------------------------------------------

/** Vezetői poszt. A motor kulcsai: spk, hmaj, hmin, hwh, smaj, smin, swh, ppt; a csomag saját kulcsai: pos (a Szenátus elnöke), hmwh, smwh és a pártposztok. */
export interface FedLeadPost { key: string; ch: 'H' | 'S'; /** Pártposztnál D vagy R, kamarai posztnál ''. */ side: string; /** Magyar megnevezés (saját fordítás). */ hu: string }
/** Egy vezetői poszt betöltője. */
export interface FedLeader extends FedLeadPost {
  congress: 119 | 120;
  row: number;
  /**
   * 0 hivatalban van (a kamara hivatalos névsora; a 120.-nál az alelnök mint a Szenátus elnöke);
   * 1 a frakció megválasztotta a 120. Kongresszusra (a kutatási jegyzet szerint független hírforrás is közli);
   * 2 bejelentett jelölt, a kamara 2027-01-03-án szavaz (a kimenetel nem dokumentált);
   * 3 megnevezve a Wikipédia tábláján, a megválasztás módja nem dokumentált.
   */
  status: 0 | 1 | 2 | 3;
  /** Forrásazonosító (clerk, senate, wp120, research). */
  src: string;
}
let LEADERS: FedLeader[] | null = null;
/** A vezetői posztok jegyzéke. */
export function fedLeadPosts(): FedLeadPost[] { return F.LT.map(([key, ch, side, hu]) => ({ key, ch: ch as 'H' | 'S', side, hu })); }
/**
 * Vezetői posztok betöltői: a 119. Kongresszusban hivatalban lévők (dokumentált) és a 120. Kongresszusra bejelentettek (harmadlagos, állapottal).
 * A 120. Kongresszus házelnökét és ideiglenes szenátusi elnökét 2027-01-03-án választják: a házelnöki poszton csak jelöltek állnak (állapot 2),
 * az ideiglenes elnöknek nincs dokumentált jelöltje (nincs sora).
 */
export function fedLeadership(congress?: 119 | 120): FedLeader[] {
  LEADERS ??= F.L.map(([cg, pi, row, status, src]) => { const [key, ch, side, hu] = F.LT[pi]; return { congress: cg as 119 | 120, key, ch: ch as 'H' | 'S', side, hu, row, status: status as 0 | 1 | 2 | 3, src }; });
  return congress ? LEADERS.filter((l) => l.congress === congress) : LEADERS.slice();
}
/** Egy poszt betöltőinek sorai a megadott Kongresszusban (a jelöltek és a megnevezettek nélkül: csak a 0 és 1 állapot); üres, ha nincs dokumentálva. */
export function fedLeaderRows(congress: 119 | 120, key: string): number[] { return fedLeadership(congress).filter((l) => l.key === key && l.status <= 1).map((l) => l.row); }
/** Korábbi vezetői megbízatás a congress-legislators szerint. Hiányos: a Szenátus vezetői 2007-től, a Képviselőházéi 2011-től, a pártposztok többnyire 2019-től. */
export interface FedLeadSpell {
  /** A forrás megnevezése (angol). */
  title: string;
  /** Vezetői kulcs, ha a megnevezés egyértelműen megfeleltethető; különben ''. */
  key: string;
  row: number;
  start: number;
  /** A megbízatás vége; `null` = a forrás letöltésekor (2026-12-30) betöltött poszt. */
  end: number | null;
  /** Igaz, ha a véget szabály adta (a személy utolsó ciklusának vége abban a kamarában); becslés. */
  endEst: boolean;
}
let SPELLS: FedLeadSpell[] | null = null;
/** A korábbi vezetői megbízatások időrendben; dokumentált, hiányos. */
export function fedLeadershipHistory(): readonly FedLeadSpell[] {
  return (SPELLS ??= F.LH.map(([ti, row, start, end, est]) => ({ title: F.LHT[ti][0], key: F.LHT[ti][1], row, start, end: dayOrNull(end), endEst: est === 1 })));
}
/**
 * Egy poszt betöltője egy korábbi napon a `fedLeadershipHistory()` sorai szerint; −1 = nincs dokumentált adat (a forrás hiányos).
 * Több egyidejű sor közül a legkésőbb kezdődő, azonos kezdetnél a hamarabb végződő érvényes (a forrás átfedő sorai miatt).
 * A nyitott sorok a 120. Kongresszus alakulásáig érvényesek.
 */
export function fedLeaderOn(key: string, day: number): number {
  let best: FedLeadSpell | null = null;
  for (const s of fedLeadershipHistory()) {
    if (s.key !== key || s.start > day || day >= (s.end ?? F.C120.day)) continue;
    if (!best || s.start > best.start || (s.start === best.start && (s.end ?? Infinity) < (best.end ?? Infinity))) best = s;
  }
  return best ? best.row : -1;
}

// ---- csoportok (caucusok) ----------------------------------------------------------------------------------------------

/** Egy képviselőházi csoport és dokumentált tagjai. Harmadlagos forrás (a csoport Wikipédia-oldalának taglistája). */
export interface FedCaucus {
  code: string;
  en: string;
  /** Magyar név (saját fordítás). */
  hu: string;
  /** D, R vagy '' (kétpárti). */
  side: string;
  /** Létszám a 119. Kongresszusban a Wikipédia szerint (szavazó tagok). */
  n119: number;
  /** A 120. Kongresszusra bejelentett létszám; 0 = nincs dokumentált adat. */
  n120: number;
  /** Igaz, ha a csoport maga közzéteszi a taglistáját; hamis: sajtóból összeállított lista (RSC, HFC, RGG). */
  listPublic: boolean;
  /** A felhasznált Wikipédia-változat száma. */
  rev: number;
  /** A listán szereplő személyek sorai: alapvetően a 119. Kongresszus tagsága (időközben távozott tag is lehet köztük); a BDC és a HFC listáján a 120. Kongresszus megválasztott új tagjai is szerepelnek. */
  members: number[];
}
let CAUCUSES: FedCaucus[] | null = null;
/** A hét csoport, amelyről tagonkénti adat van: CPC, NDC, BDC, RSC, HFC, RGG, PSC. A 120. Kongresszusra egyik sem tett közzé névsort. */
export function fedCaucuses(): readonly FedCaucus[] {
  if (CAUCUSES) return CAUCUSES;
  const out: FedCaucus[] = F.CA.map(([code, en, hu, side, n119, n120, pub, rev]) => ({ code, en, hu, side, n119, n120, listPublic: pub === 1, rev, members: [] }));
  const c = col(F.CM.c), p = col(F.CM.p);
  for (let i = 0; i < c.length; i++) out[c[i]].members.push(p[i]);
  return (CAUCUSES = out);
}
/** Egy személy dokumentált csoporttagságai (kódok). */
export function fedCaucusesOf(row: number): string[] { return fedCaucuses().filter((c) => c.members.includes(row)).map((c) => c.code); }

// ---- elnökök és alelnökök ---------------------------------------------------------------------------------------------

/** Elnöki vagy alelnöki ciklus; dokumentált (executive.yaml). */
export interface FedExecTerm {
  row: number;
  office: 'P' | 'VP';
  /** Pártkód a forrás besorolása szerint. */
  party: string;
  start: number;
  /** A ciklus vége (az utód első napja); a futó ciklusnál 2029-01-20. */
  end: number;
  /** A hivatalba kerülés módja: el választás, succ utódlás, app kinevezés. */
  how: 'el' | 'succ' | 'app';
}
let EXEC: FedExecTerm[] | null = null;
/** Az elnökök (69 ciklus) és az alelnökök (62 ciklus) 1789-től 2029-ig, tisztség, majd kezdet szerint. */
export function fedExecTerms(): readonly FedExecTerm[] {
  if (EXEC) return EXEC;
  const e = F.EX, p = col(e.p), t = col(e.t), q = col(e.q), s = col(e.s), en = col(e.e), h = col(e.h), out: FedExecTerm[] = [];
  for (let i = 0; i < p.length; i++) out.push({ row: p[i], office: t[i] ? 'VP' : 'P', party: partyCode(q[i]), start: s[i], end: en[i], how: (['el', 'succ', 'app'] as const)[h[i]] });
  return (EXEC = out);
}
/** Az elnök ciklusa az adott napon; `null` 1789-04-30 előtt és 2029-01-20-tól. */
export function fedPresidentOn(day: number): FedExecTerm | null { return fedExecTerms().find((x) => x.office === 'P' && x.start <= day && day < x.end) ?? null; }
/** Az alelnök ciklusa az adott napon; `null`, ha a tisztség betöltetlen volt. */
export function fedVicePresidentOn(day: number): FedExecTerm | null { return fedExecTerms().find((x) => x.office === 'VP' && x.start <= day && day < x.end) ?? null; }

// ---- kormány ----------------------------------------------------------------------------------------------------------

/** Kormányposzt. */
export interface FedCabPost {
  /** Kód: DOS, TREAS, DOD, DOJ, DOI, USDA, DOC, DOL, HHS, HUD, DOT, DOE, ED, VA, DHS; kabinetrangú: WHCOS, EPA, OMB, DNI, CIA, USTR, SBA. */
  code: string;
  /** A törvény szerinti angol megnevezés. */
  en: string;
  /** Magyar megnevezés (saját fordítás). */
  hu: string;
  /** Hely a törvényes utódlási sorban a minisztériumok között (1…15); 0 = nincs benne. */
  rank: number;
  /** Igaz, ha kabinetrangú poszt, de nem minisztérium vezetője. */
  cabinetRank: boolean;
}
/** A kormány egy tagja 2026-12-31-én. */
export interface FedCabSeat {
  post: FedCabPost;
  row: number;
  /** A motor állapotkódja: mindenki teljes jogú betöltő (2026 decemberében nincs megbízott minisztériumvezető). */
  stt: 'conf';
  /** 0 a Szenátus megerősítette (dokumentált nappal); 1 hivatalban van, a megerősítés napja nincs a forrásokban; 2 szenátusi megerősítés nélkül betölthető poszt. */
  basis: 0 | 1 | 2;
  /** A szenátusi megerősítés napja; `null` = nincs dokumentált adat. A minisztereknél hivatalos (Szenátus), a hírszerzési igazgatónál harmadlagos. */
  confirmed: number | null;
  /** A megerősítő szavazás igen és nem szavazatai; −1 = nincs adat. */
  yeas: number;
  nays: number;
  /** A hivatalba lépés (eskü) napja a Wikipédia szerint; `null` = nincs adat. Harmadlagos. */
  tookOffice: number | null;
  /** Megbízottként ettől a naptól vezette a tárcát a megerősítése előtt; `null` = nem volt megbízott. Harmadlagos. */
  actingFrom: number | null;
  /** A Fehér Ház oldalán használt megnevezés, ha eltér a törvény szerintitől (pl. Secretary of War); különben ''. */
  whTitle: string;
  /** Mióta tölti be a posztot: a hivatalba lépés napja, annak híján a megerősítés napja. */
  since: number | null;
  /** A betöltő személyének és a megerősítés napjának forrásazonosítója ('' = nincs megerősítési nap). */
  src: string;
  confSrc: string;
}
/** Egy sor a Szenátus kabinetjelölési tábláiból (1977–2026; csak a 15 minisztérium). Dokumentált (Szenátus). */
export interface FedCabNomination {
  /** A kormányzat sorszáma: 0 Carter, 1 Reagan, 2 G. H. W. Bush, 3 Clinton, 4 G. W. Bush, 5 Obama, 6 Trump (1.), 7 Biden, 8 Trump (2.). */
  adm: number;
  /** Az elnök személysora. */
  president: number;
  post: FedCabPost;
  row: number;
  /** A jelölés bejelentésének napja; `null` = nincs adat. */
  announced: number | null;
  /** A szenátusi döntés (megerősítés, elutasítás, visszavonás, visszaküldés) napja; `null` = nincs adat. */
  decided: number | null;
  /**
   * 1 megerősítve; 2 elutasítva; 3 visszavonva; 4 visszaküldve az elnöknek; 5 az előző kormányzat idején ugyanerre a posztra megerősítve, hivatalban maradt;
   * 0 a táblában nincs megerősítés (visszavont jelölés, megbízott vagy szünetben kinevezett vezető).
   */
  result: 0 | 1 | 2 | 3 | 4 | 5;
  /** Igen és nem szavazatok; −1 = nincs név szerinti szavazás. */
  yeas: number;
  nays: number;
  /** A szavazás módja: 0 nincs adat, 1 név szerinti, 2 hangszavazás, 3 egyhangú hozzájárulás. */
  vote: 0 | 1 | 2 | 3;
  /** A forrás lábjegyzetjele (a szövege nincs a csomagban); `a` = a forrás megbízottként jelöli. */
  mark: string;
}
/** Kabinetrangú poszt betöltője egy történelmi kezdőnapon. */
export interface FedCabRankHolder {
  /** A kezdőnap (napsorszám), amelyen a személy a posztot betöltötte. */
  day: number;
  post: FedCabPost;
  row: number;
  /** A hivatalba lépés napja; harmadlagos forrás (Wikipédia). */
  since: number;
  /** A szenátusi megerősítés napja; `null` = nincs dokumentálva, vagy a poszthoz nem kell megerősítés (kabinetfőnök). */
  confirmed: number | null;
  /** A betöltő és a hivatalba lépés napjának forrásazonosítója. */
  src: string;
}
/**
 * Az a nyolc kabinetrangú tisztségviselő, aki a 2001-es, 2009-es, 2017-es, 2021-es vagy 2025-ös kezdőnapon hivatalban volt, de ezt a posztját a csomag más táblája nem közli.
 * Nem teljes lista: a kezdőnapok minden posztját a `histCabinet` adja. Távozási nap nincs a táblában.
 */
export function fedCabinetRankHolders(): FedCabRankHolder[] { const posts = fedCabPosts(); return F.CE.map(([day, pi, row, since, conf, src]) => ({ day, post: posts[pi], row, since, confirmed: dayOrNull(conf), src })); }
let POSTS: FedCabPost[] | null = null, CABINET: FedCabSeat[] | null = null, CABHIST: FedCabNomination[] | null = null;
/** A kormányposztok: a 15 minisztérium a törvényes utódlási sorrendben, utánuk a hét kabinetrangú poszt. */
export function fedCabPosts(): readonly FedCabPost[] { return (POSTS ??= F.CP.map(([code, en, hu, rank, cr]) => ({ code, en, hu, rank, cabinetRank: cr === 1 }))); }
/** A kormány 2026-12-31-én: 15 miniszter az utódlási sorrendben, majd a kabinetrangú tisztségviselők (22 sor). */
export function fedCabinet(): readonly FedCabSeat[] {
  if (CABINET) return CABINET;
  const posts = fedCabPosts();
  return (CABINET = F.CC.map(([pi, row, basis, conf, yeas, nays, took, acting, whTitle, src, confSrc]) => {
    const confirmed = dayOrNull(conf), tookOffice = dayOrNull(took);
    return { post: posts[pi], row, stt: 'conf' as const, basis: basis as 0 | 1 | 2, confirmed, yeas, nays, tookOffice, actingFrom: dayOrNull(acting), whTitle, since: tookOffice ?? confirmed, src, confSrc };
  }));
}
/** A kabinetjelölések 1977–2026, a forrás sorrendjében (kormányzat, azon belül poszt, azon belül időrend). Távozási nap nincs a forrásban. */
export function fedCabinetHistory(): readonly FedCabNomination[] {
  if (CABHIST) return CABHIST;
  const posts = fedCabPosts();
  return (CABHIST = F.CH.map(([adm, pi, row, ann, dec, result, yeas, nays, vote, mark]) => ({ adm, president: F.ADM[adm][0], post: posts[pi], row, announced: dayOrNull(ann), decided: dayOrNull(dec),
    result: result as 0 | 1 | 2 | 3 | 4 | 5, yeas, nays, vote: vote as 0 | 1 | 2 | 3, mark })));
}
/** Egy minisztérium utoljára megerősített vezetője egy adott napon. */
export interface FedLastConfirmed {
  post: FedCabPost;
  /** Személysor; −1 = a hivatalban lévő kormányzat idején a napig senkit nem erősítettek meg a posztra, és hivatalban maradt elődről sem tud a forrás (vagy a poszt még nem létezett). */
  row: number;
  /** A megerősítés napja (hivatalban maradt miniszternél az előző kormányzat idején kelt megerősítésé); `null`, ha nincs ilyen személy. */
  confirmed: number | null;
  /** Igaz, ha az előző kormányzat idején megerősített, hivatalban maradt miniszter. */
  holdover: boolean;
}
/**
 * A 15 minisztérium utoljára megerősített vezetője egy korábbi napon (1977-01-20-tól): a hivatalban lévő kormányzat adott posztjára a napig
 * utoljára megerősített jelölt, annak híján az előző kormányzatból hivatalban maradt miniszter. Dokumentált tény a megerősítésről – NEM
 * állítja, hogy az illető a megadott napon még hivatalban volt: a forrásban nincs távozási nap, és nincsenek megbízott vezetők
 * (például 2021-01-01-jén a belbiztonsági tárcánál a 2017-ben megerősített miniszter jelenik meg, aki 2019-ben távozott).
 * A történelmi kezdőnapok kormányösszetétele ezért nem dokumentált: a felület „nincs dokumentált adat” feliratot mutat, vagy a motor szimulál.
 * `null` 1977-01-20 előtt.
 */
export function fedLastConfirmedOn(day: number): FedLastConfirmed[] | null {
  let adm = -1; for (let i = 0; i < F.ADM.length; i++) if (F.ADM[i][1] <= day) adm = i;
  if (adm < 0) return null;
  const all = fedCabinetHistory(), rows = all.filter((r) => r.adm === adm);
  return fedCabPosts().filter((p) => p.rank > 0).map((post) => {
    let best: FedLastConfirmed = { post, row: -1, confirmed: null, holdover: false }, from = -Infinity;
    for (const r of rows) {
      if (r.post !== post) continue;
      if (r.result === 1 && r.decided !== null && r.decided <= day && r.decided >= from) { from = r.decided; best = { post, row: r.row, confirmed: r.decided, holdover: false }; }
      else if (r.result === 5 && F.ADM[adm][1] >= from) {
        const prev = all.find((x) => x.adm === adm - 1 && x.post === post && x.row === r.row && x.result === 1);
        from = F.ADM[adm][1]; best = { post, row: r.row, confirmed: prev ? prev.decided : null, holdover: true };
      }
    }
    return best;
  });
}

// ---- Legfelsőbb Bíróság -------------------------------------------------------------------------------------------------

/** Egy bírói megbízatás; a főbíróvá előléptetett bíró két sorban szerepel. Dokumentált (supremecourt.gov, Szenátus). */
export interface FedJustice {
  row: number;
  /** Bírói hely: 0 főbíró, 1…10 társbírói helyek; becslés (nem hivatalos számozás). */
  seat: number;
  /** Igaz a főbírónál. */
  chief: boolean;
  /** A kinevező elnök személysora és pártkódja. */
  by: number;
  byParty: string;
  /** A bírói eskü napja (a szolgálat kezdete a supremecourt.gov szerint). */
  oath: number;
  /** A szolgálat utolsó napja; `null` = hivatalban van. */
  end: number | null;
  /** A jelölés és a szenátusi megerősítés napja; `null` = nincs adat. */
  nominated: number | null;
  confirmed: number | null;
  /** Igen és nem szavazatok; −1 = nem név szerinti szavazás vagy nincs adat. */
  yeas: number;
  nays: number;
  /** Az eskü napjának forrásjele: '' a Bíróság jegyzőkönyve, a = más bíróság jegyzőkönyve, b = más, kétségtelen forrás, c = kétséges forrás. */
  oathMark: '' | 'a' | 'b' | 'c';
}
let COURT: FedJustice[] | null = null;
/** Minden bírói megbízatás 1789-től, az eskü napja szerint (121 sor, 116 személy). A bírák neme nincs a forrásokban. */
export function fedJustices(): readonly FedJustice[] {
  if (COURT) return COURT;
  const s = F.SC, p = col(s.p), seat = col(s.seat), by = col(s.by), bq = col(s.bq), o = col(s.o), e = col(s.e), nm = col(s.nm), cf = col(s.cf), y = col(s.y), n = col(s.n), om = col(s.om), out: FedJustice[] = [];
  for (let i = 0; i < p.length; i++) out.push({ row: p[i], seat: seat[i], chief: seat[i] === 0, by: by[i], byParty: partyCode(bq[i]), oath: o[i], end: dayOrNull(e[i]), nominated: dayOrNull(nm[i]), confirmed: dayOrNull(cf[i]),
    yeas: y[i], nays: n[i], oathMark: (['', 'a', 'b', 'c'] as const)[om[i]] });
  return (COURT = out);
}
/** A kilenc hivatalban lévő bíró (2026-12-30), a főbíróval az élen, utána az eskü napja szerint. */
export function fedSittingJustices(): FedJustice[] { return fedJustices().filter((j) => j.end === null).sort((a, b) => (a.chief ? 0 : 1) - (b.chief ? 0 : 1) || a.oath - b.oath); }
/**
 * A Bíróság összetétele egy tetszőleges napon: akinek az esküje a napig megvolt, és a szolgálata még tart (a zárónapot is beleértve).
 * Ha egy helyen ugyanazon a napon az előd még, az utód már szerepelne, az utód marad; az előléptetett bíró csak az új megbízatásával szerepel.
 */
export function fedCourtOn(day: number): FedJustice[] {
  const on = fedJustices().filter((j) => j.oath <= day && (j.end === null || day <= j.end));
  return on.filter((j) => !on.some((o) => o !== j && (o.row === j.row || o.seat === j.seat) && o.oath > j.oath));
}

// ---- függőben lévő dokumentált változások -----------------------------------------------------------------------------

/** Dokumentált vagy bejelentett változás az alapértelmezett kezdőnap (2027-01-01) után. */
export interface FedPending {
  day: number;
  /** congress: az új Kongresszus megalakulása; seat: egy hely megüresedése vagy betöltése. */
  kind: 'congress' | 'seat';
  /** A változás saját kulcsa (pl. c120, s-mn1-in). */
  key: string;
  /** Az érintett tisztség kulcsa (pl. S:MN-1); '' a Kongresszus megalakulásánál. */
  office: string;
  /** convene megalakulás, vacate megüresedés, appoint kinevezés. */
  action: 'convene' | 'vacate' | 'appoint';
  /** Az érintett személy sora; −1 = nincs. */
  row: number;
  /** doc = eldőlt és dokumentált; ann = bejelentett (harmadlagos forrás); exp = várható, de nem eldöntött (az utód nincs megnevezve, a motor szimulálja). */
  status: 'doc' | 'ann' | 'exp';
  /** A kutatási jegyzet megbízhatósági betűje (A, B, C). */
  conf: string;
  /** Forrásazonosító. */
  src: string;
}
/** A függőben lévő változások a megadott naptól (alapértelmezés: mind), időrendben. A házelnök és az ideiglenes szenátusi elnök megválasztása nem szerepel: kimenetele nem dokumentált. */
export function fedPending(startDay = -Infinity): FedPending[] {
  return F.PEND.filter((r) => r[0] >= startDay).map(([day, kind, key, office, action, row, status, conf, src]) => ({ day, kind: kind as 'congress' | 'seat', key, office, action: action as 'convene' | 'vacate' | 'appoint', row, status: status as 'doc' | 'ann' | 'exp', conf, src }));
}

// ---- valós nevek, forráseltérések -------------------------------------------------------------------------------------

let NAMES: string[] | null = null;
/**
 * Minden valós személy minden névalakja a motor `knownRealNames()` halmazához: a közismert és a formális alak, ezek „keresztnév vezetéknév”
 * rövidítése (középső név és utótag nélkül), az idézőjeles becenévvel képzett alak, valamint mindezek ékezet nélküli változata.
 * Kitalált szereplő ilyen nevet nem kaphat.
 */
export function fedRealNames(): string[] {
  if (NAMES) return NAMES;
  const out = new Set<string>();
  for (const p of fedPeople()) for (const full of [p.name, p.formal]) if (full) for (const n of nameForms(full)) out.add(n);
  return (NAMES = [...out].sort());
}
/** Egy eltérés két forrás között. */
export interface FedDisagreement {
  /** Kör: H119, S119 (a 119. Kongresszus névsorai), H120, S120 (a megválasztott névsorok), K119 (bizottságok), L119 (vezetők), CM (csoportlisták), CAB (kormány), PEND (függő változások). */
  scope: string;
  /** Hely, poszt vagy csoport. */
  key: string;
  /** A mező, amelyben a források eltérnek. */
  field: string;
  /** A két forrás értéke (a forrás megnevezésével). */
  a: string;
  b: string;
}
/** A források egyeztetésekor talált eltérések teljes listája (a csomag az első helyen megnevezett, hivatalos forrás értékét hordozza, ha van ilyen). */
export function fedReconciliation(): FedDisagreement[] { return F.REC.map(([scope, key, field, a, b]) => ({ scope, key, field, a, b })); }

// ---- állandó kulcs a valós személyekhez (a mentések a csomag újraépítése után is ugyanarra a személyre mutassanak) -----------

/** Egy személy első dokumentált tisztsége a csomagban. */
export interface FedFirstOffice {
  /** A tisztség jele: `P` elnök, `VP` alelnök, `J` bíró, `C:<posztkód>` kormánytag vagy jelölt, `H:<ST>`, illetve `S:<ST>` a Kongresszus tagja. */
  office: string;
  /**
   * A tisztség első dokumentált napja (napsorszám): a ciklus vagy a megbízatás első napja; megválasztott új tagnál a 120. Kongresszus
   * alakulása; a kabinetjelölési táblából ismert személynél a kormányzat első napja; a történelmi kezdőnapok kabinetrangú betöltőinél a hivatalba lépés napja; a csak a hivatalban lévő kormányban szereplő
   * személynél a hivatalba lépés (ennek híján a megerősítés) napja, 0, ha egyik sincs.
   */
  day: number;
}
let FIRST: (FedFirstOffice | null)[] | null = null;
/**
 * A személy legkorábbi dokumentált tisztsége a csomagban: a legkisebb nap, azonos napon a jel ábécérendje dönt, ezért az eredmény nem
 * függ a sorok sorrendjétől. A csomag minden személyének van ilyen tisztsége (`null` csak hibás sorszámra).
 */
export function fedFirstOffice(row: number): FedFirstOffice | null {
  if (!FIRST) {
    const f: (FedFirstOffice | null)[] = new Array<FedFirstOffice | null>(fedPersonCount()).fill(null);
    const put = (r: number, office: string, day: number): void => { if (r < 0) return; const c = f[r]; if (!c || day < c.day || (day === c.day && office < c.office)) f[r] = { office, day }; };
    for (const t of fedAllTerms()) put(t.row, `${t.ch}:${F.geo.st[t.st]}`, t.start);
    for (const e of fedExecTerms()) put(e.row, e.office, e.start);
    for (const j of fedJustices()) put(j.row, 'J', j.oath);
    for (const h of fedCabinetHistory()) put(h.row, 'C:' + h.post.code, F.ADM[h.adm][1]);
    for (const h of fedCabinetRankHolders()) put(h.row, 'C:' + h.post.code, h.since);
    // akiknek eddig nincs tisztségük: a hivatalban lévő kormány csak ott szereplő tagjai és a 120. Kongresszus megválasztott új tagjai
    const rest: [number, string, number][] = [];
    for (const c of fedCabinet()) if (c.row >= 0 && f[c.row] === null) rest.push([c.row, 'C:' + c.post.code, c.since ?? 0]);
    for (const s of [...fedHouse(120), ...fedDelegates(120), ...fedSenate(120)]) if (s.row >= 0 && f[s.row] === null) rest.push([s.row, `${s.ch === 'S' ? 'S' : 'H'}:${s.usps}`, F.C120.day]);
    for (const [r, office, day] of rest) put(r, office, day);
    FIRST = f;
  }
  return FIRST[row] ?? null;
}
/** A név kulcsalakja: ékezetek nélkül, kisbetűvel, a betűn és számon kívüli jelek helyén egy-egy szóközzel. */
function keyName(s: string): string { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
/** 32 bites FNV-1a a szöveg UTF-16 kódegységein, nyolc hexadecimális számjeggyel. */
function fnv1a(s: string): string { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }
let KEYS: string[] | null = null;
let BYKEY: Map<string, number> | null = null;
/**
 * A személy állandó kulcsa (szóköz és `|` nélkül), amely nem függ a személytábla sorrendjétől:
 *  1. a bioguide-azonosító, ha van (például `S000033`);
 *  2. különben a Wikidata-azonosító (például `Q359442`);
 *  3. különben `x` + a következő szöveg 32 bites FNV-1a értéke nyolc hexadecimális számjeggyel:
 *     `<a közismert név kulcsalakja>|<születési év vagy 0>|<az első tisztség jele>@<napja>|US` (lásd `fedFirstOffice`).
 * A kulcsok egyediek (a teszt ellenőrzi). A 3. eset kulcsa megváltozik, ha a forrás névalakja vagy az első dokumentált tisztség változik.
 */
export function fedPersonKey(row: number): string {
  KEYS ??= fedPeople().map((p) => {
    if (p.bioguide) return p.bioguide;
    if (p.wikidata) return p.wikidata;
    const o = fedFirstOffice(p.row);
    return 'x' + fnv1a(`${keyName(p.name)}|${p.born}|${o ? `${o.office}@${o.day}` : ''}|US`);
  });
  return KEYS[row] ?? '';
}
/** A kulcshoz tartozó személysor; −1, ha nincs ilyen kulcs. */
export function fedRowByKey(key: string): number {
  if (!BYKEY) { BYKEY = new Map(); for (let r = 0; r < fedPersonCount(); r++) BYKEY.set(fedPersonKey(r), r); }
  return BYKEY.get(key) ?? -1;
}
