/** Földfelszín: szárazföld, tenger, tavak, választókerületek; domborzat, éghajlat és a régiónkénti színtextúra. */
import { type GL, Prog, texture } from '../render/gl.ts';
import water from '../../data/geo/water.json' with { type: 'json' };
import { type Buf, surfaceBuf } from './buffers.ts';
import { type Earth, EarthBaker } from './earth.ts';
import type { Frame } from './frame.ts';
import { landPatch, Patch, sph } from './mesh.ts';
import { NREG, OEVK, rangeOf } from './pick.ts';
import { DH, DW, SURF_FS, SURF_VS } from './shaders.ts';

/** a Balaton partvonala közelítő pontokkal (a tólista 1:50 milliós vázlata itt túl durva) */
const BALATON = [17.24, 46.76, 17.31, 46.757, 17.43, 46.79, 17.5, 46.785, 17.62, 46.82, 17.7, 46.865, 17.75, 46.88, 17.83, 46.9, 17.89, 46.88, 17.9, 46.92, 17.89, 46.95, 17.95, 46.975, 17.98, 46.985, 18.02, 47.03, 18.04, 47.06, 18.11, 47.04, 18.16, 47.02, 18.17, 46.98, 18.05, 46.91, 17.95, 46.885, 17.9, 46.87, 17.88, 46.855, 17.77, 46.81, 17.69, 46.79, 17.64, 46.78, 17.55, 46.75, 17.49, 46.715, 17.38, 46.705, 17.31, 46.705, 17.25, 46.71];
/** a víztest tárolt, különbségkódolt pontsora fokban */
export const waterRing = (r: number[]): number[] => { const o: number[] = []; let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; o.push(x / water.scale, y / water.scale); } return o; };
export type Paint = (i: number, oevk: boolean) => [number, number, number] | null;

/** árnyalóváltozatok minőségi fokozatonként: 0 kevés mintavétel, zaj és felhőárnyék nélkül; 1 közepes; 2 teljes részlet */
const DEFS = [['LOW', 'OCT 1'], ['OCT 4'], ['OCT 6']];

export class Surface {
  private gl: GL; private progs: (Prog | null)[] = [null, null, null]; private baker: EarthBaker; private low: boolean; private earth!: Earth; private land!: Buf; sea!: Buf; private okm!: Buf; private lakes!: Buf;
  private data: WebGLTexture; private px = new Uint8Array(DW * DH * 4);
  constructor(gl: GL, tier: number) { this.gl = gl; this.low = !tier; this.prog(tier); this.baker = new EarthBaker(gl); this.data = texture(gl, DW, DH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, { data: this.px, filter: gl.NEAREST }); }
  get width(): number { return this.earth.width; }
  /** van-e beágyazott éjszakai felvétel */
  get lampPhoto(): boolean { return !!this.earth.lamp; }
  /** felvétel-e a felszín színe (különben eljárásos) */
  get photo(): boolean { return this.earth.photo; }
  private prog(k: number): Prog { return (this.progs[k] ??= new Prog(this.gl, 'felszín', SURF_VS, SURF_FS, DEFS[k])); }

  async textures(): Promise<void> { this.earth = await this.baker.run(this.low); }
  buildLand(): void { const L = landPatch(); this.land = surfaceBuf(this.gl, L.v, L.ix); }
  buildWater(): void {
    const v: number[] = [], ix: number[] = [], nx = 192, ny = 96;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v.push(...sph(-180 + (360 * i) / nx, -90 + (180 * j) / ny), -5);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1); }
    this.sea = surfaceBuf(this.gl, v, ix);
    const lk = new Patch(); for (const r of water.lakes as number[][]) { const q = waterRing(r); if (q[0] > 17 && q[0] < 18.4 && q[1] > 46.5 && q[1] < 47.2) continue; lk.add(q, [], -6); }
    lk.add(BALATON, [], -6); this.lakes = surfaceBuf(this.gl, lk.v, lk.ix);
  }
  buildDistricts(): void { const p = new Patch(0.5); OEVK.forEach((o, i) => { for (const g of o.geo) p.add(typeof g[0] === 'number' ? (g as number[]) : (g as unknown as number[][]).flat(), [], i); }); this.okm = surfaceBuf(this.gl, p.v, p.ix); }

  /** régiók (0…NREG−1) és körzetek (NREG+i) színének feltöltése; hamis, ha egyik szín sem változott */
  paint(f: Paint): boolean {
    let ch = false; const P = this.px;
    for (let i = 0; i < NREG + OEVK.length; i++) { const c = i < NREG ? f(i, false) : f(i - NREG, true), k = i * 4; for (let j = 0; j < 4; j++) { const v = c ? (j < 3 ? c[j] & 255 : 255) : 0; if (P[k + j] !== v) { P[k + j] = v; ch = true; } } }
    if (ch) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.data); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, DW, DH, gl.RGBA, gl.UNSIGNED_BYTE, P); } return ch;
  }

  draw(F: Frame, cloud: WebGLTexture | null, o: { sel: string | null; hover: [number, number]; oevk: boolean; dim: number }): void {
    const gl = this.gl, T = gl.TEXTURE_2D, E = this.earth, no: [number, number] = [-9, -9], dat = F.theme >= 0.5, sr = o.sel && (dat || F.map > 0.02) ? rangeOf(o.sel) : no;
    const S = this.prog(F.tier).use().m4('uVP', F.vp).v3('uEye', F.eye).v3('uSun', F.sun).tex('uCol', 0, T, E.col).tex('uGeo', 1, T, E.geo).tex('uCloud', 2, T, cloud).tex('uData', 3, T, this.data).tex('uLamp', 4, T, E.lamp)
      .f('uLod', F.lod).f('uTheme', F.theme).f('uTime', F.wave).f('uDet', F.det).f('uCl', cloud ? F.cl : 0).f('uNight', F.night).f('uMap', F.map).f('uAlt', F.alt).f('uImg', E.photo ? 1 : 0).f('uLampK', E.lamp ? 1.4 * F.lamps : 0).f('uDim', dat ? o.dim : 1 - 0.46 * F.map).v2('uDr', ...F.drift);
    const surf = (b: Buf, R: number, kind: number, hov: [number, number], sel: [number, number], off = 0): void => { S.f('uR', R).f('uKind', kind).f('uOff', off).v2('uHov', ...hov).v2('uSel', ...sel); gl.bindVertexArray(b.vao); gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0); };
    // a szárazföld előbb: a tenger takart képpontjait így nem kell kiszámolni
    const col = (t: WebGLTexture): void => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, t); };
    surf(this.land, 1, 1, o.oevk ? no : o.hover, sr); col(E.sea); surf(this.sea, 0.9992, 0, no, no);
    // a gömb domború, ezért a rásimuló rétegekhez elég a hátlapok elhagyása: mélységeltolás nélkül, pontosan a felszínen fekszenek
    gl.disable(gl.DEPTH_TEST); if (o.oevk && F.theme > 0.02) { col(E.col); surf(this.okm, 1, 1, o.hover, no, NREG); col(E.sea); } surf(this.lakes, 1, 0, no, no); gl.enable(gl.DEPTH_TEST);
  }
}
