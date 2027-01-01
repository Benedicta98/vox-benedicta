/**
 * A Föld textúrái. Az alap eljárásos: a beágyazott magasságmodellből, a partvonalakból, a szélességből és kézzel megadott éghajlati foltokból a videókártya egyszer kiszámolja.
 * Ha a data/geo mappában van earth-day.webp, earth-night.webp vagy earth-height.png, a build azokat ágyazza be (tools/data/earth.mjs), és az eljárásos kép helyére lépnek.
 * A képek bájtokból, Blobon át bomlanak ki: file:// alatt az <img> képfájl nem használható textúrának.
 */
import { type GL, Prog, quad, QUAD_VS, texture } from '../render/gl.ts';
import { ring } from '../geo/topology.ts';
import { GEO } from '../world/data.ts';
import { day, height, night } from './earth-assets.ts';
import { COAST_FS, COLOR_BAKE, GEO_BAKE } from './shaders.ts';

export const EW = 2048, EH = 1024;
/** száraz (+) és csapadékos (−) térségek: lon, lat, sugár lon, sugár lat, erő */
const DRY: number[][] = [
  [5, 23, 26, 8, 1.2], [26, 22, 12, 9, 1.1], [47, 23, 12, 9, 1.1], [58, 32, 9, 6, 0.8], [62, 42, 12, 5, 0.7], [71, 27, 5, 4, 0.6], [84, 40, 9, 4, 1], [103, 42, 12, 4.5, 0.85], [132, -25, 15, 8, 0.95], [21, -24, 6, 6, 0.7], [14, -23, 3, 7, 0.8],
  [-70, -23, 2.4, 9, 0.9], [-69, -46, 4, 7, 0.55], [-112, 34, 8, 6, 0.8], [-104, 27, 5, 4, 0.6], [-108, 41, 7, 5, 0.4], [45, 6, 6, 6, 0.6], [-4, 40, 5, 3, 0.25], [34, 39, 6, 2.5, 0.25], [-62, -4, 13, 8, -0.8], [22, 0, 10, 6, -0.8], [110, 0, 18, 8, -0.8],
  [96, 24, 6, 6, -0.4], [78, 18, 6, 8, 0.12], [141, -5, 9, 5, -0.7], [-84, 12, 8, 6, -0.5], [8, 51, 14, 6, 0.1], [20.5, 47, 3, 1.6, 0.2], [30, 49, 12, 4, 0.22], [27, 44.3, 4, 1.2, 0.2], [-80, 38, 12, 9, -0.3], [115, 28, 9, 7, -0.35], [138, 36, 7, 6, -0.4],
  [87, 33.5, 11, 3.6, 0.55], [-67, -19, 3, 5, 0.4], [-99, 40, 6, 9, 0.25],
];

/** beágyazott (data URL) kép kibontása nyers képponttá */
export async function decode(url: string): Promise<ImageBitmap> {
  const i = url.indexOf(','), b = atob(url.slice(i + 1)), a = new Uint8Array(b.length); for (let k = 0; k < a.length; k++) a[k] = b.charCodeAt(k);
  return createImageBitmap(new Blob([a], { type: url.slice(5, url.indexOf(';')) }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
function upload(gl: GL, src: TexImageSource, internal: number, format: number, mips = false): WebGLTexture {
  const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, format, gl.UNSIGNED_BYTE, src); wrap(gl, mips); if (mips) gl.generateMipmap(gl.TEXTURE_2D); return t;
}
/** kelet–nyugat irányban körbeérő, észak–dél irányban záródó textúra; ahol lehet, irányfüggő szűréssel */
function wrap(gl: GL, mips: boolean, aniso = mips): void {
  const T = gl.TEXTURE_2D; gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  const x = aniso ? gl.getExtension('EXT_texture_filter_anisotropic') : null; if (x) gl.texParameterf(T, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
}
/** egy menet egy új textúrába; mips esetén a részletszintek is elkészülnek */
export function bake(gl: GL, P: Prog, w: number, h: number, internal: number, set: (p: Prog) => void, mips: boolean, aniso = mips): WebGLTexture {
  const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1, internal, w, h); wrap(gl, mips, aniso);
  const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  set(P.use()); quad(gl); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); if (mips) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); } return t;
}
/** szárazföldmaszk a partvonalakból */
function landMask(): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = EW; c.height = EH; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, EW, EH); g.fillStyle = '#fff'; g.beginPath();
  for (const r of GEO.regions) for (const poly of r.a) for (const q of poly) { const p = ring(q); for (let i = 0; i < p.length; i += 2) { const x = ((p[i] + 180) / 360) * EW, y = ((90 - p[i + 1]) / 180) * EH; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); }
  g.fill('evenodd'); g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke(); return c;
}
function dryGrid(): { d: Uint8Array; w: number; h: number } {
  const w = 180, h = 90, d = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const lon = -180 + ((i + 0.5) / w) * 360, lat = 90 - ((j + 0.5) / h) * 180; let a = 0; for (const [x, y, sx, sy, k] of DRY) { const q = ((lon - x) / sx) ** 2 + ((lat - y) / sy) ** 2; if (q < 12) a += k * Math.exp(-q * 0.75); }
    d[j * w + i] = Math.max(0, Math.min(255, Math.round(((a + 1.2) / 3) * 255)));
  }
  return { d, w, h };
}

export interface Earth { /** sRGB szín, alfa: keskeny partsáv */ col: WebGLTexture; /** a tenger saját színképe (felvételnél külön, a szárazföld partsávja nélkül; különben ugyanaz, mint a col) */ sea: WebGLTexture; /** magasság, lejtő, parttávolság */ geo: WebGLTexture; /** éjszakai fények felvétele, ha van */ lamp: WebGLTexture | null; /** valódi felvétel-e a szín */ photo: boolean; /** a színkép szélessége */ width: number }
export class EarthBaker {
  private gl: GL; private P: Record<'coast' | 'geo' | 'col', Prog>;
  constructor(gl: GL) { this.gl = gl; this.P = { coast: new Prog(gl, 'part', QUAD_VS, COAST_FS), geo: new Prog(gl, 'domborzat', QUAD_VS, GEO_BAKE), col: new Prog(gl, 'éghajlat', QUAD_VS, COLOR_BAKE) }; }
  /** `low`: alacsony minőségnél elég a magasságmodell saját felbontása */
  async run(low: boolean): Promise<Earth> {
    const gl = this.gl, T = gl.TEXTURE_2D, get = (u: string | null): Promise<ImageBitmap | null> => (u ? decode(u).catch(() => null) : Promise.resolve(null)), [H, D, N] = await Promise.all([decode(height), get(day), get(night)]);
    const hT = upload(gl, H, gl.R8, gl.RED), mask = upload(gl, landMask(), gl.RG8, gl.RG, true), dg = dryGrid(); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); const dry = texture(gl, dg.w, dg.h, gl.R8, gl.RED, gl.UNSIGNED_BYTE, { data: dg.d }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const c1 = bake(gl, this.P.coast, 1440, 720, gl.RG8, (p) => p.tex('uA', 0, T, mask).v2('uDir', 1, 0), true), coast = bake(gl, this.P.coast, 1440, 720, gl.RG8, (p) => p.tex('uA', 0, T, c1).v2('uDir', 0, 1), false);
    const max = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) as number), gw = Math.min(max, Math.max(low ? 1440 : EW, H.width)), cw = D ? Math.min(low ? 2048 : max, D.width) : low ? 1440 : EW, dT = D ? upload(gl, D, gl.SRGB8_ALPHA8, gl.RGBA, D.width > cw) : dry;
    const geo = bake(gl, this.P.geo, gw, gw / 2, gl.RGBA8, (p) => p.tex('uH', 0, T, hT).tex('uCoast', 1, T, coast), true);
    const paint = (w: number, img: number): WebGLTexture => bake(gl, this.P.col, w, w / 2, gl.SRGB8_ALPHA8, (p) => p.tex('uH', 0, T, hT).tex('uCoast', 1, T, coast).tex('uDry', 2, T, dry).tex('uDay', 3, T, dT).f('uImg', img), true), col = paint(cw, D ? 1 : 0), sea = D ? paint(cw, 2) : col;
    const lamp = N ? upload(gl, N, gl.R8, gl.RED, true) : null; for (const t of new Set([hT, mask, dry, c1, coast, dT])) gl.deleteTexture(t); for (const p of Object.values(this.P)) gl.deleteProgram(p.p); H.close(); D?.close(); N?.close(); return { col, sea, geo, lamp, photo: !!D, width: cw };
  }
}
