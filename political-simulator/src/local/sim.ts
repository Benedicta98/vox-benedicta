/**
 * Magyar önkormányzati választás településenként. A kiinduló állapot a hivatalos 2024-es eredmény; a játékban tartott
 * választás szimuláció: a pártok erejét a játék országos modellje adja (körzetenként), a település eltérését a 2024-es
 * listás szavazatok szerkezete. A kiosztás a hatályos szabályokkal történik (rules.ts).
 * Modellfeltevések (nem tények): a hivatalban lévő polgármester előnye, a függetlenek aránya településméret szerint
 * (a 2024-es eredményből számítva), a kis pártok szavazóinak átszavazása.
 */
import type { LocalLast, LocalState, LocalSummary, Nation, PartyId, World } from '../world/types.ts';
import type { Rng } from '../core/rng.ts';
import { clamp, dexp, logit, sigmoid } from '../core/dmath.ts';
import { parseDay, ymd } from '../core/calendar.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { BLOC_COLOR, BLOC_HU, COUNTIES, LOCAL, MAZ, ROWS, blocOf, isMixed, type Settlement } from './data.ts';
import { CAPITAL_COMP_SEATS, capitalListSeats, capitalRule, compSeats, countyListSeats } from './rules.ts';

const DOC_DAY = parseDay(LOCAL.election), LOCALS = new Set(['FUGG', 'CIV', '']);
export const isLocalBloc = (b: string): boolean => LOCALS.has(b);
/**
 * A 2024-es tömb megfelelője a játék mostani pártjai között. A több párt közös jelöltjeként megválasztott tisztségviselő (ELL) és a megszűnt
 * párt jelöltje nem kap pártot: a játékban személyes, helyi jelöltként indul újra.
 */
export function partyOfBloc(n: Nation, b: string): PartyId | null { return !isLocalBloc(b) && b !== 'CIV' && b !== 'ELL' && n.parties.some((p) => p.id === b && p.active) ? b : null; }

interface Struct {
  /** a település eltérése a körzetétől a Fidesz–KDNP és a többi párt tengelyén (logit), a 2024-es pártszavazatokból */ lean: number[];
  /** helyi (független és civil) jelöltek aránya a 2024-es egyéni kerületi szavazatokból, és hogy ezek többsége szervezet jelöltje volt-e */ loc: number[]; civ: boolean[];
  turnout: number[]; nat: number; cls: number[];
  /** méretosztályonként a független és a helyi szervezeti polgármesterek, illetve testületi tagok aránya 2024-ben */ free: number[][]; body: number[][];
}
let ST: Struct | null = null;
const CLASS = (r: Settlement): number => (isMixed(r) ? 4 : (r.p ?? 0) < 500 ? 0 : (r.p ?? 0) < 1500 ? 1 : (r.p ?? 0) < 5000 ? 2 : 3);
/** A 2024-es eredmény szerkezete: csak a hivatalos adatból számolt arányok. */
/** A 2024-es hivatalos országos részvétel (megjelentek / választópolgárok). */
export const turnout2024 = (): number => struct().nat;
function struct(): Struct {
  if (ST) return ST; const f: number[] = [], wgt: number[] = [], loc: number[] = [], civ: boolean[] = [], turnout: number[] = [], cls = ROWS.map(CLASS); let cast = 0, el = 0;
  ROWS.forEach((r, i) => {
    let F = 0, P = 0, L = 0, C = 0, A = 0;
    if (r.l) for (const [g, v] of r.l) { const b = blocOf(g); if (b === 'FIDESZ') F += v; if (!isLocalBloc(b) && b !== 'CIV') P += v; }
    if (r.w) for (const w of r.w) if (w) for (const [g, v] of w.c) { const b = blocOf(g); A += v; if (b === 'FUGG') L += v; else if (b === 'CIV') { L += v; C += v; } else if (!r.l) { P += v; if (b === 'FIDESZ') F += v; } }
    f[i] = P > 0 ? clamp(F / P, 0.03, 0.97) : NaN; wgt[i] = P; loc[i] = A > 0 ? L / A : 0; civ[i] = C * 2 > L; if (r.pm) { turnout[i] = r.pm[4] / r.v; cast += r.pm[4]; el += r.v; } else turnout[i] = NaN;
  });
  const so: number[] = [], sw: number[] = []; ROWS.forEach((r, i) => { if (!Number.isNaN(f[i])) { so[r.o] = (so[r.o] ?? 0) + f[i] * wgt[i]; sw[r.o] = (sw[r.o] ?? 0) + wgt[i]; } });
  const lean = ROWS.map((r, i) => (Number.isNaN(f[i]) || !sw[r.o] ? 0 : clamp(logit(f[i]) - logit(clamp(so[r.o] / sw[r.o], 0.03, 0.97)), -1.3, 1.3) * 0.85 * (wgt[i] / (wgt[i] + 60))));
  const free: number[][] = [0, 1, 2, 3, 4].map(() => [0, 0, 0]), body: number[][] = [0, 1, 2, 3, 4].map(() => [0, 0, 0]);
  ROWS.forEach((r, i) => { if (r.pm) { const b = blocOf(r.pm[1]), c = free[cls[i]]; c[2]++; if (b === 'FUGG') c[0]++; else if (b === 'CIV') c[1]++; } for (const [g, k] of r.b) { const b = blocOf(g), c = body[cls[i]]; c[2] += k; if (b === 'FUGG') c[0] += k; else if (b === 'CIV') c[1] += k; } });
  const rate = (c: number[]): number[] => [c[0] / Math.max(1, c[2]), c[1] / Math.max(1, c[2])];
  return (ST = { lean, loc, civ, turnout, nat: cast / el, cls, free: free.map(rate), body: body.map(rate) });
}

const EMPTY = (): LocalState => ({ kind: 'none', day: 0, mayor: [], since: [], share: [], names: {}, wards: {}, council: {}, counties: {}, capital: null, log: [] });
/** Régi mentés: a települési modell előtt készült, ezért a következő helyi választásig nincs települési állapota. */
export function ensureLocal(w: World): void { if (w.nation.id === 'HUN' && !w.local) w.local = EMPTY(); }
/** A hivatalos 2024-es állapot, ha a játék kezdőnapja a választás után van; különben üres, „nincs adat” állapot. */
export function initLocal(w: World): void {
  if (w.nation.id !== 'HUN') return;
  if (w.start < DOC_DAY) { w.local = EMPTY(); return; }
  const y = ymd(DOC_DAY).y, st: LocalState = { kind: 'doc', day: DOC_DAY, mayor: [], since: [], share: [], names: {}, wards: {}, council: {}, counties: {}, capital: null, log: [] };
  ROWS.forEach((r, i) => {
    st.mayor[i] = r.pm ? blocOf(r.pm[1]) : ''; st.since[i] = r.pm ? y : 0; st.share[i] = r.pm ? Math.round((1000 * r.pm[2]) / Math.max(1, r.pm[3])) : 0;
    if (r.w) st.wards[i] = r.w.map((x) => (x && x.w !== null ? blocOf(x.w) : ''));
    const body = merge(r.b.map(([g, k]) => [blocOf(g), k])); if (isMixed(r) || body.some((x) => x[0] !== 'FUGG')) st.council[i] = body;
  });
  for (const c of COUNTIES) st.counties[c.m] = merge(c.l.filter((x) => x[2] > 0).map((x) => [blocOf(x[0]), x[2]]));
  const top = LOCAL.bp.c[0]; st.capital = { bloc: blocOf(top[1]), name: top[0], share: Math.round((1000 * top[2]) / LOCAL.bp.valid), since: y, seats: st.counties['01'] };
  w.local = st;
}
const merge = (l: [string, number][]): [string, number][] => { const m = new Map<string, number>(); for (const [b, k] of l) if (k > 0) m.set(b, (m.get(b) ?? 0) + k); return [...m.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); };
const add = (o: Record<string, number>, k: string, v = 1): void => { o[k] = (o[k] ?? 0) + v; };

/** Összesítés az állapotból (a hivatalos kiinduló állapotra is). */
export function summarize(st: LocalState, turnout = struct().nat, flips = 0): LocalSummary {
  const mayors: Record<string, number> = {}, towns: Record<string, number> = {}, seats: Record<string, number> = {}, county: Record<string, number> = {}, lead: Record<string, string> = {};
  ROWS.forEach((r, i) => { const b = st.mayor[i]; if (b) { add(mayors, b); if (isMixed(r)) add(towns, b); } if (isMixed(r)) for (const [x, k] of st.council[i] ?? []) add(seats, x, k); });
  for (const c of COUNTIES) { const l = st.counties[c.m] ?? []; if (c.m !== '01') for (const [b, k] of l) add(county, b, k); if (l[0]) lead[c.m] = l[0][0]; }
  return { day: st.day, turnout, mayors, towns, seats, county, lead, flips, capital: st.capital ? { bloc: st.capital.bloc, name: st.capital.name, share: st.capital.share } : { bloc: '', name: '', share: 0 } };
}

/** A pártok aránya egy településen: a körzet aránya, a település 2024-es szerkezeti eltérésével a Fidesz–KDNP és a többiek tengelyén. */
function localShares(i: number, base: number[], fi: number, extra = 0): number[] {
  const S = struct(), d = S.lean[i] + extra; if (fi < 0 || !d) return base; const F = clamp(base[fi], 0.004, 0.996), F2 = sigmoid(logit(F) + d), k = (1 - F2) / (1 - F); return base.map((v, j) => (j === fi ? F2 : v * k));
}
/** Jelölt egy relatív többségi versenyben. camp: 0 kormányoldal, 1 ellenzék, 2 helyi (pártoktól független) jelölt. */
interface Cand { b: string; v: number; camp: 0 | 1 | 2; inc?: boolean }
/**
 * Relatív többségi verseny. Modellfeltevés: a tábor esélytelenebb jelöltjeinek szavazói tau arányban a tábor legerősebb jelöltjére szavaznak
 * (közös jelölt vagy taktikai szavazás); a helyi jelöltek tábora nem ad át szavazatot.
 */
function contest(r: Rng, c: Cand[], tau: number, sd: number): { win: number; votes: number[] } {
  const out = c.map((x) => x.v);
  for (const camp of [0, 1]) { let lead = -1; c.forEach((x, i) => { if (x.camp === camp && (lead < 0 || x.v > c[lead].v)) lead = i; }); if (lead < 0) continue; c.forEach((x, i) => { if (x.camp === camp && i !== lead) { out[lead] += x.v * tau; out[i] -= x.v * tau; } }); }
  for (let i = 0; i < out.length; i++) out[i] *= dexp(r.n(0, c[i].camp === 2 ? sd * 1.6 : sd)); let win = 0; for (let i = 1; i < out.length; i++) if (out[i] > out[win]) win = i; return { win, votes: out };
}
/** A leköszönés esélye: a megbízatások számával nő (modellfeltevés). */
const leaves = (r: Rng, terms: number): boolean => r.bool(0.13 + 0.07 * Math.max(0, terms - 2));

export interface LocalResult { summary: LocalSummary; /** régióazonosító → a legnagyobb közgyűlési párt */ lead: Record<string, PartyId>; }
/**
 * Általános önkormányzati választás. listCons: a játék országos modelljéből a pártok listás szavazatai körzetenként (a helyi választás részvételével).
 * A valós polgármesterek a játékban maradhatnak vagy távozhatnak; ez szimuláció. Az új polgármesterek kitalált szereplők.
 */
export function runLocal(w: World, r: Rng, listCons: Record<PartyId, number>[], turnout: number): LocalResult | null {
  const n = w.nation, st = w.local; if (!st || n.id !== 'HUN') return null;
  const S = struct(), ids = n.parties.filter((p) => p.active && !['EGYEB', 'NEMZ'].includes(p.id)).map((p) => p.id), fi = ids.indexOf('FIDESZ'), org = ids.map((id) => 0.3 + (n.parties.find((p) => p.id === id)?.org ?? 0.3)), year = ymd(w.day).y, pool = poolOf('HUN'), gov = new Set(n.government?.parties ?? []);
  const camp = ids.map((id) => (gov.has(id) ? 0 : 1) as 0 | 1), tot = ids.map((id) => listCons.reduce((a, lv) => a + (lv[id] ?? 0), 0)), all = tot.reduce((a, x) => a + x, 0) || 1;
  const base = listCons.map((lv) => { const t = ids.reduce((s, p) => s + (lv[p] ?? 0), 0) || 1; return ids.map((p) => (lv[p] ?? 0) / t); });
  /** A tömb mai pártja: csak ha a párt országosan számottevő; különben a tisztségviselő személyes (helyi) jelöltként indul. */
  const cur = (b: string): number => { const p = partyOfBloc(n, b), k = p ? ids.indexOf(p) : -1; return k >= 0 && tot[k] / all >= 0.04 ? k : -1; };
  const tk = turnout / S.nat, prevMayor = st.mayor.slice(), drawParty = (s: number[]): string => { const wt = s.map((x, j) => x ** 1.5 * org[j]), k = r.weighted(wt.map((_, j) => j), (j) => wt[j]); return k === undefined ? 'FUGG' : ids[k]; };
  const newName = (i: number): void => { st.names[i] = makeName(r, pool, r.bool(0.24) ? 1 : 0); st.since[i] = year; };
  const cityVotes = ids.map(() => 0), cityFrag = ids.map(() => 0), cityMayors: string[] = [], countyVotes: Record<string, number[]> = {}; let flips = 0;
  const last: LocalLast = { prev: {}, race: {}, inc: {}, lists: {}, capital: null };
  /** a legtöbb szavazatot kapott k jelölt, a győztes elöl; pos: a hivatalban lévő jelölt helye ebben a sorban (-1 = nincs benne) */
  const order = (c: Cand[], votes: number[], win: number, k: number): { l: [string, number][]; pos: number } => { const sum = votes.reduce((a, q) => a + q, 0) || 1, o = votes.map((q, j) => ({ j, x: Math.round((1000 * q) / sum) })).filter((x) => x.j !== win).sort((a, b) => b.x - a.x).slice(0, k - 1), q = o.findIndex((x) => c[x.j].inc); return { l: [[c[win].b, Math.round((1000 * votes[win]) / sum)], ...o.map((x) => [c[x.j].b, x.x] as [string, number])], pos: c[win].inc ? 0 : q >= 0 ? q + 1 : -1 }; };
  ROWS.forEach((row, i) => {
    const s = localShares(i, base[row.o] ?? base[0], fi), valid = Math.max(1, Math.round(row.v * clamp((Number.isNaN(S.turnout[i]) ? S.nat : S.turnout[i]) * tk, 0.12, 0.95) * 0.98)), inc = st.mayor[i] ?? '', ip = cur(inc), terms = inc ? Math.max(0, Math.floor((year - (st.since[i] || year)) / 5)) : 0;
    if (row.k !== 2 && row.m !== '01') { const cv = (countyVotes[row.m] ??= ids.map(() => 0)); s.forEach((x, j) => { cv[j] += x * valid; }); }
    if (row.m === '01') s.forEach((x, j) => { cityVotes[j] += x * valid; });
    if (!isMixed(row)) {
      // kis település: a hivatalban lévő polgármester marad vagy távozik; az utód hovatartozása a méretosztály 2024-es arányait követi
      const stay = clamp(0.74 - 0.04 * Math.max(0, terms - 2) + (ip >= 0 ? 0.9 * (s[ip] - 0.36) : 0) + r.n(0, 0.05), 0.15, 0.94);
      if (inc && r.f() < stay) st.share[i] = Math.round(clamp(st.share[i] / 1000 + r.n(0, 0.07), 0.3, 1) * 1000);
      else { const [pf, pc] = S.free[S.cls[i]], u = r.f(); st.mayor[i] = u < pf ? 'FUGG' : u < pf + pc ? 'CIV' : drawParty(s); newName(i); st.share[i] = r.bool(0.22) ? 1000 : Math.round((0.36 + 0.5 * r.f() ** 1.4) * 1000); }
      // egyéni listás testület: a helyek egy része cserél gazdát; az új tag hovatartozása a méretosztály 2024-es arányait követi
      const [bf, bc] = S.body[S.cls[i]], old = st.council[i] ?? [['FUGG', row.s[0]]], seat: Record<string, number> = {}; let k = 0;
      for (const [b, c] of old) for (let q = 0; q < c && k < row.s[0]; q++, k++) { let nb = b; if (b !== 'FUGG' && b !== 'CIV' && cur(b) < 0) nb = 'FUGG'; if (r.bool(0.38)) { const u = r.f(); nb = u < bf ? 'FUGG' : u < bf + bc ? 'CIV' : drawParty(s); } add(seat, nb); }
      if (k < row.s[0]) add(seat, 'FUGG', row.s[0] - k); const body = merge(Object.entries(seat)); if (body.length === 1 && body[0][0] === 'FUGG') delete st.council[i]; else st.council[i] = body;
      return;
    }
    // vegyes rendszerű település: egyéni kerületek, töredékszavazatok, kompenzációs lista, polgármester
    const W = row.w!, held = st.wards[i] ?? [], wards: string[] = [], frag: Record<string, number> = {}, seat: Record<string, number> = {}, locLabel = S.civ[i] ? 'CIV' : 'FUGG'; let fTown = -1;
    if (fi >= 0) { let F = 0, P = 0; for (const x of W) if (x) for (const [g, v] of x.c) { const b = blocOf(g); if (!isLocalBloc(b) && b !== 'CIV') { P += v; if (b === 'FIDESZ') F += v; } } fTown = P > 0 ? clamp(F / P, 0.03, 0.97) : -1; }
    W.forEach((x, j) => {
      // a kerület 2024-es szerkezete: a legerősebb helyi jelölt és a többi helyi jelölt aránya, valamint a kerület eltérése a település átlagától
      let l1 = S.loc[i] * 0.7, l2 = S.loc[i] * 0.3, b1 = locLabel, b2 = locLabel, d = 0, vj = Math.round(valid / W.length);
      if (x) { let A = 0, F = 0, P = 0, top = 0, rest = 0, restCiv = 0; b1 = ''; for (const [g, v] of x.c) { const b = blocOf(g); A += v; if (b === 'FUGG' || b === 'CIV') { if (!b1) { b1 = b; top = v; } else { rest += v; if (b === 'CIV') restCiv += v; } } else { P += v; if (b === 'FIDESZ') F += v; } } l1 = A > 0 ? top / A : 0; l2 = A > 0 ? rest / A : 0; b1 ||= locLabel; b2 = restCiv * 2 > rest ? 'CIV' : 'FUGG'; if (fTown > 0 && P > 0 && F > 0) d = clamp(logit(clamp(F / P, 0.03, 0.97)) - logit(fTown), -1, 1) * 0.7; vj = Math.max(1, Math.round(x.v * tk)); }
      const h = held[j] ?? '', hp = cur(h), own = h !== '' && hp < 0 && !isLocalBloc(h) && h !== 'CIV', pinc = own ? clamp(0.34 + r.n(0, 0.06), 0.15, 0.55) : 0, k1 = (1 - pinc) * dexp(r.n(0, 0.2)) * (h === b1 ? 1.1 : 1);
      l1 = clamp(l1 * k1, 0, 0.8); l2 = clamp(l2 * (1 - pinc) * dexp(r.n(0, 0.2)), 0, 0.9 - l1 - pinc);
      const sj = localShares(i, base[row.o] ?? base[0], fi, d), c: Cand[] = sj.map((q, k) => ({ b: ids[k], v: q * (1 - l1 - l2 - pinc) * vj * (k === hp ? 1.12 : 1), camp: camp[k] }));
      if (l1 > 0) c.push({ b: b1, v: l1 * vj, camp: 2 }); if (l2 > 0) c.push({ b: b2, v: l2 * vj, camp: 2 }); if (own) c.push({ b: h, v: pinc * vj, camp: 2 });
      const res = contest(r, c, 0.4, 0.1), b = c[res.win].b; wards[j] = b; add(seat, b); res.votes.forEach((q, k) => { if (k !== res.win && c[k].b !== 'FUGG') add(frag, c[k].b, q); });
    });
    const lists = Object.entries(frag).map(([id, v]) => ({ id, votes: Math.round(v) })).filter((l) => l.votes > 0).sort((a, b) => b.votes - a.votes || (a.id < b.id ? -1 : 1)), cs = compSeats(lists, row.s[2]); cs.seats.forEach((k, q) => { if (k) add(seat, lists[q].id, k); });
    st.wards[i] = wards; st.council[i] = merge(Object.entries(seat));
    // polgármester: pártjelöltek, a hivatalban lévő helyi vagy személyes jelölt, illetve egy új helyi jelölt
    const runs = !!inc && !leaves(r, terms), own = inc !== '' && ip < 0, fatigue = 0.04 * Math.max(0, terms - 2), was = clamp((st.share[i] || 400) / 1000, 0.25, 0.65);
    const loc = own ? (runs ? was * (isLocalBloc(inc) || inc === 'CIV' ? 0.8 : 0.62) * (1.12 - fatigue) : inc === 'CIV' ? was * 0.5 : S.loc[i] * 0.5) : S.loc[i] * 0.5;
    const c: Cand[] = s.map((q, k) => ({ b: ids[k], v: q * (1 - loc) * (k === ip && runs ? 1.2 - fatigue : 1), camp: camp[k], inc: k === ip && runs })); if (loc > 0) c.push({ b: own && (runs || inc === 'CIV') ? inc : locLabel, v: loc, camp: 2, inc: own && runs });
    const m = contest(r, c, 0.6, 0.11), sum = m.votes.reduce((a, q) => a + q, 0) || 1; st.mayor[i] = c[m.win].b; if (!c[m.win].inc) newName(i); st.share[i] = Math.round((1000 * m.votes[m.win]) / sum);
    { const o = order(c, m.votes, m.win, 3); last.prev[i] = inc; last.race[i] = o.l; if (o.pos >= 0) last.inc[i] = o.pos; }
    if (row.m === '01') { cityMayors.push(st.mayor[i]); m.votes.forEach((q, k) => { if (k !== m.win && k < ids.length) cityFrag[k] += (q / sum) * valid; }); }
  });
  ROWS.forEach((_, i) => { const a = prevMayor[i] ?? '', b = st.mayor[i]; if (a && a !== b && !(partyOfBloc(n, a) && partyOfBloc(n, a) === b)) flips++; });
  // vármegyei közgyűlések
  const lead: Record<string, PartyId> = {}, top = (l: [string, number][]): PartyId | undefined => l.find((x) => ids.includes(x[0]))?.[0];
  for (const c of COUNTIES) if (c.m !== '01') { const v = countyVotes[c.m] ?? ids.map(() => 0), res = countyListSeats(v.map((x) => ({ votes: Math.round(x) })), c.s); st.counties[c.m] = merge(ids.map((id, k) => [id, res.seats[k]])); const t = top(st.counties[c.m]); if (t) lead['HU-' + MAZ[c.m]] = t; const sv = v.reduce((a, x) => a + x, 0) || 1; last.lists[c.m] = merge(ids.map((id, k) => [id, Math.round((1000 * v[k]) / sv)])); }
  // főváros: főpolgármester és közgyűlés a napon hatályos szabály szerint
  { const cap = st.capital, ip = cap ? cur(cap.bloc) : -1, cv = cityVotes.reduce((a, x) => a + x, 0) || 1, sh = cityVotes.map((x) => x / cv), terms = cap ? Math.max(0, Math.floor((year - cap.since) / 5)) : 0, runs = !!cap && !leaves(r, terms), own = !!cap && ip < 0, fatigue = 0.04 * Math.max(0, terms - 2), was = cap ? clamp(cap.share / 1000, 0.25, 0.6) : 0;
    const loc = own && runs ? was * (isLocalBloc(cap!.bloc) || cap!.bloc === 'CIV' ? 0.8 : 0.62) * (1.12 - fatigue) : 0.03, c: Cand[] = sh.map((q, k) => ({ b: ids[k], v: q * (1 - loc) * (k === ip && runs ? 1.18 - fatigue : 1), camp: camp[k], inc: k === ip && runs })); c.push({ b: own && runs ? cap!.bloc : 'FUGG', v: loc, camp: 2, inc: own && runs });
    const m = contest(r, c, 0.6, 0.08), sum = m.votes.reduce((a, q) => a + q, 0) || 1, same = !!c[m.win].inc; let seats: [string, number][];
    if (capitalRule(w.day) === 'list') { const res = capitalListSeats(cityVotes.map((x) => ({ votes: Math.round(x) }))); seats = merge(ids.map((id, k) => [id, res.seats[k]])); }
    else { const win: Record<string, number> = {}; for (const b of cityMayors) add(win, b); m.votes.forEach((q, k) => { if (k !== m.win && k < ids.length) cityFrag[k] += (q / sum) * cv; }); const res = compSeats(cityFrag.map((x) => ({ votes: Math.round(x) })), CAPITAL_COMP_SEATS); res.seats.forEach((k, q) => { if (k) add(win, ids[q], k); }); seats = merge(Object.entries(win)); }
    const o = order(c, m.votes, m.win, 4); last.capital = { prev: cap?.bloc ?? '', inc: o.pos, race: o.l, list: merge(ids.map((id, k) => [id, Math.round(1000 * sh[k])])) };
    st.capital = { bloc: c[m.win].b, name: same ? cap!.name : makeName(r, pool, r.bool(0.3) ? 1 : 0), share: Math.round((1000 * m.votes[m.win]) / sum), since: same ? cap!.since : year, seats }; st.counties['01'] = seats; const t = top(seats); if (t) lead['HU-BU'] = t;
  }
  st.last = last;
  st.kind = 'sim'; st.day = w.day; const summary = summarize(st, turnout, flips); st.log.push(summary); if (st.log.length > 12) st.log.shift();
  return { summary, lead };
}
/** A település polgármesterének neve: a játékban megválasztotté, különben a hivatalos adat szerinti. */
export const mayorName = (st: LocalState, i: number): string => (st.mayor[i] ? st.names[i] ?? ROWS[i].pm?.[0] ?? '' : '');
/** A polgármester valós, dokumentált személy-e (a hivatalos 2024-es eredmény győztese, akit a játékban azóta nem váltottak le). */
export const mayorIsDocumented = (st: LocalState, i: number): boolean => !!st.mayor[i] && st.names[i] === undefined && !!ROWS[i].pm;
/** Pártösszevonás után a tömbök átnevezése. */
export function renameBloc(st: LocalState, to: (id: string) => string): void {
  st.mayor = st.mayor.map((b) => (b ? to(b) : b)); for (const k of Object.keys(st.wards)) st.wards[+k] = st.wards[+k].map((b) => (b ? to(b) : b));
  const m = (l: [string, number][]): [string, number][] => merge(l.map(([b, k]) => [to(b), k])); for (const k of Object.keys(st.council)) st.council[+k] = m(st.council[+k]); for (const k of Object.keys(st.counties)) st.counties[k] = m(st.counties[k]);
  if (st.capital) { st.capital.bloc = to(st.capital.bloc); st.capital.seats = m(st.capital.seats); }
  const L = st.last; if (L) { const q = (l: [string, number][]): [string, number][] => l.map(([b, k]) => [to(b), k]); for (const k of Object.keys(L.prev)) { L.prev[+k] = L.prev[+k] ? to(L.prev[+k]) : ''; L.race[+k] = q(L.race[+k] ?? []); } for (const k of Object.keys(L.lists)) L.lists[k] = m(L.lists[k]); if (L.capital) { L.capital.prev = L.capital.prev ? to(L.capital.prev) : ''; L.capital.race = q(L.capital.race); L.capital.list = m(L.capital.list); } }
}
/** Egy tömb megjelenített neve és színe: a játék pártjáé, különben a 2024-es jelölőcsoporté. */
export const blocName = (n: Nation, b: string): string => n.parties.find((p) => p.id === b)?.short ?? BLOC_HU[b] ?? b;
export const blocColor = (n: Nation, b: string): string => n.parties.find((p) => p.id === b)?.color ?? BLOC_COLOR[b] ?? '#8d8f96';
