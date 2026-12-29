/**
 * Szereplői döntések: hasznosság = személyiségillesztés + tanult tapasztalat + helyzetértékelés + zaj.
 * Tanulás: a döntés után 8 héttel a szereplő a saját elfogadottságának változásából vonja le a tanulságot.
 */
import type { Actor, Effect, Option, Situation, Trait, World } from '../world/types.ts';
import { rngOf } from '../game/context.ts';
import { clamp } from '../core/dmath.ts';
import { leanKey } from '../events/threads.ts';

export function optionScore(w: World, a: Actor, o: Option): number {
  let s = 0;
  for (const [k, v] of Object.entries(o.lean)) s += (a.traits[k as Trait] - 0.5) * 2 * (v as number);
  const l = a.learn['opt:' + leanKey(o)]; if (l) s += clamp(l.v, -1, 1) * Math.min(1, l.n / 3) * 0.9;
  const n = w.nation, e = w.countries[w.focus].eco;
  for (const f of o.fx as Effect[]) {
    if (f.t === 'cost') s -= (f.v as number) * (0.35 + 7 * Math.max(0, e.deficit - 0.03));
    if (f.t === 'support' && a.party) s += (f.p === a.party ? 3 : -1.4) * (f.v as number);
    if (f.t === 'approval' && f.a === a.id) s += 0.06 * (f.v as number);
    if (f.t === 'rel' && f.a === a.id) s += 0.006 * (f.v as number) * (1 - a.traits.temper);
    if (f.t === 'resign') s -= f.a === a.id ? 1.5 * a.traits.ambition : 0.2;
    if (f.t === 'party' && f.p === a.party && f.k !== 'funds') s += 2 * (f.v as number);
    if (f.t === 'shock' && ['confidence', 'demand', 'tfp', 'trust', 'health', 'human'].includes(f.key as string)) s += 2.5 * (f.v as number) * (0.4 + a.traits.integrity);
  }
  void n; return s;
}
export function decide(w: World, a: Actor | undefined, s: Situation): Option {
  const r = rngOf(w, 'decide'); if (!a) return r.pick(s.options);
  let best = s.options[0], b = -Infinity;
  for (const o of s.options) { const v = optionScore(w, a, o) + r.n(0, 0.28 + 0.2 * a.traits.temper); if (v > b) { b = v; best = o; } }
  return best;
}
export function learn(w: World, d: { actor: string; key: string; base: number }): void {
  const a = w.nation.actors[d.actor]; if (!a) return;
  const l = (a.learn[d.key] ??= { n: 0, v: 0 }), y = clamp((a.approval - d.base) / 8, -1, 1);
  l.n = Math.min(12, l.n + 1); l.v += (y - l.v) / (l.n < 6 ? l.n : 6); // mozgó ablak: a környezet változását is követi
}
