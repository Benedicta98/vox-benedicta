/** Átszavazás: kétfordulós és rangsoroló (preferenciális) egyéni választás. */
import type { Nation, PartyId } from '../world/types.ts';
import { party } from '../game/context.ts';
import { dexp } from '../core/dmath.ts';
/** két párt közelsége a választóik összetétele és a pártok viszonya alapján */
export const affinity = (n: Nation, a: PartyId, b: PartyId): number => { let s = (party(n, a)?.relations[b] ?? 0) / 100; for (const g of n.groups) s -= g.size * Math.abs((g.aff[a] ?? 0) - (g.aff[b] ?? 0)); return s; };
/** a két legerősebb jelölt között dönt; `keep`: a kiesők szavazóinak mekkora része szavaz tovább */
export function runoff(n: Nation, votes: Record<PartyId, number>, valid: number, keep: number): { a: PartyId; b: PartyId | null; margin: number } {
  const s = Object.entries(votes).sort((x, y) => y[1] - x[1]); if (s.length < 2) return { a: s[0][0], b: null, margin: 1 };
  if (s[0][1] > valid / 2) return { a: s[0][0], b: s[1][0], margin: (s[0][1] - s[1][1]) / valid };
  const [a, b] = [s[0][0], s[1][0]]; let va = s[0][1], vb = s[1][1];
  for (const [q, v] of s.slice(2)) { const k = 1 / (1 + dexp((affinity(n, q, b) - affinity(n, q, a)) * 3)); va += v * keep * k; vb += v * keep * (1 - k); }
  return { a, b, margin: (va - vb) / valid };
}
