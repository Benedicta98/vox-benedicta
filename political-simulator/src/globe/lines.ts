/** Vonalak a gömbön: partok, ország- és belső határok, folyók, körzethatárok, kijelölés, rámutatás. */
import { type GL, Prog } from '../render/gl.ts';
import water from '../../data/geo/water.json' with { type: 'json' };
import { type Buf, freeBuf, lineBuf } from './buffers.ts';
import { calm } from '../app/motion.ts';
import type { V3 } from '../render/math.ts';
import type { Frame } from './frame.ts';
import { borderLines, curve, Lines, regionOutline } from './mesh.ts';
import { orderedOutline } from './outline.ts';
import { OEVK } from './pick.ts';
import { LINE_FS, LINE_VS } from './shaders.ts';
import { waterRing } from './surface.ts';

/** egy határ kirajzolása, tartása és elhalványulása másodpercben; a kijelölés körvonalának kirajzolása */
const FLASH = [0.9, 0.6, 0.7], FLASH_T = FLASH[0] + FLASH[1] + FLASH[2], SEL_T = 0.55;
interface FlashRun { b: Buf; color: V3; born: number; c: string }

export class LineLayer {
  private flashes: FlashRun[] = []; /** a kijelölés és a felvillanások az első rajzoláskor kapnak kezdőidőt (NaN: még nem rajzolódott), mert nyugalomban a földgömb nem kap képkockát */ private selAt = -99; private t = 0;
  private gl: GL; private prog: Prog; private uW: WebGLUniformLocation | null = null; private lines!: Buf; private okl!: Buf; private sel: Buf | null = null; private hov: Buf | null = null;
  constructor(gl: GL) { this.gl = gl; this.prog = new Prog(gl, 'vonal', LINE_VS, LINE_FS); }
  build(): void { const B = borderLines(); for (const r of water.rivers as number[][]) B.add(curve(waterRing(r)), 3); this.lines = lineBuf(this.gl, B); }
  buildDistricts(): void { const l = new Lines(); for (const o of OEVK) for (const g of o.geo) l.add(typeof g[0] === 'number' ? (g as number[]) : (g as unknown as number[][]).flat(), 5, true); this.okl = lineBuf(this.gl, l); }
  select(c: string | null): void { freeBuf(this.gl, this.sel); this.sel = c ? lineBuf(this.gl, orderedOutline(c)) : null; this.selAt = calm() ? -99 : NaN; }
  /** Egy ország határa egyszer végigrajzolódik, majd elhalványul (kormány- vagy rendszerváltás). Csökkentett mozgásnál elmarad: a változást az esemény jele mutatja. A határ helye nem változik. */
  flash(c: string, color: V3): void { if (calm() || this.flashes.length > 3 || this.flashes.some((x) => x.c === c)) return; const b = lineBuf(this.gl, orderedOutline(c)); if (b.n) this.flashes.push({ b, color, born: NaN, c }); }
  /** mozog-e még valami a vonalakon */
  get busy(): boolean { return this.flashes.length > 0 || !(this.t >= this.selAt + SEL_T); }
  hover(i: number): void { freeBuf(this.gl, this.hov); this.hov = i >= 0 ? lineBuf(this.gl, regionOutline(i)) : null; }

  draw(F: Frame, oevk: boolean): void {
    const gl = this.gl, { alt, theme, px } = F; this.t = F.t; if (Number.isNaN(this.selAt)) this.selAt = F.t; for (const x of this.flashes) if (Number.isNaN(x.born)) x.born = F.t; const z = Math.max(0, Math.min(1, (1.7 - alt) / 1.2)), z2 = Math.max(0, Math.min(1, (1.2 - alt) / 0.95));
    const m = F.map * (1 - theme), W = new Float32Array([(0.7 + 0.5 * m) * px, (0.75 + 0.55 * z + 0.5 * m) * px, z2 > 0 ? (0.35 + 0.55 * z2) * px : 0, z > 0.1 ? (0.9 + 0.4 * m) * z * px * (1 - 0.7 * theme) : 0, 2.1 * px, 0.8 * px]);
    const bor = theme > 0.5 ? [0.02, 0.02, 0.022] : [0.9, 0.9, 0.86], col = new Float32Array([0.62, 0.80, 0.90, 0.28 + 0.2 * theme + 0.3 * m, ...bor, 0.5 + 0.25 * theme + 0.25 * m, ...bor, 0.3, 0.05 + 0.03 * m, 0.17 + 0.06 * m, 0.27 + 0.08 * m, 0.8 - 0.35 * m, 1, 0.98, 0.93, 0.95, 0.02, 0.02, 0.022, 0.8]);
    const P = this.prog.use().m4('uVP', F.vp).v2('uPx', 2 / F.w, 2 / F.h).v3('uEye', F.eye).v3('uSun', F.sun).f('uNight', F.night).v4s('uC', col); this.uW ??= gl.getUniformLocation(P.p, 'uW'); gl.uniform1fv(this.uW, W);
    // a láthatóságot a szemszög dönti el (vF), így a vonalak pontosan a felszínen, a feliratokkal azonos helyre vetülnek
    gl.disable(gl.DEPTH_TEST); for (const b of [this.lines, oevk ? this.okl : null, this.sel, this.hov]) { if (!b || !b.n) continue; gl.bindVertexArray(b.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b === this.sel ? Math.ceil(b.n * Math.min(1, (F.t - this.selAt) / SEL_T)) : b.n); }
    for (const x of [...this.flashes]) {
      const a = F.t - x.born; if (a >= FLASH_T || calm()) { freeBuf(gl, x.b); this.flashes.splice(this.flashes.indexOf(x), 1); continue; }
      const k = a > FLASH[0] + FLASH[1] ? 1 - (a - FLASH[0] - FLASH[1]) / FLASH[2] : 1, n = Math.ceil(x.b.n * Math.min(1, a / FLASH[0])); gl.bindVertexArray(x.b.vao);
      for (const [w, al] of [[8, 0.28], [3, 1]]) { W[4] = w * px; col.set([...x.color, al * k], 16); P.v4s('uC', col); gl.uniform1fv(this.uW, W); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    }
    gl.enable(gl.DEPTH_TEST);
  }
}
