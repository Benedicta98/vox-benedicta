/**
 * Monte Carlo-összesítés az amerikai mély modellhez: sok mag hosszú futása külön folyamatokban (tools/usa-longrun.ts), majd mutatónként az összevont érték, a magok középső értéke,
 * 10–90%-os terjedelme és a sávba eső magok aránya. A nyers futások megmaradnak, ezért egy megszakadt sorozat folytatható, és a táblázat újraszámolható.
 *
 * Használat: node tools/usa-montecarlo.ts <mag,mag,…> [évek=100] --ki <mappa> [--motor] [--fokusz <ország>] [--fic <modul>] [--szal <n=4>] [--csak]
 *   a magok megadhatók `elotag1-24` alakban is; --csak: futtatás nélkül, a mappa meglévő futásaiból készül az összesítés
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Row } from './usa-lab-elections.ts';
import { rowsOf, type LongRun } from './usa-longrun.ts';

export const seedsOf = (s: string): string[] => s.split(',').flatMap((x) => { const m = /^(.*?)(\d+)-(\d+)$/.exec(x); return m ? Array.from({ length: +m[3] - +m[2] + 1 }, (_, i) => m[1] + (+m[2] + i)) : [x]; });
const quant = (a: readonly number[], p: number): number => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * p, k = Math.floor(i); return s[k] + (s[Math.min(s.length - 1, k + 1)] - s[k]) * (i - k); };
/** A mutató első száma (a magonkénti terjedelemhez). */
const first = (v: string): number => Number(/-?\d+(?:\.\d+)?/.exec(v)?.[0] ?? NaN);
export interface Agg extends Row { /** magonként az első szám: középső érték, 10. és 90. percentilis */ med?: number; lo?: number; hi?: number; /** a sávba eső magok aránya */ inside?: number; n: number }
export function aggregate(R: readonly LongRun[]): { agg: Agg[]; text: string } {
  const { rows, text } = rowsOf(R), one = R.map((r) => { const m = new Map<string, Row>(); for (const x of rowsOf([r]).rows) m.set(x.name, x); return m; });
  return { text, agg: rows.map((r) => { const q = one.flatMap((m) => m.get(r.name) ?? []), x = q.map((y) => first(y.v)).filter(Number.isFinite), ok = q.filter((y) => y.ok !== undefined); return { ...r, n: q.length, ...(x.length ? { med: quant(x, 0.5), lo: quant(x, 0.1), hi: quant(x, 0.9) } : {}), ...(ok.length ? { inside: ok.filter((y) => y.ok).length / ok.length } : {}) }; }) };
}
const num = (x: number | undefined): string => (x === undefined ? '–' : Math.abs(x) >= 1000 ? x.toFixed(0) : String(Math.round(x * 1000) / 1000));
export const table = (A: readonly Agg[]): string => ['mutató'.padEnd(84) + 'összevont'.padStart(34) + 'középső (10–90%)'.padStart(30) + '  ' + 'sáv'.padEnd(26) + 'benne', ...A.map((r) => r.name.padEnd(84) + r.v.slice(0, 33).padStart(34) + `${num(r.med)} (${num(r.lo)}–${num(r.hi)})`.padStart(30) + '  ' + r.band.slice(0, 25).padEnd(26) + (r.inside === undefined ? '' : `${Math.round(100 * r.inside)}%`.padStart(5) + (r.ok ? '' : '  SÁVON KÍVÜL')))].join('\n');

if (process.argv[1]?.endsWith('usa-montecarlo.ts')) {
  const A = process.argv.slice(2), flag = (k: string): boolean => { const i = A.indexOf(k); if (i >= 0) A.splice(i, 1); return i >= 0; }, opt = (k: string): string | undefined => { const i = A.indexOf(k); return i < 0 ? undefined : A.splice(i, 2)[1]; };
  const motor = flag('--motor'), only = flag('--csak'), dir = opt('--ki'), fic = opt('--fic'), focus = opt('--fokusz'), par = Number(opt('--szal') ?? 4), seeds = seedsOf(A[0] ?? ''), years = Number(A[1] ?? 100); if (!A[0] || !dir || !(years > 0)) throw new Error('használat: node tools/usa-montecarlo.ts <magok> [évek] --ki <mappa> [--motor] [--fic <modul>] [--szal <n>] [--csak]');
  mkdirSync(dir, { recursive: true }); const self = fileURLToPath(new URL('./usa-longrun.ts', import.meta.url)), tag = `${motor ? '-motor' : ''}${focus ? '-' + focus : ''}${fic ? '-' + fic.replace(/\W/g, '_') : ''}`, file = (s: string): string => `${dir}/${s}-${years}${tag}.json`; let next = 0; const failed: string[] = [];
  const worker = async (): Promise<void> => {
    while (next < seeds.length) {
      const s = seeds[next++]; if (existsSync(file(s))) continue;
      const code = await new Promise<number | null>((ok) => { const p = spawn(process.execPath, [self, s, String(years), '--nyers', file(s), ...(motor ? ['--motor'] : []), ...(focus ? ['--fokusz', focus] : []), ...(fic ? ['--fic', fic] : [])], { stdio: ['ignore', 'ignore', 'inherit'] }); p.on('close', ok); }); if (code) failed.push(s);
    }
  };
  if (!only) await Promise.all(Array.from({ length: par }, worker));
  const R = seeds.filter((s) => existsSync(file(s))).map((s) => JSON.parse(readFileSync(file(s), 'utf8')) as LongRun); if (!R.length) throw new Error('nincs futás a mappában'); const { agg, text } = aggregate(R);
  writeFileSync(`${dir}/osszesites-${years}${tag}.json`, JSON.stringify({ seeds: R.map((r) => r.c.seed), years, mode: motor ? 'motor' : 'lab', ...(focus ? { focus } : {}), ...(fic ? { fic } : {}), failed, rows: agg }, null, 1)); writeFileSync(`${dir}/jelentes-${years}${tag}.txt`, text + '\n');
  console.log(table(agg)); console.log(`\n${R.length} futás, ${years} év${failed.length ? `; hibával megszakadt: ${failed.join(', ')}` : ''}; hibafajták: ${R.reduce((s, r) => s + r.e.bad.length + r.i.bad.length, 0)}`);
}
