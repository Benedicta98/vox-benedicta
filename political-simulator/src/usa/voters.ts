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
/**
 * Az országos környezet (a két tömb közti log-esély): a megítélés hatása, a heti igazodás és zaj. Mérce: a képviselőházi kétpárti arány kétévenkénti változásának szórása 3,57 pont; félidőben a kormányzó párt veszít (átlag −25,6
 * hely); 1856 és 2024 között az elnökválasztások 45%-án (42-ből 19) váltott pártot az elnöki tisztség. Az elszámoltatás (`C_AP`) önmagában nem akadályozta meg, hogy egy párt évtizedekig birtokolja a hivatalt (a pártok tanulása
 * nélkül 14 százéves futásból hétben volt legalább kilenc ciklusos sorozat): a tartós egyeduralmat a vesztes párt programjának mozgása bontja meg (parties.ts: `lesson`). A félidei veszteség nem naptári szabály: a kezdeti támogatás elmúlásából, a megítélésből, a kis részvételű választások mozgósítási eltéréséből (`MOB`) és a túllövésből adódik.
 */
const C_AP = 0.0095, E_RATE = 0.045, E_NOISE = 0.008;
/**
 * Eltérő mozgósítás: az elnökválasztásnál alacsonyabb részvételű szavazásokon a kormányzó párt szavazói annál nagyobb arányban maradnak otthon, minél gyengébb az elnöki munka megítélése. `MOB`: log-esély megítélési
 * pontonként kis eltérésnél, teljes részvételi hiánynál (félidő: a hiány 0,8-szorosa számít); a két tábor a semleges megítélésnél (`AP_MID`) egyformán mozgósított, ennél jobb megítélésnél a kormányzó párt kerül előnybe. Naptári vagy
 * állandó tag nincs: a megítélés alapszintje maga a semleges érték, a félidős átlag azért marad alatta (kb. 6 ponttal), mert a kormányzat lépései lefelé húzzák:
 * a szakpolitikai túllövés (`apd[6]`) átlagosan −6,9, a kormányzás kopása −2,3, a gazdaság −0,6, a kezdeti bizalom +1,2 pont (2 mag, 22 félidő).
 * Elnökválasztási évben (közös szavazólap) a hatás nulla. Modellfeltevés (az adatcsomagban nincs megítélési és pártonkénti részvételi sor); mérce: félidőben az elnök pártja átlagosan 25,6 (szórás 20,9) képviselőházi helyet veszített, a
 * választások 90%-ában vesztett, a legnagyobb veszteség 63 hely. Mért érték (8 mag, 100-100 év, az intézményi
 * modulokkal együtt): −22,3 ± 19,4 hely, veszteség a félidők 90%-ában, a legnagyobb 75; 192 félidőből öt volt 63 helynél rosszabb.
 */
const MOB = 0.045;
/** A mozgósítási hatás csökkenő hozadéka: ennyi pontnyi eltérésnél a hatás a lineáris fele (a kiábrándult szavazók legnagyobb része már kis eltérésnél is otthon marad, az elkötelezettek rossz megítélésnél is elmennek). Modellfeltevés; mérce: a félidős veszteség dokumentált szórása 20,9, a legnagyobb 63 hely. */
const MOB_HOLD = 5;
/** A semleges elnöki megítélés: ennél sem az országos környezet, sem a mozgósítás nem kedvez egyik tábornak sem (modellfeltevés: a megítélési skála közepe). */
const AP_MID = 50;
/** A megítélés alapszintje, heti igazodása, a zaj heti szórása és tehetetlensége (modellfeltevés: az adatcsomagban nincs megítélési sor). */
const AP0 = AP_MID, AP_RATE = 0.14, AP_NOISE = 1.05, AP_KEEP = 0.965;
/**
 * Az összetevők együttes hatásának csökkenő hozadéka: `x` pont együtt x / (1 + |x| / `AP_HOLD`) ponttal mozdítja a megítélést. A hivatalt birtokló párt elkötelezett hívei rossz eredmény mellett is kitartanak, az ellenfeléi jó
 * eredmény mellett sem fordulnak: minél távolabb van a megítélés a szokásos szinttől, annál kevesebb a még mozdítható válaszadó. Modellfeltevés; mérce: a félidős képviselőházi veszteség dokumentált szórása 20,9, a legnagyobb
 * 63 hely; közismert (az adatcsomagban nincs sora), hogy a megítélés éves átlaga alig ment 25–30 pont alá.
 */
const AP_HOLD = 25;
/**
 * A megítélés összetevői az állapotból. Modellfeltevés (az adatcsomagban nincs megítélési sor); mérce: a képviselőházi kétpárti arány kétévenkénti változásának szórása 3,57 pont, és a félidős választás
 * elmozdulása az elnök pártja ellen. `gdp`, `gdp0`: pont egységnyi éves növekedésre, és a semleges növekedés; `inf`, `inf0`: pont a cél fölötti inflációra, és a még közömbös eltérés; `un`: pont a természetes fölötti
 * munkanélküliségre; `lo`, `hi`: a gazdasági összetevő határai; `sat`, `sat0`, `satMax`: a közhangulat súlya a megszokotthoz (`VotersExt.sm`) képest, a megszokott érték kezdő szintje és a hatás határa, `satHalf`: a megszokás felezési ideje években; `hon`, `honHalf`: a hivatalba lépés utáni támogatás és felezési ideje
 * (nap); `wear`, `wearMax`: a kormányzó párt kopása évente az első teljes elnöki ciklus után, és a határa.
 */
const AP = { gdp: 420, gdp0: 0.02, inf: 170, inf0: 0.01, un: 130, lo: -16, hi: 9, sat: 0.3, sat0: 48, satMax: 9, satHalf: 12, hon: 10, honHalf: 270, wear: 1.5, wearMax: 9 } as const;
/** A megítélés gyorsan múló összetevőinek felezési ideje napban: összezárás, leállás és válság, túllövés (modellfeltevés). */
const AP_HALF = [70, 90, 400] as const;
/** Harmadik pártok iránti igény: a két nagy párt átlagos hitelvesztésének és a bizalom kezdethez mért csökkenésének súlya (modellfeltevés; mérce: a nem nagypárti elnökválasztási szavazat 1976–2024 között 0,7–19,5 %). */
const DIS_W = 2.2, TRUST_W = 3, Q_RATE = 0.06, Q_NOISE = 0.045;
/** Tagállami eltolódás: havi zaj (közös körzeti és saját rész), visszatérés és az irányzat (modellfeltevés; mérce: a tagállami arány korrelációja 4, 24 és 40 év távolságban 0,94, 0,75 és 0,55, a tagállami elmozdulások szórása az országos körül két elnökválasztás között 3,13 pont). */
const ST_HALF = 14, SL_HALF = 12, ST_DIV = 0.009, ST_OWN = 0.01, SL_NOISE = 0.0085;
/**
 * A választói csoportok eszménypontjának (`env.V`) nemzedéki elmozdulása: a csoportok sajátosságai lassan halványulnak az átlagos választóhoz képest (felezési idő évben), és újak alakulnak ki (évenkénti szórás
 * tengelyenként); `V_MAX` a kezdőnapitól mért legnagyobb eltérés. Az országos átlag változatlan marad (csak a csoportok egymáshoz mért helye mozdul), így ez
 * a társadalmi bázis tartós átrendeződése, nem az egyik párt előnye. Modellfeltevés; mérce: a tagállami térkép dokumentált korrelációja 40 év távolságban 0,55, és a végzettség együtthatójának 0,18-os változása 2012 és 2016 között. Az új sajátosságok
 * szórása nagyobb a korábbi 0,004-nél: azzal (és `ST_KEPT` nélkül) a tagállami szakpolitika szórása száz év alatt a kezdeti 0,46–0,72-szeresére, a választók álláspontjáé 0,48–0,93-szorosára esett (8 mag).
 */
const V_HALF = 80, V_SD = 0.0055, V_MAX = 0.12;
/**
 * A tagállami eltolódás (`env.st`) évente ekkora része válik a megyék tartós elmozdulásává (`cty.de`): ami évekig fennáll, az nem hangulat, hanem a választók nézeteinek változása. A két tag ugyanazon a log-esély-skálán adódik
 * össze, ezért az átadás a szavazatarányt nem mozdítja, a tagállam választóinak eszménypontját viszont igen. A kezdőnapi, népességgel nem magyarázott tagállami sajátosságok (`RES_HALF`) helyére így új tagállami sajátosságok
 * lépnek (a megyék egymástól független zaja a tagállam szintjén kiátlagolódik). Csak az országos átlagtól való eltérés épül be: az országos hangulat az országos környezet dolga, és nem halmozódhat fel egyik párt javára sem. Modellfeltevés; mérce: mint a tagállami eltolódásé (korreláció 0,94, 0,75 és 0,55 4, 24 és 40 év távolságban).
 */
const ST_KEPT = 0.2;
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
const DAY_SD = 0.04, DAYST_SD = 0.03, DAYQ_SD = 0.15, COUNT_SD = 0.0005;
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
  /**
   * Tagállamonként a két nagy blokkon kívüli, országosan működő pártok közös eltérése (log) attól, ami a programjuk közelségéből következne: a 2024-es egyéb szavazatok dokumentált tagállami arányához illesztve.
   * (a hiányzó érték 0). A 2024-es választás egyedi része `RES_HALF` évnyi felezéssel elhalványul; ami marad, az a tagállam átlagos eltérése a 13 dokumentált elnökválasztáson (`settleOs`).
   */
  os?: number[];
  /** az áramlatok illesztett szintje (párt → áramlat → log) és a kezdőnapon lefedetlen választók aránya */
  cl: Record<PartyId, Record<string, number>>; fr: Record<PartyId, number>;
  /** az elnöki tisztséget folyamatosan birtokló párt és a kezdet; a kezdőnapi közbizalom és programtávolság */
  hold: { p: PartyId; d: number }; tr0: number; d0: number;
  /** a megszokott közhangulat (a motor elégedettségi mutatójának hosszú, `AP.satHalf` évnyi felezési idejű átlaga): az összetevő ehhez mérve hat a megítélésre */
  sm: number;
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

const live = (us: UsState): UsParty[] => { const o: UsParty[] = []; for (const p of us.par) if (p.end === undefined) o.push(p); return o; };
const partyOf = (us: UsState, id: PartyId): UsParty | undefined => { for (const p of us.par) if (p.id === id) return p; return undefined; };
const lives = (p: UsParty, st: number): boolean => p.end === undefined && (p.only === undefined || p.only === st);

// ---------------------------------------------------------------- tömeges exp és ln
/** A kettő hatványai −1011-től 1011-ig (pontos értékek). */
const POW2 = Float64Array.from({ length: 2023 }, (_, i) => { let p = 1; for (let j = Math.abs(i - 1011); j > 0; j--) p *= i < 1011 ? 0.5 : 2; return p; });
/**
 * A tömb első `n` elemét helyben a `dexp` értékére cseréli (core/dmath.ts). Bitre azonos vele: ugyanaz a sor ugyanabban a sorrendben, kibontva; csak a kettőhatvánnyal osztás lett (pontos) szorzás, és a kettőhatvány táblából jön.
 * Egymástól független elemeken a kibontott ciklus feleannyi idő, mint egyenként hívni.
 */
function expAll(a: Float64Array, n: number): void {
  for (let i = 0; i < n; i++) {
    let x = a[i]; if (x > 700) x = 700; if (x < -700) { a[i] = 0; continue; }
    const k = Math.round(x / LN2), r = x - k * LN2, t2 = r * r * 0.5, t3 = (t2 * r) / 3, t4 = t3 * r * 0.25, t5 = (t4 * r) / 5, t6 = (t5 * r) / 6, t7 = (t6 * r) / 7, t8 = t7 * r * 0.125, t9 = (t8 * r) / 9, t10 = (t9 * r) / 10, t11 = (t10 * r) / 11, t12 = (t11 * r) / 12, t13 = (t12 * r) / 13;
    a[i] = (1 + r + t2 + t3 + t4 + t5 + t6 + t7 + t8 + t9 + t10 + t11 + t12 + t13) * POW2[k + 1011];
  }
}
/** Újrahasznált munkatömb: csak olyan szakasz használhatja, amely közben nem hív másik felhasználót (a tartalma két hívás között nem marad meg). */
let BUF = new Float64Array(4096);
const buf = (n: number): Float64Array => (BUF.length >= n ? BUF : (BUF = new Float64Array(2 * n)));

// ---------------------------------------------------------------- képek és távolságok
const imgOf = (pos: readonly number[]): Img => [pos[0], pos[1], pos[2], pos[3], AXIS_W[0] * pos[0] * pos[0] + AXIS_W[1] * pos[1] * pos[1] + AXIS_W[2] * pos[2] * pos[2] + AXIS_W[3] * pos[3] * pos[3]];
/** A kép hasznossága egy h eszményponton (a ‖h‖² tag minden pártnál közös, ezért kimarad): 2κ·P'Ah − κ·Q. */
const util = (e: ArrayLike<number>, h: ArrayLike<number>, o = 0): number => KAPPA * (2 * (AXIS_W[0] * e[0] * h[o] + AXIS_W[1] * e[1] * h[o + 1] + AXIS_W[2] * e[2] * h[o + 2] + AXIS_W[3] * e[3] * h[o + 3]) - e[4]);
const sub = (a: Img, b: Img): Img => a.map((x, i) => x - b[i]);
const dist2 = (a: ArrayLike<number>, b: ArrayLike<number>, o = 0): number => { const p = a[0] - b[o], q = a[1] - b[o + 1], r = a[2] - b[o + 2], s = a[3] - b[o + 3]; return AXIS_W[0] * p * p + AXIS_W[1] * q * q + AXIS_W[2] * r * r + AXIS_W[3] * s * s; };
/** `util(imgOf(pos), h)` tömb foglalása nélkül. */
const utilPos = (p0: number, p1: number, p2: number, p3: number, h: ArrayLike<number>): number => KAPPA * (2 * (AXIS_W[0] * p0 * h[0] + AXIS_W[1] * p1 * h[1] + AXIS_W[2] * p2 * h[2] + AXIS_W[3] * p3 * h[3]) - (AXIS_W[0] * p0 * p0 + AXIS_W[1] * p1 * p1 + AXIS_W[2] * p2 * p2 + AXIS_W[3] * p3 * p3));
const utilAt = (p: ArrayLike<number>, h: ArrayLike<number>): number => utilPos(p[0], p[1], p[2], p[3], h);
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
interface Layer { n: number; L: Float64Array; k: Float64Array; w: Float64Array; el: Float64Array; vt: Float64Array; O: Map<PartyId, Float64Array>; /** a `baseShares` eredménye */ sh?: Float64Array }
interface Ctx {
  t0: PartyId; t1: PartyId; ea: Img; eb: Img; e0: Img; sg: number; lv: number; de: string; dx: string; pg: string; V: number[];
  /** laponként a két tömb log-esélye és aránya környezet nélkül, a kétpárti szavazat súlya; megyénként a népességnövekedés, az eszménypont a maradékkal együtt (a `w` és a `g` a `mass`, a `H` az `fr` tömbje) */
  m: Float64Array; p: Float64Array; w: Float64Array; g: Float64Array; H: Float64Array;
  /** megyénként a `top[0]` szavazata és az érzékenység súlyozott összege (a megyei és a tagállami réteghez) */
  cA: Float64Array; cS: Float64Array;
  att: Map<PartyId, Float64Array>; lay: Map<string, Layer>; cd: WeakMap<UsPlan, CdMap>; nat: number;
  mass: Mass; fr: Frame;
}
const CTX = new WeakMap<UsState, Ctx>();
/** Az elévült szerkezeti számítás lapszintű tömbjei állapotonként: a következő számítás ezekbe ír, így a havi lépés nem foglal újra több megabájtot (a rétegek saját tömbökbe összegeznek, ezért nem hivatkoznak rájuk). */
const SPARE = new WeakMap<UsState, Pick<Ctx, 'm' | 'p'>>();
const drop = (us: UsState): void => { const o = CTX.get(us); if (o) { SPARE.set(us, { m: o.m, p: o.p }); CTX.delete(us); } };
// A szerkezeti számítás bemenetei közül negyedévente csak a pártok képe változik. Ami nem ettől függ, három, a tényleges bemeneteivel érvényesített tárban marad meg két számítás között:
//  - `Mass` (a népességnövekedés oszlopa): szavazatok súlya, jogosultak, és ezek összegei a rétegek egységeiben;
//  - `Still` (a horgony és `env.V`): a megyék kezdőnapi eszménypontja, a maradék, a csoportok nézeteinek elmozdulása;
//  - `Frame` (az előző kettő és a megyei oszlopok): a megyék mai eszménypontja, a tagállamok átlaga és a megyecsoportok.
/** Egy réteg népességtől függő összegei egységenként. */
interface MassLayer { w: Float64Array; el: Float64Array; vt: Float64Array }
interface Mass { pg: string; g: Float64Array; w: Float64Array; /** a kétpárti szavazat összege a megyék és a lapok sorrendjében */ Wc: number; Wf: number; lay: Map<Lv, MassLayer>; cd: WeakMap<CdGeo, MassLayer> }
const MASS = new WeakMap<UsState, Mass>();
function massOf(us: UsState): Mass {
  const o = MASS.get(us); if (o && o.pg === us.cty.pg) return o;
  const { nc, nf, w2C, w2, fc, fs } = pack(), pg = rd('cty.pg', us.cty.pg), g = new Float64Array(nc), w = new Float64Array(nf); let Wc = 0, Wf = 0;
  for (let c = 0; c < nc; c++) { g[c] = pg[c] === 0 ? 1 : dexp(pg[c]); Wc += w2C[c] * g[c]; }
  for (let f = 0; f < nf; f++) if (fs[f] < NV) { const u = w2[f] * g[fc[f]]; w[f] = u; Wf += u; }
  const r: Mass = { pg: us.cty.pg, g, w, Wc, Wf, lay: new Map(), cd: new WeakMap() }; MASS.set(us, r); return r;
}
/**
 * A megyék eszménypontjának ritkán változó részei (`Still`): `h0` a kezdőnapi eszménypont, `res` a népességgel nem magyarázott kezdőnapi maradék (a horgony irányában), `d0` a csoportok nézeteinek elmozdulása (`moved`: van-e).
 * Bemenetük a `V0`, a `ref`, az `a0` és a `V` tömb: ezek változáskor mindig új tárgyak (ahogy a szerkezeti számítás többi bemenete), ezért az azonosságuk elég.
 */
interface Still { V0: readonly number[]; ref: readonly number[]; a0: Img; h0: Float64Array; res: Float64Array; V: readonly number[] | null; moved: boolean; d0: Float64Array }
const STILL = new WeakMap<UsState, Still>();
function still(us: UsState): Still {
  const { V0, ref, a0 } = ext(us), o = STILL.get(us); if (o && o.V0 === V0 && o.ref === ref && o.a0 === a0) return o;
  const { nc, cst, div, z, mC } = pack(), h0 = o?.h0 ?? new Float64Array(4 * nc), res = o?.res ?? new Float64Array(nc), h = [0, 0, 0, 0];
  for (let c = 0; c < nc; c++) {
    if (cst[c] >= NV) continue; const v = 4 * (KD - 1 + div[c]); for (let a = 0; a < 4; a++) h[a] = V0[v + a];
    for (let k = 0; k < KD; k++) { const q = z[c * KD + k]; for (let a = 0; a < 4; a++) h[a] += q * (V0[4 * k + a] - ref[a]); }
    for (let a = 0; a < 4; a++) h0[4 * c + a] = h[a]; res[c] = mC[c] - util(a0, h);
  }
  const r: Still = { V0, ref, a0, h0, res, V: null, moved: false, d0: o?.d0 ?? new Float64Array(4 * nc) }; STILL.set(us, r); return r;
}
/** A `still` a mai `env.V` szerinti elmozdulással. */
function stillNow(us: UsState): Still {
  const o = still(us), V = us.env.V, V0 = o.V0; if (o.V === V) return o;
  o.moved = V0 !== V && V.some((v, i) => v !== V0[i]); o.V = V;
  if (o.moved) {
    const { nc, cst, div, z } = pack(), h = [0, 0, 0, 0], D0 = o.d0;
    for (let c = 0; c < nc; c++) {
      if (cst[c] >= NV) continue; const v = 4 * (KD - 1 + div[c]); for (let a = 0; a < 4; a++) h[a] = V[v + a] - V0[v + a];
      for (let k = 0; k < KD; k++) { const q = z[c * KD + k]; for (let a = 0; a < 4; a++) h[a] += q * (V[4 * k + a] - V0[4 * k + a]); }
      for (let a = 0; a < 4; a++) D0[4 * c + a] = h[a];
    }
  } else o.d0.fill(0);
  return o;
}
/** exp(−előjel · m24) laponként, egyszer kiszámolva: a lap és a megye tagja szorzattá válik, így egy bejárás laponként egy szorzás és egy osztás. */
const FEXP = new Map<number, Float64Array>();
const faceExp = (sg: number): Float64Array => { let o = FEXP.get(sg); if (!o) FEXP.set(sg, (o = pack().m24.map((v) => dexp(-sg * v)))); return o; };
/** Az elvégzett szerkezeti számítások száma (csak a mérésekhez; nem része az állapotnak). */
export const passCount = { n: 0 };
interface Frame { s: Still; V: readonly number[]; de: string; dx: string; mass: Mass; sg: number; H: Float64Array; dh: Float64Array; deA: Float64Array; ideal: number[][] | null; grp: Omit<Groups, 'a'> | null }
const FRAME = new WeakMap<UsState, Frame>();
/** A megyék mai eszménypontja (`H`) és benne a népességi elmozdulás hatása (`dh`). A korábbi keret tömbjeibe ír: a rájuk hivatkozó szerkezeti számítás ekkor már elévült. */
function frameOf(us: UsState): Frame {
  const x = ext(us), mass = massOf(us), s = stillNow(us), V = us.env.V, o = FRAME.get(us), { sg, ref, a0 } = x;
  if (o && o.s === s && o.V === V && o.de === us.cty.de && o.dx === us.cty.dx && o.mass === mass && o.sg === sg) return o;
  const { nc, cst, w2C } = pack(), g = mass.g, de = rd('cty.de', us.cty.de), dx = rd('cty.dx', us.cty.dx);
  // a két népességi elmozdulás iránya a négy tengelyen
  const dims = D.leanDims(), vE = [0, 0, 0, 0], vC = [0, 0, 0, 0];
  for (let k = 0; k < KD; k++) for (let a = 0; a < 4; a++) { const q = V[4 * k + a] - ref[a]; if (dims[k] === 'ba') vE[a] += q; vC[a] += (COMP[dims[k]] ?? 0) * q; }
  let mE = 0, mC = 0; for (let c = 0; c < nc; c++) { const q = w2C[c] * g[c]; mE += q * dx[2 * c]; mC += q * dx[2 * c + 1]; } mE /= mass.Wc; mC /= mass.Wc;
  // a maradék iránya: a kezdőnapi programkülönbség mentén egységnyi log-esélyhez tartozó elmozdulás
  let nn = 0; for (let a = 0; a < 4; a++) nn += AXIS_W[a] * a0[a] * a0[a]; const un = 1 / (2 * KAPPA * nn);
  const { h0, res, d0 } = s, H = o?.H ?? new Float64Array(4 * nc), dh = o?.dh ?? new Float64Array(4 * nc);
  for (let c = 0; c < nc; c++) {
    const v = 4 * c; if (cst[c] >= NV) { for (let a = 0; a < 4; a++) H[v + a] = ref[a]; continue; }
    const e = dx[2 * c] - mE, q = dx[2 * c + 1] - mC, r = (res[c] + sg * de[c]) * un; for (let a = 0; a < 4; a++) { const y = e * vE[a] + q * vC[a]; dh[v + a] = y; H[v + a] = h0[v + a] + d0[v + a] + y + r * a0[a]; }
  }
  const r: Frame = { s, V, de: us.cty.de, dx: us.cty.dx, mass, sg, H, dh, deA: de, ideal: null, grp: null }; FRAME.set(us, r); return r;
}
function ctx(us: UsState): Ctx {
  const x = ext(us), T = us.env.top;
  const o = CTX.get(us);
  // a képek és a horgony tömbje változáskor mindig új tárgy, ezért az azonosságuk elég
  if (o && o.t0 === T[0] && o.t1 === T[1] && o.ea === x.E[T[0]] && o.eb === x.E[T[1]] && o.e0 === x.e0 && o.sg === x.sg && o.lv === x.lv && o.de === us.cty.de && o.dx === us.cty.dx && o.pg === us.cty.pg && o.V === us.env.V) return o;
  return pass(us, o);
}
/** A szerkezeti számítás (`o`: az elévült előző). Az érvényesség gyakori ellenőrzésétől külön függvény, hogy annak a gépi kódja kicsi maradjon. */
function pass(us: UsState, o?: Ctx): Ctx {
  passCount.n++;
  const x = ext(us), T = us.env.top;
  const { nc, nf, cst, w2C } = pack();
  if (o) drop(us);
  const old = SPARE.get(us); if (old) SPARE.delete(us);
  const fr = frameOf(us), mass = fr.mass, { g, w } = mass, { h0, d0, moved } = fr.s, { dh, deA: de } = fr, { sg, lv } = x;
  const dE = sub(x.E[T[0]], x.E[T[1]]), dD = dE.map((v, i) => r4(v - x.e0[i])), dP = dE, sh = new Float64Array(nc); let mV = 0; // mV: a csoportok nézeteinek elmozdulásából az országos átlag
  // a két kép tengelysúllyal szorozva: a `util` így megyénként négy szorzás (ugyanabban a sorrendben)
  const P0 = AXIS_W[0] * dP[0], P1 = AXIS_W[1] * dP[1], P2 = AXIS_W[2] * dP[2], P3 = AXIS_W[3] * dP[3], D0 = AXIS_W[0] * dD[0], D1 = AXIS_W[1] * dD[1], D2 = AXIS_W[2] * dD[2], D3 = AXIS_W[3] * dD[3], D4 = dD[4];
  for (let c = 0; c < nc; c++) {
    if (cst[c] >= NV) continue; const v = 4 * c, s0 = KAPPA * (2 * (P0 * d0[v] + P1 * d0[v + 1] + P2 * d0[v + 2] + P3 * d0[v + 3])); mV += w2C[c] * g[c] * s0;
    sh[c] = KAPPA * (2 * (D0 * h0[v] + D1 * h0[v + 1] + D2 * h0[v + 2] + D3 * h0[v + 3]) - D4) + KAPPA * (2 * (P0 * dh[v] + P1 * dh[v + 1] + P2 * dh[v + 2] + P3 * dh[v + 3])) + s0 + de[c] + lv;
  }
  if (moved) { mV /= mass.Wc; for (let c = 0; c < nc; c++) if (cst[c] < NV) sh[c] -= mV; }
  const m = old?.m ?? new Float64Array(nf), p = old?.p ?? new Float64Array(nf), ef = faceExp(sg), es = buf(nc), cA = new Float64Array(nc), cS = new Float64Array(nc);
  for (let c = 0; c < nc; c++) es[c] = -sh[c]; expAll(es, nc);
  const A = passFaces(ef, es, w, sg, sh, m, p, cA, cS);
  const r: Ctx = { t0: T[0], t1: T[1], ea: x.E[T[0]], eb: x.E[T[1]], e0: x.e0, sg: x.sg, lv: x.lv, de: us.cty.de, dx: us.cty.dx, pg: us.cty.pg, V: us.env.V, m, p, w, g, H: fr.H, cA, cS, att: new Map(), lay: new Map(), cd: new WeakMap(), nat: logit(A / mass.Wf), mass, fr };
  CTX.set(us, r); return r;
}
/** A `pass` lapokat bejáró ciklusa (külön függvény: a ritkán futó, hosszú ciklus így önmagában, újrafordítás nélkül gyorsul): laponként az `m` és a `p`, megyénként a `cA` és a `cS`; visszaadja a `top[0]` szavazatainak összegét. */
function passFaces(ef: Float64Array, es: Float64Array, w: Float64Array, sg: number, sh: Float64Array, m: Float64Array, p: Float64Array, cA: Float64Array, cS: Float64Array): number {
  const { nf, m24, fc, fs } = pack(); let A = 0;
  for (let f = 0; f < nf; f++) { if (fs[f] >= NV) { p[f] = 0.5; continue; } const c = fc[f], q = 1 / (1 + ef[f] * es[c]), x1 = w[f] * q; m[f] = sg * m24[f] + sh[c]; p[f] = q; A += x1; cA[c] += x1; cS[c] += x1 * (1 - q); }
  return A;
}
/** Egy harmadik párt vonzereje megyénként a két nagy tömb átlagához képest (a tagállami tag nélkül); egy tagállamban működő pártnál csak ott. */
function attraction(us: UsState, C: Ctx, id: PartyId): Float64Array {
  let o = C.att.get(id); if (!o) C.att.set(id, (o = attract(us, C, id))); return o;
}
function attract(us: UsState, C: Ctx, id: PartyId): Float64Array {
  const x = ext(us), T = us.env.top, E = x.E[id], { nc, cst } = pack(), out = new Float64Array(nc).fill(1); if (!E) return out;
  const a = x.E[T[0]], b = x.E[T[1]], d = E.map((v, i) => v - (a[i] + b[i]) / 2), only = partyOf(us, id)?.only, [c0, c1] = only === undefined ? [0, nc] : D.leanStateCountyRange(only);
  const n = c1 - c0, y = buf(n), H = C.H, d1 = AXIS_W[0] * d[0], d2 = AXIS_W[1] * d[1], d3 = AXIS_W[2] * d[2], d4 = AXIS_W[3] * d[3], dq = d[4];
  for (let i = 0; i < n; i++) { const o = 4 * (c0 + i); y[i] = clamp(KAPPA * (2 * (d1 * H[o] + d2 * H[o + 1] + d3 * H[o + 2] + d4 * H[o + 3]) - dq), -4, 4); } // a `util` kibontva
  expAll(y, n); for (let i = 0; i < n; i++) if (cst[c0 + i] < NV) out[c0 + i] = y[i]; return out;
}

// ---------------------------------------------------------------- kongresszusi körzetek a hatályos beosztásból
interface CdGeo { off: Int32Array; n: number; u1: Int32Array; u2: Int32Array; f2: Float32Array; faces: Map<number, [Int32Array, Float64Array]>; two: boolean; of?: string; o2?: string; fr?: string }
interface CdMap extends CdGeo { lay?: Layer; geo: CdGeo }
/** A beosztás lap–körzet megfeleltetése a szerkezeti számítástól független, ezért a beosztás tárgyához kötve marad meg; a szerkezeti számítás csak a rétegét (`lay`) köti hozzá. */
const GEO = new WeakMap<UsPlan, CdGeo>();
function cdMap(us: UsState, C: Ctx, plan: UsPlan): CdMap {
  const o = C.cd.get(plan); if (o && o.of === plan.of && o.o2 === plan.o2 && o.fr === plan.fr) return o;
  const geo = cdGeo(us, plan), r: CdMap = { ...geo, geo }; C.cd.set(plan, r); return r;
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
  const { u, n, M } = unitOfFace(us, C, lv, plan), { w: W, el, vt } = massLayer(C, lv, u, n, M), A = lv === 'cty' ? C.cA : new Float64Array(n), S = lv === 'cty' ? C.cS : new Float64Array(n), L = new Float64Array(n), k = new Float64Array(n).fill(1), { nf, fs } = P, { w, p } = C;
  if (M) {
    const { u2, f2 } = M; for (let f = 0; f < nf; f++) {
      const i = u[f]; if (!(i >= 0 && i < n) || fs[f] >= NV) continue; const y = p[f], j = u2[f];
      if (j >= 0) { const x1 = w[f] * (1 - f2[f]) * y, x2 = w[f] * f2[f] * y; A[i] += x1; S[i] += x1 * (1 - y); A[j] += x2; S[j] += x2 * (1 - y); } else { const x = w[f] * y; A[i] += x; S[i] += x * (1 - y); }
    }
  } else if (lv !== 'cty') for (let f = 0; f < nf; f++) { const i = u[f]; if (!(i >= 0 && i < n) || fs[f] >= NV) continue; const y = p[f], x = w[f] * y; A[i] += x; S[i] += x * (1 - y); }
  odds(A, W, S, L, k, n);
  if (lv === 'cty') for (let c = 0; c < n; c++) if (!(W[c] > 0)) L[c] = P.cst[c] < NV ? C.m[P.cStart[c]] ?? 0 : 0;
  o = { n, L, k, w: W, el, vt, O: new Map() }; if (M) M.lay = o; else C.lay.set(lv, o); return o;
}
/** Az egységek log-esélye és kilengési érzékenysége az összegekből. */
function odds(A: Float64Array, W: Float64Array, S: Float64Array, L: Float64Array, k: Float64Array, n: number): void {
  for (let i = 0; i < n; i++) if (W[i] > 0) { const q = clamp(A[i] / W[i], 1e-6, 1 - 1e-6); L[i] = dlog(q / (1 - q)); k[i] = S[i] / W[i] / (q * (1 - q)); }
}
/** Egy réteg népességtől függő összegei; a pártok képétől nem függnek, ezért a `Mass` élettartamára megmaradnak. */
function massLayer(C: Ctx, lv: Lv, u: ArrayLike<number>, n: number, M?: CdMap): MassLayer {
  const o = M ? C.mass.cd.get(M.geo) : C.mass.lay.get(lv); if (o) return o;
  const { nf, nc, fc, fs, elF, elC, o24 } = pack(), { w, g } = C, W = new Float64Array(n), el = new Float64Array(n), vt = new Float64Array(n);
  const add = (i: number, f: number, q: number): void => { const c = fc[f], x = w[f] * q; W[i] += x; el[i] += elF[f] * g[c] * q; vt[i] += x * (1 + o24[c]); };
  for (let f = 0; f < nf; f++) { const i = u[f]; if (!(i >= 0 && i < n)) continue; if (fs[f] >= NV) el[i] += elF[f] * g[fc[f]]; else if (M && M.u2[f] >= 0) { add(i, f, 1 - M.f2[f]); add(M.u2[f], f, M.f2[f]); } else add(i, f, 1); }
  if (lv === 'cty') for (let c = 0; c < nc; c++) if (!(W[c] > 0)) el[c] = elC[c] * g[c];
  const r: MassLayer = { w: W, el, vt }; if (M) C.mass.cd.set(M.geo, r); else C.mass.lay.set(lv, r); return r;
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
  const { nc, cst, cStart, elC } = pack(), n = NST, A = new Float64Array(n), S = new Float64Array(n), L = new Float64Array(n), k = new Float64Array(n).fill(1); let o = C.mass.lay.get('st');
  if (!o) {
    const W = new Float64Array(n), el = new Float64Array(n), vt = new Float64Array(n);
    for (let c = 0; c < nc; c++) { const s = cst[c]; if (s >= NV) { el[s] += elC[c] * C.g[c]; continue; } if (cStart[c + 1] === cStart[c]) continue; W[s] += Y.w[c]; el[s] += Y.el[c]; vt[s] += Y.vt[c]; }
    C.mass.lay.set('st', (o = { w: W, el, vt }));
  }
  const { cA: YA, cS: YS } = C; for (let c = 0; c < nc; c++) { const s = cst[c]; if (s >= NV || cStart[c + 1] === cStart[c]) continue; A[s] += YA[c]; S[s] += YS[c]; }
  odds(A, o.w, S, L, k, n); return { n, L, k, w: o.w, el: o.el, vt: o.vt, O: new Map() };
}
/** A harmadik párt átlagos vonzereje egy réteg egységeiben. */
function layerO(us: UsState, C: Ctx, lv: Lv, plan: UsPlan | null, id: PartyId): Float64Array {
  const Y = layer(us, C, lv, plan), o = Y.O.get(id); if (o) return o;
  const a = attraction(us, C, id); if (lv === 'cty') { Y.O.set(id, a); return a; }
  if (lv === 'cd' && plan!.base === 2) { const M = cdMap(us, C, plan!), S = layerO(us, C, 'st', null, id), z = new Float64Array(M.n); for (let s = 0; s < NST; s++) z.fill(S[s], M.off[s], M.off[s + 1]); Y.O.set(id, z); return z; }
  const P = pack(), { u, n, M } = unitOfFace(us, C, lv, plan), out = new Float64Array(n);
  if (lv === 'st') { const w = layer(us, C, 'cty').w; for (let c = 0; c < P.nc; c++) if (P.cst[c] < NV) out[P.cst[c]] += w[c] * a[c]; }
  else { const { nf, fc, fs } = P, w = C.w, u2 = M?.u2, f2 = M?.f2; for (let f = 0; f < nf; f++) { const i = u[f]; if (fs[f] >= NV || !(i >= 0 && i < n)) continue; const x = w[f] * a[fc[f]]; if (u2 && u2[f] >= 0) { out[i] += x * (1 - f2![f]); out[u2[f]] += x * f2![f]; } else out[i] += x; } }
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
/** Az `os` eltérés hatóköre: a kezdőnap dokumentált, országosan működő kis pártjai, amelyekhez illesztettük (új párt, kiváló áramlat vagy lecsúszott nagy párt tagállami ereje a saját programjából és szervezetéből következik). */
const fitted = (us: UsState, p: UsParty): boolean => p.real === 1 && p.only === undefined && p.code !== 'D' && p.code !== 'R' && !us.env.top.includes(p.id);
/** A harmadik párt tagállami szintje: szervezettség, szokáshiány (az életkorral fogy; kiválásnál fele örökölt), a kezdőnapi illesztés és a kereslet. −∞ helyett −99, ha a párt a tagállamban nem működik. */
function level(us: UsState, p: UsParty, st: number, day: number): number {
  if (!lives(p, st)) return -99;
  const x = ext(us), s = us.st[st]?.org[p.id]?.s ?? p.org, hab = p.real === 1 ? 0 : (p.from ? 1 - AQ_INHERIT : 1) * dexp((-LN2 * Math.max(0, day - p.since)) / (365.25 * AQ_HALF));
  const op = x.op?.[st] ?? 0; return AQ0 + AQ_ORG * dlog(clamp(s, 0.01, 1)) - AQ_HABIT * hab * (1 - clamp01(op)) + AQ_OPEN * op - 1.2 * p.dis + (x.c[p.id] ?? 0) + (fitted(us, p) ? x.os?.[st] ?? 0 : 0) + (us.env.p[p.id] ?? 0);
}
/** Elnökválasztáson 1, másutt a pártkötődés függvénye. */
export function partyWeight(us: UsState, kind: VoteKind): number { return kind === 'pres' ? 1 : OM0 + OM1 * us.env.pid; }
/** A tagállami pártszervezet iránya: az áramlatok tagállami összetételével súlyozott átlag. */
function posIn(us: UsState, p: UsParty, st: number): readonly number[] {
  const c = us.st[st]?.org[p.id]?.c; if (!c) return p.pos;
  const cur = p.cur; let s = 0, a0 = 0, a1 = 0, a2 = 0, a3 = 0; for (let i = 0; i < cur.length; i++) { const q = cur[i]; if (q.end !== undefined) continue; const v = c[i] ?? 0, x = q.pos; s += v; a0 += v * x[0]; a1 += v * x[1]; a2 += v * x[2]; a3 += v * x[3]; }
  return s > 0.01 ? [a0 / s, a1 / s, a2 / s, a3 / s] : p.pos;
}
/** A tagállam minden versenyére közös mennyiségek: a két tömb eltolása, a harmadik pártok szintje, az eszménypont. */
interface StCtx { st: number; om: number; d: number; q: { p: UsParty; f: number }[]; t: Terr | null; H: number[] }
function idealOf(C: Ctx, st: number): number[] {
  const P = pack(), o = [0, 0, 0, 0]; let W = 0; const [a, b] = D.leanStateCountyRange(st);
  for (let c = a; c < b; c++) { const q = P.w2C[c] * C.g[c]; W += q; for (let i = 0; i < 4; i++) o[i] += q * C.H[4 * c + i]; }
  return W > 0 ? o.map((v) => v / W) : [C.H[4 * a], C.H[4 * a + 1], C.H[4 * a + 2], C.H[4 * a + 3]];
}
const ideals = (C: Ctx): number[][] => (C.fr.ideal ??= Array.from({ length: NST }, (_, s) => idealOf(C, s)));
/** Egy tagállam (vagy egység) választóinak eszménypontja a négy tengelyen (0…1); egy szakpolitikai területre a `DOMAIN_AXES` súlyaival vetíthető. Ugyanaz az érték, amellyel a versenyek és a népszavazási kérdések számolnak; nem módosítandó. */
export function stateIdeal(us: UsState, st: number): readonly number[] { return ideals(ctx(us))[st]; }
/** A `day` napon vagy utána következő páros évi választás éve; a legutóbb kért nap megmarad (a naptár tiszta függvénye). */
function nextEven(day: number): number { if (day !== EVEN.d) { const y0 = yearOf(day), y = y0 + (day > electionDay(y0) ? 1 : 0); EVEN.y = y + (y % 2); EVEN.d = day; } return EVEN.y; }
const EVEN = { d: NaN, y: 0 };
/** Az elnök pártjának mozgósítási hátránya a megadott fajtájú, `day` napján tartott (várakozásnál: a soron következő) szavazáson, log-esély a `top[0]` javára. */
function mobil(w: World, us: UsState, kind: VoteKind, day: number): number {
  if (kind === 'pres' || kind === 'prim') return 0; const p = us.fed.pres.p, side = p === us.env.top[0] ? 1 : p === us.env.top[1] ? -1 : 0; if (!side) return 0;
  if (kind === 'mid') { const e = nextEven(day), t = termYears(w, 'P'); if (t > 0 && (((e - 2028) % t) + t) % t === 0) return 0; } // a közös szavazólapú (elnökválasztási) év
  const g = us.env.ap - AP_MID; return side * MOB * Math.min(1, -TO_KIND[kind]) * (g / (1 + Math.abs(g) / MOB_HOLD));
}
/** `shock`: a napi kilengés pártonként (várakozásnál nincs). `all` nélkül (a hívó csak a két nagy tömb állását kéri) a `q` csak azokat a kis pártokat tartalmazza, amelyek a pár egymás közti arányát is módosítják. */
function stCtx(us: UsState, C: Ctx, st: number, kind: VoteKind, day: number, shock?: Readonly<Record<PartyId, number>>, own = 0, mob = 0, all = true): StCtx {
  const x = ext(us), [A, B] = us.env.top, H = ideals(C)[st], pa = partyOf(us, A)!, pb = partyOf(us, B)!, om = partyWeight(us, kind), t = st >= NV ? terr(us, st) : null;
  let d = (us.env.p[A] ?? 0) - (us.env.p[B] ?? 0) + (us.env.st[st] ?? 0) + own + mob + (shock ? shock[A] - shock[B] : 0);
  if (t) d *= TERR_ENV;
  else if (kind !== 'pres') d += POS_W * (utilAt(posIn(us, pa, st), H) - utilAt(pa.pos, H) - utilAt(posIn(us, pb, st), H) + utilAt(pb.pos, H));
  const q: StCtx['q'] = []; let fresh = false;
  for (const p of us.par) {
    if (p.id === A || p.id === B || !lives(p, st)) continue;
    if (t) { if (t.O[p.id]) q.push({ p, f: 1 }); continue; }
    if (p.real === 0 && x.E[p.id]) fresh = true; else if (!all) continue;
    q.push({ p, f: dexp(level(us, p, st, day) + (shock ? shock[p.id] ?? 0 : 0)) });
  }
  // az új pártok a közelebbi nagy pártból vesznek el többet: a pár egymás közti aránya ennyivel tolódik (a dokumentált pártok hatása benne van az alapértékben)
  if (fresh) {
    const Y = layer(us, C, 'st'), P0 = expit(C.nat + om * (Y.L[st] - C.nat) + Y.k[st] * d); let tot = 0, dr = 0;
    for (const o of q) { if (o.p.real !== 0 || !x.E[o.p.id]) continue; const v = o.f * layerO(us, C, 'st', null, o.p.id)[st], ea = dexp(-DRAW * gap(o.p.pos, pa.pos)), eb = dexp(-DRAW * gap(o.p.pos, pb.pos)); tot += v; dr += (v * (ea - eb)) / (P0 * ea + (1 - P0) * eb); }
    if (tot > 0) d -= (dlog(1 + tot) * dr) / tot;
  }
  return { st, om, d, q, t, H };
}

// ================================================================ egységek
/** `part`: határok nélküli (korabeli) körzetnél a tagállam szavazatainak ráeső része; a számítás ilyenkor a tagállam lapjait járja be `off` eltolással. */
interface Unit { lv: 'us' | Lv | 'pl' | 'sd'; st: number; i: number; L: number; k: number; w: number; el: number; vt: number; off: number; plan: UsPlan | null; part?: number }
/** Egy kamara helyeinek körzete: nem negatív = a közös körzetsorrend sora; −1 = az egész tagállam; −2 − c = a c. megye (több megyei körzetet átfogó „lebegő” hely). */
const SEATS: Int32Array[] = [];
function seatMap(st: number, k: 'U' | 'L'): Int32Array {
  const key = 2 * st + (k === 'U' ? 0 : 1), o = SEATS[key]; if (o) return o;
  const row = D.stateChamberRow(st, k); let out = new Int32Array(0);
  if (row >= 0) { const xd = D.extraDistricts(); out = Int32Array.from(D.legSeats(row), (s) => (s.district >= 0 ? s.district : s.extra >= 0 && xd[s.extra].county >= 0 ? -2 - xd[s.extra].county : -1)); }
  return (SEATS[key] = out);
}
let PL_OFF: Float64Array | null = null;
/** A település becsült eltérése a megyéjétől (logit; 0, ahol nincs becslés). */
function placeOff(i: number): number {
  if (!PL_OFF) { const pl = D.placeLean().logit, c = D.placeCol('cty'), L = D.leanCountyLogit(); PL_OFF = pl.map((v, k) => { const q = v - L[c[k]]; return q === q ? q : 0; }); }
  return PL_OFF[i] ?? 0;
}
/** Az egységkulcs értelmezve: a fajta, a tagállam, a sorszám (`cd`, `cd0`: a körzet száma). Törvényhozási helynél már a hely körzete áll itt (egész tagállamos helynél `st`, megyeinél `cty`). Csak a kulcstól és az adatcsomagtól függ. */
interface Loc { t: 'us' | 'st' | 'cty' | 'pl' | 'sd' | 'cd' | 'cd0' | 'su' | 'sl'; st: number; i: number }
/** A tagállamok sorszáma a kétbetűs jelből (26 · első betű + második). */
const ST2 = new Int8Array(676).fill(-1); USPS.forEach((c, i) => { ST2[26 * (c.charCodeAt(0) - 65) + c.charCodeAt(1) - 65] = i; });
/** Tizedes szám a szöveg `at` helyétől a végéig; −1, ha nem csak számjegyekből áll. */
function digits(s: string, at: number): number { const n = s.length; if (n <= at || n > at + 8) return -1; let v = 0; for (let i = at; i < n; i++) { const q = s.charCodeAt(i) - 48; if (!(q >= 0 && q <= 9)) return -1; v = 10 * v + q; } return v; }
/** A szokásos alakú kulcsok betűnkénti olvasása a szöveg felbontása nélkül; minden más alak (és minden hibás kulcs) a teljes értelmezéshez kerül. A visszaadott tárgy közös, a következő hívásig érvényes. */
const LOC: Loc = { t: 'us', st: -1, i: 0 };
function locOf(key: UnitKey): Loc {
  const at = key.indexOf(':'), a = key.charCodeAt(0), b = key.charCodeAt(1), c = key.charCodeAt(2), o = LOC;
  if (at === 2 || at === 3) {
    const t: Loc['t'] = at === 3 ? (a === 99 && b === 116 && c === 121 ? 'cty' : a === 99 && b === 100 && c === 48 ? 'cd0' : 'us') : a === 115 ? (b === 116 ? 'st' : b === 117 ? 'su' : b === 108 ? 'sl' : b === 100 ? 'sd' : 'us') : a === 112 && b === 108 ? 'pl' : a === 99 && b === 100 ? 'cd' : 'us';
    if (t === 'st' || t === 'cty' || t === 'pl' || t === 'sd') { const i = digits(key, at + 1), s = i < 0 ? -1 : place(t, i); if (s >= 0) { o.t = t; o.st = s; o.i = i; return o; } }
    else if (t !== 'us' && key.charCodeAt(at + 3) === 45) {
      const p = key.charCodeAt(at + 1) - 65, q = key.charCodeAt(at + 2) - 65, s = p >= 0 && p < 26 && q >= 0 && q < 26 ? ST2[26 * p + q] : -1, n = digits(key, at + 4);
      if (s >= 0 && n >= 0) { o.t = t; o.st = s; o.i = n; return seat(o); }
    }
  }
  return locSlow(key);
}
/** Az egység tagállama a sorszámából; −1, ha nincs ilyen egység. */
function place(t: 'st' | 'cty' | 'pl' | 'sd', i: number): number {
  const { nc, cst } = pack(); if (t === 'st') return i < NST ? i : -1; if (t === 'cty') return i < nc ? cst[i] : -1;
  const c = (t === 'pl' ? D.placeCol('cty') : D.schoolCol('cty'))[i]; return c >= 0 ? cst[c] : -1;
}
/** Területen minden körzet és hely az egész terület; törvényhozási helynél a sorszámból a hely körzete lesz. */
function seat(o: Loc): Loc {
  const s = o.st; if (s >= NV) { o.t = 'st'; o.i = s; return o; } if (o.t !== 'su' && o.t !== 'sl') return o;
  const d = seatMap(s, o.t === 'su' ? 'U' : 'L')[o.i] ?? -1; if (d === -1) { o.t = 'st'; o.i = s; } else if (d < -1) { o.t = 'cty'; o.i = -2 - d; } else o.i = d; return o;
}
function locSlow(key: UnitKey): Loc {
  const c = key.indexOf(':'), k = key.slice(0, c), r = key.slice(c + 1), bad = (): never => { throw new Error('ismeretlen területi egység: ' + key); };
  if (k === 'st' || k === 'cty' || k === 'pl' || k === 'sd') { const i = Number(r), s = i >= 0 ? place(k, i) : -1; return s >= 0 ? { t: k, st: s, i } : bad(); }
  const j = r.indexOf('-'), s = stOf(r.slice(0, j)), n = Number(r.slice(j + 1)); if (j < 0 || s < 0 || !(n >= 0)) bad();
  return k === 'cd' || k === 'cd0' || k === 'su' || k === 'sl' ? seat({ t: k, st: s, i: n }) : bad();
}
/** A település népességének aránya a megyéjéből (az adatcsomagból). */
let PL_Q: Float64Array | null = null;
const placePart = (i: number): number => { if (!PL_Q) { const own = D.placeOwnPop(), cty = D.placeCol('cty'), p25 = D.countyPop2025(), p20 = D.pop2020('cty'); PL_Q = Float64Array.from({ length: cty.length }, (_, k) => Math.min(1, own[k] / Math.max(1, p25[cty[k]] || p20[cty[k]]))); } return PL_Q[i]; };
function unitAt(us: UsState, C: Ctx, lv: Lv, i: number, st: number, plan: UsPlan | null = null): Unit { const Y = layer(us, C, lv, plan); return { lv, st, i, L: Y.L[i], k: Y.k[i], w: Y.w[i], el: Y.el[i], vt: Y.vt[i], off: 0, plan, part: undefined }; }
function unitOf(w: World, us: UsState, C: Ctx, key: UnitKey): Unit {
  if (key === 'us') return { lv: 'us', st: -1, i: 0, L: C.nat, k: 1, w: 0, el: 0, vt: 0, off: 0, plan: null, part: undefined };
  const o = locOf(key), s = o.st, i0 = o.i; // az `o` közös tárgy: a mezőit további hívás előtt kell kiolvasni
  switch (o.t) {
    case 'st': case 'cty': return unitAt(us, C, o.t, i0, s);
    case 'su': case 'sl': { const lv = o.t, u = unitAt(us, C, lv, i0, s); u.off = tilt(us, s, lv, i0); u.L += u.off; return u; }
    case 'pl': { const cc = D.placeCol('cty')[i0], u = unitAt(us, C, 'cty', cc, s), q = placePart(i0); u.off = us.env.top.length ? ext(us).sg * placeOff(i0) : 0; u.lv = 'pl'; u.i = i0; u.L += u.off; u.w *= q; u.el *= q; u.vt *= q; return u; }
    case 'sd': { const u = unitAt(us, C, 'cty', D.schoolCol('cty')[i0], s); u.lv = 'sd'; u.i = i0; return u; }
    default: {
      const pl = o.t === 'cd0' ? us.geo.cd : planAt(us, w.day), M = cdMap(us, C, pl), i = M.off[s] + i0 - 1; if (M.off[s + 1] === M.off[s]) return unitAt(us, C, 'st', s, s); if (i0 < 1 || i >= M.off[s + 1]) throw new Error('ismeretlen területi egység: ' + key);
      const u = unitAt(us, C, 'cd', i, s, pl); if (pl.base === 2) { u.off = districtOff(pl, i); u.part = 1 / (M.off[s + 1] - M.off[s]); } return u;
    }
  }
}
/** A tagállami körzet szimulált újrarajzolásából eredő eltolás (`UsChamber.ln`). */
function tilt(us: UsState, st: number, lv: 'su' | 'sl', d: number): number {
  let ln: string | undefined; for (const c of us.st[st].leg) if (c.k === (lv === 'su' ? 'U' : 'L')) { ln = c.ln; break; } if (!ln) return 0;
  const F = (lv === 'su' ? (SU0 ??= firsts('sldu')) : (SL0 ??= firsts('sldl'))), j = d - F[st]; return j < ln.length ? TILT[ln.charCodeAt(j) & 127] : 0;
}
/** A `ch.ln` oszlop jeleinek értéke a jel kódja szerint (a nulla körüli lépcső és a „nincs adat” nulla). */
const TILT = Float64Array.from({ length: 128 }, (_, i) => { const v = getQ('ch.ln', String.fromCharCode(i), 0); return v === v && Math.abs(v) > 0.011 ? v : 0; });
/** A tagállamok első körzetének sorszáma a körzetsorrendben (az adatcsomagból). */
const firsts = (lv: 'sldu' | 'sldl'): Int32Array => Int32Array.from({ length: NST }, (_, s) => D.unitRange(lv, s)[0]);
let SU0: Int32Array | null = null, SL0: Int32Array | null = null;
/** A két tömb várható log-esélye az egységben (a harmadik pártok nélkül). */
const expected = (C: Ctx, u: Unit, S: StCtx): number => (S.t ? S.t.m + S.d : C.nat + S.om * (u.L - C.nat) + u.k * S.d);
/** A kért (`ids`) harmadik pártok súlya az egységben a két nagy tömb együtteséhez képest; a többié 0, azt a hívó nem olvassa. */
function othersOf(us: UsState, C: Ctx, u: Unit, S: StCtx, ids: readonly PartyId[]): number[] {
  const lv: Lv = u.lv === 'pl' || u.lv === 'sd' ? 'cty' : u.lv === 'us' ? 'st' : u.lv, i = u.lv === 'pl' ? D.placeCol('cty')[u.i] : u.lv === 'sd' ? D.schoolCol('cty')[u.i] : u.i;
  const r = new Array<number>(S.q.length); for (let j = 0; j < r.length; j++) { const o = S.q[j]; r[j] = !ids.includes(o.p.id) ? 0 : S.t ? S.t.O[o.p.id] : o.f * layerO(us, C, lv, u.plan, o.p.id)[i]; } return r;
}

// ================================================================ részvétel
const closeness = (m: number): number => clamp01(1 - Math.abs(2 * expit(m) - 1) / 0.12);
const TO_KEYS = keys(TO_RULES);
/** A szabályváltozások hatása a részvételre a kezdőnaphoz képest. */
function ruleTurnout(us: UsState, st: number): number {
  const ru = us.st[st]?.ru; if (!ru) return 0; let s = 0;
  for (const k of TO_KEYS) if (ru[k] !== undefined) s += (TO_RULES[k][String(ru[k])] ?? 0) - (TO_RULES[k][String(D.stRuleAt(st, k as D.StRuleKey, us.d0).v)] ?? 0);
  return s;
}
/** A tagállam részvételi eltolása (log-esély) a dokumentált 2024-es megyei részvételhez képest. `m`: a verseny várható log-esélye. */
function toShift(us: UsState, st: number, kind: VoteKind, m: number): number {
  CLOSE0 ??= Float64Array.from({ length: NST }, (_, s) => closeness(s < NV ? pack().m24S[s] : 0));
  return TO_KIND[kind] + us.env.to + ruleTurnout(us, st) + TO_CLOSE * (closeness(m) - CLOSE0[st]);
}
/** A tagállamok 2024-es versenyének szorossága (az adatcsomagból). */
let CLOSE0: Float64Array | null = null;
const rate = (t24: number, d: number): number => (d === 0 ? t24 : Math.min(0.98, expit(logit(t24) + d)));
/** A megyék 2024-es részvételének log-esélye (az adatcsomagból), és a `rate(P.t24[c], d)` ezzel. */
let LT24: Float64Array | null = null;
const countyRate = (c: number, d: number): number => { const P = pack(); if (d === 0) return P.t24[c]; LT24 ??= P.t24.map(logit); return Math.min(0.98, expit(LT24[c] + d)); };

// ================================================================ várakozások (lapok bejárása nélkül)
/** Várakozás névtelen (átlagos) jelöltekkel: arányok a megadott pártok sorrendjében (összegük 1), kilengési érzékenység, várható részvétel (a választókorú népesség aránya). */
export interface Baseline { s: number[]; k: number; to: number }
/**
 * Az arányok a stratégiai átpártolás előtti állást adják (az átpártolás a versenytől és a rendszertől függ: `desert`). `''`: névtelen független jelölt.
 * `kind` nélkül félidős jellegű (nem elnöki) választásra vonatkozik. Gyors: nem jár be lapokat.
 */
export function baseline(w: World, u: UnitKey, parties: readonly PartyId[], kind: VoteKind = 'mid'): Baseline { return expect(w, u, parties, kind, true); }
/** A `baseline` arányai egy területi egységben, a részvétel kiszámítása nélkül (a versenyek megnyitásához és a tömeges döntésekhez). */
export function baseShare(w: World, u: UnitKey, parties: readonly PartyId[], kind: VoteKind = 'mid'): number[] { return expect(w, u, parties, kind, u === 'us').s; }
/** `turn` nélkül a `to` értéke 0 (országos egységnél a részvétel a súlyozáshoz mindig kell). */
function expect(w: World, u: UnitKey, parties: readonly PartyId[], kind: VoteKind, turn: boolean): Baseline {
  const us = usOf(w), C = ctx(us), U = unitOf(w, us, C, u), [A, B] = us.env.top, np = parties.length;
  let more = false; for (const id of parties) if (id !== A && id !== B && id !== '') more = true; // harmadik párt nélkül a kis pártok helyi vonzereje nem kell
  // `s`: az utoljára számolt egység arányai (a hívás saját tömbje); `P1`: a két tömb közti arány, `TO`: a részvétel
  const mob = mobil(w, us, kind, w.day), s = new Array<number>(np); let P1 = 0, TO = 0;
  const one = (x: Unit): void => {
    const S = stCtx(us, C, x.st, kind, w.day, undefined, 0, mob, more), m = expected(C, x, S), p = expit(m), o = more ? othersOf(us, C, x, S, parties) : null; let t = 0; P1 = p;
    for (let i = 0; i < np; i++) { const id = parties[i]; let v = 0; if (id === A) v = p; else if (id === B) v = 1 - p; else if (id === '') v = IND_BASE; else if (o) for (let j = 0; j < o.length; j++) if (S.q[j].p.id === id) { v = o[j]; break; } s[i] = v; t += v; }
    if (!(t > 0)) { for (let i = 0; i < np; i++) s[i] = 1 / np; TO = 0; return; }
    for (let i = 0; i < np; i++) s[i] /= t; if (turn) TO = rate(x.vt > 0 && x.el > 0 ? Math.min(0.98, x.vt / x.el) : TERR_TO, toShift(us, x.st, kind, m));
  };
  if (U.lv !== 'us') { one(U); return { s, k: U.k, to: TO }; }
  const sum = new Array<number>(np).fill(0), Y = layer(us, C, 'st'); let N = 0, E = 0, S2 = 0, PA = 0;
  for (let i = 0; i < NV; i++) { one(unitAt(us, C, 'st', i, i)); const n = TO * Y.el[i]; N += n; E += Y.el[i]; PA += n * P1; S2 += n * Y.k[i] * P1 * (1 - P1); for (let j = 0; j < np; j++) sum[j] += n * s[j]; }
  const P = PA / N; for (let j = 0; j < np; j++) sum[j] /= N; return { s: sum, k: S2 / N / (P * (1 - P)), to: N / E };
}
/** A névtelen független jelölt alapszintje a két nagy tömb együtteséhez képest. */
const IND_BASE = dexp(IND0);
/** A két országos tömb várható különbsége az egységben névtelen jelöltekkel (arány a kétpárti szavazatból, a `top[0]` javára pozitív; elnökválasztás jellegű szavazás a mai környezetben). Gyors: nem jár be lapokat. */
export function lean(w: World, u: UnitKey): number {
  const us = usOf(w), C = ctx(us), U = unitOf(w, us, C, u);
  if (U.lv === 'us') { const b = baseline(w, 'us', us.env.top, 'pres').s; return b[0] - b[1]; }
  return 2 * expit(expected(C, U, stCtx(us, C, U.st, 'pres', w.day, undefined, 0, 0, false))) - 1;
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
  /** országos tisztségnél a jelöltek várható országos aránya (`hopeless`) */
  nat?: readonly number[];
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
  let cur = s.slice(); const nr = new Float64Array(n * n).fill(-1); // a jelöltek irányának közelsége páronként, az első kérdésnél számolva
  const near = (i: number, a: number): number => { const k = i * n + a, v = nr[k]; return v >= 0 ? v : (nr[k] = pos[i] && pos[a] ? dexp(-CROSS * gap(pos[i]!, pos[a]!)) : 1); };
  for (let it = 0; it < 5; it++) {
    const o = cur.map((_, i) => i).sort((a, b) => cur[b] - cur[a] || a - b), [a, b] = o, clo = clamp01(CLOSE_AT - (cur[a] - cur[b]) / CLOSE_W), nx = s.slice();
    for (let j = 2; j < n; j++) {
      const i = o[j], keep = 1 - (1 - tau) * clo * (1 - clamp01(cur[i] / Math.max(1e-9, th * cur[b]))), go = s[i] * (1 - keep); nx[i] = s[i] - go;
      const wa = near(i, a) * Math.sqrt(s[a]), wb = near(i, b) * Math.sqrt(s[b]);
      nx[a] += (go * wa) / (wa + wb); nx[b] += (go * wb) / (wa + wb);
    }
    cur = nx;
  }
  return cur;
}
/**
 * Az országos tisztség (elnök) tétje: akinek az országos állása szerint nincs esélye a tisztségre, annak a tagállami támogatói ott is átállnak a két országos esélyes egyikéhez, ahol a helyi szabály (rangsorolás) vagy a jelölt erős helyi
 * állása ezt nem indokolná – az adott tagállam elektorai nem döntenek az országos versenyről. `raw`: az állás az átpártolás előtt, `s`: a tagállami átpártolás után, `nat`: a jelöltek várható országos aránya. Ugyanaz a képlet és ugyanazok
 * az értékek (`STRAT.plur`), mint az egyfordulós többségi versenyben; ahol a harmadik helyezettek ott már átálltak, nem hat még egyszer. Nélküle egy országosan 1–2%-os párt fél évszázadon át vitte Alaszka elektorait (háttér: 1972 óta
 * egyetlen elektort sem nyert harmadik párt; Perot 1992-ben az országos szavazatok 19%-ával sem). Tiszta függvény.
 */
function hopeless(raw: readonly number[], s: readonly number[], pos: readonly (readonly number[] | null)[], sys: VoteSys, nat: readonly number[]): number[] {
  const o = nat.map((_, i) => i).sort((x, y) => nat[y] - nat[x] || x - y), [a, b] = o, [tau, th] = STRAT.plur, clo = clamp01(CLOSE_AT - (nat[a] - nat[b]) / CLOSE_W), at = s.map((_, i) => i).sort((x, y) => s[y] - s[x] || x - y), out = s.slice();
  for (let j = 2; j < o.length; j++) {
    const i = o[j]; if (sys === 'plur' && i !== at[0] && i !== at[1]) continue; const lim = raw[i] * (1 - (1 - tau) * clo * (1 - clamp01(nat[i] / Math.max(1e-9, th * nat[b])))), go = s[i] - lim; if (!(go > 0)) continue;
    const q = (k: number): number => (pos[i] && pos[k] ? dexp(-CROSS * gap(pos[i]!, pos[k]!)) : 1) * Math.sqrt(s[k]), wa = q(a), wb = q(b); if (!(wa + wb > 0)) continue; out[i] -= go; out[a] += (go * wa) / (wa + wb); out[b] += (go * wb) / (wa + wb);
  }
  return out;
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
  const m = tot.length, raw = new Array<number>(m); for (let i = 0; i < m; i++) raw[i] = tot[i] / n; const pos = o.kind !== 'prim' || o.sys === 'rcv' ? c.map((x) => candPos(us, x)) : [], s0 = o.kind === 'prim' ? raw.slice() : desert(raw, pos, o.sys), s = o.nat && m > 2 ? hopeless(raw, s0, pos, o.sys, o.nat) : s0;
  if (noise && c.length > 1) { const r = rngFor(us, 'count', o.key, o.day); let t = 0; for (let i = 0; i < m; i++) { const v = s[i], q = Math.max(0, v + r.n(0, COUNT_SD) * Math.sqrt(4 * v * (1 - v))); s[i] = q; t += q; } for (let i = 0; i < m; i++) s[i] /= t; }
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
  const { f: F, q: Q } = cells(us, C, u), { fc } = P, { w } = C; let W = 0; for (let i = 0, last = -1, at = false; i < F.length; i++) { const x = w[F[i]] * (Q ? Q[i] : 1), h = fc[F[i]]; W += x; if (h !== last) { last = h; at = o.has(h); } if (at) o.set(h, o.get(h)! + x); }
  for (const [h, v] of o) o.set(h, W > 0 ? v / W : 0); return o;
}
/** A jelölt irányának eltérése a tagállami pártjától az egység eszménypontján mérve (log-hasznosság): a számlálás és a versenyek naplózott oka ugyanezt az értéket használja. */
const posShift = (pos: readonly number[], base: readonly number[], H: readonly number[]): number => POS_W * (utilAt(pos, H) - utilAt(base, H));
/** A jelölt irányának hatása az egységben (log-esély a párt névtelen jelöltjéhez képest); a race.ts naplózott oka és a várakozása. */
export function fitShift(w: World, u: UnitKey, party: PartyId, pos: readonly number[]): number { const us = usOf(w), p = partyOf(us, party); if (!p) return 0; const C = ctx(us), U = unitOf(w, us, C, u); return posShift(pos, posIn(us, p, U.st), unitIdeal(us, C, U)); }
/** A `fitShift` párttól és egységtől függő része: egy verseny egy pártjának több jelöltjéhez elég egyszer (`fitAt`). Ismeretlen pártnál `null`. */
export type FitBase = { base: readonly number[]; H: readonly number[] } | null;
export function fitBase(w: World, u: UnitKey, party: PartyId): FitBase { const us = usOf(w), p = partyOf(us, party); if (!p) return null; const C = ctx(us), U = unitOf(w, us, C, u); return { base: posIn(us, p, U.st), H: unitIdeal(us, C, U) }; }
export const fitAt = (b: FitBase, pos: readonly number[]): number => (b ? posShift(pos, b.base, b.H) : 0);
/** `H`: az egység eszménypontja, `hs`: a jelöltek megyéinek részesedése az egységben. */
function split(us: UsState, S: StCtx, c: readonly VCand[], kind: VoteKind, home: number, H: readonly number[], hs: ReadonlyMap<number, number>): Split {
  const T = us.env.top, n = c.length, ids: PartyId[] = [T[0], T[1]]; for (const q of S.q) ids.push(q.p.id); const nb = ids.length, v = new Float64Array(n), ind: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = c[i]; let q = x.v; if (x.home !== undefined) q += HOME * ((home >= 0 && x.home === home ? 1 : 0) - (hs.get(x.home) ?? 0));
    if (x.pos && x.pa) { const p = partyOf(us, x.pa); if (p) q += posShift(x.pos, kind === 'pres' ? p.pos : posIn(us, p, S.st), H); } v[i] = q;
    if (x.pa === '' || (!ids.includes(x.pa) && !x.fu?.some((f) => ids.includes(f)))) ind.push(i);
  }
  const iv = new Float64Array(nb + ind.length), sp: Float64Array[] = [];
  for (let b = 0; b < nb; b++) {
    const id = ids[b], a = new Float64Array(n); let own = 0, t = 0; sp.push(a);
    for (let i = 0; i < n; i++) if (c[i].pa === id || c[i].fu?.includes(id)) { own++; a[i] = dexp(v[i] / MU); t += a[i]; }
    if (own) { let e = 0; for (let i = 0; i < n; i++) if (c[i].pa === id || c[i].fu?.includes(id)) { a[i] /= t; e += a[i] * a[i]; } iv[b] = dexp(MU * dlog(t / (e > 0 ? 1 / e : 1))); } // a jelöltek tényleges számával osztva (`effective`)
    else if (b > 1) iv[b] = 0; // jelölt nélküli tömb: a kis pártoké kiesik, a két nagyé részben másra szavaz
    else { const p = partyOf(us, id)!.pos; for (let i = 0; i < n; i++) { a[i] = dexp(0.5 * v[i] - CROSS * gap(p, candPos(us, c[i]) ?? CENTRE)); t += a[i]; } for (let i = 0; i < n; i++) a[i] *= (1 - ROLL) / t; iv[b] = 1; }
  }
  for (let j = 0; j < ind.length; j++) { const i = ind[j], a = new Float64Array(n), pos = c[i].pos; a[i] = 1; sp.push(a); iv[nb + j] = dexp(IND0 + demand(us) + v[i] + (pos ? posShift(pos, CENTRE, H) : 0)); }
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
  return { f: (FACE_NO ??= Int32Array.from({ length: P.nf }, (_, i) => i)).subarray(P.cStart[c], P.cStart[c + 1]), q: null };
}
/** A lapok sorszámai sorban: egy megye lapjai ennek egy szakasza. Nem módosítandó. */
let FACE_NO: Int32Array | null = null;
/** A tagállami kilengés egy választási napon (a tagállam minden versenyére közös). */
const dayState = (us: UsState, st: number, day: number): number => {
  let o = DAYST.get(us); if (!o || o.seed !== us.seed || o.day !== day) DAYST.set(us, (o = { seed: us.seed, day, v: new Float64Array(NST).fill(NaN) }));
  const v = o.v[st]; return v === v ? v : (o.v[st] = rngFor(us, 'dayst', String(st), day).n(0, DAYST_SD));
};
/** A legutóbb kért nap tagállami kilengései (a mag, a tagállam és a nap tiszta függvénye). */
const DAYST = new WeakMap<UsState, { seed: string; day: number; v: Float64Array }>();

/** A `countFaces` bemenete egy számlálásra: a lapok (`F`, `Q`) és a hozzájuk számolt exp (`ep`), a részvételi eltolás, a tömbök száma (`nb` pártonkénti, `nn` a független jelöltekkel), a kis pártok szintje és vonzereje, a tömbök megoszlása (`gen`, a jelöltek megyéiben `homes`), `tb`: munkatömb. */
interface Tab { C: Ctx; F: ArrayLike<number>; Q: Float64Array | null; ep: Float64Array; ts: number; nb: number; nn: number; at: (Float64Array | null)[]; qf: number[]; gen: Split; homes: ReadonlyMap<number, Split>; tb: Float64Array }
/** A tömbök eddig gyűlt szavazatainak elosztása a jelöltek között. */
function flush(tb: Float64Array, X: Split, nn: number, n: number, out: Float64Array): void { for (let b = 0; b < nn; b++) { const t = tb[b]; if (!t) continue; const a = X.sp[b]; for (let i = 0; i < n; i++) out[i] += t * a[i]; tb[b] = 0; } }
/** A `count` lapokat bejáró ciklusa (külön függvény, hogy a fordító önmagában gyorsíthassa); visszaadja a jogosultak számát. */
function countFaces(o: Tab, c: readonly VCand[], out: Float64Array, ex?: { cty?: Float32Array; cd?: { M: CdMap; v: Float64Array[]; el: Float64Array } }): number {
  const P = pack(), { C, F, Q, ep, ts, nb, nn, at, qf, gen, homes, tb } = o, { w: Cw, g: Cg } = C, nF = F.length, n0 = c.length, nq = qf.length, cty = ex?.cty, cdx = ex?.cd, B = new Float64Array(nn), local = homes.size > 0;
  let pc = -1, X = gen, rel = 1, O = 0, el = 0, cA = 0, cB = 0, vt = 0;
  for (let i = 0; i < nF; i++) {
    const f = F[i], cc = P.fc[f];
    if (cc !== pc) {
      if (cty && pc >= 0) cty[pc] = cA + cB > 0 ? (cA - cB) / (cA + cB) : 0;
      if (X !== gen) flush(tb, X, nn, n0, out);
      const h = local ? homes.get(cc) : undefined; if (h) { flush(tb, X, nn, n0, out); X = h; } else X = gen;
      pc = cc; cA = 0; cB = 0; rel = countyRate(cc, ts) / P.t24[cc]; vt = 1 + P.o24[cc]; O = 0;
      for (let j = 0; j < nq; j++) { const a = at[j], v = a ? qf[j] * a[cc] * X.iv[2 + j] : 0; B[2 + j] = v; O += v; } for (let j = nb; j < nn; j++) { B[j] = X.iv[j]; O += B[j]; }
    }
    const q = Q ? Q[i] : 1; el += P.elF[f] * Cg[cc] * q; const n = Cw[f] * vt * rel * q; if (!(n > 0)) continue;
    const p = 1 / (1 + ep[i]), a = p * X.iv[0], b = (1 - p) * X.iv[1], r = n / (a + b + O), va = a * r, vb = b * r;
    tb[0] += va; tb[1] += vb; for (let j = 2; j < nn; j++) tb[j] += B[j] * r; cA += va; cB += vb;
    if (cdx) countDistricts(cdx, f, P.elF[f] * Cg[cc], va, vb, r, B, X, nn, n0);
  }
  if (cty && pc >= 0) cty[pc] = cA + cB > 0 ? (cA - cB) / (cA + cB) : 0;
  flush(tb, X, nn, n0, out); return el;
}
/** Egy lap szavazatai a kongresszusi körzetek összegeihez (az elektorait körzetenként osztó tagállamokban). `elig`: a lap jogosultjai. */
function countDistricts(o: { M: CdMap; v: Float64Array[]; el: Float64Array }, f: number, elig: number, va: number, vb: number, r: number, B: Float64Array, X: Split, nn: number, n: number): void {
  const M = o.M; for (let h = 0; h < 2; h++) { const d = h ? M.u2[f] : M.u1[f], y = h ? M.f2[f] : 1 - M.f2[f]; if (d < 0 || !(y > 0)) continue; const V = o.v[d]; if (!V) continue; o.el[d] += elig * y; for (let k = 0; k < n; k++) { let z = va * X.sp[0][k] + vb * X.sp[1][k]; for (let j = 2; j < nn; j++) z += B[j] * r * X.sp[j][k]; V[k] += z * y; } }
}

/** A lapok szavazatai jelöltenként. `out`: jelöltenkénti összeg; visszaadja a jogosultak számát. `cty`: megyénként a két tömb aránya, `cd`: körzetenkénti összegek. */
function count(us: UsState, C: Ctx, u: Unit, S: StCtx, c: readonly VCand[], o: VOpts, out: Float64Array, ex?: { cty?: Float32Array; cd?: { M: CdMap; v: Float64Array[]; el: Float64Array } }): number {
  const nb = 2 + S.q.length, m = expected(C, u, S), H = unitIdeal(us, C, u), hs = homeShares(us, C, u, c), gen = split(us, S, c, o.kind, -1, H, hs), homes = new Map<number, Split>();
  for (const x of c) if (x.home !== undefined && !homes.has(x.home) && hs.get(x.home)! > 0) homes.set(x.home, split(us, S, c, o.kind, x.home, H, hs));
  const nn = nb + gen.ind.length, B = new Float64Array(nn), scale = u.part !== undefined ? u.part : u.lv === 'pl' && u.w > 0 ? u.w / layer(us, C, 'cty').w[D.placeCol('cty')[u.i]] : 1;
  if (S.t) { // terület: egyetlen, egyenletes egység
    const p = expit(m); B[0] = p * gen.iv[0]; B[1] = (1 - p) * gen.iv[1]; S.q.forEach((q, j) => { B[2 + j] = S.t!.O[q.p.id] * gen.iv[2 + j]; }); let s = 0; for (let j = nb; j < nn; j++) B[j] = gen.iv[j]; for (const v of B) s += v;
    const n = u.el * rate(TERR_TO, toShift(us, u.st, o.kind, m)); for (let b = 0; b < nn; b++) for (let i = 0; i < c.length; i++) out[i] += ((n * B[b]) / s) * gen.sp[b][i];
    return u.el;
  }
  const ts = toShift(us, u.st, o.kind, m), { f: F, q: Q } = cells(us, C, u), tb = new Float64Array(nn), base = C.nat * (1 - S.om) + S.d + u.off, at = S.q.map((q, j) => (gen.iv[2 + j] === 0 ? null : attraction(us, C, q.p.id))); // jelölt nélküli párt szorzója minden megyében 0: a vonzereje nem kell
  const { om } = S, { m: Cm } = C, nF = F.length, ep = buf(nF); for (let i = 0; i < nF; i++) ep[i] = -(base + om * Cm[F[i]]); expAll(ep, nF);
  const el = countFaces({ C, F, Q, ep, ts, nb, nn, at, qf: S.q.map((q) => q.f), gen, homes, tb }, c, out, ex);
  if (scale !== 1) for (let i = 0; i < c.length; i++) out[i] *= scale;
  return el * scale;
}

/** Egy verseny hitelesített eredménye az egységben: pontos lapszintű számítás a jelöltek saját többletével, a napi közös kilengéssel és a rendszer szerinti átpártolással. */
export function resolve(w: World, u: UnitKey, c: readonly VCand[], o: VOpts): VResult {
  if (!c.length) return { s: [], to: 0, n: 0 };
  const us = usOf(w), C = ctx(us);
  if (u === 'us') return resolveNation(w, c, o).nat;
  const U = unitOf(w, us, C, u), S = stCtx(us, C, U.st, o.kind, o.day, shockOf(us, o.day), dayState(us, U.st, o.day), mobil(w, us, o.kind, o.day)), t = new Float64Array(c.length);
  if (o.kind === 'prim' && o.party) { const e = primary(us, C, U, S, c, o, t); return finish(us, t, c, o, e); }
  return finish(us, t, c, o, count(us, C, U, S, c, o, t));
}
/**
 * Országos verseny (elnökválasztás, országos előválasztási nap) minden tagállamra egy menetben: tagállamonként egy eredmény (az `st` sorszámok sorrendjében; a nem szavazó egységeknél `null`),
 * `cd`: ahol kérik, kongresszusi körzetenként is (az elektorait körzetenként osztó tagállamokhoz), `cty`: megyénkénti különbség a két nagy tömb között (a térképhez).
 */
export interface NatResult { st: (VResult | null)[]; cd?: Record<number, VResult[]>; cty?: Float32Array; nat: VResult }
export function resolveNation(w: World, c: readonly VCand[], o: VOpts & { cdFor?: readonly number[]; counties?: boolean; only?: readonly number[] }): NatResult {
  const us = usOf(w), C = ctx(us), n = c.length, shock = shockOf(us, o.day), mob = mobil(w, us, o.kind, o.day), st: (VResult | null)[] = new Array<VResult | null>(NST).fill(null), tot = new Float64Array(n), raw = new Float64Array(n);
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
  const us = usOf(w), C = ctx(us), n = units.length, out = new Float32Array(n), x = new Float64Array(n), { v } = o, by: (StCtx | undefined)[] = [], shock = shockOf(us, o.day), mob = mobil(w, us, o.kind, o.day), sd = D.leanEnv2026().sd * (o.kind === 'local' ? 2 : 1), pre = hashOpen(`${us.seed}/many/${o.day}/`);
  const cty = layer(us, C, 'cty'), pc = D.placeCol('cty'), sc = D.schoolCol('cty'), top = us.env.top.length > 0, sg = ext(us).sg;
  for (let i = 0; i < n; i++) {
    const key = units[i]; if (key === 'us') throw new Error('tömeges választás csak területi egységre értelmezett');
    // az `unitOf` és az `expected` kibontva: ide az egység log-esélye (`L`) és érzékenysége (`k`) elég; kongresszusi körzetnél a teljes út
    const q = locOf(key), st = q.st, at = q.i; let L = 0, k = 0;
    if (q.t === 'pl') { const c = pc[at]; L = cty.L[c] + (top ? sg * placeOff(at) : 0); k = cty.k[c]; } else if (q.t === 'sd') { const c = sc[at]; L = cty.L[c]; k = cty.k[c]; } else if (q.t === 'cty') { L = cty.L[at]; k = cty.k[at]; }
    else if (q.t === 'su' || q.t === 'sl') { const lv = q.t, Y = layer(us, C, lv); L = Y.L[at] + tilt(us, st, lv, at); k = Y.k[at]; } else { const U = unitOf(w, us, C, key); L = U.L; k = U.k; }
    const S = (by[st] ??= stCtx(us, C, st, o.kind, o.day, shock, dayState(us, st, o.day), mob, false));
    x[i] = -((S.t ? S.t.m + S.d : C.nat + S.om * (L - C.nat) + k * S.d) + (v ? v[i] : 0) + sd * hashNormal(hashClose(pre, key)));
  }
  expAll(x, n); for (let i = 0; i < n; i++) out[i] = 1 / (1 + x[i]); return out;
}

// ================================================================ népszavazás
/** Az egység választóinak eszménypontja a négy tengelyen (a megyei maradékkal és az egység megyéhez mért eltérésével együtt). */
function idealAt(us: UsState, C: Ctx, u: Unit): number[] {
  if (u.lv === 'us') { const I = ideals(C), Y = layer(us, C, 'st'), o = [0, 0, 0, 0]; let W = 0; for (let s = 0; s < NV; s++) { W += Y.w[s]; for (let a = 0; a < 4; a++) o[a] += Y.w[s] * I[s][a]; } return o.map((v) => v / W); }
  if (u.st >= NV || u.lv === 'st') return ideals(C)[u.st];
  const a0 = ext(us).a0; let nn = 0; for (let a = 0; a < 4; a++) nn += AXIS_W[a] * a0[a] * a0[a];
  if (u.lv === 'cty' || u.lv === 'pl' || u.lv === 'sd') { const c = u.lv === 'pl' ? D.placeCol('cty')[u.i] : u.lv === 'sd' ? D.schoolCol('cty')[u.i] : u.i, r = (ext(us).sg * u.off) / (2 * KAPPA * nn); return [0, 1, 2, 3].map((a) => C.H[4 * c + a] + r * a0[a]); }
  const { f: F, q: Q } = cells(us, C, u), P = pack(), o = [0, 0, 0, 0], Y = layer(us, C, 'cty'); let W = 0, mm = 0, o0 = 0, o1 = 0, o2 = 0, o3 = 0; const { w, H } = C, { L } = Y, { fc } = P;
  for (let i = 0; i < F.length; i++) { const f = F[i], c = fc[f], x = w[f] * (Q ? Q[i] : 1); W += x; mm += x * L[c]; o0 += x * H[4 * c]; o1 += x * H[4 * c + 1]; o2 += x * H[4 * c + 2]; o3 += x * H[4 * c + 3]; }
  o[0] = o0; o[1] = o1; o[2] = o2; o[3] = o3;
  if (!(W > 0)) return ideals(C)[u.st]; const r = (ext(us).sg * (u.L - mm / W)) / (2 * KAPPA * nn); return o.map((v, a) => v / W + r * a0[a]);
}
/** Az `idealAt` egységenként megőrizve a szerkezeti számítás élettartamára (egy verseny minden szakasza és heti várakozása ugyanazt kéri). */
const UNIT_IDEAL = new WeakMap<Ctx, { m: Map<number, number[]>; /** a kongresszusi (beosztás) és a törvényhozási (`ch.ln`) körzetek külön, a `us.vv` értékével együtt érvényesek */ vv: number; cd: Map<number, number[]> }>();
const LV_NO: Readonly<Record<Unit['lv'], number>> = { us: 0, st: 1, cty: 2, su: 3, sl: 4, pl: 5, sd: 6, cd: 7 };
function unitIdeal(us: UsState, C: Ctx, u: Unit): number[] {
  if (u.st >= NV || u.lv === 'st') return ideals(C)[u.st]; let h = UNIT_IDEAL.get(C); if (!h) UNIT_IDEAL.set(C, (h = { m: new Map(), vv: us.vv, cd: new Map() }));
  if (h.vv !== us.vv) { h.vv = us.vv; h.cd = new Map(); }
  const cd = u.lv === 'cd', m = cd || u.lv === 'su' || u.lv === 'sl' ? h.cd : h.m, k = 8 * u.i + (cd ? (u.plan === us.geo.cd ? 0 : 1) : LV_NO[u.lv]); let o = m.get(k); if (!o) m.set(k, (o = idealAt(us, C, u))); return o;
}
/**
 * Népszavazási kérdés támogatottsága az egységben: egy szakpolitikai terület új állása (0…1) a jelenlegivel szemben (`dom`, `to`, `from`), vagy intézményi kérdés a megadott támogatói profillal (`pos`:
 * a javaslattevők iránya a négy tengelyen). `base`: az ország átlagos támogatottsága (0…1), ha ismert. A fennálló helyzetnek kis előnye van; `to` a kérdésre szavazók aránya félidős jellegű választáson.
 */
export function question(w: World, u: UnitKey, q: { dom?: number; to?: number; from?: number; pos?: readonly number[]; base?: number; key: string; day: number }): { yes: number; to: number } {
  const yes = questionYes(w, u, q); return { yes, to: r4(baseline(w, u, usOf(w).env.top, 'mid').to * (1 - Q_ROLL)) };
}
/** A `question` támogatottsága a részvétel kiszámítása nélkül. */
export function questionYes(w: World, u: UnitKey, q: { dom?: number; to?: number; from?: number; pos?: readonly number[]; base?: number; key: string; day: number }): number {
  const us = usOf(w), C = ctx(us), U = unitOf(w, us, C, u), h = unitIdeal(us, C, U); let y = q.base !== undefined ? logit(q.base) : -Q_SQ;
  if (q.dom !== undefined && q.to !== undefined) {
    const ax = DOMAIN_AXES[q.dom], at = (p: readonly number[]): number => { let x = 0; for (let a = 0; a < 4; a++) x += ax[a] * p[a]; return clamp01(x); }, fr = q.from ?? 0.5, f = (x: number): number => Q_K * ((fr - x) ** 2 - (q.to! - x) ** 2);
    y += f(at(h)) - (q.base !== undefined ? f(at(unitIdeal(us, C, unitOf(w, us, C, 'us')))) : 0);
  }
  if (q.pos) y += (Q_K / 2) * (dist2(unitIdeal(us, C, unitOf(w, us, C, 'us')), q.pos) - dist2(h, q.pos));
  y += rngFor(us, 'question', q.key, q.day).n(0, Q_SD);
  return r4(expit(y));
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
  if (!side) return { side, v: E ? E.slice(0, 4) : [] }; const a = x.E[A], b = x.E[B], q = (i: number): number => side * 2 * KAPPA * VOTER_VAR * AXIS_W[i] * (a[i] - b[i]); return { side, v: [q(0), q(1), q(2), q(3)] };
}
/** Az áramlatok súlya (nem normált) a párt szavazói között egy megyében; visszaadja a legközelebbi fülke távolságát. */
function currentWeights(us: UsState, p: UsParty, div: number, h: Float64Array, out: Float64Array): number {
  const cl = ext(us).cl[p.id], cur = p.cur, n = cur.length; let best = 9;
  for (let j = 0; j < n; j++) {
    const q = cur[j]; if (q.end !== undefined) { out[j] = -Infinity; continue; }
    const d = dist2(q.nb, h); if (d < best) best = d;
    out[j] = clamp(-CU_K * d + (q.reg[div - 1] ?? 0) + CU_MOM * clamp(q.mom, -1.5, 1.5) + (cl?.[q.id] ?? 0), -30, 30);
  }
  expAll(out, n);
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
  const { of, n } = GOF, { nc } = P, ex = buf(nc), w = Y.w; let q = C.fr.grp;
  if (!q) { // a kép változásától független rész
    C.fr.grp = q = { n, st: new Int16Array(n), div: new Int8Array(n), w: new Float64Array(n), H: new Float64Array(4 * n), of };
    for (let c = 0; c < nc; c++) { const g = of[c]; if (g < 0) continue; const v = w[c]; q.st[g] = P.cst[c]; q.div[g] = P.div[c]; q.w[g] += v; for (let i = 0; i < 4; i++) q.H[4 * g + i] += v * C.H[4 * c + i]; }
    for (let g = 0; g < n; g++) if (q.w[g] > 0) for (let i = 0; i < 4; i++) q.H[4 * g + i] /= q.w[g];
  }
  const a = new Float64Array(n); for (let c = 0; c < nc; c++) ex[c] = -Y.L[c]; expAll(ex, nc);
  for (let c = 0; c < nc; c++) if (of[c] >= 0) a[of[c]] += w[c] * (1 / (1 + ex[c])); for (let g = 0; g < n; g++) if (q.w[g] > 0) a[g] /= q.w[g];
  const r: Groups = { ...q, a }; GRP.set(C, r); return r;
}
/** A `mixes` két ciklusa külön függvényben (a fordító így önmagukban gyorsítja őket). A megyecsoport szavazata a párté: `side` 1: a `top[0]`, −1: a `top[1]`, 0: harmadik párt a vonzerejével (`at`); `only`: az egyetlen tagállam, ahol a párt működik (−1: mind). */
const groupVotes = (G: Groups, c: number, side: number, at: Float64Array | null): number => G.w[c] * (side > 0 ? G.a[c] : side < 0 ? 1 - G.a[c] : at![c]);
/** Minden csoport és áramlat kitevője az `e` tömbbe; visszaadja: összes szavazat, a minden fülkétől távoliak szavazata és azok súlyozott iránya, végül az összes szavazó súlyozott iránya. */
function mixPrepare(G: Groups, k: number, K: Float64Array, R: Float64Array, side: number, V: readonly number[], at: Float64Array | null, only: number, e: Float64Array): number[] {
  const H = G.H, near = (FREE_R + 1e-9) ** 2, W0 = AXIS_W[0], W1 = AXIS_W[1], W2 = AXIS_W[2], W3 = AXIS_W[3], dir = V.length > 0; let m0 = 0, m1 = 0, m2 = 0, m3 = 0, fw = 0, tot = 0, f0 = 0, f1 = 0, f2 = 0, f3 = 0;
  for (let c = 0; c < G.n; c++) {
    const at0 = c * k; if (!(G.w[c] > 0) || (only >= 0 && only !== G.st[c])) { for (let i = 0; i < k; i++) e[at0 + i] = 0; continue; }
    const g = 4 * c; let h0 = H[g], h1 = H[g + 1], h2 = H[g + 2], h3 = H[g + 3]; // a `voterPoint` kibontva
    if (side) { const q = side > 0 ? 1 - G.a[c] : G.a[c]; h0 += q * V[0]; h1 += q * V[1]; h2 += q * V[2]; h3 += q * V[3]; } else if (dir) { h0 = 0.5 * (h0 + V[0]); h1 = 0.5 * (h1 + V[1]); h2 = 0.5 * (h2 + V[2]); h3 = 0.5 * (h3 + V[3]); }
    const hh = W0 * h0 * h0 + W1 * h1 * h1 + W2 * h2 * h2 + W3 * h3 * h3, dv = G.div[c], v = groupVotes(G, c, side, at); let best = 9;
    for (let i = 0; i < k; i++) { const o = 5 * i, d = hh + K[o + 4] - K[o] * h0 - K[o + 1] * h1 - K[o + 2] * h2 - K[o + 3] * h3; if (d < best) best = d; e[at0 + i] = R[10 * i + dv] - CU_K * d; }
    tot += v; m0 += v * h0; m1 += v * h1; m2 += v * h2; m3 += v * h3; if (best > near) { const f = v * clamp01((Math.sqrt(best) - FREE_R) / FREE_W); fw += f; f0 += f * h0; f1 += f * h1; f2 += f * h2; f3 += f * h3; }
  }
  return [tot, fw, f0, f1, f2, f3, m0, m1, m2, m3];
}
/** A csoportok szavazatai áramlatonként a tagállamok összegeibe (`sm`). */
function mixGather(G: Groups, k: number, side: number, at: Float64Array | null, only: number, e: Float64Array, sm: Float64Array): void {
  for (let c = 0; c < G.n; c++) { if (!(G.w[c] > 0) || (only >= 0 && only !== G.st[c])) continue; const at0 = c * k, s = k * G.st[c]; let t = 0; for (let i = 0; i < k; i++) t += e[at0 + i]; const z = groupVotes(G, c, side, at) / t; for (let i = 0; i < k; i++) sm[s + i] += e[at0 + i] * z; }
}
interface MixFeed { nat: number[]; st: number[][]; free: { w: number; pos: number[] }; mean: number[] }
/** Az áramlatok aránya a párt saját szavazói között országosan és tagállamonként, megyecsoportok bontásából (a szavazatok súlyával). */
function mixes(us: UsState, C: Ctx, p: UsParty): MixFeed {
  const G = groups(us, C), n = p.cur.length, vp = voterDir(us, p.id), side = vp.side, at = side ? null : new Float64Array(G.n);
  // ugyanaz, mint a `currentWeights`, kibontva: a fülke-közelség a megye eszménypontjában lineáris, ezért áramlatonként öt szám elég (havonta fut)
  const cl = ext(us).cl[p.id], on: number[] = []; for (let j = 0; j < n; j++) if (p.cur[j].end === undefined) on.push(j);
  const k = on.length, K = new Float64Array(5 * k), R = new Float64Array(10 * k), sm = new Float64Array(NST * k), WM = AXIS_W;
  for (let i = 0; i < k; i++) { const y = p.cur[on[i]]; for (let a = 0; a < 4; a++) { K[5 * i + a] = 2 * WM[a] * y.nb[a]; K[5 * i + 4] += WM[a] * y.nb[a] * y.nb[a]; } for (let d = 0; d < 10; d++) R[10 * i + d] = (d > 0 ? y.reg[d - 1] ?? 0 : 0) + CU_MOM * clamp(y.mom, -1.5, 1.5) + (cl?.[y.id] ?? 0); }
  if (at) { const y = attraction(us, C, p.id), nc = pack().nc, w = layer(us, C, 'cty').w; for (let c = 0; c < nc; c++) if (G.of[c] >= 0) at[G.of[c]] += w[c] * y[c]; for (let g = 0; g < G.n; g++) at[g] /= G.w[g] || 1; }
  const e = buf(G.n * k), only = p.only ?? -1, f = mixPrepare(G, k, K, R, side, vp.v, at, only, e); expAll(e, G.n * k); mixGather(G, k, side, at, only, e, sm);
  const [tot, fw, f0, f1, f2, f3] = f, mean = [f[6], f[7], f[8], f[9]].map((v, i) => r4(tot > 0 ? v / tot : p.pos[i]));
  // `a`: az élő áramlatok összegei az `o`. helytől; a megszűnt áramlatoké nulla
  const norm = (a: Float64Array, o: number): number[] | null => { let t = 0; for (let i = 0; i < k; i++) t += a[o + i]; if (!(t > 0)) return null; const r = new Array<number>(n).fill(0); for (let i = 0; i < k; i++) r[on[i]] = r4(a[o + i] / t); return r; };
  const W = new Float64Array(k); for (let s = 0; s < NST; s++) for (let i = 0; i < k; i++) W[i] += sm[s * k + i];
  const nat = norm(W, 0) ?? p.cur.map((x) => (x.end === undefined ? 1 / k : 0)), st: number[][] = []; for (let s = 0; s < NST; s++) st.push(norm(sm, s * k) ?? nat);
  return { nat, st, free: { w: tot > 0 ? r4(fw / tot) : 0, pos: fw > 0 ? [r4(f0 / fw), r4(f1 / fw), r4(f2 / fw), r4(f3 / fw)] : p.pos.slice() }, mean };
}
/** Havi (és kezdőnapi) visszajelzés a pártoknak. Az egyetlen áramlatból álló pártoknál nincs mit megosztani. */
function feed(w: World): void {
  const us = usOf(w), C = ctx(us), x = ext(us);
  for (const p of live(us)) {
    if (p.cur.filter((q) => q.end === undefined).length < 2 && !us.env.top.includes(p.id)) continue;
    const m = mixes(us, C, p), f = Math.max(0, r4(m.free.w - (x.fr[p.id] ?? 0)));
    feedMix(w, p.id, f > 0 ? m.nat.map((v) => r4(v * (1 - f))) : m.nat, m.st, { w: f, pos: m.free.pos }, m.mean);
  }
}
/** A párt előválasztói között az áramlatok súlya az egységben (a párt `cur` tömbjének sorrendjében, összege 1) – a fülkék és a csoportkötődések alapján. */
export function primaryMix(w: World, u: UnitKey, party: PartyId): number[] {
  const us = usOf(w), p = partyOf(us, party); if (!p) throw new Error('ismeretlen párt: ' + party);
  const C = ctx(us), U = unitOf(w, us, C, u), n = p.cur.length, alive = p.cur.filter((q) => q.end === undefined).length, flat = p.cur.map((q) => (q.end === undefined ? 1 / Math.max(1, alive) : 0));
  if (alive < 2) return flat;
  if (U.lv === 'us') return mixes(us, C, p).nat;
  const t = new Float64Array(n), h = new Float64Array(4), q = new Float64Array(n), dir = voterDir(us, p.id); let any = false;
  byCounty(us, C, U, p.id, 1, 0, (c, v, pa) => { if (!(v > 0)) return; voterPoint(us, C, p.id, c, pa, h, dir); currentWeights(us, p, pack().div[c], h, q); let s = 0; for (let j = 0; j < n; j++) s += q[j]; if (s > 0) { any = true; for (let j = 0; j < n; j++) t[j] += (v * q[j]) / s; } });
  if (!any) return U.st >= NV ? mixes(us, C, p).nat : flat;
  let s = 0; for (const v of t) s += v; return Array.from(t, (v) => v / s);
}
/** A párt szavazatai az egység megyéiben (környezettel): `fn(megye, a párt szavazata, a két tömb közti arány, a többi szavazat)`. */
function byCounty(us: UsState, C: Ctx, u: Unit, id: PartyId, om: number, d: number, fn: (c: number, v: number, pa: number, rest: number) => void): void {
  const P = pack(), T = us.env.top, side = id === T[0] ? 1 : id === T[1] ? -1 : 0, at = side ? null : attraction(us, C, id), { f: F, q: Q } = cells(us, C, u), base = C.nat * (1 - om) + d + u.off, plain = base === 0 && om === 1, nF = F.length, pf = plain ? null : new Float64Array(nF); let pc = -1, A = 0, W = 0;
  if (pf) { for (let i = 0; i < nF; i++) pf[i] = -(base + om * C.m[F[i]]); expAll(pf, nF); } // saját tömb: az `fn` közben más is használhatja a közöset
  const out = (): void => { if (pc < 0 || !(W > 0)) return; const pa = A / W, v = side > 0 ? A : side < 0 ? W - A : W * at![pc] * SMALL_PRIM; fn(pc, v, pa, side ? W - v : W); };
  for (let i = 0; i < nF; i++) { const f = F[i], c = P.fc[f]; if (c !== pc) { out(); pc = c; A = 0; W = 0; } const x = C.w[f] * (Q ? Q[i] : 1); if (!(x > 0)) continue; A += x * (pf ? 1 / (1 + pf[i]) : C.p[f]); W += x; }
  out();
}
/** Előválasztás: a párt szavazói (és a nyitottság arányában mások) áramlatonként és a jelöltek saját többlete szerint oszlanak meg. */
function primary(us: UsState, C: Ctx, u: Unit, S: StCtx, c: readonly VCand[], o: VOpts, out: Float64Array): number {
  const p = partyOf(us, o.party!); if (!p) throw new Error('ismeretlen párt az előválasztáson: ' + o.party);
  const P = pack(), n = p.cur.length, h = new Float64Array(4), q = new Float64Array(n).fill(1), idx = c.map((x) => (x.cu ? p.cur.findIndex((y) => y.id === x.cu && y.end === undefined) : -1)), same = idx.map((j) => {
    if (j < 0) return 1; const own = idx.flatMap((k, i) => (k === j ? [i] : [])), a = new Float64Array(c.length); let mx = -Infinity, t = 0; for (const i of own) mx = Math.max(mx, c[i].v);
    for (const i of own) t += a[i] = dexp(Math.max(-30, c[i].v - mx)); for (const i of own) a[i] /= t; return effective(own, a);
  });
  const alive = Math.max(1, p.cur.filter((x) => x.end === undefined).length), e = new Float64Array(c.length), dir = voterDir(us, p.id), ls = same.map((v) => PRIM_SPLIT * dlog(v)), ts = toShift(us, u.st, 'prim', 0), pos = c.map((x, i) => x.pos ?? (idx[i] >= 0 ? p.cur[idx[i]].pos : p.pos)), open = clamp01(o.open ?? 0);
  const H = unitIdeal(us, C, u), hs = homeShares(us, C, u, c), home = (i: number, cc: number): number => { const h = c[i].home; return h === undefined ? 0 : 2 * HOME * ((h === cc ? 1 : 0) - (hs.get(h) ?? 0)); };
  const cross = new Float64Array(c.length); if (open > 0) { let t = 0; for (let i = 0; i < c.length; i++) { cross[i] = dexp(clamp(c[i].v - CROSS_PULL * KAPPA * dist2(pos[i], H), -30, 30)); t += cross[i]; } for (let i = 0; i < c.length; i++) cross[i] /= t; }
  const share = (cc: number): void => {
    let s = 0; for (let j = 0; j < n; j++) s += q[j]; if (!(s > 0)) s = 1; let t = 0;
    for (let i = 0; i < c.length; i++) { const m = idx[i] >= 0 ? Math.max(1e-4, q[idx[i]] / s) : 1 / alive; e[i] = clamp(PRIM_TH * dlog(m) - ls[i] + c[i].v + home(i, cc), -30, 30); }
    expAll(e, c.length); for (let i = 0; i < c.length; i++) t += e[i];
    for (let i = 0; i < c.length; i++) e[i] /= t;
  };
  if (S.t) { const m = primaryFlat(p); for (let j = 0; j < n; j++) q[j] = m[j]; share(-1); const v = u.el * rate(TERR_TO, ts) * TERR_PRIM; for (let i = 0; i < c.length; i++) out[i] += v * e[i]; return u.el; }
  let el = 0;
  byCounty(us, C, u, p.id, 1, S.d, (cc, v, pa, rest) => {
    const r = (u.part ?? 1) * (countyRate(cc, ts) / P.t24[cc]) * (1 + P.o24[cc]); voterPoint(us, C, p.id, cc, pa, h, dir); if (alive > 1) currentWeights(us, p, P.div[cc], h, q); else for (let j = 0; j < n; j++) q[j] = p.cur[j].end === undefined ? 1 : 0;
    share(cc); for (let i = 0; i < c.length; i++) out[i] += r * (v * e[i] + CROSS_RATE * open * rest * cross[i]);
  });
  el = u.el; return el;
}
const primaryFlat = (p: UsParty): number[] => p.cur.map((q) => (q.end === undefined ? q.wb : 0));

// ================================================================ napi kilengés, lökések, megítélés
/** A nap közös kilengése: országos tag pártonként (log-hasznosság) – azonos napra mindig ugyanaz (a `us.seed`-ből és a napból számolt), így az aznapi versenyek együtt mozognak. */
export function dayShock(w: World, day: number): Record<PartyId, number> { return { ...shockOf(usOf(w), day) }; }
/** A `dayShock` közös (nem módosítható) tárgya. */
function shockOf(us: UsState, day: number): Readonly<Record<PartyId, number>> {
  const [A, B] = us.env.top, sg = ext(us).sg, had = SHOCK.get(us);
  if (had && had.day === day && had.A === A && had.B === B && had.sg === sg && had.seed === us.seed) { let n = 0; for (const p of us.par) if (p.end === undefined) { if (had.ids[n] !== p.id) { n = -1; break; } n++; } if (n === had.ids.length) return had.o; }
  const L = live(us), o: Record<PartyId, number> = {}, d = rngFor(us, 'dayshock', 'nat', day).n(0, DAY_SD) * sg;
  for (const p of L) o[p.id] = p.id === A ? d / 2 : p.id === B ? -d / 2 : rngFor(us, 'dayshock', p.id, day).n(0, DAYQ_SD);
  SHOCK.set(us, { seed: us.seed, day, A, B, sg, ids: L.map((p) => p.id), o }); return o;
}
/** A legutóbb kért nap kilengése (egy választási nap minden versenye ezt kéri; a kulcsban minden bemenete benne van). */
const SHOCK = new WeakMap<UsState, { seed: string; day: number; A: PartyId; B: PartyId; sg: number; ids: PartyId[]; o: Record<PartyId, number> }>();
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
  if (c) { const e = c.eco; a[0] = clamp(AP.gdp * (e.growth - AP.gdp0) - AP.inf * Math.max(0, e.infl - e.target - AP.inf0) - AP.un * (e.unemp - e.nairu), AP.lo, AP.hi); a[1] = clamp(AP.sat * (c.satisfaction - x.sm), -AP.satMax, AP.satMax); }
  const since = us.fed.pres.p ? us.fed.pres.since : us.d0;
  a[2] = us.fed.pres.p ? AP.hon * dexp((-LN2 * Math.max(0, w.day - since)) / AP.honHalf) : 0;
  a[3] = us.fed.pres.p ? -Math.min(AP.wearMax, AP.wear * Math.max(0, (w.day - x.hold.d) / 365.25 - termYears(w, 'P'))) : 0; // a kopás a hatályos hosszúságú első ciklus után indul
  return r4s(a).map((v) => v || 0); // a negatív nulla kizárva: a mentés után is azonos
}
const apAim = (a: readonly number[]): number => { const x = a.reduce((s, v) => s + v, 0); return AP0 + x / (1 + Math.abs(x) / AP_HOLD); };
/** Az országos környezet célértéke a két tömb között (log-esély a `top[0]` javára): a megítélés az elnök pártja szempontjából. */
function envAim(w: World, us: UsState): number {
  const p = us.fed.pres.p, side = p === us.env.top[0] ? 1 : p === us.env.top[1] ? -1 : 0;
  return side * C_AP * (us.env.ap - AP_MID);
}
/** A megítélés gyorsan múló összetevőinek heti megmaradása (`AP_HALF`). */
const AP_FADE = AP_HALF.map((h) => dexp((-LN2 * 7) / h));
function week(w: World): void {
  const us = usOf(w); if (!us.x?.voters) return;
  const x = ext(us), E = us.env, r = rngV(w), [A, B] = E.top;
  const p = us.fed.pres.p; if (p !== x.hold.p) x.hold = { p, d: us.fed.pres.p ? Math.min(w.day, us.fed.pres.since) : w.day };
  for (let i = 0; i < 3; i++) E.apd[4 + i] = Math.abs(E.apd[4 + i]) < 0.02 ? 0 : E.apd[4 + i] * AP_FADE[i];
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
  if (w.countries.USA) x.sm = r4u(x.sm + (w.countries.USA.satisfaction - x.sm) * (1 - keep(AP.satHalf, 1 / 12)), r.f());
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
  const x = ext(us), P = pack(), r = rngV(w), { nc, cst, z } = P, V = x.V0, st = still(us);
  const de = rd('cty.de', us.cty.de), ds = rd('cty.ds', us.cty.ds), dx = rd('cty.dx', us.cty.dx), fade = 1 - keep(RES_HALF, 1);
  let mS = 0, wS = 0; for (let s = 0; s < NV; s++) { const q = us.st[s].pop || 1; wS += q; mS += q * us.env.st[s]; } mS /= wS; // az országos átlag nem tagállami sajátosság: elhalványul, de nem épül be
  for (let c = 0; c < nc; c++) {
    const a = r.n(0, DE_NOISE), b = r.n(0, DS_NOISE), u = r.f(), v = r.f(); if (cst[c] >= NV) continue;
    // a népességgel nem magyarázott kezdőnapi maradék lassan elhalványul, helyét a megye saját elmozdulása veszi át
    const res = x.sg * st.res[c];
    ds[c] = clamp(ds[c] * DS_KEEP + b, -0.23, 0.23); de[c] += ds[c] / 4 + a - fade * (res + de[c]) + ST_KEPT * (us.env.st[cst[c]] - mS);
    // népesség: a végzettség ott nő gyorsabban, ahová többen költöznek és ahol eleve több a diplomás; az összetétel ott változik gyorsabban, ahová több bevándorló érkezik, és ahol még egységesebb
    dx[2 * c] += DX_EDU * Math.max(0, 1 - dx[2 * c] / DX_EDU_CAP) * clamp(1 + DX_MIG * P.mig[c] + DX_LVL * z[c * KD], 0.2, 2) + (u - 0.5) * DX_EDU_VAR;
    dx[2 * c + 1] += DX_COMP * Math.max(0, 1 - dx[2 * c + 1] / DX_COMP_CAP) * clamp(1 + DX_INTL * P.intl[c] - DX_MIX * P.comp[c], 0.2, 2) + (v - 0.5) * DX_COMP_VAR;
  }
  for (let s = 0; s < NV; s++) us.env.st[s] = r4((1 - ST_KEPT) * us.env.st[s]);
  us.cty.de = wr('cty.de', de); us.cty.ds = wr('cty.ds', ds); us.cty.dx = wr('cty.dx', dx); settleOs(us, x, w.day); const kV = keep(V_HALF, 1); us.env.V = us.env.V.map((v, i) => r4(clamp(x.ref[i % 4] + (v - x.ref[i % 4]) * kV + r.n(0, V_SD), V[i] - V_MAX, V[i] + V_MAX))); bump(us);
}
/**
 * A kis pártok tagállami eltérésének éves lépése. A 2024-es egyéb szavazatarány részben annak az egy választásnak a sajátossága: a dokumentált sorban a tagállamok országoshoz mért eltérésének korrelációja a 2024-essel 0,16 és 0,82 közötti.
 * Ezért az eltérésnek a 13 választás (1976–2024) átlagától való része a többi kezdőnapi sajátossággal azonos ütemben (`RES_HALF`) elhalványul; az átlag marad. A szavazatokkal súlyozott országos középérték levonva: a minta változik, a kis pártok országos szintje ettől nem.
 */
let OS_GAP: number[] | null = null;
function settleOs(us: UsState, x: VotersExt, day: number): void {
  if (!x.os) return; OS_GAP ??= (() => { const Y = D.presYears(), R = Y.map((y) => { const q = D.presOthers(y); return q.st.map((v) => dlog(Math.max(1e-4, v) / q.us)); }), last = R[Y.indexOf(2024)]; const gap = last.map((v, s) => R.reduce((a, r) => a + r[s], 0) / R.length - v), W = last.map((_v, s) => D.presState(2024, s)!.t), all = W.reduce((a, b) => a + b, 0), mid = gap.reduce((a, v, s) => a + v * W[s], 0) / all; return gap.map((v) => v - mid); })();
  const k = keep(RES_HALF, 1), f = (1 - k) * keep(RES_HALF, Math.max(0, yearOf(day) - yearOf(us.d0) - 1)); for (let s = 0; s < NV; s++) x.os[s] = r4(x.os[s] + f * OS_GAP[s]);
}
/** A kis pártok várható aránya tagállamonként a nem elnöki választáson, a tagállam képviselőházi rendje szerinti átpártolás után. */
function minorShares(w: World): void {
  const us = usOf(w), x = ext(us), T = us.env.top, L = live(us).filter((p) => p.id !== T[0] && p.id !== T[1] && p.only === undefined), ids = [...T, ...L.map((p) => p.id)], pos = ids.map((id) => partyOf(us, id)!.pos), o: Record<PartyId, number[]> = {};
  for (const p of L) o[p.id] = []; if (L.length) for (let st = 0; st < NV; st++) { const s = baseShare(w, 'st:' + st, ids), R = us.st[st].hs > 0 ? raceRules(w, `H:${USPS[st]}-1`).gen : 'plur', d = desert(s, pos, R); L.forEach((p, i) => { o[p.id][st] = r4(d[2 + i]); }); }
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
/**
 * Egy dokumentált félidős országos elmozdulás (`e`, log-esély a `top[0]` javára) mozgósítási része. A félidős eredményben az országos hangulat és a kormányzó párt szavazóinak eltérő részvétele együtt áll; a kettőt a modell saját két
 * egyenlete osztja meg: az a megítélésbeli eltérés (`g`), amelynél a környezet egyensúlya (`C_AP`·g) és a mozgósítás (`MOB`) összege éppen a dokumentált elmozdulás. Új állandó nincs. A kezdőnapi megítélés nem használható (az adatcsomagban
 * nincs megítélési sor, a modell a semleges szintről indul): azzal a teljes félidős kilengés átkerült az elnökválasztási várakozásba. Ellenőrzés: 1978 és 2022 között a félidős képviselőházi kétpárti
 * elmozdulásnak átlagosan 41%-a maradt meg a következő elnökválasztásra (regresszió, 12 félidő, az adatcsomag eredményeiből); a megosztás után a 2026-osnak a kezdőnapon kb. 58%-a számít, és a `week` lépés bontja tovább.
 */
function midterm(w: World, us: UsState, e: number): number {
  const p = us.fed.pres.p; if (!p || !us.env.top.includes(p) || termYears(w, 'P') <= 0) return 0; const M = MOB * Math.min(1, -TO_KIND.mid), part = (g: number): number => M * (g / (1 + g / MOB_HOLD)); let a = 0, b = 200;
  for (let i = 0; i < 50; i++) { const g = (a + b) / 2; if (C_AP * g + part(g) < Math.abs(e)) a = g; else b = g; } return Math.sign(e) * part(a);
}
function init(w: World): void {
  const us = usOf(w), E = us.env, [A, B] = E.top, pa = partyOf(us, A), pb = partyOf(us, B); if (!pa || !pb) return; // pártok nélküli váz (alacsonyabb szintű tesztek)
  const { V, ref } = fitIdeals(pa.pos, pb.pos), img: Record<PartyId, Img> = {}, c = w.countries.USA; E.V = V; for (const p of live(us)) img[p.id] = r4s(imgOf(p.pos));
  const d0 = sub(img[A], img[B]).map(r4), pr = us.fed.pres, e0 = r4(D.leanEnv2026().e);
  const x: VotersExt = { E: { ...img }, M: Object.fromEntries(live(us).map((p) => [p.id, img[p.id].slice()])), a0: d0, e0: d0.slice(), sg: 1, lv: 0, V0: V.slice(), ref, e: e0, q: {}, nd: [], c: {}, cl: {}, fr: {}, sm: AP.sat0, hold: { p: pr.p, d: pr.p ? Math.min(pr.since, w.day) : w.day }, tr0: r4(c?.eco.trust ?? 0.5), d0: r4(gap(pa.pos, pb.pos)), pm: openings(w), sv: {} };
  (us.x ??= {}).voters = x; for (const p of live(us)) if (p.id !== A && p.id !== B) x.q[p.id] = 0;
  E.st = new Array<number>(NST).fill(0); E.sl = new Array<number>(NST).fill(0); E.pid = PID0; E.to = 0; E.d = w.day; E.h = []; E.apd = [0, 0, 0, 0, 0, 0, 0, 0]; E.apd = approvalParts(w, us); E.ap = r4(apAim(E.apd));
  if (w.day > electionDay(2026)) x.e = r4(x.e - midterm(w, us, x.e));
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
  const us = usOf(w), x = ext(us), C = ctx(us), Y = layer(us, C, 'st'), [A, B] = us.env.top, oth = D.presOthers(2024);
  const minor = live(us).filter((p) => p.id !== A && p.id !== B && !(p.only !== undefined && p.only >= NV)); if (!minor.length) return;
  const nat = minor.filter((p) => p.only === undefined), og = (p: UsParty): number => Math.max(p.org, 0.002), so = nat.reduce((s, p) => s + og(p), 0) || 1, aim: Record<PartyId, number> = {}, pos = [partyOf(us, A)!.pos, partyOf(us, B)!.pos, ...minor.map((p) => p.pos)];
  for (const p of nat) aim[p.id] = ((2 / 3) * oth.us * og(p)) / so;
  for (const p of minor) if (p.only !== undefined) { let n = 0, k = 0; for (const h of D.chamberInfo()) if (h.st === p.only && h.totals2027) { const by = h.totals2027.by as Record<string, number>; for (const q of keys(by)) { n += by[q]; if (q === p.code) k += by[q]; } } aim[p.id] = Math.max(0.003, n > 0 ? 0.7 * (k / n) : 0.003); }
  const ot = minor.map((p) => layerO(us, C, 'st', null, p.id));
  const base = minor.map((p, j) => Array.from({ length: NV }, (_, s) => (lives(p, s) ? ot[j][s] * dexp(AQ_ORG * dlog(clamp(us.st[s]?.org[p.id]?.s ?? p.org, 0.01, 1)) + AQ0 - 1.2 * p.dis) : 0))), pA = Array.from({ length: NV }, (_, s) => expit(Y.L[s]));
  // tagállamonként az országosan működő kis pártok együttes aránya is a dokumentált egyéb szavazathoz igazodik (ugyanazzal a kétharmados résszel)
  const os = new Array<number>(NV).fill(0), goal = Array.from({ length: NV }, (_, s) => Math.max(0.002, (2 / 3) * oth.st[s])), wide = minor.map((p) => p.only === undefined);
  for (let it = 0; it < 24; it++) {
    const got = minor.map(() => 0), W = minor.map(() => 0), f = minor.map((p) => dexp(x.c[p.id] ?? 0)); let e = 0;
    for (let s = 0; s < NV; s++) {
      const p0 = pA[s], k = dexp(os[s]), sh = [p0, 1 - p0, ...minor.map((_p, j) => f[j] * base[j][s] * (wide[j] ? k : 1))], t = sh.reduce((a, b) => a + b, 0), d = desert(sh.map((q) => q / t), pos, 'plur'); let g = 0;
      minor.forEach((p, j) => { if (!lives(p, s)) return; W[j] += Y.vt[s]; got[j] += Y.vt[s] * d[2 + j]; if (wide[j]) g += d[2 + j]; }); if (g > 0) { const y = dlog(goal[s] / g); e = Math.max(e, Math.abs(y)); os[s] = clamp(os[s] + y, -5, 5); }
    }
    minor.forEach((p, j) => { const y = dlog(aim[p.id] / Math.max(1e-9, got[j] / W[j])); e = Math.max(e, Math.abs(y)); x.c[p.id] = r4(clamp((x.c[p.id] ?? 0) + y, -12, 12)); });
    if (e < 0.003) break;
  }
  x.os = r4s(os);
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
  const us = usOf(w), C = ctx(us), plan = level === 'cd' ? planAt(us, w.day) : null, Y = layer(us, C, level, plan), by: StCtx[] = [], P = pack(), S = (s: number): StCtx => (by[s] ??= stCtx(us, C, s, 'pres', w.day, undefined, 0, 0, false));
  const stu = level === 'cty' ? P.cst : level === 'su' || level === 'sl' ? D.unitStates(level === 'su' ? 'sldu' : 'sldl') : null, off = level === 'cd' ? cdMap(us, C, plan!).off : null;
  let a = 0, b = Y.n; if (st !== undefined) { if (level === 'cty') [a, b] = D.leanStateCountyRange(st); else if (level === 'cd') { a = off![st]; b = off![st + 1]; } else if (level !== 'st') [a, b] = D.unitRange(level === 'su' ? 'sldu' : 'sldl', st); else { a = st; b = st + 1; } }
  const out = new Float32Array(b - a); let s = 0;
  for (let i = a; i < b; i++) { if (off) while (off[s + 1] <= i) s++; else s = stu ? stu[i] : i; const X = S(s); out[i - a] = X.t ? 2 * expit(X.t.m + X.d) - 1 : 2 * expit(C.nat + X.om * (Y.L[i] + (level === 'su' || level === 'sl' ? tilt(us, s, level, i) : 0) - C.nat) + Y.k[i] * X.d) - 1; }
  return out;
}
/** A szerkezeti alapérték környezet nélkül: a `top[0]` aránya a kétpárti szavazatból egy szint minden egységére (a kezdőnapon az adatcsomag 2024-es értéke); `NaN`, ahol nincs elnökválasztási alapérték. A réteghez kötve megmarad: csak olvasható. */
export function baseShares(w: World, level: 'st' | 'cty' | 'cd' | 'su' | 'sl'): Float64Array {
  const us = usOf(w), C = ctx(us), Y = layer(us, C, level, level === 'cd' ? planAt(us, w.day) : null); return (Y.sh ??= Y.L.map((v, i) => (Y.w[i] > 0 ? expit(v) : NaN)));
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
on('load', 'voters', (w) => { const us = usOf(w), x = us.x?.voters; if (!x && partyOf(us, us.env.top[0]) && partyOf(us, us.env.top[1])) init(w); else if (x) { x.sm ??= AP.sat0; x.V0 ??= us.env.V.slice(); x.pm ??= openings(w); x.sv ??= {}; } });
on('week', 'voters', week);
on('month', 'voters', month);
on('year', 'voters', year);
on('party', 'voters', parties);
// a szerkezeti számítás bemenetei között nincs beosztás: a körzetek rétege a beosztás tárgyához és oszlopaihoz kötött (`cdMap`), az eszménypontjaik a számlálóhoz (`unitIdeal`), ezért a számítás megmarad
on('plan', 'voters', (w) => { const us = usOf(w); if (us.x?.voters) us.vv++; });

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
