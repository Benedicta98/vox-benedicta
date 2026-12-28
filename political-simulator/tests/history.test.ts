/** Történelmi kezdőpontok (1990–2014): a hivatalos mandátumszámok visszaadása, a dokumentált tisztségek időhatárai, a korhűség és a futtathatóság. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts';
import { HIST_SCENARIOS, REGIONAL_SEATS, histScenario } from '../src/institutions/modules/hu-history.ts';
import { SCENARIOS } from '../src/institutions/modules/hungary.ts';
import { hungarian89 } from '../src/institutions/electoral.ts';
import { on, realNames, recordsUntil, HIST_PEOPLE, type Rec } from '../src/people/db.ts'; import { personIn } from '../src/people/seed.ts';
import { iso, parseDay, ymd } from '../src/core/calendar.ts';
import type { World } from '../src/world/types.ts';

const OLD = HIST_SCENARIOS.filter((s) => s.hist.rules.kind === 'hu89'), sum = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0);
const game = (id: string, seed = 'történelem'): World => newGame({ seed, mode: 'observer', country: 'HUN', scenario: id });
const run = (w: World, days: number): World => { for (let i = 0; i < days; i++) tick(w); return w; };
/** a tisztség fajtája a szereplő játékbeli szerepe szerint */
const kindOf = (role: string): string[] | null => (role === 'miniszterelnök' ? ['pm'] : /miniszter$/.test(role) ? ['min', 'dpm'] : role === 'köztársasági elnök' ? ['pres'] : role === 'az Országgyűlés elnöke' ? ['spk'] : role === 'pártelnök' ? ['lead'] : role === 'országgyűlési képviselő' ? ['mp'] : role === 'jegybankelnök' ? ['cb'] : role === 'legfőbb ügyész' ? ['pg'] : role === 'az alkotmánybíróság elnöke' ? ['cc'] : role === 'számvevőszéki elnök' ? ['sao'] : /^az? \S+ elnöke$/.test(role) ? ['lead'] : null);
const holds = (sc: string, q: string, kinds: string[], d: string): boolean => ((personIn(sc, q)?.o ?? []) as Rec[]).some((r) => kinds.includes(r[0]) && on(r, d));

test('történelmi adatfájlok: hét év, mindegyik forrással, lekérdezési nappal és hiánylistával', () => {
  assert.deepEqual(HIST_SCENARIOS.map((s) => s.id), ['hu-1990-05', 'hu-1994-07', 'hu-1998-07', 'hu-2002-05', 'hu-2006-06', 'hu-2010-05', 'hu-2014-06']);
  for (const s of HIST_SCENARIOS) {
    const f = s.hist; assert.match(f.retrieved, /^\d{4}-\d\d-\d\d$/); assert.match(f.status, /hiányos/);
    assert.ok(f.sources.length >= 4 && f.sources.every((x) => x.title && /^https:\/\//.test(x.url)), `források: ${s.id}`);
    assert.match(f.election.official.url, /^https:\/\/static\.valasztas\.hu\//); assert.match(f.macro.url, /^https:\/\//);
    assert.ok(s.missing.length >= 5 && s.real.length >= 4 && /hiányos/.test(s.complete) && /hiányos/i.test(s.note), `készültségi jelölés: ${s.id}`);
    assert.equal(s.mode, 'alt'); assert.ok(s.lastElection < s.start && s.govSince <= s.start && s.start < s.electionDay);
    assert.equal(sum(Object.fromEntries(s.parties.map((p) => [p.id, p.seats]))), f.rules.seats, `mandátumok összege: ${s.id}`);
    assert.ok(Math.abs(s.parties.reduce((a, p) => a + p.list, 0) - 100) < 0.2, `listás arányok összege: ${s.id}`);
  }
});
test('az 1989. évi XXXIV. törvény listás kiosztása: a területi és az országos mandátumok mind a hat választáson egyeznek a hivatalos összesítővel', () => {
  for (const s of OLD) {
    const f = s.hist, c = f.election.computed!, off = f.election.official;
    const h = hungarian89({ counties: f.counties.map((x) => ({ id: x.id, seats: x.seats!, votes: x.votes })), smcFragments: c.smcFragments, threshold: f.rules.threshold, joint2: f.rules.joint2, joint3: f.rules.joint3, members: Object.fromEntries(f.election.lists.map((l) => [l.key, l.members])), nationalSeats: f.rules.national });
    for (const r of off.rows) { assert.equal(h.regional[r.key] ?? 0, r.regional, `${f.year} területi lista: ${r.key}`); assert.equal(h.national[r.key] ?? 0, r.national, `${f.year} országos lista: ${r.key}`); }
    assert.equal(sum(h.regional), off.total[1]); assert.equal(sum(h.national), off.total[2]); assert.equal(h.nationalSeats, 58 + h.moved);
    assert.equal(sum(c.smc) + sum(h.regional) + sum(h.national), 386, `${f.year}: 386 mandátum`);
    assert.equal(f.oevk!.length, 176); assert.equal(sum(REGIONAL_SEATS), 152); assert.equal(f.counties.length, 20);
    assert.ok(f.oevk!.every((o) => o.win && o.lon && o.lat && o.seat), `${f.year}: minden körzetnek van győztese, székhelye és helye`);
    // az egyéni ág: 1998 és 2010 között teljes egyezés; 1990-ben és 1994-ben csak a dokumentált, egyéni összesítőt érintő eltérés
    if (f.year >= 1998) assert.deepEqual(c.diff, [], `${f.year}: eltérés a hivatalos összesítőtől`); else assert.ok(c.diff.length > 0 && c.diff.length <= 2 && c.diff.every((d) => d.startsWith('egyéni:')), `${f.year}: ${c.diff.join('; ')}`);
  }
});
test('az 1989-es szabály: a küszöb alatti és a gyűjtősorok nem kapnak mandátumot, a be nem töltött területi hely az országos listára kerül', () => {
  const h = hungarian89({ counties: [{ id: 'a', seats: 4, votes: { X: 500, Y: 300, Z: 150, E: 50 } }, { id: 'b', seats: 6, votes: { X: 200, Y: 600, Z: 30, E: 170 } }], smcFragments: { X: 400, Y: 100, Z: 900, E: 999 }, threshold: 0.05, nationalSeats: 5, barred: ['E'] });
  assert.deepEqual(h.qualified, ['X', 'Y', 'Z']); assert.ok(!('E' in h.regional) && !('E' in h.national) && !('E' in h.fragments));
  assert.equal(sum(h.regional) + h.moved, 10); assert.equal(sum(h.national), 5 + h.moved);
  const low = hungarian89({ counties: [{ id: 'a', seats: 4, votes: { X: 960, Z: 40 } }], smcFragments: { Z: 5000 }, threshold: 0.05, nationalSeats: 3 });
  assert.deepEqual(low.qualified, ['X']); assert.equal(low.national.Z ?? 0, 0);
  const joint = hungarian89({ counties: [{ id: 'a', seats: 4, votes: { X: 910, J: 90 } }], smcFragments: {}, threshold: 0.05, members: { J: 2 }, nationalSeats: 3 });
  assert.ok(!joint.qualified.includes('J'), 'kétpárti közös lista 10% alatt nem jut be');
});
test('kezdőnapi világ: korabeli pártok, mandátumok, kormány és tagságok; későbbi párt, személy vagy tagság nem szerepel', () => {
  const eu: Record<string, number> = { 'hu-1990-05': 12, 'hu-1994-07': 12, 'hu-1998-07': 15, 'hu-2002-05': 15, 'hu-2006-06': 25, 'hu-2010-05': 27, 'hu-2014-06': 28 };
  for (const s of HIST_SCENARIOS) {
    const w = game(s.id), n = w.nation, c = w.countries.HUN, f = s.hist, y = +s.start.slice(0, 4), old = f.rules.kind === 'hu89';
    assert.equal(iso(w.day), s.start); assert.equal(w.scenario, s.id); assert.equal(c.inst.lower.seats, f.rules.seats); assert.equal(n.electoral.kind, f.rules.kind); assert.equal(n.cons.length, old ? 176 : 106); assert.equal(n.mps.length, f.rules.seats);
    for (const p of s.parties) assert.equal(n.mps.filter((m) => m.party === p.id).length, p.seats, `${s.id}: ${p.id} mandátumai`);
    assert.deepEqual(n.parties.map((p) => p.id), s.parties.map((p) => p.id)); assert.ok(n.parties.every((p) => p.founded <= y), `${s.id}: később alapított párt`);
    for (const later of HIST_SCENARIOS) for (const p of later.hist.scenario.parties) if (!p.foundedUnknown && p.founded > y) assert.ok(!n.parties.some((q) => q.id === p.id), `${s.id}: ${p.id} csak ${p.founded}-ban alakult`);
    for (const id of ['DK', 'MOM', 'MH', 'TISZA', 'MKKP', 'PM']) assert.ok(!n.parties.some((p) => p.id === id), `${s.id}: ${id}`);
    // kormány és államfő a forrás szerint
    const g = n.government!; assert.equal(n.actors[g.pm].q, f.government.pm.q); assert.deepEqual([...g.parties].sort(), [...s.gov].sort()); assert.equal(n.actors[n.president.actor].q, f.government.president.q);
    assert.ok(g.ministers.filter((m) => n.actors[m.actor].q).length >= 9, `${s.id}: dokumentált miniszterek`);
    // tagságok: Magyarország és a világ a kezdőnap szerint
    const has = (o: string): boolean => c.orgs.includes(o);
    assert.equal(has('NATO'), s.start >= '1999-03-12'); assert.equal(has('EU'), s.start >= '2004-05-01'); assert.equal(has('OECD'), s.start >= '1996-05-07'); assert.equal(has('WTO'), s.start >= '1995-01-01'); assert.ok(has('UN'));
    assert.equal(Object.values(w.countries).filter((x) => x.orgs.includes('EU')).length, eu[s.id], `${s.id}: EU-tagok száma`);
    if (s.start < '1999-01-01') assert.equal(Object.values(w.countries).filter((x) => x.orgs.includes('EMU')).length, 0, `${s.id}: euróövezet 1999 előtt`);
    for (const [id, x] of Object.entries(w.countries)) if (id !== 'HUN') assert.ok(x.orgs.every((o) => ['EU', 'NATO', 'EMU'].includes(o)), `${s.id}: ${id} nem igazolt tagsága: ${x.orgs.join(', ')}`);
    assert.equal(Object.values(w.countries).filter((x) => x.orgs.includes('NATO')).length, s.start < '1999-03-12' ? 16 : s.start < '2004-03-29' ? 19 : s.start < '2009-04-01' ? 26 : 28, `${s.id}: NATO-tagok száma`);
    // helyi réteg: nincs betöltve, és ez látszik
    assert.equal(w.local?.kind, 'none'); assert.ok(n.facts.some((x) => /hiányos történelmi kezdőpont/.test(x.title)) && n.facts.every((x) => x.day <= w.day && x.url));
    assert.ok(n.elections.length === 1 && !n.elections[0].simulated && sum(n.elections[0].seats) === f.rules.seats);
  }
});
test('valós személy csak a dokumentált tisztségében és annak idején szerepel; a kitaláltak nem viselik valós személy nevét', () => {
  const real = realNames(); assert.ok(real.size > 1500 && HIST_PEOPLE.length > 1300);
  for (const s of HIST_SCENARIOS) {
    const w = game(s.id), n = w.nation, d = s.start;
    for (const a of Object.values(n.actors)) {
      if (!a.q) { assert.ok(!real.has(a.name), `${s.id}: kitalált szereplő valós névvel: ${a.name}`); continue; }
      const p = personIn(s.id, a.q); assert.ok(p, `${s.id}: ismeretlen személy ${a.q}`); assert.equal(a.name, p!.n);
      if (p!.b) assert.ok(+d.slice(0, 4) - +p!.b.slice(0, 4) >= 18, `${s.id}: ${p!.n} a kezdőnapon kiskorú`); if (p!.d) assert.ok(p!.d >= d, `${s.id}: ${p!.n} a kezdőnap előtt elhunyt`);
      const k = kindOf(a.role); assert.ok(k, `${s.id}: nem dokumentálható szerep valós személynél: ${a.role} (${a.name})`);
      assert.ok(holds(s.id, a.q, k!, d), `${s.id}: ${a.name} – ${a.role} a kezdőnapon nincs a forrásban`);
    }
    const g = n.government!; assert.ok(holds(s.id, n.actors[g.pm].q!, ['pm'], d)); assert.ok(holds(s.id, n.actors[n.president.actor].q!, ['pres'], d));
    for (const m of g.ministers) { const q = n.actors[m.actor].q; if (q) assert.ok(holds(s.id, q, ['min', 'dpm', 'pm'], d), `${s.id}: ${n.actors[m.actor].name} miniszteri megbízatása`); else assert.equal(n.actors[m.actor].party, null, `${s.id}: a forrás nélküli tárca élén párton kívüli kitalált szereplő áll`); }
    for (const P of n.parties) { const q = n.actors[P.leader]?.q; if (q) assert.ok(holds(s.id, q, ['lead'], d), `${s.id}: ${P.id} elnöke`); }
    for (const m of n.mps) if (m.q) assert.ok(holds(s.id, m.q, ['mp'], d), `${s.id}: ${m.name} képviselői megbízatása`);
    assert.ok(n.mps.filter((m) => m.q).length >= 0.97 * n.mps.length, `${s.id}: dokumentált képviselők aránya`);
  }
  const p = personIn('hu-1990-05', HIST_SCENARIOS[0].hist.government.pm.q)!; assert.ok(recordsUntil(p, '1990-05-24').length > 0 && recordsUntil(p, '1990-05-24').every((r) => r[1] <= '1990-05-24'));
});
test('mind a hét kezdőpont lefut négy évet: választás a kor szabályai szerint, épeszű mutatók', () => {
  const LIM: Record<string, [number, number]> = { growth: [-25, 25], infl: [-8, 250], unemp: [0, 45], debt: [-20, 400], deficit: [-20, 60] };
  for (const s of HIST_SCENARIOS) {
    const w = game(s.id), n = w.nation, c = w.countries.HUN, e = c.eco as unknown as Record<string, number>;
    for (let i = 0; i < 1500; i++) { tick(w); if (i % 30 === 0) for (const [k, [a, b]] of Object.entries(LIM)) { const v = e[k] * 100; assert.ok(Number.isFinite(v) && v >= a && v <= b, `${s.id} ${iso(w.day)}: ${k} = ${v}`); } }
    const el = n.elections.filter((x) => x.kind === 'parliament' && x.simulated); assert.ok(el.length >= 1, `${s.id}: nem volt választás`);
    for (const x of el) {
      const reformed = iso(x.day) >= '2012-01-01', total = reformed ? 199 : 386, smc = reformed ? 106 : 176;
      assert.equal(sum(x.seats), total, `${s.id} ${iso(x.day)}: mandátumok`); assert.equal(sum(x.smc ?? {}), smc, `${s.id} ${iso(x.day)}: egyéni mandátumok`); assert.equal(Object.keys(x.winners ?? {}).length, smc);
      assert.ok(!x.seats.EGYEB || reformed || x.seats.EGYEB === 0, `${s.id}: a gyűjtősor nem kap listás mandátumot`);
    }
    assert.equal(n.mps.length, c.inst.lower.seats); assert.ok(n.government, `${s.id}: nincs kormány`);
    assert.ok(Number.isFinite(n.satisfaction) && n.satisfaction > 5 && n.satisfaction < 95);
    // az uniós csatlakozás előtt nincs európai parlamenti választás
    if (!c.orgs.includes('EU')) assert.equal(n.elections.filter((x) => x.kind === 'ep').length, 0, `${s.id}: EP-választás tagság nélkül`);
  }
});
test('dokumentált jogszabályváltozás: a 2010-es kezdőpontból a 2014-es választás már a 2011. évi CCIII. törvény szerint zajlik', () => {
  const w = game('hu-2010-05'), n = w.nation, c = w.countries.HUN; assert.equal(n.electoral.kind, 'hu89'); assert.equal(n.cons.length, 176);
  run(w, parseDay('2014-04-20') - w.day);
  const x = n.elections.filter((q) => q.kind === 'parliament' && q.simulated).at(-1)!; assert.ok(ymd(x.day).y === 2014);
  assert.equal(n.electoral.kind, 'hu'); assert.equal(c.inst.lower.seats, 199); assert.equal(n.cons.length, 106); assert.equal(sum(x.seats), 199); assert.equal(n.mps.length, 199);
  assert.ok(n.cons.every((q) => Object.keys(q.base).length > 0 && q.electors > 0)); assert.ok(n.news.some((q) => /Új választási szabályok/.test(q.title)));
  run(w, 400); assert.ok(w.local && w.local.kind !== 'none', 'az első szimulált önkormányzati választás 2014 őszén');
});
test('ugyanaz a mag ugyanazt a világot adja, a mentés visszatöltve ugyanúgy folytatódik; a meglévő négy kezdőpont érintetlen', () => {
  const a = run(game('hu-1998-07', 'mag'), 200), b = run(game('hu-1998-07', 'mag'), 200); assert.equal(JSON.stringify(a), JSON.stringify(b));
  const saved = JSON.parse(JSON.stringify(a)) as World; assert.equal(JSON.stringify(run(saved, 120)), JSON.stringify(run(a, 120)));
  assert.deepEqual(SCENARIOS.map((s) => s.id), ['hu-2026-12', 'hu-2026-01', 'hu-2022-05', 'hu-2018-05']);
  assert.ok(!SCENARIOS.some((s) => histScenario(s.id)));
  const m = newGame({ seed: 'mag', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }); assert.equal(m.nation.electoral.kind, 'hu'); assert.equal(m.nation.cons.length, 106); assert.ok(m.countries.HUN.orgs.includes('EU') && m.countries.HUN.orgs.includes('NATO'));
  const none = newGame({ seed: 'mag', mode: 'observer', country: 'HUN', scenario: 'nincs-ilyen' }); assert.equal(none.scenario, SCENARIOS[0].id);
});
test('játszható: meglévő párt élén és saját párttal is elindul egy történelmi kezdőpont', () => {
  const lead = newGame({ seed: 'játék', mode: 'alt', country: 'HUN', scenario: 'hu-1990-05', character: { name: 'Próba Anna', sex: 1, age: 44, focus: 'orator', issue: 'health', look: 400 }, party: { id: 'SZDSZ' } });
  run(lead, 400); assert.ok(lead.player && lead.nation.parties.some((p) => p.id === 'SZDSZ'));
  const own = newGame({ seed: 'játék', mode: 'alt', country: 'HUN', scenario: 'hu-2002-05', character: { name: 'Próba Béla', sex: 0, age: 50, focus: 'expert', issue: 'jobs', look: 500 }, party: { name: 'Próba Párt', short: 'Próba', color: '#3f78c9', issue: 'jobs', pledges: [], urban: 0 } });
  run(own, 400); assert.ok(own.player && own.nation.parties.some((p) => p.short === 'Próba'));
});
