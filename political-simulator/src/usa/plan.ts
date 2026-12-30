/**
 * Körzetbeosztások olvasása (alapfájl, nem modul): a `UsPlan` tömörített oszlopainak kibontása és a lapok–körzetek megfeleltetése.
 * Tiszta függvények az állapot és az adatcsomag fölött; számolt gyorsítótáruk a beosztás objektumához kötött (WeakMap), az állapotba nem írnak.
 * A beosztást a census.ts írja; a választói modell (voters.ts) és a térkép ezen a fájlon keresztül olvassa.
 */
import type { UsPlan, UsState } from './types.ts';
import { todo } from './todo.ts';

/** Egy tagállam lapjainak körzetbeosztása: laponként az első körzet száma (1-től), a második körzeté (0 = nincs) és a második körzetbe eső népesség aránya (0…1). A tömbök a tagállam lapjainak adatcsomagbeli sorrendjében állnak. */
export interface FaceMap { d1: Int16Array; d2: Int16Array; f2: Float32Array }
export function faceMap(us: UsState, plan: UsPlan, st: number): FaceMap { return todo('plan.faceMap'); }
/** A jelöltállításkor és a megadott napon tartott választáson érvényes kongresszusi beosztás (az elfogadott új beosztás a `from` naptól). */
export function planAt(us: UsState, day: number): UsPlan { return todo('plan.planAt'); }
/** A körzetek népessége egy tagállamban a beosztás és a lapok népessége szerint (index: körzetszám − 1). */
export function districtPops(us: UsState, plan: UsPlan, st: number): number[] { return todo('plan.districtPops'); }
/** A beosztás ellenőrzése egy tagállamra: minden lap körzethez tartozik, a körzetszámok 1…n, a népességi eltérés a megengedett határon belül; a hibák listája (üres = rendben). */
export function planErrors(us: UsState, plan: UsPlan, st: number, tol: number): string[] { return todo('plan.planErrors'); }
/** A régi beosztás egy körzetének megoszlása az új beosztás körzetei között a népesség szerint (a hivatalban lévő képviselő új körzetének kijelöléséhez): [új körzetszám, népességarány] csökkenő sorrendben. */
export function overlap(us: UsState, a: UsPlan, b: UsPlan, st: number, d: number): [number, number][] { return todo('plan.overlap'); }
