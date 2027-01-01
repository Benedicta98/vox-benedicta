/**
 * Választási térkép és körzetmozaik geometriája: tiszta számítás, a tévéműsor vászna és a választási központ SVG-je is ebből rajzol.
 * A távoli területek (például tengerentúli megyék, szigetcsoportok) külön keretben, saját méretarányban jelennek meg.
 */
import { ring } from '../geo/topology.ts';
import { GEO } from '../world/data.ts';
import { OEVK } from '../world/nation.ts';
import type { Nation } from '../world/types.ts';

export type Ring = [number, number][];
export interface GeoShape { /** körzet- vagy térségazonosító */ id: string; name: string; region: string; /** a hozzá tartozó választókerületek */ units: string[]; rings: Ring[]; cx: number; cy: number; inset: boolean }
export interface ElectGeo { w: number; h: number; /** magasság/szélesség a fő térképé */ mainH: number; shapes: GeoShape[]; insets: { x: number; y: number; s: number; name: string }[]; /** a körzetek tényleges határa látszik-e (különben térségek) */ exact: boolean; /** földrajzi pont helye a fő térképen */ at(lon: number, lat: number): [number, number] }

type Box = [number, number, number, number];
const boxOf = (rs: Ring[]): Box => { const b: Box = [1e9, 1e9, -1e9, -1e9]; for (const r of rs) for (const [x, y] of r) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
const join = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
const area = (b: Box): number => (b[2] - b[0]) * (b[3] - b[1]);
const gap = (a: Box, b: Box): number => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]) * Math.cos(((a[1] + a[3]) / 2) * Math.PI / 180), Math.max(0, a[1] - b[3], b[1] - a[3]));
const FAR = 3.5, W = 1000, INS = 150;

/** a topológia gyűrűje [lon, lat] párokként */
const pairs = (ids: number[]): Ring => { const r = ring(ids), o: Ring = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
const cache = new Map<string, ElectGeo>();
export function electGeo(n: Nation): ElectGeo {
  const key = `${n.id}|${n.cons.length}|${n.regions.length}`, hit = cache.get(key); if (hit) return hit;
  const exact = n.id === 'HUN' && n.cons.length === OEVK.rows.length, src: { id: string; name: string; region: string; units: string[]; rings: Ring[] }[] = [];
  if (exact) for (const o of OEVK.rows) src.push({ id: o.id, name: o.name, region: o.region, units: [o.id], rings: o.geo as Ring[] });
  else { const by = new Map(GEO.regions.map((g) => [g.id, g])); for (const r of n.regions) src.push({ id: r.id, name: r.name, region: r.id, units: n.cons.filter((c) => c.region === r.id).map((c) => c.id), rings: r.geo.flatMap((g) => (by.get(g)?.a ?? []).flatMap((poly) => poly.map(pairs))).filter((q) => q.length > 2) }); }
  const pop = new Map(n.regions.map((r) => [r.id, r.pop])), have = src.filter((s) => s.rings.length), first = [...have].sort((a, b) => (pop.get(b.region) ?? 0) - (pop.get(a.region) ?? 0))[0];
  if (!first) { const g: ElectGeo = { w: W, h: 1, mainH: 1, shapes: [], insets: [], exact: false, at: () => [0, 0] }; cache.set(key, g); return g; }
  // a dátumválasztón átnyúló területek a legnépesebb térség köré kerülnek
  const lon0 = first.rings[0][0][0], turn = (x: number): number => (x - lon0 > 180 ? x - 360 : x - lon0 < -180 ? x + 360 : x);
  const parts = have.map((s) => {
    // a térség fő tömbjétől távoli szigetek kimaradnak: a térség így is látszik, de nem nyomja össze a térképet
    const rs = s.rings.map((r) => r.map(([x, y]): [number, number] => [turn(x), y])).map((r) => ({ r, b: boxOf([r]) })).sort((a, b) => area(b.b) - area(a.b)), keep = [rs[0]], rest = rs.slice(1); let b = rs[0].b;
    for (let go = true; go;) { go = false; for (let i = rest.length - 1; i >= 0; i--) if (gap(b, rest[i].b) < FAR) { b = join(b, rest[i].b); keep.push(rest[i]); rest.splice(i, 1); go = true; } }
    return { s, rings: keep.map((k) => k.r), b, main: false };
  });
  const start = parts.find((p) => p.s === first)!; start.main = true; let box = start.b;
  for (let go = true; go;) { go = false; for (const p of parts) if (!p.main && gap(box, p.b) < FAR) { p.main = true; box = join(box, p.b); go = true; } }
  const place = (rings: Ring[], b: Box, x0: number, y0: number, w: number, h: number, pad = 0): { rings: Ring[]; cx: number; cy: number } => {
    const k = Math.cos(((b[1] + b[3]) / 2) * Math.PI / 180), bw = (b[2] - b[0]) * k || 1, bh = b[3] - b[1] || 1, z = Math.min((w - 2 * pad) / bw, (h - 2 * pad) / bh), ox = x0 + (w - bw * z) / 2, oy = y0 + (h - bh * z) / 2;
    const out = rings.map((r) => r.map(([x, y]): [number, number] => [ox + (x - b[0]) * k * z, oy + (b[3] - y) * z])), q = boxOf(out.slice(0, 1)); return { rings: out, cx: (q[0] + q[2]) / 2, cy: (q[1] + q[3]) / 2 };
  };
  const kx = Math.cos(((box[1] + box[3]) / 2) * Math.PI / 180), mainH = Math.max(260, Math.min(1500, (W * (box[3] - box[1])) / ((box[2] - box[0]) * kx || 1))), far = parts.filter((p) => !p.main), per = Math.floor(W / INS), insets: ElectGeo['insets'] = [];
  const shapes = parts.map((p): GeoShape => {
    if (p.main) return { id: p.s.id, name: p.s.name, region: p.s.region, units: p.s.units, ...place(p.rings, box, 0, 0, W, mainH), inset: false };
    const i = far.indexOf(p), x = (i % per) * INS, y = mainH + 24 + Math.floor(i / per) * (INS + 26); insets.push({ x, y, s: INS - 12, name: p.s.name });
    return { id: p.s.id, name: p.s.name, region: p.s.region, units: p.s.units, ...place(p.rings, p.b, x, y, INS - 12, INS - 12, 14), inset: true };
  });
  const g: ElectGeo = { w: W, h: mainH + (far.length ? 24 + Math.ceil(far.length / per) * (INS + 26) : 0), mainH, shapes, insets, exact, at: (lon, lat) => place([[[turn(lon), lat]]], box, 0, 0, W, mainH).rings[0][0] }; cache.set(key, g); return g;
}
export const ringPath = (rings: Ring[]): string => rings.map((r) => r.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + 'Z').join('');

export interface Tile { id: string; x: number; y: number }
export interface Mosaic { size: number; tiles: Tile[]; blocks: { region: string; name: string; x: number; y: number; w: number }[]; w: number; h: number; /** kiférnek-e a térségnevek */ named: boolean }
/** Körzetmozaik: minden körzet egy azonos méretű négyzet, térségenként csoportosítva. Nem földrajzi elrendezés. */
export function mosaic(groups: { region: string; name: string; ids: string[] }[], w: number, h: number, label = 14, charW = 6.2): Mosaic {
  const gs = groups.filter((g) => g.ids.length), lay = (s: number, label: number): Mosaic => {
    const tiles: Tile[] = [], blocks: Mosaic['blocks'] = [], gx = Math.max(8, s * 0.7), gy = Math.max(6, s * 0.5); let x = 0, y = 0, rowH = 0;
    for (const g of gs) {
      const cols = Math.max(1, Math.min(Math.floor(w / s), Math.ceil(Math.sqrt(g.ids.length * 1.9)))), rows = Math.ceil(g.ids.length / cols), bw = Math.min(w, Math.max(cols * s, label ? Math.min(g.name.length * charW, 110) : 0)), bh = rows * s + label;
      if (x > 0 && x + bw > w) { x = 0; y += rowH + gy; rowH = 0; }
      blocks.push({ region: g.region, name: g.name, x, y, w: bw }); g.ids.forEach((id, i) => tiles.push({ id, x: x + (i % cols) * s, y: y + label + Math.floor(i / cols) * s })); x += bw + gx; rowH = Math.max(rowH, bh);
    }
    return { size: s, tiles, blocks, w, h: y + rowH, named: label > 0 };
  };
  for (let s = 34; s > 4; s -= s > 14 ? 1 : 0.5) { const m = lay(s, label); if (m.h <= h && (s >= 6 || !label)) return m; if (label && s < 6) break; }
  // nagyon kis helyen a térségnevek maradnak ki, nem a körzetek
  for (let s = 20; s > 2; s -= 0.5) { const m = lay(s, 0); if (m.h <= h) return m; }
  return lay(2, 0);
}
