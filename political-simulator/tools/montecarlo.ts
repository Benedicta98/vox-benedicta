/** Kimenetelek szórása sok maggal: node tools/montecarlo.ts [ország] [magok] [évek] [forgatókönyv] */
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
const [country = 'HUN', seeds = '30', years = '12', scenario] = process.argv.slice(2);
let keep = 0, tot = 0; const wins: Record<string, number> = {}, first: Record<string, number> = {}, sh: number[] = [], sats: number[] = [], eff: number[] = [], act: number[] = [], maj: number[] = [], nw: number[] = [], snaps: number[] = []; const kinds: Record<string, number> = {};
for (let s = 1; s <= +seeds; s++) {
  const w = newGame({ seed: 'mc' + s, mode: 'observer', country, scenario }), n = w.nation; let k = 0;
  for (let d = 0; d < 365.25 * +years; d++) { const g0 = n.government?.parties[0], el0 = n.elections.length; tick(w); if (d % 30 === 0) sats.push(n.satisfaction); if (n.elections.length > el0) { const e = n.elections.at(-1)!; if (e.kind === 'parliament') { const o = Object.entries(e.seats).sort((a, b) => b[1] - a[1]), nm = e.names[o[0][0]][0]; wins[nm] = (wins[nm] ?? 0) + 1; if (!k++) first[nm] = (first[nm] ?? 0) + 1; tot++; if (o[0][0] === g0) keep++; const S = o.reduce((a, x) => a + x[1], 0); maj.push(o[0][1] / S); const l = Object.values(e.list); sh.push(Math.max(...l)); eff.push(1 / l.reduce((a, x) => a + x * x, 0)); act.push(o.length); } } }
  nw.push(n.parties.filter((p) => !p.real).length); snaps.push(n.effect.snap ?? 0); for (const key in n.effect) if (key.startsWith('last:')) kinds[key.slice(5)] = (kinds[key.slice(5)] ?? 0) + 1;
}
const stat = (x: number[]) => { const s = [...x].sort((a, b) => a - b); return `min ${s[0].toFixed(2)} q1 ${s[s.length >> 2].toFixed(2)} med ${s[s.length >> 1].toFixed(2)} q3 ${s[(s.length * 3) >> 2].toFixed(2)} max ${s.at(-1)!.toFixed(2)}`; };
console.log('kormányfőpárt marad:', keep, '/', tot); console.log('első választás győztesei', first, '| összes', wins); console.log('legnagyobb listás arány', stat(sh)); console.log('mandátumarány', stat(maj)); console.log('effektív pártszám', stat(eff)); console.log('frakciók száma', stat(act)); console.log('elégedettség', stat(sats)); console.log('új pártok', stat(nw), 'előrehozott', stat(snaps)); console.log('szálfajták előfordulása', kinds);
