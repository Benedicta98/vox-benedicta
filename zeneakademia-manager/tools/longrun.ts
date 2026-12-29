/**
 * Hosszú, önálló futások: a világ játékos nélkül él 10, 25 vagy 50 évig, és a program jelentést ír arról, ami a specifikációban
 * ellenőrizendő: generációváltás, vezetőválasztások, pedagógiai reformok, pénzügyi stabilitás, a művészi életpályák változatossága.
 *
 *   node tools/longrun.ts [--years 50] [--from 2026] [--seed x] [--focus lfze] [--quiet] [--json fájl]
 */
import fs from 'node:fs';
import { stateHash } from '../src/engine/index.ts';
import { newWorld } from '../src/sim/newgame.ts';
import { tick } from '../src/sim/tick.ts';
import { PATHS, PDIMS, PDIM, pdist, plabel } from '../src/sim/dims.ts';
import { ageOf, headcount, liveInsts, teachersOf, yearOf } from '../src/sim/core.ts';
import { pathDiversity } from '../src/sim/career.ts';
import type { MWorld } from '../src/sim/types.ts';

const arg = (k: string, d: string): string => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const years = +arg('years', '50'), from = +arg('from', '2026'), seed = arg('seed', 'longrun-' + from), focus = arg('focus', 'lfze'), quiet = process.argv.includes('--quiet'), out = arg('json', '');
const f1 = (x: number): string => (Math.round(x * 10) / 10).toFixed(1), f2 = (x: number): string => (Math.round(x * 100) / 100).toFixed(2), pc = (x: number): string => Math.round(x * 100) + '%';
const say = (s = ''): void => { if (!quiet) console.log(s); };

export interface Report { from: number; years: number; seed: string; ms: number; hash: string; people: number; mb: number; checks: { name: string; ok: boolean; detail: string }[]; data: Record<string, unknown> }
export function run(o: { from: number; years: number; seed: string; focus: string }, log: (s?: string) => void = () => {}): { m: MWorld; rep: Report } {
  const t0 = Date.now(), m = newWorld({ year: o.from, seed: o.seed, focus: o.focus }), f0 = m.focus;
  const start = { T: new Set(Object.values(m.insts).flatMap((i) => i.teachers)), rectors: Object.fromEntries(Object.values(m.insts).map((i) => [i.id, i.rector])), pos: Object.fromEntries(Object.values(m.insts).map((i) => [i.id, [...i.pos]])), n: Object.keys(m.insts).length };
  log(`# Önálló futás: ${o.from}–${o.from + o.years}, mag: ${o.seed}, kiemelt intézmény: ${m.insts[f0].name}`);
  log(`Kezdés: ${Object.keys(m.insts).length} intézmény, ${Object.keys(m.people).length} szereplő (${Object.values(m.people).filter((p) => p.q).length} dokumentált valós személy).\n`);
  log('| év | intézm. | hallgató | oktató | átl. életkor | kezdő kar aránya | valós oktató | presztízs (átl.) | hallg. elég. | okt. elég. | egyenleg (medián) | megszorítás | szereplő | MB |'); log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  const snap = (): void => {
    const L = liveInsts(m), T = L.flatMap((i) => teachersOf(m, i)), bal = L.map((i) => { const h = i.fin.hist[i.fin.hist.length - 1]; return h ? h[3] / Math.max(1e-9, h[2]) : 0; }).sort((a, b) => a - b);
    log(`| ${yearOf(m)} | ${L.length} | ${L.reduce((a, i) => a + headcount(i), 0)} | ${T.length} | ${f1(T.reduce((a, t) => a + ageOf(m, t), 0) / T.length)} | ${pc(T.filter((t) => start.T.has(t.id)).length / T.length)} | ${pc(T.filter((t) => t.q).length / T.length)} | ${f2(L.reduce((a, i) => a + i.prestige, 0) / L.length)} | ${f2(L.reduce((a, i) => a + i.ssat, 0) / L.length)} | ${f2(L.reduce((a, i) => a + i.tsat, 0) / L.length)} | ${f1(100 * bal[Math.floor(bal.length / 2)])}% | ${L.filter((i) => i.fin.austerity).length} | ${Object.keys(m.people).length} | ${f1(JSON.stringify(m).length / 1e6)} |`);
  };
  snap();
  for (let y = 1; y <= o.years; y++) { for (let d = 0; d < 365; d++) tick(m); if (y % 5 === 0 || y === o.years) snap(); }
  const ms = Date.now() - t0, L = liveInsts(m), all = Object.values(m.insts), st = m.stats, F = m.insts[f0], checks: Report['checks'] = [], ck = (name: string, ok: boolean, detail: string): void => { checks.push({ name, ok, detail }); };
  // ---- generációváltás
  const T = L.flatMap((i) => teachersOf(m, i)), kept = T.filter((t) => start.T.has(t.id)).length / T.length, age = T.reduce((a, t) => a + ageOf(m, t), 0) / T.length, alumT = T.filter((t) => (t.masters ?? []).length).length / T.length;
  ck('Generációváltás: a kezdő oktatói kar cserélődik', o.years < 20 ? kept < 0.85 : o.years < 40 ? kept < 0.5 : kept < 0.12, `a mai oktatók ${pc(kept)}-a volt már a kezdőnapon is oktató; ${pc(alumT)}-uk a szimulációban végzett hallgatóból lett oktató`);
  ck('Az oktatói kar életkora stabil', age > 40 && age < 58, `átlagéletkor ${f1(age)} év`);
  const stu0 = F.ser.students?.[0] ?? 0, stuN = headcount(F); ck('A kiemelt intézmény létszáma nem omlik össze és nem száll el', stuN > stu0 * 0.6 && stuN < stu0 * 1.6, `${stu0} → ${stuN} hallgató`);
  // ---- vezetőválasztások
  const ch = all.filter((i) => !i.closed && i.rector !== start.rectors[i.id]).length;
  ck('Rektorválasztások zajlanak', (st.rectorElections ?? 0) >= Math.floor(o.years / 5) * L.length * 0.6, `${st.rectorElections ?? 0} választás, ${st.rectorChanges ?? 0} rektorváltás; ${ch}/${L.length} intézmény élén más áll, mint a kezdőnapon; ${st.overrides ?? 0} fenntartói felülbírálat`);
  ck('Tanszékvezetők és dékánok cserélődnek', (st.headChanges ?? 0) > o.years, `${st.headChanges ?? 0} tanszékvezető-váltás, ${st.deanChanges ?? 0} dékánváltás`);
  // ---- reformok
  const drift = L.filter((i) => start.pos[i.id]).map((i) => pdist(start.pos[i.id], i.pos)), md = drift.reduce((a, b) => a + b, 0) / Math.max(1, drift.length), rej = all.reduce((a, i) => a + i.proposals.filter((p) => p.state === 'failed').length, 0), pas = all.reduce((a, i) => a + i.proposals.filter((p) => p.state === 'passed').length, 0);
  ck('Pedagógiai reformok születnek és el is buknak', (st.reforms ?? 0) > o.years * 2 && rej > 0, `${st.reforms ?? 0} elfogadott változtatás; a megőrzött javaslatok közül ${pas} elfogadott, ${rej} elutasított; ${st.movements ?? 0} reformmozgalom (${st.movementsWon ?? 0} sikeres)`);
  ck('Az intézmények profilja elmozdul, de nem olvad egybe', md > 0.01 && spread(L.map((i) => i.pos)) > 0.05, `átlagos elmozdulás a pedagógiai térben ${f2(md)}; az intézmények közti átlagos távolság ${f2(spread(L.map((i) => i.pos)))} (kezdetben ${f2(spread(Object.values(start.pos)))})`);
  const use: Record<string, number> = {}; for (const t of T) use[t.t!.method] = (use[t.t!.method] ?? 0) + 1;
  const known = Object.values(m.methods).filter((x) => x.since <= o.from + o.years - 15).length; // a korai korszakokban még csak a mesteriskola létezik
  ck('Több tanítási módszer él egymás mellett', known < 2 || Object.values(use).filter((n) => n / T.length > 0.03).length >= 2, Object.entries(use).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${m.methods[k]?.name ?? k} ${pc(n / T.length)}`).join(', '));
  ck('A tanszéki szerkezet változik', o.years < 20 || (st.deptNew ?? 0) + (st.deptMerge ?? 0) + (st.deptClose ?? 0) > 0, `${st.deptNew ?? 0} új tanszék, ${st.deptMerge ?? 0} összevonás, ${st.deptClose ?? 0} megszüntetés`);
  // ---- pénzügyek
  const yrs = all.flatMap((i) => i.fin.hist.map((h) => h[3] / Math.max(1e-9, h[2]))), bad = yrs.filter((x) => x < -0.05).length / Math.max(1, yrs.length), debt = L.map((i) => i.fin.debt / Math.max(1e-9, i.fin.hist[i.fin.hist.length - 1]?.[2] ?? 1));
  ck('Pénzügyi stabilitás: a hiány kezelhető marad', bad < 0.25 && Math.max(...debt) < 1.2, `az intézményi évek ${pc(bad)}-ában volt 5%-nál nagyobb hiány; a legnagyobb adósság az éves kiadás ${pc(Math.max(...debt))}-a; ${all.reduce((a, i) => a + (i.ser.year?.length ?? 0), 0) ? '' : ''}${st.closed ?? 0} intézmény szűnt meg, ${st.founded ?? 0} alakult`);
  ck('A kiemelt intézmény működőképes marad', !F.closed && F.fin.debt < (F.fin.hist[F.fin.hist.length - 1]?.[2] ?? 1), `${F.short}: nettó vagyon ${f1(F.fin.cash - F.fin.debt)}, alapítványi vagyon ${f1(F.fin.endow)}, megszorítás: ${F.fin.austerity ? 'van' : 'nincs'}`);
  // ---- pályák
  const tot = PATHS.reduce((a, d) => a + (st['path:' + d.id] ?? 0), 0), dist = PATHS.map((d) => ({ id: d.id, name: d.name, n: st['path:' + d.id] ?? 0 })).sort((a, b) => b.n - a.n), div = pathDiversity(m);
  // siker a harmadik pályaév végén, az összes addigi végzettre (torzítatlan: addig senki sem kerül ki a világból)
  const succ: Record<string, [number, number]> = {}; for (const d of PATHS) if (st['pn:' + d.id]) succ[d.id] = [st['ps:' + d.id] ?? 0, st['pn:' + d.id]];
  ck('A művészi életpályák változatosak', div > 0.75 && dist.filter((d) => d.n / tot > 0.03).length >= 8, `${tot} pályakezdő ${PATHS.length} pályán, normált entrópia ${f2(div)}; ${dist.map((d) => `${d.name} ${pc(d.n / tot)}`).join(', ')}`);
  const viable = Object.entries(succ).filter(([k, [s, n]]) => k !== 'left' && n >= 5 && s / n > 0.45).length;
  ck('Többféle pályán lehet sikeresnek lenni', viable >= 6, Object.entries(succ).filter(([, v]) => v[1] >= 5).map(([k, [s, n]]) => `${PATHS.find((d) => d.id === k)?.name ?? k}: ${f2(s / n)}`).join(', '));
  ck('Művészeti élet: művek, együttesek, versenyek', (st.works ?? 0) > o.years * 5 && (st.ensembles ?? 0) > o.years, `${st.works ?? 0} új mű, ${st.ensembles ?? 0} együttes alakult (${m.ensembles.filter((e) => !e.ended).length} működik), ${st.competitions ?? 0} verseny, ${st.masterclasses ?? 0} mesterkurzus`);
  ck('Nemzetközi mozgás', (st.mobility ?? 0) > o.years && (st.transfers ?? 0) > 0, `${st.mobility ?? 0} hallgató folytatta más intézményben, ${st.transfers ?? 0} oktatói átigazolás, ${st.exchanges ?? 0} részképzés; ${new Set(L.flatMap((i) => i.partners.map((p) => [i.id, p.with].sort().join('|') + p.kind))).size} partnerség`);
  // ---- valós személyek
  const realBad = Object.values(m.people).filter((p) => p.q && (p.tr.some((x) => x !== 0.5) || p.pos || /Elhunyt/.test(p.end?.[1] ?? ''))).length;
  ck('Valós személyhez nincs kitalált jellem, saját álláspont vagy haláleset', realBad === 0, `${Object.values(m.people).filter((p) => p.q).length} valós személy a világban, ebből szabálysértő: ${realBad}`);
  const rep: Report = { from: o.from, years: o.years, seed: o.seed, ms, hash: stateHash(m), people: Object.keys(m.people).length, mb: JSON.stringify(m).length / 1e6, checks, data: { stats: st, paths: dist, focus: { id: F.id, rectors: F.elections.filter((e) => e.office === 'rector').map((e) => [new Date(e.day * 864e5).getUTCFullYear(), m.people[e.winner ?? '']?.name ?? '?', !!m.people[e.winner ?? '']?.q, !!e.override]), pos0: start.pos[F.id], pos: F.pos, label0: plabel(start.pos[F.id]), label: plabel(F.pos), schools: F.schools.map((s) => [s.name, s.share, plabel(s.pos)]), depts: F.depts.map((d) => [d.name, d.founded, d.closed ?? null]) }, rank: m.rank.map(([id, v]) => [m.insts[id].short, v]), methods: use } };
  log(`\n## Ellenőrzések (${checks.filter((c) => c.ok).length}/${checks.length} teljesült)\n`); for (const c of checks) log(`- ${c.ok ? '✔' : '✘'} **${c.name}** – ${c.detail}`);
  log(`\n## A kiemelt intézmény: ${F.name}\n`);
  log(`- Profil: ${plabel(start.pos[F.id])} → ${plabel(F.pos)}; legnagyobb elmozdulások: ${PDIMS.map((d, k) => ({ d, v: F.pos[k] - start.pos[F.id][k] })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 4).map((x) => `${PDIM[x.d].name} ${x.v >= 0 ? '+' : '−'}${Math.abs(Math.round(x.v * 100))}`).join(', ')}`);
  log(`- Rektorok a szimulációban: ${F.elections.filter((e) => e.office === 'rector').map((e) => `${new Date(e.day * 864e5).getUTCFullYear()}: ${m.people[e.winner ?? '']?.name ?? '?'}${m.people[e.winner ?? '']?.q ? ' (valós személy, szimulált megválasztás)' : ''}${e.override ? ' [fenntartói felülbírálat]' : ''}`).join('; ') || '–'}`);
  log(`- Pedagógiai iskolák: ${F.schools.map((s) => `${s.name} ${pc(s.share)} (${plabel(s.pos)})`).join('; ') || '–'}`);
  log(`- Tanszékek: ${F.depts.filter((d) => !d.closed).length} működik; a futás alatt alapítva: ${F.depts.filter((d) => d.founded > o.from).map((d) => `${d.name} (${d.founded})`).join(', ') || '–'}; megszűnt vagy beolvadt: ${F.depts.filter((d) => d.closed).map((d) => `${d.name} (${d.closed})`).join(', ') || '–'}`);
  log(`- Hallgatók ${F.ser.students?.[0]} → ${headcount(F)}, presztízs ${f2(F.ser.prestige?.[0] ?? 0)} → ${f2(F.prestige)}, végzettek minősége ${f2(F.ser.quality?.[0] ?? 0)} → ${f2(F.quality)}`);
  log(`\n## Modellrangsor a futás végén\n\n${m.rank.map(([id, v], k) => `${k + 1}. ${m.insts[id].short} (${f2(v)})`).join(' · ')}`);
  log(`\n## Krónika: a legfontosabb események (${m.chron.length} bejegyzésből)\n`); for (const c of m.chron.filter((c) => c.w >= 0.6 && (c.inst === f0 || c.w >= 0.85)).slice(-28)) log(`- ${new Date(c.day * 864e5).toISOString().slice(0, 10)} · ${c.text}`);
  log(`\nFutásidő: ${f1(ms / 1000)} mp · szereplők: ${rep.people} · mentés mérete: ${f1(rep.mb)} MB · állapotkivonat: ${rep.hash}`);
  return { m, rep };
}
function spread(P: number[][]): number { let s = 0, n = 0; for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) { s += pdist(P[a], P[b]); n++; } return n ? s / n : 0; }
if (process.argv[1]?.endsWith('longrun.ts')) {
  const { rep } = run({ from, years, seed, focus }, say); if (out) fs.writeFileSync(out, JSON.stringify(rep, null, 1));
  if (quiet) console.log(`${rep.from}+${rep.years}: ${rep.checks.filter((c) => c.ok).length}/${rep.checks.length} ellenőrzés, ${f1(rep.ms / 1000)} mp, ${rep.hash}`);
  if (rep.checks.some((c) => !c.ok)) process.exitCode = 1;
}
