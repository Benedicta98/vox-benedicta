/** Önkormányzati választási szabályok: a hivatalos 2014-es, 2019-es és 2024-es eredmények újraszámolása és az adatok következetessége. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { LOCAL, ROWS, COUNTIES, GROUPS, DOCS, CHANGES, blocOf, capitalConfirmed, changesOf, confirmed, docAt, docOf, holderAt, isMixed, ring, center, indexOf, samePerson } from '../src/local/data.ts';
import { councilShape, countySeats, compSeats, countyListSeats, capitalCompSeats, capitalListSeats, capitalRule, localElectionDay, threshold, highestAverages, topN } from '../src/local/rules.ts';
import { iso, parseDay } from '../src/core/calendar.ts'; import { inYear } from '../src/i18n/hungarian.ts';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { rngOf } from '../src/game/context.ts';
import { baseDoc, capitalIsConfirmed, capitalIsDocumented, docTurnout, initLocal, mayorIsConfirmed, mayorIsDocumented, mayorName, mayorSource, runLocal, summarize } from '../src/local/sim.ts';
import type { World } from '../src/world/types.ts';

const until = (w: World, isoDay: string): void => { const d = parseDay(isoDay); while (w.day < d) tick(w); };
const sum = (l: [string, number][] | undefined): number => (l ?? []).reduce((a, x) => a + x[1], 0);
/** A települési állapot belső következetessége egy szimulált választás után. */
function checkState(w: World): void {
  const st = w.local!, D = baseDoc(w) ?? docOf(), ids = new Set([...w.nation.parties.map((p) => p.id), 'FUGG', 'CIV', 'ELL', 'MSZP', 'MOM', 'MEMO', 'MMN', 'MKKP', 'PM', 'DK', 'MH', 'JOBBIK', 'LMP', '2RK', 'TISZA', 'FIDESZ', 'EGYUTT', 'MLP']);
  ROWS.forEach((r, i) => {
    // a testület mérete és a kerületek száma a kiinduló hivatalos választásé; ahol az a mai besorolástól eltér, a 2024-es
    const dr = D.rows[i], shape = dr && (dr.s[1] > 0) === isMixed(r) ? dr.s : r.s;
    assert.ok(st.mayor[i], `${r.n}: nincs polgármester`); assert.ok(ids.has(st.mayor[i]), st.mayor[i]); assert.ok(st.share[i] > 150 && st.share[i] <= 1000, `${r.n}: ${st.share[i]}`); assert.ok(mayorName(st, i).length > 4);
    if (isMixed(r)) { assert.equal(st.wards[i].length, shape[1], r.n); assert.equal(sum(st.council[i]), shape[0], r.n); assert.ok(st.wards[i].every((b) => b)); } else if (st.council[i]) assert.equal(sum(st.council[i]), shape[0], r.n);
  });
  for (const c of COUNTIES) assert.equal(sum(st.counties[c.m]), c.m === '01' ? 32 : D.counties[c.m].s, c.n); assert.ok(st.capital && st.capital.name && st.capital.share > 200);
}

test('helyi adatok: 3177 település, a mandátumszámok és a testületek összege egyezik a hivatalos létszámmal', () => {
  assert.equal(ROWS.length, 3177); assert.equal(ROWS.filter((r) => r.k === 1).length, 23); assert.equal(ROWS.filter((r) => r.k === 2).length, 25); assert.equal(COUNTIES.length, 20); assert.equal(ROWS.filter(isMixed).length, 166);
  let mayors = 0, short = 0;
  for (const r of ROWS) {
    assert.equal(r.s[0], r.s[1] + r.s[2] || r.s[0]); assert.ok(r.v > 0 && r.p !== undefined && r.p > 0 && r.a !== undefined, r.n);
    const seats = r.b.reduce((a, x) => a + x[1], 0); assert.ok(seats <= r.s[0], `${r.n}: ${seats} > ${r.s[0]}`); if (seats < r.s[0]) short++;
    if (r.pm) { mayors++; assert.ok(r.pm[2] > 0 && r.pm[2] <= r.pm[3] && r.pm[3] <= r.pm[4] && r.pm[4] <= r.v, `${r.n}: polgármesteri szavazatok`); assert.ok(GROUPS[r.pm[1]]); if (r.pm[7] !== undefined) assert.ok(r.pm[7] <= r.pm[2]); assert.ok(!/[A-ZÁÉÍÓÖŐÚÜŰ]{3}/.test(r.pm[0].replace(/^Dr\. /, '')), `név: ${r.pm[0]}`); }
    if (isMixed(r)) { assert.equal(r.w!.length, r.s[1], r.n); assert.equal(r.x!.reduce((a, x) => a + x[2], 0), r.s[2], `${r.n}: kompenzációs mandátumok`); for (const w of r.w!) if (w) { assert.ok(w.c[0][1] >= (w.c[1]?.[1] ?? 0)); assert.ok(w.c.reduce((a, x) => a + x[1], 0) <= w.v); } }
    if (r.l) assert.ok(r.l.reduce((a, x) => a + x[1], 0) <= r.lv!, r.n);
    assert.ok(ring(indexOf(r.m, r.t)).length >= 6); const [lon, lat] = center(indexOf(r.m, r.t)); assert.ok(lon > 16 && lon < 23 && lat > 45.7 && lat < 48.6, r.n);
  }
  // egyéni kerületek: mindegyiknek van eredménye, a győztes a legtöbb szavazatot kapott jelölt, és a kerületi győztesek a kompenzációs helyekkel együtt kiadják a testületet
  let wards = 0, noWinner = 0;
  for (const r of ROWS.filter(isMixed)) { const seat = new Map<number, number>(); let full = true; for (const w of r.w!) { wards++; assert.ok(w, `${r.n}: hiányzó kerületi eredmény`); if (w!.w === null) { noWinner++; full = false; continue; } assert.equal(w!.w, w!.c[0][0], r.n); seat.set(w!.w, (seat.get(w!.w) ?? 0) + 1); } for (const x of r.x!) if (x[2]) seat.set(x[0], (seat.get(x[0]) ?? 0) + x[2]); if (full) assert.deepEqual([...seat.entries()].sort((a, b) => a[0] - b[0]), r.b.slice().sort((a, b) => a[0] - b[0]), `${r.n}: a testület összetétele`); }
  assert.equal(wards, 1586); assert.ok(noWinner <= 3, `győztes nélküli kerület: ${noWinner}`);
  assert.equal(mayors, 3159); assert.ok(short < 60, `betöltetlen testületi hely ${short} településen`);
  // köztudott, a hivatalos eredménnyel egyező ellenőrző pontok
  assert.equal(LOCAL.bp.c[0][0], 'Karácsony Gergely'); assert.equal(LOCAL.bp.c[0][2], 371538); assert.equal(LOCAL.bp.c[1][2], 371245);
  const deb = ROWS.find((r) => r.n === 'Debrecen')!, sze = ROWS.find((r) => r.n === 'Szeged')!; assert.equal(blocOf(deb.pm![1]), 'FIDESZ'); assert.equal(sze.pm![0], 'Dr. Botka László');
});
test('kompenzációs listák: mind a 166 vegyes rendszerű településen a hivatalos kiosztás jön ki a töredékszavazatokból', () => {
  let ties = 0, n = 0;
  for (const r of ROWS.filter(isMixed)) { const x = r.x!, res = compSeats(x.map((l) => ({ votes: l[1], orgs: l[3] })), r.s[2]); n++; if (res.tie) { ties++; continue; } assert.deepEqual(res.seats, x.map((l) => l[2]), `${r.n}: ${JSON.stringify(x)}`); }
  assert.equal(n, 166); assert.ok(ties <= 3, `holtverseny: ${ties}`);
});
test('vármegyei közgyűlések és a fővárosi lista: a hivatalos mandátumok d\'Hondt-módszerrel, küszöbbel', () => {
  for (const c of COUNTIES) { const l = c.l.map((x) => ({ votes: x[1], orgs: x[3] })), res = c.m === '01' ? capitalListSeats(l) : countyListSeats(l, c.s); assert.ok(!res.tie, c.n); assert.deepEqual(res.seats, c.l.map((x) => x[2]), c.n); assert.equal(res.seats.reduce((a, x) => a + x, 0), c.s); }
  assert.equal(COUNTIES.find((c) => c.m === '01')!.s, 32); assert.equal(COUNTIES.find((c) => c.m === '14')!.s, 46);
});
test('testületi létszám a lakosságszámból: a törvény lépcsői; a KSH-népességgel a küszöbök közelében térhet el', () => {
  assert.deepEqual(councilShape(100), { size: 2, wards: 0, comp: 0 }); assert.deepEqual(councilShape(101), { size: 4, wards: 0, comp: 0 }); assert.deepEqual(councilShape(1000), { size: 4, wards: 0, comp: 0 }); assert.deepEqual(councilShape(5001), { size: 8, wards: 0, comp: 0 }); assert.deepEqual(councilShape(10001), { size: 11, wards: 8, comp: 3 });
  assert.deepEqual(councilShape(25001), { size: 14, wards: 10, comp: 4 }); assert.deepEqual(councilShape(75001), { size: 20, wards: 14, comp: 6 }); assert.deepEqual(councilShape(135000), { size: 24, wards: 17, comp: 7 }); assert.deepEqual(councilShape(200000), { size: 34, wards: 24, comp: 10 });
  const STEPS = [100, 1000, 5000, 10000, 25000, 50000, 75000, 100000, 110000, 120000, 125000, 130000, 140000, 150000, 160000, 170000, 175000, 180000, 190000, 200000]; let off = 0;
  for (const r of ROWS) { const s = councilShape(r.p!); if (s.size === r.s[0] && s.wards === r.s[1]) continue; off++; assert.ok(STEPS.some((t) => Math.abs(r.p! - t) / t < 0.22 || Math.abs(r.p! - t) <= 45), `${r.n}: ${r.p} lakos, hivatalos ${r.s}, számított ${JSON.stringify(s)}`); }
  assert.ok(off / ROWS.length < 0.05, `eltérés: ${off}`);
  const pop: Record<string, number> = {}; for (const r of ROWS) pop[r.m] = (pop[r.m] ?? 0) + r.p!;
  let exact = 0; for (const c of COUNTIES) if (c.m !== '01') { const k = countySeats(pop[c.m]); assert.ok(Math.abs(k - c.s) <= 1, `${c.n}: ${k} / ${c.s}`); if (k === c.s) exact++; } assert.ok(exact >= 11);
  assert.equal(countySeats(365000), 18); assert.equal(countySeats(640000), 28); assert.equal(countySeats(1340000), 46); assert.equal(countySeats(180000), 15);
});
test('szabályok időben: a főváros 2014–2019 között polgármesterekből, 2024-től listáról; a választás napja', () => {
  assert.equal(capitalRule(parseDay('2019-10-13')), 'mayors'); assert.equal(capitalRule(parseDay('2014-10-12')), 'mayors'); assert.equal(capitalRule(parseDay('2024-06-09')), 'list'); assert.equal(capitalRule(parseDay('2029-06-10')), 'list'); assert.equal(capitalRule(parseDay('2010-10-03')), 'list');
  assert.equal(iso(localElectionDay(2014)!), '2014-10-12'); assert.equal(iso(localElectionDay(2019)!), '2019-10-13'); assert.equal(iso(localElectionDay(2024)!), '2024-06-09'); assert.equal(iso(localElectionDay(2029)!), '2029-06-10'); assert.equal(localElectionDay(2026), null);
  assert.equal(threshold(1), 0.05); assert.equal(threshold(2), 0.1); assert.equal(threshold(4), 0.15);
  assert.deepEqual(highestAverages([100, 80, 30, 20], 8, (k) => k + 1).seats, [4, 3, 1, 0]); assert.deepEqual(highestAverages([340000, 280000, 160000, 60000, 15000], 7, (k) => k + 1).seats, [3, 3, 1, 0, 0]);
  assert.deepEqual(topN([5, 9, 9, 1], 2), [1, 2]); assert.deepEqual(compSeats([{ votes: 96 }, { votes: 4 }], 3).seats, [3, 0]); assert.deepEqual(compSeats([{ votes: 90, orgs: 2 }, { votes: 9, orgs: 2 }, { votes: 1 }], 3).passed, [true, false, false]);
});

test('települési állapot: a 2024 utáni kezdőnapon a hivatalos eredmény, a 2029-es választás szimuláció és megismételhető', () => {
  const mk = (seed: string): World => newGame({ seed, mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }), w = mk('helyi'), st = w.local!;
  assert.equal(st.kind, 'doc'); assert.equal(iso(st.day), '2024-06-09'); const s0 = summarize(st);
  // a 2024-es hivatalos eredmény a kezdőnapig ismert változásokkal: az időközi választások miatt néhány szék gazdát cserélt vagy betöltetlen
  const moved = ROWS.map((_, i) => i).filter((i) => holderAt(2024, i, w.start)), vacant = moved.filter((i) => !st.mayor[i]);
  assert.ok(moved.length > 60 && moved.length < 140, `változás: ${moved.length}`); assert.ok(vacant.length > 5 && vacant.length < 40, `betöltetlen: ${vacant.length}`);
  assert.ok(Math.abs(s0.mayors.FUGG - 2463) < 30); assert.ok(Math.abs(s0.mayors.FIDESZ - 572) < 25, `Fidesz–KDNP: ${s0.mayors.FIDESZ}`); assert.equal(s0.capital.name, 'Karácsony Gergely'); assert.equal(sum(st.counties['14']), 46); assert.equal(sum(st.capital!.seats), 32);
  assert.equal(Object.values(s0.mayors).reduce((a, x) => a + x, 0), ROWS.filter((_, i) => st.mayor[i]).length); assert.ok(Math.abs(s0.turnout - 0.58) < 0.03);
  ROWS.forEach((r, i) => { if (!holderAt(2024, i, w.start)) { assert.equal(mayorName(st, i), r.pm ? r.pm[0] : ''); assert.equal(mayorSource(st, i), r.pm ? 'doc' : ''); } });
  const deb = ROWS.findIndex((r) => r.n === 'Debrecen'); assert.equal(mayorName(st, deb), ROWS[deb].pm![0]); assert.ok(mayorIsDocumented(st, deb)); assert.ok(mayorIsConfirmed(st, deb)); assert.ok(capitalIsConfirmed(st));
  until(w, '2029-06-09'); assert.equal(w.local!.kind, 'doc'); assert.equal(w.nation.elections.filter((e) => e.kind === 'local' && e.simulated).length, 0);
  until(w, '2029-06-11'); assert.equal(w.local!.kind, 'sim'); assert.equal(iso(w.local!.day), '2029-06-10'); checkState(w);
  const e = w.nation.elections.filter((x) => x.kind === 'local').at(-1)!; assert.ok(e.local && e.simulated); assert.deepEqual(e.local, w.local!.log.at(-1)); assert.ok(e.local!.flips > 40 && e.local!.flips < 900, `csere: ${e.local!.flips}`);
  // a hivatalban maradt valós polgármesterek neve megmarad; az újak kitalált szereplők, és a kezdés éve frissül
  let kept = 0, fresh = 0; ROWS.forEach((r, i) => { if (mayorIsDocumented(w.local!, i)) { kept++; if (mayorSource(w.local!, i) === 'doc') { assert.equal(mayorName(w.local!, i), r.pm![0]); assert.ok([2014, 2019, 2024].includes(w.local!.since[i])); } else assert.ok(holderAt(2024, i, w.start)?.e); } else { fresh++; assert.equal(w.local!.since[i], 2029); } }); assert.ok(kept > 1500 && fresh > 300, `maradt ${kept}, új ${fresh}`);
  assert.ok(/Önkormányzati választás|Döntöttek a települések/.test(w.nation.news.filter((x) => x.topic === 'election').at(-1)!.title));
  // azonos mag: azonos eredmény; mentés és visszatöltés után is; más mag: más eredmény
  const w2 = mk('helyi'); until(w2, '2029-06-11'); assert.equal(JSON.stringify(w2.local), JSON.stringify(w.local));
  const w3 = JSON.parse(JSON.stringify(mk('helyi'))) as World; until(w3, '2029-06-11'); assert.equal(JSON.stringify(w3.local), JSON.stringify(w.local));
  const w4 = mk('masik'); until(w4, '2029-06-11'); assert.notEqual(JSON.stringify(w4.local!.mayor), JSON.stringify(w.local!.mayor));
});
test('települési választás: az országos erőviszonyokra érzékeny; a 2018-as kezdés a 2014-es hivatalos állapotból indul, későbbi valós adat nélkül', () => {
  const run = (f: number): World => { const w = newGame({ seed: 'erő', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }), n = w.nation, ids = n.parties.filter((p) => p.active).map((p) => p.id), rest = ids.filter((p) => p !== 'FIDESZ' && p !== 'TISZA'); w.day = parseDay('2029-06-10');
    const lc = n.cons.map((c) => Object.fromEntries(ids.map((p) => [p, Math.round(c.electors * 0.5 * (p === 'FIDESZ' ? f : p === 'TISZA' ? 0.9 - f : 0.1 / rest.length))]))); runLocal(w, rngOf(w, 'local'), lc, 0.5); checkState(w); return w; };
  const hi = summarize(run(0.6).local!), lo = summarize(run(0.25).local!);
  assert.ok((hi.towns.FIDESZ ?? 0) > (lo.towns.FIDESZ ?? 0) + 40, `${hi.towns.FIDESZ} / ${lo.towns.FIDESZ}`); assert.ok((lo.towns.TISZA ?? 0) > (hi.towns.TISZA ?? 0) + 40); assert.ok((hi.county.FIDESZ ?? 0) > (lo.county.FIDESZ ?? 0) + 80); assert.ok(hi.mayors.FUGG > 2000 && lo.mayors.FUGG > 2000);
  const w = newGame({ seed: 'régi', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }), st = w.local!, D14 = docOf(2014), bp = ROWS.findIndex((r) => r.n === 'Szeged');
  assert.equal(st.kind, 'doc'); assert.equal(st.src, 2014); assert.equal(iso(st.day), '2014-10-12'); assert.equal(baseDoc(w)!.year, 2014);
  assert.equal(st.capital!.name, 'Tarlós István'); assert.equal(st.capital!.bloc, 'FIDESZ'); assert.equal(st.capital!.since, 2014); assert.ok(capitalIsDocumented(st)); assert.equal(sum(st.capital!.seats), 32); assert.equal(st.capital!.seats.find((x) => x[0] === 'FIDESZ')![1], 19);
  assert.equal(mayorName(st, bp), 'Dr. Botka László István'); assert.equal(st.mayor[bp], 'ELL'); assert.equal(sum(st.council[bp]), 28); assert.equal(st.wards[bp].length, 20);
  // a kezdőnap utáni valós eredmény sehol nem jelenik meg: a dokumentált név a 2014-es győztesé, kivéve ahol a kezdőnapig ismert változás történt
  ROWS.forEach((_, i) => { const pm = D14.rows[i]?.pm; if (holderAt(2014, i, w.start)) return; assert.equal(mayorName(st, i), pm ? pm[0] : ''); assert.equal(st.since[i], pm ? 2014 : 0); });
  for (const c of CHANGES.changes) if (c.y === 2014) assert.ok(c.from >= '2014-10-12' && c.from < '2019-10-13', JSON.stringify(c));
  for (const c of COUNTIES) if (c.m !== '01') assert.equal(sum(st.counties[c.m]), D14.counties[c.m].s, c.n);
  const s0 = summarize(st); assert.equal(Object.values(s0.mayors).reduce((a, x) => a + x, 0), ROWS.filter((_, i) => st.mayor[i]).length); assert.ok(3162 - ROWS.filter((_, i) => st.mayor[i]).length < 15); assert.ok(Math.abs(s0.turnout - 0.4436) < 0.002); assert.ok(Math.abs(docTurnout(2019) - 0.4862) < 0.002);
  until(w, '2019-10-12'); assert.equal(w.local!.kind, 'doc'); assert.equal(w.nation.elections.filter((e) => e.kind === 'local' && e.simulated).length, 0);
  until(w, '2019-10-14'); assert.equal(w.local!.kind, 'sim'); assert.equal(w.local!.src, 2014); checkState(w); assert.equal(sum(w.local!.capital!.seats), 32);
  // a hivatalban maradt polgármesterek neve a 2014-es hivatalos név; az újak kitalált szereplők 2019-es kezdéssel
  let kept = 0, fresh = 0; ROWS.forEach((_, i) => { if (mayorIsDocumented(w.local!, i)) { kept++; if (mayorSource(w.local!, i) === 'doc') { assert.equal(mayorName(w.local!, i), D14.rows[i]!.pm![0]); assert.equal(w.local!.since[i], 2014); } } else { fresh++; assert.equal(w.local!.since[i], 2019); assert.ok(w.local!.names[i]); } }); assert.ok(kept > 1500 && fresh > 300, `maradt ${kept}, új ${fresh}`);
  // a 2022-es kezdés a 2019-es állapotból indul; az első megválasztás éve a korábbi hivatalos eredményekből következik
  const v = newGame({ seed: 'közép', mode: 'observer', country: 'HUN', scenario: 'hu-2022-05' }), sv = v.local!, deb = ROWS.findIndex((r) => r.n === 'Debrecen'), hmv = ROWS.findIndex((r) => r.n === 'Hódmezővásárhely');
  assert.equal(sv.src, 2019); assert.equal(iso(sv.day), '2019-10-13'); assert.equal(sv.capital!.name, 'Karácsony Gergely'); assert.equal(sv.capital!.since, 2019); assert.equal(sum(sv.capital!.seats), 32);
  assert.equal(sv.since[deb], 2014); assert.equal(sv.since[hmv], 2019); assert.equal(sv.since[bp], 2014); assert.equal(sum(sv.counties['14']), docOf(2019).counties['14'].s);
  const cur = newGame({ seed: 'x', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }); assert.equal(cur.local!.src, 2024); assert.equal(cur.local!.since[deb], 2014); assert.equal(cur.local!.capital!.since, 2019);
  // ismert változások a kezdőnapig: Hódmezővásárhelyen a 2014-es győztes 2017-ben elhunyt, 2018 márciusától új polgármester (Wikidata);
  // Salgótarjánban 2016-tól új polgármester; a VIII. kerületben a tisztség a 2018-as kezdőnapon betöltetlen; Győrben 2020-tól új polgármester
  const sal = ROWS.findIndex((r) => r.n === 'Salgótarján'), gyor = ROWS.findIndex((r) => r.n === 'Győr'), viii = ROWS.findIndex((r) => r.n === 'Budapest 08. kerület');
  const f = newGame({ seed: 'friss', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }).local!;
  assert.equal(mayorName(f, hmv), 'Márki-Zay Péter'); assert.equal(f.mayor[hmv], 'NA'); assert.equal(f.since[hmv], 2018); assert.equal(mayorSource(f, hmv), 'wd'); assert.ok(mayorIsConfirmed(f, hmv)); assert.notEqual(D14.rows[hmv]!.pm![0], 'Márki-Zay Péter');
  assert.equal(mayorName(f, sal), 'Fekete Zsolt'); assert.equal(f.since[sal], 2016); assert.equal(f.mayor[viii], ''); assert.equal(mayorName(f, viii), ''); assert.ok(!mayorIsDocumented(f, viii));
  assert.equal(mayorName(sv, gyor), 'Dézsi Csaba András'); assert.equal(sv.since[gyor], 2020); assert.equal(mayorName(f, gyor), D14.rows[gyor]!.pm![0]); assert.ok(mayorIsConfirmed(f, gyor)); assert.ok(capitalIsConfirmed(f) && capitalIsConfirmed(sv));
  // a 2024-es állapotban az időközi választás hivatalos eredménye szerepel (NVI): Tab polgármestere 2025 decemberétől
  const tab = ROWS.findIndex((r) => r.n === 'Tab'); assert.equal(mayorName(cur.local!, tab), 'Csizmadia Nándor'); assert.equal(mayorSource(cur.local!, tab), 'by'); assert.equal(cur.local!.mayor[tab], 'FUGG'); assert.equal(cur.local!.share[tab], 541);
  // a jelölő nélküli utód a szimulált választáson független jelöltként indul: a szimuláció után nincs „nincs betöltve” tömb
  assert.ok(!w.local!.mayor.includes('NA')); assert.ok(w.local!.mayor.every((b) => b));
  // megerősítés nélkül a dokumentált polgármester nem számít igazoltnak; a megerősítések és a változások nem fedik egymást
  for (const D of DOCS) { let ok = 0, both = 0; ROWS.forEach((_, i) => { if (confirmed(D.year, i)) { ok++; if (changesOf(D.year, i).some((c) => c.src === 'wikidata')) both++; } }); assert.ok(ok > 200 && ok < 600, `${D.year}: ${ok}`); assert.equal(both, 0); assert.ok(capitalConfirmed(D.year)); }
  assert.equal(inYear(2016), '2016-ban'); assert.equal(inYear(2017), '2017-ben'); assert.equal(inYear(2020), '2020-ban'); assert.equal(inYear(2024), '2024-ben'); assert.equal(inYear(2030), '2030-ban'); assert.equal(inYear(2040), '2040-ben');
  // régi mentés (a forrásév nélkül) a 2024-es állapotként viselkedik
  const old = newGame({ seed: 'x', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }); delete old.local; initLocal(old); assert.equal(old.local!.kind, 'doc'); delete old.local!.src; assert.equal(baseDoc(old)!.year, 2024); assert.ok(mayorIsDocumented(old.local!, deb));
});
test('2014 és 2019: a hivatalos eredmény ellenőrző pontjai és belső következetessége', () => {
  assert.deepEqual(DOCS.map((d) => d.year), [2014, 2019, 2024]); assert.deepEqual(DOCS.map((d) => d.election), ['2014-10-12', '2019-10-13', '2024-06-09']);
  assert.equal(docAt(parseDay('2014-10-11')), null); assert.equal(docAt(parseDay('2018-05-18'))!.year, 2014); assert.equal(docAt(parseDay('2019-10-13'))!.year, 2019); assert.equal(docAt(parseDay('2022-05-24'))!.year, 2019); assert.equal(docAt(parseDay('2027-01-01'))!.year, 2024);
  const A = docOf(2014), B = docOf(2019), name = (D: typeof A, n: string) => D.rows[ROWS.findIndex((r) => r.n === n)]!;
  // köztudott, a hivatalos eredménnyel egyező pontok
  assert.equal(A.bp.c[0][0], 'Tarlós István'); assert.equal(A.bp.c[0][2], 290675); assert.equal(A.bloc(A.bp.c[0][1]), 'FIDESZ'); assert.equal(B.bp.c[0][0], 'Karácsony Gergely'); assert.equal(B.bp.c[0][2], 353593); assert.equal(B.bp.c[1][0], 'Tarlós István'); assert.equal(B.bp.c[1][2], 306608);
  assert.equal(name(A, 'Szeged').pm![2], 37047); assert.deepEqual(name(A, 'Szeged').s, [28, 20, 8]); assert.equal(A.bloc(name(A, 'Debrecen').pm![1]), 'FIDESZ'); assert.equal(B.bloc(name(B, 'Hódmezővásárhely').pm![1]), 'MMN');
  assert.deepEqual(A.capital!.comp.map((x) => [x[1], x[2]]), [[66131, 3], [52781, 2], [40590, 1], [38624, 1], [38380, 1], [32059, 1]]); assert.equal(A.counties['01'].s, 33); assert.equal(B.counties['01'].s, 33);
  assert.deepEqual(A.missing, ['Tanakajd']); assert.deepEqual(B.missing, []);
  for (const D of [A, B]) {
    assert.equal(D.rows.length, ROWS.length); assert.deepEqual(D.groups[0].slice(0, 2), ['Független', 'FUGG']); let mayors = 0, mixed = 0, short = 0;
    D.rows.forEach((r, i) => {
      if (!r) return; const n = ROWS[i].n; assert.ok(r.v > 0, n); assert.equal(r.s[0], r.s[1] + r.s[2] || r.s[0], n);
      if (r.pm) { mayors++; assert.ok(r.pm[2] > 0 && r.pm[2] <= r.pm[3] && r.pm[3] <= r.pm[4] && r.pm[4] <= r.v, `${n}: polgármesteri szavazatok`); assert.ok(D.groups[r.pm[1]], n); if (r.pm[7] !== undefined) assert.ok(r.pm[7] <= r.pm[2], n); }
      if (r.b) { const k = r.b.reduce((a, x) => a + x[1], 0); assert.ok(k <= r.s[0], `${n}: ${k} > ${r.s[0]}`); if (k < r.s[0]) short++; for (const [g] of r.b) assert.ok(D.groups[g], n); }
      if (r.s[1] > 0) { mixed++; assert.equal(r.w!.length, r.s[1], n); for (const w of r.w!) if (w) { assert.ok(w.c[0][1] >= (w.c[1]?.[1] ?? 0), n); if (w.w !== null) assert.equal(w.c.find((x) => x[0] === w.w)?.[1], w.c[0][1], `${n}: a győztes a legtöbb szavazatot kapta (szavazategyenlőségnél a forrás szerinti mandátumszerző)`); } assert.equal((r.x ?? []).reduce((a, x) => a + x[2], 0), r.s[2], `${n}: kompenzációs mandátumok`); }
      if (r.f) assert.ok(r.f[0] <= r.f[1], n);
    });
    assert.equal(mixed, 169); assert.ok(mayors > 3155 && mayors <= 3177, `${D.year}: ${mayors}`); assert.ok(short <= 8, `${D.year}: betöltetlen hely ${short} településen`);
    const P = D.capital!; assert.equal(P.mayors.reduce((a, x) => a + x[1], 0), 23); assert.equal(P.comp.reduce((a, x) => a + x[2], 0), 9); assert.equal(D.counties['01'].l.reduce((a, x) => a + x[2], 0), 33);
    assert.ok(D.bp.c[0][2] > D.bp.c[1][2] && D.bp.valid <= D.bp.cast && D.bp.cast <= D.bp.v);
  }
  // a 2014-es fővárosi közgyűlés: 20 Fidesz–KDNP (a főpolgármesterrel), 5 MSZP – a hivatalos összetétel
  const cap = (D: typeof A): Record<string, number> => { const o: Record<string, number> = {}; for (const [g, , k] of D.counties['01'].l) o[D.bloc(g)] = (o[D.bloc(g)] ?? 0) + k; return o; };
  assert.deepEqual(cap(A), { FIDESZ: 20, MSZP: 5, DK: 2, EGYUTT: 2, JOBBIK: 1, LMP: 1, ELL: 1, CIV: 1 }); assert.equal(cap(B).FIDESZ, 13); assert.equal(cap(B).ELL, 18); assert.equal(cap(B).FUGG, 2);
  assert.ok(samePerson('Dr. Botka László István', 'Dr. Botka László')); assert.ok(samePerson('Tarlós István', 'TARLÓS István')); assert.ok(!samePerson('Kovács János', 'Kovács József')); assert.ok(!samePerson('Nagy', 'Nagy Gábor'));
});
test('2014 és 2019: a vármegyei közgyűlések és a 2014-es kompenzációs listák hivatalos kiosztása újraszámolva', () => {
  for (const D of [docOf(2014), docOf(2019)]) { let seats = 0;
    for (const c of COUNTIES) if (c.m !== '01') { const d = D.counties[c.m], res = countyListSeats(d.l.map((x) => ({ votes: x[1], orgs: x[3] })), d.s); assert.ok(!res.tie, `${D.year} ${c.n}`); assert.deepEqual(res.seats, d.l.map((x) => x[2]), `${D.year} ${c.n}`); assert.equal(d.l.reduce((a, x) => a + x[1], 0), d.valid, `${D.year} ${c.n}: a listák szavazatai`); seats += d.s; }
    assert.equal(seats, D.year === 2014 ? 385 : 381); }
  // 2014: a töredékszavazatokból a hivatalos kompenzációs kiosztás jön ki a településeken és a fővárosban
  const A = docOf(2014); let n = 0, ties = 0;
  A.rows.forEach((r, i) => { if (!r || r.s[1] === 0) return; const x = r.x!, res = compSeats(x.map((l) => ({ votes: l[1], orgs: l[3] })), r.s[2]); n++; if (res.tie) { ties++; return; } assert.deepEqual(res.seats, x.map((l) => l[2]), `${ROWS[i].n}: ${JSON.stringify(x)}`); });
  assert.equal(n, 169); assert.ok(ties <= 3, `holtverseny: ${ties}`);
  // a fővárosi kompenzációs lista d'Hondt-módszerrel adja a hivatalos 3–2–1–1–1–1 kiosztást; a települési 1–3–5 osztósorral más jönne ki
  const P = A.capital!, lists = P.comp.map((x) => ({ votes: x[1], orgs: A.groups[x[0]][2] })); assert.deepEqual(capitalCompSeats(lists).seats, P.comp.map((x) => x[2])); assert.deepEqual(capitalCompSeats(lists).seats, [3, 2, 1, 1, 1, 1]); assert.notDeepEqual(compSeats(lists, 9).seats, [3, 2, 1, 1, 1, 1]);
});
test('több évtized: hat egymást követő helyi választás következetes marad', () => {
  const w = newGame({ seed: 'hosszú helyi', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }); until(w, '2055-01-01');
  const loc = w.nation.elections.filter((e) => e.kind === 'local' && e.simulated); assert.deepEqual(loc.map((e) => iso(e.day)), ['2029-06-10', '2034-06-11', '2039-06-12', '2044-06-12', '2049-06-13', '2054-06-14']); checkState(w);
  assert.equal(w.local!.log.length, 6); assert.ok(JSON.stringify(w.local).length < 430000, `a helyi állapot mérete ${JSON.stringify(w.local).length}`); let doc = 0; ROWS.forEach((_, i) => { if (mayorIsDocumented(w.local!, i)) doc++; }); assert.ok(doc < 400, `30 év után is hivatalban lévő 2024-es polgármester: ${doc}`); // a helyi állapot korlátos (városonként 14 naplóbejegyzés, 40 évnyi előzmény); 28 év után a mérete 400 kB körül ingadozik
  for (const s of w.local!.log) { assert.equal(Object.values(s.mayors).reduce((a, x) => a + x, 0), 3177); assert.ok(s.turnout > 0.3 && s.turnout < 0.8); }
});
test('több évtized a 2018-as kezdésből: a 2014-es állapotból négy szimulált helyi választás, 2024-től listás fővárosi közgyűléssel', () => {
  const w = newGame({ seed: 'hosszú múlt', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }); until(w, '2035-01-01');
  const loc = w.nation.elections.filter((e) => e.kind === 'local' && e.simulated); assert.deepEqual(loc.map((e) => iso(e.day)), ['2019-10-13', '2024-06-09', '2029-06-10', '2034-06-11']); checkState(w);
  assert.equal(w.local!.src, 2014); assert.equal(w.local!.log.length, 4); assert.ok(JSON.stringify(w.local).length < 400000);
  // a dokumentált nevek mind a 2014-es állapotból (vagy az ismert változásokból) származnak; a későbbi valós győztesek neve nem jelenhet meg, hacsak nem azonos
  const D14 = docOf(2014); let doc = 0; ROWS.forEach((_, i) => { if (!mayorIsDocumented(w.local!, i)) return; doc++; if (mayorSource(w.local!, i) === 'doc') assert.equal(mayorName(w.local!, i), D14.rows[i]!.pm![0]); });
  assert.ok(doc > 100 && doc < 1500, `16 év után is hivatalban lévő dokumentált polgármester: ${doc}`);
  for (const s of w.local!.log) { assert.equal(Object.values(s.mayors).reduce((a, x) => a + x, 0), 3177); assert.ok(s.turnout > 0.3 && s.turnout < 0.8); }
});
