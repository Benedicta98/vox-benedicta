/** A részletesen szimulált fókuszország felépítése: Magyarország saját modulból, a többi az országadatokból. */
import type { Constituency, Country, Mp, Nation, Party, PartyId, Region } from './types.ts';
import { CITIES, ROW, type CountryRow } from './data.ts';
import { HU_FACTS, HU_INST, HU_REGIONS, SOURCES, type PartySeed, type Scenario } from '../institutions/modules/hungary.ts';
import oevkJson from '../../data/hu/oevk.json' with { type: 'json' };
import { regionArea, regionCenter, regionContains, regionsOf } from '../geo/topology.ts';
import { REG_NAME, REG_POP, REG_SEATS } from './regpop.ts';
import { GOV_SINCE, HEAD_UNTIL, HOME, KNOWN } from './known.ts';
import { runoff } from '../politics/runoff.ts';
import { BUDGET_LINES, POLICIES, type PostId } from '../gov/policies.ts';
import { BASE_SALIENCE, BASE_TURNOUT, GROUP_IDS, ISSUE_IDS, calibrate, groupWeights, performance, tally } from '../society/model.ts';
import { clamp, dlog } from '../core/dmath.ts';
import { parseDay, ymd } from '../core/calendar.ts';
import type { Rng } from '../core/rng.ts';
import { createActor } from '../actors/create.ts';
import { makeName, poolOf } from '../actors/names.ts';
import { largestRemainder } from '../institutions/electoral.ts';
import { pcOf } from './build.ts';

export interface Oevk { id: string; region: string; no: number; name: string; seat: string; lon: number; lat: number; electors: number | null; geo: number[][][] }
export const OEVK = oevkJson as unknown as { status: string; source: string; validFrom: string; results: Record<string, Record<string, Record<string, number>>> | null; rows: Oevk[] };

const emptyIssues = (x: number) => Object.fromEntries(ISSUE_IDS.map((i) => [i, x])) as Nation['perf'];

function blank(id: string, currency: string, fxUsd: number): Nation {
  return {
    id, currency, fxUsd, regions: [], cons: [], parties: [], actors: {}, mps: [], groups: [], perf: emptyIssues(0.5), media: emptyIssues(0.25), policy: Object.fromEntries(POLICIES.map((p) => [p.id, p.base])), effect: {}, capacity: 0.5,
    bills: [], budget: { year: 0, spend: {}, adopted: true, day: 0, deficitPlan: 0 }, nextBudget: null, government: null, president: { actor: '', since: 0, until: 0 }, campaign: null, polls: [], elections: [], situations: [], threads: [], news: [],
    support: {}, turnout: 0.6, localControl: {}, schedule: [], formation: null, series: { from: 0, step: 'month', v: {} }, satisfaction: 50, approval: 45, democracy: 0.7, used: [], seq: 1, broadcastsSeen: 0, facts: [], electoral: HU_INST.electoral,
  };
}

export function makeParty(p: { id: string; name: string; short: string; color: string; founded: number; threshold?: number }, real: boolean, r: Rng): Party {
  return { id: p.id, name: p.name, short: p.short, color: p.color, founded: p.founded, real, active: true, threshold: p.threshold ?? 0.05, leader: '', members: 2000, funds: 200, org: 0.5, cohesion: clamp(r.n(0.68, 0.08), 0.4, 0.92), credibility: clamp(r.n(0.5, 0.06), 0.3, 0.7), pledges: [], learn: {}, strategy: 'ground', focusIssue: r.pick(ISSUE_IDS), stanceGov: 0, relations: {}, pollMemory: [], factions: [] };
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
  const e = c.eco, primary = (revPct + deficit - e.interest) * 100, sum = Object.values(BUDGET_LINES).reduce((a, b) => a + b.base, 0);
  n.effect.rev0 = revPct * 100;
  for (const [k, l] of Object.entries(BUDGET_LINES)) { const v = (l.base * primary) / sum; n.budget.spend[k] = v; n.effect['base:' + k] = v; }
  n.budget = { ...n.budget, year, adopted: true, deficitPlan: deficit };
  e.rev = revPct; e.spend = revPct + deficit; e.deficit = deficit;
}

/** A választási eredményhez tartozó képviselők: kitalált nevek, a körzeti győztesek a legerősebb körzeteikből. */
export function seatMps(n: Nation, r: Rng, pool: string, seats: Record<PartyId, number>, winners: Record<string, PartyId>): void {
  const mps: Mp[] = [], left: Record<PartyId, number> = { ...seats }, taken = new Set<string>();
  const roster: Record<PartyId, string[]> = {};
  for (const p of n.parties) roster[p.id] = Object.values(n.actors).filter((a) => a.active && a.party === p.id && a.kind === 'politician').sort((a, b) => b.fame - a.fame).map((a) => a.id);
  const make = (party: PartyId, cid: string | null): Mp => {
    left[party] = (left[party] ?? 0) - 1;
    const aid = cid ? undefined : roster[party]?.shift(), a = aid ? n.actors[aid] : null, pt = n.parties.find((x) => x.id === party);
    return { name: a?.name ?? makeName(r, pool, r.bool(0.34) ? 1 : 0, taken), party, seat: 0, cid, loyalty: clamp((pt?.cohesion ?? 0.6) + r.n(0.12, 0.12), 0.2, 1), actor: aid };
  };
  for (const c of n.cons) { const w = winners[c.id]; if (!w) { c.mp = null; continue; } const m = make(w, c.id); mps.push(m); c.mp = { party: w, name: m.name }; }
  for (const p of n.parties) while ((left[p.id] ?? 0) > 0) mps.push(make(p.id, null));
  // ülésrend: pártonként összefüggő ék, a pártok kiinduló sorrendje a választói súlypontjuk (város–vidék) szerint
  const order = [...n.parties].filter((p) => seats[p.id]).sort((a, b) => lean(n, a.id) - lean(n, b.id)).map((p) => p.id);
  mps.sort((a, b) => order.indexOf(a.party) - order.indexOf(b.party));
  mps.forEach((m, i) => { m.seat = i; });
  n.mps = mps;
}
const lean = (n: Nation, p: PartyId): number => { let s = 0, t = 0; for (const c of n.cons) { const d = dlog(1) + (c.base[p] ?? -6); s += d * (c.groups[4] - c.groups[3]) * c.electors; t += c.electors; } return s / t; };

export function buildHungary(c: Country, sc: Scenario, r: Rng, startDay: number): Nation {
  const n = blank('HUN', 'Ft', 330), year = ymd(startDay).y, pool = 'hu', m = sc.macro, e = c.eco;
  c.inst = structuredClone(HU_INST); n.electoral = c.inst.electoral;
  const g = m.growth;
  Object.assign(e, { growth: g, infl: m.infl, inflExp: 0.6 * m.infl + 0.4 * 0.03, target: 0.03, cred: 0.8, rate: m.rate, neutral: 0.017, unemp: m.unemp, nairu: m.unemp * 0.98, debt: m.debt, gdp: m.gdpUsd, costOfDebt: clamp(0.03 + 0.42 * m.rate, 0.02, 0.07), premium: 0.012, trust: 0.50, human: 0.60, health: 0.60, infra: 0.62, housing: 0.42, tech: 0.55, pot: e.real * 1.008 });
  e.interest = e.costOfDebt * e.debt; c.lever = { rev0: m.rev };
  n.turnout = sc.turnout;
  n.regions = HU_REGIONS.map((x) => { const cen = regionCenter(regionsOf('HUN').find((q) => q.id === x.id)!); return { id: x.id, name: x.name, pop: 0, gdpIdx: x.gdpIdx, unemp: x.unemp, lon: cen[0], lat: cen[1], shareOld: x.old, urban: x.urban, head: null, geo: [x.id] } satisfies Region; });
  const adults = c.demo.pop * (1 - c.demo.y * 1.22), per = (adults * 1e6) / 106;
  n.cons = OEVK.rows.map((o) => {
    const reg = HU_REGIONS.find((q) => q.id === o.region)!, big = OEVK.rows.filter((q) => q.region === o.region && q.seat === o.seat).length > 1 || o.no === 1;
    const urban = o.region === 'HU-BU' ? 1 : clamp(reg.urban + (big ? 0.22 : -0.12), 0.2, 0.97);
    return { id: o.id, region: o.region, name: o.name, seat: o.seat, lon: o.lon, lat: o.lat, electors: Math.round(o.electors ?? per), groups: groupWeights(urban, reg.old), base: {}, mp: null } satisfies Constituency;
  });
  for (const x of n.regions) { const k = n.cons.filter((q) => q.region === x.id); x.pop = Math.round((k.reduce((a, q) => a + q.electors, 0) / n.cons.reduce((a, q) => a + q.electors, 0)) * c.demo.pop * 1e6); }
  n.parties = sc.parties.map((p) => makeParty(p, true, r));
  commonSetup(n, c, r, pool, year, startDay);
  for (const p of sc.parties) staffParty(n, n.parties.find((q) => q.id === p.id)!, r, pool, year, p.seats > 40 ? 14 : p.seats > 5 ? 9 : 5);
  seedSupport(n, sc.parties, r, OEVK.results?.[sc.id] ?? null);
  setBudget(n, c, year, m.rev, m.deficit);
  // induló képviselők: a legerősebb körzetek a dokumentált egyéni mandátumszám szerint
  const winners: Record<string, PartyId> = {}, t = tally(n, sc.parties.map((p) => p.id), 'smc');
  const official = OEVK.results?.[sc.id];
  if (official) for (const [id, v] of Object.entries(official)) winners[id] = Object.entries(v).sort((a, b) => b[1] - a[1])[0][0];
  else if (sc.parties.some((p) => p.smc)) {
    const cap = Object.fromEntries(sc.parties.map((p) => [p.id, p.smc ?? 0]));
    let miss = 106 - Object.values(cap).reduce((a, b) => a + b, 0); for (const p of sc.parties) if (miss > 0 && !p.smc && p.seats > 9) { const k = Math.min(miss, p.seats); cap[p.id] = k; miss -= k; }
    const cand: [number, string, string][] = []; n.cons.forEach((q, ci) => sc.parties.forEach((p, i) => { if (cap[p.id]) cand.push([t.cons[ci][i] - Math.max(...t.cons[ci].filter((_, j) => j !== i)), q.id, p.id]); }));
    // a kisebb pártok kapják először a legjobb körzeteiket
    const small = Object.entries(cap).filter((x) => x[1]).sort((a, b) => a[1] - b[1]);
    for (const [p, k] of small) { let left = k; for (const x of cand.filter((q) => q[2] === p).sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1))) { if (!left) break; if (!winners[x[1]]) { winners[x[1]] = p; left--; } } }
  }
  seatMps(n, r, pool, Object.fromEntries(sc.parties.map((p) => [p.id, p.seats])), winners);
  n.facts = HU_FACTS.filter((f) => parseDay(f.date) <= startDay).map((f) => { const s = SOURCES.find((q) => q.id === f.src)!; return { day: parseDay(f.date), title: f.title, source: s.title, url: s.url }; });
  n.elections.push({ id: 'e0', day: parseDay(sc.lastElection), country: 'HUN', kind: 'parliament', simulated: false, turnout: sc.id === 'hu-2026-01' ? 0.6959 : sc.turnout, list: sc.id === 'hu-2026-01' ? {} : Object.fromEntries(sc.parties.map((p) => [p.id, p.list / 100])), seats: Object.fromEntries(sc.parties.filter((p) => p.seats).map((p) => [p.id, p.seats])), winners, names: Object.fromEntries(sc.parties.map((p) => [p.id, [p.short, p.color]])), source: 'NVI / NVB', note: OEVK.results?.[sc.id] ? undefined : 'Az országos eredmény dokumentált; a körzetenkénti kiosztás a modell becslése.', valid: sc.valid });
  c.lastElection = parseDay(sc.lastElection); c.nextElection = parseDay(sc.electionDay); c.govSince = parseDay(sc.govSince);
  formInitialGovernment(n, r, sc.gov, c.govSince, pool, year);
  const pres = createActor(n, r, pool, 'institution', 'köztársasági elnök', null, year, { fame: 0.7 });
  n.president = { actor: pres.id, since: c.govSince, until: parseDay(sc.presidentUntil) };
  n.effect.postal = 1; for (const [k, v] of Object.entries(sc.postal)) n.effect['postal:' + k] = v;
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
  n.capacity = clamp(g.ministers.reduce((s, m) => s + n.actors[m.actor].skills[POST_SKILL[m.post as PostId]], 0) / Math.max(1, g.ministers.length) * 0.8 + 0.15, 0.2, 0.95);
}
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
  for (const p of seeds) staffParty(n, n.parties.find((q) => q.id === p.id)!, r, pool, year, p.seats > 0.15 * c.inst.lower.seats ? 14 : 6);
  seedSupport(n, seeds, r, null, n.cons.length > 60 ? 4.2 : 2);
  n.effect.loose = clamp(0.2 + 0.27 * (1 / c.parties.reduce((a, p) => a + p.support * p.support, 0) - 2), 0.2, 1);
  const home = HOME[c.id]; if (home) { for (const p of c.parties) if (home[p.short]) for (const q of n.cons) if (!home[p.short].includes(q.region)) q.base[p.id] = -14; else q.base[p.id] += 1; calibrate(n, Object.fromEntries(seeds.map((p) => [p.id, p.list / 100]))); }
  setBudget(n, c, year, e.rev, clamp(e.deficit, -0.06, 0.10));
  const winners: Record<string, PartyId> = {};
  if (el.smcSeats) { const ids = seeds.map((p) => p.id), t = tally(n, ids, 'smc'), cap = Object.fromEntries(seeds.map((p) => [p.id, p.seats])); const list: [number, string, string][] = []; n.cons.forEach((q, ci) => ids.forEach((p, i) => list.push([t.cons[ci][i], q.id, p]))); list.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1)); for (const [, q, p] of list) if (!winners[q] && cap[p] > 0) { winners[q] = p; cap[p]--; } }
  if (el.smcSeats && !el.listSeats) fitDistricts(n, r, seeds, winners);
  seatMps(n, r, pool, Object.fromEntries(seeds.map((p) => [p.id, p.seats])), winners);
  n.elections.push({ id: 'e0', day: c.lastElection, country: c.id, kind: 'parliament', simulated: false, turnout: 0.64, list: {}, seats: Object.fromEntries(seeds.map((p) => [p.id, p.seats])), winners: {}, names: Object.fromEntries(seeds.map((p) => [p.id, [p.short, p.color]])), source: KNOWN[c.id]?.src ?? 'CIA World Factbook', valid: 0, note: KNOWN[c.id]?.rows.some((p) => p[3]) ? 'A mandátumok és a nagyobb pártok szavazatarányai dokumentáltak, a körzeti eloszlás becslés.' : 'A mandátumok dokumentáltak, a szavazatarány a mandátumokból becsült.' });
  const govs = c.parties.filter((p) => p.inGov).sort((a, b) => b.seats - a.seats).map((p) => p.id);
  if (GOV_SINCE[c.id]) c.govSince = parseDay(GOV_SINCE[c.id]);
  formInitialGovernment(n, r, govs.length ? govs : [seeds[0].id], c.govSince, pool, year);
  // elnöki rendszerben az államfő vezeti a kormányt; a mandátuma a következő (nem félidős) választásig tart
  const pres = c.inst.system === 'presidential', head = pres ? null : createActor(n, r, pool, 'institution', c.inst.head.title, null, year, { fame: 0.7 });
  n.president = { actor: head?.id ?? n.government!.pm, since: c.govSince, until: HEAD_UNTIL[c.id] ? parseDay(HEAD_UNTIL[c.id]) : pres ? c.nextElection + 45 : startDay + Math.round(c.inst.head.termMonths * 30.4 * 0.6) };
  n.facts = [{ day: c.lastElection, title: `Legutóbbi választás: ${c.parties.slice(0, 4).map((p) => `${p.short} ${p.seats}`).join(', ')}.`, source: KNOWN[c.id]?.src ?? 'CIA World Factbook', url: KNOWN[c.id]?.url ?? 'https://github.com/factbook/factbook.json' }];
  void pcOf;
  return n;
}

export function initialPerf(c: Country, n: Nation): void { n.perf = performance(c, n); for (const g of n.groups) for (const i of ISSUE_IDS) g.ref[i] = clamp(n.perf[i] + 0.012, 0, 1); }
