/**
 * Hosszú, felügyelet nélküli világszimuláció: a stabilitás és a változatosság ellenőrzése.
 *   node tools/soak.ts [országok, vesszővel] [évek] [mag]
 * Kiírja a fő mutatók szélső értékeit, a hírcímek ismétlődését és a választási eredményeket.
 * Hibakóddal áll le, ha egy mutató nem véges szám, vagy kilép az elfogadható tartományból.
 */
import { newGame, type NewGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { iso } from '../src/core/calendar.ts';

const [list = 'HUN,DEU,USA', years = '30', seed = 'hosszu'] = process.argv.slice(2);
/** mutató → [név, elfogadott minimum, elfogadott maximum], százalékban */
const LIMITS: Record<string, [string, number, number]> = {
  growth: ['növekedés', -25, 25], infl: ['infláció', -8, 250], unemp: ['munkanélküliség', 0, 45], debt: ['adósság', -20, 400], deficit: ['hiány', -20, 60], sat: ['elégedettség', 5, 95],
};
let bad = 0;
for (const id of list.split(',')) {
  const w = newGame({ seed: seed + id, mode: 'observer', country: id } as NewGame), n = w.nation, e = w.countries[id].eco, t0 = performance.now();
  const range: Record<string, [number, number]> = {};
  const track = (k: string, v: number): void => {
    const x = (range[k] ??= [v, v]); x[0] = Math.min(x[0], v); x[1] = Math.max(x[1], v);
    if (!Number.isFinite(v)) throw new Error(`${id}: ${k} nem véges szám (${iso(w.day)})`);
  };
  for (let d = 0; d < 365.25 * +years; d++) {
    tick(w);
    if (d % 30 === 0) { for (const k of ['growth', 'infl', 'unemp', 'debt', 'deficit'] as const) track(k, e[k] * 100); track('sat', n.satisfaction); }
  }
  const titles = n.news.map((x) => x.title), out = Object.entries(range).filter(([k, [a, b]]) => a < LIMITS[k][1] || b > LIMITS[k][2]); bad += out.length;
  console.log(`\n${w.countries[id].inst.lower.name}, ${id}: ${years} év, ${((performance.now() - t0) / 1000).toFixed(1)} s, mentés ${(JSON.stringify(w).length / 1048576).toFixed(1)} MB`);
  console.log('  ' + Object.entries(range).map(([k, v]) => `${LIMITS[k][0]} ${v[0].toFixed(1)}…${v[1].toFixed(1)}`).join(' | '));
  console.log(`  eltérő hírcím: ${new Set(titles).size}/${titles.length}, kormányok száma: ${n.government?.no ?? 0}`);
  for (const x of n.elections.filter((q) => q.kind === 'parliament')) console.log('  ', iso(x.day), Object.entries(x.seats).filter((q) => q[1]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p, v]) => `${x.names[p]?.[0] ?? p} ${v}`).join(', '));
  for (const [k, v] of out) console.error(`  TARTOMÁNYON KÍVÜL: ${LIMITS[k][0]} ${v.map((q) => q.toFixed(1)).join('…')}`);
}
process.exitCode = bad ? 1 : 0;
