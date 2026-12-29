/** Bejárható tér: a díszlet háromszögeiből 12 cm-es foglaltsági rács készül, a járás ezen ütközik. */
import type { M4 } from '../render/math.ts';
const CELL = 0.12;
export class WalkMap {
  private x0: number; private z0: number; private nx: number; private nz: number; private g: Uint8Array; floor: (x: number, z: number) => number;
  constructor(min: ArrayLike<number>, max: ArrayLike<number>, floor: (x: number, z: number) => number = () => 0) { this.x0 = min[0]; this.z0 = min[2]; this.nx = Math.max(4, Math.ceil((max[0] - min[0]) / CELL)); this.nz = Math.max(4, Math.ceil((max[2] - min[2]) / CELL)); this.g = new Uint8Array(this.nx * this.nz); this.floor = floor; }
  /** a padló fölött 0,45–1,45 m között található geometria akadály */
  add(p: ArrayLike<number>, ix: ArrayLike<number>, model: M4 | null, inst: Float32Array | null): void {
    const n = inst ? inst.length / 20 : 1; if (ix.length * n > 6e6) return; const T = (x: number, y: number, z: number, k: number): [number, number, number] => { if (model) [x, y, z] = [model[0] * x + model[4] * y + model[8] * z + model[12], model[1] * x + model[5] * y + model[9] * z + model[13], model[2] * x + model[6] * y + model[10] * z + model[14]]; if (!inst) return [x, y, z]; const o = k * 20; return [inst[o] * x + inst[o + 1] * y + inst[o + 2] * z + inst[o + 3], inst[o + 4] * x + inst[o + 5] * y + inst[o + 6] * z + inst[o + 7], inst[o + 8] * x + inst[o + 9] * y + inst[o + 10] * z + inst[o + 11]]; };
    for (let k = 0; k < n; k++) for (let i = 0; i < ix.length; i += 3) {
      const a = T(p[ix[i] * 3], p[ix[i] * 3 + 1], p[ix[i] * 3 + 2], k), b = T(p[ix[i + 1] * 3], p[ix[i + 1] * 3 + 1], p[ix[i + 1] * 3 + 2], k), c = T(p[ix[i + 2] * 3], p[ix[i + 2] * 3 + 1], p[ix[i + 2] * 3 + 2], k), f = this.floor((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3), lo = Math.min(a[1], b[1], c[1]) - f, hi = Math.max(a[1], b[1], c[1]) - f; if (hi < 0.45 || lo > 1.45) continue;
      const e = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])), m = Math.min(90, Math.max(1, Math.ceil(e / CELL)));
      for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) { const s = u / m, t = v / m, y = a[1] + (b[1] - a[1]) * s + (c[1] - a[1]) * t - f; if (y < 0.45 || y > 1.45) continue; this.mark(a[0] + (b[0] - a[0]) * s + (c[0] - a[0]) * t, a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * t); }
    }
  }
  private mark(x: number, z: number): void { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); if (i >= 0 && j >= 0 && i < this.nx && j < this.nz) this.g[j * this.nx + i] = 1; }
  person(x: number, z: number, r = 0.3): void { for (let a = -r; a <= r; a += CELL) for (let b = -r; b <= r; b += CELL) if (a * a + b * b <= r * r) this.mark(x + a, z + b); }
  free(x: number, z: number, r = 0.2): boolean { for (let a = -r; a <= r + 1e-6; a += CELL * 0.8) for (let b = -r; b <= r + 1e-6; b += CELL * 0.8) { const i = Math.floor((x + a - this.x0) / CELL), j = Math.floor((z + b - this.z0) / CELL); if (i < 1 || j < 1 || i >= this.nx - 1 || j >= this.nz - 1 || this.g[j * this.nx + i]) return false; } return true; }
  /** elcsúszás a falak mentén; ha a kamera eleve akadályban áll, a legközelebbi szabad pontra lép */
  move(p: [number, number], dx: number, dz: number): [number, number] { if (!this.free(...p, 0.06)) return this.nearest(p[0] + dx, p[1] + dz); if (this.free(p[0] + dx, p[1] + dz)) return [p[0] + dx, p[1] + dz]; if (this.free(p[0] + dx, p[1])) return [p[0] + dx, p[1]]; if (this.free(p[0], p[1] + dz)) return [p[0], p[1] + dz]; return p; }
  nearest(x: number, z: number): [number, number] { for (let r = 0; r < 12; r += 0.15) for (let k = 0; k < Math.max(1, Math.ceil(r * 24)); k++) { const a = (k / Math.max(1, Math.ceil(r * 24))) * 6.2832, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (this.free(X, Z)) return [X, Z]; } return [x, z]; }
  get share(): number { let s = 0; for (const x of this.g) s += x; return s / this.g.length; }
}
