/** Valós személyek adatbázisa: az adatok következetessége, a kezdőnapok feltöltése és a szimuláció védőkorlátai. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts';
import { HU, WORLD, person, holders, seatOf, chairs, leadersAt, describeRec, ageOn, type Rec } from '../src/people/db.ts';
import { simParams } from '../src/people/model.ts';
import { SCENARIOS } from '../src/institutions/modules/hungary.ts'; import { TRAITS } from '../src/actors/create.ts';
import { iso } from '../src/core/calendar.ts'; import { FIRST_WAVE } from '../src/institutions/status.ts';
import type { World } from '../src/world/types.ts';

const DATE = /^\d{4}-\d\d-\d\d$/, KINDS = ['mp', 'lead', 'min', 'dpm', 'pm', 'pres', 'spk', 'lmayor', 'cb', 'pg', 'cc', 'sc', 'sao', 'oth'];
const START: Record<string, string> = Object.fromEntries(SCENARIOS.map((s) => [s.id, s.start]));
const game = (scenario: string, seed = 'személyek'): World => newGame({ seed, mode: 'observer', country: 'HUN', scenario });

test('személyi adatbázis: egyedi azonosítók, érvényes dátumok, ismert tisztségfajták, forrás minden kézi sornál', () => {
  const ids = new Set<string>(); assert.ok(HU.people.length > 450 && WORLD.people.length > 600);
  for (const p of [...HU.people, ...WORLD.people]) { assert.ok(p.q && p.n && !/^Q\d+$/.test(p.n), `név: ${p.q}`); if (p.b) assert.match(p.b, DATE); if (p.d) assert.match(p.d, DATE); }
  for (const p of HU.people) {
    assert.ok(!ids.has(p.q), `kétszer szerepel: ${p.q}`); ids.add(p.q); assert.ok(p.o.length, `tisztség nélkül: ${p.n}`);
    for (const r of p.o as Rec[]) { assert.ok(KINDS.includes(r[0]), `ismeretlen fajta: ${r[0]}`); assert.match(r[1] as string, DATE); if (r[2]) { assert.match(r[2] as string, DATE); assert.ok((r[1] as string) <= (r[2] as string), `fordított időszak: ${p.n}`); } if (p.b) assert.ok((r[1] as string) > p.b, `születés előtti tisztség: ${p.n}`); const [what, when, src] = describeRec(r); assert.ok(what && when && src, `leírás: ${p.n}`); }
    if (!/^Q\d+$/.test(p.q)) assert.ok(p.o.every((r) => { const m = r.at(-1); return typeof m === 'object' && m !== null && ('src' in m || 'manual' in m); }), `kézi személy forrás nélkül: ${p.n}`);
  }
  for (const [iso3, l] of Object.entries(WORLD.offices)) for (const [k, q, from, to] of l) { assert.ok(k === 'hos' || k === 'hog'); assert.ok(WORLD.people.some((p) => p.q === q), `hiányzó személy: ${iso3} ${q}`); assert.match(from, DATE); if (to) assert.ok(from <= to); }
});
test('személyi adatbázis: a kezdőnapokon egy kormányfő, egy államfő, 197–199 képviselő; a hivatalos körzeti győztesek egyeznek', () => {
  for (const d of Object.values(START)) {
    assert.equal(holders('pm', d).length, 1, `kormányfő ${d}`); assert.equal(holders('pres', d).length, 1, `államfő ${d}`); assert.equal(holders('cb', d).length, 1); assert.equal(holders('pg', d).length, 1); assert.equal(holders('cc', d).length, 1); assert.equal(holders('spk', d).length, 1);
    const mps = HU.people.filter((p) => seatOf(p, d)); assert.ok(mps.length >= 197 && mps.length <= 199, `${d}: ${mps.length} képviselő`);
    const dist = mps.map((p) => seatOf(p, d)![5]).filter(Boolean); assert.equal(new Set(dist).size, dist.length, `egy körzetben két képviselő: ${d}`); assert.ok(dist.length >= 100 && dist.length <= 106, `${d}: ${dist.length} körzet`);
  }
  for (const c of Object.values(HU.checks)) assert.equal(c.districts, 106);
  // köztudott, több forrásból dokumentált tények ellenőrző pontként
  assert.equal(holders('pm', '2018-05-18')[0].p.n, 'Orbán Viktor'); assert.equal(holders('pres', '2018-05-18')[0].p.n, 'Áder János'); assert.equal(holders('pres', '2022-05-24')[0].p.n, 'Novák Katalin'); assert.equal(holders('pres', '2026-01-05')[0].p.n, 'Sulyok Tamás'); assert.equal(holders('cb', '2022-05-24')[0].p.n, 'Matolcsy György'); assert.equal(holders('cc', '2018-05-18')[0].p.n, 'Sulyok Tamás');
  assert.deepEqual(chairs('DK', '2018-05-18').map((c) => c.p.n), ['Gyurcsány Ferenc']); assert.deepEqual(chairs('MOM', '2018-05-18').map((c) => c.p.n), ['Fekete-Győr András']); assert.deepEqual(chairs('TISZA', '2026-01-05').map((c) => c.p.n), ['Magyar Péter']);
  assert.equal(leadersAt('DEU', '2018-05-18').hog?.n, 'Angela Merkel'); assert.equal(leadersAt('USA', '2022-05-24').hog?.n ?? leadersAt('USA', '2022-05-24').hos?.n, 'Joe Biden'); assert.equal(leadersAt('FRA', '2022-05-24').hos?.n, 'Emmanuel Macron'); assert.equal(leadersAt('GBR', '2018-05-18').hog?.n, 'Theresa May');
});
test('szimulációs paraméterek: csak a dokumentált tisztségekből, azonos pálya → azonos érték, korlátok között', () => {
  for (const d of Object.values(START)) for (const p of HU.people) { const m = simParams(p, d); for (const v of Object.values(m.skills)) assert.ok(v >= 0.2 && v <= 0.95, `${p.n}: ${v}`); assert.ok(m.fame >= 0.05 && m.fame <= 0.95, `${p.n}: ismertség ${m.fame}`); assert.deepEqual(simParams({ ...p, q: 'Qx', n: 'Más Név', img: undefined, wiki: undefined }, d), m, 'a paraméter nem függhet a névtől'); }
  const plain = (d: string) => HU.people.filter((p) => p.o.length === 1 && p.o[0][0] === 'mp' && seatOf(p, d) && p.o[0][1] === HU.people.find((x) => x.q === p.q)!.o[0][1]);
  const l = plain('2027-01-01').filter((p) => p.o[0][1] === '2026-05-09' && !p.o[0][5]); assert.ok(l.length > 5); for (const p of l) assert.deepEqual(simParams(p, '2027-01-01'), simParams(l[0], '2027-01-01'));
  assert.equal(ageOn({ q: 'Q0', n: 'x', b: '1967-06-09', o: [] }, '2027-01-01'), 59); assert.equal(ageOn({ q: 'Q0', n: 'x', b: '1967-06-09', o: [] }, '2027-06-09'), 60); assert.equal(ageOn({ q: 'Q0', n: 'x', o: [] }, '2027-06-09'), null);
});
for (const sc of SCENARIOS) test(`kezdőnap valós személyekkel: ${sc.id}`, () => {
  const w = game(sc.id), n = w.nation, d = sc.start, g = n.government!;
  assert.equal(n.mps.length, 199); assert.equal(new Set(n.mps.map((m) => m.seat)).size, 199);
  for (const p of sc.parties) assert.equal(n.mps.filter((m) => m.party === p.id).length, p.seats, `${sc.id} ${p.id}`);
  const real = n.mps.filter((m) => m.q); assert.ok(real.length >= 195, `valós képviselő: ${real.length}`); assert.equal(new Set(real.map((m) => m.q)).size, real.length, 'egy személy két mandátummal');
  for (const m of real) { const p = person(m.q)!; assert.ok(p && seatOf(p, d), `${m.name} nem képviselő ${d}-n`); assert.equal(m.name, p.n); }
  for (const m of n.mps.filter((x) => x.unknown)) { assert.equal(m.name, '(nincs adat)'); assert.ok(!m.q && !m.actor); }
  assert.equal(n.actors[g.pm].q, holders('pm', d)[0].p.q); assert.equal(n.actors[n.president.actor].q, holders('pres', d)[0].p.q);
  assert.equal(g.ministers.length, 13); for (const m of g.ministers) { const a = n.actors[m.actor], p = person(a.q); assert.ok(p, `kitalált miniszter: ${m.post}`); assert.ok(p!.o.some((r) => ['min', 'dpm', 'pm'].includes(r[0]) && r[1] <= d && (!r[2] || r[2] >= d)), `${a.name} nem kormánytag ${d}-n`); }
  const inst = (role: string) => Object.values(n.actors).find((a) => a.active && a.role === role); assert.equal(inst('jegybankelnök')?.q, holders('cb', d)[0].p.q); assert.equal(inst('legfőbb ügyész')?.q, holders('pg', d)[0].p.q); assert.equal(inst('az alkotmánybíróság elnöke')?.q, holders('cc', d)[0].p.q);
  for (const P of n.parties) { const c = chairs(P.id, d); if (c.length) assert.ok(c.some((x) => x.p.q === n.actors[P.leader].q), `${sc.id}: ${P.short} elnöke ${n.actors[P.leader].name}`); }
  for (const a of Object.values(n.actors)) if (a.q) { assert.ok(person(a.q), a.name); for (const t of TRAITS) assert.equal(a.traits[t], 0.5, `${a.name}: jellemvonás`); assert.equal(a.exposure, 0); assert.equal(a.name, person(a.q)!.n); }
  assert.equal(w.countries.DEU.leaderQ, leadersAt('DEU', d).hog?.q); assert.ok(w.countries.DEU.leader && w.countries.FRA.leader && w.countries.USA.leader);
  // mentés: a JSON-ból visszatöltött világ ugyanoda jut, a valós jelölés megmarad
  const copy = JSON.parse(JSON.stringify(w)) as World; assert.equal(copy.nation.mps.filter((m) => m.q).length, real.length); for (let i = 0; i < 45; i++) { tick(w); tick(copy); } assert.equal(JSON.stringify(copy), JSON.stringify(w), 'a mentésből folytatott játszma eltér');
});
test('hosszú futás valós személyekkel: 24 év, 199 képviselő minden választás után, valós személy nem lesz visszaélési ügy alanya és nem „hal meg”', () => {
  const w = game('hu-2018-05', 'hosszú'), n = w.nation, real = new Set<string>(); let scandals = 0, elections = 0, seen = 0;
  const end = w.day + Math.round(24 * 365.25);
  while (w.day < end) {
    tick(w);
    if (w.day % 30 === 0) { for (const a of Object.values(n.actors)) if (a.q) real.add(a.id); for (const t of n.threads) if (t.kind === 'scandal') { scandals++; const a = n.actors[t.actors[0]]; assert.ok(a && !a.q, `valós személy visszaélési ügyben: ${a?.name}`); } assert.equal(n.mps.length, 199); for (const a of Object.values(n.actors)) if (a.q) for (const t of TRAITS) assert.equal(a.traits[t], 0.5); }
    for (; seen < n.news.length; seen++) { const x = n.news[seen]; if (/^Elhunyt /.test(x.title)) assert.ok(!(x.actors ?? []).some((id) => n.actors[id]?.q), `halálhír valós személyről: ${x.title}`); if (/gyanúja$|Kínos kérdések/.test(x.title)) assert.ok(!(x.actors ?? []).slice(0, 1).some((id) => n.actors[id]?.q), `gyanú valós személyről: ${x.title}`); }
  }
  elections = n.elections.filter((e) => e.kind === 'parliament' && e.simulated).length; assert.ok(elections >= 5, `választások: ${elections}`); assert.ok(scandals > 0, 'a hosszú futásban nem volt visszaélési ügy, a védőkorlát nem próbálódott ki');
  for (const e of n.elections.filter((x) => x.kind === 'parliament' && x.simulated)) assert.equal(Object.values(e.seats).reduce((a, x) => a + x, 0), 199);
  const y = +iso(w.day).slice(0, 4); assert.ok(y >= 2042); assert.ok(n.mps.filter((m) => m.q).length < 150, 'két évtized után is szinte csak a kezdő képviselők ülnek'); assert.ok(Object.values(n.actors).filter((a) => a.active && !a.q && a.kind === 'politician').length > 10);
});

test('világ vezetői: név minden személynél, az első hullám országaiban minden kezdőnapon van dokumentált vezető, az átfedő bejegyzések kezelése', () => {
  assert.equal(WORLD.people.filter((p) => /^Q\d+$/.test(p.n) || !p.n.trim()).length, 0, 'azonosító áll név helyett');
  // a többnyelvű (mul) címkéből visszakerült személyek
  assert.equal(leadersAt('ITA', '2027-01-01').hog?.n, 'Giorgia Meloni'); assert.equal(leadersAt('ITA', '2022-05-24').hog?.n, 'Mario Draghi'); assert.equal(leadersAt('MEX', '2027-01-01').hos?.n, 'Claudia Sheinbaum'); assert.equal(leadersAt('GBR', '2023-01-01').hog?.n, 'Rishi Sunak');
  for (const d of ['2018-05-18', '2022-05-24', '2026-01-05', '2027-01-01']) for (const iso of FIRST_WAVE) { const L = leadersAt(iso, d); assert.ok(L.hog || L.hos, `${iso} ${d}: nincs vezető`); }
  // lezáratlan elődök: a záródátumos bejegyzés előnyt élvez, a bizonytalanság jelölve van
  const a22 = leadersAt('AUS', '2022-05-24'); assert.equal(a22.hos?.n, 'II. Erzsébet'); assert.equal(a22.hosDoubt, true); assert.equal(leadersAt('AUS', '2027-01-01').hos?.n, 'III. Károly brit király'); assert.equal(leadersAt('DEU', '2027-01-01').hogDoubt, undefined);
  // ügyvivő államfő: forrással jelölve, és a játék országadatába is átkerül
  const s = leadersAt('SRB', '2027-01-01'); assert.ok(s.hos && s.hosActing); const m = WORLD.offices.SRB.find((r) => r[1] === s.hos!.q && !r[3])!; assert.ok(m[4]?.act && /^https:\/\//.test(m[4].src ?? ''));
  const w = newGame({ seed: 'vezetok', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }); assert.equal(w.countries.SRB.head, s.hos!.n); assert.ok(w.countries.SRB.headActing); assert.equal(w.countries.ITA.leader, 'Giorgia Meloni'); assert.equal(w.countries.ITA.leaderDoubt, undefined); assert.equal(w.countries.THA.leaderDoubt, true);
  // egy 2018-ban induló játék nem a 2026-os vezetőket mutatja
  const w18 = newGame({ seed: 'vezetok', mode: 'observer', country: 'HUN', scenario: 'hu-2018-05' }); assert.equal(w18.countries.GBR.leader, 'Theresa May'); assert.equal(w18.countries.DEU.leader, 'Angela Merkel'); assert.equal(w18.countries.ITA.leader === 'Giorgia Meloni', false);
});
