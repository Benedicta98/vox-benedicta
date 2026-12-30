/**
 * Helyi választások: polgármesterek (a nagyvárosoké névvel követett verseny, a közép- és kisvárosoké tömegesen), városi tanácsok, megyei vezetők, seriffek és helyi ügyészek
 * (ahol a tisztség választott), megyei testületek, iskolaszékek. A helyi választások napja és pártjellege a tagállam szabályaiból következik (ahol nincs dokumentált adat:
 * jelölt modellfeltevés); a pártonkívüli tisztségek betöltőinek tömbhöz húzása csak összesítve, becslésként jelenik meg.
 * A tömegesen kezelt helyi tisztségek betöltői a választás napján lépnek hivatalba (a modell egyszerűsítése).
 * A helyi tisztségviselők a pályalépcső alsó fokai: innen érkeznek a tagállami és szövetségi jelöltek (race.ts: emerge).
 *
 * Írt mezők: `us.loc.city[].up`.
 * Események: `init`, `year` (naptár), `due:gen` (a szövetségi nappal egybeeső helyi választások), `due:local`, `due:special` (helyi kulcsok), `seated`.
 */
import type { World } from '../world/types.ts';
import type { OfficeKey } from './types.ts';
import { todo } from './todo.ts';

/** A település polgármester-választásának következő napja a megadott nap után. */
export function nextMayoral(w: World, place: number, after: number): number { return todo('electLocal.nextMayoral'); }
/** A tagállam helyi választási napja a megadott évben (0 = nincs). */
export function localElectionDay(w: World, st: number, y: number): number { return todo('electLocal.localElectionDay'); }
/** Pártalapú-e a megadott helyi tisztség választása a hatályos szabály szerint. */
export function partisan(w: World, of: OfficeKey): boolean { return todo('electLocal.partisan'); }
