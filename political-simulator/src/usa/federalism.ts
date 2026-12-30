/**
 * Szövetségi–tagállami viszony: a hatáskörök egyensúlya területenként (`fed.pw`, lassan visszatér a kezdőértékhez), a szövetségi előírások és támogatások hatása a tagállami
 * szakpolitikára, a tagállamok ellenállása (perek, végre nem hajtás, saját szabályozás), a konfliktusok bíróság elé kerülése (scotus.ts: petition) és a döntések végrehajtása.
 * A konfliktus mértéke a szövetségi és a tagállami szakpolitika távolságából, a hatáskör megoszlásából és a pártviszonyokból következik.
 *
 * Írt mezők: `fed.pw`, `us.st[].cf`.
 * Események: `init`, `month`, `law` (szövetségi törvény), `ruling` (hatásköri döntés), `year`.
 */
import type { World } from '../world/types.ts';
import type { UsState } from './types.ts';
import { todo } from './todo.ts';

/** A szövetségi hatáskör súlya egy területen 0…1, és a tagállam mozgástere ugyanott (1 − a kötött rész). */
export function power(us: UsState, dom: number): number { return todo('federalism.power'); }
export function room(us: UsState, st: number, dom: number): number { return todo('federalism.room'); }
/** A hatásköri egyensúly eltolása (törvény vagy bírósági döntés nyomán); naplóz. */
export function shift(w: World, dom: number, d: number, why: string[]): void { todo('federalism.shift'); }
/** A szövetségi kormánnyal leginkább ütköző tagállamok (sorszám és mérték), a legerősebbel kezdve. */
export function conflicts(us: UsState, n?: number): [number, number][] { return todo('federalism.conflicts'); }
