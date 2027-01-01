/** Légkör, csillagok, napkorong és a díszítő felhőzet (nem időjárási adat). */
import { type GL, Prog, QUAD_VS, quad } from '../render/gl.ts';
import type { Buf } from './buffers.ts';
import { bake } from './earth.ts';
import type { Frame } from './frame.ts';
import { AIR_FS, CLOUD_BAKE, CLOUD_FS, FAR_VS, SURF_VS } from './shaders.ts';

export class Sky {
  private gl: GL; private air: Prog; private cloud: (Prog | null)[] = [null, null]; private pat: WebGLTexture | null = null;
  constructor(gl: GL) { this.gl = gl; this.air = new Prog(gl, 'légkör', FAR_VS, AIR_FS); }
  /** a felhőminta; alacsony minőségnél nincs felhő, ezért csak akkor készül el, amikor először kell */
  clouds(F: Frame): WebGLTexture | null {
    if (!F.tier || F.cl <= 0.01) return null;
    if (!this.pat) { const gl = this.gl, P = new Prog(gl, 'felhőminta', QUAD_VS, CLOUD_BAKE), vp = gl.getParameter(gl.VIEWPORT) as Int32Array; this.pat = bake(gl, P, 2048, 1024, gl.RG8, () => {}, true, false); gl.deleteProgram(P.p); gl.viewport(vp[0], vp[1], vp[2], vp[3]); }
    return this.pat;
  }
  /** a felszín után, a távoli síkra rajzolva: csak a szabadon maradó képpontok költsége */
  drawAir(F: Frame): void { this.air.use().m4('uIVP', F.ivp).v3('uEye', F.eye).v3('uSun', F.sun).f('uTheme', F.theme).f('uNight', F.night).f('uH', 0.0042 + 0.0068 * Math.min(1, F.alt / 1.6)); quad(this.gl); }
  drawClouds(F: Frame, shell: Buf, t: WebGLTexture | null): void {
    if (!t) return; const gl = this.gl, k = F.tier > 1 ? 1 : 0, P = (this.cloud[k] ??= new Prog(gl, 'felhő', SURF_VS, CLOUD_FS, k ? ['HIGH'] : []));
    gl.enable(gl.CULL_FACE); P.use().m4('uVP', F.vp).v3('uEye', F.eye).v3('uSun', F.sun).tex('uCloud', 2, gl.TEXTURE_2D, t).f('uCl', F.cl).f('uNight', F.night).v2('uDr', ...F.drift).f('uR', 1.006);
    gl.bindVertexArray(shell.vao); gl.drawElements(gl.TRIANGLES, shell.n, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE);
  }
}
