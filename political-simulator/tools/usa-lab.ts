/**
 * Az amerikai mély modell mérőprogramja: kezdőállapot, méret tárolónként, építési idő, a lépések ideje a költségterv korlátaihoz mérve, a valós személyek aránya, a személyek száma fajtánként,
 * a pártok és áramlatok súlya évente. Önálló futás a világ többi része nélkül (src/usa/lab.ts).
 *
 * Használat: node tools/usa-lab.ts [mag] [évek=12]
 *            node tools/usa-lab.ts valasztas [mag,mag,…] [évek=100] [fájl]   – a választások jelentése (tools/usa-lab-elections.ts)
 *            node tools/usa-lab.ts intezmeny [mag,mag,…] [évek=40] [fájl]    – az intézmények jelentése (egy folyamat, a magok egymás után; a nyers mérés a fájlba kerül)
 *            node tools/usa-lab.ts intezmeny fajl <fájl>[,<fájl>…]           – jelentés korábbi mérésekből
 *            node tools/usa-lab.ts telepules [mag,mag,…] [évek=25] <fájl> --fic <modul>[:<megye>[:<eltolás>]] – a kitalált település hosszú futásai (tools/fic-lab.ts)
 * A `--fic` kapcsoló az első és az `intezmeny` alakkal is használható: ugyanaz a mérés bekapcsolt világmodullal.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import type { UsState } from '../src/usa/types.ts';
import { CAPS } from '../src/usa/types.ts';
import { iso, weekday, ymd } from '../src/core/calendar.ts';
import { initUs, usDay, usMonth, validate } from '../src/usa/index.ts';
import { labEconomy, labStep } from '../src/usa/lab.ts';
import { holder, officesOf, tallyFed, tallyStates } from '../src/usa/seats.ts';
import { isReal } from '../src/usa/log.ts';
import { startSummary } from '../src/usa/start.ts';
import { currents, live, polarisation } from '../src/usa/parties.ts';
import { measureInst, reportInst, type InstRun } from './usa-lab-inst.ts';
import type { FicOpts } from '../src/usa/fiction-types.ts';

/** `--fic <modul>[:megye[:eltolás]]`: a kapcsoló kikerül a paraméterek közül, a többi helye nem változik. */
const FIC: { fic?: FicOpts } = await (async () => { const i = process.argv.indexOf('--fic'); if (i < 0) return {}; const v = process.argv[i + 1]; if (!v) throw new Error('--fic után a modul azonosítója kell'); process.argv.splice(i, 2); return { fic: (await import('./fic-lab.ts')).parseFic(v) }; })();
const pc = (x: number, d = 1): string => (100 * x).toFixed(d) + '%';

// ================================================================ intézményi jelentés (tools/usa-lab-inst.ts)
/** `intezmeny <mag,mag,…> <évek> [fájl]`: a nyers mérés minden mag után a fájlba kerül; `intezmeny fajl <fájl>`: jelentés egy korábbi mérésből. */
function institutions(argv: readonly string[]): void {
  if (argv[0] === 'fajl') { console.log(reportInst(argv[1].split(',').flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as InstRun[]))); return; }
  const seeds = (argv[0] ?? 'i1,i2,i3').split(',').filter(Boolean), years = Number(argv[1] ?? 40), runs: InstRun[] = []; if (!(years > 0)) throw new Error('hibás évszám: ' + argv[1]);
  for (const s of seeds) { runs.push(measureInst(s, years, FIC)); if (argv[2]) writeFileSync(argv[2], JSON.stringify(runs)); } console.log(reportInst(runs));
}

if (process.argv[2] === 'telepules') { const L = await import('./fic-lab.ts'), [seeds = 'f1,f2,f3', years = '25', file] = process.argv.slice(3); if (!FIC.fic || !file) throw new Error('telepules: --fic <modul> és fájl kell'); L.runAll(seeds, file, (s) => L.engineRun(FIC.fic!, s, Number(years))); process.exit(0); }
if (process.argv[2] === 'valasztas') { if (FIC.fic) throw new Error('a választási jelentés a világmodul nélkül készül'); await (await import('./usa-lab-elections.ts')).main(process.argv.slice(3)); process.exit(0); }
if (process.argv[2] === 'intezmeny') { institutions(process.argv.slice(3)); process.exit(0); }
const seed = process.argv[2] ?? 'usa-lab', years = Number(process.argv[3] ?? 12), log = (...a: unknown[]): void => console.log(...a);
const make = (s: string): World => newGame({ seed: s, mode: 'observer', country: 'HUN' }), size = (x: unknown): number => JSON.stringify(x)?.length ?? 0;
const q = (a: number[], p: number): number => a[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0;

// ---------------------------------------------------------------- építési idő
const worlds = Array.from({ length: 9 }, (_, i) => make(i ? `${seed}/${i}` : seed)), T = worlds.map((w) => { const t = performance.now(); initUs(w, FIC); return performance.now() - t; });
const w = worlds[0], us = w.us!, warm = T.slice(1).sort((a, b) => a - b);

// ---------------------------------------------------------------- kezdőállapot
const summary = startSummary(w), fed = (u: UsState): string => { const h = tallyFed(u, 'H'), s = tallyFed(u, 'S'), g = tallyStates(u).gov, [a, b] = u.env.top; return `képviselőház ${h.seats[a] ?? 0}–${h.seats[b] ?? 0}, független ${h.ind}, üres ${h.vac}; Szenátus ${s.seats[a] ?? 0}–${s.seats[b] ?? 0}, független ${s.ind}, üres ${s.vac}; kormányzók ${g[a] ?? 0}–${g[b] ?? 0}`; };
log(`\n== Kezdőállapot (${iso(w.day)}, mag: ${seed})`); log(fed(us)); log(`dokumentált elemek: ${summary.doc}, becsült helyek: ${summary.est}, függő változások: ${summary.pend.length}, ellenőrzési hibák: ${validate(w).length}`);
const byDay = new Map<number, number>(); for (const p of summary.pend) byDay.set(p.d, (byDay.get(p.d) ?? 0) + 1); log('függő változások naponta: ' + [...byDay].map(([d, n]) => `${iso(d)}: ${n}`).join(', '));

const box = (u: UsState): Map<string, number> => new Map(Object.entries(u).map(([k, v]): [string, number] => [k, size(v)])), at0 = box(us), total0 = size(us);

// ---------------------------------------------------------------- lépések ideje: négy év
// kétszer mérve: a folyamat első futása a fordító bemelegedését és az első használatkor kibomló táblákat is tartalmazza, a második (másik világon) az üzemi érték
// szerkezeti hónap: február, május, augusztus, november (ekkor frissül a pártok képe, és ekkor fut a választói modell szerkezeti számítása)
const KINDS = ['csendes nap', 'vasárnap', 'hónap eleje', 'szerkezeti hónap', 'január 1.', 'naptári tétel napja'] as const, LIMIT = [0.02, 2, 12, 12, 12, 80];
interface Times { S: number[][]; slow: [number, string][] }
function timing(s: string): Times {
  const o: Times = { S: KINDS.map(() => []), slow: [] }, v = make(s); initUs(v, FIC); const stop = v.day + 1461;
  while (v.day < stop) {
    v.day++; const t = ymd(v.day), cal = v.us!.el.cal, due = cal.length > 0 && cal[0][0] <= v.day; if (t.d === 1) labEconomy(v);
    const a = performance.now(); if (t.d === 1) usMonth(v); usDay(v); const ms = performance.now() - a, k = t.d === 1 ? (t.m === 1 ? 4 : t.m % 3 === 2 ? 3 : 2) : due ? 5 : weekday(v.day) === 0 ? 1 : 0; o.S[k].push(ms); o.slow.push([ms, iso(v.day)]);
  }
  return o;
}
const runs: [string, Times][] = [['első futás a folyamatban', timing(`${seed}/idő`)], ['második futás', timing(`${seed}/idő2`)]];

// ---------------------------------------------------------------- évek
const KEEP = ['P', 'VP', 'C', 'J', 'H', 'D', 'S', 'G', 'LG', 'AG', 'SS', 'M'] as const;
const people = (u: UsState): string => { const P = Object.values(u.ppl.a), n = (f: (p: (typeof P)[number]) => boolean): number => P.filter(f).length; return `kitalált: hivatalban ${n((p) => p.of !== undefined)}, várományos ${n((p) => p.of === undefined && p.out === undefined && p.dead === undefined)}, visszavonult vagy elhunyt ${n((p) => p.of === undefined && (p.out !== undefined || p.dead !== undefined))}; valós pályacsonk ${Object.keys(u.ppl.r).length}`; };
const real = (u: UsState): string => { let n = 0, r = 0; const by = KEEP.map((k) => { const L = officesOf(u, k); let a = 0; for (const of of L) if (isReal(holder(u, of)?.h ?? '')) a++; n += L.length; r += a; return `${k} ${pc(a / Math.max(1, L.length), 0)}`; }); return `összesen ${pc(r / n)} (${r}/${n}); ${by.join(', ')}`; };
const rows: string[] = [], year = (): void => {
  rows.push(`\n${ymd(w.day).y}: ${size(us)} bájt; ${fed(us)}; megítélés ${us.env.ap.toFixed(1)}; programtávolság ${polarisation(us).toFixed(3)}`, `  valós betöltők: ${real(us)}`, `  személyek: ${people(us)}`);
  for (const p of live(us)) { const c = currents(p); rows.push(`  ${p.n}: szavazatarány ${pc(p.v)}, szervezettség ${pc(p.org, 0)}${c.length > 1 ? '; ' + c.map((x) => `${x.n} ${pc(x.w, 0)}`).join(', ') : ''}`); }
};
year(); const end = w.day + Math.round(years * 365.25), r0 = performance.now(); let bad = 0, last = ymd(w.day).y; while (w.day < end) { labStep(w); const t = ymd(w.day); if (t.d === 1) bad += validate(w).length; if (t.y !== last && t.m === 1 && t.d === 2) { last = t.y; year(); } }
const run = performance.now() - r0;

log(`\n== Méret tárolónként (bájt; indulás → ${years} év után; korlát: ${CAPS.bytesStart} induláskor, ${CAPS.bytesJan1} január 1-jén)`); const at1 = box(us);
for (const [k, n] of [...at0].sort((a, b) => b[1] - a[1])) log(`${k.padEnd(8)}${String(n).padStart(9)}${String(at1.get(k) ?? 0).padStart(9)}`); log(`${'összesen'.padEnd(8)}${String(total0).padStart(9)}${String(size(us)).padStart(9)}`);
log(`\n== Építési idő (ms)\nelső hívás (az adatcsomag kibontásával) ${T[0].toFixed(0)}; további világok: legjobb ${warm[0].toFixed(1)}, középső ${q(warm, 0.5).toFixed(1)}, legrosszabb ${warm.at(-1)!.toFixed(1)} (korlát 40)`);
for (const [name, { S, slow }] of runs) {
  log(`\n== Lépések ideje négy év alatt, ${name} (ms)\n` + 'fajta'.padEnd(22) + ['darab', 'középső', '90%', 'legnagyobb', 'korlát'].map((x) => x.padStart(12)).join(''));
  KINDS.forEach((k, i) => { const a = S[i].sort((x, y) => x - y); if (a.length) log(k.padEnd(22) + [String(a.length), q(a, 0.5).toFixed(3), q(a, 0.9).toFixed(3), a.at(-1)!.toFixed(2), String(LIMIT[i])].map((x) => x.padStart(12)).join('') + (q(a, 0.5) > LIMIT[i] ? '  a középső érték a korlát fölött' : a.at(-1)! > LIMIT[i] ? '  a legnagyobb a korlát fölött' : '')); });
  const sum = slow.reduce((s, x) => s + x[0], 0); log(`négy év összesen ${sum.toFixed(0)} ms, évente ${(sum / 4).toFixed(0)} ms; a leglassabb napok: ` + slow.sort((a, b) => b[0] - a[0]).slice(0, 6).map(([m, d]) => `${d} ${m.toFixed(1)}`).join(', '));
}
log(`\n== ${years} év (havi ellenőrzéssel ${run.toFixed(0)} ms; ellenőrzési hibák: ${bad}; a tartalmi őr által visszatartott bejegyzések: ${us.log.bad})`); for (const r of rows) log(r);
