/**
 * Helyi választások: polgármesterek (a nagyvárosoké névvel követett verseny, a közép- és kisvárosoké tömegesen), városi tanácsok, megyei vezetők, seriffek és helyi ügyészek
 * (ahol a tisztség választott), megyei testületek, iskolaszékek. A helyi választások napja és pártjellege a tagállam szabályaiból következik (ahol nincs dokumentált adat:
 * jelölt modellfeltevés); a pártonkívüli tisztségek betöltőinek tömbhöz húzása csak összesítve, becslésként jelenik meg.
 * A tömegesen kezelt helyi tisztségek betöltői a választás napján lépnek hivatalba (a modell egyszerűsítése).
 * A helyi tisztségviselők a pályalépcső alsó fokai: innen érkeznek a tagállami és szövetségi jelöltek (race.ts: emerge).
 *
 * Írt mezők: `us.loc.city[].up`.
 * Események: `init`, `year` (naptár), `due:gen` (a szövetségi nappal egybeeső helyi választások), `due:local`, `due:special` (helyi kulcsok), `seated`.
 *
 * Kiegészítések:
 *  - `rule`: az önkormányzati választás idejét érintő szabályváltozás után a naptár és a `city[].up` újraszámolódik; `load`: a saját állapot pótlása. A tömbjeleket a két országos tömb cseréjekor a voters.ts fordítja.
 *  - `local` tételek kulcsai: tagállam kódja (a tagállam minden aznap soron lévő helyi tisztsége), illetve `pl:<n>` (egyetlen, a tagállam rendjétől eltérő évben választó város: polgármester és tanács).
 *  - A főváros polgármestere a `G:DC` kulcson él (elect-state.ts); itt csak a tanácsa választ.
 *  - Pártonkívüli tisztségnél a tömörített oszlopban a tömb jele áll (`A` = `top[0]`, `B` = `top[1]`), névvel követett polgármesternél a hely pártja `~`. A kezdőnapi valós betöltő mellett álló,
 *    forrásból vett párthozzárendelés változatlan marad, amíg ő tölti be a helyet; utódjára a program nem viszi tovább.
 */
import type { PartyId, World } from '../world/types.ts';
import { UNKNOWN, VACANT, type OfficeKey, type Pid, type UsRace, type UsSeatCols, type UsState } from './types.ts';
import type { VoteKind } from './voters.ts';
import { ABSENT, EMPTY, IND, NODATA, NONPART, chOf, decQ, encQ, idAt } from './cols.ts';
import { hashString } from '../core/rng.ts';
import { dayOf, ymd } from '../core/calendar.ts';
import { clamp, encYear, expit, logit, usOf, yearAt, yearOf } from './util.ts';
import { DC, OF, USPS, parseOffice, stOf, type OfficeKind } from './office.ts';
import { note, on } from './hooks.ts';
import { checker } from './check.ts';
import { WHY, count, int, isReal, pct, personEvent, pp, usLog } from './log.ts';
import { schedule, unscheduleIf } from './calendar.ts';
import { electionDay, nextRegular, raceRules, termStart } from './rules.ts';
import { bodySeats, elect, electOf, holder, putCol, putSeat, schoolOffset, seat, station, vacate } from './seats.ts';
import { create, isFict, latentKey, promote, realCanRun, realLeaves, stored } from './people.ts';
import { drawCurrent, label } from './parties.ts';
import { lean, resolveMany } from './voters.ts';
import { batch, conclude, decide, defeat, originSign, type BatchOut, type BatchSeat } from './race.ts';
import { codes, text } from './elect-state.ts';
import { countyCols, faceCols, facesOf, leanFace24, mayorRows, placeCol, placeCount, placeNames, placeTierCount, schoolCol, schoolCount } from './data.ts';

/** `gd`: az utolsó általános választási nap, amelynek a helyi része lezajlott; `to`: eddig a napig vannak felvéve a helyi választások a naptárba. */
interface Ext { gd: number; to: number }
declare module './types.ts' {
  interface UsExt {
    'elect-local'?: Ext;
  }
}
const start = (us: UsState): Ext => ({ gd: 0, to: us.d0 });
const ext = (us: UsState): Ext => ((us.x ??= {})['elect-local'] ??= start(us));

// ================================================================ paraméterek (modellfeltevések)
/**
 * Az utódok eredete tisztségfajtánként [jel, súly] (modellfeltevés): az adatcsomag nem tartalmaz mércét a helyi tisztségviselők korábbi pályájára, ezért a súlyok csak a nagyságrendet követik:
 * a testületi tagok többsége a közéleten kívülről érkezik, a seriffek és ügyészek jellemzően hivatásos pályáról, a nagyvárosi polgármesterek nagyobb része viselt már választott tisztséget.
 * A `race.ts` jelöltállítása és a pályastatisztika ezt az oszlopot olvassa.
 */
type Orig = readonly (readonly [string, number])[];
const ORIG_MAYOR: Record<1 | 2 | 3, Orig> = {
  1: [['-', 0.36], ['c', 0.40], ['b', 0.05], ['e', 0.05], ['l', 0.08], ['u', 0.05], ['s', 0.01]],
  2: [['-', 0.42], ['c', 0.47], ['b', 0.03], ['e', 0.02], ['l', 0.02], ['u', 0.01], ['s', 0.03]],
  3: [['-', 0.46], ['c', 0.48], ['b', 0.02], ['e', 0.01], ['s', 0.03]],
};
const ORIG: Record<'CE' | 'SH' | 'DA' | 'CB' | 'CC' | 'SB', Orig> = {
  CE: [['-', 0.28], ['b', 0.32], ['m', 0.10], ['c', 0.06], ['e', 0.08], ['l', 0.11], ['u', 0.05]],
  SH: [['-', 0.94], ['e', 0.03], ['c', 0.02], ['b', 0.01]],
  DA: [['-', 0.92], ['c', 0.02], ['b', 0.01], ['e', 0.02], ['l', 0.03]],
  CB: [['-', 0.68], ['c', 0.12], ['m', 0.09], ['s', 0.07], ['e', 0.02], ['l', 0.02]],
  CC: [['-', 0.86], ['s', 0.08], ['b', 0.04], ['l', 0.02]],
  SB: [['-', 0.97], ['c', 0.03]],
};
/** Szomszédságok közti különbség egy testület helyei között: a megye lapjainak népességgel súlyozott alapértékeit annyi egyenlő részre osztjuk, ahány hely van; a körzetek vegyes összetétele és az egész egységre szóló helyek miatt ennek ennyiszerese érvényesül (modellfeltevés, dokumentált mérce nélkül). */
const WARD_MIX = 0.6;
/** Megyei testületnél és kisvárosi tanácsnál, ahol csak a `top[0]` tömb aránya ismert: a helyek aránya ennyiszer élesebben követi a szavazatok log-esélyét (többségi helyosztás; modellfeltevés, a helyenként vezetett testületekhez igazítva). */
const SHARE_K = 2;
/** Egy (a helyek felét érintő) választáson az összetétel ennyivel közelít a szavazatokból következő arányhoz: a helyek fele nincs soron, a soron lévők nagyobb részét a hivatalban lévők megtartják (modellfeltevés). */
const SHARE_STEP = 0.3;
/**
 * Feszült iskolakörzetben a testület tagjai gyakrabban nem indulnak újra: a nem indulás többletesélye SB_TEN·(feszültség − SB_CALM), legfeljebb SB_MAX (a feszültséget a local.ts vezeti: `loc.sb.ten`, 0…1, kezdőnapi mediánja ≈ 0,39).
 * Modellfeltevés; dokumentált mérce nincs az adatcsomagban (a 2021 utáni iskolaszéki viták idején közismerten nőtt a cserélődés). Valós személyre nem hat.
 */
const SB_TEN = 0.35, SB_CALM = 0.4, SB_MAX = 0.2;
/** Ennyi napon belül hivatalba lépő megválasztottnál a megüresedett helyre nincs átmeneti betöltő (modellfeltevés: a választás és a hivatalba lépés leghosszabb időköze). */
const WAIT_DAYS = 90;
/** Naptár: legfeljebb ennyi nappal előre (26 hónap; types.ts: UsElections.cal). */
const AHEAD = 791;

type Bloc = 'A' | 'B';
type Kind = 'M' | 'CE' | 'SH' | 'DA' | 'CB' | 'CC' | 'SB';
const LOCAL_KINDS = new Set<OfficeKind>(['M', 'CE', 'SH', 'DA', 'CB', 'CC', 'SB']);
const ONE = [['CE', 'ex'], ['SH', 'sh'], ['DA', 'da']] as const;
/** Az önkormányzati (városi, iskolaszéki) választás idejét meghatározó szabálykulcsok. */
const TIMING = /^\d+:muni\.time$/;

// ================================================================ statikus mutatók az adatcsomagból (a világ állapotától függetlenek)
const once = <T>(f: () => T): (() => T) => { let v: T | undefined; return () => (v ??= f()); };
const nCity = once(() => placeTierCount(1));
/** Városok, ahol az adatcsomag közli a következő választás évét (ezek ciklusa egyedi, a többié a tagállam rendjéből következik). */
const docYear = once(() => { const s = new Set<number>(); for (const m of mayorRows()) if (m.nextElection > 0 && m.place >= 0) s.add(m.place); return s; });
const isDoc = once(() => { const f = new Uint8Array(placeCount()); for (const i of docYear()) f[i] = 1; return f; });
const lists = <T extends ArrayLike<number>>(st: T): number[][] => { const o: number[][] = USPS.map(() => []); for (let i = 0; i < st.length; i++) o[st[i]].push(i); return o; };
const placesBy = once(() => lists(placeCol('st')));
const countiesBy = once(() => lists(countyCols().st));
const schoolsBy = once(() => lists(schoolCol('st')));
const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
const allPlaces = once(() => upTo(placeCount())), allCounties = once(() => upTo(countyCols().st.length)), allSchools = once(() => upTo(schoolCount()));
/** Megyék önálló önkormányzattal (a többinek nincs megyei testülete). */
const boardOf = once(() => { const g = countyCols().gov, n = new Uint8Array(g.length); for (let i = 0; i < n.length; i++) n[i] = g[i] === 1 ? bodySeats('CB', i).n || 255 : 0; return n; }); // 255: csak összesített arány
const wards = new Map<number, Float64Array>();
/** A testület helyeinek eltérése a megye átlagától (logit, a dokumentált első párt javára pozitív; a népességgel súlyozott átlag 0). Az adatcsomag lapszintű becsléséből. */
function wardOff(cty: number, n: number): Float64Array {
  const id = cty * 64 + n, hit = wards.get(id); if (hit) return hit;
  const L = leanFace24(), P = faceCols().pop20, out = new Float64Array(n), f = Array.from(facesOf('cty', cty)).filter((i) => P[i] > 0 && Number.isFinite(L[i])).sort((a, b) => L[a] - L[b] || a - b);
  let W = 0; for (const i of f) W += P[i];
  if (W > 0) {
    let at = 0, k = 0, mean = 0; const step = W / n;
    for (const i of f) { let p = P[i]; while (p > 0) { const room = k === n - 1 ? p : Math.min(p, step * (k + 1) - at); out[k] += (room * L[i]) / step; at += room; p -= room; if (k < n - 1 && at >= step * (k + 1) - 1e-9) k++; else if (!(room > 0)) break; } }
    for (const v of out) mean += v / n; for (let j = 0; j < n; j++) out[j] = WARD_MIX * (out[j] - mean);
  }
  wards.set(id, out); return out;
}

// ================================================================ időpontok és pártjelleg
/** Az `up` kérdések memója egy lépésen belül: tagállam, fajta, a hely és a testületi hely párossága szerint egy kérdés elég (rules.ts: nextRegular). */
type Ask = (k: Kind, i: number, seat?: number) => boolean;
const KI: Record<Kind, number> = { M: 0, CC: 1, CB: 2, SB: 3, CE: 4, SH: 5, DA: 6 };
function asker(w: World, day: number): Ask {
  const memo = new Int8Array(7 * 56 * 4), own = new Map<number, boolean>(), pst = placeCol('st'), cst = countyCols().st, sst = schoolCol('st'), doc = isDoc();
  return (k, i, seat = 0) => {
    const pl = k === 'M' || k === 'CC';
    // a megyei vezető léte megyénként eltérhet (ahol nincs, ott az oszlop jele `!`), az ideje tagállamonként azonos
    if (pl && doc[i] === 1) { const id = i * 4 + (k === 'M' ? 0 : 2) + (seat & 1); let v = own.get(id); if (v === undefined) own.set(id, (v = nextRegular(w, keyOf(k, i, seat & 1), day - 1) === day)); return v; }
    const st = pl ? pst[i] : k === 'SB' ? sst[i] : cst[i], id = (KI[k] * 56 + st) * 4 + (pl ? (i & 1) * 2 : 0) + (seat & 1);
    if (memo[id] === 0) memo[id] = nextRegular(w, keyOf(k, i, seat & 1), day - 1) === day ? 1 : -1; return memo[id] > 0;
  };
}
/** A helyi tisztségek kulcsai (a fajta, az egység és a hely tiszta függvényei): a tömeges választások évről évre ugyanazt a néhány tízezer szöveget használják. */
const KEYS: Record<Kind, OfficeKey[][]> = { M: [], CE: [], SH: [], DA: [], CB: [], CC: [], SB: [] };
function keyOf(k: Kind, i: number, seat = 0): OfficeKey { const a = (KEYS[k][i] ??= []); return (a[seat] ??= keyText(k, i, seat)); }
function keyText(k: Kind, i: number, seat: number): OfficeKey {
  switch (k) { case 'M': return OF.mayor(i); case 'CC': return OF.council(i, seat); case 'CB': return OF.board(i, seat); case 'SB': return OF.school(i, seat); default: return OF.cty(k, i); }
}
/** A település polgármester-választásának következő napja a megadott nap után. */
export function nextMayoral(w: World, place: number, after: number): number {
  const of = placeCol('st')[place] === DC ? OF.st('G', DC) : OF.mayor(place), n = nextRegular(w, of, after);
  let sp = 0; for (const d of usOf(w).el.cal) if (d[0] > after && d[1] === 'special' && d[2] === of) { sp = d[0]; break; }
  return sp > 0 && (n === 0 || sp < n) ? sp : n;
}
/** A tagállam egyedi ciklusú városok nélküli mintahelyei a két párosságra (−1: nincs). */
function sample(st: number, p: 0 | 1): number { const doc = docYear(); for (const i of placesBy()[st]) if ((i & 1) === p && !doc.has(i)) return i; return -1; }
/** A tagállam helyi választási napja a megadott évben (0 = nincs): a városi és iskolaszéki választásoké, ha abban az évben nincs ilyen, a megyei tisztségeké. */
export function localElectionDay(w: World, st: number, y: number): number {
  const from = dayOf(y, 1, 1) - 1, hit = (of: OfficeKey): number => { const d = nextRegular(w, of, from); return d > 0 && yearOf(d) === y ? d : 0; };
  let best = 0; const take = (d: number): void => { if (d > 0 && (best === 0 || d < best)) best = d; };
  for (const p of [0, 1] as const) { const i = sample(st, p); if (i >= 0) { take(hit(OF.mayor(i))); take(hit(OF.council(i, 0))); take(hit(OF.council(i, 1))); } }
  const s = schoolsBy()[st][0]; if (s !== undefined) { take(hit(OF.school(s, 0))); take(hit(OF.school(s, 1))); }
  if (best) return best;
  const c = countiesBy()[st].find((i) => countyCols().gov[i] === 1); if (c === undefined) return 0;
  for (const k of ['CE', 'SH', 'DA'] as const) take(hit(OF.cty(k, c))); take(hit(OF.board(c, 0))); take(hit(OF.board(c, 1)));
  return best;
}
/** Pártalapú-e a megadott helyi tisztség választása a hatályos szabály szerint. */
export function partisan(w: World, of: OfficeKey): boolean { return raceRules(w, of).partisan; }

// ================================================================ naptár
/**
 * Helyi választási napok a (`from`, `to`] időszakban: nap → a naptári tételek kulcsai. Ahol az adott napon általános választási nap (`gen`) is van, ott az viszi a helyi tisztségeket is, külön tétel
 * nem kell. A városi tanács és a kisvárosok helyei a polgármesterekével azonos napokon választanak (a két párosság együtt lefedi őket), a megyei tisztségek mindig az általános választási napon.
 */
function items(w: World, from: number, to: number): Map<number, string[]> {
  const us = usOf(w), out = new Map<number, string[]>(), gen = new Set(us.el.cal.filter((d) => d[1] === 'gen').map((d) => d[0])), pst = placeCol('st'); if (ext(us).gd > from) gen.add(ext(us).gd);
  const each = (of: OfficeKey, f: (day: number) => void): void => { for (let d = nextRegular(w, of, from); d > 0 && d <= to; d = nextRegular(w, of, d)) f(d); };
  const put = (day: number, key: string): void => { if (gen.has(day)) return; const a = out.get(day); if (!a) out.set(day, [key]); else if (!a.includes(key)) a.push(key); };
  const bare: number[] = []; for (let y = yearOf(from); y <= yearOf(to); y++) { const d = electionDay(y); if (d > from && d <= to && !gen.has(d)) bare.push(d); }
  for (let st = 0; st < USPS.length; st++) {
    const key = USPS[st], f = (d: number): void => put(d, key); for (const p of [0, 1] as const) { const i = sample(st, p); if (i >= 0) each(OF.mayor(i), f); }
    const s = schoolsBy()[st][0]; if (s !== undefined) for (const q of [0, 1]) each(OF.school(s, q), f);
    if (bare.length) { const c = countiesBy()[st], o: OfficeKey[] = []; for (const [k] of ONE) { const i = c.find((j) => nextRegular(w, OF.cty(k, j), from) > 0); if (i !== undefined) o.push(OF.cty(k, i)); } const b = c.find((i) => boardOf()[i] > 0); if (b !== undefined) o.push(OF.board(b, 0), OF.board(b, 1)); for (const of of o) each(of, f); }
  }
  // az egyedi ciklusú városok, ha a tagállamuk aznap amúgy nem választ
  for (const i of docYear()) { const f = (d: number): void => { if (!out.get(d)?.includes(USPS[pst[i]])) put(d, 'pl:' + i); }; if (pst[i] !== DC) each(OF.mayor(i), f); each(OF.council(i, 0), f); each(OF.council(i, 1), f); }
  return out;
}
/** A naptár felvétele 26 hónapra előre. `all`: teljes újraépítés (szabályváltozás után); különben csak a még fel nem vett időszak, és a később kiírt általános választási napra eső tételek törlése. */
function plan(w: World, all = false): void {
  const us = usOf(w), x = ext(us), end = w.day + AHEAD, gen = new Set(us.el.cal.filter((d) => d[1] === 'gen').map((d) => d[0])); unscheduleIf(w, 'local', (d) => (all && d > w.day) || gen.has(d));
  const from = all ? w.day : Math.max(x.to, w.day); if (from >= end) return;
  const m = items(w, from, end); for (const day of [...m.keys()].sort((a, b) => a - b)) for (const key of m.get(day)!) schedule(w, day, 'local', key);
  x.to = end;
}
function refreshUp(w: World): void { const us = usOf(w); for (let i = 0; i < us.loc.city.length; i++) us.loc.city[i].up = nextMayoral(w, i, w.day); }

// ================================================================ segédek
/** Sorrendtől független sorsolás: a (világ, cél, nap) magból és a hely sorszámából számolt 0…1 közötti szám. */
function dice(us: UsState, what: string, day: number): (i: number, seat?: number) => number {
  const h0 = hashString(`${us.seed}/lo/${what}/${day}`);
  return (i, s = 0) => { let h = (h0 ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(s + 1, 0x85ebca77)) >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
function originOf(t: Orig, u: number): string { let x = u; for (const [c, p] of t) { x -= p; if (x < 0) return c; } return '-'; }
const tierOf = (i: number): 1 | 2 | 3 => (i < nCity() ? 1 : i < nCity() + placeTierCount(2) ? 2 : 3);
const originTable = (k: Kind, i: number): Orig => (k === 'M' ? ORIG_MAYOR[tierOf(i)] : ORIG[k]);
/** A tömb jele egy pártkódból vagy tömbjelből; '' = nem köthető egyik tömbhöz sem. */
function blocOf(us: UsState, ch: string): Bloc | '' { if (ch === 'A' || ch === 'B') return ch; const id = idAt(us, ch); return id === us.env.top[0] ? 'A' : id === us.env.top[1] ? 'B' : ''; }
const UNITS: Record<'pl:' | 'sd:' | 'cty:', string[]> = { 'pl:': [], 'sd:': [], 'cty:': [] };
const unitKey = (k: Kind, i: number): string => { const u = k === 'M' || k === 'CC' ? 'pl:' : k === 'SB' ? 'sd:' : 'cty:'; return (UNITS[u][i] ??= u + i); };
/** A valós betöltő nem indul újra: semleges távozás vagy a szabályok nem engedik (people.ts). A többi személy döntése a race.ts dolga. */
const realOpen = (w: World, pid: Pid, of: OfficeKey, day: number): boolean => !realCanRun(w, pid, of) || realLeaves(w, pid, of, termStart(w, of, day));
const partyIn = (us: UsState, ch: string): PartyId | '' => (ch === IND ? '' : idAt(us, ch) ?? '');
/** Lappangó kulcs tárolttá tétele; ha ugyanaz a kulcs már egy korábbi (azóta távozott) tárolt személyé, új személy készül. */
function personFor(w: World, key: Pid, of: OfficeKey, st: number, party: PartyId | '', home: number, u: number): Pid {
  const us = usOf(w), o = { st, party, ...(home >= 0 ? { home } : {}), ...(party ? { cu: drawCurrent(us, st, party, u) } : {}) };
  const p = promote(w, key, o); // meglévő kulcsra a korábban tárolttá vált személyt adja
  if (!p.car.length && p.of === undefined && p.out === undefined && p.dead === undefined && p.p === party) return p.id;
  return create(w, { ...o, key: `${of}@${w.day}` })!.id;
}
// ================================================================ egy választási nap
/** Egy oszlophármas munkapéldánya: `c` a nap eleji tartalom (a beolvasás ebből történik), `e` az első átíráskor készülő jelkódos másolat (nélküle az oszlop változatlan). */
interface Work { c: UsSeatCols; e: { p: Uint8Array; y: Uint8Array; o: Uint8Array } | null }
const open = (c: UsSeatCols): Work => ({ c, e: null });
const blank = (n: number): UsSeatCols => ({ p: NODATA.repeat(n), y: encYear(0).repeat(n), o: NODATA.repeat(n) });
function write(x: Work, j: number, ch: string, yc: string, o: string): void { const e = (x.e ??= { p: codes(x.c.p), y: codes(x.c.y), o: codes(x.c.o) }); e.p[j] = ch.charCodeAt(0); e.y[2 * j] = yc.charCodeAt(0); e.y[2 * j + 1] = yc.charCodeAt(1); e.o[j] = o.charCodeAt(0); }
const close = (x: Work): UsSeatCols => (x.e ? { p: text(x.e.p), y: text(x.e.y), o: text(x.e.o) } : x.c);
/** Egy soron lévő tömeges hely; egyben a közös számítás bemenete (race.ts: BatchSeat). `x`, `j`: hová íródik az eredménye, `name`: a névvel nyilvántartott betöltő, `r`: a számítás eredménye. */
interface Job extends BatchSeat { k: Kind; i: number; seat: number; x: Work | null; j: number; name: Pid; np: boolean; r: BatchOut | null }
interface Totals { n: number; known: number; kept: number; mayors: number; mKnown: number; mKept: number; ran: number; mRan: number; flips: number }

/**
 * Egy választási nap munkaadatai. A lépései (a soron lévő helyek összegyűjtése egységfajtánként, az eredmények beírása, a visszaírás) külön függvényekben állnak: a hosszú ciklusokat a fordító így egyenként, kis darabokban gyorsítja.
 * `ask`: az időpontok memója, `ref`: egyetlen tisztség (időközi választás), `one`: egyetlen település (−1: nincs), `lists`: a pártalapú és a pártonkívüli helyek, `np`: a pártjelleg memója, `cs`, `bs`: a nagyvárosi tanácsok és a helyenként
 * vezetett megyei testületek munkapéldányai, `cb`, `bd`: a csak összetételi aránnyal vezetett testületek.
 */
interface Hold {
  w: World; us: UsState; day: number; year: number; y0: number; sg: number; yc: string; ask: Ask; ref: ReturnType<typeof parseOffice> | null; one: number; jobs: Job[]; lists: [Job[], Job[]]; T: Totals; np: Int8Array; hasNames: boolean;
  cs: Map<number, Work>; bs: Map<number, Work>; cb: number[]; bd: number[]; t2: Work | null; sb: Work | null; cty: Partial<Record<'ex' | 'sh' | 'da', Work>>;
  /** a nap követett helyi versenyei tisztségkulcs szerint (egyszer kikeresve; `null`: nincs), és a sorra került, nem nagyvárosi polgármesteri versenyek */ own: Map<OfficeKey, UsRace> | null; raced: UsRace[];
}
/** Kiterjedés: `''` minden tagállam (általános választási nap), tagállam kódja, vagy `pl:<n>`. `only`: egyetlen tisztség (időközi választás). */
function hold(w: World, scope: string, day: number, only?: OfficeKey): void {
  const us = usOf(w), year = yearOf(day), gen = scope === '' && !only, kind: VoteKind = gen ? (year % 4 === 0 ? 'pres' : year % 2 === 0 ? 'mid' : 'odd') : only ? 'sp' : 'local', one = scope.startsWith('pl:') ? Number(scope.slice(3)) : -1, st0 = scope && one < 0 ? stOf(scope) : -1, n1 = nCity();
  const H: Hold = {
    w, us, day, year, y0: yearOf(us.d0) - 1, sg: us.x?.voters?.sg ?? 1, yc: encYear(year), ask: asker(w, day), ref: only ? parseOffice(only) : null, one, jobs: [], lists: [[], []], T: { n: 0, known: 0, kept: 0, mayors: 0, mKnown: 0, mKept: 0, ran: 0, mRan: 0, flips: 0 }, np: new Int8Array(9 * 56), hasNames: false,
    cs: new Map(), bs: new Map(), cb: [], bd: [], t2: null, sb: null, cty: {}, own: racesOn(us, day), raced: [],
  };
  // a hatókör egységei növekvő sorszámmal
  const places = one >= 0 ? [one] : st0 >= 0 ? placesBy()[st0] : allPlaces(), counties = st0 >= 0 ? countiesBy()[st0] : allCounties(), schools = st0 >= 0 ? schoolsBy()[st0] : allSchools();
  cityMayors(H, places); H.hasNames = Object.keys(us.loc.h).some((k) => k.charCodeAt(0) !== 77); // van-e név szerint nyilvántartott testületi tag
  cityCouncils(H, places); if (one < 0) { towns(H, places); countyPosts(H, counties); if (!H.ref || H.ref.k === 'CB') countyBoards(H, counties); if (!H.ref || H.ref.k === 'SB') schoolBoards(H, schools); }
  // ---- döntés: egy tömeges számítás a pártalapú, egy a pártonkívüli tisztségekre
  for (const L of H.lists) { if (!L.length) continue; const r = batch(w, L, { day, kind, partisan: L === H.lists[0] }); for (let q = 0; q < L.length; q++) L[q].r = r[q]; }
  record(H, results(H)); shares(H, kind); writeBack(H); decideRaced(H);
  for (let i = 0; i < n1; i++) if (us.loc.city[i].up <= day) us.loc.city[i].up = nextMayoral(w, i, day);
  if (H.T.n) report(w, H.T, scope, day, only);
}
/** A megadott nap követett helyi versenyei. */
function racesOn(us: UsState, day: number): Map<OfficeKey, UsRace> | null { let m: Map<OfficeKey, UsRace> | null = null; for (const r of us.el.races) if (r.day === day && r.stg !== 'done' && r.lv === 'L' && !m?.has(r.of)) (m ??= new Map()).set(r.of, r); return m; }
/** A soron lévő helyről követett verseny dönt-e: ekkor a tömeges számításból kimarad, és a nap végén a `decideRaced` zárja le. */
function tracked(H: Hold, k: Kind, i: number, seat = 0): boolean { const r = H.own!.get(keyOf(k, i, seat)); if (!r) return false; H.raced.push(r); return true; }
/**
 * A tömegesen is eldönthető helyek követett versenyei. Az oszlopok visszaírása után futnak: az első szimulált választásáig a testületnek nincs oszlopa, és a győztes csak létező helyre választható meg. A győztes a tisztség
 * rendje szerint (a legtöbb helyen még aznap) lép hivatalba; a második fordulót és az újraszámlálást a race.ts zárja le.
 */
function decideRaced(H: Hold): void { const { w, T } = H; for (const r of H.raced) { const x = decide(w, r, 'gen'); if (x) conclude(w, r, x); T.n++; if (r.of.startsWith('M:')) T.mayors++; } }
const due = (H: Hold, k: Kind, i: number, s = 0): boolean => { const ref = H.ref; return ref ? ref.k === k && ref.i === i && (ref.seat ?? 0) === s : H.ask(k, i, s); };
/** A testület soron lévő helyei: bit 0 a páros, bit 1 a páratlan sorszámúak (egyetlen tisztségnél a kért hely dönt). */
const which = (H: Hold, k: 'CC' | 'CB' | 'SB', i: number): number => { const { ref, ask } = H; return ref ? (ref.k === k && ref.i === i ? 3 : 0) : (ask(k, i, 0) ? 1 : 0) | (ask(k, i, 1) ? 2 : 0); };
/** Pártonkívüli-e a hely: tagállamonként és fajtánként azonos; polgármesternél a városonként dokumentált jelleg (−1, 0, 1) is számít. */
function nonpart(H: Hold, k: Kind, i: number, st: number): boolean { const { np } = H, id = (k === 'M' ? 7 + npDoc(i) : KI[k] - 1) * 56 + st; if (np[id] === 0) np[id] = partisan(H.w, keyOf(k, i, 0)) ? -1 : 1; return np[id] > 0; }
/** Egy soron lévő hely felvétele. A névvel ismert, dokumentálatlan kezdetű betöltő is hivatalban lévő. */
function add(H: Hold, k: Kind, i: number, seat: number, st: number, x: Work | null, j: number, ch: string, y: number, o: string, name: Pid, v: number): void {
  const of = keyOf(k, i, seat), p = nonpart(H, k, i, st);
  const b: Job = { of, u: unitKey(k, i), ch, y: y || (name ? H.y0 : 0), o, open: name && isReal(name) && realOpen(H.w, name, of, H.day) ? true : undefined, v: v !== 0 ? v * H.sg : undefined, k, i, seat, x, j, name, np: p, r: null };
  H.jobs.push(b); H.lists[p ? 1 : 0].push(b);
}
function body(H: Hold, k: 'CC' | 'CB' | 'SB', i: number, st: number, cty: number, n: number, off: number, m: number, x: Work): void {
  const W = cty >= 0 ? wardOff(cty, n) : null, c = x.c, { ref, hasNames } = H, names = H.us.loc.h;
  for (let s = 0; s < n; s++) if (ref ? ref.seat === s : (m & (s & 1 ? 2 : 1)) !== 0) { const j = off + s; if (H.own && tracked(H, k, i, s)) { write(x, j, c.p[j], c.y.slice(2 * j, 2 * j + 2), c.o[j]); continue; } add(H, k, i, s, st, x, j, c.p[j], yearAt(c.y, j), c.o[j], hasNames ? names[keyOf(k, i, s)] ?? '' : '', W ? W[s] : 0); }
}
/** Névvel követett nagyvárosi versenyek és a többi nagyváros. */
function cityMayors(H: Hold, places: readonly number[]): void {
  const { w, us, T } = H, pst = placeCol('st'), n1 = nCity();
  for (const i of places) {
    if (i >= n1) break; const c = us.loc.city[i];
    if (c.al || !due(H, 'M', i)) continue;
    const r = H.own?.get(OF.mayor(i)); // a mai versenyek közül: a rendes és az időközi verseny egyszerre is nyitva lehet
    if (r) { const res = decide(w, r, 'gen'); if (res) conclude(w, r, res); T.n++; T.mayors++; continue; }
    const h = c.m.h, known = h !== VACANT && h !== UNKNOWN, p = c.m.p, fp = isFict(h) ? us.ppl.a[h]?.p ?? '' : '';
    const ch = !h ? EMPTY : p === UNKNOWN ? NODATA : p === NONPART ? (fp === us.env.top[0] ? 'A' : fp === us.env.top[1] ? 'B' : NONPART) : chOf(us, p);
    add(H, 'M', i, 0, pst[i], null, i, ch, known && c.m.since > 0 ? yearOf(c.m.since) : 0, NODATA, known ? h : '', 0);
  }
}
/** Nagyvárosi tanácsok (helyenként). */
function cityCouncils(H: Hold, places: readonly number[]): void {
  const pst = placeCol('st'), pcty = placeCol('cty'), n1 = nCity();
  for (const i of places) { if (i >= n1) break; const m = which(H, 'CC', i); if (!m) continue; const n = bodySeats('CC', i).n; if (n <= 0) continue; const c = H.us.loc.city[i].cs, x = open(c.p ? c : blank(n)); H.cs.set(i, x); body(H, 'CC', i, pst[i], pcty[i], n, 0, m, x); }
}
/** Közép- és kisvárosok: a polgármester és (összetételi aránnyal) a tanács. */
function towns(H: Hold, places: readonly number[]): void {
  const { us, ref, ask } = H, pst = placeCol('st'), n1 = nCity(), t = us.loc.t2;
  for (const i of places) {
    if (i < n1) continue; const j = i - n1;
    if (due(H, 'M', i) && t.m[j] !== ABSENT && !(H.own && tracked(H, 'M', i))) { const x = (H.t2 ??= open({ p: t.m, y: t.y, o: t.o })), c = x.c; add(H, 'M', i, 0, pst[i], x, j, c.p[j], yearAt(c.y, j), c.o[j], us.loc.h[keyOf('M', i)] ?? '', 0); }
    if (!ref && (ask('CC', i, 0) || ask('CC', i, 1))) H.cb.push(i);
  }
}
function countyPosts(H: Hold, counties: readonly number[]): void {
  const { us, ref, cty } = H, cst = countyCols().st;
  for (const [k, f] of ONE) { if (ref && ref.k !== k) continue; const col = us.cty[f]; for (const i of counties) if (i < col.length && col[i] !== ABSENT && due(H, k, i) && !(H.own && tracked(H, k, i))) { const x = (cty[f] ??= open({ p: col, y: us.cty.y[f], o: us.cty.o[f] })); add(H, k, i, 0, cst[i], x, i, col[i], yearAt(x.c.y, i), x.c.o[i], us.cty.h[i]?.[k] ?? '', 0); } }
}
function countyBoards(H: Hold, counties: readonly number[]): void {
  const { us, ref, ask } = H, cst = countyCols().st, B = boardOf();
  for (const i of counties) {
    if (!B[i]) continue;
    if (B[i] === 255) { if (!ref && cst[i] <= 50 && (ask('CB', i, 0) || ask('CB', i, 1))) H.bd.push(i); continue; }
    const n = B[i], m = which(H, 'CB', i); if (m) { const x = open(us.cty.bs[i] ?? blank(n)); H.bs.set(i, x); body(H, 'CB', i, cst[i], i, n, 0, m, x); }
  }
}
function schoolBoards(H: Hold, schools: readonly number[]): void {
  const { us, day, jobs } = H, sst = schoolCol('st'), scty = schoolCol('cty');
  for (const i of schools) { const m = which(H, 'SB', i); if (!m) continue; const n = bodySeats('SB', i).n; if (n > 0) body(H, 'SB', i, sst[i], scty[i], n, schoolOffset(i), m, (H.sb ??= open(us.loc.sb))); }
  if (!H.sb) return;
  const ten = decQ('sb.ten', us.loc.sb.ten), D = dice(us, 'sbten', day); for (let q = 0; q < jobs.length; q++) { const b = jobs[q]; if (b.k === 'SB' && !(b.name && isReal(b.name)) && D(b.i, b.seat) < clamp(SB_TEN * (ten[b.i] - SB_CALM), 0, SB_MAX)) b.open = true; }
}
interface Named { b: Job; kept: boolean }
/** Az eredmények a munkapéldányokba; visszaadja a névvel nyilvántartott betöltőjű helyeket. */
function results(H: Hold): Named[] {
  const { w, us, day, T, jobs, yc, cs } = H, U = dice(us, 'origin', day), named: Named[] = [];
  // a jelek tömbje a feldolgozás alatt állandó (a pártok a választási napi lépésen belül nem változnak)
  const known = new Map<string, Bloc | ''>(), bloc = (ch: string): Bloc | '' => { let v = known.get(ch); if (v === undefined) known.set(ch, (v = blocOf(us, ch))); return v; };
  for (const b of jobs) {
    const r = b.r!, inc = b.y > 0 && b.ch !== EMPTY, kept = inc && !b.open && r.k === 'hold';
    T.n++; if (inc) { T.known++; if (r.ran) T.ran++; if (kept) T.kept++; } if (b.k === 'M') { T.mayors++; if (inc) { T.mKnown++; if (r.ran) T.mRan++; if (kept) T.mKept++; } }
    if (kept && b.x) { if (b.name) named.push({ b, kept }); continue; }
    const ch = b.np ? bloc(r.ch) || (lean(w, b.u) >= 0 ? 'A' : 'B') : r.ch; if (!kept && inc) { const was = bloc(b.ch), now = bloc(ch); if (was && now && was !== now) T.flips++; }
    if (!b.x) { bigMayor(w, b, r, ch, kept, day, cs, U(b.i, 90 + KI[b.k]), U(b.i, 80)); continue; }
    if (b.name) named.push({ b, kept });
    write(b.x, b.j, ch, yc, originOf(originTable(b.k, b.i), U(b.i, b.seat + 100 * KI[b.k])));
  }
  return named;
}
/** A névvel nyilvántartott betöltők eredménye az oszlopok cseréje előtt kerül a pályájukra (a csere üríti a helyüket). */
function record(H: Hold, named: readonly Named[]): void {
  const { w, us, day, year } = H; for (const { b, kept } of named) {
    packedResult(w, b, b.r!, kept, !!b.open, day);
    // idén megválasztott kitalált betöltő idei utódja: a párt és az év egyezése miatt az oszlopcsere nem venné észre a váltást
    if (!kept && b.y === year && isFict(b.name) && holder(us, b.of)?.h === b.name) vacate(w, b.of, 'term', { quiet: 1 });
  }
}
/** Összetételi arányok a helyenként nem vezetett testületekben. */
function shares(H: Hold, kind: VoteKind): void {
  const { w, us, day, bd, bs, cb, yc } = H, n1 = nCity();
  if (bd.length || bs.size) {
    const a = decQ('cty.bd', us.cty.bd), y = codes(us.cty.y.bd), p = bd.length ? resolveMany(w, bd.map((i) => unitKey('CB', i)), { kind, day }) : [], at = bd.slice(), v = bd.map((i, q) => moveShare(a[i], p[q]));
    for (const [i, x] of bs) { let n = 0, s = 0; for (const c of close(x).p) if (c !== NODATA && c !== EMPTY) { n++; if (blocOf(us, c) === 'A') s++; } if (n) { at.push(i); v.push(s / n); } }
    for (const i of at) { y[2 * i] = yc.charCodeAt(0); y[2 * i + 1] = yc.charCodeAt(1); } putCol(w, 'cty.bd', { p: shareCol('cty.bd', us.cty.bd, at, v, dice(us, 'bd', day)), y: text(y), o: '' });
  }
  if (cb.length) { const a = decQ('t2.cb', us.loc.t2.cb), p = resolveMany(w, cb.map((i) => unitKey('CC', i)), { kind, day }); putCol(w, 't2.cb', shareCol('t2.cb', us.loc.t2.cb, cb.map((i) => i - n1), cb.map((i, q) => moveShare(a[i - n1], p[q])), dice(us, 'cb', day))); }
}
/** Egy visszaírás oszloponként. */
function writeBack(H: Hold): void {
  const { w } = H; for (const [i, x] of H.cs) if (x.e) putCol(w, 'city.cs', close(x), i);
  for (const [i, x] of H.bs) if (x.e) putCol(w, 'cty.bs', close(x), i);
  if (H.t2?.e) putCol(w, 't2.m', close(H.t2));
  for (const [, f] of ONE) { const x = H.cty[f]; if (x?.e) putCol(w, `cty.${f}`, close(x)); }
  if (H.sb?.e) putCol(w, 'seat.p', close(H.sb));
}
/** A polgármester-választás dokumentált pártonkívülisége (−1: nincs adat): a pártjelleg memójának része. */
const npDocs = once(() => { const a = new Int8Array(placeCount()).fill(-1); for (const m of mayorRows()) if (m.place >= 0) a[m.place] = m.nonpartisan; return a; });
const npDoc = (i: number): number => npDocs()[i] ?? -1;
const moveShare = (old: number, p: number): number => { const to = clamp(expit(SHARE_K * logit(p)), 0, 1); return old === old ? old + SHARE_STEP * (to - old) : to; };
/** A megadott sorszámú elemek új értéke valószínűségi kerekítéssel, a többi elem kódja változatlan. A sorsolt szám az elem sorszámához tartozik, így nem függ attól, mely tagállamok választottak már. */
function shareCol(name: 'cty.bd' | 't2.cb', old: string, at: readonly number[], v: readonly number[], u: (i: number) => number): string {
  // egy kódolás az összes elemre; a „nincs adat” elemhez nem tartozik sorsolás, ezért a sorszám külön lép
  const c = codes(old); let q = -1; const e = encQ(name, v, () => { while (v[++q] !== v[q]); return u(at[q]); }); for (let i = 0; i < at.length; i++) c[at[i]] = e.charCodeAt(i); return text(c);
}

/** Az eredmény a tömörített helyek névvel nyilvántartott betöltőinek pályáján: újraválasztás, vereség vagy (valós személynél) semleges távozás a ciklushatáron. */
function packedResult(w: World, b: Job, r: BatchOut, kept: boolean, left: boolean, day: number): void {
  const us = usOf(w), pid = b.name, real = isReal(pid), u = unitKey(b.k, b.i), k = LOG_KIND[b.k];
  if (kept) { station(w, pid, 'R', b.of); return; }
  if (!real) { if (!us.ppl.a[pid]) return; if (!r.ran) station(w, pid, 'T', b.of); else defeat(w, pid, b.of, np(b, r), day); return; }
  if (left) { station(w, pid, 'X', b.of); personEvent(w, 'exit', pid, b.of, { why: [WHY.term], u, k, wt: 0.2, d: day }); return; }
  defeat(w, pid, b.of, np(b, r), day, '', { u, k });
}
/** Pártonkívüli tisztségnél nincs jelölésért vívott küzdelem: a hivatalban lévő leváltása választási vereség. */
const np = (b: Job, r: BatchOut): Pick<BatchOut, 'k' | 'm'> => ({ k: b.np && r.k === 'prim' ? 'new' : r.k, m: r.m });
const LOG_KIND = { M: 'lo.mayor', CC: 'lo.council', CB: 'lo.county', CE: 'lo.county', SH: 'lo.sheriff', DA: 'lo.da', SB: 'lo.school' } as const;

/**
 * Nem követett nagyvárosi polgármester-választás eredménye. A tisztség névvel él: az új betöltő kitalált személy. Ha a tanácsból érkezik, a tanács egy (azonos tömbhöz tartozó, lappangó) tagja
 * lép feljebb, és a helyére a testület kinevezettje kerül a következő tanácsválasztásig; különben a tisztség lappangó kulcsából számolt személy válik tárolttá.
 */
function bigMayor(w: World, b: Job, r: BatchOut, ch: string, kept: boolean, day: number, cs: Map<number, Work>, u: number, uc: number): void {
  const us = usOf(w), c = us.loc.city[b.i], st = placeCol('st')[b.i], d = termStart(w, b.of, day), h = c.m.h, m = clamp(r.m, 0, 1);
  if (kept) { station(w, h, 'R', b.of); elect(w, { d, of: b.of, h, p: c.m.p, by: 'el', src: 'sim', m }); note(w, 'elected', b.of); return; }
  if (b.name) {
    const real = isReal(h), left = real && realOpen(w, h, b.of, day);
    if (left) { if (d === day) station(w, h, 'X', b.of); } // januári hivatalba lépésnél a távozás állomását a seats.ts írja a ciklushatáron
    else if (real || r.ran) defeat(w, h, b.of, np(b, r), day, b.np ? '' : c.m.p);
  }
  const own = b.np ? us.env.top[ch === 'B' ? 1 : 0] : partyIn(us, ch), home = placeCol('cty')[b.i], o = originOf(ORIG_MAYOR[1], u);
  let pid: Pid = ''; if (o === 'c') { const s = councilHead(us, b.i, own, cs.get(b.i)); if (s >= 0) pid = lift(w, b.i, s, own, st, home, uc, cs.get(b.i)); }
  if (!pid) pid = personFor(w, latentKey(b.of, yearOf(day)), b.of, st, own, home, uc);
  elect(w, { d, of: b.of, h: pid, p: b.np ? NONPART : own, by: 'el', src: 'sim', m }); note(w, 'elected', b.of);
}
/** A tanács elnökének tekintett tag: a legrégebben szolgáló lappangó tag, elsőként a megadott párt (tömb) tagjai közül (modellfeltevés); −1: nincs ismert tag. `strict`: csak azonos tömbből. */
function councilHead(us: UsState, i: number, party: PartyId | '', x?: Work, strict = true): number {
  const { p, y: yy } = x ? close(x) : us.loc.city[i].cs; let best = -1, top = Infinity; const n = bodySeats('CC', i).n;
  for (let s = 0; s < n; s++) {
    const ch = p[s], y = p ? yearAt(yy, s) : 0; if (!(y > 0) || ch === undefined || ch === EMPTY || ch === NODATA || us.loc.h[OF.council(i, s)]) continue;
    const id = ch === 'A' ? us.env.top[0] : ch === 'B' ? us.env.top[1] : partyIn(us, ch), same = id === party; if (strict && !same) continue;
    const v = y + (same ? 0 : 10000); if (v < top) { top = v; best = s; }
  }
  return best;
}
/** A tanácstag tárolttá válik (feljebb lép), a helyét a testület tölti be. Visszaadja a személyt. */
function lift(w: World, i: number, s: number, party: PartyId | '', st: number, home: number, u: number, x?: Work): Pid {
  const us = usOf(w), of = OF.council(i, s), c = x ? close(x) : us.loc.city[i].cs, ch = c.p[s], y = yearAt(c.y, s), now = yearOf(w.day);
  const pid = personFor(w, latentKey(of, y), of, st, party, home, u);
  // ha a tag idén lépett be, az utódja ugyanabból a lappangó kulcsból számolódna: ekkor a hely megüresedik (választási napon a következő választásig, máskor a `seated` kezelő új személlyel tölti be)
  if (x) write(x, s, y === now ? EMPTY : ch, y === now ? encYear(0) : encYear(now), y === now ? NODATA : '-');
  else putSeat(w, of, y === now ? EMPTY : ch, y === now ? 0 : now, y === now ? NODATA : '-');
  return pid;
}

/** Összesítő bejegyzés a választási napról (személyek nélkül). */
function report(w: World, T: Totals, scope: string, day: number, only?: OfficeKey): void {
  const us = usOf(w), st = stOf(scope), [a, b] = us.env.top, lead = (us.env.p[a] ?? 0) - (us.env.p[b] ?? 0), who = label(us, lead >= 0 ? a : b).s;
  count(w, 'lo.n', T.n); count(w, 'lo.known', T.known); count(w, 'lo.kept', T.kept); count(w, 'lo.ran', T.ran); count(w, 'lo.m.known', T.mKnown); count(w, 'lo.m.ran', T.mRan); count(w, 'lo.m.kept', T.mKept);
  if (only || T.n < 5) return;
  const why = [`${int(T.known)} helyen volt ismert hivatalban lévő, közülük ${pct(T.ran / Math.max(1, T.known))} indult újra, és az indulók ${pct(T.kept / Math.max(1, T.ran))}-a maradt a helyén`, `az országos környezet eltolódása ${pp(Math.abs(lead) / 4)} (${who})`];
  if (T.flips) why.push(`${int(T.flips)} helyen a másik országos tömbhöz húzó jelölt győzött (modellbecslés)`);
  usLog(w, { k: T.mayors ? 'lo.mayor' : 'lo.council', lv: 'L', ...(st >= 0 ? { u: USPS[st] } : {}), t: `Helyi választások: ${int(T.n)} helyről döntöttek, köztük ${int(T.mayors)} polgármesteri tisztségről.`, why, wt: scope === '' ? 0.5 : 0.25, d: day });
}

// ================================================================ megüresedés
/**
 * Megüresedett helyi tisztség betöltése a következő rendes választásig (alapszabály; az adatcsomag a helyi utódlás rendjét nem közli: modellfeltevés). Nagyvárosi polgármester: a tanács
 * legrégebben szolgáló tagja lép a helyére, ennek híján kinevezett kitalált személy; a tömörített helyekre a testület lappangó kinevezettje kerül, a terület többségi tömbjéből.
 */
function fillVacancy(w: World, of: OfficeKey): void {
  const us = usOf(w), r = parseOffice(of), k = r.k as Kind, i = r.i, st = k === 'M' || k === 'CC' ? placeCol('st')[i] : k === 'SB' ? schoolCol('st')[i] : countyCols().st[i], u = dice(us, 'vac/' + of, w.day), np = !partisan(w, of);
  const side = lean(w, unitKey(k, i)) >= 0 ? 0 : 1, own = us.env.top[side];
  if (k === 'M' && i < nCity()) {
    const home = placeCol('cty')[i], s = councilHead(us, i, own, undefined, false);
    if (s >= 0) {
      const ch = us.loc.city[i].cs.p[s], p = ch === 'A' ? us.env.top[0] : ch === 'B' ? us.env.top[1] : partyIn(us, ch), y = yearAt(us.loc.city[i].cs.y, s), pid = lift(w, i, s, p, st, home, u(1));
      seat(w, of, pid, np ? NONPART : p, { by: 'succ', why: [`a városi tanács legrégebben, ${y} óta szolgáló tagja a következő választásig látja el a tisztséget`] }); return;
    }
    const pid = personFor(w, latentKey(of, yearOf(w.day)), of, st, own, home, u(1));
    seat(w, of, pid, np ? NONPART : own, { by: 'app', why: [`a tisztség megüresedett; a kinevezés a következő választásig, ${ymd(nextMayoral(w, i, w.day)).y}-ig szól`] }); return;
  }
  const y = yearOf(w.day), key = latentKey(of, y), ch = np ? (side ? 'B' : 'A') : chOf(us, own), used = stored(us, key) !== undefined, o = originOf(originTable(k, i), u(2));
  // ha az idén belépett lappangó betöltő tárolttá vált és távozott, a kulcsa foglalt: az utód új tárolt személy
  if (used) putSeat(w, of, ch, y, o, { h: personFor(w, key, of, st, own, k === 'M' || k === 'CC' ? placeCol('cty')[i] : k === 'SB' ? schoolCol('cty')[i] : i, u(1)) }); else putSeat(w, of, ch, y, o);
}

/**
 * Követett versenyből tömörített helyi tisztségbe lépett személy oszlopjelei. A hivatalba léptetés (seats.ts) a pártonkívüli tisztséghez `~` jelet ír, az eredetet nem ismeri: itt a személy tömbjének jele és a pályájából számolt
 * eredet kerül a helyükre, mint a tömegesen választott helyeken.
 */
function signed(w: World, of: OfficeKey, pid: Pid): void {
  const us = usOf(w), r = parseOffice(of), i = r.i, j = r.seat ?? 0, L = us.loc; if (r.k === 'M' && i < nCity()) return;
  const [c, q] = r.k === 'M' ? [{ p: L.t2.m, y: L.t2.y, o: L.t2.o }, i - nCity()] : r.k === 'CC' ? [L.city[i].cs, j] : r.k === 'CB' ? [us.cty.bs[i], j] : r.k === 'SB' ? [L.sb, schoolOffset(i) + j] : (() => { const f = r.k === 'CE' ? 'ex' : r.k === 'SH' ? 'sh' : 'da'; return [{ p: us.cty[f], y: us.cty.y[f], o: us.cty.o[f] }, i] as const; })();
  const ch = c.p[q], np = ch === NONPART; if (!np && c.o[q] !== NODATA) return; const p = us.ppl.a[pid]?.p ?? '';
  putSeat(w, of, np ? (p === us.env.top[0] ? 'A' : p === us.env.top[1] ? 'B' : lean(w, unitKey(r.k as Kind, i)) >= 0 ? 'A' : 'B') : ch, yearAt(c.y, q), originSign(us, pid, of), { h: pid });
}

// ================================================================ események
/** Olyan tisztség, amelyről ez a modul dönt (a főváros polgármestere a `G:DC` kulcson az elect-state.ts dolga). */
function mine(of: OfficeKey): boolean { if (of.startsWith('B:')) return false; const r = parseOffice(of); return LOCAL_KINDS.has(r.k) && !(r.k === 'M' && placeCol('st')[r.i] === DC); }
on('init', 'elect-local', (w) => { const us = usOf(w); (us.x ??= {})['elect-local'] = start(us); for (let i = 0; i < us.loc.city.length; i++) if (us.loc.city[i].up <= w.day) us.loc.city[i].up = nextMayoral(w, i, w.day); plan(w); });
on('load', 'elect-local', (w) => { ext(usOf(w)); });
on('year', 'elect-local', (w) => { plan(w); });
on('rule', 'elect-local', (w, key) => { if (!TIMING.test(key) || !usOf(w).x?.['elect-local']) return; refreshUp(w); plan(w, true); });
on('due:gen', 'elect-local', (w, key) => { ext(usOf(w)).gd = w.day; hold(w, '', w.day); note(w, 'cycle', key); });
on('due:local', 'elect-local', (w, key) => {
  if (ext(usOf(w)).gd === w.day) return; // az általános választási nap a helyi tisztségeket már eldöntötte
  if (/^pl:\d+$/.test(key) || stOf(key) >= 0) hold(w, key, w.day);
});
on('due:special', 'elect-local', (w, key) => {
  if (!mine(key)) return; const us = usOf(w), h = holder(us, key); if (!h || (h.h && isReal(h.h))) return; // valós betöltő helyére időközi választás nem írható ki
  const r = parseOffice(key), st = r.k === 'M' || r.k === 'CC' ? placeCol('st')[r.i] : r.k === 'SB' ? schoolCol('st')[r.i] : countyCols().st[r.i];
  if (nextRegular(w, key, w.day - 1) === w.day) return; // a rendes választás ugyanaznap dönt
  hold(w, USPS[st], w.day, key);
});
on('seated', 'elect-local', (w, key) => {
  const us = usOf(w); if (w.day === us.d0 || !mine(key)) return;
  const h = holder(us, key); if (!h) return; if (h.h !== VACANT) { if (isFict(h.h)) signed(w, key, h.h); return; }
  const e = electOf(us, key); if (e && e.d - w.day <= WAIT_DAYS) return;
  fillVacancy(w, key);
});

// ================================================================ ellenőrzők
checker('elect-local:up', (w, us, bad) => {
  if (!us.x?.['elect-local']) return;
  us.loc.city.forEach((c, i) => { if (c.up < w.day) bad(`${placeNames()[i]}: a következő polgármester-választás napja elmúlt`); else if (c.up > nextRegular(w, c.al ?? OF.mayor(i), w.day)) bad(`${placeNames()[i]}: a következő polgármester-választás napja nem a rendes ciklusé`); });
});
checker('elect-local:calendar', (w, us, bad) => {
  if (!us.x?.['elect-local']) return;
  // a városok polgármester-választásai: a rendes napjukon `gen` vagy a tagállamukra, illetve rájuk szóló `local` tétel áll a felvett időszakban
  const has = new Set(us.el.cal.filter((d) => d[1] === 'gen' || d[1] === 'local').map((d) => `${d[0]}${d[1] === 'gen' ? '' : d[2]}`)), pst = placeCol('st');
  us.loc.city.forEach((c, i) => { if (c.al) return; const d = nextRegular(w, OF.mayor(i), w.day); if (d > w.day && d <= us.x!['elect-local']!.to && !has.has(String(d)) && !has.has(d + USPS[pst[i]]) && !has.has(`${d}pl:${i}`)) bad(`${placeNames()[i]}: a polgármester-választás napja hiányzik a naptárból`); });
  for (const d of us.el.cal) if (d[1] === 'local') {
    if (!(d[2].startsWith('pl:') ? Number(d[2].slice(3)) < placeCount() : stOf(d[2]) >= 0)) bad('hibás helyi választási kulcs: ' + d[2]);
    if (d[2].startsWith('pl:') && us.el.cal.some((e) => e[0] === d[0] && e[1] === 'local' && e[2] === USPS[placeCol('st')[Number(d[2].slice(3))]])) bad('kétszer kiírt városi választás: ' + d[2]);
  }
});
checker('elect-local:letters', (w, us, bad) => {
  if (!us.x?.['elect-local']) return; const y0 = yearOf(us.d0 - 1), C = countyCols(), n1 = nCity();
  // a szimulációban választott betöltő: pártonkívüli tisztségnél tömbjel, pártalapúnál pártkód (a névvel nyilvántartottak és az időközben módosult szabályú tagállamok kivételével)
  const memo = new Map<string, boolean>(), np = (id: string, of: OfficeKey): boolean => { let v = memo.get(id); if (v === undefined) memo.set(id, (v = !partisan(w, of))); return v; };
  const see = (of: () => OfficeKey, id: string, ch: string, y: number, name?: Pid): void => { if (y <= y0 || name || ch === EMPTY) return; const k = np(id, of()), L = ch === 'A' || ch === 'B'; if (k !== L) bad(`${of()}: ${k ? 'pártonkívüli tisztség pártkóddal' : 'pártalapú tisztség tömbjellel'} (${ch})`); };
  for (const [k, f] of ONE) for (let i = 0; i < us.cty[f].length; i++) see(() => OF.cty(k, i), k + C.st[i], us.cty[f][i], yearAt(us.cty.y[f], i), us.cty.h[i]?.[k]);
  const st = placeCol('st'), changed = (s: number): boolean => us.st[s].ru['muni.part'] !== undefined || us.st[s].ru['sb.part'] !== undefined;
  for (let j = 0; j < us.loc.t2.m.length; j++) if (!changed(st[n1 + j])) see(() => OF.mayor(n1 + j), `M${st[n1 + j]}/${npDoc(n1 + j)}`, us.loc.t2.m[j], yearAt(us.loc.t2.y, j), us.loc.h[OF.mayor(n1 + j)]);
  us.loc.city.forEach((c, i) => { if (!changed(st[i])) for (let s = 0; s < c.cs.p.length; s++) see(() => OF.council(i, s), 'CC' + st[i], c.cs.p[s], yearAt(c.cs.y, s), us.loc.h[OF.council(i, s)]); });
});
