/**
 * elections.json olvasója: az Egyesült Államok választási története (építő: tools/data/us/build-elections.mjs).
 * Tartalom: elektori kollégium 1789–2024 államonként, elektorok helykiosztási időszakonként, a Ház helykiosztása 1789–2020,
 * elnökválasztási szavazatok államonként 1976–2024, képviselőházi körzetek és szenátusi versenyek 2012–2024, országos
 * kongresszusi összesítők 1976–2024, a 2026-os eredmények, félidős mérleg, részvétel, mércék, a 2026-os népszavazások.
 * A területi sorrend a közös gerinc (`stage/spine.json`, `st`): az állami táblák az első 51 egységet (50 állam + DC) tartalmazzák,
 * a hivatkozások gerincindexek. A visszafejtés az első használatkor történik (import idején nincs munka).
 * Státusz: ahol nincs külön jelölve, az oszlop dokumentált (`doc`); a becsült és vegyes oszlopokat a megjegyzés nevezi meg.
 */
import raw from '../../data/usa/elections.json' with { type: 'json' };
import type { IntCol, StrCol } from './pack.ts';
import { col, txt } from './pack.ts';

/** Forrásleírás a csomag fejlécében (`kind`: official | academic | tertiary). */
export interface ElectionsSource { id: string; pub: string; title: string; url: string; got: string; lic: string; kind: string }
/** A csomag fejléce: változat, állapotnap, források, oszloponkénti státusz (`tábla.oszlop` → doc | est | mixed), megjegyzések. */
export interface ElectionsMeta { v: number; asOf: string; sources: ElectionsSource[]; status: Record<string, string>; notes: string[] }

/** Elektori kollégium 1789–2024 (NARA; dokumentált). Az évenkénti tömbök a 60 választás sorrendjében állnak. */
export interface EcTable {
  /** A választás éve. */
  y: number[];
  /** A kinevezett és beszámított elektorok száma, fő (1964 óta 538). */
  n: number[];
  /** A megválasztáshoz szükséges többség, elektori szavazat (1832-ben a NARA a leadott szavazatok többségét adja). */
  maj: number[];
  /** Az elnökjelöltekre leadott elektori szavazatok összege (1789–1800: elektoronként két szavazat). */
  cast: number[];
  /** Szavazási rend évenként egy karakter: `2` = elektoronként két elnöki szavazat (1789–1800), `1` = külön elnöki és alelnöki szavazat. */
  sys: string;
  /** Hol dőlt el, évenként egy karakter: `E` kollégium, `H` Képviselőház (1800, 1824), `C` választási bizottság után (1876). */
  by: string;
  /** A megválasztott elnök sorszáma az év jelöltjei között (0-tól). */
  win: number[];
  /** Az év elnökjelöltjeinek száma (a `c`, `cp`, `cv` oszlopok évenkénti szakaszhossza). */
  cn: number[];
  /** Az év alelnökjelöltjeinek száma (a `v`, `vv` oszlopok szakaszhossza; 1789–1800: 0). */
  vn: number[];
  /** Az év állami sorainak száma (az `ss`, `sa`, `sk` oszlopok szakaszhossza). */
  sn: number[];
  /** Elnökjelöltek neve a NARA írásmódjával; `*` = a forrás név nélkül összevont „Others/Other” oszlopa. */
  c: StrCol;
  /** A jelölt pártkódja a NARA jelölése szerint (D, R, F, DR, IDR, F/IDR, NR, W, D/P, P, I); üres = a NARA nem adja meg (csak a győztesnél és a fő ellenfélnél van). */
  cp: StrCol;
  /** A jelölt elektori szavazatainak száma országosan. */
  cv: IntCol;
  /** Alelnökjelöltek neve (`*` = összevont egyéb). */
  v: StrCol;
  /** Az alelnökjelölt elektori szavazatainak száma országosan. */
  vv: IntCol;
  /** Állami sor: az állam gerincindexe. */
  ss: IntCol;
  /** Állami sor: az államnak járó elektorok száma; 0 = a NARA táblájában szerepel, de szavazata nem számított (1864, 1868, 1872). */
  sa: IntCol;
  /** Állami sor: hány jelölt kapott szavazatot (a `sc`, `sv` oszlopok szakaszhossza). */
  sk: IntCol;
  /** Szavazattétel: a jelölt sorszáma az év jelöltjei között. */
  sc: IntCol;
  /** Szavazattétel: elektori szavazatok száma. */
  sv: IntCol;
  /** Állami sor: hány alelnökjelölt kapott szavazatot (az `svc`, `svv` oszlopok szakaszhossza; 1789–1800: 0). */
  svk: IntCol;
  /** Alelnöki szavazattétel: a jelölt sorszáma az év alelnökjelöltjei között. */
  svc: IntCol;
  /** Alelnöki szavazattétel: elektori szavazatok száma. */
  svv: IntCol;
  /** A NARA táblájában az előkészítés során javított cellák: [év, állam gerincindexe] párok lapítva. */
  fix: number[];
  /** A NARA tábláiból kiolvasott eltérések: év, állam gerincindexe, kód (ps megosztott elnöki, vs megosztott alelnöki szavazat, nc nem számított, ne a leadott szavazat ≠ elektorszám, ct vitatott). */
  an: { y: IntCol; s: IntCol; k: StrCol };
  /** Forrásazonosító (`meta.sources`). */
  src: string;
}
/** Elektorok száma helykiosztási időszakonként (NARA; dokumentált): az időszak utolsó választásának létszámai. */
export interface EaTable {
  /** Az időszak alapjául szolgáló népszámlálás éve (1790–2020; 1920 hiányzik, mert nem volt új kiosztás). */
  c: number[];
  /** Az időszak első és utolsó elnökválasztásának éve, páronként lapítva. */
  el: number[];
  /** Az elektorok száma összesen az időszak utolsó választásán. */
  tot: number[];
  /** Időszak × 51 egység (gerincsorrend): elektorok száma; 0 = az egységnek akkor nem volt elektora. */
  e: IntCol;
  src: string;
}
/** A Képviselőház helykiosztása (Census Bureau; dokumentált). */
export interface AppTable {
  /** A kiosztás éve: 1789 = az alkotmány szerinti első kiosztás, utána a népszámlálások 1790–2020 (1920: nem volt új kiosztás, az 1910-es ismétlődik). */
  c: number[];
  /** A helyek összege oszloponként, az évtized közben felvett államok helyeivel együtt (1950: 437). */
  size: number[];
  /** Kiosztás × 51 egység: képviselői helyek száma; 0 = még nem állam (DC mindig 0). */
  s: IntCol;
  /** A kiosztási népesség évei (1910–2020). */
  pc: number[];
  /** Népszámlálás × 51 egység: kiosztási népesség, fő; 0 = nincs adat (még nem állam, DC). */
  p: IntCol;
  /** A 2020-as hivatalos elsőbbségi lista az 51.–445. helyre: az állam gerincindexe helyenként. */
  pr: IntCol;
  /** Ugyanennek a listának az elsőbbségi értékei egészre kerekítve (fő). */
  pv: IntCol;
  src: string;
}
/** Elnökválasztási szavazatok államonként 1976–2024 (13 választás × 51 egység, év szerint lapítva; dokumentált). */
export interface PresTable {
  /** A választások évei. */
  y: number[];
  /** A demokrata jelölt szavazatai, darab. */
  d: IntCol;
  /** A republikánus jelölt szavazatai, darab. */
  r: IntCol;
  /**
   * Az összes szavazat, darab (egyéb = t − d − r); vegyes státusz: 2004-től a FEC hivatalos összege, 1976–2000 között az egyetemi kiadás jelöltsorainak összege
   * az üres és érvénytelen szavazólapok sorai nélkül (lásd `fx`). New York 1976-os összege egy megnevezés nélküli, 143 037 szavazatos sort is tartalmaz.
   */
  t: IntCol;
  /** A legtöbb szavazatot kapott harmadik jelölt szavazatai, darab; 0 = a forrás nem nevez meg személyt. */
  o3: IntCol;
  /** A harmadik jelölt neve: index a `names` tömbbe (0 = nincs). */
  o3n: IntCol;
  /** A harmadik jelöltek vezetéknevei. */
  names: string[];
  /** Az egyetemi kiadás állami összegéből levont szavazatok hármasai lapítva: [év, állam gerincindexe, levont darab] (üres/érvénytelen szavazólapok sorai; Nebraska 2000: elírt összeg). */
  fx: number[];
  /** Forrás évenként: `medsl` (egyetemi kiadás, a Ház jegyzőjének adataiból) vagy `fec` (hivatalos). */
  src: string[];
}
/** Képviselőházi választások körzetenként 2012–2024 (7 ciklus × 435 hely; a körzetek állam (FIPS), majd körzetszám szerint). */
export interface HouseTable {
  /** A ciklusok évei. */
  y: number[];
  /** A nyertes pártja helyenként egy karakter: D, R vagy O (egyéb); dokumentált. */
  w: string;
  /** A helyet a választás napján birtokló képviselő pártja: D, R, O vagy `-` (betöltetlen vagy ismeretlen); dokumentált névsorból, azonos körzetszám szerint (az újraosztás utáni első választáson – 2012, 2022 – és az évtized közbeni átrajzolásoknál a körzetszám más területet jelölhet). */
  h: string;
  /** Jelzők helyenként egy karakter (kód − 48, bitek): 1 a hivatalban lévő indult, 2 és nyert, 4 nincs közölt szavazatszám (egyhangú), 8 a szavazatok a döntő forduló számai (louisianai pótforduló; Maine 2. körzetében 2018-ban és 2024-ben a rangsorolásos számlálás záróköre), 16 nem indult mindkét nagy párt, 32 kivétel (2018 NC-09: nem hitelesített eredmény). Hivatalban lévő: a választás napján ülő képviselő, aki az általános választás (a 8-as jelzőnél a döntő forduló) érdemi jelöltje – az előválasztáson kiesett, 10 % alatt maradt képviselő nem az; helyenként egy jelző. Az 1–2. bit 2012–2022-ben dokumentált (a FEC jelzője, 14 helyen a választás napi névsor alapján javítva), 2024-ben névegyeztetésből becsült (WI-08 javítva: az aznapi időközi választás győztese nem számít hivatalban lévőnek). */
  f: string;
  /** A demokrata jelöltek szavazataránya a felsorolt jelöltek összes szavazatából (a szórvány beírt szavazatok nélkül), 0,1 %; 0, ha nincs szavazatszám. Dokumentált: FEC (2012–2022), Clerk (2024); kilenc sor a másik hivatalos, illetve az egyetemi forrásból javítva (lásd a fejléc megjegyzéseit). */
  d: IntCol;
  /** A republikánus jelöltek szavazataránya, 0,1 %. */
  r: IntCol;
  /** A felsorolt jelöltek összes szavazata, darab; 0 = nincs dokumentált adat. A 8-as jelzőnél a döntő forduló szavazatai; 2022-ben Maine 2. körzete és Alaszka az első kör (első helyes szavazatok) számaival szerepel. */
  t: IntCol;
  /** Rangsorolásos választások, amelyeknél csak az első kör szavazatai ismertek (2022: Alaszka, Maine 2. körzete; 2024: Alaszka): [év, állam gerincindexe, körzetszám] (0 = egyetlen körzet); dokumentált. */
  fr: [number, number, number][];
  /** Forrás ciklusonként (`fec`, `clerk`). */
  src: string[];
}
/** Szenátusi választások versenyenként 2012–2024 (rendes és időközi; év, állam, majd rendes–időközi sorrendben). */
export interface SenateTable {
  /** A ciklusok évei. */
  y: number[];
  /** A verseny ciklusának indexe az `y` tömbben. */
  yi: IntCol;
  /** Az állam gerincindexe. */
  s: IntCol;
  /** A szenátusi osztály versenyenként egy karakter (1, 2, 3); az időközieké szabállyal levezetett (vegyes státusz). */
  c: string;
  /** A nyertes pártja (D, R, O); dokumentált. */
  w: string;
  /** A helyet a választás napján birtokló szenátor pártja vagy `-`. */
  h: string;
  /** Jelzők (kód − 48, bitek): 1 a hivatalban lévő indult, 2 és nyert, 4 nincs szavazatszám, 8 a szavazatok a döntő második forduló számai, 16 nem indult mindkét nagy párt, 32 időközi választás. */
  f: string;
  /** A demokrata szavazatarány, 0,1 %. */
  d: IntCol;
  /** A republikánus szavazatarány, 0,1 %. */
  r: IntCol;
  /** A felsorolt jelöltek összes szavazata, darab; 0 = nincs dokumentált adat. */
  t: IntCol;
  src: string[];
}
/** Országos kongresszusi összesítő ciklusonként 1976–2024 (25 ciklus); vegyes státusz: 1976–2000 között egyetemi forrásból, javított pártcímkékkel. */
export interface AggTable {
  /** A ciklusok évei. */
  y: number[];
  /** Csak a Szenátusnál: versenyek száma (rendes + időközi + pótolt). */
  n?: number[];
  /** Csak a Szenátusnál: ebből időközi. */
  sp?: number[];
  /** Csak a Szenátusnál: a forrásból hiányzó, csak mandátumként számolt rendes verseny (1980 ND, 1986 NC). */
  so?: number[];
  /** Demokrata, republikánus és egyéb győztesek száma. */
  D: number[]; R: number[]; O: number[];
  /** Szavazatok pártonként és összesen, darab, a szavazatszámmal rendelkező versenyekben (vd demokrata, vr republikánus, vo egyéb, vt összes); 1976–2000: a forrás pártcímkéi szerint, becslés. */
  vd: number[]; vr: number[]; vo: number[]; vt: number[];
  /** Közölt szavazatszám nélküli (egyhangú) versenyek száma. */
  nov: number[];
  /** Versenyek száma, ahol a választás napján ülő tag az általános választás érdemi jelöltje volt, illetve ahol ülő tag nyert (darab; versenyenként egy – két ülő tag versenye egy indulás és egy győzelem; az előválasztáson kiesettek nem számítanak; státusz az `inc` szerint). */
  ir: number[]; iw: number[];
  /** Pártot váltó helyek száma a választás napján hivatalban lévőhöz képest (betöltetlen hely nem számít). A Képviselőházban azonos körzetszám szerint: az újraosztás utáni első választáson (1982, 1992, 2002, 2012, 2022) felülbecsül, mert a körzetszám más területet jelölhet. */
  fl: number[];
  /** Versenyek, ahol nem indult mindkét nagy párt. */
  nm: number[];
  /** 5, illetve 10 százalékpontnál szorosabb versenyek száma a szavazatszámmal rendelkezők között. */
  m5: number[]; m10: number[];
  /** 20 százalékpontnál nagyobb különbségű versenyek száma a szavazatszámmal rendelkezők között. */
  m20: number[];
  /** A győzelmi különbség mediánja, 0,1 százalékpont. */
  med: number[];
  /** Csak a Képviselőháznál – körzeti kilengés: hány körzetben mérhető a kétpárti demokrata arány változása az előző általános választáshoz képest (mindkét alkalommal mindkét nagy párt indult); 0 = nem számítható (1976 és az újraosztás utáni első választások). Becslés: azonos körzetszámot hasonlít össze, az évtized közbeni átrajzolást nem szűri. */
  swn?: number[];
  /** Csak a Képviselőháznál: a körzeti kilengés szórása (`sw`) és átlaga (`swm`, előjeles: + a demokraták felé), 0,1 százalékpont; becslés. */
  sw?: number[]; swm?: number[];
  /** Az újraindulási adatok státusza ciklusonként egy karakter: `d` dokumentált (2002–2022: a FEC jelzője, a választás napi névsor alapján tételesen javítva), `e` névegyeztetésből becsült (1976–2000: a két évvel későbbi névsor próbájával tételesen javítva; 2024). */
  inc: string;
  /** Forrás ciklusonként (`medsl`, `fec`, `clerk`). */
  src: string[];
}
/** Azonosítható harmadik párti és független győztesek 1976–2024 (dokumentált). */
export interface OthTable {
  /** Kamara soronként egy karakter: H vagy S. */
  o: string;
  y: number[];
  /** Az állam gerincindexe. */
  s: number[];
  /** Körzetszám (0 = egyetlen körzet vagy Szenátus). */
  d: number[];
  /** A győztes neve. */
  n: StrCol;
  /** A forrás pártcímkéje változtatás nélkül. */
  p: StrCol;
}
/** A 2026. november 3-i választás eredményei (harmadlagos forrás: Wikipédia-változatok; a tábla `src` mezője azonosítja). */
export interface Y26Table {
  sen: {
    /** Az állam gerincindexe (35 verseny). */
    s: number[];
    /** Szenátusi osztály versenyenként egy karakter. */
    c: string;
    /** A nyertes, illetve a választás előtti birtokos pártja (D, R, O). */
    w: string; i: string;
    /** A nyertes szavazataránya, 0,1 %. */
    p: number[];
    /** A második helyezett pártja (D, R, O) versenyenként egy karakter, illetve szavazataránya, 0,1 %. */
    u: string; q: number[];
    /** Jelzők (bitek): 1 időközi, 2 a hivatalban lévő nyert, 4 pártváltás. */
    f: number[];
    /** A nyertes neve. */
    n: StrCol;
    /** Országos szavazatösszeg: [demokrata, republikánus, független], darab. */
    votes: number[];
    /** A Szenátus összetétele 2027. január 3-tól: [demokrata, republikánus, a demokratákkal ülő független]. */
    comp27: number[];
    src: string;
  };
  gov: {
    /** Az egység gerincindexe (40 választás: 36 állam, DC polgármestere, 3 terület). */
    s: number[];
    /** Fajta egy karakter: s állam, t terület, m szövetségi kerület polgármestere. */
    k: string;
    /** A nyertes, illetve a második helyezett pártja (D, R, O). */
    w: string; u: string;
    /** A nyertes, illetve a második helyezett szavazataránya, 0,1 %. */
    p: number[]; q: number[];
    /** Jelzők (bitek): 2 a hivatalban lévő nyert, 4 pártváltás, 8 második forduló. */
    f: number[];
    n: StrCol;
    src: string;
  };
  house: {
    /** Demokrata, illetve republikánus helyek száma egységenként (51, gerincsorrend). */
    d: number[]; r: number[];
    /** Országos helyek: [demokrata, republikánus]. */
    seats: number[];
    /** Országos szavazatok: [demokrata, republikánus, független], darab. */
    votes: number[];
    /** Ugyanezek aránya, 0,1 %. */
    share: number[];
    /** Részvétel a választásra jogosultak arányában, 0,1 %. */
    turnout: number;
    src: string;
  };
}
/** Félidős választások 1946–2026: az elnök pártjának mandátumváltozása (harmadlagos forrás idézett táblája; a képviselőházi oszlopok vegyes státuszúak a 2006-os javítás miatt). */
export interface MidTable {
  y: number[];
  /** Az elnök pártja évenként egy karakter (D, R). */
  pp: string;
  /** Az elnök pártjának változása a Képviselőházban, illetve a Szenátusban, mandátum. */
  hc: number[]; sc: number[];
  /** Az elnök pártjának helyei a választás előtt és után: Képviselőház (hb, ha), Szenátus (sb, sa). Az „előtte” érték a forrásban hol az előző választás eredménye, hol a választás előtti állapot. */
  hb: number[]; ha: number[]; sb: number[]; sa: number[];
  /** Az elnök pártjának képviselőházi változása a csomag saját győztesszámaiból: a félidős választáson megnyert helyek − a két évvel korábban megnyert helyek; 1978 előtt `null` (nincs adat). */
  hw: (number | null)[];
  /** Évek, amelyeknek képviselőházi sorát (hc, hb, ha) a hivatalos eredmény váltotta fel, mert az idézett tábla ellentmondott neki (2006: idézett 231 → 199, −32; hivatalos 232 → 202, −30). */
  fx: number[];
  src: string;
}
/** Országos részvétel 1976–2024 (2022 hiányzik: nincs dokumentált adat). */
export interface TurnTable {
  y: number[];
  /** Választásfajta évenként egy karakter: P elnökválasztás, M félidős. */
  k: string;
  /** A legmagasabb tisztségre leadott szavazatok száma, darab: P évben az elnöki szavazatok összege, M évben a képviselőházi szavazatok összege a szavazatszámmal rendelkező körzetekben (megegyezik a `hagg.vt` értékével). */
  b: number[];
  /** Szavazókorú népesség, ezer fő (CPS: 18 éves és idősebb polgári, nem intézeti népesség, a nem állampolgárokkal együtt). */
  vap: number[];
  /** Szavazat a szavazókorú népesség arányában, 0,1 % (számított; vegyes státusz: a félidős években alsó becslés, mert az egyhangú körzetek szavazatai hiányoznak). */
  p: number[];
  /** A CPS-ben szavazásról beszámolók aránya a szavazókorú népességben, illetve az állampolgárok között, 0,1 %; 0 = nincs adat. */
  sr: number[]; sc: number[];
  src: string;
}
/** A 2026-os tagállami népszavazások (164 sor; harmadlagos forrás). */
export interface BmTable {
  /** Az egység gerincindexe. */
  s: IntCol;
  /** A szavazás napja: hónap × 100 + nap (2026). */
  dt: IntCol;
  /** Típus: index a `kinds` tömbbe (ref törvényhozási, init polgári kezdeményezés, veto vétó-népszavazás, conv alkotmányozó gyűlés kérdése, auto kötelező újraszavazás). */
  k: IntCol;
  /** Téma: index a `topics` tömbbe; a cím kulcsszavaiból becsült (`est`). */
  tp: IntCol;
  /** Jelzők (bitek): 1 alkotmánymódosítás, 2 kötvénykibocsátás; a címből levezetett (`est`). */
  fl: IntCol;
  /** Eredmény soronként egy karakter: 1 elfogadva, 0 elbukott (a minősített többség miatt 50 % fölött is elbukhat). */
  res: string;
  /** Az igen szavazatok aránya, 0,1 %. */
  yes: IntCol;
  /** Hivatalos megnevezés (pl. Amendment 1); üres, ha a forrás nem adja meg. */
  id: StrCol;
  kinds: string[];
  topics: string[];
  src: string;
}
export interface ElectionsPack {
  meta: ElectionsMeta; ec: EcTable; ea: EaTable; app: AppTable; pres: PresTable; house: HouseTable; senate: SenateTable; hagg: AggTable; sagg: AggTable;
  oth: OthTable; y26: Y26Table; mid: MidTable; turn: TurnTable;
  /**
   * Kalibrációs mércék (`est`) a stage/election-results/benchmarks.json kulcsaival; a legtöbb érték a csomag saját, javított soraiból számolva (lásd a fejléc `bench` megjegyzését):
   * `house`, `senate` (összesítők), `midterm`, `presStates` (összesítő, `byYear` és `lagCorr`: az állami arány korrelációja a `lag` évvel későbbivel), `presCounties` (`byYear`),
   * `turnout`, `splitTicket`, `primaries`, `senatePresCorr` (a szenátusi és az elnökválasztási kétpárti demokrata arány államok közötti korrelációja: `byYear`, valamint `periods` évpárjaihoz a `period_mean`).
   * A `byYear` sorok oszloposak: `y` az évek, a többi kulcs évenkénti értéktömb (`null` = nem számítható).
   */
  bench: Record<string, unknown>;
  bm: BmTable;
}

const P = raw as unknown as ElectionsPack;
/** Az állami táblák egységszáma: a gerinc első 51 egysége (50 állam + DC). */
export const STATE_UNITS = 51;
/** A Képviselőház helyeinek száma a körzetenkénti táblában. */
export const HOUSE_SEATS = 435;

export function electionsMeta(): ElectionsMeta { return P.meta; }
/** A nyers csomag (a típusos táblákkal), ha az illesztőnek egy oszlop közvetlenül kell. */
export function electionsPack(): ElectionsPack { return P; }

// ---------------------------------------------------------------- elektori kollégium
/** Egy elnökjelölt egy választáson. */
export interface EcCandidate { name: string; party: string; ev: number }
/** Egy állam elektori szavazatai: `ev` a járó elektorok száma, `votes` az elnöki, `vp` az alelnöki [jelöltsorszám, szavazat] párok. */
export interface EcStateRow { s: number; ev: number; votes: [number, number][]; vp: [number, number][] }
/** Egy választás az elektori kollégiumban. */
export interface EcElection {
  year: number; electors: number; majority: number; cast: number;
  /** Igaz, ha az elektorok két elnöki szavazatot adtak le (1789–1800). */
  doubleVote: boolean;
  /** E kollégium, H Képviselőház, C választási bizottság. */
  decidedBy: string;
  /** A megválasztott elnök sorszáma a `candidates` tömbben. */
  winner: number;
  candidates: EcCandidate[]; vice: { name: string; ev: number }[]; states: EcStateRow[];
}
let ecCache: Map<number, EcElection> | undefined;
function ecAll(): Map<number, EcElection> {
  if (ecCache) return ecCache;
  const e = P.ec, c = txt(e.c), cp = txt(e.cp), cv = col(e.cv), v = txt(e.v), vv = col(e.vv), ss = col(e.ss), sa = col(e.sa), sk = col(e.sk), sc = col(e.sc), sv = col(e.sv), svk = col(e.svk), svc = col(e.svc), svv = col(e.svv);
  const out = new Map<number, EcElection>(); let ci = 0, vi = 0, si = 0, ki = 0, wi = 0;
  e.y.forEach((year, k) => {
    const candidates: EcCandidate[] = [], vice: { name: string; ev: number }[] = [], states: EcStateRow[] = [];
    for (let j = 0; j < e.cn[k]; j++, ci++) candidates.push({ name: c[ci], party: cp[ci], ev: cv[ci] });
    for (let j = 0; j < e.vn[k]; j++, vi++) vice.push({ name: v[vi], ev: vv[vi] });
    for (let j = 0; j < e.sn[k]; j++, si++) {
      const votes: [number, number][] = [], vp: [number, number][] = [];
      for (let q = 0; q < sk[si]; q++, ki++) votes.push([sc[ki], sv[ki]]);
      for (let q = 0; q < svk[si]; q++, wi++) vp.push([svc[wi], svv[wi]]);
      states.push({ s: ss[si], ev: sa[si], votes, vp });
    }
    out.set(year, { year, electors: e.n[k], majority: e.maj[k], cast: e.cast[k], doubleVote: e.sys[k] === '2', decidedBy: e.by[k], winner: e.win[k], candidates, vice, states });
  });
  return (ecCache = out);
}
/** Az elektori kollégium választási évei (1789–2024). */
export function ecYears(): number[] { return P.ec.y; }
/** Egy év elektori eredménye; ismeretlen évre `undefined`. */
export function ecElection(year: number): EcElection | undefined { return ecAll().get(year); }
/** A NARA tábláiból kiolvasott eltérések (megosztott, nem számított, hiányzó szavazatok). */
export function ecAnomalies(): { year: number; s: number; kind: string }[] {
  const a = P.ec.an, y = col(a.y), s = col(a.s), k = txt(a.k); return Array.from(y, (year, i) => ({ year, s: s[i], kind: k[i] }));
}
/** A helykiosztási időszakok népszámlálási évei az elektori táblában. */
export function electorCensusYears(): number[] { return P.ea.c; }
/** Elektorok száma egységenként (51) a megadott népszámlálás utáni időszak utolsó választásán; ismeretlen évre `undefined`. */
export function electorsByCensus(census: number): number[] | undefined {
  const k = P.ea.c.indexOf(census); return k < 0 ? undefined : Array.from(col(P.ea.e).subarray(k * STATE_UNITS, (k + 1) * STATE_UNITS));
}

// ---------------------------------------------------------------- helykiosztás
/** A kiosztások évei (1789 = alkotmány, 1790–2020). */
export function apportionmentYears(): number[] { return P.app.c; }
/**
 * A Ház létszáma a megadott kiosztás szerint, az évtized közben felvett államokkal együtt (1910: 435, 1950: 437). Az `apportion()` bemenetének nem jó:
 * arra az `apportionedSeats()` való.
 */
export function houseSize(census: number): number | undefined { const k = P.app.c.indexOf(census); return k < 0 ? undefined : P.app.size[k]; }
/**
 * A népesség alapján ténylegesen kiosztott helyek száma: 1910-ben 433 (Arizona és Új-Mexikó később 1–1 helyet kapott), 1950-ben 435 (Alaszka és Hawaii
 * később 1–1 helyet kapott), máskor a teljes létszám. Ezzel hívható az `apportion()`; a módszer 1910-ben és 1930-tól adja vissza a tényleges kiosztást
 * (1920-ban nem történt újraosztás, 1910 előtt más módszerek és nincs kiosztási népesség a csomagban).
 */
export function apportionedSeats(census: number): number | undefined { const n = houseSize(census); return n === undefined ? undefined : census === 1910 || census === 1950 ? n - 2 : n; }
/** Képviselői helyek egységenként (51) a megadott kiosztás szerint. */
export function seatsByCensus(census: number): number[] | undefined {
  const k = P.app.c.indexOf(census); return k < 0 ? undefined : Array.from(col(P.app.s).subarray(k * STATE_UNITS, (k + 1) * STATE_UNITS));
}
/** A kiosztási népesség évei (1910–2020). */
export function apportionmentPopYears(): number[] { return P.app.pc; }
/** Kiosztási népesség egységenként (51), fő; 0 = nincs adat. */
export function apportionmentPop(census: number): number[] | undefined {
  const k = P.app.pc.indexOf(census); return k < 0 ? undefined : Array.from(col(P.app.p).subarray(k * STATE_UNITS, (k + 1) * STATE_UNITS));
}
/** A 2020-as hivatalos elsőbbségi lista: az 51.–445. hely sorrendjében az állam gerincindexe és az elsőbbségi érték (egészre kerekítve). */
export function priority2020(): { seat: number; s: number; value: number }[] {
  const s = col(P.app.pr), v = col(P.app.pv); return Array.from(s, (x, i) => ({ seat: 51 + i, s: x, value: v[i] }));
}
/** `a` elsőbbsége nagyobb-e `b`-énél: népesség / √(n(n+1)); döntetlen-közelben egész népességnél pontos egész számítás dönt. */
function hhBefore(pa: number, na: number, pb: number, nb: number): boolean {
  const va = pa / Math.sqrt(na * (na + 1)), vb = pb / Math.sqrt(nb * (nb + 1));
  if (Math.abs(va - vb) > 1e-9 * Math.max(va, vb)) return va > vb;
  if (Number.isSafeInteger(pa) && Number.isSafeInteger(pb)) return BigInt(pa) * BigInt(pa) * BigInt(nb) * BigInt(nb + 1) > BigInt(pb) * BigInt(pb) * BigInt(na) * BigInt(na + 1);
  return va > vb;
}
function hhRun(pops: ArrayLike<number>, seats: number): { n: number[]; order: number[] } {
  const ids: number[] = [], n: number[] = [];
  for (let i = 0; i < pops.length; i++) { const ok = pops[i] > 0; n.push(ok ? 1 : 0); if (ok) ids.push(i); }
  if (!Number.isInteger(seats) || seats < ids.length) throw new RangeError(`helykiosztás: ${seats} hely nem elég ${ids.length} egységnek`);
  const order: number[] = [];
  for (let k = ids.length; k < seats; k++) {
    let b = -1; for (const i of ids) if (b < 0 || hhBefore(pops[i], n[i], pops[b], n[b])) b = i;
    n[b]++; order.push(b);
  }
  return { n, order };
}
/**
 * Huntington–Hill-helykiosztás (egyenlő arányok módszere, 1941 óta a Ház hivatalos módszere).
 * Minden pozitív népességű egység kap egy helyet, a többit a legnagyobb népesség / √(n(n+1)) elsőbbségi érték sorrendjében;
 * pontos döntetlennél a kisebb indexű egység kapja a helyet. Determinisztikus; a négyzetgyökön kívül nem használ lebegőpontos függvényt.
 * @param pops kiosztási népesség egységenként (fő; a nem pozitív érték 0 helyet kap)
 * @param seats a kiosztandó helyek száma (legalább a pozitív népességű egységek száma)
 * @returns helyek száma egységenként, a bemenet sorrendjében
 */
export function apportion(pops: ArrayLike<number>, seats: number): number[] { return hhRun(pops, seats).n; }
/** Ugyanaz a számítás, de az egységenkénti első hely utáni helyek kiosztási sorrendjét adja vissza (az egység indexe helyenként): ebből olvasható ki, ki kapta az utolsó helyet, és ki következett volna. */
export function apportionOrder(pops: ArrayLike<number>, seats: number): number[] { return hhRun(pops, seats).order; }

// ---------------------------------------------------------------- elnökválasztás államonként
/** Az államonkénti elnökválasztási tábla évei (1976–2024). */
export function presYears(): number[] { return P.pres.y; }
/** Egy állam elnökválasztási szavazatai: demokrata, republikánus, összes, egyéb (= t − d − r), a legnagyobb harmadik jelölt és neve. */
export interface PresStateRow { d: number; r: number; t: number; other: number; third: number; thirdName: string }
export function presState(year: number, s: number): PresStateRow | undefined {
  const k = P.pres.y.indexOf(year); if (k < 0 || !Number.isInteger(s) || s < 0 || s >= STATE_UNITS) return undefined;
  const i = k * STATE_UNITS + s, d = col(P.pres.d)[i], r = col(P.pres.r)[i], t = col(P.pres.t)[i];
  return { d, r, t, other: t - d - r, third: col(P.pres.o3)[i], thirdName: P.pres.names[col(P.pres.o3n)[i]] };
}
/** Az egyetemi kiadás (1976–2000) állami összegeiből levont szavazatok: üres és érvénytelen szavazólapok sorai, illetve Nebraska 2000-es elírt összege. */
export function presAdjustments(): { year: number; s: number; removed: number }[] {
  const f = P.pres.fx, out: { year: number; s: number; removed: number }[] = []; for (let i = 0; i < f.length; i += 3) out.push({ year: f[i], s: f[i + 1], removed: f[i + 2] }); return out;
}
/** Egy év forrásazonosítója (`medsl` egyetemi, `fec` hivatalos). */
export function presSource(year: number): string | undefined { const k = P.pres.y.indexOf(year); return k < 0 ? undefined : P.pres.src[k]; }
/** Egy év forrásának fajtája a fejléc szerint: `official` (2004–2024, FEC) vagy `academic` (1976–2000, egyetemi kiadás). */
export function presSourceKind(year: number): string | undefined { const id = presSource(year); return id === undefined ? undefined : P.meta.sources.find((x) => x.id === id)?.kind; }

// ---------------------------------------------------------------- Képviselőház és Szenátus
/** Egy verseny eredménye: nyertes és előző birtokos pártja, arányok 0,1 %-ban, szavazatok, jelzők. */
export interface RaceRow {
  w: string; held: string;
  /** Demokrata és republikánus arány, 0,1 %; `t` = 0 esetén nincs dokumentált adat. */
  d: number; r: number; t: number;
  incRan: boolean; incWon: boolean; noVote: boolean; runoff: boolean; noMajor: boolean;
  /** Képviselőház: kivétel (nem hitelesített eredmény); Szenátus: időközi választás. */
  special: boolean;
  /** Igaz, ha a rangsorolásos választásról a forrás csak az első kör szavazatait közli (a nyertes 50 % alatt áll): `d`, `r`, `t` nem a döntő kör. A Szenátusnál mindig hamis (nincs jelölve). */
  firstRound: boolean;
}
function raceRow(w: string, h: string, f: string, d: Float64Array, r: Float64Array, t: Float64Array, i: number): RaceRow {
  const b = f.charCodeAt(i) - 48;
  return { w: w[i], held: h[i], d: d[i], r: r[i], t: t[i], incRan: (b & 1) > 0, incWon: (b & 2) > 0, noVote: (b & 4) > 0, runoff: (b & 8) > 0, noMajor: (b & 16) > 0, special: (b & 32) > 0, firstRound: false };
}
/** A körzetenkénti képviselőházi tábla ciklusai (2012–2024). */
export function houseCycles(): number[] { return P.house.y; }
/** A ciklusban érvényes kiosztás népszámlálási éve (2012–2020: 2010; 2022-től: 2020). */
export function houseCycleCensus(year: number): number { return year >= 2022 ? 2020 : 2010; }
/** Egy állam helyeinek kezdőindexe és száma a ciklus 435 helye között. */
export function houseSeatRange(year: number, s: number): [number, number] | undefined {
  if (P.house.y.indexOf(year) < 0 || !Number.isInteger(s) || s < 0 || s >= STATE_UNITS) return undefined;
  const census = houseCycleCensus(year); let starts = seatStarts.get(census);
  if (!starts) { const seats = seatsByCensus(census)!; starts = [0]; for (let i = 0; i < STATE_UNITS; i++) starts.push(starts[i] + seats[i]); seatStarts.set(census, starts); }
  return [starts[s], starts[s + 1] - starts[s]];
}
/** Az államok első helyének indexe kiosztásonként (az 52. elem a helyek összege); az első használatkor számolva. */
const seatStarts = new Map<number, number[]>();
/** A ciklus `k`. helyének eredménye (k: 0–434, állam, majd körzetszám szerint). */
export function houseSeat(year: number, k: number): RaceRow | undefined {
  const c = P.house.y.indexOf(year); if (c < 0 || !Number.isInteger(k) || k < 0 || k >= HOUSE_SEATS) return undefined;
  const out = raceRow(P.house.w, P.house.h, P.house.f, col(P.house.d), col(P.house.r), col(P.house.t), c * HOUSE_SEATS + k);
  out.firstRound = P.house.fr.some(([y, s, d]) => y === year && houseSeatRange(y, s)![0] + Math.max(0, d - 1) === k);
  return out;
}
/** A ciklus 435 nyertesének pártja egy-egy karakterrel. */
export function houseWinners(year: number): string | undefined { const c = P.house.y.indexOf(year); return c < 0 ? undefined : P.house.w.slice(c * HOUSE_SEATS, (c + 1) * HOUSE_SEATS); }
/** Egy szenátusi verseny: év, állam, osztály és az eredménysor (`special` = időközi). */
export interface SenateRace extends RaceRow { year: number; s: number; cls: number }
/** A szenátusi versenyek 2012–2024 között; év megadásával csak az adott ciklus. */
export function senateRaces(year?: number): SenateRace[] {
  const t = P.senate, yi = col(t.yi), s = col(t.s), d = col(t.d), r = col(t.r), tv = col(t.t), out: SenateRace[] = [];
  for (let i = 0; i < yi.length; i++) { const y = t.y[yi[i]]; if (year === undefined || y === year) out.push({ year: y, s: s[i], cls: +t.c[i], ...raceRow(t.w, t.h, t.f, d, r, tv, i) }); }
  return out;
}
/** Országos összesítő egy ciklusra. */
export interface CongressAggregate {
  year: number; races: number; specials: number; seatOnly: number; D: number; R: number; O: number;
  votesD: number; votesR: number; votesOther: number; votesTotal: number; noVote: number;
  incRan: number; incWon: number;
  /** Nyílt helyek: versenyek − induló hivatalban lévők − csak mandátumként ismert versenyek. */
  open: number;
  flips: number; noMajor: number; within5: number; within10: number;
  /** 20 százalékpontnál nagyobb különbségű versenyek száma. */
  over20: number;
  /** A győzelmi különbség mediánja, százalékpont. */
  medianMargin: number;
  /** Körzeti kilengés az előző választáshoz képest (csak a Képviselőháznál; becslés): az összehasonlítható körzetek száma (0 = nem számítható), a kétpárti demokrata arány változásának szórása és átlaga százalékpontban. */
  swingDistricts: number; swingSd: number; swingMean: number;
  /** Az újraindulási adatok dokumentáltak-e (FEC-jelző, 2002–2022), különben becsültek (1976–2000 tételesen javítva, 2024). */
  incDocumented: boolean; src: string;
}
function aggregate(a: AggTable, year: number): CongressAggregate | undefined {
  const k = a.y.indexOf(year); if (k < 0) return undefined;
  const races = a.n ? a.n[k] : a.D[k] + a.R[k] + a.O[k], seatOnly = a.so ? a.so[k] : 0;
  return { year, races, specials: a.sp ? a.sp[k] : 0, seatOnly, D: a.D[k], R: a.R[k], O: a.O[k], votesD: a.vd[k], votesR: a.vr[k], votesOther: a.vo[k], votesTotal: a.vt[k], noVote: a.nov[k],
    incRan: a.ir[k], incWon: a.iw[k], open: races - a.ir[k] - seatOnly, flips: a.fl[k], noMajor: a.nm[k], within5: a.m5[k], within10: a.m10[k], over20: a.m20[k], medianMargin: a.med[k] / 10,
    swingDistricts: a.swn ? a.swn[k] : 0, swingSd: a.sw ? a.sw[k] / 10 : 0, swingMean: a.swm ? a.swm[k] / 10 : 0, incDocumented: a.inc[k] === 'd', src: a.src[k] };
}
/** Az országos összesítők ciklusai (1976–2024). */
export function congressYears(): number[] { return P.hagg.y; }
/** A Képviselőház országos összesítője (435 rendes verseny). */
export function houseAggregate(year: number): CongressAggregate | undefined { return aggregate(P.hagg, year); }
/** A Szenátus országos összesítője (rendes és időközi versenyek együtt). */
export function senateAggregate(year: number): CongressAggregate | undefined { return aggregate(P.sagg, year); }
/** Harmadik párti és független győztesek: kamara, év, állam, körzet, név, a forrás pártcímkéje. */
export function otherWinners(): { chamber: string; year: number; s: number; district: number; name: string; label: string }[] {
  const o = P.oth, n = txt(o.n), p = txt(o.p); return o.y.map((year, i) => ({ chamber: o.o[i], year, s: o.s[i], district: o.d[i], name: n[i], label: p[i] }));
}

// ---------------------------------------------------------------- 2026
/** A Wikipédiából összeállított táblák: a 2026-os választások, a félidős mérleg és a 2026-os népszavazások. */
export type ElectionTable = 'senate2026' | 'governors2026' | 'house2026' | 'midterms' | 'ballotMeasures2026' | 'turnout';
const TABLE_SRC = (t: ElectionTable): string => ({ senate2026: P.y26.sen.src, governors2026: P.y26.gov.src, house2026: P.y26.house.src, midterms: P.mid.src, ballotMeasures2026: P.bm.src, turnout: P.turn.src })[t];
/** Egy tábla forrásazonosítója (a fejléc `sources` listájában). */
export function electionSource(t: ElectionTable): string { return TABLE_SRC(t); }
/** Egy tábla forrásának fajtája: `official` | `academic` | `tertiary`. A `doc` státusz csak ezzel együtt értelmezhető: a 2026-os táblák, a félidős mérleg és a népszavazások harmadlagosak. */
export function electionSourceKind(t: ElectionTable): string | undefined { const id = TABLE_SRC(t); return P.meta.sources.find((x) => x.id === id)?.kind; }
/** A 2026-os szenátusi versenyek (35); az arányok százalékban, `heldBy` a helyet a választás előtt birtokló párt. */
export function senate2026(): { s: number; cls: number; special: boolean; winner: string; party: string; pct: number; runnerUpParty: string; runnerUpPct: number; heldBy: string; incWon: boolean; flip: boolean }[] {
  const t = P.y26.sen, n = txt(t.n);
  return t.s.map((s, i) => ({ s, cls: +t.c[i], special: (t.f[i] & 1) > 0, winner: n[i], party: t.w[i], pct: t.p[i] / 10, runnerUpParty: t.u[i], runnerUpPct: t.q[i] / 10, heldBy: t.i[i], incWon: (t.f[i] & 2) > 0, flip: (t.f[i] & 4) > 0 }));
}
/** A 2026-os kormányzóválasztások (36 állam, DC polgármestere, 3 terület); az arányok százalékban. */
export function governors2026(): { s: number; kind: string; winner: string; party: string; pct: number; runnerUpParty: string; runnerUpPct: number; incWon: boolean; flip: boolean; runoff: boolean }[] {
  const t = P.y26.gov, n = txt(t.n);
  return t.s.map((s, i) => ({ s, kind: t.k[i], winner: n[i], party: t.w[i], pct: t.p[i] / 10, runnerUpParty: t.u[i], runnerUpPct: t.q[i] / 10, incWon: (t.f[i] & 2) > 0, flip: (t.f[i] & 4) > 0, runoff: (t.f[i] & 8) > 0 }));
}
/** A 2026-os képviselőházi választás országos adatai és az egységenkénti helymegoszlás. */
export function house2026(): Y26Table['house'] { return P.y26.house; }
/** A 2026-os szenátusi választás országos szavazatai és a Szenátus 2027-es összetétele. */
export function senate2026Totals(): { votes: number[]; comp27: number[] } { return { votes: P.y26.sen.votes, comp27: P.y26.sen.comp27 }; }

// ---------------------------------------------------------------- félidős mérleg, részvétel, mércék
/**
 * Félidős választások 1946–2026: az elnök pártja és mandátumváltozása a két házban (idézett tábla, harmadlagos forrás).
 * `houseByWinners`: a változás a csomag saját képviselőházi győztesszámaiból (1978-tól, előtte `null`); `corrected`: a képviselőházi sort a hivatalos eredmény váltotta fel (2006).
 */
export function midterms(): { year: number; party: string; house: number; senate: number; houseBefore: number; houseAfter: number; senateBefore: number; senateAfter: number; houseByWinners: number | null; corrected: boolean }[] {
  const m = P.mid;
  return m.y.map((year, i) => ({ year, party: m.pp[i], house: m.hc[i], senate: m.sc[i], houseBefore: m.hb[i], houseAfter: m.ha[i], senateBefore: m.sb[i], senateAfter: m.sa[i], houseByWinners: m.hw[i], corrected: m.fx.includes(year) }));
}
/** Országos részvétel: szavazat, szavazókorú népesség (ezer fő) és arány (százalék); a hiányzó év (2022) nem szerepel. */
export function turnout(): { year: number; kind: string; ballots: number; vapThousands: number; pctOfVap: number; selfReportedVap: number; selfReportedCitizens: number }[] {
  const t = P.turn; return t.y.map((year, i) => ({ year, kind: t.k[i], ballots: t.b[i], vapThousands: t.vap[i], pctOfVap: t.p[i] / 10, selfReportedVap: t.sr[i] / 10, selfReportedCitizens: t.sc[i] / 10 }));
}
/** Kalibrációs mércék (célértékek, becsült státusz); a szerkezetet az `ElectionsPack.bench` megjegyzése írja le. */
export function benchmarks(): Record<string, unknown> { return P.bench; }
/** Egy évenkénti mércesor (`presStates`, `presCounties` vagy `senatePresCorr`) oszlopai: `y` az évek, a többi kulcs évenkénti érték (`null` = nem számítható). */
export function benchmarkSeries(group: 'presStates' | 'presCounties' | 'senatePresCorr'): Record<string, (number | string | null)[]> | undefined {
  const g = P.bench[group] as { byYear?: Record<string, (number | string | null)[]> } | undefined; return g?.byYear;
}

// ---------------------------------------------------------------- népszavazások
/** Egy 2026-os tagállami népszavazás. */
export interface BallotMeasure {
  s: number; month: number; day: number;
  /** ref | init | veto | conv | auto. */
  kind: string;
  /** Témakód: a 12 szakpolitikai terület egyike, vagy gov (intézmények), fin (költségvetés, kötvény), oth; becslés. */
  topic: string;
  constitutional: boolean; bond: boolean; approved: boolean;
  /** Igen arány, százalék. */
  yesPct: number;
  /** Hivatalos megnevezés vagy üres. */
  id: string;
}
/** A 2026-os népszavazások, egység (gerincindex), azon belül a forrás sorrendje szerint. */
export function ballotMeasures2026(): BallotMeasure[] {
  const b = P.bm, s = col(b.s), dt = col(b.dt), k = col(b.k), tp = col(b.tp), fl = col(b.fl), yes = col(b.yes), id = txt(b.id);
  return Array.from(s, (x, i) => ({ s: x, month: Math.floor(dt[i] / 100), day: dt[i] % 100, kind: b.kinds[k[i]], topic: b.topics[tp[i]], constitutional: (fl[i] & 1) > 0, bond: (fl[i] & 2) > 0,
    approved: b.res[i] === '1', yesPct: yes[i] / 10, id: id[i] }));
}
