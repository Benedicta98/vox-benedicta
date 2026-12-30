/**
 * Az Egyesült Államok mély modelljének állapota (`World.us`). Egyszerű JSON, mint a világ többi része: menthető, elágaztatható, összehasonlítható.
 *
 * Alapelvek:
 *  - A statikus adat (határok, népességi és gazdasági profilok, dokumentált személyek és eredmények, szabályok) az adatcsomagban van (`data/usa`, elérése: `data.ts`),
 *    a mentésbe csak a szimuláció során változó állapot kerül. A sorrendek (tagállam, megye, város, körzet, hely) mindig az adatcsomag sorrendjei.
 *  - Három adatállapot: `doc` dokumentált tény, `est` modellbecslés, `sim` a szimuláció eredménye. A felület mindhármat megkülönbözteti.
 *  - Valós személy (`UsPerson.r`) neve, születési éve, neme és dokumentált pályája az adatcsomagból jön; a program nem rendel hozzá vonást, saját álláspontot,
 *    egészségi állapotot, botrányt, pártváltást, és a szimulációban csak semleges politikai esemény érheti (jelöltség, választási eredmény, kinevezés, megbízatás vége, távozás).
 *  - A nagy tömegű alsó szint (tagállami képviselők, megyei és városi tisztségek) tömörített oszlopokban áll; a névvel nyilvántartott személyek (A-szint) a `ppl` tárban.
 *    A többi tisztségviselő „lappangó”: pártja és megválasztásának éve tárolt, a személye a magból és a hely kulcsából számolt (people.ts: latent), így megtekintése nem változtat a világon.
 *  - Egy modul a saját fájljában, `declare module './types.ts'` bővítéssel vehet fel további, kizárólag opcionális mezőket; ezeket az első használat pótolja (`??=`).
 */
import type { PartyId } from '../world/types.ts';

/** Adatállapot: dokumentált tény, modellbecslés, szimulált érték. */
export type Src = 'doc' | 'est' | 'sim';
/** A politika szintje: szövetségi, tagállami, helyi. */
export type UsLevel = 'F' | 'S' | 'L';

/** Személy azonosítója: `r<sor>` valós (sor az adatcsomag személytáblájában), `f<n>` kitalált. A lappangó (nem tárolt) személy kulcsa `~`-vel kezdődik. */
export type Pid = string;
/**
 * Tisztségkulcs. `P` elnök, `VP` alelnök, `C:<kód>` kormánytag, `J:<n>` legfelsőbb bírósági hely (0 = főbíró), `H:<ÁL>-<n>` képviselőházi hely,
 * `D:<ÁL>` szavazati jog nélküli küldött, `S:<ÁL>-<osztály>` szenátusi hely, `G:` kormányzó, `LG:` kormányzóhelyettes, `AG:` főügyész, `SS:` államtitkár, `TR:` kincstárnok,
 * `AU:` számvevő, `SP:` oktatási vezető (mind `:<ÁL>`), `SU:<ÁL>-<hely>` és `SL:<ÁL>-<hely>` tagállami felső- és alsóházi hely, `SJ:<ÁL>` tagállami legfelsőbb bíró,
 * `CE:<megye>` megyei vezető, `SH:<megye>` seriff, `DA:<megye>` ügyész, `CB:<megye>` megyei testületi tag, `M:<város>` polgármester, `CC:<város>` városi tanácstag, `SB:<iskolakörzet>` iskolaszéki tag.
 * A megye, város és iskolakörzet az adatcsomag sorszáma.
 */
export type OfficeKey = string;

/** A 12 szakpolitikai terület (szövetségi és tagállami állás egyaránt 0…1, az irány-tengelyekkel azonos irányítással: 0 = baloldali/nyitott pólus, 1 = jobboldali/szigorú pólus). */
export const DOMAINS = ['tax', 'welfare', 'health', 'edu', 'labor', 'env', 'guns', 'repro', 'immig', 'justice', 'vote', 'civil'] as const;
export type Domain = (typeof DOMAINS)[number];

/** Pártkód a tömörített oszlopokban: a `PCH` egy karaktere a párt sorszámát adja a `UsState.par` tömbben; `_` független, `~` pártonkívüli tisztség, `-` betöltetlen, `?` nincs dokumentált adat. */
export const PCH = '0123456789abcdefghijklmnopqrstuvwxyz';

// ---------------------------------------------------------------- gyökér

export interface UsState {
  /** az állapot formátuma */
  v: 1;
  /** 1: a szövetségi réteget a mély modell viszi; 0: felfüggesztve (az alkotmányos rend megszakadt), a szövetségi tisztségeket az általános motor kezeli, a tagállami és helyi élet megy tovább */
  on: 0 | 1;
  off?: { d: number; why: string[] };
  /** a kezdőnap és az adatcsomag kezdőpontja (pl. `us-2027-01`) */
  d0: number; sc: string;
  /** az utolsó heti, havi és éves lépés napja */
  at: { w: number; m: number; y: number };
  env: UsEnv;
  /** pártok; a sorrend soha nem változik (a megszűnt párt is marad), mert a tömörített oszlopok sorszámmal hivatkoznak rá */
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
  /** a kezdőnap előtt eldőlt, de még hatályba nem lépett dokumentált változások, nap szerint rendezve */
  pend: UsPending[];
}

/** A kezdőnap előtt eldőlt, dokumentált változás: `k` fajtája (`congress` új kongresszus, `gov` kormányzói beiktatás, `leg` új törvényhozás, `seat` kinevezés vagy megüresedés), `key` az adatcsomagbeli tétel. */
export interface UsPending { d: number; k: string; key: string }

// ---------------------------------------------------------------- országos környezet

/**
 * Az országos politikai környezet. Háttér módban a mély modell maga számolja (elnöki megítélés, kormányzás kopása, félidős ellenhatás),
 * a játszott Egyesült Államokban a nemzeti választói modellből származik (link.ts: envFromNation). Minden verseny ezt használja.
 */
export interface UsEnv {
  d: number;
  /** pártonkénti országos eltolás a területi alapértékhez képest (log-hasznosság) */
  p: Record<PartyId, number>;
  /** a két legnagyobb országos párt (a tagállami eltolás iránya: az első javára pozitív) */
  top: [PartyId, PartyId];
  /** tagállamonkénti tartós eltérés az országos mozgástól (logit, a `top[0]` javára) */
  st: number[];
  /** az elnök megítélése 0…100 és összetevői [gazdaság, elégedettség, kezdeti bizalom, kopás, összezárás, leállás és válság, zaj] */
  ap: number; apd: number[];
  /** részvételi eltolás (logit) */
  to: number;
  /** havi sor a grafikonokhoz: [nap, a `top[0]` előnye százalékpontban, elnöki megítélés] */
  h: [number, number, number][];
}

// ---------------------------------------------------------------- pártok és áramlatok

export interface UsParty {
  /** `USA-0` demokraták, `USA-1` republikánusok (a motor pártjaival közös azonosító); csak a mély modellben létező párt: `us:<kód>` */
  id: PartyId;
  n: string; s: string; col: string;
  /** 1: a motor pártjai között is szerepel */
  eng: 0 | 1;
  /** 1: dokumentált, a kezdőnapon létező párt */
  real: 0 | 1;
  since: number; end?: number; into?: PartyId; from?: PartyId;
  /** csak ebben a tagállamban működő párt (sorszám), pl. Puerto Rico pártjai */
  only?: number;
  /** a program szerinti irány a négy tengelyen [gazdaság, társadalom, rend, nemzet] 0…1 és a stílus [demokratikus elkötelezettség, populizmus, radikalizmus] */
  pos: number[]; sty: number[];
  cur: UsCurrent[];
  /** országos szervezettség 0…1; hitelvesztés 0…1 (botrányok, kudarcok, megosztottság) */
  org: number; dis: number;
  /** az országos szavazatarány az utolsó képviselőházi választáson */
  v: number;
}

/**
 * Belső áramlat. `doc`: a dokumentált kongresszusi csoportosulás, amelyhez a kezdőnapi állapot igazodik (a besorolás modellbecslés).
 * `wb`: súlya a párt előválasztási szavazói között, `wo`: a tisztségviselők között (számolt), `w`: befolyása a programra (a párton belül összegük 1).
 * `reg`: területi eltolás a kilenc népszámlálási körzetben (log), `head`: vezető alakja (a felület csak kitalált szereplőt nevez meg), `mom`: lendület.
 */
export interface UsCurrent {
  id: string; n: string; doc?: string;
  pos: number[]; sty: number[];
  wb: number; wo: number; w: number;
  reg: number[];
  head?: Pid;
  since: number; mom: number;
  /** elvesztett jelölési küzdelmek halványuló száma (a kiválás egyik feltétele) */
  lost?: number;
}

// ---------------------------------------------------------------- személyek

/**
 * Névvel nyilvántartott személy. Valós: `r` (sor az adatcsomagban), a program nem tárol róla nevet, életkort, vonást. Kitalált: `n`, `sx` (1 = nő), `b` (születési év),
 * `g`: 14 karakter a 0…63 skálán (7 vonás az elitréteg sorrendjében, 4 saját irány, 3 stílus).
 * `p`: párt ('' = független, ekkor `cau` a frakció, amelyhez csatlakozik); `cu`: áramlat és a besorolás állapota (`cs`).
 * `car`: a szimulációban történt pályaállomások (a dokumentált előzmény az adatcsomagból jön).
 */
export interface UsPerson {
  id: Pid;
  r?: number;
  n?: string; sx?: 0 | 1; b?: number; g?: string;
  st: number; home?: number;
  p: PartyId; cau?: PartyId; cu?: string; cs?: Src;
  of?: OfficeKey; since?: number; until?: number;
  car: UsStation[];
  /** ismertség 0…1; megítélés a saját választói között 0…100; jelölti erő −1…1 (valós személynél mindig 0) */
  fame: number; ap: number; q: number;
  /** kampánykassza (log-egység), megnyert és elvesztett választások */
  wc?: number; w?: number; l?: number;
  /** a közéletből távozás napja; halál napja és folyamatban lévő botrány súlya (mindkettő csak kitalált szereplőnél) */
  out?: number; dead?: number; sc?: number;
  /** az utolsó érintettség napja (a tár ritkításához); a motor szereplőjének azonosítója a játszott Egyesült Államokban; 1: a játékos */
  seen?: number; a?: string; me?: 1;
}
/**
 * Pályaállomás: [nap, esemény, tisztségkulcs, kiegészítés]. Esemény: `E` megválasztották, `R` újraválasztották, `A` kinevezték, `C` megerősítették, `D` vereség az általános választáson,
 * `P` vereség az előválasztáson, `N` jelölt lett, `T` megbízatása lejárt (cikluskorlát), `X` távozott, `S` utódlás útján lépett hivatalba,
 * csak kitalált szereplőnél: `W` pártot váltott, `V` elmozdították, `Z` elhunyt, `Q` lemondott.
 */
export type UsStation = [number, string, OfficeKey, (string | number)?];

export interface UsPeople {
  /** névvel nyilvántartott személyek azonosító szerint */
  a: Record<Pid, UsPerson>;
  /** a kitalált személyek számlálója */
  n: number;
}

// ---------------------------------------------------------------- szövetségi szint

/** Egy tisztség betöltése: `h` a személy ('' = betöltetlen), `act`: megbízott, `by`: választás, kinevezés vagy utódlás útján. */
export interface UsOffice { h: Pid; p: PartyId; since: number; until?: number; act?: 1; by?: 'el' | 'app' | 'succ'; n?: number }
/** Kongresszusi hely. `m`: az utolsó választás különbsége a nyertes javára (arány), `n`: megnyert ciklusok száma, `vac`: megüresedés napja, `sp`: a kiírt időközi választás napja. */
export interface UsSeat { h: Pid; p: PartyId; since: number; m?: number; n?: number; vac?: number; sp?: number }
export interface UsSenSeat extends UsSeat { st: number; cl: 1 | 2 | 3; /** 1: kinevezett (nem választott) */ app?: 1 }
/** Kormánytag helye: `k` az adatcsomag tisztségkódja; `stt`: megerősített, megbízott, betöltetlen. */
export interface UsCabSeat { k: string; h: Pid; since: number; stt: 'conf' | 'act' | 'vac' }
export interface UsCommittee { k: string; ch: 'H' | 'S'; chair?: Pid; rank?: Pid; /** többségi és kisebbségi helyek */ r: [number, number] }

/**
 * Kongresszusi ügy. `k`: `law` törvényjavaslat, `approp` költségvetési törvény, `cr` átmeneti finanszírozás, `debt` adósságplafon, `nom` kinevezés megerősítése,
 * `amend` alkotmánymódosítás, `admit` tagállam felvétele, `rule` intézményi szabály (bírósági létszám, a Ház mérete, választási törvény), `imp` felelősségre vonás, `war` háborús felhatalmazás.
 * `dom`, `to`: az érintett terület és az új állás; `cut`: a szavazás vágópontja a gazdasági–társadalmi fő tengelyen (ettől balra, illetve jobbra szavaznak igennel: `side`).
 * `st`: `com` bizottság, `hf` képviselőházi szavazás, `sf` szenátusi szavazás, `cl` vitalezárás, `conf` egyeztetés, `pres` az elnök előtt, `ov` vétó felülbírálása.
 * `v`: szavazatok [igen, nem] szakaszonként és pártonként; `res`: `law`, `failed`, `vetoed`, `pocket`, `blocked` (obstrukció), `withdrawn`, `ok` (megerősítés, határozat).
 */
export interface UsMeasure {
  id: string; k: string; t: string; by: PartyId; cu?: string;
  dom?: number; to?: number; sz: number;
  cut?: number; side?: -1 | 1;
  d0: number; st: string; due: number;
  v?: Record<string, Record<PartyId, [number, number]>>;
  res?: string; d1?: number;
  why: string[]; fx?: string[];
  /** kapcsolódó tétel: kinevezésnél a személy és a tisztség, módosításnál a módosítás, a játszott országban a motor törvényjavaslata */
  nom?: { p: Pid; of: OfficeKey }; ref?: string; bill?: string;
}

/**
 * Szövetségi költségvetési folyamat. `stt`: `ok` elfogadott költségvetés, `cr` átmeneti finanszírozás, `lapse` leállás. `until`: eddig a napig van finanszírozás.
 * `shut`: folyamatban lévő leállás (kezdete, teljes vagy részleges, a közvélemény szerinti felelősség −1 az elnök pártja … +1 az ellenzék).
 * `dl`: az adósságplafon elérésének napja (0 = felfüggesztve), `dlc`: folyamatban lévő adósságplafon-válság; `hist`: [pénzügyi év, leállási napok].
 */
export interface UsBudget {
  fy: number; stt: 'ok' | 'cr' | 'lapse'; until: number;
  shut?: { from: number; k: 'full' | 'part'; blame: number };
  dl: number; dlc?: { from: number; sev: number };
  hist: [number, number][];
}

/** Legfelsőbb bírósági hely: `by` a kinevező elnök pártja (a hivatalban lévő bíráknál dokumentált tény). */
export interface UsJustice { h: Pid; by: PartyId; since: number; cj?: 1 }
/** Ügy a bíróság előtt. `k`: `fed` szövetségi–tagállami hatáskör, `elect` választási szabály, `exec` elnöki hatalom, `rights` jogok, `reg` szabályozás, `map` körzethatárok. `dir`: melyik irányba döntene a kérelem (a terület skáláján). */
export interface UsCase { id: string; k: string; t: string; d0: number; due: number; from?: string; dom?: number; dir: number; ref?: string; why: string[] }
export interface UsDecision { d: number; id: string; k: string; t: string; /** szavazatarány [többség, kisebbség] */ v: [number, number]; out: number; why: string[]; fx: string[] }
export interface UsCourt { j: UsJustice[]; doc: UsCase[]; dec: UsDecision[] }

/** Felelősségre vonási eljárás (csak kitalált tisztségviselő ellen). `stg`: `inq` vizsgálat, `house` képviselőházi szavazás, `trial` szenátusi tárgyalás. */
export interface UsImpeach { of: OfficeKey; p: Pid; d0: number; stg: 'inq' | 'house' | 'trial'; due: number; why: string[] }

export interface UsFederal {
  pres: UsOffice; vp: UsOffice;
  /** a futó elnöki ciklus: kezdete, vége, sorszáma */
  term: { from: number; until: number; no: number };
  cab: UsCabSeat[];
  /** képviselőházi helyek a hatályos körzetbeosztás sorrendjében (tagállam, azon belül körzetszám); küldöttek; szenátusi helyek (tagállam, osztály szerint) */
  hou: UsSeat[]; del: UsSeat[]; sen: UsSenSeat[];
  /** a kongresszus sorszáma és kezdete; a többségi párt kamaránként */
  cong: { no: number; from: number };
  ctl: { h: PartyId; s: PartyId };
  /** vezetők: `spk` házelnök, `hmaj`, `hmin`, `hwh` (többségi és kisebbségi vezető, többségi frakcióvezető-helyettes), `smaj`, `smin`, `swh`, `ppt` ideiglenes szenátusi elnök */
  lead: Record<string, Pid>;
  com: UsCommittee[];
  msr: UsMeasure[];
  /** lezárt ügyek (a legutóbbi 160) */
  done: UsMeasure[];
  /** a szövetségi szakpolitika állása területenként 0…1 */
  pol: number[];
  bud: UsBudget;
  sc: UsCourt;
  /** szövetségi–tagállami egyensúly területenként: 0 tagállami hatáskör … 1 szövetségi */
  pw: number[];
  imp?: UsImpeach;
  /** megerősítésre váró jelölések száma és a megerősítések átlagos ideje napban (a kormányzati kapacitás mutatója) */
  k?: { nomOpen: number; nomDays: number };
}

// ---------------------------------------------------------------- tagállamok

/**
 * Tagállami kamara tömörítve; a helyek sorrendje az adatcsomag körzet- és helysorrendje. `p`: helyenként egy pártkód (PCH);
 * `y`: helyenként két karakter, a megválasztás éve; `c`: helyenként az áramlat kódja (a párt áramlatainak sorszáma, `.` = nincs);
 * `r`: helyenként `1`, ha a kezdőnapi dokumentált képviselő ül a helyen; `h`: névvel nyilvántartott tagok (hely → személy).
 */
export interface UsChamber {
  k: 'U' | 'L'; n: number;
  p: string; y: string; c: string; r: string;
  h: Record<number, Pid>;
  /** többségi párt (`~` pártonkívüli kamara, `*` koalíció), helyek pártonként, a következő rendes választás napja */
  ctl: string; m: Record<PartyId, number>; up: number;
  /** vezetők: `spk` házelnök vagy a szenátus elnöke, `maj`, `min` */
  lead?: Record<string, Pid>;
}

/** Tagállami költségvetés. `rev`, `exp`: bevétel és kiadás a tagállami GDP arányában; `res`: tartalék a kiadás arányában; `tax`: [jövedelem, forgalom, társasági, egyéb] terhek a GDP arányában; `late`: határidőre el nem fogadott költségvetés. */
export interface UsStateBudget { fy: number; rev: number; exp: number; res: number; tax: number[]; late?: 1; cut?: number }

/** Tagállami népszavazás. `k`: `ref` törvényhozás által kiírt, `init` választói kezdeményezés, `veto` törvény elleni népszavazás, `recall` visszahívás, `conv` alkotmányozó gyűlés. `con`: 1 = alkotmánymódosítás. */
export interface UsBallot { id: string; st: number; k: string; t: string; con?: 1; day: number; dom?: number; to?: number; rule?: [string, number | string]; by?: string; need: number; sup: number; why: string[] }

export interface UsStateUnit {
  /** kétbetűs postai kód; a jogállás és a tagállammá válás napja (0: nem tagállam) */
  id: string; k: 'state' | 'dc' | 'terr'; adm: number;
  /** elektorok és képviselőházi helyek száma; népesség */
  ev: number; hs: number; pop: number;
  /** választott tisztségek: `G`, `LG`, `AG`, `SS`, `TR`, `AU`, `SP` (ahol létezik) */
  off: Record<string, UsOffice>;
  leg: UsChamber[];
  /** egységes kormányzás pártja ('' = megosztott) */
  tri: PartyId | '';
  /** a tagállami szakpolitika állása területenként 0…1; a közhangulat célértéke (termosztatikus) */
  pol: number[]; mood: number[];
  bud: UsStateBudget;
  /** gazdaság az országoshoz képest: növekedési többlet, munkanélküliség, jövedelemszint (ország = 1), nettó belföldi vándorlás (ezrelék/év) */
  eco: { g: number; u: number; inc: number; mig: number };
  /** szabályok, ahol eltérnek az adatcsomagtól (a szimulációban elfogadott reformok); kulcsok: rules.ts */
  ru: Record<string, number | string>;
  /** tagállami pártszervezetek: erő 0…1 és az áramlatok aránya (a párt `cur` sorrendjében) */
  org: Record<PartyId, { s: number; c: number[] }>;
  /** a kormányzó megítélése 0…100; a legfelsőbb bíróság összetétele (az első országos párt kinevezettjeinek vagy választottjainak aránya); konfliktus a szövetségi kormánnyal 0…1 */
  ap: number; ct: number; cf: number;
  /** kiírt népszavazások; az alkotmány elfogadott módosításainak száma a szimulációban */
  bm: UsBallot[]; am: number;
}

// ---------------------------------------------------------------- megyék, városok, iskolakörzetek

/**
 * Megyék és megfelelőik tömörítve (megyénként 1 vagy 2 karakter, az adatcsomag sorrendjében).
 * `de`: a megye tartós eltolódása (2 karakter, logit a `top[0]` javára), `pg`: népesség a kezdőnapi becsléshez képest (2 karakter, log-arány),
 * `bd`: a megyei testületben az első országos párt aránya (1 karakter; `?` nincs adat), `ex`, `sh`, `da`: a megyei vezető, a seriff és az ügyész pártkódja,
 * `y`: megválasztásuk éve tisztségenként (2 karakter), `fis`: költségvetési helyzet, `pol`: rendeleti irány (1-1 karakter), `h`: névvel nyilvántartott tisztségviselők.
 */
export interface UsCounties {
  de: string; pg: string; bd: string;
  ex: string; sh: string; da: string;
  y: { bd: string; ex: string; sh: string; da: string };
  fis: string; pol: string;
  h: Record<number, Record<string, Pid>>;
}

/** Nagyváros (a legalább százezer lakosú városok). `pol`: [közbiztonság, lakhatás és fejlesztés, adók, szolgáltatások] 0…1; `cb`: tanácsi helyek pártkódonként. */
export interface UsCity {
  m: UsOffice;
  cb: Record<string, number>;
  pol: number[];
  /** költségvetési egyenleg és adósság a bevétel arányában; a polgármester megítélése; konfliktus a tagállammal; népesség a kezdőnapi becsléshez képest */
  bal: number; debt: number; ap: number; cf: number; pg: number;
  /** a következő polgármester-választás napja */
  up: number;
}
/** Helyi népszavazás (kötvény, adó, alapokmány, visszahívás). */
export interface UsLocalRef { d: number; u: string; k: string; t: string; yes: number; ok: 0 | 1; why: string[] }

export interface UsLocal {
  /** nagyvárosok az adatcsomag sorrendjében */
  city: UsCity[];
  /** középvárosok tömörítve: polgármester pártkódja, megválasztás éve, a tanács első párti aránya, népesség, helyzet */
  t2: { m: string; y: string; cb: string; pg: string; fis: string };
  /** nagy iskolakörzetek tömörítve: a testület két tömbjének aránya, megválasztás éve, költségvetési helyzet, feszültség */
  sd: { b: string; y: string; fis: string; ten: string };
  /** névvel nyilvántartott helyi tisztségviselők tisztségkulcs szerint */
  h: Record<OfficeKey, Pid>;
  /** a legutóbbi helyi népszavazások */
  refs: UsLocalRef[];
}

// ---------------------------------------------------------------- választások

/** Jelölt. `p`: tárolt személy vagy lappangó jelölt kulcsa; `q`: erő, `m`: pénz; `s`: állás a saját mezőnyében; `pr`, `g`: előválasztási és általános választási arány. */
export interface UsCand { p: Pid; pa: PartyId; cu?: string; inc?: 1; q: number; m: number; s?: number; pr?: number; g?: number; out?: number; w?: 1 }
/**
 * Névvel követett verseny. `stg`: `field` jelöltállítás, `prim` előválasztás, `prun` előválasztási második forduló, `gen` általános választás, `run` második forduló,
 * `rec` újraszámlálás vagy jogvita, `done`. `u`: a területi egység (`st:<n>`, `cd:<n>`, `cty:<n>`, `city:<n>`, `us`).
 */
export interface UsRace {
  id: string; of: OfficeKey; lv: UsLevel; st: number; u: string;
  day: number; pd?: number; prd?: number; rd?: number;
  stg: string; sp?: 1; open?: 1;
  c: UsCand[];
  /** a várható különbség a `top[0]` javára (a felület besorolásához) */
  exp?: number;
  rc?: { from: number; due: number; m: number; k: 'auto' | 'req' | 'suit' };
  why?: string[];
}
/** Lezárt eredmény. `w`: a győztes (személy vagy lappangó kulcs), `sh`: [párt, arány] a legnagyobbak, `m`: különbség, `to`: részvétel, `inc`: `w` a hivatalban lévő nyert, `l` vesztett, `o` nyitott hely. */
export interface UsResult { d: number; of: OfficeKey; lv: UsLevel; st: number; w: Pid; wn?: string; wp: PartyId; sh: [PartyId, number][]; m: number; to: number; inc?: 'w' | 'l' | 'o'; flip?: [PartyId, PartyId]; sp?: 1; run?: 1; rc?: 1; why: string[] }

/** Elnökjelölési folyamat egy pártban. `c`: jelöltek küldöttszámmal; `stg`: `inv` láthatatlan előválasztás, `prim` előválasztási időszak, `conv` konvenció, `done`. */
export interface UsNomination {
  pa: PartyId; y: number; stg: string;
  c: (UsCand & { del: number; st: number[] })[];
  /** a hátralévő tagállami előválasztások: [nap, tagállam, küldöttek, fajta (`P` előválasztás, `C` jelölőgyűlés), elosztás (`p` arányos, `w` győztes mindent visz, `m` vegyes)] */
  cal: [number, number, number, string, string][];
  need: number; conv: number;
  nom?: Pid; vp?: Pid; ball?: number;
  why?: string[];
}

/** Az elektori eljárás a választás napjától a beiktatásig. `ev`: elektorok pártonként, `stv`: tagállamonkénti eredmény [nyertes párt, különbség], `stg`: `count` összesítés, `cert` hitelesítés, `meet` elektorok szavazása, `jan6` kongresszusi összeszámlálás, `cont` kongresszusi döntés, `done`. */
export interface UsEcProcess {
  y: number; d: number; stg: string;
  tk: { pa: PartyId; p: Pid; vp: Pid }[];
  ev: Record<PartyId, number>; pv: Record<PartyId, number>;
  stv: [PartyId, number][];
  /** vitatott tagállamok, hűtlen elektorok, kifogások */
  disp?: number[]; faith?: number; obj?: number;
  win?: PartyId; why: string[];
}

/**
 * Egy választási nap összesítése (a naptár és a mérések alapja). `k`: `pres`, `mid`, `odd`, `sp`. `h`, `s`: képviselőházi és szenátusi helyek a választás után,
 * `hv`: országos képviselőházi szavazatarányok, `ev`, `pv`: elektorok és országos elnöki szavazatarány, `gov`: kormányzók pártonként, `ch`: irányított tagállami kamarák,
 * `tri`: egységes kormányzású tagállamok, `to`: részvétel, `fl`: pártot váltó helyek [Ház, Szenátus, kormányzó, kamara], `inc`: [induló, újraválasztott] hivatalban lévők [Ház, Szenátus],
 * `open`, `close`: nyitott és 5 pontnál szorosabb képviselőházi helyek, `stm`: tagállamonkénti elnöki különbség (2 karakter).
 */
export interface UsCycle {
  y: number; d: number; k: string;
  h?: Record<PartyId, number>; s?: Record<PartyId, number>; hv?: Record<PartyId, number>;
  ev?: Record<PartyId, number>; pv?: Record<PartyId, number>; pw?: Pid;
  gov?: Record<PartyId, number>; ch?: Record<PartyId, number>; tri?: Record<PartyId, number>;
  to?: number; fl?: number[]; inc?: number[]; open?: number; close?: number; stm?: string;
  why?: string[];
}

/** Naptári tétel: [nap, fajta, kulcs]. A fajták és a kulcsok: calendar.ts. */
export type UsDue = [number, string, string];

export interface UsElections {
  /** nap szerint rendezett naptár */
  cal: UsDue[];
  races: UsRace[];
  nom: UsNomination[];
  ec?: UsEcProcess;
  /** a fontos lezárt eredmények (a régiek közül csak a fordulatok maradnak) és a választási napok összesítése */
  res: UsResult[]; hist: UsCycle[];
  /** a legutóbbi elnökválasztás megyei különbségei (2 karakter megyénként) a térképhez és az eltolódás méréséhez */
  cm?: string;
  /** a nap, amelyre az elnökválasztás már lefutott (a kétszeri futás ellen) */
  pd?: number;
}

// ---------------------------------------------------------------- körzetbeosztás

/**
 * Körzetbeosztás a térképi lapok (az adatcsomag legkisebb területi egységei) fölött. `base`: 1 = az adatcsomag dokumentált beosztása (ekkor `of` hiányzik).
 * `of`: laponként 2 karakter, a körzet sorszáma a tagállamon belül; `sp`: megosztott lapok [lap, körzet, ezrelék]; `n`: körzetek száma tagállamonként.
 * `by`: ki rajzolta tagállamonként [fajta (`L` törvényhozás, `C` bizottság, `J` bíróság), párt, év].
 */
export interface UsPlan { y: number; base: 0 | 1; of?: string; sp?: [number, number, number][]; n: number[]; by: Record<number, [string, PartyId | '', number]> }
/** Folyamatban lévő körzetrajzolás egy tagállamban. `k`: `cd` kongresszusi, `su`, `sl` tagállami kamara. */
export interface UsRedist { st: number; k: string; d0: number; due: number; a: string; pa: PartyId | ''; why: string[]; suit?: 1 }

export interface UsGeo {
  /** a kongresszusi körzetek beosztása; a tagállami kamarák beosztása csak ott, ahol eltér az adatcsomagtól (tagállam sorszáma szerint) */
  cd: UsPlan; su: Record<number, UsPlan>; sl: Record<number, UsPlan>;
  /** az utolsó népszámlálás éve és az akkor megállapított népesség tagállamonként */
  cen: number; cp: number[];
  rd: UsRedist[];
}

// ---------------------------------------------------------------- alkotmányos és intézményi evolúció

/**
 * Alkotmánymódosítás. `k`: tárgy (evolution.ts: AMENDMENTS), `stg`: `prop` a Kongresszus előtt, `rat` tagállami megerősítés, `ok`, `fail`, `exp` lejárt.
 * `rat`: megerősítő tagállamok sorszámai, `rej`: elutasítók; `no`: az elfogadott módosítás sorszáma.
 */
export interface UsAmendment { id: string; k: string; t: string; d0: number; stg: string; via: 'congress' | 'convention'; rat: number[]; rej: number[]; due: number; no?: number; d1?: number; why: string[]; fx?: string[] }
/** Reformmozgalom: tárgya, ereje 0…1, kezdete, az áramlat, amelyet létrehozott. */
export interface UsMovement { id: string; k: string; t: string; s: number; d0: number; cu?: string; why: string[] }
/** Alkotmányos válság. `k`: `ec` vitatott elnökválasztás, `court` a bíróság döntésének megtagadása, `debt` fizetésképtelenségi patthelyzet, `succ` utódlási vita. `sev`: súlyosság 0…1. */
export interface UsCrisis { k: string; d0: number; sev: number; stg: string; due: number; why: string[] }
/** Tagállam felvétele. `stg`: `vote` helyi népszavazás, `act` törvény a Kongresszus előtt, `ok`, `fail`. */
export interface UsAdmission { st: number; d0: number; stg: string; due: number; yes?: number; why: string[] }
/** Az intézményi változások története (a napló csak a legutóbbiakat őrzi, ez mindet). */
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
 * `fx`: következmények, `a`: érintett személyek, `p`: érintett pártok, `src`: dokumentált kezdeti változás vagy szimulált esemény, `wt`: súly 0…1 (a megőrzés rendje).
 */
export interface UsEntry { d: number; k: string; lv: UsLevel; u?: string; t: string; why: string[]; fx?: string[]; a?: Pid[]; p?: PartyId[]; src: 'doc' | 'sim'; wt: number }
export interface UsLog {
  e: UsEntry[];
  /** számlálók a mérésekhez (eseményfajtánként) */
  s: Record<string, number>;
}

// ---------------------------------------------------------------- játékos

/**
 * A játékos amerikai pályája (`Player.us`). `p`: a játékos személye; `race`: a futó versenye; `eff`: a heti kampánymunka megosztása
 * [adománygyűjtés, terepmunka, média, pártmunka]; `pend`: döntésre váró ügy (szavazás, aláírás vagy vétó, kinevezés, költségvetés); `log`: a pálya eseményei.
 */
export interface UsCareer {
  p: Pid;
  race?: string;
  eff: number[];
  pend?: { d: number; k: string; ref: string; t: string; opts: string[] };
  log: { d: number; t: string }[];
}
