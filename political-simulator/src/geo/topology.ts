/** Kvantált, közös élű topológia dekódolása (zigzag-varint, base64). Böngészőben és Node alatt is fut. */
import { GEO, type GeoRegion } from '../world/data.ts';

let cache: Float64Array[] | null = null;
export function arcs(): Float64Array[] {
  if (cache) return cache;
  const raw = atob(GEO.arcs), { scale: [sx, sy], translate: [tx, ty] } = GEO.transform;
  let o = 0;
  const vi = (): number => { let z = 0, m = 1, b: number; do { b = raw.charCodeAt(o++); z += (b & 127) * m; m *= 128; } while (b & 128); return z % 2 ? -(z + 1) / 2 : z / 2; };
  const n = vi(), out: Float64Array[] = [];
  for (let i = 0; i < n; i++) {
    const l = vi(), a = new Float64Array(l * 2); let x = 0, y = 0;
    for (let j = 0; j < l; j++) { x += vi(); y += vi(); a[2 * j] = x * sx + tx; a[2 * j + 1] = y * sy + ty; }
    out.push(a);
  }
  return (cache = out);
}
/** Gyűrű pontjai [lon, lat, lon, lat, …], záró pont nélkül. */
export function ring(ids: number[]): number[] {
  const A = arcs(), r: number[] = [];
  for (const id of ids) {
    const a = A[id < 0 ? ~id : id], n = a.length / 2;
    for (let k = 0; k < n - 1; k++) { const i = id < 0 ? n - 1 - k : k; r.push(a[2 * i], a[2 * i + 1]); }
  }
  return r;
}
export function ringArea(r: number[]): number {
  let s = 0; const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) s += (r[2 * j] * r[2 * i + 1] - r[2 * i] * r[2 * j + 1]);
  return s / 2;
}
export function ringCentroid(r: number[]): [number, number] {
  let x = 0, y = 0, s = 0; const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) { const c = r[2 * j] * r[2 * i + 1] - r[2 * i] * r[2 * j + 1]; s += c; x += (r[2 * j] + r[2 * i]) * c; y += (r[2 * j + 1] + r[2 * i + 1]) * c; }
  return Math.abs(s) < 1e-12 ? [r[0], r[1]] : [x / (3 * s), y / (3 * s)];
}
export function pointInRing(x: number, y: number, r: number[]): boolean {
  let c = false; const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) { const yi = r[2 * i + 1], yj = r[2 * j + 1]; if (yi > y !== yj > y && x < ((r[2 * j] - r[2 * i]) * (y - yi)) / (yj - yi) + r[2 * i]) c = !c; }
  return c;
}
export const regionsOf = (c: string): GeoRegion[] => GEO.regions.filter((r) => r.c === c);
/**
 * Négyzetkilométerben, közelítőleg. A fél négyzetkilométernél kisebb (vagy a térkép felbontásán egyetlen ponttá zsugorodó) terület nem nulla, hanem 1 km²: ez modellfeltevés,
 * a kerekítés legkisebb egysége. Nulla területből a népesség becslése nulla osztva nullával lenne (Vatikán, a Seychelle- és a Maldív-szigetek, Antigua és Barbuda, Venezuela egy-egy szigete).
 */
export function regionArea(g: GeoRegion): number {
  let s = 0;
  for (const poly of g.a) { const r = ring(poly[0]); const lat = ringCentroid(r)[1]; s += Math.abs(ringArea(r)) * 12364 * Math.cos((lat * Math.PI) / 180); }
  return Math.max(1, Math.round(s)); // kerekítve, hogy a kezdőállapot gépfüggetlen legyen
}
export function regionCenter(g: GeoRegion): [number, number] {
  let best: number[] = [], ba = -1;
  for (const poly of g.a) { const r = ring(poly[0]); const a = Math.abs(ringArea(r)); if (a > ba) { ba = a; best = r; } }
  return ringCentroid(best);
}
export function regionContains(g: GeoRegion, lon: number, lat: number): boolean {
  for (const poly of g.a) if (pointInRing(lon, lat, ring(poly[0])) && !poly.slice(1).some((h) => pointInRing(lon, lat, ring(h)))) return true;
  return false;
}
