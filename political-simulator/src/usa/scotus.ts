/**
 * A Legfelsőbb Bíróság: összetétel, megüresedés és kinevezés (a jelölt mindig kitalált személy; megerősítés: congress.ts), az ügyek napirendje és a döntések.
 * Amíg bármely valós bíró hivatalban van, a döntés iránya a testület szintjén számolt modellfeltevés (a kinevező elnökök pártja szerinti összetételből és az ügy irányából),
 * szavazatarány nincs tárolva és megjelenítve; a felület kiírja, hogy ez nem az egyes bírók álláspontja. Csupa kitalált bíró mellett a szavazatarány is megjelenik.
 * Valós bíró csak az ülésszak végén (június 30.) távozhat, semleges megfogalmazással.
 * Az ügyek a szimuláció állapotából keletkeznek: tagállami törvény és szövetségi hatáskör ütközése, választási szabály, körzethatár, elnöki hatalom, szabályozás.
 *
 * Írt mezők: `fed.sc.doc`, `fed.sc.dec`.
 * Események: `init`, `due:scterm`, `month` (ügyek felvétele), `seated` (J kulcsok: megüresedés → jelölés), `law` (megerősítés), `year`.
 */
import type { World } from '../world/types.ts';
import type { UsCase, UsDecision, UsState } from './types.ts';
import { todo } from './todo.ts';

/** A testület összetétele a kinevező elnök pártja szerint: a `top[0]` tömbhöz köthető bírák aránya 0…1, és a létszám. */
export function bench(us: UsState): { lean: number; n: number; allFict: boolean } { return todo('scotus.bench'); }
/** Ügy benyújtása a bíróság elé. `null`: a napirend megtelt (CAPS.docket) vagy azonos tárgyú ügy már van. */
export function petition(w: World, c: Omit<UsCase, 'id' | 'd0' | 'due'> & { due?: number }): UsCase | null { return todo('scotus.petition'); }
/** A legutóbbi döntés egy ügyfajtában vagy hivatkozott tételre. */
export function lastDecision(us: UsState, o: { k?: string; ref?: string }): UsDecision | undefined { return todo('scotus.lastDecision'); }
/** A bíróság megítélése a szimulációban (az intézmény közbizalma 0…1: a döntések iránya és a közhangulat távolságából) – a reformnyomás egyik bemenete. */
export function trust(us: UsState): number { return todo('scotus.trust'); }
