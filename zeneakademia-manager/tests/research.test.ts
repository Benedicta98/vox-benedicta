/** A többforrású kutatási réteg: forrás és érvényesség minden adatnál, forrásrangsor, korhű vezetők és szerkezet, a modell támpontjai. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPEN, RESEARCH, RESEARCH_VERSION, anchors, foundedLater, headTitleIn, liveIn, nameIn, researchLeaderIn, researchList, researchOf, sizeAnchors, structureIn, validIn, type RFact, type RSection } from '../src/data/research.ts';
import { REAL_INSTS, docRows, factOf, leaderIn, leadersOf, person, recMeta, realInstById, rosterIn } from '../src/data/db.ts';
import { newWorld } from '../src/sim/newgame.ts';
import { modelOf, sizeAt } from '../src/sim/inst.ts';
import { liveInsts, teachersOf } from '../src/sim/core.ts';
import { TRAITS, viceTitle } from '../src/sim/dims.ts';

const SECTIONS: RSection[] = ['names', 'leaders', 'officers', 'units', 'figures', 'teachers', 'alumni', 'programs', 'methods', 'history', 'partners'];
const OFFICIAL = new Set(['official', 'official-doc', 'register', 'government']);
const fact = (o: Partial<RFact>): RFact => ({ src: ['s'], v: 'egy', ...o });

test('minden kutatott adatnak van megnevezett forrása (URL, lekérés napja) és ellenőrzöttségi fokozata', () => {
  assert.equal(RESEARCH.format, 'zm-research-1'); assert.match(RESEARCH_VERSION, /^kut-\d{4}-\d{2}-\d{2}-\d+$/);
  const L = researchList(); assert.ok(L.length >= 12, `kutatott intézmények: ${L.length}`); let all = 0, chk = 0, hiv = 0;
  for (const I of L) {
    assert.ok(REAL_INSTS.some((x) => x.id === I.id), I.id); assert.match(I.researched, /^\d{4}-\d{2}-\d{2}$/); const S = new Map(I.sources.map((s) => [s.id, s]));
    for (const s of I.sources) { assert.match(s.url, /^https?:\/\//, `${I.id} ${s.id}`); assert.match(s.acc, /^\d{4}-\d{2}-\d{2}$/, `${I.id} ${s.id}: a lekérés napja`); assert.ok(s.title && s.pub && s.kind && s.lang, `${I.id} ${s.id}`); }
    for (const sec of SECTIONS) for (const f of I[sec] as RFact[]) {
      all++; if (f.chk) chk++; if (f.v === 'hiv') hiv++;
      assert.ok(f.src.length > 0 && f.src.every((x) => S.has(x)), `${I.id}.${sec}: forrás nélküli adat`);
      // hiv: van hivatalos forrása; meg: legalább két független kiadó; egy: egyetlen, nem hivatalos kiadó
      const off = f.src.some((x) => OFFICIAL.has(S.get(x)!.kind)); assert.equal(f.v === 'hiv', off, `${I.id}.${sec}: fokozat`); if (f.v === 'meg') assert.ok((f.ind ?? 1) >= 2); if (f.v === 'egy') assert.ok((f.ind ?? 1) === 1);
      // érvényesség: időszak, időpont vagy év (a növendékeknél és néhány névváltozatnál a forrás nem közöl időszakot: ott a felület ezt kiírja)
      const dated = sec === 'figures' || sec === 'history' ? (f as unknown as { year?: number }).year != null : f.from != null || f.to != null || f.asOf != null;
      if (sec !== 'alumni' && sec !== 'names' && !(sec === 'leaders' && I.id === 'hamu')) assert.ok(dated, `${I.id}.${sec}: érvényesség nélküli adat`);
    }
    for (const p of I.profiles ?? []) for (const f of p.st) { all++; if (f.chk) chk++; if (f.v === 'hiv') hiv++; assert.ok(f.src.length > 0 && f.src.every((x) => S.has(x)), `${I.id}: forrás nélküli megnyilvánulás (${p.name})`); assert.ok(f.quote.length >= 20 && f.ctx.length >= 20 && f.hu.length >= 20, `${I.id}: ${p.name} ${f.id}`); }
    assert.equal(I.stat.facts, SECTIONS.reduce((a, s) => a + I[s].length, 0) + (I.profiles ?? []).reduce((a, p) => a + p.st.length, 0)); assert.equal(I.stat.dropped, 0, `${I.id}: hibás adat nem maradhat a forrásfájlban`);
  }
  assert.ok(chk / all > 0.98, `gépileg ellenőrzött idézet: ${chk}/${all}`); assert.ok(hiv / all > 0.6, `hivatalos forrású adat: ${hiv}/${all}`);
});

test('az érvényesség szabályai: időszak, időpont, nyitott vég, ismeretlen kezdet', () => {
  const R = '2026-12-29';
  // kezdet és vég: a napra pontos végpont a kezdőnaphoz mérve számít
  assert.ok(validIn(fact({ from: '2004', to: '2013-10-31' }), 2013, R, '09-01')); assert.ok(!validIn(fact({ from: '2004', to: '2013-10-31' }), 2013, R, '12-31')); assert.ok(!validIn(fact({ from: '2013-11-01', to: '2023' }), 2013, R, '09-01'));
  // időpont állapota: abban az évben és a rákövetkezőben
  assert.ok(validIn(fact({ asOf: '2026-12' }), 2026, R)); assert.ok(!validIn(fact({ asOf: '2026-12' }), 2013, R)); assert.ok(!validIn(fact({ asOf: '1971' }), 1990, R));
  // kezdet és későbbi állapot: a kettő között végig
  assert.ok(validIn(fact({ from: '1990', asOf: '2026-12' }), 2013, R)); assert.ok(!validIn(fact({ from: '1990', asOf: '2026-12' }), 1965, R));
  // csak kezdet: legfeljebb a megadott ideig; csak vég: a megadott visszamenő ablakban
  assert.ok(validIn(fact({ from: '1884' }), 1907, R, '09-01', 40)); assert.ok(!validIn(fact({ from: '1884' }), 1925, R, '09-01', 40)); assert.ok(validIn(fact({ from: '2015' }), 2026, R));
  assert.ok(validIn(fact({ to: '1949' }), 1945, R, '09-01', 40, 10)); assert.ok(!validIn(fact({ to: '1949' }), 1907, R, '09-01', 40, 10)); assert.ok(!validIn(fact({ to: '1949' }), 1965, R, '09-01', 40, 10));
  assert.ok(!validIn(fact({}), 2026, R), 'keltezés nélküli adat a kezdőnapon nem érvényes');
  assert.deepEqual(Object.keys(OPEN).sort(), ['officers', 'teachers', 'units']);
  // a nyitott végű tisztség egy megbízásnyi ideig számít: a 2010-ben kezdett rektorhelyettes 2013-ban még dokumentált, 2026-ban már nem
  const I = researchOf('lfze')!, va = I.officers.find((f) => f.name === 'Vigh Andrea' && f.role === 'vice' && !f.asOf); if (va) { assert.ok(liveIn(I, 'officers', va, 2013)); assert.ok(!liveIn(I, 'officers', va, 2026)); }
});

test('forrásrangsor: a kutatott vezetői sor lép a Wikidata-sor helyébe, és minden kezdőévben korhű vezető és cím áll az intézmény élén', () => {
  const at = (id: string, y: number, md = '09-01'): string | undefined => leaderIn(realInstById(id)!, y, md)?.p.n;
  assert.deepEqual([1875, 1907, 1925, 1945, 1965, 1990, 2013, 2026].map((y) => at('lfze', y, y === 1875 ? '11-15' : '09-01')), ['Erkel Ferenc', 'Mihalovich Ödön', 'Hubay Jenő', 'Zathureczky Ede', 'Szabó Ferenc', 'Soproni József', 'Batta András', 'Farkas Gábor']);
  assert.deepEqual([1925, 1965, 1990, 2026].map((y) => headTitleIn('lfze', y)), ['igazgató', 'főigazgató', 'rektor', 'rektor']);
  assert.equal(at('mdw', 2026), 'Ulrike Sych'); assert.equal(at('rcm', 2026), 'James Williams'); assert.equal(at('juil', 2026), 'Damian Woetzel'); assert.equal(at('ram', 2026), 'Jonathan Freeman-Attwood');
  assert.equal(headTitleIn('juil', 2026), 'elnök'); assert.equal(headTitleIn('ram', 2026), 'igazgató'); assert.equal(headTitleIn('rcm', 1925), 'igazgató');
  // a megbízott vezető megbízottként szerepel (Moszkva: a hivatalos lap szerint megbízott rektor), a kijelölt, még hivatalba nem lépett utód nem vezető
  const mo = leaderIn(realInstById('mosc')!, 2026)!; assert.ok(recMeta(mo.r).acting, 'mosc 2026: megbízott rektor'); assert.notEqual(at('mdw', 2026), 'Oliver Vitouch');
  for (const I of researchList()) { const R = realInstById(I.id)!;
    // ugyanarról a megbízásról nem marad párhuzamos Wikidata-sor: a kutatott vezetők sorai a kutatási rétegből valók
    for (const f of I.leaders) { const p = person(f.pid)!; assert.ok(p, `${I.id}: ${f.name}`); assert.ok(p.o.some((r) => recMeta(r).res?.[0] === I.id && recMeta(r).res?.[1] === 'leaders')); }
    for (const y of [1907, 1945, 1990, 2026]) { if (R.founded > y) continue; const x = researchLeaderIn(I.id, y), L = leaderIn(R, y);
      if (x) { assert.ok(L && recMeta(L.r).res, `${I.id} ${y}: a kutatott sor az érvényes`); const src = factOf(L!.r)!; assert.ok(src.sources.length > 0); const s = +String(L!.r[2]).slice(0, 4); assert.ok(s <= y, `${I.id} ${y}: ${L!.p.n} ${s}`); } }
    assert.ok(leadersOf(R).length >= I.leaders.length);
  }
});

test('korhű intézménynév és tanszékszerkezet: a dokumentált egységekből lesznek a tanszékek, a dokumentált alapítást a sablon nem előzi meg', () => {
  assert.equal(nameIn('lfze', 1875)?.name, 'Országos Magyar Királyi Zeneakadémia'); assert.match(nameIn('lfze', 1965)!.name, /Főiskola/); assert.match(nameIn('lfze', 2026)!.name, /Egyetem/);
  const s26 = structureIn('lfze', 2026); assert.ok(s26.full && s26.units.length >= 10); assert.ok(s26.units.every((u) => u.kind === 'department' || u.kind === 'institute'));
  // 1965-ben a jazz tanszék (1990) és a népzene tanszék (2009) még nem létezik; 1990-ben a jazz és az egyházzene tanszék már igen
  assert.ok(foundedLater('lfze', 1965).has('jaz') && foundedLater('lfze', 1990).has('flk') && !foundedLater('lfze', 2013).has('flk'));
  const w65 = newWorld({ seed: 'k', year: 1965 }).insts.lfze, w90 = newWorld({ seed: 'k', year: 1990 }).insts.lfze, w26 = newWorld({ seed: 'k', year: 2026 }).insts.lfze;
  assert.ok(!w65.depts.some((d) => d.id === 'jaz' || d.id === 'flk'), '1965: nincs jazz és népzene tanszék'); assert.ok(w90.depts.some((d) => d.doc && d.name === 'Jazz Tanszék') && !w90.depts.some((d) => d.id === 'flk'));
  for (const n of ['Vonós Tanszék', 'Fúvós Tanszék', 'Ének Tanszék', 'Zeneszerzés Tanszék', 'Népzene Tanszék', 'Kamarazene Tanszék']) assert.ok(w26.depts.some((d) => d.doc && d.name.split(' / ').includes(n)), `2026: ${n}`);
  assert.equal(w65.head, 'főigazgató'); assert.equal(w26.head, undefined); assert.match(w65.name, /Főiskola/);
  // a helyettes megnevezése a vezető kor szerinti címéhez igazodik
  assert.equal(viceTitle(w65, 'edu'), 'oktatási főigazgató-helyettes'); assert.equal(viceTitle(w26, 'art'), 'művészeti rektorhelyettes'); assert.equal(viceTitle({ head: 'elnök' }, 'intl'), 'nemzetközi alelnök'); assert.equal(viceTitle({ head: 'igazgató' }), 'igazgatóhelyettes');
  // a tanszékek részesedése együtt 1, minden szak pontosan egy tanszéké
  for (const w of [w65, w90, w26]) { const L = w.depts.filter((d) => !d.closed); assert.ok(Math.abs(L.reduce((a, d) => a + d.share, 0) - 1) < 0.02); const mj = L.flatMap((d) => d.majors); assert.equal(new Set(mj).size, mj.length, 'egy szak két tanszéknél'); }
});

test('a kezdő névsor: dokumentált oktatók a dokumentált tanszékükön, becsült életkor jelölve, előkészítő tagozat és nyugalmazott tanár nélkül', () => {
  for (const [id, y] of [['lfze', 2026], ['rcm', 2026], ['lfze', 1965]] as [string, number][]) {
    const m = newWorld({ seed: 'n', year: y, focus: id }), i = m.insts[id], R = realInstById(id)!, T = teachersOf(m, i), I = researchOf(id)!;
    const doc = T.filter((p) => p.q && docRows(person(p.q)!, R, y).length); assert.ok(doc.length >= (y === 2026 ? 100 : 20), `${id} ${y}: dokumentált oktatók ${doc.length}`);
    // minden hallgatót fogadó tanszéken van oktató (a kevésbé dokumentált tanszékeken generált)
    for (const d of i.depts) if (!d.closed && d.share > 0.02) assert.ok(T.some((p) => p.dept === d.id), `${id} ${y}: ${d.name} oktató nélkül`);
    for (const p of T) { if (!p.q) continue; const rp = person(p.q)!;
      assert.ok(p.tr.length === TRAITS.length && p.tr.every((x) => x === 0.5), `${p.name}: jellem`); assert.equal(p.pos, undefined, `${p.name}: saját pedagógiai álláspont`);
      if (!rp.b) assert.ok(p.ageEst, `${p.name}: a születési év nem dokumentált, az életkor szimulációs feltevés`); else assert.ok(!p.ageEst);
      // a dokumentált tanszékvezető csak a dokumentált nevén szereplő tanszéket vezeti
      if (p.t!.office === 'head') { const d = i.depts.find((x) => x.id === p.t!.of)!; assert.ok(d.doc && docRows(rp, R, y).map(recMeta).some((x) => x.orole === 'head' && d.name.split(' / ').some((n) => n.toLowerCase() === String(x.unit).toLowerCase())), `${p.name}: ${d.name}`); } }
    // előkészítő tagozat oktatója és nyugalmazott tanár nem kerül a játék névsorába
    const out = new Set(I.teachers.filter((f) => f.pre || f.emer).map((f) => f.pid)), inn = new Set(I.teachers.filter((f) => !f.pre && !f.emer).map((f) => f.pid));
    for (const p of T) if (p.q && out.has(p.q)) assert.ok(inn.has(p.q) || person(p.q)!.o.some((r) => !recMeta(r).res || recMeta(r).res![1] !== 'teachers'), `${p.name}: csak előkészítő vagy nyugalmazott`);
  }
  // a névsor (rosterIn) születési év nélküli személyt csak akkor ad, ha a kutatás arra az évre dokumentálja
  const R = realInstById('lfze')!; for (const t of rosterIn(R, 2026).teachers) if (!t.p.b) assert.ok(t.doc, t.p.n); for (const t of rosterIn(R, 1945).teachers) if (!t.p.b) assert.ok(t.doc, t.p.n);
});

test('a létszámmodell támpontjai: a dokumentált teljes létszámok; a részadat nem támpont, a vegyes intézmény összlétszáma átszámítva, becsültként jelölve', () => {
  const X = modelOf('lfze')!, Rl = realInstById('lfze')!; assert.equal(sizeAt(X, Rl.founded, 1875), 38); assert.equal(sizeAt(X, Rl.founded, 2026), 900);
  for (const I of researchList()) { const R = realInstById(I.id)!, M = modelOf(I.id)!;
    for (const f of I.figures) { if (f.part) assert.ok(!f.anchor && !f.total, `${I.id}: részadat nem támpont`); if (f.anchor || f.total) assert.equal(f.what, 'students'); if (f.derived) assert.ok(f.note, `${I.id}: a számított érték magyarázata`); }
    for (const a of sizeAnchors(I.id, M.size)) { if (a.est) assert.ok(a.f.total && a.ratio! > 0 && a.ratio! <= 1 && a.value <= a.f.value, `${I.id} ${a.year}`); else assert.ok(a.f.anchor && a.value === a.f.value);
      if (a.year >= R.founded) assert.equal(sizeAt(M, R.founded, a.year), Math.max(24, a.value), `${I.id} ${a.year}: a modell átmegy a támponton`); }
    for (const y of [1875, 1925, 1965, 2026]) if (R.founded <= y) { const s = sizeAt(M, R.founded, y); assert.ok(s >= 24 && s < 6000, `${I.id} ${y}: ${s}`); }
  }
  assert.ok(anchors('mdw').length === 0 && sizeAnchors('mdw', modelOf('mdw')!.size).some((a) => a.est && a.year === 1875), 'Bécs: a történeti összlétszámok átszámított támpontok');
});

test('minden intézmény minden kezdőévben felépül, dokumentált vezetővel ott, ahol a kutatás megnevezi', () => {
  for (const y of [1875, 1925, 1945, 1990, 2013, 2026]) { const m = newWorld({ seed: 'w', year: y });
    for (const i of liveInsts(m)) { const r = m.people[i.rector ?? '']; assert.ok(r, `${i.id} ${y}: van vezető`);
      const sd = realInstById(m.focus)!.founded === y ? '11-15' : '09-01', x = researchOf(i.id) ? researchLeaderIn(i.id, y, sd) : null; if (x) assert.equal(r.q, x.f.pid, `${i.id} ${y}: ${x.f.name}`);
      assert.ok(i.depts.some((d) => d.majors.includes('piano')), `${i.id} ${y}: zongora szak`); } }
});
