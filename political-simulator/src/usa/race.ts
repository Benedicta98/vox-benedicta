/**
 * Versenyek: a névvel követett választási küzdelmek életciklusa (jelöltállítás → előválasztás → általános választás → második forduló → újraszámlálás → hitelesítés),
 * a jelöltek megjelenése a pályalépcső alsóbb fokairól, és a tömegesen (név nélkül) eldöntött helyek közös számítása.
 *
 * Részletezettség: versenyobjektum csak az elnöki, szenátusi, kormányzói versenyekhez, valamint azokhoz a képviselőházi, tagállami szintű és nagyvárosi polgármesteri versenyekhez készül,
 * amelyek nyitottak, előválasztási kihívóval zajlanak, 12 pontnál szorosabbak, vagy a játékoséi; a többit a `batch` dönti el. Legfeljebb CAPS.races követett verseny él egyszerre.
 * Heti léptetés csak a szavazás előtti 12 hétben.
 * Valós személy: csak a betöltött tisztsége újabb ciklusáért indulhat (people.ts: realCanRun, realLeaves); jelölti ereje és kampánya 0, pénze szerkezeti érték, illeszkedése a
 * Voteview-becslésből vagy a párt mediánjából számolt; soha nem lép vissza – a jelöltsége csak eredménnyel érhet véget.
 *
 * Írt mezők: `us.el.races`, `us.el.res`.
 * Események: `init`, `week`, `day`, `year`, `due:runoff`, `due:recount`, `due:cert` (versenyazonosítóval); `plan` (megszűnő körzetek időközi versenyei), `rule` (a választás napját érintő szabályváltozás), `suspend`, `resume` (a szövetségi réteg felfüggesztése).
 *
 * Megvalósítási megjegyzések (a hívóknak):
 *  - `UsCand.w`: a legutóbb eldöntött szakasz továbbjutója – az előválasztás után a jelöltek (`nominees`), a második forduló kiírásakor annak két résztvevője, a lezárt versenyben egyedül a győztes.
 *  - `decide(r, 'gen')` eredményt ad, ha a hely aznap eldőlt: a hívó dolga a `conclude`. `null` esetén a második fordulót vagy az újraszámlálást a modul saját naptári kezelője dönti el és zárja le.
 *  - A lezárt verseny `stg: 'done'` jelzéssel a hitelesítés napjáig (`due:cert`) a listában marad, mert az `elected` értesítés kezelői olvassák; a `raceOf` csak a le nem zártakat adja vissza.
 *  - Minden sorsolás a verseny saját napjával és azonosítójával kulcsolt (`rngFor`): az eredmény nem függ sem a feldolgozás sorrendjétől, sem attól, melyik modul és melyik napon kérte.
 *  - Az irány illeszkedését a választói modell számolja a jelölt saját irányából (`VCand.pos`) az egység eszménypontján, ezért a `valence` `v` értékében nincs benne; a `parts.fit` ugyanez az érték (voters.ts: fitShift) a
 *    naplóhoz és a várakozáshoz. Valós jelölt iránya a pártja tagállami mediánja (modellbecslés), a hatása ezért 0.
 *  - Időközi választás mindig az ülésező Kongresszus helyéről szól: a jelöltek, a hivatalban lévő és a terület a hatályos beosztás (`geo.cd`) szerinti, akkor is, ha már van elfogadott új beosztás.
 *  - Pártonkívüli tisztség (polgármester) eredményében és naplójában nem áll párt: a jelöltek saját kötődése csak a számítás bemenete.
 *  - A névvel követett szövetségi és tagállami tisztségek hivatalban lévője a jelölést csak követett versenyben, az előválasztás napján veszítheti el; valós személy a tömeges eldöntésben soha.
 *  - A tömörített helyről induló lappangó személy tárolttá válik (`UsPerson.lk` mutat a helyére). A helye addig az övé, amíg új tisztségébe nem lép; ekkor a `seated` értesítésre ez a modul üríti ki.
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, UNKNOWN, VACANT, type OfficeKey, type Pid, type UsCand, type UsPerson, type UsRace, type UsResult, type UsState } from './types.ts';
import { dayOf, weekday, ymd } from '../core/calendar.ts';
import { dexp } from '../core/dmath.ts';
import { clamp, clamp01, expit, hashClose, hashOpen, logit, r4, rngFor, usOf, yearOf } from './util.ts';
import { ABSENT, EMPTY, IND, NODATA, NONPART, chOf, cityFin, partyAt } from './cols.ts';
import { DC, KINDS_OF, RUNG, USPS, kindOf, levelOf, parseOffice, stOf, type OfficeKind } from './office.ts';
import { note, on, stepNo } from './hooks.ts';
import { nextDue, schedule, unschedule, unscheduleIf } from './calendar.ts';
import { checker } from './check.ts';
import { WHY, count, int, isReal, num, pct, personEvent, pp, usLog, type LogKind } from './log.ts';
import { faceMap, overlap, planAt } from './plan.ts';
import { congressionalPrimaryDates, countyCols, countyPop2025, faceCols, facesOf, legSeats, placeCol, placeOwnPop, sameWeekdayInYear, schoolCol, stateChamberRow, unitRange } from './data.ts';
import { nextRegular, officeKind, raceRules, stNum, stRule, termLimit, termStart, termYears, type RaceRules } from './rules.ts';
import { bodySeats, chamber, elect, exists, holder, holderKey, holdersOf, holds, heldStamps, houseIdx, nameHolder, officesOf, packedCh, setSeatParty, station, termsServed, vacate, caucusOf, type Holder, type HolderList } from './seats.ts';
import { birthOf, comeback, create, fateStamp, isFict, isLatent, latentBirth, latentKey, documentedLeaver, homeStamp, ownPos, person, persons, promote, prune, realCanRun, realLeaves, setParty, stOfOffice, touch, traits, bump } from './people.ts';
import { caucusWith, currentNow, dist, drawCurrent, live, orgOf, stateMix, viable } from './parties.ts';
import { baseShare, baseline, demand, desert, fitAt, fitBase, fitShift, leanLayer, primaryMix, ranked, relLean, resolve, resolveMany, secondRound, type FitBase, type UnitKey, type VCand, type VoteKind } from './voters.ts';

declare module './types.ts' {
  interface UsExt {
    /** `to`: az újraszámlálásra váró versenyek részvétele és az eldöntő szakasz (versenyazonosító → [részvétel, 1 = második forduló]) */
    race?: { to: Record<string, [number, 0 | 1]> };
  }
}

// ================================================================ állandók (modellfeltevések)
/**
 * A hivatalban lét többlete az általános választáson (log-esély a saját javára, `env.pid` = 0,86 mellett). Modellfeltevés; mérce: a dokumentált újraválasztási arány a Képviselőházban 95,6%,
 * a Szenátusban 85,8% (benchmarks: inc_reelect_rate_all). A többi tisztségre nincs dokumentált sor a csomagban.
 */
const INC: Partial<Record<OfficeKind, number>> = { P: 0.06, H: 0.18, D: 0.18, S: 0.1, G: 0.12, LG: 0.08, AG: 0.08, SS: 0.08, TR: 0.08, AU: 0.08, SP: 0.08, M: 0.2, SU: 0.1, SL: 0.1, CE: 0.15, SH: 0.2, DA: 0.15, CB: 0.15, CC: 0.15, SB: 0.15 };
/** A személyes szavazat a pártkötődés erősödésével zsugorodik: szorzó = a − b·pid (0,86-nál 1; mérce: az újraválasztási arány dokumentált sávja 86–99%). */
const INC_A = 1.6, INC_B = 0.7;
/** Jelölti erő súlya az általános választáson: egy szórásnyi (0,25) erő ≈ 1,5 pont (modellfeltevés; mérce: a szenátusi–elnöki tagállami korreláció 0,86). */
const Q_GEN = 0.25;
/** A pénz, a botrány (csak kitalált személy) és a végrehajtó tisztségek megítélésének súlya (log-esély; modellfeltevés, mérce: ugyanaz a korreláció). */
const MONEY_GEN = 0.04, SC_GEN = 0.35;
export const AP_GEN = 0.008, AP_GEN_MAX = 0.15;
/**
 * A kampányfinanszírozási rend (rules.ts: `cfin`) hatása: `gap` a jelöltek kampánykasszái közti különbség (log-skála) megmaradó része, `floor` a közfinanszírozás által biztosított legkisebb kassza, `inc` a hivatali előny szorzója (az előny
 * egy része adománygyűjtési előny), `small` a kis pártok és függetlenek indulási esélyének szorzója. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a képviselők az adományok nagy többségét kapják a kihívóikhoz képest, a kiadási
 * korláttal vagy közfinanszírozással működő tagállami választásokon (Maine, Arizona, Connecticut) több a kihívó és valamivel szorosabbak a versenyek, de a hivatali előny nagyobb része megmarad.
 */
interface Finance { gap: number; floor: number; inc: number; small: number }
const FIN = { open: { gap: 1, floor: -Infinity, inc: 1, small: 1 }, limits: { gap: 0.4, floor: -Infinity, inc: 0.88, small: 1.1 }, public: { gap: 0.7, floor: 0.8, inc: 0.85, small: 1.6 } } as const satisfies Record<string, Finance>;
/** A kitalált jelöltek kampányának és a verseny helyi körülményeinek szórása (log-esély; mérce: az adatcsomag 2026-os körzeti eltérésének szórása 0,153 – a két tag együtt ezt adja). */
const CAMP_GEN = 0.05, RACE_SD = 0.14;
/**
 * A kormányzóválasztás kevésbé követi az országos pártállást: a tagállam eltérése az országos átlagtól ennyivel kisebb súllyal számít, és a verseny egyedi eltérése (log-esély) nagyobb. Modellfeltevés; mérce: a 2026-os
 * dokumentált eredmények a 2024-es elnökválasztási arányra illesztve (log-esély): kormányzó meredekség 0,65, maradék szórás 0,24; szenátor 0,85 és 0,12 (a választói modell általános súlya 0,92).
 */
const GOV_LOCAL = 0.27, GOV_SD = 0.23;
/** Előválasztás: hivatalban lét, erő, pénz, botrány, kampány súlya (log-esély a párton belül). Modellfeltevés; mérce: a jelölést elvesztő hivatalban lévők feltételezett aránya 1–4% (a csomag erre nem közöl adatot). */
const INC_PRIM = 0.55, Q_PRIM = 1.2, MONEY_PRIM = 0.25, SC_PRIM = 1.6, CAMP_PRIM = 0.28;
/** A közös névsoros szavazásnál (kétfős továbbjutás, nyílt első forduló) a párton belüli megoszlás a párton belüli erőviszonyokat követi: a voters.ts párton belüli helyettesítési állandója. */
const MU = 0.3;
/** Nyitottság az előválasztás fajtája szerint: a párton kívüliek részvételének mértéke (modellfeltevés; a szakirodalom szokásos átszavazási aránya 15–20% alatt van). */
const OPEN: Record<string, number> = { closed: 0, semi: 0.35, open: 1 };

/**
 * A nem indulás esélye életkor szerint egy kétéves ciklus végén (modellfeltevés; mérce: a képviselőházi nyitott helyek dokumentált aránya 10,9%, a szenátusiaké 20,6%). A 80 év fölötti érték
 * a táblázat végéé, a nagyon idősek ciklus közbeni távozását a people.ts viszi.
 */
const AGE_H: readonly (readonly [number, number])[] = [[40, 0.012], [50, 0.015], [60, 0.03], [66, 0.055], [72, 0.1], [80, 0.32]];
/** Tisztségenkénti szorzó: hosszabb ciklusnál nagyobb egy-egy döntés súlya (modellfeltevés, ugyanaz a mérce; a törvényhozásokra és a helyi testületekre a csomagban nincs sor, ott a nem indulók feltételezett aránya 10–20%). */
const RET_K: Partial<Record<OfficeKind, number>> = { S: 1.3, G: 1.2, LG: 1.6, AG: 1.6, SS: 1.6, TR: 1.6, AU: 1.6, SP: 1.6, SU: 2.8, SL: 3, M: 1.6, CE: 1.5, SH: 1.5, DA: 1.5, CB: 1.8, CC: 2, SB: 2.2 };
/** További összetevők: a 12 évnél hosszabb szolgálat évente, a botrány, a 45 alatti megítélés pontonként, a várható vereség (modellfeltevés, ugyanaz a mérce), és a felső határ. */
const RET_TEN = 0.004, RET_SC = 0.4, RET_AP = 0.006, RET_RISK = 0.06, RET_MAX = 0.75;
/** Kihívó a hivatalban lévő ellen a saját pártjában: alapesély és a kitalált hivatalban lévő gyengeségeinek súlya (modellfeltevés; mérce: a jelölést elvesztők 1–4%-os feltételezett aránya). */
const CH0 = 0.14, CH_SC = 0.5, CH_AP = 0.008, CH_CUR = 0.08, CH_MOM = 0.1;
/** A tömörített (névvel nem követett) helyeken a jelölést elvesztő, újra induló kitalált hivatalban lévők aránya (modellfeltevés, ugyanaz a sáv). A `NOMINATED` tisztségeknél és valós személynél a tömeges eldöntésben nincs ilyen. */
const UPSET = 0.018;
/**
 * Ellenjelölt nélküli helyek: a kisebbségi párt várható arányának középértéke és meredeksége (log-esély), alatta többnyire nem állít jelöltet; a gyenge szervezet emeli. Modellfeltevés; mérce: 2022-ben és 2024-ben
 * a képviselőházi helyek 8%-án hiányzott valamelyik nagy párt jelöltje; a törvényhozásokra a csomag nem közöl adatot, ott a feltételezett arány 35–40%.
 */
const UNC: Partial<Record<OfficeKind, readonly [number, number]>> = { H: [0.235, 0.028], D: [0.235, 0.028], SU: [0.315, 0.045], SL: [0.325, 0.05] }, UNC_LOCAL = [0.42, 0.05] as const, UNC_STATE = [0.16, 0.02] as const;
/** Részletezettség: képviselőházi és tagállami szintű verseny követési küszöbe (várható különbség), a követett városok száma, és a felhasznált férőhelyek felső határa (a játékos és az időközi versenyek számára marad hely). */
const CLOSE = 0.12, CITIES = 50, FILL = CAPS.races - 20;
/** Ennyi nappal előre nyílnak a versenyek (14 hónap), és ennyi héttel a szavazás előtt kezdődik a heti lépés. */
const AHEAD = 425, WEEKS = 12;
/** Kisebb párt indulásának esélye követett versenyben a várható arányának egységére, a tisztség súlya szerint (modellfeltevés; mérce: az egyéb szavazat 2,2% a képviselőházi, 2,8% a szenátusi választásokon). */
const MINOR_H = 15, MINOR_S = 25;
/**
 * Független jelölt indulásának esélye egy követett versenyben: alapérték a tisztség szintje szerint (képviselőház; szenátor és kormányzó; más), a szavazólapra kerülés átlagos nehézségénél és átlagos kereslet mellett, valamint a
 * szorzó, ha valamelyik nagy párt nem állít jelöltet. Modellfeltevés; mérce: az egyéb szavazat 2,2% a képviselőházi, 2,8% a szenátusi választásokon (a kis pártok jelöltjeivel együtt).
 */
const IND_P = [0.1, 0.25, 0.06] as const, IND_ALONE = 2.5;
/** A kilátás hatása a jelöltek forrására: a közvetlenül alatta álló fokok és a kívülről érkezők súlya a párt győzelmi esélyével (0…1) ennyivel nő, illetve csökken a semleges 0,5-höz képest (modellfeltevés; ugyanaz a mérce, mint a `FROM` táblánál). */
const LURE = 1.2;
/** A mezőny mérete az első jelölt fölött: biztosan megnyerhető helyen a hivatalban lévővel szemben, illetve nyitott helyen, és a nyitott hely alapértéke (modellfeltevés; mérce: a nyitott jelölési küzdelmekben 2–4 számottevő jelölt; a tárolt személyek korlátja – types.ts: CAPS – ezt szorítja felülről). */
const FIELD = [0.35, 1.2, 0.1] as const;
/** Újraszámlálás: a kérhető újraszámlálás esélye a különbséggel lineárisan nulláig csökken ennyinél; a számlálási eltérés szórása (arány); az eljárás hossza napokban. Modellfeltevés; mérce: tagállami újraszámlálás ritkán változtat 0,02–0,05 pontnál többet. */
const REQ_AT = 0.005, RECOUNT_SD = 0.0002, RECOUNT_DAYS = 21, CERT_DAYS = 21;
/** A választást követő második forduló alapértelmezett távolsága hétben, ahol a szabály nem közli (modellfeltevés). */
const RUN_WEEKS = 4;
/** Ennyi nappal a saját rendes választása után jöhet szóba egy egész tagállamra szóló vagy szövetségi tisztség betöltője azonnali kinevezésre (modellfeltevés, dokumentált mérce nincs). */
const FRESH = 365;
/** Legkisebb életkor tisztségenként (az alkotmány és a szokásos tagállami korhatár), és a legnagyobb életkor, amellyel új jelölt még megjelenik (modellfeltevés). */
const MIN_AGE: Partial<Record<OfficeKind, number>> = { H: 25, D: 25, S: 30, G: 30, LG: 30, AG: 28, P: 35, VP: 35 }, MAX_AGE = 74, ADULT = 21;
/**
 * Honnan érkeznek a jelöltek: a tisztségfajta súlya, ha az adott fokon van megfelelő betöltő; `-` a közéleten kívülről, `*` korábbi jelöltek és tisztségviselők. Modellfeltevés; mérce (a csomag dokumentált pályái alapján
 * jellemző rend): a képviselők nagyjából fele tagállami törvényhozásból jön, a szenátorok és kormányzók többségének volt korábbi választott tisztsége.
 */
const FROM: Partial<Record<OfficeKind, readonly (readonly [string, number])[]>> = {
  H: [['SL', 0.26], ['SU', 0.22], ['M', 0.07], ['CC', 0.06], ['CE', 0.04], ['DA', 0.04], ['CB', 0.03], ['*', 0.1], ['-', 0.24]],
  D: [['SL', 0.2], ['SU', 0.3], ['LG', 0.1], ['*', 0.1], ['-', 0.3]],
  S: [['H', 0.3], ['G', 0.05], ['LG', 0.06], ['AG', 0.09], ['SS', 0.05], ['TR', 0.03], ['SU', 0.09], ['SL', 0.05], ['M', 0.05], ['*', 0.08], ['-', 0.2]],
  G: [['LG', 0.13], ['AG', 0.13], ['SS', 0.06], ['TR', 0.03], ['AU', 0.03], ['H', 0.12], ['SU', 0.11], ['SL', 0.06], ['M', 0.07], ['CE', 0.03], ['*', 0.07], ['-', 0.18]],
  LG: [['SU', 0.3], ['SL', 0.25], ['SS', 0.05], ['TR', 0.05], ['M', 0.08], ['CE', 0.05], ['*', 0.06], ['-', 0.16]],
  AG: [['SU', 0.2], ['SL', 0.18], ['DA', 0.27], ['*', 0.05], ['-', 0.3]],
  M: [['CC', 0.42], ['SL', 0.12], ['SU', 0.06], ['CB', 0.07], ['SB', 0.03], ['*', 0.06], ['-', 0.24]],
};
const FROM_ST: readonly (readonly [string, number])[] = [['SU', 0.24], ['SL', 0.26], ['CE', 0.1], ['M', 0.08], ['CB', 0.04], ['*', 0.06], ['-', 0.22]];
/** A tömegesen eldöntött helyek új betöltőinek eredete (cols.ts: ORIGIN) – ugyanazok a modellfeltevések összevont alakban. */
const ORIG: Partial<Record<OfficeKind, readonly (readonly [string, number])[]>> = {
  H: [['l', 0.3], ['u', 0.26], ['m', 0.08], ['c', 0.06], ['e', 0.08], ['-', 0.22]], D: [['l', 0.25], ['u', 0.35], ['-', 0.4]], SU: [['l', 0.48], ['c', 0.1], ['b', 0.05], ['e', 0.05], ['m', 0.05], ['-', 0.27]],
  SL: [['c', 0.2], ['b', 0.12], ['s', 0.12], ['m', 0.06], ['e', 0.03], ['-', 0.47]], M: [['c', 0.5], ['b', 0.05], ['s', 0.05], ['l', 0.04], ['-', 0.36]], CE: [['b', 0.35], ['m', 0.12], ['c', 0.08], ['l', 0.08], ['-', 0.37]],
  SH: [['e', 0.1], ['c', 0.03], ['-', 0.87]], DA: [['c', 0.05], ['l', 0.05], ['-', 0.9]], CB: [['c', 0.2], ['s', 0.12], ['m', 0.08], ['-', 0.6]], CC: [['s', 0.1], ['-', 0.9]], SB: [['-', 1]],
};
const ORIG_ST: readonly (readonly [string, number])[] = [['l', 0.3], ['u', 0.28], ['e', 0.12], ['m', 0.05], ['-', 0.25]];
/** Az eredet csak az egységben létező tisztség lehet: egykamarás törvényhozásnál (Nebraska, a főváros, Guam, Virgin-szigetek) nincs alsóházi előélet; a súlya a többi eredet között oszlik meg. */
const origAt = (st: number, L: readonly (readonly [string, number])[]): readonly (readonly [string, number])[] => { if (st < 0 || stateChamberRow(st, 'L') >= 0 || !L.some((x) => x[0] === 'l')) return L; const M = L.filter((x) => x[0] !== 'l'), s = L.reduce((n, x) => n + x[1], 0) / M.reduce((n, x) => n + x[1], 0); return M.map(([o, v]) => [o, v * s] as const); };
const TRACKED = new Set<OfficeKind>(['H', 'D', 'S', 'G', 'LG', 'AG', 'SS', 'M']);

// ================================================================ azonosítók, elérés
/** A verseny azonosítója: `<tisztségkulcs>@<a szavazás éve>` (időközinél `@<nap>`). */
export function raceId(of: OfficeKey, day: number, sp?: boolean): string { return `${of}@${sp ? day : yearOf(day)}`; }
/** A tisztség folyamatban lévő követett versenye; egy verseny az azonosítója szerint. */
export function raceOf(us: UsState, of: OfficeKey): UsRace | undefined { for (const r of us.el.races) if (r.of === of && r.stg !== 'done') return r; return undefined; }
export function raceById(us: UsState, id: string): UsRace | undefined { for (const r of us.el.races) if (r.id === id) return r; return undefined; }
/** A követett (le nem zárt) versenyek száma tisztségfajtánként – a mérőprogramokhoz. */
export function tracked(us: UsState): Record<string, number> { const o: Record<string, number> = {}; for (const r of us.el.races) if (r.stg !== 'done') { const k = kindOf(r.of); o[k] = (o[k] ?? 0) + 1; } return o; }
/** A párt élő (vissza nem lépett) jelöltje, aki az előválasztáson továbbjutott; `party` nélkül minden továbbjutó. */
export function nominees(r: UsRace, party?: PartyId | ''): UsCand[] { return r.c.filter((c) => c.w === 1 && c.out === undefined && (party === undefined || c.pa === party)); }
/** A tisztség területi egységének kulcsa a választói modellben (voters.ts: UnitKey). `sp`: időközi választás, amely az ülésező Kongresszus körzetében zajlik (`cd0:`). */
export function unitFor(of: OfficeKey, sp = false): UnitKey {
  const r = parseOffice(of);
  switch (r.k) {
    case 'P': case 'VP': return 'us';
    case 'H': return `${sp ? 'cd0' : 'cd'}:${USPS[r.st]}-${r.i}`; case 'SU': return `su:${USPS[r.st]}-${r.i}`; case 'SL': return `sl:${USPS[r.st]}-${r.i}`;
    case 'M': case 'CC': return 'pl:' + r.i; case 'CE': case 'SH': case 'DA': case 'CB': return 'cty:' + r.i; case 'SB': return 'sd:' + r.i;
    default: return 'st:' + r.st;
  }
}
/**
 * A tagállami és kongresszusi előválasztás napja és második fordulójának napja a megadott évben (0 = nincs). Páros évben az adatcsomag dokumentált, illetve abból vetített napja;
 * páratlan évben a legutóbbi félidős év mintája, Mississippiben augusztus első keddje (modellfeltevés: ott a tagállami tisztségek jelölése nyári). A primaries.ts `prim`/`prun` tételei ugyanezt a napot használják.
 */
export function primaryDates(w: World, st: number, y: number): { d: number; r: number } {
  const first = (m: number): number => { const a = dayOf(y, m, 1); return a + ((2 - weekday(a) + 7) % 7); }, c = packDates(st, y, first);
  let d = c[0], r = c[1];
  if (!(d > 0)) { const m = stNum(w, st, 'prim.month.mid'); d = first(m >= 1 && m <= 9 ? m : 8); r = 0; }
  if (stNum(w, st, 'prim.runoff') > 0) { if (!(r > d)) r = d + 28; } else r = 0;
  const p = moved(w, st, y, d); return { d: p, r: r > 0 ? r + p - d : 0 };
}
/** Az adatcsomag napjai egységenként és évenként (csak a csomag függvénye; korlátos tár). */
const PACK_DATES = new Map<number, readonly [number, number]>();
function packDates(st: number, y: number, first: (m: number) => number): readonly [number, number] {
  const id = 64 * y + st, hit = PACK_DATES.get(id); if (hit) return hit;
  const c = congressionalPrimaryDates(st, y % 2 === 0 ? y : 2026); let d = c.primary ?? 0, r = c.runoff ?? 0;
  if (y % 2 !== 0) { const mv = (x: number): number => (x > 0 ? sameWeekdayInYear(x, y) : 0), ms = USPS[st] === 'MS'; d = ms ? first(8) : mv(d); r = ms ? 0 : mv(r); }
  const o = [d, r] as const; if (PACK_DATES.size >= 2000) PACK_DATES.clear(); PACK_DATES.set(id, o); return o;
}
/** A hónap szabálya, ha a szimulációban megváltozott (egyébként az adatcsomag napja érvényes): ugyanannyiadik ugyanolyan hétköznap az új hónapban (ha az ötödik nincs meg, a negyedik). */
function moved(w: World, st: number, y: number, day: number): number {
  const key = y % 4 === 0 ? 'prim.month.pres' : 'prim.month.mid'; if (usOf(w).st[st].ru[key] === undefined) return day;
  const m = stNum(w, st, key), t = ymd(day); if (!(m >= 1 && m <= 12) || t.m === m) return day;
  const f = dayOf(y, m, 1); return f + (((day - f) % 7) + 7) % 7 + 7 * Math.min(3, Math.floor((t.d - 1) / 7));
}

const ext = (us: UsState): NonNullable<NonNullable<UsState['x']>['race']> => { const x = us.x?.race; if (!x) throw new Error('a versenyek modulja nincs inicializálva'); return x; };
const alive = (us: UsState, id: PartyId | ''): boolean => us.par.some((p) => p.id === id && p.end === undefined);
const gone = (us: UsState, pid: Pid): boolean => { if (!isFict(pid)) return false; const p = person(us, pid); return !p || p.dead !== undefined || p.out !== undefined; };
/** A tisztség a hivatalban lévő személyével betöltött (nem üres, és a betöltő nem ismeretlen). */
const known = <T extends Holder | null>(h: T): h is T & Holder => !!h && h.h !== VACANT && h.h !== UNKNOWN;
/** Egyenletes sorsolás a kulcs kivonatából (tömeges számításhoz; `tag`: a felhasználás sorszáma): négy egymástól független érték. */
const h4 = (seed: number, tag: number, o: number[]): number[] => { let a = (seed ^ Math.imul(tag, 0x9e3779b1)) >>> 0; a = Math.imul(a ^ (a >>> 16), 0x85ebca6b); a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35); a = (a ^ (a >>> 16)) >>> 0; for (let i = 0; i < 4; i++) { o[i] = a / 4294967296; a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x9e3779b9; a = Math.imul(a ^ (a >>> 12), 0x297a2d39); a = (a ^ (a >>> 15)) >>> 0; } return o; };
const pickW = (a: readonly (readonly [string, number])[], u: number): string => { let t = 0; for (const x of a) t += x[1]; let r = u * t; for (const x of a) if ((r -= x[1]) < 0) return x[0]; return a[a.length - 1][0]; };
const ageRisk = (age: number): number => { const a = AGE_H; if (age <= a[0][0]) return a[0][1]; for (let i = 1; i < a.length; i++) if (age <= a[i][0]) return a[i - 1][1] + ((a[i][1] - a[i - 1][1]) * (age - a[i - 1][0])) / (a[i][0] - a[i - 1][0]); return a[a.length - 1][1]; };
/** A szövetségi rend csak a szövetségi tisztségek versenyeire hat (a tagállami és helyi kampányokra a tagállamok joga vonatkozik). */
const finance = (us: UsState, k: OfficeKind): Finance => { const v = us.evo.ru.cfin; return v === undefined || !(k === 'H' || k === 'S' || k === 'D' || k === 'P') ? FIN.open : FIN[v as keyof typeof FIN] ?? FIN.open; };
const incK = (us: UsState, k: OfficeKind): number => (INC[k] ?? 0.1) * (INC_A - INC_B * us.env.pid) * finance(us, k).inc;

// ================================================================ a hivatalban lévő
/**
 * Mely mostani képviselőházi hely betöltője a hivatalban lévő a megadott napon választott helyen: elfogadott új beosztásnál azé a régi körzeté, amelynek a népessége a legnagyobb részben ide került
 * (két hivatalban lévő is találkozhat). Más tisztségnél és időközi választáson (`sp`) maga a hely.
 */
export function heldBy(us: UsState, of: OfficeKey, day: number, sp = false): OfficeKey[] {
  if (sp) return [of]; const r = parseOffice(of); if (r.k !== 'H') return [of];
  const plan = planAt(us, day); if (plan === us.geo.cd) return [of];
  const out: OfficeKey[] = [], h = heirs(us, plan, r.st); // a helyek sora tagállam és körzetszám szerint rendezett: a körzetszámok növekvő rendje ugyanaz a sorrend
  for (let d = 1; d <= h.length; d++) if (h[d - 1] === r.i && houseIdx(us, r.st, d) >= 0) out.push(`H:${USPS[r.st]}-${d}`);
  return out;
}
type Plan = ReturnType<typeof planAt>;
/** A verseny körzetbeosztása: időközi választáson a hatályos, különben a szavazás napjára elfogadott. */
const planOf = (us: UsState, day: number, sp: boolean): Plan => (sp ? us.geo.cd : planAt(us, day));
/** Melyik hely rendes választásán számít hivatalban lévőnek a hely betöltője (a `heldBy` fordítottja; '' = a körzete az új beosztásban megszűnt). */
function heirOf(us: UsState, of: OfficeKey, day: number): OfficeKey | '' { const r = parseOffice(of), plan = r.k === 'H' ? planAt(us, day) : us.geo.cd; if (plan === us.geo.cd) return of; const d = heirs(us, plan, r.st)[r.i - 1]; return d ? `H:${USPS[r.st]}-${d}` : ''; }
const isFed = (of: OfficeKey): boolean => of.startsWith('H:') || of.startsWith('S:') || of.startsWith('D:');
/** Szünetel-e a tisztség választása: felfüggesztett szövetségi rétegnél (`us.on` = 0) a szövetségi tisztségek üresek, és a következő törvényes szövetségi választásig nincs róluk verseny. */
const idle = (us: UsState, of: OfficeKey): boolean => us.on !== 1 && isFed(of);
const HEIR = new WeakMap<Plan, { a: Plan; ak?: string; bk?: string; pg: string; m: number[][] }>();
/**
 * A régi körzetek új sorszáma egy tagállamban (az `overlap` – plan.ts – első eleme; 0: nincs); a tömb nem módosítandó. Érvényes, amíg a két beosztás és – szimulált beosztásnál, ahol a lapok népessége
 * ebből számolódik – a megyék növekedési oszlopa (`cty.pg`) változatlan: így a betöltött másolat, amely mindig a mai oszlopból számol, ugyanazt kapja.
 */
function heirs(us: UsState, plan: Plan, st: number): number[] {
  const a = us.geo.cd, pg = plan.base === 0 ? us.cty.pg : ''; let c = HEIR.get(plan); if (!c || c.a !== a || c.ak !== a.of || c.bk !== plan.of || c.pg !== pg) HEIR.set(plan, (c = { a, ak: a.of, bk: plan.of, pg, m: [] })); let m = c.m[st];
  if (!m) { const n = a.n[st] ?? 0; m = c.m[st] = new Array<number>(n).fill(0); for (let d = 1; d <= n; d++) m[d - 1] = overlap(us, a, plan, st, d)[0]?.[0] ?? 0; }
  return m;
}
/**
 * Indul-e a személy a megadott napon tartott választáson egy MÁSIK tisztségért (követett versenyben vagy elnökjelölési küzdelemben). `races` = false: a hívó tudja, hogy a személy egyik követett versenyben sem indul;
 * `nx` = false: azt is (a foglalt személyek teljes készletéből), hogy nem vár hivatalba lépésre.
 */
function elsewhere(us: UsState, pid: Pid, of: OfficeKey, day: number, races = true, nx = true): boolean {
  if (races) for (const r of us.el.races) if (r.stg !== 'done' || Math.abs(r.day - day) < 200) for (const c of r.c) if (!c.inc && c.out === undefined && c.p === pid && r.of !== of) return true;
  for (const n of us.el.nom) if (n.y === yearOf(day) && (n.nom === pid || n.vp === pid || (n.stg !== 'done' && n.nom === undefined && n.c.some((c) => c.p === pid && c.out === undefined)))) return true;
  return nx && awaits(us, pid, of);
}
/** Másik tisztségre megválasztva vagy kinevezve vár-e hivatalba lépésre (a képviselőházi hely új beosztás szerinti száma ugyanaz a tisztség). */
function awaits(us: UsState, pid: Pid, of: OfficeKey): boolean { for (const e of us.nx) if (e.h === pid && e.of !== of && !(e.of.startsWith('H:') && of.startsWith('H:'))) return true; return false; }
/** A kitalált személy egy MÁSIK, le nem zárt követett verseny élő jelöltje, vagy másik tisztségre megválasztva várakozik: ilyenkor új versenybe nem vehető fel (egyszerre egy tisztségért indulhat bárki). */
function taken(us: UsState, pid: Pid, r: UsRace): boolean { for (const q of us.el.races) if (q !== r && q.stg !== 'done') for (const c of q.c) if (c.p === pid && c.out === undefined) return true; return awaits(us, pid, r.of); }
/**
 * Hányszor került a folyamatban (bármely világban) jelölt egy versenybe. Egy megnyitási kör készlete (`Pool.ent`) addig teljes – a `busy` a követett versenyek minden élő jelöltjét és minden hivatalba lépésre várót tartalmaz –,
 * amíg a számláló csak a kör saját felvételeivel nő: ilyenkor aki nincs benne, arra a `taken` keresése nélkül is hamis.
 */
let ENTERED = 0;
/** A két nagy tömb (területen: a két legerősebb párt) várható aránya az egységben, névtelen jelöltekkel. */
const twoWay = (w: World, u: UnitKey, kind: VoteKind = 'mid'): number => baseShare(w, u, usOf(w).env.top, kind)[0];
/** A kormányzói verseny eltérése a tagállam pártállásától (log-esély a `top[0]` javára): az országos átlag felé húz; más tisztségnél 0. */
const localTilt = (w: World, k: OfficeKind, st: number): number => (k === 'G' ? -GOV_LOCAL * relLean(w, st) : 0);
/** A két nagy tömb várható aránya a tisztség versenyében (kormányzónál a helyi eltéréssel). */
function twoFor(w: World, of: OfficeKey, st: number, sp = false): number { return tilted(w, kindOf(of), st, twoWay(w, unitFor(of, sp))); }
const tilted = (w: World, k: OfficeKind, st: number, p: number): number => { const z = localTilt(w, k, st); return z ? expit(logit(p) + z) : p; };
/** A párt várható log-esélye a másik nagy tömbbel szemben az egységben (harmadik pártnál a legerősebb ellenféllel szemben). */
function edge(w: World, u: UnitKey, party: PartyId | ''): number {
  const us = usOf(w), T = us.env.top; if (party === T[0] || party === T[1]) { const m = logit(twoWay(w, u)); return party === T[0] ? m : -m; }
  if (!alive(us, party)) return 0; const b = baseShare(w, u, [T[0], T[1], party]); return clamp(logit(b[2]) - logit(Math.max(b[0], b[1])), -6, 6);
}
/** Újraindul-e a hivatalban lévő (cikluskorlát; valós személynél a zárt eseménylista szabályai; kitalált és lappangó személynél életkor, megítélés, feljebb lépés). `why`: az okok a naplóhoz. */
export function incumbentRuns(w: World, of: OfficeKey, day: number, sp = false): { runs: boolean; why: string[] } { return standing(w, of, day, undefined, false, sp); }
/** Összevont körzetben minden hivatalban lévő maga dönt: a hely akkor nyitott, ha egyikük sem indul; az okok az első indulóé (ha nincs, az első betöltőé). `two`: a két nagy tömb már kiszámolt várható aránya az egységben (ha a hívó ismeri). `busy`: a követett versenyek minden jelöltje (`Pool.all`): aki nincs benne, az nem indul másik versenyben. */
function standing(w: World, of: OfficeKey, day: number, two?: number, brief = false, sp = false, busy?: ReadonlySet<Pid>): { runs: boolean; why: string[] } {
  const L = heldBy(usOf(w), of, day, sp), a = standAt(w, L[0], of, day, two, brief, sp, busy); if (a.runs) return a;
  for (let i = 1; i < L.length; i++) { const b = standAt(w, L[i], of, day, two, brief, sp, busy); if (b.runs) return b; } return a;
}
/** Melyik mostani hely betöltője számít a verseny hivatalban lévőjének, ha csak egy lehet (tömeges eldöntés, összesítés): az első induló, ha egyikük sem indul, az első. */
export function heirAt(w: World, of: OfficeKey, day: number, two?: number): OfficeKey | undefined { const L = heldBy(usOf(w), of, day); return L.length < 2 ? L[0] : L.find((at) => standAt(w, at, of, day, two, true, false).runs) ?? L[0]; }
/** Indul-e az `at` hely betöltője az `of` helyért (összevont körzetben mindegyik hivatalban lévő külön; az `at` a `heldBy` egyik eleme). */
export function runsAt(w: World, at: OfficeKey, of: OfficeKey, day: number): boolean { return standAt(w, at, of, day, undefined, false, false).runs; }
/** Az `at` hely betöltőjének döntése arról, hogy indul-e az `of` helyért. */
function standAt(w: World, at: OfficeKey | undefined, of: OfficeKey, day: number, two: number | undefined, brief: boolean, sp: boolean, busy?: ReadonlySet<Pid>): { runs: boolean; why: string[] } {
  const us = usOf(w); if (at === undefined || !exists(us, at)) return { runs: false, why: ['új hely, 0 hivatalban lévővel'] };
  const h = holder(us, at), k = kindOf(at);
  if (!known(h)) return { runs: false, why: [(h as Holder | null)?.h === UNKNOWN ? 'a hivatalban lévő neve nincs az adatcsomagban: 0 pont előny' : 'a hely 0 betöltővel, üresen várja a választást'] };
  if (officeKind(w, at) !== 'el') return { runs: false, why: ['a tisztség nem választott'] };
  if (k === 'P' || k === 'VP') { if (isReal(h.h)) return { runs: false, why: [WHY.limit] }; }
  const lim = termLimit(w, at), n = lim > 0 || isReal(h.h) ? termsServed(w, at) : 0, y = yearOf(day);
  if (isReal(h.h)) {
    if (!realCanRun(w, h.h, at)) return { runs: false, why: [lim > 0 && n >= lim ? `a cikluskorlát ${lim} ciklus` : documentedLeaver(us, h.h, at) ? `a hivatalban lévő a ${yearOf(us.d0)}. évi kezdőállapot dokumentált adata alapján nem indul újra` : `a hely a ${yearOf(us.d0)}. évi szabályok és a modell szolgálati horizontja alapján nyitott`] };
    const end = termStart(w, at, day); // valós személyről sem esély, sem dokumentálatlan kezdetből számolt ciklusszám nem kerülhet az állapotba (rules.md 3.)
    return realLeaves(w, h.h, at, end) ? { runs: false, why: [`semleges ciklusvégi távozás a ${yearOf(end)}. évben záruló ciklussal`] } : { runs: true, why: [h.since > 0 && n > 0 ? `${n} ciklus után újra indul` : `a ${y}. évi választáson újra indul`] };
  }
  if (lim > 0 && n >= lim) return { runs: false, why: [`a cikluskorlát ${lim} ciklus`] };
  if (gone(us, h.h)) return { runs: false, why: ['a hivatalban lévő 0 eséllyel indul: visszavonult a közélettől'] };
  if (isFict(h.h) && (busy && !busy.has(h.h) ? elsewhere(us, h.h, at, day, false, false) : elsewhere(us, h.h, at, day, !leftNow(w, us) || isLeft(us, LEFT.get(us)!.s, at)))) return { runs: false, why: ['a hivatalban lévő magasabb tisztségért indul (1 másik verseny)'] };
  const p = person(us, h.h); if (p?.me) return { runs: true, why: ['a játékos 1 újabb ciklusért indul'] };
  const age = y - birthOf(us, h.h), ten = h.since > 0 ? Math.max(0, y - yearOf(h.since)) : 0, u = rngFor(us, 'runs', `${at}|${h.h}`, y).f(), ap = p?.ap ?? 50, sc = p?.sc ?? 0;
  // a várható vereség kis tag: tömeges döntésnél a területi számítás csak akkor kell, ha a sorsolt szám a két szélső esély közé esik
  if (brief) { if (u >= quit(k, age, ten, ap, sc, 1)) return RUNS; if (u < quit(k, age, ten, ap, sc, 0)) return STAYS; }
  const m = two !== undefined && us.env.top.includes(h.p) ? (h.p === us.env.top[0] ? 1 : -1) * logit(two) : edge(w, unitFor(of, sp), h.p === NONPART ? '' : h.p), risk = clamp01((0.05 - (m + incK(us, k))) / 0.35), x = quit(k, age, ten, ap, sc, risk);
  if (brief) return u >= x ? RUNS : STAYS;
  const why = [`életkora ${age} év, ${ten} éve tölti be a tisztséget`, `a nem indulás esélye ${pct(x)} volt`]; if (risk > 0.05) why.push(`a várható különbsége ${pp(2 * expit(m) - 1)}`); if (p?.sc) why.push(`botrányának súlya ${num(p.sc, 2)}`);
  return { runs: u >= x, why };
}
const RUNS = { runs: true, why: [] as string[] }, STAYS = { runs: false, why: [] as string[] };
function quit(k: OfficeKind, age: number, ten: number, ap: number, sc: number, risk: number): number {
  return Math.min(RET_MAX, (RET_K[k] ?? 1) * ageRisk(age) + RET_TEN * clamp(ten - 12, 0, 20) + RET_SC * sc + RET_AP * Math.max(0, 45 - ap) + RET_RISK * risk);
}

// ================================================================ a jelöltek forrásai
/** Egy megnyitási kör közös, csak olvasott segédadatai (nem az állapot része): foglalt személyek, a tartalék tagállamonként, előválasztói összetételek. */
interface Pool { busy: Set<Pid>; /** a `busy` minden követett verseny minden jelöltjét tartalmazza (nincs lezárt verseny a listában) */ all?: true; bench?: Map<PartyId | '', (UsPerson[] | undefined)[]>; mix: Map<string, number[]>; hold: Map<string, Held>; /** a tagállami egységek mezőnye (`contenders`) e körben, a `us.vv` értékével; csak olvasható */ con?: { vv: number; m: Map<number, Field> }; /** a kör közös, csak olvasható értékei: versenyszabályok (`rulesIn`) és a tagállamok várható aránya (`twoIn`); a kör közben a szabályok, a környezet és a pártok nem változnak */ rr?: Map<string, RaceRules>; two?: number[]; /** az `ENTERED` értéke, amelynél a `busy` teljes */ ent: number }
/** Egy párt betöltői a tagállam egy lépcsőfokán, és helyenként a körzetük vagy megyéjük (az első területi súlyozáskor kiolvasva). */
interface Held { a: HolderList; at?: Int32Array }
/** A tisztség nélküli kitalált személyek tagállam és párt szerint (csak akkor épül fel, ha kell). */
function benchOf(us: UsState, P: Pool, st: number, party: PartyId | ''): UsPerson[] | undefined {
  let bench = P.bench;
  if (!bench) {
    P.bench = bench = new Map(); for (const p of persons(us)) { if (p.of !== undefined || p.me || p.dead !== undefined || p.out !== undefined) continue; let m = bench.get(p.p); if (!m) bench.set(p.p, (m = [])); const a = m[p.st]; if (a) a.push(p); else m[p.st] = [p]; }
  }
  return bench.get(party)?.[st];
}
function pool(us: UsState): Pool {
  const busy = new Set<Pid>();
  for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (c.out === undefined) busy.add(c.p);
  for (const n of us.el.nom) if (n.stg !== 'done') { for (const c of n.c) if (c.out === undefined) busy.add(c.p); if (n.nom) busy.add(n.nom); if (n.vp) busy.add(n.vp); }
  if (us.el.ec && us.el.ec.stg !== 'done') for (const t of us.el.ec.tk) { busy.add(t.p); busy.add(t.vp); }
  for (const e of us.nx) busy.add(e.h);
  for (const p of us.par) for (const c of p.cur) if (c.head && person(us, c.head)?.of === undefined) busy.add(c.head); // az áramlatok vezető alakjai az elnökjelölési küzdelemre várnak
  return { busy, mix: new Map(), hold: new Map(), ent: ENTERED };
}
/** Pótlás egy folyamatban lévő versenybe: aki ott már szerepelt (visszalépett, kiesett), nem hozható vissza. */
function poolOf(us: UsState, r: UsRace): Pool { const P = pool(us); for (const c of r.c) P.busy.add(c.p); return P; }
/** A tagállami törvényhozás helyeinek körzete és a körzetek fő megyéje, valamint megoszlása a kongresszusi körzetek között (csak az adatcsomagból és a beosztásból számolt). */
const SEAT_DIST = new Map<string, Int32Array>();
/** Helyenként a körzet sorszáma a közös körzetsorrendben (−1: az egész tagállam vagy megyei körzet). */
function seatDist(st: number, k: 'U' | 'L'): Int32Array { const id = st + k; let o = SEAT_DIST.get(id); if (!o) { const row = stateChamberRow(st, k); SEAT_DIST.set(id, (o = row < 0 ? new Int32Array(0) : Int32Array.from(legSeats(row), (s) => s.district))); } return o; }
const HOME = new Map<string, Int32Array>();
/** A tagállam felső- vagy alsóházi körzeteinek legnépesebb megyéje. */
function homes(st: number, k: 'U' | 'L'): Int32Array {
  const id = st + k; let o = HOME.get(id); if (o) return o;
  const lv = k === 'U' ? 'sldu' : 'sldl', [a, b] = unitRange(lv, st), F = faceCols(); o = new Int32Array(Math.max(0, b - a)).fill(-1);
  for (let d = a; d < b; d++) { const by = new Map<number, number>(); for (const f of facesOf(k === 'U' ? 'su' : 'sl', d)) by.set(F.cty[f], (by.get(F.cty[f]) ?? 0) + F.pop20[f]); let top = -1; for (const [c, v] of by) if (top < 0 || v > by.get(top)! || (v === by.get(top)! && c < top)) top = c; o[d - a] = top; }
  HOME.set(id, o); return o;
}
const INSIDE = new WeakMap<Plan, { of?: string; m: Map<string, Float32Array> }>();
/** A megyék (`c`) vagy a törvényhozási körzetek (`U`, `L`) népességének a kongresszusi körzetbe eső aránya. */
function inside(us: UsState, plan: Plan, st: number, d: number, k: 'c' | 'U' | 'L'): Float32Array {
  let c = INSIDE.get(plan); if (!c || c.of !== plan.of) INSIDE.set(plan, (c = { of: plan.of, m: new Map() }));
  const id = `${st}/${d}/${k}`, hit = c.m.get(id); if (hit) return hit;
  const F = faceCols(), col = k === 'c' ? F.cty : k === 'U' ? F.su : F.sl, [a, b] = unitRange(k === 'c' ? 'cty' : k === 'U' ? 'sldu' : 'sldl', st), inn = new Float32Array(b - a), all = new Float32Array(b - a), M = faceMap(us, plan, st), fs = facesOf('st', st);
  for (let i = 0; i < fs.length; i++) { const j = col[fs[i]] - a; if (j < 0 || j >= inn.length) continue; const p = F.pop20[fs[i]], q = M.d1.length ? (M.d1[i] === d ? 1 - M.f2[i] : M.d2[i] === d ? M.f2[i] : 0) : 1; all[j] += p; inn[j] += p * q; }
  for (let j = 0; j < inn.length; j++) inn[j] = all[j] > 0 ? inn[j] / all[j] : 0; c.m.set(id, inn); return inn;
}
/** A hely (vagy személy) megyéje: helyi tisztségnél a megye, törvényhozási helynél a körzet fő megyéje; −1: nem ismert. */
function countyOf(of: OfficeKey): number {
  const r = parseOffice(of); if (r.k === 'M' || r.k === 'CC') return placeCol('cty')[r.i] ?? -1; if (r.k === 'CE' || r.k === 'SH' || r.k === 'DA' || r.k === 'CB') return r.i;
  if (r.k === 'SU' || r.k === 'SL') { const k = r.k === 'SU' ? 'U' : 'L', d = seatDist(r.st, k)[r.i] ?? -1, a = unitRange(k === 'U' ? 'sldu' : 'sldl', r.st)[0]; return d >= 0 ? homes(r.st, k)[d - a] ?? -1 : -1; }
  return -1;
}
/** Mekkora részben esik a hely (vagy a megye) a megpályázott tisztség területére: 0…1. */
function within(us: UsState, target: ReturnType<typeof parseOffice>, plan: Plan, of: OfficeKey | null, cty: number): number {
  if (target.k === 'M') return cty === placeCol('cty')[target.i] ? 1 : 0;
  if (target.k !== 'H') return 1;
  const c0 = unitRange('cty', target.st)[0];
  if (of) { const r = parseOffice(of); if (r.k === 'SU' || r.k === 'SL') { const k = r.k === 'SU' ? 'U' : 'L', d = seatDist(r.st, k)[r.i] ?? -1; if (d >= 0) return inside(us, plan, target.st, target.i, k)[d - unitRange(k === 'U' ? 'sldu' : 'sldl', target.st)[0]] ?? 0; } }
  return cty >= 0 ? inside(us, plan, target.st, target.i, 'c')[cty - c0] ?? 0 : 0.3;
}
/** Az azonos fajtájú, egy tagállamba eső helyek halmozott súlya: mekkora részük esik a megpályázott tisztség területére (ugyanaz, mint a `within`, a teljes listára egy menetben). */
function overlaps(us: UsState, t: ReturnType<typeof parseOffice>, pl: Plan, k: OfficeKind, L: Held): Float64Array {
  const a = L.a, W = new Float64Array(a.n), leg = k === 'SU' || k === 'SL' ? (k === 'SU' ? 'U' : 'L') : null, st = t.k === 'H' ? t.st : stOfOffice('M:' + t.i), pc = placeCol('cty'), H = t.k === 'H', plan = H ? pl : null, home = H ? -1 : pc[t.i];
  const D = leg ? seatDist(st, leg) : null, d0 = leg ? unitRange(leg === 'U' ? 'sldu' : 'sldl', st)[0] : 0, at = (L.at ??= places(a, D, pc)), inn = plan ? inside(us, plan, st, t.i, leg ?? 'c') : null, c0 = unitRange('cty', st)[0], HM = leg && !H ? homes(st, leg) : null; let s = 0;
  for (let i = 0; i < a.n; i++) {
    const d = at[i]; let v = 0;
    if (D) v = d < 0 ? 0 : inn ? inn[d - d0] ?? 0 : HM![d - d0] === home ? 1 : 0; else v = inn ? inn[d - c0] ?? 0 : d === home ? 1 : 0;
    W[i] = s += v;
  }
  return W;
}
/** A helyek körzete (`D`: a kamara helyeinek körzete, −1: nincs) vagy megyéje. */
function places(a: HolderList, D: Int32Array | null, pc: ArrayLike<number>): Int32Array {
  const o = new Int32Array(a.n), I = a.own ?? a.ix, pl = a.k === 'M' || a.k === 'CC';
  for (let i = 0; i < a.n; i++) { const q = a.full ? parseOffice(a.full[i]).i : I[i]; o[i] = D ? D[q] ?? -1 : pl ? pc[q] : q; } return o;
}
/** Lakóhely (megye) sorsolása a terület népessége szerint. */
function drawHome(us: UsState, target: ReturnType<typeof parseOffice>, st: number, plan: Plan, u: number): number {
  if (target.k === 'M') return placeCol('cty')[target.i];
  const [a, b] = unitRange('cty', st), pop = countyPop2025(), q = target.k === 'H' ? inside(us, plan, st, target.i, 'c') : null; let t = 0; const wt = (c: number): number => Math.max(0, pop[c] || 0) * (q ? q[c - a] : 1);
  for (let c = a; c < b; c++) t += wt(c); if (!(t > 0)) return -1; let r = u * t; for (let c = a; c < b; c++) if ((r -= wt(c)) < 0) return c; return b - 1;
}
/** Az áramlat: a körzet előválasztóinak és a tagállami szervezetnek az összetételéből sorsolva. */
function mixAt(w: World, P: Pool, u: UnitKey, party: PartyId): number[] { const k = u + '|' + party; let m = P.mix.get(k); if (!m) P.mix.set(k, (m = primaryMix(w, u, party))); return m; }

/** A tisztség utolsó rendes választásának napja a megadott napig (azt is beleértve) a hatályos szabályok szerint; ha ilyen nem adódik, maga a megadott nap. */
function electedBy(w: World, of: OfficeKey, by: number): number { let e = 0; for (let d = nextRegular(w, of, by - 2557); d > 0 && d <= by; d = nextRegular(w, of, d)) e = d; return e || by; } // 2557 nap: hét év, a leghosszabb választott megbízatásnál hosszabb
/**
 * Jelöltek megjelenése egy párt színeiben: a pályalépcső alsóbb fokainak betöltői a területről (a lappangók tárolttá válnak), ha nincs elég, új kitalált személyek.
 * Valós személyt soha nem ad vissza. A megjelenők száma és ereje a hely megnyerhetőségétől, nyitottságától és a párt tagállami szervezetétől függ.
 */
export function emerge(w: World, of: OfficeKey, party: PartyId | '', n: number, day: number): Pid[] { return bring(w, of, party, n, day, day === w.day ? dayPool(w, usOf(w)) : pool(usOf(w)), ''); }
/**
 * `lure`: a párt győzelmi esélye a versenyben (0…1; 0,5 semleges): jó kilátásnál a magasabb fokok betöltői gyakrabban vállalják az indulást, kilátástalan helyen többnyire kívülről érkezik a jelölt.
 * `sp`: időközi választás a hatályos beosztás körzetében. A közéleten kívülről csak akkor jön jelölt, ha a sorsolás őt adta, vagy ha egyik fokon sincs elérhető betöltő: a sikertelen fok kiesik, és a többi közül új húzás következik.
 */
function bring(w: World, of: OfficeKey, party: PartyId | '', n: number, day: number, P: Pool, tag: string, o: { lure?: number; sp?: boolean } = {}): Pid[] {
  const lure = clamp01(o.lure ?? 0.5), sp = o.sp === true, us = usOf(w), plan = planOf(us, day, sp), t = parseOffice(of), st = stOfOffice(of), out: Pid[] = [], y = yearOf(day), r = rngFor(us, 'field', `${of}|${party}|${tag}`, day), lo = minAge(t.k), me = RUNG[t.k], src = (FROM[t.k] ?? FROM_ST).map(([k, x]): [string, number] => [k, x * (k === '*' ? 1 : k === '-' ? 1 + LURE * (0.5 - lure) : RUNG[k as OfficeKind] >= me - 1 ? 1 + LURE * (lure - 0.5) : 1)]);
  if (party !== '' && !alive(us, party)) throw new Error('nem élő párt jelöltje: ' + party);
  const fits = (pid: Pid): boolean => { const b = birthOf(us, pid); return b > 0 && y - b >= lo && y - b <= MAX_AGE; };
  const list = (k: string): Held => { const id = `${st}|${k}|${party}`; let a = P.hold.get(id); if (!a) P.hold.set(id, (a = { a: holdersOf(us, st, k, party) })); return a; }, wts = new Map<string, Float64Array>(); // `wts`: a fokok területi súlya e hívás idejére
  const cur = (own?: string): string | undefined => { if (party === '') return undefined; if (own && own !== '.' && currentNow(us, party, own)) return own; return drawCurrent(us, st, party, r.f(), t.k === 'H' ? mixAt(w, P, unitFor(of, sp), party) : undefined) || undefined; }; // egész tagállamra szóló tisztségnél a szervezet összetétele maga a tagállami előválasztóké
  /** Egy betöltő kiválasztása a megadott fokról; '' ha nincs megfelelő. */
  const fromSeat = (k: string): Pid => {
    if (party === '') return ''; const L = list(k), a = L.a, N = a.n; if (!N) return '';
    // a képviselőházi körzetbe és a városba eső helyek a terület népességének aránya szerint; egész tagállamra szóló tisztségnél minden hely egyenlő eséllyel
    let W: Float64Array | null = null; if (t.k === 'H' || t.k === 'M') { W = wts.get(k) ?? null; if (!W) wts.set(k, (W = overlaps(us, t, plan, k as OfficeKind, L))); if (!(W[N - 1] > 0)) return ''; }
    for (let i = 0; i < 6; i++) {
      const u = r.f(); let j = Math.floor(u * N); if (W) { let lo = 0, hi = N - 1; const x = u * W[hi]; while (lo < hi) { const m = (lo + hi) >> 1; if (W[m] > x) hi = m; else lo = m + 1; } j = lo; }
      const s = holderKey(a, j); if (s === of) continue; const c = countyOf(s);
      if (day === w.day && RUNG[k as OfficeKind] >= 3) { const e = nextRegular(w, s, day - FRESH); if (e > 0 && e <= day) continue; } // azonnali betöltésnél (kinevezés, a szavazás napján kiválasztott utód) az idén megválasztott vagy ma választó hely betöltője nem jöhet szóba
      const h = holder(us, s); if (!known(h) || isReal(h.h) || P.busy.has(h.h) || !fits(h.h)) continue;
      if (isFict(h.h)) { const p = person(us, h.h)!; if (p.me || p.dead !== undefined || p.out !== undefined || p.p !== party || r.f() > (0.15 + 0.7 * traits(p)[0]) * (1 + LURE * (lure - 0.5)) * (1 + (lure - 0.5) * p.q)) continue; return h.h; }
      const q = parseOffice(s), ch = q.k === 'SU' || q.k === 'SL' ? chamber(us, st, q.k === 'SU' ? 'U' : 'L')?.c[q.i] : undefined, before = us.ppl.n, p = promote(w, h.h, { st, party, ...(c >= 0 ? { home: c } : {}), ...cuOf(cur(ch)) });
      if (P.busy.has(p.id) || p.dead !== undefined || p.out !== undefined || p.p !== party || (p.of !== undefined && p.of !== s)) continue; // aki a tömörített helyéről már magasabb tisztségbe lépett, nem érkezhet onnan még egyszer
      if (us.ppl.n > before) station(w, p.id, 'E', s, undefined, electedBy(w, s, h.since)); // a megválasztás napja soha nem későbbi a hivatalba lépésnél
      return p.id;
    }
    return '';
  };
  const fromBench = (): Pid => {
    const a = benchOf(us, P, st, party); if (!a?.length) return '';
    for (let i = 0; i < 6; i++) { const p = a[Math.floor(r.f() * a.length)], u = r.f(); if (P.busy.has(p.id) || !us.ppl.a[p.id] || p.of !== undefined || !fits(p.id) || (p.sc ?? 0) > 0.4 || u >= within(us, t, plan, null, p.home ?? -1)) continue; let top = -1; for (const s of p.car) if ('ERAS'.includes(s[1])) top = Math.max(top, RUNG[kindOf(s[2])] ?? -1); if (top > me || (top < me - 3 && me > 2)) continue; return p.id; }
    return '';
  };
  for (let j = 0; j < n; j++) {
    let pid: Pid = '', k = pickW(src, r.f()); const rest = src.filter((x) => x[0] !== '-');
    // független jelöltnek nincs alsóbb foka; másutt a kiürült fok kiesik, és a megmaradók súlya szerint új húzás következik
    if (k !== '-') while (!pid) { pid = k === '*' ? fromBench() : fromSeat(k); if (pid) break; const i = rest.findIndex((x) => x[0] === k); rest.splice(i, 1); if (!rest.length) break; k = pickW(rest, r.f()); }
    if (!pid) {
      const home = drawHome(us, t, st, plan, r.f()), c = cur(), key = `${of}@${day}/${party || 'fgtl'}/${tag}${j}`, p = create(w, { st, party, key, ...(home >= 0 ? { home } : {}), ...cuOf(c) });
      if (!p) continue; const b = y - p.b; pid = p.id; if (b < lo) continue; if (party === '') { const g = caucusWith(us, '', ownPos(p)); if (g) setParty(w, pid, '', [], g, 1); } // a független jelölt a hozzá közelebbi frakcióhoz csatlakozna
    } else if (person(us, pid)!.out !== undefined) comeback(w, pid);
    touch(w, pid); P.busy.add(pid); out.push(pid); // az aznap érintett személyt a tár ritkítása nem törli, mielőtt a hívó bejegyzi
  }
  return out;
}
const cuOf = (cu: string | undefined): { cu?: string } => (cu ? { cu } : {});

const minAge = (k: OfficeKind): number => MIN_AGE[k] ?? ADULT;
/** A lakóhely (megye) megfelel-e a tisztségnek; az adatcsomag városonként és iskolakörzetenként egy (a fő) megyét ismer. Törvényhozási helynél a körzetnek kell a megyébe érnie. */
function residesIn(t: ReturnType<typeof parseOffice>, home: number): boolean {
  switch (t.k) {
    case 'M': case 'CC': return placeCol('cty')[t.i] === home; case 'SB': return schoolCol('cty')[t.i] === home; case 'CE': case 'SH': case 'DA': case 'CB': return t.i === home;
    case 'SU': case 'SL': { const d = seatDist(t.st, t.k === 'SU' ? 'U' : 'L')[t.i] ?? -1; if (d < 0) return true; const c = faceCols().cty; for (const f of facesOf(t.k === 'SU' ? 'su' : 'sl', d)) if (c[f] === home) return true; return false; }
    default: return true;
  }
}
/**
 * Indulhat-e a személy a tisztségért a megadott napon tartott választáson: a törvényes legkisebb életkor (ahol nincs külön korhatár: `ADULT`) a választás évében, élő és a közéletből nem vonult vissza, másik versenyben (elnökjelölési
 * küzdelemben sem) nem indul, és nem vár másik tisztségbe lépésre; lakóhelye a tisztség tagállamában van, helyi és törvényhozási tisztségnél a megyéje is illeszkedik (ha ismert). A szövetségi képviselőnek és szenátornak a
 * tagállamban kell laknia (alkotmány), a többi feltétel modellfeltevés: a szabálytábla lakóhelyi cellát nem tartalmaz. A pártot és a cikluskorlátot nem vizsgálja. Valós személy csak a betöltött tisztségéért (people.ts: realCanRun);
 * lappangó vagy ismeretlen személyre, nem választott tisztségre és az alelnökségre (önállóan nem lehet indulni) hamis.
 */
export function mayRun(w: World, pid: Pid, of: OfficeKey, day: number): boolean {
  const us = usOf(w), t = parseOffice(of); if (t.k === 'VP' || officeKind(w, of) !== 'el') return false; if (isReal(pid)) return realCanRun(w, pid, of);
  const p = isFict(pid) ? person(us, pid) : undefined; if (!p || p.dead !== undefined || p.out !== undefined || yearOf(day) - p.b < minAge(t.k)) return false;
  if ((t.k === 'CB' || t.k === 'CC' || t.k === 'SB') && !((t.seat ?? -1) < bodySeats(t.k, t.i).n)) return false;
  if (t.k !== 'P' && (p.st !== stOfOffice(of) || (p.home !== undefined && !residesIn(t, p.home)))) return false;
  for (const r of us.el.races) if (r.of !== of && r.stg !== 'done' && runsIn(r, pid)) return false;
  if (t.k !== 'P') { for (const n of us.el.nom) if (n.stg !== 'done' && (n.nom === pid || n.vp === pid || n.c.some((c) => c.p === pid && c.out === undefined))) return false; if (us.el.ec && us.el.ec.stg !== 'done' && us.el.ec.tk.some((x) => x.p === pid || x.vp === pid)) return false; }
  return !awaits(us, pid, of);
}
/** Jelölt felvétele a versenybe (a játékos indulása is ezen megy át). */
export function enter(w: World, r: UsRace, pid: Pid, party: PartyId | '', o: { cu?: string; q?: number; m?: number; fu?: PartyId[] } = {}): UsCand { return admit(w, r, pid, party, o, false); }
/** Az `enter` egy megnyitási kör jelöltjére, akit a hívó a `P` készletébe is felvesz. `fresh`: eddig nem szerepelt a készletben (a `bring` csak ilyet ad vissza): ha a készlet teljes, a más versenyben indulás keresése elmarad. */
function enterNew(w: World, r: UsRace, pid: Pid, party: PartyId | '', P: Pool, fresh = true): void { const whole = P.ent === ENTERED; admit(w, r, pid, party, {}, whole && fresh); if (whole) P.ent = ENTERED; }
/** `free`: a hívó már tudja, hogy a személy nem indul másutt, és nem vár hivatalba lépésre. */
function admit(w: World, r: UsRace, pid: Pid, party: PartyId | '', o: { cu?: string; q?: number; m?: number; fu?: PartyId[] }, free: boolean): UsCand {
  const us = usOf(w), real = isReal(pid);
  if (r.stg === 'done' || r.stg === 'run' || r.stg === 'rec') throw new Error('a verseny lezárult, jelölt nem vehető fel: ' + r.id);
  if (r.c.some((c) => c.p === pid)) throw new Error('a személy már jelölt ebben a versenyben: ' + r.id);
  if (isLatent(pid) || (!real && !isFict(pid))) throw new Error('követett versenyben csak tárolt vagy valós személy indulhat: ' + r.id);
  const mine = heldBy(us, r.of, r.day, r.sp === 1).find((x) => holds(us, pid, x));
  if (real) {
    if (kindOf(r.of) === 'P' || kindOf(r.of) === 'VP' || mine === undefined || !realCanRun(w, pid, mine)) throw new Error(`valós személy: csak a betöltött tisztségének újabb ciklusáért indulhat (${r.of})`);
    if (party !== holder(us, mine)!.p) throw new Error(`valós személy: a pártja nem változhat (${r.of})`);
    if (o.q || o.cu !== undefined || o.fu !== undefined || o.m !== undefined) throw new Error(`valós személy: nem kaphat szimulált jelölti jellemzőt (${r.of})`);
  } else {
    const p = person(us, pid); if (!p || p.dead !== undefined || p.out !== undefined) throw new Error('a személy nem indulhat: ' + pid);
    if (party !== '' && !alive(us, party)) throw new Error('nem élő párt jelöltje: ' + party);
    if (p.p !== party) throw new Error(`a jelölt pártja (${p.p || 'független'}) nem egyezik az indulásáéval (${party || 'független'})`);
    // a hivatalban lévő a korhatárt a megválasztásakor már teljesítette (a szabály közben nem változik)
    if (mine === undefined && yearOf(r.day) - p.b < minAge(kindOf(r.of))) throw new Error(`a személy a törvényes korhatár alatt van: ${pid} (${yearOf(r.day) - p.b} éves, a korhatár ${minAge(kindOf(r.of))}; ${r.id})`);
    if (!free && taken(us, pid, r)) throw new Error(`a személy már másik versenyben indul, vagy másik tisztségre megválasztva vár: ${pid} (${r.id})`);
  }
  const p = real ? undefined : person(us, pid)!, q = real ? 0 : r4(clamp(o.q ?? p!.q, -1, 1)), inc = mine !== undefined;
  const c: UsCand = { p: pid, pa: party, q, m: 0 }; if (inc) c.inc = 1;
  const cu = real ? undefined : o.cu ?? p!.cu; if (cu && party !== '' && currentNow(us, party, cu)) c.cu = cu;
  if (o.fu?.length && raceRules(w, r.of).fusion) c.fu = o.fu.slice();
  // szerkezeti pénz: hivatalban lét, a párt tagállami szervezete, a verseny szorossága; kitalált jelöltnél az erő is (log-skála, modellfeltevés)
  c.m = o.m !== undefined ? r4(o.m) : r4(0.7 * (inc ? 1 : 0) + 0.6 * (party ? orgOf(us, r.st, party) : 0) + 0.4 * clamp01(1 - Math.abs(r.exp ?? 0.2) / 0.3) + M_Q * q + (p?.wc ? M_WC * Math.min(M_CAP, p.wc) : 0));
  r.c.push(c); ENTERED++; if (p?.me) r.me = 1; return c;
}
/** A jelölti erő és a magával hozott kampánykassza súlya a jelölt pénzében (log-skála; a kassza legfeljebb `M_CAP` értékig számít). Modellfeltevés, dokumentált mérce nincs. */
const M_Q = 0.6, M_WC = 0.2, M_CAP = 2;
/**
 * A kampánymunka élő hatása egy már nevezett kitalált jelöltre: a személy erejének és kasszájának változása a versenyben ugyanazokkal a súlyokkal érvényesül, mint a nevezéskor (`admit`), ezért a hatás ugyanúgy korlátos,
 * mint a személyé. `q`: az erő változása; `wc`: a [korábbi, mostani] kampánykassza. Lezárt, újraszámlálás alatt álló versenyben és kiesett jelöltnél nincs hatása.
 */
export function campaignWork(r: UsRace, pid: Pid, d: { q?: number; wc?: readonly [number, number] }): void {
  if (!isFict(pid)) throw new Error('kampánymunka csak kitalált jelöltnél számolható: ' + r.id); const c = r.c.find((x) => x.p === pid); if (!c || c.out !== undefined || r.stg === 'done' || r.stg === 'rec') return;
  const q = r4(clamp(c.q + (d.q ?? 0), -1, 1)), cash = d.wc ? Math.min(M_CAP, d.wc[1]) - Math.min(M_CAP, d.wc[0]) : 0; c.m = r4(c.m + M_Q * (q - c.q) + M_WC * cash); c.q = q;
}
/** Visszalépés (csak kitalált jelölt). Ha a mezőnyben (jelölés után: a jelöltek között) más nem maradt, a pártja, ennek híján a két nagy tömb egyike a rendes jelöltforrásból állít mást: jelölt nélküli verseny nem jöhet létre. */
export function withdraw(w: World, r: UsRace, pid: Pid, why: string[]): void {
  if (isReal(pid)) throw new Error('valós személy jelöltsége csak eredménnyel érhet véget: ' + r.id);
  const c = r.c.find((x) => x.p === pid); if (!c || c.out !== undefined || r.stg === 'done') return;
  c.out = w.day; const won = c.w === 1; delete c.w; if (c.inc) r.open = 1;
  const us = usOf(w); if (RUNG[kindOf(r.of)] >= 5 && person(us, pid)) usLog(w, { k: 'elect.race', lv: r.lv, ...logU(r), t: '{p0} visszalépett a jelöltségtől: {o0}.', why: why.length ? why : ['a verseny állása nem hagyott esélyt'], a: [pid], o: [r.of], p: [c.pa], wt: 0.2 });
  if (won && r.stg === 'gen') replace(w, r, c);
  for (const id of [c.pa, ...us.env.top]) { if ((r.stg !== 'field' && r.stg !== 'gen') || r.c.some((x) => x.out === undefined && (r.stg === 'field' || x.w === 1))) break; replace(w, r, id === c.pa ? c : { p: c.p, pa: id, q: 0, m: 0 }); }
}
/** A kiesett jelölt helyére a pártja a területi szervezet döntésével mást állít (jelöltállítás közben csak akkor, ha más jelöltje nem maradt: késői induló). */
function replace(w: World, r: UsRace, old: UsCand): UsCand | null {
  const us = usOf(w), early = r.stg === 'field'; if (r.c.some((c) => c.pa === old.pa && (early || c.w === 1) && c.out === undefined) || (old.pa !== '' && !alive(us, old.pa))) return null;
  const pid = bring(w, r.of, old.pa, 1, r.day, poolOf(us, r), 'csere' + r.c.length, { sp: r.sp === 1 })[0]; if (!pid) return null;
  const stg = r.stg; r.stg = 'field'; const c = enter(w, r, pid, old.pa); r.stg = stg; if (early) return c; c.w = 1; if (old.pr !== undefined) c.pr = old.pr; if (old.g !== undefined) c.g = old.g; return c;
}
const logU = (r: UsRace): { u?: string } => { return r.lv === 'L' ? { u: r.u } : r.st >= 0 ? { u: USPS[r.st] } : {}; };

// ================================================================ megnyitás, részletezettség
/** Egy versenynek jelölt tisztség: elsőbbségi osztály (kisebb = fontosabb) és a várható különbség abszolút értéke; `null`: tömegesen dől el. */
interface Want { of: OfficeKey; day: number; cls: number; m: number; two?: number; /** a `two` a `twoFor` értéke (nem a térképréteg becslése): a megnyitás újraszámolás nélkül használhatja */ ex?: boolean; runs: boolean; why: string[]; ch: boolean }
/** Kihívó megjelenésének esélye a hivatalban lévővel szemben a saját pártjában. Valós hivatalban lévőnél csak a tisztségfajtára közös alapesély (személyes jellemző soha). */
function challenge(us: UsState, st: number, h: Holder): number {
  if (isReal(h.h) || !isFict(h.h)) return CH0; const p = person(us, h.h)!, party = us.par.find((x) => x.id === h.p); let x = CH0 + CH_SC * (p.sc ?? 0) + CH_AP * Math.max(0, 48 - (p.ap ?? 50));
  if (party && p.cu) { const mix = stateMix(us, st, party.id), i = party.cur.findIndex((c) => c.id === p.cu), rest = party.cur.filter((c, j) => j !== i && c.end === undefined); if (i >= 0) x += CH_CUR * clamp01(1 - 2 * (mix[i] ?? 0)); for (const c of rest) x += CH_MOM * Math.max(0, c.mom) * (mix[party.cur.indexOf(c)] ?? 0); }
  return Math.min(0.6, x);
}
/** A tisztség választási rendszere egy megnyitási körben: a polgármester kivételével fajtánként és tagállamonként közös (rules.ts: raceRules a kulcsból csak ezeket olvassa). Csak olvasható. */
function rulesIn(w: World, P: Pool | undefined, of: OfficeKey, k: OfficeKind, st: number): RaceRules { if (!P || k === 'M') return raceRules(w, of); const m = (P.rr ??= new Map()), id = k + st; let o = m.get(id); if (!o) m.set(id, (o = raceRules(w, of))); return o; }
/** A `twoFor` egy megnyitási körben: az egész tagállamra szóló tisztségek közös alapértéken osztoznak. */
function twoIn(w: World, P: Pool | undefined, of: OfficeKey, k: OfficeKind, st: number, sp: boolean): number { if (!P || k === 'H' || k === 'M') return twoFor(w, of, st, sp); return tilted(w, k, st, ((P.two ??= [])[st] ??= twoWay(w, 'st:' + st))); }
function want(w: World, of: OfficeKey, day: number, force = false, cd?: number, sp = false, P?: Pool): Want | null {
  const us = usOf(w), k = kindOf(of); if (!TRACKED.has(k)) return null; if (!force && k === 'M' && !topCities().has(parseOffice(of).i)) return null;
  const busy = P?.all ? P.busy : undefined, two = cd ?? twoIn(w, P, of, k, stOfOffice(of), sp), at = heldBy(us, of, day, sp), S = at.map((x) => standAt(w, x, of, day, two, false, sp, busy)), lead = Math.max(0, S.findIndex((x) => x.runs)), run = S[lead] ?? standAt(w, undefined, of, day, two, false, sp, busy), h = at.length && exists(us, at[lead]) ? holder(us, at[lead]) : null, st = stOfOffice(of), me = at.some((x) => { const q = exists(us, x) ? holder(us, x) : null; return known(q) && !!person(us, q.h)?.me; });
  let m = logit(two); const T = us.env.top; at.forEach((x, i) => { if (S[i].runs) { const p = holder(us, x)!.p; m += p === T[0] ? incK(us, k) : p === T[1] ? -incK(us, k) : 0; } });
  const exp = Math.abs(2 * expit(m) - 1), rr = k === 'H' || (run.runs && known(h)) ? rulesIn(w, P, of, k, st) : null, ch = run.runs && known(h) && rr!.partisan && rngFor(us, 'kihiv', of, yearOf(day)).f() < challenge(us, st, h);
  const base = { of, day, m: exp, two, ex: cd === undefined, runs: run.runs, why: run.why, ch };
  if (me) return { ...base, cls: 0 };
  if (k === 'H' && !force && rr!.gen === 'pr') return null; // arányos listánál a hely a csoport közös eredményéből következik
  if (k === 'S') return { ...base, cls: 1 }; if (k === 'G') return { ...base, cls: 2 };
  if (S.filter((x) => x.runs).length > 1) return { ...base, cls: 2 }; // két hivatalban lévő találkozása mindig követett verseny: a tömeges eldöntés helyenként egyetlen hivatalban lévővel számol
  if (k === 'H' || k === 'D') return !run.runs || ch || exp < CLOSE || at.length > 1 ? { ...base, cls: 3 } : null;
  if (k === 'M') return { ...base, cls: 5 };
  return !run.runs || ch || exp < CLOSE ? { ...base, cls: 4 } : null;
}
let CITY: Set<number> | null = null;
/** A legnépesebb városok (saját népesség szerint; a főváros vezetője a `G:DC` tisztség). */
function topCities(): Set<number> {
  if (CITY) return CITY; const p = placeOwnPop(), st = placeCol('st'), ix = Array.from({ length: Math.min(400, p.length) }, (_, i) => i).filter((i) => st[i] !== DC).sort((a, b) => p[b] - p[a] || a - b);
  return (CITY = new Set(ix.slice(0, CITIES)));
}
/** Hány jelölt indul a párt színeiben a megadott versenyben (a hivatalban lévőn kívül). */
function fieldSize(w: World, r: UsRace, party: PartyId, m: number, W: Want, own: boolean, u: number, v: number): number {
  const k = kindOf(r.of), p = expit(m / 0.22), big = k === 'S' || k === 'G' ? 1 : k === 'H' || k === 'D' ? 0.7 : 0.45; // p: a párt győzelmi esélye a mostani környezetben
  if (own) return W.ch ? 1 + (u < 0.15 * big ? 1 : 0) : 0;
  const [mid, sl] = UNC[k] ?? UNC_STATE; // esélytelen helyen a párt gyakran nem állít jelöltet
  if (k !== 'S' && k !== 'G' && v < expit((mid - expit(m)) / sl)) return 0;
  const x = (W.runs ? FIELD[0] : FIELD[1]) * big * p + (W.runs ? 0 : FIELD[2]) * big, f = Math.floor(x); return 1 + f + (u < x - f ? 1 : 0);
}
/**
 * Követett verseny megnyitása a tisztségért (a részletezettségi szabály szerint; `force`: mindenképp). Felveszi a hivatalban lévőt, ha indul, és pártonként a megjelenő jelölteket.
 * `null`: a hely tömegesen dől el. A jelöltállítás a `planAt(day)` beosztás szerinti körzetben történik.
 */
export function open(w: World, of: OfficeKey, day: number, o: { sp?: 1; force?: 1; pd?: number; prd?: number; rd?: number } = {}): UsRace | null {
  const us = usOf(w), k = kindOf(of), sp = o.sp === 1; if (k === 'P' || k === 'VP' || idle(us, of)) return null;
  if (day < w.day) throw new Error('a választás napja elmúlt: ' + of);
  if (officeKind(w, of) !== 'el') { if (o.force) throw new Error('nem választott tisztség: ' + of); return null; }
  const had = us.el.races.find((r) => r.of === of && r.stg !== 'done' && r.day === day); if (had) return had;
  const W = want(w, of, day, o.force === 1, undefined, sp) ?? (o.force ? { of, day, cls: 6, m: 1, ch: false, ...incumbentRuns(w, of, day, sp) } : null); if (!W) return null;
  if (us.el.races.length >= CAPS.races) { tidy(w, true); if (us.el.races.length >= CAPS.races) return null; }
  return start(w, W, pool(us), o);
}
function start(w: World, W0: Want, P: Pool, o: { sp?: 1; pd?: number; prd?: number; rd?: number }): UsRace {
  // az azonos körben korábban megnyílt versenyek jelöltje közben a hivatalban lévő is lehet: a saját helyéért ekkor már nem indul
  // összevont körzetben mindegyik hivatalban lévő külön dönt (más helyen a döntés a megnyitáskor már megszületett)
  const sp = o.sp === 1, L = W0.runs ? heldBy(usOf(w), W0.of, W0.day, sp) : [], inc = L.filter((at) => { const h = holder(usOf(w), at); return !(h && isFict(h.h) && elsewhere(usOf(w), h.h, at, W0.day, !P.all || P.busy.has(h.h), !P.all || P.busy.has(h.h))) && (L.length < 2 || standAt(w, at, W0.of, W0.day, W0.two, false, sp).runs); }), W = W0.runs && !inc.length ? { ...W0, runs: false, ch: false, why: ['a hivatalban lévő magasabb tisztségért indul (1 másik verseny)'] } : W0;
  const us = usOf(w), { of, day } = W, st = stOfOffice(of), rr = rulesIn(w, P, of, kindOf(of), st), u = unitFor(of, sp), T = us.env.top;
  for (let i = us.el.races.length - 1; i >= 0; i--) { const q = us.el.races[i]; if (q.stg === 'done' && q.of === of) { unschedule(w, 'cert', q.id); us.el.races.splice(i, 1); } }
  const r: UsRace = { id: raceId(of, day, o.sp === 1), of, lv: levelOf(of), st, u, day, stg: 'field', c: [] }; if (o.sp) r.sp = 1;
  if (rr.prim !== 'none') {
    if (o.pd !== undefined) { r.pd = o.pd; if (o.prd !== undefined) r.prd = o.prd; }
    else if (o.sp) { if (day - 56 > w.day + 14) r.pd = day - 56; } // időközi választás: előválasztás nyolc héttel korábban, ha van rá idő, különben a pártszervezet jelöl (modellfeltevés)
    else { const D = primaryDates(w, st, yearOf(day)); r.pd = D.d <= day - 21 ? D.d : day - 42; if (rr.primRunoff > 0 && D.r > r.pd && D.r <= day - 14) r.prd = D.r; }
    if (r.pd !== undefined && r.pd < w.day) r.pd = w.day; if (r.prd !== undefined && (r.pd === undefined || r.prd <= r.pd)) delete r.prd;
  }
  if (rr.gen === 'runoff' || rr.gen === 'jungle') r.rd = o.rd ?? day + 7 * (stNum(w, st, 'gen.runoff.wk') > 0 ? stNum(w, st, 'gen.runoff.wk') : RUN_WEEKS);
  if (!W.runs) r.open = 1; r.why = W.why.slice(0, 3); us.el.races.push(r);
  const base = logit(W.two ?? twoFor(w, of, st, sp)); if (st < 51) r.exp = r4(2 * expit(base) - 1);
  // hivatalban lévők
  const inn = new Set<PartyId | ''>(); for (const at of inc) { const h = holder(us, at); if (!known(h)) continue; let pid = h.h; if (isLatent(pid)) pid = promote(w, pid, { st, party: blocOf(w, at, h, u), ...cuOf(leadCu(us, at, h.p)) }).id; const free = P.ent === ENTERED && !P.busy.has(pid); if (isFict(pid) && !free && !clearFor(w, r, pid)) continue; if (h.lat && !named(w, at, h, pid)) continue; enterNew(w, r, pid, isReal(pid) ? h.p : person(us, pid)!.p, P, free); P.busy.add(pid); inn.add(h.p); }
  if (W.runs && !r.c.length) r.open = 1;
  // valós független hivatalban lévő: a frakciója nem állít ellene jelöltet (a kezdőnapi dokumentált gyakorlat szerinti modellfeltevés)
  const spare = new Set<PartyId | ''>(); for (const c of r.c) if (c.inc && c.pa === '') { const g = caucusOf(us, c.p); if (g) spare.add(g); }
  const rg = rngFor(us, 'meret', r.id, day), ids = fieldOf(w, P, st, u), weak = Math.max(0, ...r.c.map((c) => weakness(w, r, c)));
  ids.big.forEach((id) => {
    const a = rg.f(), b = rg.f(); if (spare.has(id)) return; const own = inn.has(id); let m = id === T[0] ? base : id === T[1] ? -base : edge(w, u, id); if (W.runs && !own) m += weak - incK(us, kindOf(of)); // a kitalált hivatalban lévő ismert gyengesége is esélyt ad; valósnál csak a tisztségfajta közös többlete számít
    const n = rr.partisan ? fieldSize(w, r, id, m, W, own, a, b) : own ? 0 : 1 + (W.runs ? 0 : a < 0.5 ? 1 : 0); if (n > 0) for (const pid of bring(w, of, id, n, day, P, '', { lure: expit(m / 0.22), sp })) enterNew(w, r, pid, id, P);
  });
  if (rr.partisan) for (const [id, s] of ids.small) { const k = kindOf(of), x = rg.f(); if (spare.has(id) || inn.has(id) || x >= (k === 'S' || k === 'G' ? MINOR_S : MINOR_H) * finance(us, k).small * s || crowded(us)) continue; for (const pid of bring(w, of, id, 1, day, P, '', { sp })) enterNew(w, r, pid, id, P); }
  if (rr.partisan && rr.gen !== 'pr' && !r.c.some((c) => c.pa === '')) { const k = kindOf(of), x = IND_P[k === 'H' ? 0 : k === 'S' || k === 'G' ? 1 : 2] * finance(us, k).small * (1.5 - stNum(w, st, 'access')) * dexp(clamp(demand(us), -1.5, 1.5)) * (ids.big.slice(0, 2).every((id) => r.c.some((c) => c.pa === id)) ? 1 : IND_ALONE); if (rg.f() < x) for (const pid of bring(w, of, '', 1, day, P, '', { sp })) enterNew(w, r, pid, '', P); }
  if (!r.c.length) for (const pid of bring(w, of, ids.big[0] ?? T[base >= 0 ? 0 : 1], 1, day, P, 'x', { sp })) enterNew(w, r, pid, ids.big[0] ?? T[base >= 0 ? 0 : 1], P);
  outlook(w, r, W.ex ? W.two : undefined); if (r.pd === undefined && rr.prim !== 'none') { if (o.sp) caucus(w, r); } else if (r.pd === undefined) pass(r);
  return r;
}
/** Lappangó betöltő pártja: a helyéé; pártonkívüli tisztségnél az oszlop tömbjele, ennek (és a dokumentált pártnak) híján az egység alapértéke szerinti tömb – mint a pártonkívüli tisztségek többi kitalált jelöltjénél. */
function blocOf(w: World, at: OfficeKey, h: Holder, u: UnitKey): PartyId | '' { if (h.p !== NONPART && h.p !== UNKNOWN) return h.p; const T = usOf(w).env.top, ch = packedCh(usOf(w), at); return ch === 'A' ? T[0] : ch === 'B' ? T[1] : T[twoWay(w, u) >= 0.5 ? 0 : 1]; }
/** Lappangó törvényhozó áramlata a kamara oszlopából (más tömörített helyen nincs áramlatoszlop). */
function leadCu(us: UsState, at: OfficeKey, party: PartyId | ''): string | undefined { const t = parseOffice(at); if (t.k !== 'SU' && t.k !== 'SL') return undefined; const c = chamber(us, t.st, t.k === 'SU' ? 'U' : 'L')?.c[t.i]; return c && c !== '.' && party ? currentNow(us, party, c)?.id : undefined; }
/**
 * A versenybe lépő lappangó hivatalban lévő a saját helyének névvel nyilvántartott betöltője lesz: így a versenyben hivatalban lévőként áll, győzelme újraválasztás, és a szolgálati éve, eredete megmarad.
 * Ha korábban (más versenyben) már tárolttá vált, és azóta másik tisztséget tölt be vagy visszavonult, nem indul.
 */
function named(w: World, at: OfficeKey, h: Holder, pid: Pid): boolean {
  const us = usOf(w), p = person(us, pid); if (!p || p.of !== undefined || gone(us, pid)) return false; nameHolder(w, at, pid);
  if (h.p !== NONPART && h.p !== p.p) setSeatParty(w, at, p.p); return true;
}
/** Az új tisztségéért induló kitalált hivatalban lévő kiszáll a korábbi tisztségéért futó versenyéből; `false`, ha így sem indulhat (másik tisztségre megválasztva vár). */
function clearFor(w: World, r: UsRace, pid: Pid): boolean { const us = usOf(w); for (const q of us.el.races.slice()) if (q !== r && q.stg !== 'done' && runsIn(q, pid)) withdraw(w, q, pid, ['1 magasabb tisztségbe lépett']); return !taken(us, pid, r); }
const runsIn = (q: UsRace, pid: Pid): boolean => { for (const x of q.c) if (x.p === pid && x.out === undefined) return true; return false; };
/** A jelöltet állítani képes pártok az egységben: a két legerősebb és a többiek a várható arányukkal. */
interface Field { big: PartyId[]; small: [PartyId, number][] }
/** Ugyanaz, mint a `contenders`; az egész tagállamra szóló versenyek egy megnyitási körön belül közös eredményen osztoznak (a kör közben a választói modell és a pártok nem változnak). */
function fieldOf(w: World, P: Pool, st: number, u: UnitKey): Field {
  if (u !== 'st:' + st) return contenders(w, st, u); const us = usOf(w); if (P.con?.vv !== us.vv) P.con = { vv: us.vv, m: new Map() };
  let f = P.con.m.get(st); if (!f) P.con.m.set(st, (f = contenders(w, st, u))); return f;
}
function contenders(w: World, st: number, u: UnitKey): Field {
  const us = usOf(w), v = viable(w, st), T = us.env.top, ids = [...T, ...v.filter((x) => !T.includes(x))], s = baseShare(w, u, ids), a = ids.map((id, i): [PartyId, number] => [id, s[i]]).filter((x) => x[1] > 0 && (v.includes(x[0]) || T.includes(x[0]))).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  const big = a.filter((x, i) => i < 2 || x[1] > 0.15).map((x) => x[0]); return { big, small: a.filter((x) => !big.includes(x[0])) };
}
/**
 * Betelt-e a követett versenyek jelöltkerete (`CAPS.cand`: futó versenyek jelöltjei és hivatalba lépésre várók, akiknek nincs tisztségük). Ekkor az esélytelen kis pártok jelöltje az újonnan megnyíló versenyben nem jelenik meg névvel:
 * a részletezettség korlátja, nem a modellé. Csak sok (14–16) élő párt mellett fordul elő; a megnyitás elsőbbségi sorrendje szerint a kevésbé fontos versenyek maradnak kis párti jelölt nélkül.
 */
function crowded(us: UsState): boolean {
  let n = 0; const add = (pid: Pid): void => { if (isFict(pid) && person(us, pid)?.of === undefined) n++; }; for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (!c.inc && c.out === undefined) add(c.p); for (const e of us.nx) add(e.h); return n >= CAPS.cand;
}
/** Előválasztás nélküli rendszer: minden jelölt az általános választáson indul. */
function pass(r: UsRace): void { for (const c of r.c) if (c.out === undefined) c.w = 1; r.stg = 'gen'; }
/** Jelölés pártszervezeti döntéssel (rövid határidejű időközi választás): az előválasztással azonos erőviszonyok szerint. */
function caucus(w: World, r: UsRace): void { r.pd = w.day; void decide(w, r, 'prim'); if (r.stg === 'prun') { void decide(w, r, 'prun'); } }

/** Az éves megnyitás: a következő 14 hónap választásaira a részletezettségi szabály szerint, elsőbbségi sorrendben; a kimaradók tömegesen dőlnek el. `scope`: szabályváltozás után csak a hatóköre (−1: szövetségi, különben a tagállam). */
function openAll(w: World, scope?: number): void {
  const us = usOf(w), to = w.day + AHEAD, W: Want[] = [], inn = (of: OfficeKey): boolean => scope === undefined || (scope < 0 ? isFed(of) : !isFed(of) && stOfOffice(of) === scope); if (scope === undefined) tidy(w, true);
  const have = new Set(us.el.races.filter((r) => r.stg !== 'done').map((r) => r.of)), shares = cdShares(w), add = (of: OfficeKey, day: number, cd?: number): void => { if (!(day > w.day) || day > to || have.has(of) || idle(us, of) || !inn(of)) return; const x = want(w, of, day, false, cd, false, P); if (x) W.push(x); };
  const P = pool(us), room = (): number => FILL - us.el.races.length, go = (a: Want[]): void => { a.sort((x, y) => x.cls - y.cls || x.m - y.m || (x.of < y.of ? -1 : 1)); for (const x of a.splice(0)) if (room() > 0) start(w, x, P, {}); };
  if (us.el.races.every((r) => r.stg !== 'done')) P.all = true; // e kör minden új jelöltje a `busy` halmazba is bekerül
  // a magasabb fokok előbb nyílnak: az onnan induló hivatalban lévők helye így már nyitottként szerepel a következő körben
  for (const k of ['S', 'G'] as const) { for (const of of officesOf(us, k)) add(of, nextRegular(w, of, w.day)); go(W); }
  const hd = nextRegular(w, 'H:CA-1', w.day);
  // elfogadott, de még nem hatályos beosztás idején (szabályváltozás miatti megnyitás a körzetrajzolás évében) a képviselőházi versenyek nem nyílnak meg: az új körzetek a választás évének január 1-jén lépnek
  // hatályba, az éves megnyitás aznap megnyitja őket; addig a választói modell körzetei a régi beosztáséi, az új sorszámú körzet ott nem létezik
  if (hd > w.day && hd <= to && us.on === 1 && !(scope! >= 0) && planAt(us, w.day) === planAt(us, hd)) { const n = planAt(us, hd).n; us.st.forEach((_, s) => { if (us.st[s].k === 'state') for (let d = 1; d <= (n[s] ?? 0); d++) add(`H:${USPS[s]}-${d}`, hd, shares(s, d)); }); }
  for (const of of officesOf(us, 'D')) add(of, nextRegular(w, of, w.day)); go(W);
  // kormányzóhelyettes: közös jelöltlistánál a kormányzóval együtt dől el (elect-state.ts), nincs külön versenye
  for (const k of ['LG', 'AG', 'SS'] as const) { for (const of of officesOf(us, k)) if (officeKind(w, of) === 'el' && !(k === 'LG' && joint(w, stOfOffice(of)))) add(of, nextRegular(w, of, w.day)); go(W); }
  for (const i of [...topCities()].sort((a, b) => a - b)) if (i < us.loc.city.length && !us.loc.city[i].al) add('M:' + i, nextRegular(w, 'M:' + i, w.day)); go(W);
}
/** A kormányzóhelyettes a kormányzóval közös listán indul-e. */
export const joint = (w: World, st: number): boolean => { const c = String(stRule(w, st, 'gov.lg.elect')); return c !== 's' && c !== 'n' && c !== 'x'; };
/** A lezárt versenyek törlése: `all` esetén mind, különben csak a hitelesítés napja után. */
function tidy(w: World, all = false): void {
  const us = usOf(w); us.el.races = us.el.races.filter((r) => { if (r.stg !== 'done') return true; const d = nextDue(us, 'cert', r.id); if (!all && d >= w.day) return true; if (d > 0) unschedule(w, 'cert', r.id); return false; });
}

/** Le nem zárt verseny törlése a naptári tételeivel (a jelöltek a várományosok között maradnak). */
function cancel(w: World, r: UsRace): void { const us = usOf(w), i = us.el.races.indexOf(r); for (const k of ['runoff', 'recount', 'cert'] as const) unschedule(w, k, r.id); delete ext(us).to[r.id]; if (i >= 0) us.el.races.splice(i, 1); }
/** A verseny napja a tisztség törvényes választási napja-e (időközi versenyét a kiíró modul rendezi). */
const lawful = (w: World, r: UsRace): boolean => officeKind(w, r.of) === 'el' && (r.sp === 1 || nextRegular(w, r.of, r.day - 1) === r.day);
/** A még meg nem tartott szavazás szakaszai. */
const ahead = (r: UsRace): boolean => r.stg === 'field' || r.stg === 'prim' || r.stg === 'prun' || r.stg === 'gen';
/** A választások évét vagy napját módosító szabályok: ezek után a hatókör új választási napjaira is nyílnak versenyek. */
const DATES = /^(gov\.(term|cycle|lg)|exec\.|house\.term|senate\.term|status\.cong|muni\.time)/;
/** Szabályváltozás: az új rend szerint nem esedékes, még meg nem tartott versenyek elmaradnak, és a hatókör 14 hónapon belüli új választási napjaira új versenyek nyílnak. */
on('rule', 'race', (w, key) => {
  const us = usOf(w); if (!us.x?.race) return; const c = key.indexOf(':'), scope = Number(key.slice(0, c)); if (!DATES.test(key.slice(c + 1))) return;
  for (const r of us.el.races.slice()) if (ahead(r) && !lawful(w, r)) cancel(w, r); openAll(w, scope);
});
/**
 * Új körzetbeosztás hatályba lépése egy tagállamban: a megszűnt körzet minden (időközi) versenye és naptári tétele megszűnik, a kitalált jelöltek vereség nélkül szabadulnak; a megmaradó sorszámú körzet
 * versenye a hatályos beosztás körzetében folytatódik (az egység kulcsa `cd0:`, a kilátás újraszámolódik). A megválasztott, de be nem iktatott győztes sorát a seats.ts `rebuildHouse` törli.
 */
on('plan', 'race', (w, key) => {
  const us = usOf(w); if (!us.x?.race) return; const st = Number(key), n = us.geo.cd.n[st] ?? 0, pre = `H:${USPS[st]}-`;
  for (const r of us.el.races.slice()) {
    if (!r.of.startsWith(pre)) continue; if (officeKind(w, r.of) === 'el') { if (ahead(r) && r.sp === 1) outlook(w, r); continue; }
    const live = r.stg !== 'done'; cancel(w, r); if (!live) continue; count(w, 'race.void');
    usLog(w, { k: 'elect.special', lv: 'F', ...logU(r), o: [r.of], t: 'Elmarad az időközi választás: {o0}.', why: ['a körzet az új beosztással megszűnt', `a tagállamnak az új beosztásban ${n} képviselőházi körzete van`], fx: [`${r.c.filter((c) => c.out === undefined).length} jelölt indulása tárgytalan`], wt: 0.35 });
  }
  unscheduleIf(w, 'special', (_d, k) => k.startsWith(pre) && officeKind(w, k) !== 'el');
});
/** A szövetségi réteg felfüggesztése: a szövetségi versenyek (a függő második fordulók és újraszámlálások is) elmaradnak; újrainduláskor a következő törvényes választásokra nyílnak újak. */
function shut(w: World): void { const us = usOf(w); for (const r of us.el.races.slice()) if (r.stg !== 'done' && isFed(r.of)) cancel(w, r); }
on('suspend', 'race', (w) => { if (usOf(w).on !== 1) shut(w); });
on('resume', 'race', (w) => { if (usOf(w).on === 1) openAll(w, -1); });

// ================================================================ a jelöltek többlete
/** A jelölt irányának hatása a verseny egységében a pártja tagállami irányához képest (log-esély): ugyanaz az érték, amellyel a választói modell számol. */
function fitOf(w: World, r: UsRace, c: UsCand, base?: FitBase): number { const p = person(usOf(w), c.p); return p && c.pa && r.st >= 0 && r.st < 51 ? (base ? fitAt(base, ownPos(p)) : fitShift(w, r.u, c.pa, ownPos(p))) : 0; }
/** A kitalált hivatalban lévő nyilvános gyengesége (log-esély): a botrány és a gyenge megítélés ugyanazzal a súllyal, amellyel a szavazásban számít. Valós személynél 0. */
function weakness(w: World, r: UsRace, c: UsCand): number { if (!c.inc || !isFict(c.p)) return 0; const v: Record<string, number> = {}; surplus(w, r, c, false, false, v); return Math.max(0, -(v.sc ?? 0) - (v.ap ?? 0)); }
/** A jelölt saját többlete a szavazásban (log-hasznosság) és összetevői a naplóhoz: erő, hivatalban lét, kampány és pénz, botrány, illeszkedés a körzethez. */
export function valence(w: World, r: UsRace, c: UsCand, stage: 'prim' | 'gen'): { v: number; parts: Record<string, number> } { return parted(w, r, c, stage, true); }
/** `camp` nélkül: várakozás, a kampány még ismeretlen eltérése nélkül. `fit` nélkül az irány hatása kimarad (a számláláshoz nem kell: azt a választói modell maga számolja). */
function parted(w: World, r: UsRace, c: UsCand, stage: 'prim' | 'gen', camp: boolean, fit = true): { v: number; parts: Record<string, number> } {
  const prim = stage === 'prim', parts: Record<string, number> = {}, v = surplus(w, r, c, prim, camp, parts); if (fit && !prim && !isReal(c.p) && person(usOf(w), c.p)) parts.fit = fitOf(w, r, c); return { v, parts };
}
/** A `parted` összege az irány hatása nélkül; `parts`: ha adott, ebbe kerülnek az összetevők (a sok ezer heti becslésnek csak az összeg kell). Az összeadás sorrendje kötött. */
function surplus(w: World, r: UsRace, c: UsCand, prim: boolean, camp: boolean, parts: Record<string, number> | null = null): number {
  const us = usOf(w), k = kindOf(r.of), p = isReal(c.p) ? undefined : person(us, c.p); let v = 0, n = 0, s = 0;
  if (c.inc) { const x = prim ? INC_PRIM : incK(us, k); v += x; if (parts) parts.inc = x; }
  for (const x of r.c) if (x !== c && x.out === undefined && (prim ? x.pa === c.pa : x.w === 1 || r.stg === 'field')) { n++; s += x.m; }
  if (n) { const F = finance(us, k), d = clamp(F === FIN.open ? c.m - s / n : F.gap * (Math.max(F.floor, c.m) - Math.max(F.floor, s / n)), -4, 4), e = dexp(2 * d), x = ((prim ? MONEY_PRIM : MONEY_GEN) * (e - 1)) / (e + 1); v += x; if (parts) parts.money = x; }
  if (p) {
    const q = (prim ? Q_PRIM : Q_GEN) * c.q; v += q; if (parts) parts.q = q; if (p.sc) { const x = -(prim ? SC_PRIM : SC_GEN) * p.sc; v += x; if (parts) parts.sc = x; }
    // végrehajtó tisztségnél a hivatal megítélése, másutt a (kitalált) képviselő támogatottsága a saját választói között
    if (c.inc && !prim) { const ap = k === 'G' ? us.st[r.st].ap : k === 'M' ? cityAp(us, parseOffice(r.of).i) : p.ap ?? 50; const x = clamp(AP_GEN * (ap - 50), -AP_GEN_MAX, AP_GEN_MAX); v += x; if (parts) parts.ap = x; }
    if (camp) { const x = campaign(us, r, c, p, prim); v += x; if (parts) parts.camp = x; }
  }
  return v;
}
const cityAp = (us: UsState, i: number): number => { const c = us.loc.city[i]; return c ? cityFin(c).ap : 50; };
/** A jelölt kampányának sorsolt eltérése. Hetente újra kell: a jelölt tárgyához kötve megőrzött érték, amelyet a sorsolás kulcsának minden része érvényesít. */
function campaign(us: UsState, r: UsRace, c: UsCand, p: UsPerson, prim: boolean): number {
  const day = prim ? r.pd ?? r.day : r.day, o = CAMP.get(c); if (o && o.prim === prim && o.day === day && o.id === r.id && o.lk === p.lk && o.n === p.n && o.b === p.b && o.seed === us.seed) return o.x;
  const x = rngFor(us, 'kampany', `${r.id}|${key(us, c.p)}`, day).n(0, prim ? CAMP_PRIM : CAMP_GEN); CAMP.set(c, { prim, day, id: r.id, lk: p.lk, n: p.n, b: p.b, seed: us.seed, x }); return x;
}
const CAMP = new WeakMap<UsCand, { prim: boolean; day: number; id: string; lk: string | undefined; n: string; b: number; seed: string; x: number }>();
/** A személy sorszámtól független kulcsa (a létrehozás sorrendje így nem befolyásolja a sorsolást). */
const key = (us: UsState, pid: Pid): string => { const p = person(us, pid); return p ? p.lk ?? `${p.n}/${p.b}` : pid; };
/** A szakasz résztvevői: előválasztáson egy párt (vagy közös előválasztásnál mindenki), később a továbbjutók. */
export function runners(r: UsRace, stage: 'prim' | 'gen' | 'run', party?: PartyId | ''): UsCand[] {
  const a = r.c.filter((c) => c.out === undefined); if (stage === 'prim') return party === undefined ? a : a.filter((c) => c.pa === party); return a.some((c) => c.w === 1) ? a.filter((c) => c.w === 1) : a;
}
/** A verseny jelöltjei a választói modell alakjában (a megadott szakaszra: előválasztásnál egy párt mezőnye). */
export function field(w: World, r: UsRace, stage: 'prim' | 'gen' | 'run', party?: PartyId): VCand[] {
  const C = runners(r, stage, party); return shape(w, r, C, stage === 'prim' && party !== undefined ? 'prim' : 'gen', stage);
}
function shape(w: World, r: UsRace, C: readonly UsCand[], val: 'prim' | 'gen', stage: 'prim' | 'gen' | 'run'): VCand[] {
  const us = usOf(w), day = stage === 'prim' ? r.pd ?? r.day : stage === 'run' ? r.rd ?? r.day : r.day, T = us.env.top, dev = new Map<string, number>(), k = kindOf(r.of), sd = (k === 'G' ? GOV_SD : RACE_SD) * 0.7071, tilt = val === 'gen' ? localTilt(w, k, r.st) / 2 : 0;
  const pa = C.map((c): PartyId | '' => (c.pa === '' || us.par.some((p) => p.id === c.pa) ? c.pa : twoWay(w, r.u) >= 0.5 ? T[0] : T[1])); // nem dokumentált pártú hivatalban lévő: az egység alapértéke szerinti tömb (csak a számításban, becslés)
  /** A párton belüli többlet a közös szavazólapon: a legerősebbhez mérve, a párton belüli helyettesítés állandójával. */
  const inner = C.map((c, i) => (val === 'gen' && C.some((x, j) => j !== i && pa[j] === pa[i]) ? surplus(w, r, c, true, true) : 0));
  return C.map((c, i) => {
    let v = surplus(w, r, c, val === 'prim', true); const p = isReal(c.p) ? undefined : person(us, c.p), id = pa[i];
    if (val === 'gen') {
      let d = dev.get(id); if (d === undefined) dev.set(id, (d = rngFor(us, 'helyi', `${r.id}|${id}`, day).n(0, sd) + (id === T[0] ? tilt : id === T[1] ? -tilt : 0))); v += d;
      let mx = -Infinity; for (let j = 0; j < C.length; j++) if (pa[j] === id) mx = Math.max(mx, inner[j]); v += MU * (inner[i] - mx);
    }
    const o: VCand = { pa: id, v }; if (c.cu) o.cu = c.cu; if (p) { o.pos = ownPos(p); if (p.home !== undefined) o.home = p.home; }
    let fu = c.fu; if (c.inc && c.pa === '') { const g = caucusOf(us, c.p); if (g && !C.some((x) => x.pa === g)) fu = [...(fu ?? []), g]; } if (fu?.length) o.fu = fu; return o;
  });
}
/** A párt legerősebb résztvevőjének várható többlete (a hozzá csatlakozó független hivatalban lévővel); −99: nincs jelöltje. `on`: csak a továbbjutók számítanak. */
function strongest(w: World, us: UsState, r: UsRace, id: PartyId, on: boolean): number {
  let b = -99, at: FitBase | undefined; for (const c of r.c) if (c.out === undefined && (!on || c.w === 1) && (c.pa === id || (c.inc && c.pa === '' && caucusOf(us, c.p) === id))) b = Math.max(b, surplus(w, r, c, false, false) + fitOf(w, r, c, c.pa === id && person(us, c.p) && r.st >= 0 && r.st < 51 ? (at ??= fitBase(w, r.u, id)) : undefined)); return b;
}
/** A várható különbség frissítése a jelenlegi mezőnyből (a felület besorolásához és a heti lépéshez; lapok bejárása nélkül). */
function outlook(w: World, r: UsRace, two = twoFor(w, r.of, r.st, r.sp === 1)): void {
  if (r.st >= 51 || r.st < 0) return; const us = usOf(w), T = us.env.top; let on = false; for (const c of r.c) if (c.out === undefined && c.w === 1) { on = true; break; } // a résztvevők ugyanazok, mint a `runners` szerint
  const a = strongest(w, us, r, T[0], on), b = strongest(w, us, r, T[1], on); r.exp = r4(a < -50 && b < -50 ? 0 : a < -50 ? -1 : b < -50 ? 1 : 2 * expit(logit(two) + a - b) - 1);
}

// ================================================================ döntés
/** A szavazás fajtája a részvételhez: elnökválasztási években is a félidős pártsúllyal (a jelölt számít), a részvételt a `turnout` igazítja. */
const kindAt = (r: UsRace): VoteKind => { const t = ymd(r.day); return r.sp && !(t.m === 11 && t.y % 2 === 0) ? 'sp' : t.y % 2 !== 0 ? 'odd' : 'mid'; };
/** Az elnökválasztással egy napon tartott verseny részvétele: a félidős számítás az elnökválasztási és a félidős várakozás arányával. */
function turnout(w: World, r: UsRace, to: number, k: VoteKind): number { const t = ymd(r.day); if (k !== 'mid' || t.m !== 11 || t.y % 4 !== 0) return to; const T = usOf(w).env.top, a = baseline(w, r.u, T, 'pres').to, b = baseline(w, r.u, T, 'mid').to; return b > 0 ? Math.min(0.98, (to * a) / b) : to; }
/** A `clean` a heti és a havi átnézéshez: a versenyt csak akkor nézi át, ha a legutóbbi átnézés óta bármely személy sorsa változott (people.ts: fateStamp), jelölt került a versenybe, vagy az `us.sv` a seats.ts-en kívül nőtt
 * (a személyek közvetlen átírását ez jelzi): ilyenkor a helyek mutatója újraépül, és a bélyegeinek tömbje (`heldStamps`) új tárgy. */
function recheck(w: World, r: UsRace): void { const us = usOf(w), o = SEEN.get(r), f = fateStamp(), at = heldStamps(us); if (o && o.f === f && o.at === at && o.c === r.c && o.n === r.c.length) return; clean(w, r); if (fateStamp() === f && heldStamps(us) === at) { if (o) { o.f = f; o.at = at; o.c = r.c; o.n = r.c.length; } else SEEN.set(r, { f, at, c: r.c, n: r.c.length }); } }
const SEEN = new WeakMap<UsRace, { f: number; at: readonly number[]; c: UsCand[]; n: number }>();
/** Az elhunyt vagy visszavonult kitalált jelöltek kivétele. */
function clean(w: World, r: UsRace): void {
  const us = usOf(w); let any = false; for (const c of r.c) if (c.out === undefined && isFict(c.p)) { const p = person(us, c.p); if (!p || p.dead !== undefined || p.out !== undefined || p.p !== c.pa) { any = true; break; } } if (!any) return; // a legtöbb hívásnál nincs teendő
  for (const c of r.c.slice()) if (c.out === undefined && gone(us, c.p)) { c.out = w.day; const nom = c.w === 1; delete c.w; if (c.inc) { r.open = 1; delete c.inc; } if (r.stg === 'field' || (nom && r.stg !== 'done')) replace(w, r, c); }
  // megszűnt párt jelöltje függetlenként marad versenyben (a személy pártját a parties.ts már rendezte)
  for (const c of r.c.slice()) if (c.out === undefined && isFict(c.p)) {
    const p = person(us, c.p)!; if (p.p === c.pa) continue; c.pa = p.p; if (p.cu && p.p) c.cu = p.cu; else delete c.cu;
    // beolvadás után egy pártnak egy jelöltje marad a pártonkénti jelölésű versenyben: a befogadó párté
    if (c.w === 1 && ahead(r) && c.pa !== '' && !p.me && nominees(r, c.pa).length > 1 && !['top2', 'top4', 'none'].includes(raceRules(w, r.of).prim)) withdraw(w, r, c.p, ['a pártja beolvadt, és a befogadó pártnak 1 jelöltje már van']);
  }
}
/** A legnagyobb arányú jelöltek sorrendben (azonos aránynál a lista sorrendje dönt). */
const order = (s: readonly number[]): number[] => { const o: number[] = []; for (let i = 0; i < s.length; i++) { let j = i; while (j > 0 && s[o[j - 1]] < s[i]) { o[j] = o[j - 1]; j--; } o[j] = i; } return o; };
/** Arányos elosztás legnagyobb átlaggal (d'Hondt): a helyek pártjai a kiosztás sorrendjében. */
export function dhondt(s: readonly number[], n: number): number[] { const got = s.map(() => 0), out: number[] = []; for (let k = 0; k < n; k++) { let b = 0; for (let i = 1; i < s.length; i++) if (s[i] / (got[i] + 1) > s[b] / (got[b] + 1)) b = i; got[b]++; out.push(b); } return out; }

/**
 * A verseny egy szakaszának eldöntése a választói modellel és a szabályok szerint (rules.ts: raceRules): előválasztás (pártonként vagy közös), annak második fordulója,
 * általános választás, második forduló. Kezeli a továbbjutást, a második forduló és az újraszámlálás kiírását (naptári tétel), a hitelesítést.
 * Visszaadja a lezárt eredményt, ha a tisztség sorsa eldőlt (különben `null`).
 */
export function decide(w: World, r: UsRace, stage: 'prim' | 'prun' | 'gen' | 'run'): UsResult | null {
  if (r.stg === 'done' || r.stg === 'rec') return null;
  clean(w, r);
  if (stage === 'prim') { if (r.stg === 'field' || r.stg === 'prim') primary(w, r); return null; }
  if (stage === 'prun') { if (r.stg === 'prun') primaryRunoff(w, r); return null; }
  if (stage === 'gen') {
    if (r.stg === 'field' || r.stg === 'prim') { r.pd ??= w.day; primary(w, r); } if (r.stg === 'prun') primaryRunoff(w, r);
    return r.stg === 'gen' ? general(w, r) : null;
  }
  return r.stg === 'run' ? runoff(w, r) : null;
}
function primary(w: World, r: UsRace): void {
  const us = usOf(w), rr = raceRules(w, r.of), day = r.pd ?? w.day; for (const c of r.c) delete c.w;
  if (rr.prim === 'none') { pass(r); return; }
  if (rr.prim === 'top2' || rr.prim === 'top4') {
    const C = runners(r, 'prim'), n = rr.prim === 'top2' ? 2 : 4;
    if (C.length > 1) { const v = resolve(w, r.u, shape(w, r, C, 'gen', 'prim'), { kind: 'prim', sys: rr.prim, day, key: r.id + '/p' }); C.forEach((c, i) => { c.pr = r4(v.s[i]); }); order(v.s).slice(0, n).forEach((i) => { C[i].w = 1; }); } else for (const c of C) { c.pr = 1; c.w = 1; }
    r.stg = 'gen'; settlePrim(w, r, C, day, rr); return;
  }
  let second = false; const seen: PartyId[] = [];
  for (const c of r.c) if (c.out === undefined && !seen.includes(c.pa)) seen.push(c.pa);
  for (const id of seen.sort()) {
    const C = runners(r, 'prim', id); if (id === '' || !us.par.some((p) => p.id === id)) { for (const c of C) c.w = 1; continue; } // független jelölt aláírásokkal indul
    if (C.length === 1) { C[0].pr = 1; C[0].w = 1; continue; }
    const v = resolve(w, r.u, field(w, r, 'prim', id), { kind: 'prim', sys: 'plur', day, party: id, open: OPEN[rr.prim] ?? 0, key: `${r.id}/p/${id}` }), o = order(v.s); C.forEach((c, i) => { c.pr = r4(v.s[i]); });
    if (rr.primRunoff > 0 && C.length > 2 && v.s[o[0]] < rr.primRunoff / 100) { C[o[0]].w = 1; C[o[1]].w = 1; second = true; } else C[o[0]].w = 1;
  }
  if (second) { r.prd ??= day + 28; if (r.prd >= r.day) r.prd = Math.max(day, r.day - 7); r.stg = 'prun'; settlePrim(w, r, r.c.filter((c) => c.out === undefined), day, rr); return; }
  r.stg = 'gen'; settlePrim(w, r, r.c.filter((c) => c.out === undefined), day, rr); lines(w, r, rr);
}
function primaryRunoff(w: World, r: UsRace): void {
  const rr = raceRules(w, r.of), day = r.prd ?? w.day, all: UsCand[] = [], ids = [...new Set(nominees(r).map((c) => c.pa))].sort();
  for (const id of ids) {
    const C = nominees(r, id); if (id === '' || C.length < 2) continue;
    const v = resolve(w, r.u, shape(w, r, C, 'prim', 'prim'), { kind: 'prim', sys: 'plur', day, party: id, open: OPEN[rr.prim] ?? 0, key: `${r.id}/r/${id}` }), b = order(v.s)[0]; C.forEach((c, i) => { c.pr = r4(v.s[i]); if (i !== b) delete c.w; }); all.push(...C);
  }
  r.stg = 'gen'; settlePrim(w, r, all, day, rr); lines(w, r, rr);
}
/** Az előválasztás következményei: állomások és bejegyzések (az áramlatok jelölési kudarcait a primaries.ts jelenti a pártoknak). A még második fordulóra váró jelöltekről nem készül állomás. */
function settlePrim(w: World, r: UsRace, C: readonly UsCand[], day: number, rr: Readonly<RaceRules>): void {
  const us = usOf(w), k = kindOf(r.of), big = k === 'S' || k === 'G', joint2 = rr.prim, common = joint2 === 'top2' || joint2 === 'top4';
  for (const c of C) {
    const rival = C.filter((x) => x !== c && x.pa === c.pa); if (c.w === 1) {
      if (rival.length === 0 && !common) continue; if (r.stg === 'prun' && rival.some((x) => x.w === 1)) continue;
      if (!c.inc && isFict(c.p)) station(w, c.p, 'N', r.of, undefined, Math.min(day, w.day));
      if (big && !c.inc && rival.length) personEvent(w, 'primwon', c.p, r.of, { why: [`az előválasztáson ${pct(c.pr ?? 1)} szavazott rá`, `${rival.length + 1} jelölt közül`], k: LOGK(r), ...logU(r), p: c.pa ? [c.pa] : [], wt: 0.35 });
      continue;
    }
    station(w, c.p, 'P', r.of, undefined, Math.min(day, w.day));
    if (c.inc) { r.open = 1; count(w, 'race.prim.' + k); personEvent(w, 'primlost', c.p, r.of, { why: [`az előválasztáson ${pct(c.pr ?? 0)} szavazott rá`, `a pártban ${rival.length + 1} jelölt indult`], k: LOGK(r), ...logU(r), p: alive(us, c.pa) ? [c.pa] : [], wt: 0.5 }); }
  }
}
/** A jelölés utáni pártsorok: a szabályok szerint a kis párt a hozzá közeli nagy párt kitalált jelöltjét támogathatja, és ahol nem tiltott, az előválasztás vesztese függetlenként indulhat. */
function lines(w: World, r: UsRace, rr: Readonly<RaceRules>): void {
  const us = usOf(w);
  if (rr.fusion) for (const id of viable(w, r.st)) {
    if (us.env.top.includes(id) || r.c.some((c) => c.pa === id && c.out === undefined)) continue; const pos = us.par.find((p) => p.id === id)!.pos; let b: UsCand | undefined, bd = 0.3;
    for (const c of nominees(r)) { if (!isFict(c.p) || !c.pa) continue; const d = dist(ownPos(person(us, c.p)!), pos); if (d < bd) { bd = d; b = c; } } if (b && !(b.fu ?? []).includes(id)) (b.fu ??= []).push(id);
  }
  if (!rr.sore) for (const c of r.c) { const p = person(us, c.p); if (!p || c.w === 1 || c.out !== undefined || !((c.pr ?? 0) > 0.33) || p.me) continue; if (rngFor(us, 'sertett', `${r.id}|${key(us, c.p)}`, r.day).f() < 0.25 * traits(p)[0] * (1 - traits(p)[1])) bolt(w, r, c); }
}
/** A sértett vesztes a pártjából kilépve, függetlenként indul tovább; ha hivatalban van, a helye is függetlenné válik, de a frakciójában marad. */
function bolt(w: World, r: UsRace, c: UsCand): void { const from = c.pa; c.w = 1; c.pa = ''; delete c.cu; delete c.fu; if (from) setParty(w, c.p, '', [`az előválasztáson ${pct(c.pr ?? 0)} szavazott rá`, 'a tagállam szabálya szerint az előválasztás vesztese függetlenként továbbindulhat (1 újabb jelölt)'], from); }
function general(w: World, r: UsRace): UsResult | null {
  const us = usOf(w), rr = raceRules(w, r.of); let C = runners(r, 'gen');
  if (!C.length) { const id = contenders(w, r.st, r.u).big[0]; for (const pid of bring(w, r.of, id, 1, r.day, poolOf(us, r), 'potlas', { sp: r.sp === 1 })) enter(w, r, pid, id).w = 1; C = runners(r, 'gen'); }
  if (!C.length) throw new Error('jelölt nélküli verseny: ' + r.id);
  const kind = kindAt(r);
  if (C.length === 1) { C[0].g = 1; return result(w, r, C, [1], turnout(w, r, baseline(w, r.u, us.env.top, kind).to, kind), false); }
  if (rr.gen === 'pr') return listed(w, r, kind, rr.seats);
  const v = resolve(w, r.u, shape(w, r, C, 'gen', 'gen'), { kind, sys: rr.gen, day: r.day, key: r.id + '/g' }), to = turnout(w, r, v.to, kind), o = order(v.s); C.forEach((c, i) => { c.g = r4(v.s[i]); });
  if ((rr.gen === 'runoff' || rr.gen === 'jungle') && v.s[o[0]] < rr.runoffThr / 100) {
    for (const c of C) delete c.w; C[o[0]].w = 1; C[o[1]].w = 1; r.stg = 'run'; r.rd ??= r.day + 7 * RUN_WEEKS;
    if (r.rd >= termStart(w, r.of, r.day)) { r.rd = r.day; return runoff(w, r); } // a hivatalba lépésig nincs idő: a második forduló ugyanaznap, azonnali fordulóként dől el (a modell egyszerűsítése)
    schedule(w, r.rd, 'runoff', r.id); return null;
  }
  return close(w, r, C, v.s, to, v.n, false);
}
/** Arányos lista: a több helyes körzet (a tagállam egymást követő helyeinek csoportja) közös eredményéből a hely a kiosztási sorrendben rá jutó párté, a jelöltje a párt itteni jelöltje. */
function listed(w: World, r: UsRace, kind: VoteKind, n: number): UsResult {
  const t = parseOffice(r.of), no = t.k === 'H' ? t.i - 1 : Math.max(0, t.i), u: UnitKey = 'st:' + r.st, c0 = contenders(w, r.st, u), ids = [...c0.big, ...c0.small.map((x) => x[0])];
  const v = resolve(w, u, ids.map((pa) => ({ pa, v: 0 })), { kind, sys: 'pr', day: r.day, key: `lista/${t.k}/${r.st}/${Math.floor(no / n)}` }), id = ids[dhondt(v.s, n)[no % n]], at = (pa: PartyId | ''): number => { const i = ids.indexOf(pa); return i < 0 ? 0 : v.s[i]; };
  let W = nominees(r, id)[0] ?? r.c.find((c) => c.pa === id && c.out === undefined); if (!W) { const pid = bring(w, r.of, id, 1, r.day, poolOf(usOf(w), r), 'lista', { sp: r.sp === 1 })[0]; W = enter(w, r, pid, id); W.w = 1; }
  const seen = new Set<PartyId | ''>([id]), C = [W, ...runners(r, 'gen').filter((c) => !seen.has(c.pa) && !!seen.add(c.pa))]; for (const c of C) c.g = r4(at(c.pa));
  return result(w, r, C, C.map((c) => at(c.pa)), turnout(w, r, v.to, kind), false, true);
}
function runoff(w: World, r: UsRace): UsResult | null {
  const C = nominees(r); if (C.length === 1) return result(w, r, C, [1], baseline(w, r.u, usOf(w).env.top, 'sp').to, true);
  const v = resolve(w, r.u, shape(w, r, C, 'gen', 'run'), { kind: 'sp', sys: 'plur', day: r.rd ?? r.day, key: r.id + '/run' }); C.forEach((c, i) => { c.g = r4(v.s[i]); }); return close(w, r, C, v.s, v.to, v.n, true);
}
/** A leszámolt szakasz lezárása: szoros eredménynél újraszámlálás (a tagállam szabálya szerint automatikus vagy kérhető), különben végleges eredmény. */
function close(w: World, r: UsRace, C: readonly UsCand[], s: readonly number[], to: number, n: number, run: boolean): UsResult | null {
  const us = usOf(w), o = order(s), m = s[o[0]] - s[o[1]], k = recountKind(w, r, m, n); if (!k) return result(w, r, C, s, to, run);
  r.rc = { from: w.day, due: w.day, m: r4(m), k }; const last = termStart(w, r.of, r.day) - 1, at = run ? r.rd ?? r.day : r.day; ext(us).to[r.id] = [r4(to), run ? 1 : 0]; r.stg = 'rec';
  if (last <= w.day) return recounted(w, r); // a hivatalba lépésig nincs idő külön eljárásra: az eredmény már az ellenőrzött szám
  r.rc.due = Math.max(w.day + 1, Math.min(last, at + RECOUNT_DAYS)); schedule(w, r.rc.due, 'recount', r.id);
  usLog(w, { k: 'elect.recount', lv: r.lv, ...logU(r), t: k === 'auto' ? 'Automatikus újraszámlálás indult: {o0}.' : 'Újraszámlálást kértek: {o0}.', why: [`a két első jelölt különbsége ${num(100 * m, 3)} százalékpont`, `leadott szavazatok száma: ${int(n)}`], o: [r.of], p: raceRules(w, r.of).partisan ? [...new Set(C.map((c) => c.pa))].filter((x) => alive(us, x)) : [], wt: RUNG[kindOf(r.of)] >= 5 ? 0.65 : 0.45 }); return null;
}
function recountKind(w: World, r: UsRace, m: number, n: number): 'auto' | 'req' | null {
  const c = String(stRule(w, r.st, 'recount.auto')), pc = Number(stRule(w, r.st, 'recount.pct')) / 100, rq = String(stRule(w, r.st, 'recount.req')), lim = Number(stRule(w, r.st, 'recount.req.pct')) / 100;
  if (c === 'm' && m <= (pc > 0 ? pc : 0.005)) return 'auto'; if (c === 'v' && m * n <= 2000) return 'auto'; if (c === 't' && m * n < 1) return 'auto'; // a `v` fajta szavazatszáma nincs a csomagban: 2000 (modellfeltevés, a michigani szabály nagyságrendje)
  const at = rq === 'm' ? Math.min(REQ_AT, lim > 0 ? lim : REQ_AT) : REQ_AT; if (rq !== 'a' && rq !== 'm') return null;
  return m < at && rngFor(usOf(w), 'keres', r.id, r.rd && r.stg === 'run' ? r.rd : r.day).f() < 1 - m / at ? 'req' : null;
}
/** Az újraszámlálás eredménye: ugyanaz a számlálás egy kis eltéréssel; a győztes csak akkor változik, ha a különbség az eltérésen belül volt. */
function recounted(w: World, r: UsRace): UsResult {
  const us = usOf(w), x = ext(us).to[r.id] ?? [0, 0]; clean(w, r); const C = runners(r, 'gen').filter((c) => c.g !== undefined), s = C.map((c) => c.g!), o = order(s);
  if (C.length > 1) { const e = rngFor(us, 'recount', r.id, r.day).n(0, RECOUNT_SD), m = (r.rc?.m ?? s[o[0]] - s[o[1]]) + e, mid = (s[o[0]] + s[o[1]]) / 2; s[o[0]] = mid + m / 2; s[o[1]] = mid - m / 2; C[o[0]].g = r4(s[o[0]]); C[o[1]].g = r4(s[o[1]]); }
  delete ext(us).to[r.id]; return result(w, r, C, s, x[0], x[1] === 1);
}
/** A verseny végleges eredménye. `first`: a győztes a lista első eleme (arányos elosztásnál nem a legnagyobb arányú). */
function result(w: World, r: UsRace, C: readonly UsCand[], s: readonly number[], to: number, run: boolean, first = false): UsResult {
  const us = usOf(w), o = order(s), b = first ? 0 : o[0], W = C[b], m = C.length < 2 ? 1 : first ? s[b] : s[o[0]] - s[o[1]], h = prior(us, r, W.p), inc = r.c.find((c) => c.inc && c.out === undefined), np = !raceRules(w, r.of).partisan;
  // pártonkívüli tisztség eredményében nem áll párt: a jelöltek saját kötődése csak a számítás bemenete
  const sh = o.slice(0, 4).map((i): [PartyId, number] => [np ? NONPART : C[i].pa, r4(s[i])]), v = valence(w, r, W, 'gen').parts, base = !np && r.st < 51 && us.env.top.includes(W.pa) ? (W.pa === us.env.top[0] ? 1 : -1) * (2 * twoWay(w, r.u) - 1) : undefined;
  const why = [base === undefined ? `a győztes aránya ${pct(s[b])}` : `az egység várható különbsége névtelen jelöltekkel ${pp(base)} a győztes pártja javára`];
  if (C.length < 2) why.push('1 jelölt indult'); else if (v.inc) why.push(`a hivatalban lévő többlete kb. ${pp(v.inc / 2)}`); else if (inc && inc !== W && inc.g !== undefined) why.push(`a hivatalban lévő aránya ${pct(inc.g)}`); else if (inc && inc !== W && inc.pr !== undefined) why.push(`a hivatalban lévő az előválasztáson esett ki ${pct(inc.pr)} aránnyal`); else why.push(`nyitott hely, ${C.length} jelölt`);
  why.push(`részvétel ${pct(to)}`); if (isFict(W.p) && Math.abs((v.q ?? 0) + (v.fit ?? 0)) > 0.04) why.push(`a jelölt ereje és iránya kb. ${pp(((v.q ?? 0) + (v.fit ?? 0)) / 2)}`);
  const x: UsResult = { d: w.day, of: r.of, lv: r.lv, st: r.st, w: W.p, wp: np ? NONPART : W.pa, sh, m: r4(m), to: r4(to), inc: W.inc ? 'w' : r.c.some((c) => c.inc && c.out === undefined) ? 'l' : 'o', why: why.slice(0, CAPS.why) };
  const p = person(us, W.p); if (p) { x.wn = p.n; if (p.fic) x.fic = 1; } if (!np && h !== undefined && h !== W.pa && h !== UNKNOWN && h !== NONPART && W.pa !== UNKNOWN && W.pa !== NONPART) x.flip = [h, W.pa];
  if (r.sp) x.sp = 1; if (run) x.run = 1; if (r.rc) x.rc = 1; return x;
}
/** A hely eddigi pártja (üres helynél az utolsó betöltőé, ha ismert); összevont körzetben a győztes hivatalban lévő saját helyéé, különben az elsőé. */
function prior(us: UsState, r: UsRace, win: Pid): PartyId | '' | undefined { const L = heldBy(us, r.of, r.day, r.sp === 1), at = L.find((x) => holds(us, win, x)) ?? L[0]; if (at === undefined || !exists(us, at)) return undefined; const h = holder(us, at); if (!h) return undefined; return h.h || h.p ? h.p : undefined; }
/** A hivatalban lévő vereségének súlya a naplóban: a választási nap sok bejegyzése közül a korlát elérésekor (types.ts: CAPS) a változást nem hozó győzelmek hullanak ki előbb. */
const LOST_WT = 0.47;
const LOGK = (r: UsRace): LogKind => { const k = kindOf(r.of); return r.sp ? 'elect.special' : k === 'S' ? 'elect.senate' : k === 'H' || k === 'D' ? 'elect.race' : k === 'G' ? 'st.gov' : KIND_LOG[k] ?? 'st.off'; };
/** A tömegesen is eldönthető helyek naplófajtája (elect-local.ts, seats.ts: ugyanez a felosztás). */
const KIND_LOG: Partial<Record<OfficeKind, LogKind>> = { M: 'lo.mayor', CC: 'lo.council', CB: 'lo.county', CE: 'lo.county', SH: 'lo.sheriff', DA: 'lo.da', SB: 'lo.school', SU: 'st.leg', SL: 'st.leg' };

/**
 * A lezárt eredmény következményei: bejegyzés az eredmények közé, pályaállomások, a győztes felvétele a megválasztottak közé a hivatalba lépés napjával (seats.ts: elect),
 * naplóbejegyzések (log.ts: personEvent), `elected` értesítés. A vesztes hivatalban lévő a megbízatása végén távozik.
 */
export function conclude(w: World, r: UsRace, res: UsResult): void {
  if (r.stg === 'done') return;
  const us = usOf(w), k = kindOf(r.of), W = r.c.find((c) => c.p === res.w); if (!W) throw new Error('a győztes nem jelöltje a versenynek: ' + r.id);
  const np = res.wp === NONPART, mill = Math.round(res.m * 1000), p = !np && alive(us, W.pa) ? [W.pa] : [], ran = r.c.filter((c) => c.inc && c.out === undefined), D = r.rd !== undefined && res.run ? r.rd : r.day;
  for (const c of r.c) delete c.w; W.w = 1; r.stg = 'done'; delete ext(us).to[r.id];
  // a beiktatás napja: a rendes ciklus kezdete; időközi választásnál a választás utáni nap (a kongresszusi hely a hitelesítés után azonnal betölthető), ha a rendes ciklus nem kezdődik előbb
  const t0 = r.sp ? specialStart(w, r) : termStart(w, r.of, r.day), at = Math.max(w.day, t0);
  const appointed = W.inc && holder(us, heldBy(us, r.of, r.day, r.sp === 1)[0])?.by === 'app';
  station(w, W.p, W.inc && !appointed ? 'R' : 'E', r.of, W.inc && !appointed ? undefined : mill, D);
  for (const c of r.c) if (c !== W && c.g !== undefined && c.out === undefined) { station(w, c.p, 'D', r.of, undefined, D); if (isFict(c.p)) bump(w, c.p, { fame: 0.03 }); }
  if (isFict(W.p)) bump(w, W.p, { fame: 0.05 });
  // pártonkívüli polgármesteri tisztségnél a kitalált győztes pártkötődése a sajátja marad, a hely viszont pártonkívüli
  elect(w, { d: at, of: r.of, h: W.p, p: np && isFict(W.p) ? NONPART : W.pa, by: 'el', src: 'sim', m: res.m });
  us.el.res.push(res); if (us.el.res.length > CAPS.res) pruneRes(us);
  // napló: szenátusi és kormányzói eredmény mindig, máshol a fordulat, a hivatalban lévő veresége és az időközi választás
  const big = k === 'S' || k === 'G', lk = LOGK(r);
  if (big || res.flip || res.inc === 'l' || r.sp || k === 'M' || ran.some((x) => x !== W && x.g !== undefined)) {
    const fx = res.flip ? [`a hely pártja változik; különbség ${pct(res.m)}`] : [`a győztes különbsége ${pct(res.m)}`];
    personEvent(w, 'won', W.p, r.of, { why: res.why, fx, k: lk, ...logU(r), p, wt: big ? 0.55 + (res.flip ? 0.1 : 0) : 0.35 + (res.flip ? 0.1 : 0) });
    for (const x of ran) if (x !== W && x.g !== undefined) personEvent(w, 'lost', x.p, r.of, { why: [`a választáson ${pct(x.g)} szavazott rá`, `a győztes különbsége ${pct(res.m)}`], k: lk, ...logU(r), p: !np && alive(us, x.pa) ? [x.pa] : [], wt: big ? 0.5 : LOST_WT });
  }
  tally(w, k, { ran: ran.length > 0 || r.c.some((c) => c.inc), won: res.inc === 'w', flip: !!res.flip, unc: res.sh.length < 2, sp: r.sp === 1 });
  // a lezárt versenyben csak a szavazás résztvevői maradnak: az előválasztás kiesettjeit a személytár elengedheti (types.ts: CAPS)
  r.c = r.c.filter((c) => c.g !== undefined || c.inc);
  schedule(w, w.day + CERT_DAYS, 'cert', r.id); note(w, 'elected', r.of);
}
/** Időközi választás győztesének hivatalba lépése: kongresszusi helyen két héttel a választás után, de legkésőbb a rendes ciklus kezdetén; másutt a tisztség rendje szerint (modellfeltevés: a hitelesítés ideje). */
function specialStart(w: World, r: UsRace): number {
  const us = usOf(w), k = kindOf(r.of), t = termStart(w, r.of, r.day), h = exists(us, r.of) ? holder(us, r.of) : null;
  if (k === 'H' || k === 'D' || k === 'S') return Math.min(t, w.day + 14); return known(h) ? t : Math.min(t, w.day + 14);
}
/** Számlálók a mérésekhez (`us.log.s`): indult, nyert, nyitott, pártot váltott, ellenjelölt nélküli helyek tisztségfajtánként. */
function tally(w: World, k: string, x: { ran: boolean; won: boolean; flip: boolean; unc: boolean; sp?: boolean }): void { const s = x.sp ? 'race.sp.' : 'race.'; count(w, s + 'n.' + k); if (x.ran) count(w, s + 'run.' + k); else count(w, s + 'open.' + k); if (x.won) count(w, s + 'win.' + k); if (x.flip) count(w, s + 'flip.' + k); if (x.unc) count(w, s + 'unc.' + k); }
/** Az eredmények ritkítása: kötegben, a korlát négyötödéig; a fordulatok és a magasabb tisztségek maradnak, ezen belül a frissebbek. */
function pruneRes(us: UsState): void {
  const sc = (x: UsResult): number => RUNG[kindOf(x.of)] + (x.flip ? 2 : 0) + (x.inc === 'l' ? 1 : 0) + (x.sp ? 0.5 : 0), now = us.el.res[us.el.res.length - 1].d, s = Float64Array.from(us.el.res, (x) => sc(x) - (now - x.d) / 1461), a = Array.from(s, (_, i) => i).sort((x, y) => s[y] - s[x] || y - x), keep = new Uint8Array(a.length); for (let j = Math.min(a.length, Math.floor(CAPS.res * 0.8)) - 1; j >= 0; j--) keep[a[j]] = 1;
  us.el.res = us.el.res.filter((_, i) => keep[i] === 1);
}

/** A tisztségviselő eredetének jele (cols.ts: ORIGIN) a pályája alapján: a megadott hely előtt legutóbb betöltött választott tisztsége; ilyen híján a közéleten kívülről érkezett. */
export function originSign(us: UsState, pid: Pid, of: OfficeKey): string { const car = person(us, pid)?.car ?? []; for (let i = car.length - 1; i >= 0; i--) if ('ERAS'.includes(car[i][1]) && car[i][2] !== of) return SIGN[kindOf(car[i][2])] ?? '-'; return '-'; }
const SIGN: Partial<Record<OfficeKind, string>> = { CC: 'c', CB: 'b', SB: 's', M: 'm', CE: 'e', SH: 'e', DA: 'e', SL: 'l', SU: 'u', G: 'w', LG: 'w', AG: 'w', SS: 'w', TR: 'w', AU: 'w', SP: 'w', H: 'h', D: 'h', S: 'h' };

// ================================================================ tömegesen eldöntött helyek
/** Tömegesen eldöntött hely bemenete: a hely kulcsa, a területi egység, a jelenlegi betöltő pártkódja és megválasztásának éve (0 = nincs adat), eredete, nyitott-e; `v`: a hely saját eltérése az egység alapértékétől (log-esély a `top[0]` javára; pl. egy városi kerületé); `at`: a hivatalban lévő mostani helye, ha új beosztásnál eltérhet (`heirAt`). */
export interface BatchSeat { of: OfficeKey; u: string; ch: string; y: number; o: string; open?: boolean; v?: number; at?: OfficeKey }
/** Kimenet: az új pártkód, a megválasztás éve (változatlan, ha a hivatalban lévő maradt), eredet, áramlat, a különbség a győztes javára, és hogy mi történt (`k`: megtartotta, új tag azonos pártból, pártot váltott a hely, jelölésért vívott küzdelemben cserélődött); `ran`: a hivatalban lévő újra indult. */
export interface BatchOut { ch: string; y: number; o: string; cu: string; m: number; k: 'hold' | 'new' | 'flip' | 'prim'; ran?: 1 }
/** A kulcs `a`…`b` közötti számjegyeiből álló szám (NaN, ha nem szám). */
const unitNo = (of: OfficeKey, a: number, b: number): number => { let n = 0; for (let i = a; i < b; i++) { const q = of.charCodeAt(i) - 48; if (q < 0 || q > 9) return NaN; n = 10 * n + q; } return n; };
/** A helyi tisztség tagállama a sorszámából (a tömeges számítás gyors útja). */
const stLocal = (k: OfficeKind, i: number): number => (k === 'M' || k === 'CC' ? placeCol('st') : k === 'SB' ? schoolCol('st') : countyCols().st)[i] ?? -1;
const LOCAL = new Set<OfficeKind>(['CE', 'SH', 'DA', 'CB', 'M', 'CC', 'SB']);
/** Pártonkívüli versenyben induló, tömbhöz nem sorolt hivatalban lévő újraválasztási esélye (modellfeltevés; a csomagban nincs helyi sor). */
const NP_KEEP = 0.88;
interface Kind { k: OfficeKind; st: number; lim: number; term: number; inc: number; ch: ReturnType<typeof chamber>; dist?: Int32Array; from: number; org: [number, number]; orig: readonly (readonly [string, number])[]; pr: number; gen: ReturnType<typeof raceRules>['gen']; thr: number; local: boolean }
/**
 * Sok egyszemélyes hely közös eldöntése egy választási napon: újraindulás (életkor a lappangó személy számolt születési évéből, megbízatás hossza, cikluskorlát),
 * jelölésért vívott küzdelem, általános választás (voters.ts: resolveMany a hivatalban lévők többletével), ellenjelölt nélküli helyek. Személyt nem hoz létre.
 * A magasabb tisztségre induló lappangó betöltő helye megnyílik (a race.ts `emerge` jelzi: a tárolttá vált személy korábbi helye a következő tömeges választáson nyitott).
 *
 * A két nagy tömbön kívüli pártok ott versenyeznek, ahol a tagállami várható arányuk eléri a `THIRD` küszöböt (a területeken mindig). `m` = 1: ellenjelölt nélküli győzelem.
 */
export function batch(w: World, seats: readonly BatchSeat[], o: { day: number; kind: 'mid' | 'pres' | 'odd' | 'sp' | 'local'; partisan: boolean }): BatchOut[] {
  const us = usOf(w), n = seats.length, T = us.env.top, B: Bat = {
    w, us, n, day: o.day, y: yearOf(o.day), partisan: o.partisan, ch0: chOf(us, T[0]), ch1: chOf(us, T[1]), S: columns(seats), K: new Array<Kind>(n), no: new Int32Array(n), seed: new Uint32Array(n), run: new Uint8Array(n), firm: new Uint8Array(n),
    kinds: new Map(), last: undefined, head: '', cus: new Map(), lost: undefined, bodies: undefined,
  };
  const v = new Float64Array(n), units: UnitKey[] = new Array(n); prepare(B, units, v);
  const p = spread(w, units, v, { kind: o.kind === 'pres' ? 'mid' : o.kind, day: o.day }), out: BatchOut[] = new Array(n), strong = o.partisan ? thirds(w, us, B.K) : [], groups = new Map<string, number[]>();
  outcomes(B, units, p, strong, groups, out);
  for (const g of [...groups.keys()].sort()) shareOut(B, groups.get(g)!, g, p, out); return out;
}
/** A tömeges eldöntés munkaadatai egy hívás idejére. A ciklusai külön, kis függvényekben állnak, és a hívónként eltérő alakú bemeneteket egyetlen helyen (`columns`) olvassák ki: így a fordító a ritkán futó, hosszú ciklusokat külön-külön, kevés újrafordítással gyorsítja. */
interface Bat {
  w: World; us: UsState; n: number; day: number; y: number; partisan: boolean; ch0: string; ch1: string; S: Cols; K: Kind[]; /** a kulcs utolsó száma (kamarai hely, körzet, testületi hely) */ no: Int32Array; seed: Uint32Array; run: Uint8Array; firm: Uint8Array;
  kinds: Map<string, Kind>; /** az egymást követő helyek jellemzően azonos fajtájúak és tagállambeliek */ last: Kind | undefined; head: string; cus: Map<string, number[]>; /** csak akkor számolódnak, ha van nem nyitott hely */ lost: Left | undefined; bodies: boolean | undefined;
}
/** A helyek bemenete oszloponként. */
interface Cols { of: OfficeKey[]; u: UnitKey[]; ch: string[]; y: number[]; o: string[]; open: Uint8Array; v: (number | undefined)[]; at: (OfficeKey | undefined)[] }
function columns(a: readonly BatchSeat[]): Cols {
  const n = a.length, S: Cols = { of: new Array(n), u: new Array(n), ch: new Array(n), y: new Array(n), o: new Array(n), open: new Uint8Array(n), v: new Array(n), at: new Array(n) };
  for (let i = 0; i < n; i++) { const s = a[i]; S.of[i] = s.of; S.u[i] = s.u; S.ch[i] = s.ch; S.y[i] = s.y; S.o[i] = s.o; if (s.open === true) S.open[i] = 1; S.v[i] = s.v; S.at[i] = s.at; } return S;
}
/** A hely fajtájának és tagállamának közös adatai (`c`, `d`: az első `:` és az azt követő `-` helye a kulcsban). */
function kindFor(B: Bat, of: OfficeKey, c: number, d: number): Kind {
  const last = B.last; if (last && !last.local && d === B.head.length && of.startsWith(B.head)) return last;
  const { w, us } = B, k = kindOf(of), local = LOCAL.has(k), st = local ? stLocal(k, unitNo(of, c + 1, d < 0 ? of.length : d)) : stOf(of.slice(c + 1, d < 0 ? undefined : d)); if (last && last.k === k && last.st === st) return last;
  const id = k + st, hit = B.kinds.get(id); B.head = d < 0 ? '!' : of.slice(0, d); if (hit) return (B.last = hit);
  const sys = raceRules(w, of), ch = k === 'SU' ? chamber(us, st, 'U') : k === 'SL' ? chamber(us, st, 'L') : undefined, T = us.env.top;
  const x: Kind = { k, st, lim: termLimit(w, of), term: Math.max(1, termYears(w, of)), inc: incK(us, k), ch, dist: ch ? seatDist(st, k === 'SU' ? 'U' : 'L') : undefined, from: termStart(w, of, B.day), org: [orgOf(us, st, T[0]), orgOf(us, st, T[1])], orig: origAt(st, ORIG[k] ?? ORIG_ST), pr: sys.gen === 'pr' ? sys.seats : 0, gen: sys.gen, thr: sys.runoffThr / 100, local }; B.kinds.set(id, x); return (B.last = x);
}
/** Újraindulás és a hivatalban lévők többlete (`v`), a helyek területi egysége (`units`). */
function prepare(B: Bat, units: UnitKey[], v: Float64Array): void {
  const { w, us, n, S, K, no, seed, run, firm, day, y, ch0, ch1 } = B, pre = hashOpen(`${us.seed}/tomeg/${day}/`), tmp = [0, 0, 0, 0], two = cdShares(w), rep = new Map<number, UnitKey>(); let who: Pid | undefined;
  for (let i = 0; i < n; i++) {
    const of = S.of[i], ch = S.ch[i], c = of.indexOf(':'), d = of.indexOf('-', c), q = (K[i] = kindFor(B, of, c, d)); units[i] = S.u[i]; seed[i] = hashClose(pre, of); no[i] = tail(of);
    // többmandátumos körzet: a körzet helyeinek közös szavazólapja van, ezért közös a körzeti eltérésük
    if (q.dist) { const e = q.dist[no[i]] ?? -1; if (e >= 0) { const id = q.k === 'SU' ? 2 * e : 2 * e + 1, u = rep.get(id); if (u === undefined) rep.set(id, units[i]); else units[i] = u; } }
    if (S.open[i] === 0 && ch !== EMPTY && ch !== NODATA && ch !== ABSENT && !isLeft(us, (B.lost ??= left(w, us)), S.at[i] ?? of)) {
      const named = NOMINATED.has(q.k); who = named ? undefined : !(B.bodies ??= bodyNames(us)) && BODY.has(q.k) ? '' : seatPid(us, q, of, no[i]);
      if (runs(w, us, q, of, S.at[i], S.y[i], no[i], day, y, h4(seed[i], 1, tmp)[0], two, who)) { run[i] = 1; if (named || isReal(who)) firm[i] = 1; v[i] = ch === ch0 || ch === 'A' ? q.inc : ch === ch1 || ch === 'B' ? -q.inc : 0; }
    }
    const x = S.v[i]; if (x !== undefined) v[i] += x;
  }
}
/** Az új tag áramlata a párt tagállami összetételéből sorsolva. */
function cuFor(B: Bat, st: number, id: PartyId, u: number): string {
  if (!B.partisan) return '.'; let party: UsState['par'][number] | undefined; for (const x of B.us.par) if (x.id === id) { party = x; break; } if (!party) return '.';
  const key2 = st + id; let c = B.cus.get(key2); if (!c) { let t = 0; B.cus.set(key2, (c = stateMix(B.us, st, id).map((z) => (t += z)))); } const t = u * (c[c.length - 1] || 1); for (let i = 0; i < c.length; i++) if (t < c[i]) return party.cur[i].id; return '.';
}
function make(B: Bat, i: number, chx: string, id: PartyId | '', m: number, up: number): BatchOut {
  const { S } = B, ch = S.ch[i], q = B.K[i], ran = B.run[i] === 1, same = chx === ch || (!B.partisan && (chx === 'A' ? ch === B.ch0 : chx === 'B' && ch === B.ch1)); let r: BatchOut;
  if (ran && same && (B.firm[i] === 1 || up >= UPSET)) r = { ch, y: S.y[i], o: S.o[i], cu: q.ch ? q.ch.c[B.no[i]] ?? '.' : '', m: r4(m), k: 'hold' };
  else { h4(B.seed[i], 2, MAKE); r = { ch: chx, y: B.y, o: pickW(q.orig, MAKE[0]), cu: id ? cuFor(B, q.st, id, MAKE[1]) : '.', m: r4(m), k: !same && ch !== NODATA && ch !== EMPTY ? 'flip' : ran ? 'prim' : 'new' }; }
  if (ran) r.ran = 1; return r;
}
/** A `make` sorsolásának munkatömbje (hívásonként újraírva). */
const MAKE = [0, 0, 0, 0];
/** Helyenként a győztes; az arányos listák helyei a `groups` csoportjaiba kerülnek (`shareOut`). `p`: a `top[0]` tömb aránya a hely egységében. */
function outcomes(B: Bat, units: readonly UnitKey[], p: Float64Array, strong: readonly (Strong | undefined)[], groups: Map<string, number[]>, out: BatchOut[]): void {
  const { w, us, n, S, K, no, seed, run, day, y, partisan, ch0, ch1 } = B, T = us.env.top, tmp = [0, 0, 0, 0]; let lastU = '', lastB: readonly number[] = [];
  for (let i = 0; i < n; i++) {
    const ch = S.ch[i], u = S.u[i], q = K[i]; h4(seed[i], 3, tmp);
    if (ch === ABSENT) { out[i] = { ch, y: S.y[i], o: S.o[i], cu: '.', m: 0, k: 'hold' }; continue; }
    if (q.pr > 0 && partisan) { const g = `${q.k}${q.st}/${Math.floor((no[i] - (q.k === 'H' ? 1 : 0)) / q.pr)}`, a = groups.get(g); if (a) a.push(i); else groups.set(g, [i]); continue; }
    let x = p[i]; if (units[i] !== u) x = expit(logit(x) + 0.12 * (tmp[3] - 0.5));
    if (!partisan) {
      // pártonkívüli verseny: a hivatalban lévő a helyi rend szerint marad vagy cserélődik; a tömbhöz húzás csak összesített becslés
      const A = q.local ? (x >= 0.5 ? 'A' : 'B') : NONPART, keep = run[i] === 1 && ch !== 'A' && ch !== 'B' && ch !== ch0 && ch !== ch1 && tmp[0] < NP_KEEP, z = make(B, i, keep ? ch : A, '', Math.abs(2 * x - 1), tmp[2]);
      if (keep && q.local && z.k === 'hold') z.ch = A; else if (run[i] === 1 && !q.local && !keep && z.k === 'hold') { z.k = 'new'; z.y = y; z.o = pickW(q.orig, tmp[1]); } out[i] = z; continue;
    }
    if (ch === IND && run[i] === 1 && tmp[0] < 0.85) { out[i] = make(B, i, IND, '', 0.1 + 0.3 * tmp[1], tmp[2]); continue; } // független hivatalban lévő: újraválasztási esély modellfeltevés (dokumentált sor nincs)
    // egy testület egymást követő helyei közös egységen osztoznak: a várakozásuk egyszer számolódik
    const Z = strong[q.st]; if (Z && u !== lastU) { lastB = baseShare(w, u, Z.ids); lastU = u; } const M = Z ? multi(us, Z, lastB, S.of[i], ch, x, q, run[i] === 1, day) : null; if (M) { out[i] = make(B, i, chOf(us, M[0]), M[0], M[1], tmp[2]); continue; }
    const top = x >= 0.5 ? 0 : 1, share = top ? x : 1 - x, [mid, sl] = UNC[q.k] ?? (q.local ? UNC_LOCAL : UNC_STATE), unc = tmp[1] < expit((mid + 0.05 * (0.6 - q.org[1 - top]) - share) / sl); // az `org` a gyengébb párt tagállami szervezete
    out[i] = make(B, i, top ? ch1 : ch0, T[top], unc ? 1 : Math.abs(2 * x - 1), tmp[2]);
  }
}
/** Arányos listák: a csoport helyei a pártok arányai szerint; a megtartott helyek a hivatalban lévőknél maradnak. */
function shareOut(B: Bat, a: number[], g: string, p: Float64Array, out: BatchOut[]): void {
  const { w, us, S, K, run } = B, T = us.env.top, q = K[a[0]], ids = [T[0], T[1], ...viable(w, q.st).filter((id) => !T.includes(id))], b = baseShare(w, 'st:' + q.st, ids); let x = 0; for (const i of a) x += p[i] / a.length;
  const two = b[0] + b[1], s = ids.map((id, i) => (i === 0 ? two * x : i === 1 ? two * (1 - x) : b[i] * dexp(rngFor(us, 'lista', g + id, B.day).n(0, RACE_SD)))), give = dhondt(s, a.length).map((i) => ids[i]), rest: number[] = [];
  for (const i of a) { const id = partyAt(us, S.ch[i]), j = id.k === 'party' && run[i] === 1 ? give.indexOf(id.id) : -1; if (j < 0) { rest.push(i); continue; } give.splice(j, 1); out[i] = make(B, i, S.ch[i], id.k === 'party' ? id.id : '', s[ids.indexOf(id.k === 'party' ? id.id : '')], 1); }
  rest.forEach((i, j) => { const id = give[j]; out[i] = make(B, i, chOf(us, id), id, s[ids.indexOf(id)], 0); });
}
/** A kulcs végén álló szám (kamarai hely, körzet, testületi hely, illetve az egység sorszáma). */
const tail = (of: OfficeKey): number => { let i = of.length - 1, n = 0, m = 1; for (; i >= 0; i--) { const q = of.charCodeAt(i) - 48; if (q < 0 || q > 9) break; n += q * m; m *= 10; } return i === of.length - 1 ? NaN : n; };
/** Az egységek aznapi állása egyszer számolva (egy testület helyei közös egységen osztoznak), helyenként a saját többlettel eltolva. */
function spread(w: World, units: readonly UnitKey[], v: Float64Array, o: { kind: VoteKind; day: number }): Float64Array {
  const at = new Map<UnitKey, number>(), uniq: UnitKey[] = [], ix = new Int32Array(units.length); for (let i = 0; i < units.length; i++) { if (i > 0 && units[i] === units[i - 1]) { ix[i] = ix[i - 1]; continue; } let j = at.get(units[i]); if (j === undefined) { at.set(units[i], (j = uniq.length)); uniq.push(units[i]); } ix[i] = j; }
  const p = resolveMany(w, uniq, o), L = new Float64Array(p.length), q = new Float64Array(v.length); for (let i = 0; i < L.length; i++) L[i] = logit(p[i]); for (let i = 0; i < q.length; i++) q[i] = expit(L[ix[i]] + v[i]); return q;
}
/** A kongresszusi körzetek várható aránya tagállamonként (a térképréteg gyors számításából; a részletezettséghez és a hivatalban lévő döntéséhez elég pontos becslés, a szavazás eredményét nem érinti). */
function cdShares(w: World): (st: number, d: number) => number { const by: Float32Array[] = []; return (st, d) => { const a = (by[st] ??= leanLayer(w, 'cd', st)); return (1 + (a[d - 1] ?? 0)) / 2; }; }
/** Azok a tömörített vagy névvel nyilvántartott helyek, amelyek betöltője magasabb tisztségért indult (a követett versenyek jelöltjeiből). */
const LEFT = new WeakMap<UsState, { d: number; sv: number; n: number; r: number; s: Left }>();
/** Hely → `true`: biztosan megnyílik; különben a helyről indult tárolt személyek lappangó kulcsai: a hely akkor nyílik meg, ha a betöltője még ma is egyikük (a betöltő kiolvasása drága, ezért csak a kérdezett helyen történik; a tisztségek az `sv` számláló léptetése nélkül nem változnak). */
type Left = Map<OfficeKey, true | Pid[]>;
const isLeft = (us: UsState, L: Left, of: OfficeKey): boolean => { const x = L.get(of); if (x === undefined) return false; if (x === true) return true; const h = holder(us, of)?.h; return h !== undefined && x.includes(h); };
const noteLeft = (L: Left, p: UsPerson, of: OfficeKey): void => { if (p.of !== undefined && p.of !== of) L.set(p.of, true); const at = seatOf(p); if (!at || at === of) return; const x = L.get(at); if (x === undefined) L.set(at, [p.lk!]); else if (x !== true) x.push(p.lk!); };
/**
 * A hely betöltője más tisztségért indult (akkor is, ha ott már kiesett vagy visszalépett), vagy máshová megválasztva hivatalba lépésre vár: a saját helyéért nem jelöltette magát, ezért a hely nyitott.
 * A követett versenyek és a Képviselőház tömeges helyei ezt a `standAt` útján kérdezik; a tagállami törvényhozások és az egész tagállamra szóló tisztségek tömeges döntése (elect-state.ts) ezzel a függvénnyel.
 */
export const seatLeft = (w: World, of: OfficeKey): boolean => { const us = usOf(w), m = DAY_LEFT.get(us); return isLeft(us, left(w, us), of) || (!!m && m.d === w.day && isLeft(us, m.s, of)); };
/**
 * A választás napjának elején rögzített kép arról, mely helyek betöltői indultak más tisztségért. A nap folyamán lezárt versenyekből az előválasztás kiesettjei lekerülnek (`conclude`), ezért a később sorra kerülő
 * tömeges döntés a reggeli képből is kérdez: enélkül a máshol kiesett tagot a saját helyén csendben újraválasztaná. Nem része az állapotnak: a napi lépésen belül keletkezik, és csak aznap érvényes.
 */
const DAY_LEFT = new WeakMap<UsState, { d: number; s: Left }>();
const leftNow = (w: World, us: UsState): boolean => { const o = LEFT.get(us); return !!o && o.d === w.day && o.sv === us.sv && o.n === us.ppl.n && o.r === us.el.races.length; };
function left(w: World, us: UsState): Left {
  if (leftNow(w, us)) return LEFT.get(us)!.s;
  const s: Left = new Map(); for (const r of us.el.races) for (const c of r.c) { if (c.inc || !isFict(c.p)) continue; const p = person(us, c.p); if (p) noteLeft(s, p, r.of); }
  // a már máshová megválasztott vagy kinevezett, hivatalba lépésre váró személyek helye is nyitott
  for (const e of us.nx) { const p = isFict(e.h) ? person(us, e.h) : undefined; if (p) noteLeft(s, p, e.of); } LEFT.set(us, { d: w.day, sv: us.sv, n: us.ppl.n, r: us.el.races.length, s }); return s;
}
/** A lappangó kulcs helye (`~<tisztségkulcs>@<év>`), ha tisztségviselői kulcs. */
const seatOf = (p: UsPerson): OfficeKey | '' => { const k = p.lk; if (!k || k.startsWith('~c:')) return ''; return k.slice(1, k.lastIndexOf('@')); };
const BORN = new WeakMap<UsState, { seed: string; m: Map<number, Int16Array> }>();
/** Ennyi sorszámig őrzi meg a `born` egy tisztségfajta (kamaránál: egy tagállami kamara) betöltőinek születési évét; efölött minden kérdésnél számol. */
const BORN_LEG = 512, BORN_LOCAL = 40000;
/**
 * Lappangó személy (`latentKey(of, y)`) születési éve; csak a kulcs és a `us.seed` függvénye, ezért megőrizhető (egy tag több egymást követő választáson szerepel). A tár tisztségfajtánként és (kamaránál) tagállamonként
 * egy tömb, a hely sorszáma (`no`) szerint a legutóbb kérdezett megválasztási év és a hozzá tartozó születési év: a kulcs szövege csak új évnél készül el.
 */
function born(us: UsState, of: OfficeKey, q: Kind, no: number, y: number): number {
  const n = q.local ? BORN_LOCAL : BORN_LEG; if (!(no >= 0 && no < n && y > 0 && y < 32768)) return latentBirth(us, latentKey(of, y), q.k, y);
  let o = BORN.get(us); if (!o || o.seed !== us.seed) BORN.set(us, (o = { seed: us.seed, m: new Map() })); const id = 64 * KINDS_OF.indexOf(q.k) + (q.local ? 0 : q.st); let a = o.m.get(id); if (!a) o.m.set(id, (a = new Int16Array(2 * n)));
  if (a[2 * no] !== y) { a[2 * no + 1] = latentBirth(us, latentKey(of, y), q.k, y); a[2 * no] = y; } return a[2 * no + 1];
}
/** Helyi testületi tag átlagos életkora a megválasztásakor (people.ts: AGE – ugyanaz a modellfeltevés): a sok ezer testületi helynél a nem indulás esélye ezzel számol, nem a tag egyéni születési évével. */
const BODY_AGE = 46, BODY = new Set<OfficeKind>(['CB', 'CC', 'SB']);
/** A névvel követhető, pártjelöléses tisztségek: a hivatalban lévő a jelölést csak követett versenyben veszítheti el (a megnyitáskor sorsolt kihívóval, az előválasztás napján). */
const NOMINATED = new Set<OfficeKind>(['H', 'D', 'S', 'G', 'LG', 'AG', 'SS']);
/** Van-e név szerint nyilvántartott helyi testületi tag (a legtöbb világban nincs: ekkor helyenként nem kell keresni). */
const bodyNames = (us: UsState): boolean => { for (const k in us.loc.h) if (k.charCodeAt(0) !== 77) return true; return false; };
/** A tömegesen eldöntött hely névvel nyilvántartott betöltője ('' = lappangó vagy nem ismert). */
function seatPid(us: UsState, q: Kind, of: OfficeKey, no: number): Pid {
  if (q.ch) return q.ch.h[no] ?? ''; if (q.k === 'CE' || q.k === 'SH' || q.k === 'DA') return us.cty.h[no]?.[q.k] ?? '';
  if ((TRACKED.has(q.k) && (q.k !== 'M' || no < us.loc.city.length)) || q.k === 'TR' || q.k === 'AU' || q.k === 'SP') { const h = holder(us, of)?.h ?? ''; return isLatent(h) || h === UNKNOWN ? '' : h; } return us.loc.h[of] ?? '';
}
/** Indul-e újra a hely betöltője tömeges eldöntésnél (ugyanaz a szabály, mint a követett versenyeknél, a hely oszlopaiból; a lappangó személy születési évét csak akkor számolja ki, ha a sorsolás miatt számíthat). `at`, `y0`: a `BatchSeat` `at` és `y` mezője; `who`: a hely névvel nyilvántartott betöltője, ha a hívó már kiolvasta (`seatPid`). */
function runs(w: World, us: UsState, q: Kind, of: OfficeKey, at: OfficeKey | undefined, y0: number, no: number, day: number, y: number, u: number, two: (st: number, d: number) => number, who?: Pid): boolean {
  const trk = TRACKED.has(q.k) && (q.k !== 'M' || no < us.loc.city.length); // a közép- és kisvárosok polgármestere tömörített hely
  if (trk && exists(us, at ?? heldBy(us, of, day)[0] ?? of)) { const x = q.k === 'H' ? two(q.st, no) : undefined; return (at !== undefined ? standAt(w, at, of, day, x, true, false) : standing(w, of, day, x, true)).runs; } const pid = who ?? seatPid(us, q, of, no);
  if (isReal(pid)) return !realLeaves(w, pid, of, q.k === 'M' ? termStart(w, of, day) : q.from) && realCanRun(w, pid, of);
  if (!pid && y0 <= 0) return false; // nem dokumentált betöltő: nincs hivatali előny
  if (q.lim > 0 && y0 > 0 && Math.floor((y - y0) / q.term + 1e-9) >= q.lim) return false;
  const p = pid ? person(us, pid) : undefined; if (p && (p.me || p.dead !== undefined || p.out !== undefined)) return p.me === 1;
  const ten = Math.max(0, y - (y0 || y)), top = quit(q.k, 99, ten, p?.ap ?? 50, p?.sc ?? 0, 0); if (u >= top) return true;
  const b = p ? p.b : BODY.has(q.k) ? (y0 || y) - BODY_AGE : born(us, of, q, no, y0); return u >= quit(q.k, y - b, ten, p?.ap ?? 50, p?.sc ?? 0, 0);
}
/**
 * Harmadik párt várható aránya a hely saját egységében, amely fölött a tömeges választásokon is önálló versenyző (modellfeltevés: ez alatt egymandátumos többségi versenyben a dokumentált sorok szerint alig van harmadik
 * párti győztes). A `THIRD_ST` tagállami arány alatt a körzetenkénti számítás elmarad: a megyék közti vonzerő-különbségek mellett ennyi alatt egyetlen egységben sem éri el a küszöböt (csak számítási költséget takarít meg).
 */
const THIRD = 0.12, THIRD_ST = 0.03;
interface Strong { ids: PartyId[]; pos: (readonly number[])[] }
function thirds(w: World, us: UsState, K: readonly Kind[]): (Strong | undefined)[] {
  const out: (Strong | undefined)[] = [], T = us.env.top, seen = new Set<number>(), rest = live(us).filter((p) => !T.includes(p.id)), wide = rest.every((p) => p.only === undefined) ? [...T, ...rest.map((p) => p.id)] : null; // `wide`: minden tagállamban ugyanaz a mezőny
  let last: Kind | undefined; for (const q of K) { if (q === last) continue; last = q; if (q.st < 0 || seen.has(q.st)) continue; seen.add(q.st); const ids = wide ?? [...T, ...rest.filter((p) => p.only === undefined || p.only === q.st).map((p) => p.id)], s = baseShare(w, 'st:' + q.st, ids); if (!s.some((v, i) => i > 1 && v >= THIRD_ST)) continue; const use = ids.filter((_, i) => i < 2 || s[i] > 0.005); out[q.st] = { ids: use, pos: use.map((id) => us.par.find((p) => p.id === id)!.pos) }; }
  return out;
}
/**
 * Többpárti verseny egy tömegesen eldöntött helyen: várható arányok, egyenkénti eltérés, hivatali előny, majd a hely választási rendje szerinti leszámolás (stratégiai átpártolás a rend mértékével, rangsorolásos kiesés,
 * küszöb alatt vagy kétfős továbbjutásnál második forduló). Visszaadja a győztest és a különbséget; `null`, ha a hely egységében egyik kis párt sem számottevő. `b`: a `Z.ids` pártok várható aránya a hely egységében.
 */
function multi(us: UsState, Z: Strong, b: readonly number[], of: OfficeKey, ch: string, x: number, q: Kind, inc: boolean, day: number): [PartyId, number] | null {
  if (!b.some((v, i) => i > 1 && v >= THIRD)) return null; const two = b[0] + b[1], cur = partyAt(us, ch), v = b.map((z, i) => (i === 0 ? two * x : i === 1 ? two * (1 - x) : z * dexp(rngFor(us, 'harmadik', of + Z.ids[i], day).n(0, RACE_SD) + (inc && cur.k === 'party' && cur.id === Z.ids[i] ? q.inc : 0))));
  let t = 0; for (const z of v) t += z; let d = desert(v.map((z) => z / t), Z.pos, q.gen); if (q.gen === 'rcv') { const R = ranked(d, Z.pos); d = R[R.length - 1]; }
  let o = order(d); if (q.gen === 'top2' || ((q.gen === 'runoff' || q.gen === 'jungle') && d[o[0]] < q.thr)) { d = secondRound(d, Z.pos, o[0], o[1]); o = order(d); } return [Z.ids[o[0]], d[o[0]] - d[o[1]]];
}
/**
 * Egy névvel követett tisztség (H, D, S, G, LG, AG, SS, nagyvárosi M) tömegesen kapott eredményének átvezetése: állomások, a megválasztott felvétele a hivatalba lépés napjára. Az új tag a követett versenyekkel
 * azonos forrásból érkezik (`bring`: a pályalépcső alsóbb fokairól vagy a közéleten kívülről). A tömörített helyeket a hívó írja a seats.ts oszlopfüggvényeivel.
 */
export function settle(w: World, s: BatchSeat, x: BatchOut, day: number): void {
  const us = usOf(w), of = s.of, at = s.at ?? heldBy(us, of, day)[0], h = at !== undefined && exists(us, at) ? holder(us, at) : null, st = stOfOffice(of), d = Math.max(w.day, termStart(w, of, day)), k = kindOf(of), ran = x.ran === 1;
  if (x.k === 'hold' && h && known(h)) { let pid = h.h; if (isLatent(pid)) pid = promote(w, pid, { st, party: h.p === NONPART || h.p === UNKNOWN ? '' : h.p }).id; station(w, pid, h.by === 'app' ? 'E' : 'R', of, h.by === 'app' ? Math.round(x.m * 1000) : undefined, day); elect(w, { d, of, h: pid, p: h.p, by: 'el', src: 'sim', m: x.m }); }
  else {
    if (h && ran && !isLatent(h.h)) defeat(w, h.h, at!, x, day, partyAt(us, s.ch).k === 'party' ? h.p : '');
    const c = partyAt(us, x.ch), party: PartyId | '' = c.k === 'party' ? c.id : x.ch === 'A' ? us.env.top[0] : x.ch === 'B' ? us.env.top[1] : '';
    // az új tag a követett versenyekkel azonos forrásból: a pályalépcső alsóbb fokairól vagy a közéleten kívülről érkezik
    const got = bring(w, of, party, 1, day, dayPool(w, us), 'tomeg')[0], p = got ? person(us, got)! : promote(w, latentKey(of, x.y), { st, party, ...cuOf(party && x.cu !== '.' ? x.cu : undefined) });
    station(w, p.id, 'E', of, Math.round(x.m * 1000), day); elect(w, { d, of, h: p.id, p: party, by: 'el', src: 'sim', m: x.m }); if (x.k === 'prim') count(w, 'race.prim.' + k);
  }
  tally(w, k, { ran, won: x.k === 'hold', flip: x.k === 'flip', unc: x.m === 1 }); note(w, 'elected', of);
}
/** A jelölési vereség napja tömeges eldöntésnél: a tagállam előválasztásának (illetve második fordulójának) napja a választás évében, ha az a szavazás elé esik, különben hat héttel a szavazás előtt (a versenyek megnyitásával azonos szabály). */
export function nominationDay(w: World, st: number, day: number): number { const D = primaryDates(w, st, yearOf(day)), d = D.r > 0 && D.r <= day - 14 ? D.r : D.d; return d > 0 && d <= day - 21 ? d : day - 42; }
/** A tömegesen eldöntött helyen alulmaradt, névvel nyilvántartott betöltő állomása és (valós személynél mindig) semleges bejegyzése. Előválasztási vereség napja az előválasztásé. */
export function defeat(w: World, pid: Pid, of: OfficeKey, x: Pick<BatchOut, 'k' | 'm'>, day: number, party: PartyId | '' = '', o: { u?: string; k?: LogKind } = {}): void {
  const us = usOf(w), prim = x.k === 'prim', st = stOfOffice(of), k = kindOf(of); station(w, pid, prim ? 'P' : 'D', of, undefined, prim ? nominationDay(w, st, day) : day); if (!isReal(pid)) return;
  personEvent(w, prim ? 'primlost' : 'lost', pid, of, { why: prim ? [WHY.primlost] : [`a győztes előnye ${pct(x.m)}`], u: o.u ?? (k === 'M' ? unitFor(of) : USPS[st]), k: o.k ?? (k === 'H' || k === 'D' ? 'elect.race' : k === 'S' ? 'elect.senate' : k === 'G' ? 'st.gov' : k === 'M' ? 'lo.mayor' : 'st.off'), p: party && alive(us, party) ? [party] : [], wt: RUNG[k] >= 3 ? LOST_WT : 0.35 });
}
/** Egy választási nap tömeges eredményeinek közös jelöltforrása: a foglalt személyek köre a nap folyamán csak bővül, ezért elég a hivatalba lépésre várókkal kiegészíteni. Csak a futó lépésen belül él (hooks.ts: stepNo): lépésen kívüli hívás mindig friss készletet kap, így egy mentett és visszatöltött világ ugyanazt a személyt adja. */
const DAY_POOL = new WeakMap<UsState, { day: number; step: number; P: Pool; /** az `us.sv` és az `ENTERED` a legutóbbi kiegészítéskor: változatlanul sem új váró, sem új jelölt nincs */ sv: number; ent: number; /** a költözések száma (people.ts: setHome) a tartalék (`Pool.bench`) felépülésekor */ home: number }>();
function dayPool(w: World, us: UsState): Pool { const step = stepNo(); if (!step) return pool(us); let o = DAY_POOL.get(us); if (!o || o.day !== w.day || o.step !== step) DAY_POOL.set(us, (o = { day: w.day, step, P: pool(us), sv: us.sv, ent: ENTERED, home: homeStamp(us) })); else { if (o.home !== homeStamp(us)) { o.home = homeStamp(us); delete o.P.bench; } if (o.sv !== us.sv) { o.sv = us.sv; for (const e of us.nx) o.P.busy.add(e.h); } if (o.ent !== ENTERED) { o.ent = ENTERED; for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (c.out === undefined) o.P.busy.add(c.p); } } return o.P; }
/** A verseny besorolása a felülethez a várható különbségből: biztos, valószínű, hajló, nyílt (a `top[0]` vagy a `top[1]` javára). */
export function rating(exp: number): 'safe0' | 'likely0' | 'lean0' | 'toss' | 'lean1' | 'likely1' | 'safe1' {
  const a = Math.abs(exp), s = exp >= 0 ? 0 : 1; if (a < 0.03) return 'toss'; return a < 0.07 ? (s ? 'lean1' : 'lean0') : a < 0.15 ? (s ? 'likely1' : 'likely0') : s ? 'safe1' : 'safe0'; // sávhatárok: a szokásos választási besorolások nagyságrendje (modellfeltevés)
}

// ================================================================ heti és napi lépés
/** A jelölési küzdelem heti állása egy versenyben: pártonként a jelöltek aránya az áramlatok tagállami súlya és a saját többletük szerint, és az esélytelen jelölt visszalépése. */
function standings(w: World, r: UsRace, next: number): void {
  const us = usOf(w), C = runners(r, 'prim'); let more = false; for (let i = 1; i < C.length && !more; i++) for (let j = 0; j < i; j++) if (C[j].pa === C[i].pa) { more = true; break; }
  if (!more) { for (const c of C) c.s = 1; return; } // pártonként egyetlen jelölt: nincs küzdelem
  const seen = new Set<PartyId | ''>(); for (const c of C) seen.add(c.pa);
  for (const id of seen) {
    const F = C.filter((c) => c.pa === id), P = us.par.find((p) => p.id === id); if (F.length === 1 || !P) { for (const c of F) c.s = 1; continue; }
    const mix = stateMix(us, r.st, id), on = Math.max(1, P.cur.filter((c) => c.end === undefined).length), s = F.map((c) => { const i = c.cu ? P.cur.findIndex((x) => x.id === c.cu) : -1; return Math.max(0.02, i >= 0 ? mix[i] : 1 / on) * dexp(surplus(w, r, c, true, true)); }); let t = 0; for (const v of s) t += v;
    F.forEach((c, i) => { c.s = r4(c.s === undefined ? s[i] / t : 0.6 * c.s + 0.4 * (s[i] / t)); });
    // legalább két jelölt marad; a kilátástalan kitalált jelölt a szavazás előtti hetekben visszalép (a játékos soha)
    if (F.length > 2 && next - w.day > 7) { const o = F.slice().sort((a, b) => a.s! - b.s! || (key(us, a.p) < key(us, b.p) ? -1 : 1))[0]; if (o.s! < 0.07 && isFict(o.p) && !o.inc && !person(us, o.p)?.me) withdraw(w, r, o.p, [`állása ${pct(o.s!)} a párt ${F.length} jelöltje között`]); }
  }
}
/** Heti lépés: a szavazás előtti 12 hétben (egy verseny minden második héten) az állás, az esélytelen kitalált jelöltek visszalépése, a kiesettek pótlása. Lapokat nem jár be. */
function week(w: World): void {
  const us = usOf(w), turn = Math.floor(w.day / 7) % 4, cds = cdShares(w), sts: number[] = []; tidy(w); let no = 0; // egy tagállam versenyei közös alapértéken osztoznak
  const refresh = (r: UsRace): void => { if (r.st >= 51) return; const t = parseOffice(r.of); outlook(w, r, t.k === 'H' && planAt(us, w.day) === planOf(us, r.day, r.sp === 1) ? cds(t.st, t.i) : r.u === 'st:' + r.st ? tilted(w, t.k, r.st, (sts[r.st] ??= twoWay(w, r.u))) : undefined); };
  for (const r of us.el.races) {
    no++; const step = no % 2 === turn % 2; if (!step && turn !== 0) continue; // egy verseny kéthetente lép (a fele-fele eltolva), a besorolás négyhetente, minden versenyé együtt frissül
    if (r.stg !== 'field' && r.stg !== 'gen') continue; const prim = r.stg === 'field' && r.pd !== undefined, next = prim ? r.pd! : r.day; if (next - w.day > 7 * WEEKS || next < w.day) continue;
    if (!step) { refresh(r); continue; }
    recheck(w, r); if (prim) standings(w, r, next);
    if (turn === 0) refresh(r);
  }
}
/** Napi lépés: az elmaradt döntések pótlása (a hívó modul hiányában), az időközi előválasztások a saját napjukon. Csendes napon csak a dátumokat nézi meg. */
function day(w: World): void {
  const us = usOf(w), d = w.day; if (us.on !== 1) shut(w); if (ymd(d).d === 1) for (const r of us.el.races.slice()) if (ahead(r)) recheck(w, r); // a havi életpálya-lépésben elhunyt vagy visszavonult jelöltek
  // az általános választás másnapján az előválasztások kiesettjei már nem hivatkozottak: a személytár ritkítása (people.ts)
  if (us.el.hist.at(-1)?.d === d - 1) prune(w);
  const R = us.el.races;
  for (let i = 0; i < R.length; i++) {
    const r = R[i]; if (r.stg === 'done') continue;
    if (r.stg === 'field' && r.pd !== undefined && (r.pd < d || (r.sp === 1 && r.pd === d))) decide(w, r, 'prim'); if (r.stg === 'prun' && (r.prd ?? 0) < d) decide(w, r, 'prun');
    if (r.day < d && ahead(r) && !lawful(w, r)) { cancel(w, r); i--; continue; }
    if (r.day < d && (r.stg === 'gen' || r.stg === 'field')) { const x = decide(w, r, 'gen'); if (x) conclude(w, r, x); }
  }
}
on('init', 'race', (w) => { const us = usOf(w); (us.x ??= {}).race = { to: {} }; openAll(w); });
on('load', 'race', (w) => { const us = usOf(w); (us.x ??= {}).race ??= { to: {} }; });
on('year', 'race', (w) => { openAll(w); });
on('week', 'race', week);
on('day', 'race', day);
on('due:gen', 'race', (w) => { const us = usOf(w); if (DAY_LEFT.get(us)?.d !== w.day) DAY_LEFT.set(us, { d: w.day, s: new Map(left(w, us)) }); });
on('due:runoff', 'race', (w, id) => { const r = raceById(usOf(w), id); if (!r || r.stg !== 'run') return; const x = decide(w, r, 'run'); if (x) conclude(w, r, x); });
on('due:recount', 'race', (w, id) => { const r = raceById(usOf(w), id); if (r && r.stg === 'rec') conclude(w, r, recounted(w, r)); });
on('due:cert', 'race', (w, id) => { const us = usOf(w); const R = us.el.races, i = R.findIndex((r) => r.id === id); if (i >= 0 && R[i].stg === 'done') us.el.races = R.slice(0, i).concat(R.slice(i + 1)); });
/**
 * A betöltő változása egy megnyílt verseny közben: a helyét (időközi választáson) elvesztett személy már nem hivatalban lévő – a kitalált jelölt marad, a valós személy jelöltsége az időközi eredménnyel lezárult;
 * az új (időközi választáson győztes, kinevezett vagy utódlás útján belépett) kitalált betöltő a jelöltállítás alatt hivatalban lévőként csatlakozik, és az alacsonyabb tisztségért futó versenyéből kiszáll.
 */
function joinRace(w: World, of: OfficeKey, h: Holder): void {
  const us = usOf(w); for (const r of us.el.races.slice()) if ((r.stg === 'field' || r.stg === 'gen') && kindOf(r.of) === kindOf(of) && r.of === (r.sp === 1 ? of : heirOf(us, of, r.day))) join(w, r, h);
}
/** Új kamara megalakulása után a tagállam törvényhozási helyeiért már megnyitott versenyek a mostani betöltőkhöz igazodnak. */
function rejoin(w: World, st: number): void { const us = usOf(w); for (const r of us.el.races.slice()) if ((r.stg === 'field' || r.stg === 'gen') && r.st === st && (kindOf(r.of) === 'SU' || kindOf(r.of) === 'SL')) join(w, r, holder(us, r.of)!); }
function join(w: World, r: UsRace, h: Holder): void {
  const us = usOf(w), of = r.of, sp = r.sp === 1;
  for (const c of r.c.slice()) { if (!c.inc || heldBy(us, of, r.day, sp).some((x) => holds(us, c.p, x))) continue; delete c.inc; r.open = 1; if (isReal(c.p)) { r.c.splice(r.c.indexOf(c), 1); if (c.w === 1) replace(w, r, c); } }
  if (r.stg !== 'field' || !isFict(h.h) || r.c.some((c) => c.inc && c.p === h.h) || !standAt(w, h.of, of, r.day, undefined, false, sp).runs) return; // összevont körzetben a másik hivatalban lévő mellé is beléphet
  const c = r.c.find((x) => x.p === h.h); if (c) { if (c.out === undefined) { c.inc = 1; delete r.open; } return; }
  if (!clearFor(w, r, h.h)) return; enter(w, r, h.h, person(us, h.h)!.p); delete r.open;
}
/** Új tisztségbe lépett kitalált személy korábbi, tömörítve vezetett helye megüresedik. */
on('seated', 'race', (w, k) => {
  const us = usOf(w), free = (pid: Pid): void => { const p = isFict(pid) ? person(us, pid) : undefined, at = p ? seatOf(p) : ''; if (p && at && p.of !== at && exists(us, at) && holder(us, at)?.h === p.lk) vacate(w, at, 'moved', { quiet: 1 }); };
  if (k === 'B:cong') { for (const s of us.fed.hou) free(s.h); for (const s of us.fed.del) free(s.h); for (const s of us.fed.sen) free(s.h); return; }
  // tömörített helyre csak követett versenyből kerülhet olyan személy, aki egy másik tömörített helyről indult
  if (k.startsWith('B:leg:')) { for (const c of us.st[stOf(k.slice(6))].leg) for (const s of Object.keys(c.h)) free(c.h[+s]); rejoin(w, stOf(k.slice(6))); return; }
  if (k.startsWith('B:')) return; if (!TRACKED.has(kindOf(k)) && kindOf(k) !== 'P' && kindOf(k) !== 'VP' && kindOf(k) !== 'C') { const h = exists(us, k) ? holder(us, k) : null; if (h) { free(h.h); joinRace(w, k, h); } return; } const h = exists(us, k) ? holder(us, k) : null; if (!h) return; free(h.h);
  joinRace(w, k, h);
});

// ================================================================ ellenőrzők
checker('race:races', (w, us, bad) => {
  const R = us.el.races; if (R.length > CAPS.races) bad(`${R.length} követett verseny (korlát: ${CAPS.races})`); if (us.el.res.length > CAPS.res) bad(`${us.el.res.length} lezárt eredmény (korlát: ${CAPS.res})`);
  if (new Set(R.map((r) => r.id)).size !== R.length) bad('ismétlődő versenyazonosító'); if (!us.x?.race) return;
  const item = (k: string, id: string): number => us.el.cal.find((c) => c[1] === k && c[2] === id)?.[0] ?? 0, in2 = new Map<Pid, string>();
  for (const r of R) {
    if (r.id !== raceId(r.of, r.day, r.sp === 1)) bad(`${r.id}: az azonosító nem felel meg a tisztségnek és a napnak`); if (officeKind(w, r.of) !== 'el') bad(`${r.id}: nem választott tisztség`);
    if (r.stg === 'done') { if (r.c.filter((c) => c.w === 1).length !== 1) bad(`${r.id}: a lezárt versenynek nincs egyetlen győztese`); if (!item('cert', r.id)) bad(`${r.id}: lezárt verseny hitelesítési tétel nélkül`); continue; }
    if ((r.stg === 'field' || r.stg === 'gen') && r.day < w.day) bad(`${r.id}: eldöntetlen verseny a választás napja után`); if (r.stg === 'field' && r.pd !== undefined && r.pd < w.day) bad(`${r.id}: elmaradt előválasztás`); if (r.stg === 'prun' && !((r.prd ?? 0) >= w.day)) bad(`${r.id}: elmaradt előválasztási második forduló`);
    if (r.stg === 'run' && item('runoff', r.id) !== r.rd) bad(`${r.id}: második forduló naptári tétel nélkül`); if (r.stg === 'rec' && (!r.rc || item('recount', r.id) !== r.rc.due || !us.x.race.to[r.id])) bad(`${r.id}: újraszámlálás naptári tétel nélkül`);
    if (r.stg === 'gen' && !nominees(r).length) bad(`${r.id}: jelölt nélküli verseny`);
    if (r.u !== unitFor(r.of, r.sp === 1) || r.st !== stOfOffice(r.of)) bad(`${r.id}: a verseny területe nem a tisztségé (${r.u})`); if (ahead(r) && !lawful(w, r)) bad(`${r.id}: a verseny napja nem a tisztség törvényes választási napja`);
    if (idle(us, r.of)) bad(`${r.id}: szövetségi verseny a felfüggesztett szövetségi réteg mellett`);
    if (r.stg === 'gen' && r.c.some((c) => c.pr !== undefined) && !['top2', 'top4', 'none'].includes(raceRules(w, r.of).prim)) { const seen = new Set<string>(); for (const c of nominees(r)) { if (c.pa === '') continue; if (seen.has(c.pa)) bad(`${r.id}: egy párt két jelöltje az általános választáson (${c.pa})`); seen.add(c.pa); } }
    for (const c of r.c) {
      if (isReal(c.p)) { if (c.out !== undefined || c.q !== 0 || c.cu !== undefined || c.fu !== undefined || !c.inc) bad(`${r.id}: valós jelölt szimulált jellemzővel vagy nem hivatalban lévőként`); else { const at = heldBy(us, r.of, r.day, r.sp === 1).find((x) => holds(us, c.p, x)); if (at === undefined) bad(`${r.id}: valós személy nem a betöltött tisztségéért indul`); else if (holder(us, at)!.p !== c.pa) bad(`${r.id}: a valós jelölt pártja nem a helyéé (${c.pa})`); } }
      else { if (!isFict(c.p)) bad(`${r.id}: nem tárolt jelölt (${c.p})`); const p = person(us, c.p); if (c.out === undefined && ahead(r) && gone(us, c.p) && !(p && (p.dead ?? p.out) === w.day)) bad(`${r.id}: a jelölt nincs a személyek között, elhunyt vagy visszavonult (${c.p})`); if (c.inc && c.out === undefined && ahead(r) && p && !heldBy(us, r.of, r.day, r.sp === 1).some((x) => holds(us, c.p, x))) bad(`${r.id}: hivatalban lévőként jelölt, de nem ő tölti be a helyet (${c.p})`); if (c.pa !== '' && !us.par.some((p) => p.id === c.pa)) bad(`${r.id}: ismeretlen párt jelöltje (${c.pa})`); }
      if (c.out === undefined) { const o = in2.get(c.p); if (o !== undefined && o.slice(0, o.indexOf('@')) !== r.of) bad(`${c.p}: két versenyben jelölt (${o}, ${r.id})`); in2.set(c.p, r.id); }
    }
  }
  // egy népszámlálás tagállamonként legfeljebb néhány helyet vihet el: a megszűnt körzetek korábbi eredménye érvényes
  for (const x of us.el.res) if (!(kindOf(x.of) in RUNG) || (kindOf(x.of) !== 'H' && !exists(us, x.of) && !(kindOf(x.of) === 'D' && us.st[parseOffice(x.of).st]?.k === 'state')) || (kindOf(x.of) === 'H' && (yearOf(x.d) > us.geo.cd.y || (yearOf(x.d) === us.geo.cd.y && !x.sp)) && parseOffice(x.of).i > Math.max(us.geo.cd.n[parseOffice(x.of).st] ?? 0, us.geo.nx?.cd.n[parseOffice(x.of).st] ?? 0))) bad(`eredmény nem létező tisztségről: ${x.of}`); // a korábbi beosztás idején tartott választás körzete azóta megszűnhetett
  for (const id of Object.keys(us.x.race.to)) if (raceById(us, id)?.stg !== 'rec') bad(`${id}: árván maradt részvételi adat`);
});
