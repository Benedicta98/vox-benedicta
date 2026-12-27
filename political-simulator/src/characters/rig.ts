/** Csontváz: nyugalmi ízületek, előre- és kétcsontos inverz kinematika. */
import { type M4, type V3, add, cross, dot, ident, len, mad, mmul, mul, rotX, rotY, rotZ, sub, translate, unit } from '../render/math.ts';
export const BONE = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, fingL: 8, armR: 9, foreR: 10, handR: 11, fingR: 12, thighL: 13, shinL: 14, footL: 15, thighR: 16, shinR: 17, footR: 18, eyeL: 19, eyeR: 20 } as const;
/** nyugalmi helyzet (1,76 m); L = −x oldal */
export const J: Record<number, V3> = { 0: [0, 0.95, 0], 1: [0, 1.06, -0.005], 2: [0, 1.24, -0.012], 3: [0, 1.47, -0.022], 4: [0, 1.545, -0.012], 5: [-0.172, 1.415, -0.02], 6: [-0.331, 1.188, -0.028], 7: [-0.474, 0.984, -0.002], 8: [-0.523, 0.914, 0.006], 9: [0.172, 1.415, -0.02], 10: [0.331, 1.188, -0.028], 11: [0.474, 0.984, -0.002], 12: [0.523, 0.914, 0.006], 13: [-0.09, 0.92, 0], 14: [-0.1, 0.5, 0.012], 15: [-0.105, 0.085, -0.015], 16: [0.09, 0.92, 0], 17: [0.1, 0.5, 0.012], 18: [0.105, 0.085, -0.015], 19: [0, 0, 0], 20: [0, 0, 0] };
/** a fej saját koordinátarendszerének origója (szemek köze) nyugalomban */
export const HEAD0: V3 = [0, 1.647, 0.012];
export interface Pose {
  root: V3; ry: number; sit: number; lean: number; twist: number; bend: number; chestX: number; chestY: number; neck: V3; head: V3; look: [number, number];
  /** kézcélok a test (gyökér) terében; null = lelógó kar */
  handL: V3 | null; handR: V3 | null; palmL: V3; palmR: V3; curlL: number; curlR: number; breath: number; scale: number;
}
export const rest = (): Pose => ({ root: [0, 0, 0], ry: 0, sit: 0, lean: 0, twist: 0, bend: 0, chestX: 0, chestY: 0, neck: [0, 0, 0], head: [0, 0, 0], look: [0, 0], handL: null, handR: null, palmL: [0.15, 0, 0], palmR: [0.15, 0, 0], curlL: 0.35, curlR: 0.35, breath: 0, scale: 1 });
const basis = (x: V3, y: V3, z: V3, p: V3): M4 => new Float32Array([...x, 0, ...y, 0, ...z, 0, ...p, 1]);
/** csontmátrixok (nyugalmi térből pózba) egy sorba, 21 csont × 3×4 */
export function solve(P: Pose, out: Float32Array, o = 0): { head: M4; mouth: V3 } {
  const B: M4[] = [], euler = (r: V3): M4 => mmul(rotY(r[1]), mmul(rotX(r[0]), rotZ(r[2]))), world: M4[] = [];
  const root = mmul(translate(P.root[0], P.root[1], P.root[2]), mmul(rotY(P.ry), new Float32Array([P.scale, 0, 0, 0, 0, P.scale, 0, 0, 0, 0, P.scale, 0, 0, 0, 0, 1])));
  const child = (parent: M4, pj: V3, j: V3, R: M4): M4 => mmul(mmul(parent, translate(j[0] - pj[0], j[1] - pj[1], j[2] - pj[2])), R), sitY = -0.455 * P.sit;
  world[0] = mmul(translate(0, J[0][1] + sitY, -0.02 * P.sit), euler([P.lean * 0.25 - 0.1 * P.sit, 0, P.bend * 0.3])); world[1] = child(world[0], J[0], J[1], euler([P.lean * 0.35 + 0.08 * P.sit, P.twist * 0.4, P.bend * 0.4])); world[2] = child(world[1], J[1], J[2], euler([P.lean * 0.4 + P.chestX - 0.012 * P.breath, P.twist * 0.6 + P.chestY, P.bend * 0.3]));
  world[3] = child(world[2], J[2], J[3], euler(P.neck)); world[4] = child(world[3], J[3], J[4], euler(P.head));
  for (const s of [0, 1]) { // karok: célpontra oldott könyök
    const a = s ? 9 : 5, sg = s ? 1 : -1, T: V3 = (s ? P.handR : P.handL) ?? (P.sit > 0.5 ? [sg * 0.13, 0.6, 0.3] : [sg * 0.235, 0.915, 0.03]), C = world[2], sh: V3 = [C[0] * (J[a][0] - J[2][0]) + C[4] * (J[a][1] - J[2][1] + 0.004 * P.breath) + C[8] * (J[a][2] - J[2][2]) + C[12], C[1] * (J[a][0] - J[2][0]) + C[5] * (J[a][1] - J[2][1] + 0.004 * P.breath) + C[9] * (J[a][2] - J[2][2]) + C[13], C[2] * (J[a][0] - J[2][0]) + C[6] * (J[a][1] - J[2][1]) + C[10] * (J[a][2] - J[2][2]) + C[14]];
    {
      const l1 = len(sub(J[a + 1], J[a])), l2 = len(sub(J[a + 2], J[a + 1])); let d = sub(T, sh), D = len(d); const mx = (l1 + l2) * 0.992; if (D > mx) { d = mul(d, mx / D); D = mx; } const u = unit(d), ca = Math.max(-1, Math.min(1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D))), pole: V3 = [sg * 0.75, -0.85, -0.45]; let q = sub(pole, mul(u, dot(pole, u))); q = unit(q); const el = add(add(sh, mul(u, l1 * ca)), mul(q, l1 * Math.sqrt(1 - ca * ca))), wr = add(sh, d);
      // tájolás: y a csont mentén lefelé, x kifelé
      const frame = (from: V3, to: V3, j0: V3, j1: V3, ref: V3, ref0: V3): M4 => { const y1 = unit(sub(from, to)), x1 = unit(cross(ref, y1)), z1 = cross(x1, y1), y0 = unit(sub(j0, j1)), x0 = unit(cross(ref0, y0)), z0 = cross(x0, y0); const A = basis(x1, y1, z1, from), I = new Float32Array([x0[0], y0[0], z0[0], 0, x0[1], y0[1], z0[1], 0, x0[2], y0[2], z0[2], 0, 0, 0, 0, 1]); return mmul(A, I); };
      const fw = unit(mad([0, 0, 0], q, -1)); world[a] = frame(sh, el, J[a], J[a + 1], fw, [0, 0, 1]); world[a + 1] = frame(el, wr, J[a + 1], J[a + 2], fw, [0, 0, 1]);
      const pr = s ? P.palmR : P.palmL; const hd = child(world[a + 1], J[a + 1], J[a + 2], ident()); world[a + 2] = mmul(hd, euler([pr[0], pr[1] * sg, pr[2] * sg]));
    }
    world[a + 3] = child(world[a + 2], J[a + 2], J[a + 3], rotZ(sg * -(s ? P.curlR : P.curlL)));
  }
  for (const s of [0, 1]) { const a = s ? 16 : 13, sg = s ? 1 : -1, w0 = mmul(translate(0, J[0][1] + sitY, -0.02 * P.sit), ident()); world[a] = child(w0, J[0], J[a], mmul(rotY(sg * 0.1 * P.sit), rotX(-1.5 * P.sit))); world[a + 1] = child(world[a], J[a], J[a + 1], rotX(1.47 * P.sit)); world[a + 2] = child(world[a + 1], J[a + 1], J[a + 2], rotX(0.03 * P.sit)); }
  for (let i = 0; i < 21; i++) { if (i >= 19) { const e: V3 = [(i === 19 ? -1 : 1) * 0.0318 + HEAD0[0], HEAD0[1], HEAD0[2] + 0.0665], h = mmul(world[4], translate(e[0] - J[4][0], e[1] - J[4][1], e[2] - J[4][2])); B[i] = mmul(root, mmul(h, mmul(rotY(P.look[0]), rotX(-P.look[1])))); } else B[i] = mmul(root, mmul(world[i], translate(-J[i][0], -J[i][1], -J[i][2]))); const m = B[i], k = o + i * 12; for (let r = 0; r < 3; r++) { out[k + r * 4] = m[r]; out[k + r * 4 + 1] = m[4 + r]; out[k + r * 4 + 2] = m[8 + r]; out[k + r * 4 + 3] = m[12 + r]; } }
  const h = mmul(B[4], translate(...HEAD0)); return { head: h, mouth: [h[8] * 0.1 + h[4] * -0.078 + h[12], h[9] * 0.1 + h[5] * -0.078 + h[13], h[10] * 0.1 + h[6] * -0.078 + h[14]] };
}
