/**
 * A kitalált település gazdasága: névvel követett cégek, munkaerőpiac, lakáspiac, népesség és a térség (ingázás, vásárlóerő elszivárgása, megyei szolgáltatás ára, szomszéd települések).
 *
 * Alapelvek:
 *  - Minden pénzösszeg ezer dollár, az országos jövedelmi szinthez mérve: az ország puszta növekedése egyetlen céget sem változtat meg.
 *  - Havi lépés (`ecoMonth`), majd a népességé (`popMonth`). `World`-öt egyik sem kap; a motorból csak a `c.us` olvasható mezőit használja, és csonk állapotban is fut.
 *  - Sorsolás csak `rngFor` folyamból: cégenként és naponként egy, a hónapra egy, belépésenként egy; a sorsolások sorrendje kötött. Nevet, kulcsot, `org` mezőt semmilyen szabály nem olvas.
 *  - Pénz csak megnevezett forrásból lép be és megnevezett nyelőn távozik; a `S.c` `m.*` számlálói vezetik (lásd `MONEY`), a teszt ebből ellenőrzi a megmaradást.
 *  - Állandó segédértékek az `S.c` alatt (a zárt állapottípusban nincs mezőjük): `eco.*` viszonyítási értékek és időtagok, `es:<cég>` gazdátlan hányad kezdőnapja, `eq:<cég>` nagysága, `ow:<cég>:<lakó>` a gazdátlan hányadból kiskorú örököst illető rész, `gd:<cég>` jó hónapok száma. Hiányzó értéket a lépés pótol.
 *
 * Írt mezők: `S.b`, `S.e`, `S.z`, a lakók `w`, `j`, `car` mezője és a `c` (társtulajdonos) kapcsolatjel cégesemény esetén, `S.c` fenti kulcsai.
 */
import type { UsState } from './types.ts';
import { dexp, dlog, sigmoid } from '../core/dmath.ts';
import type { Rng } from '../core/rng.ts';
import { clamp, keys, r4, rngFor } from './util.ts';
import { getQ } from './cols.ts';
import { countyCols, placeCol, placeCount, placeIsOverlay, placeNames, placeTierCount, placeXY } from './data.ts';
import { int, pp } from './log.ts';
import { yearRate } from './people.ts';
import { realNameIn } from './realkeys.ts';
import { EST_MARK, FCAPS, T, ageOf, compEff, ficLog, getTie, idsOf, mayHold, num, pct, setTie, station, tieKinds, touchIds, rawOf, resOf, trait, type AddFirm, type CloseFirm, type Ctx, type EcoIn, type EcoMonth, type EcoOut, type EnvVal, type FicState, type Fid, type Firm, type Hid, type Rid, type Sector, type ShareOf } from './fiction-types.ts';
import { ENTRY_COST, NEAR_MARK, OUT_BAND, castOf, openingFirm } from './fiction-data.ts';

// ---------------------------------------------------------------- állandók (mind modellfeltevés; amelyiknek dokumentált mércéje van, ott áll)
/** Évi kereslet ágazatonként (ezer dollár), a településen kívül eladott rész, a belépések súlya. Sorrend: kivitel, építés, üzletek, szolgáltatás, média, ingatlan. (modellfeltevés, D 6.4) */
const DEMAND = [9000, 6000, 9000, 7000, 700, 1500], OUTSIDE = [0.9, 0.2, 0.1, 0.1, 0, 0.1], ENTRY_W = [1, 1, 1.6, 1.4, 0.45, 0.8];
/** Egy dolgozóra jutó évi bevétel ágazatonként (ezer dollár; modellfeltevés): a két szereposztás nyitó cégeinek összevont bevétele osztva a létszámukkal, kerekítve. */
const PER_WORKER = [70, 140, 115, 100, 30, 75];
/** Név nélküli versenytársak vonzereje; a minőség és a tőke hatása a vonzerőre; a növekedés semleges szintje (modellfeltevés). */
const UNNAMED = 2.2, PULL_Z = 1.2, G0 = 0.022;
/** Eredmény: árrés, a minőség hatása, állandó költség (a belépési költség hányada), kamat; munkaügyi szabályozás hatása (modellfeltevés). */
const MARGIN = 0.26, MARGIN_Z = 0.16, FIXED = 0.4125, INTEREST = 0.07, LAB_FIX = 0.3;
/** Nyereségadó: alapkulcs, a szövetségi adópolitika teljes kilengésének hatása, a vállalati nyereség aránya a tagállami GDP-ben (a tagállami teher átszámításához) (modellfeltevés). */
const TAX0 = 0.25, TAX_FED = 0.1, PROFIT_GDP = 0.1;
/**
 * A nyereség fele addig marad a cégben, amíg a tőkéje el nem éri a létszámához szükséges tőkét (a nyitó tőke képlete a külső tulajdonos sávjával); fölötte csak a kopást pótolja, a többi a tulajdonosoké (modellfeltevés).
 * A nyereség negyede a tőke `DEBT_KEEP` hányada fölötti adósságot törleszti: ennyi forgóhitelt a működő cég is fenntart.
 * E nélkül az egyensúlyi tőke a nyitónak a sokszorosa volna, és a pénzügyi adatok évtizedekig egy irányba futnának.
 */
const RETAIN = 0.5, DEBT_KEEP = 0.25;
/** A lakóknak kifizetett nyereségből ennyi marad a vagyonukban; a többi személyi adó és fogyasztás (modellfeltevés; a D 6.1 a keresetnek is csak kis részét engedi félretenni). */
const OWN_KEEP = 0.12;
/** A tőke havi kopása; a minőség alkalmazkodása (hónap) és zaja; a létszám havi alkalmazkodása (modellfeltevés). */
const WEAR = 0.0055, Z_TAU = 36, Z_SD = 0.02, HIRE = 0.15;
/**
 * Kilépés: évi alaprizikó, eladósodottság, veszteség (modellfeltevés, D 6.4).
 * Mérce: Census Bureau, Business Dynamics Statistics 2023-as kiadás, 1999–2023: cégmegszűnés évente az összes cég 8,2%-a (`bds2023.csv`); induló létszám szerint 1–4 fő 11,1%, 5–9 fő 5,2%, 10–19 fő 4,5%, 20–99 fő 3,6% (`bds2023_ifz.csv`).
 */
const EXIT0 = 0.055, EXIT_DEBT = 0.36, EXIT_LOSS = 0.24;
/** A kilépési kockázat függése a növekedéstől (modellfeltevés). Mérce ugyanott: 2005 és 2009 között a cégmegszűnés 8,3%-ról 10,1%-ra (az 5–9 fős cégeké 5,5%-ról 6,1%-ra) nőtt, a telephelyek belépése 11,6%-ról 9,3%-ra csökkent. */
const EXIT_G = 4;
/** Eladás a megszűnés helyett: legnagyobb esély (nyereséges, adósság nélküli cégnél), az eredmény súlya, helyi vevő elsőbbsége; az ár évi nyereségben mért része; felszámoláskor megtérülő tőke (modellfeltevés). */
const SALE_P = 0.25, SALE_M = 8, SALE_LOCAL = 0.6, PRICE_Y = 3, LIQ = 0.5;
/** Versenytárs vételi ajánlata: évi esély, átlag és szórás az árhoz képest, az elfogadás küszöbe, elutasítás hatása a kapcsolatra (modellfeltevés). */
const BID_P = 0.05, BID_MU = 1.05, BID_SD = 0.2, BID_OK = 1.2, BID_TIE = 0.08;
/** Gazdátlan hányad: havi eladási esély, a megszűnésig tartó hónapok, a megszűnéshez szükséges hányad (modellfeltevés). */
const ESTATE_P = 0.12, ESTATE_M = 12, ESTATE_MIN = 0.5;
/**
 * Belépés a névtelen lakosságból: évi alapérték ágazatonként, az eredményhányad hatása, közepe, a konjunktúra hatása (modellfeltevés).
 * A D 6.4 önálló modelljének 0,13-as alapértéke itt kisebb, mert a névvel követett lakók is alapítanak; mérce: a korlát évente legfeljebb 0,5 belépést utasítson el.
 */
const ENTRY0 = 0.06, ENTRY_M = 6, ENTRY_MID = 0.06, ENTRY_G = 4, ENTRY_EMPTY = 0.2, ENTRY_GAP = 0.5;
/** Induló hitel a belépési költség hányadában; a legkisebb saját tőke (modellfeltevés). */
const LOAN = 0.4, OWN_MIN = 0.5;
/** Bővülés: jó eredményhányad, hónapok, évi esély, szabad helyek a cégek korlátja alatt, a fiók versenytársai, a szóba jövő városok száma (modellfeltevés). */
const GROW_M = 0.08, GROW_MONTHS = 36, GROW_P = 0.08, GROW_ROOM = 4, GROW_RIVAL = 6, GROW_CITIES = 6;
/** Munkanélküliség: a megszűnt névvel követett állások súlya, alkalmazkodás (hónap), munkaerő aránya, az átlag hossza (hónap); jövedelem: hatása, alkalmazkodása (modellfeltevés). */
const LOSS_W = 0.5, UN_TAU = 6, LABOR = 0.5, UB_TAU = 120, INC_U = 1.6, INC_TAU = 10;
/** A jövedelem további tagjai: ingázók aránya, jóléti és adópolitika, szövetségi leállás hatása a keresletre (modellfeltevés). */
const COMMUTE = 0.3, INC_WEL = 0.03, INC_TAX = 0.02, SHUT_D = 0.005;
/** A vásárlóerő elszivárgása a két legközelebbi városba, és függése a két hely növekedésének különbségétől (modellfeltevés). */
const LEAK0 = 0.35, LEAK_G = 3;
/** Lakásár: az egyensúly tagjainak súlya (iskola, biztonság, környezet, üres lakás, adó, munkanélküliség), alkalmazkodás (hónap), tehetetlenség, havi zaj (modellfeltevés, D 6.5). */
const HP_Q = 0.35, HP_S = 0.2, HP_A = 0.15, HP_V = 2.5, HP_T = 0.6, HP_U = 3, HP_TAU = 50, HP_AR = 0.4, HP_SD = 0.0015, VAC0 = 0.055;
/** Lakásépítés évente: alap, ár és üres lakás hatása, felső korlát, bontás (modellfeltevés, D 6.5). */
const BUILD0 = 0.005, BUILD_P = 0.06, BUILD_V = 0.1, BUILD_MAX = 0.015, SCRAP = 0.003;
/** Adóalap: a lakások súlya, a névtelen cégek része a céges vagyonban, a követés ideje (hónap) (modellfeltevés, D 6.7). */
const AV_HOME = 0.9, AV_FIRM0 = 0.5, AV_TAU = 24;
/** A helyi bevétel a nyitó települési jövedelem hányadában, évente: a forgalmi adó helyi része és a díjak (modellfeltevés). */
const REV_SALES = 0.004, REV_FEE = 0.002;
/** Nyitott helyek: egy álláskereső havi elhelyezkedési esélye átlagos időben, az ágazatok aránya a más munkaadóknál (modellfeltevés). */
const FIND = 0.25, JOB_MIX = [0.12, 0.1, 0.27, 0.44, 0.02, 0.05];
/** Leépítés a krónikában: legkisebb havi létszámcsökkenés (fő, arány); lakásár, népesség és munkanélküliség bejegyzésének lépésköze (modellfeltevés). */
const CUT_N = 3, CUT_R = 0.06, STEP_P = 0.05, STEP_N = 0.05, STEP_U = 0.015;
/** A gazdasági bejegyzések súlyának szorzója a krónikában: ezzel egy cég sorsa nagyjából annyit ér, mint egy közéleti belépés vagy egy helyi lista (a többi fájl súlyai 0,1 és 1,3 közé esnek) (modellfeltevés). */
const LOG_W = 0.35;
/**
 * Lakosságarány: iskola, ár, munkanélküliség, a települési szolgáltatások minősége és az ingatlanadó terhe, évi korlát, felső határ (modellfeltevés, D 6.5); a vonzerő megszokásának ideje (hónap): a tartós különbség véges átköltözést okoz, nem örökké tartó növekedést vagy fogyást
 * (e nélkül állandó megye mellett is minden százéves futás ugyanabba az irányba sodródott).
 * Az adó terhe a megszokott kulcshoz (`S.c` `eco.ta`, lassú átlag) mért logaritmussal számít: a friss emelés taszít, a friss csökkentés vonz. A lakásárnak az a része, amely az adót árazza be (`S.c` `eco.tc`, a lakásár késésével), nem vonz: aki odaköltözik, olcsóbban vesz, de magasabb adót fizet.
 * E nélkül a magasabb adó és a támogatás elvonása vonzóbbá tette a települést.
 */
const SH_K = 0.4, SH_Q = 0.3, SH_P = 0.5, SH_U = 2, SH_S = 0.2, SH_T = 0.12, SH_YR = 0.01, SH_MAX = 0.2, SH_TAU = 180, TA_TAU = 180;
/** A térség megfelelői a vonzerőhöz: a térség munkanélkülisége és lakására ugyanazzal a késéssel követi a közös sokkot, mint a településé (a fenti UN_TAU, UB_TAU, HP_TAU, HP_AR, HP_U), ezért az országos vagy tagállami visszaesés önmagában nem teszi vonzóbbá a települést. Tárolva: `S.c` `reg.*`. */
function regionStep(c: Ctx): { u: number; p: number } {
  const C = c.S.c, R = rngFor(c.us, 'fic:region', 'm', c.day), at = (k: string, x: number): number => (C[k] = slow(x, R.f())); if (C['reg.u'] === undefined) Object.assign(C, { 'reg.u': r4(c.env.u.v), 'reg.ub': r4(c.env.u.v), 'reg.p': 0, 'reg.dp': 0 });
  const u = at('reg.u', C['reg.u'] + (c.env.u.v - C['reg.u']) / UN_TAU), ub = at('reg.ub', C['reg.ub'] + (u - C['reg.ub']) / UB_TAU), dp = at('reg.dp', (c.env.hou.v - HP_U * (u - ub) - C['reg.p']) / HP_TAU + HP_AR * C['reg.dp']); return { u, p: at('reg.p', C['reg.p'] + dp) };
}
/** Évi születések egy nőre ötéves korcsoportonként (3–8. csoport: 15–44 év), az országos arányok nagyságrendjében; fiúk aránya; a beköltözők kormegoszlása (modellfeltevés). */
const BIRTHS = [0.012, 0.055, 0.09, 0.095, 0.054, 0.012], WOMEN = 0.5, MOVERS = [0.06, 0.04, 0.03, 0.05, 0.14, 0.17, 0.14, 0.1, 0.07, 0.05, 0.04, 0.03, 0.03, 0.02, 0.01, 0.01, 0.005, 0.005];
/** Diplomások aránya: iskola és lakásár hatása, évi alkalmazkodás; politikai eltérés: évi alkalmazkodás, diplomások, jövedelem, bérlők, korlát, a ki- és beköltözők összetételének havi véletlen hatása; a bérlők aránya az árral (modellfeltevés, D 6.5). */
const GRAD_Q = 0.5, GRAD_P = 0.2, GRAD_YR = 0.03, DL_YR = 0.08, DL_G = 0.8, DL_I = 0.25, DL_R = 0.3, DL_MAX = 0.8, RENT_P = 0.15, DL_SD = 0.012;
/** A megyei szolgáltatás árának függése a megye költségvetési helyzetétől (modellfeltevés). */
const COUNTY_COST = 0.15;
/** Szomszéd települések: évi változás átlaga és szórása (népesség, ár), nyitó adókulcs és szórása (modellfeltevés). */
const NEAR_N = [0.001, 0.006], NEAR_P = [0, 0.02], NEAR_T = [0.012, 0.0004];
/** Cégnevek tagjai ágazatonként, és utcanevek a helyi tulajdonoshoz nem köthető cégekhez. */
const WORDS = [['Works', 'Mills', 'Packing', 'Foods', 'Tools'], ['Builders', 'Roofing', 'Carpentry', 'Masonry'], ['Market', 'Hardware', 'Bakery', 'Furniture', 'Garden Store'], ['Repair', 'Transport', 'Cleaning', 'Workshop', 'Bookkeeping'], ['Weekly', 'Courier', 'Local News'], ['Homes', 'Rentals', 'Properties']];
const STREETS = ['Main Street', 'Mill Road', 'Station Road', 'Bridge Street', 'Orchard Lane', 'Depot Street'];
/** A pénzmozgások számlálói: adózott eredmény; tőke a névtelen lakosságtól és külső vevőtől; a tőke kopása; külső tulajdonosok osztaléka; a lakók osztalékából adó és fogyasztás; külső eladóknak fizetett vételár; felszámoláskor elvesző saját tőke. */
export const MONEY = { profit: 'm.profit', xin: 'm.xin', wear: 'm.wear', xdiv: 'm.xdiv', use: 'm.use', xout: 'm.xout', liq: 'm.liq' } as const;

// ---------------------------------------------------------------- segédek
/** Lassan mozgó érték tárolása: négy tizedesre, valószínűségi kerekítéssel (különben a havi elmozdulás elveszne a kerekítésben). */
const slow = (x: number, u: number): number => Math.floor(x * 1e4 + u) / 1e4 + 0;
const inc = (S: FicState, k: string, v = 1): void => { S.c[k] = r4((S.c[k] ?? 0) + v); };
const main = (f: Firm): [Rid | 'x', number] => f.o.reduce((a, b) => (b[1] > a[1] ? b : a));
const local = (f: Firm): boolean => f.loc < 0;
/** A cég nyers ereje a versenyben. */
const pullOf = (f: Firm): number => dexp(PULL_Z * (f.z - 0.5)) * Math.sqrt(f.k / ENTRY_COST[f.s]);
/** A névvel követett helyi cégek és a névtelen versenytársak együttes vonzereje ágazatonként. */
function rivals(S: FicState): number[] { const A = DEMAND.map(() => UNNAMED); for (const b of rawOf(S.b)) { const f = S.b[b]; if (local(f)) A[f.s] += pullOf(f); } return A; }
/** Egy cég számlálóinak kulcsai (az azonosító tiszta függvénye). */
const FIRM_KEYS = new Map<Fid, { es: string; gd: string }>();
function keysOf(b: Fid): { es: string; gd: string } { let o = FIRM_KEYS.get(b); if (!o) { if (FIRM_KEYS.size > 2000) FIRM_KEYS.clear(); FIRM_KEYS.set(b, (o = { es: 'es:' + b, gd: 'gd:' + b })); } return o; }
/** Kielégítetlen kereslet aránya az ágazatban (0…1): amit nem névvel követett cég szolgál ki. Az alapítási kedv bemenete. */
export function gapsOf(S: FicState): number[] { return rivals(S).map((a) => r4(UNNAMED / a)); }
/** A település népessége: a korcsoportok összege. */
export const popOf = (S: FicState): number => { let n = 0; for (const x of S.z.age) n += x; return n; };
/** A névvel követett helyi cégek létszáma együtt. */
export const jobsOf = (S: FicState): number => { let n = 0; for (const b of rawOf(S.b)) if (local(S.b[b])) n += S.b[b].e; return n; };
/** A lakásár az országos jövedelmi szinthez, és reálértéken a nyitó naphoz képest. (Az `e.P` az ár és a helyi jövedelem aránya.) */
export const priceOf = (S: FicState): { rel: number; real: number } => ({ rel: r4(S.e.P * S.e.inc), real: r4(S.e.P * S.e.inc * (S.c['eco.ri'] ?? 1)) });
/** A lakosság tanulólétszámmal súlyozott iskolaminősége. */
function schoolQ(S: FicState): number { let n = 0, q = 0; for (const s of S.s) if (s.open) { n += s.n; q += s.n * s.q; } return n > 0 ? q / n : 0.5; }
/** Fokozatos korlát: kis értéknél maga az érték, nagynál ±1 felé simul (éles korlátnál a határon túli különbségek egyáltalán nem hatnának). */
const soft = (x: number): number => 2 * sigmoid(2 * x) - 1;
/** A négy települési szolgáltatás átlagos minősége. */
const serviceQ = (S: FicState): number => { let s = 0; for (const v of S.g.ql) s += v; return S.g.ql.length ? s / S.g.ql.length : 0.5; };
/** Viszonyítási értékek az első lépéskor (a nyitó helyzet értékei): iskola, biztonság, környezet, adókulcs, népesség, céges tőke, diplomások, politikai eltérés, a megye népessége, reáljövedelem. */
function refs(S: FicState): void {
  if (S.c['eco.n0'] !== undefined) return; let k = 0; for (const b of rawOf(S.b)) if (local(S.b[b])) k += S.b[b].k; const n = popOf(S);
  Object.assign(S.c, { 'eco.n0': r4(n), 'eco.q0': r4(schoolQ(S)), 'eco.s0': r4(S.q.q), 'eco.a0': r4(S.g.ql[2] ?? 0.5), 'eco.t0': r4(S.g.tau), 'eco.k0': r4(Math.max(1, k)), 'eco.d0': r4(S.z.grad), 'eco.l0': r4(S.z.dl), 'eco.ri': 1, 'eco.net': 0, 'eco.j': r4(jobsOf(S)), 'eco.lp': r4(S.e.P), 'eco.ln': r4(n), 'eco.lu': r4(S.e.un) });
}

// ---------------------------------------------------------------- térség
interface Region { city: number[]; near: { i: number; w: number }[] }
const REGION = new Map<number, Region>();
/** A befogadó megye körüli nagyvárosok vonzása (népesség / távolság²): a két legerősebb adja az ingázást, a legerősebb hat a bővülés célpontjait. A csomag tiszta függvénye. */
function region(host: number): Region {
  let o = REGION.get(host); if (o) return o; const C = countyCols(), xy = placeXY(), P = placeCol('p25'), L: { i: number; w: number }[] = [];
  for (let i = 0; i < Math.min(placeCount(), placeTierCount(1)); i++) { if (placeIsOverlay(i)) continue; const dx = xy.x[i] - C.x[host], dy = xy.y[i] - C.y[host]; L.push({ i, w: P[i] / Math.max(dx * dx + dy * dy, 1e-6) }); }
  L.sort((a, b) => b.w - a.w || a.i - b.i); REGION.set(host, (o = { city: L.slice(0, 2).map((x) => x.i), near: L.slice(0, GROW_CITIES) })); return o;
}
export const cityPull = (S: FicState): readonly number[] => region(S.o.host).city;
/** Egy tagállam gazdaságának eltérése a másikétól. Az előtörténetben és csonk állapotban nincs ilyen adat: 0. */
function ecoGap(c: Ctx, st: number, than: number): { g: number; u: number } {
  const a = c.pre ? undefined : c.us.st?.[st]?.eco, b = than < 0 ? undefined : c.us.st?.[than]?.eco; return a ? { g: a.g - (b?.g ?? 0), u: a.u - (b?.u ?? 0) } : { g: 0, u: 0 };
}
/** A két vonzó város és a megye tagállama közti különbség, vonzás szerint súlyozva. */
function around(c: Ctx): { g: number; u: number } {
  if (c.pre || !c.us.st?.length) return { g: 0, u: 0 }; const R = region(c.S.o.host), ps = placeCol('st'), hs = countyCols().st[c.S.o.host]; let g = 0, u = 0, w = 0;
  for (const n of R.near.slice(0, 2)) { const d = ecoGap(c, ps[n.i], hs); g += n.w * d.g; u += n.w * d.u; w += n.w; } return w > 0 ? { g: g / w, u: u / w } : { g: 0, u: 0 };
}
/** A megyével közös szolgáltatás árszorzója a megye költségvetési mutatójából (1 = átlagos); a fiction-town.ts szerződése ezzel számol. Az előtörténetben (`pre`) nincs korabeli megyei adat: 1. */
export function countyCost(us: UsState, S: FicState, pre = false): number { const f = !pre && us.cty?.fis ? getQ('cty.fis', us.cty.fis, S.o.host) : 0; return r4(1 - COUNTY_COST * (Number.isFinite(f) ? f : 0)); }
/** Kitalált szomszéd település mutatói egy évben: a mag, a név és az év tiszta függvénye; állapota és szereplője nincs. A név mindig jelöléssel jár. */
export function nearTown(us: UsState, S: FicState, i: number, y: number): { n: string; km: number; pop: number; P: number; tau: number } {
  const [n, pop, km] = castOf(S.id).near[i], y0 = Number(castOf(S.id).town.anchor.slice(0, 4)) + S.o.shift; let a = 0, p = 0, t = NEAR_T[0];
  for (let k = y0 + 1; k <= y; k++) { const r = rngFor(us, 'fic:near', n + '/' + k); a += r.n(NEAR_N[0], NEAR_N[1]); p = 0.9 * p + r.n(NEAR_P[0], NEAR_P[1]); t = NEAR_T[0] + 0.95 * (t - NEAR_T[0]) + r.n(0, NEAR_T[1]); }
  return { n: n + NEAR_MARK, km, pop: Math.round(pop * dexp(a)), P: r4(dexp(p)), tau: r4(t) };
}
/** A negyedek mutatói: név, lakosságarány, jövedelmi szorzó, saját lakásban élők aránya (a nyitó arány a lakásárral lassan mozog), árszorzó. */
export function quartersOf(S: FicState): { n: string; share: number; inc: number; own: number; price: number }[] {
  const p = dlog(Math.max(S.e.P, 0.05)); return castOf(S.id).town.quarters.map(([n, share, k, own]) => ({ n, share, inc: k, own: r4(clamp(own - RENT_P * p, 0.05, 0.95)), price: r4(S.e.P * S.e.inc * k) }));
}

// ---------------------------------------------------------------- cégek: név, alapítás, megszűnés, eladás
/** Cégnév: helyi tulajdonosnál a vezetéknév, különben utcanév, és az ágazat egyik szava. Nem lehet benne valós személy, lakó vagy archivált lakó neve; nem lehet élő cégé vagy a szereposztás cégéé. */
export function firmName(c: Ctx, s: Sector, key: string, own: Rid | 'x'): string {
  const r = rngFor(c.us, 'fic:firmname', key, c.day), W = WORDS[s], used = new Set(castOf(c.S.id).firm.map((f) => f[1])); for (const b in c.S.b) used.add(c.S.b[b].n);
  // a „vezetéknév + ágazati szó” egy lakó teljes neve is lehet, vagy azzal kezdődhet; ilyen szöveget a krónika nem fogad el
  const who = [...Object.values(c.S.r), ...c.S.a].map((x) => x.n), person = (n: string): boolean => who.some((x) => n.includes(x));
  const sur = own === 'x' ? '' : (c.S.r[own]?.n.split(' ').pop() ?? ''), w0 = r.int(0, W.length - 1), t0 = r.int(0, STREETS.length - 1);
  for (let i = 0; i < W.length * (STREETS.length + 1); i++) { const head = sur && i < W.length ? sur : STREETS[(t0 + Math.floor(i / W.length)) % STREETS.length], n = head + ' ' + W[(w0 + i) % W.length]; if (!used.has(n) && !person(n) && realNameIn(n) === null) return n; }
  return `${STREETS[t0]} ${W[w0]} ${c.S.nb}`;
}
/** A minőség célértéke: a legnagyobb tulajdonos felkészültségének és üzleti érzékének átlaga; külső tulajdonosnál 0,5. */
function skill(c: Ctx, f: Pick<Firm, 'o'>): number { const [i] = main(f as Firm), r = i === 'x' ? undefined : c.S.r[i]; return r ? 0.5 * (compEff(trait(c.us, r, T.com), ageOf(r, c.day)) + trait(c.us, r, T.biz)) : 0.5; }
/** Társtulajdonosok kapcsolatjele (`c`): csak nagykorú lakók között. */
function coTies(c: Ctx, f: Firm, on: boolean): void {
  const S = c.S, R = f.o.map((x) => x[0]).filter((i) => i !== 'x' && S.r[i]); for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
    const k = tieKinds(S, R[i], R[j]), has = k.includes('c'); if (on && !has) setTie(S, R[i], R[j], Math.max(getTie(S, R[i], R[j]), 0.3), k + 'c', S.t[R[i] + '|' + R[j]]?.[2] ?? S.t[R[j] + '|' + R[i]]?.[2] ?? c.day);
    else if (!on && has && !idsOf(S.b).some((b) => S.b[b] !== f && S.b[b].o.some((x) => x[0] === R[i]) && S.b[b].o.some((x) => x[0] === R[j]))) setTie(S, R[i], R[j], getTie(S, R[i], R[j]), k.replace('c', ''));
  }
}
/**
 * Cég alapítása. `k`: a tulajdonosok saját tőkéje együtt; a lakók a hányaduk szerint a vagyonukból fizetik (a külső tulajdonos része kívülről jön), a hiányzó tőkét induló hitel adja.
 * `null`: megtelt a cégek listája, valamelyik tulajdonos nem vállalhat céget, nincs elég vagyona, vagy hibás a hányadok összege.
 */
export const addFirm: AddFirm = (c, o) => {
  const S = c.S, ec = ENTRY_COST[o.s]; let sum = 0; for (const x of o.own) sum += x[1];
  if (Object.keys(S.b).length >= FCAPS.firms || !(o.k >= 0) || Math.abs(sum - 1) > 1e-3 || new Set(o.own.map((x) => x[0])).size !== o.own.length) return null;
  for (const [i, q] of o.own) if (!(q > 0) || (i !== 'x' && (mayHold(S, i, 'firm', c.day) !== null || S.r[i].w < q * o.k - 1e-6))) return null;
  const own = o.own.map(([i, q]): [Rid | 'x', number] => [i, r4(q)]), loan = Math.max(LOAN * ec, ec - o.k), b = 'b' + S.nb++;
  const f: Firm = { n: o.n, s: o.s, o: own, e: 1, k: r4(o.k + loan), d: r4(loan), z: 0.5, m: 0, since: c.day, loc: -1, org: 'g' };
  f.z = r4(clamp(0.5 + 0.5 * (skill(c, f) - 0.5) + 0.1 * rngFor(c.us, 'fic:newfirm', b, c.day).n(), 0.05, 0.95)); S.b[b] = f; touchIds(S.b);
  for (const [i, q] of own) if (i === 'x') inc(S, MONEY.xin, q * o.k); else { const r = S.r[i]; r.w = r4(r.w - q * o.k); if (r.loc < 0 && r.st === 'a') r.j = b; station(S.r[i], c.day, 'F', b); }
  const A = rivals(S)[o.s]; f.e = r4(Math.max(1, (0.5 * DEMAND[o.s] * pullOf(f)) / A / PER_WORKER[o.s])); coTies(c, f, true); inc(S, 'eco.open'); return b;
};
/** A cég kivezetése: a felszámolás maradéka a tulajdonosoké, a dolgozók állása megszűnik. */
export const closeFirm: CloseFirm = (c, b, why) => {
  const S = c.S, f = S.b[b]; if (!f) return; const left = Math.max(0, LIQ * f.k - f.d); let paid = 0;
  for (const [i, q] of f.o) { const r = i === 'x' ? undefined : S.r[i]; if (r) { r.w = r4(r.w + q * left); paid += q * left; station(S.r[i], c.day, 'Z', b); } } for (const [k, i, q] of owedOf(S, b)) { if (S.r[i]) { S.r[i].w = r4(S.r[i].w + q * left); paid += q * left; } delete S.c[k]; } inc(S, MONEY.liq, f.k - f.d - paid);
  for (const i of rawOf(S.r)) if (S.r[i].j === b) delete S.r[i].j;
  coTies(c, f, false); delete S.b[b]; touchIds(S.b); delete S.c['es:' + b]; delete S.c['eq:' + b]; delete S.c['gd:' + b]; inc(S, 'eco.close');
  ficLog(S, { d: c.day, k: 'firm.end', t: 'Megszűnt egy cég: ' + f.n + '.', why: why.length ? why : [`létszáma ${int(f.e)} fő volt`], b: [b], r: owners(f, S), wt: LOG_W * (1 + f.e / 25), ...(c.pre ? { pre: 1 as const } : {}) });
};
/** A gazdátlan hányadból kiskorú örököst illető részek: számlálókulcs, lakó, hányad. */
const owedOf = (S: FicState, b: Fid): [string, Rid, number][] => { const o: [string, Rid, number][] = [], p = `ow:${b}:`; if (S.c['es:' + b] !== undefined) for (const k of keys(S.c)) if (k.startsWith(p)) o.push([k, k.slice(p.length), S.c[k]]); return o; };
/** A gazdátlan hányad ügyének lezárása: ha külső tulajdonban marad, a kiskorú örökös részét a külső tulajdonos fizeti ki. */
function settle(S: FicState, b: Fid, price: number): void {
  for (const [k, i, q] of owedOf(S, b)) { if (S.r[i]) { S.r[i].w = r4(S.r[i].w + q * price); inc(S, MONEY.xin, q * price); } delete S.c[k]; } delete S.c['es:' + b]; delete S.c['eq:' + b];
}
const owners = (f: Firm, S: FicState): Rid[] => f.o.map((x) => x[0]).filter((i) => i !== 'x' && !!S.r[i]);
/** Évi eredmény és vételár: saját tőke és három évi nyereség (az adósság a céggel marad). */
const priceOfFirm = (f: Firm, profit: number): number => Math.max(0.1 * f.k, f.k - f.d + PRICE_Y * Math.max(0, profit));
/** A `from` tulajdonosok hányadának átadása egy vevőnek; a vételár a hányadok szerint oszlik meg. `part`: a külső tulajdonos (`x`) hányadából csak ennyi kel el (a gazdátlan rész); ennek árából a kiskorú örökös a saját részét kapja. */
function sell(c: Ctx, b: Fid, from: (Rid | 'x')[], to: Rid | 'x', price: number, why: (string | [string, EnvVal])[], part?: number): void {
  const S = c.S, f = S.b[b]; coTies(c, f, false); let q = 0, rest = 0; for (const [i, all] of f.o) if (from.includes(i)) { const s = i === 'x' && part !== undefined ? Math.min(part, all) : all; q += s; rest += all - s; const r = i === 'x' ? undefined : S.r[i]; if (r) { r.w = r4(r.w + s * price); if (r.j === b && i !== to) delete r.j; station(S.r[i], c.day, 'Z', b); } else { let due = 0; for (const [k, m, z] of owedOf(S, b)) { if (S.r[m]) { S.r[m].w = r4(S.r[m].w + z * price); due += z; } delete S.c[k]; } inc(S, MONEY.xout, (s - due) * price); } }
  const seller = from.filter((i) => i !== 'x' && S.r[i]); f.o = f.o.filter(([i]) => !from.includes(i)); if (rest > 1e-4) toOutside(f, rest); const at = f.o.find((x) => x[0] === to); if (at) at[1] = r4(at[1] + q); else f.o.push([to, r4(q)]); fixShares(f);
  if (to === 'x') inc(S, MONEY.xin, q * price); else { const r = S.r[to]; r.w = r4(r.w - q * price); if (r.loc < 0 && r.st === 'a' && !(r.j && S.b[r.j]) && local(f)) r.j = b; station(S.r[to], c.day, 'B', b); }
  coTies(c, f, true); delete S.c['es:' + b]; delete S.c['eq:' + b]; inc(S, 'eco.sale'); const who = to === 'x' ? 'külső befektető' : '{r0}';
  ficLog(S, { d: c.day, k: 'firm.sale', t: `Új tulajdonos: ${f.n}; vevő: ${who}.`, why: [`vételár ${int(q * price)} ezer dollár`, `megvett hányad ${pct(q, 0)}`, ...why].slice(0, 4), r: [...(to === 'x' ? [] : [to]), ...seller.filter((i) => i !== to)], b: [b], wt: LOG_W * (1 + f.e / 30), ...(c.pre ? { pre: 1 as const } : {}) });
}
/** A hányadok összege pontosan 1: a kerekítés maradéka a legnagyobb tulajdonosé. */
function fixShares(f: Firm): void { let s = 0; for (const x of f.o) s += x[1]; const m = main(f); m[1] = r4(m[1] + 1 - s); }
/** Helyi vevő: nagykorú, elég vagyonnal; az üzleti érzék és a kockázatvállalás szerint súlyozott sorsolás. */
function buyer(c: Ctx, r: Rng, price: number, not: readonly (Rid | 'x')[]): Rid | undefined {
  const L = idsOf(c.S.r).filter((i) => i !== c.S.me && c.S.r[i].w >= price && !not.includes(i) && c.S.r[i].st !== 's' && mayHold(c.S, i, 'firm', c.day) === null), t = (i: Rid, k: number): number => trait(c.us, c.S.r[i], k) - 0.5;
  return r.weighted(L, (i) => dexp(3 * t(i, T.biz) + 2 * t(i, T.risk)));
}
/** Gazdátlan hányadok (meghalt vagy a névsorból kikerült tulajdonos): külső kézbe kerülnek, és megkezdődik a vevőkeresés. */
function orphans(c: Ctx, shares: EcoIn['shares'], owed: NonNullable<EcoIn['owed']> = []): void {
  const S = c.S; for (const [b, q] of shares) { const f = S.b[b]; if (!f || !(q > 0)) continue; let s = 0; for (const x of f.o) s += x[1]; const miss = Math.min(q, 1 - s); if (miss > 1e-3) toOutside(f, miss); S.c['es:' + b] ??= c.day; inc(S, 'eq:' + b, q); }
  for (const [b, q, i] of owed) if (S.b[b] && S.r[i]) inc(S, `ow:${b}:${i}`, q);
  for (const [b] of shares) if (S.b[b]) fixShares(S.b[b]);
  for (const b of idsOf(S.b)) { const f = S.b[b], gone = f.o.filter(([i]) => i !== 'x' && !S.r[i]); if (!gone.length) continue; f.o = f.o.filter((x) => !gone.includes(x)); for (const x of gone) { toOutside(f, x[1]); inc(S, 'eq:' + b, x[1]); } fixShares(f); S.c['es:' + b] ??= c.day; }
}
function toOutside(f: Firm, q: number): void { const x = f.o.find((o) => o[0] === 'x'); if (x) x[1] = r4(x[1] + q); else f.o.push(['x', r4(q)]); }
/** A gazdátlan hányad havi sorsa: társtulajdonos, helyi vagy külső vevő; egy év után megszűnés, kisebb hányadnál külső tulajdonban marad. Igaz: a cég megszűnt. */
function estate(c: Ctx, b: Fid, profit: number, r: Rng): boolean {
  const S = c.S, f = S.b[b], from = S.c['es:' + b], has = f.o.find((x) => x[0] === 'x')?.[1] ?? 0, q = Math.min(has, S.c['eq:' + b] ?? has); if (q <= 0) { settle(S, b, 0); return false; }
  const price = priceOfFirm(f, profit), why = [`gazdátlan hányad ${pct(q, 0)}`], co = f.o.find(([i]) => i !== 'x' && S.r[i].w >= q * price)?.[0], u = r.f(), v = r.f();
  if (co !== undefined && u < 0.5) { sell(c, b, ['x'], co, price, why, q); return false; }
  if (u < ESTATE_P) { const to = v < SALE_LOCAL ? buyer(c, r, q * price, f.o.map((x) => x[0])) : undefined; if (to !== undefined) sell(c, b, ['x'], to, price, why, q); else if (f.m > 0) settle(S, b, price); return false; }
  if (c.day - from < ESTATE_M * 30.4) return false; if (q < ESTATE_MIN) { settle(S, b, price); return false; }
  closeFirm(c, b, [`${ESTATE_M} hónap alatt nem akadt örökös vagy vevő`, `gazdátlan hányad ${pct(q, 0)}`, `létszáma ${int(f.e)} fő volt`]); return true;
}
/** Fióktelep egy közeli nagyvárosban: a tőkét az anyacég adja, a tulajdonosok ugyanazok. */
function branch(c: Ctx, b: Fid, r: Rng): void {
  const S = c.S, f = S.b[b], ec = ENTRY_COST[f.s], at = r.weighted(region(S.o.host).near, (x) => Math.sqrt(x.w)); if (!at) return; const k = 0.6 * ec, id = 'b' + S.nb++;
  f.k = r4(f.k - k); S.b[id] = { n: f.n, s: f.s, o: f.o.map((x): [Rid | 'x', number] => [x[0], x[1]]), e: r4(Math.max(1, (0.5 * DEMAND[f.s]) / (GROW_RIVAL + 1) / PER_WORKER[f.s])), k: ec, d: LOAN * ec, z: f.z, m: 0, since: c.day, loc: at.i, org: 'g' }; touchIds(S.b);
  delete S.c['gd:' + b]; inc(S, 'eco.branch');
  ficLog(S, { d: c.day, k: 'firm.grow', t: `Fióktelep nyílt: ${f.n}, ${placeNames()[at.i]}.`, why: [`${GROW_MONTHS} hónapja ${pct(GROW_M, 0)} fölötti eredményhányad`, `eredményhányada ${pct(f.m)}`, `tőkéje ${int(f.k + k)} ezer dollár`], b: [b, id], r: owners(f, S), wt: LOG_W * (2), ...(c.pre ? { pre: 1 as const } : {}) });
}

// ---------------------------------------------------------------- a havi lépés
/** A nyereségadó hatása: az adózott nyereség szorzója a felépítés napjához képest. */
const keepOf = (c: Ctx): number => (1 - clamp(TAX0 - TAX_FED * c.env.taxF + c.env.cor / PROFIT_GDP, 0, 0.6)) / (1 - TAX0);
/** Kereslet ágazatonként. */
function demand(c: Ctx, permits: number, leak: number): number[] {
  const E = c.S.e, home = (popOf(c.S) / c.S.c['eco.n0']) * E.inc * ((1 - leak) / (1 - LEAK0)), shut = c.env.shut ? 1 - SHUT_D : 1;
  return DEMAND.map((M, s) => Math.max(0, M * (1 + (3 * OUTSIDE[s] + 1) * (c.env.g.v - G0)) * (OUTSIDE[s] + (1 - OUTSIDE[s]) * home) * (s === 1 ? permits : 1) * shut));
}
/** Évi eredmény adózás után. */
const profitOf = (c: Ctx, f: Firm, R: number, keep: number): number => { const p = R * (MARGIN + MARGIN_Z * (f.z - 0.5)) - FIXED * ENTRY_COST[f.s] * (1 - LAB_FIX * c.env.labF) - INTEREST * f.d; return p > 0 ? p * keep : p; };

/**
 * A gazdaság havi lépése. Bemenet: a névvel követett alapítók (saját tőkéjüket itt fizetik be), a gazdátlan cégrészek, az építési engedélyek a szokásoshoz képest (1), az ingatlanadó kulcsa.
 * Kimenet: `posts` a következő havi nyitott helyek ágazatonként a névvel követett álláskeresőkre jutó számban (összegük / álláskeresők száma = havi elhelyezkedési esély); `newFounder` alapítók a névtelen lakosságból:
 * a hívó nevez meg számukra lakót legalább `k` vagyonnal, majd a `foundNew` alapítja meg a céget; `closed` a hónapban megszűnt cégek; `lost` a hónapban megszűnt állások; `rev` a helyi saját bevétel évi üteme a nyitó települési jövedelem hányadában
 * (ingatlanadó, helyi forgalmi rész, díjak; a tagállami támogatás nincs benne).
 */
export const ecoMonth: EcoMonth = (c, x) => {
  const S = c.S, E = S.e, env = c.env, R = rngFor(c.us, 'fic:eco', 'm', c.day), D: number[] = []; for (let i = 0; i < 12; i++) D.push(R.f()); const hn = R.n(); refs(S);
  const permits = Math.max(0, x.permits), near = around(c), out: EcoOut = { posts: [], newFounder: [], closed: [], lost: 0, rev: 0 };
  // munkaerőpiac és jövedelem
  const labor = LABOR * popOf(S), un = clamp(env.u.v + (LOSS_W * S.c['eco.net']) / Math.max(1, labor), 0.01, 0.4);
  E.un = slow(E.un + (un - E.un) / UN_TAU, D[0]); E.ub = slow(E.ub + (E.un - E.ub) / UB_TAU, D[1]);
  const aim = clamp(1 - INC_U * (E.un - E.ub) - COMMUTE * INC_U * near.u - INC_WEL * env.welF + INC_TAX * env.taxF, 0.5, 1.5); E.inc = slow(E.inc + (aim - E.inc) / INC_TAU, D[2]);
  S.c['eco.ri'] = slow(S.c['eco.ri'] * (1 + env.rinc.v / 12), D[3]);
  // új tulajdonosok és alapítók
  orphans(c, x.shares, x.owed);
  for (const q of x.founders) { const r = S.r[q.r], ec = ENTRY_COST[q.s]; if (!r) continue; const k = Math.min(q.k, r.w); if (k < OWN_MIN * ec) { inc(S, 'eco.poor'); continue; } if (Object.keys(S.b).length >= FCAPS.firms) { inc(S, 'eco.cap'); continue; } start(c, q.r, q.s, k); }
  // cégek
  const leak = clamp(LEAK0 * (1 + LEAK_G * near.g), 0, 0.9), dem = demand(c, permits, leak), A = rivals(S), keep = keepOf(c), list = idsOf(S.b), staff = staffOf(S), C = S.c; let profit = 0, worn = 0, xdiv = 0, used = 0; const mm = DEMAND.map(() => [0, 0]);
  const busy = Math.max(0.2, 1 - EXIT_G * (env.g.v - G0));
  for (const b of list) {
    const f = S.b[b]; if (!f) continue; const K = keysOf(b), r = rngFor(c.us, 'fic:firm', b, c.day), u = [r.f(), r.f(), r.f(), r.f(), r.f()], zn = r.n(), town = local(f), a = pullOf(f), e0 = f.e;
    let rev: number; if (town) rev = (dem[f.s] * a) / A[f.s];
    else { const g = ecoGap(c, placeCol('st')[f.loc], countyCols().st[S.o.host] ?? -1), v = ecoGap(c, placeCol('st')[f.loc], -1); rev = (DEMAND[f.s] * Math.max(0, 1 + (3 * OUTSIDE[f.s] + 1) * (env.g.v + g.g - G0)) * (1 - (1 - OUTSIDE[f.s]) * INC_U * v.u) * a) / (GROW_RIVAL + a); }
    f.z = r4(clamp(f.z + (skill(c, f) - f.z) / Z_TAU + Z_SD * zn, 0.02, 0.98)); const p = profitOf(c, f, rev, keep); f.m = r4(p / Math.max(rev, 1)); profit += p / 12;
    if (p > 0) {
      const keepIn = Math.min(RETAIN * p / 12, Math.max(0, openingFirm(f.s, f.e, OUT_BAND).k - f.k * (1 - WEAR))), pay = Math.min(Math.max(0, f.d - DEBT_KEEP * f.k), p / 48), pool = p / 12 - keepIn - pay; f.k = r4(f.k + keepIn); f.d = r4(f.d - pay);
      for (const [i, q] of f.o) { const w = i === 'x' ? undefined : S.r[i]; if (w) { w.w = r4(w.w + OWN_KEEP * q * pool); used += (1 - OWN_KEEP) * q * pool; } else xdiv += q * pool; }
    } else f.d = r4(f.d - p / 12);
    const wear = f.k * WEAR; f.k = r4(Math.max(0.01, f.k - wear)); worn += wear; f.e = r4(Math.max(1, f.e + HIRE * (rev / PER_WORKER[f.s] - f.e)));
    if (f.e < e0) layoff(c, b, f, e0, staff[b]);
    const risk = busy * (EXIT0 + EXIT_DEBT * sigmoid(5 * (f.d / f.k - 0.8)) + EXIT_LOSS * sigmoid(-30 * (f.m + 0.12)));
    if (C[K.es] !== undefined) { if (estate(c, b, p, r)) { out.closed.push(b); out.lost += e0; continue; } }
    else if (u[0] < 1 - dexp(-risk / 12)) {
      const why: (string | [string, EnvVal])[] = [`eredményhányada ${pct(f.m)}`, `adóssága a tőkéje ${pct(f.d / f.k, 0)}-a`, [`gazdasági növekedés ${pct(env.g.v)}`, env.g]], all = f.o.map((o) => o[0]), price = priceOfFirm(f, p);
      if (u[1] < SALE_P * sigmoid(SALE_M * (f.m - 0.05)) * clamp(1 - f.d / f.k, 0, 1)) { const to = u[2] < SALE_LOCAL ? buyer(c, r, price, all) : undefined; if (to !== undefined || !(all.length === 1 && all[0] === 'x')) sell(c, b, all, to ?? 'x', price, [why[0], why[1]]); }
      else { closeFirm(c, b, [...why.map((w) => (typeof w === 'string' ? w : w[1].k === 'est' ? w[0] + EST_MARK : w[0])), `ilyen adatokkal a megszűnés esélye ${pct(1 - dexp(-risk))} évente`]); out.closed.push(b); if (town) out.lost += e0; continue; }
    } else if (u[3] < BID_P / 12) bid(c, b, p, r);
    const gd = K.gd; if (f.m > GROW_M && town) { const n = (C[gd] = (C[gd] ?? 0) + 1), [i] = main(f), t = i === 'x' ? 0 : trait(c.us, S.r[i], T.risk) - 0.5; if (n >= GROW_MONTHS && t > 0 && f.k > 2 * ENTRY_COST[f.s] && Object.keys(S.b).length <= FCAPS.firms - GROW_ROOM && u[4] < (GROW_P * dexp(2 * t)) / 12 && !Object.values(S.b).some((q) => q !== f && q.loc >= 0 && q.n === f.n)) branch(c, b, r); }
    else if (C[gd] !== undefined) delete C[gd];
    if (town) { mm[f.s][0] += f.m; mm[f.s][1]++; if (f.e < e0) out.lost += e0 - f.e; }
  }
  inc(S, MONEY.profit, profit); inc(S, MONEY.wear, worn); inc(S, MONEY.xdiv, xdiv); inc(S, MONEY.use, used);
  // belépés a névtelen lakosságból; a hely a hónapban még várható alapítóknak is számít
  const free = gapsOf(S); for (let s = 0; s < 6; s++) {
    const [m, n] = mm[s], rate = ENTRY0 * ENTRY_W[s] * dexp(ENTRY_M * clamp((n ? m / n : ENTRY_EMPTY) - ENTRY_MID, -0.4, 0.25)) * Math.max(0, 1 + ENTRY_G * (env.g.v - G0)) * (free[s] / ENTRY_GAP) ** 2;
    if (D[4 + s] >= rate / 12) continue; if (Object.keys(S.b).length + out.newFounder.length >= FCAPS.firms) { inc(S, 'eco.cap'); continue; }
    const key = `e${c.day}-${s}`; out.newFounder.push({ s: s as Sector, k: r4(ENTRY_COST[s] * (0.6 + rngFor(c.us, 'fic:entry', key).f())), key });
  }
  // a helyi cégek állásainak nettó csökkenése tizenkét hónapos emlékezettel (az új cégek felvétele ellensúlyozza)
  const now = jobsOf(S); S.c['eco.net'] = r4(S.c['eco.net'] * (1 - 1 / 12) + S.c['eco.j'] - now); S.c['eco.j'] = r4(now); out.lost = r4(out.lost);
  homes(c, x.tau, permits, hn, D[10], D[11]);
  out.rev = r4(x.tau * E.av + REV_SALES * (dem[2] / DEMAND[2]) + REV_FEE * permits); out.posts = posts(c, dem); if (c.m === 1) yearNews(c); return out;
};
/** Cég alapítása egy lakó egyedüli tulajdonában, névvel és krónikabejegyzéssel. */
function start(c: Ctx, own: Rid | 'x', s: Sector, k: number): Fid | null {
  const S = c.S, gap = gapsOf(S)[s], n = firmName(c, s, own + '/' + S.nb, own), b = addFirm(c, { n, s, own: [[own, 1]], k }); if (!b) return null;
  ficLog(S, { d: c.day, k: 'firm.new', t: own === 'x' ? `Új cég: ${n}; alapító: külső befektető.` : `Új cég: ${n}; alapító: {r0}.`, why: [`saját tőke ${int(k)} ezer dollár`, `névvel követett cég által ki nem szolgált kereslet ${pct(gap, 0)}`, [`gazdasági növekedés ${pct(c.env.g.v)}`, c.env.g]], ...(own === 'x' ? {} : { r: [own] }), b: [b], wt: LOG_W * (1.2), ...(c.pre ? { pre: 1 as const } : {}) }); return b;
}
/** Az `ecoMonth` által jelzett alapító cége, miután a hívó lakót nevezett meg neki (legalább `k` vagyonnal). Ha nem fért be a névsorba (`null`), a cég külső tulajdonnal indul. */
export function foundNew(c: Ctx, x: EcoOut['newFounder'][number], rid: Rid | null): Fid | null { return start(c, rid ?? 'x', x.s, x.k); }
/** A név szerint ismert dolgozók cégenként. */
function staffOf(S: FicState): Record<Fid, Rid[]> { const o: Record<Fid, Rid[]> = {}; const ids = idsOf(S.r), R = resOf(S); for (let k = 0; k < R.length; k++) { const j = R[k].j; if (j !== undefined && j[0] === 'b') (o[j] ??= []).push(ids[k]); } return o; }
/** Csökkenő létszámnál a név szerint ismert dolgozók (nem tulajdonosok) állása az arány szerint szűnik meg; nagyobb leépítés a krónikába kerül. */
function layoff(c: Ctx, b: Fid, f: Firm, e0: number, staff: readonly Rid[] = []): void {
  const S = c.S, cut = e0 - f.e; for (const i of staff) if (S.r[i]?.j === b && !f.o.some((x) => x[0] === i) && rngFor(c.us, 'fic:layoff', i, c.day).f() < cut / e0) delete S.r[i].j;
  if (cut >= CUT_N && cut / e0 >= CUT_R) ficLog(S, { d: c.day, k: 'firm.cut', t: `Leépítés: ${f.n}.`, why: [`létszám ${num(e0)} helyett ${num(f.e)} fő`, `eredményhányada ${pct(f.m)}`, [`gazdasági növekedés ${pct(c.env.g.v)}`, c.env.g]], b: [b], wt: LOG_W * (0.5 + cut / 10), ...(c.pre ? { pre: 1 as const } : {}) });
}
/** Azonos ágazatú versenytárs vételi ajánlata; az ár 1,2-szerese alatt a tulajdonos elutasítja, és a két fél viszonya romlik. */
function bid(c: Ctx, b: Fid, profit: number, r: Rng): void {
  const S = c.S, f = S.b[b], own = f.o.map((x) => x[0]), price = priceOfFirm(f, profit); if (own.every((i) => i === 'x')) return;
  const L = idsOf(S.b).filter((q) => q !== b && S.b[q].s === f.s && local(S.b[q])).map((q) => main(S.b[q])[0]).filter((i): i is Rid => i !== 'x' && i !== S.me && !!S.r[i] && !own.includes(i) && S.r[i].w >= price); if (!L.length) return;
  const by = L[r.int(0, L.length - 1)], k = r.n(BID_MU, BID_SD); if (k >= BID_OK && S.r[by].w >= k * price) sell(c, b, own, by, k * price, [`az ajánlat a becsült ár ${pct(k, 0)}-a`]);
  else { inc(S, 'eco.bid'); const o = own.find((i) => i !== 'x' && S.r[i]); if (o) setTie(S, by, o, getTie(S, by, o) - BID_TIE, undefined, S.t[by + '|' + o]?.[2] ?? S.t[o + '|' + by]?.[2] ?? c.day); }
}
/** Nyitott helyek a névvel követett álláskeresőkre: az elhelyezkedési esély a munkanélküliség és a tízéves átlag arányával mozog; az ágazati megoszlás a kereslettel és a cégek felvételével. */
function posts(c: Ctx, dem: readonly number[]): number[] {
  const S = c.S; let seek = 0; for (const r of resOf(S)) { if (r.st === 'a' && r.loc < 0 && !r.j) seek++; }
  const f = clamp((FIND * S.e.ub) / Math.max(0.01, S.e.un), 0.05, 0.6), w = JOB_MIX.map((x, s) => (x * dem[s]) / DEMAND[s]); let t = 0; for (const v of w) t += v; return w.map((v) => r4((Math.max(1, seek) * f * v) / Math.max(1e-6, t)));
}
/** Lakásár, állomány, üres lakások, adóalap. */
function homes(c: Ctx, tau: number, permits: number, noise: number, u1: number, u2: number): void {
  const S = c.S, E = S.e, C = S.c, p = dlog(E.P), hh = popOf(S) / C['eco.n0']; E.vac = r4(clamp(1 - hh / E.H, -0.1, 0.6));
  const t = HP_Q * (schoolQ(S) - C['eco.q0']) + HP_S * (S.q.q - C['eco.s0']) + HP_A * ((S.g.ql[2] ?? 0.5) - C['eco.a0']) - HP_V * (E.vac - VAC0) - HP_T * dlog(Math.max(tau, 1e-4) / Math.max(C['eco.t0'], 1e-4)) + c.env.hou.v - HP_U * (E.un - E.ub);
  const v = rngFor(c.us, 'fic:homes', 'm', c.day); E.dp = slow((t - p) / HP_TAU + HP_AR * E.dp + HP_SD * noise, v.f()); E.P = slow(E.P * dexp(E.dp), u1);
  E.H = slow(E.H * (1 + (clamp(BUILD0 + BUILD_P * p + BUILD_V * (VAC0 - E.vac), 0, BUILD_MAX) * permits - SCRAP) / 12), u2);
  let k = 0; for (const b of rawOf(S.b)) if (local(S.b[b])) k += S.b[b].k;
  const av = AV_HOME * E.P * E.inc * E.H * (1 - VAC0) + (1 - AV_HOME) * (AV_FIRM0 + (1 - AV_FIRM0) * Math.sqrt(k / C['eco.k0'])); E.av = slow(E.av + (av - E.av) / AV_TAU, v.f());
}
/** Januárban: a lakásár, a népesség és a munkanélküliség nagyobb elmozdulása a legutóbbi bejegyzés óta. */
function yearNews(c: Ctx): void {
  const S = c.S, E = S.e, C = S.c, pre = c.pre ? { pre: 1 as const } : {}, n = popOf(S), dp = E.P / C['eco.lp'] - 1, dn = n / C['eco.ln'] - 1, du = E.un - C['eco.lu'];
  if (Math.abs(dp) >= STEP_P) { ficLog(S, { d: c.day, k: 'homes', t: dp > 0 ? 'Drágultak a lakások a helyi jövedelmekhez képest.' : 'Olcsóbbak lettek a lakások a helyi jövedelmekhez képest.', why: [`az ár és a jövedelem aránya ${num(C['eco.lp'], 2)} helyett ${num(E.P, 2)}`, `üres lakások aránya ${pct(E.vac)}`, `helyi munkanélküliség ${pct(E.un)}`], wt: LOG_W * (0.8 + 5 * Math.abs(dp)), ...pre }); C['eco.lp'] = E.P; }
  if (Math.abs(dn) >= STEP_N) { ficLog(S, { d: c.day, k: 'pop', t: dn > 0 ? 'Nőtt a település népessége.' : 'Csökkent a település népessége.', why: [`${int(C['eco.ln'])} helyett ${int(n)} lakos`, `a megye lakosságának ${pct(S.z.sh, 2)}-a`, `az ár és a jövedelem aránya ${num(E.P, 2)}`], wt: LOG_W * (0.8 + 5 * Math.abs(dn)), ...pre }); C['eco.ln'] = r4(n); }
  if (Math.abs(du) >= STEP_U) { ficLog(S, { d: c.day, k: 'eco', t: du > 0 ? 'Nőtt a helyi munkanélküliség.' : 'Csökkent a helyi munkanélküliség.', why: [`helyi munkanélküliség ${pct(E.un)}, változás ${pp(du)}`, [`a tágabb térségben ${pct(c.env.u.v)}`, c.env.u], `a jövedelem az országos szint ${pct(E.inc, 0)}-a`], wt: LOG_W * (0.8 + 15 * Math.abs(du)), ...pre }); C['eco.lu'] = E.un; }
}

// ---------------------------------------------------------------- népesség
/** A megye népességének havi szorzója és az új érték: élő állapotban a motor oszlopából, előtörténetben és csonk állapotban a vándorlás üteméből. Első alkalommal a tárolt arányból indul. */
function county(c: Ctx, n: number): { now: number; k: number } {
  const S = c.S, old = S.c['eco.cp'] ?? r4(n / Math.max(S.z.sh, 1e-4)), live = !c.pre && c.us.cty?.pg ? countyCols().pop25[S.o.host] * dexp(getQ('cty.pg', c.us.cty.pg, S.o.host)) : 0;
  const g = live > 0 ? S.c['eco.pg'] : undefined, k = live > 0 ? (g === undefined ? 1 : live / g) : 1 + c.env.mig / 12000; if (live > 0) S.c['eco.pg'] = r4(live); return { now: live > 0 ? live : old * k, k };
}
/** Népesség havi lépése: korcsoportok (öregedés, halálozás, születés, költözés), a megyén belüli arány, a diplomások aránya és a politikai eltérés. A névvel követett lakók a korcsoportok részei. */
export function popMonth(c: Ctx): void {
  const S = c.S, z = S.z, C = S.c, G = z.age.length, r = rngFor(c.us, 'fic:pop', 'm', c.day), n = popOf(S), p = dlog(S.e.P), q = schoolQ(S), hc = county(c, n), reg = (refs(S), regionStep(c));
  const load = dlog(Math.max(S.g.tau, 1e-4) / Math.max(C['eco.t0'], 1e-4)), tc = C['eco.tc'] ?? 0, ta = C['eco.ta'] ?? load, pull = SH_Q * (q - 0.5) - SH_P * (p - tc - reg.p) + SH_U * (reg.u - S.e.un) + SH_S * (serviceQ(S) - 0.5) - SH_T * (load - ta), used = C['eco.pull'] ?? 0, ds = (SH_YR * soft((SH_K * (pull - used)) / SH_YR)) / 12, a: number[] = new Array(G); let born = 0;
  for (let i = 0; i < G; i++) {
    const age = i === G - 1 ? 89 : 5 * i + 2, die = 0.5 * (yearRate(0, age, c.y) + yearRate(1, age, c.y)); if (i >= 3 && i <= 8) born += z.age[i] * WOMEN * BIRTHS[i - 3];
    a[i] = z.age[i] * (1 - die / 12) * (i === G - 1 ? 1 : 1 - 1 / 60) + (i > 0 ? z.age[i - 1] / 60 : 0);
  }
  C['eco.pull'] = slow(used + (pull - used) / SH_TAU, r.f()); C['eco.tc'] = r4(tc + (-HP_T * (load - ta) - tc) / HP_TAU); C['eco.ta'] = r4(ta + (load - ta) / TA_TAU); a[0] += born / 12; let sum = 0; for (const v of a) sum += v; const want = Math.min(n * hc.k * (1 + ds), SH_MAX * hc.now), move = want - sum;
  for (let i = 0; i < G; i++) z.age[i] = r4(move >= 0 ? a[i] + move * MOVERS[i] : a[i] * (want / sum));
  C['eco.cp'] = r4(hc.now); z.sh = r4(want / hc.now);
  // a megye pártpárjának helycseréje: a tárolt eltérés és a célja is az új első párt felé mutat
  const top = c.env.top; if (top && (top[0] !== z.top[0] || top[1] !== z.top[1])) { if (top[0] === z.top[1] || top[1] === z.top[0]) { z.dl = r4(-z.dl); C['eco.sg'] = -(C['eco.sg'] ?? 1); } z.top = [top[0], top[1]]; }
  z.grad = slow(clamp(z.grad + (GRAD_YR / 12) * (C['eco.d0'] + GRAD_Q * (q - C['eco.q0']) + GRAD_P * p - z.grad), 0.05, 0.9), r.f());
  const aim = (C['eco.sg'] ?? 1) * (C['eco.l0'] + DL_G * (z.grad - C['eco.d0']) - DL_I * dlog(S.e.inc) + DL_R * RENT_P * p); z.dl = slow(clamp(z.dl + (DL_YR / 12) * (clamp(aim, -DL_MAX, DL_MAX) - z.dl) + (C['eco.sg'] ?? 1) * DL_SD * r.n(), -DL_MAX, DL_MAX), r.f());
}

// ---------------------------------------------------------------- a befolyás bemenete
/** Egy család része a névvel követettek vagyonából (a cégek saját tőkéjével), a helyi cégek állásaiból a tulajdon arányában, és a sajtóból (tulajdonrész × elérés). */
export const shareOf: ShareOf = (S, h) => shareTable(S)(S, h);
/** Minden család része egyetlen bejárásból: a visszaadott függvény a pillanatnyi állapotra szól (a januári befolyásszámítás minden leszármazást megkérdez). */
export function shareTable(S: FicState): ShareOf {
  const F = new Map<Hid, number[]>(), of = (h: Hid): number[] => { let v = F.get(h); if (!v) F.set(h, (v = [0, 0, 0])); return v; }; let all = 0, jobs = 0;
  for (const i of rawOf(S.r)) { const r = S.r[i], w = Math.max(0, r.w); all += w; of(r.fam)[0] += w; } for (const h in S.h) { const g = S.h[h].bg; if (g) { all += g[0]; of(h)[0] += g[0]; } } // a névtelenné vált családtagok vagyona is a családé
  for (const b of rawOf(S.b)) { const f = S.b[b], eq = Math.max(0, f.k - f.d); if (local(f)) jobs += f.e; for (const [i, q] of f.o) { if (i === 'x' || !S.r[i]) continue; const v = of(S.r[i].fam); all += q * eq; v[0] += q * eq; if (local(f)) v[1] += q * f.e; if (b === S.m.f) v[2] += q; } }
  return (_S, h) => { const v = F.get(h) ?? [0, 0, 0]; return { wealth: r4(all > 0 ? v[0] / all : 0), jobs: r4(jobs > 0 ? v[1] / jobs : 0), media: r4(v[2] * S.m.reach) }; };
}
