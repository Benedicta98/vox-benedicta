/**
 * Mit enged a fennálló rend a játszott országban: a naptár, a törvényhozás és a tisztségek EGYETLEN kérdezett helye.
 *
 * Ide kerül (N1 csomag, s3-design.md 7. szakasz): az `orderOf` igazságtáblája a rezsimrekord jelzőiből (`P.junta`, `P.sus`, `P.tr`, `P.unel`, a besorolás) és a `Government.kind`-ból, tárolás nélkül, ebben a sorrendben:
 * junta, suspended, opening, limited, emergency, annulled, managed, crown, normal; és minden kérdés válasza ebből. Aki kérdez: game/tick.ts, politics/{calendar,formation,life,turning}.ts, institutions/country.ts,
 * gov/{parliament,agenda}.ts, events/threads.ts, game/commands.ts, local/*.
 *
 * MOST: a rend mindig a rendes alkotmányos működés, és a válaszok ezt tükrözik. Ezt a modult még senki nem hívja.
 */
import type { Actor, Command, InstitutionSpec, World } from '../world/types.ts';

export type Order = 'junta' | 'suspended' | 'opening' | 'limited' | 'emergency' | 'annulled' | 'managed' | 'crown' | 'normal';
export type VoteKind = 'parliament' | 'president' | 'by' | 'local' | 'ep' | 'referendum';
/** `free`: a szavazás megtartható és dönt; `managed`: a dátum továbblép, jegyzőkönyv készül, semmi nem változik; `none`: nincs szavazás, a dátum továbblép */
export type VoteRule = 'free' | 'managed' | 'none';
/** egy kivezető út a mostani rendből: a neve, a mai évi esélye a motor saját képletéből, és (ha van) a kitűzött napja */
export interface WayOut { k: string; name: string; yearly: number; day?: number }

export function orderOf(_w: World): Order { return 'normal'; }
/** tartható-e az adott szavazás a mostani rendben */
export function votes(_w: World, _kind: VoteKind): VoteRule { return 'free'; }
/** ülésezik-e a ház */
export function sits(_w: World): boolean { return true; }
/** a választás kormányt ad-e (uralkodói kormányzásnál nem) */
export function formsGov(_w: World): boolean { return true; }
/** kiírható-e előrehozott választás */
export function maySnap(_w: World): boolean { return true; }
/** benyújtható-e bizalmatlansági vagy bizalmi indítvány */
export function mayMotion(_w: World): boolean { return true; }
/** a kormány rendeletekkel kormányoz-e */
export function byDecree(_w: World): boolean { return false; }
/** betölthet-e a személy csúcstisztséget: az első törés (`Nation.power.brk`) után dokumentált személy (`Actor.q`) a világ végéig nem */
export function mayLead(_w: World, _a: Actor): boolean { return true; }
/** A választási rendszer EGYETLEN írója: a `Nation.electoral` és a `Country.inst.electoral` új játékban ugyanaz a tárgy, betöltés után kettő. */
export function setElectoral(w: World, e: InstitutionSpec['electoral']): void { w.nation.electoral = e; w.countries[w.focus].inst.electoral = e; }
/** miért nem hajtható végre a parancs a mostani rendben (magyar mondat), vagy null, ha nincs akadálya */
export function whyNot(_w: World, _c: Command): string | null { return null; }
/** a mostani rendből kivezető nyitott utak */
export function outlook(_w: World): WayOut[] { return []; }
