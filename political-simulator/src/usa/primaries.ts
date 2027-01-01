/**
 * Jelölési folyamatok: az elnökjelölés (láthatatlan előválasztás, tagállami előválasztások és jelölőgyűlések küldöttekkel, konvenció, alelnökjelölt),
 * és a tagállami előválasztási napok a követett versenyek számára.
 *
 * Az elnökjelöltek mindig kitalált személyek: valós személy sem elnöknek, sem alelnöknek nem indul (people.ts: realCanRun). A hivatalban lévő kitalált elnök újraindulhat, ha a szabályok engedik. A mezőny az áramlatok vezető alakjaiból és a
 * pályalépcső felső fokairól érkező kitalált szereplőkből áll; az áramlatok az előválasztói súlyuk (voters.ts: primaryMix) szerint versengenek, az eredmény visszahat a lendületükre.
 * A tagállami előválasztási naptár, a küldöttszámok és az elosztási szabályok az adatcsomagból jönnek (ahol nincs adat: jelölt modellfeltevés), és a szimulációban változhatnak.
 *
 * Menete. A választás előtti év január 1-jén pártonként létrejön a folyamat (`inv`) a versenyek naptárával; a mezőny februártól szeptemberig havonta bővül. A jelölt országos állása (`s`) hetente
 * közelít a szerkezeti értékéhez (áramlatának súlya a párt szavazói között, jelölti erő, ismertség, pénz, küldöttelőny), ebből és a tagállam saját áramlat-összetételéből adódik minden verseny
 * eredménye. A versenynap eredménye elmozdítja az állást (lendület), az esélytelen kitalált jelöltek kiszállnak, küldötteik szabaddá válnak. Az egy napon tartott versenyek egyszerre dőlnek el,
 * így az eredmény nem függ a tagállamok feldolgozási sorrendjétől. A konvención a küldöttek többsége dönt; többség híján újabb fordulók következnek az áramlatok közelsége szerint.
 *
 * Egyszerűsítések (modellfeltevések): a küldöttek elosztása tagállami szintű (a körzeti küldöttek külön elosztását a modell nem követi); a külföldön élők és a nulla küldöttes versenyek kimaradnak;
 * a 2024-ben elmaradt vagy a táblából hiányzó versenyek az FEC szerinti napon, a legutóbbi dokumentált küldöttszámmal szerepelnek.
 *
 * Írt mezők: `us.el.nom`; saját kiegészítő állapot: `us.x.primaries`.
 * Események: `init`, `year` (a naptár ütemezése), `week` (láthatatlan előválasztás, állás), `day` (elhunyt vagy visszavonult jelölt kiesése), `due:pprim`, `due:conv`, `due:prim`, `due:prun`;
 * értesítések: `rule` (a naptárat érintő szabályváltozás), `party` (megszűnt párt).
 */
import type { PartyId, World } from '../world/types.ts';
import type { OfficeKey, Pid, UsCand, UsNomination, UsParty, UsPerson, UsRace, UsState } from './types.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { dexp, dlog, dpow } from '../core/dmath.ts';
import { schedule, unschedule } from './calendar.ts';
import { checker } from './check.ts';
import { electorsByCensus, leanShare, nominatingContests, presidentialContestDates, sameWeekdayInYear, type NominatingContest } from './data.ts';
import { note, on } from './hooks.ts';
import { count, isReal, num, pct, usLog } from './log.ts';
import { kindOf, RUNG, USPS } from './office.ts';
import { currents, dist, drawCurrent, live, majors, pushCurrent, viable } from './parties.ts';
import { create, isFict, latentKey, person, persons, promote, realCanRun, realLeaves, touch, traits } from './people.ts';
import * as RACE from './race.ts';
import { fedNum, fedRule, nextRegular, raceRules, termLimit } from './rules.ts';
import { holder, station, termEnd } from './seats.ts';
import { clamp, clamp01, r4, rngFor, softmax, usOf, yearOf } from './util.ts';
import { baseline, resolve, type VCand } from './voters.ts';

/** `inc`: pártonként a hivatalban lévő elnök újraindulásáról hozott döntés: [a választás éve, a személy, indul-e]. */
declare module './types.ts' { interface UsExt { primaries?: { inc: Record<PartyId, [number, Pid, 0 | 1]> } } }

type Cand = UsNomination['c'][number];

// ---------------------------------------------------------------- állandók
/**
 * Az elnökjelölési küzdelem együtthatói. Mind modellfeltevés; az adatcsomag a jelöltek számáról és állásáról nem tartalmaz mércét, ezért a céljuk a tervben rögzített két sáv:
 * a küldöttek első harmada után a jelöltek effektív száma a nyitott küzdelmek legalább 80%-ában 2 alá csökken, és a többfordulós konvenció legfeljebb 5% (mérés: tests/usa-primaries.test.ts).
 * Háttér a hivatalban lévő elnökhöz (`inc`, `chall`): az újrainduló elnökök jelölése a huszadik század óta szinte mindig sikerült (általános ismeret, az adatcsomagban nincs rá sor).
 */
const N = {
  /** a mezőny nagysága: nyitott küzdelemben alap és a sorsolt többlet felső határa; hivatalban lévő elnök mellett legfeljebb ennyi kihívó */
  open: 5, openX: 6, chall: 2,
  /** a kihívó megjelenésének esélye: alap, az elnöki megítélés 45 alatti hiányának (pontonként) és a párt hitelvesztésének hatása */
  chBase: 0.1, chAp: 0.02, chDis: 0.8,
  /** szerkezeti erő (log-hasznosság): jelölti erő, ismertség, pénz, hivatalban lévő elnök, a cikluson belüli egyéni vonzerő szórása, botrány, küldöttelőny */
  q: 0.9, fame: 1.2, m: 0.35, inc: 2.6, app: 0.55, sc: 1.5, del: 2.4,
  /** azonos áramlatba tartozó jelöltek osztozásának kitevője (a voters.ts előválasztási képletével azonos érték) */
  split: 0.6,
  /** az állás heti közelítése a szerkezeti értékhez: felezési idő hetekben a láthatatlan szakaszban és a versenyek idején (a lendület felezési ideje), heti zaj szórása */
  hlInv: 12, hlPrim: 3, sd: 0.07, sdPrim: 0.05,
  /** tagállami egyéni eltérés szórása és a hazai tagállam többlete (log-hasznosság) */
  sdSt: 0.22, home: 0.8,
  /** lendület: a versenynap eredményéhez igazodás, a győzelmek többlete, és az a küldöttarány, amelynél egy versenynap hatása teljes; az első versenyek hatásának alsó határa */
  momA: 0.6, momW: 0.8, momFull: 0.1, momMin: 0.45,
  /** kiszállás: állás, amely alatt a versenyek előtt hetente, és a hetenkénti esély; versenynap után az elsőhöz mért arány, amely alatt a jelölt esélytelen, az alap- és a teljes esély; a döntött verseny esélye */
  wdS: 0.03, wdP: 0.12, wdR: 0.7, wdLo: 0.25, wdHi: 0.8, wdOver: 0.7,
  /** a kiszállt jelölt támogatóinak és küldötteinek megoszlása a többiek között: az áramlatok távolságának súlya */
  near: 6,
  /** a pénz heti közelítése az álláshoz és az állás hatása a pénzre */
  mRate: 0.06, mS: 0.5,
  /** az automatikus küldöttek aránya a választott küldöttekhez a demokraták konvencióján (az adatcsomag a számukat nem közli) */
  auto: 0.19,
  /** áramlatok visszajelzése: lendület a győztesnek és a legyőzött, legalább `lostMin` küldöttarányú áramlatoknak; a vereségszám (parties.ts: `lost`, a kiválás feltétele) */
  mom: 0.1, lostMom: 0.05, lostMin: 0.1, lost: 1,
  /** a tagállami jelölési küzdelmek (kormányzó, szenátor) hatása a tagállam népességarányával szorozva */
  stLost: 1, stMom: 0.1,
  /** legalacsonyabb és a jellemzően legmagasabb életkor (az alsó határ az alkotmányé: 35 év) */
  ageMin: 35, ageMax: 76,
} as const;
/** Elnökjelölti súly tisztségfajtánként (modellfeltevés; háttér: a jelöltek jellemzően alelnökök, kormányzók és szenátorok). A nem felsorolt fajtákból nem érkezik jelölt. */
const FROM: Readonly<Record<string, number>> = { VP: 4.2, G: 3, S: 3, C: 2, H: 1.6, LG: 1.5, AG: 1.5, SS: 1.3, M: 1.2 };
/** Ennyi pont alatt a párt inkább tisztséget nem viselő, országosan ismert (kitalált) szereplőt indít. */
const ENOUGH = 3.6;
/** A mezőny feltöltésének hónapjai (a választás előtti évben, a hónap első vasárnapján); a hivatalban lévő elnök az elsőn dönt. */
const FIELD_FROM = 2, FIELD_TO = 9;
/** A republikánus arányos időszak vége: a párt szabálya március közepéig nem enged tiszta győztes-mindent-visz elosztást (modellfeltevés; a február végi dél-karolinai kivétellel). */
const WINDOW: readonly [number, number] = [3, 15];
/** Bejutási küszöb az arányos elosztásnál, ha az adatcsomag nem ad (modellfeltevés, a demokraták dokumentált 15%-ával azonos). */
const THR = 0.15;

// ---------------------------------------------------------------- az adatcsomag mintája
interface Slot { st: number; day: number; del: number; k: 'P' | 'C'; al: 'p' | 'w' | 'm'; thr: number }
const TPL = new Map<string, Slot[]>();
const code1 = (c: string): 'p' | 'w' | 'm' | '' => (c === 'p' || c === 'w' || c === 'm' ? c : c === 'd' || c === 'n' ? 'p' : '');
/**
 * Egy párt versenyeinek mintája: a 2024-es dokumentált sorok (nap, fajta, küldöttszám); ahol a 2024-es sor elmaradt vagy hiányzik, a nap az FEC 2024-es napja, a küldöttszám a legutóbbi dokumentált.
 * A republikánus elosztási rend 2024-re nincs az adatcsomagban: a tagállam legutóbbi dokumentált (2016-os, ennek híján 2012-es) szabálya a minta (modellfeltevés).
 */
function template(code: 'D' | 'R'): readonly Slot[] {
  const had = TPL.get(code); if (had) return had;
  const all = nominatingContests(undefined, code), out: Slot[] = [], old = (st: number, f: (r: NominatingContest) => boolean): NominatingContest | undefined => { let b: NominatingContest | undefined; for (const r of all) if (r.year < 2024 && r.st === st && f(r) && (!b || r.year > b.year)) b = r; return b; };
  const alloc = (st: number): { al: Slot['al']; thr: number } => { const r = code === 'D' ? undefined : old(st, (x) => code1(x.atLarge) !== '' || code1(x.district) !== ''); return { al: r ? code1(r.atLarge) || code1(r.district) || 'p' : 'p', thr: r?.threshold ?? (code === 'D' ? THR : 0) }; };
  for (let st = 0; st < USPS.length; st++) {
    const rows = all.filter((r) => r.year === 2024 && r.st === st), held = rows.filter((r) => r.day !== null && r.kind !== 'X' && (r.delegates ?? 0) > 0), x = alloc(st);
    if (held.length) { for (const r of held) out.push({ st, day: r.day!, del: r.delegates!, k: r.kind === 'P' ? 'P' : 'C', ...x }); continue; }
    const f = presidentialContestDates(st, 2024, code), g = presidentialContestDates(st, 2024, code === 'D' ? 'R' : 'D'), day = f.primary ?? f.caucus ?? g.primary ?? g.caucus, del = Math.max(0, ...rows.map((r) => r.delegates ?? 0)) || (old(st, (r) => (r.delegates ?? 0) > 0)?.delegates ?? 0);
    if (day !== null && del > 0) out.push({ st, day, del, k: f.primary !== null || g.primary !== null ? 'P' : 'C', ...x });
  }
  out.sort((a, b) => a.day - b.day || a.st - b.st); TPL.set(code, out); return out;
}
/** A párt mintája: a demokratáké és a republikánusoké a sajátjuk; más nagy párté (ha a szimulációban azzá vált) a demokrata minta arányos elosztással. */
const codeOf = (us: UsState, id: PartyId): 'D' | 'R' => (us.par.find((p) => p.id === id)?.code === 'R' ? 'R' : 'D');

/** A legutóbbi dokumentált elektorszám (2020-as népszámlálás) és a két párt 2024-es tagállami aránya a küldöttszám arányosításához. */
let REF: { ev: readonly number[]; dem: ArrayLike<number>; nat: number } | null = null;
function ref(): NonNullable<typeof REF> {
  if (!REF) { const ev = electorsByCensus(2020) ?? [], dem = leanShare('st', 2024); let s = 0, n = 0; for (let i = 0; i < ev.length; i++) if (Number.isFinite(dem[i])) { s += ev[i] * dem[i]; n += ev[i]; } REF = { ev, dem, nat: s / Math.max(1, n) }; }
  return REF;
}
function scale(w: World, st: number, party: PartyId, code: 'D' | 'R', nat: number): number {
  const us = usOf(w), R = ref(), e0 = R.ev[st] ?? 0; if (!(e0 > 0) || !Number.isFinite(R.dem[st])) return 1;
  const pop = us.st[st].ev > 0 ? us.st[st].ev / e0 : 1, own0 = code === 'D' ? R.dem[st] / R.nat : (1 - R.dem[st]) / (1 - R.nat), top = us.env.top, i = top.indexOf(party);
  if (i < 0) return pop;
  const now = baseline(w, 'st:' + st, top, 'pres').s[i] / Math.max(0.05, nat);
  // fele-fele arányban az elektorok száma és a párt ottani ereje (a demokrata küldöttképlet két tagja)
  return 0.5 * pop + 0.5 * clamp(now / own0, 0.4, 2);
}
const natShare = (w: World, party: PartyId): number => { const top = usOf(w).env.top, i = top.indexOf(party); return i < 0 ? 0.5 : baseline(w, 'us', top, 'pres').s[i]; };

/** A tagállam küldötteinek száma a párt konvencióján (a népesség és a párt ottani ereje szerint, a dokumentált 2024-es arányokból kiindulva). */
export function delegates(w: World, st: number, party: PartyId): number {
  const code = codeOf(usOf(w), party); let doc = 0; for (const s of template(code)) if (s.st === st) doc += s.del;
  return doc > 0 ? Math.max(1, Math.round(doc * scale(w, st, party, code, natShare(w, party)))) : 0;
}
/** Az elosztás módja egy versenynél: a párt szövetségi szintű szabálya (`dnc.alloc`, `rnc.alloc`), `x` esetén a tagállami minta a republikánus arányos időszak korlátjával. */
function allocOf(w: World, code: 'D' | 'R', own: boolean, s: Slot, day: number): 'p' | 'w' | 'm' {
  const r = own ? String(fedRule(w, code === 'D' ? 'dnc.alloc' : 'rnc.alloc')) : 'p'; if (r === 'p' || r === 'w' || r === 'm') return r;
  const t = ymd(day); return s.al === 'w' && t.m === WINDOW[0] && t.d < WINDOW[1] ? 'm' : s.al;
}
/** A párt versenynaptára a megadott évre (a 2024-es minta azonos hétköznapra vetítve: becslés). */
function calendarOf(w: World, party: PartyId, y: number): UsNomination['cal'] {
  const us = usOf(w), code = codeOf(us, party), own = us.par.some((p) => p.id === party && (p.code === 'D' || p.code === 'R')), nat = natShare(w, party), k = new Map<number, number>();
  return template(code).map((s): UsNomination['cal'][number] => {
    let f = k.get(s.st); if (f === undefined) k.set(s.st, (f = scale(w, s.st, party, code, nat)));
    const day = sameWeekdayInYear(s.day, y); return [day, s.st, Math.max(1, Math.round(s.del * f)), s.k, allocOf(w, code, own, s, day)];
  }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
/**
 * Küldöttek elosztása az arányokból. `p`: arányosan a küszöböt elérők között (legnagyobb maradék); ha senki nem éri el, a küszöb az első helyezett aránya mínusz 10 pont; `w`: mind a győztesé; `m`: 50% fölött mind a
 * győztesé, különben arányosan. Az összeg mindig `n`.
 */
export function allot(n: number, s: readonly number[], k: 'p' | 'w' | 'm' | string, thr: number): number[] {
  const out = s.map(() => 0); if (!s.length || n <= 0) return out;
  let top = 0; for (let i = 1; i < s.length; i++) if (s[i] > s[top]) top = i;
  if (k === 'w' || (k === 'm' && s[top] > 0.5)) { out[top] = n; return out; }
  const cut = s[top] >= thr ? thr : Math.max(0, s[top] - 0.1), q = s.map((v) => (v >= cut && v > 0 ? v : 0)); let t = 0; for (const v of q) t += v;
  if (!(t > 0)) { out[top] = n; return out; }
  let left = n; const rem = q.map((v, i): [number, number] => { const x = (n * v) / t; out[i] = Math.floor(x + 1e-9); left -= out[i]; return [v > 0 ? x - out[i] : -1, i]; }).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let j = 0; left > 0; j++, left--) out[rem[j % rem.length][1]]++;
  return out;
}

// ---------------------------------------------------------------- lekérdezések
/** A párt elnökjelölési folyamata a megadott évben. */
export function nomination(us: UsState, party: PartyId, y: number): UsNomination | undefined { return us.el.nom.find((n) => n.pa === party && n.y === y); }
/** A párt hivatalos elnök- és alelnökjelöltje a megadott évben (ha már eldőlt). */
export function ticket(us: UsState, party: PartyId, y: number): { p: Pid; vp: Pid } | undefined { const n = nomination(us, party, y); return n && n.stg === 'done' && n.nom && n.vp ? { p: n.nom, vp: n.vp } : undefined; }
const inParty = (c: UsCand, party: PartyId): boolean => c.pa === party || (c.fu ?? []).includes(party);
/** A párt jelöltje egy követett versenyben (az előválasztás után; '' = még nincs vagy a párt nem indul). */
export function nomineeOf(us: UsState, of: OfficeKey, party: PartyId): Pid {
  if (of === 'P' || of === 'VP') { let b: UsNomination | undefined; for (const n of us.el.nom) if (n.pa === party && n.stg === 'done' && (!b || n.y > b.y)) b = n; return (of === 'P' ? b?.nom : b?.vp) ?? ''; }
  const r = RACE.raceOf(us, of); if (!r || r.stg === 'field' || r.stg === 'prim' || r.stg === 'prun') return '';
  // a továbbjutó jelzője a race.ts `w` mezője; közös előválasztásnál egy pártból több is továbbjuthat (az erősebb előválasztási eredményű számít)
  let b: UsCand | undefined; for (const c of r.c) if (c.out === undefined && c.w === 1 && inParty(c, party) && (!b || (c.pr ?? 0) > (b.pr ?? 0))) b = c;
  return b?.p ?? '';
}
/** Elnökválasztási év-e (a rendes naptár szerint). */
const presDay = (w: World, y: number): number => { const d = nextRegular(w, 'P', dayOf(y, 1, 1)); return d > 0 && yearOf(d) === y ? d : 0; };

// ---------------------------------------------------------------- tagállami előválasztási napok
/**
 * A kongresszusi és tagállami előválasztás és a második forduló napja (0 = nincs): a versenyekkel közös szabály (race.ts: `primaryDates` – páros évben az adatcsomag dokumentált vagy abból vetített napja,
 * egyébként becslés; az előválasztás hónapjának szimulált változásával áthelyezve).
 */
function stateDays(w: World, st: number, y: number): [number, number] { const { d, r } = RACE.primaryDates(w, st, y); return [d, r]; }
/** A tagállami előválasztás napja a megadott évben (elnöki, illetve tagállami és kongresszusi), és a második fordulóé, ha van ilyen szabály. 0 = nincs. Az elnöki napnál a két párt közül a korábbi. */
export function primaryDay(w: World, st: number, y: number, k: 'pres' | 'state'): number {
  if (k === 'state') return stateDays(w, st, y)[0];
  if (!presDay(w, y)) return 0;
  let b = 0; for (const c of ['D', 'R'] as const) for (const s of template(c)) if (s.st === st) { const d = sameWeekdayInYear(s.day, y); if (!b || d < b) b = d; }
  return b;
}
/** Az előválasztás második fordulójának napja (0 = a szabály nem ír elő ilyet). */
export function runoffDay(w: World, st: number, y: number): number { return stateDays(w, st, y)[1]; }
/** Van-e a páratlan évben pártonként jelölt tagállami választás az egységben. */
function votesIn(w: World, st: number, y: number): boolean {
  if (y % 2 === 0) return true; const from = dayOf(y, 1, 1);
  for (const key of ['G:' + USPS[st], `SL:${USPS[st]}-0`, `SU:${USPS[st]}-0`]) { const d = nextRegular(w, key, from); if (d > 0 && yearOf(d) === y) return true; }
  return false;
}
function planState(w: World, y: number, only = -1): void {
  for (let st = 0; st < USPS.length; st++) {
    if ((only >= 0 && st !== only) || !votesIn(w, st, y)) continue; const [p, r] = stateDays(w, st, y);
    if (p > w.day) schedule(w, p, 'prim', USPS[st]); if (r > w.day) schedule(w, r, 'prun', USPS[st]);
  }
}
const open = (r: UsRace): boolean => r.stg === 'field' || r.stg === 'prim';
/** A versenyek saját (a tagállami naptártól eltérő, pl. időközi) előválasztási napjai is a naptárba kerülnek; elmaradt nap a mai napra. */
function sweep(w: World): void {
  const last = new Int32Array(2 * USPS.length); // egy tagállam versenyeinek többnyire közös a napja: az imént felvett tétel újbóli felvétele hatástalan volna
  for (const r of usOf(w).el.races) {
    if (open(r) && r.pd !== undefined && r.pd < r.day) { if (last[r.st] !== r.pd) { last[r.st] = r.pd; schedule(w, r.pd, 'prim', USPS[r.st]); } }
    else if (r.stg === 'prun' && r.prd !== undefined && last[USPS.length + r.st] !== r.prd) { last[USPS.length + r.st] = r.prd; schedule(w, r.prd, 'prun', USPS[r.st]); }
  }
}
/** A nap előválasztásai a tagállam követett versenyeiben. */
function statePrimary(w: World, key: string, day: number, stage: 'prim' | 'prun'): void {
  const st = USPS.indexOf(key as (typeof USPS)[number]); if (st < 0) return; const us = usOf(w); let reg: boolean | undefined; const regular = (): boolean => (reg ??= stateDays(w, st, yearOf(day))[0] === day); // előválasztási nap nélküli verseny csak a tagállam rendes napján dől el
  const due = us.el.races.filter((r) => r.st === st && r.of !== 'P' && r.day > day && (stage === 'prim' ? open(r) && (r.pd === undefined ? yearOf(r.day) === yearOf(day) && regular() : r.pd <= day) : r.stg === 'prun' && (r.prd === undefined || r.prd <= day)));
  for (const r of due) { const res = RACE.decide(w, r, stage); if (res) RACE.conclude(w, r, res); if (r.stg !== 'prun') fights(w, r); }
}
/** Az országos súlyú tagállami tisztségek (kormányzó, szenátor) lezárt jelölési küzdelmei visszahatnak az áramlatokra; csak kitalált jelöltek áramlata számít. */
function fights(w: World, r: UsRace): void {
  const k = kindOf(r.of); if (k !== 'G' && k !== 'S') return; const us = usOf(w); let pop = 0; for (const u of us.st) pop += u.pop; if (!(pop > 0)) return;
  const z = us.st[r.st].pop / pop;
  for (const p of live(us)) {
    const all = r.c.filter((c) => c.pa === p.id && c.pr !== undefined).sort((a, b) => b.pr! - a.pr! || (a.p < b.p ? -1 : 1)); if (all.length < 2) continue;
    const won = all.find((c) => c.w === 1) ?? all[0], t = all.reduce((s, c) => s + c.pr!, 0), seen = new Set<string>(); if (!(t > 0)) continue;
    if (won.cu && isFict(won.p)) { seen.add(won.cu); pushCurrent(w, p.id, won.cu, { mom: N.stMom * z, lost: -N.stLost * z }); }
    for (const c of all) if (c !== won && c.cu && isFict(c.p) && c.cu !== won.cu && !seen.has(c.cu) && c.pr! / t >= N.lostMin) { seen.add(c.cu); pushCurrent(w, p.id, c.cu, { mom: -N.stMom * z * 0.5, lost: N.stLost * z }); }
  }
}

// ---------------------------------------------------------------- az elnökjelölési folyamat létrehozása
/** Az n-edik adott hétköznap a hónapban (0 = vasárnap). */
function weekdayOf(y: number, m: number, wd: number, n: number): number { const f = dayOf(y, m, 1), a = (((f + 4) % 7) + 7) % 7; return f + ((wd - a + 7) % 7) + 7 * (n - 1); }
/**
 * A konvenció döntő napja. Modellfeltevés (az adatcsomag konvenciónapot nem közöl): az elnököt nem adó párté július harmadik, az elnök pártjáé augusztus negyedik csütörtöke;
 * az előválasztás nélkül jelölő pártoké május negyedik csütörtöke, később alakult pártnál legalább 60 nappal az alakulás után, legkésőbb augusztus végén.
 */
function convDay(w: World, party: PartyId, y: number, big: boolean): number {
  if (!big) return Math.max(weekdayOf(y, 5, 4, 4), Math.min(w.day + 60, dayOf(y, 8, 31)));
  const us = usOf(w), pres = us.fed.pres.p, late = us.env.top.includes(pres) ? party === pres : party === us.env.top[0];
  return late ? weekdayOf(y, 8, 4, 4) : weekdayOf(y, 7, 4, 3);
}
/** Állít-e országos jelöltet egy kisebb párt: a motor pártjai között szerepel, vagy legalább 5% az országos aránya, és a tagállamok felében képes jelöltet állítani. */
function national(w: World, p: UsParty): boolean {
  if (p.end !== undefined || p.only !== undefined || !(p.eng === 1 || p.v >= 0.05)) return false;
  const us = usOf(w); let n = 0, k = 0; us.st.forEach((u, i) => { if (u.ev <= 0) return; n++; if (viable(w, i).includes(p.id)) k++; }); return 2 * k >= n;
}
const yearKey = (n: UsNomination): string => `${n.pa}@${n.y}`;
/** A soron következő elnökválasztás jelölési folyamatai (a választás előtti év elejétől). Ami már létezik, változatlan. */
function ensure(w: World): void {
  const us = usOf(w), day = nextRegular(w, 'P', w.day), y = yearOf(day); if (!(day > 0) || y - yearOf(w.day) > 1) return;
  const big = majors(us).map((p) => p.id);
  for (const p of live(us)) {
    const top = big.includes(p.id); if (nomination(us, p.id, y) || (!top && !national(w, p))) continue;
    // a versenyek lezárása után a nagy párt is csak konvencióval jelölhet
    const cal = top ? calendarOf(w, p.id, y) : [], ok = cal.length > 0 && cal[0][0] > w.day, conv = convDay(w, p.id, y, ok || (top && w.day < dayOf(y, 7, 1))); if (conv <= w.day || conv >= day) continue;
    let t = 0; if (ok) for (const c of cal) t += c[2];
    us.el.nom.push({ pa: p.id, y, stg: 'inv', c: [], cal: ok ? cal : [], need: ok ? Math.floor(t / 2) + 1 : 0, conv });
    if (ok) for (const c of cal) schedule(w, c[0], 'pprim', `${y}:${USPS[c[1]]}`);
    schedule(w, conv, 'conv', `${y}:${p.id}`);
  }
}

// ---------------------------------------------------------------- a mezőny
const active = (n: UsNomination): Cand[] => n.c.filter((c) => c.out === undefined);
const curOf = (p: UsParty, c: UsCand): number => (c.cu ? p.cur.findIndex((x) => x.id === c.cu && x.end === undefined) : -1);
const posOf = (p: UsParty, c: UsCand): readonly number[] => { const i = curOf(p, c); return i < 0 ? p.pos : p.cur[i].pos; };
/** Elnökké választható-e a kitalált személy: életkor, és a ciklusok száma az elnöki cikluskorláthoz mérve. */
function eligible(w: World, a: UsPerson, day: number, lim = termLimit(w, 'P'), y = yearOf(day)): boolean {
  const age = y - a.b; if (a.dead !== undefined || a.out !== undefined || age < N.ageMin) return false;
  if (lim > 0) { let k = 0; for (const s of a.car) if (s[2] === 'P') k += s[1] === 'E' ? 1 : s[1] === 'R' ? Number(s[3] ?? 1) : 0; if (k >= lim) return false; }
  return true;
}
const racing = (us: UsState): Set<Pid> => { const s = new Set<Pid>(); for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (c.out === undefined) s.add(c.p); return s; };
/** Akik már futó versenyben, jelölési küzdelemben vagy hivatalba lépésre várva állnak (ők nem vehetők fel). */
function busy(us: UsState, year: number): Set<Pid> {
  const s = racing(us); for (const n of us.el.nom) if (n.y >= year) { for (const c of n.c) s.add(c.p); if (n.vp) s.add(n.vp); }
  for (const e of us.nx) s.add(e.h); return s;
}
/** A legmagasabb viselt tisztség foka (−1: nem viselt tisztséget). */
const topRung = (a: UsPerson): number => { let m = a.of ? RUNG[kindOf(a.of)] : -1; for (const s of a.car) if ('ERAS'.includes(s[1])) m = Math.max(m, RUNG[kindOf(s[2])] ?? -1); return m; };
interface Pick { a: UsPerson; v: number; cu: string }
/** Az egyéni szándék sorsolt tagja a jelölési folyamat élettartamára (a havi bővítések ugyanazt a kulcsot kérik): csak a `us.seed`, a folyamat pártja és éve meg a személy függvénye. */
const WILL = new WeakMap<UsNomination, { k: string; m: Map<Pid, number> }>();
/** A párt számba jöhető kitalált szereplői pontszámmal: tisztség, ismertség, jelölti erő, törekvés, áramlatvezetés, a cikluson belüli egyéni szándék. A tár sorrendje a létrehozásé, a rangsor nem függ tőle. Aki az `ENOUGH` pontot nem éri el, nem indulhat, ezért kimarad. */
function bench(w: World, n: UsNomination, p: UsParty, day: number, tag: string): Pick[] {
  const us = usOf(w), no = busy(us, yearOf(w.day)), heads = new Set(p.cur.filter((c) => c.end === undefined && c.head).map((c) => c.head!)), out: Pick[] = [], lim = termLimit(w, 'P'), yd = yearOf(day), yk = yearKey(n), wk = `${us.seed}/${tag}/${yk}`;
  let W = WILL.get(n); if (!W || W.k !== wk) WILL.set(n, (W = { k: wk, m: new Map() })); const will = W.m;
  for (const a of persons(us)) {
    const id = a.id; if (a.p !== p.id || a.dead !== undefined || a.out !== undefined || a.me) continue; const age = yd - a.b; if (age < N.ageMin || (age > N.ageMax && a.of !== 'VP') || no.has(id)) continue;
    const f = a.of ? FROM[kindOf(a.of)] ?? 0 : 0, top = topRung(a), head = heads.has(id); if ((f <= 0 && !head && top < 4) || !eligible(w, a, day, lim, yd)) continue;
    let z = will.get(id); if (z === undefined) will.set(id, (z = rngFor(us, tag, `${yk}|${id}`, n.y).n(0, 0.8)));
    const v = Math.max(f, head ? 1.5 : 0, top >= 5 ? 1.8 : 0) + 2.5 * a.fame + 1.2 * a.q + 1.2 * traits(a)[0] + (head ? 0.8 : 0) - 2 * (a.sc ?? 0) - 0.12 * Math.max(0, age - 66) - 0.8 * lostBids(a) + z;
    if (v >= ENOUGH) out.push({ a, v, cu: currentFor(us, p, a, n) });
  }
  return out.sort((x, y) => y.v - x.v || Number(x.a.id.slice(1)) - Number(y.a.id.slice(1)));
}
/** Hány elnökjelölési küzdelemben vagy elnökválasztáson maradt alul. */
const lostBids = (a: UsPerson): number => { let k = 0; for (const s of a.car) if (s[2] === 'P' && (s[1] === 'P' || s[1] === 'D')) k++; return k; };
const liveCu = (p: UsParty, cu: string | undefined): boolean => cu !== undefined && p.cur.some((c) => c.id === cu && c.end === undefined);
/** A személy áramlata; ha nincs (vagy megszűnt), a párt országos előválasztói összetételéből sorsolt. */
function currentFor(us: UsState, p: UsParty, a: UsPerson, n: UsNomination): string { return liveCu(p, a.cu) ? a.cu! : drawCurrent(us, a.st, p.id, rngFor(us, 'nomcu', `${yearKey(n)}|${a.id}`, n.y).f(), p.cur.map((c) => c.wb)); }
/** Új, tisztséget nem viselő, országosan ismert kitalált szereplő (a pályaív elején, amikor a felső fokokat még valós személyek töltik be, ők adják a mezőny nagy részét). */
function outsider(w: World, n: UsNomination, p: UsParty, tag: string, k: number, cu?: string, not = -1): UsPerson {
  const us = usOf(w), r = rngFor(us, tag, `${yearKey(n)}#${k}`, n.y), u = r.f(), v = r.f(), z = r.f();
  let t = 0; const q = us.st.map((s, i) => { const x = s.ev > 0 && i !== not ? s.pop * (0.2 + (s.org[p.id]?.s ?? 0)) : 0; t += x; return x; }); let x = u * t, st = q.findIndex((a) => a > 0); for (let i = 0; i < q.length; i++) { if (q[i] <= 0) continue; st = i; if ((x -= q[i]) < 0) break; }
  // lappangó, egész tagállamra szóló tisztség viselője az adott tagállamból, ha van ilyen; különben új személy
  if (z < 0.5) for (const kind of ['TR', 'AU'] as const) {
    const h = holder(us, `${kind}:${USPS[st]}`); if (!h?.lat || h.p !== p.id) continue; const y0 = yearOf(h.since), lk = latentKey(h.of, y0);
    if (h.h !== lk) continue; const a = promote(w, lk, { st, party: p.id, cu: cu ?? (drawCurrent(us, st, p.id, v, p.cur.map((c) => c.wb)) || undefined) }); if (eligible(w, a, presDay(w, n.y) || w.day) && !busy(us, yearOf(w.day)).has(a.id)) return a;
  }
  const cc = cu ?? drawCurrent(us, st, p.id, v, p.cur.map((c) => c.wb));
  return create(w, { st, party: p.id, ...(cc ? { cu: cc } : {}), key: `P@${n.y}:${p.id}/${tag}#${k}` })!;
}
function add(w: World, n: UsNomination, p: UsParty, pid: Pid, cu: string, inc: boolean): Cand {
  const us = usOf(w), a = person(us, pid), r = rngFor(us, 'nommoney', `${yearKey(n)}|${pid}`, n.y);
  const c: Cand = { p: pid, pa: p.id, q: a ? r4(a.q) : 0, m: a ? r4(0.8 * (a.fame - 0.3) + (inc ? 0.6 : 0) + (p.cur.some((x) => x.head === pid) ? 0.2 : 0) + r.n(0, 0.3)) : 0.6, del: 0, st: [] };
  if (a && cu) c.cu = cu; if (inc) c.inc = 1;
  const others = active(n); n.c.push(c); if (a) touch(w, pid);
  // a belépő a szerkezeti erejének 60%-áról indul, a többiek aránya ehhez igazodik
  if (!others.length) c.s = 1;
  else { const t = target(w, n, p), i = active(n).indexOf(c), s0 = clamp(0.6 * t[i], 0.01, 0.9); for (const o of others) o.s = r4((o.s ?? 0) * (1 - s0)); c.s = r4(s0); }
  return c;
}
/** A hivatalban lévő elnök döntése az újraindulásról: egyetlen döntés személyenként és ciklusonként (race.ts: incumbentRuns; valós személynél a people.ts zárt eseménylistája dönt). */
function presidentRuns(w: World, n: UsNomination, day: number): boolean {
  const us = usOf(w), h = us.fed.pres; if (!h.h || h.p !== n.pa) return false;
  const x = ((us.x ??= {}).primaries ??= { inc: {} }), had = x.inc[n.pa]; if (had && had[0] === n.y && had[1] === h.h) return had[2] === 1;
  const a = person(us, h.h), ok = isReal(h.h) ? realCanRun(w, h.h, 'P') && !realLeaves(w, h.h, 'P', termEnd(w, 'P')) : !!a && eligible(w, a, day) && RACE.incumbentRuns(w, 'P', day).runs; x.inc[n.pa] = [n.y, h.h, ok ? 1 : 0]; return ok;
}
/** A hivatalban lévő elnök felvétele a mezőnybe, ha újra indul (utódlás után az új elnök is, a versenyek kezdetéig). Visszaadja, hogy indul-e; a most belépőt a `fresh` listára teszi. */
function sitting(w: World, n: UsNomination, p: UsParty, fresh: Pid[]): boolean {
  const us = usOf(w), h = us.fed.pres.h; if (!presidentRuns(w, n, presDay(w, n.y) || n.conv)) return false;
  if (!n.c.some((c) => c.p === h)) { const a = person(us, h); add(w, n, p, h, a ? currentFor(us, p, a, n) : '', true); fresh.push(h); } return true;
}
/**
 * Kiürült mezőny (az utolsó jelölt kiesett a közéletből): a legtöbb küldöttel, illetve a legjobb állással kiszállt, még elérhető jelölt visszatér; ha nincs ilyen, a párt új indulókat állít.
 * A játékos saját szereplője magától nem tér vissza: ha visszalépett, arról csak ő dönthet, a párt ilyenkor új indulókat állít.
 */
function refill(w: World, n: UsNomination, p: UsParty): void {
  const us = usOf(w); if (active(n).length) return;
  const back = n.c.filter((c) => { const a = isFict(c.p) ? person(us, c.p) : undefined; return !!a && a.me !== 1 && a.dead === undefined && a.out === undefined && a.p === n.pa; }).sort((a, b) => b.del - a.del || (b.s ?? 0) - (a.s ?? 0) || (a.p < b.p ? -1 : 1))[0];
  if (!back) { fill(w, n, p, FIELD_TO, true); return; }
  delete back.out; back.s = 1;
  usLog(w, { k: 'nom', lv: 'F', t: `{p0} visszatért az elnökjelölési küzdelembe (${p.n}).`, a: [back.p], p: [p.id], wt: 0.4, why: ['a mezőnyben 0 jelölt maradt', `korábban ${back.del} küldöttet szerzett`] });
}
/** A mezőny havi bővülése a választás előtti évben. A célszám ciklusonként rögzített; a döntés az aznapi állapotból következik. */
function fill(w: World, n: UsNomination, p: UsParty, month: number, last: boolean): void {
  const us = usOf(w), day = presDay(w, n.y) || n.conv, r = rngFor(us, 'field', 'P:' + yearKey(n), n.y), u = r.f(), v = r.f(), fresh: Pid[] = [], inc = sitting(w, n, p, fresh);
  const trust = w.countries.USA?.eco.trust ?? 0.5, weak = clamp(N.chBase + N.chAp * Math.max(0, 45 - us.env.ap) + N.chDis * p.dis, 0, 0.9);
  const goal = n.need === 0 ? 2 + Math.floor(2 * u) : inc ? 1 + (u < weak ? 1 + (v < weak ? N.chall - 1 : 0) : 0) : N.open + Math.floor(u * (N.openX + 1)), now = last ? Math.max(goal, active(n).length ? 0 : n.c.length + 2) : Math.ceil((goal * (month - FIELD_FROM + 1)) / (FIELD_TO - FIELD_FROM + 1));
  if (n.c.length < now) {
    const pool = bench(w, n, p, day, 'nomwill'), at = new Map<string, number>(); for (const c of n.c) if (c.cu) at.set(c.cu, (at.get(c.cu) ?? 0) + 1);
    for (let guard = 0; n.c.length < now && guard < 20; guard++) {
      // a zsúfolt áramlatból nehezebb elindulni; nagy intézményi bizalmatlanságnál a politikán kívüliek könnyebben jutnak szóhoz
      let b: Pick | undefined, bv = -Infinity; for (const x of pool) { const c = p.cur.find((q) => q.id === x.cu), v2 = x.v - 0.8 * Math.max(0, (at.get(x.cu) ?? 0) - goal * (c?.wb ?? 0)); if (v2 > bv) { bv = v2; b = x; } }
      const k = n.c.length, wild = rngFor(us, 'nomout', `${yearKey(n)}#${k}`, n.y).f() < clamp(0.05 + 0.4 * (0.5 - trust) + 0.5 * p.dis, 0.02, 0.4);
      let a: UsPerson, cu: string; if (b && bv >= ENOUGH && !wild) { a = b.a; cu = b.cu; pool.splice(pool.indexOf(b), 1); } else { a = outsider(w, n, p, 'nom', k); cu = currentFor(us, p, a, n); }
      if (n.c.some((c) => c.p === a.id)) continue; add(w, n, p, a.id, cu, false); at.set(cu, (at.get(cu) ?? 0) + 1); fresh.push(a.id);
    }
  }
  announce(w, n, p, fresh);
}
/** Egy bejegyzés legfeljebb négy új indulóról; valós elnök (ha a szabály egyszer engedi) csak a naplózási sablonnal nevezhető meg, ezért itt kimarad. */
function announce(w: World, n: UsNomination, p: UsParty, ids: readonly Pid[]): void {
  const a = ids.filter(isFict); if (!a.length) return; const L = active(n), top = L.slice().sort((x, y) => (y.s ?? 0) - (x.s ?? 0))[0], cur = L.map((c) => p.cur.find((x) => x.id === c.cu)).filter((x) => !!x), names = [...new Set(cur.map((c) => c.id))].map((id) => p.cur.find((x) => x.id === id)!).sort((x, y) => y.wb - x.wb).slice(0, 2);
  for (let i = 0; i < a.length; i += 4) {
    const g = a.slice(i, i + 4);
    usLog(w, { k: 'nom', lv: 'F', t: `${g.map((_, j) => `{p${j}}`).join(', ')} ${g.length > 1 ? 'indulnak' : 'indul'} az elnökjelöltségért (${p.n}, ${n.y}).`, a: g, p: [p.id], wt: 0.35,
      why: [`a mezőny ${L.length} fős, az éllovas állása ${pct(top?.s ?? 0)}`, ...(names.length ? [`az indulók áramlatainak súlya a párt szavazói között: ${names.map((c) => `${c.n} ${pct(c.wb, 0)}`).join(', ')}`] : []), ...(n.c.some((c) => c.inc) ? [`az elnöki hivatal megítélése ${num(usOf(w).env.ap)}/100`] : [])] });
  }
}
/** A játékos belépése az elnökjelölési küzdelembe (career.ts hívja). */
export function enterNomination(w: World, party: PartyId, y: number, pid: Pid): boolean {
  const us = usOf(w), n = nomination(us, party, y), a = person(us, pid), p = us.par.find((x) => x.id === party); if (!n || !p || p.end !== undefined || !a || a.p !== party || n.stg !== 'inv') return false;
  if (n.c.some((c) => c.p === pid) || !eligible(w, a, presDay(w, y) || w.day)) return false;
  add(w, n, p, pid, currentFor(us, p, a, n), us.fed.pres.h === pid); announce(w, n, p, [pid]); return true;
}
/** Kitalált jelölt kiszállása a jelölési küzdelemből (a játékosé is ezen megy át). */
export function leaveNomination(w: World, party: PartyId, y: number, pid: Pid): boolean {
  const us = usOf(w), n = nomination(us, party, y), c = n?.c.find((x) => x.p === pid && x.out === undefined), p = us.par.find((x) => x.id === party); if (!n || !c || !p || isReal(pid) || n.stg === 'done') return false;
  drop(w, n, p, [c], ['a jelölt a saját döntése alapján nem folytatta', `állása ${pct(c.s ?? 0)} volt`]); return true;
}

// ---------------------------------------------------------------- állás és kiszállás
/** Az áramlaton belüli jelöltek effektív száma az állásokból (mint a voters.ts előválasztási képletében). */
function crowd(L: readonly Cand[], idx: readonly number[]): number[] {
  return L.map((_, i) => { if (idx[i] < 0) return 1; let t = 0, q = 0; for (let j = 0; j < L.length; j++) if (idx[j] === idx[i]) { const s = Math.max(1e-4, L[j].s ?? 0); t += s; q += s * s; } return (t * t) / q; });
}
/** Az áramlat országos előválasztói súlyából és a zsúfoltságából adódó alaparány (log). */
function base(p: UsParty, L: readonly Cand[]): number[] {
  const idx = L.map((c) => curOf(p, c)), cr = crowd(L, idx), n = Math.max(1, currents(p).length); return L.map((_, i) => dlog(Math.max(1e-4, idx[i] < 0 ? 1 / n : p.cur[idx[i]].wb)) - N.split * dlog(cr[i]));
}
/** A jelöltek szerkezeti állása (az aktív jelöltek sorrendjében, összege 1). */
function target(w: World, n: UsNomination, p: UsParty): number[] {
  const us = usOf(w), L = active(n), b = base(p, L); let t = 0; for (const c of n.c) t += c.del; let left = 0; for (const c of n.cal) left += c[2]; const done = t + left > 0 ? t / (t + left) : 0;
  return softmax(L.map((c, i) => {
    const a = person(us, c.p); if (!a) return b[i] + (c.inc ? N.inc : 0) + N.m * c.m; // valós elnök: csak a hivatalban lét és a szerkezeti pénz
    return b[i] + N.q * c.q + N.fame * a.fame + N.m * c.m + (c.inc ? N.inc : 0) - N.sc * (a.sc ?? 0) + rngFor(us, 'nomappeal', `${yearKey(n)}|${c.p}`, n.y).n(0, N.app) + (t > 0 ? N.del * Math.sqrt(done) * (c.del / t) : 0);
  }));
}
const norm = (L: readonly Cand[], s: readonly number[]): void => { let t = 0; for (const v of s) t += v; L.forEach((c, i) => { c.s = r4(t > 0 ? s[i] / t : 1 / L.length); }); };
/** Egy hét: az állás a szerkezeti érték felé mozdul, a pénz az állást követi. */
function drift(w: World, n: UsNomination, p: UsParty): void {
  const us = usOf(w), L = active(n); if (L.length < 2) { if (L.length) L[0].s = 1; return; }
  const t = target(w, n, p), run = n.stg !== 'inv', k = 1 - dpow(0.5, 1 / (run ? N.hlPrim : N.hlInv)), sd = run ? N.sdPrim : N.sd;
  norm(L, L.map((c, i) => { const x = dlog(Math.max(1e-3, c.s ?? 0)); return dexp(x + k * (dlog(Math.max(1e-3, t[i])) - x) + rngFor(us, 'nomweek', `${yearKey(n)}|${c.p}`, w.day).n(0, sd)); }));
  for (const c of L) if (isFict(c.p)) c.m = r4(clamp(c.m + N.mRate * (N.mS * dlog(Math.max(1e-3, c.s ?? 0) * L.length) - c.m), -2, 3));
}
/** Jelöltek kiesése (csak kitalált): támogatóik a közelebbi áramlatok jelöltjeihez kerülnek, küldötteik szabaddá válnak (a konvencióig a nevük mellett maradnak a nyilvántartásban). */
function drop(w: World, n: UsNomination, p: UsParty, out: readonly Cand[], why: string[], lost = false): void {
  const us = usOf(w); for (const c of out) c.out = w.day; const L = active(n);
  if (L.length) { const add0 = L.map(() => 0); for (const c of out) { const q = softmax(L.map((x) => -N.near * dist(posOf(p, x), posOf(p, c)) + (x.cu === c.cu ? 0.5 : 0) + 0.5 * dlog(Math.max(1e-3, x.s ?? 0)))); q.forEach((v, i) => { add0[i] += v * (c.s ?? 0); }); } norm(L, L.map((c, i) => (c.s ?? 0) + add0[i])); }
  for (const c of out) if (n.stg !== 'inv' && person(us, c.p)?.dead === undefined) station(w, c.p, 'P', 'P');
  const lead = L.slice().sort((a, b) => (b.s ?? 0) - (a.s ?? 0))[0];
  for (let i = 0; i < out.length; i += 4) {
    const g = out.slice(i, i + 4); let free = 0; for (const c of g) free += c.del;
    usLog(w, { k: 'nom', lv: 'F', t: `${g.map((_, j) => `{p${j}}`).join(', ')} ${lost ? (g.length > 1 ? 'kiestek' : 'kiesett') : g.length > 1 ? 'kiszálltak' : 'kiszállt'} az elnökjelölési küzdelemből (${p.n}).`, a: g.map((c) => c.p), p: [p.id], wt: n.stg === 'inv' ? 0.2 : 0.35, why, fx: [...(free > 0 ? [`${free} küldött szabaddá vált`] : []), ...(lead ? [`a mezőny ${L.length} fős, az éllovas állása ${pct(lead.s ?? 0)}`] : [])] });
  }
}
/** Lefaragódás: a versenyek előtt a láthatatlan jelöltek, versenynap után az elsőtől leszakadók, a döntő többség után mindenki más. A valós személy és a játékos soha nem száll ki magától. */
function winnow(w: World, n: UsNomination, p: UsParty, contest: boolean): void {
  const us = usOf(w), L = active(n); if (L.length < 2) return; let t = 0, left = 0; for (const c of n.c) t += c.del; for (const c of n.cal) left += c[2];
  const top = L.slice().sort((a, b) => b.del - a.del || (b.s ?? 0) - (a.s ?? 0) || (a.p < b.p ? -1 : 1))[0], fav = L.slice().sort((a, b) => (b.s ?? 0) - (a.s ?? 0) || (a.p < b.p ? -1 : 1))[0], done = t + left > 0 ? t / (t + left) : 0, over = n.need > 0 && top.del >= n.need;
  const out = L.filter((c) => {
    if (c === top || c === fav || isReal(c.p) || person(us, c.p)?.me) return false; let pr = 0; const s = c.s ?? 0;
    if (n.stg === 'inv') pr = s < N.wdS && L.length > 3 && w.day > dayOf(n.y - 1, 9, 1) ? N.wdP : 0;
    else if (over || (n.need > 0 && c.del + left < n.need && top.del > 1.5 * c.del)) pr = N.wdOver;
    else if (contest) { const gap = clamp01(1 - Math.max(s / (N.wdR * (fav.s ?? 1)), t > 0 ? c.del / (N.wdR * Math.max(1, top.del)) : 0)); pr = gap <= 0 ? 0 : clamp01((N.wdLo + (N.wdHi - N.wdLo) * clamp01(done / 0.3)) * (0.4 + 0.6 * gap) + (done > 0.3 ? 0.1 : 0)); }
    return pr > 0 && rngFor(us, 'nomquit', `${yearKey(n)}|${c.p}`, w.day).f() < pr;
  });
  if (!out.length) return; const hi = Math.max(...out.map((c) => c.s ?? 0));
  drop(w, n, p, out, [`állása legfeljebb ${pct(hi)} volt, az éllovasé ${pct(fav.s ?? 0)}`, ...(t > 0 ? [`a küldöttek ${pct(done, 0)}-a dőlt el; az éllovasnak ${top.del} küldötte van, a többséghez ${n.need} kell`] : [`${ymd(w.day).y === n.y ? 'az első versenyek előtt' : 'a választás előtti év'} ${ymd(w.day).m}. hónapjában`])]);
}
/** Elhunyt, a közélettől visszavonult vagy pártot váltott jelölt kiesése; a megválasztás előtt kieső hivatalos jelölt pótlása (az elnökjelölt helyére az alelnökjelölt lép, a párt országos bizottságának döntéseként). */
function lost(us: UsState, n: UsNomination, pid: Pid): boolean { if (!isFict(pid)) return false; const a = person(us, pid); return !a || a.dead !== undefined || a.out !== undefined || a.p !== n.pa; }
function losses(w: World): void {
  const us = usOf(w), y = yearOf(w.day); for (const n of us.el.nom) {
    if (n.y < y) continue;
    // csendes nap: nincs kiesett jelölt
    let any = false; if (n.stg !== 'done') { for (const c of n.c) if (c.out === undefined && lost(us, n, c.p)) { any = true; break; } } else any = !!n.nom && !!n.vp && (lost(us, n, n.nom) || lost(us, n, n.vp)); if (!any) continue;
    const p = us.par.find((x) => x.id === n.pa); if (!p) continue; const gone = (pid: Pid): boolean => lost(us, n, pid);
    if (n.stg !== 'done') { const out = n.c.filter((c) => c.out === undefined && gone(c.p)); if (out.length) drop(w, n, p, out, [`a jelölt a ${n.y}. évi választás előtt kiesett a közéletből vagy elhagyta a pártot`, `állása ${pct(Math.max(...out.map((c) => c.s ?? 0)))} volt`], true); continue; }
    if (!n.nom || !n.vp || w.day >= presDay(w, n.y)) continue; const a = gone(n.nom), b = gone(n.vp); if (!a && !b) continue;
    const old = a ? n.nom : n.vp; if (a) n.nom = b ? runningMate(w, n, p, n.nom, [n.nom, n.vp]) : n.vp; const vp = runningMate(w, n, p, n.nom, [old, n.nom, n.vp]); n.vp = vp;
    usLog(w, { k: 'nom', lv: 'F', t: a ? `A párt országos bizottsága új jelöltpárost állított: {p0} és {p1} (${p.n}).` : `A párt országos bizottsága új alelnökjelöltet állított: {p1}, {p0} mellett (${p.n}).`, a: [n.nom, n.vp], p: [p.id], wt: 0.8, why: [`a korábbi ${a ? 'elnökjelölt' : 'alelnökjelölt'} a választás előtt ${presDay(w, n.y) - w.day} nappal kiesett`] });
  }
}

// ---------------------------------------------------------------- versenynap
/** Mennyire nyitott a párt versenye a kívülállók előtt (0…1): a legutóbbi dokumentált köre, a tagállami előválasztás szabályának szimulált változása után az új szabály. */
const OPEN = new Map<string, number>();
function openness(w: World, st: number, code: 'D' | 'R'): number {
  const of = 'G:' + USPS[st];
  if (usOf(w).st[st].ru['prim.type'] === undefined) {
    const k = code + st; let v = OPEN.get(k); if (v === undefined) { v = -1; for (const r of nominatingContests(undefined, code)) if (r.st === st) { const x = { c: 0, s: 0.5, e: 0.5, o: 1 }[r.access as 'c' | 's' | 'e' | 'o']; if (x !== undefined) v = x; } OPEN.set(k, v); }
    if (v >= 0) return v;
  }
  const t = raceRules(w, of).prim; return t === 'closed' || t === 'none' ? 0 : t === 'semi' ? 0.5 : 1;
}
/** Az évhez tartozó összes, ma esedékes verseny egyszerre: így a napon belüli feldolgozási sorrend nem hat az eredményre. */
function contests(w: World, key: string, day: number): void {
  const us = usOf(w), y = Number(key.slice(0, key.indexOf(':'))); for (const n of us.el.nom) if (n.y === y && n.stg !== 'done' && n.cal.some((c) => c[0] <= day)) contestDay(w, n, day);
}
function contestDay(w: World, n: UsNomination, day: number): void {
  const us = usOf(w), p = us.par.find((x) => x.id === n.pa), today = n.cal.filter((c) => c[0] <= day); n.cal = n.cal.filter((c) => c[0] > day); if (!p) return;
  refill(w, n, p);
  if (n.stg === 'inv') { n.stg = 'prim'; for (const c of n.c) if (c.out === undefined) c.pr = 0; }
  const L = active(n), b = base(p, L), code = codeOf(us, n.pa), own = p.code === 'D', dthr = fedNum(w, 'dnc.thr') / 100; let before = 0, left = 0, D = 0; for (const c of n.c) before += c.del; for (const c of n.cal) left += c[2]; for (const c of today) D += c[2]; const all = before + left + D;
  const sum = L.map(() => 0), wins = L.map(() => 0), pre = L.map((c) => c.s ?? 0), won: [number, number][] = [];
  for (const [d, st, del, , al] of today) {
    const cand = L.map((c, i): VCand => { const a = person(us, c.p), v = dlog(Math.max(1e-3, c.s ?? 0)) - b[i] + (a ? rngFor(us, 'nomstate', `${yearKey(n)}:${USPS[st]}|${c.p}`, d).n(0, N.sdSt) + (a.st === st ? N.home : 0) : 0), x: VCand = { pa: n.pa, v }; if (c.cu) x.cu = c.cu; return x; });
    const s = L.length > 1 ? resolve(w, 'st:' + st, cand, { kind: 'prim', sys: 'plur', day: d, party: n.pa, open: openness(w, st, code), key: `P:${yearKey(n)}:${USPS[st]}` }).s : [1];
    const thr = own ? dthr : code === 'R' ? template('R').find((x) => x.st === st)?.thr ?? 0 : THR, x = allot(del, s, al, thr); let top = 0; for (let i = 1; i < s.length; i++) if (s[i] > s[top]) top = i;
    L.forEach((c, i) => { c.del += x[i]; sum[i] += del * s[i]; }); wins[top] += del; L[top].st.push(st); won.push([st, top]);
  }
  // lendület: a nap eredménye felé igazodás és a győzelmek többlete, a nap súlyával; a tagállami átlagot a küldöttszám súlyozza
  const size = Math.max(before === 0 ? N.momMin : N.momMin * 0.6, clamp01(D / (N.momFull * all)));
  norm(L, L.map((c, i) => { const a = Math.max(1e-3, sum[i] / D), s = Math.max(1e-3, pre[i]); c.pr = r4(((c.pr ?? 0) * before + sum[i]) / (before + D)); return dexp(dlog(s) + size * (N.momA * (dlog(a) - dlog(s)) + N.momW * (wins[i] / D))); }));
  if (L.length > 1 && (before === 0 || D >= 0.06 * all)) {
    const o = L.map((_, i) => i).sort((i, j) => sum[j] - sum[i] || i - j).filter((i) => isFict(L[i].p)).slice(0, 2), lead = o[0]; let got = 0; for (const x of won) if (x[1] === lead) got++;
    if (lead !== undefined) usLog(w, { k: 'nom', lv: 'F', t: `${before === 0 ? 'Az első elnökjelölő versenyek' : 'Elnökjelölő versenynap'} (${p.n}): {p0} ${today.length > 1 ? `${today.length} versenyből ${got} helyen lett első` : got ? `megnyerte a versenyt (${USPS[today[0][1]]})` : 'a kitalált indulók közül a legjobb eredményt érte el'}${o[1] !== undefined ? ', mögötte {p1}' : ''}.`, a: o.map((i) => L[i].p), p: [p.id], wt: before === 0 ? 0.55 : 0.6,
      why: [`a nap összesített aránya ${o.map((i) => pct(sum[i] / D)).join(', ')}; előtte az állás ${o.map((i) => pct(pre[i])).join(', ')}`, `${D} küldöttről döntöttek (az összes ${pct(D / all, 0)}-a)`, ...(L[lead].cu ? [`áramlatának súlya a párt szavazói között ${pct(p.cur[Math.max(0, curOf(p, L[lead]))].wb)}`] : [])], fx: [`küldöttek: ${o.map((i) => L[i].del).join(', ')}; a többséghez ${n.need} kell`] });
  }
  winnow(w, n, p, true); if (!n.cal.length) n.stg = 'conv';
}

// ---------------------------------------------------------------- konvenció
/** Alelnökjelölt: a hivatalban lévő elnök kitalált alelnöke marad; egyébként a jelöltet áramlatban és területben kiegyensúlyozó kitalált szereplő. Más tagállamból (az elektorok a saját tagállamukból nem adhatják mindkét szavazatukat). */
function runningMate(w: World, n: UsNomination, p: UsParty, nom: Pid, not: readonly Pid[]): Pid {
  const us = usOf(w), a = person(us, nom), st = a?.st ?? -1, vp = us.fed.vp.h, v = person(us, vp), day = presDay(w, n.y) || w.day;
  if (us.fed.pres.h === nom && v && v.p === p.id && !not.includes(vp) && eligible(w, v, day)) return vp;
  const mine = n.c.find((c) => c.p === nom), pos = mine ? posOf(p, mine) : p.pos, no = busy(us, yearOf(w.day)), run = racing(us); let best: Pid = '', bv = 2.2;
  const score = (x: UsPerson, cu: string, extra: number): number => { const c = p.cur.find((q) => q.id === cu); return 1.2 * x.q + 1.2 * x.fame + 4 * Math.min(0.25, dist(c?.pos ?? p.pos, pos)) + 1.5 * (c?.wb ?? 0) * (cu !== mine?.cu ? 1 : 0.3) - 2 * (x.sc ?? 0) + extra; };
  // a legyőzött vetélytársak (küldöttarányukkal) és a párt többi ismert kitalált szereplője
  let t = 0; for (const c of n.c) t += c.del;
  const see = (x: UsPerson, cu: string, extra: number): void => { if (x.id === nom || x.st === st || x.me || not.includes(x.id) || !eligible(w, x, day)) return; const s = score(x, cu, extra + rngFor(us, 'vpwill', `${yearKey(n)}|${x.id}`, n.y).n(0, 0.35)); if (s > bv || (s === bv && x.id < best)) { bv = s; best = x.id; } };
  for (const c of n.c) { const x = person(us, c.p); if (x && x.p === p.id && !run.has(x.id)) see(x, c.cu ?? '', 0.8 + (t > 0 ? c.del / t : 0)); }
  for (const x of persons(us)) { if (x.p !== p.id || no.has(x.id) || !x.of || !(FROM[kindOf(x.of)] > 1.4)) continue; see(x, x.cu ?? '', 0.35 * FROM[kindOf(x.of)]); }
  if (best) return best;
  // nincs megfelelő szereplő: új kitalált személy, a jelölttől eltérő legsúlyosabb áramlatból
  const alt = currents(p).filter((c) => c.id !== mine?.cu).sort((x, y) => y.wb - x.wb || (x.id < y.id ? -1 : 1))[0]?.id ?? mine?.cu;
  for (let k = 0; ; k++) { const x = outsider(w, n, p, 'vp', k + 100 * not.length, alt, st); if (x.id !== nom && !not.includes(x.id) && x.st !== st) return x.id; if (k > 20) return create(w, { st: (Math.max(0, st) + 1) % 50, party: p.id, key: `P@${n.y}:${p.id}/vpx#${not.length}` })!.id; }
}
/** A küldöttek szavazása fordulónként. Az első fordulóban a kötött küldöttek a jelöltjükre, a szabaddá váltak a hozzájuk közelebbi jelöltre szavaznak; később a leggyengébb jelölt tábora átrendeződik. */
function ballots(w: World, n: UsNomination, p: UsParty): { win: Cand; ball: number; sh: number[]; L: Cand[] } {
  const us = usOf(w), L = active(n), auto = p.code === 'D', x = L.map((c) => (n.need > 0 ? c.del : (c.s ?? 0) * 1000)), near = (from: readonly number[], L2: readonly number[], y: readonly number[]): number[] => softmax(L2.map((i) => -N.near * dist(posOf(p, L[i]), from) + dlog(1 + y[i])));
  const free = n.need > 0 ? n.c.filter((c) => c.out !== undefined && c.del > 0) : [], x0 = x.slice(), idx = L.map((_, i) => i); for (const c of free) near(posOf(p, c), idx, x0).forEach((q, i) => { x[i] += q * c.del; });
  let tot = 0; for (const v of x) tot += v; if (!(tot > 0)) { L.forEach((c, i) => { x[i] = Math.max(1e-3, c.s ?? 0); }); tot = x.reduce((a, b) => a + b, 0); }
  // az automatikus küldöttek az áramlatok párton belüli befolyása (`w`) és az állás szerint sorakoznak fel
  const supers = (): void => { const q = softmax(L.map((c, i) => { const k = curOf(p, c); return dlog(Math.max(1e-3, k < 0 ? 0.3 : p.cur[k].w)) + 1.5 * dlog(1e-3 + x[i] / tot); })), a = N.auto * tot; q.forEach((v, i) => { x[i] += v * a; }); tot += a; };
  if (auto && fedNum(w, 'dnc.auto1') === 1) supers();
  const alive = new Set(idx); let ball = 1; const top = (): number => { let b = -1; for (const i of idx) if (alive.has(i) && (b < 0 || x[i] > x[b])) b = i; return b; };
  for (; x[top()] <= tot / 2 && alive.size > 1; ball++) {
    if (ball === 1 && auto && fedNum(w, 'dnc.auto1') !== 1) { supers(); if (x[top()] > tot / 2) continue; }
    // alku: a leggyengébb jelölt táborának sorsolt része (az utolsó kettő között a kisebbiké is) a közelebbi vetélytárshoz áll
    let lo = -1; for (const i of idx) if (alive.has(i) && (lo < 0 || x[i] < x[lo])) lo = i; const go = 0.35 + 0.5 * rngFor(us, 'nomballot', yearKey(n), n.conv * 100 + ball).f(), rest = idx.filter((i) => alive.has(i) && i !== lo), mv = go * x[lo];
    near(posOf(p, L[lo]), rest, x).forEach((q, j) => { x[rest[j]] += q * mv; }); x[lo] -= mv; if (x[lo] < 0.05 * tot && rest.length > 1) { near(posOf(p, L[lo]), rest, x).forEach((q, j) => { x[rest[j]] += q * x[lo]; }); x[lo] = 0; alive.delete(lo); }
  }
  return { win: L[top()], ball, sh: x.map((v) => v / tot), L };
}
function convention(w: World, key: string): void {
  const us = usOf(w), at = key.indexOf(':'), n = nomination(us, key.slice(at + 1), Number(key.slice(0, at))), p = us.par.find((x) => x.id === n?.pa); if (!n || !p || n.stg === 'done' || p.end !== undefined) return;
  refill(w, n, p); if (!active(n).length) { const a = outsider(w, n, p, 'nomx', 0); add(w, n, p, a.id, currentFor(us, p, a, n), false); }
  let all = 0; for (const c of n.c) all += c.del; const { win, ball, sh, L } = ballots(w, n, p), k = L.indexOf(win), real = isReal(win.p); win.w = 1;
  n.nom = win.p; n.vp = runningMate(w, n, p, win.p, []); n.ball = ball; n.stg = 'done'; n.cal = [];
  const why = [...(n.need > 0 ? [`az előválasztásokon a küldöttek ${pct(all > 0 ? win.del / all : 0)}-át szerezte meg (${win.del}/${all}, a többséghez ${n.need} kellett)`] : [`a konvención a küldöttek ${pct(sh[k])}-ának támogatását kapta`]),
    ball > 1 ? `az első fordulóban senkinek nem volt többsége, a ${ball}. forduló döntött` : `az első fordulóban a küldöttek ${pct(sh[k])}-a támogatta`, ...(win.cu ? [`áramlatának súlya a párt szavazói között ${pct(p.cur[Math.max(0, curOf(p, win))].wb)}`] : [])];
  n.why = why;
  // a jelöltpár tagja a saját tisztségéért futó versenyéből visszalép; a helyére a race.ts szabályai szerint kerül más
  for (const r of us.el.races) if (r.stg !== 'done' && r.stg !== 'rec' && r.of !== 'P') for (const pid of [n.nom, n.vp]) if (isFict(pid) && r.c.some((c) => c.p === pid && c.out === undefined)) RACE.withdraw(w, r, pid, [`a ${n.y}. évi elnökválasztáson a pártja jelöltpárosának tagja`]);
  // visszahatás az áramlatokra: a győztesé lendületet kap, és csökken a vereségszáma; a jelentős támogatottságú, alulmaradt áramlatok vereségszáma nő
  const by = new Map<string, number>(), tw = all > 0 ? all : 1; for (const c of n.c) if (c.cu) by.set(c.cu, (by.get(c.cu) ?? 0) + Math.max(all > 0 ? c.del / tw : c.s ?? 0, c.pr ?? 0));
  const fx: string[] = [], contested = n.c.length > 1 && !win.inc; for (const c of currents(p)) {
    if (c.id === win.cu) { pushCurrent(w, p.id, c.id, { mom: contested ? N.mom : N.mom / 2, lost: -N.lost }); fx.push(`lendületet kapott: ${c.n}`); } else if ((by.get(c.id) ?? 0) >= N.lostMin) { pushCurrent(w, p.id, c.id, { mom: -N.lostMom, lost: N.lost }); if (fx.length < 3) fx.push(`alulmaradt áramlat: ${c.n}`); }
  }
  for (const c of L) if (c !== win && isFict(c.p)) station(w, c.p, 'P', 'P'); if (!real) station(w, win.p, 'N', 'P'); station(w, n.vp, 'N', 'VP');
  if (contested && n.need > 0) { count(w, 'nom.open'); if (ball > 1) count(w, 'nom.multi'); }
  usLog(w, { k: 'conv', lv: 'F', t: real ? `A párt konvenciója megerősítette az elnök jelölését; alelnökjelölt: {p0} (${p.n}, ${n.y}).` : `A párt konvenciója elnökjelöltté választotta: {p0}; alelnökjelölt: {p1} (${p.n}, ${n.y}).`, a: real ? [n.vp] : [win.p, n.vp], p: [p.id], why, fx });
  note(w, 'party', p.id);
}

// ---------------------------------------------------------------- lépések
function week(w: World): void {
  const us = usOf(w), t = ymd(w.day), first = t.d <= 7; sweep(w); if (!us.el.nom.length) return;
  if (first && t.m <= 7) ensure(w);
  for (const n of us.el.nom) {
    if (n.stg === 'done') continue; const p = us.par.find((x) => x.id === n.pa); if (!p) continue;
    const pre = t.y < n.y; if (first && n.stg === 'inv' && (pre ? t.m >= FIELD_FROM && t.m <= FIELD_TO : n.need === 0 && !n.c.length)) fill(w, n, p, t.m, !pre);
    else if (first && n.stg === 'inv' && n.need > 0 && !(pre && t.m < FIELD_FROM)) { const x: Pid[] = []; sitting(w, n, p, x); announce(w, n, p, x); }
    drift(w, n, p); winnow(w, n, p, false);
  }
}
function year(w: World): void {
  const us = usOf(w), y = yearOf(w.day); us.el.nom = us.el.nom.filter((n) => n.y >= y - 1);
  const x = us.x?.primaries; if (x) for (const k of Object.keys(x.inc)) if (x.inc[k][0] < y) delete x.inc[k];
  ensure(w); planState(w, y); planState(w, y + 1);
}
on('init', 'primaries', (w) => { usOf(w).el.nom = []; year(w); });
on('year', 'primaries', year);
on('week', 'primaries', week);
on('day', 'primaries', (w) => { if (usOf(w).el.nom.length) losses(w); });
on('due:pprim', 'primaries', contests);
on('due:conv', 'primaries', convention);
on('due:prim', 'primaries', (w, key, day) => statePrimary(w, key, day, 'prim'));
on('due:prun', 'primaries', (w, key, day) => statePrimary(w, key, day, 'prun'));
/** Szabályváltozás: az előválasztás hónapja vagy második fordulója a tagállam még hátralévő napjait, a küldöttek elosztása a hátralévő versenyeket módosítja. */
on('rule', 'primaries', (w, key) => {
  const us = usOf(w), at = key.indexOf(':'), st = Number(key.slice(0, at)), k = key.slice(at + 1);
  if (st >= 0 && /^prim\.(month|runoff|type$)/.test(k)) { unschedule(w, 'prim', USPS[st]); unschedule(w, 'prun', USPS[st]); const y = yearOf(w.day); planState(w, y, st); planState(w, y + 1, st); sweep(w); }
  else if (st < 0 && (k === 'dnc.alloc' || k === 'rnc.alloc')) for (const n of us.el.nom) {
    if (!n.cal.length) continue; const code = codeOf(us, n.pa), c0 = us.par.find((p) => p.id === n.pa)?.code, T = template(code); for (const c of n.cal) { const s = T.find((x) => x.st === c[1]); if (s) c[4] = allocOf(w, code, c0 === 'D' || c0 === 'R', s, c[0]); }
  }
});
/** Megszűnt párt jelölési folyamata lezárul; az elnökjelöltje, ha már volt, nem indul. */
on('party', 'primaries', (w, id) => {
  const us = usOf(w); if (!us.par.some((p) => p.id === id && p.end !== undefined)) return;
  for (const n of us.el.nom) if (n.pa === id && n.y >= yearOf(w.day)) unschedule(w, 'conv', `${n.y}:${id}`);
  us.el.nom = us.el.nom.filter((n) => n.pa !== id || n.y < yearOf(w.day));
});

// ---------------------------------------------------------------- ellenőrzők
checker('primaries:state', (w, us, bad) => {
  if (!us.x?.race) return; const has = new Set(us.el.cal.filter((d) => d[1] === 'prim' || d[1] === 'prun').map((d) => d.join('/')));
  for (const r of us.el.races) {
    const d = open(r) ? r.pd : r.stg === 'prun' ? r.prd : undefined; if (d === undefined || d <= w.day || d >= r.day) continue;
    // páros évben a rendes nap az év elejétől a naptárban áll; a többi (időközi, páratlan évi) napot a vasárnapi átnézés veszi fel, ezért ott csak az utolsó héten kötelező
    if (d - w.day > 7 && (r.sp === 1 || yearOf(r.day) > yearOf(us.at.y || us.d0) + 1 || yearOf(r.day) % 2 !== 0 || !stateDays(w, r.st, yearOf(r.day)).includes(d))) continue;
    if (!has.has(`${d}/${r.stg === 'prun' ? 'prun' : 'prim'}/${USPS[r.st]}`)) bad(`${r.id}: az előválasztás napja nincs a naptárban`);
  }
});
checker('primaries:nom', (w, us, bad) => {
  const seen = new Set<string>(); if (us.el.nom.length > 12) bad(`${us.el.nom.length} jelölési folyamat`);
  for (const n of us.el.nom) {
    const id = yearKey(n); if (seen.has(id)) bad('ismétlődő jelölési folyamat: ' + id); seen.add(id); if (!us.par.some((p) => p.id === n.pa)) bad('ismeretlen párt: ' + id);
    let d = 0, left = 0; const who = new Set<Pid>(); for (const c of n.cal) left += c[2]; if (n.c.length > 40) bad(`${id}: ${n.c.length} jelölt`);
    for (const c of n.c) {
      d += c.del; if (who.has(c.p)) bad(`${id}: kétszer szereplő jelölt: ${c.p}`); who.add(c.p); if (!Number.isInteger(c.del) || c.del < 0) bad(`${id}: hibás küldöttszám (${c.del})`);
      // valós személy csak a hivatalban lévő elnök lehet; áramlata, ereje, kiszállása nincs
      if (isReal(c.p)) { if (!c.inc || c.cu !== undefined || c.q !== 0 || c.out !== undefined) bad(`${id}: valós személy csak semleges adatokkal, hivatalban lévőként indulhat`); } else if (!us.ppl.a[c.p]) { if (n.stg !== 'done') bad(`${id}: ismeretlen jelölt: ${c.p}`); }
    }
    if (n.vp && isReal(n.vp)) bad(`${id}: az alelnökjelölt valós személy`);
    if (n.stg !== 'done' && n.need > 0 && n.need !== Math.floor((d + left) / 2) + 1) bad(`${id}: a küldöttek összege ${d} + ${left}, a többség küszöbe ${n.need}`);
    if (n.stg === 'inv' && d > 0) bad(`${id}: küldöttek a versenyek előtt`); if (n.stg === 'done' ? !n.nom || !n.vp || n.nom === n.vp : !!n.nom) bad(`${id}: a jelöltpáros és a szakasz nem egyezik (${n.stg})`); if (n.stg === 'conv' && n.cal.length) bad(`${id}: hátralévő versenyek a konvenciós szakaszban`);
    if (n.stg !== 'done') {
      if (!us.el.cal.some((c) => c[1] === 'conv' && c[2] === `${n.y}:${n.pa}` && c[0] === n.conv)) bad(`${id}: a konvenció nincs a naptárban`);
      for (const c of n.cal) { if (c[0] < w.day) bad(`${id}: elmaradt verseny (${USPS[c[1]]})`); if (!us.el.cal.some((x) => x[0] === c[0] && x[1] === 'pprim' && x[2] === `${n.y}:${USPS[c[1]]}`)) { bad(`${id}: a verseny nincs a naptárban (${USPS[c[1]]})`); break; } }
      const L = active(n); let s = 0; for (const c of L) s += c.s ?? 0; if (L.length && Math.abs(s - 1) > 0.01) bad(`${id}: az állások összege ${s}`);
    }
  }
});
