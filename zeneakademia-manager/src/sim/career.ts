/**
 * Végzettek életpályái. Tizennégy pálya van, mindegyiknek saját sikermércéje: a szólistáé a technika, a zeneiség és az ismertség,
 * a tanáré a pedagógiai készség, a kamarazenészé az együttjáték, a zeneszerzőé a kreativitás, a közösségi zenészé az együttműködés.
 * A siker tehát nem egyetlen skálán dől el: aki az egyik pályán közepes, a másikon kiváló lehet, és a pálya menet közben váltható.
 */
import { clamp, sigmoid, dlog } from '../engine/index.ts';
import { PATH, PATHS, SK, TR, TRAITS, type PathDef } from './dims.ts';
import { addStat, ageOf, chron, dropPerson, inst, leaveInst, note, rngOf, yearOf } from './core.ts';
import type { Grad } from './edu.ts';
import type { MWorld, P } from './types.ts';

/**
 * A pályák sikermércéje. A DIFF a pályaválasztást vezérli (ki melyik pályára mer lépni); a HARD azt, hogy a pályán mi számít sikernek.
 * A HARD értékei mérésből származnak: úgy állnak be, hogy az adott pályát választók középmezőnye közepes sikert érjen el, a szűk pályákon
 * (szólista, karmester, zeneszerző, opera) valamivel kevesebbet, a széles pályákon (tanítás, közösségi zene) valamivel többet.
 */
const HARD: Record<string, number> = { solo: 0.08, opera: 0.13, conductor: 0.06, composer: 0.1, chamber: 0.17, orch: 0.17, academic: 0.13, scholar: 0.16, crossover: 0.19, manager: 0.07, teacher: 0.24, community: 0.19, church: 0.29, left: 0.21 };
export const DIFF: Record<string, number> = { solo: 0.69, opera: 0.63, conductor: 0.61, composer: 0.57, chamber: 0.55, orch: 0.54, academic: 0.56, scholar: 0.52, crossover: 0.5, manager: 0.47, teacher: 0.4, community: 0.4, church: 0.43, left: 0.36 };
/** Mennyire illik a személy egy pályához: képességek, jellem, ismertség, érdeklődés. */
export function pathFit(p: P, d: PathDef): number {
  let s = 0; for (let k = 0; k < d.fit.length; k++) s += d.fit[k] * p.sk[k];
  for (const [t, w] of Object.entries(d.tr)) s += 0.22 * (w as number) * (p.tr[TRAITS.indexOf(t as never)] - 0.5);
  s += 0.25 * d.fame * p.fame;
  if (d.id === 'crossover') s += 0.3 * (p.taste[7] + p.taste[6]) - 0.06 + (p.major === 'pop' ? 0.25 : 0); if (d.id === 'composer') s += p.major === 'composition' || p.major === 'film' ? 0.12 : -0.08; if (d.id === 'church') s += 0.2 * p.taste[0];
  if (d.id === 'scholar') s += p.major === 'musicology' ? 0.14 : -0.06; if (d.id === 'conductor') s += p.major === 'conducting' || p.major === 'choir' ? 0.14 : -0.1; if (d.id === 'teacher') s += p.major === 'pedagogy' ? 0.08 : 0;
  return s;
}
const eligible = (p: P, d: PathDef): boolean => (!d.majors || d.majors.includes(p.major)) && !(d.not ?? []).includes(p.major);
/** Pályaválasztás: az illeszkedés és a hely szűkössége alapján, véletlennel. A zsúfolt pálya nehezebb, de nem tilos. */
export function choosePath(m: MWorld, p: P, not?: string): string {
  const r = rngOf(m, 'career'), opts = PATHS.filter((d) => d.id !== not && eligible(p, d));
  const d = r.weighted(opts, (d) => { const f = pathFit(p, d) - DIFF[d.id] + (d.id === 'left' ? 0.1 * (0.5 - p.sat) - 0.07 : 0); return Math.sqrt(d.room) * Math.max(0.003, sigmoid(16 * f)); });
  return (d ?? PATH.left).id;
}
/** A végzettek pályára lépnek; a diploma minősége az induló sikerbe számít, de a pálya saját mércéje dönt. */
export function startCareers(m: MWorld, grads: Grad[]): void {
  for (const g of grads) {
    const p = g.p, i = g.inst, st = p.s!; leaveInst(m, p); p.kind = 'alum'; const path = choosePath(m, p);
    p.a = { path, since: m.day, success: Math.round(clamp(0.3 + 0.5 * (pathFit(p, PATH[path]) - DIFF[path] - HARD[path]) + 0.1 * (g.score - 0.6), 0.05, 0.7) * 1000) / 1000, from: i.id, deg: g.deg, peak: 0 }; p.a.peak = p.a.success; p.fame = clamp(p.fame + 0.01 * st.comps, 0, 1);
    delete p.s; addStat(m, 'grad'); addStat(m, 'path:' + path); i.acc.grads = (i.acc.grads ?? 0) + 1; i.acc.gradQ = (i.acc.gradQ ?? 0) + g.score; i.acc['p:' + path] = (i.acc['p:' + path] ?? 0) + 1;
    note(m, p, `Pályakezdés: ${PATH[path].name}.`);
  }
}
/** Éves lépés: a siker alakulása, pályaváltás, a szimulációból kikerülők. Az intézményenkénti végzett-siker a presztízsbe és az adományokba számít. */
export function stepCareers(m: MWorld): void {
  const r = rngOf(m, 'career'), y = yearOf(m), all = Object.values(m.people).filter((p) => p.kind === 'alum' && p.a), by: Record<string, number> = {}; for (const p of all) by[p.a!.path] = (by[p.a!.path] ?? 0) + 1;
  const N = all.length || 1, agg: Record<string, [number, number, number]> = {};
  for (const p of all) {
    const a = p.a!, d = PATH[a.path] ?? PATH.left, yrs = (m.day - a.since) / 365, crowd = clamp((by[d.id] ?? 0) / N / Math.max(0.02, d.room) - 1, -0.5, 2), I = inst(m, a.from);
    const f = pathFit(p, d) - DIFF[d.id] - HARD[d.id] - 0.035 * crowd + 0.1 * p.sk[SK.net] + 0.06 * ((I?.prestige ?? 0.5) - 0.6) + r.n(0, 0.035), tgt = clamp(sigmoid(9 * f) * 1.05, 0.02, 0.98);
    a.success = Math.round((a.success + (tgt - a.success) / 3.5) * 1000) / 1000; a.peak = Math.max(a.peak, a.success);
    p.fame = Math.round(clamp(p.fame + d.fame * 0.035 * (a.success - 0.35) - 0.004, 0.005, 0.97) * 1000) / 1000; p.sk[SK.net] = clamp(p.sk[SK.net] + 0.012 * a.success, 0, 0.97); if (d.id === 'teacher' || d.id === 'academic' || d.id === 'community') p.sk[SK.ped] = clamp(p.sk[SK.ped] + 0.012, 0, 0.97);
    p.sat = Math.round((p.sat + (0.35 + 0.55 * a.success - p.sat) / 3) * 1000) / 1000;
    if (d.id !== 'left' && yrs >= 3 && a.success < 0.3 && r.bool(0.3) && !p.you) { const np = choosePath(m, p, a.path); if (np !== a.path) { note(m, p, `Pályát váltott: ${PATH[np].name}.`); a.path = np; a.since = m.day; a.success = 0.3; addStat(m, 'switch'); } }
    // mérés a harmadik pályaév végén: eddig senki sem kerül ki a világból, ezért az évfolyam torzítatlan minta
    const mark = yrs >= 3 && yrs < 4; if (mark) { m.stats['ps:' + d.id] = Math.round(((m.stats['ps:' + d.id] ?? 0) + a.success) * 1000) / 1000; addStat(m, 'pn:' + d.id); }
    if (a.from) { const g = (agg[a.from] ??= [0, 0, 0]); if (mark) { g[0] += a.success; g[1]++; } g[2] += a.success * (0.3 + p.fame) * clamp(yrs / 10, 0.1, 1.5); }
    if (yrs >= 4 && yrs < 5 && a.success > 0.86 && d.fame > 0.4 && I && (I.id === m.focus || a.success > 0.93)) chron(m, 'career', `${p.name}, ${I.short} egykori hallgatója, a szimuláció szerint nemzetközileg jegyzett ${d.name} lett.`, { inst: I.id, who: [p.id], w: 0.42 });
    // kikerülés: a generált végzettek közül csak a jelentősek maradnak hosszú távon
    const age = ageOf(m, p); if (p.you) continue;
    if (age >= 80 || (!p.q && (age >= 68 || (yrs >= 4 && (a.path === 'left' || (p.fame < 0.3 && a.success < 0.8)))))) dropPerson(m, p, age >= 68 ? 'visszavonult' : undefined);
  }
  for (const i of Object.values(m.insts)) { const g = agg[i.id]; if (g && g[1]) i.acc.alumQ = Math.round((0.6 * (i.acc.alumQ ?? 0.5) + 0.4 * (g[0] / g[1])) * 1000) / 1000; else i.acc.alumQ ??= 0.5; i.acc.alumN = g ? g[1] : 0; i.acc.alumW = g ? Math.round(g[2] * 100) / 100 : 0; }
  // a létszám kordában tartása
  const rest = Object.values(m.people).filter((p) => p.kind === 'alum' && !p.q && !p.you && m.day - p.a!.since >= 4 * 365); if (rest.length > 900) { rest.sort((a, b) => (a.a!.success + a.fame) - (b.a!.success + b.fame) || (a.id < b.id ? -1 : 1)); for (const p of rest.slice(0, rest.length - 900)) dropPerson(m, p); }
  m.stats['alumYear'] = y; void TR;
}
/** A pályák megoszlásának változatossága (0…1, normált entrópia) az összes eddigi végzettre. */
export function pathDiversity(m: MWorld): number {
  const c = PATHS.map((d) => m.stats['path:' + d.id] ?? 0), n = c.reduce((a, b) => a + b, 0); if (!n) return 0; let h = 0; for (const x of c) if (x > 0) h -= (x / n) * dlog(x / n);
  return h / dlog(PATHS.length);
}
