/**
 * Szövetségi–tagállami viszony: a hatáskörök egyensúlya területenként (`fed.pw`, lassan visszatér a kezdőértékhez), a szövetségi előírások és támogatások hatása a tagállami
 * szakpolitikára, a tagállamok ellenállása (perek, végre nem hajtás, saját szabályozás), a konfliktusok bíróság elé kerülése (scotus.ts: petition) és a döntések végrehajtása.
 * A konfliktus mértéke a szövetségi és a tagállami szakpolitika távolságából, a hatáskör megoszlásából és a pártviszonyokból következik.
 *
 * Írt mezők: `fed.pw`, `us.st[].cf`.
 * Események: `init`, `month`, `law` (szövetségi törvény), `ruling` (hatásköri döntés), `year`.
 *
 * Működés röviden:
 *  - a `fed.pw` kizárólag törvény és bírósági döntés nyomán mozdul (`shift`), és évente a kezdőérték felé tart; ellenállás, feltételhez kötött támogatás önmagában nem mozdítja;
 *  - a havi lépés területenként és egységenként kiszámolja a feszültséget (szakpolitikai távolság × vitatottság × programtávolság a két kormányzat között), ebből lesz a `cf`;
 *  - a hivatalok lépnek, nem személyek: a tagállam vagy a főügyészi hivatal csak akkor, ha a pártja programja is abba az irányba tér el a szövetségi állástól, amerre a tagállam szakpolitikája.
 *    A bejegyzések tisztségviselőt soha nem neveznek meg;
 *  - minden vita megszűnik, ha az oka megszűnik (kormányváltás, közeledő szakpolitika); a perek csak fennálló ok mellett jutnak a Legfelsőbb Bíróság elé;
 *  - bírósági döntés nyílt megtagadása normaszegés: kockázata nulla, ha a döntő tisztséget (kormányzó, illetve elnök) nem kitalált személy tölti be.
 *
 * Megállapodások a többi modullal: a `fs:us:<terület>` és `fs:st:<ÁL>:<terület>` hivatkozású ügyek szakpolitikai következményét ez a modul alkalmazza; a `fs:pre:<terület>` hatáskört elvonó,
 * a `fs:dev:<terület>` hatáskört visszaadó törvényjavaslat. A válságot az evolution.ts nyitja meg a `crisis` értesítésre (`court:<tisztségkulcs>`, lezárás: `end:court`), részletei: `us.x.federalism.df`.
 */
import type { PartyId, World } from '../world/types.ts';
import { dpow } from '../core/dmath.ts';
import { DOMAINS, type OfficeKey, type Pid, type UsCase, type UsMeasure, type UsState } from './types.ts';
import { type Basis, clamp, clamp01, expit, r4, rngFor, usOf } from './util.ts';
import { note, on } from './hooks.ts';
import { checker } from './check.ts';
import { count, int, num, pct, pp, usLog } from './log.ts';
import { stOf } from './office.ts';
import { stInfo } from './data.ts';
import { dist, party, statePos, stateSty } from './parties.ts';
import { DOMAIN_AXES, approval } from './voters.ts';
import { isFict } from './people.ts';
import { federalControl } from './elect-federal.ts';
import { applyPolicy as fedApply, measure, propose } from './congress.ts';
import { petition, rulingOf, trust } from './scotus.ts';
import { applyPolicy as stApply } from './states.ts';

// ================================================================ modellfeltevések
/**
 * A hatáskörök kezdő egyensúlya területenként (0 tagállami … 1 szövetségi), a DOMAINS sorrendjében. Modellfeltevés: az adatcsomag hatásköri mutatót nem közöl. Nagyságrendi támpont (általános ismeret,
 * nem az adatcsomagból): a közoktatás kiadásainak kb. tizedét, a Medicaidnek kb. kétharmadát fizeti a szövetségi szint; a fogvatartottak bő tizede van szövetségi intézményben; a bevándorlás joga szövetségi,
 * de a végrehajtás a helyi szervek közreműködésére is épül; a választásokat a tagállamok bonyolítják; a terhességmegszakítás szabályozása 2022 óta tagállami.
 */
const BASE: readonly number[] = [0.6, 0.6, 0.55, 0.2, 0.55, 0.6, 0.4, 0.25, 0.8, 0.2, 0.3, 0.6];
/** A mérleg szélső értékei: egyik szint sem veszítheti el teljesen a hatáskörét rendes törvénnyel vagy ítélettel (modellfeltevés). */
const PW_MIN = 0.03, PW_MAX = 0.97;
/** A szélső értékektől ekkora távolságon belül az eltolás arányosan kisebb: a már szinte kizárólagos hatáskörből egyre kevesebb szerezhető vagy veszíthető el (modellfeltevés). */
const PW_SOFT = 0.25;
/** A kezdőérték felé tartás és a kizáró előírások halványulásának felezési ideje években (modellfeltevés; támpont: a hatásköri irányzatok – központosítás a 30-as és a 60-as, visszaadás a 80–90-es években – egy-két évtizedig tartottak). */
export const HALF_YEARS = 14;
const BACK = 1 - dpow(0.5, 1 / HALF_YEARS);
/**
 * Merre jelent a szövetségi szabályozás kiterjesztést (modellfeltevés): −1 = a skála 0 pólusa a szövetségi jogosultság vagy előírás bővítése, a másik irány visszavonulás (adó, jólét, egészségügy, oktatás, munkaügy,
 * környezet, fegyverek, polgárjogok); 0 = mindkét pólus szövetségi beavatkozás, a középtől távolodás bővítés (terhességmegszakítás, bevándorlás, büntető igazságszolgáltatás, választójog).
 */
const SCOPE: readonly number[] = [-1, -1, -1, -1, -1, -1, -1, 0, 0, 0, 0, -1];
/** Rendes törvény eltolása: a szakpolitikai elmozdulás × (LAW_A + LAW_B · jelentőség). Modellfeltevés: egy 10 pontos, közepes jelentőségű törvény kb. 1,5 ponttal tolja el a mérleget, így évi egy azonos irányú törvény mellett is 0,3 alatt marad az eltérés. */
const LAW_A = 0.08, LAW_B = 0.14, MIN_SHIFT = 0.002;
/** Kizáró, illetve hatáskört visszaadó törvény eltolása és a kizáró előírások súlyának változása (modellfeltevés). */
const PRE_SHIFT = 0.05, PRE_MD = 0.3;
/** Ítéletek eltolása: tagállami kereset sikere, elutasítása, a szövetségi kormány keresetének sikere, elutasítása, más ügyekben hozott, a hatáskört érintő döntés (modellfeltevés: a megsemmisítés többet mozdít, mint a fennálló helyzet megerősítése). */
const RUL = { usWon: 0.03, usLost: 0.02, stWon: 0.03, stLost: 0.02, other: 0.015 } as const;
/** Az ítélet szakpolitikai következménye: a távolság ekkora része tűnik el, legfeljebb STEP_MAX lépésben (modellfeltevés). */
const CUT_US = 0.35, CUT_ST = 0.45, STEP_MAX = 0.1;
/** A kötött rész a hatáskörből és a kizáró előírásokból; a főváros és a területek szűkebb mozgástere; az ellenállás és a feltételhez kötött támogatás hatása (modellfeltevés; támpont: a legszövetségibb területen is marad tagállami végrehajtás). */
const ROOM_PW = 0.65, ROOM_MD = 0.25, ROOM_DC = 0.7, ROOM_TERR = 0.6, ROOM_NON = 0.1, ROOM_CON = 0.08;
/** Programtávolság (parties.ts: dist) átváltása szembenállásra 0…1: azonos párt tagállami szervezetei közt ≈ 0–0,04, a két nagy párt közt a kezdőnapon ≈ 0,35 (modellfeltevés, a kezdőnapi távolságokhoz igazítva). */
const OPP0 = 0.05, OPP1 = 0.28;
/** Ekkora átlagos szembenállásnál tekinthető a kamara többsége a szövetségi kormányzattal ellentétesnek (modellfeltevés: a két nagy párt közös többsége nem számít annak). */
const LEG_OPP = 0.6;
/** Az elnöki hivatal és a két kamara súlya a szövetségi kormányzat irányában; a kormányzó és a kamarák súlya a tagállaméban (modellfeltevés). */
const W_P = 0.6, W_C = 0.2, W_G = 0.5;
/** Az átlagos területi feszültség, amelynél a konfliktus mértéke 1 (modellfeltevés: ellentétes pártállású, minden területen a másik párt programját követő tagállam felel meg neki), és a havi közeledés a pillanatnyi értékhez. */
const CF_REF = 0.28, CF_EASE = 0.25;
/** A cselekvés küszöbe a vitatottság × szembenállás × távolság szorzaton (modellfeltevés: ≈ 8 pontos távolság a leginkább vitatott területen, teljes szembenállásnál). */
const T = 0.08;
/** Az önálló fellépés súlya a tagállamokban, a fővárosban és a területeken (modellfeltevés: a területek szövetségi forrásfüggése és jogállása miatt ritkább). */
const ACT_DC = 0.5, ACT_TERR = 0.25;
/** Havi kockázatok és időtartamok (modellfeltevés; támpont, általános ismeretből: ellentétes pártállásnál évente néhány vezető hatásköri ügy; egy-két tucat tagállam tagadja meg a közreműködést egy-egy területen; az első- és másodfok 8–20 hónap). */
const SUIT = 0.04, NOVEL0 = 0.15, NOVEL = 0.08, LOW: readonly [number, number] = [240, 600];
const NONCO = 0.004, CONDH = 0.02, YIELD = 0.012, FSUIT = 0.006;
/** Saját tagállami szabályozás a friss szövetségi elmozdulás ellensúlyozására: havi kockázat 5 pontos elmozdulásnál, legnagyobb lépés, a friss elmozdulás havi halványulása (modellfeltevés: egy nagy szövetségi fordulatra néhány tagállam válaszol egy éven belül). */
const OWN = 0.02, OWN_STEP = 0.06, FRESH = 0.85, FRESH_MIN = 0.02;
/** Hatáskört elvonó, illetve visszaadó törvényjavaslat havi kockázata egységes szövetségi kormányzásnál, ha legalább PROP_N tagállam érintett; a javaslat szakpolitikai lépése (modellfeltevés: ciklusonként legfeljebb egy-két ilyen javaslat). */
const PROP = 0.03, PROP_N = 8, PROP_STEP = 0.05;
/** Nyílt megtagadás esélye egy kedvezőtlen ítélet után, kitalált döntő tisztségviselőnél; megszűnésének havi esélye (modellfeltevés; támpont: a 20. század közepének néhány esete, azóta nincs nyílt megtagadás – évtizedenként legfeljebb elvétve). */
const DEFY = 0.06;
/**
 * A megtagadás feladásának havi esélye (log-esély), kizárólag az állapotból: `ap` a hivatal megítélésének 50 pont alatti hiánya, `leg` a törvényhozás szembenálló kamaráinak aránya (0…1), `trust` a bíróság megítélésének eltérése a
 * felétől, `sev` a súlyosság (a nagyobb ügyet nehezebb feladni), `time` az eltelt évek (a perek és a végrehajtási kötelezések halmozódása). Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a 20. század közepének tagállami
 * megtagadásai néhány héttől két-három évig tartottak, és a szövetségi törvényhozás, illetve a közvélemény nyomására értek véget. Mért érték (8 mag,
 * 100-100 év): 12 megtagadás, a leghosszabb 306 napig tartott.
 */
const COMPLY = { base: -2.2, ap: 0.07, leg: 1.3, trust: 2.5, sev: 2, time: 0.8 } as const;
/** Korlátok: fennálló viták és perek száma, viták egységenként. */
const MAX_D = 60, MAX_S = 12, MAX_PER = 3;

const ND = DOMAINS.length;
const DOM_HU: readonly string[] = ['adózás', 'szociális ellátás', 'egészségügy', 'oktatás', 'munkaügy', 'környezetvédelem', 'fegyvertartás', 'terhességmegszakítás', 'bevándorlás', 'büntető igazságszolgáltatás', 'választójog', 'polgári jogok'];

// ================================================================ saját állapot
/** A közreműködés megtagadása egy területen. `con`: a szövetségi támogatás feltételhez kötésének napja. */
export interface FsDispute { st: number; dom: number; d0: number; con?: number }
/**
 * Hatásköri per. `by`: a tagállamok (`st`) vagy a szövetségi kormány (`us`) keresete; `st`: a vezető, illetve a perelt egység; `n`: a keresethez csatlakozó egységek száma; `dir`: a siker iránya a terület skáláján;
 * `due`: az alsóbb fokú eljárás vége; `c`: a legfelsőbb bírósági ügy azonosítója.
 */
export interface FsSuit { by: 'st' | 'us'; st: number; dom: number; n: number; dir: -1 | 1; d0: number; due: number; c?: string }
/** Egy ítélet nyílt megtagadása (`of` a döntő tisztség, `h` a kitalált betöltője, `to` a végre nem hajtott új állás, `dir` az iránya az ítélet napján). */
export interface FsDefiance { u: string; of: OfficeKey; h: Pid; sev: number; d0: number; dom: number; to: number; dir: -1 | 1; why: string[] }
export interface FederalismExt {
  /** a szövetségi szakpolitika legutóbb látott állása, friss elmozdulása, a legutóbbi rendezéskori állása; a kizáró előírások súlya 0…1 */
  pol: number[]; mv: number[]; ref: number[]; md: number[];
  d: FsDispute[]; s: FsSuit[]; df?: FsDefiance;
}
declare module './types.ts' { interface UsExt { federalism?: FederalismExt } }
const fresh = (us: UsState): FederalismExt => ({ pol: [...us.fed.pol], mv: DOMAINS.map(() => 0), ref: [...us.fed.pol], md: DOMAINS.map(() => 0), d: [], s: [] });
function ext(us: UsState): FederalismExt { const x = us.x?.federalism; if (!x) throw new Error('federalism: hiányzó saját állapot (init vagy load nem futott)'); return x; }

/** A más modulokba nyúló műveletek (a tesztek a saját párjukkal helyettesíthetik). */
export interface FsPorts { propose: typeof propose; petition: typeof petition; fed: typeof fedApply; st: typeof stApply }
const PORTS: FsPorts = { propose, petition, fed: fedApply, st: stApply };

// ================================================================ lekérdezések
/** A szövetségi hatáskör súlya egy területen 0…1, és a tagállam mozgástere ugyanott (1 − a kötött rész). */
/** A hatásköri mérleg eredete: a kezdőérték modellfeltevés (`BASE`), minden szimulált eltolás vagy évi visszatérés után szimulált érték. */
export function pwSrc(us: UsState, dom: number): Basis { return us.fed.pw[dom] === BASE[dom] ? 'asm' : 'sim'; }
export function power(us: UsState, dom: number): number { return us.fed.pw[dom]; }
export function room(us: UsState, st: number, dom: number): number {
  const u = us.st[st], x = us.x?.federalism; let r = 1 - ROOM_PW * us.fed.pw[dom] - ROOM_MD * (x?.md[dom] ?? 0);
  const d = x?.d.find((e) => e.st === st && e.dom === dom); if (d) r += ROOM_NON - (d.con !== undefined ? ROOM_CON : 0);
  return clamp01(r * (u.k === 'dc' ? ROOM_DC : u.k === 'terr' ? ROOM_TERR : 1));
}
/** A hatásköri egyensúly eltolása (törvény vagy bírósági döntés nyomán); naplóz. */
export function shift(w: World, dom: number, d: number, why: string[]): void {
  const us = usOf(w); if (!(dom >= 0 && dom < ND) || !Number.isFinite(d)) throw new Error('federalism.shift: hibás terület vagy mérték');
  const a = us.fed.pw[dom], b = r4(clamp(a + d * clamp01((d > 0 ? PW_MAX - a : a - PW_MIN) / PW_SOFT), PW_MIN, PW_MAX)); if (b === a) return;
  us.fed.pw[dom] = b; count(w, d > 0 ? 'fs.up' : 'fs.down');
  usLog(w, { k: 'fedst', lv: 'F', t: `Hatásköri egyensúly (${DOM_HU[dom]}): a ${b > a ? 'szövetségi' : 'tagállami'} szint súlya nőtt.`, why, fx: [`a szövetségi hatáskör súlya ${num(a, 2)} helyett ${num(b, 2)}`], wt: 0.35 + Math.min(0.35, 5 * Math.abs(b - a)) });
}
/** A szövetségi kormánnyal leginkább ütköző tagállamok (sorszám és mérték), a legerősebbel kezdve. */
export function conflicts(us: UsState, n = 10): [number, number][] {
  return us.st.map((u, i): [number, number] => [i, u.cf]).filter((e) => e[1] > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, n);
}

// ================================================================ a feszültség képe
const onDomain = (pos: readonly number[], dom: number): number => { const ax = DOMAIN_AXES[dom]; return ax[0] * pos[0] + ax[1] * pos[1] + ax[2] * pos[2] + ax[3] * pos[3]; };
const contest = (p: number): number => 4 * p * (1 - p);
const isParty = (p: PartyId | undefined): p is PartyId => !!p && p !== '?' && p !== '~' && p !== '!';
/** A tagállam kormányzatának szembenállása (`opp`), a kormányzó és a főügyészi hivatal pártjának szembenállása és irányvektora; `leg`: minden pártos kamara többsége szemben áll-e. */
interface Side { opp: number; g: number; ag: number; gp: number[] | null; ap: number[] | null; leg: boolean }
/** A szövetségi kormányzat súlyozott összetétele: [párt irányvektora, súly]. */
function fedSide(us: UsState): [number[], number][] {
  const c = federalControl(us), o: [number[], number][] = [], add = (ids: readonly PartyId[], x: number): void => { const a = ids.filter(isParty); for (const id of a) o.push([party(us, id).pos, x / a.length]); };
  add(c.pres ? [c.pres] : [], W_P); add(c.h, W_C); add(c.s, W_C);
  let s = 0; for (const e of o) s += e[1]; for (const e of o) e[1] /= s; return o;
}
function side(us: UsState, st: number, fed: readonly [number[], number][]): Side {
  const u = us.st[st], pos = new Map<PartyId, [number[], number]>(), of = (p: PartyId): [number[], number] => {
    let e = pos.get(p); if (!e) { const v = statePos(us, st, p); let o = 0; for (const [q, x] of fed) o += x * clamp01((dist(v, q) - OPP0) / OPP1); pos.set(p, (e = [v, o])); } return e;
  };
  const gov = u.off.G, g = gov?.h && isParty(gov.p) ? of(gov.p) : null, agx = u.off.AG, ag = agx ? (agx.h && isParty(agx.p) ? of(agx.p) : null) : g; // ahol nincs választott főügyész, a hivatal a kormányzóé
  let s = 0, t = 0; if (g) { s += W_G * g[1]; t += W_G; }
  let leg = true, n = 0;
  for (const c of u.leg) { const a = c.ctl.filter(isParty); if (!a.length) { if (c.ctl[0] !== '~') leg = false; continue; } let o = 0; for (const p of a) o += of(p)[1] / a.length; s += ((1 - W_G) / u.leg.length) * o; t += (1 - W_G) / u.leg.length; n++; if (o < LEG_OPP) leg = false; }
  return { opp: t > 0 ? s / t : 0, g: g?.[1] ?? 0, ag: ag?.[1] ?? 0, gp: g?.[0] ?? null, ap: ag?.[0] ?? null, leg: leg && n > 0 };
}
/** A hivatal indítéka egy területen: vitatottság × szembenállás (`c`) × az a távolság, amelyet a tagállam szakpolitikája (`d`) és a hivatal pártjának programja (`p`) a szövetségi állástól azonos irányban mutat. */
const motive = (d: number, p: number, c: number): number => (d * p <= 0 ? 0 : c * Math.min(Math.abs(d), Math.abs(p)));
const uName = (st: number): string => stInfo(st).hu;
const gapWhy = (us: UsState, st: number, dom: number): string => `a tagállami szakpolitika ${num(us.st[st].pol[dom], 2)}, a szövetségi ${num(us.fed.pol[dom], 2)} a 0–1 skálán`;
const oppWhy = (o: number): string => `a két kormányzat programjának szembenállása ${num(o, 2)} (0–1)`;
const pwWhy = (us: UsState, dom: number): string => `a szövetségi hatáskör súlya ${num(us.fed.pw[dom], 2)}`;
const fict = (h: Pid | undefined): boolean => !!h && isFict(h);

/** A szövetségi szakpolitika elmozdulásának átvétele; visszaadja az elmozdulást. */
function sync(us: UsState, x: FederalismExt, dom: number): number { const d = us.fed.pol[dom] - x.pol[dom]; if (d === 0) return 0; x.pol[dom] = us.fed.pol[dom]; x.mv[dom] = r4(clamp(x.mv[dom] + d, -1, 1)); return d; }

// ================================================================ a havi lépés
export function stepMonth(w: World, P: FsPorts = PORTS): void {
  const us = usOf(w), x = ext(us), f = us.fed;
  for (let k = 0; k < ND; k++) { x.mv[k] = r4(x.mv[k] * FRESH); sync(us, x, k); }
  if (us.on !== 1) { x.d = []; x.s = []; endDefiance(w, x, 'a szövetségi réteg működése szünetel', P, false); for (const u of us.st) u.cf = r4(u.cf * (1 - CF_EASE)); return; }
  // 1. a feszültség képe és az egységek konfliktusa
  const fed = fedSide(us), S = us.st.map((_, i) => side(us, i, fed)), C = f.pw.map(contest), N = us.st.length, G = new Float64Array(N * ND), A = new Float64Array(N * ND);
  for (let i = 0; i < N; i++) {
    const u = us.st[i], e = S[i], q = u.pol, same = e.ap === e.gp, g = e.gp !== null && e.g > 0, a = !same && e.ap !== null && e.ag > 0, z = u.k === 'state' ? 1 : u.k === 'dc' ? ACT_DC : ACT_TERR; let s = 0;
    for (let k = 0; k < ND; k++) {
      const fk = f.pol[k], d = q[k] - fk, c = C[k]; s += c * Math.abs(d); if (d === 0) continue;
      if (g) G[i * ND + k] = motive(d, onDomain(e.gp!, k) - fk, c * e.g * z);
      if (same) A[i * ND + k] = G[i * ND + k]; else if (a) A[i * ND + k] = motive(d, onDomain(e.ap!, k) - fk, c * e.ag * z);
    }
    const t = clamp01((s * e.opp) / ND / CF_REF + (x.df?.u === u.id ? 0.25 : 0)); u.cf = r4(u.cf + CF_EASE * (t - u.cf));
  }
  stepDefiance(w, x, P);
  closeCauses(w, x, G, A);
  actStates(w, x, S, G, A, P);
  actFederal(w, x, S, G, P);
  toCourt(w, x, S, P);
  for (let k = 0; k < ND; k++) sync(us, x, k); // a saját lépéseink nyomán mozdult szövetségi állás
}

/** Az okafogyottá vált viták és perek lezárása: a kiváltó feszültség a küszöb fele alá esett (kormányváltás, közeledő szakpolitika, mérlegváltozás). */
function closeCauses(w: World, x: FederalismExt, G: Float64Array, A: Float64Array): void {
  const us = usOf(w);
  x.d = x.d.filter((d) => {
    const m = G[d.st * ND + d.dom]; if (m >= T / 2) return true;
    usLog(w, { k: 'fedst', lv: 'S', u: us.st[d.st].id, t: `${uName(d.st)}: a közreműködés megtagadása véget ért (${DOM_HU[d.dom]}).`, why: [`a feszültség ${num(m, 3)}, a fenntartásához ${num(T / 2, 3)} kellene`, gapWhy(us, d.st, d.dom)], wt: 0.3 }); return false;
  });
  x.s = x.s.filter((s) => {
    if (s.c) return us.fed.sc.doc.some((c) => c.id === s.c); // a döntés értesítése ekkorra megérkezett; döntés nélkül lekerült ügy megszűnik
    let n = 0; const moot = (why: string): false => { count(w, 'fs.moot'); usLog(w, { k: 'fedst', lv: 'F', ...(s.by === 'us' ? { u: us.st[s.st].id } : {}), t: `Okafogyottá vált hatásköri per (${DOM_HU[s.dom]}).`, why: [why, `a szövetségi szakpolitika állása ${num(us.fed.pol[s.dom], 2)}`], wt: 0.3 }); return false; };
    if (s.by === 'us') return x.d.some((d) => d.st === s.st && d.dom === s.dom) || moot(`a perelt tagállam ellenállása ${int(w.day - s.d0)} nap alatt megszűnt`);
    let m = 0; for (let i = 0; i < us.st.length; i++) { const v = A[i * ND + s.dom]; if (v >= T / 2 && Math.sign(us.st[i].pol[s.dom] - us.fed.pol[s.dom]) === s.dir) { n++; if (v > m) m = v; } }
    if (n) { s.n = n; if (A[s.st * ND + s.dom] < T / 2) s.st = lead(us, A, s.dom, s.dir); return true; }
    return moot('0 felperes maradt, akinél a feszültség elérné a küszöböt');
  });
}
function lead(us: UsState, A: Float64Array, dom: number, dir: number): number { let b = -1, m = 0; for (let i = 0; i < us.st.length; i++) { const v = A[i * ND + dom]; if (v > m && Math.sign(us.st[i].pol[dom] - us.fed.pol[dom]) === dir) { m = v; b = i; } } return b; }

/** A tagállami oldal: közös keresetek, a közreműködés megtagadása, saját szabályozás. */
function actStates(w: World, x: FederalismExt, S: readonly Side[], G: Float64Array, A: Float64Array, P: FsPorts): void {
  const us = usOf(w), N = us.st.length, cn = new Int32Array(2 * ND), cs = new Float64Array(2 * ND); // felperesek száma és indítékaik összege területenként és irányonként
  for (let i = 0; i < N; i++) if (S[i].ag > 0) for (let k = 0; k < ND; k++) { const v = A[i * ND + k]; if (v >= T) { const j = 2 * k + (us.st[i].pol[k] < us.fed.pol[k] ? 0 : 1); cn[j]++; cs[j] += v; } }
  for (let j = 0; j < 2 * ND; j++) {
    const n = cn[j], k = j >> 1, dir = j & 1 ? 1 : -1, sum = cs[j]; if (!n || x.s.length >= MAX_S || x.s.some((s) => s.dom === k && s.by === 'st')) continue;
    // ugyanarról a szövetségi szabályozásról a legutóbbi rendezés óta csak új elmozdulás ad érdemi okot perre
    const nov = NOVEL0 + (1 - NOVEL0) * clamp01(Math.abs(us.fed.pol[k] - x.ref[k]) / NOVEL), h = SUIT * Math.min(1, n / 10) * Math.min(2, sum / n / T) * nov, r = rngFor(us, 'fs:suit', `${k}:${dir}`, w.day);
    if (!r.bool(h)) continue;
    const st = lead(us, A, k, dir); x.s.push({ by: 'st', st, dom: k, n, dir, d0: w.day, due: w.day + r.int(LOW[0], LOW[1]) }); count(w, 'fs.suit');
    usLog(w, { k: 'fedst', lv: 'F', u: us.st[st].id, t: `Tagállami főügyészi hivatalok keresete a szövetségi szabályozás ellen (${DOM_HU[k]}); a vezető felperes: ${uName(st)}.`, why: [`${int(n)} egység hivatalánál éri el a feszültség a küszöböt`, gapWhy(us, st, k), oppWhy(S[st].ag), `a szövetségi állás a legutóbbi rendezés óta ${pp(us.fed.pol[k] - x.ref[k])} mozdult`], wt: 0.5 });
  }
  // egységenként havonta egyetlen sorsolás: a területek kockázatának összegéből, a terület a kockázatok arányában
  const own = new Float64Array(ND), non = new Float64Array(ND);
  for (let i = 0; i < N; i++) {
    const e = S[i], u = us.st[i]; if (e.g <= 0) continue; let ho = 0, hn = 0, open = -1;
    for (let k = 0; k < ND; k++) {
      own[k] = non[k] = 0; const m = G[i * ND + k]; if (m < T) continue;
      // saját szabályozás: a friss szövetségi elmozdulás a tagállam programjától távolodott, és a törvényhozás is szemben áll
      const mv = x.mv[k]; if (e.leg && Math.abs(mv) >= FRESH_MIN) { const id = onDomain(e.gp!, k); if (mv * (id - us.fed.pol[k]) < 0 && (id - u.pol[k]) * mv < 0) ho += own[k] = OWN * (Math.abs(mv) / 0.05) * room(us, i, k); }
      if (open < 0) { open = 0; for (const d of x.d) if (d.st === i) open++; }
      if (x.d.length < MAX_D && open < MAX_PER && !x.d.some((d) => d.st === i && d.dom === k)) hn += non[k] = NONCO * Math.min(3, m / T) * us.fed.pw[k];
    }
    if (ho <= 0 && hn <= 0) continue; const r = rngFor(us, 'fs:st', u.id, w.day), a = r.f(), b = r.f();
    if (a < ho) {
      const k = pickAt(own, a), id = onDomain(e.gp!, k), q = room(us, i, k), d = clamp(id - u.pol[k], -OWN_STEP * q, OWN_STEP * q);
      if (Math.abs(d) >= 0.005) { count(w, 'fs.own'); P.st(w, i, k, r4(u.pol[k] + d), 'law', [`a szövetségi szakpolitika a közelmúltban ${pp(x.mv[k])} mozdult az ellenkező irányba`, oppWhy(e.g), `a tagállami mozgástér ${num(q, 2)} (0–1)`]); }
    }
    if (b < hn) {
      const k = pickAt(non, b); x.d.push({ st: i, dom: k, d0: w.day }); count(w, 'fs.nonco');
      usLog(w, { k: 'fedst', lv: 'S', u: u.id, t: `${uName(i)}: a tagállami szervek nem működnek közre a szövetségi szabályok végrehajtásában (${DOM_HU[k]}).`, why: [gapWhy(us, i, k), oppWhy(e.g), pwWhy(us, k)], fx: ['a tagállam mozgástere ezen a területen nő'], wt: 0.45 });
    }
  }
}
/** A halmozott kockázatokból a sorsolt szám helye (a szám kisebb az összegnél). */
function pickAt(h: Float64Array, u: number): number { let last = 0; for (let k = 0; k < ND; k++) if (h[k] > 0) { last = k; if ((u -= h[k]) < 0) return k; } return last; }

/** A szövetségi oldal: feltételhez kötött támogatás, kereset a tagállam ellen, hatásköri törvényjavaslatok. */
function actFederal(w: World, x: FederalismExt, S: readonly Side[], G: Float64Array, P: FsPorts): void {
  const us = usOf(w), f = us.fed, out = new Set<FsDispute>();
  for (const d of x.d) {
    const k = d.dom, u = us.st[d.st], m = G[d.st * ND + k]; if (d.d0 === w.day || !f.pres.h) continue; const r = rngFor(us, 'fs:us', `${u.id}:${k}`, w.day), r1 = r.f(), r2 = r.f();
    if (d.con === undefined) {
      if (r1 < CONDH * f.pw[k]) {
        d.con = w.day; count(w, 'fs.cond');
        usLog(w, { k: 'fedst', lv: 'S', u: u.id, t: `${uName(d.st)}: a szövetségi kormány az együttműködéshez köti a terület támogatásait (${DOM_HU[k]}).`, why: [`a tagállam ${int(w.day - d.d0)} napja nem működik közre a végrehajtásban`, pwWhy(us, k), oppWhy(S[d.st].opp)], wt: 0.45 });
      }
    } else {
      // engedés: annál valószínűbb, minél kisebb a tagállam tartaléka és minél gyengébb az indítéka
      const h = YIELD * (1 + 2 * clamp01(1 - u.bud.res / 0.1)) * clamp(1.5 - m / (3 * T), 0.3, 1.5);
      if (r1 < h) {
        out.add(d); count(w, 'fs.yield'); const to = r4(u.pol[k] + clamp(0.3 * (f.pol[k] - u.pol[k]), -STEP_MAX, STEP_MAX)), why = [`${int(w.day - d.con)} napja az együttműködéshez kötött szövetségi támogatások`, `a tagállami tartalék a kiadások arányában ${pct(u.bud.res)}`];
        P.st(w, d.st, k, to, 'fed', why); continue;
      }
    }
    if (x.s.length < MAX_S && !x.s.some((s) => s.by === 'us' && s.st === d.st && s.dom === k)) {
      if (r2 < FSUIT * f.pw[k] * Math.min(2, m / T)) {
        x.s.push({ by: 'us', st: d.st, dom: k, n: 1, dir: f.pol[k] < u.pol[k] ? -1 : 1, d0: w.day, due: w.day + r.int(LOW[0], LOW[1]) }); count(w, 'fs.fsuit');
        usLog(w, { k: 'fedst', lv: 'F', u: u.id, t: `A szövetségi kormány keresete egy tagállami szabályozás ellen (${uName(d.st)}, ${DOM_HU[k]}).`, why: [`a tagállam ${int(w.day - d.d0)} napja nem működik közre a végrehajtásban`, gapWhy(us, d.st, k), pwWhy(us, k)], wt: 0.5 });
      }
    }
  }
  if (out.size) x.d = x.d.filter((d) => !out.has(d));
  // hatásköri törvényjavaslat: csak egységes szövetségi kormányzásnál
  const c = federalControl(us); if (c.divided || !isParty(c.pres)) return; const pos = party(us, c.pres).pos;
  for (let k = 0; k < ND; k++) {
    if (f.msr.some((m) => m.ref === `fs:pre:${k}` || m.ref === `fs:dev:${k}`)) continue;
    const id = onDomain(pos, k); let n = 0, fr = 0;
    for (let i = 0; i < us.st.length; i++) {
      if (G[i * ND + k] >= T) n++; // szemben álló tagállamok
      const a = us.st[i].pol[k] - f.pol[k], b = id - f.pol[k]; if (S[i].gp && S[i].opp < 0.5 && us.st[i].k === 'state' && a * b > 0 && contest(f.pw[k]) * Math.min(Math.abs(a), Math.abs(b)) >= T) fr++; // azonos programú, a szövetségi állásnál előrébb járó tagállamok
    }
    const pre = n >= fr, q = pre ? n : fr; if (q < PROP_N) continue;
    // elvonni ott érdemes, ahol még van tagállami hatáskör, visszaadni ott, ahol van szövetségi
    if (!rngFor(us, 'fs:prop', String(k), w.day).bool(PROP * (q / 25) * (pre ? 1 - f.pw[k] : f.pw[k]))) continue;
    const to = r4(clamp01(f.pol[k] + clamp(id - f.pol[k], -PROP_STEP, PROP_STEP))); if (to === f.pol[k]) continue;
    if (P.propose(w, { k: 'law', t: pre ? `Törvényjavaslat az eltérő tagállami szabályok kizárásáról (${DOM_HU[k]})` : `Törvényjavaslat a hatáskör tagállami visszaadásáról (${DOM_HU[k]})`, by: c.pres, dom: k, to, wt: 0.55, ref: `fs:${pre ? 'pre' : 'dev'}:${k}`,
      why: [pre ? `${int(n)} szemben álló tagállam szabályozása tér el érdemben a szövetségitől` : `${int(fr)} azonos programú tagállam jár előrébb a szövetségi szabályozásnál`, pwWhy(us, k), 'az elnöki tisztség és a két kamara többsége 1 párté'] })) count(w, pre ? 'fs.pre' : 'fs.dev');
  }
}

/** Az alsóbb fokokon lezárult perek felterjesztése; betelt napirendnél a következő hónapban újra megkísérli, amíg az ok fennáll. */
function toCourt(w: World, x: FederalismExt, S: readonly Side[], P: FsPorts): void {
  const us = usOf(w);
  for (const s of x.s) {
    if (s.c || s.due > w.day) continue; const u = us.st[s.st], k = s.dom, st = s.by === 'st';
    const q: Omit<UsCase, 'id' | 'd0' | 'due'> = { k: 'fed', from: u.id, dom: k, dir: s.dir, ref: st ? `fs:us:${k}` : `fs:st:${u.id}:${k}`,
      t: st ? `Tagállamok a szövetségi kormány ellen – hatáskör (${DOM_HU[k]})` : `A szövetségi kormány egy tagállam ellen – hatáskör (${uName(s.st)}, ${DOM_HU[k]})`,
      why: [`az alsóbb fokú eljárás ${int(w.day - s.d0)} napig tartott`, st ? `${int(s.n)} egység a felperesi oldalon` : `a perelt tagállam konfliktusa a szövetségi kormánnyal ${num(u.cf, 2)} (0–1)`, gapWhy(us, s.st, k), oppWhy(st ? S[s.st].ag : S[s.st].g)] };
    const c = P.petition(w, q); if (c) { s.c = c.id; count(w, 'fs.case'); }
  }
}

// ================================================================ törvények és ítéletek
/** Törvény hatása a mérlegre: hatáskört elvonó vagy visszaadó törvénynél rögzített, másnál a szövetségi szabályozás kiterjedésének változásából. */
export function onLaw(w: World, m: UsMeasure): void {
  const us = usOf(w), x = ext(us); if (m.res !== 'law' || m.dom === undefined || !(m.dom >= 0 && m.dom < ND)) return;
  const k = m.dom, a = x.pol[k], d = sync(us, x, k), b = us.fed.pol[k];
  if (m.ref?.startsWith('fs:pre:') || m.ref?.startsWith('fs:dev:')) {
    const s = m.ref.startsWith('fs:pre:') ? 1 : -1; x.md[k] = r4(clamp01(x.md[k] + s * PRE_MD));
    shift(w, k, s * PRE_SHIFT, [s > 0 ? 'törvény zárja ki az eltérő tagállami szabályokat' : 'törvény adja vissza a szabályozást a tagállamoknak', `a kizáró előírások súlya ${num(x.md[k], 2)} (0–1)`]); return;
  }
  const ext1 = SCOPE[k] < 0 ? -d : Math.abs(b - 0.5) - Math.abs(a - 0.5), y = ext1 * (LAW_A + LAW_B * m.wt); if (Math.abs(y) < MIN_SHIFT) return;
  shift(w, k, y, [`szövetségi törvény ${pp(d)} mozdította a szakpolitikát`, `a törvény a szövetségi szabályozást ${y > 0 ? 'bővítette' : 'szűkítette'}, jelentősége ${num(m.wt, 2)} (0–1)`]);
}

/** Hatásköri ítélet: a mérleg a döntés irányába mozdul, a vesztes fél szakpolitikája közeledik, vagy – kizárólag kitalált döntő tisztségviselőnél – nyílt megtagadás következhet. */
export function onRuling(w: World, id: string, P: FsPorts = PORTS): void {
  const us = usOf(w), x = ext(us), i = x.s.findIndex((s) => s.c === id);
  if (i < 0) { // más modul ügye: csak a mérleg mozdul, a szakpolitikai következményt a tulajdonosa viszi át
    const q = rulingOf(us, id); for (let k = 0; k < ND; k++) sync(us, x, k);
    if (q?.fed && q.dom !== undefined && !q.c.ref?.startsWith('fs:')) shift(w, q.dom, q.fed * RUL.other, [`a Legfelsőbb Bíróság döntése a ${q.fed > 0 ? 'szövetségi' : 'tagállami'} hatáskört erősíti 1 ügyben`, `az eljárás a bíróság előtt ${int(w.day - q.c.d0)} napig tartott`]);
    return;
  }
  const dec = us.fed.sc.dec.find((d) => d.id === id); if (!dec) return;
  const s = x.s[i], k = s.dom, won = dec.out > 0, f = us.fed, u = us.st[s.st]; x.s.splice(i, 1); count(w, `fs.rul.${s.by}.${won ? 'won' : 'lost'}`);
  // a döntés rögzíti a jogi helyzetet: ugyanarról a szabályozásról újabb per csak további elmozdulás után éri meg
  const why = [s.by === 'st' ? `a Legfelsőbb Bíróság ${int(s.n)} egység keresetét ${won ? 'helyben hagyta' : 'elutasította'}` : `a Legfelsőbb Bíróság a szövetségi kormány keresetét ${won ? 'helyben hagyta' : 'elutasította'}`, `az eljárás ${int(w.day - s.d0)} napig tartott`];
  if (s.by === 'st') {
    shift(w, k, won ? -RUL.usWon : RUL.usLost, why);
    if (won) {
      let sum = 0, n = 0; for (const v of us.st) if (Math.sign(v.pol[k] - f.pol[k]) === s.dir) { sum += v.pol[k]; n++; }
      const to = n ? r4(f.pol[k] + clamp(CUT_US * (sum / n - f.pol[k]), -STEP_MAX, STEP_MAX)) : f.pol[k];
      if (to !== f.pol[k] && !defy(w, x, id, 'US', 'P', f.pres.h, k, to, partyRad(us, -1, f.pres.p), Math.abs(sum / Math.max(1, n) - f.pol[k]))) { P.fed(w, k, to, 'court', why); sync(us, x, k); }
    }
    x.ref[k] = f.pol[k]; return;
  }
  shift(w, k, won ? RUL.stWon : -RUL.stLost, why);
  const d = x.d.find((e) => e.st === s.st && e.dom === k);
  if (!won) { if (d) delete d.con; return; } // a feltételek jogalapja is megszűnt
  const gap = f.pol[k] - u.pol[k], to = r4(u.pol[k] + clamp(CUT_ST * gap, -STEP_MAX, STEP_MAX)), g = u.off.G;
  if (to === u.pol[k]) return;
  if (d && defy(w, x, id, u.id, 'G:' + u.id, g?.h ?? '', k, to, partyRad(us, s.st, g?.p ?? ''), Math.abs(gap))) return;
  if (d) x.d = x.d.filter((e) => e !== d); P.st(w, s.st, k, to, 'court', why);
}

/** A párt hajlama a normaszegésre 0…1: radikalizmus és alacsony jogállami elkötelezettség átlaga (tagállami szervezetnél a saját áramlatösszetételéből). */
function partyRad(us: UsState, st: number, p: PartyId | ''): number { if (!isParty(p)) return 0.4; const y = st >= 0 ? stateSty(us, st, p) : party(us, p).sty; return clamp01((y[2] + 1 - y[3]) / 2); }
/** Az ítélet nyílt megtagadása. Valós, betöltetlen vagy nem dokumentált döntő tisztségviselőnél a kockázat nulla; egyszerre egy ilyen helyzet állhat fenn. */
function defy(w: World, x: FederalismExt, id: string, u: string, of: OfficeKey, h: Pid, dom: number, to: number, rad: number, gap: number): boolean {
  const us = usOf(w); if (!fict(h) || x.df) return false;
  if (!rngFor(us, 'fs:defy', id, w.day).bool(defyHazard(h, rad, gap))) return false;
  const sev = r4(clamp(0.3 + 0.4 * rad + 0.5 * gap, 0.2, 0.9)), why = [`a végre nem hajtott döntés ${num(gap, 2)} szakpolitikai távolságot érint`, `a kormányzó párt radikalizmusának és jogállami távolságának mutatója ${num(rad, 2)} (0–1)`];
  x.df = { u, of, h, sev, d0: w.day, dom, to, dir: to < (u === 'US' ? us.fed.pol[dom] : us.st[stOf(u)].pol[dom]) ? -1 : 1, why }; count(w, 'fs.defy');
  usLog(w, { k: 'crisis', lv: u === 'US' ? 'F' : 'S', u, t: `${u === 'US' ? 'A szövetségi végrehajtó hatalom' : uName(stOf(u))}: egy bírósági döntés végrehajtásának nyílt megtagadása (${DOM_HU[dom]}).`, why, wt: 0.95 });
  note(w, 'crisis', 'court:' + of); return true;
}
/** A megtagadás esélye egy ítélet után (a tesztek is ezt nézik). */
export const defyHazard = (h: Pid, rad: number, gap: number): number => (fict(h) ? DEFY * rad * clamp01(gap / 0.2) : 0);
function stepDefiance(w: World, x: FederalismExt, P: FsPorts): void {
  const us = usOf(w), q = x.df; if (!q) return; const h = q.of === 'P' ? us.fed.pres.h : us.st[stOf(q.u)].off.G?.h ?? '';
  if (h !== q.h) endDefiance(w, x, `a döntő tisztséget a megtagadás ${int(w.day - q.d0)}. napjára más tölti be`, P, true);
  else {
    const c = complyChance(us, q, w.day); if (rngFor(us, 'fs:comply', q.u, w.day).bool(c.p)) endDefiance(w, x, [`a döntést ${int(w.day - q.d0)} nap után végrehajtják; a feladás havi esélye ${pct(c.p, 0)} volt`, `a hivatal megítélése ${num(c.ap, 0)} pont, a bíróságé ${pct(c.trust, 0)}`, `a törvényhozás kamaráinak ${pct(c.leg, 0)}-ában szemben álló többség; az ügy súlyossága ${num(q.sev, 2)} (0–1)`], P, true);
  }
}
/** A megtagadás feladásának havi esélye és az azt adó állapot: a hivatal megítélése, a bíróság megítélése és a szemben álló többségű kamarák aránya. */
export function complyChance(us: UsState, q: FsDefiance, day: number): { p: number; ap: number; trust: number; leg: number } {
  const fed = q.u === 'US', st = fed ? -1 : stOf(q.u), me = fed ? us.fed.pres.p : us.st[st].off.G?.p ?? '', ap = fed ? approval(us) : us.st[st].ap, B = fed ? [us.fed.ctl.h, us.fed.ctl.s] : us.st[st].leg.map((c) => c.ctl).filter((c) => c[0] !== '~');
  let n = 0; for (const c of B) if (c.length && !c.includes(me)) n++; const leg = B.length ? n / B.length : 0, t = trust(us);
  return { p: expit(COMPLY.base + COMPLY.ap * clamp(50 - ap, -25, 35) + COMPLY.leg * leg + COMPLY.trust * (t - 0.5) - COMPLY.sev * (q.sev - 0.5) + COMPLY.time * Math.min(3, (day - q.d0) / 365.25)), ap, trust: t, leg };
}
function endDefiance(w: World, x: FederalismExt, cause: string | string[], P: FsPorts, apply: boolean): void {
  const q = x.df; if (!q) return; delete x.df; const why = typeof cause === 'string' ? [cause] : cause, us = usOf(w), st = q.u === 'US' ? -1 : stOf(q.u);
  usLog(w, { k: 'crisis', lv: st < 0 ? 'F' : 'S', u: q.u, t: `${st < 0 ? 'A szövetségi végrehajtó hatalom' : uName(st)}: véget ért a bírósági döntés megtagadása (${DOM_HU[q.dom]}).`, why, wt: 0.8 });
  note(w, 'crisis', 'end:court'); if (!apply) return;
  // a végrehajtás csak közelíthet a döntés szerinti álláshoz: ha a szakpolitika időközben átlépett rajta, nincs mit végrehajtani
  const now = st < 0 ? us.fed.pol[q.dom] : us.st[st].pol[q.dom]; if ((q.to - now) * q.dir < 0.0005) return;
  if (st < 0) { P.fed(w, q.dom, q.to, 'court', why); sync(us, x, q.dom); x.ref[q.dom] = us.fed.pol[q.dom]; } else { x.d = x.d.filter((d) => !(d.st === st && d.dom === q.dom)); P.st(w, st, q.dom, q.to, 'court', why); }
}

// ================================================================ események
on('init', 'federalism', (w) => { const us = usOf(w); us.fed.pw = [...BASE]; for (const u of us.st) u.cf = 0; (us.x ??= {}).federalism = fresh(us); });
on('load', 'federalism', (w) => { const us = usOf(w); if (us.fed.pw.length !== ND) us.fed.pw = [...BASE]; if (!us.x?.federalism) (us.x ??= {}).federalism = fresh(us); });
on('month', 'federalism', (w) => stepMonth(w));
on('law', 'federalism', (w, key) => { const m = measure(usOf(w), key); if (m) onLaw(w, m); });
on('ruling', 'federalism', (w, key) => onRuling(w, key));
/** Évente: a mérleg és a kizáró előírások súlya a kezdőérték felé tart (új döntések nélkül nincs tartós központosítás vagy visszaadás). Folyamatos háttérmozgás, külön bejegyzés nélkül. */
on('year', 'federalism', (w) => { const us = usOf(w), x = ext(us), p = us.fed.pw; for (let k = 0; k < ND; k++) { p[k] = r4(p[k] + BACK * (BASE[k] - p[k])); x.md[k] = r4(x.md[k] * (1 - BACK)); } });

checker('federalism:state', (_w, us, bad) => {
  const x = us.x?.federalism; if (us.fed.pw.length !== ND || us.fed.pw.some((v) => !(v >= PW_MIN && v <= PW_MAX))) bad('hibás hatásköri mérleg: ' + us.fed.pw.join(', '));
  for (const u of us.st) if (!(u.cf >= 0 && u.cf <= 1)) bad(`${u.id}: hibás konfliktusmérték (${u.cf})`);
  if (!x) return bad('hiányzó saját állapot');
  for (const [n, a, lo] of [['pol', x.pol, 0], ['mv', x.mv, -1], ['ref', x.ref, 0], ['md', x.md, 0]] as const) if (a.length !== ND || a.some((v) => !(v >= lo && v <= 1))) bad(`hibás oszlop: ${n}`);
  if (x.d.length > MAX_D || x.s.length > MAX_S) bad(`túl sok vita vagy per (${x.d.length}, ${x.s.length})`);
  const seen = new Set<string>(); for (const d of x.d) { const k = `${d.st}:${d.dom}`; if (seen.has(k) || !us.st[d.st] || !(d.dom >= 0 && d.dom < ND)) bad('hibás vagy ismétlődő vita: ' + k); seen.add(k); }
  for (const s of x.s) if (!us.st[s.st] || !(s.dom >= 0 && s.dom < ND) || !(s.n >= 1)) bad('hibás per: ' + JSON.stringify(s));
});
checker('federalism:norm', (_w, us, bad) => { const q = us.x?.federalism?.df; if (q && !isFict(q.h)) bad(`${q.of}: bírósági döntés megtagadása nem kitalált tisztségviselőnél`); });
