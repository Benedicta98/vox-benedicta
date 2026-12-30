/**
 * Jelölési folyamatok: az elnökjelölés (láthatatlan előválasztás, tagállami előválasztások és jelölőgyűlések küldöttekkel, konvenció, alelnökjelölt),
 * és a tagállami előválasztási napok a követett versenyek számára.
 *
 * Az elnökjelöltek mindig kitalált személyek; kivétel a hivatalban lévő elnök, ha a kezdőnapi szabályok szerint újraindulhat. A mezőny az áramlatok vezető alakjaiból és a
 * pályalépcső felső fokairól érkező kitalált szereplőkből áll; az áramlatok az előválasztói súlyuk (voters.ts: primaryMix) szerint versengenek, az eredmény visszahat a lendületükre.
 * A tagállami előválasztási naptár, a küldöttszámok és az elosztási szabályok az adatcsomagból jönnek (ahol nincs adat: jelölt modellfeltevés), és a szimulációban változhatnak.
 *
 * Írt mezők: `us.el.nom`.
 * Események: `init`, `year` (a naptár ütemezése), `week` (láthatatlan előválasztás, állás), `due:pprim`, `due:conv`, `due:prim`, `due:prun`.
 */
import type { PartyId, World } from '../world/types.ts';
import type { OfficeKey, Pid, UsNomination, UsState } from './types.ts';
import { todo } from './todo.ts';

/** A párt elnökjelölési folyamata a megadott évben. */
export function nomination(us: UsState, party: PartyId, y: number): UsNomination | undefined { return todo('primaries.nomination'); }
/** A párt hivatalos elnök- és alelnökjelöltje a megadott évben (ha már eldőlt). */
export function ticket(us: UsState, party: PartyId, y: number): { p: Pid; vp: Pid } | undefined { return todo('primaries.ticket'); }
/** A párt jelöltje egy követett versenyben (az előválasztás után; '' = még nincs vagy a párt nem indul). */
export function nomineeOf(us: UsState, of: OfficeKey, party: PartyId): Pid { return todo('primaries.nomineeOf'); }
/** A tagállam küldötteinek száma a párt konvencióján (a népesség és a párt ottani ereje szerint, a dokumentált 2024-es arányokból kiindulva). */
export function delegates(w: World, st: number, party: PartyId): number { return todo('primaries.delegates'); }
/** A tagállami előválasztás napja a megadott évben (elnöki, illetve tagállami és kongresszusi), és a második fordulóé, ha van ilyen szabály. */
export function primaryDay(w: World, st: number, y: number, k: 'pres' | 'state'): number { return todo('primaries.primaryDay'); }
/** A játékos belépése az elnökjelölési küzdelembe (career.ts hívja). */
export function enterNomination(w: World, party: PartyId, y: number, pid: Pid): boolean { return todo('primaries.enterNomination'); }
