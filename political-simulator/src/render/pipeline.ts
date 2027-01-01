/** Megjelenítő: előre haladó HDR-csővezeték árnyékkal, besugárzás-ráccsal, tükröződéssel, SSAO-val, mélységélességgel. */
import { type GL, Prog, QUAD_VS, type Target, msaaTarget, quad, quadReset, target } from './gl.ts';
import { type M4, type V3, dot, ident, invert, lookAt, mmul, ortho, perspective, sub, unit, add, mul, len } from './math.ts';
import type { Geo } from './geom.ts';
import * as SH from './shaders.ts';
import { type Ball, ballOf, frustum, seen } from './cull.ts';

export const DET = { paint: 0, wood: 1, leather: 2, fabric: 3, carpet: 4, marble: 5, plaster: 6, brushed: 7, skin: 8, hair: 9, ashlar: 10, cobble: 11 } as const;
export const KIND = { std: 0, skin: 1, cloth: 2, glass: 3, screen: 4, hair: 5, eye: 6, print: 7 } as const;
export interface Mat { base: V3; rough: number; metal?: number; mirror?: number; clear?: number; det?: number; ds?: number; dn?: number; da?: number; emis?: V3; kind?: number; tint?: number; alpha?: number; tex?: WebGLTexture; uv?: [number, number, number, number] }
export interface Mesh { vao: WebGLVertexArrayObject; count: number; mat: Mat; model: M4; skin: boolean; inst: { buf: WebGLBuffer; n: number; data: Float32Array } | null; shadow: boolean; gi: boolean; on: boolean; row: number; face: Float32Array | null; anat: { eye: V3; mouth: V3 } | null; bufs: WebGLBuffer[]; mirror: boolean; tris: number; /** csak árnyékot vet, a képen nem látszik */ cast?: boolean; /** befoglaló gömb a `model` előtti térben; nélküle a háló mindig kirajzolódik */ ball?: Ball | null }
export interface Light { type: 'spot' | 'dir' | 'point'; pos: V3; to: V3; color: V3; power: number; range?: number; inner?: number; outer?: number; shadow?: boolean; soft?: number; size?: number; on?: boolean; extent?: number; near?: number }
export interface Camera { eye: V3; to: V3; fov: number; roll?: number; focus?: number; aperture?: number; near?: number; far?: number }
export interface Quality { /** a kijelző képpontsűrűségének felső határa */ dpr: number; /** túlmintavétel */ ss: number; /** a rajzvászon képpontjainak felső határa */ px: number; msaa: number; shadow: number; ao: boolean; mirror: boolean; dof: boolean; bloom: boolean; lights: number }
export const QUALITY: Record<'low' | 'mid' | 'high' | 'ultra', Quality> = {
  low: { dpr: 1.25, ss: 1, px: 1.2e6, msaa: 0, shadow: 1024, ao: false, mirror: false, dof: false, bloom: true, lights: 8 }, mid: { dpr: 2, ss: 1, px: 2.2e6, msaa: 2, shadow: 1024, ao: true, mirror: true, dof: false, bloom: true, lights: 12 },
  high: { dpr: 2, ss: 1, px: 3.7e6, msaa: 4, shadow: 2048, ao: true, mirror: true, dof: true, bloom: true, lights: 12 }, ultra: { dpr: 3, ss: 1.5, px: 6e6, msaa: 4, shadow: 3072, ao: true, mirror: true, dof: true, bloom: true, lights: 12 },
};
export const BONES = 32, ROWS = 512;
/** anyagminták száma */
const NLAY = 12;

export class Scene {
  meshes: Mesh[] = []; lights: Light[] = []; exposure = 1; amb: V3 = [0, 0, 0]; fog: [number, number, number, number] = [0, 0, 0, 0]; clear: V3 = [0, 0, 0]; mirrorY: number | null = null; bloom = 0.9; vig = 0.35; envK = 1;
  env = { pos: [0, 2, 0] as V3, min: [-10, 0, -10] as V3, max: [10, 6, 10] as V3 }; grid = { min: [-10, 0, -10] as V3, size: [20, 6, 20] as V3, n: [4, 2, 4] as V3 };
  baked = false; pr: WebGLTexture[] = []; cube: WebGLTexture | null = null; shadowDirty = true; dynamicShadows = true; shadowStep = 1; near = 0.08; far = 120;
  update: ((t: number, dt: number) => void) | null = null; onDispose: (() => void)[] = []; name = '';
}

export class Renderer {
  readonly gl: GL; q: Quality = { ...QUALITY.mid }; w = 1; h = 1; private P: Record<string, Prog> = {}; private detail: WebGLTexture | null = null; private aniso: EXT_texture_filter_anisotropic | null; private shadowTex: WebGLTexture; private shadowFb: WebGLFramebuffer; private shadowSize = 0; bones: WebGLTexture; boneData = new Float32Array(BONES * 3 * 4 * ROWS); private white: WebGLTexture; private black3: WebGLTexture; private blackCube: WebGLTexture;
  private hdr: Target | null = null; private ms: { fb: WebGLFramebuffer; free(): void } | null = null; private pre: Target | null = null; private aoA: Target | null = null; private aoB: Target | null = null; private bl: Target[] = []; private mir: Target | null = null; private dofT: Target | null = null; private key = '';
  private L0 = new Float32Array(48); private L1 = new Float32Array(48); private L2 = new Float32Array(48); private L3 = new Float32Array(48); private LM: M4[] = []; private nL = 0; frame = 0; vp: M4 = ident(); view: M4 = ident(); fade = 1; stats = { tris: 0, draws: 0 };
  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) throw new Error('A böngésző nem támogatja a WebGL2-t.'); this.gl = gl; quadReset();
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear'); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const mk = (n: string, vs: string, fs: string, d: string[] = []) => { this.P[n] = new Prog(gl, n, vs, fs, d, true); };
    mk('main', SH.SCENE_VS, SH.SCENE_FS, ['TAPS 10']); mk('mainS', SH.SCENE_VS, SH.SCENE_FS, ['TAPS 10', 'SKIN']); mk('cheap', SH.SCENE_VS, SH.SCENE_FS, ['TAPS 1', 'CHEAP']); mk('depth', SH.SCENE_VS, SH.DEPTH_FS); mk('depthS', SH.SCENE_VS, SH.DEPTH_FS, ['SKIN']); mk('sh', SH.SCENE_VS, SH.SHADOW_FS); mk('shS', SH.SCENE_VS, SH.SHADOW_FS, ['SKIN']);
    for (const [n, f] of [['bake', SH.BAKE_FS], ['pref', SH.PREFILTER_FS], ['ssao', SH.SSAO_FS], ['aob', SH.AOBLUR_FS], ['down', SH.DOWN_FS], ['up', SH.UP_FS], ['dof', SH.DOF_FS], ['final', SH.FINAL_FS]] as const) mk(n, QUAD_VS, f); for (const n of ['down', 'up', 'final']) this.P[n].start(); // a földgömb ennyit használ, a többi az első teremhez kell
    this.bones = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.bones); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, BONES * 3, ROWS); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const one = (t: number, px: number[]): WebGLTexture => { const x = gl.createTexture()!; gl.bindTexture(t, x); gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, gl.LINEAR); const d = new Uint8Array(px); if (t === gl.TEXTURE_CUBE_MAP) for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); else if (t === gl.TEXTURE_3D) gl.texImage3D(t, 0, gl.RGBA, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); else gl.texImage2D(t, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); return x; };
    this.white = one(gl.TEXTURE_2D, [255, 255, 255, 255]); this.black3 = one(gl.TEXTURE_3D, [0, 0, 0, 0]); this.blackCube = one(gl.TEXTURE_CUBE_MAP, [0, 0, 0, 255]);
    this.shadowTex = gl.createTexture()!; this.shadowFb = gl.createFramebuffer()!; this.shadowAlloc(1024); gl.vertexAttrib4f(11, 1, 1, 1, 0); gl.vertexAttrib4f(12, 1, 1, 1, 0); gl.vertexAttrib4f(3, 1, 1, 1, 0);
  }
  /** a képernyőre került képek száma */ shown = 0;
  /** A termekhez való programok fordításának elindítása; a hálók építése közben a meghajtó párhuzamosan dolgozhat. */
  warm(): void { for (const p of Object.values(this.P)) p.start(); }
  /** Egy kis adag előkészítés üresjáratban; igaz, ha nincs több tennivaló. */
  warmStep(): boolean { if (!this.P.bake.p) { this.warm(); return false; } this.materials(); return true; }
  /** Anyagminták: a termekhez kellenek, a földgömbhöz nem; üresjáratban vagy legkésőbb az első terem előtt készülnek el. */
  private materials(): void {
    if (this.detail) return; const gl = this.gl, S = 512, T = gl.TEXTURE_2D_ARRAY, an = this.aniso;
    const tx = (this.detail = gl.createTexture()!); gl.bindTexture(T, tx); gl.texStorage3D(T, 10, gl.RGBA8, S, S, NLAY); const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, S, S); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    for (let i = 0; i < NLAY; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tx, 0, i); this.P.bake.use().i('uLayer', i); quad(gl); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, tx); gl.generateMipmap(T); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (an) gl.texParameterf(T, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  private shadowAlloc(s: number): void { if (s === this.shadowSize) return; const gl = this.gl; this.shadowSize = s; gl.deleteTexture(this.shadowTex); this.shadowTex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shadowTex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, s, s, 4); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, a, b); }

  // ---------- geometria feltöltése ----------
  mesh(g: Geo | { p: Float32Array; n: Float32Array; uv: Float32Array; c: Float32Array; ix: Uint32Array; j?: Uint8Array; w?: Uint8Array; ma?: Uint8Array; mb?: Uint8Array }, mat: Mat, o: { inst?: Float32Array; shadow?: boolean; gi?: boolean; model?: M4; anat?: Mesh['anat']; mirror?: boolean } = {}): Mesh {
    const gl = this.gl, vao = gl.createVertexArray()!, bufs: WebGLBuffer[] = []; gl.bindVertexArray(vao); const N = g.p.length / 3;
    const up = (loc: number, size: number, a: ArrayBufferView, type: number, norm: boolean) => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, 0, 0); bufs.push(b); };
    const F = (a: number[] | Float32Array) => (a instanceof Float32Array ? a : new Float32Array(a)); up(0, 3, F(g.p), gl.FLOAT, false); const nn = new Int8Array(N * 4), n = g.n; for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) nn[4 * i + k] = Math.round(n[3 * i + k] * 127); up(1, 4, nn, gl.BYTE, true); up(2, 2, F(g.uv), gl.FLOAT, false);
    const cs = g.c.length / N, cc = new Uint8Array(N * 4); for (let i = 0; i < N; i++) for (let k = 0; k < cs; k++) cc[4 * i + k] = Math.max(0, Math.min(255, Math.round(g.c[cs * i + k] * 255))); up(3, 4, cc, gl.UNSIGNED_BYTE, true);
    const skin = 'j' in g && !!g.j; if (skin) { up(4, 4, g.j!, gl.UNSIGNED_BYTE, false); up(5, 4, g.w!, gl.UNSIGNED_BYTE, true); if (g.ma) up(6, 4, g.ma, gl.UNSIGNED_BYTE, true); if (g.mb) up(7, 4, g.mb, gl.UNSIGNED_BYTE, true); }
    let inst: Mesh['inst'] = null; if (o.inst) { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, o.inst, gl.DYNAMIC_DRAW); for (let k = 0; k < 5; k++) { gl.enableVertexAttribArray(8 + k); gl.vertexAttribPointer(8 + k, 4, gl.FLOAT, false, 80, k * 16); gl.vertexAttribDivisor(8 + k, 1); } bufs.push(b); inst = { buf: b, n: o.inst.length / 20, data: o.inst }; }
    const ib = gl.createBuffer()!; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.ix instanceof Uint32Array ? g.ix : new Uint32Array(g.ix), gl.STATIC_DRAW); bufs.push(ib); gl.bindVertexArray(null);
    if (this.probe && !skin) this.probe(g.p, g.ix, o.model ?? null, o.inst ?? null); return { vao, count: g.ix.length, mat, model: o.model ?? ident(), skin, inst, shadow: o.shadow ?? true, gi: o.gi ?? !skin, on: true, row: 0, face: null, anat: o.anat ?? null, bufs, mirror: o.mirror ?? true, tris: g.ix.length / 3, ball: skin ? null : ballOf(g.p, o.inst) };
  }
  /** ugyanaz a geometria új példányokkal (közös pufferek) */
  /** járhatósági térképhez: minden feltöltött háló geometriáját megkapja */
  probe: ((p: ArrayLike<number>, ix: ArrayLike<number>, model: M4 | null, inst: Float32Array | null) => void) | null = null;
  updateInst(m: Mesh, n = m.inst?.n ?? 0): void { const gl = this.gl; if (!m.inst) return; m.ball = null; m.inst.n = n; if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, m.inst.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.inst.data, 0, n * 20); }
  freeMesh(m: Mesh): void { for (const b of m.bufs) this.gl.deleteBuffer(b); this.gl.deleteVertexArray(m.vao); }
  dispose(s: Scene): void { for (const m of s.meshes) this.freeMesh(m); for (const t of s.pr) this.gl.deleteTexture(t); if (s.cube) this.gl.deleteTexture(s.cube); for (const f of s.onDispose) f(); s.meshes = []; }
  setBones(row: number, m: Float32Array): void { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.bones); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, BONES * 3, m.length / (BONES * 12), gl.RGBA, gl.FLOAT, m); }
  /** vászonból (Canvas2D) képernyő-textúra */
  canvasTex(c: HTMLCanvasElement | OffscreenCanvas, t?: WebGLTexture, mips = true): WebGLTexture { const gl = this.gl, x = t ?? gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c as HTMLCanvasElement); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (mips) gl.generateMipmap(gl.TEXTURE_2D); return x; }

  // ---------- fények és árnyékok ----------
  private lights(s: Scene): Light[] {
    const on = s.lights.filter((l) => l.on !== false).slice(0, this.q.lights); this.nL = on.length; let k = 0; this.LM = []; const sh: Light[] = [];
    on.forEach((l, i) => {
      const d = unit(sub(l.to, l.pos)), o = Math.cos(((l.outer ?? 40) * Math.PI) / 180), n = Math.cos(((l.inner ?? (l.outer ?? 40) * 0.6) * Math.PI) / 180); let idx = -1;
      if (l.shadow && k < 4) { idx = k++; const V = lookAt(l.pos, l.to, Math.abs(d[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0]), P = l.type === 'dir' ? ortho(l.extent ?? 30, l.extent ?? 30, 0.1, l.range ?? 100) : perspective((Math.min(150, (l.outer ?? 40) * 2 + 2) * Math.PI) / 180, 1, l.near ?? 0.3, l.range ?? 40); this.LM.push(mmul(P, V)); sh.push(l); }
      this.L0.set([...l.pos, l.type === 'spot' ? 0 : l.type === 'dir' ? 1 : 2], i * 4); this.L1.set([...mul(l.color, l.power), l.range ?? 40], i * 4); this.L2.set([...d, o], i * 4); this.L3.set([n, idx, l.soft ?? 2.2, l.size ?? 0.5], i * 4);
    }); return sh;
  }
  private bindInst(m: Mesh, p: Prog): void { p.i('uInst', m.inst ? 1 : 0).m4('uModel', m.model); if (!m.inst) this.gl.vertexAttrib4f(12, 1, 1, 1, m.row); }
  private geo(m: Mesh): void { const gl = this.gl; if (m.inst && !m.inst.n) return; gl.bindVertexArray(m.vao); if (m.inst) gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, m.inst.n); else gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); this.stats.draws++; this.stats.tris += m.tris * (m.inst?.n ?? 1); }
  private face(m: Mesh, p: Prog): void { if (!m.skin) return; const f = m.face, a = m.anat; p.v4('uF0', f?.[0] ?? 0, f?.[1] ?? 0, f?.[2] ?? 0, f?.[3] ?? 0).v4('uF1', f?.[4] ?? 0, f?.[5] ?? 0, f?.[6] ?? 0, f?.[7] ?? 0).v3('uEye', a?.eye ?? [0.03, 0, 0]).v3('uMouth', a?.mouth ?? [0, 0, 0]).tex('uBones', 9, this.gl.TEXTURE_2D, this.bones); }
  private shadows(s: Scene, sh: Light[], dyn = true): void {
    const gl = this.gl; this.shadowAlloc(this.q.shadow); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.viewport(0, 0, this.shadowSize, this.shadowSize); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3);
    sh.forEach((_, i) => { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.shadowTex, 0, i); gl.clear(gl.DEPTH_BUFFER_BIT); const F = frustum(this.LM[i]); for (const skin of [false, true]) { if (skin && !dyn) continue; const p = this.P[skin ? 'shS' : 'sh'].use().m4('uVP', this.LM[i]); for (const m of s.meshes) if (m.on && m.shadow && m.skin === skin && m.mat.kind !== KIND.glass && seen(F, m.ball, m.model)) { this.bindInst(m, p); this.face(m, p); this.geo(m); } } }); gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  // ---------- jelenet rajzolása ----------
  private scenePass(s: Scene, vp: M4, eye: V3, o: { cheap?: boolean; gi?: boolean; clip?: number; ao?: WebGLTexture | null; mirror?: WebGLTexture | null; w: number; h: number; t: number; noAmb?: boolean }): void {
    const gl = this.gl, F = frustum(vp);
    for (const pass of [0, 1]) for (const skin of [false, true]) {
      if (o.gi && skin) continue; const ms = s.meshes.filter((m) => m.on && !m.cast && m.skin === skin && (!o.gi || m.gi) && (o.clip === undefined || m.mirror) && (pass === 1) === (m.mat.kind === KIND.glass) && seen(F, m.ball, m.model)); if (!ms.length) continue;
      if (pass) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); }
      const p = this.P[o.cheap && !skin ? 'cheap' : skin ? 'mainS' : 'main'].use();
      p.m4('uVP', vp).v3('uCam', eye).f('uTime', o.t).f('uClip', o.clip ?? -100).i('uNL', this.nL).v4s('uL0', this.L0).v4s('uL1', this.L1).v4s('uL2', this.L2).v4s('uL3', this.L3).f('uShadowPx', 1 / this.shadowSize * (this.shadowSize / 1024)).v3('uAmb', s.amb).v4('uFog', ...s.fog).f('uEnvK', s.envK);
      this.LM.forEach((m, i) => p.m4(`uLM[${i}]`, m));
      p.tex('uDetail', 0, gl.TEXTURE_2D_ARRAY, this.detail).tex('uShadow', 1, gl.TEXTURE_2D_ARRAY, this.shadowTex).tex('uEnv', 2, gl.TEXTURE_CUBE_MAP, o.noAmb ? this.blackCube : s.cube ?? this.blackCube); for (let i = 0; i < 3; i++) p.tex('uPr' + i, 3 + i, gl.TEXTURE_3D, s.pr[i] ?? this.black3);
      p.tex('uAO', 6, gl.TEXTURE_2D, o.ao ?? this.white).i('uHasAO', o.ao ? 1 : 0).tex('uMirror', 7, gl.TEXTURE_2D, o.mirror ?? this.white).i('uHasMirror', o.mirror ? 1 : 0).v2('uPx', 1 / o.w, 1 / o.h).v3('uEnvPos', s.env.pos).v3('uEnvMin', s.env.min).v3('uEnvMax', s.env.max).v3('uPrMin', s.grid.min).v3('uPrSize', s.grid.size);
      for (const m of ms) {
        const a = m.mat; this.bindInst(m, p); this.face(m, p); p.v3('uBase', a.base).v3('uEmis', a.emis ?? [0, 0, 0]).v4('uPbr', a.rough, a.metal ?? 0, a.mirror ?? 0, a.clear ?? 0).v4('uDet', a.det ?? -1, a.ds ?? 1, a.dn ?? 0.5, a.da ?? 0.5).i('uKind', a.kind ?? 0).i('uTint', a.tint ?? 0).f('uAlpha', a.alpha ?? 1);
        const u = a.uv; p.v4('uTexR', u?.[0] ?? 0, u?.[1] ?? 0, u?.[2] ?? 1, u?.[3] ?? 1).tex('uTex', 8, gl.TEXTURE_2D, a.tex ?? this.white); this.geo(m);
      }
      if (pass) { gl.disable(gl.BLEND); gl.depthMask(true); }
    }
  }
  /** Közvetett fény: gömbharmonikus szondarács (két visszaverődés) és előszűrt tükröződési kockatérkép. */
  bake(s: Scene, bounces = 2): void {
    const gl = this.gl; this.materials(); for (const t of s.pr) gl.deleteTexture(t); s.pr = []; const sh = this.lights(s); this.shadows(s, sh, false);
    const R = 12, [nx, ny, nz] = s.grid.n, N = nx * ny * nz, fb = target(gl, R * 6, R, ['hdr'], { depth: 'rb' }), px = new Float32Array(R * 6 * R * 4), P = perspective(Math.PI / 2, 1, 0.05, s.far);
    const DIR: [V3, V3][] = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
    const fd = (u: number, v: number, f: number): V3 => (f === 0 ? [1, -v, -u] : f === 1 ? [-1, -v, u] : f === 2 ? [u, 1, v] : f === 3 ? [u, -1, -v] : f === 4 ? [u, -v, 1] : [-u, -v, -1]);
    const wts: { d: V3; w: number }[] = []; let W = 0; for (let y = 0; y < R; y++) for (let f = 0; f < 6; f++) for (let x = 0; x < R; x++) { const u = (2 * (x + 0.5)) / R - 1, v = (2 * (y + 0.5)) / R - 1, w = 1 / (1 + u * u + v * v) ** 1.5; wts.push({ d: unit(fd(u, v, f)), w }); W += w; }
    gl.enable(gl.DEPTH_TEST); gl.clearColor(...s.clear, 1);
    for (let b = 0; b < bounces; b++) {
      const A = [new Float32Array(N * 4), new Float32Array(N * 4), new Float32Array(N * 4)]; gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fb);
      for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let q = 0; q < nx; q++, i++) {
        const c = (a: number, n: number, m: number, z: number) => m + (n > 1 ? a / (n - 1) : 0.5) * z, e: V3 = [c(q, nx, s.grid.min[0], s.grid.size[0]), c(j, ny, s.grid.min[1], s.grid.size[1]), c(k, nz, s.grid.min[2], s.grid.size[2])];
        for (let a = 0; a < 3; a++) e[a] = Math.max(s.env.min[a] + 0.35, Math.min(s.env.max[a] - 0.35, e[a]));
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb.fb); gl.viewport(0, 0, R * 6, R); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        for (let f = 0; f < 6; f++) { gl.viewport(f * R, 0, R, R); this.scenePass(s, mmul(P, lookAt(e, add(e, DIR[f][0]), DIR[f][1])), e, { cheap: true, gi: true, w: R, h: R, t: 0, noAmb: true }); }
        gl.readPixels(0, 0, R * 6, R, gl.RGBA, gl.FLOAT, px); const c0 = [0, 0, 0], c1 = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        for (let z = 0; z < wts.length; z++) { const { d, w } = wts[z]; for (let h = 0; h < 3; h++) { const v = Math.min(px[z * 4 + h], 30) * w; c0[h] += v; for (let a = 0; a < 3; a++) c1[a][h] += v * d[a]; } }
        const K = 2 / W; // (3 · 2/3) / ΣW
        A[0].set([c0[0] / W, c0[1] / W, c0[2] / W, c1[0][0] * K], i * 4); A[1].set([c1[0][1] * K, c1[0][2] * K, c1[1][0] * K, c1[1][1] * K], i * 4); A[2].set([c1[1][2] * K, c1[2][0] * K, c1[2][1] * K, c1[2][2] * K], i * 4);
      }
      for (const t of s.pr) gl.deleteTexture(t); s.pr = A.map((a) => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, t); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, nx, ny, nz, 0, gl.RGBA, gl.FLOAT, a); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; });
    }
    fb.free(); this.bakeCube(s, DIR, P); s.baked = true;
  }
  private bakeCube(s: Scene, DIR: [V3, V3][], P: M4): void {
    const gl = this.gl, S = 128, mk = () => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 7, gl.RGBA16F, S, S); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; };
    const src = mk(), dst = mk(), f = gl.createFramebuffer()!, rb = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, S, S); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    if (s.cube) gl.deleteTexture(s.cube); s.cube = null; gl.viewport(0, 0, S, S);
    for (let i = 0; i < 6; i++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, src, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.scenePass(s, mmul(P, lookAt(s.env.pos, add(s.env.pos, DIR[i][0]), DIR[i][1])), s.env.pos, { cheap: true, w: S, h: S, t: 0, noAmb: false }); }
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, src); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, null); gl.disable(gl.DEPTH_TEST);
    for (let m = 0; m < 7; m++) { gl.viewport(0, 0, S >> m, S >> m); for (let i = 0; i < 6; i++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, dst, m); this.P.pref.use().tex('uSrc', 2, gl.TEXTURE_CUBE_MAP, src).i('uFace', i).f('uR', m / 6).f('uRes', S); quad(gl); } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteRenderbuffer(rb); gl.deleteTexture(src); s.cube = dst; gl.enable(gl.DEPTH_TEST);
  }
  resize(w: number, h: number): void {
    const gl = this.gl, q = this.q, k = `${w}x${h}/${q.msaa}/${q.ao}/${q.mirror}/${q.dof}`; if (k === this.key) return; this.key = k; this.w = w; this.h = h;
    for (const t of [this.hdr, this.pre, this.aoA, this.aoB, this.mir, this.dofT, ...this.bl]) t?.free(); this.ms?.free(); this.ms = this.pre = this.aoA = this.aoB = this.mir = this.dofT = null; this.bl = [];
    this.hdr = target(gl, w, h, ['hdr'], { depth: 'tex' }); if (q.msaa > 1) this.ms = msaaTarget(gl, w, h, Math.min(q.msaa, gl.getParameter(gl.MAX_SAMPLES) as number));
    const w2 = Math.max(2, w >> 1), h2 = Math.max(2, h >> 1); if (q.ao) { this.pre = target(gl, w2, h2, ['ldr'], { depth: 'tex', filter: gl.NEAREST }); this.aoA = target(gl, w2, h2, ['r8']); this.aoB = target(gl, w2, h2, ['r8']); }
    if (q.mirror) this.mir = target(gl, w2, h2, ['hdr'], { depth: 'rb', mips: true }); if (q.dof) this.dofT = target(gl, w, h, ['hdr']); for (let i = 1; i <= 6; i++) this.bl.push(target(gl, Math.max(2, w >> i), Math.max(2, h >> i), ['hdr']));
  }
  matrices(c: Camera, s?: Scene): { V: M4; P: M4; near: number; far: number } {
    const near = c.near ?? s?.near ?? 0.08, far = c.far ?? s?.far ?? 120, f = unit(sub(c.to, c.eye)); let up: V3 = [0, 1, 0]; if (c.roll) { const r = unit([-f[2], 0, f[0]]); up = [r[0] * Math.sin(c.roll), Math.cos(c.roll), r[2] * Math.sin(c.roll)]; }
    const P = perspective((c.fov * Math.PI) / 180, this.w / this.h, near, far), V = lookAt(c.eye, c.to, up); this.view = V; this.vp = mmul(P, V); return { V, P, near, far };
  }
  render(s: Scene, c: Camera, t: number): void {
    const gl = this.gl; this.frame++; this.stats.draws = this.stats.tris = 0; this.materials(); if (!s.baked) this.bake(s); const { V, P, near, far } = this.matrices(c, s), vp = mmul(P, V), H = this.hdr!;
    const sh = this.lights(s); if (s.shadowDirty || (s.dynamicShadows && this.frame % ((this.q.msaa > 2 ? 1 : this.q.msaa ? 2 : 4) * s.shadowStep) === 0)) { this.shadows(s, sh); s.shadowDirty = false; } gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    let mir: WebGLTexture | null = null;
    if (this.mir && s.mirrorY !== null) { const y = s.mirrorY, S = ident(); S[5] = -1; S[13] = 2 * y; gl.bindFramebuffer(gl.FRAMEBUFFER, this.mir.fb); gl.viewport(0, 0, this.mir.w, this.mir.h); gl.clearColor(...s.clear, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.scenePass(s, mmul(vp, S), [c.eye[0], 2 * y - c.eye[1], c.eye[2]], { cheap: true, clip: y + 0.002, w: this.mir.w, h: this.mir.h, t }); mir = this.mir.tex[0]; gl.bindTexture(gl.TEXTURE_2D, mir); gl.generateMipmap(gl.TEXTURE_2D); }
    let ao: WebGLTexture | null = null;
    if (this.pre) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.pre.fb); gl.viewport(0, 0, this.pre.w, this.pre.h); gl.clearColor(0.5, 0.5, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const F = frustum(vp); for (const skin of [false, true]) { const p = this.P[skin ? 'depthS' : 'depth'].use().m4('uVP', vp); for (const m of s.meshes) if (m.on && !m.cast && m.skin === skin && m.mat.kind !== KIND.glass && seen(F, m.ball, m.model)) { this.bindInst(m, p); this.face(m, p); this.geo(m); } }
      gl.disable(gl.DEPTH_TEST); const D = this.pre.depth as WebGLTexture, A = this.aoA!, B = this.aoB!; gl.bindFramebuffer(gl.FRAMEBUFFER, A.fb); this.P.ssao.use().tex('uD', 0, gl.TEXTURE_2D, D).tex('uN', 1, gl.TEXTURE_2D, this.pre.tex[0]).m4('uIP', invert(P)).m4('uP', P).m4('uV', V).v2('uPx', 1 / A.w, 1 / A.h).f('uRad', 0.45); quad(gl);
      for (const [f, to, x, y] of [[A, B, 1, 0], [B, A, 0, 1]] as const) { gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); this.P.aob.use().tex('uA', 0, gl.TEXTURE_2D, f.tex[0]).tex('uD', 1, gl.TEXTURE_2D, D).v2('uPx', 1 / A.w, 1 / A.h).v2('uDir', x, y).v2('uNF', near, far); quad(gl); } ao = A.tex[0]; gl.enable(gl.DEPTH_TEST);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms?.fb ?? H.fb); gl.viewport(0, 0, this.w, this.h); gl.clearColor(...s.clear, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.scenePass(s, vp, c.eye, { ao, mirror: mir, w: this.w, h: this.h, t }); this.resolve();
    this.post(c, { exp: s.exposure, bloom: s.bloom, vig: s.vig, near, far, t });
  }
  resolve(): void { const gl = this.gl; if (!this.ms) return; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hdr!.fb); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); }
  /** a földgömb is ezt a HDR-puffert használja */
  beginHdr(clear: V3): void { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms?.fb ?? this.hdr!.fb); gl.viewport(0, 0, this.w, this.h); gl.depthMask(true); gl.clearColor(...clear, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); }
  post(c: Camera, o: { exp: number; bloom: number; vig: number; near: number; far: number; t: number; grain?: number; tone?: number }): void {
    const gl = this.gl, H = this.hdr!; this.shown++; gl.disable(gl.DEPTH_TEST); let src = H.tex[0];
    if (this.dofT && c.aperture && c.focus) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.dofT.fb); gl.viewport(0, 0, this.w, this.h); this.P.dof.use().tex('uA', 0, gl.TEXTURE_2D, src).tex('uD', 1, gl.TEXTURE_2D, H.depth as WebGLTexture).v2('uPx', 1 / this.w, 1 / this.h).v2('uNF', o.near, o.far).f('uFocus', c.focus).f('uAp', c.aperture * this.h).f('uMax', this.h * 0.012); quad(gl); src = this.dofT.tex[0]; }
    if (this.q.bloom && o.bloom > 0) {
      let a = src, w = this.w, h = this.h; this.bl.forEach((t, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); this.P.down.use().tex('uA', 0, gl.TEXTURE_2D, a).v2('uPx', 1 / w, 1 / h).i('uFirst', i ? 0 : 1); quad(gl); a = t.tex[0]; w = t.w; h = t.h; });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.bl.length - 1; i > 0; i--) { const t = this.bl[i - 1], u = this.bl[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); this.P.up.use().tex('uA', 0, gl.TEXTURE_2D, u.tex[0]).v2('uPx', 1 / u.w, 1 / u.h).f('uK', 0.8); quad(gl); } gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    this.P.final.use().tex('uA', 0, gl.TEXTURE_2D, src).tex('uB', 1, gl.TEXTURE_2D, this.bl[0]?.tex[0] ?? this.white).f('uExp', o.exp).f('uBloom', this.q.bloom && this.bl.length ? 0.11 * o.bloom : 0).f('uTime', o.t % 10).f('uGrain', o.grain ?? 0.022).f('uTone', o.tone ?? 1).f('uVig', o.vig).f('uFade', this.fade).f('uFx', this.ms ? 0 : 1).v2('uPx', 1 / this.w, 1 / this.h); quad(gl); gl.enable(gl.DEPTH_TEST);
  }
}
/** példánymátrix írása a 20 lebegőpontos rekordba */
export function setInst(a: Float32Array, i: number, m: M4, tint: V3 = [1, 1, 1], tone = 0, tint2: V3 = [1, 1, 1], row = 0): void { const o = i * 20; for (let r = 0; r < 3; r++) { a[o + r * 4] = m[r]; a[o + r * 4 + 1] = m[4 + r]; a[o + r * 4 + 2] = m[8 + r]; a[o + r * 4 + 3] = m[12 + r]; } a.set([...tint, tone, ...tint2, row], o + 12); }
export const lookDist = (c: Camera, p: V3): number => { const f = unit(sub(c.to, c.eye)); return Math.max(0.1, dot(sub(p, c.eye), f)); };
export { len };
