/** Ívek két földrajzi hely között: szaggatott vonal (szimulált esemény), egyetlen rajzhívással. Új ív egyszer végigrajzolódik, utána áll. */
import { type GL, Prog } from '../render/gl.ts';
import type { V3 } from '../render/math.ts';
import type { Frame } from './frame.ts';
import { sph } from './mesh.ts';
import { ARC_FS, ARC_VS } from './shaders.ts';

export interface Arc { a: [number, number]; b: [number, number]; color: V3; alpha: number; /** vastagság képpontban */ width: number; /** most jelent meg: végigrajzolódik */ fresh?: boolean }
const DRAW = 1.1;
/** az ív egy pontja egységgömb-koordinátában: főkör mentén, a távolsággal arányos magassággal */
export function arcPoint(a: [number, number], b: [number, number], u: number): V3 {
  const p = sph(...a), q = sph(...b), w = Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))); if (w < 1e-4) return p;
  const s = Math.sin(w), x = Math.sin((1 - u) * w) / s, y = Math.sin(u * w) / s, h = 1.0015 + 0.16 * w * Math.sin(Math.PI * u); return [(p[0] * x + q[0] * y) * h, (p[1] * x + q[1] * y) * h, (p[2] * x + q[2] * y) * h];
}
export class ArcLayer {
  private gl: GL; private prog: Prog | null = null; private vao: WebGLVertexArrayObject | null = null; private buf: WebGLBuffer | null = null; private n = 0; /** a legutóbbi készlet megjelenése; NaN: még nem rajzolódott ki */ private t0 = -99; private fresh = false;
  constructor(gl: GL) { this.gl = gl; }
  set(l: Arc[]): void {
    const gl = this.gl, D: number[] = []; this.fresh = l.some((x) => x.fresh); this.t0 = NaN;
    for (const x of l) {
      let p = arcPoint(x.a, x.b, 0), len = 0; const e = arcPoint(x.a, x.b, 1), m = Math.max(12, Math.ceil(Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]) * 44));
      for (let i = 1; i <= m; i++) { const q = arcPoint(x.a, x.b, i / m), s = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); D.push(...p, ...q, ...x.color, x.alpha, len, len + s, i / m, x.fresh ? 0 : -9, x.width); p = q; len += s; }
    }
    this.n = D.length / 15; if (!this.n) return;
    if (!this.vao) { this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); for (const [i, s, o] of [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 4, 40], [4, 1, 56]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 60, o); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(D), gl.DYNAMIC_DRAW);
  }
  busy(t: number): boolean { return this.fresh && this.n > 0 && !(t >= this.t0 + DRAW); }
  draw(F: Frame): void {
    if (Number.isNaN(this.t0)) this.t0 = F.t; if (!this.n) return; const gl = this.gl; this.prog ??= new Prog(gl, 'ív', ARC_VS, ARC_FS);
    this.prog.use().m4('uVP', F.vp).v2('uPx', 2 / F.w, 2 / F.h).f('uT', F.t - this.t0).f('uD', DRAW).f('uS', F.px).f('uK', F.h / (F.px * 2 * Math.tan(Math.PI / 12) * Math.max(0.05, F.alt)) / 13);
    gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
  }
}
