/**
 * Népesség, népszámlálás, mandátumelosztás és körzetbeosztás.
 *  - Évente: az egységek, megyék és települések népességének becslése (természetes változás, belföldi vándorlás a tagállami gazdaságból, bevándorlás).
 *  - Tízévente (a 0-ra végződő évek április 1-je): népszámlálás; a képviselőházi helyek újraosztása az egyenlő arányok módszerével (minden tagállamnak legalább egy hely);
 *    az elektorszámok ebből következnek; a tagállamok új kongresszusi beosztást fogadnak el a saját szabályuk szerint (törvényhozás, bizottság, bíróság), amely a következő
 *    Kongresszustól hatályos. Az egységes pártirányítású törvényhozás a saját javára rajzol (a mérték a szabályoktól és a bírói kontrolltól függ); per indulhat ellene.
 *  - A kongresszusi beosztás a térképi lapok fölötti hozzárendelés (legfeljebb két körzet laponként); a tagállami kamarákhoz nem készül szimulált térkép: az újrarajzolás
 *    a körzetek alapértékét tolja el (`UsChamber.ln`, jelölt modellbecslés).
 * Követelmények: népességi eltérés ≤ 0,5%, összefüggő körzetek, az egyenlő arányok módszere visszaadja a 2020-as dokumentált elosztást; egy tagállam beosztása ≤ 30 ms, egy népszámlálás ≤ 0,6 s.
 *
 * Írt mezők: `us.geo` (minden mező), `us.st[]` (`pop`, `ev`, `hs`, `evN`, `hsN`), `us.cty.pg`, `us.loc.city[].pg`, `us.loc.t2.pg`, `us.st[].leg[].ln`.
 * Események: `init`, `year`, `due:census`, `due:apport`, `due:redist`, `due:plan`, `ruling` (körzethatár-ügy), `rule` (újrarajzolási szabály változása).
 */
import type { PartyId, World } from '../world/types.ts';
import type { UsPlan, UsState } from './types.ts';
import { todo } from './todo.ts';

/** Az egyenlő arányok (Huntington–Hill) módszere: `seats` hely elosztása a népességek között, egységenként legalább `min` hellyel. Tiszta függvény. */
export function apportion(pops: readonly number[], seats: number, min?: number): number[] { return todo('census.apportion'); }
/** A következő népszámlálás éve; az egység népessége a megadott napon (becslés a legutóbbi népszámlálásból és az éves változásból). */
export function nextCensus(us: UsState): number { return todo('census.nextCensus'); }
export function popOf(us: UsState, st: number): number { return todo('census.popOf'); }
/**
 * Kongresszusi beosztás rajzolása egy tagállamra `n` körzettel. `bias`: −1…1, mennyire rajzol a `pa` párt javára (0 = semleges, összefüggő és tömör körzetek);
 * az eredmény a tagállam lapjainak hozzárendelése az `UsPlan` oszlopainak megfelelő alakban. Determinisztikus a `key` szerint.
 */
export function drawPlan(w: World, st: number, n: number, o: { pa: PartyId | ''; bias: number; key: string }): { of: string; o2: string; fr: string } { return todo('census.drawPlan'); }
/** Évtized közbeni újrarajzolás kezdeményezése egy tagállamban (ahol a szabály engedi); `false`, ha nem lehetséges. */
export function redraw(w: World, st: number, k: 'cd' | 'su' | 'sl', why: string[]): boolean { return todo('census.redraw'); }
/** A beosztás torzítása egy tagállamban: a helyek várható megoszlása és a szavazatarány közti eltérés a `top[0]` javára (hatékonysági rés jellegű mérőszám). */
export function skew(w: World, plan: UsPlan, st: number): number { return todo('census.skew'); }
