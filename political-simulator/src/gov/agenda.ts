/** Kormányzati napirend: a kabinet és a miniszterek törvényjavaslatai, éves költségvetés, politikai tőke, átalakítás. */
import { isResidual } from '../world/residual.ts';
import type { Bill, Budget, Nation, World } from '../world/types.ts';
import { policyLean } from '../polity/ideology.ts';
import { actor, addShock, because, inGov, isPlayerPm, news, party, rngOf, seatsOf } from '../game/context.ts';
import { clamp, dexp } from '../core/dmath.ts';
import { BUDGET_LINES, ISSUE_POST, POLICIES, POLICY, POSTS, type PolicyDef, type PostId } from './policies.ts';
import { balance, norm, policyCost } from './effects.ts';
import { billTitle, createBill, electorate, govShare, snap, whip } from './parliament.ts';
import { POST_SKILL, appointAll } from '../world/nation.ts';
import { ISSUE_IDS } from '../society/model.ts';
import { poolOf } from '../actors/names.ts';
import { ymd } from '../core/calendar.ts';
import { say } from '../events/text.ts';
import { num, pct } from '../i18n/hungarian.ts';
import { ROW } from '../world/data.ts';

/** Népszerűség szerinti irány: +1, ha az eszköz emelése javítja a saját ügyét, −1, ha rontja. */
const HELPS: Record<string, number> = { pit: -1, vat: -1, vatfood: -1, corp: -0.4, social: -0.6, wealth: 0.4, pitprog: 0.2, pensionage: -1, workmigr: -0.2, carbon: 0.8 };
export const helps = (d: PolicyDef): number => HELPS[d.id] ?? 1;

/** Egy lehetséges változtatás politikai értéke a kormányzó erő szemszögéből. */
export function policyValue(w: World, d: PolicyDef, steps: number): number {
  const n = w.nation, g = n.government!, main = g.parties[0], P = party(n, main)!, e = w.countries[n.id].eco, pm = actor(n, g.pm)!;
  const from = n.policy[d.id], to = snap(d, from + steps * d.step); if (to === from) return -9;
  const dn = norm(d.id, to) - norm(d.id, from); let s = 0;
  for (const p of g.parties) for (const x of party(n, p)?.pledges ?? []) if (x.policy === d.id && x.state === 'open') s += (p === main ? 2.4 : 1.1) * Math.sign((x.target - from) * steps) * clamp(Math.abs(x.target - from) / (Math.abs(steps) * d.step), 0, 1);
  for (const a of g.agreement) if (a.policy === d.id) s += 1.5 * Math.sign((a.target - from) * steps);
  const el = electorate(n, main); n.groups.forEach((q, i) => { s += (0.6 * el[i] + 0.4 * q.size) * (d.groups[q.id] ?? 0) * dn * 7; });
  let sal = 0; for (const q of n.groups) sal += q.size * q.salience[d.issue];
  s += Math.sign(steps) * helps(d) * sal * 13 * clamp(0.58 - n.perf[d.issue], -0.25, 0.5) * (d.issue === P.focusIssue ? 1.5 : 1);
  const bal = balance(n, d, from, to), press = Math.max(0, e.deficit - 0.028) * 100; // %pont a GDP-ben
  s += bal * (bal < 0 ? 0.55 + 0.62 * press : 0.12 + 0.55 * press) * (0.7 + 0.6 * pm.traits.patience);
  // intézményi karok: valós személy jellemvonása nem számít; a kormány fő pártjának jogállami elkötelezettsége dönt (kitalált kormányfőnél a saját integritása is)
  if (d.cardinal && d.issue === 'integrity') s += Math.sign(steps) * (pm.q ? 0.14 : pm.traits.integrity - 0.36) * 2.4 * (govShare(n) > 0.66 ? 1.2 : 0.6);
  s += 0.8 * Math.sign(steps) * policyLean(P.ideo, d); // a párt iránya: baloldali vagy jobboldali, szabadelvű vagy rendpárti, nyitott vagy szuverenista lépés
  const since = w.day - (n.effect['chg:' + d.id] ?? -9999); s -= 2.2 * dexp(-since / 380);
  s -= 0.5 * Math.max(0, Math.abs(norm(d.id, to)) - 0.45) * 6;
  return s;
}
export function pickReform(w: World, post?: PostId, noise = 0.6): Bill['changes'] | null {
  const r = rngOf(w, 'agenda'), n = w.nation; let best: { v: number; c: Bill['changes'] } | null = null;
  for (const d of POLICIES) {
    if (post && d.post !== post) continue; if (d.id === 'euro' && !w.countries[n.id].orgs.includes('EU')) continue;
    if (n.bills.some((b) => !['law', 'rejected', 'withdrawn'].includes(b.stage) && b.changes.some((c) => c.policy === d.id))) continue;
    if (d.cardinal && n.id === 'HUN' && govShare(n) < 0.6) continue;
    for (const k of [-3, -2, -1, 1, 2, 3]) { const v = policyValue(w, d, k) - 0.15 * Math.abs(k) + r.n(0, noise); if (!best || v > best.v) { const from = n.policy[d.id], to = snap(d, from + k * d.step); if (to !== from) best = { v, c: [{ policy: d.id, from, to }] }; } }
  }
  if (!best || best.v < 0.75) return null;
  // kiadással járó csomag mellé ellentételezés
  const c0 = best.c[0], d0 = POLICY.get(c0.policy)!, bal = balance(n, d0, c0.from, c0.to);
  if (bal < -0.25 && w.countries[n.id].eco.deficit > 0.04 && r.bool(0.55)) { let o: { v: number; c: Bill['changes'][0] } | null = null; for (const d of POLICIES) { if (d.id === d0.id || (d.cardinal && govShare(n) < 0.67)) continue; for (const k of [-1, 1, 2]) { const from = n.policy[d.id], to = snap(d, from + k * d.step), b = balance(n, d, from, to); if (b < 0.1) continue; const v = policyValue(w, d, k); if (!o || v > o.v) o = { v, c: { policy: d.id, from, to } }; } } if (o && o.v > -0.6) best.c.push(o.c); }
  return best.c;
}
const popular = (n: Nation, ch: Bill['changes']): number => { let s = 0; for (const c of ch) { const d = POLICY.get(c.policy)!; for (const g of n.groups) s += g.size * (d.groups[g.id] ?? 0) * (norm(d.id, c.to) - norm(d.id, c.from)) * 3; } return s; };

/** Kéthetes kabinetülés. A játékos-miniszterelnök csak a rábízott (delegált) tárcák ügyeit engedi át. */
export function stepAgenda(w: World): void {
  const n = w.nation, g = n.government, r = rngOf(w, 'agenda'); if (!g) return;
  g.political = clamp(g.political + 1.3 + 0.05 * (n.approval - 40) + (w.day - g.since < 200 ? 1.2 : 0), 0, 100);
  if (g.caretaker || n.campaign && n.campaign.kind === 'parliament') return;
  const open = n.bills.filter((b) => !b.special && inGov(n, b.by) && !['law', 'rejected', 'withdrawn'].includes(b.stage)).length;
  const room = Math.round(2 + 4 * n.capacity); const mine = isPlayerPm(w);
  if (open < room && g.political > 14) {
    const posts = mine ? g.ministers.filter((m) => m.delegated).map((m) => m.post as PostId) : [undefined];
    if (posts.length) {
      const post = mine ? r.pick(posts as PostId[]) : undefined, ch = r.bool(mine ? 0.45 : 0.62) ? pickReform(w, post, mine ? 0.5 : 0.7) : null;
      if (ch) { const d = POLICY.get(ch[0].policy)!, m = g.ministers.find((x) => x.post === d.post); const b = createBill(w, { by: g.parties[0], actor: m?.actor ?? g.pm, changes: ch, support: popular(n, ch) }); const wp = whip(w, b); if (wp.yes < wp.needed && r.bool(0.8)) n.bills.pop(); else { g.political -= 3 + 5 * Math.max(0, -b.support); } }
    }
  }
  // ellenzéki javaslatok: napirenden tartják a gyenge pontot
  if (r.bool(0.28)) {
    const opp = n.parties.filter((p) => p.active && !isResidual(p) && !inGov(n, p.id) && seatsOf(n, p.id) > 0 && w.player?.party !== p.id); const P = r.weighted(opp, (p) => seatsOf(n, p.id) ** 0.7);
    if (P) { const c = P.pledges.filter((x) => x.state === 'open' && Math.abs(n.policy[x.policy] - x.target) > 1e-9); const x = c.length ? r.pick(c) : null, l = POLICIES.filter((d) => d.issue === P.focusIssue), d = x ? POLICY.get(x.policy)! : l.length ? r.pick(l) : null; if (d) { const from = n.policy[d.id], to = snap(d, x ? x.target : from + r.int(1, 2) * d.step * (helps(d) > 0 ? 1 : -1)); if ((to - from) * helps(d) > 0 && !n.bills.some((b) => b.changes[0]?.policy === d.id && w.day - b.day < 120)) { const ch = [{ policy: d.id, from, to }]; createBill(w, { by: P.id, actor: P.leader, changes: ch, support: popular(n, ch) }); } } }
  }
}
/** Havonta: miniszterek teljesítménye, menesztés, üres posztok betöltése. */
export function stepCabinet(w: World): void {
  const n = w.nation, g = n.government, r = rngOf(w, 'agenda'); if (!g) return;
  for (const m of g.ministers) {
    const a = actor(n, m.actor); if (!a) continue; const s = a.skills[POST_SKILL[m.post as PostId]];
    let perf = 0, k = 0; for (const i of ISSUE_IDS) if (ISSUE_POST[i] === m.post) { perf += n.perf[i]; k++; }
    m.output = clamp(m.output + 0.12 * (0.55 * s + 0.45 * (k ? perf / k : 0.5) - m.output) + r.n(0, 0.02), 0, 1);
    a.approval = clamp(a.approval + 0.12 * (28 + 42 * m.output - a.approval) + r.n(0, 0.8), 8, 85); a.fame = clamp(a.fame + 0.006, 0, 0.9);
  }
  if (!isPlayerPm(w) && !g.caretaker) {
    const pm = actor(n, g.pm)!, bad = [...g.ministers].filter((m) => m.actor !== w.player?.actor).sort((a, b) => a.output - b.output)[0];
    if (bad && bad.output < 0.42 && w.day - bad.since > 240 && r.bool(0.10 + 0.25 * pm.traits.temper)) {
      // valós személynél a szöveg a tárcáról szól, minősítés és a „menesztés” szó nélkül
      because(w, 'minister:' + bad.post, actor(n, bad.actor)?.q
        ? [`a tárca mért teljesítménye ${num(bad.output, 2)}: a kormány tárcái közül a legalacsonyabb (a csere mércéje 0,42)`, `az előző miniszter ${Math.round((w.day - bad.since) / 30.4)} hónapja vezette a tárcát`, 'a kormányfő új minisztert nevezett ki a tárca élére']
        : [`a tárca mért teljesítménye ${num(bad.output, 2)}: a kormány leggyengébb tárcája (a menesztés mércéje 0,42)`, `az előző miniszter ${Math.round((w.day - bad.since) / 30.4)} hónapja vezette a tárcát`, 'a kormányfő menesztette, és új minisztert nevezett ki']);
      const a = actor(n, bad.actor)!; g.ministers = g.ministers.filter((m) => m !== bad); a.role = 'volt miniszter'; a.active = false;
      appointAll(n, r, poolOf(n.id, ROW.get(n.id)?.sub), ymd(w.day).y, w.day, [{ post: bad.post as PostId, party: bad.party ?? g.parties[0] }]);
      a.active = true; const b = actor(n, g.ministers.find((m) => m.post === bad.post)?.actor);
      news(w, { topic: 'politics', w: 0.52, title: say(n, r, a.q ? [`Miniszterváltás: ${a.name} helyére ${b?.name} érkezik`, `Miniszterváltás: ${a.name} helyére ${b?.name} érkezik`, `${b?.name} az új miniszter`] : [`Miniszterváltás: ${a.name} helyére ${b?.name} érkezik`, `Menesztették: ${a.name}`, `${b?.name} az új miniszter`]), body: a.q ? `${POSTS[bad.post as PostId]}: ${a.name} ${Math.round((w.day - bad.since) / 30.4)} hónap után távozott a tisztségből. Az utódja ${b?.name}. (Szimulált esemény.)` : `${POSTS[bad.post as PostId]}: ${a.name} ${Math.round((w.day - bad.since) / 30.4)} hónap után távozik. ${b?.q ? `Az utódja ${b.name}.` : `${b?.name} fő feladata a tárca teljesítményének helyreállítása lesz.`}`, /* valós elődnél nincs „menesztés” és nincs minősítés, valós utódnak a hír nem tűz ki feladatot */ actors: [a.id, b?.id ?? ''].filter(Boolean), tone: -0.1, data: { issue: ISSUE_IDS.find((i) => ISSUE_POST[i] === bad.post) } });
    }
  }
  if (g.ministers.length < 13 && !isPlayerPm(w)) appointAll(n, r, poolOf(n.id, ROW.get(n.id)?.sub), ymd(w.day).y, w.day);
  n.capacity = clamp(n.capacity + 0.2 * (g.ministers.reduce((s, m) => s + (actor(n, m.actor)?.skills[POST_SKILL[m.post as PostId]] ?? 0.3), 0) / 13 * 0.8 + 0.12 + 0.08 * g.coherence - n.capacity), 0.15, 0.95);
  g.coherence = clamp(g.coherence + 0.05 * (0.72 - 0.07 * (g.parties.length - 1) - g.coherence) + r.n(0, 0.012), 0.05, 0.98);
}

/** A pénzügyminiszter tervezete: hiánycél a ciklusból és az adósságból, súlypontok a gyenge területekből. */
export function draftBudget(w: World, year: number): Budget {
  const n = w.nation, c = w.countries[n.id], e = c.eco, g = n.government, fin = actor(n, g?.ministers.find((m) => m.post === 'finance')?.actor), pm = actor(n, g?.pm);
  const elect = ymd(c.nextElection).y === year ? 0.010 * (1.2 - (pm?.traits.patience ?? 0.5)) : 0;
  const goal = clamp(0.034 + elect - 0.03 * Math.max(0, e.debt - 0.65) - 0.010 * ((fin?.traits.integrity ?? 0.5) - 0.5) + 0.25 * Math.max(0, e.unemp - e.nairu), 0.004, 0.06);
  let d = clamp((goal - e.deficit) * 100, -1.9, 1.2); if (e.deficit > 0.09) d -= 0.8;
  const spend: Record<string, number> = {}, keys = Object.keys(BUDGET_LINES), need: Record<string, number> = {}; let tot = 0;
  const I: Record<string, string> = { pensions: 'pensions', health: 'health', education: 'education', science: 'education', family: 'family', welfare: 'living', safety: 'safety', transport: 'rural', economy: 'jobs', energy: 'energy', environment: 'energy', housing: 'housing', agriculture: 'rural', admin: 'rural' };
  let m = 0; for (const k of keys) { const i = I[k] as 'health' | undefined; let sal = 0.05; if (i) for (const q of n.groups) sal += q.size * q.salience[i]; need[k] = i ? sal * (0.62 - n.perf[i]) * 9 : -0.12; m += (need[k] * n.budget.spend[k]) / sum(n.budget.spend); }
  for (const k of keys) { const cur = n.budget.spend[k], floor = (n.effect['base:' + k] ?? BUDGET_LINES[k].base) * (k === 'pensions' ? 0.86 : 0.55), sh = cur / sum(n.budget.spend) * (k === 'pensions' ? 0.35 : 1); const v = Math.max(floor, cur + d * sh * (d < 0 ? 1 - clamp(need[k] - m, -0.6, 0.6) : 1) + cur * clamp(0.10 * (need[k] - m), -0.05, 0.06)); spend[k] = Math.round(v * 100) / 100; tot += v; }
  void tot; return { year, spend, adopted: false, day: w.day, deficitPlan: clamp(e.deficit + (sum(spend) - sum(n.budget.spend)) / 100, -0.05, 0.15) };
}
export const sum = (x: Record<string, number>): number => Object.values(x).reduce((a, b) => a + b, 0);
/** A tervezet egyenlege a jelenlegi pályához mérten. */
export const plannedDeficit = (w: World, b: Budget): number => w.countries[w.focus].eco.deficit + (sum(b.spend) - sum(w.nation.budget.spend)) / 100;

export function stepBudget(w: World): void {
  const n = w.nation, t = ymd(w.day), r = rngOf(w, 'agenda');
  if (t.m === 10 && t.d === 5 && n.government) {
    n.nextBudget = draftBudget(w, t.y + 1);
    if (!n.government.caretaker) news(w, { topic: 'economy', w: 0.45, title: say(n, r, [`Elkészült a ${t.y + 1}. évi költségvetés tervezete`, `Ennyi pénzből gazdálkodhat az ország ${t.y + 1}-ben`]), body: `A tervezet ${pct(n.nextBudget.deficitPlan)}-os hiánnyal számol. A legnagyobb növekedést ${topLine(n, n.nextBudget, 1)} kapná, a legnagyobb visszafogás ${topLine(n, n.nextBudget, -1)} területén várható.`, actors: [n.government.ministers.find((m) => m.post === 'finance')?.actor ?? ''].filter(Boolean), data: { issue: 'taxes' } });
  }
  if (t.m === 11 && t.d === 12 && n.nextBudget && !n.nextBudget.adopted && n.government && !n.government.caretaker) { n.nextBudget.deficitPlan = plannedDeficit(w, n.nextBudget); createBill(w, { by: n.government.parties[0], actor: n.government.ministers.find((m) => m.post === 'finance')?.actor, title: `${n.nextBudget.year}. évi központi költségvetés`, special: 'budget', payload: { budget: n.nextBudget }, rule: 'present' }); }
  // az elfogadott költségvetés január 1-jén lép életbe; ha a zárószavazás vagy a kihirdetés átcsúszik az új évre, a kihirdetés másnapján
  if (n.nextBudget?.adopted && n.nextBudget.year <= t.y) { n.budget = { ...n.nextBudget, day: w.day }; n.nextBudget = null; }
  else if (t.m === 1 && t.d === 1 && n.nextBudget && !n.bills.some((b) => b.special === 'budget' && b.stage === 'signature')) {
    { news(w, { topic: 'economy', w: 0.55, title: 'Nincs elfogadott költségvetés: átmeneti gazdálkodás kezdődött', body: 'A minisztériumok a tavalyi keretek időarányos részét használhatják fel.', tone: -0.4 }); addShock(w, 'confidence', -0.02, 5); n.budget.year = t.y; n.nextBudget = null;
      // túlzott hiánynál a törvényi adósságfék elfogadott büdzsé nélkül is arányos zárolást ír elő
      const e = w.countries[n.id].eco; if (e.deficit > 0.06 && e.debt > 0.6) { const cut = clamp((e.deficit - 0.05) * 0.25, 0.002, 0.02) * 100, tot = sum(n.budget.spend); for (const k in n.budget.spend) n.budget.spend[k] = Math.max(Math.round(n.budget.spend[k] * (1 - cut / tot) * 100) / 100, 0.75 * (n.effect['base:' + k] ?? 0)); news(w, { topic: 'economy', w: 0.6, title: `Életbe lépett az adósságfék: ${pct(cut / 100)} zárolás`, body: `A hiány ${pct(e.deficit)}, az adósság a GDP ${pct(e.debt, 0)}-a. Költségvetés híján minden fejezet arányosan kevesebbet költhet.`, tone: -0.5 }); } }
  }
}
function topLine(n: Nation, b: Budget, s: number): string { const k = Object.keys(b.spend).sort((x, y) => s * (b.spend[y] - n.budget.spend[y] - (b.spend[x] - n.budget.spend[x])))[0]; return BUDGET_LINES[k].name.toLowerCase(); }
export const effectiveSpend = (n: Nation, line: string): number => n.budget.spend[line] + policyCost(n, line);
export { billTitle, num };
