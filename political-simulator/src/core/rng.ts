/** Megismételhető véletlenszám-források. Az állapot a mentés része; minden alrendszer saját folyamot kap. */
import { dlog } from './dmath.ts';

export type RngState = [number, number, number, number];

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function seedState(seed: string): RngState {
  const st: RngState = [hashString(seed + ':a'), hashString(seed + ':b'), hashString(seed + ':c'), 1];
  for (let i = 0; i < 12; i++) next(st);
  return st;
}

/** sfc32 */
export function next(s: RngState): number {
  const t = (((s[0] + s[1]) | 0) + s[3]) | 0;
  s[3] = (s[3] + 1) | 0;
  s[0] = s[1] ^ (s[1] >>> 9);
  s[1] = (s[2] + (s[2] << 3)) | 0;
  s[2] = (s[2] << 21) | (s[2] >>> 11);
  s[2] = (s[2] + t) | 0;
  return (t >>> 0) / 4294967296;
}

export class Rng {
  readonly s: RngState;
  constructor(state: RngState | string) { this.s = typeof state === 'string' ? seedState(state) : state; }
  f(): number { return next(this.s); }
  range(a: number, b: number): number { return a + (b - a) * next(this.s); }
  int(a: number, b: number): number { return a + Math.floor(next(this.s) * (b - a + 1)); }
  bool(p = 0.5): boolean { return next(this.s) < p; }
  /** normális eloszlás (Marsaglia-féle poláris módszer) */
  n(mean = 0, sd = 1): number {
    for (;;) {
      const u = 2 * next(this.s) - 1, v = 2 * next(this.s) - 1, q = u * u + v * v;
      if (q > 0 && q < 1) return mean + sd * u * Math.sqrt((-2 * dlog(q)) / q);
    }
  }
  pick<T>(a: readonly T[]): T { return a[Math.floor(next(this.s) * a.length)]; }
  weighted<T>(a: readonly T[], w: (x: T, i: number) => number): T | undefined {
    let t = 0;
    const ws = a.map((x, i) => { const v = Math.max(0, w(x, i)); t += v; return v; });
    if (t <= 0) return undefined;
    let r = next(this.s) * t;
    for (let i = 0; i < a.length; i++) { r -= ws[i]; if (r < 0) return a[i]; }
    return a[a.length - 1];
  }
  shuffle<T>(a: T[]): T[] {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next(this.s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}
