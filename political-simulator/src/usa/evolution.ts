/**
 * Alkotmányos és intézményi evolúció: alkotmánymódosítások (kongresszusi javaslat vagy tagállami kérelmek nyomán összehívott gyűlés; tagállami megerősítés), választási reformok,
 * új tagállamok felvétele (helyi népszavazás, kongresszusi törvény; csak az `us.st` egységei közül), intézményi szabályok átírása (vitalezárás, a bíróság létszáma és megbízatása,
 * cikluskorlátok, az elnökválasztás módja), reformmozgalmak, alkotmányos válságok, a demokratikus intézmények erősödése és gyengülése, a pártrendszer átalakulásának rögzítése.
 *
 * Minden változás a szabályokból és a szereplők döntéseiből következik: tárgyanként nyomás gyűlik (`evo.q`) a szimuláció állapotából (pl. az elektori és az országos szavazat
 * eltérése, elhúzódó leállások, torz körzetbeosztás, a bíróság és a közhangulat távolsága), ebből mozgalom, majd javaslat lesz, amelynek a rendes döntési úton kell átmennie
 * (congress.ts: propose; tagállami megerősítés a törvényhozások összetétele szerint; tagállami reform népszavazással vagy törvénnyel: states.ts).
 * Reform nem lép életbe magától: a csatlakozás, az elfogadás és a megerősítés mind kifejezett döntés. Normaszegő lépés kockázata nulla, amíg a döntő tisztséget valós személy tölti be.
 *
 * Írt mezők: `us.evo` (minden mező, az `evo.ru` kivételével, amelyet a rules.ts vezet); felvételkor az egység jogállása (`us.st[].k`, `adm`); saját kiegészítő állapot: `us.x.evolution`.
 * Események: `init`, `load`, `month`, `week`, `year`, `due:rat`, `law`, `ruling`, `rule`, `cycle`, `crisis`, `party`.
 *
 * A `due:rat` kulcsai: `<módosítás>` a tagállami döntések következő köre; `<módosítás>:in` a hatálybalépés napja; `rule:<kulcs>` törvénnyel elfogadott szabály hatálybalépése;
 * `adm:<ÁL>` a helyi népszavazás napja; `adm:<ÁL>:in` a felvétel napja.
 * A `crisis` értesítés kulcsa kívülről `<fajta>:<hivatkozás>` (nyitás), `<fajta>-end:…` vagy `end:<fajta>` (az ok megszűnt); a puszta `<fajta>` ennek a modulnak a saját jelzése.
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, type UsAdmission, type UsAmendment, type UsChamber, type UsCrisis, type UsCycle, type UsEvoEvent, type UsMeasure, type UsParty, type UsMovement, type UsState } from './types.ts';
import { dpow } from '../core/dmath.ts';
import { ymd } from '../core/calendar.ts';
import { nextDue, schedule, unschedule } from './calendar.ts';
import { checker } from './check.ts';
import { NONPART, decQ, idAt } from './cols.ts';
import * as D from './data.ts';
import { note, on } from './hooks.ts';
import { count, entries, int, num, pct, pp, usLog } from './log.ts';
import { DC, USPS, kindOf, stOf } from './office.ts';
import { clamp, clamp01, expit, keys, logit, r4, rngFor, usOf, usRng, yearOf } from './util.ts';
import { congressStart, electionDay, fedNum, fedRule, inaugurationDay, ruleLabelOf, ruleOk, setRule, stNum, stRule, type FedKey, type StKey } from './rules.ts';
import { admitSeats, holder, senIdx } from './seats.ts';
import { isFict } from './people.ts';
import { caucusWith, currents, dist, label, live, majors, party as partyRow, permissive, polarisation, pushCurrent, statePos } from './parties.ts';
import { DOMAIN_AXES, baseline, nudge, question, relLean } from './voters.ts';
import { college, compact, cycleOf, federalControl, isPresYear } from './elect-federal.ts';
import { stateElectionDay } from './elect-state.ts';
import { STALL_DAYS, applyPolicy, measure, propose, type Proposal } from './congress.ts';
import { orders } from './executive.ts';
import { bench, compactNear, rulingOf, trust } from './scotus.ts';
import { ballot, inSession } from './states.ts';
import { admitUnit, skew } from './census.ts';

/** Az alkotmánymódosítások tárgyai: felirat, a szabály, amelyet elfogadásuk átír (rules.ts kulcs és érték), és a nyomás tárgya, amelyből kinőnek. */
export interface AmendDef { hu: string; rule?: [string, number | string]; q: string }
export const AMENDMENTS: Record<string, AmendDef> = {
  npv: { hu: 'az elnök közvetlen választása országos népszavazattal', rule: ['ec.mode', 'npv'], q: 'ec' },
  'term.cong': { hu: 'a kongresszusi tagok cikluskorlátja', rule: ['cong.limit.h', 6], q: 'term' },
  'term.sc': { hu: 'a legfelsőbb bírák határozott idejű megbízatása', rule: ['sc.term', 18], q: 'court' },
  'sc.size': { hu: 'a Legfelsőbb Bíróság létszámának alkotmányos rögzítése', rule: ['scotus.size', 9], q: 'court' },
  bba: { hu: 'kiegyensúlyozott szövetségi költségvetés előírása', rule: ['fed.bal', 'y'], q: 'debt' },
  cfin: { hu: 'a kampányfinanszírozás szabályozhatósága', rule: ['cfin', 'limits'], q: 'money' },
  'dc.state': { hu: 'a főváros teljes kongresszusi képviselete', q: 'dc' },
  vote: { hu: 'a választójog szövetségi garanciái', q: 'vote' },
  era: { hu: 'a nemek egyenjogúságának alkotmányos rögzítése', q: 'rights' },
  'pres.limit': { hu: 'az elnöki cikluskorlát módosítása', q: 'pres' },
};
/** A nyomás tárgyai és feliratuk. */
export const SUBJECTS: Record<string, string> = {
  ec: 'az elnökválasztás rendje', term: 'a kongresszusi tagok hosszú szolgálata', court: 'a Legfelsőbb Bíróság összetétele', debt: 'a szövetségi költségvetés és az adósság', money: 'a kampányok finanszírozása',
  dc: 'a főváros képviselete', pr: 'Puerto Rico jogállása', vote: 'a választójog egyenlősége', maps: 'a körzethatárok torzítása', filibuster: 'a szenátusi vita lezárása', pres: 'az elnöki rendeletek köre',
  rights: 'az egyenlő jogok', house: 'a Képviselőház létszáma',
};

declare module './types.ts' {
  interface UsExt {
    /**
     * `why`: a kívülről érkezett nyomás okai tárgyanként [nap, mérték, ok]; `na`, `nm`: a módosítások és a mozgalmak számlálója; `np`: a normák betartásának állománya; `hp`: az intézmények állapotának részei;
     * `ec`: az utolsó öt elnökválasztás [év, eltért-e az elektori és az országos győztes, a kollégium előnye a megadott pártnak (arány), a párt]; `ac`: a szavazáshoz jutás átlaga és tagállami szórása;
     * `sk`: a kongresszusi beosztás torzítása tagállamonként a megadott párt (`skp`) javára; `mut`: a módosítás szövegének értéke, a korábbi érték, és hogy korábbi módosítást helyez-e hatályon kívül;
     * `in`: elfogadott, de még nem hatályos szabályok [szabály, érték, nap, módosítás]; `inw`: az okaik; `npv`: a népszavazati megállapodás hatályban van; `cr`: a futó válság döntő tisztsége; `wait`: a futó mellett fennálló további válságok (`by`: bírósági ügyben a megtagadó tisztség és betöltője).
     */
    evolution?: {
      why: Record<string, [number, number, string][]>; na: number; nm: number; np: number; hp: Record<string, number>;
      ec: [number, 0 | 1, number, PartyId][]; ac: [number, number]; sk: number[]; skp: PartyId;
      mut: Record<string, { v?: number | string; old?: number | string; rep?: string }>;
      in: [string, number | string, number, string][]; inw: Record<string, string[]>; npv?: 1; cr?: string; wait: (UsCrisis & { by?: string })[];
    };
  }
}
type Ext = NonNullable<NonNullable<UsState['x']>['evolution']>;
const ext = (us: UsState): Ext => { const x = us.x?.evolution; if (!x) throw new Error('az intézményi evolúció állapota hiányzik (init vagy load nem futott)'); return x; };
const rngE = (w: World): ReturnType<typeof usRng> => usRng(w, 'us:evolution');

// ================================================================ állandók
// Minden szám modellfeltevés; a mérce a megjegyzésben áll. Az alkotmányos alapütem közismert: 27 elfogadott módosítás ≈ 235 év alatt, a legutóbbi 1992-ben; a legutóbbi felvétel 1959-ben.
/** A nyomás havi közeledése a célértékéhez: felfelé gyorsabb (felezési idő ≈ 11 hónap), lefelé lassú (≈ 34 hónap). Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a nagy intézményi viták (1968–70, 2000 és 2016 után) néhány évig maradtak napirenden. */
const UP = 0.06, DOWN = 0.02;
/** Ettől a nyomástól terjeszt elő módosítást vagy intézményi törvényt az, akinek érdeke és eszköze van; `AM_H`, `ST_H`: a havi esély teljes nyomásnál és teljes támogatásnál. Modellfeltevés; mérce: a Kongresszus valamelyik háza 1995 óta évtizedenként néhány módosításról szavazott (költségvetési egyensúly, cikluskorlát, közismert adat), elfogadott javaslat 1978 óta nem volt; a vitalezárás szabályát a javaslatoknál 1975 óta, a bíróság létszámát 1869 óta nem módosították. */
const THR = 0.42, AM_H = 0.25, ST_H = 0.05;
/** Lezárt ügy után ennyi napig nem kerül újra napirendre ugyanaz a tárgy (modellfeltevés: a következő Kongresszusig; mérce (közismert, nincs az adatcsomagban): az ismételten benyújtott javaslatok kongresszusonkénti üteme). */
const COOL = 730, COOL_ADM = 1100;
/** A megerősítés határideje években (mérce (közismert, nincs az adatcsomagban): a 20. század módosításainak szokásos hétéves határideje). */
const RAT_Y = 7;
/** A tagállami törvényhozások havi esélye arra, hogy a kérdést napirendre veszik: ülésszakban (január–június) és azon kívül; elutasítás után ritkábban. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a sikeres huszadik századi módosítások megerősítése jellemzően 4–48 hónapig tartott. */
const RAT_IN = 0.2, RAT_OUT = 0.03, RAT_AGAIN = 0.2;
/** A gyűlés összehívásától való tartózkodás (log-esély): egy gyűlés napirendje nem korlátozható biztosan, ezért a törvényhozások a kérelmet nehezebben fogadják el, mint egy kész szöveget. Modellfeltevés; mérce: gyűlés 1789 óta soha nem ült össze, a költségvetési egyensúly ügyében az 1980-as években 32 kérelem gyűlt össze a szükséges 34-ből, majd több tagállam visszavonta (közismert adat). */
const APP_FEAR = 0.4;
/** A törvényhozók szavazatának súlyai (log-esély): a fennálló rend előnye, a közvélemény, az irány, a mozgalom, a kamarák egyszeri eltérése. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): az 1972-ben javasolt egyenjogúsági módosítást 1982-ig 35 tagállam erősítette meg, a megállapodáshoz (NPVIC) 2007 óta csak az egyik párt vezette tagállamok csatlakoztak. */
const L_SQ = 0.6, L_PUB = 1.2, L_ID = 25, L_MV = 0.8, L_SD = 0.03;
/** A frakciófegyelem: a párt átlagos álláspontjának ennyiszeres súlya dönt a tagok szavazatáról. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a megállapodáshoz (NPVIC) csatlakozó törvényhozásokban a szavazás szinte teljesen pártvonalon ment végbe. */
const L_WHIP = 2.5;
/** A tagállami közvélemény eltérése az országostól az irány és a tagállam pártállása szerint. Modellfeltevés; mérce: a 2026-os intézményi népszavazások (adatcsomag) azonos témájú arányainak 10–15 pontos tagállami szórása. */
const PUB_LEAN = 6;
/** A megállapodás (NPVIC): a kérdés napirendre kerülésének éves esélye teljes nyomásnál, és a csatlakozó tagállam elvesző súlya a döntő tagállamok között. Modellfeltevés; mérce (a csatlakozások száma és éve az adatcsomag `npv` szabályából, a küszöb a dokumentált 2024-es eredményekből): 19 csatlakozás 2007 és 2026 között, köztük egyetlen olyan sincs, ahol a legutóbbi elnökválasztás 3 pontnál szorosabb volt. */
const NPV_H = 0.45, NPV_PIVOT = 2.6, NPV_W = 0.03;
/** Az érvénytelenített megállapodás ennyi napig nem kerül újra a tagállamok napirendjére (modellfeltevés: a bíróság összetétele egy évtizedes távlatban változik érdemben; mérce (közismert, nincs az adatcsomagban): a bírák átlagosan évtizedeket átfogó szolgálata; a hivatalban lévőké az adatcsomag `justices` táblájából). */
const VOID = 3650;
/** Helyi népszavazás a tagállami jogállásról: havi esély, ha a helyi kormányzat támogatja, illetve ha nem. Mérce: Puerto Rico hét jogállási népszavazása 1967 és 2024 között, a fővárosé 2016-ban (közismert adatok, nincsenek az adatcsomagban). */
const ADM_PRO = 0.02, ADM_CON = 0.001;
/** A tagállami jogállás helyi támogatottsága. Modellfeltevés; mérce: a főváros 2016-os (≈ 86%) és Puerto Rico 2020-as és 2024-es (≈ 53 és 59%) szavazása (közismert adatok, nincsenek az adatcsomagban); a többi területen nem volt ilyen szavazás. */
const LOCAL: Record<string, number> = { DC: 0.82, PR: 0.55 }, LOCAL_REST = 0.3;
/** Ennél kisebb népességű terület nem kezdeményez magától felvételt (modellfeltevés: a legkisebb mai tagállam népességének nagyságrendje). */
const ADM_POP = 500_000;
/** Mozgalmak: születésük havi esélye a küszöb fölötti nyomás és a bizalmatlanság arányában, erejük havi közeledése, a megszűnés határa. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): egyidejűleg néhány országos reformmozgalom működik (CAPS.mv = 20 a tárolási korlát). */
const MV_THR = 0.36, MV_H = 0.12, MV_K = 0.05, MV_END = 0.12;
/** Egy mozgalom kezdeményezésének havi esélye teljes erőnél. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): 2018 és 2024 között nagyjából évi egy-két tagállami választási reform-kezdeményezés jutott szavazásig. */
const MV_BALLOT = 0.05;
/** A normák állományának közeledése a nyugalmi szintjéhez (`NORM_K`, felezési idő 10 év), illetve a két mért mutató havi simítása. Modellfeltevés; mérce (a motor saját adatai, nem az amerikai csomag): a motor kezdőnapi intézményi mutatóinak lassú, évtizedes mozgása (V-Dem). */
const NORM_K = 0.0058, HEALTH_K = 0.03;
/**
 * A normák nyugalmi szintje az állapotból (`normRest`): `commit` a hatalmat gyakorló pártok demokratikus és jogállami elkötelezettségének, `trust` a közbizalomnak a súlya, `polar` a programok távolságának levonása a kezdőnapihoz mérve, `base` az
 * állandó; `pres` az elnök pártjának súlya a képviselőházi helyarányokkal szemben. A válságok és a szabályváltozások közvetlenül a normákat mozdítják (`shift`). Modellfeltevés, a súlyokhoz dokumentált mérce nincs; az állandó úgy áll, hogy a
 * kezdőnap 0,75 körül induljon (a többi mutatóval azonos nagyságrend).
 */
const NORM = { base: 0.28, commit: 0.6, trust: 0.2, polar: 0.15, pres: 0.4 } as const;
/** Válság: az elhúzódó leállás napjai, a kiéleződés heti esélye (csak kitalált döntő tisztségviselőnél). A bírósági döntés megtagadása a federalism.ts állapotfüggő esélyével (`complyChance`) ér véget. Modellfeltevés; mérce: a dokumentált leállások 1–43 napja (a leghosszabb 76); a nyílt engedetlenség a Legfelsőbb Bíróság döntésével szemben tagállami szinten ritka (1957; közismert, nincs az adatcsomagban). */
const SHUT_DAYS = 30, ESCAL = 0.06;

const sq = (x: number): number => x * x;
const frac = (v: number | string): number => { const [a, b] = String(v).split('/').map(Number); return b ? a / b : 0.5; };
const bloc = (us: UsState, id: PartyId | ''): 1 | -1 | 0 => { if (!id) return 0; const [a, b] = us.env.top, c = id === a || id === b ? id : us.par.some((p) => p.id === id && p.end === undefined) ? caucusWith(us, id) : ''; return c === a ? 1 : c === b ? -1 : 0; };
const isState = (us: UsState, st: number): boolean => us.st[st].k === 'state';
const states = (us: UsState): number[] => { const S = us.st, o: number[] = []; for (let i = 0; i < S.length; i++) if (S[i].k === 'state') o.push(i); return o; };
const nStates = (us: UsState): number => { let n = 0; for (const u of us.st) if (u.k === 'state') n++; return n; };
const shut = (us: UsState, k: string, day: number): boolean => (us.evo.shut[k] ?? 0) > day;
/** A bizalmatlanság 0…1: a motor intézményi bizalmának és az országos közhangulatnak (elégedettség) az átlagából (egyenlő súly: modellfeltevés). */
const distrust = (w: World): number => { const c = w.countries.USA; return c ? clamp01(1 - (c.eco.trust + c.satisfaction / 100) / 2) : 0.5; };

/** Az intézményi változások történetének bővítése (a legrégebbi tagállami, majd a legrégebbi egyéb tételek hullanak ki, kötegben). */
function record(w: World, k: string, t: string, why: string[], fx: string[], st?: number): void {
  const E = usOf(w).evo, e: UsEvoEvent = { d: w.day, k, t, lv: st === undefined ? 'F' : 'S', why: why.slice(0, CAPS.why), fx: fx.slice(0, CAPS.fx) }; if (st !== undefined) e.st = st; E.h.push(e);
  if (E.h.length <= CAPS.evoH) return; let n = E.h.length - CAPS.evoH + 15; const drop = new Set<UsEvoEvent>();
  for (const lv of ['S', 'F']) for (const x of E.h) if (n > 0 && x !== e && x.lv === lv && !drop.has(x)) { drop.add(x); n--; } E.h = E.h.filter((x) => !drop.has(x));
}

// ================================================================ nyomás
/** Az elektori rend mérőszámai: a döntő tagállam különbségének eltérése az országostól a `top[0]` javára (pozitív: a kollégium az ő javára torzít). */
function tipBias(m: readonly number[], ev: readonly number[], nat: number): number {
  const o = m.map((_, i) => i).filter((i) => ev[i] > 0).sort((a, b) => m[b] - m[a] || a - b); let n = 0, s = 0; for (const i of o) n += ev[i];
  for (const i of o) { s += ev[i]; if (2 * s > n) return m[i] - nat; } return 0;
}
/** A kollégium átlagos előnye a `top[0]` tömbnek a tárolt választásokon. */
function ecBias(us: UsState): number { let s = 0, n = 0; for (const [, , b, p] of ext(us).ec.slice(-3)) { s += p === us.env.top[0] ? b : p === us.env.top[1] ? -b : 0; n++; } return n ? s / n : 0; }
/** A legutóbbi elnökválasztás tagállami különbségei és a döntő tagállam eltérése (egy havi körben minden tagállamra ugyanaz). */
interface Pivot { ev: number[]; m: number[]; t: number }
function pivot(us: UsState): Pivot {
  let i = us.el.hist.length - 1; while (i >= 0 && !us.el.hist[i].stm) i--; const c: UsCycle | undefined = us.el.hist[i], ev = us.st.map((u) => u.ev);
  let m: number[]; if (c?.stm) m = Array.from(decQ('cyc.stm', c.stm)); else { const v = D.leanStateVotes(2024), s = us.par.find((p) => p.id === us.env.top[0])?.code === 'R' ? -1 : 1; m = Array.from(v.d, (d, k) => (s * (d - v.r[k])) / Math.max(1, d + v.r[k])); }
  while (m.length < ev.length) m.push(0); return { ev, m, t: tipBias(m, ev, 0) };
}
/** Egy tagállam súlya a döntő tagállamok között 0…1: a legutóbbi elnökválasztáson a döntő tagállamtól mért távolságából. */
const pivotal = (p: Pivot, st: number): number => (p.ev[st] > 0 ? expit(4 * (1 - Math.abs(p.m[st] - p.t) / NPV_W)) : 0);
/** A szavazáshoz jutás mutatója egy egységben 0…1: regisztráció, előzetes és levélszavazás, igazolványszabály (egyenlő súlyú összetevők; modellfeltevés, a sorrend a szabályok szigorúságáé). */
function access(w: World, st: number): number {
  const v = String(stRule(w, st, 'vid')), m = String(stRule(w, st, 'mail')), e = String(stRule(w, st, 'early'));
  return ((stNum(w, st, 'avr') === 1 ? 1 : 0) + (stNum(w, st, 'sdr') === 1 ? 1 : 0) + (e === 'y' ? 1 : e === 'x' ? 0.3 : 0) + (m === 'n' ? 0.4 : 1) + (v === '0' ? 1 : v === 'n' ? 0.8 : v === 'p' ? 0.6 : v === 'sn' ? 0.4 : 0.1)) / 5;
}
function accessStats(w: World): [number, number] {
  const us = usOf(w), a = states(us).map((i) => access(w, i)); let m = 0; for (const x of a) m += x; m /= a.length || 1; let v = 0; for (const x of a) v += sq(x - m); return [r4(m), r4(Math.sqrt(v / (a.length || 1)))];
}
/** A bíróságon a `top[0]` tömbhöz köthető kinevezések aránya, és a betöltetlen helyek aránya. */
function benchOf(us: UsState): { a: number; vac: number } { const b = bench(us), n = us.fed.sc.j.length; return { a: b.lean, vac: n ? 1 - b.n / n : 0 }; }
/** Az átlagos torzítás nagysága a legalább öt képviselőt adó tagállamokban, és az iránya a `top[0]` javára. */
function mapSkew(us: UsState): { abs: number; dir: number } {
  const x = ext(us), s = x.skp === us.env.top[0] ? 1 : x.skp === us.env.top[1] ? -1 : 0; let a = 0, d = 0, n = 0;
  us.st.forEach((u, i) => { if (u.k !== 'state' || u.hs < 5) return; a += u.hs * Math.abs(x.sk[i]); d += u.hs * x.sk[i] * s; n += u.hs; }); return n ? { abs: a / n, dir: d / n } : { abs: 0, dir: 0 };
}
/** A többség elakadt szenátusi ügyeinek száma az utolsó két évben. */
const stalled = (us: UsState, day: number): number => { let n = 0; for (const m of us.fed.done) if (m.res === 'blocked' && (m.d1 ?? 0) > day - STALL_DAYS && m.k !== 'nom') n++; return n; };
/** Az utolsó két évben kiadott, hatályban lévő elnöki rendeletek száma. */
const recentOrders = (us: UsState, day: number): number => orders(us).filter((o) => o.d > day - 730).length;
/** A helyi támogatottság a tagállami jogállás mellett: a feltételezett szint és a helyi vezetés pártjának programja (a jogállást támogató helyi párt dokumentáltan a PNP). */
function localPro(us: UsState, st: number): { base: number; pro: boolean } {
  const id = us.st[st].id, g = us.st[st].off.G, code = us.par.find((p) => p.id === g?.p)?.code, base = LOCAL[id] ?? LOCAL_REST;
  return { base, pro: id === 'PR' ? code === 'PNP' : base > 0.5 };
}

/** Tárgyanként a célérték (0…1) és a mérhető ok szövege. A súlyok modellfeltevések: a kezdőnapon minden tárgy a küszöb (`THR`) alatt marad, mert 2026 végén egyetlen módosítás sem állt az egyik ház szavazása előtt. */
const TARGET: Record<string, (w: World, us: UsState, day: number) => { t: number; why: () => string }> = {
  ec: (_w, us) => { const E = ext(us).ec; let m = 0; for (const e of E) m += e[1]; const s = E.length ? m / E.length : 0, b = ecBias(us); return { t: 0.1 + 0.55 * s + 3 * Math.abs(b), why: () => `az utolsó ${E.length} mért elnökválasztásból ${m} alkalommal az országos szavazás vesztese kapta az elektorok többségét; a döntő tagállam ${pp(Math.abs(b))} eltérése az országostól` }; },
  term: (w, us) => { let n = 0, k = 0; for (const s of us.fed.hou) if (s.h) { n += s.n ?? 1; k++; } const y = k ? (n / k) * fedNum(w, 'house.term') : 0, d = distrust(w), lim = fedNum(w, 'cong.limit.h') > 0; return { t: lim ? 0 : d - 0.07 + 0.02 * Math.max(0, y - 8), why: () => `a képviselők átlagosan ${num(y)} éve szolgálnak, az intézmények iránti bizalom és a közhangulat átlaga ${pct(1 - d, 0)}` }; },
  court: (_w, us) => { const c = trust(us), b = benchOf(us); return { t: 0.05 + 0.75 * (1 - c) * (0.6 + 0.8 * Math.abs(b.a - 0.5)) + 0.6 * b.vac, why: () => `a bíróság megítélése a szimulációban ${pct(c, 0)}, a betöltetlen helyek aránya ${pct(b.vac, 0)}` }; },
  debt: (_w, us, day) => { const b = us.fed.bud, y = yearOf(day); let n = b.shut ? day - b.shut.from : 0; for (const h of b.hist) if (h[0] >= y - 2) n += h[1]; return { t: 0.05 + 0.3 * clamp(b.debt - 0.4, 0, 1.5) + 0.0009 * Math.min(150, n) + 0.4 * (b.dlc?.sev ?? 0), why: () => `a szövetségi adósság a GDP ${pct(b.debt, 0)}-a, az utóbbi évek leállási napjai: ${int(n)}` }; },
  money: (w, us) => { const o = String(fedRule(w, 'cfin')), d = distrust(w); let c = 0; for (const p of majors(us)) c += p.dis / 2; return { t: o === 'open' ? 0.06 + 0.9 * d + 0.3 * c : 0.05, why: () => `a kampánykiadásoknak ${o === 'open' ? 'nincs' : 'van'} korlátja, a két nagy párt átlagos hitelvesztése ${pct(c, 0)}` }; },
  dc: (w, us) => ({ t: isState(us, DC) ? 0 : 0.05 + 0.4 * localPro(us, DC).base, why: () => `a főváros ${int(us.st[DC].pop)} lakosának nincs szavazati jogú képviselője` + (stRule(w, DC, 'status.cong') === 'd' ? ' (küldötti hely)' : '') }),
  pr: (_w, us) => { const i = stOf('PR'), l = localPro(us, i); return { t: isState(us, i) ? 0 : 0.05 + 0.4 * l.base + (l.pro ? 0.1 : 0), why: () => `a sziget ${int(us.st[i].pop)} lakosának nincs szavazati jogú képviselője; a helyi vezetés ${l.pro ? 'támogatja' : 'nem támogatja'} a tagállami jogállást` }; },
  vote: (_w, us) => { const [m, s] = ext(us).ac, e = us.el.ec, d = e && e.stg !== 'done' ? e.disp?.length ?? 0 : 0; return { t: 0.05 + 1.1 * s + 0.35 * (1 - m) * (1 - m) + 0.08 * Math.min(4, d), why: () => `a szavazáshoz jutás mutatója a tagállamokban átlagosan ${pct(m, 0)}, a szórása ${num(100 * s, 0)} pont` }; },
  maps: (_w, us) => { const s = mapSkew(us).abs; return { t: 0.08 + 3 * s, why: () => `a nagyobb tagállamok beosztása átlagosan ${pp(s)} eltérést okoz a helyek és a szavazatok aránya között` }; },
  filibuster: (w, us, day) => { const n = stalled(us, day), f = frac(fedRule(w, 'cloture.leg')) > 0.5; return { t: f ? 0.06 + 0.055 * Math.min(14, n) : 0, why: () => `két év alatt ${n} többségi javaslat akadt el a szenátusi vita lezárásán` }; },
  pres: (_w, us, day) => { const n = recentOrders(us, day); return { t: 0.05 + 0.05 * Math.min(14, n), why: () => `két év alatt ${n} jelentős elnöki rendelet született` }; },
  rights: (_w, us) => { const I = states(us), f = (dom: number): number => { let m = 0, v = 0; for (const i of I) m += us.st[i].pol[dom]; m /= I.length; for (const i of I) v += sq(us.st[i].pol[dom] - m); return Math.sqrt(v / I.length); }, s = (f(7) + f(11)) / 2, p = us.fed.pol[11]; return { t: 0.05 + 0.9 * s + 0.5 * Math.max(0, p - 0.5), why: () => `a tagállamok jogi szabályozásának szórása ${num(100 * s, 0)} pont, a szövetségi állás ${num(100 * p, 0)} pont a 100-ból` }; },
  house: (w, us) => { let p = 0; for (const i of states(us)) p += us.st[i].pop; const n = fedNum(w, 'house.size'), r = p / n; return { t: 0.1 + 0.5 * Math.max(0, r / 760_000 - 1), why: () => `egy képviselőre átlagosan ${int(r)} lakos jut (${int(n)} hely)` }; },
};

/** Egy tárgy felgyűlt nyomása 0…1 és a nyomás hozzáadása (a hívó modul a saját eseményéből; a `why` a napló oka lesz, amikor a nyomásból mozgalom vagy javaslat nő ki). */
export function pressure(us: UsState, q: string): number { return us.evo.q[q] ?? 0; }
export function press(w: World, q: string, x: number, why: string): void {
  if (!Object.hasOwn(SUBJECTS, q)) throw new Error('ismeretlen reformtárgy: ' + q); const us = usOf(w), E = us.evo, o = E.q[q] ?? 0; if (!Number.isFinite(x) || !x) return;
  E.q[q] = r4(clamp01(x > 0 ? o + x * (1 - o) : o + x)); const X = ext(us), a = (X.why[q] ??= []); a.push([w.day, r4(x), why]);
  if (a.length > 3) { let i = 0; for (let k = 1; k < a.length - 1; k++) if (Math.abs(a[k][1]) < Math.abs(a[i][1])) i = k; a.splice(i, 1); }
}
/** Egy tárgy okai a naplóhoz: a nyomás mértéke, a mért állapot, és az utóbbi évek hozzáadott okai közül a legnagyobb. */
function causesOf(w: World, q: string): string[] {
  const us = usOf(w), t = TARGET[q], a = (ext(us).why[q] ?? []).filter((e) => e[1] > 0 && e[0] > w.day - 2200).sort((x, y) => y[1] - x[1] || y[0] - x[0])[0], out = [`a felgyűlt reformnyomás ${pct(pressure(us, q), 0)} (${SUBJECTS[q]})`];
  if (t) out.push(t(w, us, w.day).why()); if (a) out.push(a[2]); return out;
}
let TARGET_KEYS: string[] | null = null;
function stepPressure(w: World): void {
  const us = usOf(w), q = us.evo.q, X = ext(us);
  for (const k of (TARGET_KEYS ??= keys(TARGET))) { const t = clamp01(TARGET[k](w, us, w.day).t), o = q[k] ?? 0; q[k] = r4(clamp01(o + (t > o ? UP : DOWN) * (t - o))); }
  if (ymd(w.day).m === 1) for (const k of keys(X.why)) { X.why[k] = X.why[k].filter((e) => e[0] > w.day - 3650); if (!X.why[k].length) delete X.why[k]; }
}

// ================================================================ a javaslatok támogatottsága
/**
 * Egy javaslat támogatói képe: `pos` a javaslattevők iránya a négy tengelyen, `base` az országos támogatottság, `gain` a `top[0]` tömb várható nyeresége (log-esély; a másik tömbé az ellentettje), `dom` a szavazási modell területe.
 * Az irányok és a támogatottságok modellfeltevések; ahol az adatcsomag 2026-os intézményi népszavazásai közt van azonos témájú, az alap annak az átlaga (`theme`), másutt a közvélemény-kutatások közismert nagyságrendje.
 */
interface Prop { q: string; pos: readonly number[]; base: number; theme?: string; dom: number; gain?: (w: World, us: UsState) => number }
const PROPS: Record<string, Prop> = {
  npv: { q: 'ec', pos: [0.45, 0.355, 0.38, 0.46], base: 0.6, dom: 10, gain: (_w, us) => -35 * ecBias(us) },
  'term.cong': { q: 'term', pos: [0.6, 0.47, 0.47, 0.6], base: 0.78, dom: 9 },
  'term.sc': { q: 'court', pos: [0.45, 0.35, 0.37, 0.45], base: 0.65, dom: 9, gain: (_w, us) => 3 * (0.5 - benchOf(us).a) },
  'sc.size': { q: 'court', pos: [0.6, 0.49, 0.5, 0.6], base: 0.6, dom: 9, gain: (_w, us) => 3 * (benchOf(us).a - 0.5) },
  bba: { q: 'debt', pos: [0.76, 0.52, 0.5, 0.6], base: 0.62, dom: 0 },
  cfin: { q: 'money', pos: [0.42, 0.37, 0.4, 0.45], base: 0.67, theme: 'cf', dom: 10 },
  'dc.state': { q: 'dc', pos: [0.4, 0.3, 0.32, 0.42], base: 0.5, dom: 10, gain: (w, us) => seatGain(w, us, DC) },
  vote: { q: 'vote', pos: [0.42, 0.32, 0.33, 0.42], base: 0.58, theme: 'vr', dom: 10 },
  era: { q: 'rights', pos: [0.44, 0.31, 0.42, 0.47], base: 0.72, dom: 11 },
  'pres.limit': { q: 'pres', pos: [0.55, 0.42, 0.4, 0.52], base: 0.5, dom: 9 },
  // törvénnyel módosítható szövetségi szabályok
  'cloture.leg': { q: 'filibuster', pos: [0.5, 0.42, 0.42, 0.5], base: 0.45, dom: 9 },
  'scotus.size': { q: 'court', pos: [0.4, 0.3, 0.33, 0.42], base: 0.35, dom: 9 },
  'house.size': { q: 'house', pos: [0.52, 0.4, 0.42, 0.52], base: 0.4, dom: 10 },
  'house.sys': { q: 'maps', pos: [0.45, 0.35, 0.37, 0.45], base: 0.46, theme: 'es', dom: 10, gain: (_w, us) => -8 * mapSkew(us).dir },
  'cfin.law': { q: 'money', pos: [0.4, 0.34, 0.38, 0.44], base: 0.5, dom: 10 },
  // felvétel
  admit: { q: 'pr', pos: [0.45, 0.38, 0.4, 0.42], base: 0.5, dom: 10 },
};
const themes = new Map<string, number>();
/** Az országos támogatottság: a 2026-os népszavazások témaátlaga vagy a feltételezett alap, a mozgalom erejével emelve. */
function publicBase(us: UsState, k: string): number {
  const p = PROPS[k]; let b = p.base; if (p.theme) { let m = themes.get(p.theme); if (m === undefined) { let s = 0, n = 0; for (const x of D.ruleMeasures2026()) if (x.theme === p.theme) { s += x.yes / 100; n++; } themes.set(p.theme, (m = n ? s / n : p.base)); } b = m; }
  return expit(logit(b) + 0.35 * moving(us, p.q));
}
/** A Kongresszusnak benyújtott intézményi ügy országos támogatottsága (visszavonásnál a szabály ellenzőié). */
export const supportOf = (us: UsState, k: string, rep = false): number => { const b = publicBase(us, k); return r4(rep ? 1 - b : b); };
/** A tárgyban működő legerősebb mozgalom ereje. */
const moving = (us: UsState, q: string): number => { let s = 0; for (const m of us.evo.mv) if (m.k === q && m.s > s) s = m.s; return s; };
/** Két új szenátori és legalább egy képviselői hely várható haszna: az egység választóinak megoszlásából. */
function seatGain(w: World, us: UsState, st: number): number { const s = baseline(w, 'st:' + st, us.env.top, 'mid').s; return 2.2 * (2 * (s[0] / Math.max(1e-6, s[0] + s[1])) - 1); }
/** A támogatás a tagállam választói között (a javaslat iránya és a tagállam pártállása szerint). */
function publicIn(w: World, k: string, st: number): number {
  const us = usOf(w), [a, b] = majors(us), p = PROPS[k].pos, g = sq(dist(b.pos, p)) - sq(dist(a.pos, p)); return expit(logit(publicBase(us, k)) + PUB_LEAN * g * relLean(w, st));
}
/** Egy párt (iránya `pos`, tömbje `side`) törvényhozójának támogatási esélye 0…1; `rep`: a kérdés a már elfogadott szabály visszavonása; `extra`: további log-esély. */
function backing(w: World, k: string, pos: readonly number[] | null, side: number, pub: number, o: { rep?: boolean; extra?: number; gain?: number } = {}): number {
  const us = usOf(w), P = PROPS[k], [a, b] = majors(us), mid = a.pos.map((v, i) => (v + b.pos[i]) / 2), g = o.gain ?? P.gain?.(w, us) ?? 0;
  const z = L_PUB * logit(pub) + (pos ? L_ID * (sq(dist(mid, P.pos)) - sq(dist(pos, P.pos))) : 0) + side * g + L_MV * moving(us, P.q);
  return expit(L_WHIP * ((o.rep ? -z : z) - L_SQ + (o.extra ?? 0)));
}
const nationalBacking = (w: World, k: string, id: PartyId, o?: { rep?: boolean; gain?: number }): number => { const us = usOf(w); return backing(w, k, partyRow(us, id).pos, bloc(us, id), publicBase(us, k), o); };

/** Egy tagállami törvényhozás döntése: kamaránként az igenek várható aránya (a pártok tagállami iránya, a közvélemény, a haszon szerint) és egyszeri eltérés, amely egy kétéves törvényhozási cikluson belül azonos. Csak összesített arány keletkezik. */
export interface LegVote { ok: boolean; yes: number[] }
export function legVote(w: World, st: number, k: string, tag: string, o: { rep?: boolean; extra?: number; need?: number } = {}): LegVote {
  const us = usOf(w), pub = publicIn(w, k, st), gain = PROPS[k].gain?.(w, us) ?? 0, memo = new Map<string, number>(), opt = { ...o, gain }, yes: number[] = [];
  const of = (ch: string): number => {
    let v = memo.get(ch); if (v !== undefined) return v; const id = idAt(us, ch);
    if (id !== null) v = backing(w, k, statePos(us, st, id), bloc(us, id), pub, opt);
    else if (ch === NONPART) { const [a, b] = us.env.top, s = expit(relLean(w, st)); v = s * backing(w, k, statePos(us, st, a), 1, pub, opt) + (1 - s) * backing(w, k, statePos(us, st, b), -1, pub, opt); }
    else v = backing(w, k, null, 0, pub, opt);
    memo.set(ch, v); return v;
  };
  for (const c of us.st[st].leg) { let n = 0, y = 0; for (const ch of keys(c.m)) { if (ch === '-') continue; n += c.m[ch]; y += c.m[ch] * of(ch); } if (n) yes.push(r4(clamp01(y / n + rngFor(us, 'evo-leg', `${tag}:${USPS[st]}:${(c as UsChamber).k}`, (yearOf(w.day) + 1) >> 1).n(0, L_SD)))); }
  return { ok: yes.length > 0 && yes.every((y) => y > (o.need ?? 0.5)), yes };
}

// ================================================================ alkotmánymódosítások
/** A folyamatban lévő és lezárt alkotmánymódosítások egy tárgyban. */
export function amendmentsOn(us: UsState, k: string): UsAmendment[] { return us.evo.am.filter((a) => a.k === k); }
const openAm = (a: UsAmendment): boolean => a.stg === 'app' || a.stg === 'prop' || a.stg === 'rat';
/** A tárgyban hatályos (elfogadott és hatályon kívül nem helyezett) módosítás. */
export function inForce(us: UsState, k: string): UsAmendment | undefined { const X = ext(us); let r: UsAmendment | undefined; for (const a of us.evo.am) if (a.k === k && a.stg === 'ok') r = X.mut[a.id]?.rep ? undefined : a; return r; }
/** Alkotmányba foglalt-e a szövetségi szabály (törvénnyel nem módosítható). */
export const entrenched = (us: UsState, key: string): boolean => Object.keys(AMENDMENTS).some((k) => AMENDMENTS[k].rule?.[0] === key && inForce(us, k) !== undefined);
/** A megerősítéshez és a gyűlés összehívásához szükséges tagállamok száma. */
export function statesNeeded(w: World, what: 'ratify' | 'conv'): number { return Math.ceil(frac(fedRule(w, what === 'ratify' ? 'amend.ratify' : 'amend.conv')) * nStates(usOf(w)) - 1e-9); }

const textOf = (us: UsState, a: { id: string; k: string }): string => (ext(us).mut[a.id]?.rep ? `${AMENDMENTS[a.k].hu} – a korábbi módosítás hatályon kívül helyezése` : AMENDMENTS[a.k].hu + (a.k === 'pres.limit' ? ` (${Number(ext(us).mut[a.id]?.v ?? 1) > 2 ? 'három ciklus' : 'egyetlen ciklus'})` : ''));
const axisTo = (dom: number, pos: readonly number[]): number => { let s = 0; for (let i = 0; i < 4; i++) s += DOMAIN_AXES[dom][i] * pos[i]; return r4(clamp01(s)); };
/** A javaslat iránya a szavazási modellnek a két nagy párt felezőpontjához képest (visszavonásnál tükrözve); a pártok közt álló kérdésnek nincs iránya. */
function direction(us: UsState, k: string, rep = false): { dom?: number; to?: number } {
  const P = PROPS[k], [a, b] = majors(us), x = axisTo(P.dom, a.pos), y = axisTo(P.dom, b.pos), t = axisTo(P.dom, P.pos), d = (rep ? -1 : 1) * (t - (x + y) / 2); if (Math.abs(d) < 0.35 * Math.abs(x - y) / 2) return {};
  // a szavazási modell a mai szakpolitikai álláshoz viszonyítja a javaslat irányát, ezért a célérték mindig a megfelelő oldalon áll
  const q = us.fed.pol[P.dom], g = Math.sign(d), to = (x + y) / 2 + d; return { dom: P.dom, to: r4(clamp01(g * (to - q) >= 0.02 ? to : q + 0.05 * g)) };
}

/** Új módosítás: a Kongresszus elé kerül, vagy a tagállamok kérelmei gyűlnek a gyűlés összehívására. `null`: a kongresszusi napirend megtelt. */
export function startAmendment(w: World, k: string, via: 'congress' | 'convention', by: PartyId, why: string[], o: { rep?: string; v?: number | string } = {}): UsAmendment | null {
  const us = usOf(w), E = us.evo, X = ext(us); if (!Object.hasOwn(AMENDMENTS, k)) throw new Error('ismeretlen módosítási tárgy: ' + k);
  if (E.am.some((a) => a.k === k && openAm(a))) return null; const id = 'am' + (X.na + 1), mut: Ext['mut'][string] = {}; if (o.rep) mut.rep = o.rep; if (o.v !== undefined) mut.v = o.v;
  X.mut[id] = mut; const t = textOf(us, { id, k }), am: UsAmendment = { id, k, t, d0: w.day, stg: via === 'congress' ? 'prop' : 'app', via, rat: [], rej: [], due: w.day + Math.round((via === 'congress' ? 2 : 10) * 365.25), why: why.slice(0, CAPS.why) };
  if (via === 'convention') am.app = [];
  else if (!propose(w, { k: 'amend', t: `alkotmánymódosítás: ${t}`, by, ch: 'H', ...direction(us, k, !!o.rep), wt: 0.8, why: am.why, ref: id, pub: supportOf(us, k, !!o.rep) })) { delete X.mut[id]; return null; }
  X.na++; E.am.push(am); if (E.am.length > CAPS.am) { const i = E.am.findIndex((a) => a.stg !== 'ok' && !openAm(a)); if (i >= 0) { delete X.mut[E.am[i].id]; E.am.splice(i, 1); } }
  count(w, via === 'congress' ? 'amend.prop' : 'amend.app'); if (via === 'convention') schedule(w, w.day + 30, 'rat', id);
  usLog(w, { k: 'amend', lv: 'F', wt: 0.6, t: via === 'congress' ? `Alkotmánymódosítást terjesztettek a Kongresszus elé: ${t}.` : `Tagállami kérelmek gyűjtése indult alkotmányozó gyűlés összehívására: ${t}.`, why: am.why, p: by ? [by] : [], fx: [via === 'congress' ? `a javaslathoz mindkét házban ${pct(frac(fedRule(w, 'amend.prop')), 0)} szükséges` : `az összehíváshoz ${statesNeeded(w, 'conv')} tagállam kérelme szükséges`] });
  return am;
}
/** A tagállami megerősítés megnyitása. */
function openRatification(w: World, a: UsAmendment, how: string[]): void {
  a.stg = 'rat'; a.due = w.day + Math.round(RAT_Y * 365.25); schedule(w, w.day + 30, 'rat', a.id); count(w, 'amend.sent');
  const need = statesNeeded(w, 'ratify'); a.fx = [`megerősítés: ${need} tagállam, határidő ${RAT_Y} év`];
  usLog(w, { k: 'amend', lv: 'F', t: `A tagállamok elé került az alkotmánymódosítás: ${a.t}.`, why: how, fx: a.fx }); record(w, 'amend', `a tagállamok elé került: ${a.t}`, how, a.fx);
}
function closeAmendment(w: World, a: UsAmendment, stg: 'fail' | 'exp', why: string[]): void {
  const us = usOf(w); a.stg = stg; a.d1 = w.day; us.evo.shut[a.k] = w.day + COOL; count(w, 'amend.' + stg);
  usLog(w, { k: 'amend', lv: 'F', wt: stg === 'exp' ? 0.75 : 0.5, t: stg === 'exp' ? `Lejárt a határidő, az alkotmánymódosítás nem lépett életbe: ${a.t}.` : `Elbukott az alkotmánymódosítás javaslata: ${a.t}.`, why });
}
const share = (y: readonly number[]): string => y.map((v) => pct(v, 0)).join(' és ');

/** A tagállami döntések egy havi köre: minden még nem döntött (vagy korábban elutasító) törvényhozás a saját ülésszakában veheti napirendre a kérdést. */
function stateRound(w: World, a: UsAmendment): void {
  const us = usOf(w), X = ext(us), rep = !!X.mut[a.id]?.rep, app = a.stg === 'app', yes = app ? (a.app ??= []) : a.rat, n0 = yes.length, act = clamp(0.4 + pressure(us, PROPS[a.k].q) + moving(us, PROPS[a.k].q), 0.4, 1.4);
  for (const st of states(us)) {
    const was = yes.includes(st), no = a.rej.includes(st); if (was && !app) continue; const p = (inSession(w, st, w.day) ? RAT_IN : RAT_OUT) * act * (no || was ? RAT_AGAIN : app ? 0.5 : 1);
    if (rngFor(us, 'evo-rat', `${a.id}:${USPS[st]}`, w.day).f() >= p) continue; const v = legVote(w, st, a.k, a.id, { rep, extra: app ? -APP_FEAR : 0 });
    if (was) { if (!v.ok) { yes.splice(yes.indexOf(st), 1); a.rej.push(st); a.rej.sort((x, y) => x - y); } continue; } // a gyűlés kérése visszavonható, a megerősítés nem
    if (v.ok) { yes.push(st); yes.sort((x, y) => x - y); if (no) a.rej.splice(a.rej.indexOf(st), 1); } else if (!no) { a.rej.push(st); a.rej.sort((x, y) => x - y); }
  }
  const need = statesNeeded(w, app ? 'conv' : 'ratify'), n = yes.length, all = nStates(us);
  if (n >= need) {
    const why = [`${n} tagállam törvényhozása hagyta jóvá (szükséges: ${need}, összesen: ${all})`, `elutasította: ${a.rej.length} tagállam`, ...a.why].slice(0, CAPS.why);
    if (!app) { adoptAmendment(w, a, why); return; }
    // a gyűlésen tagállamonként egy szavazat van: a kérelmezők többsége a szöveget is elfogadja (modellfeltevés; a gyűlés eljárását az alkotmány nem szabályozza, eddig nem volt ilyen)
    usLog(w, { k: 'amend', lv: 'F', wt: 0.95, t: `Összeült az alkotmányozó gyűlés: ${a.t}.`, why }); record(w, 'convention', `alkotmányozó gyűlés: ${a.t}`, why, []); a.rej = []; openRatification(w, a, why); return;
  }
  if (w.day >= a.due) { closeAmendment(w, a, 'exp', [`${n} tagállam hagyta jóvá a szükséges ${need} helyett`, `elutasította: ${a.rej.length} tagállam`]); return; }
  if (2 * n0 < need && 2 * n >= need) usLog(w, { k: 'amend', lv: 'F', wt: 0.5, t: `Félúton az alkotmánymódosítás ${app ? 'kérelmezése' : 'megerősítése'}: ${a.t}.`, why: [`${n} tagállam hagyta jóvá, ${a.rej.length} elutasította (szükséges: ${need})`] });
  schedule(w, Math.min(w.day + 30, a.due), 'rat', a.id);
}
/**
 * Az a nap, amikortól a szabály egyetlen félidőben lévő versenyt sem érint: az olyan szövetségi verseny utáni nap, amelyben az előválasztást (vagy az első fordulót) már megtartották, de a `day` napig nem dől el (jellemzően időközi választás vagy
 * második forduló); ha nincs ilyen, 0. Ugyanaz az elv, mint a tagállami szabályoknál (states.ts: midRace). A választási rendszer a képviselőházi, a kampányfinanszírozás minden szövetségi versenyt érint.
 */
function midRace(w: World, key: string, day: number): number {
  let d = 0; for (const r of usOf(w).el.races) { const k = kindOf(r.of); if (r.stg === 'field' || r.stg === 'done' || !(k === 'H' || (key === 'cfin' && (k === 'S' || k === 'D' || k === 'P'))) || !(r.stg === 'prun' || r.stg === 'run' || r.stg === 'rec' || r.c.some((c) => c.pr !== undefined))) continue; const e = Math.max(r.day, r.rd ?? 0, r.prd ?? 0, r.rc?.due ?? 0); if (e >= day && e + 1 > d) d = e + 1; } return d;
}
/** Hatálybalépés napja: futó választási évben a választás (elnöki szabálynál a beiktatás) utáni nap, így sem folyó verseny, sem futó megbízatás feltételei nem változnak közben. */
export function effectiveDay(w: World, key: string): number {
  const y = yearOf(w.day), pres = key === 'ec.mode' || key === 'pres.limit' || key === 'ec.dc';
  if (pres) { const p = isPresYear(w, y) ? y : isPresYear(w, y - 1) && w.day <= inaugurationDay(w, y) ? y - 1 : 0; return p ? inaugurationDay(w, p + 1) + 1 : w.day; }
  if (key.startsWith('cong.limit')) return electionDay(y % 2 === 0 && electionDay(y) - w.day > 365 ? y : y % 2 === 0 ? y + 2 : y + 1) + 1; // a következő teljes ciklus választásán még a régi rend érvényes
  if (key === 'house.sys' || key === 'cfin') { const d = y % 2 === 0 && w.day <= electionDay(y) ? electionDay(y) + 60 : w.day; return Math.max(d, midRace(w, key, d)); }
  return w.day;
}
/** Szabály életbe léptetése a hatálybalépés napján: azonnal, vagy naptári tétellel. */
function enact(w: World, key: FedKey, v: number | string, why: string[], ref: string): string {
  const X = ext(usOf(w)), d = effectiveDay(w, key); X.in = X.in.filter((e) => e[0] !== key); delete X.inw[key]; unschedule(w, 'rat', 'rule:' + key);
  if (d <= w.day) { setRule(w, -1, key, v, why); return 'az új szabály azonnal hatályos'; }
  X.in.push([key, v, d, ref]); X.inw[key] = why.slice(0, 3); schedule(w, d, 'rat', 'rule:' + key); const t = ymd(d); return `az új szabály hatálybalépése: ${t.y}. ${t.m}. ${t.d}., a futó megbízatásokat nem érinti`;
}
/** Az elfogadott módosítás hatása: szabály átírása, vagy (ahol nincs hozzá szabálykulcs) a tárgynak megfelelő szakpolitikai, tagállami szabály- vagy jogállásváltozás. */
function adoptAmendment(w: World, a: UsAmendment, why: string[]): void {
  const us = usOf(w), E = us.evo, X = ext(us), def = AMENDMENTS[a.k], m = X.mut[a.id], prior = m?.rep ? X.mut[m.rep] : undefined, fx: string[] = [];
  a.stg = 'ok'; a.d1 = w.day; E.n++; a.no = E.n; E.shut[a.k] = w.day + 2 * COOL; E.q[def.q] = r4((E.q[def.q] ?? 0) * 0.3); count(w, 'amend.ok');
  setRule(w, -1, 'amendments', E.n, why, { quiet: 1 });
  if (def.rule) {
    const key = def.rule[0] as FedKey, v = m?.rep ? prior?.old ?? def.rule[1] : m?.v ?? def.rule[1]; if (!m?.rep) X.mut[a.id] = { ...m, old: fedRule(w, key) };
    fx.push(`${ruleLabelOf(-1, key, v).hu}: ${ruleLabelOf(-1, key, v).v}`, enact(w, key, v, why, a.id)); if (a.k === 'term.cong') enact(w, 'cong.limit.s', m?.rep ? 0 : 2, why, a.id);
  } else if (a.k === 'dc.state') { if (!m?.rep && !isState(us, DC)) { E.adm = E.adm.filter((x) => x.st !== DC || x.stg === 'fail'); const adm: UsAdmission = { st: DC, d0: w.day, stg: 'act', due: w.day, why: why.slice(0, CAPS.why) }; E.adm.push(adm); passAdmission(w, adm, why); fx.push('a főváros a következő Kongresszustól teljes képviseletet kap'); } }
  else if (a.k === 'vote') { if (!m?.rep) fx.push(`${guarantee(w, why)} tagállami szavazási szabály enyhült`); }
  else { const dom = 11, d = -0.06; applyPolicy(w, dom, clamp01(us.fed.pol[dom] + (m?.rep ? -d : d)), 'amend', why); fx.push('a szövetségi jogegyenlőségi szabályozás változott'); } // az alkotmánymódosítás nem az elnök aktusa: a közvélemény ellenhatása nem őt terheli
  a.fx = fx.slice(0, CAPS.fx);
  usLog(w, { k: 'amend', lv: 'F', wt: 1, t: `Hatályba lépett az alkotmány ${E.n}. módosítása: ${a.t}.`, why, fx: a.fx }); record(w, 'amend', `az alkotmány ${E.n}. módosítása: ${a.t}`, why, a.fx);
  shift(us, a.k === 'pres.limit' && Number(m?.v ?? 1) > 2 ? -0.1 : m?.rep ? 0 : 0.03);
}
/** A választójogi garancia: az előzetes szavazás mindenütt elérhető, a szigorú igazolványszabály enyhébbre vált. Visszavonása a tagállamok szabályait nem írja vissza, azokat saját törvénnyel változtathatják. */
function guarantee(w: World, why: string[]): number {
  let n = 0; for (const st of states(usOf(w))) { const v = String(stRule(w, st, 'vid')), set = (k: StKey, x: string): void => { setRule(w, st, k, x, why, { quiet: 1 }); n++; }; if (stRule(w, st, 'early') !== 'y') set('early', 'y'); if (v === 'sp' || v === 'pr') set('vid', 'p'); else if (v === 'sn') set('vid', 'n'); } return n;
}
/** A normák állományának elmozdítása egy döntés nyomán. */
const shift = (us: UsState, d: number): void => { const X = ext(us); X.np = r4(clamp01(X.np + d)); };

/** Módosítási javaslatok: aki a kezdeményezéshez eszközzel rendelkezik (a Képviselőház többsége, elzárt út mellett a mozgalom a tagállamokban), a nyomás és a saját támogatása arányában él vele. */
function tryAmend(w: World): void {
  const us = usOf(w), E = us.evo, r = rngE(w), H = federalControl(us).h, id = H[0];
  for (const k of Object.keys(AMENDMENTS)) {
    const P = PROPS[k], q = pressure(us, P.q), cur = inForce(us, k), rep = cur !== undefined; if (shut(us, k, w.day) || E.am.some((a) => a.k === k && openAm(a)) || (k === 'dc.state' && isState(us, DC))) continue;
    if (!rep && q <= THR) continue; const hot = rep ? 0.2 : (q - THR) / (1 - THR); let sup = id ? nationalBacking(w, k, id, { rep }) : 0, v: number | undefined;
    if (k === 'pres.limit' && !rep) { v = 1; if (id && loosen(w, us, id)) { v = 3; sup = LOOSE.sup; } if (fedNum(w, 'pres.limit') === v) continue; }
    if (k === 'sc.size' && !rep && fedNum(w, 'scotus.size') !== 9 && us.fed.sc.j.length > 9) continue;
    const why = (): string[] => [...causesOf(w, P.q), rep ? `a hatályos ${cur.no}. módosítás visszavonását a képviselőházi többség ${pct(sup, 0)} eséllyel támogatja` : `a képviselőházi többség (${id ? label(us, id).s : '–'}) becsült támogatása ${pct(sup, 0)}`].slice(-CAPS.why), o: { rep?: string; v?: number } = {}; if (rep) o.rep = cur.id; if (v !== undefined) o.v = v;
    if (id && sup > 0.5 && r.f() < AM_H * hot * sup) { startAmendment(w, k, 'congress', id, why(), o); continue; }
    // a gyűlés útja: erős mozgalom mellett, ha a Kongresszus többsége nem lép
    const s = moving(us, P.q); if (!rep && k !== 'pres.limit' && sup <= 0.5 && s > 0.35 && publicBase(us, k) > 0.55 && r.f() < 0.4 * AM_H * hot * s) startAmendment(w, k, 'convention', '', [...causesOf(w, P.q), `a mozgalom ereje ${pct(s, 0)}, a képviselőházi többség támogatása ${pct(sup, 0)}`].slice(-CAPS.why), o);
  }
}
/** A harmadik elnöki ciklus felvetésének feltételei: a hivatal megítélése e fölött, a párt jogállami elkötelezettsége ez alatt, és ekkor a párt támogatása. Modellfeltevés; mérce (közismert, nincs az adatcsomagban): a kétciklusos korlát 1951 óta áll, eltörlését a Kongresszus egyik háza sem szavazta meg. */
const LOOSE = { ap: 60, sty: 0.45, sup: 0.6 } as const;
/** A korlát lazítása normaszegő irány: csak akkor merül fel, ha az elnöki tisztséget kitalált személy tölti be, a hivatal megítélése magas, és a pártja jogállami elkötelezettsége gyenge. */
const loosen = (_w: World, us: UsState, id: PartyId): boolean => { const p = us.fed.pres; return isFict(p.h) && p.p === id && us.env.ap > LOOSE.ap && partyRow(us, id).sty[3] < LOOSE.sty; };

// ================================================================ törvénnyel módosítható szövetségi szabályok
/**
 * Az intézményi törvények kezdeményezésének súlyai: mind modellfeltevés. A `drive` a havi esély szorzója a küszöb fölötti nyomás arányában (az alap `ST_H`), a `…Sty` a párt radikalizmusának súlya a saját támogatásban.
 * `CLOTURE`: a vitalezárás eltörlése, illetve megosztott kormányzásban a visszaállítása. Mérce (közismert, nincs az adatcsomagban): a szabályt a javaslatoknál 1975 óta nem módosították, a kinevezéseknél 2013-ban és 2017-ben igen.
 * `COURT_N`: a Legfelsőbb Bíróság bővítése és a kitöltetlen helyek megszüntetése. Mérce (közismert): a létszám 1869 óta kilenc, az 1937-es bővítési javaslat elbukott.
 * `REPEAL`: a többi reform visszavonása és mérete: `house` a képviselőházi létszám visszaállításához szükséges támogatás, `grow` az egy lépésben lehetséges növelés, `pr` a mozgalom ereje, amelynél az arányos rend a rangsorolásos helyett
 * felmerül. Mérce (közismert): a létszám 1911–13 óta 435. Mért gyakoriság (22 mag, 2200 szimulált év): 7 javaslat, 2 elfogadott szabálymódosító törvény.
 */
const CLOTURE = { drive: 0.35, end: 0.25, endSty: 0.7, backDrive: 0.08, back: 0.7, backSty: 0.6 } as const;
const COURT_N = { drive: 0.35, own: 0.4, max: 15, step: 4, sup: 0.2, supSty: 0.8, backDrive: 0.2, back: 0.6 } as const;
const REPEAL = { drive: 0.15, house: 0.6, houseDrive: 0.04, grow: 1.25, pr: 0.5 } as const;
interface Statute { key: FedKey; prop: string; ch: 'H' | 'S'; wt: number; next: (w: World, us: UsState, id: PartyId) => { v: number | string; rep?: boolean; sup: number; drive: number } | null }
/** A normaszegő út döntő tisztségei: az elnök, a Képviselőház elnöke és a szenátusi többségi vezető. Bármelyik valós vagy nem követett betöltőnél az esély nulla. */
const fictional = (us: UsState, who: readonly ('P' | 'spk' | 'smaj')[]): boolean => who.every((x) => isFict(x === 'P' ? us.fed.pres.h : us.fed.lead[x]));
const STATUTES: readonly Statute[] = [
  { key: 'cloture.leg', prop: 'cloture.leg', ch: 'S', wt: 0.8, next: (w, us, id) => {
    const c = federalControl(us), all = c.pres === id && c.h.includes(id) && c.s.includes(id), f = frac(fedRule(w, 'cloture.leg')) > 0.5, p = partyRow(us, id), q = pressure(us, 'filibuster');
    // az eltörlés a kisebbség későbbi védelméről is lemondás: a visszavágás várható ára a pártok radikalizmusától függ; a visszaállítás akkor merül fel, amikor a többség megosztott kormányzásban védelmet keres
    if (f) return all && fictional(us, ['smaj']) && q > THR ? { v: '1/2', sup: clamp01(CLOTURE.end + p.sty[2] * CLOTURE.endSty), drive: CLOTURE.drive * ((q - THR) / (1 - THR)) } : null;
    return !all ? { v: '3/5', rep: true, sup: clamp01(CLOTURE.back - p.sty[2] * CLOTURE.backSty), drive: CLOTURE.backDrive } : null;
  } },
  { key: 'scotus.size', prop: 'scotus.size', ch: 'H', wt: 0.9, next: (w, us, id) => {
    const c = federalControl(us), all = c.pres === id && c.h.includes(id) && c.s.includes(id), n = fedNum(w, 'scotus.size'), own = (): number => { const b = benchOf(us); return bloc(us, id) > 0 ? b.a : 1 - b.a; }, q = pressure(us, 'court'), p = partyRow(us, id);
    if (all && q > THR && n < COURT_N.max && own() < COURT_N.own && fictional(us, ['P', 'spk', 'smaj'])) return { v: Math.min(n + COURT_N.step, COURT_N.max), sup: clamp01(COURT_N.sup + COURT_N.supSty * p.sty[2]), drive: COURT_N.drive * ((q - THR) / (1 - THR)) };
    if (n > 9 && us.fed.sc.j.length <= n - 2 && own() < 0.5) return { v: n - 2, rep: true, sup: COURT_N.back, drive: COURT_N.backDrive }; // csak a kitöltetlen helyek szüntethetők meg
    return null;
  } },
  { key: 'house.size', prop: 'house.size', ch: 'H', wt: 0.6, next: (w, us, id) => {
    const n = fedNum(w, 'house.size'), q = pressure(us, 'house');
    if (q > THR) { let p = 0; for (const i of states(us)) p += us.st[i].pop; const aim = 5 * Math.round(Math.min(dpow(p, 1 / 3), REPEAL.grow * n) / 5); if (aim > n) return { v: aim, sup: nationalBacking(w, 'house.size', id), drive: (q - THR) / (1 - THR) }; }
    const base = D.fedRuleValue('house.size') as number; return n > base && nationalBacking(w, 'house.size', id, { rep: true }) > REPEAL.house ? { v: base, rep: true, sup: REPEAL.house, drive: REPEAL.houseDrive } : null;
  } },
  { key: 'house.sys', prop: 'house.sys', ch: 'H', wt: 0.7, next: (w, us, id) => {
    const v = String(fedRule(w, 'house.sys')), q = pressure(us, 'maps');
    if (v === 'smd') return q > THR ? { v: moving(us, 'maps') > REPEAL.pr ? 'pr' : 'rcv', sup: nationalBacking(w, 'house.sys', id), drive: (q - THR) / (1 - THR) } : null;
    const rep = nationalBacking(w, 'house.sys', id, { rep: true }); return rep > 0.5 ? { v: 'smd', rep: true, sup: rep, drive: REPEAL.drive } : null;
  } },
  { key: 'cfin', prop: 'cfin.law', ch: 'H', wt: 0.6, next: (w, us, id) => {
    const v = String(fedRule(w, 'cfin')), q = pressure(us, 'money');
    if (v === 'open') return q > THR ? { v: 'public', sup: nationalBacking(w, 'cfin.law', id), drive: (q - THR) / (1 - THR) } : null;
    const rep = nationalBacking(w, 'cfin.law', id, { rep: true }); return rep > 0.5 ? { v: 'open', rep: true, sup: rep, drive: REPEAL.drive } : null;
  } },
];
/** Intézményi törvényjavaslatok: a kezdeményező kamara többségi pártja, ha a saját támogatása fél fölött van. A normaszegő irány csak kitalált döntő tisztségviselőkkel merülhet fel. */
function tryStatutes(w: World): void {
  const us = usOf(w), r = rngE(w), c = federalControl(us);
  for (const S of STATUTES) {
    const id = (S.ch === 'S' ? c.s : c.h)[0]; if (!id || shut(us, 'law:' + S.key, w.day) || entrenched(us, S.key) || ext(us).in.some((e) => e[0] === S.key) || us.fed.msr.some((m) => m.rule?.[0] === S.key)) continue;
    const n = S.next(w, us, id); if (!n || n.sup <= 0.5 || String(n.v) === String(fedRule(w, S.key)) || !ruleOk(-1, S.key, n.v)) continue; if (r.f() >= ST_H * n.drive * n.sup) continue;
    const L = ruleLabelOf(-1, S.key, n.v), t = `${L.hu}: ${L.v}`, P = PROPS[S.prop], why = [...causesOf(w, P.q), `a kezdeményező többség (${label(us, id).s}) becsült támogatása ${pct(n.sup, 0)}`].slice(-CAPS.why);
    if (propose(w, { k: 'rule', t, by: id, ch: S.ch, ...direction(us, S.prop, !!n.rep), wt: S.wt, why, rule: [S.key, n.v], pub: supportOf(us, S.prop, !!n.rep) } satisfies Proposal)) count(w, 'evo.rule.prop');
  }
}
/** Egy elfogadott intézményi törvény életbe léptetése és következményei. */
function passStatute(w: World, m: UsMeasure): void {
  const us = usOf(w), [key, v] = m.rule!, k = key as FedKey; if (!ruleOk(-1, key, v)) return; const S = STATUTES.find((s) => s.key === key), old = fedRule(w, k), done = String(old) === String(v);
  const why = ['a Kongresszus elfogadta a szabály módosítását', ...m.why].slice(0, CAPS.why), wider = key === 'scotus.size' && Number(v) > us.fed.sc.j.length, fx = done ? 'az új szabály hatályos' : enact(w, k, v, why, m.id); us.evo.shut['law:' + key] = w.day + 2 * COOL; if (S) { const q = PROPS[S.prop].q; us.evo.q[q] = r4((us.evo.q[q] ?? 0) * 0.5); }
  count(w, 'evo.rule.ok'); if (String(fedRule(w, k)) !== String(v)) record(w, 'rule', `törvény: ${ruleLabelOf(-1, k, v).hu} – ${ruleLabelOf(-1, k, v).v}`, why, [fx]);
  if (key === 'cloture.leg') shift(us, v === '1/2' ? -0.05 : 0.03); else if (key === 'scotus.size') shift(us, wider ? -0.12 : 0.04);
}
/** Elfogadott, később hatályos szabály életbe lépése. */
function effective(w: World, key: string): void { const X = ext(usOf(w)), i = X.in.findIndex((e) => e[0] === key); if (i < 0) return; { const late = key === 'house.sys' || key === 'cfin' ? midRace(w, key, w.day) : 0; if (late > w.day) { X.in[i] = [X.in[i][0], X.in[i][1], late, X.in[i][3]]; schedule(w, late, 'rat', 'rule:' + key); return; } } const [k, v, , ref] = X.in[i], why = X.inw[k] ?? [`a korábban elfogadott döntés (${ref}) hatálybalépése`]; X.in.splice(i, 1); delete X.inw[k]; setRule(w, -1, k as FedKey, v, why); }

// ================================================================ a népszavazati megállapodás
/** A tagállamok saját törvénnyel csatlakoznak a megállapodáshoz vagy lépnek ki belőle; a hatálybalépést az elektorszámok döntik el (elect-federal.ts: compact). Havonta a tagállamok ötöde kerül sorra az ülésszakban. */
function compactRound(w: World): void {
  const us = usOf(w), t = ymd(w.day); if (t.m > 5 || fedRule(w, 'ec.mode') === 'npv' || shut(us, 'npv:*', w.day)) return; const q = pressure(us, 'ec'); let P: Pivot | null = null;
  for (let st = t.m - 1; st < us.st.length; st += 5) {
    const u = us.st[st]; if (u.k === 'terr' || !u.leg.length || !inSession(w, st, w.day) || shut(us, 'npv:' + u.id, w.day)) continue; const inn = stNum(w, st, 'npv') === 1, r = rngFor(us, 'evo-npv', u.id, w.day); if (r.f() >= NPV_H * (0.15 + q)) continue;
    const pv = pivotal((P ??= pivot(us)), st), z = -NPV_PIVOT * pv, v = legVote(w, st, 'npv', 'npv', { rep: inn, extra: inn ? -z / 2 : z }), g = u.off.G; if (!v.ok) continue;
    const pg = g && g.h && g.p !== '?' && g.p !== '~' ? backing(w, 'npv', g.p ? statePos(us, st, g.p) : null, bloc(us, g.p), publicIn(w, 'npv', st), { rep: inn, extra: inn ? -z / 2 : z }) : 0.5, over = v.yes.every((y) => y >= frac(stRule(w, st, 'veto.override')));
    if (pg <= 0.5 && !over) { count(w, 'npv.veto'); continue; }
    const why = [`a kamarák becsült támogatása ${share(v.yes)}`, `a kollégium előnye az utolsó választásokon ${pp(Math.abs(ecBias(us)))}`, `a tagállam súlya a döntő tagállamok között ${pct(pv, 0)}`]; us.evo.shut['npv:' + u.id] = w.day + COOL; count(w, inn ? 'npv.leave' : 'npv.join'); setRule(w, st, 'npv', inn ? 0 : 1, why);
  }
}
/** A megállapodás hatálybalépésének és megszűnésének rögzítése; a hatályos megállapodást a scotus.ts viszi a bíróság elé (`npv` kérelem). */
function watchCompact(w: World): void {
  const us = usOf(w), X = ext(us); if (X.npv !== 1 && !compactNear(w)) return; const c = compact(w), on = c.on && fedRule(w, 'ec.mode') === 'college'; if (on === (X.npv === 1)) return; const why = [`a tagok ${int(c.ev)} elektort adnak (${c.st.length} egység)`, `a szükséges szám ${int(fedNum(w, 'npv.need'))}`];
  if (on) X.npv = 1; else delete X.npv; const t = on ? 'Hatályba lépett az országos népszavazati megállapodás.' : 'Megszűnt az országos népszavazati megállapodás hatálya.', fx = [on ? 'a tagok elektorai az országos szavazás győzteséhez kerülnek' : 'az elektorokat ismét a tagállami eredmény osztja el'];
  usLog(w, { k: 'reform', lv: 'F', wt: 0.9, t, why, fx }); record(w, 'npv', t, why, fx); count(w, on ? 'npv.on' : 'npv.off');
}

// ================================================================ új tagállam
/** Tagállami felvétel kezdeményezése (helyi népszavazással indul); `false`, ha az egység már tagállam vagy folyamatban van. */
export function admit(w: World, st: number, why: string[]): boolean {
  const us = usOf(w), E = us.evo, u = us.st[st]; if (!u || u.k === 'state' || E.adm.some((a) => a.st === st && (a.stg === 'vote' || a.stg === 'act'))) return false;
  if (inForce(us, 'dc.state') && st === DC) return false; const y = yearOf(w.day), e = electionDay(y), d = w.day + 90 <= e ? e : electionDay(y + 1); // a szavazás a következő novemberi választási napon
  E.adm.push({ st, d0: w.day, stg: 'vote', due: d, why: why.slice(0, CAPS.why) }); if (E.adm.length > 24) { const i = E.adm.findIndex((a) => a.stg === 'fail'); if (i >= 0) E.adm.splice(i, 1); }
  schedule(w, d, 'rat', 'adm:' + u.id); count(w, 'admit.vote'); usLog(w, { k: 'admit', lv: 'F', u: u.id, wt: 0.6, t: `${D.stInfo(st).hu}: helyi népszavazást írtak ki a tagállami jogállásról.`, why, fx: ['támogatás esetén a Kongresszus dönt a felvételi törvényről'] }); return true;
}
function localVote(w: World, id: string): void {
  const us = usOf(w), st = stOf(id), a = us.evo.adm.find((x) => x.st === st && x.stg === 'vote'); if (!a) return; const l = localPro(us, st), P = PROPS.admit;
  const v = question(w, 'st:' + st, { base: l.base, pos: st === DC ? PROPS['dc.state'].pos : P.pos, key: 'admit:' + id, day: w.day }), yes = clamp01(v.yes + (l.pro ? 0.02 : -0.03)), why = [`igen ${pct(yes)}`, `részvétel ${pct(v.to)}`]; a.yes = r4(yes);
  if (yes > 0.5) { a.stg = 'act'; a.due = w.day + Math.round(6 * 365.25); us.evo.q[qOf(st)] = r4(clamp01((us.evo.q[qOf(st)] ?? 0) + 0.12)); } else { a.stg = 'fail'; us.evo.shut['adm:' + id] = w.day + COOL_ADM; }
  usLog(w, { k: 'admit', lv: 'F', u: id, wt: 0.7, t: `${D.stInfo(st).hu}: a helyi népszavazás ${yes > 0.5 ? 'támogatta' : 'elutasította'} a tagállami jogállást.`, why, fx: [yes > 0.5 ? 'a felvételről a Kongresszus dönt' : 'a kérdés lekerült a napirendről'] }); record(w, 'admit', `${id}: helyi népszavazás a tagállami jogállásról`, why, [], st);
}
const qOf = (st: number): string => (st === DC ? 'dc' : 'pr');
/** A felvételi törvény elfogadása után: a felvétel a következő Kongresszus megalakulásakor (elnökválasztás után a beiktatás másnapján) történik. */
function passAdmission(w: World, a: UsAdmission, why: string[]): void {
  // elnökválasztás után az elektori eljárás a régi létszámmal zárul le, ezért a felvétel a beiktatást követi
  const y = yearOf(w.day), up = (n: number): number => congressStart(w, n), n = y + 1 + (y % 2), k = up(n) - w.day < 120 ? n + 2 : n, d = isPresYear(w, k - 1) ? inaugurationDay(w, k) + 1 : up(k), t = ymd(d); a.due = d; a.why = why.slice(0, CAPS.why); schedule(w, d, 'rat', `adm:${USPS[a.st]}:in`);
  usLog(w, { k: 'admit', lv: 'F', u: USPS[a.st], t: `${D.stInfo(a.st).hu}: a felvételt elfogadták.`, why, fx: [`a felvétel napja: ${t.y}. ${t.m}. ${t.d}.`] });
}
/** A felvétel végrehajtása: jogállás, szenátori helyek (seats.ts: a két legkisebb osztály), egy ideiglenes képviselői hely a következő mandátumelosztásig (census.ts), szabályok (rules.ts). A helyeket a rendes időközi választások töltik be. */
function accede(w: World, id: string): void {
  const us = usOf(w), st = stOf(id), a = us.evo.adm.find((x) => x.st === st && x.stg === 'act'), u = us.st[st]; if (!a || u.k === 'state') return; const why = a.why;
  u.k = 'state'; u.adm = w.day; setRule(w, st, 'status.cong', 'v', why, { quiet: 1 }); if (st === DC) setRule(w, -1, 'ec.dc', 0, why, { quiet: 1 }); setRule(w, -1, 'states', nStates(us), why, { quiet: 1 });
  admitUnit(w, st); admitSeats(w, st); us.vv++; a.stg = 'ok'; a.due = w.day; us.evo.q[qOf(st)] = 0; count(w, 'admit.ok');
  const cl = us.fed.sen.filter((s) => s.st === st).map((s) => s.cl), fx = [`két szenátori hely a(z) ${cl.join('. és ')}. osztályban`, `${u.hs} képviselői hely a következő mandátumelosztásig, ${u.ev} elektor`, `a tagállamok száma ${nStates(us)}`];
  note(w, 'seated', `H:${id}-1`); usLog(w, { k: 'admit', lv: 'F', u: id, wt: 1, t: `${D.stInfo(st).hu} az Egyesült Államok tagállama lett.`, why, fx }); record(w, 'admit', `új tagállam: ${D.stInfo(st).hu}`, why, fx);
}
/** Kezdeményezések: a helyi népszavazás a helyi vezetés programjából és a nyomásból, a felvételi törvény a Képviselőház többségének érdekéből következik. */
function tryAdmission(w: World): void {
  const us = usOf(w), r = rngE(w), id = federalControl(us).h[0];
  for (const st of ADM_UNITS(us)) {
    const u = us.st[st], a = us.evo.adm.find((x) => x.st === st && (x.stg === 'vote' || x.stg === 'act')), q = pressure(us, qOf(st)), l = localPro(us, st);
    if (!a) { if (!shut(us, 'adm:' + u.id, w.day) && r.f() < (l.pro ? ADM_PRO : ADM_CON) * 2 * q * (st === DC ? 0.6 : 1)) admit(w, st, [...causesOf(w, qOf(st)), `a jogállás helyi támogatottsága a modellben ${pct(l.base, 0)}`]); continue; }
    if (a.stg !== 'act' || us.el.cal.some((d) => d[1] === 'rat' && d[2] === `adm:${u.id}:in`)) continue;
    if (w.day > a.due) { a.stg = 'fail'; us.evo.shut['adm:' + u.id] = w.day + COOL_ADM; usLog(w, { k: 'admit', lv: 'F', u: u.id, wt: 0.5, t: `${D.stInfo(st).hu}: a Kongresszus nem döntött a felvételről, a kezdeményezés elévült.`, why: [`a helyi népszavazás óta ${num((w.day - a.d0) / 365.25)} év telt el`] }); continue; }
    if (!id || shut(us, 'act:' + u.id, w.day) || us.fed.msr.some((m) => m.ref === 'adm:' + u.id)) continue; const sup = nationalBacking(w, 'admit', id, { gain: seatGain(w, us, st) }); if (sup <= 0.5 || r.f() >= 0.08 * sup) continue;
    propose(w, { k: 'admit', t: `${D.stInfo(st).hu} felvétele tagállamként`, by: id, ch: 'H', ...direction(us, 'admit'), wt: 0.75, ref: 'adm:' + u.id, pub: supportOf(us, st === DC ? 'dc.state' : 'admit'), why: [`a helyi népszavazáson ${pct(a.yes ?? 0)} támogatta`, `a képviselőházi többség (${label(us, id).s}) becsült támogatása ${pct(sup, 0)}`, ...causesOf(w, qOf(st)).slice(0, 2)].slice(0, CAPS.why) });
  }
}
const ADM_UNITS = (us: UsState): number[] => us.st.map((_, i) => i).filter((i) => us.st[i].k !== 'state' && us.st[i].pop >= ADM_POP);

// ================================================================ mozgalmak
function stepMovements(w: World): void {
  const us = usOf(w), E = us.evo, r = rngE(w), d = distrust(w), X = ext(us);
  for (const m of E.mv) m.s = r4(clamp01(m.s + MV_K * (clamp01(pressure(us, m.k) * (0.7 + 1.2 * d)) - m.s)));
  for (const m of E.mv.filter((x) => x.s < MV_END)) usLog(w, { k: 'mov', lv: 'F', wt: 0.35, t: `Elhalt a reformmozgalom: ${m.t}.`, why: [`az ereje ${pct(m.s, 0)} alá csökkent, a reformnyomás ${pct(pressure(us, m.k), 0)}`] }); E.mv = E.mv.filter((x) => x.s >= MV_END);
  for (const q of Object.keys(SUBJECTS)) {
    const p = pressure(us, q); if (p <= MV_THR || E.mv.length >= CAPS.mv || E.mv.some((m) => m.k === q) || r.f() >= MV_H * (p - MV_THR) * (0.5 + d) / (1 - MV_THR)) continue;
    const m: UsMovement = { id: 'mv' + ++X.nm, k: q, t: SUBJECTS[q], s: r4(clamp(0.5 * p, 0.15, 0.6)), d0: w.day, why: [...causesOf(w, q), `az intézmények iránti bizalom és a közhangulat átlaga ${pct(1 - d, 0)}`].slice(0, CAPS.why) }, c = nearestCurrent(us, q); if (c) m.cu = c;
    E.mv.push(m); count(w, 'mov.new'); usLog(w, { k: 'mov', lv: 'F', t: `Országos reformmozgalom indult: ${m.t}.`, why: m.why, fx: ['a mozgalom tagállami kezdeményezéseket és törvényhozási javaslatokat támogat'] });
  }
  for (const m of E.mv) {
    // a mozgalomhoz közel álló áramlat lendülete évente kissé nő (parties.ts: korlátos és lecsengő)
    if (m.cu && ymd(w.day).m === 1) { const [pa, cu] = m.cu.split('/'); if (us.par.some((p) => p.id === pa && p.end === undefined)) pushCurrent(w, pa, cu, { mom: r4(0.08 * m.s) }); }
    // a mozgalom saját kezdeményezése: csatlakozás a népszavazati megállapodáshoz (a többi tagállami reform kérdéseit a states.ts írja ki a mozgalom erejét is figyelembe véve)
    if (m.k !== 'ec' || fedRule(w, 'ec.mode') === 'npv' || shut(us, 'npv:*', w.day) || r.f() >= MV_BALLOT * m.s) continue; const cand = states(us).filter((st) => stNum(w, st, 'npv') === 0 && 'dib'.includes(String(stRule(w, st, 'init.stat'))) && !shut(us, 'npv:' + USPS[st], w.day) && publicIn(w, 'npv', st) > 0.5); if (!cand.length) continue;
    const st = cand[r.int(0, cand.length - 1)], y = yearOf(w.day), e = stateElectionDay(w, st, y + (y % 2)), day = e - w.day >= 150 ? e : stateElectionDay(w, st, y + (y % 2) + 2);
    if (ballot(w, { st, k: 'init', t: 'csatlakozás az országos népszavazati megállapodáshoz', day, rule: ['npv', 1], by: 'mozgalom', need: 0.5, why: [`a mozgalom ereje ${pct(m.s, 0)}`, `a kérdés becsült támogatottsága a tagállamban ${pct(publicIn(w, 'npv', st), 0)}`, ...causesOf(w, 'ec').slice(1, 3)] })) { us.evo.shut['npv:' + USPS[st]] = day; count(w, 'mov.ballot'); }
  }
}
/** A tárgyhoz a programja szerint legközelebbi élő áramlat a két nagy pártban (`párt/áramlat`). */
function nearestCurrent(us: UsState, q: string): string | undefined {
  const k = Object.keys(PROPS).find((x) => PROPS[x].q === q); if (!k) return undefined; let b: string | undefined, d = Infinity; for (const p of majors(us)) for (const c of currents(p)) { const v = dist(c.pos, PROPS[k].pos); if (v < d) { d = v; b = `${p.id}/${c.id}`; } } return b;
}

// ================================================================ alkotmányos válságok
const CR_HU: Record<UsCrisis['k'], string> = { ec: 'eldöntetlen elnökválasztás', court: 'egy bírósági döntés végrehajtásának megtagadása', debt: 'az adósságplafon elérése', succ: 'az elnöki utódlás rendezetlensége', shut: 'elhúzódó kormányzati leállás' };
/** A válság kiéleződésében döntő tisztség. */
const decider = (us: UsState, k: UsCrisis['k']): string => { const X = ext(us).cr; if (k === 'court' && X) return X.split('|')[0]; return k === 'shut' || k === 'court' ? 'P' : 'spk'; };
const pidAt = (us: UsState, of: string): string => (of === 'spk' ? us.fed.lead.spk ?? '' : of === 'P' ? us.fed.pres.h : holder(us, of)?.h ?? '');
/** Alkotmányos válság megnyitása vagy lezárása (a `crisis` értesítéssel); a súlyosság a voters.ts és a link.ts bemenete. A döntés megtagadása (`court`) normaszegés: csak akkor nyílhat meg, ha a döntő tisztség (`of`, alapértéke az elnök) betöltője kitalált személy. */
export function crisis(w: World, k: 'ec' | 'court' | 'debt' | 'succ' | 'shut', sev: number, why: string[], of?: string): void {
  const us = usOf(w), E = us.evo, X = ext(us), s = r4(clamp(sev, 0.05, 1)); if (!why.length) throw new Error('válság ok nélkül: ' + k); if (k === 'court' && !isFict(pidAt(us, of ?? 'P'))) return;
  if (E.cr?.k === k) { if (s > E.cr.sev) E.cr.sev = s; return; }
  const at = of ?? 'P', c: UsCrisis = { k, d0: w.day, sev: s, stg: 'open', due: w.day + 180, why: why.slice(0, CAPS.why) };
  if (E.cr) { const o = X.wait.find((x) => x.k === k); if (o) o.sev = Math.max(o.sev, s); else X.wait.push(k === 'court' ? { ...c, by: `${at}|${pidAt(us, at)}` } : c); return; }
  E.cr = c; if (k === 'court') X.cr = `${at}|${pidAt(us, at)}`; else delete X.cr; count(w, 'crisis.' + k);
  usLog(w, { k: 'crisis', lv: 'F', t: `Alkotmányos válság: ${CR_HU[k]}.`, why: c.why, fx: [`a válság súlyossága ${pct(s, 0)}`] }); record(w, 'crisis', `válság: ${CR_HU[k]}`, c.why, [`súlyosság ${pct(s, 0)}`]);
  // a leállás és az adósságplafon közvéleményi hatását a congress.ts vezeti; a többi válság az elnöki hivatal megítélését terheli
  if (k === 'ec' || k === 'succ' || (k === 'court' && (of ?? 'P') === 'P')) nudge(w, { ap: r4(-6 * s), apk: 5 }); shift(us, -0.04 * s); note(w, 'crisis', k);
}
export function endCrisis(w: World, why: string[]): void {
  const us = usOf(w), E = us.evo, X = ext(us), c = E.cr; if (!c) return; delete E.cr; delete X.cr; const n = w.day - c.d0, fx = [`a válság ${int(n)} napig tartott`]; count(w, 'crisis.end');
  usLog(w, { k: 'crisis', lv: 'F', wt: 0.8, t: `Véget ért az alkotmányos válság: ${CR_HU[c.k]}.`, why, fx }); record(w, 'crisis', `a válság vége: ${CR_HU[c.k]}`, why, fx); if (c.stg === 'open') shift(us, 0.015); note(w, 'crisis', c.k);
  while (X.wait.length) { const o = X.wait.shift()!; if (persists(w, o.k, o.by ?? '')) { crisis(w, o.k, o.sev, o.why, o.by?.split('|')[0]); if (E.cr) break; } }
}
/** Fennáll-e még a válság oka az állapot szerint (a bírósági ügyben a megtagadás tart-e, és a megtagadó tisztviselő – `by`: `tisztség|személy` – hivatalban van-e). */
function persists(w: World, k: UsCrisis['k'], by: string): boolean {
  const us = usOf(w), f = us.fed;
  if (k === 'shut') return !!f.bud.shut; if (k === 'debt') return !!f.bud.dlc;
  if (k === 'court') { const [of, pid] = by.split('|'), df = us.x?.federalism?.df; return !!df && df.of === of && df.h === pid && !!of && pidAt(us, of) === pid && isFict(pid); }
  return f.pres.h === '' || (f.pres.act === 1 && w.day - (us.evo.cr?.d0 ?? w.day) < 60) || (k === 'ec' && us.el.ec?.stg === 'cont' && f.pres.h === ''); // a megbízott elnök hivatalba lépése után a rendezetlenség hetek alatt lecseng
}
function stepCrisis(w: World): void {
  const us = usOf(w), f = us.fed, day = w.day; if (us.on !== 1) return; const s = f.bud.shut;
  if (s && day - s.from >= SHUT_DAYS) crisis(w, 'shut', 0.2 + 0.4 * clamp01((day - s.from - SHUT_DAYS) / 60), [`a kormányzati leállás ${int(day - s.from)} napja tart`]);
  if (f.bud.dlc) crisis(w, 'debt', f.bud.dlc.sev, [`az adósságplafon miatti patthelyzet ${int(day - f.bud.dlc.from)} napja tart`]);
  if (f.pres.h === '' && day > inaugurationDay(w, yearOf(day)) && f.term.no > 0) crisis(w, 'succ', 0.5, ['az elnöki tisztség betöltetlen']);
  const c = us.evo.cr; if (!c) return;
  if (!persists(w, c.k, ext(us).cr ?? '')) { endCrisis(w, [c.k === 'shut' ? 'a finanszírozás helyreállt' : c.k === 'debt' ? 'a törvényhozás rendezte az adósságplafont' : c.k === 'court' ? 'a döntő tisztséget más tölti be' : 'az elnöki tisztség betöltése rendeződött']); return; }
  shift(us, -0.002 * c.sev); const r = rngE(w), at = decider(us, c.k), pid = pidAt(us, at);
  // kiéleződés: egyoldalú lépés csak kitalált döntő tisztségviselőnél, a pártja jogállami elkötelezettségének hiánya és radikalizmusa arányában
  if (c.stg !== 'open' || !isFict(pid)) return; const id = us.ppl.a[pid]?.p, p = us.par.find((x) => x.id === id && x.end === undefined), risk = p ? (1 - p.sty[3]) * p.sty[2] : 0;
  if (r.f() >= ESCAL * c.sev * risk) return; c.stg = 'esc'; c.sev = r4(clamp01(c.sev + 0.25)); shift(us, -0.06); count(w, 'crisis.esc'); const why = [`a döntő tisztség pártjának jogállami elkötelezettsége ${num(100 * p!.sty[3], 0)}, radikalizmusa ${num(100 * p!.sty[2], 0)} pont a 100-ból`, `a válság súlyossága ${pct(c.sev, 0)}`];
  usLog(w, { k: 'crisis', lv: 'F', t: `Kiéleződött az alkotmányos válság: ${CR_HU[c.k]}.`, why, fx: ['egyoldalú intézményi lépés, a normák betartásának mutatója csökkent'] }); record(w, 'crisis', `kiéleződés: ${CR_HU[c.k]}`, why, ['egyoldalú intézményi lépés']);
}

// ================================================================ az intézmények állapota
/** A demokratikus intézmények állapota a szimulációban 0…1 (a választások tisztasága, a hatalmi ágak egyensúlya, a normák betartása összesítve) – a link.ts ezt tükrözi a motor intézményi mutatóiba. */
export function health(us: UsState): { v: number; parts: Record<string, number> } { const p = us.x?.evolution?.hp ?? { elect: 0.7, checks: 0.7, norms: 0.7 }; return { v: r4(0.35 * p.elect + 0.3 * p.checks + 0.35 * p.norms), parts: { ...p } }; }
/** A részek célértékei a mért állapotból (egyenlő jellegű összetevők súlyozott átlaga; a súlyok modellfeltevések). */
function healthAim(w: World): Record<string, number> {
  const us = usOf(w), X = ext(us), b = us.fed.bud, y = yearOf(w.day), e = us.el.ec; let days = b.shut ? w.day - b.shut.from : 0; for (const h of b.hist) if (h[0] >= y - 1) days += h[1];
  let com = 0, n = 0; for (const i of states(us)) if (us.st[i].hs > 1) { n++; if (stRule(w, i, 'red.cong') === 'c') com++; } const cr = us.evo.cr, disp = cr?.k === 'ec' ? cr.sev : e && e.stg !== 'done' ? 0.05 * Math.min(6, e.disp?.length ?? 0) : 0;
  const [m, s] = X.ac, c = federalControl(us), vac = benchOf(us).vac, f = frac(fedRule(w, 'cloture.leg')) > 0.5 ? 1 : 0;
  return {
    elect: clamp01(0.35 + 0.3 * m - 0.4 * s + 0.35 * (1 - 4 * mapSkew(us).abs) * 0.7 + 0.12 * (n ? com / n : 0) + (inForce(us, 'vote') ? 0.05 : 0) - 0.4 * disp),
    checks: clamp01(0.3 + 0.35 * trust(us) + 0.12 * f + 0.05 * (c.divided ? 1 : 0) + 0.2 * (1 - clamp01(days / 90)) - 0.4 * vac - 0.03 * Math.max(0, fedNum(w, 'scotus.size') - 9) - 0.3 * (cr ? cr.sev : 0)),
    norms: X.np,
  };
}
/** A normák nyugalmi szintje 0…1: a kormányzó és a képviselőházi helyekkel bíró két vezető párt elkötelezettsége, a közbizalom és a programok távolsága szerint. */
export function normRest(w: World): number {
  const us = usOf(w), [a, b] = us.env.top.map((id) => us.par.find((p) => p.id === id)!), c = (p: UsParty): number => (p.sty[0] + p.sty[3]) / 2, pp = us.fed.pres.p; let h = 0, n = 0; for (const s of us.fed.hou) { const q = bloc(us, s.p); if (q > 0) h++; if (q) n++; }
  const house = n ? (h * c(a) + (n - h) * c(b)) / n : (c(a) + c(b)) / 2, gov = us.fed.pres.h && bloc(us, pp) ? c(bloc(us, pp) > 0 ? a : b) : house;
  return clamp(NORM.base + NORM.commit * (NORM.pres * gov + (1 - NORM.pres) * house) + NORM.trust * (1 - distrust(w)) - NORM.polar * (polarisation(us) / 0.925 - 1), 0.2, 0.95);
}
function stepHealth(w: World): void { const us = usOf(w), X = ext(us); X.np = r4(X.np + NORM_K * (normRest(w) - X.np)); const a = healthAim(w), o = X.hp; X.hp = {}; for (const k of ['elect', 'checks', 'norms']) X.hp[k] = r4(o[k] + (k === 'norms' ? 1 : HEALTH_K) * (a[k] - o[k])); }

// ================================================================ események
/** Az elnökválasztás lezárása után a kollégium mérőszámainak felvétele. */
function takeElection(w: World): void {
  const us = usOf(w), e = us.el.ec, X = ext(us), [A, B] = us.env.top; if (!e || e.stg !== 'done' || X.ec.some((x) => x[0] === e.y) || fedRule(w, 'ec.mode') === 'npv') return;
  const c = cycleOf(us, e.y), pv = keys(e.pv).sort((a, b) => e.pv[b] - e.pv[a] || (a < b ? -1 : 1))[0], split = e.win !== undefined && e.win !== pv ? 1 : 0, a = e.pv[A] ?? 0, b = e.pv[B] ?? 0;
  const m = c?.stm ? Array.from(decQ('cyc.stm', c.stm)) : []; while (m.length < us.st.length) m.push(0); const bias = a + b > 0 ? tipBias(m, us.st.map((u) => u.ev), (a - b) / (a + b)) : 0; X.ec.push([e.y, split, r4(bias), A]); if (X.ec.length > 5) X.ec.shift();
  if (split) press(w, 'ec', 0.22, `${e.y}: az országos szavazás győztese (${pct(e.pv[pv])}) nem kapta meg az elektorok többségét`); if (X.ec.length && !Object.values(e.ev).some((v) => v >= college(w).need)) press(w, 'ec', 0.2, `${e.y}: az elnökről a Képviselőháznak kellett döntenie`);
}
/** A torzítás felvétele minden nagyobb tagállamra a hatályos beosztás szerint (a páratlan évek elején, az új Kongresszus idejére; census.ts egy menetben számolja). */
function measureSkew(w: World): void { const us = usOf(w), X = ext(us); X.skp = us.env.top[0]; X.sk = us.st.map((u, st) => (u.k === 'state' && u.hs >= 5 ? r4(clamp(skew(w, us.geo.cd, st), -1, 1)) : 0)); }
function fresh(w: World): Ext {
  const us = usOf(w), X: Ext = { why: {}, na: 0, nm: 0, np: r4(normRest(w)), hp: {}, ec: [], ac: [0.6, 0.15], sk: us.st.map(() => 0), skp: us.env.top[0], mut: {}, in: [], inw: {}, wait: [] }, dem = us.par.find((p) => p.id === us.env.top[0])?.code === 'D' ? 1 : -1;
  for (const y of D.LEAN_VOTE_YEARS) {
    if (electionDay(y) > us.d0) continue; const v = D.leanStateVotes(y), e = D.ecElection(y)!, nat = 2 * D.leanNationalShare(y) - 1, m = Array.from(v.d, (d, i) => (d + v.r[i] > 0 ? (d - v.r[i]) / (d + v.r[i]) : 0)), ev = (D.electorsByCensus(y >= 2024 ? 2020 : 2010) ?? []).slice(); while (ev.length < m.length) ev.push(0);
    X.ec.push([y, (e.candidates[e.winner].party === 'D') !== nat > 0 ? 1 : 0, r4(dem * tipBias(m, ev, nat)), us.env.top[0]]);
  }
  return X;
}
const start = (w: World): void => {
  const us = usOf(w), E = us.evo, X = ((us.x ??= {}).evolution = fresh(w)); E.q = {}; E.shut = {}; E.am = []; E.mv = []; E.adm = []; E.h = []; delete E.cr; E.n = fedNum(w, 'amendments'); X.ac = accessStats(w);
  measureSkew(w); for (const k of keys(TARGET)) E.q[k] = r4(clamp01(TARGET[k](w, us, w.day).t)); X.hp = {}; const a = healthAim(w); for (const k of ['elect', 'checks', 'norms']) X.hp[k] = r4(a[k]);
};
on('init', 'evolution', start);
on('load', 'evolution', (w) => { const us = usOf(w); if (!us.x?.evolution) { const E = us.evo, keep = { ...E }; start(w); Object.assign(E, keep); } });
on('month', 'evolution', (w) => {
  const us = usOf(w); takeElection(w);
  stepPressure(w); stepMovements(w); stepHealth(w); if (us.on !== 1) return; compactRound(w); watchCompact(w); tryAmend(w); tryStatutes(w); tryAdmission(w);
});
on('week', 'evolution', stepCrisis);
on('year', 'evolution', (w) => { const us = usOf(w), E = us.evo; ext(us).ac = accessStats(w); if (yearOf(w.day) % 2 === 1) measureSkew(w); for (const k of keys(E.shut)) if (E.shut[k] <= w.day) delete E.shut[k]; });
on('due:rat', 'evolution', (w, key) => {
  const us = usOf(w); if (key.startsWith('rule:')) { effective(w, key.slice(5)); return; } if (key.startsWith('adm:')) { const [, id, x] = key.split(':'); if (x === 'in') accede(w, id); else localVote(w, id); return; }
  const a = us.evo.am.find((x) => x.id === key); if (a && (a.stg === 'rat' || a.stg === 'app')) stateRound(w, a);
});
on('law', 'evolution', (w, key) => {
  const us = usOf(w), m = measure(us, key); if (!m || (m.k !== 'amend' && m.k !== 'admit' && m.k !== 'rule')) return; const ok = m.res === 'ok' || m.res === 'law', last = tally(m);
  if (m.k === 'rule') { if (ok && m.rule) passStatute(w, m); else if (m.rule) us.evo.shut['law:' + m.rule[0]] = w.day + COOL; return; }
  if (m.k === 'amend') { const a = us.evo.am.find((x) => x.id === m.ref && x.stg === 'prop'); if (!a) return; if (ok) openRatification(w, a, [`a Kongresszus mindkét háza elfogadta (szükséges: ${pct(frac(fedRule(w, 'amend.prop')), 0)})`, ...last, ...a.why].slice(0, CAPS.why)); else closeAmendment(w, a, 'fail', last.length ? last : ['a javaslat a Kongresszusban nem kapta meg a szükséges többséget']); return; }
  const st = stOf((m.ref ?? '').slice(4)), a = us.evo.adm.find((x) => x.st === st && x.stg === 'act'); if (!a) return;
  if (ok) passAdmission(w, a, [`a Kongresszus elfogadta a felvételi törvényt`, ...last, ...(a.yes !== undefined ? [`a helyi népszavazáson ${pct(a.yes)} támogatta`] : [])].slice(0, CAPS.why)); else us.evo.shut['act:' + USPS[st]] = w.day + COOL;
});
/** Az utolsó szavazások összesített eredménye az okokhoz. */
function tally(m: UsMeasure): string[] { const out: string[] = []; for (const [s, hu] of [['hf', 'Képviselőház'], ['sf', 'Szenátus']] as const) { const v = m.v?.[s]; if (!v) continue; let y = 0, n = 0; for (const g of keys(v)) { y += v[g][0]; n += v[g][1]; } out.push(`${hu}: igen ${int(y)}, nem ${int(n)}`); } return out; }
on('ruling', 'evolution', (w, key) => {
  const us = usOf(w), r = rulingOf(us, key), k = us.fed.sc.dec.find((d) => d.id === key)?.k; if (!r) return;
  // az érvénytelenített megállapodáshoz a precedens miatt évekig nincs értelme újra csatlakozni; a közvetlen választás ügye az alkotmánymódosítás felé tolódik
  if (r.c.ref === 'npv' && r.out === 1) { us.evo.shut['npv:*'] = w.day + VOID; press(w, 'ec', 0.15, 'a Legfelsőbb Bíróság érvénytelennek mondta ki a népszavazati megállapodást'); return; }
  if (k === 'rights') press(w, 'rights', 0.03, 'a Legfelsőbb Bíróság egyenlő jogokat érintő ügyben döntött'); else if (k === 'map') press(w, 'maps', 0.04, 'a Legfelsőbb Bíróság körzethatár-ügyben döntött'); else if (k === 'exec' && r.out === -1) press(w, 'pres', 0.04, 'a Legfelsőbb Bíróság hatályban hagyott egy vitatott elnöki rendeletet'); else if (k === 'elect') press(w, 'vote', 0.03, 'a Legfelsőbb Bíróság választási ügyben döntött');
});
/** A rögzítendő tagállami intézményi szabályok (a választási rend, a körzetrajzolás, a megbízatások és a közvetlen demokrácia szabályai). */
const NOTABLE = /^(npv|red\.|rcv$|prim\.type|leg\.(limit|u\.term|l\.term|sys|np)|gov\.(term|limit)|gen\.runoff$|ec\.alloc|init\.|ref\.veto|recall$|fusion$|vid$|mail$|avr$|sdr$|early$|court\.sel)/;
on('rule', 'evolution', (w, key) => {
  const us = usOf(w); if (!us.x?.evolution) return; const i = key.indexOf(':'), scope = Number(key.slice(0, i)), k = key.slice(i + 1); if (/^(vid|early|mail|avr|sdr)$/.test(k)) ext(us).ac = accessStats(w);
  if (scope < 0 ? k === 'amendments' || k === 'states' || k === 'ec.dc' : !NOTABLE.test(k)) return; const v = scope < 0 ? fedRule(w, k as FedKey) : stRule(w, scope, k as StKey), L = ruleLabelOf(scope, k as StKey | FedKey, v);
  const e = entries(us, { k: scope < 0 ? 'reform' : 'st.rule', from: w.day, n: 40 }).find((x) => x.t.includes(L.hu) && (scope < 0 || x.u === USPS[scope])); if (!e) return; // a némán végrehajtott változást a kiváltó döntés rögzíti
  const t = `${L.hu}: ${L.v}`; if (us.evo.h.filter((h) => h.d === w.day && h.t === t).length >= 3) return; // egyetlen döntés sok tagállamot érintő következménye nem tölti meg a történetet
  record(w, 'rule', t, e.why, [], scope < 0 ? undefined : scope);
});
on('cycle', 'evolution', (w, key) => { const us = usOf(w), e = us.el.ec, n = e && String(e.y) === key ? e.disp?.length ?? 0 : 0; if (n && isPresYear(w, Number(key))) press(w, 'vote', 0.03 * Math.min(4, n), `${key}: ${n} tagállam elnöki eredményét kellett újraszámlálni`); });
on('crisis', 'evolution', (w, key) => {
  const i = key.indexOf(':'); if (i < 0) return; const us = usOf(w); let k = key.slice(0, i); const ref = key.slice(i + 1), end = k === 'end' ? ref : k.endsWith('-end') ? k.slice(0, -4) : '';
  if (end) { ext(us).wait = ext(us).wait.filter((x) => x.k !== end); if (us.evo.cr?.k === end) endCrisis(w, ['a válság oka megszűnt']); return; }
  const f = us.fed;
  if (k === 'ec') { press(w, 'ec', 0.15, `${ref}: a beiktatásig nem volt megválasztott elnök`); crisis(w, 'ec', 0.6, [`a ${ref}. évi elnökválasztás a beiktatásig eldöntetlen maradt`]); }
  else if (k === 'succ') crisis(w, 'succ', 0.5, [f.pres.h ? 'az elnöki teendőket megbízott látja el' : 'az elnöki tisztség betöltetlen']);
  else if (k === 'debt') crisis(w, 'debt', f.bud.dlc?.sev ?? 0.6, ['a szövetségi kormány elérte a törvényi adósságplafont']);
  else if (k === 'shut') crisis(w, 'shut', 0.25, [`a kormányzati leállás ${int(f.bud.shut ? w.day - f.bud.shut.from : SHUT_DAYS)} napja tart`]);
  else if (k === 'court') { const df = us.x?.federalism?.df; crisis(w, 'court', df?.sev ?? 0.4, df?.why?.length ? df.why : ['egy legfelsőbb bírósági döntés végrehajtását megtagadták'], ref); }
});
on('party', 'evolution', (w, id) => {
  const us = usOf(w), p = us.par.find((x) => x.id === id); if (!p) return; const end = p.end === w.day, born = p.since === w.day; if (!end && !born) return;
  const why = [`a választási rend megengedő volta a modellben ${num(100 * permissive(w), 0)} pont a 100-ból`, `élő pártok száma: ${live(us).length}`], log = entries(us, { k: 'party', from: w.day, p: id, n: 1 })[0];
  record(w, 'party', end ? (p.into ? 'párt beolvadása' : 'párt megszűnése') + `: ${p.n}` : `új párt: ${p.n}`, [...(log?.why ?? []).slice(0, 2), ...why], log?.fx ?? [], p.only);
});

// ================================================================ ellenőrzők
checker('evolution:pressure', (_w, us, bad) => { if (!us.x?.evolution) return; for (const k of Object.keys(us.evo.q)) { if (!Object.hasOwn(SUBJECTS, k)) bad('ismeretlen reformtárgy: ' + k); if (!(us.evo.q[k] >= 0 && us.evo.q[k] <= 1)) bad(`${k}: a nyomás a tartományon kívül (${us.evo.q[k]})`); } });
checker('evolution:amendments', (w, us, bad) => {
  const X = us.x?.evolution; if (!X) return; let last = 0; const seen = new Set<string>();
  for (const a of us.evo.am) {
    if (!Object.hasOwn(AMENDMENTS, a.k)) bad('ismeretlen tárgy: ' + a.k); if (openAm(a)) { if (seen.has(a.k)) bad(`${a.k}: két nyitott módosítás`); seen.add(a.k); }
    if (a.rat.some((s) => a.rej.includes(s))) bad(`${a.id}: egy tagállam egyszerre fogadta és utasította el`); for (const L of [a.rat, a.rej, a.app ?? []]) if (L.some((s, i) => !us.st[s] || (i > 0 && L[i - 1] >= s))) bad(`${a.id}: a tagállamok listája hibás`);
    if (a.stg === 'ok') { if (!(a.no! > last)) bad(`${a.id}: a sorszám hibás`); last = a.no!; if (a.no! > us.evo.n) bad(`${a.id}: a sorszám nagyobb az utolsó elfogadottnál`); } else if (a.no !== undefined) bad(`${a.id}: sorszám elfogadás nélkül`);
    if ((a.stg === 'rat' || a.stg === 'app') && nextDue(us, 'rat', a.id) === 0) bad(`${a.id}: a tagállami döntések következő köre nincs a naptárban`);
    if (a.stg === 'rat' && a.rat.length >= statesNeeded(w, 'ratify')) bad(`${a.id}: a megerősítés teljes, de a módosítás nem lépett életbe`);
  }
  for (const [, k, key] of us.el.cal) if (k === 'rat') { const [a, id] = key.split(':'), ok = a === 'rule' ? X.in.some((e) => 'rule:' + e[0] === key) : a === 'adm' ? us.evo.adm.some((q) => USPS[q.st] === id && q.stg !== 'fail') : us.evo.am.some((q) => q.id === key && openAm(q)); if (!ok) bad(`${key}: gazdátlan tagállami döntési tétel a naptárban`); }
  for (const e of X.in) if (!us.el.cal.some((d) => d[1] === 'rat' && d[2] === 'rule:' + e[0] && d[0] === e[2])) bad(`${e[0]}: a hatálybalépés nincs a naptárban`);
});
checker('evolution:admission', (_w, us, bad) => { for (const a of us.evo.adm) { const id = USPS[a.st]; if (a.stg === 'ok' ? us.st[a.st].k !== 'state' || senIdx(us, a.st, us.fed.sen.find((s) => s.st === a.st)?.cl ?? 0) < 0 : a.stg !== 'fail' && us.st[a.st].k === 'state') bad(`${id}: a felvétel szakasza (${a.stg}) nem illik a jogállásához`); if (a.stg === 'vote' && nextDue(us, 'rat', 'adm:' + id) === 0) bad(`${id}: a helyi népszavazás nincs a naptárban`); } });
checker('evolution:crisis', (_w, us, bad) => { const c = us.evo.cr; if (c && (!(c.sev > 0 && c.sev <= 1) || !c.why.length || !['open', 'esc'].includes(c.stg))) bad('hibás válság: ' + JSON.stringify(c)); if (c?.k === 'court' && !us.x?.evolution?.cr) bad('a bírósági válság döntő tisztsége hiányzik'); });
checker('evolution:caps', (_w, us, bad) => { const E = us.evo; if (E.h.length > CAPS.evoH || E.am.length > CAPS.am || E.mv.length > CAPS.mv || E.adm.length > 24) bad('egy lista túllépte a korlátját'); if (new Set(E.mv.map((m) => m.k)).size !== E.mv.length) bad('ismétlődő mozgalom'); });
