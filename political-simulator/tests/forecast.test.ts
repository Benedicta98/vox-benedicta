/** Az elemző üzemmód tesztjei: hivatalos adat és mandátumszámítás, ingamodell, Monte Carlo, kutatások, visszamérés, elkülönítés a játéktól. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as F from '../src/forecast/index.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
const NOISELESS: F.Uncertainty = { sims: 40, seed: 'x', pollSd: 0, nEff: 0, g: 0, r: 0, l: 0 };

// ---- 1. hivatalos adat ----
test('a betöltött szavazatokból a valódi szabály pontosan a hivatalos mandátumokat adja (2014, 2018, 2022, 2026)', () => {
  assert.deepEqual(F.YEARS, [2014, 2018, 2022, 2026]);
  for (const e of F.ELECTIONS) {
    assert.deepEqual(F.checkElection(e), [], `${e.year}: eltérés a hivatalos eredménytől`);
    const s = F.seatsOfElection(e); assert.equal(sum(Object.values(s.smc)), 106); assert.equal(sum(Object.values(s.list)), 93); assert.equal(sum(Object.values(s.total)), 199);
    assert.equal(sum(Object.values(e.official.total)), 199); assert.equal(e.official.listSeats + e.official.pref.length, 93);
  }
});
test('az adatfájl önmagában is ellenőrizhető: forrás, lekérdezés napja, összegek', () => {
  for (const e of F.ELECTIONS) {
    assert.equal(e.status, 'official'); assert.match(e.retrieved, /^\d{4}-\d{2}-\d{2}$/); assert.ok(e.urls.length >= 2 && e.urls.every((u) => /^https:\/\/(www|static|vtr)\.valasztas\.hu\//.test(u)), `${e.year}: forrás`);
    assert.equal(e.cons.length, 106); assert.equal(new Set(e.cons.map((c) => c.id)).size, 106);
    assert.equal(sum(e.lists.map((l) => l.votes)), e.validList); assert.equal(e.homeValid + e.mailValid, e.validList);
    for (const l of e.lists) { assert.equal(l.home + l.mail, l.votes); if (l.minority) assert.equal(l.mail, 0); }
    for (const c of e.cons) { assert.equal(sum(Object.values(c.smc)), c.valid, `${e.year} ${c.id}: egyéni szavazatok`); assert.ok(c.valid <= c.voted && c.voted <= c.electors, `${e.year} ${c.id}: részvétel`); }
  }
});
test('a körzetenkénti listás szavazatok pártonként kiadják az országos belföldi szavazatot; 2026-ra ez az adat hiányzik, és ezt a fájl jelzi', () => {
  for (const y of [2014, 2018, 2022]) { const e = F.electionOf(y); assert.ok(F.hasConList(e)); for (const l of F.partyLists(e)) assert.equal(sum(e.cons.map((c) => c.list![l.id] ?? 0)), l.home, `${y} ${l.id}`); }
  // 2018: a forrásban 109 jelölt mellett 0 szavazat áll (kiesett jelöltek); az MSZP–Párbeszéd és a DK jelöltje sehol nem indult egymás ellen
  const e18 = F.electionOf(2018); assert.equal(sum(e18.cons.map((c) => Object.values(c.smc).filter((v) => v === 0).length)), 109); assert.ok(e18.notes.some((n) => /109 jelölt mellett 0 szavazat/.test(n))); assert.equal(e18.cons.filter((c) => (c.smc.MSZP ?? 0) > 0 && (c.smc.DK ?? 0) > 0).length, 0);
  const e26 = F.electionOf(2026); assert.equal(F.hasConList(e26), false); assert.ok(e26.notes.some((n) => /listás szavazat.*hiányzik/.test(n))); assert.equal(e26.map, 'oevk-2026'); assert.equal(F.electionOf(2022).map, 'oevk-2014');
  // azonos beosztás: azonos körzetek és székhelyek; a 2026-os beosztásban Budapesten 16, Pest vármegyében 14 körzet van (2022-ben 18 és 12)
  const key = (y: number): string => F.electionOf(y).cons.map((c) => `${c.id}|${c.seat}`).join(';'), per = (y: number, r: string): number => F.electionOf(y).cons.filter((c) => F.regionOf(c.id) === r).length;
  assert.equal(key(2014), key(2018)); assert.equal(key(2018), key(2022)); assert.notEqual(key(2022), key(2026)); assert.deepEqual([per(2022, 'BU'), per(2026, 'BU'), per(2022, 'PE'), per(2026, 'PE')], [18, 16, 12, 14]);
});

// ---- 2. elkülönítés a játéktól ----
const importsOf = (file: string): string[] => [...fs.readFileSync(file, 'utf8').matchAll(/(?:^|\n)\s*(?:import|export)\b[^'"\n]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1] ?? m[2]);
const FORBIDDEN = /\/src\/(game|events|society|actors|local|tv|politics|gov|save|app|ui|people|characters|world)\//;
test('a src/forecast semmit nem importál a játékból, a világállapotból vagy a felületből (átvitt importokkal együtt)', () => {
  const dir = path.join(ROOT, 'src/forecast'), start = fs.readdirSync(dir, { recursive: true }).map((f) => path.join(dir, String(f))).filter((f) => f.endsWith('.ts')), seen = new Set<string>(), todo = [...start];
  assert.ok(start.length >= 8);
  while (todo.length) { const f = todo.pop()!; if (seen.has(f)) continue; seen.add(f); for (const i of importsOf(f)) { assert.ok(i.startsWith('.'), `${f}: külső csomag (${i})`); const t = path.resolve(path.dirname(f), i); assert.ok(!FORBIDDEN.test(t.replaceAll('\\', '/')), `${path.relative(ROOT, f)} → ${path.relative(ROOT, t)}`); if (t.endsWith('.ts')) todo.push(t); else assert.match(path.relative(ROOT, t).replaceAll('\\', '/'), /^data\/hu\/ogy-\d{4}\.json$/); } }
  const allowed = [...seen].map((f) => path.relative(ROOT, f).replaceAll('\\', '/')).filter((f) => !f.startsWith('src/forecast/')).sort();
  assert.deepEqual(allowed, ['src/core/dmath.ts', 'src/core/rng.ts', 'src/institutions/electoral.ts']);
  for (const f of start) { const s = fs.readFileSync(f, 'utf8'); assert.ok(!/Math\.random|Date\.now|new Date\(\)|\bWorld\b|rngOf/.test(s), `${path.relative(ROOT, f)}: tiltott hivatkozás`); }
});
test('az elemző képernyő nem olvas játékállapotot, és nem importál játékmodult', () => {
  const f = path.join(ROOT, 'src/ui/s-forecast.ts'), s = fs.readFileSync(f, 'utf8');
  for (const i of importsOf(f)) assert.ok(/^\.\/(vdom|kit|charts)\.ts$|^\.\.\/forecast\/index\.ts$|^\.\.\/app\/app\.ts$/.test(i), `s-forecast.ts → ${i}`);
  assert.match(s, /import type \{ App \}/); assert.ok(!/\ba\.w\b|\.nation\b|\bWorld\b|a\.do\(/.test(s), 'világállapot olvasása');
});

// ---- 3. ingamodell és mandátumszámítás ----
test('változatlan országos aránnyal az inga a kiinduló körzeti mintát adja vissza, és a mandátumok összege mindig 199', () => {
  for (const y of F.YEARS) {
    const s = F.defaultScenario(y), P = F.prepare(s), c = F.central(P), e = F.electionOf(y);
    assert.equal(P.pattern, y === 2026 ? 'smc' : 'list'); assert.equal(sum(c.smc), 106); assert.equal(sum(c.total) + c.nat, 199, `${y}`);
    e.cons.forEach((k, ci) => s.parties.forEach((p, pi) => { const want = P.pattern === 'list' ? k.list![p.id] / sum(Object.values(k.list!)) : (k.smc[p.id] ?? 0) / k.valid; assert.ok(Math.abs(c.partyShares[ci * P.K + pi] - want) < 1e-12, `${y} ${k.id} ${p.id}`); }));
  }
  // a 2026-os minta az egyéni szavazat: az eredmény megismétlése a hivatalos mandátumokat adja
  const P = F.prepare(F.defaultScenario(2026)), c = F.central(P), o = F.electionOf(2026).official; P.ent.forEach((e, i) => { assert.equal(c.total[i], o.total[e.id] ?? 0, e.id); assert.equal(c.smc[i], o.smc[e.id] ?? 0, e.id); });
});
test('egyenletes és arányos inga: a képlet szerint számol, az automatikus választás a dokumentált szabályt követi', () => {
  const base = F.defaultScenario(2022), up = F.shiftShare(base, 'FIDESZ', -5), e = F.electionOf(2022), k = e.cons[10], b = k.list!.FIDESZ / sum(Object.values(k.list!)), B = F.homeShare(e, ['FIDESZ']);
  // csak a Fidesz–KDNP aránya csökken 5 ponttal (a különbözet az „egyéb” része), hogy a körzeti összeg ne lépje túl a 100 százalékot
  const only = (swing: F.Swing): F.Scenario => ({ ...base, parties: base.parties.map((p, i) => (i === 0 ? { ...p, share: p.share - 0.05, swing } : p)) }), uni = F.central(F.prepare(only('uniform'))), pro = F.central(F.prepare(only('proportional')));
  assert.ok(Math.abs(uni.partyShares[10 * 5] - (b - 0.05)) < 1e-9); assert.ok(Math.abs(pro.partyShares[10 * 5] - (b * (B - 0.05)) / B) < 1e-9);
  const P = F.prepare(base); assert.deepEqual(P.kind, ['uniform', 'uniform', 'proportional', 'proportional', 'proportional']); // 10 százalék alatt arányos
  const split = F.prepare(F.actualScenario(F.BACKTESTS[0])); assert.equal(split.kind[split.ids.indexOf('MSZP')], 'proportional'); assert.equal(split.kind[split.ids.indexOf('MOMENTUM')], 'flat'); assert.equal(split.kind[split.ids.indexOf('FIDESZ')], 'uniform');
  // az arányok összege 100 százalék marad
  assert.ok(Math.abs(sum(up.parties.map((p) => p.share)) + (1 - sum(base.parties.map((p) => p.share))) * (1.05 - base.parties[0].share) / (1 - base.parties[0].share) - 1) < 1e-9);
});
test('közös jelölt és közös lista: átszavazás, küszöb, hibás bemenet', () => {
  const s = F.defaultScenario(2018), P1 = F.prepare(F.addAlliance(s, ['MSZP', 'DK'], 1)), P2 = F.prepare(F.addAlliance(s, ['MSZP', 'DK'], 0.5)), c0 = F.central(F.prepare(s)), c1 = F.central(P1), c2 = F.central(P2);
  assert.equal(P1.ent.length, s.parties.length - 1); const e = P1.ent.findIndex((x) => x.id === 'MSZP+DK'), K = s.parties.length, m = s.parties.findIndex((p) => p.id === 'MSZP'), d = s.parties.findIndex((p) => p.id === 'DK');
  for (const ci of [0, 40, 105]) { const both = c0.shares[ci * K + m] + c0.shares[ci * K + d]; assert.ok(Math.abs(c1.shares[ci * P1.ent.length + e] - both) < 1e-12); assert.ok(Math.abs(c2.shares[ci * P1.ent.length + e] - both / 2) < 1e-12); }
  // közös lista: három párt → 15 százalékos küszöb
  const j = F.jointList(s, ['LMP', 'DK', 'MOMENTUM'], 0.8), p = j.parties.find((x) => x.id === 'LMP+DK+MOMENTUM')!; assert.equal(p.parties, 3); assert.ok(Math.abs(p.share - 0.8 * sum(s.parties.filter((x) => ['LMP', 'DK', 'MOMENTUM'].includes(x.id)).map((x) => x.share))) < 1e-12); assert.deepEqual(p.from, ['LMP', 'DK', 'MOMENTUM']);
  const cj = F.central(F.prepare(j)), i = j.parties.indexOf(p); assert.ok(p.share < 0.15); assert.equal(cj.qualified[i], false); assert.equal(cj.list[i], 0);
  assert.throws(() => F.prepare({ ...s, parties: s.parties.map((x) => ({ ...x, share: 0.4 })) }), /meghaladja a 100 százalékot/);
  assert.throws(() => F.prepare({ ...s, parties: [{ ...s.parties[0], from: ['NINCS'] }] }), /nincs „NINCS” azonosítójú lista/);
  assert.throws(() => F.jointList(s, ['LMP'], 1), /legalább két párt/); assert.throws(() => F.shiftShare(s, 'X', 1), /Nincs „X”/);
});

// ---- 4. Monte Carlo ----
test('a Monte Carlo adott magra megismételhető, más magra más eredményt ad', () => {
  const P = F.prepare(F.defaultScenario(2022)), u = { ...F.defaultUncertainty(), sims: 300 }, a = F.simulate(P, u), b = F.simulate(P, u), c = F.simulate(P, { ...u, seed: 'masik' });
  assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b))); assert.notDeepEqual(a.entities.map((e) => e.seats.hist), c.entities.map((e) => e.seats.hist));
  assert.equal(a.sims, 300); for (const e of a.entities) { assert.equal(sum(e.seats.hist), 300); assert.ok(e.seats.lo <= e.seats.median && e.seats.median <= e.seats.hi); assert.ok(e.pTwoThirds <= e.pMajority && e.pMajority <= 1); }
  assert.ok(Math.abs(sum(a.entities.map((e) => e.pLargest)) - 1) < 1e-9); for (const k of a.cons) assert.ok(Math.abs(sum(k.win) - 1) < 1e-9);
  assert.equal(a.close.length, 106); assert.ok(a.cons[a.close[0]].pLead <= a.cons[a.close[105]].pLead);
});
test('bizonytalanság nélkül minden futás a középértéket adja; nagyobb bizonytalanság szélesebb sávot ad', () => {
  const P = F.prepare(F.defaultScenario(2022)), z = F.simulate(P, NOISELESS); z.entities.forEach((e, i) => { assert.equal(e.seats.lo, z.central.total[i]); assert.equal(e.seats.hi, z.central.total[i]); assert.equal(e.seats.median, z.central.total[i]); });
  for (const k of z.cons) assert.equal(k.pLead, 1);
  const u = { ...F.defaultUncertainty(), sims: 400 }, w = (r: F.McResult): number => r.entities[0].seats.hi - r.entities[0].seats.lo, a = w(F.simulate(P, { ...u, pollSd: 0.01 })), b = w(F.simulate(P, { ...u, pollSd: 0.05 })); assert.ok(b > a, `${a} / ${b}`);
  // a kutatási minta mérete is számít: kis minta szélesebb sáv
  assert.ok(w(F.simulate(P, { ...NOISELESS, sims: 400, nEff: 300 })) > w(F.simulate(P, { ...NOISELESS, sims: 400, nEff: 30000 })));
});

// ---- 5. kutatások (az alábbi számok kitalált tesztadatok, nem valós kutatások) ----
const FIXTURE_POLLS_CSV = `datum;intezet;minta;sokasag;ALFA;BETA;GAMMA
2030-01-10;Tesztintézet A;1000;biztos szavazó pártválasztók;40,0;35,0;10,0
2030-01-24;Tesztintézet B;2000;biztos szavazó pártválasztók;44,0;31,0;12,0
2030.01.17.;Tesztintézet A;500;teljes népesség;30;25;8
`;
const FIXTURE_POLLS_JSON = JSON.stringify([{ datum: '2030-02-01', intezet: 'Tesztintézet C', minta: 1200, sokasag: 'biztos szavazó pártválasztók', partok: { ALFA: 41.5, BETA: 33, GAMMA: null } }]);
test('kutatások beolvasása CSV-ből és JSON-ból (kitalált tesztadat)', () => {
  const r = F.parsePolls(FIXTURE_POLLS_CSV); assert.deepEqual(r.errors, []); assert.equal(r.polls.length, 3); assert.deepEqual(r.columns, ['ALFA', 'BETA', 'GAMMA']);
  assert.deepEqual(r.polls[0], { date: '2030-01-10', pollster: 'Tesztintézet A', n: 1000, population: 'biztos szavazó pártválasztók', shares: { ALFA: 0.4, BETA: 0.35, GAMMA: 0.1 } }); assert.equal(r.polls[2].date, '2030-01-17');
  assert.ok(r.warnings.some((w) => /nem azonos sokaságra/.test(w)));
  const j = F.parsePolls(FIXTURE_POLLS_JSON, [{ id: 'A1', name: 'Alfa' }]); assert.deepEqual(j.errors, []); assert.deepEqual(j.polls[0].shares, { A1: 0.415, BETA: 0.33 }); assert.ok(j.warnings.some((w) => /Ismeretlen pártoszlop: BETA/.test(w)));
  assert.equal(F.POLL_TEMPLATE(['X', 'Y']), 'datum;intezet;minta;sokasag;X;Y\n'); assert.equal(F.parsePolls(F.POLL_TEMPLATE(['X'])).polls.length, 0);
});
test('a hibás kutatási sorokra érthető magyar hibaüzenet érkezik, a hibás sor nem kerül be', () => {
  const bad = (csv: string): string => F.parsePolls(csv).errors.join(' | ');
  assert.match(bad(''), /Nincs beolvasható adat/); assert.match(bad('intezet;minta;sokasag;A\nX;100;y;50'), /hiányzik a kötelező oszlop: datum/); assert.match(bad('datum;intezet;minta;sokasag\n'), /nincs egyetlen pártoszlop sem/);
  const H = 'datum;intezet;minta;sokasag;A;B\n';
  assert.match(bad(H + '2030-02-30;X;1000;biztos;50;40'), /2\. sor: a dátum nem ÉÉÉÉ-HH-NN alakú vagy nem létező nap/); assert.match(bad(H + '2030-02-01;;1000;biztos;50;40'), /az intézet neve hiányzik/);
  assert.match(bad(H + '2030-02-01;X;ezer;biztos;50;40'), /a mintanagyság pozitív egész szám legyen/); assert.match(bad(H + '2030-02-01;X;1000;;50;40'), /a sokaság hiányzik/);
  assert.match(bad(H + '2030-02-01;X;1000;biztos;sok;40'), /„A” értéke nem szám/); assert.match(bad(H + '2030-02-01;X;1000;biztos;70;40'), /az arányok összege 110,0 százalék, ez meghaladja a 100-at/);
  assert.match(bad(H + '2030-02-01;X;1000;biztos;0,5;0,4'), /százalékban kell megadni/); assert.match(bad(H + '2030-02-01;X;1000;biztos;50'), /5 mező van, a fejléc szerint 6 kellene/); assert.match(bad(H + '2030-02-01;X;1000;biztos;-3;40'), /0 és 100 százalék között/);
  assert.match(bad('{rossz'), /A JSON-szöveg hibás/); assert.match(bad('{"a":1}'), /kutatások tömbjét várjuk/);
  const mixed = F.parsePolls(H + '2030-02-01;X;1000;biztos;50;40\n2030-02-02;Y;0;biztos;50;40'); assert.equal(mixed.polls.length, 1); assert.equal(mixed.errors.length, 1);
});
test('a kutatások összesítése a dokumentált képlet szerint: súly = √minta · 0,5^(kor / felezési idő)', () => {
  const polls = F.parsePolls(FIXTURE_POLLS_CSV).polls, a = F.aggregate(polls, { halfLife: 14, population: 'biztos szavazó pártválasztók' })!;
  assert.equal(a.ref, '2030-01-24'); assert.equal(a.used, 2); assert.equal(a.pollsters, 2);
  const w1 = Math.sqrt(1000) * 0.5, w2 = Math.sqrt(2000); assert.ok(Math.abs(a.weights[0].w - w1) < 1e-9 && a.weights[0].age === 14); assert.ok(Math.abs(a.shares.ALFA - (0.4 * w1 + 0.44 * w2) / (w1 + w2)) < 1e-12);
  assert.ok(Math.abs(a.nEff - (w1 + w2) ** 2 / (w1 * w1 / 1000 + w2 * w2 / 2000)) < 1e-6); assert.ok(a.nEff > 2000 && a.nEff < 3000);
  assert.equal(F.aggregate(polls, { halfLife: 14 })!.used, 3); assert.equal(F.aggregate(polls, { halfLife: 14, population: 'nincs ilyen' }), null);
  assert.equal(F.aggregate(polls, { halfLife: 14, ref: '2030-01-12' })!.used, 1); // a viszonyítási nap utáni kutatás nem számít
  assert.equal(F.daysBetween('2030-01-10', '2030-01-24'), 14); assert.equal(F.isoDate('2030.1.5.'), '2030-01-05'); assert.equal(F.isoDate('2030-13-01'), null);
  // beírás a forgatókönyvbe: arányosítással az összeg 100 százalék
  const s = F.addParty(F.addParty({ name: 't', base: 2022, parties: [] }, 'ALFA', 'Alfa', 0.5), 'BETA', 'Béta', 0.3), n = F.withPollShares(s, a.shares, true), raw = F.withPollShares(s, a.shares, false);
  assert.ok(Math.abs(n.parties[0].share / n.parties[1].share - a.shares.ALFA / a.shares.BETA) < 1e-12); assert.ok(Math.abs(raw.parties[0].share - a.shares.ALFA) < 1e-12); assert.ok(sum(n.parties.map((p) => p.share)) <= 1 + 1e-12);
  assert.throws(() => F.withPollShares(F.defaultScenario(2022), a.shares, false), /egyetlen pártja sem szerepel/);
});

// ---- 6. visszamérés és kalibráció ----
test('visszamérés: csak azonos beosztású választások, a találatok és a hibák a dokumentált értékek', () => {
  assert.deepEqual(F.BACKTESTS.map((b) => [b.base, b.target]), [[2014, 2018], [2014, 2018], [2018, 2022]]);
  for (const b of F.BACKTESTS) assert.equal(F.electionOf(b.base).map, F.electionOf(b.target).map); assert.ok(!F.BACKTESTS.some((b) => b.target === 2026)); assert.match(F.NO_BACKTEST_2026, /hiányzik/);
  const { results, cal } = F.backtests(), by = Object.fromEntries(results.map((r) => [r.spec.id, r]));
  assert.deepEqual(results.map((r) => [r.spec.id, r.hits, r.cons]), [['2018a', 91, 106], ['2018b', 91, 106], ['2022', 97, 106]]);
  for (const r of results) { assert.equal(r.hits + r.misses.length, 106); assert.equal(sum(r.rows.map((x) => x.total)) + r.nat, 199); assert.equal(sum(r.rows.map((x) => x.oTotal)) + r.oNat + r.outside, 199); assert.equal(r.prep.pattern, 'list'); }
  // a visszamérés bemenete a tényleges országos arány
  const p22 = by['2022'].prep, e22 = F.electionOf(2022); assert.ok(Math.abs(p22.T[0] - F.homeShare(e22, ['FIDESZ'])) < 1e-12); assert.equal(p22.H, F.homeParty(e22));
  const fid = by['2022'].rows[0]; assert.deepEqual([fid.total, fid.oTotal, fid.smc, fid.oSmc], [140, 135, 94, 87]);
  // a szétvált listára az arányos, a nagy közös listára az egyenletes inga a pontosabb (ezért ez az automatikus választás)
  const sw = (id: string, p: string): F.SwingRow => by[id].swing.find((x) => x.id === p)!; assert.ok(sw('2018a', 'DK').proportional! < sw('2018a', 'DK').uniform! / 2); assert.ok(sw('2022', 'EGYSEG').uniform! < sw('2022', 'EGYSEG').proportional!);
  assert.deepEqual(cal.tests.map((t) => t.id), ['2018b', '2022']); assert.equal(cal.n, 206);
  for (const k of ['g', 'r', 'l'] as const) assert.ok(cal[k] > 0.02 && cal[k] < 0.08, `${k} = ${cal[k]}`);
  const u = F.defaultUncertainty(); assert.deepEqual([u.g, u.r, u.l], [cal.g, cal.r, cal.l]); assert.equal(u.pollSd, F.DEFAULT_POLL_SD);
});
test('a sáv ellenőrzése a visszaméréseken: 2022-ben a hivatalos eredmény a sávban van, 2018-ban nem (ezt a leírás közli)', () => {
  const { results, cal } = F.backtests(), cov = (id: string): F.Coverage => F.coverage(results.find((r) => r.spec.id === id)!, cal, ['2018b', '2022'], 600);
  const c22 = cov('2022'); assert.ok(c22.rows.every((r) => r.inside)); assert.equal(sum(c22.bins.map((b) => b.n)), 106); assert.ok(c22.brier < 0.1);
  const c18 = cov('2018b'); assert.equal(c18.rows[0].inside, false);
});

// ---- 7. forgatókönyvek és tájékoztatás ----
test('forgatókönyvek összehasonlítása: az alap és minden változat saját Monte Carlo-eredményt kap', () => {
  const base = F.defaultScenario(2022), u = { ...F.defaultUncertainty(), sims: 200 };
  const r = F.compare(base, [{ name: 'A: +3 pont', shift: { EGYSEG: 3 } }, { name: 'B: közös lista', joint: { members: ['MKKP', 'MEMO'], transfer: 0.9 } }, { name: 'C: részvétel', turnout: 1.1, mailScale: 0.5 }], u);
  assert.deepEqual(r.map((x) => x.name), [base.name, 'A: +3 pont', 'B: közös lista', 'C: részvétel']); assert.ok(r.every((x) => x.result.sims === 200));
  assert.ok(Math.abs(r[1].scenario.parties[1].share - base.parties[1].share - 0.03) < 1e-12); assert.ok(Math.abs(sum(r[1].scenario.parties.map((p) => p.share)) + r[1].prep.T.at(-1)! - 1) < 1e-9);
  assert.ok(r[1].result.entities[1].seats.mean > r[0].result.entities[1].seats.mean); assert.equal(r[2].scenario.parties.length, base.parties.length - 1); assert.equal(r[3].scenario.turnout, 1.1);
  assert.ok(r[3].prep.mail[0] < r[0].prep.mail[0]);
});
test('minden eredményhez tartozik tájékoztatás és a feltevések felsorolása; a színek a játék pártszínei', () => {
  assert.ok(F.DISCLAIMER.length >= 2); assert.match(F.DISCLAIMER[0], /nem előrejelzés/); assert.match(F.DISCLAIMER[1], /5–95\. percentilis/);
  const s = F.addAlliance(F.defaultScenario(2026), ['DK', 'MH'], 0.7), P = F.prepare(s), a = F.assumptionsOf(P, F.defaultUncertainty(), 'kézzel megadva');
  assert.ok(a.user.some((x) => /Országos arányok \(kézzel megadva\)/.test(x))); assert.ok(a.user.some((x) => /nem mért adat/i.test(x))); assert.ok(a.user.some((x) => /Közös egyéni jelöltek/.test(x)));
  assert.ok(a.model.some((x) => /egyéni jelöltjeinek szavazatai/.test(x))); assert.ok(a.estimated.some((x) => /visszamérésekből becsült/.test(x)));
  const hu = fs.readFileSync(path.join(ROOT, 'src/institutions/modules/hungary.ts'), 'utf8');
  for (const [id, game] of [['FIDESZ', 'FIDESZ'], ['JOBBIK', 'JOBBIK'], ['LMP', 'LMP'], ['MH', 'MH'], ['MKKP', 'MKKP'], ['MOMENTUM', 'MOM'], ['MSZP', 'MSZP'], ['DK', 'DK'], ['TISZA', 'TISZA']]) assert.ok(new RegExp(`id: '${game}',[^}]*color: '${F.COLOR[id]}'`).test(hu), `${id} színe eltér a játékétól`);
  assert.equal(F.colorOf('MSZP+DK'), F.COLOR.MSZP); assert.match(F.colorOf('ISMERETLEN'), /^#[0-9a-f]{6}$/); assert.equal(F.labelOf('MSZP', 'x', 2018), 'MSZP–Párbeszéd');
});
