/**
 * Az alkotmányos réteg hosszú távon: egy világ N évig játékos nélkül; az államforma- és kormányforma-váltások, a kísérletek és a trónváltások összesítése,
 * az érintett országok, és szerkezeti ellenőrzés a váltások után (friss választás, kormánypárt, az államfői tisztség következetessége, ok és következmény
 * minden eseménynél, a játszott ország szerkezete).
 *   node tools/constitution.ts [ország] [évek] [mag] [forgatókönyv|-] [--json]
 * A dokumentáció (docs/POLITIKAI_RENDSZER.md, „Alkotmányos réteg”) mérései ezzel készültek.
 */
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { ymd } from '../src/core/calendar.ts';
import { ROW } from '../src/world/data.ts';
import { crownOf, worldConstitution } from '../src/polity/view.ts';
import { audit } from './longrun.ts';
import type { Country } from '../src/world/types.ts';

export interface ConstitutionRun {
  country: string; years: number; seed: string;
  /** események száma `fajta/eredmény` szerint (start = indult, ok = siker, fail = kudarc, drop = lekerült a napirendről, ext = más folyamat hajtotta végre, throne = trónváltás) */
  by: Record<string, number>;
  /** országok, amelyeknek a futás végén más az államformája, illetve a kormányformája, mint a kezdőnapon */
  formChanged: string[]; systemChanged: string[];
  /** változatlan államformájú és kormányformájú szuverén országok száma, az összes szuverén ország */
  unchanged: number; n: number;
  /** ország-hónapok, amelyekben a folyamat nyomása nem nulla (a jelöltek köre) */
  candMonths: Record<string, number>; months: number;
  /** országok, amelyekben a futás során volt népmozgalom, illetve katonai hatalomátvétel */
  revoltCountries: number; coupCountries: number;
  /** a szerkezeti ellenőrzés hibái (üres, ha minden rendben) */
  faults: string[];
  /** a korona elfogadottsága a kezdetkor és a végén (százalékpont), monarchiánként */
  crowns: string[];
  /** az események időrendben (a trónváltások nélkül), okokkal és következményekkel */
  lines: string[];
}

export function constitutionRun(country = 'HUN', years = 50, seed = 'a1', scenario?: string): ConstitutionRun {
  const w = newGame({ seed, mode: 'observer', country, ...(scenario ? { scenario } : {}) });
  const end = w.day + Math.round(years * 365.25), size0 = w.nation.mps.length, faults: string[] = [];
  const all = (): Country[] => Object.values(w.countries), sys0: Record<string, string> = {}, form0: Record<string, string | undefined> = {};
  for (const c of all()) { sys0[c.id] = c.inst.system; form0[c.id] = c.pol?.form; }
  const cand: Record<string, number> = { pres: 0, parl: 0, rep: 0, dyn: 0, sec: 0, rest: 0, coh: 0 }; let months = 0, lastM = -1;
  while (w.day < end) {
    try { tick(w); } catch (e) { faults.push('kivétel: ' + ((e as Error).stack ?? String(e)).split('\n').slice(0, 4).join(' | ')); break; }
    const m = ymd(w.day).m; if (m !== lastM) { lastM = m; months++; for (const c of all()) { const q = c.pol?.con?.q; for (const k of Object.keys(cand)) if (q?.[k]) cand[k]++; } }
  }
  // szerkezeti ellenőrzés a többi országon (a mandátumösszeg eltérését nem vizsgálja: az a rétegtől függetlenül, az alapmodellben is előfordul)
  for (const c of all()) { const P = c.pol; if (!P || !ROW.get(c.id)?.sov || c.id === w.focus) continue;
    const sup = c.parties.reduce((a, p) => a + p.support, 0), el = c.inst.lower.elected && c.inst.electoral.kind !== 'none';
    if (!Number.isFinite(sup) || Math.abs(sup - 1) > 0.02) faults.push(`${c.id}: támogatottságok összege ${sup}`);
    if (c.parties.some((p) => !Number.isFinite(p.support) || p.support < 0)) faults.push(`${c.id}: értelmetlen támogatottság`);
    if (years >= 12 && el && !P.junta && !P.tr && c.inst.system !== 'oneparty' && P.regime < 4 && w.day - c.lastElection > 365.25 * 8) faults.push(`${c.id}: ${Math.round((w.day - c.lastElection) / 365)} éve nem volt választás (${c.inst.system}, rezsim ${P.regime})`);
    if (el && !P.junta && c.inst.system !== 'oneparty' && P.regime < 4 && !c.parties.some((p) => p.inGov)) faults.push(`${c.id}: nincs kormánypárt (${c.inst.system})`);
    if (c.inst.system === 'presidential' && c.inst.head.by !== 'people' && sys0[c.id] !== 'presidential') faults.push(`${c.id}: elnöki rendszer, de az államfőt nem a nép választja`);
    if (P.form === 'republic' && c.inst.head.by === 'hereditary' && form0[c.id] !== 'republic') faults.push(`${c.id}: köztársaság örökletes államfővel`);
    if (P.form === 'republic' && form0[c.id] !== 'republic' && c.headQ) faults.push(`${c.id}: köztársaság a régi (dokumentált) uralkodóval`);
    const R = c.inst.rules, elects = R ? R.head.by !== 'hereditary' && R.head.by !== 'college' : c.inst.head.by === 'parliament' && P.form === 'republic' && !P.junta && P.regime < 4;
    if (c.headUntil != null && c.inst.system !== 'presidential' && c.headUntil < w.day - 400 && elects) faults.push(`${c.id}: lejárt államfői megbízatás (${Math.round((w.day - c.headUntil) / 365)} éve)`);
    for (const e of P.log) if (!e.why?.length || !e.fx?.length) faults.push(`${c.id}: ok vagy következmény nélküli esemény (${e.k}: ${e.t})`);
    for (const e of P.con?.h ?? []) if (!e.why?.length || !e.fx?.length) faults.push(`${c.id}: ok vagy következmény nélküli alkotmányos esemény (${e.k}/${e.r})`);
    if (P.con?.cl !== undefined && !Number.isFinite(P.con.cl)) faults.push(`${c.id}: a korona elfogadottsága nem szám`);
  }
  faults.push(...audit(w, w.nation.mps.length === size0 ? size0 : w.nation.mps.length).map((x) => 'játszott ország: ' + x));
  const ev = worldConstitution(w), by: Record<string, number> = {};
  for (const e of ev) by[`${e.k}/${e.r}`] = (by[`${e.k}/${e.r}`] ?? 0) + 1;
  const lines = ev.filter((e) => e.r !== 'throne').map((e) => `${ymd(e.d).y} ${e.c} ${e.k}/${e.r}${e.route ? ' [' + e.route + ']' : ''}${e.yes !== undefined ? ' igen ' + Math.round(e.yes * 1000) / 10 + '%' : ''}${e.f ? ` ${e.f[0]}→${e.f[1]}` : ''}${e.s && e.s[0] !== e.s[1] ? ` ${e.s[0]}→${e.s[1]}` : ''} | ${e.t} | OK: ${e.why.join('; ')} | KÖV: ${e.fx.join('; ')}`);
  const sov = all().filter((c) => c.pol && ROW.get(c.id)?.sov);
  const formChanged = sov.filter((c) => c.pol!.form !== form0[c.id]).map((c) => `${c.id}:${form0[c.id]}→${c.pol!.form}`), systemChanged = sov.filter((c) => c.inst.system !== sys0[c.id]).map((c) => `${c.id}:${sys0[c.id]}→${c.inst.system}`);
  const crowns = sov.filter((c) => c.pol!.form === 'monarchy').map((c) => { const v = crownOf(w, c.id); return v ? `${c.id} ${Math.round(v.v0 * 100)}→${Math.round(v.v * 100)}` : `${c.id} ?`; });
  return { country, years, seed, by, formChanged, systemChanged, unchanged: sov.length - new Set([...formChanged, ...systemChanged].map((x) => x.slice(0, 3))).size, n: sov.length, candMonths: cand, months,
    revoltCountries: sov.filter((c) => (c.pol!.last?.revolt ?? 0) > 0).length, coupCountries: sov.filter((c) => (c.pol!.last?.coup ?? 0) > 0).length, faults: [...new Set(faults)].slice(0, 30), crowns, lines };
}

export function describeConstitution(r: ConstitutionRun): string {
  const L: string[] = [], KS: [string, string][] = [['republic', 'köztársaság kikiáltása'], ['restoration', 'a monarchia visszaállítása'], ['dynasty', 'monarchia kikiáltása'], ['theocracy', 'teokratikus fordulat'], ['secular', 'a teokratikus rend megszüntetése'], ['presidential', 'áttérés elnöki rendszerre'], ['parliamentary', 'áttérés parlamentáris rendszerre']];
  L.push(`${r.country}, ${r.years} év, mag: ${r.seed} — alkotmányos változások (szimuláció)`);
  for (const [k, name] of KS) L.push(`  ${name.padEnd(34)} indult ${r.by[k + '/start'] ?? 0}, siker ${r.by[k + '/ok'] ?? 0}, kudarc ${r.by[k + '/fail'] ?? 0}, lekerült ${r.by[k + '/drop'] ?? 0}`);
  L.push(`  más folyamat által végrehajtott váltás: ${r.by['ext/ext'] ?? 0}; trónváltás (országonként számolva): ${r.by['throne/throne'] ?? 0}`);
  L.push(`  államforma változott: ${r.formChanged.join(', ') || '–'}`); L.push(`  kormányforma változott: ${r.systemChanged.join(', ') || '–'}`);
  L.push(`  változatlan: ${r.unchanged}/${r.n} ország; népmozgalom ${r.revoltCountries}, katonai hatalomátvétel ${r.coupCountries} országban`);
  L.push(`  szerkezeti hibák: ${r.faults.length}`); for (const f of r.faults) L.push(`    ! ${f}`);
  for (const l of r.lines) L.push(`    ${l.slice(0, 260)}`);
  return L.join('\n');
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), json = args.includes('--json'), [country = 'HUN', years = '50', seed = 'a1', scenario] = args.filter((a) => a !== '--json');
  const r = constitutionRun(country, +years, seed, scenario && scenario !== '-' ? scenario : undefined);
  console.log(json ? JSON.stringify(r, null, 1) : describeConstitution(r));
}
