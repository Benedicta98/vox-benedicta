/**
 * Az elemző üzemmód parancssorból. Statisztikai modell a hivatalos választási adatokon, nem előrejelzés.
 *   node tools/forecast.ts adat                         a betöltött választások és a hivatalos mandátumok ellenőrzése
 *   node tools/forecast.ts visszameres [--md]           visszamérés (2014 → 2018, 2018 → 2022), kalibráció, a sáv ellenőrzése
 *   node tools/forecast.ts sablon --alap 2022           üres kutatási táblázat (csak fejléc)
 *   node tools/forecast.ts futtat --alap 2022 [--arany FIDESZ=48,EGYSEG=40] [--kutatas fajl.csv] [--sokasag "…"] [--felezes 14] [--aranyosit]
 *        [--kozosjelolt A+B:0.9] [--kozoslista A+B:0.9] [--reszvetel 1.1] [--level 1] [--hiba 2.5] [--futas 2000] [--mag 1] [--korzet 15] [--json]
 */
import fs from 'node:fs';
import * as F from '../src/forecast/index.ts';

const [cmd = 'sugo', ...rest] = process.argv.slice(2), opt = new Map<string, string[]>();
for (let i = 0; i < rest.length; i++) if (rest[i].startsWith('--')) { const k = rest[i].slice(2), v = rest[i + 1] !== undefined && !rest[i + 1].startsWith('--') ? rest[++i] : ''; opt.set(k, [...(opt.get(k) ?? []), v]); }
const one = (k: string, d = ''): string => opt.get(k)?.at(-1) ?? d, all = (k: string): string[] => opt.get(k) ?? [], has = (k: string): boolean => opt.has(k);
const n = (x: number, d = 1): string => x.toFixed(d).replace('.', ','), pc = (x: number, d = 1): string => n(100 * x, d), pad = (s: string | number, w: number): string => String(s).padEnd(w), lpad = (s: string | number, w: number): string => String(s).padStart(w);
const say = (...a: string[]): void => console.log(a.join(''));
const table = (head: string[], rows: (string | number)[][], md: boolean): void => { if (md) { say('| ', head.join(' | '), ' |'); say('|', head.map((_, i) => (i ? ' ---: ' : ' --- ')).join('|'), '|'); for (const r of rows) say('| ', r.join(' | '), ' |'); } else { const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length))); say(head.map((h, i) => (i ? lpad(h, w[i]) : pad(h, w[i]))).join('  ')); for (const r of rows) say(r.map((c, i) => (i ? lpad(c, w[i]) : pad(c, w[i]))).join('  ')); } say(''); };

function data(): void {
  for (const e of F.ELECTIONS) { const bad = F.checkElection(e), s = F.seatsOfElection(e), hp = F.homeParty(e);
    say(`${e.year} (${e.date}, beosztás: ${e.map}) – forrás: ${e.source}, lekérdezve: ${e.retrieved}`);
    say(`  érvényes listás szavazat: ${e.validList} (ebből levél: ${e.mailValid}); körzetek: ${e.cons.length}; körzeti listás adat: ${F.hasConList(e) ? 'van' : 'nincs'}`);
    say(`  a szavazatokból számolt mandátumok: ${Object.entries(s.total).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${F.labelOf(k, e.orgs[k] ?? e.lists.find((l) => l.id === k)?.name, e.year)} ${v}`).join(', ')}`);
    say(`  egyezés a hivatalos eredménnyel: ${bad.length ? 'ELTÉRÉS – ' + bad.join(', ') : 'igen (egyéni, listás, összes mandátum, kedvezményes kvóta' + (e.official.fragments ? ', töredékszavazatok' : '') + ')'}`);
    say(`  belföldi listás arányok: ${F.partyLists(e).filter((l) => l.home / hp >= 0.01).map((l) => `${F.labelOf(l.id, l.name, e.year)} ${pc(l.home / hp, 2)} %`).join(', ')}`); for (const u of e.urls) say('    ', u); say(''); if (bad.length) process.exitCode = 1; }
}
function backtest(md: boolean): void {
  const { results, cal } = F.backtests(), h = (s: string): void => say(md ? `### ${s}\n` : `== ${s} ==`);
  for (const b of results) {
    h(b.spec.label); say(`Egyéni győztes eltalálva: ${b.hits} / ${b.cons} körzet. A mandátumszámok eltérésének összege: ${b.seatError}. Nemzetiségi mandátum: számolt ${b.nat}, hivatalos ${b.oNat}; a modellben nem szereplő egyéni győztes: ${b.outside}.\n`);
    table(['Jelölő egység', 'egyéni: számolt', 'hivatalos', 'listás: számolt', 'hivatalos', 'összes: számolt', 'hivatalos', 'eltérés'], b.rows.map((r) => [r.name, r.smc, r.oSmc, r.list, r.oList, r.total, r.oTotal, (r.total - r.oTotal > 0 ? '+' : '') + (r.total - r.oTotal)]), md);
    table(['A jelölt aránya', 'körzetek', 'átlagos négyzetes hiba (pont)', 'átlagos eltérés (pont)'], b.rows.map((r) => [r.name, r.n, n(r.rmse, 2), (r.bias > 0 ? '+' : '') + n(r.bias, 2)]), md);
    table(['A lista körzeti aránya', 'alkalmazott inga', 'hiba (pont)', 'egyenletes', 'arányos'], b.swing.map((s) => [s.name, s.kind === 'flat' ? 'nincs minta' : s.kind === 'uniform' ? 'egyenletes' : 'arányos', n(s.used, 2), s.uniform === null ? '–' : n(s.uniform, 2), s.proportional === null ? '–' : n(s.proportional, 2)]), md);
    say(`Tévedések (${b.misses.length}): ${b.misses.map((m) => `${m.name} – számolt győztes: ${m.predicted} (${pc(m.margin)} pont előny), tényleges: ${m.actual} (${pc(m.actualMargin)} pont)`).join('; ') || 'nincs'}.\n`);
  }
  h('A körzeti eltérés becslése'); table(['Visszamérés', 'körzetek', 'átlag (országos)', 'megyék között', 'megyén belül'], [...cal.tests.map((t) => [t.label, t.n, n(100 * t.mean, 2), n(100 * t.r, 2), n(100 * t.l, 2)]), ['Alkalmazott érték (négyzetes közép)', cal.n, n(100 * cal.g, 2), n(100 * cal.r, 2), n(100 * cal.l, 2)]], md);
  h('A sáv ellenőrzése (a tényleges országos arányokkal, országos hiba nélkül)');
  const A = results.find((r) => r.spec.id === '2018b')!, B = results.find((r) => r.spec.id === '2022')!, runs: [F.BacktestResult, F.Calibration, string, string[]][] = [[A, cal, 'mindkét visszamérésből becsült szórással', ['2018b', '2022']], [B, cal, 'mindkét visszamérésből becsült szórással', ['2018b', '2022']], [B, F.calibrate([A]), 'csak a 2014 → 2018 visszamérésből becsült szórással', ['2018b']], [A, F.calibrate([B]), 'csak a 2018 → 2022 visszamérésből becsült szórással', ['2022']]];
  for (const [b, c, how, from] of runs) { const v = F.coverage(b, c, from); say(`${b.spec.label} – ${how}:`); table(['Jelölő egység', 'hivatalos', '5 %', 'medián', '95 %', 'a sávban'], v.rows.map((r) => [r.name, r.official, r.lo, r.median, r.hi, r.inside ? 'igen' : 'NEM']), md); table(['Az esélyes győzelmi valószínűsége', 'körzetek', 'átlagos valószínűség', 'ténylegesen nyert'], v.bins.map((x) => [`${pc(x.lo, 0)}–${pc(x.hi, 0)} %`, x.n, x.n ? pc(x.mean, 0) + ' %' : '–', x.n ? `${x.won} (${pc(x.won / x.n, 0)} %)` : '–']), md); }
  say(F.NO_BACKTEST_2026);
}
function run(): void {
  const base = +one('alap', '2022'); let s = F.defaultScenario(base), source = 'kézzel megadva', nEff = 0; const u = F.defaultUncertainty();
  if (has('kutatas')) { const r = F.parsePolls(fs.readFileSync(one('kutatas'), 'utf8'), s.parties); for (const e of r.errors) say('HIBA: ', e); for (const w of r.warnings) say('Figyelem: ', w); const a = F.aggregate(r.polls, { halfLife: +one('felezes', '14'), population: one('sokasag') || undefined }); if (!a) { say('Nincs felhasználható kutatás.'); process.exitCode = 1; return; } s = F.withPollShares(s, a.shares, has('aranyosit')); nEff = a.nEff; source = `${a.used} kutatás súlyozott átlaga, viszonyítási nap: ${a.ref}`; }
  for (const a of all('arany').flatMap((x) => x.split(','))) { const [id, v] = a.split('='), p = s.parties.find((x) => x.id === id); if (!p) s = F.addParty(s, id, id, +v / 100); else s = { ...s, parties: s.parties.map((x) => (x.id === id ? { ...x, share: +v / 100 } : x)) }; }
  for (const a of all('kozoslista')) { const [m, t = '1'] = a.split(':'); s = F.jointList(s, m.split('+'), +t); } for (const a of all('kozosjelolt')) { const [m, t = '1'] = a.split(':'); s = F.addAlliance(s, m.split('+'), +t); }
  if (has('reszvetel')) s = { ...s, turnout: +one('reszvetel') }; if (has('level')) s = { ...s, mailScale: +one('level') };
  u.sims = +one('futas', '2000'); u.seed = one('mag', '1'); u.nEff = nEff; if (has('hiba')) u.pollSd = +one('hiba') / 100;
  const P = F.prepare(s), r = F.simulate(P, u), as = F.assumptionsOf(P, u, source);
  if (has('json')) { say(JSON.stringify({ megjegyzes: F.DISCLAIMER, feltevesek: as, eredmeny: { ...r, central: { ...r.central, shares: undefined, partyShares: undefined } } })); return; }
  say('STATISZTIKAI MODELL – NEM ELŐREJELZÉS'); for (const d of F.DISCLAIMER) say(d); say('');
  say(`Kiinduló választás: ${base}. Futások: ${r.sims}, mag: ${r.seed}.\n`);
  table(['Jelölő egység', 'középérték', 'medián', '5 %', '95 %', 'egyéni (5–95 %)', '≥100 mandátum', '≥133 mandátum', 'legnagyobb'], r.entities.map((e, i) => [e.name, r.central.total[i], e.seats.median, e.seats.lo, e.seats.hi, `${e.smc.lo}–${e.smc.hi}`, pc(e.pMajority, 0) + ' %', pc(e.pTwoThirds, 0) + ' %', pc(e.pLargest, 0) + ' %']), false);
  table(['Lista', 'országos arány', '5–95 %', 'bejut', 'listás mandátum (5–95 %)'], r.parties.map((p, i) => [p.name, pc(P.T[i]) + ' %', `${pc(p.share.lo)}–${pc(p.share.hi)} %`, pc(p.pQualified, 0) + ' %', `${p.list.lo}–${p.list.hi}`]), false);
  say(`Nemzetiségi kedvezményes mandátum: ${r.nat.lo}–${r.nat.hi}.\n`);
  const k = +one('korzet', '15'); say(`A ${k} legszorosabb körzet (az esélyes győzelmi valószínűsége szerint):`); table(['Körzet', 'székhely', 'esélyes', 'valószínűség', 'középérték szerinti előny'], r.close.slice(0, k).map((i) => { const c = r.cons[i]; return [c.name, c.seat, r.entities[c.lead].name, pc(c.pLead, 0) + ' %', pc(c.margin) + ' pont']; }), false);
  say('A te feltevéseid:'); for (const x of as.user) say('  – ', x); say('A modell része:'); for (const x of as.model) say('  – ', x); say('Adatból becsült:'); for (const x of as.estimated) say('  – ', x);
}
try {
  if (cmd === 'adat') data(); else if (cmd === 'visszameres') backtest(has('md')); else if (cmd === 'sablon') process.stdout.write(F.POLL_TEMPLATE(F.defaultScenario(+one('alap', '2022')).parties.map((p) => p.id))); else if (cmd === 'futtat') run();
  else say(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 7).map((l) => l.replace(/^ \*\s?/, '')).join('\n'));
} catch (e) { say('HIBA: ', (e as Error).message); process.exitCode = 1; }
