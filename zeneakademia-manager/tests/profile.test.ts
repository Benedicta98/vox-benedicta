/** Szakmai profilok: a számítási szabály, a dokumentált és az ismeretlen értékek, a hatás a szavazásra, a javaslatokra, a módszerre és az együttműködésre, a szimulált elmozdulás korlátja. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error a kutatási eszköz sima JavaScript-modul
import { ADIM_HU, ADIM_IDS, TOPIC_IDS, VELEMENY, dimValue } from '../tools/research/profil.mjs';
import { profileList, profileOf, sourcesOf, type RFact } from '../src/data/research.ts';
import { AD, ADIM, ADIMS, DRIFT_MAX, TOPIC, affinity, apOf, apToPos, driftAp, eraShare, overShare, repDefault, topicView, wantCross, wantShare, type AP } from '../src/sim/adims.ts';
import { docAp, docApOf, migrateProfiles, simShift, viewOf } from '../src/sim/prof.ts';
import { newWorld } from '../src/sim/newgame.ts';
import { tick } from '../src/sim/tick.ts';
import { deptOf, posOf, teachersOf } from '../src/sim/core.ts';
import { DEPTS, MAJORS, PD, TRAITS } from '../src/sim/dims.ts';
import { aiGenre, decide, genreTopic, propose, senators, stance } from '../src/sim/gov.ts';
import { docMethod, DOC_METHOD_MIN } from '../src/sim/staff.ts';
import { progOf } from '../src/sim/arts.ts';
import type { MWorld, P } from '../src/sim/types.ts';

const st = (o: Record<string, unknown>): Record<string, unknown> => ({ type: 'interjú', src: ['a'], dims: {}, ...o });
const blank = (): AP => new Array(ADIMS.length).fill(null);
const withAp = (o: Partial<Record<(typeof ADIMS)[number], number>>): AP => { const a = blank(); for (const [k, v] of Object.entries(o)) a[AD[k as (typeof ADIMS)[number]]] = v; return a; };

test('a profil dimenziói a kutatási eszközben és a játékban azonosak, és a véleménydimenziók meg vannak jelölve', () => {
  assert.deepEqual([...ADIM_IDS], [...ADIMS]); assert.equal(ADIMS.length, 15);
  for (const d of ADIMS) { assert.ok(ADIM[d].name && ADIM[d].lo && ADIM[d].hi, d); assert.equal(!!ADIM[d].opinion, VELEMENY.has(d), d); assert.deepEqual(ADIM_HU[d], [ADIM[d].name, ADIM[d].lo, ADIM[d].hi], `${d}: a jelentés és a játék felirata azonos`); }
  for (const d of ['popview', 'film', 'genres', 'cross', 'popint', 'aud', 'prim'] as const) assert.equal(ADIM[d].group, 'genre');
  assert.deepEqual([...TOPIC_IDS].sort(), Object.keys(TOPIC).sort(), 'a műfaji kérdések azonosítói a kutatási eszközben és a játékban azonosak');
});

test('a modellérték rögzített szabályból számolódik: forrás nélkül ismeretlen, egy kijelentésből nem lesz szélső érték', () => {
  assert.equal(dimValue([], 'rep'), null, 'megnyilvánulás nélkül az érték ismeretlen, nem 0,5');
  assert.equal(dimValue([st({ dims: { trad: 1 } })], 'rep'), null, 'más dimenzióról szóló megnyilvánulásból nem következik érték');
  const one = dimValue([st({ dims: { rep: 2 } })], 'rep'); assert.equal(one.v, 0.7); assert.equal(one.grade, 'egy megnyilvánulás'); assert.equal(one.solid, true);
  // egyetlen, nem saját szavú adat gyenge alap: az érték látszik, de a játék döntésben nem használja; két ilyen adat már elég
  const prac = (n: number) => dimValue(Array.from({ length: n }, () => st({ type: 'dokumentált gyakorlat', dims: { cross: 1 } })), 'cross'); assert.equal(prac(1).solid, false); assert.equal(prac(2).solid, true);
  // egyetlen forrásból a középtől legfeljebb 0,2-re, kettőből 0,3-ra, háromból 0,4-re lehet eltérni – akárhány és akármilyen erős kijelentés van
  const many = (n: number): { v: number } => dimValue(Array.from({ length: 6 }, (_, k) => st({ dims: { rep: 2 }, src: [String.fromCharCode(97 + (k % n))] })), 'rep');
  assert.equal(many(1).v, 0.7); assert.equal(many(2).v, 0.8); assert.equal(many(3).v, 0.9); assert.equal(many(6).v, 0.9);
  // a dokumentált gyakorlat fél súllyal számít, a harmadik fél állítása egyáltalán nem
  assert.equal(dimValue([st({ type: 'dokumentált gyakorlat', dims: { improv: 1 } })], 'improv').v, 0.55);
  assert.equal(dimValue([st({ type: 'harmadik fél', dims: { improv: 2 } })], 'improv'), null);
  // véleménydimenzióhoz saját megszólalás kell: az életrajz és a gyakorlat nem elég
  assert.equal(dimValue([st({ type: 'hivatalos életrajz', dims: { prim: 2 } }), st({ type: 'dokumentált gyakorlat', dims: { prim: 2 } })], 'prim'), null);
  assert.equal(dimValue([st({ type: 'saját írás', dims: { prim: 1 } })], 'prim').v, 0.6);
  // az ellentétes irányú megnyilvánulások kioltják egymást: az érték ismert, de középen marad
  assert.equal(dimValue([st({ dims: { trad: 2 } }), st({ dims: { trad: -2 }, src: ['b'] })], 'trad').v, 0.5);
});

test('a kutatott profilok: minden megnyilvánuláshoz forrás, idézet és szövegkörnyezet; minden értékhez indoklás; a nem dokumentált dimenzió hiányzik', () => {
  const L = profileList(); assert.ok(L.length >= 2, `profilok: ${L.length}`);
  for (const { I, p } of L) {
    assert.ok(p.pid && p.name && p.st.length > 0, p.name); const ids = new Set(p.st.map((s) => s.id));
    for (const s of p.st) { assert.ok(s.quote.length >= 20 && s.ctx.length >= 20 && s.hu.length >= 20, `${p.name} ${s.id}`); const S = sourcesOf(I, s as unknown as RFact); assert.ok(S.length > 0 && S.every((x) => /^https?:\/\//.test(x.url) && /^\d{4}-\d{2}-\d{2}$/.test(x.acc)), `${p.name} ${s.id}: forrás`);
      for (const [d, v] of Object.entries(s.dims)) { assert.ok(ADIMS.includes(d as never) && [-2, -1, 1, 2].includes(v), `${p.name} ${s.id}`); if (VELEMENY.has(d)) assert.ok(['interjú', 'saját írás', 'előadás, mesterkurzus'].includes(s.type), `${p.name} ${s.id}: véleménydimenzió csak saját megszólalásból`); }
      assert.ok(Object.keys(s.dims).length <= 3, `${p.name} ${s.id}: egy megnyilvánulásból legfeljebb három dimenzió`); if (s.type === 'harmadik fél') assert.equal(Object.keys(s.dims).length, 0); }
    for (const [d, x] of Object.entries(p.dims)) { assert.ok(ADIMS.includes(d as never), d); assert.ok(x.v >= 0.1 && x.v <= 0.9 && x.why.length >= 40 && x.n >= 1 && x.st.length >= 1 && x.st.every((k) => ids.has(k)), `${p.name}.${d}`);
      // az érték visszaszámolható a megnyilvánulásokból, és a forrásszám szerinti korláton belül marad
      assert.ok(Math.abs(x.v - 0.5) <= (x.srcs >= 3 ? 0.4 : x.srcs === 2 ? 0.3 : 0.2) + 1e-9, `${p.name}.${d}: korlát`); }
    for (const v of p.values) assert.ok(v.text.length > 10 && v.st.length > 0 && v.st.every((k) => ids.has(k)), `${p.name}: értékrend forrás nélkül`);
    // a játék csak a kellően megalapozott dimenziót használja: legalább egy saját megszólalás vagy két megnyilvánulás
    for (const x of Object.values(p.dims)) assert.equal(x.solid, x.own >= 1 || x.n >= 2, p.name);
    const a = docAp(p); assert.equal(a.length, ADIMS.length); ADIMS.forEach((d, k) => assert.equal(a[k] == null, !p.dims[d]?.solid, `${p.name}.${d}`));
    assert.ok(a.some((x) => x == null), `${p.name}: van ismeretlen dimenziója (a teljes értékrendre nem következtet a program)`);
  }
  const j = profileOf('Q7151535'), l = profileOf('Q705278'); assert.ok(j && l); assert.equal(j!.p.name, 'Paul Jacobs'); assert.equal(l!.p.name, 'Olivier Latry');
  assert.ok(j!.p.dims.rep && j!.p.dims.rep.v > 0.6, 'Jacobs: dokumentáltan nyitott a kortárs repertoárra');
});

const world = (focus: string, year: number): { m: MWorld; real: (q: string) => P } => { const m = newWorld({ seed: 'profil', year, focus }); return { m, real: (q) => Object.values(m.people).find((p) => p.q === q)! }; };

test('a valós oktatók nem azonos, semleges profillal indulnak: a dokumentált érték a világban is megjelenik, az ismeretlen ismeretlen marad', () => {
  const { m, real } = world('juil', 2026), j = real('Q7151535'), i = m.insts.juil; assert.ok(j && j.kind === 'teacher' && j.inst === 'juil');
  const d = docApOf(j)!; assert.deepEqual(j.ap, d); assert.ok(j.ap!.some((x) => x != null) && j.ap!.some((x) => x == null));
  // a jellemvonások valós személynél semlegesek maradnak: a profil szakmai álláspont, nem személyiség
  assert.ok(TRAITS.every((_, k) => j.tr[k] === 0.5));
  // a pedagógiai térben a dokumentált dimenziók mentén a saját helyén áll, a többiben a tanszéke vonalán
  const line = deptOf(i, j.dept)!.pos, pos = posOf(m, j); assert.notDeepEqual(pos, line.slice(0, pos.length)); assert.ok(pos[PD.canon] > line[PD.canon] + 0.1, 'a repertoárbeli nyitottság látszik a helyén'); assert.equal(pos[PD.intl], line[PD.intl]); assert.equal(pos[PD.tech], line[PD.tech]);
  // profil nélküli valós oktatónak nincs álláspontja, generált oktatónak mindig van
  const T = teachersOf(m, i), plain = T.find((t) => t.q && !profileOf(t.q))!, gen = T.find((t) => !t.q)!;
  assert.equal(plain.ap, undefined); assert.deepEqual(posOf(m, plain), deptOf(i, plain.dept)!.pos.slice(0, pos.length)); assert.ok(gen.ap && gen.ap.every((x) => x != null));
  for (const t of ['pop', 'film', 'cross', 'jazz', 'early'] as const) { assert.equal(viewOf(plain, t), null); assert.ok(viewOf(gen, t) != null); }
  // egy kijelentésből a játék nem következtet másra: Jacobs a populáris zenéről nyilatkozott, a jazzről nem – a populáris zenében van álláspontja, a jazzben, a filmzenében és a műfajközi munkában nincs
  assert.deepEqual(profileOf('Q7151535')!.p.dims.genres.only, ['pop']); assert.ok(j.ap![AD.genres] != null);
  assert.ok(viewOf(j, 'pop')! < 0.4); for (const t of ['jazz', 'film', 'cross'] as const) assert.equal(viewOf(j, t), null, t);
  for (const { p } of profileList()) for (const [k, x] of Object.entries(p.dims)) if (x.only) assert.ok(x.only.length && x.only.every((t) => t in TOPIC), `${p.name}: ${k}`);
  // Latry a dokumentált tanári éveiben (1995–2024) a párizsi Conservatoire oktatója, 2026-ban már nem
  const w2 = world('cnsmdp', 2010), la = w2.real('Q705278'); assert.ok(la && la.kind === 'teacher' && la.inst === 'cnsmdp' && la.ap); assert.notDeepEqual(la.ap, j.ap);
  assert.ok(!teachersOf(m, m.insts.cnsmdp).some((t) => t.q === 'Q705278'));
});

test('műfaji kérdésben a szavazat a profilból következik; akinek nincs ismert álláspontja, nem szavaz, és nem számít sem igennek, sem nemnek', () => {
  const { m } = world('juil', 2026), i = m.insts.juil, S = senators(m, i), T = S.filter((p) => p.kind === 'teacher');
  const pro = T.find((p) => !p.q)!, con = T.filter((p) => !p.q)[1], none = T.find((p) => p.q && !p.ap)!; assert.ok(pro && con && none);
  pro.ap = withAp({ popint: 0.9, genres: 0.85, popview: 0.8, prim: 0.2, film: 0.9, cross: 0.85 }); con.ap = withAp({ popint: 0.1, genres: 0.15, popview: 0.15, prim: 0.9, film: 0.1, cross: 0.15 });
  assert.ok(topicView(pro.ap, 'pop')! > 0.75 && topicView(con.ap, 'pop')! < 0.25);
  const mk = (kind: string, data: Record<string, unknown>) => { const r = propose(m, i, kind, data, null); assert.ok(r, `${kind} ${JSON.stringify(data)}`); return i.proposals[i.proposals.length - 1]; };
  const up = mk('rep', { pop: 0.05 }); assert.deepEqual(genreTopic(up), { t: 'pop', must: true });
  const u = (pr: typeof up, p: P): number => stance(m, i, pr, p, 0, 0);
  assert.ok(u(up, pro) > 0.03, 'a támogató álláspontú igennel szavaz'); assert.ok(u(up, con) < -0.03, 'az elutasító nemmel'); assert.ok(Number.isNaN(u(up, none)), 'akinek nincs ismert álláspontja, nem szavaz');
  // a szavazás lezárása: a nem szavazók külön szerepelnek, és a szükséges támogatás alapjába sem számítanak bele
  up.due = m.day; decide(m, i, up); assert.ok(up.state === 'passed' || up.state === 'failed'); assert.ok(up.unk && up.unk.includes(none.id) && !(none.id in up.roll!)); assert.equal(up.votes![3], up.unk.length);
  assert.equal(up.votes![0] + up.votes![1] + up.votes![2] + up.votes![3]!, Object.keys(up.roll!).length + up.unk.length);
  assert.ok(up.roll![pro.id] === 1 && up.roll![con.id] === -1);
  // a csökkentésnél fordítva
  i.pol.rep.pop = 0.08; const down = mk('rep', { pop: 0.04 }); assert.ok(u(down, pro) < u(down, con));
  // filmzene, műfajközi projektek, új könnyűzenei és filmzenei tanszék: ugyanez az elv
  const film = mk('rep', { film: 0.06 }); assert.ok(u(film, pro) > u(film, con)); assert.ok(Number.isNaN(u(film, none)));
  i.pol.rep.cross = 1; const cross = mk('rep', { cross: 2 }); assert.ok(u(cross, pro) > u(cross, con)); assert.ok(Number.isNaN(u(cross, none)));
  const dp = mk('dept.new', { name: 'Könnyűzenei Tanszék', majors: ['pop'], def: 'pop' }); assert.deepEqual(genreTopic(dp), { t: 'pop', must: true }); assert.ok(u(dp, pro) > u(dp, con) + 0.5); assert.ok(Number.isNaN(u(dp, none)));
  // a játékos saját nevű tanszékjavaslata is műfaji kérdés, ha könnyűzenei vagy filmzenei szakot indít
  assert.deepEqual(genreTopic({ kind: 'dept.new', data: { name: 'Pop Műhely', majors: ['pop'] } }), { t: 'pop', must: true }); assert.equal(genreTopic({ kind: 'dept.new', data: { name: 'Hegedű', majors: ['violin'] } }), null);
  // nem műfaji kérdésben a profil nélküli valós oktató továbbra is szavaz
  const cur = mk('lesson', { lesson: i.pol.lesson + 5 }); assert.equal(genreTopic(cur), null); assert.ok(!Number.isNaN(u(cur, none)));
});

test('a műfaji javaslatokat ismert álláspontú szenátorok terjesztik elő, és a műsorpolitika a szavazásokon keresztül változik', () => {
  const { m } = world('siba', 2026), i = m.insts.siba, r0 = { ...i.pol.rep }; assert.deepEqual(r0, repDefault(2026));
  for (let d = 0; d < 365 * 12; d++) tick(m);
  const G = Object.values(m.insts).flatMap((x) => x.proposals.filter((p) => p.kind === 'rep' || (p.kind === 'dept.new' && genreTopic(p)?.must)).map((p) => [x, p] as const)); assert.ok(G.length >= 5, `műfaji javaslatok: ${G.length}`);
  for (const [x, p] of G) { const by = m.people[p.by ?? '']; if (by && p.kind === 'rep') assert.ok(!by.q || profileOf(by.q), `${x.id}: az előterjesztőnek ismert álláspontja van`); }
  assert.ok(G.some(([, p]) => p.state === 'passed') && G.some(([, p]) => p.state === 'failed'), 'van elfogadott és elutasított műfaji javaslat is');
  for (const x of Object.values(m.insts)) { const R = x.pol.rep; assert.ok(R.pop >= 0 && R.pop <= 0.3 && R.film >= 0 && R.film <= 0.3 && [0, 1, 2].includes(R.cross), x.id); const P = progOf(m, x); assert.ok(Math.abs(P.reduce((a, s) => a + s.share, 0) - 1) < 1e-6, `${x.id}: a műsorszerkezet 100%`); }
  assert.ok((m.stats.cross ?? 0) > 0, 'voltak műfajközi estek');
  // új könnyűzenei vagy filmzenei tanszék csak elfogadott szenátusi javaslattal jöhet létre
  for (const x of Object.values(m.insts)) for (const d of x.depts) if (!d.doc && d.majors.some((k) => k === 'pop' || k === 'film') && (d.id === 'pop' || d.id === 'flm')) assert.ok(m.chron.some((c) => c.inst === x.id && c.text.includes(d.name)) || x.proposals.some((p) => p.kind === 'dept.new' && p.state === 'passed' && p.data.name === d.name), `${x.id}: ${d.name}`);
});

test('a korszak befogadókészsége és a műsorarányok: 1950 előtt nincs könnyűzenei javaslat, a túlzott arány presztízst ront', () => {
  assert.equal(eraShare(1930, 'film'), 0); assert.equal(eraShare(1950, 'pop'), 0); assert.ok(eraShare(2026, 'film') > eraShare(2026, 'pop') && eraShare(2026, 'pop') > 0.04); assert.ok(eraShare(2060, 'pop') > eraShare(2026, 'pop'));
  assert.equal(wantShare(0.2), 0); assert.ok(wantShare(0.9) > wantShare(0.6) && wantShare(1) <= 0.25); assert.deepEqual([wantCross(0.2), wantCross(0.5), wantCross(0.8)], [0, 1, 2]);
  assert.equal(overShare(2026, { pop: 0.01, film: 0.02 }), 0); assert.ok(overShare(2026, { pop: 0.2, film: 0.02 }) > 0.1); assert.ok(overShare(1970, { pop: 0.05, film: 0 }) > overShare(2026, { pop: 0.05, film: 0 }));
  assert.ok(MAJORS.includes('pop') && MAJORS.includes('film')); const pop = DEPTS.find((d) => d.id === 'pop')!, flm = DEPTS.find((d) => d.id === 'flm')!; assert.ok(pop.genre === 'pop' && flm.genre === 'film' && (pop.from ?? 0) >= 1990);
  const { m } = world('lfze', 1925); for (const i of Object.values(m.insts)) { assert.deepEqual(i.pol.rep, { pop: 0, film: 0, cross: 0 }); assert.ok(!i.depts.some((d) => d.majors.some((k) => k === 'pop' || k === 'film'))); }
  const r = aiGenre; for (let k = 0; k < 400; k++) for (const i of Object.values(m.insts)) r(m, i);
  assert.ok(!Object.values(m.insts).some((i) => i.proposals.some((p) => p.kind === 'rep' && (p.data.pop !== undefined || p.data.film !== undefined))), '1925-ben senki sem javasol populáris vagy filmzenei műsorarányt');
});

test('a szimulált elmozdulás elkülönül a dokumentált értéktől: korlátos, nem fordul át, és az ismeretlen ismeretlen marad', () => {
  const doc = withAp({ rep: 0.8, trad: 0.55, hip: 0.3 }), ap = [...doc], mean = new Array(ADIMS.length).fill(0.1);
  for (let y = 2026; y < 2126; y++) driftAp(ap, mean, 0.5, 'x', y, doc);
  assert.ok(Math.abs(ap[AD.rep]! - (0.8 - DRIFT_MAX)) < 1e-9, 'legfeljebb a korlátig mozdul'); assert.ok(ap[AD.trad]! >= 0.5, 'a skála közepén nem lép át'); assert.ok(ap[AD.hip]! >= 0.3 - DRIFT_MAX - 1e-9 && ap[AD.hip]! <= 0.5);
  ADIMS.forEach((d, k) => { if (doc[k] == null) assert.equal(ap[k], null, `${d}: az ismeretlen nem válik ismertté`); });
  assert.deepEqual(doc, withAp({ rep: 0.8, trad: 0.55, hip: 0.3 }), 'a dokumentált érték nem változik');
  // a világban: tíz év után Jacobs szimulált értéke elmozdulhat, a dokumentált becslés és a kutatási adat nem
  const { m, real } = world('juil', 2026), j = real('Q7151535'), d0 = docApOf(j)!, before = JSON.stringify(profileOf('Q7151535')!.p);
  for (let d = 0; d < 365 * 10; d++) tick(m);
  const sh = simShift(j)!; assert.deepEqual(docApOf(j), d0); assert.equal(JSON.stringify(profileOf('Q7151535')!.p), before);
  ADIMS.forEach((_, k) => { if (d0[k] == null) { assert.equal(j.ap![k], null); assert.equal(sh[k], null); } else assert.ok(Math.abs(sh[k]!) <= DRIFT_MAX + 1e-9 && (d0[k]! <= 0.5 || j.ap![k]! >= 0.5)); });
  // régi mentés: a hiányzó műsorpolitika és profil pótlódik, a meglévő nem íródik felül
  const cur = [...j.ap!]; for (const i of Object.values(m.insts)) delete (i.pol as { rep?: unknown }).rep; migrateProfiles(m);
  assert.ok(Object.values(m.insts).every((i) => i.pol.rep && i.pol.rep.pop >= 0)); assert.deepEqual(j.ap, cur);
});

test('a profil a módszerre, a tanszék vonalára és a szakmai együttműködésre is hat', () => {
  // módszer: valós személyhez csak egyértelmű dokumentáció esetén rendel a program saját módszert
  const p = { q: 'Q1', ap: withAp({ hip: 0.75, improv: 0.6 }) } as unknown as P; assert.equal(docMethod(p), 'hip'); p.ap = withAp({ hip: 0.6, improv: 0.9 }); assert.equal(docMethod(p), null, 'a rögtönző előadói gyakorlatból nem következik tanítási módszer'); p.ap = withAp({ hip: DOC_METHOD_MIN - 0.01 }); assert.equal(docMethod(p), null);
  assert.equal(docMethod({ ap: withAp({ hip: 0.9 }) } as unknown as P), null, 'generált szereplő maga választ');
  // a profilból a pedagógiai térbe: csak az ismert dimenziók térítik el a tanszék vonalától
  const line = new Array(10).fill(0.4); assert.deepEqual(apToPos(line, blank()), line); const q = apToPos(line, withAp({ rep: 0.9, improv: 0.1 })); assert.ok(q[PD.canon] > 0.6 && q[PD.creat] < 0.3 && q[PD.intl] === 0.4);
  // szakmai közelség: közös ismert dimenziók nélkül nincs érték (nem 0 és nem semleges)
  assert.equal(affinity(withAp({ rep: 0.8 }), withAp({ hip: 0.2 })), null); assert.equal(affinity(null, withAp({ hip: 0.2 })), null);
  const a = withAp({ rep: 0.8, improv: 0.7, cross: 0.7 }); assert.ok(affinity(a, withAp({ rep: 0.75, improv: 0.7, cross: 0.6 }))! > affinity(a, withAp({ rep: 0.2, improv: 0.2, cross: 0.1 }))!);
  assert.equal(apOf(null), null);
});
