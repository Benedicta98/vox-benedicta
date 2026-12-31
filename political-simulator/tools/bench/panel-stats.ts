/**
 * Éves rezsimpanelek közös statisztikái (dokumentált és szimulált panelre ugyanaz a számítás). Tiszta számítás, a motort nem futtatja.
 *   node tools/bench/panel-stats.ts <panel.json>… [--json] [--each] [--common <panel.json>] [--from <év>] [--to <év>]
 * Panel: { src: 'doc'|'sim', label, y0, n, countries: { ISO3: { cls: number[n+1], idx: number[n+1] } } }; a hiányzó év: null (csak az elején vagy a végén).
 * --json   gépi kimenet: { panels, pooled: Stats, each: Stats[] }   --each  a táblázatban panelenként is
 * --common csak a megadott panelben szereplő országok   --from/--to  y0-hoz viszonyított évek (0 = az első év), mindkét vége beleértve
 * Típusok (src/polity/dims.ts, REGIMES sorrendje): 0 libdem, 1 eldem, 2 hybrid, 3 compauth, 4 auth, 5 total. Csoportok: D = 0,1; H = 2; C = 3; Z = 4,5.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { REGIMES } from '../../src/polity/dims.ts';

export interface Series { cls: (number | null)[]; idx: (number | null)[] }
export interface Panel { src: 'doc' | 'sim'; label: string; y0: number; n: number; countries: Record<string, Series> }
export const G4 = ['D', 'H', 'C', 'Z'] as const;
/** a hat típus négy csoportja: 0 = D, 1 = H, 2 = C, 3 = Z */
export const g4 = (c: number): number => (c <= 1 ? 0 : c === 2 ? 1 : c === 3 ? 2 : 3);
/** öt kiinduló csoport a régi táblákhoz: libdem, eldem, hybrid, compauth, zárt (auth + total) */
export const G5 = [...REGIMES.slice(0, 4).map((r) => r.id), 'closed'];
const g5 = (c: number): number => Math.min(c, 4);
const EPS = 1e-9, KS = [5, 10, 15, 25], HS = [10, 20, 30];
const rnd = (x: number): number => Math.round(x * 1e5) / 1e5; // kerekítés a kimenethez
/** ugyanaz a kvantilis, mint a tools/evolve.ts programban */
export const quant = (l: number[], p: number): number | null => (l.length ? rnd([...l].sort((a, b) => a - b)[Math.floor(p * (l.length - 1))]) : null);
const rate = (a: number, b: number): number | null => (b ? rnd(a / b) : null);

/** egy ország összefüggő (hiánytalan) szakasza */
interface Run { id: string; p: number; t0: number; c: number[]; x: number[] }
export function runsOf(panels: Panel[]): Run[] {
  const out: Run[] = [];
  panels.forEach((P, p) => { for (const [id, s] of Object.entries(P.countries)) { let cur: Run | null = null;
    for (let t = 0; t <= P.n; t++) { const c = s.cls[t], x = s.idx[t]; if (c == null || x == null) { cur = null; continue; } if (!cur) { cur = { id, p, t0: t, c: [], x: [] }; out.push(cur); } cur.c.push(c); cur.x.push(x); } } });
  return out;
}

export interface Episode { id: string; p: number; dir: 1 | -1; from: number; to: number; depth: number; len: number; c0: number; c1: number; rev5: boolean | null; rev10: boolean | null; back5: boolean | null; back10: boolean | null }
/**
 * S4: emelkedés vagy süllyedés, legalább `min`, legfeljebb `maxLen` év alatt, közben `tol`-nál nagyobb ellenirányú mozgás nélkül.
 * 1. a sor felbontása szakaszokra: egy szakasz akkor ér véget, ha a szélsőértékétől `tol`-nál nagyobb az ellenirányú elmozdulás;
 * 2. a szakaszon belül a legnagyobb változású, legfeljebb `maxLen` éves ablak az epizód (egyenlőségnél a rövidebb), majd ugyanez az ablak előtti és utáni részre.
 * rev5/rev10: a befejezés utáni 5/10 éven belül a változás legalább fele visszafordul; back5/back10: legalább kilenctizede (null: nincs ennyi követett év).
 */
export function episodes(r: Run, min = 0.1, maxLen = 10, tol = 0.03): Episode[] {
  const x = r.x, n = x.length, legs: [number, number, 1 | -1][] = []; if (n < 2) return [];
  let hi = 0, lo = 0, dir = 0 as 0 | 1 | -1, s = 0;
  for (let i = 1; i < n; i++) {
    if (dir === 0) { if (x[i] >= x[hi]) { if (x[i] > x[hi]) hi = i; } if (x[i] <= x[lo]) lo = i;
      if (x[i] - x[lo] > tol + EPS) { dir = 1; s = lo; hi = i; } else if (x[hi] - x[i] > tol + EPS) { dir = -1; for (s = hi; s + 1 < i && x[s + 1] >= x[hi] - EPS; s++); lo = i; } continue; }
    if (dir === 1) { if (x[i] > x[hi] + EPS) hi = i; else if (x[hi] - x[i] > tol + EPS) { legs.push([s, hi, 1]); dir = -1; s = hi; while (s + 1 < i && Math.abs(x[s + 1] - x[hi]) < EPS) s++; lo = i; } }
    else { if (x[i] < x[lo] - EPS) lo = i; else if (x[i] - x[lo] > tol + EPS) { legs.push([s, lo, -1]); dir = 1; s = lo; while (s + 1 < i && Math.abs(x[s + 1] - x[lo]) < EPS) s++; hi = i; } }
  }
  if (dir === 1) legs.push([s, hi, 1]); else if (dir === -1) legs.push([s, lo, -1]);
  const out: Episode[] = [];
  const cut = (a: number, b: number, d: 1 | -1): void => { let best = 0, ba = -1, bb = -1;
    for (let i = a; i < b; i++) for (let j = i + 1; j <= Math.min(b, i + maxLen); j++) { const v = d * (x[j] - x[i]); if (v > best + EPS || (v > best - EPS && j - i < bb - ba)) { best = v; ba = i; bb = j; } }
    if (best < min - EPS) return; cut(a, ba, d); cut(bb, b, d);
    const back = (h: number, f: number): boolean | null => { let hit = false; for (let j = bb + 1; j <= Math.min(n - 1, bb + h); j++) if (d * (x[bb] - x[j]) >= f * best - EPS) hit = true; return bb + h <= n - 1 ? hit : null; };
    out.push({ id: r.id, p: r.p, dir: d, from: r.t0 + ba, to: r.t0 + bb, depth: rnd(best), len: bb - ba, c0: r.c[ba], c1: r.c[bb], rev5: back(5, 0.5), rev10: back(10, 0.5), back5: back(5, 0.9), back10: back(10, 0.9) }); };
  for (const [a, b, d] of legs) cut(a, b, d);
  return out.sort((a, b) => a.from - b.from);
}

export interface Passage { id: string; p: number; from: number; to: number }
/** Végbement átmenet A-ból B-be: az utolsó A-beli év és az első ezt követő B-beli év (közben bármi lehet, ami sem A, sem B). */
export function passages(r: Run, A: (c: number) => boolean, B: (c: number) => boolean): Passage[] {
  const out: Passage[] = []; let a = -1; r.c.forEach((c, t) => { if (A(c)) a = t; else if (B(c) && a >= 0) { out.push({ id: r.id, p: r.p, from: r.t0 + a, to: r.t0 + t }); a = -1; } }); return out;
}
const isD = (c: number): boolean => c <= 1, isH = (c: number): boolean => c === 2, isC = (c: number): boolean => c === 3, isZ = (c: number): boolean => c >= 4, isCZ = (c: number): boolean => c >= 3;
/** S1 és S2: a teljes átmenetek fajtái */
export const FULL: Record<string, [(c: number) => boolean, (c: number) => boolean]> = { 'CZ>D': [isCZ, isD], 'Z>D': [isZ, isD], 'C>D': [isC, isD], 'D>CZ': [isD, isCZ], 'D>Z': [isD, isZ], 'H>Z': [isH, isZ], 'DH>Z': [(c) => c <= 2, isZ] };

export type Mat = number[][];
export const mul = (a: Mat, b: Mat): Mat => a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)));
export const power = (m: Mat, k: number): Mat => { let r: Mat = m.map((_, i) => m.map((__, j) => (i === j ? 1 : 0))), b = m; for (let e = k; e; e >>= 1) { if (e & 1) r = mul(r, b); b = mul(b, b); } return r; };
export const normRows = (m: Mat): Mat => m.map((r, i) => { const s = r.reduce((a, b) => a + b, 0); return r.map((v, j) => (s ? v / s : i === j ? 1 : 0)); });
export const apply = (d: number[], m: Mat): number[] => m[0].map((_, j) => d.reduce((s, v, i) => s + v * m[i][j], 0));
/** az éves mátrix hosszú távú eloszlása (egyenletes kezdőeloszlásból) */
export const stationary = (m: Mat): number[] => apply(m.map(() => 1 / m.length), power(m, 1 << 20));
export function yearly(runs: Run[], lag = 1): Mat { const m: Mat = G4.map(() => [0, 0, 0, 0]); for (const r of runs) for (let t = 0; t + lag < r.c.length; t++) m[g4(r.c[t])][g4(r.c[t + lag])]++; return m; }

export function stats(panels: Panel[]) {
  const runs = runsOf(panels), np = panels.length, round = (l: number[]): number[] => l.map(rnd);
  const cyG4 = [0, 0, 0, 0], cyG5 = [0, 0, 0, 0, 0]; for (const r of runs) for (let t = 0; t + 1 < r.c.length; t++) { cyG4[g4(r.c[t])]++; cyG5[g5(r.c[t])]++; }
  const cy = cyG4.reduce((a, b) => a + b, 0);
  // S1, S2
  const full = Object.fromEntries(Object.entries(FULL).map(([k, [A, B]]) => {
    const win = KS.map((h) => { let n = 0, at = 0, within = 0; const who = new Set<string>(); for (const r of runs) for (let t = 0; t + h < r.c.length; t++) if (A(r.c[t])) { n++; if (B(r.c[t + h])) { at++; who.add(r.p + r.id); } for (let j = 1; j <= h; j++) if (B(r.c[t + j])) { within++; break; } } return { k: h, n, at, share: rate(at, n), within: rate(within, n), countries: who.size }; });
    const l = runs.flatMap((r) => passages(r, A, B)); let ex = 0; for (const r of runs) for (let t = 0; t + 1 < r.c.length; t++) if (A(r.c[t])) ex++;
    const dur = l.map((q) => q.to - q.from);
    return [k, { win, passages: { n: l.length, perPanel: rate(l.length, np), countriesPerPanel: rate(new Set(l.map((q) => q.p + ':' + q.id)).size, np), per100CountryYears: rate(100 * l.length, cy), per100OriginYears: rate(100 * l.length, ex), years: [quant(dur, 0.25), quant(dur, 0.5), quant(dur, 0.75)], direct: rate(dur.filter((v) => v === 1).length, dur.length) } }];
  }));
  // S3
  const ent = [0, 0, 0, 0], exi = [0, 0, 0, 0]; for (const r of runs) for (let t = 0; t + 1 < r.c.length; t++) { const a = g4(r.c[t]), b = g4(r.c[t + 1]); if (b === 3 && a !== 3) ent[a]++; if (a === 3 && b !== 3) exi[b]++; }
  const sum = (l: number[]): number => l.reduce((a, b) => a + b, 0), per = (v: number): number | null => rate(10 * v, cy);
  const closed = { entries: { n: sum(ent), perCountryDecade: per(sum(ent)), from: { D: per(ent[0]), H: per(ent[1]), C: per(ent[2]) }, counts: { D: ent[0], H: ent[1], C: ent[2] }, perOutsideDecade: rate(10 * sum(ent), cy - cyG4[3]) }, exits: { n: sum(exi), perCountryDecade: per(sum(exi)), to: { D: per(exi[0]), H: per(exi[1]), C: per(exi[2]) }, counts: { D: exi[0], H: exi[1], C: exi[2] }, perClosedDecade: rate(10 * sum(exi), cyG4[3]) } };
  // S4
  const eps = runs.flatMap((r) => episodes(r));
  const epi = (d: 1 | -1) => { const l = eps.filter((e) => e.dir === d), can = l.filter((e) => (d === 1 ? !isD(e.c0) : isD(e.c0))), cross = can.filter((e) => isD(e.c1) === (d === 1)), sh = (f: (e: Episode) => boolean | null): number | null => { const m = l.filter((e) => f(e) !== null); return rate(m.filter((e) => f(e)).length, m.length); }, dp = l.map((e) => e.depth), ln = l.map((e) => e.len);
    return { n: l.length, perCountryDecade: per(l.length), byStart: Object.fromEntries(G5.map((k, i) => { const m = l.filter((e) => g5(e.c0) === i); return [k, { n: m.length, perDecade: rate(10 * m.length, cyG5[i]), medianDepth: quant(m.map((e) => e.depth), 0.5) }]; })), depth: [0.25, 0.5, 0.75, 0.9].map((p) => quant(dp, p)), deep20: per(dp.filter((v) => v >= 0.2 - EPS).length), deep30: per(dp.filter((v) => v >= 0.3 - EPS).length), length: [0.25, 0.5, 0.75].map((p) => quant(ln, p)), len: { '1': rate(ln.filter((v) => v === 1).length, ln.length), '2-3': rate(ln.filter((v) => v === 2 || v === 3).length, ln.length), '4-6': rate(ln.filter((v) => v >= 4 && v <= 6).length, ln.length), '7-10': rate(ln.filter((v) => v >= 7).length, ln.length) }, crossD: rate(cross.length, l.length), crossDofPossible: rate(cross.length, can.length), possible: can.length, halfReversed5: sh((e) => e.rev5), halfReversed10: sh((e) => e.rev10), reversed5: sh((e) => e.back5), reversed10: sh((e) => e.back10) }; };
  // S5
  const d1: number[] = [], up2 = [0, 0, 0, 0, 0], dn2 = [0, 0, 0, 0, 0]; let ch = 0, j2 = 0, j3 = 0, zt = 0;
  for (const r of runs) for (let t = 0; t + 1 < r.c.length; t++) { d1.push(r.x[t + 1] - r.x[t]); const a = r.c[t], b = r.c[t + 1], s = b - a; if (!s) continue; ch++; if (a >= 4 && b >= 4) zt++; if (Math.abs(s) >= 2) { j2++; (s > 0 ? dn2 : up2)[g5(a)]++; } if (Math.abs(s) >= 3) j3++; }
  const by5 = (l: number[]) => Object.fromEntries(G5.map((k, i) => [k, { n: l[i], perYear: rate(l[i], cyG5[i]) }]));
  const step = { quantiles: Object.fromEntries([0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99].map((p) => [String(p * 100), quant(d1, p)])), up: Object.fromEntries([0.03, 0.05, 0.1, 0.2].map((v) => [v, rate(d1.filter((q) => q >= v - EPS).length, d1.length)])), down: Object.fromEntries([0.03, 0.05, 0.1, 0.2].map((v) => [v, rate(d1.filter((q) => q <= -v + EPS).length, d1.length)])), sd: d1.length ? rnd(Math.sqrt(sum(d1.map((v) => v * v)) / d1.length - (sum(d1) / d1.length) ** 2)) : null, mean: rate(sum(d1), d1.length), jumpsUp: by5(up2), jumpsDown: by5(dn2), share2: rate(j2, ch), share3: rate(j3, ch) };
  // S6
  const cnt = yearly(runs), P = normRows(cnt), start = [0, 0, 0, 0]; for (const r of runs) start[g4(r.c[0])]++; const s0 = start.map((v) => v / Math.max(1, sum(start)));
  const matrix = { counts: cnt, P: P.map(round), stationary: round(stationary(P)), start: round(s0), implied: Object.fromEntries([25, 50, 100].map((k) => [k, round(apply(s0, power(P, k)))])), fate: Object.fromEntries([5, 10, 15, 25].map((k) => { const c = yearly(runs, k); return [k, { n: c.map(sum), observed: normRows(c).map((r, i) => (sum(c[i]) ? round(r) : null)), markov: power(P, k).map(round) }]; })) };
  // a meglévő táblák mértékei
  const st = [0, 0, 0, 0, 0], sy = [0, 0, 0, 0, 0], sc = [0, 0, 0, 0, 0], same = [0, 0, 0, 0, 0], oc = [0, 0, 0, 0, 0], ou = [0, 0, 0, 0, 0], num = [0, 0, 0, 0, 0, 0]; let back = 0;
  for (const r of runs) { const g = g5(r.c[0]); let k = 0; const seq: [number, number][] = [[r.c[0], 0]]; for (let t = 1; t < r.c.length; t++) if (r.c[t] !== r.c[t - 1]) { k++; oc[g5(r.c[t - 1])]++; if (r.c[t] < r.c[t - 1]) ou[g5(r.c[t - 1])]++; seq.push([r.c[t], t]); }
    for (let i = 1; i + 1 < seq.length; i++) if (seq[i + 1][0] === seq[i - 1][0] && seq[i + 1][1] - seq[i][1] <= 2) back++; st[g]++; sy[g] += r.c.length - 1; sc[g] += k; if (!k) same[g]++; num[Math.min(5, k)]++; }
  const change = { total: rate(10 * sum(sc), cy), n: sum(sc), withinClosed: zt, byStart: Object.fromEntries(G5.map((k, i) => [k, rate(10 * sc[i], sy[i])])), byOrigin: Object.fromEntries(G5.map((k, i) => [k, rate(10 * oc[i], cyG5[i])])), upShareByOrigin: Object.fromEntries(G5.map((k, i) => [k, rate(ou[i], oc[i])])), unchanged: Object.fromEntries(G5.map((k, i) => [k, { n: st[i], share: rate(same[i], st[i]) }])), unchangedAll: rate(sum(same), sum(st)), numberPerCountry: num.map((v) => rate(v, runs.length)), backWithin2: rate(back, sum(sc)) };
  const mv = (l: [number, number][]) => { const a = l.map((q) => Math.abs(q[0])), up = l.filter((q) => q[0] > 0.02).length, down = l.filter((q) => q[0] < -0.02).length; return { n: l.length, q25: quant(a, 0.25), q50: quant(a, 0.5), q75: quant(a, 0.75), q90: quant(a, 0.9), q95: quant(a, 0.95), q99: quant(a, 0.99), up, down, upShare: rate(up, up + down), byStart: Object.fromEntries(G5.map((k, i) => { const m = l.filter((q) => q[1] === i).map((q) => Math.abs(q[0])); return [k, [quant(m, 0.5), quant(m, 0.9)]]; })) }; };
  const move = Object.fromEntries(HS.map((h) => { const s: [number, number][] = [], a: [number, number][] = []; for (const r of runs) for (let t = 0; t + h < r.x.length; t++) { const v: [number, number] = [r.x[t + h] - r.x[t], g5(r.c[t])]; a.push(v); if (!t) s.push(v); } return [h, { fromStart: mv(s), allWindows: mv(a) }]; }));
  // a világ az idő múlásával
  const N = Math.max(0, ...panels.map((p) => p.n)), marks = [...new Set([0, 5, 10, 15, 20, 25, 35, 50, 75, 100, N])].filter((t) => t <= N).sort((a, b) => a - b);
  const world = marks.map((t) => { const c = [0, 0, 0, 0, 0, 0], x: number[] = []; for (const r of runs) { const i = t - r.t0; if (i >= 0 && i < r.c.length) { c[r.c[i]]++; x.push(r.x[i]); } } return { t, n: rate(x.length, np), types: c.map((v) => rate(v, np)), groups: [c[0] + c[1], c[2], c[3], c[4] + c[5]].map((v) => rate(v, x.length)), meanIdx: rate(sum(x), x.length) }; });
  const pace = [] as { from: number; to: number; perCountryDecade: number | null; up: number; down: number }[]; for (let a = 0; a < N; a += 5) { let e = 0, u = 0, d = 0; for (const r of runs) for (let t = 0; t + 1 < r.c.length; t++) if (r.t0 + t >= a && r.t0 + t < a + 5) { e++; if (r.c[t + 1] < r.c[t]) u++; else if (r.c[t + 1] > r.c[t]) d++; } pace.push({ from: a, to: Math.min(N, a + 5), perCountryDecade: rate(10 * (u + d), e), up: u, down: d }); }
  return { panels: np, countries: new Set(runs.map((r) => r.id)).size, runs: runs.length, countryYears: cy, yearsByType: Object.fromEntries(G5.map((k, i) => [k, cyG5[i]])), full, closed, episodes: { rise: epi(1), fall: epi(-1) }, step, matrix, change, move, world, pace };
}
export type Stats = ReturnType<typeof stats>;

/** Évszelet (mindkét vége beleértve) és országszűrés. A besorolás a teljes sorból marad, nem számolódik újra. */
export function slice(P: Panel, from = 0, to = P.n, only?: Set<string>): Panel {
  const a = Math.max(0, from), b = Math.min(P.n, to);
  return { ...P, y0: P.y0 + a, n: b - a, countries: Object.fromEntries(Object.entries(P.countries).filter(([id]) => !only || only.has(id)).map(([id, s]) => [id, { cls: s.cls.slice(a, b + 1), idx: s.idx.slice(a, b + 1) }])) };
}
export function readPanel(f: string): Panel {
  const P = JSON.parse(readFileSync(f, 'utf8')) as Panel; if (!P.countries || typeof P.n !== 'number') throw new Error(`${f}: nem panel (countries, n hiányzik)`);
  for (const [id, s] of Object.entries(P.countries)) { if (s.cls.length !== P.n + 1 || s.idx.length !== P.n + 1) throw new Error(`${f}: ${id} hossza ${s.cls.length}/${s.idx.length}, várt ${P.n + 1}`); if (s.cls.some((c) => c != null && !(Number.isInteger(c) && c >= 0 && c <= 5))) throw new Error(`${f}: ${id} ismeretlen típuskód`); }
  return P;
}

const pc = (v: number | null | undefined, d = 1): string => (v == null ? '–' : (100 * v).toFixed(d) + '%'), f = (v: number | null | undefined, d = 3): string => (v == null ? '–' : v.toFixed(d));
export function table(S: Stats, title: string): string {
  const o: string[] = [`=== ${title}: ${S.panels} panel, ${S.countries} ország, ${S.countryYears} országév (${Object.entries(S.yearsByType).map(([k, v]) => `${k} ${v}`).join(', ')})`];
  const row = (...c: (string | number)[]): void => { o.push('  ' + c.map((v, i) => (i ? String(v).padStart(11) : String(v).padEnd(26))).join(' ')); };
  o.push('S1–S2 teljes átmenetek: a kiinduló országévek aránya, ahol k év múlva a célban van (zárójelben: k éven belül bármikor)'); row('', ...KS.map((k) => `k=${k}`));
  for (const [k, v] of Object.entries(S.full)) row(k, ...v.win.map((w) => (w.n ? `${pc(w.share)} (${pc(w.within, 0)})` : '–')));
  o.push('  végbement átmenetek: db | panelenként (ország) | 100 országévre | 100 kiinduló országévre | tartam év q25/50/75 | egy év alatt');
  for (const [k, { passages: q }] of Object.entries(S.full)) row(k, q.n, `${f(q.perPanel, 1)} (${f(q.countriesPerPanel, 1)})`, f(q.per100CountryYears), f(q.per100OriginYears), q.years.map((v) => v ?? '–').join('/'), pc(q.direct, 0));
  const c = S.closed; o.push(`S3 zárt osztály: belépés ${c.entries.n} (${f(c.entries.perCountryDecade)}/ország/évtized; D ${c.entries.counts.D}, H ${c.entries.counts.H}, C ${c.entries.counts.C}); kilépés ${c.exits.n} (${f(c.exits.perCountryDecade)}/ország/évtized, ${f(c.exits.perClosedDecade)}/zárt évtized; D ${c.exits.counts.D}, H ${c.exits.counts.H}, C ${c.exits.counts.C})`);
  o.push('S4 epizódok (≥ 0,10 legfeljebb 10 év alatt)');
  for (const [k, e] of Object.entries(S.episodes)) { o.push(`  ${k}: ${e.n}, ${f(e.perCountryDecade)}/ország/évtized (≥0,2: ${f(e.deep20)}, ≥0,3: ${f(e.deep30)}); mélység q25/50/75/90 ${e.depth.map((v) => f(v)).join(' / ')}; hossz ${e.length.join('/')} év; D-határ ${pc(e.crossD, 0)} (a lehetségesekből ${pc(e.crossDofPossible, 0)} / ${e.possible}); félig visszafordul 5/10 éven belül ${pc(e.halfReversed5, 0)} / ${pc(e.halfReversed10, 0)}, 90%-ban ${pc(e.reversed5, 0)} / ${pc(e.reversed10, 0)}`); o.push('    típusonként, évtizedenként: ' + Object.entries(e.byStart).map(([t, v]) => `${t} ${f(v.perDecade)} (${v.n})`).join(', ')); }
  o.push('S5 egyéves indexváltozás, kvantilisek: ' + Object.entries(S.step.quantiles).map(([k, v]) => `${k}% ${f(v)}`).join(', ') + `; szórás ${f(S.step.sd, 4)}, átlag ${f(S.step.mean, 5)}`);
  o.push('  kétosztályos ugrás évente, fel: ' + Object.entries(S.step.jumpsUp).map(([k, v]) => `${k} ${pc(v.perYear, 2)} (${v.n})`).join(', ')); o.push('  le: ' + Object.entries(S.step.jumpsDown).map(([k, v]) => `${k} ${pc(v.perYear, 2)} (${v.n})`).join(', ') + `; az összes váltásból ≥2: ${pc(S.step.share2)}, ≥3: ${pc(S.step.share3)}`);
  o.push('S6 éves átmenetmátrix'); row('', ...G4); S.matrix.P.forEach((r, i) => row(G4[i], ...r.map((v) => pc(v, 2)))); row('kezdet', ...S.matrix.start.map((v) => pc(v))); for (const [k, v] of Object.entries(S.matrix.implied)) row(`a mátrixból ${k} év`, ...v.map((q) => pc(q))); row('stacionárius', ...S.matrix.stationary.map((v) => pc(v)));
  for (const [k, v] of Object.entries(S.matrix.fate)) v.observed.forEach((r, i) => row(`${G4[i]} ${k} év múlva (${v.n[i]})`, ...(r ? r.map((q, j) => `${pc(q, 0)} [${pc(v.markov[i][j], 0)}]`) : ['–']))); o.push('  (szögletes zárójelben az éves mátrix hatványa)');
  const h = S.change; o.push(`Váltás/ország/évtized: összesen ${f(h.total)} (${h.n}); futás eleji típus szerint ${Object.entries(h.byStart).map(([k, v]) => `${k} ${f(v, 2)}`).join(', ')}; pillanatnyi típus szerint ${Object.entries(h.byOrigin).map(([k, v]) => `${k} ${f(v, 2)}`).join(', ')}`);
  o.push(`  felfelé vezet: ${Object.entries(h.upShareByOrigin).map(([k, v]) => `${k} ${pc(v, 0)}`).join(', ')}; két éven belül visszafordul ${pc(h.backWithin2)}; változatlan ${pc(h.unchangedAll, 0)}: ${Object.entries(h.unchanged).map(([k, v]) => `${k} ${pc(v.share, 0)} (${v.n})`).join(', ')}; váltások száma 0/1/2/3/4/5+: ${h.numberPerCountry.map((v) => pc(v, 0)).join(' / ')}`);
  for (const [k, v] of Object.entries(S.move)) for (const [lab, m] of [['a kezdettől', v.fromStart], ['minden ablak', v.allWindows]] as const) if (m.n) o.push(`|Δindex| ${k} év, ${lab} (${m.n}): ${[m.q25, m.q50, m.q75, m.q90, m.q95, m.q99].map((q) => f(q)).join(' / ')} (25/50/75/90/95/99%); javul ${m.up}, romlik ${m.down} (${pc(m.upShare, 0)} javul)`);
  o.push('A világ az idő múlásával (országok panelenként, ' + REGIMES.map((r) => r.id).join('/') + '):'); for (const w of S.world) o.push(`  ${String(w.t).padStart(3)}. év: ${w.types.map((v) => f(v, 1)).join(' / ')}; index ${f(w.meanIdx)}`);
  o.push('Váltás/ország/évtized ötéves szakaszonként (fel/le): ' + S.pace.map((q) => `${q.from}–${q.to}: ${f(q.perCountryDecade, 2)} (${q.up}/${q.down})`).join(', '));
  return o.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files: string[] = [], a = process.argv.slice(2); let json = false, each = false, from = 0, to = Infinity, only: Set<string> | undefined;
  const val = (i: number): string => { const v = a[i]; if (v === undefined) { console.error(`${a[i - 1]}: hiányzó érték`); process.exit(2); } return v; }, int = (i: number): number => { const v = Number(val(i)); if (!Number.isInteger(v) || v < 0) { console.error(`${a[i - 1]}: nemnegatív egész év kell`); process.exit(2); } return v; };
  for (let i = 0; i < a.length; i++) { if (a[i] === '--json') json = true; else if (a[i] === '--each') each = true; else if (a[i] === '--common') only = new Set(Object.keys(readPanel(val(++i)).countries)); else if (a[i] === '--from') from = int(++i); else if (a[i] === '--to') to = int(++i); else if (a[i].startsWith('--')) { console.error('ismeretlen kapcsoló: ' + a[i]); process.exit(2); } else files.push(a[i]); }
  if (!files.length) { console.error('node tools/bench/panel-stats.ts <panel.json>… [--json] [--each] [--common <panel.json>] [--from <év>] [--to <év>]'); process.exit(2); }
  const ps = files.map((q) => slice(readPanel(q), from, to, only)), info = ps.map((p) => ({ src: p.src, label: p.label, y0: p.y0, n: p.n, countries: Object.keys(p.countries).length }));
  if (json) console.log(JSON.stringify({ panels: info, pooled: stats(ps), each: ps.map((p) => stats([p])) }, null, 1));
  else { console.log(table(stats(ps), info.map((p) => p.label).join(', '))); if (each && ps.length > 1) for (const p of ps) console.log('\n' + table(stats([p]), p.label)); }
}
