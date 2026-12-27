/** A kockázati felár szorzója a tartalékvalutát kibocsátó országoknál (becslés). */
const RESERVE: Record<string, number> = { USA: 0.3, JPN: 0.25, CHE: 0.4, GBR: 0.55, DEU: 0.5, CAN: 0.6, AUS: 0.6 };
/**
 * Havi léptetésű makromodell. Ugyanazok az egyenletek futnak minden országban; a politika a
 * `Fiscal` bemeneten és az `eco` szerkezeti változóin (emberi tőke, infrastruktúra, bizalom…) hat.
 *
 *   potenciális növekedés  g* = munkaerő + felzárkózó TFP + közberuházás + szerkezeti tényezők
 *   kibocsátási rés        x' = −λx − σ(r − r*) + μ·fiskális impulzus + külső kereslet + sokk
 *   Phillips-görbe         π → πᵉ + κx + energia + árfolyam + adó
 *   Taylor-szabály         i → r* + π + ½(π − cél) + ½x + prémium
 *   Okun-összefüggés       u → u* − βx
 *   adósságazonosság       ΔD = hiány  (tesztelve: tests/economy.test.ts)
 * Az együtthatók magyarázata: docs/ARCHITEKTURA.md
 */
import type { Country, Demography, ShockKey } from '../world/types.ts';
import { approach, clamp, dexp, dlog, dtanh } from '../core/dmath.ts';

export interface Fiscal {
  /** bevétel és elsődleges kiadás a GDP arányában */
  rev: number; primary: number; pubInvest: number;
  /** adóból eredő árszint-ugrás éves üteme, munkapiaci és bérhatások */
  vatPush: number; minWagePush: number; nairuShift: number; tfpShift: number; labourShift: number; energyShift?: number;
}
export interface Environment { worldGap: number; energy: number; emu?: { rate: number }; frontier: number; techWave: number; instability: number }

export const shockSum = (c: Country, k: ShockKey): number => { let s = 0; for (const x of c.shocks) if (x.key === k) s += x.v; return s; };

export function decayShocks(c: Country, months: number): void {
  for (const s of c.shocks) s.v *= dexp((-0.6931 * months) / Math.max(0.5, s.hl));
  c.shocks = c.shocks.filter((s) => Math.abs(s.v) > 0.0004);
}

export function stepEconomy(c: Country, f: Fiscal, env: Environment, noise: { d: number; s: number; fx: number }): void {
  const e = c.eco, d = c.demo, dt = 1 / 12;
  const S = (k: ShockKey) => shockSum(c, k);
  const pc = e.real / d.pop;

  // --- kínálati oldal ---
  const gap0 = e.real / e.pot - 1;
  const catchup = 0.044 * clamp(dlog(env.frontier / Math.max(pc, 0.0002)), 0, 2.6) * clamp((e.trust - 0.12) * 1.25, 0.04, 0.8);
  const gL = 0.62 * wGrowth(d) + f.labourShift;
  const gA = 0.0078 + catchup * 0.62 + 0.012 * (e.human - 0.5) + 0.010 * (e.tech - 0.5) + 0.006 * (e.infra - 0.5) + 0.004 * (e.health - 0.5) + env.techWave + f.tfpShift + S('tfp');
  const gK = 0.055 * clamp(f.pubInvest - 0.038, -0.03, 0.05) + 0.010 * (e.confidence - 0.5) - 0.030 * Math.max(0, e.rate - e.infl - 0.035) - 0.004 * clamp(e.energy.cost - 1, -0.5, 2);
  const gPot = clamp(gL + gA + gK + S('supply') * 0.55, -0.09, 0.10);
  e.pot *= 1 + gPot * dt;

  // --- keresleti oldal ---
  const balance = f.primary - f.rev, impulse = balance - (c.lever.sb ?? balance);
  c.lever.sb = balance;
  const realRate = e.rate - e.inflExp;
  const open = clamp((e.expo + e.impo) / 2, 0.08, 1.1);
  let gap = gap0;
  const dgap = -0.85 * gap - 0.32 * (realRate - e.neutral) + 0.42 * open * clamp(env.worldGap, -0.08, 0.08) + 0.030 * (e.confidence - 0.5)
    - 0.022 * clamp(env.energy * e.energy.importDep, -1, 2) + S('demand') + 0.6 * S('trade') - 0.35 * S('premium');
  gap += dgap * dt + 0.55 * clamp(impulse, -0.05, 0.05) + noise.d;
  gap = clamp(gap, -0.16, 0.10);
  const prev = e.real;
  e.real = e.pot * (1 + gap);
  const g = (e.real / prev - 1) * 12;
  e.growth = approach(e.growth, clamp(g, -0.30, 0.25), 0.5, dt);

  // --- árak, kamat ---
  const fxPass = 0.10 * open * clamp(-noise.fx * 12 + S('premium') * 2, -0.25, 0.5);
  e.inflExp = approach(e.inflExp, e.cred * e.target + (1 - e.cred) * e.infl, 1.4, dt);
  const piNow = e.inflExp + 0.30 * gap + 0.055 * clamp(env.energy, -0.5, 1.6) * (0.4 + e.energy.importDep) + fxPass + f.vatPush + f.minWagePush + S('infl') + noise.s;
  e.infl = clamp(approach(e.infl, piNow, 0.55, dt), -0.03, 3.0);
  const miss = Math.abs(e.infl - e.target);
  e.cred = clamp(approach(e.cred, clamp(1.02 - 5.5 * Math.max(0, miss - 0.012), 0.12, 0.96), 4.5, dt), 0.1, 0.97);
  const tol = (c.lever.tol ??= Math.max(0.62, e.debt * 0.97)); // a piac által megszokott adósságszint
  const deep = RESERVE[c.id] ?? 1; // tartalékvaluta és mély állampapírpiac: a befektetők ugyanazt a pályát kisebb felárral finanszírozzák
  e.premium = clamp(deep * (0.045 * Math.max(0, e.debt - tol) * (env.emu ? 0.35 : 1) + 0.16 * Math.max(0, e.deficit - 0.035) + 0.022 * env.instability + 0.030 * Math.max(0, 0.5 - e.cred)) + S('premium') * Math.sqrt(deep), 0, 0.16);
  const taylor = env.emu ? env.emu.rate : e.neutral + e.infl + 0.5 * (e.infl - e.target) + 0.45 * gap + 0.35 * e.premium;
  e.rate = clamp(approach(e.rate, taylor, env.emu ? 0.15 : 0.45, dt), -0.005, 1.2);

  // --- munkaerőpiac, bérek ---
  const uStar = clamp(e.nairu + f.nairuShift, 0.015, 0.45);
  e.unemp = clamp(approach(e.unemp, uStar - 0.46 * gap + S('unemp'), 0.55, dt), 0.008, 0.55);
  const n0 = (c.lever.nairu0 ??= e.nairu); c.lever.nairu0 += dt * 0.012 * (0.052 - n0); // hiszterézis és lassú szerkezeti közeledés
  e.nairu = clamp(e.nairu + dt * (0.05 * (e.unemp - e.nairu) + 0.12 * (n0 - e.nairu)), 0.02, 0.42);
  const prod = gPot - gL;
  const realWage = 0.85 * prod + 0.32 * (uStar - e.unemp) + 0.35 * f.minWagePush - 0.30 * Math.max(0, e.infl - e.inflExp) + 0.25 * gap;
  e.wage *= 1 + clamp(realWage, -0.12, 0.10) * dt;
  e.living *= 1 + (0.35 * Math.max(-0.05, e.infl - e.target) + 0.018 * clamp(e.energy.cost - 1, -0.6, 2) + 0.03 * (0.5 - e.housing) - 0.02 * (e.living / 100 - 1)) * dt;

  // --- államháztartás: pontos azonosság nominális GDP-n ---
  const nomG = (1 + (e.real / prev - 1)) * (1 + e.infl * dt);
  const auto = 0.42 * gap; // automatikus stabilizátorok
  e.rev = f.rev + 0.10 * auto; 
  const primary = f.primary - 0.55 * auto + S('deficit');
  e.costOfDebt = approach(e.costOfDebt, e.rate + e.premium, 5.5, dt);
  e.interest = clamp(e.costOfDebt, 0, 0.6) * e.debt;
  e.spend = primary + e.interest;
  e.deficit = e.spend - e.rev;
  e.debt = Math.max(0, (e.debt + e.deficit * dt) / nomG);
  e.prices *= 1 + e.infl * dt;

  // --- árfolyam (felértékelődés pozitív), külkereskedelem ---
  const rer = clamp(noise.fx - 0.015 * dt * (e.premium * 10), -0.2, 0.2);
  e.fx *= dexp(rer - (e.infl - 0.021) * dt);
  e.fx = Math.max(e.fx, 1e-9);
  e.gdp *= (e.real / prev) * (1 + 0.021 * dt) * dexp(rer * 0.8);
  e.ca = approach(e.ca, clamp(-0.55 * gap - 0.35 * (e.deficit - 0.03) - 0.03 * clamp(env.energy, -1, 2) * e.energy.importDep + (e.expo - e.impo) * 0.25, -0.25, 0.25), 1.2, dt);

  // --- energia, környezet ---
  e.energy.cost = approach(e.energy.cost, clamp(1 + env.energy * (0.35 + 0.65 * e.energy.importDep) * (1 - 0.55 * e.energy.clean) + S('energy') + (f.energyShift ?? 0), 0.4, 3.5), 0.4, dt);
  e.energy.intensity *= 1 - (0.012 + 0.010 * e.tech) * dt;
  e.co2 = e.real * e.energy.intensity * (1 - 0.85 * e.energy.clean);

  // --- hangulat ---
  const mood = 0.5 + 2.1 * (e.growth - 0.015) - 1.3 * Math.max(0, e.infl - e.target - 0.01) - 0.8 * (e.unemp - e.nairu) - 0.35 * env.instability + 0.25 * (e.trust - 0.5) + S('confidence');
  e.confidence = clamp(approach(e.confidence, clamp(mood, 0.02, 0.98), 0.5, dt), 0.02, 0.98);
  e.trust = clamp(e.trust + S('trust') * dt, 0.05, 0.98);
  decayShocks(c, 1);
}

const wGrowth = (d: Demography): number => ((d.y / 15) * d.pop - (d.w * d.pop) * agingRate(d) + 0.72 * d.migr * d.pop) / Math.max(1e-9, d.w * d.pop) - workDeath(d);
/** a 65. életévüket betöltők aránya a munkaképes korúakon belül, az öregség mértékéhez igazítva */
export const agingRate = (d: Demography): number => clamp(0.0095 + 0.055 * d.o, 0.010, 0.0245);
const workDeath = (d: Demography): number => clamp(0.0105 - 0.00009 * (d.life - 50) * 2.4, 0.0015, 0.011);

/** Népesedés: három korcsoport közötti áramlások. Számviteli azonosság: Δnépesség = születés − halálozás + vándorlás. */
export function stepDemography(d: Demography, dt: number, drift: { tfr: number; life: number; migr: number }): { births: number; deaths: number; migr: number } {
  const Y = d.y * d.pop, W = d.w * d.pop, O = d.o * d.pop;
  // a születésszám a termékenységből és a munkaképes korú népességből
  const births = d.birth * d.pop * dt;
  const dW = workDeath(d) * W * dt, dY = 0.12 * workDeath(d) * Y * dt * clamp((85 - d.life) / 10, 0.3, 4);
  const targetDeaths = d.death * d.pop * dt;
  const dO = Math.max(0.018 * O * dt, targetDeaths - dW - dY);
  const mig = d.migr * d.pop * dt;
  const y2w = (Y / 15) * dt, w2o = agingRate(d) * W * dt;
  const nY = Math.max(1e-9, Y + births - dY - y2w + 0.2 * mig), nW = Math.max(1e-9, W + y2w - w2o - dW + 0.75 * mig), nO = Math.max(1e-9, O + w2o - dO + 0.05 * mig);
  const pop = nY + nW + nO;
  const fertileShift = (nW / pop) / Math.max(1e-9, d.w);
  d.birth = clamp(d.birth * fertileShift * (1 + drift.tfr * dt), 0.004, 0.05);
  d.tfr = clamp(d.tfr * (1 + drift.tfr * dt), 0.7, 7);
  const oldMort = clamp(0.040 - 0.0011 * (d.life - 80) * 1.1, 0.026, 0.095);
  d.death = approach(d.death, (oldMort * nO + workDeath(d) * nW + 0.0006 * nY) / pop, 6, dt);
  d.life = clamp(d.life + drift.life * dt, 40, 92);
  d.migr = clamp(approach(d.migr, drift.migr, 4, dt), -0.03, 0.04);
  d.pop = pop; d.y = nY / pop; d.w = nW / pop; d.o = nO / pop;
  return { births, deaths: dO + dW + dY, migr: mig };
}

/** Egyszerűsített költségvetési reakció a nem fókuszált országokban: a kormány az adóssághoz és a ciklushoz igazodik. */
export function autoFiscal(c: Country): Fiscal {
  const e = c.eco, l = c.lever, dt = 1 / 12;
  l.rev ??= e.rev; l.prim ??= e.spend - e.interest; l.rev0 ??= e.rev;
  const need = 0.050 * dtanh(2.2 * (e.debt - Math.max(0.70, (l.tol ?? 0.7) * 0.97))) + 0.45 * Math.max(0, e.deficit - 0.045);
  const target = l.rev - need + c.policyStance.fiscal * 0.010 + 0.006 + 0.012 * clamp((0.35 - e.debt) * 2, 0, 1);
  l.prim += (clamp(target, 0.05, 0.62) - l.prim) * dt * 0.55;
  l.rev = clamp(l.rev + (0.28 * Math.max(0, need) - 0.14 * (l.rev - l.rev0)) * dt, 0.03, 0.62);
  return { rev: l.rev, primary: l.prim, pubInvest: 0.036 + 0.006 * c.policyStance.reform, vatPush: 0, minWagePush: 0, nairuShift: 0, tfpShift: 0.0015 * c.policyStance.reform, labourShift: 0 };
}
