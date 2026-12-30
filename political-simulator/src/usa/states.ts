/**
 * Tagállami kormányzás: mind az 56 egységben a kormányzó és a törvényhozás viszonya (egységes vagy megosztott kormányzás, vétó és felülbírálás), ülésszakok, költségvetés és adórendszer
 * a kiegyensúlyozott költségvetés szabályával, szakpolitika 12 területen (köztük oktatás és egészségügy), a tagállami legfelsőbb bíróság összetétele a kiválasztási szabály szerint,
 * tagállami alkotmánymódosítások, népszavazások és választói kezdeményezések, a tagállam gazdasága az országoshoz képest.
 * A szakpolitika a kormányzó erők tagállami pártprofilja felé mozog (parties.ts: statePos) – ezért ugyanazon párt vezette tagállamok is eltérő irányba fejlődhetnek –,
 * a közhangulat pedig termosztatikusan ellene tart. A területek és a főváros jogállása szerinti korlátok érvényesek (pl. a főváros törvényeit a Kongresszus felülbírálhatja).
 *
 * Írt mezők: `us.st[].pol`, `mood`, `bud`, `eco`, `ap`, `ct`, `bm`, `am`, `lock`; `us.el.bh`. A szabályokat a rules.ts `setRule` függvényével módosítja.
 * Események: `init`, `month` (gazdaság, költségvetés, szakpolitika, megítélés), `year` (pénzügyi év, ülésszak), `seated` (`B:leg:<ÁL>`, G kulcsok), `due:ballot` (tagállami kulcsok),
 * `ruling`, `law` (szövetségi törvény hatása), `cycle`.
 */
import type { World } from '../world/types.ts';
import type { UsBallot, UsState } from './types.ts';
import { todo } from './todo.ts';

/** A tagállam kormányzásának képe: a kormányzó pártja, a kamarák többsége, egységes-e, a vétó felülbírálható-e a jelenlegi összetétellel. */
export interface StateGov { gov: string; u: string[]; l: string[]; tri: string; override: boolean; np: boolean }
export function stateGov(us: UsState, st: number): StateGov { return todo('states.stateGov'); }
/** Népszavazás kiírása (törvényhozás, választói kezdeményezés, törvény elleni népszavazás, visszahívás – ez utóbbi csak kitalált tisztségviselő ellen). `null`: a szabályok nem engedik, vagy megtelt a keret (CAPS.bm). */
export function ballot(w: World, b: Omit<UsBallot, 'id' | 'sup'>): UsBallot | null { return todo('states.ballot'); }
/** A tagállami szakpolitika elmozdítása egy területen (törvény, népszavazás, bírósági döntés, szövetségi előírás nyomán); naplóz. A `st[].pol` egyetlen írója. */
export function applyPolicy(w: World, st: number, dom: number, to: number, by: 'law' | 'ballot' | 'court' | 'fed', why: string[]): void { todo('states.applyPolicy'); }
/** A tagállamok szórása egy szakpolitikai területen, és két tagállam szakpolitikai távolsága (mérésekhez és a felülethez). */
export function spread(us: UsState, dom: number): number { return todo('states.spread'); }
export function policyDist(us: UsState, a: number, b: number): number { return todo('states.policyDist'); }
/** A tagállami legfelsőbb bíróság döntése egy tagállami ügyben (testületi szintű modellfeltevés az összetételből): helyt ad-e. */
export function stateCourt(w: World, st: number, dir: number, key: string): boolean { return todo('states.stateCourt'); }
