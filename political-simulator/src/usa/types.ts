/**
 * Az Egyesült Államok mély modelljének állapota (`World.us`). Egyszerű JSON, mint a világ többi része: menthető, elágaztatható, összehasonlítható.
 *
 * Alapelvek:
 *  - A statikus adat (határok, népességi és gazdasági profilok, dokumentált személyek és eredmények, szabályok) az adatcsomagban van (`data/usa`, elérése: `data.ts`),
 *    a mentésbe csak a szimuláció során változó állapot kerül. A sorrendek (tagállam, megye, település, körzet, lap) mindig az adatcsomag sorrendjei; az adatcsomag
 *    azonosítóoszlopainak ujjlenyomata a mentés része (`pk`), eltérés esetén a mély modell leválik (link.ts: usDetach).
 *  - Adatállapot: `doc` dokumentált tény, `est` modellbecslés, `sim` a szimuláció eredménye; a forrás minősége külön betű (`Grade`). A felület mindet megkülönbözteti.
 *  - Valós személyről a program semmit nem tárol a szimulált pályaállomásain kívül (`UsRealStub`): neve, születési éve, pártja és dokumentált pályája az adatcsomagból jön
 *    (azonosító: `r` + az adatcsomag állandó kulcsa). Nincs róla ismertség, megítélés, jelölti erő, áramlat, vonás; a szimulációban csak a zárt eseménylista elemei érhetik
 *    (log.ts: valós személyt megnevező bejegyzés csak a típusos segédfüggvényekkel készülhet).
 *  - A tömeges alsó szint (tagállami képviselők, megyei és városi tisztségek, iskolaszékek) tömörített oszlopokban áll (cols.ts: COLS). A névvel tárolt kitalált személyek
 *    a `ppl.a` tárban vannak; a többi tisztségviselő „lappangó”: pártja, megválasztásának éve és eredete tárolt, a személye a magból és a hely kulcsából számolt
 *    (people.ts: latent), így megtekintése nem változtat a világon.
 *  - Minden mezőt egyetlen modul ír (a leírás mezőtáblája). Egy modul további, kizárólag opcionális állapotot csak a saját `UsExt` kulcsa alá vehet fel
 *    (`declare module './types.ts' { interface UsExt { <modul>?: … } }`); pótlás csak lépésben (`init`, `load`), megjelenítő függvényben soha.
 *  - Méretkorlátok: CAPS (a tests/usa-size.test.ts tárolónként ellenőrzi). A tárolt törtszámok legfeljebb négy tizedesre kerekítettek (util.ts: r4).
 */
import type { PartyId } from '../world/types.ts';

/** Adatállapot: dokumentált tény, modellbecslés, szimulált érték. */
export type Src = 'doc' | 'est' | 'sim';
/** A forrás minősége: `o` hivatalos elsődleges, `c` gondozott vagy tudományos gyűjtés, `x` külső tudományos becslés (Voteview), `t` harmadlagos (Wikipédia, Wikidata), `u` ellenőrizetlen (szabálytényként soha nem jelenik meg), `d` származtatott. */
export type Grade = 'o' | 'c' | 'x' | 't' | 'u' | 'd';
/** A politika szintje: szövetségi, tagállami, helyi. */
export type UsLevel = 'F' | 'S' | 'L';

/**
 * Személy azonosítója. `r<kulcs>`: valós (az adatcsomag állandó kulcsa: bioguide, Wikidata-azonosító vagy `x` + 8 hexa jegy); `f<n>`: tárolt kitalált személy;
 * `~<tisztségkulcs>@<év>`: lappangó tisztségviselő (az év a megszakítás nélküli szolgálat első megválasztásának éve azon a helyen); `~c:<verseny>#<k>`: lappangó jelölt.
 */
export type Pid = string;
/**
 * Tisztségkulcs. `P` elnök, `VP` alelnök, `C:<kód>` kormánytag, `J:<n>` legfelsőbb bírósági hely (0 = főbíró), `H:<ÁL>-<körzetszám>` képviselőházi hely
 * (az egyetlen körzetű tagállamé 1), `D:<ÁL>` szavazati jog nélküli küldött, `S:<ÁL>-<osztály>` szenátusi hely, `G:` az egység vezetője (kormányzó, a fővárosban polgármester),
 * `LG:` kormányzóhelyettes, `AG:` főügyész, `SS:` államtitkár, `TR:` kincstárnok, `AU:` számvevő, `SP:` oktatási vezető (mind `:<ÁL>`),
 * `SU:<ÁL>-<hely>` és `SL:<ÁL>-<hely>` tagállami felső- és alsóházi hely (a hely a kamara helysorszáma az adatcsomag sorrendjében, 0-tól),
 * `CE:<megye>` megyei vezető, `SH:<megye>` seriff, `DA:<megye>` ügyész, `CB:<megye>-<k>` megyei testületi hely, `M:<település>` polgármester,
 * `CC:<település>-<k>` városi tanácsi hely, `SB:<iskolakörzet>-<k>` iskolaszéki hely. A megye, település és iskolakörzet az adatcsomag sorszáma.
 * A hely a tartós azonosító: napló, eredmény és verseny mindig tisztségkulcsot tárol, soha tömbsorszámot.
 */
export type OfficeKey = string;
/** Betöltetlen tisztség, illetve betöltött, de nem dokumentált személy vagy párt jele a `UsOffice.h` és `.p` mezőben. */
export const VACANT = '';
export const UNKNOWN = '?';

/** A 12 szakpolitikai terület (szövetségi és tagállami állás egyaránt 0…1, az irány-tengelyekkel azonos irányítással: 0 = baloldali/nyitott pólus, 1 = jobboldali/szigorú pólus). */
export const DOMAINS = ['tax', 'welfare', 'health', 'edu', 'labor', 'env', 'guns', 'repro', 'immig', 'justice', 'vote', 'civil'] as const;
export type Domain = (typeof DOMAINS)[number];

/**
 * Pártkód a tömörített oszlopokban: a párt `ch` karaktere (PCH egy eleme, a párt megszűnése után újra kiosztható, miután az oszlopokból kikerült).
 * Jelek: `_` független, `~` pártonkívüli tisztség, `-` betöltetlen, `?` nincs dokumentált adat, `!` a tisztség az egységben nem létezik.
 */
export const PCH = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Méretkorlátok (darabszám; a napló és az eredmények szövegei rövidek: egy ok legfeljebb 120 karakter). */
export const CAPS = {
  /** tárolt kitalált személyek: hivatalban lévők, folyamatban lévő versenyek jelöltjei és hivatalba lépésre várók, várományosok (tisztség és verseny nélkül), visszavonultak; valós személyek pályacsonkjai */
  held: 1250, cand: 750, bench: 350, retired: 140, stubs: 700,
  /** pályaállomások személyenként (az újraválasztások egy számlálóba olvadnak) */
  car: 8,
  parties: 16, engParties: 6, currents: 8,
  done: 50, msr: 40, dec: 30, docket: 12,
  races: 220, res: 120, hist: 64, cal: 800, bh: 60,
  evoH: 80, am: 40, mv: 20,
  logF: 200, logS: 170, logL: 110, why: 4, fx: 3,
  refs: 40, envH: 240, careerLog: 80, bm: 3,
  /** bájtkorlátok a teljes `w.us` JSON-jára: induláskor, bármely január 1-jén, bármely napon */
  bytesStart: 1_000_000, bytesJan1: 1_600_000, bytesAny: 2_000_000,
} as const;

// ---------------------------------------------------------------- gyökér

/** Modulok saját, opcionális állapota (kulcs = a modul neve). A modul a saját fájljában bővíti ezt az interfészt. */
export interface UsExt { _?: never }

export interface UsState {
  /** az állapot formátuma */
  v: 2;
  /** a lappangó személyek és az egyszeri sorsolások magja (a világ elágaztatásakor sem változik) */
  seed: string;
  /** az adatcsomag változata, az azonosítótáblák hossza [személyek, megyék, települések, iskolakörzetek, lapok, kongresszusi körzetek, felsőházi helyek, alsóházi helyek] és ujjlenyomata */
  pk: { v: number; n: number[]; dig: string };
  /** 1: a szövetségi réteget a mély modell viszi; 0: felfüggesztve (az alkotmányos rend megszakadt): a szövetségi tisztségek üresek, a tagállami és helyi élet megy tovább */
  on: 0 | 1;
  off?: { d: number; why: string[] };
  /** 1: homokozóban módosított világ (a bejegyzések és a felület jelzik) */
  sb?: 1;
  /** a kezdőnap */
  d0: number;
  /** az utolsó heti, havi és éves lépés napja */
  at: { w: number; m: number; y: number };
  /** számlálók a számolt gyorsítótárak érvényesítéséhez: tisztségváltozások, a választói modell szerkezeti bemenetei */
  sv: number; vv: number;
  env: UsEnv;
  /** pártok; új párt a végére kerül, megszűnt párt a listában marad (`end`), amíg bármi hivatkozik rá */
  par: UsParty[];
  ppl: UsPeople;
  fed: UsFederal;
  /** 56 egység: az 50 tagállam, a főváros és az 5 terület, az adatcsomag sorrendjében */
  st: UsStateUnit[];
  cty: UsCounties;
  loc: UsLocal;
  el: UsElections;
  geo: UsGeo;
  evo: UsEvolution;
  log: UsLog;
  /** megválasztott, de még hivatalba nem lépett tisztségviselők, valamint a kezdőnap előtt eldőlt, még hatályba nem lépett dokumentált változások; nap szerint rendezve */
  nx: UsElect[];
  x?: UsExt;
}

/**
 * Hivatalba lépésre váró tétel. `of`: tisztségkulcs, vagy testület: `B:cong` (új Kongresszus), `B:leg:<ÁL>` (új tagállami törvényhozás).
 * `src`: `pend` = a kezdőnap előtt eldőlt változás (dokumentált választási eredményből vagy bejelentésből következő vetítés, `key` az adatcsomag tétele), `sim` = a szimulációban megválasztott vagy kinevezett.
 * `m`: a választási különbség (arány), `by`: választás, kinevezés vagy utódlás.
 */
export interface UsElect { d: number; of: OfficeKey; h: Pid; p: PartyId; by: 'el' | 'app' | 'succ'; src: 'pend' | 'sim'; m?: number; key?: string }

// ---------------------------------------------------------------- országos környezet

/**
 * Az országos politikai környezet (voters.ts írja). Minden verseny ezt használja.
 * A kétosztatú mennyiségek iránya mindig a `top[0]` javára pozitív; a `top` párost csak a voters.ts `rebaseTop` függvénye cserélheti, amely minden ilyen oszlopot egy lépésben átír.
 */
export interface UsEnv {
  d: number;
  /** pártonkénti országos eltolás a területi alapértékhez képest (log-hasznosság) */
  p: Record<PartyId, number>;
  /** a két országos tömb vezető pártja */
  top: [PartyId, PartyId];
  /** tagállamonkénti tartós eltérés az országos mozgástól (logit) és annak négyéves üteme (lassan visszatérő irányzat) */
  st: number[]; sl: number[];
  /** a pártkötődés súlya 0…1: mennyire dönt a párt területi alapértéke a jelölt saját tényezőivel szemben (a pártok programtávolságát követi) */
  pid: number;
  /** az elnöki munka megítélése a szimulációban 0…100 (a hivatalé, nem a személyé) és összetevői [gazdaság, elégedettség, kezdeti bizalom, kopás, összezárás, leállás és válság, túllövés, zaj] */
  ap: number; apd: number[];
  /** részvételi eltolás (logit) */
  to: number;
  /** a népességi dimenziók eszménypontjai a négy tengelyen (K×4, sorfolytonosan; a kezdőnapon a dokumentált 2024-es keresztmetszethez illesztett modellfeltevés) */
  V: number[];
  /** csoport–párt kötődés pártonként (K érték, lassan követi a programok közelségét) */
  T: Record<PartyId, number[]>;
  /** havi sor a grafikonokhoz: [nap, a `top[0]` előnye százalékpontban, elnöki megítélés] */
  h: [number, number, number][];
}

// ---------------------------------------------------------------- pártok és áramlatok

export interface UsParty {
  /** a motor pártazonosítójával azonos (`USA-0` demokraták, `USA-1` republikánusok, új párt: `USA-u<n>`); soha nem változik */
  id: PartyId;
  n: string; s: string; col: string;
  /** a párt kódja a tömörített oszlopokban (PCH egy karaktere) */
  ch: string;
  /** 1: a motor pártjai között is szerepel (legfeljebb CAPS.engParties) */
  eng: 0 | 1;
  /** 1: dokumentált, a kezdőnapon létező párt; `code`: az adatcsomag pártkódja (csak dokumentált pártnál) */
  real: 0 | 1; code?: string;
  since: number; end?: number; into?: PartyId; from?: PartyId;
  /** csak ebben a tagállamban működő párt (sorszám), pl. Puerto Rico pártjai */
  only?: number;
  /** a program szerinti irány a négy tengelyen [gazdaság, társadalom, rend, nemzet] 0…1 és a stílus [demokratikus elkötelezettség, populizmus, radikalizmus, jogállami elkötelezettség] 0…1 */
  pos: number[]; sty: number[];
  cur: UsCurrent[];
  /** országos szervezettség 0…1; hitelvesztés 0…1 (kudarcok, megosztottság, kitalált szereplők botrányai) */
  org: number; dis: number;
  /** az országos szavazatarány az utolsó képviselőházi választáson */
  v: number;
  /** 1: a fiktív világmodul pártja (csak jelölés: a motor egyik modulja sem olvassa) */
  fic?: 1;
}

/**
 * Belső áramlat (általános modellnévvel, pl. „progresszív szárny”; valós csoportosulás nevét nem viseli). `id`: egy karakter, a párton belül egyedi; megszűnt áramlat a listában marad (`end`).
 * `wb`: súlya a párt előválasztási szavazói között (a választói modellből), `wo`: a kitalált tisztségviselők között (számolt; a kezdőnapon a Voteview-sávokból képzett, összesített modellbecslés),
 * `w`: befolyása a programra (a párton belül az élők összege 1). `nb`: a fülke, amelyhez a párt választói között kötődik (négy tengely), `reg`: területi eltolás a kilenc népszámlálási körzetben (log),
 * `head`: vezető alakja (kizárólag kitalált személy), `mom`: lendület (felezési ideje legfeljebb két választási ciklus).
 */
export interface UsCurrent {
  id: string; n: string;
  pos: number[]; sty: number[]; nb: number[];
  wb: number; wo: number; w: number;
  reg: number[];
  head?: Pid;
  since: number; end?: number; mom: number;
  /** elvesztett jelölési küzdelmek halványuló száma (a kiválás egyik feltétele) */
  lost?: number;
}

// ---------------------------------------------------------------- személyek

/**
 * Tárolt kitalált személy. `g`: 14 karakter a 0…63 skálán (7 vonás az elitréteg sorrendjében, 4 saját irány, 3 stílus).
 * `p`: párt ('' = független, ekkor `cau` a frakció, amelyhez csatlakozik); `cu`: áramlata (a pártja áramlatának `id`-je).
 * `st`: tagállam (sorszám), `home`: megye (sorszám). `car`: pályaállomások (legfeljebb CAPS.car, a legrégebbi középsők kiesnek).
 * `lk`: a lappangó kulcs, amelyből a személy tárolttá vált (a korábbi megjelenítésekkel való egyezéshez).
 */
export interface UsPerson {
  id: Pid;
  n: string; sx: 0 | 1; b: number; g: string;
  st: number; home?: number;
  p: PartyId; cau?: PartyId; cu?: string;
  of?: OfficeKey; since?: number; until?: number;
  car: UsStation[];
  /** ismertség 0…1; megítélés a saját választói között 0…100; jelölti erő −1…1 */
  fame: number; ap?: number; q: number;
  /** kampánykassza (log-egység), megnyert és elvesztett választások */
  wc?: number; w?: number; l?: number;
  /** a közéletből távozás napja; halál napja; folyamatban lévő botrány súlya 0…1 */
  out?: number; dead?: number; sc?: number;
  /** az utolsó érintettség napja (a tár ritkításához); 1: a játékos */
  seen?: number; me?: 1;
  lk?: string;
  /** 1: a fiktív világmodul szereplője (csak jelölés: a motor egyik modulja sem olvassa) */
  fic?: 1;
}
/** Valós személy szimulált pályaállomásai (csak ha van ilyen). A hivatalát a tisztség tárolja; visszakeresése számolt mutatóval történik (seats.ts: officeOf). */
export interface UsRealStub { car: UsStation[]; out?: number; seen?: number }
/**
 * Pályaállomás: [nap, esemény, tisztségkulcs, kiegészítés]. Esemény: `E` megválasztották (kiegészítés: különbség ezrelékben), `R` újraválasztották (a nap az utolsó alkalomé, a kiegészítés az alkalmak száma),
 * `A` kinevezték, `C` megerősítették, `D` vereség az általános választáson, `P` vereség az előválasztáson, `N` jelölt lett, `T` megbízatása lejárt (cikluskorlát), `X` távozott hivatalából,
 * `S` utódlás útján lépett hivatalba; csak kitalált szereplőnél: `W` pártot váltott (kiegészítés: az új párt), `V` elmozdították, `Z` elhunyt, `Q` lemondott, `F` pártot alapított.
 * Valós személynél kizárólag: E, R, D, P, T, X, S.
 */
export type UsStation = [number, string, OfficeKey, (string | number)?];

export interface UsPeople {
  /** tárolt kitalált személyek azonosító szerint */
  a: Record<Pid, UsPerson>;
  /** valós személyek pályacsonkjai azonosító szerint */
  r: Record<Pid, UsRealStub>;
  /** a kitalált személyek számlálója */
  n: number;
}

// ---------------------------------------------------------------- szövetségi szint

/**
 * Egy tisztség betöltése: `h` a személy (VACANT = betöltetlen, UNKNOWN = betöltött, de nincs dokumentált személy), `p` a párt ('' független, UNKNOWN nem dokumentált),
 * `act`: megbízott, `by`: választás, kinevezés vagy utódlás útján, `doc`: 1 = a kezdőnapi dokumentált állapot (bármely szimulált változás törli).
 */
export interface UsOffice { h: Pid; p: PartyId; since: number; until?: number; act?: 1; by?: 'el' | 'app' | 'succ'; doc?: 1 }
/** Képviselőházi hely (vagy küldött). `st`, `d`: tagállam és körzetszám (a tartós azonosító: `H:<ÁL>-<d>`), `m`: az utolsó választás különbsége a nyertes javára (arány), `n`: megnyert ciklusok száma, `vac`: megüresedés napja, `sp`: a kiírt időközi választás napja. */
export interface UsSeat { h: Pid; p: PartyId; since: number; st: number; d: number; m?: number; n?: number; vac?: number; sp?: number; doc?: 1 }
/** Szenátusi hely. `app`: 1 = kinevezett (nem választott). A helyek a tagállamok felvételének sorrendjében állnak, soha nem rendeződnek újra. */
export interface UsSenSeat { h: Pid; p: PartyId; since: number; st: number; cl: 1 | 2 | 3; m?: number; n?: number; vac?: number; sp?: number; app?: 1; doc?: 1 }
/** Kormánytag helye: `k` az adatcsomag tisztségkódja; `stt`: megerősített, megbízott, betöltetlen. */
export interface UsCabSeat { k: string; h: Pid; since: number; stt: 'conf' | 'act' | 'vac'; doc?: 1 }
/**
 * Kongresszusi bizottság. `r`: a többségi és a kisebbségi oldal helyei; `m`: a két oldal tagjai a bizottsági szolgálati idő sorrendjében, szóközzel elválasztott személyazonosítók
 * (a kezdőnapon az adatcsomag dokumentált sorrendje, utána a csatlakozás rendje; kevesebb tag, mint hely = betöltetlen vagy nem dokumentált hely). Írója a congress.ts.
 */
export interface UsCommittee { k: string; ch: 'H' | 'S'; chair?: Pid; rank?: Pid; r: [number, number]; m: [string, string] }

/** Kongresszusi ügy fajtája: törvényjavaslat, költségvetési törvény, átmeneti finanszírozás, adósságplafon, költségvetési egyeztető eljárás (vitalezárás nélkül), kinevezés megerősítése, alkotmánymódosítás, tagállam felvétele, intézményi szabály, felelősségre vonás, háborús felhatalmazás, alelnök megerősítése. */
export type MeasureKind = 'law' | 'approp' | 'cr' | 'debt' | 'recon' | 'nom' | 'amend' | 'admit' | 'rule' | 'imp' | 'war' | 'vp';
/** Szakasz: bizottság, képviselőházi szavazás, szenátusi szavazás, vitalezárás, egyeztetés, az elnök előtt, vétó felülbírálása, lezárt. */
export type MeasureStage = 'com' | 'hf' | 'sf' | 'cl' | 'conf' | 'pres' | 'ov' | 'done';
/** Kimenet: törvény lett, elbukott, megvétózták, zsebvétó, obstrukció állította meg, visszavonták, megerősítés vagy határozat elfogadva, elutasítva. */
export type MeasureResult = 'law' | 'failed' | 'vetoed' | 'pocket' | 'blocked' | 'withdrawn' | 'ok' | 'no';
/**
 * Kongresszusi ügy. `ch`: az indító kamara; `dom`, `to`: az érintett terület és az új állás; `wt`: jelentőség 0…1; `cut`: a szavazás vágópontja a fő tengelyen
 * (ettől balra, illetve jobbra szavaznak igennel: `side`). `v`: szavazatok [igen, nem] szakaszonként és csoportonként – a csoport egy párt, vagy `oth`;
 * önálló cella csak legalább öt taggal vagy csupa kitalált taggal áll, és valós tagot tartalmazó cella nem egyhangú, hacsak a teljes kamara nem az (valós tag egyéni szavazata sem tárolva, sem megjelenítve nincs, és nem is következtethető ki).
 * `nom`: kinevezésnél a (mindig kitalált) jelölt és a tisztség; `ref`: kapcsolódó tétel (módosítás, felvétel, eljárás azonosítója); `rule`: intézményi szabálynál a kulcs és az új érték.
 */
export interface UsMeasure {
  id: string; k: MeasureKind; t: string; by: PartyId; cu?: string; ch: 'H' | 'S';
  dom?: number; to?: number; wt: number;
  cut?: number; side?: -1 | 1;
  d0: number; st: MeasureStage; due: number;
  v?: Record<string, Record<string, [number, number]>>;
  res?: MeasureResult; d1?: number;
  why: string[]; fx?: string[];
  nom?: { p: Pid; of: OfficeKey }; ref?: string; rule?: [string, number | string];
}

/**
 * Szövetségi költségvetési folyamat. `stt`: `ok` elfogadott költségvetés, `cr` átmeneti finanszírozás, `lapse` leállás. `until`: eddig a napig van finanszírozás.
 * `shut`: folyamatban lévő leállás (kezdete, teljes vagy részleges, a közvélemény szerinti felelősség −1 az elnök pártja … +1 az ellenzék).
 * `dl`: az adósságplafon elérésének napja (0 = felfüggesztve), `dlc`: folyamatban lévő adósságplafon-válság; `hist`: [pénzügyi év, leállási napok].
 * `rev`, `out`, `debt`, `lim`: bevétel, kiadás, adósság és adósságplafon a GDP arányában.
 */
export interface UsBudget {
  fy: number; stt: 'ok' | 'cr' | 'lapse'; until: number;
  shut?: { from: number; k: 'full' | 'part'; blame: number };
  dl: number; dlc?: { from: number; sev: number };
  hist: [number, number][];
  rev: number; out: number; debt: number; lim: number;
}

/** Legfelsőbb bírósági hely: `by` a kinevező elnök pártja (a hivatalban lévő bíráknál dokumentált tény). */
export interface UsJustice { h: Pid; by: PartyId; since: number; cj?: 1; doc?: 1 }
/** Ügy a bíróság előtt. `k`: `fed` szövetségi–tagállami hatáskör, `elect` választási szabály, `exec` elnöki hatalom, `rights` jogok, `reg` szabályozás, `map` körzethatárok. `dir`: melyik irányba döntene a kérelem (a terület skáláján), `from`: az egység vagy tétel, amelyből az ügy ered. */
export interface UsCase { id: string; k: 'fed' | 'elect' | 'exec' | 'rights' | 'reg' | 'map'; t: string; d0: number; due: number; from?: string; dom?: number; dir: number; ref?: string; why: string[] }
/**
 * Döntés. `out`: 1 = a kérelemnek helyt adott, −1 = elutasította. `v`: szavazatarány [többség, kisebbség] – csak akkor tárolt és megjelenített, ha minden bíró kitalált személy;
 * egyébként a döntés iránya a testület szintjén számolt modellfeltevés (a kinevező elnökök pártja szerinti összetételből), nem az egyes bírók álláspontja.
 */
export interface UsDecision { d: number; id: string; k: string; t: string; v?: [number, number]; out: -1 | 1; why: string[]; fx: string[] }
export interface UsCourt { j: UsJustice[]; doc: UsCase[]; dec: UsDecision[] }

/** Felelősségre vonási eljárás (csak kitalált tisztségviselő ellen). `stg`: `inq` vizsgálat, `house` képviselőházi szavazás, `trial` szenátusi tárgyalás. */
export interface UsImpeach { of: OfficeKey; p: Pid; d0: number; stg: 'inq' | 'house' | 'trial'; due: number; why: string[] }

export interface UsFederal {
  pres: UsOffice; vp: UsOffice;
  /** a futó elnöki ciklus: kezdete, vége, sorszáma */
  term: { from: number; until: number; no: number };
  cab: UsCabSeat[];
  /** képviselőházi helyek (tagállam, azon belül körzetszám szerint; a sorrend csak új Kongresszus megalakulásakor változhat), küldöttek, szenátusi helyek (felvételi sorrend, osztály) */
  hou: UsSeat[]; del: UsSeat[]; sen: UsSenSeat[];
  /** a Kongresszus sorszáma és kezdete; a többséget adó pártok kamaránként (több párt: koalíció; üres: nincs többség) */
  cong: { no: number; from: number };
  ctl: { h: PartyId[]; s: PartyId[] };
  /** vezetők: `spk` házelnök, `hmaj`, `hmin`, `hwh` (többségi és kisebbségi vezető, többségi frakcióvezető-helyettes), `smaj`, `smin`, `swh`, `ppt` ideiglenes szenátusi elnök */
  lead: Record<string, Pid>;
  com: UsCommittee[];
  msr: UsMeasure[];
  /** lezárt ügyek (CAPS.done) */
  done: UsMeasure[];
  /** a szövetségi szakpolitika állása területenként 0…1 */
  pol: number[];
  bud: UsBudget;
  sc: UsCourt;
  /** szövetségi–tagállami egyensúly területenként: 0 tagállami hatáskör … 1 szövetségi (lassan visszatér a kezdőértékhez) */
  pw: number[];
  imp?: UsImpeach;
}

// ---------------------------------------------------------------- tagállamok

/**
 * Tagállami kamara tömörítve; a helyek sorrendje az adatcsomag körzet- és helysorrendje (cols.ts). `p`: helyenként egy pártkód; `y`: két karakter, a megszakítás nélküli szolgálat első megválasztásának éve;
 * `o`: a tisztségviselő eredete (cols.ts: ORIGIN); `c`: az áramlat `id`-je (`.` = nincs, valós tagnál mindig az); `r`: `1` a kezdőnapi dokumentált képviselő ül a helyen, `0` szimulált betöltő,
 * `?` nincs dokumentált betöltő (a kezdőnapi névsor a kamara legutóbbi választása előtti: csak a dokumentált pártösszetétel ismert, a helyek pártja ehhez igazított modellbecslés az első szimulált választásig);
 * `h`: névvel nyilvántartott tagok (hely → személy: valós tag vagy tárolt kitalált személy). `ln`: körzetenként egy karakter, a körzet alapértékének eltolása a szimulált újrarajzolások óta (modellbecslés).
 * `nx`: a megválasztott, de még meg nem alakult összetétel és a megalakulás napja.
 */
export interface UsChamber {
  k: 'U' | 'L'; n: number;
  p: string; y: string; o: string; c: string; r: string;
  h: Record<number, Pid>;
  /** a többséget adó pártok (üres: nincs többség; `~`: pártonkívüli kamara), helyek pártkódonként (a jelek is: `-`, `?`, `_`), a következő rendes választás napja */
  ctl: string[]; m: Record<string, number>; up: number;
  /** vezetők: `spk` házelnök vagy a szenátus elnöke, `maj`, `min` (tárolt vagy lappangó személy) */
  lead?: Record<string, Pid>;
  ln?: string;
  nx?: { d: number; p: string; y: string; o: string; c: string; r: string; h: Record<number, Pid> };
}

/** Tagállami költségvetés. `rev`, `exp`: bevétel és kiadás a tagállami GDP arányában; `res`: tartalék a kiadás arányában; `tax`: [jövedelem, forgalom, társasági, egyéb] terhek a GDP arányában; `sh`: a kiadás megoszlása [oktatás, egészségügy, egyéb]; `late`: határidőre el nem fogadott költségvetés; `cut`: a legutóbbi megszorítás mértéke. */
export interface UsStateBudget { fy: number; rev: number; exp: number; res: number; tax: number[]; sh: number[]; late?: 1; cut?: number }

/**
 * Tagállami népszavazás. `k`: `ref` törvényhozás által kiírt, `init` választói kezdeményezés, `veto` törvény elleni népszavazás, `recall` visszahívás (csak kitalált tisztségviselő ellen), `conv` alkotmányozó gyűlés.
 * `con`: 1 = alkotmánymódosítás; `rule`: szabályváltozásnál a kulcs és az új érték; `of`: visszahívásnál a tisztség; `by`: a kezdeményező (párt, mozgalom vagy `leg`);
 * `need`: az elfogadáshoz szükséges arány; `sup`: a támogatottság jelenlegi becslése.
 */
export interface UsBallot { id: string; st: number; k: 'ref' | 'init' | 'veto' | 'recall' | 'conv'; t: string; con?: 1; day: number; dom?: number; to?: number; rule?: [string, number | string]; of?: OfficeKey; by?: string; need: number; sup: number; why: string[] }
/** Lezárt népszavazás (tagállami). */
export interface UsBallotRes { d: number; st: number; k: string; t: string; yes: number; ok: 0 | 1; why: string[] }

export interface UsStateUnit {
  /** kétbetűs postai kód; a jogállás és a tagállammá válás napja (0: nem tagállam) */
  id: string; k: 'state' | 'dc' | 'terr'; adm: number;
  /** elektorok és képviselőházi helyek száma a hatályos beosztás szerint; `evN`, `hsN`: a legutóbbi újraosztás szerinti, még nem hatályos számok; népesség */
  ev: number; hs: number; evN?: number; hsN?: number; pop: number;
  /** névvel követett választott tisztségek: `G`, `LG`, `AG`, `SS` (ahol létezik); hiányzó kulcs = a tisztség nem létezik */
  off: Record<string, UsOffice>;
  /** a kisebb, egész tagállamra szóló tisztségek tömörítve, sorrendben `TR`, `AU`, `SP`: pártkód (1-1 karakter) és megválasztás éve (2-2 karakter) */
  so: { p: string; y: string };
  leg: UsChamber[];
  /** egységes kormányzás pártja ('' = megosztott vagy nem értelmezhető) */
  tri: PartyId | '';
  /** a tagállami szakpolitika állása területenként 0…1; a közhangulat célértéke (termosztatikus) */
  pol: number[]; mood: number[];
  bud: UsStateBudget;
  /** gazdaság az országoshoz képest: növekedési többlet, munkanélküliség, jövedelemszint (ország = 1), nettó belföldi vándorlás (ezrelék/év) */
  eco: { g: number; u: number; inc: number; mig: number };
  /** szabályok, ahol eltérnek az adatcsomagtól (a szimulációban elfogadott reformok); kulcsok: rules.ts. `lock`: alkotmányba foglalt szabály – eddig a napig csak alkotmánymódosító népszavazás változtathatja */
  ru: Record<string, number | string>; lock?: Record<string, number>;
  /** tagállami pártszervezetek: erő 0…1 és az áramlatok aránya (a párt `cur` sorrendjében) */
  org: Record<PartyId, { s: number; c: number[] }>;
  /** a kormányzói munka megítélése 0…100 (a hivatalé); a legfelsőbb bíróság összetétele (a `top[0]` tömbhöz köthető bírák aránya, modellbecslés); konfliktus a szövetségi kormánnyal 0…1 */
  ap: number; ct: number; cf: number;
  /** kiírt népszavazások (CAPS.bm); az alkotmány elfogadott módosításainak száma a szimulációban */
  bm: UsBallot[]; am: number;
}

// ---------------------------------------------------------------- megyék, városok, iskolakörzetek

/** Helyenként vezetett testület oszlopai: pártkód (pártonkívüli testületben a tömb jele: `A` = a `top[0]`, `B` = a `top[1]` tömbhöz húzó, csak összesítve és becslésként megjelenítve), a megválasztás éve (2 karakter), eredet. */
export interface UsSeatCols { p: string; y: string; o: string }

/**
 * Megyék és megfelelőik tömörítve (megyénként 1 vagy 2 karakter, az adatcsomag sorrendjében; a tartományok és az egységek: cols.ts).
 * `de`, `ds`: a megye tartós eltolódása és annak üteme (logit a `top[0]` javára), `dx`: két népességi dimenzió elmozdulása a kezdőnap óta, `pg`: népesség a kezdőnapi becsléshez képest (log-arány),
 * `bd`: a megyei testületben a `top[0]` tömb aránya, `ex`, `sh`, `da`: a megyei vezető, a seriff és az ügyész pártkódja (`!`: nincs ilyen választott tisztség),
 * `y`, `o`: megválasztásuk éve és eredetük tisztségenként, `fis`: költségvetési helyzet, `pol`: rendeleti irány.
 * `bs`: a százezer lakos feletti megyék testületi helyei (megye → oszlopok), `h`: névvel nyilvántartott tisztségviselők (megye → tisztségfajta → személy).
 */
export interface UsCounties {
  de: string; ds: string; dx: string; pg: string; bd: string;
  ex: string; sh: string; da: string;
  y: { bd: string; ex: string; sh: string; da: string };
  o: { ex: string; sh: string; da: string };
  fis: string; pol: string;
  bs: Record<number, UsSeatCols>;
  h: Record<number, Record<string, Pid>>;
}

/** Nagyváros (a legalább százezer lakosú települések). `cs`: a tanács helyei; `pol`: [közbiztonság, lakhatás és fejlesztés, adók, szolgáltatások] 0…1; `al`: ha a vezető tisztsége egy másik kulcson él (a főváros: `G:DC`). */
export interface UsCity {
  m: UsOffice;
  cs: UsSeatCols;
  /**
   * a városvezetés mutatói egyetlen szövegben, négy tizedesre pontosan (olvasás és írás: cols.ts: `cityFin`): a négy rendeleti irány (`pol`), a költségvetési egyenleg (`bal`) és az adósság (`debt`) a bevétel arányában,
   * a polgármesteri munka megítélése (`ap`), konfliktus a tagállammal (`cf`)
   */
  fin: string;
  /** népesség a kezdőnapi becsléshez képest (log-arány) */
  pg: number;
  /** a következő polgármester-választás napja */
  up: number;
  al?: OfficeKey;
}
/** Helyi népszavazás (kötvény, adó, alapokmány, visszahívás). `u`: a területi egység kulcsa. */
export interface UsLocalRef { d: number; u: string; k: string; t: string; yes: number; ok: 0 | 1; why: string[] }

export interface UsLocal {
  /** nagyvárosok az adatcsomag sorrendjében (a településlista első szakasza) */
  city: UsCity[];
  /** közép- és kisvárosok tömörítve (a településlista további szakaszai): polgármester pártkódja, megválasztás éve, eredete, a tanácsban a `top[0]` tömb aránya, népesség, költségvetési helyzet */
  t2: { m: string; y: string; o: string; cb: string; pg: string; fis: string };
  /** iskolakörzetek: a testületi helyek egybefűzve (körzetenkénti eltolás az adatcsomagból), körzetenként költségvetési helyzet és feszültség */
  sb: UsSeatCols & { fis: string; ten: string };
  /** névvel nyilvántartott helyi tisztségviselők tisztségkulcs szerint (a nagyvárosok polgármesterén kívül) */
  h: Record<OfficeKey, Pid>;
  /** a legutóbbi helyi népszavazások (CAPS.refs) */
  refs: UsLocalRef[];
}

// ---------------------------------------------------------------- választások

/**
 * Jelölt. `p`: tárolt vagy valós személy (követett versenyben lappangó kulcs nem állhat); `pa`: párt; `fu`: további pártok, amelyek sorát a jelölt viszi (ahol a szabály engedi);
 * `q`: erő, `m`: pénz (valós jelöltnél 0, illetve szerkezeti érték); `s`: állás a saját mezőnyében; `pr`, `g`: előválasztási és általános választási arány; `out`: visszalépés napja (csak kitalált).
 */
export interface UsCand { p: Pid; pa: PartyId; fu?: PartyId[]; cu?: string; inc?: 1; q: number; m: number; s?: number; pr?: number; g?: number; out?: number; w?: 1 }
/** A verseny szakasza: jelöltállítás, előválasztás, előválasztási második forduló, általános választás, második forduló, újraszámlálás vagy jogvita, lezárt. */
export type RaceStage = 'field' | 'prim' | 'prun' | 'gen' | 'run' | 'rec' | 'done';
/**
 * Névvel követett verseny. `u`: a területi egység (`us`, `st:<n>`, `cd:<ÁL>-<d>`, időközi képviselőházi választásnál `cd0:<ÁL>-<d>` az ülésező Kongresszus körzete, `cty:<n>`, `pl:<n>`); `exp`: a várható különbség a `top[0]` javára (a felület besorolásához);
 * `rc`: újraszámlálás vagy jogvita; `me`: 1 = a játékos versenye.
 */
export interface UsRace {
  id: string; of: OfficeKey; lv: UsLevel; st: number; u: string;
  day: number; pd?: number; prd?: number; rd?: number;
  stg: RaceStage; sp?: 1; open?: 1; me?: 1;
  c: UsCand[];
  exp?: number;
  rc?: { from: number; due: number; m: number; k: 'auto' | 'req' | 'suit' };
  why?: string[];
}
/** Lezárt eredmény (pártonkívüli tisztségnél `wp` és az `sh` pártjai helyén `~` áll). `w`: a győztes; `wn`: a neve, ha nem valós személy (a tár ritkítása után is megmarad); `sh`: [párt, arány] a legnagyobbak, `m`: különbség, `to`: részvétel, `inc`: `w` a hivatalban lévő nyert, `l` vesztett, `o` nyitott hely. */
export interface UsResult { d: number; of: OfficeKey; lv: UsLevel; st: number; w: Pid; wn?: string; /** a győztes a fiktív világmodul jelölését viseli (`UsPerson.fic`): a név a személy törlése után is jelölve marad */ fic?: 1; wp: PartyId; sh: [PartyId, number][]; m: number; to: number; inc?: 'w' | 'l' | 'o'; flip?: [PartyId, PartyId]; sp?: 1; run?: 1; rc?: 1; why: string[] }

/** Elnökjelölési folyamat egy pártban. `c`: jelöltek (mindig kitalált személyek, kivéve az újraindulásra jogosult hivatalban lévő elnököt) küldöttszámmal; `stg`: `inv` láthatatlan előválasztás, `prim` előválasztási időszak, `conv` konvenció, `done`. */
export interface UsNomination {
  pa: PartyId; y: number; stg: 'inv' | 'prim' | 'conv' | 'done';
  c: (UsCand & { del: number; st: number[] })[];
  /** a hátralévő tagállami előválasztások: [nap, tagállam, küldöttek, fajta (`P` előválasztás, `C` jelölőgyűlés), elosztás (`p` arányos, `w` győztes mindent visz, `m` vegyes)] */
  cal: [number, number, number, string, string][];
  need: number; conv: number;
  nom?: Pid; vp?: Pid; ball?: number;
  why?: string[];
}

/**
 * Az elektori eljárás a választás napjától a beiktatásig. `ev`: elektorok pártonként, `stv`: tagállamonkénti eredmény [nyertes párt, különbség], `sev`: az elektorait megosztó tagállamok elosztása,
 * `stg`: `count` összesítés, `cert` hitelesítés, `meet` elektorok szavazása, `jan6` kongresszusi összeszámlálás, `cont` kongresszusi döntés, `done`.
 */
export interface UsEcProcess {
  y: number; d: number; stg: 'count' | 'cert' | 'meet' | 'jan6' | 'cont' | 'done';
  tk: { pa: PartyId; p: Pid; vp: Pid }[];
  ev: Record<PartyId, number>; pv: Record<PartyId, number>;
  stv: [PartyId, number][];
  sev?: Record<number, Record<PartyId, number>>;
  /** vitatott tagállamok, hűtlen elektorok, kifogások */
  disp?: number[]; faith?: number; obj?: number;
  win?: PartyId; why: string[];
}

/**
 * Egy választási nap összesítése (a naptár és a mérések alapja). `k`: `pres`, `mid`, `odd`, `sp`. `h`, `s`: képviselőházi és szenátusi helyek a választás után,
 * `hv`: országos képviselőházi szavazatarányok, `ev`, `pv`: elektorok és országos elnöki szavazatarány, `gov`: kormányzók pártonként, `ch`: irányított tagállami kamarák,
 * `tri`: egységes kormányzású tagállamok, `to`: részvétel, `fl`: pártot váltó helyek [Ház, Szenátus, kormányzó, kamara], `inc`: hivatalban lévők [Ház induló, Ház újraválasztott, Szenátus induló, Szenátus újraválasztott],
 * `open`, `close`: nyitott és 5 pontnál szorosabb képviselőházi helyek, `unc`: ellenjelölt nélküli képviselőházi helyek, `stm`: tagállamonkénti elnöki különbség (2 karakter), `enp`: a pártok effektív száma a képviselőházi szavazatok szerint.
 */
export interface UsCycle {
  y: number; d: number; k: 'pres' | 'mid' | 'odd' | 'sp';
  h?: Record<PartyId, number>; s?: Record<PartyId, number>; hv?: Record<PartyId, number>;
  ev?: Record<PartyId, number>; pv?: Record<PartyId, number>; pw?: Pid;
  gov?: Record<PartyId, number>; ch?: Record<PartyId, number>; tri?: Record<PartyId, number>;
  to?: number; fl?: number[]; inc?: number[]; open?: number; close?: number; unc?: number; stm?: string; enp?: number;
  why?: string[];
}

/** Naptári tételek fajtái (calendar.ts: DUE_ORDER adja az azonos napra eső tételek sorrendjét). */
export type DueKind =
  | 'plan' | 'pend' | 'term' | 'sess' | 'pprim' | 'prim' | 'prun' | 'conv' | 'gen' | 'runoff' | 'special' | 'local' | 'cert' | 'recount'
  | 'ecmeet' | 'eccount' | 'contingent' | 'inaug' | 'fund' | 'debt' | 'census' | 'apport' | 'redist' | 'scterm' | 'rat' | 'ballot';
/** Naptári tétel: [nap, fajta, kulcs]. */
export type UsDue = [number, DueKind, string];

export interface UsElections {
  /** naptár, rendezve: nap, a fajta sorszáma (DUE_ORDER), kulcs; legfeljebb 26 hónapra előre */
  cal: UsDue[];
  races: UsRace[];
  nom: UsNomination[];
  ec?: UsEcProcess;
  /** a fontos lezárt eredmények (a régiek közül csak a fordulatok maradnak) és a választási napok összesítése */
  res: UsResult[]; hist: UsCycle[];
  /** a legutóbbi elnökválasztás megyei különbségei (2 karakter megyénként) a térképhez és az eltolódás méréséhez */
  cm?: string;
  /** az utolsó két képviselőházi választás különbségei helyenként (2 karakter, a `fed.hou` akkori sorrendjében, a `top[0]` javára) */
  hm?: { y: number; m: string }[];
  /** lezárt tagállami népszavazások (CAPS.bh) */
  bh: UsBallotRes[];
}

// ---------------------------------------------------------------- körzetbeosztás

/**
 * Kongresszusi körzetbeosztás a térképi lapok (az adatcsomag legkisebb területi egységei) fölött.
 * `base`: 1 = az adatcsomag dokumentált beosztása (az oszlopok hiányoznak); 0 = szimulált beosztás; 2 = határok nélküli korabeli beosztás (történelmi kezdőév: csak `n` és `ln` ismert).
 * `of`: laponként 2 karakter, a körzet száma a tagállamon belül; `sp`: a két körzet között megosztott lapok ritka listája, laponként 6 karakter (3: a lap sorszáma, 2: a második körzet, 1: az oda eső népesség aránya; plan.ts: `splitsOf`, `packSplits`),
 * lapsorszám szerint növekvő sorrendben; `o2`, `fr`: ugyanez sűrű oszlopként (minden laphoz 2, illetve 1 karakter, `~~` = nincs) – a rajzolás egy tagállamra ezt adja, a tárolt beosztás a ritka alakot használja;
 * `ln`: körzetenként 2 karakter, a körzet eltérése a tagállam alapértékétől (csak `base` = 2 mellett); `n`: körzetek száma tagállamonként.
 * `by`: ki rajzolta tagállamonként [fajta (`L` törvényhozás, `C` bizottság, `J` bíróság), párt, év].
 */
export interface UsPlan { y: number; base: 0 | 1 | 2; of?: string; sp?: string; o2?: string; fr?: string; ln?: string; n: number[]; by: Record<number, [string, PartyId | '', number]> }
/** Folyamatban lévő körzetrajzolás egy tagállamban. `k`: `cd` kongresszusi, `su`, `sl` tagállami kamara; `a`: a rajzoló (`L` törvényhozás, `C` bizottság, `J` bíróság); `pa`: az irányító párt. */
export interface UsRedist { st: number; k: 'cd' | 'su' | 'sl'; d0: number; due: number; a: 'L' | 'C' | 'J'; pa: PartyId | ''; why: string[]; suit?: 1 }

export interface UsGeo {
  /** a hatályos kongresszusi beosztás; `nx`: az elfogadott, a következő Kongresszustól hatályos beosztás (a jelöltállítás már ezt használja a `from` naptól) */
  cd: UsPlan; nx?: { cd: UsPlan; from: number };
  /** az utolsó népszámlálás éve és az akkor megállapított népesség egységenként */
  cen: number; cp: number[];
  rd: UsRedist[];
}

// ---------------------------------------------------------------- alkotmányos és intézményi evolúció

/**
 * Alkotmánymódosítás. `k`: tárgy (evolution.ts: AMENDMENTS), `stg`: `app` tagállami kérelmek gyűlnek alkotmányozó gyűlésre, `prop` a Kongresszus előtt, `rat` tagállami megerősítés, `ok`, `fail`, `exp` lejárt.
 * `app`: a gyűlést kérő tagállamok; `rat`: megerősítő tagállamok sorszámai, `rej`: elutasítók; `no`: az elfogadott módosítás sorszáma.
 */
export interface UsAmendment { id: string; k: string; t: string; d0: number; stg: 'app' | 'prop' | 'rat' | 'ok' | 'fail' | 'exp'; via: 'congress' | 'convention'; app?: number[]; rat: number[]; rej: number[]; due: number; no?: number; d1?: number; why: string[]; fx?: string[] }
/** Reformmozgalom: tárgya, ereje 0…1, kezdete, az áramlat, amelyet létrehozott (`párt/áramlat`). */
export interface UsMovement { id: string; k: string; t: string; s: number; d0: number; cu?: string; why: string[] }
/** Alkotmányos válság. `k`: `ec` vitatott elnökválasztás, `court` a bíróság döntésének megtagadása, `debt` fizetésképtelenségi patthelyzet, `succ` utódlási vita, `shut` elhúzódó leállás. `sev`: súlyosság 0…1. */
export interface UsCrisis { k: 'ec' | 'court' | 'debt' | 'succ' | 'shut'; d0: number; sev: number; stg: string; due: number; why: string[] }
/** Tagállam felvétele. `stg`: `vote` helyi népszavazás, `act` törvény a Kongresszus előtt, `ok`, `fail`. */
export interface UsAdmission { st: number; d0: number; stg: 'vote' | 'act' | 'ok' | 'fail'; due: number; yes?: number; why: string[] }
/** Az intézményi változások története. */
export interface UsEvoEvent { d: number; k: string; t: string; lv: UsLevel; st?: number; why: string[]; fx: string[] }

export interface UsEvolution {
  /** felgyűlt nyomás tárgyanként; lezárt kérdések: eddig a napig nem kerülnek újra napirendre */
  q: Record<string, number>; shut: Record<string, number>;
  am: UsAmendment[];
  /** az utolsó elfogadott alkotmánymódosítás sorszáma */
  n: number;
  /** szövetségi szabályok, ahol eltérnek az adatcsomagtól; kulcsok: rules.ts */
  ru: Record<string, number | string>;
  mv: UsMovement[];
  cr?: UsCrisis;
  adm: UsAdmission[];
  h: UsEvoEvent[];
}

// ---------------------------------------------------------------- oksági napló

/**
 * Naplóbejegyzés. `k`: eseményfajta (log.ts: KINDS), `u`: tagállam kódja vagy helyi egység kulcsa, `t`: szöveg, `why`: okok a szimuláció állapotából (számokkal),
 * `fx`: következmények, `a`: érintett személyek, `o`: érintett tisztségek – a szövegekben `{p0}`, `{p1}` …, illetve `{o0}`, `{o1}` … helyőrzők állnak, a név és a tisztség megnevezése megjelenítéskor kerül a helyükre (log.ts: render),
 * `p`: érintett pártok, `src`: `doc` dokumentált kezdőállapot, `pend` a kezdőnap előtt eldőlt változás hatályba lépése (dokumentált eredményből következő vetítés),
 * `sim` szimulált esemény, `user` a játékos vagy a homokozó beavatkozása; `wt`: súly 0…1 (a megőrzés rendje).
 */
export interface UsEntry { d: number; k: string; lv: UsLevel; u?: string; t: string; why: string[]; fx?: string[]; a?: Pid[]; o?: OfficeKey[]; p?: PartyId[]; src: 'doc' | 'pend' | 'sim' | 'user'; wt: number }
export interface UsLog {
  e: UsEntry[];
  /** számlálók a mérésekhez (eseményfajtánként) */
  s: Record<string, number>;
  /** a motor hírei közé idén továbbadott kiemelt tételek száma és az év; a tartalmi őr által visszatartott szövegek száma */
  fw: number; fy: number; bad: number;
  /** az utolsó nap, amelynek kiemelt bejegyzései már a motor hírei közé kerültek (régi mentésben hiányzik) */
  fd?: number;
}

// ---------------------------------------------------------------- játékos

/**
 * A játékos amerikai pályája (`Player.us`; minden mezőjét a career.ts írja). `p`: a játékos (mindig kitalált) személye; `race`: a futó versenye (versenyazonosító, elnökjelölési küzdelemben `P@<év>`);
 * `eff`: a heti munka megosztása [adománygyűjtés, terepmunka, média, pártmunka] (összegük 1); `pend`: döntésre váró ügy, `more`: a mögötte várakozó további ügyek (legfeljebb négy); `log`: a pálya eseményei (CAPS.careerLog; `m`: mérföldkő – tisztség, jelöltség, választási eredmény, pártváltás –, ezek maradnak meg tovább).
 * `q0`: a jelölti erő a pálya kezdetén (a kampánymunkával szerezhető többlet ehhez képest korlátos); `of`: a legutóbb észlelt tisztsége; `rs`: a verseny legutóbb észlelt szakasza;
 * `at`: a legutóbbi alkalom napja teendőfajtánként (a gyakoriság korlátja; `d<terület>`: tagállami törvény a területen); `ask`: a már feltett kérdések azonosítói (a legutóbbi 24); `end`: a pálya lezárulása (a játékos elhunyt) – a visszavonulást
 * a személy `out` mezője jelzi, onnan újabb indulással vissza lehet térni.
 */
export interface UsCareer {
  p: Pid;
  race?: string; rs?: string;
  eff: number[];
  pend?: UsChoice; more?: UsChoice[];
  log: { d: number; t: string; m?: 1 }[];
  q0: number; d0: number; of?: OfficeKey;
  at: Record<string, number>; ask: string[];
  end?: { d: number; k: 'dead' };
}
/**
 * Döntésre váró ügy: `k` fajtája (`vote` szavazás, `sign` aláírás vagy vétó, `nom` kinevezés, `budget` költségvetési döntés, `run` indulás), `ref` a tétel azonosítója, `opts` a választható lehetőségek kódjai és feliratai
 * (kinevezésnél a kód a kitalált jelölt személyazonosítója; a nevét a felület a people.ts `nameOf` függvényével írja ki), `why`: az állapotból vett okok, `due`: a döntés utolsó napja, `def`: határidő után ez a lehetőség érvényesül.
 * `dom`, `to`: tagállami törvénynél a terület és a javasolt új állás.
 */
export interface UsChoice { d: number; k: 'vote' | 'sign' | 'nom' | 'budget' | 'run'; ref: string; t: string; opts: [string, string][]; due: number; def: string; why: string[]; dom?: number; to?: number }

/**
 * A játékos és a homokozó parancsai (career.ts, sandbox.ts: usExec). Valós személyt célzó parancs, valós személy más tisztségbe ültetése vagy pártjának módosítása mindig elutasítva.
 * Pálya: `start` (kitalált szereplő létrehozása, vagy `pid` megadásával egy meglévő kitalált személy átvétele; `as`: `seat` egy testületi helyen, `run` jelöltként az `of` tisztség következő választásán; `of` nélkül a szint első betölthető helyén),
 * `effort`, `run` (indulás egy tisztségért), `withdraw`, `choose` (a függő döntés; `ref`: a várakozó ügyek egyike), `sponsor` (javaslat egy területen), `stance` (végrehajtó tisztségben: napirendi cél; nagyváros polgármesterénél rendeleti kezdeményezés, ott `dom` a rendeleti terület sorszáma, local.ts: CITY_DIMS), `current` (áramlat választása),
 * `switch` (pártváltás), `found` (pártalapítás), `retire`.
 * Homokozó (`sb-`): szabály átírása; kitalált személy ültetése egy helyre (`pid`: meglévő kitalált személy); párt irányának és szervezettségének, áramlat súlyának, lendületének és irányának állítása; országos hangulat és tagállami pártállás
 * eltolása; az elnöki hivatal megítélésének és a gazdaság pillanatnyi állapotának állítása; esemény kiváltása (sandbox.ts: SB_EVENTS; `of`: tisztség, `sub`: az esemény tárgya); új párt; tagállami felvétel kezdeményezése.
 */
export type UsCommand =
  | { c: 'start'; lv: UsLevel; as?: 'seat' | 'run'; of?: OfficeKey; st: number; party: PartyId; name: string; sx: 0 | 1; b: number; cu?: string; pid?: Pid }
  | { c: 'effort'; eff: number[] }
  | { c: 'run'; of: OfficeKey }
  | { c: 'withdraw' }
  | { c: 'choose'; opt: string; ref?: string }
  | { c: 'sponsor'; dom: number; dir: -1 | 1 }
  | { c: 'stance'; dom: number; to: number }
  | { c: 'current'; cu: string }
  | { c: 'switch'; party: PartyId }
  | { c: 'found'; name: string }
  | { c: 'retire' }
  | { c: 'sb-rule'; scope: number; key: string; v: number | string }
  | { c: 'sb-seat'; of: OfficeKey; party: PartyId; pid?: Pid }
  | { c: 'sb-party'; party: PartyId; pos?: number[]; org?: number }
  | { c: 'sb-current'; party: PartyId; cu: string; w?: number; mom?: number; pos?: number[] }
  | { c: 'sb-env'; party: PartyId; shift: number }
  | { c: 'sb-lean'; st: number; party: PartyId; shift: number }
  | { c: 'sb-ap'; shift: number }
  | { c: 'sb-eco'; growth?: number; unemp?: number; infl?: number }
  | { c: 'sb-event'; k: string; st?: number; of?: OfficeKey; party?: PartyId; sub?: string }
  | { c: 'sb-found'; name: string; pos: number[]; sty?: number[]; only?: number }
  | { c: 'sb-admit'; st: number };
