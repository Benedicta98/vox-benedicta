/**
 * Szövetségi választások: elnökválasztás az elektori kollégiummal (összesítés, hitelesítés, elektorok szavazása, kongresszusi összeszámlálás, szükség esetén kongresszusi döntés),
 * a Képviselőház mind a helyei kétévente, a Szenátus osztályainak rotációja, időközi választások és a megüresedett szenátusi helyek betöltése a tagállami szabály szerint,
 * újraszámlálások és választási jogviták a szoros eredményeknél.
 *
 * Az elektorok száma és elosztása a hatályos szabályokból számolt (rules.ts: `ec.mode`, `ec.alloc`, `npv`, `ec.dc`); a megállapodás (NPVIC) csak akkor lép életbe, ha a tagjai
 * az elektorok többségét adják. Vitatott eredmény a különbségből és kis számlálási hibából adódik, nem sorsolt eseményből.
 * A megüresedett szenátusi helyre kinevezett személy mindig kitalált.
 *
 * Írt mezők: `us.el.ec`, `us.el.hist` (a választási nap összesítésének létrehozása és a szövetségi mezői; `fl[0..1]`), `us.el.cm`, `us.el.hm`; saját kiegészítő állapot: `us.x['elect-federal']`.
 * A szövetségi választási évek és a soron lévő helyek kizárólag a szabályokból következnek (rules.ts: nextRegular): hosszabb képviselőházi ciklusnál a páros évek egy részében csak a Szenátus választ, és a Kongresszus akkor alakul újra, amikor a
 * Képviselőház is választott.
 *
 * Események: `init`, `load`, `rule` (a szövetségi ciklusok hosszának változása), `day` (esedékes szenátori kinevezések), `year` (naptár 26 hónapra előre), `due:gen`, `due:special` (H, D, S kulcsok), `due:cert` (`ec:<év>`), `due:ecmeet`, `due:eccount`,
 * `due:contingent`, `seated` (megüresedések), `elected` (a választás napján még le nem zárt versenyek végeredménye az összesítésben).
 */
import type { PartyId, World } from '../world/types.ts';
import { CAPS, UNKNOWN, type OfficeKey, type Pid, type UsCycle, type UsEcProcess, type UsRace, type UsResult, type UsSeat, type UsSenSeat, type UsState } from './types.ts';
import { weekday, ymd } from '../core/calendar.ts';
import { dexp } from '../core/dmath.ts';
import { schedule } from './calendar.ts';
import { checker } from './check.ts';
import { COLS, EMPTY, IND, chOf, encQ, idAt } from './cols.ts';
import { countyCols, ruleDate } from './data.ts';
import { note, on } from './hooks.ts';
import { count, int, isReal, num, pct, usLog } from './log.ts';
import { OF, USPS, parseOffice } from './office.ts';
import { planAt } from './plan.ts';
import { enp, keys, r4, rngFor, usOf, yearOf } from './util.ts';
import { congressStart, electionDay, fedNum, fedRule, inaugurationDay, nextRegular, ruleInfo, stNum, stRule, termStart } from './rules.ts';
import { caucusOf, elect, electOf, holder, seat, setSpecial, station, tallyFed } from './seats.ts';
import { comeback, create, latentKey, ownPos, person, promote } from './people.ts';
import { caucusWith, dist, drawCurrent, label, live, party as partyRow, viable } from './parties.ts';
import { baseShare, baseline, electorate, resolve, resolveNation, type NatResult, type VCand, type VResult } from './voters.ts';
import { batch, conclude, decide, emerge, heirAt, incumbentRuns, open, raceById, raceId, raceOf, settle, unitFor, type BatchSeat } from './race.ts';
import { ticket } from './primaries.ts';

declare module './types.ts' {
  interface UsExt {
    /**
     * `ap`: esedékes szenátori kinevezések (tisztségkulcs → nap); `rc`: az elnökválasztás vitatott tagállamai [tagállam, az első és a második helyezett pártja, különbség];
     * `vp`: a Szenátus döntése az alelnökről kongresszusi döntésnél; `wait`: a választás napján le nem zárt kongresszusi versenyek (tisztségkulcs → [az összesítésben most számolt párt, a korábbi párt, 1: az induló hivatalban lévők között már számolva]);
     * `ml`: a legutóbbi félidős választáson az elnök pártjának helyváltozása a Képviselőházban;
     * `sz`: a választásokon érvényes képviselőházi létszám változásai [a választás éve, létszám] (az összesítések ellenőrzéséhez).
     */
    'elect-federal'?: { ap: Record<OfficeKey, number>; rc?: [number, PartyId, PartyId, number][]; vp?: PartyId; wait?: Record<OfficeKey, [PartyId, PartyId, 1?]>; ml?: { y: number; p: PartyId; d: number }; sz?: [number, number][] };
  }
}
type Ext = NonNullable<NonNullable<UsState['x']>['elect-federal']>;
const ext = (us: UsState): Ext => ((us.x ??= {})['elect-federal'] ??= { ap: {} });

// ================================================================ állandók
// Modellfeltevések; a mérce az adatcsomag dokumentált sora (`benchmarks()`, `turnout()`, `ecElection()`), ahol van ilyen. Ahol a csomag nem közöl adatot, a megjegyzés ezt külön mondja.
/** A naptár ennyi nappal előre készül (26 hónap; types.ts: UsElections.cal). */
const AHEAD = 792;
/** Az elnökjelölt ereje (−1…1) log-hasznosságban: egy szórásnyi (0,25) erő ≈ 1 pont. Modellfeltevés; a tagállami versenyek súlyánál kisebb, mert mindkét jelölt országosan ismert. Mérce: az országos kétpárti elmozdulás dokumentált átlaga két elnökválasztás között 3,5 pont – a jelöltek ennek csak kis részét adhatják. */
const Q_W = 0.15;
/** Névtelen (tartalék) eldöntésnél a hivatalban lévő többlete (modellfeltevés, a race.ts szenátusi értékével azonos; mérce: a szenátorok 85,8%-os dokumentált újraválasztási aránya). */
const INC_BARE = 0.08;
/** A hivatalban lévő (kitalált) elnök személyes többlete (modellfeltevés, erre nincs adat a csomagban). A kormányzás megítélése, a kezdeti bizalom és a kopás már a választói környezet része, ezért ez csak kis maradék. */
const PRES_INC = 0.05;
/** Botrány teljes súlya országos jelöltnél (csak kitalált személy; modellfeltevés, nincs adat a csomagban: a race.ts tagállami súlyának nagyjából a fele). */
const SCANDAL_W = 0.15;
/** Kis párt országos listája: ennyi elektort adó tagállamokban kell elérnie a jelöltállításhoz szükséges szervezettséget (modellfeltevés; mérce: az egyéb jelöltek 2000 utáni 1–6%-os dokumentált aránya, amelyet a két legnagyobb kis párt visz). */
const MINOR_EV = 0.4;
/** Arányos elosztásnál a legkisebb szavazatarány, amely elektort érhet (modellfeltevés: ezt a rendet ma egyetlen tagállam sem alkalmazza). */
const PROP_MIN = 0.05;
/** Az újraszámlálás hibája a különbségen (arány; modellfeltevés, a race.ts azonos értéke: 0,02 százalékpont; a csomag erre nem közöl adatot). */
const RECOUNT_SD = 0.0002;
/** Feltétel nélkül kérhető újraszámlálás: a kérés esélye ennyi különbségnél (arány) esik az e-ed részére; a szavazatszámban megadott automatikus küszöb (a csomag csak a szabály fajtáját közli). Mindkettő modellfeltevés, a race.ts értékeinek nagyságrendjében. */
const REQ_SCALE = 0.004, AUTO_VOTES = 2000;
/**
 * Hűtlen elektor esélye elektoronként és a pártbeli konfliktus (`dis`) hatása (modellfeltevés). Az adatcsomag nem közli, mely tagállam kötelezi az elektorait (csak azt, hogy kötelezheti: `ec.bind`),
 * ezért az arány egységes, és a kötelező törvények elterjedtségét már tartalmazza: így is legfeljebb néhány tized eltérő szavazat jut egy választásra, tehát eredményt gyakorlatilag nem fordít.
 */
const FAITHLESS = 0.0004, FAITH_DIS = 4;
/** Kongresszusi döntés (modellfeltevés): a döntetlen küldöttség fordulónkénti elmozdulása a tagállami győztes felé, a harmadik jelölt mögött álló küldöttségek átállása a második fordulótól, és a fordulók közötti napok. Mérce: a csomag szerint 1789 óta kétszer (1800, 1824) döntött így a Képviselőház, mindkétszer a beiktatás előtt. */
const TIE_MOVE = 0.15, THIRD_MOVE = 0.25, BALLOT_GAP = 2;
/** A beiktatás napja után, megválasztott elnök nélkül a Képviselőház legfeljebb hetente szavaz újra, az augusztusi és az év végi szünetben nem (modellfeltevés a szokásos ülésrend alapján; ilyen eset még nem volt). */
const LATE_GAP = 7;
/** A beiktatás utáni következő forduló napja. */
function lateBallot(day: number): number { let d = day + LATE_GAP; for (let t = ymd(d); t.m === 8 || (t.m === 12 && t.d > 20) || (t.m === 1 && t.d < 6); t = ymd(d)) d += LATE_GAP; return d; }
/** Képviselőházi időközi választás: ennyi nappal a megüresedés után (legkevesebb és szórás), és a rendes választás előtt ennyi napon belül már nem írják ki. Modellfeltevés: a szabály csak a kötelező időközi választást közli (`house.vac`), a tagállami határidőket nem. */
const SP_MIN = 95, SP_VAR = 70, SP_LAST = 90;
/** Szenátusi kinevezés: ennyi nappal a megüresedés után (legkevesebb és szórás), és az általános választásig hátralévő legkisebb idő, amellyel az időközi verseny még azon a napon tartható. Modellfeltevés: a `sen.vac` szabály a határidőket nem közli. */
const APP_MIN = 6, APP_VAR = 24, SEN_LEAD = 100;
/** Az időközi választás a közeli novemberi választási napra kerül, ha ennyi napon belül van (modellfeltevés; mérce: a minnesotai szenátusi hely dokumentált időközi napja is a novemberi választási nap). */
const SNAP = 45;
/** Tömegesen eldöntött helyen a kis pártok aránya a tagállami alapértékhez képest (modellfeltevés: átpártolás után; mérce: a harmadik pártok 2,2%-os dokumentált átlagos képviselőházi szavazataránya). */
const MINOR_KEEP = 1;
/** Versenynyitás legkorábban ennyi nappal az időközi választás előtt (a race.ts 14 hónapos látóhatárán belül). */
const OPEN_AHEAD = 420;
/** Szorosnak számító különbség az összesítésben (types.ts: UsCycle.close). */
const CLOSE = 0.05;

// ================================================================ elektorok
const majorityOf = (n: number): number => Math.floor(n / 2) + 1;
/** Az egység elektorainak száma a megadott napon tartott választáson: az elfogadott, a következő Kongresszustól hatályos mandátumelosztás már számít (a választott elnök hivatalba lépésekor az a hatályos). */
function electors(w: World, st: number, day: number): number {
  const us = usOf(w), u = us.st[st], nx = us.geo.nx;
  if (u.k === 'dc') return fedNum(w, 'ec.dc'); if (u.k !== 'state') return 0;
  return u.evN !== undefined && nx && day >= nx.from ? u.evN : u.ev;
}
function collegeAt(w: World, day: number): { n: number; need: number } {
  let n = 0; for (let i = 0; i < usOf(w).st.length; i++) n += electors(w, i, day);
  return { n, need: n === fedNum(w, 'ec.size') ? fedNum(w, 'ec.maj') : majorityOf(n) };
}
/** Elnökválasztási év-e (a ciklus a dokumentált 2024-es évhez igazodik; alkotmánymódosítás változtathat a hosszán). */
export function isPresYear(w: World, y: number): boolean { const d = electionDay(y); return nextRegular(w, 'P', d - 1) === d; }
/** A megadott évben választó szenátusi osztály (1–3). Dokumentált rend: 2026 – 2. osztály, 2028 – 3. osztály, 2030 – 1. osztály; páratlan évre a következő páros évé. */
export function senateClass(y: number): 1 | 2 | 3 { const k = (((Math.ceil(y / 2) - 1013) % 3) + 3) % 3; return ([2, 3, 1] as const)[k]; }
/** Az elektori kollégium létszáma és a győzelemhez szükséges szám a hatályos szabályok és helyszámok szerint. */
export function college(w: World): { n: number; need: number } { return collegeAt(w, w.day); }
/** Tag-e a tagállam a megállapodásban a megadott napon. A megállapodás szövege szerint az elnökválasztás évének július 20-a és a beiktatás között elfogadott csatlakozás vagy kilépés arra a választásra nem hat. */
function member(w: World, st: number, day: number): boolean {
  const v = stNum(w, st, 'npv') === 1, y = yearOf(day), py = isPresYear(w, y) ? y : isPresYear(w, y - 1) ? y - 1 : 0; if (!py) return v;
  const from = ruleDate('07-20', py), to = inaugurationDay(w, py + 1), info = ruleInfo(w, st, 'npv');
  return info.src === 'sim' && info.day !== undefined && info.day > from && info.day <= to && day >= from && day <= to ? !v : v;
}
function compactAt(w: World, day: number): { ev: number; on: boolean; st: number[] } {
  const us = usOf(w), st: number[] = []; let ev = 0;
  for (let i = 0; i < us.st.length; i++) if (us.st[i].k !== 'terr' && member(w, i, day)) { st.push(i); ev += electors(w, i, day); }
  // a hatályba lépés feltétele a kollégium többsége; a dokumentált 270-es szám a mai 538-as létszámhoz tartozik
  const c = collegeAt(w, day); return { ev, on: st.length > 0 && ev >= (c.n === fedNum(w, 'ec.size') ? fedNum(w, 'npv.need') : c.need), st };
}
/** Az országos népszavazati megállapodás tagjainak elektorszáma és hatályossága. */
export function compact(w: World): { ev: number; on: boolean; st: number[] } { return compactAt(w, w.day); }

const argmax = (a: ArrayLike<number>): number => { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i; return b; };
/** A legnagyobb maradék módszere. */
function hamilton(s: readonly number[], n: number): number[] {
  let t = 0; for (const v of s) t += v; const q = s.map((v) => (t > 0 ? (v / t) * n : 0)), out = q.map((v) => Math.floor(v + 1e-9)); let left = n; for (const v of out) left -= v;
  const o = q.map((_, i) => i).sort((a, b) => q[b] - out[b] - (q[a] - out[a]) || a - b); for (let i = 0; left > 0; i = (i + 1) % o.length, left--) out[o[i]]++;
  return out;
}
/**
 * Egy egység elektorainak elosztása a jelöltek között. `w`: a győztes mindent visz; `d`: kongresszusi körzetenként egy, a maradék (kettő) az egység győztesének; `p`: arányos, a legnagyobb maradék módszerével.
 * `s`: a jelöltek aránya az egységben, `cd`: körzetenként. Tiszta függvény.
 */
export function allotElectors(rule: string, ev: number, s: readonly number[], cd?: readonly (readonly number[])[]): number[] {
  const out = s.map(() => 0); if (!(ev > 0)) return out;
  if (rule === 'p') { const e = s.map((v) => (v >= PROP_MIN ? v : 0)); return hamilton(e.some((v) => v > 0) ? e : s, ev); }
  if (rule === 'd' && cd && cd.length > 0 && cd.length < ev) { for (const c of cd) out[argmax(c)]++; out[argmax(s)] += ev - cd.length; return out; }
  out[argmax(s)] = ev; return out;
}

// ================================================================ összesítések
/** Egy választási nap összesítése az éve szerint; a legutóbbi adott fajtájú. */
export function cycleOf(us: UsState, y: number): UsCycle | undefined { for (let i = us.el.hist.length - 1; i >= 0; i--) if (us.el.hist[i].y === y && us.el.hist[i].k !== 'sp') return us.el.hist[i]; return undefined; }
export function lastCycle(us: UsState, k?: UsCycle['k']): UsCycle | undefined { for (let i = us.el.hist.length - 1; i >= 0; i--) if (!k || us.el.hist[i].k === k) return us.el.hist[i]; return undefined; }
/** A választási nap összesítésének megnyitása vagy lekérése (az elect-state és az elect-local ebbe írja a saját mezőit: `gov`, `ch`, `tri`, `fl[2..3]`). */
export function cycleFor(w: World, y: number, day: number, k: UsCycle['k']): UsCycle {
  const H = usOf(w).el.hist; for (let i = H.length - 1; i >= 0; i--) if (H[i].d === day) return H[i];
  const c: UsCycle = { y, d: day, k, fl: [0, 0, 0, 0] }; let i = H.length; while (i > 0 && H[i - 1].d > day) i--; H.splice(i, 0, c);
  // a páratlan évi és időközi napok hullanak ki elsőként, azután a legrégebbiek
  if (H.length > CAPS.hist) { let n = H.length - (CAPS.hist - 8); const minor = H.filter((x) => x !== c && (x.k === 'odd' || x.k === 'sp')).slice(0, n), drop = new Set(minor); n -= minor.length; for (const x of H) if (n > 0 && x !== c && !drop.has(x)) { drop.add(x); n--; } usOf(w).el.hist = H.filter((x) => !drop.has(x)); }
  return c;
}
/** Az elnök pártjának félidős mérlege a legutóbbi félidős választáson (helyek változása a Képviselőházban) – mérésekhez. */
export function midtermLoss(us: UsState): number | undefined { return us.x?.['elect-federal']?.ml?.d; }
/** A szövetségi kormányzás megoszlása: az elnök pártja, a két kamara többsége, megosztott-e. A Szenátusban egyenlőségnél az alelnök pártja dönt; a frakcióhoz csatlakozott függetlenek a frakciónál számítanak. */
export function federalControl(us: UsState): { pres: PartyId | ''; h: PartyId[]; s: PartyId[]; divided: boolean } {
  const f = us.fed, pres = f.pres.h ? f.pres.p : '', ctl = (ch: 'H' | 'S'): PartyId[] => {
    const set = ch === 'H' ? f.ctl.h : f.ctl.s; if (set.length) return [...set];
    const t = tallyFed(us, ch), n = t.n - t.vac; for (const id of keys(t.grp)) if (id && (2 * t.grp[id] > n || (ch === 'S' && 2 * t.grp[id] === n && f.vp.p === id))) return [id];
    return [];
  };
  const h = ctl('H'), s = ctl('S'); return { pres, h, s, divided: !(pres && h.includes(pres) && s.includes(pres)) };
}

const inc = (o: Record<string, number>, k: string, n = 1): void => { const v = (o[k] ?? 0) + n; if (v) o[k] = v; else delete o[k]; };
const signed = (x: number, d = 1): string => (x >= 0 ? '+' : '−') + num(Math.abs(x), d);
const short = (us: UsState, p: PartyId): string => (p ? label(us, p).s : 'függetlenek');
/** Az országos hangulat számszerű okai a választói környezetből (types.ts: UsEnv.apd). */
function causes(w: World): string[] {
  const us = usOf(w), a = us.env.apd, out = [`az elnöki hivatal megítélése a szimulációban ${num(us.env.ap)} pont a 100-ból`, `ebből a gazdaság hatása ${signed(a[0])} pont, a kezdeti bizalom és a kopás ${signed(a[2] + a[3])} pont`];
  if (Math.abs(a[6]) >= 0.5) out.push(`a szakpolitikai túllövés ellenhatása ${signed(a[6])} pont`);
  if (Math.abs(a[5]) >= 0.5) out.push(`leállások és válságok hatása ${signed(a[5])} pont`);
  return out;
}

// ================================================================ elnökválasztás: jelöltpárok és számlálás
type Ticket = UsEcProcess['tk'][number];
const alive = (us: UsState, pid: Pid): boolean => { const p = person(us, pid); return !!p && p.dead === undefined; };
/** Új kitalált jelölt egy jelöltpárra (kis párt listája, elhunyt jelölt pótlása). A lakóhely tagállama az elektorok számával arányosan sorsolt. */
function stand(w: World, pa: PartyId, of: 'P' | 'VP', y: number, tag: string): Pid {
  const us = usOf(w), r = rngFor(us, 'ticket', `${of}:${pa}:${tag}`, y), n = collegeAt(w, w.day).n; let u = r.f() * n, st = 0;
  for (let i = 0; i < us.st.length; i++) { const e = electors(w, i, w.day); if (!e) continue; st = i; u -= e; if (u < 0) break; }
  const p = create(w, { st, party: pa, cu: drawCurrent(us, st, pa, r.f()), key: `${of}@${y}:${pa}:${tag}` }); if (!p) throw new Error('nem hozható létre elnökjelölt'); return p.id;
}
/** Az elhunyt jelölt helyére az alelnökjelölt lép, az övére új kitalált személy; a közélettől visszavonult győztes marad (a választás eredménye kötelezi). */
function mend(w: World, t: Ticket, y: number): Ticket {
  const us = usOf(w); let { p, vp } = t; if (alive(us, p) && alive(us, vp)) return t;
  if (!alive(us, p)) { p = alive(us, vp) ? vp : stand(w, t.pa, 'P', y, 'n' + w.day); vp = ''; }
  return { pa: t.pa, p, vp: vp && alive(us, vp) ? vp : stand(w, t.pa, 'VP', y, 'n' + w.day) };
}
/** A választás jelöltpárjai: a két nagy párt mindig, más pártok a saját jelölésükkel vagy ha elég tagállamban szervezettek. */
function tickets(w: World, y: number, day: number): Ticket[] {
  const us = usOf(w), n = collegeAt(w, day).n, out: Ticket[] = [], ev: Record<PartyId, number> = {};
  for (let i = 0; i < us.st.length; i++) { const e = electors(w, i, day); if (e) for (const id of viable(w, i)) ev[id] = (ev[id] ?? 0) + e; }
  for (const p of live(us)) {
    if (p.only !== undefined) continue; const t = ticket(us, p.id, y);
    if (t && !isReal(t.p) && !isReal(t.vp)) out.push(mend(w, { pa: p.id, p: t.p, vp: t.vp }, y));
    else if (us.env.top.includes(p.id) || (ev[p.id] ?? 0) >= MINOR_EV * n) out.push({ pa: p.id, p: stand(w, p.id, 'P', y, 'a'), vp: stand(w, p.id, 'VP', y, 'a') });
  }
  return out;
}
function presCand(us: UsState, t: Ticket): VCand {
  const p = person(us, t.p)!, c: VCand = { pa: t.pa, v: Q_W * p.q - SCANDAL_W * (p.sc ?? 0) + (us.fed.pres.h === t.p ? PRES_INC : 0), pos: ownPos(p) };
  if (p.cu !== undefined) c.cu = p.cu; if (p.home !== undefined) c.home = p.home; return c;
}
interface PresCount { st: (VResult | null)[]; cd: Record<number, VResult[]>; cty: Float32Array; pv: number[]; to: number }
/** Az elnöki szavazatok számlálása egységenként; a rangsorolásos tagállamok a saját szabályuk szerint. Az országos arány az első preferenciákból áll. */
function countPres(w: World, C: readonly VCand[], y: number, day: number): PresCount {
  const us = usOf(w), at = us.st.map((_, i) => i).filter((i) => electors(w, i, day) > 0), ranked = C.length > 2 ? at.filter((i) => stRule(w, i, 'rcv') === 's') : [], plain = at.filter((i) => !ranked.includes(i));
  const by = at.filter((i) => stRule(w, i, 'ec.alloc') === 'd'), key = 'P@' + y, nat = C.length > 2 ? baseShare(w, 'us', C.map((c) => c.pa), 'pres') : undefined, run = (only: number[], sys: 'plur' | 'rcv'): NatResult => resolveNation(w, C, { kind: 'pres', sys, day, key, nat, only, cdFor: by.filter((i) => only.includes(i)), counties: true });
  const a = run(plain, 'plur'), b = ranked.length ? run(ranked, 'rcv') : null, st = a.st.slice(), cd = { ...a.cd }, cty = a.cty!;
  if (b) { for (const i of ranked) { st[i] = b.st[i]; if (b.cd?.[i]) cd[i] = b.cd[i]; } for (let i = 0; i < cty.length; i++) if (b.cty![i]) cty[i] = b.cty![i]; }
  // az országos menet a területeket kihagyja: a tagállamként felvett egység a saját számításával szavaz
  for (const i of at) if (!st[i]) st[i] = resolve(w, 'st:' + i, C, { kind: 'pres', sys: ranked.includes(i) ? 'rcv' : 'plur', day, nat, key: key + ':' + USPS[i] });
  const tot = C.map(() => 0); let N = 0, E = 0;
  for (const r of st) if (r) { (r.rounds?.[0] ?? r.s).forEach((v, i) => { tot[i] += v * r.n; }); N += r.n; if (r.to > 0) E += r.n / r.to; }
  return { st, cd, cty, pv: tot.map((v) => (N > 0 ? v / N : 0)), to: E > 0 ? N / E : 0 };
}
const marginOf = (s: readonly number[]): { a: number; b: number; m: number } => { const a = argmax(s); let b = -1; for (let i = 0; i < s.length; i++) if (i !== a && (b < 0 || s[i] > s[b])) b = i; return { a, b: b < 0 ? a : b, m: s[a] - (b < 0 ? 0 : s[b]) }; };
/** Újraszámlálás tárgya-e a tagállami eredmény: automatikus küszöb alatt mindig, kérhető újraszámlálásnál a különbség csökkenésével növekvő eséllyel. */
function contested(w: World, st: number, m: number, votes: number, y: number, day: number): boolean {
  const auto = String(stRule(w, st, 'recount.auto')), req = String(stRule(w, st, 'recount.req'));
  if (auto === 'm' ? m * 100 <= stNum(w, st, 'recount.pct') : auto === 'v' ? m * votes <= AUTO_VOTES : m === 0) return true;
  if (req === '0' || (req === 'm' && m * 100 > stNum(w, st, 'recount.req.pct'))) return false;
  return rngFor(usOf(w), 'recreq', `ec:${y}:${USPS[st]}`, day).f() < (req === 'x' ? 0.5 : 1) * dexp(-m / REQ_SCALE);
}
const topOf = (us: UsState, e: UsEcProcess, by: Record<PartyId, number>): PartyId[] => e.tk.map((t) => t.pa).filter((p) => (by[p] ?? 0) > 0).sort((a, b) => by[b] - by[a] || (e.pv[b] ?? 0) - (e.pv[a] ?? 0) || us.par.findIndex((x) => x.id === a) - us.par.findIndex((x) => x.id === b));
const npvMode = (w: World): boolean => fedRule(w, 'ec.mode') === 'npv';
/** A pillanatnyi állás szerinti győztes: elektori többség, illetve közvetlen választásnál a legtöbb szavazat; '' = nincs. */
function leader(w: World, e: UsEcProcess): PartyId { const us = usOf(w); if (npvMode(w)) return topOf(us, e, e.pv)[0] ?? ''; const a = topOf(us, e, e.ev)[0]; return a !== undefined && e.ev[a] >= collegeAt(w, w.day).need ? a : ''; }

function presidential(w: World, y: number, day: number, cyc: UsCycle): void {
  const us = usOf(w), x = ext(us), tk = tickets(w, y, day), C = tk.map((t) => presCand(us, t)), R = countPres(w, C, y, day), direct = npvMode(w), pact = compactAt(w, day), nat = argmax(R.pv);
  const e: UsEcProcess = { y, d: day, stg: 'count', tk, ev: {}, pv: {}, stv: [], why: [] }, sev: Record<number, Record<PartyId, number>> = {}, stm: number[] = [], rc: [number, PartyId, PartyId, number][] = [];
  tk.forEach((t, i) => { e.pv[t.pa] = r4(R.pv[i]); });
  const [A, B] = us.env.top, ia = tk.findIndex((t) => t.pa === A), ib = tk.findIndex((t) => t.pa === B);
  for (let i = 0; i < us.st.length; i++) {
    const r = R.st[i], ev = electors(w, i, day); if (!r) { e.stv.push(['', 0]); continue; }
    while (stm.length < i) stm.push(0); // a sorban előtte álló, nem szavazó egységek; rangsorolásnál az első preferenciák különbsége számít (az utolsó fordulóból valamelyik nagy párt hiányozhat)
    const q = marginOf(r.s); e.stv.push([tk[q.a].pa, r4(q.m)]);
    const f = r.rounds?.[0] ?? r.s, sa = f[ia] ?? 0, sb = f[ib] ?? 0; stm.push(sa + sb > 0 ? (sa - sb) / (sa + sb) : 0);
    if (direct) continue;
    const all = pact.on && pact.st.includes(i), a = all ? tk.map((_, k) => (k === nat ? ev : 0)) : allotElectors(String(stRule(w, i, 'ec.alloc')), ev, r.s, R.cd[i]?.map((z) => z.s)), row: Record<PartyId, number> = {};
    a.forEach((v, k) => { if (v) { inc(e.ev, tk[k].pa, v); row[tk[k].pa] = v; } }); if (Object.keys(row).length > 1) sev[i] = row;
    if (q.b !== q.a && contested(w, i, q.m, r.n, y, day)) rc.push([i, tk[q.a].pa, tk[q.b].pa, r4(q.m)]);
  }
  if (Object.keys(sev).length) e.sev = sev; if (rc.length) { e.disp = rc.map((v) => v[0]); x.rc = rc; } else delete x.rc; delete x.vp;
  us.el.ec = e; us.el.cm = encQ('el.cm', R.cty);
  const win = leader(w, e), o = topOf(us, e, direct ? e.pv : e.ev), pv = topOf(us, e, e.pv), c = collegeAt(w, day), t = win ? tk.find((z) => z.pa === win)! : undefined;
  if (pact.on && !direct) e.why.push(`a népszavazati megállapodás ${pact.st.length} tagja (${pact.ev} elektor) az országos szavazás győztesének adta az elektorait`);
  e.why.push(`országos szavazatarány: ${pv.slice(0, 2).map((p) => `${short(us, p)} ${pct(e.pv[p])}`).join(', ')}`, ...causes(w)); e.why.length = Math.min(e.why.length, CAPS.why);
  cyc.pv = { ...e.pv }; cyc.stm = encQ('cyc.stm', stm); cyc.to = r4(R.to); cyc.why = [...e.why]; if (!direct) cyc.ev = { ...e.ev }; if (t) cyc.pw = t.p;
  const score = direct ? pv.slice(0, 2).map((p) => `${short(us, p)} ${pct(e.pv[p])}`).join(', ') : o.map((p) => `${short(us, p)} ${e.ev[p]}`).join(', ');
  usLog(w, { k: 'elect.pres', lv: 'F', t: t ? `Elnökválasztás: az előzetes eredmény szerint {p0} (${short(us, win)}) győzött – ${direct ? 'szavazatok' : 'elektorok'}: ${score}.` : `Elnökválasztás: egyik jelölt sem érte el a szükséges ${c.need} elektort – ${score}.`, why: e.why, a: t ? [t.p] : [], p: o, fx: [`részvétel ${pct(R.to)} a szavazásra jogosultak arányában`] });
  count(w, 'ec.n'); if (win && pv[0] !== win) count(w, 'ec.split'); if (rc.length) count(w, 'ec.disp', rc.length);
}

// ---------------------------------------------------------------- az elektori lánc
/** A folyamatban lévő eljárás, ha az évhez tartozik és még nyitott. */
const running = (us: UsState, y: string): UsEcProcess | undefined => { const e = us.el.ec; return us.on === 1 && e && String(e.y) === y && e.stg !== 'done' ? e : undefined; };
/** Hitelesítés: a vitatott tagállamok újraszámlálása (kis számlálási hiba a különbségen), az elosztás javítása, a végleges tagállami eredmények. */
on('due:cert', 'elect-federal', (w, key, day) => {
  if (!key.startsWith('ec:')) return; const us = usOf(w), e = running(us, key.slice(3)); if (!e || e.stg !== 'count') return;
  const x = ext(us), pact = compactAt(w, e.d);
  for (const [st, a, b, m] of x.rc ?? []) {
    const n = m + rngFor(us, 'recount', `ec:${e.y}:${USPS[st]}`, day).n(0, RECOUNT_SD), turn = n < 0, k = Math.max(0, r4(Math.abs(n)));
    e.stv[st] = [turn ? b : a, k];
    if (turn) {
      count(w, 'ec.turn');
      if (!npvMode(w) && !(pact.on && pact.st.includes(st))) {
        const rule = String(stRule(w, st, 'ec.alloc')), ev = electors(w, st, e.d), mv = rule === 'w' ? ev : rule === 'd' ? Math.max(0, ev - (planAt(us, e.d).n[st] ?? 0)) : 0;
        if (mv) { inc(e.ev, a, -mv); inc(e.ev, b, mv); const row = e.sev?.[st]; if (row) { inc(row, a, -mv); inc(row, b, mv); if (Object.keys(row).length < 2) delete e.sev![st]; if (!Object.keys(e.sev!).length) delete e.sev; } else if (mv < ev) (e.sev ??= {})[st] = { [a]: ev - mv, [b]: mv }; }
      }
    }
    usLog(w, { k: 'elect.recount', lv: 'F', u: USPS[st], p: [turn ? b : a, turn ? a : b], t: turn ? `Az elnöki szavazatok újraszámlálása megfordította a tagállami eredményt: a győztes jelölt pártja ${short(us, b)}.` : `Az elnöki szavazatok újraszámlálása megerősítette a tagállami eredményt: a győztes jelölt pártja ${short(us, a)}.`, why: [`az előzetes különbség ${pct(m, 2)} volt`, `az újraszámlálás utáni különbség ${pct(k, 2)}`] });
  }
  e.stg = 'cert'; const c = cycleOf(us, e.y); if (c) sync(w, e, c);
  if (npvMode(w)) crown(w, e, leader(w, e));
});
/** Az összesítés elektori mezőinek és győztesének frissítése. */
function sync(w: World, e: UsEcProcess, c: UsCycle): void { if (!npvMode(w)) c.ev = { ...e.ev }; const p = e.win ?? leader(w, e), t = e.tk.find((z) => z.pa === p); if (t) c.pw = t.p; else delete c.pw; }
/** Az elektorok szavazása: hűtlen elektor csak elhanyagolható eséllyel (FAITHLESS). */
on('due:ecmeet', 'elect-federal', (w, key, day) => {
  const us = usOf(w), e = running(us, key); if (!e || e.stg !== 'cert') return;
  e.tk = e.tk.map((t) => ((e.ev[t.pa] ?? 0) > 0 ? mend(w, t, e.y) : t));
  let n = 0;
  if (!npvMode(w) && fedRule(w, 'ec.bind') === 'b') for (const pa of topOf(us, e, e.ev)) {
    const q = FAITHLESS * (1 + FAITH_DIS * (us.par.find((p) => p.id === pa)?.dis ?? 0)), r = rngFor(us, 'faithless', `${e.y}:${pa}`, day), N = e.ev[pa]; let k = 0; for (let i = 0; i < N; i++) if (r.f() < q) k++;
    if (k) { inc(e.ev, pa, -k); n += k; }
  }
  if (n) { e.faith = n; count(w, 'ec.faith', n); usLog(w, { k: 'elect.ec', lv: 'F', t: `Az elektorok szavazásán ${n} elektor eltért a tagállama eredményétől.`, why: [`a tagállami törvények nem minden elektort köteleznek; az eltérés esélye elektoronként ${pct(FAITHLESS, 2)} körüli`, `a szavazatok: ${topOf(us, e, e.ev).map((p) => `${short(us, p)} ${e.ev[p]}`).join(', ')}`] }); }
  e.stg = 'meet';
});
on('due:eccount', 'elect-federal', (w, key, day) => {
  const us = usOf(w), e = running(us, key); if (!e || e.stg !== 'meet') return;
  e.stg = 'jan6'; const win = leader(w, e), c = collegeAt(w, day);
  if (win) { crown(w, e, win); return; }
  e.stg = 'cont'; e.why = [`egyik jelölt sem kapta meg az elektori szavazatok többségét (szükséges: ${c.need}, összesen: ${c.n})`, ...e.why].slice(0, CAPS.why); count(w, 'ec.cont');
  usLog(w, { k: 'elect.ec', lv: 'F', wt: 1, p: topOf(us, e, e.ev), t: 'A Kongresszus összeszámlálta az elektori szavazatokat: nincs többség, az elnökről a Képviselőház dönt tagállamonként egy szavazattal.', why: [e.why[0], `elektorok: ${topOf(us, e, e.ev).map((p) => `${short(us, p)} ${e.ev[p]}`).join(', ')}`] });
  schedule(w, day, 'contingent', key);
});
/** A tag melyik esélyes pártjával szavaz: a sajátjával, a frakciójával, különben az irányban legközelebbivel (testületi szintű feltevés, egyéni szavazatot a modell nem tárol). */
function sides(us: UsState, p: PartyId | '', pid: Pid, among: readonly PartyId[]): PartyId {
  if (among.includes(p)) return p; const c = p === '' ? caucusOf(us, pid) : caucusWith(us, p); if (c && among.includes(c)) return c;
  const row = us.par.find((q) => q.id === p); if (!row) return ''; let best = '', d = Infinity; for (const id of among) { const v = dist(row.pos, partyRow(us, id).pos); if (v < d) { d = v; best = id; } } return best;
}
/** A kongresszusi döntés egy fordulója: a Képviselőház tagállamonként egy szavazattal az elnökről, a Szenátus az alelnökről. */
on('due:contingent', 'elect-federal', (w, key, day) => {
  const us = usOf(w), e = running(us, key), x = ext(us); if (!e || e.stg !== 'cont') return;
  const o = topOf(us, e, e.ev), top = o.slice(0, fedNum(w, 'ec.cont.top')), two = o.slice(0, fedNum(w, 'ec.cont.vp')), first = day <= ruleDate(fedRule(w, 'ec.count'), e.y + 1), inaug = inaugurationDay(w, e.y + 1);
  if (!x.vp && two.length) {
    const by: Record<string, number> = {}; for (const s of us.fed.sen) if (s.h) { const p = sides(us, s.p, s.h, two); if (p) inc(by, p); }
    const need = majorityOf(us.fed.sen.length), a = two.find((p) => (by[p] ?? 0) >= need) ?? (!first && two.every((p) => (by[p] ?? 0) === by[two[0]]) && rngFor(us, 'contvp', key, day).f() < TIE_MOVE ? two[(e.pv[two[1]] ?? 0) > (e.pv[two[0]] ?? 0) ? 1 : 0] : undefined);
    if (a !== undefined) { x.vp = a; const t = e.tk.find((z) => z.pa === a)!; seatVp(w, e, t); usLog(w, { k: 'elect.ec', lv: 'F', a: [t.vp], p: [a], t: `A Szenátus {p0} (${short(us, a)}) alelnökké választásáról döntött.`, why: [`szenátori szavazatok: ${two.map((p) => `${short(us, p)} ${by[p] ?? 0}`).join(', ')} (szükséges: ${need})`] }); }
  }
  const votes: Record<string, number> = {}; let states = 0, split = 0; const back: PartyId[] = [];
  us.st.forEach((u, st) => {
    if (u.k !== 'state') return; states++; const n: Record<string, number> = {}; for (const s of us.fed.hou) if (s.st === st && s.h) { const p = sides(us, s.p, s.h, top); if (p) inc(n, p); }
    let hi = 0; for (const p of keys(n)) hi = Math.max(hi, n[p]); const tie = top.filter((p) => hi > 0 && n[p] === hi);
    let v: PartyId = tie.length === 1 ? tie[0] : ''; const r = rngFor(us, 'contingent', `${key}:${u.id}`, day);
    if (!v && tie.length && !first && r.f() < TIE_MOVE) v = tie.includes(e.stv[st][0]) ? e.stv[st][0] : tie[0];
    back.push(v); if (v) inc(votes, v); else split++;
  });
  // a legkevesebb küldöttség mögötte álló harmadik jelölt támogatói a következő fordulóktól a két esélyes közelebbikéhez mozdulnak
  const rank = top.slice().sort((a, b) => (votes[b] ?? 0) - (votes[a] ?? 0) || top.indexOf(a) - top.indexOf(b)), need = majorityOf(states);
  if (!first && rank.length > 2 && (votes[rank[0]] ?? 0) < need) { let i = 0; us.st.forEach((u) => { if (u.k !== 'state') return; const v = back[i++]; if (v === rank[2] && rngFor(us, 'contthird', `${key}:${u.id}`, day).f() < THIRD_MOVE) { const q = nearest(us, v, rank.slice(0, 2)); inc(votes, v, -1); inc(votes, q); } }); }
  count(w, 'ec.ballot'); const why = [`tagállami küldöttségek: ${rank.map((p) => `${short(us, p)} ${votes[p] ?? 0}`).join(', ')}, megosztott ${split} (szükséges: ${need})`], win = rank.find((p) => (votes[p] ?? 0) >= need);
  if (win) { e.why = [...why, ...e.why].slice(0, CAPS.why); crown(w, e, win, why); return; }
  if (first) usLog(w, { k: 'elect.ec', lv: 'F', p: rank, t: 'A Képviselőház első fordulójában egyik elnökjelölt sem kapta meg a tagállamok többségét.', why });
  if (day + BALLOT_GAP < inaug) { schedule(w, day + BALLOT_GAP, 'contingent', key); return; }
  // a beiktatás napja után is folytatódhat a választás, amíg a következő elnökválasztás új eljárást nem nyit; addig a sorrend szerinti ügyvezető elnök szolgál (executive.ts)
  schedule(w, Math.max(inaug, lateBallot(day)), 'contingent', key); if (day >= inaug) return;
  usLog(w, { k: 'elect.ec', lv: 'F', wt: 1, p: rank, t: 'A Képviselőház a beiktatás napjáig nem választott elnököt; a tisztség betöltése az alkotmányos sorrend dolga.', why }); note(w, 'crisis', 'ec:' + key);
});
const nearest = (us: UsState, p: PartyId, among: readonly PartyId[]): PartyId => { let b = among[0], d = Infinity; for (const q of among) { const v = dist(partyRow(us, p).pos, partyRow(us, q).pos); if (v < d) { d = v; b = q; } } return b; };
/** A megválasztott újra elérhető a hivatal betöltésére (a közélettől időközben visszavonult kitalált győztes visszatér). */
const ready = (w: World, pid: Pid): void => { const p = person(usOf(w), pid); if (p && p.out !== undefined) comeback(w, pid); };
function seatVp(w: World, e: UsEcProcess, t: Ticket): void {
  const us = usOf(w); ready(w, t.vp); station(w, t.vp, us.fed.vp.h === t.vp ? 'R' : 'E', 'VP');
  elect(w, { d: Math.max(w.day, inaugurationDay(w, e.y + 1)), of: 'VP', h: t.vp, p: t.pa, by: 'el', src: 'sim' });
}
/** Az eljárás lezárása: a győztes pár a megválasztottak közé kerül, a vesztes jelöltek állomást kapnak. `how`: kongresszusi döntésnél a szavazás. */
function crown(w: World, e: UsEcProcess, pa: PartyId, how?: string[]): void {
  const us = usOf(w), x = ext(us), i = e.tk.findIndex((t) => t.pa === pa); if (i < 0) throw new Error('elnökválasztás: a győztes pártnak nincs jelöltpárja');
  e.tk[i] = mend(w, e.tk[i], e.y); const t = e.tk[i], again = us.fed.pres.h === t.p;
  e.win = pa; e.stg = 'done'; ready(w, t.p); station(w, t.p, again ? 'R' : 'E', 'P');
  elect(w, { d: Math.max(w.day, inaugurationDay(w, e.y + 1)), of: 'P', h: t.p, p: pa, by: 'el', src: 'sim' });
  if (!how) seatVp(w, e, t);
  for (const l of e.tk) if (l !== t) { if (alive(us, l.p)) station(w, l.p, 'D', 'P'); if (alive(us, l.vp) && x.vp !== l.pa) station(w, l.vp, 'D', 'VP'); }
  const c = cycleOf(us, e.y), n = collegeAt(w, w.day); if (c) sync(w, e, c);
  const why = how ?? (npvMode(w) ? [`közvetlen választás: országos szavazataránya ${pct(e.pv[pa])}`] : [`${e.ev[pa]} elektori szavazat (szükséges: ${n.need}, összesen: ${n.n})`, `országos szavazataránya ${pct(e.pv[pa])}`]);
  usLog(w, { k: 'elect.ec', lv: 'F', a: [t.p, t.vp], p: [pa], t: how ? `A Képviselőház {p0} (${short(us, pa)}) elnökké választásáról döntött.` : `Hivatalossá vált az elnökválasztás eredménye: {p0} a megválasztott elnök, {p1} a megválasztott alelnök (${short(us, pa)}).`, why });
  delete x.rc; note(w, 'elected', 'P');
}

// ================================================================ a Kongresszus választása
/** Egy kongresszusi hely eredménye az összesítéshez. `sh`: arányok pártonként, `n`: szavazatok, `ran`: indult a hivatalban lévő, `won`: nyert, `was`: a hely korábbi pártja, `wait`: az eredmény még nem végleges. */
interface Out { of: OfficeKey; p: PartyId; m: number; sh: [PartyId, number][]; n: number; ran: boolean; won: boolean; was: PartyId; unc: boolean; wait?: boolean; same?: boolean }
/** A képviselőházi hely legutóbb talált sorszáma (tagállam × 100 + körzet szerint): csak kiindulópont, minden olvasásnál ellenőrzött, így világok között is használható. */
const AT = new Uint16Array(56 * 100);
function houseSeat(us: UsState, st: number, d: number): UsSeat | undefined {
  const H = us.fed.hou, k = st * 100 + d, s = H[AT[k]]; if (s && s.st === st && s.d === d) return s;
  for (let i = 0; i < H.length; i++) if (H[i].st === st && H[i].d === d) { if (d < 100) AT[k] = i; return H[i]; } return undefined;
}
const seatOf = (us: UsState, of: OfficeKey): UsSeat | UsSenSeat | undefined => { const r = parseOffice(of); return r.k === 'H' ? houseSeat(us, r.st, r.i) : r.k === 'S' ? us.fed.sen.find((s) => s.st === r.st && s.cl === r.i) : r.k === 'D' ? us.fed.del.find((s) => s.st === r.st) : undefined; };
const partyCode = (us: UsState, p: PartyId | ''): string => (p === '' ? IND : p === UNKNOWN ? '?' : chOf(us, p));

/** Eredmény követett versenyből: végleges (`res`) vagy a második fordulóra, újraszámlálásra váró verseny vezető jelöltjével. */
function fromRace(w: World, r: UsRace, res: UsResult | null, was: PartyId, kind: 'pres' | 'mid'): Out {
  const g = r.c.filter((c) => c.g !== undefined && c.g > 0).sort((a, b) => b.g! - a.g! || (a.p < b.p ? -1 : 1)), sh: [PartyId, number][] = [], ran = r.c.some((c) => c.inc && c.out === undefined);
  for (const c of g) { const o = sh.find((q) => q[0] === c.pa); if (o) o[1] += c.g!; else sh.push([c.pa, c.g!]); }
  const list = sh.length ? sh : res?.sh ?? [], to = res?.to ?? baseline(w, r.u, usOf(w).env.top, kind).to;
  return { of: r.of, p: res ? res.wp : g[0]?.pa ?? was, m: res ? res.m : g.length > 1 ? g[0].g! - g[1].g! : 1, sh: list, n: electorate(w, r.u) * to, ran: ran || res?.inc === 'w' || res?.inc === 'l', won: res?.inc === 'w', was, unc: (g.length || res?.sh.length || 1) < 2, ...(res ? {} : { wait: true }) };
}
/** A választás napjának eldöntött követett versenye: a race.ts dönt, a lezárt eredményt azonnal érvényesíti. */
function runRace(w: World, r: UsRace, was: PartyId, kind: 'pres' | 'mid'): Out { const res = decide(w, r, 'gen'), o = fromRace(w, r, res, was, kind); if (res) conclude(w, r, res); return o; }
/**
 * Kongresszusi hely eldöntése követett verseny nélkül: a jelöltállításra képes pártok névtelen jelöltjei, a hivatalban lévő kis többletével.
 * Csak tartalék (betelt versenykeret): a szenátusi, a küldötti és az időközi helyekhez rendesen követett verseny tartozik. `d`: a hivatalba lépés napja.
 */
function bare(w: World, of: OfficeKey, day: number, d: number, kind: 'pres' | 'mid' | 'sp'): Out {
  const us = usOf(w), st = parseOffice(of).st, h = holder(us, of)!, u = unitFor(of, kind === 'sp'), runs = !!h.h && h.h !== UNKNOWN && incumbentRuns(w, of, day, kind === 'sp').runs, ids = viable(w, st).slice(0, 4); if (runs && !ids.includes(h.p)) ids.push(h.p); if (!ids.length) ids.push(...us.env.top);
  const v = resolve(w, u, ids.map((pa) => ({ pa, v: runs && pa === h.p ? INC_BARE : 0 })), { kind, sys: 'plur', day, key: raceId(of, day, kind === 'sp') }), q = marginOf(v.s), p = ids[q.a], hold = runs && p === h.p; let pid = h.h;
  if (hold) station(w, pid, h.by === 'app' ? 'E' : 'R', of, h.by === 'app' ? Math.round(q.m * 1000) : undefined);
  else { if (runs) station(w, pid, 'D', of); pid = promote(w, latentKey(of, yearOf(day)), { st, party: p, cu: drawCurrent(us, st, p, rngFor(us, 'bare', of, day).f()) }).id; station(w, pid, 'E', of, Math.round(q.m * 1000)); }
  elect(w, { d, of, h: pid, p, by: 'el', src: 'sim', m: r4(q.m) }); note(w, 'elected', of);
  return { of, p, m: q.m, sh: ids.map((x, i): [PartyId, number] => [x, v.s[i]]), n: v.n, ran: runs, won: hold, was: h.p, unc: ids.length < 2 };
}

interface Row { of: OfficeKey; st: number; at?: OfficeKey }
/** A Képviselőház tömegesen eldöntött helyei: a race.ts `batch` eredményének érvényesítése (`settle`). `at`: a hivatalban lévő mostani helye (új beosztásnál eltérhet; összevont körzetben az induló betöltőé). */
function houseBatch(w: World, L: readonly Row[], day: number, kind: 'pres' | 'mid'): Out[] {
  const us = usOf(w), was = L.map((x) => (x.at ? holder(us, x.at) : null)), seats: BatchSeat[] = L.map((x, i) => { const h = was[i]; return { of: x.of, u: unitFor(x.of), ch: h?.h ? partyCode(us, h.p) : EMPTY, y: h?.h ? yearOf(h.since - 90) : 0, o: '?', ...(x.at ? { at: x.at } : {}) }; });
  const B = batch(w, seats, { day, kind, partisan: true }), minor = new Map<number, [PartyId, number][]>(), ids = live(us).filter((p) => p.only === undefined).map((p) => p.id), [A, Z] = us.env.top;
  const small = (st: number): [PartyId, number][] => { let m = minor.get(st); if (!m) { const s = baseline(w, 'st:' + st, ids, kind).s; m = ids.map((p, i): [PartyId, number] => [p, r4(MINOR_KEEP * s[i])]).filter((q) => q[0] !== A && q[0] !== Z && q[1] > 0); minor.set(st, m); } return m; };
  return L.map((x, i) => {
    const b = B[i], h = was[i], p = b.ch === IND ? '' : idAt(us, b.ch) ?? A, hold = b.k === 'hold', unc = b.m >= 1, ran = b.ran === 1; let sh: [PartyId, number][] = [[p, 1]];
    if (!unc) { const s = small(x.st).filter((q) => q[0] !== p); let r = 1; for (const q of s) r -= q[1]; sh = [[p, (r * (1 + b.m)) / 2], [p === A ? Z : A, (r * (1 - b.m)) / 2], ...s]; }
    settle(w, seats[i], b, day);
    return { of: x.of, p, m: b.m, sh, n: electorate(w, seats[i].u) * baseline(w, seats[i].u, us.env.top, kind).to, ran, won: hold, was: h?.p ?? '', unc, same: x.at === x.of };
  });
}

function house(w: World, y: number, day: number, kind: 'pres' | 'mid', cyc: UsCycle): void {
  const us = usOf(w), plan = planAt(us, day), S: Row[] = [], O = new Map<OfficeKey, Out>(), rest: Row[] = [], before = tallyFed(us, 'H'), old = lastBefore(us, day)?.h;
  for (let st = 0; st < us.st.length; st++) if (us.st[st].k === 'state') for (let k = 1; k <= (plan.n[st] ?? 0); k++) { const of = OF.house(st, k), at = heirAt(w, of, day); S.push(at !== undefined && seatOf(us, at) ? { of, st, at } : { of, st }); }
  for (const s of S) { const r = raceById(us, raceId(s.of, day)); if (r && r.stg !== 'done') O.set(s.of, { ...runRace(w, r, s.at ? holder(us, s.at)?.p ?? '' : '', kind), same: s.at === s.of }); else rest.push(s); }
  for (const o of houseBatch(w, rest, day, kind)) O.set(o.of, o);
  const L = S.map((s) => O.get(s.of)!), h: Record<string, number> = {}, v: Record<string, number> = {}, I = (cyc.inc ??= [0, 0, 0, 0]), F = (cyc.fl ??= [0, 0, 0, 0]), x = ext(us), top = us.env.top; let N = 0, openN = 0, close = 0, unc = 0;
  for (const o of L) {
    inc(h, o.p); N += o.n; for (const [p, q] of o.sh) v[p] = (v[p] ?? 0) + q * o.n;
    if (o.ran) I[0]++; else openN++; if (o.won) I[1]++; if (o.unc) unc++; else if (o.m < CLOSE) close++; if (o.same && o.was !== o.p) F[0]++;
    if (o.wait) (x.wait ??= {})[o.of] = o.ran ? [o.p, o.was, 1] : [o.p, o.was];
  }
  const hv: Record<PartyId, number> = {}; for (const p of keys(v)) { const q = r4(v[p] / N); if (q > 0) hv[p] = q; }
  const Z = (x.sz ??= []); if (Z.at(-1)?.[1] !== S.length) Z.push([y, S.length]); if (Z.length > 12) Z.shift();
  cyc.h = h; cyc.hv = hv; cyc.open = openN; cyc.close = close; cyc.unc = unc; cyc.enp = r4(enp(keys(hv).map((p) => hv[p])));
  if (kind === 'mid') { let E = 0; for (const s of S) E += electorate(w, unitFor(s.of)); cyc.to = r4(N / E); }
  const m = L.map((o) => { let a = 0, b = 0; for (const [p, q] of o.sh) { if (p === top[0]) a += q; else if (p === top[1]) b += q; } return a + b > 0 ? a - b : 0; }); us.el.hm = [...(us.el.hm ?? []), { y, m: encQ('el.hm', m) }].slice(-2);
  const pres = us.fed.pres.p, was = (p: PartyId): number => old?.[p] ?? (before.seats[p] ?? 0) + (before.vacBy[p] ?? 0), why = causes(w);
  if (kind === 'mid' && pres && us.fed.pres.h) { x.ml = { y, p: pres, d: (h[pres] ?? 0) - was(pres) }; count(w, 'mid.n'); count(w, 'mid.seats', x.ml.d); }
  count(w, 'flip.house', F[0]); if (!cyc.why) cyc.why = why;
  const ord = keys(h).sort((a, b) => h[b] - h[a] || (a < b ? -1 : 1)), [p1, p2] = top;
  usLog(w, { k: 'elect.house', lv: 'F', p: ord, t: `Képviselőházi választás (${L.length} hely): ${ord.map((p) => `${short(us, p)} ${h[p]}`).join(', ')}.`, why: [`országos szavazatarány: ${short(us, p1)} ${pct(hv[p1] ?? 0)}, ${short(us, p2)} ${pct(hv[p2] ?? 0)}`, ...why].slice(0, CAPS.why), fx: [`pártot váltó helyek száma: ${F[0]}`, ...(x.ml?.y === y ? [`az elnök pártjának helyváltozása: ${signed(x.ml.d, 0)}`] : []), `újraválasztott hivatalban lévők: ${I[1]} az induló ${I[0]} közül`] });
}
const lastBefore = (us: UsState, day: number): UsCycle | undefined => { for (let i = us.el.hist.length - 1; i >= 0; i--) if (us.el.hist[i].h && us.el.hist[i].d < day) return us.el.hist[i]; return undefined; };

function senate(w: World, y: number, day: number, kind: 'pres' | 'mid', cyc: UsCycle): void {
  const us = usOf(w), d = congressStart(w, y + 1), s: Record<string, number> = {}, I = (cyc.inc ??= [0, 0, 0, 0]), F = (cyc.fl ??= [0, 0, 0, 0]), x = ext(us), cl = new Set<number>(); let n = 0;
  for (const c of [1, 2, 3]) { const one = us.fed.sen.find((q) => q.cl === c); if (one && nextRegular(w, OF.sen(one.st, c), day - 1) === day) cl.add(c); }
  for (const q of [...us.fed.sen]) {
    const of = OF.sen(q.st, q.cl), sp = !cl.has(q.cl) && q.sp === day; if (!cl.has(q.cl) && !sp) { inc(s, q.p === UNKNOWN ? '' : q.p); continue; }
    const r = raceById(us, raceId(of, day, sp)), was = q.p, o = r && r.stg !== 'done' ? runRace(w, r, was, kind) : bare(w, of, day, d, sp ? 'sp' : kind); n++;
    inc(s, o.p); if (o.ran) I[2]++; if (o.won) I[3]++; if (o.p !== was) F[1]++; if (o.wait) (x.wait ??= {})[of] = o.ran ? [o.p, was, 1] : [o.p, was]; if (sp) count(w, 'special.fed');
  }
  cyc.s = s; count(w, 'flip.senate', F[1]); const ord = keys(s).sort((a, b) => s[b] - s[a] || (a < b ? -1 : 1));
  if (n) usLog(w, { k: 'elect.senate', lv: 'F', p: ord.filter((p) => !!p), t: `Szenátusi választás (${n} hely): a Szenátus új összetétele ${ord.map((p) => `${short(us, p)} ${s[p]}`).join(', ')}.`, why: causes(w), fx: [`pártot váltó helyek száma: ${F[1]}`, `újraválasztott hivatalban lévők: ${I[3]} az induló ${I[2]} közül`] });
}
/** A küldöttek rendes és az erre a napra kiírt időközi választása (a négyéves ciklusú állandó biztosé félidőben). */
function delegatesUp(w: World, y: number, day: number, kind: 'pres' | 'mid'): void {
  for (const q of [...usOf(w).fed.del]) {
    const of = OF.del(q.st), reg = nextRegular(w, of, day - 1) === day, sp = !reg && q.sp === day; if (!reg && !sp) continue; const r = raceById(usOf(w), raceId(of, day, sp)); if (sp) count(w, 'special.fed');
    if (r && r.stg !== 'done') runRace(w, r, q.p, kind); else bare(w, of, day, sp ? Math.min(day + 14, nextTerm(w, of, day)) : congressStart(w, y + 1), sp ? 'sp' : kind);
  }
}
/** Választ-e a Képviselőház, illetve bármelyik kongresszusi hely a megadott napon (a képviselőházi ciklus minden helyre közös). */
const houseOn = (w: World, day: number): boolean => { const s = usOf(w).fed.hou[0]; return !!s && nextRegular(w, OF.house(s.st, s.d), day - 1) === day; };
const congressOn = (w: World, day: number): boolean => {
  const us = usOf(w); if (houseOn(w, day)) return true; for (const c of [1, 2, 3]) { const s = us.fed.sen.find((q) => q.cl === c); if (s && nextRegular(w, OF.sen(s.st, c), day - 1) === day) return true; }
  return us.fed.del.some((s) => nextRegular(w, OF.del(s.st), day - 1) === day) || (evenGen(day) && [...us.fed.sen, ...us.fed.del, ...us.fed.hou].some((s) => s.sp === day));
};
/** A páros évi választási napra kiírt képviselőházi időközi választások, ha a Képviselőház aznap nem választ (hosszabb ciklus esetén; ezekhez nincs külön `special` tétel). */
function houseSpecials(w: World, day: number, kind: 'pres' | 'mid'): void {
  for (const q of [...usOf(w).fed.hou]) if (q.sp === day && evenGen(day)) { const of = OF.house(q.st, q.d), r = raceById(usOf(w), raceId(of, day, true)); count(w, 'special.fed'); if (r && r.stg !== 'done') runRace(w, r, q.p, kind); else bare(w, of, day, Math.min(day + 14, nextTerm(w, of, day)), 'sp'); }
}

on('due:gen', 'elect-federal', (w, key, day) => {
  const us = usOf(w), y = yearOf(day); if (key !== String(y)) return;
  if (us.on !== 1) return; // felfüggesztett szövetségi rétegnél a választás elmarad, összesítés sem készül róla
  const pres = isPresYear(w, y), cong = congressOn(w, day), cyc = cycleFor(w, y, day, pres ? 'pres' : y % 2 === 0 ? 'mid' : 'odd'), kind = pres ? 'pres' : 'mid';
  if (cong) delete ext(us).wait;
  if (pres) presidential(w, y, day, cyc);
  if (!cong) return;
  senate(w, y, day, kind, cyc); if (!houseOn(w, day)) { delegatesUp(w, y, day, kind); houseSpecials(w, day, kind); return; }
  house(w, y, day, kind, cyc); delegatesUp(w, y, day, kind);
  elect(w, { d: congressStart(w, y + 1), of: OF.bodyCong, h: '', p: '', by: 'el', src: 'sim' });
});
/** A választás napján még nyitott verseny végeredménye: az összesítés javítása. */
on('elected', 'elect-federal', (w, key) => {
  const us = usOf(w), W = us.x?.['elect-federal']?.wait, v = W?.[key]; if (!W || !v) return;
  const res = [...us.el.res].reverse().find((r) => r.of === key), c = lastBefore(us, w.day + 1); delete W[key]; if (!Object.keys(W).length) delete ext(us).wait; if (!res || !c) return;
  const sen = key[0] === 'S', o = sen ? c.s : c.h, i = sen ? 1 : 0; if (o && res.wp !== v[0]) {
    inc(o, v[0], -1); inc(o, res.wp); const L = ext(us).ml, d = L && !sen && L.y === c.y ? (res.wp === L.p ? 1 : 0) - (v[0] === L.p ? 1 : 0) : 0; if (L && d) { L.d += d; count(w, 'mid.seats', d); } // az elnök pártjának helyváltozása is a végeredményt követi
  }
  if (c.fl) c.fl[i] += (res.wp !== v[1] ? 1 : 0) - (v[0] !== v[1] ? 1 : 0); if (c.inc && res.inc === 'w') c.inc[2 * i + 1]++; if (c.inc && res.inc !== 'o' && !v[2]) c.inc[2 * i]++; // az eldöntésig kinevezett jelölt már hivatalban lévőként nyer vagy veszít
});

// ================================================================ megüresedések, időközi választások, kinevezések
const onOrAfter = (d: number, wd: number): number => d + ((wd - weekday(d) + 7) % 7);
/** A közeli novemberi választási napra igazítás, különben a következő kedd. */
function snap(d: number): number { const e = electionDay(yearOf(d)); return Math.abs(d - e) <= SNAP ? e : onOrAfter(d, 2); }
/** A képviselői vagy küldötti hely időközi választásának napja; 0 = a rendes választásig betöltetlen marad. */
function houseSpecial(w: World, of: OfficeKey, from: number): number { const r = rngFor(usOf(w), 'special', of, from), d = snap(from + SP_MIN + r.int(0, SP_VAR)), g = nextRegular(w, of, from); return g > 0 && d > g - SP_LAST ? 0 : d; }
/** A szenátusi hely időközi választásának napja a tagállami szabály szerint: a következő általános választás (`a`) vagy előrehozott választás (`x`, `s`); 0 = a hely rendes választása hamarabb jön. */
function senateSpecial(w: World, of: OfficeKey, st: number, from: number): number {
  const us = usOf(w), rule = vacRule(w, st, from), reg = nextRegular(w, of, from); let g = electionDay(yearOf(from) + (yearOf(from) % 2)); if (g - from < SEN_LEAD) g = electionDay(yearOf(g) + 2);
  if (rule !== 'a') { const d = snap(from + SP_MIN + 25 + rngFor(us, 'special', of, from).int(0, SP_VAR)); if (d < g - SNAP) g = d; }
  return reg > 0 && reg - SP_LAST < g ? 0 : g;
}
/** A betöltés módja: `a` kinevezés a következő általános választásig, `x` kinevezés és előrehozott választás, `s` csak választás. Az újonnan felvett tagállam első szenátorait választják (modellfeltevés a korábbi felvételek alapján). */
const vacRule = (w: World, st: number, from: number): string => (from - usOf(w).st[st].adm < 400 ? 's' : String(stRule(w, st, 'sen.vac')));
const evenGen = (d: number): boolean => { const y = yearOf(d); return y % 2 === 0 && d === electionDay(y); };
/** Folyik-e a hely időközi versenye. */
const spRace = (us: UsState, of: OfficeKey, day: number): UsRace | undefined => raceById(us, raceId(of, day, true));
/** Egy kongresszusi hely rendezése: üres helyre időközi választás és (ahol a szabály engedi) kinevezés; a kiírt időközi választáshoz naptári tétel és verseny. */
function tend(w: World, of: OfficeKey): void {
  const us = usOf(w), s = seatOf(us, of), x = ext(us); if (!s) { delete x.ap[of]; return; }
  const sen = 'cl' in s, r = parseOffice(of), nx = electOf(us, of);
  if (!s.h && !nx) {
    // a lezajlott, de betöltő nélkül maradt időközi választás után új kiírás kell (a megválasztott a hivatalba lépés előtt kiesett)
    if (s.sp !== undefined && s.sp < w.day - 100 && !(spRace(us, of, s.sp)?.stg !== undefined && spRace(us, of, s.sp)!.stg !== 'done')) setSpecial(w, of, 0);
    if (s.sp === undefined) { const d = sen ? senateSpecial(w, of, r.st, w.day) : houseSpecial(w, of, w.day); if (d) setSpecial(w, of, d); }
    if (sen && x.ap[of] === undefined && vacRule(w, r.st, s.vac ?? w.day) !== 's') x.ap[of] = w.day + APP_MIN + rngFor(us, 'appday', of, w.day).int(0, APP_VAR);
  } else if (x.ap[of] !== undefined) delete x.ap[of];
  const d = s.sp; if (d === undefined || d < w.day || nx?.by === 'el') return;
  if (!evenGen(d)) schedule(w, d, 'special', of);
  if (x.ap[of] !== undefined || (nx && nx.d >= w.day) || d - w.day > OPEN_AHEAD || d === w.day || spRace(us, of, d)) return;
  open(w, of, d, { sp: 1, force: 1 });
}
const tendAll = (w: World): void => { const us = usOf(w); if (us.on !== 1) return; for (const s of [...us.fed.hou, ...us.fed.del, ...us.fed.sen]) if (!s.h || s.sp !== undefined) tend(w, 'cl' in s ? OF.sen(s.st, s.cl) : us.fed.del.includes(s) ? OF.del(s.st) : OF.house(s.st, s.d)); };
/** A kormányzói kinevezés: kitalált személy a tagállami pálya alsóbb fokairól; a párt a kormányzóé, ahol a szabály megköti, az előd pártja. */
function appoint(w: World, of: OfficeKey): void {
  const us = usOf(w), x = ext(us), s = seatOf(us, of), st = parseOffice(of).st, g = us.st[st]?.off.G; if (!s || s.h || electOf(us, of)) { delete x.ap[of]; return; }
  if (!g?.h) { x.ap[of] = w.day + 7; return; } // a kinevezőre várni kell
  const bound = String(stRule(w, st, 'sen.vac.party')) !== '0', known = (p: PartyId): boolean => !!us.par.find((q) => q.id === p && q.end === undefined), pa = bound && (s.p === '' || known(s.p)) ? s.p : known(g.p) ? g.p : known(s.p) ? s.p : us.env.top[0];
  const kept = (pid: Pid): boolean => { const p = person(us, pid); return !!p && !isReal(pid) && p.dead === undefined && p.out === undefined && p.of !== 'P' && p.of !== 'VP' && p.of !== OF.st('G', st) && !(p.of ?? '').startsWith('S:') && !us.nx.some((e) => e.h === pid) && !p.me; };
  const pid = emerge(w, of, pa, 1, w.day).find(kept) ?? create(w, { st, party: pa, key: `${of}@app${w.day}`, ...(pa ? { cu: drawCurrent(us, st, pa, rngFor(us, 'appcu', of, w.day).f()) } : {}) })!.id;
  const sp = s.sp; delete x.ap[of]; count(w, 'sen.app');
  seat(w, of, pid, pa, { by: 'app', src: 'sim', why: [`a megüresedett helyre a kormányzó hivatala nevezett ki betöltőt ${int(w.day - (s.vac ?? w.day))} nappal a megüresedés után`, bound ? 'a tagállami szabály az előd pártjához köti a kinevezést' : `a kinevezés a kormányzó pártja (${short(us, g.p)}) szerint történt`, sp ? `az időközi választásig hátralévő napok száma: ${int(sp - w.day)}` : 'a megbízatás a hely rendes választásáig tart'] });
}
on('day', 'elect-federal', (w) => { const x = usOf(w).x?.['elect-federal']; if (!x) return; for (const of of Object.keys(x.ap).length ? keys(x.ap) : []) if (x.ap[of] <= w.day && usOf(w).on === 1) appoint(w, of); });
on('due:special', 'elect-federal', (w, key, day) => {
  const k = key.slice(0, 2); if (k !== 'H:' && k !== 'D:' && k !== 'S:') return; const us = usOf(w), s = seatOf(us, key); if (us.on !== 1 || !s || s.sp !== day || electOf(us, key)?.by === 'el') return;
  const r = spRace(us, key, day), d = Math.min(day + 14, Math.max(day + 1, nextTerm(w, key, day))); count(w, 'special.fed');
  if (r && r.stg !== 'done') { const res = decide(w, r, 'gen'); if (res) conclude(w, r, res); return; }
  bare(w, key, day, d, 'sp');
});
/** A hely következő rendes ciklusának kezdete (az időközi választás győztese legkésőbb addig lép hivatalba). */
const nextTerm = (w: World, of: OfficeKey, day: number): number => { const g = nextRegular(w, of, day); return g > 0 ? termStart(w, of, g) : day + 14; };
on('seated', 'elect-federal', (w, key) => {
  const us = usOf(w); if (us.on !== 1) return; if (key === 'B:cong') { tendAll(w); return; }
  const k = key.slice(0, 2); if (k === 'H:' || k === 'D:' || k === 'S:') tend(w, key);
});

// ================================================================ naptár
/** Az évben tartott szövetségi választás és az elnökválasztási év eljárási napjai. A már elmúlt napok kimaradnak. */
function plan(w: World, day: number): void {
  const us = usOf(w), y0 = yearOf(day), put = (d: number, k: 'gen' | 'cert' | 'ecmeet' | 'eccount', key: string): void => { if (d > w.day && d <= w.day + AHEAD) schedule(w, d, k, key); };
  for (let y = y0 - 1; y <= y0 + 3; y++) {
    const pres = isPresYear(w, y); if (y % 2 === 0 || pres || congressOn(w, electionDay(y))) put(electionDay(y), 'gen', String(y));
    if (!pres || (y < y0 && us.el.ec?.y !== y)) continue;
    const meet = ruleDate(fedRule(w, 'ec.meet'), y); put(meet - fedNum(w, 'ec.cert'), 'cert', 'ec:' + y); put(meet, 'ecmeet', String(y)); put(ruleDate(fedRule(w, 'ec.count'), y + 1), 'eccount', String(y));
  }
}
/** A küldötti helyek versenye: a race.ts részletezettségi szabálya nem sorolja fel őket, ezért az idei rendes választásukat ez a modul nyitja meg. */
function openDelegates(w: World, day: number): void {
  const us = usOf(w), e = electionDay(yearOf(day)); if (us.on !== 1 || e <= day) return;
  for (const s of us.fed.del) { const of = OF.del(s.st); if (nextRegular(w, of, day) === e && !raceById(us, raceId(of, e)) && !raceOf(us, of)) open(w, of, e, { force: 1 }); }
}
on('init', 'elect-federal', (w) => { ext(usOf(w)).sz = [[yearOf(w.day), usOf(w).fed.hou.length]]; plan(w, w.day); tendAll(w); });
on('load', 'elect-federal', (w) => { ext(usOf(w)); });
on('rule', 'elect-federal', (w, key) => { if (usOf(w).x?.['elect-federal'] && /^-1:(house\.term|senate\.term|pres\.term)$/.test(key)) { plan(w, w.day); openDelegates(w, w.day); } });
on('year', 'elect-federal', (w, _key, day) => { plan(w, day); tendAll(w); openDelegates(w, day); });

// ================================================================ ellenőrzők
checker('elect-federal:college', (w, us, bad) => {
  if (us.on !== 1 || !us.geo.cen) return; const e = us.el.ec, c = college(w); let s = 0; for (const u of us.st) if (u.k === 'state') s += u.ev; const now = s + fedNum(w, 'ec.dc');
  if (!us.geo.nx && c.n !== now) bad(`az elektori kollégium létszáma ${c.n}, a tagállamok szerint ${now}`);
  if (!e) return; const y = String(e.y), has = (k: string, key: string): boolean => us.el.cal.some((d) => d[1] === k && d[2] === key);
  if (e.stg !== 'done' && w.day < inaugurationDay(w, e.y + 1) && Object.keys(e.ev).length) { let t = e.faith ?? 0; for (const p of Object.keys(e.ev)) t += e.ev[p]; if (t !== collegeAt(w, w.day).n) bad(`az elosztott elektorok összege ${t}, a kollégium létszáma ${collegeAt(w, w.day).n}`); }
  for (const t of e.tk) { if (isReal(t.p) || isReal(t.vp)) bad('valós személy az elnöki jelöltpárok között'); if (us.par.every((p) => p.id !== t.pa)) bad('ismeretlen párt jelöltpárja: ' + t.pa); }
  if (e.stv.length !== us.st.length) bad('a tagállami elnöki eredmények száma hibás');
  if (e.stg === 'count' && !has('cert', 'ec:' + y)) bad('a hitelesítés nincs a naptárban'); if (e.stg === 'cert' && !has('ecmeet', y)) bad('az elektorok szavazása nincs a naptárban');
  if (e.stg === 'meet' && !has('eccount', y)) bad('az elektori szavazatok összeszámlálása nincs a naptárban'); if (e.stg === 'jan6') bad('az összeszámlálás félbemaradt');
  if (e.stg === 'cont' && !has('contingent', y)) bad('a kongresszusi döntés következő fordulója nincs a naptárban');
  if (e.stg === 'done' && !e.win) bad('lezárt elnökválasztás győztes nélkül');
});
checker('elect-federal:cycles', (w, us, bad) => {
  const H = us.el.hist; if (H.length > CAPS.hist) bad(`${H.length} választási összesítés (korlát: ${CAPS.hist})`);
  for (let i = 1; i < H.length; i++) if (H[i].d <= H[i - 1].d) bad('az összesítések sora nem rendezett');
  const sum = (o: Record<string, number>): number => { let s = 0; for (const k of Object.keys(o)) s += o[k]; return s; }, c = lastBefore(us, w.day + 1); if (!c || !c.h || !c.s) return;
  // minden összesítés a saját választásán érvényes létszám szerint: a Képviselőház mérete szabályváltozással vagy új tagállam felvételével idővel módosulhat
  const Z = us.x?.['elect-federal']?.sz ?? []; for (const x of H) { let size = 0; for (const [y, n] of Z) if (y <= x.y || !size) size = n; if (x.h && size && sum(x.h) !== size) { bad(`${x.y}: ${sum(x.h)} képviselőházi hely az összesítésben (a választáskor érvényes létszám ${size})`); break; } }
  // a hivatalba lépésig a választáskor érvényes beosztás és szenátusi létszám szerint
  if (w.day < congressStart(w, c.y + 1)) { const n = planAt(us, c.d).n.reduce((a, b) => a + b, 0); if (sum(c.h) !== n) bad(`${c.y}: ${sum(c.h)} képviselőházi hely az összesítésben (várt: ${n})`); if (sum(c.s) !== us.fed.sen.length) bad(`${c.y}: ${sum(c.s)} szenátusi hely az összesítésben (várt: ${us.fed.sen.length})`); }
  if (c.hv && Math.abs(sum(c.hv) - 1) > 0.02) bad(`${c.y}: a képviselőházi szavazatarányok összege ${sum(c.hv)}`); if (c.pv && Math.abs(sum(c.pv) - 1) > 0.02) bad(`${c.y}: az elnöki szavazatarányok összege ${sum(c.pv)}`);
  if (c.inc && (c.inc[1] > c.inc[0] || c.inc[3] > c.inc[2])) bad(`${c.y}: több újraválasztott, mint induló`);
});
checker('elect-federal:gen', (w, us, bad) => {
  if (!us.x?.['elect-federal'] || us.on !== 1) return;
  // a következő páros évi választási nap a naptárban áll, és a legutóbbi szavazás után minden soron volt helynek van megválasztottja vagy nyitott második fordulója, újraszámlálása
  const y0 = yearOf(w.day); for (let y = y0; y <= y0 + 2; y++) { const d = electionDay(y); if (y % 2 || d <= w.day || d > Math.max(us.at.y, us.d0) + AHEAD) continue; if (!us.el.cal.some((c) => c[0] === d && c[1] === 'gen' && c[2] === String(y))) bad(`hiányzó szövetségi választási nap a naptárban: ${y}`); break; }
  const e = us.el.hist.at(-1); if (e && e.k !== 'odd' && e.k !== 'sp' && e.s && w.day >= e.d && w.day < congressStart(w, e.y + 1)) {
    const due = new Set(us.nx.map((x) => x.of)), open = new Set(us.el.races.filter((r) => r.stg === 'run' || r.stg === 'rec').map((r) => r.of)), P = planAt(us, e.d), see = (of: OfficeKey): void => { if (!due.has(of) && !open.has(of)) bad(`${of}: a ${e.y}. évi választás után nincs megválasztott`); };
    if (e.h) us.st.forEach((u, st) => { if (u.k === 'state') for (let k = 1; k <= (P.n[st] ?? 0); k++) see(OF.house(st, k)); }); for (const s of us.fed.sen) { const of = OF.sen(s.st, s.cl); if (nextRegular(w, of, e.d - 1) === e.d) see(of); }
  }
  const at = new Map<Pid, OfficeKey>(); for (const x of us.nx) { if (!x.h || x.h === UNKNOWN || isReal(x.h)) continue; const o = at.get(x.h); if (o !== undefined && o !== x.of) bad(`${x.h}: két tisztségre megválasztva (${o}, ${x.of})`); at.set(x.h, x.of); }
  const ec = us.el.ec, c = ec ? cycleOf(us, ec.y) : undefined; if (ec && c?.ev && c.d === ec.d && ec.stg !== 'done' && !ec.faith) for (const p of new Set([...Object.keys(ec.ev), ...Object.keys(c.ev)])) if ((ec.ev[p] ?? 0) !== (c.ev[p] ?? 0)) { bad(`${ec.y}: az összesítés elektorai (${p}: ${c.ev[p] ?? 0}) eltérnek az eljáráséitól (${ec.ev[p] ?? 0})`); break; }
  if (us.el.cm && us.el.cm.length !== COLS['el.cm'].w * countyCols().st.length) bad(`a megyei elnöki eredmények oszlopának hossza ${us.el.cm.length}`);
  for (const h of us.el.hm ?? []) { const x = cycleOf(us, h.y), n = x?.h ? Object.values(x.h).reduce((a, b) => a + b, 0) : 0; if (n && h.m.length !== COLS['el.hm'].w * n) bad(`${h.y}: a képviselőházi eredmények oszlopának hossza ${h.m.length}`); }
  for (const x of H4(us)) bad(`${x.y}: a kormányzók összege ${Object.values(x.gov!).reduce((a, b) => a + b, 0)}`);
});
/** Összesítések, amelyekben a kormányzók száma meghaladja a tagállamokét. */
const H4 = (us: UsState): UsCycle[] => { const n = us.st.filter((u) => u.k === 'state').length; return us.el.hist.filter((c) => c.gov && Object.values(c.gov).reduce((a, b) => a + b, 0) > n); };
checker('elect-federal:vacancies', (w, us, bad) => {
  const x = us.x?.['elect-federal']; if (us.on !== 1 || !x) return;
  for (const of of Object.keys(x.ap)) { const s = seatOf(us, of); if (!s || !('cl' in s)) bad('kinevezés nem létező szenátusi helyre: ' + of); else if (s.h) bad('kinevezés betöltött szenátusi helyre: ' + of); if (x.ap[of] < w.day - 1) bad('elmaradt szenátori kinevezés: ' + of); }
  for (const s of us.fed.sen) {
    const of = OF.sen(s.st, s.cl); if (!s.h && x.ap[of] === undefined && s.sp === undefined && !electOf(us, of) && nextRegular(w, of, w.day - FILL) > w.day + 400) bad('rendezetlen megüresedett szenátusi hely: ' + of);
    if (s.app && isReal(s.h) && s.since > us.d0 + 3) bad('szimulált kinevezés valós személlyel: ' + of);
  }
  for (const s of [...us.fed.sen, ...us.fed.hou, ...us.fed.del]) if (s.sp !== undefined && s.sp > w.day && !evenGen(s.sp)) { const of = 'cl' in s ? OF.sen(s.st, s.cl) : us.fed.del.includes(s) ? OF.del(s.st) : OF.house(s.st, s.d); if (electOf(us, of)?.by !== 'el' && !us.el.cal.some((d) => d[0] === s.sp && d[1] === 'special' && d[2] === of)) bad('a kiírt időközi választás nincs a naptárban: ' + of); }
});
const FILL = 60;
