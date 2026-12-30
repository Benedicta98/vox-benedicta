/**
 * Megjelenítő réteg: a felület (src/ui) kizárólag ezen a fájlon és az index.ts-en keresztül olvassa az amerikai modellt. Minden függvény olvasó: nem ír az állapotba,
 * nem használ véletlenszámot, és nem hoz létre személyt (a lappangó személyek számolt jellemzőit mutatja). A dokumentált tény, a modellbecslés és a szimulált érték
 * minden visszaadott adaton külön jelölt.
 */
import type { World } from '../world/types.ts';
import type { OfficeKey, Pid, Src, UsEntry, UsState, UsStation } from './types.ts';
import { todo } from './todo.ts';

/** A tisztség magyar megnevezése a naplóhoz és a kártyákhoz (pl. „Texas kormányzója”, „képviselő, Ohio 9. körzete”, „seriff, Cook megye”). */
export function titleOf(us: UsState, of: OfficeKey): string { return todo('view.titleOf'); }
/** Egy naplóbejegyzés megjelenítendő szövege, okai és következményei (a helyőrzők feloldásával), a forrásjelöléssel. */
export function entryText(us: UsState, e: UsEntry): { t: string; why: string[]; fx: string[]; src: string } { return todo('view.entryText'); }

/**
 * Személykártya. Valós személynél: név, a dokumentált adatok (születési év, párt, tisztség, dokumentált pálya, Voteview-becslés a forrásmegjelöléssel), valamint a szimulált
 * pályaállomások elkülönítve; nincs ismertség, megítélés, vonás, áramlat. Kitalált és lappangó személynél a teljes szimulált profil. `tag`: `valós`, `kitalált`.
 */
export interface PersonCard {
  id: Pid; n: string; tag: 'valós' | 'kitalált'; party: string; st: number; of: OfficeKey | ''; title: string;
  b?: number; sx?: 0 | 1; age?: number;
  doc: { t: string; src: string }[];
  sim: { d: number; t: string }[];
  car: UsStation[];
  cu?: string; fame?: number; ap?: number; q?: number; traits?: number[];
  out?: number; dead?: number;
}
export function personCard(w: World, pid: Pid): PersonCard | null { return todo('view.personCard'); }
/** Egy adat állapotának felirata: „dokumentált”, „modellbecslés”, „szimulált”. */
export const SRC_LABEL: Record<Src, string> = { doc: 'dokumentált', est: 'modellbecslés', sim: 'szimulált' };
