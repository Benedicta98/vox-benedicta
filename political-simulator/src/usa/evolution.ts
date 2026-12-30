/**
 * Alkotmányos és intézményi evolúció: alkotmánymódosítások (kongresszusi javaslat vagy tagállami kérelmek nyomán összehívott gyűlés; tagállami megerősítés), választási reformok,
 * új tagállamok felvétele (helyi népszavazás, kongresszusi törvény; csak az `us.st` egységei közül), intézményi szabályok átírása (vitalezárás, a bíróság létszáma és megbízatása,
 * cikluskorlátok, az elnökválasztás módja), reformmozgalmak, alkotmányos válságok, a demokratikus intézmények erősödése és gyengülése, a pártrendszer átalakulásának rögzítése.
 *
 * Minden változás a szabályokból és a szereplők döntéseiből következik: tárgyanként nyomás gyűlik (`evo.q`) a szimuláció állapotából (pl. az elektori és az országos szavazat
 * eltérése, elhúzódó leállások, torz körzetbeosztás, a bíróság és a közhangulat távolsága), ebből mozgalom, majd javaslat lesz, amelynek a rendes döntési úton kell átmennie
 * (congress.ts: propose; tagállami megerősítés a törvényhozások összetétele szerint; tagállami reform népszavazással vagy törvénnyel: states.ts).
 * Reform nem lép életbe magától: a csatlakozás, az elfogadás és a megerősítés mind kifejezett döntés. Normaszegő lépés kockázata nulla, amíg a döntő tisztséget valós személy tölti be.
 *
 * Írt mezők: `us.evo` (minden mező).
 * Események: `init`, `month`, `week`, `year`, `due:rat`, `law`, `ruling`, `cycle`, `crisis`, `party`.
 */
import type { World } from '../world/types.ts';
import type { UsAmendment, UsState } from './types.ts';
import { todo } from './todo.ts';

/** Az alkotmánymódosítások tárgyai: felirat, a szabály, amelyet elfogadásuk átír (rules.ts kulcs és érték), és a nyomás tárgya, amelyből kinőnek. */
export interface AmendDef { hu: string; rule?: [string, number | string]; q: string }
export const AMENDMENTS: Record<string, AmendDef> = {
  npv: { hu: 'az elnök közvetlen választása országos népszavazattal', rule: ['ec.mode', 'npv'], q: 'ec' },
  'term.cong': { hu: 'a kongresszusi tagok cikluskorlátja', rule: ['cong.limit.h', 6], q: 'term' },
  'term.sc': { hu: 'a legfelsőbb bírák határozott idejű megbízatása', rule: ['sc.term', 18], q: 'court' },
  'sc.size': { hu: 'a Legfelsőbb Bíróság létszámának alkotmányos rögzítése', rule: ['scotus.size', 9], q: 'court' },
  bba: { hu: 'kiegyensúlyozott szövetségi költségvetés előírása', q: 'debt' },
  cfin: { hu: 'a kampányfinanszírozás szabályozhatósága', rule: ['cfin', 'limits'], q: 'money' },
  'dc.state': { hu: 'a főváros teljes kongresszusi képviselete', q: 'dc' },
  vote: { hu: 'a választójog szövetségi garanciái', q: 'vote' },
  era: { hu: 'a nemek egyenjogúságának alkotmányos rögzítése', q: 'rights' },
  'pres.limit': { hu: 'az elnöki cikluskorlát módosítása', q: 'pres' },
};
/** Egy tárgy felgyűlt nyomása 0…1 és a nyomás hozzáadása (a hívó modul a saját eseményéből; a `why` a napló oka lesz, amikor a nyomásból mozgalom vagy javaslat nő ki). */
export function pressure(us: UsState, q: string): number { return todo('evolution.pressure'); }
export function press(w: World, q: string, x: number, why: string): void { todo('evolution.press'); }
/** A folyamatban lévő és lezárt alkotmánymódosítások egy tárgyban. */
export function amendmentsOn(us: UsState, k: string): UsAmendment[] { return todo('evolution.amendmentsOn'); }
/** Tagállami felvétel kezdeményezése (helyi népszavazással indul); `false`, ha az egység már tagállam vagy folyamatban van. */
export function admit(w: World, st: number, why: string[]): boolean { return todo('evolution.admit'); }
/** Alkotmányos válság megnyitása vagy lezárása (a `crisis` értesítéssel); a súlyosság a voters.ts és a link.ts bemenete. */
export function crisis(w: World, k: 'ec' | 'court' | 'debt' | 'succ' | 'shut', sev: number, why: string[]): void { todo('evolution.crisis'); }
export function endCrisis(w: World, why: string[]): void { todo('evolution.endCrisis'); }
/** A demokratikus intézmények állapota a szimulációban 0…1 (a választások tisztasága, a hatalmi ágak egyensúlya, a normák betartása összesítve) – a link.ts ezt tükrözi a motor intézményi mutatóiba. */
export function health(us: UsState): { v: number; parts: Record<string, number> } { return todo('evolution.health'); }
