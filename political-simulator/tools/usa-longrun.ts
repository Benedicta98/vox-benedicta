/**
 * Hosszú önálló futás az amerikai mély modellel: egy mag, N év, a mérőkörnyezetben (src/usa/lab.ts) vagy a motor valódi napi lépésével (magyar nézőpont, `us: true`).
 * Egyetlen futásból adja a választási (tools/usa-lab-elections.ts) és az intézményi (tools/usa-lab-inst.ts) mutatókat, valamint az itt mért folytonossági, pályafutási és pártrendszeri mutatókat.
 *
 * Használat: node tools/usa-longrun.ts <mag> [évek=100] [--motor] [--fokusz <ország>] [--fic <modul>[:<megye>[:<eltolás>]]] [--nyers <fájl>] [--jelentes]
 *   --motor     a motor valódi napi lépése a mérőkörnyezet helyett (alapból magyar nézőpont: a modell a háttérben fut)
 *   --fokusz    a játszott ország a --motor futásban (USA: amerikai megfigyelő játszma, az alvó nemzeti réteggel)
 *   --nyers     a nyers mérés fájlba írása (tools/usa-montecarlo.ts ezekből összesít)
 *   --jelentes  a JSON-összegzés helyett olvasható táblák
 * A kimenet JSON: mutatónként a mért érték, a dokumentált mérce, a sáv, és hogy a sávban van-e. A mérés csak olvas, a pályát nem változtatja meg.
 */
import { writeFileSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { electionDay, fedRule } from '../src/usa/rules.ts';
import { holder, officesOf } from '../src/usa/seats.ts';
import { presidency } from '../src/usa/executive.ts';
import { federalControl } from '../src/usa/elect-federal.ts';
import { ageOf } from '../src/usa/people.ts';
import { majors } from '../src/usa/parties.ts';
import { isReal } from '../src/usa/log.ts';
import { enp } from '../src/usa/util.ts';
import type { FicOpts } from '../src/usa/fiction-types.ts';
import { electionMeter, report, type Row, type Run } from './usa-lab-elections.ts';
import { instMeter, reportInst, type InstRun } from './usa-lab-inst.ts';

const KINDS = ['P', 'VP', 'H', 'S', 'G', 'LG', 'AG', 'SS', 'M'] as const;
/** Párt élete: azonosító, alapítás éve, megszűnés éve (0: él), legnagyobb szavazatarány, legtöbb képviselőházi hely. */
type PartyLife = [string, number, number, number, number];
export interface ContRun {
  seed: string; years: number; mode: 'lab' | 'motor'; done: number;
  /** napok elnök és ügyvezető elnök nélkül; ügyvezetéssel; a leghosszabb ügyvezetés; napok, amíg a Képviselőháznak nem volt elnöke (összes, leghosszabb); felfüggesztett napok */
  nop: number; act: [number, number]; spk: [number, number]; off: number;
  /** törvényes szövetségi választások száma és a kimaradtak; lejárt megbízatással betöltött tisztségek (hónap–hely); a hivatalba lépés napján betöltetlen tisztségek */
  el: number; miss: string[]; stale: string[]; seatMiss: string[];
  /** leghosszabb üresedés napokban, tisztségfajtánként (havi felbontás) */
  vac: Record<string, number>;
  /** lezárult szolgálatok: fajta, évek, a kezdet éve, valós személy-e */
  ten: [string, number, number, 0 | 1][];
  /** évente: a Képviselőház és a Szenátus átlagéletkora (ismert születési évűek) */
  age: [number, number, number][];
  par: PartyLife[];
  /** elnökválasztásonként a két nagy párton kívüli tagállami győztesek */
  odd: [number, string, string][];
  /** szövetségi választási rendszer változásai [év, kulcs, érték]; pártok effektív száma ekkor és a végén a választási összesítésből számolható */
  sys: [number, string, string][];
  /** hónapok: kitalált elnök szembenálló Képviselőházzal; ebből az elnök folyamatban lévő ügyével */
  opp: [number, number]; sc: number;
  /** nyílt jelölések: a versenyben lévő jelöltek effektív száma (az állásuk szerint) a küldöttek első harmadának kiosztása után */
  third: number[];
  /** ötévente a két nagy párt előjeles távolsága tengelyenként (gazdaság, társadalom, rend, nemzet) */
  gap: [number, number[]][];
  /** népszámlálásonként a tagállami népességnövekedés (országos átlagtól vett) éves szórása ezrelékben, népességgel súlyozva */
  grow: [number, number][];
  noWhy: number; logBad: number;
}

export function contMeter(w: World, seed: string, years: number, mode: 'lab' | 'motor'): { day: () => void; end: () => ContRun } {
  const us = w.us!, d0 = w.day, R: ContRun = { seed, years, mode, done: 0, nop: 0, act: [0, 0], spk: [0, 0], off: 0, el: 0, miss: [], stale: [], seatMiss: [], vac: {}, ten: [], age: [], par: [], odd: [], sys: [], opp: [0, 0], sc: 0, third: [], gap: [], grow: [], noWhy: 0, logBad: 0 };
  let act = 0, spk = 0, logDay = w.day, pop0: [number, number[]] | null = null; const who = new Map<string, [string, number]>(), empty = new Map<string, number>(), life = new Map<string, PartyLife>(), seen = new Set<string>(), sys: Record<string, string> = {};
  const scan = (): void => {
    for (const k of KINDS) for (const of of officesOf(us, k)) {
      const h = holder(us, of)!; if (!h.h) { const e = h.vac ?? empty.get(of) ?? w.day; empty.set(of, e); R.vac[k] = Math.max(R.vac[k] ?? 0, w.day - e); } else empty.delete(of);
      if (h.h && h.until !== undefined && h.until > 0 && h.until < w.day && R.stale.length < 20) R.stale.push(`${iso(w.day)} ${of}`);
      const o = who.get(of); if (o && o[0] === h.h) continue; if (o?.[0] && o[1] > 0) R.ten.push([k, Math.round((w.day - o[1]) / 36.525) / 10, ymd(o[1]).y, isReal(o[0]) ? 1 : 0]); who.set(of, [h.h, h.since]);
    }
  };
  const rules = (): void => { for (const k of ['house.sys', 'ec.mode', 'cfin', 'sc.term', 'cong.limit.h', 'cong.limit.s', 'fed.bal'] as const) { const v = String(fedRule(w, k)); if (sys[k] !== undefined && sys[k] !== v) R.sys.push([ymd(w.day).y, k, v]); sys[k] = v; } };
  scan(); rules();
  const day = (): void => {
    const t = ymd(w.day); if (us.on !== 1) { R.off++; return; }
    const P = presidency(us); if (P === 'vacant') R.nop++; if (P === 'acting') { R.act[0]++; R.act[1] = Math.max(R.act[1], ++act); } else act = 0;
    if (!us.fed.lead.spk) { R.spk[0]++; R.spk[1] = Math.max(R.spk[1], ++spk); } else spk = 0;
    if (t.y % 2 === 0 && t.m === 11 && w.day === electionDay(t.y)) { R.el++; const h = us.el.hist.at(-1); if (!h || h.d !== w.day || h.k !== (t.y % 4 ? 'mid' : 'pres')) R.miss.push(iso(w.day)); if (t.y % 4 === 0) (us.el.ec?.stv ?? []).forEach((x, i) => { if (x && x[0] && !us.env.top.includes(x[0])) R.odd.push([t.y, us.st[i].id, x[0]]); }); }
    // az új Kongresszus és az új elnöki ciklus első napja: betöltetlen helyek
    if (t.y % 2 === 1 && t.m === 1 && t.d === 4 && w.day > d0 + 30) { const n = us.fed.hou.filter((x) => !x.h).length, s = us.fed.sen.filter((x) => !x.h).length; if (n + s) R.seatMiss.push(`${t.y}: ${n} + ${s}`); }
    if (t.y % 4 === 1 && t.m === 1 && t.d === 20 && (us.fed.term.from !== w.day || !us.fed.pres.h)) R.seatMiss.push(`${t.y}: elnök`);
    for (const n of us.el.nom) { const k = n.pa + n.y; if (seen.has(k) || n.stg !== 'prim' || n.c.length < 3) continue; const left = n.cal.reduce((s, c) => s + c[2], 0), got = n.c.reduce((s, c) => s + c.del, 0); if (got * 2 >= left && got > 0) { seen.add(k); if (!n.c.some((c) => c.inc)) R.third.push(Math.round(100 * enp(n.c.filter((c) => c.out === undefined).map((c) => c.s ?? 0))) / 100); } }
    const sc = us.ppl.a[us.fed.pres.h]?.sc ?? 0; R.sc = Math.max(R.sc, sc);
    if (t.d !== 1) return; scan(); rules(); const c = federalControl(us); if (c.pres && !isReal(us.fed.pres.h) && c.h.length && !c.h.includes(c.pres)) { R.opp[0]++; if (sc > 0.1) R.opp[1]++; }
    for (const e of us.log.e) if (e.d > logDay && !e.why.length) R.noWhy++; logDay = w.day;
    if (t.m === 4 && t.y % 10 === 0) {
      const v = us.st.slice(0, 51).map((s) => s.pop), N = v.reduce((a, b) => a + b, 0); if (pop0) { const B = pop0[1].reduce((a, b) => a + b, 0), n = t.y - pop0[0]; R.grow.push([t.y, Math.round(100 * Math.sqrt(v.reduce((s, x, i) => s + (x / N) * ((1000 * Math.log((x / pop0![1][i]) / (N / B))) / n) ** 2, 0))) / 100]); } pop0 = [t.y, v];
    }
    if (t.m === 2 && (t.y - ymd(d0).y) % 5 === 0) { const [a, b] = majors(us); R.gap.push([t.y, a.pos.map((x, i) => Math.round(1000 * (b.pos[i] - x)) / 1000)]); }
    if (t.m === 2) {
      const H: Record<string, number> = {}; for (const s of us.fed.hou) H[s.p] = (H[s.p] ?? 0) + 1; for (const p of us.par) { const o = life.get(p.id) ?? [p.id, ymd(p.since || d0).y, 0, 0, 0]; o[2] = p.end !== undefined ? ymd(p.end).y : 0; o[3] = Math.max(o[3], p.v); o[4] = Math.max(o[4], H[p.id] ?? 0); life.set(p.id, o); }
      const m = (L: readonly { h: string }[]): number => { const a = L.map((s) => (s.h ? ageOf(us, s.h, w.day) : -1)).filter((x) => x > 0); return a.length ? Math.round((10 * a.reduce((s, x) => s + x, 0)) / a.length) / 10 : 0; }; R.age.push([t.y, m(us.fed.hou), m(us.fed.sen)]);
    }
  };
  const end = (): ContRun => { R.done = (w.day - d0) / 365.25; R.logBad = us.log.bad; R.par = [...life.values()]; return R; };
  return { day, end };
}

/** A folytonossági, pályafutási és pártrendszeri mutatók sorai. */
export function reportCont(C: readonly ContRun[], E: readonly Run[], rows?: Row[]): string {
  const out: string[] = [], row = (name: string, v: string, doc = '–', band = '–', ok?: boolean): void => { rows?.push({ name, v, doc, band, ...(ok === undefined ? {} : { ok }) }); out.push(`${name.padEnd(84)} ${v.padStart(30)}   ${doc.padEnd(40)}  ${band.padEnd(24)}${ok === undefined ? '' : ok ? 'rendben' : 'SÁVON KÍVÜL'}`.trimEnd()); };
  const S = (f: (c: ContRun) => number): number => C.reduce((s, c) => s + f(c), 0), M = (f: (c: ContRun) => number): number => Math.max(...C.map(f)), Y = S((c) => c.done), all = <T>(f: (c: ContRun) => readonly T[]): T[] => C.flatMap((c) => [...f(c)]), mean = (a: readonly number[]): number => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), med = (a: readonly number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1] ?? NaN, pc = (x: number): string => (100 * x).toFixed(1) + '%';
  row('törvényes szövetségi választás: kimaradt / összes', `${S((c) => c.miss.length)} / ${S((c) => c.el)}`, 'törvény szerint mind', '0', S((c) => c.miss.length) === 0);
  row('a hivatalba lépés napján betöltetlen tisztség (alkalom)', String(S((c) => c.seatMiss.length)), '–', 'előfordulhat haláleset miatt'); row('lejárt megbízatással betöltött tisztség (hónap–hely)', String(S((c) => c.stale.length)), 'törvény szerint nincs', '0', S((c) => c.stale.length) === 0);
  for (const k of KINDS) if (k !== 'P') row(`leghosszabb üresedés: ${k} (nap)`, String(M((c) => c.vac[k] ?? 0)), '–', '–');
  row('nap elnök és ügyvezető elnök nélkül', String(S((c) => c.nop)), 'alkotmány szerint nincs', '0', S((c) => c.nop) === 0); row('ügyvezetett napok: összes, leghosszabb', `${S((c) => c.act[0])}, ${M((c) => c.act[1])}`); row('a Képviselőház elnöke nélküli napok: leghosszabb, összes', `${M((c) => c.spk[1])}, ${S((c) => c.spk[0])}`, 'leghosszabb 62 nap (1855–56, közismert)', '–'); row('felfüggesztett napok', String(S((c) => c.off)));
  const ten = all((c) => c.ten), T = (k: string, a = 0): number[] => ten.filter((x) => x[0] === k && !x[3] && x[2] >= 2033 + a).map((x) => x[1]); for (const [k, n] of [['H', 'képviselő'], ['S', 'szenátor'], ['G', 'kormányzó']] as const) { const a = T(k); row(`lezárult szolgálat hossza, ${n}: átlag, középső (év)`, a.length ? `${mean(a).toFixed(1)}, ${med(a).toFixed(1)}` : '–', k === 'G' ? 'korlát: a legtöbb tagállamban 8 év' : '–'); }
  const ages = all((c) => c.age.filter((a) => a[0] >= 2047)); if (ages.length) { const h = mean(ages.map((a) => a[1])), s = mean(ages.map((a) => a[2])); row('átlagéletkor 2047 után: Képviselőház, Szenátus', `${h.toFixed(1)}, ${s.toFixed(1)}`, 'kb. 58, 64 (118–119., közismert)'); }
  const real = (y: number): number[] => E.flatMap((r) => r.real.filter((x) => x[0] === y).map((x) => x[1])); if (real(2043).length) row('valós személyek aránya a követett tisztségekben 2043-ban', pc(mean(real(2043))), 'szabály: 12–16 év után nincs', '≤ 0,5%', mean(real(2043)) <= 0.005);
  const late = all((c) => c.par.filter((p) => p[1] > 2027)), lived = late.filter((p) => p[2] > 0).map((p) => p[2] - p[1]); row('új pártok (100 évre); megszűntek középső élettartama (év)', `${((100 * late.length) / Y).toFixed(1)}; ${lived.length ? med(lived) : '–'}`); row('  új pártok legnagyobb szavazataránya (legjobb, középső)', late.length ? `${pc(Math.max(...late.map((p) => p[3])))}, ${pc(med(late.map((p) => p[3])))}` : '–');
  const odd = all((c) => c.odd), by: Record<string, number> = {}; for (const o of odd) by[o[1]] = (by[o[1]] ?? 0) + 1; const ne = E.reduce((s, r) => s + r.cyc.filter((c) => c.k === 'pres').length, 0); row('harmadik erő tagállami elnökválasztási győzelme (100 választásra)', `${((100 * odd.length) / Math.max(1, ne)).toFixed(1)}${odd.length ? ` (${Object.keys(by).sort((a, b) => by[b] - by[a]).slice(0, 4).map((k) => `${k} ${by[k]}`).join(', ')})` : ''}`, '1976–2024: 0');
  const nr = all((c) => c.third); row('nyílt elnökjelölés: a küldöttek harmada után 2-nél kevesebb effektív jelölt', nr.length ? `${pc(nr.filter((x) => x < 2).length / nr.length)} (${nr.length})` : '–', '–', '≥ 80%', nr.length ? nr.filter((x) => x < 2).length / nr.length >= 0.8 : undefined); const Q = (k: string): number => E.reduce((s, r) => s + (r.s[k] ?? 0), 0); row('többfordulós jelölőgyűlés a nyílt jelölések arányában', Q('nom.open') ? `${pc(Q('nom.multi') / Q('nom.open'))} (${Q('nom.open')})` : '–', '–', '≤ 5%', Q('nom.open') ? Q('nom.multi') / Q('nom.open') <= 0.05 : undefined);
  row('kitalált elnök szembenálló Képviselőházzal: hónap; ebből folyamatban lévő üggyel', `${S((c) => c.opp[0])}; ${S((c) => c.opp[1])}`); row('szövetségi választási szabály változásai', all((c) => c.sys.map((x) => `${c.seed} ${x.join(' ')}`)).join('; ') || 'nincs');
  const sysc = C.flatMap((c, i) => c.sys.filter((x) => x[1] === 'house.sys' && x[2] !== 'smd').map((x) => { const a = E[i].cyc.filter((q) => q.y <= x[0]).map((q) => q.enpV), b = E[i].cyc.filter((q) => q.y > x[0] + 8).map((q) => q.enpV); return `${c.seed} ${x[2]} ${mean(a).toFixed(2)}→${b.length ? mean(b).toFixed(2) : '–'}`; })); if (sysc.length) row('a pártok effektív száma a képviselőházi reform előtt → utána', sysc.join('; '));
  const gr = [...new Set(all((c) => c.grow.map((g) => g[0])))].sort(); if (gr.length) row(`tagállami növekedés súlyozott szórása évtizedenként (${gr.join(', ')}), ‰/év`, gr.map((y) => mean(all((c) => c.grow.filter((g) => g[0] === y).map((g) => g[1]))).toFixed(1)).join(', '), '2000–10: 6,4; 2010–20: 4,6; 2020–26: 6,4'); const gy = [...new Set(all((c) => c.gap.map((g) => g[0])))].filter((y) => (y - 2027) % 25 === 0).sort(); for (const [i, n] of ['gazdaság', 'társadalom', 'rend', 'nemzet'].entries()) row(`a két nagy párt távolsága a(z) ${n} tengelyen: ${gy.join(', ')}`, gy.map((y) => mean(all((c) => c.gap.filter((g) => g[0] === y).map((g) => g[1][i]))).toFixed(3)).join(', '));
  row('ok nélküli naplóbejegyzés', String(S((c) => c.noWhy)), '–', '0', S((c) => c.noWhy) === 0); row('a tartalmi őr által visszatartott bejegyzés', String(S((c) => c.logBad)), '–', '0', S((c) => c.logBad) === 0);
  return out.join('\n');
}

export interface LongRun { e: Run; i: InstRun; c: ContRun }
/** Egy mag futása mindhárom mérővel. */
export function longRun(seed: string, years: number, o: { motor?: boolean; fic?: FicOpts; focus?: string } = {}): LongRun {
  const fic = o.fic ? { fic: o.fic } : {}, w = newGame({ seed, mode: 'observer', country: o.motor && o.focus ? o.focus : 'HUN', ...(o.motor ? { us: true, ...fic } : {}) }); if (!o.motor) initUs(w, fic); if (!w.us) throw new Error('a részletes amerikai modell nem indult el');
  const E = electionMeter(w, seed, years), I = instMeter(w, seed, years), C = contMeter(w, seed, years, o.motor ? 'motor' : 'lab'), stop = dayOf(ymd(w.day).y + years, 3, 2), full = dayOf(ymd(w.day).y + years, 1, 2); let err: unknown, inst: InstRun | undefined;
  // az intézményi mérés az utolsó teljes év végén zárul; a választási mérő a januári hivatalba lépések után, februárban olvassa az utolsó választást
  try { while (w.day < stop) { const a = performance.now(), c0 = process.cpuUsage(); if (o.motor) tick(w); else labStep(w); const c = process.cpuUsage(c0); if (!inst) { I.day(performance.now() - a, (c.user + c.system) / 1000); if (w.day === full) inst = structuredClone(I.end()); } C.day(); E.day(); } } catch (e) { err = e; }
  return { e: E.end(), i: inst && !err ? inst : I.end(err), c: C.end() };
}
/** A három jelentés közös sorai. */
export function rowsOf(R: readonly LongRun[]): { rows: Row[]; text: string } {
  const rows: Row[] = [], e = R.map((r) => r.e), text = [report(e, rows), reportInst(R.map((r) => r.i), rows), '', '== Folytonosság, pályafutások, pártrendszer', reportCont(R.map((r) => r.c), e, rows)].join('\n'); return { rows, text };
}

if (process.argv[1]?.endsWith('usa-longrun.ts')) {
  const A = process.argv.slice(2), flag = (k: string): boolean => { const i = A.indexOf(k); if (i >= 0) A.splice(i, 1); return i >= 0; }, opt = (k: string): string | undefined => { const i = A.indexOf(k); return i < 0 ? undefined : A.splice(i, 2)[1]; };
  const motor = flag('--motor'), table = flag('--jelentes'), raw = opt('--nyers'), f = opt('--fic'), focus = opt('--fokusz'), years = Number(A[1] ?? 100); if (!A[0] || !(years > 0) || (focus && !motor)) throw new Error('használat: node tools/usa-longrun.ts <mag> [évek] [--motor] [--fokusz <ország>] [--fic <modul>] [--nyers <fájl>] [--jelentes]');
  const fic = f ? (await import('./fic-lab.ts')).parseFic(f) : undefined, R = longRun(A[0], years, { motor, ...(fic ? { fic } : {}), ...(focus ? { focus } : {}) }); if (raw) writeFileSync(raw, JSON.stringify(R)); const { rows, text } = rowsOf([R]);
  console.log(table ? text : JSON.stringify({ seed: A[0], years, mode: motor ? 'motor' : 'lab', ...(focus ? { focus } : {}), ...(f ? { fic: f } : {}), done: R.c.done, ...(R.i.err ? { err: R.i.err } : {}), bad: [...R.e.bad, ...R.i.bad], rows }, null, 1)); if (R.i.err) process.exitCode = 1;
}
