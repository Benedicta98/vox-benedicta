/**
 * Az eredmény megnyitása: egy lezárt választás végleges adatait adja sorba rendezve, egységről egységre.
 *
 * Ez bemutatás, nem szavazatszámlálás. Minden szám a választási jegyzőkönyvből (`ElectionRecord`) való; a modul nem becsül,
 * nem vetít előre, és nem ad részleges országos szavazatarányt. Az állás a megnyitott egységek végleges mandátumainak összege.
 * Tiszta függvények: az állapotot csak olvassák, véletlent nem használnak.
 */
import type { ElectionRecord, Nation, PartyId } from '../world/types.ts';
import { heirs } from './merge.ts';

/**
 * fptp: egy forduló, egyéni körzetek; tworound: kétfordulós; irv: rangsorolásos; mixed: egyéni körzetek és lista;
 * regional: arányos rendszer, térségenkénti szavazatarányokkal; national: csak országos eredmény van.
 */
export type Family = 'fptp' | 'tworound' | 'irv' | 'mixed' | 'regional' | 'national';
export type Order = 'margin' | 'region' | 'alpha' | 'size';
/** Miért nincs megnyitható egység: nincs tárolva, megváltozott a beosztás, vagy a körzeti győztesek nem adják ki a mandátumokat. */
export type NoUnits = 'none' | 'redrawn' | 'mismatch';
export interface RevUnit {
  id: string; name: string; /** székhely */ seat: string; region: string; regionName: string;
  /** a választók száma a mai körzeti adat szerint */ electors: number;
  /** aki a körzet mandátumát megszerezte; null, ha az egységhez nem tartozik mandátum */ winner: PartyId | null;
  /** végleges szavazatarányok csökkenő sorrendben; null, ha nincsenek megőrizve */ shares: [PartyId, number][] | null;
  /** a legtöbb szavazatot kapott párt (kétfordulós és rangsorolásos rendszerben az első fordulóban, illetve az első helyeken) */ top: PartyId | null;
  /** az első két helyezett különbsége */ margin: number | null;
  /** a legutóbbi összevethető választás valódi győztese ugyanebben a körzetben */ prev: PartyId | null;
  /** ha ez a győztes azóta beolvadt: melyik pártba */ heir?: PartyId; /** más párté lett; a beolvadással átvett körzet nem gazdacsere */ flip: boolean;
}
export type StepKind = 'unit' | 'national' | 'list';
export interface Reveal {
  id: string; kind: ElectionRecord['kind']; simulated: boolean; family: Family; reason: NoUnits | null;
  /** az egységek a megnyitás sorrendjében */ units: RevUnit[]; order: Order; orders: Order[];
  /** lépések az egységek után: országos szavazatarány, majd a listás, illetve az összes mandátum */ tail: StepKind[]; steps: number;
  /** az egységekhez tartozó végleges mandátumok pártonként */ unitSeats: Record<PartyId, number>;
  /** ami az egységeken felül jár: listás helyek, illetve arányos rendszerben minden hely */ rest: Record<PartyId, number>;
  seats: Record<PartyId, number>; list: Record<PartyId, number>; total: number; maj: number;
  /** az egységek szavazatarányai rendelkezésre állnak-e */ hasShares: boolean;
}
export interface RevState {
  step: number; /** megnyitott egységek */ opened: number; /** a megnyitott mandátumok pártonként: a megnyitott részek végleges helyeinek összege */ seats: Record<PartyId, number>; seatsOpen: number;
  /** arányos rendszerben: hány megnyitott térségben kapta a párt a legtöbb szavazatot */ lead: Record<PartyId, number>;
  /** a megnyitott mandátumok önmagukban kiadják a többséget */ majority: PartyId | null;
  national: boolean; list: boolean; done: boolean; last: RevUnit | null;
}

const total = (o: Record<string, number> | undefined): number => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
const add = (o: Record<string, number>, k: string, v = 1): void => { o[k] = (o[k] ?? 0) + v; };
const byVotes = (o: Record<PartyId, number>): [PartyId, number][] => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

/** A legutóbbi korábbi, azonos fajtájú választás. */
export const previousOf = (n: Nation, e: ElectionRecord): ElectionRecord | null => n.elections.filter((q) => q.kind === e.kind && q.day < e.day).pop() ?? null;

/** Körzeti győztesek a legutóbbi választáson, ahogyan a jegyzőkönyvben állnak. */
export const previousWinners = (n: Nation, e: ElectionRecord): Record<string, PartyId> => n.elections.filter((q) => q.kind === e.kind && q.day < e.day && q.winners && Object.keys(q.winners).length).pop()?.winners ?? {};

const KIND: Record<string, Family> = { hu: 'mixed', mmp: 'mixed', parallel: 'mixed', hu89: 'mixed', fptp: 'fptp', irv: 'irv', tworound: 'tworound', pr: 'regional', pr_regional: 'regional' };
/** A jegyzőkönyvhöz tartozó kétfordulós-e: a szavazatarány az első forduló, a győztes a végleges eredmény. */
export const firstRound = (n: Nation, e: ElectionRecord): boolean => e.kind === 'parliament' && (n.electoral.kind === 'tworound' || n.electoral.kind === 'hu89');
/** Rangsorolásos rendszer: a szavazatarány az első helyeken kapott szavazat. */
export const firstPreference = (n: Nation, e: ElectionRecord): boolean => e.kind === 'parliament' && n.electoral.kind === 'irv';

const collator = new Intl.Collator('hu', { numeric: true });
export function sortUnits(ids: string[], u: RevUnit[], o: Order): RevUnit[] {
  const at = new Map(ids.map((id, i) => [id, i])), tie = (a: RevUnit, b: RevUnit): number => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0) || (a.id < b.id ? -1 : 1);
  const f: Record<Order, (a: RevUnit, b: RevUnit) => number> = {
    margin: (a, b) => (b.margin ?? 2) - (a.margin ?? 2), region: (a, b) => collator.compare(a.regionName, b.regionName),
    alpha: (a, b) => collator.compare(a.name, b.name), size: (a, b) => a.electors - b.electors,
  };
  return [...u].sort((a, b) => f[o](a, b) || tie(a, b));
}

/** A választás megnyitási sorrendje. Ha a kért sorrendhez nincs adat (például nincsenek körzeti arányok), a térségenkénti sorrend lép a helyébe. */
export function buildReveal(n: Nation, e: ElectionRecord, want: Order = 'margin'): Reveal {
  const win = e.winners ?? {}, sh = e.shares ?? {}, seats = Object.fromEntries(Object.entries(e.seats).filter((x) => x[1] > 0)), tot = total(seats), cons = new Map(n.cons.map((c) => [c.id, c])), regs = new Map(n.regions.map((r) => [r.id, r.name]));
  const base = e.kind === 'parliament' ? KIND[n.electoral.kind] ?? 'national' : e.kind === 'local' ? 'fptp' : 'national';
  const ids = [...new Set([...Object.keys(win), ...Object.keys(sh)])], before = previousWinners(n, e), into = heirs(n, e);
  /** a korábbi győztes a saját nevén; a gazdacserét ahhoz a párthoz méri, amelyhez ma tartozik */
  const past = (id: string, w: PartyId | null): Pick<RevUnit, 'prev' | 'heir' | 'flip'> => { const prev = before[id] ?? null, heir = prev ? into.get(prev) : undefined; return { prev, ...(heir ? { heir } : {}), flip: !!w && !!prev && w !== (heir ?? prev) }; };
  let family: Family = base, reason: NoUnits | null = null, units: RevUnit[] = [], unitSeats: Record<PartyId, number> = {};
  if (!ids.length || base === 'national') { family = 'national'; reason = 'none'; }
  else if (e.kind === 'local') units = ids.filter((id) => regs.has(id)).map((id) => ({ id, name: regs.get(id)!, seat: '', region: id, regionName: regs.get(id)!, electors: n.regions.find((r) => r.id === id)!.pop, winner: win[id] ?? null, shares: null, top: null, margin: null, ...past(id, win[id] ?? null) }));
  else if (ids.some((id) => !cons.has(id))) { family = 'national'; reason = 'redrawn'; }
  else units = n.cons.filter((c) => win[c.id] || sh[c.id]).map((c) => {
    const s = sh[c.id] ? byVotes(sh[c.id]) : null, w = win[c.id] ?? null;
    return { id: c.id, name: c.name, seat: c.seat, region: c.region, regionName: regs.get(c.region) ?? c.region, electors: c.electors, winner: w, shares: s, top: s?.[0]?.[0] ?? null, margin: s && s.length ? s[0][1] - (s[1]?.[1] ?? 0) : null, ...past(c.id, w) };
  });
  if (units.length && family !== 'regional') {
    for (const u of units) if (u.winner) add(unitSeats, u.winner);
    const k = total(unitSeats), over = Object.entries(unitSeats).some(([p, v]) => v > (seats[p] ?? 0));
    // a győztesek összege nem lehet több a párt mandátumainál; tisztán egyéni rendszerben pontosan ki kell adnia azokat
    if (!k || over || (family !== 'mixed' && k !== tot)) { units = []; unitSeats = {}; family = 'national'; reason = k ? 'mismatch' : 'none'; }
  }
  const rest: Record<PartyId, number> = {}; for (const [p, v] of Object.entries(seats)) if (v - (unitSeats[p] ?? 0) > 0) rest[p] = v - (unitSeats[p] ?? 0);
  const hasShares = units.length > 0 && units.every((u) => u.shares && u.shares.length > 0);
  const orders: Order[] = units.length ? (e.kind === 'local' ? ['region', 'size'] : hasShares ? ['margin', 'region', 'alpha', 'size'] : ['region', 'alpha', 'size']) : [], order = orders.includes(want) ? want : orders[0] ?? 'region';
  const tail: StepKind[] = [...(total(e.list) > 0 ? ['national' as const] : []), ...(total(rest) > 0 ? ['list' as const] : [])];
  return { id: e.id, kind: e.kind, simulated: e.simulated, family, reason, units: sortUnits(n.cons.map((c) => c.id), units, order), order, orders, tail, steps: units.length + tail.length, unitSeats, rest, seats, list: { ...e.list }, total: tot, maj: Math.floor(tot / 2) + 1, hasShares };
}

/** Az állás `step` megnyitott lépés után (0 = még semmi, R.steps = minden megnyitva). */
export function revealAt(R: Reveal, step: number): RevState {
  const s = Math.max(0, Math.min(R.steps, Math.floor(step))), opened = Math.min(R.units.length, s), tail = R.tail.slice(0, s - opened), seats: Record<PartyId, number> = {}, lead: Record<PartyId, number> = {};
  for (let i = 0; i < opened; i++) { const u = R.units[i]; if (u.winner) add(seats, u.winner); if (R.family === 'regional' && u.top) add(lead, u.top); }
  const list = tail.includes('list'); if (list) for (const [p, v] of Object.entries(R.rest)) add(seats, p, v);
  const best = byVotes(seats)[0];
  return { step: s, opened, seats, seatsOpen: total(seats), lead, majority: best && R.total > 0 && best[1] >= R.maj ? best[0] : null, national: tail.includes('national'), list, done: s >= R.steps, last: opened ? R.units[opened - 1] : null };
}
/** Az a lépés, amelynél a megnyitott mandátumok először kiadják a többséget; −1, ha egyik párté sem. */
export function majorityStep(R: Reveal): number {
  if (!Object.values(R.seats).some((v) => v >= R.maj)) return -1;
  for (let s = 1; s <= R.steps; s++) if (revealAt(R, s).majority) return s;
  return -1;
}
/** Egy térség megnyitott egységeinek mandátumai. */
export function regionTally(R: Reveal, opened: number): Map<string, { open: number; all: number; seats: Record<PartyId, number> }> {
  const m = new Map<string, { open: number; all: number; seats: Record<PartyId, number> }>();
  R.units.forEach((u, i) => { const q = m.get(u.region) ?? { open: 0, all: 0, seats: {} }; q.all++; if (i < opened) { q.open++; const p = u.winner ?? (R.family === 'regional' ? u.top : null); if (p) add(q.seats, p); } m.set(u.region, q); });
  return m;
}
/** A legnagyobb érték kulcsa; holtversenynél null. */
export const clearTop = (o: Record<string, number>): string | null => { const l = byVotes(o); return !l.length || (l[1] && l[1][1] === l[0][1]) ? null : l[0][0]; };
