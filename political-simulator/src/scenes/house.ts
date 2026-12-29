/** Benépesített ülésterem: képviselők a frakciójuk helyén, eredményjelző, világosabb közvetítési fény. */
import type { Renderer } from '../render/pipeline.ts';
import type { Nation } from '../world/types.ts';
import { Crowd, lookRegion } from '../characters/human.ts';
import { ROW } from '../world/data.ts';
import { type Chamber, parliament } from './parliament.ts';
import { hex } from './kit.ts';
import { mmul, rotY } from '../render/math.ts';
import { draw, wall } from '../tv/gfx.ts';
import type { Gfx } from '../tv/rundown.ts';
import { hashString } from '../core/rng.ts';

export interface House { scene: Chamber; crowd: Crowd; board(g: Gfx, t: number): void; /** szavazatok szerinti kiemelés: i/n/t képviselőnként */ react(f: ((i: number) => number) | null): void }
export function house(r: Renderer, n: Nation): House {
  // a nagyon nagy létszámú házakból a teremben arányos minta ül (legfeljebb 660 fő)
  const all = n.mps.length, N = Math.max(20, Math.min(660, all)), f0 = all > N ? all / N : 1, mpAt = (k: number): number => Math.min(all - 1, Math.floor(k * f0)), s = parliament(r, N, n.id), row = ROW.get(n.id), col = new Map(n.parties.map((p) => [p.id, p.color])), S = s.layout.seats;
  const crowd = new Crowd(r, S.map((q, i) => { const m = n.mps[mpAt(q.k)], h = hashString((m?.name ?? '') + i); return { m: mmul(s.seatMats[i], rotY(Math.PI)), sex: (h % 100 < 30 ? 1 : 0) as 0 | 1, seed: h % 9973, accent: col.get(m?.party ?? '') ?? '#777777' }; }), lookRegion(row?.cont ?? 'Europe', row?.sub ?? ''));
  s.meshes.push(...crowd.meshes); s.exposure = 1.6; s.shadowStep = 6; s.amb = [0.05, 0.047, 0.042]; const R = s.R; s.lights[1].power = 190; s.lights.push({ type: 'spot', pos: [0, 9.5, -5], to: [0, 0, R * 0.55], color: hex('#ffeeda'), power: 300, outer: 58, inner: 32, range: 40 }, { type: 'spot', pos: [2.6, 5.6, 4.5], to: [0, 1.3, -2.6], color: hex('#fff3e4'), power: 46, outer: 24, inner: 12, range: 22 }, { type: 'spot', pos: [0, 6.8, -0.5], to: [0, 1.4, -5.6], color: hex('#fff0de'), power: 48, outer: 26, inner: 12, range: 18 });
  return { scene: s, crowd, board(g, t) { const b = s.boards, W = b.c.width, H = b.c.height; wall(b.x, W, H, null, t, -1); draw(b.x, W * 0.07, H * 0.1, W * 0.86, H * 0.78, g, t); b.push(); }, react(f) { S.forEach((q, i) => { crowd.clip[i] = f ? f(mpAt(q.k)) : (hashString('c' + i) % 9 === 0 ? 1 : 0); }); } };
}
