/**
 * A Kongresszus: megalakulás és vezetés (házelnök, többségi és kisebbségi vezetők, frakciók), bizottságok, törvényhozási ügyek a benyújtástól az elnöki aláírásig vagy vétóig,
 * vitalezárás a Szenátusban, a vétó felülbírálása, kinevezések megerősítése, a szövetségi költségvetési folyamat (előirányzatok, átmeneti finanszírozás, kormányzati leállás,
 * adósságplafon), felelősségre vonás (csak kitalált tisztségviselő ellen), intézményi szabályok módosítása.
 *
 * Szavazás: az ügy vágópontja a fő tengelyen; a tagok álláspontja a pártjuk (kitalált tagnál az áramlatuk és saját irányuk) szerint – valós tag egyéni szavazata nincs tárolva
 * és megjelenítve, az eredmény csoportonként összesítve áll (`UsMeasure.v`; önálló cella csak legalább öt taggal vagy csupa kitalált taggal, és valós tagot tartalmazó cella nem lehet egyhangú: az a legkisebb másik cellával összevonva áll). Valós tagnál nincs távolmaradás.
 * Az elnök aláírása vagy vétója a hivatal aktusa: az elnök pártjának programjából és az ügy irányából számolt szabály (`signOrVeto`); ha az elnök a játékos, a döntés az övé.
 * Normaszegő lépés (pl. a vita lezárásának egyoldalú átírása válsághelyzetben) kockázata nulla, amíg a döntő tisztséget valós személy tölti be.
 * A leállás a finanszírozási határidő elmulasztásából következik, és engedmény révén ér véget (a felek közvélemény szerinti felelőssége és a hátralévő kitartás alapján).
 *
 * Írt mezők: `fed.cong`, `fed.ctl`, `fed.lead`, `fed.com`, `fed.msr`, `fed.done`, `fed.pol`, `fed.bud`, `fed.imp`; saját kiegészítő állapot: `us.x.congress`.
 * Események: `init` (a 120. Kongresszus megalakulása a dokumentált jelöltekkel), `seated` (`B:cong`: új Kongresszus; egyedi helyek: vezetők és többség frissítése), `day` (esedékes ügyek),
 * `week` (napirend: új ügyek a többség programjából és a helyzetből), `month`, `year` (pénzügyi év naptára), `due:fund`, `due:debt`, `ruling`, `resume`.
 *
 * Bizottsági tagság (`fed.com[].m`): a kezdőnapon a 119. Kongresszus dokumentált tagjai a dokumentált sorrendben. Új Kongresszus megalakulásakor (és csak akkor) egyetlen, meghatározott lépés osztja újra a helyeket:
 * a folytatólagosan tag személyek megtartják a helyüket, a zsugorodó oldal legrövidebb szolgálatú tagjai kiesnek, a szabad helyekre kizárólag kitalált tag kerül. Közben csak törlés van: aki a kamarából távozik vagy
 * frakciót vált, aznap elveszti a helyeit, az utódja nem örököl semmit. Valós személy a modellben soha nem kap új bizottsági helyet vagy elnökséget, és a tagságából semmilyen egyéni álláspont nem következik.
 *
 * Megjegyzések a megvalósításhoz:
 *  - A szavazási modell soha nem számol egyéni szavazatot: a tagok csoportokba (`Cluster`) vonva szerepelnek, csoportonként egy várható igenarány és egy közös sorsolás van. A valós tagok a pártjuk
 *    irányával számítanak; a Voteview-becslések (DW-NOMINATE) kizárólag a párt szóródásaként, személytől elválasztva, a csoporton belüli összesítésben jelennek meg.
 *  - A modulsorban később álló modulok felé (evolution.ts, scotus.ts, executive.ts) értesítés megy: `law` (lezárt ügy), `crisis` (`debt:<pénzügyi év>`, `shut:<pénzügyi év>`, `end:debt`, `end:shut`).
 *  - A bírósági döntések szakpolitikai következményét a scotus.ts, a federalism.ts vagy az executive.ts írja be az `applyPolicy` hívásával; a `ruling` értesítés itt csak a megsemmisített törvény ügyét jelöli meg.
 *  - Alkotmánymódosítás elfogadott javaslatát, a felvett tagállamot és a törvénnyel módosított intézményi szabályt (`rule`) az evolution.ts viszi tovább a hatálybalépés napján; ez a modul csak a Szenátus saját
 *    ügyrendjét (vitalezárás, egyeztető eljárás) írja át az elfogadásakor (rules.ts: setRule).
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, DOMAINS, UNKNOWN, VACANT, type MeasureKind, type MeasureResult, type MeasureStage, type OfficeKey, type Pid, type UsCommittee, type UsMeasure, type UsParty, type UsPerson, type UsState } from './types.ts';
import { dexp } from '../core/dmath.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import type { Rng } from '../core/rng.ts';
import { type Basis, clamp, clamp01, expit, hashClose, hashOpen, keys, logit, r4, rngFor, usOf } from './util.ts';
import { note, on } from './hooks.ts';
import { checker } from './check.ts';
import { count, int, isReal, num, pct, usLog } from './log.ts';
import { realNameIn } from './realkeys.ts';
import { OF, kindOf, parseOffice } from './office.ts';
import * as D from './data.ts';
import { schedule, unschedule } from './calendar.ts';
import { congressStart, electionDay, fedNum, fedRule, setRule, type FedKey } from './rules.ts';
import { caucusOf, heldStamps, holder, officeOf, vacate, type Tally } from './seats.ts';
import { bump, giOf, isFict, ownPos, traits } from './people.ts';
import { caucusWith, currentNow, currents, discredit, dist, groupOf, label, live, mainAxis, polarisation, publicIdeal, pushCurrent } from './parties.ts';
import { DOMAIN_AXES, nudge } from './voters.ts';

// ================================================================ hangolható állandók (mind modellfeltevés)

/**
 * A szavazási modell súlyai. Mérce: a dokumentált névszerinti szavazások pártfegyelme (a mai Kongresszusban a pártvonal szerinti szavazás 90% feletti), a vitalezárási indítványok sikeressége
 * (az adatcsomag `clotureCounts` táblája) és az évi 8–14 jelentős ügy.
 */
const VOTE = {
  /** a térbeli különbség súlya (a négyzetes veszteség különbsége × ez a szám = logit) */
  space: 60,
  /** a benyújtó tömb támogatása és a másik tömb ellenállása a mai programtávolságnál */
  own: 1.1, opp: 1,
  /** a frakciófegyelem: a párt középső tagjának állásfoglalása ennyivel húzza a többit */
  whip: 1.1,
  /** a régen rendezett terület megújításának kétpárti igénye (logit), és hogy hány év után kezd nőni, illetve hány év alatt telik be */
  need: 1.3, needFrom: 1, needSpan: 6,
  /** a tömbök állásfoglalásának ügyenkénti és szavazásonkénti bizonytalansága (szórás, logit) */
  shock: 0.45, stage: 0.18,
  /** a szenátusi vitalezárásnál a többség fegyelme és a kisebbség ügyrendi ellenállása */
  clMaj: 0.5, clMin: 0.35,
  /** intézményi ügyek (módosítás, felvétel, szabály): az irány súlya */
  inst: 9,
  /**
   * intézményi ügyek: az országos támogatottság (log-esély) súlya minden tömb szavazatában. Mérce (közismert, nincs az adatcsomagban): a 20. században elfogadott módosítások széles, pártokon átívelő támogatottság mellett
   * kaptak kétharmadot, az 1995 óta szavazásra bocsátott, 60% alatti vagy pártos támogatottságúak nem. Mért érték (24 mag, a kezdőnapihoz közeli megoszlás, tests/usa-congress.test.ts): 78%-os, pártok közti
   * támogatottságnál a javaslatok nagyjából harmada (24-ből 7) éri el mindkét házban a kétharmadot, 55%-os pártosnál egy sem
   */
  pub: 0.72,
} as const;
/**
 * Kinevezések: a megerősítés logitja az elnök tömbjében és a másik tömbben. Mérce: az adatcsomag kabinetjelölési táblája (1977–2026: a jelölések kb. 95%-át megerősítették) – a bírói jelöltnél (`oppJ`) a vita élesebb: mai
 * programtávolságnál és ellenzéki többségnél a két párt közötti középen álló jelöltet a szavazások 65–72%-ában, a párt programjánál állót 20–25%-ában erősítik meg, 0,6-szeres programtávolságnál 82–95%-ukat (szerkesztett
 * Szenátus, 45–49 elnökpárti hely, 40-40 kísérlet). Közismert háttér (az adatcsomag csak a megerősítetteket közli): az ellenzéki Szenátusok az 1990-es évekig a legtöbb jelöltet megerősítették, 2016-ban a tárgyalást is megtagadták.
 */
const NOM = { own: 3.2, oppC: 0.55, oppJ: -0.5, oppVP: 0.9, far: 5, shock: 0.6 } as const;
/** A szövetségi szakpolitika elmozdulásának korlátja egy törvénnyel (a 0…1 skálán) és az elnöki rendelettel. */
const STEP = { law: 0.13, recon: 0.12, eo: 0.05 } as const;
/**
 * Napirend. `rate`: az új ügyek heti gyakorisága egységnyi súlyozott programtávolságnál (mérce, a megbízás célértéke, nem dokumentált adat: évi 8–14 jelentős ügy a költségvetési ügyekkel együtt); `msg`: a kevés eséllyel induló, a program
 * felmutatását szolgáló ügyek súlya a sikeresekhez képest; `cool`, `coolFail`: ennyi napig nem kerül elő újra egy terület elfogadás, illetve kudarc után.
 */
const AGENDA = { rate: 3, msg: 0.12, cool: 270, coolFail: 230, live: 9 } as const;
/** A területek közéleti súlya a napirenden (modellfeltevés: a jelentős törvények területi megoszlásához közelít). A sorrend: DOMAINS. */
const SALIENCE: readonly number[] = [1.2, 0.9, 1.1, 0.7, 0.6, 0.9, 0.5, 0.45, 1.1, 0.7, 0.5, 0.45];
/**
 * A túllövés ellenhatása (termosztatikus közvélemény): a közvélemény állásán túli elmozdulás hossza × átlagos távolsága × ez a szorzó pontban csökkenti az elnöki megítélés 6. összetevőjét.
 * Mérce: az elnök pártjának félidős vesztesége a Képviselőházban (dokumentált átlag 25,6 hely, 1946–2026).
 * A félidős mérleget a választói modell mozgósítási tagjával (voters.ts: MOB) együtt hangoltuk, a mért értékek ott állnak: a szorzó nagyobb a korábbi 900-nál, mert a megítélésnek már nincs a semlegesnél alacsonyabb alapszintje, így a félidős veszteség nagyobb része a kormányzat tényleges lépéseiből ered. Egy törvény legfeljebb 5 pontot von el.
 */
const OVERSHOOT = 1600;
/** Ekkora felgyűlt ellenhatásnál (pont) feleződik az újabb túllövés hatása (modellfeltevés; mérce: a félidős veszteség szórása, dokumentált 20,9 hely, és az országos elmozdulás 2,5–5 pontos sávja). */
const SATURATE = 9;
/**
 * A finanszírozási viták. `fight`: egy vétóképes tömb kitartásának alapesélye határidőnként (logit), `polar`: a programtávolság, `radical`: a radikális stílus súlya, `fatigue`: az egy éven belüli leállás utáni
 * óvatosság, `near`: a közeli választás visszafogó hatása. Mérce: 1977–2026 között nagyjából minden negyedik–ötödik pénzügyi évben volt leállás (az adatcsomag `shutdowns` táblája: 13 leállás, 1–76 nap).
 */
/* `base` korábban −1,8 volt: azzal a pénzügyi évek 13,5%-ában volt leállás (6 mag, 100-100 év), a dokumentált arány 20%. */
const FIGHT = { base: -1.4, polar: 2.2, radical: 2.6, fatigue: 0.9, near: 0.8, weight: 4.5 } as const;
/**
 * Az adósságplafon vitája. `fight`: a kitartás esélytöbblete a finanszírozási vitához képest (logit; a plafonnál gyakoribb a követelés, mert a határidő távolabb van), `give`, `near`: a kitartó tömb engedésének alapja és a határidő
 * közeledésének hatása (logit), `last`, `from`: a határidő napján kitalált vezetésű tömbnél a további kitartás esélye egységnyi elszántságra és az elszántság küszöbe, `sev0`, `sev`: a mulasztás kezdő súlyossága és napi kétszeri
 * lépésének növekménye, `late`: a mulasztás alatt az engedés esélye lépésenként, `ap0`, `ap`: a megítélés vesztesége pontban a mulasztás napján és lépésenként. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): 1960 óta
 * több mint hetven emelés vagy felfüggesztés, köztük néhány (1995–96, 2011, 2013, 2023) éles vita, fizetésképtelenség egy sem. Mért érték (8 mag, 100-100 év): 100 évenként 11 vita, 800 év alatt egyetlen, egynapos mulasztás.
 */
const BRINK = { fight: 1.4, give: 0.4, near: 2.4, last: 0.1, from: 0.8, sev0: 0.5, sev: 0.08, late: 0.55, ap0: 3, ap: 1.4 } as const;
/** Az engedmény esélye próbálkozásonként (logit): alap, a kitartás súlya, a felelős fél költsége és az eltelt napok hatása. Mérce: a dokumentált leállások hossza (középérték 4–6 nap, a leghosszabb 76). */
const YIELD = { base: -0.6, grit: 1.5, cost: 0.22, days: 0.03 } as const;
/** A leállás napi hatása az elnöki megítélés 5. összetevőjére (pont), a kitartó ellenzék pártjára (log-hasznosság) – modellfeltevés: a 2013. és 2018–19. évi leállás idején néhány pontos, elmúló visszaesés. */
const BLAME = { ap: 0.16, p: 0.0012 } as const;
/** A költségvetés elfogadásának kétpárti alaphajlandósága (logit): átmeneti finanszírozás, éves előirányzatok (fordulónként nő), adósságplafon. Mérce (közismert, nincs az adatcsomagban): a tizenkét törvény ritkán, az évek kevesebb mint tizedében készül el október 1-jéig. */
const FUND = { cr: 2.5, approp: -0.75, round: 0.85, debt: 1.9, appShock: 0.8 } as const;
/**
 * A szövetségi költségvetés mozgása a GDP arányában: a bevétel és a kiadás válasza a szakpolitikai állásra (egységnyi elmozdulásra), a munkanélküliségre, valamint a magas adósság kiigazító hatása
 * (a `debt0` fölötti adósságarány egységére, a két oldalon megosztva). Modellfeltevés; a kezdőszint az adatcsomag (OMB) becslése.
 */
const FISCAL = { tax: 0.09, welfare: 0.05, health: 0.05, unemp: 0.45, debt0: 1.25, stab: 0.07, speed: 1 / 24, extra: 150 } as const;
/**
 * A kiegyensúlyozott költségvetés szövetségi előírása (`fed.bal` = `y`). `pace`: a hiány évi legnagyobb leépítése a GDP arányában (átmeneti idő: a mai hiány kb. hat-hét év alatt tűnik el), `left`: a kiigazítás bevételi oldalának függése a
 * kormányzó pártok adóprogramjától (a states.ts tagállami kiigazításával azonos), `fade`: az előírás megszűnte után a kiigazítás havi leépülése. Mentesség visszaesésben, mindkét ház háromötödével, a pénzügyi év végéig: `slack` ettől a
 * munkanélküliségi többlettől merül fel; `own`, `opp`: az elnök tömbjének és a másik tömbnek a támogatása (logit), `deep`: a visszaesés mélységének súlya. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): az 1995-ben és 1997-ben
 * szavazásra bocsátott szöveg hétéves átmenettel és háromötödös felmentéssel számolt; 2008–09-ben és 2020-ban a válságkezelő kiadásokat a két párt nagy része megszavazta.
 */
const BALANCE = { pace: 0.009, left: 1.7, fade: 1 / 60, slack: 0.01, own: 1.2, opp: -1, deep: 60, need: 0.6 } as const;
/**
 * Felelősségre vonás, kizárólag kitalált tisztségviselő ellen, ellenzéki képviselőházi többség mellett. `rate`, `from`: havi kockázat egységnyi botránysúlynál és a küszöb (miniszter, alelnök, bíró). Az elnöki hivatalnál az ügy súlya a betöltő
 * folyamatban lévő botránya, egy bírósági döntés nyílt megtagadása (`defy` a megtagadás súlyánként), egy képviselőházi vizsgálat akadályozása (`OBSTR`) és a bíróság által sorozatban megsemmisített saját rendeletek: egy-két elvesztett per a
 * szokásos hatásköri vita része, ezért csak a `free` fölötti (egyéves felezéssel halványuló) darabszám számít, `struck` súllyal. `pRate`, `pFrom`: a havi kockázat és a küszöb; `yes`, `yesK`: a vádat képviselő tömb támogatásának alapja és
 * az ügy súlyának szorzója (logit) a Képviselőházban; `yesS`, `yesKS`: ugyanez a Szenátusban, ahol a tömb tagjai bírói szerepben, az ügy súlya szerint nagyobb arányban válnak le.
 * `alone`: levonás, ha a tömb egymaga is elérné a kétharmadot: a szavazat ekkor nem állásfoglalás, hanem maga az elmozdítás (1868-ban a helyek 83%-ával is a tömb 22%-a a felmentésre szavazott, és egy szavazat hiányzott); így elmozdítás csak súlyos
 * ügyben valószínű. `own`, `ownK`: az érintett saját tömbjének támogatása mindkét házban (1998-ban a tagjai 2%-a, 2019-ben egyik sem, 2020-ban 2%-a, 2021-ben a képviselők 5, a szenátorok 14%-a szavazott ellene).
 * Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a vádat képviselő párt képviselőinek 98–100%-a szavazott igennel 1998-ban, 2019-ben és 2021-ben, a szenátoraié 1868-ban 78%, 1999-ben 82–91%, 2020-ban és 2021-ben 100%;
 * 1868 óta négy elnöki vádemelés volt, mind ellenzéki Képviselőház alatt, elmozdítás egy sem. A négy eset alapja: hivatali törvény megsértése, hamis tanúzás és akadályozás, a Kongresszus akadályozása, felkelésre buzdítás, egyik sem bíróság
 * által megsemmisített rendelet.
 */
const IMPEACH = { rate: 0.09, from: 0.35, pRate: 0.45, pFrom: 0.12, struck: 0.12, free: 2, defy: 0.5, yes: 0.5, yesK: 3.4, yesS: -0.6, yesKS: 5.5, own: -6.5, ownK: 5.2, alone: 1.2 } as const;
/**
 * A képviselőházi vizsgálat és az akadályozása. Ellenzéki többségnél a vizsgálat havi esélye `rate`, amelyet a két éven belül megsemmisített saját rendeletek (`struck` darabonként) és a kormányzat kitalált tagjainak botránya (`bad`) növel; a
 * hivatal annál valószínűbben tagadja meg az iratok kiadását, minél gyengébb a pártja jogállami elkötelezettsége (`law`) és a betöltő feddhetetlensége (`integ`), `no` a kiindulás. `sev`, `sevK`: az akadályozás súlya ugyanebből, `sd` a szórása;
 * a súly egyéves felezéssel halványul (az ügyet bíróság vagy egyezség rendezi). Kizárólag kitalált elnöknél. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): az elnöki vádemelések száma, lásd `IMPEACH`. Mért érték (24 mag, 100-100 év): száz évenként 2,8 vádemelés, ellenzéki Képviselőházzal töltött száz évre 6,1; 67 vádemelésből 1 elmozdítás.
 */
const OBSTR = { rate: 0.017, struck: 0.6, bad: 1.5, no: 0.95, law: 0.7, integ: 0.5, sev: 0.2, sevK: 0.6, sd: 0.12 } as const;

/**
 * A bizottsági kapu: `chair` a kitalált elnök saját mutatójának súlya a többségi oldal középső tagjáé mellett, `noise` a döntés bizonytalansága (szórás, logit), `law`, `nom`, `vp` a továbbküldéshez szükséges
 * mutató. Modellfeltevés; mérce: a Kongresszusonként elfogadott jelentős törvények száma (a megbízás célértéke) és az adatcsomag táblája szerint a kabinetjelölések kb. 95%-os megerősítése (lásd VOTE és NOM). A küszöbök megegyeznek a korábbi, kamaraszintű kapuéval.
 */
const GATE = { chair: 0.3, noise: 0.35, law: -0.15, nom: -1.1, vp: -2 } as const;
/**
 * A bizottsági helyek elosztása kitalált tagok között: `sen` a kamarai szolgálati idő súlya a keresettség arányában, `int` a területek iránti érdeklődésé (a saját irány távolsága a semleges középtől), `st` a tagállam
 * gazdasági szerkezetéé, `luck` az egyéni eltérésé, `load` a már meglévő helyek levonása; `cap` a terhelési korlát körönként (a képviselőházi kizárólagos bizottság két helynek számít): előbb a hely nélküli és
 * kevéssé terhelt tagok kapnak, a harmadik, illetve hatodik helyre csak a maradékból kerül sor. Modellfeltevés; mérce: a 119. Kongresszus dokumentált eloszlása (adatcsomag: képviselőnként 1–4, átlagosan 2, szenátoronként 2–6, átlagosan 4 hely).
 */
const SEATING = { sen: 1.4, int: 2.2, st: 0.35, luck: 0.4, load: 0.45, cap: { H: [2, 3, 4], S: [4, 5, 6] } } as const;
/** A rangidős tag mellőzése az elnök kiválasztásakor: ekkora távolság fölött a párt programjától (a kitalált tagok kb. egyhatoda áll ilyen messze) és ekkora eséllyel, azaz a kinevezések kb. 5–8%-ában (modellfeltevés; közismert, nincs az adatcsomagban: a szolgálati idő elvétől ritkán térnek el). */
const PASS = { far: 0.12, p: 0.35 } as const;
/**
 * A kitalált bizottsági elnök előnyei: évente ennyivel nő az ismertsége (a rangidős kisebbségi tagé feleennyivel; a people.ts havi mozgása visszahúzza a tisztség szokásos szintjére, így a többlet tartósan legfeljebb
 * néhány század), a kampánykasszája `wc` felé közeledik, és a pártvezetői posztok betöltésekor `lead` többletet kap. Modellfeltevés; mérce (a race.ts dokumentált sávja): a race.ts egyensúlyban lévő újraválasztási arányai, amelyeket ez érdemben nem mozdít el.
 */
const CHAIR = { fame: 0.012, wc: 0.5, lead: 0.15 } as const;

/** A szövetségi szakpolitika kiinduló állása területenként (0 = bal/nyitott, 1 = jobb/szigorú pólus): modellfeltevés a 2025–2026-os jogszabályi helyzet durva besorolása alapján; nem dokumentált mérőszám. */
const POL0: readonly number[] = [0.64, 0.56, 0.5, 0.52, 0.57, 0.6, 0.6, 0.57, 0.68, 0.57, 0.5, 0.55];
/** Az utolsó jelentős szövetségi törvény éve területenként (modellfeltevés, közismert tények alapján; a megújítási igény kezdőértékéhez). */
const LASTLAW: readonly number[] = [2025, 2025, 2022, 2015, 2014, 2022, 2022, 2022, 2025, 2018, 2022, 2022];
/** A vitalezárás nélküli költségvetési egyeztető eljárásban rendezhető területek sorszámai: adó, jóléti ellátások, egészségügy. */
const BUDGETARY: readonly number[] = [0, 1, 2];

/** A területek megnevezése és a javaslatok tárgya irányonként [balra, jobbra, kétpárti megújítás] (általános megnevezések; valós törvény nevét nem viselik). */
const TOPIC: readonly { n: string; l: string; r: string; b: string }[] = [
  { n: 'adózás', l: 'a magas jövedelmek és a vállalatok adójának emelése', r: 'a jövedelem- és vállalati adók csökkentése', b: 'az adószabályok egyszerűsítése' },
  { n: 'jóléti ellátások', l: 'a családi és szociális ellátások bővítése', r: 'a jóléti ellátások feltételeinek szigorítása', b: 'a nyugdíj- és szociális programok megújítása' },
  { n: 'egészségügy', l: 'a közösségi egészségbiztosítás kiterjesztése', r: 'a piaci egészségbiztosítás szerepének növelése', b: 'az egészségügyi programok megújítása' },
  { n: 'oktatás', l: 'a szövetségi oktatási támogatások növelése', r: 'az iskolaválasztás szövetségi támogatása', b: 'a köz- és felsőoktatási programok megújítása' },
  { n: 'munkaügy', l: 'a minimálbér emelése és a szervezkedési jog erősítése', r: 'a munkaügyi szabályok lazítása', b: 'a munkaerő-képzési programok megújítása' },
  { n: 'energia és környezet', l: 'a kibocsátáscsökkentés és a tiszta energia támogatása', r: 'az energiatermelés engedélyezésének könnyítése', b: 'az energiahálózat és az engedélyezés korszerűsítése' },
  { n: 'fegyvertartás', l: 'a fegyvervásárlás szigorúbb ellenőrzése', r: 'a fegyverviselési jogok kiterjesztése', b: 'a fegyveres erőszak megelőzésének támogatása' },
  { n: 'reprodukciós jogok', l: 'a terhességmegszakításhoz való hozzáférés szövetségi védelme', r: 'a terhességmegszakítás szövetségi korlátozása', b: 'az anyák egészségügyi ellátásának javítása' },
  { n: 'bevándorlás', l: 'a legális bevándorlás és a rendezett jogállás bővítése', r: 'a határvédelem és a kiutasítás szigorítása', b: 'a vízumrendszer korszerűsítése' },
  { n: 'büntető igazságszolgáltatás', l: 'a büntetési tételek enyhítése és a rendőrségi elszámoltatás', r: 'a büntetések szigorítása és a rendvédelem bővítése', b: 'a visszaesést csökkentő programok megújítása' },
  { n: 'választási szabályok', l: 'a szavazáshoz való hozzáférés szövetségi garanciái', r: 'a választói azonosítás szövetségi előírása', b: 'a választási rendszerek biztonságának támogatása' },
  { n: 'polgári jogok', l: 'a hátrányos megkülönböztetés tilalmának kiterjesztése', r: 'a lelkiismereti és vallási kivételek bővítése', b: 'az adatvédelmi jogok szabályozása' },
];

// ================================================================ saját tárolt állapot

/** Vezetői poszt adatai: `p` a párt, `s` az eredet (dokumentált; `pend`: a kezdőnap előtti bejelentésből következő vetítés, csak a 120. Kongresszusban; `cont`: a posztját új Kongresszusban is megtartó valós vezető; szimulált), `d` a kezdet. */
export interface LeadInfo { p: PartyId; s: LeadBy; d: number }
export type LeadBy = 'doc' | 'pend' | 'cont' | 'sim';
/** A vezetői posztok eredetének felirata (a felülethez). */
export const LEADBY_HU: Readonly<Record<LeadBy, string>> = {
  doc: 'dokumentált betöltő', pend: 'vetítés a kezdőnap előtti bejelentésből a 120. Kongresszusra', cont: 'szimulált folytatás: a hivatalban lévő vezető megtartja a posztját (nem dokumentált tény az új Kongresszusról)', sim: 'szimulált (kitalált vezető)',
};
export interface CongressExt {
  /** az ügyek sorszáma; a legközelebbi esedékesség napja (0 = nincs folyamatban lévő ügy) */
  n: number; next: number;
  /** területenként az utolsó jelentős törvény napja, és eddig a napig nem kerül új ügy napirendre */
  ls: number[]; cd: number[];
  /** az a pénzügyi év, amelyben utoljára volt költségvetési egyeztető eljárás (0 = még nem) */
  rec: number;
  /** a vezetői posztok adatai (kulcs: fed.lead) */
  lead: Record<string, LeadInfo>;
  /** a finanszírozási és az adósságplafon-vitában kitartó tömbök (párt → kitartás) */
  fight: Record<PartyId, number>; dfight: Record<PartyId, number>;
  /** az elnöki hivatal elleni utolsó eljárás lezárásának napja (bizottsági lezárás, képviselőházi elutasítás vagy szenátusi felmentés) */
  impd?: number;
  /** az érintett botrányának súlya az eljárás lezárásakor: ugyanabból az ügyből csak az e fölötti rész ad alapot újabb eljárásra */
  imps?: number;
  /** a képviselőházi vizsgálat akadályozása az elnöki hivatal részéről [nap, kezdeti súly] */
  ob?: [number, number];
  /** a folyó pénzügyi évben már lejárt átmeneti megoldások száma; az utolsó leállás vége */
  round: number; sd: number;
  /** a kiadások és bevételek kezdőszintje (a GDP arányában) és a kezdőnapi szakpolitika */
  b0: [number, number]; pol0: number[];
  /** a kiegyensúlyozott költségvetés előírása miatti kiigazítás [bevételi többlet, kiadási csökkentés] a GDP arányában, és a mentesség vége (nap) */
  bal?: [number, number]; wv?: number;
  /** a két vezető párton kívüli pártok frakcióválasztása (melyik tömbhöz tartoznak; önmaguk: egyikhez sem) */
  cau?: Record<PartyId, PartyId>;
  /** a játékos szavazatai és elnöki döntései ügyek szerint */
  me?: Record<string, 0 | 1>;
  /** a folyamatban lévő intézményi ügyek országos támogatottsága (ügy → 0…1; csak ha a benyújtó megadta) */
  pub?: Record<string, number>;
  /** Kongresszusonkénti összesítés: [sorszám, egységes kormányzás (1/0), benyújtott ügyek, elfogadott jelentős törvények, vétók, felülbírált vétók, elakadt ügyek] (az utolsó hatvan) */
  st: number[][];
}
declare module './types.ts' { interface UsExt { congress?: CongressExt } }
function ext(us: UsState): CongressExt { const x = us.x?.congress; if (!x) throw new Error('a Kongresszus állapota nincs felépítve ebben a világban'); return x; }

export interface Proposal {
  k: MeasureKind; t: string; by: PartyId; cu?: string; ch?: 'H' | 'S';
  dom?: number; to?: number; wt: number; why: string[];
  nom?: { p: Pid; of: OfficeKey }; ref?: string; rule?: [string, number | string];
  /** az első szavazás legkorábbi napja (alapérték: a szokásos ütem szerint) */
  due?: number;
  /** intézményi kérdésnél (`amend`, `admit`, `rule`) az országos támogatottság becslése 0…1: minden tömb szavazatába beszámít */
  pub?: number;
}

const dot = (a: readonly number[], b: readonly number[]): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
function partyOf(us: UsState, id: PartyId | ''): UsParty | undefined { if (id) for (const p of us.par) if (p.id === id) return p; return undefined; }
const short = (us: UsState, id: PartyId | ''): string => (id ? label(us, id).s : 'függetlenek');
/** Egy rögzített kerettörtnek vagy `1/2`-nek megfelelő szükséges igenszavazat: `of` a viszonyítási létszám. A `1/2` a felénél több. */
const needed = (frac: number, of: number): number => (Math.abs(frac - 0.5) < 1e-9 ? Math.floor(of / 2) + 1 : Math.ceil(frac * of - 1e-9));
const fracOf = (w: World, key: FedKey): number => { const v = fedRule(w, key), f = D.ruleFraction(v); return Number.isFinite(f) ? f : clamp(Number(v) || 0.5, 0.01, 1); };
/** A tömb, amelyhez egy párt a kamarában tartozik: önmaga a két nagy pártnál, különben az a nagy párt, amelynek frakciójához csatlakozik (`''`: egyik sem). */
const blocOf = (us: UsState, id: PartyId | ''): PartyId | '' => { if (id === '' || us.env.top.includes(id)) return id; const c = us.x?.congress?.cau?.[id]; return c !== undefined && (c === id || us.env.top.includes(c)) ? c : caucusWith(us, id) || id; };
/** A kisebb pártok frakcióválasztásának rögzítése: új Kongresszus megalakulásakor (`all`) mindegyiké újra eldől, közben csak az új pártoké – a program havi mozgása önmagában nem változtat a többségen. */
function settleCaucus(us: UsState, all: boolean): void {
  const X = ext(us), o: Record<PartyId, PartyId> = {}, was = X.cau ?? {}; for (const p of live(us)) { if (us.env.top.includes(p.id)) continue; const c = was[p.id]; o[p.id] = !all && c !== undefined && (c === p.id || us.env.top.includes(c)) ? c : caucusWith(us, p.id) || p.id; }
  if (Object.keys(o).length) X.cau = o; else delete X.cau;
}
const polar = (us: UsState): number => clamp(polarisation(us) / 0.925, 0.2, 1.6);
/** A szövetségi szakpolitikai állás eredete: a kezdőérték modellfeltevés (`POL0`), minden szimulált elmozdulás után szimulált érték. */
export function polSrc(us: UsState, dom: number): Basis { const z = us.x?.congress?.pol0[dom]; return z !== undefined && us.fed.pol[dom] === z ? 'asm' : 'sim'; }
/**
 * A szövetségi költségvetés mezőinek eredete. A kezdőnapon a bevétel, a kiadás és az adósság az adatcsomag (OMB) becslése, a plafon a dokumentált összeg és a becsült GDP aránya, a finanszírozás határideje dokumentált;
 * az első havi lépés után az arányok, az első új megállapodás után a határidő szimulált.
 */
export function budSrc(w: World, k: 'rev' | 'out' | 'debt' | 'lim' | 'until'): Basis {
  const us = usOf(w); if (k !== 'until') return us.at.m > us.d0 ? 'sim' : 'est'; const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(D.fedRuleAt('fund.until', us.d0).v)); return m && us.fed.bud.until === dayOf(+m[1], +m[2], +m[3]) ? 'doc' : us.fed.bud.until <= fyEnd(w, fyOf(w, us.d0)) && w.day === us.d0 ? 'est' : 'sim';
}
/** Az országos közvélemény álláspontja egy területen: a kilenc népszámlálási körzet átlagos választóinak eszménypontja (env.V) népességgel súlyozva, a terület tengelysúlyaival. */
export function publicPos(us: UsState, dom: number): number { return clamp01(dot(DOMAIN_AXES[dom], publicIdeal(us))); }

// ================================================================ a kamarák összetétele (csoportok, soha nem egyének)

/**
 * A kamara csoportjai párhuzamos tömbökben. Az első `nr` csoport valós tagoké (pártonként a szóródás öt része), utánuk a kitalált tagok sávjai. `cn` a létszám, `cg` a szavazási csoport (párt vagy `oth`) sorszáma a rendezett
 * `gs` listában, `dv` eltolás minden területen (a párt szóródása), `me` a játékos egyedi csoportja (−1: nincs). A `build` minden hívásnál újraírja azt, ami nem csak az összetételtől függ: `X` az irány a négy
 * tengelyen, `cb` a tömb sorszáma a `bs` listában.
 */
interface House { n: number; filled: number; g: Record<string, number>; realBy: Record<string, number>; gs: string[]; to?: Record<string, string>; nr: number; cn: Float64Array; cg: number[]; dv: Float64Array; me: number; X: (readonly number[])[]; cb: number[]; bs: (PartyId | '')[] }

/** A párt valós tagjainak szóródása: öt egyenlő rész középső eltérése a párt középértékétől a DW-NOMINATE-becslések szerint, a fő tengely skálájára váltva. Személyhez nem kötött, nem tárolt összesítés. */
const QUANT = 5;
function spread(dev: Float64Array, polK: number): number[] {
  if (dev.length < QUANT) return [0]; dev.sort(); const m = dev[Math.floor(dev.length / 2)], o: number[] = [];
  for (let q = 0; q < QUANT; q++) { const a = Math.floor((q * dev.length) / QUANT), b = Math.floor(((q + 1) * dev.length) / QUANT); let s = 0; for (let i = a; i < b; i++) s += dev[i]; o.push((s / (b - a) - m) * polK); }
  return o;
}
const SCORE: Float64Array[] = [];
function scores(): Float64Array { if (!SCORE.length) { const a = new Float64Array(D.realCount()).fill(NaN); for (let i = 0; i < a.length; i++) { const s = D.nominateOf(i); if (s) a[i] = s[0]; } SCORE.push(a); } return SCORE[0]; }
/** Egy pártegység a DW-NOMINATE skálán a fő tengely egységeiben (a kezdőnapi párttávolságból; modellfeltevés). */
const NOMK = 0.38;

/** A kitalált tagok sávjának szélessége a fő tengelyen (közelítés: a sávon belül a saját irányok átlaga számít). */
const BAND = 0.05;
/**
 * Egy kamara üléslapja helyenként: a legutóbb látott betöltő (`h`), párt (`p`) és kitalált személy (`who`, a vonásszöveg `t` és a játékosjel `my` másolatával), valamint az, ami csak ezektől függ: a kitalált tag iránya
 * (`x`, 4 szám helyenként) és sávja (`band`), a valós tag DW-NOMINATE-becslése (`dw`, NaN: nincs), és személy → hely (`ix`; `dup`: valaki két helyen áll). Belőle készül igény szerint a csoportbeosztás (`house`) és a megoszlás
 * (`tally`). Érvényesség: amíg az `us.sv` azonos, az üléslap érvényes; ha változott, a seats.ts bélyegei döntenek (`heldStamps`): azonos kongresszusi bélyegnél a helyek változatlanok;
 * ha új, a helyek `h` és `p` mezője összevetődik; ha mindhárom új (tömeges változás, kézzel emelt `us.sv`, betöltés vagy másolás után), a tárolt személyek azonossága is. Az ülő kitalált tagok vonásszövege és játékosjele (`g`,
 * `me`), amelyről a bélyegek nem tudnak, az `us.sv` változása utáni első `build` ellenőrzi (`gv`: melyik állásnál történt meg): csak a csoportbeosztás függ tőle. Csak a megváltozott helyek számolódnak újra. A pártlista (`par`: párt, kód, él-e) és a független
 * kitalált tagok frakciója (`cau`) minden kérésnél összevetődik. Nem tárolt számítás, az eredményt soha nem változtatja meg.
 */
interface Seats {
  sv: number; gv: number; at: [number, number, number]; miss: boolean; h: Pid[]; p: PartyId[]; who: (UsPerson | undefined)[]; t: string[]; my: boolean[]; x: Float64Array; band: Int16Array; dw: Float64Array; ix: Map<Pid, number>; dup: boolean;
  par: UsParty[]; alive: boolean[]; code: (string | undefined)[]; lone: UsPerson[]; cau: (PartyId | '')[]; house?: House; tally?: Tally;
}
const SEATS = new WeakMap<UsState, { H?: Seats; S?: Seats }>();
function seatsOf(us: UsState, ch: 'H' | 'S'): Seats {
  let c = SEATS.get(us); if (!c) SEATS.set(us, (c = {})); const S = ch === 'H' ? us.fed.hou : us.fed.sen, n = S.length; let o = c[ch];
  if (!o || o.h.length !== n) c[ch] = o = { sv: NaN, gv: NaN, at: [NaN, NaN, NaN], miss: false, h: new Array<Pid>(n).fill(''), p: new Array<PartyId>(n).fill(''), who: new Array<UsPerson | undefined>(n).fill(undefined), t: new Array<string>(n).fill(''), my: new Array<boolean>(n).fill(false), x: new Float64Array(4 * n), band: new Int16Array(n), dw: new Float64Array(n).fill(NaN), ix: new Map(), dup: false, par: [], alive: [], code: [], lone: [], cau: [] };
  if (o.sv !== us.sv) { const a = heldStamps(us), b = o.at; if (b[0] !== a[0] || o.miss) reread(us, o, S, o.miss || (b[1] !== a[1] && b[2] !== a[2])); o.sv = us.sv; b[0] = a[0]; b[1] = a[1]; b[2] = a[2]; }
  if (!sameParties(us.par, o)) { o.par = us.par.slice(); o.alive = us.par.map((p) => p.end === undefined); o.code = us.par.map((p) => p.code); o.house = o.tally = undefined; }
  for (let i = 0; i < o.lone.length; i++) if ((o.lone[i].cau ?? '') !== o.cau[i]) { o.cau[i] = o.lone[i].cau ?? ''; o.house = o.tally = undefined; }
  return o;
}
function sameParties(P: readonly UsParty[], o: Seats): boolean { const L = o.par; if (L.length !== P.length) return false; for (let i = 0; i < P.length; i++) { const p = P[i]; if (p !== L[i] || (p.end === undefined) !== o.alive[i] || p.code !== o.code[i]) return false; } return true; }
/** Átírta-e valami egy ülő kitalált tag vonásszövegét vagy játékosjelét (a helyek bélyege ezekről nem tud). */
function edited(o: Seats): boolean { const W = o.who, T = o.t, Y = o.my; for (let i = 0; i < W.length; i++) { const p = W[i]; if (p !== undefined && (p.g !== T[i] || (p.me === 1) !== Y[i])) return true; } return false; }
/** A helyek összehasonlítása az utoljára látottal; csak a megváltozott helyek adatai számolódnak újra. `all`: a változatlan betöltők tárolt személye, vonásai és játékosjele is ellenőrzendő. */
function reread(us: UsState, o: Seats, S: readonly { h: Pid; p: PartyId }[], all: boolean): void {
  const A = us.ppl.a, D0: number[] = []; for (let i = 0; i < S.length; i++) { const s = S[i]; if (s.h !== o.h[i] || s.p !== o.p[i]) D0.push(i); else { const p = o.who[i]; if (all && (p === undefined ? isFict(s.h) : p !== A[s.h] || p.g !== o.t[i] || (p.me === 1) !== o.my[i])) D0.push(i); } }
  if (all) o.gv = us.sv;
  if (!D0.length) return; o.house = o.tally = undefined; const sc = scores();
  for (const i of D0) if (o.ix.get(o.h[i]) === i) o.ix.delete(o.h[i]);
  for (const i of D0) {
    const s = S[i], h = s.h, p = h && h !== UNKNOWN && !isReal(h) ? A[h] : undefined; o.h[i] = h; o.p[i] = s.p; o.who[i] = p; o.t[i] = p ? p.g : ''; o.my[i] = p !== undefined && p.me === 1; o.dw[i] = NaN;
    if (p) { const own = ownPos(p); for (let a = 0; a < 4; a++) o.x[4 * i + a] = own[a]; o.band[i] = 100 + Math.floor(mainAxis(own) / BAND); } else if (isReal(h)) { const gi = giOf(h); if (gi >= 0) o.dw[i] = sc[gi]; }
    if (h && h !== UNKNOWN) { if (o.ix.has(h)) o.dup = true; else o.ix.set(h, i); }
  }
  if (o.dup) { o.ix.clear(); o.dup = false; for (let i = 0; i < S.length; i++) { const h = S[i].h; if (h && h !== UNKNOWN) { if (o.ix.has(h)) o.dup = true; else o.ix.set(h, i); } } }
  o.miss = false; o.lone.length = o.cau.length = 0; for (let i = 0; i < S.length; i++) { const p = o.who[i]; if (p === undefined) { if (isFict(o.h[i])) o.miss = true; } else if (o.p[i] === '' || o.p[i] === UNKNOWN) { o.lone.push(p); o.cau.push(p.cau ?? ''); } }
}
/**
 * A kamara megoszlása pártonként: ugyanaz, mint a seats.ts `tallyFed` eredménye, de az üléslapból és a frakciók mai állásából számolva. A `tallyFed` nem vehető át: saját tára csak az `us.sv` változására ürül, a független tag
 * frakciója (people.ts: `setParty`) viszont a számláló emelése nélkül is változhat, és az elavult összesítés itt megragadna.
 */
function tallyOf(us: UsState, ch: 'H' | 'S'): Tally { const o = seatsOf(us, ch); return (o.tally ??= sumUp(us, o)); }
const inc = (o: Record<string, number>, k: string): void => { o[k] = (o[k] ?? 0) + 1; };
function sumUp(us: UsState, o: Seats): Tally {
  const t: Tally = { seats: {}, ind: 0, vac: 0, vacBy: {}, grp: {}, n: o.h.length };
  for (let i = 0; i < o.h.length; i++) { const h = o.h[i], p = o.p[i]; if (!h) { t.vac++; if (p) inc(t.vacBy, p); continue; } inc(t.seats, p); if (p === '') { t.ind++; inc(t.grp, caucusOf(us, h)); } else inc(t.grp, p); }
  return t;
}

/** A felosztás munkatömbjei (nem újrahívható: a `fold` és amit hív, nem ér vissza ide). Helyenként a szavazási csoport (−1: üres) és a kitalált csoport sorszáma (−1: nincs); `CELL`: szavazási csoport × sáv → kitalált csoport. */
let GROUP = new Int32Array(1024), SLOT = new Int32Array(1024), CELL = new Int32Array(16 * 40);
/**
 * A tagok felosztása: csoportonként a valós tagok száma és a párt szóródása, a kitalált tagok saját iránya fő tengely szerinti sávonként. Csak az üléslaptól, az élő pártok listájától és a független tagok frakciójától függ.
 */
function fold(us: UsState, o: Seats): House {
  const n = o.h.length, ids: string[] = [], filled = grouping(us, o, ids), nG = ids.length, cnt = new Array<number>(nG).fill(0), rn = new Array<number>(nG).fill(0), dn = new Array<number>(nG).fill(0), N: number[] = [], cg: number[] = [], bd: number[] = []; let me = -1;
  if (CELL.length < nG * 40) CELL = new Int32Array(nG * 80); CELL.fill(-1, 0, nG * 40);
  for (let i = 0; i < n; i++) {
    const g = GROUP[i]; SLOT[i] = -1; if (g < 0) continue; cnt[g]++; if (o.who[i] === undefined) { rn[g]++; if (o.dw[i] === o.dw[i]) dn[g]++; continue; }
    let k: number; if (o.my[i]) { if (me < 0) { me = N.length; N.push(0); cg.push(g); bd.push(0); } k = me; } else { const at = g * 40 + o.band[i] - 92; k = CELL[at]; if (k < 0) { CELL[at] = k = N.length; N.push(0); cg.push(g); bd.push(o.band[i]); } } N[k]++; SLOT[i] = k;
  }
  const F = new Float64Array(4 * N.length); sums(o, F); const key = N.map((_, k) => (k === me ? 'me' : `${ids[cg[k]]}/${bd[k]}`)), ord = N.map((_, k) => k).sort((a, b) => (key[a] < key[b] ? -1 : 1));
  const g: Record<string, number> = {}, realBy: Record<string, number> = {}; for (let i = 0; i < nG; i++) { g[ids[i]] = cnt[i]; if (rn[i]) realBy[ids[i]] = rn[i]; } const gs = keys(g), H: House = { n, filled, g, realBy, gs, nr: 0, cn: NONE, cg: [], dv: NONE, me: -1, X: [], cb: [], bs: [] }, cn: number[] = [], dv: number[] = [];
  for (let j = 0; j < gs.length; j++) { const i = ids.indexOf(gs[j]); if (!rn[i]) continue; const q = spread(marks(o, i, dn[i]), NOMK); for (const d of q) { cn.push(rn[i] / q.length); dv.push(d); H.cg.push(j); H.X.push(NOWHERE); } }
  H.nr = cn.length; for (const k of ord) { if (k === me) H.me = cn.length; cn.push(N[k]); dv.push(0); H.cg.push(gs.indexOf(ids[cg[k]])); H.X.push([F[4 * k] / N[k], F[4 * k + 1] / N[k], F[4 * k + 2] / N[k], F[4 * k + 3] / N[k]]); }
  H.cn = Float64Array.from(cn); H.dv = Float64Array.from(dv); H.cb = new Array<number>(cn.length).fill(0); return H;
}
const NONE = new Float64Array(0), NOWHERE: readonly number[] = [0.5, 0.5, 0.5, 0.5];
/** A helyek szavazási csoportja (`GROUP`, −1: üres hely) az első előfordulás sorrendjében számozva; a csoport pártonként azonos, csak a független tagoké egyéni. Visszaadja a betöltött helyek számát. */
function grouping(us: UsState, o: Seats, ids: string[]): number {
  const ps: string[] = [], pg: number[] = []; let filled = 0; if (GROUP.length < o.h.length) { GROUP = new Int32Array(2 * o.h.length); SLOT = new Int32Array(2 * o.h.length); }
  for (let i = 0; i < o.h.length; i++) {
    const h = o.h[i]; if (!h) { GROUP[i] = -1; continue; } filled++; const p = o.p[i] === UNKNOWN ? '' : o.p[i]; let k = p === '' ? -1 : ps.indexOf(p), g: number;
    if (k >= 0) g = pg[k]; else { const id = groupOf(us, h, p); g = ids.indexOf(id); if (g < 0) { g = ids.length; ids.push(id); } if (p !== '') { ps.push(p); pg.push(g); } } GROUP[i] = g;
  }
  return filled;
}
/** A kitalált csoportok irányainak összege a helyek sorrendjében. */
function sums(o: Seats, F: Float64Array): void { const x = o.x; for (let i = 0; i < o.h.length; i++) { const k = SLOT[i]; if (k < 0) continue; const a = 4 * k, b = 4 * i; F[a] += x[b]; F[a + 1] += x[b + 1]; F[a + 2] += x[b + 2]; F[a + 3] += x[b + 3]; } }
/** Egy csoport valós tagjainak becslései. */
function marks(o: Seats, g: number, n: number): Float64Array { const a = new Float64Array(n); let k = 0; for (let i = 0; i < o.h.length; i++) if (GROUP[i] === g && o.who[i] === undefined && o.dw[i] === o.dw[i]) a[k++] = o.dw[i]; return a; }
/** A kamara csoportjai az aktuális állapotból (nem tárolt számítás); a valós tagok a pártjuk mai programjával számítanak. Az eredmény a kamara következő `build` hívásáig érvényes. */
function build(us: UsState, ch: 'H' | 'S'): House {
  const o = seatsOf(us, ch); if (o.gv !== us.sv) { if (edited(o)) reread(us, o, ch === 'H' ? us.fed.hou : us.fed.sen, true); o.gv = us.sv; }
  const H = (o.house ??= fold(us, o)), bs = H.bs, X = H.X, cb = H.cb, cg = H.cg, gb: number[] = [], gx: (readonly number[] | undefined)[] = []; bs.length = 0; let pub: number[] | undefined;
  const at = (b: PartyId | ''): number => { const i = bs.indexOf(b); return i >= 0 ? i : bs.push(b) - 1; };
  for (const g of H.gs) { gb.push(at(g === 'oth' ? '' : blocOf(us, g))); gx.push(partyOf(us, g)?.pos); }
  for (let i = 0; i < H.nr; i++) { const g = cg[i]; X[i] = gx[g] ?? (pub ??= publicIdeal(us)); cb[i] = gb[g]; }
  for (let i = H.nr; i < cg.length; i++) { const g = cg[i]; cb[i] = H.gs[g] === 'oth' ? at(caucusWith(us, '', X[i])) : gb[g]; }
  return H;
}
/**
 * Szavazatok csoportonkénti celláinak összevonása: önálló cella csak legalább öt taggal vagy csupa kitalált taggal áll; a többi az `oth` cellába olvad, amely, ha maga sem felel meg, a legkisebb
 * önálló cellával egyesül. Így valós tag egyéni szavazata a cellákból nem következtethető ki.
 */
const MINCELL = 5;
const cellMap = (h: House): Record<string, string> => (h.to ??= merged(h)); // csak az összetételtől függ
function merged(h: Pick<House, 'g' | 'realBy'>): Record<string, string> {
  const n: Record<string, number> = {}, r: Record<string, number> = {}, to: Record<string, string> = {}, ids = keys(h.g), ok = (g: string): boolean => n[g] >= MINCELL || !r[g];
  for (const g of ids) { n[g] = h.g[g]; r[g] = h.realBy[g] ?? 0; to[g] = g; }
  const merge = (g: string): void => { n.oth = (n.oth ?? 0) + n[g]; r.oth = (r.oth ?? 0) + r[g]; delete n[g]; for (const k of ids) if (to[k] === g) to[k] = 'oth'; };
  for (const g of ids) if (g !== 'oth' && !ok(g)) merge(g);
  while (n.oth !== undefined && !ok('oth')) { let b = ''; for (const g of keys(n)) if (g !== 'oth' && (!b || n[g] < n[b])) b = g; if (!b) break; merge(b); }
  return to;
}

/** A kamara tagjainak eloszlása a fő tengelyen: a megadott hányadnál álló tag álláspontja (medián: 0,5; a vitalezárás és a felülbírálás sarokpontjaihoz). Valós tag a pártja mediánjával számít. */
export function pivot(us: UsState, ch: 'H' | 'S', q: number): number {
  const h = build(us, ch), a = h.X.map((x, i): [number, number] => [mainAxis(x), h.cn[i]]).sort((x, y) => x[0] - y[0] || x[1] - y[1]); let t = clamp01(q) * h.filled;
  for (const [x, n] of a) { t -= n; if (t <= 1e-9) return r4(x); }
  return a.length ? r4(a[a.length - 1][0]) : 0.5;
}
/** A többséget adó pártok (`fed.ctl`), a kamara megoszlása szavazási csoportonként, és hogy megosztott-e a kormányzás. */
export function majority(us: UsState, ch: 'H' | 'S'): PartyId[] { return [...(ch === 'H' ? us.fed.ctl.h : us.fed.ctl.s)]; }
export function groups(us: UsState, ch: 'H' | 'S'): Record<string, number> { const h = build(us, ch), m = cellMap(h), o: Record<string, number> = {}; for (const g of keys(h.g)) o[m[g]] = (o[m[g]] ?? 0) + h.g[g]; return o; }
const lead1 = (us: UsState, ch: 'H' | 'S'): PartyId | '' => (ch === 'H' ? us.fed.ctl.h[0] : us.fed.ctl.s[0]) ?? '';
/** Az elnök pártja ('' = független vagy betöltetlen). */
const presP = (us: UsState): PartyId | '' => (us.fed.pres.h && us.fed.pres.p !== UNKNOWN ? us.fed.pres.p : '');
/** Egységes-e a szövetségi kormányzás: az elnök pártja mindkét kamarában többségben van. */
export function unified(us: UsState): boolean { const p = presP(us); return !!p && us.fed.ctl.h.includes(p) && us.fed.ctl.s.includes(p); }

/** Az irányító pártok kiszámítása: a legnagyobb tömb, ha megvan a többsége; különben a hozzá legközelebbi pártokkal alkotott koalíció. A Szenátusban egyenlőségnél az alelnök pártja dönt. */
function control(us: UsState, ch: 'H' | 'S'): PartyId[] {
  const t = tallyOf(us, ch), by: Record<string, number> = {}, ids: PartyId[] = [], ally: [PartyId, PartyId][] = [], filled = t.n - t.vac;
  for (const id of keys(t.grp)) { if (!id || id === UNKNOWN || !partyOf(us, id)) continue; const b = blocOf(us, id) || id; if (by[b] === undefined) { by[b] = 0; ids.push(b); } by[b] += t.grp[id]; if (b !== id && t.seats[id]) ally.push([b, id]); }
  if (!ids.length || !filled) return []; if (ids.length > 1) ids.sort((a, b) => by[b] - by[a] || (a < b ? -1 : 1));
  const has = (n: number, set: readonly PartyId[]): boolean => 2 * n > filled || (ch === 'S' && 2 * n === filled && set.includes(blocOf(us, us.fed.vp.h ? us.fed.vp.p : '')));
  for (let i = 0; i < 2 && i < ids.length; i++) if (has(by[ids[i]], [ids[i]])) { const o = [ids[i]]; for (const [b, id] of ally) if (b === ids[i]) o.push(id); return o; }
  const top = ids[0], P = partyOf(us, top)!, set = [top]; let n = by[top];
  for (const id of ids.slice(1).filter((x) => partyOf(us, x)).sort((a, b) => dist(partyOf(us, a)!.pos, P.pos) - dist(partyOf(us, b)!.pos, P.pos) || (a < b ? -1 : 1))) {
    // koalíció csak közeli programú pártok között jön létre (modellfeltevés: a frakcióhoz csatlakozás távolságkorlátja a két nagy párt egymás közti együttműködését kizárja)
    if (dist(partyOf(us, id)!.pos, P.pos) > 0.3) break; set.push(id); n += by[id]; if (has(n, set)) return set;
  }
  return [];
}

// ================================================================ a szavazási modell

/** Az ügy szempontjai tömbönként: a benyújtó tömb (`+1`) és a többi (`−1`), a közös bizonytalanság (`sd` szórással, tömbönként az első kérésnél sorsolva; `null`: bizonytalanság nélkül). */
interface Frame { w: World; us: UsState; m: UsMeasure; pol: number; by: PartyId | ''; q: number; t: number; ax: readonly number[] | null; need: number; mid: number; sd: number; shock: Record<string, number> | null; pres: PartyId | ''; nomPos: number[] | null; sev: number; /** a vádat képviselő tömb egymaga is elérné az elmozdításhoz szükséges többséget */ alone?: boolean; pub?: number }
const needOf = (us: UsState, day: number, dom: number): number => VOTE.need * clamp01(((day - ext(us).ls[dom]) / 365.25 - VOTE.needFrom) / VOTE.needSpan);
/** Egy tömb aránya a kamara betöltött helyei között. */
function blocShare(us: UsState, ch: 'H' | 'S', b: PartyId | ''): number { const t = tallyOf(us, ch); let n = 0; for (const id of keys(t.grp)) if (id && id !== UNKNOWN && (id === b || blocOf(us, id) === b)) n += t.grp[id]; return n / Math.max(1, t.n - t.vac); }
const isMust = (k: MeasureKind): boolean => k === 'cr' || k === 'approp' || k === 'debt';
function frame(w: World, m: UsMeasure, sure = false): Frame {
  const us = usOf(w), dom = m.dom, k = m.k, law = k === 'law' || k === 'recon', q = dom !== undefined ? us.fed.pol[dom] : 0, t = m.to ?? q, ax = dom !== undefined ? DOMAIN_AXES[dom] : null, sd = k === 'nom' || k === 'vp' ? NOM.shock : k === 'approp' ? FUND.appShock : VOTE.shock;
  let mid = 0.5; if (ax && !law) { const [A, B] = us.env.top, a = partyOf(us, A), b = partyOf(us, B); if (a && b) mid = (dot(ax, a.pos) + dot(ax, b.pos)) / 2; } // csak az intézményi ügyek olvassák
  let np: number[] | null = null; if (m.nom) { const p = us.ppl.a[m.nom.p]; if (p) np = ownPos(p); }
  return { w, us, m, pol: polar(us), by: blocOf(us, m.by) || m.by, q, t, ax, need: law && dom !== undefined ? needOf(us, m.d0, dom) : 0, mid, sd, shock: sure ? null : {}, pres: blocOf(us, presP(us)), nomPos: np, sev: k === 'imp' ? impSev(us, m.ref ?? '', w.day) : 0, ...(k === 'imp' && m.st === 'sf' ? { alone: blocShare(us, 'S', blocOf(us, m.by) || m.by) >= fracOf(w, 'impeach.senate') } : {}), pub: us.x?.congress?.pub?.[m.id] };
}
/** Egy tömb közös bizonytalansága az ügyben (`oth`: a tömbön kívüliek); csak a két országos tömbnek, az élő pártoknak és az `oth` csoportnak van. */
function shockOf(F: Frame, b: PartyId | ''): number {
  if (!F.shock) return 0; const k = b || 'oth', o = F.shock[k]; if (o !== undefined) return o; const us = F.us; let some = k === 'oth' || us.env.top.includes(k); if (!some) for (const p of us.par) if (p.id === k && p.end === undefined) { some = true; break; }
  return (F.shock[k] = some ? rngFor(us, 'cong.bloc', F.m.id + '/' + k, F.m.d0).n(0, F.sd) : 0);
}
/** Az ügy saját értéke egy `x` irányú, `b` tömbbe tartozó csoportnak, a frakciófegyelem nélkül (logit). */
function worth(F: Frame, b: PartyId | '', x: readonly number[], dv: number): number {
  const m = F.m, mine = !!F.by && b === F.by, us = F.us, X = us.x!.congress!;
  switch (m.k) {
    case 'law': case 'recon': case 'war': {
      let u = F.need + (mine ? VOTE.own : -VOTE.opp * F.pol);
      if (F.ax) { const p = clamp01(dot(F.ax, x) + dv); u += VOTE.space * ((F.q - p) * (F.q - p) - (F.t - p) * (F.t - p)); }
      return u;
    }
    case 'cr': return FUND.cr - FIGHT.weight * (X.fight[b] ? 1 : 0) - (mine ? 0 : 0.5 * F.pol);
    case 'approp': return FUND.approp + FUND.round * X.round + (mine ? 1.6 : -0.6 * F.pol) - FIGHT.weight * (X.fight[b] ? 1 : 0);
    case 'debt': return FUND.debt - FIGHT.weight * (X.dfight[b] ? 1 : 0) + (b === F.pres ? 0.8 : -0.7 * F.pol);
    case 'nom': case 'vp': {
      const k = m.nom ? kindOf(m.nom.of) : 'C', far = F.nomPos ? Math.max(0, dist(x, F.nomPos) - 0.15) : 0.1;
      return b === F.pres || mine ? NOM.own - 0.4 * NOM.far * far : (k === 'J' ? NOM.oppJ : k === 'VP' ? NOM.oppVP : NOM.oppC) - NOM.far * far * F.pol + 0.6 * (1 - F.pol);
    }
    case 'imp': return b === F.by || (F.by === '' && b !== blocOf(us, holder(us, m.ref ?? '')?.p ?? '')) ? (m.st === 'sf' ? IMPEACH.yesS + IMPEACH.yesKS * F.sev - (F.alone ? IMPEACH.alone : 0) : IMPEACH.yes + IMPEACH.yesK * F.sev) + 0.8 * (F.pol - 1) : IMPEACH.own + IMPEACH.ownK * F.sev;
    default: {
      // alkotmánymódosítás, tagállam felvétele, intézményi szabály: a javaslat iránya számít, a szakpolitika állása nem
      const s = F.ax && m.to !== undefined ? Math.sign(m.to - F.q) || (mine ? 1 : -1) : 0, e = m.k === 'amend' ? -0.35 : 0;
      return e + (F.pub !== undefined ? VOTE.pub * logit(clamp(F.pub, 0.05, 0.95)) : 0) + (F.ax ? VOTE.inst * s * (dot(F.ax, x) + dv - F.mid) : 0) + (mine ? VOTE.own : -VOTE.opp * F.pol) + 0.6 * (1 - m.wt);
    }
  }
}
/** Munkatömbök a csoportok kiszámításához: `VAL` a frakciófegyelem előtti érték, `RATE` az igenarány, `MED` és `WGT` tömbönként az átlag és a létszám. A következő számításig érvényesek (a képletek nem hívnak vissza ide). */
let VAL = new Float64Array(128), RATE = new Float64Array(128); const MED = new Float64Array(64), WGT = new Float64Array(64);
type Extra = (b: PartyId | '') => number;
/** Az ügy értéke minden csoportnak a tömb közös bizonytalanságával (`VAL`). */
function values(F: Frame, H: House): void {
  const n = H.cn.length, bs = H.bs, k = F.m.k; if (VAL.length < n) { VAL = new Float64Array(2 * n); RATE = new Float64Array(2 * n); }
  if ((k === 'law' || k === 'recon') && F.ax) { for (let j = 0; j < bs.length; j++) { MED[j] = F.need + (!!F.by && bs[j] === F.by ? VOTE.own : -VOTE.opp * F.pol); WGT[j] = shockOf(F, bs[j]); } spatial(H, F.ax, F.q, F.t); return; }
  // a határidős ügyek és a felelősségre vonás értéke nem függ az iránytól: tömbönként egyszer számítandó
  if (isMust(k) || k === 'imp') { for (let j = 0; j < bs.length; j++) MED[j] = worth(F, bs[j], NOWHERE, 0) + shockOf(F, bs[j]); for (let i = 0; i < n; i++) VAL[i] = MED[H.cb[i]]; return; }
  for (let i = 0; i < n; i++) { const b = bs[H.cb[i]]; VAL[i] = worth(F, b, H.X[i], H.dv[i]) + shockOf(F, b); }
}
/** Mint a `worth` törvényjavaslatra vonatkozó ága: `MED` a tömb szerinti rész, `WGT` a közös bizonytalanság. */
function spatial(H: House, ax: readonly number[], q: number, t: number): void { for (let i = 0; i < H.cb.length; i++) { const j = H.cb[i], p = clamp01(dot(ax, H.X[i]) + H.dv[i]); VAL[i] = MED[j] + VOTE.space * ((q - p) * (q - p) - (t - p) * (t - p)) + WGT[j]; } }
/** Az igenszavazatok várható aránya csoportonként (`RATE`) és a tömbök átlaga (`MED`) a `VAL` értékeiből; `extra`: az ügyrendi szavazás többlete tömbönként. */
function yesRates(F: Frame, H: House, extra: Extra): void {
  const nb = H.bs.length, ex: number[] = []; for (let j = 0; j < nb; j++) { MED[j] = WGT[j] = 0; ex.push(extra(H.bs[j])); } means(H, ex); const whip = (F.m.k === 'amend' ? 0.5 : 1) * VOTE.whip * F.pol;
  for (let j = 0; j < nb; j++) { if (WGT[j]) MED[j] /= WGT[j]; WGT[j] = H.bs[j] ? whip * clamp(MED[j] / 0.7, -1, 1) : 0; } logits(H, ex);
}
function means(H: House, ex: readonly number[]): void { const cn = H.cn; for (let i = 0; i < cn.length; i++) { const j = H.cb[i]; MED[j] += cn[i] * (VAL[i] + ex[j]); WGT[j] += cn[i]; } }
function logits(H: House, ex: readonly number[]): void { for (let i = 0; i < H.cb.length; i++) { const j = H.cb[i]; RATE[i] = expit(VAL[i] + ex[j] + WGT[j]); } }
/** Egy tömb átlaga a legutóbbi `yesRates` szerint (0, ha a kamarában nincs tagja). */
const medOf = (H: House, b: PartyId): number => { const j = H.bs.indexOf(b); return j < 0 ? 0 : MED[j]; };
type Tally2 = { yes: number; no: number; by: Record<string, [number, number]> };
/** Egy szavazás eredménye csoportonként: csoportonként egyetlen sorsolás (normális közelítés), a sorrendtől független. A játékos a saját szavazatát adja le. */
function roll(F: Frame, H: House, key: string, extra: Extra): Tally2 {
  values(F, H); yesRates(F, H, extra); const us = F.us, gs = H.gs, nG = gs.length, mu = new Array<number>(nG).fill(0), va = new Array<number>(nG).fill(0), to = cellMap(H); let fg = -1, fy = 0, fn = 0;
  for (let i = 0; i < H.cg.length; i++) {
    const q = RATE[i], g = H.cg[i], n = H.cn[i]; if (i === H.me) { const v = us.x!.congress!.me?.[F.m.id]; if (v !== undefined) { fg = g; if (v) fy = n; else fn = n; continue; } }
    mu[g] += n * q; va[g] += n * q * (1 - q);
  }
  const by: Record<string, [number, number]> = {}; let yes = 0, no = 0;
  for (let j = 0; j < nG; j++) {
    const g = gs[j], f0 = j === fg ? fy : 0, f1 = j === fg ? fn : 0, n = H.g[g] - f0 - f1, r = rngFor(us, 'cong.vote', `${F.m.id}/${key}/${g}`, F.w.day), x = n > 0 ? clamp(Math.round(mu[j] + r.n(0, Math.sqrt(va[j]) + VOTE.stage * va[j])), 0, n) : 0;
    const Y = x + f0, N = n - x + f1, c = (by[to[g]] ??= [0, 0]); c[0] += Y; c[1] += N; yes += Y; no += N;
  }
  return { yes, no, by: veiled(H, by) };
}
/**
 * Egyhangú csoport: ha egy valós tagot is tartalmazó cellában az egyik oldal nulla, a cella minden tag egyéni szavazatát elárulná, ezért a legkisebb másik cellával együtt, `oth` néven áll. Az összevonás addig folytatódik,
 * amíg minden ilyen cellában kétféle szavazat van, vagy egyetlen cella marad (a kamara összesített eredménye nyilvános végeredmény, az nem rejthető el).
 */
function veiled(H: House, by: Record<string, [number, number]>): Record<string, [number, number]> {
  const flat = (g: string): boolean => (by[g][0] === 0 || by[g][1] === 0) && by[g][0] + by[g][1] > 0; if (!Object.keys(by).some(flat)) return by;
  const to = cellMap(H), real: Record<string, number> = {}, size = (g: string): number => by[g][0] + by[g][1]; for (const g of keys(H.g)) real[to[g]] = (real[to[g]] ?? 0) + (H.realBy[g] ?? 0);
  for (;;) {
    const G = keys(by), g = G.find((x) => real[x] && flat(x)); if (g === undefined || G.length < 2) return by;
    let b = ''; for (const x of G) if (x !== g && (!b || size(x) < size(b))) b = x; const y = by[g][0] + by[b][0], n = by[g][1] + by[b][1], r = (real[g] ?? 0) + (real[b] ?? 0); delete by[g]; delete by[b]; by.oth = [y + (by.oth?.[0] ?? 0), n + (by.oth?.[1] ?? 0)]; real.oth = r + (g === 'oth' || b === 'oth' ? 0 : real.oth ?? 0);
  }
}
/** A várható szavazatszám és az elfogadás esélye sorsolás nélkül (a napirend és a vétó mérlegeléséhez). */
function chance(F: Frame, H: House, need: number): number { values(F, H); yesRates(F, H, none); return odds(H, need); }
/** Az elfogadás esélye a legutóbbi `yesRates` arányaiból. */
function odds(H: House, need: number): number {
  const cn = H.cn; let mu = 0, v = 0; for (let i = 0; i < cn.length; i++) { const p = RATE[i]; mu += cn[i] * p; v += cn[i] * p * (1 - p); }
  const c = VOTE.shock * 0.8 * v, sd = Math.sqrt(v + c * c) + 0.5; return expit((1.7 * (mu - need + 0.5)) / sd);
}
const none = (): number => 0;
const clExtra = (us: UsState): Extra => { const M = lead1(us, 'S'); return (b) => (b === M ? VOTE.clMaj : -VOTE.clMin); };

// ================================================================ benyújtás

/** Az ügy útja: a kamarák sorrendje az indító kamara szerint. */
function path(m: UsMeasure): MeasureStage[] {
  if (m.k === 'nom') return ['com', 'cl', 'sf'];
  if (m.k === 'rule' && senateRule(m)) return ['com', 'sf'];
  if (m.k === 'amend' || m.k === 'vp') return m.ch === 'S' ? ['com', 'sf', 'hf'] : ['com', 'hf', 'sf'];
  if (m.k === 'imp') return ['com', 'hf', 'sf'];
  const sen: MeasureStage[] = m.k === 'recon' ? ['sf'] : ['cl', 'sf'];
  return m.ch === 'S' ? ['com', ...sen, 'hf', 'conf', 'pres'] : ['com', 'hf', ...sen, 'conf', 'pres'];
}
/** A Szenátus saját ügyrendje: a másik kamara és az elnök nélkül változik. */
const senateRule = (m: UsMeasure): boolean => !!m.rule && (m.rule[0].startsWith('cloture.') || m.rule[0] === 'reconcile');
/** Az egyes szakaszok szokásos hossza napokban [legkevesebb, legtöbb] (modellfeltevés: a jelentős törvények átfutása jellemzően 4–12 hónap; a finanszírozási ügyeké napok). */
const PACE: Record<MeasureKind, Partial<Record<MeasureStage, [number, number]>>> = {
  law: { com: [30, 110], hf: [10, 40], cl: [20, 70], sf: [2, 8], conf: [12, 40], pres: [5, 10] },
  recon: { com: [25, 60], hf: [5, 20], sf: [15, 40], conf: [5, 20], pres: [2, 8] },
  approp: { com: [8, 14], hf: [3, 7], cl: [3, 6], sf: [1, 3], conf: [1, 3], pres: [1, 2] },
  cr: { com: [1, 2], hf: [1, 1], cl: [1, 1], sf: [0, 1], conf: [0, 0], pres: [0, 1] },
  debt: { com: [5, 14], hf: [2, 6], cl: [2, 6], sf: [1, 2], conf: [0, 1], pres: [0, 2] },
  nom: { com: [14, 38], cl: [4, 14], sf: [1, 3] },
  vp: { com: [30, 60], hf: [4, 10], sf: [4, 12] },
  amend: { com: [60, 160], hf: [10, 40], sf: [30, 90] },
  admit: { com: [40, 120], hf: [10, 40], cl: [20, 70], sf: [2, 8], conf: [5, 20], pres: [5, 10] },
  rule: { com: [30, 90], hf: [10, 30], cl: [15, 50], sf: [2, 10], conf: [5, 15], pres: [5, 10] },
  war: { com: [2, 8], hf: [1, 4], cl: [1, 4], sf: [1, 3], conf: [0, 2], pres: [0, 2] },
  imp: { com: [40, 90], hf: [5, 15], sf: [18, 40] },
};
function wait(us: UsState, m: UsMeasure, st: MeasureStage): number { const [a, b] = PACE[m.k][st] ?? [1, 3]; return b <= a ? a : a + rngFor(us, 'cong.pace', m.id + '/' + st).int(0, b - a); }
function refresh(us: UsState): void { const X = ext(us); let d = 0; for (const m of us.fed.msr) if (!d || m.due < d) d = m.due; X.next = d; }
const sameTopic = (p: Proposal, m: UsMeasure): boolean => {
  if (p.nom || m.nom) return !!p.nom && !!m.nom && p.nom.of === m.nom.of;
  if (p.rule || m.rule) return !!p.rule && !!m.rule && p.rule[0] === m.rule[0];
  if (p.ref !== undefined && p.ref === m.ref) return true;
  if (p.k === 'amend' || p.k === 'admit' || p.k === 'war' || p.k === 'imp') return p.k === m.k && p.ref === m.ref;
  if (p.k === 'cr' || p.k === 'approp' || p.k === 'debt') return p.k === m.k;
  return (m.k === 'law' || m.k === 'recon') && p.dom !== undefined && p.dom === m.dom;
};
/** Ügy benyújtása. `null`: a napirend megtelt (CAPS.msr) vagy azonos tárgyú ügy már folyamatban van. Kinevezésnél a jelölt mindig kitalált személy (valós jelöltre hibát dob). */
export function propose(w: World, p: Proposal): UsMeasure | null {
  const us = usOf(w), X = ext(us);
  if ((p.k === 'nom' || p.k === 'vp') && !p.nom) throw new Error('kinevezési ügy jelölt nélkül');
  if (p.nom) { if (isReal(p.nom.p)) throw new Error('valós személy nem lehet jelölt kinevezésre: ' + p.nom.of); if (!isFict(p.nom.p) || !us.ppl.a[p.nom.p]) throw new Error('a jelölt nem tárolt kitalált személy: ' + p.nom.p); parseOffice(p.nom.of); }
  if (p.k === 'imp' && (!p.ref || isReal(holder(us, p.ref)?.h) || !isFict(holder(us, p.ref)?.h))) throw new Error('felelősségre vonás csak kitalált tisztségviselő ellen indítható');
  if (p.k === 'rule' && !p.rule) throw new Error('intézményi szabály ügye kulcs nélkül');
  if (p.dom !== undefined && !(p.dom >= 0 && p.dom < DOMAINS.length)) throw new Error('ismeretlen szakpolitikai terület: ' + p.dom);
  if (us.on !== 1 || us.fed.msr.length >= CAPS.msr || us.fed.msr.some((m) => sameTopic(p, m))) return null;
  // a rendes javaslatok a napirend egy részét szabadon hagyják a határidős ügyeknek és a kinevezéseknek
  if ((p.k === 'law' || p.k === 'recon') && us.fed.msr.length >= CAPS.msr - 8) return null;
  const ch = p.k === 'nom' || (p.k === 'rule' && (p.rule![0].startsWith('cloture.') || p.rule![0] === 'reconcile')) ? 'S' : p.k === 'imp' || p.k === 'cr' || p.k === 'approp' ? 'H' : p.ch ?? 'H';
  const m: UsMeasure = { id: 'm' + ++X.n, k: p.k, t: p.t, by: p.by, ch, wt: r4(clamp01(p.wt)), d0: w.day, st: 'com', due: w.day, why: p.why.slice(0, CAPS.why) };
  if (p.cu !== undefined) m.cu = p.cu; if (p.nom) m.nom = { p: p.nom.p, of: p.nom.of }; if (p.ref !== undefined) m.ref = p.ref; if (p.rule) m.rule = [p.rule[0], p.rule[1]];
  if (p.dom !== undefined) { m.dom = p.dom; if (p.to !== undefined) { const q = us.fed.pol[p.dom]; m.to = r4(clamp01(p.to)); m.cut = r4((q + m.to) / 2); m.side = m.to < q ? -1 : 1; } }
  if (p.pub !== undefined && (p.k === 'amend' || p.k === 'admit' || p.k === 'rule')) { if (!(p.pub >= 0 && p.pub <= 1)) throw new Error('hibás támogatottság: ' + p.pub); (X.pub ??= {})[m.id] = r4(p.pub); }
  m.due = Math.max(w.day, p.due ?? w.day + wait(us, m, 'com')); us.fed.msr.push(m); X.next = X.next ? Math.min(X.next, m.due) : m.due;
  if (!isMust(m.k) && m.k !== 'nom' && m.k !== 'vp') { count(w, 'cong.msr'); const s = X.st[X.st.length - 1]; if (s) s[2]++; }
  return m;
}
/** Egy folyamatban lévő vagy lezárt ügy az azonosítója szerint. */
export function measure(us: UsState, id: string): UsMeasure | undefined {
  for (const m of us.fed.msr) if (m.id === id) return m; for (let i = us.fed.done.length - 1; i >= 0; i--) if (us.fed.done[i].id === id) return us.fed.done[i]; return undefined;
}

// ================================================================ az elnök

const presMe = (us: UsState): boolean => us.ppl.a[us.fed.pres.h]?.me === 1;
/** Az elnöki hivatal iránya: valós vagy ismeretlen betöltőnél a párt programja, kitaláltnál a program és a saját irány átlaga. */
function presPos(us: UsState): number[] { const f = us.fed.pres, P = partyOf(us, presP(us)), p = us.ppl.a[f.h]; if (p) { const o = ownPos(p); return P ? P.pos.map((v, a) => 0.5 * v + 0.5 * o[a]) : o; } return P ? P.pos : publicIdeal(us); }
/** Az elnöki döntés szabálya: aláírja-e az elnök hivatala az ügyet (az elnök pártjának programja, az ügy iránya és súlya, a felülbírálás esélye alapján), az okokkal. */
export function signOrVeto(w: World, m: UsMeasure): { sign: boolean; why: string[] } {
  const us = usOf(w), F = frame(w, m, true), b = F.pres, why: string[] = [];
  let u = worth(F, b, presPos(us), 0); if (b && b !== F.by && !isMust(m.k)) u += 0.35 * VOTE.opp * F.pol;
  if (isMust(m.k)) u += b && (ext(us).fight[b] || ext(us).dfight[b]) && !(m.k === 'debt' && isReal(us.fed.pres.h)) ? 1.2 : 1;
  u += rngFor(us, 'cong.sign', m.id, m.d0).n(0, 0.4);
  if (m.dom !== undefined && m.to !== undefined) why.push(`az elnök pártjának programja a területen ${num(dot(DOMAIN_AXES[m.dom], presPos(us)), 2)}, a javaslat ${num(us.fed.pol[m.dom], 2)} helyett ${num(m.to, 2)} állást hozna`);
  if (m.by) why.push(b && b === F.by ? `a javaslat az elnök pártjától származik (${short(us, m.by)}), jelentősége ${num(m.wt, 2)}` : `a javaslat nem az elnök pártjától származik (${short(us, m.by)}), jelentősége ${num(m.wt, 2)}`);
  if (u >= 0) return { sign: true, why };
  const f = fracOf(w, 'veto.override'), H = build(us, 'H'), S = build(us, 'S'), p = chance(F, H, needed(f, H.filled)) * chance(F, S, needed(f, S.filled)); why.push(`a felülbírálás becsült esélye ${pct(p, 0)}`);
  return { sign: p > 0.8, why };
}
/** A játékos döntése: elnökként aláírás vagy vétó; tagként a saját szavazata (career.ts hívja). */
export function decidePres(w: World, id: string, sign: boolean): void {
  const us = usOf(w), m = us.fed.msr.find((x) => x.id === id); if (!m || m.st !== 'pres') throw new Error('az ügy nincs az elnök előtt: ' + id); if (!presMe(us)) throw new Error('az elnöki döntés nem a játékosé');
  verdict(w, m, sign, ['az elnök döntése', `az ügy jelentősége ${num(m.wt, 2)}`]); sweep(us); refresh(us);
}
export function castPlayer(w: World, id: string, yea: boolean): void {
  const us = usOf(w), m = us.fed.msr.find((x) => x.id === id); if (!m) throw new Error('nincs ilyen folyamatban lévő ügy: ' + id);
  if (![...us.fed.hou, ...us.fed.sen].some((s) => us.ppl.a[s.h]?.me === 1)) throw new Error('a játékos nem tagja a Kongresszusnak');
  (ext(us).me ??= {})[id] = yea ? 1 : 0;
}

// ================================================================ az ügyek menete

const CHN = { H: 'a Képviselőházban', S: 'a Szenátusban' } as const;
/** Az elakadt ügyek figyelési ideje napokban: az executive.ts (`blockage`) és az evolution.ts (a vitalezárás nyomása) két évre visszamenőleg számolja őket. */
export const STALL_DAYS = 731;
/**
 * A lezárt ügyek ritkítása kötegben, a legrégebbitől: előbb a kinevezések és a határidős ügyek (a frissek kivételével), azután az egyéb lezárt ügyek; a szakpolitikai ügy elakadása vagy bukása `STALL_DAYS` napig csak akkor törlődik,
 * ha már nincs más tétel, mert az olvasói két évre visszamenőleg számolnak vele.
 */
function pruneDone(us: UsState, day: number): void {
  const L = us.fed.done; let n = L.length - CAPS.done + 12; if (L.length <= CAPS.done) return; const out = new Set<UsMeasure>(), age = (m: UsMeasure): number => day - (m.d1 ?? day), stalled = (m: UsMeasure): boolean => !m.nom && (m.res === 'blocked' || m.res === 'failed') && age(m) <= STALL_DAYS;
  for (const ok of [(m: UsMeasure) => (m.nom !== undefined || isMust(m.k)) && age(m) > 60, (m: UsMeasure) => !stalled(m) && age(m) > 60, () => true]) for (const m of L) if (n > 0 && !out.has(m) && ok(m)) { out.add(m); n--; }
  us.fed.done = L.filter((m) => !out.has(m));
}
/** Lezárás: az ügy a lezártak közé kerül, a `law` értesítés viszi tovább. */
function finish(w: World, m: UsMeasure, res: MeasureResult, why: string[], fx?: string[]): void {
  const us = usOf(w), X = ext(us); m.st = 'done'; m.res = res; m.d1 = w.day; m.due = w.day; m.why = [...m.why, ...why].slice(-CAPS.why); if (fx?.length) m.fx = fx.slice(0, CAPS.fx);
  if (X.me) { delete X.me[m.id]; if (!Object.keys(X.me).length) delete X.me; }
  if (X.pub) { delete X.pub[m.id]; if (!Object.keys(X.pub).length) delete X.pub; }
  us.fed.done.push(m); pruneDone(us, w.day);
  note(w, 'law', m.id);
}
/** A lezárt ügyek kivétele a folyamatban lévők közül. */
const sweep = (us: UsState): void => { if (us.fed.msr.some((m) => m.st === 'done')) us.fed.msr = us.fed.msr.filter((m) => m.st !== 'done'); };
const keep = (m: UsMeasure, key: string, t: Tally2): void => { (m.v ??= {})[key] = t.by; };
const voteText = (t: Tally2): string => `${t.yes} igen, ${t.no} nem`;
const quoted = (m: UsMeasure): string => m.t;
/** A pártvonal leírása egy szavazásról: a két legnagyobb cella igenaránya. */
function lines(us: UsState, t: Tally2): string { const g = keys(t.by).sort((a, b) => t.by[b][0] + t.by[b][1] - t.by[a][0] - t.by[a][1] || (a < b ? -1 : 1)).slice(0, 2); return (g.length === 1 && g[0] === 'oth' ? 'igenszavazatok a teljes kamarában: ' : 'igenszavazatok: ') + g.map((k) => `${k === 'oth' ? (g.length === 1 ? 'összesen' : 'többiek') : short(us, k)} ${t.by[k][0]}/${t.by[k][0] + t.by[k][1]}`).join(', '); }

/** Sikertelen ügy: napló, szünet a területen, kiemelt ügynél a benyújtó párt hitele. */
function fail(w: World, m: UsMeasure, res: MeasureResult, text: string, why: string[]): void {
  const us = usOf(w), X = ext(us), s = X.st[X.st.length - 1];
  if (m.dom !== undefined && (m.k === 'law' || m.k === 'recon')) X.cd[m.dom] = w.day + AGENDA.coolFail;
  if ((m.k === 'law' || m.k === 'recon') && s) s[6]++;
  if (!isMust(m.k) && m.k !== 'nom' && m.k !== 'vp' && m.k !== 'imp') { count(w, 'cong.fail'); usLog(w, { k: 'block', lv: 'F', t: `${text}: ${quoted(m)}.`, why: [...m.why.slice(0, 2), ...why], p: [m.by], wt: 0.2 + 0.25 * m.wt }); }
  else if (m.nom) { count(w, 'cong.nom.no'); usLog(w, { k: kindOf(m.nom.of) === 'J' ? 'court.seat' : 'cab', lv: 'F', t: `${text}: {p0} – {o0}.`, why, a: [m.nom.p], o: [m.nom.of], p: [m.by], wt: kindOf(m.nom.of) === 'C' ? 0.5 : 0.8 }); }
  // a saját kormányzása alatt elbukott kiemelt ügy rontja a párt hitelét, és a párt szélsőbb áramlatának ad lendületet (modellfeltevés: kis, halmozódó hatás)
  if ((m.k === 'law' || m.k === 'recon') && m.wt >= 0.55 && m.by && unified(us) && blocOf(us, m.by) === blocOf(us, presP(us))) { const P = partyOf(us, m.by); if (P && P.end === undefined) { discredit(w, m.by, 0.012 * m.wt, why); const c = radical(us, m.by); if (c) pushCurrent(w, m.by, c, { mom: 0.04 }); } }
  finish(w, m, res, why);
  if (m.k === 'cr' || m.k === 'approp' || m.k === 'debt') count(w, 'cong.must.no');
}
/** A párt legradikálisabb élő áramlata. */
function radical(us: UsState, id: PartyId): string { const P = partyOf(us, id); let b = '', v = -1; if (P) for (const c of currents(P)) if (c.sty[2] > v) { v = c.sty[2]; b = c.id; } return b; }

/** Egy ügy következő szakasza. */
function advance(w: World, m: UsMeasure): void {
  const P = path(m), i = P.indexOf(m.st); let j = i + 1;
  // egyeztetés csak akkor kell, ha a két kamara vezetése eltérő változatot fogad el: megosztott Kongresszusban vagy nagy jelentőségű ügynél
  if (P[j] === 'conf') { const us = usOf(w); if (isMust(m.k) || (lead1(us, 'H') === lead1(us, 'S') && m.wt < 0.6)) j++; }
  if (j >= P.length) return; m.st = P[j]; m.due = w.day + wait(usOf(w), m, m.st);
}
/** Az ügy tárgya szerint illetékes bizottság kódja egy kamarában. Modellfeltevés: a fő illetékességi hely (a bizottságok közismert hatásköre szerint; a több bizottságnak kiadott ügyeknél is csak ez számít). */
const REFER: Readonly<Record<'H' | 'S', readonly string[]>> = {
  // a sorrend: DOMAINS (adó, jóléti ellátások, egészségügy, oktatás, munkaügy, energia és környezet, fegyvertartás, reprodukciós jogok, bevándorlás, büntető igazságszolgáltatás, választási szabályok, polgári jogok)
  H: ['WM00', 'WM00', 'IF00', 'ED00', 'ED00', 'IF00', 'JU00', 'IF00', 'JU00', 'JU00', 'HA00', 'JU00'],
  S: ['SSFI00', 'SSFI00', 'SSHR00', 'SSHR00', 'SSHR00', 'SSEG00', 'SSJU00', 'SSHR00', 'SSJU00', 'SSJU00', 'SSRA00', 'SSJU00'],
};
/** A kabinetszintű jelöléseket meghallgató szenátusi bizottság tisztségkódonként (közismert hatáskörök; nem szereplő kódnál a kormányzati ügyek bizottsága). */
const HEARS: Readonly<Record<string, string>> = { DOS: 'SSFR00', TREAS: 'SSFI00', DOD: 'SSAS00', DOJ: 'SSJU00', DOI: 'SSEG00', USDA: 'SSAF00', DOC: 'SSCM00', DOL: 'SSHR00', HHS: 'SSFI00', HUD: 'SSBK00', DOT: 'SSCM00', DOE: 'SSEG00', ED: 'SSHR00', VA: 'SSVA00', EPA: 'SSEV00', DNI: 'SLIN00', CIA: 'SLIN00', USTR: 'SSFI00', SBA: 'SSSB00' };
function refer(k: MeasureKind, dom: number | undefined, ch: 'H' | 'S', m?: UsMeasure): string {
  const J = ch === 'H' ? 'JU00' : 'SSJU00', R = ch === 'H' ? 'HA00' : 'SSRA00';
  switch (k) {
    case 'law': return dom === undefined ? J : REFER[ch][dom];
    case 'recon': return ch === 'H' ? 'BU00' : 'SSBU00';
    case 'nom': { const r = m?.nom ? parseOffice(m.nom.of) : null; return r?.k === 'J' ? 'SSJU00' : HEARS[r?.code ?? ''] ?? 'SSGA00'; }
    case 'vp': return ch === 'H' ? 'JU00' : 'SSRA00';
    case 'admit': return ch === 'H' ? 'II00' : 'SSEG00';
    case 'rule': return m?.rule && !m.rule[0].startsWith('scotus.') ? R : J;
    case 'war': return ch === 'H' ? 'FA00' : 'SSFR00';
    default: return J; // alkotmánymódosítás, felelősségre vonás
  }
}
/**
 * Egy bizottság többségi oldala a kapuhoz: párhuzamos tömbökben a tagok csoportjai (`x` irány, `c` létszám, `b` tömb) – a valós tagok pártonként összevonva, a pártjuk programjával –, `mid` a tengely szerinti középső tag
 * iránya (csak ha mindenki egy tömbhöz tartozik és van szakpolitikai tengely), `chair` a kitalált elnök saját iránya; valós elnök a pártja programjával számít, így róla egyéni állítás nem keletkezik. Nem tárolt számítás.
 */
interface Panel { k: string; n: number; x: (readonly number[])[]; c: number[]; b: (PartyId | '')[]; mid?: readonly number[]; chair?: readonly number[]; fict: boolean; lead: PartyId }
function panel(us: UsState, ch: 'H' | 'S', k: string, dom: number | undefined): Panel | null {
  const M = lead1(us, ch); const c = comOf(us, k); if (!M || !c || !c.m[0]) return null;
  const L = bench0(us, ch, c), nf = L.x.length, bl: (PartyId | '')[] = [], P: Panel = { k, n: nf + L.r.length, x: L.x, c: L.one, b: [], fict: isFict(c.chair), lead: M }; let one = true;
  for (const p of L.ps) { const b = !p || p === M ? M : blocOf(us, p); if (b !== M) one = false; bl.push(b); } for (let i = 0; i < nf; i++) P.b.push(bl[L.pi[i]]);
  if (L.r.length) { const real = realParties(us, ch, L.r, M); P.x = L.x.slice(); P.c = L.one.slice(); for (const id of keys(real)) { const b = blocOf(us, id); if (b !== M) one = false; P.x.push(partyOf(us, id)!.pos); P.c.push(real[id]); P.b.push(b); } }
  if (dom !== undefined && one) P.mid = midmost(P, nf, ranks(L, dom), DOMAIN_AXES[dom]);
  const h = us.ppl.a[c.chair ?? '']; if (h) P.chair = ownPos(h); else if (c.chair) P.chair = partyOf(us, M)!.pos; return P;
}
/** A bizottság a kódja szerint; `COM_AT` a legutóbbi helye a listában (minden találatnál ellenőrizve). */
function comOf(us: UsState, k: string): UsCommittee | undefined { const L = us.fed.com, i = COM_AT.get(k); if (i !== undefined && L[i]?.k === k) return L[i]; for (let j = 0; j < L.length; j++) if (L[j].k === k) { COM_AT.set(k, j); return L[j]; } return undefined; }
const COM_AT = new Map<string, number>();
/** A valós tagok száma pártonként. A kamarából értesítés nélkül kikerült tag a többség pártjával számít, amíg a következő rendezés törli (az ellenőrző jelzi). */
function realParties(us: UsState, ch: 'H' | 'S', R: readonly Pid[], M: PartyId): Record<PartyId, number> {
  const o = seatsOf(us, ch), c0 = ch === 'S' ? 83 : 72, real: Record<PartyId, number> = {}; let p0: string | undefined, id0 = '';
  for (const h of R) {
    const of = officeOf(us, h); let p: string | undefined; if (of) { const i = !o.dup && of.charCodeAt(0) === c0 && of.charCodeAt(1) === 58 ? o.ix.get(h) : undefined; p = i === undefined ? holder(us, of)?.p : o.p[i]; } p ??= M;
    if (p !== p0 || p === '') { const g = groupOf(us, h, p); id0 = partyOf(us, g) ? g : M; p0 = p; } real[id0] = (real[id0] ?? 0) + 1;
  }
  return real;
}
/** A középső tag iránya a tengelyen: a kitalált tagok rendezett sora (`S`) és a pártonként összevont valós tagok közös rendjében az, akinél a létszám fele megvan. Azonos vetületű tagok között közömbös, melyik áll itt. */
function midmost(P: Panel, nf: number, S: Ranks, ax: readonly number[]): readonly number[] {
  let t = P.n / 2, i = 0; const R: number[] = [], V: number[] = []; for (let j = nf; j < P.x.length; j++) { const v = dot(ax, P.x[j]); let k = R.length; while (k > 0 && V[k - 1] > v) { V[k] = V[k - 1]; R[k] = R[k - 1]; k--; } V[k] = v; R[k] = j; }
  let last = P.x[0]; for (let r = 0; i < nf || r < R.length; ) { const j = r >= R.length || (i < nf && S.v[i] <= V[r]) ? S.o[i++] : R[r++]; last = P.x[j]; if ((t -= P.c[j]) <= 0) break; } return last;
}
/** A kitalált tagok rendje egy terület tengelyén (csak a tagsortól és a vonásaiktól függ). */
interface Ranks { o: number[]; v: number[] }
function ranks(L: Majority0, dom: number): Ranks {
  const c = L.dom[dom]; if (c) return c; const ax = DOMAIN_AXES[dom], o: number[] = [], v: number[] = [];
  for (let i = 0; i < L.x.length; i++) { const d = dot(ax, L.x[i]); let k = i; while (k > 0 && v[k - 1] > d) { v[k] = v[k - 1]; o[k] = o[k - 1]; k--; } v[k] = d; o[k] = i; } return (L.dom[dom] = { o, v });
}
/** A súlyozott középső elem sorszáma: `v` szerint növekvő rendben (egyenlőségnél a sorszám dönt) az első, amelynél a felgyűlt súly eléri a `half` értéket. */
function middle(v: readonly number[], c: readonly number[], half: number): number {
  const o: number[] = []; for (let i = 0; i < v.length; i++) { let j = i; while (j > 0 && v[o[j - 1]] > v[i]) { o[j] = o[j - 1]; j--; } o[j] = i; }
  let t = half; for (const i of o) if ((t -= c[i]) <= 0) return i; return o[o.length - 1];
}
/**
 * Egy bizottság többségi oldala személyekre bontva: a kitalált tagok azonosítója (`h`), helye az üléslapon (`at`), iránya (`x`) és pártja (`ps[pi[i]]`), külön a valós tagok azonosítói; `dom` a kitalált tagok rendje
 * területenként, az első kérésnél számolva. Érvényes, amíg a tárolt tagsor azonos, és minden kitalált tag ugyanazon a helyen ül ugyanazzal a párttal és vonásszöveggel; ha valamelyik már nem ül a kamarában, soha. Az eredményt
 * nem változtatja meg.
 */
interface Majority0 { m: string; ok: boolean; h: Pid[]; at: number[]; w: UsPerson[]; p: PartyId[]; t: string[]; x: number[][]; one: number[]; ps: (PartyId | '')[]; pi: number[]; r: Pid[]; dom: (Ranks | undefined)[] }
const SIDE0 = new WeakMap<UsState, Map<string, Majority0>>();
function seatedStill(o: Majority0, S: Seats): boolean { const h = S.h, p = S.p, W = S.who; for (let i = 0; i < o.at.length; i++) { const k = o.at[i], q = o.w[i]; if (h[k] !== o.h[i] || p[k] !== o.p[i] || W[k] !== q || q.g !== o.t[i]) return false; } return true; }
function bench0(us: UsState, ch: 'H' | 'S', c: UsCommittee): Majority0 {
  let C = SIDE0.get(us); if (!C) SIDE0.set(us, (C = new Map())); const S = seatsOf(us, ch), was = C.get(c.k); if (was && was.ok && was.m === c.m[0] && seatedStill(was, S)) return was;
  const o: Majority0 = { m: c.m[0], ok: true, h: [], at: [], w: [], p: [], t: [], x: [], one: [], ps: [], pi: [], r: [], dom: [] };
  for (const h of c.m[0].split(' ')) {
    const p = us.ppl.a[h]; if (!p) { o.r.push(h); continue; } const k = S.ix.get(h) ?? -1; if (k < 0 || S.p[k] !== p.p) o.ok = false; let j = o.ps.indexOf(p.p); if (j < 0) j = o.ps.push(p.p) - 1;
    o.h.push(h); o.at.push(k); o.w.push(p); o.p.push(p.p); o.t.push(p.g); o.x.push(k >= 0 && S.who[k] === p && S.t[k] === p.g ? [S.x[4 * k], S.x[4 * k + 1], S.x[4 * k + 2], S.x[4 * k + 3]] : ownPos(p)); o.one.push(1); o.pi.push(j);
  }
  C.set(c.k, o); return o;
}
/** A bizottság mutatója egy ügyben: a többségi oldal középső tagjának és az elnöknek a frakciófegyelem előtti állásfoglalása (logit). A fő tengelyen az állásfoglalás egyirányú, ezért ott elég a középső tagot kiszámítani. */
function verdictOf(F: Frame, P: Panel): { v: number; med: number; chair?: number } {
  let med = 0; if (P.mid) med = leaning(F, P.mid, P.lead); else { const v: number[] = []; for (let i = 0; i < P.x.length; i++) v.push(leaning(F, P.x[i], P.b[i])); med = v[middle(v, P.c, P.n / 2)]; }
  if (!P.chair) return { v: med, med }; const c = leaning(F, P.chair, P.lead); return { v: (1 - GATE.chair) * med + GATE.chair * c, med, chair: c };
}
const leaning = (F: Frame, x: readonly number[], b: PartyId | ''): number => worth(F, b, x, 0) + shockOf(F, b);
/**
 * A bizottsági kapu: az ügy csak akkor jut a kamara elé, ha az illetékes bizottság többségi oldalának középső tagja és az elnöke együtt támogatja – akkor is, ha a kamara egésze megszavazná. A határidős finanszírozási
 * ügyek nem akadhatnak el itt. Ha a bizottságnak nincs ismert tagja, a kamara többségi tömbjének átlaga helyettesíti (`at` ekkor üres).
 */
function gate(F: Frame, ch: 'H' | 'S'): { ok: boolean; at: string; why: string[] } {
  const M = lead1(F.us, ch), m = F.m; if (!M || isMust(m.k)) return { ok: true, at: '', why: [] };
  const lim = m.k === 'nom' ? GATE.nom : m.k === 'vp' ? GATE.vp : GATE.law, e = rngFor(F.us, 'cong.gate', m.id + ch, m.d0).n(0, GATE.noise), P = panel(F.us, ch, refer(m.k, m.dom, ch, m), m.nom ? undefined : m.dom);
  if (!P) { const H = build(F.us, ch); values(F, H); yesRates(F, H, none); const v = medOf(H, M); return { ok: v + e > lim, at: '', why: [`${CHN[ch]} a többségi tömb támogatottsági mutatója ${num(v, 2)} (a napirendre vételhez legalább ${num(lim, 2)} kell)`] }; }
  const r = verdictOf(F, P), why = [`${CHN[ch]} illetékes: ${comHu(P.k)}; a többségi oldal ${P.n} tagjából a középső mutatója ${num(r.med, 2)} (legalább ${num(lim, 2)} kell)`]; if (P.fict && r.chair !== undefined) why.push(`a bizottság kitalált elnökének mutatója ${num(r.chair, 2)}`);
  return { ok: r.v + e > lim, at: P.k, why };
}
const PASSED: { ok: boolean; at: string; why: string[] } = { ok: true, at: '', why: [] };
/** Az esedékes szakasz lefolytatása. */
function step(w: World, m: UsMeasure): void {
  const us = usOf(w), X = ext(us);
  if (m.nom) { const p = us.ppl.a[m.nom.p]; if (!p || p.dead !== undefined || p.out !== undefined) { finish(w, m, 'withdrawn', ['a jelölt a döntés előtt visszalépett vagy már nem elérhető']); return; } }
  if (m.k === 'imp') { const h = holder(us, m.ref ?? ''); if (!us.fed.imp || !h || h.h !== us.fed.imp.p) { finish(w, m, 'withdrawn', ['a tisztség betöltője az eljárás lezárása előtt megváltozott']); delete us.fed.imp; return; } }
  // ha a szabályozás az eljárás közben (rendelettel, bírósági döntéssel, más törvénnyel) már elérte vagy túlhaladta a javaslat célját, az ügy okafogyottá vált
  if ((m.k === 'law' || m.k === 'recon') && m.st !== 'ov' && m.dom !== undefined && m.to !== undefined && m.side !== undefined && m.side * (m.to - us.fed.pol[m.dom]) < 0.004) { count(w, 'cong.moot'); X.cd[m.dom] = w.day + 60; finish(w, m, 'withdrawn', [`a hatályos szabályozás időközben elérte a javaslat célját (${num(us.fed.pol[m.dom], 2)}, a javaslat ${num(m.to, 2)})`]); return; }
  switch (m.st) {
    case 'com': {
      if (senateRule(m) && !fictLeader(us, 'S')) { fail(w, m, 'failed', 'A Szenátus többségi vezetése nem tűzte napirendre a javaslatot', ['a többségi vezetés nem kezdeményez a szokásostól eltérő ügyrendi szavazást (0 indítvány)']); return; }
      const g = isMust(m.k) ? PASSED : gate(frame(w, m), m.ch); if (!g.ok) { if (m.k === 'imp' && us.fed.imp) { const I = us.fed.imp; delete us.fed.imp; if (I.of === 'P') settled(w); usLog(w, { k: 'imp', lv: 'F', t: 'A bizottsági vizsgálat vádemelési javaslat nélkül zárult: {p0} – {o0}.', a: [I.p], o: [I.of], why: g.why.slice(0, 2), p: [m.by] }); } fail(w, m, m.nom ? 'no' : 'failed', m.nom ? 'A bizottság nem terjesztette a Szenátus elé a jelölést' : 'A javaslat nem jutott ki a bizottságból', g.why); return; }
      advance(w, m); if (m.k === 'imp' && us.fed.imp) { us.fed.imp.stg = 'house'; us.fed.imp.due = m.due; } return;
    }
    case 'cl': {
      const key: FedKey = m.nom ? (kindOf(m.nom.of) === 'J' ? 'cloture.sc' : 'cloture.nom') : 'cloture.leg', f = fracOf(w, key), F = frame(w, m), H = build(us, 'S'), t = roll(F, H, 'cl', clExtra(us)), half = Math.abs(f - 0.5) < 1e-9, need = half ? 0 : needed(f, H.n);
      keep(m, 'cl', t); count(w, 'cong.cl');
      if (half ? t.yes > t.no || tie(w, F, t) : t.yes >= need) { count(w, 'cong.cl.ok'); advance(w, m); return; }
      fail(w, m, m.nom ? 'no' : 'blocked', m.nom ? 'A Szenátus nem zárta le a vitát a jelölésről' : 'A Szenátus nem zárta le a vitát', [`a vita lezárásához ${half ? 'egyszerű többség' : need + ' szavazat'} kellett, ${t.yes} támogatta`, lines(us, t)]); return;
    }
    case 'hf': case 'sf': {
      const ch = m.st === 'hf' ? 'H' : 'S', F = frame(w, m), second = m.ch !== ch;
      if (second && m.k !== 'imp') { const g = gate(F, ch); if (!g.ok) { fail(w, m, m.nom ? 'no' : 'failed', g.at ? `Nem jutott ki a bizottságból ${CHN[ch]}` : `Nem került napirendre ${CHN[ch]}`, [...g.why, `a kamarát irányítja: ${short(us, lead1(us, ch))}`]); return; } }
      const H = build(us, ch), frac = m.k === 'amend' ? fracOf(w, 'amend.prop') : m.k === 'imp' ? fracOf(w, ch === 'H' ? 'impeach.house' : 'impeach.senate') : m.k === 'vp' ? fracOf(w, 'a25.vp') : 0.5, t = roll(F, H, m.st, none); keep(m, m.st, t);
      const need = needed(frac, t.yes + t.no), ok = t.yes >= need || (frac === 0.5 && ch === 'S' && tie(w, F, t));
      if (!ok) { fail(w, m, m.nom ? 'no' : 'failed', `Elbukott a szavazáson ${CHN[ch]}`, [`${voteText(t)}; a szükséges többség ${need}`, lines(us, t)]); if (m.k === 'imp') impEnd(w, m, ch, t, need); return; }
      const P = path(m); if (P[P.length - 1] === m.st) { passed(w, m, t); return; }
      advance(w, m); if (m.k === 'imp' && us.fed.imp) { us.fed.imp.stg = 'trial'; us.fed.imp.due = m.due; usLog(w, { k: 'imp', lv: 'F', t: 'A Képviselőház vádat emelt: {p0} – {o0}. Az eljárás a Szenátus elé kerül.', a: [us.fed.imp.p], o: [us.fed.imp.of], why: [...m.why.slice(0, 2), voteText(t), lines(us, t)], p: [m.by] }); count(w, 'cong.imp.house'); } return;
    }
    case 'conf': {
      // a két kamara változatának összehangolása: az új állás a két többség középső tagjai felé húzódik (a tartalom szűkül, irányt nem vált)
      if (m.dom !== undefined && m.to !== undefined && (m.k === 'law' || m.k === 'recon')) {
        const q = us.fed.pol[m.dom], a = partyOf(us, lead1(us, 'H')), b = partyOf(us, lead1(us, 'S')); let f = 0.92; if (a && b && a.id !== b.id) f = 0.72; m.to = r4(q + (m.to - q) * f); m.cut = r4((q + m.to) / 2);
      }
      advance(w, m); return;
    }
    case 'pres': {
      if (!us.fed.pres.h) { verdict(w, m, true, ['az elnöki tisztség betöltetlen; a javaslat az alkotmányos határidő (10 nap) leteltével aláírás nélkül lép hatályba']); return; }
      if (presMe(us) && X.me?.['p' + m.id] === undefined) {
        // a játékos döntésére vár; ha a határidőig nem dönt, a javaslat aláírás nélkül lép hatályba
        const end = w.day + fedNum(w, 'veto.days') + 2; (X.me ??= {})['p' + m.id] = 1; m.due = end; return;
      }
      if (presMe(us)) { delete X.me!['p' + m.id]; verdict(w, m, true, ['az elnök a határidőig nem döntött; a javaslat aláírás nélkül lépett hatályba', `a határidő ${fedNum(w, 'veto.days')} nap`]); return; }
      const v = signOrVeto(w, m); verdict(w, m, v.sign, v.why); return;
    }
    case 'ov': {
      const f = fracOf(w, 'veto.override'), F = frame(w, m); let ok = true; const why: string[] = [];
      for (const ch of [m.ch, m.ch === 'H' ? 'S' : 'H'] as const) { const H = build(us, ch), t = roll(F, H, 'ov' + ch, (b) => (b === F.pres ? -0.5 : 0.3)), need = needed(f, t.yes + t.no); keep(m, ch === 'H' ? 'ov.h' : 'ov.s', t); why.push(`${CHN[ch]} ${voteText(t)}, szükséges ${need}`); if (t.yes < need) { ok = false; break; } }
      if (ok) { count(w, 'cong.ov'); const s = X.st[X.st.length - 1]; if (s) s[5]++; enact(w, m, ['a Kongresszus felülbírálta az elnöki vétót', ...why], false); }
      else fail(w, m, 'vetoed', 'Az elnöki vétó érvényben maradt', why);
      return;
    }
    case 'done': return;
  }
}
/** Szavazategyenlőség a Szenátusban: az alelnök dönt (ha a szabály él, és a tisztség betöltött), a pártja álláspontja szerint. */
function tie(w: World, F: Frame, t: Tally2): boolean { const us = F.us, p = us.fed.vp; if (t.yes !== t.no || fedNum(w, 'vp.tie') !== 1 || !p.h || !partyOf(us, p.p)) return false; return worth(F, blocOf(us, p.p), partyOf(us, p.p)!.pos, 0) > 0; }
/** Kitalált-e a kamara többségi vezetése (a rendkívüli, normaszegő eljárások feltétele). */
function fictLeader(us: UsState, ch: 'H' | 'S'): boolean { return isFict(us.fed.lead[ch === 'H' ? 'spk' : 'smaj']); }

/** Az elnök döntése egy elfogadott ügyről. */
function verdict(w: World, m: UsMeasure, sign: boolean, why: string[]): void {
  const us = usOf(w), X = ext(us), s = X.st[X.st.length - 1]; if (X.me) { delete X.me['p' + m.id]; if (!Object.keys(X.me).length) delete X.me; }
  if (sign) { enact(w, m, why, true); return; }
  count(w, 'cong.veto'); if (s) s[4]++;
  // zsebvétó: a Kongresszus az utolsó ülésnapja után már nem kaphatja vissza a javaslatot
  if (fedNum(w, 'veto.pocket') === 1 && adjourned(w)) { usLog(w, { k: 'veto', lv: 'F', t: `Az elnök aláírásának hiányában a javaslat a Kongresszus elnapolása miatt nem lépett hatályba: ${quoted(m)}.`, why, p: [m.by], wt: 0.35 + 0.3 * m.wt }); fail1(w, m, 'pocket', why); return; }
  usLog(w, { k: 'veto', lv: 'F', t: `Az elnöki hivatal vétót emelt: ${quoted(m)}.`, why, p: [m.by, presP(us)], wt: 0.4 + 0.3 * m.wt });
  m.st = 'ov'; m.due = w.day + 4 + rngFor(us, 'cong.pace', m.id + '/ov').int(0, 10); m.why = [...m.why.slice(0, 2), ...why].slice(0, CAPS.why); if (isMust(m.k)) m.due = w.day + 1;
}
/** Lezárás külön naplóbejegyzés nélkül. */
function fail1(w: World, m: UsMeasure, res: MeasureResult, why: string[]): void { const us = usOf(w), X = ext(us); if (m.dom !== undefined) X.cd[m.dom] = w.day + AGENDA.coolFail; finish(w, m, res, why); }
/** A Kongresszus elnapolása: a páros év december 20-a után, az új Kongresszus megalakulásáig (modellfeltevés a rendes ülésszak végére). */
const adjourned = (w: World): boolean => { const t = ymd(w.day); return (t.y % 2 === 0 && t.m === 12 && t.d > 20) || (t.y % 2 === 1 && t.m === 1 && w.day < congressStart(w, t.y)); };

/** Elfogadott, elnöki aláírást nem igénylő ügy (kinevezés, alelnök, alkotmánymódosítási javaslat, szenátusi ügyrend, elmozdító ítélet). */
function passed(w: World, m: UsMeasure, t: Tally2): void {
  const us = usOf(w), why = [voteText(t), lines(us, t)];
  if (m.k === 'nom' || m.k === 'vp') { count(w, 'cong.nom.ok'); usLog(w, { k: m.nom && kindOf(m.nom.of) === 'J' ? 'court.seat' : 'cab', lv: 'F', t: `${m.k === 'vp' ? 'A Kongresszus két háza' : 'A Szenátus'} megerősítette a jelölést: {p0} – {o0}.`, why, a: [m.nom!.p], o: [m.nom!.of], p: [m.by], wt: kindOf(m.nom!.of) === 'C' ? 0.3 : 0.75 }); finish(w, m, 'ok', why); return; }
  if (m.k === 'imp') { impEnd(w, m, 'S', t, 0, true); finish(w, m, 'ok', why); return; }
  if (m.k === 'rule') { setRule(w, -1, m.rule![0] as FedKey, m.rule![1], [...m.why.slice(0, 2), ...why]); if (senateRule(m)) nudge(w, { ap: blocOf(us, m.by) === blocOf(us, presP(us)) ? -1.2 : 0, apk: 5 }); finish(w, m, 'ok', why, ['a Szenátus ügyrendje egyszerű többséggel módosult']); return; }
  if (m.k === 'amend') { count(w, 'cong.amend'); usLog(w, { k: 'amend', lv: 'F', t: `A Kongresszus mindkét háza elfogadta az alkotmánymódosítási javaslatot: ${quoted(m)}.`, why: [...m.why.slice(0, 2), ...why], fx: ['a javaslat a tagállamok elé kerül megerősítésre'], p: [m.by] }); }
  finish(w, m, 'ok', why);
}
/** Törvény kihirdetése: a szakpolitika, a költségvetés vagy a szabály változása, az ellenhatás és a napló. `signed`: az elnök jóváhagyásával. */
function enact(w: World, m: UsMeasure, why: string[], signed: boolean): void {
  const us = usOf(w), X = ext(us), fx: string[] = [], s = X.st[X.st.length - 1];
  const last = m.v ? m.v[m.ch === 'H' ? 'sf' : 'hf'] : undefined, votes = last ? lines(us, { yes: 0, no: 0, by: last }) : '';
  if (isMust(m.k)) { if (!signed) m.why = [why[0], ...m.why].slice(0, CAPS.why); funded(w, m, fx); finish(w, m, 'law', why, fx); return; }
  if (m.k === 'law' || m.k === 'recon') {
    if (m.dom !== undefined && m.to !== undefined) {
      const q = us.fed.pol[m.dom]; X.ls[m.dom] = w.day; X.cd[m.dom] = w.day + AGENDA.cool;
      const c = setPolicy(us, m.dom, m.to, signed); fx.push(`${TOPIC[m.dom].n}: a szövetségi szakpolitika állása ${num(q, 2)} → ${num(us.fed.pol[m.dom], 2)}`);
      if (c > 0) { nudge(w, { ap: -c, apk: 6 }); if (c >= 0.1) fx.push(`a közvélemény ellenhatása −${num(c)} pont az elnöki megítélésben (a közvélemény állása ${num(publicPos(us, m.dom), 2)})`); }
    }
    if (m.k === 'recon') { count(w, 'cong.recon'); }
    count(w, 'cong.law'); count(w, unified(us) ? 'cong.law.uni' : 'cong.law.div'); if (s) s[3]++;
    if (m.cu && m.by && partyOf(us, m.by)?.end === undefined) pushCurrent(w, m.by, m.cu, { mom: 0.03 * m.wt });
  } else if (m.k === 'rule') fx.push('a szabály a törvényben megadott napon, futó választás és megbízatás után lép hatályba'); // evolution.ts
  usLog(w, { k: m.k === 'admit' ? 'admit' : m.k === 'rule' ? 'reform' : 'law', lv: 'F', t: `Törvény lett${m.k === 'recon' ? ' (költségvetési egyeztető eljárásban)' : ''}: ${quoted(m)}.`, why: [...m.why.slice(0, 2), ...why.slice(0, 1), votes].filter(Boolean), fx, p: [m.by], wt: 0.35 + 0.4 * m.wt });
  finish(w, m, 'law', why, fx);
}

// ================================================================ szakpolitika

/** A közvélemény állásán túli elmozdulás ellenhatása pontban: az elmozdulás túllövő szakaszának hossza × átlagos távolsága a közvéleménytől. A közvélemény felé tett lépés nem kerül semmibe. */
export function overshoot(from: number, to: number, pub: number): number {
  const s = Math.sign(to - from); if (!s) return 0; const a = Math.max(0, s * (from - pub)), b = s * (to - pub); return b <= a ? 0 : (OVERSHOOT * (b - a) * (a + b)) / 2;
}
/** Az állás átírása; visszaadja az elnöki megítélés veszteségét (csak ha az elnök jóváhagyta). */
function setPolicy(us: UsState, dom: number, to: number, own: boolean): number { const q = us.fed.pol[dom], t = r4(clamp01(to)); us.fed.pol[dom] = t; return own ? backlash(us, overshoot(q, t, publicPos(us, dom))) : 0; }
/** Telítődés: a már felgyűlt ellenhatás mellett az újabb túllövés kevesebbet ront (az elnöki megítélés 6. összetevőjéből számolva). */
const backlash = (us: UsState, x: number): number => r4(Math.min(5, x) / (1 + Math.max(0, -us.env.apd[6]) / SATURATE));
/** A szövetségi szakpolitika elmozdítása egy területen (törvény, elnöki rendelet vagy bírósági döntés következményeként); naplóz. Ez a `fed.pol` egyetlen írója. */
export function applyPolicy(w: World, dom: number, to: number, by: 'law' | 'eo' | 'court' | 'amend', why: string[]): void {
  const us = usOf(w); if (!(dom >= 0 && dom < DOMAINS.length) || !Number.isFinite(to)) throw new Error('hibás szakpolitikai elmozdítás: ' + dom);
  const q = us.fed.pol[dom], t = by === 'eo' ? clamp(to, q - STEP.eo, q + STEP.eo) : to, c = setPolicy(us, dom, t, by === 'law' || by === 'eo'), z = us.fed.pol[dom]; if (z === q) return;
  const fx = [`${TOPIC[dom].n}: ${num(q, 2)} → ${num(z, 2)}`]; if (c > 0) { nudge(w, { ap: -c, apk: 6 }); if (c >= 0.1) fx.push(`a közvélemény ellenhatása −${num(c)} pont az elnöki megítélésben`); }
  const T = TOPIC[dom], dir = z < q ? T.l : T.r;
  usLog(w, { k: by === 'court' ? 'court.dec' : by === 'eo' ? 'eo' : by === 'amend' ? 'amend' : 'law', lv: 'F', t: by === 'eo' ? `Elnöki rendelet módosította a szövetségi szakpolitikát (${T.n}): ${dir}.` : by === 'court' ? `Bírósági döntés nyomán változott a szövetségi szakpolitika (${T.n}).` : `Változott a szövetségi szakpolitika (${T.n}): ${dir}.`, why: why.length ? why : [`az elmozdulás ${num(z - q, 2)} a 0–1 skálán`], fx, wt: 0.4 });
}

// ================================================================ napirend

/** Egy párt programja egy területen. */
const programme = (us: UsState, id: PartyId, dom: number): number => { const P = partyOf(us, id); return P ? clamp01(dot(DOMAIN_AXES[dom], P.pos)) : 0.5; };
/** A javaslathoz legközelebbi áramlat (a kezdeményező szárny). */
function patron(us: UsState, id: PartyId, dom: number, to: number): string | undefined { const P = partyOf(us, id); if (!P) return undefined; let b: string | undefined, v = Infinity; for (const c of currents(P)) { const d = Math.abs(dot(DOMAIN_AXES[dom], c.pos) - to) - 0.05 * c.w; if (d < v) { v = d; b = c.id; } } return b; }
function recess(w: World): boolean { const t = ymd(w.day); switch (t.m) { case 8: return true; case 12: return t.d > 20; case 10: return t.y % 2 === 0 && t.d > 8; case 1: return t.d < 6 || (t.y % 2 === 1 && w.day < congressStart(w, t.y)); } return false; }
/** Ami egy javaslat mérlegelésekor a változatok között azonos: a kamarák, a szükséges szavazatok, a vezető pártok és az elnöki hivatal iránya. */
interface Outlook { F: Frame; H: House; S: House; nH: number; nS: number; nC: number; cl: Extra; MH: PartyId | ''; MS: PartyId | ''; pres: number[] | null }
/** Az új ügy esélye a teljes úton (sorsolás nélkül): bizottsági kapuk, a két kamara, a vitalezárás és az elnök. */
function prospects(o: Outlook, PH: Panel | null, PS: Panel | null): number {
  const { F, H, S, MH, MS } = o; values(F, H); yesRates(F, H, none); const h = odds(H, o.nH), mh = MH && !PH ? medOf(H, MH) : 0;
  values(F, S); yesRates(F, S, none); const s = odds(S, o.nS), ms = MS && !PS ? medOf(S, MS) : 0; let cl = 1; if (F.m.k !== 'recon') { yesRates(F, S, o.cl); cl = odds(S, o.nC); }
  let p = h * Math.min(cl, s); if (MH) p *= expit(5 * ((PH ? verdictOf(F, PH).v : mh) - GATE.law)); if (MS) p *= expit(5 * ((PS ? verdictOf(F, PS).v : ms) - GATE.law));
  if (o.pres) p *= expit(3 * worth(F, F.pres, o.pres, 0)); return p;
}
/** A heti napirend: a szereplők (a két kamara többsége és az elnök pártja) a programjuk és a hatályos szakpolitika távolsága szerint kezdeményeznek. */
function agenda(w: World): void {
  const us = usOf(w), X = ext(us); if (recess(w)) return;
  const actors: { p: PartyId; ch: 'H' | 'S'; wt: number }[] = [], h = lead1(us, 'H'), s = lead1(us, 'S'), pr = presP(us);
  // a közös figyelem (összsúly) állandó: megosztott kormányzásnál a szereplők osztoznak rajta, az elnök programja a kongresszusi többségével együtt erősebb (modellfeltevés)
  const add = (p: PartyId | '', ch: 'H' | 'S', wt: number): void => { if (!p || !partyOf(us, p)) return; for (const a of actors) if (a.p === p) { a.wt += wt; return; } actors.push({ p, ch, wt }); };
  add(h, 'H', 0.5); add(s, 'S', 0.4); add(pr, pr === s && pr !== h ? 'S' : 'H', h === pr || s === pr ? 0.5 : 0.25); if (!actors.length) return;
  let open = 0, busy = 0; for (const m of us.fed.msr) if (m.k === 'law' || m.k === 'recon') { open++; if (m.dom !== undefined) busy |= 1 << m.dom; } const room = clamp01(1 - open / AGENDA.live); if (room <= 0) return;
  const nd = DOMAINS.length, r = rngFor(us, 'cong.week', 'agenda', w.day), u0 = r.f(); if (!(u0 < 0.85)) return; // ennyi a heti esély felső korlátja
  for (let d = 0; d < nd; d++) if (X.cd[d] > w.day) busy |= 1 << d; if (busy === (1 << nd) - 1) return;
  const W = new Array<number>(actors.length * nd).fill(0), tot = urges(us, X, w.day, actors, busy, W); if (!(tot > 0) || !(u0 < clamp(AGENDA.rate * tot * room * 0.2, 0, 0.85))) return;
  let u = r.f() * tot, k = 0; while (k < W.length - 1 && (u -= W[k]) >= 0) k++;
  draft(w, actors[Math.floor(k / nd)], k % nd, r);
}
/** A szereplők késztetése területenként (`W`: szereplő × terület; a lezárt vagy folyamatban lévő területeké 0); visszaadja az összegét. */
function urges(us: UsState, X: CongressExt, day: number, actors: readonly { p: PartyId; wt: number }[], busy: number, W: number[]): number {
  const nd = DOMAINS.length, pub = publicIdeal(us), pol = us.fed.pol, rest: number[] = [], need: number[] = []; let tot = 0;
  for (let d = 0; d < nd; d++) { const off = busy & (1 << d); rest.push(off ? 0 : Math.abs(clamp01(dot(DOMAIN_AXES[d], pub)) - pol[d])); need.push(off ? 0 : (VOTE.need * clamp01(((day - X.ls[d]) / 365.25 - VOTE.needFrom) / VOTE.needSpan)) / VOTE.need); }
  for (let i = 0; i < actors.length; i++) { const a = actors[i], x = partyOf(us, a.p)!.pos; for (let d = 0; d < nd; d++) if (!(busy & (1 << d))) { const gap = Math.abs(clamp01(dot(DOMAIN_AXES[d], x)) - pol[d]), v = a.wt * SALIENCE[d] * (gap + 0.6 * rest[d] + 0.1 * need[d]); W[i * nd + d] = v; tot += v; } }
  return tot;
}
const LAWS: readonly ('law' | 'recon')[] = ['law'], BOTH: readonly ('law' | 'recon')[] = ['law', 'recon'], PACES: readonly number[] = [1, 0.6, 0.25];
/** Javaslat megfogalmazása: a szereplő a programja irányában azt a lépésközt választja, amelynek várható haszna (a siker esélyével súlyozva) a legnagyobb. */
function draft(w: World, a: { p: PartyId; ch: 'H' | 'S' }, dom: number, r: Rng): void {
  const us = usOf(w), X = ext(us), q = us.fed.pol[dom], aim = programme(us, a.p, dom), gap = aim - q, need = needOf(us, w.day, dom) / VOTE.need, cl = fracOf(w, 'cloture.leg'), MH = lead1(us, 'H'), MS = lead1(us, 'S');
  const recon = BUDGETARY.includes(dom) && X.rec !== fyOf(w, w.day) && cl > 0.5 && !us.fed.msr.some((m) => m.k === 'recon') && MH === MS;
  let best: { k: 'law' | 'recon'; to: number; p: number; v: number } | null = null; const base = Math.max(Math.abs(gap), 0.03) * (Math.sign(gap) || 1);
  const H = build(us, 'H'), S = build(us, 'S'), m: UsMeasure = { id: 'm?', k: 'law', t: '', by: a.p, ch: a.ch, dom, to: q, wt: 0.5, d0: w.day, st: 'com', due: w.day, why: [] }, F = frame(w, m, true);
  const o: Outlook = { F, H, S, nH: needed(0.5, H.filled), nS: needed(0.5, S.filled), nC: needed(cl, S.n), cl: clExtra(us), MH, MS, pres: us.fed.pres.h ? presPos(us) : null };
  for (const k of recon ? BOTH : LAWS) {
    const PH = panel(us, 'H', refer(k, dom, 'H'), dom), PS = panel(us, 'S', refer(k, dom, 'S'), dom), st0 = clamp(base, -STEP[k], STEP[k]); m.k = k;
    for (let i = 0; i < PACES.length; i++) {
      const st = st0 * PACES[i], to = clamp01(q + st); m.to = F.t = to;
      const p = prospects(o, PH, PS), v = (AGENDA.msg + p) * (0.02 + Math.abs(st)) * (k === 'recon' ? 0.92 : 1) + p * 0.05 * need; if (!best || v > best.v) best = { k, to, p, v };
    }
  }
  if (!best) return;
  // kevés eséllyel induló ügy csak a program felmutatására kerül elő, a siker esélyével arányosan ritkábban
  if (r.f() > 0.12 + 1.6 * best.p) { X.cd[dom] = w.day + 45; return; }
  const st = Math.abs(best.to - q), wt = clamp(0.25 + 3.2 * st + 0.15 * (SALIENCE[dom] - 0.8), 0.15, 0.9), T = TOPIC[dom], t = st < 0.035 ? T.b : best.to < q ? T.l : T.r, cu = patron(us, a.p, dom, best.to);
  const why = [`${short(us, a.p)}: a párt programja a területen ${num(aim, 2)}, a hatályos szövetségi szabályozás ${num(q, 2)}`, `a közvélemény állása ${num(publicPos(us, dom), 2)}; az elfogadás becsült esélye ${pct(best.p, 0)}`];
  if (need > 0.3) why.push(`a területen ${num((w.day - X.ls[dom]) / 365.25)} éve nem született jelentős törvény`);
  if (best.k === 'recon') X.rec = fyOf(w, w.day);
  propose(w, { k: best.k, t, by: a.p, ch: a.ch, dom, to: best.to, wt, why, ...(cu ? { cu } : {}) });
}

// ================================================================ költségvetés

/** A pénzügyi év, amelybe a nap esik (a kezdőhónap szabály szerint). */
function fyOf(w: World, day: number): number { const t = ymd(day); return t.y + (t.m >= fedNum(w, 'fy.start') ? 1 : 0); }
const fyEnd = (w: World, fy: number): number => dayOf(fy, fedNum(w, 'fy.start'), 1) - 1;
/** A finanszírozási határidő naptári tételei: az éves előirányzatok benyújtása (`a`), az átmeneti finanszírozás (`c`), a határidő maga. */
function planFund(w: World): void {
  const us = usOf(w), b = us.fed.bud, T = b.until, fy = fyOf(w, T + 1); unschedule(w, 'fund');
  schedule(w, T, 'fund', String(fy)); const c = T - 11, a = T - (b.stt === 'ok' ? 80 : 45); if (c > w.day) schedule(w, c, 'fund', `${fy}:c`); if (a > w.day) schedule(w, a, 'fund', `${fy}:a`); else if (c > w.day) schedule(w, w.day + 1, 'fund', `${fy}:a`);
}
/**
 * A finanszírozási határidő előrehozása a `day` napra (homokozó): a kongresszusi eljárás onnan a rendes úton halad, leállás csak akkor kezdődik, ha a felek a határidőig nem jutnak dűlőre. Hamis, ha leállás van folyamatban, a szövetségi rend szünetel,
 * vagy a nap nem a mai és az eddigi határidő közé esik (a meghosszabbítás előkészítésére legalább 12 nap kell).
 */
export function hasten(w: World, day: number): boolean { const us = usOf(w), b = us.fed.bud; if (us.on !== 1 || !us.x?.congress || b.shut || day < w.day + 12 || day >= b.until) return false; b.until = day; planFund(w); return true; }
/** Vétóképes-e a tömb a finanszírozási ügyekben: irányít egy kamarát, övé az elnöki hivatal, vagy a Szenátusban megakadályozhatja a vita lezárását. */
function veto(w: World, b: PartyId): boolean {
  const us = usOf(w); if (lead1(us, 'H') === b || lead1(us, 'S') === b || blocOf(us, presP(us)) === b) return true;
  let n = 0, all = 0; const t = tallyOf(us, 'S'); all = t.n; for (const id of keys(t.grp)) if (id && blocOf(us, id) === b) n += t.grp[id]; return n > all - needed(fracOf(w, 'cloture.leg'), all);
}
/** Mely tömbök tartanak ki a követeléseik mellett: a programtávolság, a radikális stílus, a legutóbbi leállás és a választás közelsége szerint. */
function drawFights(w: World, key: string, base: number): Record<PartyId, number> {
  const us = usOf(w), X = ext(us), o: Record<PartyId, number> = {}, pol = polar(us), y = ymd(w.day).y, el = electionDay(y % 2 ? y + 1 : y), near = el - w.day > 0 && el - w.day < 75 ? 1 : 0, uni = unified(us), pp = blocOf(us, presP(us));
  for (const id of us.env.top) {
    const P = partyOf(us, id); if (!P || !veto(w, id)) continue; const r = rngFor(us, 'cong.fight', key + '/' + id, w.day);
    // az egységesen kormányzó párt ritkábban áll ellen a saját kormánya finanszírozásának
    const u = base + FIGHT.polar * (pol - 1) + FIGHT.radical * (P.sty[2] - 0.4) - (X.sd && w.day - X.sd < 365 ? FIGHT.fatigue : 0) - FIGHT.near * near - (uni && id === pp ? 1.2 : 0); if (r.f() < expit(u)) o[id] = r4(clamp(0.6 + 1.8 * (P.sty[2] - 0.4) + r.n(0, 1.25), -2, 4));
  }
  return o;
}
const proposer = (us: UsState): PartyId => lead1(us, 'H') || presP(us) || us.env.top[0];
const deficitWhy = (us: UsState): string => `a kiadás a GDP ${pct(us.fed.bud.out)}-a, a bevétel ${pct(us.fed.bud.rev)}-a`;
function proposeCr(w: World, fy: number, due: number, why: string[]): UsMeasure | null { return propose(w, { k: 'cr', t: `a ${fy}. pénzügyi év átmeneti finanszírozása`, by: proposer(usOf(w)), ref: 'fy' + fy, wt: 0.4, why, due }); }

on('due:fund', 'congress', (w, key) => {
  const us = usOf(w), b = us.fed.bud, X = ext(us), [f, k] = key.split(':'), fy = Number(f); if (us.on !== 1) return;
  if (k === 'a') { X.fight = {}; propose(w, { k: 'approp', t: `a ${fy}. pénzügyi év szövetségi előirányzatai`, by: proposer(us), ref: 'ap' + fy, wt: 0.6, why: [`a jelenlegi finanszírozás ${huDate(b.until)} napjáig tart`, deficitWhy(us)], due: Math.max(w.day + 1, b.until - 34) }); return; }
  if (k === 'c') {
    if (b.until > w.day + 12) return; X.fight = drawFights(w, key, FIGHT.base);
    proposeCr(w, fy, w.day + 2, [`a jelenlegi finanszírozás ${huDate(b.until)} napján lejár`, keys(X.fight).length ? `feltételekhez köti a támogatását: ${keys(X.fight).map((p) => short(us, p)).join(', ')}` : 'a két tömb nem köt feltételt a meghosszabbításhoz (0 kitartó tömb)']); return;
  }
  if (k === 's') { bargain(w, fy); return; }
  if (b.until > w.day || b.shut) return;
  // a határidő napja: kitartó tömb nélkül mindig van szavazás; ha a folyamatban lévő finanszírozási ügy ma még lezárulhat, előbb az fut végig
  for (let i = 0; i < 3 && b.until <= w.day; i++) {
    if (i && keys(X.fight).length) break; if (!keys(X.fight).length && !us.fed.msr.some((m) => m.k === 'cr')) proposeCr(w, fy, w.day, [`a jelenlegi finanszírozás ma (${huDate(b.until)}) lejár`, 'a két tömb nem köt feltételt a meghosszabbításhoz (0 kitartó tömb)']);
    for (const m of us.fed.msr.filter((x) => x.k === 'cr' || x.k === 'approp')) if (b.until <= w.day) rush(w, m); sweep(us); refresh(us);
  }
  if (b.until > w.day) return;
  lapse(w, fy);
});
/** A határidős ügy hátralévő szakaszainak lefolytatása egy napon belül (a Kongresszus a határidő napján gyorsított eljárásban szavaz). */
function rush(w: World, m: UsMeasure): void { for (let i = 0; i < 10 && m.st !== 'done'; i++) { if (m.st === 'pres' && presMe(usOf(w)) && ext(usOf(w)).me?.['p' + m.id] !== undefined && w.day < m.due) return; step(w, m); } } // a játékos elnök döntésére csak a határidőig vár: utána a javaslat aláírás nélkül lép hatályba
const huDate = (d: number): string => { const t = ymd(d); return `${t.y}. ${String(t.m).padStart(2, '0')}. ${String(t.d).padStart(2, '0')}.`; };

/** A finanszírozás lejárt: leállás kezdődik. */
function lapse(w: World, fy: number): void {
  const us = usOf(w), b = us.fed.bud, X = ext(us), pp = blocOf(us, presP(us)); for (const m of us.fed.msr) if ((m.k === 'cr' || m.k === 'approp') && m.st !== 'pres') finish(w, m, 'failed', ['a finanszírozás a határidőig nem készült el']); sweep(us); refresh(us);
  // ha a szavazás a kitartó tömb nélkül bukott el, a finanszírozást elutasító tömb a vita másik oldala
  if (!keys(X.fight).length) { const o = us.env.top.filter((id) => veto(w, id) && id !== lead1(us, 'H')); X.fight = { [o[0] ?? us.env.top[0]]: 0.2 }; }
  const F = keys(X.fight), opp = F.filter((p) => p !== pp).length, own = F.includes(pp) ? 1 : 0, r = rngFor(us, 'cong.lapse', String(fy), w.day);
  // felelősség: a kitartó tömböt okolja inkább a közvélemény, és a népszerűtlen elnök nagyobb részt kap (modellfeltevés)
  const blame = r4(clamp(0.45 * (opp ? 1 : 0) - 0.55 * own + (us.env.ap - 50) / 60 + r.n(0, 0.1), -1, 1));
  b.shut = { from: w.day + 1, k: X.round > 0 && r.f() < 0.65 ? 'part' : r.f() < 0.75 ? 'full' : 'part', blame }; b.stt = 'lapse'; b.fy = fy; count(w, 'cong.shut');
  usLog(w, { k: 'shutdown', lv: 'F', t: `Lejárt a finanszírozás: ${b.shut.k === 'full' ? 'teljes' : 'részleges'} kormányzati leállás kezdődik (${fy}. pénzügyi év).`, why: [`a finanszírozás ${huDate(b.until)} napján lejárt`, `kitart a feltételei mellett: ${F.map((p) => short(us, p)).join(', ')}`, `a két nagy párt programtávolsága a kezdőnapi ${pct(polar(us), 0)}-a`], fx: [`a közvélemény szerinti felelősség mutatója ${num(blame, 2)} (−1 az elnök pártja, +1 az ellenzéke)`], p: F });
  schedule(w, w.day + 2 + r.int(0, 2), 'fund', `${fy}:s`);
}
/** Alku a leállás alatt: a kitartó tömb engedményének esélye a felelőssége, a költségei és az eltelt napok szerint; engedmény után a finanszírozás rendes szavazással áll helyre. */
function bargain(w: World, fy: number): void {
  const us = usOf(w), b = us.fed.bud, X = ext(us), s = b.shut; if (!s) return; const n = w.day - s.from + 1, pp = blocOf(us, presP(us)), next = (): void => schedule(w, w.day + (n < 8 ? 2 : 4), 'fund', `${fy}:s`);
  if (us.fed.msr.some((m) => m.k === 'cr' || m.k === 'approp')) { next(); return; }
  for (const id of keys(X.fight)) {
    const share = id === pp ? (1 - s.blame) / 2 : (1 + s.blame) / 2, cost = share * n * (s.k === 'full' ? 1 : 0.7), u = YIELD.base - YIELD.grit * X.fight[id] + YIELD.cost * cost * 0.5 + YIELD.days * n;
    if (rngFor(us, 'cong.yield', `${fy}/${id}`, w.day).f() < expit(u)) { delete X.fight[id]; usLog(w, { k: 'shutdown', lv: 'F', t: `Engedmény a finanszírozási vitában: ${short(us, id)} enged a feltételeiből.`, why: [`a leállás ${n}. napja`, `a közvélemény a felelősség ${pct(share, 0)}-át tulajdonítja a tömbnek`], p: [id], wt: 0.55 }); }
  }
  if (!keys(X.fight).length) proposeCr(w, fy, w.day + 1, [`a leállás ${n} napja tart`, 'a felek megállapodtak a finanszírozás helyreállításáról (0 kitartó tömb)']);
  next();
}
/** Elfogadott finanszírozási vagy adósságplafon-törvény. */
function funded(w: World, m: UsMeasure, fx: string[]): void {
  const us = usOf(w), b = us.fed.bud, X = ext(us);
  if (m.k === 'debt') { raise(w, fx, m); return; }
  const fy = Number((m.ref ?? '').slice(2)) || fyOf(w, w.day), end = fyEnd(w, fy), from = Math.max(w.day, Math.min(b.until, end)); let until = end;
  if (m.k === 'cr') {
    // az átmeneti megoldás hossza: ősszel jellemzően december közepéig vagy a következő év elejéig, télen március közepéig, tavasszal a pénzügyi év végéig (modellfeltevés a szokásos gyakorlatból)
    const r = rngFor(us, 'cong.cr', String(fy), w.day), t = ymd(from + 1), u = r.f();
    if (t.m >= 9) until = u < 0.68 ? dayOf(t.y, 12, 5 + r.int(0, 15)) : dayOf(t.y + 1, u < 0.88 ? 1 : 3, 10 + r.int(0, 15)); else if (t.m <= 1 || t.m === 12) { const y = t.m === 12 ? t.y + 1 : t.y; until = u < 0.7 ? dayOf(y, t.m === 12 && u < 0.3 ? 2 : 3, 1 + r.int(0, 22)) : end; } else until = u < 0.65 ? end : from + 30 + r.int(0, 30);
    if (until <= from + 10) until = from + 30; until = Math.min(until, end);
  }
  const wasFy = b.fy; b.stt = m.k === 'cr' ? 'cr' : 'ok'; b.until = until; b.fy = fyOf(w, w.day) ; X.fight = {}; X.round = m.k === 'cr' && until < end ? (fy === wasFy || X.round === 0 ? X.round + 1 : 1) : 0;
  count(w, m.k === 'cr' ? 'cong.cr' : 'cong.approp'); fx.push(`a szövetségi kormány finanszírozása ${huDate(until)} napjáig biztosított`);
  for (const o of us.fed.msr) if (o !== m && (o.k === 'cr' || (o.k === 'approp' && m.k === 'approp'))) finish(w, o, 'withdrawn', ['a finanszírozást egy másik törvény rendezte']);
  const last = m.v?.sf ? lines(us, { yes: 0, no: 0, by: m.v.sf }) : '';
  if (b.shut) {
    const n = Math.max(1, w.day - b.shut.from), k = b.shut.k; if (w.day < b.shut.from) count(w, 'cong.shut', -1);
    else { X.sd = w.day; count(w, 'cong.shut.days', n); usLog(w, { k: 'shutdown', lv: 'F', t: `Véget ért a ${k === 'full' ? 'teljes' : 'részleges'} kormányzati leállás ${n} nap után.`, why: [...m.why.slice(0, 2), last].filter(Boolean), fx, p: [m.by] }); if (n > LONG) note(w, 'crisis', 'end:shut'); }
    delete b.shut;
  } else usLog(w, { k: 'budget', lv: 'F', t: `Elfogadták: ${quoted(m)}.`, why: [...m.why.slice(0, 2), last].filter(Boolean), fx, p: [m.by], wt: m.k === 'cr' ? 0.35 : 0.5 });
  planFund(w);
}
/** Ennyi nap után a leállás elhúzódó (az evolution.ts alkotmányos feszültségként kezeli). */
const LONG = 35;
/** A leállás egy napja: a napok számlálása pénzügyi évenként, a felelősség szerinti megítélés- és támogatásvesztés. */
function shutDay(w: World): void {
  const us = usOf(w), b = us.fed.bud, s = b.shut!; if (w.day < s.from) return; const fy = fyOf(w, w.day), h = b.hist[b.hist.length - 1], n = w.day - s.from + 1, sev = s.k === 'full' ? 1 : 0.6;
  if (h && h[0] === fy) h[1]++; else { b.hist.push([fy, 1]); if (b.hist.length > 60) b.hist.shift(); }
  if (n === LONG + 1) note(w, 'crisis', 'shut:' + fy);
  if (n % 7) return;
  // hetente egyszer, a hét napjára összesítve; a hosszú leállás hatása telítődik
  const damp = dexp(-n / 45), pp = blocOf(us, presP(us)), opp = us.env.top.find((x) => x !== pp); nudge(w, { ap: -7 * BLAME.ap * sev * (1 - s.blame) * damp, apk: 5, ...(opp && partyOf(us, opp) ? { p: { [opp]: -7 * BLAME.p * sev * (1 + s.blame) * damp }, half: 120 } : {}) });
}
/** A leállási napok száma a megadott (vagy a folyó) pénzügyi évben; tart-e éppen leállás. */
export function shutdownDays(us: UsState, fy?: number): number { const f = fy ?? us.fed.bud.fy; for (const [y, n] of us.fed.bud.hist) if (y === f) return n; return 0; }
export function inShutdown(us: UsState): boolean { return us.fed.bud.shut !== undefined; }

// ---- adósságplafon és havi költségvetés

/** A nominális GDP éves növekedése a világ gazdasági állapotából (alapérték: 4%). */
const nominal = (w: World): number => { const e = w.countries.USA?.eco; return e ? clamp(e.growth + e.infl, -0.08, 0.25) : 0.04; };
/** Az adósságplafon elérésének becsült napja: a tartalék a hiány és a növekedés havi üteméből, a rendkívüli pénzügyi intézkedésekkel (modellfeltevés: 150 nap). */
function limitDay(w: World): number { const b = usOf(w).fed.bud, up = (b.out - b.rev) / 12; if (up <= 0.0002) return 0; const mo = (b.lim - b.debt) / up; return mo > 60 ? 0 : w.day + Math.round(mo * 30.44) + FISCAL.extra; }
function fiscalMonth(w: World): void {
  const us = usOf(w), b = us.fed.bud, X = ext(us), e = w.countries.USA?.eco, g = nominal(w) / 12, P = us.fed.pol, d = X.pol0, slack = e ? clamp(e.unemp - e.nairu, -0.02, 0.1) : 0, over = Math.max(0, b.debt - FISCAL.debt0) * FISCAL.stab / 2;
  const rev0 = X.b0[0] - FISCAL.tax * (P[0] - d[0]) - FISCAL.unemp * 0.4 * slack + over, out0 = X.b0[1] - FISCAL.welfare * (P[1] - d[1]) - FISCAL.health * (P[2] - d[2]) + FISCAL.unemp * 0.6 * slack - over;
  balance(w, out0 - rev0, slack, FISCAL.unemp * slack); const rev = rev0 + (X.bal?.[0] ?? 0), out = out0 - (X.bal?.[1] ?? 0);
  if (!b.shut) b.fy = fyOf(w, w.day);
  b.rev = r4(b.rev + (clamp(rev, 0.1, 0.3) - b.rev) * 1.5 * FISCAL.speed); b.out = r4(b.out + (clamp(out, 0.14, 0.36) - b.out) * 1.5 * FISCAL.speed);
  b.debt = r4(clamp(b.debt * (1 - g) + (b.out - b.rev) / 12, 0.05, 4)); if (b.lim) b.lim = r4(b.lim * (1 - g));
  // a plafon napja addig pontosodik, amíg messze van; az utolsó száz napban a kitűzött nap már rögzített
  if (!b.dlc && (!b.dl || b.dl - w.day > 100)) { const n = limitDay(w), v = n ? Math.max(n, w.day + 100) : 0; if (v !== b.dl && (!v || !b.dl || Math.abs(v - b.dl) > 10)) { b.dl = v; planDebt(w); } }
}
/**
 * A szakpolitika (`pol`: [adó, jólét, egészségügy, …]) hatása a szövetségi költségvetés szerkezeti egyenlegére a kezdőnapi szabályozáshoz képest, a GDP arányában (pozitív: kisebb hiány); ugyanaz az egyenlet, amellyel a havi lépés számol
 * (`FISCAL`), a kiegyensúlyozott költségvetés előírása miatti kiigazítással együtt. `id`: a hatályos szabályozás helyett ennek a pártnak a programja.
 */
export function structural(us: UsState, id?: PartyId): number {
  const X = us.x?.congress; if (!X) return 0; const P = id === undefined ? us.fed.pol : [0, 1, 2].map((k) => programme(us, id, k)), d = X.pol0;
  return FISCAL.welfare * (P[1] - d[1]) + FISCAL.health * (P[2] - d[2]) - FISCAL.tax * (P[0] - d[0]) + (X.bal ? X.bal[0] + X.bal[1] : 0);
}
/** A kiegyensúlyozott költségvetés előírásának havi lépése: a hiány (`gap`) leépítése a kormányzó pártok programja szerinti bevételi és kiadási oldalon; `cyc`: a hiánynak a visszaesésből adódó része, amelyet a mentesség elfogad. */
function balance(w: World, gap: number, slack: number, cyc: number): void {
  const us = usOf(w), X = ext(us), must = fedRule(w, 'fed.bal') === 'y', a = X.bal ?? [0, 0], sum = a[0] + a[1]; if (!must && !X.bal) return;
  if (!must) { X.bal = [r4(a[0] * (1 - BALANCE.fade)), r4(a[1] * (1 - BALANCE.fade))]; delete X.wv; if (X.bal[0] + X.bal[1] < 0.001) delete X.bal; return; }
  if (X.wv !== undefined && X.wv <= w.day) delete X.wv;
  if (X.wv === undefined && slack > BALANCE.slack) {
    const pp = blocOf(us, presP(us)), yes = (['H', 'S'] as const).map((ch) => { const t = tallyOf(us, ch); let y = 0, n = 0; for (const id of keys(t.grp)) { n += t.grp[id]; y += t.grp[id] * expit((blocOf(us, id) === pp ? BALANCE.own : BALANCE.opp) + BALANCE.deep * slack); } return n ? y / n : 0; });
    if (Math.min(...yes) >= BALANCE.need) { X.wv = fyEnd(w, fyOf(w, w.day)); count(w, 'cong.balwv'); usLog(w, { k: 'budget', lv: 'F', t: 'A Kongresszus a pénzügyi év végéig felmentést adott a kiegyensúlyozott költségvetés előírása alól.', why: [`a munkanélküliség ${num(100 * slack)} százalékponttal az egyensúlyi szintje fölött van`, `becsült támogatás: Képviselőház ${pct(yes[0], 0)}, Szenátus ${pct(yes[1], 0)} (szükséges: ${pct(BALANCE.need, 0)})`], wt: 0.55 }); }
  }
  const aim = Math.max(0, gap - (X.wv !== undefined ? Math.max(0, cyc) : 0)), d = clamp(aim - sum, -BALANCE.pace / 6, BALANCE.pace / 12), who = [...new Set([lead1(us, 'H'), lead1(us, 'S'), blocOf(us, presP(us))])].filter((id): id is PartyId => !!id && !!partyOf(us, id)); let x = 0; for (const id of who) x += programme(us, id, 0) / who.length;
  const left = who.length ? clamp01(0.5 + BALANCE.left * (0.5 - x)) : 0.5; X.bal = d >= 0 ? [r4(a[0] + d * left), r4(a[1] + d * (1 - left))] : [r4(Math.max(0, a[0] * (1 + d / Math.max(sum, 1e-6)))), r4(Math.max(0, a[1] * (1 + d / Math.max(sum, 1e-6))))];
  if (ymd(w.day).m === 10 && Math.abs(d) > 1e-5) usLog(w, { k: 'budget', lv: 'F', t: 'Költségvetési kiigazítás a kiegyensúlyozott költségvetés alkotmányos előírása miatt.', why: [`a kiigazítás nélküli hiány a GDP ${pct(Math.max(0, gap))}-a, az eddigi kiigazítás ${pct(X.bal[0] + X.bal[1])}`, `a kormányzó pártok adóprogramja szerint a bevételi oldal aránya ${pct(left, 0)}`], fx: [`bevételi többlet a GDP ${pct(X.bal[0])}-a`, `kiadáscsökkentés a GDP ${pct(X.bal[1])}-a`], wt: 0.45 });
}
function planDebt(w: World): void { const us = usOf(w), b = us.fed.bud; unschedule(w, 'debt'); if (!b.dl) return; const fy = fyOf(w, b.dl); schedule(w, b.dl, 'debt', String(fy)); schedule(w, Math.max(w.day + 1, b.dl - 85), 'debt', `${fy}:p`); }
const debtMeasure = (w: World, fy: number, due: number, why: string[]): UsMeasure | null => propose(w, { k: 'debt', t: 'az adósságplafon emelése', by: presP(usOf(w)) || proposer(usOf(w)), ch: 'H', ref: 'debt' + fy, wt: 0.6, why, due });
const debtWhy = (us: UsState): string[] => [`a szövetségi adósság a GDP ${pct(us.fed.bud.debt, 0)}-a, a plafon ${pct(us.fed.bud.lim, 0)}`, `a plafon elérésének becsült napja ${huDate(us.fed.bud.dl)}`];
on('due:debt', 'congress', (w, key) => {
  const us = usOf(w), b = us.fed.bud, X = ext(us), [f, k] = key.split(':'), fy = Number(f); if (us.on !== 1 || !b.dl) return; const left = b.dl - w.day, live0 = us.fed.msr.some((m) => m.k === 'debt');
  if (k === 'p') {
    if (left > 60) { X.dfight = drawFights(w, key, FIGHT.base + BRINK.fight); const pp = blocOf(us, presP(us)); if (X.dfight[pp] !== undefined) delete X.dfight[pp]; }
    else for (const id of keys(X.dfight)) if (rngFor(us, 'cong.dyield', key + '/' + id, w.day).f() < expit(BRINK.give + BRINK.near * (1 - left / 60) - X.dfight[id])) delete X.dfight[id];
    if (!live0) debtMeasure(w, fy, w.day + 2, debtWhy(us));
    const again = left > 25 ? w.day + Math.round(left * 0.45) : left > 8 ? b.dl - 4 : 0; if (again) schedule(w, again, 'debt', `${fy}:p`); return;
  }
  if (k === 'b') { if (!b.dlc) return; b.dlc.sev = r4(Math.min(1, b.dlc.sev + BRINK.sev)); nudge(w, { ap: -BRINK.ap, apk: 5 }); for (const id of keys(X.dfight)) if (rngFor(us, 'cong.dyield', key + '/' + id, w.day).f() < BRINK.late) delete X.dfight[id]; if (!live0) debtMeasure(w, fy, w.day, debtWhy(us)); for (const m of us.fed.msr.filter((x) => x.k === 'debt')) rush(w, m); sweep(us); refresh(us); if (b.dlc) schedule(w, w.day + 2, 'debt', key); return; }
  if (left > 0) return;
  // az utolsó nap: a kitartás csak akkor folytatódhat, ha a feltartóztató tömb kongresszusi vezetése kitalált (normaszegő lépés); egyébként a tömb enged
  for (const id of keys(X.dfight)) { const hard = blocFict(us, id) && rngFor(us, 'cong.brink', key + '/' + id, w.day).f() < BRINK.last * clamp01(X.dfight[id] - BRINK.from); if (!hard) delete X.dfight[id]; }
  // az utolsó napon legfeljebb négy szavazási kísérlet van; ha kitartó tömb nélkül is elbuknak, a rendkívüli pénzügyi intézkedések tartalékából három nap haladék marad (modellfeltevés)
  for (let i = 0; i < 4 && !(b.dl > w.day); i++) { if (!us.fed.msr.some((m) => m.k === 'debt')) debtMeasure(w, fy, w.day, debtWhy(us)); for (const m of us.fed.msr.filter((x) => x.k === 'debt')) rush(w, m); sweep(us); refresh(us); }
  if (b.dl > w.day || !b.dl) return;
  if (!keys(X.dfight).length) { b.dl = w.day + 3; schedule(w, b.dl, 'debt', String(fyOf(w, b.dl))); return; }
  b.dlc = { from: w.day, sev: BRINK.sev0 }; count(w, 'cong.breach'); nudge(w, { ap: -BRINK.ap0, apk: 5 });
  usLog(w, { k: 'debt', lv: 'F', t: 'A szövetségi kormány elérte az adósságplafont, és a felek nem jutottak megállapodásra.', why: [...debtWhy(us), `kitart a feltételei mellett: ${keys(X.dfight).map((p) => short(us, p)).join(', ')}`], fx: ['a kötelezettségek teljesítése veszélybe került'], p: keys(X.dfight), wt: 0.95 });
  note(w, 'crisis', 'debt:' + fy); schedule(w, w.day + 1, 'debt', `${fy}:b`);
});
/** Kitalált-e a tömb kongresszusi vezetése abban a kamarában, ahol a tömb feltartóztathatja az ügyet. */
function blocFict(us: UsState, b: PartyId): boolean { const L = us.fed.lead, h = lead1(us, 'H') === b ? L.spk : L.hmin, s = lead1(us, 'S') === b ? L.smaj : L.smin; return isFict(h) && isFict(s); }
/** A plafon emelése: a következő választás utáni időszakig elegendő mértékben (modellfeltevés; mérce (az adatcsomag `debtLimitAt` sora): 2013 és 2025 között egy-egy emelés vagy felfüggesztés 3–30 hónapra szólt). */
function raise(w: World, fx: string[], m: UsMeasure): void {
  const us = usOf(w), b = us.fed.bud, X = ext(us), mo = 13 + rngFor(us, 'cong.lim', 'lim', w.day).int(0, 17), g = nominal(w) / 12; let d = b.debt; for (let i = 0; i < mo; i++) d = d * (1 - g) + (b.out - b.rev) / 12;
  b.lim = r4(Math.max(b.lim, d * (1 + g * mo) + 0.002)); X.dfight = {}; count(w, 'cong.debt'); fx.push(`a plafon a GDP ${pct(b.lim, 0)}-ára emelkedett`);
  usLog(w, { k: 'debt', lv: 'F', t: 'Törvény emelte a szövetségi adósságplafont.', why: [...m.why.slice(0, 2), m.v?.sf ? lines(us, { yes: 0, no: 0, by: m.v.sf }) : ''].filter(Boolean), fx, p: [m.by], wt: 0.5 });
  if (b.dlc) { delete b.dlc; note(w, 'crisis', 'end:debt'); } const n = limitDay(w); b.dl = n ? Math.max(n, w.day + 120) : 0; planDebt(w);
}

// ================================================================ felelősségre vonás

/** Az elnöki hivatal elleni eljárás lezárult: amiről a bizottság, a Képviselőház vagy a Szenátus már döntött, abból nem indul újabb eljárás. */
function settled(w: World): void { const us = usOf(w), X = ext(us), sc = us.ppl.a[us.fed.pres.h]?.sc ?? 0; X.impd = w.day; if (sc > 0) X.imps = r4(sc); else delete X.imps; delete X.ob; }
/** A hivatal elleni utolsó eljárás óta (ha ugyanaz az elnök volt hivatalban) eltelt időszak kezdete. */
const since = (us: UsState): number => Math.max(us.fed.pres.since, (us.x?.congress?.impd ?? -1) + 1);
/** A hivatalban lévő elnök megsemmisített rendeleteinek napja a `since` óta. */
const grounds = (us: UsState): number[] => { const from = since(us); return (us.x?.executive?.ov ?? []).filter((d) => d >= from); };
/** A betöltő folyamatban lévő botránya; ha a hivatala ellen ebben a ciklusban már lezárult eljárás, csak az akkori súly fölötti rész. */
const scandal = (us: UsState): number => { const X = us.x?.congress, sc = us.ppl.a[us.fed.pres.h]?.sc ?? 0; return X && (X.impd ?? -1) >= us.fed.pres.since ? Math.max(0, sc - (X.imps ?? 0)) : sc; };
/** Egy bírósági döntés folyamatban lévő, az utolsó eljárás után kezdődött megtagadása (federalism.ts); `undefined`, ha nincs. */
function defiance(us: UsState): { sev: number } | undefined { const q = us.x?.federalism?.df; return q && q.of === 'P' && q.h === us.fed.pres.h && q.d0 >= since(us) ? q : undefined; }
/** A képviselőházi vizsgálat akadályozásának mai súlya. */
const obstruction = (us: UsState, day: number): number => { const o = us.x?.congress?.ob; return o && o[0] >= since(us) ? o[1] * dexp((-0.6931471805599453 * (day - o[0])) / 365) : 0; };
/** A kitalált elnök hivatalának vitája a többi hatalmi ággal: bírósági döntés megtagadása, vizsgálat akadályozása, sorozatban megsemmisített rendeletek. */
function clash(us: UsState, day: number): number {
  if (!isFict(us.fed.pres.h)) return 0; let n = 0; for (const d of grounds(us)) n += dexp((-0.6931471805599453 * (day - d)) / 365);
  return IMPEACH.struck * Math.max(0, n - IMPEACH.free) + IMPEACH.defy * (defiance(us)?.sev ?? 0) + obstruction(us, day);
}
/** Ellenzéki képviselőházi vizsgálat az elnöki hivatalnál, és az iratok kiadásának megtagadása. Kizárólag kitalált elnöknél; egyszerre egy ügy. */
function inquiry(w: World, M: PartyId): void {
  const us = usOf(w), X = ext(us), f = us.fed, p = us.ppl.a[f.pres.h], P = partyOf(us, f.pres.p === UNKNOWN ? '' : f.pres.p); if (X.ob && obstruction(us, w.day) < 0.03) delete X.ob; if (!p || X.ob) return;
  const n = grounds(us).filter((d) => w.day - d < 731).length, bad = troubled(us) || scandal(us) > IMPEACH.from, occ = 1 + OBSTR.struck * n + (bad ? OBSTR.bad : 0), law = P?.sty[3] ?? 0.6, no = clamp(OBSTR.no - OBSTR.law * law - OBSTR.integ * (traits(p)[4] - 0.5), 0.02, 0.95), r = rngFor(us, 'cong.vizsg', 'P', w.day);
  if (r.f() >= OBSTR.rate * polar(us) * occ * no) return; X.ob = [w.day, r4(clamp(OBSTR.sev + OBSTR.sevK * no + r.n(0, OBSTR.sd), 0.1, 0.9))]; count(w, 'cong.obst');
  usLog(w, { k: 'imp', lv: 'F', wt: 0.6, o: ['P'], p: [M], t: 'Az elnöki hivatal nem adta ki a képviselőházi vizsgálathoz kért iratokat: {o0}.', why: [`a Képviselőházat az ellenzék irányítja (${short(us, M)}, ${tallyOf(us, 'H').grp[M] ?? 0} hely)`, ...(n ? [`a hivatal ${n} rendeletét semmisítette meg a bíróság két éven belül`] : []), ...(bad ? ['a kormányzat 1 vagy több tagja ellen ügy van folyamatban'] : []), `az elnök pártjának jogállami elkötelezettsége ${pct(law, 0)}`], fx: [`a vizsgálat akadályozásának súlya ${num(X.ob[1], 2)} (0–1)`] });
}
/** Az eljárás súlya 0…1: a kitalált érintett folyamatban lévő botránya, az elnöki hivatalnál a hatalmi ágak vitája is, és a hivatal gyenge megítélése. */
function impSev(us: UsState, of: OfficeKey, day: number): number { const h = of ? holder(us, of) : null, p = h && isFict(h.h) ? us.ppl.a[h.h] : undefined; return p ? clamp01((p.sc ?? 0) + (of === 'P' ? clash(us, day) + clamp((45 - us.env.ap) / 60, -0.1, 0.3) : 0.1)) : 0; }
/** Felelősségre vonási eljárás indítása kitalált tisztségviselő ellen (valós személyre hibát dob). */
export function impeach(w: World, of: OfficeKey, why: string[]): boolean {
  const us = usOf(w), h = holder(us, of); if (h && isReal(h.h)) throw new Error('valós személy ellen felelősségre vonás nem indítható: ' + of);
  if (!['P', 'VP', 'C', 'J'].includes(kindOf(of)) || !h || !isFict(h.h) || !us.ppl.a[h.h] || us.fed.imp || us.on !== 1) return false;
  const m = propose(w, { k: 'imp', t: 'felelősségre vonási eljárás', by: lead1(us, 'H') || us.env.top[0], ch: 'H', ref: of, wt: of === 'P' ? 0.9 : 0.6, why }); if (!m) return false;
  us.fed.imp = { of, p: h.h, d0: w.day, stg: 'inq', due: m.due, why: why.slice(0, CAPS.why) }; count(w, 'cong.imp');
  usLog(w, { k: 'imp', lv: 'F', t: 'A Képviselőház vizsgálatot indított a felelősségre vonásról: {p0} – {o0}.', a: [h.h], o: [of], why: why.length ? why : [`az ügy súlya ${num(impSev(us, of, w.day), 2)}`], p: [m.by], wt: 0.75 }); return true;
}
/** Az eljárás lezárása: elmozdítás vagy megszűnés. */
function impEnd(w: World, m: UsMeasure, ch: 'H' | 'S', t: Tally2, need: number, out = false): void {
  const us = usOf(w), I = us.fed.imp; if (!I) return; delete us.fed.imp; if (I.of === 'P') settled(w);
  if (!out) { usLog(w, { k: 'imp', lv: 'F', t: ch === 'H' ? 'A Képviselőház elutasította a vádemelést: {p0} – {o0}.' : 'A Szenátus felmentette a vádlottat: {p0} – {o0}.', a: [I.p], o: [I.of], why: [`${voteText(t)}; a szükséges többség ${need}`, lines(us, t)], p: [m.by] }); return; }
  count(w, 'cong.imp.out'); usLog(w, { k: 'imp', lv: 'F', t: 'A Szenátus elítélte és elmozdította hivatalából: {p0} – {o0}.', a: [I.p], o: [I.of], why: [voteText(t), lines(us, t)], p: [m.by], wt: 1 }); vacate(w, I.of, 'removed', { why: [voteText(t)] });
}
/** Van-e a felelősségre vonható tisztségviselők között olyan kitalált személy, akinek a botránya eléri a küszöböt. */
function troubled(us: UsState): boolean {
  const f = us.fed, A = us.ppl.a, bad = (h: Pid): boolean => isFict(h) && (A[h]?.sc ?? 0) > IMPEACH.from; if (bad(f.vp.h)) return true;
  for (const c of f.cab) if (bad(c.h)) return true; for (const j of f.sc.j) if (bad(j.h)) return true; return false;
}
/** Havi kockázat: kitalált tisztségviselő súlyos, folyamatban lévő botránya ellenzéki képviselőházi többség mellett; a többségi párt radikális stílusa növeli. */
function impHazard(w: World): void {
  const us = usOf(w); if (us.fed.imp) return; const M = lead1(us, 'H'), P = partyOf(us, M); if (!P) return; const f = us.fed;
  // az elnöki hivatal: botrány és hatásköri vita együtt
  if (isFict(f.pres.h) && blocOf(us, f.pres.p === UNKNOWN ? '' : f.pres.p) !== M) {
    inquiry(w, M); const sc = scandal(us), cl = clash(us, w.day), n = grounds(us).filter((d) => w.day - d < 731).length, df = defiance(us), ob = obstruction(us, w.day);
    if (sc + cl > IMPEACH.pFrom && rngFor(us, 'cong.imp', 'P', w.day).f() < IMPEACH.pRate * (sc + cl - IMPEACH.pFrom) * (0.5 + 1.4 * P.sty[2]) * polar(us)
      && impeach(w, 'P', [...(df ? [`a hivatal nem hajt végre egy bírósági döntést, a vita súlya ${num(df.sev, 2)}`] : []), ...(ob > 0 ? [`a hivatal nem adta ki a vizsgálathoz kért iratokat, az akadályozás súlya ${num(ob, 2)}`] : []), ...(sc > 0 ? [`az érintett folyamatban lévő ügyének súlya ${num(sc, 2)}`] : []), ...(n > IMPEACH.free ? [`a hivatal ${n} rendeletét semmisítette meg a bíróság két éven belül`] : []), `a Képviselőházat az ellenzék irányítja (${short(us, M)}, ${tallyOf(us, 'H').grp[M] ?? 0} hely)`].slice(0, CAPS.why))) return;
  }
  if (!troubled(us)) return;
  const hit = (h: Pid, p: PartyId | '', of: () => OfficeKey): boolean => {
    if (!isFict(h)) return false; const sc = us.ppl.a[h]?.sc ?? 0; if (sc <= IMPEACH.from || blocOf(us, p === UNKNOWN ? '' : p) === M) return false; const z = IMPEACH.rate * (sc - IMPEACH.from) * (0.5 + 1.4 * P.sty[2]) * polar(us), k = of();
    return rngFor(us, 'cong.imp', k, w.day).f() < z && impeach(w, k, [`az érintett folyamatban lévő ügyének súlya ${num(sc, 2)}`, `a Képviselőházat az ellenzék irányítja (${short(us, M)}, ${tallyOf(us, 'H').grp[M] ?? 0} hely)`]);
  };
  if (hit(f.vp.h, f.vp.p, () => 'VP')) return; for (const c of f.cab) if (hit(c.h, f.pres.p, () => OF.cab(c.k))) return; for (let i = 0; i < f.sc.j.length; i++) if (hit(f.sc.j[i].h, f.sc.j[i].by, () => OF.just(i))) return;
}

// ================================================================ megalakulás, vezetők, bizottságok

/** A vezetői posztok: kamara és szerep (`m` többségi, `n` kisebbségi). */
const POSTS: readonly { k: string; ch: 'H' | 'S'; r: 'm' | 'n'; hu: string }[] = [
  { k: 'spk', ch: 'H', r: 'm', hu: 'a Képviselőház elnöke' }, { k: 'hmaj', ch: 'H', r: 'm', hu: 'képviselőházi többségi vezető' }, { k: 'hwh', ch: 'H', r: 'm', hu: 'képviselőházi többségi frakcióvezető-helyettes' }, { k: 'hmin', ch: 'H', r: 'n', hu: 'képviselőházi kisebbségi vezető' },
  { k: 'ppt', ch: 'S', r: 'm', hu: 'a Szenátus ideiglenes elnöke' }, { k: 'smaj', ch: 'S', r: 'm', hu: 'szenátusi többségi vezető' }, { k: 'swh', ch: 'S', r: 'm', hu: 'szenátusi többségi frakcióvezető-helyettes' }, { k: 'smin', ch: 'S', r: 'n', hu: 'szenátusi kisebbségi vezető' },
];
/** A vezetői posztok magyar megnevezése (a felülethez). */
export const LEAD_HU: Readonly<Record<string, string>> = Object.fromEntries(POSTS.map((p) => [p.k, p.hu]));
/** Egy poszt adatai: a párt, az eredet és a kezdet (`undefined`: nincs követett személy). */
export function leadInfo(us: UsState, k: string): LeadInfo | undefined { return us.x?.congress?.lead[k]; }
/** A legnagyobb, a többséghez nem tartozó tömb. */
function minority(us: UsState, ch: 'H' | 'S'): PartyId | '' { const M = ch === 'H' ? us.fed.ctl.h : us.fed.ctl.s, t = tallyOf(us, ch); let b: PartyId | '' = ''; for (const id of keys(t.grp)) if (id && id !== UNKNOWN && partyOf(us, id) && !M.includes(id) && (!b || t.grp[id] > t.grp[b])) b = id; return b; }
/** A párt kitalált tagjai egy kamarában, rangsorolva: szolgálati idő, ismertség, az áramlat befolyása, bizottsági vezető tisztség és egy állandó egyéni eltérés szerint. */
function ranked(us: UsState, ch: 'H' | 'S', id: PartyId, key: string, day: number, sen: number): UsPerson[] {
  const o: [number, UsPerson][] = [], head = new Set<Pid | undefined>(); for (const c of us.fed.com) if (c.ch === ch) { head.add(c.chair); head.add(c.rank); }
  for (const s of ch === 'H' ? us.fed.hou : us.fed.sen) { if (s.p !== id) continue; const p = us.ppl.a[s.h]; if (!p || p.dead !== undefined || p.me) continue; const c = p.cu ? currentNow(us, id, p.cu) : undefined; o.push([sen * Math.min(1, (day - s.since) / (365.25 * 24)) + 0.8 * p.fame + 0.5 * (c?.w ?? 0) + 0.25 * p.q + (head.has(p.id) ? CHAIR.lead : 0) + rngFor(us, 'cong.lead', key + '/' + p.id).f() * 0.35, p]); }
  return o.sort((a, b) => b[0] - a[0] || (a[1].id < b[1].id ? -1 : 1)).map((x) => x[1]);
}
/** Az új Kongresszus (`fresh`) vagy egyedi változás utáni állapot: a posztok betöltése. */
function leaders(w: World, fresh: boolean): void {
  const us = usOf(w), F = us.fed, X = ext(us), used = new Set<Pid>(), next: Record<string, Pid> = {}, info: Record<string, LeadInfo> = {}, side = (p: (typeof POSTS)[number]): PartyId | '' => (p.r === 'm' ? lead1(us, p.ch) : minority(us, p.ch));
  // 1. aki a posztját megtartja: ugyanaz a poszt, továbbra is tag, a pártja ugyanabban a szerepben van
  for (const P of POSTS) { const h = F.lead[P.k], i = X.lead[P.k], pa = side(P); if (!h || h === UNKNOWN || !i || !pa || i.p !== pa || !seatsOf(us, P.ch).ix.has(h)) continue; if (fresh && isFict(h) && challenged(w, P.k, pa, h)) continue; next[P.k] = h; info[P.k] = fresh && isReal(h) ? { ...i, s: 'cont' } : i; used.add(h); }
  // 2. a 120. Kongresszus dokumentált (kezdőnap előtt bejelentett) vezetői
  if (fresh && us.d0 < congressStart(w, 2027) && F.cong.no === 120) for (const l of D.fedLeadership(120)) {
    const P = POSTS.find((x) => x.k === l.key); if (!P || l.row < 0 || (l.status > 1 && !(l.key === 'spk' && l.status === 2))) continue; const h = 'r' + D.fedPersonKey(l.row), pa = side(P), seat = (P.ch === 'H' ? F.hou : F.sen).find((s) => s.h === h);
    if (!pa || !seat || (seat.p !== pa && groupOf(us, h, seat.p) !== pa) || next[P.k] !== undefined && X.lead[P.k]?.s === 'pend') continue; next[P.k] = h; info[P.k] = { p: pa, s: 'pend', d: w.day }; used.add(h);
  }
  // 3. minden más poszt kitalált taghoz kerül; ha a pártnak nincs ilyen tagja, a poszt betöltője ismeretlen
  for (const P of POSTS) {
    if (next[P.k] !== undefined) continue; const pa = side(P); if (!pa) { next[P.k] = UNKNOWN; continue; } const c = ranked(us, P.ch, pa, P.k + F.cong.no, w.day, P.k === 'ppt' ? 4 : 0.8).find((p) => !used.has(p.id));
    if (!c) { next[P.k] = UNKNOWN; continue; } next[P.k] = c.id; info[P.k] = { p: pa, s: 'sim', d: w.day }; used.add(c.id);
    if (w.day > us.d0) usLog(w, { k: 'cong.org', lv: 'F', t: `Új vezető ${P.ch === 'H' ? 'a Képviselőházban' : 'a Szenátusban'}: {p0} – ${P.hu}.`, a: [c.id], why: [`${short(us, pa)}: ${P.r === 'm' ? 'többségi' : 'kisebbségi'} helyzet, ${tallyOf(us, P.ch).grp[pa] ?? 0} hely`, `ismertsége ${num(c.fame, 2)}, szolgálati ideje ${num((w.day - (holder(us, c.of ?? '')?.since ?? w.day)) / 365.25)} év`], p: [pa], wt: P.k === 'spk' || P.k === 'smaj' ? 0.65 : 0.4 });
  }
  F.lead = next; X.lead = info;
}
/** Kitalált vezető kihívása az új Kongresszus elején: helyveszteség és egy lendületben lévő, tőle távoli áramlat növeli az esélyt. */
function challenged(w: World, k: string, pa: PartyId, h: Pid): boolean {
  const us = usOf(w), P = partyOf(us, pa), p = us.ppl.a[h]; if (!P || !p) return false; let push = 0; for (const c of currents(P)) if (c.id !== p.cu) push = Math.max(push, Math.max(0, c.mom) * c.w * dist(c.pos, ownPos(p)) * 12);
  const lost = lead1(us, POSTS.find((x) => x.k === k)!.ch) === pa ? 0 : 0.12; return rngFor(us, 'cong.chal', k, w.day).f() < clamp(0.08 + lost + push + 0.4 * (p.sc ?? 0), 0, 0.7);
}
/** A házelnök megválasztása: valós jelöltnél egyetlen, pártok szerinti szavazás; kitalált jelöltnél a szűk többség és egy lendületben lévő, távoli áramlat kitalált tagjai további fordulókat kényszeríthetnek ki. */
function electSpeaker(w: World): void {
  const us = usOf(w), F = us.fed, h = F.lead.spk, M = lead1(us, 'H'), t = tallyOf(us, 'H'), filled = t.n - t.vac, need = Math.floor(filled / 2) + 1; let n = 0; for (const id of F.ctl.h) n += t.grp[id] ?? 0; if (!M || !h || h === UNKNOWN) return;
  const base = [`a többségi oldal ${n} helye a szavazáshoz szükséges ${need} mellett`, `irányító párt: ${F.ctl.h.map((p) => short(us, p)).join(', ')}`];
  if (isReal(h)) { usLog(w, { k: 'cong.org', lv: 'F', src: ext(us).lead.spk?.s === 'pend' ? 'pend' : 'sim', t: ext(us).lead.spk?.s === 'pend' ? 'Házelnök-választás: a többségi párt bejelentett jelöltje tölti be a posztot (vetítés a kezdőnap előtti bejelentésből); egy, pártok szerinti forduló.' : 'Házelnök-választás: a többségi párt hivatalban lévő házelnöke marad; egy, pártok szerinti forduló.', why: base, p: [M] }); return; }
  const p = us.ppl.a[h], P = partyOf(us, M); if (!p || !P) return; let rebels = 0, who = '';
  for (const c of currents(P)) { if (c.id === p.cu) continue; const d = dist(c.pos, ownPos(p)); if (d < 0.16 || c.mom <= 0.35) continue; let k = 0; for (const s of F.hou) if (s.p === M && us.ppl.a[s.h]?.cu === c.id) k++; const z = Math.round(k * clamp01(0.8 * (c.mom - 0.35) + 0.6 * (d - 0.16))); if (z > rebels) { rebels = z; who = c.id; } }
  let ballots = 1; const r = rngFor(us, 'cong.spk', 'ballot', w.day); while (n - rebels < need && rebels > 0 && ballots < 20) { ballots++; if (r.f() < 0.45) rebels = Math.floor(rebels / 2); }
  const c = who ? currentNow(us, M, who) : undefined;
  if (ballots > 1 && c) { pushCurrent(w, M, who, { mom: 0.12 }); count(w, 'cong.ballots', ballots - 1); usLog(w, { k: 'cong.org', lv: 'F', t: `A Képviselőház elnökévé választották ${ballots} forduló és engedmények után: {p0}.`, a: [h], why: [...base, `feltételeket szabott: ${c.n} (lendülete ${num(c.mom, 2)}, távolsága a jelölttől ${num(dist(c.pos, ownPos(p)), 2)})`], fx: ['az ellenálló áramlat befolyást nyert'], p: [M], wt: 0.8 }); }
  else usLog(w, { k: 'cong.org', lv: 'F', t: 'A Képviselőház elnökévé választották: {p0}.', a: [h], why: base, p: [M], wt: 0.55 });
}
// ---------------------------------------------------------------- bizottsági tagság

/** Az adatcsomagból követett bizottságok: állandó és külön- (egyéb) bizottságok; a közös bizottságok és a szenátusi csoportok nem törvényhozási kapuk. */
const docCommittees = (): readonly D.FedCommittee[] => DOC.c ?? (DOC.c = D.fedCommittees().filter((c) => c.type <= 1));
const DOC: { c?: D.FedCommittee[]; by?: Map<string, { c: D.FedCommittee; m: Set<Pid> }>; bonus?: Record<'H' | 'S', number>; st?: Float64Array[] } = {}; // az adatcsomag tiszta függvényei
const pidOf = (row: number): Pid => 'r' + D.fedPersonKey(row);
function docCom(k: string): { c: D.FedCommittee; m: Set<Pid> } | undefined { return (DOC.by ??= new Map(docCommittees().map((c) => [c.code, { c, m: new Set(c.members.filter((m) => m.side < 2).map((m) => pidOf(m.row))) }]))).get(k); }
const docMember = (k: string, h: Pid): boolean => !!docCom(k)?.m.has(h);
const sizeOf = (k: string): number => { const c = docCom(k)?.c; return c ? c.maj + c.min : 0; };
const comHu = (k: string): string => docCom(k)?.c.hu ?? k;
/**
 * A többség többlete a kamarabeli arányához képest: a 119. Kongresszus dokumentált bizottsági helyeinek többségi hányada mínusz a kamara többségi hányada. A Képviselőházban kb. 5 százalékpont, a Szenátusban közel nulla.
 */
function bonus(ch: 'H' | 'S'): number {
  if (!DOC.bonus) { const f = (c: 'H' | 'S'): number => { let a = 0, n = 0; for (const x of docCommittees()) if (x.ch === c) { a += x.maj; n += x.maj + x.min; } const by: Record<string, number> = {}; let t = 0, b = 0; for (const s of c === 'H' ? D.fedHouse(119) : D.fedSenate(119)) if (s.row >= 0) { t++; b = Math.max(b, (by[s.caucus] = (by[s.caucus] ?? 0) + 1)); } return a / n - b / t; }; DOC.bonus = { H: f('H'), S: f('S') }; }
  return DOC.bonus[ch];
}
/** Az etikai bizottságok egyenlő arányúak. */
const even = (k: string): boolean => k === 'SO00' || k === 'SLET00';
/** A 119. Kongresszus eseti különbizottságai: a megbízatásuk a Kongresszussal lejár (közismert ügyrendi szabály, nincs az adatcsomagban), az újraalakításukat a modell nem feltételezi. */
const LAPSE: ReadonlySet<string> = new Set(['QJ00', 'ZS00']);
/**
 * A bizottságok jellemzői: `v` a keresettség 0…1, `x` képviselőházi kizárólagos bizottság, `d` a területei (DOMAINS sorszámai), `s` a hozzá kötődő gazdasági ágazat (ECON_SECTORS sorszáma) a tagállami szerkezethez.
 * Modellfeltevés: a keresettség sorrendje a kongresszusi átigazolások közismert mintáját követi (adóügyi, előirányzati, energia- és kereskedelmi, ügyrendi és pénzügyi bizottság elöl); nincs az adatcsomagban.
 */
const PROFILE: Readonly<Record<string, { v: number; x?: 1; d?: readonly number[]; s?: number }>> = {
  WM00: { v: 1, x: 1, d: [0, 1], s: 5 }, AP00: { v: 0.95, x: 1 }, IF00: { v: 0.9, x: 1, d: [2, 5, 7], s: 1 }, RU00: { v: 0.8, x: 1 }, BA00: { v: 0.7, x: 1, d: [0], s: 5 }, AS00: { v: 0.6, s: 8 }, FA00: { v: 0.5 }, IG00: { v: 0.5 }, JU00: { v: 0.45, d: [6, 8, 9, 11] },
  PW00: { v: 0.4, s: 4 }, HM00: { v: 0.35, d: [8] }, BU00: { v: 0.3, d: [0, 1] }, ED00: { v: 0.25, d: [3, 4], s: 6 }, AG00: { v: 0.25, s: 0 }, GO00: { v: 0.25 }, II00: { v: 0.2, d: [5], s: 1 }, SY00: { v: 0.15, s: 3 }, VR00: { v: 0.15, d: [1] }, HA00: { v: 0.1, d: [10] }, SM00: { v: 0.05, s: 4 }, SO00: { v: 0 },
  SSFI00: { v: 1, d: [0, 1], s: 5 }, SSAP00: { v: 0.95 }, SSAS00: { v: 0.75, s: 8 }, SSFR00: { v: 0.7 }, SSCM00: { v: 0.6, s: 4 }, SSJU00: { v: 0.6, d: [6, 8, 9, 11] }, SLIN00: { v: 0.55 }, SSBK00: { v: 0.5, d: [0], s: 5 }, SSHR00: { v: 0.45, d: [2, 3, 4, 7], s: 6 }, SSEG00: { v: 0.4, d: [5], s: 1 },
  SSEV00: { v: 0.35, d: [5], s: 3 }, SSAF00: { v: 0.35, s: 0 }, SSGA00: { v: 0.3, d: [8] }, SSBU00: { v: 0.25, d: [0, 1] }, SSVA00: { v: 0.2, d: [1] }, SSRA00: { v: 0.2, d: [10] }, SPAG00: { v: 0.1, d: [1, 2] }, SSSB00: { v: 0.1, s: 4 }, SLIA00: { v: 0.05, d: [11] }, SLET00: { v: 0 },
};
/** A tagállamok ágazati súlyának eltérése az átlagtól (−1…2; dokumentált foglalkoztatási arányokból; a területeknél adat híján 0). */
function lean(sec: number): Float64Array {
  if (!DOC.st) DOC.st = D.ECON_SECTORS.map((_, s) => { const a = Float64Array.from({ length: 56 }, (_x, i) => D.acsEmpShare(i, s)); let t = 0, n = 0; for (const v of a) if (v >= 0) { t += v; n++; } return a.map((v) => (v < 0 || !t ? 0 : clamp((v * n) / t - 1, -1, 2))); });
  return DOC.st[sec];
}
const sidesOf = (c: UsCommittee): [Pid[], Pid[]] => [c.m[0] ? c.m[0].split(' ') : [], c.m[1] ? c.m[1].split(' ') : []];
/** A dokumentált tagok a kezdőnapon: akik ma is ülnek a kamarában, az adatcsomag sorrendjében (a Képviselőházban a közölt rangsor, a Szenátusban – ahol a forrás rangszámot nem ad – a felsorolás rendje). */
function docSides(us: UsState, c: D.FedCommittee): [string, string] {
  const F = us.fed, sits = new Set((c.ch === 'H' ? [...F.hou, ...F.del] : F.sen).map((s) => s.h)), f = (i: 0 | 1): string => c.members.filter((m) => m.side === i && sits.has(pidOf(m.row))).sort((a, b) => a.rank - b.rank).map((m) => pidOf(m.row)).join(' '); return [f(0), f(1)];
}
/** A kamara mai tagjai (a küldöttekkel együtt, akiknek a bizottságokban szavazatuk van) és az oldaluk: 0 az irányító pártok, 1 mindenki más; irányító párt híján a legnagyobb csoport a 0. oldal. */
interface Sitting { i: 0 | 1; since: number; st: number; del: boolean; /** a kiosztás közben: terhelés, és a már betöltött bizottságok (bitenként, a kamara legfeljebb 31 bizottságára) */ n: number; on: number }
function roster(us: UsState, ch: 'H' | 'S'): Map<Pid, Sitting> {
  const F = us.fed, o = new Map<Pid, Sitting>(), memo = new Map<string, 0 | 1>(); let C: readonly string[] = ch === 'H' ? F.ctl.h : F.ctl.s;
  if (!C.length) { const g = tallyOf(us, ch).grp, k = keys(g).filter((x) => x && x !== UNKNOWN).sort((a, b) => g[b] - g[a] || (a < b ? -1 : 1)); C = k.slice(0, 1); }
  const add = (h: Pid, p: PartyId, since: number, st: number, del: boolean): void => { if (!h || h === UNKNOWN) return; let i = p === '' ? undefined : memo.get(p); if (i === undefined) { i = C.includes(groupOf(us, h, p)) ? 0 : 1; if (p !== '') memo.set(p, i); } o.set(h, { i, since, st, del, n: 0, on: 0 }); };
  if (ch === 'S') for (const s of F.sen) add(s.h, s.p, s.since, s.st, false); else { for (const s of F.hou) add(s.h, s.p, s.since, s.st, false); for (const s of F.del) add(s.h, s.p, s.since, s.st, true); }
  return o;
}
/** A két oldal helycseréje, ha a korábbi többségi lista tagjai ma zömmel a másik oldalhoz tartoznak (a többség megfordult).
 * Két megalakulás között a helyek száma az oldallal együtt cserélődik, új tag ekkor sem kerül be: az arányokat csak a következő megalakulás igazítja (egyszerűsítés; a valóságban új szervező határozat kellene). */
function turn(us: UsState, ch: 'H' | 'S', R: Map<Pid, Sitting>): void {
  let same = 0, over = 0; for (const c of us.fed.com) if (c.ch === ch) for (const i of [0, 1] as const) if (c.m[i]) for (const h of c.m[i].split(' ')) { const s = R.get(h); if (s) { if (s.i === i) same++; else over++; } }
  if (over > same) for (const c of us.fed.com) if (c.ch === ch) { c.m = [c.m[1], c.m[0]]; c.r = [c.r[1], c.r[0]]; }
}
/** Törlés: aki nem ül a kamarában, vagy már a másik oldalhoz tartozik, elveszti a helyét. Igaz, ha vezető is kiesett. */
function drop(us: UsState, ch: 'H' | 'S', R: Map<Pid, Sitting>): boolean {
  let lead = false; for (const c of us.fed.com) { if (c.ch !== ch) continue; for (const i of [0, 1] as const) { if (!c.m[i]) continue; const L = c.m[i].split(' '); let n = 0; for (const h of L) if (R.get(h)?.i === i) L[n++] = h; if (n < L.length) { L.length = n; c.m[i] = L.join(' '); } } if ((c.chair && R.get(c.chair)?.i !== 0) || (c.rank && R.get(c.rank)?.i !== 1)) lead = true; } return lead;
}
/** Tagváltozás, frakcióváltás vagy a többség megfordulása két megalakulás között: csak törlés és szükség esetén a vezető helyek pótlása a bizottság tagjaiból; új tag nem kerül be, az utód nem örököl. */
function trim(w: World, turned: boolean, heads: boolean, only?: 'H' | 'S'): void {
  const us = usOf(w); for (const ch of ['H', 'S'] as const) { if (only && only !== ch) continue; const R = roster(us, ch); if (turned) turn(us, ch, R); if (drop(us, ch, R) || heads) chairs(w, ch); }
}
/** Egyetlen hely változása: a távozott tag minden helyét elveszti, a hely mai betöltője akkor, ha már nem azon az oldalon ül. Ha egyik sem áll fenn (új tag lépett be), nincs teendő.
 * Aki másik kamarába lépett tovább, annak a megüresedett régi helye külön értesítést kap, ezért elég a hely saját kamaráját vizsgálni. */
function leaver(w: World, ch: 'H' | 'S', key?: OfficeKey): void {
  const us = usOf(w), h = key ? holder(us, key)?.h : undefined, c0 = ch === 'S' ? 83 : 72, c1 = ch === 'S' ? 83 : 68; // 'S', 'H', 'D'
  const B = members(us, ch), gone = departed(us, B.u, h, seatsOf(us, ch).h, c0, c1); if (gone === null) { trim(w, false, false, ch); return; }
  if (!gone.length) return; let lead = false, n = 0;
  for (const c of us.fed.com) if (c.ch === ch) { for (const x of gone) { for (const i of [0, 1] as const) if (c.m[i].includes(x)) c.m[i] = c.m[i].split(' ').filter((y) => y !== x).join(' '); if (c.chair === x || c.rank === x) lead = true; } B.s[n++] = c.m[0]; B.s[n++] = c.m[1]; }
  B.u = B.u.filter((e) => !gone.includes(e.h)); if (lead) chairs(w, ch);
}
/** A bizottsági tagok közül azok, akik már nem a kamarában ülnek; `null`, ha a megváltozott hely mai betöltője (`h`) is köztük van. */
function departed(us: UsState, U: readonly Sitter[], h: Pid | undefined, S: readonly Pid[], c0: number, c1: number): Pid[] | null {
  const gone: Pid[] = []; for (const { h: x, p, at } of U) { if (x === h) return null; if (p && S[at] === x) continue; const of = p ? p.of ?? '' : officeOf(us, x), k = of.charCodeAt(0); if (of.charCodeAt(1) !== 58 || (k !== c0 && k !== c1)) gone.push(x); } return gone;
}
/** Egy kamara bizottságaiban ülő személyek (ismétlés nélkül), a kitaláltaknál a tárolt személlyel; a gyorsítótár a tárolt szövegeket ellenőrzi, az eredményt nem változtatja meg. */
/** Egy bizottsági tag: a kitalált tag tárolt személye és a helye az üléslapon a lista készítésekor (aki ott ül, annak a tisztségét nem kell külön kikeresni). */
interface Sitter { h: Pid; p: UsPerson | undefined; at: number }
interface Sitters { s: string[]; u: Sitter[] }
function members(us: UsState, ch: 'H' | 'S'): Sitters {
  let c = SITTING.get(us); if (!c) SITTING.set(us, (c = {})); const o = c[ch]; let n = 0, ok = o !== undefined; for (const x of us.fed.com) if (x.ch === ch) { if (o && (o.s[n] !== x.m[0] || o.s[n + 1] !== x.m[1])) ok = false; n += 2; }
  if (o && ok && o.s.length === n) return o; const s: string[] = [], ix = seatsOf(us, ch).ix; for (const x of us.fed.com) if (x.ch === ch) s.push(x.m[0], x.m[1]);
  return (c[ch] = { s, u: [...new Set(s.filter(Boolean).join(' ').split(' '))].filter(Boolean).map((h): Sitter => ({ h, p: us.ppl.a[h], at: ix.get(h) ?? -1 })) });
}
const SITTING = new WeakMap<UsState, Partial<Record<'H' | 'S', Sitters>>>();
interface Seating { n: number; real: number; add: number; lost: number; free: number; pass: number; maj: [number, number] }
/** Az új Kongresszus bizottságai: arányok, a folytatólagos tagok, a szabad helyek kiosztása kitalált tagoknak, elnökök. Egyetlen, a naptól és az állapottól függő lépés. */
function seatAll(w: World): Record<'H' | 'S', Seating> {
  const us = usOf(w), F = us.fed; F.com = F.com.filter((c) => !LAPSE.has(c.k)); return { H: seatHouse(w, 'H'), S: seatHouse(w, 'S') };
}
function seatHouse(w: World, ch: 'H' | 'S'): Seating {
  const us = usOf(w), F = us.fed, R = roster(us, ch), M = lead1(us, ch), t = tallyOf(us, ch), filled = Math.max(1, t.n - t.vac), o: Seating = { n: 0, real: 0, add: 0, lost: 0, free: 0, pass: 0, maj: [0, 0] };
  let n = 0; if (M) for (const id of ch === 'H' ? F.ctl.h : F.ctl.s) n += t.grp[id] ?? 0; else for (const s of R.values()) if (!s.i && !s.del) n++;
  const share = n / filled, C = F.com.filter((c) => c.ch === ch).sort((a, b) => (PROFILE[b.k]?.v ?? 0) - (PROFILE[a.k]?.v ?? 0) || (a.k < b.k ? -1 : 1)), sides: [Pid[], Pid[]][] = [], sit: [Sitting[], Sitting[]][] = [], held: [number, number][] = []; let same = 0, over = 0;
  // a megfordult többség helycseréje és a kiesők törlése, mint a `turn` és a `drop` lépésben, de a tagsorok egyszeri bontásával
  for (const c of C) { const L = sidesOf(c); sides.push(L); for (const i of [0, 1] as const) for (const h of L[i]) { const s = R.get(h); if (s) { if (s.i === i) same++; else over++; } } }
  C.forEach((c, ci) => { const L = sides[ci], Z: [Sitting[], Sitting[]] = [[], []]; if (over > same) { L.reverse(); c.r = [c.r[1], c.r[0]]; } sit.push(Z); for (const i of [0, 1] as const) { const A = L[i], z = Z[i]; let k = 0; for (let j = 0; j < A.length; j++) { const s = R.get(A[j]); if (s && s.i === i) { A[k++] = A[j]; z.push(s); } } A.length = k; } });
  // 1. arányok; a zsugorodó oldal legrövidebb bizottsági szolgálatú tagjai kiesnek
  for (let ci = 0; ci < C.length; ci++) {
    const c = C[ci];
    const size = sizeOf(c.k), D0 = docCom(c.k)!.c, a = even(c.k) ? Math.ceil(size / 2) : M ? clamp(Math.round(size * Math.max(share + bonus(ch), D0.maj / size)), Math.floor(size / 2) + 1, size - 1) : clamp(Math.round(size * share), 1, size - 1); c.r = [a, size - a];
    const L = sides[ci], x = PROFILE[c.k]?.x ? 2 : 1; for (const i of [0, 1] as const) { if (L[i].length > c.r[i]) { o.lost += L[i].length - c.r[i]; L[i].length = c.r[i]; } for (let j = 0; j < L[i].length; j++) { const s = sit[ci][i][j]; s.n += x; s.on |= 1 << ci; o.n++; if (isReal(L[i][j])) o.real++; } } held.push([L[0].length, L[1].length]); o.maj[0] += c.r[0]; o.maj[1] += size;
  }
  // 2. szabad helyek: csak kitalált tag kaphat; a kamara vezetői nem ülnek bizottságban (közismert szokás), a keresett bizottságok hamarabb telnek be
  const lead = new Set<Pid | undefined>((ch === 'H' ? ['spk', 'hmaj', 'hmin'] : ['smaj', 'smin']).map((k) => F.lead[k])), h0 = hashOpen(`${us.seed}/us/com/${F.cong.no}/`), pool: [Cand[], Cand[]] = [[], []];
  for (const [id, s] of R) { const p = us.ppl.a[id]; if (!p || p.dead !== undefined || lead.has(id)) continue; pool[s.i].push({ id, p, st: s.st, sen: Math.min(1, Math.max(0, w.day - s.since) / (365.25 * 24)), x: null, h: hashClose(h0, id), n: s.n, on: s.on }); }
  const top: Cand[] = [], val: number[] = []; // a legjobb jelöltek csökkenő sorrendben (egyenlőségnél az azonosító dönt)
  for (const cap of SEATING.cap[ch]) { const act = pool.map((P) => P.filter((m) => m.n < cap)); for (let ci = 0; ci < C.length; ci++) {
    const c = C[ci], L = sides[ci], q = PROFILE[c.k] ?? NOPE, x = ch === 'H' && q.x ? 2 : 1, d = q.d ?? [], econ = q.s === undefined ? null : lean(q.s);
    for (const i of [0, 1] as const) {
      const free = c.r[i] - L[i].length; if (free <= 0) continue; pickBest(act[i], free, cap - x, 1 << ci, Math.imul(ci + 1, 2654435761), q.v, d, econ, top, val);
      for (const m of top) { m.n += x; m.on |= 1 << ci; L[i].push(m.id); o.n++; o.add++; }
    }
  } }
  // az egyszerre belépők sorrendje a kamarai szolgálati idő (közismert szokás)
  for (let ci = 0; ci < C.length; ci++) { const c = C[ci], L = sides[ci], k = held[ci]; for (const i of [0, 1] as const) if (L[i].length > k[i] + 1) L[i].push(...L[i].splice(k[i]).sort((a, b) => R.get(a)!.since - R.get(b)!.since || (a < b ? -1 : 1))); c.m = [L[0].join(' '), L[1].join(' ')]; o.free += c.r[0] + c.r[1] - L[0].length - L[1].length; }
  o.pass = chairs(w, ch); return o;
}
/** Egy kitalált tag a kiosztásban: szolgálati idő, saját irány (első szükségkor), egyéni kivonat, terhelés, a már betöltött bizottságok (bitenként). */
interface Cand { id: Pid; p: UsPerson; st: number; sen: number; x: number[] | null; h: number; n: number; on: number }
const NOPE: { v: number; x?: 1; d?: readonly number[]; s?: number } = { v: 0 };
/** Egy bizottság egy oldalának `free` szabad helyére a legjobb jelöltek csökkenő sorrendben (`top`, `val`); `room`: ennél nagyobb terhelésű tag nem kaphat. */
function pickBest(A: readonly Cand[], free: number, room: number, bit: number, mix: number, v0: number, d: readonly number[], econ: Float64Array | null, top: Cand[], val: number[]): void {
  top.length = val.length = 0;
  for (let q = 0; q < A.length; q++) {
    const m = A[q]; if (m.n > room || m.on & bit) continue; let f = 0; if (d.length) { const y = (m.x ??= ownPos(m.p)); for (let j = 0; j < d.length; j++) f += Math.abs(dot(DOMAIN_AXES[d[j]], y) - 0.5); f /= d.length; }
    let u = Math.imul(m.h ^ mix, 2246822507); u = Math.imul(u ^ (u >>> 13), 3266489909); u = (u ^ (u >>> 16)) >>> 0;
    const v = SEATING.sen * v0 * m.sen + SEATING.int * f + (econ ? SEATING.st * econ[m.st] : 0) + SEATING.luck * (u / 4294967296) - SEATING.load * m.n; let k = top.length;
    if (k === free && (v < val[k - 1] || (v === val[k - 1] && m.id > top[k - 1].id))) continue; if (k < free) k++;
    for (k--; k > 0 && (val[k - 1] < v || (val[k - 1] === v && top[k - 1].id > m.id)); k--) { val[k] = val[k - 1]; top[k] = top[k - 1]; } val[k] = v; top[k] = m;
  }
}
/**
 * Elnök és rangidős kisebbségi tag. A posztját megtartja, aki az oldal vezetője volt (a többség fordulásakor a kitalált rangidős tag lesz az elnök, az elnök a rangidős tag); valós vezető csak a dokumentált posztján, amíg a pártja
 * ugyanabban a szerepben van. Új vezető a bizottság legrégebbi kitalált tagja az oldalon; a frakció ritkán mellőzi, ha messze áll a párt programjától. Elnöki ciklusokra pártszabály nincs az adatcsomagban, ezért korlát sincs.
 * Egy tag egy bizottságot vezet, pártvezető egyet sem. Visszaadja a mellőzések számát.
 */
function chairs(w: World, ch: 'H' | 'S'): number {
  const us = usOf(w), F = us.fed, pa = [lead1(us, ch), minority(us, ch)] as const, C = F.com.filter((c) => c.ch === ch).sort((a, b) => (PROFILE[b.k]?.v ?? 0) - (PROFILE[a.k]?.v ?? 0) || (a.k < b.k ? -1 : 1)), top = new Set<Pid>(keys(F.lead).map((k) => F.lead[k])), used = new Set<Pid>(), open: [UsCommittee, 0 | 1, Pid[]][] = []; let pass = 0;
  for (const c of C) {
    const was = [c.chair, c.rank], L = sidesOf(c); delete c.chair; delete c.rank;
    for (const i of [0, 1] as const) {
      const p = pa[i]; if (!p) continue; const role = i ? 'rank' : 'chair';
      const h = [was[i], was[1 - i]].find((x, j) => x !== undefined && !used.has(x) && L[i].includes(x) && (isReal(x) ? j === 0 && roleParty(us, c.k, role) === p : !top.has(x)));
      if (h) { c[role] = h; used.add(h); } else open.push([c, i, L[i]]);
    }
  }
  for (const [c, i, L] of open) {
    const P = partyOf(us, pa[i]); let first: Pid | undefined, h: Pid | undefined;
    for (const id of L) { const p = us.ppl.a[id]; if (!p || p.me || p.dead !== undefined || used.has(id) || top.has(id) || (ch === 'H' && F.del.some((s) => s.h === id))) continue; first ??= id; if (P && dist(ownPos(p), P.pos) > PASS.far && rngFor(us, 'cong.pass', c.k + '/' + id, w.day).f() < PASS.p) continue; h = id; break; }
    h ??= first; if (!h) continue; if (h !== first) pass++; c[i ? 'rank' : 'chair'] = h; used.add(h);
  }
  return pass;
}
/** Melyik párt töltötte be a posztot a kezdőnapi dokumentált állapotban (valós bizottsági vezető csak ebben a szerepben folytathatja). */
function roleParty(us: UsState, k: string, role: 'chair' | 'rank'): PartyId | '' { const c = docCom(k)?.c; if (!c) return ''; const row = role === 'chair' ? c.chair : c.ranking; if (row < 0) return ''; const s = D.fedTerms(row), t = s[s.length - 1]; return us.par.find((p) => p.code === t?.party)?.id ?? ''; }
/** A megalakulás bizottsági naplóbejegyzése (összesített számok, név nélkül). */
function logSeats(w: World, o: Record<'H' | 'S', Seating>): void {
  const us = usOf(w), f = (ch: 'H' | 'S'): string => { const x = o[ch], t = tallyOf(us, ch), c = ch === 'H' ? us.fed.ctl.h : us.fed.ctl.s; let n = 0; for (const id of c) n += t.grp[id] ?? 0; return `${CHN[ch]} a többségi oldal a tagok ${pct(n / Math.max(1, t.n - t.vac))}-a, a bizottsági helyek ${pct(x.maj[0] / Math.max(1, x.maj[1]))}-a (${x.maj[0]}/${x.maj[1]})`; }, a = o.H.add + o.S.add, free = o.H.free + o.S.free, lost = o.H.lost + o.S.lost, pass = o.H.pass + o.S.pass;
  count(w, 'cong.com.add', a); if (pass) count(w, 'cong.com.pass', pass);
  usLog(w, { k: 'cong.org', lv: 'F', t: `A Kongresszus bizottságai megalakultak: ${int(o.H.n + o.S.n)} hely betöltve.`, why: [f('H'), f('S'), `folytatólagos tag ${int(o.H.n + o.S.n - a)} helyen; a csökkenő oldal ${lost} legrövidebb szolgálatú tagja kiesett`], fx: [`${a} helyre kitalált tag került`, ...(free ? [`${free} hely beosztása nem ismert vagy betöltetlen`] : []), ...(pass ? [`${pass} bizottságban nem a legrégebbi kitalált tag lett a vezető`] : [])], wt: 0.3 });
}
/** Az elnöki tisztség évenkénti, mérsékelt előnye a kitalált vezetőknek (CHAIR). */
function chairYear(w: World): void {
  const us = usOf(w); for (const c of us.fed.com) for (const [h, k] of [[c.chair, 1], [c.rank, 0.5]] as const) if (h && isFict(h)) { const p = us.ppl.a[h]; if (p) bump(w, h, { fame: CHAIR.fame * k, wc: 0.4 * Math.max(0, CHAIR.wc * k - (p.wc ?? 0)) }); }
}

/** A bizottsági adatok eredete: a 119. Kongresszus dokumentált tagsága, ennek vetítése a következő Kongresszusokra, vagy a szimuláció. */
export type SeatBy = 'doc' | 'pend' | 'sim';
export const SEATBY_HU: Readonly<Record<SeatBy, string>> = {
  doc: 'dokumentált tagság a 119. Kongresszusban', pend: 'vetítés: a 119. Kongresszusban dokumentált helyét a szolgálati idő elve alapján megtartja (nem dokumentált tény az új Kongresszusról)', sim: 'szimulált (kitalált tag)',
};
/** Szöveg annál a kongresszusi tagnál, akinek nincs ismert bizottsági helye (a kezdőnap után belépő valós tag); kitalált tagnál az üres lista azt jelenti, hogy nem ül bizottságban. */
export const NO_SEAT_HU = 'a beosztása nem dokumentált';
export interface CommitteeMember { p: Pid; by: SeatBy; /** a bizottsági szolgálati idő szerinti hely az oldalon belül, 1-től */ n: number; post?: 'chair' | 'rank' }
export interface CommitteeView { k: string; ch: 'H' | 'S'; hu: string; en: string; r: [number, number]; /** a többségi és a kisebbségi oldal tagjai a bizottsági szolgálati idő rendjében */ m: [CommitteeMember[], CommitteeMember[]]; /** ismert tag nélküli helyek oldalanként */ free: [number, number]; chair?: Pid; rank?: Pid }
const seatBy = (us: UsState, h: Pid): SeatBy => (!isReal(h) ? 'sim' : us.fed.cong.no === 119 ? 'doc' : 'pend');
function viewOf(us: UsState, c: UsCommittee): CommitteeView {
  const L = sidesOf(c), d = docCom(c.k)?.c, f = (i: 0 | 1): CommitteeMember[] => L[i].map((p, n) => ({ p, by: seatBy(us, p), n: n + 1, ...(p === c.chair ? { post: 'chair' as const } : p === c.rank ? { post: 'rank' as const } : {}) }));
  return { k: c.k, ch: c.ch, hu: comHu(c.k), en: d?.en ?? c.k, r: [c.r[0], c.r[1]], m: [f(0), f(1)], free: [c.r[0] - L[0].length, c.r[1] - L[1].length], ...(c.chair ? { chair: c.chair } : {}), ...(c.rank ? { rank: c.rank } : {}) };
}
/** Egy bizottság a tagjaival és az adatok eredetével (olvasás; `undefined`: nincs ilyen bizottság). */
export function committee(us: UsState, code: string): CommitteeView | undefined { const c = us.fed.com.find((x) => x.k === code); return c && viewOf(us, c); }
/** Minden követett bizottság (olvasás). */
export function committees(us: UsState): CommitteeView[] { return us.fed.com.map((c) => viewOf(us, c)); }
/** Egy személy bizottsági helyei: a kód, az oldal (0 többség, 1 kisebbség), a hely a sorrendben, a poszt és az eredet. Üres lista: nincs ismert helye (`NO_SEAT_HU`). */
export function committeesOf(us: UsState, pid: Pid): (CommitteeMember & { k: string; hu: string; side: 0 | 1 })[] {
  const o: (CommitteeMember & { k: string; hu: string; side: 0 | 1 })[] = []; if (!pid) return o;
  for (const c of us.fed.com) for (const side of [0, 1] as const) { const n = c.m[side] ? c.m[side].split(' ').indexOf(pid) : -1; if (n >= 0) o.push({ k: c.k, hu: comHu(c.k), side, p: pid, by: seatBy(us, pid), n: n + 1, ...(pid === c.chair ? { post: 'chair' as const } : pid === c.rank ? { post: 'rank' as const } : {}) }); }
  return o;
}

/** Új Kongresszus megalakulása: a folyamatban lévő ügyek elévülnek, többség, vezetők, bizottságok. */
function organise(w: World): void {
  const us = usOf(w), F = us.fed, X = ext(us), y = ymd(w.day).y, no = Math.floor((y - 1789) / 2) + 1, first = no === 120 && us.d0 < congressStart(w, 2027);
  for (const m of F.msr) {
    // az alkotmánymódosítási javaslat, a jelölés és minden törvényjavaslat az új Kongresszusban újra benyújtandó
    if (m.k === 'imp') { delete F.imp; finish(w, m, 'withdrawn', ['a Kongresszus megbízatása lejárt']); continue; }
    if (m.st === 'pres' && !isMust(m.k) && m.k !== 'nom') { count(w, 'cong.veto'); fail1(w, m, 'pocket', ['a Kongresszus megbízatása az elnöki döntés előtt lejárt']); continue; }
    finish(w, m, m.nom ? 'withdrawn' : 'failed', ['a Kongresszus megbízatása a döntés előtt lejárt']);
  }
  sweep(us); refresh(us); if (X.me) delete X.me;
  settleCaucus(us, true); F.cong = { no, from: w.day }; F.ctl = { h: control(us, 'H'), s: control(us, 'S') }; leaders(w, true); const seated = seatAll(w);
  X.st.push([no, unified(us) ? 1 : 0, 0, 0, 0, 0, 0]); if (X.st.length > 60) X.st.shift();
  const H = tallyOf(us, 'H'), S = tallyOf(us, 'S'), txt = (t: typeof H): string => { const g = keys(t.grp).filter((k) => k).sort((a, b) => t.grp[b] - t.grp[a] || (a < b ? -1 : 1)); return g.map((k) => `${short(us, k)} ${t.grp[k]}`).join(', ') + (t.vac ? `, betöltetlen ${t.vac}` : ''); }, nm = (c: PartyId[]): string => (c.length ? c.map((p) => short(us, p)).join('–') : 'nincs többség');
  usLog(w, { k: 'cong.org', lv: 'F', src: first ? 'pend' : 'sim', t: `Megalakult a ${no}. Kongresszus: képviselőházi többség ${nm(F.ctl.h)}, szenátusi többség ${nm(F.ctl.s)}.`, why: [`a Képviselőház megoszlása: ${txt(H)}`, `a Szenátus megoszlása: ${txt(S)}`], fx: [unified(us) ? 'a kormányzás egységes: az elnök pártja mindkét házban többségben van' : 'a kormányzás megosztott'], p: [...F.ctl.h, ...F.ctl.s] });
  logSeats(w, seated); electSpeaker(w);
  // a lejáró finanszírozás ügye az új Kongresszusban folytatódik
  const b = F.bud; if (b.shut) { unschedule(w, 'fund'); schedule(w, w.day + 1, 'fund', `${b.fy}:s`); } else if (b.until - w.day > 3 && b.until - w.day < 45) { const fy = fyOf(w, b.until + 1); schedule(w, w.day + 1, 'fund', `${fy}:${b.until - w.day > 14 ? 'a' : 'c'}`); }
  if (b.dl && b.dl - w.day < 85 && b.dl > w.day) schedule(w, w.day + 1, 'debt', `${fyOf(w, b.dl)}:p`);
}
/** A többség újraszámolása. */
const recount = (us: UsState): void => { us.fed.ctl = { h: control(us, 'H'), s: control(us, 'S') }; };
/** Egyedi szövetségi hely változása: a többség és a vezetők frissítése. */
function reseat(w: World, key: string): void {
  const us = usOf(w), F = us.fed, k = kindOf(key);
  // a Kongresszus első heteiben beiktatott új elnök után az összesítés a teljes ciklusra jellemző megoszlást mutatja
  if (k === 'P' || k === 'VP') { const s = ext(us).st[ext(us).st.length - 1]; if (s && w.day - F.cong.from < 40) s[1] = unified(us) ? 1 : 0; }
  if (k === 'D') { leaver(w, 'H', key); return; } if (k !== 'H' && k !== 'S' && k !== 'VP') return; const h = control(us, 'H'), s = control(us, 'S'), was = [F.ctl.h.join(), F.ctl.s.join()], X = ext(us);
  const flip = was[0] !== h.join() || was[1] !== s.join(); if (flip) { F.ctl = { h, s }; usLog(w, { k: 'cong.org', lv: 'F', t: `Változott a kongresszusi többség: a Képviselőházban ${h.map((p) => short(us, p)).join('–') || 'nincs többség'}, a Szenátusban ${s.map((p) => short(us, p)).join('–') || 'nincs többség'}.`, why: [`a Képviselőházban ${tallyOf(us, 'H').vac}, a Szenátusban ${tallyOf(us, 'S').vac} hely betöltetlen`, 'egy hely betöltője megváltozott (1 változás)'], p: [...h, ...s] }); }
  const iH = seatsOf(us, 'H').ix, iS = seatsOf(us, 'S').ix, gap = POSTS.some((P) => { const x = F.lead[P.k]; return x === undefined || (x !== UNKNOWN && !iH.has(x) && !iS.has(x) && !(x === VACANT && [...F.hou, ...F.sen].some((s) => !s.h))) || (x !== UNKNOWN && us.ppl.a[x]?.dead !== undefined) || (!X.lead[P.k] && x !== UNKNOWN); });
  if (flip || gap) leaders(w, false); if (flip || gap) trim(w, flip, true); else if (k !== 'VP') leaver(w, k, key);
}

// ================================================================ kezdőállapot

function init(w: World): void {
  const us = usOf(w), F = us.fed, d = w.day, t = ymd(d), y = t.m === 1 && d < congressStart(w, t.y) ? t.y - 1 : t.y, no = Math.floor((y - 1789) / 2) + 1;
  const year = (n: number): number => dayOf(n, 7, 1);
  const X: CongressExt = { n: 0, next: 0, ls: LASTLAW.map((v) => Math.min(d, year(Math.min(v, t.y - 1)))), cd: DOMAINS.map(() => 0), rec: 0, lead: {}, fight: {}, dfight: {}, round: 0, sd: 0, b0: [0, 0], pol0: POL0.slice(), st: [] }; (us.x ??= {}).congress = X; settleCaucus(us, true);
  // az utolsó két év leállásai a csomagból: a felek óvatossága a kezdőnap után
  for (const s of D.fundingGaps()) if (s.to !== null && s.to <= d) X.sd = Math.max(X.sd, s.to);
  const cy = 1789 + 2 * (no - 1); F.cong = { no, from: congressStart(w, cy) }; F.pol = POL0.slice(); F.ctl = { h: control(us, 'H'), s: control(us, 'S') };
  // vezetők: dokumentált betöltők a kezdőnapon
  const rows: [string, Pid][] = no === 119 && d >= D.START_DAY - 400 ? D.fedLeadership(119).filter((l) => l.status === 0 && l.row >= 0).map((l) => [l.key, 'r' + D.fedPersonKey(l.row)]) : D.histLeaders(d).filter((l) => l.gi >= 0).map((l) => [l.key, 'r' + D.realKey(l.gi)]);
  for (const P of POSTS) { const r = rows.find((x) => x[0] === P.k), s = r && (P.ch === 'H' ? F.hou : F.sen).find((z) => z.h === r[1]); if (r && s) { F.lead[P.k] = r[1]; X.lead[P.k] = { p: s.p, s: 'doc', d: F.cong.from }; } else F.lead[P.k] = UNKNOWN; }
  // bizottságok: az állandó és a különbizottságok a dokumentált arányokkal és vezetőkkel (a 119. Kongresszusé; korábbi kezdőnapon a vezetők nem ismertek)
  const known = no === 119, pid = (row: number): Pid => 'r' + D.fedPersonKey(row), sits = new Set([...F.hou, ...F.sen].map((s) => s.h));
  F.com = docCommittees().map((c) => { const o: UsCommittee = { k: c.code, ch: c.ch, r: [c.maj, c.min], m: known ? docSides(us, c) : ['', ''] }; if (known && c.chair >= 0 && sits.has(pid(c.chair))) o.chair = pid(c.chair); if (known && c.ranking >= 0 && sits.has(pid(c.ranking))) o.rank = pid(c.ranking); return o; });
  X.st.push([no, unified(us) ? 1 : 0, 0, 0, 0, 0, 0]);
  // költségvetés: a pénzügyi év bevétele és kiadása (OMB-becslés), az adósság az utolsó tényadatból a hiánnyal továbbvezetve
  const b = F.bud, Y = D.fedYears(), fy = Math.min(Math.max(fyOf(w, d), Y.y0), Y.y0 + Y.n - 1), gdp = D.fedAt('gdp', fy); let base = fy; while (base > Y.y0 && !(D.fedAt('dg', base) > 0)) base--;
  if (base >= fyOf(w, d)) base = fyOf(w, d) - 1; let debt = D.fedAt('dg', base); for (let f = base + 1; f <= fy; f++) { const part = f === fy ? clamp((d - fyEnd(w, fy - 1)) / 365, 0, 1) : 1; debt += (D.fedAt('ot', f) - D.fedAt('rc', f)) * part; }
  b.fy = fyOf(w, d); b.rev = r4(D.fedAt('rc', fy) / gdp); b.out = r4(D.fedAt('ot', fy) / gdp); b.debt = r4(debt / gdp); X.b0 = [b.rev, b.out]; const L = D.debtLimitAt(d); b.lim = r4((L.limit !== null ? L.limit * 1000 : debt) / gdp); // a plafon milliárd, a GDP millió dollárban
  const doc = String(fedRule(w, 'fund.until')), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(doc), T = m ? dayOf(+m[1], +m[2], +m[3]) : 0; b.stt = fedRule(w, 'fund.status') === 'cr' ? 'cr' : 'ok'; b.until = T > d ? T : fyEnd(w, b.fy); if (T <= d) b.stt = 'ok'; X.round = b.stt === 'cr' ? 1 : 0;
  for (const s of D.fundingGaps()) if (s.fy >= b.fy - 12 && s.fy <= b.fy && (s.from === null || s.from <= d)) { const h = b.hist.find((z) => z[0] === s.fy); if (h) h[1] += s.days; else b.hist.push([s.fy, s.days]); }
  const n = limitDay(w); b.dl = L.suspended && L.until && L.until > d ? L.until + FISCAL.extra : n ? Math.max(n, d + 100) : 0; planFund(w); planDebt(w); refresh(us);
}
/** A tömbök és a többség igazítása, ha a pártrendszer (új, megszűnt vagy vezetővé vált párt) változott. */
function sides(w: World): void { const us = usOf(w), F = us.fed; settleCaucus(us, false); if (control(us, 'H').join() !== F.ctl.h.join() || control(us, 'S').join() !== F.ctl.s.join()) reseat(w, 'VP'); }
on('init', 'congress', init);
on('load', 'congress', (w) => {
  const us = usOf(w); if (!us.x?.congress && us.fed.hou.length) { init(w); return; }
  // a tagság bevezetése előtti mentés: a 119. Kongresszusban a dokumentált tagok pótolhatók, később a következő megalakulás tölti fel a helyeket
  for (const c of us.fed.com) if (!c.m) { const d = us.fed.cong.no === 119 ? docCommittees().find((x) => x.code === c.k) : undefined; c.m = d ? docSides(us, d) : ['', '']; }
});
on('seated', 'congress', (w, key) => { const us = usOf(w); if (us.on !== 1 || !us.x?.congress) return; if (key === 'B:cong') organise(w); else if (key.charCodeAt(1) === 58 || key === 'VP' || key === 'P') reseat(w, key); });
on('day', 'congress', (w) => {
  const us = usOf(w), X = us.x?.congress; if (!X || us.on !== 1) return;
  if (X.next && X.next <= w.day) {
    // egy nap egy ügynek egy szakasza zajlik, kivéve a gyorsított finanszírozási ügyeket (nulla napos szakaszok)
    const L = us.fed.msr.filter((m) => m.due <= w.day).sort((a, b) => a.due - b.due || Number(a.id.slice(1)) - Number(b.id.slice(1)));
    for (const m of L) if (us.fed.bud.shut && (m.k === 'cr' || m.k === 'approp')) rush(w, m); else for (let i = 0; i < 8 && m.st !== 'done' && m.due <= w.day; i++) step(w, m); sweep(us); refresh(us);
  }
  if (us.fed.bud.shut) shutDay(w);
});
on('week', 'congress', (w) => { const us = usOf(w); if (us.on === 1 && us.x?.congress) agenda(w); });
// új beosztás hatályba lépésekor a megszűnt körzet helye értesítés nélkül szűnik meg (seats.ts: rebuildHouse). Ha aznap új Kongresszus alakul, a bizottságokat a megalakulás rendezi (a máshol megválasztott tag így megtartja
// a helyeit); különben – például választások nélkül futó világban – a kamarában már nem ülő tagok itt kerülnek ki a bizottságokból
on('plan', 'congress', (w) => { const us = usOf(w); if (us.on !== 1 || !us.x?.congress || us.nx.some((e) => e.of === 'B:cong' && e.d <= w.day)) return; leaver(w, 'H'); });
on('month', 'congress', (w) => { const us = usOf(w); if (us.on !== 1 || !us.x?.congress) return; sides(w); fiscalMonth(w); impHazard(w); });
on('party', 'congress', (w) => { const us = usOf(w); if (us.on === 1 && us.x?.congress) sides(w); });
on('year', 'congress', (w) => { const us = usOf(w); if (us.on !== 1 || !us.x?.congress) return; sides(w); chairYear(w); const b = us.fed.bud; if (!b.shut && !us.el.cal.some((c) => c[1] === 'fund')) planFund(w); });
on('resume', 'congress', (w) => {
  // a szövetségi réteg újraindulása: az elmaradt határidők új napot kapnak, a finanszírozás átmeneti rendben folytatódik
  const us = usOf(w), X = us.x?.congress, b = us.fed.bud; if (!X) return; for (const m of us.fed.msr) m.due = Math.max(m.due, w.day + 1); refresh(us); delete b.shut; delete b.dlc; X.fight = {}; X.dfight = {};
  if (b.until <= w.day) { b.until = Math.min(w.day + 60, fyEnd(w, fyOf(w, w.day + 1))); b.stt = 'cr'; b.fy = fyOf(w, w.day); } else if (b.stt === 'lapse') b.stt = 'cr'; planFund(w); if (b.dl && b.dl <= w.day) b.dl = w.day + 120; planDebt(w);
  settleCaucus(us, false); recount(us); leaders(w, false); trim(w, true, true);
});
on('ruling', 'congress', (w, key) => {
  // megsemmisített törvény: az ügy következményei közé bekerül a döntés (a szakpolitikát a scotus.ts írta át)
  const us = usOf(w), d = us.fed.sc.dec.find((x) => x.id === key); if (!d || d.out !== 1) return;
  // az ügy tárgyát a scotus.ts saját állapota őrzi (a modulsorban később áll, ezért csak az állapoton keresztül olvasható)
  const x = (us.x as Record<string, unknown> | undefined)?.scotus as { dc?: Record<string, { c?: { ref?: string } }> } | undefined, ref = x?.dc?.[key]?.c?.ref; if (!ref?.startsWith('m:')) return;
  const m = measure(us, ref.split(':')[1]); if (m) m.fx = [...(m.fx ?? []), 'a Legfelsőbb Bíróság később megsemmisítette'].slice(-CAPS.fx);
});

// ================================================================ ellenőrzők

const STAGES = new Set<string>(['com', 'hf', 'sf', 'cl', 'conf', 'pres', 'ov']);
checker('congress:measures', (w, us, bad) => {
  const F = us.fed, X = us.x?.congress; if (!X) return; let next = 0; const ids = new Set<string>();
  if (F.msr.length > CAPS.msr) bad(`${F.msr.length} folyamatban lévő ügy`); if (F.done.length > CAPS.done) bad(`${F.done.length} lezárt ügy`);
  for (const m of [...F.msr, ...F.done]) {
    if (ids.has(m.id)) bad('ismétlődő ügyazonosító: ' + m.id); ids.add(m.id);
    if (m.nom && !isFict(m.nom.p)) bad(`${m.id}: a jelölt nem kitalált személy`);
    if (m.dom !== undefined && !(m.dom >= 0 && m.dom < 12)) bad(`${m.id}: ismeretlen terület`); if (m.to !== undefined && !(m.to >= 0 && m.to <= 1)) bad(`${m.id}: az új állás kívül esik a tartományon`);
    for (const s of [m.t, ...m.why, ...(m.fx ?? [])]) { const n = realNameIn(s); if (n) bad(`${m.id}: valós név az ügy szövegében (${n})`); }
    if (m.v) for (const s of keys(m.v)) for (const g of keys(m.v[s])) { const [a, b] = m.v[s][g]; if (!(a >= 0 && b >= 0 && Number.isInteger(a) && Number.isInteger(b))) bad(`${m.id}/${s}/${g}: hibás szavazatszám`); if (g !== 'oth' && !us.par.some((p) => p.id === g) && m.d1 !== undefined && w.day - m.d1 < 30) bad(`${m.id}/${s}: ismeretlen szavazási csoport (${g})`); }
  }
  for (const m of F.msr) { if (!STAGES.has(m.st)) bad(`${m.id}: lezárt ügy a folyamatban lévők között`); else if (m.st !== 'ov' && !path(m).includes(m.st)) bad(`${m.id}: a szakasz (${m.st}) nem része az ügy útjának`); if (us.on === 1 && m.due < w.day) bad(`${m.id}: elmaradt szakasz`); if (!next || m.due < next) next = m.due; if (m.res !== undefined) bad(`${m.id}: folyamatban lévő ügy eredménnyel`); }
  for (const m of F.done) if (m.st !== 'done' || !m.res || m.d1 === undefined) bad(`${m.id}: hiányos lezárás`);
  if (us.on === 1 && X.next !== next) bad(`az esedékesség mutatója ${X.next}, a legközelebbi nap ${next}`);
});
checker('congress:cells', (_w, us, bad) => {
  // önálló cella csak legalább öt taggal vagy csupa kitalált taggal: a ma ülő kamarák felosztásán
  if (!us.x?.congress) return; for (const ch of ['H', 'S'] as const) { const h = build(us, ch), m = cellMap(h), n: Record<string, number> = {}, r: Record<string, number> = {}; for (const g of keys(h.g)) { n[m[g]] = (n[m[g]] ?? 0) + h.g[g]; r[m[g]] = (r[m[g]] ?? 0) + (h.realBy[g] ?? 0); } for (const g of keys(n)) if (r[g] && n[g] < MINCELL && Object.keys(n).length > 1) bad(`${ch}/${g}: ${n[g]} fős cella valós taggal`); }
});
checker('congress:control', (_w, us, bad) => {
  if (!us.x?.congress || us.on !== 1) return; const F = us.fed; for (const ch of ['H', 'S'] as const) { const a = (ch === 'H' ? F.ctl.h : F.ctl.s).join(), b = control(us, ch).join(); if (a !== b) bad(`${ch}: a többség (${a || 'nincs'}) eltér az összetételből számolttól (${b || 'nincs'})`); }
  const mem = new Set([...F.hou, ...F.sen].map((s) => s.h)); for (const P of POSTS) { const h = F.lead[P.k]; if (h === undefined || h === VACANT) bad(`${P.k}: hiányzó vezetői poszt`); else if (h !== UNKNOWN) { if (!mem.has(h)) bad(`${P.k}: a vezető nem tagja a Kongresszusnak`); const i = us.x.congress!.lead[P.k]; if (!i) bad(`${P.k}: hiányzó adatok`); else if (isReal(h) ? i.s === 'sim' : i.s !== 'sim') bad(`${P.k}: a poszt eredete (${i.s}) nem illik a betöltőjéhez`); else if ((i.s === 'pend' && F.cong.no !== 120) || (i.s === 'doc' && F.cong.from > us.d0)) bad(`${P.k}: a(z) ${F.cong.no}. Kongresszusban nem lehet az eredet ${i.s}`); } }
  const inCh = { H: new Set([...F.hou, ...F.del].map((s) => s.h)), S: new Set(F.sen.map((s) => s.h)) };
  for (const c of F.com) {
    const L = sidesOf(c), seen = new Set<Pid>(); if (c.r[0] + c.r[1] !== sizeOf(c.k)) bad(`${c.k}: a bizottság mérete ${c.r[0] + c.r[1]}, az adatcsomag szerint ${sizeOf(c.k)}`);
    for (const i of [0, 1] as const) { if (L[i].length > c.r[i]) bad(`${c.k}: ${L[i].length} tag ${c.r[i]} helyen`); for (const h of L[i]) { if (seen.has(h)) bad(`${c.k}: ismétlődő tag`); seen.add(h); if (!inCh[c.ch].has(h)) bad(`${c.k}: a tag nem ül a kamarában (${h})`); if (isReal(h) && !docMember(c.k, h)) bad(`${c.k}: valós személy nem dokumentált bizottsági helyen`); } }
    if (c.chair && !L[0].includes(c.chair)) bad(`${c.k}: az elnök nem a többségi oldal tagja`); if (c.rank && !L[1].includes(c.rank)) bad(`${c.k}: a rangidős tag nem a kisebbségi oldal tagja`);
  }
  const at = new Set<Pid>(); for (const c of F.com) for (const h of [c.chair, c.rank]) if (h !== undefined) { if (!mem.has(h)) bad(`${c.k}: a bizottság vezetője nem tag`); if (isFict(h)) { if (at.has(h)) bad(`${c.k}: két bizottság közös kitalált vezetővel`); at.add(h); } }
});
checker('congress:budget', (w, us, bad) => {
  if (!us.x?.congress || us.on !== 1) return; const b = us.fed.bud, F = us.fed; if (F.pol.length !== DOMAINS.length || F.pol.some((v) => !(v >= 0 && v <= 1))) bad('a szövetségi szakpolitika állása kívül esik a 0…1 tartományon');
  if ((b.stt === 'lapse') !== (b.shut !== undefined)) bad('a leállás jele nem egyezik a finanszírozás állapotával'); if (!b.shut && b.until < w.day) bad('lejárt finanszírozás leállás nélkül'); if (!us.el.cal.some((c) => c[1] === 'fund')) bad('nincs kitűzött finanszírozási határidő');
  if (b.hist.length > 60) bad(`${b.hist.length} pénzügyi év a leállások történetében`); if (b.dl && !us.el.cal.some((c) => c[1] === 'debt')) bad('nincs kitűzött adósságplafon-határidő'); if (F.imp && isReal(F.imp.p)) bad('valós személy felelősségre vonása'); if ((F.imp !== undefined) !== F.msr.some((m) => m.k === 'imp')) bad('a felelősségre vonás ügye és állapota eltér');
});
