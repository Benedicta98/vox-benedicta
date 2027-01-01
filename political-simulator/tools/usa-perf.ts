/**
 * Az amerikai mély modell költsége a valódi napi léptetésben, mély modell nélküli ugyanolyan világhoz mérve. A két világ évei egy folyamatban, felváltva futnak (a gép terhelése így mindkettőt egyformán éri), az első két év kimarad.
 * Kiírja az évi CPU-időt, az arányt, az amerikai lépések évi faliidejét és napfajtánként a középső, a 90 százalékos és a legnagyobb értéket, a rögzített korlátokkal összevetve.
 *
 * Használat: node tools/usa-perf.ts [mag,mag,… = g1,g2,g3] [évek = 20] [--szigoru]
 *   --szigoru: 1-es kilépési kód, ha az arány bármely magon meghaladja a korlátot
 */
import { readFileSync } from 'node:fs';
import '../src/usa/index.ts';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import type { World } from '../src/world/types.ts';
import { weekday, ymd } from '../src/core/calendar.ts';
import { electionDay } from '../src/usa/rules.ts';
import { plugUs, usPort } from '../src/usa/util.ts';

/** Korlátok: az arány (a mély modell legfeljebb a világ költségének negyedét teheti hozzá), az amerikai munka évente, napfajtánként a középső lépés (ezredmásodperc). */
const LIMIT = { ratio: 1.25, year: 300, kind: { 'hó eleje': 12, vasárnap: 2, 'csendes nap': 0.02, 'szövetségi választás': 80 } as Record<string, number> };
const A = process.argv.slice(2), strict = A.includes('--szigoru'), [seeds = 'g1,g2,g3', years = '20'] = A.filter((x) => !x.startsWith('--')), Y = Number(years), WARM = 2; if (!(Y > WARM)) throw new Error('legalább három év kell');
const cpu = (): number => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; }, q = (L: readonly number[], p: number): number => { const s = [...L].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; }, load = (): string => { try { return readFileSync('/proc/loadavg', 'utf8').split(' ').slice(0, 2).join(' '); } catch { return '?'; } };
const kindOf = (d: number): string => { const t = ymd(d); return d === electionDay(t.y) ? (t.y % 2 ? 'páratlan évi választás' : 'szövetségi választás') : t.m === 1 && t.d === 1 ? 'január 1.' : weekday(d) === 0 ? 'vasárnap' : 'csendes nap'; };
const port = usPort(), K: Record<string, number[]> = {}; let sum = 0, warm = true;
const timed = (f: (w: World) => void, k?: string) => (w: World): void => { const t = performance.now(); f(w); const x = performance.now() - t; sum += x; if (!warm) (K[k ?? kindOf(w.day)] ??= []).push(x); };
plugUs({ ...port, usDay: timed(port.usDay), usMonth: timed(port.usMonth, 'hó eleje') });
let over = false; console.log(`terhelés a kezdetkor: ${load()}`);
for (const seed of seeds.split(',')) {
  const cfg = { seed, mode: 'observer' as const, country: 'HUN' }, a = newGame(cfg), b = newGame({ ...cfg, us: true }), C: [number[], number[]] = [[], []], U: number[] = [];
  for (let y = 0; y < Y; y++) { warm = y < WARM; for (const i of y % 2 ? [0, 1] : [1, 0]) { const w = i ? b : a, c = cpu(), end = w.day + 365; sum = 0; while (w.day < end) tick(w); if (!warm) { C[i].push(cpu() - c); if (i) U.push(sum); } } }
  const tot = (L: readonly number[]): number => L.reduce((x, y) => x + y, 0), ratio = tot(C[1]) / tot(C[0]); if (ratio > LIMIT.ratio) over = true;
  console.log(`${seed}: CPU évente (középső) mély modell nélkül ${q(C[0], 0.5).toFixed(0)} ms, vele ${q(C[1], 0.5).toFixed(0)} ms, arány ${ratio.toFixed(2)} (korlát ${LIMIT.ratio}) ${ratio > LIMIT.ratio ? 'TÚLLÉPI' : 'rendben'}; amerikai lépések évente (faliidő) középső ${q(U, 0.5).toFixed(0)}, legnagyobb ${q(U, 1).toFixed(0)} ms (korlát ${LIMIT.year}); terhelés ${load()}`);
}
for (const k of Object.keys(K).sort()) console.log(`${k.padEnd(24)} ${String(K[k].length).padStart(6)} lépés, középső / 90% / legnagyobb: ${[0.5, 0.9, 1].map((p) => q(K[k], p).toFixed(2)).join(' / ')} ms${LIMIT.kind[k] === undefined ? '' : ` (korlát a középsőre ${LIMIT.kind[k]}) ${q(K[k], 0.5) > LIMIT.kind[k] ? 'TÚLLÉPI' : 'rendben'}`}`);
if (strict && over) process.exitCode = 1;
