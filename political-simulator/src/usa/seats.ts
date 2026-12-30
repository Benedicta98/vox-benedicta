/**
 * Helyek és megbízatások: ki milyen tisztséget tölt be, mióta és milyen úton; a megválasztottak hivatalba lépése; a pályaállomások.
 * A program minden tisztségváltozása ezen a modulon megy át (`seat`, `vacate`, `elect`, `electChamber`, `putCol`), így a napló, a pályaállomások,
 * a `doc` jelölés törlése, a számolt mutatók érvényesítése (`us.sv`) és a `seated` értesítés egy helyen történik.
 *
 * Írt mezők: `fed.pres`, `fed.vp`, `fed.cab`, `fed.hou`, `fed.del`, `fed.sen`, `fed.sc.j`; `st[].off`, `st[].so`, `st[].leg[]` (a `ln` és az `up` kivételével), `st[].tri`;
 * a `cty` tisztségoszlopai (`bd`, `ex`, `sh`, `da`, `y`, `o`, `bs`, `h`); `loc.city[].m`, `.cs`; `loc.t2` (`m`, `y`, `o`, `cb`); `loc.sb` (`p`, `y`, `o`); `loc.h`; `us.nx`; `us.sv`;
 * a személyek megbízatási mezői (`UsPerson.of`, `since`, `until`, `car`, `w`, `l`) és a valós személyek pályacsonkjai (`ppl.r`).
 * Események: `init` (összesítések és mutatók a kezdőállapotból), `load`, `due:term`, `due:sess`, `year` (a lejárt megbízatások ellenőrzése).
 */
import type { PartyId, World } from '../world/types.ts';
import type { OfficeKey, Pid, UsChamber, UsElect, UsState, UsStation } from './types.ts';
import type { ColName } from './cols.ts';
import { todo } from './todo.ts';

/** Egy tisztség betöltése egységes alakban. `h`: személy (VACANT, UNKNOWN is lehet), lappangó betöltőnél a számolt kulcs (`lat`); `p`: párt ('' független, UNKNOWN nem dokumentált, `~` pártonkívüli tisztség). */
export interface Holder { of: OfficeKey; h: Pid; p: PartyId | ''; since: number; until?: number; by?: 'el' | 'app' | 'succ'; act?: 1; doc?: 1; lat?: 1; vac?: number }
/** Létezik-e a tisztség az állapotban (pl. van-e az egységnek kormányzóhelyettese, a megyének választott seriffje). */
export function exists(us: UsState, of: OfficeKey): boolean { return todo('seats.exists'); }
/**
 * Egy helyi testület helyeinek száma: megyei testület (`CB`, a megye sorszáma), városi tanács (`CC`, a település sorszáma), iskolaszék (`SB`, az iskolakörzet sorszáma).
 * A dokumentált létszám az adatcsomagból, ahol van; különben a népességből, illetve a tanulólétszámból számolt modellfeltevés (`est`: 1). Helyenként nem vezetett testületnél 0.
 */
export function bodySeats(kind: 'CB' | 'CC' | 'SB', i: number): { n: number; est?: 1 } { return todo('seats.bodySeats'); }
/** A tisztség betöltője; `null`, ha a tisztség nem létezik. Tömörített helynél a lappangó személy kulcsa a megválasztás évéből számolt; ha az év 0, a betöltő UNKNOWN. */
export function holder(us: UsState, of: OfficeKey): Holder | null { return todo('seats.holder'); }
/** A személy jelenlegi tisztsége ('' = nincs). Valós és tárolt kitalált személyre egyaránt; számolt mutatóból (`us.sv` érvényesíti). */
export function officeOf(us: UsState, pid: Pid): OfficeKey | '' { return todo('seats.officeOf'); }
/** A megbízatás lejárta (a következő rendes ciklusváltás napja a hatályos szabályok szerint; 0 = határozatlan). */
export function termEnd(w: World, of: OfficeKey): number { return todo('seats.termEnd'); }
/** Hány megszakítás nélküli ciklust töltött a jelenlegi betöltő a helyen (a cikluskorláthoz). */
export function termsServed(w: World, of: OfficeKey): number { return todo('seats.termsServed'); }

export interface SeatOpts {
  by: 'el' | 'app' | 'succ';
  /** `doc`: a kezdőnapi dokumentált állapot (nincs naplóbejegyzés és pályaállomás); `pend`: a kezdőnap előtt eldőlt változás; `sim` (alapérték); `user`: homokozó */
  src?: 'doc' | 'pend' | 'sim' | 'user';
  /** választási különbség (arány), megbízott-e, a megbízatás kezdete (alapérték: a mai nap) és lejárta */
  m?: number; act?: 1; since?: number; until?: number;
  /** okok a naplóhoz (számszerű választási és intézményi tények) */
  why?: string[];
  /** tömörített helynél az eredet jele (cols.ts: ORIGIN) és az áramlat */
  origin?: string; cu?: string;
  quiet?: 1;
}
/**
 * Hivatalba lépés. `pid`: valós, tárolt kitalált vagy (tömörített helynél) lappangó személy; UNKNOWN is megengedett a dokumentált kezdőállapotban.
 * Ha a személy másik követett tisztséget tölt be, az megürül (ok: `moved`). Valós személy csak a zárt eseménylista szerint ültethető: dokumentált kezdőállapot (`doc`),
 * a kezdőnap előtt eldőlt változás (`pend`), a már betöltött tisztségének újabb ciklusa, vagy hivatali sorrend szerinti utódlás (`by: 'succ'`) – minden más hívás hibát dob.
 * Naplóz (log.ts: personEvent), pályaállomást ír, növeli az `us.sv` számlálót, és `seated` értesítést küld a tisztségkulccsal.
 */
export function seat(w: World, of: OfficeKey, pid: Pid, party: PartyId | '', o: SeatOpts): void { todo('seats.seat'); }
/**
 * A távozás oka: `term` a megbízatás lejárt (nem indult vagy nem választották újra), `limit` cikluskorlát, `lost` vereség az általános választáson, `primlost` vereség az előválasztáson,
 * `exit` semleges távozás („távozott hivatalából”), `moved` másik tisztségbe lépett; csak kitalált személynél: `dead` elhunyt, `resign` lemondott, `removed` elmozdították, `recalled` visszahívták.
 */
export type LeaveWhy = 'term' | 'limit' | 'lost' | 'primlost' | 'exit' | 'moved' | 'dead' | 'resign' | 'removed' | 'recalled';
/** A tisztség megürítése. Valós személynél csak `term`, `limit`, `lost`, `primlost`, `exit`, `moved` (ez utóbbi csak függő dokumentált változásnál) megengedett. Naplóz, pályaállomást ír, `seated` értesítést küld. */
export function vacate(w: World, of: OfficeKey, why: LeaveWhy, o?: { why?: string[]; quiet?: 1; day?: number }): void { todo('seats.vacate'); }
/** Megválasztott vagy kinevezett, de még hivatalba nem lépett személy felvétele (`us.nx`, nap szerint rendezve), és a `term` naptári tétel ütemezése a hivatalba lépés napjára. */
export function elect(w: World, e: UsElect): void { todo('seats.elect'); }
/** A tisztségre váró megválasztott (ha van). */
export function electOf(us: UsState, of: OfficeKey): UsElect | undefined { return todo('seats.electOf'); }
/** Megválasztott tagállami kamara összetétele: a megalakulás napjáig a `nx` mezőben vár; a `sess` naptári tételt ütemezi. `nx.d` ≤ mai nap esetén azonnal hatályos. */
export function electChamber(w: World, st: number, k: 'U' | 'L', nx: NonNullable<UsChamber['nx']>): void { todo('seats.electChamber'); }
/** Tömörített tisztségoszlop cseréje egy lépésben (tömeges választás után). A hossz és a jelkészlet ellenőrzött; `key`: megye vagy iskolakörzet a `cty.bs`, illetve nagyváros a `city.cs` oszlopoknál. */
export function putCol(w: World, col: ColName | 'cty.bs' | 'city.cs', value: string | { p: string; y: string; o: string }, key?: number): void { todo('seats.putCol'); }
/** Egyetlen tömörített hely átírása (időközi választás, megüresedés): pártkód, év, eredet. */
export function putSeat(w: World, of: OfficeKey, ch: string, year: number, origin: string, o?: { cu?: string; h?: Pid }): void { todo('seats.putSeat'); }
/** A képviselőházi helyek sorának újraépítése a tagállamonkénti helyszámokhoz (új beosztás hatályba lépésekor, a hivatalba lépések előtt): a megmaradó kulcsú helyek betöltői megmaradnak, az újak üresek. */
export function rebuildHouse(w: World, n: number[]): void { todo('seats.rebuildHouse'); }
/** Új tagállam vagy megszűnő küldötti hely kezelése: szenátusi helyek hozzáfűzése (a két legkisebb osztályba), küldötti hely törlése. */
export function admitSeats(w: World, st: number): void { todo('seats.admitSeats'); }
/** Időközi választás napjának rögzítése egy megüresedett helyen (a `UsSeat.sp` mező). */
export function setSpecial(w: World, of: OfficeKey, day: number): void { todo('seats.setSpecial'); }
/** A dokumentált irányító koalíció rögzítése egy tagállami kamarában (a kezdőállapotban, ahol nem a legnagyobb párt irányít); a következő összetétel-változásig marad. */
export function setControl(w: World, st: number, k: 'U' | 'L', ctl: string[]): void { todo('seats.setControl'); }

/** Pályaállomás felvétele (types.ts: UsStation). Valós személynél csak a megengedett jelek (E, R, D, P, T, X, S) – más jel hibát dob. Az `R` összeolvad az előzővel; `E`/`R` a győzelmek, `D`/`P` a vereségek számát növeli. */
export function station(w: World, pid: Pid, code: string, of: OfficeKey, extra?: string | number, day?: number): void { todo('seats.station'); }
/** A személy pályaállomásai (valósnál: a dokumentált pálya az adatcsomagból nem része – csak a szimuláltak). */
export function stations(us: UsState, pid: Pid): UsStation[] { return todo('seats.stations'); }

// ---------------------------------------------------------------- összesítések
/** Helyek pártonként egy szövetségi kamarában; `vac`: betöltetlen helyek (az utolsó betöltő pártja szerint külön: `vacBy`). A független tagok a `''` kulcs alatt, illetve `cau`-val a frakciójuknál is megjelennek (`grp`). */
export interface Tally { seats: Record<PartyId, number>; ind: number; vac: number; vacBy: Record<PartyId, number>; grp: Record<PartyId, number>; n: number }
export function tallyFed(us: UsState, ch: 'H' | 'S'): Tally { return todo('seats.tallyFed'); }
/** A tagállami kamara (`undefined`, ha nincs ilyen: egykamarás törvényhozás alsóháza, területek). */
export function chamber(us: UsState, st: number, k: 'U' | 'L'): UsChamber | undefined { return todo('seats.chamber'); }
/** Kormányzók pártonként (csak a tagállamok), irányított kamarák, egységes kormányzások. */
export function tallyStates(us: UsState): { gov: Record<PartyId, number>; ch: Record<PartyId, number>; tri: Record<PartyId, number> } { return todo('seats.tallyStates'); }
/** A képviselőházi hely sorszáma a `fed.hou` tömbben (−1: nincs ilyen hely); a szenátusi helyé a `fed.sen` tömbben. */
export function houseIdx(us: UsState, st: number, d: number): number { return todo('seats.houseIdx'); }
export function senIdx(us: UsState, st: number, cl: number): number { return todo('seats.senIdx'); }
/** Egy fajta összes létező tisztségkulcsa (névvel követett tisztségek: P, VP, C, J, H, D, S, G, LG, AG, SS, M a nagyvárosokban), opcionálisan egy tagállamra szűkítve. */
export function officesOf(us: UsState, kind: string, st?: number): OfficeKey[] { return todo('seats.officesOf'); }
/** A helyek alatti lépcsőfokok betöltői egy területen (a jelöltállításhoz): tisztségkulcsok a megadott fajtákból, amelyek a tagállamban (és ha megadott, a megyékben) vannak, a megadott párt színeiben. */
export function holdersIn(us: UsState, st: number, kinds: readonly string[], party: PartyId, o?: { cty?: readonly number[]; max?: number }): OfficeKey[] { return todo('seats.holdersIn'); }
