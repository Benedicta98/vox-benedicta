// Dokumentált mérce: a besorolás a választás után 3, 5 és 10 évvel, hatalomváltással és anélkül.   node tools/bench/after-election-documented.ts
// Mi történik a választási hatalomváltás után? (dokumentált adat, a játék besorolásával): az osztály a választás előtti évben és 3, 5, 10 évvel később
import { readFileSync } from 'node:fs'; import { INDS, classify, scores } from '../../src/polity/dims.ts';
const d = JSON.parse(readFileSync(new URL('../../data/world/vdem.json', import.meta.url), 'utf8')), Y0 = d.y0 as number, NY = (d.y1 as number) - Y0 + 1, N = ['lib. dem.', 'vál. dem.', 'hibrid', 'vers. aut.', 'zárt aut.', 'totális'];
const S: Record<string, (number[] | null)[]> = {};
for (const [id, r] of Object.entries(d.rows as Record<string, Record<string, (number | null)[]>>)) { const last: (number | null)[] = INDS.map(() => null); S[id] = [];
  for (let y = 0; y < NY; y++) { INDS.forEach((k, j) => { const v = r[k]?.[y]; if (v !== null && v !== undefined) last[j] = v / 100; }); S[id].push(last.every((v) => v !== null) ? (last as number[]).slice() : null); } }
const T = JSON.parse(readFileSync(new URL('../../data/world/vdem-elections.json', import.meta.url), 'utf8')).rows as [string, number, number | null, number | null, number | null, number | null][];
const grp = (r: number) => (r <= 1 ? 0 : r === 2 ? 1 : r === 3 ? 2 : 3), G = ['dem', 'hibrid', 'vers.', 'zárt'];
for (const from of [3, 2]) for (const [lab, test] of [['teljes váltás', (v: number) => v === 2], ['nincs váltás', (v: number) => v === 0]] as [string, (v: number) => boolean][]) { const line: string[] = [];
  for (const h of [3, 5, 10]) { const c = [0, 0, 0, 0]; let n = 0; const dd: number[] = [];
    for (const r of T) { const v = r[2]; if (v === null || !test(v)) continue; const a = S[r[0]]?.[r[1] - 1 - Y0], b = S[r[0]]?.[r[1] + h - Y0]; if (!a || !b || classify(a) !== from) continue; c[grp(classify(b))]++; n++; dd.push(scores(b).dem - scores(a).dem); }
    dd.sort((x, y) => x - y); line.push(`${h} év múlva (n=${n}): ${c.map((x, i) => `${G[i]} ${Math.round((100 * x) / Math.max(1, n))}%`).join(', ')}; az index változásának mediánja ${dd.length ? dd[Math.floor(dd.length / 2)].toFixed(3) : '–'}`); }
  console.log(`${N[from]}, ${lab}: ` + line.join(' | ')); }
