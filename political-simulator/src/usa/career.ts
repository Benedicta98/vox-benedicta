/**
 * Karriermód az amerikai modellben: a játékos mindig kitalált személy, aki helyi, tagállami vagy szövetségi tisztségből, illetve jelöltként indul, és soha nem szorít ki valós
 * személyt a hivatalából a rendes választási úton kívül. Heti munkamegosztás (adománygyűjtés, terepmunka, média, pártmunka), indulás tisztségekért, szavazás, javaslatok,
 * végrehajtó tisztségben napirend, aláírás és vétó, kinevezések, áramlat választása, pártváltás, pártalapítás, visszavonulás.
 * A megfigyelő módban nincs játékos-személy; a homokozó parancsai a sandbox.ts-ben vannak.
 *
 * Írt mezők: `w.player.us` (minden mező).
 * Események: `init`, `day` (döntésre váró ügyek felvétele), `week` (a munkamegosztás hatása), `month`, `year`, `elected`, `seated`.
 */
import type { World } from '../world/types.ts';
import type { OfficeKey, UsChoice, UsCommand, UsState } from './types.ts';
import { todo } from './todo.ts';

/** A pályaparancsok végrehajtása. Visszatérés: `null` siker esetén, különben a hiba magyar szövege. Valós személyt célzó vagy kiszorító parancs mindig hiba. */
export function careerExec(w: World, c: UsCommand): string | null { return todo('career.careerExec'); }
/** A kezdési lehetőségek egy tagállamban: betölthető helyi és tagállami helyek (ahol nincs névvel dokumentált valós betöltő), és a következő választások, amelyeken jelöltként indulhat. */
export interface StartOption { k: 'seat' | 'run'; of: OfficeKey; t: string; day?: number; note?: string }
export function startOptions(w: World, st: number): StartOption[] { return todo('career.startOptions'); }
/** A játékos számára most elérhető lépések (a felület gombjaihoz): indulhat-e egy tisztségért, és ha nem, miért nem. */
export function canRun(w: World, of: OfficeKey): { ok: boolean; why: string } { return todo('career.canRun'); }
/** A döntésre váró ügy (ha van). */
export function pending(us: UsState, w: World): UsChoice | undefined { return todo('career.pending'); }
