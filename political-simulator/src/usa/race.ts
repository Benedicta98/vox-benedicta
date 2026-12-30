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
 * Események: `init`, `week`, `day`, `year`, `due:runoff`, `due:recount`, `due:cert` (versenyazonosítóval).
 */
import type { PartyId, World } from '../world/types.ts';
import type { OfficeKey, Pid, UsCand, UsRace, UsResult, UsState } from './types.ts';
import type { VCand } from './voters.ts';
import { todo } from './todo.ts';

/** A verseny azonosítója: `<tisztségkulcs>@<a szavazás éve>` (időközinél `@<nap>`). */
export function raceId(of: OfficeKey, day: number, sp?: boolean): string { return todo('race.raceId'); }
/** A tisztség folyamatban lévő követett versenye; egy verseny az azonosítója szerint. */
export function raceOf(us: UsState, of: OfficeKey): UsRace | undefined { return todo('race.raceOf'); }
export function raceById(us: UsState, id: string): UsRace | undefined { return todo('race.raceById'); }

/** Újraindul-e a hivatalban lévő (cikluskorlát; valós személynél a zárt eseménylista szabályai; kitalált és lappangó személynél életkor, megítélés, feljebb lépés). `why`: az okok a naplóhoz. */
export function incumbentRuns(w: World, of: OfficeKey, day: number): { runs: boolean; why: string[] } { return todo('race.incumbentRuns'); }
/**
 * Követett verseny megnyitása a tisztségért (a részletezettségi szabály szerint; `force`: mindenképp). Felveszi a hivatalban lévőt, ha indul, és pártonként a megjelenő jelölteket.
 * `null`: a hely tömegesen dől el. A jelöltállítás a `planAt(day)` beosztás szerinti körzetben történik.
 */
export function open(w: World, of: OfficeKey, day: number, o?: { sp?: 1; force?: 1; pd?: number; prd?: number; rd?: number }): UsRace | null { return todo('race.open'); }
/**
 * Jelöltek megjelenése egy párt színeiben: a pályalépcső alsóbb fokainak betöltői a területről (a lappangók tárolttá válnak), ha nincs elég, új kitalált személyek.
 * Valós személyt soha nem ad vissza. A megjelenők száma és ereje a hely megnyerhetőségétől, nyitottságától és a párt tagállami szervezetétől függ.
 */
export function emerge(w: World, of: OfficeKey, party: PartyId | '', n: number, day: number): Pid[] { return todo('race.emerge'); }
/** Jelölt felvétele a versenybe (a játékos indulása is ezen megy át). */
export function enter(w: World, r: UsRace, pid: Pid, party: PartyId | '', o?: { cu?: string; q?: number; m?: number; fu?: PartyId[] }): UsCand { return todo('race.enter'); }
/** Visszalépés (csak kitalált jelölt). */
export function withdraw(w: World, r: UsRace, pid: Pid, why: string[]): void { todo('race.withdraw'); }
/** A jelölt saját többlete a szavazásban (log-hasznosság) és összetevői a naplóhoz: erő, hivatalban lét, kampány és pénz, botrány, illeszkedés a körzethez. */
export function valence(w: World, r: UsRace, c: UsCand, stage: 'prim' | 'gen'): { v: number; parts: Record<string, number> } { return todo('race.valence'); }
/** A verseny jelöltjei a választói modell alakjában (a megadott szakaszra: előválasztásnál egy párt mezőnye). */
export function field(w: World, r: UsRace, stage: 'prim' | 'gen' | 'run', party?: PartyId): VCand[] { return todo('race.field'); }

/**
 * A verseny egy szakaszának eldöntése a választói modellel és a szabályok szerint (rules.ts: raceRules): előválasztás (pártonként vagy közös), annak második fordulója,
 * általános választás, második forduló. Kezeli a továbbjutást, a második forduló és az újraszámlálás kiírását (naptári tétel), a hitelesítést.
 * Visszaadja a lezárt eredményt, ha a tisztség sorsa eldőlt (különben `null`).
 */
export function decide(w: World, r: UsRace, stage: 'prim' | 'prun' | 'gen' | 'run'): UsResult | null { return todo('race.decide'); }
/**
 * A lezárt eredmény következményei: bejegyzés az eredmények közé, pályaállomások, a győztes felvétele a megválasztottak közé a hivatalba lépés napjával (seats.ts: elect),
 * naplóbejegyzések (log.ts: personEvent), `elected` értesítés. A vesztes hivatalban lévő a megbízatása végén távozik.
 */
export function conclude(w: World, r: UsRace, res: UsResult): void { todo('race.conclude'); }

/** Tömegesen eldöntött hely bemenete: a hely kulcsa, a területi egység, a jelenlegi betöltő pártkódja és megválasztásának éve (0 = nincs adat), eredete, nyitott-e. */
export interface BatchSeat { of: OfficeKey; u: string; ch: string; y: number; o: string; open?: boolean }
/** Kimenet: az új pártkód, a megválasztás éve (változatlan, ha a hivatalban lévő maradt), eredet, áramlat, a különbség a győztes javára, és hogy mi történt (`k`: megtartotta, új tag azonos pártból, pártot váltott a hely, jelölésért vívott küzdelemben cserélődött). */
export interface BatchOut { ch: string; y: number; o: string; cu: string; m: number; k: 'hold' | 'new' | 'flip' | 'prim' }
/**
 * Sok egyszemélyes hely közös eldöntése egy választási napon: újraindulás (életkor a lappangó személy számolt születési évéből, megbízatás hossza, cikluskorlát),
 * jelölésért vívott küzdelem, általános választás (voters.ts: resolveMany a hivatalban lévők többletével), ellenjelölt nélküli helyek. Személyt nem hoz létre.
 * A magasabb tisztségre induló lappangó betöltő helye megnyílik (a race.ts `emerge` jelzi: a tárolttá vált személy korábbi helye a következő tömeges választáson nyitott).
 */
export function batch(w: World, seats: readonly BatchSeat[], o: { day: number; kind: 'mid' | 'pres' | 'odd' | 'sp' | 'local'; partisan: boolean }): BatchOut[] { return todo('race.batch'); }
/** A verseny besorolása a felülethez a várható különbségből: biztos, valószínű, hajló, nyílt (a `top[0]` vagy a `top[1]` javára). */
export function rating(exp: number): 'safe0' | 'likely0' | 'lean0' | 'toss' | 'lean1' | 'likely1' | 'safe1' { return todo('race.rating'); }
