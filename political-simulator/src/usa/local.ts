/**
 * Helyi kormányzás: megyék, városok és iskolakörzetek költségvetése és rendeletei, a polgármester és a tanács viszonya a nagyvárosokban, a helyi és a tagállami hatalom ütközése
 * (felülírt helyi rendeletek az önkormányzati önállóság szabálya szerint), helyi népszavazások (kötvény, adó, alapokmány, visszahívás – ez utóbbi csak kitalált tisztségviselő ellen),
 * az iskolaszékek körüli feszültség.
 * A nagyvárosok állapota városonként tárolt; a megyéké, a közép- és kisvárosoké és az iskolakörzeteké tömörített oszlopokban (egy lépés oszloponként egy kibontás és egy visszaírás).
 *
 * Írt mezők: `us.loc.city[]` (`pol`, `bal`, `debt`, `ap`, `cf`), `us.loc.t2.fis`, `us.loc.sb.fis`, `us.loc.sb.ten`, `us.cty.fis`, `us.cty.pol`, `us.loc.refs`.
 * Események: `init`, `month`, `year`, `due:ballot` (helyi kulcsok), `seated` (M kulcsok).
 */
import type { World } from '../world/types.ts';
import type { UsState } from './types.ts';
import { todo } from './todo.ts';

/** Helyi népszavazás kiírása: `u` a területi egység kulcsa (`pl:<n>`, `cty:<n>`, `sd:<n>`), `k` a fajtája (`bond`, `tax`, `charter`, `recall`). */
export function referendum(w: World, u: string, k: 'bond' | 'tax' | 'charter' | 'recall', t: string, day: number, why: string[]): boolean { return todo('local.referendum'); }
/** A nagyváros kormányzásának képe: a polgármester pártja, a tanács megoszlása pártkódonként, pártonkívüli-e, megosztott-e. */
export function cityGov(us: UsState, place: number): { mayor: string; council: Record<string, number>; np: boolean; divided: boolean } { return todo('local.cityGov'); }
/** A megyék költségvetési helyzetének és rendeleti irányának átlaga egy tagállamban (a tagállami képernyőhöz és a mérésekhez). */
export function countySummary(us: UsState, st: number): { fis: number; pol: number; n: number } { return todo('local.countySummary'); }
