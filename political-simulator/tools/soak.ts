/** Hosszú, felügyelet nélküli szimuláció: node tools/soak.ts [ország] [évek] [magok] [forgatókönyv] */
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { iso } from '../src/core/calendar.ts';
import { stateHash } from '../src/core/hash.ts';
const [country = 'HUN', years = '12', seeds = '2', scenario] = process.argv.slice(2);
for (let s = 1; s <= +seeds; s++) {
  const t0 = performance.now(), w = newGame({ seed: 'soak' + s, mode: 'observer', country, scenario });
  const e = w.countries[country].eco, n = w.nation; console.log(`== ${country} mag ${s}  ${iso(w.day)}  építés ${(performance.now() - t0).toFixed(0)} ms`);
  const row = () => console.log(iso(w.day), `g ${(e.growth * 100).toFixed(1)} π ${(e.infl * 100).toFixed(1)} i ${(e.rate * 100).toFixed(1)} u ${(e.unemp * 100).toFixed(1)} def ${(e.deficit * 100).toFixed(1)} debt ${(e.debt * 100).toFixed(0)} rw ${e.wage.toFixed(0)} | elég ${n.satisfaction.toFixed(0)} jóv ${n.approval.toFixed(0)} | pop ${w.countries[country].demo.pop.toFixed(2)} |`, n.parties.filter((p) => p.active).map((p) => `${p.short}${n.government?.parties.includes(p.id) ? '*' : ''} ${((n.support[p.id] ?? 0) * 100).toFixed(0)}/${n.mps.filter((m) => m.party === p.id).length}`).join(' '));
  row(); const t1 = performance.now();
  for (let d = 0; d < 365.25 * +years; d++) { tick(w); if (d % 183 === 182) row(); }
  console.log(`   ${(performance.now() - t1).toFixed(0)} ms, hírek ${n.news.length}, mentés ${(JSON.stringify(w).length / 1024).toFixed(0)} KB, hash ${stateHash(w)}`);
  for (const x of n.elections.slice(1)) console.log('  ', iso(x.day), x.kind, (x.turnout * 100).toFixed(1) + '%', Object.entries(x.seats).map(([p, v]) => `${x.names[p]?.[0] ?? p} ${v}`).join(', '));
  if (s === 1) for (const x of n.news.filter((q) => q.w > 0.4).slice(0, 60)) console.log('  ', iso(x.day), x.w.toFixed(2), x.title, '—', x.body);
}
