/**
 * Szövetségi választások: elnökválasztás az elektori kollégiummal (összesítés, hitelesítés, elektorok szavazása, kongresszusi összeszámlálás, szükség esetén kongresszusi döntés),
 * a Képviselőház mind a helyei kétévente, a Szenátus osztályainak rotációja, időközi választások és a megüresedett szenátusi helyek betöltése a tagállami szabály szerint,
 * újraszámlálások és választási jogviták a szoros eredményeknél.
 *
 * Az elektorok száma és elosztása a hatályos szabályokból számolt (rules.ts: `ec.mode`, `ec.alloc`, `npvic`, `dc.ev`); a megállapodás (NPVIC) csak akkor lép életbe, ha a tagjai
 * az elektorok többségét adják. Vitatott eredmény a különbségből és kis számlálási hibából adódik, nem sorsolt eseményből.
 * A megüresedett szenátusi helyre kinevezett személy mindig kitalált.
 *
 * Írt mezők: `us.el.ec`, `us.el.hist` (a választási nap összesítésének létrehozása és a szövetségi mezői; `fl[0..1]`), `us.el.cm`, `us.el.hm`.
 * Események: `init`, `year` (naptár 26 hónapra előre), `due:gen`, `due:special` (H, D, S kulcsok), `due:cert` (`ec:<év>`), `due:ecmeet`, `due:eccount`, `due:contingent`, `seated` (megüresedések).
 */
import type { PartyId, World } from '../world/types.ts';
import type { UsCycle, UsState } from './types.ts';
import { todo } from './todo.ts';

/** Elnökválasztási év-e (a ciklus a dokumentált 2024-es évhez igazodik; alkotmánymódosítás változtathat a hosszán). */
export function isPresYear(w: World, y: number): boolean { return todo('electFederal.isPresYear'); }
/** A megadott évben választó szenátusi osztály (1–3). */
export function senateClass(y: number): 1 | 2 | 3 { return todo('electFederal.senateClass'); }
/** Az elektori kollégium létszáma és a győzelemhez szükséges szám a hatályos szabályok és helyszámok szerint. */
export function college(w: World): { n: number; need: number } { return todo('electFederal.college'); }
/** Az országos népszavazati megállapodás tagjainak elektorszáma és hatályossága. */
export function compact(w: World): { ev: number; on: boolean; st: number[] } { return todo('electFederal.compact'); }
/** Egy választási nap összesítése az éve szerint; a legutóbbi adott fajtájú. */
export function cycleOf(us: UsState, y: number): UsCycle | undefined { return todo('electFederal.cycleOf'); }
export function lastCycle(us: UsState, k?: UsCycle['k']): UsCycle | undefined { return todo('electFederal.lastCycle'); }
/** A választási nap összesítésének megnyitása vagy lekérése (az elect-state és az elect-local ebbe írja a saját mezőit: `gov`, `ch`, `tri`, `fl[2..3]`). */
export function cycleFor(w: World, y: number, day: number, k: UsCycle['k']): UsCycle { return todo('electFederal.cycleFor'); }
/** Az elnök pártjának félidős mérlege a legutóbbi félidős választáson (helyek változása a Képviselőházban) – mérésekhez. */
export function midtermLoss(us: UsState): number | undefined { return todo('electFederal.midtermLoss'); }
/** A szövetségi kormányzás megoszlása: az elnök pártja, a két kamara többsége, megosztott-e. */
export function federalControl(us: UsState): { pres: PartyId | ''; h: PartyId[]; s: PartyId[]; divided: boolean } { return todo('electFederal.federalControl'); }
