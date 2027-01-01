/**
 * Szabályok: a szövetségi és tagállami intézményi és választási szabályok értékei (az adatcsomag dokumentált értéke a kezdőnapon, vagy a szimulációban elfogadott reform),
 * és a törvényes időpontok. A szabály hatóköre: −1 = szövetségi, 0…55 = az egység sorszáma. Az érték forrása minden kulcsnál lekérdezhető (ruleInfo).
 * A kulcsok az adatcsomag kulcsai (pack-rules.ts: RULE_KEYS tagállami, FED_RULE_KEYS szövetségi), kiegészítve az alábbi, csak a szimulációban létező kulcsokkal (SIM_RULES),
 * amelyekhez nincs dokumentált adat: ezek alapértéke modellfeltevés. A nem igazolt adatcsomag-cella értéke is modellfeltevésként jelenik meg, soha nem dokumentált szabályként.
 *
 * Írt mezők: `us.st[].ru`, `us.st[].lock`, `us.evo.ru`.
 * Saját kiegészítő állapot: `us.x.rules` – a szimulált szabályváltozások napja `<hatókör>:<kulcs>` szerint (legfeljebb annyi elem, ahány eltérő szabály van).
 * Események: `init`, `load`; értesítés: `rule` (`<hatókör>:<kulcs>`) minden szabályváltozásról.
 */
import type { World } from '../world/types.ts';
import type { Grade, OfficeKey } from './types.ts';
import type { FedRuleKey, StRuleKey } from './pack-rules.ts';
import { dayOf, weekday, ymd } from '../core/calendar.ts';
import * as D from './data.ts';
import { checker } from './check.ts';
import { note, on } from './hooks.ts';
import { usLog } from './log.ts';
import { parseOffice, USPS, type OfficeKind, type OfficeRef } from './office.ts';
import { usOf, yearOf, type Basis } from './util.ts';

declare module './types.ts' { interface UsExt { rules?: Record<string, number> } }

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
  'fed.bal': { hu: 'a kiegyensúlyozott szövetségi költségvetés előírása', lv: 'F', def: 'n', vals: { n: 'nincs előírás', y: 'kötelező egyensúly, visszaesésben háromötödös felmentéssel' } },
  cfin: { hu: 'kampányfinanszírozási rend', lv: 'F', def: 'open', vals: { open: 'korlátlan független kiadások', limits: 'kiadási korlátok', public: 'közfinanszírozás' } },
} as const satisfies Record<string, SimRuleDef>;
/** Dokumentált kulcsok további, csak a szimulációban felvehető értékei (ma egyetlen tagállam sem alkalmazza őket, ezért az adatcsomag értéktartományában nem szerepelnek). */
const SIM_VALUES: Readonly<Record<string, Readonly<Record<string, string>>>> = { 'ec.alloc': { p: 'arányosan, a szavazatok szerint' } };
export type SimKey = keyof typeof SIM_RULES;
type SimOf<L extends 'F' | 'S'> = { [K in SimKey]: (typeof SIM_RULES)[K]['lv'] extends L ? K : never }[SimKey];
/** Tagállami, illetve szövetségi szabálykulcs: az adatcsomag kulcsai és a szimuláció saját kulcsai. */
export type StKey = StRuleKey | SimOf<'S'>;
export type FedKey = FedRuleKey | SimOf<'F'>;

type Val = number | string;
const simDef = (key: string): SimRuleDef | undefined => (Object.hasOwn(SIM_RULES, key) ? (SIM_RULES as Record<string, SimRuleDef>)[key] : undefined);
/** A kulcs a hatókör szintjének katalógusában áll-e (−1 szövetségi, 0…55 tagállami). */
const known = (scope: number, key: string): boolean => {
  if (!Number.isInteger(scope) || scope < -1 || scope >= D.NST) return false;
  const s = simDef(key); return s ? (s.lv === 'F') === (scope < 0) : scope < 0 ? D.isFedRuleKey(key) : D.isStRuleKey(key);
};
/** A szabály értéke a reformok előtt: az adatcsomag értéke a kezdőnapon, ennek híján a katalógus alapértéke (modellfeltevés). A csomag adatállapotának napjától a mai cella érvényes. */
function packValue(d0: number, scope: number, key: string): Val {
  const s = simDef(key); if (s) return s.def;
  if (d0 >= D.AS_OF_DAY) return scope < 0 ? D.fedRuleValue(key as FedRuleKey) : D.stRuleValue(scope, key as StRuleKey);
  return scope < 0 ? D.fedRuleAt(key as FedRuleKey, d0).v : D.stRuleAt(scope, key as StRuleKey, d0).v;
}
function value(w: World, scope: number, key: string): Val {
  const us = usOf(w), ru = scope < 0 ? us.evo.ru : us.st[scope].ru, v = ru[key];
  if (v !== undefined) return v;
  const hit = us.d0 === PV_DAY ? PV.get(key)?.[scope + 1] : undefined; if (hit !== undefined) return hit;
  if (!known(scope, key)) throw new Error(`ismeretlen szabálykulcs: ${scope}:${key}`);
  if (us.d0 !== PV_DAY) { PV_DAY = us.d0; PV.clear(); }
  let m = PV.get(key); if (!m) PV.set(key, (m = new Array<Val | undefined>(D.NST + 1).fill(undefined))); return (m[scope + 1] = packValue(us.d0, scope, key));
}
/** Az adatcsomag értékei a legutóbbi kezdőnapra (kulcsonként, a hatókör + 1 helyén; csak a csomagból és a kezdőnapból számolt gyorsítótár). */
const PV = new Map<string, (Val | undefined)[]>();
let PV_DAY = NaN;
/** Van-e az egységben értelmezhető érték: szimulált reform vagy az adatcsomag nem üres cellája. */
const has = (w: World, st: number, key: StRuleKey): boolean => usOf(w).st[st].ru[key] !== undefined || filled(st, key);
/** Az adatcsomag cellája nem üres-e (kulcsonként és egységenként egyszer olvasva; csak a csomag függvénye). */
function filled(st: number, key: StRuleKey): boolean { let m = CELL.get(key); if (!m) CELL.set(key, (m = [])); return (m[st] ??= D.ruleCell(st, key) !== undefined); }
const CELL = new Map<string, boolean[]>();

/** Tagállami szabály értéke: a szimulációban elfogadott reform (`us.st[st].ru`), különben az adatcsomag kezdőnapi értéke, különben a kulcs alapértéke. */
export function stRule(w: World, st: number, key: StKey): number | string { return value(w, st, key); }
export const stNum = (w: World, st: number, key: StKey): number => Number(stRule(w, st, key));
/** Szövetségi szabály értéke (`us.evo.ru`, különben az adatcsomag kezdőnapi értéke, különben az alapérték). */
export function fedRule(w: World, key: FedKey): number | string { return value(w, -1, key); }
export const fedNum = (w: World, key: FedKey): number => Number(fedRule(w, key));
/** Az érték és a forrása: `src` `sim` (a szimulációban elfogadott, `day` a napja), `doc` vagy `est`; `grade` a forrás minősége (`u`: nem igazolt – ekkor az érték modellfeltevés), `sid` a forrás azonosítója. */
export interface RuleInfo { v: number | string; src: 'doc' | 'est' | 'sim'; grade: Grade; day?: number; sid?: string }
export function ruleInfo(w: World, scope: number, key: StKey | FedKey): RuleInfo {
  const us = usOf(w), v = value(w, scope, key), ru = scope < 0 ? us.evo.ru : us.st[scope].ru;
  if (ru[key] !== undefined) { const day = us.x?.rules?.[scope + ':' + key]; return day === undefined ? { v, src: 'sim', grade: 'd' } : { v, src: 'sim', grade: 'd', day }; }
  if (simDef(key)) return { v, src: 'est', grade: 'u' };
  if (us.d0 >= D.AS_OF_DAY) {
    const c = D.ruleCell(scope, key); if (!c || c.p === 'u') return { v, src: 'est', grade: 'u' };
    return { v, src: 'doc', grade: c.grade, sid: c.s };
  }
  const c = D.ruleAt(scope, key, us.d0); if (!c || c.status === 'none' || c.status === 'na' || c.grade === 'u') return { v, src: 'est', grade: 'u' };
  const r: RuleInfo = { v, src: c.status === 'doc' ? 'doc' : 'est', grade: c.grade }; if (c.src.length) r.sid = 'rules:' + c.src[0];
  return r;
}
/** A kulcs magyar megnevezése és (felsorolt értéknél) az érték felirata a megjelenítéshez. */
export function ruleLabelOf(scope: number, key: StKey | FedKey, v?: number | string): { hu: string; v?: string } {
  const s = simDef(key), d = s ? undefined : D.ruleKeyDef(scope, key), hu = s?.hu ?? d?.hu;
  if (hu === undefined) throw new Error(`ismeretlen szabálykulcs: ${scope}:${key}`);
  if (v === undefined) return { hu };
  return { hu, v: s ? s.vals?.[String(v)] ?? String(v).replace('.', ',') : SIM_VALUES[key]?.[String(v)] ?? D.ruleLabel(d!, v) };
}

/** A szavazást érintő kulcsok: módosításuk a választói gyorsítótárak változatszámát (`us.vv`) is lépteti. */
const VOTING = /^(prim\.|gen\.runoff|rcv$|early$|mail$|vid$|avr$|sdr$|odd$|fusion$|sore$|access$|leg\.sys$|leg\.np$|muni\.|sb\.|house\.sys$|ec\.|npv|cfin$)/;
/** Szabály módosítása (reform, alkotmánymódosítás, népszavazás, bírósági döntés vagy homokozó). Naplóz, és `rule` értesítést küld. `lock`: eddig a napig alkotmányba foglalt. */
export function setRule(w: World, scope: number, key: StKey | FedKey, v: number | string, why: string[], o?: { lock?: number; src?: 'sim' | 'user'; quiet?: 1 }): void {
  if (!ruleOk(scope, key, v)) throw new Error(`érvénytelen szabályérték: ${scope}:${key} = ${v}`);
  if (scope < 0 && o?.lock !== undefined) throw new Error('szövetségi szabálynak nincs zárolási napja: ' + key);
  const us = usOf(w), old = value(w, scope, key), u = scope < 0 ? undefined : us.st[scope], ru = u ? u.ru : us.evo.ru, id = scope + ':' + key;
  const base = packValue(us.d0, scope, key), same = String(v) === String(old), reverts = String(v) === String(base);
  // az adatcsomag értékével egyező szabály nem eltérés: a bejegyzés törlődik; az alkotmányba foglalás (`lock`) ekkor is megmarad
  if (reverts) { delete ru[key]; if (us.x?.rules) delete us.x.rules[id]; if (u && o?.lock !== undefined) (u.lock ??= {})[key] = o.lock; else if (u?.lock && !same) delete u.lock[key]; }
  else {
    ru[key] = v;
    if (!same) ((us.x ??= {}).rules ??= {})[id] = w.day;
    if (u && o?.lock !== undefined) (u.lock ??= {})[key] = o.lock; else if (u?.lock && !same) delete u.lock[key];
  }
  if (u?.lock && !Object.keys(u.lock).length) delete u.lock;
  if (same) return;
  if (VOTING.test(key)) us.vv++;
  if (!o?.quiet) {
    const a = ruleLabelOf(scope, key, old), b = ruleLabelOf(scope, key, v), t = `${a.hu}: ${a.v} helyett ${b.v}`;
    usLog(w, u ? { k: 'st.rule', lv: 'S', u: u.id, t: `${D.stInfo(scope).hu} – ${t}`, why, src: o?.src ?? 'sim' } : { k: 'reform', lv: 'F', t, why, src: o?.src ?? 'sim' });
  }
  note(w, 'rule', id);
}
/** Szerkezeti korlátok: ezeken kívül a naptár vagy a testületek mérete értelmezhetetlen volna (a modell technikai határai). */
const BOUNDS: Record<string, readonly [number, number]> = {
  'gov.term': [1, 8], 'leg.u.term': [1, 8], 'leg.l.term': [1, 8], 'sheriff.term': [1, 10], 'da.term': [1, 10], 'pres.term': [1, 10], 'house.term': [1, 6], 'senate.term': [1, 12],
  'pres.limit': [0, 20], 'house.size': [50, 1500], 'scotus.size': [1, 30], 'court.seats': [1, 30], 'cong.limit.h': [0, 20], 'cong.limit.s': [0, 20], 'sc.term': [0, 40],
};
/** Az érték érvényessége a kulcs értéktartományában (homokozó és reformok előtt). */
export function ruleOk(scope: number, key: string, v: number | string): boolean {
  if (!known(scope, key) || (typeof v !== 'number' && typeof v !== 'string')) return false;
  const b = BOUNDS[key]; if (b) return typeof v === 'number' && Number.isInteger(v) && v >= b[0] && v <= b[1];
  const s = simDef(key);
  if (s) { if (s.vals) return typeof v === 'string' && Object.hasOwn(s.vals, v); return typeof v === 'number' && (key === 'fusion' || key === 'sore' ? v === 0 || v === 1 : v >= 0 && v <= 1); }
  const d = D.ruleKeyDef(scope, key)!;
  if (d.t === 'b') return v === 0 || v === 1;
  if (d.t === 'n') return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e6;
  if (typeof v !== 'string') return false;
  if (d.t === 'e') return (!!d.dom && Object.hasOwn(d.dom, v)) || Object.hasOwn(SIM_VALUES[key] ?? {}, v);
  if (key === 'pres.start' || key === 'cong.start') return /^(0[1-9]|1[0-2])-(0[1-9]|1\d|2[0-8])$/.test(v);
  return v.length > 0 && v.length <= 60;
}

// ---------------------------------------------------------------- törvényes időpontok
/** A hónap adott napján vagy azt követően az első `wd` (0 = vasárnap … 6 = szombat) nap. */
const onOrAfter = (y: number, m: number, d: number, wd: number): number => { const a = dayOf(y, m, d); return a + ((wd - weekday(a) + 7) % 7); };
/** A szövetségi általános választás napja: november első hétfőjét követő kedd. */
export function electionDay(y: number): number { return onOrAfter(y, 11, 2, 2); }
/** Az új Kongresszus megalakulása (január 3.) a megadott évben. */
export function congressStart(w: World, y: number): number { return codeDay(CONG_DAY, fedRule(w, 'cong.start'), y); }
/** A dátumkód utolsó kiolvasott napja (a kód és az év tiszta függvénye; hívóhelyenként egyetlen elem). */
interface CodeDay { c: Val; y: number; d: number }
const CONG_DAY: CodeDay = { c: '', y: NaN, d: 0 }, PRES_DAY: CodeDay = { c: '', y: NaN, d: 0 };
function codeDay(o: CodeDay, c: Val, y: number): number { if (o.c !== c || o.y !== y) { o.d = D.ruleDate(c, y); o.c = c; o.y = y; } return o.d; }
/** Az elnöki beiktatás napja (január 20.) a megadott évben. */
export function inaugurationDay(w: World, y: number): number { return codeDay(PRES_DAY, fedRule(w, 'pres.start'), y); }

// ---- a kormányzó beiktatási napja: a dokumentált rendes ciklusok kezdőnapjaiból illesztett szabály
interface StartPat { m: number; d: number; wd: number } // wd −1: rögzített nap, különben a `d`-edikén vagy azt követően az első ilyen nap
const patDay = (p: StartPat, ey: number): number => { const y = p.m >= 11 ? ey : ey + 1; return p.wd < 0 ? dayOf(y, p.m, p.d) : onOrAfter(y, p.m, p.d, p.wd); };
const govMemo: { obs: Map<number, number>; pat: StartPat }[] = [];
/**
 * A kormányzók rendes ciklusainak dokumentált kezdőnapjai (a választás évéhez rendelve) és az ezekből illesztett dátumszabály: rögzített naptári nap vagy a hónap n-edikét követő adott hétköznap.
 * Modellfeltevés: a legtöbb dokumentált kezdőnapot visszaadó szabály marad érvényben; a frissebb kezdőnap súlya nagyobb (0,7-szeres csökkenés ciklusonként – mérce: Észak-Karolina 2017 óta
 * január 1-jén iktat be, a korábbi szombati napok helyett). Az eredmény becslés, nem dokumentált jövőbeli dátum.
 */
function govStart(st: number): { obs: Map<number, number>; pat: StartPat } {
  if (govMemo[st]) return govMemo[st];
  const g = D.governorRows()[st], days = D.governorTerms().filter((t) => t.st === st).map((t) => t.start), obs = new Map<number, number>();
  days.push(g.termStart); if (g.next) days.push(g.next.day);
  const base = BASE_YEAR[String(D.stRuleValue(st, 'gov.cycle'))] ?? 2026, term = Number(D.stRuleValue(st, 'gov.term'));
  for (const d of days.sort((a, b) => a - b)) {
    const t = ymd(d), ey = t.m === 1 ? t.y - 1 : t.y;
    if ((t.m === 1 || (t.m === 12 && d > electionDay(ey))) && mod(ey - base, term) === 0) obs.set(ey, d); // azonos választási évből a későbbi: a korábbi rövid ügyvivői idő
  }
  const o = [...obs.values()].reverse(); let pat: StartPat = { m: 1, d: 2, wd: 1 }, top = 0;
  const count = (p: StartPat): number => { let s = 0, k = 1; for (const d of o) { const t = ymd(d); if (patDay(p, t.m === 1 ? t.y - 1 : t.y) === d) s += k; k *= 0.7; } return s; };
  const cand: StartPat[] = o.map((d) => ({ m: ymd(d).m, d: ymd(d).d, wd: -1 }));
  for (const m of [1, 12]) for (const d of [1, 8, 15, 22, 3, 2, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 16, 17, 18]) for (let wd = 0; wd < 7; wd++) cand.push({ m, d, wd });
  for (const p of cand) { const c = count(p); if (c > top + 1e-9) { top = c; pat = p; } }
  // Kentucky alkotmánya a választást követő ötödik keddet írja elő (november 2–8. + 35 nap = a december 7-ét követő első kedd); a dokumentált kezdőnapok ezt két nappal sem döntik el
  if (USPS[st] === 'KY') pat = { m: 12, d: 7, wd: 2 };
  return (govMemo[st] = { obs, pat });
}
const govDay = (st: number, ey: number): number => govStart(st).obs.get(ey) ?? patDay(govStart(st).pat, ey);

/**
 * A tagállami törvényhozás új ciklusának kezdőnapja: `+n` = a választás után n nappal, `hhnn` = rögzített nap (november–december a választás évében), `hh/nn/w` = az nn-edikén vagy azt követően az első
 * w hétköznap. Modellfeltevés: az adatcsomag a 2027-es ülésszakok kezdőnapját nem tartalmazza, a táblázat a tagállamok közismert alkotmányos rendjét írja le. Mérce: az adatcsomag névsorai
 * (`chamberInfo().roster`) pontosan azokban a tagállamokban mutatják már 2026 végén az új tagokat, ahol a táblázat szerint a kezdőnap még az évfordulóra előtt esik (tests/usa-rules.test.ts).
 */
const LEG_START: Record<string, string> = {
  AL: '+1', AK: '01/15/2', AZ: '01/08/1', AR: '01/08/1', CA: '12/01/1', CO: '01/08/3', CT: '01/03/3', DE: '+1', DC: '0102', FL: '+0', GA: '01/08/1', HI: '+0', ID: '1201', IL: '01/08/3', IN: '+1', IA: '0101',
  KS: '01/08/1', KY: '0101', LA: '01/08/1', ME: '12/01/3', MD: '01/08/3', MA: '01/01/3', MI: '0101', MN: '01/01/1', MS: '01/02/2', MO: '01/03/3', MT: '01/01/1', NE: '01/03/3', NV: '+1', NH: '12/01/3',
  NJ: '01/08/2', NM: '0101', NY: '0101', NC: '0101', ND: '1201', OH: '0101', OK: '+15', OR: '01/08/1', PA: '1201', RI: '01/01/2', SC: '+6', SD: '01/08/2', TN: '+0', TX: '01/08/2', UT: '0101', VT: '01/03/3',
  VA: '01/08/3', WA: '01/08/1', WV: '1201', WI: '01/01/1', WY: '01/01/1', AS: '0103', GU: '01/01/1', MP: '01/08/1', PR: '0102', VI: '01/08/1',
};
/** Egységenként a legutóbb kérdezett választási év kezdőnapja (a táblázat és az év tiszta függvénye). */
const LEG_LAST: ({ ey: number; d: number } | undefined)[] = [];
function legStart(st: number, eday: number): number {
  const ey = yearOf(eday), o = LEG_LAST[st]; if (o && o.ey === ey) return o.d;
  const d = legDay(st, ey); LEG_LAST[st] = { ey, d }; return d;
}
function legDay(st: number, ey: number): number {
  const r = LEG_START[USPS[st]];
  if (r[0] === '+') return electionDay(ey) + Number(r.slice(1));
  return r.length === 4 ? patDay({ m: Number(r.slice(0, 2)), d: Number(r.slice(2)), wd: -1 }, ey) : patDay({ m: Number(r.slice(0, 2)), d: Number(r.slice(3, 5)), wd: Number(r.slice(6)) }, ey);
}

// ---------------------------------------------------------------- választási ciklusok
const mod = (a: number, b: number): number => ((a % b) + b) % b;
/** A kormányzóválasztás és a törvényhozási választás rendjének kódjai: egy év, amelyben választás van. */
const BASE_YEAR: Record<string, number> = { m: 2026, p: 2028, ob: 2027, oa: 2025, e2: 2026, o2: 2027 };
type StateKind = 'LG' | 'AG' | 'SS' | 'TR' | 'AU' | 'SP';
/** Az adatcsomag tisztségbetűi (stateOfficers) a modell tisztségfajtáihoz, és a kiválasztás szabálykulcsa. */
const OFF_LETTER = { LG: 'L', AG: 'A', SS: 'S', TR: 'T', AU: 'U', SP: '' } as const;
/** Floridában a kincstárnoki és a pénzügyi ellenőri feladat egyetlen tisztség (Chief Financial Officer): a kincstárnoki helyen szerepel, külön számvevői hely nincs (közismert szervezeti rend). */
const CFO_STATE = 'FL';
const EXEC_KEY = { AG: 'exec.ag', SS: 'exec.sos', TR: 'exec.treas', AU: 'exec.aud', SP: 'exec.edu' } as const;
/**
 * A kormányzóétól eltérő ciklusú, egész tagállamra szóló tisztségek választási éve. A főügyészeknél a dokumentált megbízatás vége dönt (ciklusonként ellenőrzött adat); a többi tisztségre
 * az adatcsomag nem közöl évet, ezért ez a táblázat modellfeltevés a tagállamok közismert választási rendje alapján (mérce: a 2022-es és 2024-es választásokon betöltött tisztségek).
 */
const OFF_BASE: Record<string, number> = {
  'TR:DE': 2026, 'AU:DE': 2026, 'SS:IN': 2026, 'TR:IN': 2026, 'AU:IN': 2026, 'AU:MO': 2026, 'SS:ND': 2026, 'SS:OR': 2028, 'TR:OR': 2028, 'TR:PA': 2028, 'AU:PA': 2028, 'AU:GU': 2028, 'SP:WI': 2029,
};
/** Pártjelölés nélkül választott tanügyi vezető (modellfeltevés, az adatcsomag nem közli; közismert választási rend). */
const SP_NONPART = new Set(['CA', 'MT', 'ND', 'OR', 'WA', 'WI']);
/**
 * Lépcsőzetes felsőházak: az adatcsomag csak azt közli, hogy a helyek fele volt soron 2026-ban, azt nem, hogy mely körzetek. Modellbecslés: a körzetszám párossága dönt – félidős években a páros,
 * elnökválasztási években a páratlan számú körzetek választanak, a felsorolt tagállamokban fordítva (közismert rend: pl. Kalifornia, Nebraska, Pennsylvania páros, Ohio, Iowa, Tennessee páratlan; Alaszkában a betűjeles körzetek sorszáma számít: 2024-ben a B, D, F … körzetek választottak).
 */
const ODD_MIDTERM = new Set(['AK', 'IA', 'ND', 'OH', 'TN', 'WI', 'WY']);
/** A főváros tanácsában félidős években választó kerületek (a többi, és a négy területi hely fele elnökválasztási években); modellfeltevés a közismert rend alapján. */
const DC_MID = new Set([1, 3, 5, 6]);
/** Kétfős körzetek, ahol a két hely külön szavazólapon, külön versenyben dől el (modellfeltevés, közismert rend). */
const POSTS = new Set(['ID', 'WA']);

/** Pártjelölés nélkül választott megyei tisztségek és testületek (modellfeltevés: az adatcsomag csak a városi és iskolaszéki választások pártjellegét tartalmazza; közismert választási rend). */
const CTY_NONPART = new Set(['AK', 'CA', 'HI', 'MN', 'ND', 'OR']);

/** A szigetterületi törvényhozások körzeteinek száma, amelyet az adatcsomag nem közöl (modellfeltevés, közismert rend: Guam egyetlen, a Virgin-szigetek két nagy körzet). */
const ISLAND_DIST: Record<string, number> = { ASU: 12, ASL: 17, GUU: 1, MPU: 3, MPL: 7, VIU: 2 };

interface Seat { d: number; grp: number; mag: number; same: number } // d: a körzet sorszáma (1-től), grp: 0 = félidős csoport, 1 = elnökválasztási csoport, mag: a körzet helyeinek száma, same: ebből az azonos csoportban lévők
const seatMemo: (Seat[] | undefined)[] = new Array<Seat[] | undefined>(2 * USPS.length).fill(undefined);
/** Egy kamara helyei a modell sorrendjében (az adatcsomag névsorának sorrendje; névsor nélkül a helyek sorszáma szerint, egyenletes körzetekkel). */
function seatsOf(st: number, k: 'U' | 'L'): Seat[] {
  const id = 2 * st + (k === 'U' ? 0 : 1); return seatMemo[id] ?? (seatMemo[id] = buildSeats(st, k));
}
function buildSeats(st: number, k: 'U' | 'L'): Seat[] {
  const code = USPS[st], c = D.stateChambers().find((x) => x.st === st && x.kind === k), rows = c ? D.legSeats(c.row).filter((s) => s.voting) : [], out: Seat[] = [];
  const at: number[] = [], key: string[] = [];
  if (rows.length) {
    const d0 = c!.dist0;
    rows.forEach((s) => { const ex = s.extra >= 0; at.push(ex ? 500 + s.extra : d0 >= 0 && s.district >= 0 ? s.district - d0 + 1 : 1); key.push(ex ? 'x' + s.extra : 'd' + s.district); });
  } else {
    const n = Number(D.stRuleValue(st, k === 'U' ? 'leg.u.seats' : 'leg.l.seats')), nd = Math.max(1, Math.min(n, Number(D.stRuleCell(st, k === 'U' ? 'leg.u.dist' : 'leg.l.dist').v ?? ISLAND_DIST[code + k] ?? n)));
    for (let i = 0; i < n; i++) { const d = Math.floor((i * nd) / n) + 1; at.push(d); key.push('d' + d); }
  }
  const nth = new Map<string, number>(), size = new Map<string, number>(); for (const q of key) size.set(q, (size.get(q) ?? 0) + 1);
  key.forEach((q, i) => {
    const j = nth.get(q) ?? 0; nth.set(q, j + 1);
    const d = at[i], many = k === 'U' && size.get(q)! > 1;
    const mid = code === 'DC' ? (many ? j % 2 === 0 : d > 499 || DC_MID.has(d)) : many ? j % 2 === 0 : (d % 2 === 1) === ODD_MIDTERM.has(code);
    out.push({ d, grp: mid ? 0 : 1, mag: size.get(q)!, same: 1 });
  });
  const pair = new Map<string, number>(), id2 = (i: number): string => key[i] + '/' + out[i].grp;
  out.forEach((_, i) => pair.set(id2(i), (pair.get(id2(i)) ?? 0) + 1)); out.forEach((s, i) => { s.same = pair.get(id2(i))!; });
  return out;
}
const chamberKey = (r: OfficeRef): 'U' | 'L' => (r.k === 'SU' ? 'U' : 'L');
/** A kamara helyei egyszerre (`false`) vagy csoportokban (`true`) választanak. */
const staggered = (w: World, st: number, k: 'U' | 'L'): boolean => { const c = String(stRule(w, st, k === 'U' ? 'leg.u.stagger' : 'leg.l.stagger')); return stNum(w, st, k === 'U' ? 'leg.u.term' : 'leg.l.term') === 4 && (c === 'h' || c === '244'); };
const legCode = (w: World, r: OfficeRef): string => String(stRule(w, r.st, r.k === 'SU' ? 'leg.u.stagger' : 'leg.l.stagger'));
/** `code`: a lépcsőzés kódja (`legCode`), `term`: a megbízatás hossza a szabály szerint – a hívó évenként újra nem olvassa. */
function legUp(r: OfficeRef, code: string, term: number, y: number): boolean {
  const k = chamberKey(r), y10 = mod(y, 10);
  if (term === 4) {
    const s = seatsOf(r.st, k)[r.i];
    // tízéves rendek: az újraosztás utáni választáson minden hely soron van, utána 2, illetve 4 éves megbízatások következnek
    if (code === '244') { const g = mod(s ? s.d : r.i, 3); return y10 === 2 || (g === 1 ? y10 === 4 || y10 === 8 : g === 2 ? y10 === 6 || y10 === 8 : y10 === 6 || y10 === 0); }
    if (code === 'a244') return y10 === 0 || y10 === 2 || y10 === 6;
    if (code === 'o244') return y10 === 1 || y10 === 3 || y10 === 7;
    if (code === 'h') {
      const late = (s ? s.grp : r.i % 2) === 1;
      if (k === 'U' && shortFirst(r.st)) return y10 === 2 || (late ? y10 === 4 || y10 === 8 : y10 === 6 || y10 === 0);
      return mod(y - (late ? 2028 : 2026), 4) === 0;
    }
    // négyéves megbízatás „kétévente minden hely” kóddal: a két adat ellentmond (Amerikai Szamoa szenátusa); a megbízatás hossza az erősebb adat, a választás az elnökválasztási évre esik (modellfeltevés)
    if (code === 'e2') return mod(y - 2028, 4) === 0;
  }
  const base = code === 'a244' || code === 'h' || code === '244' ? 2026 : code === 'o244' ? 2027 : BASE_YEAR[code] ?? 2026;
  return mod(y - base, Math.max(1, term)) === 0;
}

/** Van-e az egységben tízévenként kétéves megbízatás (dokumentált cella; csak a csomag függvénye). */
const shortFirst = (st: number): boolean => (TERM2[st] ??= D.stRuleValue(st, 'leg.u.term2') === 1 && D.stRuleCell(st, 'leg.u.term2').v !== null);
const TERM2: boolean[] = [];

// ---- helyi tisztségek: a ciklus fázisa modellfeltevés (az adatcsomag csak a megbízatás hosszát dokumentálja); a táblázatok a tagállamok közismert választási rendjét követik
const set = (s: string): Set<string> => new Set(s.split(' '));
/** Elnökválasztási években választott seriff, ügyész, megyei vezető; páratlan években választó tagállamok; a hatéves és nyolcéves megbízatások egy-egy ismert választási éve. */
const SH_PRES = set('AZ CA FL GA ID IA KS MI MO OH OK SC TX WV'), DA_PRES = set('AZ CA CO FL GA HI ID IL KS MI NM OH SC SD TX WI WV'), CE_PRES = set('DE HI MI MO');
const ODD_LOCAL: Record<string, number> = { LA: 2027, MS: 2027, VA: 2027, NY: 2025, PA: 2025 };
const LOCAL_BASE: Record<string, number> = { 'DA:AL': 2028, 'DA:KY': 2024, 'DA:LA': 2026, 'DA:TN': 2030, 'SH:MA': 2028, 'SH:NJ': 2025, 'CE:NJ': 2027 };
/** Tavaszi városi és iskolaszéki választások (április első keddje; Texasban május első szombatja); páratlan évek. Modellfeltevés a `v` (változó) időzítésű tagállamokra. */
const SPRING = set('IL MO OK TX WI');
const mayors = new Map<number, { next: number; np: -1 | 0 | 1; nov: boolean }>(), countyExecs = new Set<number>();
/**
 * A település vezetőjének dokumentált következő választási éve (0 = nincs adat), a választás pártonkívülisége (−1 = nincs adat), és `nov`: a dokumentált hivatalba lépés novemberi választást mutat.
 * Az utóbbi következtetés (`d` minőség): a novembertől januárig hivatalba lépett vezetőt az őszi általános választási napon választották, ha a hivatalba lépés éve illeszkedik a dokumentált ciklushoz (a következő
 * választás évétől páros számú évre esik). Aki a cikluson kívül, utódlással került a tisztségbe, annál a kezdőnap nem a választásról szól: ott a tagállam rendje érvényes.
 */
function mayorDoc(place: number): { next: number; np: -1 | 0 | 1; nov: boolean } {
  if (!mayors.size) for (const m of D.mayorRows()) { const t = m.start > 0 ? ymd(m.start) : null, ey = t ? (t.m <= 1 ? t.y - 1 : t.y) : 0; mayors.set(m.place, { next: m.nextElection, np: m.nonpartisan, nov: !!t && (t.m <= 1 || t.m >= 11) && m.nextElection > 0 && mod(m.nextElection - ey, 2) === 0 }); }
  return mayors.get(place) ?? { next: 0, np: -1, nov: false };
}
/** Választott megyei vezető: ahol a szabály csak egyes megyékre szól, a dokumentált tisztségek listája dönt. */
function countyExec(cty: number): boolean { if (!countyExecs.size) for (const c of D.countyHeads()) if (c.executiveOffice) countyExecs.add(c.county); return countyExecs.has(cty); }

/** A tisztség tagállama: a helyi kulcsoknál az adatcsomagból (−1: szövetségi tisztség vagy ismeretlen egység). */
function stateOf(r: OfficeRef): number {
  if (r.st >= 0) return r.st;
  const c = r.k === 'CE' || r.k === 'SH' || r.k === 'DA' || r.k === 'CB' ? D.countyCols().st : r.k === 'M' || r.k === 'CC' ? D.placeCol('st') : r.k === 'SB' ? D.schoolCol('st') : null;
  return c && r.i >= 0 && r.i < c.length ? c[r.i] : -1;
}
/** Szenátusi osztály egy ismert választási éve (az adatcsomag 119. kongresszusi helyei szerint). */
const classYear = (cl: number): number => (CLASS_YEAR[cl] ??= D.senateSeats(119).find((s) => s.cls === cl)?.next ?? 0);
const CLASS_YEAR: number[] = [];
/** Az adatcsomag tagállami tisztviselője a tisztség betűje és az egység szerint (a sorrendben az első). */
const officer = (kind: string, st: number): ReturnType<typeof D.stateOfficers>[number] | undefined => { if (!OFFICER.size) for (const o of D.stateOfficers()) { const k = o.kind + o.st; if (!OFFICER.has(k)) OFFICER.set(k, o); } return OFFICER.get(kind + st); };
const OFFICER = new Map<string, ReturnType<typeof D.stateOfficers>[number]>();
/** A tagállam szenátusi osztályai: az állapot helyei szerint (a szimulációban felvett tagállamét a seats.ts osztja ki), a kezdőállapot felépítése előtt az adatcsomagból. */
function hasClass(w: World, st: number, cl: number): boolean {
  const S = usOf(w).fed.sen; let any = false; for (let i = 0; i < S.length; i++) if (S[i].st === st) { if (S[i].cl === cl) return true; any = true; }
  return !any && D.senateSeats(119).some((s) => s.st === st && s.cls === cl);
}

/** A tisztség megbízatásának hossza években a hatályos szabályok szerint (0 = határozatlan). */
export function termYears(w: World, of: OfficeKey): number { const r = parseOffice(of); return termRef(w, r, stateOf(r)); }
function termRef(w: World, r: OfficeRef, st: number): number {
  switch (r.k) {
    case 'P': case 'VP': return fedNum(w, 'pres.term');
    case 'H': return fedNum(w, 'house.term');
    case 'D': return stRule(w, st, 'status.cong') === 'r' ? 4 : fedNum(w, 'house.term'); // az állandó biztos megbízatása négyéves (Puerto Rico)
    case 'S': return fedNum(w, 'senate.term');
    case 'J': return fedNum(w, 'sc.term');
    case 'C': return 0;
    case 'SU': return stNum(w, st, 'leg.u.term');
    case 'SL': return stNum(w, st, 'leg.l.term');
    case 'SH': return st < 0 ? 0 : stNum(w, st, 'sheriff.term');
    case 'DA': return st < 0 ? 0 : stNum(w, st, 'da.term');
    // megyei vezető és testület, polgármester, tanács, iskolaszék: négyéves megbízatás (modellfeltevés; ez a leggyakoribb helyi megbízatás)
    case 'CE': case 'CB': case 'M': case 'CC': case 'SB': return 4;
    default: return kindRef(w, r, st) === 'el' ? (r.k === 'SP' && USPS[st] === 'WI' ? 4 : stNum(w, st, 'gov.term')) : 0;
  }
}
/** A tisztség cikluskorlátja (megválasztható ciklusok száma; 0 = nincs). */
export function termLimit(w: World, of: OfficeKey): number {
  const r = parseOffice(of);
  if (r.k === 'P') return fedNum(w, 'pres.limit');
  if (r.k === 'H') return fedNum(w, 'cong.limit.h');
  if (r.k === 'S') return fedNum(w, 'cong.limit.s');
  if (r.k === 'G') { const c = String(stRule(w, r.st, 'gov.limit')); return c === '0' ? 0 : c[0] === '1' ? 1 : 2; }
  if (r.k === 'SU' || r.k === 'SL') {
    const c = String(stRule(w, r.st, r.k === 'SU' ? 'leg.limit.u' : 'leg.limit.l')); if (c === '0') return 0;
    const n = Number(c.slice(1)); return c[0] === 'y' ? Math.max(1, Math.floor(n / Math.max(1, termYears(w, of)))) : n; // `y12`: legfeljebb 12 év
  }
  return 0;
}

/** A választás napja az évben: novemberi általános választás, április első keddje, illetve május első szombatja. */
const NOV = 0, APRIL = 1, MAY = 2;
const dayIn = (kind: number, y: number): number => (kind === NOV ? electionDay(y) : kind === APRIL ? onOrAfter(y, 4, 1, 2) : onOrAfter(y, 5, 1, 6));
/** A legutóbbi `baseOf` hívás napfajtája (a hívó azonnal kiolvassa; közben más szabály nem fut). */
let DAY_KIND = NOV;
/** A választott tisztség (a kamarai helyek kivételével) egy ismert választási éve: ettől `term` évenként van választás; a napja a `DAY_KIND` szerinti. */
function baseOf(w: World, r: OfficeRef, st: number, term: number): number {
  const code = st >= 0 ? USPS[st] : ''; DAY_KIND = NOV;
  switch (r.k) {
    case 'P': case 'VP': return 2028;
    case 'H': return 2026;
    case 'D': return term === 4 ? 2028 : 2026;
    case 'S': return classYear(r.i);
    case 'G': return BASE_YEAR[String(stRule(w, st, 'gov.cycle'))] ?? 2026;
    case 'LG': case 'AG': case 'SS': case 'TR': case 'AU': case 'SP': {
      const gov = BASE_YEAR[String(stRule(w, st, 'gov.cycle'))] ?? 2026;
      const doc = r.k === 'AG' ? officer('A', st)?.termEndYear ?? 0 : 0;
      if (r.k === 'SP' && code === 'WI') DAY_KIND = APRIL; return doc > 0 ? doc : OFF_BASE[r.k + ':' + code] ?? gov;
    }
    case 'CE': return LOCAL_BASE['CE:' + code] ?? ODD_LOCAL[code] ?? (CE_PRES.has(code) ? 2028 : 2026);
    case 'SH': return LOCAL_BASE['SH:' + code] ?? ODD_LOCAL[code] ?? (SH_PRES.has(code) ? 2028 : 2026);
    case 'DA': return LOCAL_BASE['DA:' + code] ?? ODD_LOCAL[code] ?? (DA_PRES.has(code) ? 2028 : 2026);
    // testületek: a helyek fele kétévente; a páratlan években választó tagállamokban páratlan években
    case 'CB': return (ODD_LOCAL[code] ?? 2026) + (r.seat! % 2) * 2;
    default: {
      const t = String(stRule(w, st, 'muni.time')), day = t === 'v' && SPRING.has(code) ? (code === 'TX' ? MAY : APRIL) : NOV;
      const first = t === 'e' || code === 'DC' ? 2026 : 2027; // páros vagy páratlan évek; a változó időzítésű tagállamokban páratlan (modellfeltevés)
      if (r.k === 'SB') { DAY_KIND = day; return first + (r.seat! % 2) * 2; }
      // polgármester: a dokumentált következő választás éve rögzíti a fázist, másutt a település sorszámának párossága (modellfeltevés); a tanács helyeinek fele vele együtt, fele két évvel később
      const { next: doc, nov } = mayorDoc(r.i), m = doc > 0 ? doc : code === 'DC' ? 2026 : first + (r.i % 2) * 2;
      DAY_KIND = nov ? NOV : day; return r.k === 'M' ? m : m + (r.seat! % 2) * 2; // a dokumentált kezdőnap erősebb a tagállamra feltételezett tavaszi napnál
    }
  }
}
/** A tisztség következő rendes választásának napja a megadott nap után (0 = nem választott tisztség). */
export function nextRegular(w: World, of: OfficeKey, after: number): number {
  const r = parseOffice(of), st = stateOf(r); if (kindRef(w, r, st) !== 'el') return 0;
  const rule = termRef(w, r, st), term = Math.max(1, rule), y0 = yearOf(after);
  if (r.k === 'SU' || r.k === 'SL') { const code = legCode(w, r); for (let y = y0; y <= y0 + 24; y++) if (legUp(r, code, rule, y)) { const d = electionDay(y); if (d > after) return d; } return 0; }
  const base = baseOf(w, r, st, term), kind = DAY_KIND;
  for (let y = y0; y <= y0 + 24; y++) if (mod(y - base, term) === 0) { const d = dayIn(kind, y); if (d > after) return d; }
  return 0;
}
/** A megválasztott tisztségviselő hivatalba lépésének napja a választás napjából. A tömegesen kezelt helyi testületeknél és tisztségeknél maga a választás napja (a modell egyszerűsítése). */
export function termStart(w: World, of: OfficeKey, electionDay: number): number {
  const r = parseOffice(of), ey = yearOf(electionDay);
  switch (r.k) {
    case 'P': case 'VP': return inaugurationDay(w, ey + 1);
    case 'H': case 'S': case 'D': return congressStart(w, ey + 1);
    case 'SU': case 'SL': return Math.max(electionDay, legStart(r.st, electionDay));
    case 'G': return Math.max(electionDay, govDay(r.st, ey));
    case 'LG': case 'AG': case 'SS': case 'TR': case 'AU': case 'SP': {
      if (r.k === 'SP' && USPS[r.st] === 'WI') return onOrAfter(ey, 7, 1, 1); // július első hétfője
      // dokumentált hivatalba lépés a 2026-os választás után; különben a kormányzó beiktatási rendje (becslés)
      const L = OFF_LETTER[r.k as StateKind], inc = ey === 2026 && L ? D.incomingOfficers().find((o) => o.kind === L && o.st === r.st) : undefined;
      return Math.max(electionDay, inc ? inc.start : govDay(r.st, ey));
    }
    // névvel követett (dokumentált választási évű) nagyvárosi polgármester: a novemberi választást követő január 1. (modellfeltevés); tavaszi választásnál és a többi városban a választás napja
    case 'M': return mayorDoc(r.i).next > 0 && ymd(electionDay).m >= 11 ? dayOf(ey + 1, 1, 1) : electionDay;
    default: return electionDay;
  }
}
/** Létezik-e a tisztség az egységben a hatályos szabályok szerint, és választott-e. */
export function officeKind(w: World, of: OfficeKey): 'el' | 'app' | 'none' {
  const r = parseOffice(of); return kindRef(w, r, stateOf(r));
}
const sel = (v: Val): 'el' | 'app' | 'none' => (v === 'e' ? 'el' : v === 'l' || v === 'a' ? 'app' : 'none');
/** Az `officeKind` a felbontott kulcsra és a tagállamára (`stateOf`). */
function kindRef(w: World, r: OfficeRef, st: number): 'el' | 'app' | 'none' {
  const us = usOf(w), u = st >= 0 ? us.st[st] : undefined;
  if (r.k === 'P' || r.k === 'VP') return 'el';
  if (r.k === 'C') return 'app';
  if (r.k === 'J') return r.i >= 0 && r.i < fedNum(w, 'scotus.size') ? 'app' : 'none';
  if (!u) return 'none';
  switch (r.k) {
    case 'H': return r.i >= 1 && r.i <= Math.max(u.hs, u.hsN ?? 0) ? 'el' : 'none';
    case 'D': { const c = stRule(w, st, 'status.cong'); return u.k !== 'state' && (c === 'd' || c === 'r') ? 'el' : 'none'; }
    case 'S': return u.k === 'state' && hasClass(w, st, r.i) ? 'el' : 'none';
    case 'G': return 'el';
    case 'LG': return !has(w, st, 'gov.lg') || stNum(w, st, 'gov.lg') !== 1 ? 'none' : stRule(w, st, 'gov.lg.elect') === 'x' ? 'app' : stRule(w, st, 'gov.lg.elect') === 'n' ? 'none' : 'el'; // `x`: a szenátus elnöke viseli a címet
    case 'AG': case 'SS': case 'TR': case 'AU': case 'SP': {
      // a választott pénzügyi ellenőr (comptroller, controller) a modellben a számvevői helyen áll
      if (r.k === 'AU' && USPS[st] !== CFO_STATE && stRule(w, st, 'exec.comp') === 'e') return 'el';
      const key = EXEC_KEY[r.k]; if (has(w, st, key)) return sel(stRule(w, st, key));
      const L = OFF_LETTER[r.k], o = L ? officer(L, st) : undefined; // nincs szabálycella (Columbia kerület): a dokumentált tisztségviselő dönt
      return o ? sel(o.selection) : 'none';
    }
    case 'SU': case 'SL': {
      if (r.k === 'SL' && stNum(w, st, 'leg.uni') === 1) return 'none';
      const k = chamberKey(r); let n = -1; for (const x of u.leg) if (x.k === k) { n = x.n; break; } if (n < 0) n = seatsOf(st, k).length;
      return r.i >= 0 && r.i < n ? 'el' : 'none';
    }
    case 'CE': { if (!has(w, st, 'cty.exec')) return 'none'; const c = stRule(w, st, 'cty.exec'); return c === 'n' ? 'none' : c === 'a' || countyExec(r.i) ? 'el' : 'none'; }
    case 'SH': return !has(w, st, 'sheriff.sel') || stRule(w, st, 'sheriff.sel') === '0' ? 'none' : 'el';
    // `s`: a tagállami főügyész jár el, nincs helyi tisztség; `m`: Hawaii megyéiben választott, a fővárosban szövetségi kinevezett látja el
    case 'DA': { if (!has(w, st, 'da.sel')) return 'none'; const c = stRule(w, st, 'da.sel'); return c === 's' ? 'none' : c === 'a' || (c === 'm' && USPS[st] === 'DC') ? 'app' : 'el'; }
    case 'CB': { if (!has(w, st, 'cty.body')) return 'none'; const a = stRule(w, st, 'cty.unit'); return stRule(w, st, 'cty.body') === '0' || a === '0' || a === 'x' ? 'none' : 'el'; }
    case 'M': case 'CC': return 'el';
    case 'SB': return !has(w, st, 'sb.sel') ? 'none' : stRule(w, st, 'sb.sel') === 'a' ? 'app' : 'el';
    default: return 'none';
  }
}
/**
 * A verseny választási rendszere a tisztséghez (általános választás és előválasztás), a tagállami és szövetségi szabályokból.
 * `gen` az általános választás leszámolása: `plur` relatív többség, `runoff` második forduló `runoffThr` % alatt, `rcv` rangsorolásos, `top2` a közös előválasztás két legjobbja között, `top4` négy továbbjutó
 * között relatív többséggel (rangsorolással `gen: rcv`, `prim: top4`), `jungle` pártjelölő előválasztás nélküli nyílt első forduló `runoffThr` % küszöbbel, `pr` arányos listák `seats` helyre.
 * `primRunoff`: az előválasztás második fordulójának küszöbe % (0 = nincs); `seats`: az egy szavazólapon, egyszerre betöltött helyek száma.
 */
export interface RaceRules { gen: 'plur' | 'runoff' | 'rcv' | 'top2' | 'top4' | 'jungle' | 'pr'; prim: 'closed' | 'semi' | 'open' | 'top2' | 'top4' | 'none'; primRunoff: number; runoffThr: number; partisan: boolean; fusion: boolean; sore: boolean; seats: number }
const LOCAL = new Set<OfficeKind>(['CE', 'SH', 'DA', 'CB', 'M', 'CC', 'SB']);
/** Az arányos képviselőházi reform körzetmérete: 3–5 hely (mérce: a Fair Representation Act javaslatai); modellfeltevés. */
const PR_SEATS = 5;
export function raceRules(w: World, of: OfficeKey): RaceRules {
  const r = parseOffice(of), st = stateOf(r);
  // az elnök elektorait tagállamonként az elect-federal.ts számolja le; a jelölés a primaries.ts dolga
  if (st < 0) return { gen: 'plur', prim: 'none', primRunoff: 0, runoffThr: 0, partisan: true, fusion: false, sore: false, seats: 1 };
  const code = USPS[st], fed = r.k === 'H' || r.k === 'S' || r.k === 'D', leg = r.k === 'SU' || r.k === 'SL', local = LOCAL.has(r.k);
  const x: RaceRules = { gen: 'plur', prim: 'open', primRunoff: 0, runoffThr: 0, partisan: true, fusion: stNum(w, st, 'fusion') === 1, sore: stNum(w, st, 'sore') === 1, seats: 1 };
  if (r.k === 'M' || r.k === 'CC') {
    const doc = r.k === 'M' ? mayorDoc(r.i).np : -1, p = String(stRule(w, st, 'muni.part'));
    x.partisan = doc >= 0 ? doc === 0 : p === 'p' || p === 'mp';
  } else if (r.k === 'SB') { const p = String(stRule(w, st, 'sb.part')); x.partisan = p === 'p' || p === 'mp'; }
  else if (leg) x.partisan = stNum(w, st, 'leg.np') !== 1;
  else if (r.k === 'SP') x.partisan = !SP_NONPART.has(code);
  else if (local) x.partisan = !CTY_NONPART.has(code);
  if (leg) {
    const s = seatsOf(st, chamberKey(r))[r.i];
    if (s) x.seats = POSTS.has(code) ? 1 : staggered(w, st, chamberKey(r)) ? s.same : s.mag;
  }
  if (!x.partisan) {
    // pártjelölés nélküli verseny: Nebraska törvényhozásában és a tanügyi vezetőknél a közös előválasztás két legjobbja jut tovább; helyi szinten és másutt egyfordulós (modellfeltevés)
    const two = r.k === 'SP' || (leg && code === 'NE'); x.prim = two ? 'top2' : 'none'; x.gen = two ? 'top2' : 'plur';
    return x;
  }
  if (local) {
    const pt = String(stRule(w, st, 'prim.type'));
    if (pt === 'j') { x.gen = 'jungle'; x.prim = 'none'; x.runoffThr = 50; return x; }
    x.prim = r.k === 'SB' || r.k === 'CC' ? 'none' : primOf(pt); // testületi helyeknél a pártok belső jelölését a modell nem követi külön
    if (x.prim === 'top2' || x.prim === 'top4') { x.gen = 'top2'; x.prim = 'top2'; } else if (x.prim !== 'none') x.primRunoff = stNum(w, st, 'prim.runoff');
    return x;
  }
  const pt = String(stRule(w, st, r.k === 'S' ? 'prim.type.sen' : r.k === 'H' || r.k === 'D' ? 'prim.type.house' : 'prim.type')), thr = stNum(w, st, 'gen.runoff'), rcv = stRule(w, st, 'rcv') === 's';
  x.prim = primOf(pt); if (x.prim !== 'none' && x.prim !== 'top2' && x.prim !== 'top4') x.primRunoff = stNum(w, st, 'prim.runoff');
  if (pt === 'j') { x.gen = 'jungle'; x.runoffThr = thr || 50; }
  else if (pt === 't2') x.gen = 'top2';
  // Maine alkotmánya a tagállami tisztségek általános választásán relatív többséget ír elő: ott a rangsorolás csak szövetségi versenyben érvényes
  else if (rcv && (code !== 'ME' || fed)) x.gen = 'rcv';
  else if (pt === 't4') x.gen = 'top4';
  // a többségi követelmény köre az adatcsomagból (`gen.runoff.scope`): `sw` csak az egész tagállamban választott tagállami tisztségek (Mississippi), `all` a törvényhozási és a
  // kongresszusi helyek is (Georgia). Ahol a tagállami tisztségekről nyílt első forduló dönt (Louisiana), ott a küszöb annak a fordulónak a szabálya: a pártelőválasztásos
  // (szövetségi) verseny általános választását relatív többség dönti el
  else if (thr > 0 && String(stRule(w, st, 'prim.type')) !== 'j' && (String(stRule(w, st, 'gen.runoff.scope')) !== 'sw' || !(fed || leg))) { x.gen = 'runoff'; x.runoffThr = thr; }
  if (r.k === 'H') { const h = fedRule(w, 'house.sys'); if (h === 'rcv') { x.gen = 'rcv'; x.runoffThr = 0; } else if (h === 'pr') { x.gen = 'pr'; x.runoffThr = 0; x.seats = Math.max(1, Math.min(PR_SEATS, usOf(w).st[st].hs)); } }
  else if (leg && stRule(w, st, 'leg.sys') === 'pr') { x.gen = 'pr'; x.runoffThr = 0; x.seats = Math.max(x.seats, PR_SEATS); }
  if (x.gen === 'rcv' || x.gen === 'pr') { if (x.prim === 'top2' || (x.prim === 'none' && pt === 'j')) x.prim = 'open'; } // a közös előválasztás két helyre szűkítése a rangsorolást és az arányos listát kiüresítené
  return x;
}
/** Az előválasztás kódja a modell fajtáira: `m` (zárt, de a párt beengedheti a párton kívülieket) és `s` egyaránt félig zárt – a pártonkénti döntést a modell nem követi. */
const primOf = (c: string): RaceRules['prim'] => (c === 'c' ? 'closed' : c === 'm' || c === 's' ? 'semi' : c === 't2' ? 'top2' : c === 't4' ? 'top4' : c === 'j' ? 'none' : 'open');

/** Egy szabálycella eredete: ellenőrizetlen cella és a csak a szimulációban értelmezett szabály alapértéke modellfeltevés. */
export function cellBasis(w: World, scope: number, key: string): Basis { const i = ruleInfo(w, scope, key as StKey & FedKey); return i.src === 'sim' ? 'sim' : i.grade === 'u' ? 'asm' : i.src === 'est' ? 'est' : 'doc'; }
const WEAK: readonly Basis[] = ['doc', 'est', 'asm', 'sim'];
/** Több eredet közül a leggyengébb. */
const weakest = (L: readonly Basis[]): Basis => L.reduce((a, b) => (WEAK.indexOf(b) > WEAK.indexOf(a) ? b : a), 'doc' as Basis);
/** A `raceRules` mezőinek eredete: a mezőt meghatározó szabálycellák legbizonytalanabbika. A pártonkívüli megyei és tanügyi tisztségek köre, az elnökválasztás egysége és a helyi testületek jelölése modellfeltevés. A `raceRules` változásakor ezt is igazítani kell. */
export function raceRulesBasis(w: World, of: OfficeKey): Record<keyof RaceRules, Basis> {
  const r = parseOffice(of), st = stateOf(r); if (st < 0) return { gen: 'asm', prim: 'asm', primRunoff: 'asm', runoffThr: 'asm', partisan: 'doc', fusion: 'asm', sore: 'asm', seats: 'doc' };
  const cells = (...L: string[]): Basis => weakest(L.map((k) => cellBasis(w, st, k))), x = raceRules(w, of), local = LOCAL.has(r.k), leg = r.k === 'SU' || r.k === 'SL', prim = r.k === 'S' ? 'prim.type.sen' : r.k === 'H' || r.k === 'D' ? 'prim.type.house' : 'prim.type', sys = r.k === 'H' ? cellBasis(w, -1, 'house.sys') === 'sim' : leg && cellBasis(w, st, 'leg.sys') === 'sim';
  const partisan: Basis = r.k === 'M' || r.k === 'CC' ? cells('muni.part') : r.k === 'SB' ? cells('sb.part') : leg ? cells('leg.np') : local || r.k === 'SP' ? 'asm' : 'doc', gen: Basis = sys ? 'sim' : !x.partisan ? weakest([partisan, 'asm']) : local ? weakest([cells(prim), 'asm']) : cells('rcv', 'gen.runoff', 'gen.runoff.scope', prim), Q: Basis = !x.partisan ? weakest([partisan, 'asm']) : r.k === 'SB' || r.k === 'CC' ? 'asm' : cells(prim);
  return { gen, prim: Q, primRunoff: x.prim === 'open' || x.prim === 'closed' || x.prim === 'semi' ? cells('prim.runoff') : Q, runoffThr: gen, partisan, fusion: cells('fusion'), sore: cells('sore'), seats: sys ? 'sim' : local ? 'asm' : 'doc' };
}

// ---------------------------------------------------------------- események és ellenőrzők
on('init', 'rules', (w) => { const us = usOf(w); us.evo.ru = {}; for (const u of us.st) { u.ru = {}; delete u.lock; } });
/** Régi mentés pótlása: a katalógusból kikerült vagy érvénytelen kulcsok eltérése megszűnik (az adatcsomag értéke lép a helyére). */
on('load', 'rules', (w) => {
  const us = usOf(w), drop = (scope: number, ru: Record<string, Val>): void => { for (const k of Object.keys(ru)) if (!ruleOk(scope, k, ru[k])) delete ru[k]; };
  drop(-1, us.evo.ru);
  us.st.forEach((u, i) => { drop(i, u.ru); if (u.lock) { for (const k of Object.keys(u.lock)) if (!known(i, k)) delete u.lock[k]; if (!Object.keys(u.lock).length) delete u.lock; } });
  const x = us.x?.rules; if (x) for (const id of Object.keys(x)) { const c = id.indexOf(':'), s = Number(id.slice(0, c)), k = id.slice(c + 1); if ((s < 0 ? us.evo.ru : us.st[s]?.ru)?.[k] === undefined) delete x[id]; }
});
checker('rules:values', (_w, us, bad) => {
  const see = (scope: number, ru: Record<string, Val>): void => { for (const k of Object.keys(ru)) if (!ruleOk(scope, k, ru[k])) bad(`${scope}:${k}: ismeretlen kulcs vagy érvénytelen érték (${ru[k]})`); };
  see(-1, us.evo.ru);
  us.st.forEach((u, i) => { see(i, u.ru); if (u.lock) for (const k of Object.keys(u.lock)) if (!known(i, k) || !Number.isInteger(u.lock[k])) bad(`${u.id}:${k}: hibás zárolás`); });
  const x = us.x?.rules; if (x) for (const id of Object.keys(x)) { const c = id.indexOf(':'), s = Number(id.slice(0, c)), k = id.slice(c + 1); if ((s < 0 ? us.evo.ru : us.st[s]?.ru)?.[k] === undefined) bad(`${id}: változásnap eltérő szabály nélkül`); }
});
