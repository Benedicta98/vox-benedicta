/**
 * Választói modell: a területi egységek pártpreferenciái, az országos környezet, a részvétel, és a szavazások eredménye.
 *
 * Két szint:
 *  - szerkezeti számítás a térképi lapok fölött (csak akkor, ha egy bemenete változott, és valaki kérdezi): laponként a két nagy tömb közötti log-esély
 *      m(f) = m24(f) + Σ_k z_k(c)·[ΔG_k − ΔG0_k] + Σ_k Δz_k(c)·ΔG_k + de(c),
 *    ahol m24 az adatcsomag 2024-es értéke (dokumentált megyei eredmény + becsült megyén belüli eltérés), z a megye népességi vektora, ΔG a két párt közelségének különbsége a k. csoporthoz,
 *    ΔG0 ugyanez a kezdőnapon (a csoportok nézeteinek lassú, országosan semleges elmozdulásával együtt), Δz a népességváltozás, de a megye tartós eltolódása. A kezdőnapon a modell így pontosan az adatcsomagot adja vissza.
 *    A többi párt súlya a nagy tömbökhöz képest megyénként a közelségéből, tagállamonként a szervezettségéből következik.
 *    Ebből egységenként arány (L_u) és egy kilengési érzékenység (k_u) készül;
 *  - a heti környezet (országos és tagállami mozgás) az egységek szintjén adódik hozzá: várakozások, esélyek és a heti versenylépés soha nem járják be a lapokat.
 * A hitelesített eredmény egyetlen pontos lapszintű számításból jön az aznap szavazó tagállamokra (`resolve`), a nap minden versenyére közös napi kilengéssel (`dayShock`).
 * A választási rendszer hatása: egyfordulós többségi rendszerben az esélytelen jelöltek szavazói részben átpártolnak (a mértéke az aktuális verseny állásából számolt, nem tárolt);
 * kétfordulós, rangsorolásos és arányos rendszerben ez gyenge – így a pártok száma a szabályok következménye.
 *
 * Közelség. Egy csoport eszménypontja V_k a négy tengelyen; a párt közelsége g_kp = −κ·‖pos_p − V_k‖² (tengelysúlyokkal), a népességi dimenzióknál az átlagos választóhoz (`ref`) viszonyítva:
 * így a dimenziók a megye eszménypontját tolják el (h(c) = V_körzet + Σ z_k·(V_k − ref)), és a program szélsősége mindenhol egyformán büntet. A pártról őrzött kép lassan követi a programot
 * (felezési idő kb. 14 év): G = λ·g + (1 − λ)·M. Mivel g a program négy koordinátájában és a négyzetes tagjában lineáris, az M emlékezet pártonként öt számmal tárolható.
 *
 * Mi becslés és mi feltevés: a megyei eredmény dokumentált; a megyénél kisebb egység minden választói értéke modellbecslés; az együtthatók (β) becslések; az, hogy egy együttható a négy tengely
 * között hogyan oszlik meg (V), modellfeltevés, ahogy itt minden névvel ellátott állandó is. Korlát: lapszintű népességi adat nincs, ezért az átrendeződés egy megye minden lapját egyformán
 * mozdítja, és a megyén belüli szerkezet a 2024-es becslés marad. A szigetterületeken és Puerto Ricóban nincs elnökválasztási alapérték („nincs dokumentált adat”): ott az alapérték a dokumentált
 * törvényhozási és vezetői tisztségek pártmegoszlásából képzett, az egységen belül egyenletes modellbecslés.
 *
 * Írt mezők: `us.env` (minden mező), `us.cty.de`, `us.cty.ds`, `us.cty.dx`, `us.vv`, `us.x.voters`.
 * Események: `init` (V és a horgony illesztése a dokumentált 2024-es keresztmetszethez; a környezet a dokumentált 2026-os képviselőházi szavazatarányból), `load`, `week` (környezet, megítélés),
 * `month` (kötődések, tagállami eltolódás, negyedévente a programok képe, az áramlatok visszajelzése), `year` (megyei eltolódás, népességváltozás, a csoportok nézeteinek elmozdulása), `party` (új vagy megszűnt párt), `plan` (új körzetbeosztás).
 * Gyorsítótár: `WeakMap<UsState, …>`, a szerkezeti számítás tényleges bemeneteivel (oszlopok, `us.x.voters`) érvényesítve; megjelenítő függvény soha nem ír az állapotba.
 */
import type { PartyId, World } from '../world/types.ts';
import type { UsParty, UsPlan, UsState } from './types.ts';
import { CAPS } from './types.ts';
import { ymd } from '../core/calendar.ts';
import { dexp, dlog } from '../core/dmath.ts';
import type { Rng } from '../core/rng.ts';
import { clamp, clamp01, dec1, dec2, enc1, expit, hashClose, hashOpen, keys, logit, r4, r4s, recall, rngFor, stoch, usOf, usRng, yearOf } from './util.ts';
import { COLS, decQ, encQ, getQ, type ColDef } from './cols.ts';
import { on } from './hooks.ts';
import { checker } from './check.ts';
import { pp, pct, usLog } from './log.ts';
import { USPS, stOf } from './office.ts';
import { faceMap, planAt } from './plan.ts';
import * as D from './data.ts';
import { feedMix, permAt } from './parties.ts';
import { electionDay, raceRules, termYears } from './rules.ts';

// ================================================================ kulcsok és fajták
/**
 * Területi egység kulcsa: `us` az ország, `st:<n>` tagállam (sorszám), `cd:<ÁL>-<d>` kongresszusi körzet (a jelöltállításkor érvényes beosztás szerint), `cd0:<ÁL>-<d>` az ülésező Kongresszus körzete (`geo.cd`: időközi
 * választás elfogadott, de még nem hatályos új beosztás mellett is a régi körzetben),
 * `su:<ÁL>-<hely>` és `sl:<ÁL>-<hely>` tagállami törvényhozási hely körzete, `cty:<n>` megye, `pl:<n>` település, `sd:<n>` iskolakörzet.
 */
export type UnitKey = string;
/** Választásfajta (a részvételt és az országos hangulat súlyát határozza meg): elnökválasztás, félidős, páratlan évi, időközi, előválasztás, helyi. */
export type VoteKind = 'pres' | 'mid' | 'odd' | 'sp' | 'prim' | 'local';
/** A szavazás rendszere a stratégiai átpártolás szempontjából. */
export type VoteSys = 'plur' | 'runoff' | 'rcv' | 'top2' | 'top4' | 'jungle' | 'pr';

// ================================================================ állandók (modellfeltevések)
/** A négy tengely [gazdaság, társadalom, rend, nemzet] súlya a távolságban (modellfeltevés; a rend és a nemzet a dokumentált pártértékekben együtt mozog, ezért kisebb súlyú). */
export const AXIS_W: readonly number[] = [1, 1, 0.6, 0.8];
/** Közelségi érzékenység. Modellfeltevés; mérce: a végzettség együtthatója 2012 és 2016 között 0,18-dal nőtt, miközben a két párt dokumentált távolsága a nemzeti és társadalmi tengelyen kb. 0,1–0,2-del. */
const KAPPA = 4;
/** A mai program súlya a pártról őrzött képpel szemben, és a kép felezési ideje években (modellfeltevés; mérce: a megyei térkép 24 év alatt 0,69-es korrelációig fordul át). */
const LAMBDA = 0.5, MEM_HALF = 14;
/** Elnökválasztáson kívül a párttag súlya: ω = OM0 + OM1·pid (a leírás rögzített alakja; mérce: szenátusi–elnöki tagállami korreláció 0,34 … 0,86). */
const OM0 = 0.4, OM1 = 0.6;
/** `env.pid`: kezdőérték a 2014–2024-es dokumentált korreláció (benchmarks: senatePresCorr); a programtávolság relatív változására adott válasz (egyharmados csökkenés → kb. 0,6) és a felezési idő (év). */
const PID0 = 0.86, PID_SLOPE = 0.78, PID_HALF = 8;
/** Az országos környezet (a két tömb közti log-esély): a megítélés hatása, a heti igazodás és zaj. Mérce: a képviselőházi kétpárti arány kétévenkénti változásának szórása 3,57 pont, félidőben a kormányzó párt veszít (átlag −25,6 hely). A félidei veszteség nem naptári szabály: a kezdeti támogatás elmúlásából, a megítélésből, a kis részvételű választások mozgósítási eltéréséből (`MOB`) és a túllövésből adódik. */
const C_AP = 0.0078, E_RATE = 0.045, E_NOISE = 0.014;
/**
 * Eltérő mozgósítás: az elnökválasztásnál alacsonyabb részvételű szavazásokon a kormányzó párt szavazói annál nagyobb arányban maradnak otthon, minél gyengébb az elnöki munka megítélése. `MOB`: log-esély megítélési
 * pontonként teljes részvételi hiánynál (félidő: a hiány 0,8-szorosa számít); a két tábor a semleges megítélésnél (`AP_MID`) egyformán mozgósított, így átlagos megítélésnél nincs naptári hátrány. Elnökválasztási
 * évben (közös szavazólap) a hatás nulla, a semlegesnél jobb megítélésnél előny. Modellfeltevés (az adatcsomagban nincs megítélési és pártonkénti részvételi sor); mérce: félidőben az elnök pártja átlagosan 25,6 (szórás 20,9) képviselőházi helyet veszített, és a
 * választások 90%-ában vesztett; a 2014–2026-os félidőkben a kétpárti aránya átlagosan 5 ponttal csökkent. A Kongresszus törvényeiből eredő túllövés (`apd[6]`) ehhez a későbbi modulokból adódik hozzá.
 */
const MOB = 0.004;
/** A semleges elnöki megítélés: ennél sem az országos környezet, sem a mozgósítás nem kedvez egyik tábornak sem (modellfeltevés: a megítélési skála közepe). */
const AP_MID = 50;
/** A megítélés alapszintje, heti igazodása, a zaj heti szórása és tehetetlensége (modellfeltevés: az adatcsomagban nincs megítélési sor). */
const AP0 = 48, AP_RATE = 0.14, AP_NOISE = 1.05, AP_KEEP = 0.965;
/**
 * A megítélés összetevői az állapotból. Modellfeltevés (az adatcsomagban nincs megítélési sor); mérce: a képviselőházi kétpárti arány kétévenkénti változásának szórása 3,57 pont, és a félidős választás
 * elmozdulása az elnök pártja ellen. `gdp`, `gdp0`: pont egységnyi éves növekedésre, és a semleges növekedés; `inf`, `inf0`: pont a cél fölötti inflációra, és a még közömbös eltérés; `un`: pont a természetes fölötti
 * munkanélküliségre; `lo`, `hi`: a gazdasági összetevő határai; `sat`, `sat0`, `satMax`: a közhangulat súlya, semleges értéke és határa; `hon`, `honHalf`: a hivatalba lépés utáni támogatás és felezési ideje
 * (nap); `wear`, `wearMax`: a kormányzó párt kopása évente az első teljes elnöki ciklus után, és a határa.
 */
const AP = { gdp: 420, gdp0: 0.02, inf: 170, inf0: 0.01, un: 130, lo: -16, hi: 9, sat: 0.3, sat0: 48, satMax: 9, hon: 10, honHalf: 270, wear: 1.5, wearMax: 9 } as const;
/** A megítélés gyorsan múló összetevőinek felezési ideje napban: összezárás, leállás és válság, túllövés (modellfeltevés). */
const AP_HALF = [70, 90, 400] as const;
/** Harmadik pártok iránti igény: a két nagy párt átlagos hitelvesztésének és a bizalom kezdethez mért csökkenésének súlya (modellfeltevés; mérce: a nem nagypárti elnökválasztási szavazat 1976–2024 között 0,7–19,5 %). */
const DIS_W = 2.2, TRUST_W = 3, Q_RATE = 0.06, Q_NOISE = 0.045;
/** Tagállami eltolódás: havi zaj (közös körzeti és saját rész), visszatérés és az irányzat (modellfeltevés; mérce: a tagállami arány korrelációja 4, 24 és 40 év távolságban 0,94, 0,75 és 0,55, a tagállami elmozdulások szórása az országos körül két elnökválasztás között 3,13 pont). */
const ST_HALF = 14, SL_HALF = 12, ST_DIV = 0.009, ST_OWN = 0.01, SL_NOISE = 0.0085;
/**
 * A választói csoportok eszménypontjának (`env.V`) nemzedéki elmozdulása: a csoportok sajátosságai lassan halványulnak az átlagos választóhoz képest (felezési idő évben), és újak alakulnak ki (évenkénti szórás
 * tengelyenként); `V_MAX` a kezdőnapitól mért legnagyobb eltérés. Az országos átlag változatlan marad (csak a csoportok egymáshoz mért helye mozdul), így ez
 * a társadalmi bázis tartós átrendeződése, nem az egyik párt előnye. Modellfeltevés; mérce: a tagállami térkép dokumentált korrelációja 40 év távolságban 0,55, és a végzettség együtthatójának 0,18-os változása 2012 és 2016 között.
 */
const V_HALF = 80, V_SD = 0.004, V_MAX = 0.12;
/** Megyei eltolódás évente: zaj, irányzat zaja és megmaradása, valamint a kezdőnapi, népességgel nem magyarázott megyei maradék elhalványulása (felezési idő évben). Modellfeltevés; mérce: megyei korreláció 4 év távolságban 0,93–0,99, a megyei szórás 12–17 pont. */
const DE_NOISE = 0.036, DS_NOISE = 0.022, DS_KEEP = 0.88, RES_HALF = 18;
/**
 * Népességi elmozdulás évente, szórásegységben: a felsőfokú végzettség bővülése (0,1169-es szórás; kb. 0,5 százalékpont évente, telítődéssel) és a népesség összetételének változása.
 * Modellfeltevés; a megyék közti eltérés az adatcsomag dokumentált vándorlási arányaiból jön; a `_VAR` az évenkénti véletlen terjedelme.
 */
const DX_EDU_VAR = 0.02, DX_COMP_VAR = 0.008;
/** A megyei eltérés súlyai: a végzettségnél a belföldi vándorlás és a kiinduló végzettség, az összetételnél a nemzetközi vándorlás és a már meglévő sokszínűség (szórásonként; modellfeltevés). */
const DX_MIG = 0.3, DX_LVL = 0.12, DX_INTL = 0.35, DX_MIX = 0.2;
const DX_EDU = 0.043, DX_EDU_CAP = 1.55, DX_COMP = 0.018, DX_COMP_CAP = 0.9;
/** Az összetételi dimenzió vetítése az adatcsomag dimenzióira: spanyol ajkúak, ázsiaiak, feketék (a szórásegységben mért változás aránya; modellfeltevés a 2020-as évek népességnövekedése alapján). */
const COMP: Readonly<Record<string, number>> = { his: 0.75, asn: 0.6, blk: 0.1 };
/** Harmadik párt alapszintje teljes szervezettségnél, a szervezettség kitevője, a szokáshiány nagysága és felezési ideje (év), kiválásnál az örökölt rész (modellfeltevés). */
const AQ0 = -1.2, AQ_ORG = 1.3, AQ_HABIT = 2.2, AQ_HALF = 12, AQ_INHERIT = 0.5;
/**
 * A választási rend megengedőbbé válása (parties.ts: permAt, a kezdőnapi rendhez mérve) lassan épül be a kis pártok kínálatába és a választók szokásaiba: ennyivel nő a szintjük (log) egységnyi változásnál, és ennyi év a
 * felezési idő. Modellfeltevés; háttér (közismert, az adatcsomagban nincs sora): Új-Zéland 1996-os áttérése után a két nagy párton kívüliek szavazataránya egy-két évtizeden át 20–40% volt, míg a rangsorolásra áttért
 * egymandátumos rendszerekben jóval kisebb a növekedés.
 */
const AQ_OPEN = 0.7, OPEN_HALF = 10;
/** Az új (nem dokumentált) pártok a hozzájuk közelebb álló nagy pártból vesznek el többet: a távolság súlya (modellfeltevés). */
const DRAW = 4;
/** Névtelen független jelölt alapszintje a két nagy tömbhöz képest (log; kb. 2,5 %), valamint a több jelöltet indító párton belüli helyettesítés (modellfeltevés; a tömb vonzerejét csak a jelöltek tényleges száma osztja, az esélytelen jelölt nem). */
const IND0 = -3.6, MU = 0.3;
/** Ha egy nagy tömbnek nincs jelöltje: a szavazói ekkora része nem választ mást, és a többi a távolság szerint oszlik meg (modellfeltevés). */
const ROLL = 0.42, CROSS = 4;
/** A jelölt vagy a tagállami párt eltérő irányának súlya (modellfeltevés; mérce: a pártja szélső szárnyához tartozó jelölt kiegyenlített egységben 2–4 pontot veszít), és a jelölt saját megyéjében kapott többlet (modellfeltevés). */
const POS_W = 0.23, HOME = 0.3; // a hazai többlet az egység átlagához képest értendő: a jelölt az egészre vett helyzetét nem javítja, így a lakóhely nélkül szereplő (valós) jelölt nem kerül hátrányba
/** Napi közös kilengés (a két tömb közti log-esély), tagállami napi kilengés, harmadik pártok kilengése, számlálási zaj (arány). Modellfeltevés; mérce: az országos közvélemény-kutatások szokásos 1–1,5 pontos hibája. */
const DAY_SD = 0.05, DAYST_SD = 0.03, DAYQ_SD = 0.15, COUNT_SD = 0.0005;
/** Részvétel: log-esélybeli eltérés az elnökválasztástól. Félidő: 2002–2018 átlaga 37,4 %, a 2000–2024-es elnökválasztásoké 57,2 % (dokumentált, választókorú népesség); a többi fajta modellfeltevés (nincs országos sor). */
const TO_KIND: Record<VoteKind, number> = { pres: 0, mid: -0.8, odd: -1.05, sp: -1.35, prim: -1.6, local: -1.55 };
/** A részvételi eltolás hosszú távú átlaga (a 2024-es 59,6 % a 2000–2024-es átlag fölött volt), felezési ideje (év) és szórása; szoros versenyben a többlet (log-esély, kb. 3 pont). */
const TO_MEAN = -0.1, TO_HALF = 4, TO_SD = 0.1, TO_CLOSE = 0.13;
/** A szavazás rendjének hatása a részvételre (log-esély; modellfeltevés, a szakirodalom szokásos nagyságrendje: 1–4 pont). Csak a kezdőnaphoz képesti szabályváltozás számít: a dokumentált részvétel a mai szabályok mellett keletkezett. */
const TO_RULES: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  mail: { a: 0.12, g: 0.1, n: 0 }, sdr: { 1: 0.09, 0: 0 }, avr: { 1: 0.04, 0: 0 }, early: { y: 0.03, n: 0, x: 0.01 },
  vid: { 0: 0, n: -0.01, p: -0.02, sn: -0.03, sp: -0.05, pr: -0.05 },
};
/** Stratégiai átpártolás rendszerenként: τ a mindenképp kitartó szavazók aránya, θ a második helyezetthez mért arány, amely fölött a jelölt esélyesnek számít (modellfeltevés; mérce: egymandátumos többségi rendszerben a képviselőházi egyéb szavazat 2,2 %). */
const STRAT: Record<VoteSys, readonly [number, number]> = { plur: [0.35, 0.75], runoff: [0.8, 0.6], rcv: [0.95, 0.5], top2: [0.75, 0.6], top4: [0.92, 0.4], jungle: [0.8, 0.6], pr: [1, 1] };
/** Az átpártolás mértéke a verseny szorosságától: teljes, ha az első két jelölt különbsége kisebb a `CLOSE_AT − 1` és a `CLOSE_W` szorzatánál (7,5 pont), és 57,5 pontnál szűnik meg (modellfeltevés; mérce: a képviselőházi egyéb szavazat 2,2 %). */
const CLOSE_AT = 1.15, CLOSE_W = 0.5;
/** Rangsorolásos átszállás: a távolság súlya, a körönként kimerülő szavazólapok aránya, és az ismeretlen irányú jelölt közelsége (modellfeltevés). */
const RCV_G = 4, RCV_EXH = 0.12, RCV_UNK = 0.3;
/** Áramlatok: a fülke-közelség és a lendület súlya, a választók megyén belüli szórásnégyzete tengelyenként, a „lefedetlen” választó távolságküszöbe (modellfeltevés). */
const CU_K = 6, CU_MOM = 0.5, VOTER_VAR = 0.04, FREE_R = 0.17, FREE_W = 0.12;
/** Kis párt szavazóinak aránya a megye két nagy pártjának szavazataihoz képest a saját előválasztásában, átlagos vonzerőnél (modellfeltevés; csak a megyék egymáshoz mért súlya számít). */
const SMALL_PRIM = 0.05;
/** Nyitott előválasztás: a máshová húzó szavazó mennyire a neki közelebbi irányt választja (a közelségi érzékenység hányada), és teljes nyitottságnál a többi szavazó mekkora része vesz részt (modellfeltevés; a szakirodalom szokásos átszavazási aránya néhány százaléktól 15–20 %-ig terjed). */
const CROSS_PULL = 0.5, CROSS_RATE = 0.35;
/** Területi előválasztás részvétele az általánoshoz képest (modellfeltevés; nincs országos sor). */
const TERR_PRIM = 0.5;
/** Előválasztás: az áramlatok választói súlyának kitevője, az azonos áramlatú jelöltek osztozása a tényleges számuk szerint (modellfeltevés). */
const PRIM_TH = 1, PRIM_SPLIT = 0.6;
/** Népszavazás: a távolság súlya, a fennálló helyzet előnye, a pontosság (log-esély), a kérdésre nem válaszolók aránya (modellfeltevés). */
const Q_K = 10, Q_SQ = 0.12, Q_SD = 0.12, Q_ROLL = 0.07;
/** Területek: a tisztségek arányából a szavazatarányhoz a kitevő (a többségi választás felnagyítja a különbséget), a választókorúak aránya, ahol nincs adat, a részvétel és az országos környezet átszűrődése (modellfeltevés). */
const TERR_POW = 0.5, TERR_VAP = 0.72, TERR_TO = 0.55, TERR_ENV = 0.5;

const NST = 56, NV = 51, LN2 = 0.6931471805599453;
/** A népességi dimenziók száma (az adatcsomag nyolc dimenziója) és a csoportok száma: a dimenziók után a kilenc népszámlálási körzet alapválasztói. */
const KD = 8, KN = 17;
/** A csoportok (az `env.V` és az `env.T` sorai): előbb a nyolc népességi dimenzió (egy szórással az átlag fölötti választóközönség), majd a kilenc népszámlálási körzet átlagos választói. */
export const GROUPS: readonly { k: string; hu: string }[] = [
  ...['ba', 'dens', 'blk', 'his', 'asn', 'ain', 'a65', 'inc'].map((k) => ({ k, hu: D.LEAN_DIM_HU[k] })),
  ...Array.from({ length: 9 }, (_, i) => ({ k: 'div' + (i + 1), hu: 'átlagos választók: ' + D.DIVISION_HU[i + 1] })),
];
/**
 * Kiinduló feltevés: a dimenziónként egy szórással eltérő választóközönség elmozdulása a négy tengelyen [gazdaság, társadalom, rend, nemzet]. Szerkezeti modellfeltevés (nem becslés);
 * az illesztés minden sort a lehető legkisebb elmozdítással a dokumentált adatból becsült 2024-es együtthatóhoz igazít.
 */
const V0_DIM: readonly (readonly number[])[] = [
  [0.02, -0.09, -0.05, -0.09], // végzettség: társadalmi kérdésekben és a nyitottságban liberálisabb, gazdaságilag nem baloldalibb
  [-0.02, -0.02, 0, -0.015], // népsűrűség
  [-0.1, 0.02, -0.01, -0.02], // feketék aránya: gazdaságilag baloldali, társadalmilag nem progresszívebb
  [-0.05, 0.01, 0, -0.03], // spanyol ajkúak aránya
  [0.01, 0, 0, -0.01], // ázsiaiak aránya
  [-0.02, 0, 0, 0], // amerikai indiánok és alaszkai őslakosok aránya
  [-0.02, 0.015, 0.01, 0.01], // 65 év felettiek aránya
  [0.06, -0.01, 0, 0], // jövedelem: alacsonyabb adók
];
/** A kilenc népszámlálási körzet alapválasztóinak eltérése a két párt felezőpontjától (szerkezeti modellfeltevés, az illesztés igazítja). */
const V0_DIV: readonly (readonly number[])[] = [
  [0, -0.05, -0.02, -0.02], [-0.01, 0, 0.01, 0], [-0.01, 0.01, 0.01, 0.01], [0, 0.01, 0, 0], [0.02, 0.03, 0.03, 0.02], [0, 0.07, 0.04, 0.03], [0.03, 0.04, 0.03, 0.03], [0.02, 0, -0.04, 0], [-0.01, -0.05, -0.04, -0.03],
];

/** A 12 szakpolitikai terület (types.ts: DOMAINS) vetítése a négy iránytengelyre: területenként négy súly (összegük 1). Közös tábla a népszavazásokhoz, a szavazásokhoz és a programokhoz (modellfeltevés). */
export const DOMAIN_AXES: readonly (readonly number[])[] = [
  [0.85, 0.05, 0.05, 0.05], // tax
  [0.8, 0.1, 0.05, 0.05], // welfare
  [0.75, 0.15, 0.05, 0.05], // health
  [0.4, 0.45, 0.05, 0.1], // edu
  [0.85, 0.05, 0.05, 0.05], // labor
  [0.55, 0.3, 0.05, 0.1], // env
  [0.05, 0.6, 0.25, 0.1], // guns
  [0.05, 0.85, 0.05, 0.05], // repro
  [0.1, 0.2, 0.15, 0.55], // immig
  [0.1, 0.35, 0.5, 0.05], // justice
  [0.05, 0.2, 0.65, 0.1], // vote
  [0.05, 0.7, 0.15, 0.1], // civil
];

// ================================================================ saját tárolt állapot
/** Egy párt „képe” öt számban: a négy tengely és a súlyozott négyzetösszeg. */
type Img = number[];
export interface VotersExt {
  /** a szerkezeti számításban használt kép pártonként (negyedévente frissül) és a lassan követő emlékezet */
  E: Record<PartyId, Img>; M: Record<PartyId, Img>;
  /** a kezdőnapi dokumentált pár képének különbsége (állandó; a népességgel nem magyarázott megyei maradék iránya) és a horgony (a pár cseréjekor változik) */
  a0: Img; e0: Img;
  /** a horgony előjele (1: a `top[0]` a dokumentált első párt oldalán áll) és a pár cseréjéből származó állandó szinteltolás */
  sg: 1 | -1; lv: number;
  /** a csoportok kezdőnapi eszménypontjai (a horgony része; a mai értékük `env.V`) */
  V0: number[];
  /** az átlagos választó eszménypontja, amelyhez a dimenziók viszonyítanak */
  ref: number[];
  /** a két tömb közti országos környezet és a harmadik pártok kereslete (a lökések nélkül) */
  e: number; q: Record<PartyId, number>;
  /** lecsengő lökések: [`p:<párt>`, nagyság, felezési idő napban] */
  nd: [string, number, number][];
  /** a harmadik pártok kezdőnapi dokumentált szintjéhez illesztett állandó */
  c: Record<PartyId, number>;
  /** az áramlatok illesztett szintje (párt → áramlat → log) és a kezdőnapon lefedetlen választók aránya */
  cl: Record<PartyId, Record<string, number>>; fr: Record<PartyId, number>;
  /** az elnöki tisztséget folyamatosan birtokló párt és a kezdet; a kezdőnapi közbizalom és programtávolság */
  hold: { p: PartyId; d: number }; tr0: number; d0: number;
  /** hányadik egymást követő évben előzi meg egy harmadik párt valamelyik nagy pártot (és melyik) */
  ov?: { p: PartyId; n: number };
  /** a választási rend kezdőnapi megengedő volta tagállamonként, és az azóta beépült változás (csak ha volt szabályváltozás) */
  pm: number[]; op?: number[];
  /** a kis pártok várható (átpártolás utáni) szavazataránya tagállamonként az utolsó évkezdeten (parties.ts: a tagállami szervezetek célértéke) */
  sv: Record<PartyId, number[]>;
}
declare module './types.ts' { interface UsExt { voters?: VotersExt } }
function ext(us: UsState): VotersExt { const x = us.x?.voters; if (!x) throw new Error('a választói modell nincs felépítve ebben a világban'); return x; }
/** A modul folyamatos sorsolási folyama. */
const rngV = (w: World): Rng => usRng(w, 'us:voters');

const live = (us: UsState): UsParty[] => us.par.filter((p) => p.end === undefined);
const partyOf = (us: UsState, id: PartyId): UsParty | undefined => us.par.find((p) => p.id === id);
const lives = (p: UsParty, st: number): boolean => p.end === undefined && (p.only === undefined || p.only === st);

// ---------------------------------------------------------------- képek és távolságok
const imgOf = (pos: readonly number[]): Img => [pos[0], pos[1], pos[2], pos[3], AXIS_W[0] * pos[0] * pos[0] + AXIS_W[1] * pos[1] * pos[1] + AXIS_W[2] * pos[2] * pos[2] + AXIS_W[3] * pos[3] * pos[3]];
/** A kép hasznossága egy h eszményponton (a ‖h‖² tag minden pártnál közös, ezért kimarad): 2κ·P'Ah − κ·Q. */
const util = (e: ArrayLike<number>, h: ArrayLike<number>, o = 0): number => KAPPA * (2 * (AXIS_W[0] * e[0] * h[o] + AXIS_W[1] * e[1] * h[o + 1] + AXIS_W[2] * e[2] * h[o + 2] + AXIS_W[3] * e[3] * h[o + 3]) - e[4]);
const sub = (a: Img, b: Img): Img => a.map((x, i) => x - b[i]);
const dist2 = (a: ArrayLike<number>, b: ArrayLike<number>, o = 0): number => { let s = 0; for (let i = 0; i < 4; i++) { const x = a[i] - b[o + i]; s += AXIS_W[i] * x * x; } return s; };
const gap = (a: readonly number[], b: readonly number[]): number => Math.sqrt(dist2(a, b));
/** A párt közelsége (g) a 17 csoporthoz. */
function proximity(V: readonly number[], ref: readonly number[], e: Img): number[] {
  const out = new Array<number>(KN), v = [0, 0, 0, 0];
  for (let k = 0; k < KN; k++) {
    if (k < KD) { for (let a = 0; a < 4; a++) v[a] = V[4 * k + a] - ref[a]; out[k] = util([e[0], e[1], e[2], e[3], 0], v); }
    else { for (let a = 0; a < 4; a++) v[a] = V[4 * k + a]; out[k] = util(e, v) - KAPPA * dist2(v, [0, 0, 0, 0]); }
  }
  return out;
}
/** A két vezető párt együtthatóinak különbsége csoportonként (a `GROUPS` sorrendjében): a kezdőnapon az adatcsomag 2024-es együtthatói. */
export function coefficients(us: UsState): number[] {
  const x = ext(us), a = proximity(us.env.V, x.ref, x.E[us.env.top[0]]), b = proximity(us.env.V, x.ref, x.E[us.env.top[1]]);
  return a.map((v, k) => v - b[k]);
}

// ================================================================ az adatcsomag oszlopai (állandó gyorsítótár)
interface Pack {
  nf: number; nc: number;
  fc: Uint16Array; fs: Uint16Array; m24: Float64Array; w2: Float64Array; elF: Float64Array; cStart: Int32Array;
  cst: Uint8Array; div: Uint8Array; z: Float64Array; mC: Float64Array; w2C: Float64Array; o24: Float64Array; t24: Float64Array; elC: Float64Array;
  /** a megyék vándorlási és nemzetközi bevándorlási eltérése (z-érték), a népességi elmozdulás területi különbségéhez */
  mig: Float64Array; intl: Float64Array; comp: Float64Array; m24S: Float64Array;
}
let PK: Pack | null = null;
function pack(): Pack {
  if (PK) return PK;
  const F = D.faceCols(), nf = F.n, cst = D.leanCountyStates(), nc = cst.length, dv = D.leanStateDivisions();
  const m24 = D.leanFace24().slice(), w2 = D.leanFaceVotes(), cStart = D.leanCountyFaceStart(), v = D.leanCountyVotes(2024), T = D.leanCountyTurnout(2024), cvF = D.faceCvap();
  const X = D.xUnit('cty'), z = new Float64Array(nc * KD), div = new Uint8Array(nc), mC = new Float64Array(nc), w2C = new Float64Array(nc), o24 = new Float64Array(nc), t24 = new Float64Array(nc), elC = new Float64Array(nc), elF = new Float64Array(nf);
  const lc = D.leanCountyLogit(), [lone, host] = D.leanCountyAlias(), vap = D.profileColumn('cty', 'cvap'), p20 = D.pop2020('cty'), p25 = D.countyPop2025();
  for (let c = 0; c < nc; c++) {
    const s = cst[c], src = c === lone ? host : c; div[c] = dv[s];
    if (s >= NV) { mC[c] = 0; const r = vap[c] > 0 ? vap[c] / 1000 : TERR_VAP; elC[c] = Math.max(1, Math.round((p25[c] > 0 ? p25[c] : p20[c]) * r)); t24[c] = TERR_TO; }
    else {
      mC[c] = lc[src]; w2C[c] = c === lone ? 0 : v.d[c] + v.r[c]; o24[c] = v.o[src] / (v.d[src] + v.r[src]); t24[c] = Math.min(0.98, T[src] > 0 ? T[src] : 0.6);
      elC[c] = c === lone ? Math.max(1, (p20[c] * (vap[c] > 0 ? vap[c] : 780)) / 1000) : ((v.d[c] + v.r[c] + v.o[c]) / t24[c]);
      for (let k = 0; k < KD; k++) { const q = X[k][c]; z[c * KD + k] = q === q ? q : 0; }
    }
    const a = cStart[c], b = cStart[c + 1]; let q = 0; for (let f = a; f < b; f++) q += cvF[f] > 0 ? cvF[f] : 0;
    for (let f = a; f < b; f++) { elF[f] = q > 0 ? ((cvF[f] > 0 ? cvF[f] : 0) * elC[c]) / q : elC[c] / (b - a); if (!(m24[f] === m24[f])) m24[f] = mC[c]; }
  }
  const zs = (a: Float64Array): Float64Array => { let W = 0, m = 0, s = 0; for (let c = 0; c < nc; c++) if (cst[c] < NV && a[c] === a[c]) { W += w2C[c]; m += w2C[c] * a[c]; } m /= W; for (let c = 0; c < nc; c++) if (cst[c] < NV && a[c] === a[c]) s += w2C[c] * (a[c] - m) ** 2; s = Math.sqrt(s / W) || 1; return a.map((x) => (x === x ? clamp((x - m) / s, -2, 2) : 0)); };
  const mg = D.countyMigration(), pop = D.pop2020('st'), it = D.stateComponent('intl', 2025);
  const mig = zs(Float64Array.from(mg, (x, c) => x / Math.max(1, p20[c]))), intl = zs(Float64Array.from(cst, (s) => (s < NV ? it[s] / pop[s] : NaN)));
  const di = D.leanDims(), comp = new Float64Array(nc); for (let c = 0; c < nc; c++) { let q = 0; for (let k = 0; k < KD; k++) q += (COMP[di[k]] ?? 0) * z[c * KD + k]; comp[c] = clamp(q, -2, 2.5); }
  const m24S = D.leanLogit('st', 2024).map((x) => (x === x ? x : 0));
  return (PK = { nf, nc, fc: F.cty, fs: F.st, m24, w2, elF, cStart, cst, div, z, mC, w2C, o24, t24, elC, mig, intl, comp, m24S });
}

// ---------------------------------------------------------------- kvantált oszlopok nullával egyező középponttal
/**
 * A szimmetrikus tartományú, 4096 lépcsős oszlopok kódkészletében a 0 két lépcső közé esik; ez a modul a 0 kódolt értékét tekinti nullának, így a „nincs elmozdulás” pontosan nulla.
 * (A közös getQ/decQ ettől legfeljebb fél lépcsővel, 0,0004 logittal tér el.)
 */
type Drift = 'cty.de' | 'cty.ds' | 'cty.dx' | 'cty.pg';
const ZERO: Record<Drift, number> = { 'cty.de': 0, 'cty.ds': 0, 'cty.dx': 0, 'cty.pg': 0 };
for (const k of keys(ZERO) as Drift[]) ZERO[k] = getQ(k, encQ(k, [0]), 0);
const rd = (k: Drift, s: string): Float64Array => { const a = decQ(k, s), z = ZERO[k]; for (let i = 0; i < a.length; i++) a[i] -= z; return a; };
const wr = (k: Drift, a: Float64Array): string => { const z = ZERO[k], m = COLS[k].hi - 0.002; return encQ(k, a.map((x) => clamp(x, -m, m) + z)); };

// ================================================================ szerkezeti számítás
interface Layer { n: number; L: Float64Array; k: Float64Array; w: Float64Array; el: Float64Array; vt: Float64Array; O: Map<PartyId, Float64Array>; /** a megyei rétegen: a kétpárti szavazat és az érzékenység súlyozott összegei (a tagállami réteghez) */ A?: Float64Array; S?: Float64Array }
interface Ctx {
  t0: PartyId; t1: PartyId; ea: Img; eb: Img; e0: Img; sg: number; lv: number; de: string; dx: string; pg: string; V: number[];
  /** laponként a két tömb log-esélye és aránya környezet nélkül, a kétpárti szavazat súlya; megyénként a népességnövekedés, az eszménypont a maradékkal együtt */
  m: Float64Array; p: Float64Array; w: Float64Array; g: Float64Array; H: Float64Array;
  att: Map<PartyId, Float64Array>; lay: Map<string, Layer>; cd: WeakMap<UsPlan, CdMap>; nat: number;
}
const CTX = new WeakMap<UsState, Ctx>();
/** Az elévült szerkezeti számítás lapszintű tömbjei állapotonként: a következő számítás ezekbe ír, így a havi lépés nem foglal újra több megabájtot (a rétegek saját tömbökbe összegeznek, ezért nem hivatkoznak rájuk). */
const SPARE = new WeakMap<UsState, Pick<Ctx, 'm' | 'p' | 'w'>>();
const drop = (us: UsState): void => { const o = CTX.get(us); if (o) { SPARE.set(us, { m: o.m, p: o.p, w: o.w }); CTX.delete(us); } };
/** exp(−előjel · m24) laponként, egyszer kiszámolva: a lap és a megye tagja szorzattá válik, így egy bejárás laponként egy szorzás és egy osztás. */
const FEXP = new Map<number, Float64Array>();
const faceExp = (sg: number): Float64Array => { let o = FEXP.get(sg); if (!o) FEXP.set(sg, (o = pack().m24.map((v) => dexp(-sg * v)))); return o; };
/** Az elvégzett szerkezeti számítások száma (csak a mérésekhez; nem része az állapotnak). */
export const passCount = { n: 0 };
function ctx(us: UsState): Ctx {
  const x = ext(us), T = us.env.top;
  const o = CTX.get(us);
  // a képek és a horgony tömbje változáskor mindig új tárgy, ezért az azonosságuk elég
  if (o && o.t0 === T[0] && o.t1 === T[1] && o.ea === x.E[T[0]] && o.eb === x.E[T[1]] && o.e0 === x.e0 && o.sg === x.sg && o.lv === x.lv && o.de === us.cty.de && o.dx === us.cty.dx && o.pg === us.cty.pg && o.V === us.env.V) return o;
  passCount.n++;
  const P = pack(), V = us.env.V, ref = x.ref, { nc, nf, cst, div, z } = P;
  const de = rd('cty.de', us.cty.de), dx = rd('cty.dx', us.cty.dx), pg = rd('cty.pg', us.cty.pg);
  // a két népességi elmozdulás iránya a négy tengelyen
  const dims = D.leanDims(), vE = [0, 0, 0, 0], vC = [0, 0, 0, 0];
  for (let k = 0; k < KD; k++) for (let a = 0; a < 4; a++) { const q = V[4 * k + a] - ref[a]; if (dims[k] === 'ba') vE[a] += q; vC[a] += (COMP[dims[k]] ?? 0) * q; }
  const g = new Float64Array(nc); let W = 0, mE = 0, mC = 0;
  for (let c = 0; c < nc; c++) { g[c] = pg[c] === 0 ? 1 : dexp(pg[c]); const q = P.w2C[c] * g[c]; W += q; mE += q * dx[2 * c]; mC += q * dx[2 * c + 1]; }
  mE /= W; mC /= W;
  const dE = sub(x.E[T[0]], x.E[T[1]]), dD = dE.map((v, i) => r4(v - x.e0[i])), a0 = x.a0;
  // a maradék iránya: a kezdőnapi programkülönbség mentén egységnyi log-esélyhez tartozó elmozdulás
  let nn = 0; for (let a = 0; a < 4; a++) nn += AXIS_W[a] * a0[a] * a0[a]; const un = 1 / (2 * KAPPA * nn);
  const V0 = x.V0, moved = V0 !== V && V.some((v, i) => v !== V0[i]), d0 = [0, 0, 0, 0]; let mV = 0; // a csoportok nézeteinek elmozdulása
  const H = new Float64Array(4 * nc), sh = new Float64Array(nc), h0 = [0, 0, 0, 0], dh = [0, 0, 0, 0], dP: Img = [dE[0], dE[1], dE[2], dE[3], 0];
  for (let c = 0; c < nc; c++) {
    if (cst[c] >= NV) { for (let a = 0; a < 4; a++) H[4 * c + a] = ref[a]; continue; }
    const v = 4 * (KD - 1 + div[c]); for (let a = 0; a < 4; a++) h0[a] = V0[v + a];
    for (let k = 0; k < KD; k++) { const q = z[c * KD + k]; for (let a = 0; a < 4; a++) h0[a] += q * (V0[4 * k + a] - ref[a]); }
    if (moved) { for (let a = 0; a < 4; a++) d0[a] = V[v + a] - V0[v + a]; for (let k = 0; k < KD; k++) { const q = z[c * KD + k]; for (let a = 0; a < 4; a++) d0[a] += q * (V[4 * k + a] - V0[4 * k + a]); } }
    const e = dx[2 * c] - mE, q = dx[2 * c + 1] - mC; for (let a = 0; a < 4; a++) dh[a] = e * vE[a] + q * vC[a];
    const s0 = util(dP, d0); mV += P.w2C[c] * g[c] * s0; sh[c] = util(dD, h0) + util(dP, dh) + s0 + de[c] + x.lv;
    const r = (P.mC[c] - util(a0, h0) + x.sg * de[c]) * un; for (let a = 0; a < 4; a++) H[4 * c + a] = h0[a] + d0[a] + dh[a] + r * a0[a];
  }
  if (moved) { mV /= W; for (let c = 0; c < nc; c++) if (cst[c] < NV) sh[c] -= mV; }
  if (o) drop(us);
  const old = SPARE.get(us); if (old) SPARE.delete(us);
  const m = old?.m ?? new Float64Array(nf), p = old?.p ?? new Float64Array(nf), w = old?.w ?? new Float64Array(nf), ef = faceExp(x.sg), es = sh.map((v) => dexp(-v)); let A = 0; W = 0;
  for (let f = 0; f < nf; f++) {
    const c = P.fc[f]; if (P.fs[f] >= NV) { p[f] = 0.5; continue; }
    const y = x.sg * P.m24[f] + sh[c]; m[f] = y; const q = 1 / (1 + ef[f] * es[c]); p[f] = q; const u = P.w2[f] * g[c]; w[f] = u; A += u * q; W += u;
  }
  const r: Ctx = { t0: T[0], t1: T[1], ea: x.E[T[0]], eb: x.E[T[1]], e0: x.e0, sg: x.sg, lv: x.lv, de: us.cty.de, dx: us.cty.dx, pg: us.cty.pg, V, m, p, w, g, H, att: new Map(), lay: new Map(), cd: new WeakMap(), nat: logit(A / W) };
  CTX.set(us, r); return r;
}
/** Egy harmadik párt vonzereje megyénként a két nagy tömb átlagához képest (a tagállami tag nélkül); egy tagállamban működő pártnál csak ott. */
function attraction(us: UsState, C: Ctx, id: PartyId): Float64Array {
  const x = ext(us), T = us.env.top, E = x.E[id], kk = id;
  const o = C.att.get(kk); if (o) return o;
  const P = pack(), out = new Float64Array(P.nc).fill(1);
  if (E) { const a = x.E[T[0]], b = x.E[T[1]], d = E.map((v, i) => v - (a[i] + b[i]) / 2); const only = partyOf(us, id)?.only, [c0, c1] = only === undefined ? [0, P.nc] : D.leanStateCountyRange(only); for (let c = c0; c < c1; c++) if (P.cst[c] < NV) out[c] = dexp(clamp(util(d, C.H, 4 * c), -4, 4)); }
  C.att.set(kk, out); return out;
}

// ---------------------------------------------------------------- kongresszusi körzetek a hatályos beosztásból
interface CdGeo { off: Int32Array; n: number; u1: Int32Array; u2: Int32Array; f2: Float32Array; faces: Map<number, [Int32Array, Float64Array]>; two: boolean; of?: string; o2?: string; fr?: string }
interface CdMap extends CdGeo { lay?: Layer }
/** A beosztás lap–körzet megfeleltetése a szerkezeti számítástól független, ezért a beosztás tárgyához kötve marad meg; a szerkezeti számítás csak a rétegét (`lay`) köti hozzá. */
const GEO = new WeakMap<UsPlan, CdGeo>();
function cdMap(us: UsState, C: Ctx, plan: UsPlan): CdMap {
  const o = C.cd.get(plan); if (o && o.of === plan.of && o.o2 === plan.o2 && o.fr === plan.fr) return o;
  const r: CdMap = { ...cdGeo(us, plan) }; C.cd.set(plan, r); return r;
}
function cdGeo(us: UsState, plan: UsPlan): CdGeo {
  // a beosztás tárgyához és oszlopaihoz kötött: két azonos évű beosztás sem keveredhet, és az újrarajzolt oszlop új számítást kap
  const o = GEO.get(plan); if (o && o.of === plan.of && o.o2 === plan.o2 && o.fr === plan.fr) return o;
  const P = pack(), off = new Int32Array(NST + 1); for (let s = 0; s < NST; s++) off[s + 1] = off[s] + (plan.n[s] ?? 0);
  const u1 = new Int32Array(P.nf).fill(-1), u2 = new Int32Array(P.nf).fill(-1), f2 = new Float32Array(P.nf); let two = false, a = 0;
  for (let s = 0; s < NV; s++) {
    let b = a; while (b < P.nf && P.fs[b] === s) b++;
    if (off[s + 1] > off[s]) { const M = faceMap(us, plan, s); for (let i = 0; i < b - a; i++) { if (M.d1[i] > 0) u1[a + i] = off[s] + M.d1[i] - 1; if (M.d2[i] > 0 && M.f2[i] > 0) { u2[a + i] = off[s] + M.d2[i] - 1; f2[a + i] = M.f2[i]; two = true; } } }
    a = b;
  }
  const r: CdGeo = { off, n: off[NST], u1, u2, f2, faces: new Map(), two, of: plan.of, o2: plan.o2, fr: plan.fr }; GEO.set(plan, r); return r;
}
function cdFaces(M: CdMap, u: number): [Int32Array, Float64Array] {
  const o = M.faces.get(u); if (o) return o;
  if (!M.faces.size) { // egyetlen bejárás minden körzethez
    const L: number[][] = Array.from({ length: M.n }, () => []), R: number[][] = Array.from({ length: M.n }, () => []);
    for (let f = 0; f < M.u1.length; f++) { if (M.u1[f] >= 0) { L[M.u1[f]].push(f); R[M.u1[f]].push(1 - M.f2[f]); } if (M.u2[f] >= 0) { L[M.u2[f]].push(f); R[M.u2[f]].push(M.f2[f]); } }
    for (let i = 0; i < M.n; i++) M.faces.set(i, [Int32Array.from(L[i]), Float64Array.from(R[i])]);
  }
  return M.faces.get(u) ?? [new Int32Array(0), new Float64Array(0)];
}

// ---------------------------------------------------------------- rétegek
type Lv = 'st' | 'cty' | 'cd' | 'su' | 'sl';
function unitOfFace(us: UsState, C: Ctx, lv: Lv, plan: UsPlan | null): { u: ArrayLike<number>; n: number; M?: CdMap } {
  const F = D.faceCols();
  if (lv === 'cd') { const M = cdMap(us, C, plan!); return { u: M.u1, n: M.n, M }; }
  return { u: F[lv], n: lv === 'st' ? NST : lv === 'cty' ? pack().nc : D.unitCount(lv === 'su' ? 'sldu' : 'sldl') };
}
function layer(us: UsState, C: Ctx, lv: Lv, plan: UsPlan | null = null): Layer {
  let o = lv === 'cd' ? cdMap(us, C, plan!).lay : C.lay.get(lv); if (o) return o;
  const P = pack(); if (lv === 'st') { o = stateLayer(C, layer(us, C, 'cty')); C.lay.set(lv, o); return o; }
  if (lv === 'cd' && plan!.base === 2) { o = flatDistricts(cdMap(us, C, plan!), plan!, layer(us, C, 'st')); return (cdMap(us, C, plan!).lay = o); }
  const { u, n, M } = unitOfFace(us, C, lv, plan), A = new Float64Array(n), W = new Float64Array(n), S = new Float64Array(n), el = new Float64Array(n), vt = new Float64Array(n);
  const add = (i: number, f: number, q: number): void => { const c = P.fc[f], x = C.w[f] * q, p = C.p[f]; A[i] += x * p; W[i] += x; S[i] += x * p * (1 - p); el[i] += P.elF[f] * C.g[c] * q; vt[i] += x * (1 + P.o24[c]); };
  for (let f = 0; f < P.nf; f++) { const i = u[f]; if (P.fs[f] >= NV) { if (i >= 0 && i < n) el[i] += P.elF[f] * C.g[P.fc[f]]; continue; } if (!(i >= 0 && i < n)) continue; if (M && M.u2[f] >= 0) { add(i, f, 1 - M.f2[f]); add(M.u2[f], f, M.f2[f]); } else add(i, f, 1); }
  const L = new Float64Array(n), k = new Float64Array(n).fill(1);
  for (let i = 0; i < n; i++) if (W[i] > 0) { const q = clamp(A[i] / W[i], 1e-6, 1 - 1e-6); L[i] = dlog(q / (1 - q)); k[i] = S[i] / W[i] / (q * (1 - q)); }
  if (lv === 'cty') for (let c = 0; c < n; c++) if (!(W[c] > 0)) { el[c] = P.elC[c] * C.g[c]; L[c] = P.cst[c] < NV ? C.m[P.cStart[c]] ?? 0 : 0; }
  o = { n, L, k, w: W, el, vt, O: new Map(), ...(lv === 'cty' ? { A, S } : {}) }; if (M) M.lay = o; else C.lay.set(lv, o); return o;
}
/** Határok nélküli beosztás (`UsPlan.base` 2, történelmi kezdőév) körzetei: a tagállam alapértéke a körzet eltérésével (`ln`), a tagállam szavazatainak egyenlő részével. */
function flatDistricts(M: CdMap, plan: UsPlan, Y: Layer): Layer {
  const n = M.n, mk = (): Float64Array => new Float64Array(n), o: Layer = { n, L: mk(), k: mk(), w: mk(), el: mk(), vt: mk(), O: new Map() };
  for (let s = 0; s < NST; s++) for (let i = M.off[s], q = 1 / Math.max(1, M.off[s + 1] - M.off[s]); i < M.off[s + 1]; i++) { o.L[i] = Y.L[s] + districtOff(plan, i); o.k[i] = Y.k[s]; o.w[i] = Y.w[s] * q; o.el[i] = Y.el[s] * q; o.vt[i] = Y.vt[s] * q; }
  return o;
}
/** A körzet eltérése a tagállam alapértékétől (csak határok nélküli beosztásnál; `i`: a körzet sorszáma az országos sorban). */
const districtOff = (plan: UsPlan, i: number): number => { if (plan.base !== 2 || !plan.ln || 2 * i >= plan.ln.length) return 0; const v = getQ('plan.ln', plan.ln, i); return v === v && Math.abs(v) > 0.001 ? v : 0; };
/** A tagállami réteg a megyei rétegből: minden lap pontosan egy megyéé, ezért a lapokat nem kell újra bejárni. */
function stateLayer(C: Ctx, Y: Layer): Layer {
  const P = pack(), n = NST, A = new Float64Array(n), W = new Float64Array(n), S = new Float64Array(n), el = new Float64Array(n), vt = new Float64Array(n), L = new Float64Array(n), k = new Float64Array(n).fill(1);
  for (let c = 0; c < P.nc; c++) { const s = P.cst[c]; if (s >= NV) { el[s] += P.elC[c] * C.g[c]; continue; } if (P.cStart[c + 1] === P.cStart[c]) continue; A[s] += Y.A![c]; W[s] += Y.w[c]; S[s] += Y.S![c]; el[s] += Y.el[c]; vt[s] += Y.vt[c]; }
  for (let i = 0; i < n; i++) if (W[i] > 0) { const q = clamp(A[i] / W[i], 1e-6, 1 - 1e-6); L[i] = dlog(q / (1 - q)); k[i] = S[i] / W[i] / (q * (1 - q)); }
  return { n, L, k, w: W, el, vt, O: new Map() };
}
/** A harmadik párt átlagos vonzereje egy réteg egységeiben. */
function layerO(us: UsState, C: Ctx, lv: Lv, plan: UsPlan | null, id: PartyId): Float64Array {
  const Y = layer(us, C, lv, plan), o = Y.O.get(id); if (o) return o;
  const a = attraction(us, C, id); if (lv === 'cty') { Y.O.set(id, a); return a; }
  if (lv === 'cd' && plan!.base === 2) { const M = cdMap(us, C, plan!), S = layerO(us, C, 'st', null, id), z = new Float64Array(M.n); for (let s = 0; s < NST; s++) z.fill(S[s], M.off[s], M.off[s + 1]); Y.O.set(id, z); return z; }
  const P = pack(), { u, n, M } = unitOfFace(us, C, lv, plan), out = new Float64Array(n);
  if (lv === 'st') { const w = layer(us, C, 'cty').w; for (let c = 0; c < P.nc; c++) if (P.cst[c] < NV) out[P.cst[c]] += w[c] * a[c]; }
  else for (let f = 0; f < P.nf; f++) { const i = u[f]; if (P.fs[f] >= NV || !(i >= 0 && i < n)) continue; const x = C.w[f] * a[P.fc[f]]; if (M && M.u2[f] >= 0) { out[i] += x * (1 - M.f2[f]); out[M.u2[f]] += x * M.f2[f]; } else out[i] += x; }
  for (let i = 0; i < n; i++) out[i] = Y.w[i] > 0 ? out[i] / Y.w[i] : 1;
  Y.O.set(id, out); return out;
}

// ================================================================ területek (nincs elnökválasztási alapérték)
/** A terület pártszerkezete: a két nagy tömb log-esélye, a pár súlya, és a helyi pártok súlya a párhoz képest. Dokumentált tisztségekből képzett modellbecslés, az egységen belül egyenletes. */
interface Terr { m: number; O: Record<PartyId, number> }
let TERR_RAW: Record<number, Record<string, number>> | null = null;
function terrCodes(st: number): Record<string, number> {
  if (!TERR_RAW) {
    TERR_RAW = {}; for (let s = NV; s < NST; s++) TERR_RAW[s] = {};
    const add = (s: number, code: string, q: number): void => { if (s >= NV && code && code !== 'I' && code !== 'NP') TERR_RAW![s][code] = (TERR_RAW![s][code] ?? 0) + q; };
    for (const c of D.chamberInfo()) if (c.st >= NV && c.totals2027) { const by = c.totals2027.by as Record<string, number>; let n = 0; for (const k of keys(by)) n += by[k]; for (const k of keys(by)) add(c.st, k, by[k] / Math.max(1, n)); }
    for (const g of D.governorRows()) if (g.st >= NV) add(g.st, g.next?.party || g.party, 0.3);
    for (const g of D.delegateSeats(120)) if (g.st >= NV) add(g.st, g.party, 0.3);
  }
  return TERR_RAW[st] ?? {};
}
function terr(us: UsState, st: number): Terr {
  const by = terrCodes(st), a = partyOf(us, us.env.top[0]), b = partyOf(us, us.env.top[1]), own = live(us).filter((p) => p.only === st), pw = (x: number): number => dexp(TERR_POW * dlog(x));
  const O: Record<PartyId, number> = {};
  if (own.length) { let s = 0; for (const p of own) { const q = pw((p.code ? by[p.code] ?? 0 : 0) + 0.02); O[p.id] = q; s += q; } for (const p of own) O[p.id] = r4(O[p.id] / s) / 0.02; return { m: 0, O }; }
  return { m: dlog(pw((a?.code ? by[a.code] ?? 0 : 0) + 0.12) / pw((b?.code ? by[b.code] ?? 0 : 0) + 0.12)), O };
}

// ================================================================ a pártok tagállami tagja és a környezet
/** A harmadik párt tagállami szintje: szervezettség, szokáshiány (az életkorral fogy; kiválásnál fele örökölt), a kezdőnapi illesztés és a kereslet. −∞ helyett −99, ha a párt a tagállamban nem működik. */
function level(us: UsState, p: UsParty, st: number, day: number): number {
  if (!lives(p, st)) return -99;
  const x = ext(us), s = us.st[st]?.org[p.id]?.s ?? p.org, hab = p.real === 1 ? 0 : (p.from ? 1 - AQ_INHERIT : 1) * dexp((-LN2 * Math.max(0, day - p.since)) / (365.25 * AQ_HALF));
  const op = x.op?.[st] ?? 0; return AQ0 + AQ_ORG * dlog(clamp(s, 0.01, 1)) - AQ_HABIT * hab * (1 - clamp01(op)) + AQ_OPEN * op - 1.2 * p.dis + (x.c[p.id] ?? 0) + (us.env.p[p.id] ?? 0);
}
/** Elnökválasztáson 1, másutt a pártkötődés függvénye. */
export function partyWeight(us: UsState, kind: VoteKind): number { return kind === 'pres' ? 1 : OM0 + OM1 * us.env.pid; }
/** A tagállami pártszervezet iránya: az áramlatok tagállami összetételével súlyozott átlag. */
function posIn(us: UsState, p: UsParty, st: number): readonly number[] {
  const c = us.st[st]?.org[p.id]?.c; if (!c) return p.pos;
  const o = [0, 0, 0, 0]; let s = 0; p.cur.forEach((q, i) => { if (q.end !== undefined) return; const v = c[i] ?? 0; s += v; for (let a = 0; a < 4; a++) o[a] += v * q.pos[a]; });
  return s > 0.01 ? o.map((v) => v / s) : p.pos;
}
/** A tagállam minden versenyére közös mennyiségek: a két tömb eltolása, a harmadik pártok szintje, az eszménypont. */
interface StCtx { st: number; om: number; d: number; q: { p: UsParty; f: number }[]; t: Terr | null; H: number[] }
function idealOf(C: Ctx, st: number): number[] {
  const P = pack(), o = [0, 0, 0, 0]; let W = 0; const [a, b] = D.leanStateCountyRange(st);
  for (let c = a; c < b; c++) { const q = P.w2C[c] * C.g[c]; W += q; for (let i = 0; i < 4; i++) o[i] += q * C.H[4 * c + i]; }
  return W > 0 ? o.map((v) => v / W) : [C.H[4 * a], C.H[4 * a + 1], C.H[4 * a + 2], C.H[4 * a + 3]];
}
const IDEAL = new WeakMap<Ctx, number[][]>();
const ideals = (C: Ctx): number[][] => { let o = IDEAL.get(C); if (!o) IDEAL.set(C, (o = Array.from({ length: NST }, (_, s) => idealOf(C, s)))); return o; };
/** Egy tagállam (vagy egység) választóinak eszménypontja a négy tengelyen (0…1); egy szakpolitikai területre a `DOMAIN_AXES` súlyaival vetíthető. Ugyanaz az érték, amellyel a versenyek és a népszavazási kérdések számolnak; nem módosítandó. */
export function stateIdeal(us: UsState, st: number): readonly number[] { return ideals(ctx(us))[st]; }
/** Az elnök pártjának mozgósítási hátránya a megadott fajtájú, `day` napján tartott (várakozásnál: a soron következő) szavazáson, log-esély a `top[0]` javára. */
function mobil(w: World, us: UsState, kind: VoteKind, day: number): number {
  if (kind === 'pres' || kind === 'prim') return 0; const p = us.fed.pres.p, side = p === us.env.top[0] ? 1 : p === us.env.top[1] ? -1 : 0; if (!side) return 0;
  if (kind === 'mid') { const y0 = yearOf(day), y = y0 + (day > electionDay(y0) ? 1 : 0), e = y + (y % 2), t = termYears(w, 'P'); if (t > 0 && (((e - 2028) % t) + t) % t === 0) return 0; } // a közös szavazólapú (elnökválasztási) év
  return side * MOB * Math.min(1, -TO_KIND[kind]) * (us.env.ap - AP_MID);
}
/** `shock`: a napi kilengés pártonként (várakozásnál nincs). */
function stCtx(us: UsState, C: Ctx, st: number, kind: VoteKind, day: number, shock?: Record<PartyId, number>, own = 0, mob = 0): StCtx {
  const x = ext(us), [A, B] = us.env.top, H = ideals(C)[st], pa = partyOf(us, A)!, pb = partyOf(us, B)!, om = partyWeight(us, kind), t = st >= NV ? terr(us, st) : null;
  let d = (us.env.p[A] ?? 0) - (us.env.p[B] ?? 0) + (us.env.st[st] ?? 0) + own + mob + (shock ? shock[A] - shock[B] : 0);
  if (t) d *= TERR_ENV;
  else if (kind !== 'pres') d += POS_W * (util(imgOf(posIn(us, pa, st)), H) - util(imgOf(pa.pos), H) - util(imgOf(posIn(us, pb, st)), H) + util(imgOf(pb.pos), H));
  const q: StCtx['q'] = [];
  for (const p of live(us)) {
    if (p.id === A || p.id === B || !lives(p, st)) continue;
    if (t) { if (t.O[p.id]) q.push({ p, f: 1 }); continue; }
    q.push({ p, f: dexp(level(us, p, st, day) + (shock ? shock[p.id] ?? 0 : 0)) });
  }
  // az új pártok a közelebbi nagy pártból vesznek el többet: a pár egymás közti aránya ennyivel tolódik (a dokumentált pártok hatása benne van az alapértékben)
  const fresh = q.filter((o) => o.p.real === 0 && x.E[o.p.id]);
  if (fresh.length && !t) {
    const Y = layer(us, C, 'st'), P0 = expit(C.nat + om * (Y.L[st] - C.nat) + Y.k[st] * d); let tot = 0, dr = 0;
    for (const o of fresh) { const v = o.f * layerO(us, C, 'st', null, o.p.id)[st], ea = dexp(-DRAW * gap(o.p.pos, pa.pos)), eb = dexp(-DRAW * gap(o.p.pos, pb.pos)); tot += v; dr += (v * (ea - eb)) / (P0 * ea + (1 - P0) * eb); }
    if (tot > 0) d -= (dlog(1 + tot) * dr) / tot;
  }
  return { st, om, d, q, t, H };
}

// ================================================================ egységek
/** `part`: határok nélküli (korabeli) körzetnél a tagállam szavazatainak ráeső része; a számítás ilyenkor a tagállam lapjait járja be `off` eltolással. */
interface Unit { lv: 'us' | Lv | 'pl' | 'sd'; st: number; i: number; L: number; k: number; w: number; el: number; vt: number; off: number; plan: UsPlan | null; part?: number }
/** Egy kamara helyeinek körzete: nem negatív = a közös körzetsorrend sora; −1 = az egész tagállam; −2 − c = a c. megye (több megyei körzetet átfogó „lebegő” hely). */
const SEATS = new Map<string, Int32Array>();
function seatMap(st: number, k: 'U' | 'L'): Int32Array {
  const key = k + st, o = SEATS.get(key); if (o) return o;
  const row = D.stateChamberRow(st, k); let out = new Int32Array(0);
  if (row >= 0) { const xd = D.extraDistricts(); out = Int32Array.from(D.legSeats(row), (s) => (s.district >= 0 ? s.district : s.extra >= 0 && xd[s.extra].county >= 0 ? -2 - xd[s.extra].county : -1)); }
  SEATS.set(key, out); return out;
}
let PL_OFF: Float64Array | null = null;
/** A település becsült eltérése a megyéjétől (logit; 0, ahol nincs becslés). */
function placeOff(i: number): number {
  if (!PL_OFF) { const pl = D.placeLean().logit, c = D.placeCol('cty'), L = D.leanCountyLogit(); PL_OFF = pl.map((v, k) => { const q = v - L[c[k]]; return q === q ? q : 0; }); }
  return PL_OFF[i] ?? 0;
}
function unitOf(w: World, us: UsState, C: Ctx, key: UnitKey): Unit {
  const of = (lv: Lv, i: number, st: number, plan: UsPlan | null = null): Unit => { const Y = layer(us, C, lv, plan); return { lv, st, i, L: Y.L[i], k: Y.k[i], w: Y.w[i], el: Y.el[i], vt: Y.vt[i], off: 0, plan }; };
  if (key === 'us') return { lv: 'us', st: -1, i: 0, L: C.nat, k: 1, w: 0, el: 0, vt: 0, off: 0, plan: null };
  const c = key.indexOf(':'), k = key.slice(0, c), r = key.slice(c + 1), P = pack(), bad = (): never => { throw new Error('ismeretlen területi egység: ' + key); };
  if (k === 'st') { const s = Number(r); return s >= 0 && s < NST ? of('st', s, s) : bad(); }
  if (k === 'cty') { const i = Number(r); return i >= 0 && i < P.nc ? of('cty', i, P.cst[i]) : bad(); }
  if (k === 'pl') {
    const i = Number(r), cc = D.placeCol('cty')[i]; if (!(cc >= 0)) bad(); const u = of('cty', cc, P.cst[cc]), off = us.env.top.length ? ext(us).sg * placeOff(i) : 0, q = Math.min(1, D.placeOwnPop()[i] / Math.max(1, D.countyPop2025()[cc] || D.pop2020('cty')[cc]));
    return { ...u, lv: 'pl', i, L: u.L + off, off, w: u.w * q, el: u.el * q, vt: u.vt * q };
  }
  if (k === 'sd') { const i = Number(r), cc = D.schoolCol('cty')[i]; if (!(cc >= 0)) bad(); return { ...of('cty', cc, P.cst[cc]), lv: 'sd', i }; }
  const j = r.indexOf('-'), s = stOf(r.slice(0, j)), n = Number(r.slice(j + 1)); if (j < 0 || s < 0 || !(n >= 0)) bad();
  if (k === 'cd' || k === 'cd0') { if (s >= NV) return of('st', s, s); const pl = k === 'cd0' ? us.geo.cd : planAt(us, w.day), M = cdMap(us, C, pl), i = M.off[s] + n - 1; if (M.off[s + 1] === M.off[s]) return of('st', s, s); if (n < 1 || i >= M.off[s + 1]) return bad(); const u = of('cd', i, s, pl); if (pl.base === 2) { u.off = districtOff(pl, i); u.part = 1 / (M.off[s + 1] - M.off[s]); } return u; }
  if (k === 'su' || k === 'sl') {
    const d = seatMap(s, k === 'su' ? 'U' : 'L')[n] ?? -1; if (s >= NV || d === -1) return of('st', s, s); if (d < -1) return of('cty', -2 - d, s);
    const u = of(k, d, s); u.off = tilt(us, s, k, d); u.L += u.off; return u;
  }
  return bad();
}
/** A tagállami körzet szimulált újrarajzolásából eredő eltolás (`UsChamber.ln`). */
function tilt(us: UsState, st: number, lv: 'su' | 'sl', d: number): number {
  const ln = us.st[st].leg.find((c) => c.k === (lv === 'su' ? 'U' : 'L'))?.ln; if (!ln) return 0;
  const j = d - D.unitRange(lv === 'su' ? 'sldu' : 'sldl', st)[0], v = j < ln.length ? getQ('ch.ln', ln, j) : 0; return v === v && Math.abs(v) > 0.011 ? v : 0;
}
/** A két tömb várható log-esélye az egységben (a harmadik pártok nélkül). */
const expected = (C: Ctx, u: Unit, S: StCtx): number => (S.t ? S.t.m + S.d : C.nat + S.om * (u.L - C.nat) + u.k * S.d);
/** A harmadik pártok súlya az egységben a két nagy tömb együtteséhez képest. */
function othersOf(us: UsState, C: Ctx, u: Unit, S: StCtx): number[] {
  const lv: Lv = u.lv === 'pl' || u.lv === 'sd' ? 'cty' : u.lv === 'us' ? 'st' : u.lv, i = u.lv === 'pl' ? D.placeCol('cty')[u.i] : u.lv === 'sd' ? D.schoolCol('cty')[u.i] : u.i;
  return S.q.map((o) => (S.t ? S.t.O[o.p.id] : o.f * layerO(us, C, lv, u.plan, o.p.id)[i]));
}

// ================================================================ részvétel
const closeness = (m: number): number => clamp01(1 - Math.abs(2 * expit(m) - 1) / 0.12);
/** A szabályváltozások hatása a részvételre a kezdőnaphoz képest. */
function ruleTurnout(us: UsState, st: number): number {
  const ru = us.st[st]?.ru; if (!ru) return 0; let s = 0;
  for (const k of keys(TO_RULES)) if (ru[k] !== undefined) s += (TO_RULES[k][String(ru[k])] ?? 0) - (TO_RULES[k][String(D.stRuleAt(st, k as D.StRuleKey, us.d0).v)] ?? 0);
  return s;
}
/** A tagállam részvételi eltolása (log-esély) a dokumentált 2024-es megyei részvételhez képest. `m`: a verseny várható log-esélye. */
function toShift(us: UsState, st: number, kind: VoteKind, m: number): number {
  const P = pack(), m0 = st < NV ? P.m24S[st] : 0;
  return TO_KIND[kind] + us.env.to + ruleTurnout(us, st) + TO_CLOSE * (closeness(m) - closeness(m0));
}
const rate = (t24: number, d: number): number => (d === 0 ? t24 : Math.min(0.98, expit(logit(t24) + d)));

// ================================================================ várakozások (lapok bejárása nélkül)
/** Várakozás névtelen (átlagos) jelöltekkel: arányok a megadott pártok sorrendjében (összegük 1), kilengési érzékenység, várható részvétel (a választókorú népesség aránya). */
export interface Baseline { s: number[]; k: number; to: number }
/**
 * Az arányok a stratégiai átpártolás előtti állást adják (az átpártolás a versenytől és a rendszertől függ: `desert`). `''`: névtelen független jelölt.
 * `kind` nélkül félidős jellegű (nem elnöki) választásra vonatkozik. Gyors: nem jár be lapokat.
 */
export function baseline(w: World, u: UnitKey, parties: readonly PartyId[], kind: VoteKind = 'mid'): Baseline {
  const us = usOf(w), C = ctx(us), U = unitOf(w, us, C, u), [A, B] = us.env.top;
  const more = parties.some((id) => id !== A && id !== B && id !== ''); // harmadik párt nélkül a kis pártok helyi vonzereje nem kell
  const mob = mobil(w, us, kind, w.day), one = (x: Unit): { s: number[]; p: number; t: number } => {
    const S = stCtx(us, C, x.st, kind, w.day, undefined, 0, mob), m = expected(C, x, S), p = expit(m), o = more ? othersOf(us, C, x, S) : [];
    const s = parties.map((id) => (id === A ? p : id === B ? 1 - p : id === '' ? dexp(IND0) : (() => { const j = S.q.findIndex((q) => q.p.id === id); return j < 0 ? 0 : o[j]; })()));
    let t = 0; for (const v of s) t += v; if (!(t > 0)) return { s: s.map(() => 1 / s.length), p, t: 0 };
    return { s: s.map((v) => v / t), p, t: rate(x.vt > 0 && x.el > 0 ? Math.min(0.98, x.vt / x.el) : TERR_TO, toShift(us, x.st, kind, m)) };
  };
  if (U.lv !== 'us') { const r = one(U); return { s: r.s, k: U.k, to: r.t }; }
  const s = parties.map(() => 0), Y = layer(us, C, 'st'); let N = 0, E = 0, S2 = 0, PA = 0;
  for (let i = 0; i < NV; i++) { const r = one({ lv: 'st', st: i, i, L: Y.L[i], k: Y.k[i], w: Y.w[i], el: Y.el[i], vt: Y.vt[i], off: 0, plan: null }), n = r.t * Y.el[i]; N += n; E += Y.el[i]; PA += n * r.p; S2 += n * Y.k[i] * r.p * (1 - r.p); r.s.forEach((v, j) => { s[j] += n * v; }); }
  const P = PA / N; return { s: s.map((v) => v / N), k: S2 / N / (P * (1 - P)), to: N / E };
}
/** A két országos tömb várható különbsége az egységben névtelen jelöltekkel (arány a kétpárti szavazatból, a `top[0]` javára pozitív; elnökválasztás jellegű szavazás a mai környezetben). Gyors: nem jár be lapokat. */
export function lean(w: World, u: UnitKey): number {
  const us = usOf(w), C = ctx(us), U = unitOf(w, us, C, u);
  if (U.lv === 'us') { const b = baseline(w, 'us', us.env.top, 'pres').s; return b[0] - b[1]; }
  return 2 * expit(expected(C, U, stCtx(us, C, U.st, 'pres', w.day))) - 1;
}
/** A tagállam szerkezeti alapértékének eltérése az országostól (log-esély a `top[0]` javára, környezet nélkül); területen 0. */
export function relLean(w: World, st: number): number { const us = usOf(w); if (!(st >= 0 && st < NV)) return 0; const C = ctx(us); return layer(us, C, 'st').L[st] - C.nat; }
/** Az egység szavazásra jogosult népessége (a választókorú állampolgárok becslése a kezdőnapi adatból és a népességváltozásból), fő. */
export function electorate(w: World, u: UnitKey): number {
  const us = usOf(w), C = ctx(us); if (u === 'us') { const Y = layer(us, C, 'st'); let s = 0; for (let i = 0; i < NV; i++) s += Y.el[i]; return Math.round(s); }
  return Math.round(unitOf(w, us, C, u).el);
}

// ================================================================ jelöltek, rendszerek
/**
 * Jelölt a szavazásban. `pa`: párt ('' = független); `fu`: további pártsorok; `v`: a jelölt saját többlete log-hasznosságban (erő, hivatalban lét, kampány, pénz, botrány – a race.ts számolja);
 * `pos`: saját iránya (ha eltér a tagállami pártétól); `cu`: áramlata (előválasztáson a mezőny ezen oszlik meg); `home`: a jelölt megyéje (helyi többlet).
 */
export interface VCand { pa: PartyId | ''; fu?: PartyId[]; v: number; pos?: readonly number[]; cu?: string; home?: number }
/**
 * Eredmény: arányok a jelöltek sorrendjében, részvétel, leadott szavazatok száma; `raw`: az átpártolás előtti arányok. Rangsorolásos rendszerben `rounds` a fordulók (az első az első helyek aránya),
 * `s` az utolsó forduló aránya (a kiesettek 0-val), így a legnagyobb `s` minden rendszerben a győztesé.
 */
export interface VResult { s: number[]; to: number; n: number; rounds?: number[][]; raw?: number[] }
export interface VOpts {
  kind: VoteKind; sys: VoteSys; day: number;
  /** előválasztásnál a párt, amelynek szavazói döntenek (nyitott előválasztásnál a szabály szerinti bővítéssel: `open` 0…1) */
  party?: PartyId; open?: number;
  /** az eredmény kulcsa a pontos számlálási zajhoz (versenyazonosító) */
  key: string;
}
const CENTRE: readonly number[] = [0.5, 0.45, 0.45, 0.52];
const candPos = (us: UsState, c: VCand): readonly number[] | null => c.pos ?? (c.pa ? partyOf(us, c.pa)?.pos ?? null : null);
/**
 * Stratégiai átpártolás az aktuális állásból (fixpont-iterációval): a harmadik és a további helyezettek szavazói annál inkább átállnak a két esélyes egyikéhez, minél messzebb van a jelöltjük
 * a második helytől, és minél szorosabb az elsők versenye (biztos győztesnél nincs miért átállni). Az átállók a két esélyes között az irányok távolsága szerint oszlanak meg. Tiszta függvény.
 */
export function desert(s: readonly number[], pos: readonly (readonly number[] | null)[], sys: VoteSys): number[] {
  const n = s.length, [tau, th] = STRAT[sys]; if (n < 3 || tau >= 1) return s.slice();
  let cur = s.slice();
  for (let it = 0; it < 5; it++) {
    const o = cur.map((_, i) => i).sort((a, b) => cur[b] - cur[a] || a - b), [a, b] = o, clo = clamp01(CLOSE_AT - (cur[a] - cur[b]) / CLOSE_W), nx = s.slice();
    for (let j = 2; j < n; j++) {
      const i = o[j], keep = 1 - (1 - tau) * clo * (1 - clamp01(cur[i] / Math.max(1e-9, th * cur[b]))), go = s[i] * (1 - keep); nx[i] = s[i] - go;
      const da = pos[i] && pos[a] ? dexp(-CROSS * gap(pos[i]!, pos[a]!)) : 1, db = pos[i] && pos[b] ? dexp(-CROSS * gap(pos[i]!, pos[b]!)) : 1, wa = da * Math.sqrt(s[a]), wb = db * Math.sqrt(s[b]);
      nx[a] += (go * wa) / (wa + wb); nx[b] += (go * wb) / (wa + wb);
    }
    cur = nx;
  }
  return cur;
}
/** Rangsorolásos számlálás: a legutolsó kiesik, szavazatai a közelebbi jelöltekhez kerülnek, egy részük kimerül. */
export function ranked(s: readonly number[], pos: readonly (readonly number[] | null)[]): number[][] {
  let cur = s.slice(); const out = [cur.slice()], alive = cur.map((v, i) => i).filter((i) => cur[i] > 0);
  while (alive.length > 2 && Math.max(...cur) <= 0.5) {
    let lo = alive[0]; for (const i of alive) if (cur[i] < cur[lo]) lo = i;
    alive.splice(alive.indexOf(lo), 1); const g = cur[lo] * (1 - RCV_EXH), nx = cur.slice(); nx[lo] = 0; let t = 0;
    const q = alive.map((i) => { const v = Math.sqrt(cur[i]) * (pos[lo] && pos[i] ? dexp(-RCV_G * gap(pos[lo]!, pos[i]!)) : RCV_UNK); t += v; return v; });
    alive.forEach((i, j) => { nx[i] += (g * q[j]) / t; }); const sum = nx.reduce((a, b) => a + b, 0); cur = nx.map((v) => v / sum); out.push(cur.slice());
  }
  return out;
}
/** Kétfős második forduló az első forduló arányaiból: a kiesettek szavazóinak egy része (`ROLL`) otthon marad, a többi a két továbbjutó között az irányok távolsága szerint oszlik meg. Összege 1, a kiesetteké 0. */
export function secondRound(s: readonly number[], pos: readonly (readonly number[] | null)[], a: number, b: number): number[] {
  let x = s[a], y = s[b]; const near = (i: number, j: number): number => (pos[i] && pos[j] ? dexp(-CROSS * gap(pos[i]!, pos[j]!)) : 1);
  for (let i = 0; i < s.length; i++) { if (i === a || i === b) continue; const p = near(i, a), q = near(i, b), v = s[i] * (1 - ROLL); x += (v * p) / (p + q); y += (v * q) / (p + q); }
  const out = s.map(() => 0); out[a] = x / (x + y); out[b] = y / (x + y); return out;
}
/** Az átpártolás, a rangsorolás és a számlálási zaj. */
function finish(us: UsState, tot: Float64Array, c: readonly VCand[], o: VOpts, elig: number, noise = true): VResult {
  let n = 0; for (const v of tot) n += v;
  if (!(n > 0)) return { s: c.map(() => 1 / c.length), to: 0, n: 0 };
  const raw = Array.from(tot, (v) => v / n), pos = c.map((x) => candPos(us, x)); let s = o.kind === 'prim' ? raw.slice() : desert(raw, pos, o.sys);
  if (noise && c.length > 1) { const r = rngFor(us, 'count', o.key, o.day); let t = 0; s = s.map((v) => { const q = Math.max(0, v + r.n(0, COUNT_SD) * Math.sqrt(4 * v * (1 - v))); t += q; return q; }).map((v) => v / t); }
  const res: VResult = { s, to: elig > 0 ? Math.min(1, n / elig) : 0, n: Math.round(n), raw };
  if (o.sys === 'rcv' && c.length > 2) { res.rounds = ranked(s, pos); res.s = res.rounds[res.rounds.length - 1]; }
  return res;
}
/**
 * Hogyan oszlanak meg a tömbök szavazói a jelöltek között egy tagállamban. A tömbök: 0 = `top[0]`, 1 = `top[1]`, majd a harmadik pártok, végül a független jelöltek saját tábora.
 * `iv`: a tömb vonzerejének szorzója (a jelöltjei többletéből), `sp`: megoszlás a jelöltek között (összege 1, jelölt nélküli tömbnél kisebb: a többi nem szavaz).
 */
interface Split { iv: Float64Array; sp: Float64Array[]; ind: number[] }
/** A jelöltek tényleges (súlyozott) száma a megoszlásukból (1/Σa²): az esélytelen jelölt nem számít, n egyforma jelölt n-nek. Így a tömb vonzerejét és az áramlat összegét csak valódi vetélytárs osztja meg. */
function effective(own: readonly number[], a: ArrayLike<number>): number { let s = 0; for (const i of own) s += a[i] * a[i]; return s > 0 ? 1 / s : 1; }
/** A jelöltek megyéinek részesedése az egység szavazataiból (a hazai többlet középpontosításához; az egységen kívüli megye 0). */
function homeShares(us: UsState, C: Ctx, u: Unit, c: readonly VCand[]): Map<number, number> {
  const o = new Map<number, number>(); for (const x of c) if (x.home !== undefined) o.set(x.home, 0); if (!o.size || u.st >= NV) return o; const P = pack();
  if (u.lv === 'cty' || u.lv === 'pl' || u.lv === 'sd') { const at = u.lv === 'pl' ? D.placeCol('cty')[u.i] : u.lv === 'sd' ? D.schoolCol('cty')[u.i] : u.i; if (o.has(at)) o.set(at, 1); return o; }
  if (u.lv === 'st') { const Y = layer(us, C, 'cty'); for (const h of o.keys()) if (P.cst[h] === u.st && u.w > 0) o.set(h, Y.w[h] / u.w); return o; }
  const { f: F, q: Q } = cells(us, C, u); let W = 0; for (let i = 0; i < F.length; i++) { const x = C.w[F[i]] * (Q ? Q[i] : 1); W += x; const h = P.fc[F[i]], v = o.get(h); if (v !== undefined) o.set(h, v + x); }
  for (const [h, v] of o) o.set(h, W > 0 ? v / W : 0); return o;
}
/** A jelölt irányának eltérése a tagállami pártjától az egység eszménypontján mérve (log-hasznosság): a számlálás és a versenyek naplózott oka ugyanezt az értéket használja. */
const posShift = (pos: readonly number[], base: readonly number[], H: readonly number[]): number => POS_W * (util(imgOf(pos), H) - util(imgOf(base), H));
/** A jelölt irányának hatása az egységben (log-esély a párt névtelen jelöltjéhez képest); a race.ts naplózott oka és a várakozása. */
export function fitShift(w: World, u: UnitKey, party: PartyId, pos: readonly number[]): number { const us = usOf(w), p = partyOf(us, party); if (!p) return 0; const C = ctx(us), U = unitOf(w, us, C, u); return posShift(pos, posIn(us, p, U.st), unitIdeal(us, C, U)); }
/** `H`: az egység eszménypontja, `hs`: a jelöltek megyéinek részesedése az egységben. */
function split(us: UsState, S: StCtx, c: readonly VCand[], kind: VoteKind, home: number, H: readonly number[], hs: ReadonlyMap<number, number>): Split {
  const T = us.env.top, ids: PartyId[] = [T[0], T[1], ...S.q.map((q) => q.p.id)], n = c.length, base = (id: PartyId): readonly number[] => { const p = partyOf(us, id)!; return kind === 'pres' ? p.pos : posIn(us, p, S.st); };
  const v = c.map((x) => { let q = x.v; if (x.home !== undefined) q += HOME * ((home >= 0 && x.home === home ? 1 : 0) - (hs.get(x.home) ?? 0)); if (x.pos && x.pa) { const p = partyOf(us, x.pa); if (p) q += posShift(x.pos, base(x.pa), H); } return q; });
  const ind = c.map((_, i) => i).filter((i) => !ids.includes(c[i].pa) && !(c[i].fu ?? []).some((f) => ids.includes(f)) || c[i].pa === ''), iv = new Float64Array(ids.length + ind.length), sp: Float64Array[] = [];
  ids.forEach((id, b) => {
    const own = c.map((_, i) => i).filter((i) => c[i].pa === id || (c[i].fu ?? []).includes(id)), a = new Float64Array(n);
    if (own.length) { let t = 0; for (const i of own) { a[i] = dexp(v[i] / MU); t += a[i]; } for (const i of own) a[i] /= t; iv[b] = dexp(MU * dlog(t / effective(own, a))); }
    else { // jelölt nélküli tömb: a kis pártoké kiesik, a két nagyé részben másra szavaz
      if (b > 1) { iv[b] = 0; sp.push(a); return; }
      const p = partyOf(us, id)!.pos; let t = 0; for (let i = 0; i < n; i++) { a[i] = dexp(0.5 * v[i] - CROSS * gap(p, candPos(us, c[i]) ?? CENTRE)); t += a[i]; } for (let i = 0; i < n; i++) a[i] *= (1 - ROLL) / t; iv[b] = 1;
    }
    sp.push(a);
  });
  ind.forEach((i, j) => { const a = new Float64Array(n); a[i] = 1; sp.push(a); const pos = c[i].pos; iv[ids.length + j] = dexp(IND0 + demand(us) + v[i] + (pos ? posShift(pos, CENTRE, H) : 0)); });
  return { iv, sp, ind };
}

/** A nagy pártokon kívüli választék iránti kereslet mai szintje (a kis pártok átlagos környezete): a független jelöltekre is ez hat. */
export function demand(us: UsState): number { const q = ext(us).q; let s = 0, n = 0; for (const p of live(us)) if (p.only === undefined && q[p.id] !== undefined) { s += q[p.id]; n++; } return n ? s / n : 0; }

/** Az egység lapjai a pontos számításhoz (`q`: a lap egységbe eső része); üres, ha az egységnek nincs lapszintű alapértéke. */
function cells(us: UsState, C: Ctx, u: Unit): { f: ArrayLike<number>; q: Float64Array | null } {
  const P = pack();
  if (u.st >= NV) return { f: [], q: null };
  if (u.lv === 'cd' && u.plan!.base === 2) return { f: D.facesOf('st', u.st), q: null };
  if (u.lv === 'cd') { const [f, q] = cdFaces(cdMap(us, C, u.plan!), u.i); return { f, q: cdMap(us, C, u.plan!).two ? q : null }; }
  if (u.lv === 'st' || u.lv === 'su' || u.lv === 'sl') return { f: D.facesOf(u.lv, u.i), q: null };
  const c = u.lv === 'pl' ? D.placeCol('cty')[u.i] : u.lv === 'sd' ? D.schoolCol('cty')[u.i] : u.i;
  return { f: Int32Array.from({ length: P.cStart[c + 1] - P.cStart[c] }, (_, i) => P.cStart[c] + i), q: null };
}
/** A tagállami kilengés egy választási napon (a tagállam minden versenyére közös). */
const dayState = (us: UsState, st: number, day: number): number => rngFor(us, 'dayst', String(st), day).n(0, DAYST_SD);

/** A lapok szavazatai jelöltenként. `out`: jelöltenkénti összeg; visszaadja a jogosultak számát. `cty`: megyénként a két tömb aránya, `cd`: körzetenkénti összegek. */
function count(us: UsState, C: Ctx, u: Unit, S: StCtx, c: readonly VCand[], o: VOpts, out: Float64Array, ex?: { cty?: Float32Array; cd?: { M: CdMap; v: Float64Array[]; el: Float64Array } }): number {
  const P = pack(), nb = 2 + S.q.length, m = expected(C, u, S), H = unitIdeal(us, C, u), hs = homeShares(us, C, u, c), gen = split(us, S, c, o.kind, -1, H, hs), homes = new Map<number, Split>();
  for (const x of c) if (x.home !== undefined && !homes.has(x.home) && hs.get(x.home)! > 0) homes.set(x.home, split(us, S, c, o.kind, x.home, H, hs));
  const nn = nb + gen.ind.length, B = new Float64Array(nn), scale = u.part !== undefined ? u.part : u.lv === 'pl' && u.w > 0 ? u.w / layer(us, C, 'cty').w[D.placeCol('cty')[u.i]] : 1;
  if (S.t) { // terület: egyetlen, egyenletes egység
    const p = expit(m); B[0] = p * gen.iv[0]; B[1] = (1 - p) * gen.iv[1]; S.q.forEach((q, j) => { B[2 + j] = S.t!.O[q.p.id] * gen.iv[2 + j]; }); let s = 0; for (let j = nb; j < nn; j++) B[j] = gen.iv[j]; for (const v of B) s += v;
    const n = u.el * rate(TERR_TO, toShift(us, u.st, o.kind, m)); for (let b = 0; b < nn; b++) for (let i = 0; i < c.length; i++) out[i] += ((n * B[b]) / s) * gen.sp[b][i];
    return u.el;
  }
  const ts = toShift(us, u.st, o.kind, m), { f: F, q: Q } = cells(us, C, u), tb = new Float64Array(nn), base = C.nat * (1 - S.om) + S.d + u.off, at = S.q.map((q) => attraction(us, C, q.p.id));
  const flush = (X: Split): void => { for (let b = 0; b < nn; b++) { if (!tb[b]) continue; const a = X.sp[b]; for (let i = 0; i < c.length; i++) out[i] += tb[b] * a[i]; tb[b] = 0; } };
  let pc = -1, X = gen, rel = 1, O = 0, el = 0, cA = 0, cB = 0, vt = 0;
  for (let i = 0; i < F.length; i++) {
    const f = F[i], cc = P.fc[f];
    if (cc !== pc) {
      if (ex?.cty && pc >= 0) ex.cty[pc] = cA + cB > 0 ? (cA - cB) / (cA + cB) : 0;
      if (X !== gen) flush(X);
      const h = homes.get(cc); if (h) { flush(X); X = h; } else X = gen;
      pc = cc; cA = 0; cB = 0; rel = rate(P.t24[cc], ts) / P.t24[cc]; vt = 1 + P.o24[cc]; O = 0;
      for (let j = 0; j < S.q.length; j++) { const v = S.q[j].f * at[j][cc] * X.iv[2 + j]; B[2 + j] = v; O += v; } for (let j = nb; j < nn; j++) { B[j] = X.iv[j]; O += B[j]; }
    }
    const q = Q ? Q[i] : 1; el += P.elF[f] * C.g[cc] * q; const n = C.w[f] * vt * rel * q; if (!(n > 0)) continue;
    const p = 1 / (1 + dexp(-(base + S.om * C.m[f]))), a = p * X.iv[0], b = (1 - p) * X.iv[1], r = n / (a + b + O), va = a * r, vb = b * r;
    tb[0] += va; tb[1] += vb; for (let j = 2; j < nn; j++) tb[j] += B[j] * r; cA += va; cB += vb;
    if (ex?.cd) { const M = ex.cd.M; for (let h = 0; h < 2; h++) { const d = h ? M.u2[f] : M.u1[f], y = h ? M.f2[f] : 1 - M.f2[f]; if (d < 0 || !(y > 0)) continue; const V = ex.cd.v[d]; if (!V) continue; ex.cd.el[d] += P.elF[f] * C.g[cc] * y; for (let k = 0; k < c.length; k++) { let z = va * X.sp[0][k] + vb * X.sp[1][k]; for (let j = 2; j < nn; j++) z += B[j] * r * X.sp[j][k]; V[k] += z * y; } } }
  }
  if (ex?.cty && pc >= 0) ex.cty[pc] = cA + cB > 0 ? (cA - cB) / (cA + cB) : 0;
  flush(X); if (scale !== 1) for (let i = 0; i < c.length; i++) out[i] *= scale;
  return el * scale;
}

/** Egy verseny hitelesített eredménye az egységben: pontos lapszintű számítás a jelöltek saját többletével, a napi közös kilengéssel és a rendszer szerinti átpártolással. */
export function resolve(w: World, u: UnitKey, c: readonly VCand[], o: VOpts): VResult {
  if (!c.length) return { s: [], to: 0, n: 0 };
  const us = usOf(w), C = ctx(us);
  if (u === 'us') return resolveNation(w, c, o).nat;
  const U = unitOf(w, us, C, u), S = stCtx(us, C, U.st, o.kind, o.day, dayShock(w, o.day), dayState(us, U.st, o.day), mobil(w, us, o.kind, o.day)), t = new Float64Array(c.length);
  if (o.kind === 'prim' && o.party) { const e = primary(us, C, U, S, c, o, t); return finish(us, t, c, o, e); }
  return finish(us, t, c, o, count(us, C, U, S, c, o, t));
}
/**
 * Országos verseny (elnökválasztás, országos előválasztási nap) minden tagállamra egy menetben: tagállamonként egy eredmény (az `st` sorszámok sorrendjében; a nem szavazó egységeknél `null`),
 * `cd`: ahol kérik, kongresszusi körzetenként is (az elektorait körzetenként osztó tagállamokhoz), `cty`: megyénkénti különbség a két nagy tömb között (a térképhez).
 */
export interface NatResult { st: (VResult | null)[]; cd?: Record<number, VResult[]>; cty?: Float32Array; nat: VResult }
export function resolveNation(w: World, c: readonly VCand[], o: VOpts & { cdFor?: readonly number[]; counties?: boolean; only?: readonly number[] }): NatResult {
  const us = usOf(w), C = ctx(us), n = c.length, shock = dayShock(w, o.day), mob = mobil(w, us, o.kind, o.day), st: (VResult | null)[] = new Array<VResult | null>(NST).fill(null), tot = new Float64Array(n), raw = new Float64Array(n);
  const cty = o.counties ? new Float32Array(pack().nc) : undefined, prim = o.kind === 'prim' && o.party, M = o.cdFor?.length && !prim ? cdMap(us, C, planAt(us, o.day)) : null, cd: Record<number, VResult[]> = {}; let elig = 0;
  for (let s = 0; s < NST; s++) {
    // elnökválasztáson a területek nem szavaznak (nincs elektoruk); előválasztáson igen, ha a hívó felsorolja őket
    if (o.only ? !o.only.includes(s) : s >= NV) continue;
    if (s >= NV && !prim) continue;
    const U = unitOf(w, us, C, 'st:' + s), S = stCtx(us, C, s, o.kind, o.day, shock, dayState(us, s, o.day), mob), t = new Float64Array(n), k = { ...o, key: o.key + ':' + USPS[s] }; let e: number;
    if (prim) e = primary(us, C, U, S, c, k, t);
    else {
      const want = M && o.cdFor!.includes(s), ex = want ? { M, v: [] as Float64Array[], el: new Float64Array(M.n) } : undefined; if (ex && M) for (let d = M.off[s]; d < M.off[s + 1]; d++) ex.v[d] = new Float64Array(n);
      e = count(us, C, U, S, c, k, t, { cty, cd: ex });
      if (ex && M) { cd[s] = []; for (let d = M.off[s]; d < M.off[s + 1]; d++) cd[s].push(finish(us, ex.v[d], c, { ...k, key: k.key + '-' + (d - M.off[s] + 1) }, ex.el[d])); }
    }
    const r = finish(us, t, c, k, e); st[s] = r; elig += e; r.s.forEach((v, i) => { tot[i] += v * r.n; }); (r.raw ?? r.s).forEach((v, i) => { raw[i] += v * r.n; });
  }
  let N = 0; for (const v of tot) N += v;
  const nat: VResult = { s: Array.from(tot, (v) => (N > 0 ? v / N : 1 / n)), to: elig > 0 ? N / elig : 0, n: Math.round(N), raw: Array.from(raw, (v) => (N > 0 ? v / N : 1 / n)) };
  const res: NatResult = { st, nat }; if (M) res.cd = cd; if (cty) res.cty = cty; return res;
}
/** Gyors, kulcsból és napból képzett normális eloszlású szám (négy egyenletes szám összege): a tömeges választások egységenkénti zajához. */
function hashNormal(a: number): number { const b = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ (a >>> 13), v = ((a & 65535) + (a >>> 16) + (b & 65535) + (b >>> 16)) / 65536; return (v - 2) * 1.7320508; }
/**
 * Sok egyszerű (két tömb közötti, névtelen jelöltekkel vívott) verseny tömeges eredménye: egységenként a `top[0]` tömb aránya a kétpárti szavazatból a napi kilengéssel és
 * egységenkénti zajjal; `v`: az egységenkénti többlet a `top[0]` javára (hivatalban lét stb.), ha van. A tagállami törvényhozási és helyi helyek tömeges választásához.
 * Az egység lapszintű arányából és érzékenységéből számol, a zaj szórása az adatcsomag 2026-os képviselőházi körzeti eltérése (helyi választáson a kétszerese, modellfeltevés).
 */
export function resolveMany(w: World, units: readonly UnitKey[], o: { kind: VoteKind; day: number; v?: ArrayLike<number> }): Float32Array {
  const us = usOf(w), C = ctx(us), out = new Float32Array(units.length), by: (StCtx | undefined)[] = [], shock = dayShock(w, o.day), mob = mobil(w, us, o.kind, o.day), sd = D.leanEnv2026().sd * (o.kind === 'local' ? 2 : 1), pre = hashOpen(`${us.seed}/many/${o.day}/`);
  for (let i = 0; i < units.length; i++) { const U = unitOf(w, us, C, units[i]); if (U.lv === 'us') throw new Error('tömeges választás csak területi egységre értelmezett'); const S = (by[U.st] ??= stCtx(us, C, U.st, o.kind, o.day, shock, dayState(us, U.st, o.day), mob)); out[i] = expit(expected(C, U, S) + (o.v ? o.v[i] : 0) + sd * hashNormal(hashClose(pre, units[i]))); }
  return out;
}

// ================================================================ népszavazás
/** Az egység választóinak eszménypontja a négy tengelyen (a megyei maradékkal és az egység megyéhez mért eltérésével együtt). */
function idealAt(us: UsState, C: Ctx, u: Unit): number[] {
  if (u.lv === 'us') { const I = ideals(C), Y = layer(us, C, 'st'), o = [0, 0, 0, 0]; let W = 0; for (let s = 0; s < NV; s++) { W += Y.w[s]; for (let a = 0; a < 4; a++) o[a] += Y.w[s] * I[s][a]; } return o.map((v) => v / W); }
  if (u.st >= NV || u.lv === 'st') return ideals(C)[u.st];
  const a0 = ext(us).a0; let nn = 0; for (let a = 0; a < 4; a++) nn += AXIS_W[a] * a0[a] * a0[a];
  if (u.lv === 'cty' || u.lv === 'pl' || u.lv === 'sd') { const c = u.lv === 'pl' ? D.placeCol('cty')[u.i] : u.lv === 'sd' ? D.schoolCol('cty')[u.i] : u.i, r = (ext(us).sg * u.off) / (2 * KAPPA * nn); return [0, 1, 2, 3].map((a) => C.H[4 * c + a] + r * a0[a]); }
  const { f: F, q: Q } = cells(us, C, u), P = pack(), o = [0, 0, 0, 0], Y = layer(us, C, 'cty'); let W = 0, mm = 0; for (let i = 0; i < F.length; i++) { const f = F[i], c = P.fc[f], x = C.w[f] * (Q ? Q[i] : 1); W += x; mm += x * Y.L[c]; for (let a = 0; a < 4; a++) o[a] += x * C.H[4 * c + a]; }
  if (!(W > 0)) return ideals(C)[u.st]; const r = (ext(us).sg * (u.L - mm / W)) / (2 * KAPPA * nn); return o.map((v, a) => v / W + r * a0[a]);
}
/** Az `idealAt` egységenként megőrizve a szerkezeti számítás élettartamára (egy verseny minden szakasza és heti várakozása ugyanazt kéri). */
const UNIT_IDEAL = new WeakMap<Ctx, Map<string, number[]>>();
function unitIdeal(us: UsState, C: Ctx, u: Unit): number[] {
  if (u.st >= NV || u.lv === 'st') return ideals(C)[u.st]; let m = UNIT_IDEAL.get(C); if (!m) UNIT_IDEAL.set(C, (m = new Map()));
  const k = `${u.lv}/${u.i}/${u.lv === 'cd' ? `${u.plan === us.geo.cd ? 0 : 1}/${us.vv}` : ''}`; let o = m.get(k); if (!o) m.set(k, (o = idealAt(us, C, u))); return o;
}
/**
 * Népszavazási kérdés támogatottsága az egységben: egy szakpolitikai terület új állása (0…1) a jelenlegivel szemben (`dom`, `to`, `from`), vagy intézményi kérdés a megadott támogatói profillal (`pos`:
 * a javaslattevők iránya a négy tengelyen). `base`: az ország átlagos támogatottsága (0…1), ha ismert. A fennálló helyzetnek kis előnye van; `to` a kérdésre szavazók aránya félidős jellegű választáson.
 */
export function question(w: World, u: UnitKey, q: { dom?: number; to?: number; from?: number; pos?: readonly number[]; base?: number; key: string; day: number }): { yes: number; to: number } {
  const us = usOf(w), C = ctx(us), U = unitOf(w, us, C, u), h = idealAt(us, C, U); let y = q.base !== undefined ? logit(q.base) : -Q_SQ;
  if (q.dom !== undefined && q.to !== undefined) {
    const ax = DOMAIN_AXES[q.dom], at = (p: readonly number[]): number => { let x = 0; for (let a = 0; a < 4; a++) x += ax[a] * p[a]; return clamp01(x); }, fr = q.from ?? 0.5, f = (x: number): number => Q_K * ((fr - x) ** 2 - (q.to! - x) ** 2);
    y += f(at(h)) - (q.base !== undefined ? f(at(idealAt(us, C, unitOf(w, us, C, 'us')))) : 0);
  }
  if (q.pos) y += (Q_K / 2) * (dist2(idealAt(us, C, unitOf(w, us, C, 'us')), q.pos) - dist2(h, q.pos));
  y += rngFor(us, 'question', q.key, q.day).n(0, Q_SD);
  return { yes: r4(expit(y)), to: r4(baseline(w, u, us.env.top, 'mid').to * (1 - Q_ROLL)) };
}

// ================================================================ áramlatok az előválasztók között
/** A párt szavazóinak átlagos iránya egy megyében: a megye eszménypontja a párt felé tolva, annyival, amennyire a szavazók szóródása mellett a két tömb közti választás szétválogatja őket. */
function voterPoint(us: UsState, C: { H: Float64Array }, id: PartyId, c: number, p: number, o: Float64Array, dir = voterDir(us, id)): void {
  const H = C.H, v = 4 * c;
  if (dir.side) { const k = dir.side > 0 ? 1 - p : p; for (let i = 0; i < 4; i++) o[i] = H[v + i] + k * dir.v[i]; }
  else for (let i = 0; i < 4; i++) o[i] = dir.v.length ? 0.5 * (H[v + i] + dir.v[i]) : H[v + i];
}
/** A `voterPoint` pártonként állandó része: nagy pártnál a két program különbsége mentén vett elmozdulás, másnál a párt saját képe. */
function voterDir(us: UsState, id: PartyId): { side: number; v: number[] } {
  const x = ext(us), [A, B] = us.env.top, side = id === A ? 1 : id === B ? -1 : 0, E = x.E[id];
  return side ? { side, v: AXIS_W.map((w, i) => side * 2 * KAPPA * VOTER_VAR * w * (x.E[A][i] - x.E[B][i])) } : { side, v: E ? E.slice(0, 4) : [] };
}
/** Az áramlatok súlya (nem normált) a párt szavazói között egy megyében; visszaadja a legközelebbi fülke távolságát. */
function currentWeights(us: UsState, p: UsParty, div: number, h: Float64Array, out: Float64Array): number {
  const cl = ext(us).cl[p.id]; let best = 9;
  for (let j = 0; j < p.cur.length; j++) {
    const q = p.cur[j]; if (q.end !== undefined) { out[j] = 0; continue; }
    const d = dist2(q.nb, h); if (d < best) best = d;
    out[j] = dexp(clamp(-CU_K * d + (q.reg[div - 1] ?? 0) + CU_MOM * clamp(q.mom, -1.5, 1.5) + (cl?.[q.id] ?? 0), -30, 30));
  }
  return Math.sqrt(best);
}
/** A megyék csoportjai a havi visszajelzéshez: a nagy megyék önállóan, a kicsik tagállamonként és pártállás szerint három sávban összevonva (szavazatokkal súlyozott átlaggal). Az országos és tagállami összeget alig érinti, a havi költséget harmadolja. */
interface Groups { n: number; st: Int16Array; div: Int8Array; w: Float64Array; H: Float64Array; a: Float64Array; of: Int16Array }
const GRP = new WeakMap<Ctx, Groups>();
let GOF: { of: Int16Array; n: number } | null = null;
/** Ennyi kétpárti szavazat fölött (2024) önálló egy megye. */
const BIG = 60000;
function groups(us: UsState, C: Ctx): Groups {
  const o = GRP.get(C); if (o) return o;
  const P = pack(), Y = layer(us, C, 'cty');
  if (!GOF) { const of = new Int16Array(P.nc).fill(-1), m = new Map<number, number>(); let n = 0; for (let c = 0; c < P.nc; c++) { const s = P.cst[c]; if (s >= NV || !(P.w2C[c] > 0)) continue; if (P.w2C[c] >= BIG) of[c] = n++; else { const k = 3 * s + (P.mC[c] < -1 ? 0 : P.mC[c] < 0 ? 1 : 2); let g = m.get(k); if (g === undefined) m.set(k, (g = n++)); of[c] = g; } } GOF = { of, n }; }
  const { of, n } = GOF, r: Groups = { n, st: new Int16Array(n), div: new Int8Array(n), w: new Float64Array(n), H: new Float64Array(4 * n), a: new Float64Array(n), of };
  for (let c = 0; c < P.nc; c++) { const g = of[c]; if (g < 0) continue; const w = Y.w[c]; r.st[g] = P.cst[c]; r.div[g] = P.div[c]; r.w[g] += w; r.a[g] += w * expit(Y.L[c]); for (let i = 0; i < 4; i++) r.H[4 * g + i] += w * C.H[4 * c + i]; }
  for (let g = 0; g < n; g++) if (r.w[g] > 0) { r.a[g] /= r.w[g]; for (let i = 0; i < 4; i++) r.H[4 * g + i] /= r.w[g]; }
  GRP.set(C, r); return r;
}
interface MixFeed { nat: number[]; st: number[][]; free: { w: number; pos: number[] } }
/** Az áramlatok aránya a párt saját szavazói között országosan és tagállamonként, megyecsoportok bontásából (a szavazatok súlyával). */
function mixes(us: UsState, C: Ctx, p: UsParty): MixFeed {
  const G = groups(us, C), n = p.cur.length, st = Array.from({ length: NST }, () => new Float64Array(n)), W = new Float64Array(n), h = new Float64Array(4), vp = voterDir(us, p.id), side = vp.side, at = side ? null : new Float64Array(G.n), fp = [0, 0, 0, 0]; let fw = 0, tot = 0;
  // ugyanaz, mint a `currentWeights`, kibontva: a fülke-közelség a megye eszménypontjában lineáris, ezért áramlatonként öt szám elég (havonta fut)
  const cl = ext(us).cl[p.id], on = p.cur.map((_, j) => j).filter((j) => p.cur[j].end === undefined), k = on.length, K = new Float64Array(5 * k), R = new Float64Array(10 * k), e = new Float64Array(k), sm = new Float64Array(NST * k), WM = AXIS_W;
  on.forEach((j, i) => { const y = p.cur[j]; for (let a = 0; a < 4; a++) { K[5 * i + a] = 2 * WM[a] * y.nb[a]; K[5 * i + 4] += WM[a] * y.nb[a] * y.nb[a]; } for (let d = 0; d < 10; d++) R[10 * i + d] = (d > 0 ? y.reg[d - 1] ?? 0 : 0) + CU_MOM * clamp(y.mom, -1.5, 1.5) + (cl?.[y.id] ?? 0); });
  if (at) { const y = attraction(us, C, p.id), P = pack(), Y = layer(us, C, 'cty'); for (let c = 0; c < P.nc; c++) if (G.of[c] >= 0) at[G.of[c]] += Y.w[c] * y[c]; for (let g = 0; g < G.n; g++) at[g] /= G.w[g] || 1; }
  const near = (FREE_R + 1e-9) ** 2;
  for (let c = 0; c < G.n; c++) {
    const s = G.st[c], w = G.w[c]; if (!(w > 0) || (p.only !== undefined && p.only !== s)) continue;
    const pa = G.a[c], v = w * (side > 0 ? pa : side < 0 ? 1 - pa : at![c]); voterPoint(us, G, p.id, c, pa, h, vp);
    const h0 = h[0], h1 = h[1], h2 = h[2], h3 = h[3], hh = WM[0] * h0 * h0 + WM[1] * h1 * h1 + WM[2] * h2 * h2 + WM[3] * h3 * h3, dv = G.div[c]; let best = 9, t = 0;
    for (let i = 0; i < k; i++) { const o = 5 * i, d = hh + K[o + 4] - K[o] * h0 - K[o + 1] * h1 - K[o + 2] * h2 - K[o + 3] * h3; if (d < best) best = d; const y = dexp(R[10 * i + dv] - CU_K * d); e[i] = y; t += y; }
    const z = v / t; for (let i = 0; i < k; i++) sm[s * k + i] += e[i] * z;
    tot += v; if (best > near) { const f = v * clamp01((Math.sqrt(best) - FREE_R) / FREE_W); fw += f; fp[0] += f * h0; fp[1] += f * h1; fp[2] += f * h2; fp[3] += f * h3; }
  }
  for (let s = 0; s < NST; s++) on.forEach((j, i) => { st[s][j] = sm[s * k + i]; W[j] += sm[s * k + i]; });
  const norm = (a: Float64Array): number[] | null => { let t = 0; for (const v of a) t += v; return t > 0 ? r4s(a.map((v) => v / t)) : null; }, alive = p.cur.filter((x) => x.end === undefined).length, nat = norm(W) ?? p.cur.map((x) => (x.end === undefined ? 1 / alive : 0));
  return { nat, st: st.map((a) => norm(a) ?? nat), free: { w: tot > 0 ? r4(fw / tot) : 0, pos: fw > 0 ? r4s(fp.map((v) => v / fw)) : p.pos.slice() } };
}
/** Havi (és kezdőnapi) visszajelzés a pártoknak. Az egyetlen áramlatból álló pártoknál nincs mit megosztani. */
function feed(w: World): void {
  const us = usOf(w), C = ctx(us), x = ext(us);
  for (const p of live(us)) {
    if (p.cur.filter((q) => q.end === undefined).length < 2) continue;
    const m = mixes(us, C, p), f = Math.max(0, r4(m.free.w - (x.fr[p.id] ?? 0)));
    feedMix(w, p.id, f > 0 ? m.nat.map((v) => r4(v * (1 - f))) : m.nat, m.st, { w: f, pos: m.free.pos });
  }
}
/** A párt előválasztói között az áramlatok súlya az egységben (a párt `cur` tömbjének sorrendjében, összege 1) – a fülkék és a csoportkötődések alapján. */
export function primaryMix(w: World, u: UnitKey, party: PartyId): number[] {
  const us = usOf(w), p = partyOf(us, party); if (!p) throw new Error('ismeretlen párt: ' + party);
  const C = ctx(us), U = unitOf(w, us, C, u), n = p.cur.length, alive = p.cur.filter((q) => q.end === undefined).length, flat = p.cur.map((q) => (q.end === undefined ? 1 / Math.max(1, alive) : 0));
  if (alive < 2) return flat;
  if (U.lv === 'us') return mixes(us, C, p).nat;
  const t = new Float64Array(n), h = new Float64Array(4), q = new Float64Array(n); let any = false;
  byCounty(us, C, U, p.id, 1, 0, (c, v, pa) => { if (!(v > 0)) return; voterPoint(us, C, p.id, c, pa, h); currentWeights(us, p, pack().div[c], h, q); let s = 0; for (let j = 0; j < n; j++) s += q[j]; if (s > 0) { any = true; for (let j = 0; j < n; j++) t[j] += (v * q[j]) / s; } });
  if (!any) return U.st >= NV ? mixes(us, C, p).nat : flat;
  let s = 0; for (const v of t) s += v; return Array.from(t, (v) => v / s);
}
/** A párt szavazatai az egység megyéiben (környezettel): `fn(megye, a párt szavazata, a két tömb közti arány, a többi szavazat)`. */
function byCounty(us: UsState, C: Ctx, u: Unit, id: PartyId, om: number, d: number, fn: (c: number, v: number, pa: number, rest: number) => void): void {
  const P = pack(), T = us.env.top, side = id === T[0] ? 1 : id === T[1] ? -1 : 0, at = side ? null : attraction(us, C, id), { f: F, q: Q } = cells(us, C, u), base = C.nat * (1 - om) + d + u.off; let pc = -1, A = 0, W = 0;
  const out = (): void => { if (pc < 0 || !(W > 0)) return; const pa = A / W, v = side > 0 ? A : side < 0 ? W - A : W * at![pc] * SMALL_PRIM; fn(pc, v, pa, side ? W - v : W); };
  for (let i = 0; i < F.length; i++) { const f = F[i], c = P.fc[f]; if (c !== pc) { out(); pc = c; A = 0; W = 0; } const x = C.w[f] * (Q ? Q[i] : 1); if (!(x > 0)) continue; const p = base === 0 && om === 1 ? C.p[f] : expit(base + om * C.m[f]); A += x * p; W += x; }
  out();
}
/** Előválasztás: a párt szavazói (és a nyitottság arányában mások) áramlatonként és a jelöltek saját többlete szerint oszlanak meg. */
function primary(us: UsState, C: Ctx, u: Unit, S: StCtx, c: readonly VCand[], o: VOpts, out: Float64Array): number {
  const p = partyOf(us, o.party!); if (!p) throw new Error('ismeretlen párt az előválasztáson: ' + o.party);
  const P = pack(), n = p.cur.length, h = new Float64Array(4), q = new Float64Array(n).fill(1), idx = c.map((x) => (x.cu ? p.cur.findIndex((y) => y.id === x.cu && y.end === undefined) : -1)), same = idx.map((j) => {
    if (j < 0) return 1; const own = idx.flatMap((k, i) => (k === j ? [i] : [])), a = new Float64Array(c.length); let mx = -Infinity, t = 0; for (const i of own) mx = Math.max(mx, c[i].v);
    for (const i of own) t += a[i] = dexp(Math.max(-30, c[i].v - mx)); for (const i of own) a[i] /= t; return effective(own, a);
  });
  const alive = Math.max(1, p.cur.filter((x) => x.end === undefined).length), e = new Float64Array(c.length), ts = toShift(us, u.st, 'prim', 0), pos = c.map((x, i) => x.pos ?? (idx[i] >= 0 ? p.cur[idx[i]].pos : p.pos)), open = clamp01(o.open ?? 0);
  const H = unitIdeal(us, C, u), hs = homeShares(us, C, u, c), home = (i: number, cc: number): number => { const h = c[i].home; return h === undefined ? 0 : 2 * HOME * ((h === cc ? 1 : 0) - (hs.get(h) ?? 0)); };
  const cross = new Float64Array(c.length); if (open > 0) { let t = 0; for (let i = 0; i < c.length; i++) { cross[i] = dexp(clamp(c[i].v - CROSS_PULL * KAPPA * dist2(pos[i], H), -30, 30)); t += cross[i]; } for (let i = 0; i < c.length; i++) cross[i] /= t; }
  const share = (cc: number): void => {
    let s = 0; for (let j = 0; j < n; j++) s += q[j]; if (!(s > 0)) s = 1; let t = 0;
    for (let i = 0; i < c.length; i++) { const m = idx[i] >= 0 ? Math.max(1e-4, q[idx[i]] / s) : 1 / alive; e[i] = dexp(clamp(PRIM_TH * dlog(m) - PRIM_SPLIT * dlog(same[i]) + c[i].v + home(i, cc), -30, 30)); t += e[i]; }
    for (let i = 0; i < c.length; i++) e[i] /= t;
  };
  if (S.t) { const m = primaryFlat(p); for (let j = 0; j < n; j++) q[j] = m[j]; share(-1); const v = u.el * rate(TERR_TO, ts) * TERR_PRIM; for (let i = 0; i < c.length; i++) out[i] += v * e[i]; return u.el; }
  let el = 0;
  byCounty(us, C, u, p.id, 1, S.d, (cc, v, pa, rest) => {
    const r = (u.part ?? 1) * (rate(P.t24[cc], ts) / P.t24[cc]) * (1 + P.o24[cc]); voterPoint(us, C, p.id, cc, pa, h); if (alive > 1) currentWeights(us, p, P.div[cc], h, q); else for (let j = 0; j < n; j++) q[j] = p.cur[j].end === undefined ? 1 : 0;
    share(cc); for (let i = 0; i < c.length; i++) out[i] += r * (v * e[i] + CROSS_RATE * open * rest * cross[i]);
  });
  el = u.el; return el;
}
const primaryFlat = (p: UsParty): number[] => p.cur.map((q) => (q.end === undefined ? q.wb : 0));

// ================================================================ napi kilengés, lökések, megítélés
/** A nap közös kilengése: országos tag pártonként (log-hasznosság) – azonos napra mindig ugyanaz (a `us.seed`-ből és a napból számolt), így az aznapi versenyek együtt mozognak. */
export function dayShock(w: World, day: number): Record<PartyId, number> {
  const us = usOf(w), [A, B] = us.env.top, L = live(us), key = `${day}|${A}|${B}|${ext(us).sg}|${L.map((p) => p.id).join()}`, had = SHOCK.get(us); if (had && had.key === key) return { ...had.o };
  const o: Record<PartyId, number> = {}, d = rngFor(us, 'dayshock', 'nat', day).n(0, DAY_SD) * ext(us).sg;
  for (const p of L) o[p.id] = p.id === A ? d / 2 : p.id === B ? -d / 2 : rngFor(us, 'dayshock', p.id, day).n(0, DAYQ_SD);
  SHOCK.set(us, { key, o }); return { ...o };
}
/** A legutóbb kért nap kilengése (egy választási nap minden versenye ezt kéri; a kulcsban minden bemenete benne van). */
const SHOCK = new WeakMap<UsState, { key: string; o: Record<PartyId, number> }>();
/**
 * Eseményből következő lökés a környezetre. `p`: pártonkénti eltolás (log-hasznosság), amely `half` nap felezési idővel lecseng (alapérték 180 nap); ha `st` is adott, a lökés csak annak a tagállamnak
 * az eltolódásába épül be (és azzal együtt halványul). `ap`: az elnöki megítélés összetevőjének eltolása pontban, `apk`: az összetevő sorszáma (4 összezárás – alapérték, 5 leállás és válság, 6 túllövés;
 * ezek a saját felezési idejükkel csengenek le). A hívó naplózza az okot.
 */
export function nudge(w: World, o: { p?: Record<PartyId, number>; ap?: number; apk?: number; st?: number; half?: number }): void {
  const us = usOf(w), x = ext(us), E = us.env, [A, B] = E.top;
  if (o.p && o.st !== undefined) { if (o.st >= 0 && o.st < NST) E.st[o.st] = r4(clamp(E.st[o.st] + (o.p[A] ?? 0) - (o.p[B] ?? 0), -1.5, 1.5)); }
  else if (o.p) {
    const half = Math.max(7, Math.round(o.half ?? 180));
    for (const id of keys(o.p)) { if (partyOf(us, id)?.end !== undefined || !partyOf(us, id)) continue; const v = clamp(o.p[id], -1, 1), k = 'p:' + id, y = x.nd.find((e) => e[0] === k && e[2] === half); if (y) y[1] = r4(clamp(y[1] + v, -1.2, 1.2)); else x.nd.push([k, r4(v), half]); }
    if (x.nd.length > 24) { x.nd.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || (a[0] < b[0] ? -1 : 1) || a[2] - b[2]); x.nd.length = 24; }
    settle(us);
  }
  if (o.ap) { const k = o.apk ?? 4; if (k < 4 || k > 6) throw new Error('a megítélésnek csak a 4., 5. és 6. összetevője lökhető'); E.apd[k] = r4(clamp(E.apd[k] + o.ap, -25, 25)); E.ap = r4(clamp(E.ap + 0.5 * o.ap, 5, 95)); }
}
/** `env.p` a két összetevőből: a lassú környezet és a lecsengő lökések. */
function settle(us: UsState): void {
  const x = ext(us), E = us.env, [A, B] = E.top, o: Record<PartyId, number> = {};
  for (const p of live(us)) o[p.id] = p.id === A ? x.e / 2 : p.id === B ? -x.e / 2 : x.q[p.id] ?? 0;
  for (const [k, v] of x.nd) { const id = k.slice(2); if (o[id] !== undefined) o[id] += v; }
  for (const id of keys(o)) o[id] = r4(clamp(o[id], -3, 3)); E.p = o;
}
/** Az elnöki hivatal megítélése a szimulációban (0…100) és a kormányzóé egy tagállamban. */
export function approval(us: UsState, st?: number): number { return st === undefined ? us.env.ap : us.st[st].ap; }

/** A megítélés összetevői a gazdaságból, a közhangulatból és az elnökség korából; a lecsengő és a zaj-összetevő változatlan. */
function approvalParts(w: World, us: UsState): number[] {
  const c = w.countries.USA, x = ext(us), a = us.env.apd.slice();
  if (c) { const e = c.eco; a[0] = clamp(AP.gdp * (e.growth - AP.gdp0) - AP.inf * Math.max(0, e.infl - e.target - AP.inf0) - AP.un * (e.unemp - e.nairu), AP.lo, AP.hi); a[1] = clamp(AP.sat * (c.satisfaction - AP.sat0), -AP.satMax, AP.satMax); }
  const since = us.fed.pres.p ? us.fed.pres.since : us.d0;
  a[2] = us.fed.pres.p ? AP.hon * dexp((-LN2 * Math.max(0, w.day - since)) / AP.honHalf) : 0;
  a[3] = us.fed.pres.p ? -Math.min(AP.wearMax, AP.wear * Math.max(0, (w.day - x.hold.d) / 365.25 - termYears(w, 'P'))) : 0; // a kopás a hatályos hosszúságú első ciklus után indul
  return r4s(a).map((v) => v || 0); // a negatív nulla kizárva: a mentés után is azonos
}
const apAim = (a: readonly number[]): number => clamp(AP0 + a.reduce((s, v) => s + v, 0), 12, 88);
/** Az országos környezet célértéke a két tömb között (log-esély a `top[0]` javára): a megítélés az elnök pártja szempontjából. */
function envAim(w: World, us: UsState): number {
  const p = us.fed.pres.p, side = p === us.env.top[0] ? 1 : p === us.env.top[1] ? -1 : 0;
  return side * C_AP * (us.env.ap - AP_MID);
}
function week(w: World): void {
  const us = usOf(w); if (!us.x?.voters) return;
  const x = ext(us), E = us.env, r = rngV(w), [A, B] = E.top;
  const p = us.fed.pres.p; if (p !== x.hold.p) x.hold = { p, d: us.fed.pres.p ? Math.min(w.day, us.fed.pres.since) : w.day };
  for (let i = 0; i < 3; i++) E.apd[4 + i] = Math.abs(E.apd[4 + i]) < 0.02 ? 0 : E.apd[4 + i] * dexp((-LN2 * 7) / AP_HALF[i]);
  E.apd[7] = E.apd[7] * AP_KEEP + r.n(0, AP_NOISE);
  E.apd = approvalParts(w, us); E.ap = r4(E.ap + (apAim(E.apd) - E.ap) * AP_RATE);
  x.e = r4(clamp(x.e + (envAim(w, us) - x.e) * E_RATE + r.n(0, E_NOISE), -1.2, 1.2));
  if (x.nd.length) x.nd = x.nd.map(([k, v, h]): [string, number, number] => [k, r4(v * dexp((-LN2 * 7) / h)), h]).filter((e) => Math.abs(e[1]) >= 0.002);
  // harmadik pártok: a két nagy párt hitelvesztése és a közbizalom romlása növeli a keresletet
  const dis = ((partyOf(us, A)?.dis ?? 0) + (partyOf(us, B)?.dis ?? 0)) / 2, tr = w.countries.USA?.eco.trust ?? x.tr0, aim = DIS_W * dis + TRUST_W * (x.tr0 - tr);
  for (const q of live(us)) if (q.id !== A && q.id !== B) x.q[q.id] = r4(clamp((x.q[q.id] ?? 0) + (aim - (x.q[q.id] ?? 0)) * Q_RATE + r.n(0, Q_NOISE), -1.5, 2.5));
  settle(us); E.d = w.day;
}

// ================================================================ lassú folyamatok
const keep = (half: number, dt: number): number => dexp((-LN2 * dt) / half);
/** Sorsolt kerekítés négy tizedesre: a lassú, lépésenként tízezrednél kisebb elmozdulás sem vész el. */
const r4u = (x: number, u: number): number => stoch(x * 1e4, u) / 1e4;
function month(w: World): void {
  const us = usOf(w); if (!us.x?.voters) return;
  const x = ext(us), E = us.env, r = rngV(w), t = ymd(w.day), dv = D.leanStateDivisions();
  // tagállami eltolódás: közös körzeti és saját zaj, lassan visszatérő irányzat
  const kS = keep(ST_HALF, 1 / 12), kL = keep(SL_HALF, 1 / 12), dn = Array.from({ length: 10 }, () => r.n(0, ST_DIV));
  for (let s = 0; s < NST; s++) {
    const a = r.n(0, ST_OWN), b = r.n(0, SL_NOISE), u = r.f(), v = r.f(); if (s >= NV) continue;
    E.sl[s] = r4u(clamp(E.sl[s] * kL + b, -0.35, 0.35), u); E.st[s] = r4u(clamp(E.st[s] * kS + E.sl[s] / 48 + dn[dv[s]] + a, -1.5, 1.5), v);
  }
  E.to = r4u(TO_MEAN + (E.to - TO_MEAN) * keep(TO_HALF, 1 / 12) + r.n(0, TO_SD * Math.sqrt(1 - keep(TO_HALF, 1 / 6))), r.f());
  const pa = partyOf(us, E.top[0]), pb = partyOf(us, E.top[1]), aim = pa && pb && x.d0 > 0 ? clamp(PID0 + PID_SLOPE * (gap(pa.pos, pb.pos) / x.d0 - 1), 0.2, 0.97) : E.pid;
  E.pid = r4u(E.pid + (aim - E.pid) * (1 - keep(PID_HALF, 1 / 12)), r.f());
  // február, május, augusztus, november: a januári megyei elmozdulás és a képek frissülése így egyetlen szerkezeti számítást igényel, a novemberi választás pedig friss állapotból indul
  if (t.m % 3 === 2) images(us, () => r.f());
  feed(w);
  const b = baseline(w, 'us', E.top, 'mid').s; E.h.push([w.day, Math.round((b[0] - b[1]) * 1000) / 10 + 0, Math.round(E.ap * 10) / 10]);
  if (E.h.length > CAPS.envH) { const cut = E.h.length - 60; E.h = E.h.filter((_, i) => i >= cut || i % 2 === 0); }
}
/** A pártok képének negyedévenkénti frissítése: az emlékezet lassan követi a programot, a szerkezeti számítás a kettő keverékét használja. */
function images(us: UsState, u: () => number): void {
  const x = ext(us), k = 1 - keep(MEM_HALF, 0.25); let ch = false;
  for (const p of live(us)) {
    const g = imgOf(p.pos), M = x.M[p.id] ?? r4s(g), N = M.map((v, i) => { const q = u(); return v === g[i] ? v : r4u(v + (g[i] - v) * k, q); }), e = r4s(g.map((v, i) => LAMBDA * v + (1 - LAMBDA) * N[i])); x.M[p.id] = N;
    if (!x.E[p.id] || x.E[p.id].some((v, i) => v !== e[i])) { x.E[p.id] = e; ch = true; }
  }
  if (ch) { bump(us); attach(us); }
}
/** A kötődés (T) kiírása: az emlékezet és a mai program közelségének különbsége csoportonként. */
function attach(us: UsState): void {
  const x = ext(us), o: Record<PartyId, number[]> = {};
  for (const p of live(us)) { const a = proximity(us.env.V, x.ref, x.M[p.id]), b = proximity(us.env.V, x.ref, imgOf(p.pos)); o[p.id] = r4s(a.map((v, k) => (1 - LAMBDA) * (v - b[k]))); }
  us.env.T = o;
}
/** Szerkezeti bemenet változott: a számláló nő, és a szerkezeti gyorsítótár elévül. */
function bump(us: UsState): void { us.vv++; drop(us); }
/** A szerkezeti gyorsítótár elejtése a számláló léptetése nélkül (az állapot objektumai kicserélődtek, az értékük nem változott). */
const bump0 = (us: UsState): void => { CTX.delete(us); };

function year(w: World): void {
  const us = usOf(w); if (!us.x?.voters) return;
  minorShares(w); settleOpen(w); overtake(w); // az évforduló állásából, a megyei elmozdulás előtt: a szerkezeti számítás ekkor még kész, és az új oszlopokra csak a következő havi lépésnek kell
  const x = ext(us), P = pack(), r = rngV(w), { nc, cst, div, z } = P, V = x.V0, h = [0, 0, 0, 0];
  const de = rd('cty.de', us.cty.de), ds = rd('cty.ds', us.cty.ds), dx = rd('cty.dx', us.cty.dx), fade = 1 - keep(RES_HALF, 1);
  for (let c = 0; c < nc; c++) {
    const a = r.n(0, DE_NOISE), b = r.n(0, DS_NOISE), u = r.f(), v = r.f(); if (cst[c] >= NV) continue;
    // a népességgel nem magyarázott kezdőnapi maradék lassan elhalványul, helyét a megye saját elmozdulása veszi át
    const o = 4 * (KD - 1 + div[c]); for (let i = 0; i < 4; i++) h[i] = V[o + i]; for (let k = 0; k < KD; k++) { const q = z[c * KD + k]; for (let i = 0; i < 4; i++) h[i] += q * (V[4 * k + i] - x.ref[i]); }
    const res = x.sg * (P.mC[c] - util(x.a0, h));
    ds[c] = clamp(ds[c] * DS_KEEP + b, -0.23, 0.23); de[c] += ds[c] / 4 + a - fade * (res + de[c]);
    // népesség: a végzettség ott nő gyorsabban, ahová többen költöznek és ahol eleve több a diplomás; az összetétel ott változik gyorsabban, ahová több bevándorló érkezik, és ahol még egységesebb
    dx[2 * c] += DX_EDU * Math.max(0, 1 - dx[2 * c] / DX_EDU_CAP) * clamp(1 + DX_MIG * P.mig[c] + DX_LVL * z[c * KD], 0.2, 2) + (u - 0.5) * DX_EDU_VAR;
    dx[2 * c + 1] += DX_COMP * Math.max(0, 1 - dx[2 * c + 1] / DX_COMP_CAP) * clamp(1 + DX_INTL * P.intl[c] - DX_MIX * P.comp[c], 0.2, 2) + (v - 0.5) * DX_COMP_VAR;
  }
  us.cty.de = wr('cty.de', de); us.cty.ds = wr('cty.ds', ds); us.cty.dx = wr('cty.dx', dx); const kV = keep(V_HALF, 1); us.env.V = us.env.V.map((v, i) => r4(clamp(x.ref[i % 4] + (v - x.ref[i % 4]) * kV + r.n(0, V_SD), V[i] - V_MAX, V[i] + V_MAX))); bump(us);
}
/** A kis pártok várható aránya tagállamonként a nem elnöki választáson, a tagállam képviselőházi rendje szerinti átpártolás után. */
function minorShares(w: World): void {
  const us = usOf(w), x = ext(us), T = us.env.top, L = live(us).filter((p) => p.id !== T[0] && p.id !== T[1] && p.only === undefined), ids = [...T, ...L.map((p) => p.id)], pos = ids.map((id) => partyOf(us, id)!.pos), o: Record<PartyId, number[]> = {};
  for (const p of L) o[p.id] = []; if (L.length) for (let st = 0; st < NV; st++) { const s = baseline(w, 'st:' + st, ids, 'mid').s, R = us.st[st].hs > 0 ? raceRules(w, `H:${USPS[st]}-1`).gen : 'plur', d = desert(s, pos, R); L.forEach((p, i) => { o[p.id][st] = r4(d[2 + i]); }); }
  x.sv = o;
}
/** A választási rend változásának lassú beépülése (szabályváltozás nélkül nincs mit tárolni). */
function settleOpen(w: World): void {
  const us = usOf(w), x = ext(us), k = 1 - keep(OPEN_HALF, 1), o = x.pm.map((v, st) => { const a = x.op?.[st] ?? 0, to = permAt(w, st) - v; return Math.abs(to) < 1e-3 && Math.abs(a) < 0.005 ? 0 : r4(a + k * (to - a)); });
  if (o.some((v) => v !== 0)) x.op = o; else delete x.op;
}
/** A kezdőnapi rend: a szimulációban elfogadott szabályok nélkül (régi mentés pótlásához is). */
const openings = (w: World): number[] => { const us = usOf(w), bare: World = { ...w, us: { ...us, st: us.st.map((u) => ({ ...u, ru: {} })), evo: { ...us.evo, ru: {} } } }; return us.st.map((_, st) => r4(permAt(bare, st))); };
/** Ha egy harmadik párt két egymást követő évkezdeten is megelőzi valamelyik nagy pártot a nem elnöki alapértékben, átveszi a helyét a két országos tömb egyikének élén. */
function overtake(w: World): void {
  const us = usOf(w), x = ext(us), [A, B] = us.env.top, ids = live(us).filter((p) => p.only === undefined).map((p) => p.id), s = baseline(w, 'us', ids, 'mid').s; let q = -1;
  ids.forEach((id, i) => { if (id !== A && id !== B && (q < 0 || s[i] > s[q])) q = i; });
  const a = s[ids.indexOf(A)] ?? 0, b = s[ids.indexOf(B)] ?? 0, lo = Math.min(a, b);
  if (q < 0 || s[q] <= lo) { delete x.ov; return; }
  const n = x.ov?.p === ids[q] ? x.ov.n + 1 : 1; x.ov = { p: ids[q], n }; if (n < 2) return;
  const gone = a < b ? A : B, np = partyOf(us, ids[q])!, op = partyOf(us, gone)!; delete x.ov;
  rebaseTop(w, a < b ? ids[q] : A, a < b ? B : ids[q]);
  usLog(w, { k: 'party', lv: 'F', t: `${np.n}: a két országos tömb egyikének vezető pártja lett.`, why: [`országos alapértéke ${pct(s[q])}, a korábbi vezető párté (${op.n}) ${pct(lo)}`, 'az előny két egymást követő évkezdeten is fennállt', `a két nagy párt várható különbsége ${pp(Math.max(a, b) - s[q])}`], p: [np.id, gone] });
}

// ================================================================ a két tömb vezető pártjának cseréje
/**
 * A két országos tömb vezető pártjának cseréje (ha egy harmadik párt tartósan megelőzi valamelyiket): minden kétosztatú oszlop egy lépésben íródik át.
 * Az új párt annak a tömbnek a területi örökségét veszi át, amelynek az élére kerül (a horgony nem változik), országos szintje a pár cseréje előtti szintje marad (a szinteltolás ehhez igazodik);
 * a leváltott párt a harmadik pártok közé kerül, a pillanatnyi országos arányával. Ha a két párt helyet cserél, minden kétosztatú mennyiség előjelet vált.
 */
export function rebaseTop(w: World, a: PartyId, b: PartyId): void {
  const us = usOf(w), x = ext(us), old = us.env.top; if (a === b || !partyOf(us, a) || !partyOf(us, b)) throw new Error(`hibás pártpár: ${a}, ${b}`);
  if (a === old[0] && b === old[1]) return;
  // melyik új párt melyik oldalra kerül
  const near = (id: PartyId): 0 | 1 => { const E = partyOf(us, id)!.pos; return gap(E, partyOf(us, old[0])!.pos) <= gap(E, partyOf(us, old[1])!.pos) ? 0 : 1; };
  const sa: 0 | 1 = a === old[0] ? 0 : a === old[1] ? 1 : b === old[0] ? 1 : b === old[1] ? 0 : near(a), pair: [PartyId, PartyId] = sa === 0 ? [a, b] : [b, a];
  for (const p of [a, b]) if (!x.E[p]) { x.M[p] = r4s(imgOf(partyOf(us, p)!.pos)); x.E[p] = x.M[p].slice(); }
  if (pair[0] !== old[0] || pair[1] !== old[1]) {
    const ids = live(us).map((p) => p.id), s = baseline(w, 'us', ids, 'pres').s, sh = (id: PartyId): number => Math.max(0.002, s[ids.indexOf(id)] ?? 0.002);
    const aim = dlog(sh(pair[0]) / sh(pair[1])), rat = aim - dlog(sh(old[0]) / sh(old[1])), oldE = sub(x.E[old[0]], x.E[old[1]]), nw = sub(x.E[pair[0]], x.E[pair[1]]), k = baseline(w, 'us', old, 'pres').k;
    x.e0 = r4s(nw.map((v, i) => v - oldE[i] + x.e0[i])); x.lv = r4(x.lv + rat / k);
    for (const id of pair) { delete x.q[id]; delete x.c[id]; x.nd = x.nd.filter((e) => e[0] !== 'p:' + id); }
    us.env.top = [pair[0], pair[1]]; bump(us);
    for (const id of old) if (!pair.includes(id) && partyOf(us, id)!.end === undefined) {
      x.c[id] = 0; x.q[id] = 0; settle(us); const want = sh(id) / (sh(pair[0]) + sh(pair[1])), C = ctx(us), Y = layer(us, C, 'st'), O = layerO(us, C, 'st', null, id); let W = 0, q = 0;
      for (let i = 0; i < NV; i++) { W += Y.vt[i]; q += Y.vt[i] * O[i] * dexp(level(us, partyOf(us, id)!, i, w.day)); } x.c[id] = r4(clamp(dlog(want / (q / W)), -12, 12));
    }
    settle(us);
    // az országos arányuk pontosan a csere előtti marad (a kiválás és az átszívás hatása miatt néhány igazító lépés kell)
    for (let i = 0; i < 4; i++) { const n = baseline(w, 'us', us.env.top, 'pres'), y = (aim - dlog(n.s[0] / n.s[1])) / n.k; if (Math.abs(y) < 0.002) break; x.lv = r4(clamp(x.lv + y, -6, 6)); bump(us); }
    attach(us);
  }
  if (us.env.top[0] !== a) flip(us);
  bump(us);
}
/** Minden kétosztatú mennyiség előjelváltása (a két vezető párt helycseréje). A kódok tükrözése veszteségmentes: kétszer alkalmazva az eredeti állapotot adja. */
function flip(us: UsState): void {
  const x = ext(us), E = us.env, neg = (v: number): number => (v === 0 ? 0 : -v);
  const mir = (k: keyof typeof COLS, s: string): string => { const c: ColDef = COLS[k]; if (c.w === 1) return enc1(Array.from(dec1(s), (v) => (v < 0 ? -1 : 63 - v))); const mid = k === 'cty.de' || k === 'cty.ds' ? 4096 : 4095; let o = ''; const d = dec2(s), z = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; for (const v of d) { const q = Math.min(4095, mid - v); o += z[q >> 6] + z[q & 63]; } return o; };
  E.top = [E.top[1], E.top[0]]; x.sg = x.sg === 1 ? -1 : 1; x.e0 = x.e0.map(neg); x.lv = neg(x.lv); x.e = neg(x.e);
  E.st = E.st.map(neg); E.sl = E.sl.map(neg); E.h = E.h.map(([d, m, ap]): [number, number, number] => [d, neg(m), ap]);
  us.cty.de = mir('cty.de', us.cty.de); us.cty.ds = mir('cty.ds', us.cty.ds); us.cty.bd = mir('cty.bd', us.cty.bd); us.loc.t2.cb = mir('t2.cb', us.loc.t2.cb);
  for (const s of us.st) { s.ct = r4(1 - s.ct); for (const c of s.leg) if (c.ln) c.ln = mir('ch.ln', c.ln); }
  for (const p of us.geo.nx ? [us.geo.cd, us.geo.nx.cd] : [us.geo.cd]) if (p.ln) p.ln = mir('plan.ln', p.ln);
  if (us.el.cm) us.el.cm = mir('el.cm', us.el.cm); for (const h of us.el.hm ?? []) h.m = mir('el.hm', h.m); for (const c of us.el.hist) if (c.stm) c.stm = mir('cyc.stm', c.stm);
  for (const r of us.el.races) if (r.exp !== undefined) r.exp = neg(r.exp);
  // a pártonkívüli testületek és egyszemélyes helyi tisztségek `A` és `B` tömbjele (csak ha élő párt nem használja ezt a két jelet)
  if (!live(us).some((p) => p.ch === 'A' || p.ch === 'B')) { const sw = (s: string): string => s.replace(/[AB]/g, (c) => (c === 'A' ? 'B' : 'A')); us.loc.sb.p = sw(us.loc.sb.p); for (const c of us.loc.city) c.cs.p = sw(c.cs.p); for (const k of Object.keys(us.cty.bs)) us.cty.bs[Number(k)].p = sw(us.cty.bs[Number(k)].p); for (const k of ['ex', 'sh', 'da'] as const) us.cty[k] = sw(us.cty[k]); us.loc.t2.m = sw(us.loc.t2.m); }
  settle(us);
}
/** Párt alakult vagy megszűnt: a pártonkénti mezők az élő pártokhoz igazodnak; ha egy vezető párt szűnt meg, a helyére a befogadó vagy a legerősebb élő párt lép. */
function parties(w: World): void {
  const us = usOf(w); if (!us.x?.voters) return; const x = ext(us), ok = new Set(live(us).map((p) => p.id));
  for (const p of live(us)) { if (!x.M[p.id]) x.M[p.id] = r4s(imgOf(p.pos)); if (!x.E[p.id]) x.E[p.id] = r4s(imgOf(p.pos)); if (!us.env.top.includes(p.id)) x.q[p.id] ??= 0; }
  for (let k = 0; k < 2; k++) if (!ok.has(us.env.top[k])) {
    const gone = partyOf(us, us.env.top[k]), other = us.env.top[1 - k], ids = [...ok].filter((id) => id !== other && partyOf(us, id)!.only === undefined).sort(); if (!ids.length) continue;
    const s = baseline(w, 'us', ids, 'pres').s, best = gone?.into && ids.includes(gone.into) ? gone.into : ids.reduce((a, b) => (s[ids.indexOf(b)] > s[ids.indexOf(a)] ? b : a));
    rebaseTop(w, k === 0 ? best : other, k === 0 ? other : best);
  }
  for (const m of [x.M, x.E, x.c, x.q, x.cl, x.fr, x.sv] as Record<string, unknown>[]) for (const id of keys(m)) if (!ok.has(id)) delete m[id];
  x.nd = x.nd.filter((e) => ok.has(e[0].slice(2))); if (x.ov && !ok.has(x.ov.p)) delete x.ov;
  settle(us); attach(us); bump(us);
}

// ================================================================ kezdőállapot
/** Az eszménypontok illesztése: minden csoport kiinduló helye a lehető legkisebb elmozdítással oda kerül, ahol a két párt közelségének különbsége az adatcsomag 2024-es együtthatója. */
export function fitIdeals(a: readonly number[], b: readonly number[]): { V: number[]; ref: number[] } {
  const co = D.leanCoef(2024), A = imgOf(a), B = imgOf(b), d = sub(A, B), mid = a.map((v, i) => (v + b[i]) / 2), P = pack(); let nn = 0; for (let i = 0; i < 4; i++) nn += AXIS_W[i] * d[i] * d[i];
  if (!(nn > 1e-4)) throw new Error('a két vezető párt programja egybeesik: a választói modell nem illeszthető');
  const project = (v: number[], full: boolean, beta: number): number[] => { const g = full ? util(d, v) : util([d[0], d[1], d[2], d[3], 0], v), l = (beta - g) / (2 * KAPPA * nn); return v.map((q, i) => q + l * d[i]); };
  const div = V0_DIV.map((t, j) => project(mid.map((m, i) => m + t[i]), true, co.fe[j])), ref = [0, 0, 0, 0]; let W = 0;
  for (let c = 0; c < P.nc; c++) if (P.div[c]) { W += P.w2C[c]; for (let i = 0; i < 4; i++) ref[i] += P.w2C[c] * div[P.div[c] - 1][i]; }
  const rf = r4s(ref.map((v) => v / W)); return { V: r4s([...V0_DIM.map((t, k) => project(t.slice(), false, co.beta[k]).map((v, i) => v + rf[i])), ...div].flat()), ref: rf };
}
function init(w: World): void {
  const us = usOf(w), E = us.env, [A, B] = E.top, pa = partyOf(us, A), pb = partyOf(us, B); if (!pa || !pb) return; // pártok nélküli váz (alacsonyabb szintű tesztek)
  const { V, ref } = fitIdeals(pa.pos, pb.pos), img: Record<PartyId, Img> = {}, c = w.countries.USA; E.V = V; for (const p of live(us)) img[p.id] = r4s(imgOf(p.pos));
  const d0 = sub(img[A], img[B]).map(r4), pr = us.fed.pres, e0 = r4(D.leanEnv2026().e);
  const x: VotersExt = { E: { ...img }, M: Object.fromEntries(live(us).map((p) => [p.id, img[p.id].slice()])), a0: d0, e0: d0.slice(), sg: 1, lv: 0, V0: V.slice(), ref, e: e0, q: {}, nd: [], c: {}, cl: {}, fr: {}, hold: { p: pr.p, d: pr.p ? Math.min(pr.since, w.day) : w.day }, tr0: r4(c?.eco.trust ?? 0.5), d0: r4(gap(pa.pos, pb.pos)), pm: openings(w), sv: {} };
  (us.x ??= {}).voters = x; for (const p of live(us)) if (p.id !== A && p.id !== B) x.q[p.id] = 0;
  E.st = new Array<number>(NST).fill(0); E.sl = new Array<number>(NST).fill(0); E.pid = PID0; E.to = 0; E.d = w.day; E.h = []; E.apd = [0, 0, 0, 0, 0, 0, 0, 0]; E.apd = approvalParts(w, us); E.ap = r4(apAim(E.apd));
  // a dokumentált 2026-os félidős állásból a mozgósítási eltérés kiválik: a maradék az országos környezet
  if (w.day > electionDay(2026)) x.e = r4(x.e - mobil(w, us, 'mid', electionDay(2026)));
  settle(us); attach(us); bump(us);
  // az illesztés csak a pártoktól, a szervezetektől és a területi oszlopoktól függ (a megítéléstől nem): azonos bemenetre a tárolt eredmény áll be
  let fresh = false;
  const got = recall('voters', JSON.stringify([w.day, us.at.m, us.par, us.st.map((s) => s.org), us.x, { ...E, ap: 0, apd: 0 }, us.cty.de, us.cty.dx, us.cty.pg]), () => {
    fresh = true; calibrateMinor(w); settle(us);
    for (const p of live(us)) if (p.cur.filter((q) => q.end === undefined).length > 1) calibrateCurrents(us, p);
    feed(w);
    return { par: us.par, org: us.st.map((s) => s.org), x: us.x, p: E.p };
  });
  if (!fresh) { us.par = got.par; us.x = got.x; E.p = got.p; us.st.forEach((s, i) => { s.org = got.org[i]; }); bump0(us); }
}
/**
 * A dokumentált kis pártok szintje: az országosan működők együtt a 2024-es elnökválasztás dokumentált egyéb szavazataiból részesednek (egyharmadát más jelöltek és függetlenek kapták – modellfeltevés),
 * az egy tagállamban működők a dokumentált törvényhozási helyarányuk szerint. Az illesztés az elnökválasztási állásra, az átpártolás utáni arányra vonatkozik; az eredmény modellbecslés.
 */
function calibrateMinor(w: World): void {
  const us = usOf(w), x = ext(us), C = ctx(us), Y = layer(us, C, 'st'), v = D.leanStateVotes(2024), [A, B] = us.env.top; let O = 0, T = 0; for (let s = 0; s < NV; s++) { O += v.o[s]; T += v.d[s] + v.r[s] + v.o[s]; }
  const minor = live(us).filter((p) => p.id !== A && p.id !== B && !(p.only !== undefined && p.only >= NV)); if (!minor.length) return;
  const nat = minor.filter((p) => p.only === undefined), og = (p: UsParty): number => Math.max(p.org, 0.002), so = nat.reduce((s, p) => s + og(p), 0) || 1, aim: Record<PartyId, number> = {}, pos = [partyOf(us, A)!.pos, partyOf(us, B)!.pos, ...minor.map((p) => p.pos)];
  for (const p of nat) aim[p.id] = ((2 / 3) * (O / T) * og(p)) / so;
  for (const p of minor) if (p.only !== undefined) { let n = 0, k = 0; for (const h of D.chamberInfo()) if (h.st === p.only && h.totals2027) { const by = h.totals2027.by as Record<string, number>; for (const q of keys(by)) { n += by[q]; if (q === p.code) k += by[q]; } } aim[p.id] = Math.max(0.003, n > 0 ? 0.7 * (k / n) : 0.003); }
  const ot = minor.map((p) => layerO(us, C, 'st', null, p.id));
  const base = minor.map((p, j) => Array.from({ length: NV }, (_, s) => (lives(p, s) ? ot[j][s] * dexp(AQ_ORG * dlog(clamp(us.st[s]?.org[p.id]?.s ?? p.org, 0.01, 1)) + AQ0 - 1.2 * p.dis) : 0))), pA = Array.from({ length: NV }, (_, s) => expit(Y.L[s]));
  for (let it = 0; it < 12; it++) {
    const got = minor.map(() => 0), W = minor.map(() => 0), f = minor.map((p) => dexp(x.c[p.id] ?? 0));
    for (let s = 0; s < NV; s++) { const p0 = pA[s], sh = [p0, 1 - p0, ...minor.map((_p, j) => f[j] * base[j][s])], t = sh.reduce((a, b) => a + b, 0), d = desert(sh.map((q) => q / t), pos, 'plur'); minor.forEach((p, j) => { if (!lives(p, s)) return; W[j] += Y.vt[s]; got[j] += Y.vt[s] * d[2 + j]; }); }
    let e = 0; minor.forEach((p, j) => { const y = dlog(aim[p.id] / Math.max(1e-9, got[j] / W[j])); e = Math.max(e, Math.abs(y)); x.c[p.id] = r4(clamp((x.c[p.id] ?? 0) + y, -12, 12)); });
    if (e < 0.003) break;
  }
}
/** Az áramlatok országos szintjének illesztése: a párt saját szavazói között minden áramlat a kezdősúlyát (`wb`) kapja; a területi eltérés a fülkékből és a körzeti eltolásból marad. */
function calibrateCurrents(us: UsState, p: UsParty): void {
  const x = ext(us), C = ctx(us), cl: Record<string, number> = {}; for (const q of p.cur) if (q.end === undefined) cl[q.id] = 0; x.cl[p.id] = cl;
  const on = p.cur.map((_, j) => j).filter((j) => p.cur[j].end === undefined), f = on.map(() => 0); let tw = 0; for (const j of on) tw += Math.max(0.005, p.cur[j].wb);
  for (let it = 0; it < 12; it++) { const m = mixes(us, C, p).nat; let e = 0; on.forEach((j, i) => { const y = dlog(Math.max(0.005, p.cur[j].wb) / tw / Math.max(1e-4, m[j])); f[i] += y; e = Math.max(e, Math.abs(y)); }); if (it && e < 0.003) break; on.forEach((j, i) => { cl[p.cur[j].id] = r4(clamp(f[i] - f[0], -20, 20)); }); }
  x.fr[p.id] = mixes(us, C, p).free.w;
}

// ================================================================ megjelenítés
/** Az egység népességi és gazdasági profilja a megjelenítéshez (a kezdőnapi dokumentált értékek és a szimulált elmozdulás külön jelölve). */
export interface UnitProfile {
  pop: number; vap: number;
  /** a nyolc népességi dimenzió (`leanDims` sorrendje) természetes egységben: arányok 0…1, `dens` fő/km², `inc` dollár; a végzettség és az összetétel a szimulált elmozdulással együtt; nincs adat: −1 */
  x: number[]; xs: ('doc' | 'est')[];
  inc: number; dens: number;
  /** a két tömb várható különbsége ma, és a szerkezeti alapérték elmozdulása a kezdőnap óta (logit, a `top[0]` javára) */
  lean: number; drift: number;
}
export function profile(w: World, u: UnitKey): UnitProfile {
  const us = usOf(w), C = ctx(us), U = unitOf(w, us, C, u), P = pack(), dims = D.leanDims(), sc = D.leanDimScale(), dx = rd('cty.dx', us.cty.dx);
  const lv = U.lv === 'us' ? 'us' : U.lv === 'sd' ? 'cty' : U.lv, i = U.lv === 'sd' ? D.schoolCol('cty')[U.i] : U.i, simPlan = U.lv === 'cd' && U.plan!.base !== 1;
  // elmozdulás: az egység megyéinek súlyozott átlaga; dokumentált érték: az egység saját profilja (szimulált körzetnél nincs, ott a tagállamé)
  let W = 0, a = 0, b = 0, m0 = 0; const one = (c: number, q: number): void => { W += q; a += q * dx[2 * c]; b += q * dx[2 * c + 1]; };
  if (U.lv === 'us' || U.lv === 'st' || U.st >= NV) { for (let c = 0; c < P.nc; c++) if (U.lv === 'us' || P.cst[c] === U.st) one(c, P.elC[c]); } else { const { f: F, q: Q } = cells(us, C, U); for (let k = 0; k < F.length; k++) one(P.fc[F[k]], (P.elF[F[k]] + 1e-6) * (Q ? Q[k] : 1)); }
  a /= W || 1; b /= W || 1;
  const row = simPlan ? U.st : i, kind: D.ProfileKind = lv === 'pl' ? 'place' : lv === 'us' || simPlan ? 'st' : (lv as D.ProfileKind), pop20 = lv === 'us' ? 0 : lv === 'pl' ? D.placeOwnPop()[i] : D.pop2020(({ st: 'st', cty: 'cty', cd: 'cd', su: 'sldu', sl: 'sldl' } as const)[lv as Lv])[i];
  const get = (key: D.ProfileKey): number => { if (lv !== 'us') return D.profile(kind, key)[row] ?? NaN; const col = D.profile('st', key), n = D.pop2020('st'); let s = 0, t = 0; for (let s0 = 0; s0 < NV; s0++) if (col[s0] === col[s0]) { s += col[s0] * n[s0]; t += n[s0]; } return s / t; };
  const x = dims.map((d, k) => { const v = get(d as D.ProfileKey); if (!(v === v)) return -1; const dz = d === 'ba' ? a : (COMP[d] ?? 0) * b; return d === 'dens' || d === 'inc' ? Math.round(v * 10) / 10 : r4(clamp01(v + dz * sc.sd[k])); });
  let pop = pop20; if (lv === 'us') { pop = 0; for (const s of us.st) pop += s.pop || 0; if (!(pop > 0)) for (const v of D.pop2020('st')) pop += v; } else if (lv === 'st' && us.st[i].pop > 0) pop = us.st[i].pop; else if (lv === 'cty' && D.countyPop2025()[i] > 0) pop = D.countyPop2025()[i] * C.g[i];
  if (U.lv === 'us') m0 = logit(D.leanNationalShare(2024)); else if (U.lv === 'st') m0 = P.m24S[i]; else if (U.st < NV) { const { f: F, q: Q } = cells(us, C, U); let s = 0, t = 0; for (let k = 0; k < F.length; k++) { const y = P.w2[F[k]] * (Q ? Q[k] : 1); s += y * expit(P.m24[F[k]]); t += y; } m0 = (t > 0 ? logit(s / t) : 0) + ext(us).sg * U.off * (U.lv === 'pl' ? 1 : 0); }
  const est = simPlan || (kind !== 'place' && lv !== 'us' && D.profileStatus(({ st: 'st', cty: 'cty', cd: 'cd', su: 'sldu', sl: 'sldl' } as const)[kind as Lv], row) !== 'doc');
  return { pop: Math.round(pop), vap: electorate(w, u), x, xs: dims.map((d) => (est || (a !== 0 && d === 'ba') || (b !== 0 && COMP[d]) ? 'est' : 'doc')), inc: x[dims.indexOf('inc')], dens: x[dims.indexOf('dens')], lean: r4(lean(w, u)), drift: U.st >= NV ? 0 : r4(U.L - ext(us).sg * m0) || 0 };
}
/** Térképréteg: a két tömb várható különbsége egy szint minden egységére (tagállamok, megyék, kongresszusi körzetek, egy tagállam törvényhozási körzetei a körzetsorrendben). Nem jár be lapokat; nem ír az állapotba. */
export function leanLayer(w: World, level: 'st' | 'cty' | 'cd' | 'su' | 'sl', st?: number): Float32Array {
  const us = usOf(w), C = ctx(us), plan = level === 'cd' ? planAt(us, w.day) : null, Y = layer(us, C, level, plan), by: StCtx[] = [], P = pack(), S = (s: number): StCtx => (by[s] ??= stCtx(us, C, s, 'pres', w.day));
  const stu = level === 'cty' ? P.cst : level === 'su' || level === 'sl' ? D.unitStates(level === 'su' ? 'sldu' : 'sldl') : null, off = level === 'cd' ? cdMap(us, C, plan!).off : null;
  let a = 0, b = Y.n; if (st !== undefined) { if (level === 'cty') [a, b] = D.leanStateCountyRange(st); else if (level === 'cd') { a = off![st]; b = off![st + 1]; } else if (level !== 'st') [a, b] = D.unitRange(level === 'su' ? 'sldu' : 'sldl', st); else { a = st; b = st + 1; } }
  const out = new Float32Array(b - a); let s = 0;
  for (let i = a; i < b; i++) { if (off) while (off[s + 1] <= i) s++; else s = stu ? stu[i] : i; const X = S(s); out[i - a] = X.t ? 2 * expit(X.t.m + X.d) - 1 : 2 * expit(C.nat + X.om * (Y.L[i] + (level === 'su' || level === 'sl' ? tilt(us, s, level, i) : 0) - C.nat) + Y.k[i] * X.d) - 1; }
  return out;
}
/** A szerkezeti alapérték környezet nélkül: a `top[0]` aránya a kétpárti szavazatból egy szint minden egységére (a kezdőnapon az adatcsomag 2024-es értéke); `NaN`, ahol nincs elnökválasztási alapérték. */
export function baseShares(w: World, level: 'st' | 'cty' | 'cd' | 'su' | 'sl'): Float64Array {
  const us = usOf(w), C = ctx(us), Y = layer(us, C, level, level === 'cd' ? planAt(us, w.day) : null); return Y.L.map((v, i) => (Y.w[i] > 0 ? expit(v) : NaN));
}
/**
 * A népességi csoportok támogatása pártonként (arány a `GROUPS` sorrendjében) – az ideológiai megoszlás megjelenítéséhez: mekkora arányt kapna a párt az egységben, ha a választóközönség egy szórással
 * eltérne az adott dimenzióban; a népszámlálási körzetek sorai az adott körzet átlagos választóira vonatkoznak. Modellbecslés.
 */
export function groupSupport(w: World, u: UnitKey, party: PartyId): number[] {
  const us = usOf(w), C = ctx(us), x = ext(us), U = unitOf(w, us, C, u), [A, B] = us.env.top, E = x.E[party], ids = [A, B, ...(party !== A && party !== B ? [party] : [])], b = baseline(w, u, ids, 'pres').s, g = ids.map((id) => (x.E[id] ? proximity(us.env.V, x.ref, x.E[id]) : null)), j = ids.indexOf(party);
  if (!E) return new Array<number>(KN).fill(0);
  const dv = U.st >= 0 ? D.leanStateDivisions()[U.st] : 0;
  return Array.from({ length: KN }, (_, k) => { const s = ids.map((_, i) => { const q = g[i]; if (!q || b[i] <= 0) return 0; const base = k < KD ? q[k] : q[k] - (dv ? q[KD - 1 + dv] : q.slice(KD).reduce((a, v) => a + v, 0) / 9); return b[i] * dexp(base); }); return r4(s[j] / s.reduce((a, v) => a + v, 0)); });
}

// ================================================================ bekötés
on('init', 'voters', init);
on('load', 'voters', (w) => { const us = usOf(w), x = us.x?.voters; if (!x && partyOf(us, us.env.top[0]) && partyOf(us, us.env.top[1])) init(w); else if (x) { x.V0 ??= us.env.V.slice(); x.pm ??= openings(w); x.sv ??= {}; } });
on('week', 'voters', week);
on('month', 'voters', month);
on('year', 'voters', year);
on('party', 'voters', parties);
on('plan', 'voters', (w) => { const us = usOf(w); if (us.x?.voters) bump(us); });

checker('voters:env', (_w, us, bad) => {
  const E = us.env, x = us.x?.voters; if (!x) return; const ids = live(us).map((p) => p.id).sort();
  if (E.V.length !== 4 * KN) bad(`az eszménypontok száma ${E.V.length}`);
  if (E.st.length !== NST || E.sl.length !== NST) bad('a tagállami eltolódás hossza hibás');
  if (keys(E.p).join() !== ids.join()) bad('a környezet pártjai nem az élő pártok: ' + keys(E.p).join());
  if (keys(E.T).join() !== ids.join()) bad('a kötődések pártjai nem az élő pártok: ' + keys(E.T).join());
  for (const id of keys(E.T)) if (E.T[id].length !== KN) bad('hibás kötődési vektor: ' + id);
  if (!(E.ap >= 0 && E.ap <= 100)) bad('a megítélés kívül esik a tartományon: ' + E.ap); if (!(E.pid > 0 && E.pid <= 1)) bad('a pártkötődés kívül esik a tartományon: ' + E.pid);
  if (E.apd.length !== 8) bad('a megítélés összetevőinek száma hibás'); if (E.h.length > CAPS.envH) bad(`a havi sor hossza ${E.h.length}`);
  if (x.nd.length > 24) bad(`${x.nd.length} lecsengő lökés`); for (const m of [x.E, x.M]) if (keys(m).join() !== ids.join()) bad('a pártok képe nem az élő pártokhoz tartozik');
});
checker('voters:columns', (_w, us, bad) => {
  if (!us.x?.voters) return; const n = pack().nc, OK = /^[A-Za-z0-9_-]*$/;
  for (const [k, s] of [['de', us.cty.de], ['ds', us.cty.ds], ['dx', us.cty.dx]] as const) if (!OK.test(s)) bad(`cty.${k}: ismeretlen jel a megyei eltolódás oszlopában`);
  if (us.cty.de.length !== 2 * n || us.cty.ds.length !== 2 * n || us.cty.dx.length !== 4 * n) bad('a megyei eltolódás oszlopainak hossza hibás');
});
