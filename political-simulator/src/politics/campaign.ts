/** Kampány: alkalmazkodó pártstratégiák, költés, megszólalások, viták. A hatás területenként és csökkenő hozadékkal érvényesül. */
import { isResidual } from '../world/residual.ts';
import type { CampaignPlan, IssueId, Nation, Party, PartyId, World } from '../world/types.ts';
import { SIM, actor, inGov, isPlayerParty, mediaPush, news, party, rngOf, seatsOf, shiftSupport } from '../game/context.ts';
import { clamp, dexp, dlog } from '../core/dmath.ts';
import { ISSUE_IDS } from '../society/model.ts';
import { ISSUES, POLICIES, POLICY } from '../gov/policies.ts';
import { helps } from '../gov/agenda.ts';
import { snap } from '../gov/parliament.ts';
import { startThread } from '../events/threads.ts';
import { say } from '../events/text.ts';
import type { Rng } from '../core/rng.ts';

/** Stratégiák: [terep, média, digitális, hangnem] */
export const STRATEGIES: Record<string, { name: string; mix: [number, number, number]; tone: number }> = {
  ground: { name: 'Személyes jelenlét', mix: [0.7, 0.15, 0.15], tone: 0.2 }, air: { name: 'Médiaoffenzíva', mix: [0.15, 0.7, 0.15], tone: 0.3 }, digital: { name: 'Online mozgósítás', mix: [0.2, 0.15, 0.65], tone: 0.35 },
  attack: { name: 'Támadó kampány', mix: [0.25, 0.5, 0.25], tone: 0.85 }, policy: { name: 'Programközpontú kampány', mix: [0.4, 0.35, 0.25], tone: 0.05 },
};
export const openCampaign = (w: World, kind: 'parliament' | 'ep' | 'local', election: number): void => {
  const n = w.nation, plans: Record<PartyId, CampaignPlan> = {}; const r = rngOf(w, 'campaign');
  for (const p of n.parties) if (p.active && !isResidual(p)) { plans[p.id] = plan(w, p, r); pledgesFor(w, p, r, kind === 'parliament' ? 5 : 2); }
  n.campaign = { election, kind, plans, spent: {}, debate: kind === 'parliament' ? election - 9 : null, boost: Object.fromEntries(n.regions.map((x) => [x.id, {}])) };
  news(w, { topic: 'election', w: 0.6, title: say(n, r, ['Elkezdődött a kampány', 'Rajtol a választási kampány', `${Math.round((election - w.day) / 7)} hét a szavazásig`]), body: `${Object.keys(plans).length} párt vág neki a versenynek. A legtöbbet emlegetett témák: ${topIssues(n).slice(0, 3).map((i) => ISSUES[i]).join(', ')}.`, data: { issue: topIssues(n)[0] } });
};
export function topIssues(n: Nation): IssueId[] { const s = (i: IssueId) => n.groups.reduce((a, g) => a + g.size * g.salience[i], 0); return [...ISSUE_IDS].sort((a, b) => s(b) - s(a)); }

/** A párt fő ügye: ellenzékből a kormány gyenge pontja, kormányon a legjobb eredmény. */
export function bestIssue(w: World, p: Party, r: Rng): IssueId {
  const n = w.nation, g = inGov(n, p.id), L = actor(n, p.leader); let b: IssueId = p.focusIssue, s = -9;
  for (const i of ISSUE_IDS) { let sal = 0, gap = 0; for (const q of n.groups) { sal += q.size * q.salience[i]; gap += q.size * (q.ref[i] - n.perf[i]); } const l = p.learn['issue:' + i]; const v = sal * 5 * (g ? 0.5 + n.perf[i] : 1 + 5 * Math.max(-0.12, gap) + (0.5 - n.perf[i])) + (L?.issue === i ? 0.22 : 0) + (i === p.focusIssue ? 0.18 : 0) + (l ? clamp(l.v, -0.4, 0.4) : 0) + r.n(0, 0.16); if (v > s) { s = v; b = i; } }
  return b;
}
export function plan(w: World, p: Party, r: Rng): CampaignPlan {
  const n = w.nation; let best = 'ground', bs = -9; const L = actor(n, p.leader);
  for (const k of Object.keys(STRATEGIES)) { const l = p.learn['st:' + k]; const prior = k === 'ground' ? p.org * 0.4 : k === 'air' ? (L?.skills.media ?? 0.5) * 0.35 : k === 'attack' ? (L?.traits.temper ?? 0.5) * 0.35 : k === 'policy' ? p.credibility * 0.4 : 0.18; const v = prior + (l ? l.v + 0.22 / Math.sqrt(1 + l.n) : 0.25) + r.n(0, 0.1); if (v > bs) { bs = v; best = k; } }
  p.strategy = best; const st = STRATEGIES[best], weeks = 8;
  // célterületek: ahol a legtöbb megfordítható szavazó él
  const reg = [...n.regions].map((x) => ({ id: x.id, v: x.pop ** 0.7 * (0.6 + r.f() * 0.6) })).sort((a, b) => b.v - a.v).slice(0, 5).map((x) => x.id);
  return { message: p.focusIssue = bestIssue(w, p, r), tone: st.tone, ground: st.mix[0], media: st.mix[1], digital: st.mix[2], regions: reg, budgetWeek: Math.round((p.funds * 0.8) / weeks), auto: !isPlayerParty(w, p.id) };
}
/** Programvállalások a párt fő ügyeiből; a cél a jelenlegi szinttől függ, ezért minden ciklusban mások. */
export function pledgesFor(w: World, p: Party, r: Rng, count: number): void {
  if (isPlayerParty(w, p.id) && !w.player?.delegate.programme) return;
  const n = w.nation, iss = [p.focusIssue, ...p.factions.map((f) => f.issue), ...topIssues(n).slice(0, 4)]; let open = p.pledges.filter((x) => x.state === 'open').length;
  for (let k = 0; k < count * 2 && open < count; k++) { const i = r.pick(iss), l = POLICIES.filter((d) => d.issue === i && !p.pledges.some((x) => x.policy === d.id && x.state === 'open')); if (!l.length) continue; const d = r.pick(l), room = helps(d) > 0 ? d.max - n.policy[d.id] : n.policy[d.id] - d.min; if (room < d.step * 1.5) continue; const t = snap(d, n.policy[d.id] + Math.sign(helps(d)) * d.step * r.int(1, 4)); if (t === n.policy[d.id]) continue; p.pledges.push({ policy: d.id, target: t, from: n.policy[d.id], day: w.day, due: w.day + 1500, state: 'open' }); open++; }
  if (p.pledges.length > 14) p.pledges = p.pledges.filter((x) => x.state === 'open').slice(-14);
}
/** Heti kampánylépés. */
export function stepCampaign(w: World): void {
  const n = w.nation, C = n.campaign, r = rngOf(w, 'campaign'); if (!C) return;
  const ps = Object.keys(C.plans).filter((p) => party(n, p)?.active); let pool = 0; for (const p of ps) pool += Math.sqrt(Math.max(1, Math.min(C.plans[p].budgetWeek, party(n, p)!.funds)));
  for (const rg of n.regions) for (const p of Object.keys(C.boost[rg.id])) C.boost[rg.id][p] *= 0.93;
  for (const p of ps) {
    const P = party(n, p)!, pl = C.plans[p], L = actor(n, P.leader), before = n.support[p] ?? 0, key = 'st:' + P.strategy, prev = n.effect['sup:' + p];
    if (prev !== undefined && pl.auto) { for (const kk of [key, 'issue:' + pl.message]) { const l = (P.learn[kk] ??= { n: 0, v: 0 }); l.n = Math.min(20, l.n + 1); l.v += (clamp(dlog(Math.max(0.002, before) / Math.max(0.002, prev)) * 7, -1, 1) - l.v) / Math.min(8, l.n + 1); } }
    n.effect['sup:' + p] = before;
    const spend = Math.min(P.funds, pl.budgetWeek); P.funds = Math.max(0, P.funds - spend); C.spent[p] = (C.spent[p] ?? 0) + spend;
    const voice = Math.sqrt(Math.max(1, spend)) / pool; let sal = 0, gap = 0; for (const g of n.groups) { sal += g.size * g.salience[pl.message]; gap += g.size * (g.ref[pl.message] - n.perf[pl.message]); }
    const msg = clamp(0.4 + 4.5 * sal + (inGov(n, p) ? 1.3 * (n.perf[pl.message] - 0.5) : 2.4 * gap + 1.0 * (0.5 - n.perf[pl.message])), 0.1, 1.7) * (0.5 + P.credibility);
    const rep = n.effect['rep:' + p + pl.message] = (n.effect['rep:' + p + pl.message] ?? 0) * 0.8 + 1, tired = 1 / (1 + 0.10 * rep); // önismétlés csökkenő hatással
    const eff = 0.052 * Math.sqrt(ps.length) * voice * msg * tired;
    for (const rg of n.regions) { const local = pl.regions.includes(rg.id) ? 1.9 : 0.75, b = C.boost[rg.id]; const x = eff * (pl.ground * (0.4 + P.org) * local * 1.15 + pl.media * (0.55 + (L?.skills.media ?? 0.5)) + pl.digital * (0.5 + 0.7 * rg.urban)) + r.n(0, 0.006); b[p] = clamp((b[p] ?? 0) + x, -0.4, 0.4); }
    if (pl.tone > 0.5) { const T = [...ps].filter((q) => q !== p).sort((a, b) => (n.support[b] ?? 0) - (n.support[a] ?? 0))[0]; if (T) { const TA = actor(n, party(n, T)!.leader), hit = eff * 0.8 * (pl.tone - 0.3) * (0.5 + (TA?.exposure ?? 0.4)); for (const rg of n.regions) { const b = C.boost[rg.id]; b[T] = (b[T] ?? 0) - hit; } P.credibility = clamp(P.credibility - 0.0035 * pl.tone, 0.1, 0.95); P.relations[T] = clamp((P.relations[T] ?? 0) - 2.5, -100, 100); const Q = party(n, T)!; Q.relations[p] = clamp((Q.relations[p] ?? 0) - 2.5, -100, 100); } }
    mediaPush(n, pl.message, 0.10 * voice);
    if (pl.auto && r.bool(0.22)) C.plans[p] = { ...plan(w, P, r), budgetWeek: Math.round(P.funds / Math.max(1, Math.ceil((C.election - w.day) / 7))) };
  }
}
/** Tévévita: a jelenlévő pártvezetők teljesítménye készségből, felkészültségből és a téma állásából. */
export function holdDebate(w: World, playerScore?: number): void {
  const n = w.nation, r = rngOf(w, 'campaign'), C = n.campaign; if (!C) return;
  const ps = n.parties.filter((p) => p.active && C.plans[p.id]).sort((a, b) => (n.support[b.id] ?? 0) - (n.support[a.id] ?? 0)).slice(0, 4).filter((p) => (n.support[p.id] ?? 0) > 0.03);
  if (ps.length < 2) return; const topics = topIssues(n).slice(0, 3);
  const res = ps.map((p) => { const L = actor(n, p.leader)!; const isP = L.id === w.player?.actor; let s = 0.45 * L.skills.rhetoric + 0.2 * L.skills.media + 0.25 * L.traits.charisma + 0.12 * p.credibility + r.n(0, 0.10); s += 0.5 * (inGov(n, p.id) ? topics.reduce((a, i) => a + n.perf[i] - 0.5, 0) / 3 : topics.reduce((a, i) => a + 0.5 - n.perf[i], 0) / 3); if (isP && playerScore !== undefined) s = 0.45 * s + 0.6 * playerScore; return { p, L, s }; }).sort((a, b) => b.s - a.s);
  const mean = res.reduce((a, x) => a + x.s, 0) / res.length;
  for (const x of res) { const d = clamp((x.s - mean) * 0.42, -0.08, 0.08); for (const rg of n.regions) C.boost[rg.id][x.p.id] = (C.boost[rg.id][x.p.id] ?? 0) + d; x.L.approval = clamp(x.L.approval + d * 60, 5, 95); shiftSupport(n, x.p.id, d * 0.3); }
  const gapPts = res[0].s - res[1].s; const a = res[0], z = res[res.length - 1];
  // valós pártelnök szereplését a hír nem rangsorolja és nem minősíti; a kitalált szereplőről szóló tagmondat megmarad
  const plain = ['Lezajlott a pártok tévévitája', `Tévévita ${res.length} párt részvételével`], ps2 = res.map((x) => x.p.short).join(', ');
  const verdict = a.L.q ? ` A résztvevő pártok: ${ps2}. ${SIM}` : ` A gyorsfelmérés szerint a nézők ${Math.round(clamp(34 + gapPts * 160, 30, 62))}%-a ${a.L.name} teljesítményét tartotta a legjobbnak${z.L.q ? `. A résztvevő pártok: ${ps2}. ${SIM}` : `, a leggyengébbnek ${z.L.name} szereplését ítélték.`}`;
  news(w, { topic: 'election', w: 0.8, title: say(n, r, a.L.q ? plain : gapPts > 0.09 ? [`${a.L.name} uralta a vitát`, `Egyértelmű vitagyőztes: ${a.L.name}`] : [`Szoros vita: hajszállal ${a.L.name} volt a jobb`, `Kiélezett vita a pártvezetők között`]), body: `A témák: ${topics.map((i) => ISSUES[i]).join(', ')}.${verdict}`, actors: res.map((x) => x.L.id), data: { debate: res.map((x) => [x.p.id, x.L.id, Math.round(x.s * 100) / 100]), topics, issue: topics[0] } });
}
export function maybeDebate(w: World): void {
  const n = w.nation, C = n.campaign; if (!C || C.debate !== w.day) return;
  const pl = w.player, P = party(n, pl?.party); if (pl && P && P.leader === pl.actor && (n.support[P.id] ?? 0) > 0.03 && !pl.delegate.debate) startThread(w, 'debate', { data: { child: 1 }, actors: [pl.actor] }); else holdDebate(w);
}
/** Kampányzárás: a lendület egy része tartós kötődéssé válik. */
export function closeCampaign(w: World): void {
  const n = w.nation, C = n.campaign; if (!C) return; let tot = 0; for (const x of n.regions) tot += x.pop;
  for (const p of Object.keys(C.plans)) { let b = 0; for (const x of n.regions) b += (C.boost[x.id][p] ?? 0) * x.pop; shiftSupport(n, p, 0.3 * (b / tot)); delete n.effect['sup:' + p]; }
  n.campaign = null;
}
export { dexp, seatsOf, POLICY };
