/** A világ teljes állapota egyszerű JSON: menthető, elágaztatható, összehasonlítható. */
import type { RngState } from '../core/rng.ts';
import type { UsCareer, UsState } from '../usa/types.ts';

export type Mode = 'real' | 'alt' | 'sandbox' | 'observer';
export type CountryId = string;
export type PartyId = string;
export type ActorId = string;

/** Az adat eredete: dokumentált tény, becslés, vagy a játék által létrehozott érték. */
export type Provenance = 'documented' | 'estimate' | 'simulated';
export interface Sourced { value: number; date: string; source: string; status: Provenance }

export type SystemKind = 'parliamentary' | 'monarchy' | 'presidential' | 'semipresidential' | 'directorial' | 'oneparty' | 'absolute' | 'theocratic' | 'transitional';
export type ElectoralKind = 'hu' | /** a 2011 előtti magyar rendszer (1989. évi XXXIV. törvény) */ 'hu89' | 'fptp' | 'tworound' | 'irv' | 'pr' | 'pr_regional' | 'mmp' | 'parallel' | 'none';

export interface ChamberSpec { name: string; seats: number; termMonths: number; elected: boolean }
export interface InstitutionSpec {
  version: string; source: string;
  system: SystemKind; federal: boolean;
  lower: ChamberSpec; upper: ChamberSpec | null;
  electoral: { kind: ElectoralKind; formula: 'dhondt' | 'saintelague' | 'hare' | 'droop'; threshold: number; smcSeats: number; listSeats: number; winnerCompensation: boolean };
  /** az államfő választása */
  head: { title: string; by: 'people' | 'parliament' | 'hereditary' | 'appointed'; termMonths: number; veto: 'none' | 'suspensive' | 'strong'; /** az egymást követő megbízatások száma, ha eltér az általános kettőtől (modul nélküli ország) */ maxTerms?: number };
  pmTitle: string;
  /** kormányalakítás többsége, bizalmatlansági indítvány típusa */
  investiture: 'all' | 'present' | 'none'; noConfidence: 'constructive' | 'simple' | 'none';
  amendment: 'twothirds_all' | 'all' | 'fourfifths_all';
  referendumQuorum: number; localTermMonths: number;
  /** országmodulból (src/institutions/modules) származó, a motort vezérlő szabályok; a levezetett országoknál és régi mentésekben hiányzik */
  rules?: CountryRules;
}
/** Országmodul szabályai gépi alakban: választási naptár, államfőválasztás, kormányalakítás és -buktatás, felsőház, intézménynevek. */
export interface CountryRules {
  /** a modul verziója */ v: string;
  /** naptár: `fixed_date` rögzített naptári nap (USA, Kanada), `fixed_term` kötött megbízatás szűk ablakkal (Németország), `max_term` legfeljebb ennyi, előbb is feloszlatható;
   *  weekday: a szavazás napja (0 = vasárnap); early: ki írhat ki előrehozott választást; snap: a feloszlatás és a szavazás közti napok [legalább, legfeljebb] */
  cal: { rule: 'fixed_date' | 'fixed_term' | 'max_term'; weekday: number; pick?: 'tueAfterFirstMon' | 'thirdMon'; month?: number; everyYears?: number; early: 'none' | 'pm' | 'head' | 'deadlock'; snap: [number, number] };
  /** államfő: közvetlen választás, elektori testület, választógyűlés vagy öröklés; lead: az első forduló ennyi nappal a megbízatás vége előtt; runoff: a második forduló ennyi nappal később;
   *  fixed: a beiktatás naptári napja [hónap, nap]; rep: a koronát képviselő tisztség; dissolves: a megválasztott államfő feloszlathatja az alsóházat; neutral: hivatalba lépve kilép a pártpolitikából */
  head: { by: 'direct' | 'college' | 'assembly' | 'hereditary'; body?: string; rule?: string; size?: number; lead: number; runoff: number; weekday: number; maxTerms: number; fixed?: [number, number]; rep?: string; dissolves?: boolean; neutral: boolean };
  /** kormány: ki nevezi ki a kormányfőt; onDefeat: a megbuktatott kormány után új kormányalakítás jön, vagy a kormányfő választhatja a feloszlatást; cohab: az államfő és a kormánytöbbség különbözhet (társbérlet) */
  gov: { appoint: string; onDefeat: 'formation' | 'dissolve_or_resign'; cohab?: boolean; /** többség híján a legnagyobb párt egyedül, kisebbségben kormányoz (szokás) */ minority?: boolean; /** a feloszlatás hírszövege */ dissolveText?: string };
  /** felsőház: megújulás módja, osztályok száma, saját naptár [hónap, hányadik hétnap, évciklus, fázis], jogköre és a mandátumkiosztás torzítása */
  upper?: { mode: 'with_lower' | 'staggered' | 'own' | 'indirect' | 'delegated' | 'appointed'; classes?: number; own?: [number, number, number, number]; power: 'equal' | 'override' | 'delay' | 'consent'; pow: number; threshold?: number };
  /** van-e a magyarhoz hasonló, választópolgári kezdeményezésű, kötelező országos népszavazás; megsemmisíthet-e törvényt bíróság */
  ref: boolean; review: boolean;
  /** magyar intézménynevek a generált szövegekhez */
  t: { court: string; currency: string; legislature: string; mp: string };
}
/** Egy ország választási archívumának sora (alsóház, felsőház vagy államfő); a játék közben keletkezett sorok szimuláltak. */
export interface ElectRec { day: number; /** a sor napja nem választás napja: a választásé nincs a betöltött adatokban */ noday?: true; kind: 'lower' | 'upper' | 'head'; sim: boolean; seats?: [string, number][]; shares?: [string, number][]; gov?: string; leader?: string; note?: string; /** nem korhű vagy becsült sor (például korábbi kezdőnapnál a későbbi dokumentált összetétel) */ est?: boolean; /** a kormányoldal a legnagyobb pártokból levezetett becslés, nem dokumentált kormányösszetétel */ govEst?: boolean }

/** Évesített arányok tizedes törtként (0.03 = 3%). */
export interface Economy {
  /** nominális GDP milliárd USD, valamint reál- és potenciális szint a kezdőév árain */
  gdp: number; real: number; pot: number; prices: number;
  growth: number; infl: number; inflExp: number; target: number; cred: number;
  rate: number; neutral: number; premium: number; costOfDebt: number;
  unemp: number; nairu: number;
  rev: number; spend: number; interest: number; deficit: number; debt: number;
  /** reálbér-index és megélhetési költség-index (kezdet = 100) */
  wage: number; living: number;
  expo: number; impo: number; ca: number; fx: number;
  tfp: number; human: number; health: number; infra: number; housing: number; tech: number; trust: number;
  energy: { cost: number; importDep: number; clean: number; intensity: number };
  co2: number; gini: number; confidence: number;
  /** tartós és múló sokkok: kulcs → { v, hl: felezési idő hónapban } */
}
export interface Shock { key: ShockKey; v: number; hl: number; from?: number; src?: string }
export type ShockKey = 'demand' | 'supply' | 'energy' | 'infl' | 'confidence' | 'unemp' | 'health' | 'human' | 'housing' | 'trust' | 'deficit' | 'trade' | 'premium' | 'infra' | 'tfp' | 'env' | 'safety' | 'migr';

export interface Demography { pop: number; y: number; w: number; o: number; birth: number; death: number; migr: number; tfr: number; life: number; urban: number }

export interface LightParty { id: PartyId; name: string; short: string; color: string; seats: number; support: number; inGov: boolean; documented: boolean; /** gyűjtősor (egyéb, függetlenek), nem párt: world/residual.ts; régi mentésben hiányzik */ rest?: 1; /** a szavazat- és mandátumarány eltérése (területi koncentráció) */ bias?: number; /** politikai profil (src/polity); régi mentésben hiányzik, az első hónapban pótlódik */ ideo?: Ideo; /** a párt elnöke (az ország szereplői között, src/polity/elite.ts); régi mentésben hiányzik, az első hónapban pótlódik */ leader?: string; /** párton belüli áramlatok, ugyanabban az alakban, mint a játszott ország pártjainál */ fac?: LightFaction[]; /** a párt egysége 0…1 */ coh?: number; /** a támogatottság lassan halványuló csúcsa (a tartós visszaesés mércéje) */ pk?: number; /** a pártelnök személyéből eredő, már érvényesült (log-skálán mért) támogatottsági többlet, és ennek a következő havi lépésben érvényesülő változása */ lb?: number; la?: number; /** a legutóbbi elnökválasztás, áramlatalapítás, illetve szakadás napja */ lc?: number; fd?: number; sd?: number; /** az elnök felhatalmazása az irányváltásra 0…1: a vereség vagy visszaesés súlya, amely után megválasztották (a megbízatása első két évében érvényes) */ lm?: number ; /** hiteltelenség 0…1: kormányon a rossz megítélés építi, ellenzékben lassan halványul (src/polity/renewal.ts) */ dc?: number; /** egymást követő választások képviselői hely nélkül, elenyésző támogatottsággal */ low?: number; /** a szimulációban alakult párt születésének napja (a kezdőnapi pártoknál 0) */ born?: number; /** az új párt első bejutása a törvényhozásba (nap; 0: még nem jutott be) */ in?: number }
/** Áramlat egy külföldi pártban. `lean`: az áramlat célja a párt mostani vonalához képest a négy fő tengelyen; `head`: az áramlat vezetője (kitalált szereplő az ország szereplői között); `by`, `since`: a szimulációban, egy politikus körül alakult. */
export interface LightFaction { name: string; share: number; loyalty: number; head: string; lean?: number[]; by?: string; since?: number; issue?: IssueId }
/**
 * Politikus a játszott országon kívül (src/polity/elite.ts). Valós személy (`q`: Wikidata-azonosító) csak a nevével, a tisztségével és – ha dokumentált – a születési évével szerepel:
 * jellemvonása, saját álláspontja, stílusa és elkötelezettsége nincs. A kitalált szereplőnek (nincs `q`) hét jellemzője van (0…1: ambíció, lojalitás, karizma, kompetencia, integritás,
 * tárgyalókészség, vezetői képesség), saját álláspontja a négy fő tengelyen, saját stílusa [radikalizmus, populizmus] és saját elkötelezettsége [demokratikus, jogállami]; ezek eltérhetnek a pártja vonalától.
 * `role`: L pártelnök, F vezető politikus, G kormányfő (ha nem pártelnök), H államfő, X visszavonult. `car`: a pálya állomásai [nap, kód, párt] (kódok: src/polity/elite.ts, CAREER).
 */
export interface Pol { id: string; name: string; sex: 0 | 1; /** születési év; 0, ha nem ismert */ born: number; party: PartyId | null; role: string; fame: number; /** a mostani szerep kezdete (nap) */ since: number; car?: ([number, string, string] | [number, string])[]; q?: string; t?: number[]; pos?: number[]; st?: number[]; cm?: number[]; /** a közélet elhagyásának napja */ out?: number; /** pártelnökként elért választási mérleg: [siker, vereség] */ el?: [number, number]; /** sérelem: elvesztett elnökválasztás vagy kihívás napja */ gr?: number }
export type EliteKind = 'leader' | 'challenge' | 'faction' | 'split' | 'defect' | 'founded' | 'merge' | 'retire' | 'hog' | 'head' | 'exit' | 'rise';
/** Az ország szereplőinek krónikája: minden bejegyzés szimulált esemény, az okai (`why`) az állapotból származnak. `p`: az érintett párt, `a`: az érintett szereplők. */
export interface EliteEvent { d: number; k: EliteKind; t: string; why: string[]; p?: PartyId; a?: string[] }
/** Egy ország szereplői (a játszott országon kívül): személyek, a krónika, a kormányfő és az államfő személye, számlálók a mérésekhez. */
export interface Elite { p: Record<string, Pol>; n: number; log: EliteEvent[]; hog?: string; hos?: string; s: Record<string, number> }
/** Politikai profil: 11 dimenzió 0…1 (src/polity/dims.ts sorrendje). `s`: dimenziónként a kiinduló érték eredete: d = dokumentált (V-Party szakértői felmérés), c = dokumentált tételekből származtatott, e = modellbecslés. */
export interface Ideo { /** a radikalizmus és a populizmus naplózott elmozdulása a fő ok megnevezése szerint összegezve [ok → [radikalizmus, populizmus]] (méréshez; csak a játszott országon kívüli pártoknál) */ dr?: Record<string, number[]>; /** a párt stílusának alapvonala [radikalizmus, populizmus]: a választás utáni irányváltás tartósan elmozdítja, a közhangulat csak ideiglenesen térít el tőle */ an?: [number, number]; /** a válságmutató értéke, amikor a párt profilja rögzült: a közhangulat változása ehhez képest számít */ k0?: number; v: number[]; s: string; ref?: string; /** kezdőérték */ v0: number[]; /** a legutóbb látott pártelnök */ ld?: string; /** évenkénti pillanatkép: [nap, 11 érték százalékban] */ hist: number[][]; log: IdeoEvent[]; /** a változások oka szerinti halmozott elmozdulás a következő naplóbejegyzésig */ cum?: Record<string, number[]>; /** a választói csoportok kezdő távolsága (a kalibrált kiinduló arányok megőrzéséhez) */ f0?: number[]; /** a legutóbbi címke */ lab?: string; /** a legutóbb feldolgozott választás [nap, arány] */ e?: [number, number]; /** hónapok ellenzékben, illetve kormányon megszakítás nélkül */ og?: number; ig?: number; /** egymást követő vereségek száma */ lost?: number; /** irányváltás lendülete: [cél-dimenziók eltolása…] a következő hónapokra */ mo?: number[]; mt?: number }
export interface IdeoEvent { d: number; k: 'leader' | 'defeat' | 'win' | 'drift' | 'turn' | 'faction' | 'split' | 'founded' | 'merge'; t: string; why?: string[]; dv?: [number, number][] }
/** Az ország politikai rendszere (src/polity): tíz intézményi mutató 0…1 és a belőlük számolt rezsimtípus. Az államforma (`form`) ettől független. */
export interface Polity { i: number[]; i0: number[]; src: 'vdem' | 'est'; /** xr: a névleges és a vásárlóerő-paritásos GDP aránya az első havi lépéskor (a jövedelem névleges dollárra váltásához; régi mentésben a betöltés utáni első lépéskor rögzül) */ xr?: number; /** a kiinduló adat éve */ y?: number; /** a V-Dem saját besorolása a kiinduló évben (0–3), összevetéshez */ row?: number; regime: number; r0: number; since: number; pend?: [number, number]; /** [nap, honnan, hová] */ hist: [number, number, number][]; log: PolityEvent[]; /** évenkénti pillanatkép: [nap, 10 érték százalékban] */ ser: number[][]; cum?: Record<string, number[]>; /** tiltakozó mozgósítás 0…1 */ mob: number; form: 'republic' | 'monarchy' | 'theocracy'; /** az államforma a kezdőnapon és a váltás napja, ha a játszma során megváltozott */ f0?: 'republic' | 'monarchy' | 'theocracy'; fd?: number; /** hány hónapja állnak fenn megszakítás nélkül az alkotmányreform feltételei (uralkodói kormányzás alatt) */ rf?: number; /** a végrehajtó hatalom nem választáson dől el (uralkodói kormányzás): a besorolás legfeljebb versengő autoriter, amíg megnyitás nem történik */ unel?: 1; /** viszonyítási alap: az a kormányzati elkötelezettség mutatónként, amely mellett a kiinduló szint kialakult */ c0?: number[]; /** a mutatók a katonai hatalomátvétel előtt (a polgári kormányzás visszaállításának mércéje) */ pre?: number[]; /** katonai vagy ideiglenes vezetés kezdete */ junta?: number; /** folyamatban lévő átmenet */ tr?: { k: 'opening' | 'emergency'; until: number; /** K10: nyomás alatt engedett, korlátozott verseny (a szabad megnyitásnál hiányzik) */ low?: 1 }; /** az utolsó nagy esemény napja fajtánként */ last?: Record<string, number>; /** a kormányoldal elkötelezettsége (megjelenítéshez) */ g?: [number, number] }
export interface PolityEvent { d: number; k: string; t: string; why: string[]; fx: string[]; from?: number; to?: number }
export interface Country {
  /** politikai rendszer: intézményi mutatók és rezsimtípus (src/polity); régi mentésben hiányzik, betöltéskor pótlódik */ pol?: Polity;
  /** az ország politikusai, áramlatvezetői, kormány- és államfője személyként (src/polity/elite.ts); a játszott országnál nincs (ott a teljes modell fut), régi mentésben az első hónapban pótlódik */ elite?: Elite;
  id: CountryId; inst: InstitutionSpec; eco: Economy; demo: Demography; shocks: Shock[];
  parties: LightParty[]; satisfaction: number; stability: number;
  /** K16: a legutóbbi valódi versennyel tartott, érvényben maradt választás napja (a verseny nélküli szavazás nem írja); régi mentésben hiányzik */ lastContest?: number;
  nextElection: number; lastElection: number; govSince: number; govNo: number; leader: string;
  /** a vezető (kormányfő) és az államfő dokumentált személy-e a kezdőnapon; a szimulációban hivatalba lépő vezetőknél nincs */
  leaderQ?: string; head?: string; headQ?: string; /** ügyvivő (ideiglenesen eljáró) államfő vagy kormányfő: a megjegyzés szövege */ headActing?: string; leaderActing?: string; /** a forrás több, egymást átfedő bejegyzést ad a tisztségre: az adat bizonytalan */ headDoubt?: boolean; leaderDoubt?: boolean;
  orgs: string[]; partners: [CountryId, number][];
  /** politikaváltozók eltolása a kiinduló értékhez képest (fókuszországban a törvények írják) */
  lever: Record<string, number>;
  /** K14: gazdasági visszaesés (economy/recession.ts): `on` a kezdete, `s` a várt mélysége, `h` az elmúlt évek visszaeséseinek halványuló emléke; a játszott országnál nincs, régi mentésben az első hónapban pótlódik */ rec?: { h: number; on?: number; s?: number };
  /** K15: a kormányzásból (korrupció, jogok, megszegett szabályok, visszaesések) eredő rész az intézményi bizalomban (economy/trust.ts): `v` a jelenlegi, `l` a legutóbb naplózott érték; régi mentésben az első hónapban pótlódik */ gt?: { v: number; l: number };
  /** pártkötődés: a pártok szerkezeti tábora (arány, összegük 1); a támogatottság e felé húz vissza, a tartós eltérés lassan beépül. Régi mentésben hiányzik: az első hónapban a pillanatnyi támogatottságból indul. */
  base?: Record<string, number>;
  /** a vezető kormánypárt támogatottságának változása okonként a legutóbbi választás (vagy kormányváltás) óta: [teljesítmény, kopás, megítélés, vonzerő, tábor, egyedi ügyek, kezdő támogatottság, kormánysorszám] */
  acc?: number[];
  policyStance: { fiscal: number; reform: number };
  /** országmodul: a felsőház összetétele pártonként (est: a kezdő összetétel becslés), osztályonkénti bontás a lépcsőzetes megújuláshoz, a következő saját naptárú választás napja */
  upper?: { seats: Record<string, number>; classes?: Record<string, number>[]; next?: number; est?: boolean; /** a játék kezdete óta megújult osztályok száma */ renewed?: number };
  /** az államfő megbízatásának vége, pártja, ciklusainak száma; a folyamatban lévő államfőválasztás állapota (második forduló, beiktatásra váró győztes) */
  headUntil?: number; headParty?: string; headTerms?: number; headElect?: { day1: number; day2: number; winner: string; party: string; final: number; rounds: number; first: [string, number][]; told?: boolean; votes?: number[] };
}

export interface Party {
  /** politikai profil (src/polity); régi mentésben hiányzik */ ideo?: Ideo;
  id: PartyId; name: string; short: string; color: string; founded: number;
  /** a pártot valós dokumentált eredmény alapján vettük-e fel */
  real: boolean; active: boolean; allianceOf?: string[]; threshold: number;
  leader: ActorId; members: number; funds: number; org: number; cohesion: number; credibility: number;
  /** programvállalások: politika → cél */
  pledges: Pledge[];
  /** kampánystratégiák tanult értéke (alkalmazkodás) */
  learn: Record<string, { n: number; v: number }>;
  strategy: string; focusIssue: IssueId; stanceGov: number;
  relations: Record<PartyId, number>; pollMemory: number[];
  factions: { name: string; share: number; issue: IssueId; loyalty: number; head: ActorId; /** eltérés a párt irányvonalától a négy fő tengelyen (gazdaság, értékrend, rend, nemzet) */ lean?: number[]; /** szimulációban, egy politikus körül alakult */ by?: ActorId; since?: number }[];
  /** gyűjtősor (egyéb, függetlenek), nem párt: world/residual.ts; régi mentésben hiányzik */ rest?: 1;
  /** szakadással létrejött párt: melyik pártból vált ki */ from?: PartyId;
  /** megszűnt vagy beolvadt párt: a megszűnés napja és (beolvadásnál) a befogadó párt */ ended?: number; into?: PartyId;
}
export interface Pledge { policy: string; target: number; day: number; due: number; state: 'open' | 'kept' | 'broken'; to?: string; /** a vállaláskori szint */ from?: number }

export type IssueId = 'living' | 'jobs' | 'health' | 'education' | 'housing' | 'safety' | 'integrity' | 'pensions' | 'energy' | 'europe' | 'family' | 'rural' | 'taxes';
export type GroupId = 'young' | 'families' | 'workers' | 'graduates' | 'rural' | 'elderly';

export type ActorKind = 'politician' | 'journalist' | 'adviser' | 'diplomat' | 'institution';
export type Trait = 'ambition' | 'loyalty' | 'integrity' | 'pragmatism' | 'charisma' | 'temper' | 'patience' | 'openness';
export type Skill = 'rhetoric' | 'organisation' | 'economy' | 'law' | 'media' | 'diplomacy' | 'policy';
export interface Memory { day: number; kind: string; who: ActorId | PartyId | 'player'; v: number; w: number; ref?: string }
export interface Goal { kind: 'leadership' | 'ministry' | 'policy' | 'wealth' | 'legacy' | 'unity' | 'truth' | 'career'; target?: string; w: number }
export interface Actor {
  /** saját ideológiai álláspont a négy fő tengelyen; csak kitalált szereplőnek van, valós személy a pártja irányvonalán áll */ pos?: number[];
  id: ActorId; name: string; sex: 0 | 1; born: number; kind: ActorKind; party: PartyId | null; role: string; region: string;
  traits: Record<Trait, number>; skills: Record<Skill, number>; goals: Goal[]; issue: IssueId;
  mem: Memory[]; rel: Record<ActorId, number>; learn: Record<string, { n: number; v: number }>;
  fame: number; approval: number; exposure: number; since: number; active: boolean; look: number; energy: number;
  /** valós személy azonosítója a politikus-adatbázisban; a kitalált szereplőknél nincs. A születési év (born) 0, ha nem dokumentált. */
  q?: string;
  /** valós személy, akinek a születési dátuma nincs az adatbázisban: a születési év csak szimulációs feltevés, a felület nem mutatja */
  ageEst?: boolean;
}

export interface Constituency { id: string; region: string; name: string; seat: string; lon: number; lat: number; electors: number; groups: number[]; /** log-alap pártonként */ base: Record<PartyId, number>; mp: { party: PartyId; name: string; actor?: ActorId; q?: string } | null }
export interface Region { id: string; name: string; pop: number; gdpIdx: number; unemp: number; lon: number; lat: number; shareOld: number; urban: number; head: { party: PartyId; name: string } | null; geo: string[] }

/** q: valós személy azonosítója; approx: a körzeti besorolás közelítő; unknown: a mandátum birtokosáról nincs adat */
export interface Mp { name: string; party: PartyId; seat: number; cid: string | null; loyalty: number; actor?: ActorId; q?: string; approx?: boolean; unknown?: boolean; /** betöltetlen hely: időközi választásra vár, nem szavaz */ vacant?: boolean }

/** A politikai krónika egy bejegyzése: a játékban történt (szimulált) szerkezeti változás. A szöveg a neveket is tartalmazza, mert a régen kilépett szereplők törlődhetnek. */
export type ChronKind = 'election' | 'gov' | 'govfall' | 'confidence' | 'pm' | 'coalition' | 'minister' | 'reshuffle' | 'leader' | 'founded' | 'split' | 'merged' | 'dissolved' | 'defect' | 'byelection' | 'snap' | 'head' | 'generation';
export interface Chron { day: number; kind: ChronKind; text: string; party?: PartyId; actors?: ActorId[]; n?: number }
/** A krónika figyelőjének előző napi pillanatképe (src/politics/life.ts). */
export interface Watch { lead: Record<PartyId, ActorId>; gov: number; pm: ActorId; gp: PartyId[]; min: Record<string, ActorId>; el: number; head: ActorId }
/** Megüresedett egyéni mandátum, amelyre időközi választást tűztek ki. */
export interface Vacancy { cid: string; party: PartyId; name: string; day: number; due: number; why: string }
/** Megtartott időközi választás jegyzőkönyve. */
export interface ByElection { day: number; cid: string; prev: PartyId; winner: PartyId; name: string; turnout: number; shares: Record<PartyId, number> }

export type BillStage = 'draft' | 'committee' | 'debate' | 'vote' | 'signature' | 'court' | 'law' | 'rejected' | 'withdrawn';
export interface Bill {
  id: string; title: string; by: PartyId; actor: ActorId | null; day: number; stage: BillStage; next: number;
  changes: { policy: string; from: number; to: number }[]; special?: 'budget' | 'constitution' | 'confidence' | 'noconfidence' | 'electoral' | 'investiture' | 'president';
  payload?: Record<string, unknown>;
  rule: 'present' | 'all' | 'twothirds_all' | 'twothirds_present' | 'fourfifths_all'; lines: Record<PartyId, number>; votes?: { yes: number; no: number; abstain: number; byParty: Record<PartyId, [number, number, number]>; seats?: string };
  support: number; note?: string;
}

export interface Budget { year: number; spend: Record<string, number>; adopted: boolean; day: number; deficitPlan: number }

/** title: a tárca dokumentált megnevezése, ha valós kormánytag tölti be */
export interface Minister { post: string; actor: ActorId; since: number; delegated: boolean; output: number; party: PartyId | null; title?: string }
export interface Government { no: number; pm: ActorId; parties: PartyId[]; since: number; ministers: Minister[]; agreement: { policy: string; target: number; party: PartyId }[]; coherence: number; caretaker: boolean; political: number }

export interface Effect { t: 'shock' | 'issue' | 'support' | 'rel' | 'mem' | 'party' | 'approval' | 'thread' | 'cost' | 'foreign' | 'policy' | 'pledge' | 'resign' | 'capital' | 'flag' | 'regime'; [k: string]: unknown }
export interface Option { id: string; label: string; detail: string; fx: Effect[]; by?: string; lean: Partial<Record<Trait, number>>; cost?: number }
export interface Situation { id: string; thread: string; day: number; due: number; office: string; actor: ActorId | null; title: string; body: string; options: Option[]; cause?: string; mine: boolean; issue: IssueId }

/**
 * A magyar települések szimulált állapota. A tömbök sorrendje a data/hu/local-2024.json sorrendje.
 * kind: 'doc' = a kezdőnapon érvényes hivatalos eredmény (2014, 2019 vagy 2024) van érvényben, 'sim' = a játékban tartott választás óta, 'none' = a kezdőnaphoz nincs betöltött hivatalos adat.
 * A tömb (bloc) vagy a játék egy pártjának azonosítója, vagy 'FUGG' (független), 'CIV' (helyi szervezet), vagy a hivatalos jelölőcsoport országos tömbje.
 */
export interface LocalState {
  kind: 'doc' | 'sim' | 'none'; day: number;
  /** a kiinduló hivatalos eredmény éve (2014, 2019 vagy 2024): innen származnak a dokumentált nevek és a szimuláció szerkezeti adatai; régi mentésben hiányzik */ src?: number;
  /** azok a települések, ahol a names-ben álló név valós, dokumentált személyé: 1 = időközi választás hivatalos eredménye (NVI), 2 = a Wikidata szerinti utód */ real?: Record<number, 1 | 2>;
  /** polgármester: tömb ('' = betöltetlen), az első megválasztás éve, szavazatarány ezrelékben */ mayor: string[]; since: number[]; share: number[];
  /** a játékban megválasztott (kitalált) polgármesterek neve; ahol nincs, ott a hivatalos adat neve érvényes */ names: Record<number, string>;
  /** vegyes rendszerű települések: az egyéni kerületek győztes tömbjei és a teljes testület */ wards: Record<number, string[]>; council: Record<number, [string, number][]>;
  /** vármegyei közgyűlések (kulcs: vármegyekód) és a főváros */ counties: Record<string, [string, number][]>;
  capital: { bloc: string; name: string; share: number; since: number; seats: [string, number][] } | null;
  log: LocalSummary[];
  /** az utolsó, játékban tartott választás részletei a választási műsorhoz; régebbi mentésekben hiányzik */ last?: LocalLast;
  /** helyi gazdálkodás (src/local/gov.ts): kulcs a település sorszáma, a főváros kulcsa 'bp'; régebbi mentésekben hiányzik, a következő hónapban létrejön */ gov?: Record<string, TownGov>;
}
/**
 * Egy település gazdálkodása a játékban. Szimulációs állapot, nem hivatalos adat.
 * tax: iparűzési adó kulcsa százalékban (0–2); res: lakossági helyi adók szintje (0–1); spend: a hét kiadási terület aránya (összeg 1);
 * q: hat állapotmutató (0–1): üzemeltetés, infrastruktúra, tömegközlekedés, közterületek, kultúra, közszolgáltatások; biz: a helyi gazdaság ereje (1 = kiinduló szint);
 * debt: adósság az éves költségvetés arányában; sat: a lakosság elégedettsége (0–100); rel: viszony a kormánnyal (−1…1).
 */
export interface TownGov {
  tax: number; res: number; spend: number[]; q: number[]; biz: number; debt: number; sat: number; rel: number;
  /** futó beruházások (hátralévő hónapok, finanszírozás) és az elkészültek (átadás éve); elutasított kérelem után a várakozás vége (nap) */
  proj: { id: string; left: number; fin: 'grant' | 'loan' | 'own' }[]; done: Record<string, number>; wait: Record<string, number>;
  /** az elégedettség évenként; a település eseménynaplója */ hist: number[]; log: { day: number; text: string }[];
  /** a polgármester pártjának helyi támogatottságára gyakorolt, mostani hatás (visszavonható eltolás) és a párt */ push: number; pushTo?: string;
  /** a játékos vezeti a települést: a hivatal nem dönt helyette */ you?: boolean;
  /** egyeztetésből származó, lassan elmúló javulás a kormánnyal való viszonyban; az idei állami forrás csökkentése (arány) */ relBoost?: number; cut?: number;
}
/**
 * A játékos helyi pályája. town: a település sorszáma; bloc: a jelölő párt azonosítója vagy 'FUGG' (független);
 * office: betöltött helyi tisztség; run: mire jelentkezett a következő választáson; ward: az egyéni választókerület sorszáma;
 * known: helyi ismertség (0–1); chapter: a helyi szervezet ereje (0–1); county: vármegyei közgyűlési tag.
 */
export interface LocalCareer {
  town: number; bloc: string; office: '' | 'councillor' | 'mayor' | 'capital'; since: number; run: '' | 'councillor' | 'mayor' | 'capital'; ward: number; known: number; chapter: number; terms: number;
  county?: boolean; countyList?: boolean;
  /** döntésre váró helyi ügy */ pending?: { kind: string; day: number; due: number };
}
/** Egy szimulált önkormányzati választás részletei. A jelöltek [tömb, szavazatarány ezrelékben], a győztes elöl. */
export interface LocalLast {
  /** a vegyes rendszerű (10 ezer lakos fölötti) településeken és a fővárosi kerületekben: az előző polgármester tömbje és a legtöbb szavazatot kapott jelöltek */
  prev: Record<number, string>; race: Record<number, [string, number][]>;
  /** a hivatalban lévő polgármester helye a jelöltek sorában (0 = újraválasztották); hiányzik, ha nem indult vagy nem került az első háromba */ inc: Record<number, number>;
  /** a vármegyei listák */ lists: Record<string, [string, number][]>;
  /** a főpolgármester-választás és a fővárosi lista; inc: a hivatalban lévő főpolgármester helye a sorban, -1 = nem indult */ capital: { prev: string; inc: number; race: [string, number][]; list: [string, number][] } | null;
  /** a játékos eredménye, ha helyi pályán indult: tisztség, győzött-e, szavazatarány (ezrelék), helyezés */ you?: { office: string; won: boolean; share: number; place: number; via?: 'ward' | 'list'; county?: boolean; note?: string; /** a polgármesterjelölt eredménye a saját választókerületében */ alt?: { won: boolean; share: number; place: number; via?: 'ward' | 'list' } };
}

export interface LocalSummary {
  day: number; turnout: number; /** polgármesterek száma tömbönként: mind, illetve a 166 vegyes rendszerű településen */ mayors: Record<string, number>; towns: Record<string, number>;
  /** a vegyes rendszerű települések testületi helyei és a vármegyei közgyűlési helyek tömbönként */ seats: Record<string, number>; county: Record<string, number>;
  /** a legnagyobb frakció vármegyénként */ lead: Record<string, string>; /** gazdát cserélt polgármesteri székek */ flips: number; capital: { bloc: string; name: string; share: number };
}

export interface Thread { id: string; kind: string; stage: number; heat: number; day: number; next: number; actors: ActorId[]; region?: string; country?: CountryId; cause?: string; data: Record<string, number | string>; over: boolean }

export type NewsTopic = 'politics' | 'economy' | 'society' | 'world' | 'election' | 'parliament' | 'scandal' | 'disaster' | 'tech' | 'diplomacy' | 'party' | 'local';
export interface News { id: string; day: number; topic: NewsTopic; title: string; body: string; w: number; actors: ActorId[]; country?: CountryId; region?: string; cause?: string; thread?: string; tone: number; data?: Record<string, unknown> }

export interface ElectionRecord {
  id: string; day: number; country: CountryId; kind: 'parliament' | 'local' | 'ep' | 'president' | 'referendum';
  /** önkormányzati választás települési összesítője (Magyarország) */ local?: LocalSummary;
  simulated: boolean; turnout: number; list: Record<PartyId, number>; seats: Record<PartyId, number>; smc?: Record<PartyId, number>; listSeats?: Record<PartyId, number>;
  fragments?: Record<PartyId, number>; winners?: Record<string, PartyId>; shares?: Record<string, Record<PartyId, number>>; names: Record<PartyId, [string, string]>; source?: string; note?: string; valid: number;
  /** másodrendű (félidős) választás: az államfő pártjára ható szavazási eltolás és az oka (szimuláció) */ second?: { party: PartyId; shift: number; why: string };
}
export interface Poll { day: number; house: string; n: number; shares: Record<PartyId, number>; undecided: number }

export interface Campaign { election: number; kind: 'parliament' | 'ep' | 'local'; plans: Record<PartyId, CampaignPlan>; spent: Record<PartyId, number>; debate: number | null; boost: Record<string, Record<PartyId, number>> }
export interface CampaignPlan { message: IssueId; tone: number; ground: number; media: number; digital: number; regions: string[]; budgetWeek: number; auto: boolean }

export interface Series { from: number; step: 'month' | 'year'; v: Record<string, number[]> }

export interface Nation {
  id: CountryId; currency: string; fxUsd: number;
  regions: Region[]; cons: Constituency[]; parties: Party[]; actors: Record<ActorId, Actor>; mps: Mp[];
  groups: { id: GroupId; size: number; income: number; sat: number; turnout: number; aff: Record<PartyId, number>; /** a pártok tartós társadalmi bázisa: a kötődés ide tér vissza (model.ts: setHome); régi mentésben hiányzik, az első heti lépés a pillanatnyi kötődésből pótolja */ home?: Record<PartyId, number>; salience: Record<IssueId, number>; ref: Record<IssueId, number> }[];
  perf: Record<IssueId, number>; media: Record<IssueId, number>;
  policy: Record<string, number>; effect: Record<string, number>; capacity: number;
  bills: Bill[]; budget: Budget; nextBudget: Budget | null; government: Government | null; /** lezárult kormányok a történeti archívumhoz */ govs?: { no: number; pm: string; actor: ActorId; parties: string[]; since: number; until: number }[]; president: { actor: ActorId; since: number; until: number };
  campaign: Campaign | null; polls: Poll[]; elections: ElectionRecord[]; situations: Situation[]; threads: Thread[]; news: News[];
  support: Record<PartyId, number>; turnout: number; localControl: Record<string, PartyId>;
  schedule: { day: number; what: string; data?: Record<string, unknown> }[];
  formation: Formation | null; series: Series; satisfaction: number; approval: number; democracy: number;
  /** politikai krónika, a figyelő pillanatképe, betöltetlen mandátumok és időközi választások; régebbi mentésekben hiányoznak */ chron?: Chron[]; watch?: Watch; vacant?: Vacancy[]; byel?: ByElection[];
  used: number[]; seq: number; broadcastsSeen: number; facts: { day: number; title: string; source: string; url: string }[]; electoral: InstitutionSpec['electoral'];
}
export interface Formation { day: number; round: number; formateur: PartyId; deadline: number; offers: Record<PartyId, CoalitionOffer>; partners: PartyId[]; done: boolean; log: string[]; /** a beiktatási szavazás megismétlése: az első eredménytelen volt (régi mentésben hiányzik) */ again?: boolean }
export interface CoalitionOffer { party: PartyId; posts: string[]; policies: { policy: string; target: number }[]; accepted: boolean | null; reason?: string; asks: { posts: string[]; policies: { policy: string; target: number }[] } }

export interface Player { actor: ActorId; party: PartyId | null; capital: number; influence: number; actions: number; delegate: Record<string, boolean>; log: { day: number; text: string }[]; inbox: number; founded?: boolean; /** helyi politikai pálya (Magyarország) */ local?: LocalCareer }
export interface WorldEvent { day: number; title: string; body: string; country?: CountryId; w: number; topic: NewsTopic }

export interface World {
  format: number; dataVersion: string; seed: string; mode: Mode; scenario: string; id: string; parent: string | null;
  day: number; start: number; rng: Record<string, RngState>;
  focus: CountryId; countries: Record<CountryId, Country>; nation: Nation; player: Player | null;
  /** kétoldalú viszony eltérése az alaptól: 'AAA|BBB' (ábécérendben) */
  /** az intézményi bizalom kiinduló értéke országonként: a kétoldalú viszony levezetett kiindulópontja ebből számol (régi mentésnél az első használatkor rögzül) */ trust0?: Record<CountryId, number>;
  /** K15: a világ egy főre jutó reáljövedelmének mediánja a kezdőnapon és most (vásárlóerő-paritáson, ezer dollár; economy/trust.ts); régi mentésben az első hónapban pótlódik */ inc?: { m0: number; m: number };
  rel: Record<string, number>; treaties: { kind: string; a: CountryId; b: CountryId; day: number; v: number }[];
  orgs: Record<string, CountryId[]>; global: { energy: number; cycle: number; tech: number; temp: number; trade: number; tension: number };
  /** un: a Biztonsági Tanács határozata (1 elfogadták, −1 megvétózták); régi mentésekben hiányzik */
  wars: { a: CountryId; b: CountryId; since: number; intensity: number; un?: number }[];
  commands: { day: number; c: Command }[]; settings: { drift: number; events: number; difficulty: number };
  /** magyar önkormányzatok; régi mentésekben nincs */
  local?: LocalState;
  /** országonkénti választási archívum (alsóház, felsőház, államfő); régi mentésekben nincs */
  archive?: Record<CountryId, ElectRec[]>;
}
export interface Command { k: string; [x: string]: unknown }

// --- Helyi és országos pálya összekapcsolása, önkormányzati élet (minden mező választható: a régi mentésekben nincs) ---
/** Országgyűlési egyéni jelöltség helyi pályáról. state: asp = jelentkezett, nom = a párt jelöltje, list = csak listás hely, reg = nyilvántartásba vett független jelölt, fail = meghiúsult. */
export interface NatRun { cons: number; how: 'party' | 'ind'; day: number; state: 'asp' | 'nom' | 'list' | 'reg' | 'fail'; rank?: number; note?: string }
/** A helyi pályáról induló játékos országos pályája: jelöltség, képviselői munka, kormányzati tisztség. Minden értéke szimulált. */
export interface NatCareer {
  run?: NatRun;
  /** képviselői mandátum: mióta, melyik egyéni körzetben (null = listás), milyen színekben (FUGG = független) */ mp?: { since: number; cid: string | null; ticket: string };
  /** parlamenti tekintély, körzeti beágyazottság, viszony a frakció és a párt vezetésével (0–1) */ standing: number; home: number; loyal: number;
  post?: { kind: 'statesec' | 'minister'; post: string; since: number };
  offer?: { kind: 'statesec' | 'minister'; post: string; day: number; due: number };
  /** a legutóbbi saját kérés napja; megszerzett képviselői mandátumok száma; a pályán már betöltött tisztségek */ asked?: number; terms?: number; held?: string[];
  last?: { day: number; cons: number; ticket: string; share: number; place: number; won: boolean; via?: 'smc' | 'list'; rank?: number; reach?: number };
}
export interface Player { /** országos pálya helyi indulásból */ nat?: NatCareer }
// --- Önkormányzati élet: időközi választások, testületi szavazások, koalíció, éves költségvetés, kampány, kistelepülések (minden mező választható) ---
/** Kitűzött időközi önkormányzati választás. key: a település kulcsa ('bp' = főváros); ward: az egyéni választókerület sorszáma (−1, ha nem kerületi). */
export interface LocalBy { key: string; kind: 'mayor' | 'ward' | 'council'; ward: number; day: number; called: number; why: string; prev: string }
/** Megtartott időközi választás eredménye: a győztes tömb, a (kitalált) megválasztott neve, a jelöltek aránya ezrelékben. Szimuláció. */
export interface LocalByDone extends LocalBy { win: string; name: string; race: [string, number][]; you?: { won: boolean; share: number; place: number } }
/** Testületi szavazás: tömbönként [tömb, igen, összes]; a polgármester szavazata az igenek között van. */
export interface CouncilVote { day: number; what: string; title: string; yes: number; no: number; ok: boolean; by: [string, number, number][] }
/** Egy település testületi élete: koalíciós partnerek (ár: a partner kiemelt területének alsó határa a kiadásokban), szavazások, az idei költségvetés állapota. */
export interface TownLife { /** a: a terület sorszáma, f: az alsó határ a kiadások arányában */ coal?: Record<string, { a: number; f: number }>; broke?: Record<string, number>; forced?: { a: number; f: number }; votes?: CouncilVote[]; fy?: { year: number; ok: boolean; tries: number; day: number; push?: number }; vacant?: number }
export interface TownGov { life?: TownLife }
/** Helyi kampány: pénz (ezer Ft, modell), üzenet (terület sorszáma), személyes és médiajelenlét, vita eredménye (−1…1). */
export interface LocalCamp { year: number; fund: number; msg: number; door: number; media: number; debate?: number }
export interface LocalCareer { via?: 'ward' | 'list'; byRun?: { kind: 'mayor' | 'ward'; day: number; reg?: boolean }; camp?: LocalCamp }
export interface LocalState { by?: LocalBy[]; byDone?: LocalByDone[]; rivals?: { town: number; year: number; c: Record<string, LocalCamp> } }

// --- Nemzetközi kapcsolatok (src/diplomacy). A régi mentésekben nincs, az első hónapban létrejön. Ami a játékban keletkezik, szimulált; a kezdőnapon betöltött, forrással igazolt tételek jele: doc. ---
/** Szankciós rendszer. by: 'EU' vagy országkód; lvl: 1 célzott (személyek, fegyverembargó), 2 ágazati, 3 átfogó; why: a kiváltó ok; ref: háborúnál a megtámadott ország; review: a következő felülvizsgálat napja. */
export interface Sanction { id: string; by: string; on: CountryId; lvl: number; since: number; why: 'war' | 'coup' | 'dispute'; ref?: CountryId; review: number; doc?: boolean; exempt?: CountryId[]; ended?: number; /** base: a dokumentált rendszer kezdőnapi szintje (a kiinduló adatok ezt már tartalmazzák); hold: a kiváltó ok háború nélkül is fennáll */ base?: number; hold?: boolean; /** period: a meghosszabbítás időtartama napban (alapértelmezés: uniós 183, nemzeti 365); u: a dokumentált adat egy része bizonytalan */ period?: number; u?: boolean; /** rn: hányszor hosszabbították meg a játék során (a változatlan, vita nélküli meghosszabbítás az első után nem hír); régi mentésben hiányzik */ rn?: number }
/** Megállapodás két fél között ('EU' vagy országkód; többoldalúnál multi a részes országok listája). st: talks = tárgyalás, signed = aláírva, megerősítésre vár, force = hatályos, failed = meghiúsult. */
export interface Pact { id: string; kind: 'fta' | 'coop'; topic?: string; name?: string; a: string; b: string; multi?: CountryId[]; st: 'talks' | 'signed' | 'force' | 'failed'; day: number; prog: number; force?: number; tries?: number; doc?: boolean; note?: string; u?: boolean }
/** Kétoldalú diplomáciai vita. st: 1 jegyzékváltás, 2 a nagykövet hazarendelése, 3 gazdasági ellenlépések; over: a lezárás napja; how: a lezárás módja. */
export interface Dispute { id: string; a: CountryId; b: CountryId; topic: string; what: string; st: number; day: number; next: number; over?: number; how?: string; wait?: boolean }
export type DossierKind = 'sanction' | 'renew' | 'enlarge' | 'trade' | 'budget' | 'migration' | 'energy' | 'rescue' | 'aid';
/** Az Európai Unió Tanácsa (vagy az Európai Tanács) elé kerülő ügy. rule: unan = egyhangúság, qmv = minősített többség; you: a játszott ország szavazata (1 igen, 0 tartózkodás, −1 nem), ha a kormány már döntött. */
export interface Dossier { id: string; kind: DossierKind; rule: 'unan' | 'qmv'; title: string; on?: CountryId; ref?: string; lvl?: number; day: number; due: number; tries: number; you?: number; asked?: boolean; summit?: boolean }
/** Lezárt tanácsi szavazás. pop: az igennel szavazók népességaránya; against: a nemmel szavazó tagállamok; deals: akik engedmény fejében tartózkodtak. */
export interface EuVote { day: number; kind: DossierKind; title: string; rule: 'unan' | 'qmv'; yes: number; no: number; abst: number; pop: number; ok: boolean; against: CountryId[]; deals?: CountryId[]; you?: number; on?: CountryId; note?: string }
/** Lezajlott csúcstalálkozó. f: formátum; ok: az egység mértéke (0–1); extra: rendkívüli ülés. */
export interface SummitRec { day: number; f: string; host?: CountryId; topic: string; ok: number; text: string; extra?: boolean }
/** Válság: államadósság (c), világgazdasági visszaesés, energiaár-válság, kereskedelmi háború (c és b között). */
export interface Crisis { id: string; kind: 'debt' | 'recession' | 'energy' | 'tradewar'; c?: CountryId; b?: CountryId; day: number; end?: number; note?: string }
export type IntlKind = 'sanction' | 'pact' | 'dispute' | 'summit' | 'eu' | 'crisis' | 'migr' | 'org' | 'coop' | 'un';
/** A nemzetközi krónika egy bejegyzése (szimulált esemény). */
export interface IntlLog { day: number; k: IntlKind; text: string; c?: CountryId[]; w: number }
export interface Intl {
  v: number; seq: number;
  sanctions: Sanction[]; pacts: Pact[]; disputes: Dispute[]; crises: Crisis[]; log: IntlLog[];
  /** az EU Tanácsa: függő ügyek, lezárt szavazások, tagjelöltek (st: 0 kérelmező, 1 tagjelölt, 2 tárgyal, 3 a játék során csatlakozott; join: a csatlakozás kitűzött napja; wait: eddig áll a folyamat; prog: a tárgyalások előrehaladása 0–1), a többéves pénzügyi keret, a soros elnök, a szolidaritási mechanizmus vége, ügyfajtánként a legutóbbi döntés napja */
  eu: { dossiers: Dossier[]; votes: EuVote[]; cand: Record<CountryId, { st: number; since: number; prog: number; doc?: boolean; wait?: number; join?: number; u?: boolean; /** az utolsó vétó a folyamatban: a vétózók köre (ugyanazok ismételt vétója az első után nem hír); régi mentésben hiányzik */ vt?: string }>; mff: { from: number; to: number; size: number; round: number; done: boolean }; pres?: CountryId; solid?: number; last: Record<string, number> };
  /** csúcstalálkozók: a következő rendes ülés napja formátumonként és a lezajlottak */
  next: Record<string, number>; summits: SummitRec[];
  /** a kétoldalú kereskedelem szorzója a kiinduló szinthez képest ('AAA|BBB' → szorzó; ami hiányzik, az 1) */
  trade: Record<string, number>;
  /** a kormányok külpolitikai iránya (−1 különutas … +1 a közös fellépés híve; a kezdő kormányoké adat híján 0) és a legutóbb látott kormány sorszáma */
  fp: Record<CountryId, number>; gov: Record<CountryId, number>;
  /** vándorlás: a válságok miatti éves nettó ráta országonként; az elmúlt nagyjából 12 hónap áramlásai ('AAA>BBB' → ezer fő); a külföldön élő menekültek (millió fő): honnan → hová */
  migr: Record<CountryId, number>; flow: Record<string, number>; away: Record<CountryId, Record<CountryId, number>>;
  /** együttműködési formátumok: összetartás (0–1) és az, hogy működik-e */
  groups: Record<string, { act: number; on: boolean }>;
  /** a kezdőnapi népesség (millió fő) */ pop0: Record<CountryId, number>;
  /** havi mérőszámok a válságfigyeléshez: a világgazdaság növekedése, a gyenge és az erős hónapok száma */ m: { gw: number; low: number; high: number; en?: number; /** a világ összes súrlódása a vitamodellben */ fr?: number };
}
export interface World { intl?: Intl }
/** Az Ideo kiegészítése: a kormányra lépéskori elkötelezettség [demokratikus, jogállami] és a kormány addigi ideje hónapban (a kezdőnapon már kormányzó pártnál); a hatalom kísértése ehhez képest számít. */
export interface Ideo { pe?: [number, number, number]; /** a legutóbbi vereség utáni irányváltás: 1 radikalizálódás, −1 mérséklődés; győzelem törli. Ha újabb vereség követi, a másik irány felé billenti a vitát. */ lr?: number; /** 1, ha a mostani ellenzéki időszak a szimulációban kezdődött (a párt kormányról került ellenzékbe) */ sp?: number }
/** Az ElectRec kiegészítése: mi mozgatta a vezető kormánypárt támogatottságát az előző választás óta (a külföldi választói modell tagjai szerint, nagyság szerint rendezve). */
export interface ElectRec { why?: string[] }
/** A játszott ország pártjánál: a szimulációban hivatalba lépett valós pártelnök dokumentált besorolásából számolt célpont a négy irány-tengelyen (lásd ideology.ts: docDeviation). */
export interface Ideo { lt?: number[] }
/** A Polity kiegészítése: a kormányoldal futó intézményi átalakítása (`cg`: a kormány sorszáma, a terület sorszáma, iránya, kezdete, vége) és az elbukott kísérlet utáni
 *  várakozás (`cb`: területenként és irányonként eddig a napig ez a kormány nem próbálkozik újra); `o`: 1 = hatalomféltő átalakítás, 2 = reformlendület; `cm`: a sikeres átalakítás utáni lendület.
 *  Lásd src/polity/contest.ts. Régi mentésben hiányzik. */
export interface Polity { cg?: { gn: number; a: number; dir: number; from: number; until: number; o?: 1 | 2; /** K2: a konszolidációs szakasz üteme 0…1 (elbukott küzdelem után csökken), és 1, ha a szakasz bekerült a naplóba */ p?: number; big?: 1 }; cb?: { gn: number; u: Record<string, number> }; cm?: { gn: number; until: number; o?: 1 | 2 }; /** azok a területek, ahol ez a kormány (gn) maga hajtott végre hatalomféltő átalakítást: amíg hivatalban van, ott nem állít helyre */ cs?: { gn: number; a: number[] } }
/** A Polity kiegészítése (contest.ts; K3, K6, K7): `dl`: területenként az utolsó hatalomféltő leépítés napja (a terület a kormány távozása után is csak lassan áll helyre, amíg reform vagy megnyitás meg nem nyitja);
 *  `dz`: amennyit a hivatalban lévő kormány (gn) maga bontott le mutatónként. Régi mentésben hiányzik. */
export interface Polity { dl?: Record<string, number>; dz?: { gn: number; l: number[] } }
/** A Polity kiegészítése: alkotmányos réteg (src/polity/constitution.ts). Régi mentésben hiányzik, az első havi lépés pótolja. */
export interface Polity { con?: Constitution }
export type ConKind = 'republic' | 'restoration' | 'dynasty' | 'theocracy' | 'secular' | 'presidential' | 'parliamentary';
/** Folyamatban lévő alkotmányos eljárás: a kiírástól a döntésig hónapok telnek el. `gn`: az eljárást indító kormány sorszáma (ha közben más kormány alakul, az eljárás lekerülhet a napirendről). */
export interface ConProcess { k: ConKind; from: number; due: number; route: 'referendum' | 'parliament' | 'decree'; by: string; gn: number; why: string[] }
/** Az alkotmánytörténet egy sora. `r`: start = eljárás indult, ok = a változás megtörtént, fail = elbukott, drop = lekerült a napirendről, ext = más folyamat (népmozgalom, reform) hajtotta végre, throne = trónváltás. */
export interface ConEvent { d: number; k: ConKind | 'throne' | 'ext'; r: 'start' | 'ok' | 'fail' | 'drop' | 'ext' | 'throne'; t: string; why: string[]; fx: string[]; /** államforma, illetve kormányforma: [előtte, utána] */ f?: [string, string]; s?: [string, string]; route?: string; /** az igen szavazatok aránya */ yes?: number }
export interface Constitution {
  /** az utolsó havi lépés napja; az ekkor látott államforma és kormányforma (a más kód által végrehajtott váltás észleléséhez); a kormányforma az első lépéskor */
  at: number; sf: [string, string]; s0?: string;
  /** az alkotmányos változások és kísérletek teljes története (a Polity.log csak az utolsó 40 eseményt őrzi) */
  h: ConEvent[];
  /** a korona elfogadottsága 0…1 (csak monarchiában), a kezdőérték, a kezdőnapi állapotból becsült szint, az állapot viszonyítási alapja
   *  [stabilitás (lassan követi a ténylegeset), korrupció, elégedettség, feszültség, demokráciaindex, az uralkodás hosszából eredő kötődés],
   *  és a tartós eltolások okonként: [kezdő becslés bizonytalansága, a kormányoldal irányultsága, a közvélemény lassú ingadozása, trónváltás, népszavazás megerősítő hatása, a közös korona székhelye] */
  cl?: number; cl0?: number; lv?: number; b0?: number[]; co?: number[]; co0?: number;
  /** közös korona: a székhely ország azonosítója (a székhelyen önmaga); az uralkodás kezdete (nap); a kormányoldal köztársasági irányultsága és a köztársaságpárti pártok mandátumaránya */
  seat?: string; rs?: number; g?: [number, number];
  /** a megszűnt monarchia emléke: a korona elfogadottsága a megszűnéskor, a megszűnés napja, közös korona volt-e */
  old?: { cl: number; d: number; sh?: 1 };
  /** felgyűlt nyomás folyamatonként („nyomáshónap”); a lezárt kérdések: eddig a napig nem kerülhetnek újra napirendre */
  q?: Record<string, number>; shut?: Record<string, number>;
  /** folyamatban lévő eljárás */
  pr?: ConProcess;
}
/** A krónikabejegyzés okai: a szimuláció állapotából vett tényezők, amelyek az eseményt előidézték (régebbi mentésben hiányzik; lásd src/game/context.ts: because, chron). */
export interface Chron { why?: string[] }
/** Okjegyzék egy tétele: `u` napig érvényes okok, amíg a krónika figyelője át nem veszi őket. */
export interface Cause { u: number; w: string[] }
/**
 * Választási okmérleg (src/society/ledger.ts): a legutóbbi parlamenti választás (vagy a követés kezdete) óta pártonként felhalmozott logaritmikus
 * támogatottság-változás a választói modell tagjai szerint. `d` a kezdőnap, `el` 1, ha választás napján indult; `s0` a kezdő támogatottság, `n0` a ciklus közben
 * megjelent párt első mérésének napja, `a` a tagonkénti összeg, `c` a kötődés összetevői pártonként (csoport × összetevő, a tagok saját lecsengésének követéséhez); `p` az előző mérés pillanatképe
 * (log-támogatottság, a kampány szinthatása, csoportonkénti kötődés, vezetői vonzerő).
 */
export interface Ledger { d: number; el?: 1; s0: Record<PartyId, number>; n0?: Record<PartyId, number>; a: Record<PartyId, number[]>; c: Record<PartyId, number[]>; p: { s: Record<PartyId, number>; c: Record<PartyId, number>; g: Record<PartyId, number[]>; l: Record<PartyId, number> } }
/** Egy párt választási okbontása: támogatottság a mérleg kezdetén (`a`) és a választás előtt (`b`), a listás eredmény (`r`), a modell tagjai százalékpontban (`t`, a sorrend: LEDGER_TERMS) és a választás napi tagok (`e`: félidős szavazás, választásnapi ingadozás, levélszavazat és kerekítés, végül – ha volt – a hivatalban lévők előnye az egyenlőtlen feltételekből). */
export interface PartyCauses { a: number; b: number; r: number; t: number[]; e: [number, number, number] | [number, number, number, number]; n0?: number }
/** Az ElectionRecord kiegészítése: a parlamenti választás okbontása pártonként (`from`: a mérleg kezdőnapja, `el`: az előző választás napján indult-e, `lead`: a kormányt vezető párt, `sat`, `yrs`: elégedettség és a vezető kormánypárt hatalmi ideje a választáskor). */
export interface ElectionRecord { causes?: { from: number; el?: 1; lead?: PartyId; sat: number; yrs: number; p: Record<PartyId, PartyCauses> } }
export interface Nation { /** okjegyzék és választási okmérleg; régebbi mentésben hiányoznak, az első lépés pótolja */ because?: Record<string, Cause>; ledger?: Ledger }
/** A Polity kiegészítése: a legutóbbi megnyitás vagy ellenzéki áttörés előtti hatalom pártjai (`og`). Régi mentésben hiányzik. */
export interface Polity { og?: string[] }
// --- A hatalmi kör (src/polity/court.ts): ahol a végrehajtó hatalom nem szabad és tisztességes versenyben dől el. Minden értéke modellbecslés, illetve szimulált állapot. ---
/**
 * Hatalmi tömb. `k`: sec biztonsági szolgálatok, army hadsereg, party párt- és államapparátus, tech gazdasági elit és technokraták, clergy vallási vezetés, dyn uralkodóház, reg helyi és törzsi előkelők.
 * `w`: súly (összegük 1); `loy`: hűség a hatalom birtokosához 0…1; `st`: irány 0 (keményvonalas) … 1 (reformpárti); `head`: a tömb vezetője (kitalált szereplő az ország szereplői között);
 * `m`: a tömb és a vezetés viszonyának lassan változó egyedi összetevője; `fear`: tisztogatás utáni fegyelem (gyorsan múlik); `res`: sérelem (lassan múlik, gyenge vezetésnél üt vissza).
 */
export interface Bloc { k: string; w: number; loy: number; st: number; head: string; m: number; fear: number; res: number }
/**
 * Egy ország hatalmi köre. `seat`: a hatalom tényleges birtokosa az államfő (H) vagy a kormányfő (G); `r`: a személye (hiányzik, ha a kezdőnapi adat nem nevezi meg); `since`: hivatalának kezdete
 * (valós személynél a dokumentált nap); `rs`: a kitalált hatalombirtokos saját iránya (annak a tömbnek az iránya, amelyből jött; valós személyhez a program nem rendel ilyet);
 * `own`: a hatalombirtokos távozásáról ez a modell dönt (nem a választás); `g`: a vezetés szorítása 0…1; `gd`: az összetevői [a tömbök súlyozott hűsége, gazdaság és közhangulat, stabilitás,
 * külső nyomás, mozgósítás, hivatali idő]; `per`: a hatalom személyhez kötöttsége 0 (intézményesített, kollektív) … 1 (személyi uralom); `course`: a vezetés irányvonala 0 (keményvonalas) … 1 (reformpárti);
 * `soc`: a részvétel iránti társadalmi igény 0…1 (lassan változik); `rep`: a megtorlás emléke; `kx`: a válság megszokott szintje (a tartós nehézség emléke);
 * `cr`: folyamatban lévő utódlási válság (kezdet, eltelt hónapok, a tömbök igényének ereje a `b` sorrendjében, az ideiglenes vezető tömbje); `ref`: felülről indított reformfolyamat (kezdet, a mutatók induló értéke);
 * `hard`: szigorodó irányvonal kezdete; `stale`: hány hónapja áll patthelyzetben a vezetés és a mozgósított társadalom; `pm`: a kormányátalakítások halványuló száma (a biztonsági szelep kopása);
 * `ch`: az ellenzék mandátumaránya a parlamentben ott, ahol a kormányt nem a parlament adja; `fh`: a megnyitás előtti államfő még hivatalban van (az alapító választásig);
 * `sig`: a tömbszerkezet alapja; `s`: számlálók a mérésekhez (események és vezetőváltások fajtánként); `d`: az utolsó lépés napja.
 */
export interface Court { b: Bloc[]; seat: 'H' | 'G'; r?: string; since: number; rs?: number; own?: 1; g: number; gd: number[]; per: number; course: number; /** az irányvonal viszonyítási szintje (a kezdőnapon, illetve a legutóbbi megnyitás után) és a mutatókra eddig érvényesített, ezzel arányos eltolás */ c0?: number; off?: number; soc: number; rep: number; kx: number; cr?: { d: number; n: number; c: number[]; k: string }; ref?: { d: number; i: number[] }; hard?: number; stale: number; pm: number; ch?: number; fh?: 1; sig: string; s: Record<string, number>; d: number }
export interface Polity { /** a hatalmi kör (court.ts); régi mentésben hiányzik, az első havi lépésben jön létre */ rc?: Court }
/** K11 – felfüggesztett alkotmányos rend: a törés napja (`d`) és eredete (`k`: doc = a dokumentált idősor szerint a kezdőnap előtt, coup = hatalomátvétel, annul = megsemmisített választás a szimulációban);
 *  `y`: a dokumentált törés éve. A törés előtti szintek a `pre` mezőben. Régi mentésben hiányzik: a dokumentált eset pótlódik (seed.ts: ensurePolity), katonai vezetésnél a `junta` napja érvényes. */
export interface Polity { sus?: { d: number; k: 'doc' | 'coup' | 'annul'; y?: number } }
/** K12 – a megnyitás folytatódásának kezdete (a szabad megnyitás, illetve a korlátozott versenyben tartott választás napja); amíg tart, az átmenet erői, majd az új kormány az elkötelezettségük arányában tovább nyitják az intézményeket (regime.ts: stepOnward). Régi mentésben hiányzik. */
export interface Polity { on?: number }
/** K8d – a kör figyeli, hány hónapja nagy megszakítás nélkül a mozgósítás ebben a rendszertípusban (a tüntetésekkel kikényszerített váltás feltétele). Régi mentésben hiányzik: nulláról indul. */
export interface Court { hot?: number }
/** K17 – a világ demokráciaindexének havi átlaga az elmúlt három évben (legfeljebb 37 érték): a legutóbbi elmozdulása hat a megnyitások esélyére (regime.ts: worldTrend). Régi mentésben hiányzik. */
export interface World { demo3?: number[] }
/** K11 – a dokumentált felfüggesztett rendek beállítása megtörtént (seed.ts: ensurePolity). Régi mentésben hiányzik: az első lépés pótolja. */
export interface World { sus0?: 1 }
/** A modul nélküli országok hivatalban lévő államfőinek megbízatási határideje beállt (constitution.ts: seedHeadTerms). Régi mentésben hiányzik: az első lépés egyszer pótolja. */
export interface World { hdt?: 1 }
/** A kormányoldal intézményi hatása a legutóbbi besorolásváltás óta kormányonként (gn: a kormány sorszáma, n: a pártjai, dn és up: a leépített, illetve helyreállított összeg): a besorolásváltás oka azt a kormányt nevezi meg, amelyik alatt
 *  a változás történt (regime.ts: whoDid). Régi mentésben hiányzik. */
export interface Polity { gl?: { gn: number; n: string; dn: number; up: number }[] }
// --- Az Egyesült Államok mély modellje (src/usa). Régi mentésben hiányzik: akkor az ország az egyszerűsített általános modellel fut tovább. ---
export interface World { us?: UsState }
/** A játékos amerikai pályája (helyi, tagállami vagy szövetségi szinten); lásd src/usa/career.ts. */
export interface Player { us?: UsCareer }
// --- A játszott ország rendszerváltásai (src/polity/host.ts, src/politics/{order,turning}.ts, src/career/regime.ts). Minden mező választható: ha hiányzik, a rendes alkotmányos működés érvényes. ---
/**
 * A hatalom birtoklásának sorszáma a játszott országban: `no` csak akkor nő, ha a kormány vezető pártja változik, vagy egy törés a hatalom birtokosát cseréli le (nem minden kormányalakításkor, mint a `Country.govNo`);
 * `since`: a kezdete; `lead`: a vezető párt ('' = párt nélküli vezetés); `brk`: az első törés napja és fajtája (soha nem törlődik: utána dokumentált személy nem tölthet be csúcstisztséget).
 */
export interface Power { no: number; since: number; lead: PartyId; brk?: { day: number; k: BreakKind } }
export type BreakKind = 'coup' | 'annul' | 'emergency' | 'revolt';
/** Megszámolt, de még le nem zárt választási eredmény: egy éjszakát vár a játékos válaszára. `rec`: a jegyzőkönyv, `nat`: az országos szavazatok, `seats`, `winners`: a mandátumok és a körzetek győztesei, `pres`: az aznapi elnökválasztás sorsolt eredménye, `gov`: a távozó kormány pártjai. */
export interface VoteCount { day: number; rec: ElectionRecord; nat: Record<PartyId, number>; seats: Record<PartyId, number>; winners: Record<string, PartyId>; pres?: { win: PartyId; shares: [PartyId, number][] }; gov: PartyId[] }
/** A választás előtti állapot a kormány megalakulásáig: a nap, a hatalom régi sorszáma, a régi kormánypártok, a pártok támogatottsága, a közhangulat, a hivatalban lévők szorzója és a nélküle számolt győztes. */
export interface VoteMemo { day: number; no: number; gov: PartyId[]; before: Record<PartyId, number>; sat: number; f: number; fair?: PartyId }
export interface Nation { power?: Power; /** a hatalmi kör személyei: a tömbök (kitalált) vezetői és a két csúcstisztség betöltőjének tükörképe; nem a `Country.elite`, hogy annak egyik olvasója se találkozzon második szereplőgárdával */ circle?: Elite;
  count?: VoteCount; memo?: VoteMemo; /** a játékos elutasított lépései: a legutóbbi elutasítás napja lépésenként (kulcs: career/regime.ts: stepKey), és a futó szakasz nyitott kérdése („phase”) */ offers?: Record<string, number> }
/** közhangulat az országok közös mércéjén (a játszott országban a `satisfaction` a saját választói modell elégedettsége): world/diplomacy.ts: stepWorld */
export interface Country { mood?: number }
/** A játszott ország dokumentált felfüggesztett rendjéről is döntés született (seed.ts: ensurePolity; a `sus0` a játszott országot kihagyta). */
export interface World { sus1?: 1 }
/** párt nélküli kormány: katonai vezetés, ideiglenes vezetés az alapító választásig, illetve berendezkedett (polgári formát öltött) vezetés; ilyenkor a `parties` üres lehet */
export interface Government { kind?: 'junta' | 'interim' | 'state' }
/** A hatalom birtokosának egy lépése adatként: `k` a lépés, `a` a terület sorszáma (contest.ts: AREAS), `day` a felajánlás napja. */
export type PowerStep = 'drive' | 'reform' | 'phase' | 'postpone' | 'annul' | 'protest' | 'purge' | 'harden' | 'liberal' | 'restore' | 'pressed' | 'opening';
export interface RegimeStep { k: PowerStep; a?: number; day: number }
/** `def`: a válasz nélkül érvényesülő lehetőség azonosítója; `reg`: a kártya mögötti hatalmi lépés */
export interface Situation { def?: string; reg?: RegimeStep }
/** Kitalált kormányfő vagy államfő személyes elkötelezettsége és hangja: [demokratikus, jogállami, radikalizmus, populizmus]; egyszer számolódik (polity/elite.ts: mirrorOf). Valós személynek és a játékos szereplőjének nincs. */
export interface Actor { cm?: number[] }
/** a hivatalban lévők választásnapi előnye: `f` a szavazataik szorzója, `fair` az előny nélkül számolt győztes */
export interface ElectionRecord { adv?: { f: number; fair?: PartyId } }
/** Világévkönyv (src/world/yearbook.ts): évente egy tömör sor minden országról, csak megjelenítéshez; a szimuláció nem olvassa. Régi mentésben hiányzik. */
export interface World { yb?: import('./yearbook.ts').Yearbook }
