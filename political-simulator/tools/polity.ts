/**
 * Autonóm politikai világ, hosszú távon: a pártprofilok, az intézményi mutatók és a rezsimtípusok alakulása játékos nélkül.
 *   node tools/polity.ts [ország] [évek] [mag] [forgatókönyv|-] [--json]
 * A kimenet rövid összefoglaló: rendszerváltások mindkét irányban okokkal, a világ megoszlása rezsimtípusonként, a játszott ország pártjainak
 * elmozdulása és a kormányváltások ritmusa. A teszt (tests/polity.test.ts) ugyanezt a mérést használja.
 */
import { isResidual } from '../src/world/residual.ts';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { ymd } from '../src/core/calendar.ts';
import { ROW } from '../src/world/data.ts';
import { D, DIMS, REGIMES, dist, label, scores } from '../src/polity/dims.ts';
import { regimeCounts } from '../src/polity/regime.ts';
import { eliteStats } from '../src/polity/view.ts';
import type { World } from '../src/world/types.ts';

export interface PolityRun {
  country: string; years: number; seed: string; secs: number;
  /** a világ megoszlása rezsimtípusonként a kezdőnapon, félidőben és a végén */ counts: number[][];
  /** rendszerváltások: [ország, év, honnan, hová] */ changes: [string, number, number, number][]; up: number; down: number;
  /** hány (szuverén) ország rezsimje változott legalább egyszer, és hányé soha */ moved: number; stable: number;
  /** események fajtánként minden országban */ events: Record<string, number>;
  /** az átlagos demokráciaindex a szuverén országokban: kezdet, félidő, vég */ dem: number[];
  /** a játszott ország: mutatók, rezsim, pártok */
  focus: { regime: number[]; dem: number[]; i0: number[]; i1: number[]; log: string[]; parties: { id: string; short: string; real: boolean; from: string; to: string; move: number; d: Record<string, number>; events: Record<string, number>; alive: boolean }[]; elections: number; flips: number; leadChanges: number; longest: number; factions: number };
  /** külföldi pártok átlagos elmozdulása és a radikalizmus, populizmus változásának szórása (van-e mindkét irány) */
  light: { n: number; move: number; radUp: number; radDown: number; popUp: number; popDown: number; demUp: number; demDown: number; born: number };
  /** az állapot a végén (a hívó további ellenőrzéseihez) */ w: World;
}
const sov = (w: World): World['countries'][string][] => Object.values(w.countries).filter((c) => ROW.get(c.id)?.sov && c.pol);
const meanDem = (w: World): number => { const l = sov(w); return l.reduce((a, c) => a + scores(c.pol!.i).dem, 0) / Math.max(1, l.length); };

export function polityRun(country: string, years: number, seed: string, scenario?: string): PolityRun {
  const t0 = Date.now(), w = newGame({ seed, mode: 'observer', country, ...(scenario ? { scenario } : {}) }), n = w.nation, c = w.countries[country];
  const end = w.day + Math.round(years * 365.25), half = w.day + Math.round(years * 182.6), counts = [regimeCounts(w)], dem = [meanDem(w)], fr = [c.pol!.regime], fd = [scores(c.pol!.i).dem];
  const p0 = new Map(n.parties.filter((p) => p.ideo).map((p) => [p.id, [...p.ideo!.v]])), l0 = new Map<string, number[]>(); for (const x of Object.values(w.countries)) for (const p of x.parties) if (p.ideo) l0.set(x.id + '/' + p.id, [...p.ideo.v]);
  let lastY = ymd(w.day).y, mid = false;
  while (w.day < end) { tick(w); const y = ymd(w.day).y; if (y !== lastY) { lastY = y; fr.push(c.pol!.regime); fd.push(scores(c.pol!.i).dem); } if (!mid && w.day >= half) { mid = true; counts.push(regimeCounts(w)); dem.push(meanDem(w)); } }
  counts.push(regimeCounts(w)); dem.push(meanDem(w));
  const changes: PolityRun['changes'] = [], events: Record<string, number> = {}; let moved = 0, stable = 0;
  for (const x of sov(w)) { const P = x.pol!; if (P.hist.length) moved++; else stable++; for (const h of P.hist) changes.push([x.id, ymd(h[0]).y, h[1], h[2]]); for (const e of P.log) events[e.k] = (events[e.k] ?? 0) + 1; }
  changes.sort((a, b) => a[1] - b[1]);
  const els = n.elections.filter((e) => e.kind === 'parliament' && e.simulated), win = els.map((e) => Object.entries(e.seats).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''); let flips = 0, longest = 1, run = 1;
  for (let i = 1; i < win.length; i++) { if (win[i] !== win[i - 1]) { flips++; run = 1; } else run++; longest = Math.max(longest, run); }
  const leads = (n.govs ?? []).map((g) => g.parties?.[0] ?? '').filter(Boolean); let leadChanges = 0; for (let i = 1; i < leads.length; i++) if (leads[i] !== leads[i - 1]) leadChanges++;
  const parties = n.parties.filter((p) => p.ideo && !isResidual(p)).map((p) => { const a = p0.get(p.id) ?? p.ideo!.v0, b = p.ideo!.v, ev: Record<string, number> = {}; for (const e of p.ideo!.log) ev[e.k] = (ev[e.k] ?? 0) + 1;
    return { id: p.id, short: p.short, real: p.real, from: label(a), to: label(b), move: dist(a, b), d: Object.fromEntries(DIMS.map((k, i) => [k, Math.round((b[i] - a[i]) * 100)])), events: ev, alive: p.active }; });
  let ln = 0, lm = 0, radUp = 0, radDown = 0, popUp = 0, popDown = 0, demUp = 0, demDown = 0, born = 0;
  for (const x of Object.values(w.countries)) if (x.id !== country) for (const p of x.parties) if (p.ideo) { const a = l0.get(x.id + '/' + p.id); if (!a) { born++; continue; } const b = p.ideo.v; ln++; lm += dist(a, b); const dr = b[D.rad] - a[D.rad], dp = b[D.pop] - a[D.pop], dd = b[D.dem] - a[D.dem]; if (dr > 0.08) radUp++; if (dr < -0.08) radDown++; if (dp > 0.08) popUp++; if (dp < -0.08) popDown++; if (dd > 0.08) demUp++; if (dd < -0.08) demDown++; }
  return { country, years, seed, secs: (Date.now() - t0) / 1000, counts, changes, up: changes.filter((x) => x[3] < x[2]).length, down: changes.filter((x) => x[3] > x[2]).length, moved, stable, events, dem,
    focus: { regime: fr, dem: fd, i0: c.pol!.i0, i1: c.pol!.i, log: c.pol!.log.map((e) => `${ymd(e.d).y}: ${e.t} | ${e.why.join('; ')}`), parties, elections: els.length, flips, leadChanges, longest, factions: n.parties.reduce((a, p) => a + p.factions.filter((f) => f.by).length, 0) },
    light: { n: ln, move: ln ? lm / ln : 0, radUp, radDown, popUp, popDown, demUp, demDown, born }, w };
}
export function describePolity(r: PolityRun): string {
  const f = r.focus, pc = (x: number): string => (x * 100).toFixed(0), L: string[] = [];
  L.push(`${r.country} ${r.years} év, mag ${r.seed} (${r.secs.toFixed(0)} mp)`);
  L.push(`  világ rezsimtípusonként [libdem, vál.dem, hibrid, vers.aut, aut, tot]: kezdet ${r.counts[0].join('/')}  félidő ${r.counts[1]?.join('/')}  vég ${r.counts[r.counts.length - 1].join('/')}; átlagos demokráciaindex ${r.dem.map(pc).join(' → ')}`);
  L.push(`  rendszerváltás: ${r.changes.length} (javulás ${r.up}, romlás ${r.down}); érintett ország ${r.moved}, változatlan ${r.stable}; események: ${Object.entries(r.events).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  const fc = Object.values(r.w.countries).filter((x) => x.pol?.f0 && x.pol.f0 !== x.pol.form); L.push(`  államforma-váltás: ${fc.length}${fc.length ? ` (${fc.map((x) => `${x.id} ${ymd(x.pol!.fd ?? 0).y}: ${x.pol!.f0} → ${x.pol!.form}`).join('; ')})` : ''}`);
  L.push(`  példák: ${r.changes.slice(0, 14).map((x) => `${x[0]} ${x[1]} ${REGIMES[x[2]].id}→${REGIMES[x[3]].id}`).join('; ')}`);
  L.push(`  ${r.country}: rezsim ${[...new Set(f.regime)].length > 1 ? f.regime.map((x) => x).join('') : REGIMES[f.regime[0]].name + ' végig'}; demokráciaindex ${pc(f.dem[0])} → ${pc(f.dem[f.dem.length - 1])} (min ${pc(Math.min(...f.dem))}, max ${pc(Math.max(...f.dem))}); mutatók ${f.i0.map(pc).join(' ')} → ${f.i1.map(pc).join(' ')}`);
  L.push(`  választás ${f.elections}, győztesváltás ${f.flips}, kormányfőpárt-váltás ${f.leadChanges}, leghosszabb győzelmi sorozat ${f.longest}, politikus szervezte áramlat ${f.factions}`);
  for (const p of f.parties.slice(0, 12)) L.push(`    ${p.short.padEnd(14)} ${p.real ? 'dok' : 'új '} ${p.alive ? ' ' : '†'} ${p.from} → ${p.to} (elmozdulás ${pc(p.move)}; rad ${p.d.rad}, pop ${p.d.pop}, dem ${p.d.dem}, jog ${p.d.law}) [${Object.entries(p.events).map(([k, v]) => `${k} ${v}`).join(', ')}]`);
  for (const l of f.log.slice(0, 8)) L.push(`    ${l.slice(0, 230)}`);
  L.push(`  külföldi pártok: ${r.light.n} (új: ${r.light.born}), átlagos elmozdulás ${pc(r.light.move)}; radikalizmus ↑${r.light.radUp} ↓${r.light.radDown}, populizmus ↑${r.light.popUp} ↓${r.light.popDown}, dem. elkötelezettség ↑${r.light.demUp} ↓${r.light.demDown}`);
  return L.join('\n');
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), json = args.includes('--json'), [country = 'HUN', years = '50', seed = 'p1', scenario] = args.filter((a) => a !== '--json');
  const r = polityRun(country, +years, seed, scenario && scenario !== '-' ? scenario : undefined);
  if (json) { const { w, ...rest } = r; let noWhy = 0, formChanged = 0; for (const c of Object.values(w.countries)) if (c.pol) { for (const e of c.pol.log) if ((e.k === 'up' || e.k === 'down') && !e.why.length) noWhy++; if (c.pol.f0 && c.pol.f0 !== c.pol.form) formChanged++; }
    console.log(JSON.stringify({ ...rest, noWhy, formChanged, bytes: JSON.stringify(w).length, elite: eliteStats(w) })); }
  else console.log(describePolity(r));
}
