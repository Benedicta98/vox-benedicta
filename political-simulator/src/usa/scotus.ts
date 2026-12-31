/**
 * A Legfelsőbb Bíróság: összetétel, megüresedés és kinevezés (a jelölt mindig kitalált személy; megerősítés: congress.ts), az ügyek napirendje és a döntések.
 * Amíg bármely valós bíró hivatalban van, a döntés iránya a testület szintjén számolt modellfeltevés (a kinevező elnökök pártja szerinti összetételből és az ügy irányából),
 * szavazatarány nincs tárolva és megjelenítve; a felület kiírja, hogy ez nem az egyes bírók álláspontja. Csupa kitalált bíró mellett a szavazatarány is megjelenik.
 * Valós bíró csak az ülésszak végén (június 30.) távozhat, semleges megfogalmazással.
 * Az ügyek a szimuláció állapotából keletkeznek: tagállami törvény és szövetségi hatáskör ütközése, választási szabály, körzethatár, elnöki hatalom, szabályozás.
 *
 * Írt mezők: `fed.sc.doc`, `fed.sc.dec`; saját kiegészítő állapot: `us.x.scotus`. (A bírói helyeket a seats.ts írja.)
 * Események: `init`, `load`, `due:scterm` (kulcs: az ülésszak zárásának éve, illetve `c:<ügy>` soron kívüli döntésnél), `month` (ügyek felvétele, jelölések), `seated` (J kulcsok: megüresedés → jelölés),
 * `law` (megerősítés; új törvény megtámadása), `rule` (új tagállami szavazási szabály megtámadása), `year` (a naptár pótlása).
 *
 * A kérelem jelei (`UsCase`): `from` az egység kódja vagy `US`; `dir` (−1…1) az az irány a terület skáláján, amerre a kérelemnek HELYT ADÓ döntés mozdít (0: nincs iránya); `ref` a megtámadott tétel:
 *  - `st:<ÁL>:<terület>` tagállami szabályozás jogsérelem címén – az új állást a states.ts írja be a `ruling` értesítésre (`rulingOf`);
 *  - `fs:us:<terület>`, `fs:st:<ÁL>:<terület>` hatásköri per – a következményeket a federalism.ts viszi át;
 *  - `m:<ügyazonosító>[:<korábbi állás>]` szövetségi törvény – a visszaállítás (congress.applyPolicy) itt történik;
 *  - `eo:<n>` elnöki rendelet – az executive.ts `contested` listájából, a visszavonás az `orderRuled` dolga;
 *  - `rule:<ÁL>:<kulcs>:<visszatérő érték>` tagállami választási szabály, `npv` az országos népszavazati megállapodás – a szabály visszaírása (rules.setRule) itt történik;
 *  - `map:<ÁL>` körzetbeosztás – az újrarajzolás a census.ts dolga.
 */
import type { PartyId, World } from '../world/types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dexp } from '../core/dmath.ts';
import { CAPS, DOMAINS, UNKNOWN, type OfficeKey, type Pid, type UsCase, type UsDecision, type UsState } from './types.ts';
import { clamp, clamp01, expit, keys, r4, rngFor, usOf, usRng, yearOf } from './util.ts';
import { OF, USPS, kindOf, parseOffice, stOf } from './office.ts';
import { on, note } from './hooks.ts';
import { checker } from './check.ts';
import { count, isReal, num, pct, usLog } from './log.ts';
import { nextDue, schedule } from './calendar.ts';
import { stAll, stInfo, stRuleAt } from './data.ts';
import { fedNum, ruleLabelOf, ruleOk, setRule, stRule, type StKey } from './rules.ts';
import { seat, vacate } from './seats.ts';
import { EXIT_END, create, lean4, ownPos, person, realLeaves, retire } from './people.ts';
import { caucusWith, currents, label, mainAxis, majors } from './parties.ts';
import { DOMAIN_AXES } from './voters.ts';
import { college, compact } from './elect-federal.ts';
import { applyPolicy, measure, propose } from './congress.ts';
import { contested, orderRuled, orders } from './executive.ts';

// ---------------------------------------------------------------- modellfeltevések (hangolt állandók)
/**
 * Térbeli döntési szabály: a kérelemnek helyt adó oldal log-esélye = K·irány·(a bíró vagy a testület álláspontja − a két kimenet felezőpontja) + BASE + precedens + az ügy közös, jogi természetű eleme (szórás: CASE_SD).
 * Modellfeltevés. Mérce (általánosan ismert nagyságrend, az adatcsomag nem közli): a befogadott ügyek kb. kétharmadában változik meg a megtámadott döntés, az összes döntés 40–50%-a egyhangú (a nagy
 * horderejű szakpolitikai ügyekben kevesebb). VOTE_K: az egyéni szavazat élessége az ügy log-esélyében.
 * Mért érték 1500 próbaügyön (messze eső tagállami szabályok, csupa kitalált testület): helytadás 62–67%, egyhangú 28–60% az összetétel szerint, 6–3 vagy 5–4 arány 15–41%.
 */
const K = 9, BASE = -0.3, CASE_SD = 2.6, VOTE_K = 1.5;
/** A testületi szintű számítás (amíg valós bíró is hivatalban van) élessége: a kinevezők szerinti átlagos állásból számolt log-esély szorzója. Modellfeltevés; mérce (belső összevetés, nem dokumentált adat): ugyanazt a helytadási arányt adja, mint a csupa kitalált, azonos összetételű testület. */
const BODY_K = 1.25;
/** A precedens súlya (log-esély) az azonos tárgyú korábbi döntés irányába, és felezési ideje években. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a Bíróság évente átlagosan csak 1–2 korábbi döntését írja felül. */
const PREC = 0.8, PREC_HALF = 12;
/** Fajtánkénti eltolás: választási szabályoknál és körzethatároknál a szövetségi bíróságok visszafogottabbak, a szövetségi hatáskört vélelem védi. Modellfeltevés, dokumentált mérce nincs az adatcsomagban. */
const KIND_BASE: Record<UsCase['k'], number> = { fed: -0.2, elect: -0.5, exec: 0, rights: 0, reg: -0.3, map: -0.6 };
/** Egy helyt adó döntés legnagyobb elmozdítása a 0…1 skálán, és a tagállami szabálynál a szövetségi állás felé tett út aránya. Modellfeltevés, dokumentált mérce nincs. */
const STEP = 0.12, TOWARD = 0.6;
/** A tagállami szabályt fenntartó jogi döntés ennyivel közelíti a szövetségi mércét a fenntartott szabályhoz (az országos mérce fellazulása). Modellfeltevés, dokumentált mérce nincs. */
const LOOSEN = 0.12;
/**
 * A saját havi felmérés: tagállami szabály akkor válik jogvita tárgyává, ha a szövetségi állástól EDGE-nél távolabb van; a havi esély EDGE_RATE·(többlet). Új tagállami szavazási szabály megtámadásának
 * esélye RULE_BASE + RULE_GAP·(a tagállam távolsága a szövetségi szavazási mércétől); új szövetségi törvényé LAW_RATE·súly·(az ellenérdekelt tagállamok aránya).
 * Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a nagy horderejű szakpolitikai ügyek száma ülésszakonként kb. 4–10 (a Bíróság évi kb. 60 indokolt döntéséből).
 */
const EDGE = 0.18, EDGE_RATE = 0.1, RULE_BASE = 0.1, RULE_GAP = 0.6, LAW_RATE = 0.6, LAW_FAR = 0.15;
/** Ugyanaz a tárgy ennyi napig nem kerülhet újra a Bíróság elé (modellfeltevés). */
const COOL = 1096;
/** Az ebben a hónapban (január) még felvett ügy az adott ülésszakban dől el (a Bíróság gyakorlata szerint; a későbbiek a következőben). */
const CERT_MONTH = 1;
/**
 * Kitalált bíró visszavonulása az ülésszak végén: RET_AGE éves kortól RET0 + RET1·(többlet), legfeljebb RET_MAX; RET_SAME-szeres, ha az elnök pártja a kinevezőé, RET_OPP-szoros, ha nem.
 * Modellfeltevés; mérce az adatcsomag bírói táblájából: 1970 óta évi 0,32 (1945 óta 0,40) távozás, a szolgálat mediánja 28 (1945 óta 19) év, a távozók életkorának mediánja 81 (76) év;
 * az 1945 óta távozottak 53%-a a kinevezőjével azonos párti elnök idején ment el.
 * Mért érték 20 000 kilenc helyre számolt pályán (a népességi halálozási rátákkal együtt): évi 0,385 távozás, 24 éves medián szolgálat, 77 éves medián életkor, 60% azonos párti elnök idején.
 */
const RET_AGE = 70, RET0 = 0.01, RET1 = 0.012, RET_MAX = 0.6, RET_SAME = 1.25, RET_OPP = 0.85;
/**
 * Jelölés legkorábban ennyi nappal a megüresedés, illetve egy sikertelen jelölés után; ellenzéki Szenátus mellett sikertelen jelölés után az elnökválasztás előtti NOM_HOLD napban nincs új jelölés
 * (a hely a következő elnökre marad). Modellfeltevés; mérce: az adatcsomag szerint 1945 óta a jelölés és a megerősítés között mediánban 49 nap telt el; a sikertelen jelölések számát a csomag nem közli.
 */
const NOM_WAIT = 14, NOM_RETRY = 80, NOM_HOLD = 270;
/**
 * A jelölt irányának közelítése az elfogadható középhez: ellenzéki Szenátusnál a kamara súlypontjához (a pártok iránya a helyeik arányában), azonos többségnél, sikertelen jelölés után a közhangulathoz. Az áramlat kiválasztása (`SOFT_K`: 0,1 pontnyi távolság kb. ötödére csökkenti az
 * esélyt) és maga a jelölt is ehhez igazodik: a hivatal olyan jogászt keres, akit a Szenátus elfogadhat. Modellfeltevés; mérce (közismert, az adatcsomag csak a megerősítetteket tartalmazza): az ellenzéki Szenátusok az 1990-es
 * évekig a jelöltek többségét – jellemzően a mérsékelteket – megerősítették, 2016-ban a tárgyalást is megtagadták.
 */
const SOFT_OPP = 0.7, SOFT_TRY = 0.25, SOFT_K = 16;
/** Közbizalom: T0 + T_AL·(a döntések közhangulathoz igazodása) − T_FAR·(a testület távolsága a közhangulattól) − T_VAC·(betöltetlen helyek aránya). Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a közvélemény-kutatásokban a Bíróság megítélése 40–60% között mozog. */
const T0 = 0.52, T_AL = 0.22, T_FAR = 0.5, T_VAC = 0.2, AL_RATE = 0.12;

const VOTE = DOMAINS.indexOf('vote');
/** A szakpolitikai területek megnevezése a DOMAINS sorrendjében, és azok a területek, amelyeken egyéni jogsérelem alapozhatja meg a pert. */
const DOM_HU = ['adózás', 'szociális ellátás', 'egészségügy', 'oktatás', 'munkajog', 'környezetvédelem', 'fegyverszabályozás', 'abortuszszabályozás', 'bevándorlás', 'büntető igazságszolgáltatás', 'választójog', 'polgári jogok'];
const RIGHTS = ['guns', 'repro', 'immig', 'justice', 'vote', 'civil'].map((d) => (DOMAINS as readonly string[]).indexOf(d));
/** A szavazás hozzáférési szabályainak szigora 0…1 (szerkesztői sorrend az adatcsomag kódjai fölött): csak az irány meghatározásához. */
const STRICT: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  avr: { 1: 0, 0: 1 }, sdr: { 1: 0, 0: 1 }, mail: { a: 0, g: 0.2, n: 1 }, early: { y: 0, x: 0.7, n: 1 }, vid: { 0: 0, n: 0.3, p: 0.5, sn: 0.7, sp: 1, pr: 1 }, rcv: { 0: 0, s: 0, x: 0, b: 0 },
};
/** A jelölés, amelyet a felület és a napló a valós bírót is tartalmazó testület döntéseihez fűz. */
export const BODY_NOTE = 'modellfeltevés: az irány a kinevező elnökök pártja szerinti összetételből számolt, nem az egyes bírák álláspontja';

// ---------------------------------------------------------------- saját állapot
interface Nominee { /** a jelölt, a kongresszusi ügy és a kinevező párt (folyamatban lévő jelölésnél) */ p?: Pid; m?: string; by?: PartyId; /** a legutóbbi lépés napja és a sikertelen jelölések száma */ d: number; tries: number }
interface Decided { c: UsCase; dom?: number; st: number; p0?: number; p1?: number; fed: -1 | 0 | 1; prec: 0 | 1 }
export interface ScotusExt {
  /** az ügyek számlálója; a szövetségi szakpolitika állása a legutóbbi havi lépéskor (egy új törvény előtti állás becsléséhez) */
  n: number; pol: number[];
  /** jelölések helyenként; eldöntött tárgyak és a döntés napja (COOL ideig); precedensek: `<fajta>:<terület>` → [nap, irány] */
  nm: Record<string, Nominee>; cd: Record<string, number>; pr: Record<string, [number, number]>;
  /** a megőrzött döntések ügyei azonosító szerint; a döntések igazodása a közhangulathoz −1…1 (lassú mozgóátlag) */
  dc: Record<string, Decided>; al: number;
}
declare module './types.ts' { interface UsExt { scotus?: ScotusExt } }
const fresh = (us: UsState): ScotusExt => ({ n: 0, pol: us.fed.pol.map(r4), nm: {}, cd: {}, pr: {}, dc: {}, al: 0 });
function ext(us: UsState): ScotusExt { const x = us.x?.scotus; if (!x) throw new Error('a Bíróság állapota hiányzik (init vagy load nem futott)'); return x; }

// ---------------------------------------------------------------- összetétel
/** A párt melyik országos tömbhöz tartozik (0 vagy 1; −1: egyikhez sem). */
function blocOf(us: UsState, id: PartyId): -1 | 0 | 1 { const [a, b] = us.env.top; if (id === a) return 0; if (id === b) return 1; if (!id || id === UNKNOWN) return -1; const m = majors(us), c = caucusWith(us, id, us.par.find((p) => p.id === id)?.pos); return c === m[0].id ? 0 : c === m[1].id ? 1 : -1; }
const filled = (us: UsState): { h: Pid; by: PartyId; i: number }[] => { const o: { h: Pid; by: PartyId; i: number }[] = []; us.fed.sc.j.forEach((j, i) => { if (j.h) o.push({ h: j.h, by: j.by, i }); }); return o; };
/** A testület összetétele a kinevező elnök pártja szerint: a `top[0]` tömbhöz köthető bírák aránya 0…1 (a tömbökhöz nem köthető kinevező fél-fél arányban számít), és a betöltött helyek száma. */
export function bench(us: UsState): { lean: number; n: number; allFict: boolean } {
  let a = 0, n = 0, real = false; for (const j of us.fed.sc.j) { if (!j.h) continue; n++; if (isReal(j.h)) real = true; const b = blocOf(us, j.by); a += b === 0 ? 1 : b < 0 ? 0.5 : 0; }
  return { lean: n ? r4(a / n) : 0.5, n, allFict: n > 0 && !real };
}
/** Irányvektor vetülete egy szakpolitikai területre, illetve terület nélkül a fő tengelyre. */
function on1(pos: readonly number[], dom?: number): number { if (dom === undefined) return mainAxis(pos); const a = DOMAIN_AXES[dom]; return clamp01(a[0] * pos[0] + a[1] * pos[1] + a[2] * pos[2] + a[3] * pos[3]); }
/** A közhangulat iránya a négy tengelyen: a kilenc népszámlálási körzet átlagos választóinak eszménypontja (`env.V` utolsó kilenc sora) a tagállamok népességével súlyozva. */
function mood(us: UsState): number[] {
  const V = us.env.V, w = new Array<number>(9).fill(0), o = [0, 0, 0, 0], at = V.length - 36; if (at < 0) return [0.5, 0.5, 0.5, 0.5];
  for (const s of stAll()) if (s.div > 0) w[s.div - 1] += us.st[s.i].pop || 1; let t = 0;
  for (let d = 0; d < 9; d++) { t += w[d]; for (let a = 0; a < 4; a++) o[a] += w[d] * V[at + 4 * d + a]; }
  return o.map((x) => x / t);
}
/** A kinevező párt állása egy területen (függetlennél és megszűnt nyilvántartásnál a közhangulaté). */
const byPos = (us: UsState, by: PartyId, pub: readonly number[], dom?: number): number => on1(us.par.find((p) => p.id === by)?.pos ?? pub, dom);
/** Az egyes helyek álláspontja; csak csupa kitalált testületnél hívható. */
const seatPos = (us: UsState, dom?: number): number[] => filled(us).map((j) => { const p = person(us, j.h); if (!p) throw new Error('nem tárolt bíró: ' + j.h); return on1(ownPos(p), dom); });
/**
 * A testület állása: a kinevező pártok programjának a betöltött helyek számával súlyozott átlaga (kitalált bírónál a saját iránya) és a többséget adó középső hely ugyanígy számolt állása fele-fele
 * arányban (többségi szavazásnál a középső hely dönt). Testületi szintű modellfeltevés, valós bíróhoz nem rendel álláspontot.
 */
function bodyPos(us: UsState, pub: readonly number[], dom?: number): number {
  const a: number[] = []; let s = 0; for (const j of filled(us)) { const p = isReal(j.h) ? undefined : person(us, j.h), v = p ? on1(ownPos(p), dom) : byPos(us, j.by, pub, dom); s += v; a.push(v); }
  const n = a.length; if (!n) return on1(pub, dom); a.sort((x, y) => x - y);
  return (s / n + (a[(n - 1) >> 1] + a[n >> 1]) / 2) / 2;
}
const oneStep = (x: number): string => num(x, 2);

/** A bíróság megítélése a szimulációban (az intézmény közbizalma 0…1: a döntések iránya és a közhangulat távolságából) – a reformnyomás egyik bemenete. */
export function trust(us: UsState): number {
  const pub = mood(us), far = Math.max(0, Math.abs(bodyPos(us, pub) - on1(pub)) - 0.03), n = Math.max(1, us.fed.sc.j.length), al = us.x?.scotus?.al ?? 0;
  return r4(clamp(T0 + T_AL * al - T_FAR * far - T_VAC * (1 - filled(us).length / n), 0.05, 0.95));
}
/** A betöltetlen bírói helyek: a megüresedés óta eltelt napok és a sikertelen jelölések száma (az evolution.ts nyomásához és a felülethez). A bővített létszám még létre nem hozott helyei is szerepelnek. */
export function vacancies(w: World): { of: OfficeKey; days: number; tries: number }[] {
  const us = usOf(w), x = us.x?.scotus, size = fedNum(w, 'scotus.size'), out: { of: OfficeKey; days: number; tries: number }[] = [], J = us.fed.sc.j; let need = size - filled(us).length;
  for (let i = 0; i < Math.max(size, J.length) && need > 0; i++) {
    if (J[i]?.h) continue; const of = OF.just(i), n = x?.nm[of]; need--;
    out.push({ of, days: w.day - (J[i]?.since ?? us.x?.rules?.['-1:scotus.size'] ?? w.day), tries: n?.tries ?? 0 });
  }
  return out;
}

// ---------------------------------------------------------------- napirend
/** A tétel, amelyről a per szól (ugyanarról egyszerre egy ügy lehet): a tagállami szabályozásnál a tagállam és a terület, szövetségi szabálynál a terület. */
function subject(c: Pick<UsCase, 'k' | 'ref' | 'from' | 'dom'>): string {
  const r = c.ref; if (r === undefined) return `${c.k}:${c.from ?? ''}:${c.dom ?? ''}`;
  if (r.startsWith('fs:st:')) return 'st:' + r.slice(6); if (r.startsWith('fs:us:')) return 'us:' + r.slice(6);
  const p = r.split(':'); return p[0] === 'm' ? 'm:' + p[1] : p[0] === 'rule' ? `rule:${p[1]}:${p[2]}` : r;
}
/** Két ügy tárgya ütközik-e: azonos tárgy, vagy ugyanannak a területnek a szövetségi szabálya (törvény és hatáskör együtt nem áll két perben). */
const clash = (a: UsCase | Omit<UsCase, 'id' | 'd0' | 'due'>, b: UsCase): boolean => subject(a) === subject(b) || (isFed(a.ref) && isFed(b.ref) && a.dom !== undefined && a.dom === b.dom);
const isFed = (r: string | undefined): boolean => !!r && (r.startsWith('m:') || r.startsWith('fs:us:'));
/** Az ülésszak zárónapja, amelyen a ma felvett ügy eldől. */
function termDay(day: number): number { const t = ymd(day); return dayOf(t.m <= CERT_MONTH ? t.y : t.y + 1, 6, 30); }
/** Ügy benyújtása a bíróság elé. `null`: a napirend megtelt (CAPS.docket) vagy azonos tárgyú ügy már van. */
export function petition(w: World, c: Omit<UsCase, 'id' | 'd0' | 'due'> & { due?: number }): UsCase | null {
  const us = usOf(w), x = ext(us), D = us.fed.sc.doc; if (us.on !== 1 || D.length >= CAPS.docket) return null;
  if (c.dom !== undefined && DOMAINS[c.dom] === undefined) throw new Error('ismeretlen szakpolitikai terület: ' + c.dom); if (!c.why.length) throw new Error('ok nélküli kérelem: ' + c.t);
  const cool = x.cd[subject(c)]; if (cool !== undefined && w.day - cool < COOL) return null;
  if (D.some((o) => clash(c, o))) return null;
  const end = termDay(w.day), fast = c.due !== undefined && c.due > w.day && c.due < end;
  const o: UsCase = { id: 'sc' + ++x.n, k: c.k, t: c.t, d0: w.day, due: fast ? c.due! : end, dir: r4(clamp(c.dir, -1, 1)), why: c.why.filter((s) => !!s).slice(0, CAPS.why) };
  if (c.from !== undefined) o.from = c.from; if (c.dom !== undefined) o.dom = c.dom; if (c.ref !== undefined) o.ref = c.ref;
  D.push(o); schedule(w, o.due, 'scterm', fast ? 'c:' + o.id : String(yearOf(o.due))); count(w, 'sc.pet');
  usLog(w, { k: 'court.dec', lv: 'F', ...(o.from && o.from !== 'US' ? { u: o.from } : {}), t: `A Legfelsőbb Bíróság napirendjére vette: ${o.t}.`, why: o.why, wt: 0.3 });
  return o;
}

// ---------------------------------------------------------------- döntés
/** Egy eldöntött ügy a következmények átvezetéséhez: az eredeti ügy, a kimenet, a megtámadott szabály állása a döntés előtt (`p0`) és a döntés szerint (`p1`), a hatáskör eltolódása a szövetségi szint felé (`fed`), a tagállam. */
export interface Ruling { c: UsCase; out: -1 | 1; dom?: number; st: number; p0?: number; p1?: number; fed: -1 | 0 | 1; prec: boolean }
export function rulingOf(us: UsState, id: string): Ruling | undefined {
  const d = us.x?.scotus?.dc[id], r = d && us.fed.sc.dec.find((y) => y.id === id); if (!d || !r) return undefined;
  const o: Ruling = { c: d.c, out: r.out, st: d.st, fed: d.fed, prec: d.prec === 1 }; if (d.dom !== undefined) o.dom = d.dom; if (d.p0 !== undefined) { o.p0 = d.p0; o.p1 = d.p1; } return o;
}
/** A legutóbbi döntés egy ügyfajtában vagy hivatkozott tételre. */
export function lastDecision(us: UsState, o: { k?: string; ref?: string }): UsDecision | undefined {
  const D = us.fed.sc.dec, dc = us.x?.scotus?.dc; for (let i = D.length - 1; i >= 0; i--) if ((o.k === undefined || D[i].k === o.k) && (o.ref === undefined || dc?.[D[i].id]?.c.ref === o.ref)) return D[i];
  return undefined;
}
const stateAct = (r: string | undefined): boolean => !!r && (r.startsWith('st:') || r.startsWith('fs:st:') || r.startsWith('rule:') || r.startsWith('map:'));
/** A per tárgya szerinti tagállam sorszáma (−1: szövetségi tétel). */
function stateOf(c: UsCase): number { const p = (c.ref ?? '').split(':'), s = p[0] === 'st' || p[0] === 'rule' || p[0] === 'map' ? p[1] : p[0] === 'fs' && p[1] === 'st' ? p[2] : undefined; return s !== undefined ? stOf(s) : c.from && c.from !== 'US' ? stOf(c.from) : -1; }
/** A két kimenet a terület skáláján: a megtámadott szabály mai állása, és ahová a helyt adó döntés viszi. Terület vagy irány nélkül nincs. */
function outcomes(us: UsState, c: UsCase): [number, number] | null {
  if (c.dom === undefined || !c.dir) return null; const s = Math.sign(c.dir), r = c.ref ?? '', F = us.fed.pol[c.dom];
  if (r.startsWith('st:') || r.startsWith('fs:st:')) { const p = us.st[stateOf(c)]?.pol[c.dom] ?? F, gap = Math.abs(p - F); return [p, clamp01(p + s * Math.max(0.03, Math.min(1.5 * STEP, TOWARD * gap)))]; }
  if (r.startsWith('m:')) { const old = r.split(':')[2]; if (old !== undefined && (Number(old) - F) * s > 0) return [F, clamp01(F + s * Math.min(2 * STEP, Math.abs(Number(old) - F)))]; }
  if (r.startsWith('rule:') || r.startsWith('map:')) { const p = us.st[stateOf(c)]?.pol[c.dom] ?? F; return [p, clamp01(p + s * 0.5 * STEP)]; }
  return [F, clamp01(F + s * STEP)];
}
/** A korábbi azonos tárgyú döntés hatása a kérelem irányában (log-esély). */
function precedent(us: UsState, c: UsCase, day: number): number {
  const p = c.dom === undefined ? undefined : ext(us).pr[`${c.k}:${c.dom}`]; if (!p || !c.dir) return 0;
  return PREC * dexp((-0.6931471805599453 * (day - p[0])) / (365.25 * PREC_HALF)) * p[1] * Math.sign(c.dir);
}
/** Okafogyott-e az ügy: a megtámadott szabály időközben megváltozott vagy megszűnt. A hatásköri perekről (`fs:`) a kérelmező modul számára mindig születik döntés. */
function moot(w: World, c: UsCase): boolean {
  const us = usOf(w), r = c.ref ?? '', F = c.dom === undefined ? 0 : us.fed.pol[c.dom], st = stateOf(c);
  if (r.startsWith('eo:')) return !contested(us).some((o) => o.ref === r);
  if (r.startsWith('st:') && c.dom !== undefined) return (F - (us.st[st]?.pol[c.dom] ?? F)) * Math.sign(c.dir) < 0.04;
  if (r.startsWith('rule:')) { const p = r.split(':'); return String(stRule(w, st, p[2] as StKey)) === p.slice(3).join(':'); }
  if (r.startsWith('m:')) { const old = r.split(':')[2]; return old !== undefined && c.dom !== undefined && (Number(old) - F) * Math.sign(c.dir) < 0.02; }
  return r === 'npv' ? !compact(w).on : false;
}
/** A testület képe a naplóban: hány bírót neveztek ki az egyes pártok elnökei. */
function makeup(us: UsState): string {
  const by = new Map<PartyId, number>(); for (const j of filled(us)) by.set(j.by, (by.get(j.by) ?? 0) + 1);
  return 'a testület a kinevező elnök pártja szerint: ' + [...by].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([p, n]) => `${label(us, p).s} ${n}`).join(', ');
}
/** Egy ügy eldöntésének számítása (nem ír az állapotba): a kimenet, csupa kitalált testületnél a szavazatarány, és a számszerű okok. */
export function judge(w: World, c: UsCase): { out: -1 | 1; v?: [number, number]; why: string[]; p: [number, number] | null } {
  const us = usOf(w), pub = mood(us), B = bench(us), p = outcomes(us, c), s = Math.sign(c.dir), cut = p ? (p[0] + p[1]) / 2 : 0.5, prec = precedent(us, c, w.day);
  const common = BASE + KIND_BASE[c.k] + prec + rngFor(us, 'sccase', c.id, w.day).n(0, CASE_SD), xb = bodyPos(us, pub, c.dom);
  const why = [makeup(us)]; if (s) why.push(`a testület számított állása ${oneStep(xb)}, a két kimenet felezőpontja ${oneStep(cut)} a 0–1 skálán`);
  if (Math.abs(prec) > 0.05) why.push(`korábbi azonos tárgyú döntés súlya ${num(prec, 2)}`);
  if (!B.allFict) { why.push(BODY_NOTE); return { out: rngFor(us, 'scbody', c.id, w.day).f() < expit(BODY_K * K * s * (xb - cut) + common) ? 1 : -1, why, p }; }
  let yes = 0; const X = seatPos(us, c.dom); X.forEach((x, i) => { if (rngFor(us, 'scvote', c.id + ':' + i, w.day).f() < expit(VOTE_K * (K * s * (x - cut) + common))) yes++; });
  const no = X.length - yes; if (yes === no) why.push('szavazategyenlőségnél az alsóbb fokú döntés marad érvényben, a kérelem elbukik');
  return { out: yes > no ? 1 : -1, v: [Math.max(yes, no), Math.min(yes, no)], why, p };
}
/** Az ügy eldöntése, a következmények átvezetése és a `ruling` értesítés. */
function decide(w: World, c: UsCase): void {
  const us = usOf(w), x = ext(us), D = us.fed.sc; D.doc = D.doc.filter((o) => o.id !== c.id);
  if (moot(w, c)) { count(w, 'sc.moot'); usLog(w, { k: 'court.dec', lv: 'F', t: `A Legfelsőbb Bíróság döntés nélkül lezárta az ügyet: ${c.t}.`, why: [`a megtámadott szabály a kérelem óta eltelt ${w.day - c.d0} napban megváltozott`], wt: 0.2 }); return; }
  const J = judge(w, c), st = stateOf(c), act = stateAct(c.ref), s = Math.sign(c.dir), ref = c.ref ?? '', rights = ref.startsWith('st:');
  // a hatáskör iránya: tagállami aktus megsemmisítése a szövetségi szintet erősíti, fenntartása és szövetségi szabály megsemmisítése a tagállamit
  const fed: -1 | 0 | 1 = act ? (J.out > 0 ? 1 : -1) : isFed(ref) ? (J.out > 0 ? -1 : 1) : 0;
  const dc: Decided = { c: { ...c, why: [] }, st, fed, prec: rights ? 1 : 0 }; // a kérelem okai a naplóban és a döntés okai között állnak, külön példányuk nem marad
  if (c.dom !== undefined) dc.dom = c.dom; if (J.p) { dc.p0 = r4(J.p[0]); dc.p1 = r4(J.out > 0 ? J.p[1] : J.p[0]); }
  const fx: string[] = [], why = J.why.slice(0, CAPS.why);
  if (J.p && J.out > 0) fx.push(`${DOM_HU[c.dom!]}: ${oneStep(J.p[0])} helyett ${oneStep(J.p[1])}`);
  if (fed) fx.push(fed > 0 ? 'a szövetségi hatáskör erősödik' : 'a tagállami hatáskör erősödik');
  const d: UsDecision = { d: w.day, id: c.id, k: c.k, t: c.t, out: J.out, why, fx }; if (J.v) d.v = J.v;
  D.dec.push(d); x.dc[c.id] = dc; x.cd[subject(c)] = w.day; if (s && c.dom !== undefined) x.pr[`${c.k}:${c.dom}`] = [w.day, J.out * s];
  if (D.dec.length > CAPS.dec) { D.dec = D.dec.slice(-CAPS.dec + 5); const keep = new Set(D.dec.map((y) => y.id)); for (const id of keys(x.dc)) if (!keep.has(id)) delete x.dc[id]; }
  // igazodás a közhangulathoz: a választott kimenet közelebb van-e hozzá, mint a másik
  if (J.p && J.p[0] !== J.p[1]) { const m = on1(mood(us), c.dom), [a, b] = J.out > 0 ? [J.p[1], J.p[0]] : J.p; x.al = r4(x.al + AL_RATE * (clamp((Math.abs(b - m) - Math.abs(a - m)) / Math.abs(b - a), -1, 1) - x.al)); }
  const lv = act ? 'st' : ref.startsWith('m:') || ref.startsWith('fs:us:') || ref.startsWith('eo:') ? 'us' : 'x'; count(w, 'sc.dec'); count(w, `sc.${lv}.n`); if (J.out > 0) { count(w, 'sc.grant'); count(w, `sc.${lv}.struck`); } if (J.v) { count(w, 'sc.v'); if (J.v[1] === 0) count(w, 'sc.unan'); if (J.v[0] - J.v[1] <= 3) count(w, 'sc.close'); }
  usLog(w, { k: 'court.dec', lv: 'F', ...(st >= 0 ? { u: USPS[st] } : {}), t: `A Legfelsőbb Bíróság ${J.v ? `${J.v[0]}–${J.v[1]} arányban ` : ''}${J.out > 0 ? 'helyt adott' : 'nem adott helyt'} a kérelemnek: ${c.t}.`, why, fx, wt: 0.6 });
  effects(w, c, J.out, J.p); note(w, 'ruling', c.id);
}
/** Azok a következmények, amelyeket ez a modul vezet át a tulajdonosok függvényeivel; a többit a `ruling` értesítés olvasói (lásd a fájl elején). */
function effects(w: World, c: UsCase, out: -1 | 1, p: [number, number] | null): void {
  const us = usOf(w), r = c.ref ?? '', why = [`a Legfelsőbb Bíróság döntése: ${c.t}`, makeup(us)];
  if (r.startsWith('eo:')) { orderRuled(w, r, out > 0, why); return; }
  if (r.startsWith('m:') && out > 0 && p) applyPolicy(w, c.dom!, r4(p[1]), 'court', why);
  else if (r.startsWith('st:') && out < 0 && p) { const F = us.fed.pol[c.dom!], to = r4(F + LOOSEN * (p[0] - F)); if (Math.abs(to - F) >= 0.01) applyPolicy(w, c.dom!, to, 'court', [`a Legfelsőbb Bíróság fenntartotta a tagállami szabályt: ${c.t}`, `a tagállami állás ${oneStep(p[0])}, a szövetségi mérce ${oneStep(F)} volt`]); }
  else if (r.startsWith('rule:') && out > 0) {
    const q = r.split(':'), st = stOf(q[1]), key = q[2] as StKey, v = back(q.slice(3).join(':')); if (st >= 0 && ruleOk(st, key, v)) setRule(w, st, key, v, why);
  } else if (r === 'npv' && out > 0) for (const st of compact(w).st) setRule(w, st, 'npv', 0, why);
}
/** A hivatkozásban szöveggé alakított szabályérték visszaalakítása (a szabálytáblában a számok számként állnak). */
const back = (s: string): string | number => (/^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s);
/** Elég bíró van-e a döntéshez (a határozatképesség az adatcsomag szabálya; kisebb létszámú testületnél a többség). */
const quorate = (w: World): boolean => { const q = fedNum(w, 'scotus.quorum'), size = fedNum(w, 'scotus.size'); return filled(usOf(w)).length >= (size > q ? q : Math.floor(size / 2) + 1); };

// ---------------------------------------------------------------- a felvehető ügyek saját felmérése
/**
 * Elérheti-e ma a népszavazati megállapodás a hatálybalépéshez szükséges elektorszámot: felső becslés az elect-federal.ts `compact` számítására (minden lehetséges tag a nagyobb elektorszámával).
 * Hamisnál a megállapodás biztosan nincs hatályban, így a tagságok naponkénti jogi vizsgálata elmarad. Tag csak az lehet, akinek a szabálya ma érvényes, vagy a szimulációban változott (`ru`).
 */
export function compactNear(w: World): boolean {
  const us = usOf(w), c = college(w), need = c.n === fedNum(w, 'ec.size') ? fedNum(w, 'npv.need') : c.need; let s = 0;
  for (let i = 0; i < us.st.length; i++) { const u = us.st[i]; if (u.k !== 'terr' && (u.ru.npv !== undefined || Number(stRule(w, i, 'npv')) === 1)) s += u.k === 'dc' ? fedNum(w, 'ec.dc') : Math.max(u.ev, u.evN ?? 0); }
  return s >= need;
}
function scan(w: World): void {
  const us = usOf(w), x = ext(us), r = usRng(w, 'us:scotus'), D = us.fed.sc.doc;
  // a már napirenden lévő rendeletek kérelme (azonos tárgy) úgyis elesne, ezért a kérelmek csak akkor készülnek el, ha van új
  if (orders(us).some((e) => e.c === 1 && !D.some((o) => o.ref === 'eo:' + e.n))) for (const o of contested(us)) petition(w, o);
  // tagállami szabályok, amelyek a szövetségi mércétől messze esnek: jogsérelem címén indított per; területenként egy sorsolás, a tagállam a többlettel és a népességgel arányosan
  for (const d of RIGHTS) {
    const F = us.fed.pol[d], u = r.f(), v = r.f(); if (u >= EDGE_RATE) continue; // a lenti esély legfeljebb EDGE_RATE
    let s = 0, top = 0; const g: number[] = [];
    for (let i = 0; i < us.st.length; i++) { const e = us.st[i].k === 'terr' ? 0 : Math.max(0, Math.abs(us.st[i].pol[d] - F) - EDGE), q = e > 0 && x.cd[`st:${USPS[i]}:${d}`] === undefined ? e * Math.sqrt(us.st[i].pop + 1) : 0; if (e > top) top = e; g.push(q); s += q; }
    if (!(s > 0) || u >= EDGE_RATE * Math.min(1, top / 0.1)) continue;
    let z = v * s, i = 0; while (i < g.length - 1 && (z -= g[i]) >= 0) i++; while (i > 0 && !(g[i] > 0)) i--; if (!(g[i] > 0)) continue;
    const st = us.st[i], p = st.pol[d], far = us.st.filter((y) => y.k !== 'terr' && Math.abs(y.pol[d] - F) > EDGE).length;
    petition(w, { k: d === VOTE ? 'elect' : 'rights', t: `${stInfo(i).hu} szabályozása és a szövetségi jogok (${DOM_HU[d]})`, from: st.id, dom: d, dir: p > F ? -1 : 1, ref: `st:${st.id}:${d}`,
      why: [`a tagállami szabályozás állása ${oneStep(p)}, a szövetségi mércéé ${oneStep(F)}`, `a szövetségi mércétől ${oneStep(EDGE)} pontnál távolabb ${far} tagállam áll`] });
  }
  // hatályba lépett országos népszavazati megállapodás: a kongresszusi jóváhagyás nélküli megállapodás érvényessége eldöntetlen alkotmányos kérdés
  if (!D.some((o) => o.ref === 'npv') && us.st.some((s) => s.ru.npv !== undefined) && compactNear(w)) { const C = compact(w); if (C.on) petition(w, { k: 'elect', t: 'az országos népszavazati megállapodás érvényessége', from: 'US', dir: 0, ref: 'npv', why: [`a megállapodás ${C.st.length} taggal és ${C.ev} elektorral hatályba lépett`, 'a megállapodást a Kongresszus külön nem hagyta jóvá'] }); }
}
/** Új tagállami szavazási szabály megtámadása: az esély a tagállam szavazási politikájának és a szövetségi mércének a távolságával nő. A Bíróság saját döntéséből következő változás nem per tárgya (COOL). */
function newRule(w: World, id: string): void {
  const us = usOf(w), at = id.indexOf(':'), st = Number(id.slice(0, at)), key = id.slice(at + 1), T = STRICT[key]; if (st < 0 || !T || us.on !== 1) return;
  const now = stRule(w, st, key as StKey), old = stRuleAt(st, key as Parameters<typeof stRuleAt>[1], us.d0).v; if (String(now) === String(old)) return;
  const u = us.st[st], gap = Math.abs(u.pol[VOTE] - us.fed.pol[VOTE]), h = Math.min(0.6, RULE_BASE + RULE_GAP * gap); if (rngFor(us, 'scrule', id, w.day).f() >= h) return;
  const L = ruleLabelOf(st, key as StKey, now), dir = Math.sign((T[String(old)] ?? 0.5) - (T[String(now)] ?? 0.5));
  petition(w, { k: 'elect', t: `${stInfo(st).hu} új választási szabálya (${L.hu.toLowerCase()})`, from: u.id, dom: VOTE, dir, ref: `rule:${u.id}:${key}:${old}`,
    why: [`az új szabály: ${L.v ?? now}; a kezdőnapi szabály helyébe lépett`, `a tagállam állása a szavazás rendjében ${oneStep(u.pol[VOTE])}, a szövetségi mércéé ${oneStep(us.fed.pol[VOTE])}`, `a megtámadás esélye ${pct(h, 0)} volt`] });
}
/** Új szövetségi törvény megtámadása: az esély a törvény súlyával és azoknak a tagállamoknak az arányával nő, amelyek szabályozásától a törvény távolodott. */
function newLaw(w: World, id: string): void {
  const us = usOf(w), m = measure(us, id); if (!m || m.res !== 'law' || (m.k !== 'law' && m.k !== 'recon') || m.dom === undefined || us.on !== 1) return;
  const d = m.dom, now = us.fed.pol[d], old = ext(us).pol[d]; if (Math.abs(now - old) < 0.03) return;
  const S = us.st.filter((s) => s.k === 'state'), opp = S.filter((s) => (s.pol[d] - now) * (old - now) > 0 && Math.abs(s.pol[d] - now) > LAW_FAR).length / Math.max(1, S.length), h = LAW_RATE * m.wt * opp;
  if (rngFor(us, 'sclaw', id, w.day).f() >= h) return;
  petition(w, { k: 'reg', t: `új szövetségi törvény alkotmányossága (${DOM_HU[d]})`, from: 'US', dom: d, dir: old > now ? 1 : -1, ref: `m:${id}:${r4(old)}`,
    why: [`a törvény a szövetségi szabályozást ${oneStep(old)} értékről ${oneStep(now)} értékre vitte`, `a tagállamok ${pct(opp, 0)}-ának szabályozásától távolodott`, `a megtámadás esélye ${pct(h, 0)} volt`] });
}

// ---------------------------------------------------------------- megüresedés, jelölés, megerősítés
const alive = (us: UsState, pid: Pid): boolean => { const p = person(us, pid); return !!p && p.dead === undefined && p.out === undefined; };
/** A jelölés lezárása: siker esetén a sor törlődik, különben a következő kísérletig marad. */
function failNom(w: World, of: OfficeKey, why: string, logged = false): void {
  const x = ext(usOf(w)), n = x.nm[of]; if (!n) return; const p = n.p; x.nm[of] = { d: w.day, tries: n.tries + 1 }; count(w, 'sc.nom.fail'); if (logged && n.tries !== 1) return; // a Kongresszus döntését a congress.ts naplózza; itt a másodszor is sikertelen jelölés a hír
  usLog(w, { k: 'court.seat', lv: 'F', t: 'A Legfelsőbb Bíróság helye a sikertelen jelölés után betöltetlen maradt: {o0}.', why: [why, `sikertelen jelölések ezen a helyen: ${n.tries + 1}`], a: p && person(usOf(w), p) ? [p] : [], o: [of], wt: 0.6 });
}
/** A Szenátus súlypontja a négy tengelyen: az élő pártok iránya a helyeik arányában (testületi szintű érték, egyetlen szenátor álláspontja sem szerepel benne). */
function senateCentre(us: UsState): number[] {
  const o = [0, 0, 0, 0]; let n = 0; for (const s of us.fed.sen) { const p = s.h ? us.par.find((q) => q.id === s.p && q.end === undefined) : undefined; if (!p) continue; n++; for (let a = 0; a < 4; a++) o[a] += p.pos[a]; } return n ? o.map((v) => v / n) : mood(us);
}
/** Kitalált jogász az elnöki hivatal jelöltjeként: az elnök pártjának egyik áramlatából; ellenzéki Szenátusnál és sikertelen jelölés után mérsékeltebb irányból. */
function recruit(w: World, of: OfficeKey, by: PartyId, opposed: boolean, tries: number): Pid | null {
  const us = usOf(w), r = rngFor(us, 'scnom', of, w.day), P = us.par.find((p) => p.id === by && p.end === undefined), S = us.st.filter((s) => s.k === 'state' && s.pop > 0);
  const home = S.length ? us.st.indexOf(r.weighted(S, (s) => s.pop) ?? S[0]) : 0, o: Parameters<typeof create>[1] = { st: home, party: P ? by : '', key: `${of}@${w.day}` }, M = opposed ? senateCentre(us) : mood(us); let soft = 0;
  if (P) {
    const mid = mainAxis(M); soft = clamp01((opposed ? SOFT_OPP : 0) + SOFT_TRY * tries); const aim = mainAxis(P.pos) + (mid - mainAxis(P.pos)) * soft, C = currents(P);
    // az áramlatok befolyása és a célzott irányhoz való közelségük dönt
    const cu = r.weighted(C, (c) => (c.w + 0.05) * dexp(-SOFT_K * Math.abs(mainAxis(c.pos) - aim))); if (cu) o.cu = cu.id;
  }
  const p = create(w, o); if (p && soft > 0) lean4(w, p.id, M, soft); return p?.id ?? null;
}
/** Havi lépés a betöltetlen helyekre: a folyamatban lévő jelölések ellenőrzése, új jelölés. A bővített létszám új helyei egymás után jönnek létre. */
function nominate(w: World): void {
  const us = usOf(w), x = ext(us), V = vacancies(w), open = new Set(V.map((v) => v.of));
  for (const of of keys(x.nm)) {
    const n = x.nm[of]; if (!open.has(of)) { delete x.nm[of]; continue; } if (n.p === undefined) continue;
    if (n.m === undefined && n.by !== us.fed.pres.p) { x.nm[of] = { d: n.d, tries: n.tries }; continue; } // be nem terjesztett jelölés az elnöki hivatal pártjának változásakor elévül
    const m = n.m === undefined ? undefined : measure(us, n.m);
    if (!alive(us, n.p)) failNom(w, of, 'a jelölt a megerősítés előtt távozott a közéletből'); else if (n.m !== undefined && (!m || (m.res !== undefined && m.res !== 'ok'))) failNom(w, of, 'a Szenátus a jelölésről nem hozott jóváhagyó döntést');
  }
  const F = us.fed, by = F.pres.p; if (!F.pres.h || by === UNKNOWN || !F.sen.length) return;
  for (const v of V) {
    const i = parseOffice(v.of).i, n = x.nm[v.of]; if (i > F.sc.j.length) break; // az előző új helynek előbb be kell töltődnie
    if (n?.m !== undefined || v.days < NOM_WAIT || (n && n.tries > 0 && n.p === undefined && w.day - n.d < NOM_RETRY)) continue;
    const ctl = F.ctl.s, opposed = ctl.length > 0 && !ctl.includes(by), tries = n?.tries ?? 0; if (opposed && tries > 0 && n?.p === undefined && F.term.until - w.day < NOM_HOLD + 75 && F.term.until > w.day) continue;
    const p = n?.p ?? recruit(w, v.of, by, opposed, tries); if (!p) continue;
    const why = [`a hely ${v.days} napja betöltetlen`, `a Szenátus többsége ${ctl.length ? ctl.map((id) => label(us, id).s).join(', ') : 'nem meghatározott'}, az elnöki hivatal pártja ${label(us, by).s}`, ...(tries ? [`korábbi sikertelen jelölések: ${tries}`] : [])], q = person(us, p)!;
    const m = propose(w, { k: 'nom', ch: 'S', t: 'legfelsőbb bírósági jelölés megerősítése', by, wt: 0.8, why, nom: { p, of: v.of }, ...(q.cu !== undefined ? { cu: q.cu } : {}) });
    const e: Nominee = { p, by, d: w.day, tries }; if (m) e.m = m.id; x.nm[v.of] = e; if (!m) continue; // megtelt napirend: a következő hónapban ugyanazt a jelöltet terjeszti be
    count(w, 'sc.nom'); usLog(w, { k: 'court.seat', lv: 'F', t: 'Az elnöki hivatal {p0} személyében jelöltet állított a Legfelsőbb Bíróságra: {o0}.', why, a: [p], o: [v.of], p: by ? [by] : [], wt: 0.55 });
  }
}
/** A kongresszusi döntés a jelölésről: megerősítés esetén aznap hivatalba lép; a közben lejárt elnöki ciklusban tett jelölés hatálytalan. */
function confirmed(w: World, id: string): boolean {
  const us = usOf(w), m = measure(us, id); if (!m || m.k !== 'nom' || !m.nom || kindOf(m.nom.of) !== 'J') return false;
  const x = ext(us), of = m.nom.of, n = x.nm[of]; if (!n || n.m !== id || n.p === undefined) return true;
  if (m.res !== 'ok') { failNom(w, of, m.res === 'blocked' ? 'a Szenátus nem zárta le a vitát a jelölésről' : m.res === 'withdrawn' ? 'a jelölés szavazás nélkül lezárult' : 'a Szenátus elutasította a jelölést', true); return true; }
  const j = us.fed.sc.j, i = parseOffice(of).i, by = n.by ?? '';
  if (!alive(us, n.p) || us.fed.pres.p !== by) { failNom(w, of, 'a jelölés a hivatalba lépés előtt hatályát vesztette'); return true; }
  if (i > j.length || j[i]?.h || filled(us).length >= fedNum(w, 'scotus.size')) { delete x.nm[of]; return true; }
  const s = m.v?.sf, yes = s ? keys(s).reduce((a, k) => a + s[k][0], 0) : 0, no = s ? keys(s).reduce((a, k) => a + s[k][1], 0) : 0, p = n.p; delete x.nm[of];
  seat(w, of, p, by, { by: 'app', why: [yes + no > 0 ? `a Szenátus ${yes}–${no} arányban megerősítette` : 'a Szenátus megerősítette', `a hely ${w.day - (j[i]?.since ?? n.d)} napig volt betöltetlen`] });
  count(w, 'sc.app'); count(w, 'sc.app.' + (blocOf(us, by) === 1 ? '1' : '0')); return true;
}
/**
 * A valós bírák semleges távozása az ülésszak végén: az évenkénti esély szerint (people.realLeaves); a kezdőnaptól számított EXIT_END év után, ha az esély szerint senki sem távozott, a leghosszabb ideje szolgáló valós bíró
 * (a szolgálat kezdete dokumentált intézményi tény: `UsJustice.since`; életkor és egészség soha nem számít). Egy napon legfeljebb egy ilyen távozás van.
 */
function realDepartures(w: World): void {
  const us = usOf(w), y = yearOf(w.day), D0 = ymd(us.d0), J = filled(us).filter((j) => isReal(j.h)); let out = J.filter((j) => realLeaves(w, j.h, OF.just(j.i), w.day));
  if (!out.length && J.length && (w.day - us.d0) / 365.2425 > EXIT_END) out = [J.reduce((a, b) => (us.fed.sc.j[b.i].since < us.fed.sc.j[a.i].since ? b : a))];
  for (const j of out) { vacate(w, OF.just(j.i), 'exit', { why: [`az ülésszak ${y}. június 30-án zárult`, `a kezdőnap óta ${y - D0.y + (D0.m <= 6 ? 1 : 0)} ülésszak telt el`] }); count(w, 'sc.exit.real'); }
}
/** Távozások az ülésszak végén: valós bíró semlegesen (`realDepartures`), kitalált bíró a kora, a kinevező pártja és a megbízatás hossza (`sc.term`) alapján. */
function departures(w: World): void {
  realDepartures(w); const us = usOf(w), pres = us.fed.pres, term = fedNum(w, 'sc.term'), J = filled(us), y = yearOf(w.day); let over: { of: OfficeKey; h: Pid; yrs: number } | null = null;
  for (const j of J) {
    const of = OF.just(j.i), s = us.fed.sc.j[j.i], yrs = (w.day - s.since) / 365.25;
    if (isReal(j.h)) continue;
    const p = person(us, j.h); if (!p || p.me) continue;
    if (term > 0 && yrs >= term - 0.1) { if (!over || yrs > over.yrs) over = { of, h: j.h, yrs }; continue; }
    const age = y - p.b, same = !!pres.h && blocOf(us, pres.p) >= 0 && blocOf(us, pres.p) === blocOf(us, j.by), base = age < RET_AGE ? 0 : Math.min(RET_MAX, RET0 + RET1 * (age - RET_AGE)), h = Math.min(0.95, base * (same ? RET_SAME : RET_OPP));
    if (rngFor(us, 'scretire', j.h, w.day).f() >= h) continue;
    retire(w, j.h, [`${age} évesen, ${num(yrs)} év szolgálat után`, `az elnöki hivatalt ${same ? 'a kinevezőével azonos' : 'a kinevezőétől eltérő'} párt adja`, `a visszavonulás esélye az ülésszak végén ${pct(h, 0)} volt`]);
    count(w, 'sc.exit.' + (same ? 'same' : 'opp'));
  }
  // határozott idejű megbízatás: évente legfeljebb egy lejárt megbízatás ér véget, a legrégebbi – a bevezetéskor így nem ürül ki egyszerre a testület
  if (over) { vacate(w, over.of, 'term', { why: [`a megbízatás hossza ${term} év, a szolgálat ${num(over.yrs)} évig tartott`] }); count(w, 'sc.exit.term'); }
}

// ---------------------------------------------------------------- események
const nextTerm = (w: World): void => { const t = ymd(w.day), d = dayOf(t.y, 6, 30); const y = d > w.day ? t.y : t.y + 1; schedule(w, dayOf(y, 6, 30), 'scterm', String(y)); };
on('init', 'scotus', (w) => { const us = usOf(w); (us.x ??= {}).scotus = fresh(us); us.fed.sc.doc = []; us.fed.sc.dec = []; nextTerm(w); });
on('load', 'scotus', (w) => { const us = usOf(w); if (!us.x?.scotus) (us.x ??= {}).scotus = fresh(us); nextTerm(w); for (const c of us.fed.sc.doc) { const e = ymd(c.due); schedule(w, c.due, 'scterm', e.m === 6 && e.d === 30 ? String(e.y) : 'c:' + c.id); } });
on('month', 'scotus', (w) => {
  const us = usOf(w), x = ext(us); if (us.on !== 1) return;
  for (const k of Object.keys(x.cd)) if (w.day - x.cd[k] >= COOL) delete x.cd[k];
  nominate(w); scan(w); for (let d = 0; d < x.pol.length; d++) x.pol[d] = r4(us.fed.pol[d]);
});
on('due:scterm', 'scotus', (w, key) => {
  const us = usOf(w), D = us.fed.sc.doc, one = key.startsWith('c:') ? key.slice(2) : '';
  if (!one) nextTerm(w);
  const due = D.filter((c) => (one ? c.id === one : c.due <= w.day)).sort((a, b) => a.d0 - b.d0 || Number(a.id.slice(2)) - Number(b.id.slice(2)));
  // felfüggesztett szövetségi rétegnél vagy határozatképtelen testületnél az ügy a következő ülésszakra marad
  if (us.on !== 1 || !quorate(w)) { const to = termDay(w.day); for (const c of due) { c.due = to; schedule(w, to, 'scterm', String(yearOf(to))); } if (us.on === 1 && due.length) usLog(w, { k: 'court.dec', lv: 'F', t: `A Legfelsőbb Bíróság ${due.length} ügyet a következő ülésszakra halasztott.`, why: [`a betöltött helyek száma ${filled(us).length}, a határozatképességhez ${fedNum(w, 'scotus.quorum')} bíró kell`] }); }
  else for (const c of due) decide(w, c);
  if (!one && us.on === 1) departures(w);
});
on('seated', 'scotus', (w, key) => { if (key.charCodeAt(0) !== 74 || key.charCodeAt(1) !== 58) return; const us = usOf(w), j = us.fed.sc.j[parseOffice(key).i], x = ext(us); if (j && !j.h && !x.nm[key] && us.on === 1) x.nm[key] = { d: w.day, tries: 0 }; });
on('law', 'scotus', (w, key) => { if (!confirmed(w, key)) newLaw(w, key); });
on('rule', 'scotus', (w, key) => newRule(w, key));
on('year', 'scotus', (w) => nextTerm(w));

// ---------------------------------------------------------------- ellenőrzők
checker('scotus:docket', (w, us, bad) => {
  const D = us.fed.sc.doc, ids = new Set<string>(); if (D.length > CAPS.docket) bad(`${D.length} ügy a napirenden`);
  D.forEach((c, i) => {
    if (ids.has(c.id)) bad('ismétlődő ügy: ' + c.id); ids.add(c.id); if (c.due < w.day) bad(`${c.id}: lejárt határidejű ügy`); if (!(c.dir >= -1 && c.dir <= 1)) bad(`${c.id}: hibás irány`); if (!c.why.length) bad(`${c.id}: ok nélküli ügy`);
    if (c.due > w.day && !us.el.cal.some((e) => e[0] === c.due && e[1] === 'scterm')) bad(`${c.id}: nincs naptári tétele`); for (let k = 0; k < i; k++) if (clash(c, D[k])) bad(`azonos tárgyú ügyek: ${D[k].id}, ${c.id}`);
  });
  if (!nextDue(us, 'scterm')) bad('nincs kitűzve az ülésszak vége');
});
checker('scotus:decisions', (_w, us, bad) => {
  const D = us.fed.sc.dec, x = us.x?.scotus; if (D.length > CAPS.dec) bad(`${D.length} tárolt döntés`); if (!x) { bad('hiányzó állapot'); return; }
  const real = us.fed.sc.j.some((j) => isReal(j.h));
  for (const d of D) {
    // valós bíró soha nem kerül be később, ezért ha ma ül ilyen, minden korábbi döntésnél is ült
    if (d.v && real) bad(`${d.id}: szavazatarány valós bírót is tartalmazó testületnél`); if (d.v && !(d.v[0] >= d.v[1] && d.v[1] >= 0)) bad(`${d.id}: hibás szavazatarány`); if (!d.why.length) bad(`${d.id}: ok nélküli döntés`); if (!x.dc[d.id]) bad(`${d.id}: hiányzó ügy`);
  }
  if (Object.keys(x.dc).length !== D.length) bad('a megőrzött ügyek és a döntések száma eltér'); if (!(x.al >= -1 && x.al <= 1)) bad('hibás igazodási mutató');
});
checker('scotus:nominees', (_w, us, bad) => {
  const x = us.x?.scotus; if (!x) return;
  for (const of of Object.keys(x.nm)) { const n = x.nm[of]; if (kindOf(of) !== 'J') bad('nem bírói hely: ' + of); if (n.p !== undefined && (isReal(n.p) || !us.ppl.a[n.p])) bad(`${of}: a jelölt nem tárolt kitalált személy`); }
});
