/** A részletesen szimulált fókuszország felépítése: Magyarország saját modulból, a többi az országadatokból. */
import { isResidual } from './residual.ts';
import type { Constituency, Country, Mp, Nation, Party, PartyId, Region } from './types.ts';
import { govReal, hasRealPeople, officialsReal, POSTS_ALL, seatReal, staffReal } from '../people/seed.ts';
import { chairs, person, realNames } from '../people/db.ts';
import { HISTORIC } from '../people/seed.ts';
import { COUNTY_NAMES, HU89_INST, histScenario, huMemberFrom, type HistScenario } from '../institutions/modules/hu-history.ts';
import { CITIES, ROW, type CountryRow } from './data.ts';
import { HU_FACTS, HU_INST, HU_REGIONS, SOURCES, type PartySeed, type Scenario } from '../institutions/modules/hungary.ts';
import oevkJson from '../../data/hu/oevk.json' with { type: 'json' };
import { regionArea, regionCenter, regionContains, regionsOf } from '../geo/topology.ts';
import { REG_NAME, REG_POP, REG_SEATS } from './regpop.ts';
import { GOV_SINCE, HEAD_UNTIL, HOME, KNOWN } from './known.ts';
import { voteDay } from './official.ts';
import { runoff } from '../politics/runoff.ts';
import { BUDGET_LINES, POLICIES, type PostId } from '../gov/policies.ts';
import { BASE_SALIENCE, BASE_TURNOUT, GROUP_IDS, ISSUE_IDS, calibrate, groupWeights, performance, tally, looseness } from '../society/model.ts';
import { clamp, dexp, dlog, dpow } from '../core/dmath.ts';
import { parseDay, ymd } from '../core/calendar.ts';
import type { Rng } from '../core/rng.ts';
import { createActor } from '../actors/create.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { largestRemainder } from '../institutions/electoral.ts';
import { pcOf } from './build.ts';

export interface Oevk { id: string; region: string; no: number; name: string; seat: string; lon: number; lat: number; electors: number; geo: number[][][] }
type Votes = Record<string, Record<string, number>>;
export const OEVK = oevkJson as unknown as { status: string; source: string; url: string; validFrom: string; results: { smc26: Votes; list26: Votes; smc22: Votes; county22: Votes }; rows: Oevk[] };
const share = (v: Record<string, number> | undefined, k: string): number => { let t = 0; for (const x in v) t += v[x]; return t ? (v![k] ?? 0) / t : 0; };
/** 2026: körzeti listás arányok. Listás eredmény csak vármegyénként jelenik meg, ezért a hivatalos egyéni szavazatokat arányosan a vármegyei listás végeredményhez illeszti. */
function pattern26(ids: PartyId[]): Votes {
  const R = OEVK.results, out: Votes = {};
  for (const g of HU_REGIONS) {
    const L = R.list26[g.id], cs = OEVK.rows.filter((o) => o.region === g.id), tot = ids.reduce((a, p) => a + (L[p] ?? 0), 0), w = cs.map((o) => Object.values(R.smc26[o.id]).reduce((a, b) => a + b, 0)), W = w.reduce((a, b) => a + b, 0);
    const x = cs.map((o, i) => ids.map((p) => R.smc26[o.id][p] ?? ((L[p] ?? 0) / tot) * w[i]));
    for (let it = 0; it < 40; it++) { ids.forEach((p, k) => { const s = x.reduce((a, r) => a + r[k], 0); if (s) for (const r of x) r[k] *= (L[p] ?? 0) / s; }); x.forEach((r, i) => { const s = r.reduce((a, b) => a + b, 0), f = ((w[i] / W) * tot) / s; for (let k = 0; k < r.length; k++) r[k] *= f; }); }
    cs.forEach((o, i) => { const s = x[i].reduce((a, b) => a + b, 0); out[o.id] = Object.fromEntries(ids.map((p, k) => [p, x[i][k] / s])); });
  }
  return out;
}
/** A 2022-es egyéni eredmény területi eltérése az országos aránytól. Budapest és Pest körzetei azóta változtak, ott a vármegyei arányt a 2026-os belső különbségek osztják tovább. */
const NAT22: Record<string, number> = {}; for (const v of Object.values(OEVK.results.county22)) for (const k in v) NAT22[k] = (NAT22[k] ?? 0) + v[k];
const TWIN: Record<string, string> = { FIDESZ: 'FIDESZ', MH: 'MH', MKKP: 'MKKP', ELL: 'TISZA' };
function dev22(o: Oevk, b: string): number { const R = OEVK.results, old = R.smc22[o.id]; if (old) return share(old, b) / share(NAT22, b); const cs = OEVK.rows.filter((q) => q.region === o.region), t = TWIN[b], avg = cs.reduce((a, q) => a + share(R.smc26[q.id], t), 0) / cs.length; return (share(R.county22[o.region], b) / share(NAT22, b)) * (avg ? Math.max(0.3, share(R.smc26[o.id], t) / avg) : 1); }
/** A 2022-ben ellenzéki győzelmet hozó körzetek a mai beosztásban (a két legnagyobb tömb különbsége szerint). */
const lost22 = (k: number): Set<string> => { const lead = (o: Oevk): number => share(NAT22, 'ELL') * dev22(o, 'ELL') - share(NAT22, 'FIDESZ') * dev22(o, 'FIDESZ'); return new Set([...OEVK.rows].sort((a, b) => lead(b) - lead(a) || (a.id < b.id ? -1 : 1)).slice(0, k).map((o) => o.id)); };
/** Korábbi kiindulópontok: a 2022-es egyéni eredmény területi mintája, a kiindulópont országos arányaira illesztve. */
function pattern22(n: Nation, ps: PartySeed[], sc: string): Votes {
  const bloc = (p: string): [string, number] => (p === 'FIDESZ' ? ['FIDESZ', 1] : p === 'MH' ? ['MH', 1] : p === 'MKKP' ? ['MKKP', 1] : p === 'NEMZ' || p === 'EGYEB' ? ['', 0] : p === 'JOBBIK' && sc === 'hu-2018-05' ? ['MH', 0.5] : p === 'TISZA' ? ['ELL', 0.6] : ['ELL', 1]);
  const total = ps.reduce((a, p) => a + p.list, 0), row = new Map(n.cons.map((c) => [c.id, c]));
  const T = OEVK.rows.map((o) => ps.map((p) => { const [b, k] = bloc(p.id), c = row.get(o.id)!, own = b === 'ELL' ? 0.3 * p.urban * (c.groups[3] / 0.17 - 1) + 1.2 * p.old * (c.groups[5] - 0.24) : 0; return (p.list / total) * (b ? dpow(Math.max(0.12, dev22(o, b)), k) : 1) * dexp(clamp(own, -0.6, 0.6)); }));
  const W = OEVK.rows.map((o) => o.electors), sw = W.reduce((a, b) => a + b, 0); for (let it = 0; it < 60; it++) { T.forEach((r) => { const s = r.reduce((a, b) => a + b, 0); for (let k = 0; k < r.length; k++) r[k] /= s; }); ps.forEach((p, k) => { const s = T.reduce((a, r, i) => a + r[k] * W[i], 0) / sw; if (s) for (const r of T) r[k] *= p.list / total / s; }); }
  return Object.fromEntries(OEVK.rows.map((o, i) => { const s = T[i].reduce((a, b) => a + b, 0); return [o.id, Object.fromEntries(ps.map((p, k) => [p.id, T[i][k] / s]))]; }));
}

const emptyIssues = (x: number) => Object.fromEntries(ISSUE_IDS.map((i) => [i, x])) as Nation['perf'];

function blank(id: string, currency: string, fxUsd: number): Nation {
  return {
    id, currency, fxUsd, regions: [], cons: [], parties: [], actors: {}, mps: [], groups: [], perf: emptyIssues(0.5), media: emptyIssues(0.25), policy: Object.fromEntries(POLICIES.map((p) => [p.id, p.base])), effect: {}, capacity: 0.5,
    bills: [], budget: { year: 0, spend: {}, adopted: true, day: 0, deficitPlan: 0 }, nextBudget: null, government: null, president: { actor: '', since: 0, until: 0 }, campaign: null, polls: [], elections: [], situations: [], threads: [], news: [],
    support: {}, turnout: 0.6, localControl: {}, schedule: [], formation: null, series: { from: 0, step: 'month', v: {} }, satisfaction: 50, approval: 45, democracy: 0.7, used: [], seq: 1, broadcastsSeen: 0, facts: [], electoral: HU_INST.electoral,
  };
}

export function makeParty(p: { id: string; name: string; short: string; color: string; founded: number; threshold?: number }, real: boolean, r: Rng): Party {
  return { id: p.id, name: p.name, short: p.short, color: p.color, founded: p.founded, real, active: true, threshold: p.threshold ?? 0.05, leader: '', members: 2000, funds: 200, org: 0.5, cohesion: clamp(r.n(0.68, 0.08), 0.4, 0.92), credibility: clamp(r.n(0.5, 0.06), 0.3, 0.7), pledges: [], learn: {}, strategy: 'ground', focusIssue: r.pick(ISSUE_IDS), stanceGov: 0, relations: {}, pollMemory: [], factions: [], ...(isResidual(p) ? { rest: 1 as const } : {}) };
}

/** Pártvezetés: elnök, alelnökök, frakcióvezető, szakpolitikusok. */
export function staffParty(n: Nation, p: Party, r: Rng, pool: string, year: number, size: number): void {
  const roles = ['pártelnök', 'alelnök', 'frakcióvezető', 'pártigazgató', 'szakpolitikus', 'szakpolitikus', 'szóvivő', 'szakpolitikus', 'szakpolitikus', 'szakpolitikus', 'szakpolitikus', 'szakpolitikus', 'szakpolitikus', 'szakpolitikus'];
  const made: ReturnType<typeof createActor>[] = [];
  for (let i = 0; i < size; i++) {
    const a = createActor(n, r, pool, 'politician', roles[i] ?? 'szakpolitikus', p.id, year);
    if (i === 0) { a.traits.ambition = Math.max(a.traits.ambition, 0.6); a.fame = r.range(0.55, 0.9); a.skills.rhetoric = Math.max(a.skills.rhetoric, 0.5); p.leader = a.id; }
    else if (i < 4) a.fame = r.range(0.25, 0.55);
    made.push(a);
  }
  const iss = r.shuffle([...ISSUE_IDS]);
  const k = size >= 8 ? 3 : 2, cut = k === 3 ? [r.range(0.42, 0.55), r.range(0.22, 0.3)] : [r.range(0.6, 0.72)];
  const names = ['derékhad', 'megújulók', 'szakpolitikai kör'];
  p.factions = Array.from({ length: k }, (_, i) => ({ name: names[i], share: i < cut.length ? cut[i] : 1 - cut.reduce((a, b) => a + b, 0), issue: iss[i], loyalty: i === 0 ? 0.85 : r.range(0.45, 0.8), head: (made[i === 0 ? 0 : i] ?? made[0]).id }));
}

function commonSetup(n: Nation, c: Country, r: Rng, pool: string, year: number, startDay: number): void {
  const e = c.eco;
  Object.assign(n.effect, { human0: e.human, health0: e.health, infra0: e.infra, tech0: e.tech, trust0: e.trust, clean0: e.energy.clean, gini0: e.gini, worldTech: 0, wage12: 100, euRel: 0, old0: c.demo.o, turnout0: n.turnout });
  n.groups = GROUP_IDS.map((g, i) => ({ id: g, size: 0, income: [0.8, 1, 0.85, 1.6, 0.7, 0.65][i], sat: 50, turnout: clamp(n.turnout + BASE_TURNOUT[g] * 0.5, 0.2, 0.93), aff: {}, salience: { ...BASE_SALIENCE[g] }, ref: emptyIssues(0.5) }));
  let tot = 0; for (const x of n.cons) { tot += x.electors; x.groups.forEach((w, i) => { n.groups[i].size += w * x.electors; }); }
  for (const g of n.groups) g.size /= tot;
  // újságírók, tanácsadók, intézményi szereplők, diplomaták
  const add = (k: Parameters<typeof createActor>[3], role: string, m: number) => { for (let i = 0; i < m; i++) createActor(n, r, pool, k, role, null, year); };
  add('journalist', 'főszerkesztő', 2); add('journalist', 'oknyomozó újságíró', 2); add('journalist', 'műsorvezető', 2); add('journalist', 'politikai elemző', 2);
  add('adviser', 'kabinetfőnök', 1); add('adviser', 'kommunikációs tanácsadó', 1); add('adviser', 'gazdasági tanácsadó', 1); add('adviser', 'jogi tanácsadó', 1);
  add('institution', 'jegybankelnök', 1); add('institution', 'legfőbb ügyész', 1); add('institution', 'az alkotmánybíróság elnöke', 1); add('institution', 'számvevőszéki elnök', 1); add('institution', 'szakszervezeti vezető', 2); add('institution', 'kamarai elnök', 1); add('institution', 'egyetemi rektor', 1); add('institution', 'civil szervezet vezetője', 2);
  add('diplomat', 'nagykövet', 3); add('diplomat', 'EU-főtárgyaló', 1);
  void startDay;
}

function setBudget(n: Nation, c: Country, year: number, revPct: number, deficit: number): void {
  // A kezdőnapi kamatkiadás becslés (a várt inflációból számolt kamat × adósság), az összes kiadás viszont az országadat (bevétel + hiány), és a kamat ennek a része: nem lehet nagyobb nála.
  // Ahol mégis annyi vagy több lenne (magas infláció, a kiadási adat korábbi évből való), ott a becslés ellentmond az adatnak, és nem maradna elsődleges kiadás. Modellfeltevés: ilyenkor a kezdőnapi
  // kamat az infláció nélküli finanszírozási költséggel (semleges reálkamat + felár) számol, mert az infláció miatti kamatrész az adósság értékvesztését pótolja; innen a havi modell viszi tovább.
  if (revPct + deficit <= c.eco.interest) { c.eco.costOfDebt = c.eco.neutral + c.eco.premium; c.eco.interest = c.eco.costOfDebt * c.eco.debt; }
  const e = c.eco, primary = (revPct + deficit - e.interest) * 100, sum = Object.values(BUDGET_LINES).reduce((a, b) => a + b.base, 0);
  n.effect.rev0 = revPct * 100;
  for (const [k, l] of Object.entries(BUDGET_LINES)) { const v = (l.base * primary) / sum; n.budget.spend[k] = v; n.effect['base:' + k] = v; }
  n.budget = { ...n.budget, year, adopted: true, deficitPlan: deficit };
  e.rev = revPct; e.spend = revPct + deficit; e.deficit = deficit;
}

/** A választási eredményhez tartozó képviselők: kitalált nevek, a körzeti győztesek a legerősebb körzeteikből. */
/** Ülésrend: pártonként összefüggő ék, a pártok sorrendje a választói súlypontjuk (város–vidék) szerint. */
function orderSeats(n: Nation, mps: Mp[], seats: Record<PartyId, number>): void {
  const order = [...n.parties].filter((p) => seats[p.id]).sort((a, b) => lean(n, a.id) - lean(n, b.id)).map((p) => p.id);
  mps.sort((a, b) => order.indexOf(a.party) - order.indexOf(b.party));
  mps.forEach((m, i) => { m.seat = i; });
  n.mps = mps;
}
/**
 * Mandátumok kiosztása választás után. Az a körzeti képviselő, akinek a pártja megtartja a körzetet, a helyén marad
 * (kivéve, ha visszavonul); a listás helyekre a párt szereplői, majd a korábbi képviselői kerülnek. Az új belépők kitalált személyek.
 */
export function seatMps(n: Nation, r: Rng, pool: string, seats: Record<PartyId, number>, winners: Record<string, PartyId>, year = 0): void {
  const mps: Mp[] = [], left: Record<PartyId, number> = { ...seats }, taken = new Set<string>(n.mps.map((m) => m.name)), prev = n.mps.filter((m) => !m.unknown);
  const stays = (m: Mp): boolean => { const a = m.actor ? n.actors[m.actor] : null; if (a && !a.active) return false; const born = a?.born || (m.q ? +(person(m.q)?.b?.slice(0, 4) ?? 0) : 0); return !(year && born && year - born >= 76) && !r.bool(0.12); };
  const keep = new Map<string, Mp>(); for (const m of prev) if (m.cid && winners[m.cid] === m.party && stays(m)) keep.set(m.cid, m);
  const used = new Set<Mp>(keep.values());
  const roster: Record<PartyId, string[]> = {}, seatedActors = new Set([...used].map((m) => m.actor).filter(Boolean));
  for (const p of n.parties) roster[p.id] = Object.values(n.actors).filter((a) => a.active && a.party === p.id && a.kind === 'politician' && !seatedActors.has(a.id)).sort((a, b) => b.fame - a.fame).map((a) => a.id);
  const old: Record<PartyId, Mp[]> = {}; for (const m of prev) if (!used.has(m) && !m.actor) (old[m.party] ??= []).push(m);
  const make = (party: PartyId, cid: string | null): Mp => {
    left[party] = (left[party] ?? 0) - 1;
    const pt = n.parties.find((x) => x.id === party), loyalty = clamp((pt?.cohesion ?? 0.6) + r.n(0.12, 0.12), 0.2, 1), k = cid ? keep.get(cid) : undefined;
    if (k) return { ...k, seat: 0, cid, loyalty: k.loyalty };
    const aid = cid ? undefined : roster[party]?.shift(), a = aid ? n.actors[aid] : null;
    if (a) return { name: a.name, party, seat: 0, cid, loyalty, actor: aid, q: a.q };
    const o = cid ? undefined : old[party]?.shift();
    if (o && (!o.q || !year || !(+(person(o.q)?.b?.slice(0, 4) ?? 0)) || year - +(person(o.q)!.b!.slice(0, 4)) < 76)) return { name: o.name, party, seat: 0, cid: null, loyalty, q: o.q };
    return { name: makeName(r, pool, r.bool(0.34) ? 1 : 0, taken), party, seat: 0, cid, loyalty };
  };
  for (const c of n.cons) { const w = winners[c.id]; if (!w) { c.mp = null; continue; } const m = make(w, c.id); mps.push(m); c.mp = { party: w, name: m.name, q: m.q, actor: m.actor }; }
  for (const p of n.parties) while ((left[p.id] ?? 0) > 0) mps.push(make(p.id, null));
  orderSeats(n, mps, seats);
}
const lean = (n: Nation, p: PartyId): number => { let s = 0, t = 0; for (const c of n.cons) { const d = dlog(1) + (c.base[p] ?? -6); s += d * (c.groups[4] - c.groups[3]) * c.electors; t += c.electors; } return s / t; };

export function buildHungary(c: Country, sc: Scenario, r: Rng, startDay: number): Nation {
  { const hs = histScenario(sc.id); if (hs) return buildHungaryHistoric(c, hs, r, startDay); }
  const n = blank('HUN', 'Ft', 330), year = ymd(startDay).y, pool = 'hu', m = sc.macro, e = c.eco;
  c.inst = structuredClone(HU_INST); n.electoral = c.inst.electoral;
  const g = m.growth;
  Object.assign(e, { growth: g, infl: m.infl, inflExp: 0.6 * m.infl + 0.4 * 0.03, target: 0.03, cred: 0.8, rate: m.rate, neutral: 0.017, unemp: m.unemp, nairu: m.unemp * 0.98, debt: m.debt, gdp: m.gdpUsd, costOfDebt: clamp(0.03 + 0.42 * m.rate, 0.02, 0.07), premium: 0.012, trust: 0.50, human: 0.60, health: 0.60, infra: 0.62, housing: 0.42, tech: 0.55, pot: e.real * 1.008 });
  e.interest = e.costOfDebt * e.debt; c.lever = { rev0: m.rev };
  n.turnout = sc.turnout;
  n.regions = HU_REGIONS.map((x) => { const cen = regionCenter(regionsOf('HUN').find((q) => q.id === x.id)!); return { id: x.id, name: x.name, pop: 0, gdpIdx: x.gdpIdx, unemp: x.unemp, lon: cen[0], lat: cen[1], shareOld: x.old, urban: x.urban, head: null, geo: [x.id] } satisfies Region; });
  n.cons = OEVK.rows.map((o) => {
    const reg = HU_REGIONS.find((q) => q.id === o.region)!, big = OEVK.rows.filter((q) => q.region === o.region && q.seat === o.seat).length > 1 || o.no === 1;
    const urban = o.region === 'HU-BU' ? 1 : clamp(reg.urban + (big ? 0.22 : -0.12), 0.2, 0.97);
    return { id: o.id, region: o.region, name: o.name, seat: o.seat, lon: o.lon, lat: o.lat, electors: o.electors, groups: groupWeights(urban, reg.old), base: {}, mp: null } satisfies Constituency;
  });
  { const all = HU_REGIONS.reduce((a, q) => a + q.pop, 0); for (const x of n.regions) x.pop = Math.round((HU_REGIONS.find((q) => q.id === x.id)!.pop / all) * c.demo.pop * 1e6); }
  n.parties = sc.parties.map((p) => makeParty(p, true, r));
  commonSetup(n, c, r, pool, year, startDay);
  const people = hasRealPeople(sc.id);
  for (const p of sc.parties) { const P = n.parties.find((q) => q.id === p.id)!, size = p.seats > 40 ? 14 : p.seats > 5 ? 9 : 5; if ((!people || !staffReal(n, P, sc.id, r, sc.start, startDay, size)) && !isResidual(P)) staffParty(n, P, r, pool, year, size); if (isResidual(P)) { P.leader = ''; P.factions = []; } /* a független képviselőknek nincs közös elnökük */ }
  // a pártkötődés ereje a kezdő pártrendszer koncentráltságából, ahogy minden más országban (e nélkül Magyarországon a választói mozgás zaja és érzékenysége a sokpárti rendszerekének felelt meg, két nagy tábor mellett is);
  // a kezdő támogatottság illesztése előtt kell beállítani, mert az illesztés már ezzel számol
  { const t = sc.parties.reduce((a, p) => a + p.list, 0) || 1; n.effect.loose = looseness(sc.parties.map((p) => p.list / t)); }
  const real = sc.id === 'hu-2026-12'; seedSupport(n, sc.parties, r, real ? pattern26(sc.parties.map((p) => p.id)) : pattern22(n, sc.parties, sc.id));
  setBudget(n, c, year, m.rev, m.deficit);
  // induló képviselők: a legerősebb körzetek a dokumentált egyéni mandátumszám szerint
  const winners: Record<string, PartyId> = {}, t = tally(n, sc.parties.map((p) => p.id), 'smc');
  if (real) for (const [id, v] of Object.entries(OEVK.results.smc26)) winners[id] = Object.entries(v).sort((a, b) => b[1] - a[1])[0][0];
  else if (sc.parties.some((p) => p.smc)) {
    const cap = Object.fromEntries(sc.parties.map((p) => [p.id, p.smc ?? 0]));
    // a közös ellenzéki jelöltek egyéni mandátumai a frakcióméretek arányában
    const miss = 106 - Object.values(cap).reduce((a, b) => a + b, 0), join = sc.parties.filter((p) => !p.smc && p.seats > 9), all = join.reduce((a, p) => a + p.seats, 0); let left = miss; if (all) for (const p of join) { cap[p.id] = Math.floor((miss * p.seats) / all); left -= cap[p.id]; }
    for (const p of [...join].sort((a, b) => ((miss * b.seats) / all) % 1 - ((miss * a.seats) / all) % 1 || (a.id < b.id ? -1 : 1)).slice(0, left)) cap[p.id]++;
    const lost = sc.lastElection === '2022-04-03' ? lost22(106 - (cap.FIDESZ ?? 0)) : null;
    const cand: [number, string, string][] = []; n.cons.forEach((q, ci) => sc.parties.forEach((p, i) => { if (cap[p.id] && (!lost || lost.has(q.id) !== (p.id === 'FIDESZ'))) cand.push([t.cons[ci][i] - Math.max(...t.cons[ci].filter((_, j) => j !== i)), q.id, p.id]); }));
    // a kisebb pártok kapják először a legjobb körzeteiket
    const small = Object.entries(cap).filter((x) => x[1]).sort((a, b) => a[1] - b[1]);
    for (const [p, k] of small) { let left = k; for (const x of cand.filter((q) => q[2] === p).sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1))) { if (!left) break; if (!winners[x[1]]) { winners[x[1]] = p; left--; } } }
  }
  const seats = Object.fromEntries(sc.parties.map((p) => [p.id, p.seats]));
  if (people) orderSeats(n, seatReal(n, sc.id, r, sc.start, seats, winners), seats); else seatMps(n, r, pool, seats, winners);
  n.facts = HU_FACTS.filter((f) => parseDay(f.date) <= startDay).map((f) => { const s = SOURCES.find((q) => q.id === f.src)!; return { day: parseDay(f.date), title: f.title, source: s.title, url: s.url }; });
  n.elections.push({ id: 'e0', day: parseDay(sc.lastElection), country: 'HUN', kind: 'parliament', simulated: false, turnout: sc.id === 'hu-2026-01' ? 0.6959 : sc.turnout, list: sc.id === 'hu-2026-01' ? {} : Object.fromEntries(sc.parties.map((p) => [p.id, p.list / 100])), seats: Object.fromEntries(sc.parties.filter((p) => p.seats).map((p) => [p.id, p.seats])), winners, names: Object.fromEntries(sc.parties.map((p) => [p.id, [p.short, p.color]])), source: 'NVI / NVB', shares: real ? Object.fromEntries(Object.entries(OEVK.results.smc26).map(([id, v]) => [id, Object.fromEntries(Object.keys(v).filter((p) => p !== 'EGYEB').map((p) => [p, share(v, p)]))])) : undefined, note: real ? undefined : 'Az országos eredmény dokumentált; a körzetenkénti kiosztás a 2022-es egyéni eredmények területi mintájából készült becslés.', valid: sc.valid });
  c.lastElection = parseDay(sc.lastElection); c.nextElection = parseDay(sc.electionDay); c.govSince = parseDay(sc.govSince);
  if (people && govReal(n, sc.id, sc.gov, sc.start, c.govSince, startDay)) { if (n.government!.ministers.length < POSTS_ALL.length) appointAll(n, r, pool, year, c.govSince); else setCapacity(n); c.leader = n.actors[n.government!.pm].name; }
  else formInitialGovernment(n, r, sc.gov, c.govSince, pool, year);
  if (people) officialsReal(n, sc.start, startDay, parseDay(sc.presidentUntil), c.govSince);
  if (!n.president.actor) { const pres = createActor(n, r, pool, 'institution', 'köztársasági elnök', null, year, { fame: 0.7 }); n.president = { actor: pres.id, since: c.govSince, until: parseDay(sc.presidentUntil) }; }
  n.effect.postal = 1; for (const [k, v] of Object.entries(sc.postal)) n.effect['postal:' + k] = v;
  return n;
}

/**
 * A 2011. évi CCIII. törvény életbe lépése egy 2011 előtti szabályokkal indult játékban: 199 mandátum, 106 egyéni választókerület (a mai beosztás szerint), országos lista.
 * A pártok körzeti alapszintje a megyén belüli régi körzetek választókkal súlyozott átlaga, a választók száma megyénként változatlan (modell).
 */
export function reformHungary2011(n: Nation, c: Country): void {
  const old = n.cons, ps = n.parties.map((p) => p.id);
  c.inst.lower.seats = HU_INST.lower.seats; c.inst.electoral = structuredClone(HU_INST.electoral); n.electoral = c.inst.electoral; c.inst.version = HU_INST.version; c.inst.source = HU_INST.source;
  n.cons = OEVK.rows.map((o) => {
    const reg = HU_REGIONS.find((q) => q.id === o.region)!, R = n.regions.find((q) => q.id === o.region), same = old.filter((q) => q.region === o.region), W = same.reduce((a, q) => a + q.electors, 0), all = OEVK.rows.filter((q) => q.region === o.region), big = all.filter((q) => q.seat === o.seat).length > 1 || o.no === 1, urban = o.region === 'HU-BU' ? 1 : clamp(reg.urban + (big ? 0.22 : -0.12), 0.2, 0.97), base: Record<string, number> = {};
    for (const p of ps) { let s = 0, ws = 0; for (const q of same) if (q.base[p] !== undefined) { s += q.base[p] * q.electors; ws += q.electors; } if (ws) base[p] = s / ws; }
    return { id: o.id, region: o.region, name: `${(R?.name ?? reg.name).replace(/ (vár)?megye$/, '')} ${o.no}.`, seat: o.seat, lon: o.lon, lat: o.lat, electors: W ? Math.round((W * o.electors) / all.reduce((a, q) => a + q.electors, 0)) : o.electors, groups: groupWeights(urban, reg.old), base, mp: null } satisfies Constituency;
  });
  for (const m of n.mps) m.cid = null;
}
const titleCase = (x: string): string => x.toLocaleLowerCase('hu').replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase('hu'));
/**
 * Történelmi kezdőpont (1990–2014) az évhez tartozó adatfájlból: korabeli pártok, mandátumok, kormány, államfő és dokumentált képviselők.
 * 2011 előtt a 176 egyéni választókerület a hivatalos körzeti listás eredménnyel és a hivatalos győztesekkel; 2014-ben a mai körzetbeosztás,
 * megyei szintről becsült körzeti mintával. Ahol a forrásban nincs pártelnök vagy miniszter, kitalált szereplő áll – valós személy nem kap nem dokumentált tisztséget.
 */
function buildHungaryHistoric(c: Country, sc: HistScenario, r: Rng, startDay: number): Nation {
  const f = sc.hist, s = f.scenario, old = s.cons === 'h89', m = s.macro, n = blank('HUN', 'Ft', m.fx), year = ymd(startDay).y, pool = 'hu', e = c.eco, L = HISTORIC[sc.id].people;
  c.inst = structuredClone(old ? HU89_INST : HU_INST); n.electoral = c.inst.electoral;
  // a munkanélküliség egyensúlyi szintjének 3 százalékos alsó korlátja modellfeltevés (1990-ben a mért ráta 1,7%)
  Object.assign(e, { growth: m.growth, infl: m.infl, inflExp: 0.6 * m.infl + 0.4 * 0.03, target: 0.03, cred: 0.8, rate: m.rate, neutral: 0.017, unemp: m.unemp, nairu: Math.max(0.03, m.unemp * 0.98), debt: m.debt, gdp: m.gdpUsd, costOfDebt: clamp(0.03 + 0.42 * m.rate, 0.02, 0.07), premium: 0.012, trust: 0.50, human: 0.60, health: 0.60, infra: 0.62, housing: 0.42, tech: 0.55, pot: e.real * 1.008 });
  e.interest = e.costOfDebt * e.debt; c.lever = { rev0: m.rev };
  c.demo.pop = m.pop / 1e6; c.demo.o = m.old; c.demo.y = m.young; c.demo.w = 1 - m.old - m.young;
  n.turnout = s.turnout;
  n.regions = HU_REGIONS.map((x) => { const cen = regionCenter(regionsOf('HUN').find((q) => q.id === x.id)!), nm = COUNTY_NAMES[x.id] ?? x.name; return { id: x.id, name: x.id === 'HU-BU' ? nm : nm + ' megye', pop: 0, gdpIdx: x.gdpIdx, unemp: x.unemp, lon: cen[0], lat: cen[1], shareOld: x.old, urban: x.urban, head: null, geo: [x.id] } satisfies Region; });
  const ids = s.parties.map((p) => p.id), perCons: Votes = {}, winners: Record<string, PartyId> = {};
  // listás szavazatok → a kezdőpont pártjai; a közös lista megosztása az adatfájl szerinti (becslés), a többi az „Egyéb” csoporté
  const toParties = (v: Record<string, number>): Record<string, number> => { const o: Record<string, number> = Object.fromEntries(ids.map((p) => [p, 0])); let t = 0; for (const [k, x] of Object.entries(v)) { const sp = s.split[k]; t += x; if (!sp) o.EGYEB = (o.EGYEB ?? 0) + x; else for (const [p, w] of Object.entries(sp)) o[p] = (o[p] ?? 0) + x * w; } for (const p of ids) o[p] = Math.max(1e-4, o[p] / (t || 1)); return o; };
  // ahol az első forduló érvénytelen volt, ott a hivatalos listás eredmény a második fordulóé, amelyhez körzeti bontás nincs: az első fordulós körzeti arányok a megye hivatalos eredményéhez igazodnak (becslés)
  const adj: Record<string, Record<string, number>> = {};
  for (const cy of old ? f.counties ?? [] : []) if (cy.round === 2) { const sum: Record<string, number> = {}; for (const q of f.oevk!) if (q.region === cy.id) for (const [k, v] of Object.entries(q.list)) sum[k] = (sum[k] ?? 0) + v; const T = Object.values(sum).reduce((a, b) => a + b, 0), V = Object.values(cy.votes).reduce((a, b) => a + b, 0); adj[cy.id] = Object.fromEntries(Object.keys(sum).map((k) => [k, sum[k] > 0 && T > 0 && V > 0 ? (cy.votes[k] ?? 0) / V / (sum[k] / T) : 0])); }
  const listIn = (o: { region: string; list: Record<string, number> }): Record<string, number> => (adj[o.region] ? Object.fromEntries(Object.entries(o.list).map(([k, v]) => [k, v * (adj[o.region][k] ?? 0)])) : o.list);
  if (old) {
    // a térkép a mai körzethatárokat rajzolja: az első 106 helyre az a korabeli körzet kerül, amelyiknek a székhelye a megfelelő mai körzethez a megyén belül a legközelebb esik (megjelenítési közelítés)
    const all0 = f.oevk!, rows: typeof all0 = [], used = new Set<string>();
    for (const o of OEVK.rows) { let best: (typeof all0)[number] | null = null, bd = Infinity; for (const q of all0) if (q.region === o.region && !used.has(q.id)) { const d = ((q.lon ?? 0) - o.lon) ** 2 * 0.46 + ((q.lat ?? 0) - o.lat) ** 2; if (d < bd) { bd = d; best = q; } } if (best) { used.add(best.id); rows.push(best); } }
    for (const q of all0) if (!used.has(q.id)) rows.push(q);
    n.cons = rows.map((o) => {
      const reg = HU_REGIONS.find((q) => q.id === o.region)!, R = n.regions.find((q) => q.id === o.region)!, big = rows.filter((q) => q.region === o.region && q.seat === o.seat).length > 1 || o.no === 1, urban = o.region === 'HU-BU' ? 1 : clamp(reg.urban + (big ? 0.22 : -0.12), 0.2, 0.97), bp = /^BUDAPEST (\d+)$/.exec(o.seat ?? '');
      perCons[o.id] = toParties(listIn(o)); winners[o.id] = o.win;
      return { id: o.id, region: o.region, name: `${COUNTY_NAMES[o.region] ?? o.region} ${o.no}.`, seat: bp ? `Budapest ${+bp[1]}. kerület` : titleCase(o.seat ?? R.name), lon: o.lon ?? R.lon, lat: o.lat ?? R.lat, electors: o.electors, groups: groupWeights(urban, reg.old), base: {}, mp: null } satisfies Constituency;
    });
    // a megyék népessége a hivatalos választói létszám arányában
    const el: Record<string, number> = {}; let all = 0; for (const o of rows) { el[o.region] = (el[o.region] ?? 0) + o.electors; all += o.electors; } for (const x of n.regions) x.pop = Math.round(((el[x.id] ?? 0) / all) * m.pop);
  } else {
    const county = Object.fromEntries(f.counties.map((q) => [q.id, toParties(q.votes)]));
    n.cons = OEVK.rows.map((o) => { const reg = HU_REGIONS.find((q) => q.id === o.region)!, big = OEVK.rows.filter((q) => q.region === o.region && q.seat === o.seat).length > 1 || o.no === 1, urban = o.region === 'HU-BU' ? 1 : clamp(reg.urban + (big ? 0.22 : -0.12), 0.2, 0.97); perCons[o.id] = county[o.region]; return { id: o.id, region: o.region, name: `${COUNTY_NAMES[o.region] ?? o.region} ${o.no}.`, seat: o.seat, lon: o.lon, lat: o.lat, electors: o.electors, groups: groupWeights(urban, reg.old), base: {}, mp: null } satisfies Constituency; });
    const all = HU_REGIONS.reduce((a, q) => a + q.pop, 0); for (const x of n.regions) x.pop = Math.round((HU_REGIONS.find((q) => q.id === x.id)!.pop / all) * m.pop);
  }
  n.parties = s.parties.map((p) => makeParty(p, true, r));
  commonSetup(n, c, r, pool, year, startDay);
  if (sc.start < (huMemberFrom('EU') ?? '')) for (const a of Object.values(n.actors)) if (a.role === 'EU-főtárgyaló') a.role = 'integrációs főtárgyaló';
  for (const p of s.parties) {
    const P = n.parties.find((q) => q.id === p.id)!, size = p.seats > 0.2 * f.rules.seats ? 14 : p.seats > 5 ? 9 : 5, doc = chairs(p.id, sc.start, L).length > 0;
    // dokumentált pártelnök híján a párt élén kitalált szereplők állnak; a valós képviselők mellettük, a saját dokumentált tisztségükkel szerepelnek
    if (!doc && !isResidual(P)) staffParty(n, P, r, pool, year, p.seats ? 3 : size);
    staffReal(n, P, sc.id, r, sc.start, startDay, size, !doc); if (isResidual(P)) { P.leader = ''; P.factions = []; }
  }
  { const t = s.parties.reduce((a, p) => a + p.list, 0) || 1; n.effect.loose = looseness(s.parties.map((p) => p.list / t)); }
  seedSupport(n, s.parties.map((p) => ({ ...p, seats: (p.seats * 199) / f.rules.seats })), r, perCons);
  setBudget(n, c, year, m.rev, m.deficit);
  if (!old) { // 2014: a legerősebb körzetek a dokumentált egyéni mandátumszám szerint, a kisebb pártok választanak először
    const t = tally(n, ids, 'smc'), cap = Object.fromEntries(s.parties.map((p) => [p.id, p.smc ?? 0])), cand: [number, string, string][] = [];
    n.cons.forEach((q, ci) => s.parties.forEach((p, i) => { if (cap[p.id]) cand.push([t.cons[ci][i] - Math.max(...t.cons[ci].filter((_, j) => j !== i)), q.id, p.id]); }));
    for (const [p, k] of Object.entries(cap).filter((x) => x[1]).sort((a, b) => a[1] - b[1])) { let left = k; for (const x of cand.filter((q) => q[2] === p).sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1))) { if (!left) break; if (!winners[x[1]]) { winners[x[1]] = p; left--; } } }
  }
  const seats = Object.fromEntries(s.parties.map((p) => [p.id, p.seats]));
  orderSeats(n, seatReal(n, sc.id, r, sc.start, seats, winners), seats);
  const src = (id: string): { title: string; url: string } => f.sources.find((q) => q.id === id) ?? f.sources[0], g = f.government, top = [...s.parties].filter((p) => p.seats).sort((a, b) => b.seats - a.seats).slice(0, 4).map((p) => `${p.short} ${p.seats}`).join(', ');
  n.facts = [
    ...HU_FACTS.filter((q) => parseDay(q.date) <= startDay).map((q) => { const x = SOURCES.find((y) => y.id === q.src)!; return { day: parseDay(q.date), title: q.title, source: x.title, url: x.url }; }),
    { day: parseDay(s.lastElection), title: `Országgyűlési választás (első forduló): ${top} mandátum; a közös listák és jelöltek megosztása a kezdőnapi frakciók szerint.`, source: src('seats').title, url: src('seats').url },
    { day: parseDay(g.pm.since), title: `${g.pm.name} miniszterelnök hivatalba lépett.`, source: src('wd').title, url: src('wd').url },
    { day: startDay, title: 'Előkészített, hiányos történelmi kezdőpont: a betöltött és a hiányzó adatok listája a kezdőképernyőn és a docs/TORTENELMI_KEZDOPONTOK.md fájlban olvasható. A kezdőnap utáni események a szimuláció termékei.', source: 'A játék adatkészlete (data/hu/history)', url: src('nvi').url },
  ].sort((a, b) => a.day - b.day);
  n.elections.push({ id: 'e0', day: parseDay(s.lastElection), country: 'HUN', kind: 'parliament', simulated: false, turnout: s.turnout, list: Object.fromEntries(s.parties.map((p) => [p.id, p.list / 100])), seats: Object.fromEntries(s.parties.filter((p) => p.seats).map((p) => [p.id, p.seats])), smc: Object.fromEntries(s.parties.filter((p) => p.smc).map((p) => [p.id, p.smc!])), winners, names: Object.fromEntries(s.parties.map((p) => [p.id, [p.short, p.color]])), source: 'NVI (hivatalos jegyzőkönyvi adatok)', shares: Object.fromEntries(Object.entries(perCons).map(([id, v]) => [id, Object.fromEntries(Object.entries(v).filter((x) => x[1] > 0.002).map(([k, x]) => [k, Math.round(x * 1e4) / 1e4]))])), note: old ? 'Az országos, a megyei és a választókerületi listás eredmény hivatalos; a közös listák megosztása a tagpártok között becslés.' : 'Az országos és a megyei eredmény hivatalos; a körzetenkénti megoszlás megyei szintről készült becslés a mai körzetbeosztásra.', valid: s.valid });
  c.lastElection = parseDay(sc.lastElection); c.nextElection = parseDay(sc.electionDay); c.govSince = parseDay(sc.govSince);
  if (govReal(n, sc.id, s.gov, sc.start, c.govSince, startDay)) {
    // a játék azon tárcáira, amelyekhez a forrásban nincs miniszter, kitalált (párton kívüli) szereplő kerül – valós képviselő nem kap nem dokumentált tisztséget
    const G = n.government!; for (const post of POSTS_ALL) if (!G.ministers.some((q) => q.post === post)) { const a = createActor(n, r, pool, 'politician', 'miniszter', null, year, {}); a.since = c.govSince; G.ministers.push({ post, actor: a.id, since: c.govSince, delegated: true, output: 0.5, party: null }); }
    setCapacity(n); c.leader = n.actors[G.pm].name;
  } else formInitialGovernment(n, r, s.gov, c.govSince, pool, year);
  officialsReal(n, sc.start, startDay, parseDay(sc.presidentUntil), c.govSince, L);
  if (!n.president.actor) { const pres = createActor(n, r, pool, 'institution', 'köztársasági elnök', null, year, { fame: 0.7 }); n.president = { actor: pres.id, since: c.govSince, until: parseDay(sc.presidentUntil) }; }
  n.effect.postal = 1; for (const [k, v] of Object.entries(s.postal)) n.effect['postal:' + k] = v;
  // kitalált szereplő nem viselheti dokumentált személy nevét
  { const real = realNames(), taken = new Set<string>([...real, ...Object.values(n.actors).map((a) => a.name)]); for (const a of Object.values(n.actors)) if (!a.q && real.has(a.name)) a.name = makeName(r, pool, a.sex, taken); }
  return n;
}

function seedSupport(n: Nation, ps: PartySeed[], r: Rng, results: Record<string, Record<string, number>> | null, spread = 1): void {
  for (const p of ps) { const pt = n.parties.find((q) => q.id === p.id)!; pt.org = clamp(0.3 + 0.55 * Math.sqrt(p.seats / 199) + 0.25 * (p.list / 60), 0.2, 0.95); pt.funds = Math.round(120 + p.list * 45 + p.seats * 6); pt.members = Math.round(400 + p.list * 520); }
  const S: Record<string, [number, number]> = { young: [0.10, -0.36], families: [0, -0.12], workers: [-0.28, 0.02], graduates: [0.42, 0.0], rural: [-0.5, 0.05], elderly: [0, 0.40] };
  for (const g of n.groups) for (const p of ps) g.aff[p.id] = 0.72 * (S[g.id][0] * p.urban + S[g.id][1] * p.old);
  const total = ps.reduce((a, p) => a + p.list, 0), reg: Record<string, Record<string, number>> = {};
  for (const x of n.regions) reg[x.id] = Object.fromEntries(ps.map((p) => [p.id, r.n(0, 0.075 * spread)]));
  for (const c of n.cons) for (const p of ps) c.base[p.id] = dlog(Math.max(0.001, p.list / total)) + reg[c.region][p.id] + r.n(0, 0.085 * spread);
  const norm = results ? Object.fromEntries(Object.entries(results).map(([id, v]) => { const s = Object.values(v).reduce((a, b) => a + b, 0); return [id, Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x / s]))]; })) : undefined;
  calibrate(n, Object.fromEntries(ps.map((p) => [p.id, p.list / total])), norm);
  n.support = tally(n, ps.map((p) => p.id), 'list').national;
}

export function formInitialGovernment(n: Nation, r: Rng, parties: PartyId[], since: number, pool: string, year: number): void {
  const main = n.parties.find((p) => p.id === parties[0])!, pm = n.actors[main.leader];
  pm.role = 'miniszterelnök'; pm.since = since;
  n.government = { no: 1, pm: pm.id, parties: [...parties], since, ministers: [], agreement: [], coherence: 0.75, caretaker: false, political: 60 };
  // a tárcák a kormánypártok mandátumai szerint oszlanak el (D'Hondt), a vezető párt választ először
  const POSTS: PostId[] = ['finance', 'interior', 'foreign', 'economy', 'defence', 'health', 'justice', 'education', 'social', 'transport', 'environment', 'agriculture', 'culture'];
  const got: Record<string, number> = {}, seats = (id: string): number => n.mps.filter((m) => m.party === id).length || (n.support[id] ?? 0.01) * 100;
  appointAll(n, r, pool, year, since, POSTS.map((post) => { const p = parties.reduce((a, b) => (seats(b) / ((got[b] ?? 0) + 1) > seats(a) / ((got[a] ?? 0) + 1) ? b : a)); got[p] = (got[p] ?? 0) + 1; return { post, party: p }; }));
}
/** Üres tárcák feltöltése: a kormánypártok legjobb szakpolitikusai, hiány esetén független szakember. */
export function appointAll(n: Nation, r: Rng, pool: string, year: number, day: number, posts?: { post: PostId; party: PartyId }[]): void {
  const g = n.government!; const all = Object.keys(BUDGET_LINES).length ? (['finance', 'economy', 'interior', 'justice', 'foreign', 'defence', 'health', 'education', 'social', 'environment', 'transport', 'agriculture', 'culture'] as PostId[]) : [];
  for (const post of all) {
    if (g.ministers.some((m) => m.post === post)) continue;
    const party = posts?.find((x) => x.post === post)?.party ?? g.parties[0];
    const busy = new Set([g.pm, ...g.ministers.map((m) => m.actor), ...n.parties.map((p) => p.leader)]);
    const cand = Object.values(n.actors).filter((a) => a.active && a.kind === 'politician' && a.party === party && !busy.has(a.id));
    const need = POST_SKILL[post];
    cand.sort((a, b) => b.skills[need] + 0.4 * b.fame - (a.skills[need] + 0.4 * a.fame) || (a.id < b.id ? -1 : 1));
    const a = cand.length && (cand[0].skills[need] > 0.42 || r.bool(0.4)) ? cand[0] : createActor(n, r, pool, 'politician', 'miniszter', r.bool(0.35) ? null : party, year, { });
    a.role = 'miniszter'; a.since = day; a.skills[need] = Math.max(a.skills[need], 0.35);
    g.ministers.push({ post, actor: a.id, since: day, delegated: true, output: 0.5, party: a.party });
  }
  setCapacity(n);
}
function setCapacity(n: Nation): void { const g = n.government!; n.capacity = clamp(g.ministers.reduce((s, m) => s + n.actors[m.actor].skills[POST_SKILL[m.post as PostId]], 0) / Math.max(1, g.ministers.length) * 0.8 + 0.15, 0.2, 0.95); }
export const POST_SKILL: Record<PostId, 'economy' | 'law' | 'organisation' | 'diplomacy' | 'policy' | 'media' | 'rhetoric'> = { pm: 'organisation', finance: 'economy', economy: 'economy', interior: 'organisation', justice: 'law', foreign: 'diplomacy', defence: 'organisation', health: 'policy', education: 'policy', social: 'policy', environment: 'policy', transport: 'organisation', agriculture: 'economy', culture: 'media' };

/** Többségi rendszer: a körzeti alapszintek addig igazodnak, míg egyszerre adják vissza a dokumentált mandátumszámot és az országos szavazatarányt. */
function fitDistricts(n: Nation, r: Rng, seeds: PartySeed[], winners: Record<string, PartyId>): void {
  const ids = seeds.map((p) => p.id), kind = n.electoral.kind, want = Object.fromEntries(ids.map((p) => [p, seeds.find((q) => q.id === p)!.list / 100])), edge = n.cons.map(() => 0.02 + 0.38 * r.f());
  for (let it = 0; it < 60; it++) {
    const t = tally(n, ids, 'smc'); let bad = 0;
    n.cons.forEach((q, ci) => { const w = winners[q.id]; if (!w) return; const v = Object.fromEntries(ids.map((p, i) => [p, t.cons[ci][i]])); let gap: number;
      if (kind === 'fptp') { let top = 0; for (const p of ids) if (p !== w && v[p] > top) top = v[p]; gap = dlog(Math.max(1e-6, top) / Math.max(1e-6, v[w])); }
      else { const x = runoff(n, v, 1, kind === 'irv' ? 0.97 : 0.72), m = x.a === w ? x.margin : x.b === w ? -x.margin : -0.35; gap = -m * 2.2; }
      if (gap > -edge[ci]) { if (gap > 0) bad++; q.base[w] = Math.min(6, (q.base[w] ?? -6) + (gap + edge[ci]) * 0.7); } });
    calibrate(n, want); if (!bad && it > 3) break;
  }
}

/** Más országok: régiók a térképről, pártok a dokumentált mandátumokból. */
export function buildGenericNation(c: Country, r: Rng, startDay: number): Nation {
  const row = ROW.get(c.id) as CountryRow, year = ymd(startDay).y, pool = poolOf(c.id, row.sub), e = c.eco;
  const n = blank(c.id, 'USD', 1); n.electoral = c.inst.electoral; n.turnout = 0.64;
  const geos = regionsOf(c.id), towns = CITIES.filter((t) => t[0] === c.id), popM = c.demo.pop * 1000;
  const centers = geos.map(regionCenter), areas = geos.map(regionArea);
  const cityPop = new Array(geos.length).fill(0), capital = new Array(geos.length).fill(0);
  for (const t of towns) { let bi = geos.findIndex((g) => regionContains(g, t[2], t[3])), bd = Infinity; if (bi < 0) centers.forEach((q, i) => { const d = (q[0] - t[2]) ** 2 + (q[1] - t[3]) ** 2 - Math.min(9, areas[i] / 40000) * 0.05; if (d < bd) { bd = d; bi = i; } }); cityPop[bi] += t[4]; if (t[5]) capital[bi] = 1; }
  const cityTot = Math.min(popM * 0.75, cityPop.reduce((a, b) => a + b, 0)), k = cityTot / Math.max(1, cityPop.reduce((a, b) => a + b, 0)), areaTot = areas.reduce((a, b) => a + Math.sqrt(b), 0);
  const known = REG_POP[c.id], kSum = known ? geos.reduce((a, g) => a + (known[g.id] ?? 0.1), 0) : 1, fixedSeats = REG_SEATS[c.id];
  n.regions = geos.map((g, i) => { const urbanPop = cityPop[i] * k, rural = ((popM - cityTot) * Math.sqrt(areas[i])) / areaTot; const est = urbanPop + rural, pop = known ? (popM * (known[g.id] ?? 0.1)) / kSum : est; const u = clamp(urbanPop / Math.max(pop, est * 0.5) + (c.demo.urban - 0.5) * 0.6, 0.1, 0.98); return { id: g.id, name: REG_NAME[g.id] ?? g.n, pop: Math.max(50, Math.round(pop * 1000)), gdpIdx: +(0.62 + 0.75 * u + (capital[i] ? 0.45 : 0)).toFixed(2), unemp: +(1.35 - 0.6 * u).toFixed(2), lon: centers[i][0], lat: centers[i][1], shareOld: c.demo.o, urban: u, head: null, geo: [g.id] }; });
  const el = c.inst.electoral, adults = 1 - c.demo.y * 1.2;
  const nCons = el.smcSeats > 0 ? el.smcSeats : 0;
  if (nCons >= n.regions.length) {
    const sum = fixedSeats ? Object.values(fixedSeats).reduce((q, v) => q + v, 0) : 0, seats = sum === nCons ? new Map(Object.entries(fixedSeats)) : largestRemainder(n.regions.map((x) => ({ id: x.id, votes: x.pop })), nCons);
    for (const x of n.regions) { const s = Math.max(0, seats.get(x.id)!); for (let i = 0; i < s; i++) { const u = clamp(x.urban + r.n(0, 0.16), 0.1, 1); n.cons.push({ id: `${x.id}#${i + 1}`, region: x.id, name: `${x.name} ${i + 1}.`, seat: x.name, lon: x.lon, lat: x.lat, electors: Math.round((x.pop / s) * adults), groups: groupWeights(u, x.shareOld), base: {}, mp: null }); } }
  } else for (const x of n.regions) n.cons.push({ id: x.id + '#1', region: x.id, name: x.name, seat: x.name, lon: x.lon, lat: x.lat, electors: Math.max(50, Math.round(x.pop * adults)), groups: groupWeights(x.urban, x.shareOld), base: {}, mp: null });
  const seatsAll = c.parties.reduce((a, p) => a + p.seats, 0);
  const seeds: PartySeed[] = c.parties.map((p) => ({ id: p.id, name: p.name, short: p.short, color: p.color, list: 100 * p.support, seats: Math.round((p.seats / seatsAll) * c.inst.lower.seats), urban: r.n(0, 0.55), old: r.n(0, 0.55), founded: year - r.int(5, 60) }));
  const diff = c.inst.lower.seats - seeds.reduce((a, p) => a + p.seats, 0); seeds[0].seats += diff;
  n.parties = seeds.map((p) => ({ ...makeParty(p, c.parties.find((q) => q.id === p.id)!.documented, r), threshold: el.threshold }));
  commonSetup(n, c, r, pool, year, startDay);
  for (const p of seeds) if (!isResidual(p)) staffParty(n, n.parties.find((q) => q.id === p.id)!, r, pool, year, p.seats > 0.15 * c.inst.lower.seats ? 14 : 6);
  seedSupport(n, seeds, r, null, n.cons.length > 60 ? 4.2 : 2);
  n.effect.loose = looseness(c.parties.map((p) => p.support));
  const home = HOME[c.id]; if (home) { for (const p of c.parties) if (home[p.short]) for (const q of n.cons) if (!home[p.short].includes(q.region)) q.base[p.id] = -14; else q.base[p.id] += 1; calibrate(n, Object.fromEntries(seeds.map((p) => [p.id, p.list / 100]))); }
  setBudget(n, c, year, e.rev, clamp(e.deficit, -0.06, 0.10));
  const winners: Record<string, PartyId> = {};
  if (el.smcSeats) { const ids = seeds.map((p) => p.id), t = tally(n, ids, 'smc'), cap = Object.fromEntries(seeds.map((p) => [p.id, p.seats])); const list: [number, string, string][] = []; n.cons.forEach((q, ci) => ids.forEach((p, i) => list.push([t.cons[ci][i], q.id, p]))); list.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1)); for (const [, q, p] of list) if (!winners[q] && cap[p] > 0) { winners[q] = p; cap[p]--; } }
  if (el.smcSeats && !el.listSeats) fitDistricts(n, r, seeds, winners);
  seatMps(n, r, pool, Object.fromEntries(seeds.map((p) => [p.id, p.seats])), winners);
  n.elections.push({ id: 'e0', day: c.lastElection, country: c.id, kind: 'parliament', simulated: false, turnout: 0.64, list: {}, seats: Object.fromEntries(seeds.map((p) => [p.id, p.seats])), winners: {}, names: Object.fromEntries(seeds.map((p) => [p.id, [p.short, p.color]])), source: KNOWN[c.id]?.src ?? 'CIA World Factbook', valid: 0, note: KNOWN[c.id]?.rows.some((p) => p[3]) ? 'A mandátumok és a nagyobb pártok szavazatarányai dokumentáltak, a körzeti eloszlás becslés.' : !c.parties.some((p) => p.documented) ? 'A mandátumok és a szavazatarányok becslések, nem dokumentált eredmények.' : 'A mandátumok dokumentáltak, a szavazatarány a mandátumokból becsült.' });
  const govs = c.parties.filter((p) => p.inGov).sort((a, b) => b.seats - a.seats).map((p) => p.id);
  if (GOV_SINCE[c.id]) c.govSince = parseDay(GOV_SINCE[c.id]);
  formInitialGovernment(n, r, govs.length ? govs : [seeds[0].id], c.govSince, pool, year);
  // elnöki rendszerben az államfő vezeti a kormányt; a mandátuma a következő (nem félidős) választásig tart
  const pres = c.inst.system === 'presidential', head = pres ? null : createActor(n, r, pool, 'institution', c.inst.head.title, null, year, c.inst.rules?.head.by === 'hereditary' ? { fame: 0.7, sex: 0 } : { fame: 0.7 });
  n.president = { actor: head?.id ?? n.government!.pm, since: c.govSince, until: HEAD_UNTIL[c.id] ? parseDay(HEAD_UNTIL[c.id]) : pres ? c.nextElection + 45 : startDay + Math.round(c.inst.head.termMonths * 30.4 * 0.6) };
  // országmodul: a kormányfő tisztségneve, az államfő megbízatásának dokumentált vége és megkezdett ciklusai
  if (c.inst.rules) { const pm = n.actors[n.government!.pm]; if (pm) pm.role = c.inst.pmTitle; if (c.headUntil != null) { n.president.until = c.headUntil; n.effect.presTerms = c.headTerms ?? 1; n.effect.cmTermEnd = c.headUntil; } else if (c.inst.rules.head.by === 'hereditary') n.president.until = startDay + 99999; }
  n.facts = [{ day: voteDay(c, startDay) ?? startDay, title: `${voteDay(c, startDay) === null || !c.parties.some((p) => p.documented) ? 'Kezdőnapi összetétel, a választás eredménye nincs betöltve' : 'A betöltött összetétel választása'}: ${c.parties.slice(0, 4).map((p) => `${p.short} ${p.seats}`).join(', ')}.`, source: KNOWN[c.id]?.src ?? 'CIA World Factbook', url: KNOWN[c.id]?.url ?? 'https://github.com/factbook/factbook.json' }];
  void pcOf;
  return n;
}

export function initialPerf(c: Country, n: Nation): void { n.perf = performance(c, n); for (const g of n.groups) for (const i of ISSUE_IDS) g.ref[i] = clamp(n.perf[i] + 0.012, 0, 1); }
