/** A világgazdaság hosszú távú józansági vizsgálata: node tools/worldcheck.ts [évek] [mag] */
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { ROW } from '../src/world/data.ts';
const years = +(process.argv[2] ?? 30), seed = process.argv[3] ?? 'w1';
const w = newGame({ seed, mode: 'observer', country: 'HUN' }), C = Object.values(w.countries);
const snap = () => C.map((c) => ({ id: c.id, real: c.eco.real, pop: c.demo.pop }));
let a = snap(), gov: Record<string, number> = {}; for (const c of C) gov[c.id] = c.govNo;
for (let y = 1; y <= years; y++) { for (let d = 0; d < 365; d++) tick(w); if (y % 10 === 0) { const b = snap(), sum = (s: typeof a, k: 'real' | 'pop') => s.reduce((x, q) => x + q[k], 0); console.log(`${y}. év: világ GDP/év ${((Math.pow(sum(b, 'real') / sum(a, 'real'), 0.1) - 1) * 100).toFixed(2)}%  népesség ${(sum(b, 'pop') / 1000).toFixed(2)} Mrd  háborúk ${w.wars.length}`);
  const g = (id: string) => { const p = a.find((x) => x.id === id)!, q = b.find((x) => x.id === id)!; return ((Math.pow(q.real / p.real, 0.1) - 1) * 100).toFixed(1); };
  console.log('   ' + ['HUN', 'USA', 'DEU', 'CHN', 'IND', 'NGA', 'BRA', 'JPN', 'POL', 'FRA', 'ETH', 'TUR', 'ARG'].map((i) => { const c = w.countries[i], e = c.eco; return `${i} g${g(i)} π${(e.infl * 100).toFixed(0)} u${(e.unemp * 100).toFixed(0)} D${(e.debt * 100).toFixed(0)} d${(e.deficit * 100).toFixed(1)}`; }).join(' | ')); a = b; } }
const q = (f: (c: typeof C[0]) => number, n: string) => { const s = C.map((c) => [f(c), c.id] as const).sort((x, y) => x[0] - y[0]); console.log(n.padEnd(12), 'min', s.slice(0, 4).map((x) => `${x[1]} ${x[0].toFixed(3)}`).join(', '), '| med', s[s.length >> 1][0].toFixed(3), '| max', s.slice(-5).map((x) => `${x[1]} ${x[0].toFixed(3)}`).join(', ')); };
q((c) => c.eco.infl, 'infláció'); q((c) => c.eco.unemp, 'munkanélk.'); q((c) => c.eco.debt, 'adósság'); q((c) => c.eco.deficit, 'hiány'); q((c) => c.eco.growth, 'növekedés'); q((c) => c.demo.pop / (ROW.get(c.id)!.pop![1] / 1e6), 'nép/kezdő'); q((c) => c.demo.life, 'élettartam'); q((c) => c.demo.tfr, 'term.'); q((c) => c.stability, 'stabilitás'); q((c) => c.satisfaction, 'elégedett'); q((c) => c.eco.real / c.demo.pop, 'GDP/fő'); q((c) => c.eco.trust, 'bizalom'); q((c) => c.govNo - gov[c.id], 'kormányvált.');
console.log('nem véges:', C.filter((c) => Object.values(c.eco).some((v) => typeof v === 'number' && !Number.isFinite(v))).map((c) => c.id).join(',') || 'nincs');
