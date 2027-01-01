/**
 * Személyek: a kitalált szereplők létrehozása, neve, vonásai, élete (öregedés, visszavonulás, halál), a lappangó tisztségviselők számolt azonossága és tárolttá válása,
 * a tár karbantartása; a valós személyekre vonatkozó tartalmi szabályok döntési pontjai.
 *
 * Három személyfajta (az azonosító első karaktere dönti el):
 *  - valós (`r…`): neve, születési éve, neme, pártja, dokumentált pályája az adatcsomagból jön; a szimuláció csak a zárt eseménylista elemeit rendelheti hozzá (log.ts);
 *    nincs róla ismertség, megítélés, jelölti erő, áramlat, vonás, botrány, betegség, halál. Kora és bármely személyes jellemzője soha nem ok a szimulációban.
 *  - tárolt kitalált (`f<n>`): `us.ppl.a`; teljes életpályával. Fiktív botrány és bűncselekményi szál kizárólag ilyen személyhez tartozhat.
 *  - lappangó (`~…`): a tömörített helyek betöltői és a tömegesen kezelt versenyek jelöltjei; minden jellemzőjük a `us.seed` és a kulcs függvénye (megtekintésük nem ír az állapotba).
 *
 * Írt mezők: `us.ppl.a` (létrehozás, törlés és a megbízatási mezőkön kívül minden: `n`, `sx`, `b`, `g`, `st`, `home`, `p`, `cau`, `cu`, `fame`, `ap`, `q`, `wc`, `out`, `dead`, `sc`, `seen`, `me`, `lk`), `us.ppl.n`.
 * Esemény: `month` (a tárolt kitalált személyek élete: halálozás és visszavonulás az életkor, a megbízatás és a megítélés függvényében; ismertség és megítélés lassú mozgása; ritkítás).
 * A névadás a `usName` függvényen megy át, amely nem ad vissza valós személy nevével egyező nevet (namekey.ts, realkeys.ts).
 *
 * Megvalósítási megjegyzések:
 *  - Az `init` és a `load` eseményen nincs teendő (a valós személyek a csomagban élnek, a tárolt személynek nincs utólag pótolandó mezője), a valós személyek távozását pedig a hívó kérdezi le a ciklusvégen (`realLeaves`), ezért a modul csak a `month` eseményre iratkozik fel.
 *  - A lappangó személy `g` jeleinek első 7 eleme a vonás, a többi 7 az irány és a stílus ELTÉRÉSE a pártja (áramlata) mindenkori állásától (32 = nincs eltérés, egy lépcső 1/63): így nem függ a párt múltjától;
 *    a `promote` a tárolttá válás napján rögzíti az abszolút értékeket.
 *  - A havi lépés nem érinti a játékost (`me`: a pályájáról a career.ts dönt) és a hivatalba lépésre váró megválasztottat (`us.nx`; a modell egyszerűsítése). Folyamatban lévő verseny jelöltje
 *    elhunyhat: a versenyből a race.ts veszi ki (`dead`, `out`).
 */
import type { PartyId, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { dexp } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { CAPS, UNKNOWN, type OfficeKey, type Pid, type UsElect, type UsPerson, type UsState } from './types.ts';
import { A64, clamp, clamp01, get1, r4, rngFor, setCh, usOf, usRng, yearOf } from './util.ts';
import { IND, NONPART } from './cols.ts';
import { DC, OF, RUNG, USPS, kindOf, levelOf, parseOffice, type OfficeKind } from './office.ts';
import { on } from './hooks.ts';
import { checker } from './check.ts';
import { count, isReal, num, pct, usLog } from './log.ts';
import { isRealName } from './realkeys.ts';
import {
  NAME_GROUPS, countyCols, fedExecTerms, giOfState, givenFreq, givenNames, governorTerms, placeCol, profileColumn, projAnchors, projAsdr, realAt, realByKey, ruleAt, schoolCol, surnameCounts,
  surnameShares, surnames, AS_OF_DAY, mayorRows, officerRows, realKey,
} from './data.ts';
import { officeKind, termLimit, termYears } from './rules.ts';
import { caucusMoved, chamber, elect, electChamber, holder, officeOf, packedCh, realAffil, realParty, setSeatParty, station, termEnd, termsServed, vacate } from './seats.ts';

export { isReal } from './log.ts';
export const isLatent = (pid: Pid | null | undefined): boolean => !!pid && pid.charCodeAt(0) === 126; // '~'
export const isFict = (pid: Pid | null | undefined): boolean => !!pid && pid.charCodeAt(0) === 102; // 'f'

// ---------------------------------------------------------------- modellfeltevések (hangolt állandók)
/**
 * Életkor az első hivatalba lépéskor tisztségfajtánként: [medián, szórás, legkisebb életkor]. Modellfeltevés; mérce: az adatcsomag dokumentált pályái 1993-tól
 * (medián és tizedek: képviselő 50 [37–63], szenátor 54 [43–67], kormányzó 56 [44–67], polgármester 47 [36–69], kormányzóhelyettes 54, főügyész 51, államtitkár 46, bíró 53);
 * a tagállami törvényhozók (hivatalban lévők dokumentált mediánja 58) és a helyi testületek kezdő életkora dokumentálatlan, ezért 48, illetve 45 év. Az alsó korlát az alkotmányos vagy szokásos korhatár.
 */
const AGE: Record<OfficeKind, readonly [number, number, number]> = {
  SB: [45, 10, 21], CC: [45, 11, 21], CB: [48, 11, 21], CE: [50, 10, 25], SH: [48, 8, 25], DA: [47, 8, 28], M: [48, 11, 21], SL: [48, 11.5, 21], SU: [50, 11, 25],
  TR: [52, 9, 25], AU: [52, 9, 25], SP: [52, 9, 25], SS: [49, 9, 25], AG: [51, 8.5, 28], LG: [53, 10, 30], H: [50, 10, 25], D: [50, 10, 25], C: [56, 8, 30], J: [53, 4, 40],
  G: [55, 9, 30], S: [54, 9.5, 30], VP: [57, 9, 35], P: [57, 9, 35],
};
const AGE_MAX = 82;
/**
 * A nők aránya az újonnan megválasztottak között 2026-ban a pályalépcső fokai szerint (0…6). Modellfeltevés; mérce: a dokumentált hivatalban lévők (tagállami törvényhozók 34,6%,
 * képviselők 31,6%, szenátorok 26%, kormányzók 29%) és a 2017 óta először hivatalba lépők (képviselő 33%, szenátor 33%, kormányzó 32%, tagállami tisztségviselő 24–43%).
 */
const WOMEN = [0.38, 0.33, 0.37, 0.34, 0.34, 0.31, 0.27] as const;
/** Az arány évenkénti emelkedése (modellfeltevés; mérce: a törvényhozásokban a nők aránya kb. 0,3–0,5 ponttal nő évente) és felső határa. */
const WOMEN_YEAR = 0.004, WOMEN_MAX = 0.5;
/** Vonások: középérték-eltérés a 0…63 skála közepétől (a politikai pályára lépők önkiválasztása; modellfeltevés, dokumentált mérce nincs) és szórás; a saját irány szórása (3,2 lépcső ≈ 0,05). */
const TRAIT_MU = [6, 0, 3, 2, 1, 0, 3] as const, TRAIT_SD = 12, DEV_SD = 3.2;
/** Ismertség, amelyhez a hivatalban lévő a tisztség foka szerint közelít (modellfeltevés, dokumentált mérce nincs), és a havi közelítés üteme hivatalban, illetve azon kívül. */
const FAME = [0.04, 0.12, 0.12, 0.28, 0.3, 0.55, 0.9] as const, FAME_UP = 0.05, FAME_DOWN = 0.02;
/** A megítélés (0…100) célértéke 50 + AP_Q·erő − AP_SC·botrány; havi közelítés és zaj (háromszögeloszlás ±AP_NOISE között, szórása 1,1 pont; modellfeltevés, dokumentált mérce nincs: a saját választók körében mért támogatottság 35–65 között ingadozik). */
const AP_Q = 12, AP_SC = 30, AP_RATE = 0.06, AP_NOISE = 2.7;
/**
 * Botrány: éves alapesély 0,4% (modellfeltevés, dokumentált mérce nincs), szorozva a feddhetetlenség és a hivatali kitettség tényezőjével; a súly havi szorzója 0,85 (18 hónap alatt 5%-ra csökken);
 * SC_RESIGN súly fölött havi lemondási esély.
 */
export const SC_BASE = 0.004, SC_INTEG = 2.2;
const SC_DECAY = 0.85, SC_RESIGN = 0.6, SC_RESIGN_P = 0.1;
/** Nagyon idős tisztségviselő visszavonulása ciklus közben: 84 éves kortól évi 25% (modellfeltevés); a legfelsőbb bíráknál a scotus.ts dönt. */
const OLD_AGE = 84, OLD_P = 0.25;
/** A tisztség és verseny nélküli személy visszavonulása: két év után évi 30% (65 év fölött évente +2 pont), nyolc év után biztos (modellfeltevés; a tár méretkorlátját szolgálja). */
const IDLE_FROM = 730, IDLE_MAX = 2922, IDLE_P = 0.3, IDLE_AGE = 0.02;
/**
 * Valós személy semleges távozásának esélye egy ciklusvégen: EXIT0 + EXIT1·(a kezdőnap óta eltelt évek), legfeljebb EXIT_MAX; EXIT_END év után biztos.
 * Modellfeltevés; mérce: a követett tisztségek 60–75%-át 4 év, 20–35%-át 8 év után tölti be valós személy, 13–16 év után egyet sem.
 * Mért érték a dokumentált ciklusvégeken, a választási modell mért vereségi arányaival (tests/usa-people.test.ts): kb. 63%, 33%, 0% a 4., 8., 16. év januári hivatalváltásai után.
 * A bírói helyeknél évente egyszer (június 30.) van döntés, ezért külön, kisebb ráta tartozik hozzájuk, és nincs ugrás a biztos távozásra: EXIT_END év után évente legalább egy valós bíró távozik (scotus.ts: departures; a leghosszabb
 * dokumentált szolgálatú). Mérce: a dokumentált ütem évi 0,32–0,40 üresedés; a várható érték az első 12 évben évi kb. 0,5.
 */
export const EXIT_END = 12;
const EXIT0 = 0.045, EXIT1 = 0.04, EXIT_MAX = 0.9, EXIT_J0 = 0.03, EXIT_J1 = 0.008;
const YEAR = 365.2425;

// ---------------------------------------------------------------- azonosság
/** A tárolt kitalált személy (csak `f…` azonosítóra ad vissza értéket). */
export function person(us: UsState, pid: Pid): UsPerson | undefined { return us.ppl.a[pid]; }
/** A valós személy közös sorszáma az adatcsomagban (−1: nem valós vagy ismeretlen kulcs). */
export const giOf = (pid: Pid): number => (isReal(pid) ? realByKey(pid.slice(1)) : -1);

/** A személy neve bármely személyfajtára (ismeretlen vagy üres azonosítóra '' ). A naplószövegekbe soha nem ez kerül, hanem helyőrző (log.ts). */
export function nameOf(us: UsState, pid: Pid): string {
  if (isFict(pid)) return us.ppl.a[pid]?.n ?? '';
  if (isLatent(pid)) return latent(us, pid).n;
  const gi = giOf(pid); return gi < 0 ? '' : realAt(gi).name;
}
/** Születési év (0 = nincs adat – valós személynél a felület „nincs adat” feliratot mutat), nem (−1 = nincs adat), életkor a megadott napon (−1 = nincs adat). */
export function birthOf(us: UsState, pid: Pid): number {
  if (isFict(pid)) return us.ppl.a[pid]?.b ?? 0;
  if (isLatent(pid)) return core(us, pid, true).b;
  const gi = giOf(pid); return gi < 0 ? 0 : realAt(gi).born;
}
export function sexOf(us: UsState, pid: Pid): -1 | 0 | 1 {
  if (isFict(pid)) return us.ppl.a[pid]?.sx ?? -1;
  if (isLatent(pid)) return core(us, pid, true).sx;
  const gi = giOf(pid); return gi < 0 ? -1 : realAt(gi).sex;
}
/** Életkor: a naptári évek különbsége (a születésnap sem dokumentált, sem sorsolt adat nincs róla). */
export function ageOf(us: UsState, pid: Pid, day: number): number { const b = birthOf(us, pid); return b > 0 ? yearOf(day) - b : -1; }

/** A személy pártja: valósnál a dokumentált párt (a szimuláció nem változtatja), kitaláltnál a tárolt, lappangónál a hely oszlopából. '' = független, UNKNOWN = nem dokumentált. */
export function partyOf(us: UsState, pid: Pid): PartyId | '' {
  if (isFict(pid)) return us.ppl.a[pid]?.p ?? UNKNOWN;
  if (isReal(pid)) return realParty(us, pid);
  if (!isLatent(pid)) return UNKNOWN;
  const s = stored(us, pid); if (s) return s.p;
  const k = parseLatent(pid); if (k.cand) return UNKNOWN;
  const h = holder(us, k.of); return h && h.h === pid && h.p !== '~' ? h.p : UNKNOWN;
}
/** A tagállam, amelyhez a személy kötődik (sorszám; −1 = nem ismert). */
export function stateOf(us: UsState, pid: Pid): number {
  if (isFict(pid)) return us.ppl.a[pid]?.st ?? -1;
  if (isLatent(pid)) return stOfOffice(parseLatent(pid).of);
  const gi = giOf(pid); return gi < 0 ? -1 : realAffil(us, gi).st;
}
/** A tisztségkulcs tagállama; a helyi kulcsoké az adatcsomag oszlopából (−1: nem kötődik tagállamhoz). */
export function stOfOffice(of: OfficeKey): number {
  const r = parseOffice(of); if (r.st >= 0) return r.st;
  const c = r.k === 'CE' || r.k === 'SH' || r.k === 'DA' || r.k === 'CB' ? countyCols().st : r.k === 'M' || r.k === 'CC' ? placeCol('st') : r.k === 'SB' ? schoolCol('st') : null;
  return c && r.i >= 0 && r.i < c.length ? c[r.i] : -1;
}

// ---------------------------------------------------------------- lappangó személyek
/** Lappangó személy számolt azonossága: név, nem, születési év, vonások (`g`, mint UsPerson.g, de az irány és a stílus helyén a párttól való eltérés áll: 32 = nincs), valamint a kulcsból kiolvasott hely (jelöltnél a megpályázott tisztség) és év. Azonos kulcsra mindig ugyanaz. */
export interface LatentInfo { id: Pid; n: string; sx: 0 | 1; b: number; g: string; of?: OfficeKey; y0?: number }
interface LatentKey { of: OfficeKey; y: number; cand: boolean }
function parseLatent(pid: Pid): LatentKey {
  const cand = pid.startsWith('~c:'), at = pid.lastIndexOf('@'), hash = cand ? pid.lastIndexOf('#') : pid.length;
  const of = pid.slice(cand ? 3 : 1, at); let y = Number(pid.slice(at + 1, hash));
  if (at < 0 || hash <= at || !(y > 0) || !(kindOf(of) in RUNG)) throw new Error('hibás lappangó személykulcs: ' + pid);
  if (y > 4000) y = yearOf(y); // időközi verseny: a kulcsban nap áll
  return { of, y, cand };
}
interface Core { sx: 0 | 1; b: number; g: number[] }
/** A sorsolt alapadatok (név nélkül), ebben a sorrendben: nem, születési év, 7 vonás és 7 eltérés a 0…63 skálán. `y`: a hivatalba lépés vagy a létrehozás éve. */
function draw(r: Rng, k: OfficeKind, y: number, short = false): Core {
  const women = clamp(WOMEN[RUNG[k]] + WOMEN_YEAR * (y - 2026), 0.05, WOMEN_MAX), sx: 0 | 1 = r.f() < women ? 1 : 0;
  const [m, sd, lo] = AGE[k], b = y - Math.round(clamp(r.n(m, sd), lo, AGE_MAX)), g: number[] = [];
  if (short) return { sx, b, g }; // csak nem és születési év kell (tömeges választásnál sok ezer helyre)
  for (let i = 0; i < 7; i++) g.push(clamp(Math.round(r.n(32 + TRAIT_MU[i], TRAIT_SD)), 0, 63));
  for (let i = 0; i < 7; i++) g.push(clamp(Math.round(r.n(32, DEV_SD)), 0, 63));
  return { sx, b, g };
}
/** Lappangó tisztségviselő születési éve, ha a kulcs részei (fajta, a megválasztás éve) már ismertek: a tömeges választások gyors útja, értéke a `birthOf`-éval azonos. */
export const latentBirth = (us: UsState, pid: Pid, k: OfficeKind, y: number): number => draw(rngFor(us, 'person', pid), k, y, true).b;
function core(us: UsState, pid: Pid, short = false): Core { const k = parseLatent(pid); return draw(rngFor(us, 'person', pid), kindOf(k.of), k.y, short); }
const enc = (g: readonly number[]): string => { let s = ''; for (const x of g) s += A64[x]; return s; };
export function latent(us: UsState, pid: Pid): LatentInfo {
  const k = parseLatent(pid), c = draw(rngFor(us, 'person', pid), kindOf(k.of), k.y);
  return { id: pid, n: usName(us, pid, { st: stOfOffice(k.of), sx: c.sx, b: c.b }), sx: c.sx, b: c.b, g: enc(c.g), of: k.of, y0: k.y };
}
/** Lappangó kulcs egy tömörített hely betöltőjéhez (`~<tisztségkulcs>@<év>`), illetve tömegesen kezelt verseny jelöltjéhez (`~c:<verseny>#<k>`). */
export const latentKey = (of: OfficeKey, y0: number): Pid => `~${of}@${y0}`;
export const latentCand = (raceId: string, k: number): Pid => `~c:${raceId}#${k}`;
/** A lappangó kulcsból tárolttá vált személy, ha van. */
export function stored(us: UsState, key: Pid): UsPerson | undefined { const id = lkOf(us).get(key), p = id === undefined ? undefined : us.ppl.a[id]; return p?.lk === key ? p : undefined; }
/** Lappangó kulcs → tárolt személy. Csak a tárból számolt mutató: a tár objektumához kötött, az `add` helyben bővíti, a törölt személy sora a lekérdezéskor esik ki. */
const LK = new WeakMap<UsState['ppl']['a'], Map<Pid, Pid>>();
function lkOf(us: UsState): Map<Pid, Pid> { const a = us.ppl.a; let m = LK.get(a); if (!m) { m = new Map(); for (const id of Object.keys(a)) { const k = a[id].lk; if (k !== undefined && !m.has(k)) m.set(k, id); } LK.set(a, m); } return m; }

// ---------------------------------------------------------------- tárolt kitalált személyek
/**
 * A tárolt személyek a tár sorrendjében (`Object.values(us.ppl.a)`), gyorsítótárból. A tár tárgyához és a sorszámlálóhoz (`us.ppl.n`) kötött; a tárba csak az `add` vesz fel (a lista végére), és csak
 * a `thin` töröl belőle (új listát ad), ezért a lista mindig a tárral egyezik. Csak olvasható; a hívó bejárás közben nem hozhat létre személyt.
 */
export function persons(us: UsState): readonly UsPerson[] {
  const a = us.ppl.a, o = LIST.get(a);
  if (o && o.n === us.ppl.n) { const L = o.l, z = L.length - 1; if (z < 0 || (a[L[0].id] === L[0] && a[L[z].id] === L[z])) return L; }
  const l = Object.values(a); LIST.set(a, { n: us.ppl.n, l }); return l;
}
const LIST = new WeakMap<UsState['ppl']['a'], { n: number; l: UsPerson[] }>();
export interface NewPerson {
  st: number; party: PartyId | ''; home?: number;
  /** ha nincs megadva: a tagállam népességi összetételéből és a korosztályi eloszlásból sorsolt név, nem és születési év (a `key` adja a sorsolás magját) */
  name?: string; sx?: 0 | 1; b?: number;
  cu?: string; cau?: PartyId;
  /** jelölti erő −1…1 és ismertség 0…1 (alapérték: sorsolt, a pályalépcső fokához illő) */
  q?: number; fame?: number;
  /** a sorsolás kulcsa (pl. a verseny azonosítója és a jelölt sorszáma): azonos kulcs azonos személyt ad; ha tisztségkulccsal kezdődik (`<tisztségkulcs>@…`), a kor, a nem és az erő eloszlása ahhoz a fokhoz igazodik */
  key: string;
  me?: 1;
  /**
   * Név nélküli kulcs a személyhez kötött sorsolásokhoz (race.ts: `key`): `~c:` kezdetű, a világban egyedi. Nélküle ezek a sorsolások a névből és a születési évből indulnak, vagyis a hívótól kapott név
   * átírása más eredményt adna. A `~c:` előtag kell, mert a többi `lk` értéket a seats.ts egy hely kulcsaként olvassa.
   */
  lk?: string;
  /**
   * A tárolt 14 vonásjel (`UsPerson.g`: hét vonás, négy irány, három stílus) a hívótól: változatlanul kerül a tárba, és az első hétből számolódik a jelölti erő (ha `q` nincs megadva). A `create` minden sorsolása
   * akkor is ugyanabban a sorrendben lefut, ezért a többi jellemző nem függ tőle.
   */
  g?: string;
  /** a fiktív világmodul szereplője (types.ts: UsPerson.fic) */
  fic?: 1;
}
/** Jelölti erő a vonásokból (karizma, szakmai felkészültség, tárgyalókészség, vezetői képesség átlaga), a pályalépcső fokából és egyéni szórásból (modellfeltevés; szórása ≈ 0,25). */
function strength(g: readonly number[], rung: number, noise: number): number { return r4(clamp(((g[2] + g[3] + g[5] + g[6]) / 252 - 0.53) * 2.2 + 0.03 * (rung - 2) + 0.14 * noise, -1, 1)); }
/** A tárolt vonásjelek (`UsPerson.g`): a hét vonás, majd az irány és a stílus abszolút jelei: a párt (ha ismert, az áramlat) mostani állása és a személy rögzített eltérése. */
function signs(us: UsState, party: PartyId | '', cu: string | undefined, g: readonly number[]): string {
  let b: { pos: number[]; sty: number[] } | undefined; for (const x of us.par) if (x.id === party) { b = x; if (cu !== undefined) for (const c of x.cur) if (c.id === cu) { b = c; break; } break; }
  let s = ''; for (let i = 0; i < 7; i++) s += A64[g[i]];
  for (let i = 0; i < 7; i++) s += A64[clamp(Math.round((b ? (i < 4 ? b.pos[i] : b.sty[i - 4]) : 0.5) * 63 + g[7 + i] - 32), 0, 63)];
  return s;
}
function add(w: World, o: { n: string; c: Core; st: number; party: PartyId | ''; home?: number; cu?: string; cau?: PartyId; q: number; fame: number; lk?: Pid; me?: 1; g?: string; fic?: 1 }): UsPerson {
  const us = usOf(w), id = 'f' + us.ppl.n++, list = LIST.get(us.ppl.a);
  const p: UsPerson = { id, n: o.n, sx: o.c.sx, b: o.c.b, g: o.g ?? signs(us, o.party, o.cu, o.c.g), st: o.st, p: o.party, car: [], fame: r4(clamp01(o.fame)), q: r4(clamp(o.q, -1, 1)), seen: w.day };
  if (o.home !== undefined) p.home = o.home; if (o.cu !== undefined) p.cu = o.cu; if (o.cau !== undefined && o.party === '') p.cau = o.cau; if (o.lk !== undefined) p.lk = o.lk; if (o.me) p.me = 1; if (o.fic) p.fic = 1;
  if (o.lk !== undefined) lkOf(us).set(o.lk, id); us.ppl.a[id] = p; if (list && list.n === us.ppl.n - 1) { list.l.push(p); list.n++; }
  // tömeges létrehozásnál (jelöltállítás) a teljes korlát elérése előtt ritkít; az ugyanazon a napon érintett személyek védettek, mert a hívó még nem jegyezte be őket
  if (us.ppl.n % 64 === 0 && persons(us).length > CAPS.held + CAPS.cand + CAPS.bench + CAPS.retired - 128) thin(w, w.day);
  return p;
}
const SIGNS = /^[A-Za-z0-9_-]{14}$/;
/** Új tárolt kitalált személy. A név soha nem egyezik valós személy nevével (újrasorsolás; a kézzel megadott nevet is ellenőrzi, és szükség esetén hibát ad vissza: `null`). */
export function create(w: World, o: NewPerson): UsPerson | null {
  const us = usOf(w), y = yearOf(w.day), at = o.key.indexOf('@'), kk = at > 0 ? kindOf(o.key.slice(0, at)) : 'SL', k: OfficeKind = kk in RUNG ? kk : 'SL';
  const name = o.name === undefined ? undefined : o.name.trim().replace(/\s+/g, ' ');
  if (name !== undefined && (!name || name.length > 60 || /[{}<>"]/.test(name) || isRealName(name))) return null;
  if (o.g !== undefined && !SIGNS.test(o.g)) throw new Error('hibás vonásjelek: ' + o.g);
  if (o.lk !== undefined && (!/^~c:[\w./:-]{1,40}$/.test(o.lk) || stored(us, o.lk))) throw new Error('hibás vagy már foglalt személykulcs: ' + o.lk);
  const r = rngFor(us, 'new', o.key), c = draw(r, k, y), z = r.n(), f = r.f();
  if (o.sx !== undefined) c.sx = o.sx; if (o.b !== undefined) c.b = o.b; if (o.g !== undefined) for (let i = 0; i < 7; i++) c.g[i] = get1(o.g, i);
  return add(w, {
    n: name ?? usName(us, 'new/' + o.key, { st: o.st, sx: c.sx, b: c.b }), c, st: o.st, party: o.party, home: o.home, cu: o.cu, cau: o.cau, me: o.me, g: o.g, fic: o.fic, lk: o.lk,
    q: o.q ?? strength(c.g, RUNG[k], z), fame: o.fame ?? FAME[Math.max(0, RUNG[k] - 1)] * (0.4 + 0.6 * f),
  });
}
/** Lappangó személy tárolttá tétele a számolt jellemzőinek megtartásával (`lk` őrzi a kulcsot). `o`: a helyéről ismert tények (párt, tagállam, megye, áramlat). Már tárolt kulcsra a meglévő személyt adja vissza. */
export function promote(w: World, pid: Pid, o: { st: number; party: PartyId | ''; home?: number; cu?: string }): UsPerson {
  const us = usOf(w); if (!isLatent(pid)) throw new Error('csak lappangó személy tehető tárolttá: ' + pid);
  const had = stored(us, pid); if (had) return had;
  const k = parseLatent(pid), c = core(us, pid), r = rngFor(us, 'promote', pid), z = r.n(), f = r.f(), rung = RUNG[kindOf(k.of)];
  return add(w, {
    n: usName(us, pid, { st: stOfOffice(k.of), sx: c.sx, b: c.b }), c, st: o.st, party: o.party, home: o.home, cu: o.cu, lk: pid,
    q: strength(c.g, rung, z), fame: k.cand ? FAME[Math.max(0, rung - 1)] * (0.4 + 0.6 * f) : FAME[rung] * (0.7 + 0.6 * f),
  });
}
/** A tárolt kitalált személy; valós, lappangó vagy ismeretlen azonosítóra hibát dob (a módosító függvények közös belépési pontja). */
function need(w: World, pid: Pid, what: string): UsPerson {
  if (isReal(pid)) throw new Error(`valós személyre nem alkalmazható (${what}): ${pid}`);
  const p = usOf(w).ppl.a[pid]; if (!p) throw new Error(`nincs ilyen tárolt kitalált személy (${what}): ${pid}`); return p;
}
/** A személy megjelölése érintettként (a ritkítás a rég nem érintett, tisztség nélküli személyekkel kezdi). */
export function touch(w: World, pid: Pid): void { need(w, pid, 'touch').seen = w.day; }
/**
 * Költözés: a kitalált személy tagállama és lakóhelye (megye). Csak tisztség és jelöltség nélkül: a tisztség és a verseny a tagállamhoz kötött, a versenyek és a nap közös jelöltforrása a lakóhelyet már beszámította.
 * Hibát dob valós személyre, elhunytra, tisztségviselőre, jelöltre (elnökjelölési küzdelemben is), hivatalba lépésre váróra, és ha a megye nem a tagállamé.
 */
export function setHome(w: World, pid: Pid, st: number, home: number): void {
  const us = usOf(w), p = need(w, pid, 'setHome'); if (p.dead !== undefined) throw new Error('elhunyt személy nem költözhet: ' + pid);
  if (p.of !== undefined) throw new Error(`tisztségviselő nem költözhet (${p.of}): ${pid}`); if (running(us).has(pid) || us.nx.some((e) => e.h === pid)) throw new Error('versenyben induló vagy hivatalba lépésre váró személy nem költözhet: ' + pid);
  if (!us.st[st] || countyCols().st[home] !== st) throw new Error(`a megye nem a tagállamé: ${home} (${st})`);
  if (p.st === st && p.home === home) return; p.st = st; p.home = home; MOVED.set(us, homeStamp(us) + 1);
}
/**
 * A játékos személyének kijelölése (`pid`) vagy a jelölés megszüntetése (`null`). Legfeljebb egy megjelölt személy van: a korábbi jelölés törlődik. Csak élő kitalált személy jelölhető.
 * A megjelölt személyről a motor nem dönt: nem vonultatja vissza, nem ritkítja ki a tárból, nem indítja újra és nem lépteti vissza versenyben, és a tartalékból sem állítja jelöltnek.
 */
export function setMe(w: World, pid: Pid | null): void {
  const us = usOf(w); if (pid !== null && need(w, pid, 'setMe').dead !== undefined) throw new Error('elhunyt személy nem lehet a játékosé: ' + pid);
  let changed = false; for (const p of persons(us)) if (p.me && p.id !== pid) { delete p.me; changed = true; }
  if (pid !== null) { const p = us.ppl.a[pid]; if (!p.me) { p.me = 1; changed = true; } }
  if (changed) MOVED.set(us, homeStamp(us) + 1); // a megjelölt személy nem tartalék: a nap közös jelöltforrása újraépíti a tartalékot
}
/** Hányszor költözött tárolt személy ebben a világban a folyamat során: a nap közös jelöltforrása (race.ts: dayPool) ennek változásakor újraépíti a tagállamonkénti tartalékot. Csak gyorsítótárhoz; más világ költözései nem érintik. */
const MOVED = new WeakMap<UsState, number>();
export const homeStamp = (us: UsState): number => MOVED.get(us) ?? 0;

const part = (p: UsPerson, from: number, n: number): number[] => { const o: number[] = []; for (let i = 0; i < n; i++) o.push(get1(p.g, from + i) / 63); return o; };
/** A kitalált személy vonásai 0…1 skálán (7 elem, az elitréteg sorrendjében: ambíció, lojalitás, karizma, szakmai kompetencia, feddhetetlenség, tárgyalókészség, vezetői képesség), saját iránya (4) és stílusa (3). */
export function traits(p: UsPerson): number[] { need1(p); return part(p, 0, 7); }
export function ownPos(p: UsPerson): number[] { need1(p); const g = p.g; return [get1(g, 7) / 63, get1(g, 8) / 63, get1(g, 9) / 63, get1(g, 10) / 63]; }
export function ownSty(p: UsPerson): number[] { need1(p); return part(p, 11, 3); }
/**
 * Egy most kiválasztott, tisztséget még nem viselt kitalált személy saját iránya a `to` irány felé, a távolság `k` hányadával (0…1): a jelölő hivatal nem átlagos párttagot, hanem a célzott irányhoz közel állót keres.
 * Csak a létrehozás napján hívható; tisztségben ülő személyen hiba (az üléslapok gyorsítótára a vonásszövegre épül).
 */
export function lean4(w: World, pid: Pid, to: readonly number[], k: number): void {
  const p = need(w, pid, 'lean4'); if (p.of !== undefined || p.car.length) throw new Error('csak új, tisztséget nem viselt személy iránya igazítható: ' + pid); const x = ownPos(p); let s = '';
  for (let a = 0; a < 4; a++) s += A64[clamp(Math.round(63 * (x[a] + clamp01(k) * (to[a] - x[a]))), 0, 63)]; p.g = p.g.slice(0, 7) + s + p.g.slice(11);
}
function need1(p: UsPerson): void { if (!isFict(p.id)) throw new Error('csak kitalált személynek vannak vonásai: ' + p.id); }

/** A személyt érintő bejegyzés szintje: a tisztségé, annak híján az utolsó pályaállomásé. */
const levelFor = (p: UsPerson): 'F' | 'S' | 'L' => { const of = p.of ?? (p.car.length ? p.car[p.car.length - 1][2] : ''); return of ? levelOf(of) : 'S'; };
/** `RUNG[kindOf(of)]` szövegkivágás nélkül, a kulcs első betűiből (−1: ismeretlen fajta). */
const RUNG_AT = new Int8Array(27 * 128).fill(-1); for (const k of Object.keys(RUNG) as OfficeKind[]) RUNG_AT[(k.charCodeAt(0) - 64) * 128 + (k.length > 1 ? k.charCodeAt(1) : 0)] = RUNG[k];
function rungOf(of: OfficeKey): number {
  const n = of.length, a = of.charCodeAt(0) - 64, b = n > 1 ? of.charCodeAt(1) : 58; if (!(a > 0 && a < 27)) return -1;
  return b === 58 ? RUNG_AT[a * 128] : b < 128 && (n === 2 || of.charCodeAt(2) === 58) ? RUNG_AT[a * 128 + b] : -1;
}
/** A legmagasabb pályalépcsőfok, amelyet a személy betöltött (−1: még nem viselt tisztséget). */
function topRung(p: UsPerson): number { let m = p.of ? rungOf(p.of) : -1; for (const s of p.car) { const c = s[1]; if (c === 'E' || c === 'R' || c === 'A' || c === 'S') { const r = rungOf(s[2]); if (r > m) m = r; } } return m; }

/** Csak kitalált személyre (valós azonosítóra hibát dobnak): pártváltás, áramlat, ismertség/megítélés/erő/kassza mozgása, botrány, visszavonulás, halál. `quiet`: tömeges átlépésnél (kiválás, beolvadás) nincs egyéni naplóbejegyzés, a pályaállomás akkor is rögzül. */
export function setParty(w: World, pid: Pid, party: PartyId | '', why: string[], cau?: PartyId, quiet?: 1): void {
  const us = usOf(w), p = need(w, pid, 'setParty'), from = p.p, was = p.cau;
  if (party !== '' && !us.par.some((x) => x.id === party && x.end === undefined)) throw new Error('nem élő párt: ' + party);
  if (party === '' && cau !== undefined) p.cau = cau; else delete p.cau;
  if (from === party) { if (p.of && p.cau !== was) caucusMoved(us); return; } // az ülésező független tag átült: a kamarák összesítése elavult
  p.p = party; delete p.cu; CUR++; FATE++; p.seen = w.day;
  const of = p.of; if (of && !isLegSeat(of)) setSeatParty(w, of, party); // a hely pártja a személlyel együtt változik
  for (const e of us.nx.filter((x) => x.h === pid && x.p !== party && !(x.p === NONPART && packedCh(us, x.of) !== undefined))) elect(w, { ...e, p: party }); // a hivatalba lépésre váró tétel is az új párttal lép életbe
  legParty(w, p);
  station(w, pid, 'W', of ?? '', party);
  if (!quiet) usLog(w, { k: 'party', lv: levelFor(p), t: of ? '{p0} pártot váltott ({o0}).' : '{p0} pártot váltott.', why, a: [pid], o: of ? [of] : undefined, p: [from, party], wt: 0.3 + 0.08 * Math.max(0, topRung(p)) });
}
/** Hányszor változott a folyamatban (bármely világban) egy tárolt személy áramlata; gyorsítótárak érvényesítéséhez (parties.ts: census). Az áramlatot csak a `setParty` és a `setCurrent` írja át. */
let CUR = 0;
/** Hányszor halt meg, vonult vissza, tért vissza, váltott pártot vagy került ki a tárból a folyamatban (bármely világban) egy tárolt személy: amíg nem nő, egy verseny jelöltjei közül senki nem esett ki (race.ts: a heti és havi átnézés). */
let FATE = 0;
export const fateStamp = (): number => FATE;
export const currentStamp = (): number => CUR;
export function setCurrent(w: World, pid: Pid, cu: string | undefined): void {
  const p = need(w, pid, 'setCurrent'); CUR++; if (cu === undefined) { delete p.cu; return; }
  if (!usOf(w).par.find((x) => x.id === p.p)?.cur.some((c) => c.id === cu)) throw new Error(`nincs ilyen áramlat a személy pártjában: ${p.p}/${cu}`);
  p.cu = cu; legParty(w, p);
}
const isLegSeat = (of: OfficeKey): boolean => of.startsWith('SL:') || of.startsWith('SU:');
/**
 * A névvel nyilvántartott tagállami törvényhozó pártjának és áramlatának átvezetése a kamara oszlopaiba: a mostani helyére és a megválasztott, még meg nem alakult összetételbe (a megalakulás ezt az összetételt emeli át,
 * ezért a közben pártot váltó tag különben a régi pártjával ülne be). A pártonkívüli kamara jele nem változik.
 */
function legParty(w: World, p: UsPerson): void {
  const us = usOf(w), st = p.of && isLegSeat(p.of) ? parseOffice(p.of).st : p.st, u = us.st[st]; if (!u) return;
  const ch = p.p === '' ? IND : us.par.find((x) => x.id === p.p)!.ch, cu = p.cu ?? '.';
  for (const k of ['U', 'L'] as const) {
    const c = chamber(us, st, k); if (!c) continue;
    for (const s of Object.keys(c.h)) if (c.h[+s] === p.id && c.p[+s] !== NONPART && (c.p[+s] !== ch || c.c[+s] !== cu)) setSeatParty(w, OF.leg(st, k, +s), p.p);
    const nx = c.nx; if (nx) for (const s of Object.keys(nx.h)) if (nx.h[+s] === p.id && nx.p[+s] !== NONPART && (nx.p[+s] !== ch || nx.c[+s] !== cu)) electChamber(w, st, k, { ...nx, p: setCh(nx.p, +s, ch), c: setCh(nx.c, +s, cu) });
  }
}
export function bump(w: World, pid: Pid, d: { fame?: number; ap?: number; q?: number; wc?: number }): void {
  const p = need(w, pid, 'bump');
  if (d.fame) p.fame = r4(clamp01(p.fame + d.fame)); if (d.ap) p.ap = r1(clamp((p.ap ?? 50) + d.ap, 0, 100));
  if (d.q) p.q = r4(clamp(p.q + d.q, -1, 1)); if (d.wc) p.wc = r4(Math.max(0, (p.wc ?? 0) + d.wc));
}
const r1 = (x: number): number => Math.round(x * 10) / 10;
/** Fiktív botrány: súlyosság 0…1; hat a megítélésre és az indulási esélyekre, a párt hitelére (parties.ts) a hívó dolga. */
export function scandal(w: World, pid: Pid, sev: number, why: string[]): void {
  const p = need(w, pid, 'scandal'), s = clamp01(sev), ap = p.ap ?? 50, of = p.of;
  p.sc = r4(Math.max(p.sc ?? 0, s)); p.ap = r1(clamp(ap - 22 * s, 0, 100)); p.fame = r4(clamp01(p.fame + 0.1 * s)); p.seen = w.day;
  usLog(w, {
    k: 'person', lv: levelFor(p), t: of ? '{p0} (kitalált szereplő) botrányba keveredett: {o0}.' : '{p0} (kitalált szereplő) botrányba keveredett.', why, a: [pid], o: of ? [of] : undefined, p: [p.p],
    fx: [`megítélése ${num(ap)} → ${num(p.ap)}`, `a botrány súlya ${num(p.sc, 2)}`], wt: 0.2 + 0.4 * s,
  });
}
export function retire(w: World, pid: Pid, why: string[]): void {
  const p = need(w, pid, 'retire'); if (p.dead !== undefined || p.out !== undefined) return;
  const of = p.of, top = topRung(p), lv = levelFor(p);
  p.out = w.day; FATE++; // a megüresedés előtt: a hely azonnali betöltése már ne hívja vissza
  if (of) vacate(w, of, 'resign', { why, quiet: 1 });
  p.seen = w.day; delete p.sc; count(w, 'person.out');
  // a tisztség nélküli, magasabb tisztséget soha nem viselt személyek csendben távoznak
  if (of || top >= 3) usLog(w, { k: 'person', lv, t: of ? '{p0} lemondott tisztségéről, és visszavonult a közélettől: {o0}.' : '{p0} visszavonult a közélettől.', why, a: [pid], o: of ? [of] : undefined, p: [p.p], wt: 0.15 + 0.08 * Math.max(0, top) });
}
export function die(w: World, pid: Pid): void {
  const p = need(w, pid, 'die'); if (p.dead !== undefined) return;
  const of = p.of, top = topRung(p), lv = levelFor(p), age = yearOf(w.day) - p.b, why = [`életkora ${age} év`, `az ilyen korúak éves halálozási aránya ${pct(yearRate(p.sx, age, yearOf(w.day)))}`];
  p.dead = w.day; p.out ??= w.day; FATE++; // a megüresedés előtt: a hely azonnali betöltése már ne találja élőnek
  if (of) vacate(w, of, 'dead', { why, quiet: 1 });
  p.seen = w.day; delete p.sc; count(w, 'person.dead');
  if (of || top >= 3) usLog(w, { k: 'person', lv, t: of ? '{p0} hivatali ideje alatt elhunyt: {o0}.' : '{p0} elhunyt.', why, a: [pid], o: of ? [of] : undefined, p: [p.p], wt: (of ? 0.25 : 0.12) + 0.08 * Math.max(0, top) });
}
/** Visszatérés a közéletbe (korábban visszavonult vagy vereséget szenvedett kitalált személy újra indulhat). */
export function comeback(w: World, pid: Pid): void {
  const p = need(w, pid, 'comeback'); if (p.dead !== undefined) throw new Error('elhunyt személy nem térhet vissza: ' + pid);
  p.seen = w.day; if (p.out === undefined) return;
  const y = (w.day - p.out) / YEAR; delete p.out; FATE++; count(w, 'person.back');
  if (topRung(p) >= 3) usLog(w, { k: 'person', lv: levelFor(p), t: '{p0} visszatért a közéletbe.', why: [`${num(y)} évvel a visszavonulása után`, `jelölti ereje ${num(p.q, 2)}, ismertsége ${pct(p.fame)}`], a: [pid], p: [p.p] });
}

// ---------------------------------------------------------------- valós személyek: a zárt eseménylista döntési pontjai
/** A cikluskorlát a kezdőnapi és a mostani szabály szerint is; a szigorúbb számít (szabályváltozás valós személy indulási jogát nem bővítheti). 0 = nincs. */
function strictLimit(w: World, of: OfficeKey): number {
  const us = usOf(w), now = termLimit(w, of), st = parseOffice(of).st, touched = Object.keys(us.evo.ru).length > 0 || (st >= 0 && Object.keys(us.st[st].ru).length > 0);
  if (!touched) return now;
  const S = us.st.slice(); if (st >= 0) S[st] = { ...S[st], ru: {} }; // csak a tisztség tagállamának és a szövetségnek a szabályai számítanak
  const w0: World = { ...w, us: { ...us, st: S, evo: { ...us.evo, ru: {} } } }, then = termLimit(w0, of);
  return now > 0 && then > 0 ? Math.min(now, then) : Math.max(now, then);
}
/** A valós személy ciklusainak száma a tisztségben; elnöknél, valamint összesített kormányzói korlátnál a megszakítással töltött korábbi, dokumentált ciklusok is számítanak. */
function realServed(w: World, pid: Pid, of: OfficeKey): number {
  const us = usOf(w), n = termsServed(w, of), gi = giOf(pid), r = parseOffice(of);
  const sim = us.ppl.r[pid]?.car.reduce((s, x) => s + (x[2] !== of ? 0 : x[1] === 'E' ? 1 : x[1] === 'R' ? Number(x[3] ?? 1) : 0), 0) ?? 0;
  if (r.k === 'P') return Math.max(n, sim + fedExecTerms().filter((t) => t.office === 'P' && t.row === gi && t.how === 'el' && t.start <= us.d0).length);
  if (r.k !== 'G' || String(ruleAt(r.st, 'gov.limit', us.d0)?.v ?? '').startsWith('2c')) return n;
  let days = 0; for (const t of governorTerms()) if (t.st === r.st && giOfState(t.person) === gi && t.start <= us.d0) days += (t.end < 0 ? us.d0 : Math.min(t.end, us.d0)) - t.start;
  return Math.max(n, sim + Math.ceil(days / YEAR / Math.max(1, termYears(w, of)) - 0.5));
}
/** A kezdőnap előtt eldőlt, még várakozó változások (a várók sorából szűrve; a sor tárgya és az `us.sv` számláló érvényesíti). */
const PEND = new WeakMap<UsState, { sv: number; n: number; a: UsElect[] }>();
function pending(us: UsState): readonly UsElect[] { const o = PEND.get(us); if (o && o.sv === us.sv && o.n === us.nx.length) return o.a; const a = us.nx.filter((e) => e.src === 'pend'); PEND.set(us, { sv: us.sv, n: us.nx.length, a }); return a; }
let NOTED: Set<string> | null = null;
/**
 * A dokumentáltan nem induló hivatalban lévők (`<személy>|<tisztség>`): az adatcsomag `l` (cikluskorlát miatt nem indulhat újra) és `r` (nem indul újra) megjegyzései a nagyvárosi vezetőknél és a
 * tagállami tisztségviselőknél. A megjegyzés a csomag állapotnapján ismert tény, ezért korábbi kezdőnapnál nem számít (utólagos ismeret volna).
 */
export function documentedLeaver(us: UsState, pid: Pid, of: OfficeKey): boolean {
  if (us.d0 < AS_OF_DAY) return false;
  if (!NOTED) {
    NOTED = new Set(); const K = { L: 'LG', A: 'AG', S: 'SS', T: 'TR', U: 'AU' } as Record<string, string>, no = (n: string): boolean => n === 'l' || n === 'r';
    for (const m of mayorRows()) if (m.gi >= 0 && m.place >= 0 && no(m.nextNote)) NOTED.add(`r${realKey(m.gi)}|${m.st === DC ? 'G:DC' : 'M:' + m.place}`);
    for (const o of officerRows()) if (o.gi >= 0 && no(o.termEndNote) && K[o.kind]) NOTED.add(`r${realKey(o.gi)}|${K[o.kind]}:${USPS[o.st]}`);
  }
  return NOTED.has(pid + '|' + of);
}
/** Indulhat-e a valós személy a megadott tisztségért: csak a jelenleg betöltött tisztségének újabb ciklusáért, ha a kezdőnapon hatályos szabályok (cikluskorlát) engedik, az adatcsomag nem dokumentálja, hogy nem indul újra, és a szolgálati horizontja nem járt le. */
export function realCanRun(w: World, pid: Pid, of: OfficeKey): boolean {
  // az elnöki választás minden szereplője kitalált: valós személy sem elnöknek, sem alelnöknek nem indul (az alelnöki tisztségért önállóan nem is lehet indulni)
  if (of === 'P' || of === 'VP') return false;
  const us = usOf(w); if (!isReal(pid) || officeOf(us, pid) !== of || officeKind(w, of) !== 'el') return false;
  if (pending(us).some((e) => (e.h === pid && e.of !== of) || (e.of === of && e.h !== pid))) return false; // dokumentált távozás vagy utód vár
  if (documentedLeaver(us, pid, of)) return false;
  if ((Math.max(termEnd(w, of), w.day) - us.d0) / YEAR > EXIT_END) return false;
  const lim = strictLimit(w, of); return lim === 0 || realServed(w, pid, of) < lim;
}
/** A semleges távozás esélye egy ciklusvégen a kezdőnap óta eltelt évekből (bírói helynél évente, június 30-án). */
export function realExitRate(years: number, justice = false): number { return justice ? clamp(EXIT_J0 + EXIT_J1 * years, 0, EXIT_MAX) : years > EXIT_END ? 1 : clamp(EXIT0 + EXIT1 * years, 0, EXIT_MAX); }
/**
 * Távozik-e a valós személy a megbízatása végén (semleges távozás). A valószínűség kizárólag a kezdőnap óta eltelt évektől függ (személyes jellemző soha), függő dokumentált változás
 * előtt nulla; a kezdőnaptól számított 12. év utáni első ciklusvégen biztos (a bírói helyek kivételével). Azonos (személy, tisztség, ciklusvég) kérdésre mindig ugyanaz a válasz (a `us.seed`-ből számolt).
 */
export function realLeaves(w: World, pid: Pid, of: OfficeKey, termEndDay: number): boolean {
  const us = usOf(w); if (!isReal(pid)) throw new Error('csak valós személyre értelmezett: ' + pid);
  if (pending(us).some((e) => e.h === pid || e.of === of)) return false;
  const k = kindOf(of), t = ymd(termEndDay);
  if (k === 'J') { if (t.m !== 6 || t.d !== 30) return false; }
  else if (k === 'C') return t.y % 4 === 1; // a kormánytag a kinevező elnök ciklusával távozik (a beiktatás éve)
  else if (officeKind(w, of) === 'app') return true; // kinevezett tisztség: a megbízatás a kinevezőével zárul, és valós személy új kinevezést nem kaphat
  return rngFor(us, 'realexit', pid + '|' + of, termEndDay).f() < realExitRate((termEndDay - us.d0) / YEAR, k === 'J');
}

// ---------------------------------------------------------------- havi életpálya (csak tárolt kitalált személyek)

const RATES = new Map<number, Float64Array>();
/** Éves halálozási ráta nem és életkor szerint: a hivatalos népesség-előreszámítás korspecifikus rátái a horgonyévek között lineárisan (202 elem: férfi 0–100, nő 0–100). Az utolsó horgonyév után változatlan. */
function rates(y: number): Float64Array {
  let out = RATES.get(y); if (out) return out;
  const A = projAnchors(); let i = 0; while (i < A.length - 2 && A[i + 1] <= y) i++;
  const f = clamp((y - A[i]) / (A[i + 1] - A[i]), 0, 1); out = new Float64Array(202);
  for (const s of [0, 1] as const) { const a = projAsdr(s === 0 ? 1 : 2, i), b = projAsdr(s === 0 ? 1 : 2, i + 1); for (let k = 0; k <= 100; k++) out[s * 101 + k] = (a[k] + (b[k] - a[k]) * f) / 10000; }
  RATES.set(y, out); return out;
}
/** Az életkorhoz és nemhez tartozó éves halálozási ráta az adott évben (dokumentált előreszámítás; politikusokra külön táblázat nincs). */
export const yearRate = (sx: 0 | 1, age: number, y: number): number => rates(y)[sx * 101 + clamp(Math.round(age), 0, 100)];
/** Éves esély → havi esély (a kis esélyek körében közelítés: 1 − e^(−h/12)). */
const monthly = (h: number): number => 1 - dexp(-h / 12);
/** A havi lépés gyors táblái: a havi halálozási esély nem és életkor szerint (mint `rates`), a feddhetetlenség szorzója a vonás jele szerint. */
const DEATH = new Map<number, Float64Array>();
function deaths(y: number): Float64Array { let o = DEATH.get(y); if (!o) DEATH.set(y, (o = rates(y).map(monthly))); return o; }
const INTEG = new Float64Array(64).map((_, i) => dexp(SC_INTEG * (0.5 - i / 63)));

/** A folyamatban lévő versenyek és jelölési küzdelmek szereplői (egy személy többször is sorra kerülhet). */
function eachRunning(us: UsState, f: (id: Pid) => void): void {
  for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (c.out === undefined) f(c.p);
  for (const n of us.el.nom) if (n.stg !== 'done') { for (const c of n.c) if (c.out === undefined) f(c.p); if (n.nom) f(n.nom); if (n.vp) f(n.vp); }
  if (us.el.ec && us.el.ec.stg !== 'done') for (const t of us.el.ec.tk) { f(t.p); f(t.vp); }
}
function running(us: UsState): Set<Pid> { const s = new Set<Pid>(); eachRunning(us, (id) => { s.add(id); }); return s; }
/** A havi lépés közös adatai (egy hívás idejére). `mark`: 1 = fut versenyben, 2 = hivatalba lépésre vár, a személylista sorszáma szerint. */
interface MonthCtx { us: UsState; day: number; y: number; r: Rng; R: Float64Array; mark: Uint8Array; m: Memo; old: number; idle: number; gone: number }
/**
 * A személylista (`persons`) sorszámai szerint megjegyzett, a személy egy-egy szövegéből kiolvasott értékek: a tisztség (`of`) foka, a vonásjelek (`g`) feddhetetlensége, az azonosító sorszáma.
 * Az érték a mellette őrzött szöveg egyezésekor érvényes. A nyereség: a hónapról hónapra változatlan szövegeket nem kell a memóriából újra beolvasni.
 */
interface Memo { of: (OfficeKey | undefined)[]; rung: number[]; g: string[]; iq: number[]; num: number[] }
const MEMO = new WeakMap<readonly UsPerson[], Memo>();
function memoOf(L: readonly UsPerson[]): Memo {
  let m = MEMO.get(L); if (!m) MEMO.set(L, (m = { of: [], rung: [], g: [], iq: [], num: [] }));
  for (let i = m.num.length; i < L.length; i++) { m.num.push(Number(L[i].id.slice(1))); m.of.push(undefined); m.rung.push(0); m.g.push(''); m.iq.push(0); }
  return m;
}
/** A személy sorszáma a listában (az azonosítók száma a létrehozás rendjében nő); −1: nincs benne. */
function indexIn(L: readonly UsPerson[], num: readonly number[], id: Pid): number {
  let x = 0; for (let i = 1; i < id.length; i++) { const d = id.charCodeAt(i) - 48; x = d >= 0 && d <= 9 ? 10 * x + d : NaN; } // `Number(id.slice(1))` szövegkivágás nélkül
  let lo = 0, hi = L.length; while (lo < hi) { const k = (lo + hi) >> 1; if (num[k] < x) lo = k + 1; else hi = k; }
  return lo < L.length && L[lo].id === id ? lo : L.findIndex((p) => p.id === id);
}
/** Egy személy havi lépése (`i`: a sorszáma a listában). A ritka események (halál, visszavonulás, botrány) külön függvényben állnak, hogy ez a sokszor hívott rész rövid maradjon. */
function live(w: World, p: UsPerson, i: number, c: MonthCtx): void {
  if (p.dead !== undefined) { c.gone++; return; }
  const r = c.r, mark = c.mark[i], m = c.m, age = c.y - p.b, free = !p.me && (mark & 2) === 0;
  if (free && r.f() < c.R[p.sx * 101 + (age < 0 ? 0 : age > 100 ? 100 : age)]) { die(w, p.id); return; }
  if (p.out !== undefined) { c.gone++; return; }
  const of = p.of, active = of !== undefined || !free || (mark & 1) !== 0; let rung = 0;
  if (of) { if (m.of[i] === of) rung = m.rung[i]; else { m.of[i] = of; m.rung[i] = rung = rungOf(of); } }
  // tisztségviselőnél nem áll érintettségi nap (a tisztség maga jelzi); távozás után a hiánya azt jelenti: a legutóbbi havi lépés óta távozott, ezért itt pótlódik
  if (of !== undefined) { if (p.seen !== undefined) delete p.seen; } else if (active) p.seen = c.day; else { c.idle++; p.seen ??= c.day; }
  if (p.sc !== undefined && fades(w, p, of, free, r)) return;
  if (of && free && age >= OLD_AGE && kindOf(of) !== 'J' && r.f() < c.old) { ages(w, p.id, age); return; }
  if (!active) {
    const gap = c.day - p.seen!;
    if (gap > IDLE_MAX || (gap > IDLE_FROM && r.f() < (IDLE_P + IDLE_AGE * Math.max(0, age - 65)) / 12)) { idles(w, p.id, gap, age); return; }
  } else if (free) {
    // a kitettség a tisztség fokával és a hivatalban töltött idővel nő (első fokon, kezdőként kb. 0,75; képviselőként tíz év után kb. 2)
    const g = p.g; let iq = m.iq[i]; if (m.g[i] !== g) { m.g[i] = g; m.iq[i] = iq = get1(g, 4); }
    const since = of ? p.since : undefined, ten = since !== undefined ? Math.min(20, (c.day - since) / YEAR) : 0, exp = (0.5 + 0.25 * rung) * (1 + 0.03 * ten), h = SC_BASE * INTEG[iq] * exp;
    if (r.f() < h / 12) scandalous(w, p.id, r, iq, exp, ten, h);
  }
  const aim = of ? FAME[rung] : 0.02, fame = p.fame; p.fame = r4(fame + (aim - fame) * (aim > fame ? FAME_UP : FAME_DOWN));
  const ap0 = p.ap; if (of || ap0 !== undefined) { const ap = ap0 ?? 50; p.ap = r1(clamp(ap + (50 + AP_Q * p.q - AP_SC * (p.sc ?? 0) - ap) * AP_RATE + (r.f() + r.f() - 1) * AP_NOISE, 0, 100)); }
}
/** A botrány súlyának havi csökkenése és a miatta való lemondás; igaz, ha a személy visszavonult. */
function fades(w: World, p: UsPerson, of: OfficeKey | undefined, free: boolean, r: Rng): boolean {
  const s = p.sc!; if (of && free && s > SC_RESIGN && r.f() < SC_RESIGN_P * s) { retire(w, p.id, [`a botrány súlya ${num(s, 2)}`, `megítélése ${num(p.ap ?? 50)}/100`]); return true; }
  const v = r4(s * SC_DECAY); if (v < 0.03) delete p.sc; else p.sc = v; return false;
}
function ages(w: World, id: Pid, age: number): void { retire(w, id, [`életkora ${age} év`, `${OLD_AGE} éves kortól a visszavonulás éves esélye ${pct(OLD_P, 0)}`]); }
function idles(w: World, id: Pid, gap: number, age: number): void { retire(w, id, [`${num(gap / YEAR)} éve nem viselt tisztséget, és nem indult választáson`, `életkora ${age} év`]); }
function scandalous(w: World, id: Pid, r: Rng, iq: number, exp: number, ten: number, h: number): void {
  const f = r.f(); scandal(w, id, 0.15 + 0.85 * f * f, [`feddhetetlenségi vonása ${num(iq / 63, 2)}`, `hivatali kitettsége ${num(exp, 2)} (a tisztség foka és ${num(ten)} év szolgálat)`, `az éves esély ${pct(h, 2)} volt`]);
}
/** A tárolt kitalált személyek havi életpályája (a `month` esemény kezelője). */
export function month(w: World): void {
  // a tár sorrendje a létrehozás sorrendje: a mentés megőrzi, ezért a bejárás determinisztikus (a hó közben senki nem kerül ki a tárból és nem kerül bele)
  const us = usOf(w), L = persons(us), N = L.length; if (!N) return;
  const y = yearOf(w.day), m = memoOf(L), mark = new Uint8Array(N), c: MonthCtx = { us, day: w.day, y, r: usRng(w, 'us:people'), R: deaths(y), mark, m, old: monthly(-LN75), idle: 0, gone: 0 };
  const set = (id: Pid, bit: number): void => { if (!isFict(id)) return; const i = indexIn(L, m.num, id); if (i >= 0) mark[i] |= bit; };
  eachRunning(us, (id) => { set(id, 1); });
  for (const e of us.nx) set(e.h, 2);
  for (let i = 0; i < N; i++) live(w, L[i], i, c);
  if (c.idle + SPARE > CAPS.bench || c.gone + SPARE > CAPS.retired) thin(w, undefined, SPARE); // a hó közben tisztséget vesztőket és távozottakat a ráhagyás fedi; a pontos számlálás a ritkításé
}
/** Ennyi hellyel a korlát előtt indul a havi ritkítás. */
const SPARE = 40;
/** ln(1 − OLD_P): az évi 25%-os esély havi megfelelőjéhez. */
const LN75 = -0.2876820724517809;

// ---------------------------------------------------------------- a tár karbantartása
/**
 * Az állapotban hivatkozott személyek: minden olyan azonosító, amely a személytáron, a naplón, a lezárt eredményeken és a választási összesítéseken kívül bárhol önálló szövegként áll
 * (a névvel követett helyek betöltőit kivéve: helyek, várományosok, versenyek, áramlatok vezetői, bizottságok, ügyek, vezetők, a játékos). Szövegkereséssel, hogy későbbi modulok új hivatkozásai is védettek legyenek.
 */
function referenced(w: World): Set<Pid> {
  const us = usOf(w), s = new Set<Pid>(), e = us.el;
  // a tárgyak bejárása ugyanazokat az azonosítókat adja, mint a JSON-szövegükben a `"f<szám>"` minta keresése (értékek és kulcsok egyaránt), a szöveg előállítása nélkül
  const hit = (t: string): void => { const n = t.length; let i = n; while (i > 0) { const c = t.charCodeAt(i - 1); if (c < 48 || c > 57) break; i--; } if (i < n && i > 0 && t.charCodeAt(i - 1) === 102) { if (i === 1) s.add(t); else if (t.charCodeAt(i - 2) === 34) s.add(t.slice(i - 1)); } };
  const scan = (o: unknown): void => {
    if (typeof o === 'string') hit(o);
    else if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) { const v: unknown = o[i]; if (typeof v === 'string') hit(v); else if (typeof v === 'object' && v !== null) scan(v); } }
    else if (typeof o === 'object' && o !== null) for (const k in o) { const v = (o as Record<string, unknown>)[k]; if (v === undefined) continue; hit(k); if (typeof v === 'string') hit(v); else if (typeof v === 'object' && v !== null) scan(v); }
  };
  const x = us.x as Record<string, unknown> | undefined; if (x) for (const k of Object.keys(x)) if (k !== 'voters' && k !== 'link') scan(x[k]); // a választói modell saját állapotában nincs személy, és ez a legnagyobb rész; az illesztő (link.ts) tükrözése nem tarthat a tárban senkit, különben visszahatna a mély modellre
  // a képviselőházi, szenátusi, küldötti, városvezetői és tagállami tisztségviselői helyeken csak a betöltő azonosítója áll; akinek tisztsége van (`of`), azt a ritkítás eleve nem érinti
  const F = us.fed as unknown as Record<string, unknown>; for (const k of Object.keys(F)) if (k !== 'hou' && k !== 'sen' && k !== 'del') scan(F[k]);
  scan(us.nx); scan(us.par); scan(us.evo); scan(e.races); scan(e.nom); scan(e.ec); scan(us.cty.h); scan(us.loc.h); scan(w.player?.us);
  // a lezárult választási ciklusok összesítője megnevezi az elnökválasztás győztesét: a neve a tárból jön, ezért a személy megmarad (ciklusonként egy fő)
  for (const c of e.hist) if (c.pw) s.add(c.pw);
  for (const u of us.st) { scan(u.bm); for (const c of u.leg) { scan(c.h); scan(c.lead); scan(c.nx?.h); } }
  return s;
}
/** `today`: ha megadott, az ezen a napon érintett személyek is védettek; `spare`: ennyivel a korlátok alatt is ritkít. */
function thin(w: World, today?: number, spare = 0): number {
  const us = usOf(w), a = us.ppl.a, all = persons(us), run = running(us); let nb = 0, nr = 0;
  // a futó versenyek jelöltjei és a hivatalba lépésre várók külön keretbe tartoznak (types.ts: CAPS.cand)
  for (const e of us.nx) run.add(e.h);
  for (const p of all) { if (p.of !== undefined || p.me) continue; if (p.out !== undefined || p.dead !== undefined) nr++; else if (!run.has(p.id)) nb++; }
  if (nb <= CAPS.bench - spare && nr <= CAPS.retired - spare) return 0;
  const ref = referenced(w), inLog = new Set<Pid>(); for (const e of us.log.e) if (e.a) for (const pid of e.a) inLog.add(pid);
  const bench: [number, number, Pid][] = [], gone: [number, number, Pid][] = [];
  for (const p of all) {
    if (p.of !== undefined || p.me) continue; const out = p.out !== undefined || p.dead !== undefined; if (out ? nr <= CAPS.retired - spare : nb <= CAPS.bench - spare) continue; // ebből a csoportból most senki nem esik ki
    const id = p.id; if (ref.has(id) || (today !== undefined && (p.seen ?? today) === today)) continue;
    const y = (w.day - (p.seen ?? w.day)) / YEAR, top = Math.max(0, topRung(p)), log = inLog.has(id) ? 1 : 0;
    // megőrzési pontszám: a viselt legmagasabb tisztség, az ismertség és a naplóbeli szerep mellette, a régi érintettség ellene szól
    (out ? gone : bench).push([out ? 10 * top + 5 * p.fame + 20 * log - 0.5 * y : 3 * top + 5 * p.fame + 3 * p.q + 5 * log - 4 * y, Number(id.slice(1)), id]);
  }
  let cut = 0;
  // kötegben, a korlát 85%-áig vág vissza, hogy a következő ritkítás ne legyen minden hónapban esedékes
  const drop = (l: [number, number, Pid][], n: number, cap: number): void => { if (n <= cap - spare) return; l.sort((x, z) => x[0] - z[0] || x[1] - z[1]); for (const x of l.slice(0, n - Math.floor(cap * 0.85))) { delete a[x[2]]; cut++; } };
  drop(bench, nb, CAPS.bench); drop(gone, nr, CAPS.retired);
  if (cut) FATE++; if (cut) LIST.set(a, { n: us.ppl.n, l: all.filter((p) => a[p.id] === p) }); // új tömb: egy korábban kiadott lista bejárását a ritkítás nem zavarja
  return cut;
}
/** A tár karbantartása (CAPS): a tisztség és folyamatban lévő verseny nélküli, rég nem érintett személyek törlése; a visszavonultak közül a legkevésbé jelentősek. Visszaadja a törölt személyek számát. */
export function prune(w: World): number { return thin(w); }

// ---------------------------------------------------------------- nevek
/**
 * A keresztnevek korszaka: a név népszerűségének becsült csúcséve a születési év szerint. Modellfeltevés: az adatcsomag keresztnévtáblája (1990-es népszámlálási minta) nem bontja születési évre;
 * a fel nem sorolt nevek minden évjáratban egyformán gyakoriak. A 2000 után születettekre a legutóbbi évjárat eloszlása érvényes (újabb adat nincs a csomagban).
 */
const ERA: Readonly<Record<number, string>> = {
  1918: 'Harold Walter Clarence Earl Albert Ernest Herbert Elmer Chester Clyde Homer Luther Virgil Willard Rufus Roscoe Floyd Lester Herman Alfred Leroy Horace Archie Wilbur Willis Otis Delbert Irving Grover Woodrow Percy Mildred Dorothy Helen Ruth Florence Ethel Edna Thelma Gertrude Bertha Hazel Lucille Gladys Edith Agnes Bessie Pearl Minnie Myrtle Viola Bernice Beulah Hattie Mabel Opal Velma Fannie Mamie Blanche Inez Lula Mattie Eunice Alma Elsie Irene Marjorie Pauline Esther Josephine Lois Beatrice Eula Verna Essie Effie Eva Ida Vera Nellie Lillie Ada Mable Hilda Winifred Muriel',
  1935: 'Donald Gene Eugene Ralph Norman Marvin Melvin Leonard Bernard Stanley Billy Bobby Jack Raymond Harry Howard Roy Carl Arthur Fred Francis Lloyd Vernon Leon Alvin Glenn Gilbert Milton Betty Barbara Shirley Doris Norma Joan Phyllis Marilyn Dolores Peggy Patsy Wanda Billie Bobbie Jean Joyce Evelyn Geraldine Marlene Maxine Juanita Lorraine Marion Anne Rosemary Eleanor Jeanne Virginia Frances Alice Gloria Beverly Nancy Carol',
  1950: 'James Robert John William Richard Charles Thomas Larry Gary Dennis Ronald Jerry Roger Bruce Douglas Kenneth Wayne George Terry Frank Dale Glen Allen Alan Gerald Phillip Lawrence Danny Johnny Jimmy Tommy Steve Mary Linda Patricia Susan Sandra Judith Judy Janet Janice Kathleen Diane Sharon Carolyn Margaret Donna Cheryl Kathy Connie Bonnie Gail Elaine Marsha Glenda Brenda Paula Rita Suzanne Gayle Joanne Jo Sue Ellen Christine Catherine Martha Vicki Vickie Penny Jacqueline',
  1963: 'David Mark Steven Paul Timothy Kevin Jeffrey Scott Gregory Keith Randy Craig Barry Todd Ricky Tony Mike Jeff Tim Greg Curtis Darryl Daryl Darrell Kirk Kurt Brent Bret Duane Rodney Bradley Glen Terri Lori Lisa Karen Debra Deborah Pamela Cynthia Kimberly Tammy Teresa Theresa Robin Laura Julie Rhonda Sheila Denise Tina Kelly Michele Annette Anita Darlene Wendy Sherry Sheri Laurie Jill Lynn Tracy Dana Dawn Regina Yolanda Carla Carol Loretta',
  1975: 'Michael Christopher Brian Jason Eric Chad Shawn Sean Shane Troy Brett Marc Derrick Corey Cory Jeremy Aaron Bryan Heath Jamie Dwayne Darren Stephen Jennifer Michelle Amy Angela Melissa Heather Stephanie Nicole Rebecca Christina Stacy Stacey April Tonya Tamara Shannon Tara Dana Kristin Kristen Christy Tanya Monica Carrie Kerry Heidi Misty Holly Danielle Andrea Erin Tiffany Crystal Amanda Jessica',
  1988: 'Joshua Matthew Daniel Justin Ryan Brandon Andrew Nicholas Tyler Zachary Kyle Jacob Adam Jonathan Benjamin Nathan Travis Dustin Cody Jordan Alexander Austin Trevor Cameron Evan Ethan Dylan Caleb Seth Lucas Ian Logan Garrett Devin Blake Colin Ashley Brittany Samantha Emily Megan Lauren Rachel Kayla Courtney Chelsea Kelsey Jasmine Brittney Alyssa Alexandra Alexis Hannah Morgan Whitney Lindsey Lindsay Sara Sarah Katie Caitlin Meghan Vanessa Natalie Allison Abigail Olivia Sophia Marissa Miranda Bethany Shelby',
};
/** A spanyol nyelvterületen szokásos keresztnevek a táblából; a spanyol ajkú népességben gyakoribbak, máshol ritkábbak (a szorzók modellfeltevések). */
const SPANISH = 'Jose Juan Carlos Antonio Luis Manuel Jesus Mario Francisco Miguel Jorge Pedro Roberto Hector Ricardo Ramon Angel Rafael Raul Javier Fernando Julio Armando Jaime Alfredo Alberto Salvador Sergio Rene Eduardo Enrique Arturo Alejandro Alfonso Orlando Ernesto Pablo Lorenzo Omar Andres Cesar Marco Felipe Gerardo Guillermo Rodolfo Marcos Gustavo Gilberto Ismael Hugo Ignacio Tomas Rogelio Santiago Ramiro Rolando Saul Roman Emilio Domingo Santos Reynaldo Humberto Vicente Efrain Leonardo Agustin Adolfo Wilfredo Joaquin Gregorio Esteban Ruben Oscar Guadalupe Maria Carmen Rosa Juanita Ana Yolanda Alma Margarita Alicia Irma Olga Blanca Leticia Angelica Luz Juana Elena Lorena Silvia Elvira Raquel Mercedes Dolores Delia Marta Josefina Lucia Adriana Aurora Estella Francisca Lourdes Aida Consuelo Esperanza Carolina Rosario Marina Sonia Gloria Cristina Sylvia Celia';
const ERA_SD = 20, ERA_FLOOR = 0.06, ERA_NORM = 1.45, SPAN_H = 14, SPAN_REST_H = 0.55, SPAN_OUT = 0.08;
interface Pool { n: string[]; cum: Float64Array }
const POOL = new Map<string, Pool>();
let peak: Map<string, number> | null = null, spanish: Set<string> | null = null;
function cumulate(n: string[], w: (i: number) => number): Pool { const cum = new Float64Array(n.length); let s = 0; for (let i = 0; i < n.length; i++) { s += Math.max(0, w(i)); cum[i] = s; } return { n, cum }; }
function pickFrom(p: Pool, u: number): string { const x = u * p.cum[p.cum.length - 1]; let lo = 0, hi = p.cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (p.cum[m] > x) hi = m; else lo = m + 1; } return p.n[lo]; }
/** Keresztnévkészlet nem, évjárat (ötéves lépcső) és aszerint, hogy a csoport spanyol ajkú-e. */
function givenPool(sx: 0 | 1, b: number, h: boolean): Pool {
  const y = clamp(Math.round(b / 5) * 5, 1920, 2000), key = `${sx}/${y}/${h ? 1 : 0}`; let p = POOL.get(key); if (p) return p;
  if (!peak) { peak = new Map(); for (const k of Object.keys(ERA)) for (const n of ERA[Number(k)].split(' ')) if (!peak.has(n)) peak.set(n, Number(k)); }
  const sp = (spanish ??= new Set(SPANISH.split(' '))), n = givenNames(sx), f = givenFreq(sx), pk = peak;
  p = cumulate(n, (i) => { const c = pk.get(n[i]), z = c === undefined ? 0 : (y - c) / ERA_SD; return f[i] * (c === undefined ? 1 : ERA_NORM * (ERA_FLOOR + dexp(-0.5 * z * z))) * (sp.has(n[i]) ? (h ? SPAN_H : SPAN_OUT) : h ? SPAN_REST_H : 1); });
  POOL.set(key, p); return p;
}
/** Vezetéknévkészlet népcsoport szerint: a név viselőinek száma szorozva a csoport arányával (a forrásban elnyomott cella 0). */
function surPool(g: number): Pool { const key = 's' + g; let p = POOL.get(key); if (!p) { const c = surnameCounts(), s = surnameShares(NAME_GROUPS[g]); POOL.set(key, (p = cumulate(surnames(), (i) => (s[i] > 0 ? c[i] * s[i] : 0)))); } return p; }
let GROUP: number[][] | null = null;
/** A tagállam népességének összetétele a névtábla hat csoportja szerint, összegezve (dokumentált profil; a maradék a több rasszhoz tartozóké, a szigetterületeken a csendes-óceáni népességé). −1: országos átlag (egyszerű tagállami átlag). */
function groups(st: number): number[] {
  if (!GROUP) {
    const col = (['nhw', 'blk', 'asn', 'ain'] as const).map((k) => profileColumn('st', k)), his = profileColumn('st', 'his'), v = (x: number): number => (Number.isFinite(x) ? Math.max(0, x) : 0), nat = [0, 0, 0, 0, 0, 0];
    GROUP = [...his].map((h, i) => { const o = [...col.map((c) => v(c[i])), 0, v(h)], rest = Math.max(0, 1000 - o.reduce((s, x) => s + x, 0)); o[i > 50 ? 2 : 4] += rest; if (i <= 50) for (let j = 0; j < 6; j++) nat[j] += o[j] / 51; return o; });
    GROUP.push(nat);
  }
  return GROUP[st >= 0 && st < GROUP.length - 1 ? st : GROUP.length - 1];
}
/** Név sorsolása, és hányadik próbára sikerült (a szűrő mérhető legyen). Tizenkét sikertelen próba után kettős vezetéknév készül, amely szintén átmegy a szűrőn. */
export function drawName(us: UsState, key: string, o: { st: number; sx: 0 | 1; b: number }): { n: string; tries: number } {
  const r = rngFor(us, 'name', key), G = groups(o.st), one = (): [string, string] => {
    let x = r.f() * G.reduce((s, v) => s + v, 0), g = 0; while (g < 5 && x >= G[g]) x -= G[g++];
    return [pickFrom(givenPool(o.sx, o.b, g === 5), r.f()), pickFrom(surPool(g), r.f())];
  };
  let last: [string, string] = ['', ''];
  for (let i = 1; i <= 12; i++) { last = one(); const n = last[0] + ' ' + last[1]; if (!isRealName(n)) return { n, tries: i }; }
  for (let i = 13; ; i++) { const [g, s] = one(), n = `${g} ${last[1]}-${s}`; if (s !== last[1] && !isRealName(n)) return { n, tries: i }; }
}
/** Név sorsolása a tagállam népességi összetételéhez és a születési évhez illően; soha nem valós személy neve. Azonos kulcsra azonos név. */
export function usName(us: UsState, key: string, o: { st: number; sx: 0 | 1; b: number }): string { return drawName(us, key, o).n; }

// ---------------------------------------------------------------- eseménykapcsolók és ellenőrzők
on('month', 'people', month);

checker('people:store', (_w, us, bad) => {
  let me = 0;
  for (const id of Object.keys(us.ppl.a)) {
    const p = us.ppl.a[id];
    if (!/^f\d+$/.test(id) || Number(id.slice(1)) >= us.ppl.n) bad(`${id}: a sorszám nem a számlálóból való (${us.ppl.n})`);
    if (p.g.length !== 14 || /[^A-Za-z0-9_-]/.test(p.g)) bad(`${id}: hibás vonásjelek`);
    if (!p.n || isRealName(p.n)) bad(`${id}: üres vagy valós személyével egyező név`);
    if (!(p.fame >= 0 && p.fame <= 1) || !(p.q >= -1 && p.q <= 1) || (p.ap !== undefined && !(p.ap >= 0 && p.ap <= 100))) bad(`${id}: tartományon kívüli ismertség, erő vagy megítélés`);
    if (p.me) me++;
  }
  if (me > 1) bad(`${me} személy van a játékosként megjelölve`);
});
checker('people:current', (_w, us, bad) => {
  const has = new Set<string>(); for (const p of us.par) for (const c of p.cur) has.add(p.id + '/' + c.id);
  for (const id of Object.keys(us.ppl.a)) { const p = us.ppl.a[id]; if (p.cu !== undefined && !has.has(p.p + '/' + p.cu)) bad(`${id}: a pártjában nem létező áramlat (${p.p}/${p.cu})`); if (p.cau !== undefined && p.p !== '') bad(`${id}: frakciótársulás párttagnál`); }
});
checker('people:dead', (_w, us, bad) => {
  for (const id of Object.keys(us.ppl.a)) { const p = us.ppl.a[id]; if ((p.dead !== undefined || p.out !== undefined) && p.of !== undefined) bad(`${id}: elhunyt vagy visszavonult személy tisztségben (${p.of})`); }
  for (const e of us.nx) if (isFict(e.h) && us.ppl.a[e.h]?.dead !== undefined) bad(`${e.h}: elhunyt személy vár hivatalba lépésre (${e.of})`);
});
