/** Évenkénti idősorok az archívumhoz és a diagramokhoz. Minden sor a szimuláció állapotát rögzíti az évzáráskor. */
import { NPD } from './dims.ts';
import { ageOf, headcount, liveInsts, staffcount, studentsOf, teachersOf, yearOf } from './core.ts';
import { expenseOf, incomeOf } from './finance.ts';
import { pathDiversity } from './career.ts';
import type { Inst, MWorld } from './types.ts';

const r3 = (x: number): number => Math.round(x * 1000) / 1000;
const KEEP = ['alumQ', 'alumN', 'alumW', 'compEma', 'compPts', 'deep'];
export function recordInst(m: MWorld, i: Inst): void {
  const y = yearOf(m), S = studentsOf(m, i), T = teachersOf(m, i), b = i.fin.last, a = i.acc, push = (k: string, v: number): void => { (i.ser[k] ??= []).push(r3(v)); };
  push('year', y); push('students', headcount(i)); push('staff', staffcount(i)); push('prestige', i.prestige); push('quality', i.quality); push('ssat', i.ssat); push('tsat', i.tsat);
  push('income', b ? incomeOf(b) : 0); push('expense', b ? expenseOf(b) : 0); push('balance', b ? incomeOf(b) - expenseOf(b) : 0); push('net', i.fin.cash - i.fin.debt);
  push('app', a.app ?? 0); push('in', a.in ?? 0); push('grads', (a.grads ?? 0) * i.ws); push('drop', (a.drop ?? 0) * i.ws); push('intl', S.length ? S.filter((s) => s.home !== i.iso).length / S.length : 0);
  push('concerts', a.concerts ?? 0); push('works', a.works ?? 0); push('reforms', a.reforms ?? 0); push('pay', i.pol.pay); push('thr', i.pol.adm.thr);
  push('age', T.length ? T.reduce((s, t) => s + ageOf(m, t), 0) / T.length : 0); push('real', T.length ? T.filter((t) => t.q).length / T.length : 0);
  push('rank', m.rank.findIndex((x) => x[0] === i.id) + 1); push('depts', i.depts.filter((d) => !d.closed).length); push('infra', (i.infra.instr + i.infra.build + i.infra.roomCond + i.infra.lib) / 4);
  for (let k = 0; k < NPD; k++) push('p' + k, i.pos[k]);
  for (const k of Object.keys(i.ser)) if (i.ser[k].length > 160) i.ser[k].splice(0, i.ser[k].length - 160);
}
/** Az évzárás idősorai minden intézményre és a világra; utána az éves számlálók nullázódnak. */
export function recordYear(m: MWorld): void {
  const L = liveInsts(m), push = (k: string, v: number): void => { (m.ser[k] ??= []).push(r3(v)); };
  for (const i of L) { recordInst(m, i); const keep: Record<string, number> = {}; for (const k of KEEP) if (i.acc[k] !== undefined) keep[k] = i.acc[k]; i.acc = keep; }
  push('year', yearOf(m)); push('insts', L.length); push('students', L.reduce((a, i) => a + headcount(i), 0)); push('diversity', pathDiversity(m));
  for (const k of ['mobility', 'transfers', 'reforms', 'rectorChanges', 'exchanges', 'works', 'movements']) { const tot = m.stats[k] ?? 0, prev = m.stats['_' + k] ?? 0; push(k, tot - prev); m.stats['_' + k] = tot; }
}
