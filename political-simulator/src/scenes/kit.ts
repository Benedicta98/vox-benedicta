/** Újrahasznosítható berendezés: anyagok, székek, asztalok, oszlopok, ablakok, zászlók, mikrofonok. */
import { Geo } from '../render/geom.ts';
import { DET, KIND, type Mat, type Mesh, type Renderer, Scene } from '../render/pipeline.ts';
import { type M4, type V3, at, chain, hex, rotX, rotY, rotZ, scale, translate } from '../render/math.ts';

export const M = {
  walnut: { base: hex('#6a4023'), rough: 0.42, det: DET.wood, ds: 0.55, dn: 0.35, da: 0.95, clear: 0.35 } as Mat,
  darkwood: { base: hex('#3d2415'), rough: 0.38, det: DET.wood, ds: 0.7, dn: 0.35, da: 0.9, clear: 0.45 } as Mat,
  oak: { base: hex('#a9814f'), rough: 0.5, det: DET.wood, ds: 0.5, dn: 0.4, da: 0.85, clear: 0.2 } as Mat,
  brass: { base: hex('#c39a55'), rough: 0.3, metal: 1, det: DET.brushed, ds: 1.5, dn: 0.18, da: 0.2 } as Mat,
  gold: { base: hex('#d2a352'), rough: 0.36, metal: 1, det: DET.paint, ds: 3, dn: 0.25, da: 0.3 } as Mat,
  steel: { base: hex('#b9bcc0'), rough: 0.32, metal: 1, det: DET.brushed, ds: 1.2, dn: 0.2, da: 0.15 } as Mat,
  black: { base: hex('#1b1b1c'), rough: 0.45, det: DET.paint, ds: 4, dn: 0.3, da: 0.2 } as Mat,
  ivory: { base: hex('#e2d6bf'), rough: 0.82, det: DET.plaster, ds: 0.6, dn: 0.18, da: 0.22 } as Mat,
  white: { base: hex('#dedbd4'), rough: 0.7, det: DET.paint, ds: 1, dn: 0.15, da: 0.15 } as Mat,
  marble: { base: hex('#d9cdb8'), rough: 0.2, det: DET.marble, ds: 0.45, dn: 0.02, da: 0.9 } as Mat,
  redmarble: { base: hex('#7c3529'), rough: 0.17, det: DET.marble, ds: 0.6, dn: 0.02, da: 1.1, clear: 0.3 } as Mat,
  carpet: { base: hex('#5c1b1e'), rough: 0.98, det: DET.carpet, ds: 0.9, dn: 1, da: 1, kind: KIND.cloth } as Mat,
  carpetGrey: { base: hex('#3c3b3c'), rough: 0.97, det: DET.carpet, ds: 0.9, dn: 1, da: 0.9, kind: KIND.cloth } as Mat,
  leather: { base: hex('#4b1d17'), rough: 0.46, det: DET.leather, ds: 2.4, dn: 0.55, da: 0.6 } as Mat,
  leatherGreen: { base: hex('#1f3a2b'), rough: 0.46, det: DET.leather, ds: 2.4, dn: 0.55, da: 0.6 } as Mat,
  leatherBlack: { base: hex('#1d1a19'), rough: 0.42, det: DET.leather, ds: 2.4, dn: 0.5, da: 0.5 } as Mat,
  concrete: { base: hex('#8b8780'), rough: 0.86, det: DET.plaster, ds: 0.4, dn: 0.5, da: 0.9 } as Mat,
  stone: { base: hex('#bcae95'), rough: 0.85, det: DET.ashlar, ds: 0.25, dn: 0.7, da: 1 } as Mat,
  cobble: { base: hex('#77716a'), rough: 0.8, det: DET.cobble, ds: 0.6, dn: 0.8, da: 1 } as Mat,
  paper: { base: hex('#e9e6df'), rough: 0.9 } as Mat, glass: { base: hex('#20262a'), rough: 0.05, kind: KIND.glass, alpha: 0.12 } as Mat,
  leaf: { base: hex('#2f4a26'), rough: 0.55, da: 0.8, det: DET.paint, ds: 6, dn: 0.4 } as Mat,
};
export const tone = (m: Mat, c: string, o: Partial<Mat> = {}): Mat => ({ ...m, base: hex(c), ...o });
export const glow = (c: string, k: number): Mat => ({ base: [0.02, 0.02, 0.02], rough: 0.6, emis: hex(c).map((x) => x * k) as V3 });

/** Anyagonként gyűjtött geometria: kevés rajzolási hívás. */
export class Build {
  private g = new Map<Mat, Geo>(); readonly r: Renderer; readonly s: Scene; constructor(r: Renderer, s: Scene) { this.r = r; this.s = s; }
  m(mat: Mat): Geo { let x = this.g.get(mat); if (!x) this.g.set(mat, (x = new Geo())); return x; }
  /** nagy, a közvetett fényben is szereplő felület; a díszek kimaradnak a szondák felvételeiből */
  private big = new Map<Mat, Geo>(); w(mat: Mat): Geo { let x = this.big.get(mat); if (!x) this.big.set(mat, (x = new Geo())); return x; }
  put(mat: Mat, m: M4, f: (g: Geo) => void): this { this.m(mat).in(m, f); return this; }
  flush(o: { shadow?: boolean } = {}): Mesh[] { const out: Mesh[] = []; for (const [src, gi] of [[this.big, true], [this.g, false]] as const) { for (const [mat, g] of src) if (g.ix.length) out.push(this.r.mesh(g, mat, { ...o, gi })); src.clear(); } this.s.meshes.push(...out); return out; }
}

export function column(b: Build, x: number, y: number, z: number, h: number, r: number, shaft: Mat, trim: Mat, ry = 0): void {
  const m = at(x, y, z, ry); b.put(M.marble, m, (g) => g.box(r * 2.9, 0.16, r * 2.9, 0.012).in(translate(0, 0.16, 0), (q) => q.lathe([[r * 1.38, 0], [r * 1.42, 0.03], [r * 1.38, 0.08], [r * 1.18, 0.1], [r * 1.16, 0.13], [r * 1.24, 0.15], [r * 1.24, 0.19], [r * 1.02, 0.22]], 28)));
  const hs = h - 0.38 - r * 2.4; b.put(shaft, chain(m, translate(0, 0.38, 0)), (g) => g.lathe([[r, 0], [r * 1.01, hs * 0.33], [r * 0.95, hs * 0.7], [r * 0.86, hs]], 28));
  b.put(trim, chain(m, translate(0, 0.38 + hs, 0)), (g) => { // akantuszlevelek helyett stilizált, hajló levélsor
    const H = r * 2.4; g.lathe([[r * 0.93, 0], [r * 0.98, 0.02], [r * 0.93, 0.05], [r * 0.88, 0.06], [r * 0.95, H * 0.5], [r * 1.22, H * 0.82]], 24);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 8; i++) { const a = ((i + k * 0.5) / 8) * Math.PI * 2, h2 = H * (k ? 0.78 : 0.5); g.in(chain(rotY(a), translate(0, 0.06, r * 0.9)), (q) => { const w = r * 0.34, P = (t: number): [number, number] => [h2 * t, r * (0.05 + 0.3 * t ** 3)]; for (let j = 0; j < 5; j++) { const [y0, z0] = P(j / 5), [y1, z1] = P((j + 1) / 5), w0 = w * (1 - 0.5 * (j / 5) ** 2), w1 = w * (1 - 0.5 * ((j + 1) / 5) ** 2); q.quad([-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1]); } q.in(translate(0, h2, r * 0.35), (s) => s.sphere(w * 0.5, 8, w * 0.35)); }); }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.in(chain(translate(sx * r * 1.12, H * 0.8, sz * r * 1.12), rotY(Math.atan2(sx, sz)), rotX(Math.PI / 2)), (q) => q.in(rotZ(0), (s) => s.cyl(r * 0.26, r * 0.22, 14, 0.01)));
    g.in(translate(0, H * 0.86, 0), (q) => q.box(r * 2.75, H * 0.14, r * 2.75, 0.015)); });
}
/** képviselői karosszék: párnázott ülés és támla, kárpitgombok, fakeret */
export function armchair(up: Mat, frame: Mat): [Geo, Mat][] {
  const a = new Geo(), f = new Geo();
  a.in(translate(0, 0.34, 0.01), (g) => g.box(0.5, 0.13, 0.5, 0.05)); a.in(chain(translate(0, 0.46, 0.2), rotX(0.16)), (g) => g.box(0.5, 0.62, 0.11, 0.05)); a.in(chain(translate(0, 0.98, 0.29), rotX(0.16)), (g) => g.box(0.36, 0.15, 0.09, 0.04));
  for (const s of [-1, 1]) { a.in(translate(s * 0.275, 0.6, -0.02), (g) => g.box(0.075, 0.05, 0.36, 0.022)); f.in(translate(s * 0.275, 0.0, -0.18), (g) => g.box(0.05, 0.6, 0.05, 0.01)); f.in(translate(s * 0.275, 0.0, 0.2), (g) => g.box(0.05, 0.62, 0.05, 0.01)); f.in(translate(s * 0.275, 0.24, 0.01), (g) => g.box(0.035, 0.05, 0.36, 0.006)); }
  f.in(translate(0, 0.27, -0.2), (g) => g.box(0.52, 0.07, 0.035, 0.006)); f.in(chain(translate(0, 0.44, 0.27), rotX(0.16)), (g) => g.box(0.54, 0.7, 0.03, 0.01)); return [[a, up], [f, frame]];
}
/** egylábú forgószék stúdióba, tárgyalóba */
export function swivel(up: Mat): [Geo, Mat][] {
  const a = new Geo(), f = new Geo(); a.in(translate(0, 0.42, 0), (g) => g.box(0.52, 0.09, 0.5, 0.042)); a.in(chain(translate(0, 0.5, 0.23), rotX(0.14)), (g) => g.box(0.48, 0.56, 0.075, 0.036)); for (const s of [-1, 1]) { f.in(translate(s * 0.29, 0.63, 0), (g) => g.box(0.055, 0.03, 0.27, 0.012)); f.tube([[s * 0.24, 0.45, 0.02], [s * 0.3, 0.47, 0.02], [s * 0.29, 0.63, 0.02]], 0.012); }
  f.cyl(0.03, 0.42, 16); f.in(translate(0, 0.3, 0), (g) => g.cyl(0.045, 0.1, 16)); for (let i = 0; i < 5; i++) { const a2 = (i / 5) * Math.PI * 2; f.in(rotY(a2), (g) => g.tube([[0, 0.085, 0], [0, 0.075, 0.16], [0, 0.05, 0.3]], (t) => 0.02 - 0.007 * t).in(translate(0, 0.028, 0.3), (q) => q.sphere(0.028, 12))); } return [[a, up], [f, M.steel]];
}
export function gooseneck(b: Build, m: M4, h = 0.36, bend = 0.16): void {
  b.put(M.black, m, (g) => { g.cyl(0.045, 0.02, 20); const p: V3[] = []; for (let i = 0; i <= 12; i++) { const t = i / 12; p.push([0, 0.02 + h * Math.sin(t * 1.35) / Math.sin(1.35), -bend * t * t]); } g.tube(p, 0.0042, 8); const e = p[12]; g.in(chain(translate(e[0], e[1], e[2]), rotX(-1.05)), (q) => q.in(translate(0, 0, 0), (s) => s.lathe([[0.004, -0.01], [0.009, 0], [0.0105, 0.02], [0.0105, 0.055], [0.007, 0.066], [0, 0.068]], 14))); });
  b.put(glow('#ff3b28', 6), m, (g) => { g.in(translate(0, 0.021, 0.028), (q) => q.cyl(0.005, 0.003, 10, 0.001)); });
}
/** rúdon lógó, redőzött zászló; sávok: szín és arány, vízszintes vagy függőleges */
export interface Flag { bands: string[]; vertical?: boolean }
export const FLAGS: Record<string, Flag> = { HUN: { bands: ['#c8102e', '#f4f1ea', '#2f6b3f'] }, DEU: { bands: ['#111111', '#c1121f', '#f2b705'] }, FRA: { bands: ['#1f3a8a', '#f4f1ea', '#c8102e'], vertical: true }, ITA: { bands: ['#0b7a3b', '#f4f1ea', '#c8102e'], vertical: true }, POL: { bands: ['#f4f1ea', '#c8102e'] }, AUT: { bands: ['#c8102e', '#f4f1ea', '#c8102e'] }, NLD: { bands: ['#a91f32', '#f4f1ea', '#1e4785'] }, BEL: { bands: ['#111111', '#f2c80f', '#d11a2a'], vertical: true }, IRL: { bands: ['#169b62', '#f4f1ea', '#ff883e'], vertical: true }, ROU: { bands: ['#14387f', '#f2c80f', '#c8102e'], vertical: true }, BGR: { bands: ['#f4f1ea', '#00966e', '#d62612'] }, LTU: { bands: ['#f2b705', '#006a44', '#c1272d'] }, EST: { bands: ['#1d6fb8', '#111111', '#f4f1ea'] }, LVA: { bands: ['#8a2432', '#8a2432', '#f4f1ea', '#8a2432', '#8a2432'] }, LUX: { bands: ['#d8222e', '#f4f1ea', '#2f9fd8'] }, UKR: { bands: ['#1f5fb0', '#f2c80f'] }, RUS: { bands: ['#f4f1ea', '#1f3f94', '#c8102e'] } };
export function flagpole(b: Build, x: number, y: number, z: number, ry: number, f: Flag, h = 2.7): void {
  const m = at(x, y, z, ry); b.put(M.brass, m, (g) => { g.lathe([[0, 0], [0.19, 0], [0.19, 0.03], [0.06, 0.07], [0.024, 0.12]], 24).in(translate(0, 0.1, 0), (q) => q.cyl(0.016, h, 12)).in(translate(0, h + 0.12, 0), (q) => q.lathe([[0.016, 0], [0.034, 0.03], [0.03, 0.06], [0, 0.17]], 16)); });
  const N = f.bands.length, W = 1.5, H = 1.0; f.bands.forEach((c, i) => { const mat = tone(CLOTH, c); b.put(mat, m, (g) => {
    const U = 26, Vn = 14, i0 = g.count; for (let v = 0; v <= Vn; v++) for (let u = 0; u <= U; u++) { const s = u / U, t = v / Vn, band = (i + (f.vertical ? s : t)) / N, along = f.vertical ? band : s, down = f.vertical ? t : band; // redőkben lelógó anyag: a hossz a rúd köré gyűrődik
      const drop = along * W, fold = Math.sin(drop * 15) * 0.055 * (0.3 + along) + Math.sin(drop * 6 + 1) * 0.03, out = 0.03 + 0.16 * along + 0.03 * Math.sin(drop * 9), py = h - 0.02 - down * H * 0.93 - drop * 0.86, nz = Math.cos(drop * 15), nx = 0.45 + 0.3 * Math.sin(drop * 9); g.v([out, py, fold], [nx, 0.12, nz * 0.9], drop, down * H); }
    for (let v = 0; v < Vn; v++) for (let u = 0; u < U; u++) { const o = i0 + v * (U + 1) + u; g.tri(o, o + 1, o + U + 2).tri(o, o + U + 2, o + U + 1); } }); });
}
const CLOTH: Mat = { base: [1, 1, 1], rough: 0.7, det: DET.fabric, ds: 1.4, dn: 0.35, da: 0.35, kind: KIND.cloth };
export { CLOTH, Geo, Scene, DET, KIND, at, chain, hex, rotX, rotY, rotZ, scale, translate };
export type { Mat, Mesh, Renderer, M4, V3 };

/** Vászontextúrára rajzolt képernyő a jelenetben. */
export class Screen {
  readonly c: HTMLCanvasElement; readonly x: CanvasRenderingContext2D; tex: WebGLTexture; private r: Renderer; constructor(r: Renderer, w: number, h: number) { this.r = r; this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h; this.x = this.c.getContext('2d')!; this.x.fillStyle = '#101114'; this.x.fillRect(0, 0, w, h); this.tex = r.canvasTex(this.c); }
  push(): void { this.r.canvasTex(this.c, this.tex); }
}
export const screenMat = (tex: WebGLTexture, k = 1.5): Mat => ({ base: [0.01, 0.01, 0.01], rough: 0.25, kind: KIND.screen, tex, emis: [k, k, k] });
/** 0..1 UV-jű síklap képernyőhöz vagy nyomathoz, középpontosan, +z felé nézve */
export function panel(w: number, h: number, curve = 0, seg = 1): Geo { const g = new Geo(), n = curve ? Math.max(8, seg) : 1; const i0 = 0; for (let i = 0; i <= n; i++) { const t = i / n - 0.5, a = curve ? (t * w) / curve : 0, x = curve ? Math.sin(a) * curve : t * w, z = curve ? curve - Math.cos(a) * curve : 0; for (const j of [0, 1]) g.v([x, (j - 0.5) * h, z], curve ? [-Math.sin(a), 0, Math.cos(a)] : [0, 0, 1], i / n, j); } for (let i = 0; i < n; i++) g.tri(i0 + 2 * i, i0 + 2 * i + 2, i0 + 2 * i + 3).tri(i0 + 2 * i, i0 + 2 * i + 3, i0 + 2 * i + 1); return g; }
