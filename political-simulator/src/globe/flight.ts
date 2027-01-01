/**
 * Repülés két földgömbnézet között: hátrál, átér, leereszkedik. A pálya a nagyítás és az eltolás együttes, legrövidebb „látott” útja
 * (van Wijk és Nuij, 2003), a látószögből számolt látómező-szélességgel; tiszta számítás, rajzolás nélkül.
 */
import { RAD } from './mesh.ts';
import { wrap } from './light.ts';
import type { GlobeView } from './camera.ts';

export interface Flight { /** időtartam másodpercben */ ms: number; /** az út „látott” hossza: e fölött érdemes repülni, alatta a szokásos csillapított mozgás elég */ len: number; at: (k: number) => GlobeView }
const RHO = 1.35, WIDE = 0.536, FAR = 5.0;
const ease = (k: number): number => k * k * k * (k * (6 * k - 15) + 10);

export function planFlight(from: GlobeView, b: GlobeView): Flight {
  const a = { ...from }; // a pálya számítás közben a nézetet írja: a kiindulópont másolat
  const dl = wrap(b.lon - a.lon), dp = b.lat - a.lat, u1 = Math.hypot(dl * Math.cos(((a.lat + b.lat) / 2) * RAD), dp) * RAD, w0 = (a.dist - 1) * WIDE, w1 = (b.dist - 1) * WIDE, q = RHO * RHO;
  let S: number, pos: (s: number) => [number, number];
  if (u1 < 1e-4) { const d = w1 < w0 ? -1 : 1; S = Math.abs(Math.log(w1 / w0)) / RHO; pos = (s) => [S ? s / S : 1, w0 * Math.exp(d * RHO * s)]; }
  else {
    const f = (w: number, sg: number): number => { const B = (w1 * w1 - w0 * w0 + sg * q * q * u1 * u1) / (2 * w * q * u1); return Math.log(Math.sqrt(B * B + 1) - B); }, r0 = f(w0, 1), r1 = f(w1, -1);
    S = (r1 - r0) / RHO; pos = (s) => [((w0 / q) * (Math.cosh(r0) * Math.tanh(RHO * s + r0) - Math.sinh(r0))) / u1, (w0 * Math.cosh(r0)) / Math.cosh(RHO * s + r0)];
  }
  return { ms: Math.max(0.6, Math.min(3.4, 0.5 + 0.5 * S)), len: S, at: (k) => { if (k >= 1) return { lon: a.lon + dl, lat: b.lat, dist: b.dist }; const [u, w] = pos(S * ease(Math.max(0, k))); return { lon: a.lon + dl * u, lat: a.lat + dp * u, dist: Math.min(FAR, 1 + w / WIDE) }; } };
}
