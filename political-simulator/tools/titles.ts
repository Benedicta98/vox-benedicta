import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { iso } from '../src/core/calendar.ts';
const w = newGame({ seed: process.argv[2] ?? 't', mode: 'observer', country: process.argv[3] ?? 'HUN' }); let last = 0; const c: Record<string, number> = {}; const out: string[] = [];
for (let d = 0; d < 365 * +(process.argv[4] ?? 12); d++) { tick(w); for (const x of w.nation.news) { const id = +x.id.slice(1); if (id > last) { last = id; c[x.title] = (c[x.title] ?? 0) + 1; out.push(`${iso(x.day)} ${x.w.toFixed(2)} [${x.topic}] ${x.title} — ${x.body}`); } } }
if (process.argv[5]) for (const o of out.slice(0, +process.argv[5])) console.log(o); else for (const [k, v] of Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 45)) console.log(v, k);
