/**
 * Szabályok: a szövetségi és tagállami intézményi és választási szabályok értékei (az adatcsomag dokumentált értéke a kezdőnapon, vagy a szimulációban elfogadott reform),
 * és a törvényes időpontok. A szabály hatóköre: −1 = szövetségi, 0…55 = az egység sorszáma. Az érték forrása minden kulcsnál lekérdezhető (ruleInfo).
 * A kulcsok az adatcsomag kulcsai (pack-rules.ts: RULE_KEYS tagállami, FED_RULE_KEYS szövetségi), kiegészítve az alábbi, csak a szimulációban létező kulcsokkal (SIM_RULES),
 * amelyekhez nincs dokumentált adat: ezek alapértéke modellfeltevés. A nem igazolt adatcsomag-cella értéke is modellfeltevésként jelenik meg, soha nem dokumentált szabályként.
 *
 * Írt mezők: `us.st[].ru`, `us.st[].lock`, `us.evo.ru`.
 * Események: `init`, `load`; értesítés: `rule` (`<hatókör>:<kulcs>`) minden szabályváltozásról.
 */
import type { World } from '../world/types.ts';
import type { Grade, OfficeKey } from './types.ts';
import type { FedRuleKey, StRuleKey } from './pack-rules.ts';
import { todo } from './todo.ts';

export interface SimRuleDef { hu: string; lv: 'F' | 'S'; def: number | string; vals?: Record<string, string> }
/** Csak a szimulációban létező szabálykulcsok (nincs hozzájuk dokumentált adat; az alapérték modellfeltevés). */
export const SIM_RULES = {
  // ---- tagállami
  fusion: { hu: 'több párt közös jelöltje külön pártsorokon (1 = megengedett)', lv: 'S', def: 0 },
  sore: { hu: 'előválasztáson vesztes jelölt nem indulhat függetlenként (1 = tiltott)', lv: 'S', def: 1 },
  access: { hu: 'a szavazólapra kerülés nehézsége új pártnak (0…1)', lv: 'S', def: 0.5 },
  'home.rule': { hu: 'az önkormányzatok önállósága (0…1)', lv: 'S', def: 0.5 },
  'leg.sys': { hu: 'a törvényhozási választás rendszere', lv: 'S', def: 'smd', vals: { smd: 'a dokumentált körzetrend szerint, többségi', pr: 'többmandátumos, arányos körzetek' } },
  // ---- szövetségi
  'ec.mode': { hu: 'az elnökválasztás módja', lv: 'F', def: 'college', vals: { college: 'elektori kollégium', npv: 'országos népszavazat' } },
  'house.sys': { hu: 'a képviselőházi választás szövetségi előírása', lv: 'F', def: 'smd', vals: { smd: 'egyéni körzetek, a tagállam szabályai szerint', rcv: 'rangsorolásos szavazás', pr: 'többmandátumos, arányos körzetek' } },
  'cong.limit.h': { hu: 'a képviselők megválasztható ciklusainak száma (0 = nincs korlát)', lv: 'F', def: 0 },
  'cong.limit.s': { hu: 'a szenátorok megválasztható ciklusainak száma (0 = nincs korlát)', lv: 'F', def: 0 },
  'sc.term': { hu: 'a legfelsőbb bírák megbízatása években (0 = élethosszig)', lv: 'F', def: 0 },
  cfin: { hu: 'kampányfinanszírozási rend', lv: 'F', def: 'open', vals: { open: 'korlátlan független kiadások', limits: 'kiadási korlátok', public: 'közfinanszírozás' } },
} as const satisfies Record<string, SimRuleDef>;
export type SimKey = keyof typeof SIM_RULES;
type SimOf<L extends 'F' | 'S'> = { [K in SimKey]: (typeof SIM_RULES)[K]['lv'] extends L ? K : never }[SimKey];
/** Tagállami, illetve szövetségi szabálykulcs: az adatcsomag kulcsai és a szimuláció saját kulcsai. */
export type StKey = StRuleKey | SimOf<'S'>;
export type FedKey = FedRuleKey | SimOf<'F'>;

/** Tagállami szabály értéke: a szimulációban elfogadott reform (`us.st[st].ru`), különben az adatcsomag kezdőnapi értéke, különben a kulcs alapértéke. */
export function stRule(w: World, st: number, key: StKey): number | string { void w; void st; void key; return todo('rules.stRule'); }
export const stNum = (w: World, st: number, key: StKey): number => Number(stRule(w, st, key));
/** Szövetségi szabály értéke (`us.evo.ru`, különben az adatcsomag kezdőnapi értéke, különben az alapérték). */
export function fedRule(w: World, key: FedKey): number | string { void w; void key; return todo('rules.fedRule'); }
export const fedNum = (w: World, key: FedKey): number => Number(fedRule(w, key));
/** Az érték és a forrása: `src` `sim` (a szimulációban elfogadott, `day` a napja), `doc` vagy `est`; `grade` a forrás minősége (`u`: nem igazolt – ekkor az érték modellfeltevés), `sid` a forrás azonosítója. */
export interface RuleInfo { v: number | string; src: 'doc' | 'est' | 'sim'; grade: Grade; day?: number; sid?: string }
export function ruleInfo(w: World, scope: number, key: StKey | FedKey): RuleInfo { void w; void scope; void key; return todo('rules.ruleInfo'); }
/** A kulcs magyar megnevezése és (felsorolt értéknél) az érték felirata a megjelenítéshez. */
export function ruleLabelOf(scope: number, key: StKey | FedKey, v?: number | string): { hu: string; v?: string } { void scope; void key; void v; return todo('rules.ruleLabelOf'); }
/** Szabály módosítása (reform, alkotmánymódosítás, népszavazás, bírósági döntés vagy homokozó). Naplóz, és `rule` értesítést küld. `lock`: eddig a napig alkotmányba foglalt. */
export function setRule(w: World, scope: number, key: StKey | FedKey, v: number | string, why: string[], o?: { lock?: number; src?: 'sim' | 'user'; quiet?: 1 }): void { void w; void scope; void key; void v; void why; void o; todo('rules.setRule'); }
/** Az érték érvényessége a kulcs értéktartományában (homokozó és reformok előtt). */
export function ruleOk(scope: number, key: string, v: number | string): boolean { void scope; void key; void v; return todo('rules.ruleOk'); }

// ---------------------------------------------------------------- törvényes időpontok
/** A szövetségi általános választás napja: november első hétfőjét követő kedd. */
export function electionDay(y: number): number { void y; return todo('rules.electionDay'); }
/** Az új Kongresszus megalakulása (január 3.) a megadott évben. */
export function congressStart(w: World, y: number): number { void w; void y; return todo('rules.congressStart'); }
/** Az elnöki beiktatás napja (január 20.) a megadott évben. */
export function inaugurationDay(w: World, y: number): number { void w; void y; return todo('rules.inaugurationDay'); }
/** A tisztség megbízatásának hossza években a hatályos szabályok szerint (0 = határozatlan). */
export function termYears(w: World, of: OfficeKey): number { void w; void of; return todo('rules.termYears'); }
/** A tisztség cikluskorlátja (megválasztható ciklusok száma; 0 = nincs). */
export function termLimit(w: World, of: OfficeKey): number { void w; void of; return todo('rules.termLimit'); }
/** A tisztség következő rendes választásának napja a megadott nap után (0 = nem választott tisztség). */
export function nextRegular(w: World, of: OfficeKey, after: number): number { void w; void of; void after; return todo('rules.nextRegular'); }
/** A megválasztott tisztségviselő hivatalba lépésének napja a választás napjából. A tömegesen kezelt helyi testületeknél és tisztségeknél maga a választás napja (a modell egyszerűsítése). */
export function termStart(w: World, of: OfficeKey, electionDay: number): number { void w; void of; void electionDay; return todo('rules.termStart'); }
/** Létezik-e a tisztség az egységben a hatályos szabályok szerint, és választott-e. */
export function officeKind(w: World, of: OfficeKey): 'el' | 'app' | 'none' { void w; void of; return todo('rules.officeKind'); }
/** A verseny választási rendszere a tisztséghez (általános választás és előválasztás), a tagállami és szövetségi szabályokból. */
export interface RaceRules { gen: 'plur' | 'runoff' | 'rcv' | 'top2' | 'top4' | 'jungle' | 'pr'; prim: 'closed' | 'semi' | 'open' | 'top2' | 'top4' | 'none'; primRunoff: number; runoffThr: number; partisan: boolean; fusion: boolean; sore: boolean; seats: number }
export function raceRules(w: World, of: OfficeKey): RaceRules { void w; void of; return todo('rules.raceRules'); }
