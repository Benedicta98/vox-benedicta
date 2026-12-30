/**
 * A szövetségi végrehajtó hatalom: az elnöki ciklus, a kabinet összeállítása és cseréi (a jelöltek mindig kitalált személyek; megerősítés a Szenátusban: congress.ts),
 * elnöki rendeletek, az alkotmányos utódlás (alelnök → házelnök → ideiglenes szenátusi elnök → kormánytagok a hivatali sorrendben; megüresedett alelnöki tisztség betöltése
 * kongresszusi megerősítéssel), a hivatal átmeneti átruházása.
 * A valós tisztségviselők megbízatása a kinevező elnök ciklusával ér véget; ciklus közben csak a kezdőnap előtt eldőlt dokumentált változás érinti őket.
 * Utódlás valós személyre is vonatkozhat (hivatali sorrend szerinti, semleges megfogalmazású bejegyzéssel), de az utódlást kiváltó ok (halál, betegség, elmozdítás) valós személynél soha nem következik be.
 *
 * Írt mezők: `fed.term`.
 * Események: `init`, `due:inaug`, `seated` (P, VP, C kulcsok: utódlás és pótlás), `law` (megerősített vagy elutasított kinevezés), `month` (kabinetcserék, rendeletek), `week`, `year`.
 */
import type { PartyId, World } from '../world/types.ts';
import type { OfficeKey, UsState } from './types.ts';
import { todo } from './todo.ts';

/** Az utódlási sorrend tisztségkulcsai a hatályos rend szerint (az elnök után következők). */
export function succession(us: UsState): OfficeKey[] { return todo('executive.succession'); }
/** Az elnök pártja ('' = független vagy betöltetlen). */
export function presParty(us: UsState): PartyId | '' { return todo('executive.presParty'); }
/** Az elnöki tisztség megüresedésének kezelése: a sorrendben első alkalmas tisztségviselő lép a helyére; az okok a naplóba kerülnek. Visszaadja, sikerült-e betölteni. */
export function succeed(w: World, why: string[]): boolean { return todo('executive.succeed'); }
/** A kabinet létszáma betöltöttség szerint [megerősített, megbízott, betöltetlen]. */
export function cabinetState(us: UsState): [number, number, number] { return todo('executive.cabinetState'); }
/** A játékos elnökként: napirendi cél kitűzése egy területen (rendelet vagy törvényjavaslat kezdeményezése). */
export function setAgenda(w: World, dom: number, to: number): boolean { return todo('executive.setAgenda'); }
