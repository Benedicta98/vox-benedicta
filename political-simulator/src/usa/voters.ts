/**
 * Választói modell: a területi egységek pártpreferenciái, az országos környezet, a részvétel, és a szavazások eredménye.
 *
 * Két szint:
 *  - szerkezeti számítás a térképi lapok fölött (legfeljebb havonta, illetve minden választási nap előtt az érintett tagállamokra): laponként a pártok hasznossága
 *      U_p(f) = a_p(tagállam) + Σ_k x_k(f)·[−κ·‖pos_p − V_k‖² + T_kp] + r_p(megye) + o_p(f),
 *    ahol x a lap népességi összetétele (K dimenzió), V a dimenziók eszménypontjai, T a csoport–párt kötődés, r a megye tartós eltolódása, o a lap megyén belüli eltérése (modellbecslés);
 *    ebből egységenként és pártonként log-arány (L_u) és egy kilengési érzékenység (k_u) készül;
 *  - a heti környezet (országos és tagállami mozgás) az egységek szintjén adódik hozzá: várakozások, esélyek és a heti versenylépés soha nem járják be a lapokat.
 * A hitelesített eredmény egyetlen pontos lapszintű számításból jön az aznap szavazó tagállamokra (`resolve`), a nap minden versenyére közös napi kilengéssel (`dayShock`).
 * A választási rendszer hatása: egyfordulós többségi rendszerben az esélytelen jelöltek szavazói részben átpártolnak (a mértéke az aktuális verseny állásából számolt, nem tárolt);
 * kétfordulós, rangsorolásos és arányos rendszerben ez gyenge – így a pártok száma a szabályok következménye.
 *
 * Írt mezők: `us.env` (minden mező), `us.cty.de`, `us.cty.ds`, `us.cty.dx`, `us.vv`.
 * Események: `init` (V és T illesztése a dokumentált 2024-es keresztmetszethez; a környezet a dokumentált 2026-os képviselőházi szavazatarányból), `load`, `week` (környezet, megítélés),
 * `month` (szerkezeti számítás, kötődések, megyei eltolódás), `year`, `party` (új vagy megszűnt párt), `plan` (új körzetbeosztás).
 * Gyorsítótár: `WeakMap<UsState, …>` az `us.vv` számlálóval érvényesítve; megjelenítő függvény soha nem ír az állapotba.
 */
import type { PartyId, World } from '../world/types.ts';
import type { UsState } from './types.ts';
import { todo } from './todo.ts';

/**
 * Területi egység kulcsa: `us` az ország, `st:<n>` tagállam (sorszám), `cd:<ÁL>-<d>` kongresszusi körzet (a jelöltállításkor érvényes beosztás szerint),
 * `su:<ÁL>-<hely>` és `sl:<ÁL>-<hely>` tagállami törvényhozási hely körzete, `cty:<n>` megye, `pl:<n>` település, `sd:<n>` iskolakörzet.
 */
export type UnitKey = string;
/** Választásfajta (a részvételt és az országos hangulat súlyát határozza meg): elnökválasztás, félidős, páratlan évi, időközi, előválasztás, helyi. */
export type VoteKind = 'pres' | 'mid' | 'odd' | 'sp' | 'prim' | 'local';
/** A szavazás rendszere a stratégiai átpártolás szempontjából. */
export type VoteSys = 'plur' | 'runoff' | 'rcv' | 'top2' | 'top4' | 'jungle' | 'pr';

/** Várakozás névtelen (átlagos) jelöltekkel: arányok a megadott pártok sorrendjében (összegük 1), kilengési érzékenység, várható részvétel (a választókorú népesség aránya). */
export interface Baseline { s: number[]; k: number; to: number }
export function baseline(w: World, u: UnitKey, parties: readonly PartyId[], kind?: VoteKind): Baseline { return todo('voters.baseline'); }
/** A két országos tömb várható különbsége az egységben névtelen jelöltekkel (arány, a `top[0]` javára pozitív). Gyors: nem jár be lapokat. */
export function lean(w: World, u: UnitKey): number { return todo('voters.lean'); }
/** Az egység szavazásra jogosult népessége (a választókorú népesség becslése a kezdőnapi adatból és a népességváltozásból). */
export function electorate(w: World, u: UnitKey): number { return todo('voters.electorate'); }

/**
 * Jelölt a szavazásban. `pa`: párt ('' = független); `fu`: további pártsorok; `v`: a jelölt saját többlete log-hasznosságban (erő, hivatalban lét, kampány, pénz, botrány – a race.ts számolja);
 * `pos`: saját iránya (ha eltér a tagállami pártétól); `cu`: áramlata (előválasztáson a mezőny ezen oszlik meg); `home`: a jelölt megyéje (helyi többlet).
 */
export interface VCand { pa: PartyId | ''; fu?: PartyId[]; v: number; pos?: readonly number[]; cu?: string; home?: number }
/** Eredmény: arányok a jelöltek sorrendjében, részvétel, leadott szavazatok száma; rangsorolásos rendszerben a fordulók; `raw`: az átpártolás előtti arányok. */
export interface VResult { s: number[]; to: number; n: number; rounds?: number[][]; raw?: number[] }
export interface VOpts {
  kind: VoteKind; sys: VoteSys; day: number;
  /** előválasztásnál a párt, amelynek szavazói döntenek (nyitott előválasztásnál a szabály szerinti bővítéssel: `open` 0…1) */
  party?: PartyId; open?: number;
  /** az eredmény kulcsa a pontos számlálási zajhoz (versenyazonosító) */
  key: string;
}
/** Egy verseny hitelesített eredménye az egységben: pontos lapszintű számítás a jelöltek saját többletével, a napi közös kilengéssel és a rendszer szerinti átpártolással. */
export function resolve(w: World, u: UnitKey, c: readonly VCand[], o: VOpts): VResult { return todo('voters.resolve'); }
/**
 * Országos verseny (elnökválasztás, országos előválasztási nap) minden tagállamra egy menetben: tagállamonként egy eredmény (az `st` sorszámok sorrendjében; a nem szavazó egységeknél `null`),
 * `cd`: ahol kérik, kongresszusi körzetenként is (az elektorait körzetenként osztó tagállamokhoz), `cty`: megyénkénti különbség a két nagy tömb között (a térképhez).
 */
export interface NatResult { st: (VResult | null)[]; cd?: Record<number, VResult[]>; cty?: Float32Array; nat: VResult }
export function resolveNation(w: World, c: readonly VCand[], o: VOpts & { cdFor?: readonly number[]; counties?: boolean; only?: readonly number[] }): NatResult { return todo('voters.resolveNation'); }
/**
 * Sok egyszerű (két tömb közötti, névtelen jelöltekkel vívott) verseny tömeges eredménye: egységenként a `top[0]` tömb aránya a kétpárti szavazatból a napi kilengéssel és
 * egységenkénti zajjal; `v`: az egységenkénti többlet a `top[0]` javára (hivatalban lét stb.), ha van. A tagállami törvényhozási és helyi helyek tömeges választásához.
 */
export function resolveMany(w: World, units: readonly UnitKey[], o: { kind: VoteKind; day: number; v?: ArrayLike<number> }): Float32Array { return todo('voters.resolveMany'); }
/** Népszavazási kérdés támogatottsága az egységben: egy szakpolitikai terület új állása (0…1) a jelenlegivel szemben, vagy intézményi kérdés a megadott támogatói profillal. */
export function question(w: World, u: UnitKey, q: { dom?: number; to?: number; from?: number; pos?: readonly number[]; base?: number; key: string; day: number }): { yes: number; to: number } { return todo('voters.question'); }

/** A pártalapérték súlya a jelölt saját tényezőivel szemben a megadott választásfajtánál (elnökválasztáson 1; másutt az `env.pid` függvénye). A race.ts a jelölti hatásokat ennek megfelelően skálázza. */
export function partyWeight(us: UsState, kind: VoteKind): number { return todo('voters.partyWeight'); }
/** A 12 szakpolitikai terület (types.ts: DOMAINS) vetítése a négy iránytengelyre: területenként négy súly (összegük 1). Közös tábla a népszavazásokhoz, a szavazásokhoz és a programokhoz (modellfeltevés). */
export const DOMAIN_AXES: readonly (readonly number[])[] = [
  [0.85, 0.05, 0.05, 0.05], // tax
  [0.8, 0.1, 0.05, 0.05], // welfare
  [0.75, 0.15, 0.05, 0.05], // health
  [0.4, 0.45, 0.05, 0.1], // edu
  [0.85, 0.05, 0.05, 0.05], // labor
  [0.55, 0.3, 0.05, 0.1], // env
  [0.05, 0.6, 0.25, 0.1], // guns
  [0.05, 0.85, 0.05, 0.05], // repro
  [0.1, 0.2, 0.15, 0.55], // immig
  [0.1, 0.35, 0.5, 0.05], // justice
  [0.05, 0.2, 0.65, 0.1], // vote
  [0.05, 0.7, 0.15, 0.1], // civil
];
/** A párt előválasztói között az áramlatok súlya az egységben (a párt `cur` tömbjének sorrendjében, összege 1) – a fülkék és a csoportkötődések alapján. */
export function primaryMix(w: World, u: UnitKey, party: PartyId): number[] { return todo('voters.primaryMix'); }
/** A nap közös kilengése: országos tag pártonként (log-hasznosság) – azonos napra mindig ugyanaz (a `us.seed`-ből és a napból számolt), így az aznapi versenyek együtt mozognak. */
export function dayShock(w: World, day: number): Record<PartyId, number> { return todo('voters.dayShock'); }
/** Eseményből következő lökés a környezetre: pártonkénti eltolás (log-hasznosság, idővel lecseng), az elnöki megítélés összetevőinek eltolása. A hívó naplózza az okot. */
export function nudge(w: World, o: { p?: Record<PartyId, number>; ap?: number; apk?: number; st?: number; half?: number }): void { todo('voters.nudge'); }
/** Az elnöki hivatal megítélése a szimulációban (0…100) és a kormányzóé egy tagállamban. */
export function approval(us: UsState, st?: number): number { return todo('voters.approval'); }
/** A két országos tömb vezető pártjának cseréje (ha egy harmadik párt tartósan megelőzi valamelyiket): minden kétosztatú oszlop egy lépésben íródik át. */
export function rebaseTop(w: World, a: PartyId, b: PartyId): void { todo('voters.rebaseTop'); }

/** Az egység népességi és gazdasági profilja a megjelenítéshez (a kezdőnapi dokumentált értékek és a szimulált elmozdulás külön jelölve). */
export interface UnitProfile { pop: number; vap: number; x: number[]; xs: ('doc' | 'est')[]; inc: number; dens: number; lean: number; drift: number }
export function profile(w: World, u: UnitKey): UnitProfile { return todo('voters.profile'); }
/** Térképréteg: a két tömb várható különbsége egy szint minden egységére (tagállamok, megyék, kongresszusi körzetek, egy tagállam törvényhozási körzetei). Gyorsítótárazott; nem ír az állapotba. */
export function leanLayer(w: World, level: 'st' | 'cty' | 'cd' | 'su' | 'sl', st?: number): Float32Array { return todo('voters.leanLayer'); }
/** A népességi csoportok támogatása pártonként (K érték, arány) – az ideológiai megoszlás megjelenítéséhez. */
export function groupSupport(w: World, u: UnitKey, party: PartyId): number[] { return todo('voters.groupSupport'); }
