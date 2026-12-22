import type { Bridge, Work } from '../types';
import { PERSPECTIVES } from '../types';
import { DIRECTION } from './Rosette';

export interface Spot { id: number; x: number; y: number }
export const REACH = 330;

/** Where a work stands: towards the views it was explored from, the farther out the more of it is known. */
export function layout(works: Pick<Work, 'id' | 'lights'>[], bridges: Bridge[] = [], narrow = false): Spot[] {
  const spots = works.map((w, i) => {
    let x = 0, y = 0, sum = 0;
    PERSPECTIVES.forEach((p, k) => { const l = w.lights[k] ?? 0; x += DIRECTION[p][0] * l; y += DIRECTION[p][1] * l; sum += l; });
    const lean = Math.hypot(x, y), own = i * 2.39996;
    // Evenly known works have no direction of their own; they get one, so that they do not pile up.
    const a = lean > 0.08 ? Math.atan2(y, x) + Math.sin(w.id * 12.9898) * 0.18 : own, r = 26 + (sum / 4) * REACH;
    return { id: w.id, x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
  const at = new Map(spots.map(s => [s.id, s])), GAP = 134, FLAT = narrow ? 0.58 : 0.7; // names stand below the flowers, so neighbours need more room sideways
  for (let round = 0; round < 160; round++) {
    let moved = false;
    for (const b of bridges) { // shared ideas draw works gently together
      const p = at.get(b.a), q = at.get(b.b);
      if (!p || !q || round > 60) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      if (d > GAP * 1.6) { const f = 0.004 * (d - GAP * 1.6) / d; p.x += (q.x - p.x) * f; p.y += (q.y - p.y) * f; q.x -= (q.x - p.x) * f; q.y -= (q.y - p.y) * f; }
    }
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
      const p = spots[i], q = spots[j];
      let dx = (q.x - p.x) * FLAT, dy = q.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d >= GAP) continue;
      if (d < 0.01) { dx = Math.cos(i * 2.4 + j); dy = Math.sin(i * 2.4 + j); } else { dx /= d; dy /= d; }
      const f = (GAP - d) / 2 + 0.2;
      p.x -= dx * f / FLAT; p.y -= dy * f; q.x += dx * f / FLAT; q.y += dy * f; moved = true;
    }
    if (!moved && round > 60) break;
  }
  return spots;
}
/** The view that holds every flower. */
export function frame(spots: Spot[], aspect: number): { x: number; y: number; w: number } {
  const pad = 105, xs = spots.map(s => s.x), ys = spots.map(s => s.y);
  const x0 = Math.min(-215, ...xs) - pad, x1 = Math.max(215, ...xs) + pad, y0 = Math.min(-190, ...ys) - pad, y1 = Math.max(190, ...ys) + pad;
  const w = Math.max(x1 - x0, (y1 - y0) * aspect);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w };
}
