/** Kapcsolati háló: a csomópontok és az élek a játék állapotából következnek, az eredetük jelölt, és két valós személy között nincs kitalált személyes viszony. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { stateHash } from '../src/core/hash.ts';
import { mergeParties, mergeable } from '../src/politics/merge.ts'; import { relate } from '../src/actors/create.ts'; import { relation } from '../src/world/diplomacy.ts';
import { personIn } from '../src/people/seed.ts'; import { recordsUntil } from '../src/people/db.ts'; import { iso } from '../src/core/calendar.ts';
import { rngOf } from '../src/game/context.ts'; import { impose } from '../src/diplomacy/sanctions.ts'; import { openDispute } from '../src/diplomacy/disputes.ts';
import { asAtStart, coVote, type EdgeKind, type Graph, graphOf, kindCounts, KINDS, labelsFor, layout, type Level, LEVEL_KINDS, place, radiusOf, SCOPES, signOf, textW, tiesOf } from '../src/net/graph.ts';
import type { World } from '../src/world/types.ts';

const hun = (seed = 'háló', scenario = 'hu-2026-12'): World => newGame({ seed, mode: 'observer', country: 'HUN', scenario });
const run = (w: World, days: number): World => { const end = w.day + days; while (w.day < end) tick(w); return w; };
const all = (w: World, lv: Level, scope?: string, lone = true): Graph => graphOf(w, lv, { scope, kinds: LEVEL_KINDS[lv], lone });
const node = (g: Graph, id: string) => g.nodes.find((n) => n.id === id);
/** szerkezeti épség: minden él létező csomópontok között fut, nincs hurok, nincs ismétlés, az érték a fajtának megfelelő tartományban van */
function sound(g: Graph): void {
  const ids = new Set(g.nodes.map((n) => n.id)), seen = new Set<string>(); assert.equal(ids.size, g.nodes.length, 'ismétlődő csomópont');
  for (const e of g.edges) {
    assert.ok(ids.has(e.a) && ids.has(e.b), `árva él: ${e.a} – ${e.b} (${e.kind})`); assert.notEqual(e.a, e.b);
    const k = `${e.a < e.b ? e.a + '|' + e.b : e.b + '|' + e.a}:${e.kind}`; assert.ok(!seen.has(k) || KINDS[e.kind].dir, `ismétlődő él: ${k}`); seen.add(k);
    assert.ok(Number.isFinite(e.v) && e.v >= -1 && e.v <= 1, `érték: ${e.v}`); if (KINDS[e.kind].fam !== 'sign') assert.ok(e.v > 0); assert.ok(e.why.length > 0); assert.ok(LEVEL_KINDS[g.level].includes(e.kind));
  }
  for (const n of g.nodes) { assert.ok(n.size > 0 && n.size <= 1, `méret: ${n.size}`); assert.ok(n.label.length > 0); }
}

test('a háló mindhárom szinten és minden nézetben ép, és az állapotot nem módosítja', () => {
  const w = run(hun(), 400), h0 = stateHash(w);
  for (const lv of ['ppl', 'party', 'world'] as Level[]) for (const [sc] of SCOPES[lv]) { const g = all(w, lv, sc); sound(g); assert.ok(g.nodes.length > 0 && g.nodes.length <= 110, `${lv}/${sc}: ${g.nodes.length} csomópont`); assert.equal(g.level, lv); }
  assert.equal(stateHash(w), h0, 'a háló számítása nem írhat az állapotba');
  assert.deepEqual(all(w, 'ppl'), all(w, 'ppl'), 'azonos állapotból azonos háló');
});

test('két valós személy között a háló csak szerkezeti kapcsolatot mutat, személyes viszonyt nem', () => {
  for (const [seed, sc, days] of [['háló', 'hu-2026-12', 900], ['háló2', 'hu-2018-05', 500], ['háló3', 'hu-2002-05', 300]] as [string, string, number][]) {
    const w = run(hun(seed, sc), days), n = w.nation, real = Object.values(n.actors).filter((a) => a.q && a.active);
    assert.ok(real.length >= 10, `${sc}: van elég valós szereplő`);
    // a játék tárolt viszonyértékei között bőven van valós–valós pár: ezek egyike sem kerülhet a hálóba
    let stored = 0; for (const a of real) for (const b of real) if (a !== b && a.rel[b.id] !== undefined) stored++;
    for (const scope of ['core', 'all']) {
      const g = all(w, 'ppl', scope);
      for (const e of g.edges) if (e.kind === 'rapport' || e.kind === 'you') assert.ok(!(node(g, e.a)!.real && node(g, e.b)!.real), `${sc}: személyes viszony két valós személy között: ${node(g, e.a)!.label} – ${node(g, e.b)!.label}`);
      for (const e of g.edges) if (e.kind === 'rapport' && (node(g, e.a)!.real || node(g, e.b)!.real)) assert.ok(!/emlék/.test(e.why), 'valós személyt érintő élnél nincs játékbeli emlék idézve');
    }
    if (sc === 'hu-2026-12') assert.ok(stored > 0, 'a próba csak akkor ér valamit, ha a játék tárol valós–valós viszonyt');
  }
});

test('személyes viszony csak rögzített értékből lesz, és az előjele a viszonyt követi', () => {
  const w = hun(), n = w.nation, act = Object.values(n.actors).filter((a) => a.active), real = act.filter((a) => a.q), fict = act.filter((a) => !a.q);
  assert.ok(real.length >= 2 && fict.length >= 2);
  const [F, G] = fict, [R, S] = real; for (const a of act) a.rel = {};
  assert.equal(all(w, 'ppl', 'all').edges.filter((e) => e.kind === 'rapport').length, 0, 'tárolt érték nélkül nincs személyes viszony (a jellemből számolt alapérték nem él)');
  F.rel[R.id] = 70; R.rel[F.id] = 50; F.rel[G.id] = -64; G.rel[F.id] = -40; R.rel[S.id] = 90; S.rel[R.id] = 90; G.mem.push({ day: w.day, kind: 'lekezelt', who: F.id, v: -0.5, w: 1 });
  const g = all(w, 'ppl', 'all'), rap = g.edges.filter((e) => e.kind === 'rapport'), pair = (x: string, y: string) => rap.find((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x));
  assert.ok(Math.abs(pair(F.id, R.id)!.v - 0.6) < 1e-9); assert.equal(signOf(pair(F.id, R.id)!), 1); assert.ok(!pair(F.id, R.id)!.doc, 'a viszony a szimuláció eredménye');
  assert.ok(Math.abs(pair(F.id, G.id)!.v + 0.52) < 1e-9); assert.equal(signOf(pair(F.id, G.id)!), -1); assert.match(pair(F.id, G.id)!.why, /lekezelt/, 'két kitalált szereplőnél a legutóbbi közös emlék is látszik');
  assert.equal(pair(R.id, S.id), undefined, 'két valós személy között akkor sincs él, ha a játék 90-es viszonyt tárol');
  assert.equal(rap.length, 2);
});

test('eredet: a kezdőnapi párt- és kormánytagság dokumentált, a játékban alakult kormány és párt már nem', () => {
  const w = hun(), n = w.nation, g0 = all(w, 'ppl', 'all');
  for (const e of g0.edges) if (e.kind === 'member' || e.kind === 'lead') assert.equal(!!e.doc, !!node(g0, e.a)!.real, `${node(g0, e.a)!.label}: a valós személy párttagsága dokumentált, a kitalálté nem`);
  const gov0 = g0.edges.filter((e) => e.kind === 'gov'); assert.ok(gov0.length >= 8, 'a kezdőnapi kormány tagjai a kormányfőhöz kötődnek');
  for (const e of gov0) assert.equal(!!e.doc, !!(node(g0, e.a)!.real && node(g0, e.b)!.real));
  assert.ok(gov0.some((e) => e.doc), 'a kezdőnapon hivatalban lévő, dokumentált kormány');
  // a játékban alakult kormány: ugyanazok a személyek, de a kapcsolat már a szimuláció eredménye
  n.government!.since = w.start + 30; for (const m of n.government!.ministers) m.since = w.start + 30;
  for (const e of all(w, 'ppl', 'all').edges) if (e.kind === 'gov') assert.ok(!e.doc, 'a kezdőnap után alakult kormány tagsága szimuláció');
  // pártegyesülés: az egyesült párt és a tagsága a szimuláció terméke, akkor is, ha a politikus valós személy
  const w2 = newGame({ seed: 'háló-egy', mode: 'sandbox', country: 'HUN', scenario: 'hu-2018-05', character: { name: 'Próba Klára', sex: 1, age: 41, focus: 'orator', issue: 'health' }, party: { id: 'MSZP' } });
  const opp = mergeable(w2.nation).filter((p) => !w2.nation.government?.parties.includes(p.id)).map((p) => p.id).slice(0, 3); assert.ok(opp.length >= 2);
  const before = all(w2, 'ppl', 'all'); assert.ok(before.edges.some((e) => e.kind === 'member' && e.doc && e.b === 'p:' + opp[1]));
  const r = mergeParties(w2, { ids: opp }); assert.ok(r.ok, r.text);
  const P = w2.nation.parties.find((p) => p.active && w2.nation.parties.some((q) => q.into === p.id))!; assert.ok(P && !asAtStart(w2, P));
  const after = all(w2, 'ppl', 'all'), mem = after.edges.filter((e) => (e.kind === 'member' || e.kind === 'lead') && e.b === 'p:' + P.id);
  assert.ok(mem.length > 0 && mem.every((e) => !e.doc), 'az egyesült párt tagsága nem dokumentált tény'); assert.equal(node(after, 'p:' + P.id)!.real, false);
  const pg = all(w2, 'party', 'now'), line = pg.edges.filter((e) => e.kind === 'line'); assert.equal(line.length, opp.length - 1, 'minden beolvadt pártból nyíl vezet az egyesült pártba');
  for (const e of line) { assert.equal(e.b, 'p:' + P.id); assert.ok(node(pg, e.a)!.gone && !e.doc); assert.match(e.why, /beolvadt/); }
});

test('dokumentált kormányzati kapcsolat: csak forrásból ismert, tartós átfedésből; pár napos átadási időszakból nem', () => {
  const w = hun(), n = w.nation, g = all(w, 'ppl', 'all'), past = g.edges.filter((e) => e.kind === 'past'), d0 = iso(w.start);
  assert.ok(past.length >= 3, `van dokumentált kormányzati kapcsolat (${past.length})`);
  const recs = (id: string) => recordsUntil(personIn(w.scenario, n.actors[id].q)!, d0), days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 864e5;
  for (const e of past) {
    assert.ok(e.doc && node(g, e.a)!.real && node(g, e.b)!.real, 'csak valós személyek között, dokumentáltként');
    const pm = recs(e.a).filter((r) => r[0] === 'pm'), min = recs(e.b).filter((r) => r[0] === 'min' || r[0] === 'dpm'); let best = 0;
    for (const p of pm) for (const m of min) { const a0 = p[1] > m[1] ? p[1] : m[1], a1 = [p[2] ?? d0, m[2] ?? d0, d0].sort()[0]; best = Math.max(best, days(a0, a1)); }
    assert.ok(best >= 60, `${node(g, e.a)!.label} – ${node(g, e.b)!.label}: ${Math.round(best)} nap átfedés`); assert.match(e.why, /miniszterelnöksége idején/);
    assert.ok(!g.edges.some((x) => x.kind === 'gov' && x.a === e.a && x.b === e.b), 'aki most is a kabinet tagja, annál a jelenlegi kormánytagság látszik');
  }
  // az előző kormány minisztere néhány napig még hivatalban volt az új kormányfő kinevezése után: ez nem közös kormányzás
  const pmNow = n.government!.pm, pmRec = recs(pmNow).find((r) => r[0] === 'pm')!; let handover = 0;
  for (const a of Object.values(n.actors)) { if (!a.q || !a.active || a.id === pmNow) continue; for (const m of recs(a.id)) if ((m[0] === 'min' || m[0] === 'dpm') && m[2] && m[2] > pmRec[1] && days(pmRec[1], m[2]) < 60 && m[1] < pmRec[1]) { handover++; assert.ok(!past.some((e) => e.a === pmNow && e.b === a.id), `${a.name} nem volt ${n.actors[pmNow].name} minisztere`); } }
  assert.ok(handover > 0, 'a próba akkor ér valamit, ha az adatbázisban van ilyen átadási átfedés');
  // történelmi kezdőponton a kezdőnap utáni tisztség nem szivároghat be
  const h = hun('háló-t', 'hu-2002-05'), hg = all(h, 'ppl', 'all'), hd = iso(h.start);
  for (const e of hg.edges) if (e.kind === 'past') { const m = /(\d{4})(?:–(\d{4}))?(?:-ben| között| óta)/.exec(e.why); assert.ok(m && +m[1] <= +hd.slice(0, 4) && (!m[2] || +m[2] <= +hd.slice(0, 4)), `2002-es kezdésnél későbbi év: ${e.why}`); }
});

test('saját karakter: a „viszony hozzád” élek az adatlapon látható értéket mutatják, és csak a játékos csomópontjához futnak', () => {
  const w = newGame({ seed: 'háló-én', mode: 'real', country: 'HUN', character: { name: 'Próba Klára', sex: 1, age: 41, focus: 'expert', issue: 'health' }, party: { id: 'TISZA' } }), n = w.nation, me = n.actors[w.player!.actor];
  const others = Object.values(n.actors).filter((a) => a.active && a.id !== me.id); others[0].rel[me.id] = 80; others[1].rel[me.id] = -70;
  for (const scope of ['core', 'me']) {
    const g = all(w, 'ppl', scope), you = g.edges.filter((e) => e.kind === 'you'); sound(g); assert.ok(node(g, me.id)?.you, `${scope}: a játékos a hálóban van`);
    assert.ok(you.length >= (scope === 'me' ? 2 : 0)); for (const e of you) { assert.equal(e.b, me.id); assert.ok(Math.abs(e.v * 100 - relate(n.actors[e.a], me)) < 1e-6); assert.ok(!e.doc); assert.ok(!g.edges.some((x) => x.kind === 'rapport' && (x.a === me.id || x.b === me.id)), 'a játékoshoz fűződő viszony nem jelenik meg kétszer'); }
  }
  const mine = all(w, 'ppl', 'me'); assert.ok(mine.edges.some((e) => e.kind === 'you' && e.a === others[0].id && e.v > 0) && mine.edges.some((e) => e.kind === 'you' && e.a === others[1].id && e.v < 0));
  // megfigyelő módban nincs saját karakter: a nézet az alapértelmezettre esik vissza
  const o = hun(); assert.equal(graphOf(o, 'ppl', { scope: 'me' }).scope, 'core'); assert.ok(!all(o, 'ppl').nodes.some((x) => x.you));
});

test('pártok hálója: koalíció, pártközi viszony, szavazási egyezés', () => {
  const w = run(newGame({ seed: 'háló-de', mode: 'observer', country: 'DEU' }), 500), n = w.nation, g = all(w, 'party', 'now'); sound(g);
  const active = n.parties.filter((p) => p.active); assert.equal(g.nodes.filter((x) => !x.gone).length, active.length); assert.ok(active.length >= 4);
  const gp = n.government?.parties ?? [], coal = g.edges.filter((e) => e.kind === 'coal'); assert.equal(coal.length, (gp.length * (gp.length - 1)) / 2);
  for (const x of g.nodes) assert.equal(!!x.gov, gp.includes(x.ref));
  for (const e of g.edges) if (e.kind === 'prel') { const A = n.parties.find((p) => 'p:' + p.id === e.a)!, B = n.parties.find((p) => 'p:' + p.id === e.b)!; assert.ok(Math.abs(e.v * 100 - ((A.relations[B.id] ?? 0) + (B.relations[A.id] ?? 0)) / 2) < 1e-6); assert.ok(!e.doc, 'a pártközi viszony játékparaméter'); }
  const votes = g.edges.filter((e) => e.kind === 'vote'); assert.ok(votes.length > 0, 'másfél év szavazásaiból van egyezési adat');
  for (const e of votes) { const [same, tot] = coVote(w, e.a.slice(2), e.b.slice(2)); assert.ok(tot >= 5 && same <= tot); assert.ok(Math.abs(e.v - ((2 * same) / tot - 1)) < 1e-9); assert.match(e.why, new RegExp(`${tot} szavazásból ${same}`)); }
  if (gp.length >= 2) { const [same, tot] = coVote(w, gp[0], gp[1]); assert.ok(tot === 0 || same / tot > 0.7, `a koalíciós partnerek többnyire együtt szavaznak (${same}/${tot})`); }
  const big = [...g.nodes].sort((a, b) => b.size - a.size)[0], seats = (id: string) => n.mps.filter((m) => m.party === id).length; assert.equal(seats(big.ref), Math.max(...active.map((p) => seats(p.id))), 'a legnagyobb kör a legnagyobb frakció');
});

test('országok hálója: szervezetek csomópontként, szankció iránnyal, vita és háború szembenállásként', () => {
  const w = hun(), f = w.focus, C = w.countries;
  const ego = all(w, 'world', 'ego'); sound(ego); assert.ok(node(ego, 'c:' + f)?.you); for (const id of ['USA', 'CHN', 'RUS', 'GBR', 'FRA']) assert.ok(node(ego, 'c:' + id), `${id} az országunk környezetében`);
  assert.equal(ego.nodes.filter((n) => n.you).length, 1);
  for (const e of ego.edges) if (e.kind === 'org') { assert.ok(e.b.startsWith('o:') && C[e.a.slice(2)].orgs.includes(e.b.slice(2)), 'a tagsági él valódi tagságot jelöl'); assert.ok(e.doc, 'a kezdőnapi tagság dokumentált'); }
  for (const h of ego.nodes.filter((n) => n.kind === 'org')) assert.ok(ego.edges.filter((e) => e.b === h.id && e.kind === 'org').length >= 2, 'szervezet csak akkor csomópont, ha legalább két tagja a hálóban van');
  for (const n of ego.nodes) if (n.kind === 'country' && !n.you) assert.ok(Math.abs(n.rel! - relation(w, f, n.ref)) < 1e-9);
  for (const e of ego.edges) if (e.kind === 'crel') { const a = e.a.slice(2), b = e.b.slice(2), v = relation(w, a, b); assert.ok(Math.abs(e.v * 100 - Math.max(-100, Math.min(100, v))) < 1e-6); assert.ok(!e.doc); if (a !== f && b !== f && v > 0) assert.ok(![...ego.nodes].some((h) => h.kind === 'org' && C[a].orgs.includes(h.ref) && C[b].orgs.includes(h.ref)), 'közös szervezet tagjai között a jó viszony nem külön él'); }
  // a dokumentált orosz szankciók: az Európai Unió csomópontjától a célországig, iránnyal
  const eu = all(w, 'world', 'eu'); sound(eu); const euIds = Object.values(C).filter((c) => c.orgs.includes('EU')).map((c) => c.id); for (const id of euIds) assert.ok(node(eu, 'c:' + id), `${id} az uniós nézetben`);
  // csatlakozási folyamat: a nem tag jelölt az Unió csomópontjához kötődik, a lépcső és az eredet az állapotból jön
  const cands = Object.entries(w.intl!.eu.cand).filter(([id, x]) => x.st < 3 && !C[id].orgs.includes('EU')); assert.ok(cands.length >= 5, 'a kezdőnapon vannak dokumentált jelöltek');
  for (const [id, x] of cands) { const e = eu.edges.find((e) => e.kind === 'cand' && e.a === 'c:' + id)!; assert.ok(e && e.b === 'o:EU', `${id}: csatlakozási él`); assert.equal(!!e.doc, !!x.doc && !x.u); assert.match(e.why, /kérelmező|tagjelölt|tárgyalásokat/); assert.ok(!eu.edges.some((o) => o.kind === 'org' && o.a === e.a && o.b === 'o:EU'), 'a jelölt nem tag'); }
  assert.equal(eu.edges.filter((e) => e.kind === 'cand').length, cands.length);
  const shown = graphOf(w, 'world', { scope: 'eu' }); for (const [id] of cands) assert.ok(node(shown, 'c:' + id), `${id} az alapnézetben is látszik`);
  const live = w.intl!.sanctions.filter((s) => !s.ended), hot = all(w, 'world', 'hot'); sound(hot); assert.ok(live.length > 0);
  for (const g of [ego, hot]) for (const e of g.edges) if (e.kind === 'sanc') { const s = live.find((x) => (x.by === 'EU' ? 'o:EU' : 'c:' + x.by) === e.a && 'c:' + x.on === e.b)!; assert.ok(s, 'a szankció éle érvényben lévő rendszert jelöl'); assert.equal(!!e.doc, !!s.doc); assert.ok(e.v < 0 && signOf(e) === -1); }
  assert.ok(hot.edges.some((e) => e.kind === 'sanc' && e.doc), 'a feszültséggócok között ott a dokumentált szankció');
  for (const x of w.wars.filter((x) => x.intensity > 0)) assert.ok(hot.edges.some((e) => e.kind === 'war' && e.a === 'c:' + x.a && e.b === 'c:' + x.b && e.doc === (x.since <= w.start)), 'a folyamatban lévő háború a feszültséggócok között látszik');
  // a játékban keletkezett szankció és vita: szimuláció
  const tgt = Object.values(C).find((c) => c.id !== f && !c.orgs.includes('EU') && !live.some((s) => s.on === c.id) && node(ego, 'c:' + c.id))!; impose(w, { by: f, on: tgt.id, lvl: 2, why: 'dispute' });
  const d = openDispute(w, f, ego.nodes.find((n) => n.kind === 'country' && !n.you && n.ref !== tgt.id)!.ref, { v: 0.5, topic: 'kereskedelem', what: 'a védővámok' }, rngOf(w, 'háló-teszt')); assert.ok(d);
  const g2 = all(w, 'world', 'ego'), s2 = g2.edges.find((e) => e.kind === 'sanc' && e.a === 'c:' + f && e.b === 'c:' + tgt.id)!; assert.ok(s2 && !s2.doc && Math.abs(s2.v + 2 / 3) < 1e-9);
  const d2 = g2.edges.find((e) => e.kind === 'disp' && [e.a, e.b].includes('c:' + f) && [e.a, e.b].includes('c:' + d!.b))!; assert.ok(d2 && !d2.doc && signOf(d2) === -1);
});

test('szűrés: a kikapcsolt kapcsolatfajta eltűnik, a kapcsolat nélküli szereplő alapból nem látszik, a számlálók a teljes hálóból jönnek', () => {
  const w = run(hun(), 200), full = all(w, 'ppl', 'core'), cnt = kindCounts(w, 'ppl', 'core');
  for (const k of LEVEL_KINDS.ppl) assert.equal(cnt[k] ?? 0, full.edges.filter((e) => e.kind === k).length);
  const def = graphOf(w, 'ppl'), defKinds = LEVEL_KINDS.ppl.filter((k) => KINDS[k].def); assert.deepEqual([...new Set(def.edges.map((e) => e.kind))].sort(), [...new Set(full.edges.filter((e) => defKinds.includes(e.kind)).map((e) => e.kind))].sort());
  const used = new Set(def.edges.flatMap((e) => [e.a, e.b])); for (const n of def.nodes) if (n.kind === 'person') assert.ok(used.has(n.id), `${n.label}: kapcsolat nélkül nem látszik`);
  assert.ok(full.nodes.length > def.nodes.length, 'van, akit a szűrés elrejt');
  const only = graphOf(w, 'ppl', { kinds: ['gov'] as EdgeKind[] }); assert.ok(only.edges.length > 0 && only.edges.every((e) => e.kind === 'gov')); assert.ok(only.nodes.filter((n) => n.kind === 'person').every((n) => only.edges.some((e) => e.a === n.id || e.b === n.id)));
  const none = graphOf(w, 'ppl', { kinds: [] }); assert.equal(none.edges.length, 0); assert.ok(none.nodes.every((n) => n.kind === 'party'), 'kapcsolat nélkül csak a pártok maradnak');
  const ties = tiesOf(full, 'p:FIDESZ'); assert.ok(ties.length > 0 && ties.every((t) => t.e.a === 'p:FIDESZ' || t.e.b === 'p:FIDESZ')); for (let i = 1; i < ties.length; i++) assert.ok(Math.abs(ties[i - 1].e.v) >= Math.abs(ties[i].e.v));
  assert.equal(graphOf(w, 'world', { scope: 'nincs ilyen' }).scope, 'ego');
});

test('elrendezés: megismételhető, a képen belül marad, a csomópontok és a feliratok nem takarják egymást', () => {
  const w = run(hun(), 300);
  for (const [lv, sc] of [['ppl', 'core'], ['ppl', 'all'], ['world', 'ego'], ['world', 'eu'], ['party', 'now']] as [Level, string][]) {
    const g = graphOf(w, lv, { scope: sc }), pos = layout(g); assert.deepEqual(layout(g), pos, `${lv}/${sc}: azonos hálóból azonos elrendezés`);
    for (const n of g.nodes) { const p = pos[n.id]; assert.ok(p && p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1); }
    for (const [W, H, narrow] of [[724, 806, false], [390, 330, true]] as [number, number, boolean][]) {
      if (narrow && g.nodes.length > 45) continue; // telefonon a szűkebb nézet az alapértelmezett; a zsúfolt nézethez nagyítás tartozik
      const pad: [number, number, number, number] = narrow ? [26, 66, 26, 42] : [56, 84, 64, 122], P = place(g, pos, W, H, { narrow, pad });
      for (const n of g.nodes) { const p = P[n.id]; assert.equal(p.r, radiusOf(n, narrow)); assert.ok(p.x - p.r >= pad[0] - 0.6 && p.x + p.r <= W - pad[2] + 0.6 && p.y - p.r >= pad[1] - 0.6 && p.y + p.r <= H - pad[3] + 0.6, `${lv}/${sc} ${W}×${H}: ${n.label} a kereten kívül (${p.x}, ${p.y})`); }
      let over = 0; for (let i = 0; i < g.nodes.length; i++) for (let j = i + 1; j < g.nodes.length; j++) { const a = P[g.nodes[i].id], b = P[g.nodes[j].id]; if (Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 0.5) over++; }
      assert.equal(over, 0, `${lv}/${sc} ${W}×${H}: egymást takaró csomópontok`);
      const L = labelsFor(g, P, W, H, { maxW: narrow ? 110 : 150 }); assert.ok(L.length >= Math.min(g.nodes.length, narrow ? 6 : 12), `${lv}/${sc} ${W}×${H}: csak ${L.length} felirat fért ki`);
      for (let i = 0; i < L.length; i++) {
        const a = L[i]; assert.ok(a.x >= 2 && a.y >= 2 && a.x + a.w <= W - 2 && a.y + a.h <= H - 2, 'a felirat a képen belül van');
        for (let j = i + 1; j < L.length; j++) { const b = L[j]; assert.ok(!(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y), `két felirat fedi egymást: ${a.text} / ${b.text}`); }
        for (const n of g.nodes) { const p = P[n.id]; assert.ok(!(a.x < p.x + p.r - 1 && a.x + a.w > p.x - p.r + 1 && a.y < p.y + p.r - 1 && a.y + a.h > p.y - p.r + 1), `felirat csomóponton: ${a.text} / ${n.label}`); }
      }
      const box: [number, number, number, number] = [0, 0, Math.round(W * 0.5), pad[1] - 14]; for (const l of labelsFor(g, P, W, H, { maxW: narrow ? 110 : 150, avoid: [box] })) assert.ok(!(l.x < box[2] && l.x + l.w > box[0] && l.y < box[3] && l.y + l.h > box[1]), `felirat a címdoboz helyén: ${l.text}`);
      // nagyítva a távolságok nőnek, a csomópontok mérete nem
      const Z = place(g, pos, W, H, { narrow, pad, k: 2.5 }); for (const n of g.nodes) assert.equal(Z[n.id].r, P[n.id].r);
    }
  }
  assert.ok(textW('SSW') > textW('ill') * 2.5 && textW('Magyar Péter') > 60 && textW('Magyar Péter') < 90, 'a széles betűk több helyet kapnak');
  // a szerkezet kis változása után az elrendezés alig mozdul: a korábbi helyekről indul
  const g = graphOf(w, 'ppl', { scope: 'core' }), p0 = layout(g), g2 = { ...g, edges: g.edges.slice(0, -1) }, p1 = layout(g2, p0); let move = 0; for (const n of g2.nodes) move += Math.hypot(p1[n.id][0] - p0[n.id][0], p1[n.id][1] - p0[n.id][1]);
  assert.ok(move / g2.nodes.length < 0.08, `átlagos elmozdulás: ${(move / g2.nodes.length).toFixed(3)}`);
});

test('régi mentés: nemzetközi állapot és krónika nélkül is elkészül a háló', () => {
  const w = hun(); delete (w as Partial<World>).intl; delete w.nation.chron;
  for (const lv of ['ppl', 'party', 'world'] as Level[]) for (const [sc] of SCOPES[lv]) sound(all(w, lv, sc));
  assert.ok(all(w, 'world', 'ego').edges.some((e) => e.kind === 'org'));
});
