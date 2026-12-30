/**
 * Személyek: a kitalált szereplők létrehozása, neve, vonásai, élete (öregedés, visszavonulás, halál), a lappangó tisztségviselők számolt azonossága és tárolttá válása,
 * a tár karbantartása; a valós személyekre vonatkozó tartalmi szabályok döntési pontjai.
 *
 * Három személyfajta (az azonosító első karaktere dönti el):
 *  - valós (`r…`): neve, születési éve, neme, pártja, dokumentált pályája az adatcsomagból jön; a szimuláció csak a zárt eseménylista elemeit rendelheti hozzá (log.ts);
 *    nincs róla ismertség, megítélés, jelölti erő, áramlat, vonás, botrány, betegség, halál. Kora és bármely személyes jellemzője soha nem ok a szimulációban.
 *  - tárolt kitalált (`f<n>`): `us.ppl.a`; teljes életpályával. Fiktív botrány és bűncselekményi szál kizárólag ilyen személyhez tartozhat.
 *  - lappangó (`~…`): a tömörített helyek betöltői és a tömegesen kezelt versenyek jelöltjei; minden jellemzőjük a `us.seed` és a kulcs függvénye (megtekintésük nem ír az állapotba).
 *
 * Írt mezők: `us.ppl.a` (létrehozás, törlés és a megbízatási mezőkön kívül minden: `n`, `sx`, `b`, `g`, `st`, `home`, `p`, `cau`, `cu`, `fame`, `ap`, `q`, `wc`, `out`, `dead`, `sc`, `seen`, `me`, `lk`), `us.ppl.n`.
 * Események: `init`, `load`, `month` (a tárolt kitalált személyek élete: halálozás és visszavonulás az életkor, a megbízatás és a megítélés függvényében; ismertség és megítélés lassú mozgása; ritkítás), `year`.
 * A névadás a `usName` függvényen megy át, amely nem ad vissza valós személy nevével egyező nevet (namekey.ts, realkeys.ts).
 */
import type { PartyId, World } from '../world/types.ts';
import type { OfficeKey, Pid, UsPerson, UsState } from './types.ts';
import { todo } from './todo.ts';

export { isReal } from './log.ts';
export const isLatent = (pid: Pid | null | undefined): boolean => !!pid && pid.charCodeAt(0) === 126; // '~'
export const isFict = (pid: Pid | null | undefined): boolean => !!pid && pid.charCodeAt(0) === 102; // 'f'

/** A tárolt kitalált személy (csak `f…` azonosítóra ad vissza értéket). */
export function person(us: UsState, pid: Pid): UsPerson | undefined { return us.ppl.a[pid]; }
/** A személy neve bármely személyfajtára (ismeretlen vagy üres azonosítóra '' ). A naplószövegekbe soha nem ez kerül, hanem helyőrző (log.ts). */
export function nameOf(us: UsState, pid: Pid): string { return todo('people.nameOf'); }
/** Születési év (0 = nincs adat – valós személynél a felület „nincs adat” feliratot mutat), nem (−1 = nincs adat), életkor a megadott napon (−1 = nincs adat). */
export function birthOf(us: UsState, pid: Pid): number { return todo('people.birthOf'); }
export function sexOf(us: UsState, pid: Pid): -1 | 0 | 1 { return todo('people.sexOf'); }
export function ageOf(us: UsState, pid: Pid, day: number): number { return todo('people.ageOf'); }
/** A személy pártja: valósnál a dokumentált párt (a szimuláció nem változtatja), kitaláltnál a tárolt, lappangónál a hely oszlopából. '' = független, UNKNOWN = nem dokumentált. */
export function partyOf(us: UsState, pid: Pid): PartyId | '' { return todo('people.partyOf'); }
/** A tagállam, amelyhez a személy kötődik (sorszám; −1 = nem ismert). */
export function stateOf(us: UsState, pid: Pid): number { return todo('people.stateOf'); }

/** Lappangó személy számolt azonossága: név, nem, születési év, vonások (`g`, mint UsPerson.g), valamint a kulcsból kiolvasott hely és év. Azonos kulcsra mindig ugyanaz. */
export interface LatentInfo { id: Pid; n: string; sx: 0 | 1; b: number; g: string; of?: OfficeKey; y0?: number }
export function latent(us: UsState, pid: Pid): LatentInfo { return todo('people.latent'); }
/** Lappangó kulcs egy tömörített hely betöltőjéhez (`~<tisztségkulcs>@<év>`), illetve tömegesen kezelt verseny jelöltjéhez (`~c:<verseny>#<k>`). */
export const latentKey = (of: OfficeKey, y0: number): Pid => `~${of}@${y0}`;
export const latentCand = (raceId: string, k: number): Pid => `~c:${raceId}#${k}`;

export interface NewPerson {
  st: number; party: PartyId | ''; home?: number;
  /** ha nincs megadva: a tagállam népességi összetételéből és a korosztályi eloszlásból sorsolt név, nem és születési év (a `key` adja a sorsolás magját) */
  name?: string; sx?: 0 | 1; b?: number;
  cu?: string; cau?: PartyId;
  /** jelölti erő −1…1 és ismertség 0…1 (alapérték: sorsolt, a pályalépcső fokához illő) */
  q?: number; fame?: number;
  /** a sorsolás kulcsa (pl. a verseny azonosítója és a jelölt sorszáma): azonos kulcs azonos személyt ad */
  key: string;
  me?: 1;
}
/** Új tárolt kitalált személy. A név soha nem egyezik valós személy nevével (újrasorsolás; a kézzel megadott nevet is ellenőrzi, és szükség esetén hibát ad vissza: `null`). */
export function create(w: World, o: NewPerson): UsPerson | null { return todo('people.create'); }
/** Lappangó személy tárolttá tétele a számolt jellemzőinek megtartásával (`lk` őrzi a kulcsot). `o`: a helyéről ismert tények (párt, tagállam, megye, áramlat). Már tárolt kulcsra a meglévő személyt adja vissza. */
export function promote(w: World, pid: Pid, o: { st: number; party: PartyId | ''; home?: number; cu?: string }): UsPerson { return todo('people.promote'); }
/** A személy megjelölése érintettként (a ritkítás a rég nem érintett, tisztség nélküli személyekkel kezdi). */
export function touch(w: World, pid: Pid): void { todo('people.touch'); }

/** A kitalált személy vonásai 0…1 skálán (7 elem, az elitréteg sorrendjében), saját iránya (4) és stílusa (3). */
export function traits(p: UsPerson): number[] { return todo('people.traits'); }
export function ownPos(p: UsPerson): number[] { return todo('people.ownPos'); }
export function ownSty(p: UsPerson): number[] { return todo('people.ownSty'); }

/** Csak kitalált személyre (valós azonosítóra hibát dobnak): pártváltás, áramlat, ismertség/megítélés/erő/kassza mozgása, botrány, visszavonulás, halál. */
export function setParty(w: World, pid: Pid, party: PartyId | '', why: string[], cau?: PartyId): void { todo('people.setParty'); }
export function setCurrent(w: World, pid: Pid, cu: string | undefined): void { todo('people.setCurrent'); }
export function bump(w: World, pid: Pid, d: { fame?: number; ap?: number; q?: number; wc?: number }): void { todo('people.bump'); }
/** Fiktív botrány: súlyosság 0…1; hat a megítélésre és az indulási esélyekre, a párt hitelére (parties.ts) a hívó dolga. */
export function scandal(w: World, pid: Pid, sev: number, why: string[]): void { todo('people.scandal'); }
export function retire(w: World, pid: Pid, why: string[]): void { todo('people.retire'); }
export function die(w: World, pid: Pid): void { todo('people.die'); }
/** Visszatérés a közéletbe (korábban visszavonult vagy vereséget szenvedett kitalált személy újra indulhat). */
export function comeback(w: World, pid: Pid): void { todo('people.comeback'); }

// ---------------------------------------------------------------- valós személyek: a zárt eseménylista döntési pontjai
/** Indulhat-e a valós személy a megadott tisztségért: csak a jelenleg betöltött tisztségének újabb ciklusáért, ha a kezdőnapon hatályos szabályok (cikluskorlát) engedik, és a szolgálati horizontja nem járt le. */
export function realCanRun(w: World, pid: Pid, of: OfficeKey): boolean { return todo('people.realCanRun'); }
/**
 * Távozik-e a valós személy a megbízatása végén (semleges távozás). A valószínűség kizárólag a kezdőnap óta eltelt évektől függ (személyes jellemző soha), függő dokumentált változás
 * előtt nulla; a kezdőnaptól számított 12. év utáni első ciklusvégen biztos. Azonos (személy, tisztség, ciklusvég) kérdésre mindig ugyanaz a válasz (a `us.seed`-ből számolt).
 */
export function realLeaves(w: World, pid: Pid, of: OfficeKey, termEndDay: number): boolean { return todo('people.realLeaves'); }

/** A tár karbantartása (CAPS): a tisztség és folyamatban lévő verseny nélküli, rég nem érintett személyek törlése; a visszavonultak közül a legkevésbé jelentősek. Visszaadja a törölt személyek számát. */
export function prune(w: World): number { return todo('people.prune'); }
/** Név sorsolása a tagállam népességi összetételéhez és a születési évhez illően; soha nem valós személy neve. Azonos kulcsra azonos név. */
export function usName(us: UsState, key: string, o: { st: number; sx: 0 | 1; b: number }): string { return todo('people.usName'); }
