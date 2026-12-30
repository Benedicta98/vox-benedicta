/**
 * Szabályok: a szövetségi és tagállami intézményi és választási szabályok kulcsai, értékeik (az adatcsomag dokumentált értéke, vagy a szimulációban elfogadott reform),
 * és a törvényes időpontok. A szabály hatóköre: −1 = szövetségi, 0…55 = az egység sorszáma. Az érték forrása minden kulcsnál lekérdezhető (ruleInfo).
 * A nem igazolt vagy hiányzó adatcsomag-cella helyén a kulcs alapértéke áll, „modellfeltevés” jelöléssel – soha nem jelenik meg dokumentált szabályként.
 */
import type { World } from '../world/types.ts';
import type { Grade, OfficeKey } from './types.ts';
import { todo } from './todo.ts';

export interface RuleDef { hu: string; lv: 'F' | 'S'; def: number | string; vals?: Record<string, string> }
/** A szabálykulcsok jegyzéke: magyar megnevezés, szint, alapérték (modellfeltevés, ha nincs dokumentált adat), felsorolt értékeknél a feliratok. */
export const RULES = {
  // ---- szövetségi
  'house.size': { hu: 'a Képviselőház létszáma', lv: 'F', def: 435 },
  'sc.size': { hu: 'a Legfelsőbb Bíróság létszáma', lv: 'F', def: 9 },
  'sc.term': { hu: 'a legfelsőbb bírák megbízatása években (0 = élethosszig)', lv: 'F', def: 0 },
  'clo.leg': { hu: 'a vita lezárásához szükséges szavazatok a Szenátusban, törvényjavaslatnál', lv: 'F', def: 60 },
  'clo.nom': { hu: 'a vita lezárásához szükséges szavazatok a Szenátusban, kinevezésnél', lv: 'F', def: 51 },
  'pres.limit': { hu: 'az elnök megválasztható ciklusainak száma (0 = nincs korlát)', lv: 'F', def: 2 },
  'cong.limit.h': { hu: 'a képviselők megválasztható ciklusainak száma (0 = nincs korlát)', lv: 'F', def: 0 },
  'cong.limit.s': { hu: 'a szenátorok megválasztható ciklusainak száma (0 = nincs korlát)', lv: 'F', def: 0 },
  'ec.mode': { hu: 'az elnökválasztás módja', lv: 'F', def: 'college', vals: { college: 'elektori kollégium', npv: 'országos népszavazat' } },
  'veto.ov': { hu: 'az elnöki vétó felülbírálásához szükséges arány', lv: 'F', def: 0.667 },
  'amend.cong': { hu: 'alkotmánymódosítás javaslatához szükséges arány a Kongresszusban', lv: 'F', def: 0.667 },
  'amend.rat': { hu: 'alkotmánymódosítás megerősítéséhez szükséges tagállami arány', lv: 'F', def: 0.75 },
  'house.sys': { hu: 'a képviselőházi választás szövetségi előírása', lv: 'F', def: 'smd', vals: { smd: 'egyéni körzetek, a tagállam szabályai szerint', rcv: 'rangsorolásos szavazás', pr: 'többmandátumos, arányos körzetek' } },
  cfin: { hu: 'kampányfinanszírozási rend', lv: 'F', def: 'open', vals: { open: 'korlátlan független kiadások', limits: 'kiadási korlátok', public: 'közfinanszírozás' } },
  'dc.ev': { hu: 'a főváros elektorainak száma', lv: 'F', def: 3 },
  'debt.lim': { hu: 'van-e törvényi adósságplafon (1 = van)', lv: 'F', def: 1 },
  // ---- tagállami: végrehajtó hatalom
  'gov.term': { hu: 'a kormányzó megbízatása években', lv: 'S', def: 4 },
  'gov.limit': { hu: 'a kormányzó egymást követő ciklusainak száma (0 = nincs korlát)', lv: 'S', def: 2 },
  'gov.y0': { hu: 'egy kormányzóválasztási év (a ciklus ehhez igazodik)', lv: 'S', def: 2026 },
  'lg.sel': { hu: 'a kormányzóhelyettes választása', lv: 'S', def: 'ticket', vals: { ticket: 'közös jelöltlistán a kormányzóval', separate: 'külön választják', none: 'nincs ilyen tisztség', senate: 'a szenátus elnöke tölti be' } },
  'ag.sel': { hu: 'a főügyész kiválasztása', lv: 'S', def: 'el', vals: { el: 'választott', app: 'kinevezett', none: 'nincs' } },
  'ss.sel': { hu: 'az államtitkár kiválasztása', lv: 'S', def: 'el', vals: { el: 'választott', app: 'kinevezett', none: 'nincs' } },
  'tr.sel': { hu: 'a kincstárnok kiválasztása', lv: 'S', def: 'el', vals: { el: 'választott', app: 'kinevezett', none: 'nincs' } },
  'au.sel': { hu: 'a számvevő kiválasztása', lv: 'S', def: 'app', vals: { el: 'választott', app: 'kinevezett', none: 'nincs' } },
  'sp.sel': { hu: 'az oktatási vezető kiválasztása', lv: 'S', def: 'app', vals: { el: 'választott', app: 'kinevezett', none: 'nincs' } },
  'veto.st': { hu: 'a kormányzói vétó felülbírálásához szükséges arány', lv: 'S', def: 0.667 },
  'veto.item': { hu: 'tételes vétó (1 = van)', lv: 'S', def: 1 },
  // ---- törvényhozás
  'leg.term.u': { hu: 'a felsőházi megbízatás években', lv: 'S', def: 4 },
  'leg.term.l': { hu: 'az alsóházi megbízatás években', lv: 'S', def: 2 },
  'leg.limit.u': { hu: 'felsőházi cikluskorlát (ciklusok száma, 0 = nincs)', lv: 'S', def: 0 },
  'leg.limit.l': { hu: 'alsóházi cikluskorlát (ciklusok száma, 0 = nincs)', lv: 'S', def: 0 },
  'leg.stag': { hu: 'a felsőház egy választáson megújuló hányada', lv: 'S', def: 0.5 },
  'leg.y0': { hu: 'egy törvényhozási választási év (páros vagy páratlan évi ciklus)', lv: 'S', def: 2026 },
  'leg.sys': { hu: 'a törvényhozási választás rendszere', lv: 'S', def: 'smd', vals: { smd: 'egyéni körzetek', mmd: 'többmandátumos körzetek, többségi', pr: 'arányos' } },
  'leg.start': { hu: 'az új törvényhozás megalakulása (az év napja)', lv: 'S', def: 10 },
  sess: { hu: 'ülésezési rend', lv: 'S', def: 'annual', vals: { annual: 'évente', biennial: 'kétévente' } },
  'sen.vac': { hu: 'megüresedett szövetségi szenátusi hely betöltése', lv: 'S', def: 'app', vals: { app: 'kormányzói kinevezés a következő választásig', same: 'kinevezés, azonos pártból', special: 'csak időközi választás' } },
  // ---- választási szabályok
  'gen.sys': { hu: 'az általános választás rendszere', lv: 'S', def: 'plur', vals: { plur: 'egyszerű többség', runoff: 'második forduló abszolút többség híján', rcv: 'rangsorolásos szavazás', top2: 'közös előválasztás, a két legjobb jut tovább', top4: 'közös előválasztás, négy továbbjutó és rangsorolás', jungle: 'közös választás, szükség esetén második forduló' } },
  'prim.type': { hu: 'az előválasztás típusa', lv: 'S', def: 'semi', vals: { closed: 'zárt', semi: 'félig nyitott', open: 'nyitott', top2: 'közös, két továbbjutó', top4: 'közös, négy továbbjutó' } },
  'prim.runoff': { hu: 'előválasztási második forduló küszöbe (0 = nincs)', lv: 'S', def: 0 },
  'ec.alloc': { hu: 'az elektorok elosztása', lv: 'S', def: 'wta', vals: { wta: 'a győztes mindet viszi', cd: 'kongresszusi körzetenként', prop: 'arányosan' } },
  npvic: { hu: 'tagja-e az országos népszavazati megállapodásnak (1 = igen)', lv: 'S', def: 0 },
  mail: { hu: 'levélszavazás (0 = indokolt esetben, 1 = bárki kérheti, 2 = mindenki levélben szavaz)', lv: 'S', def: 1 },
  sdr: { hu: 'választás napi regisztráció (1 = van)', lv: 'S', def: 0 },
  vid: { hu: 'személyazonosítás szigora a szavazáskor (0…3)', lv: 'S', def: 1 },
  fusion: { hu: 'több párt közös jelöltje külön pártsorokon (1 = megengedett)', lv: 'S', def: 0 },
  sore: { hu: 'előválasztáson vesztes jelölt nem indulhat függetlenként (1 = tiltott)', lv: 'S', def: 1 },
  access: { hu: 'a szavazólapra kerülés nehézsége új pártnak (0…1)', lv: 'S', def: 0.5 },
  'recount.auto': { hu: 'automatikus újraszámlálás küszöbe (különbség aránya; 0 = nincs)', lv: 'S', def: 0.005 },
  'redist.cd': { hu: 'ki rajzolja a kongresszusi körzeteket', lv: 'S', def: 'L', vals: { L: 'a törvényhozás', C: 'független bizottság', B: 'politikusokból álló bizottság', J: 'bíróság' } },
  'redist.leg': { hu: 'ki rajzolja a törvényhozási körzeteket', lv: 'S', def: 'L', vals: { L: 'a törvényhozás', C: 'független bizottság', B: 'politikusokból álló bizottság', J: 'bíróság' } },
  'redist.mid': { hu: 'évtized közbeni újrarajzolás (1 = megengedett)', lv: 'S', def: 1 },
  // ---- közvetlen demokrácia, alkotmány, bíróság
  'init.stat': { hu: 'törvényi választói kezdeményezés (1 = van)', lv: 'S', def: 0 },
  'init.con': { hu: 'alkotmánymódosító választói kezdeményezés (1 = van)', lv: 'S', def: 0 },
  'ref.veto': { hu: 'törvény elleni népszavazás (1 = van)', lv: 'S', def: 0 },
  recall: { hu: 'tisztségviselők visszahívása (1 = van)', lv: 'S', def: 0 },
  'amend.thr': { hu: 'alkotmánymódosító népszavazás elfogadási küszöbe', lv: 'S', def: 0.5 },
  bbr: { hu: 'kiegyensúlyozott költségvetés előírása (0 = nincs, 1 = gyenge, 2 = szigorú)', lv: 'S', def: 2 },
  'court.sel': { hu: 'a legfelsőbb bírák kiválasztása', lv: 'S', def: 'merit', vals: { part: 'pártalapú választás', nonp: 'pártsemleges választás', app: 'kormányzói kinevezés', merit: 'jelölőbizottság és megerősítő szavazás', leg: 'a törvényhozás választja' } },
  'court.n': { hu: 'a legfelsőbb bíróság létszáma', lv: 'S', def: 7 },
  // ---- helyi szint
  'home.rule': { hu: 'az önkormányzatok önállósága (0…1)', lv: 'S', def: 0.5 },
  'sher.el': { hu: 'választott seriff (1 = van)', lv: 'S', def: 1 },
  'da.el': { hu: 'választott helyi ügyész (1 = van)', lv: 'S', def: 1 },
  'sb.el': { hu: 'választott iskolaszék (1 = van)', lv: 'S', def: 1 },
  'loc.part': { hu: 'a helyi választások pártjellege', lv: 'S', def: 'mixed', vals: { part: 'pártalapú', nonp: 'pártsemleges', mixed: 'vegyes' } },
  'loc.odd': { hu: 'a helyi választások ideje (1 = páratlan évben, külön a szövetségitől)', lv: 'S', def: 1 },
} as const satisfies Record<string, RuleDef>;
export type RuleKey = keyof typeof RULES;

/** Tagállami szabály értéke: a szimulációban elfogadott reform (`us.st[st].ru`), különben az adatcsomag értéke, különben az alapérték. */
export function stRule(w: World, st: number, key: RuleKey): number | string { void w; void st; void key; return todo('rules.stRule'); }
export const stNum = (w: World, st: number, key: RuleKey): number => Number(stRule(w, st, key));
/** Szövetségi szabály értéke (`us.evo.ru`, különben az adatcsomag, különben az alapérték). */
export function fedRule(w: World, key: RuleKey): number | string { void w; void key; return todo('rules.fedRule'); }
export const fedNum = (w: World, key: RuleKey): number => Number(fedRule(w, key));
/** Az érték és a forrása: `src` `sim` (a szimulációban elfogadott, `day` a napja), `doc` vagy `est`; `grade` a forrás minősége (`u`: nem igazolt – ekkor az érték modellfeltevés), `sid` a forrás azonosítója. */
export interface RuleInfo { v: number | string; src: 'doc' | 'est' | 'sim'; grade: Grade; day?: number; sid?: string }
export function ruleInfo(w: World, scope: number, key: RuleKey): RuleInfo { void w; void scope; void key; return todo('rules.ruleInfo'); }
/** Szabály módosítása (reform, alkotmánymódosítás, népszavazás, bírósági döntés vagy homokozó). Naplóz, és `rule` értesítést küld. `lock`: eddig a napig alkotmányba foglalt. */
export function setRule(w: World, scope: number, key: RuleKey, v: number | string, why: string[], o?: { lock?: number; src?: 'sim' | 'user'; quiet?: 1 }): void { void w; void scope; void key; void v; void why; void o; todo('rules.setRule'); }
/** A felsorolt értékek érvényessége (homokozó és reformok előtt). */
export function ruleOk(key: RuleKey, v: number | string): boolean { void key; void v; return todo('rules.ruleOk'); }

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
