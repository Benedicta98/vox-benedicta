/**
 * A szimulált világ éves panelje: egy játékos nélküli világ minden szuverén országának rezsimtípusa és demokráciaindexe január 1-jén,
 * a fordulópontok listája (a típus előtte és utána) és a besorolásváltások okai. A program csak mér: a motor véletlenfolyamaihoz és állapotához nem nyúl.
 *
 *   node tools/bench/sim-panel.ts <játszott ország> <mag> <évek> <ki.json> [forgatókönyv] [--focus]
 *
 * A panel alakja (a tools/bench/panel-stats.ts bemenete): { src:'sim', label, y0, n, countries: { ISO3: { cls:number[n+1], idx:number[n+1], … } } }.
 *   A 0. bejegyzés a kezdőállapot (az első nap, amikor a politikai profilok elkészültek: a kezdőnap utáni első hónap vége, y0 éve), a t. az y0+t év január 1-je. A cls a src/polity/dims.ts REGIMES sorszáma (0 libdem … 5 total), az idx a scores().dem.
 * További mezők (a panel-stats figyelmen kívül hagyhatja):
 *   countries[X].ind: évente a tíz mutató százalékban (INDS sorrend); aux: évente [stabilitás, elégedettség, mozgósítás, junta 0/1, nem választott 0/1, kormányoldal dem, law] (%); pop: népesség (millió) a kezdetkor.
 *   events: { c, d, k, b, a, a1, i0, i1 } – ország, nap, fajta (PolityEvent.k), típus az esemény előtt / a nap végén / egy évvel később, index az esemény előtt / a nap végén.
 *   changes: { c, d, f, t, w, ev } – besorolásváltás; w: az előző legfeljebb három évben (de legfeljebb az előző váltásig) az index elmozdulása okonként;
 *            ev: az előző két év fordulópontjai. Az okok a motor saját „cum” nyilvántartásából (regime.ts: add); a gov± két részre bontva: drive± a futó
 *            vitatott átalakítás területén (contest.ts), gov± minden más (szándék átalakítás nélkül és a havi véletlen tag).
 *   focusRow (csak --focus mellett): { id, cls, idx, ind, aux } – a játszott ország ugyanilyen éves sora. Külön mezőben áll, mert ott a saját, folyamatos képlet mozgatja a mutatókat:
 *            az összesített statisztikákba (countries) nem számít bele.
 *   flows: osztály → ok → [emelkedések összege, esések összege, darab] az indexen, és cm: osztály → országhónapok, évtizedenként.
 */
import { writeFileSync } from 'node:fs';
import { newGame } from '../../src/game/newgame.ts'; import { tick } from '../../src/game/tick.ts'; import { ymd } from '../../src/core/calendar.ts';
import { ROW } from '../../src/world/data.ts'; import { I, NI, scores } from '../../src/polity/dims.ts'; import { AREAS } from '../../src/polity/contest.ts';
import type { Country, Polity, PolityEvent, World } from '../../src/world/types.ts';

const args = process.argv.slice(2), withFocus = args.includes('--focus'), [focus, seed, yrs, out, scenario] = args.filter((x) => x !== '--focus'), N = Number(yrs);
if (!focus || !seed || !(N > 0) || !out) { console.error('node tools/bench/sim-panel.ts <ország> <mag> <évek> <ki.json> [forgatókönyv] [--focus]'); process.exit(2); }
const r4 = (x: number): number => Math.round(x * 1e4) / 1e4, iso = (d: number): string => { const t = ymd(d); return `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`; };
/** az index deriváltja a mutatók szerint (a leggyengébb versenymutató külön súlyt kap) */
function grad(i: number[]): number[] {
  const g = new Array<number>(NI).fill(0), E3 = [I.elect, I.opp, I.press], m = E3.reduce((a, b) => (i[b] < i[a] ? b : a));
  for (const k of E3) g[k] += 0.1; g[m] += 0.2; for (const k of [I.courts, I.parl, I.checks, I.auton, I.rights]) g[k] += 0.064; g[I.civil] += 0.1; g[I.corr] -= 0.08; return g;
}
interface Tr { P: Polity; raw?: Record<string, number[]>; snap: Record<string, number[]>; pend: Record<string, number[]>; i: number[]; dem: number; cls: number; nh: number; win: { d: number; w: Record<string, number> }[]; lastCh: number }
const T = new Map<string, Tr>(), seen = new WeakSet<PolityEvent>();
const sync = (t: Tr): void => { for (const [k, a] of Object.entries(t.raw ?? {})) { const s = (t.snap[k] ??= new Array<number>(NI).fill(0)); for (let j = 0; j < NI; j++) { const d = a[j] - s[j]; if (d) { (t.pend[k] ??= new Array<number>(NI).fill(0))[j] += d; s[j] = a[j]; } } } };
/** az ország figyelése: a „cum” mezőt olvasó-író párral helyettesíti, hogy a besorolásváltáskor törölt értékek se vesszenek el (a motor viselkedése azonos marad) */
function watch(c: Country): Tr {
  const P = c.pol!, t: Tr = { P, raw: P.cum, snap: {}, pend: {}, i: [...P.i], dem: scores(P.i).dem, cls: P.regime, nh: P.hist.length, win: [], lastCh: -1e9 };
  for (const [k, a] of Object.entries(P.cum ?? {})) t.snap[k] = [...a];
  Object.defineProperty(P, 'cum', { configurable: true, enumerable: true, get: () => t.raw, set: (v) => { sync(t); t.raw = v; t.snap = {}; for (const [k, a] of Object.entries((v ?? {}) as Record<string, number[]>)) t.snap[k] = [...a]; } });
  for (const e of P.log) seen.add(e); return t;
}
const t0 = Date.now(), w: World = newGame({ seed, mode: 'observer', country: focus, ...(scenario ? { scenario } : {}) });
const sov = (): Country[] => Object.values(w.countries).filter((c) => c.id !== w.focus && ROW.get(c.id)?.sov && c.pol);
interface Row { cls: number[]; idx: number[]; ind: number[][]; aux: number[][]; pop: number }
const C: Record<string, Row> = {}, FR: Row = { cls: [], idx: [], ind: [], aux: [], pop: 0 }, events: { c: string; d: string; k: string; b: number; a: number; a1: number; i0: number; i1: number; day: number }[] = [], changes: { c: string; d: string; f: number; t: number; w: Record<string, number>; ev: string[] }[] = [];
const flows: Record<string, [number, number, number]>[][] = [], cm: number[][] = [], hist = new Map<string, [number, number][]>();
let y0 = -1, res = 0, tot = 0;
for (;;) {
  tick(w); const t = ymd(w.day), first = y0 < 0 && sov().length > 150;
  if (first || (t.m === 1 && t.d === 1)) {
    if (first) y0 = t.y;
    if (y0 >= 0) { const f = withFocus ? w.countries[focus] : undefined; if (f) FR.pop ||= r4(f.demo.pop);
      for (const c of f?.pol ? [...sov(), f] : sov()) { const P = c.pol!, r = c === f ? FR : (C[c.id] ??= { cls: [], idx: [], ind: [], aux: [], pop: r4(c.demo.pop) }), p = (x: number): number => Math.round(100 * x);
        r.cls.push(P.regime); r.idx.push(r4(scores(P.i).dem)); r.ind.push(P.i.map((x) => Math.round(1000 * x) / 10)); r.aux.push([p(c.stability), Math.round(c.satisfaction), p(P.mob), P.junta ? 1 : 0, P.unel ? 1 : 0, p(P.g?.[0] ?? 0), p(P.g?.[1] ?? 0)]); }
      if ((t.y - y0) % 5 === 0) console.error(`${focus} ${seed} ${t.y - y0}/${N} év, ${Math.round((Date.now() - t0) / 1000)} mp`);
      if (t.y - y0 >= N) break; } }
  if (y0 < 0) continue;
  const dec = Math.floor((t.y - y0) / 10), F = (flows[dec] ??= [0, 1, 2, 3, 4, 5].map(() => ({}))), M = (cm[dec] ??= [0, 0, 0, 0, 0, 0]);
  for (const c of sov()) { const P = c.pol!; let s = T.get(c.id); if (!s || s.P !== P) { s = watch(c); T.set(c.id, s); if (!hist.has(c.id)) hist.set(c.id, [[-1e9, P.regime]]); continue; }
    let diff = false; for (let k = 0; k < NI; k++) if (P.i[k] !== s.i[k]) { diff = true; break; }
    const b = s.cls, i0 = s.dem; if (t.d === 1) M[b]++;
    if (diff) { sync(s); const g0 = grad(s.i), g1 = grad(P.i), g = g0.map((x, k) => (x + g1[k]) / 2), dem = scores(P.i).dem, W: Record<string, number> = {}; let lin = 0;
      const cg = P.cg, ks = cg ? AREAS[cg.a].ks : [];
      for (const [k, a] of Object.entries(s.pend)) for (let j = 0; j < NI; j++) if (a[j]) { const v = a[j] * g[j], q = (k === 'gov-' || k === 'gov+') && ks.includes(j) && a[j] * cg!.dir > 0 ? (cg!.dir > 0 ? 'drive+' : 'drive-') : k; W[q] = (W[q] ?? 0) + v; lin += v; }
      s.pend = {}; const rest = dem - s.dem - lin; res += Math.abs(rest); tot += Math.abs(dem - s.dem); if (Math.abs(rest) > 1e-6) W['(nemlineáris)'] = rest;
      for (const [k, v] of Object.entries(W)) { const f = (F[b][k] ??= [0, 0, 0]); f[v > 0 ? 0 : 1] += v; f[2]++; }
      s.win.push({ d: w.day, w: W }); while (s.win.length && s.win[0].d < w.day - 1096) s.win.shift(); s.i = [...P.i]; s.dem = dem; }
    s.cls = P.regime;
    for (let n = P.log.length - 1; n >= 0; n--) { const e = P.log[n]; if (seen.has(e)) break; seen.add(e); if (e.k === 'up' || e.k === 'down') continue; events.push({ c: c.id, d: iso(e.d), k: e.k, b, a: P.regime, a1: -1, i0: r4(i0), i1: r4(s.dem), day: e.d }); }
    if (P.hist.length > s.nh) { for (const h of P.hist.slice(s.nh)) { hist.get(c.id)!.push([h[0], h[2]]); const W: Record<string, number> = {}; for (const x of s.win) if (x.d > s.lastCh) for (const [k, v] of Object.entries(x.w)) W[k] = (W[k] ?? 0) + v;
        for (const k of Object.keys(W)) { W[k] = r4(W[k]); if (Math.abs(W[k]) < 0.001) delete W[k]; }
        changes.push({ c: c.id, d: iso(h[0]), f: h[1], t: h[2], w: W, ev: events.filter((e) => e.c === c.id && e.day > h[0] - 731 && e.day <= h[0]).map((e) => `${e.d.slice(0, 7)}:${e.k}`) }); s.lastCh = h[0]; } s.nh = P.hist.length; } }
}
const end = w.day; for (const e of events) { if (e.day + 365 > end) continue; for (const [d, k] of hist.get(e.c)!) if (d <= e.day + 365) e.a1 = k; }
for (const f of flows) for (const o of f) for (const v of Object.values(o)) { v[0] = r4(v[0]); v[1] = r4(v[1]); }
for (const [id, r] of Object.entries(C)) if (r.cls.length !== N + 1) { console.error(`hiányos panel: ${id} (${r.cls.length})`); delete C[id]; }
writeFileSync(out, JSON.stringify({ src: 'sim', label: `${focus} ${seed} ${N}`, focus, seed, y0, n: N, secs: Math.round((Date.now() - t0) / 1000), nonlin: r4(res / Math.max(1e-9, tot)), ...(withFocus ? { focusRow: { id: focus, ...FR } } : {}), countries: C, events: events.map(({ day: _, ...e }) => e), changes, flows, cm }));
console.error(`${focus} ${seed} kész: ${Object.keys(C).length} ország, ${events.length} esemény, ${changes.length} váltás, ${Math.round((Date.now() - t0) / 1000)} mp → ${out}`);
