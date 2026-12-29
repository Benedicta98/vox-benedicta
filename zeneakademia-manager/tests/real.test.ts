/** A valós személyekre vonatkozó szabályok: a dokumentált adat és a szimuláció szétválasztása. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LFZE, INTL, describeRec, docRows, factOf, leaderIn, leadersOf, OPEN_MAX, person, recMeta, realInstById, staleLeaderIn } from '../src/data/db.ts';
import { newWorld } from '../src/sim/newgame.ts';
import { tick } from '../src/sim/tick.ts';
import { liveInsts, teachersOf } from '../src/sim/core.ts';
import { TEACH_BASE } from '../src/sim/people.ts';
import { SK } from '../src/sim/dims.ts';
import type { MWorld } from '../src/sim/types.ts';

const real = (m: MWorld) => Object.values(m.people).filter((p) => p.q);
test('a kezdőnapon a dokumentált vezető áll az intézmény élén, máshol generált szereplő', () => {
  const m = newWorld({ seed: 'real', year: 2026 });
  for (const i of liveInsts(m)) {
    const R = realInstById(i.id)!, L = leaderIn(R, 2026), rec = m.people[i.rector!];
    if (L) assert.equal(rec.q, L.p.q, `${i.id}: a dokumentált vezető`); else assert.ok(!rec.q, `${i.id}: forrás híján generált vezető, nem valós személy`);
    // a többi tisztséget (rektorhelyettes, dékán, tanszékvezető) a kezdőnapon valós személy csak akkor tölti be, ha a kutatott forrás erre az évre megnevezi:
    // rektorhelyettesnél és dékánnál a megfelelő tisztségfajta, tanszékvezetőnél az a tanszék, amelyik a játékban is a dokumentált nevén szerepel
    for (const t of teachersOf(m, i)) { if (!t.q || !t.t!.office || t.t!.office === 'rector') continue;
      const rows = docRows(person(t.q)!, R, 2026).map(recMeta), want = t.t!.office === 'vice' ? ['vice', 'provost'] : [t.t!.office], d = i.depts.find((x) => x.id === t.t!.of);
      assert.ok(rows.some((x) => want.includes(x.orole ?? '') && (t.t!.office !== 'head' || (!!d?.doc && d.name.split(' / ').some((n) => n.toLowerCase() === String(x.unit).toLowerCase())))), `${i.id}: ${t.name} – nem dokumentált tisztség valós személynél (${t.t!.office})`); }
  }
  assert.ok(liveInsts(m).some((i) => m.people[i.rector!].q), '2026: van intézmény dokumentált vezetővel');
  // történelmi kezdőévben a kézi (megjelölt) vezetői sor érvényes: 1990-ben az LFZE élén a sor szerinti rektor áll
  const h = newWorld({ seed: 'real', year: 1990 }), L90 = leaderIn(realInstById('lfze')!, 1990)!; assert.equal(h.people[h.insts.lfze.rector!].q, L90.p.q);
});
test('régi, záró dátum nélküli vezetői adatot a játék nem állít a kezdőnapon érvényes tényként; a hivatalos forrás friss adata érvényes', () => {
  // Bécs: a Wikidata egyetlen, 2015-ös, záró dátum nélküli rektori bejegyzést ismer – ez önmagában régi adat volna. A kutatási réteg az egyetem
  // hivatalos lapjáról igazolja, hogy a rektor a kutatás napján is hivatalban van: a vezető így dokumentált, a forrás megnevezett és gépileg ellenőrzött.
  const R = realInstById('mdw')!, L = leaderIn(R, 2026)!; assert.equal(L.p.n, 'Ulrike Sych'); const f = factOf(L.r)!;
  assert.equal(f.f.v, 'hiv'); assert.ok(f.f.chk, 'az idézet a forrás letöltött szövegében megvan'); assert.ok(f.sources.length && f.sources.every((s) => /^https:\/\//.test(s.url) && /^\d{4}-\d{2}-\d{2}$/.test(s.acc)));
  assert.equal(staleLeaderIn(R, 2026), null);
  const m = newWorld({ seed: 'real', year: 2026 }), rec = m.people[m.insts.mdw.rector!]; assert.equal(rec.q, L.p.q, 'mdw 2026: a dokumentált rektor');
  // a kutatási rétegen kívüli (Wikidata- vagy kézi) vezetői sor záró dátum nélkül csak OPEN_MAX évig érvényes
  for (const id of ['lfze', 'mdw', 'ram', 'juil', 'mosc']) for (const y of [1907, 1945, 1990, 2013, 2026]) { const l = leaderIn(realInstById(id)!, y); if (l && !recMeta(l.r).res && !l.r[3]) assert.ok(y - +String(l.r[2]).slice(0, 4) <= OPEN_MAX, `${id} ${y}`); }
});
test('valós személynek nincs kitalált jelleme és saját pedagógiai álláspontja; egyszer szerepel', () => {
  const m = newWorld({ seed: 'real', year: 1965 }), R = real(m), seen = new Set<string>(); assert.ok(R.length > 100, `valós személyek: ${R.length}`);
  for (const p of R) { assert.ok(p.tr.every((x) => x === 0.5), p.name); assert.equal(p.pos, undefined, p.name); assert.ok(!seen.has(p.q!), `kétszer szerepel: ${p.name}`); seen.add(p.q!); assert.ok(!p.t?.school, p.name); }
  for (const i of liveInsts(m)) { for (const id of i.teachers) assert.equal(m.people[id]?.kind, 'teacher'); for (const id of i.students) assert.equal(m.people[id]?.kind, 'student'); }
});
test('a valós oktatók játékértékei a szakmai alapszintről indulnak (nem gyengébbek a generáltaknál)', () => {
  const m = newWorld({ seed: 'base', year: 2026 }), T = liveInsts(m).flatMap((i) => teachersOf(m, i)), R = T.filter((t) => t.q), G = T.filter((t) => !t.q);
  const mean = (L: typeof T, k: number): number => L.reduce((a, t) => a + t.sk[k], 0) / L.length;
  for (const k of [SK.mus, SK.ai, SK.ens]) { assert.ok(mean(R, k) >= TEACH_BASE[k] - 0.01, `valós ${k}`); assert.ok(Math.abs(mean(R, k) - mean(G, k)) < 0.08, `eltérés ${k}: ${mean(R, k)} / ${mean(G, k)}`); }
});
test('tizenkét év szimuláció után is érvényesek a szabályok', () => {
  const m = newWorld({ seed: 'rules', year: 2013 }); for (let d = 0; d < 365 * 12; d++) tick(m);
  const R = real(m); assert.ok(R.length > 50);
  for (const p of R) {
    assert.ok(p.tr.every((x) => x === 0.5), `${p.name}: jellem`); assert.equal(p.pos, undefined, `${p.name}: álláspont`); assert.ok(!p.t?.school, `${p.name}: iskola`);
    assert.ok(!/Elhunyt|elhunyt|meghalt/.test(p.end?.[1] ?? ''), `${p.name}: a program nem állít halálesetet`);
    assert.ok(!p.log.some((l) => /Elhunyt|botrány|konfliktus|összetűz/i.test(l[1] ?? String(l))), `${p.name}: kitalált haláleset vagy konfliktus`);
    for (const o of Object.keys(p.rel)) assert.ok(!m.people[o]?.q, `két valós személy között nincs viszony: ${p.name} – ${m.people[o]?.name}`);
  }
  for (const i of liveInsts(m)) for (const s of i.schools) assert.ok(!m.people[s.head ?? '']?.q, `${i.id}: iskola élén valós személy`);
  for (const c of m.chron) if (/összetűzés|konfliktus|vita robbant/i.test(c.text)) for (const id of c.who ?? []) assert.ok(!m.people[id]?.q, `konfliktus valós személlyel: ${c.text}`);
});
test('a dokumentált adatbázist a szimuláció nem írja át', () => {
  const before = JSON.stringify(LFZE.people.slice(0, 300)) + JSON.stringify(INTL.people.slice(0, 300));
  const m = newWorld({ seed: 'ro', year: 1990 }); for (let d = 0; d < 800; d++) tick(m);
  assert.equal(JSON.stringify(LFZE.people.slice(0, 300)) + JSON.stringify(INTL.people.slice(0, 300)), before);
});
test('az adatbázis kézi sorai jelöltek, és a Wikidata-sorok forrása megnevezett', () => {
  assert.equal(LFZE.status, 'dokumentált'); assert.match(LFZE.source, /Wikidata/);
  const manual = LFZE.people.flatMap((p) => p.o.filter((r) => r[0] === 'pos' && (r[4] as { manual?: boolean } | undefined)?.manual));
  for (const r of manual) assert.ok((r[4] as { src?: string }).src, 'a kézi sor forrásmegjelölése');
});
test('az LFZE vezetői sora a kutatott források szerint: lezárt 2013-as megbízás, megbízott vezető, 2025-től új rektor', () => {
  // az alapítás évében a játék november 15-én indul: szeptember elején az igazgatót még nem nevezték ki
  const R = realInstById('lfze')!, at = (y: number): string | undefined => leaderIn(R, y, y === 1875 ? '11-15' : '09-01')?.p.n;
  assert.deepEqual([1875, 1907, 1925, 1945, 1957, 1965, 1990, 2013, 2020, 2024, 2026].map(at), ['Erkel Ferenc', 'Mihalovich Ödön', 'Hubay Jenő', 'Zathureczky Ede', 'Szabolcsi Bence', 'Szabó Ferenc', 'Soproni József', 'Batta András', 'Vigh Andrea', 'Kutnyánszky Csaba', 'Farkas Gábor']);
  // 2013: a napra pontos kezdet (november 1.) a szeptemberi kezdőnapon még nem érvényes; az év végén már igen
  assert.equal(leaderIn(R, 2013, '12-31')?.p.n, 'Vigh Andrea'); assert.equal(staleLeaderIn(R, 2026), null);
  const va = leaderIn(R, 2020)!; assert.equal(String(va.r[3]).slice(0, 4), '2023'); assert.match(describeRec(va.r)[2], /\((hivatalos forrás|több független forrás|egy forrás)\)$/); assert.ok(recMeta(va.r).res, 'a vezetői sor a kutatási rétegből való');
  // az igazgatótanács tagja és a rektorhelyettes nem vezető; a rektori feladatokkal megbízott helyettes az
  assert.ok(!leadersOf(R).some((x) => /tagja/.test(String(x.r[1]))), 'a testületi tag nem vezető'); assert.ok(leadersOf(R).some((x) => recMeta(x.r).acting || /feladatokkal megbízott/.test(String(x.r[1]))), 'a megbízott vezető megbízottként szerepel');
  // a Wikidata-elem nélküli vezető: csak a források adatai (minden sora forrásolt), jellem és becsült születési év tényként nincs
  const fg = leaderIn(R, 2026)!.p; assert.ok(fg.nowd && !fg.b && !/^Q\d+$/.test(fg.q)); for (const r of fg.o) assert.ok(recMeta(r).res || recMeta(r).manual, 'forrás nélküli sor');
  const m = newWorld({ seed: 'real', year: 2026 }), rec = m.people[m.insts.lfze.rector!]; assert.equal(rec.q, fg.q); assert.ok(rec.ageEst, 'a születési év nem dokumentált: szimulációs feltevésként jelölve');
  const h = newWorld({ seed: 'real', year: 2013 }); assert.equal(h.people[h.insts.lfze.rector!].name, 'Batta András');
});
