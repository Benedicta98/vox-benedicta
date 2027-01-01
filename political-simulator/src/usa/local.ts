/**
 * Helyi kormányzás: megyék, városok és iskolakörzetek költségvetése és rendeletei, a polgármester és a tanács viszonya a nagyvárosokban, a helyi és a tagállami hatalom ütközése
 * (felülírt helyi rendeletek az önkormányzati önállóság szabálya szerint), helyi népszavazások (kötvény, adó, alapokmány, visszahívás – ez utóbbi csak kitalált tisztségviselő ellen),
 * az iskolaszékek körüli feszültség.
 * A nagyvárosok állapota városonként tárolt; a megyéké, a közép- és kisvárosoké és az iskolakörzeteké tömörített oszlopokban (egy lépés oszloponként egy kibontás és egy visszaírás).
 *
 * Írt mezők: `us.loc.city[].fin` (`pol`, `bal`, `debt`, `ap`, `cf`; cols.ts: cityFin), `us.loc.t2.fis`, `us.loc.sb.fis`, `us.loc.sb.ten`, `us.cty.fis`, `us.cty.pol`, `us.loc.refs`.
 * Események: `init`, `month`, `year`, `due:ballot` (helyi kulcsok), `seated` (M kulcsok).
 *
 * Kiegészítések:
 *  - `load`: a saját állapot pótlása (`us.x.local`).
 *  - Havonta a nagyvárosok költségvetése és a polgármesteri hivatal megítélése lép, negyedévente (tagállamonként eltolva) a rendeleteik iránya és a tagállammal való konfliktusuk; a tömörített oszlopok
 *    évente egyszer, a pénzügyi év egészére számolt (simított) gazdasági és támogatási jelből.
 *  - A tagállami felülírás egész tagállamra szóló törvény egy rendeleti területen: feltétele az egységes tagállami kormányzás, vele ellentétes városvezetés, a küszöbnél távolabbi városi rendeletek
 *    és a gyenge önkormányzati önállóság. A törvényt később a vele ellentétes összetételű egységes kormányzat helyezheti hatályon kívül. A kezdőnapon hatályos ilyen törvényeket az adatcsomag nem közli.
 *  - A népszavazás a követett területi egységek kérdéseit fedi (nagyváros, százezer lakos feletti megye, nagy iskolakörzet); a kisebb egységeké az éves költségvetési lépésben összesítve jelenik meg.
 *  - Az `sb.ten` a kezdőnapon és utána is modellbecslés; a pénzügyi oszlopok kezdőértéke a dokumentált 2022-es (iskolakörzetnél 2024-es) pénzügyi adatból képzett becslés, adat híján semleges.
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, UNKNOWN, type Pid, type UsCity, type UsState } from './types.ts';
import { partyAt, ABSENT, EMPTY, F_AP, F_BAL, F_CF, F_DEBT, NONPART, chOf, cityFin, decQ, encQ, finRead, finText, getQ } from './cols.ts';
import { rngFor, type Basis, clamp, clamp01, dec2, enc2, expit, keys, logit, r4, r4s, usOf, usRng, yearOf } from './util.ts';
import { ymd } from '../core/calendar.ts';
import { dexp, dpow } from '../core/dmath.ts';
import { DC, OF, USPS } from './office.ts';
import { on } from './hooks.ts';
import { checker } from './check.ts';
import { count, num, pct, pp, usLog } from './log.ts';
import { nextDue, schedule, unschedule } from './calendar.ts';
import { electionDay, stNum } from './rules.ts';
import { electOf, holder, vacate } from './seats.ts';
import { isFict, ownPos, person } from './people.ts';
import { polarisation, statePos } from './parties.ts';
import { DOMAIN_AXES, leanLayer, nudge, questionYes } from './voters.ts';
import { localElectionDay } from './elect-local.ts';
import { countyAreaCol, countyAreaFinanceQuality, countyCols, leanCountyLogit, mayorRows, placeCol, placeCount, placeFinance, placeFinanceQuality, placeFinanceYear, placeLean, placeOwnPop, placeProfiledCount, placeTierCount, schoolCol, schoolCount, stFinLocal } from './data.ts';

export type RefKind = 'bond' | 'tax' | 'charter' | 'recall';
/** Kiírt helyi népszavazás: azonosító → területi egység, fajta, a kérdés szövege, a szavazás napja, okok; visszahívásnál a hivatalban lévő (mindig kitalált) személy. */
interface Pend { u: string; k: RefKind; t: string; d: number; why: string[]; h?: Pid }
/**
 * A gazdasági jelek egysége százalék (így a lassú simítás a négy tizedes kerekítésben sem vész el).
 * `g`: az országos növekedés megszokott üteme (hosszú simítás); `e`: tagállamonként a helyi adóalap növekedésének eltérése a megszokottól (simított); `a`: a tagállami támogatás eltérése a megszokottól (simított);
 * `b`: a tagállami kiadás megszokott szintje (a GDP arányában, hosszú simítás); `p`: a nagyvárosok választóinak megoszlása a `top` első pártjának javára (városonként 2 karakter, 0…1), az év elején mérve;
 * `pe`: hatályos felülíró törvények [tagállam, rendeleti terület, a hatálybalépés napja, az elfogadó párt]; `ch`: az alapokmány-módosításokkal szerzett többletönállóság városonként; `rq`: kiírt népszavazások; `n`: számláló;
 * `sum`: a folyamatban lévő szavazási nap külön be nem jegyzett kérdései [nap, szám, elfogadott, az igen arányok összege] – az utolsó kérdés után egy közös bejegyzés készül belőle.
 */
export interface LocalExt { g: number; e: number[]; a: number[]; b: number[]; p: string; top: PartyId; pe: [number, number, number, PartyId][]; ch: Record<number, number>; rq: Record<string, Pend>; n: number; sum?: [number, number, number, number] }
declare module './types.ts' {
  interface UsExt {
    local?: LocalExt;
  }
}

// ================================================================ paraméterek (modellfeltevések)
/** A nagyvárosok négy rendeleti területe a `UsCity.pol` sorrendjében (0 = baloldali/nyitott, 1 = jobboldali/szigorú pólus). */
export const CITY_DIMS = ['safety', 'housing', 'tax', 'services'] as const;
export const CITY_DIMS_HU: readonly string[] = ['közbiztonság', 'lakhatás és fejlesztés', 'helyi adók', 'városi szolgáltatások'];
/** A rendeleti területek vetítése a 12 szakpolitikai területre [terület, súly] (modellfeltevés): így a városi, a tagállami és a pártprogram szerinti állás ugyanazon a skálán hasonlítható össze. */
const DIM_DOM: readonly (readonly (readonly [number, number])[])[] = [
  [[9, 0.6], [6, 0.2], [8, 0.2]], // közbiztonság: igazságszolgáltatás, fegyverek, bevándorlás
  [[5, 0.5], [11, 0.3], [4, 0.2]], // lakhatás és fejlesztés: környezet, polgári jogok, munkaügy
  [[0, 1]], // adók
  [[1, 0.5], [4, 0.3], [2, 0.2]], // szolgáltatások: szociális ellátás, munkaügy, egészségügy
];
const DIM_AX: readonly number[][] = DIM_DOM.map((d) => [0, 1, 2, 3].map((a) => d.reduce((s, [k, w]) => s + w * DOMAIN_AXES[k][a], 0)));
/** A polgármester súlya a városi döntésekben a kormányzati forma szerint: polgármester és tanács; tanács és városigazgató; nincs adat (modellfeltevés: a forma dokumentált, a súlynak nincs mércéje a csomagban). */
const MAYOR_W = { m: 0.55, x: 0.55, c: 0.25, other: 0.4 } as const;
/** A kitalált polgármester saját irányának súlya a pártjáéval szemben. Valós polgármester mögött mindig csak a pártprogram áll. Modellfeltevés. */
const OWN_W = 0.35;
/** A városvezetés programjának súlya a választók átlagával szemben, és a rendeletek közelítése a célhoz évente; megosztott városvezetésnél ennyiszerese (modellfeltevések). */
const GOV_W = 0.6, POL_RATE = 0.22, POL_DIV = 0.5;
/** A megyei rendeletek közelítése a célhoz évente; a megyei testület súlya a választókéval szemben (modellfeltevés). */
const CTY_RATE = 0.2, CTY_GOV = 0.55;
/** A növekedési jel simítása havonta (≈ egy év: a helyi adók, főként a vagyonadó, késve követik a gazdaságot), a támogatásé (≈ fél év), és a megszokott szintek hosszú simítása (≈ 12 év). Modellfeltevések. */
const SIG_E = 0.08, SIG_A = 0.16, SIG_LONG = 0.007;
/** A nagyvárosi költségvetés: a megszokott egyenleg (a beruházások nélkül), a növekedés, a támogatás és a népességváltozás hatása a bevétel arányában, és a kiigazítás éves üteme.
 *  Mérce: a 2022-es dokumentált egyenlegek középső fele −3 … +19% (a rendkívüli szövetségi támogatás évében); visszaesésben egy-két százalékpontos növekedési elmaradás 2–4 pontos hiányt okoz (modellfeltevés). */
const BAL0 = 0.02, BAL_G = 1.5, BAL_PG = 0.8, BAL_TAX = 0.1, BAL_INT = 0.02, BAL_RATE = 0.9, BAL_SD = 0.045;
/** A dokumentált 2022-es pénzügyi alaphelyzet (városi adósság, megyei, kisvárosi és iskolakörzeti egyenleg) halványulásának felezési ideje években: a helyére a saját pálya lép. Modellfeltevés, a tagállami vándorlási többlettel (states.ts: MIG_HALF) azonos nagyságrend; mérce nincs az adatcsomagban. */
const DOC_HALF = 20;
/**
 * Az adósság éves törlesztése, és az új beruházási hitel célszintje. A cél a halványuló dokumentált (2022-es; adat híján a medián) adósság, helyén a város saját pályája: a mai adósság `DEBT_OWN` súllyal (a beruházási tervek tehetetlensége) és a
 * teherbírás szerinti szint, amelyet a bővebb szolgáltatások (`CAP_POL`) és a népességnövekedés (`CAP_PG`) emelnek. `DEBT_SD`: a beruházások egyedi ingadozása évente az adósság arányában. Modellfeltevés; mérce: a dokumentált 2022-es
 * adósság mediánja a bevétel 96%-a, középső fele 53–158% (a saját pályának hosszú távon ezt a szórást kell fenntartania).
 */
const DEBT_PAY = 0.08, DEBT_DEF = 0.96, DEBT_MAX = 6, DEBT_OWN = 0.5, CAP_POL = 2, CAP_PG = 10, DEBT_SD = 0.15;
/** Kiigazítás: ennél nagyobb hiánynál a tanács dönt; az éves esély 10 pontnyi többlethiányonként; legnagyobb egyszeri mérték (modellfeltevések). */
const CUT_AT = -0.07, CUT_RATE = 1.4, CUT_MAX = 0.06;
/** A polgármesteri hivatal megítélése: havi visszatérés, havi zaj, a költségvetés, a növekedés és a választóktól való rendeleti távolság hatása (pontban). Mérce a csomagban nincs: a cél 5–9 pontos szórás 50 körül (modellfeltevés). */
const AP_BACK = 0.07, AP_SD = 1.9, AP_BAL = 55, AP_G = 130, AP_POL = 45, AP_POL0 = 0.06, AP_NEW = 54;
/** Konfliktus: ekkora rendeleti eltérés még nem ütközés; a szintje az eltérésből, a városvezetés és a tagállami kormányzat szembenállásából és az önállóság hiányából; negyedéves közelítés (modellfeltevések). */
const GAP0 = 0.08, CF_K = 3.2, CF_RATE = 0.3, OPP = { full: 1, split: 0.3, same: 0.12 } as const;
/**
 * Felülíró törvény: ennél erősebb önállóságnál nincs; az éves esély alapja teljes nyomásnál; a nyomás telítődése; a megengedett eltérés a törvény után (alap + önállóság szerint); az eltörlés éves esélye
 * ellentétes egységes kormányzatnál. A csomag nem közli a hatályos felülíró törvények számát; az ütem modellfeltevés: néhány törvény évente az egész országban, és egy-egy területen a tagállamok kisebb része.
 */
export const HOME_MAX = 0.8;
const PRE_RATE = 0.3, PRE_FULL = 0.12, BAND0 = 0.05, BAND_H = 0.1, REPEAL = 0.2;
/** A felülírás hatása: a polgármesteri hivatal megítélése az ellenálló városban (pont), és a tagállam hangulatának eltolása a felülíró párttal szemben (log-esély, az érintett népesség arányával). Modellfeltevés. */
const PRE_AP = 3, PRE_ST = 0.02;
/** A tömörített pénzügyi oszlopok (−1…1): éves visszatérés, a szerkezeti (dokumentált pénzügyi adatból becsült) alaphelyzet súlya, a növekedés, a támogatás és a népességváltozás hatása, éves zaj (modellfeltevések). */
const FIS_BACK = 0.45, FIS_BASE = 0.6, FIS_G = 9, FIS_AID = 9, FIS_PG = 6, FIS_SD = 0.08;
/** A helyi költségvetési helyzet saját tehetetlensége: a halványuló dokumentált alaphelyzet helyén a pillanatnyi hatásokon túli állás ekkora része marad meg célként (a tartalékok, a kötelezettségek és az elfogadott adók továbbélése). Modellfeltevés; mérce: a dokumentált kezdőszórás (0,17–0,21) hosszú távon se tűnjön el. */
const FIS_OWN = 0.85;
/** Iskolakörzeti feszültség: alapszint, a körzet és a tagállam oktatáspolitikájának távolsága, a megosztott választóközönség, a költségvetési hiány és az országos figyelem hatása; éves közelítés, zaj (modellfeltevések). */
const TEN0 = 0.08, TEN_GAP = 1.6, TEN_MIX = 0.18, TEN_FIS = 0.25, TEN_NAT = 0.12, TEN_BACK = 0.5, TEN_SD = 0.04, TEN_HIGH = 0.5;
/** Az oktatáspolitika sorszáma a területek között. */
const EDU = 3;
/** Népszavazások éves kiírási esélye: kötvény (alap és a népességnövekedés szerint), adóemelés (a költségvetési feszültség szerint), alapokmány (a konfliktus szerint); város, iskolakörzet, megye. Modellfeltevés: a követett egységekben évente néhány tucat. */
const RQ = { city: { b: 0.02, g: 1, x: 0.08 }, sd: { b: 0.008, g: 0.4, x: 0.05 }, cty: { b: 0.004, g: 0.2, x: 0.03 } } as const, RQ_CH = 0.12, RQ_MAX = 60;
/**
 * Átlagos támogatottság fajtánként. Mérce: az adatcsomag helyi népszavazási eredményt nem közöl; a cél az, hogy a kötvények nagyjából háromnegyede, az adóemelések fele-kétharmada menjen át (modellfeltevés).
 * Az elfogadáshoz egységesen egyszerű többség kell (modellfeltevés: a tagállamonként eltérő minősített többségeket a csomag nem tartalmazza).
 */
const YES = { bond: 0.535, tax: 0.51, charter: 0.53 } as const, YES_AP = 0.3, YES_FIS = 0.06, NEED = 0.5;
/** Az elfogadott kérdések hatása: kötvény (a bevétel arányában), adó (az egyenleg, illetve az oszlop javulása), többletönállóság. Modellfeltevések. */
const BOND = 0.12, TAX = 0.04, TAX_COL = 0.2, BOND_COL = 0.08, CHARTER = 0.1, CHARTER_MAX = 0.3;
/** Visszahívás: a polgármesteri hivatal megítélése ez alatt; éves esély a küszöb alatt 15 ponttal; ennyi nappal a hivatalba lépés után és a következő választás előtt nem írható ki (az elect-state.ts kormányzói rendjével azonos elv). Modellfeltevés. */
const RC_AP = 34, RC_RATE = 0.35, RC_SPAN = 15, RC_FROM = 365, RC_TO = 240, RC_DAYS = 100, RC_BASE = 0.38, RC_SLOPE = 0.011;
/** A szavazásig legalább ennyi nap telik el (a kiírás és a szavazás közti idő; modellfeltevés). */
const LEAD = 75;

// ================================================================ statikus mutatók az adatcsomagból (a világ állapotától függetlenek)
const once = <T>(f: () => T): (() => T) => { let v: T | undefined; return () => (v ??= f()); };
const N1 = once(() => placeTierCount(1));
const citiesBy = once(() => { const o: number[][] = USPS.map(() => []), st = placeCol('st'); for (let i = 0; i < N1(); i++) o[st[i]].push(i); return o; });
const mayorW = once(() => { const o = new Float64Array(N1()).fill(MAYOR_W.other); for (const m of mayorRows()) if (m.place >= 0 && m.place < o.length) o[m.place] = m.form === 'm' || m.form === 'x' ? MAYOR_W.m : m.form === 'c' ? MAYOR_W.c : MAYOR_W.other; return o; });
const npDoc = once(() => { const s = new Set<number>(); for (const m of mayorRows()) if (m.place >= 0 && m.nonpartisan === 1) s.add(m.place); return s; });
/** A város pártállásának becsült eltérése a megyéjétől (log-esély a dokumentált első párt javára). */
const cityOff = once(() => { const L = placeLean().logit, C = leanCountyLogit(), c = placeCol('cty'); return Float64Array.from({ length: N1() }, (_, i) => { const d = L[i] - C[c[i]]; return Number.isFinite(d) ? d : 0; }); });
/** A városra jellemző adósság a bevétel arányában. */
const debt0 = once(() => { const r = placeFinance('rev'), d = placeFinance('debt'); return Float64Array.from({ length: N1() }, (_, i) => (placeFinanceQuality(i) && r[i] > 0 && d[i] >= 0 ? clamp(d[i] / r[i], 0, DEBT_MAX - 1) : DEBT_DEF)); });
const balDoc = (i: number): number | null => { const r = placeFinance('rev')[i], e = placeFinance('exp')[i]; return placeFinanceQuality(i) && r > 0 && e >= 0 ? clamp((r - e) / r, -0.4, 0.4) : null; };
/** Szerkezeti költségvetési alaphelyzet (−1…1, 0 = az országos medián; becslés): a kis városnál a 2022-es egyenlegből (medián 9,6%), adat híján a megyéjéből; megyénél a saját bevétel és a kiadás arányából (medián 58%). */
const base = once(() => {
  const own = countyAreaCol('own'), ex = countyAreaCol('exp'), cty = Float64Array.from(own, (v, i) => (countyAreaFinanceQuality(i) && v >= 0 && ex[i] > 0 ? clamp((v / ex[i] - 0.58) / 0.45, -0.8, 0.8) : 0));
  const pc = placeCol('cty'), n1 = N1(), n12 = placeProfiledCount(), t2 = Float64Array.from({ length: placeCount() - n1 }, (_, j) => { const i = j + n1, b = i < n12 ? balDoc(i) : null; return b === null ? 0.5 * cty[pc[i]] : clamp((b - 0.096) / 0.45, -0.8, 0.8); });
  // iskolakörzet: a folyó kiadás aránya a bevételhez (medián 82%): minél nagyobb, annál kisebb a mozgástér
  const r = schoolCol('rev'), c = schoolCol('cur'), sb = Float64Array.from({ length: schoolCount() }, (_, i) => (r[i] > 0 && c[i] > 0 ? clamp((0.82 - c[i] / r[i]) / 0.2, -0.8, 0.8) : 0));
  return { cty, t2, sb };
});
/** A tagállami támogatás aránya a helyi bevételekben (dokumentált, 2024; országos medián 30%), a területeken a medián. */
const aidShare = once(() => { const r = stFinLocal('rev'), a = stFinLocal('sta'); return Float64Array.from({ length: USPS.length }, (_, s) => (r[s] > 0 && a[s] >= 0 ? a[s] / r[s] : 0.3)); });
const nameOfDim = (d: number): string => CITY_DIMS_HU[d];

// ================================================================ saját állapot
const fresh = (us: UsState): LocalExt => ({ g: 2.1, e: USPS.map(() => 0), a: USPS.map(() => 0), b: us.st.map((u) => r4(100 * u.bud.exp)), p: 'AA'.repeat(us.loc.city.length), top: us.env.top[0], pe: [], ch: {}, rq: {}, n: 0 });
const ext = (us: UsState): LocalExt => { const x = us.x?.local; if (!x) throw new Error('a helyi kormányzás állapota hiányzik (us.x.local)'); return x; };
/** A nagyvárosok választóinak megoszlása: a megyei állás és a város becsült eltérése (évente egyszer, illetve a két országos tömb cseréje után). */
function measure(w: World, cl = leanLayer(w, 'cty')): void {
  const us = usOf(w), x = ext(us), off = cityOff(), c = placeCol('cty'), sg = us.x?.voters?.sg ?? 1, a = new Float64Array(us.loc.city.length);
  for (let i = 0; i < a.length; i++) a[i] = 4095 * expit(logit((1 + cl[c[i]]) / 2) + sg * off[i]); x.p = enc2(a); x.top = us.env.top[0];
}

// ================================================================ közös számítások
type Vec4 = number[];
const toDims = (pos: readonly number[]): Vec4 => { const o: Vec4 = [0, 0, 0, 0]; for (let d = 0; d < 4; d++) { const a = DIM_AX[d]; o[d] = clamp01(a[0] * pos[0] + a[1] * pos[1] + a[2] * pos[2] + a[3] * pos[3]); } return o; };
/** A tagállami szakpolitika a négy rendeleti területre vetítve. */
export function stateDims(us: UsState, st: number): Vec4 { const p = us.st[st].pol, o: Vec4 = [0, 0, 0, 0]; for (let d = 0; d < 4; d++) { const L = DIM_DOM[d]; let s = 0; for (let j = 0; j < L.length; j++) s += L[j][1] * p[L[j][0]]; o[d] = s; } return o; }
const mean4 = (v: readonly number[]): number => (v[0] + v[1] + v[2] + v[3]) / 4;
/** A tagállamot egységesen kormányzó párt ('' = megosztott). Pártonkívüli kamaránál a kormányzó pártja számít. */
function ruling(us: UsState, st: number): PartyId | '' { const u = us.st[st]; if (u.tri) return u.tri; if (u.leg.length && u.leg.every((c) => c.ctl[0] === NONPART)) { const p = u.off.G?.p; return p && p !== UNKNOWN && p !== NONPART ? p : ''; } return ''; }
const govText = (us: UsState, st: number): string => (us.st[st].tri ? 'a kormányzói hivatal és a törvényhozás ugyanazé a párté: egységes kormányzás' : 'a törvényhozás pártonkívüli, a kormányzói hivatal pártja szembenáll a nagyvárosokkal');
/** A tagállami pártszervezetek rendeleti iránya egy lépésen belül megőrizve. */
class Sides {
  private readonly m = new Map<PartyId, Vec4[]>(); private readonly us: UsState;
  constructor(us: UsState) { this.us = us; }
  of(st: number, id: PartyId): Vec4 { let a = this.m.get(id); if (!a) this.m.set(id, (a = [])); return (a[st] ??= toDims(statePos(this.us, st, id))); }
}
const cityMayor = (us: UsState, i: number): { h: Pid; p: PartyId | '' } => { const c = us.loc.city[i]; return c.al ? us.st[DC].off.G ?? c.m : c.m; };
/** A polgármester tömbje: 1 = `top[0]`, 0 = `top[1]`, −1 = egyik sem vagy nem ismert; és a pártja, ha párt áll mögötte (pártonkívüli tisztségnél csak kitalált személyé ismert). */
function mayorSide(us: UsState, i: number): { side: -1 | 0 | 1; id: PartyId | '' } {
  const m = cityMayor(us, i), id = m.p === NONPART ? (isFict(m.h) ? person(us, m.h)?.p ?? '' : '') : m.p === UNKNOWN || !m.h ? '' : m.p; return { side: id === us.env.top[0] ? 1 : id === us.env.top[1] ? 0 : -1, id };
}
/** A tanács helyei: `a`, `b` a két tömbhöz tartozók, `u` a nem ismert vagy egyik tömbhöz sem köthető helyek száma. */
function councilSplit(us: UsState, i: number, c0: string, c1: string): { a: number; b: number; u: number } {
  const p = us.loc.city[i].cs.p, x0 = c0.charCodeAt(0), x1 = c1.charCodeAt(0); let a = 0, b = 0, u = 0; // minden jel egyetlen kódegység
  for (let k = 0; k < p.length; k++) { const ch = p.charCodeAt(k); if (ch === 65 || ch === x0) a++; else if (ch === 66 || ch === x1) b++; else if (ch !== NO_SEAT && ch !== NO_OFFICE) u++; } return { a, b, u };
}
const NO_SEAT = EMPTY.charCodeAt(0), NO_OFFICE = ABSENT.charCodeAt(0);
interface CityView { want: Float64Array; voters: Float64Array; q: number; split: boolean }
/** A `cityView` közös munkatömbjei: a visszaadott kép a következő hívásig érvényes. */
const VIEW: CityView = { want: new Float64Array(4), voters: new Float64Array(4), q: 0, split: false };
/** A városvezetés célja és a választók átlaga a négy területen; `q`: a `top[0]` tömb súlya a döntésben; `split`: a polgármester és a tanács többsége más tömbé. Az ismeretlen tisztségviselő helyén a város választóinak megoszlása áll (becslés). */
function cityView(us: UsState, S: Sides, i: number, st: number, p: number, c0: string, c1: string): CityView {
  const A = S.of(st, us.env.top[0]), B = S.of(st, us.env.top[1]), V = VIEW.voters, W = VIEW.want, wm = mayorW()[i], m = mayorSide(us, i), k = councilSplit(us, i, c0, c1), n = k.a + k.b + k.u;
  const qc = n ? (k.a + k.u * p) / n : p, qm = m.side < 0 ? p : m.side; let M: Vec4 | null = null, o: Vec4 | null = null;
  if (m.id) for (const x of us.par) if (x.id === m.id) { M = S.of(st, m.id); break; }
  const h = cityMayor(us, i).h; if (isFict(h)) { const own = person(us, h); if (own) o = toDims(ownPos(own)); }
  for (let d = 0; d < 4; d++) {
    const v = p * A[d] + (1 - p) * B[d]; V[d] = v; let y = M ? M[d] : v; if (o) y = (1 - OWN_W) * y + OWN_W * o[d];
    W[d] = clamp01(GOV_W * (wm * y + (1 - wm) * (qc * A[d] + (1 - qc) * B[d])) + (1 - GOV_W) * v);
  }
  VIEW.q = wm * qm + (1 - wm) * qc; VIEW.split = m.side >= 0 && k.a !== k.b && (k.a > k.b) !== (m.side === 1); return VIEW;
}
/** Az önkormányzati önállóság a városban: a tagállam szabálya (`home.rule`) és az alapokmánnyal szerzett többlet. */
export function homeOf(w: World, place: number): number { return clamp01(stNum(w, placeCol('st')[place], 'home.rule') + (usOf(w).x?.local?.ch[place] ?? 0)); }
/** A tagállamban felülíró törvénnyel korlátozott rendeleti területek sorszámai. */
export function preempted(us: UsState, st: number): number[] { return (us.x?.local?.pe ?? []).filter((x) => x[0] === st).map((x) => x[1]).sort((a, b) => a - b); }
const bandOf = (home: number): number => BAND0 + BAND_H * home;
/** A megengedett sávba szorított érték a tagállami álláshoz képest. */
const within = (v: number, at: number, band: number): number => clamp(v, at - band, at + band);
const growthOf = (pg: number, yrs: number): number => clamp(pg / Math.max(1, yrs), -0.03, 0.04);

// ================================================================ kezdőállapot
function init(w: World): void {
  const us = usOf(w), x = ((us.x ??= {}).local = fresh(us)), st = placeCol('st'), S = new Sides(us), cl = leanLayer(w, 'cty'), D0 = debt0(), B = base(); measure(w, cl);
  const p = dec2(x.p), [t0, t1] = us.env.top, c0 = chOf(us, t0), c1 = chOf(us, t1), sd = us.st.map((_, s) => stateDims(us, s));
  us.loc.city.forEach((c, i) => {
    // a rendeletek kezdőállása becslés: a városvezetés pártja és a választók szerint, a tagállami szabályozás felé húzva
    const v = cityView(us, S, i, st[i], p[i] / 4095, c0, c1), f = cityFin(c); f.pol = r4s(v.want.map((y, d) => 0.8 * y + 0.2 * sd[st[i]][d])); // a `v` közös munkatömb
    f.bal = r4(balDoc(i) ?? BAL0); f.debt = r4(D0[i]); f.ap = 50; f.cf = 0;
  });
  const C = countyCols(), bd = decQ('cty.bd', us.cty.bd), pol = new Float64Array(C.st.length).fill(0.5), fis = new Float64Array(C.st.length);
  for (let i = 0; i < pol.length; i++) { if (C.gov[i] !== 1) continue; fis[i] = FIS_BASE * B.cty[i]; pol[i] = 0.8 * countyWant(us, S, C.st[i], (1 + cl[i]) / 2, bd[i]) + 0.2 * mean4(sd[C.st[i]]); }
  us.cty.fis = encQ('cty.fis', fis); us.cty.pol = encQ('cty.pol', pol);
  us.loc.t2.fis = encQ('t2.fis', B.t2.map((v) => FIS_BASE * v));
  const sf = B.sb.map((v) => FIS_BASE * v), sst = schoolCol('st'), sc = schoolCol('cty'), nat = salience(us), E = eduSides(us);
  us.loc.sb.fis = encQ('sb.fis', sf); us.loc.sb.ten = encQ('sb.ten', sf.map((f, i) => tension(us, sst[i], (1 + cl[sc[i]]) / 2, f, nat, E[sst[i]])));
}
function countyWant(us: UsState, S: Sides, st: number, p: number, bd: number): number {
  const a = mean4(S.of(st, us.env.top[0])), b = mean4(S.of(st, us.env.top[1])), g = bd === bd ? CTY_GOV * bd + (1 - CTY_GOV) * p : p; return g * a + (1 - g) * b;
}
/** Az iskolaügy országos figyelme 0…1: a két nagy párt programtávolsága (a kezdőnapi ≈ 0,925 skálán). */
const salience = (us: UsState): number => clamp01(polarisation(us) / 1.2);
const eduAt = (pos: readonly number[]): number => { const a = DOMAIN_AXES[EDU]; return a[0] * pos[0] + a[1] * pos[1] + a[2] * pos[2] + a[3] * pos[3]; };
/** Az iskolakörzeti feszültség célértéke az állapotból (0…1). `p`: a megye választóinak megoszlása, `f`: a körzet költségvetési helyzete, `nat`: országos figyelem. */
function tension(us: UsState, st: number, p: number, f: number, nat: number, E: readonly [number, number]): number {
  const own = p * E[0] + (1 - p) * E[1]; return clamp01(TEN0 + TEN_GAP * Math.max(0, Math.abs(own - us.st[st].pol[EDU]) - 0.04) + (TEN_MIX + TEN_NAT * nat) * 4 * p * (1 - p) + TEN_FIS * Math.max(0, -f));
}
/** A két országos tömb tagállami szervezeteinek oktatáspolitikai iránya (lépésenként egyszer számolva). */
const eduSides = (us: UsState): [number, number][] => { const [A, B] = us.env.top; return us.st.map((_, s) => [eduAt(statePos(us, s, A)), eduAt(statePos(us, s, B))]); };

// ================================================================ havi lépés
/** A tagállami támogatás pillanatnyi eltérése a megszokottól (arány): a tagállami kiadás elmaradása a megszokott szinttől, és a késve elfogadott költségvetés miatt visszatartott rész (modellfeltevés). */
const AID_K = 1.2, AID_LATE = 0.03, AID_MAX = 0.3;
function signals(w: World): void {
  const us = usOf(w), x = ext(us), nat = 100 * (w.countries.USA?.eco.growth ?? x.g / 100); x.g = r4(x.g + SIG_LONG * (nat - x.g));
  for (let s = 0; s < us.st.length; s++) {
    const u = us.st[s], exp = 100 * u.bud.exp; if (!(x.b[s] > 0) && exp > 0) x.b[s] = r4(exp);
    const now = x.b[s] > 0 && exp > 0 ? 100 * clamp(AID_K * (exp / x.b[s] - 1) - (u.bud.late ? AID_LATE : 0), -AID_MAX, AID_MAX) : 0;
    if (exp > 0) x.b[s] = r4(x.b[s] + SIG_LONG * (exp - x.b[s]));
    x.e[s] = r4(x.e[s] + SIG_E * (clamp(nat + 100 * u.eco.g - x.g, -12, 12) - x.e[s])); x.a[s] = r4(x.a[s] + SIG_A * (now - x.a[s]));
  }
}
/** Nulla átlagú, `sd` szórású háromszög-eloszlású zaj: két egyenletes szám összege (évente több tízezer húzás, a normális eloszlás gyökei és logaritmusai nélkül; a tartománya korlátos). */
const noise = (R: { f(): number }, sd: number): number => sd * 2.4495 * (R.f() + R.f() - 1);
const pcts = (v: number): string => (v >= 0 ? '+' : '−') + num(Math.abs(v)) + '%';

/** A dokumentált alaphelyzet megmaradó súlya a kezdőnap után `yrs` évvel. */
const docWeight = (yrs: number): number => dpow(0.5, Math.max(0, yrs) / DOC_HALF);
function month(w: World): void {
  const us = usOf(w), x = ext(us); signals(w); if (x.top !== us.env.top[0]) measure(w);
  const R = usRng(w, 'us:local'), st = placeCol('st'), pop = placeOwnPop(), aid = aidShare(), D0 = debt0(), yrs = (w.day - us.d0) / 365.25, kD = docWeight(yrs), dt = 1 / 12, m = ymd(w.day).m, V = FIN; let lim: number[][] | null = null;
  for (let i = 0; i < us.loc.city.length; i++) {
    const c = us.loc.city[i]; load(i, c.fin, V); const s = st[i], e = x.e[s] / 100, a = (aid[s] * x.a[s]) / 100, pg = growthOf(c.pg, yrs), bal0 = V[F_BAL], dbt = V[F_DEBT];
    // egyenleg: a bevétel a növekedést, a támogatást és a népességet követi; az alacsonyabb adó rontja, a szűkebb szolgáltatás javítja; a kamat a rendes szint fölötti adósság után
    const ref = kD * D0[i] + (1 - kD) * DEBT_DEF, cap = DEBT_DEF * clamp(1 + CAP_POL * (0.5 - V[3]) + CAP_PG * pg, 0.4, 2), aim = kD * D0[i] + (1 - kD) * (DEBT_OWN * dbt + (1 - DEBT_OWN) * cap);
    const to = BAL0 + BAL_G * e + a + BAL_PG * pg + BAL_TAX * (V[3] - V[2]) - BAL_INT * (dbt - ref);
    let bal = bal0 + BAL_RATE * dt * (to - bal0) + noise(R, BAL_SD * 0.2887), debt = dbt + dt * (DEBT_PAY * (aim - dbt) - 0.5 * bal + 0.5 * BAL0 - dbt * clamp(e + pg, -0.05, 0.05)) + dbt * noise(R, DEBT_SD * 0.2887);
    const tight = CUT_AT - bal; let hit = 0;
    if (tight > 0 && R.f() < CUT_RATE * dt * clamp(tight / 0.1, 0.2, 2)) { hit = Math.min(CUT_MAX, tight + 0.03); lim ??= us.st.map((_, z) => preempted(us, z)); bal += austerity(w, i, hit, bal, lim[s].includes(2)); debt = Math.max(0, debt); finRead(c.fin, V); /* a kiigazítás a rendeletek irányát is elmozdította */ }
    // a hivatal megítélése: költségvetés, növekedés (a rendeleti távolság hatása a negyedéves lépésben)
    const ap = V[F_AP]; if (c.al) V[F_AP] = r4(clamp(us.st[DC].ap, 0, 100)); else V[F_AP] = r4(clamp(ap + AP_BACK * (50 + AP_BAL * clamp(bal - BAL0, -0.2, 0.2) + AP_G * clamp(e, -0.06, 0.06) - ap) + noise(R, AP_SD) - 60 * hit, 5, 95));
    V[F_BAL] = r4(clamp(bal, -0.5, 0.5)); V[F_DEBT] = r4(clamp(debt, 0, DEBT_MAX)); const low = V[F_AP] < RC_AP; c.fin = store(i, V);
    if (low && !c.al) recallTry(w, i, R.f());
  }
  // rendeletek, konfliktus és felülírás: negyedévente, a tagállamok harmada havonta
  const S = new Sides(us), p = dec2(x.p), [t0, t1] = us.env.top, c0 = chOf(us, t0), c1 = chOf(us, t1);
  for (let s = m % 3; s < us.st.length; s += 3) if (citiesBy()[s].length) quarter(w, S, s, p, c0, c1, pop);
}
/** Az éppen lépő város mutatói (cols.ts: finRead). Közös munkatömb: csak a havi és a negyedéves lépés használja, egy városon belül; a `cityFin` függvényein át író segédek után újra kell olvasni. */
const FIN = new Float64Array(8);
/** Városonként a legutóbb visszaírt szöveg és a kibontott értékei: csak akkor érvényes, ha a szöveg azonos (tiszta függvény, így világok között is helyes; legfeljebb városonként egy). */
const LAST: string[] = [], VALS: Float64Array[] = [];
function load(i: number, s: string, o: Float64Array): void { if (LAST[i] === s) o.set(VALS[i]); else finRead(s, o); }
/** Visszaírás: a tárolt értékek a szövegbe írt (négy tizedesre kerekített) értékek; a hívó minden mezőt `r4` alakban ad. */
function store(i: number, o: Float64Array): string { const s = finText(o); while (VALS.length <= i) { LAST.push(''); VALS.push(new Float64Array(8)); } LAST[i] = s; VALS[i].set(o); return s; }

/** Egy városi rendeleti terület elmozdítása; a tagállami törvénnyel korlátozott területen a megengedett sávon belül. */
function turn(w: World, i: number, d: number, by: number): void {
  const us = usOf(w), c = us.loc.city[i], f = cityFin(c), s = placeCol('st')[i], v = clamp01(f.pol[d] + by); f.setPol(d, r4(!c.al && preempted(us, s).includes(d) ? within(v, stateDims(us, s)[d], bandOf(homeOf(w, i))) : v));
}
/** Egy rendeleti kezdeményezés legnagyobb elmozdulása (0–1 skálán; modellfeltevés, mérce nincs; megegyezik a tagállami javaslatokéval, career.ts: BILL.own) és a még érdemi változás. */
const STEER = 0.06, STEER_MIN = 0.005;
/** A párt programjának és a városnak az állása egy rendeleti területen (`id`: '' a városvezetés mai rendelete). */
export function ordinanceAt(us: UsState, place: number, d: number, id: PartyId | ''): number { return id ? toDims(statePos(us, placeCol('st')[place], id))[d] : cityFin(us.loc.city[place]).pol[d]; }
/** Ahová a kezdeményezés a rendeletet vinné: a `to` cél felé legfeljebb egy lépéssel, a felülíró tagállami törvény sávján belül. */
export function ordinanceGoal(w: World, place: number, d: number, to: number): number {
  const us = usOf(w), a = ordinanceAt(us, place, d, ''), s = placeCol('st')[place], v = clamp01(a + clamp(to - a, -STEER, STEER)); return r4(!us.loc.city[place].al && preempted(us, s).includes(d) ? within(v, stateDims(us, s)[d], bandOf(homeOf(w, place))) : v);
}
/** A tanácstag szavazatának érzékenysége arra, hogy a javaslat közelebb viszi-e a rendeletet a tömbje irányához (log-esély; modellfeltevés, mérce nincs; ugyanaz az érték, mint a tagállami kamaráknál, career.ts: VOTE_K). */
const ORD_K = 30;
/**
 * A tanács szavazása egy rendeleti kezdeményezésről: a tagok a tömbjük (pártjuk) tagállami programja szerint döntenek; ahol a hely pártállása nem ismert vagy a tag független, ott a két tömb a város választóinak megoszlása szerinti
 * eséllyel áll mögötte (mint a `cityView` számításában). Csak az összesített számok jönnek létre.
 */
export function ordinanceVote(w: World, place: number, d: number, to: number): { yes: number; no: number; ok: boolean } {
  const us = usOf(w), a = ordinanceAt(us, place, d, ''), x = ordinanceGoal(w, place, d, to), [t0, t1] = us.env.top, p = dec2(ext(us).p)[place] / 4095, q = (id: PartyId): number => { const y = ordinanceAt(us, place, d, id); return expit(ORD_K * (Math.abs(y - a) - Math.abs(y - x))); }, by = new Map<string, number>(); let yes = 0, n = 0;
  for (const ch of us.loc.city[place].cs.p) if (ch !== EMPTY && ch !== ABSENT) { n++; by.set(ch, (by.get(ch) ?? 0) + 1); }
  for (const [ch, m] of [...by].sort((u, v) => (u[0] < v[0] ? -1 : 1))) { const at = partyAt(us, ch), id = ch === 'A' ? t0 : ch === 'B' ? t1 : at.k === 'party' ? at.id : '', z = id ? q(id) : p * q(t0) + (1 - p) * q(t1); yes += clamp(Math.round(m * z + rngFor(us, 'local.rendelet', `${place}/${d}/${ch}`, w.day).n(0, Math.sqrt(m * z * (1 - z)))), 0, m); }
  return { yes, no: n - yes, ok: n > 0 && 2 * yes > n };
}
/** Egy nagyváros rendeletének elmozdítása a városvezetés kezdeményezésére (a tanács szavazatáról a hívó gondoskodik); a negyedéves lépés onnan húzza vissza a városvezetés és a választók szokásos egyensúlya felé. Hamis, ha nincs érdemi változás. */
export function steer(w: World, place: number, d: number, to: number, why: string[], src?: 'user'): boolean {
  const us = usOf(w), c = us.loc.city[place]; if (!c || !CITY_DIMS[d] || !(to >= 0 && to <= 1)) return false; const a = ordinanceAt(us, place, d, ''), v = ordinanceGoal(w, place, d, to); if (Math.abs(v - a) < STEER_MIN) return false; turn(w, place, d, v - a); count(w, 'lo.steer');
  usLog(w, { k: 'lo.ord', lv: 'L', u: 'pl:' + place, t: `Új városi rendelet: ${nameOfDim(d)}.`, why, fx: [`a terület állása ${num(a, 2)} → ${num(v, 2)} (0–1)`], ...(src ? { src } : {}), wt: 0.3 }); return true;
}
/** A tanács kiigazítása tartós hiánynál: a városvezetés iránya szerint adóemelés vagy kiadáscsökkentés (adóemelés csak ott, ahol a tagállam nem korlátozza). Visszaadja az egyenleg javulását. */
function austerity(w: World, i: number, hit: number, bal: number, capped: boolean): number {
  const us = usOf(w), s = placeCol('st')[i], x = ext(us), cut = capped ? 1 : clamp01(1.4 * cityFin(us.loc.city[i]).pol[2] - 0.2), tax = r4(hit * (1 - cut)), cu = r4(hit * cut);
  turn(w, i, 2, -tax * 0.8); turn(w, i, 3, cu * 0.8); count(w, 'lo.cut');
  if (placeOwnPop()[i] >= LOG_POP) usLog(w, { k: 'lo.budget', lv: 'L', u: 'pl:' + i, t: `A városi tanács a hiány miatt kiigazító költségvetést fogadott el (${cut >= 0.5 ? 'főként kiadáscsökkentés' : 'főként adóemelés'}).`,
    why: [`az éves egyenleg a bevétel ${pcts(100 * bal)}-a`, `a helyi adóalap növekedése ${pp(x.e[s] / 100)} a megszokotthoz képest`, `a tagállami támogatás ${pcts(x.a[s])} a megszokotthoz képest`, ...(capped ? ['a helyi adót tagállami törvény korlátozza'] : [])],
    fx: [`kiadáscsökkentés a bevétel ${pct(cu)}-ával, adóemelés ${pct(tax)}-ával`], wt: 0.2 + 0.1 * clamp01(-bal / 0.2) });
  return hit;
}
/** Ennél kisebb városok kiigazítása csak a számlálóban jelenik meg (a napló részletezettsége, nem a modellé). */
const LOG_POP = 300000;

/** Egy tagállam nagyvárosainak negyedéves lépése. */
function quarter(w: World, S: Sides, s: number, p: ArrayLike<number>, c0: string, c1: string, pop: ArrayLike<number>): void {
  const us = usOf(w), L = citiesBy()[s], T = ruling(us, s), sd = stateDims(us, s), lim = preempted(us, s), dq = 0.25, press = [0, 0, 0, 0], F = FIN, x = ext(us), home0 = stNum(w, s, 'home.rule'); let all = 0;
  for (const i of L) {
    const c = us.loc.city[i], v = cityView(us, S, i, s, p[i] / 4095, c0, c1), home = clamp01(home0 + (x.ch[i] ?? 0)), band = bandOf(home), rate = POL_RATE * dq * (v.split ? POL_DIV : 1), P = pop[i] * expOf(c.pg); let gap = 0, off = 0; all += P;
    const side = v.q >= 0.5 ? us.env.top[0] : us.env.top[1], opp = !T ? OPP.split : T === side ? OPP.same : T === us.env.top[0] || T === us.env.top[1] ? OPP.full : OPP.split;
    load(i, c.fin, F); for (let d = 0; d < 4; d++) { const y = F[d], to = lim.includes(d) && !c.al ? within(v.want[d], sd[d], band) : v.want[d]; off += Math.abs(y - v.voters[d]) / 4; F[d] = r4(clamp01(y + rate * (to - y))); }
    // a felülírt területen a városvezetés akarata és a megengedett sáv közti különbség tartja fenn a vitát
    for (let d = 0; d < 4; d++) { const g = Math.max(0, Math.abs((lim.includes(d) ? v.want[d] : F[d]) - sd[d]) - GAP0); gap += g; if (opp === OPP.full && !lim.includes(d)) press[d] += P * g; }
    if (c.al) { c.fin = store(i, F); continue; } // a főváros maga a területi egység: a szövetségi kormánnyal ütközik (federalism.ts), tagállammal nem
    { const cf = F[F_CF]; F[F_CF] = r4(clamp01(cf + CF_RATE * (clamp01(CF_K * gap * (1 - home) * opp) - cf))); }
    F[F_AP] = r4(clamp(F[F_AP] - 3 * AP_BACK * AP_POL * (off - AP_POL0), 5, 95)); c.fin = store(i, F);
  }
  if (s === DC || !(all > 0)) return; const home = home0;
  for (let d = 0; d < 4; d++) {
    const h = preemptHazard(T, home, lim.includes(d), press[d] / all); if (h > 0 && usRng(w, 'us:local').f() < h * dq) preempt(w, s, d, T as PartyId, press[d] / all, home);
  }
}
const expOf = (x: number): number => dexp(clamp(x, -1.2, 1.2));
/**
 * Felülíró törvény éves esélye egy tagállamban és rendeleti területen. `T`: az egységesen kormányzó párt; `home`: önkormányzati önállóság; `on`: van-e már ilyen törvény; `press`: a kormányzó párttal szembenálló
 * vezetésű nagyvárosok küszöb feletti eltérése a nagyvárosi népesség átlagában. Nulla, ha a feltételek bármelyike hiányzik.
 */
export function preemptHazard(T: PartyId | '', home: number, on: boolean, press: number): number { return !T || on || home >= HOME_MAX || !(press > 0) ? 0 : PRE_RATE * clamp01(press / PRE_FULL) * (1 - home); }

function preempt(w: World, s: number, d: number, T: PartyId, press: number, home: number): void {
  const us = usOf(w), x = ext(us), at = stateDims(us, s)[d], pop = placeOwnPop(), P = dec2(x.p); let n = 0, hit = 0, all = 0, far = 0;
  for (const i of citiesBy()[s]) {
    const F = cityFin(us.loc.city[i]), b = bandOf(homeOf(w, i)), now = F.pol[d], v = within(now, at, b); all += pop[i]; far = Math.max(far, Math.abs(now - at)); if (v === now) continue;
    // a felülírás a szembenálló városban a városi hivatal mögé állítja a választókat
    F.setPol(d, r4(v)); n++; hit += pop[i]; if ((P[i] >= 2048) !== (T === us.env.top[0])) F.ap = r4(clamp(F.ap + PRE_AP, 5, 95));
  }
  x.pe.push([s, d, w.day, T]); count(w, 'lo.preempt');
  const [A, B] = us.env.top, o: Record<PartyId, number> = {}; if (T === A || T === B) { o[T === A ? B : A] = r4((PRE_ST * hit) / all); nudge(w, { p: o, st: s }); }
  usLog(w, { k: 'lo.conf', lv: 'L', u: USPS[s], p: [T], t: `A tagállam törvényben felülírta az önkormányzati rendeleteket: ${nameOfDim(d)}.`,
    why: [`a szembenálló nagyvárosok rendeletei átlagosan ${num(100 * press)} ponttal a tűréshatáron túl térnek el a tagállami iránytól (százas skálán), a legnagyobb eltérés ${num(100 * far)} pont`, `az önkormányzati önállóság ${num(home, 2)} (0–1)`, govText(us, s)],
    fx: [`${n} nagyváros rendeletei kerültek a tagállami sávba`, `az ellentétes tömb előnye a tagállamban ${pp((PRE_ST * hit) / all / 4, 2)}`], wt: 0.4 });
}
/** A felülíró törvények eltörlése évente: ha a tagállamot egységesen egy másik párt kormányozza. */
function repeals(w: World): void {
  const us = usOf(w), x = ext(us), R = usRng(w, 'us:local'), gone = x.pe.filter((e) => { const T = ruling(us, e[0]); return T !== '' && T !== e[3] && R.f() < REPEAL; }); if (!gone.length) return;
  x.pe = x.pe.filter((e) => !gone.includes(e));
  for (const [s, d, day] of gone) { count(w, 'lo.repeal'); usLog(w, { k: 'lo.conf', lv: 'L', u: USPS[s], p: [ruling(us, s)], t: `A tagállam hatályon kívül helyezte az önkormányzati rendeleteket felülíró törvényt: ${nameOfDim(d)}.`, why: [`a törvény ${yearOf(day)}-ben született, azóta más párt kormányozza a tagállamot`], fx: ['a városok rendeletei újra a helyi többséget követhetik'], wt: 0.35 }); }
}

// ================================================================ éves lépés
function year(w: World): void {
  const us = usOf(w), x = ext(us), cl = leanLayer(w, 'cty'), R = usRng(w, 'us:local'), S = new Sides(us), C = countyCols(), B = base(), aid = aidShare(), yrs = (w.day - us.d0) / 365.25, kD = docWeight(yrs); measure(w, cl); repeals(w);
  const drive = us.st.map((_, s) => FIS_G * x.e[s] / 100 + (FIS_AID * aid[s] * x.a[s]) / 100), sd = us.st.map((_, s) => mean4(stateDims(us, s))), nl = us.st.map((_, s) => preempted(us, s).length), home = us.st.map((_, s) => stNum(w, s, 'home.rule'));
  // megyék; `gr`: a népesség éves növekedése megyénként (az iskolakörzetek is ezt olvassák)
  const gr = decQ('cty.pg', us.cty.pg), f = decQ('cty.fis', us.cty.fis), o = decQ('cty.pol', us.cty.pol), bd = decQ('cty.bd', us.cty.bd), n = f.length, sides = us.st.map((_, s) => [mean4(S.of(s, us.env.top[0])), mean4(S.of(s, us.env.top[1]))]); let f0 = 0, f1 = 0, nf = 0;
  for (let i = 0; i < gr.length; i++) gr[i] = growthOf(gr[i], yrs);
  for (let i = 0; i < n; i++) {
    if (C.gov[i] !== 1) continue; const s = C.st[i], q = (1 + cl[i]) / 2, g = bd[i] === bd[i] ? CTY_GOV * bd[i] + (1 - CTY_GOV) * q : q; nf++; f0 += f[i];
    f[i] = next(f[i], kD, FIS_BASE * B.cty[i], drive[s] + FIS_PG * gr[i], noise(R, FIS_SD)); f1 += f[i];
    let to = g * sides[s][0] + (1 - g) * sides[s][1]; if (nl[s]) to += (within(to, sd[s], bandOf(home[s])) - to) * (nl[s] / 4); o[i] = clamp01(o[i] + CTY_RATE * (to - o[i]));
  }
  us.cty.fis = encQ('cty.fis', f); us.cty.pol = encQ('cty.pol', o);
  // közép- és kisvárosok
  const st = placeCol('st'), n1 = N1(), tg = decQ('t2.pg', us.loc.t2.pg), tf = decQ('t2.fis', us.loc.t2.fis);
  for (let j = 0; j < tf.length; j++) tf[j] = next(tf[j], kD, FIS_BASE * B.t2[j], drive[st[j + n1]] + FIS_PG * growthOf(tg[j], yrs), noise(R, FIS_SD));
  us.loc.t2.fis = encQ('t2.fis', tf);
  // iskolakörzetek: a támogatás súlya az oktatási kiadások arányának változásával is nő vagy csökken
  const sst = schoolCol('st'), sc = schoolCol('cty'), sf = decQ('sb.fis', us.loc.sb.fis), te = decQ('sb.ten', us.loc.sb.ten), nat = salience(us), E = eduSides(us), m0 = new Float64Array(us.st.length), m1 = new Float64Array(us.st.length), cnt = new Float64Array(us.st.length);
  const sAid = us.st.map((_, s) => (SCHOOL_AID * FIS_AID * aid[s] * x.a[s]) / 100);
  for (let i = 0; i < sf.length; i++) {
    const s = sst[i], c = sc[i], v = next(sf[i], kD, FIS_BASE * B.sb[i], drive[s] + sAid[s] + FIS_PG * gr[c], noise(R, FIS_SD)), t = te[i], n = clamp01(t + TEN_BACK * (tension(us, s, (1 + cl[c]) / 2, v, nat, E[s]) - t) + noise(R, TEN_SD));
    sf[i] = v; te[i] = n; m0[s] += t; m1[s] += n; cnt[s]++;
  }
  us.loc.sb.fis = encQ('sb.fis', sf); us.loc.sb.ten = encQ('sb.ten', te);
  // országos összkép, és a tagállamok, ahol az iskolakörzetek átlagos feszültsége átlépte a küszöböt
  if (nf && Math.abs(f1 - f0) / nf > 0.08) { let e = 0, a = 0, k = 0; us.st.forEach((u, s) => { if (u.k === 'state') { e += x.e[s]; a += x.a[s]; k++; } }); usLog(w, { k: 'lo.budget', lv: 'L', t: f1 > f0 ? 'A megyei önkormányzatok költségvetési helyzete országszerte javult.' : 'A megyei önkormányzatok költségvetési helyzete országszerte romlott.', why: [`a helyi adóalap növekedése a tagállamok átlagában ${pp(e / k / 100)} a megszokotthoz képest`, `a tagállami támogatás átlagosan ${pcts(a / k)} a megszokotthoz képest`], fx: [`a megyei költségvetési mutató átlaga ${num(f0 / nf, 2)} helyett ${num(f1 / nf, 2)} (−1…+1)`], wt: 0.45 }); }
  for (let s = 0; s < m0.length; s++) if (cnt[s] >= 3 && m0[s] / cnt[s] < TEN_HIGH && m1[s] / cnt[s] >= TEN_HIGH) usLog(w, { k: 'lo.school', lv: 'L', u: USPS[s], t: 'Az iskolakörzetek többségében kiéleződtek a tanterv és a költségvetés körüli viták.', why: [`a körzeti feszültség átlaga ${num(m0[s] / cnt[s], 2)} helyett ${num(m1[s] / cnt[s], 2)} (0–1)`, `a tagállami oktatáspolitika állása ${num(us.st[s].pol[EDU], 2)} (0–1)`, `a tagállami támogatás ${pcts(x.a[s])} a megszokotthoz képest`], wt: 0.35 });
  ballots(w, { f, gr, sf, yrs }, R);
}
/** Az iskolakörzetek a tagállami támogatásra ennyivel érzékenyebbek a többi önkormányzatnál (modellfeltevés: a köznevelés bevételének a tagállami része a helyi átlagnál nagyobb). */
const SCHOOL_AID = 0.5;
/** Egy költségvetési mutató éves lépése: `kD` a dokumentált alaphelyzet (`doc`) megmaradó súlya, `now` a gazdaság, a támogatás és a népesség pillanatnyi hatása, `e` a zaj. */
const next = (v: number, kD: number, doc: number, now: number, e: number): number => clamp(v + FIS_BACK * (now + kD * doc + (1 - kD) * FIS_OWN * (v - now) - v) + e, -1, 1);

// ================================================================ népszavazások
/** A nagy (százezer lakos feletti, önálló önkormányzattal bíró) megyék: ezek kérdéseit követi a modell. */
const bigCounties = once(() => { const C = countyCols(), o: number[] = []; for (let i = 0; i < C.st.length; i++) if (C.gov[i] === 1 && C.st[i] <= 50 && C.pop25[i] >= 100000) o.push(i); return o; });
/** Az éves kiírások: a kötvény a növekedésből, az adóemelés a költségvetési feszültségből, az alapokmány a tagállammal való konfliktusból ered. */
function ballots(w: World, y: { f: Float64Array; gr: Float64Array; sf: Float64Array; yrs: number }, R: { f(): number }): void {
  const us = usOf(w), x = ext(us), st = placeCol('st'), days = new Map<number, number>(), day = (s: number): number => { let d = days.get(s); if (d === undefined) days.set(s, (d = voteDay(w, s))); return d; };
  let left = RQ_MAX - keys(x.rq).length; // a szabad keret: betelt keretnél a `referendum` úgyis elutasít, a napot és a szövegeket sem kell kiszámolni (itt csak a `referendum` bővíti a kiírtakat)
  const G = (g: number): string => `a népesség évi ${pcts(100 * g)} változása`;
  us.loc.city.forEach((c, i) => {
    const F = cityFin(c), s = st[i], g = growthOf(c.pg, y.yrs), z = clamp01((BAL0 - F.bal) / 0.15), u1 = R.f(), u2 = R.f(), u3 = R.f(); if (s > 50) return;
    if (u1 < RQ.city.b + RQ.city.g * Math.max(0, g) && left > 0 && referendum(w, 'pl:' + i, 'bond', 'Kötvénykibocsátás városi beruházásokra', day(s), [G(g), `a város adóssága a bevétel ${pct(F.debt, 0)}-a`])) left--;
    if (u2 < RQ.city.x * z && left > 0 && referendum(w, 'pl:' + i, 'tax', 'Helyi adó emelése', day(s), [`az éves egyenleg a bevétel ${pcts(100 * F.bal)}-a`, `a tagállami támogatás ${pcts(x.a[s])} a megszokotthoz képest`])) left--;
    if (u3 < RQ_CH * F.cf && homeOf(w, i) < HOME_MAX && (x.ch[i] ?? 0) < CHARTER_MAX && left > 0 && referendum(w, 'pl:' + i, 'charter', 'Az alapokmány módosítása a városi önállóság bővítésére', day(s), [`a tagállammal való konfliktus mértéke ${num(F.cf, 2)} (0–1)`, `az önkormányzati önállóság ${num(homeOf(w, i), 2)} (0–1)`])) left--;
  });
  const col = (pre: 'sd' | 'cty', i: number, s: number, f: number, g: number): void => {
    const q = RQ[pre], u1 = R.f(), u2 = R.f(); if (s > 50) return; const a = u1 < q.b + q.g * Math.max(0, g), b = u2 < q.x * clamp01(-f); if ((!a && !b) || left <= 0) return;
    const school = pre === 'sd', fis = `a költségvetési mutató ${num(f, 2)} (−1…+1)`;
    if (a && referendum(w, `${pre}:${i}`, 'bond', school ? 'Kötvénykibocsátás iskolaépítésre' : 'Kötvénykibocsátás megyei beruházásokra', day(s), [G(g), fis])) left--;
    if (b && left > 0 && referendum(w, `${pre}:${i}`, 'tax', school ? 'Iskolai adó emelése' : 'Megyei adó emelése', day(s), [fis, `a tagállami támogatás ${pcts(x.a[s])} a megszokotthoz képest`])) left--;
  };
  const sst = schoolCol('st'), sc = schoolCol('cty'), cst = countyCols().st;
  for (let i = 0; i < y.sf.length; i++) col('sd', i, sst[i], y.sf[i], y.gr[sc[i]]); for (const i of bigCounties()) col('cty', i, cst[i], y.f[i], y.gr[i]);
}
/** A legközelebbi helyi választási nap a kiírási idő után; ha egy éven belül nincs, a novemberi választási nap. */
function voteDay(w: World, st: number): number {
  const y0 = yearOf(w.day), from = w.day + LEAD; for (const y of [y0, y0 + 1]) { const d = localElectionDay(w, st, y); if (d >= from) return d - w.day <= 400 ? d : electionDay(electionDay(y0) >= from ? y0 : y0 + 1); }
  return electionDay(electionDay(y0) >= from ? y0 : y0 + 1);
}
const UNIT = /^(pl|cty|sd):(0|[1-9]\d*)$/, KEY = /^((?:pl|cty|sd):\d+):([a-z]\d+)$/, LETTER: Record<RefKind, string> = { bond: 'b', tax: 't', charter: 'c', recall: 'r' };
const unitSt = (u: string): number => { const m = UNIT.exec(u); if (!m) return -1; const i = Number(m[2]); return (m[1] === 'pl' ? (i < N1() ? placeCol('st')[i] : -1) : m[1] === 'sd' ? schoolCol('st')[i] : countyCols().st[i]) ?? -1; };
/**
 * Helyi népszavazás kiírása: `u` a területi egység kulcsa (`pl:<n>`, `cty:<n>`, `sd:<n>`), `k` a fajtája (`bond`, `tax`, `charter`, `recall`), `t` a kérdés szövege, `day` a szavazás napja.
 * Hamis, ha a szabályok nem engedik: nem követett egység vagy (választói modell híján) terület, elmúlt nap, ugyanilyen kérdés már kiírva, betelt keret; alapokmány és visszahívás csak nagyvárosban; városi adó csak ott, ahol a tagállam nem korlátozza törvényben;
 * visszahívás csak kitalált, nem a játékos által betöltött polgármesteri tisztségben, ahol a tagállam a tisztségviselők visszahívását ismeri (modellfeltevés: a helyi szintre a tagállami szabályt visszük át).
 */
export function referendum(w: World, u: string, k: 'bond' | 'tax' | 'charter' | 'recall', t: string, day: number, why: string[]): boolean {
  const us = usOf(w), x = ext(us), st = unitSt(u); if (st < 0 || st > 50 || !(day > w.day) || !why.length) return false;
  const ids = keys(x.rq); if (ids.length >= RQ_MAX || ids.some((id) => x.rq[id].u === u && x.rq[id].k === k)) return false;
  if (((k === 'charter' || k === 'recall') && !u.startsWith('pl:')) || (k === 'tax' && u.startsWith('pl:') && preempted(us, st).includes(2))) return false;
  const e: Pend = { u, k, t, d: day, why: why.slice(0, 3) };
  if (k === 'recall') { const i = Number(u.slice(3)), h = us.loc.city[i].m.h; if (us.loc.city[i].al || !isFict(h) || person(us, h)?.me || stNum(w, st, 'recall') !== 1 || electOf(us, OF.mayor(i))) return false; e.h = h; }
  const id = LETTER[k] + ++x.n; x.rq[id] = e; schedule(w, day, 'ballot', `${u}:${id}`); count(w, 'lo.ref.' + k); return true;
}
/** Visszahívás kiírása nagyon alacsony megítélésnél (havonta, a sorsolt `f` számmal). */
function recallTry(w: World, i: number, f: number): void {
  const us = usOf(w), c = us.loc.city[i], F = cityFin(c), h = RC_RATE * clamp01((RC_AP - F.ap) / RC_SPAN); if (!isFict(c.m.h) || f >= h / 12 || w.day - c.m.since < RC_FROM || c.up - w.day < RC_TO) return;
  const why = [`a polgármesteri hivatal megítélése ${num(F.ap)}/100`, `az éves egyenleg a bevétel ${pcts(100 * F.bal)}-a`];
  if (referendum(w, 'pl:' + i, 'recall', 'Szavazás a polgármester visszahívásáról', w.day + RC_DAYS, why)) usLog(w, { k: 'lo.ref', lv: 'L', u: 'pl:' + i, o: [OF.mayor(i)], t: '{o0}: a visszahívási kezdeményezés összegyűjtötte a szükséges aláírásokat, a szavazást kiírták.', why, fx: [`a szavazás ${RC_DAYS} nap múlva lesz`], wt: 0.45 });
}
function vote(w: World, u: string, id: string, day: number): void {
  const us = usOf(w), x = ext(us), r = x.rq[id]; if (!r || r.u !== u) return; delete x.rq[id];
  decideRef(w, u, id, r, day);
  if (x.sum && !keys(x.rq).some((k) => x.rq[k].d === day)) {
    const [, n, ok, y] = x.sum; delete x.sum;
    if (n >= 3) usLog(w, { k: 'lo.ref', lv: 'L', t: `Helyi népszavazások a követett területi egységekben: ${n} kötvény- és adókérdésből ${ok} kapott többséget.`, why: [`az igen szavazatok aránya átlagosan ${pct(y / n)}`, 'a kérdéseket a népességnövekedés, illetve a költségvetési feszültség nyomán írták ki'], wt: 0.3, d: day });
  }
}
/** Egy kérdés eldöntése, hatása és nyilvántartása. */
function decideRef(w: World, u: string, id: string, r: Pend, day: number): void {
  const us = usOf(w), x = ext(us);
  const i = Number(u.slice(u.indexOf(':') + 1)), city = u.startsWith('pl:') ? us.loc.city[i] : null, F = city && cityFin(city), key = `${u}:${id}`, st = unitSt(u), why: string[] = []; let yes: number;
  if (city && r.k === 'tax' && preempted(us, st).includes(2)) { count(w, 'lo.ref.void'); return; } // a kiírás óta tagállami törvény korlátozza a helyi adót
  if (r.k === 'recall') {
    if (!city || city.m.h !== r.h) return; // közben más lépett a tisztségbe: a kérdés okafogyott
    const m = mayorSide(us, i), opp = us.env.top[m.side === 1 ? 1 : 0]; yes = questionYes(w, u, { pos: statePos(us, st, opp), base: clamp(RC_BASE + RC_SLOPE * (50 - F!.ap), 0.1, 0.9), key, day }); why.push(`a polgármesteri hivatal megítélése ${num(F!.ap)}/100`);
  } else {
    const f = F ? clamp(F.bal / 0.15, -1, 1) : u.startsWith('sd:') ? getQ('sb.fis', us.loc.sb.fis, i) : getQ('cty.fis', us.cty.fis, i), tr = F ? (F.ap - 50) / 100 : 0;
    // az új kiadás és adó az adóskála baloldali pólusa felé mozdít; az alapokmány kérdése nem kötődik az adóskálához
    const at = F ? F.pol[2] : us.st[st].pol[0], b = clamp(YES[r.k] + YES_AP * tr + (r.k === 'tax' ? -YES_FIS * f : 0), 0.1, 0.9);
    yes = questionYes(w, u, { ...(r.k === 'charter' ? {} : { dom: 0, from: at, to: clamp01(at - (r.k === 'tax' ? 0.12 : 0.07)) }), base: b, key, day });
    if (city) why.push(`a polgármesteri hivatal megítélése ${num(F!.ap)}/100`);
  }
  const ok = yes > NEED; why.unshift(`az igen szavazatok aránya ${pct(yes)}`); us.loc.refs.push({ d: day, u, k: r.k, t: r.t, yes: r4(yes), ok: ok ? 1 : 0, why: [...why, ...r.why].slice(0, 3) });
  if (us.loc.refs.length > CAPS.refs) us.loc.refs.splice(0, us.loc.refs.length - CAPS.refs + 8);
  count(w, `lo.ref.${r.k}.${ok ? 'ok' : 'no'}`); const fx = ok ? effect(w, u, r, i, city) : failed(w, r, i, city);
  if (r.k === 'recall' || r.k === 'charter' || (city && placeOwnPop()[i] >= LOG_POP)) usLog(w, { k: 'lo.ref', lv: 'L', u, ...(r.k === 'recall' ? { o: [OF.mayor(i)] } : {}), t: `Helyi népszavazás (${ok ? 'elfogadva' : 'elutasítva'}): ${r.t}.`, why: [...why, ...r.why], fx, wt: r.k === 'recall' ? 0.5 : 0.25, d: day });
  else { const z = (x.sum ??= [day, 0, 0, 0]); z[1]++; if (ok) z[2]++; z[3] = r4(z[3] + yes); }
  if (ok && r.k === 'recall') vacate(w, OF.mayor(i), 'recalled', { why });
}
function effect(w: World, u: string, r: Pend, i: number, c: UsCity | null): string[] {
  const us = usOf(w), x = ext(us);
  if (r.k === 'recall') return ['a tisztség megüresedik, a tanács a következő választásig gondoskodik a betöltéséről'];
  if (c) {
    const F = cityFin(c); if (r.k === 'bond') { F.debt = r4(Math.min(DEBT_MAX, F.debt + BOND)); turn(w, i, 3, -0.02); return [`az adósság a bevétel ${pct(BOND, 0)}-ával nő`]; }
    if (r.k === 'tax') { F.bal = r4(clamp(F.bal + TAX, -0.5, 0.5)); turn(w, i, 2, -TAX); return [`az éves egyenleg a bevétel ${pct(TAX, 0)}-ával javul`]; }
    x.ch[i] = r4(Math.min(CHARTER_MAX, (x.ch[i] ?? 0) + CHARTER)); return [`a város önállósága ${num(homeOf(w, i), 2)} (0–1)`];
  }
  const d = r.k === 'tax' ? TAX_COL : -BOND_COL; bumpCol(us, u.startsWith('sd:') ? 'sb.fis' : 'cty.fis', i, d); if (u.startsWith('sd:') && r.k === 'bond') bumpCol(us, 'sb.ten', i, -0.03); return [`a költségvetési mutató változása ${num(d, 2)}`];
}
/** Elutasított kérdés: a tervezett forrás elmarad, a szolgáltatások szűkülnek, iskolakörzetben nő a feszültség. */
function failed(w: World, r: Pend, i: number, c: UsCity | null): string[] {
  const us = usOf(w); if (r.k !== 'tax') return []; if (c) { turn(w, i, 3, 0.02); return ['a város a kiadásait szűkíti']; }
  if (r.u.startsWith('sd:')) { bumpCol(us, 'sb.ten', i, 0.06); return ['a körzetben nő a feszültség a költségvetés körül']; } return [];
}
/** Egyetlen egység értékének módosítása egy tömörített oszlopban (népszavazás hatása). */
function bumpCol(us: UsState, name: 'sb.fis' | 'cty.fis' | 'sb.ten', i: number, d: number): void {
  const s = name === 'cty.fis' ? us.cty.fis : name === 'sb.fis' ? us.loc.sb.fis : us.loc.sb.ten, v = s.slice(0, 2 * i) + encQ(name, [getQ(name, s, i) + d]) + s.slice(2 * i + 2); if (name === 'cty.fis') us.cty.fis = v; else if (name === 'sb.fis') us.loc.sb.fis = v; else us.loc.sb.ten = v;
}
/** A kiírt helyi népszavazások a szavazás napja szerint (megjelenítéshez). */
export function pending(us: UsState): { id: string; u: string; k: RefKind; t: string; d: number; why: string[] }[] { const q = us.x?.local?.rq ?? {}; return keys(q).map((id) => ({ id, u: q[id].u, k: q[id].k, t: q[id].t, d: q[id].d, why: q[id].why })).sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1)); }

// ================================================================ olvasó függvények
/** A nagyváros kormányzásának képe: a polgármester pártja, a tanács megoszlása pártkódonként, pártonkívüli-e, megosztott-e. */
export function cityGov(us: UsState, place: number): { mayor: string; council: Record<string, number>; np: boolean; divided: boolean } {
  const c = us.loc.city[place]; if (!c) throw new Error('nem nagyváros: ' + place); const council: Record<string, number> = {}; for (const ch of [...c.cs.p].sort()) council[ch] = (council[ch] ?? 0) + 1;
  const m = cityMayor(us, place), k = councilSplit(us, place, chOf(us, us.env.top[0]), chOf(us, us.env.top[1])), s = mayorSide(us, place).side;
  return { mayor: m.p, council, np: m.p === NONPART || npDoc().has(place), divided: s >= 0 && k.a !== k.b && (k.a > k.b) !== (s === 1) };
}
/** A megyék költségvetési helyzetének és rendeleti irányának átlaga egy tagállamban (a tagállami képernyőhöz és a mérésekhez). Csak az önálló önkormányzattal bíró megyék számítanak (`n`). */
export function countySummary(us: UsState, st: number): { fis: number; pol: number; n: number } {
  const C = countyCols(); let f = 0, p = 0, n = 0; for (let i = 0; i < C.st.length; i++) if (C.st[i] === st && C.gov[i] === 1) { n++; f += getQ('cty.fis', us.cty.fis, i); p += getQ('cty.pol', us.cty.pol, i); }
  return n ? { fis: r4(f / n), pol: r4(p / n), n } : { fis: 0, pol: 0.5, n: 0 };
}
/**
 * A helyi oszlopok eredete: a megyei, kisvárosi és iskolakörzeti költségvetési helyzet a kezdőnapon dokumentált 2022–2024-es pénzügyi adatból számolt becslés, ahol az egységnek (kisvárosnál legalább a megyéjének) van ilyen adata, különben
 * modellfeltevés (semleges érték); a megyei rendeleti irány a becsült pártállásból, az iskolakörzeti feszültség feltevésekből számolt érték. Az első évi lépés után minden elem szimulált. `i`: a megye, a közép- vagy kisváros, illetve az iskolakörzet sorszáma az oszlopban.
 */
export function colBasis(us: UsState, col: 'cty.fis' | 'cty.pol' | 't2.fis' | 'sb.fis' | 'sb.ten', i: number): Basis {
  if (us.at.y > us.d0) return 'sim'; const cty = (c: number): boolean => c >= 0 && countyAreaFinanceQuality(c) > 0 && countyAreaCol('own')[c] >= 0 && countyAreaCol('exp')[c] > 0;
  if (col === 'cty.fis') return countyCols().gov[i] === 1 && cty(i) ? 'est' : 'asm'; if (col === 'cty.pol') return countyCols().gov[i] === 1 ? 'est' : 'asm';
  if (col === 't2.fis') { const p = i + N1(); return (p < placeProfiledCount() && balDoc(p) !== null) || cty(placeCol('cty')[p]) ? 'est' : 'asm'; }
  return col === 'sb.fis' && schoolCol('rev')[i] > 0 && schoolCol('cur')[i] > 0 ? 'est' : 'asm';
}
/** Egy nagyváros mutatóinak eredete: az egyenleg és az adósság a kezdőnapon a `cityFinance` szerint, a rendeleti irány becslés, a megítélés és a konfliktus semleges feltevés; az első havi (a rendeleteknél és a konfliktusnál negyedéves) lépés után szimulált. */
export function cityBasis(us: UsState, i: number, f: 'bal' | 'debt' | 'pol' | 'ap' | 'cf'): Basis { if (us.at.m > us.d0) return 'sim'; if (f === 'pol') return 'est'; if (f === 'ap' || f === 'cf') return 'asm'; const s = cityFinance(i).src; return s === 'none' ? 'asm' : s; }
/** A nagyváros kezdőnapi pénzügyi adatainak eredete: dokumentált (`doc`), többségében becsült tételekből álló (`est`) vagy a csomagban nem szereplő (modellfeltevés, a mediánból), és a pénzügyi év. */
export function cityFinance(place: number): { src: 'doc' | 'est' | 'none'; year: number; bal: number; debt: number } { const q = placeFinanceQuality(place); return { src: q === 1 ? 'doc' : q === 2 ? 'est' : 'none', year: placeFinanceYear(), bal: r4(balDoc(place) ?? BAL0), debt: r4(debt0()[place]) }; }

// ================================================================ események és ellenőrzők
on('init', 'local', init);
on('load', 'local', (w) => { const us = usOf(w); if (us.x?.local || !us.x?.voters) return; us.x.local = fresh(us); measure(w); });
on('month', 'local', month);
on('year', 'local', year);
on('due:ballot', 'local', (w, key, day) => { const m = KEY.exec(key); if (m) vote(w, m[1], m[2], day); });
on('seated', 'local', (w, key) => {
  if (key.charCodeAt(0) !== 77) return; const us = usOf(w); if (!/^M:\d+$/.test(key) || !us.x?.local) return; /* 77: `M`; a legtöbb értesítés más tisztségről szól */ const i = Number(key.slice(2)), c = us.loc.city[i]; if (!c) return;
  const x = us.x.local; for (const id of keys(x.rq)) { const r = x.rq[id]; if (r.k === 'recall' && r.u === 'pl:' + i && r.h !== c.m.h) { unschedule(w, 'ballot', `${r.u}:${id}`); delete x.rq[id]; } }
  if (holder(us, key)?.h && c.m.since === w.day) cityFin(c).ap = AP_NEW; // az új hivatalviselő kezdeti bizalma
});

checker('local:state', (w, us, bad) => {
  const x = us.x?.local; if (!x) return; const n = us.loc.city.length;
  us.loc.city.forEach((z, i) => { if (!/^[A-Za-z0-9_-]{25}$/.test(z.fin)) { bad(`${i}. nagyváros: hibás mutatószöveg`); return; } const c = cityFin(z); if (c.pol.some((v) => !(v >= 0 && v <= 1))) bad(`${i}. nagyváros: a rendeleti irány kívül esik a tartományon`); if (!(Math.abs(c.bal) <= 0.5 && c.debt >= 0 && c.debt <= DEBT_MAX && c.ap >= 0 && c.ap <= 100 && c.cf >= 0 && c.cf <= 1)) bad(`${i}. nagyváros: a költségvetés, a megítélés vagy a konfliktus kívül esik a tartományon`); });
  const NQ = /^[A-Za-z0-9_-]*$/; for (const [k, s] of [['sb.fis', us.loc.sb.fis], ['sb.ten', us.loc.sb.ten]] as const) if (s.length !== 2 * schoolCount() || !NQ.test(s)) bad(`${k}: hibás hossz vagy jel`); if (x.p.length !== 2 * n) bad('a városi választók megoszlásának oszlopa hibás hosszúságú');
  if (us.loc.refs.length > CAPS.refs) bad(`${us.loc.refs.length} lezárt helyi népszavazás`); const seen = new Set<string>(); for (const [s, d] of x.pe) { const k = s + '/' + d; if (seen.has(k) || !us.st[s] || !(d >= 0 && d < 4) || s === DC) bad('hibás vagy ismétlődő felülíró törvény: ' + k); seen.add(k); }
  if (x.sum) bad('le nem zárt helyi szavazási nap'); const ids = keys(x.rq); if (ids.length > RQ_MAX) bad(`${ids.length} kiírt helyi népszavazás`);
  for (const id of ids) { const r = x.rq[id]; if (nextDue(us, 'ballot', `${r.u}:${id}`) !== r.d) bad(`${r.u}: a kiírt helyi népszavazás hiányzik a naptárból`); if (r.d < w.day) bad(`${r.u}: elmúlt helyi népszavazás`); if (r.k === 'recall' && (!r.h || !isFict(r.h) || us.loc.city[Number(r.u.slice(3))]?.m.h !== r.h)) bad(`${r.u}: visszahívás nem a hivatalban lévő kitalált polgármester ellen`); }
  for (const d of us.el.cal) if (d[1] === 'ballot') { const m = KEY.exec(d[2]); if (m && !x.rq[m[2]]) bad('gazdátlan helyi népszavazás a naptárban: ' + d[2]); }
});
