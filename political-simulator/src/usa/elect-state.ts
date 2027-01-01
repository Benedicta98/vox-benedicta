/**
 * Tagállami választások: kormányzók és a többi, egész tagállamra szóló tisztség (névvel követett versenyek, illetve a `so` oszlop tömegesen), a törvényhozások helyei
 * (tömegesen, helyenként: race.ts batch – a felsőházak lépcsőzetes megújulásával, többmandátumos körzetekkel), időközi választások, visszahívási szavazások (csak kitalált tisztségviselő ellen),
 * a páratlan évi választások (pl. New Jersey, Virginia), és a területek saját választásai.
 * A megválasztott törvényhozás a megalakulás napján lép hivatalba (seats.ts: electChamber); a kormányzók a tagállam szabálya szerinti napon.
 * Nebraska törvényhozása pártonkívüli: a helyek jele `~`, az egységes kormányzás számításából kimarad.
 *
 * Írt mezők: `us.st[].leg[].up`; az `us.el.hist` tagállami mezői (`gov`, `ch`, `tri`, `fl[2..3]`).
 * Események: `init`, `year` (naptár), `due:gen`, `due:special` (tagállami kulcsok), `seated` (megüresedések a tagállami tisztségekben).
 *
 * Kiegészítések a szerződéshez:
 *  - Saját kiegészítő állapot: `us.x['elect-state'].rc` – a kiírt visszahívási szavazások tisztségkulcs szerint (tagállamonként legfeljebb egy).
 *  - További események: `load` (a hiányzó `up` pótlása), `week` (visszahívási kezdeményezés, negyedévente egyszer), `elected` (`G:` kulcs: a közös jelöléssel választott helyettes és az összesítés),
 *    `rule` (a választási rendet érintő szabályváltozás), `due:term` `app:<ÁL>` kulccsal (a kinevezett tisztségviselők megbízatása a kormányzó ciklusával zárul; a seats.ts csak az üres kulcsot kezeli).
 *  - `due:special` kulcsok: `SU:`/`SL:` a megüresedett törvényhozási hely betöltése (időközi választás vagy kinevezés a `leg.vac` szabály szerint), `G:` visszahívási szavazás,
 *    más tagállami tisztség: a rendes választása nem az általános választás napjára esik (rules.ts, pl. a tavasszal választott tanügyi vezető).
 *  - A tisztségek választási rendjét, a ciklusokat, a leszámolás módját kizárólag a rules.ts adja; ez a modul tagállamot név szerint nem különböztet meg.
 */
import type { PartyId, World } from '../world/types.ts';
import { UNKNOWN, VACANT, type OfficeKey, type Pid, type UsChamber, type UsCycle, type UsRace, type UsState } from './types.ts';
import { dayOf } from '../core/calendar.ts';
import { EMPTY, IND, NODATA, NONPART, chOf, idAt, tally } from './cols.ts';
import { clamp, clamp01, encYear, keys, rngFor, usOf, yearAt, yearOf } from './util.ts';
import { OF, STATEWIDE, STATEWIDE_SO, USPS, kindOf, parseOffice, stOf } from './office.ts';
import { count, int, isReal, num, pct, personEvent, usLog, WHY } from './log.ts';
import { on } from './hooks.ts';
import { checker } from './check.ts';
import { nextDue, schedule, unschedule } from './calendar.ts';
import { electionDay, nextRegular, officeKind, raceRules, stNum, stRule, termStart } from './rules.ts';
import { chamber, elect, electChamber, electOf, exists, holder, nextInLine, officeOf, putSeat, seat, station, stations, vacate, type Holder } from './seats.ts';
import { create, isFict, isLatent, latentKey, partyOf, person, persons, promote } from './people.ts';
import { drawCurrent, label, live, majors, orgOf, statePos } from './parties.ts';
import { lean, questionYes } from './voters.ts';
import { batch, conclude, decide, defeat, emerge, incumbentRuns, originSign, raceOf, settle, type BatchOut, type BatchSeat, seatLeft } from './race.ts';
import { cycleFor, isPresYear } from './elect-federal.ts';

/** Kiírt visszahívási szavazás: a kezdeményezés és a szavazás napja, az érintett kitalált tisztségviselő, az okok. */
interface Recall { d0: number; due: number; h: Pid; why: string[] }
declare module './types.ts' { interface UsExt { 'elect-state'?: { rc: Record<OfficeKey, Recall>; /** a játékos kormányzó kinevezésére váró tisztségek határideje */ gv?: Record<OfficeKey, number> } } }

/** Egy tömörített oszlop jelkódjai, illetve vissza (a tömeges átírás így jelenként nem foglal új szöveget). Az oszlopok minden jele ASCII (cols.ts, types.ts: PCH). */
const TO = new TextEncoder(), FROM = new TextDecoder();
export const codes = (s: string): Uint8Array => TO.encode(s);
export const text = (a: Uint8Array): string => (a.length > 256 ? FROM.decode(a) : String.fromCharCode.apply(null, a as unknown as number[]));

type Ch = 'U' | 'L';
type StKind = 'G' | 'LG' | 'AG' | 'SS' | 'TR' | 'AU' | 'SP';
const KINDS: readonly StKind[] = [...STATEWIDE, ...STATEWIDE_SO];
const isPackedKind = (k: string): boolean => (STATEWIDE_SO as readonly string[]).includes(k);
const isLeg = (k: string): k is 'SU' | 'SL' => k === 'SU' || k === 'SL';
const chOfKind = (k: string): Ch => (k === 'SU' ? 'U' : 'L');
const ext = (us: UsState): { rc: Record<OfficeKey, Recall>; gv?: Record<OfficeKey, number> } => ((us.x ??= {})['elect-state'] ??= { rc: {} });

// ---------------------------------------------------------------- modellfeltevések (hangolt állandók)
/** A naptár legfeljebb ennyi nappal előre készül (26 hónap; types.ts: UsElections.cal). */
const AHEAD = 791;
/**
 * Megüresedett törvényhozási hely betöltésének ideje napokban: időközi választás, illetve kinevezés. Modellfeltevés: az adatcsomag a határidőt nem közli (a `leg.vac` cellák sem igazoltak);
 * mérce: az időközi választásokat jellemzően 2–5 hónapon belül tartják, a kinevezések néhány hét alatt megtörténnek.
 */
const SPECIAL_DAYS = 120, APPOINT_DAYS = 40;
/** Ha a hely rendes választása ennél közelebb van, a hely addig betöltetlen marad (modellfeltevés; mérce: a tagállami törvények jellemzően a ciklus utolsó hónapjaiban mellőzik az időközi választást). */
const SKIP_DAYS = 150;
/** Ennyi nappal a megválasztott utód hivatalba lépése előtt a megüresedett (nem kormányzói) tisztségre nem készül ideiglenes kinevezés (modellfeltevés, dokumentált mérce nincs). */
const BRIDGE_DAYS = 90;
/** Annak esélye, hogy a kinevezett (kitalált) tisztségviselő a kormányzó ciklusváltásakor marad: ugyanaz a kormányzó, illetve új kormányzó mellett (modellfeltevés, dokumentált mérce nincs). */
const KEEP_SAME = 0.75, KEEP_NEW = 0.12;
/**
 * Visszahívás. `RC_RATE`: a szavazás kiírásának éves esélye teljes elégedetlenség és az átlagosnál erősebb ellenzéki szervezet mellett; `RC_AP`: a megítélés, amely alatt elégedetlenség gyűlik, `RC_SPAN` az a
 * sáv, amelyen teljes lesz; `RC_SC`: a (kitalált) botrány súlyának szorzója. Modellfeltevés; mérce: az ezt lehetővé tevő mintegy húsz tagállamban a XX. század eleje óta négy-öt kormányzó ellen
 * került sor szavazásra vagy annak kiírására (tagállamonként és évente kb. 0,2–0,3%; közismert adat, az adatcsomag nem tartalmazza).
 * Mért érték: 9 pontos szórású tagállami megítélés mellett kb. 0,2–0,25%; amíg a hivatal megítélése (`us.st[].ap`, states.ts) állandó 50, ennek a töredéke.
 */
const RC_RATE = 0.2, RC_AP = 46, RC_SPAN = 22, RC_SC = 0.6;
/** A szavazás ennyi nappal a kezdeményezés elfogadása után; a ciklus első `RC_FROM` napjában és a rendes választás előtti `RC_TO` napban nem indítható (modellfeltevés; mérce: a tagállami törvények jellemző várakozási és tilalmi ideje). */
const RC_DAYS = 90, RC_FROM = 180, RC_TO = 300;
/**
 * A visszahívás támogatottsága: `RC_BASE` 50-es megítélésnél, pontonként `RC_SLOPE`, a botrány súlyával `RC_SCY`. Modellfeltevés; mérce: a három XXI. századi kormányzói szavazás (kb. 25, 50 és 55 körüli
 * megítélés mellett 55%, 47%, illetve 38% támogatta a visszahívást; közismert adat, az adatcsomag nem tartalmazza).
 */
const RC_BASE = 0.46, RC_SLOPE = 0.0055, RC_SCY = 0.12;

// ---------------------------------------------------------------- választási rend
/** Választ-e a tagállam a megadott évben kormányzót, illetve a megadott kamara mely helyei újulnak meg (helysorszámok). */
export function governorUp(w: World, st: number, y: number): boolean { const d = nextRegular(w, OF.st('G', st), dayOf(y, 1, 1) - 1); return d > 0 && yearOf(d) === y; }

interface Up { seats: number[]; day: number }
/**
 * Egy kamara rendje adott szabályértékek mellett csak az adatcsomag körzeteitől függ: a tételben minden, a rendet meghatározó szabályérték szerepel, így az eredmény világok között is megőrizhető.
 * `up`: évenként a soron lévő helyek; `from`, `to`: helyenként a legutóbb kérdezett nap és az utána következő rendes választás (a kettő közé eső napokra ugyanaz a válasz).
 */
interface Order { n: number; term: number | string; stg: number | string; uni: number | string; up: Map<number, Up>; from: Int32Array; to: Int32Array }
/** Kamaránként (tagállam × 2 + a kamara fajtája) az eddig látott szabályértékek rendje. */
const ORDERS: Order[][] = [];
/** A csoportokban választó kamarák rendjének kódjai (az adatcsomag `leg.*.stagger` értékei). */
const staggered = (stg: number | string): boolean => stg === 'h' || String(stg) === '244';
function orderOf(w: World, st: number, k: Ch, n: number): Order {
  const u = k === 'U', term = stRule(w, st, u ? 'leg.u.term' : 'leg.l.term'), stg = stRule(w, st, u ? 'leg.u.stagger' : 'leg.l.stagger'), uni = stRule(w, st, 'leg.uni'), L = (ORDERS[2 * st + (u ? 0 : 1)] ??= []);
  for (const o of L) if (o.n === n && o.term === term && o.stg === stg && o.uni === uni) return o;
  if (L.length >= 8) L.length = 0;
  const o: Order = { n, term, stg, uni, up: new Map(), from: new Int32Array(n), to: new Int32Array(n) }; L.push(o); return o;
}
function upAt(w: World, st: number, k: Ch, y: number): Up {
  const us = usOf(w), c = chamber(us, st, k); if (!c) return { seats: [], day: 0 };
  const N = orderOf(w, st, k, c.n), hit = N.up.get(y); if (hit) return hit;
  const a = dayOf(y, 1, 1) - 1, out: Up = { seats: [], day: 0 };
  // ahol a szabály nem lépcsőzetes, minden hely egyszerre választ: egyetlen hely rendje az egész kamaráé (a tests/usa-elect-state.test.ts helyenként ellenőrzi)
  if (!staggered(N.stg)) { const d = nextRegular(w, OF.leg(st, k, 0), a); if (d > 0 && yearOf(d) === y) { out.day = d; for (let i = 0; i < c.n; i++) out.seats.push(i); } }
  else {
    const of = keysOf(st, k, c.n).of, end = dayOf(y + 1, 1, 1);
    for (let i = 0; i < c.n; i++) { let d = N.to[i]; if (!(d > a && N.from[i] <= a)) { d = nextRegular(w, of[i], a); if (d > 0) { N.from[i] = a; N.to[i] = d; } } if (d > 0 && d < end) { out.seats.push(i); out.day = d; } }
  }
  if (N.up.size > 40) N.up.clear();
  N.up.set(y, out); return out;
}
export function seatsUp(w: World, st: number, k: 'U' | 'L', y: number): number[] { return upAt(w, st, k, y).seats.slice(); }
/** A kamara következő rendes választásának napja a megadott nap után (0 = nincs). */
function nextChamber(w: World, st: number, k: Ch, after: number): number { const y0 = yearOf(after); for (let y = y0; y <= y0 + 10; y++) { const d = upAt(w, st, k, y).day; if (d > after) return d; } return 0; }
/** Az egész tagállamra szóló, önálló szavazással betöltött tisztségek, amelyeknek a rendes választása a megadott napra esik. A közös jelöléssel választott helyettes a kormányzóval együtt dől el, ezért kimarad. */
function officesOn(w: World, st: number, day: number): OfficeKey[] {
  const us = usOf(w), out: OfficeKey[] = [];
  for (const k of KINDS) { const of = OF.st(k, st); if (!exists(us, of) || (k === 'LG' && joint(w, st)) || officeKind(w, of) !== 'el') continue; if (nextRegular(w, of, day - 1) === day) out.push(of); }
  return out;
}
/** A kormányzóhelyettest a kormányzóval közös jelöléssel választják. */
const joint = (w: World, st: number): boolean => stRule(w, st, 'gov.lg.elect') === 'j' && officeKind(w, OF.st('LG', st)) === 'el';
const legsOn = (w: World, st: number, y: number, day: number): boolean => usOf(w).st[st].leg.some((c) => upAt(w, st, c.k, y).day === day);
/** Választ-e bármelyik egység a megadott évben (a megőrzött kamarai rendek előbb, mert olcsóbbak). */
const anyState = (w: World, y: number): boolean => { const S = usOf(w).st, day = electionDay(y); return S.some((_, st) => legsOn(w, st, y, day)) || S.some((_, st) => officesOn(w, st, day).length > 0); };
/** A tagállam általános választásának napja a megadott évben (0 = abban az évben nincs). A tagállami tisztségek rendes választását jelenti; szövetségi versenyek nem számítanak. */
export function stateElectionDay(w: World, st: number, y: number): number {
  const us = usOf(w), day = electionDay(y); if (!us.st[st]) return 0;
  return legsOn(w, st, y, day) || officesOn(w, st, day).length > 0 ? day : 0;
}

/** A naptár felvétele 26 hónapra előre: a páratlan évek általános választási napjai, és a nem ekkorra eső rendes választások. A páros évek `gen` tételét az elect-federal.ts ütemezi. */
function plan(w: World): void {
  const us = usOf(w), y0 = yearOf(w.day);
  for (let y = y0; y <= y0 + 3; y++) {
    const d = electionDay(y); if (y % 2 === 0 || d <= w.day || d > w.day + AHEAD) continue;
    if (anyState(w, y)) schedule(w, d, 'gen', String(y));
  }
  us.st.forEach((_, st) => {
    for (const k of KINDS) {
      const of = OF.st(k, st); if (!exists(us, of) || officeKind(w, of) !== 'el') continue;
      const d = nextRegular(w, of, w.day); if (d > 0 && d <= w.day + AHEAD && d !== electionDay(yearOf(d))) schedule(w, d, 'special', of);
    }
  });
}
/** `keep`: a még előttünk álló nap érvényes marad (a rendet csak szabályváltozás módosítja, azt a `rule` kezelő teljesen újraszámolja). */
function setUps(w: World, st: number, keep = false): void { for (const c of usOf(w).st[st].leg) if (!keep || !(c.up > w.day)) c.up = nextChamber(w, st, c.k, w.day); }

// ---------------------------------------------------------------- személyek
/** A valóban élő párt azonosítója, különben a tagállam erősebb tömbjének pártja (a nem dokumentált pártú betöltő után is párt kerül a helyre). */
function partyOr(w: World, st: number, p: PartyId | '' | null | undefined): PartyId | '' {
  const us = usOf(w); if (p === '' || (p && live(us).some((x) => x.id === p))) return p;
  const [a, b] = majors(us); return lean(w, 'st:' + st) >= 0 ? a.id : b.id;
}
/** A más tisztségre már megválasztott vagy döntés előtt álló jelöltek: új tisztségre nem választhatók ki. */
function busy(us: UsState): Set<Pid> {
  const s = new Set<Pid>(); for (const e of us.nx) if (e.h) s.add(e.h);
  for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (c.out === undefined) s.add(c.p);
  for (const n of us.el.nom) if (n.stg !== 'done') for (const c of n.c) if (c.out === undefined) s.add(c.p);
  if (us.el.ec && us.el.ec.stg !== 'done') for (const t of us.el.ec.tk) { s.add(t.p); s.add(t.vp); }
  return s;
}
/**
 * Új kitalált tisztségviselő: a pályalépcső alsóbb fokairól (race.ts: emerge), ennek híján a közéleten kívülről. Valós személy soha nem lehet. A sorsolás kulcsa a tisztség és a nap.
 */
function fresh(w: World, of: OfficeKey, party: PartyId | '', day: number, cu?: string): Pid {
  const us = usOf(w), st = parseOffice(of).st;
  for (const pid of emerge(w, of, party, 1, day)) { const p = person(us, pid); if (isFict(pid) && p && p.p === party && p.dead === undefined && p.out === undefined && !p.me && officeOf(us, pid) !== of) return pid; } // a foglalt (jelölt, megválasztott) személyeket a race.ts kihagyja
  const c = cu ?? (party ? drawCurrent(us, st, party, rngFor(us, 'stcur', of, day).f()) : '');
  return create(w, { st, party, key: `${of}@${day}`, ...(c && c !== '.' ? { cu: c } : {}) })!.id;
}
/** Egy tárolt azonosító választott tisztségben is használható alakja (lappangóból tárolt személy lesz). */
const stored = (w: World, pid: Pid, st: number, party: PartyId | ''): Pid => (isLatent(pid) ? promote(w, pid, { st, party }).id : pid);

// ---------------------------------------------------------------- egész tagállamra szóló tisztségek
const chOfParty = (us: UsState, p: PartyId | ''): string => (p === UNKNOWN ? NODATA : p === NONPART ? NONPART : p === '' ? IND : chOf(us, p));
const voteKind = (w: World, y: number, day: number): 'pres' | 'mid' | 'odd' => (day !== electionDay(y) || y % 2 ? 'odd' : isPresYear(w, y) ? 'pres' : 'mid');
function batchSeat(us: UsState, of: OfficeKey, h: Holder, open = false): BatchSeat {
  const s: BatchSeat = { of, u: 'st:' + parseOffice(of).st, ch: h.h ? chOfParty(us, h.p) : EMPTY, y: h.h && h.h !== UNKNOWN && h.since ? yearOf(h.since) : 0, o: NODATA }; if (open) s.open = true; return s;
}
/**
 * Tömegesen eldőlt tagállami tisztség következményei. A névvel követett tisztséget a race.ts `settle` vezeti át (állomások, tárolttá váló győztes, `elected` értesítés); a tömörített helyekre
 * (`so`) itt kerül a hivatalban lévő vagy a lappangó győztes a megválasztottak közé, a hivatalba lépés napjával.
 */
function applyOffice(w: World, s: BatchSeat, x: BatchOut, day: number): void {
  const us = usOf(w), of = s.of, r = parseOffice(of), h = holder(us, of)!;
  if (!isPackedKind(r.k)) {
    const to = partyOr(w, r.st, x.ch === IND ? '' : idAt(us, x.ch)); if (h.h && h.p !== UNKNOWN && to !== h.p && x.k !== 'hold') flipLog(w, of, h.p, to, x.m);
    settle(w, s, x, day); return;
  }
  const keep = x.k === 'hold' && h.h !== VACANT && h.h !== UNKNOWN, p: PartyId | '' = keep ? h.p : x.ch === NONPART || x.ch === 'A' || x.ch === 'B' ? NONPART : partyOr(w, r.st, x.ch === IND ? '' : idAt(us, x.ch));
  if (!h.lat && h.h && h.h !== UNKNOWN) { if (keep) { station(w, h.h, 'R', of, undefined, day); } else if (x.ran === 1) defeat(w, h.h, of, x, day, h.p === NONPART ? '' : h.p); }
  elect(w, { d: termStart(w, of, day), of, h: keep ? h.h : latentKey(of, yearOf(day)), p, by: 'el', src: 'sim', m: x.m }); count(w, `race.n.${r.k}`); if (x.k === 'flip') count(w, `race.flip.${r.k}`);
}
const pn = (us: UsState, p: PartyId | ''): string => label(us, p).n;
function flipLog(w: World, of: OfficeKey, from: PartyId | '', to: PartyId | '', m: number): void {
  const us = usOf(w), st = parseOffice(of).st;
  usLog(w, { k: kindOf(of) === 'G' ? 'st.gov' : 'st.off', lv: 'S', u: USPS[st], o: [of], p: [from, to], t: `{o0}: a tisztség a következő ciklusra más párthoz kerül (${pn(us, from)} → ${pn(us, to)}).`, why: [`a győztes előnye ${pct(m)}`, `a tagállam várható különbsége névtelen jelöltekkel ${pct(Math.abs(lean(w, 'st:' + st)))} (${lean(w, 'st:' + st) >= 0 ? pn(us, us.env.top[0]) : pn(us, us.env.top[1])} javára)`] });
}
/** A megadott napon választó tisztségek eldöntése: a követett versenyek a race.ts döntésével, a többi tömegesen (pártjelöléses és pártjelölés nélküli csoportban). */
function voteOffices(w: World, list: readonly OfficeKey[], day: number): void {
  const us = usOf(w), y = yearOf(day), rest: OfficeKey[] = [];
  for (const of of list) {
    const r = raceOf(us, of);
    if (!r || r.day !== day || r.sp) { if (!us.el.races.some((q) => q.of === of && q.day === day && q.stg === 'done')) rest.push(of); continue; } // a már korábban lezárt verseny eredménye áll
    const res = decide(w, r, 'gen'); if (res) conclude(w, r, res);
  }
  if (!rest.length) return;
  const no = busy(us), kind = voteKind(w, y, day), par = rest.map((of) => raceRules(w, of).partisan);
  for (const part of [true, false]) {
    const own = rest.filter((_, i) => par[i] === part); if (!own.length) continue;
    const S = own.map((of) => { const h = holder(us, of)!; return batchSeat(us, of, h, !h.h || no.has(h.h) || (isFict(h.h) && seatLeft(w, of))); }), out = batch(w, S, { day, kind, partisan: part });
    S.forEach((x, i) => applyOffice(w, x, out[i], day));
  }
}
/**
 * Lezárult kormányzóválasztás: a közös jelöléssel választott helyettes megválasztása és a választási nap összesítésének frissítése.
 * A hivatalban lévő helyettes a kormányzója újraválasztási kísérletében indul újra (valós személynél a zárt eseménylista szabályai szerint); új kormányzóval új, kitalált társ kerül a jelölésre.
 */
function governorDecided(w: World, st: number): void {
  const us = usOf(w), G = OF.st('G', st), e = electOf(us, G); if (!e || e.src !== 'sim' || !e.h || nextDue(us, 'term', 'app:' + USPS[st]) === e.d) return; // a naptári tétel jelzi, hogy ez az eredmény már feldolgozott
  const was = holder(us, G)!, c = lastHist(us, w.day), LG = OF.st('LG', st);
  if (joint(w, st) && exists(us, LG)) ticket(w, st, e.h, e.p, e.d, was, e.m);
  schedule(w, e.d, 'term', 'app:' + USPS[st]);
  if (c && us.st[st].k === 'state' && was.h && was.p !== UNKNOWN && was.p !== e.p) { flips(c)[2]++; count(w, 'flip.gov'); }
  if (c && w.day !== c.d) refresh(w, c); // a választás napján a `due:gen` kezelő az összes aznapi döntés után egyszer számol
}
function ticket(w: World, st: number, gov: Pid, party: PartyId | '', d: number, was: Holder, m?: number): void {
  const us = usOf(w), LG = OF.st('LG', st), h = holder(us, LG)!, day = w.day, hasH = h.h !== VACANT && h.h !== UNKNOWN && h.h !== gov && !us.nx.some((e) => e.h === h.h && e.of !== LG) && !us.el.races.some((r) => r.stg !== 'done' && r.of !== LG && r.c.some((c) => c.p === h.h && c.out === undefined));
  // a helyettes akkor indult újra, ha a kormányzója is rajta volt a szavazólapon: újraválasztották, vagy az általános választáson maradt alul (a már felvett állomása szerint; az előválasztás vesztesével a helyettes sem szerepelt)
  const near = day - lastGeneral(day) <= 85; // az állomás napja a választás közelében (második forduló, újraszámlálás után is) érvényes
  const govRan = was.h !== VACANT && was.h !== UNKNOWN && (was.h === gov || stations(us, was.h).some((s) => s[1] === 'D' && s[2] === OF.st('G', st) && s[0] >= lastGeneral(day))), runs = hasH && govRan && h.p === was.p && incumbentRuns(w, LG, day).runs, stays = runs && was.h === gov && h.p === party;
  if (stays) { if (near) station(w, h.h, 'R', LG); elect(w, { d, of: LG, h: h.h, p: h.p, by: 'el', src: 'sim', ...(m === undefined ? {} : { m }) }); return; }
  if (runs && near && was.h !== gov) defeat(w, h.h, LG, { k: 'flip', m: m ?? 0 }, day, h.p);
  const pid = fresh(w, LG, party, day); station(w, pid, 'E', LG, m === undefined ? undefined : Math.round(m * 1000));
  elect(w, { d, of: LG, h: pid, p: party, by: 'el', src: 'sim', ...(m === undefined ? {} : { m }) });
}
const lastGeneral = (day: number): number => { const y = yearOf(day), d = electionDay(y); return d <= day ? d : electionDay(y - 1); };
on('elected', 'elect-state', (w, key) => { if (key.startsWith('G:')) governorDecided(w, stOf(key.slice(2))); else if (key.startsWith('SU:') || key.startsWith('SL:')) legDecided(w, key); });

// ---------------------------------------------------------------- a választási nap összesítése
/** A második forduló és az újraszámlálás ennyi napon belül lezárul: eddig egészül ki a választási nap összesítése. */
const LATE = 120;
function lastHist(us: UsState, day: number): UsCycle | undefined { for (let i = us.el.hist.length - 1; i >= 0; i--) { const c = us.el.hist[i]; if (c.k !== 'sp' && c.d <= day) return day - c.d <= LATE ? c : undefined; } return undefined; }
function flips(c: UsCycle): number[] { const f = c.fl ?? []; while (f.length < 4) f.push(0); return (c.fl = f); }
/** A többséget adó párt egy összetételben (a betöltött helyek több mint fele; seats.ts-szel egyező szabály). */
const majority = (us: UsState, col: string): PartyId[] => ahead(tally(us, col));
function ahead(t: ReturnType<typeof tally>): PartyId[] { const n = t.n - t.vacant; if (n > 0 && t.np === n) return [NONPART]; for (const id of keys(t.seats)) if (2 * t.seats[id] > n) return [id]; return []; }
const control = (us: UsState, c: UsChamber): string[] => (c.nx ? majority(us, c.nx.p) : c.ctl);
/** Kormányzók, irányított kamarák, egységes kormányzások a választás utáni állás szerint (a megválasztott, de még hivatalba nem lépett tisztségviselőkkel; csak a tagállamok). */
function refresh(w: World, c: UsCycle): void {
  const us = usOf(w), gov: Record<PartyId, number> = {}, ch: Record<PartyId, number> = {}, tri: Record<PartyId, number> = {}, add = (o: Record<string, number>, p: string): void => { o[p] = (o[p] ?? 0) + 1; };
  us.st.forEach((u, st) => {
    if (u.k !== 'state') return;
    const G = OF.st('G', st), e = electOf(us, G), g = holder(us, G), p = e && e.h ? e.p : g?.h ? g.p : UNKNOWN, ctl = u.leg.map((x) => control(us, x));
    if (p !== UNKNOWN) add(gov, p);
    for (const x of ctl) if (x.length && x[0] !== NONPART) add(ch, x[0]);
    if (p && p !== UNKNOWN && p !== NONPART && ctl.length && ctl.every((x) => x.length === 1 && x[0] === p)) add(tri, p);
  });
  c.gov = gov; c.ch = ch; c.tri = tri;
}

// ---------------------------------------------------------------- törvényhozások
/** `up`: a tömegesen eldöntendő helyek, `own`: a követett versenyek helyei, `d`: a megalakulás napja, `np`: pártonkívüli kamara, `at`: a kamara első helye a pártjelleg szerinti közös listában. */
interface Todo { st: number; c: UsChamber; up: number[]; own: [number, UsRace][]; d: number; np: boolean; at: number }
const unitKey = (st: number, k: Ch, i: number): string => `${k === 'U' ? 'su' : 'sl'}:${USPS[st]}-${i}`;
/** A kamarák helyeinek tisztség- és területkulcsai (a tagállam, a kamara és a sorszám tiszta függvényei): a tömeges választások minden alkalommal ugyanezt a néhány ezer szöveget használják. */
const KEYS = new Map<string, { of: OfficeKey[]; u: string[] }>();
function keysOf(st: number, k: Ch, n: number): { of: OfficeKey[]; u: string[] } { const id = k + st; let o = KEYS.get(id); if (!o) KEYS.set(id, (o = { of: [], u: [] })); for (let i = o.of.length; i < n; i++) { o.of.push(OF.leg(st, k, i)); o.u.push(unitKey(st, k, i)); } return o; }
/** A törvényhozási helyek mai tartalma tömeges bemenetként. Nyitott a hely, ha betöltetlen, vagy a névvel nyilvántartott (kitalált) tagja más tisztségre választott vagy ott döntés előtt áll. */
function legSeat(w: World, st: number, c: UsChamber, i: number, no: ReadonlySet<Pid>): BatchSeat {
  const q = keysOf(st, c.k, c.n), h = c.h[i], ch = c.p[i];
  /* a más tisztségért indult tag a saját helyéért nem jelölt, akkor sem, ha a másik versenyből már kiesett (race.ts: seatLeft) */
  return { of: q.of[i], u: q.u[i], ch, y: yearAt(c.y, i), o: c.o[i], open: ch === EMPTY || (h !== undefined && isFict(h) && (no.has(h) || seatLeft(w, q.of[i]))) ? true : undefined };
}
/** Az új tag jele a pártonkívüli kamarában mindig `~` (a tömbjel csak összesített becslésben használatos). */
const legCh = (np: boolean, x: BatchOut): string => (np || x.ch === 'A' || x.ch === 'B' ? NONPART : x.ch);
/** A megadott napon soron lévő helyek követett versenyei (tisztségkulcs szerint), eldöntve; `null`: nincs ilyen. Amelyik második fordulóra vagy újraszámlálásra vár, azt a `legDecided` zárja le. */
function legRaces(w: World, day: number): Map<OfficeKey, UsRace> | null {
  const us = usOf(w), y = yearOf(day); let m: Map<OfficeKey, UsRace> | null = null;
  for (const r of us.el.races) { if (r.day !== day || r.sp) continue; const t = parseOffice(r.of); if (!isLeg(t.k)) continue; const up = upAt(w, t.st, chOfKind(t.k), y); if (up.day === day && up.seats.includes(t.i)) (m ??= new Map()).set(r.of, r); }
  if (m) for (const r of m.values()) if (r.stg !== 'done') { const x = decide(w, r, 'gen'); if (x) conclude(w, r, x); }
  return m;
}
/** Egy követett verseny helyének tartalma a megválasztott összetételben (egy-egy jel, `y`: évjel, `h`: névvel nyilvántartott tag); `keep`: a névvel ismert betöltő maradt a helyén. */
interface Won { ch: string; y: string; o: string; cu: string; r: string; h?: Pid; keep: boolean; unc: boolean }
/**
 * Lezárt versenynél a győztes a nevével; lezáratlannál (második forduló, újraszámlálás előtt) a számlálás állása szerint vezető jelölt pártja név nélkül – a hely így nem számít betöltetlennek –, amelyet a végeredmény felülír.
 */
function wonSeat(w: World, st: number, c: UsChamber, i: number, r: UsRace, np: boolean): Won {
  const us = usOf(w), done = r.stg === 'done', L = r.c.filter((x) => x.w === 1 && x.out === undefined), W = done ? L[0] : L.reduce((a, b) => ((b.g ?? 0) > (a.g ?? 0) ? b : a)), yc = encYear(yearOf(r.day)), unc = done && r.c.filter((x) => x.g !== undefined).length < 2, sits = c.h[i] === W.p;
  if (done && sits) return { ch: c.p[i], y: yearAt(c.y, i) === 0 ? yc : c.y.slice(2 * i, 2 * i + 2), o: c.o[i], cu: c.c[i], r: c.r[i] === NODATA ? '0' : c.r[i], h: W.p, keep: true, unc };
  const p = isFict(W.p) ? person(us, W.p) : undefined, ch = np ? NONPART : sits ? c.p[i] : chOfParty(us, partyOr(w, st, W.pa));
  return { ch, y: yc, o: done && p ? originSign(us, W.p, r.of) : '-', cu: np ? '.' : p?.cu ?? '.', r: '0', ...(done ? { h: W.p } : {}), keep: false, unc };
}
/** A győztes másik helye ugyanabban a váró összetételben (lépcsőzetesen megújuló kamara tagja egy másik helyért indult): az új helyre lépésével megürül; −1: nincs ilyen. */
function otherSeat(h: Record<number, Pid>, pid: Pid, i: number): number { for (const s of Object.keys(h)) if (+s !== i && h[+s] === pid) return +s; return -1; }
const cutAt = (s: string, i: number, t: string, n = 1): string => s.slice(0, i * n) + t + s.slice((i + 1) * n);
/** Az összetétel oszlopai a megadott helyet betöltetlenül hagyva. */
const without = (x: NonNullable<UsChamber['nx']>, i: number): { p: string; y: string; o: string; c: string; r: string } => ({ p: cutAt(x.p, i, EMPTY), y: cutAt(x.y, i, encYear(0), 2), o: cutAt(x.o, i, NODATA), c: cutAt(x.c, i, '.'), r: cutAt(x.r, i, '0') });
/** A választás napja után lezárult verseny (második forduló, újraszámlálás): a győztes a váró összetételbe kerül, és a választási nap összesítése frissül. */
function legDecided(w: World, of: OfficeKey): void {
  const us = usOf(w), t = parseOffice(of), k = chOfKind(t.k), c = chamber(us, t.st, k), nx = c?.nx, i = t.i, r = us.el.races.find((x) => x.of === of && x.stg === 'done' && !x.sp), e = nx && us.nx.find((x) => x.of === of && x.d === nx.d);
  if (!c || !nx || !r || !e || nx.h[i] === e.h) return; // a választás napján eldőlt verseny győztese már az összetételben van
  const np = stNum(w, t.st, 'leg.np') === 1, x = wonSeat(w, t.st, c, i, r, np), h = { ...nx.h }, from = otherSeat(h, e.h, i), nx0 = from < 0 ? nx : { ...nx, ...without(nx, from) }, p = cutAt(nx0.p, i, x.ch), lead = ahead(tally(us, nx.p)), now = ahead(tally(us, p)); h[i] = e.h; if (from >= 0) delete h[from];
  unschedule(w, 'special', of); electChamber(w, t.st, k, { d: nx.d, p, y: cutAt(nx0.y, i, x.y, 2), o: cutAt(nx0.o, i, x.o), c: cutAt(nx0.c, i, x.cu), r: cutAt(nx0.r, i, x.r), h });
  const cy = lastHist(us, w.day), flip = (m: PartyId[]): number => (!np && m.length && c.ctl.length && m[0] !== c.ctl[0] ? 1 : 0), d = flip(now) - flip(lead); if (!cy) return;
  if (d && us.st[t.st].k === 'state') { flips(cy)[3] += d; count(w, 'flip.chamber', d); }
  if (flip(now) && now[0] !== lead[0]) turned(w, t.st, c, c.ctl[0], now[0], p, [`a(z) ${USPS[t.st]} tagállam utolsóként eldőlt helyeinek egyike döntött; a különbség ${pct(e.m ?? 0, 2)}`]);
  refresh(w, cy);
}
/** Egy kamara többsége más párthoz kerül. */
function turned(w: World, st: number, c: UsChamber, from: PartyId, to: PartyId, next: string, why: string[]): void {
  const us = usOf(w), n = (q: string, id: PartyId): number => tally(us, q).seats[id] ?? 0;
  usLog(w, { k: 'st.leg', lv: 'S', u: USPS[st], p: [from, to], t: `A tagállami ${c.k === 'U' ? 'felsőházban' : 'alsóházban'} más párt szerzett többséget (${pn(us, from)} → ${pn(us, to)}).`, why: [`a győztes párt helyeinek száma ${n(c.p, to)} helyett ${n(next, to)} a ${c.n} helyből`, ...why] });
}
function voteLegislatures(w: World, day: number): { flips: number; seats: number; up: number } {
  const us = usOf(w), y = yearOf(day), own = legRaces(w, day), no = busy(us), jobs: Todo[] = [], kind = voteKind(w, y, day);
  const seats: [BatchSeat[], BatchSeat[]] = [[], []]; // a pártalapú és a pártonkívüli kamarák helyei
  us.st.forEach((u, st) => { for (const c of u.leg) { const up = upAt(w, st, c.k, y); if (up.day !== day || !up.seats.length) continue; const np = stNum(w, st, 'leg.np') === 1, S = seats[np ? 1 : 0], T: [number, UsRace][] = []; let rest = up.seats;
    if (own) { rest = []; for (const i of up.seats) { const r = own.get(OF.leg(st, c.k, i)); if (r) T.push([i, r]); else rest.push(i); } }
    jobs.push({ st, c, up: rest, own: T, d: termStart(w, OF.leg(st, c.k, up.seats[0]), day), np, at: S.length }); for (const i of rest) S.push(legSeat(w, st, c, i, no)); } });
  const res = seats.map((S, q): BatchOut[] => (S.length ? batch(w, S, { day, kind, partisan: q === 0 }) : []));
  const sum = { flips: 0, seats: 0, up: 0 }, net: Record<PartyId, number> = {}, yc = encYear(y), Y0 = yc.charCodeAt(0), Y1 = yc.charCodeAt(1), ZERO = 48; // 48: a `0` jel kódja
  for (const j of jobs) {
    const { st, c, np } = j, X = res[np ? 1 : 0], S = seats[np ? 1 : 0], p = codes(c.p), o = codes(c.o), cu = codes(c.c), r = codes(c.r), h: Record<number, Pid> = { ...c.h }, yy = codes(c.y);
    const before = [...c.ctl], old = c.p; let turn = 0, chg = 0, unc = 0;
    for (let q = 0; q < j.up.length; q++) {
      const i = j.up[q], x = X[j.at + q], was = old[i]; if (x.m === 1) unc++;
      if (x.k === 'hold' && !S[j.at + q].open) { if (yearAt(c.y, i) === 0) { yy[2 * i] = Y0; yy[2 * i + 1] = Y1; } if (c.r[i] === NODATA) r[i] = ZERO; continue; }
      const ch = legCh(np, x); if (was !== ch && was !== EMPTY && was !== NODATA && !np) chg++; if (was !== EMPTY) turn++;
      p[i] = ch.charCodeAt(0); yy[2 * i] = Y0; yy[2 * i + 1] = Y1; o[i] = x.o.charCodeAt(0); cu[i] = (x.cu || '.').charCodeAt(0); r[i] = ZERO; if (h[i] !== undefined) delete h[i];
      // a helyre kiírt betöltés a rendes választással okafogyottá vált
      if (was === EMPTY) unschedule(w, 'special', OF.leg(st, c.k, i));
    }
    for (const [i, race] of j.own) {
      const x = wonSeat(w, st, c, i, race, np), was = old[i]; if (x.unc) unc++; if (!x.keep) { if (was !== x.ch && was !== EMPTY && was !== NODATA && !np) chg++; if (was !== EMPTY) turn++; }
      p[i] = x.ch.charCodeAt(0); yy[2 * i] = x.y.charCodeAt(0); yy[2 * i + 1] = x.y.charCodeAt(1); o[i] = x.o.charCodeAt(0); cu[i] = x.cu.charCodeAt(0); r[i] = x.r.charCodeAt(0); if (x.h) h[i] = x.h; else delete h[i];
      // ahol a kamara a választás napján megalakul, a leváltott valós tag semleges bejegyzése itt készül (máshol a hivatalba lépés napján a seats.ts írja)
      const gone = c.h[i]; if (j.d <= w.day && gone && isReal(gone) && x.h !== gone) personEvent(w, 'term', gone, race.of, { u: USPS[st], p: live(us).filter((q) => q.id === holder(us, race.of)!.p).map((q) => q.id) });
      const from = x.h ? otherSeat(h, x.h, i) : -1; if (from >= 0) { p[from] = EMPTY.charCodeAt(0); yy[2 * from] = yy[2 * from + 1] = encYear(0).charCodeAt(0); o[from] = NODATA.charCodeAt(0); cu[from] = 46; r[from] = ZERO; delete h[from]; } // 46: a `.` jel kódja
      if (was === EMPTY) unschedule(w, 'special', race.of);
    }
    const up = j.up.length + j.own.length; sum.up += up; sum.seats += chg; count(w, 'leg.up', up); count(w, 'leg.turn', turn); count(w, 'leg.flip', chg); count(w, 'leg.unc', unc);
    const P = text(p); electChamber(w, st, c.k, { d: j.d, p: P, y: text(yy), o: text(o), c: text(cu), r: text(r), h });
    const tb = tally(us, P), after = ahead(tb);
    if (us.st[st].k === 'state') { const a = tally(us, old).seats, b = tb.seats; for (const id of keys({ ...a, ...b })) net[id] = (net[id] ?? 0) + (b[id] ?? 0) - (a[id] ?? 0); }
    if (after.length && before.length && after[0] !== before[0] && !np) {
      if (us.st[st].k === 'state') { sum.flips++; count(w, 'flip.chamber'); }
      const n = (q: string, id: PartyId): number => tally(us, q).seats[id] ?? 0;
      usLog(w, { k: 'st.leg', lv: 'S', u: USPS[st], p: [before[0], after[0]], t: `A tagállami ${c.k === 'U' ? 'felsőházban' : 'alsóházban'} más párt szerzett többséget (${pn(us, before[0])} → ${pn(us, after[0])}).`, why: [`a győztes párt helyeinek száma ${n(old, after[0])} helyett ${n(P, after[0])} a ${c.n} helyből`, `${up} helyről szavaztak, ${chg} hely váltott pártot`] });
    }
  }
  if (jobs.length) {
    const top = us.env.top, a = net[top[0]] ?? 0, b = net[top[1]] ?? 0;
    usLog(w, { k: 'st.leg', lv: 'S', p: [...top], wt: 0.55, t: `Tagállami törvényhozási választások: ${int(sum.up)} helyről szavaztak, ${sum.flips} kamarában szerzett más párt többséget.`, why: [`${int(sum.seats)} hely váltott pártot`, `a helyek egyenlege: ${pn(us, top[0])} ${a >= 0 ? '+' : '−'}${Math.abs(a)}, ${pn(us, top[1])} ${b >= 0 ? '+' : '−'}${Math.abs(b)}`] });
  }
  return sum;
}

on('due:gen', 'elect-state', (w, key, day) => {
  const us = usOf(w), y = Number(key); if (!(y > 0)) return;
  const list = us.st.flatMap((_, st) => officesOn(w, st, day)), legs = us.st.some((u, st) => u.leg.some((c) => upAt(w, st, c.k, y).day === day));
  if (list.length || legs) {
    const c = cycleFor(w, y, day, y % 2 ? 'odd' : isPresYear(w, y) ? 'pres' : 'mid'); flips(c);
    voteOffices(w, list, day);
    flips(c)[3] = legs ? voteLegislatures(w, day).flips : 0;
    refresh(w, c);
  }
  us.st.forEach((_, st) => setUps(w, st, true));
});

// ---------------------------------------------------------------- megüresedések
/** Az egész tagállamra szóló tisztségre kinevező politikai erő pártja: a kormányzóé, a törvényhozás által választott tisztségnél a közös ülés legnagyobb pártjáé. */
function appointer(w: World, of: OfficeKey): PartyId | '' {
  const us = usOf(w), r = parseOffice(of), u = us.st[r.st], key = ({ AG: 'exec.ag', SS: 'exec.sos', TR: 'exec.treas', AU: 'exec.aud', SP: 'exec.edu' } as const)[r.k as 'AG'];
  if (key && stRule(w, r.st, key) === 'l') return partyOr(w, r.st, strongest(us, u.leg.map((c) => c.p).join('')));
  if (r.k === 'LG' && officeKind(w, of) === 'app') return partyOr(w, r.st, strongest(us, chamber(us, r.st, 'U')?.p ?? ''));
  const g = holder(us, OF.st('G', r.st)); return partyOr(w, r.st, g?.h ? g.p : null);
}
function strongest(us: UsState, col: string): PartyId | null { const t = tally(us, col).seats; let best: PartyId | null = null; for (const id of keys(t)) if (best === null || t[id] > t[best]) best = id; return best; }
/** Ennyi napig vár a hivatal a játékos kormányzó döntésére egy megüresedett, kormányzói kinevezéssel betöltendő tisztségnél; utána a szokásos rendben dönt (modellfeltevés, dokumentált mérce nincs). */
export const NAME_DAYS = 14;
/** A tisztségre a kormányzó nevez-e ki (nem a törvényhozás). */
const byGovernor = (w: World, of: OfficeKey): boolean => { const r = parseOffice(of); return r.k === 'AG' ? stRule(w, r.st, 'exec.ag') !== 'l' : r.k === 'SS' ? stRule(w, r.st, 'exec.sos') !== 'l' : r.k === 'LG' && officeKind(w, of) !== 'app'; };
/** A játékos kormányzó döntésére vár-e a tisztség: az első kérdezéskor határidőt kap (`x['elect-state'].gv`, naptári tétel), a kérdést a career.ts teszi fel. Más kormányzónál mindig hamis, és nem ír. */
function asksPlayer(w: World, of: OfficeKey): boolean {
  const us = usOf(w), r = parseOffice(of); if (r.k === 'G' || isPackedKind(r.k)) return false; const g = holder(us, OF.st('G', r.st)); if (!g?.h || !isFict(g.h) || person(us, g.h)?.me !== 1 || !byGovernor(w, of)) return false;
  const gv = (ext(us).gv ??= {}); if (gv[of] === undefined) { gv[of] = w.day + NAME_DAYS; schedule(w, gv[of], 'special', of); } return gv[of] > w.day;
}
/** A várakozás vége: a tisztség betöltődött, vagy a határidő lejárt. */
function endAsk(us: UsState, of: OfficeKey, w: World): void { const x = us.x?.['elect-state']; if (x?.gv?.[of] === undefined) return; unschedule(w, 'special', of); delete x.gv[of]; if (!keys(x.gv).length) delete x.gv; }
/** Kinevezés egy tagállami tisztségre (mindig kitalált vagy lappangó személy) a ciklus hátralévő részére. */
function appoint(w: World, of: OfficeKey, why: string[]): void {
  const us = usOf(w), r = parseOffice(of), h = holder(us, of), p = h?.p === NONPART && isPackedKind(r.k) ? NONPART : appointer(w, of);
  if (isPackedKind(r.k)) { putSeat(w, of, chOfParty(us, p), yearOf(w.day), '-'); return; }
  seat(w, of, fresh(w, of, p, w.day), p, { by: 'app', why });
}
/** Követett időközi verseny folyik a helyért, vagy a győztese hivatalba lépésre vár. */
const pendingSpecial = (us: UsState, of: OfficeKey): boolean => electOf(us, of) !== undefined || us.el.races.some((r) => r.of === of && r.sp === 1 && r.stg !== 'done');
/** Kinevezéssel vagy a `leg.vac` szabály szerint betöltendő törvényhozási hely: naptári tétel a betöltés napjára (a rendes választás közelében a hely betöltetlen marad). */
function legVacancy(w: World, of: OfficeKey): void {
  const us = usOf(w), r = parseOffice(of), c = chamber(us, r.st, chOfKind(r.k)); if (!c || c.p[r.i] !== EMPTY) return;
  if (nextDue(us, 'special', of) || (c.nx && c.nx.p[r.i] !== EMPTY) || pendingSpecial(us, of)) return; // már kiírt választás, illetve megválasztott új tag vár
  const wait = stRule(w, r.st, 'leg.vac') === 's' ? SPECIAL_DAYS : APPOINT_DAYS, d = w.day + wait, next = nextRegular(w, of, w.day);
  if (next > 0 && next < d + SKIP_DAYS - SPECIAL_DAYS) return;
  schedule(w, d, 'special', of);
}
/** A megüresedett tagállami tisztség betöltésének módja a szabályok szerint és végrehajtása (utódlás a hivatali sorrend szerint, kinevezés kitalált személlyel, vagy időközi választás kiírása). */
export function fillVacancy(w: World, of: OfficeKey, why: string[]): void {
  const us = usOf(w), r = parseOffice(of); if (isLeg(r.k)) { legVacancy(w, of); return; }
  if (!(KINDS as readonly string[]).includes(r.k)) throw new Error('nem tagállami tisztség: ' + of);
  const h = holder(us, of); if (!h || h.h !== VACANT) return;
  const st = r.st, e = electOf(us, of); if (e && e.d <= w.day) return;
  if (r.k === 'G') {
    // utódlás a hivatali sorrend szerint: valós személy is lehet (zárt eseménylista: hivatali sorrend szerinti utódlás)
    const pid0 = nextInLine(w, of); const why1 = why.length ? why : [WHY.succ];
    if (pid0) {
      const at = officeOf(us, pid0), q = at ? holder(us, at)!.p : partyOf(us, pid0), p = isReal(pid0) ? (q === UNKNOWN || q === NONPART ? partyOf(us, pid0) : q) : partyOr(w, st, q === NONPART ? null : q);
      if (!isFict(pid0) || person(us, pid0)?.dead === undefined) { seat(w, of, stored(w, pid0, st, p), p, { by: 'succ', why: isReal(pid0) ? [WHY.succ] : why1 }); return; }
    }
    // nincs az állapotban ismert utód (a főváros tanácselnöke, meg nem nevezett szenátusi elnök): kitalált személy lép a helyére a tagállam erősebb törvényhozási pártjából
    const p = partyOr(w, st, strongest(us, (chamber(us, st, 'U') ?? chamber(us, st, 'L'))?.p ?? '')); seat(w, of, fresh(w, of, p, w.day), p, { by: 'succ', why: why1 }); return;
  }
  if (e && e.d - w.day <= BRIDGE_DAYS) return; // a megválasztott utód hamarosan hivatalba lép
  if (!asksPlayer(w, of)) appoint(w, of, why.length ? why : [WHY.app]);
}
/** Egy tagállam betöltetlen helyeinek átnézése. */
function sweep(w: World, st: number, offices = true): void {
  const us = usOf(w), u = us.st[st];
  if (offices) for (const k of KINDS) { const of = OF.st(k, st), h = holder(us, of); if (h && h.h === VACANT && !electOf(us, of)) fillVacancy(w, of, []); }
  for (const c of u.leg) if (c.p.includes(EMPTY)) for (let i = 0; i < c.n; i++) if (c.p[i] === EMPTY) legVacancy(w, OF.leg(st, c.k, i));
}
/**
 * A megválasztott, de még meg nem alakult kamara összetételének követése: a választáskor nem soron lévő hely időközbeni változása (megüresedés, időközi választás) átkerül a váró összetételbe,
 * és aki a megalakulásig a helyéről távozott, az új összetételben sem szerepel.
 */
function follow(w: World, st: number, k: Ch, i: number): void {
  const us = usOf(w), c = chamber(us, st, k), nx = c?.nx; if (!c || !nx || i >= nx.p.length) return;
  const y = yearOf(nx.d), e = electionDay(y) <= nx.d ? y : y - 1, up = nx.r[i] !== NODATA && upAt(w, st, k, e).seats.includes(i), cut = (s: string, t: string, n = 1): string => s.slice(0, i * n) + t + s.slice((i + 1) * n), h = { ...nx.h };
  // a követett versenyben megválasztott új tag nem a mostani betöltő: a hely időközbeni változása nem érinti
  if (up) { if (h[i] === undefined || c.h[i] === h[i] || us.nx.some((q) => q.h === h[i] && q.d === nx.d)) return; delete h[i]; electChamber(w, st, k, { ...nx, p: cut(nx.p, EMPTY), y: cut(nx.y, encYear(0), 2), o: cut(nx.o, NODATA), c: cut(nx.c, '.'), r: cut(nx.r, '0'), h }); return; }
  if (nx.r[i] === NODATA && c.r[i] === NODATA) return; // a kezdőnapon váró, név nélküli összetétel a dokumentált adat
  if (nx.p[i] === c.p[i] && nx.h[i] === c.h[i] && nx.y.slice(2 * i, 2 * i + 2) === c.y.slice(2 * i, 2 * i + 2)) return;
  if (c.h[i] && otherSeat(h, c.h[i], i) >= 0) return; // a tag a megalakuláskor a kamara másik helyére lép
  if (c.h[i]) h[i] = c.h[i]; else delete h[i];
  electChamber(w, st, k, { ...nx, p: cut(nx.p, c.p[i]), y: cut(nx.y, c.y.slice(2 * i, 2 * i + 2), 2), o: cut(nx.o, c.o[i]), c: cut(nx.c, c.c[i]), r: cut(nx.r, c.r[i]), h });
}
on('seated', 'elect-state', (w, key) => {
  const us = usOf(w);
  if (key.startsWith('B:leg:')) { sweep(w, stOf(key.slice(6)), false); return; }
  const k = kindOf(key); if (isLeg(k)) { const r = parseOffice(key); follow(w, r.st, chOfKind(k), r.i); legVacancy(w, key); signed(w, key); return; }
  if (!(KINDS as readonly string[]).includes(k)) return;
  if (k === 'G' && us.x?.['elect-state']?.rc[key] && holder(us, key)?.h !== us.x['elect-state'].rc[key].h) dropRecall(w, key);
  const h = holder(us, key); if (h && h.h === VACANT) fillVacancy(w, key, []); else endAsk(us, key, w);
});

/** Az időközi választás követett versenyéből hivatalba lépett tag eredete: a hivatalba léptetés nem ismeri, itt pótlódik. */
function signed(w: World, of: OfficeKey): void {
  const us = usOf(w), r = parseOffice(of), c = chamber(us, r.st, chOfKind(r.k)), h = c?.h[r.i]; if (!c || !h || !isFict(h) || c.o[r.i] !== NODATA) return;
  putSeat(w, of, c.p[r.i], yearAt(c.y, r.i), originSign(us, h, of), { h, cu: c.c[r.i] });
}
/** A megüresedett törvényhozási hely korábbi betöltőjének pártkódja: a helyről tárolttá vált vagy ott szolgált kitalált személyé; ha nincs ilyen, a körzet erősebb tömbjéé. */
function formerCh(w: World, of: OfficeKey, u: string): string {
  const us = usOf(w), pre = `~${of}@`, c1 = pre.charCodeAt(1), n = pre.length; let best = '', at = -1;
  for (const p of persons(us)) {
    const k = p.lk; let d = -1;
    if (k !== undefined && k.length > n && k.charCodeAt(n - 1) === 64 && k.charCodeAt(1) === c1 && k.startsWith(pre)) { const lk = Number(k.slice(n)); if (lk > 0) d = dayOf(lk, 1, 1); } // 64: a `@` jel kódja
    const car = p.car; for (let i = 0; i < car.length; i++) { const s = car[i]; if (s[0] > at && s[0] > d && s[2] === of) d = s[0]; } // az eddigi legkésőbbinél nem későbbi állomás nem dönt
    if (d > at && (p.p === '' || live(us).some((x) => x.id === p.p))) { at = d; best = chOf(us, p.p); }
  }
  if (best) return best;
  const [a, b] = majors(us); return lean(w, u) >= 0 ? a.ch : b.ch;
}
/** Megüresedett törvényhozási hely betöltése: időközi választás tömeges leszámolással, illetve kinevezés a `leg.vac` szabály szerint – a kinevezett az előd pártjából kerül ki (modellfeltevés: a szabályok többsége ezt írja elő). */
function fillSeat(w: World, of: OfficeKey, day: number): void {
  const us = usOf(w), r = parseOffice(of), k = chOfKind(r.k), c = chamber(us, r.st, k); if (!c || c.p[r.i] !== EMPTY || (c.nx && c.nx.p[r.i] !== EMPTY)) return;
  const race = us.el.races.find((q) => q.of === of && q.day === day && q.sp === 1); if (race) { const x = decide(w, race, 'gen'); if (x) conclude(w, race, x); return; } // a követett időközi verseny dönt
  const u = unitKey(r.st, k, r.i), np = stNum(w, r.st, 'leg.np') === 1, y = yearOf(day);
  if (stRule(w, r.st, 'leg.vac') === 's') {
    const x = batch(w, [{ of, u, ch: EMPTY, y: 0, o: NODATA, open: true }], { day, kind: 'sp', partisan: !np })[0];
    putSeat(w, of, legCh(np, x), y, x.o, { cu: x.cu || '.' }); count(w, 'leg.special'); return;
  }
  const ch = np ? NONPART : formerCh(w, of, u), id = idAt(us, ch), cu = id ? drawCurrent(us, r.st, id, rngFor(us, 'stcur', of, day).f()) : '';
  putSeat(w, of, ch, y, '-', { cu: cu || '.' }); count(w, 'leg.appoint');
}

// ---------------------------------------------------------------- kinevezett tisztségviselők a kormányzó ciklusváltásakor
/** `app:<ÁL>`: a kormányzó új ciklusának első napja. A kinevezett tisztségviselők megbízatása a kinevezőével zárul; valós személy új kinevezést nem kap, kitalált maradhat. */
on('due:term', 'elect-state', (w, key, day) => {
  if (!key.startsWith('app:')) return;
  const us = usOf(w), st = stOf(key.slice(4)), g = holder(us, OF.st('G', st)); if (!g) return;
  const anew = Math.abs(g.since - day) <= 1;
  if (!anew && day < us.d0 + 90) return; // az újraválasztott kormányzó mellett a kezdőnapi dokumentált kinevezettek maradnak
  for (const k of KINDS) {
    const of = OF.st(k, st); if (k === 'G' || !exists(us, of) || officeKind(w, of) !== 'app' || electOf(us, of)) continue;
    const h = holder(us, of)!; if (h.h === VACANT) { fillVacancy(w, of, []); continue; }
    const real = isReal(h.h); if (!real && h.h !== UNKNOWN && rngFor(us, 'stapp', of, day).f() < (anew ? KEEP_NEW : KEEP_SAME)) continue;
    // a szenátus elnökének címe a testület vezetőjét követi, nem a kormányzót
    if (k === 'LG' && nextInLine(w, of) === h.h) continue;
    if (h.h === UNKNOWN || h.lat) { if (isPackedKind(k)) appoint(w, of, [WHY.app]); continue; }
    vacate(w, of, 'term', {}); // az utódot a `seated` értesítés kezelője nevezi ki
  }
});

// ---------------------------------------------------------------- visszahívás
/** A kormányzói munka megítélése a visszahívásnál: a hivatalé és a kitalált személyé egyenlő súllyal. */
const rating = (us: UsState, st: number, pid: Pid): number => 0.5 * us.st[st].ap + 0.5 * (person(us, pid)?.ap ?? 50);
/** A visszahívási szavazás kiírásának éves esélye a tagállamban (0: a szabályok nem engedik, a betöltő valós személy vagy nem ismert, illetve a ciklus tilalmi idejében vagyunk). */
export function recallHazard(w: World, st: number): number {
  const us = usOf(w), of = OF.st('G', st), h = holder(us, of); if (!h || !isFict(h.h) || person(us, h.h)?.me || stNum(w, st, 'recall') !== 1) return 0;
  const from = Math.max(h.since, us.d0), next = nextRegular(w, of, w.day); if (w.day - from < RC_FROM || next - w.day < RC_TO || electOf(us, of)) return 0;
  const [a, b] = majors(us), opp = Math.max(...[a, b].filter((p) => p.id !== h.p).map((p) => orgOf(us, st, p.id))), low = clamp01((RC_AP - rating(us, st, h.h)) / RC_SPAN), sc = person(us, h.h)?.sc ?? 0;
  return RC_RATE * clamp01(low + RC_SC * sc) * clamp01(1.4 * opp);
}
on('week', 'elect-state', (w) => {
  // negyedévente egyszer: a negyedév első hetében
  const us = usOf(w), y = yearOf(w.day), q = Math.floor((w.day - dayOf(y, 1, 1)) / 91), first = (w.day - dayOf(y, 1, 1)) % 91 < 7; if (!first || q > 3) return;
  us.st.forEach((u, st) => {
    const h = recallHazard(w, st); if (!(h > 0)) return; const of = OF.st('G', st); if (ext(us).rc[of] || rngFor(us, 'recall', of, w.day).f() >= h / 4) return;
    const pid = holder(us, of)!.h, ap = rating(us, st, pid), sc = person(us, pid)!.sc ?? 0, due = w.day + RC_DAYS;
    const why = [`a kormányzói munka megítélése ${num(ap)}/100`, ...(sc > 0 ? [`a (kitalált) botrány súlya ${num(sc, 2)}`] : []), `a kiírás éves esélye ${pct(h, 2)} volt`];
    ext(us).rc[of] = { d0: w.day, due, h: pid, why }; schedule(w, due, 'special', of); count(w, 'recall.call');
    /* visszahívás csak kitalált tisztségviselő ellen indulhat (recallHazard): a bejegyzés hozzá kötődik, a szövege a tisztségről szól */
    usLog(w, { k: 'st.recall', lv: 'S', u: u.id, o: [of], a: [pid], t: '{o0}: a visszahívási kezdeményezés összegyűjtötte a szükséges aláírásokat, a szavazást kiírták.', why, fx: [`a szavazás ${RC_DAYS} nap múlva lesz`] });
  });
});
function dropRecall(w: World, of: OfficeKey): void { const x = usOf(w).x?.['elect-state']; if (!x?.rc[of]) return; delete x.rc[of]; unschedule(w, 'special', of); }
function voteRecall(w: World, of: OfficeKey, day: number): void {
  const us = usOf(w), st = parseOffice(of).st, rc = ext(us).rc[of]; if (!rc) return; delete ext(us).rc[of];
  const h = holder(us, of); if (!h || h.h !== rc.h || !isFict(h.h)) return; // közben más lépett a tisztségbe
  const [a, b] = majors(us), opp = a.id === h.p ? b : a, ap = rating(us, st, h.h), sc = person(us, h.h)?.sc ?? 0, base = clamp(RC_BASE + RC_SLOPE * (50 - ap) + RC_SCY * sc, 0.1, 0.9);
  const yes = questionYes(w, 'st:' + st, { pos: statePos(us, st, opp.id), base, key: 'recall:' + of, day }), why = [`a visszahívást a szavazók ${pct(yes)}-a támogatta`, `a kormányzói munka megítélése ${num(ap)}/100`];
  if (yes <= 0.5) { count(w, 'recall.kept'); usLog(w, { k: 'st.recall', lv: 'S', u: USPS[st], o: [of], a: [h.h], p: [h.p], t: '{o0}: a választók a visszahívási szavazáson megtartották a tisztségviselőt.', why }); return; }
  // az utódról ugyanazon a napon döntenek (modellfeltevés: a leggyakoribb rend; az adatcsomag a tagállamonkénti eltérést nem közli)
  const s = batchSeat(us, of, h, true), x = batch(w, [s], { day, kind: 'sp', partisan: true })[0], p = partyOr(w, st, x.ch === IND ? '' : idAt(us, x.ch));
  count(w, 'recall.out'); vacate(w, of, 'recalled', { why });
  const pid = fresh(w, of, p, day, x.cu); seat(w, of, pid, p, { by: 'el', m: x.m, why: [`az utódról szóló szavazáson a győztes előnye ${pct(x.m)}`, why[0]] });
}

on('due:special', 'elect-state', (w, key, day) => {
  const k = kindOf(key);
  if (isLeg(k)) { fillSeat(w, key, day); return; }
  if (!(KINDS as readonly string[]).includes(k)) return;
  if (usOf(w).x?.['elect-state']?.gv?.[key] === day) { endAsk(usOf(w), key, w); if (holder(usOf(w), key)?.h === VACANT && !electOf(usOf(w), key)) appoint(w, key, [WHY.app]); return; }
  if (k === 'G' && usOf(w).x?.['elect-state']?.rc[key]?.due === day) { voteRecall(w, key, day); return; }
  if (exists(usOf(w), key) && officeKind(w, key) === 'el' && day !== electionDay(yearOf(day)) && nextRegular(w, key, day - 1) === day) voteOffices(w, [key], day);
});

// ---------------------------------------------------------------- események és ellenőrzők
on('init', 'elect-state', (w) => {
  const us = usOf(w); ext(us);
  us.st.forEach((_, st) => { setUps(w, st); sweep(w, st, false); });
  // a kezdőnap előtt megválasztott új kormányzók hivatalba lépésével a kinevezett tisztségviselők köre is változhat
  for (const e of us.nx) if (e.of.startsWith('G:') && e.h && e.d > us.d0 && e.h !== holder(us, e.of)?.h) schedule(w, e.d, 'term', 'app:' + e.of.slice(2));
  plan(w);
});
on('load', 'elect-state', (w) => { const us = usOf(w); ext(us); us.st.forEach((u, st) => { if (u.leg.some((c) => !(c.up > 0))) setUps(w, st); }); });
on('year', 'elect-state', (w) => { usOf(w).st.forEach((_, st) => { setUps(w, st, true); sweep(w, st); }); plan(w); });
/** A választási rendet érintő szabályok változása után az `up` és a naptár újraszámolódik (a már kiírt, okafogyottá vált `gen` tétel ártalmatlan: a kezelő a napon érvényes rendet nézi). */
on('rule', 'elect-state', (w, key) => {
  const c = key.indexOf(':'), st = Number(key.slice(0, c)), k = key.slice(c + 1); if (st < 0 || !/^(leg|gov|exec)\./.test(k)) return; setUps(w, st); plan(w);
});

checker('elect-state:cycles', (w, us, bad) => {
  if (!us.x?.['elect-state']) return;
  us.st.forEach((u, st) => {
    for (const c of u.leg) { const d = nextChamber(w, st, c.k, w.day); if (c.up !== d) bad(`${u.id}/${c.k}: a következő választás napja elavult (${c.up}, a szabályok szerint ${d})`); }
    for (const k of KINDS) {
      const of = OF.st(k, st), h = holder(us, of); if (!h) continue;
      if (h.h === VACANT && !electOf(us, of) && !(nextDue(us, 'special', of) > 0 && nextDue(us, 'special', of) === us.x?.['elect-state']?.gv?.[of])) bad(`${of}: betöltetlen tisztség utód nélkül`);
      if (h.h !== VACANT && h.h !== UNKNOWN && !h.lat && !isPackedKind(k) && isLatent(h.h)) bad(`${of}: lappangó személy követett tisztségben`);
    }
  });
});
checker('elect-state:calendar', (w, us, bad) => {
  if (!us.x?.['elect-state']) return;
  for (const y of [yearOf(w.day), yearOf(w.day) + 1]) {
    if (y % 2 === 0) continue; const d = electionDay(y); if (d <= w.day || d > Math.max(us.at.y, us.d0) + AHEAD) continue; // a naptár az év első napján bővül
    if (us.st.some((_, st) => stateElectionDay(w, st, y) > 0) && nextDue(us, 'gen', String(y)) !== d) bad(`hiányzó választási nap a naptárban: ${y}`);
  }
  us.st.forEach((u, st) => { for (const c of u.leg) if (c.p.includes(EMPTY)) for (let i = 0; i < c.n; i++) {
    if (c.p[i] !== EMPTY || (c.nx && c.nx.p[i] !== EMPTY)) continue; const of = OF.leg(st, c.k, i), n = nextRegular(w, of, w.day);
    if (!nextDue(us, 'special', of) && !pendingSpecial(us, of) && (n === 0 || n - w.day > SKIP_DAYS)) bad(`${of}: betöltetlen hely kiírt választás vagy kinevezés nélkül`);
  } });
});
checker('elect-state:named', (_w, us, bad) => {
  // a névvel nyilvántartott kitalált törvényhozó helyén a saját pártjának jele áll, a mostani és a megválasztott összetételben egyaránt
  us.st.forEach((u, st) => { for (const c of u.leg) for (const [x, what] of [[c, ''], [c.nx, ' (megválasztott)']] as const) if (x) for (const s of Object.keys(x.h)) { const p = us.ppl.a[x.h[+s]]; if (p && x.p[+s] !== NONPART && x.p[+s] !== chOfParty(us, p.p)) bad(`${OF.leg(st, c.k, +s)}: a tag pártja (${p.p || 'független'}) nem egyezik a hely jelével (${x.p[+s]})${what}`); } });
});
checker('elect-state:recall', (w, us, bad) => {
  const rc = us.x?.['elect-state']?.rc ?? {};
  for (const of of keys(rc)) {
    if (!isFict(rc[of].h)) bad(`${of}: visszahívás nem kitalált tisztségviselő ellen`);
    if (nextDue(us, 'special', of) !== rc[of].due) bad(`${of}: visszahívási szavazás naptári tétel nélkül`);
    if (holder(us, of)?.h !== rc[of].h) bad(`${of}: a visszahívás nem a hivatalban lévő ellen szól`);
    if (rc[of].due < w.day) bad(`${of}: elmúlt visszahívási szavazás`);
  }
});
