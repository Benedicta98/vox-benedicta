/**
 * A Kongresszus: megalakulás és vezetés (házelnök, többségi és kisebbségi vezetők, frakciók), bizottságok, törvényhozási ügyek a benyújtástól az elnöki aláírásig vagy vétóig,
 * vitalezárás a Szenátusban, a vétó felülbírálása, kinevezések megerősítése, a szövetségi költségvetési folyamat (előirányzatok, átmeneti finanszírozás, kormányzati leállás,
 * adósságplafon), felelősségre vonás (csak kitalált tisztségviselő ellen), intézményi szabályok módosítása.
 *
 * Szavazás: az ügy vágópontja a fő tengelyen; a tagok álláspontja a pártjuk (kitalált tagnál az áramlatuk és saját irányuk) szerint – valós tag egyéni szavazata nincs tárolva
 * és megjelenítve, az eredmény csoportonként összesítve áll (`UsMeasure.v`; önálló cella csak legalább öt taggal vagy csupa kitalált taggal). Valós tagnál nincs távolmaradás.
 * Az elnök aláírása vagy vétója a hivatal aktusa: az elnök pártjának programjából és az ügy irányából számolt szabály (`signOrVeto`); ha az elnök a játékos, a döntés az övé.
 * Normaszegő lépés (pl. a vita lezárásának egyoldalú átírása válsághelyzetben) kockázata nulla, amíg a döntő tisztséget valós személy tölti be.
 * A leállás a finanszírozási határidő elmulasztásából következik, és engedmény révén ér véget (a felek közvélemény szerinti felelőssége és a hátralévő kitartás alapján).
 *
 * Írt mezők: `fed.cong`, `fed.ctl`, `fed.lead`, `fed.com`, `fed.msr`, `fed.done`, `fed.pol`, `fed.bud`, `fed.imp`.
 * Események: `init` (a 120. Kongresszus megalakulása a dokumentált jelöltekkel), `seated` (`B:cong`: új Kongresszus; egyedi helyek: vezetők és többség frissítése), `day` (esedékes ügyek),
 * `week` (napirend: új ügyek a többség programjából és a helyzetből), `month`, `year` (pénzügyi év naptára), `due:fund`, `due:debt`, `ruling`.
 */
import type { PartyId, World } from '../world/types.ts';
import type { MeasureKind, OfficeKey, Pid, UsMeasure, UsState } from './types.ts';
import { todo } from './todo.ts';

export interface Proposal {
  k: MeasureKind; t: string; by: PartyId; cu?: string; ch?: 'H' | 'S';
  dom?: number; to?: number; wt: number; why: string[];
  nom?: { p: Pid; of: OfficeKey }; ref?: string; rule?: [string, number | string];
  /** az első szavazás legkorábbi napja (alapérték: a szokásos ütem szerint) */
  due?: number;
}
/** Ügy benyújtása. `null`: a napirend megtelt (CAPS.msr) vagy azonos tárgyú ügy már folyamatban van. Kinevezésnél a jelölt mindig kitalált személy (valós jelöltre hibát dob). */
export function propose(w: World, p: Proposal): UsMeasure | null { return todo('congress.propose'); }
/** Egy folyamatban lévő vagy lezárt ügy az azonosítója szerint. */
export function measure(us: UsState, id: string): UsMeasure | undefined { return todo('congress.measure'); }
/** Az elnöki döntés szabálya: aláírja-e az elnök hivatala az ügyet (az elnök pártjának programja, az ügy iránya és súlya, a felülbírálás esélye alapján), az okokkal. */
export function signOrVeto(w: World, m: UsMeasure): { sign: boolean; why: string[] } { return todo('congress.signOrVeto'); }
/** A játékos döntése: elnökként aláírás vagy vétó; tagként a saját szavazata (career.ts hívja). */
export function decidePres(w: World, id: string, sign: boolean): void { todo('congress.decidePres'); }
export function castPlayer(w: World, id: string, yea: boolean): void { todo('congress.castPlayer'); }
/** A szövetségi szakpolitika elmozdítása egy területen (törvény, elnöki rendelet vagy bírósági döntés következményeként); naplóz. Ez a `fed.pol` egyetlen írója. */
export function applyPolicy(w: World, dom: number, to: number, by: 'law' | 'eo' | 'court', why: string[]): void { todo('congress.applyPolicy'); }

/** A kamara tagjainak eloszlása a fő tengelyen: a megadott hányadnál álló tag álláspontja (medián: 0,5; a vitalezárás és a felülbírálás sarokpontjaihoz). Valós tag a pártja mediánjával számít. */
export function pivot(us: UsState, ch: 'H' | 'S', q: number): number { return todo('congress.pivot'); }
/** A többséget adó pártok (`fed.ctl`), a kamara megoszlása szavazási csoportonként, és hogy megosztott-e a kormányzás. */
export function majority(us: UsState, ch: 'H' | 'S'): PartyId[] { return todo('congress.majority'); }
export function groups(us: UsState, ch: 'H' | 'S'): Record<string, number> { return todo('congress.groups'); }
/** A leállási napok száma a megadott (vagy a folyó) pénzügyi évben; tart-e éppen leállás. */
export function shutdownDays(us: UsState, fy?: number): number { return todo('congress.shutdownDays'); }
export function inShutdown(us: UsState): boolean { return todo('congress.inShutdown'); }
/** Felelősségre vonási eljárás indítása kitalált tisztségviselő ellen (valós személyre hibát dob). */
export function impeach(w: World, of: OfficeKey, why: string[]): boolean { return todo('congress.impeach'); }
