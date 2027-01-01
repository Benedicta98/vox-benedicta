/**
 * Választási jelentés az amerikai mély modellhez: több magból indított hosszú önálló futások (src/usa/lab.ts) választási napjainak mérése és összevetése a dokumentált mércékkel (adatcsomag: `benchmarks`)
 * és az elfogadási sávokkal. Magonként egy folyamat fut, legfeljebb négy egyszerre.
 *
 * Használat: node tools/usa-lab.ts valasztas [mag,mag,…] [évek=100] [fájl: a nyers mérések mentése]
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import type { UsState } from '../src/usa/types.ts';
import { iso, ymd } from '../src/core/calendar.ts';
import { initUs, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { decQ } from '../src/usa/cols.ts';
import { enp } from '../src/usa/util.ts';
import { RUNG, kindOf } from '../src/usa/office.ts';
import { holder, officesOf, tallyStates } from '../src/usa/seats.ts';
import { isReal } from '../src/usa/log.ts';
import { benchmarks, governorPartyAt } from '../src/usa/data.ts';
import { compact } from '../src/usa/elect-federal.ts';
import { fedRule } from '../src/usa/rules.ts';
import { live, majors, dist } from '../src/usa/parties.ts';

/** Egy választási nap mérése a hivatalba lépések után (a második fordulókkal és az újraszámlálásokkal együtt). */
export interface Cyc {
  y: number; k: string; pres: string; pid: number; ap: number; two: number; dem: number; h: Record<string, number>; s: Record<string, number>; to: number; inc: number[]; fl: number[]; open: number; unc: number; close: number; enpV: number; enpS: number; oth: number;
  prim: number[]; ev?: Record<string, number>; pv?: Record<string, number>; stm?: number[]; sen?: [number, number][]; gov?: Record<string, number>; tri?: Record<string, number>; ch?: Record<string, number>; third: number;
  /** elnökválasztás: a kollégium egymaga dönt-e (1), vagy az országos szavazatot előíró szabály, illetve hatályos megállapodás (0) */ col?: 0 | 1;
}
/** Új (kitalált) tisztségviselő: év, fajta, a korábban viselt legmagasabb tisztség foka (−1: nem volt), életkora. */
export type Newcomer = [number, string, number, number];
export interface Run { seed: string; years: number; ms: number; cyc: Cyc[]; odd: { y: number; gov: number }[]; real: [number, number][]; news: Newcomer[]; tri: [number, number, number][]; par: [number, number, number, number, number][]; s: Record<string, number>; bad: string[]; bytes: number; jan1: number }
const TRACK = ['H', 'S', 'G', 'LG', 'AG', 'SS', 'M'] as const;

/** Mérő egy már létrehozott világhoz: `day` minden lépés után hívandó, `end` lezárja a mérést. Csak olvas, ezért bármely léptetéshez hozzáköthető. */
export function electionMeter(w: World, seed: string, years: number): { day: () => void; end: () => Run } {
  const us: UsState = w.us!, t0 = performance.now();
  const R: Run = { seed, years, ms: 0, cyc: [], odd: [], real: [], news: [], tri: [], par: [], s: {}, bad: [], bytes: 0, jan1: 0 }, seen = new Set<string>(); let prim0 = [0, 0];
  const who = new Map<string, string>(), offices = (): string[] => TRACK.flatMap((k) => officesOf(us, k)), scan = (first: boolean): void => {
    let n = 0, r = 0; for (const of of offices()) {
      const h = holder(us, of)!.h; n++; if (isReal(h)) r++; if (who.get(of) === h) continue; who.set(of, h); const p = us.ppl.a[h], k = kindOf(of); if (first || !p || !['H', 'S', 'G'].includes(k)) continue;
      let top = -1; for (const s of p.car) if ('ERAS'.includes(s[1]) && s[2] !== of) top = Math.max(top, RUNG[kindOf(s[2])] ?? -1); R.news.push([ymd(w.day).y, k, top, ymd(w.day).y - p.b]);
    }
    if (ymd(w.day).m === 2) R.real.push([ymd(w.day).y, r / n]);
  };
  scan(true);
  const c: { day: number; col: 0 | 1; pres: string; pid: number; ap: number; sen: [number, number][] }[] = [];
  const day = (): void => {
    const t = ymd(w.day), last = us.el.hist.at(-1), T = us.env.top;
    if (last && last.d === w.day && last.k !== 'sp') c.push({ day: w.day, col: fedRule(w, 'ec.mode') === 'npv' || compact(w).on ? 0 : 1, pres: us.fed.pres.p, pid: us.env.pid, ap: us.env.ap, sen: us.nx.filter((e) => e.of.startsWith('S:') && e.m !== undefined).map((e) => [us.st.findIndex((u) => u.id === e.of.slice(2, 4)), e.p === T[0] ? e.m! : e.p === T[1] ? -e.m! : 0]) });
    if (t.d !== 1) return; const size = JSON.stringify(us).length; R.bytes = Math.max(R.bytes, size); if (t.m === 1) R.jan1 = Math.max(R.jan1, size);
    if (t.m === 2) {
      scan(false); const g = tallyStates(us).tri; R.tri.push([t.y, g[T[0]] ?? 0, g[T[1]] ?? 0]); const [a, b] = majors(us), cu = (p: typeof a): number => enp(p.cur.filter((x) => x.end === undefined).map((x) => x.w)); R.par.push([t.y, live(us).length, Math.round(100 * cu(a)) / 100, Math.round(100 * cu(b)) / 100, Math.round(1000 * dist(a.pos, b.pos)) / 1000]);
      for (const m of validate(w)) { const k = m.replace(/\d+/g, '#'); if (!seen.has(k) && R.bad.length < 20) { seen.add(k); R.bad.push(iso(w.day) + ' ' + m); } }
      for (const x of c.splice(0)) {
        const h = us.el.hist.find((q) => q.d === x.day); if (!h) continue; if (h.k === 'odd') { R.odd.push({ y: h.y, gov: h.fl?.[2] ?? 0 }); continue; } const hv = h.hv!, A = hv[T[0]] ?? 0, B = hv[T[1]] ?? 0, S = us.log.s, now = [S['race.prim.H'] ?? 0, S['race.run.H'] ?? 0];
        const o: Cyc = { y: h.y, k: h.k, pres: x.pres, pid: x.pid, ap: x.ap, two: A / (A + B), dem: T[0] === 'USA-0' ? 1 : 0, h: h.h!, s: h.s!, to: h.to!, inc: h.inc!, fl: h.fl!, open: h.open!, unc: h.unc!, close: h.close!, enpV: h.enp!, enpS: enp(Object.values(h.h!)), oth: 1 - A - B, prim: [now[0] - prim0[0], now[1] - prim0[1]], gov: h.gov, tri: h.tri, ch: h.ch, third: Object.keys(h.h!).filter((p) => !T.includes(p)).reduce((n, p) => n + h.h![p], 0), sen: x.sen };
        prim0 = now; if (h.k === 'pres') { o.col = x.col; o.pv = h.pv; if (h.ev) o.ev = h.ev; o.stm = Array.from(decQ('cyc.stm', h.stm!), (v) => Math.round(v * 1e4) / 1e4); } R.cyc.push(o);
      }
    }
  }
  const end = (): Run => { R.s = us.log.s; R.ms = Math.round(performance.now() - t0); return R; };
  return { day, end };
}
/** Egy mag futása a mérőkörnyezetben. */
export function measure(seed: string, years: number): Run {
  const w: World = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); const m = electionMeter(w, seed, years), end = w.day + Math.round(years * 365.25);
  while (w.day < end) { labStep(w); m.day(); } return m.end();
}

// ---------------------------------------------------------------- összesítés
const mean = (a: readonly number[]): number => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), sd = (a: readonly number[]): number => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const cor = (a: readonly number[], b: readonly number[]): number => { const x = mean(a), y = mean(b); return mean(a.map((v, i) => (v - x) * (b[i] - y))) / (sd(a) * sd(b) || 1); };
const med = (a: readonly number[]): number => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : NaN; };
const pc = (x: number, d = 1): string => (100 * x).toFixed(d) + '%', nm = (x: number, d = 1): string => x.toFixed(d);

/** Egy mutató sora: a mért érték szövege, a dokumentált mérce, az elfogadási sáv és hogy a sávban van-e (`undefined`: nincs sáv). A tools/usa-montecarlo.ts magonként is kiszámolja. */
export interface Row { name: string; v: string; doc: string; band: string; ok?: boolean }
export function report(runs: readonly Run[], rows?: Row[]): string {
  const out: string[] = [], B = benchmarks() as unknown as { house: Record<string, number>; senate: Record<string, number>; midterm: Record<string, number>; presStates: { states_flipped_mean: number; national_swing_abs_mean: number; byYear: { state_swing_sd_around_national: (number | null)[] }; lagCorr: { lag: number[]; mean: number[] } }; senatePresCorr: { period_mean: number[] } };
  const all = runs.flatMap((r) => r.cyc), sum = (f: (c: Cyc) => number): number => all.reduce((s, c) => s + f(c), 0), row = (name: string, v: string, doc: string, band: string, ok?: boolean): void => { rows?.push({ name: name.trim(), v, doc, band, ...(ok === undefined ? {} : { ok }) }); out.push(`${name.padEnd(62)}${v.padStart(24)}${doc.padStart(18)}${band.padStart(16)}${ok === undefined ? '' : ok ? '  rendben' : '  SÁVON KÍVÜL'}`); }, within = (x: number, a: number, b: number): boolean => x >= a && x <= b;
  out.push('mutató'.padEnd(62) + 'mért'.padStart(24) + 'dokumentált'.padStart(18) + 'sáv'.padStart(16));
  const reH = sum((c) => c.inc[1]) / sum((c) => c.inc[0]), reS = sum((c) => c.inc[3]) / sum((c) => c.inc[2]), seats = 435 * all.length, fl = sum((c) => c.fl[0]) / seats, un = sum((c) => c.unc) / seats;
  row('képviselők újraválasztása (indulók)', pc(reH), pc(B.house.inc_reelect_rate_all), '90–97%', within(reH, 0.9, 0.97)); row('nyitott képviselőházi helyek', pc(sum((c) => c.open) / seats), pc(B.house.open_seat_share_mean), '8–14%', within(sum((c) => c.open) / seats, 0.08, 0.14));
  row('pártot váltó képviselőházi helyek', pc(fl), pc(B.house.flip_rate_mean), '4–14%', within(fl, 0.04, 0.14)); row('ellenjelölt nélküli képviselőházi helyek', pc(un), '–', '5–22%', within(un, 0.05, 0.22));
  const sw = runs.flatMap((r) => r.cyc.slice(1).map((c, i) => 100 * (c.two - r.cyc[i].two))); row('országos képviselőházi elmozdulás szórása (pont)', nm(sd(sw), 2), nm(B.house.national_two_party_swing_sd_between_elections, 2), '2,5–5', within(sd(sw), 2.5, 5));
  const mid = runs.flatMap((r) => r.cyc.map((c, i) => ({ c, p: i ? r.cyc[i - 1] : undefined })).filter((x) => x.c.k === 'mid' && x.p && x.c.pres && x.c.h[x.c.pres] !== undefined)), dh = mid.map((x) => (x.c.h[x.c.pres] ?? 0) - (x.p!.h[x.c.pres] ?? 0)), ds = mid.map((x) => (x.c.s[x.c.pres] ?? 0) - (x.p!.s[x.c.pres] ?? 0));
  row('félidő: az elnök pártjának változása, Képviselőház', `${nm(mean(dh))} ± ${nm(sd(dh))}`, `${B.midterm.house_mean} ± ${B.midterm.house_sd}`, 'átlag < 0', mean(dh) < 0); row('  a félidős választások ekkora részében veszít', pc(dh.filter((x) => x < 0).length / Math.max(1, dh.length), 0), pc(B.midterm.house_loss_share, 0), '–');
  row('  legnagyobb veszteség; a 63 helynél nagyobb veszteségek', `${Math.min(...dh)}; ${dh.filter((x) => x < -63).length} / ${dh.length}`, '-63; 0 / 21', '–');
  // az elnöki tisztség pártja a félidőkben: váltások aránya és a leghosszabb megszakítatlan sorozat (elnöki ciklus)
  const hold = runs.map((r) => r.cyc.filter((c) => c.k === 'mid').map((c) => c.pres)), turns = hold.reduce((s, a) => s + a.slice(1).filter((p, i) => p !== a[i]).length, 0), runsOf = hold.map((a) => { let k = 1, m = 1; for (let i = 1; i < a.length; i++) m = Math.max(m, (k = a[i] === a[i - 1] ? k + 1 : 1)); return m; });
  row('az elnöki tisztség pártváltásainak aránya (választásonként)', pc(turns / Math.max(1, hold.reduce((s, a) => s + a.length - 1, 0)), 0), '45% (1856–2024)', '–'); row('egy párt leghosszabb elnöki sorozata futásonként (ciklus)', runsOf.join(' '), '6 (1860–1880)', '–');
  const md = mid.map((x) => { const s = x.c.pres === (x.c.dem ? 'USA-0' : 'USA-1') ? 1 : -1; return 100 * s * (x.c.two - x.p!.two); }); row('  az országos kétpárti arány elmozdulása (pont)', `${nm(mean(md), 2)} ± ${nm(sd(md), 2)}`, '–', '–');
  row('félidő: az elnök pártjának változása, Szenátus', `${nm(mean(ds))} ± ${nm(sd(ds))}`, String(B.midterm.senate_mean), '–');
  row('szenátorok újraválasztása (indulók)', pc(reS), pc(B.senate.inc_reelect_rate_all), '80–90%', within(reS, 0.8, 0.9)); const sf = sum((c) => c.fl[1]) / (all.length * 34); row('pártot váltó szenátusi helyek (kb. 34 hely)', pc(sf), pc(B.senate.flip_rate_mean), '–');
  const lost = sum((c) => c.prim[0]) / Math.max(1, sum((c) => c.prim[0] + c.prim[1])); row('jelölést elvesztő képviselők (indulók)', pc(lost), 'nincs sor', '1–4% (felt.)', within(lost, 0.01, 0.04));
  const vap = 0.93, toP = mean(all.filter((c) => c.k === 'pres').map((c) => c.to)), toM = mean(all.filter((c) => c.k === 'mid').map((c) => c.to)); row('részvétel elnökválasztáskor (jogosultak; ×0,93 ≈ választókorúak)', `${pc(toP)} (${pc(toP * vap)})`, '55,6% (VAP)', '50–62% (VAP)', within(toP * vap, 0.5, 0.62)); row('részvétel félidőben', `${pc(toM)} (${pc(toM * vap)})`, '36,3% (VAP)', '33–45% (VAP)', within(toM * vap, 0.33, 0.45));
  // kormányzók
  const kind = (k: string): number => mean(all.filter((c) => c.k === k).map((c) => c.fl[2])), docGov = (r: number, from: number): number => { const o: number[] = []; for (let y = from; y <= 2026; y++) if (((y % 4) + 4) % 4 === r) { let n = 0; for (let st = 0; st < 51; st++) { const a = governorPartyAt(st, Math.floor((Date.UTC(y, 10, 1)) / 864e5)), b = governorPartyAt(st, Math.floor((Date.UTC(y + 1, 1, 10)) / 864e5)); if (a && b && a !== b) n++; } o.push(n); } return mean(o); };
  row('pártot váltó kormányzóságok félidős években', nm(kind('mid')), nm(docGov(2, 2002)), '–'); row('  elnökválasztási években', nm(kind('pres')), nm(docGov(0, 2000)), '–'); row('  páratlan években', nm(mean(runs.flatMap((r) => r.odd.map((o) => o.gov)))), nm(mean([docGov(1, 2001), docGov(3, 2003)])), '–');
  for (const [a, b] of [[2028, 2036], [2037, 2066], [2067, 2200]] as const) { const x = runs.flatMap((r) => r.tri.filter((t) => t[0] >= a && t[0] <= b)); if (x.length) row(`egységes kormányzású tagállamok ${a}–${b} (első, második párt)`, `${nm(mean(x.map((t) => t[1])))} / ${nm(mean(x.map((t) => t[2])))}`, a === 2028 ? '22 / 17 (2027)' : '', '–'); }
  // tagállamok
  const P = runs.map((r) => r.cyc.filter((c) => c.k === 'pres').map((c) => c.stm!.slice(0, 51).map((m) => (1 + m) / 2 * (c.dem ? 1 : -1) + (c.dem ? 0 : 1)))), lag = (k: number): number => { const o = P.flatMap((p) => p.slice(k).map((x, i) => cor(p[i], x))); return o.length ? mean(o) : NaN; }, doc = (y: number): number => B.presStates.lagCorr.mean[B.presStates.lagCorr.lag.indexOf(y)];
  for (const [y, a, b] of [[4, 0.9, 0.97], [24, 0.6, 0.88], [40, 0.4, 0.8]] as const) { const v = lag(y / 4); if (v === v) row(`tagállami kétpárti arány korrelációja ${y} év távolságban`, nm(v, 3), nm(doc(y), 3), `${a}–${b}`, within(v, a, b)); }
  // két egymást követő elnökválasztás: a tagállami elmozdulások szórása az országos körül, és az országos elmozdulás nagysága
  const sws = P.flatMap((p) => p.slice(1).map((x, i) => 100 * sd(x.map((v, s) => v - p[i][s])))), docS = B.presStates.byYear.state_swing_sd_around_national.filter((x): x is number => x !== null), nat = runs.flatMap((r) => { const a = r.cyc.filter((c) => c.k === 'pres' && c.pv).map((c) => { const d = c.pv!['USA-0'] ?? 0, q = c.pv!['USA-1'] ?? 0; return d / (d + q); }); return a.slice(1).map((v, i) => 100 * Math.abs(v - a[i])); });
  row('tagállami elmozdulás szórása az országos körül, 4 év (pont)', `${nm(mean(sws), 2)} (${nm(Math.min(...sws))}–${nm(Math.max(...sws))})`, `${nm(mean(docS), 2)} (${nm(Math.min(...docS))}–${nm(Math.max(...docS))})`, '–'); row('országos elnökválasztási elmozdulás átlagos nagysága (pont)', nm(mean(nat), 2), nm(B.presStates.national_swing_abs_mean, 2), '–');
  const ssd = P.flatMap((p) => p.map((x) => 100 * sd(x))); row('tagállamok közti szórás (pont)', `${nm(mean(ssd))} (${nm(Math.min(...ssd))}–${nm(Math.max(...ssd))})`, '7,7–12,7', '7,5–13', within(mean(ssd), 7.5, 13));
  const keep: number[] = [], flips = P.flatMap((p) => p.slice(1).map((x, i) => x.filter((v, s) => v > 0.5 !== p[i][s] > 0.5).length)); for (const p of P) for (let i = 0; i + 12 < p.length; i += 4) { const W = p.slice(i, i + 13); keep.push(W[0].filter((_, s) => W.every((x) => x[s] > 0.5 === W[0][s] > 0.5)).length); }
  if (keep.length) row('48 év alatt változatlan elnökválasztási győztesű tagállam (medián)', nm(med(keep), 0), '–', '≤ 30', med(keep) <= 30); row('pártot váltó tagállamok elnökválasztásonként', nm(mean(flips)), nm(B.presStates.states_flipped_mean), '–');
  const pr = all.filter((c) => c.pv && c.ev), top = (o: Record<string, number>): string => Object.keys(o).sort((a, b) => o[b] - o[a] || (a < b ? -1 : 1))[0], split = pr.filter((c) => top(c.pv!) !== top(c.ev!)).length; row('elektori és országos győztes eltérése', `${split} / ${pr.length}`, '4 / 50 (1828–)', '–');
  const own = pr.filter((c) => c.col === 1); if (pr.some((c) => c.col !== undefined)) row('ugyanez a kollégium egyedüli döntésével (országos szavazást előíró szabály vagy megállapodás nélkül)', `${own.filter((c) => top(c.pv!) !== top(c.ev!)).length} / ${own.length}`, '4 / 50 (1828–)', '–'); row('kongresszusi döntés az elnökről', String(runs.reduce((s, r) => s + (r.s['ec.cont'] ?? 0), 0)), '2 (1800, 1824)', '–');
  const wins = pr.filter((c) => top(c.ev!) === 'USA-0').length; row('az első párt elnökválasztási győzelmei', `${wins} / ${pr.length}`, '–', '–');
  const co = all.filter((c) => c.stm && c.sen && c.sen.length > 5).map((c) => { const q = c.sen!.filter((x) => x[0] < 51); return cor(q.map((x) => x[1]), q.map((x) => c.stm![x[0]])); }); row('szenátusi–elnöki tagállami korreláció', nm(mean(co), 3), B.senatePresCorr.period_mean.map((x) => nm(x, 2)).join('–'), '0,3–0,9', within(mean(co), 0.3, 0.9));
  row('pártok effektív száma: szavazatok / helyek (Képviselőház)', `${nm(mean(all.map((c) => c.enpV)), 2)} / ${nm(mean(all.map((c) => c.enpS)), 2)}`, '–', '–'); row('egyéb pártok szavazataránya a képviselőházi választásokon', pc(mean(all.map((c) => c.oth))), nm(B.house.other_party_vote_share_mean, 1) + '%', '–'); row('harmadik pártok és függetlenek képviselőházi helyei ciklusonként', nm(mean(all.map((c) => c.third)), 2), '–', '–');
  const po = (k: string, a: number, b: number): string => { const x = runs.flatMap((r) => { const y0 = r.real[0]?.[0] ?? 2027; return r.news.filter((n) => n[1] === k && n[0] - y0 >= a && n[0] - y0 < b); }); return x.length ? `${pc(x.filter((n) => n[2] >= 0).length / x.length, 0)}, ${nm(mean(x.map((n) => n[3])), 0)} év` : '–'; };
  for (const [k, n] of [['G', 'új kormányzók'], ['S', 'új szenátorok'], ['H', 'új képviselők']] as const) row(`${n}: korábban választott tisztségben, átlagéletkor (0–10, 10–40, 40– év)`, [po(k, 0, 10), po(k, 10, 40), po(k, 40, 999)].join(' | '), '', '');
  const rl = new Map<number, number[]>(); for (const r of runs) for (const [y, v] of r.real) { const a = rl.get(y); if (a) a.push(v); else rl.set(y, [v]); } out.push('valós személyek aránya a követett tisztségekben: ' + [...rl].filter(([y]) => y < 2048 && (y - 2027) % 2 === 0).map(([y, v]) => `${y}: ${pc(mean(v), 0)}`).join(', '));
  const spl = runs.reduce((s, r) => s + (r.s['par.split'] ?? 0), 0), yrs = runs.reduce((s, r) => s + r.years, 0), top8 = runs.filter((r) => r.cyc.some((c) => c.third >= 0.05 * 435)).length;
  row('kiválások a nagy pártokból (száz évre)', nm((100 * spl) / yrs), '4,3 (1860–2024)', '–'); row('futások, amelyekben harmadik erő a helyek 5%-át elérte', `${top8} / ${runs.length}`, '–', '–');
  const late = runs.flatMap((r) => r.par.slice(Math.floor(r.par.length / 2)).flatMap((p) => [p[2], p[3]])), spans: number[][] = [[0, 20], [20, 40], [40, 60], [60, 80], [80, 101]], inSpan = (r: Run, [a, b]: number[]): Run['par'] => { const y0 = r.par[0]?.[0] ?? 0; return r.par.filter((p) => p[0] - y0 >= a && p[0] - y0 < b); };
  row('áramlatok effektív száma a futások második felében', `${nm(med(late), 2)}`, '–', '2–4', within(med(late), 2, 4));
  row('programtávolság 20 évenként', spans.flatMap((s) => { const v = runs.flatMap((r) => inSpan(r, s).map((p) => p[4])); return v.length ? [nm(mean(v), 3)] : []; }).join(' | '), 'pártmediánok 1947 óta: a mai érték 54–100%-a', '–');
  const wide = runs.filter((r) => { const q = r.par.filter((p) => p[0] - r.par[0][0] >= 20).map((p) => p[4]); return q.length > 0 && Math.max(...q) >= r.par[0][4]; }).length, grew = runs.filter((r) => { const q = r.par.map((p) => p[4]); let lo = q[0], up = 0; for (const v of q) { lo = Math.min(lo, v); up = Math.max(up, v - lo); } return up >= 0.05; }).length;
  row('futások, amelyekben a távolság 20 év után újra eléri a kezdőnapit | valamikor legalább 0,05-dal nő', `${wide} | ${grew} / ${runs.length}`, '–', '–');
  const cu = runs.flatMap((r) => r.par.map((p) => [p[2], p[3]])).flat(), pd = runs.flatMap((r) => r.par.map((p) => p[4])); row('áramlatok effektív száma nagy pártonként', `${nm(med(cu), 2)}`, '–', '2–4', within(med(cu), 2, 4)); row('a két nagy párt programtávolsága (legkisebb–legnagyobb)', `${nm(mean(pd), 3)} (${nm(Math.min(...pd), 3)}–${nm(Math.max(...pd), 3)})`, '–', '–');
  out.push(`futások: ${runs.map((r) => `${r.seed} ${r.years} év ${(r.ms / 1000).toFixed(0)} s, ${r.cyc.length} választás, legnagyobb állapot ${r.bytes}, január 1-jén ${r.jan1} bájt, ellenőrzési hibafajta ${r.bad.length}`).join('\n         ')}`); for (const r of runs) for (const b of r.bad) out.push(`  ${r.seed}: ${b}`);
  return out.join('\n');
}

export async function main(argv: readonly string[]): Promise<void> {
  if (argv[0] === 'egy') { const t = JSON.stringify(measure(argv[1], Number(argv[2]))); await new Promise<void>((ok) => { process.stdout.write(t, () => ok()); }); return; }
  if (argv[0] === 'fajl') { console.log(report(JSON.parse(readFileSync(argv[1], 'utf8')) as Run[])); return; }
  const seeds = (argv[0] ?? 'v1,v2,v3,v4,v5,v6,v7,v8').split(','), years = argv[1] ?? '100', runs: Run[] = [], self = fileURLToPath(new URL('./usa-lab.ts', import.meta.url)); let next = 0;
  const worker = async (): Promise<void> => { while (next < seeds.length) { const i = next++; runs[i] = await new Promise<Run>((ok, no) => { const p = spawn(process.execPath, [self, 'valasztas', 'egy', seeds[i], years], { stdio: ['ignore', 'pipe', 'inherit'] }), a: Buffer[] = []; p.stdout.on('data', (d: Buffer) => a.push(d)); p.on('close', (code) => { if (code) no(new Error(`${seeds[i]}: hibás futás (${code})`)); else ok(JSON.parse(Buffer.concat(a).toString()) as Run); }); }); } };
  await Promise.all([worker(), worker(), worker(), worker()]); if (argv[2]) writeFileSync(argv[2], JSON.stringify(runs)); console.log(report(runs));
}
