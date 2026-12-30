/**
 * Tagállami választások: kormányzók és a többi, egész tagállamra szóló tisztség (névvel követett versenyek, illetve a `so` oszlop tömegesen), a törvényhozások helyei
 * (tömegesen, helyenként: race.ts batch – a felsőházak lépcsőzetes megújulásával, többmandátumos körzetekkel), időközi választások, visszahívási szavazások (csak kitalált tisztségviselő ellen),
 * a páratlan évi választások (pl. New Jersey, Virginia), és a területek saját választásai.
 * A megválasztott törvényhozás a megalakulás napján lép hivatalba (seats.ts: electChamber); a kormányzók a tagállam szabálya szerinti napon.
 * Nebraska törvényhozása pártonkívüli: a helyek jele `~`, az egységes kormányzás számításából kimarad.
 *
 * Írt mezők: `us.st[].leg[].up`; az `us.el.hist` tagállami mezői (`gov`, `ch`, `tri`, `fl[2..3]`).
 * Események: `init`, `year` (naptár), `due:gen`, `due:special` (tagállami kulcsok), `seated` (megüresedések a tagállami tisztségekben).
 */
import type { World } from '../world/types.ts';
import type { OfficeKey } from './types.ts';
import { todo } from './todo.ts';

/** Választ-e a tagállam a megadott évben kormányzót, illetve a megadott kamara mely helyei újulnak meg (helysorszámok). */
export function governorUp(w: World, st: number, y: number): boolean { return todo('electState.governorUp'); }
export function seatsUp(w: World, st: number, k: 'U' | 'L', y: number): number[] { return todo('electState.seatsUp'); }
/** A tagállam általános választásának napja a megadott évben (0 = abban az évben nincs). */
export function stateElectionDay(w: World, st: number, y: number): number { return todo('electState.stateElectionDay'); }
/** A megüresedett tagállami tisztség betöltésének módja a szabályok szerint és végrehajtása (utódlás a hivatali sorrend szerint, kinevezés kitalált személlyel, vagy időközi választás kiírása). */
export function fillVacancy(w: World, of: OfficeKey, why: string[]): void { todo('electState.fillVacancy'); }
