/**
 * A zenei felsőoktatási világ állapota: egyetlen egyszerű JSON (a GPS világállapotának mintájára). Menthető, elágaztatható, összehasonlítható.
 * Két belépési pont módosítja: tick(m) egy napot léptet, exec(m, parancs) a játékos döntését hajtja végre.
 * Jelölések: `q` = dokumentált valós személy vagy intézmény Wikidata-azonosítója; `est` = becsült vagy modellből származó kiinduló érték.
 */
import type { RngState } from '../engine/index.ts';
import type { Major, Prog } from './dims.ts';

export type PersonId = string; export type InstId = string; export type DeptId = string; export type Iso = string;

// ---------------------------------------------------------------- személyek
export interface StudentState {
  prog: Prog; /** évfolyam a képzésen belül (1-től) */ year: number; since: number; teacher: PersonId | null;
  credits: number; /** tanulmányi átlag 1…5 */ gpa: number; /** költségtérítéses */ fee: boolean; /** ösztöndíj 0…1 */ schol: number;
  stress: number; /** külföldi részképzés: fogadó intézmény és a hazatérés napja */ exch?: { at: InstId; until: number };
  /** versenyeredmények pontszáma, koncertek, saját művek */ comps: number; concerts: number; works: number; /** ismételt félévek */ rep: number;
}
export interface TeacherState {
  /** 0 tanársegéd … 3 egyetemi tanár, 4 emeritus */ rank: number; since: number; rankSince: number; /** tanítványok száma */ load: number;
  /** tanítási módszer és a vele töltött hónapok */ method: string; mexp?: number; /** pedagógiai iskola (áramlat) az intézményen belül */ school?: string;
  office?: 'rector' | 'vice' | 'dean' | 'head'; /** rektorhelyettesi terület vagy a vezetett egység */ of?: string; senator?: boolean; guest?: boolean;
  concerts: number; works: number; /** elnyert pályázatok */ grants: number; /** a legutóbbi külső ajánlat napja */ offer?: number;
}
export interface AlumState { path: string; since: number; /** siker a saját pálya mércéjén 0…1 */ success: number; from: InstId | null; deg: Prog; /** a pálya állomásai röviden */ peak: number; abroad?: boolean }
export interface P {
  id: PersonId; name: string; sex: 0 | 1; born: number; home: Iso;
  /** valós személy azonosítója az adatbázisban; a generált szereplőknél nincs */ q?: string; /** a születési év nem dokumentált: szimulációs feltevés */ ageEst?: boolean;
  kind: 'student' | 'teacher' | 'alum' | 'gone'; inst: InstId | null; dept: DeptId | null; major: Major;
  /** képességek (SKILLS sorrendje) és jellemvonások (TRAITS sorrendje), 0…1 */ sk: number[]; tr: number[];
  /** adottság: a képességek elérhető felső határa; rejtett */ talent: number;
  /** saját pedagógiai álláspont (PDIMS sorrendje); csak generált szereplőnek van, valós személy a tanszéke vonalán áll */ pos?: number[];
  /** művészeti érdeklődés stíluskörönként (STYLES sorrendje), összege 1 */ taste: number[];
  /** szakmai profil (ADIMS sorrendje): szimulált állapot; null = ismeretlen. Valós személynél a kezdőérték a dokumentált megnyilvánulásokból számolt modellbecslés, a dokumentált érték maga a kutatási rétegben marad. */ ap?: (number | null)[];
  fame: number; sat: number; rel: Record<PersonId, number>;
  /** életpálya-napló: [nap, szöveg]; minden bejegyzés szimulált esemény */ log: [number, string][];
  /** a tanára(i) a tanulmányok alatt: a tanár–tanítvány leszármazáshoz */ masters?: PersonId[];
  s?: StudentState; t?: TeacherState; a?: AlumState; you?: boolean;
  /** a szimulációból való kilépés napja és oka (visszavonulás, pályaelhagyás; generált szereplőnél haláleset is) */ end?: [number, string];
}

// ---------------------------------------------------------------- intézmény
export interface Dept {
  id: DeptId; name: string; majors: Major[]; fac: string; head: PersonId | null; /** részesedés a felvételi helyekből */ share: number;
  /** a tanszék pedagógiai profilja (a tagok befolyással súlyozott átlaga) */ pos: number[]; founded: number; /** tantervi eltérés az intézményitől területenként */ cur?: number[];
  /** a tanszéken támogatott módszer */ method?: string; closed?: number; /** a megnevezés és a szakok dokumentált szervezeti egységből valók (kutatási réteg) */ doc?: boolean; /** összevonásból vagy átalakulásból: az elődök */ from?: DeptId[];
}
export interface Policy {
  /** tantervi kreditarányok (AREAS sorrendje, összeg 1) */ cur: number[]; /** heti egyéni óra percben */ lesson: number;
  adm: { /** felvételi ponthatár 0…1 */ thr: number; /** a felvételi részek súlya: technika, zeneiség, elmélet, kreativitás (összeg 1) */ w: number[]; /** külföldi hallgatók megcélzott aránya */ intl: number; /** költségtérítéses helyek aránya */ fee: number; /** felvehető létszám évente (képviselt fő) */ seats: number };
  exam: { /** a vizsgák szigora 0…1 */ strict: number; /** külső zsűritagok aránya */ jury: number; /** a diplomakoncert kötelező részei: kamaramű, saját mű vagy rögtönzés, tanítási bemutató */ dipl: [boolean, boolean, boolean] };
  /** mesterkurzusok évente */ mc: number; /** a hallgatók mekkora hányada mehet részképzésre évente */ exch: number;
  /** tandíj a költségtérítéses hallgatónak (millió/év) */ tuition: number; /** ösztöndíjkeret a kiadások arányában */ schol: number; /** bérszint az országos oktatói átlaghoz */ pay: number;
  /** a szabad keret felosztása: hangszerek, karbantartás, digitális fejlesztés, könyvtár, koncertélet, nemzetközi programok (összeg 1) */ alloc: number[];
  /** intézményi módszertámogatás: 1 = kísérlet, 2 = bevezetve */ methods: Record<string, number>;
  /** rektori megbízás hossza években és az újraválaszthatóság */ term: number; maxTerms: number;
  /** műsor- és repertoárpolitika: a populáris (pop, rock, elektronikus) és a filmzenei művek aránya a hangverseny- és vizsgaműsorokban (0…0,3), a műfajközi projektek támogatása (0 nincs, 1 alkalmi, 2 rendszeres) */ rep: { pop: number; film: number; cross: number };
}
export interface Hall { name: string; seats: number; cond: number; q?: string }
export interface Project { id: string; kind: 'hall' | 'rooms' | 'instr' | 'library' | 'digital' | 'building' | 'newhall'; name: string; cost: number; paid: number; start: number; months: number; left: number; /** külső forrás aránya */ grant: number }
export interface Infra {
  halls: Hall[]; /** gyakorlótermek száma (képviselt) és állapota */ rooms: number; roomCond: number;
  /** hangszerpark: darabszám a létszámhoz mérten (1 = elegendő) és minőség */ instrN: number; instr: number;
  /** könyvtár és kottatár gyűjteménye, digitális eszközök szintje, épületállapot (0…1) */ lib: number; digital: number; build: number; projects: Project[];
}
/** Egy év pénzforgalma sorokra bontva (millió helyi pénznem). */
export interface Budget { state: number; tuition: number; found: number; donors: number; concerts: number; grants: number; other: number; pay: number; admin: number; schol: number; instr: number; maint: number; digital: number; library: number; prod: number; intl: number; invest: number; interest: number }
export interface Fin { cash: number; debt: number; /** alapítványi vagyon */ endow: number; cur: Budget; last: Budget | null; /** évenként: év, bevétel, kiadás, egyenleg, nettó vagyon (készpénz − adósság) */ hist: [number, number, number, number, number][]; /** megszorítás van érvényben */ austerity?: number }
export interface Proposal {
  id: string; inst: InstId; kind: string; by: PersonId | null; day: number; due: number; title: string; why: string; data: Record<string, unknown>;
  /** elmozdulás a pedagógiai térben, ha elfogadják (PDIMS sorrendje) */ shift: number[]; /** éves költség (millió), előjeles */ cost: number;
  state: 'open' | 'passed' | 'failed' | 'withdrawn'; /** igen, nem, tartózkodás, és (műfaji kérdésnél) azok száma, akik nem szavaztak, mert a kérdésben nincs ismert álláspontjuk */ votes?: [number, number, number, number?]; /** akik nem szavaztak: a kérdésben nincs ismert (dokumentált) álláspontjuk */ unk?: PersonId[]; /** név szerinti szavazatok: 1 igen, −1 nem, 0 tartózkodás */ roll?: Record<PersonId, number>; /** a játékos szavazata vagy döntése kell */ mine?: boolean; level: 'senate' | 'rector' | 'dept'; /** homokozó-beavatkozás döntötte el, nem szavazás */ forced?: boolean;
}
export interface Election { day: number; office: string; of?: string; /** jelöltek: azonosító, név, szavazatok fordulónként */ cands: { id: PersonId; name: string; votes: number[]; prog: string }[]; winner: PersonId | null; note?: string; /** a fenntartó felülbírálta a testület döntését */ override?: boolean }
export interface School { id: string; name: string; head: PersonId | null; pos: number[]; share: number; since: number; /** arány évenként */ hist: number[] }
export interface Partner { with: InstId; kind: 'exchange' | 'joint'; since: number; /** az együttműködés mélysége 0…1 */ v: number }
export interface Inst {
  id: InstId; name: string; short: string; city: string; iso: Iso; founded: number; /** dokumentált intézmény azonosítója; a játékban alapítottaknál nincs */ q?: string; /** a játékban alapított intézmény alapítója */ founder?: PersonId;
  /** a kiinduló létszám- és pénzügyi adatok becslések */ est: boolean; /** az első számú vezető korabeli, dokumentált megnevezése magyar köznévi alakban (igazgató, főigazgató, elnök, dékán); ha nincs megadva: rektor */ head?: string; /** magánintézmény: nincs állami normatíva */ priv?: boolean;
  /** képviseleti súly: egy szimulált hallgató, illetve oktató ennyi tényleges főt képvisel */ ws: number; wt: number;
  rector: PersonId | null; rectorSince: number; rectorTerms: number; nextRector: number; vices: Record<string, PersonId | null>; deans: Record<string, PersonId | null>;
  depts: Dept[]; senate: PersonId[]; senateUntil: number; pol: Policy; infra: Infra; fin: Fin;
  /** intézményi pedagógiai profil */ pos: number[]; pos0: number[]; schools: School[]; partners: Partner[];
  /** presztízs 0…1, a végzettek minősége, hallgatói és oktatói elégedettség */ prestige: number; quality: number; ssat: number; tsat: number;
  /** igazgatási egységek szolgáltatási szintje 0…1: tanulmányi hivatal, gazdasági vezetés */ adminQ: { study: number; fin: number };
  /** az állami normatíva egy képviselt hallgatóra (millió/év, a kezdő árszinten) és a bérköltség alapja */ norm: number; wage: number; cur: string;
  proposals: Proposal[]; elections: Election[]; /** évenkénti idősorok */ ser: Record<string, number[]>; serFrom: number;
  /** gyors hozzáférés: a jelenlegi hallgatók és oktatók azonosítói */ students: PersonId[]; teachers: PersonId[]; closed?: number; seq: number;
  /** az idei felvételi: jelentkezők, felvettek (képviselt fő) */ adm?: { y: number; app: number; in: number; intl: number; thr: number };
  /** halmozott mutatók az évzáráshoz */ acc: Record<string, number>;
}

// ---------------------------------------------------------------- környezet, művészeti élet, krónika
/** Egy ország környezete a zenei intézmények szemszögéből. Önálló módban a saját modell lépteti, összekapcsolt módban a GPS világából származik. */
export interface Ctx {
  iso: Iso; /** kormány sorszáma és hivatalba lépése */ gov: number; govSince: number; /** a kormány viszonya a kultúrához és a felsőoktatáshoz (−1…1), kulturális nyitottsága (0…1) */ cult: number; edu: number; lib: number;
  /** éves infláció és reálnövekedés */ infl: number; growth: number; /** árszint a kezdethez képest */ price: number;
  /** kulturális és felsőoktatási költségvetés reálindexe (1 = kiinduló szint) */ cultB: number; eduB: number;
  /** felsőoktatási autonómia, kulturális szabadság, nemzetközi nyitottság (0…1) */ auton: number; freedom: number; open: number;
  /** a 18–24 éves korosztály létszámindexe (1 = kiinduló szint) */ youth: number; src: 'own' | 'gps'; /** dokumentált kiinduló érték éve (V-Dem), ha van */ doc?: number;
  /** a legutóbbi oktatáspolitikai reform napja és szövege */ reform?: [number, string];
}
/** A zenei intézmények összesített visszahatása egy országra (éves). */
export interface Feedback { /** kulturális élet élénksége, oktatási színvonal, nemzetközi presztízs (0…1) */ culture: number; edu: number; prestige: number; hist: [number, number, number, number][] }
export interface Ensemble { id: string; name: string; kind: string; members: PersonId[]; inst: InstId | null; since: number; quality: number; fame: number; concerts: number; ended?: number }
export interface Work { id: string; day: number; by: PersonId; title: string; style: number; q: number; inst: InstId | null; prem?: boolean }
export interface Method {
  id: string; name: string; by: PersonId | null; since: number; /** beépített vagy a játékban létrehozott */ built?: boolean; desc: string;
  /** hol áll a pedagógiai térben (az első öt dimenzió és a technológia) */ pos: number[];
  /** hatás a képességek fejlődésére (SKILLS sorrendje; 1 = semleges) */ fx: number[]; /** hatás az elégedettségre és a terhelésre */ well: number; stress: number;
  /** mennyi tanári felkészültség kell hozzá (pedagógiai készség küszöbe) */ need: number; /** óraigény a szokásoshoz képest */ time: number;
}
export type ChronKind = 'lead' | 'elect' | 'reform' | 'dept' | 'fin' | 'art' | 'intl' | 'ctx' | 'career' | 'found' | 'infra' | 'staff' | 'sandbox';
export interface Chron { day: number; kind: ChronKind; text: string; inst?: InstId; who?: PersonId[]; /** súly 0…1: a régi, kis súlyú bejegyzések kikerülnek */ w: number }
export interface Thread { id: string; kind: string; inst: InstId; stage: number; day: number; next: number; actors: PersonId[]; data: Record<string, number | string>; over: boolean }
export interface Option { id: string; label: string; hint?: string }
export interface Decision { id: string; day: number; due: number; inst: InstId; kind: string; title: string; body: string; options: Option[]; data: Record<string, unknown> }
export interface Player {
  id: PersonId; log: { day: number; text: string }[]; inbox: Decision[]; /** havi cselekvési pontok */ actions: number;
  /** a hallgató időbeosztása: gyakorlás, kamarazene, elmélet, alkotás, kapcsolatépítés (összeg 1) */ focus: number[];
  /** folyamatban lévő pályázatok */ apps: { kind: string; inst: InstId; of?: string; day: number }[]; /** a szürke hétköznapokat a gép viszi */ auto: boolean; founded?: InstId;
  /** megfigyelő módban a karaktert a gép viszi: itt marad meg, mire volt állítva előtte a gépi döntés */ was?: boolean;
}
export interface Command { k: string; [x: string]: unknown }
export interface Settings { /** eseménysűrűség szorzója */ events: number; /** megálljon-e az idő döntésnél */ pause: boolean }
/** Összekapcsolás a GPS 2.0 világával: melyik politikai világhoz tartozik ez a zenei világ. */
export interface Link { kind: 'gps'; world: string; seed: string; /** a legutóbb átvett GPS-nap */ day: number; /** a visszahatás legutóbbi átadásának éve */ fb?: number }
export interface MWorld {
  format: number; dataVersion: string; seed: string; id: string; parent: string | null; mode: 'play' | 'observer';
  /** homokozó: a szabályokat megkerülő beavatkozások engedélyezettek; minden beavatkozás „Homokozó:” jelzéssel kerül a krónikába */ sandbox?: boolean;
  day: number; start: number; rng: Record<string, RngState>;
  focus: InstId; insts: Record<InstId, Inst>; people: Record<PersonId, P>;
  ctx: Record<Iso, Ctx>; /** országok közti viszony −100…100, kulcs 'AAA|BBB' ábécérendben */ rel: Record<string, number>;
  /** a stíluskörök világtrendje (összeg 1) */ trend: number[]; methods: Record<string, Method>; ensembles: Ensemble[]; works: Work[];
  chron: Chron[]; threads: Thread[]; feedback: Record<Iso, Feedback>;
  /** világszintű évsorok: rangsorok, mobilitás */ ser: Record<string, number[]>; /** nemzetközi rangsor: intézmény és pontszám */ rank: [InstId, number][];
  /** a pályák megoszlása a legutóbbi öt végzős évfolyamban és az összesített számlálók */ stats: Record<string, number>;
  player: Player | null; commands: { day: number; c: Command }[]; settings: Settings; seq: number; link?: Link;
}
