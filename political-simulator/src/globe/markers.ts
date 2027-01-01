/** Pontszerű jelek: városi fények, városjelek, hírjelek (pings) és ívek (links). */
import { type GL, Prog } from '../render/gl.ts';
import type { V3 } from '../render/math.ts';
import { CITIES } from '../world/data.ts';
import { LOCAL } from '../local/data.ts';
import geoHu from '../../data/hu/telep-geo.json' with { type: 'json' };
import { type Buf, dotBuf } from './buffers.ts';
import type { Frame } from './frame.ts';
import { lampOf } from './light.ts';
import { sph } from './mesh.ts';
import { DOT_FS, DOT_VS, LAMP_FS, LAMP_VS } from './shaders.ts';

export interface Ping { lon: number; lat: number; color: V3; born: number; size?: number }
export interface Link { a: [number, number]; b: [number, number]; color: V3 }

/** Dokumentált települések fényei: a világ városai, Magyarországon minden település a KSH-népességgel (a fővárosi kerületek helyett Budapest egy pontként). */
function lampPoints(): [lon: number, lat: number, pop: number][] {
  const o: [number, number, number][] = CITIES.filter((c) => c[0] !== 'HUN' || c[5]).map((c) => [c[2], c[3], Math.max(5, c[4])]), G = geoHu as unknown as { scale: number; rows: number[][] };
  LOCAL.rows.forEach((r, i) => { const g = G.rows[i]; if (r.k !== 1 && r.p && g) o.push([g[0] / G.scale, g[1] / G.scale, r.p / 1000]); }); return o;
}

export class Markers {
  private gl: GL; private prog: Prog; private lamp: Prog; /** ennyi fény tartozik a világ városaihoz; a magyar települések utánuk jönnek, és csak közelebbről látszanak */ private world = 0; private night!: Buf; private cities!: Buf; private dyn: Buf;
  constructor(gl: GL) { this.gl = gl; this.prog = new Prog(gl, 'pont', DOT_VS, DOT_FS); this.lamp = new Prog(gl, 'városi fény', LAMP_VS, LAMP_FS); this.dyn = dotBuf(gl, new Float32Array(8)); }
  build(): void {
    this.world = CITIES.filter((c) => c[0] !== 'HUN' || c[5]).length; const L = lampPoints(), N = new Float32Array(L.length * 8), C = new Float32Array(CITIES.length * 8);
    CITIES.forEach((c, i) => {
      const q = sph(c[2], c[3]), s = Math.sqrt(Math.max(20, c[4]) / 1000);
      C.set([...q, c[5] ? 1 : 0.93, c[5] ? 0.93 : 0.92, c[5] ? 0.9 : 0.88, 1, c[5] ? 4.4 : 2.4 + Math.min(1.8, s)], i * 8);
    });
    L.forEach(([lon, lat, p], i) => { const [r, k] = lampOf(p), h = ((i * 7919) % 97) / 97; N.set([...sph(lon, lat), 1, 0.56 + 0.14 * h, 0.20 + 0.20 * h, k, r], i * 8); });
    this.night = dotBuf(this.gl, N); this.cities = dotBuf(this.gl, C);
  }

  /** városi fények a Föld éjszakai oldalán */
  drawLamps(F: Frame, cloud: WebGLTexture | null, dark: boolean, photo: boolean): void {
    const gl = this.gl; if (F.lamps < 0.02 || !dark) return; const km = F.h / (2 * F.alt * Math.tan(Math.PI / 12) * 6371);
    this.lamp.use().m4('uVP', F.vp).v2('uPx', 2 / F.w, 2 / F.h).v2('uDr', ...F.drift).v3('uEye', F.eye).v3('uSun', F.sun).f('uK', F.lamps * (photo ? 0.5 : 1)).f('uKm', km).f('uMin', 2.1 * F.px).f('uCl', cloud ? F.cl : 0).tex('uCloud', 2, gl.TEXTURE_2D, cloud);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.night.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, F.alt < 0.75 ? this.night.n : this.world); gl.enable(gl.DEPTH_TEST);
  }

  draw(F: Frame, pings: Ping[], links: Link[]): void {
    const gl = this.gl, { alt, px, t } = F; if (alt >= 0.42 && !pings.length && !links.length) return; const P = this.prog.use().m4('uVP', F.vp).v2('uPx', 2 / F.w, 2 / F.h).v3('uEye', F.eye).f('uR', 1);
    const dd = (b: Buf, n: number, mode: number, K: number): void => { P.f('uMode', mode).f('uK', K); gl.bindVertexArray(b.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); };
    if (alt < 0.42) { gl.disable(gl.DEPTH_TEST); dd(this.cities, Math.min(this.cities.n, alt < 0.2 ? this.cities.n : 1600), 1, px * Math.min(1, (0.42 - alt) * 6)); gl.enable(gl.DEPTH_TEST); }
    P.f('uR', 1.0012);
    const D: number[] = [];
    for (const p of pings) { const q = sph(p.lon, p.lat), a = ((t - p.born) % 3) / 3; D.push(...q, ...p.color, (1 - a) * Math.min(1, 9 - (t - p.born)), (6 + 26 * a) * (p.size ?? 1)); }
    for (const l of links) {
      const a = sph(...l.a), b = sph(...l.b), w = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))), m = Math.max(12, Math.ceil(w * 46)); if (w < 0.01) continue;
      for (let i = 0; i <= m; i++) {
        const u = (i + ((t * 0.7) % 1)) / (m + 1), s1 = Math.sin((1 - u) * w) / Math.sin(w), s2 = Math.sin(u * w) / Math.sin(w), h = 1 + 0.16 * w * Math.sin(Math.PI * u);
        D.push((a[0] * s1 + b[0] * s2) * h, (a[1] * s1 + b[1] * s2) * h, (a[2] * s1 + b[2] * s2) * h, ...l.color, 0.85 * Math.min(1, 6 * u, 6 * (1 - u)), 1.7);
      }
    }
    if (!D.length) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn.bufs[0]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(D), gl.DYNAMIC_DRAW); const np = pings.length, nl = D.length / 8 - np; if (np) dd(this.dyn, np, 2, px);
    if (nl) {
      const at = (o: number): void => { gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, o); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, o + 12); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, o + 28); };
      gl.bindVertexArray(this.dyn.vao); at(np * 32); dd(this.dyn, nl, 1, px); gl.bindBuffer(gl.ARRAY_BUFFER, this.dyn.bufs[0]); at(0);
    }
  }
}
