/** Vékony réteg a WebGL2 fölött: programok, textúrák, képpufferek. */
import type { M4, V3 } from './math.ts';
export type GL = WebGL2RenderingContext;

export class Prog {
  readonly gl: GL; p!: WebGLProgram; private loc = new Map<string, WebGLUniformLocation | null>(); readonly name: string; private src: [string, string] | null; private shaders: WebGLShader[] = []; private checked = false;
  /** `lazy`: a fordítás csak a `start()` vagy az első `use()` hívásakor indul */
  constructor(gl: GL, name: string, vs: string, fs: string, defs: string[] = [], lazy = false) {
    const head = `#version 300 es\n${defs.map((d) => `#define ${d}`).join('\n')}\nprecision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube; precision highp sampler3D; precision highp sampler2DArray; precision highp sampler2DArrayShadow;\n`;
    this.gl = gl; this.name = name; this.src = [head + vs, head + fs]; if (!lazy) this.start();
  }
  /** A fordítás elindítása; nem vár az eredményre. */
  start(): void {
    const gl = this.gl, q = this.src; if (!q) return; this.src = null; const p = gl.createProgram()!;
    for (const [t, src] of [[gl.VERTEX_SHADER, q[0]], [gl.FRAGMENT_SHADER, q[1]]] as const) { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); this.shaders.push(s); }
    gl.linkProgram(p); this.p = p;
  }
  /** Az ellenőrzés az első használatkor fut, addig a meghajtó párhuzamosan fordíthat. */
  use(): this {
    const gl = this.gl; this.start();
    if (!this.checked) { this.checked = true; if (!gl.getProgramParameter(this.p, gl.LINK_STATUS) && !gl.isContextLost()) { const l = this.shaders.map((s) => gl.getShaderInfoLog(s)).join('\n') + (gl.getProgramInfoLog(this.p) ?? ''); throw new Error(`Árnyaló (${this.name}): ${l}`); } }
    gl.useProgram(this.p); return this;
  }
  private l(n: string): WebGLUniformLocation | null { let x = this.loc.get(n); if (x === undefined) { x = this.gl.getUniformLocation(this.p, n); this.loc.set(n, x); } return x; }
  f(n: string, x: number): this { this.gl.uniform1f(this.l(n), x); return this; }
  i(n: string, x: number): this { this.gl.uniform1i(this.l(n), x); return this; }
  v2(n: string, x: number, y: number): this { this.gl.uniform2f(this.l(n), x, y); return this; }
  v3(n: string, v: V3 | Float32Array | number[]): this { this.gl.uniform3f(this.l(n), v[0], v[1], v[2]); return this; }
  v4(n: string, x: number, y: number, z: number, w: number): this { this.gl.uniform4f(this.l(n), x, y, z, w); return this; }
  v4s(n: string, a: Float32Array): this { const l = this.l(n); if (l) this.gl.uniform4fv(l, a); return this; }
  m4(n: string, m: M4): this { this.gl.uniformMatrix4fv(this.l(n), false, m); return this; }
  tex(n: string, unit: number, target: number, t: WebGLTexture | null): this { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); gl.uniform1i(this.l(n), unit); return this; }
}

export interface Target { fb: WebGLFramebuffer; tex: WebGLTexture[]; depth: WebGLTexture | WebGLRenderbuffer | null; w: number; h: number; free(): void }
export function texture(gl: GL, w: number, h: number, internal: number, format: number, type: number, o: { data?: ArrayBufferView | null; filter?: number; min?: number; wrap?: number; mips?: boolean } = {}): WebGLTexture {
  const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, o.data ?? null);
  const f = o.filter ?? gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.min ?? (o.mips ? gl.LINEAR_MIPMAP_LINEAR : f)); const wr = o.wrap ?? gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
  if (o.mips) gl.generateMipmap(gl.TEXTURE_2D); return t;
}
export function target(gl: GL, w: number, h: number, fmts: ('hdr' | 'ldr' | 'r8' | 'n')[], o: { depth?: 'tex' | 'rb' | null; mips?: boolean; filter?: number } = {}): Target {
  const fb = gl.createFramebuffer()!, tex: WebGLTexture[] = []; gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const F = { hdr: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], ldr: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], n: [gl.RGB10_A2, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV] } as const;
  fmts.forEach((f, i) => { const [a, b, c] = F[f]; const t = texture(gl, w, h, a, b, c, { filter: o.filter, mips: o.mips }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); tex.push(t); });
  let depth: Target['depth'] = null;
  if (o.depth === 'tex') { depth = texture(gl, w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, { filter: gl.NEAREST }); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth as WebGLTexture, 0); }
  else if (o.depth === 'rb') { depth = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); }
  gl.drawBuffers(fmts.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, tex, depth, w, h, free() { gl.deleteFramebuffer(fb); for (const t of tex) gl.deleteTexture(t); if (o.depth === 'tex') gl.deleteTexture(depth as WebGLTexture); else if (depth) gl.deleteRenderbuffer(depth as WebGLRenderbuffer); } };
}
export function msaaTarget(gl: GL, w: number, h: number, samples: number): { fb: WebGLFramebuffer; free(): void } {
  const fb = gl.createFramebuffer()!, c = gl.createRenderbuffer()!, d = gl.createRenderbuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
  gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, free() { gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); } };
}
export const QUAD_VS = `out vec2 vUv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vUv=p*.5+.5; gl_Position=vec4(p,0,1); }`;
let emptyVao: WebGLVertexArrayObject | null = null, owner: GL | null = null;
/** a környezet visszaállítása után a közös üres tömb is újra készül */
export const quadReset = (): void => { owner = null; };
export function quad(gl: GL): void { if (owner !== gl) { emptyVao = gl.createVertexArray(); owner = gl; } gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
