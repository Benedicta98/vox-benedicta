/** Ország körvonala összefüggő sorrendben: az ívek a közös végpontjaiknál egymás után fűzve, hogy a határ végigrajzolható legyen. */
import { arcs } from '../geo/topology.ts';
import { GEO } from '../world/data.ts';
import { arcOwners, Lines } from './mesh.ts';

export function orderedOutline(c: string): Lines {
  const o = arcOwners(), A = arcs(), at = (x: number, y: number): string => `${x.toFixed(5)},${y.toFixed(5)}`, ends = new Map<string, number[]>(), rest = new Set<number>(), is = (i: number): boolean => i >= 0 && GEO.regions[i].c === c;
  const ab = (i: number): [string, string] => { const p = A[i], n = p.length; return [at(p[0], p[1]), at(p[n - 2], p[n - 1])]; };
  A.forEach((_, i) => { if (is(o[2 * i]) === is(o[2 * i + 1])) return; rest.add(i); for (const e of ab(i)) { const l = ends.get(e); if (l) l.push(i); else ends.set(e, [i]); } });
  const chains: number[][] = []; for (const s of rest) {
    rest.delete(s); const pts = Array.from(A[s]); let end = ab(s)[1];
    for (;;) { const i = (ends.get(end) ?? []).find((x) => rest.has(x)); if (i === undefined) break; rest.delete(i); const [a, b] = ab(i), p = A[i], n = p.length / 2; if (a === end) { for (let k = 1; k < n; k++) pts.push(p[2 * k], p[2 * k + 1]); end = b; } else { for (let k = n - 2; k >= 0; k--) pts.push(p[2 * k], p[2 * k + 1]); end = a; } }
    chains.push(pts);
  }
  const out = new Lines(); for (const p of chains.sort((a, b) => b.length - a.length)) out.add(p, 4); return out;
}
