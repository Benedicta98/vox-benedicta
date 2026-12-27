/** Patkó alakú ülésrend tetszőleges létszámra. A 3D-s terem és a síkbeli patkóábra ugyanezt használja. */
export interface Seat { row: number; a: number; r: number; x: number; z: number; y: number; k: number }
export interface Layout { seats: Seat[]; rows: { r: number; y: number; n: number }[]; r0: number; dr: number; rMax: number; a0: number; aisles: number[]; step: number }
export function seating(n: number): Layout {
  const pitch = n > 420 ? 0.6 : 0.68, dr = n > 420 ? 0.94 : 1.06, a0 = 0.10, step = n > 420 ? 0.13 : 0.17; let r0 = Math.max(4.6, Math.min(9, 3.4 + n * 0.0105)), rows: number[] = [];
  const aisles = n > 330 ? [0.25, 0.42, 0.58, 0.75] : n > 90 ? [0.27, 0.5, 0.73] : [0.5], gap = 1.0;
  const cap = (r: number) => aisles.concat(1).reduce((s, x, i) => s + Math.max(0, Math.floor((((x - (i ? aisles[i - 1] : 0)) * (Math.PI - 2 * a0) * r) - (i === 0 || i === aisles.length ? gap / 2 : gap)) / pitch)), 0);
  for (;;) { rows = []; let t = 0; while (t < n && rows.length < 16) { const c = cap(r0 + rows.length * dr); rows.push(c); t += c; } if (t >= n) { let ex = t - n; for (let i = rows.length - 1; i >= 0 && ex > 0; i = i ? i - 1 : rows.length - 1) { const k = Math.min(ex, Math.max(1, Math.ceil(ex / rows.length)), rows[i]); rows[i] -= k; ex -= k; } break; } r0 += 0.8; }
  const seats: Seat[] = [];
  rows.forEach((m, i) => {
    const r = r0 + i * dr, y = i * step, segs = aisles.concat(1).map((x, j) => ({ a: j ? aisles[j - 1] : 0, b: x })), L = segs.map((s) => (s.b - s.a)); let left = m; const per = L.map((l) => Math.floor(m * l)); left -= per.reduce((a, b) => a + b, 0); for (let j = 0; left > 0; j = (j + 1) % per.length, left--) per[[0, per.length - 1, 1, per.length - 2, 2][j] ?? j]++;
    segs.forEach((s, j) => { const span = Math.PI - 2 * a0, c = a0 + ((s.a + s.b) / 2) * span; for (let k = 0; k < per[j]; k++) { const a = Math.PI - (c + ((k - (per[j] - 1) / 2) * pitch) / r); seats.push({ row: i, a, r, x: Math.cos(a) * r, z: Math.sin(a) * r, y, k: 0 }); } });
  });
  // bal → jobb sorrend: a pártok összefüggő cikkelyeket kapnak
  seats.sort((p, q) => q.a - p.a || p.r - q.r).forEach((s, i) => { s.k = i; });
  return { seats, rows: rows.map((m, i) => ({ r: r0 + i * dr, y: i * step, n: m })), r0, dr, rMax: r0 + rows.length * dr, a0, aisles, step };
}
/** képviselők ülésre osztása: a kormánypártok egymás mellett, frakciónként összefüggően, a vezetők elöl */
export function assign(L: Layout, order: { id: string; seats: number }[]): string[] {
  const out: string[] = new Array(L.seats.length).fill(''); let k = 0; for (const p of order) for (let i = 0; i < p.seats && k < out.length; i++) out[k++] = p.id; return out;
}
