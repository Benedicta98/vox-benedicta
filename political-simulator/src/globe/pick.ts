/** Földrajzi hely → régió vagy országgyűlési körzet. */
import { pointInRing, ring } from '../geo/topology.ts';
import { GEO } from '../world/data.ts';
import oevk from '../../data/hu/oevk.json' with { type: 'json' };

export const NREG = GEO.regions.length;
export const OEVK = oevk.rows as unknown as { id: string; region: string; no: number; name: string; seat: string; lon: number; lat: number; geo: number[][] }[];

const ranges = new Map<string, [number, number]>();
/** egy ország régióinak sorszámtartománya */
export function rangeOf(c: string): [number, number] { if (!ranges.size) GEO.regions.forEach((r, i) => { const q = ranges.get(r.c); if (q) q[1] = i; else ranges.set(r.c, [i, i]); }); return ranges.get(c) ?? [-9, -9]; }
let boxes: { r: number[]; h: number[][]; b: [number, number, number, number]; i: number }[] | null = null;
export function regionAt(lon: number, lat: number): number { if (!boxes) { boxes = []; GEO.regions.forEach((g, i) => { for (const poly of g.a) { const r = ring(poly[0]); let a = 999, b = -999, c = 99, d = -99; for (let k = 0; k < r.length; k += 2) { a = Math.min(a, r[k]); b = Math.max(b, r[k]); c = Math.min(c, r[k + 1]); d = Math.max(d, r[k + 1]); } boxes!.push({ r, h: poly.slice(1).map((x) => ring(x)), b: [a, b, c, d], i }); } }); } for (const q of boxes) if (lon >= q.b[0] && lon <= q.b[1] && lat >= q.b[2] && lat <= q.b[3] && pointInRing(lon, lat, q.r) && !q.h.some((h) => pointInRing(lon, lat, h))) return q.i; return -1; }
export function oevkAt(lon: number, lat: number): number { return OEVK.findIndex((o) => o.geo.some((g) => pointInRing(lon, lat, typeof g[0] === 'number' ? (g as number[]) : (g as unknown as number[][]).flat()))); }
