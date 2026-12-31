/**
 * A többi ország gazdaságának és bizalmának éves mérése egy játékos nélküli világban: visszaesések, hatalomátvételek, államcsődök, külkereskedelem, szankciók, intézményi bizalom.
 * A program csak mér: a motor véletlenfolyamaihoz és állapotához nem nyúl.
 *
 *   node tools/bench/economy.ts <játszott ország> <mag> <évek> <ki.json> [a mérendő motor app-könyvtára; alapértelmezés: ez a példány]
 *   node tools/bench/economy.ts --table <ki1.json> [<ki2.json> …]      – összesítés a dokumentált növekedési szórás mellé (data/world/countries.json, a legutóbbi közölt évek)
 *
 * rows[ország]: évente [rezsim, tényleges éves növekedés %, stabilitás, bizalom, elégedettség, egy főre jutó jövedelem (vásárlóerő-paritáson, ezer dollár), adósság, export (szorzóval), folyamatban lévő visszaesés 0/1].
 * A növekedés a reál-GDP január 1-jei értékeinek aránya, tehát naptári éves növekedés, mint a forrásban.
 */
import { readFileSync, writeFileSync } from 'node:fs'; import { dirname, resolve } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
type Row = number[]; interface Out { focus: string; seed: string; years: number; rows: Record<string, Row[]>; ev: [string, number, string, number][]; crises: [string, number][]; sanc: { on: string; by: string; why: string; y0: number; y1: number | null }[]; focusRow: number[][]; glob: number[][]; secs: number }
const pct = (a: number, b: number): string => (b ? (100 * a / b).toFixed(1) : '–').padStart(5);
const G = (r: number): string => (r <= 1 ? 'D' : r === 2 ? 'H' : r === 3 ? 'C' : 'Z');

if (process.argv[2] === '--table') {
  const show = (n: string, l: number[]): void => { const s = [...l].sort((a, b) => a - b), q = (f: number): string => (s.length ? s[Math.floor(f * (s.length - 1))] : NaN).toFixed(1); console.log(`${n.padEnd(30)} n ${String(l.length).padStart(5)}  <0 ${pct(l.filter((x) => x < 0).length, l.length)}  <-2 ${pct(l.filter((x) => x < -2).length, l.length)}  <-5 ${pct(l.filter((x) => x < -5).length, l.length)}  <-10 ${pct(l.filter((x) => x < -10).length, l.length)}  1% ${q(0.01)}  5% ${q(0.05)}  50% ${q(0.5)}  95% ${q(0.95)}`); };
  const doc: Record<string, number[]> = {}, docN: Record<string, number[]> = {};
  const { newGame } = await import('../../src/game/newgame.ts'), { tick } = await import('../../src/game/tick.ts'); const w = newGame({ seed: 'doc', mode: 'observer', country: 'HUN' }); for (let i = 0; i < 35; i++) tick(w);
  for (const r of (JSON.parse(readFileSync(resolve(HERE, 'data/world/countries.json'), 'utf8')) as { rows: { id: string; sov: number; growth: [number, number | null][] | null }[] }).rows) { const P = w.countries[r.id]?.pol; if (!r.sov || !P) continue; for (const [y, g] of r.growth ?? []) if (g !== null) for (const k of [G(P.r0), 'összes']) { (doc[k] ??= []).push(g); if (y >= 2023) (docN[k] ??= []).push(g); } }
  for (const k of ['összes', 'D', 'H', 'C', 'Z']) { show(`forrás, 2023–2025: ${k}`, docN[k] ?? []); show(`forrás, régebbi évekkel: ${k}`, doc[k] ?? []); }
  const P = process.argv.slice(3).map((f) => JSON.parse(readFileSync(f, 'utf8')) as Out), S: Record<string, number[]> = {};
  for (const o of P) for (const l of Object.values(o.rows)) for (let i = 1; i < l.length; i++) for (const k of [G(l[i - 1][0]), 'összes']) (S[k] ??= []).push(l[i][1]);
  for (const k of ['összes', 'D', 'H', 'C', 'Z']) show(`szimuláció: ${k}`, S[k] ?? []);
  const yrs = P.reduce((a, o) => a + o.years, 0), cy = P.reduce((a, o) => a + Object.values(o.rows).reduce((x, l) => x + l.length - 1, 0), 0), n = (k: string): number => P.reduce((a, o) => a + o.ev.filter((e) => e[2] === k).length, 0);
  console.log(`világévek ${yrs}, országévek ${cy}`); console.log(`visszaesés/év a világban ${(n('recess') / yrs).toFixed(1)}; hatalomátvétel ${(n('coup') / yrs).toFixed(2)} (ebből D/H ${(P.reduce((a, o) => a + o.ev.filter((e) => e[2] === 'coup' && e[3] <= 2).length, 0) / yrs).toFixed(2)}); államcsőd ${(P.reduce((a, o) => a + o.crises.length, 0) / yrs).toFixed(2)}; megnyitás ${(['opening', 'pact', 'revolt', 'restore'].reduce((a, k) => a + n(k), 0) / yrs).toFixed(2)}`);
  for (let a = 0; a < Math.max(...P.map((o) => o.years)); a += 25) { const L = P.flatMap((o) => o.glob.slice(a, a + 25)), m = (j: number): string => (L.reduce((x, r) => x + r[j], 0) / L.length).toFixed(3), F = P.flatMap((o) => o.focusRow.slice(a + 1, a + 26)), f = (j: number): string => (F.reduce((x, r) => x + r[j], 0) / Math.max(1, F.length)).toFixed(2); console.log(`${a}–${a + 25}. év: világ reálnövekedése ${m(0)}%, átlagos bizalom ${m(1)}, stabilitás ${m(2)}, elégedettség ${m(3)}, export/GDP ${m(4)}, melegedés ${m(5)}, medián jövedelem ${m(6)} | játszott ország: növekedés ${f(0)}%, 0 alatt ${pct(F.filter((r) => r[0] < 0).length, F.length)}%, adósság ${f(1)}, elégedettség ${f(2)}`); }
  const C = P.flatMap((o) => o.sanc.filter((s) => s.why === 'coup').map((s) => [s.y1 === null ? null : s.y1 - s.y0, o.years - s.y0] as const)), done = C.filter((x) => x[0] !== null).map((x) => x[0]!).sort((a, b) => a - b); console.log(`hatalomátvétel miatti szankció ${C.length}, lezárult ${done.length}, a lezártak hosszának mediánja ${done.length ? done[done.length >> 1].toFixed(1) : '–'} év`);
  process.exit(0);
}
const [focus, seed, yrs, out, eng] = process.argv.slice(2), N = Number(yrs), E = pathToFileURL(resolve(eng ?? HERE, 'src') + '/').href;
if (!focus || !seed || !(N > 0) || !out) { console.error('node tools/bench/economy.ts <ország> <mag> <évek> <ki.json> [motor]'); process.exit(2); }
const { newGame } = (await import(E + 'game/newgame.ts')) as typeof import('../../src/game/newgame.ts'), { tick } = (await import(E + 'game/tick.ts')) as typeof import('../../src/game/tick.ts'), { ymd } = (await import(E + 'core/calendar.ts')) as typeof import('../../src/core/calendar.ts'), { ROW } = (await import(E + 'world/data.ts')) as typeof import('../../src/world/data.ts'), { tradeMult } = (await import(E + 'diplomacy/state.ts')) as typeof import('../../src/diplomacy/state.ts');
const r3 = (x: number): number => Math.round(1000 * x) / 1000, t0 = Date.now(), w = newGame({ seed, mode: 'observer', country: focus }), O: Out = { focus, seed, years: N, rows: {}, ev: [], crises: [], sanc: [], focusRow: [], glob: [], secs: 0 }, real: Record<string, number> = {}, debt: Record<string, number> = {}, seen = new Map<string, number>(); let y0 = -1, W0 = 0;
const L = (): (typeof w.countries)[string][] => Object.values(w.countries).filter((c) => ROW.get(c.id)?.sov && c.pol);
for (;;) { const pre: Record<string, number> = {}; for (const c of L()) pre[c.id] = c.pol!.regime; tick(w); const t = ymd(w.day); if (y0 < 0 && L().length < 150) continue; const first = y0 < 0; if (first) { y0 = t.y; }
  if (t.d === 1 || first) for (const c of L()) { if (debt[c.id] !== undefined && c.eco.debt < 0.7 * debt[c.id]) O.crises.push([c.id, r3((w.day - w.start) / 365.25)]); debt[c.id] = c.eco.debt; }
  for (const c of L()) { const s = seen.get(c.id) ?? w.start; for (const e of c.pol!.log) if (e.d > s) O.ev.push([c.id, r3((e.d - w.start) / 365.25), e.k, pre[c.id]]); seen.set(c.id, w.day); }
  if (!first && !(t.m === 1 && t.d === 1)) continue; const l = L(); let R = 0, ex = 0, gd = 0; const inc: number[] = [];
  for (const c of l) { const e = c.eco, g = real[c.id] ? 100 * (e.real / real[c.id] - 1) : 0, m = tradeMult(w, c.id, c.partners[0]?.[0] ?? 'USA'); real[c.id] = e.real; R += e.real; ex += e.expo * e.gdp; gd += e.gdp; inc.push(e.real / c.demo.pop);
    const row = [c.pol!.regime, r3(g), r3(c.stability), r3(e.trust), r3(c.satisfaction), r3(e.real / c.demo.pop), r3(e.debt), r3(e.expo * m), (c as { rec?: { on?: number } }).rec?.on ? 1 : 0]; if (c.id === focus) O.focusRow.push([r3(g), r3(e.debt), r3(focus === c.id ? w.nation.satisfaction : 0)]); else (O.rows[c.id] ??= []).push(row); }
  inc.sort((a, b) => a - b); const A = (f: (c: (typeof l)[number]) => number): number => r3(l.reduce((a, c) => a + f(c), 0) / l.length); O.glob.push([r3(W0 ? 100 * (R / W0 - 1) : 0), A((c) => c.eco.trust), A((c) => c.stability), A((c) => c.satisfaction), r3(ex / gd), r3(w.global.temp), r3(inc[inc.length >> 1])]); W0 = R;
  if (t.y - y0 >= N) break; }
O.sanc = (w.intl?.sanctions ?? []).filter((s) => !s.doc).map((s) => ({ on: s.on, by: s.by, why: s.why, y0: r3((s.since - w.start) / 365.25), y1: s.ended ? r3((s.ended - w.start) / 365.25) : null }));
O.secs = Math.round((Date.now() - t0) / 1000); writeFileSync(out, JSON.stringify(O)); console.error(`${focus} ${seed} kész, ${O.secs} mp → ${out}`);
