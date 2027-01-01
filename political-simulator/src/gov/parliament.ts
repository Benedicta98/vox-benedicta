/** Törvényhozás: benyújtás → bizottság → vita → képviselőnkénti szavazás → államfő / alkotmánybíróság → hatály. */
import type { Bill, Nation, Party, PartyId, World } from '../world/types.ts';
import { billLean } from '../polity/ideology.ts';
import { SIM, actor, addShock, inGov, isPlayerParty, news, party, remember, rngOf, seatsOf, shiftSupport, uid } from '../game/context.ts';
import { clamp, dexp, dtanh } from '../core/dmath.ts';
import { BUDGET_LINES, POLICY, POLICIES } from './policies.ts';
import { balance, norm } from './effects.ts';
import { passes } from '../institutions/electoral.ts';
import { relate } from '../actors/create.ts';
import { cap, num, theW, TheW } from '../i18n/hungarian.ts';
import { say } from '../events/text.ts';
import type { Rng } from '../core/rng.ts';
import { startThread } from '../events/threads.ts';

/** szabályozási érték mértékegységgel, magyar írásmóddal */
const amount = (unit: string, v: number): string => num(v, frac(v)) + (unit === 'index' ? ' pont' : unit.startsWith('%') ? '%' : ` ${unit}`);
export const house = (w: World): string => w.countries[w.focus].inst.lower.name;
/** A párt táborának társadalmi összetétele (Σ = 1). */
export function electorate(n: Nation, p: PartyId): number[] {
  const l = n.groups.map((g) => g.size * g.turnout * dexp(g.aff[p] ?? 0)), s = l.reduce((a, b) => a + b, 0) || 1; return l.map((x) => x / s);
}
/** Mennyire kedvez a változás a párt táborának: −1…1. */
export function fit(n: Nation, p: PartyId, ch: Bill['changes']): number {
  const e = electorate(n, p); let s = 0;
  for (const c of ch) { const d = POLICY.get(c.policy); if (d) n.groups.forEach((g, i) => { s += e[i] * (d.groups[g.id] ?? 0) * (norm(d.id, c.to) - norm(d.id, c.from)) * 4; }); }
  return dtanh(s);
}
const pledgeFit = (P: Party, ch: Bill['changes']): number => {
  let s = 0;
  for (const c of ch) for (const x of P.pledges) if (x.policy === c.policy && x.state !== 'broken') s += Math.sign((x.target - c.from) * (c.to - c.from));
  return clamp(s, -1.5, 1.5);
};
/** Frakcióálláspont −1 (nem) … +1 (igen); a játékos pártjánál csak ajánlás. */
export function partyLine(w: World, b: Bill, p: PartyId): number {
  const n = w.nation, P = party(n, p); if (!P) return 0;
  const g = n.government, main = g?.parties[0], L = actor(n, P.leader), deals = (b.payload?.deals ?? {}) as Record<string, number>;
  if (b.special === 'noconfidence') { const by = String(b.payload?.by ?? ''); return p === by ? 1 : inGov(n, p) ? -1 : dtanh(0.7 + (L ? relate(L, actor(n, String(b.payload?.candidate)) ?? L) / 60 : 0) + (n.satisfaction < 45 ? 0.6 : 0) + (deals[p] ?? 0)); }
  if (b.special === 'investiture') { const ps = (b.payload?.parties ?? []) as string[]; return ps.includes(p) ? 1 : dtanh(-0.8 + (deals[p] ?? 0)); }
  if (b.special === 'president') return ((b.payload?.nominee as string) && p === b.by) ? 1 : inGov(n, p) === inGov(n, b.by) ? 0.8 : -0.5 + (deals[p] ?? 0);
  let s = 1.1 * pledgeFit(P, b.changes) + 1.5 * fit(n, p, b.changes) + (deals[p] ?? 0) + 0.9 * billLean(P, b.changes);
  if (P.ideo && !inGov(n, p) && inGov(n, b.by)) s += 0.5 * (P.ideo.v[8] - 0.5) - 0.4 * (P.ideo.v[6] - 0.4); // alkukész ellenzéki párt könnyebben támogat kormányjavaslatot, a radikális nehezebben
  if (b.special === 'constitution') s += inGov(n, p) ? 1 : -1.1;
  if (b.special === 'budget') {
    // kisebbségi kormánynál vagy elnöki rendszerben a büdzséről alkudni kell: a növekvő adósságteher és a leállás kockázata engedményre készteti az ellenzéket
    const own = (g?.parties ?? []).reduce((a, q) => a + seatsOf(n, q), 0), short = own * 2 <= n.mps.length, eco = w.countries[n.id].eco, pres = w.countries[n.id].inst.noConfidence === 'none';
    s += g && inGov(n, p) ? 1.6 : !short ? -1.3 : (pres ? 0.1 : -0.5) + 0.8 * ((L?.traits.pragmatism ?? 0.5) - 0.4) + 6 * Math.max(0, eco.deficit - 0.05) + 0.4 * (n.effect.noBudget ?? 0) + (P.relations[main ?? ''] ?? 0) / 70;
  }
  else if (inGov(n, b.by)) s += inGov(n, p) ? 1.0 * (0.4 + (g?.coherence ?? 0.6)) + (p === main ? 0.7 : 0.1) : -0.55 - 0.4 * (L ? L.traits.temper - 0.5 : 0) + 0.7 * ((L?.traits.pragmatism ?? 0.5) - 0.5) + (P.relations[main ?? ''] ?? 0) / 90;
  else s += p === b.by ? 1.6 : inGov(n, p) ? -0.9 : 0.35 + (P.relations[b.by] ?? 0) / 80;
  if (!b.special && b.changes.length) { // fedezet: magas hiánynál a képviselők a költséges javaslatoktól húzódoznak, a megtakarítást könnyebben támogatják
    const over = clamp((w.countries[n.id].eco.deficit - 0.045) * 100, 0, 8), net = b.changes.reduce((a, c) => { const d = POLICY.get(c.policy); return a + (d ? balance(n, d, c.from, c.to) : 0); }, 0);
    s += net * over * (net < 0 ? 0.32 : 0.2) * (p === b.by ? 0.6 : 1);
  }
  for (const a of g?.agreement ?? []) if (inGov(n, p) && a.party === p) for (const c of b.changes) if (c.policy === a.policy) s += Math.sign((a.target - c.from) * (c.to - c.from)) * 1.2;
  return dtanh(s);
}
/** Névre szóló szavazás; a hűség és a frakciófegyelem dönti el a kiszavazást. */
export function takeVote(w: World, b: Bill, r: Rng): NonNullable<Bill['votes']> {
  const n = w.nation, by: Record<string, [number, number, number]> = {}; let yes = 0, no = 0, abstain = 0, seats = '';
  // titkos szavazás: államfőválasztás és bizalmatlansági indítvány; a kormányfő megválasztása nyílt, kivéve a német kancellárválasztást (titkos szavazólappal)
  const secret = b.special === 'president' || b.special === 'noconfidence' || (b.special === 'investiture' && n.id === 'DEU');
  // a kormány sorsáról döntő szavazásokon mindenki jelen van: egy-két hiányzó miatt nem bukik el a kormányfőválasztás, és nem jön miatta új választás
  const full = b.special === 'investiture' || b.special === 'noconfidence';
  for (const m of n.mps) {
    if (m.vacant) { seats += '-'; continue; } // betöltetlen hely
    const L = b.lines[m.party] ?? 0, P = party(n, m.party), disc = clamp(m.loyalty * 0.75 + 0.35 * (P?.cohesion ?? 0.6), 0.2, 1.1);
    const x = L * (0.45 + 0.85 * disc) + r.n(0, 0.05 + 0.46 * (1 - clamp(disc, 0, 1)) * (secret ? 1.35 : 1)), t = (by[m.party] ??= [0, 0, 0]);
    if (r.f() < 0.018 && !full) { seats += '-'; continue; } // hiányzó képviselő
    if (x > 0.14) { yes++; t[0]++; seats += 'i'; } else if (x < -0.14) { no++; t[1]++; seats += 'n'; } else { abstain++; t[2]++; seats += 't'; }
  }
  return { yes, no, abstain, byParty: by, seats };
}
/** Előrejelzés a felülethez és az AI-nak: várható igenek és a szükséges többség. */
export function whip(w: World, b: Bill): { yes: number; no: number; needed: number; seats: number } {
  const n = w.nation, S = w.countries[n.id].inst.lower.seats; let yes = 0, no = 0;
  for (const p of n.parties) { const s = seatsOf(n, p.id); if (!s) continue; const L = isPlayerParty(w, p.id) && b.lines[p.id] !== undefined ? b.lines[p.id] : partyLine(w, b, p.id); if (L > 0.14) yes += s; else if (L < -0.14) no += s; }
  return { yes, no, needed: passes(yes, no, Math.max(0, n.mps.length - yes - no), S, b.rule).needed, seats: n.mps.length };
}

export const phrase = (c: { policy: string; from: number; to: number }): string => { const d = POLICY.get(c.policy)!; return c.to >= c.from ? d.up : d.down; };
export function billTitle(ch: Bill['changes']): string { const l = ch.map(phrase); return cap(l.length > 1 ? `${l.slice(0, -1).join(', ')} és ${l[l.length - 1]}` : l[0] ?? 'törvénymódosítás'); }

export function createBill(w: World, o: { by: PartyId; actor?: string | null; changes?: Bill['changes']; title?: string; special?: Bill['special']; payload?: Record<string, unknown>; rule?: Bill['rule']; urgent?: boolean; support?: number }): Bill {
  const n = w.nation, ch = o.changes ?? [], hu = n.id === 'HUN';
  const cardinal = ch.some((c) => POLICY.get(c.policy)?.cardinal);
  const no = (n.effect.billNo = (n.effect.billNo ?? 0) + 1);
  const b: Bill = { id: uid(n, 'T'), title: o.title ?? billTitle(ch), by: o.by, actor: o.actor ?? null, day: w.day, stage: o.urgent ? 'vote' : 'draft', next: w.day + (o.urgent ? 1 : 7), changes: ch, special: o.special, payload: { ...o.payload, no }, rule: o.rule ?? (cardinal && hu ? 'twothirds_present' : 'present'), lines: {}, support: o.support ?? 0 };
  n.bills.push(b);
  if (n.bills.length > 160) n.bills = n.bills.filter((x) => !['law', 'rejected', 'withdrawn'].includes(x.stage) || w.day - x.day < 1500).slice(-160);
  return b;
}

export function stepBills(w: World): void {
  const n = w.nation, r = rngOf(w, 'parliament'), hu = n.id === 'HUN', spec = w.countries[n.id].inst;
  for (const b of [...n.bills]) {
    if (b.next > w.day || ['law', 'rejected', 'withdrawn'].includes(b.stage)) continue;
    switch (b.stage) {
      case 'draft': b.stage = 'committee'; b.next = w.day + r.int(8, 18);
        if (!b.special && (b.changes.some((c) => Math.abs(norm(c.policy, c.to) - norm(c.policy, c.from)) > 0.1) || r.bool(0.4))) {
          const P = party(n, b.by), d = POLICY.get(b.changes[0]?.policy ?? '');
          news(w, { topic: 'parliament', w: 0.34, title: say(n, r, [`Benyújtották: ${b.title}`, `${b.title}: megérkezett a javaslat az ${house(w) === 'Országgyűlés' ? 'Országgyűléshez' : 'elnökséghez'}`, `Új törvényjavaslat a ${P?.short} részéről: ${b.title}`]), body: d ? say(n, r, [`A változás tárgya: ${d.name.toLowerCase()}, ${amount(d.unit, b.changes[0].from)} helyett ${amount(d.unit, b.changes[0].to)}.`, `Az indoklás szerint a jelenlegi ${amount(d.unit, b.changes[0].from)} helyett ${amount(d.unit, b.changes[0].to)} lenne az új érték (${d.name.toLowerCase()}).`]) : 'A bizottságok a jövő héten kezdik a tárgyalást.', actors: b.actor ? [b.actor] : [], data: { bill: b.id, issue: d?.issue } });
        }
        break;
      case 'committee': {
        // a bizottságban a partner és a szakma puhíthatja a javaslatot
        if (!b.special && inGov(n, b.by) && r.bool(0.22 * (1.2 - (n.government?.coherence ?? 0.6))) && b.changes.length === 1) { const c = b.changes[0], d = POLICY.get(c.policy)!; if (Math.abs(c.to - c.from) > 1.5 * d.step) { c.to = snap(d, c.from + (c.to - c.from) * 0.6); b.note = 'a bizottság mérsékelte'; } }
        b.stage = 'debate'; b.next = w.day + r.int(6, 14); break;
      }
      case 'debate': b.stage = 'vote'; b.next = nextSitting(w.day + r.int(2, 8)); break;
      case 'vote': decideVote(w, b, r); break;
      case 'signature': {
        const pres = actor(n, n.president.actor), k = b.changes.map((c) => POLICY.get(c.policy)!), sens = k.some((d) => d.issue === 'integrity' && b.changes.some((c) => c.policy === d.id && c.to < c.from));
        const p = b.payload?.returned || b.special === 'constitution' || spec.head.veto === 'none' ? 0 : clamp(0.025 + (sens ? 0.55 * (pres?.traits.integrity ?? 0.5) : 0) + (b.support < 0 ? 0.05 : 0) + (spec.head.veto === 'strong' && !inGov(n, b.by) ? 0.35 : 0), 0, 0.7);
        const x = r.f();
        if (b.special === 'budget' || x >= p) { enact(w, b); break; }
        if (hu && x < p * 0.45) { b.stage = 'court'; b.next = w.day + 30; news(w, { topic: 'parliament', w: 0.5, title: `Alkotmánybírósághoz küldte az elnök: ${b.title}`, body: pres?.q ? `${TheW(spec.head.title)} az Alkotmánybíróságtól kérte a törvény vizsgálatát. A testületnek harminc napja van dönteni. ${SIM}` : `${pres?.name ?? 'Az államfő'} szerint a törvény alaptörvény-ellenes lehet. A testületnek harminc napja van dönteni.`, actors: pres ? [pres.id] : [], tone: -0.2, data: { bill: b.id } }); }
        else { b.payload = { ...b.payload, returned: 1 }; b.stage = 'vote'; if (spec.head.veto === 'strong') b.rule = 'twothirds_all'; b.next = nextSitting(w.day + r.int(8, 20)); news(w, { topic: 'parliament', w: 0.5, title: say(n, r, [`Visszaküldte az elnök a törvényt: ${b.title}`, pres?.q ? `Újra a képviselők elé kerül a törvény: ${b.title}` : `Politikai vétó: ${b.title}`]), body: `${pres?.q ? TheW(spec.head.title) : pres?.name ?? 'Az államfő'} megfontolásra visszaadta a törvényt${spec.head.veto === 'strong' ? '; a felülbíráláshoz kétharmad kell' : ', amelyről a képviselők újra szavaznak'}.${pres?.q ? ` ${SIM}` : ''}`, actors: pres ? [pres.id] : [], tone: -0.2, data: { bill: b.id } }); }
        break;
      }
      case 'court': if (r.bool(0.45)) { b.stage = 'rejected'; b.note = 'alaptörvény-ellenes'; news(w, { topic: 'parliament', w: 0.55, title: `Alaptörvény-ellenes: ${b.title}`, body: 'A törvény nem léphet hatályba, a kormány átdolgozást ígér.', actors: [], tone: -0.4, data: { bill: b.id } }); } else enact(w, b); break;
    }
  }
}
const frac = (x: number): number => (Math.abs(x - Math.round(x)) < 1e-9 ? 0 : Math.abs(x * 10 - Math.round(x * 10)) < 1e-9 ? 1 : 2);
export const snap = (d: { min: number; max: number; step: number }, v: number): number => Math.round(clamp(Math.round(v / d.step) * d.step, d.min, d.max) * 1000) / 1000;
/** Ülésnap: hétfőtől szerdáig, a nyári és téli szünetet kihagyva a sürgős ügyek kivételével. */
const nextSitting = (d: number): number => { while (![1, 2, 3].includes((((d + 4) % 7) + 7) % 7)) d++; return d; };

export function setLines(w: World, b: Bill): void { for (const p of w.nation.parties) if (seatsOf(w.nation, p.id) && b.lines[p.id] === undefined) b.lines[p.id] = partyLine(w, b, p.id); }

export function decideVote(w: World, b: Bill, r: Rng): boolean {
  const n = w.nation, S = w.countries[n.id].inst.lower.seats; setLines(w, b);
  b.votes = takeVote(w, b, r);
  const v = b.votes, res = passes(v.yes, v.no, v.abstain, S, b.rule), P = party(n, b.by);
  const rebels = Object.entries(v.byParty).map(([p, x]) => [p, (b.lines[p] ?? 0) > 0.14 ? x[1] + x[2] : (b.lines[p] ?? 0) < -0.14 ? x[0] : 0] as const).sort((a, z) => z[1] - a[1])[0];
  const line = `${v.yes} igen, ${v.no} nem, ${v.abstain} tartózkodás; ${res.needed} igen kellett`;
  const extra = { bill: b.id, votes: [v.yes, v.no, v.abstain], issue: POLICY.get(b.changes[0]?.policy ?? '')?.issue };
  if (b.special === 'investiture' || b.special === 'noconfidence' || b.special === 'president') { b.stage = res.ok ? 'law' : 'rejected'; return res.ok; }
  if (res.ok) {
    b.stage = 'signature'; b.next = w.day + (b.special === 'budget' ? 3 : 5) + (w.countries[n.id].inst.upper ? 18 : 0);
    const up = w.countries[n.id].inst.upper;
    if (up?.elected && !b.payload?.second && r.bool(clamp(0.28 - (v.yes - v.no) / S, 0.02, 0.3))) { b.payload = { ...b.payload, second: 1 }; b.stage = 'vote'; b.next = w.day + 25; b.lines = {}; news(w, { topic: 'parliament', w: 0.42, title: `Visszadobta a felsőház: ${b.title}`, body: `Az alsóház elfogadta (${line}), a ${up.name} azonban módosítást kér.`, actors: [], data: extra }); return true; }
    const big = b.special === 'budget' || b.special === 'constitution' || b.rule !== 'present' || Math.abs(b.support) > 0.3 || b.changes.some((c) => Math.abs(norm(c.policy, c.to) - norm(c.policy, c.from)) > 0.14);
    news(w, { topic: 'parliament', w: b.special ? 0.66 : big ? 0.52 : 0.38, title: say(n, r, [`Elfogadták: ${b.title}`, `Megszavazta ${theW(house(w))}: ${b.title}`, `${v.yes} igennel átment: ${b.title}`]), body: `A szavazás eredménye: ${line}.` + (rebels && rebels[1] > 3 ? ` A ${party(n, rebels[0])?.short} frakciójából ${rebels[1]} képviselő eltért a frakció álláspontjától.` : ''), actors: b.actor ? [b.actor] : [], tone: 0.1, data: extra });
    if (rebels && rebels[1] > 0.12 * seatsOf(n, rebels[0])) { const q = party(n, rebels[0])!; q.cohesion = clamp(q.cohesion - 0.015, 0.2, 0.95); }
  } else {
    b.stage = 'rejected'; const g = inGov(n, b.by);
    news(w, { topic: 'parliament', w: b.special ? 0.75 : g ? 0.5 : 0.3, title: say(n, r, g ? [`Kormányzati vereség: elbukott a javaslat – ${b.title}`, `Leszavazta ${theW(house(w))}: ${b.title}`] : [`Nem kapott többséget a ${P?.short} javaslata: ${b.title}`, `Leszavazták az ellenzéki javaslatot: ${b.title}`]), body: `${TheW(house(w))} szavazása: ${line}.`, actors: b.actor ? [b.actor] : [], tone: g ? -0.4 : 0, data: extra });
    if (g && n.government) { n.government.political = clamp(n.government.political - 6, 0, 100); shiftSupport(n, b.by, -0.006); if (P) P.cohesion = clamp(P.cohesion - 0.01, 0.2, 0.95); }
    if (!g && P) { P.credibility = clamp(P.credibility + 0.006 * Math.max(0, b.support), 0.1, 0.95); shiftSupport(n, P.id, 0.004 * clamp(b.support * 2, -1, 1)); }
    if (b.special === 'budget') { n.effect.noBudget = 1; addShock(w, 'confidence', -0.05, 6); addShock(w, 'premium', 0.006, 8); if (n.government) n.government.coherence = clamp(n.government.coherence - 0.12, 0.05, 1); startThread(w, 'confidence', { delay: 10, data: { child: 1 } }); }
  }
  return res.ok;
}

function enact(w: World, b: Bill): void {
  const n = w.nation, r = rngOf(w, 'parliament'), P = party(n, b.by); b.stage = 'law'; b.next = w.day;
  if (b.special === 'budget') { n.nextBudget = b.payload!.budget as Nation['nextBudget']; if (n.nextBudget) n.nextBudget.adopted = true; n.effect.noBudget = 0; return; }
  if (b.special === 'electoral') { Object.assign(n.electoral, b.payload!.electoral as object); w.countries[n.id].inst.electoral = n.electoral; }
  if (b.special === 'constitution') { const p = b.payload?.inst as Record<string, unknown> | undefined; if (p) Object.assign(w.countries[n.id].inst, p); }
  for (const c of b.changes) {
    n.policy[c.policy] = c.to; n.effect['chg:' + c.policy] = w.day;
    // azonnali csoportreakció; a tartós hatás a késleltetett csatornákon érkezik
    const d = POLICY.get(c.policy)!, dn = norm(c.policy, c.to) - norm(c.policy, c.from);
    for (const g of n.groups) { const k = d.groups[g.id]; if (k) for (const q of n.government?.parties ?? []) g.aff[q] = clamp((g.aff[q] ?? 0) + 0.10 * k * dn * (q === n.government!.parties[0] ? 1 : 0.6), -4, 4); }
  }
  // vállalások teljesülése
  for (const p of n.parties) for (const x of p.pledges) if (x.state === 'open' && b.changes.some((c) => c.policy === x.policy)) {
    const now = n.policy[x.policy], d = POLICY.get(x.policy)!; if (Math.abs(now - x.target) <= d.step * 0.51 && inGov(n, p.id)) { x.state = 'kept'; p.credibility = clamp(p.credibility + 0.022, 0.1, 0.95); shiftSupport(n, p.id, 0.012); const t = actor(n, x.to); if (t) remember(n, t, { day: w.day, kind: 'betartott ígéret', who: p.leader, v: 0.9 }); }
  }
  if (r.bool(0.35) && b.changes.length) { const d = POLICY.get(b.changes[0].policy)!; news(w, { topic: 'parliament', w: 0.3, title: say(n, r, [`Hatályba lépett: ${b.title}`, `Mától él a változás: ${b.title}`]), body: say(n, r, [`A szakértők szerint a hatás nagyjából ${num(d.tau, 1)} év alatt bontakozik ki.`, `Az átmenet terheit ${theW(P?.short ?? 'kormány')} fokozatos bevezetéssel csökkentené.`]), actors: [], data: { bill: b.id, issue: d.issue } }); }
}

/** Alkotmányozó vagy választási törvényhez szükséges kétharmad megléte a kormányoldalon. */
export const govShare = (n: Nation): number => (n.government ? n.government.parties.reduce((a, p) => a + seatsOf(n, p), 0) / Math.max(1, n.mps.length) : 0);
export const lineNames = Object.keys(BUDGET_LINES);
export { POLICIES };
