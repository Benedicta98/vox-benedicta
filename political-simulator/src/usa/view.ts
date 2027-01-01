/**
 * Megjelenítő réteg: a felület (src/ui) kizárólag ezen a fájlon és az index.ts-en keresztül olvassa az amerikai modellt (a térkép alakzatait a pack-geo.ts-ből). Minden függvény olvasó: nem ír az állapotba,
 * nem használ véletlenszámot, és nem hoz létre személyt (a lappangó személyek számolt jellemzőit mutatja). A dokumentált tény, a modellbecslés, a modellfeltevés és a szimulált érték
 * minden visszaadott adaton külön jelölt.
 *
 * Alakok és jelölések:
 *  - `Val`: egy érték az eredetével. `b`: `doc` dokumentált, `est` dokumentált adatból számolt becslés, `asm` modellfeltevés, `sim` a szimuláció eredménye, `none` nincs dokumentált adat (`v` ekkor `null`); felirat: `BASIS_LABEL`.
 *    `g` a forrás minősége (`GRADE_LABEL`), `y` az adat éve, `src` a források azonosítói (`sourceInfo`). Az eredetet a modulok saját függvényei adják (congress.polSrc, budSrc, federalism.pwSrc, states.courtBasis, budBasis, polBasis,
 *    local.colBasis, cityBasis, rules.ruleInfo, start.startDays); ahol egy modulnak nincs ilyen függvénye, ott a kezdőnapi réteg jelölése érvényes az adott mező első szimulált lépéséig (`us.at`), utána `sim`.
 *  - Tisztség betöltése: `HolderBasis` (`doc` dokumentált betöltő, `pend` a kezdőnap előtt eldőlt változás vetítése, `sim`, `none`); felirat: `HOLDER_LABEL`. A hely pártjának eredete ettől független (`pb`).
 *  - Valós személyről csak a neve, a dokumentált adatai, a tisztsége és a választási eredményei jelennek meg; áramlat, ismertség, megítélés, jelölti erő, állás soha.
 *  - Szavazatok: csak a tárolt csoportcellák (`VOTE_NOTE`); egy párt egységes szavazása ezekből nem számítható vissza, és itt sem készül ilyen.
 *
 * Gyorsítótár: a visszaadott tárgyak közösek, csak olvashatók. Érvényességük a naphoz, az `us.sv`, `us.vv` számlálókhoz, a naplóhoz és a tárolók hosszához kötött (`Stamp`); ugyanazon a napon kiadott parancs után a felület
 * a `refresh` hívásával kér friss képet. A gyorsítótár az állapot tárgyához kötött, a mentésbe nem kerül, a szimulációra nincs hatása.
 */
import type { PartyId, World } from '../world/types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dueList, nextDue } from './calendar.ts';
import { apportion, expectedSeats, nextCensus, planIssues, shareSeats, skew } from './census.ts';
import { ABSENT, EMPTY, NODATA, NONPART, ORIGIN_HU, cityFin, decQ, getQ, partyAt, tally } from './cols.ts';
import * as CG from './congress.ts';
import * as D from './data.ts';
import { college, compact, allotElectors, cycleOf, federalControl, isPresYear, midtermLoss, senateClass } from './elect-federal.ts';
import { seatsUp } from './elect-state.ts';
import { localElectionDay } from './elect-local.ts';
import * as EV from './evolution.ts';
import * as EX from './executive.ts';
import * as FS from './federalism.ts';
import * as LO from './local.ts';
import { FIC_MARK, KINDS, SRC_HU, entries, num, render, type LogKind } from './log.ts';
import { DC, OF, RUNG, STATEWIDE, STATEWIDE_SO, USPS, isBody, kindOf, levelOf, parseOffice, stOf, type OfficeKind } from './office.ts';
import * as PA from './parties.ts';
import * as PE from './people.ts';
import { districtPops, faceMap, planAt, type FaceMap } from './plan.ts';
import { nomineeOf } from './primaries.ts';
import * as RA from './race.ts';
import { cellBasis, raceRulesBasis, SIM_RULES, electionDay, fedNum, fedRule, officeKind, nextRegular, raceRules, ruleInfo, ruleLabelOf, ruleOk, stRule, termLimit, termYears, type FedKey, type RaceRules, type StKey } from './rules.ts';
import * as SC from './scotus.ts';
import * as SE from './seats.ts';
import * as SS from './states.ts';
import { startDays, startSummary, type StartInfo } from './start.ts';
import { DOMAINS, UNKNOWN, VACANT, type DueKind, type OfficeKey, type Pid, type Src, type UsBallot, type UsCand, type UsChamber, type UsCycle, type UsEntry, type UsLevel, type UsMeasure, type UsPlan, type UsRace, type UsResult, type UsState, type UsStation } from './types.ts';
import { BASIS_HU, enp, keys, usHas, usOf, usOn, usPlay, yearAt, yearOf, type Basis } from './util.ts';
import * as VO from './voters.ts';

// ================================================================ jelölések
/** Egy érték eredete; `none`: nincs dokumentált adat. */
export type VBasis = Basis | 'none';
export const BASIS_LABEL: Readonly<Record<VBasis, string>> = { ...BASIS_HU, none: 'nincs dokumentált adat' };
/** Egy adat állapotának felirata: „dokumentált”, „modellbecslés”, „szimulált”. */
export const SRC_LABEL: Record<Src, string> = { doc: 'dokumentált', est: 'modellbecslés', sim: 'szimulált' };
/** A forrás minőségének felirata. */
export const GRADE_LABEL: Readonly<Record<D.Grade, string>> = D.GRADE_HU;
/** Egy érték az eredetével (lásd a fájl leírását). `v` pontosan akkor `null`, ha `b` = `none`. */
export interface Val<T extends number | string = number> { v: T | null; b: VBasis; g?: D.Grade; y?: number; src?: string[]; note?: string }
/** Címkézett érték egy adatlap soraként; `unit`: `arány` (0…1), `fő`, `dollár`, `GDP-arány`, `skála 0–1`, `pont` … */
export interface Row<T extends number | string = number> { k: string; hu: string; unit: string; x: Val<T> }
/** Egy tisztség betöltésének eredete. */
export type HolderBasis = 'doc' | 'pend' | 'sim' | 'none';
export const HOLDER_LABEL: Readonly<Record<HolderBasis, string>> = { doc: 'dokumentált betöltő', pend: SRC_HU.pend, sim: 'szimulált betöltés', none: 'nincs dokumentált adat' };
/** A szavazatcellák mellé írandó magyarázat. */
export const VOTE_NOTE = 'A szavazatok csoportonkénti szimulált összesítések. A valós tagot is tartalmazó csoport csak akkor áll önállóan, ha legalább öt tagja van, és nem egyhangú; különben összevonva szerepel. Egyes tagok szavazata nincs tárolva, és nem is következtethető ki.';
/** Az elnöki és kormányzói megítélés mellé írandó magyarázat. */
export const APPROVAL_NOTE = 'A hivatal megítélése a szimulációban, nem a betöltő személyé.';
/** A körzetszintű pártadatok mellé írandó magyarázat. */
export const DISTRICT_NOTE = 'A körzetek pártállása nem hivatalos körzeti eredmény: a kiindulása a népszámlálási tömbökből összegzett becslés.';

/** A párt megjelenítési jelölése; `fic`: a fiktív világmodul pártja, `end`: megszűnt. */
export interface PartyTag { id: string; n: string; s: string; col: string; fic?: 1; end?: 1; /** a két nagy tömb egyike: teli színjelet kap; minden más párt jele csíkozott, mert a színe közel eshet a nagyokéhoz */ big?: 1 }
/** Személy megjelenítése listákban. `tag` üres betöltetlen vagy nem dokumentált helyen; `lat`: a hely adataiból számolt (nem tárolt) kitalált személy; `fic`: a fiktív világmodul szereplője, `me`: a játékos. */
export interface PersonRef { id: Pid; n: string; tag: 'valós' | 'kitalált' | ''; lat?: 1; fic?: 1; me?: 1 }

const val = <T extends number | string>(v: T | null | undefined, b: VBasis, o?: { g?: D.Grade; y?: number; src?: string[]; note?: string }): Val<T> => {
  if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v)) || b === 'none') return { v: null, b: 'none', ...(o?.note ? { note: o.note } : {}) };
  return { v, b, ...o };
};
/** Az adatcsomag egy oszlopának forrásai és minősége; az oszlop egészére vonatkozó érték egyszer számolódik. */
const COLSRC = new Map<string, { g: D.Grade; src: string[] }>();
function colSrc(table: string, col: string): { g: D.Grade; src: string[] } { const k = table + '|' + col; let o = COLSRC.get(k); if (!o) COLSRC.set(k, (o = { g: D.gradeOf(table, col), src: D.sourceOf(table, col) })); return o; }
/** Érték az adatcsomagból: a `d` minőségű (számított) oszlop becslés, minden más dokumentált. `row`: a soronként eltérő minőségű oszlopok sora. A hiányt a csomag −1 vagy NaN értéke jelzi. */
function packVal(v: number, table: string, col: string, o: { row?: number; y?: number; k?: number; neg?: 1 } = {}): Val {
  if (!Number.isFinite(v) || (v < 0 && !o.neg)) return val<number>(null, 'none');
  const c = colSrc(table, col), g = o.row === undefined ? c.g : D.gradeAt(table, col, o.row); if (g === null) return val<number>(null, 'none');
  return val(o.k === undefined ? v : v * o.k, g === 'd' ? 'est' : g === 'u' ? 'asm' : 'doc', { g, src: o.row === undefined ? c.src : D.sourceOf(table, col, o.row), ...(o.y ? { y: o.y } : {}) });
}
/** Mikori a dokumentált pillanatfelvétel, ha a szimuláció már túljutott az első évén: a régi adat nem olvasható mai állásnak. */
const snap = (us: UsState, x: Val, y: number, when: string): Val => (x.v === null ? x : { ...x, y, ...(stepped(us, 'y') ? { note: `${x.note ? x.note + ' ' : ''}Nem követi a szimulációt: ${when}.` } : {}) });
/** A társadalmi profil adatéve a forrásából: a szigetterületeké a 2020-as népszámlálás, a többié a 2020–2024-es adatfelvétel (záróév). */
const profYear = (x: Val): number => ((x.src ?? []).some((q) => /:ia20$/.test(q)) && !(x.src ?? []).some((q) => /:acs5$/.test(q)) ? 2020 : 2024);
const dated = (us: UsState, x: Val): Val => { const y = profYear(x); return snap(us, x, y, y === 2020 ? 'a 2020-as népszámlálás adata' : 'a 2020–2024-es adatfelvétel adata'); };
/** Egy forrás leírása az értékek `src` azonosítójából. */
export function sourceInfo(id: string): D.DataSource | undefined { const s = D.sourceById(id); return s ? srcView(s) : undefined; }
/** Az adatcsomag belső munkajegyzetekre hivatkozó forrásainak érthető megnevezése: a jegyzetek mögötti nyilvános kiadók. */
const SRC_NAMES: Readonly<Record<string, readonly [string, string]>> = {
  'people-fed:research': ['Wikipédia és sajtójelentések (összeállítás)', 'szövetségi tisztségek és határidők 2026 végén: Wikipédia-változatok és hírek, 2026. 12. 30-i olvasat'],
  'people-state:res': ['Wikipédia és sajtójelentések (összeállítás)', 'a 2026-os tagállami eredmények és beiktatási napok'],
  'rules:rs26': ['Wikipédia, Ballotpedia, AP, NCSL (összeállítás)', 'a 2025–2026-os szabályváltozások'],
};
const SRC_MEMO = new Map<D.DataSource, D.DataSource>();
function srcView(s: D.DataSource): D.DataSource { let o = SRC_MEMO.get(s); if (!o) { const q = SRC_NAMES[s.id]; SRC_MEMO.set(s, (o = q ? { ...s, pub: q[0], title: q[1] } : /^web search summaries$/i.test(s.pub) ? { ...s, pub: 'webes keresési összefoglalók' } : s)); } return o; }

/** A szimuláció első havi, illetve éves lépése megtörtént-e: addig a mező a kezdőnapi réteg jelölését viseli. */
const stepped = (us: UsState, k: 'w' | 'm' | 'y'): boolean => us.at[k] > us.d0;
const after = (us: UsState, k: 'w' | 'm' | 'y', start: Basis): Basis => (stepped(us, k) ? 'sim' : start);
/** A kezdőnapi rétegek jelölése (start.ts: `startDays().layers`). */
let LAYERS: StartInfo['layers'] | null = null;
function layerOf(name: string): Basis { const x = (LAYERS ??= startDays()[0].layers)[name]; if (x === undefined) throw new Error('ismeretlen kezdőnapi réteg: ' + name); return x === 'none' ? 'asm' : x; }
/** A pártállás várakozásai: a kezdőnapon a dokumentált eredményekből és a becsült alapértékből számolt becslés, az első heti lépés után szimulált (a környezet hetente lép). */
const leanBasis = (us: UsState): Basis => after(us, 'w', 'est');

// ================================================================ gyorsítótár
interface Stamp { d: number; sv: number; vv: number; n: string; last: UsEntry | undefined; env: number }
interface Cache { at: Stamp; day: Map<string, unknown>; slow: Map<string, unknown> }
const CACHE = new WeakMap<UsState, Cache>();
/** Ennyi tétel után a napi tár ürül (a megállított játékban sokáig böngésző felület sem növeli korlátlanul). */
const MEMO_MAX = 1500;
function stampOf(w: World, us: UsState): Stamp {
  const L = us.log.e, E = us.env.p; let env = us.env.d + us.env.ap; for (const k in E) env += E[k];
  return { d: w.day, sv: us.sv, vv: us.vv, last: L[L.length - 1], env, n: `${us.at.w},${us.at.m},${us.at.y},${L.length},${us.el.races.length},${us.el.res.length},${us.el.cal.length},${us.fed.msr.length},${us.fed.done.length},${us.nx.length},${us.evo.h.length},${us.geo.cd.y},${us.on}` };
}
const slowSame = (a: Stamp, b: Stamp): boolean => a.sv === b.sv && a.vv === b.vv && a.last === b.last && a.env === b.env && a.n === b.n;
function cacheOf(w: World, us: UsState): Cache {
  let c = CACHE.get(us); const s = stampOf(w, us);
  if (!c) CACHE.set(us, (c = { at: s, day: new Map(), slow: new Map() }));
  else if (!slowSame(c.at, s)) { c.at = s; c.day.clear(); c.slow.clear(); } else if (c.at.d !== s.d) { c.at = s; c.day.clear(); }
  return c;
}
function put<T>(m: Map<string, unknown>, k: string, f: () => T): T { if (m.has(k)) return m.get(k) as T; const v = f(); if (m.size >= MEMO_MAX) m.clear(); m.set(k, v); return v; }
/** Naponta frissülő eredmény. */
const daily = <T>(w: World, key: string, f: (us: UsState) => T): T => { const us = usOf(w); return put(cacheOf(w, us).day, key, () => f(us)); };
/** Csak az állapot változásakor (heti, havi lépés, tisztségváltozás, naplóbejegyzés) frissülő eredmény: a naptól önmagában nem függő, nagyobb számításokhoz. */
const slowly = <T>(w: World, key: string, f: (us: UsState) => T): T => { const us = usOf(w); return put(cacheOf(w, us).slow, key, () => f(us)); };
/** A gyorsítótár ürítése: a felület minden sikeres parancs után hívja (ugyanazon a napon is változhat olyan mező, amelyet egyetlen számláló sem követ). */
export function refresh(w: World): void { if (w.us) CACHE.delete(w.us); }

// ================================================================ nevek és megnevezések
export function partyTag(us: UsState, id: PartyId | ''): PartyTag {
  const l = PA.label(us, id), p = us.par.find((x) => x.id === id);
  return { id, n: l.n, s: l.s, col: l.col, ...(p?.fic ? { fic: 1 as const } : {}), ...(p?.end !== undefined ? { end: 1 as const } : {}), ...(p && us.env.top.includes(id) ? { big: 1 as const } : {}) };
}
/** Egy tömörített oszlop pártkódjának jelölése; az `A`, `B` tömbjel a pártonkívüli testület két országos tömb felé húzó tagja (csak összesítve jelenik meg). */
function chTag(us: UsState, ch: string): PartyTag {
  if (ch === 'A' || ch === 'B') { const t = partyTag(us, us.env.top[ch === 'A' ? 0 : 1]); return { ...t, id: ch, n: `pártonkívüli, becsült irány: ${t.n}`, s: `PK (${t.s})` }; }
  const x = partyAt(us, ch); if (x.k === 'party') return partyTag(us, x.id);
  if (x.k === 'ind') return partyTag(us, ''); if (x.k === 'np') return partyTag(us, NONPART); if (x.k === 'unk') return partyTag(us, UNKNOWN);
  return { id: ch, n: x.k === 'vac' ? 'betöltetlen' : 'nincs ilyen választott tisztség', s: '–', col: '#b9bcc2' };
}
/** A személy neve; a tárból már kiesett kitalált személyé nem ismert. */
const nameOr = (us: UsState, pid: Pid, or = 'már nem nyilvántartott személy'): string => PE.nameOf(us, pid) || or;
export function personRef(us: UsState, pid: Pid): PersonRef {
  if (!pid || pid === UNKNOWN) return { id: pid, n: pid ? 'nincs dokumentált adat' : 'betöltetlen', tag: '' };
  if (PE.isReal(pid)) return { id: pid, n: nameOr(us, pid), tag: 'valós' };
  const s = PE.isLatent(pid) ? PE.stored(us, pid) : PE.person(us, pid), o: PersonRef = { id: s?.id ?? pid, n: s?.n ?? nameOr(us, pid), tag: 'kitalált' };
  if (!s && PE.isLatent(pid)) o.lat = 1; if (s?.fic) o.fic = 1; if (s?.me) o.me = 1; return o;
}
/** Név egyszerű szövegben (diagram felirata, táblázat, összefoglaló), ahol jelvény nem fér el: a fiktív világmodul szereplője és pártja itt is jelölést visel. */
export const nameT = (r: { n: string; fic?: 1 }): string => r.n + (r.fic ? FIC_MARK : '');
/** Tagállam vagy terület magyar neve. */
export const stateName = (st: number): string => D.stAll()[st]?.hu ?? 'ismeretlen egység';
const bare = (s: string): string => s.replace(/ \(.*\)$/, '');
/** Megye (vagy azzal egyenértékű egység) magyar megnevezése. */
export function countyName(i: number): string {
  const c = D.countyCols(), n = c.short[i]; if (n === undefined) return 'ismeretlen megye'; const k = D.countyKinds()[c.kind[i]].hu;
  return k.startsWith('megyének megfelelő') ? n : k.startsWith('megyétől független') ? `${n} független város` : `${n} ${bare(k)}`;
}
const placeName = (i: number): string => D.placeNames()[i] ?? 'ismeretlen település';
const schoolName = (i: number): string => D.schoolNames()[i] ?? 'ismeretlen iskolakörzet';
const inSt = (st: number): string => (st >= 0 ? ` (${stateName(st)})` : '');

/** A kamarai hely körzete: a körzetsorrend sora (−1: a sorrenden kívüli körzet), a felirata, és hogy a körzet hány helyet ad. */
const DIST = new Map<string, { row: number; hu: string }[]>();
function seatDistricts(st: number, k: 'U' | 'L'): { row: number; hu: string }[] {
  const key = st + k; let o = DIST.get(key); if (o) return o; const row = D.stateChamberRow(st, k), xd = D.extraDistricts();
  o = row < 0 ? [] : D.legSeats(row).map((s) => { if (s.district >= 0) return { row: s.district, hu: D.districtCols(k === 'U' ? 'su' : 'sl').label[s.district].slice(3) + '. körzet' }; return { row: -1, hu: s.extra >= 0 ? xd[s.extra].label : 'az egész egység' }; });
  DIST.set(key, o); return o;
}
/** Az egykamarás törvényhozások (a kamarájuk a modellben `U`). */
const unicameral = (st: number): boolean => D.slOfSt(st).length === 0 && D.stateChamberRow(st, 'L') < 0;
const POST_HU = new Map<string, string>();
const postHu = (code: string): string => { if (!POST_HU.size) for (const p of D.fedCabPosts()) POST_HU.set(p.code, p.hu); return POST_HU.get(code) ?? 'kormánytag'; };
/** A tisztség magyar megnevezése a naplóhoz és a kártyákhoz (pl. „Texas kormányzója”, „képviselő, Ohio 9. körzete”, „seriff, Cook megye”). */
export function titleOf(us: UsState, of: OfficeKey): string {
  if (of === 'B:cong') return 'az Egyesült Államok Kongresszusa'; if (isBody(of)) return `${stateName(stOf(of.slice(6)))} törvényhozása`;
  let r; try { r = parseOffice(of); } catch { return 'ismeretlen tisztség'; }
  const S = r.st >= 0 ? stateName(r.st) : '';
  switch (r.k) {
    case 'P': return 'az Egyesült Államok elnöke'; case 'VP': return 'az Egyesült Államok alelnöke';
    case 'C': return postHu(r.code ?? '');
    case 'J': return us.fed.sc.j[r.i]?.cj || r.i === 0 ? 'a Legfelsőbb Bíróság elnöke (főbíró)' : `a Legfelsőbb Bíróság bírája (${r.i + 1}. hely)`;
    case 'H': return (us.st[r.st]?.hs ?? 0) === 1 && r.i === 1 ? `képviselő, ${S}` : `képviselő, ${S} ${r.i}. körzete`;
    case 'D': return `${USPS[r.st] === 'PR' ? 'állandó képviselő' : 'küldött'} a Képviselőházban, ${S}`;
    case 'S': return `szenátor, ${S} (${r.i}. osztály)`;
    case 'G': return r.st === DC ? `${S} polgármestere` : `${S} kormányzója`;
    case 'LG': return `${S} kormányzóhelyettese`; case 'AG': return `${S} főügyésze`; case 'SS': return `${S} államtitkára`; case 'TR': return `${S} kincstárnoka`; case 'AU': return `${S} számvevője`; case 'SP': return `${S} oktatási vezetője`;
    case 'SU': case 'SL': { const d = seatDistricts(r.st, r.k === 'SU' ? 'U' : 'L')[r.i], n = r.st === DC ? 'városi tanácstag' : unicameral(r.st) ? 'törvényhozó' : r.k === 'SU' ? 'tagállami szenátor' : 'tagállami képviselő'; return `${n}, ${S}${d ? ` (${d.hu})` : ''}`; }
    case 'CE': return `megyei vezető, ${countyName(r.i)}${inSt(PE.stOfOffice(of))}`; case 'SH': return `seriff, ${countyName(r.i)}${inSt(PE.stOfOffice(of))}`; case 'DA': return `ügyész, ${countyName(r.i)}${inSt(PE.stOfOffice(of))}`;
    case 'CB': return `megyei testületi tag, ${countyName(r.i)}${inSt(PE.stOfOffice(of))}, ${r.seat! + 1}. hely`;
    case 'M': return `${placeName(r.i)} polgármestere${inSt(PE.stOfOffice(of))}`;
    case 'CC': return `városi tanácstag, ${placeName(r.i)}${inSt(PE.stOfOffice(of))}, ${r.seat! + 1}. hely`;
    case 'SB': return `iskolaszéki tag, ${schoolName(r.i)}${inSt(PE.stOfOffice(of))}, ${r.seat! + 1}. hely`;
  }
}
/** A tisztségfajták megnevezése a szűrőkhöz. */
export const OFFICE_KIND_HU: Readonly<Record<OfficeKind, string>> = {
  P: 'elnök', VP: 'alelnök', C: 'kormánytag', J: 'legfelsőbb bírósági bíró', H: 'képviselő', D: 'küldött', S: 'szenátor', G: 'kormányzó', LG: 'kormányzóhelyettes', AG: 'főügyész', SS: 'államtitkár', TR: 'kincstárnok', AU: 'számvevő', SP: 'oktatási vezető',
  SU: 'tagállami felsőházi tag', SL: 'tagállami alsóházi tag', CE: 'megyei vezető', SH: 'seriff', DA: 'ügyész', CB: 'megyei testületi tag', M: 'polgármester', CC: 'városi tanácstag', SB: 'iskolaszéki tag',
};
/** Az adatcsomag tisztségbetűi → a motor tisztségfajtái. */
const PACK_KIND: Readonly<Record<string, OfficeKind>> = { P: 'P', VP: 'VP', H: 'H', D: 'D', S: 'S', C: 'C', J: 'J', G: 'G', LO: 'LG', AO: 'AG', SO: 'SS', TO: 'TR', UO: 'AU', EO: 'SP', U: 'SU', L: 'SL', M: 'M', CX: 'CE' };
export const LEVEL_HU: Readonly<Record<UsLevel, string>> = { F: 'szövetségi', S: 'tagállami', L: 'helyi' };

// ================================================================ területi egységek
/** Területi szint: ország, tagállam, megye, kongresszusi körzet, tagállami felső- és alsóházi körzet, település, iskolakörzet. */
export type Lv = 'us' | 'st' | 'cty' | 'cd' | 'su' | 'sl' | 'pl' | 'sd';
export const LV_HU: Readonly<Record<Lv, string>> = { us: 'ország', st: 'tagállam vagy terület', cty: 'megye', cd: 'kongresszusi körzet', su: 'tagállami felsőházi körzet', sl: 'tagállami alsóházi körzet', pl: 'település', sd: 'iskolakörzet' };
/**
 * Területi egység. `key`: a választói modell egységkulcsa (voters.ts: `us`, `st:<n>`, `cty:<n>`, `cd:<ÁL>-<d>`, `su:<ÁL>-<hely>`, `sl:<ÁL>-<hely>`, `pl:<n>`, `sd:<n>`); `i`: a sora a szint rétegében
 * (`su`, `sl`: a körzetsorrend sora; `cd`: a tagállamonként egymás után álló körzetek sora a beosztásban), `st`: tagállam (−1 az országnál).
 */
export interface UnitRef { key: string; lv: Lv; i: number; st: number; n: string }
/** A kongresszusi körzetek első sora tagállamonként egy beosztásban. */
function cdOff(plan: UsPlan): number[] { const o = [0]; for (let s = 0; s < 56; s++) o.push(o[s] + (plan.n[s] ?? 0)); return o; }
/** A törvényhozási körzet első helye (a választói modell a törvényhozási körzetet egy hely kulcsával azonosítja). */
const FIRST: Partial<Record<'su' | 'sl', Int32Array>> = {};
function firstSeat(lv: 'su' | 'sl', row: number): number { let f = FIRST[lv]; if (!f) { f = FIRST[lv] = new Int32Array(D.districtCols(lv).n).fill(-1); for (let s = 0; s < 56; s++) seatDistricts(s, lv === 'su' ? 'U' : 'L').forEach((d, i) => { if (d.row >= 0 && f![d.row] < 0) f![d.row] = i; }); } return f[row] ?? -1; }
/** Egy réteg sorának egységkulcsa ('' = nincs ilyen sor). A kongresszusi körzet sora a jelöltállításnál ma érvényes beosztásra vonatkozik (`layer(...).plan`). */
export function unitKey(w: World, lv: Lv, i: number): string {
  if (lv === 'us') return 'us'; if (lv === 'cd') { const o = cdOff(planAt(usOf(w), w.day)); let s = 0; while (s < 56 && o[s + 1] <= i) s++; return s < 56 && i >= 0 ? `cd:${USPS[s]}-${i - o[s] + 1}` : ''; }
  if (lv === 'su' || lv === 'sl') { const st = D.districtCols(lv).st[i], k = st === undefined ? -1 : firstSeat(lv, i); return k < 0 ? '' : `${lv}:${USPS[st]}-${k}`; }
  return `${lv}:${i}`;
}
/** Az egységkulcs felbontása; `null`, ha nincs ilyen egység. */
export function unitRef(w: World, key: string): UnitRef | null {
  if (key === 'us') return { key, lv: 'us', i: 0, st: -1, n: 'Egyesült Államok' };
  const m = /^(st|cty|pl|sd):(\d+)$/.exec(key);
  if (m) {
    const lv = m[1] as Lv, i = Number(m[2]);
    switch (lv) {
      case 'st': return i < 56 ? { key, lv, i, st: i, n: stateName(i) } : null;
      case 'cty': return i < D.countyCols().short.length ? { key, lv, i, st: D.countyCols().st[i], n: countyName(i) } : null;
      case 'pl': return i < D.placeCount() ? { key, lv, i, st: D.placeCol('st')[i], n: placeName(i) } : null;
      default: return i < D.schoolCount() ? { key, lv, i, st: D.schoolCol('st')[i], n: schoolName(i) } : null;
    }
  }
  const q = /^(cd|su|sl):([A-Z]{2})-(\d+)$/.exec(key), st = q ? stOf(q[2]) : -1; if (!q || st < 0) return null; const lv = q[1] as 'cd' | 'su' | 'sl', n = Number(q[3]);
  if (lv === 'cd') { const p = planAt(usOf(w), w.day), k = p.n[st] ?? 0; return n >= 1 && n <= k ? { key, lv, i: cdOff(p)[st] + n - 1, st, n: k === 1 ? `${stateName(st)} egyetlen körzete` : `${stateName(st)} ${n}. körzete` } : null; }
  const d = seatDistricts(st, lv === 'su' ? 'U' : 'L')[n]; return d ? { key, lv, i: d.row, st, n: `${stateName(st)}, ${lv === 'su' ? 'felsőházi' : 'alsóházi'} ${d.hu}` } : null;
}
/** Az egységek, amelyekhez egy térképi lap vagy szigetdarab tartozik (kijelöléshez: `pieceAt` → egységkulcsok); a kongresszusi körzet a ma érvényes beosztás szerint. */
export function unitsAt(w: World, piece: number): Partial<Record<Lv, string>> {
  const o: Partial<Record<Lv, string>> = {}; if (!(piece >= 0 && piece < D.pieceCount())) return o; const st = D.pieceUnits('st')[piece], cty = D.pieceUnits('cty')[piece];
  o.us = 'us'; o.st = 'st:' + st; o.cty = 'cty:' + cty;
  for (const lv of ['su', 'sl'] as const) { const u = D.pieceUnits(lv === 'su' ? 'sldu' : 'sldl')[piece]; if (u !== D.NONE) { const k = unitKey(w, lv, u); if (k) o[lv] = k; } }
  const us = usOf(w), p = planAt(us, w.day), n = p.n[st] ?? 0; if (n > 0) { const f = D.facesOf('st', st), i = f.indexOf(piece), d = n === 1 ? 1 : i >= 0 ? faceMap(us, p, st).d1[i] ?? 0 : 0; if (d >= 1) o.cd = `cd:${USPS[st]}-${d}`; }
  return o;
}

/** Melyik kongresszusi beosztás: `cur` az ülésező Kongresszusé, `nx` az elfogadott, a következő Kongresszustól hatályos (ha nincs ilyen, a mostani), `run` amelyen a ma megnyíló jelöltállítás zajlik. */
export type PlanSel = 'cur' | 'nx' | 'run';
const planBy = (w: World, us: UsState, s: PlanSel): UsPlan => (s === 'cur' ? us.geo.cd : s === 'nx' ? us.geo.nx?.cd ?? us.geo.cd : planAt(us, w.day));
/** Egy tagállam kongresszusi körzeteinek térképi alakja: körzetenként (index: szám − 1) a hozzá tartozó lapok; a két körzet között megosztott lap a nagyobb részé (`split`: ezek a lapok és a kisebb rész aránya). */
export interface DistrictShapes { n: number; pieces: Int32Array[]; split: { face: number; to: number; share: number }[]; b: VBasis }
const SHAPES = new WeakMap<FaceMap, DistrictShapes>();
export function districtShapes(w: World, st: number, sel: PlanSel = 'cur'): DistrictShapes {
  const us = usOf(w), p = planBy(w, us, sel), m = faceMap(us, p, st), hit = SHAPES.get(m); if (hit && m.d1.length) return hit;
  const f = D.facesOf('st', st), n = m.d1.length ? p.n[st] ?? 0 : 0, L: number[][] = Array.from({ length: n }, () => []), split: DistrictShapes['split'] = [];
  for (let i = 0; i < m.d1.length; i++) { let a = m.d1[i]; if (m.d2[i] > 0) { if (m.f2[i] > 0.5) { split.push({ face: f[i], to: a, share: 1 - m.f2[i] }); a = m.d2[i]; } else split.push({ face: f[i], to: m.d2[i], share: m.f2[i] }); } L[a - 1]?.push(f[i]); }
  const out: DistrictShapes = { n, pieces: L.map((x) => Int32Array.from(x)), split, b: p.base === 1 ? 'doc' : p.base === 0 ? 'sim' : 'none' }; if (m.d1.length) SHAPES.set(m, out); return out;
}
/** Egy egység határgyűrűi (ívazonosítók, `ringPoints` bontja pontokra). Kongresszusi körzetnél a megadott beosztásból; településnek, iskolakörzetnek és az országnak nincs alakzata (üres lista). Beosztásonként megmarad. */
const RINGS = new WeakMap<DistrictShapes, number[][][]>();
export function unitRings(w: World, key: string, sel: PlanSel = 'run'): number[][] {
  const q = /^cd:([A-Z]{2})-(\d+)$/.exec(key);
  if (q) { const st = stOf(q[1]), d = Number(q[2]); if (st < 0) return []; const s = districtShapes(w, st, sel); if (!s.pieces[d - 1]) return []; let r = RINGS.get(s); if (!r) RINGS.set(s, (r = [])); return (r[d - 1] ??= D.outline(s.pieces[d - 1])); }
  const u = unitRef(w, key); if (!u || u.i < 0) return []; const g = ({ st: 'st', cty: 'cty', su: 'sldu', sl: 'sldl' } as Partial<Record<Lv, D.GeoLayer>>)[u.lv]; return g ? D.unitOutline(g, u.i) : [];
}

// ================================================================ tisztségek
/** Egy betöltött vagy betöltetlen tisztség egy sorban. `hb` a betöltő, `pb` a hely pártjának eredete; `cu`: áramlat neve (csak kitalált betöltőnél); `yr`: a `since` napból csak az év ismert; `origin`: honnan érkezett (szimulált betöltőnél). */
export interface OfficeBrief { of: OfficeKey; k: OfficeKind; lv: UsLevel; st: number; title: string; h: PersonRef; hb: HolderBasis; p: PartyTag; pb: VBasis; cu?: string; since?: number; yr?: 1; act?: 1; vac?: number; origin?: string; fresh?: 1 }
const PACKED: ReadonlySet<string> = new Set(['TR', 'AU', 'SP', 'SU', 'SL', 'CE', 'SH', 'DA', 'CB', 'CC', 'SB']);
const packed = (k: OfficeKind, i: number): boolean => PACKED.has(k) || (k === 'M' && i >= D.placeTierCount(1));
/** Az utolsó nap, amelyen a kezdőnap előtt eldőlt változás hatályba lép (az adatcsomag függő sorai szerint). */
let PEND_END: { d0: number; d: number } | null = null;
function pendEnd(us: UsState): number { if (PEND_END?.d0 !== us.d0) { let d = us.d0; for (const p of D.pendingTransitions(us.d0)) if (p.act !== 'event' || p.kind === 'congress') d = Math.max(d, p.day); PEND_END = { d0: us.d0, d }; } return PEND_END.d; }
/** A valós személy egy állomásának eredete: a függő dokumentált változások időszakában történt hivatalba lépés és a vele járó megbízatásvég vetítés, minden más szimulált. */
const stationBasis = (us: UsState, s: UsStation): HolderBasis => ((s[1] === 'E' || s[1] === 'T') && s[0] <= pendEnd(us) ? 'pend' : 'sim');
/** A valós, már nem a kezdőnapi megbízatását töltő betöltő: a kezdőnap előtt eldőlt változással lépett be, vagy a szimulációban szerzett újabb ciklust, illetve utódlással jutott a tisztségbe. */
function realBasis(us: UsState, pid: Pid, of: OfficeKey): HolderBasis { let b: HolderBasis = 'sim'; for (const s of SE.stations(us, pid)) if (s[2] === of && 'ERS'.includes(s[1])) b = stationBasis(us, s); return b; }
const holderBasis = (us: UsState, h: SE.Holder): HolderBasis => (!h.h || h.h === UNKNOWN ? 'none' : h.doc ? 'doc' : PE.isReal(h.h) ? realBasis(us, h.h, h.of) : 'sim');
/** Egy áramlat állandó sorszáma a pártján belül (a tárolt sorrend: új áramlat mindig a lista végére kerül, a megszűnt a helyén marad); −1: nincs ilyen. A felület ehhez köti az áramlat színlépcsőjét, hogy minden szinten és napon ugyanaz legyen. */
export const currentIndex = (us: UsState, p: PartyId | '', cu: string): number => us.par.find((x) => x.id === p)?.cur.findIndex((c) => c.id === cu) ?? -1;
/** Az áramlat neve, vagy `undefined`. */
const curName = (us: UsState, p: PartyId | '', cu: string | undefined): string | undefined => (cu && cu !== '.' && p ? PA.currentNow(us, p, cu)?.n ?? PA.current(us, p, cu)?.n : undefined);
/** A korábbi pálya felirata: ahol a törvényhozás egykamarás, ott alsóházi (a fővárosban felsőházi) múlt nem létezhet, ezért a motor ilyen jele semleges szöveget kap. */
const originHu = (st: number, g: string): string => (st >= 0 && unicameral(st) && (g === 'l' || (g === 'u' && st === DC)) ? 'korábban más választott tisztséget töltött be' : ORIGIN_HU[g]);
const chamberSeat = (us: UsState, st: number, k: 'SU' | 'SL'): UsChamber | undefined => SE.chamber(us, st, k === 'SU' ? 'U' : 'L');
/** Egy tisztség rövid sora; `null`, ha a tisztség nem létezik. */
export function officeBrief(us: UsState, of: OfficeKey): OfficeBrief | null {
  const h = SE.holder(us, of); if (!h) return null; const r = parseOffice(h.of), real = PE.isReal(h.h), pk = packed(r.k, r.i), hb = holderBasis(us, h);
  const o: OfficeBrief = { of: h.of, k: r.k, lv: levelOf(h.of), st: PE.stOfOffice(h.of), title: titleOf(us, h.of), h: personRef(us, h.h), hb, p: partyTag(us, h.p), pb: 'none' };
  // a hely pártja: betöltött helyen a betöltőével azonos eredetű; névvel nem dokumentált betöltőnél a kamarák becsült, az összesítésekhez igazított pártja
  o.pb = h.p === UNKNOWN ? 'none' : !h.h ? (h.p ? 'est' : 'none') : h.h === UNKNOWN ? 'est' : hb === 'doc' || hb === 'pend' ? 'doc' : 'sim';
  if (r.k === 'C' && real) { o.p = partyTag(us, PE.partyOf(us, h.h)); o.pb = o.p.id === UNKNOWN ? 'none' : 'doc'; }
  if (h.since && !(h.doc && h.since === us.d0)) { o.since = h.since; if (pk) o.yr = 1; } if (h.act) o.act = 1; if (!h.h) o.vac = h.vac ?? h.since;
  if (h.h && !real && h.h !== UNKNOWN) {
    const s = PE.isLatent(h.h) ? undefined : PE.person(us, h.h); let cu = s?.cu; if (!cu && (r.k === 'SU' || r.k === 'SL')) cu = chamberSeat(us, r.st, r.k)?.c[r.i];
    const c = curName(us, h.p, cu); if (c) o.cu = c;
    const g = r.k === 'SU' || r.k === 'SL' ? chamberSeat(us, r.st, r.k)?.o[r.i] : r.k === 'CC' ? us.loc.city[r.i]?.cs.o[r.seat!] : r.k === 'CB' ? us.cty.bs[r.i]?.o[r.seat!] : r.k === 'SB' ? us.loc.sb.o[SE.schoolOffset(r.i) + r.seat!] : r.k === 'CE' ? us.cty.o.ex[r.i] : r.k === 'SH' ? us.cty.o.sh[r.i] : r.k === 'DA' ? us.cty.o.da[r.i] : undefined;
    if (g && g !== '?') o.origin = originHu(PE.stOfOffice(h.of), g);
  }
  return o;
}
/** Az egyes választási szabályok eredete a `RaceRules` mezői szerint (a mezőt meghatározó szabálycellák legbizonytalanabbika). */
export type RuleBases = Record<keyof RaceRules, VBasis>;
/** Egy szabálycella értéke az eredetével. */
const cellVal = (w: World, v: number, scope: number, key: string): Val => { const b = cellBasis(w, scope, key), i = ruleInfo(w, scope, key as StKey & FedKey); return val(v, b, b === 'sim' ? undefined : { g: i.grade, ...(i.sid ? { src: [i.sid] } : {}) }); };
const NO_TERM = 'Kinevezéssel betöltött tisztség: nincs rögzített ciklusa.', NO_LIMIT = 'Ehhez a tisztséghez a modell nem tart nyilván cikluskorlátot.', FOUR = 'A helyi tisztségek négyéves megbízatása modellfeltevés.';
/** A megbízatás hossza években (0: határozatlan idejű) az eredetével. */
function termVal(w: World, of: OfficeKey): Val {
  const r = parseOffice(of), v = termYears(w, of), st = r.st >= 0 ? r.st : PE.stOfOffice(of);
  switch (r.k) {
    case 'P': case 'VP': return cellVal(w, v, -1, 'pres.term'); case 'H': return cellVal(w, v, -1, 'house.term'); case 'S': return cellVal(w, v, -1, 'senate.term'); case 'J': return cellVal(w, v, -1, 'sc.term'); case 'C': return val<number>(null, 'none', { note: NO_TERM });
    case 'D': return stRule(w, st, 'status.cong') === 'r' ? cellVal(w, v, st, 'status.cong') : cellVal(w, v, -1, 'house.term'); case 'SU': return cellVal(w, v, st, 'leg.u.term'); case 'SL': return cellVal(w, v, st, 'leg.l.term'); case 'SH': return cellVal(w, v, st, 'sheriff.term'); case 'DA': return cellVal(w, v, st, 'da.term');
    case 'CE': case 'CB': case 'M': case 'CC': case 'SB': return val(v, 'asm', { note: FOUR }); default: return v > 0 ? cellVal(w, v, st, 'gov.term') : val<number>(null, 'none', { note: NO_TERM });
  }
}
/** A cikluskorlát (0: nincs) az eredetével. */
function limitVal(w: World, of: OfficeKey): Val {
  if (officeKind(w, of) !== 'el') return val<number>(null, 'none', { note: NO_TERM }); const r = parseOffice(of), v = termLimit(w, of);
  switch (r.k) { case 'P': return cellVal(w, v, -1, 'pres.limit'); case 'H': return cellVal(w, v, -1, 'cong.limit.h'); case 'S': return cellVal(w, v, -1, 'cong.limit.s'); case 'G': return cellVal(w, v, r.st, 'gov.limit'); case 'SU': return cellVal(w, v, r.st, 'leg.limit.u'); case 'SL': return cellVal(w, v, r.st, 'leg.limit.l'); default: return val(v, 'asm', { note: NO_LIMIT }); }
}
/** Számolható-e egy valós személy szolgált ciklusa: csak akkor, ha az ilyen tisztségének van dokumentált kezdőnapja, vagy a szimulációban lépett be. Ismeretlen kezdetnél a motor alapértékéből számolt ciklusszám nem tény, ezért nem jelenik meg. */
/** A valós személy korábbi, a mostani megszakítás nélküli szolgálatától különálló, dokumentált megbízatásai ugyanebben a tisztségben, ciklusokban számolva (a motor csak a megszakítás nélküli ciklusokat számolja).
 *  0: nincs ilyen; −1: van, de a kezdete vagy a vége nem dokumentált, ezért a ciklusok sorszáma nem mondható meg. Az egyezés a tisztség fajtájára és a tagállamra szól, polgármesternél és megyei vezetőnél a településre, megyére is. */
const earlierTerms = (w: World, pid: Pid, of: OfficeKey, k: OfficeKind): number => {
  /* a képviselőházi helyek és a küldöttek száma az adatcsomag dokumentált összes ciklusa (start.ts), ott nincs mit hozzáadni */
  if (k === 'H' || k === 'D') return 0;
  const gi = PE.giOf(pid); if (gi < 0) return 0; const r = parseOffice(of), Y = Math.max(1, termYears(w, of)) * 365.25, GAP = 45;
  const unit = (x: D.RealTerm): boolean => { const id = x.code.split(':')[1] ?? ''; return k === 'P' || k === 'VP' || k === 'S' ? true : k === 'M' ? D.placeIndexByGeoid(id) === r.i : k === 'CE' ? D.ctyIdx(id) === r.i : x.st === r.st; };
  const own = D.realTerms(gi).filter((x) => PACK_KIND[x.code.split(':')[0]] === k && unit(x));
  const dated = own.filter((x) => x.start !== null).sort((x, y) => x.start! - y.start!); let i = dated.length - 1; while (i >= 0 && dated[i].start! > w.day) i--; if (i < 0) return own.some((x) => x.start === null && x.endStatus !== 'open') ? -1 : 0;
  /* a mostani lánc eleje: visszafelé addig, amíg az előző megbízatás vége legfeljebb GAP nappal előzi meg a következő kezdetét */
  while (i > 0 && dated[i - 1].end !== null && dated[i - 1].end! >= dated[i].start! - GAP) i--;
  let n = 0; for (let j = 0; j < i; j++) { const x = dated[j]; if (x.end === null) return -1; n += Math.max(1, Math.round((x.end - x.start!) / Y)); }
  return n;
};
const termsKnown = (us: UsState, pid: Pid, k: OfficeKind): boolean => { const gi = PE.giOf(pid); if (gi < 0) return false; const T = D.realTerms(gi).filter((t) => PACK_KIND[t.code.split(':')[0]] === k); return ((T.some((t) => t.start !== null) && !T.some((t) => t.start === null && t.endStatus === 'open')) || SE.stations(us, pid).some((x) => x[1] === 'E' && kindOf(x[2]) === k)); };
/** Egy tisztség teljes sora: a rövid sor, a megbízatás és a választás rendje, a rá váró megválasztott, a folyamatban lévő verseny. */
export interface OfficeRow extends OfficeBrief {
  sel: 'el' | 'app' | 'none'; /** a megbízatás hossza években (0: határozatlan) és a cikluskorlát (0: nincs), az eredetükkel */ term: Val; limit: Val; until?: number; served?: number; nextEl?: number;
  /** a legutóbbi választás különbsége a nyertes javára és eredete */
  m?: Val;
  next?: { d: number; h: PersonRef; p: PartyTag; hb: HolderBasis }; race?: string; special?: number; rules?: RaceRules; rulesB?: RuleBases;
}
export function officeRow(w: World, of0: OfficeKey): OfficeRow | null {
  return daily(w, 'of|' + of0, (us) => {
    const b = officeBrief(us, of0); if (!b) return null; const of = b.of, sel = officeKind(w, of), e = SE.electOf(us, of), ra = RA.raceOf(us, of), o: OfficeRow = { ...b, sel, term: termVal(w, of), limit: limitVal(w, of) };
    const t = b.h.id ? SE.termEnd(w, of) : 0; if (t > 0) o.until = t; const n = SE.termsServed(w, of), ear = b.h.id && PE.isReal(b.h.id) ? earlierTerms(w, b.h.id, of, b.k) : 0; if (n > 0 && ear >= 0 && b.hb !== 'none' && !(PE.isReal(b.h.id) && !termsKnown(us, b.h.id, b.k))) o.served = n + ear;
    if (sel === 'el' && b.k !== 'VP') { const d = nextRegular(w, of, w.day); if (d > 0) o.nextEl = d; o.rules = raceRules(w, of); o.rulesB = raceRulesBasis(w, of); }
    if (b.k === 'H' || b.k === 'S' || b.k === 'D') { const r = parseOffice(of), s = b.k === 'H' ? us.fed.hou[SE.houseIdx(us, r.st, r.i)] : b.k === 'S' ? us.fed.sen[SE.senIdx(us, r.st, r.i)] : us.fed.del.find((x) => x.st === r.st); if (s?.m !== undefined && s.h) o.m = val(s.m, b.hb === 'sim' ? 'sim' : 'doc', b.hb === 'sim' ? undefined : { g: 't' }); if (s?.sp !== undefined) o.special = s.sp; }
    if (e) o.next = { d: e.d, h: personRef(us, e.h), p: partyTag(us, e.p), hb: e.h === UNKNOWN ? 'none' : e.src === 'pend' ? 'pend' : 'sim' };
    if (ra) o.race = ra.id; return o;
  });
}

// ================================================================ térképrétegek
/** Kategória a jelmagyarázatban. */
export interface LayerCat { k: string; hu: string; col?: string; n: number; /** áramlatnál a pártján belüli állandó sorszáma (`currentIndex`): a színlépcső ehhez kötött, nem a gyakorisághoz */ i?: number }
/**
 * Térképréteg. `ix`: a réteg sorai (a szint sorszámai: `unitKey(w, lv, ix[k])`), `v`: az értékek ugyanebben a sorrendben (`NaN` = nincs adat; kategóriánál a `cats` sorszáma), `bs`: soronként az eredet (`LAYER_BASES` sorszáma),
 * `m`: kategóriás rétegnél a különbség (a szűk győzelem világosabb árnyalatához), `cuts`: osztályhatárok (növekvő), `pos`, `neg`: a két pólus felirata széttartó skálánál. `b`: a réteg egészének legjellemzőbb eredete.
 */
export interface Layer {
  lv: Lv; metric: string; hu: string; unit: string; kind: 'cat' | 'div' | 'seq'; b: VBasis; label: string; ix: Int32Array; v: Float64Array; bs: Uint8Array;
  parent?: number; m?: Float64Array; /** a nulla értékű sorok külön osztályának felirata: az osztályhatárok ilyenkor csak a nullánál nagyobb értékekből készülnek */ zero?: string; cats?: LayerCat[]; cuts?: number[]; pos?: PartyTag; neg?: PartyTag; lo?: number; hi?: number; y?: number; plan?: PlanSel; note?: string; none: number;
}
export const LAYER_BASES: readonly VBasis[] = ['none', 'doc', 'est', 'asm', 'sim'];
/** A széttartó skála osztályhatárai arányban: 5, 15 és 30 pont (megjelenítési megállapodás, nem modellállandó; mérce nincs dokumentálva). */
const DIV_CUTS = [-0.3, -0.15, -0.05, 0.05, 0.15, 0.3];
/** Két választás közötti elmozdulás osztályhatárai: 1, 3 és 6 pont; az elmozdulás nagyságrendje kisebb a különbségekénél (megjelenítési megállapodás). */
const SWING_CUTS = [-0.06, -0.03, -0.01, 0.01, 0.03, 0.06];
interface Raw { v: Float64Array; bs: Uint8Array | VBasis; m?: Float64Array; cats?: Omit<LayerCat, 'n'>[]; y?: number; plan?: PlanSel; note?: string; zero?: string }
export interface LayerOpts { /** párt a `support` és a `current` réteghez */ party?: PartyId; /** választási év a `pres` réteghez */ year?: number; /** terület sorszáma a `pol`, `mood` réteghez */ dom?: number }
interface Metric { /** saját osztályhatárok a széttartó skálához */ cuts?: number[]; hu: string; unit: string; kind: Layer['kind']; lv: readonly Lv[]; run: (w: World, us: UsState, lv: Lv, ix: Int32Array, o: LayerOpts) => Raw }
const F64 = (ix: ArrayLike<number>, f: (i: number, k: number) => number): Float64Array => { const o = new Float64Array(ix.length); for (let k = 0; k < ix.length; k++) o[k] = f(ix[k], k); return o; };
const BCODE = (b: VBasis): number => LAYER_BASES.indexOf(b);
/** Pártkategóriák gyűjtője: a kulcs a párt azonosítója vagy egy jel. */
function catter(us: UsState): { cats: Omit<LayerCat, 'n'>[]; of: (id: string) => number; add: (k: string, hu: string, col?: string, ci?: number) => number } {
  const cats: Omit<LayerCat, 'n'>[] = [], at = new Map<string, number>(), add = (k: string, hu: string, col?: string, ci?: number): number => { let i = at.get(k); if (i === undefined) { at.set(k, (i = cats.length)); cats.push({ k, hu, ...(col ? { col } : {}), ...(ci !== undefined ? { i: ci } : {}) }); } return i; };
  return { cats, add, of: (id) => at.get(id) ?? (id === EMPTY || id === ABSENT ? add(id, chTag(us, id).n, '#b9bcc2') : ((t) => add(id, t.n, t.col))(partyTag(us, id))) };
}
/** A pártkód-oszlop egy jelének kategóriakulcsa; a pártonkívüli tisztség `A`, `B` jele egyetlen semleges kategória. */
const chCat = (us: UsState, ch: string): string => { if (ch === 'A' || ch === 'B') return NONPART; const x = partyAt(us, ch); return x.k === 'party' ? x.id : x.k === 'ind' ? '' : ch; };
/** A legutóbbi szimulált elnökválasztás összesítése. */
const lastPres = (us: UsState): UsCycle | undefined => { for (let i = us.el.hist.length - 1; i >= 0; i--) if (us.el.hist[i].stm) return us.el.hist[i]; return undefined; };
/** Az elnökválasztási különbség (a `top[0]` javára) tagállamonként vagy megyénként: szimulált ciklus, különben a dokumentált eredmény a megadott, illetve a 2024-es évből. A dokumentált értékek előjele a két párt mai tömbhelyéhez igazodik. */
function presMargin(us: UsState, lv: Lv, ix: Int32Array, year?: number): Raw {
  const c = year === undefined ? lastPres(us) : us.el.hist.find((x) => x.y === year && x.stm), none = new Uint8Array(ix.length);
  if (c?.stm && lv === 'st') { const a = decQ('cyc.stm', c.stm); return { v: F64(ix, (i) => a[i] ?? NaN), bs: 'sim', y: c.y }; }
  if (c && lv === 'cty') { const l = lastPres(us); if (l && l.y === c.y && us.el.cm) { const a = decQ('el.cm', us.el.cm), n = D.leanCountyCount(), s = decQ('cyc.stm', l.stm!), cs = D.countyCols().st; return { v: F64(ix, (i) => (i < n && s[cs[i]] >= -1 ? a[i] ?? NaN : NaN)), bs: 'sim', y: c.y }; /* ahol az állami eredmény hiányzik (területek), ott elnökválasztás sem volt */ } return { v: F64(ix, () => NaN), bs: none, y: c.y, note: 'Megyei eredmény csak a legutóbbi elnökválasztásról van tárolva.' }; }
  const y = c ? c.y : year ?? 2024, sg = PA.party(us, us.env.top[0]).code === 'R' || PA.party(us, us.env.top[1]).code === 'D' ? -1 : 1, bs = new Uint8Array(ix.length);
  if (lv === 'cty') { const ok = D.leanYears().includes(y), a = ok ? D.leanCountyShare(y) : null; const v = F64(ix, (i, k) => { const s = a ? D.leanCountyStatus(i, y) : 'none'; if (s === 'none') return NaN; bs[k] = BCODE(s); return sg * (2 * a![i] - 1); }); return { v, bs, y }; }
  const v = F64(ix, (i, k) => { const r = D.presYears().includes(y) ? D.presState(y, i) : undefined; if (!r) return NaN; bs[k] = 1; return (sg * (r.d - r.r)) / (r.d + r.r); }); return { v, bs, y };
}
/** A körzet képviselőinek pártja (többfős körzetben a legtöbb helyet adó párt; egyenlőségnél az első helyé). */
function districtParty(us: UsState, lv: 'su' | 'sl', ix: Int32Array): Raw {
  const C = catter(us), bs = new Uint8Array(ix.length).fill(0), st = D.districtCols(lv).st, by = new Map<number, Map<number, Map<string, [number, VBasis]>>>();
  const of = (s: number): Map<number, Map<string, [number, VBasis]>> => {
    let m = by.get(s); if (m) return m; by.set(s, (m = new Map())); const c = SE.chamber(us, s, lv === 'su' ? 'U' : 'L'), ds = seatDistricts(s, lv === 'su' ? 'U' : 'L'); if (!c) return m;
    for (let i = 0; i < c.n; i++) { const d = ds[i]?.row ?? -1; if (d < 0) continue; let q = m.get(d); if (!q) m.set(d, (q = new Map())); const k = chCat(us, c.p[i]), e = q.get(k); if (e) e[0]++; else q.set(k, [1, k === NODATA ? 'none' : c.r[i] === '?' ? 'est' : c.r[i] === '1' && yearAt(c.y, i) === 0 ? 'doc' : 'sim']); } return m;
  };
  const v = F64(ix, (i, k) => { let b = '', n = 0, z: VBasis = 'none'; for (const [p, x] of of(st[i]).get(i) ?? []) if (x[0] > n) { b = p; n = x[0]; z = x[1]; } if (!n || z === 'none') return NaN; bs[k] = BCODE(z); return C.of(b); });
  return { v, bs, cats: C.cats };
}
const partyLayer = (us: UsState, ix: Int32Array, f: (i: number) => [string, VBasis] | null): Raw => { const C = catter(us), bs = new Uint8Array(ix.length), v = F64(ix, (i, k) => { const x = f(i); if (!x || x[1] === 'none') return NaN; bs[k] = BCODE(x[1]); return C.of(x[0]); }); return { v, bs, cats: C.cats }; };
const offParty = (us: UsState, of: OfficeKey): [string, VBasis] | null => { const h = SE.holder(us, of); if (!h) return null; if (!h.h) return [EMPTY, us.at.w > us.d0 ? 'sim' : 'doc']; if (h.p === UNKNOWN) return null; const b = holderBasis(us, h); return [h.p, b === 'none' ? 'est' : b === 'sim' ? 'sim' : 'doc']; };
/** Egy megyei tisztségoszlop kategóriái. */
const colParty = (us: UsState, k: 'ex' | 'sh' | 'da', ix: Int32Array): Raw => partyLayer(us, ix, (i) => { const ch = us.cty[k][i]; if (ch === undefined || ch === NODATA) return null; const of = { ex: 'CE:', sh: 'SH:', da: 'DA:' }[k] + i; if (ch === ABSENT) return [ABSENT, 'doc']; if (ch === EMPTY) return [EMPTY, 'sim']; return [chCat(us, ch), SE.holder(us, of)?.doc ? 'doc' : yearAt(us.cty.y[k], i) ? 'sim' : 'est']; });
const popBasis = (us: UsState): Basis => after(us, 'y', layerOf('népesség (legutóbbi hivatalos becslés)'));
/** Növekedéssel számolt népesség; az oszlop egyetlen kvantálási lépésénél (2,4/4095) kisebb elmozdulás a változatlan (dokumentált) értéket jelenti. */
const grown = (p: number, g: number): number => (Math.abs(g) < 2.4 / 4095 ? p : Math.round(p * expq(g)));
/** A megye becsült népessége ma: a dokumentált 2025-ös becslés és az azóta szimulált változás; ahol nincs becslés (szigetterületek), a 2020-as népszámlálás. */
function countyPops(w: World): Float64Array { return slowly(w, 'ctypop', (us) => { const c = D.countyCols(), g = decQ('cty.pg', us.cty.pg); return c.pop25.map((p, i) => (p > 0 ? grown(p, g[i]) : c.pop20[i])); }); }
/** e^x a kis log-arányokra (csak megjelenítéshez; négy tag, |x| ≤ 1,2 mellett felezve). */
const expq = (x: number): number => { let y = x / 64, r = 1 + y * (1 + (y / 2) * (1 + (y / 3) * (1 + y / 4))); for (let i = 0; i < 6; i++) r *= r; return r; };
const ALL_LV: readonly Lv[] = ['st', 'cty', 'cd', 'su', 'sl', 'pl'];
const chamberCtl = (us: UsState, st: number, k: 'U' | 'L'): [string, VBasis] | null => { const c = SE.chamber(us, st, k); if (!c) return null; if (c.ctl[0] === NONPART) return [NONPART, 'doc']; return [c.ctl[0] ?? '-', chamberBasis(us, st, k)]; };
/** A kamara pártösszetételének eredete: a kezdőnapi dokumentált összesítés, amíg minden hely a kezdőnapi állapotot mutatja. */
function chamberBasis(us: UsState, st: number, k: 'U' | 'L'): VBasis { const c = SE.chamber(us, st, k); if (!c) return 'none'; if (c.p.length && c.p === NODATA.repeat(c.n)) return 'none'; return /^A*$/.test(c.y) && !c.r.includes('0') ? 'doc' : 'sim'; }
const stVal = (f: (us: UsState, st: number) => number, b: (us: UsState, st: number) => VBasis): Metric['run'] => (_w, us, _lv, ix) => { const bs = new Uint8Array(ix.length), v = F64(ix, (i, k) => { bs[k] = BCODE(b(us, i)); return bs[k] ? f(us, i) : NaN; }); return { v, bs }; };
const isSt = (us: UsState, st: number): boolean => us.st[st].k === 'state';

/** A térkép mutatói: megnevezés, mértékegység, skála és a szintek, amelyeken elérhetők. */
const METRICS: Record<string, Metric> = {
  lean: { hu: 'pártállás: a két nagy tömb várható különbsége', unit: 'különbség', kind: 'div', lv: ALL_LV, run: (w, us, lv, ix) => {
    if (lv === 'pl') { const n = D.placeProfiledCount(); return { v: F64(ix, (i) => (i < n || i < us.loc.city.length ? VO.lean(w, 'pl:' + i) : NaN)), bs: leanBasis(us), note: 'A 25 000 főnél kisebb településekre nincs becslés.' }; }
    const a = slowly(w, 'lean|' + lv, () => VO.leanLayer(w, lv as 'st')); return { v: F64(ix, (i) => a[i]), bs: leanBasis(us), ...(lv === 'cd' ? { plan: 'run' as const } : {}), ...(lv === 'st' || lv === 'cty' ? {} : { note: DISTRICT_NOTE }) }; } },
  winner: { hu: 'a legutóbbi győztes pártja', unit: '', kind: 'cat', lv: ALL_LV, run: (w, us, lv, ix) => {
    if (lv === 'su' || lv === 'sl') return districtParty(us, lv, ix); if (lv === 'pl') return { ...partyLayer(us, ix, (i) => offParty(us, 'M:' + i)), note: 'Településeknél a polgármester pártja; a legtöbb településen a tisztség jogilag pártonkívüli.' };
    if (lv === 'cd') { const H = us.fed.hou, m = F64(ix, (i) => H[i]?.m ?? NaN); return { ...partyLayer(us, ix, (i) => (H[i] ? offParty(us, OF.house(H[i].st, H[i].d)) : null)), m, plan: 'cur', note: 'Kongresszusi körzetnél a képviselői hely pártja, az ülésező Kongresszus beosztásában. A különbség a hely legutóbbi választásáé: új beosztás elfogadása után azt már az új körzethatárok között tartották (így volt ez 2026-ban is).' }; }
    const r = presMargin(us, lv, ix), C = catter(us), ec = lv === 'st' && us.el.ec && us.el.ec.y === r.y ? us.el.ec.stv : null; return { v: F64(ix, (i, k) => (r.v[k] === r.v[k] ? C.of(ec?.[i]?.[0] || us.env.top[r.v[k] >= 0 ? 0 : 1]) : NaN)), bs: r.bs, m: F64(ix, (_i, k) => Math.abs(r.v[k])), cats: C.cats, y: r.y, note: 'Tagállamnál és megyénél a legutóbbi elnökválasztás győztese. A területek lakói nem szavaznak az elnökválasztáson, ott nincs adat.' }; } },
  pres: { hu: 'elnökválasztási különbség a két nagy párt között', unit: 'különbség', kind: 'div', lv: ['st', 'cty'], run: (_w, us, lv, ix, o) => presMargin(us, lv, ix, o.year) },
  swing: { cuts: SWING_CUTS, hu: 'elmozdulás az előző elnökválasztáshoz képest', unit: 'különbség', kind: 'div', lv: ['st'], run: (_w, us, lv, ix) => { const ys = [...D.presYears().filter((y) => y < yearOf(us.d0)), ...us.el.hist.filter((c) => c.stm).map((c) => c.y)], a = ys[ys.length - 1], b = ys[ys.length - 2], A = presMargin(us, lv, ix, a), B = presMargin(us, lv, ix, b); return { v: F64(ix, (_i, k) => A.v[k] - B.v[k]), bs: A.bs, y: a }; } },
  support: { hu: 'egy párt várható támogatottsága (névtelen jelöltekkel)', unit: 'arány', kind: 'seq', lv: ALL_LV, run: (w, us, lv, ix, o) => {
    const p = o.party ?? us.env.top[0], t = us.env.top.indexOf(p), pl = lv === 'cd' ? { plan: 'run' as const } : {}, n = D.placeProfiledCount();
    if (t >= 0) { const a = lv === 'pl' ? null : slowly(w, 'lean|' + lv, () => VO.leanLayer(w, lv as 'st')); return { v: F64(ix, (i) => { const x = a ? a[i] : i < n ? VO.lean(w, 'pl:' + i) : NaN; return (1 + (t ? -x : x)) / 2; }), bs: leanBasis(us), ...pl, note: 'A két nagy párt együttes szavazatából várható arány; a többi párttal együtt számolt megoszlás az egység lapján áll.' }; }
    const P = us.par.find((x) => x.id === p && x.end === undefined), ids = P ? PA.live(us).map((x) => x.id) : [], j = ids.indexOf(p); if (j < 0) return { v: F64(ix, () => NaN), bs: 'none' };
    return { v: F64(ix, (i) => { if (lv === 'pl' && i >= n) return NaN; const k = unitKey(w, lv, i); return k ? VO.baseShare(w, k, ids, 'pres')[j] : NaN; }), bs: leanBasis(us), ...pl, note: 'Az összes párt közötti várható arány.', zero: 'nincs támogatottsága (itt nem indul)' }; } },
  current: { hu: 'a párt választói között legerősebb áramlat', unit: '', kind: 'cat', lv: ALL_LV, run: (w, us, lv, ix, o) => {
    const C = catter(us), L = o.party ? null : slowly(w, 'lean|' + (lv === 'pl' ? 'cty' : lv), () => VO.leanLayer(w, (lv === 'pl' ? 'cty' : lv) as 'st')), pc = D.placeCol('cty');
    return { v: F64(ix, (i) => { const id = o.party ?? us.env.top[L![lv === 'pl' ? pc[i] : i] >= 0 ? 0 : 1], k = unitKey(w, lv, i), p = PA.party(us, id); if (!k || !p.cur.length) return NaN; if (p.only !== undefined && unitRef(w, k)?.st !== p.only) return C.add(ABSENT, `${p.s}: itt nem működik`); const m = VO.primaryMix(w, k, id); let b = 0; for (let q = 1; q < m.length; q++) if (m[q] > m[b]) b = q; return C.add(`${id}/${p.cur[b].id}`, `${p.s}: ${p.cur[b].n}`, undefined, b); }), bs: leanBasis(us), cats: C.cats, ...(lv === 'cd' ? { plan: 'run' as const } : {}), note: o.party ? 'A párt előválasztói között legnagyobb súlyú áramlat.' : 'Az egységben erősebb párt előválasztói között legnagyobb súlyú áramlat.' }; } },
  axis: { hu: 'a választók eszménypontja a bal–jobb tengelyen', unit: 'skála 0–1', kind: 'seq', lv: ['st'], run: (_w, us, _lv, ix) => ({ v: F64(ix, (i) => PA.mainAxis(VO.stateIdeal(us, i))), bs: after(us, 'm', 'asm'), note: 'Az eszménypontok a dokumentált 2024-es keresztmetszethez illesztett modellfeltevések.' }) },
  gov: { hu: 'a kormányzó pártja', unit: '', kind: 'cat', lv: ['st'], run: (_w, us, _lv, ix) => partyLayer(us, ix, (i) => offParty(us, OF.st('G', i))) },
  upper: { hu: 'a felsőház többsége', unit: '', kind: 'cat', lv: ['st'], run: (_w, us, _lv, ix) => ctlLayer(us, ix, 'U') },
  lower: { hu: 'az alsóház többsége', unit: '', kind: 'cat', lv: ['st'], run: (_w, us, _lv, ix) => ctlLayer(us, ix, 'L') },
  tri: { hu: 'egységes vagy megosztott tagállami kormányzás', unit: '', kind: 'cat', lv: ['st'], run: (_w, us, _lv, ix) => { const C = catter(us), bs = new Uint8Array(ix.length), v = F64(ix, (i, k) => { if (!isSt(us, i)) { bs[k] = BCODE('doc'); return C.add(ABSENT, 'nem tagállam: nem értelmezhető'); } const t = us.st[i].tri; bs[k] = BCODE((['U', 'L'] as const).every((q) => ['doc', 'none'].includes(chamberBasis(us, i, q))) && SE.holder(us, OF.st('G', i))?.doc ? 'doc' : 'sim'); return t ? C.of(t) : C.add('div', 'megosztott', '#8a8f98'); }); return { v, bs, cats: C.cats }; } },
  sen: { hu: 'a két szenátor pártja', unit: '', kind: 'cat', lv: ['st'], run: (_w, us, _lv, ix) => { const C = catter(us), bs = new Uint8Array(ix.length), v = F64(ix, (i, k) => { const S = us.fed.sen.filter((s) => s.st === i); if (!S.length) { bs[k] = BCODE('doc'); return C.add(ABSENT, 'nincs szenátora: nem tagállam'); } bs[k] = BCODE(S.every((s) => s.doc) ? 'doc' : 'sim'); return S.every((s) => s.h && s.p === S[0].p) ? C.of(S[0].p) : C.add('mix', 'különböző pártok vagy betöltetlen hely', '#8a8f98'); }); return { v, bs, cats: C.cats }; } },
  ex: { hu: 'a megyei vezető pártja', unit: '', kind: 'cat', lv: ['cty'], run: (_w, us, _lv, ix) => colParty(us, 'ex', ix) },
  sheriff: { hu: 'a seriff pártja', unit: '', kind: 'cat', lv: ['cty'], run: (_w, us, _lv, ix) => colParty(us, 'sh', ix) },
  da: { hu: 'az ügyész pártja', unit: '', kind: 'cat', lv: ['cty'], run: (_w, us, _lv, ix) => colParty(us, 'da', ix) },
  board: { hu: 'a megyei testület megoszlása a két tömb között', unit: 'különbség', kind: 'div', lv: ['cty'], run: (_w, us, _lv, ix) => { const a = decQ('cty.bd', us.cty.bd), bs = new Uint8Array(ix.length); return { v: F64(ix, (i, k) => { if (!(a[i] === a[i])) return NaN; bs[k] = BCODE(yearAt(us.cty.y.bd, i) ? 'sim' : 'est'); return 2 * a[i] - 1; }), bs }; } },
  turnout: { hu: 'részvétel a 2024-es elnökválasztáson', unit: 'arány', kind: 'seq', lv: ['st', 'cty'], run: (_w, _us, lv, ix) => { const t = D.leanCountyTurnout(2024); if (lv === 'cty') return { v: F64(ix, (i) => Math.min(0.98, t[i] ?? NaN)), bs: 'est', y: 2024, note: 'A dokumentált szavazatszám és a becsült szavazókorú állampolgári népesség hányadosa.' }; const tot = D.leanCountyTotal(2024), cs = D.countyCols().st, a = new Float64Array(56), b = new Float64Array(56); for (let c = 0; c < t.length; c++) if (t[c] > 0 && tot[c] > 0) { a[cs[c]] += tot[c]; b[cs[c]] += tot[c] / t[c]; } return { v: F64(ix, (i) => (b[i] > 0 ? a[i] / b[i] : NaN)), bs: 'est', y: 2024, note: 'A dokumentált szavazatszám és a becsült szavazókorú állampolgári népesség hányadosa.' }; } },
  'turnout.exp': { hu: 'várható részvétel elnökválasztáson', unit: 'arány', kind: 'seq', lv: ['st', 'cty', 'cd'], run: (w, us, lv, ix) => ({ v: F64(ix, (i) => { const k = unitKey(w, lv, i); return k ? VO.baseline(w, k, us.env.top, 'pres').to : NaN; }), bs: leanBasis(us), ...(lv === 'cd' ? { plan: 'run' as const } : {}) }) },
  pop: { hu: 'népesség', unit: 'fő', kind: 'seq', lv: ['st', 'cty', 'cd', 'su', 'sl', 'pl'], run: (w, us, lv, ix) => {
    if (lv === 'st') return { v: F64(ix, (i) => us.st[i].pop), bs: popBasis(us) }; if (lv === 'cty') { const p = countyPops(w); return { v: F64(ix, (i) => p[i]), bs: popBasis(us) }; }
    if (lv === 'pl') return { v: F64(ix, (i) => placePop(us, i)), bs: popBasis(us) }; if (lv === 'su' || lv === 'sl') { const p = D.districtCols(lv).pop20; return { v: F64(ix, (i) => p[i]), bs: 'doc', y: 2020 }; }
    const a = slowly(w, 'cdpop', () => { const pl = planAt(us, w.day), o: number[] = []; for (let s = 0; s < 56; s++) if (pl.n[s]) { const d = districtPops(us, pl, s); for (let k = 0; k < pl.n[s]; k++) o.push(Math.round(d[k] ?? NaN)); } return o; }), base = planAt(us, w.day).base; return { v: F64(ix, (i) => a[i]), bs: base === 1 ? 'doc' : base === 0 ? 'sim' : 'none', plan: 'run', ...(base === 1 ? { y: 2020 } : {}) }; } },
  growth: { hu: 'népességváltozás a 2020-as népszámlálás óta', unit: 'arány', kind: 'seq', lv: ['st', 'cty', 'pl'], run: (w, us, lv, ix) => { const p = lv === 'cty' ? countyPops(w) : null, p20 = lv === 'st' ? D.pop2020('st') : lv === 'cty' ? D.countyCols().pop20 : D.placeCol('p20'); return { v: F64(ix, (i) => (p20[i] > 0 ? (lv === 'st' ? us.st[i].pop : lv === 'cty' ? p![i] : placePop(us, i)) / p20[i] - 1 : NaN)), bs: popBasis(us) }; } },
  next: { hu: 'a következő választás éve (tagállamnál a kormányzóé, településnél a polgármesteré)', unit: '', kind: 'cat', lv: ['st', 'pl'], run: (w, us, lv, ix) => { const y = F64(ix, (i) => { const d = lv === 'st' ? nextRegular(w, OF.st('G', i), w.day) : i < us.loc.city.length ? us.loc.city[i].up : 0; return d > 0 ? yearOf(d) : NaN; }), L = [...new Set(y)].filter((q) => q === q).sort((a, b) => a - b); return { v: F64(ix, (_i, k) => (y[k] === y[k] ? L.indexOf(y[k]) : NaN)), bs: 'est', cats: L.map((q) => ({ k: String(q), hu: String(q) })), note: 'A hatályos választási rendből számolt időpont.' }; } },
  appr: { hu: 'a kormányzói hivatal megítélése', unit: 'pont', kind: 'seq', lv: ['st'], run: stVal((us, i) => us.st[i].ap, (us, i) => (us.st[i].off.G ? after(us, 'm', 'asm') : 'none')) },
  conflict: { hu: 'ütközés a szövetségi kormánnyal', unit: 'skála 0–1', kind: 'seq', lv: ['st'], run: stVal((us, i) => us.st[i].cf, (us) => after(us, 'm', 'asm')) },
  pol: { hu: 'a tagállami szakpolitika állása egy területen', unit: 'skála 0–1', kind: 'seq', lv: ['st'], run: (_w, us, _lv, ix, o) => ({ v: F64(ix, (i) => us.st[i].pol[o.dom ?? 0] ?? NaN), bs: after(us, 'm', layerOf('tagállami szakpolitikai állás')) }) },
  mood: { hu: 'a közhangulat célértéke egy területen', unit: 'skála 0–1', kind: 'seq', lv: ['st'], run: (_w, us, _lv, ix, o) => ({ v: F64(ix, (i) => us.st[i].mood[o.dom ?? 0] ?? NaN), bs: after(us, 'm', 'est') }) },
  income: { hu: 'jövedelemszint (az ország átlaga = 1)', unit: 'arány', kind: 'seq', lv: ['st'], run: stVal((us, i) => us.st[i].eco.inc, (us) => after(us, 'm', layerOf('tagállami gazdaság, jövedelem és vándorlás'))) },
  mig: { hu: 'nettó belföldi vándorlás', unit: 'ezrelék/év', kind: 'seq', lv: ['st'], run: stVal((us, i) => us.st[i].eco.mig, (us) => after(us, 'm', layerOf('tagállami gazdaság, jövedelem és vándorlás'))) },
  fiscal: { hu: 'költségvetési helyzet', unit: 'skála −1…+1', kind: 'seq', lv: ['cty'], run: (_w, us, _lv, ix) => { const a = decQ('cty.fis', us.cty.fis), bs = new Uint8Array(ix.length); return { v: F64(ix, (i, k) => { if (D.countyCols().gov[i] !== 1) return NaN; bs[k] = BCODE(LO.colBasis(us, 'cty.fis', i)); return a[i]; }), bs }; } },
  seats: { hu: 'képviselőházi helyek száma', unit: 'hely', kind: 'seq', lv: ['st'], run: (_w, us, _lv, ix) => ({ v: F64(ix, (i) => us.st[i].hs), bs: Uint8Array.from(ix, (i) => BCODE(isSt(us, i) && us.geo.cen > 2020 ? 'sim' : 'doc')), note: 'A fővárosnak és a területeknek nincs szavazati jogú képviselője (0 hely).' }) },
  skew: { hu: 'a kongresszusi térkép torzítása', unit: 'különbség', kind: 'div', lv: ['st'], run: (w, us, _lv, ix) => { const p = us.geo.cd, bs = new Uint8Array(ix.length), v = F64(ix, (i, k) => { if ((p.n[i] ?? 0) < 2 || !isSt(us, i)) return NaN; bs[k] = BCODE(leanBasis(us)); return skew(w, p, i); }); return { v, bs, plan: 'cur', note: 'A helyek várható megoszlásának eltérése a szavazataránnyal arányos megoszlástól.' }; } },
};
const placePop = (us: UsState, i: number): number => { const n1 = us.loc.city.length, g = i < n1 ? us.loc.city[i].pg : getQ('t2.pg', us.loc.t2.pg, i - n1), p = D.placeCol('p25')[i]; return grown(p, g); };
function ctlLayer(us: UsState, ix: Int32Array, k: 'U' | 'L'): Raw { const C = catter(us), bs = new Uint8Array(ix.length), v = F64(ix, (i, q) => { const x = chamberCtl(us, i, k); if (!SE.chamber(us, i, k)) { bs[q] = BCODE('doc'); return C.add(ABSENT, k === 'L' && unicameral(i) ? 'nincs alsóház (egykamarás testület)' : 'nincs ilyen kamara'); } if (!x || x[1] === 'none') return NaN; bs[q] = BCODE(x[1]); return x[0] === '-' ? C.add('div', 'nincs többség', '#8a8f98') : C.of(x[0]); }); return { v, bs, cats: C.cats }; }
/** A dokumentált társadalmi profil mutatói `x:<kulcs>` néven. */
function profileMetric(key: string): Metric | null {
  const P = D.profileKeys().find((p) => p.key === key); if (!P) return null;
  return { hu: P.hu, unit: P.unit, kind: 'seq', lv: P.place ? ALL_LV : ['st', 'cty', 'cd', 'su', 'sl'], run: (w, us, lv, ix) => {
    if (lv === 'cd') { const p = planAt(us, w.day); if (p.base !== 1 || p.y < 2026) return { v: F64(ix, () => NaN), bs: 'none', plan: 'run', note: 'Szimulált beosztásra nincs dokumentált körzeti profil.' }; }
    const a = D.profile(lv === 'pl' ? 'place' : (lv as D.ProfileKind), P.key), f = lv === 'pl' ? '' : D.profileFlags(lv === 'su' ? 'sldu' : lv === 'sl' ? 'sldl' : (lv as 'st')), bs = new Uint8Array(ix.length);
    return { v: F64(ix, (i, k) => { const s = f[i]; if (s === 'n' || !(a[i] === a[i]) || a[i] < 0) return NaN; bs[k] = s === 'e' ? 2 : 1; return a[i]; }), bs, ...(lv === 'cd' ? { plan: 'run' as const } : {}) }; } };
}
/** A választható térképi mutatók egy szinten, a felület listájához. `party`, `dom`, `year`: a mutató ezzel a beállítással szűkíthető. */
export function metrics(lv?: Lv): { k: string; hu: string; unit: string; kind: Layer['kind']; lv: readonly Lv[]; opt?: 'party' | 'dom' | 'year' }[] {
  const o = Object.keys(METRICS).map((k) => ({ k, m: METRICS[k] })); for (const p of D.profileKeys()) o.push({ k: 'x:' + p.key, m: profileMetric(p.key)! });
  return o.filter((x) => !lv || x.m.lv.includes(lv)).map(({ k, m }) => ({ k, hu: m.hu, unit: m.unit, kind: m.kind, lv: m.lv, ...(k === 'support' || k === 'current' ? { opt: 'party' as const } : k === 'pol' || k === 'mood' ? { opt: 'dom' as const } : k === 'pres' ? { opt: 'year' as const } : {}) }));
}
/** Az elnökválasztási térkép választható évei: a dokumentált évek és a szimulált ciklusok külön jelölve. */
export function presYears(us: UsState): { y: number; b: 'doc' | 'sim'; cty: boolean }[] { const l = lastPres(us)?.y; return [...D.presYears().filter((y) => y < yearOf(us.d0)).map((y) => ({ y, b: 'doc' as const, cty: D.leanYears().includes(y) })), ...us.el.hist.filter((c) => c.stm).map((c) => ({ y: c.y, b: 'sim' as const, cty: c.y === l }))]; }
const PLACES = new Map<number, Int32Array>();
/** Egy réteg sorai: az egész ország, vagy a szülő tagállam egységei. Településeknél szülő nélkül csak a nagyvárosok. */
function rowsOf(us: UsState, w: World, lv: Lv, st?: number): Int32Array {
  const run = (a: number, b: number): Int32Array => Int32Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
  switch (lv) {
    case 'st': return st === undefined ? run(0, 56) : run(st, st + 1);
    case 'cty': { const r = st === undefined ? null : D.ctyOfSt(st); return r ? Int32Array.from(r) : run(0, D.countyCols().short.length); }
    case 'cd': { const o = cdOff(planAt(us, w.day)); return st === undefined ? run(0, o[56]) : run(o[st], o[st + 1]); }
    case 'su': case 'sl': return st === undefined ? run(0, D.districtCols(lv).n) : Int32Array.from(lv === 'su' ? D.suOfSt(st) : D.slOfSt(st));
    case 'pl': { if (st === undefined) return run(0, us.loc.city.length); let p = PLACES.get(st); if (!p) { const c = D.placeCol('st'), o: number[] = []; for (let i = 0; i < c.length; i++) if (c[i] === st && !D.placeIsOverlay(i)) o.push(i); PLACES.set(st, (p = Int32Array.from(o))); } return p; }
    default: return run(0, 0);
  }
}
/** Egy térképréteg (lásd `Layer`). `parent`: a tagállam sorszáma, ha csak az egységei kellenek. Ismeretlen vagy a szinten nem elérhető mutatóra `null`. Kongresszusi körzetnél a `plan` mondja meg, melyik beosztás körzeteire vonatkozik. */
export function layer(w: World, lv: Lv, metric: string, parent?: number, o: LayerOpts = {}): Layer | null {
  const M = metric.startsWith('x:') ? profileMetric(metric.slice(2)) : Object.hasOwn(METRICS, metric) ? METRICS[metric] : null; if (!M || !M.lv.includes(lv)) return null;
  return slowly(w, `layer|${lv}|${metric}|${parent ?? ''}|${o.party ?? ''}|${o.year ?? ''}|${o.dom ?? ''}`, (us) => {
    const ix = metric === 'winner' && lv === 'cd' ? sitting(us, parent) : rowsOf(us, w, lv, parent), r = M.run(w, us, lv, ix, o), n = ix.length, bs = typeof r.bs === 'string' ? new Uint8Array(n).fill(BCODE(r.bs)) : r.bs, cnt = [0, 0, 0, 0, 0]; let none = 0;
    for (let k = 0; k < n; k++) { if (!(r.v[k] === r.v[k])) bs[k] = 0; else if (bs[k] === 0) r.v[k] = NaN; cnt[bs[k]]++; if (!bs[k]) none++; }
    let b = 1; for (let k = 2; k < 5; k++) if (cnt[k] > cnt[b]) b = k; const B = cnt[b] ? LAYER_BASES[b] : 'none';
    const out: Layer = { lv, metric, hu: M.hu, unit: M.unit, kind: M.kind, b: B, label: BASIS_LABEL[B], ix, v: r.v, bs, none }; if (parent !== undefined) out.parent = parent; if (r.m) out.m = r.m; if (r.y) out.y = r.y; if (r.plan) out.plan = r.plan; if (r.note) out.note = r.note;
    if (M.kind === 'cat') { const c = new Array<number>(r.cats!.length).fill(0); for (const x of r.v) if (x === x) c[x]++; out.cats = r.cats!.map((x, i) => ({ ...x, n: c[i] })); }
    else if (M.kind === 'div') { out.cuts = M.cuts ?? DIV_CUTS; out.pos = partyTag(us, us.env.top[0]); out.neg = partyTag(us, us.env.top[1]); }
    else { if (r.zero && r.v.some((x) => x === 0)) out.zero = r.zero; const s = Float64Array.from(r.v.filter((x) => x === x && !(out.zero && x === 0))).sort(), q: number[] = []; if (s.length) { out.lo = s[0]; out.hi = s[s.length - 1]; for (let k = 1; k < 5; k++) { const x = s[Math.floor((k * s.length) / 5)]; if (!q.length || x > q[q.length - 1]) q.push(x); } } out.cuts = q; }
    return out;
  });
}
/** Az ülésező Kongresszus helyeinek sorai (a `fed.hou` sorrendje: tagállam, azon belül körzetszám). */
const sitting = (us: UsState, st?: number): Int32Array => { const o: number[] = []; us.fed.hou.forEach((s, i) => { if (st === undefined || s.st === st) o.push(i); }); return Int32Array.from(o); };
/** Az ülésező Kongresszus egy helyének egységkulcsa a `winner` réteg sorából (a beosztás: `cur`). */
export const houseUnit = (us: UsState, i: number): string => { const s = us.fed.hou[i]; return s ? `cd:${USPS[s.st]}-${s.d}` : ''; };

// ---------------------------------------------------------------- alakzatok a térképhez
/** Egy térképréteg sorainak egységkulcsai (`ix` sorrendjében), a réteg saját beosztása szerint: a `winner` körzeti rétegében az ülésező Kongresszus helyei, máshol a `unitKey`. A réteggel együtt megmarad. */
const KEYS = new WeakMap<Layer, string[]>();
export function layerKeys(w: World, l: Layer): string[] { let k = KEYS.get(l); if (!k) { const us = usOf(w); KEYS.set(l, (k = Array.from(l.ix, (i) => (l.lv === 'cd' && l.metric === 'winner' ? houseUnit(us, i) : unitKey(w, l.lv, i))))); } return k; }
/** A térképen rajzolható szintek (a településnek pontja van: `placePoints`; az iskolakörzetnek nincs alakzata). */
export type ShapeLv = 'st' | 'cty' | 'cd' | 'su' | 'sl';
/**
 * Egy szint kirajzolható egységei az egész országban vagy egy tagállamban: `keys` az egységkulcsok, `n` a megnevezések, `short` a térképi feliratok, `st` a tagállamok, `pieces` egységenként a rajzolható darabok,
 * `at` darabonként az egység sorszáma ebben a listában (−1: nincs itt egysége). `b`: a határok eredete (`doc` hivatalos beosztás, `sim` szimulált újrarajzolás). Az egység határa: `outline(pieces[k])`.
 * Ugyanaz a tárgy jön vissza, amíg a beosztás nem változik: a felület ehhez kötheti a kész útvonalakat.
 */
export interface MapShapes { lv: ShapeLv; parent?: number; keys: string[]; n: string[]; short: string[]; st: Uint8Array; pieces: Int32Array[]; at: Int32Array; b: VBasis }
const FIXED = new Map<string, MapShapes>(), CDMAPS = new WeakMap<UsState, Map<string, { parts: DistrictShapes[]; out: MapShapes }>>();
function shapesOf(lv: ShapeLv, parent: number | undefined, L: { key: string; n: string; short: string; st: number; pc: Int32Array }[], b: VBasis): MapShapes {
  const at = new Int32Array(D.pieceCount()).fill(-1); L.forEach((x, k) => { for (const p of x.pc) at[p] = k; });
  return { lv, ...(parent === undefined ? {} : { parent }), keys: L.map((x) => x.key), n: L.map((x) => x.n), short: L.map((x) => x.short), st: Uint8Array.from(L, (x) => x.st), pieces: L.map((x) => x.pc), at, b };
}
export function mapShapes(w: World, lv: ShapeLv, parent?: number, plan: PlanSel = 'run'): MapShapes {
  const us = usOf(w), id = `${lv}|${parent ?? ''}`;
  if (lv !== 'cd') {
    let o = FIXED.get(id); if (o) return o; const g = ({ st: 'st', cty: 'cty', su: 'sldu', sl: 'sldl' } as const)[lv], lab = lv === 'su' || lv === 'sl' ? D.districtCols(lv).label : null;
    const L = [...rowsOf(us, w, lv, parent)].map((i) => { const key = unitKey(w, lv, i), u = key ? unitRef(w, key) : null; return u ? { key, n: u.n, short: lv === 'st' ? USPS[i] : lab ? lab[i].slice(3) : D.countyCols().short[i], st: u.st, pc: D.unitPieces(g, i) } : null; }).filter((x) => !!x);
    FIXED.set(id, (o = shapesOf(lv, parent, L, 'doc'))); return o;
  }
  return slowly(w, `shapes|${plan}|${parent ?? ''}`, () => {
    const sts = parent === undefined ? Array.from({ length: 56 }, (_, s) => s) : [parent], parts = sts.map((s) => districtShapes(w, s, plan)); let m = CDMAPS.get(us); if (!m) CDMAPS.set(us, (m = new Map()));
    const hit = m.get(`${plan}|${id}`); if (hit && hit.parts.every((p, i) => p === parts[i] || (!p.n && !parts[i].n))) return hit.out;
    const L = parts.flatMap((p, i) => p.pieces.map((pc, d) => ({ key: `cd:${USPS[sts[i]]}-${d + 1}`, n: p.n === 1 ? `${stateName(sts[i])} egyetlen körzete` : `${stateName(sts[i])} ${d + 1}. körzete`, short: p.n === 1 ? USPS[sts[i]] : String(d + 1), st: sts[i], pc }))), sim = parts.some((p) => p.n && p.b === 'sim');
    const out = shapesOf(lv, parent, L, sim ? 'sim' : L.length ? 'doc' : 'none'); m.set(`${plan}|${id}`, { parts, out }); return out;
  });
}
/** A település vagy az iskolakörzet fő megyéjének kulcsa a táblázatból (nem a pont helyéből); más egységnél üres. Rögzített adat. */
export function homeCounty(w: World, key: string): string { const u = unitRef(w, key); return u?.lv === 'pl' ? 'cty:' + D.placeCol('cty')[u.i] : u?.lv === 'sd' ? 'cty:' + D.schoolCol('cty')[u.i] : ''; }
/** A települések térképi pontjai a `pl` réteg soraival (az ország: a nagyvárosok; egy tagállam: minden település), népesség szerint csökkenő sorrendben. `x`, `y`: vászon-km a hivatalos belső pontból; `cty`: a táblázat szerinti fő megye. Rögzített adat. */
export interface PlacePoints { ix: Int32Array; keys: string[]; n: string[]; x: Float64Array; y: Float64Array; cty: Int32Array; pop: Float64Array }
const POINTS = new Map<number, PlacePoints>();
export function placePoints(w: World, st?: number): PlacePoints {
  let o = POINTS.get(st ?? -1); if (o) return o; const q = D.placeXY(), c = D.placeCol('cty'), p = D.placeCol('p25'), ix = rowsOf(usOf(w), w, 'pl', st).slice().sort((a, b) => p[b] - p[a] || a - b);
  POINTS.set(st ?? -1, (o = { ix, keys: Array.from(ix, (i) => 'pl:' + i), n: Array.from(ix, placeName), x: Float64Array.from(ix, (i) => q.x[i]), y: Float64Array.from(ix, (i) => q.y[i]), cty: Int32Array.from(ix, (i) => c[i]), pop: Float64Array.from(ix, (i) => p[i]) })); return o;
}

// ================================================================ egységlap
/** Egy párt súlya az egységben: várható szavazatarány, és a párt előválasztói között az áramlatok megoszlása. */
export interface UnitParty { p: PartyTag; x: Val; cur: { id: string; n: string; x: Val }[] }
export interface UnitSheet {
  u: UnitRef; lvHu: string; path: UnitRef[]; pop: Val; vap: Val; lean: Val; top: [PartyTag, PartyTag];
  /** a szerkezeti alapérték elmozdulása a kezdőnap óta (logit, a `top[0]` javára) és a várható részvétel elnökválasztáson */
  drift: Val; turnout: Val; parties: UnitParty[];
  /** a népességi csoportok támogatása pártonként: az egység várható aránya, ha a választóközönség egy szórással eltérne az adott dimenzióban */
  groups: { k: string; hu: string; x: Val[] }[]; groupParties: PartyTag[];
  /** társadalmi és gazdasági profil */
  social: Row[]; econ: Row[];
  offices: OfficeRow[];
  /** az egységhez tartozó lezárt szimulált eredmények (a legfrissebb elöl) és a dokumentált elnökválasztások [év, a `top[0]` különbsége] */
  results: ResultRow[]; history: { y: number; x: Val }[];
  /** a dokumentált kezdőállapottól vagy az alapértéktől eltérő szabályok (csak tagállamnál) */
  rules: RuleRow[]; next: NextRow[]; note?: string;
}
const ref = (w: World, key: string): UnitRef => unitRef(w, key)!;
function socialRows(us: UsState, u: UnitRef, plan: UsPlan): Row[] {
  if (u.lv === 'us' || u.i < 0) return []; const kind = u.lv === 'pl' ? 'place' : u.lv === 'sd' ? 'cty' : u.lv, row = u.lv === 'sd' ? D.schoolCol('cty')[u.i] : u.i;
  if (u.lv === 'cd' && (plan.base !== 1 || plan.y < 2026)) return D.profileKeys().map((p) => ({ k: p.key, hu: p.hu, unit: p.unit, x: val<number>(null, 'none') }));
  const PK: Record<string, string> = { nhw: 'wh', blk: 'bl', his: 'hi', asn: 'as' };
  return D.profileKeys().filter((p) => u.lv !== 'pl' || p.place).map((p) => { const v = D.profile(kind, p.key)[row]; return { k: p.key, hu: p.hu, unit: p.unit, x: dated(us, u.lv === 'pl' ? packVal(v ?? NaN, 'places', 'pl.prof.' + (PK[p.key] ?? p.key)) : packVal(v ?? NaN, 'units', ({ st: 'st', cty: 'cty', cd: 'cd', su: 'sldu', sl: 'sldl' } as Record<string, string>)[kind] + '.p', { row })) }; });
}
const NOW: readonly [D.NowKey, string, string, number, number][] = [
  ['gq', 'folyó áras GDP (évesített)', 'millió dollár', 1, 2026], ['mhi', 'a háztartások mediánjövedelme', 'dollár', 1, 2025], ['une', 'munkanélküliségi ráta (ACS)', 'arány', 0.001, 2025], ['lfp', 'munkaerő-piaci részvétel', 'arány', 0.001, 2025], ['pov', 'szegénységi ráta', 'arány', 0.001, 2025],
  ['gini', 'Gini-együttható', 'skála 0–1', 0.001, 2025], ['mhv', 'a saját tulajdonú lakások mediánértéke', 'dollár', 1, 2025], ['rent', 'a bruttó lakbér mediánja', 'dollár/hó', 1, 2025], ['unins', 'egészségbiztosítás nélküliek aránya', 'arány', 0.001, 2025], ['rpp', 'árszint (az ország = 1)', 'viszonyszám', 0.001, 2025],
  ['og', 'az olaj- és gázkitermelés aránya a GDP-ben', 'arány', 0.0001, 2025], ['fg', 'a szövetségi kormányzat aránya a GDP-ben', 'arány', 0.0001, 2025],
];
function stateEcon(us: UsState, st: number): Row[] {
  const e = us.st[st].eco, B = after(us, 'm', layerOf('tagállami gazdaság, jövedelem és vándorlás')), o: Row[] = [
    { k: 'g', hu: 'növekedési többlet az országoshoz képest', unit: 'arány/év', x: val(e.g, B) }, { k: 'u', hu: 'a munkanélküliség eltérése az országostól', unit: 'arány', x: val(e.u, B) }, { k: 'inc', hu: 'jövedelemszint (az ország átlaga = 1)', unit: 'viszonyszám', x: val(e.inc, B) }, { k: 'mig', hu: 'nettó belföldi vándorlás', unit: 'ezrelék/év', x: val(e.mig, B) }];
  for (const [k, hu, unit, m, y] of NOW) o.push({ k: 'now.' + k, hu, unit, x: packVal(D.stNow(k)[st], 'economy', 'now.' + k, { k: m, y }) });
  const sy = D.sectorYears('g'), y = sy.y0 + sy.n - 1; D.ECON_SECTORS.forEach((s, i) => o.push({ k: 'sec.' + s, hu: `a GDP megoszlása: ${D.ECON_SECTOR_HU[s]}`, unit: 'arány', x: packVal(D.gdpShare(st, i, y), 'economy', 'sec.g', { y, k: 0.001 }) })); return o;
}
function localEcon(us: UsState, u: UnitRef): Row[] {
  const o: Row[] = [];
  if (u.lv === 'cty') {
    const y = D.countyAreaYears(), gov = D.countyCols().gov[u.i] === 1; o.push({ k: 'fis', hu: 'a megye költségvetési helyzete', unit: 'skála −1…+1', x: val(gov ? getQ('cty.fis', us.cty.fis, u.i) : null, LO.colBasis(us, 'cty.fis', u.i)) }, { k: 'pol', hu: 'a megye rendeleti iránya', unit: 'skála 0–1', x: val(gov ? getQ('cty.pol', us.cty.pol, u.i) : null, LO.colBasis(us, 'cty.pol', u.i)) });
    o.push({ k: 'own', hu: 'a helyi önkormányzatok saját bevétele egy főre', unit: 'dollár', x: packVal(D.countyAreaCol('own')[u.i], 'places', 'ca.own', { row: u.i, y: y.fin }) }, { k: 'exp', hu: 'a helyi önkormányzatok kiadása egy főre', unit: 'dollár', x: packVal(D.countyAreaCol('exp')[u.i], 'places', 'ca.exp', { row: u.i, y: y.fin }) });
    for (const [k, hu] of [['mu', 'települési önkormányzatok száma'], ['tw', 'township-önkormányzatok száma'], ['sp', 'különleges célú körzetek száma'], ['si', 'önálló iskolakörzetek száma']] as const) o.push({ k, hu, unit: 'darab', x: packVal(D.countyAreaCol(k)[u.i], 'places', 'ca.' + k, { y: y.count }) });
  } else if (u.lv === 'pl') {
    for (const [k, hu] of [['rev', 'általános bevétel egy főre'], ['exp', 'közvetlen kiadás egy főre'], ['debt', 'adósság egy főre']] as const) o.push({ k, hu, unit: 'dollár', x: packVal(u.i < D.placeProfiledCount() ? D.placeFinance(k)[u.i] : NaN, 'places', 'pl.fin.' + k, { row: u.i, y: D.placeFinanceYear() }) });
    const n1 = us.loc.city.length; if (u.i >= n1) o.push({ k: 'fis', hu: 'költségvetési helyzet', unit: 'skála −1…+1', x: val(getQ('t2.fis', us.loc.t2.fis, u.i - n1), LO.colBasis(us, 't2.fis', u.i - n1)) });
  } else if (u.lv === 'sd') {
    const y = D.schoolYear(); o.push({ k: 'enr', hu: 'tanulólétszám', unit: 'fő', x: packVal(D.schoolCol('enr')[u.i], 'places', 'sd.enr', { y }) }, { k: 'rev', hu: 'bevétel tanulónként', unit: 'dollár', x: packVal(D.schoolCol('rev')[u.i], 'places', 'sd.rev', { y }) }, { k: 'cur', hu: 'folyó kiadás tanulónként', unit: 'dollár', x: packVal(D.schoolCol('cur')[u.i], 'places', 'sd.cur', { y }) },
      { k: 'fis', hu: 'költségvetési helyzet', unit: 'skála −1…+1', x: val(getQ('sb.fis', us.loc.sb.fis, u.i), LO.colBasis(us, 'sb.fis', u.i)) }, { k: 'ten', hu: 'feszültség (tanterv, költségvetés, körzethatárok)', unit: 'skála 0–1', x: val(getQ('sb.ten', us.loc.sb.ten, u.i), LO.colBasis(us, 'sb.ten', u.i)) });
  }
  return o;
}
/** Az egység saját tisztségei (a testületi helyek nélkül; azok a megfelelő lapokon állnak). */
function unitOffices(us: UsState, u: UnitRef): OfficeKey[] {
  const id = u.st >= 0 ? USPS[u.st] : '';
  switch (u.lv) {
    case 'us': return ['P', 'VP'];
    case 'st': return [...STATEWIDE.filter((k) => us.st[u.i].off[k]).map((k) => OF.st(k, u.i)), ...STATEWIDE_SO.map((k) => OF.st(k, u.i)).filter((of) => SE.exists(us, of)), ...SE.officesOf(us, 'S', u.i), ...SE.officesOf(us, 'D', u.i)];
    case 'cty': return (['CE', 'SH', 'DA'] as const).map((k) => OF.cty(k, u.i)).filter((of) => SE.exists(us, of));
    case 'cd': { const d = Number(u.key.slice(u.key.indexOf('-') + 1)); return SE.houseIdx(us, u.st, d) >= 0 ? [OF.house(u.st, d)] : []; }
    case 'su': case 'sl': { const k = u.lv === 'su' ? 'U' : 'L'; if (u.i < 0) return [`${k === 'U' ? 'SU' : 'SL'}:${id}-${u.key.slice(u.key.indexOf('-') + 1)}`]; const o: OfficeKey[] = []; seatDistricts(u.st, k).forEach((d, i) => { if (d.row === u.i) o.push(OF.leg(u.st, k, i)); }); return o; }
    case 'pl': return [OF.mayor(u.i)]; default: return [];
  }
}
/** Egy területi egység adatlapja: politikai, társadalmi és gazdasági profil, tisztségek, eredmények, következő választások. `null`: nincs ilyen egység. */
export function unitSheet(w: World, key: string): UnitSheet | null {
  return daily(w, 'unit|' + key, (us) => {
    const u = unitRef(w, key); if (!u) return null; const B = leanBasis(us), top = us.env.top, small = u.lv === 'pl' && u.i >= D.placeProfiledCount(), live = PA.live(us).filter((p) => p.only === undefined || p.only === u.st), plan = planAt(us, w.day);
    const P = VO.profile(w, key), e = VO.baseline(w, key, live.map((p) => p.id), 'pres'), q: VBasis = small ? 'none' : B;
    const path: UnitRef[] = [ref(w, 'us')]; if (u.lv !== 'us') { if (u.lv !== 'st') path.push(ref(w, 'st:' + u.st)); if (u.lv === 'pl' || u.lv === 'sd') path.push(ref(w, 'cty:' + (u.lv === 'pl' ? D.placeCol('cty') : D.schoolCol('cty'))[u.i])); path.push(u); }
    const parties: UnitParty[] = live.map((p, i) => ({ p: partyTag(us, p.id), x: val(e.s[i], q), cur: q === 'none' || p.cur.length < 2 ? [] : VO.primaryMix(w, key, p.id).map((x, j) => ({ id: p.cur[j].id, n: p.cur[j].n, x: val(x, q) })).filter((_, j) => p.cur[j].end === undefined) })).filter((x) => x.x.v === null || x.x.v > 0).sort((a, b) => (b.x.v ?? 0) - (a.x.v ?? 0));
    const gp = q === 'none' ? [] : top.map((t) => VO.groupSupport(w, key, t)), pop = u.lv === 'st' ? val(us.st[u.i].pop, popBasis(us)) : u.lv === 'us' ? val(P.pop, popBasis(us)) : u.lv === 'cty' ? val(countyPops(w)[u.i], popBasis(us)) : u.lv === 'pl' ? val(placePop(us, u.i), popBasis(us)) : u.lv === 'sd' ? val<number>(null, 'none', { note: 'Az iskolakörzet lakosságszáma nincs az adatcsomagban; a tanulólétszám a gazdasági adatok között áll.' }) : u.lv === 'cd' ? ((l) => val(l?.v[0], l ? LAYER_BASES[l.bs[0]] : 'none', l?.y ? { y: l.y, g: 'o' } : undefined))(cdPop(w, u)) : packVal(u.i >= 0 ? D.districtCols(u.lv).pop20[u.i] : NaN, 'units', u.lv === 'su' ? 'sldu.pop20' : 'sldl.pop20', { y: 2020 });
    const out: UnitSheet = {
      u, lvHu: LV_HU[u.lv], path, pop, vap: u.lv === 'sd' || (u.lv === 'pl' && placePop(us, u.i) > countyPops(w)[D.placeCol('cty')[u.i]]) ? val<number>(null, 'none', { note: 'A szavazókorú népesség csak megyei bontásban áll rendelkezésre.' }) : val(P.vap, after(us, 'y', 'est')), lean: val(P.lean, q), top: [partyTag(us, top[0]), partyTag(us, top[1])], drift: val(P.drift, q === 'none' ? 'none' : after(us, 'm', 'est')), turnout: val(e.to, q), parties,
      groups: q === 'none' ? [] : VO.GROUPS.map((g, k) => ({ k: g.k, hu: g.hu, x: gp.map((a) => val(a[k], q)) })), groupParties: q === 'none' ? [] : top.map((t) => partyTag(us, t)),
      social: socialRows(us, u, plan), econ: u.lv === 'st' ? stateEcon(us, u.i) : localEcon(us, u), offices: unitOffices(us, u).map((of) => officeRow(w, of)).filter((x): x is OfficeRow => !!x),
      results: unitResults(us, u), history: u.lv === 'st' || u.lv === 'cty' ? presYears(us).filter((y) => u.lv === 'st' || y.cty).map(({ y }) => { const r = presMargin(us, u.lv, Int32Array.of(u.i), y); return { y, x: val(r.v[0], typeof r.bs === 'string' ? r.bs : LAYER_BASES[r.bs[0]], { y }) }; }) : [],
      rules: u.lv === 'st' ? ruleList(w, u.i, { diff: true }) : [], next: nextElections(w, u.lv === 'us' ? undefined : key),
    };
    if (u.lv === 'cd' || u.lv === 'su' || u.lv === 'sl') out.note = u.lv === 'cd' && plan !== us.geo.cd ? `${DISTRICT_NOTE} A profil a következő Kongresszustól hatályos beosztásra vonatkozik, a betöltő az ülésező Kongresszus azonos számú körzetéé.` : DISTRICT_NOTE; else if (small) out.note = 'A 25 000 főnél kisebb településekre nincs pártállás-becslés.'; else if (u.lv === 'sd') out.note = 'Az iskolakörzet politikai képe a megyéjéé.'; return out;
  });
}
const cdPop = (w: World, u: UnitRef): { v: Float64Array; bs: Uint8Array; y?: number } | null => { const l = layer(w, 'cd', 'pop', u.st); if (!l) return null; const k = l.ix.indexOf(u.i); return k < 0 ? null : { v: l.v.subarray(k, k + 1), bs: l.bs.subarray(k, k + 1), ...(l.y ? { y: l.y } : {}) }; };

// ================================================================ szabályok
/** Egy szabály: megnevezés, érték felirattal, eredet. `was`: a kezdőnapi érték, ha a szimuláció megváltoztatta; `lock`: eddig a napig alkotmányba foglalt; `diff`: eltér a kezdőnapi értéktől. */
export interface RuleRow { /** a változtatás naplózott okai és forrása, amíg a bejegyzés a naplóban megvan (`ruleDiffs`) */ why?: string[]; by?: string; /** a közös döntés másik szabályának neve vagy a kiváltó esemény, ha az ok onnan való */ via?: string; k: string; hu: string; grp: string; x: Val<string>; raw: number | string; day?: number; was?: string; lock?: number; /** a zárolás szövege: alkotmányba foglalt szabály (törvénnyel nem írható felül) vagy népszavazással elfogadott törvény (két évig védett) */ lockHu?: string; diff?: 1 }
/** A szabály kezdőnapi értéke (a szimulált reformok nélkül). */
function baseRule(us: UsState, scope: number, key: string): number | string { const s = (SIM_RULES as Record<string, { def: number | string }>)[key]; if (s) return s.def; if (us.d0 >= D.AS_OF_DAY) return scope < 0 ? D.fedRuleValue(key as D.FedRuleKey) : D.stRuleValue(scope, key as D.StRuleKey); return D.ruleAt(scope, key, us.d0)!.v; }
function ruleRow(w: World, us: UsState, scope: number, key: string): RuleRow {
  const k = key as StKey & FedKey, i = ruleInfo(w, scope, k), l = ruleLabelOf(scope, k, i.v), sim = i.src === 'sim', lock = scope >= 0 ? us.st[scope].lock?.[key] : undefined, grp = Object.hasOwn(SIM_RULES, key) ? 'sim' : D.ruleKeyDef(scope, key)?.grp ?? '';
  const o: RuleRow = { k: key, hu: l.hu, grp, x: val(l.v ?? String(i.v), cellBasis(w, scope, key), sim ? undefined : { g: i.grade, ...(i.sid ? { src: [i.sid] } : {}) }), raw: i.v };
  if (i.day !== undefined) o.day = i.day; if (lock !== undefined) { o.lock = lock; o.lockHu = lock - w.day > 3653 ? 'alkotmányba foglalva: törvénnyel nem, csak új alkotmánymódosítással változtatható' : `népszavazással elfogadva: törvénnyel ${isoHu(lock)} előtt nem módosítható`; } if (sim) { o.diff = 1; o.was = ruleLabelOf(scope, k, baseRule(us, scope, key)).v ?? ''; } return o;
}
/** A szabálycsoportok felirata. */
export const RULE_GROUP_HU: Readonly<Record<string, string>> = { ...D.RULE_GROUPS, sim: 'csak a szimulációban értelmezett szabályok (modellfeltevések)' };
/** Egy hatókör szabályai (−1: szövetségi, 0…55: tagállam). `diff`: csak a szimulációban megváltozottak és az alkotmányba foglaltak. */
export function ruleList(w: World, scope: number, o: { diff?: boolean } = {}): RuleRow[] {
  return slowly(w, `rules|${scope}|${o.diff ? 1 : 0}`, (us) => { if (!(scope >= -1 && scope < 56)) return []; const lv = scope < 0 ? 'F' : 'S', sim = Object.keys(SIM_RULES).filter((k) => (SIM_RULES as Record<string, { lv: string }>)[k].lv === lv); if (o.diff) { const ru = scope < 0 ? us.evo.ru : us.st[scope].ru, lk = scope < 0 ? {} : us.st[scope].lock ?? {}; return [...new Set([...keys(ru), ...keys(lk)])].sort().map((k) => ruleRow(w, us, scope, k)); } return [...D.ruleKeyList(scope), ...sim].map((k) => ruleRow(w, us, scope, k)); });
}
/** A szabályváltozás naplóbejegyzése: azonos nap, hatókör és megnevezés. */
function ruleCause(us: UsState, scope: number, r: RuleRow): { why?: string[]; by?: string } { if (r.day === undefined) return {}; const e = us.log.e.find((x) => x.d === r.day && (scope < 0 ? x.k === 'reform' : x.k === 'st.rule' && x.u === USPS[scope]) && x.t.includes(r.hu)) , h = e ? undefined : us.evo.h.find((x) => x.d === r.day && x.k === 'rule' && (x.st ?? -1) === scope && x.t.includes(r.hu)); return e ? { why: entryText(us, e).why, by: SRC_HU[e.src] } : h ? { why: h.why, by: SRC_HU.sim } : {}; }
/** Az egyetlen döntéssel, közös bejegyzéssel változó szabálypárok (a states.ts együtt módosítja őket): a pár második tagjának oka az elsőé. */
const RULE_TWIN: Readonly<Record<string, string>> = { 'prim.type.sen': 'prim.type', 'prim.type.house': 'prim.type', 'leg.limit.u': 'leg.limit.l', 'red.cong': 'red.leg' };
/** Minden szabály, amely a szimulációban eltér a kezdőnapi értékétől, hatókörönként (szövetségi: `st` = −1), a legfrissebb elöl. */
export function ruleDiffs(w: World): (RuleRow & { st: number; stHu: string })[] {
  return slowly(w, 'rulediff', (us) => { const o: (RuleRow & { st: number; stHu: string })[] = []; for (let s = -1; s < 56; s++) for (const r of ruleList(w, s, { diff: true })) if (r.diff) o.push({ ...r, ...ruleCause(us, s, r), st: s, stHu: s < 0 ? 'szövetségi' : stateName(s) });
    for (const r of o) if (!r.why && r.day !== undefined) { const t = o.find((x) => x.st === r.st && x.day === r.day && x.k === RULE_TWIN[r.k] && x.why), e = t ? undefined : r.k === 'states' || r.k === 'ec.dc' || r.k === 'status.cong' ? us.evo.h.find((x) => x.d === r.day && x.k === 'admit' && (r.st < 0 || x.st === undefined || x.st === r.st)) : undefined; if (t) { r.why = t.why; r.by = t.by; r.via = t.hu; } else if (e) { r.why = e.why; r.by = SRC_HU.sim; r.via = e.t; } }
    return o.sort((a, b) => (b.day ?? 0) - (a.day ?? 0) || a.st - b.st || (a.k < b.k ? -1 : 1)); });
}

/**
 * Egy szabály szerkesztésének leírása: `b` igen/nem (1/0), `e` választható kódok felirattal, `n` szám (`lo`, `hi`: a megengedett tartomány, a hiányzó `hi` felső korlát nélküli; `int`: csak egész), `d` nap (hh-nn), `x` kódolt szöveg,
 * amelynek az értékét a modell nem ellenőrzi. A tartomány a szabálykönyv saját ellenőrzéséből (rules.ts: `ruleOk`) adódik, itt nincs külön táblázat; a homokozó ennél szűkebb korlátait a parancs elutasítása közli.
 */
export interface RuleEdit { t: 'b' | 'e' | 'n' | 'd' | 'x'; opts?: [string, string][]; lo?: number; hi?: number; int?: 1; unit?: string }
export function ruleEdit(scope: number, key: string): RuleEdit | null {
  const k = key as StKey & FedKey, s = Object.hasOwn(SIM_RULES, key), d = s ? undefined : D.ruleKeyDef(scope, key), ok = (v: number | string): boolean => ruleOk(scope, key, v); if (!s && !d) return null;
  if (d?.t === 'x') return { t: ok('01-15') && !ok('x') ? 'd' : 'x' };
  if (ok(0) && ok(1) && !ok(0.5) && !ok(2)) return { t: 'b', opts: [['1', 'igen'], ['0', 'nem']] };
  const codes = s ? Object.keys((SIM_RULES as Record<string, { vals?: Record<string, string> }>)[key].vals ?? {}) : [...new Set([...Object.keys(d!.dom ?? {}), ...(d!.t === 'e' ? 'abcdefghijklmnopqrstuvwxyz' : '')])];
  if (codes.length) return { t: 'e', opts: codes.filter(ok).map((c) => [c, ruleLabelOf(scope, k, c).v ?? c]) };
  const o: RuleEdit = { t: 'n', ...(d?.unit ? { unit: d.unit } : {}) }, int = !ok(0.5) && !ok(1.5) && !ok(50.5); if (int) o.int = 1;
  let lo = 0; while (lo < 2000 && !ok(lo)) lo++; o.lo = lo; if (!ok(1e6)) { let hi = lo; while (ok(hi + 1)) hi++; o.hi = hi; } return o;
}

// ================================================================ nevezés
/** A nevezés zárása előválasztás nélküli rendes, illetve időközi választásnál, napokban a szavazás előtt: a career.ts `FILE_DAYS` és `FILE_SP` állandójának tükre (ott nem nyilvános; az egyezést a tests/usa-ui-career.test.ts a `canRun` válaszával veti össze). */
const FILE_END = { gen: 45, sp: 30 } as const;
/** Egy választott tisztség következő választása és a nevezés utolsó napja a hatályos szabályok szerint; az elnöki tisztségnél, a kinevezéssel betöltött és a nem létező tisztségnél `null`. */
export function filing(w: World, of: OfficeKey): { day: number; until: number; prim: boolean } | null {
  return daily(w, 'filing|' + of, (us) => { if (kindOf(of) === 'P' || officeKind(w, of) !== 'el') return null; const r = RA.raceOf(us, of), day = r ? r.day : nextRegular(w, of, w.day); if (!(day > 0)) return null; const prim = raceRules(w, of).prim !== 'none'; return { day, prim, until: prim ? (r?.pd ?? RA.nominationDay(w, PE.stOfOffice(of), day)) - 1 : day - (r?.sp ? FILE_END.sp : FILE_END.gen) }; });
}
/** Azok a választott tisztségek, amelyek egy tagállam lakosa számára szóba jöhetnek: a szövetségi, a tagállami és a törvényhozási helyek, a lakóhely megyéjének (`cty`) helyi tisztségei. Testületeknél minden hely szerepel; hogy most indulhat-e valaki, azt a career.ts `canRun` dönti el. */
export function electiveOffices(w: World, st: number, cty = -1): OfficeKey[] {
  return daily(w, `elective|${st}|${cty}`, (us) => {
    const u = us.st[st], o: OfficeKey[] = []; if (!u) return o; const add = (of: OfficeKey): void => { if (SE.exists(us, of) && officeKind(w, of) === 'el') o.push(of); }, U = USPS[st];
    o.push('P'); for (const s of us.fed.sen) if (s.st === st) add(OF.sen(st, s.cl)); const hd = nextRegular(w, `H:${U}-1`, w.day), n = hd > 0 && u.k === 'state' ? planAt(us, hd).n[st] ?? 0 : 0; for (let d = 1; d <= n; d++) o.push(OF.house(st, d)); if (us.fed.del.some((d) => d.st === st)) add(OF.del(st));
    for (const k of [...STATEWIDE, ...STATEWIDE_SO]) add(OF.st(k, st)); for (const c of u.leg) for (let i = 0; i < c.n; i++) add(OF.leg(st, c.k, i));
    if (cty >= 0 && D.countyCols().st[cty] === st) {
      for (const k of ['CE', 'SH', 'DA'] as const) add(OF.cty(k, cty)); if (us.cty.bs[cty]) for (let i = 0; i < SE.bodySeats('CB', cty).n; i++) add(OF.board(cty, i));
      const pc = D.placeCol('cty'), sc = D.schoolCol('cty'); for (let p = 0; p < pc.length; p++) if (pc[p] === cty) { add(OF.mayor(p)); if (p < us.loc.city.length) for (let i = 0; i < SE.bodySeats('CC', p).n; i++) add(OF.council(p, i)); }
      for (let s = 0; s < D.schoolCount(); s++) if (sc[s] === cty) for (let i = 0; i < SE.bodySeats('SB', s).n; i++) add(OF.school(s, i));
    } return o;
  });
}

// ================================================================ szövetségi szint
/** Egy hely a kamara rajzához: `real`: valós tag (áramlathoz nem sorolva), `vac`: betöltetlen. */
export interface HemiSeat { of: OfficeKey; p: string; cu?: string; real?: 1; vac?: 1; h: Pid }
/** Helyek (vagy elektorok) pártonként; `b`: a szám eredete (dokumentált eredményből következő vetítésnél `est`). */
export interface SeatCount { p: PartyTag; n: number; b: VBasis }
export interface ChamberBody {
  ch: 'H' | 'S'; hu: string; n: number; vac: number; seats: HemiSeat[]; by: SeatCount[];
  /** a frakciók a hozzájuk csatlakozott független tagokkal; a szavazási csoportok a cellák szabálya szerint összevonva */
  caucus: SeatCount[]; groups: SeatCount[];
  /** áramlatok a kitalált tagok között pártonként; `real`: valós, áramlathoz nem sorolt tagok */
  cur: { p: PartyTag; cu: string; n: number }[]; real: number;
  ctl: PartyTag[]; ctlHu: string; maj: number;
  /** a medián-, illetve a vita lezárásához szükséges tag álláspontja a fő tengelyen (modellszámítás) */
  median: Val; pivot?: Val; b: HolderBasis; leaders: LeaderRow[];
}
export interface LeaderRow { k: string; hu: string; h: PersonRef; p: PartyTag; by: CG.LeadBy | 'none'; byHu: string; since?: number }
const countRows = (us: UsState, o: Readonly<Record<string, number>>, b: VBasis): SeatCount[] => keys(o).filter((k) => o[k] > 0).map((k) => ({ p: groupTag(us, k), n: o[k], b })).sort((a, b) => b.n - a.n || (a.p.id < b.p.id ? -1 : 1));
/** Névvel követett helyek összesítésének eredete: minden betöltött hely dokumentált; van köztük vetítés, de szimulált nincs; vagy szimulált is van. */
function heldBasis(us: UsState, kind: string): VBasis { let b: VBasis = 'doc'; for (const of of SE.officesOf(us, kind)) { const h = SE.holder(us, of); if (!h?.h) { if (us.at.w > us.d0) b = b === 'doc' ? 'est' : b; continue; } const x = holderBasis(us, h); if (x === 'sim') return 'sim'; if (x === 'pend') b = 'est'; } return b; }
const legBasis = (us: UsState): VBasis => (us.st.every((_, st) => (['U', 'L'] as const).every((k) => { const x = chamberBasis(us, st, k); return x === 'doc' || x === 'none'; })) ? 'doc' : 'sim');
const worst = (a: VBasis, b: VBasis): VBasis => (LAYER_BASES.indexOf(a) > LAYER_BASES.indexOf(b) ? a : b);
const groupTag = (us: UsState, g: string): PartyTag => (g === 'oth' ? { id: 'oth', n: 'összevont csoport (több párt tagjai)', s: 'össz.', col: '#8a8f98' } : partyTag(us, g));
const memberCur = (us: UsState, pid: Pid): string | undefined => PE.person(us, pid)?.cu;
const LEAD_KEYS: Readonly<Record<'H' | 'S', readonly string[]>> = { H: ['spk', 'hmaj', 'hwh', 'hmin'], S: ['ppt', 'smaj', 'swh', 'smin'] };
const ctlText = (us: UsState, c: readonly PartyId[]): string => (c.length ? c.map((p) => PA.label(us, p).n).join(' és ') : 'nincs többség');
/** A Képviselőház vagy a Szenátus összetétele, vezetői, többsége. */
export function chamberBody(w: World, ch: 'H' | 'S'): ChamberBody {
  return slowly(w, 'body|' + ch, (us) => {
    const F = us.fed, S = ch === 'H' ? F.hou : F.sen, t = SE.tallyFed(us, ch), cur = new Map<string, number>(), hb = heldBasis(us, ch); let real = 0;
    const seats = S.map((s): HemiSeat => { const of = 'cl' in s ? OF.sen(s.st, s.cl) : OF.house(s.st, s.d), o: HemiSeat = { of, p: s.p, h: s.h }; if (!s.h) { o.vac = 1; return o; } if (PE.isReal(s.h)) { o.real = 1; real++; return o; } const c = memberCur(us, s.h); if (c && s.p) { o.cu = c; const k = s.p + '|' + c; cur.set(k, (cur.get(k) ?? 0) + 1); } return o; });
    const B = after(us, 'w', 'est'), o: ChamberBody = {
      ch, hu: ch === 'H' ? 'Képviselőház' : 'Szenátus', n: S.length, vac: t.vac, seats, by: countRows(us, t.seats, hb), caucus: countRows(us, t.grp, hb), groups: countRows(us, CG.groups(us, ch), hb), cur: [...cur].map(([k, n]) => { const [p, c] = k.split('|'); return { p: partyTag(us, p), cu: curName(us, p, c) ?? 'megszűnt áramlat', n }; }).sort((a, b) => b.n - a.n || (a.cu < b.cu ? -1 : 1)), real,
      ctl: (ch === 'H' ? F.ctl.h : F.ctl.s).map((p) => partyTag(us, p)), ctlHu: ctlText(us, ch === 'H' ? F.ctl.h : F.ctl.s), maj: Math.floor(S.length / 2) + 1, median: val(CG.pivot(us, ch, 0.5), B), b: hb === 'doc' ? 'doc' : hb === 'sim' ? 'sim' : 'pend',
      leaders: LEAD_KEYS[ch].map((k) => { const h = F.lead[k] ?? '', i = CG.leadInfo(us, k); return { k, hu: CG.LEAD_HU[k] ?? k, h: personRef(us, h), p: partyTag(us, i?.p ?? UNKNOWN), by: i?.s ?? 'none', byHu: i ? CG.LEADBY_HU[i.s] : 'nincs követett betöltő', ...(i ? { since: i.d } : {}) }; }),
    };
    if (ch === 'S') { const f = D.ruleFraction(fedRule(w, 'cloture.leg')); if (f > 0.5) o.pivot = val(CG.pivot(us, 'S', f), B); } return o;
  });
}
/** Egy bizottság: arány, elnök, tagok a szolgálati idő rendjében, az adatok eredetével. */
export interface CommitteeSheet { k: string; ch: 'H' | 'S'; hu: string; en: string; r: [number, number]; sides: { p: PartyTag | null; hu: string; m: { h: PersonRef; of: OfficeKey; st: number; p: PartyTag; n: number; post?: string; by: CG.SeatBy; byHu: string; cu?: string }[]; free: number }[] }
export function committeeSheet(w: World, code: string): CommitteeSheet | null {
  return slowly(w, 'com|' + code, (us) => {
    const c = CG.committee(us, code); if (!c) return null; const ctl = c.ch === 'H' ? us.fed.ctl.h : us.fed.ctl.s;
    return { k: c.k, ch: c.ch, hu: c.hu, en: c.en, r: c.r, sides: ([0, 1] as const).map((i) => ({ p: i === 0 && ctl.length ? partyTag(us, ctl[0]) : null, hu: i === 0 ? 'többség' : 'kisebbség', free: c.free[i], m: c.m[i].map((m) => { const of = SE.officeOf(us, m.p), h = of ? SE.holder(us, of) : null, cu = PE.isReal(m.p) ? undefined : curName(us, h?.p ?? '', memberCur(us, m.p)); return { h: personRef(us, m.p), of, st: of ? parseOffice(of).st : -1, p: partyTag(us, h?.p ?? PE.partyOf(us, m.p)), n: m.n, by: m.by, byHu: CG.SEATBY_HU[m.by], ...(m.post ? { post: m.post === 'chair' ? 'elnök' : 'a kisebbség rangidős tagja' } : {}), ...(cu ? { cu } : {}) }; }) })) };
  });
}
/** A követett bizottságok listája. */
export function committeeList(w: World): { k: string; ch: 'H' | 'S'; hu: string; r: [number, number]; chair: PersonRef; rank: PersonRef; known: number }[] { return slowly(w, 'coms', (us) => CG.committees(us).map((c) => ({ k: c.k, ch: c.ch, hu: c.hu, r: c.r, chair: personRef(us, c.chair ?? ''), rank: personRef(us, c.rank ?? ''), known: c.m[0].length + c.m[1].length }))); }

export const MEASURE_KIND_HU: Readonly<Record<UsMeasure['k'], string>> = { law: 'törvényjavaslat', approp: 'költségvetési törvény', cr: 'átmeneti finanszírozás', debt: 'adósságplafon', recon: 'költségvetési egyeztető eljárás', nom: 'kinevezés megerősítése', amend: 'alkotmánymódosítási javaslat', admit: 'tagállam felvétele', rule: 'intézményi szabály', imp: 'felelősségre vonás', war: 'háborús felhatalmazás', vp: 'az alelnök megerősítése' };
export const MEASURE_STAGE_HU: Readonly<Record<UsMeasure['st'], string>> = { com: 'bizottság előtt', hf: 'képviselőházi szavazás', sf: 'szenátusi szavazás', cl: 'a vita lezárása a Szenátusban', conf: 'a két kamara egyeztetése', pres: 'az elnök előtt', ov: 'a vétó felülbírálása', done: 'lezárva' };
export const MEASURE_RESULT_HU: Readonly<Record<NonNullable<UsMeasure['res']>, string>> = { law: 'törvény lett', failed: 'elbukott', vetoed: 'megvétózták', pocket: 'aláírás nélkül elenyészett (zsebvétó)', blocked: 'a vita lezárásához hiányzott a többség', withdrawn: 'visszavonták', ok: 'elfogadták', no: 'elutasították' };
/** A szavazási szakaszok kulcsainak felirata; ismeretlen kulcsnál maga a kulcs áll. */
const VOTE_HU: Readonly<Record<string, string>> = { hf: 'képviselőházi zárószavazás', sf: 'szenátusi zárószavazás', cl: 'a vita lezárása (Szenátus)', 'ov.h': 'a vétó felülbírálása a Képviselőházban', 'ov.s': 'a vétó felülbírálása a Szenátusban', ov: 'a vétó felülbírálása' };
/** Egy szavazás a tárolt csoportcellákkal. */
export interface VoteView { k: string; hu: string; rows: { g: PartyTag; yes: number; no: number }[]; yes: number; no: number }
/** Egy kongresszusi ügy. A dátumok és a szavazatok a szimuláció eredményei. */
export interface MeasureView {
  id: string; k: UsMeasure['k']; kHu: string; t: string; by: PartyTag; cu?: string; ch: 'H' | 'S'; dom?: number; domHu?: string; to?: number; from?: number; wt: number; d0: number; st: UsMeasure['st']; stHu: string; due: number; res?: UsMeasure['res']; resHu?: string; d1?: number;
  votes: VoteView[]; why: string[]; fx: string[]; nom?: { h: PersonRef; of: OfficeKey; title: string }; rule?: { k: string; hu: string; v: string }; b: 'sim'; voteNote: string;
}
function measureView(us: UsState, m: UsMeasure): MeasureView {
  const o: MeasureView = { id: m.id, k: m.k, kHu: MEASURE_KIND_HU[m.k], t: m.t, by: partyTag(us, m.by), ch: m.ch, wt: m.wt, d0: m.d0, st: m.st, stHu: MEASURE_STAGE_HU[m.st], due: m.due, votes: [], why: m.why, fx: m.fx ?? [], b: 'sim', voteNote: VOTE_NOTE }, cu = curName(us, m.by, m.cu);
  if (cu) o.cu = cu; if (m.dom !== undefined) { o.dom = m.dom; o.domHu = SS.DOMAIN_HU[m.dom].hu; if (m.st !== 'done') o.from = us.fed.pol[m.dom]; } if (m.to !== undefined) o.to = m.to; if (m.res) { o.res = m.res; o.resHu = MEASURE_RESULT_HU[m.res]; } if (m.d1 !== undefined) o.d1 = m.d1;
  if (m.v) for (const s of Object.keys(m.v)) { const c = m.v[s], rows = keys(c).map((g) => ({ g: groupTag(us, g), yes: c[g][0], no: c[g][1] })).sort((a, b) => b.yes + b.no - a.yes - a.no || (a.g.id < b.g.id ? -1 : 1)); let y = 0, n = 0; for (const r of rows) { y += r.yes; n += r.no; } o.votes.push({ k: s, hu: VOTE_HU[s] ?? 'szavazás', rows, yes: y, no: n }); }
  if (m.nom) o.nom = { h: personRef(us, m.nom.p), of: m.nom.of, title: titleOf(us, m.nom.of) };
  if (m.rule) { const f = D.isFedRuleKey(m.rule[0]) || Object.hasOwn(SIM_RULES, m.rule[0]), l = f ? ruleLabelOf(-1, m.rule[0] as FedKey, m.rule[1]) : null; o.rule = { k: m.rule[0], hu: l?.hu ?? 'intézményi szabály', v: l?.v ?? String(m.rule[1]) }; }
  return o;
}
/** Kongresszusi ügyek: `live` folyamatban lévők (a legközelebbi határidő elöl), `done` lezártak (a legfrissebb elöl), szűrve. */
export function measures(w: World, o: { done?: boolean; k?: UsMeasure['k']; dom?: number; party?: PartyId; n?: number } = {}): MeasureView[] {
  // naponta: egy ügy szakasza és határideje számlált mező nélkül is változik
  return daily(w, `msr|${o.done ? 1 : 0}|${o.k ?? ''}|${o.dom ?? ''}|${o.party ?? ''}|${o.n ?? ''}`, (us) => { const L = (o.done ? [...us.fed.done].sort((a, b) => (b.d1 ?? 0) - (a.d1 ?? 0)) : [...us.fed.msr].sort((a, b) => a.due - b.due)).filter((m) => (!o.k || m.k === o.k) && (o.dom === undefined || m.dom === o.dom) && (!o.party || m.by === o.party)); return L.slice(0, o.n ?? 200).map((m) => measureView(us, m)); });
}
export function measureSheet(w: World, id: string): MeasureView | null { const us = usOf(w), m = CG.measure(us, id); return m ? measureView(us, m) : null; }
/** A Kongresszus áttekintése: sorszám, többségek, megosztottság, Kongresszusonkénti mérleg. */
export function congress(w: World): { no: number; from: number; next: number; h: ChamberBody; s: ChamberBody; delegates: OfficeBrief[]; unified: boolean; live: number; closed: number; stats: { no: number; unified: boolean; filed: number; laws: number; vetoes: number; overridden: number; stalled: number; b: VBasis }[]; /** ennyi napra visszamenőleg számít egy ügy elakadtnak */ stall: number } {
  return daily(w, 'congress', (us) => ({ no: us.fed.cong.no, from: us.fed.cong.from, next: electionDay(yearOf(w.day) + (w.day > electionDay(yearOf(w.day)) || yearOf(w.day) % 2 ? (yearOf(w.day) % 2 ? 1 : 2) : 0)), h: chamberBody(w, 'H'), s: chamberBody(w, 'S'), delegates: us.fed.del.map((d) => officeBrief(us, OF.del(d.st))!), unified: CG.unified(us), live: us.fed.msr.length, closed: us.fed.done.length, stats: (us.x?.congress?.st ?? []).map((r) => ({ no: r[0], unified: r[1] === 1, filed: r[2], laws: r[3], vetoes: r[4], overridden: r[5], stalled: r[6], b: 'sim' as const })), stall: CG.STALL_DAYS }));
}

/** Az elnöki hivatal: elnök, alelnök, ciklus, utódlási sorrend, megítélés, program, rendeletek, a törvényhozási út akadályozottsága. */
export interface PresidencyView {
  pres: OfficeRow; vp: OfficeRow; state: 'full' | 'acting' | 'vacant'; stateHu: string; term: { from: number; until: number; no: number }; adm?: { p: PartyTag; d: number };
  approval: Val; approvalNote: string; parts: Row[]; history: { d: number; lead: number; ap: number }[];
  succession: { of: OfficeKey; /** a tisztség, amelynek jogán a sorban áll (a két kongresszusi vezetőnél a vezetői tisztség) */ title: string; /** a kongresszusi vezető saját helye */ seat?: string; h: PersonRef; hb: HolderBasis }[]; cabinet: CabinetRow[]; cabinetN: [number, number, number]; /** a posztok száma a betöltés módja szerint */ cabinetHu: string;
  programme: { axis: string; x: Val }[] | null; blockage: Val; orders: { n: number; d: number; domHu: string; from: number; to: number; p: PartyTag; note: string; b: 'sim' }[];
}
export interface CabinetRow { k: string; of: OfficeKey; hu: string; h: PersonRef; stt: 'conf' | 'act' | 'vac'; sttHu: string; /** szenátusi megerősítés nélkül kinevezett (`app`), illetve dokumentált betöltő ismeretlen megerősítési nappal (`in`) külön jelölve */ kind: 'conf' | 'app' | 'in' | 'act' | 'vac'; since: number; hb: HolderBasis; p: PartyTag; doc?: string; rejected?: number }
export const AXES_HU: readonly string[] = ['gazdaság', 'társadalmi kérdések', 'rend', 'nemzet és nyitottság'];
export const STYLES_HU: readonly string[] = ['demokratikus elkötelezettség', 'populizmus', 'radikalizmus', 'jogállami elkötelezettség'];
const LEAD_TITLE = { spk: 'a Képviselőház elnöke', ppt: 'a Szenátus ideiglenes elnöke' } as const;
const AP_PARTS: readonly string[] = ['gazdaság', 'közhangulat', 'kezdeti bizalom', 'a kormányzás kopása', 'összezárás', 'leállás és válság', 'szakpolitikai túllövés', 'egyéb ingadozás'];
const STT_HU = { conf: 'megerősített', act: 'megbízott', vac: 'betöltetlen' } as const;
/** A szenátusi megerősítés nélkül betölthető posztok és a dokumentált betöltők megerősítésének jelzése az adatcsomagból (`basis`: 0 dokumentált megerősítés, 1 hivatalban, a megerősítés napja nincs a forrásokban, 2 nem kell megerősítés). */
type CabStt = 'conf' | 'app' | 'in' | 'act' | 'vac';
const CAB_HU: Readonly<Record<CabStt, [string, string]>> = { conf: [STT_HU.conf, 'megerősített'], app: ['kinevezett', 'szenátusi megerősítés nélkül kinevezett'], in: ['hivatalban', 'hivatalban lévő, a megerősítés napja nem dokumentált'], act: [STT_HU.act, 'megbízott'], vac: [STT_HU.vac, 'betöltetlen'] };
export function presidency(w: World): PresidencyView {
  return daily(w, 'pres', (us) => {
    const F = us.fed, s = EX.presidency(us), adm = us.x?.executive?.adm, B = after(us, 'w', 'asm'), prog = EX.programme(us), rej = us.x?.executive?.rej ?? {};
    const cabinet = F.cab.map((c): CabinetRow => { const of = OF.cab(c.k), b = officeBrief(us, of)!, d = c.doc ? D.cabinetSeats().find((x) => x.post.code === c.k) : undefined, kd: CabStt = c.stt !== 'conf' ? c.stt : D.cabinetSeats().find((x) => x.post.code === c.k)?.basis === 2 ? 'app' : d && d.confirmed === null ? 'in' : 'conf', o: CabinetRow = { k: c.k, of, hu: postHu(c.k), h: b.h, stt: c.stt, sttHu: CAB_HU[kd][0], kind: kd, since: c.since, hb: b.hb, p: b.p }; if (d && d.confirmed !== null) o.doc = `a Szenátus megerősítette: ${isoHu(d.confirmed)}${d.yeas >= 0 ? ` (${d.yeas} igen, ${d.nays} nem)` : ''}`; else if (kd === 'app') o.doc = 'a poszthoz nem kell szenátusi megerősítés'; else if (kd === 'in') o.doc = 'a szenátusi megerősítés napja: nincs dokumentált adat'; if (rej[of]) o.rejected = rej[of]; return o; });
    const o: PresidencyView = {
      pres: officeRow(w, 'P')!, vp: officeRow(w, 'VP')!, state: s, stateHu: s === 'full' ? 'hivatalban lévő elnök' : s === 'acting' ? 'ügyvezető elnök az utódlási rend alapján' : 'az elnöki tisztség betöltetlen', term: { ...F.term }, approval: val(us.env.ap, B), approvalNote: APPROVAL_NOTE, parts: AP_PARTS.map((hu, i) => ({ k: 'ap' + i, hu, unit: 'pont', x: val(us.env.apd[i], B) })),
      history: us.env.h.map(([d, lead, ap]) => ({ d, lead, ap })), succession: EX.succession(us).map((of) => { const h = SE.holder(us, of)?.h ?? '', k = (['spk', 'ppt'] as const).find((q) => h && F.lead[q] === h && of.startsWith(q === 'spk' ? 'H:' : 'S:')); return { of, title: k ? LEAD_TITLE[k] : titleOf(us, of), ...(k ? { seat: titleOf(us, of) } : {}), h: personRef(us, h), hb: k ? ((b): HolderBasis => (b === 'cont' ? 'sim' : b ?? 'none'))(CG.leadInfo(us, k)?.s) : officeBrief(us, of)?.hb ?? 'none' }; }), cabinet, cabinetN: EX.cabinetState(us), cabinetHu: (Object.keys(CAB_HU) as CabStt[]).map((k) => [cabinet.filter((c) => c.kind === k).length, CAB_HU[k][1]] as const).filter(([n, t], i) => n > 0 || i > 2).map(([n, t]) => `${n} ${t}`).join(', '),
      programme: prog ? prog.map((x, i) => ({ axis: AXES_HU[i], x: val(x, after(us, 'm', 'asm'), { note: PE.isReal(F.pres.h) ? 'a hivatalt betöltő párt programja, nem személyes álláspont' : 'a párt és az áramlat programja' }) })) : null, blockage: val(EX.blockage(w), after(us, 'w', 'est')),
      orders: EX.orders(us).map((e) => ({ n: e.n, d: e.d, domHu: SS.DOMAIN_HU[e.dom].hu, from: e.from, to: e.to, p: partyTag(us, e.p), note: e.ok ? 'a bíróság helybenhagyta' : e.c ? 'bíróság előtt megtámadva' : 'hatályban', b: 'sim' as const })),
    };
    if (adm?.d) o.adm = { p: partyTag(us, adm.p), d: adm.d }; return o;
  });
}
const isoHu = (d: number): string => { const t = ymd(d); return `${t.y}. ${String(t.m).padStart(2, '0')}. ${String(t.d).padStart(2, '0')}.`; };

/** Szakpolitikai állás egy területen: a szövetségi állás, a közvélemény, a hatásköri mérleg és a tagállamok szórása. */
export interface PolicyRow { dom: number; k: string; hu: string; lo: string; hi: string; fed: Val; pub: Val; power: Val; spread: Val }
export function federalPolicy(w: World): PolicyRow[] {
  return slowly(w, 'fpol', (us) => DOMAINS.map((k, d) => ({ dom: d, k, ...SS.DOMAIN_HU[d], fed: val(us.fed.pol[d], CG.polSrc(us, d)), pub: val(CG.publicPos(us, d), after(us, 'm', 'asm')), power: val(FS.power(us, d), FS.pwSrc(us, d)), spread: val(SS.spread(us, d), after(us, 'm', layerOf('tagállami szakpolitikai állás'))) })));
}
/** A szövetségi költségvetés: arányok, finanszírozás állapota, leállás, adósságplafon, leállási napok pénzügyi évenként. */
export interface BudgetView { fy: number; stt: 'ok' | 'cr' | 'lapse'; sttHu: string; until: Val; rows: Row[]; shut?: { from: number; days: number; hu: string; blame: number }; debtDay: number; debtHu: string; debtCrisis?: { from: number; sev: number }; hist: { fy: number; days: number; b: VBasis }[]; past: { fy: number; days: number; b: VBasis }[] }
export function budget(w: World): BudgetView {
  return daily(w, 'budget', (us) => {
    const b = us.fed.bud, y0 = ymd(us.d0), fy0 = y0.y + (y0.m >= 10 ? 1 : 0), docs = new Map<number, number>(); for (const g of D.fundingGaps()) docs.set(g.fy, (docs.get(g.fy) ?? 0) + g.days); const bal = b.rev - b.out;
    const o: BudgetView = {
      fy: b.fy, stt: b.stt, sttHu: b.stt === 'ok' ? 'elfogadott éves költségvetés' : b.stt === 'cr' ? 'átmeneti finanszírozás' : 'nincs érvényes finanszírozás (leállás)', until: val(b.until, CG.budSrc(w, 'until')),
      rows: ([['rev', 'bevétel', b.rev], ['out', 'kiadás', b.out], ['debt', 'államadósság', b.debt], ['lim', 'adósságplafon', b.lim]] as const).map(([k, hu, v]) => ({ k, hu, unit: 'GDP-arány', x: val<number>(v, CG.budSrc(w, k)) })), debtDay: b.dl, debtHu: b.dl === 0 ? 'az adósságplafon alkalmazása felfüggesztve' : 'a plafon elérésének számított napja',
      hist: b.hist.map(([fy, days]) => ({ fy, days, b: fy < fy0 ? 'doc' as const : 'sim' as const })), past: [...docs].filter(([fy]) => fy < fy0).sort((a, c) => a[0] - c[0]).map(([fy, days]) => ({ fy, days, b: 'doc' as const })),
    };
    o.rows.splice(2, 0, { k: 'bal', hu: 'egyenleg', unit: 'GDP-arány', x: val(bal, CG.budSrc(w, 'rev')) }); if (b.shut) o.shut = { from: b.shut.from, days: CG.shutdownDays(us), hu: b.shut.k === 'full' ? 'teljes leállás' : 'részleges leállás', blame: b.shut.blame }; if (b.dlc) o.debtCrisis = { ...b.dlc }; return o;
  });
}

export const CASE_KIND_HU: Readonly<Record<string, string>> = { fed: 'szövetségi–tagállami hatáskör', elect: 'választási szabály', exec: 'elnöki hatalom', rights: 'jogok', reg: 'szabályozás', map: 'körzethatárok' };
/** A Legfelsőbb Bíróság: összetétel a kinevező elnök pártja szerint, napirend, döntések. Amíg valós bíró ül a testületben, szavazatarány nincs, és a `note` kötelezően megjelenítendő. */
export interface CourtView {
  size: number; tenure: number; lean: Val; trust: Val; note?: string; vacancies: { of: OfficeKey; title: string; days: number; tries: number }[];
  justices: { of: OfficeKey; title: string; h: PersonRef; by: PartyTag; hb: HolderBasis; since: number; cj?: 1; doc?: string }[]; by: SeatCount[];
  docket: { id: string; kHu: string; t: string; d0: number; due: number; domHu?: string; from?: string; why: string[] }[];
  decisions: { id: string; d: number; kHu: string; t: string; out: -1 | 1; outHu: string; v?: [number, number]; why: string[]; fx: string[]; note: string }[];
}
export function court(w: World): CourtView {
  return daily(w, 'court', (us) => {
    const C = us.fed.sc, b = SC.bench(us), docs = new Map(D.justiceSeats().map((j) => ['r' + D.realKey(j.gi), j])), by: Record<string, number> = {}; for (const j of C.j) if (j.h) by[j.by] = (by[j.by] ?? 0) + 1;
    const o: CourtView = {
      size: fedNum(w, 'scotus.size'), tenure: fedNum(w, 'sc.term'), lean: val(b.lean, C.j.every((j) => j.doc) ? 'doc' : 'sim'), trust: val(SC.trust(us), after(us, 'm', 'asm')), vacancies: SC.vacancies(w).map((v) => ({ of: v.of, title: titleOf(us, v.of), days: v.days, tries: v.tries })),
      justices: C.j.map((j, i) => { const d = j.doc ? docs.get(j.h) : undefined, h = SE.holder(us, OF.just(i))!; return { of: OF.just(i), title: titleOf(us, OF.just(i)), h: personRef(us, j.h), by: partyTag(us, j.h ? j.by : UNKNOWN), hb: holderBasis(us, h), since: j.since, ...(j.cj ? { cj: 1 as const } : {}), ...(d && d.confirmed !== null ? { doc: `a Szenátus megerősítette: ${isoHu(d.confirmed)}${d.yeas >= 0 ? ` (${d.yeas} igen, ${d.nays} nem)` : ''}` } : {}) }; }), by: countRows(us, by, C.j.every((j) => j.doc) ? 'doc' : 'sim'),
      docket: C.doc.map((c) => ({ id: c.id, kHu: CASE_KIND_HU[c.k] ?? c.k, t: c.t, d0: c.d0, due: c.due, ...(c.dom !== undefined ? { domHu: SS.DOMAIN_HU[c.dom].hu } : {}), ...(c.from && stOf(c.from) >= 0 ? { from: stateName(stOf(c.from)) } : {}), why: c.why })),
      decisions: [...C.dec].reverse().map((x) => ({ id: x.id, d: x.d, kHu: CASE_KIND_HU[x.k] ?? x.k, t: x.t, out: x.out, outHu: x.out > 0 ? 'a kérelemnek helyt adott' : 'a kérelmet elutasította', ...(x.v ? { v: x.v } : {}), why: x.why, fx: x.fx, note: x.v ? 'szimulált szavazatarány: a testület minden tagja kitalált személy volt' : SC.BODY_NOTE })),
    };
    if (!b.allFict) o.note = SC.BODY_NOTE; return o;
  });
}
/** Szövetségi–tagállami viszony: hatásköri mérleg, a leginkább ütköző tagállamok, megtagadott közreműködés, perek, nyílt megtagadás; felelősségre vonás. */
export interface FedStateView { power: { dom: number; hu: string; x: Val }[]; conflicts: { st: number; hu: string; x: Val }[]; disputes: { st: number; hu: string; domHu: string; d0: number; cond?: number }[]; suits: { t: string; st: number; domHu: string; n: number; d0: number; due: number; caseId?: string }[]; defiance?: { hu: string; of: OfficeKey; title: string; h: PersonRef; domHu: string; sev: number; d0: number; why: string[] } }
export function fedState(w: World): FedStateView {
  return slowly(w, 'fedstate', (us) => {
    const X = us.x?.federalism, B = after(us, 'm', 'asm'), o: FedStateView = { power: DOMAINS.map((_, d) => ({ dom: d, hu: SS.DOMAIN_HU[d].hu, x: val(FS.power(us, d), FS.pwSrc(us, d)) })), conflicts: FS.conflicts(us, 15).filter((c) => c[1] > 0).map(([st, x]) => ({ st, hu: stateName(st), x: val(x, B) })),
      disputes: (X?.d ?? []).map((d) => ({ st: d.st, hu: `${stateName(d.st)} megtagadta a közreműködést`, domHu: SS.DOMAIN_HU[d.dom].hu, d0: d.d0, ...(d.con !== undefined ? { cond: d.con } : {}) })), suits: (X?.s ?? []).map((s) => ({ t: s.by === 'st' ? `tagállami kereset a szövetségi kormány ellen (vezető egység: ${stateName(s.st)})` : `szövetségi kereset, a perelt egység: ${stateName(s.st)}`, st: s.st, domHu: SS.DOMAIN_HU[s.dom].hu, n: s.n, d0: s.d0, due: (s.c && us.fed.sc.doc.find((c) => c.id === s.c)?.due) || s.due /* a Legfelsőbb Bíróság elé került ügyben az ottani döntés napja számít, nem a lezárult alsóbb foké */, ...(s.c ? { caseId: s.c } : {}) })) };
    const f = X?.df; if (f) o.defiance = { hu: 'egy ítélet nyílt megtagadása', of: f.of, title: titleOf(us, f.of), h: personRef(us, f.h), domHu: SS.DOMAIN_HU[f.dom].hu, sev: f.sev, d0: f.d0, why: f.why }; return o;
  });
}
/** Folyamatban lévő felelősségre vonás (csak kitalált tisztségviselő ellen indulhat); `null`: nincs. */
export function impeachment(w: World): { of: OfficeKey; title: string; h: PersonRef; stg: string; d0: number; due: number; why: string[] } | null { const us = usOf(w), i = us.fed.imp; return i ? { of: i.of, title: titleOf(us, i.of), h: personRef(us, i.p), stg: { inq: 'vizsgálat', house: 'képviselőházi szavazás', trial: 'szenátusi tárgyalás' }[i.stg], d0: i.d0, due: i.due, why: i.why } : null; }

// ================================================================ tagállamok
/** Egy tagállami kamara: helyek, pártok, többség, vezetők. `est`: becsült pártú helyek száma; `docTotals`: a dokumentált összesítés, amíg a névsor nem naprakész. */
export interface StateChamberView {
  st: number; k: 'U' | 'L'; hu: string; n: number; np: boolean; seats: (HemiSeat & { d: string; pb: VBasis })[]; by: SeatCount[]; vac: number; unknown: number; est: number; real: number; cur: { p: PartyTag; cu: string; n: number }[]; ctl: PartyTag[]; ctlHu: string; b: VBasis;
  docTotals?: { by: { hu: string; n: number }[]; vacant: number; g: D.Grade; note: string }; up: number; upN: number; term: Val; limit: Val; leaders: { k: string; hu: string; h: PersonRef; hb: HolderBasis }[]; origins: { hu: string; n: number }[]; next?: { d: number; by: SeatCount[] };
}
const LEADER_ROLE_HU: Readonly<Record<string, string>> = { spk: 'a kamara elnöke', ppt: 'ideiglenes elnök', maj: 'többségi vezető', min: 'kisebbségi vezető' };
const chamberHu = (st: number, k: 'U' | 'L'): string => (st === DC ? 'városi tanács' : unicameral(st) ? 'egykamarás törvényhozás' : k === 'U' ? 'felsőház' : 'alsóház');
const colCount = (us: UsState, col: string, b: VBasis): SeatCount[] => { const t = tally(us, col), o = countRows(us, t.seats, b); if (t.ind) o.push({ p: partyTag(us, ''), n: t.ind, b }); if (t.np) o.push({ p: partyTag(us, NONPART), n: t.np, b }); return o.sort((a, b) => b.n - a.n || (a.p.id < b.p.id ? -1 : 1)); };
/** Egy kamarai vezető eredete: a valós személy a kezdőnapon is hivatalban lévő vezető, vagy a kezdőnap előtt eldőlt változással lépett be; a kitalált a szimulációé. */
const leaderBasis = (us: UsState, row: number, h: Pid): HolderBasis => (!h || h === UNKNOWN ? 'none' : !PE.isReal(h) ? 'sim' : D.legLeaders().some((l) => l.chamber === row && l.start <= D.HOLDERS_DAY && l.gi === PE.giOf(h)) ? 'doc' : 'pend');
export function stateChamber(w: World, st: number, k: 'U' | 'L'): StateChamberView | null {
  return slowly(w, `sch|${st}|${k}`, (us) => {
    const c = SE.chamber(us, st, k); if (!c) return null; const ds = seatDistricts(st, k), cur = new Map<string, number>(), org = new Map<string, number>(); let est = 0, real = 0;
    const seats = Array.from({ length: c.n }, (_, i) => {
      const x = partyAt(us, c.p[i]), y = yearAt(c.y, i), named = c.h[i], isR = !!named && PE.isReal(named), pb: VBasis = x.k === 'unk' ? 'none' : c.r[i] === '?' ? 'est' : isR && !y ? 'doc' : x.k === 'vac' && !y ? 'doc' : 'sim', o: StateChamberView['seats'][number] = { of: OF.leg(st, k, i), p: x.k === 'party' ? x.id : x.k === 'ind' ? '' : c.p[i], h: x.k === 'vac' ? VACANT : named ?? (y ? PE.latentKey(OF.leg(st, k, i), y) : UNKNOWN), d: ds[i]?.hu ?? '', pb };
      if (x.k === 'vac') o.vac = 1; else if (isR) { o.real = 1; real++; } else if (y) { const q = c.c[i]; if (q && q !== '.' && x.k === 'party') { o.cu = q; const t = x.id + '|' + q; cur.set(t, (cur.get(t) ?? 0) + 1); } const g = c.o[i]; if (g && g !== '?') org.set(g, (org.get(g) ?? 0) + 1); }
      if (pb === 'est') est++; return o;
    });
    const t = tally(us, c.p), of = OF.leg(st, k, 0), row = D.stateChamberRow(st, k), ci = row >= 0 ? D.chamberInfo()[row] : undefined, B = chamberBasis(us, st, k), yr = c.up > 0 ? yearOf(c.up) : 0;
    const o: StateChamberView = {
      st, k, hu: chamberHu(st, k), n: c.n, np: c.ctl[0] === NONPART, seats, by: colCount(us, c.p, B), vac: t.vacant, unknown: t.unknown, est, real, cur: [...cur].map(([q, n]) => { const [p, x] = q.split('|'); return { p: partyTag(us, p), cu: curName(us, p, x) ?? 'megszűnt áramlat', n }; }).sort((a, b) => b.n - a.n || (a.cu < b.cu ? -1 : 1)),
      ctl: c.ctl.map((p) => partyTag(us, p)), ctlHu: c.ctl[0] === NONPART ? 'pártonkívüli kamara' : ctlText(us, c.ctl), b: B, up: c.up, upN: yr ? seatsUp(w, st, k, yr).length : 0, term: termVal(w, of), limit: limitVal(w, of), leaders: keys(c.lead ?? {}).map((q) => ({ k: q, hu: LEADER_ROLE_HU[q] ?? 'vezető', h: personRef(us, c.lead![q]), hb: leaderBasis(us, row, c.lead![q]) })), origins: [...[...org].reduce((m, [g, n]) => { const t = originHu(st, g); return m.set(t, (m.get(t) ?? 0) + n); }, new Map<string, number>())].map(([t, n]) => ({ hu: t, n })).sort((a, b) => b.n - a.n || (a.hu < b.hu ? -1 : 1)),
    };
    if (est > 0 && B === 'doc' && ci?.totals2027) o.docTotals = { by: keys(ci.totals2027.by).map((q) => ({ hu: D.partyCode(q)?.hu ?? 'nincs dokumentált adat', n: ci.totals2027!.by[q] })).sort((a, b) => b.n - a.n), vacant: ci.totals2027.vacant, g: ci.totals2027.grade, note: 'A kamara névsora a legutóbbi választása előtti: csak az összesített pártösszetétel dokumentált, az egyes helyek pártja ehhez igazított modellbecslés.' };
    if (c.nx) o.next = { d: c.nx.d, by: colCount(us, c.nx.p, /^A*$/.test(c.nx.y) ? 'est' : 'sim') }; return o;
  });
}
/** Egy sor a tagállamok rendezhető listájában. */
export interface StateRow { st: number; id: string; hu: string; k: 'state' | 'dc' | 'terr'; pop: Val; lean: Val; gov: OfficeBrief | null; u: PartyTag[] | null; l: PartyTag[] | null; tri: PartyTag | null; triHu: string; hs: number; ev: number; hsB: VBasis; appr: Val; cf: Val; nextGov: number }
/** A képviselőházi helyek és az elektorok számának eredete: a 2020-as népszámlálás dokumentált elosztása, amíg a modell új elosztást nem hajt végre. */
const apB = (us: UsState): VBasis => (us.geo.cen > 2020 ? 'sim' : 'doc');
export function stateList(w: World): StateRow[] {
  return slowly(w, 'states', (us) => us.st.map((u, st) => { const ctl = (k: 'U' | 'L'): PartyTag[] | null => { const c = SE.chamber(us, st, k); return c ? c.ctl.map((p) => partyTag(us, p)) : null; }; return { st, id: u.id, hu: stateName(st), k: u.k, pop: val(u.pop, popBasis(us)), lean: val(VO.lean(w, 'st:' + st), leanBasis(us)), gov: officeBrief(us, OF.st('G', st)), u: ctl('U'), l: ctl('L'), tri: u.tri ? partyTag(us, u.tri) : null, triHu: u.k !== 'state' ? 'nem értelmezhető' : u.tri ? 'egységes kormányzás' : 'megosztott kormányzás', hs: u.hs, ev: u.ev, hsB: apB(us), appr: val(u.ap, u.off.G ? after(us, 'm', 'asm') : 'none'), cf: val(u.cf, after(us, 'm', 'asm')), nextGov: u.off.G ? nextRegular(w, OF.st('G', st), w.day) : 0 }; }));
}
/** Egy párt tagállami szervezete: erő, az áramlatok aránya a tagállami és az országos pártban, eltérés az országos programtól (0…1 távolság). */
export interface StateOrg { p: PartyTag; s: Val; div: Val; cur: { id: string; n: string; st: Val; nat: Val }[]; pos: { axis: string; st: Val; nat: Val }[] }
function stateOrgs(us: UsState, st: number): StateOrg[] {
  const B = after(us, 'm', 'est'); return PA.live(us).filter((p) => us.st[st].org[p.id]).map((p) => { const mix = PA.stateMix(us, st, p.id), pos = PA.statePos(us, st, p.id); return { p: partyTag(us, p.id), s: val(us.st[st].org[p.id].s, B), div: val(PA.dist(pos, p.pos), B), cur: p.cur.map((c, i) => ({ c, i })).filter(({ c }) => c.end === undefined).map(({ c, i }) => ({ id: c.id, n: c.n, st: val(mix[i], B), nat: val(c.w, B) })), pos: AXES_HU.map((axis, i) => ({ axis, st: val(pos[i], after(us, 'm', 'asm')), nat: val(p.pos[i], after(us, 'm', 'asm')) })) }; }).sort((a, b) => (b.s.v ?? 0) - (a.s.v ?? 0) || (a.p.id < b.p.id ? -1 : 1));
}
const BALLOT_KIND_HU: Readonly<Record<string, string>> = { ref: 'a törvényhozás által kiírt népszavazás', init: 'választói kezdeményezés', veto: 'törvény elleni népszavazás', recall: 'visszahívás', conv: 'alkotmányozó gyűlés összehívása' };
/** Tagállami népszavazás: kiírt (`day`, `need`, `sup`) vagy lezárt (`yes`, `ok`). */
export interface BallotRow { st: number; hu: string; k: string; kHu: string; t: string; con?: 1; day: number; need?: Val; sup?: Val; yes?: Val; ok?: 0 | 1; why: string[]; of?: string }
const ballotRow = (us: UsState, b: UsBallot): BallotRow => ({ st: b.st, hu: stateName(b.st), k: b.k, kHu: BALLOT_KIND_HU[b.k] ?? 'népszavazás', t: b.t, ...(b.con ? { con: 1 as const } : {}), day: b.day, need: val(b.need, 'est', { note: 'a hatályos szabályból' }), sup: val(b.sup, 'sim'), why: b.why, ...(b.of ? { of: titleOf(us, b.of) } : {}) });
/** Kiírt és lezárt tagállami népszavazások (a legfrissebb elöl), illetve a dokumentált 2026-osak. */
export function ballots(w: World, st?: number): { open: BallotRow[]; closed: BallotRow[]; doc2026: BallotRow[] } {
  return slowly(w, 'ballots|' + (st ?? ''), (us) => { const ok = (s: number): boolean => st === undefined || s === st, src = colSrc('elections', 'bm.res'); return {
    open: us.st.flatMap((u, s) => (ok(s) ? u.bm.map((b) => ballotRow(us, b)) : [])).sort((a, b) => a.day - b.day || a.st - b.st), closed: us.el.bh.filter((b) => ok(b.st)).map((b) => ({ st: b.st, hu: stateName(b.st), k: b.k, kHu: BALLOT_KIND_HU[b.k] ?? 'népszavazás', t: b.t, day: b.d, yes: val(b.yes, 'sim'), ok: b.ok, why: b.why })).reverse(),
    doc2026: D.ballotMeasures2026().filter((b) => ok(b.s)).map((b) => ({ st: b.s, hu: stateName(b.s), k: b.kind, kHu: BALLOT_KIND_HU[b.kind] ?? 'kötelező időszakos kérdés', t: `${b.id || 'népszavazás'} (${TOPIC_HU[b.topic] ?? SS.DOMAIN_HU[DOMAINS.indexOf(b.topic as 'tax')]?.hu ?? 'egyéb'})`, ...(b.constitutional ? { con: 1 as const } : {}), day: dayOf(2026, b.month, b.day), yes: val(b.yesPct / 100, 'doc', { g: src.g, src: src.src, y: 2026 }), ok: b.approved ? 1 as const : 0 as const, why: [] })) }; });
}
const TOPIC_HU: Readonly<Record<string, string>> = { gov: 'intézmények', fin: 'költségvetés, kötvény', oth: 'egyéb' };
/** Tagállami adatlap. */
export interface StateSheet {
  st: number; id: string; hu: string; en: string; k: 'state' | 'dc' | 'terr'; kHu: string; cap: Val<string>; adm: number; unit: UnitSheet; hs: number; ev: number; hsB: VBasis; hsN?: number; evN?: number;
  gov: { party: PartyTag; u: PartyTag[]; l: PartyTag[]; tri: PartyTag | null; triHu: string; /** a kormányzó pártjának és a két kamara többségének közös eredete (a leggyengébb) */ triB: VBasis; override: boolean; overrideHu: string }; officers: OfficeRow[]; chambers: StateChamberView[]; house: OfficeBrief[]; senate: OfficeBrief[];
  approval: Val; approvalNote: string; policy: { dom: number; hu: string; lo: string; hi: string; x: Val; basis: string; pub: Val; mood: Val; fed: Val }[]; overshoot: Val;
  budget: { fy: number; rows: Row[]; late?: 1; cut?: Val; doc: Row[] }; court: { lean: Val; courts: { name: string; seats: Val; d: Val; r: Val; ind: Val; selHu: string; term: Val }[] };
  rules: RuleRow[]; orgs: StateOrg[]; ballots: ReturnType<typeof ballots>; amendments: number; conflict: Val; disputes: FedStateView['disputes']; map: MapState; session: boolean; county: { fis: Val; pol: Val; n: number };
}
const POLB_HU: Readonly<Record<'ind' | 'hist' | 'none', string>> = { ind: 'a kiinduló becslés alapja: dokumentált tagállami mutatók', hist: 'a kiinduló becslés alapja: a pártok dokumentált múltbeli irányítása', none: 'a kiinduló becslés alapja: a választók becsült álláspontja' };
const KIND_HU = { state: 'tagállam', dc: 'szövetségi főváros', terr: 'terület' } as const;
/** Egy tagállam vagy terület teljes adatlapja; ismeretlen sorszámra `null`. */
export function stateSheet(w: World, st: number): StateSheet | null {
  return daily(w, 'state|' + st, (us) => {
    const u = us.st[st]; if (!u) return null; const I = D.stInfo(st), g = SS.stateGov(us, st), tags = (a: readonly string[]): PartyTag[] => a.map((p) => partyTag(us, p)), P = after(us, 'm', layerOf('tagállami szakpolitikai állás')), fs = D.stateCourts().filter((c) => c.st === st), b = u.bud, y = D.finYear();
    const doc = (k: D.FinStateKey, hu: string): Row => ({ k: 'fin.' + k, hu, unit: 'millió dollár', x: packVal(D.stFinState(k)[st], 'economy', 'fin.s.' + k, { y }) }), C = LO.countySummary(us, st), CB = after(us, 'y', 'est'), ty = D.taxYears()[D.taxYears().length - 1];
    const cap = D.gradeAt('units', 'st.cap', st), courtDoc = (v: number): Val => snap(us, packVal(v, 'people-state', 'ct.bd'), ymd(D.AS_OF_DAY).y, `az adatcsomag állapotnapján (${isoHu(D.AS_OF_DAY)}) érvényes összetétel és rend`);
    const CH = (['U', 'L'] as const).map((k) => stateChamber(w, st, k)).filter((c): c is StateChamberView => !!c), TB: VBasis[] = [...(u.off.G ? [officeBrief(us, OF.st('G', st))?.pb ?? 'none'] : []), ...CH.map((c) => c.b)], triB = (['none', 'sim', 'asm', 'est', 'doc'] as const).find((b) => TB.includes(b)) ?? 'none';
    const o: StateSheet = {
      st, id: u.id, hu: I.hu, en: I.en, k: u.k, kHu: KIND_HU[u.k], cap: I.cap && cap ? val(I.cap, 'doc', { g: cap }) : val<string>(null, 'none'), adm: u.adm, unit: unitSheet(w, 'st:' + st)!, hs: u.hs, ev: u.ev, hsB: apB(us),
      gov: { party: partyTag(us, u.off.G?.h ? u.off.G.p : UNKNOWN), u: tags(g.u), l: tags(g.l), tri: u.tri ? partyTag(us, u.tri) : null, triHu: u.k !== 'state' ? 'nem értelmezhető' : u.tri ? 'egységes kormányzás' : 'megosztott kormányzás', triB, override: g.override, overrideHu: g.override ? 'a jelenlegi többség a kormányzói vétót felülbírálhatja' : 'a jelenlegi többség a kormányzói vétót nem bírálhatja felül' },
      officers: unitOffices(us, ref(w, 'st:' + st)).filter((of) => levelOf(of) === 'S').map((of) => officeRow(w, of)!), chambers: CH, house: SE.officesOf(us, 'H', st).map((of) => officeBrief(us, of)!), senate: [...SE.officesOf(us, 'S', st), ...SE.officesOf(us, 'D', st)].map((of) => officeBrief(us, of)!),
      approval: val(u.ap, u.off.G ? after(us, 'm', 'asm') : 'none'), approvalNote: APPROVAL_NOTE, policy: DOMAINS.map((_, d) => ({ dom: d, ...SS.DOMAIN_HU[d], x: val(u.pol[d], P), basis: POLB_HU[SS.polBasis(us, st, d)], pub: val(SS.publicPos(us, st, d), after(us, 'y', 'est')), mood: val(u.mood[d], after(us, 'm', 'est')), fed: val(us.fed.pol[d], CG.polSrc(us, d)) })), overshoot: val(SS.overshoot(us, st), after(us, 'm', 'est')),
      budget: { fy: b.fy, rows: [{ k: 'rev', hu: 'bevétel', unit: 'GDP-arány', x: val(b.rev, SS.budBasis(us, st, 'rev')) }, { k: 'exp', hu: 'kiadás', unit: 'GDP-arány', x: val(b.exp, SS.budBasis(us, st, 'exp')) }, { k: 'res', hu: 'tartalék a kiadás arányában', unit: 'arány', x: val(b.res, SS.budBasis(us, st, 'res')) },
        ...['jövedelemadó', 'forgalmi adó', 'társasági adó', 'egyéb adók'].map((hu, i) => ({ k: 'tax' + i, hu, unit: 'GDP-arány', x: val(b.tax[i], SS.budBasis(us, st, 'tax')) })), ...['oktatás', 'egészségügy', 'egyéb kiadás'].map((hu, i) => ({ k: 'sh' + i, hu: `a kiadás megoszlása: ${hu}`, unit: 'arány', x: val(b.sh[i], SS.budBasis(us, st, 'sh')) }))],
        ...(b.late ? { late: 1 as const } : {}), ...(b.cut !== undefined ? { cut: val(b.cut, 'sim') } : {}), doc: [doc('rev', 'összes bevétel'), doc('fed', 'szövetségi támogatás'), doc('tax', 'adóbevétel'), doc('exp', 'összes kiadás'), doc('edu', 'oktatási kiadás'), doc('hea', 'egészségügyi kiadás'), doc('wel', 'szociális kiadás'), doc('debt', 'adósság'), ...D.TAX_GROUPS.map((k, i) => ({ k: 'stc.' + k, hu: `adóbevétel: ${D.TAX_GROUP_HU[k]}`, unit: 'millió dollár', x: packVal(D.stTax(st, i, ty), 'economy', 'stc.v', { y: ty }) }))] },
      court: { lean: val(u.ct, SS.courtBasis(us, st), { note: `a ${PA.label(us, us.env.top[0]).n} oldalához köthető bírák aránya` }), courts: fs.map((c) => ({ name: c.name, seats: courtDoc(c.seats), d: courtDoc(c.balance?.d ?? -1), r: courtDoc(c.balance?.r ?? -1), ind: courtDoc(c.balance?.ind ?? -1), selHu: D.COURT_SELECTION_HU[c.selection] ?? 'nincs dokumentált adat', term: courtDoc(c.termYears) })) },
      rules: ruleList(w, st), orgs: stateOrgs(us, st), ballots: ballots(w, st), amendments: u.am, conflict: val(u.cf, after(us, 'm', 'asm')), disputes: fedState(w).disputes.filter((d) => d.st === st), map: mapState(w, us, st), session: u.leg.length > 0 && SS.inSession(w, st, w.day), county: { fis: val(C.n ? C.fis : null, CB), pol: val(C.n ? C.pol : null, CB), n: C.n },
    };
    if (u.hsN !== undefined) o.hsN = u.hsN; if (u.evN !== undefined) o.evN = u.evN; return o;
  });
}

// ================================================================ helyi szint
/** Testületi helyek összesítve; a pártonkívüli testület tagjainak iránya csak összesített becslés. `n` = 0: a testület helyei nincsenek egyenként vezetve. */
export interface BodyView { n: number; est: boolean; estHu: string; by: SeatCount[]; b: VBasis; share: Val; np: boolean; seats: OfficeKey[] }
function bodyView(us: UsState, kind: 'CB' | 'CC' | 'SB', i: number, col: string, y: string, share: Val): BodyView {
  const n = SE.bodySeats(kind, i), known = [...col].filter((c) => c !== NODATA && c !== EMPTY).length, b: VBasis = !known ? 'none' : /^A*$/.test(y) ? 'est' : 'sim', by = [...new Set(col)].filter((c) => c !== NODATA && c !== EMPTY).sort().map((c) => ({ p: chTag(us, c), n: [...col].filter((x) => x === c).length, b })).sort((a, b) => b.n - a.n || (a.p.id < b.p.id ? -1 : 1));
  return { n: col.length, est: !!n.est, estHu: 'a testület létszáma modellfeltevés (az adatcsomag nem közli)', by, b, share, np: /[~AB]/.test(col), seats: Array.from({ length: col.length }, (_, k) => `${kind}:${i}-${k}`) };
}
const REF_HU: Readonly<Record<string, string>> = { bond: 'kötvénykibocsátás', tax: 'helyi adó', charter: 'alapokmány-módosítás', recall: 'visszahívás' };
/** Helyi népszavazás: kiírt vagy lezárt (`yes`). */
export interface LocalRefRow { key: string; n: string; st: number; kHu: string; t: string; d: number; yes?: Val; ok?: 0 | 1; why: string[] }
export function localRefs(w: World, key?: string): { open: LocalRefRow[]; closed: LocalRefRow[] } {
  return slowly(w, 'lrefs|' + (key ?? ''), (us) => { const at = (u: string): [string, number] => { const r = unitRef(w, u); return [r ? r.n : 'ismeretlen egység', r?.st ?? -1]; }, ok = (u: string): boolean => !key || u === key || (key.startsWith('st:') && at(u)[1] === Number(key.slice(3)));
    return { open: LO.pending(us).filter((r) => ok(r.u)).map((r) => { const [n, st] = at(r.u); return { key: r.u, n, st, kHu: REF_HU[r.k] ?? 'népszavazás', t: r.t, d: r.d, why: r.why }; }), closed: us.loc.refs.filter((r) => ok(r.u)).map((r) => { const [n, st] = at(r.u); return { key: r.u, n, st, kHu: REF_HU[r.k] ?? 'népszavazás', t: r.t, d: r.d, yes: val(r.yes, 'sim'), ok: r.ok, why: r.why }; }).reverse() }; });
}
/** Megye adatlapja. `gov`: van-e önálló megyei önkormányzata. */
export interface CountySheet { unit: UnitSheet; kindHu: string; gov: boolean | null; officers: OfficeRow[]; missing: string[]; board: BodyView | null; boardShare: Val; places: { i: number; key: string; n: string; pop: Val }[]; schools: { i: number; key: string; n: string }[]; refs: ReturnType<typeof localRefs>; nextLocal: number }
export function countySheet(w: World, i: number): CountySheet | null {
  return daily(w, 'county|' + i, (us) => {
    const unit = unitSheet(w, 'cty:' + i), C = D.countyCols(); if (!unit) return null; const g = C.gov[i], bs = us.cty.bs[i], bd = getQ('cty.bd', us.cty.bd, i), sh = val(bd, yearAt(us.cty.y.bd, i) ? 'sim' : 'est', { note: `a ${PA.label(us, us.env.top[0]).n} oldalához köthető tagok aránya` }), pc = D.placeCol('cty'), sc = D.schoolCol('cty'), places: CountySheet['places'] = [], schools: CountySheet['schools'] = [];
    for (let k = 0; k < pc.length; k++) if (pc[k] === i && !D.placeIsOverlay(k)) places.push({ i: k, key: 'pl:' + k, n: placeName(k), pop: val(placePop(us, k), popBasis(us)) }); for (let k = 0; k < sc.length; k++) if (sc[k] === i) schools.push({ i: k, key: 'sd:' + k, n: schoolName(k) });
    return { unit, kindHu: D.countyKinds()[C.kind[i]].hu, gov: g < 0 ? null : g === 1, officers: unit.offices, missing: (['CE', 'SH', 'DA'] as const).filter((k) => !unit.offices.some((o) => o.k === k)).map((k) => OFFICE_KIND_HU[k]), board: bs ? bodyView(us, 'CB', i, bs.p, bs.y, sh) : null, boardShare: sh, places: places.sort((a, b) => (b.pop.v ?? 0) - (a.pop.v ?? 0) || a.i - b.i), schools, refs: localRefs(w, 'cty:' + i), nextLocal: localElectionDay(w, C.st[i], yearOf(w.day)) };
  });
}
/** Település adatlapja; a nagyvárosoknál (legalább százezer lakos) tanács, rendeletek, költségvetés, vita a tagállammal. */
export interface CitySheet { unit: UnitSheet; tier: 1 | 2 | 3; kindHu: string; mayor: OfficeRow | null; mayorTitle: Val<string>; council: BodyView | null; councilShare: Val; np: boolean | null; divided: boolean; ordinances: { k: string; hu: string; x: Val; state: Val; blocked: boolean }[]; rows: Row[]; home: Val; approvalNote: string; refs: ReturnType<typeof localRefs>; nextMayor: number }
export function citySheet(w: World, i: number): CitySheet | null {
  return daily(w, 'city|' + i, (us) => {
    const unit = unitSheet(w, 'pl:' + i); if (!unit) return null; const c = us.loc.city[i], n1 = us.loc.city.length, st = unit.u.st, md = D.mayorRows().find((m) => m.place === i), of = c?.al ?? OF.mayor(i), G = c ? LO.cityGov(us, i) : null, cb = c ? NaN : getQ('t2.cb', us.loc.t2.cb, i - n1);
    const o: CitySheet = { unit, tier: D.placeTier(i), kindHu: D.PLACE_KIND_HU[D.placeKind(i)], mayor: officeRow(w, of), mayorTitle: md?.title ? val(md.title, 'doc', { g: 't' }) : val<string>(null, 'none'), council: null, councilShare: val<number>(null, 'none'), np: G ? G.np : md && md.nonpartisan >= 0 ? md.nonpartisan === 1 : null, divided: G?.divided ?? false, ordinances: [], rows: [], home: val(LO.homeOf(w, i), us.x?.local?.ch[i] ? 'sim' : 'asm'), approvalNote: APPROVAL_NOTE, refs: localRefs(w, 'pl:' + i), nextMayor: c ? c.up : nextRegular(w, of, w.day) };
    if (!c) { o.councilShare = val(cb, yearAt(us.loc.t2.y, i - n1) ? 'sim' : 'est'); return o; }
    const f = cityFin(c), S = LO.stateDims(us, st), pre = LO.preempted(us, st), a = [...c.cs.p].filter((x) => x === 'A' || chCat(us, x) === us.env.top[0]).length, k = [...c.cs.p].filter((x) => x !== NODATA && x !== EMPTY && x !== NONPART).length; o.councilShare = val(k ? a / k : null, 'sim');
    o.council = bodyView(us, 'CC', i, c.cs.p, c.cs.y, o.councilShare); o.ordinances = LO.CITY_DIMS.map((q, d) => ({ k: q, hu: LO.CITY_DIMS_HU[d], x: val(f.pol[d], LO.cityBasis(us, i, 'pol')), state: val(S[d], after(us, 'm', layerOf('tagállami szakpolitikai állás'))), blocked: pre.includes(d) }));
    o.rows = [{ k: 'bal', hu: 'költségvetési egyenleg a bevétel arányában', unit: 'arány', x: val(f.bal, LO.cityBasis(us, i, 'bal')) }, { k: 'debt', hu: 'adósság a bevétel arányában', unit: 'arány', x: val(f.debt, LO.cityBasis(us, i, 'debt')) }, { k: 'ap', hu: 'a polgármesteri hivatal megítélése', unit: 'pont', x: val(f.ap, LO.cityBasis(us, i, 'ap')) }, { k: 'cf', hu: 'vita a tagállammal', unit: 'skála 0–1', x: val(f.cf, LO.cityBasis(us, i, 'cf')) }]; return o;
  });
}
/** Iskolakörzet adatlapja. */
export interface SchoolSheet { unit: UnitSheet; typeHu: string; board: BodyView; refs: ReturnType<typeof localRefs>; selHu: RuleRow; partHu: RuleRow }
export function schoolSheet(w: World, i: number): SchoolSheet | null {
  return daily(w, 'school|' + i, (us) => { const unit = unitSheet(w, 'sd:' + i); if (!unit) return null; const a = SE.schoolOffset(i), n = SE.bodySeats('SB', i).n, p = us.loc.sb.p.slice(a, a + n), y = us.loc.sb.y.slice(2 * a, 2 * (a + n)), k = [...p].filter((c) => !'?-~_'.includes(c)).length, s = [...p].filter((c) => c === 'A' || chCat(us, c) === us.env.top[0]).length; return { unit, typeHu: D.SCHOOL_TYPE_HU[D.schoolType(i)] ?? 'nincs dokumentált adat', board: bodyView(us, 'SB', i, p, y, val(k ? s / k : null, 'sim')), refs: localRefs(w, 'sd:' + i), selHu: ruleRow(w, us, unit.u.st, 'sb.sel'), partHu: ruleRow(w, us, unit.u.st, 'sb.part') }; });
}
/** Helyi egységek listája egy tagállamban (vagy települések esetén szülő nélkül a nagyvárosok), népesség, iskolakörzetnél tanulólétszám szerint. */
export function localList(w: World, lv: 'cty' | 'pl' | 'sd', st?: number): { key: string; i: number; st: number; n: string; pop: Val; head: OfficeBrief | null }[] {
  return slowly(w, `local|${lv}|${st ?? ''}`, (us) => {
    if (lv === 'sd') { const s = D.schoolCol('st'), e = D.schoolCol('enr'), o = []; for (let i = 0; i < s.length; i++) if (st === undefined || s[i] === st) o.push({ key: 'sd:' + i, i, st: s[i], n: schoolName(i), pop: packVal(e[i], 'places', 'sd.enr', { y: D.schoolYear() }), head: null }); return o; }
    const ix = lv === 'cty' ? (st === undefined ? [] : D.ctyOfSt(st)) : [...rowsOf(us, w, 'pl', st)], p = lv === 'cty' ? countyPops(w) : null, B = popBasis(us), cs = D.placeCol('st');
    return ix.map((i) => ({ key: `${lv}:${i}`, i, st: lv === 'cty' ? st! : cs[i], n: lv === 'cty' ? countyName(i) : placeName(i), pop: val(p ? p[i] : placePop(us, i), B), head: lv === 'pl' ? officeBrief(us, OF.mayor(i)) : officeBrief(us, OF.cty('CE', i)) })).sort((a, b) => (b.pop.v ?? 0) - (a.pop.v ?? 0) || a.i - b.i);
  });
}
/** Ékezet- és kis-nagybetűérzéketlen alak a kereséshez. */
const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let UNAMES: { key: string; /** a keresett nevek: a rövid és a felületen látható teljes név */ f: string[]; n: string; st: number; w: number; lv: Lv }[] | null = null;
/** Területi egységek keresése név szerint (tagállam, megye, település, iskolakörzet), a teljes és a rövid néven is; a találatok: pontos név, névkezdet, szint, népesség szerint. `st`: csak egy tagállam egységei (a darabszám vágása előtt szűr). */
export function searchUnits(q: string, n = 30, st?: number): { key: string; n: string; lv: Lv; lvHu: string; st: number; stHu: string }[] {
  if (!UNAMES) {
    UNAMES = D.stAll().map((s) => ({ key: 'st:' + s.i, f: [fold(s.hu), fold(s.en), fold(s.usps)], n: s.hu, st: s.i, w: 1e12, lv: 'st' as const })); const C = D.countyCols(), pn = D.placeNames(), ps = D.placeCol('st'), pp = D.placeCol('p25'), sn = D.schoolNames(), ss = D.schoolCol('st'), se = D.schoolCol('enr');
    C.short.forEach((x, i) => UNAMES!.push({ key: 'cty:' + i, f: [fold(x), fold(countyName(i))], n: countyName(i), st: C.st[i], w: C.pop20[i], lv: 'cty' })); pn.forEach((x, i) => { if (!D.placeIsOverlay(i)) UNAMES!.push({ key: 'pl:' + i, f: [fold(x)], n: x, st: ps[i], w: 1e9 + pp[i], lv: 'pl' }); }); sn.forEach((x, i) => UNAMES!.push({ key: 'sd:' + i, f: [fold(x)], n: x, st: ss[i], w: se[i], lv: 'sd' }));
  }
  const f = fold(q.trim()); if (f.length < 2) return []; const rank = (L: readonly string[]): number => { let b = 3; for (const x of L) b = Math.min(b, x === f ? 0 : x.startsWith(f) ? 1 : x.includes(f) ? 2 : 3); return b; };
  return UNAMES.flatMap((u) => { if (st !== undefined && u.st !== st) return []; const r = rank(u.f); return r < 3 ? [{ u, r }] : []; }).sort((a, b) => a.r - b.r || b.u.w - a.u.w).slice(0, n).map(({ u }) => ({ key: u.key, n: u.n, lv: u.lv, lvHu: LV_HU[u.lv], st: u.st, stHu: stateName(u.st) }));
}

// ================================================================ választások
export const DUE_HU: Readonly<Record<DueKind, string>> = {
  plan: 'új kongresszusi körzetbeosztás hatályba lépése', pend: 'a kezdőnap előtt eldőlt változás', term: 'hivatalba lépés', sess: 'az új törvényhozás megalakulása', pprim: 'elnöki előválasztás', prim: 'tagállami és kongresszusi előválasztás', prun: 'az előválasztás második fordulója', conv: 'elnökjelölő konvenció', gen: 'általános választás', runoff: 'második forduló', special: 'időközi vagy eltérő napú választás', local: 'helyi választás', cert: 'az eredmény hitelesítése', recount: 'újraszámlálás lezárása',
  ecmeet: 'az elektorok szavazása', eccount: 'az elektori szavazatok kongresszusi összeszámlálása', contingent: 'kongresszusi döntés az elnökről', inaug: 'elnöki beiktatás', fund: 'a szövetségi finanszírozás határideje', debt: 'az adósságplafon elérésének számított napja', census: 'népszámlálás', apport: 'a képviselőházi helyek újraelosztása', redist: 'körzetrajzolás', scterm: 'a Legfelsőbb Bíróság ülésszakának vége', rat: 'az alkotmánymódosítás megerősítési határideje', ballot: 'népszavazás',
};
/** `t`: az esemény vagy az érintett egység, `hu`: a tétel fajtája (azonos a címmel, ha nincs külön mondanivalója), `b`: a nap eredete (`pend`: a kezdőnap előtt eldőlt változás napja). */
export interface CalRow { d: number; k: DueKind; hu: string; t: string; lv: UsLevel; st: number; key: string; b: VBasis | 'pend' }
/** A finanszírozás és az adósságplafon napirendi tételei a kulcs végződése szerint; végződés nélkül maga a határidő áll. */
const STEP_DUE_HU: Readonly<Record<string, string>> = { 'fund:a': 'a következő szövetségi finanszírozás tárgyalásának kezdete', 'fund:c': 'az átmeneti szövetségi finanszírozás tárgyalása', 'fund:s': 'egyeztetés a kormányzati leállás lezárásáról', 'debt:p': 'az adósságplafon rendezésének tárgyalása', 'debt:b': 'egyeztetés az adósságplafon-válságról' };
/** Egy naptári kulcs szintje, tagállama és szövege. */
function calRow(us: UsState, w: World, [d, k, key]: readonly [number, DueKind, string]): CalRow {
  let lv: UsLevel = 'F', st = -1, t = '', hu = DUE_HU[k], b: CalRow['b'] = DATE_BASIS;
  if (k === 'prim' || k === 'prun' || k === 'sess' || k === 'local') { if (key.startsWith('pl:')) { const u = unitRef(w, key); lv = 'L'; st = u?.st ?? -1; t = u?.n ?? ''; } else { st = stOf(key.slice(0, 2)); lv = k === 'local' ? 'L' : 'S'; t = st >= 0 ? stateName(st) : ''; if (k === 'prim' && yearOf(d) % 2) hu = 'tagállami előválasztás'; } }
  else if (k === 'gen') { const y = yearOf(d); if (isPresYear(w, y)) hu = t = `elnökválasztás és általános választás (${y})`; else if (y % 2) { hu = t = `páratlan évi tagállami és helyi választások (${y})`; lv = 'S'; } else hu = t = `félidős általános választás (${y})`; }
  else if (k === 'pprim') { // a két párt külön napon is szavazhat; a jelölőgyűlés (caucus) nem előválasztás
    st = stOf(key.slice(5)); const L = us.el.nom.flatMap((n) => n.cal.filter((c) => c[0] === d && c[1] === st).map((c) => ({ p: partyTag(us, n.pa), c: c[3] === 'C' }))); t = `${stateName(st)}${L.length ? `: ${L.map((x) => x.p.n).join(' és ')}` : ''}`; if (L.length) hu = L.every((x) => x.c) ? 'elnökjelölési gyűlés (caucus)' : L.some((x) => x.c) ? L.map((x) => `${x.p.s}: ${x.c ? 'jelölőgyűlés (caucus)' : 'elnöki előválasztás'}`).join(', ') : 'elnöki előválasztás'; } else if (k === 'conv') t = partyTag(us, key.slice(5)).n; else if (k === 'redist') { st = stOf(key.slice(0, 2)); lv = 'S'; t = `${stateName(st)}, ${key.endsWith(':cd') ? 'kongresszusi körzetek' : key.endsWith(':su') ? 'felsőházi körzetek' : 'alsóházi körzetek'}`; }
  else if (k === 'special') { t = titleOf(us, key); lv = levelOf(key); st = PE.stOfOffice(key); if (D.fedSpecialElections().some((s) => s.key === key && s.day === d)) b = 'doc'; } else if (k === 'runoff' || k === 'recount' || k === 'cert') { const of = key.startsWith('ec:') ? 'P' : key.slice(0, Math.max(0, key.lastIndexOf('@'))); if (of) { t = titleOf(us, of); lv = levelOf(of); st = PE.stOfOffice(of); } }
  else if (k === 'term') { if (key.startsWith('app:')) { st = stOf(key.slice(4)); lv = 'S'; t = `${stateName(st)}: a kinevezett tisztségviselők új megbízatása`; } else { const L = us.nx.filter((e) => e.d === d); t = L.length === 1 ? titleOf(us, L[0].of) : L.length ? `${L.length} tisztség` : ''; if (L.length && L.every((e) => e.src === 'pend')) b = 'pend'; if (L.length && L.every((e) => !isBody(e.of) && levelOf(e.of) !== 'F')) lv = L.every((e) => levelOf(e.of) === 'L') ? 'L' : 'S'; } }
  else if (k === 'ballot') { const m = /^([A-Z]{2}):(.*)$/.exec(key), u = m ? null : unitRef(w, key.slice(0, key.lastIndexOf(':'))); if (m) { st = stOf(m[1]); lv = 'S'; t = `${stateName(st)}: ${us.st[st]?.bm.find((b) => b.id === m[2])?.t ?? 'tagállami népszavazás'}`; } else { lv = 'L'; st = u?.st ?? -1; t = `${u?.n ?? 'helyi egység'}: ${LO.pending(us).find((r) => key.endsWith(':' + r.id))?.t ?? 'helyi népszavazás'}`; } }
  else if (k === 'rat') t = us.evo.am.find((a) => a.id === key)?.t ?? ''; else if (k === 'pend') { b = 'pend'; const m = /^(out|lead):(?:([A-Z]+):)?([A-Z]{2}|\d+)/.exec(key), kd = m?.[2] ? PACK_KIND[m[2]] : undefined; if (m && /^\d/.test(m[3])) { const i = m[2] === 'M' ? D.placeIndexByGeoid(m[3]) : D.ctyIdx(m[3]); st = i < 0 ? -1 : (m[2] === 'M' ? D.placeCol('st') : D.countyCols().st)[i]; } else st = m ? stOf(m[3]) : -1; if (kd) lv = levelOf(kd === 'P' || kd === 'VP' ? kd : kd + ':x'); else if (st >= 0) lv = 'S'; t = m?.[1] === 'lead' ? `${stateName(st)}: a törvényhozás bejelentett vezetője` : `${kd ? OFFICE_KIND_HU[kd] : 'tisztség'}${inSt(st)}: megüresedés, a betöltő másik tisztségbe lép`; } else if (/^\d{4}/.test(key)) { if ((k === 'fund' || k === 'debt') && key[4] === ':') hu = STEP_DUE_HU[k + key.slice(4, 6)] ?? hu; else if (k === 'fund' && CG.budSrc(w, 'until') === 'doc') b = 'doc'; hu = t = `${hu} (${key.slice(0, 4)}${k === 'fund' || k === 'debt' ? '. pénzügyi év' : ''})`; }
  return { d, k, hu, t: t || hu, lv, st, key, b };
}
/** A modell naptára (legfeljebb 26 hónapra előre), szűrve; a hatályos szabályokból számolt napok. */
export function calendar(w: World, o: { from?: number; to?: number; k?: readonly DueKind[]; lv?: UsLevel; st?: number; n?: number } = {}): CalRow[] {
  return daily(w, `cal|${o.from ?? ''}|${o.to ?? ''}|${o.k?.join() ?? ''}|${o.lv ?? ''}|${o.st ?? ''}|${o.n ?? ''}`, (us) => dueList(us, o.from ?? w.day, o.to ?? Infinity, o.k).map((d) => calRow(us, w, d)).filter((r) => (!o.lv || r.lv === o.lv) && (o.st === undefined || r.st === o.st || r.st < 0)).slice(0, o.n ?? 400));
}
/** A következő rendes választások szintenként. `est`: az éves naptáron túli, a szabályból számolt nap. */
/** A modell naptárában kiszámolt napok eredete: a hatályos szabályból számolt becslés (a következő választások napja, a törvényhozás ülésszaka). */
export const DATE_BASIS: VBasis = 'est';
export interface NextRow { d: number; k: string; hu: string; lv: UsLevel; n?: number }
export function nextElections(w: World, key?: string): NextRow[] {
  return daily(w, 'next|' + (key ?? ''), (us) => {
    const o: NextRow[] = [], y = yearOf(w.day), add = (d: number, k: string, hu: string, lv: UsLevel, n?: number): void => { if (d > 0) o.push({ d, k, hu, lv, ...(n !== undefined ? { n } : {}) }); }, u = key ? unitRef(w, key) : null, st = u?.st ?? -1;
    let e = electionDay(y); if (y % 2 || w.day >= e) e = electionDay(y + (y % 2 ? 1 : 2)); let p = y; while (!isPresYear(w, p) || electionDay(p) <= w.day) { p++; if (p > y + 12) break; }
    if (!u || u.lv === 'us' || u.lv === 'st') add(electionDay(p), 'P', 'elnökválasztás', 'F');
    if (!u || u.lv === 'us') { add(e, 'H', 'képviselőházi választás (minden hely)', 'F', us.fed.hou.length); add(e, 'S', `szenátusi választás (${senateClass(yearOf(e))}. osztály)`, 'F', us.fed.sen.filter((s) => s.cl === senateClass(yearOf(e))).length); for (const s of us.fed.sen) if (s.sp !== undefined && s.sp > w.day) add(s.sp, 'S', `időközi szenátusi választás: ${stateName(s.st)}`, 'F'); const g = us.st.map((x, i) => (x.off.G ? nextRegular(w, OF.st('G', i), w.day) : 0)).filter((d) => d > 0), m = Math.min(...g); add(m, 'G', 'kormányzóválasztások', 'S', g.filter((d) => d === m).length); const L = us.st.flatMap((x) => x.leg.map((c) => c.up)).filter((d) => d > w.day), l = L.length ? Math.min(...L) : 0; add(l, 'LEG', 'tagállami törvényhozási választások (kamarák)', 'S', L.filter((d) => d === l).length); const M = us.loc.city.map((c) => c.up).filter((d) => d > w.day), q = M.length ? Math.min(...M) : 0; add(q, 'M', 'polgármester-választások a nagyvárosokban', 'L', M.filter((d) => d === q).length); }
    else {
      const of = u.lv === 'st' ? unitOffices(us, u) : u.lv === 'sd' ? [OF.school(u.i, 0)] : unitOffices(us, u); for (const x of of) if (x !== 'P' && x !== 'VP' && officeKind(w, x) === 'el') add(nextRegular(w, x, w.day), kindOf(x), u.lv === 'sd' ? 'iskolaszéki választás' : titleOf(us, x), levelOf(x));
      if (u.lv === 'st') { if (us.st[st].hs > 0) add(e, 'H', 'képviselőházi választás', 'F', us.st[st].hs); for (const c of us.st[st].leg) add(c.up, c.k === 'U' ? 'SU' : 'SL', `${chamberHu(st, c.k)}: választás`, 'S', c.up > 0 ? seatsUp(w, st, c.k, yearOf(c.up)).length : 0); for (let q = y; q <= y + 4; q++) { const d = localElectionDay(w, st, q); if (d > w.day) { add(d, 'LOC', 'helyi választási nap', 'L'); break; } } }
      if (u.lv === 'cty' && us.cty.bs[u.i]) add(nextRegular(w, OF.board(u.i, 0), w.day), 'CB', 'megyei testületi választás', 'L'); if (u.lv === 'pl' && us.loc.city[u.i]) add(nextRegular(w, OF.council(u.i, 0), w.day), 'CC', 'városi tanácsi választás', 'L');
    }
    return o.sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
  });
}

export const RACE_STAGE_HU: Readonly<Record<UsRace['stg'], string>> = { field: 'jelöltállítás', prim: 'előválasztás', prun: 'előválasztási második forduló', gen: 'általános választási kampány', run: 'második forduló', rec: 'újraszámlálás vagy jogvita', done: 'lezárva' };
const RATE_HU: Readonly<Record<string, string>> = { safe: 'biztos', likely: 'valószínű', lean: 'hajló', toss: 'nyílt verseny' };
/**
 * Jelölt. Valós jelöltnél csak a hivatalban lét és a választási eredmény áll. Ha a mezőnyben valós jelölt is van, a többi jelölt állása, ereje és kasszája (`s`, `q`, `m`) sem jelenik meg, és a verseny kilátása (`exp`, `rating`, `ratingP`) az egység
 * névtelen jelöltekkel várható különbsége (`nameless`), nem a mezőnyből számolt becslés: ebből valós személyről szóló előrejelzés nem olvasható ki.
 */
export interface CandView { h: PersonRef; p: PartyTag; also: PartyTag[]; inc?: 1; through?: 1; out?: number; cu?: string; q?: Val; m?: Val; /** állás a saját pártja jelöltjei között, csak az előválasztás végéig és legalább két induló mellett (elnökjelölésnél az országos állás) */ s?: Val; pr?: Val; g?: Val }
export interface RaceView { id: string; of: OfficeKey; title: string; lv: UsLevel; st: number; u: string; unit: string; day: number; pd?: number; prd?: number; rd?: number; stg: UsRace['stg']; stgHu: string; special?: 1; open?: 1; me?: 1; exp: Val; /** a kilátás az egység alapértéke, mert a mezőnyben valós jelölt is van */ nameless?: 1; rating: string; ratingHu: string; ratingP: PartyTag | null; rules: RaceRules; rulesB: RuleBases; c: CandView[]; rc?: { hu: string; from: number; due: number; m: number }; why: string[] }
function candView(us: UsState, c: UsCand, hide: boolean, np = false, stand = true): CandView {
  const real = PE.isReal(c.p), o: CandView = { h: personRef(us, c.p), p: partyTag(us, np ? NONPART : c.pa), also: (np ? [] : c.fu ?? []).map((f) => partyTag(us, f)) }; if (c.inc) o.inc = 1; if (c.w) o.through = 1; if (c.pr !== undefined) o.pr = val(c.pr, 'sim'); if (c.g !== undefined) o.g = val(c.g, 'sim');
  if (!real) { const cu = np ? undefined : curName(us, c.pa, c.cu); if (cu) o.cu = cu; if (c.out !== undefined) o.out = c.out; if (!hide) { o.q = val(c.q, 'sim'); o.m = val(c.m, 'sim'); if (stand && c.s !== undefined) o.s = val(c.s, 'sim'); } } return o;
}
const hasReal = (r: UsRace): boolean => r.c.some((c) => PE.isReal(c.p));
/** A verseny megjeleníthető kilátása (a `top[0]` javára): valós jelölt mellett az egység névtelen alapértéke. A szűrés és a sorrend is ezt használja. */
const outlookOf = (w: World, r: UsRace): number | undefined => (r.exp === undefined ? undefined : hasReal(r) ? Math.round(1e4 * VO.lean(w, r.u)) / 1e4 : r.exp);
/** Az állás pártonként adódik: csak az előválasztás végéig értelmes, és csak ott, ahol a pártnak több jelöltje van versenyben. Pártonkívüli versenyben a jelöltek rejtett pártköre szerint adódna, ezért ott sem jelenik meg. */
const standing = (r: UsRace, c: UsCand, np: boolean): boolean => !np && (r.stg === 'field' || r.stg === 'prim' || r.stg === 'prun') && c.out === undefined && r.c.filter((x) => x.pa === c.pa && x.out === undefined).length > 1;
/** A mezőny okai. Valós hivatalban lévőnél a motor távozási esélye nem jelenhet meg (valós személyről szóló előrejelzés volna), a ciklusszám pedig csak akkor, ha a megbízatásainak kezdete dokumentált. */
function raceWhy(w: World, us: UsState, r: UsRace): string[] {
  /* a motor száma a megszakítás nélküli ciklusoké: valós személynél csak akkor áll meg, ha a kezdetek dokumentáltak, és nincs korábbi, különálló megbízatása ugyanebben a tisztségben */
  const inc = r.c.find((c) => c.inc), hide = !!inc && PE.isReal(inc.p) && (!termsKnown(us, inc.p, kindOf(r.of)) || earlierTerms(w, inc.p, r.of, kindOf(r.of)) !== 0);
  return (r.why ?? []).map((x) => (/^semleges ciklusvégi távozás/.test(x) ? 'nyitott hely: a hivatalban lévő megbízatása a ciklus végén lejár' : /^\d+ ciklus után újra indul/.test(x) && hide ? 'a hivatalban lévő újra indul' : x));
}
const NAMELESS = 'Az egység várható különbsége névtelen jelöltekkel; a mezőnyben dokumentált valós személy is van, ezért a jelöltekhez kötött kilátás nem jelenik meg.';
function raceView(w: World, us: UsState, r: UsRace): RaceView {
  const hide = hasReal(r), rules = raceRules(w, r.of), np = !rules.partisan, exp = outlookOf(w, r), rt = exp === undefined ? '' : RA.rating(exp), side = rt.endsWith('0') ? 0 : rt.endsWith('1') ? 1 : -1, key = r.u.startsWith('cd0:') ? 'cd:' + r.u.slice(4) : r.u;
  const o: RaceView = { id: r.id, of: r.of, title: titleOf(us, r.of), lv: r.lv, st: r.st, u: key, unit: key === 'us' ? 'Egyesült Államok' : unitRef(w, key)?.n ?? titleOf(us, r.of), day: r.day, stg: r.stg, stgHu: RACE_STAGE_HU[r.stg], exp: val(exp, leanBasis(us), hide ? { note: NAMELESS } : undefined), ...(hide ? { nameless: 1 as const } : {}), rating: rt, ratingHu: rt ? RATE_HU[rt.replace(/[01]$/, '')] : 'nincs besorolás', ratingP: side < 0 ? null : partyTag(us, us.env.top[side === 0 ? 0 : 1]), rules, rulesB: raceRulesBasis(w, r.of), c: r.c.map((c) => candView(us, c, hide, np, standing(r, c, np))), why: raceWhy(w, us, r) };
  if (r.pd) o.pd = r.pd; if (r.prd) o.prd = r.prd; if (r.rd) o.rd = r.rd; if (r.sp) o.special = 1; if (r.open) o.open = 1; if (r.me) o.me = 1; if (r.rc) o.rc = { hu: { auto: 'kötelező újraszámlálás', req: 'kért újraszámlálás', suit: 'választási jogvita' }[r.rc.k], from: r.rc.from, due: r.rc.due, m: r.rc.m }; return o;
}
/** Névvel követett versenyek, szűrve; a legközelebbi szavazás elöl, azon belül a szorosabb. */
export function races(w: World, o: { lv?: UsLevel; st?: number; k?: string; close?: number; n?: number } = {}): RaceView[] {
  return slowly(w, `races|${o.lv ?? ''}|${o.st ?? ''}|${o.k ?? ''}|${o.close ?? ''}|${o.n ?? ''}`, (us) => us.el.races.filter((r) => (!o.lv || r.lv === o.lv) && (o.st === undefined || r.st === o.st) && (!o.k || kindOf(r.of) === o.k)).map((r) => ({ r, x: Math.abs(outlookOf(w, r) ?? 1) })).filter(({ r, x }) => o.close === undefined || (r.exp !== undefined && x <= o.close)).sort((a, b) => a.r.day - b.r.day || a.x - b.x || (a.r.id < b.r.id ? -1 : 1)).slice(0, o.n ?? 250).map(({ r }) => raceView(w, us, r)));
}
export function raceSheet(w: World, id: string): RaceView | null { const us = usOf(w), r = RA.raceById(us, id); return r ? raceView(w, us, r) : null; }

/** Elnökjelölési folyamat egy pártban (a jelöltek kitalált személyek). */
export interface NominationView { p: PartyTag; y: number; stg: string; stgHu: string; need: number; total: number; left: number; conv: number; c: (CandView & { del: number; won: number })[]; cal: { d: number; st: number; hu: string; del: number; kHu: string; alHu: string }[]; nom?: PersonRef; vp?: PersonRef; ballots?: number; why: string[] }
export function nominations(w: World): NominationView[] {
  return slowly(w, 'noms', (us) => [...us.el.nom].sort((a, b) => b.y - a.y || (a.pa < b.pa ? -1 : 1)).map((n) => { const left = n.cal.reduce((s, c) => s + c[2], 0), got = n.c.reduce((s, c) => s + c.del, 0), o: NominationView = { p: partyTag(us, n.pa), y: n.y, stg: n.stg, stgHu: { inv: 'előkészületek (láthatatlan előválasztás)', prim: 'előválasztási időszak', conv: 'konvenció', done: 'lezárva' }[n.stg], need: n.need, total: got + left, left, conv: n.conv, c: n.c.map((c) => ({ ...candView(us, c, n.c.some((x) => PE.isReal(x.p))), del: c.del, won: c.st.length })).sort((a, b) => b.del - a.del || (b.s?.v ?? 0) - (a.s?.v ?? 0)), cal: n.cal.map((c) => ({ d: c[0], st: c[1], hu: stateName(c[1]), del: c[2], kHu: c[3] === 'C' ? 'jelölőgyűlés' : 'előválasztás', alHu: c[4] === 'w' ? 'a győztes mindent visz' : c[4] === 'm' ? 'vegyes elosztás' : 'arányos elosztás' })), why: n.why ?? [] }; if (n.nom) o.nom = personRef(us, n.nom); if (n.vp) o.vp = personRef(us, n.vp); if (n.ball) o.ballots = n.ball; return o; }));
}
/** Az Elektori Kollégium térképe és táblája. `exp`: a mai várakozás névtelen jelöltekkel; `last`: a legutóbbi szimulált elnökválasztás eljárása; `doc`: a legutóbbi dokumentált választás. */
export interface CollegeRow { st: number; hu: string; ev: number; p: PartyTag; m: Val; split?: { p: PartyTag; n: number }[]; disp?: 1 }
export interface CollegeView {
  n: number; need: number; compact: { ev: number; on: boolean; st: string[]; /** a tagság eredete: a tagállami szabálycellák, illetve a szimulációban elfogadott csatlakozás vagy kilépés */ b: VBasis }; mode: RuleRow; exp: { rows: CollegeRow[]; ev: SeatCount[]; b: VBasis };
  last?: { y: number; d: number; stg: string; stgHu: string; rows: CollegeRow[]; ev: SeatCount[]; pv: { p: PartyTag; x: Val }[]; tickets: { p: PartyTag; pres: PersonRef; vp: PersonRef }[]; win: PartyTag | null; faithless: number; objections: number; why: string[]; b: 'sim' };
}
const EC_STAGE_HU: Readonly<Record<string, string>> = { count: 'összesítés', cert: 'hitelesítés', meet: 'az elektorok szavazása előtt', jan6: 'a kongresszusi összeszámlálás előtt', cont: 'kongresszusi döntés', done: 'lezárva' };
/** Egy egység elektorainak száma a megadott napon tartott választáson: az elfogadott, a következő Kongresszustól hatályos elosztás a hatályba lépése előtti választáson már számít (az elect-federal.ts szabálya). */
const evAt = (w: World, us: UsState, st: number, day: number): number => { const u = us.st[st], nx = us.geo.nx; return u.k === 'dc' ? fedNum(w, 'ec.dc') : u.k !== 'state' ? 0 : u.evN !== undefined && nx && day >= nx.from ? u.evN : u.ev; };
export function electoralCollege(w: World): CollegeView {
  return slowly(w, 'college', (us) => {
    const c = college(w), q = compact(w), top = us.env.top, L = layer(w, 'st', 'lean')!, CD = layer(w, 'cd', 'lean')!, off = cdOff(planAt(us, w.day)), B = leanBasis(us), sum: Record<string, number> = {}, rows: CollegeRow[] = [];
    us.st.forEach((_u, st) => { const ev = evAt(w, us, st, w.day); if (!(ev > 0)) return; const l = L.v[st], s = [(1 + l) / 2, (1 - l) / 2], cds: number[][] = []; for (let i = off[st]; i < off[st + 1]; i++) cds.push([(1 + CD.v[i]) / 2, (1 - CD.v[i]) / 2]); const a = allotElectors(String(stRule(w, st, 'ec.alloc')), ev, s, cds), r: CollegeRow = { st, hu: stateName(st), ev, p: partyTag(us, top[l >= 0 ? 0 : 1]), m: val(Math.abs(l), B) }; a.forEach((n, i) => { if (n) sum[top[i]] = (sum[top[i]] ?? 0) + n; }); if (a[0] && a[1]) r.split = a.map((n, i) => ({ p: partyTag(us, top[i]), n })); rows.push(r); });
    const o: CollegeView = { n: c.n, need: c.need, compact: { ev: q.ev, on: q.on, st: q.st.map(stateName), b: us.st.map((u, i) => (u.k === 'terr' ? 'doc' : cellBasis(w, i, 'npv'))).reduce<VBasis>(worst, 'doc') }, mode: ruleRow(w, us, -1, 'ec.mode'), exp: { rows, ev: countRows(us, sum, B), b: B } }, e = us.el.ec;
    if (e) { const rs: CollegeRow[] = []; e.stv.forEach(([p, m], st) => { if (!p) return; const sp = e.sev?.[st], r: CollegeRow = { st, hu: stateName(st), ev: evAt(w, us, st, e.d), p: partyTag(us, p), m: val(m, 'sim') }; if (sp) { r.split = keys(sp).map((k) => ({ p: partyTag(us, k), n: sp[k] })); r.ev = r.split.reduce((s, x) => s + x.n, 0); } if (e.disp?.includes(st)) r.disp = 1; rs.push(r); }); o.last = { y: e.y, d: e.d, stg: e.stg, stgHu: EC_STAGE_HU[e.stg], rows: rs, ev: countRows(us, e.ev, 'sim'), pv: keys(e.pv).map((p) => ({ p: partyTag(us, p), x: val(e.pv[p], 'sim') })).sort((a, b) => (b.x.v ?? 0) - (a.x.v ?? 0)), tickets: e.tk.map((t) => ({ p: partyTag(us, t.pa), pres: personRef(us, t.p), vp: personRef(us, t.vp) })), win: e.win ? partyTag(us, e.win) : null, faithless: e.faith ?? 0, objections: e.obj ?? 0, why: e.why, b: 'sim' }; }
    return o;
  });
}
/** Dokumentált elnökválasztás az Elektori Kollégiumban (1789–2024): jelöltek, elektorok, tagállamok. `null`: nincs ilyen év. */
export function collegeHistory(year: number): { y: number; n: number; need: number; byHu: string; c: { n: string; party: string; ev: number; win?: 1 }[]; rows: { st: number; hu: string; ev: number; votes: [string, number][]; m: Val }[]; b: 'doc'; g: D.Grade } | null {
  const e = D.ecElection(year); if (!e) return null; return { y: e.year, n: e.electors, need: e.majority, byHu: e.decidedBy === 'E' ? 'az elektorok döntöttek' : e.decidedBy === 'H' ? 'a Képviselőház döntött' : 'választási bizottság döntött', c: e.candidates.map((c, i) => ({ n: c.name, party: D.partyCode(c.party)?.hu ?? 'nincs dokumentált adat', ev: c.ev, ...(i === e.winner ? { win: 1 as const } : {}) })), rows: e.states.map((s) => { const p = D.presYears().includes(year) ? D.presState(year, s.s) : undefined; return { st: s.s, hu: stateName(s.s), ev: s.ev, votes: s.votes.map(([i, n]): [string, number] => [e.candidates[i].name, n]), m: p ? val((p.d - p.r) / p.t, 'doc', { g: colSrc('elections', 'pres.d').g, y: year, note: 'a demokrata és a republikánus jelölt különbsége' }) : val<number>(null, 'none') }; }), b: 'doc', g: colSrc('elections', 'ec.sv').g };
}
export const ecHistoryYears = (): number[] => D.ecYears();

/** Lezárt szimulált eredmény. */
export interface ResultRow { d: number; of: OfficeKey; title: string; lv: UsLevel; st: number; w: PersonRef; p: PartyTag; sh: { p: PartyTag; x: Val }[]; m: Val; to: Val; incHu: string; flip?: { from: PartyTag; to: PartyTag }; special?: 1; runoff?: 1; recount?: 1; why: string[] }
const INC_HU: Readonly<Record<string, string>> = { w: 'a hivatalban lévő nyert', l: 'a hivatalban lévő alulmaradt', o: 'nyitott hely' };
function resultRow(us: UsState, r: UsResult): ResultRow {
  const h = personRef(us, r.w); if (r.wn && !PE.isReal(r.w) && !PE.person(us, r.w)) h.n = r.wn; const o: ResultRow = { d: r.d, of: r.of, title: titleOf(us, r.of), lv: r.lv, st: r.st, w: h, p: partyTag(us, r.wp), sh: r.sh.map(([p, x]) => ({ p: partyTag(us, p), x: val(x, 'sim') })), m: val(r.m, 'sim'), to: val(r.to, r.to > 0 ? 'sim' : 'none'), incHu: r.inc ? INC_HU[r.inc] : '', why: r.why };
  if (r.flip) o.flip = { from: partyTag(us, r.flip[0]), to: partyTag(us, r.flip[1]) }; if (r.sp) o.special = 1; if (r.run) o.runoff = 1; if (r.rc) o.recount = 1; return o;
}
/** A megőrzött lezárt eredmények (a régiek közül csak a fordulatok maradnak meg), a legfrissebb elöl. */
export function results(w: World, o: { y?: number; lv?: UsLevel; st?: number; k?: string; flip?: boolean; n?: number } = {}): ResultRow[] {
  return slowly(w, `res|${o.y ?? ''}|${o.lv ?? ''}|${o.st ?? ''}|${o.k ?? ''}|${o.flip ? 1 : ''}|${o.n ?? ''}`, (us) => [...us.el.res].reverse().filter((r) => (o.y === undefined || yearOf(r.d) === o.y) && (!o.lv || r.lv === o.lv) && (o.st === undefined || r.st === o.st) && (!o.k || kindOf(r.of) === o.k) && (!o.flip || r.flip)).slice(0, o.n ?? 200).map((r) => resultRow(us, r)));
}
function unitResults(us: UsState, u: UnitRef): ResultRow[] { const of = new Set(unitOffices(us, u)); if (u.lv === 'us') return []; return [...us.el.res].reverse().filter((r) => of.has(r.of) || (u.lv === 'st' && r.st === u.i && r.lv !== 'L')).slice(0, 12).map((r) => resultRow(us, r)); }
/** Egy választási nap összesítése. Dokumentált sornál (`b` = `doc` vagy `est`) csak az adatcsomagban szereplő mezők állnak. */
export interface CycleRow { y: number; d: number; k: 'pres' | 'mid' | 'odd' | 'sp'; kHu: string; b: VBasis; h?: SeatCount[]; s?: SeatCount[]; hv?: { p: PartyTag; x: Val }[]; ev?: SeatCount[]; pv?: { p: PartyTag; x: Val }[]; win?: { n: string; tag: PersonRef['tag'] }; gov?: SeatCount[]; ch?: SeatCount[]; tri?: SeatCount[]; to?: Val; flips?: { h: number; s?: number; gov?: number; ch?: number }; inc?: { hRan: number; hWon: number; sRan?: number; sWon?: number; b: VBasis }; open?: number; close?: number; unc?: number; enp?: Val; why: string[]; note?: string }
const CYCLE_HU = { pres: 'elnökválasztási év', mid: 'félidős választás', odd: 'páratlan évi választás', sp: 'időközi választás' } as const;
const shares = (us: UsState, o: Record<string, number> | undefined): { p: PartyTag; x: Val }[] | undefined => o && keys(o).filter((k) => o[k] > 0.0005).map((k) => ({ p: partyTag(us, k), x: val(o[k], 'sim') })).sort((a, b) => (b.x.v ?? 0) - (a.x.v ?? 0));
function simCycle(us: UsState, c: UsCycle): CycleRow {
  const o: CycleRow = { y: c.y, d: c.d, k: c.k, kHu: CYCLE_HU[c.k], b: 'sim', why: c.why ?? [] }; if (c.h) o.h = countRows(us, c.h, 'sim'); if (c.s) o.s = countRows(us, c.s, 'sim'); const hv = shares(us, c.hv), pv = shares(us, c.pv); if (hv) o.hv = hv; if (c.ev) o.ev = countRows(us, c.ev, 'sim'); if (pv) o.pv = pv; if (c.pw) { const p = personRef(us, c.pw); o.win = { n: p.n, tag: p.tag }; }
  if (c.gov) o.gov = countRows(us, c.gov, 'sim'); if (c.ch) o.ch = countRows(us, c.ch, 'sim'); if (c.tri) o.tri = countRows(us, c.tri, 'sim'); if (c.to !== undefined) o.to = val(c.to, 'sim'); if (c.fl) o.flips = { h: c.fl[0], s: c.fl[1], gov: c.fl[2], ch: c.fl[3] }; if (c.inc) o.inc = { hRan: c.inc[0], hWon: c.inc[1], sRan: c.inc[2], sWon: c.inc[3], b: 'sim' }; if (c.open !== undefined) o.open = c.open; if (c.close !== undefined) o.close = c.close; if (c.unc !== undefined) o.unc = c.unc; if (c.enp !== undefined) o.enp = val(c.enp, 'sim'); return o;
}
/** A szimulált választási napok (a legfrissebb elöl) és külön a dokumentált kongresszusi és elnökválasztások (1976–2026). */
export function cycles(w: World): { sim: CycleRow[]; doc: CycleRow[]; midterm?: number } {
  return slowly(w, 'cycles', (us) => {
    const id = (code: string): PartyId => us.par.find((p) => p.code === code)?.id ?? UNKNOWN, dd = id('D'), rr = id('R'), n = (d: number, r: number, o: number, b: VBasis): SeatCount[] => countRows(us, { [dd]: d, [rr]: r, '': o }, b), T = new Map(D.turnout().map((t) => [t.year, t]));
    const doc = D.congressYears().map((y): CycleRow => { const a = D.houseAggregate(y)!, s = D.senateAggregate(y), e = y % 4 === 0 ? D.ecElection(y) : undefined, t = T.get(y), v = a.votesTotal, Y: VBasis = y >= 2002 ? 'doc' : 'est', o: CycleRow = { y, d: electionDay(y), k: y % 4 === 0 ? 'pres' : 'mid', kHu: CYCLE_HU[y % 4 === 0 ? 'pres' : 'mid'], b: Y, h: n(a.D, a.R, a.O, Y), hv: [{ p: partyTag(us, dd), x: val(a.votesD / v, Y, { y }) }, { p: partyTag(us, rr), x: val(a.votesR / v, Y, { y }) }], flips: { h: a.flips, ...(s ? { s: s.flips } : {}) }, inc: { hRan: a.incRan, hWon: a.incWon, ...(s ? { sRan: s.incRan, sWon: s.incWon } : {}), b: a.incDocumented ? 'doc' : 'est' }, open: a.open, close: a.within5, unc: a.noMajor, why: [], note: 'A szenátusi összetétel nem része a táblának; 1976 és 2000 között a pártok adatai részben becsült pártcímkékből állnak (vegyes állapotú sor), és az újraosztás utáni években a pártot váltó helyek száma felülbecsült.' }; if (e) { const by: Record<string, number> = {}; e.candidates.forEach((c) => { const k = c.party === 'D' ? dd : c.party === 'R' ? rr : ''; by[k] = (by[k] ?? 0) + c.ev; }); o.ev = countRows(us, by, 'doc'); o.win = { n: e.candidates[e.winner].name, tag: 'valós' }; } if (t) o.to = packVal(t.pctOfVap / 100, 'elections', 'turn.p', { y }); return o; });
    const H = D.house2026(), S = D.senate2026Totals(), gg = D.governors2026().filter((x) => x.kind === 's'); doc.push({ y: 2026, d: electionDay(2026), k: 'mid', kHu: CYCLE_HU.mid, b: 'doc', h: n(H.seats[0], H.seats[1], 0, 'doc'), s: n(S.comp27[0], S.comp27[1], S.comp27[2], 'doc'), hv: [{ p: partyTag(us, dd), x: val(H.share[0] / 1000, 'doc', { g: 't' }) }, { p: partyTag(us, rr), x: val(H.share[1] / 1000, 'doc', { g: 't' }) }], to: val(H.turnout / 1000, 'doc', { g: 't', y: 2026, note: 'a választásra jogosultak arányában' }), flips: { h: H.seats[0] - D.houseAggregate(2024)!.D, s: D.senate2026().filter((x) => x.flip).length, gov: gg.filter((x) => x.flip).length }, why: [], note: 'Előzetes eredmény harmadlagos forrásból; a képviselőházi fordulat a pártok helyszámának nettó változása.' });
    const o: ReturnType<typeof cycles> = { sim: [...us.el.hist].reverse().map((c) => simCycle(us, c)), doc: doc.reverse() }, m = midtermLoss(us); if (m !== undefined) o.midterm = m; return o;
  });
}
/** Egy szimulált ciklus részletei: összesítés, a nap megőrzött eredményei, tagállamonkénti elnöki különbség. */
export function cycleSheet(w: World, y: number): { c: CycleRow; res: ResultRow[]; st: { st: number; hu: string; m: Val }[] } | null { return slowly(w, 'cycle|' + y, (us) => { const c = cycleOf(us, y); if (!c) return null; const a = c.stm ? decQ('cyc.stm', c.stm) : null; return { c: simCycle(us, c), res: results(w, { y }), st: a ? [...a].map((m, st) => ({ st, hu: stateName(st), m: val(m, 'sim', { note: 'a két nagy tömb különbsége' }) })) : [] }; }); }
/** A szimulációban megválasztott, de még hivatalba nem lépett tisztségviselők a megadott fajtákból (`H`, `S`, `G`), tisztségkulcs szerint. Az újraszámlálásra vagy második fordulóra váró helyek nincsenek köztük: azok a `races` soraiban állnak. */
export interface ElectRow { of: OfficeKey; k: string; st: number; /** a körzet, illetve az osztály száma; egyszemélyes tisztségnél 0 */ i: number; d: number; h: PersonRef; p: PartyTag; m: Val }
export function winnersElect(w: World, kinds: readonly string[] = ['H', 'S', 'G']): ElectRow[] {
  return slowly(w, 'elected|' + kinds.join(), (us) => us.nx.filter((e) => e.by === 'el' && e.src === 'sim' && !isBody(e.of) && kinds.includes(kindOf(e.of))).map((e) => { const r = parseOffice(e.of); return { of: e.of, k: r.k, st: r.st, i: Math.max(0, r.i), d: e.d, h: personRef(us, e.h), p: partyTag(us, e.p), m: val(e.m, 'sim') }; }).sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.st - b.st || a.i - b.i)));
}
/** A megőrzött (legfeljebb két) képviselőházi választás különbségei helyenként, a választás napján érvényes helysorrendben (tagállam, körzetszám); előjelesen, a legnagyobb két párt közül az elsőnek (`partySystem().top[0]`) a javára. */
export function houseMargins(w: World): { y: number; m: Float64Array }[] { return slowly(w, 'hm', (us) => (us.el.hm ?? []).map((h) => ({ y: h.y, m: decQ('el.hm', h.m) }))); }
/** Egy tagállam népszámlálási régiója (1 Északkelet, 2 Középnyugat, 3 Dél, 4 Nyugat; 0: terület) és angol neve: dokumentált adat. */
export function stateRegion(st: number): { k: number; hu: string; en: string } { const u = D.stateUnits()[st]; return { k: u?.region ?? 0, hu: D.REGION_HU[u?.region ?? 0], en: u?.name ?? '' }; }
/** A 2026-os dokumentált (harmadlagos, előzetes) eredmények versenyenként és a félidős választások mérlege 1946-tól. */
export function documented2026(): { senate: { st: number; hu: string; cls: number; special: boolean; winner: string; party: string; x: Val; m: Val; flip: boolean }[]; governors: { st: number; hu: string; winner: string; party: string; x: Val; m: Val; flip: boolean }[]; midterms: { y: number; party: string; h: Val; s: Val }[] } {
  const hu = (c: string): string => D.partyCode(c)?.hu ?? 'nincs dokumentált adat', S = (v: number, t: string): Val => packVal(v, 'elections', t, { y: 2026, neg: 1 }), M = D.midterms();
  return { senate: D.senate2026().map((r) => ({ st: r.s, hu: stateName(r.s), cls: r.cls, special: r.special, winner: r.winner, party: hu(r.party), x: S(r.pct / 100, 'y26.sen.p'), m: S((r.pct - r.runnerUpPct) / 100, 'y26.sen.p'), flip: r.flip })), governors: D.governors2026().map((r) => ({ st: r.s, hu: stateName(r.s), winner: r.winner, party: hu(r.party), x: S(r.pct / 100, 'y26.gov.p'), m: S((r.pct - r.runnerUpPct) / 100, 'y26.gov.p'), flip: r.flip })), midterms: M.map((m) => ({ y: m.year, party: hu(m.party), h: packVal(m.house, 'elections', 'mid.hc', { y: m.year, neg: 1 }), s: packVal(m.senate, 'elections', 'mid.sc', { y: m.year, neg: 1 }) })) };
}

/** Dokumentált kongresszusi eredmények versenyenként egy évre (Képviselőház 2012–2024, Szenátus 2012–2024): győztes párt, a két nagy párt különbsége, fordulat. */
export const docRaceYears = (): number[] => D.houseCycles();
export function documentedRaces(year: number, st?: number): { ch: 'H' | 'S'; st: number; title: string; party: string; held: string; m: Val; flip: boolean; inc: string; special?: 1 }[] {
  const o: ReturnType<typeof documentedRaces> = [], hu = (c: string): string => D.partyCode(c)?.hu ?? 'nincs dokumentált adat', m = (r: D.RaceRow, t: string): Val => { if (!(r.t > 0)) return val<number>(null, 'none'); const c = colSrc('elections', t); return val((r.d - r.r) / 1000, 'doc', { g: c.g, src: c.src, y: year, note: r.firstRound ? 'az első kör eredménye; a demokrata és a republikánus jelölt különbsége' : 'a demokrata és a republikánus jelölt különbsége' }); }, inc = (r: D.RaceRow): string => (r.incRan ? (r.incWon ? INC_HU.w : INC_HU.l) : INC_HU.o);
  for (let s = 0; s < D.STATE_UNITS; s++) { if (st !== undefined && s !== st) continue; const g = D.houseSeatRange(year, s); if (g) for (let k = 0; k < g[1]; k++) { const r = D.houseSeat(year, g[0] + k); if (r) o.push({ ch: 'H', st: s, title: g[1] === 1 ? `képviselő, ${stateName(s)}` : `képviselő, ${stateName(s)} ${k + 1}. körzete`, party: hu(r.w), held: hu(r.held), m: m(r, 'house.d'), flip: r.w !== r.held, inc: inc(r) }); } }
  for (const r of D.senateRaces(year)) if (st === undefined || r.s === st) o.push({ ch: 'S', st: r.s, title: `szenátor, ${stateName(r.s)} (${r.cls}. osztály)`, party: hu(r.w), held: hu(r.held), m: m(r, 'senate.d'), flip: r.w !== r.held, inc: inc(r), ...(r.special ? { special: 1 as const } : {}) }); return o;
}

// ================================================================ pártok
/** Egy áramlat: súlya az előválasztási szavazók, a kitalált tisztségviselők között és a programra gyakorolt befolyása, iránya, vezető alakja (mindig kitalált). */
export interface CurrentView { id: string; n: string; wb: Val; wo: Val; w: Val; pos: { axis: string; x: Val }[]; sty: { axis: string; x: Val }[]; main: Val; mom: Val; head: PersonRef | null; since: number; end?: number; lost: number; members: { h: number; s: number } }
export interface PartyRow { p: PartyTag; real: boolean; since: number; end?: number; into?: PartyTag; from?: PartyTag; only?: string; vote: Val; exp: Val; org: Val; dis: Val; main: Val; seats: { h: number; s: number; gov: number; ch: number; tri: number; leg: number; b: VBasis }; cur: { n: string; w: Val }[] }
function legSeatsBy(us: UsState): Record<string, number> { const o: Record<string, number> = {}; for (const u of us.st) for (const c of u.leg) { const t = tally(us, c.p); for (const p of keys(t.seats)) o[p] = (o[p] ?? 0) + t.seats[p]; } return o; }
/** A pártok: élők a várható országos arány szerint, utánuk a megszűntek. */
export function parties(w: World): PartyRow[] {
  return slowly(w, 'parties', (us) => {
    const H = SE.tallyFed(us, 'H'), S = SE.tallyFed(us, 'S'), T = SE.tallyStates(us), L = legSeatsBy(us), nat = us.par.filter((p) => p.end === undefined && p.only === undefined), e = VO.baseline(w, 'us', nat.map((p) => p.id), 'pres').s, M = after(us, 'm', 'est'), A = after(us, 'm', 'asm'), voted = us.el.hist.some((c) => c.hv), sb = [heldBasis(us, 'H'), heldBasis(us, 'S'), heldBasis(us, 'G'), legBasis(us)].reduce(worst);
    return us.par.map((p): PartyRow => { const i = nat.indexOf(p), o: PartyRow = { p: partyTag(us, p.id), real: p.real === 1, since: p.since, vote: val(p.v, voted ? 'sim' : 'est'), exp: i < 0 ? val<number>(null, 'none') : val(e[i], leanBasis(us)), org: val(p.org, M), dis: val(p.dis, A), main: val(PA.mainAxis(p.pos), A), seats: { h: H.seats[p.id] ?? 0, s: S.seats[p.id] ?? 0, gov: T.gov[p.id] ?? 0, ch: T.ch[p.id] ?? 0, tri: T.tri[p.id] ?? 0, leg: L[p.id] ?? 0, b: sb }, cur: PA.currents(p).map((c) => ({ n: c.n, w: val(c.w, M) })).sort((a, b) => (b.w.v ?? 0) - (a.w.v ?? 0)) }; if (p.end !== undefined) o.end = p.end; if (p.into) o.into = partyTag(us, p.into); if (p.from) o.from = partyTag(us, p.from); if (p.only !== undefined) o.only = stateName(p.only); return o; }).sort((a, b) => Number(a.end !== undefined) - Number(b.end !== undefined) || (b.exp.v ?? 0) - (a.exp.v ?? 0) || (b.vote.v ?? 0) - (a.vote.v ?? 0) || (a.p.id < b.p.id ? -1 : 1));
  });
}
/** Egy párt lapja: program, áramlatok, tagállami szervezetek eltérése, választói csoportok, események. */
export interface PartySheet { row: PartyRow; pos: { axis: string; x: Val }[]; sty: { axis: string; x: Val }[]; currents: CurrentView[]; orgs: { st: number; hu: string; s: Val; div: Val; top: string }[]; groups: { hu: string; x: Val }[]; /** a párt legutóbbi hivatalos elnök- és alelnökjelöltje, amíg a jelölési folyamat nyilvántartásban van */ nominee: { p: PersonRef; vp: PersonRef } | null; log: LogRow[] }
export function partySheet(w: World, id: PartyId): PartySheet | null {
  return slowly(w, 'party|' + id, (us) => {
    const p = us.par.find((x) => x.id === id); if (!p) return null; const A = after(us, 'm', 'asm'), M = after(us, 'm', 'est'), axes = (a: readonly number[], n: readonly string[]): { axis: string; x: Val }[] => n.map((axis, i) => ({ axis, x: val(a[i], A) })), cnt = (cu: string, L: readonly { h: Pid; p: PartyId }[]): number => L.filter((s) => s.p === id && s.h && !PE.isReal(s.h) && memberCur(us, s.h) === cu).length;
    const live = p.end === undefined && (p.only === undefined); return {
      row: parties(w).find((x) => x.p.id === id)!, pos: axes(p.pos, AXES_HU), sty: axes(p.sty, STYLES_HU),
      currents: [...p.cur].sort((a, b) => Number(a.end !== undefined) - Number(b.end !== undefined) || b.w - a.w).map((c) => { const o: CurrentView = { id: c.id, n: c.n, wb: val(c.wb, M), wo: val(c.wo, M), w: val(c.w, M), pos: axes(c.pos, AXES_HU), sty: axes(c.sty, STYLES_HU), main: val(PA.mainAxis(c.pos), A), mom: val(c.mom, A), head: c.head ? personRef(us, c.head) : null, since: c.since, lost: c.lost ?? 0, members: { h: cnt(c.id, us.fed.hou), s: cnt(c.id, us.fed.sen) } }; if (c.end !== undefined) o.end = c.end; return o; }),
      orgs: us.st.map((u, st) => ({ u, st })).filter(({ u }) => u.org[id]).map(({ u, st }) => { const mix = PA.stateMix(us, st, id); let b = 0; mix.forEach((x, i) => { if (x > mix[b]) b = i; }); return { st, hu: stateName(st), s: val(u.org[id].s, M), div: val(PA.dist(PA.statePos(us, st, id), p.pos), M), top: p.cur[b]?.n ?? '' }; }).sort((a, b) => (b.div.v ?? 0) - (a.div.v ?? 0) || a.st - b.st),
      groups: live && us.x?.voters?.E[id] ? VO.groupSupport(w, 'us', id).map((x, i) => ({ hu: VO.GROUPS[i].hu, x: val(x, leanBasis(us)) })) : [], nominee: nomineeOf(us, 'P', id) ? { p: personRef(us, nomineeOf(us, 'P', id)), vp: personRef(us, nomineeOf(us, 'VP', id)) } : null, log: logView(w, { party: id, n: 60 }).rows,
    };
  });
}
/** A pártrendszer mutatói. */
export function partySystem(w: World): { enpVotes: Val; enpSeats: Val; polar: Val; pid: Val; demand: Val; live: number; permissive: Val; history: { y: number; enp: Val }[]; env: { d: number; lead: number; ap: number }[]; top: [PartyTag, PartyTag]; events: LogRow[] } {
  return slowly(w, 'psys', (us) => { const c = [...us.el.hist].reverse().find((x) => x.enp !== undefined), t = SE.tallyFed(us, 'H'), A = after(us, 'm', 'asm'), H = us.el.hist.filter((x) => x.enp !== undefined); return { enpVotes: val(c?.enp, c ? 'sim' : 'none'), enpSeats: val(enp(keys(t.seats).map((k) => t.seats[k])), heldBasis(us, 'H')), polar: val(PA.polarisation(us), A), pid: val(us.env.pid, A), demand: val(VO.demand(us), A), live: PA.live(us).length, permissive: val(PA.permissive(w), 'asm'), history: H.map((x) => ({ y: x.y, enp: val(x.enp, 'sim') })), env: us.env.h.map(([d, lead, ap]) => ({ d, lead, ap })), top: [partyTag(us, us.env.top[0]), partyTag(us, us.env.top[1])], events: logView(w, { k: 'party', n: 60 }).rows }; });
}

// ================================================================ személyek
/** Egy naplóbejegyzés megjelenítendő szövege, okai és következményei (a helyőrzők feloldásával), a forrásjelöléssel. */
export function entryText(us: UsState, e: UsEntry): { t: string; why: string[]; fx: string[]; src: string } {
  const f = (s: string): string => render(s, e, (p) => nameOr(us, p, 'egy korábbi tisztségviselő') + (PE.person(us, p)?.fic ? FIC_MARK : ''), (of) => titleOf(us, of)); return { t: f(e.t), why: e.why.map(f), fx: (e.fx ?? []).map(f), src: SRC_HU[e.src] };
}
/** A pályaállomások jeleinek szövege. */
const STATION_HU: Readonly<Record<string, string>> = { E: 'megválasztották', R: 'újraválasztották', A: 'kinevezték', C: 'megerősítették a tisztségében', D: 'alulmaradt az általános választáson', P: 'alulmaradt az előválasztáson', N: 'jelölt lett', T: 'megbízatása lejárt', X: 'távozott hivatalából', S: 'utódlás útján hivatalba lépett', W: 'pártot váltott', V: 'elmozdították', Z: 'elhunyt', Q: 'lemondott', F: 'pártot alapított' };
/** Valós személynél megjeleníthető állomások (types.ts: UsStation). */
const REAL_ST = 'ERDPTXS';
function stationText(us: UsState, s: UsStation): string { const x = s[3], t = s[1] === 'C' && D.cabinetSeats().some((c) => c.basis === 2 && s[2] === OF.cab(c.post.code)) ? STATION_HU.A : STATION_HU[s[1]] ?? 'pályaállomás'; /* a megerősítés nélkül betölthető posztra kinevezik */ return `${t}${s[2] ? ': ' + titleOf(us, s[2]) : ''}${s[1] === 'E' && typeof x === 'number' ? ` (különbség: ${num(x / 10)} pont)` : s[1] === 'R' && typeof x === 'number' && x > 1 ? ` (${x} alkalommal)` : s[1] === 'W' && typeof x === 'string' ? ` (új pártja: ${partyTag(us, x).n})` : ''}`; }
/** Egy pályaállomás eredetének felirata. */
const STEP_HU: Readonly<Record<HolderBasis, string>> = { ...HOLDER_LABEL, doc: 'dokumentált állomás', sim: 'szimulált állomás' };
export const TRAITS_HU: readonly string[] = ['ambíció', 'lojalitás', 'karizma', 'szakmai felkészültség', 'feddhetetlenség', 'tárgyalókészség', 'vezetői képesség'];
/** A Voteview-pontszám kötelező felirata. */
export const VOTEVIEW_LABEL = 'Voteview-becslés (DW-NOMINATE): a névszerinti szavazások statisztikai skálázása, nem hivatalos vagy önbevalláson alapuló besorolás';
export const voteviewCitation = (): string => D.fedVoteviewCitation();
/**
 * Személykártya. Valós személynél: név, a dokumentált adatok (születési év, párt, tisztség, dokumentált pálya, Voteview-becslés a forrásmegjelöléssel), valamint a szimulált
 * pályaállomások elkülönítve; nincs ismertség, megítélés, vonás, áramlat. Kitalált és lappangó személynél a teljes szimulált profil. `tag`: `valós`, `kitalált`.
 * `b`: születési év (hiányzik: nincs dokumentált adat); életkor csak kitalált személynél áll. `lat`: a hely adataiból számolt személy: ismertsége, ereje és kasszája csak a tárolttá válásakor lesz.
 */
export interface PersonCard {
  id: Pid; n: string; tag: 'valós' | 'kitalált'; party: string; st: number; of: OfficeKey | ''; title: string; /** a betöltött tisztség jogilag pártonkívüli: a fő jel a semleges; a kitalált személy pártköre (`bg`) csak a profilban áll */ np?: 1; bg?: PartyTag;
  b?: number; sx?: 0 | 1; age?: number;
  doc: { t: string; /** üres, ha az adat hiányzik: hiányzó adatnak nincs forrása és minősége */ src: string; g?: D.Grade }[];
  /** az állomások az eredetükkel: valós személynél `pend` a kezdőnap előtt eldőlt változás vetítése, `sim` a szimulált választási esemény */
  sim: { d: number; t: string; yr?: 1; b: HolderBasis; bHu: string }[];
  car: UsStation[];
  cu?: string; fame?: number; ap?: number; q?: number; traits?: number[];
  out?: number; dead?: number;
  p: PartyTag; stHu: string; /** a betöltött tisztség eredete; `none`, ha a személy nem tölt be tisztséget (`of` üres) */ hb: HolderBasis; label: string; since?: number; until?: number; next?: OfficeRow['next']; race?: string;
  /** saját irány (négy tengely), stílus (három elem), folyamatban lévő botrány súlya, kampánykassza, megnyert és elvesztett választások: csak tárolt kitalált személynél */
  pos?: number[]; sty?: number[]; sc?: number; wc?: number; won?: number; lost?: number;
  origin?: string; lat?: 1; fic?: 1; me?: 1;
  /** a tárolt kitalált személy lakóhelye: a megye kulcsa és neve */ home?: string; homeHu?: string;
  committees: { k: string; hu: string; side: 0 | 1; n: number; post?: string; byHu: string }[]; committeeNote?: string;
  caucuses?: { hu: string; en: string; note: string; src: string }[];
  voteview?: { x: Val; label: string; cite: string; series: { congress: number; x: number }[] };
}
/** Forráslista rövid felirata. */
const srcHu = (ids: readonly string[]): string => [...new Set(ids.map((i) => sourceInfo(i)?.pub ?? '').filter((s) => s))].join('; ') || 'az adatcsomag összeállítása';
const REALDOC = new Map<number, PersonCard['doc']>();
/** A valós személy dokumentált adatai (csak az adatcsomag függvénye). */
function realDoc(gi: number): PersonCard['doc'] {
  let o = REALDOC.get(gi); if (o) return o; const r = D.realAt(gi), id = r.fed >= 0 ? srcHu(D.sourceOf('people-fed', 'P.n', r.fed)) : srcHu(D.sourceOf('people-state', 'ppl.n'));
  o = [r.born > 0 ? { t: `születési év: ${r.born}`, src: r.fed >= 0 ? srcHu(D.sourceOf('people-fed', 'P.b', r.fed)) : srcHu(D.sourceOf('people-state', 'ppl.b')), g: r.grade } : { t: 'születési év: nincs dokumentált adat', src: '' }];
  if (r.bioguide || r.wikidata) o.push({ t: `azonosítók: ${[r.bioguide && 'Bioguide ' + r.bioguide, r.wikidata && 'Wikidata ' + r.wikidata].filter((x) => x).join(', ')}`, src: id, g: r.grade });
  for (const t of D.realTerms(gi)) { const p = t.party ? D.partyCode(t.party)?.hu : undefined, a = t.start === null ? t.since ?? 'kezdete nem dokumentált' : isoHu(t.start), z = t.endStatus === 'unknown' ? 'vége nem dokumentált' : t.end === null ? 'a csomag állapotnapján betöltött' : `${isoHu(t.end)}${t.endStatus === 'est' ? ' (becsült vég)' : ''}`; o.push({ t: `${t.hu}: ${a} – ${z}${p ? `, ${p}` : ''}${t.projected ? ' (a kezdőnap előtt eldőlt, később kezdődő megbízatás)' : ''}`, src: srcHu(t.src), g: t.grade }); }
  if (REALDOC.size > 2000) REALDOC.clear(); REALDOC.set(gi, o); return o;
}
export function personCard(w: World, pid0: Pid): PersonCard | null {
  return daily(w, 'person|' + pid0, (us) => {
    if (!pid0 || pid0 === UNKNOWN) return null; const s0 = PE.isLatent(pid0) ? PE.stored(us, pid0) : undefined, pid = s0?.id ?? pid0, real = PE.isReal(pid), gi = PE.giOf(pid), s = PE.person(us, pid); if (real ? gi < 0 : !s && !PE.isLatent(pid)) return null;
    let L: PE.LatentInfo | undefined; if (!s && !real) { try { L = PE.latent(us, pid); } catch { return null; } }
    const of = SE.officeOf(us, pid), b = of ? officeBrief(us, of) : null, row = of ? officeRow(w, of) : null, pa = PE.partyOf(us, pid), pt = partyTag(us, !s && L && b ? b.p.id : pa), st = PE.stateOf(us, pid), car = SE.stations(us, pid).filter((x) => !real || REAL_ST.includes(x[1]));
    const o: PersonCard = { id: pid, n: nameOr(us, pid), tag: real ? 'valós' : 'kitalált', party: pt.n, st, of, title: of ? titleOf(us, of) : '', doc: [], sim: car.map((x) => { const q: HolderBasis = real ? stationBasis(us, x) : 'sim'; return { d: x[0], t: stationText(us, x), b: q, bHu: STEP_HU[q] }; }), car: [...car], p: pt, stHu: st >= 0 ? stateName(st) : '', hb: b?.hb ?? 'none', label: real ? 'valós személy: csak dokumentált adatok, a kezdőnap előtt eldőlt változások vetítése és a szimulált választási események' : 'kitalált személy: minden adata a szimuláció eredménye', committees: CG.committeesOf(us, pid).map((c) => ({ k: c.k, hu: c.hu, side: c.side, n: c.n, byHu: CG.SEATBY_HU[c.by], ...(c.post ? { post: c.post === 'chair' ? 'elnök' : 'a kisebbség rangidős tagja' } : {}) })) };
    if (b?.p.id === NONPART) { o.np = 1; o.p = b.p; o.party = b.p.n; if (!real && pt.id !== NONPART && pt.id !== UNKNOWN) o.bg = pt; }
    if (row?.since) o.since = row.since; if (row?.until) o.until = row.until; if (row?.next) o.next = row.next; const ra = us.el.races.find((r) => r.stg !== 'done' && r.c.some((c) => c.p === pid && c.out === undefined)); if (ra) o.race = ra.id;
    if (!o.committees.length && of && (b!.k === 'H' || b!.k === 'S')) o.committeeNote = real ? CG.NO_SEAT_HU : 'nem ül követett bizottságban';
    if (real) {
      const r = D.realAt(gi); if (r.born > 0) o.b = r.born; if (r.sex >= 0) o.sx = r.sex as 0 | 1; o.doc = [{ t: `dokumentált párt a kezdőnapon: ${pt.n}`, src: pt.id === UNKNOWN ? '' : 'az adatcsomag tisztségtáblái' }, ...realDoc(gi)]; const out = us.ppl.r[pid]?.out; if (out !== undefined) o.out = out;
      if (r.fed >= 0) {
        const cs = D.fedCaucusesOf(r.fed), all = D.fedCaucuses(), g = colSrc('people-fed', 'CA'); if (cs.length) o.caucuses = cs.map((q) => { const c = all.find((x) => x.code === q)!; return { hu: c.hu, en: c.en, note: `a taglista napja: ${D.asOfIso}; ${c.listPublic ? 'a csoport maga közzéteszi a taglistáját' : 'sajtóból összeállított lista'} (Wikipédia-változat: ${c.rev})`, src: srcHu(g.src) }; });
        const v = D.nominateOf(gi); if (v) o.voteview = { x: val(v[0], 'est', { g: 'x', src: D.sourceOf('people-fed', 'P.d1') }), label: VOTEVIEW_LABEL, cite: D.fedVoteviewCitation(), series: D.fedNokkenPoole(r.fed).map((q) => ({ congress: q.congress, x: q.score })) };
      }
      return o;
    }
    if (s) {
      o.b = s.b; o.sx = s.sx; o.age = yearOf(s.dead ?? w.day) - s.b; o.fame = s.fame; if (s.ap !== undefined) o.ap = s.ap; o.q = s.q; o.traits = PE.traits(s); o.pos = PE.ownPos(s); o.sty = PE.ownSty(s); if (s.sc) o.sc = s.sc; if (s.wc !== undefined) o.wc = s.wc; o.won = s.w ?? 0; o.lost = s.l ?? 0; if (s.out !== undefined) o.out = s.out; if (s.dead !== undefined) o.dead = s.dead; if (s.fic) o.fic = 1; if (s.me) o.me = 1;
      if (s.home !== undefined && s.home >= 0) { o.home = 'cty:' + s.home; o.homeHu = unitRef(w, o.home)?.n ?? ''; }
      const c = curName(us, s.p, s.cu); if (c) o.cu = c; if (s.lk) { const y = Number(s.lk.slice(s.lk.lastIndexOf('@') + 1)), k = s.lk.slice(1, s.lk.lastIndexOf('@')); if (y > 1900 && y < 4000 && !s.lk.startsWith('~c:') && !car.some((x) => x[2] === k && (x[1] === 'E' || x[1] === 'R') && yearOf(x[0]) <= y)) o.sim.unshift({ d: dayOf(y, 1, 1), t: `${STATION_HU.E}: ${titleOf(us, k)}`, yr: 1, b: 'sim', bHu: STEP_HU.sim }); }
    } else if (L) { o.lat = 1; o.b = L.b; o.sx = L.sx; o.age = yearOf(w.day) - L.b; o.traits = [...L.g].slice(0, 7).map((c) => A64I(c) / 63); if (b?.cu) o.cu = b.cu; if (L.of && L.y0) o.sim = [{ d: dayOf(L.y0, 1, 1), t: `${pid.startsWith('~c:') ? STATION_HU.N : STATION_HU.E}: ${titleOf(us, L.of)}`, yr: 1, b: 'sim', bHu: STEP_HU.sim }]; }
    if (b?.origin) o.origin = b.origin; return o;
  });
}
const A64S = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const A64I = (c: string): number => Math.max(0, A64S.indexOf(c));
/** Egy pályaállomás az idővonalon; `rung`: a pályalépcső foka (0 helyi testület … 6 elnök). A dokumentált megbízatásoknál `to` a vége, ha ismert; `ev`: `in` hivatalba lépés (vagy dokumentált megbízatás), `out` hivatal vége, hiányzik: jelöltség vagy vereség. */
export interface CareerStep { d: number | null; to?: number; t: string; of?: OfficeKey; lvHu: string; rung: number; b: HolderBasis; bHu: string; yr?: 1; ev?: 'in' | 'out' }
/** A személy pályája időrendben: valósnál a dokumentált megbízatások és külön jelölve a szimulált állomások, kitaláltnál a szimulált pálya. Ismeretlen személyre üres. */
export function careerPath(w: World, pid: Pid): CareerStep[] {
  const c = personCard(w, pid); if (!c) return []; return daily(w, 'career|' + c.id, () => {
    const o: CareerStep[] = [], gi = PE.giOf(c.id); if (gi >= 0) for (const t of D.realTerms(gi)) { const q = t.code.split(':')[0]; if (q === 'X' || q === 'CJ') { o.push({ d: t.start, ...(t.end !== null ? { to: t.end } : {}), t: t.hu, lvHu: q === 'X' ? LEVEL_HU.F : LEVEL_HU.S, rung: q === 'X' ? RUNG.H : RUNG.AG, b: t.projected ? 'pend' : 'doc', bHu: HOLDER_LABEL[t.projected ? 'pend' : 'doc'] }); continue; } const k = PACK_KIND[q]; if (!k) continue; o.push({ d: t.start, ...(t.end !== null ? { to: t.end } : {}), t: t.hu, lvHu: LEVEL_HU[levelOf(k === 'P' || k === 'VP' ? k : k + ':x')], rung: RUNG[k], b: t.projected ? 'pend' : 'doc', bHu: HOLDER_LABEL[t.projected ? 'pend' : 'doc'] }); }
    const us = usOf(w), k0 = c.sim.length - c.car.length; // a kártya az első, csak évre ismert megválasztást a tárolt állomások elé teheti
    c.sim.forEach((s, i) => { const st = c.car[i - k0], of = st ? st[2] : c.of, k = of ? kindOf(of) : 'CC'; o.push({ d: s.d, t: s.t, ...(st && of ? { of } : {}), lvHu: LEVEL_HU[of ? levelOf(of) : 'L'], rung: RUNG[k], b: gi >= 0 && st ? stationBasis(us, st) : 'sim', bHu: '', ...(s.yr ? { yr: 1 as const } : {}), ...(!st || 'ERAS'.includes(st[1]) ? { ev: 'in' as const } : 'TXVQZ'.includes(st[1]) ? { ev: 'out' as const } : {}) }); });
    for (const x of o) { x.bHu = HOLDER_LABEL[x.b]; if (x.b === 'doc' || x.b === 'pend') x.ev ??= 'in'; } return o.sort((a, b) => (a.d ?? -1e9) - (b.d ?? -1e9));
  });
}

/** Egy tisztségfajta kulcsai a böngészőhöz (helyi fajtáknál a tagállam kötelező). */
function officeKeys(us: UsState, k: OfficeKind, st?: number): OfficeKey[] {
  const S = st === undefined ? us.st.map((_, i) => i) : [st], o: OfficeKey[] = [];
  switch (k) {
    case 'TR': case 'AU': case 'SP': for (const s of S) { const of = OF.st(k, s); if (SE.exists(us, of)) o.push(of); } return o;
    case 'SU': case 'SL': for (const s of S) { const c = SE.chamber(us, s, k === 'SU' ? 'U' : 'L'); if (c) for (let i = 0; i < c.n; i++) o.push(OF.leg(s, c.k, i)); } return o;
    case 'CE': case 'SH': case 'DA': if (st !== undefined) for (const i of D.ctyOfSt(st)) { const of = OF.cty(k, i); if (SE.exists(us, of)) o.push(of); } return o;
    case 'CB': if (st !== undefined) for (const i of D.ctyOfSt(st)) { const b = us.cty.bs[i]; if (b) for (let q = 0; q < b.p.length; q++) o.push(OF.board(i, q)); } return o;
    case 'M': { const c = D.placeCol('st'), n = st === undefined ? us.loc.city.length : c.length; for (let i = 0; i < n; i++) if ((st === undefined || c[i] === st) && !(us.loc.city[i]?.al)) o.push(OF.mayor(i)); return o; }
    case 'CC': { const c = D.placeCol('st'); if (st !== undefined) us.loc.city.forEach((x, i) => { if (c[i] === st) for (let q = 0; q < x.cs.p.length; q++) o.push(OF.council(i, q)); }); return o; }
    case 'SB': { const c = D.schoolCol('st'); if (st !== undefined) for (let i = 0; i < c.length; i++) if (c[i] === st) for (let q = 0; q < SE.bodySeats('SB', i).n; q++) o.push(OF.school(i, q)); return o; }
    default: return SE.officesOf(us, k, st);
  }
}
/** Tisztségviselők böngészése. Névre keresni a nem tárolt kitalált személyek között csak tagállamra szűkítve lehet (a nevük a hely adataiból számolt). Fajta nélkül a szint névvel követett tisztségei; megyei tisztségek és helyi testületek csak tagállamra szűkítve. A lap (`from`, `n` ≤ 400) és az összes találat száma; `need`: a lista csak tagállam megadásával készül el. */
export function officials(w: World, o: { k?: OfficeKind; lv?: UsLevel; st?: number; party?: string; tag?: 'valós' | 'kitalált' | ''; q?: string; from?: number; n?: number } = {}): { rows: OfficeBrief[]; total: number; need?: string } {
  const f = o.q ? fold(o.q.trim()) : '', from = Math.max(0, o.from ?? 0), n = Math.min(400, o.n ?? 100);
  const kinds: OfficeKind[] = o.k ? [o.k] : (o.lv ?? 'F') === 'F' ? ['P', 'VP', 'C', 'J', 'S', 'H', 'D'] : o.lv === 'S' ? ['G', 'LG', 'AG', 'SS', 'TR', 'AU', 'SP'] : ['M', ...(o.st !== undefined ? (['CE', 'SH', 'DA'] as const) : [])];
  if (o.st === undefined && kinds.some((k) => ['CE', 'SH', 'DA', 'CB', 'CC', 'SB'].includes(k))) return { rows: [], total: 0, need: 'A megyei tisztségek, a helyi testületek és az iskolaszékek tagállamonként böngészhetők.' };
  return slowly(w, `offs|${kinds.join()}|${o.st ?? ''}|${o.party ?? ''}|${o.tag ?? '*'}|${f}|${from}|${n}`, (us) => {
    const K = slowly(w, `offk|${kinds.join()}|${o.st ?? ''}`, () => kinds.flatMap((k) => officeKeys(us, k, o.st))); let hit: OfficeKey[] = K;
    if (o.party !== undefined || o.tag !== undefined || f) hit = K.filter((of) => { const h = SE.holder(us, of); if (!h) return false; if (o.party !== undefined && h.p !== o.party) return false; if (o.tag !== undefined && (!h.h || h.h === UNKNOWN ? '' : PE.isReal(h.h) ? 'valós' : 'kitalált') !== o.tag) return false; return !f || (!!h.h && h.h !== UNKNOWN && (o.st !== undefined || !PE.isLatent(h.h)) && fold(PE.nameOf(us, h.h)).includes(f)) || fold(titleOf(us, of)).includes(f); });
    return { rows: hit.slice(from, from + n).map((of) => officeBrief(us, of)!), total: hit.length };
  });
}
/** A megadott tisztségek rövid sorai (testületi helyek kibontásához); a nem létező kimarad. */
export function offices(w: World, L: readonly OfficeKey[]): OfficeBrief[] { return slowly(w, 'ofl|' + L.join(), (us) => L.map((of) => officeBrief(us, of)).filter((x): x is OfficeBrief => !!x)); }
/** Név szerinti személykeresés: a tárolt kitalált személyek és a világban tisztséget viselő vagy viselt valós személyek. */
export function searchPeople(w: World, q: string, n = 30): { h: PersonRef; of: OfficeKey | ''; title: string; p: PartyTag }[] {
  const f = fold(q.trim()); if (f.length < 2) return [];
  return slowly(w, `sp|${f}|${n}`, (us) => {
    const I = slowly(w, 'spidx', () => { const s = new Set<Pid>(), F = us.fed, add = (h: Pid | undefined): void => { if (h && h !== UNKNOWN && !PE.isLatent(h)) s.add(h); }; for (const p of PE.persons(us)) s.add(p.id); for (const p of Object.keys(us.ppl.r)) s.add(p); add(F.pres.h); add(F.vp.h); F.cab.forEach((c) => add(c.h)); F.sc.j.forEach((j) => add(j.h)); F.hou.forEach((x) => add(x.h)); F.del.forEach((x) => add(x.h)); F.sen.forEach((x) => add(x.h)); for (const u of us.st) { for (const k of keys(u.off)) add(u.off[k].h); for (const c of u.leg) for (const k of Object.keys(c.h)) add(c.h[Number(k)]); } us.loc.city.forEach((c) => add(c.m.h)); for (const k of Object.keys(us.loc.h)) add(us.loc.h[k]); for (const k of Object.keys(us.cty.h)) for (const j of Object.keys(us.cty.h[Number(k)])) add(us.cty.h[Number(k)][j]); for (const k of Object.keys(us.x?.seats?.so ?? {})) add(us.x!.seats!.so![k]); return [...s].map((id): [Pid, string] => [id, fold(PE.nameOf(us, id))]); });
    return I.filter(([, x]) => x.includes(f)).map(([id, x]): [Pid, number] => [id, (x.startsWith(f) ? 2 : 0) + (SE.officeOf(us, id) ? 1 : 0)]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([id]) => { const of = SE.officeOf(us, id); return { h: personRef(us, id), of, title: of ? titleOf(us, of) : 'jelenleg nem tölt be tisztséget', p: partyTag(us, of && SE.holder(us, of)?.p === NONPART ? NONPART : PE.partyOf(us, id)) }; });
  });
}
/** Nemzedéki összesítés a névvel követett tisztségekről: valós betöltők aránya, születési évtizedek (valós személyeknél csak a dokumentált születési évek), a kitalált betöltők korábbi tisztségei, a törvényhozók eredete. */
export function generations(w: World): { kinds: { k: OfficeKind; hu: string; n: number; real: number; vac: number; born: Val; unknown: number }[]; decades: { dec: number; n: number }[]; prior: { hu: string; n: number }[]; legOrigin: { hu: string; n: number }[]; realTotal: number; note: string } {
  return slowly(w, 'gens', (us) => {
    const dec = new Map<number, number>(), prior = new Map<string, number>(), leg = new Map<string, number>(); let realTotal = 0; const inc = (m: Map<string, number>, k: string): void => { m.set(k, (m.get(k) ?? 0) + 1); };
    const kinds = (['H', 'S', 'G', 'LG', 'AG', 'SS', 'M', 'C', 'J'] as const).map((k) => { let real = 0, vac = 0, unk = 0, s = 0, c = 0, sim = false; const L = SE.officesOf(us, k); for (const of of L) { const h = SE.holder(us, of)!; if (!h.h) { vac++; continue; } if (h.h === UNKNOWN) { unk++; continue; } const r = PE.isReal(h.h), b = PE.birthOf(us, h.h); if (r) real++; else { sim = true; const car = PE.person(us, h.h)?.car ?? []; let q = ''; for (const x of car) if ('ERAS'.includes(x[1]) && x[2] !== of) { q = OFFICE_KIND_HU[kindOf(x[2])]; } inc(prior, q || 'nincs korábbi nyilvántartott tisztsége'); } if (b > 0) { s += b; c++; const d = 10 * Math.floor(b / 10); dec.set(d, (dec.get(d) ?? 0) + 1); } else unk++; } realTotal += real; return { k, hu: OFFICE_KIND_HU[k], n: L.length, real, vac, born: val(c ? Math.round((10 * s) / c) / 10 : null, sim ? 'sim' : 'doc', { note: 'átlagos születési év az ismert adatokból' }), unknown: unk }; });
    us.st.forEach((u, st) => { for (const c of u.leg) for (let i = 0; i < c.n; i++) if (c.r[i] === '0' && c.o[i] !== '?') inc(leg, originHu(st, c.o[i])); }); const list = (m: Map<string, number>): { hu: string; n: number }[] => [...m].map(([hu, n]) => ({ hu, n })).sort((a, b) => b.n - a.n || (a.hu < b.hu ? -1 : 1));
    return { kinds, decades: [...dec].map(([d, n]) => ({ dec: d, n })).sort((a, b) => a.dec - b.dec), prior: list(prior), legOrigin: list(leg), realTotal, note: 'Összesített adatok. Valós személynél csak a dokumentált születési év számít.' };
  });
}
/** Döntésre váró ügy a felülethez: `opts[].k` a `choose` parancs kódja; kinevezésnél `h` a felkínált kitalált jelölt (a felirat nevet nem tartalmaz). `due`: a döntés utolsó napja, `def`: utána ez a lehetőség érvényesül. */
export interface ChoiceView { ref: string; k: string; t: string; d: number; due: number; def: string; why: string[]; opts: { k: string; hu: string; h?: PersonRef }[] }
/** A játékos amerikai pályája, ha van: a döntésre váró ügyek (`pend`, a legrégebbi elöl), személykártya, pályaút, futó versenye, elnökjelölési küzdelme (`nom`), a pálya naplója (`m`: mérföldkő). A választható lépéseket a career.ts adja (`canRun`, `startOptions`). */
export function playerView(w: World): { pend: ChoiceView[]; card: PersonCard; path: CareerStep[]; race: RaceView | null; nom: NominationView | null; log: { d: number; t: string; m?: 1 }[] } | null {
  const p = w.us ? w.player?.us : undefined, c = p ? personCard(w, p.p) : null; if (!p || !c) return null; const y = p.race?.startsWith('P@') ? Number(p.race.slice(2)) : 0;
  const us = usOf(w), pend = p.end ? [] : [...(p.pend ? [p.pend] : []), ...(p.more ?? [])].map((x): ChoiceView => ({ ref: x.ref, k: x.k, t: x.t, d: x.d, due: x.due, def: x.def, why: x.why, opts: x.opts.map(([k, hu]) => ({ k, hu, ...(x.k === 'nom' && PE.isFict(k) ? { h: personRef(us, k) } : {}) })) }));
  return { pend, card: c, path: careerPath(w, p.p), race: p.race && !y ? raceSheet(w, p.race) : null, nom: (y && nominations(w).find((n) => n.y === y && n.c.some((q) => q.h.id === p.p))) || null, log: p.log };
}

// ================================================================ intézmények, népszámlálás
export interface AmendmentView { id: string; t: string; kHu: string; stg: string; stgHu: string; viaHu: string; d0: number; due: number; no?: number; d1?: number; rat: string[]; rej: string[]; app: string[]; need: number; why: string[]; fx: string[]; inForce: boolean; b: 'sim' }
const AM_STAGE_HU: Readonly<Record<string, string>> = { app: 'tagállami kérelmek gyűlnek az alkotmányozó gyűlésre', prop: 'a Kongresszus előtt', rat: 'tagállami megerősítés alatt', ok: 'elfogadva', fail: 'elbukott', exp: 'a határidő lejárt' };
const CRISIS_HU: Readonly<Record<string, string>> = { ec: 'eldöntetlen elnökválasztás', court: 'egy bírósági döntés végrehajtásának megtagadása', debt: 'az adósságplafon elérése', succ: 'az elnöki utódlás rendezetlensége', shut: 'elhúzódó kormányzati leállás' };
const HEALTH_HU: Readonly<Record<string, string>> = { elect: 'a választások tisztasága és hozzáférhetősége', checks: 'a hatalmi ágak egyensúlya', norms: 'a normák betartása' };
/** Az intézményi változások áttekintése: az intézmények állapota, reformnyomás, mozgalmak, alkotmánymódosítások, felvételi eljárások, válság, az elfogadott, de még nem hatályos szabályok, és a változások története. */
export interface InstitutionsView {
  health: Val; parts: Row[]; pressure: { k: string; hu: string; x: Val }[]; /** eldöntött kérdések: eddig a napig nem kerülnek újra napirendre */ closed: { hu: string; until: number }[]; movements: { t: string; kHu: string; s: Val; d0: number; cu?: string; why: string[] }[]; amendments: AmendmentView[]; lastAmendment: number;
  admissions: { st: number; hu: string; stgHu: string; d0: number; due: number; yes?: Val; why: string[] }[]; crisis: { hu: string; sev: Val; d0: number; stg: string; due: number; why: string[] } | null; pending: { hu: string; v: string; d: number; why: string[] }[];
  history: { d: number; kHu: string; t: string; lvHu: string; st: number; stHu: string; why: string[]; fx: string[] }[]; fed: RuleRow[]; diffs: number; suspended: { d: number; why: string[] } | null; ec: { y: number; split: boolean; bias: Val; p: PartyTag }[];
}
const EVO_KIND_HU: Readonly<Record<string, string>> = { rule: 'szabályváltozás', amend: 'alkotmánymódosítás', admit: 'tagállam felvétele', convention: 'alkotmányozó gyűlés', crisis: 'alkotmányos válság', npv: 'országos népszavazati megállapodás', party: 'pártrendszer' };
/** Egy lezárt kérdés kulcsának szövege (evolution.ts: módosítás tárgya, `law:<szabály>`, `npv:<ÁL>`, `adm:<ÁL>`). */
function closedHu(k: string): string {
  if (EV.AMENDMENTS[k]) return EV.AMENDMENTS[k].hu; const c = k.indexOf(':'), a = k.slice(0, c), b = k.slice(c + 1), st = stOf(b);
  if (a === 'law' && (D.isFedRuleKey(b) || Object.hasOwn(SIM_RULES, b))) return `törvényi szabály: ${ruleLabelOf(-1, b as FedKey).hu}`; if (a === 'npv') return `az országos népszavazati megállapodás${st >= 0 ? ` (${stateName(st)})` : ''}`; if (a === 'adm') return `tagállami felvétel${st >= 0 ? ` (${stateName(st)})` : ''}`; return 'intézményi kérdés';
}
export function institutions(w: World): InstitutionsView {
  return daily(w, 'inst', (us) => {
    const E = us.evo, X = us.x?.evolution, H = EV.health(us), A = after(us, 'm', layerOf('reformnyomás és az intézmények állapotmutatói')), names = (a: readonly number[] | undefined): string[] => (a ?? []).map(stateName), mv = (c?: string): string | undefined => { if (!c) return undefined; const [p, id] = c.split('/'), n = curName(us, p, id); return n ? `${PA.label(us, p).n}, ${n}` : undefined; };
    return {
      health: val(H.v, A), parts: keys(H.parts).map((k) => ({ k, hu: HEALTH_HU[k] ?? k, unit: 'skála 0–1', x: val(H.parts[k], A) })), pressure: keys(E.q).map((k) => ({ k, hu: EV.SUBJECTS[k] ?? k, x: val(E.q[k], A) })).sort((a, b) => (b.x.v ?? 0) - (a.x.v ?? 0)),
      movements: E.mv.map((m) => { const c = mv(m.cu); return { t: m.t, kHu: EV.SUBJECTS[m.k] ?? m.k, s: val(m.s, 'sim'), d0: m.d0, ...(c ? { cu: c } : {}), why: m.why }; }).sort((a, b) => (b.s.v ?? 0) - (a.s.v ?? 0)), lastAmendment: E.n, closed: keys(E.shut).filter((k) => E.shut[k] > w.day).map((k) => ({ hu: closedHu(k), until: E.shut[k] })).sort((a, b) => a.until - b.until || (a.hu < b.hu ? -1 : 1)),
      amendments: [...E.am].reverse().map((a) => ({ id: a.id, t: a.t, kHu: EV.AMENDMENTS[a.k]?.hu ?? a.t, stg: a.stg, stgHu: AM_STAGE_HU[a.stg], viaHu: a.via === 'congress' ? 'a Kongresszus javaslatára' : 'alkotmányozó gyűlés útján', d0: a.d0, due: a.due, ...(a.no !== undefined ? { no: a.no } : {}), ...(a.d1 !== undefined ? { d1: a.d1 } : {}), rat: names(a.rat), rej: names(a.rej), app: names(a.app), need: EV.statesNeeded(w, a.stg === 'app' ? 'conv' : 'ratify'), why: a.why, fx: a.fx ?? [], inForce: EV.inForce(us, a.k)?.id === a.id, b: 'sim' as const })),
      admissions: [...E.adm].reverse().map((a) => ({ st: a.st, hu: stateName(a.st), stgHu: { vote: 'helyi népszavazás előtt', act: 'a Kongresszus előtt', ok: 'felvették', fail: 'elbukott' }[a.stg], d0: a.d0, due: a.due, ...(a.yes !== undefined ? { yes: val(a.yes, 'sim') } : {}), why: a.why })), crisis: E.cr ? { hu: CRISIS_HU[E.cr.k], sev: val(E.cr.sev, 'sim'), d0: E.cr.d0, stg: E.cr.stg, due: E.cr.due, why: E.cr.why } : null,
      pending: (X?.in ?? []).map(([k, v, d, id]) => { const l = ruleLabelOf(-1, k as FedKey, v); return { hu: l.hu, v: l.v ?? String(v), d, why: X?.inw[id] ?? X?.inw[k] ?? [] }; }), history: [...E.h].reverse().map((h) => ({ d: h.d, kHu: EVO_KIND_HU[h.k] ?? 'intézményi változás', t: h.t, lvHu: LEVEL_HU[h.lv], st: h.st ?? -1, stHu: h.st === undefined ? '' : stateName(h.st), why: h.why, fx: h.fx })), fed: ruleList(w, -1), diffs: ruleDiffs(w).length, suspended: us.off ? { d: us.off.d, why: us.off.why } : null,
      ec: (X?.ec ?? []).map(([y, s, b, p]) => ({ y, split: s === 1, bias: val(b, y < yearOf(us.d0) ? 'est' : 'sim', { note: 'az elektori kollégium előnye a megnevezett pártnak' }), p: partyTag(us, p) })),
    };
  });
}
/** Egy tagállam kongresszusi térképe: ki rajzolta, mikor, mennyire torzít; a folyamatban lévő rajzolás. */
export interface MapState { n: number; byHu: string; p: PartyTag | null; y: number; b: VBasis; skew: Val; expected: Val; next?: { byHu: string; p: PartyTag | null; y: number; n: number }; drawing: { kHu: string; byHu: string; p: PartyTag | null; d0: number; due: number; suit: boolean; why: string[] }[] }
const BY_HU: Readonly<Record<string, string>> = { L: 'a törvényhozás', C: 'bizottság', J: 'bíróság' }, RD_HU = { cd: 'kongresszusi körzetek', su: 'felsőházi körzetek', sl: 'alsóházi körzetek' } as const;
function mapState(w: World, us: UsState, st: number): MapState {
  const p = us.geo.cd, by = p.by[st], nx = us.geo.nx?.cd, nb = nx?.by[st], tag = (x: PartyId | ''): PartyTag | null => (x ? partyTag(us, x) : null), y = by?.[2] ?? 0, n = p.n[st] ?? 0, multi = n > 1 && us.st[st].k === 'state', B = leanBasis(us);
  const o: MapState = { n, byHu: by ? BY_HU[by[0]] ?? by[0] : n === 1 ? 'egyetlen körzet, nincs mit rajzolni' : n ? 'a legutóbbi rajzolás (a rajzolót a modell nem tartja nyilván)' : 'nincs kongresszusi körzet', p: by ? tag(by[1]) : null, y: y || (p.base === 1 ? p.y : 0), b: y >= yearOf(us.d0) || p.base === 0 ? 'sim' : 'doc', skew: val(multi ? skew(w, p, st) : null, B), expected: val(multi ? expectedSeats(w, p, st) : null, B), drawing: us.geo.rd.filter((r) => r.st === st).map((r) => ({ kHu: RD_HU[r.k], byHu: BY_HU[r.a], p: tag(r.pa), d0: r.d0, due: r.due, suit: r.suit === 1, why: r.why })) };
  if (nx && (nb?.[2] !== by?.[2] || (nx.n[st] ?? 0) !== n)) o.next = { byHu: nb ? BY_HU[nb[0]] ?? nb[0] : o.byHu, p: nb ? tag(nb[1]) : null, y: nb?.[2] ?? nx.y, n: nx.n[st] ?? 0 }; return o;
}
/** Népszámlálás, mandátumelosztás, körzetbeosztások. `change`: változás a 2020-as elosztáshoz képest; `today`: hány helyet adna a mai népesség. */
export interface CensusView { cen: Val; next: number; nextDue: number; size: number; rows: { st: number; hu: string; pop: Val; cp: Val; hs: number; ev: number; hsB: VBasis; hsN?: number; evN?: number; doc2020: Val; change: number; today: Val }[]; plan: { y: number; b: VBasis; bHu: string }; planNext?: { y: number; from: number; b: VBasis }; maps: (MapState & { st: number; hu: string })[]; mid: { st: number; hu: string; d: number; byHu: string; whyHu: string }[]; history: { y: number; seats: number[] }[]; redistLog: LogRow[] }
export function census(w: World): CensusView {
  return slowly(w, 'census', (us) => {
    const G = us.geo, S20 = D.seatsByCensus(2020)!, docCen = G.cen <= 2020, ST = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state'), T = apportion(ST.map((i) => us.st[i].pop), fedNum(w, 'house.size')), share = shareSeats(w), pb = (p: UsPlan): VBasis => (p.base === 1 ? 'doc' : p.base === 0 ? 'sim' : 'est');
    const o: CensusView = {
      cen: val(G.cen, docCen ? 'doc' : 'sim'), next: nextCensus(us), nextDue: nextDue(us, 'census'), size: fedNum(w, 'house.size'), rows: ST.map((st, k) => { const u = us.st[st], r: CensusView['rows'][number] = { st, hu: stateName(st), pop: val(u.pop, popBasis(us)), cp: val(G.cp[st], docCen ? 'doc' : 'sim'), hs: u.hs, ev: u.ev, hsB: apB(us), doc2020: S20[st] ? val(S20[st], 'doc', { g: 'o', y: 2020 }) : val<number>(null, 'none'), change: u.hs - (S20[st] ?? 0), today: val(T[k], after(us, 'y', 'est'), { note: `a legutóbbi népszámlálás szerint járó helyek: ${share[st]}` }) }; if (u.hsN !== undefined) r.hsN = u.hsN; if (u.evN !== undefined) r.evN = u.evN; return r; }),
      plan: { y: G.cd.y, b: pb(G.cd), bHu: G.cd.base === 1 ? 'dokumentált beosztás' : G.cd.base === 0 ? 'szimulált beosztás' : 'határok nélküli beosztás' }, maps: ST.map((st) => ({ st, hu: stateName(st), ...mapState(w, us, st) })), mid: us.d0 >= D.AS_OF_DAY ? D.midDecadeMaps().map((m) => ({ st: m.st, hu: stateName(m.st), d: m.day, byHu: D.RULE_CODES_HU.mapBy[m.by], whyHu: (D.RULE_CODES_HU.mapWhy as Record<string, string>)[m.why] ?? '' })) : [],
      history: D.apportionmentYears().map((y) => ({ y, seats: D.seatsByCensus(y) ?? [] })), redistLog: logView(w, { k: 'redist', n: 60 }).rows,
    };
    if (G.nx) o.planNext = { y: G.nx.cd.y, from: G.nx.from, b: pb(G.nx.cd) }; return o;
  });
}
/** Egy tagállam érvényes beosztásának szerkezeti hibái (üres: rendben) – az „Adatok” laphoz. */
export function planCheck(w: World, st: number): string[] { const us = usOf(w); return slowly(w, 'pchk|' + st, () => (us.geo.cd.base === 0 && us.st[st]?.k === 'state' ? planIssues(us, us.geo.cd, st) : [])); }

// ================================================================ napló
/** Egy megjelenített naplósor. `refs`: az érintett személyek, tisztségek, pártok (hivatkozásokhoz). */
export interface LogRow { d: number; k: string; kHu: string; lv: UsLevel; lvHu: string; u?: string; t: string; why: string[]; fx: string[]; src: UsEntry['src']; srcHu: string; wt: number; a: PersonRef[]; o: { of: OfficeKey; title: string }[]; p: PartyTag[] }
export interface LogFilter { lv?: UsLevel; /** eseményfajta vagy előtagja (`elect`, `st`, `lo`) */ k?: string; /** tagállam kétbetűs kódja vagy helyi egység kulcsa */ u?: string; st?: number; person?: Pid; party?: PartyId; src?: UsEntry['src']; from?: number; to?: number; minWt?: number; at?: number; n?: number }
export const LOG_KINDS: readonly { k: LogKind; hu: string }[] = (Object.keys(KINDS) as LogKind[]).map((k) => ({ k, hu: KINDS[k].hu }));
const entrySt = (e: UsEntry): number => { if (e.u && stOf(e.u) >= 0) return stOf(e.u); for (const of of e.o ?? []) { if (isBody(of)) continue; const s = PE.stOfOffice(of); if (s >= 0) return s; } const m = e.u ? /^(cty|pl|sd):(\d+)$/.exec(e.u) : null; return m ? (m[1] === 'cty' ? D.countyCols().st : m[1] === 'pl' ? D.placeCol('st') : D.schoolCol('st'))[Number(m[2])] ?? -1 : -1; };
/** Az oksági napló szűrt lapja, a legfrissebb elöl: `at` a kezdősor, `n` a sorok száma (legfeljebb 200), `total` az összes találat, `held` a naplóban megőrzött bejegyzések száma. A valós személyt érintő bejegyzés a naplózott, rögzített sablon szövegével jelenik meg. */
export function logView(w: World, o: LogFilter = {}): { rows: LogRow[]; total: number; held: number } {
  return slowly(w, `log|${o.lv ?? ''}|${o.k ?? ''}|${o.u ?? ''}|${o.st ?? ''}|${o.person ?? ''}|${o.party ?? ''}|${o.src ?? ''}|${o.from ?? ''}|${o.to ?? ''}|${o.minWt ?? ''}|${o.at ?? ''}|${o.n ?? ''}`, (us) => {
    const L = entries(us, { n: us.log.e.length, ...(o.lv ? { lv: o.lv } : {}), ...(o.k ? { k: o.k } : {}), ...(o.u !== undefined ? { u: o.u } : {}), ...(o.person ? { a: o.person } : {}), ...(o.party ? { p: o.party } : {}), ...(o.from !== undefined ? { from: o.from } : {}) }).filter((e) => (o.to === undefined || e.d <= o.to) && (!o.src || e.src === o.src) && (o.minWt === undefined || e.wt >= o.minWt) && (o.st === undefined || entrySt(e) === o.st)), at = Math.max(0, o.at ?? 0);
    return { total: L.length, held: us.log.e.length, rows: L.slice(at, at + Math.min(200, o.n ?? 100)).map((e) => { const x = entryText(us, e), r: LogRow = { d: e.d, k: e.k, kHu: KINDS[e.k as LogKind]?.hu ?? 'esemény', lv: e.lv, lvHu: LEVEL_HU[e.lv], t: x.t, why: x.why, fx: x.fx, src: e.src, srcHu: x.src, wt: e.wt, a: (e.a ?? []).filter((p) => p && PE.nameOf(us, p)).map((p) => personRef(us, p)), o: (e.o ?? []).map((of) => ({ of, title: titleOf(us, of) })), p: (e.p ?? []).map((p) => partyTag(us, p)) }; if (e.u !== undefined) r.u = e.u; return r; }) };
  });
}
/** Eseményszámlálók a szimuláció kezdete óta, fajtánként (a naplóból már kiesett bejegyzéseket is számolják). */
export function logCounts(us: UsState): { k: string; hu: string; n: number }[] { return LOG_KINDS.filter((x) => us.log.s[x.k]).map((x) => ({ k: x.k, hu: x.hu, n: us.log.s[x.k] })).sort((a, b) => b.n - a.n || (a.k < b.k ? -1 : 1)); }

// ================================================================ áttekintés és adatok
/** Országos áttekintés a nyitólaphoz. */
export interface Overview {
  day: number; on: boolean; play: boolean; sandbox: boolean; pres: OfficeRow; vp: OfficeRow; approval: Val; approvalNote: string; control: { pres: PartyTag; h: PartyTag[]; s: PartyTag[]; divided: boolean; hu: string }; house: SeatCount[]; senate: SeatCount[]; vac: { h: number; s: number }; court: SeatCount[];
  gov: SeatCount[]; chambers: SeatCount[]; tri: SeatCount[]; legSeats: SeatCount[]; mayors: SeatCount[]; lean: Val; top: [PartyTag, PartyTag]; support: { p: PartyTag; x: Val }[]; ideal: { axis: string; x: Val }[]; currents: { p: PartyTag; c: { n: string; w: Val }[] }[]; health: Val; crisis: string; shutdown: boolean; last: CycleRow | null; next: NextRow[]; news: LogRow[]; pop: Val;
}
export function overview(w: World): Overview {
  return daily(w, 'over', (us) => {
    const c = federalControl(us), H = SE.tallyFed(us, 'H'), S = SE.tallyFed(us, 'S'), T = SE.tallyStates(us), ids = PA.live(us).filter((p) => p.only === undefined).map((p) => p.id), e = VO.baseline(w, 'us', ids, 'mid').s, B = leanBasis(us), I = institutions(w), M: Record<string, number> = {}, A = after(us, 'm', 'asm'), hB = heldBasis(us, 'H'), sB = heldBasis(us, 'S'), gB = heldBasis(us, 'G'), lB = legBasis(us); for (const x of us.loc.city) { const p = x.al ? us.st[DC].off.G?.p : x.m.p; if (x.m.h && p !== undefined && p !== UNKNOWN) M[p] = (M[p] ?? 0) + 1; }
    return {
      day: w.day, on: usOn(w), play: usPlay(w), sandbox: us.sb === 1, pres: officeRow(w, 'P')!, vp: officeRow(w, 'VP')!, approval: val(us.env.ap, after(us, 'w', 'asm')), approvalNote: APPROVAL_NOTE, control: { pres: partyTag(us, us.fed.pres.h ? c.pres : UNKNOWN), h: c.h.map((p) => partyTag(us, p)), s: c.s.map((p) => partyTag(us, p)), divided: c.divided, hu: c.divided ? 'megosztott kormányzás' : 'egységes kormányzás' }, house: countRows(us, H.seats, hB), senate: countRows(us, S.seats, sB), vac: { h: H.vac, s: S.vac }, court: court(w).by,
      gov: countRows(us, T.gov, gB), chambers: countRows(us, T.ch, lB), tri: countRows(us, T.tri, worst(gB, lB)), legSeats: countRows(us, legSeatsBy(us), lB), mayors: countRows(us, M, heldBasis(us, 'M')), lean: val(VO.lean(w, 'us'), B), top: [partyTag(us, us.env.top[0]), partyTag(us, us.env.top[1])], support: ids.map((id, i) => ({ p: partyTag(us, id), x: val(e[i], B) })).sort((a, b) => (b.x.v ?? 0) - (a.x.v ?? 0)), ideal: PA.publicIdeal(us).map((x, i) => ({ axis: AXES_HU[i], x: val(x, A) })), currents: us.env.top.map((id) => ({ p: partyTag(us, id), c: PA.currents(PA.party(us, id)).map((q) => ({ n: q.n, w: val(q.w, after(us, 'm', 'est')) })) })),
      health: I.health, crisis: I.crisis?.hu ?? '', shutdown: CG.inShutdown(us), last: us.el.hist.length ? simCycle(us, us.el.hist[us.el.hist.length - 1]) : null, next: nextElections(w).slice(0, 8), news: logView(w, { minWt: 0.6, n: 12 }).rows, pop: val(us.st.reduce((s, u) => s + (u.pop || 0), 0), popBasis(us)),
    };
  });
}
/** A modell feltevései és korlátai (az „Adatok” laphoz). */
export const ASSUMPTIONS: readonly string[] = [
  'A játékos ugyanolyan kitalált jelölt, mint a többi, egy eltéréssel: a heti munkaidejét átcsoportosíthatja. Az egyenletes megosztás semmilyen többletet nem ad; a kiemelt terület javul, az elhanyagolt romlik. A jelölti erőben ez tartósan legfeljebb +0,11, illetve −0,08 a kezdőértékhez képest (a szórás kb. 0,25); a többi szereplőnél ilyen változás nincs.',
  'A választók eszménypontjai a négy iránytengelyen modellfeltevések; úgy illeszkednek, hogy a dokumentált 2024-es keresztmetszetet visszaadják.',
  'A körzetek, a települések és az iskolakörzetek pártállása becslés; hivatalos eredmény tagállami és megyei szinten van az adatcsomagban.',
  'A szövetségi szakpolitikai állás és a hatásköri mérleg kezdőértéke modellfeltevés, a tagállamoké részben dokumentált mutatókból, részben a pártok múltbeli irányításából becsült.',
  'A városi tanácsok, megyei testületek és iskolaszékek létszáma a népességből számolt modellfeltevés; a tagjaikról a kezdőnapon nincs dokumentált adat.',
  'A névvel nem dokumentált helyi és tagállami tisztségviselők a kezdőnapon „nincs dokumentált adat” jelölésűek; az első szimulált választás után kitalált személyek töltik be a helyeket.',
  'Az áramlatok neve általános modellnév. Valós személy nincs áramlathoz sorolva; dokumentált csoporttagsága csak a kártyáján, kelettel és forrással áll.',
  'Valós személy csak a zárt eseménylista szerint szerepel: hivatalban van, újraindul a betöltött tisztségéért, eredményt ér el, megbízatása lejár, semlegesen távozik, vagy a hivatali sorrend szerint utódol.',
  'A bizottsági helyek a 119. Kongresszusban dokumentáltak; a későbbiekben a szolgálati idő elve szerinti vetítés, a kitalált tagoké szimuláció.',
  'A tagállami törvényhozások szimulált újrarajzolása nem ad új térképet, csak a körzetek alapértékét tolja el; a kongresszusi körzetek szimulált térképe népszámlálási tömbökből összevont lapokból áll.',
  'A helyi tisztségviselők a modellben a választás napján lépnek hivatalba.',
];
/** Mit nem mond meg a modell (a felületen hiányként jelölendő). */
export const LIMITS: readonly string[] = [
  'Az áramlatok súlyának és a tagállami szakpolitikának nincs tárolt idősora, csak a mai állása.',
  'A régi választási eredmények közül csak a fordulatok és a nagy összesítések maradnak meg; megyei elnökválasztási eredmény csak a legutóbbiról.',
  'A Szenátusi és a képviselőházi szavazások csoportonként összevont cellákban állnak, tagonkénti szavazat nincs.',
  'A tagállami legfelsőbb bíróságoknak csak az összetétele követett, a bíráik nem; a tagállami törvényhozásoknak bizottságai és egyedi ügyei nincsenek nyilvántartva.',
];
/** Az „Adatok” lap: a jelölések jelentése, a források, a kezdőnap rétegei, az adatcsomag azonosítója. */
export interface DataView { bases: { k: VBasis; hu: string }[]; grades: { k: D.Grade; hu: string }[]; holders: { k: HolderBasis; hu: string }[]; entrySrc: { k: UsEntry['src']; hu: string }[]; sources: readonly D.DataSource[]; files: { k: D.PackFile; asOf: string; notes: string[] }[]; start: StartInfo | null; layers: { hu: string; b: VBasis; bHu: string }[]; summary: { doc: number; est: number; pend: { d: number; t: string }[] }; pack: { v: number; dig: string; n: number[] }; seed: string; d0: number; assumptions: readonly string[]; limits: readonly string[]; cite: string }
/** Egy függő változás szövegében az adatcsomag vagy a motor tisztségkulcsa helyett a tisztség magyar megnevezése áll. */
function pendHu(us: UsState, s: string): string {
  const i = s.indexOf(': '), key = i < 0 ? '' : s.slice(0, i), rest = s.slice(i + 2); if (!key || /\s/.test(key)) return s; const up = (x: string): string => `${x[0].toUpperCase()}${x.slice(1)}: ${rest}`;
  if (/^[A-Z]{2}$/.test(key)) return up(`${stateName(stOf(key))} törvényhozása`); const c = /^([A-Z]{2})\/([UL])$/.exec(key); if (c) return up(`${stateName(stOf(c[1]))}, ${chamberHu(stOf(c[1]), c[2] as 'U' | 'L')}`);
  const m = /^([A-Z]+):(.+)$/.exec(key); if (!m) return s; const k = PACK_KIND[m[1]] ?? (m[1] as OfficeKind), d = /^([A-Z]{2})-(\w+)$/.exec(m[2]);
  if ((m[1] === 'U' || m[1] === 'L') && d) { const st = stOf(d[1]); return up(`${st === DC ? 'városi tanácstag' : unicameral(st) ? 'törvényhozó' : m[1] === 'U' ? 'tagállami szenátor' : 'tagállami képviselő'}, ${stateName(st)}, ${d[2]}. körzet`); }
  if (k === 'M') { const q = m[2].length === 7 ? D.placeIndexByGeoid(m[2]) : Number(m[2]); return q >= 0 ? up(titleOf(us, OF.mayor(q))) : up('polgármester'); } return up(titleOf(us, `${k}:${m[2]}`));
}
export function dataView(w: World): DataView {
  return daily(w, 'data', (us) => { const S = startDays(), s = S.find((x) => x.day === us.d0) ?? null, h = <K extends string>(o: Readonly<Record<K, string>>): { k: K; hu: string }[] => (Object.keys(o) as K[]).map((k) => ({ k, hu: o[k] })); return { bases: h(BASIS_LABEL), grades: h(GRADE_LABEL), holders: h(HOLDER_LABEL), entrySrc: h(SRC_HU), sources: D.sources().map(srcView), files: D.PACK_FILES.map((k) => { const m = D.packMeta(k); return { k, asOf: m.asOf, notes: m.notes }; }), start: s, layers: s ? Object.keys(s.layers).map((hu) => ({ hu, b: s.layers[hu], bHu: BASIS_LABEL[s.layers[hu]] })) : [], summary: ((S0) => ({ ...S0, pend: S0.pend.map((p) => ({ d: p.d, t: p.of ? `${titleOf(us, p.of)}: ${p.s}` : pendHu(us, p.t) })) }))(startSummary(w)), pack: { v: us.pk.v, dig: us.pk.dig, n: us.pk.n }, seed: us.seed, d0: us.d0, assumptions: ASSUMPTIONS, limits: LIMITS, cite: D.fedVoteviewCitation() }; });
}
/** Van-e a világban részletes amerikai modell (enélkül a többi függvény nem hívható). */
export const hasView = (w: World): boolean => usHas(w);
