/**
 * Pártok és belső áramlataik. A két nagy párt nem egységes: mindegyikben több áramlat verseng (saját iránnyal, vezető alakkal, területi súlyokkal); a párt programja az áramlatok
 * befolyással súlyozott átlaga. A tagállami pártszervezet áramlat-összetétele eltér az országostól, így a tagállami párt iránya is. Áramlat megerősödhet, elsorvadhat, kiválhat és
 * pártot alapíthat; új párt akkor marad meg, ha a választási szabályok mellett helyeket tud szerezni (a kétpártrendszer a szabályok következménye, nem beégetett adottság).
 *
 * Írt mezők: `us.par` (minden mező), `us.st[].org`.
 * Események: `init` (a két dokumentált párt és a területi pártok az adatcsomagból; az áramlatok általános modellnevekkel, kezdősúlyuk összesített modellbecslés), `month`, `year`,
 * `elected`, `cycle` (lendület és hitel a választási eredményekből), `seated`.
 * Valós személy soha nem tagja áramlatnak, és nem lehet vezető alakja; a valós csoportosulások nevét a modell nem használja.
 */
import type { PartyId, World } from '../world/types.ts';
import type { Pid, UsCurrent, UsParty, UsState } from './types.ts';
import { todo } from './todo.ts';

/** A párt (ismeretlen azonosítóra hibát dob); az élő pártok; a két országos tömb vezető pártja. */
export function party(us: UsState, id: PartyId): UsParty { return todo('parties.party'); }
export function live(us: UsState): UsParty[] { return todo('parties.live'); }
export function majors(us: UsState): [UsParty, UsParty] { return todo('parties.majors'); }
/** A párt neve, rövidítése, színe a megjelenítéshez (megszűnt pártra is). A '' azonosítóra: „független”; az UNKNOWN azonosítóra: „nincs dokumentált adat”. */
export function label(us: UsState, id: PartyId | ''): { n: string; s: string; col: string } { return todo('parties.label'); }
/** Az élő áramlatok; egy áramlat az `id`-je szerint. */
export function currents(p: UsParty): UsCurrent[] { return todo('parties.currents'); }
export function current(us: UsState, id: PartyId, cu: string): UsCurrent | undefined { return todo('parties.current'); }

/** A tagállami pártszervezet áramlat-összetétele (a párt `cur` tömbjének sorrendjében, összege 1), iránya és stílusa (az áramlatok ezzel súlyozott átlaga), ereje 0…1. */
export function stateMix(us: UsState, st: number, id: PartyId): number[] { return todo('parties.stateMix'); }
export function statePos(us: UsState, st: number, id: PartyId): number[] { return todo('parties.statePos'); }
export function stateSty(us: UsState, st: number, id: PartyId): number[] { return todo('parties.stateSty'); }
export function orgOf(us: UsState, st: number, id: PartyId): number { return todo('parties.orgOf'); }
/** A tagállamban jelöltet állítani képes pártok (szervezettség és a szavazólapra kerülés szabálya szerint), a legerősebbel kezdve. */
export function viable(w: World, st: number): PartyId[] { return todo('parties.viable'); }
/** Két irányvektor távolsága (a négy tengely súlyozott euklideszi távolsága); a két nagy tömb programtávolsága a fő tengelyen. */
export function dist(a: readonly number[], b: readonly number[]): number { return todo('parties.dist'); }
export function polarisation(us: UsState): number { return todo('parties.polarisation'); }

/** A szavazási csoport, amelyben a személy szavazatai összesítve megjelennek: a pártja, független tagnál a frakció, amelyhez csatlakozott, különben `oth`. */
export function groupOf(us: UsState, pid: Pid, party: PartyId | ''): string { return todo('parties.groupOf'); }
/** A párt, amelynek frakciójához egy független vagy harmadik párti tag csatlakozik a megadott kamarában (a programtávolság alapján; '' = egyikhez sem). */
export function caucusWith(us: UsState, party: PartyId | '', pos?: readonly number[]): PartyId | '' { return todo('parties.caucusWith'); }

export interface NewParty { n: string; s: string; col?: string; pos: number[]; sty: number[]; from?: PartyId; cu?: string; only?: number; why: string[]; src?: 'sim' | 'user' }
/** Új párt alapítása (kiválás esetén `from` és `cu`: a kiváló áramlat a régi pártban megszűnik, az újban alapító áramlat lesz; a kitalált tagjai átlépnek). Naplóz, `party` értesítést küld. */
export function found(w: World, o: NewParty): UsParty { return todo('parties.found'); }
/** Párt megszűnése vagy beolvadása. A valós tagok a dokumentált megjelölésükkel, frakción kívül ülnek tovább a megbízatásuk végéig. */
export function dissolve(w: World, id: PartyId, o: { into?: PartyId; why: string[] }): void { todo('parties.dissolve'); }
/** Egy áramlat lendületének és vereségszámlálójának módosítása (jelölési küzdelmek és választások nyomán). */
export function pushCurrent(w: World, id: PartyId, cu: string, d: { mom?: number; lost?: number }): void { todo('parties.pushCurrent'); }
/** A párt hitelvesztésének változása (kudarcok, megosztottság, kitalált szereplők botrányai; negatív érték: javulás). */
export function discredit(w: World, id: PartyId, x: number, why: string[]): void { todo('parties.discredit'); }
/** A tagállami szervezet erejének változása. */
export function organise(w: World, st: number, id: PartyId, x: number): void { todo('parties.organise'); }
/**
 * A választói modell havi (és kezdőnapi) visszajelzése: az áramlatok súlyának célértéke a párt saját szavazói között – országosan (`nat`, a párt `cur` tömbjének sorrendjében, összege ≤ 1)
 * és tagállamonként (`st[tagállam]`, ugyanabban a sorrendben). A `wb` és a tagállami szervezetek összetétele ehhez igazodik lassan (kb. két választási ciklus időállandóval);
 * a kezdőnapon közvetlenül ezt veszi fel. `free`: a párt szavazóinak az a hányada, amelyhez egyik áramlat sincs közel, és e csoport átlagos iránya (új áramlat keletkezésének feltétele).
 */
export function feedMix(w: World, id: PartyId, nat: readonly number[], st: readonly (readonly number[])[], free?: { w: number; pos: readonly number[] }): void { todo('parties.feedMix'); }
/** Áramlat sorsolása egy új kitalált tisztségviselőnek vagy jelöltnek: a tagállami szervezet összetétele és (ha megadott) a körzet előválasztói szerint. */
export function drawCurrent(us: UsState, st: number, id: PartyId, u: number, mix?: readonly number[]): string { return todo('parties.drawCurrent'); }
