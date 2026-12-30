// Dokumentált mérce: a rezsimek sorsa 10 és 25 év múlva, a kilépő váltások iránya (V-Dem v16, 1990–2025; a játék besorolásával).   node tools/bench/regime-fates-documented.ts
import { readFileSync } from 'node:fs'; import { I, INDS, classify, scores } from '../../src/polity/dims.ts';
const d = JSON.parse(readFileSync(new URL('../../data/world/vdem.json', import.meta.url), 'utf8')), Y0 = d.y0 as number, NY = (d.y1 as number) - Y0 + 1, N = ['lib. dem.', 'vál. dem.', 'hibrid', 'vers. aut.', 'zárt aut.', 'totális'];
const q = (l: number[], p: number): string => (l.length ? [...l].sort((a, b) => a - b)[Math.floor(p * (l.length - 1))].toFixed(3) : '–'), clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const S: Record<string, (number[] | null)[]> = {}; // ország → évenként a tíz mutató (0…1), hiány esetén az utolsó ismert érték
for (const [id, r] of Object.entries(d.rows as Record<string, Record<string, (number | null)[]>>)) { const last: (number | null)[] = INDS.map(() => null); S[id] = [];
  for (let y = 0; y < NY; y++) { INDS.forEach((k, j) => { const v = r[k]?.[y]; if (v !== null && v !== undefined) last[j] = v / 100; }); S[id].push(last.every((v) => v !== null) ? (last as number[]).slice() : null); } }
function path(id: string, y0: number, y1: number): number[] | null { // a játék besorolása a tehetetlenséggel, évenként
  const s = S[id]; if (!s[y0]) return null; let reg = classify(s[y0]!), since = -99, hist = false; const out = [reg];
  for (let y = y0 + 1; y <= y1; y++) { const v = s[y]; if (!v) return null; const fresh = hist ? clamp(1 - (y - since) / 5, 0, 1) : 0, mg = 0.025 + 0.025 * fresh, sh = (m: number) => v.map((x, k) => clamp(k === I.corr ? x : x + m, 0, 1));
    const strict = classify(sh(-mg)), loose = classify(sh(mg)), now = strict < reg ? strict : loose > reg ? loose : reg; if (now !== reg) { reg = now; since = y; hist = true; } out.push(reg); }
  return out;
}

// A versengő autoriter rendszerek sorsa a dokumentált idősorban: az első besorolásváltás iránya, és az állapot 10, illetve 25 év múlva (minden lehetséges kezdőévre)
const y90 = 1990 - Y0, yE = NY - 1; let up = 0, down = 0; const after: Record<number, number[]> = { 10: [0, 0, 0, 0], 25: [0, 0, 0, 0] }; const first: Record<string, number> = {};
for (const id of Object.keys(S)) { const p = path(id, Math.max(0, y90), yE); if (!p) continue;
  for (let y = 1; y < p.length; y++) if (p[y - 1] === 3 && p[y] !== 3) { if (p[y] < 3) up++; else down++; }
  for (const h of [10, 25]) for (let y = 0; y + h < p.length; y++) if (p[y] === 3) { const e = p[y + h]; after[h][e <= 1 ? 0 : e === 2 ? 1 : e === 3 ? 2 : 3]++; }
}
console.log('versengő autoriter rendszerből kilépő váltások 1990–2025: felfelé', up, 'lefelé', down, `(${(100 * up / (up + down)).toFixed(0)}% felfelé)`);
for (const h of [10, 25]) { const a = after[h], n = a.reduce((x, y) => x + y, 0); console.log(`${h} év múlva (${n} országév-ablak): demokrácia ${(100 * a[0] / n).toFixed(0)}%, hibrid ${(100 * a[1] / n).toFixed(0)}%, versengő autoriter ${(100 * a[2] / n).toFixed(0)}%, zárt ${(100 * a[3] / n).toFixed(0)}%`); }
// ugyanez a hibrid rendszerekre
{ let u = 0, dn = 0; const af: Record<number, number[]> = { 10: [0, 0, 0, 0], 25: [0, 0, 0, 0] };
  for (const id of Object.keys(S)) { const p = path(id, Math.max(0, y90), yE); if (!p) continue; for (let y = 1; y < p.length; y++) if (p[y - 1] === 2 && p[y] !== 2) { if (p[y] < 2) u++; else dn++; }
    for (const h of [10, 25]) for (let y = 0; y + h < p.length; y++) if (p[y] === 2) { const e = p[y + h]; af[h][e <= 1 ? 0 : e === 2 ? 1 : e === 3 ? 2 : 3]++; } }
  console.log('hibrid rendszerből kilépő váltások: felfelé', u, 'lefelé', dn, `(${(100 * u / (u + dn)).toFixed(0)}% felfelé)`);
  for (const h of [10, 25]) { const a = af[h], n = a.reduce((x, y) => x + y, 0); console.log(`${h} év múlva (${n}): demokrácia ${(100 * a[0] / n).toFixed(0)}%, hibrid ${(100 * a[1] / n).toFixed(0)}%, versengő autoriter ${(100 * a[2] / n).toFixed(0)}%, zárt ${(100 * a[3] / n).toFixed(0)}%`); } }
// zárt autokráciák
{ let u = 0; const af: Record<number, number[]> = { 10: [0, 0, 0, 0], 25: [0, 0, 0, 0] };
  for (const id of Object.keys(S)) { const p = path(id, Math.max(0, y90), yE); if (!p) continue; for (let y = 1; y < p.length; y++) if (p[y - 1] === 4 && p[y] < 4) u++;
    for (const h of [10, 25]) for (let y = 0; y + h < p.length; y++) if (p[y] === 4) { const e = p[y + h]; af[h][e <= 1 ? 0 : e === 2 ? 1 : e === 3 ? 2 : 3]++; } }
  for (const h of [10, 25]) { const a = af[h], n = a.reduce((x, y) => x + y, 0); console.log(`zárt autokrácia ${h} év múlva (${n}): demokrácia ${(100 * a[0] / n).toFixed(0)}%, hibrid ${(100 * a[1] / n).toFixed(0)}%, versengő autoriter ${(100 * a[2] / n).toFixed(0)}%, zárt ${(100 * a[3] / n).toFixed(0)}%`); } }
// az 1995 utáni kezdőévekre külön (az 1990-es évek eleji hullám nélkül)
for (const [lab, from] of [['2000-től', 2000 - Y0], ['2010-től', 2010 - Y0]] as [string, number][]) { const a = [0, 0, 0, 0]; let u = 0, dn = 0;
  for (const id of Object.keys(S)) { const p = path(id, Math.max(0, from), yE); if (!p) continue; for (let y = 1; y < p.length; y++) if (p[y - 1] === 3 && p[y] !== 3) { if (p[y] < 3) u++; else dn++; }
    for (let y = 0; y + 10 < p.length; y++) if (p[y] === 3) { const e = p[y + 10]; a[e <= 1 ? 0 : e === 2 ? 1 : e === 3 ? 2 : 3]++; } }
  const n = a.reduce((x, y) => x + y, 0); console.log(`${lab}: versengő autoriterből felfelé ${u}, lefelé ${dn} (${(100 * u / Math.max(1, u + dn)).toFixed(0)}% felfelé); 10 év múlva (${n}): demokrácia ${(100 * a[0] / n).toFixed(0)}%, hibrid ${(100 * a[1] / n).toFixed(0)}%, versengő autoriter ${(100 * a[2] / n).toFixed(0)}%, zárt ${(100 * a[3] / n).toFixed(0)}%`); }
