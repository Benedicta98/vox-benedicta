// The inside of the organ, as a tuner sees it from the walkboard behind the front pipes:
// the wind chest with its bung boards, rank after rank standing in rack boards, a reed
// stop, wooden stopped pipes, the big pedal pipes against the back, frame and ladder.
import { Matrix4 } from 'three';
import { Geo, rng } from './util.js';
import { PLAN } from './plan.js';
import { PipeSet, MOUTH } from './pipes.js';

export const INSIDE = {
  walkA: [-0.74, -0.2], // the passage board behind the front pipes (z range)
  chest: [-2.16, -0.8],
  chestTop: 3.02,
  walkB: [-2.62, -2.22],
};

/**
 * The stops standing on the chest, front to back: short ranks in front and tall ones
 * behind, so that from the walkboard one looks over the little pipes into the depth.
 * L0 and D0 are the length and diameter of the biggest pipe; the chest is divided in a
 * C side and a C sharp side with the basses in the middle, which is why every rank falls
 * away from the centre to both ends.
 */
const RANKS = [
  // tone: how bright the metal of the stop is. Tin-rich ranks stay bright, lead-rich ones
  // go dark and matt with age; a chest always shows both side by side.
  { name: 'Mixtur', z: -0.87, L0: 0.36, D0: 0.03, n: 30, rows: 3, tier: 0, lay: 'A', tone: 1.0 },
  { name: 'Superoctave 2', z: -1.03, L0: 0.6, D0: 0.05, n: 27, tier: 0, lay: 'V', tone: 0.9 },
  { name: 'Quinte 2 2/3', z: -1.17, L0: 0.8, D0: 0.06, n: 27, tier: 1, lay: 'A', tone: 0.62 },
  { name: 'Octave 4', z: -1.33, L0: 1.2, D0: 0.082, n: 27, tier: 0, lay: 'V', tone: 0.95 },
  { name: 'Rohrflöte 8', z: -1.52, L0: 1.12, D0: 0.105, n: 25, top: 'chimney', tier: 0, lay: 'A', tone: 0.58 },
  { name: 'Gamba 8', z: -1.7, L0: 2.25, D0: 0.088, n: 27, tier: 0, lay: 'V', tone: 1.0 },
  { name: 'Trompete 8', z: -1.89, L0: 2.2, D0: 0.125, n: 26, reed: true, tier: 0, lay: 'A', tone: 0.7 },
  { name: 'Gedackt 8', z: -2.07, L0: 1.15, D0: 0.092, n: 22, wood: true, tier: 0, lay: 'V', tone: 1.0 },
];

/** A generator: it yields after every rank (index.js). */
export function* buildInterior(detail) {
  const g = new Geo();
  g.vary = 0.18;
  const dark = new Geo(); // ironwork: bung-board buttons, ladder hooks
  const set = new PipeSet(1234);
  set.label = 'ranks';
  const rand = rng(99);
  const H = PLAN.halfW - 0.06;
  const level = detail === 'low' ? 0 : detail === 'medium' ? 1 : 2;

  // ---- walkboards: planks with gaps, slightly uneven, as boards that are walked on are
  for (const [z0, z1] of [INSIDE.walkA, INSIDE.walkB]) {
    const n = 3,
      w = (z1 - z0) / n;
    for (let i = 0; i < n; i++) {
      g.box(0, PLAN.toeY - 0.02 + (rand() - 0.5) * 0.004, z0 + w * (i + 0.5), 2 * H, 0.036, w - 0.008, {
        grain: 0,
        bevel: 0.004,
        c: 0.85 + 0.15 * rand(),
      });
    }
    g.box(0, PLAN.toeY - 0.1, (z0 + z1) / 2, 2 * H, 0.12, 0.07, { grain: 0, c: 0.5 });
  }

  // ---- wind chest
  const [cz0, cz1] = INSIDE.chest;
  const cw = 2.62;
  g.box(0, 2.78, (cz0 + cz1) / 2, 2 * cw, 0.44, cz1 - cz0, { grain: 0, bevel: 0.006, c: 0.9 });
  // bung boards along the front of the chest, each held by two iron buttons
  const nb = 8,
    bw = (2 * cw - 0.1) / nb;
  for (let i = 0; i < nb; i++) {
    const x = -cw + 0.05 + bw * (i + 0.5);
    g.box(x, 2.77, cz1 + 0.012, bw - 0.03, 0.3, 0.03, { grain: 0, bevel: 0.006 });
    for (const s of [-1, 1]) {
      dark.box(x + s * bw * 0.3, 2.935, cz1 + 0.034, 0.018, 0.06, 0.008, { bevel: 0.002 });
    }
    // leather pull in the middle of the board
    dark.box(x, 2.77, cz1 + 0.032, 0.08, 0.016, 0.01, { bevel: 0.003 });
  }
  // legs of the chest and the long beam it rests on
  for (const x of [-cw + 0.1, -0.9, 0.9, cw - 0.1]) for (const z of [cz0 + 0.1, cz1 - 0.1]) g.box(x, 2.3, z, 0.1, 0.5, 0.1, { grain: 1, c: 0.6 });

  // ---- ranks
  const yToe = INSIDE.chestTop;
  for (const r of RANKS) {
    if (r.tier > level) continue;
    yield;
    const rows = Math.min(r.rows || 1, level === 0 ? 1 : 3);
    // toe board of the rank, and its rack board on little turned pillars
    const depth = r.wood ? 0.14 : rows > 1 ? 0.15 : Math.max(0.1, r.D0 + 0.035);
    g.box(0, yToe - 0.012, r.z, 2 * cw - 0.04, 0.024, depth, { grain: 0, bevel: 0.003, c: 0.95 });
    if (!r.wood) {
      const rackY = yToe + (r.reed ? 0.16 : Math.min(0.13, 0.05 + r.D0 * 0.8));
      g.box(0, rackY, r.z, 2 * cw - 0.1, 0.008, depth - 0.03, { grain: 0, bevel: 0.002, c: 0.8 });
      for (let x = -cw + 0.08; x <= cw - 0.07; x += 0.74)
        g.box(x, (yToe + rackY) / 2, r.z + depth / 2 - 0.022, 0.012, rackY - yToe, 0.012, { grain: 1, bevel: 0.003, c: 0.7 });
    }
    const n = r.n;
    for (let row = 0; row < rows; row++) {
      // sizes first (biggest pipe first), then places: 'A' puts the basses in the middle of
      // the chest, 'V' at its ends. Mixing the two fills the chest like a real one.
      const list = [];
      let used = 0;
      for (let k = 0; k < n; k++) {
        const kk = k;
        const f = Math.pow(2, -(kk + row * 3) / 6); // two semitones per step on each side
        const D = r.reed ? r.D0 * Math.pow(2, -kk / 11) : r.D0 * Math.pow(2, -(kk + row * 3) / 8);
        const boot = 0.03 + 0.016 * Math.pow(f, 0.4);
        const pitch = r.wood ? D + 0.018 : r.reed ? Math.max(D, boot * 1.2) + 0.016 : D + 0.012 + (rows > 1 ? 0.004 : 0);
        if (used + pitch > cw - 0.14) break;
        list.push({ f, D, boot, at: used + pitch / 2, k });
        used += pitch;
      }
      for (const side of [-1, 1]) {
        for (const q of list) {
          const x = side * (r.lay === 'A' ? 0.012 + q.at : cw - 0.1 - q.at);
          const zz = r.z + (rows > 1 ? (row - (rows - 1) / 2) * 0.045 : r.wood ? 0 : q.k % 2 ? 0.014 : -0.014);
          const ry = (rand() - 0.5) * 0.5;
          if (r.wood) set.wood({ x, y: yToe, z: zz, ry: 0, W: q.D, len: r.L0 * q.f });
          else if (r.reed) set.reed({ x, y: yToe, z: zz, ry: ry * 3, D: q.D, len: r.L0 * q.f, boot: q.boot, tone: r.tone });
          else {
            const foot = Math.max(MOUTH.below * q.D + 0.03, 0.2 - 0.05 * (1 - q.f));
            set.flue({
              x,
              y: yToe,
              z: zz,
              ry,
              D: q.D,
              foot,
              len: Math.max(r.L0 * q.f, 2.75 * q.D),
              top: r.top || 'open',
              spread: 0.18,
              tone: r.tone,
            });
          }
        }
      }
    }
  }

  yield;
  // ---- pedal Subbass 16': big stopped wooden pipes along the back
  {
    const n = 8;
    g.box(0, PLAN.toeY - 0.06, -2.84, 2 * H, 0.12, 0.34, { grain: 0, c: 0.7 });
    for (const side of [-1, 1]) {
      let x = H - 0.12;
      for (let k = 0; k < n; k++) {
        const W = 0.2 * Math.pow(2, -k / 9);
        set.wood({ x: side * (x - W / 2), y: PLAN.toeY, z: -2.84, ry: 0, W, len: 2.5 * Math.pow(2, -k / 6) });
        x -= W + 0.035;
      }
    }
  }

  // ---- frame: posts, beams, and the rail the front pipes are hooked to
  for (const x of [-2.72, 2.72]) {
    for (const z of [-0.78, -2.2]) g.box(x, (PLAN.toeY + 6.86) / 2, z, 0.11, 6.86 - PLAN.toeY, 0.11, { grain: 1, bevel: 0.005, c: 0.8 });
    g.box(x, 4.95, -1.49, 0.09, 0.13, 1.42 + 0.11, { grain: 2, bevel: 0.005, c: 0.8 });
  }
  for (const z of [-0.78, -2.2]) g.box(0, 4.95, z, 5.44, 0.13, 0.09, { grain: 0, bevel: 0.005, c: 0.8 });
  for (const s of [-1, 1]) g.box(s * 1.305, 4.25, -0.035, 1.25, 0.09, 0.035, { grain: 0, c: 0.7 });
  for (const s of [-1, 1]) g.box(s * 1.305, 5.42, -0.09, 1.25, 0.1, 0.06, { grain: 0, c: 0.6 });

  // ---- ladder up to the tuning stage of the tower, leaning on the front beam
  if (level > 0) {
    const l0 = g.nv;
    const len = 2.2;
    for (const s of [-1, 1]) g.box(s * 0.2, len / 2, 0, 0.035, len, 0.06, { grain: 1, bevel: 0.004 });
    for (let i = 0; i < 7; i++) g.box(0, 0.22 + i * 0.29, 0, 0.4, 0.026, 0.026, { grain: 0, bevel: 0.008 });
    // it stands across the end of the walkboard, so that whoever walks along it faces its rungs
    g.xform(
      l0,
      new Matrix4()
        .makeTranslation(2.42, PLAN.toeY, -0.47)
        .multiply(new Matrix4().makeRotationZ(-0.13))
        .multiply(new Matrix4().makeRotationY(Math.PI / 2)),
    );
  }

  return { wood: g, iron: dark, pipes: set };
}
