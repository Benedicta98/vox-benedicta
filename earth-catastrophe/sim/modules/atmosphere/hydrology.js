// Drainage network of the land surface, derived once from the relief and the river lines.
//
// A priority-flood from the coasts inwards gives every land cell the neighbour it drains to
// (pits are filled on the way); the mapped rivers are carved into the relief first, so the
// big rivers follow their real courses. From the runoff normals follow the mean monthly
// discharge of every cell and the discharge its banks can hold.

import { climatology } from './climatology.js';
import { clamp, haversineKm } from '../../core/geo.js';
import { dlog10, dpow } from '../../core/dmath.js';

export const FLOOD_ID = 'atmosphere.flood';
/** Share of the water stored in a cell that moves on to the next cell per day. */
export const ROUTE_K = 0.6;

/** Small binary heap of (key, value) with a total order. */
class Heap {
  constructor() { this.k = []; this.v = []; }
  less(a, b) { return this.k[a] < this.k[b] || (this.k[a] === this.k[b] && this.v[a] < this.v[b]); }
  swap(a, b) { const k = this.k[a], v = this.v[a]; this.k[a] = this.k[b]; this.v[a] = this.v[b]; this.k[b] = k; this.v[b] = v; }
  push(k, v) {
    let i = this.k.length;
    this.k.push(k); this.v.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (!this.less(i, p)) break; this.swap(i, p); i = p; }
  }
  pop() {
    const v = this.v[0], n = this.k.length - 1;
    this.swap(0, n); this.k.pop(); this.v.pop();
    let i = 0;
    for (;;) {
      let m = i; const l = 2 * i + 1, r = l + 1;
      if (l < n && this.less(l, m)) m = l;
      if (r < n && this.less(r, m)) m = r;
      if (m === i) break;
      this.swap(i, m); i = m;
    }
    return v;
  }
}

function build(world) {
  const C = climatology(world), grid = world.grid, L = world.layers, n = grid.size;
  const cells = C.cells, nl = cells.length;
  const idx = new Int32Array(n).fill(-1);
  for (let k = 0; k < nl; k++) idx[cells[k]] = k;

  // relief with the rivers carved in
  const z = new Float64Array(n);
  for (let i = 0; i < n; i++) z[i] = L.elevation[i];
  const carved = new Uint8Array(n);
  for (const rv of world.rivers) {
    const pts = rv.points, keep = rv.rank <= 1 ? 0.25 : 0.4;
    for (let k = 0; k + 1 < pts.length; k++) {
      const [la, lo] = pts[k], [lb, lp] = pts[k + 1];
      if (Math.abs(lp - lo) > 180) continue;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(lb - la), Math.abs(lp - lo)) / 0.3));
      for (let q = 0; q <= steps; q++) {
        const i = grid.index(la + ((lb - la) * q) / steps, lo + ((lp - lo) * q) / steps);
        if (!carved[i]) { carved[i] = 1; if (z[i] > 0) z[i] *= keep; }
      }
    }
  }

  // The Casiquiare links the Orinoco with the Rio Negro on the map; the watershed runs across it.
  grid.forCellsWithin(2.6, -66.4, 260, (i) => { z[i] = Math.max(z[i], 140); });

  const down = new Int32Array(nl).fill(-1);      // land index of the next cell, -1 = sea
  const order = new Int32Array(nl);              // coast → headwaters
  const seen = new Uint8Array(n), heap = new Heap(), lvl = new Float64Array(n);
  for (let i = 0; i < n; i++) if (!C.land[i]) { seen[i] = 1; }
  for (let k = 0; k < nl; k++) {
    let coast = false;
    grid.forNeighbors(cells[k], (j) => { if (!C.land[j]) coast = true; }, true);
    if (coast) { const i = cells[k]; seen[i] = 1; lvl[i] = z[i]; heap.push(z[i], i); }
  }
  let cnt = 0;
  while (heap.k.length) {
    const i = heap.pop();
    order[cnt++] = idx[i];
    grid.forNeighbors(i, (j) => {
      if (seen[j]) return;
      seen[j] = 1; down[idx[j]] = idx[i]; lvl[j] = Math.max(z[j], lvl[i] + 0.01); heap.push(lvl[j], j);
    }, true);
  }

  // discharge normals, m³/s
  const area = new Float32Array(nl), upArea = new Float64Array(nl), qMon = new Float32Array(12 * nl), qMean = new Float32Array(nl), qBank = new Float32Array(nl);
  for (let k = 0; k < nl; k++) { area[k] = grid.cellAreaKm2(cells[k]); upArea[k] = area[k]; }
  for (let q = cnt - 1; q >= 0; q--) { const k = order[q]; if (down[k] >= 0) upArea[down[k]] += upArea[k]; }
  const acc = new Float64Array(nl), qMax = new Float64Array(nl);
  for (let m = 0; m < 12; m++) {
    for (let k = 0; k < nl; k++) acc[k] = (C.runMon[m * nl + k] * area[k]) / 86.4;
    for (let q = cnt - 1; q >= 0; q--) { const k = order[q]; if (down[k] >= 0) acc[down[k]] += acc[k]; }
    for (let k = 0; k < nl; k++) { qMon[m * nl + k] = acc[k]; qMean[k] += acc[k] / 12; if (acc[k] > qMax[k]) qMax[k] = acc[k]; }
  }
  // What the banks hold: a multiple of the wettest month's mean flow. Small basins are flashy
  // (a single storm fills them), large ones average the weather out.
  const size = new Float32Array(nl);             // 0 = brook … 1 = Amazon-class river
  for (let k = 0; k < nl; k++) {
    const cellsUp = upArea[k] / 11000;
    qBank[k] = qMax[k] * (2.6 + 10 * dpow(cellsUp, -0.35)) + 40 + 0.004 * area[k];
    size[k] = clamp((dlog10(qBank[k]) - 2.2) / 3, 0, 1);
  }

  // Share of the people of a cell who live where rivers can reach them.
  const plain = new Float32Array(nl);
  for (let k = 0; k < nl; k++) {
    const i = cells[k], flat = 1 - Math.min(1, L.ruggedness[i] / 120);
    plain[k] = 0.05 + 0.10 * size[k] * (0.4 + 0.6 * flat) + (carved[i] ? 0.04 : 0);
  }
  return { cells, idx, down, order, count: cnt, area, upArea, qMon, qMean, qMax, qBank, size, plain, carved };
}

/** Drainage network of a world (built on first use, cached in world.derived). */
export function hydrology(world) {
  return world.derived[FLOOD_ID] || (world.derived[FLOOD_ID] = build(world));
}

/** Downstream course from a land cell: [{ k, distKm }] with the distance along the river. */
export function courseFrom(world, H, k, maxKm) {
  const g = world.grid, out = [];
  let d = 0;
  while (k >= 0 && d <= maxKm && out.length < 80) {
    out.push({ k, distKm: d });
    const nx = H.down[k];
    if (nx < 0) break;
    const a = H.cells[k], b = H.cells[nx];
    d += 1.25 * haversineKm(g.latOf(a), g.lonOf(a), g.latOf(b), g.lonOf(b));
    k = nx;
  }
  return out;
}
