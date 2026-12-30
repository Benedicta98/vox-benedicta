// Dokumentált mérce: választási hatalomváltás a választás előtti év besorolása szerint.   node tools/bench/turnover-documented.ts
// Választási hatalomváltás a dokumentált adatokban a játék besorolása szerint (a választás előtti év osztálya)
import { readFileSync } from 'node:fs'; import { INDS, classify } from '../../src/polity/dims.ts';
const d = JSON.parse(readFileSync(new URL('../../data/world/vdem.json', import.meta.url), 'utf8')), Y0 = d.y0 as number, NY = (d.y1 as number) - Y0 + 1, N = ['lib. dem.', 'vál. dem.', 'hibrid', 'vers. aut.', 'zárt aut.', 'totális'];
const S: Record<string, (number[] | null)[]> = {};
for (const [id, r] of Object.entries(d.rows as Record<string, Record<string, (number | null)[]>>)) { const last: (number | null)[] = INDS.map(() => null); S[id] = [];
  for (let y = 0; y < NY; y++) { INDS.forEach((k, j) => { const v = r[k]?.[y]; if (v !== null && v !== undefined) last[j] = v / 100; }); S[id].push(last.every((v) => v !== null) ? (last as number[]).slice() : null); } }
const T = JSON.parse(readFileSync(new URL('../../data/world/vdem-elections.json', import.meta.url), 'utf8')).rows as [string, number, number | null, number | null, number | null, number | null][];
for (const [name, col, y0] of [['a végrehajtó hatalom váltása a választás után (v2eltvrexo)', 2, 1990], ['az alsóházi többség váltása (v2eltvrig)', 3, 1990], ['a kormányfő váltása (v2elturnhog)', 4, 1990], ['a végrehajtó hatalom váltása, 2005-től', 2, 2005]] as [string, number, number][]) { console.log(name);
  const c = N.map(() => [0, 0, 0]); let miss = 0;
  for (const r of T) { const v = r[col] as number | null; if (v === null || r[1] < y0) continue; const s = S[r[0]]?.[r[1] - 1 - Y0]; if (!s) { miss++; continue; } c[classify(s)][v]++; }
  c.forEach((x, k) => { const n = x[0] + x[1] + x[2]; if (n) console.log(`   ${N[k].padEnd(10)} n=${String(n).padStart(4)} | nincs ${(100 * x[0] / n).toFixed(0)}% | részleges ${(100 * x[1] / n).toFixed(0)}% | teljes ${(100 * x[2] / n).toFixed(0)}%`); }); console.log('   (a játék adatában nem szereplő sorok:', miss + ')'); }
