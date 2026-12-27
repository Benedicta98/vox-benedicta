/** Az országgyűlési választókerületek hivatalos határai a stúdió térképfalához, 0..1 közé vetítve (y lefelé nő). */
import { readFileSync } from 'node:fs';
interface Oevk { source: string; url: string; status: string; rows: { id: string; geo: number[][][] }[] }
export interface SeatMap { format: 'gps-map'; version: 1; source: string; aspect: number; seats: { id: string; cx: number; cy: number; rings: number[][] }[] }
export function seatMap(): SeatMap {
  const d = JSON.parse(readFileSync(new URL('../../../political-simulator/data/hu/oevk.json', import.meta.url), 'utf8')) as Oevk;
  let x0 = 999, x1 = -999, y0 = 999, y1 = -999; for (const r of d.rows) for (const g of r.geo) for (const [a, b] of g) { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180), f = (v: number): number => Math.round(v * 1e5) / 1e5;
  return {
    format: 'gps-map', version: 1, source: `${d.source} (${d.url})`, aspect: f(((x1 - x0) * k) / (y1 - y0)),
    seats: d.rows.map((r) => {
      let A = 0, cx = 0, cy = 0; const rings = r.geo.map((g) => { const q = g.map(([a, b]) => [f((a - x0) / (x1 - x0)), f((y1 - b) / (y1 - y0))]); if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop(); let s = 0, sx = 0, sy = 0; q.forEach((p, i) => { const n = q[(i + 1) % q.length], z = p[0] * n[1] - n[0] * p[1]; s += z; sx += (p[0] + n[0]) * z; sy += (p[1] + n[1]) * z; }); if (Math.abs(s) > Math.abs(A)) { A = s; cx = sx / (3 * s); cy = sy / (3 * s); } return q.flat(); });
      return { id: r.id, cx: f(cx), cy: f(cy), rings };
    }),
  };
}
