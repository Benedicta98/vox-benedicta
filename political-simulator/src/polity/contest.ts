/**
 * A kormányoldal és az intézmények viszonya nem egyenletes sodródás, hanem vitatott, kimenetelében nyitott politikai küzdelmek sora.
 *
 * Korábban a mutatók minden hónapban ugyanazzal a képlettel közeledtek ahhoz a szinthez, amelyet a kormányoldal elkötelezettsége kijelölt. Ebből két hiba
 * következett: ugyanaz az ország minden játszmában ugyanazt az utat járta be (a kiinduló adatokból a pálya előre kiszámítható volt), és a változás mindenütt
 * lassú és egyenletes volt, holott a dokumentált múltban az intézmények az országok többségében alig mozdulnak, néhányban viszont néhány év alatt nagyot.
 *
 * Most a szándék (a régi képlet szerinti havi elmozdulás) csak a hajlamot adja:
 *  – átalakítás nélkül a mutatók csak lassan szivárognak a kormányoldal szándéka felé (IDLE);
 *  – a kormányoldal időnként átalakításba kezd egy területen (igazságszolgáltatás, nyilvánosság, választási szabályok, a végrehajtó hatalom ellensúlyai): az esély a szándék
 *    erejével arányos, gyenge szándék mellett egy cikluson belül többnyire el sem indul; hogy melyik területen, az is a szándék erejével arányos esély, nem előre eldöntött sorrend;
 *  – az átalakítás sorsa az erőviszonyokon múlik (mandátumarány, a kormányzás ideje, az intézmények ellenállása, uniós tagság, tiltakozó mozgósítás), de nem dől el előre:
 *    elbukhat a bíróságon, a koalíción belül vagy az utcán. A bukásnak ára van (erősödő mozgósítás, a kormány megítélése romlik), és a kormány azon a területen évekig
 *    nem próbálkozik újra (más területen igen);
 *  – ha sikerül, az érintett mutatók néhány év alatt gyorsan változnak (BOOST), amíg az átalakítás tart, vagy amíg a kormány meg nem bukik.
 * Ugyanez érvényes a helyreállításra: a reformot vétószereplők, alkotmányos küszöbök és koalíciós viták akaszthatják meg. Ami viszont a kormány magatartásán múlik
 * (a sajtó, a civil szervezetek és az ellenzék zaklatása, a jogok tiszteletben tartása, a választások lebonyolítása), ahhoz nem kell reform: az a kormányváltás után
 * magától, gyorsan rendeződik (SOFT).
 *
 * Hatalomféltő átalakítás. A dokumentált múltban (V-Dem, 2000–2025; a játék indexével) a választási demokráciákban és a hibrid rendszerekben országonként és évtizedenként
 * 0,3–0,4 nagy romlás (öt éven belül legalább 0,1) és 0,2–0,3 nagy javulás történt, és ezek többsége nem abból fakadt, hogy más elvi alapállású párt került kormányra:
 * hivatalban lévő kormányok tágították a saját mozgásterüket. Ezért a kormányoldal a kiinduló szinthez mért szándék nélkül is belefoghat egy terület átalakításába. Az esély az
 * állapotból jön (regime.ts): annál nagyobb, minél gyengébben elkötelezett a kormányoldal a korlátok iránt, minél nagyobb az ereje (az intézményi ellenállás a kísérlet sikeréről dönt),
 * minél inkább fenyegeti a bukás vagy válság, és minél több a leépíthető; erősen elkötelezett kormányoldalnál gyakorlatilag nulla. Ha sikerül, a terület mutatói a meglévő
 * szintjükkel arányosan esnek (RATE; annál kevésbé, minél elkötelezettebb a kormányoldal a korlátok iránt), és a siker felbátorít: a következő években nagyobb eséllyel jön újabb terület (MOM). A bukás lezárja a területet és megtöri a lendületet.
 *
 * Hatókör, konszolidáció, utóhatás. A dokumentált romlások szélesek és tovább tartanak: választási demokráciában, ha egy terület két év alatt legalább negyedével romlik, a többi három terület
 * ennek 0,40-szeresével mozog vele (kvartilisek 0,16–0,54; javulásnál 0,30, 0,08–0,49), és három évvel egy 0,05-os esés után az index átlagosan további 0,027-et veszít. Ezért:
 *  – az átalakítás a vezető területén teljes erővel hat, a többi területet pedig havonta az állapotból számolt arányban éri el (reachDown, reachUp): leépítésnél az erőfölényből (erő mínusz
 *    ellenállás) és az elkötelezettség gyengeségéből, reformnál a többség nagyságából és a mozgósításból. Erőfölény nélkül, illetve FIRM felett a leépítés nem terjed tovább;
 *  – a megnyert hatalomféltő átalakítás a kormány konszolidációs szakaszát nyitja meg: addig tart, amíg az állapot hordozza (erőfölény, gyenge elkötelezettség, és van még mit leépíteni),
 *    nem előre kisorsolt ideig. Közben újabb területekért is küzdelem indulhat: a megnyert küzdelem új vezető területet ad, az elvesztett lassítja a szakaszt, a kormányváltás lezárja.
 *    Megnyert küzdelem nélkül nem indulhat. Minden mutató csak addig a szintig megy, amelyet ez a kormányoldal elfogad (accept): innen a szakasz lassulása és vége;
 *  – a mélység mutatónként eltér (DEEP_DOWN): a választások esnek a legnagyobbat, a jogok kevésbé; ezért a besorolás többnyire a választási mutató miatt változik, nem a teljes összeomlás végén;
 *  – amit egy kormány leépített (minden elért terület), az a távozása után sem áll vissza magától: a helyreállás a szivárgás ütemére lassul, amíg reform vagy megnyitás újra meg nem
 *    nyitja a területet, vagy LOCK_DAYS le nem telik (Polity.dl). Amennyit a kormány maga bontott le (Polity.dz), az a saját választási előnye és a hatalmi lépések alapja (regime.ts).
 *
 * Reformlendület. Ennek tükörképe: az a kormányoldal, amely a fennállónál erősebb korlátokat fogad el, a kiinduló szinthez mért szándék nélkül is reformba kezdhet. Az esély
 * szintén az állapotból jön: a kormányoldal elkötelezettsége, az, hogy mennyivel marad el a fennálló szint attól, amit elfogad, a reformot követelő mozgósítás, az uniós
 * csatlakozási folyamat, és az, hogy új kormányról van-e szó. Ha sikerül, a terület mutatói a kormányoldal által elfogadott szint felé zárkóznak (RATE_UP); a vétószereplők
 * megakaszthatják, ahogy bármely más reformot.
 *
 * Minden indulás és minden bukás naplózott esemény okokkal (számokkal) és következményekkel. A szöveg országszintű: személyt nem nevez meg, valós szereplőnek nem tulajdonít szándékot.
 * A játszott országban a mechanizmus nem működik: ott a törvényhozás a játék része, a mutatók a régi, folyamatos képlet szerint követik a kormányoldalt.
 * Saját véletlenfolyam (`contest`): a régi mentések betölthetők, a folytatásuk ettől a ponttól az új szabály szerint alakul.
 */
import type { Country, Polity, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { clamp, dexp } from '../core/dmath.ts';
import { rngOf } from '../game/context.ts';
import { inCountry, pct } from '../i18n/hungarian.ts';
import { NM } from '../diplomacy/state.ts';
import { I, NI } from './dims.ts';
import { orderAge } from './seed.ts';
import { streamOf } from './host.ts';

// —— hangolható állandók (dokumentált mérce: V-Dem v16, 1990–2025, a játék besorolásával) ——
/** átalakítás nélkül a szándék ennyied része érvényesül; az átalakítás területén ennyiszerese */
export const IDLE = 0.2, BOOST = 5;
/** havi szándék (a terület mutatóinak összege), amely mellett az átalakítás elindulásának havi esélye a legnagyobb (H0) */
const FULL = 0.004, H0 = 0.1;
/** hatalomféltő átalakítás: a terület mutatóinak havi arányos esése (az erőviszonyoktól függő mélységgel szorozva), és a siker utáni lendület szorzója és ideje (nap) */
export const RATE = 0.03, MOM = 7, MOM_DAYS = 1100;
/** K1, hatókör leépítésnél: az erőfölény (erő mínusz ellenállás) egységére, REACH_MAX felé telítődve (egyetlen kormány sem tud egyszerre mindenütt a vezető terület ütemében átalakítani);
 *  mérce: a többi terület a vezető 0,40-szeresével mozog (alsó és felső kvartilis 0,16 és 0,54), a mutatóváltozások páronkénti korrelációja 0,66 */
const REACH_DOWN = 3, REACH_MAX = 0.6;
/** K1, hatókör reformnál; mérce: 0,30 (0,08–0,49) */
const REACH_UP = 0.6;
/** K1: a reform csak oda terjed tovább teljes erővel, ahol legalább ekkora az elmaradás a kormányoldal által elfogadott szinttől; ahol alig van mit javítani, arányosan kevésbé.
 *  Mérce: 0,84–0,92 közötti indexű liberális demokráciák hét év alatt 0,5%-ban emelkednek legalább 0,05-tel (e nélkül a modellben 3,4%) */
const NEED = 0.25;
/** e felett az elkötelezettség felett a kormányoldal nem fog hatalomféltő átalakításba, és a futó átalakítás nem terjed tovább; WEAK: a hiány ekkora arányánál teljes a hajlandóság */
export const FIRM = 0.92; const WEAK = 0.45;
/** K2/K4: a kormányoldal a saját mércéje szerinti szintnél (0,08 + 1,1 × elkötelezettség) hatalmi érdekből ennyi részével kevesebbel is beéri; FIRM-nél semmivel, és az engedmény a hiánnyal gyorsulva nő, FIRM − HOLD alatt teljes
 *  (accepts): aki a korlátokat nagyrészt elfogadja, a saját mércéje közelében áll meg. FULL_GIVE alatti elkötelezettségnél az engedmény arányosan kisebb (yieldOf), mert ott a mérce is alacsony.
 *  Ehhez jön, amennyit az erőfölény négyzete enged (YIELD_P), és amennyire a vereség vagy a válság szorítja (YIELD_T): ez a rész a választásokat teljes, a többi mutatót YIELD_REST súllyal éri: a szorongatott vagy
 *  korlátlan hatalom elsősorban a választást üríti ki. A leépítés a szint felett ROOM távolságon belül lassul. Mérce: D → H évi 1,25–1,51%, H → C 3,8–5,2%, C → Z 3,5–5,1%; a romlás folytatódása (−0,027 három év alatt)
 *  és a 0,20, illetve 0,30 feletti esések gyakorisága (0,056–0,089, illetve 0,021–0,032 évtizedenként) */
export const YIELD = 0.75, ROOM = 0.15; const HOLD = 0.25, FULL_GIVE = 0.8, YIELD_P = 0.9, YIELD_T = 0.3; export const YIELD_REST = 0.27;
/** K1/K7: ameddig az erős intézmények engedik: CAN_R feletti ellenállásnál (a mai szilárd liberális demokráciák szintje) a saját mérce alatti engedményből csak CAN rész érvényesül, CAN_W sávval lejjebb a teljes; ha a leépítés vagy a
 *  közhangulat az ellenállást ez alá viszi, a fék elenged. Mérce: 0,85 feletti indexű liberális demokráciából 25 év alatt 422 átfedő ablakból egy sem jutott hibrid vagy annál rosszabb rendszerbe; a hirtelen romlás erős korlátok mellett
 *  tizede a gyenge korlátok melletti gyakoriságnak */
const CAN = 0.1, CAN_R = 0.48, CAN_W = 0.08;
/** a kormány saját leépítésének zárja (nem ő állítja helyre) FIRM alatt ekkora sávban erősödik teljesre */
const EASE = 0.21;
/** K2: a megnyert küzdelem ennyi napra ad lendületet; amíg az állapot hordozza a szakaszt, mindig legalább CARRY_DAYS van hátra; mérce: az esés legnagyobb éve a teljes mélység fele, a 0,05-os esésű évek aránya 2,8% */
const WON_DAYS = 360, CARRY_DAYS = 120;
/** K2: a szakasz közben ennyiszeres az újabb terület átalakításának esélye; az elbukott küzdelem ennyiszeresére lassítja a szakaszt, amely havonta HEAL-lel tér vissza a teljes ütemhez */
const PRESS = 2, SLOW = 0.5, HEAL = 0.03;
/** K3: a leépített terület a kormány távozása után legfeljebb ennyi napig áll helyre csak a szivárgás ütemében; mérce: a besorolásváltások 4,5–6,5%-a fordul vissza két éven belül, az esések 46–70%-a feleződik öt éven belül */
const LOCK_DAYS = 5 * 365;
/** a szakasz akkor lesz önálló bejegyzés a krónikában, amikor a kormány által lebontott rész átlagosan elérte ezt (csak napló, az állapotot nem érinti) */
const TOLD = 0.06;
/** Berendezkedés: versengő autoriter és zárt rendszerben a reform sikerének esélye a rendszer korával csökken (legfeljebb OLD-dal, OLD_T éves időállandóval): a régi rendben kinevezett tisztségviselők, a rá szabott
 *  szabályok és az érdekeltségek hálója az évekkel megszilárdul. Mérce: a versengő autoriter rendszerből felfelé lépés évente a váltás utáni két évben 13%, két–négy év után 6,5%, öt–kilenc után 3,8%, tíz év után 2,5% */
const OLD = 0.45, OLD_T = 5;
/** A leépítés és a reform mutatónként nem egyforma mély: a hivatalban lévők először azt alakítják át, amin a hatalom megtartása múlik (a választások lebonyolítása, a törvényhozás és a független szervek súlya), a
 *  jogok és az ellenzéki szervezkedés szabadsága kevésbé romlik; a javulás ugyanott a legnagyobb. Ezért vált típust egy ország a dokumentált múltban jóval a határérték feletti indexnél is: a lefelé lépések
 *  85–92%-át a választások mutatója dönti el. A mutató szorzója a kilenc mutató átlagához (1) képest, az INDS sorrendjében; a puccsok és hatalmi lépések a választásokat külön is érik, ezért itt a mérce alatti a szorzó.
 *  Mérce: ötéves, legalább 0,05-os indexváltozások választási demokráciában és hibrid rendszerben – esés: sajtó 1,1, bíróságok 0,7–1,0, választások 1,4–1,6, parlament 1,0–1,2, fékek 0,9, civilek 1,0,
 *  ellenzék 0,8–1,05, jogok 0,6–0,8, független szervek 1,0; emelkedés: 1,05, 1,0, 1,3–1,4, 1,2, 1,0, 1,0, 0,6–0,7, 0,7–0,9, 1,0 */
export const DEEP_DOWN = [1.05, 0.95, 1.3, 1.15, 0.95, 0.95, 0.9, 0.7, 0, 1.05], DEEP_UP = [1, 1.05, 1.15, 1.2, 0.95, 1, 0.65, 0.8, 0, 1];
/** reformlendület: a terület mutatói havonta a kormányoldal által elfogadott szinttől való elmaradásuk ekkora részével emelkednek (a többség nagyságától függő mélységgel szorozva) */
export const RATE_UP = 0.043;
// —— a hangolható állandók vége ——
/** a kormány magatartásán múló mutatók: a helyreállításukhoz nem kell reform */
export const SOFT = new Set<number>([I.press, I.civil, I.opp, I.rights, I.elect]);
/** az elkötelezettség gyengesége 0…1: FIRM felett nulla */
export const weakness = (commit: number): number => clamp((FIRM - commit) / FIRM / WEAK, 0, 1);
/** K2/K4: a szint, amelyet a kormányoldal hatalmi érdekből még elfogad (a választásokat sem engedi teljesen el: legfeljebb 95%-ról mond le); `tgt`: a saját mércéje szerinti szint, `yld`: legfeljebb ennyi részéről mond le */
export const accepts = (tgt: number, commit: number, yld: number): number => { const s = clamp((FIRM - commit) / HOLD, 0, 1); return tgt * (1 - Math.min(0.95, yld) * s * Math.sqrt(s)); };
/** K2/K4: a saját mércéje szerinti szint ekkora részéről mond le a kormányoldal hatalmi érdekből: a mérce szerinti rész az elkötelezettséggel arányos (aki eleve kevés korlátot fogad el, annak a mércéje is alacsony, kevés a további engedménye);
 *  hozzáadódik, amennyit az erőfölény megenged (`over`: erő mínusz ellenállás), és amennyire a vereség vagy a válság szorítja (`stress` 0…1); erős intézmények (`resist`) mellett a saját részből csak CAN érvényesül; a többlet az elkötelezettség hiányával arányos: aki a korlátokat
 *  nagyrészt elfogadja, az szorult helyzetben sem üríti ki a választásokat */
export const yieldOf = (commit: number, over: number, stress: number, resist = 0): { own: number; more: number } => { const s = clamp(over, 0, 1); return { own: YIELD * clamp(commit / FULL_GIVE, 0, 1) * (CAN + (1 - CAN) * clamp((CAN_R - resist) / CAN_W, 0, 1)), more: weakness(commit) * (YIELD_P * s * s + YIELD_T * stress) }; };
/** K1: a leépítés ekkora arányban éri el a többi területet; erőfölény nélkül, illetve erős elkötelezettségnél nulla */
export const reachDown = (power: number, resist: number, commit: number): number => REACH_MAX * (1 - dexp((-REACH_DOWN * Math.max(0, power - resist) * weakness(commit)) / REACH_MAX));
/** K1: a reform ekkora arányban éri el a többi területet: a többség nagysága és a mozgósítás */
export const reachUp = (share: number, mob: number): number => clamp(REACH_UP * clamp((share - 0.45) / 0.3 + mob, 0, 1), 0, 1);
interface Area { key: string; name: string; ks: number[]; down: string; up: string; downFx: string; upFx: string }
export const AREAS: Area[] = [
  { key: 'just', name: 'igazságszolgáltatás és ellensúlyok', ks: [I.courts, I.checks], down: 'a bíróságok és az alkotmányos ellensúlyok átalakítása', up: 'igazságügyi reform: a bíróságok függetlenségének és az ellensúlyoknak a megerősítése', downFx: 'gyengül a bíróságok függetlensége és a végrehajtó hatalom ellenőrzése', upFx: 'erősödik a bíróságok függetlensége és a végrehajtó hatalom ellenőrzése' },
  { key: 'media', name: 'sajtó és civil szervezetek', ks: [I.press, I.civil], down: 'a sajtó és a civil szervezetek mozgásterének szűkítése', up: 'a sajtószabadság és a civil szervezetek mozgásterének helyreállítása', downFx: 'szűkül a nyilvánosság és a civil szervezetek tere', upFx: 'tágul a nyilvánosság és a civil szervezetek tere' },
  { key: 'vote', name: 'választási szabályok és ellenzéki jogok', ks: [I.elect, I.opp], down: 'a választási szabályok és az ellenzék jogainak átírása', up: 'választási reform: tisztább verseny és erősebb ellenzéki jogok', downFx: 'a választási verseny a hivatalban lévők felé billen', upFx: 'kiegyenlítettebb választási verseny' },
  { key: 'exec', name: 'törvényhozás, független szervek és jogok', ks: [I.parl, I.auton, I.rights], down: 'a végrehajtó hatalom megerősítése a törvényhozással és a független szervekkel szemben', up: 'a törvényhozás és a független intézmények megerősítése', downFx: 'gyengül a törvényhozás és a független szervek súlya', upFx: 'erősödik a törvényhozás és a független szervek súlya' },
];
/** a többi terület mutatói területenként (a hatókörhöz) */
const OTHERS = AREAS.map((_, a) => AREAS.flatMap((A, i) => (i === a ? [] : A.ks)));
const ZERO: number[] = new Array<number>(NI).fill(0); Object.freeze(ZERO);
const NONE = AREAS.map(() => 0), NO_KEYS: ReadonlySet<number> = new Set();
const AOF = new Array<number>(NI).fill(-1); AREAS.forEach((a, i) => { for (const k of a.ks) AOF[k] = i; });
/** K6, K7: amennyit a hivatalban lévő kormány maga bontott le a kilenc intézményi mutatóból, átlagosan; más kormány alatt nulla */
export const ownLoss = (P: Polity, gn: number): number => { if (P.dz?.gn !== gn) return 0; let s = 0; for (const x of P.dz.l) s += x; return s / (NI - 1); };
/** a hatókör a naplóban: mely területeket éri el az átalakítás és mekkora arányban */
const spread = (b: number, a: number, dir: number): string[] => (b < 0.1 ? [] : [`${dir < 0 ? 'a leépítés' : 'a reform'} a vezető terület ütemének ${pct(b, 0)}-ával a többi területet is eléri: ${AREAS.filter((_, i) => i !== a).map((x) => x.name).join('; ')}`]);
/** az okok szövege csak akkor készül el, ha bejegyzés születik */
const said = (x?: string[] | (() => string[])): string[] => (typeof x === 'function' ? x() : x ?? []);
const num = (x: number): string => x.toFixed(2).replace('.', ',');
const p100 = (x: number): string => `${Math.round(100 * x)}/100`;
export interface ContestIn { /** a régi képlet szerinti havi elmozdulás mutatónként (véletlen tag nélkül) */ base: number[]; /** a kormányoldal neve, mandátumaránya, ereje (0,15…1,5), az ellenállás (0…0,85) */ names: string; share: number; power: number; resist: number;
  /** a kormányoldal elkötelezettsége (a két mérce átlaga) és az uniós tagság fékező hatása */ commit: number; eu: number; /** a nemrég kivívott intézmények védelme az ellenállásban (regime.ts: hardWon) */ won?: number; /** a kitalált kormányfő irányvonalából eredő ok, ha az átalakítás irányába mutat */ hog?: string; hd?: number;
  /** a hatalomféltő átalakítás havi esélye (az állapotból számolva; 0, ha nem jön szóba) és az okai */ opp?: number; oppWhy?: string[] | (() => string[]);
  /** a reformlendület havi esélye, az okai, és a kormányoldal által elfogadott szint mutatónként */ ref?: number; refWhy?: string[] | (() => string[]); tgt?: number[];
  /** a leépítés saját mércéje mutatónként (regime.ts: ownLevel); ha hiányzik, `tgt` */ low?: number[];
  /** a kormányoldal hatalmi érdekből a saját mércéje szerinti szint ekkora részéről mond le (yieldOf: own) */ yld?: number; /** és ennyivel többről az erőfölénye, illetve a fenyegetettsége miatt (yieldOf: more) */ more?: number }
export interface ContestOut { /** a szándékból mutatónként ennyi érvényesül */ mult: number[]; /** a hatalomféltő átalakítás (≤ 0), illetve a reformlendület (≥ 0) közvetlen havi hatása mutatónként a vezető területen */ extra: number[];
  /** K1: ugyanez a többi területen, amelyet az átalakítás elér */ reach: number[] }

/** Futó átalakítás és kísérlet nélküli hónap: a szándékból csak a szivárgás (`IDLE`) érvényesül, a gyorsan helyreálló területeken a teljes helyreállítás. Az amerikai mély modell idején ez fut a `contest` helyett. */
export const idleOut = (base: readonly number[]): ContestOut => ({ mult: base.map((d, k) => (SOFT.has(k) && d > 0 ? 1 : IDLE)), extra: ZERO, reach: ZERO });
/**
 * Havi lépés: a futó átalakítás nyilvántartása, új átalakítás indulása vagy bukása. Visszaadja, hogy a szándékból mutatónként mennyi érvényesül ebben a hónapban,
 * és a hatalomféltő átalakítás közvetlen hatását. `log` a rezsimmodul naplózója (körkörös import nélkül adjuk át).
 */
export function contest(w: World, c: Country, o: ContestIn, log: (e: { k: string; t: string; why: string[]; fx: string[] }, weight: number, tone: number) => void): ContestOut {
  const P = c.pol as Polity, gn = c.govNo, day = w.day, mult = new Array<number>(NI).fill(IDLE), out: ContestOut = { mult, extra: ZERO, reach: ZERO }; let extra = ZERO, reach = ZERO; // hatás csak futó átalakításnál van: addig a közös nullatömb
  // amit egy kormány a saját hatalma védelmében maga épített le, azt nem ő állítja helyre: azon a területen, amíg hivatalban van, a helyreállítás szünetel (kormányváltáskor megszűnik).
  // Ha a kormányoldal elkötelezettsége közben megerősödött (FIRM közelébe került), a zár arányosan oldódik.
  // Enélkül ugyanaz a kormány felváltva szűkített és lazított, a rezsimbesorolás pedig egy–két évente oda-vissza váltott.
  if (P.cs && P.cs.gn !== gn) delete P.cs; const lock = clamp((FIRM - o.commit) / EASE, 0, 1), own = P.cs ? new Set(P.cs.a.flatMap((a) => AREAS[a].ks)) : NO_KEYS;
  for (const k of SOFT) if (o.base[k] > 0) mult[k] = 1;
  // K3: amit egy korábbi kormány leépített, az magától csak a szivárgás ütemében áll helyre, amíg reform vagy megnyitás újra meg nem nyitja a területet, vagy az idő el nem telik
  if (P.dl) { if (P.tr?.k === 'opening') delete P.dl; else { if (P.cg && P.cg.dir > 0) delete P.dl[P.cg.a];
    for (const a of Object.keys(P.dl)) { if (day - P.dl[a] > LOCK_DAYS) { delete P.dl[a]; continue; } if (P.cs?.a.includes(+a)) continue; for (const k of AREAS[+a].ks) if (o.base[k] > 0) mult[k] = IDLE; } if (!Object.keys(P.dl).length) delete P.dl; } }
  if (P.dz && P.dz.gn !== gn) delete P.dz;
  for (const k of own) if (o.base[k] > 0) mult[k] *= 1 - lock;
  // K2: az elfogadott szint és a szakasz fennmaradásának feltétele: erőfölény, gyenge elkötelezettség, és van még mit leépíteni. A lejárat havonta tolódik, amíg az állapot hordozza
  const accept = (k: number): number => accepts(o.low?.[k] ?? o.tgt?.[k] ?? 0.08 + 1.1 * o.commit, o.commit, ((o.yld ?? YIELD) + (o.more ?? 0) * (k === I.elect ? 1 : YIELD_REST)) * DEEP_DOWN[k]), room = (k: number): number => clamp((P.i[k] - accept(k)) / ROOM, 0, 1);
  let br = P.cg ? reachDown(o.power, o.resist, o.commit) : 0; // csak futó vagy most induló átalakításnál kell
  if (P.cg?.o === 1 && P.cg.gn === gn && day < P.cg.until && br >= 0.05 && AREAS.some((A) => A.ks.some((k) => room(k) > 0.1))) P.cg.until = Math.max(P.cg.until, day + CARRY_DAYS);
  if (P.cg && (P.cg.gn !== gn || day >= P.cg.until)) { const g = P.cg; delete P.cg;
    if (g.o && g.gn === gn) P.cm = { gn, until: day + MOM_DAYS, o: g.o };
    if (g.o === 1 && g.big) log({ k: 'consend', t: `Lezárul a hatalomkoncentráció szakasza ${inCountry(NM(c.id))}`, why: [g.gn !== gn ? 'kormányváltás történt' : br < 0.05 ? `a kormányoldal ereje (${num(o.power)}) már nem haladja meg érdemben az intézményi ellenállást (${num(o.resist)})` : `a fennmaradó korlátok szintje már nem haladja meg érdemben azt, amit a kormányoldal elfogad (elkötelezettsége ${p100(o.commit)})`, `a szakasz ${Math.max(1, Math.round((day - g.from) / 30))} hónapig tartott`],
      fx: ['a leépített területek maguktól csak lassan állnak helyre; a helyreállításukhoz reform kell'] }, 0.45, 0.1); }
  if (P.cb && P.cb.gn !== gn) delete P.cb; if (P.cm && (P.cm.gn !== gn || day >= P.cm.until)) delete P.cm;
  // a futó átalakítás hatása: a szándék felgyorsul a területen; a hatalomféltő átalakítás a szinttel arányosan visz le, annál mélyebbre, minél nagyobb az erőfölény;
  // a reformlendület a kormányoldal által elfogadott szint felé zárkóztat, annál gyorsabban, minél nagyobb a többség
  const gapUp = (k: number): number => Math.max(0, (o.tgt?.[k] ?? 0) - P.i[k]);
  // a hatalomféltő átalakítás mélysége a kormányoldal elkötelezettségétől is függ: aki a korlátokat nagyrészt elfogadja, az a saját hatalma védelmében is csak keveset bont le
  // (enélkül a korlátok iránt 90/100-ban elkötelezett kormányoldal ritka kísérlete ugyanakkorát vitt le, mint a korlátokat elutasítóé)
  const will = clamp(0.4 + 1.3 * (1 - o.commit / 0.92), 0.4, 1);
  const run = (): ContestOut => { extra = out.extra = new Array<number>(NI).fill(0); reach = out.reach = new Array<number>(NI).fill(0); const g = P.cg!, depth = clamp(0.6 + o.power - o.resist, 0.4, 1.4) * will, up = clamp(0.45 + 0.55 * (o.share / 0.6), 0.45, 1.1), ks = AREAS[g.a].ks;
    for (const k of ks) { if (o.base[k] * g.dir > 0) mult[k] = BOOST; if (g.o === 1) extra[k] = -RATE * DEEP_DOWN[k] * depth * (g.p ?? 1) * room(k) * P.i[k]; else if (g.o === 2) extra[k] = RATE_UP * DEEP_UP[k] * up * gapUp(k); }
    // a többi terület: a havonta újraszámolt hatókör arányában
    if (g.dir > 0) { const bu = reachUp(o.share, P.mob); for (const k of OTHERS[g.a]) if (g.o === 2) { const gap = gapUp(k); reach[k] = bu * clamp(gap / NEED, 0, 1) * RATE_UP * DEEP_UP[k] * up * gap; } }
    else for (const k of OTHERS[g.a]) { if (g.o === 1) reach[k] = -br * RATE * DEEP_DOWN[k] * depth * (g.p ?? 1) * room(k) * P.i[k]; else if (o.base[k] < 0) mult[k] = IDLE + (BOOST - IDLE) * br; }
    if (g.o === 1) { g.p = Math.min(1, (g.p ?? 1) + HEAL); const cs = (P.cs ??= { gn, a: [] }), dl = (P.dl ??= {}), dz = (P.dz ??= { gn, l: new Array<number>(NI).fill(0) });
      AREAS.forEach((A, i) => { if (i !== g.a && br < 0.1) return; if (!cs.a.includes(i)) cs.a.push(i); dl[i] = day; for (const k of A.ks) if (o.base[k] > 0) mult[k] = 0; });
      for (let k = 0; k < NI; k++) dz.l[k] -= extra[k] + reach[k];
      // a szakasz akkor válik önálló eseménnyé, amikor a kormány által lebontott rész átlagosan elérte a küszöböt
      const own = ownLoss(P, gn); if (!g.big && own >= TOLD) { g.big = 1; const hit = AREAS.map((A, i) => ({ A, v: A.ks.reduce((x, k) => x + dz.l[k], 0) / A.ks.length, i })).filter((x) => x.v >= 0.02).sort((x, y) => y.v - x.v);
        log({ k: 'consol', t: `Tartós hatalomkoncentráció ${inCountry(NM(c.id))}: az átalakítás ${hit.length > 1 ? 'több területre is kiterjed' : 'elmélyül'}`, why: [`a kormányoldal (${o.names}) ereje ${num(o.power)}, az intézményi ellenállás ${num(o.resist)} (azonos skálán)`, `elkötelezettsége a hatalmi korlátok iránt ${p100(o.commit)}`, ...(br >= 0.1 ? [`a többi területet a vezető terület ütemének ${pct(br, 0)}-ával éri el`] : [])],
          fx: [`eddig leépült: ${hit.map((x) => `${x.A.name} −${Math.round(100 * x.v)}`).join(', ')} pont`, br >= 0.05 ? 'amíg az erőviszonyok nem változnak, a leépítés folytatódik' : 'a kormányoldal ereje már nem haladja meg érdemben az ellenállást: a szakasz kifulladóban van'] }, 0.6, -0.4); } }
    return out; };
  const on = P.cg?.o === 1; if (P.cg && !on) return run();
  const blocked = (i: number, dir: number): boolean => (P.cb?.u[i + (dir < 0 ? '-' : '+')] ?? 0) > day || (dir > 0 && lock >= 0.5 && !!P.cs?.a.includes(i));
  // a szándék területenként (az a terület, ahol ez a kormány ebben az irányban nemrég elbukott, egy ideig nem jön szóba)
  const S = AREAS.map((A, i) => { let s = 0; for (const k of A.ks) s += o.base[k]; return blocked(i, s < 0 ? -1 : 1) ? 0 : s; });
  let top = 0, tot = 0; for (const s of S) { top = Math.max(top, Math.abs(s)); tot += Math.abs(s); }
  // a hatalomféltő átalakítás vonzereje területenként: ahol több a leépíthető
  const L = !((o.opp ?? 0) > 0) ? NONE : AREAS.map((A, i) => { const l = A.ks.reduce((s, k) => s + P.i[k], 0) / A.ks.length; return blocked(i, -1) || l < 0.08 || (on && P.cg!.a === i) ? 0 : l * (A.ks.reduce((s, k) => s + room(k), 0) / A.ks.length); }), lt = L.reduce((x, y) => x + y, 0);
  // a reformlendület vonzereje területenként: ahol a fennálló szint a legtöbbel marad el attól, amit a kormányoldal elfogad
  const U = on || !((o.ref ?? 0) > 0) ? NONE : AREAS.map((A, i) => (blocked(i, 1) ? 0 : A.ks.reduce((s, k) => s + gapUp(k), 0) / A.ks.length)), ut = U.reduce((x, y) => x + y, 0);
  const hGap = !on && top > 0 ? H0 * clamp(top / FULL, 0, 1) : 0, hOpp = lt > 0 ? (o.opp ?? 0) * (on ? PRESS : P.cm?.o === 1 ? MOM : 1) : 0, hRef = !on && ut > 0 ? (o.ref ?? 0) * (P.cm?.o === 2 ? MOM : 1) : 0;
  const idle = (): ContestOut => (on ? run() : out);
  if (!(hGap + hOpp + hRef > 0)) return idle();
  const r: Rng = rngOf(w, streamOf(c, 'contest')), u0 = r.f(); if (!(u0 < hGap + hOpp + hRef)) return idle();
  const kind = u0 < hGap ? 0 : u0 < hGap + hOpp ? 1 : 2, self = kind > 0, W = kind === 1 ? L : kind === 2 ? U : S.map(Math.abs), wt = kind === 1 ? lt : kind === 2 ? ut : tot;
  // melyik területen kezd bele: a szándék erejével (illetve a leépíthető szinttel) arányos eséllyel, nem mindig a legerősebbel (ugyanabból a helyzetből más-más úton indulhat el egy kormány)
  let a = -1, u = r.f() * wt; for (let i = 0; i < W.length; i++) { if (!W[i]) continue; a = i; u -= W[i]; if (u < 0) break; }
  const dir = kind === 1 || (kind === 0 && S[a] < 0) ? -1 : 1;
  const A = AREAS[a], lvl = A.ks.reduce((s, k) => s + P.i[k], 0) / A.ks.length, sup = A.ks.some((k) => k === I.courts || k === I.elect || k === I.checks) && o.share < 0.6;
  // az esély az erőviszonyokból: leépítésnél a kormányoldal ereje az intézmények ellenállásával szemben; helyreállításnál a többség nagysága és a mozgósítás a vétószereplőkkel szemben
  const age = dir > 0 && P.regime >= 3 ? orderAge(w, c.id, P) : 0, old = OLD * (1 - dexp(-age / OLD_T));
  const ps = dir < 0 ? clamp(0.62 + 0.5 * (o.power - 0.6) - 1.0 * (o.resist - 0.4), 0.1, 0.95) : clamp(0.5 + 0.7 * (o.share - 0.5) + 0.25 * P.mob - (sup ? 0.15 : 0) - old, 0.1, 0.95);
  const why = kind === 1 ? [...said(o.oppWhy), ...(on || P.cm?.o === 1 ? ['a korábbi átalakítás sikere felbátorította'] : [])]
    : kind === 2 ? [...said(o.refWhy), ...(P.cm?.o === 2 ? ['a korábbi reform sikere lendületet adott'] : [])]
    : dir < 0 ? [`a kormányoldal (${o.names}) kevesebb korlátot fogad el, mint amennyi fennáll: elkötelezettsége ${p100(o.commit)}, a terület mostani szintje ${p100(lvl)}`, `mandátumaránya ${pct(o.share, 0)}`]
    : [`a kormányoldal (${o.names}) erősebb korlátokat akar a fennállónál: elkötelezettsége ${p100(o.commit)}, a terület mostani szintje ${p100(lvl)}`, `mandátumaránya ${pct(o.share, 0)}`];
  if (o.hog && (o.hd ?? 0) * dir > 0) why.push(o.hog);
  if (r.f() < ps) { if (!br) br = reachDown(o.power, o.resist, o.commit);
    // K2: a megnyert hatalomféltő küzdelem szakaszt nyit (vagy a futó szakasznak ad új vezető területet); a tartamát nem sorsolás, hanem havonta az állapot dönti el
    if (kind === 1) P.cg = on ? { ...P.cg!, a, until: Math.max(P.cg!.until, day + WON_DAYS), p: 1 } : { gn, a, dir, from: day, until: day + WON_DAYS, o: 1, p: 1 };
    else P.cg = { gn, a, dir, from: day, until: day + 30 * r.int(8, 24), ...(self ? { o: kind as 1 | 2 } : dir > 0 ? { o: 2 as const } : {}) };
    why.push(dir < 0 ? `az intézményi ellenállás nem volt elég a megállításához (${p100(o.resist)})` : sup ? 'a szükséges többséget megszerezte hozzá' : 'a többsége elég hozzá');
    log({ k: dir < 0 ? 'drive-' : 'drive+', t: `${dir < 0 ? 'Átalakítás' : 'Reform'} ${inCountry(NM(c.id))}: ${dir < 0 ? A.down : A.up}`, why, fx: [dir < 0 ? A.downFx : A.upFx, ...spread(dir < 0 ? br : reachUp(o.share, P.mob), a, dir), kind === 1 ? 'a szakasz addig tart, amíg az erőviszonyok megengedik, és a kormány hivatalban marad' : 'a változás a következő egy-két évben megy végbe, ha a kormány addig hivatalban marad'] }, 0.5, dir < 0 ? -0.3 : 0.3);
    return run();
  }
  (P.cb ??= { gn, u: {} }).u[a + (dir < 0 ? '-' : '+')] = day + 30 * r.int(24, 54); delete P.cm; if (on) P.cg!.p = SLOW * (P.cg!.p ?? 1);
  // a bukás oka: az a tényező, amelyik a legtöbbet nyomott a latban
  const R = (P.i[I.courts] + P.i[I.parl] + P.i[I.checks] + P.i[I.press] + P.i[I.civil]) / 5;
  const cause = dir < 0
    ? ([[0.55 * R, `az intézmények ellenállása: a bíróságok, a törvényhozás és a nyilvánosság megakasztotta (${p100(R)})`], [o.won ?? 0, 'a legutóbbi megnyitást kivívó erők még szervezettek'], [o.eu, 'az uniós tagsággal járó kötelezettségek és eljárások'], [0.25 * P.mob, `tiltakozó mozgósítás (${p100(P.mob)})`], [0.6 * clamp(0.6 - o.share, 0, 0.6), o.share < 0.5 ? `a kormányoldal kisebbségben van a törvényhozásban (${pct(o.share, 0)})` : `szűk többség (${pct(o.share, 0)})`]] as [number, string][]).sort((x, y) => y[0] - x[0])[0][1]
    : old > 0.15 ? `a rendszer ${Math.round(age)} éve áll fenn: a benne kinevezett tisztségviselők és a rá szabott szabályok ellenállása` : sup ? `a szükséges minősített többség hiánya (${pct(o.share, 0)})` : o.share < 0.52 ? `szűk, megosztott többség (${pct(o.share, 0)})` : 'a korábbi rendszerben kinevezett tisztségviselők és a régi szabályok ellenállása';
  if (dir < 0) { P.mob = clamp(P.mob + 0.1 * (0.3 + P.i[I.civil]), 0, 1); c.lever.mood = (c.lever.mood ?? 0) - 0.6; }
  log({ k: 'stall', t: `Elakadt ${inCountry(NM(c.id))}: ${dir < 0 ? A.down : A.up}`, why: [...why, cause], fx: [dir < 0 ? 'a kormány megítélése romlik, a tiltakozó mozgósítás erősödik' : 'a reform lekerül a napirendről', 'a kormányoldal ezen a területen évekig nem próbálkozik újra', ...(on ? ['a futó hatalomkoncentráció üteme a felére lassul'] : [])] }, 0.45, dir < 0 ? 0.1 : -0.1);
  return idle();
}
