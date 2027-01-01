/**
 * A hatalmi kör: a nem demokratikus (és a hibrid) rendszerek belső dinamikája.
 *
 * Ahol a végrehajtó hatalom nem szabad és tisztességes versenyben dől el, ott a vezetés sorsa a hatalmi tömbökön múlik. A modell országonként 3–5 tömböt tart nyilván
 * (biztonsági szolgálatok, hadsereg, párt- és államapparátus, gazdasági elit és technokraták, vallási vezetés, uralkodóház, helyi és törzsi előkelők): mindegyiknek súlya,
 * a hatalom birtokosához való hűsége és iránya van (keményvonalas … reformpárti), az élén pedig az ország szereplői közé tartozó KITALÁLT személy áll (elite.ts).
 * A tömbök összetétele a rendszer szerkezetéből (kormányforma, államforma, katonai vezetés), a mutatókból, a gazdaságból és a világ magjából következik: modellbecslés.
 *
 * Alapelvek:
 *  – Semmi sincs előre megírva, és nincs naptárhoz kötött fordulópont: minden esély az állapotból számolt érték (a tömbök hűsége és súlya, a vezetés szorítása, a gazdaság,
 *    a külső nyomás, a mozgósítás, a hivatali idő, a társadalmi változás); a véletlen csak e kimenetek között dönt. A tartós stabilitás ugyanúgy lehetséges, mint a fordulat.
 *  – Minden esemény okai (`why`) és következményei (`fx`) ugyanebből az állapotból származnak, számokkal.
 *  – Valós személyről a program nem állít semmit: nincs jellemvonása, a távozásának nincs megnevezett oka (csak a szimulációban eltelt és a dokumentált hivatali idő számít),
 *    az eseményszövegek országról és intézményekről szólnak, nem a személyről. A hatalmi tömbök élén soha nem áll valós személy.
 *  – A tíz mutatót ez a modell csak az `add` függvénnyel mozgatja (regime.ts), megnevezett okkal; a rezsimbesorolás továbbra is a mutatókból következik.
 */
import { isResidual } from '../world/residual.ts';
import { isNation } from '../usa/util.ts';
import type { Bloc, Country, Court, Pol, PolityEvent, World } from '../world/types.ts';
import type { Gov } from './regime.ts';
import { Rng } from '../core/rng.ts';
import { clamp, dexp, dlog, dpow } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { ROW } from '../world/data.ts';
import { NM } from '../diplomacy/state.ts';
import { inCountry, theW } from '../i18n/hungarian.ts';
import { addShock, rngOf } from '../game/context.ts';
import { neighbours } from '../world/diplomacy.ts';
import { D, I } from './dims.ts';
import { orderAge } from './seed.ts';
import { EXPIRED, LEFT, dismiss, eligible, figure, foundLeaders, freshTerm, headOf, joinParty, lifeExit, seatRuler, unseatHead } from './elite.ts';
import { add, addI, coupFactor, elected, FRAGILE_MAX, fragile, lift, logEv, onCoup, openUp, since, susOf, trendWhy, worldTrend } from './regime.ts';
import { act, isView, ownStream, streamOf } from './host.ts';

const c01 = (x: number): number => clamp(x, 0.02, 0.98), r4 = (x: number): number => Math.round(x * 1e4) / 1e4, p100 = (x: number): number => Math.round(x * 100);
// —— hangolható állandók (dokumentált mérce: V-Dem v16 1990–2025, a játék besorolásával; docs/POLITIKAI_RENDSZER.md) ——
/** K10 – választás nyomás alatt: havi alapesély, az ellenzéki jogok küszöbe (alatta nincs szervezett ellenzék), a teljes hatásig terjedő sáv, a görbület és a felső korlát; a megtorlás utáni csend és
 *  az ismétlés legkorábbi ideje (nap). Mérce: a zárt uralomból való kilépés évente, ellenzéki jogok 0,45 felett 22% (2008–2025: 15%), 0,18–0,45 között 10% (6%), 0,18 alatt 2% alatt (0%);
 *  finomabban: 0,10–0,18 között 4,8%, 0,05–0,10 között 2,1%, 0,05 alatt 0.
 *  A rendszer kora szerint (old, young, tau: tartós szint, kezdeti többlet, időállandó évben): a kilépés évente két éven belül 17%, két–négy év után 11%, öt–kilenc után 4,4%, tíz év után 2,5%. */
export const PRESSED = { rate: 0.044, from: 0.12, span: 0.36, pow: 2, top: 2.2, quiet: 365, again: 1500, old: 0.15, young: 1.25, tau: 9, /** az összetevők súlya: alap, mozgósítás, társadalmi igény; a szorítás szorzója nulla szorításnál és a meredeksége */ base: 0.4, mob: 2, soc: 0.5, grip: 1.4 };
/** K11 – felfüggesztett rend helyreállítása: az első lehetséges nap; az időbeli szorzó tartós szintje, kezdeti többlete és időállandója (év); az ellenzéki jogok küszöbe és sávja, a szorzó korlátai; a havi esély
 *  összetevői (alap, mozgósítás, elégedetlenség). Mérce: a felfüggesztett rendek évente 14,5%-ban lépnek ki a zárt uralomból (2008–2025: 9,3%); az első évben 20,7%, hat év után 5,3%. */
export const RESUME = { wait: 180, late: 0.25, early: 2.3, tau: 2.5, opp: 0.12, span: 0.33, lo: 0.1, hi: 1.2, base: 0.011, mob: 0.055, sat: 0.008 };
/** K8d – a tüntetésekkel kikényszerített váltáshoz a mozgósításnak (0,35 felett) ennyi hónapnál tovább kell tartania, a teljes esélyig további ennyi hónap telik el. Mérce: a versengő autoriter rendszerbe
 *  frissen lecsúszott országok 41/207 arányú azonnali visszalökése a modellben (dokumentált: két éven belüli visszaváltás 4–7%). */
export const LASTING = { mob: 0.35, from: 1, span: 3 };
/** Ahol a végrehajtó hatalomról – egyenlőtlen feltételek mellett is – valódi választás dönt, a választáson kívüli rendszerváltás (tüntetések, megnyitás, megegyezés) esélyének szorzója.
 *  Mérce: választási hatalomváltás nélkül a versengő autoriter rendszerek 8%-a lép feljebb három év alatt. */
export const POLL = 0.22;
// —— a hangolható állandók vége ——
/** a tömbök neve és kiinduló iránya (0 keményvonalas … 1 reformpárti) */
const NAMES: Record<string, string> = { sec: 'biztonsági szolgálatok', army: 'hadsereg', party: 'párt- és államapparátus', tech: 'gazdasági elit és technokraták', clergy: 'vallási vezetés', dyn: 'uralkodóház', reg: 'helyi és törzsi előkelők' };
const ST0: Record<string, number> = { sec: 0.2, army: 0.34, party: 0.4, tech: 0.68, clergy: 0.22, dyn: 0.42, reg: 0.46 };
/** a tömbszerkezet a rendszer jellege szerint: [tömb, kiinduló súly] */
const SETS: Record<string, [string, number][]> = {
  junta: [['army', 0.44], ['sec', 0.2], ['tech', 0.18], ['reg', 0.18]],
  theo: [['clergy', 0.36], ['sec', 0.26], ['party', 0.16], ['tech', 0.22]],
  mon: [['dyn', 0.36], ['sec', 0.2], ['tech', 0.22], ['reg', 0.22]],
  party: [['party', 0.4], ['sec', 0.2], ['army', 0.18], ['tech', 0.22]],
  pers: [['sec', 0.27], ['party', 0.25], ['tech', 0.24], ['army', 0.24]],
  hyb: [['party', 0.42], ['tech', 0.3], ['sec', 0.14], ['reg', 0.14]],
};
/** a rendszer jellege szövegesen; „katonai” csak ott, ahol a vezetés a szimuláció saját hatalomátvételéből származik */
const sigName = (P: { junta?: number }, sig: string): string => (sig === 'junta' && !P.junta ? 'ideiglenes vezetés' : SIGS[sig] ?? sig);
const SIGS: Record<string, string> = { junta: 'katonai vezetés', theo: 'vallási vezetésű rendszer', mon: 'uralkodói kormányzás', party: 'állampárti rendszer', pers: 'elnöki, személyhez kötött hatalom', hyb: 'választott, de egyenlőtlen versenyben kormányzó hatalom' };
/** a szorítás összetevőinek neve (`Court.gd` sorrendjében) */
export const GRIP = ['a hatalmi tömbök súlyozott hűsége', 'gazdasági teljesítmény és közhangulat', 'az állam stabilitása', 'külső nyomás (háború, szankciók)', 'tiltakozó mozgósítás', 'hivatali idő'];
/** a hatalmi kör eseményfajtái (a krónikához) */
export const COURT_KINDS = new Set(['pressed', 'resume', 'protest', 'crack', 'concede', 'palace', 'plot', 'cpurge', 'personal', 'reformc', 'reverse', 'harden', 'crisis', 'succ', 'thaw', 'purge', 'defect', 'reshuffle', 'chamber', 'entrench', 'coup', 'restore', 'opening', 'pact', 'revolt', 'reform']);
export const blocName = (k: string): string => NAMES[k] ?? k;
const bn = (b: Bloc): string => theW(NAMES[b.k]);
const bump = (rc: Court, k: string): void => { rc.s[k] = (rc.s[k] ?? 0) + 1; };

/** a felfüggesztett rend mint ok: a dokumentált törésnél a szöveg csak annyit állít, amennyit az adatsor tartalmaz (a mutató értéke az utolsó adatévig), és megjelöli, hol kezdődik a szimuláció */
const susWhy = (P: { y?: number }, s: { k: string; y?: number }, jy: number): string => (s.k === 'doc' ? `a választások tisztasága a V-Dem szerint ${s.y} óta nulla közelében volt (utolsó adat: ${P.y ?? '–'}), és a szimulációban azóta sem tartottak versengő választást` : `${s.k === 'annul' ? 'a megsemmisített választás óta' : 'az alkotmányos rend felfüggesztése óta'} ${jy < 1 ? `${Math.round(12 * jy)} hónap` : `${Math.round(jy)} év`} telt el`);
/* A „rendes út” jelzői közötti kód minden országra ugyanaz, és nem tudja, melyik a játszott ország: a tests/host.test.ts ellenőrzi. */
// >>> rendes út
/** A rendszer jellege, amelyből a tömbszerkezet következik. */
function sigOf(c: Country): string {
  const P = c.pol!, s = c.inst.system;
  if (P.junta || s === 'transitional') return 'junta';
  if (s === 'theocratic' || P.form === 'theocracy') return 'theo';
  if (P.form === 'monarchy' && (s === 'absolute' || !!P.unel || !elected(c))) return 'mon';
  if (s === 'oneparty') return 'party';
  return P.regime >= 3 ? 'pers' : 'hyb';
}
/**
 * Ki a hatalom tényleges birtokosa: az államfő (H) vagy a kormányfő (G). Katonai vezetésnél a kormány élén álló; ahol külön államfő és kormányfő van, ott elnöki, félelnöki, állampárti,
 * abszolút és vallási vezetésű rendszerben, valamint a kormányzó uralkodónál az államfő; parlamentáris rendszerben a kormányfő. Ahol a kormányzó uralkodót a kezdőnapi adat nem nevezi meg,
 * a tisztség az államfőé marad, név nélkül.
 */
export function seatOf(c: Country): 'H' | 'G' {
  const P = c.pol, s = c.inst.system; if (!P || P.junta) return 'G';
  if (c.head && c.head !== c.leader) return s === 'presidential' || s === 'semipresidential' || s === 'oneparty' || s === 'absolute' || s === 'theocratic' || s === 'transitional' || (P.form === 'monarchy' && (!!P.unel || !elected(c))) ? 'H' : 'G';
  return !c.head && !!P.unel && s === 'monarchy' && c.inst.head.by === 'hereditary' ? 'H' : 'G';
}
/** A hatalom tényleges birtokosának neve (üres, ha az adat nem nevezi meg): a mérésekhez és a felületnek. */
export const rulerOf = (c: Country): string => (seatOf(c) === 'H' ? c.head ?? '' : c.leader || '');
const rulerPol = (c: Country, rc: Court): Pol | undefined => { const E = c.elite, id = rc.seat === 'H' ? E?.hos : E?.hog; return id ? E!.p[id] : undefined; };

// ---- külső nyomás: háború és szankciók (havonta egyszer, minden országra) ----
let extW: World | undefined, extD = -1; const extM = new Map<string, [number, number]>(), Z2: [number, number] = [0, 0];
function extOf(w: World, id: string): [number, number] {
  if (extW !== w || extD !== w.day) { extW = w; extD = w.day; extM.clear();
    for (const x of w.wars) for (const k of [x.a, x.b]) { const e = extM.get(k) ?? [0, 0]; e[0] = Math.max(e[0], x.intensity); extM.set(k, e); }
    for (const s of w.intl?.sanctions ?? []) if (!s.ended) { const e = extM.get(s.on) ?? [0, 0]; e[1] = Math.max(e[1], s.lvl / 3); extM.set(s.on, e); } }
  return extM.get(id) ?? Z2;
}

/**
 * A részvétel iránti társadalmi igény célértéke 0…1 (becslés): jövedelem (a nyersanyagjáradék leszámítva), képzettség, városiasodás, technológiai szint, nyitottság, munkaképes korúak aránya,
 * a szomszédok rendszere; a tapasztalat is alakítja: a tartós válság növeli, a megtorlás emléke és a jól teljesítő vezetés csökkenti. Mindkét irányba mozoghat.
 */
function socT(w: World, c: Country, rc: Court): number {
  const e = c.eco, d = c.demo, inc = clamp(dlog(Math.max(0.3, e.real / Math.max(0.01, d.pop)) / 1.5) / dlog(40), 0, 1.1), rent = clamp(-e.energy.importDep / 0.3, 0, 1), open = clamp((e.expo + e.impo) / 1.2, 0, 1);
  let nb = 0, n = 0; for (const id of neighbours(c.id)) { const q = w.countries[id]?.pol; if (q) { nb += q.regime <= 1 ? 1 : q.regime === 2 ? 0.5 : 0; n++; } }
  return clamp(0.06 + 0.26 * inc * (1 - 0.6 * rent) + 0.2 * e.human + 0.16 * d.urban + 0.12 * e.tech + 0.08 * open + 0.06 * clamp((d.w - 0.55) / 0.15, 0, 1) + 0.1 * (n ? nb / n : 0.3) - 0.12 * rent
    + 0.12 * (rc.kx - 0.3) - 0.14 * rc.rep - 0.06 * clamp((c.satisfaction - 55) / 25, 0, 1), 0.03, 0.97);
}

interface Env { K: number; perf: number; war: number; sanc: number; ext: number; T: number; real: boolean; a?: Pol; R: number; rent: number }
function envOf(w: World, c: Country, rc: Court, K: number): Env {
  const x = c.pol!.i, [war, sanc] = extOf(w, c.id), a = rulerPol(c, rc);
  const perf = clamp(0.5 + 0.6 * (c.satisfaction - 46) / 50 - 0.3 * (K - rc.kx) - 0.1 * K + 1.5 * clamp(c.eco.growth - 0.02, -0.06, 0.06), 0, 1);
  return { K, perf, war, sanc, ext: clamp(0.6 * war + 0.35 * sanc, 0, 1), T: (w.day - rc.since) / 365, real: !a || !!a.q, a, R: (x[I.courts] + x[I.parl] + x[I.checks]) / 3, rent: clamp(-c.eco.energy.importDep / 0.3, 0, 1) };
}

// ---- tömbök ----
const mil = (c: Country): number => { const m = ROW.get(c.id)?.mil as (number | null)[] | undefined; return m && m[0] != null && typeof m[1] === 'number' && m[1] < 40 ? m[1] : 2; };
/** a tömbök kiinduló súlya: a rendszer jellege, a katonai kiadások és az ország szerkezete szerint */
function baseSet(c: Country, sig: string): [string, number][] {
  const set = SETS[sig].map((x) => [...x] as [string, number]), has = (k: string): boolean => set.some((x) => x[0] === k);
  if (sig === 'mon' && mil(c) >= 4) set.push(['army', 0.12]);
  if ((sig === 'pers' || sig === 'party') && (c.inst.federal || c.demo.urban < 0.45) && !has('reg')) set.push(['reg', 0.12]);
  if (sig === 'hyb' && mil(c) >= 3.5) set.push(['army', 0.1]);
  return set;
}
/** a tömb súlyának célértéke az állapotból (a normálás előtt) */
function wantW(c: Country, rc: Court, k: string, base: number, e: Env): number {
  const P = c.pol!, x = P.i;
  if (k === 'sec') return base + 0.1 * rc.rep + 0.08 * P.mob + 0.06 * clamp(0.4 - x[I.rights], 0, 0.4);
  if (k === 'army') return base + 0.2 * e.war + 0.1 * clamp(0.5 - c.stability, 0, 0.5) + 0.015 * clamp(mil(c) - 2, -1.5, 4);
  if (k === 'party') { let s = 0, t = 0; for (const p of c.parties) { t += p.seats; if (p.inGov) s += p.seats; } return base + 0.1 * ((t ? s / t : 0.6) - 0.6) + 0.1 * (x[I.parl] - 0.3); }
  if (k === 'tech') return base + 0.22 * (rc.soc - 0.45) + 0.05 * (x[I.auton] - 0.3);
  return base - 0.14 * (rc.soc - 0.45);
}
function newHead(w: World, c: Country, b: Bloc, r: Rng, soc: number, keep = 0.7): void {
  b.head = figure(w, c, r, 'B', 'B').id; b.st = r4(c01(keep * b.st + (1 - keep) * (ST0[b.k] + 0.25 * (soc - 0.45) + r.n(0, 0.1)))); b.m = r4(r.n(0, 0.06));
}
function mkBloc(w: World, c: Country, k: string, wt: number, r: Rng, soc: number): Bloc {
  const b: Bloc = { k, w: wt, loy: 0.6, st: ST0[k], head: '', m: 0, fear: 0, res: 0 }; newHead(w, c, b, r, soc, 0); return b;
}
const norm = (bs: Bloc[]): void => { let s = 0; for (const b of bs) { b.w = Math.max(0.05, b.w); s += b.w; } for (const b of bs) b.w = r4(b.w / s); };
/** a tömb hűségének célértéke: teljesítmény, irányvonal, félelem és sérelem, a tömb vezetőjének jelleme, mozgósítás, külső nyomás, járadék és kegyosztás */
function wantLoy(c: Country, rc: Court, b: Bloc, e: Env): number {
  const P = c.pol!, h = c.elite?.p[b.head], t = h?.t;
  return 0.62 + 0.3 * (e.perf - 0.5) - 0.45 * (Math.abs(b.st - rc.course) - 0.2) + b.m + 0.35 * b.fear - 0.5 * b.res * clamp(1.2 - 1.4 * rc.g, 0.15, 1)
    + (t ? 0.14 * (t[1] - 0.5) - 0.1 * (t[0] - 0.5) : 0) - (e.T < 3 ? 0.07 * (1 - e.T / 3) : 0) - 0.3 * P.mob * (b.st - 0.4)
    + (b.k === 'tech' ? -0.15 * e.sanc : b.k === 'sec' || b.k === 'army' ? 0.06 * e.ext : 0) + 0.08 * (P.i[I.corr] - 0.5) * (b.k === 'tech' ? -0.6 : 1) + 0.1 * e.rent
    + (rc.sig === 'mon' && (b.k === 'sec' || b.k === 'army' || b.k === 'dyn') ? 0.07 : 0) // kormányzó monarchiában a fegyveres testületek és a kulcstisztségek az uralkodóház köréhez kötődnek
    + 0.06 * (rc.per - 0.5) + (rc.ref ? -0.24 * clamp(0.5 - b.st, 0, 0.5) : 0) + (rc.hard ? -0.16 * clamp(b.st - 0.5, 0, 0.5) : 0);
}
/** a szorítás célértéke és összetevői */
function wantGrip(c: Country, rc: Court, e: Env): number {
  let L = 0; for (const b of rc.b) L += b.w * b.loy;
  const ten = e.T < 2 ? -0.07 * (1 - e.T / 2) : e.T <= 20 ? 0.04 * Math.min(1, (e.T - 2) / 6) : Math.max(-0.08, 0.04 - 0.004 * (e.T - 20));
  const gd = [0.8 * (L - 0.6), 0.22 * (e.perf - 0.5), 0.18 * (c.stability - 0.55), -0.16 * e.ext, -0.3 * c.pol!.mob, ten]; rc.gd = gd.map(r4);
  return clamp(0.46 + gd[0] + gd[1] + gd[2] + gd[3] + gd[4] + gd[5], 0.02, 0.98);
}
/** A tömbszerkezet felépítése vagy átalakítása (a rendszer jellege megváltozott): a megmaradó tömbök vezetői maradnak, a megszűnők vezetői kikerülnek a hatalmi körből. */
function restructure(w: World, c: Country, rc: Court, sig: string, r: Rng): void {
  const set = baseSet(c, sig), old = rc.b, E = c.elite;
  rc.b = set.map(([k, w0]) => { const b = old.find((q) => q.k === k); if (b) { b.w = 0.5 * b.w + 0.5 * w0; return b; } return mkBloc(w, c, k, w0 * (1 + 0.25 * r.range(-1, 1)), r, rc.soc); });
  for (const b of old) if (!rc.b.includes(b)) { const a = E?.p[b.head]; if (a && a.role === 'B') dismiss(w, c, a, [`a rendszer jellege megváltozott (${sigName(c.pol!, sig)}): ${bn(b)} kiszorult a hatalmi körből`], true); }
  norm(rc.b); rc.sig = sig; if (rc.cr) delete rc.cr;
}
/** A hatalmi kör kiinduló állapota: az ország szerkezetéből, mutatóiból és a világ magjából (országonként külön véletlenfolyam, ezért nem függ attól, mikor jön létre). Modellbecslés. */
function seedCourt(w: World, c: Country, K: number): Court {
  const P = c.pol!, r = new Rng(`${w.seed}/court0/${c.id}`), x = P.i, sig = sigOf(c), seat = seatOf(c);
  const rc: Court = (P.rc = { b: [], seat, since: w.day, g: 0.5, gd: [], per: 0.4, course: 0.4, soc: 0.4, rep: 0, kx: K, stale: 0, pm: 0, sig, s: {}, d: w.day });
  rc.soc = r4(clamp(socT(w, c, rc) + 0.04 * r.range(-1, 1), 0.03, 0.97));
  const a = rulerPol(c, rc); if (a) { rc.r = a.id; rc.since = a.q ? Math.min(a.since, w.day) : Math.min(a.since, c.govSince, w.day); } else rc.since = Math.min(c.govSince, w.day);
  const T = (w.day - rc.since) / 365, R = (x[I.courts] + x[I.parl] + x[I.checks]) / 3;
  // személyhez kötöttség: a rendszer jellege, a hivatali idő és az intézményi korlátok gyengesége szerint (a monarchiában és az állampárti rendszerben van elfogadott utódlási rend)
  rc.per = r4(clamp((sig === 'pers' ? 0.5 : sig === 'junta' ? 0.45 : sig === 'hyb' ? 0.28 : sig === 'mon' ? 0.38 : 0.3) + Math.min(0.35, (sig === 'pers' ? 0.015 : sig === 'hyb' ? 0.012 : 0.02) * T) + (P.regime === 5 ? 0.15 : 0) - 0.6 * (R - 0.15) + 0.06 * r.range(-1, 1), 0.08, 0.95));
  rc.b = baseSet(c, sig).map(([k, w0]) => mkBloc(w, c, k, w0 * (1 + 0.25 * r.range(-1, 1)), r, rc.soc)); norm(rc.b);
  const e = envOf(w, c, rc, K); for (const b of rc.b) b.w = wantW(c, rc, b.k, b.w, e); norm(rc.b);
  let ws = 0; for (const b of rc.b) ws += b.w * b.st;
  rc.course = r4(c01(ws - 0.18 * e.ext + 0.1 * (rc.soc - 0.5) + 0.06 * r.range(-1, 1)));
  for (const b of rc.b) { b.m = r4(r.n(0, 0.07)); b.loy = r4(clamp(wantLoy(c, rc, b, e) + r.n(0, 0.04), 0.05, 0.95)); }
  rc.g = r4(wantGrip(c, rc, e)); for (const b of rc.b) b.loy = r4(clamp(wantLoy(c, rc, b, e) + r.n(0, 0.03), 0.05, 0.95)); rc.g = r4(wantGrip(c, rc, e));
  return rc;
}

// ---- segédek az eseményekhez ----
/** a kormányoldal pártjainak (állampárti rendszerben az állampártnak) demokratikus és jogállami elkötelezettsége az irányvonallal együtt mozdul: enélkül a mutatók visszarendeződnének */
function tiltParty(c: Country, d: number): void {
  const P = c.pol!, E = c.elite; let ps = c.parties.filter((p) => p.inGov && p.ideo && !isResidual(p));
  if (P.junta) return; if (!elected(c)) { if (c.inst.system !== 'oneparty') return; const rp = [...c.parties].filter((p) => p.ideo).sort((a, b) => b.seats - a.seats)[0]; ps = rp ? [rp] : []; }
  for (const p of ps) { addI(p.ideo!, 'course', D.dem, d); addI(p.ideo!, 'course', D.law, 0.6 * d); const L = p.leader ? E?.p[p.leader] : undefined; if (L?.cm) { L.cm[0] = r4(c01(L.cm[0] + d)); L.cm[1] = r4(c01(L.cm[1] + 0.6 * d)); } }
}
const refW = (rc: Court): number => { let s = 0; for (const b of rc.b) s += b.w * clamp((b.st - 0.35) / 0.35, 0, 1); return s; };
const hardOf = (rc: Court): { w: number; loy: number } => { let s = 0, l = 0; for (const b of rc.b) if (b.st < 0.4) { s += b.w; l += b.w * b.loy; } return { w: s, loy: s ? l / s : 0.6 }; };
const guard = (rc: Court): Bloc | undefined => rc.b.find((b) => b.k === 'sec') ?? rc.b.find((b) => b.k === 'army') ?? [...rc.b].sort((a, b) => a.st - b.st)[0];
/** miért gyenge (vagy erős) a szorítás: a legnagyobb súlyú összetevők szövegesen, számokkal */
function gripWhy(c: Country, rc: Court, e: Env, weak: boolean): string[] {
  const P = c.pol!, out: [number, string][] = [], gd = rc.gd, sg = weak ? -1 : 1; let L = 0; for (const b of rc.b) L += b.w * b.loy;
  out.push([sg * gd[0], `a hatalmi tömbök súlyozott hűsége ${p100(L)}/100`]); out.push([sg * gd[1], `${weak ? 'gyenge' : 'kedvező'} gazdasági teljesítmény és közhangulat (elégedettség ${Math.round(c.satisfaction)}/100, növekedés ${(c.eco.growth * 100).toFixed(1).replace('.', ',')}%)`]);
  out.push([sg * gd[2], `${weak ? 'megingott' : 'szilárd'} stabilitás (${p100(c.stability)}/100)`]); out.push([sg * gd[3], `külső nyomás: ${[e.war > 0 ? 'háború' : '', e.sanc > 0 ? 'szankciók' : ''].filter(Boolean).join(' és ')}`]);
  out.push([sg * gd[4], `tiltakozó mozgósítás (${p100(P.mob)}/100)`]); if (!e.a?.q) out.push([sg * gd[5], /* valós személy hivatali ideje nem szerepelhet okként */ e.T < 2 ? 'az új vezetés még nem szilárdította meg a helyzetét' : `${Math.round(e.T)} éve változatlan vezetés`]);
  return out.filter((q) => q[0] > 0.012).sort((a, b) => b[0] - a[0]).slice(0, 2).map((q) => q[1]);
}
const lean = (st: number): string => (st < 0.3 ? 'keményvonalas' : st < 0.45 ? 'rendpárti' : st < 0.58 ? 'középutas' : 'reformpárti');
const fic = (a: Pol): string => `${a.name} (kitalált szereplő)`;
/** A hatalom új birtokosa: a tisztség betöltése (elite.ts), a hivatali idő újraindul, a tömbök viszonya az új vezetéshez újrarendeződik. `from`: a tömb, amelynek az éléről érkezett. */
function enthrone(w: World, c: Country, rc: Court, r: Rng, a: Pol, why: string[], from?: Bloc): void {
  seatRuler(w, c, a, rc.seat, why); if (rc.seat === 'H') delete c.headActing; else delete c.leaderActing;
  rc.r = a.id; rc.since = w.day; c.govSince = w.day; c.govNo++; c.lever.mood = 0;
  if (from) { rc.rs = r4(c01(from.st + r.n(0, 0.08))); if (from.head === a.id) { const st = from.st; newHead(w, c, from, r, rc.soc, 0.85); from.st = r4(c01(0.8 * st + 0.2 * from.st)); } } else delete rc.rs;
  for (const b of rc.b) { b.m = r4(r.n(b === from ? 0.18 : 0, 0.07)); b.fear = r4(b.fear * 0.5); b.res = r4(b.res * 0.6); }
}
/** az a tömb, amelyből a hatalom birtokosa kikerülhet: monarchiában az uralkodóház, vallási vezetésű rendszerben (ha az államfő kormányoz) a vallási vezetés; másutt bármelyik */
const coreOf = (rc: Court): Bloc | undefined => (rc.sig === 'mon' ? rc.b.find((b) => b.k === 'dyn') : rc.sig === 'theo' && rc.seat === 'H' ? rc.b.find((b) => b.k === 'clergy') : undefined);
const validHead = (c: Country, b: Bloc): Pol | undefined => { const a = c.elite?.p[b.head]; return a && !a.q && a.role === 'B' && a.t ? a : undefined; };
const interim = 'ideiglenesen eljáró vezető (szimuláció)';

/** Az irányváltás következménye a mutatókra vezetőváltáskor: enyhülés (d > 0) vagy szigorítás (d < 0); a mérték az irányvonal elmozdulásával arányos. */
function shift(c: Country, d: number): 'thaw' | 'purge' | 'succ' {
  const P = c.pol!; if (d > 0.08) { const s = clamp(d / 0.15, 0.5, 1.5); for (const [k, v] of [[I.press, 0.08], [I.rights, 0.08], [I.civil, 0.08], [I.opp, 0.05]] as [number, number][]) add(P, 'thaw', k, v * s); tiltParty(c, 0.1 * s); return 'thaw'; }
  if (d < -0.08) { const s = clamp(-d / 0.15, 0.5, 1.5); for (const [k, v] of [[I.press, -0.04], [I.rights, -0.05], [I.civil, -0.05], [I.opp, -0.04], [I.auton, -0.03]] as [number, number][]) add(P, 'purge', k, v * s); tiltParty(c, -0.03 * s); return 'purge'; }
  return 'succ';
}

/** Katonai hatalomátvétel: az intézményi következmények (regime.ts: onCoup), a vezetés élére a hadsereg köréből kikerülő kitalált szereplő áll. A világmodell (összeomlott stabilitás) és a hatalmi kör is kiválthatja. */
export function militaryCoup(w: World, c: Country, r: Rng, why?: string[], tag?: string): void {
  const P = c.pol; if (!P) return; const rc = P.rc, army = rc?.b.find((b) => b.k === 'army');
  const cause = why ?? [`összeomlott stabilitás (${p100(c.stability)}/100)`, `tartós elégedetlenség (${Math.round(c.satisfaction)}/100)`, ...(army ? [`a hadsereg hűsége a vezetéshez ${p100(army.loy)}/100 (súlya ${p100(army.w)}%)`] : [])];
  onCoup(w, c, cause);
  c.lever.coup = w.day; c.govSince = w.day; c.govNo++; c.lever.mood = 0; c.stability = clamp(c.stability - 0.04, 0.03, 1); c.satisfaction = clamp(c.satisfaction + 8, 5, 90); addShock(w, 'confidence', -0.1, 9, c.id);
  const ah = army ? validHead(c, army) : undefined, a = ah ?? figure(w, c, r, 'G', 'U'); act(c, { k: 'coup', a });
  if (c.head && c.head !== c.leader && c.inst.head.by !== 'hereditary') unseatHead(w, c);
  seatRuler(w, c, a, 'G', cause); delete c.leaderActing;
  if (rc) { rc.seat = 'G'; rc.r = a.id; rc.since = w.day; delete rc.cr; delete rc.ref; delete rc.hard; delete rc.fh; rc.stale = 0; rc.per = 0.45; rc.rs = army?.st ?? ST0.army; rc.course = r4(c01(0.4 * rc.course + 0.6 * rc.rs)); rc.g = 0.5;
    if (army && ah) newHead(w, c, army, r, rc.soc, 0.85); restructure(w, c, rc, 'junta', r); for (const b of rc.b) { b.m = r4(r.n(b.k === 'army' ? 0.18 : -0.03, 0.07)); b.loy = r4(clamp(b.k === 'army' ? 0.82 : b.loy - 0.05, 0.05, 0.95)); } bump(rc, 'coup'); bump(rc, tag ?? (why ? 'coup:court' : 'coup:stab')); bump(rc, 'x:coup'); }
}
/**
 * A hatalom erőszakos átvételének havi esélye (minden ország; igaz, ha bekövetkezett). Zárt és versengő autoriter rendszerben az összeomlott stabilitás nyomán: a következményeket, az okokat és az új vezetőt a hatalmi kör
 * modellje adja; demokráciában és hibrid rendszerben a polgári kormányzás összeomlása a saját esélye szerint (regime.ts: fragile). `r`: az első ág véletlenfolyama (a többi országban a világé, a játszottban a sajátja).
 */
export function breakdown(w: World, c: Country, r: Rng = rngOf(w, isView(c) ? ownStream('turn') : 'world')): boolean {
  if (c.stability < 0.22 && (c.pol?.regime ?? 4) >= 3 && r.f() < 0.012 * (0.4 - c.stability) * 5 * coupFactor(c) * armyFactor(c)) { militaryCoup(w, c, r); return true; }
  const f = fragile(w, c); if (f.h <= 0) return false; const rf = rngOf(w, streamOf(c, 'fragile'));
  if (rf.f() >= Math.min(FRAGILE_MAX, f.h * armyFactor(c))) return false;
  militaryCoup(w, c, rf, f.why, 'coup:frag'); return true;
}
/** a világmodell puccsesélyének szorzója a hadsereg hűségéből (ha van hatalmi kör): a hű hadsereg ritkábban, a hűtlen gyakrabban lép közbe */
export const armyFactor = (c: Country): number => { const b = c.pol?.rc?.b.find((q) => q.k === 'army') ?? c.pol?.rc?.b.find((q) => q.k === 'sec'); return b ? clamp(1.7 - 1.3 * b.loy, 0.5, 1.5) : 1; };

/** A megnyitás (regime.ts: openUp) következménye a hatalmi körre: a tüntetések által megbuktatott vezetés távozik, a tárgyalásos megnyitás után a régi vezetés az alapító választásig hivatalban marad. */
export function courtAfterOpen(w: World, c: Country, r: Rng, kind: string, why: string[]): void {
  const P = c.pol!, rc = P.rc; foundLeaders(w, c); if (!rc || !c.elite) return; delete rc.cr; delete rc.ref; delete rc.hard; delete rc.c0; delete rc.off; delete rc.hot; rc.stale = 0; bump(rc, kind);
  const was = rc.seat, a = rulerPol(c, rc);
  if (kind === 'revolt') { // a megbuktatott vezetés távozik: az államfői tisztség megüresedik (a monarchia megszűnésekor is), a kormány élére ideiglenes vezető kerül
    if (was === 'H') { if (c.head && (c.inst.head.by !== 'hereditary' || P.form !== 'monarchy')) unseatHead(w, c); }
    else if (a || c.leader) { seatRuler(w, c, figure(w, c, r, 'G', 'U'), 'G', why); c.leaderActing = interim; c.govSince = w.day; c.govNo++; }
    bump(rc, 'x:revolt'); delete rc.r; delete rc.rs; rc.since = w.day; rc.per = 0.25;
  } else if (was === 'H' && c.head && c.head !== c.leader && c.inst.head.by !== 'hereditary') rc.fh = 1;
  const prev = rc.r; rc.seat = seatOf(c); const n = rulerPol(c, rc); if (n) { rc.r = n.id; if (kind === 'revolt') rc.since = w.day; else if (n.id !== prev) rc.since = n.q ? Math.min(n.since, w.day) : w.day; } else delete rc.r;
  if (!n || n.q || n.id !== prev) delete rc.rs; // valós vagy meg nem nevezett vezetőhöz a modell nem rendel saját irányt
  rc.course = r4(c01(Math.max(rc.course, kind === 'pressed' ? 0.5 : 0.6)));
}
/**
 * Választás után (regime.ts: afterElection). Ahol a hatalom birtokosa az államfő, és a választás kormányváltást hozott (ellenzéki győzelem az egyenlőtlen feltételek ellenére, vagy az alapító választás),
 * ott az államfői tisztség is a győztes oldalhoz kerül: enélkül az elnök személye soha nem változna (országmodul nélkül). Elnöki rendszerben ez a hatalmi kör nélküli (demokratikus) országra is áll:
 * ott a választás magáról az elnökről dönt. Örökletes államfőnél nincs változás.
 */
export function courtElection(w: World, c: Country, o: { change: boolean; founding: boolean }): void {
  const P = c.pol!, rc = P.rc; if (!c.elite) return; const fh = !!rc?.fh, pres = c.inst.system === 'presidential' && !P.unel; if (rc && o.founding) delete rc.fh;
  if (!o.change || c.inst.rules || !c.head || c.head === c.leader || c.inst.head.by === 'hereditary' || !(rc?.seat === 'H' || pres || (o.founding && fh))) return;
  const lead = c.parties.filter((p) => p.inGov).sort((a, b) => b.seats - a.seats)[0]; if (!lead) return;
  const why = [`a választáson ${lead.short} győzött: az államfői tisztség is a győztes oldalhoz került`, o.founding ? 'az alapító választás lezárta a megnyitás előtti vezetés megbízatását' : `kormányváltás${P.regime >= 2 ? ' az egyenlőtlen feltételek ellenére' : ''} (elégedettség: ${Math.round(c.satisfaction)}/100)`];
  if (isView(c)) { const a = figure(w, c, rngOf(w, streamOf(c, 'elite')), 'H'); a.party = lead.id; seatRuler(w, c, a, 'H', why); } // a játszott országban az új államfő tettként kerül a teljes modellbe
  else c.head = headOf(w, c, lead.id, false, why, c.headUntil != null && c.headUntil - w.day < 270 ? EXPIRED : LEFT);
  delete c.headQ; delete c.headActing; delete c.headDoubt;
  freshTerm(w, c, lead.id);
  if (rc?.seat === 'H') { rc.r = c.elite.hos; rc.since = w.day; delete rc.rs; rc.per = r4(clamp(0.5 * rc.per, 0.12, 0.5)); bump(rc, 'x:elect'); for (const b of rc.b) { b.fear = 0; b.res = r4(b.res * 0.5); } }
}
// <<< rendes út
/**
 * Választás ott, ahol a kormányt nem a parlament adja (uralkodói kormányzás): a választás a kamara összetételét változtatja meg, a kormányt nem. A kormányoldal pártjai ugyanazok maradnak,
 * mint a választás előtt; az ellenzéki többség nyomást jelent (reformkövetelés, kormányátalakítás). Igaz értéknél a hívó nem cserél kormányt.
 */
export function palaceGov(w: World, c: Country, wasGov: string[]): boolean {
  const P = c.pol; if (!P?.unel || (P.tr && !P.tr.low) || (isNation(w, c.id) && !isView(c))) return false;
  let opp = 0, tot = 0; for (const p of c.parties) { p.inGov = wasGov.includes(p.id); tot += p.seats; if (!p.inGov) opp += p.seats; }
  const share = tot ? opp / tot : 0, rc = P.rc; if (rc) rc.ch = r4(share);
  if (share > 0.5 && rc) bump(rc, 'chamber');
  if (share > 0.5) logEv(w, c, { k: 'chamber', t: `Ellenzéki többség a parlamentben ${inCountry(NM(c.id))}: a kormányt továbbra sem a parlament adja`, why: [`a kormányoldalhoz nem tartozó pártok a helyek ${p100(share)}%-át szerezték meg`, `elégedettség: ${Math.round(c.satisfaction)}/100`], fx: ['a végrehajtó hatalom nem a választáson dől el: a kormány marad', 'erősödik az alkotmányreform követelése', 'a vezetés kormányátalakítással enyhítheti a nyomást'] }, 0.5, 0);
  return true;
}

// ---- a havi lépés ----
// >>> rendes út
/**
 * A hatalmi kör havi lépése egy országban (regime.ts: turning hívja, a játszott országon kívül). Igaz értékkel tér vissza, ha ebben a hónapban nagy fordulat történt (akkor más fordulópont már nem következik).
 * Sorrend: társadalmi változás → a tömbök súlya és hűsége → a vezetés szorítása → folyamatok (utódlási válság, katonai vezetés, tiltakozás és a válasz rá, palotaforradalom, reformfolyamat és visszafordítása,
 * tisztogatás, hatalomkoncentráció, vezetőváltás, átállás az ellenzékhez, kormányátalakítás).
 */
export function stepCourt(w: World, c: Country, g: Gov, K: number): boolean {
  const P = c.pol!, E = c.elite; if (!E) return false;
  const live = P.regime >= 2 || !!P.junta || !!P.unel || !elected(c); let rc = P.rc;
  if (!rc) { if (!live) return false; rc = seedCourt(w, c, K); }
  const r = rngOf(w, streamOf(c, 'court')), x = P.i, name = NM(c.id), sat = Math.round(c.satisfaction);
  rc.d = w.day; rc.kx = r4(rc.kx + 0.03 * (K - rc.kx)); rc.rep = r4(rc.rep * 0.975); rc.pm = r4(rc.pm * 0.985);
  rc.soc = r4(clamp(rc.soc + 0.012 * (socT(w, c, rc) - rc.soc), 0.02, 0.98));
  if (!live) { if (rc.cr || rc.ref || rc.hard || rc.own) { delete rc.cr; delete rc.ref; delete rc.hard; delete rc.own; } delete rc.hot; rc.stale = 0; rc.seat = seatOf(c); const a = rulerPol(c, rc); if (a?.id !== rc.r) { rc.since = w.day; if (a) rc.r = a.id; else delete rc.r; } if (!a || a.q || rc.rs !== undefined) delete rc.rs; return false; }
  // 1. szerkezet és személyek
  const sig = sigOf(c); if (sig !== rc.sig) restructure(w, c, rc, sig, r);
  for (const b of rc.b) if (!validHead(c, b)) newHead(w, c, b, r, rc.soc);
  { const seat = seatOf(c), id = seat === 'H' ? E.hos : E.hog; // a tisztség birtokosa a hatalmi körön kívül is változhat (választás, a kormánypárt elnökváltása): a modell átveszi
    if (seat !== rc.seat || id !== rc.r) { const a = id ? E.p[id] : undefined, was = rc.r; rc.seat = seat; if (a) rc.r = a.id; else delete rc.r;
      if (was && a && !rc.cr) { rc.since = a.q ? Math.min(a.since, w.day) : w.day; delete rc.rs; rc.per = r4(clamp(0.6 * rc.per, 0.12, 0.9)); bump(rc, w.day - c.lastElection < 70 ? 'x:elect' : 'x:other'); for (const b of rc.b) { b.m = r4(r.n(0, 0.07)); b.fear = r4(b.fear * 0.5); } }
      else if (a && !was) rc.since = a.q ? Math.min(a.since, w.day) : Math.min(rc.since, w.day); }
    if (rc.rs !== undefined) { const a = rulerPol(c, rc); if (!a || a.q) delete rc.rs; } } // valós vagy meg nem nevezett vezetőhöz a modell nem rendel saját irányt
  if (P.regime >= 3 || P.junta || P.unel || !elected(c) || (rc.seat === 'H' && !c.inst.rules)) rc.own = 1; else delete rc.own;
  // 2. tömbök és szorítás
  const e = envOf(w, c, rc, K), set = baseSet(c, rc.sig); let ws = 0, tw = 0; const want: number[] = [];
  for (const b of rc.b) { const t = Math.max(0.05, wantW(c, rc, b.k, set.find((q) => q[0] === b.k)?.[1] ?? b.w, e)); want.push(t); tw += t; }
  rc.b.forEach((b, i) => { b.w += 0.02 * (want[i] / tw - b.w); }); norm(rc.b);
  for (const b of rc.b) { b.m = r4(0.97 * b.m + r.n(0, 0.02)); b.fear = r4(b.fear * 0.93); b.res = r4(b.res * 0.985);
    b.st = r4(c01(b.st + 0.004 * (ST0[b.k] + 0.25 * (rc.soc - 0.45) + 0.1 * (K - 0.3) - b.st) + r.n(0, 0.004)));
    b.loy = r4(clamp(b.loy + 0.09 * (wantLoy(c, rc, b, e) - b.loy) + r.n(0, 0.012), 0.03, 0.97)); ws += b.w * b.st; }
  rc.g = r4(clamp(rc.g + 0.15 * (wantGrip(c, rc, e) - rc.g) + r.n(0, 0.012), 0.02, 0.98));
  rc.course = r4(c01(rc.course + 0.012 * (ws - 0.18 * e.ext + 0.1 * (rc.soc - 0.5) + (rc.rs !== undefined ? 0.5 * (rc.rs - ws) : 0) - rc.course) + r.n(0, 0.012)));
  rc.per = r4(clamp(rc.per + 0.0012 * (rc.g - 0.5) + (e.T > 10 ? 0.0005 : 0), 0.05, 0.97));
  if (P.tr) { delete rc.hot; return false; } // folyamatban lévő átmenet (megnyitás, rendkívüli jogrend): a sorsa a választáson dől el
  const full = P.regime >= 3 || !!P.junta || !!P.unel || !elected(c), semi = full || P.regime === 2, G = guard(rc), gL = G?.loy ?? 0.5, rw = refW(rc), yrs = Math.max(1, Math.round(e.T));
  if (full && P.mob > LASTING.mob) rc.hot = (rc.hot ?? 0) + 1; else delete rc.hot; // hány hónapja nagy megszakítás nélkül a mozgósítás ebben a rendszerben
  const lasting = clamp(((rc.hot ?? 0) - LASTING.from) / LASTING.span, 0, 1);
  // 2b. az irányvonal lassú, esemény nélküli hatása: ahogy a hatalmi kör iránya a kiinduló helyzethez képest enyhül vagy keményedik, úgy tágul vagy szűkül a nyilvánosság és a szervezkedés tere.
  //     Korlátos és visszafordítható: az eltolás az irányvonal elmozdulásával arányos (legfeljebb néhány pont), és visszaáll, ha az irányvonal visszatér.
  if (full && !P.junta) { rc.c0 ??= rc.course; const d = 0.03 * (0.3 * (rc.course - rc.c0) - (rc.off ?? 0));
    if (Math.abs(d) > 2e-5) { for (const [k, v] of [[I.press, 1], [I.rights, 1], [I.civil, 1], [I.opp, 1], [I.auton, 0.5], [I.courts, 0.5]] as [number, number][]) add(P, 'course', k, d * v); tiltParty(c, 0.5 * d); rc.off = r4((rc.off ?? 0) + d); } }
  // 3. utódlási válság
  if (rc.cr) return crisisStep(w, c, rc, r, e);
  if (full) {
    // 4. felfüggesztett alkotmányos rend (hatalomátvétel, megsemmisített választás vagy dokumentált törés után): a választások visszatérhetnek, vagy a vezetés tartósan berendezkedik
    //    A visszatérés esélye a törés után fél évvel a legnagyobb, és az évekkel fogy (a rend emléke és a kifelé tett ígéretek súlya halványul); a szervezett ellenzék jogai, a mozgósítás, az
    //    elégedetlenség és a vezetés gyenge szorítása növeli, a világirányzat is hat rá.
    const sus = P.regime >= 4 || P.junta ? susOf(P) : undefined, mil = !!P.junta;
    if (sus) { const jy = (w.day - sus.d) / 365, rs = rngOf(w, streamOf(c, 'resume')), u = rs.f(), yr = Math.round(jy);
      if (u < resumeHazard(w, c, rc)) {
        openUp(w, c, rs, 'restore', [mil ? `${jy < 1 ? `${Math.round(12 * jy)} hónap` : `${yr} év`} katonai vezetés után` : susWhy(P, sus, jy), ...(P.pre ? [`a törés előtti rend a mérce: a választások tisztasága akkor ${p100(P.pre[I.elect])}/100 volt`] : []),
          `az ellenzéki szervezkedés jogai ${p100(x[I.opp])}/100`, P.mob > 0.3 ? `erősödő tiltakozások (mozgósítás ${p100(P.mob)}/100)` : c.satisfaction < 45 ? `elégedetlenség (${sat}/100)` : `a részvétel iránti társadalmi igény (becslés) ${p100(rc.soc)}/100`, `a vezetés szorítása ${p100(rc.g)}/100`, ...trendWhy(w)]); return true; }
      // valós személyhez a program nem köt új berendezkedést: amíg a hatalom birtokosa a kezdőnapról ismert valós személy, ez a kimenet nem jön szóba
      if (jy > 2.5 && !e.a?.q && rc.g > 0.45 && P.mob < 0.25 && rs.f() < 0.012 * clamp((rc.g - 0.4) / 0.25, 0, 1.2) * (1.2 - rc.soc)) { const el0 = x[I.elect]; if (P.pre) lift(P, 'entrench', I.elect, 0.25 * P.pre[I.elect]); // irányított választásokat tartanak: a választási mutató a hatalomátvétel előtti szint negyedére áll vissza
        delete P.junta; delete P.sus; delete P.pre; rc.per = r4(Math.max(rc.per, 0.55)); bump(rc, 'entrench'); act(c, { k: 'entrench' });
        logEv(w, c, { k: 'entrench', t: mil ? `A katonai vezetés tartósan berendezkedik ${inCountry(name)}` : `${sus.k === 'annul' ? 'A megsemmisített választás utáni' : 'A választás nélküli'} kormányzás állandósul ${inCountry(name)}`, why: [mil ? `${yr} év katonai vezetés` : susWhy(P, sus, jy), `a vezetés szorítása erős (${p100(rc.g)}/100)`, `gyenge tiltakozás (mozgósítás ${p100(P.mob)}/100)`], fx: [mil ? 'a polgári kormányzás visszaállítása lekerül a napirendről' : 'a korábbi alkotmányos rend visszaállítása lekerül a napirendről', ...(mil ? ['a hatalomátvétel vezetője polgári tisztségben kormányoz tovább'] : []), x[I.elect] > el0 + 0.005 ? `erősen korlátozott választásokat ismét tartanak: a választások tisztasága ${p100(el0)}/100-ról ${p100(x[I.elect])}/100-ra emelkedik` : `a választások nem döntenek a hatalomról (a választások tisztasága ${p100(x[I.elect])}/100)`] }, 0.55, -0.3); return true; } }
    // 5. legitimációs válság: megingott vezetés megnyitja a versenyt (tárgyalásos úton, ha a reformpárti tömbök erősek; a tüntetések nyomására, ha a mozgósítás nagy)
    // ahol a kinevezett kormány mellett választott kamara működik, a tiltakozás követelése jellemzően a parlamentnek felelős kormány: van intézményes út a megegyezéshez, a rendszer megdöntése ritkább
    // hasonlóan ott, ahol a végrehajtó hatalomról – egyenlőtlen feltételek mellett is – valódi választás dönt (versengő rendszer): a tiltakozás többnyire a következő választásba
    // csatornázódik (a kormányoldal támogatottsága a mozgósítással együtt fogy, az ellenzék áttörhet), az utcán megbuktatott kormány ritkább. Ugyanez áll a választáson kívüli
    // megnyitásra és megegyezésre: a szorzó (POLL) a tüntetésekkel kikényszerített váltásra, a legitimációs válságra és a patthelyzetből született megegyezésre egyaránt érvényes.
    // (Korábban csak az elsőre vonatkozott. A dokumentált adatokban a versengő autoriter rendszerek választási hatalomváltás nélkül három év alatt 8%-ban léptek feljebb, a
    // szimulációban 21%-ban; a választási hatalomváltás gyakorisága és a következménye közben megfelelt a dokumentáltnak.)
    const poll = !P.unel && !P.junta && elected(c) && P.regime <= 3, street = poll ? POLL : 1;
    const chan = !!P.unel && elected(c), leg = clamp((36 - c.satisfaction) / 20, 0, 1) * clamp((0.5 - c.stability) / 0.3, 0, 1);
    if (!P.junta && leg > 0.15 && since(P, 'crack', w.day) > 700 && since(P, 'founding', w.day) > 1500 && since(P, 'breakthrough', w.day) > 1500 && r.f() < 0.02 * street * leg * (0.4 + P.mob + 0.5 * x[I.civil]) * clamp(1.4 - 1.4 * rc.g, 0.3, 1.2)) {
      const kind = P.mob > 0.5 && lasting > 0 && !((chan || poll) && r.f() < 0.65) ? 'revolt' : rw > 0.4 || chan ? 'pact' : 'opening';
      openUp(w, c, r, kind, [`legitimációs válság: elégedettség ${sat}/100, stabilitás ${p100(c.stability)}/100`, `a vezetés szorítása ${p100(rc.g)}/100`, ...(P.mob > 0.3 ? [`tömeges tiltakozás (mozgósítás ${p100(P.mob)}/100)`] : kind === 'pact' ? [`a reformpárti tömbök együttes súlya ${p100(rw)}%`] : [])]); return true; }
    // 5b. választás nyomás alatt: ahol az ellenzék szervezkedhet, de nincs valódi választás, a vezetés korlátozott versenyt engedhet (a feltételek egyenlőtlenek, a vezetés hivatalban marad).
    //     Az esélyt az ellenzéki jogok, a válság, a mozgósítás, a részvétel iránti igény és a gyenge szorítás adja; megtorlás utáni évben és szervezett ellenzék nélkül nincs ilyen.
    if (P.regime >= 4 && !sus) { const rp = rngOf(w, streamOf(c, 'pressed')); if (rp.f() < pressedHazard(w, c, rc, K)) {
      openUp(w, c, rp, 'pressed', [`szervezett ellenzék valódi választás nélkül (ellenzéki jogok ${p100(x[I.opp])}/100, választások tisztasága ${p100(x[I.elect])}/100)`, `a vezetés szorítása ${p100(rc.g)}/100`,
        P.mob > 0.2 ? `tiltakozó mozgósítás ${p100(P.mob)}/100` : K > 0.25 ? `válságmutató ${p100(K)}/100 (elégedettség ${sat}/100)` : `a részvétel iránti társadalmi igény (becslés) ${p100(rc.soc)}/100`, ...trendWhy(w)]); return true; } }
    // 6. tiltakozás: kirobbanás, majd a vezetés válasza (megtorlás, engedmény), a rendszer bukása vagy megegyezés
    if (P.mob > 0.3) {
      const pCr = since(P, 'crack', w.day) > 500 ? 0.3 * (P.mob - 0.2) * clamp(1.6 * gL - 0.4, 0, 1) * clamp(rc.g / 0.5, 0.3, 1.3) * clamp(1.3 - rc.course, 0.4, 1.2) : 0;
      const pCo = since(P, 'concede', w.day) > 400 ? 0.16 * (P.mob - 0.15) * clamp((0.62 - rc.g) / 0.3, 0, 1.3) * (0.4 + 1.2 * rw) * clamp(0.5 + rc.course, 0.6, 1.4) * clamp(0.4 + 2 * x[I.civil], 0.4, 1.2) : 0;
      const pRv = P.junta ? 0 : 0.2 * clamp((P.mob - 0.35) / 0.3, 0, 1.2) * clamp(1.15 - 1.5 * rc.g, 0.05, 1) * clamp(1.4 - 1.5 * gL, 0.1, 1.2) * (0.6 + 0.8 * rc.soc) * (c.stability < 0.45 ? 1.5 : 1) * (chan ? POLL : street) * lasting;
      const pPa = P.junta || rc.stale < (chan ? 2 : 5) ? 0 : 0.012 * Math.min(3, rc.stale / 6) * (0.3 + rw + rc.soc) * clamp(1.3 - 1.2 * rc.g, 0.3, 1) * (chan ? 2 : street), u = r.f();
      if (u < pCr) { crack(w, c, rc, r, e, G); return true; }
      if (u < pCr + pCo) { const s = clamp(0.5 + P.mob + 0.5 * (0.5 - rc.g), 0.5, 1.5), why = [`tiltakozó mozgósítás ${p100(P.mob)}/100`, `a vezetés szorítása gyenge (${p100(rc.g)}/100)`, `a reformpárti tömbök együttes súlya ${p100(rw)}%`];
        for (const [k, v] of [[I.rights, 0.04], [I.civil, 0.04], [I.press, 0.04], [I.opp, 0.03], [I.parl, 0.02], [I.elect, elected(c) ? 0.02 : 0]] as [number, number][]) add(P, 'concede', k, v * s);
        tiltParty(c, 0.035 * s); P.mob *= 0.55; c.satisfaction = clamp(c.satisfaction + 2, 5, 90); rc.course = r4(c01(rc.course + 0.07)); rc.stale = 0; for (const b of rc.b) if (b.st < 0.35) b.res = r4(Math.min(1, b.res + 0.12)); bump(rc, 'concede');
        logEv(w, c, { k: 'concede', t: `Engedmények a tiltakozók nyomására ${inCountry(name)}`, why, fx: ['részleges engedmények: szabadabb sajtó, szervezkedés és ellenzéki működés', 'a tiltakozás alábbhagy', 'a keményvonalas tömbök elégedetlenek az engedményekkel'] }, 0.5, 0.2); return true; }
      if (u < pCr + pCo + pRv) { openUp(w, c, r, 'revolt', [`tartós tömegtüntetések (${rc.hot} hónapja nagy a mozgósítás, most ${p100(P.mob)}/100)`, `a vezetés szorítása ${p100(rc.g)}/100`, G ? `a fegyveres erő kiállása bizonytalan: ${bn(G)} hűsége ${p100(gL)}/100` : `megingott stabilitás (${p100(c.stability)}/100)`]); return true; }
      if (u < pCr + pCo + pRv + pPa) { openUp(w, c, r, 'pact', [`${rc.stale} hónapja tartó patthelyzet a vezetés és a tiltakozók között (mozgósítás ${p100(P.mob)}/100, szorítás ${p100(rc.g)}/100)`, `a reformpárti tömbök együttes súlya ${p100(rw)}%`, `a részvétel iránti társadalmi igény (becslés) ${p100(rc.soc)}/100`]); return true; }
      rc.stale++;
    } else { if (rc.stale) rc.stale--;
      if (P.mob < 0.3 && since(P, 'protest', w.day) > 500 && r.f() < (0.001 + 0.03 * K * (0.3 + rc.soc)) * (1 - 0.6 * rc.rep) * clamp(0.25 + 1.5 * x[I.civil] + 0.8 * x[I.rights], 0.25, 1.2)) {
        const was = P.mob; P.mob = clamp(Math.max(P.mob, 0.2 + 0.35 * rc.soc + 0.3 * K - 0.15 * rc.rep + r.range(-0.08, 0.12)), 0.15, 0.85); bump(rc, 'protest');
        logEv(w, c, { k: 'protest', t: `Tiltakozási hullám ${inCountry(name)}`, why: [`válságmutató ${p100(K)}/100 (elégedettség ${sat}/100, munkanélküliség ${(c.eco.unemp * 100).toFixed(1).replace('.', ',')}%, infláció ${(c.eco.infl * 100).toFixed(1).replace('.', ',')}%)`, `a részvétel iránti társadalmi igény (becslés) ${p100(rc.soc)}/100`, ...(rc.rep > 0.2 ? ['a korábbi megtorlás emléke fékezi a tiltakozást'] : [])],
          fx: [`a tiltakozó mozgósítás ${p100(was)}/100-ról ${p100(P.mob)}/100-ra nő`, 'a vezetésnek válaszolnia kell: megtorlás vagy engedmény'] }, 0.45, -0.2); return true; } }
    // 7. palotaforradalom: nagy súlyú, hűtlen tömb gyenge vezetéssel szemben (monarchiában csak az uralkodóházon belül)
    if (rc.g < 0.42 && since(P, 'palace', w.day) > 360 && since(P, 'plot', w.day) > 360) { let b: Bloc | undefined, bs = 0;
      for (const q of rc.b) if (q.w >= 0.17 && q.loy < 0.48 && (rc.sig !== 'mon' || q.k === 'dyn') && validHead(c, q) && q.w * (0.48 - q.loy) > bs) { bs = q.w * (0.48 - q.loy); b = q; }
      const h = b ? validHead(c, b) : undefined;
      if (b && h && r.f() < 0.11 * clamp((0.42 - rc.g) / 0.2, 0, 1.4) * clamp((0.48 - b.loy) / 0.2, 0, 1.4) * clamp(b.w / 0.25, 0.5, 1.6) * (0.7 + 0.6 * h.t![0])) {
        const why = [`a vezetés szorítása gyenge (${p100(rc.g)}/100)`, `${bn(b)} hűsége ${p100(b.loy)}/100, súlya ${p100(b.w)}%`, ...gripWhy(c, rc, e, true).slice(0, 1)];
        if (r.f() < clamp(0.8 - 1.1 * rc.g + 0.6 * (b.w - 0.25), 0.25, 0.9)) {
          if (b.k === 'army' && !P.junta && rc.sig !== 'mon') { militaryCoup(w, c, r, why); return true; }
          palace(w, c, rc, r, b, h, why); return true; }
        // meghiúsult kísérlet: a tömb vezetője kikerül a hatalmi körből, a vezetés szigorít
        dismiss(w, c, h, [`meghiúsult hatalomátvételi kísérlet: ${bn(b)} vezetőjét leváltották`], true); newHead(w, c, b, r, rc.soc, 0.6); b.fear = 0.7; b.res = r4(Math.min(1, b.res + 0.3)); b.w *= 0.8; norm(rc.b); rc.g = r4(Math.min(0.9, rc.g + 0.08)); rc.per = r4(Math.min(0.97, rc.per + 0.05)); rc.rep = r4(Math.min(1, rc.rep + 0.2));
        add(P, 'harden', I.auton, -0.02); add(P, 'harden', I.rights, -0.02); c.stability = clamp(c.stability - 0.03, 0.03, 0.98); bump(rc, 'plot');
        logEv(w, c, { k: 'plot', t: `Meghiúsult hatalomátvételi kísérlet ${inCountry(name)}`, why, fx: [`${bn(b)} élére új vezető került (kitalált szereplő)`, 'a vezetés megerősíti az ellenőrzését a hatalmi kör fölött', 'szűkülő mozgástér az intézményekben'] }, 0.55, -0.4); return true; } }
    // 8. felülről indított reformfolyamat: havonta kis lépések; a keményvonalas tömbök visszafordíthatják, a végén megnyitás következhet
    if (rc.ref) { const m = Math.round((w.day - rc.ref.d) / 30.44), H = hardOf(rc), rate = 0.0022 * (0.6 + rc.course);
      if (rc.course < 0.44 || P.regime <= 1) delete rc.ref; // az irányvonal megváltozott, vagy a rendszer már demokratikus: a folyamat külön esemény nélkül lezárul
      else if (r.f() < 0.05 * clamp((0.52 - H.loy) / 0.25, 0, 1.4) * clamp(H.w / 0.4, 0.4, 1.5) * clamp(1.2 - rc.g, 0.3, 1)) { reverse(w, c, rc, [`a keményvonalas tömbök hűsége ${p100(H.loy)}/100, együttes súlyuk ${p100(H.w)}%`, `a vezetés szorítása ${p100(rc.g)}/100`, `${Math.max(1, Math.round(m / 12))} éve tartó reformfolyamat`]); return true; }
      else { for (const [k, v] of [[I.press, 1], [I.rights, 1], [I.civil, 1], [I.opp, 1], [I.courts, 0.6], [I.auton, 0.6], [I.parl, 0.6], [I.checks, 0.4], [I.elect, elected(c) ? 0.8 : 0]] as [number, number][]) add(P, 'liberal', k, rate * v); tiltParty(c, 0.9 * rate);
        // a folyamat betetőzése: ahol a hatalom nem választáson dől el, a reform a többpárti verseny megnyitásához vezethet (uralkodói kormányzás alatt az alkotmányreform útja nyitva áll)
        if (m >= 30 && (P.regime >= 4 || !elected(c)) && !(P.unel && elected(c)) && r.f() < 0.006 * (0.2 + rc.soc + rw) * clamp((m - 30) / 30, 0, 1.5) * (rc.g >= 0.4 ? 1 : 0.5) * (1 - 0.5 * e.rent)) {
          openUp(w, c, r, 'opening', [`a felülről indított reformfolyamat ${Math.max(1, Math.round(m / 12))} év után a többpárti verseny megnyitásához vezetett`, `a vezetés irányvonala reformpárti (${p100(rc.course)}/100)`, `a részvétel iránti társadalmi igény (becslés) ${p100(rc.soc)}/100`]); return true; } } }
    // 10. tisztogatás: erős vezetés leváltja a hűtlen tömb vezetőjét (most félelem, később sérelem)
    if (rc.g > 0.52 && since(P, 'cpurge', w.day) > 700) { let b: Bloc | undefined; for (const q of rc.b) if (q.w >= 0.12 && q.loy < 0.5 && (!b || q.loy < b.loy)) b = q;
      const h = b ? validHead(c, b) : undefined;
      if (b && h && r.f() < 0.06 * clamp((rc.g - 0.48) / 0.2, 0, 1.2) * clamp((0.52 - b.loy) / 0.2, 0, 1.2) * (0.6 + rc.per)) {
        const why = [`${bn(b)} hűsége a vezetéshez ${p100(b.loy)}/100 (súlya ${p100(b.w)}%)`, `a vezetés szorítása erős (${p100(rc.g)}/100)`, `a hatalom személyhez kötöttsége ${p100(rc.per)}/100`];
        dismiss(w, c, h, [`${bn(b)} vezetőjét leváltották`, why[0]]); newHead(w, c, b, r, rc.soc, 0.75); b.fear = 0.65; b.res = r4(Math.min(1, b.res + 0.35)); b.w *= 0.82; for (const q of rc.b) if (q !== b) { q.fear = r4(Math.max(q.fear, 0.25)); q.res = r4(Math.min(1, q.res + 0.06)); } norm(rc.b);
        rc.per = r4(Math.min(0.97, rc.per + 0.06)); add(P, 'personal', I.auton, -0.02); if (b.k === 'party' || b.k === 'clergy') add(P, 'personal', I.parl, -0.02); bump(rc, 'cpurge');
        logEv(w, c, { k: 'cpurge', t: `Leváltották ${bn(b)} vezetőjét ${inCountry(name)}`, why, fx: [`${bn(b)} élére a vezetéshez hű új vezető került (kitalált szereplő)`, 'a hatalmi körben rövid távon nő a fegyelem, hosszabb távon a sérelem', 'a hatalom személyhez kötöttebbé válik'] }, 0.45, -0.2); return true; } }
    // 11. hatalomkoncentráció: kollektív vezetésű rendszerben a szilárd helyzetű vezetés maga alá gyűri az intézményeket
    if (rc.per < 0.45 && rc.g > 0.55 && e.T >= 3 && since(P, 'personal', w.day) > 2500 && r.f() < 0.02 * clamp((rc.g - 0.5) / 0.2, 0, 1.2) * (1.2 - rc.per) * clamp(1 - 1.2 * e.R, 0.2, 1)) {
      const was = rc.per; rc.per = r4(Math.min(0.9, rc.per + 0.25)); for (const [k, v] of [[I.parl, -0.03], [I.checks, -0.03], [I.courts, -0.03], [I.auton, -0.04]] as [number, number][]) add(P, 'personal', k, v); tiltParty(c, -0.02);
      for (const b of rc.b) { b.res = r4(Math.min(1, b.res + (b.k === 'party' ? 0.15 : 0.06))); } bump(rc, 'personal');
      logEv(w, c, { k: 'personal', t: `Hatalomkoncentráció ${inCountry(name)}: a döntések a vezetés szűk köréhez kerülnek`, why: [`a vezetés szorítása erős (${p100(rc.g)}/100)`, `${yrs} éve változatlan vezetés`, `gyenge intézményi korlátok (bíróságok, parlament, fékek: ${p100(e.R)}/100)`], fx: [`a hatalom személyhez kötöttsége ${p100(was)}/100-ról ${p100(rc.per)}/100-ra nő`, 'gyengülő testületi döntéshozatal és intézményi ellensúlyok', 'a következő vezetőváltás vitatottabb lehet'] }, 0.5, -0.3); return true; }
  }
  // 9. szigorodó irányvonal: havonta kis lépések, amíg az irányvonal keményvonalas (hibrid rendszerben is: a végrehajtó hatalom fokozatos túlterjeszkedése)
  if (rc.hard && semi) { if (rc.course > 0.44 || w.day - rc.hard > 1300) delete rc.hard; else { for (const [k, v] of [[I.press, 1], [I.rights, 1], [I.civil, 1], [I.opp, 1], [I.auton, 0.8], [I.courts, 0.6], [I.elect, 0.6], [I.parl, 0.5]] as [number, number][]) add(P, 'harden', k, -0.0035 * v * clamp(x[k] / 0.25, 0.15, 1)); tiltParty(c, -0.0012); } }
  // 12. vezetőváltás az idő múlásával (lifeExit): az életkorból és a hivatali időből; dokumentált vezetőnél az ok megnevezése nélkül; intézményesített rendszerben a rendes váltás gyakoribb
  if (rc.own && since(P, 'succ', w.day) > 400) { const a = e.a, age = a?.born ? ymd(w.day).y - a.born : 0;
    const base = lifeExit(age, e.T), rot = rc.sig === 'mon' ? 0 : 0.16 * (1 - rc.per) ** 2 * clamp((e.T - 4) / 6, 0, 1.2);
    if (r.f() < (base + rot) / 12) return succession(w, c, rc, r, e, rot > base); }
  // 13. átállás: versengő rendszerben a hűtlen tömb vezetője az ellenzékhez csatlakozik
  if ((P.regime === 2 || P.regime === 3) && elected(c) && !P.junta && rc.g < 0.55 && since(P, 'defect', w.day) > 700) { let b: Bloc | undefined; for (const q of rc.b) if ((q.k === 'tech' || q.k === 'party' || q.k === 'reg') && q.loy < 0.45 && (!b || q.loy < b.loy)) b = q;
    const h = b ? validHead(c, b) : undefined, to = [...c.parties].filter((p) => !p.inGov && p.ideo && eligible(p)).sort((p, q) => q.support - p.support)[0], gov = [...c.parties].filter((p) => p.inGov).sort((p, q) => q.support - p.support)[0];
    if (b && h && to && gov && r.f() < 0.03 * clamp((0.45 - b.loy) / 0.2, 0, 1.3) * clamp((0.55 - rc.g) / 0.25, 0, 1.2) * (0.6 + 0.8 * h.t![0])) {
      const why = [`${bn(b)} hűsége a vezetéshez ${p100(b.loy)}/100`, `a vezetés szorítása ${p100(rc.g)}/100`, `elégedettség: ${sat}/100`], d = Math.min(0.6 * gov.support, 0.015 + 0.08 * b.w * (0.5 + h.fame));
      if (isView(c)) { act(c, { k: 'defect', a: h, to: to.id, from: gov.id, d }); delete E.p[h.id]; } else joinParty(w, c, h, to, r, why); // a játszott országban a lezárás teszi valódi politikussá, és ő viszi a támogatottságot
      newHead(w, c, b, r, rc.soc, 0.7); b.w *= 0.8; norm(rc.b); if (!isView(c)) { gov.support -= d; to.support += d; } if (c.base) { const B = c.base, m = Math.min(B[gov.id] ?? 0, 0.6 * d); if (B[gov.id] !== undefined && B[to.id] !== undefined) { B[gov.id] -= m; B[to.id] += m; } }
      rc.g = r4(Math.max(0.02, rc.g - 0.04)); bump(rc, 'defect');
      logEv(w, c, { k: 'defect', t: `Szakadás a hatalmi körben ${inCountry(name)}: ${bn(b)} vezetője az ellenzékhez csatlakozott`, why, fx: [`${fic(h)} mostantól ${to.short} politikusa`, `a kormányoldal támogatottságából ${(d * 100).toFixed(1).replace('.', ',')} százalékpont az ellenzékhez kerül`, `${bn(b)} súlya a hatalmi körben csökken`] }, 0.5, 0.1); return true; } }
  // 14. kormányátalakítás: ahol a kormányfőt a hatalom birtokosa nevezi ki, a csere biztonsági szelep – de minden újabb alkalommal kevesebbet ér
  if (rc.own && rc.seat === 'H' && c.leader && E.hog && E.hog !== rc.r && since(P, 'reshuffle', w.day) > 300) { const ty = (w.day - E.p[E.hog].since) / 365, pr = K + P.mob + ((rc.ch ?? 0) > 0.5 ? 0.3 : 0) + 0.6 * Math.min(1, (P.rf ?? 0) / 36);
    const pP = 0.05 * clamp(pr - 0.35, 0, 1) / (1 + rc.pm), pT = 0.012 * clamp((ty - 2) / 4, 0, 1.5);
    if (r.f() < pP + pT) { const q = 1 / (1 + rc.pm), routine = pT > pP, a = figure(w, c, r, 'G');
      const why = routine ? [...(E.p[E.hog].q ? [`az előző kormányfő ${LEFT}`, `rendes csere, a vezetés szorítása ${p100(rc.g)}/100`] : [`a kormányfő ${Math.round(ty)} éve volt hivatalban`]), 'a kormányfőt a hatalom birtokosa nevezi ki és menti fel'] : [`válságmutató ${p100(K)}/100, tiltakozó mozgósítás ${p100(P.mob)}/100`, ...((rc.ch ?? 0) > 0.5 ? [`ellenzéki többség a parlamentben (${p100(rc.ch!)}%)`] : []), ...((P.rf ?? 0) > 12 ? [`erősödő alkotmányreform-követelés (${Math.round(P.rf!)} hónapnyi nyomás a 36-ból)`] : []), 'a kormányfőt a hatalom birtokosa nevezi ki és menti fel'];
      seatRuler(w, c, a, 'G', why); delete c.leaderActing; if (!routine) { c.satisfaction = clamp(c.satisfaction + 3 * q, 5, 90); P.mob *= 1 - 0.3 * q; if (P.rf) P.rf *= 1 - 0.6 * q; c.govSince = Math.round(c.govSince + 0.5 * q * (w.day - c.govSince)); rc.pm = r4(rc.pm + 1); } bump(rc, routine ? 'pm' : 'reshuffle');
      logEv(w, c, { k: 'reshuffle', t: `Kormányátalakítás ${inCountry(name)}: új kormányfő`, why, fx: [`az új kormányfő: ${fic(a)}`, routine ? 'a rendszer és az irányvonal változatlan' : q > 0.6 ? 'a lépés átmenetileg enyhíti a feszültséget' : 'az ismételt kormányátalakítás már alig enyhíti a feszültséget', 'a hatalom birtokosa nem változik'] }, 0.4, 0); return true; } }
  // 15. új irányvonal kezdete: reformfolyamat felülről, illetve szigorodás
  if (semi && !P.junta && !rc.ref && !rc.hard) {
    if (full && rc.course >= 0.56 && rc.g >= 0.42 && e.ext < 0.35 && P.mob < 0.5 && since(P, 'reverse', w.day) > 1500 && r.f() < 0.02 * clamp((rc.course - 0.48) / 0.3, 0, 1.2) * (0.5 + rc.soc) * (K > 0.3 ? 1.3 : 1)) {
      rc.ref = { d: w.day, i: x.map(r4) }; bump(rc, 'reformc');
      logEv(w, c, { k: 'reformc', t: `Felülről indított reformfolyamat ${inCountry(name)}`, why: [`a vezetés irányvonala reformpárti (${p100(rc.course)}/100)`, `a vezetés szorítása ${p100(rc.g)}/100`, `a részvétel iránti társadalmi igény (becslés) ${p100(rc.soc)}/100`, ...(K > 0.3 ? [`gazdasági nehézségek (válságmutató ${p100(K)}/100)`] : [])], fx: ['fokozatos nyitás: szabadabb sajtó, szervezkedés, bíróságok és közigazgatás', 'a keményvonalas tömbök hűsége csökken: a folyamat visszafordítható', 'ha kitart, a rezsimbesorolás is változhat'] }, 0.6, 0.4); return true; }
    if (rc.course <= 0.32 && rc.g >= 0.45 && since(P, 'harden', w.day) > 2200 && r.f() < 0.02 * clamp((0.42 - rc.course) / 0.2, 0, 1.2) * (0.6 + e.ext + P.mob)) {
      rc.hard = w.day; bump(rc, 'harden');
      logEv(w, c, { k: 'harden', t: `Szigorodó irányvonal ${inCountry(name)}`, why: [`a vezetés irányvonala keményvonalas (${p100(rc.course)}/100)`, `a vezetés szorítása erős (${p100(rc.g)}/100)`, e.ext > 0.2 ? `külső nyomás: ${[e.war > 0 ? 'háború' : '', e.sanc > 0 ? 'szankciók' : ''].filter(Boolean).join(' és ')}` : `tiltakozó mozgósítás ${p100(P.mob)}/100`], fx: ['fokozatosan szűkülő nyilvánosság, szervezkedési szabadság és ellenzéki mozgástér', 'a reformpárti tömbök hűsége csökken'] }, 0.5, -0.4); return true; }
  }
  return false;
}

/** K10 – a nyomás alatt engedett választás havi esélye zárt rendszerben (0, ha nincs szervezett ellenzék, folyamatban lévő átmenet vagy friss megtorlás). */
export function pressedHazard(w: World, c: Country, rc: Court, K: number): number {
  const P = c.pol!, o = clamp((P.i[I.opp] - PRESSED.from) / PRESSED.span, 0, 3); if (P.regime < 4 || P.tr || susOf(P) || o <= 0 || since(P, 'crack', w.day) <= PRESSED.quiet || Math.min(since(P, 'pressed', w.day), since(P, 'founding', w.day)) <= PRESSED.again) return 0;
  return PRESSED.rate * Math.min(PRESSED.top, dpow(o, PRESSED.pow)) * (PRESSED.base + K + PRESSED.mob * P.mob + PRESSED.soc * rc.soc) * clamp(PRESSED.grip - PRESSED.grip * rc.g, 0.3, 1.2) * (PRESSED.old + PRESSED.young * dexp(-orderAge(w, c.id, P) / PRESSED.tau)) * worldTrend(w);
}
/** K11 – a felfüggesztett alkotmányos rend helyreállításának havi esélye. */
export function resumeHazard(w: World, c: Country, rc: Court): number {
  const P = c.pol!, s = susOf(P); if (!s || P.tr || w.day - s.d <= RESUME.wait) return 0; const H = RESUME;
  return (H.base + H.mob * P.mob + H.sat * clamp((42 - c.satisfaction) / 8, 0, 1)) * (H.late + H.early * dexp(-(w.day - s.d) / 365 / H.tau)) * clamp((P.i[I.opp] - H.opp) / H.span, H.lo, H.hi) * clamp(0.5 + rc.soc + 0.6 * (0.5 - rc.g), 0.4, 1.6) * worldTrend(w);
}
/** Megtorlás: a hű erőszakszervezetre támaszkodó vezetés letöri a tiltakozást. Az ára a társadalmi változással nő; gyenge vezetésnél és ingadozó erőszakszervezetnél visszaüthet. */
function crack(w: World, c: Country, rc: Court, r: Rng, e: Env, G: Bloc | undefined): void {
  const P = c.pol!, sev = clamp(0.6 + 0.8 * (P.mob - 0.3), 0.6, 1.2), gL = G?.loy ?? 0.5, back = r.f() < clamp(0.25 * rc.soc + 0.5 * (0.45 - rc.g) + 0.3 * (0.5 - gL), 0, 0.6);
  const why = [`tiltakozó mozgósítás ${p100(P.mob)}/100`, G ? `${bn(G)} hűsége a vezetéshez ${p100(gL)}/100` : `a vezetés helyzete szilárd (stabilitás ${p100(c.stability)}/100)`, `a vezetés szorítása ${p100(rc.g)}/100, irányvonala ${lean(rc.course)}`];
  for (const [k, v] of [[I.rights, -0.08], [I.civil, -0.1], [I.press, -0.06], [I.opp, -0.06]] as [number, number][]) add(P, 'crack', k, v * sev); tiltParty(c, -0.02 * sev); if (P.rf) P.rf *= 0.5;
  c.satisfaction = clamp(c.satisfaction - 2 - 5 * rc.soc, 5, 90); rc.rep = r4(Math.min(1, rc.rep + 0.5)); rc.course = r4(c01(rc.course - 0.06)); rc.stale = 0; if (G) { G.w += 0.03; norm(rc.b); }
  for (const b of rc.b) if (b.st > 0.5) b.res = r4(Math.min(1, b.res + 0.12 * rc.soc));
  if (back) { P.mob = clamp(P.mob + 0.15, 0, 1); c.stability = clamp(c.stability - 0.05, 0.03, 0.98); rc.g = r4(Math.max(0.02, rc.g - 0.08)); } else P.mob *= 0.35;
  bump(rc, 'crack'); void e;
  logEv(w, c, { k: 'crack', t: `Megtorlás a tiltakozók ellen ${inCountry(NM(c.id))}`, why, fx: ['szűkülő szabadságjogok', 'visszaszoruló civil szervezetek', back ? 'a megtorlás nem törte le a tiltakozást: a mozgósítás tovább nő, a vezetés helyzete gyengül' : `a tiltakozás alábbhagy; a megtorlás ára a közhangulatban: −${Math.round(2 + 5 * rc.soc)} pont`] }, 0.55, -0.6);
}
/** Palotaforradalom: a hatalmi kör egyik tömbje a vezetője mögött átveszi az irányítást; a rendszer megmarad, az irányvonal a tömb irányát követi. */
function palace(w: World, c: Country, rc: Court, r: Rng, b: Bloc, h: Pol, why: string[]): void {
  const P = c.pol!, was = rc.course, st = b.st, hadRef = !!rc.ref;
  enthrone(w, c, rc, r, h, why, b); rc.course = r4(c01(0.3 * was + 0.7 * st)); const d = rc.course - was, kind = shift(c, d);
  if (hadRef && st < 0.45) rollback(c, rc, 0.5); else if (rc.course < 0.44) delete rc.ref; delete rc.hard;
  b.loy = 0.85; b.w += 0.08; norm(rc.b); for (const q of rc.b) if (q !== b) { q.loy = r4(clamp(q.loy + r.range(-0.15, 0.1), 0.05, 0.95)); q.fear = r4(Math.max(q.fear, 0.2)); }
  rc.per = r4(clamp(0.75 * rc.per, 0.2, 0.9)); rc.g = 0.45; c.stability = clamp(c.stability - 0.05, 0.03, 0.98); bump(rc, 'palace'); bump(rc, 'x:palace'); void P;
  logEv(w, c, { k: 'palace', t: `Hatalomváltás ${inCountry(NM(c.id))}: ${bn(b)} köre vette át az irányítást`, why, fx: [`az új vezető: ${fic(h)}`, kind === 'thaw' ? 'óvatos nyitás: az új vezetés irányvonala reformpártibb' : kind === 'purge' ? 'szigorítás: az új vezetés irányvonala keményebb' : 'a rendszer és az irányvonal érdemben nem változik', ...(hadRef && st < 0.45 ? ['a korábbi reformok egy részét visszavonják'] : [])] }, 0.7, -0.3);
}
/** a reformfolyamat alatt elért javulás részleges visszavonása (`f`: mekkora részben) */
function rollback(c: Country, rc: Court, f: number): void {
  const P = c.pol!, i0 = rc.ref?.i; if (i0) { for (let k = 0; k < i0.length; k++) if (k !== I.corr && P.i[k] > i0[k]) add(P, 'harden', k, -f * (P.i[k] - i0[k])); tiltParty(c, -0.06 * f); } delete rc.ref;
}
/** A reformfolyamat visszafordítása: a keményvonalas tömbök nyomására a vezetés visszavonja a reformok nagy részét. */
function reverse(w: World, c: Country, rc: Court, why: string[]): void {
  rollback(c, rc, 0.6); rc.course = r4(Math.min(rc.course, 0.32)); delete rc.rs; rc.rep = r4(Math.min(1, rc.rep + 0.2)); for (const b of rc.b) { if (b.st < 0.4) b.loy = r4(clamp(b.loy + 0.15, 0.05, 0.95)); else if (b.st > 0.55) b.res = r4(Math.min(1, b.res + 0.15)); } bump(rc, 'reverse');
  logEv(w, c, { k: 'reverse', t: `Visszafordított reformfolyamat ${inCountry(NM(c.id))}`, why, fx: ['a reformok nagy részét visszavonják', 'a vezetés irányvonala keményvonalassá válik', 'a reformpárti tömbök sérelme nő'] }, 0.6, -0.5);
}

/**
 * Vezetőváltás. Intézményesített rendszerben többnyire rendezett: az utód a hatalmi kör egyik tömbjének éléről érkezik, az irányvonal az ő tömbjét követi (enyhülés, szigorítás vagy folytonosság).
 * Személyhez kötött hatalomnál, elfogadott utód nélkül utódlási válság kezdődik, amely hónapokig tart.
 */
function succession(w: World, c: Country, rc: Court, r: Rng, e: Env, rotation: boolean): boolean {
  const P = c.pol!, name = NM(c.id), T = Math.max(1, Math.round(e.T)), was = rc.course;
  const pC = clamp(0.03 + 0.8 * rc.per ** 1.5 - 0.35 * (rc.g - 0.5) + 0.2 * e.K + 0.2 * P.mob - (rc.sig === 'mon' ? 0.25 : 0), 0.03, 0.9), tw = e.a?.q ? `a hatalom birtokosa ${LEFT} (szimulált esemény)` : rc.r ? `${T} év után vezetőváltás (szimulált esemény)` : 'vezetőváltás az állam élén (szimulált esemény; a kezdőnapi adat nem nevezi meg a hatalom birtokosát)';
  if (r.f() < pC) { // utódlási válság: ideiglenes vezető a legerősebb igényű tömb éléről
    const cl = rc.b.map((q) => r4(q.w * r.range(0.6, 1.4))); let bi = 0; cl.forEach((v, i) => { if (v > cl[bi]) bi = i; });
    const core = coreOf(rc), b = core ?? rc.b[bi]; rc.cr = { d: w.day, n: 0, c: cl, k: b.k }; const h = validHead(c, b) ?? figure(w, c, r, 'B', 'B'), why = [tw, rc.per >= 0.45 ? `a hatalom erősen személyhez kötött (${p100(rc.per)}/100): nincs elfogadott utódlási rend` : `a vezetés szorítása gyenge (${p100(rc.g)}/100): a hatalmi tömbök nem tudtak megegyezni az utódról (a hatalom személyhez kötöttsége ${p100(rc.per)}/100)`, `a hatalmi tömbök megosztottak (a legerősebb súlya ${p100(Math.max(...rc.b.map((q) => q.w)))}%)`];
    enthrone(w, c, rc, r, h, why, b); if (rc.seat === 'H') c.headActing = interim; else c.leaderActing = interim; rc.g = 0.3; c.stability = clamp(c.stability - 0.05, 0.03, 0.98); (P.last ??= {}).succ = w.day; bump(rc, 'crisis'); bump(rc, 'x:crisis');
    logEv(w, c, { k: 'crisis', t: `Utódlási válság ${inCountry(name)}: nincs elfogadott utód`, why, fx: [`ideiglenes vezető: ${fic(h)} (${bn(b)} éléről)`, `a hatalmi tömbök versengenek az utódlásért: ${rc.b.map((q) => `${NAMES[q.k]} ${p100(q.w)}%`).join(', ')}`, 'a kimenetel a tömbök erejétől, a gazdaságtól és a tiltakozástól függ'] }, 0.7, -0.4);
    return true; }
  // rendezett utódlás: az utód annál valószínűbben érkezik egy tömb éléről, minél nagyobb a tömb súlya és hűsége
  const core = coreOf(rc), b = r.weighted(rc.b, (q) => q.w * (0.3 + q.loy) * (q === core ? 3 : rc.sig === 'party' && q.k === 'party' ? 1.6 : 1))!, src = core ?? b, h = validHead(c, src) ?? figure(w, c, r, 'B', 'B');
  const why = [tw, rotation ? `intézményesített rendszer: a hatalom kevéssé kötődik személyhez (${p100(rc.per)}/100)` : `elfogadott utódlási rend (a hatalom személyhez kötöttsége ${p100(rc.per)}/100)`, core && b !== core ? `az utód ${bn(core)} köréből érkezett, ${bn(b)} támogatásával (súlya ${p100(b.w)}%, iránya ${lean(b.st)})` : `az utód ${bn(b)} köréből érkezett (súlya ${p100(b.w)}%, iránya ${lean(b.st)})`];
  enthrone(w, c, rc, r, h, why, b); if (src !== b && src.head === h.id) newHead(w, c, src, r, rc.soc, 0.85); rc.course = r4(c01(0.45 * was + 0.55 * b.st + 0.2 * (e.K - 0.3) + 0.15 * P.mob + r.n(0, 0.05))); rc.per = r4(clamp(0.55 * rc.per + 0.05, 0.12, 0.7)); delete rc.hard;
  const kind = shift(c, rc.course - was); if (kind === 'purge' && rc.ref) rollback(c, rc, 0.4);
  if (kind !== 'succ') why.push(`az irányvonal elmozdulása: ${p100(was)}/100 → ${p100(rc.course)}/100 (0: keményvonalas, 100: reformpárti)${kind === 'thaw' && (e.K > 0.45 || P.mob > 0.3) ? ' – a válság és a tiltakozás nyomása alatt' : ''}`);
  c.stability = clamp(c.stability - 0.03, 0.03, 0.98); (P.last ??= {}).succ = w.day; bump(rc, 'x:succ'); bump(rc, kind);
  logEv(w, c, { k: kind, t: kind === 'thaw' ? `Vezetőváltás és enyhülés ${inCountry(name)}` : kind === 'purge' ? `Vezetőváltás ${inCountry(name)}: az új vezetés szigorít` : `Vezetőváltás ${inCountry(name)}: a rendszer változatlan`, why,
    fx: [`az új vezető: ${fic(h)}`, kind === 'thaw' ? 'óvatos nyitás: több szólásszabadság, szabadabb szervezetek' : kind === 'purge' ? 'szűkülő nyilvánosság és szervezkedési szabadság' : 'folytonosság: az irányvonal érdemben nem változik'] }, 0.6, kind === 'thaw' ? 0.3 : kind === 'purge' ? -0.3 : 0);
  return true;
}
/**
 * Az utódlási válság havi lépése. A tömbök igényének ereje hónapról hónapra változik; a lezárás esélye az idővel nő. Kimenetek: keményvonalas megszilárdulás, kollektív vezetés, reformirány,
 * vagy összeomlás (katonai hatalomátvétel, tüntetések által kikényszerített megnyitás, tárgyalásos megnyitás) – a súlyukat a tömbök ereje, a stabilitás, a gazdaság, a mozgósítás és a társadalmi változás adja.
 */
function crisisStep(w: World, c: Country, rc: Court, r: Rng, e: Env): boolean {
  const P = c.pol!, cr = rc.cr!, name = NM(c.id); cr.n++; c.stability = clamp(c.stability - 0.008, 0.03, 0.98); rc.g = r4(Math.min(rc.g, 0.4));
  if (cr.c.length !== rc.b.length) cr.c = rc.b.map((b) => b.w);
  for (let i = 0; i < cr.c.length; i++) cr.c[i] = r4(Math.max(0.01, cr.c[i] * (1 + r.n(0, 0.12)) + 0.02 * rc.b[i].w));
  if (r.f() >= clamp(0.06 + 0.05 * cr.n, 0, 0.5)) return false;
  let tot = 0, hw = 0, rw = 0, top = 0; cr.c.forEach((v, i) => { tot += v; if (v > cr.c[top]) top = i; const st = rc.b[i].st; if (st < 0.38) hw += v; else if (st > 0.55) rw += v; });
  hw /= tot; rw /= tot; const maxS = cr.c[top] / tot, army = rc.b.find((b) => b.k === 'army');
  const W = [hw * (0.6 + c.stability + 0.5 * e.ext), (1 - maxS) * 1.1 * (1.3 - rc.per), rw * (0.5 + rc.soc + e.K) + 0.15 * P.mob, Math.max(0.03, (0.5 * e.K + 0.8 * P.mob + 0.6 * clamp(0.55 - c.stability, 0, 0.5)) * (0.5 + cr.n / 8))];
  const out = r.weighted([0, 1, 2, 3], (i) => W[i])!, months = `${cr.n} hónapig tartó utódlási válság`, was = rc.course, cur = rulerPol(c, rc);
  const pick = (f: (b: Bloc) => boolean): Bloc => { let b: Bloc | undefined, bv = -1; rc.b.forEach((q, i) => { if (f(q) && cr.c[i] > bv) { bv = cr.c[i]; b = q; } }); return b ?? rc.b[top]; };
  // ha az ideiglenes vezető tömbje kerekedik felül, ő marad a vezetés élén (az ideiglenes megbízatás véglegessé válik); különben a győztes tömb vezetője váltja
  const core = coreOf(rc);
  const seat = (b: Bloc, why: string[]): Pol => { const src = core ?? b, h = cur && !cur.q && cur.id === rc.r && cr.k === b.k ? cur : (src === b ? validHead(c, b) : undefined) ?? figure(w, c, r, 'B', 'B'); if (h === cur) { if (rc.seat === 'H') delete c.headActing; else delete c.leaderActing; rc.since = w.day; rc.rs = b.st; } else { enthrone(w, c, rc, r, h, why, b); bump(rc, 'x:crisis2'); } return h; };
  delete rc.cr; (P.last ??= {}).succ = w.day;
  if (out === 3) { bump(rc, 'cr:break'); const why = [months, `megingott stabilitás (${p100(c.stability)}/100)`, P.mob > 0.3 ? `tömeges tiltakozás (mozgósítás ${p100(P.mob)}/100)` : `válságmutató ${p100(e.K)}/100`];
    if (army && !P.junta && rc.sig !== 'mon' && (c.stability < 0.4 || r.f() < army.w * 1.5) && P.mob < 0.5) { militaryCoup(w, c, r, [...why.slice(0, 2), `a hadsereg súlya a hatalmi körben ${p100(army.w)}%`]); return true; }
    if (susOf(P)) { openUp(w, c, r, 'restore', why); return true; }
    openUp(w, c, r, P.mob > 0.35 ? 'revolt' : 'pact', why); return true; }
  if (out === 0) { const b = pick((q) => q.st < 0.38), why = [months, `a keményvonalas tömbök együttes ereje a versengésben ${p100(hw)}%`, `${bn(b)} köre kerekedett felül (súlya ${p100(b.w)}%)`], h = seat(b, why);
    rc.course = r4(c01(0.25 * was + 0.75 * b.st - 0.05)); shift(c, Math.min(-0.09, rc.course - was)); if (rc.ref) rollback(c, rc, 0.5); rc.per = r4(Math.max(0.85 * rc.per, 0.5)); for (const q of rc.b) if (q !== b) q.fear = r4(Math.max(q.fear, 0.3)); rc.g = 0.5; bump(rc, 'cr:hard');
    logEv(w, c, { k: 'purge', t: `Az utódlási válság vége ${inCountry(name)}: keményvonalas vezetés szilárdult meg`, why, fx: [`az új vezető: ${fic(h)}`, 'szűkülő nyilvánosság és szervezkedési szabadság', 'a vetélytárs tömbök háttérbe szorulnak'] }, 0.65, -0.4); return true; }
  if (out === 1) { const b = rc.b[top], why = [months, `egyik tömb sem tudott felülkerekedni (a legerősebb igény ${p100(maxS)}%)`, `a hatalom személyhez kötöttsége csökken (${p100(rc.per)}/100 → 18/100)`], h = seat(b, why); let ws = 0; for (const q of rc.b) ws += q.w * q.st;
    rc.course = r4(c01(ws)); delete rc.rs; rc.per = 0.18; add(P, 'thaw', I.parl, 0.02); add(P, 'thaw', I.checks, 0.02); rc.g = 0.48; bump(rc, 'cr:coll');
    logEv(w, c, { k: 'succ', t: `Az utódlási válság vége ${inCountry(name)}: kollektív vezetés alakult`, why, fx: [`a vezetés első embere: ${fic(h)}`, 'a döntések testületi alkuban születnek', 'a rendszer jellege nem változik'] }, 0.6, 0); return true; }
  const b = pick((q) => q.st > 0.55), why = [months, `a reformpárti tömbök együttes ereje a versengésben ${p100(rw)}%`, `a részvétel iránti társadalmi igény (becslés) ${p100(rc.soc)}/100, válságmutató ${p100(e.K)}/100`], h = seat(b, why);
  rc.course = r4(c01(Math.max(0.62, 0.3 * was + 0.7 * b.st))); shift(c, Math.max(0.1, rc.course - was)); rc.per = r4(clamp(0.6 * rc.per, 0.2, 0.6)); rc.g = 0.48; if (!rc.ref) rc.ref = { d: w.day, i: P.i.map(r4) }; bump(rc, 'cr:ref'); bump(rc, 'reformc');
  logEv(w, c, { k: 'thaw', t: `Az utódlási válság vége ${inCountry(name)}: reformpárti vezetés, enyhülés`, why, fx: [`az új vezető: ${fic(h)}`, 'óvatos nyitás: több szólásszabadság, szabadabb szervezetek', 'felülről indított reformfolyamat kezdődik'] }, 0.65, 0.4); return true;
}

// <<< rendes út

// ---- a felületnek és a méréseknek ----
export interface CourtView {
  /** a modell fut-e (demokráciában szünetel) */ active: boolean; /** a rendszer jellege, amelyből a tömbszerkezet következik */ kind: string; seat: 'H' | 'G';
  ruler: { name: string; real: boolean; note: string; years: number }; grip: number; drivers: { label: string; v: number }[]; personal: number; course: number; courseLabel: string; social: number;
  blocs: { k: string; name: string; weight: number; loyalty: number; stance: number; lean: string; head: string; note: string }[];
  crisis?: { since: number; months: number; contenders: { name: string; share: number }[] }; reform?: number; hardening?: number; log: PolityEvent[]; note: string;
}
/** A hatalmi kör állapota egy országban a felületnek: tömbök (súly, hűség, irány), a szorítás és összetevői, a társadalmi változás, a folyamatban lévő utódlási válság és a krónika. */
export function courtOf(w: World, id: string): CourtView | undefined {
  const c = w.countries[id], P = c?.pol, rc = P?.rc; if (!c || !P || !rc) return undefined;
  const a = rulerPol(c, rc), E = c.elite, tot = rc.cr ? rc.cr.c.reduce((s, v) => s + v, 0) || 1 : 1;
  return {
    active: P.regime >= 2 || !!P.junta || !!P.unel || !elected(c), kind: sigName(P, rc.sig), seat: rc.seat,
    ruler: { name: a?.name ?? '', real: !!a?.q, note: !a ? 'a kezdőnapi adat nem nevezi meg' : a.q ? 'valós személy; a kezdőnapon hivatalban' : 'kitalált szereplő', years: Math.max(0, Math.round((w.day - rc.since) / 36.525) / 10) },
    grip: rc.g, drivers: rc.gd.map((v, i) => ({ label: GRIP[i], v })), personal: rc.per, course: rc.course, courseLabel: lean(rc.course), social: rc.soc,
    blocs: rc.b.map((b) => ({ k: b.k, name: NAMES[b.k], weight: b.w, loyalty: b.loy, stance: b.st, lean: lean(b.st), head: E?.p[b.head]?.name ?? '', note: 'kitalált szereplő' })),
    ...(rc.cr ? { crisis: { since: rc.cr.d, months: rc.cr.n, contenders: rc.b.map((b, i) => ({ name: NAMES[b.k], share: Math.round((100 * (rc.cr!.c[i] ?? 0)) / tot) / 100 })).sort((x, y) => y.share - x.share) } } : {}),
    ...(rc.ref ? { reform: rc.ref.d } : {}), ...(rc.hard ? { hardening: rc.hard } : {}),
    log: P.log.filter((e) => COURT_KINDS.has(e.k)),
    note: 'A hatalmi tömbök, a súlyuk, a hűségük és az irányuk modellbecslés; a tömbök vezetői kitalált szereplők. Minden esemény szimuláció.',
  };
}
/** Összesítés a méréseknek: a hatalmi kör eseményei és a vezetőváltások fajtánként, minden országra. */
export function courtStats(w: World): Record<string, number> {
  const out: Record<string, number> = {}; for (const c of Object.values(w.countries)) { const s = c.pol?.rc?.s; if (s && ROW.get(c.id)?.sov) for (const k in s) out[k] = (out[k] ?? 0) + s[k]; } return out;
}
