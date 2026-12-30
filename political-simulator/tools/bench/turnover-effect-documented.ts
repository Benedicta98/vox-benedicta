// Dokumentált mérce: a tíz mutató változása a választási hatalomváltás körül (ebből származik a BREAKTHROUGH állandó).   node tools/bench/turnover-effect-documented.ts
// A mutatók dokumentált változása a versengő autoriter rendszerek választási hatalomváltása körül (medián; a választás előtti évhez képest)
import { readFileSync } from 'node:fs'; import { INDS, classify, scores } from '../../src/polity/dims.ts';
const d = JSON.parse(readFileSync(new URL('../../data/world/vdem.json', import.meta.url), 'utf8')), Y0 = d.y0 as number, NY = (d.y1 as number) - Y0 + 1;
const S: Record<string, (number[] | null)[]> = {};
for (const [id, r] of Object.entries(d.rows as Record<string, Record<string, (number | null)[]>>)) { const last: (number | null)[] = INDS.map(() => null); S[id] = [];
  for (let y = 0; y < NY; y++) { INDS.forEach((k, j) => { const v = r[k]?.[y]; if (v !== null && v !== undefined) last[j] = v / 100; }); S[id].push(last.every((v) => v !== null) ? (last as number[]).slice() : null); } }
const T = JSON.parse(readFileSync(new URL('../../data/world/vdem-elections.json', import.meta.url), 'utf8')).rows as [string, number, number | null, number | null, number | null, number | null][];
const med = (l: number[]) => (l.length ? [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] : NaN), q = (l: number[], p: number) => [...l].sort((a, b) => a - b)[Math.floor(p * (l.length - 1))];
for (const from of [3, 2]) for (const [lab, v0] of [['teljes hatalomváltás', 2], ['nincs váltás', 0]] as [string, number][]) for (const h of [0, 1, 3]) { const D: number[][] = INDS.map(() => []), dem: number[] = [];
  for (const r of T) { if (r[2] !== v0) continue; const a = S[r[0]]?.[r[1] - 1 - Y0], b = S[r[0]]?.[r[1] + h - Y0]; if (!a || !b || classify(a) !== from) continue; INDS.forEach((_, k) => D[k].push(b[k] - a[k])); dem.push(scores(b).dem - scores(a).dem); }
  console.log(`${from === 3 ? 'vers. aut.' : 'hibrid'}, ${lab}, +${h} év (n=${dem.length}): index ${med(dem).toFixed(3)} [${q(dem, 0.25).toFixed(3)}…${q(dem, 0.75).toFixed(3)}] | ` + INDS.map((k, i) => `${k} ${med(D[i]) >= 0 ? '+' : ''}${med(D[i]).toFixed(3)}`).join(' ')); }
