/** A közpolitikák és a költségvetési sorok lefordítása a gazdasági és társadalmi modell csatornáira. */
import type { Country, Nation } from '../world/types.ts';
import type { Fiscal } from '../economy/model.ts';
import { BUDGET_LINES, POLICIES, POLICY, type Channel, type PolicyDef } from './policies.ts';
import { approach, clamp, dlog } from '../core/dmath.ts';

export const norm = (id: string, v: number): number => { const p = POLICY.get(id)!; return (v - p.base) / (p.max - p.min); };

/** Költségvetési sor → csatorna, ln(sor / alapszint) szorzója. */
const LINE_FX: Record<string, Partial<Record<Channel, number>>> = {
  pensions: { pension: 1.6 }, health: { health: 0.42 }, education: { human: 0.30 }, science: { tech: 0.20, tfp: 0.0025 }, family: { family: 0.9, birth: 0.03 }, welfare: { gini: -0.03 },
  safety: { safety: 0.45 }, defence: { safety: 0.05 }, transport: { infra: 0.28, invest: 0.018 }, economy: { nairu: -0.006, invest: 0.004 }, energy: { energyCost: -0.06 }, environment: { clean: 0.08 },
  housing: { housing: 0.12 }, agriculture: { rural: 0.28 }, culture: { human: 0.03 }, admin: { rural: 0.12, trust: 0.02 },
};

/** Az állam méretaránya: az eszközök ára magyar GDP-arányos egységben adott, kisebb bevételű államban a program is arányosan kisebb. */
export const fiscalScale = (n: Nation): number => (n.id === 'HUN' ? 1 : clamp((n.effect.rev0 ?? 42) / 42, 0.3, 1.25));
/** egy szabályozási változás éves egyenleghatása a GDP százalékában */
export const balance = (n: Nation, d: PolicyDef, from: number, to: number): number => ((d.bal * (to - from)) / d.step) * fiscalScale(n);
export function policyCost(n: Nation, line: string): number {
  let s = 0;
  for (const p of POLICIES) if (p.budget === line) s -= (p.bal * (n.policy[p.id] - p.base)) / p.step;
  return s * fiscalScale(n);
}
export function policyRevenue(policy: Record<string, number>): number {
  let s = 0;
  for (const p of POLICIES) if (p.budget === 'rev') { const x = (policy[p.id] - p.base) / (p.max - p.min); s += (p.bal * (policy[p.id] - p.base)) / p.step * (x > 0 ? 1 - 0.38 * x : 1); }
  return s;
}
/** Havi frissítés: a késleltetett politikahatások a kormányzati kapacitással arányos ütemben érvényesülnek. */
export function stepPolicies(n: Nation, dt: number): void {
  for (const p of POLICIES) {
    const k = 'p:' + p.id;
    n.effect[k] = approach(n.effect[k] ?? 0, norm(p.id, n.policy[p.id]), p.tau / clamp(0.55 + 0.9 * n.capacity, 0.5, 1.5), dt);
  }
  for (const l of Object.keys(BUDGET_LINES)) {
    const k = 'b:' + l, base = n.effect['base:' + l] ?? BUDGET_LINES[l].base;
    n.effect[k] = approach(n.effect[k] ?? 0, clamp(dlog(Math.max(0.05, n.budget.spend[l]) / base), -1.2, 0.8), 1.3, dt);
  }
}
export function channel(n: Nation, c: Channel): number {
  let s = 0;
  for (const p of POLICIES) { const e = p.fx[c]; if (e) s += e * (n.effect['p:' + p.id] ?? 0); }
  for (const l in LINE_FX) { const e = LINE_FX[l][c]; if (e) s += e * (n.effect['b:' + l] ?? 0); }
  return s;
}

/** ezek a közpolitikák a bizalomra a mutatókon (bíróságok, sajtó, korrupció) keresztül hatnak, ha a bizalom a közös szabályt követi: közvetlenül számítva kétszer hatnának */
const BY_INDEX = ['courts', 'media', 'anticorr'];
/** a közpolitikák és a költségvetési sorok közvetlen hatása a bizalomra a fenti három nélkül */
export const trustRest = (n: Nation): number => BY_INDEX.reduce((s, id) => s - (POLICY.get(id)!.fx.trust ?? 0) * (n.effect['p:' + id] ?? 0), channel(n, 'trust'));
/** `shared`: a bizalom szintjét a közös szabály adja (economy/trust.ts: stepTrust, a hívó futtatja), itt csak a többi közpolitika hatásának VÁLTOZÁSA adódik hozzá (s3-design.md 5.2, D2) */
export function nationFiscal(c: Country, n: Nation, shared = false): Fiscal & { energyShift: number } {
  const dt = 1 / 12;
  let primary = 0;
  for (const l of Object.keys(BUDGET_LINES)) primary += n.budget.spend[l] + policyCost(n, l);
  // közvetlenül az árszintre és a bérekre ható csatornák változási üteme
  const pr = channel(n, 'prices'), wg = channel(n, 'wage');
  const vatPush = clamp((pr - (n.effect.prevPrices ?? pr)) / dt, -0.12, 0.12), minWagePush = clamp((wg - (n.effect.prevWage ?? wg)) / dt, -0.1, 0.1);
  n.effect.prevPrices = pr; n.effect.prevWage = wg;
  const e = c.eco, dy = clamp(dlog(c.demo.o / (n.effect.old0 || c.demo.o)), -0.5, 0.7);
  // az idősödés automatikusan növeli a nyugdíj- és egészségügyi kiadást
  const ageing = 0.55 * n.budget.spend.pensions * dy + 0.25 * n.budget.spend.health * dy;
  const eu = 0.35 * channel(n, 'eu') * 2 + 0.6 * clamp((n.effect.euRel ?? 0) / 100, -1, 1);
  n.effect.euFunds = approach(n.effect.euFunds ?? 0, clamp(eu, -1.4, 1.6), 0.8, dt);
  const rev = n.effect.rev0 + policyRevenue(n.policy) * fiscalScale(n) + n.effect.euFunds * 0.8;
  e.human = clamp(approach(e.human, n.effect.human0 + channel(n, 'human'), 2, dt), 0.05, 0.97);
  e.health = clamp(approach(e.health, n.effect.health0 + channel(n, 'health') - 0.10 * Math.max(0, dy), 1.5, dt), 0.05, 0.97);
  e.infra = clamp(approach(e.infra, n.effect.infra0 + channel(n, 'infra'), 1.5, dt), 0.05, 0.97);
  e.tech = clamp(approach(e.tech, n.effect.tech0 + channel(n, 'tech') + n.effect.worldTech * 0.5, 2, dt), 0.03, 0.97);
  if (shared) { const now = trustRest(n); e.trust = clamp(e.trust + now - (n.effect.trRest ?? now), 0.05, 0.95); n.effect.trRest = now; }
  else e.trust = clamp(approach(e.trust, n.effect.trust0 + channel(n, 'trust'), 3, dt), 0.05, 0.97);
  e.housing = clamp(approach(e.housing, 0.42 + channel(n, 'housing') - 1.2 * Math.max(0, e.rate - e.infl - 0.02) - 0.15 * clamp(c.demo.migr * 60, -0.3, 0.6), 1.5, dt), 0.03, 0.97);
  e.energy.clean = clamp(approach(e.energy.clean, n.effect.clean0 + channel(n, 'clean'), 1.5, dt), 0.02, 1);
  e.gini = clamp(approach(e.gini, n.effect.gini0 + channel(n, 'gini'), 2, dt), 0.2, 0.65);
  return {
    rev: rev / 100, primary: (primary + ageing) / 100, pubInvest: 0.038 + channel(n, 'invest'), vatPush, minWagePush, nairuShift: channel(n, 'nairu'),
    tfpShift: channel(n, 'tfp') - 0.0016 * channel(n, 'growthDrag'), labourShift: channel(n, 'labour') * 0.6, energyShift: channel(n, 'energyCost'),
  };
}
