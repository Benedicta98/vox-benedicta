/**
 * A megjelenítő réteg (src/usa/view.ts): minden kiadott függvény olvasó (mélyen befagyasztott világon is fut), minden érték jelölt, valós személyről nincs szimulált jellemző,
 * a gyorsítótár a lépés és a betöltés után friss képet ad, és a hívások nem hatnak a szimulációra.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { initUs, usExec, usLoad } from '../src/usa/index.ts';
import { labRun, labStep } from '../src/usa/lab.ts';
import { badIn, setStrict } from '../src/usa/guard.ts';
import { realNameIn } from '../src/usa/realkeys.ts';
import * as D from '../src/usa/data.ts';
import { isReal, nameOf, stored } from '../src/usa/people.ts';
import { officesOf, vacate } from '../src/usa/seats.ts';
import * as V from '../src/usa/view.ts';
import { lean } from '../src/usa/voters.ts';
import { ruleInfo } from '../src/usa/rules.ts';
import { stOf } from '../src/usa/office.ts';

setStrict(true);
const copy = (w: World): World => { const c = JSON.parse(JSON.stringify(w)) as World; usLoad(c); return c; };
/** Ugyanaz a világ a kezdőnapon, az első félidős kampányban (valós hivatalban lévők versenyeivel), a negyedik és a tizenkettedik év után. */
const W = ((): { y: number; w: World }[] => {
  const w = newGame({ seed: 'nézet-1', mode: 'observer', country: 'HUN' }); initUs(w); const o = [{ y: 0, w: copy(w) }];
  labRun(w, 1.75); o.push({ y: 1.75, w: copy(w) }); labRun(w, 2.25); o.push({ y: 4, w: copy(w) }); labRun(w, 8); o.push({ y: 12, w: copy(w) }); return o;
})();
const at = (y: number): World => W.find((x) => x.y === y)!.w;
const each = (f: (w: World, y: number) => void): void => { for (const x of W) f(x.w, x.y); };
function freeze(x: unknown): void { if (!x || typeof x !== 'object' || Object.isFrozen(x)) return; Object.freeze(x); for (const k of Object.keys(x)) freeze((x as Record<string, unknown>)[k]); }
const sum = (a: readonly { n: number }[]): number => a.reduce((s, x) => s + x.n, 0);

/** Minden kiadott függvény jellemző hívásai egy világon; a kulcs a függvény neve. */
function calls(w: World): Record<string, () => unknown[]> {
  const us = w.us!, all = <T, R>(a: readonly T[], f: (x: T) => R): R[] => a.map(f), st = [0, 4, 8, 27, 43, 51, 54], units = ['us', 'st:4', 'st:54', 'cty:205', 'cty:3170', 'cd:TX-7', 'cd:WY-1', 'su:OH-3', 'sl:NH-390', 'su:NE-4', 'pl:0', 'pl:900', 'pl:3900', 'sd:3', 'cd:TX-99', 'st:77', 'badarság'];
  const dc = us.loc.city.findIndex((c) => c.al), people = [us.fed.pres.h, us.fed.vp.h, us.fed.sen[1].h, us.fed.hou[3].h, us.fed.sc.j[4].h, us.st[5].off.G.h, us.fed.lead.spk, '', '?', 'f999999', 'rnincs', '~hibás'];
  const lat = V.officials(w, { k: 'SL', st: 5, n: 400 }).rows.find((r) => r.h.lat)?.h.id; if (lat) people.push(lat);
  const code = us.fed.com[0].k, m = [...us.fed.msr, ...us.fed.done];
  return {
    sourceInfo: () => all(D.sources().slice(0, 5), (s) => V.sourceInfo(s.id)), refresh: () => [V.refresh(w)], partyTag: () => all([...us.par.map((p) => p.id), '', '~', '?', 'nincs'], (p) => V.partyTag(us, p)), personRef: () => all(people.filter((p) => p !== '~hibás'), (p) => V.personRef(us, p)), stateName: () => all(st, V.stateName),
    titleOf: () => all(['P', 'VP', 'C:DOS', 'J:0', 'J:3', 'H:TX-7', 'H:WY-1', 'D:PR', 'D:DC', 'S:OH-3', 'G:TX', 'G:DC', 'LG:TX', 'AG:TX', 'SS:TX', 'TR:TX', 'AU:TX', 'SP:GA', 'SU:NE-3', 'SU:DC-1', 'SL:NH-390', 'CE:205', 'SH:600', 'DA:600', 'CB:205-1', 'M:5', 'CC:5-2', 'SB:3-1', 'B:cong', 'B:leg:TX', 'X:1'], (of) => V.titleOf(us, of)),
    unitKey: () => all([0, 5, 300], (i) => [V.unitKey(w, 'cd', i), V.unitKey(w, 'su', i), V.unitKey(w, 'sl', i), V.unitKey(w, 'cty', i), V.unitKey(w, 'us', i)]), unitRef: () => all(units, (u) => V.unitRef(w, u)), unitsAt: () => all([0, 5000, D.pieceCount() - 1, -1], (p) => V.unitsAt(w, p)), districtShapes: () => all(st, (s) => all(['cur', 'nx', 'run'] as const, (p) => V.districtShapes(w, s, p))), unitRings: () => all(units, (u) => V.unitRings(w, u)),
    officeBrief: () => all(['P', 'S:OH-3', 'SL:CO-0', 'CE:205', 'CB:205-0', 'M:900', 'CC:3-1', 'SB:3-1', 'H:TX-99', 'TR:TX'], (of) => V.officeBrief(us, of)), officeRow: () => all(['P', 'S:OH-3', 'H:TX-7', 'G:TX', 'G:MS', 'SL:CO-0', 'M:5', 'SH:600', 'J:2', 'C:DOS'], (of) => V.officeRow(w, of)), offices: () => V.offices(w, V.citySheet(w, 3)!.council!.seats),
    metrics: () => V.metrics(), presYears: () => V.presYears(us), houseUnit: () => all([0, 434, 999], (i) => V.houseUnit(us, i)),
    layer: () => { const o: unknown[] = []; for (const x of V.metrics()) for (const lv of x.lv) o.push(V.layer(w, lv, x.k, lv === 'st' ? undefined : 43)); o.push(V.layer(w, 'cty', 'pres', undefined, { year: 2016 }), V.layer(w, 'st', 'pres', undefined, { year: 1984 }), V.layer(w, 'st', 'support', undefined, { party: 'USA-L' }), V.layer(w, 'st', 'pol', undefined, { dom: 7 }), V.layer(w, 'st', 'nincs'), V.layer(w, 'cd', 'gov')); return o; },
    unitSheet: () => all(units, (u) => V.unitSheet(w, u)), ruleList: () => [V.ruleList(w, -1), V.ruleList(w, 5), V.ruleList(w, 54, { diff: true }), V.ruleList(w, 99)], ruleDiffs: () => V.ruleDiffs(w),
    chamberBody: () => [V.chamberBody(w, 'H'), V.chamberBody(w, 'S')], committeeSheet: () => [V.committeeSheet(w, code), V.committeeSheet(w, 'XX00')], committeeList: () => V.committeeList(w), measures: () => [V.measures(w), V.measures(w, { done: true }), V.measures(w, { done: true, k: 'law', dom: 2, party: 'USA-0', n: 3 })], measureSheet: () => all([m[0]?.id ?? 'm0', 'nincs'], (id) => V.measureSheet(w, id)), congress: () => [V.congress(w)],
    presidency: () => [V.presidency(w)], federalPolicy: () => V.federalPolicy(w), budget: () => [V.budget(w)], court: () => [V.court(w)], fedState: () => [V.fedState(w)], impeachment: () => [V.impeachment(w)],
    stateChamber: () => all(st, (s) => [V.stateChamber(w, s, 'U'), V.stateChamber(w, s, 'L')]), stateList: () => V.stateList(w), ballots: () => [V.ballots(w), V.ballots(w, 4)], stateSheet: () => all([...st, 99], (s) => V.stateSheet(w, s)),
    localRefs: () => [V.localRefs(w), V.localRefs(w, 'st:4')], countySheet: () => all([205, 600, 3170, 9999], (i) => V.countySheet(w, i)), citySheet: () => all([0, dc, 5, 900, 3900, 99999], (i) => V.citySheet(w, i)), schoolSheet: () => all([0, 3, 9999], (i) => V.schoolSheet(w, i)), localList: () => [V.localList(w, 'cty', 43), V.localList(w, 'pl', 43), V.localList(w, 'pl'), V.localList(w, 'sd', 43)], searchUnits: () => [V.searchUnits('spring'), V.searchUnits('kali'), V.searchUnits('x')],
    calendar: () => [V.calendar(w), V.calendar(w, { lv: 'S', st: 4, n: 5 })], nextElections: () => [V.nextElections(w), ...all(units.slice(0, 14), (u) => V.nextElections(w, u))], races: () => [V.races(w), V.races(w, { lv: 'S', close: 0.1 })], raceSheet: () => all([us.el.races[0]?.id ?? '', 'nincs'], (id) => V.raceSheet(w, id)), nominations: () => V.nominations(w), electoralCollege: () => [V.electoralCollege(w)], collegeHistory: () => all([1824, 2000, 2024, 2025], V.collegeHistory), ecHistoryYears: () => V.ecHistoryYears(),
    results: () => [V.results(w), V.results(w, { flip: true, lv: 'F', n: 5 })], cycles: () => [V.cycles(w)], cycleSheet: () => all([2028, 2030, 1999], (y) => V.cycleSheet(w, y)), documented2026: () => [V.documented2026()], docRaceYears: () => V.docRaceYears(), documentedRaces: () => [V.documentedRaces(2024), V.documentedRaces(2018, 4), V.documentedRaces(1990)],
    parties: () => V.parties(w), partySheet: () => all([...us.par.map((p) => p.id), 'nincs'], (p) => V.partySheet(w, p)), partySystem: () => [V.partySystem(w)], entryText: () => us.log.e.map((e) => V.entryText(us, e)), voteviewCitation: () => [V.voteviewCitation()], personCard: () => all(people, (p) => V.personCard(w, p)), careerPath: () => all(people, (p) => V.careerPath(w, p)),
    officials: () => [V.officials(w), V.officials(w, { lv: 'S', party: 'USA-0' }), V.officials(w, { lv: 'L', st: 43 }), V.officials(w, { k: 'SB', st: 4, from: 20, n: 10 }), V.officials(w, { k: 'SH' }), V.officials(w, { k: 'SL', q: 'smith' }), V.officials(w, { k: 'H', tag: 'valós' })], searchPeople: () => [V.searchPeople(w, 'john'), V.searchPeople(w, 'x')], generations: () => [V.generations(w)], playerView: () => [V.playerView(w)],
    institutions: () => [V.institutions(w)], census: () => [V.census(w)], planCheck: () => all([4, 43], (s) => V.planCheck(w, s)), logView: () => [V.logView(w), V.logView(w, { lv: 'S', st: 4, n: 20 }), V.logView(w, { party: 'USA-1', at: 5, n: 5, minWt: 0.5 }), V.logView(w, { k: 'elect', src: 'sim' })], logCounts: () => V.logCounts(us), overview: () => [V.overview(w)], dataView: () => [V.dataView(w)], hasView: () => [V.hasView(w)],
  };
}
/** A visszaadott adat bejárása. */
function walk(x: unknown, f: (x: Record<string, unknown>, path: string) => void, leaf: (x: unknown, path: string) => void, path = '', seen = new Set<object>()): void {
  if (x === null || typeof x !== 'object') { leaf(x, path); return; } if (ArrayBuffer.isView(x) || seen.has(x)) return; seen.add(x);
  if (Array.isArray(x)) { x.forEach((y, i) => walk(y, f, leaf, `${path}[${i}]`, seen)); return; } f(x as Record<string, unknown>, path); for (const k of Object.keys(x)) walk((x as Record<string, unknown>)[k], f, leaf, `${path}.${k}`, seen);
}

test('minden kiadott függvény lefut mélyen befagyasztott világon, a hívások között azonos eredménnyel', () => {
  const names = Object.keys(V).filter((k) => typeof (V as Record<string, unknown>)[k] === 'function').sort();
  each((w0, y) => {
    const w = copy(w0), before = JSON.stringify(w); freeze(w); const C = calls(w); assert.deepEqual(Object.keys(C).sort(), names, 'a hívások listája nem egyezik a kiadott függvényekkel');
    for (const k of names) { let a: unknown[] = []; assert.doesNotThrow(() => { a = C[k](); }, `${k} (${y}. év)`); assert.ok(Array.isArray(a), k); }
    for (const k of ['personCard', 'overview', 'stateSheet', 'officials', 'layer']) { const a = JSON.stringify(C[k]()); V.refresh(w); assert.equal(JSON.stringify(C[k]()), a, `${k}: a gyorsítótár ürítése után más eredmény`); }
    assert.equal(JSON.stringify(w), before);
  });
});

test('minden értéknek van jelölése, és a szövegekben nincs feloldatlan helyőrző', () => {
  const bases = new Set(Object.keys(V.BASIS_LABEL)), grades = new Set(Object.keys(V.GRADE_LABEL)); for (const s of [...Object.values(V.BASIS_LABEL), ...Object.values(V.GRADE_LABEL), ...Object.values(V.HOLDER_LABEL), ...Object.values(V.SRC_LABEL)]) assert.ok(s.length > 3);
  each((w, y) => {
    const C = calls(w); let vals = 0;
    for (const k of Object.keys(C)) if (k !== 'refresh') walk(C[k](), (x, p) => {
      const at0 = `${y}. év, ${k}${p}`;
      if ('v' in x && 'b' in x && !ArrayBuffer.isView(x.v)) { vals++; assert.ok(bases.has(x.b as string), `${at0}: ${String(x.b)}`); assert.equal(x.v === null, x.b === 'none', `${at0}: ${JSON.stringify(x)}`); if ('g' in x) assert.ok(grades.has(x.g as string), at0); if (x.b === 'doc' && 'src' in x) assert.ok((x.src as string[]).every((s) => V.sourceInfo(s)), at0); }
      if ('hb' in x) assert.ok((x.hb as string) in V.HOLDER_LABEL, at0); if ('tag' in x && 'id' in x && 'n' in x) assert.equal(x.tag, isReal(x.id as string) ? 'valós' : x.id && x.id !== '?' ? 'kitalált' : '', at0);
      if ('metric' in x && 'bs' in x) { const L = x as unknown as V.Layer; assert.equal(L.label, V.BASIS_LABEL[L.b]); assert.equal(L.v.length, L.ix.length); for (let i = 0; i < L.v.length; i++) assert.equal(L.v[i] === L.v[i], L.bs[i] > 0, `${at0}: ${i}`); if (L.kind === 'cat') assert.equal(L.cats!.reduce((s, c) => s + c.n, 0) + L.none, L.v.length, at0); }
    }, (x, p) => {
      assert.notEqual(x, undefined, `${y}. év, ${k}${p}: undefined`); if (typeof x === 'number') assert.ok(Number.isFinite(x), `${y}. év, ${k}${p}: ${x}`); if (typeof x === 'string') assert.ok(!/undefined|NaN|\{[po]\d+\}|\[object|ismeretlen (tisztség|egység|megye|település)|már nem nyilvántartott/.test(x) || (k === 'titleOf' && x === 'ismeretlen tisztség') || k === 'personRef', `${y}. év, ${k}${p}: ${x}`);
    });
    assert.ok(vals > 5000, `kevés jelölt érték: ${vals}`);
  });
});

test('a kezdőnapon a dokumentált adat dokumentált, a becslés becslés, a feltevés feltevés; tizenkét év után szimulált', () => {
  const a = at(0), b = at(12), o = V.overview(a);
  assert.ok(o.house.every((x) => x.b === 'doc') && o.gov.every((x) => x.b === 'doc')); assert.equal(o.pres.hb, 'doc'); assert.equal(o.lean.b, 'est'); assert.equal(o.approval.b, 'asm');
  assert.ok(V.federalPolicy(a).every((r) => r.fed.b === 'asm' && r.power.b === 'asm')); const S = V.stateSheet(a, 43)!; assert.equal(S.budget.rows[0].x.b, 'doc'); assert.equal(S.budget.rows.find((r) => r.k === 'res')!.x.b, 'asm'); assert.equal(S.policy[0].x.b, 'est'); assert.equal(S.court.lean.b, 'doc'); assert.equal(S.unit.pop.b, 'doc'); assert.equal(V.countySheet(a, 600)!.unit.pop.v, D.countyCols().pop25[600]); assert.equal(V.citySheet(a, 3)!.unit.pop.v, D.placeCol('p25')[3]);
  for (const m of ['pres', 'x:inc']) assert.equal(V.layer(a, 'st', m)!.b, 'doc'); assert.equal(V.layer(a, 'cd', 'lean')!.b, 'est'); assert.equal(V.layer(a, 'st', 'pres')!.y, 2024);
  const O = V.overview(b); assert.equal(O.pres.hb, 'sim'); assert.equal(O.lean.b, 'sim'); assert.ok(O.house.every((x) => x.b === 'sim')); assert.ok(V.layer(b, 'st', 'pres')!.y! >= 2036); assert.equal(V.layer(b, 'st', 'pres', undefined, { year: 2020 })!.b, 'doc');
  // a kezdőnap előtt eldőlt változás se nem dokumentált, se nem szimulált
  const c = copy(a); for (let i = 0; i < 40; i++) labStep(c); const H = V.chamberBody(c, 'H'); assert.equal(H.b, 'pend'); assert.ok(H.by.every((x) => x.b === 'est')); const N = V.officials(c, { k: 'H', n: 400 }).rows.filter((r) => r.h.tag === 'valós').map((r) => r.hb); assert.ok(N.includes('pend') && N.includes('doc') && !N.includes('sim'));
});

test('valós személy: csak dokumentált adat és választási esemény; nincs szimulált jellemző', () => {
  let pend = 0;
  const never = ['cu', 'fame', 'ap', 'q', 'traits', 'pos', 'sty', 'sc', 'wc', 'won', 'lost', 'age', 'dead', 'lat', 'origin', 'fic', 'me'];
  each((w, y) => {
    const us = w.us!, ids = new Set<string>(); for (const k of ['P', 'VP', 'C', 'J', 'H', 'D', 'S', 'G', 'LG', 'AG', 'SS', 'M'] as const) for (const r of V.officials(w, { k, n: 400 }).rows) if (r.h.tag === 'valós') { ids.add(r.h.id); assert.ok(r.cu === undefined && r.origin === undefined, r.of); }
    for (const p of Object.keys(us.ppl.r).slice(0, 300)) ids.add(p); assert.ok(y === 12 || ids.size > 300);
    for (const id of ids) {
      const c = V.personCard(w, id)!; assert.equal(c.tag, 'valós'); for (const k of never) assert.ok(!(k in c), `${id}: ${k}`); assert.ok(c.doc.length >= 2 && c.doc.every((d) => d.t && d.src)); assert.ok(c.car.every((s) => 'ERDPTXS'.includes(s[1])), JSON.stringify(c.car));
      assert.equal(c.hb === 'none', c.of === '', `${id}: ${c.hb}`); for (const s of c.sim) { assert.equal(badIn(s.t), null, s.t); assert.ok(s.b !== 'none' && s.bHu); if (s.b === 'pend') pend++; assert.ok(s.b !== 'sim' || s.d > us.d0, s.t); } for (const x of V.careerPath(w, id)) { const q = c.sim.find((z) => z.d === x.d && z.t === x.t); if (q) assert.equal(q.b, x.b); } assert.equal(badIn(c.label), null); if (c.voteview) { assert.equal(c.voteview.label, V.VOTEVIEW_LABEL); assert.equal(c.voteview.x.g, 'x'); assert.ok(c.voteview.cite.includes('voteview.com')); } for (const q of c.caucuses ?? []) assert.ok(q.note.includes(D.asOfIso) && q.src);
      for (const s of V.careerPath(w, id)) assert.ok(s.bHu && (s.b !== 'sim' || s.d! > us.d0), `${id}: ${s.t}`);
    }
    for (const ch of ['H', 'S'] as const) for (const s of V.chamberBody(w, ch).seats) if (isReal(s.h)) assert.ok(s.real === 1 && s.cu === undefined);
    for (const s of us.st.map((_, i) => i)) for (const k of ['U', 'L'] as const) for (const x of V.stateChamber(w, s, k)?.seats ?? []) if (isReal(x.h)) assert.ok(x.real === 1 && x.cu === undefined);
    for (const m of V.committeeList(w)) for (const s of V.committeeSheet(w, m.k)!.sides) for (const x of s.m) if (x.h.tag === 'valós') assert.ok(x.cu === undefined && x.by !== 'sim');
    for (const r of V.races(w)) { const real = r.c.some((c) => c.h.tag === 'valós'); if (real) { assert.equal(r.nameless, 1); if (r.exp.v !== null) { assert.ok(Math.abs(r.exp.v - lean(w, us.el.races.find((x) => x.id === r.id)!.u)) < 1e-4, `${r.id}: a kilátás nem a névtelen alapérték`); assert.ok(r.exp.note); } } else assert.ok(!('nameless' in r)); for (const c of r.c) { if (real) for (const k of ['s', 'q', 'm']) assert.ok(!(k in c), `${r.id}: ${k}`); if (c.h.tag === 'valós') { for (const k of ['q', 'm', 's', 'cu', 'out']) assert.ok(!(k in c), `${r.id}: ${k}`); assert.equal(c.inc, 1); } } if (real) for (const t of r.why) assert.equal(badIn(t), null, t); }
    const C = V.court(w); if (us.fed.sc.j.some((j) => isReal(j.h))) assert.ok(C.note); for (const d of C.decisions) assert.ok(d.v ? !d.note : d.note);
  });
  assert.ok(pend > 20, 'a kezdőnap előtt eldőlt változások jelölése hiányzik a kártyákról');
});

test('a réteg saját szövegei nem tartalmaznak személynevet', () => {
  const T: string[] = []; for (const [k, x] of Object.entries(V)) if (typeof x !== 'function') walk(x, () => {}, (s) => { if (typeof s === 'string') T.push(s); }, k); T.push(...V.metrics().map((m) => m.hu)); assert.ok(T.length > 150); for (const s of T) assert.equal(realNameIn(s), null, s);
});

test('a szavazatok a tárolt cellák: sem hozzáadott, sem elhagyott csoport', () => {
  let n = 0; each((w) => { for (const m of [...w.us!.fed.msr, ...w.us!.fed.done]) { const x = V.measureSheet(w, m.id)!; assert.equal(x.votes.length, Object.keys(m.v ?? {}).length); for (const v of x.votes) { const c = m.v![v.k]; assert.notEqual(v.hu, 'szavazás', v.k); assert.deepEqual(Object.fromEntries(v.rows.map((r) => [r.g.id, [r.yes, r.no]])), c); n++; } assert.equal(x.voteNote, V.VOTE_NOTE); } }); assert.ok(n > 20);
});

test('összegek: kamarák, tagállamok, elektorok, térképek', () => {
  each((w) => {
    const us = w.us!, H = V.chamberBody(w, 'H'), S = V.chamberBody(w, 'S'); assert.equal(sum(H.by) + H.vac, us.fed.hou.length); assert.equal(sum(S.by) + S.vac, us.fed.sen.length); assert.equal(sum(H.groups) + H.vac, H.n); assert.equal(sum(H.cur) + H.real + H.vac, H.n - H.seats.filter((s) => !s.real && !s.vac && !s.cu).length);
    for (let s = 0; s < 56; s++) for (const k of ['U', 'L'] as const) { const c = V.stateChamber(w, s, k); if (c) assert.equal(sum(c.by) + c.vac + c.unknown, c.n); }
    const E = V.electoralCollege(w); assert.equal(sum(E.exp.ev), E.n); if (E.last) assert.equal(sum(E.last.ev) + E.last.faithless, E.last.rows.reduce((a, r) => a + r.ev, 0));
    const C = V.census(w); assert.equal(C.rows.reduce((a, r) => a + r.hs, 0), us.fed.hou.length); assert.equal(C.rows.reduce((a, r) => a + r.today.v!, 0), C.size);
    for (const st of [4, 34, 43, 50]) for (const p of ['cur', 'run'] as const) { const D0 = V.districtShapes(w, st, p); assert.equal(D0.pieces.reduce((a, x) => a + x.length, 0), D.facesOf('st', st).length); assert.ok(D0.pieces.every((x) => x.length > 0)); const r = V.unitRings(w, `cd:${us.st[st].id}-1`, p); assert.ok(r.length > 0 && D.ringArea(D.ringPoints(r[0])) !== 0); }
    // a kijelölt lap körzete ugyanaz, mint a körzet alakzatáé
    const f = D.facesOf('st', 43)[100], k = V.unitsAt(w, f).cd!, d = Number(k.split('-')[1]), sh = V.districtShapes(w, 43, 'run'); assert.ok(sh.pieces[d - 1].includes(f) || sh.split.some((x) => x.face === f)); assert.equal(V.unitRef(w, k)!.key, k);
    for (const lv of ['st', 'cty', 'cd', 'su', 'sl', 'pl', 'sd'] as const) for (const i of [0, 3, 50]) { const key = V.unitKey(w, lv, i); assert.equal(V.unitRef(w, key)!.i, i, key); }
  });
});

test('lappangó személy: azonos kártya hívások és betöltések között; a tárolás nem változtat a világon', () => {
  const w = at(12), L = V.officials(w, { k: 'SL', st: 5, n: 400 }).rows.filter((r) => r.h.lat).slice(0, 20), n = Object.keys(w.us!.ppl.a).length; assert.ok(L.length > 5); const c2 = copy(w);
  for (const r of L) { const a = V.personCard(w, r.h.id)!; assert.equal(a.lat, 1); assert.equal(a.of, r.of); assert.equal(a.n, r.h.n); assert.equal(a.traits!.length, 7); assert.deepEqual(V.personCard(c2, r.h.id), a); assert.equal(a.fame, undefined); }
  assert.equal(Object.keys(w.us!.ppl.a).length, n);
  // a tárolttá vált lappangó személy a régi kulcsán is ugyanaz a személy
  const p = Object.values(w.us!.ppl.a).find((x) => x.lk?.startsWith('~') && stored(w.us!, x.lk) === x)!; assert.equal(V.personCard(w, p.lk!)!.id, p.id); assert.equal(V.personCard(w, p.lk!)!.n, nameOf(w.us!, p.lk!));
});

test('a fiktív modul jelei változatlanul átjutnak a kártyákra', () => {
  const w = copy(at(4)), us = w.us!, p = Object.values(us.ppl.a).find((x) => x.of)!; p.fic = 1; us.par[1].fic = 1; V.refresh(w);
  assert.equal(V.personCard(w, p.id)!.fic, 1); assert.equal(V.personRef(us, p.id).fic, 1); assert.equal(V.parties(w).find((x) => x.p.id === us.par[1].id)!.p.fic, 1); assert.ok(!('fic' in V.partyTag(us, us.par[0].id)));
});

test('gyorsítótár: azonos tárgy változatlan állapotnál, friss lépés, parancs és betöltés után', () => {
  const w = copy(at(4)), a = V.overview(w), l = V.layer(w, 'st', 'lean'); assert.equal(V.overview(w), a); assert.equal(V.layer(w, 'st', 'lean'), l);
  labStep(w); const b = V.overview(w); assert.notEqual(b, a); assert.equal(b.day, a.day + 1); for (let i = 0; i < 40; i++) labStep(w); assert.notEqual(V.layer(w, 'st', 'lean'), l); assert.notDeepEqual([...V.layer(w, 'st', 'lean')!.v], [...l!.v]);
  // betöltés után a másolat saját tárat kap, azonos tartalommal
  const c = copy(w); assert.notEqual(V.overview(c), V.overview(w)); for (const f of [V.overview, V.congress, V.stateList, V.census, V.institutions, V.cycles, V.electoralCollege]) assert.deepEqual(f(c), f(w)); assert.deepEqual(V.stateSheet(c, 4), V.stateSheet(w, 4)); labRun(c, 0.1); assert.notEqual(V.overview(c).day, V.overview(w).day);
  // azonos napi változás: a naplózott azonnal, a nem számlált mező a `refresh` után látszik
  c.us!.st[4].cf = 0.9; V.refresh(c); assert.equal(V.stateSheet(c, 4)!.conflict.v, 0.9);
});

test('a megjelenítés nem hat a szimulációra', () => {
  const run = (look: boolean): string => { const w = copy(at(0)); labRun(w, 0.35, { each: (x) => { if (look) { const C = calls(x); for (const k of Object.keys(C)) C[k](); } } }); return createHash('sha1').update(JSON.stringify(w)).digest('hex'); }; assert.equal(run(true), run(false));
});

test('szűrők: napló, versenyek, tisztségviselők, naptár', () => {
  const w = at(12), us = w.us!, L = V.logView(w, { lv: 'S', n: 200 }); assert.ok(L.rows.length > 20 && L.rows.every((r) => r.lv === 'S' && r.why.length + (r.src === 'sim' ? 0 : 1) > 0)); assert.ok(L.rows.every((r, i) => !i || L.rows[i - 1].d >= r.d)); assert.equal(V.logView(w, { lv: 'S', at: 3, n: 1 }).rows[0].t, L.rows[3].t); assert.ok(V.logView(w, { st: 4 }).rows.every((r) => r.u === undefined || r.u === 'CA' || /:/.test(r.u)));
  const who = us.log.e.find((e) => e.a?.[0])!.a![0]; assert.ok(V.logView(w, { person: who }).rows.every((r) => r.a.some((p) => p.id === who || p.n)));
  assert.equal(V.officials(w, { k: 'S', n: 400 }).total, officesOf(us, 'S').length); const D0 = V.officials(w, { k: 'H', party: 'USA-0', n: 400 }); assert.ok(D0.total > 100 && D0.rows.every((r) => r.p.id === 'USA-0')); assert.ok(V.officials(w, { k: 'SH' }).need);
  const cal = V.calendar(w); assert.ok(cal.length > 50 && cal.every((r, i) => r.t && r.d >= w.day && (!i || cal[i - 1].d <= r.d))); const n = V.nextElections(w); assert.ok(n.some((r) => r.k === 'P') && n.some((r) => r.k === 'G') && n.some((r) => r.k === 'M') && n.every((r) => r.d > w.day));
  for (const r of V.ruleDiffs(w)) assert.ok(r.was !== undefined && r.x.b === 'sim' && r.x.v !== r.was, r.k);
});

test('időkeret: képernyő melegen, országos réteg hidegen (bő ráhagyással a terhelt gépre)', () => {
  const w = copy(at(12)), scr: [string, () => unknown][] = [['áttekintés', () => V.overview(w)], ['Kongresszus', () => V.congress(w)], ['tagállam', () => V.stateSheet(w, 43)], ['tagállamok', () => V.stateList(w)], ['pártok', () => V.parties(w)], ['napló', () => V.logView(w)], ['megye', () => V.countySheet(w, 205)], ['réteg', () => V.layer(w, 'cty', 'lean')]];
  const med = (f: () => void, n: number): number => { const t: number[] = []; for (let i = 0; i < n; i++) { const a = performance.now(); f(); t.push(performance.now() - a); } return t.sort((a, b) => a - b)[n >> 1]; };
  for (const [k, f] of scr) { for (let i = 0; i < 5; i++) { V.refresh(w); f(); } const warm = med(f, 15); assert.ok(warm < 2, `${k}: ${warm.toFixed(2)} ms melegen`); }
  for (const m of ['lean', 'support', 'winner', 'pop', 'x:inc']) { const f = (): void => { V.refresh(w); V.layer(w, 'cty', m); }; for (let i = 0; i < 5; i++) f(); const cold = med(f, 9); assert.ok(cold < 150, `${m}: ${cold.toFixed(1)} ms hidegen`); }
});

test('a versenyek szűrése és sorrendje valós jelölt mellett is a kiírt kilátást követi', () => {
  const w = at(1.75), all = V.races(w), near = V.races(w, { close: 0.05 }); assert.ok(all.some((r) => r.nameless) && near.some((r) => r.nameless)); assert.ok(near.every((r) => r.exp.v !== null && Math.abs(r.exp.v) <= 0.05)); assert.equal(near.length, Math.min(250, all.filter((r) => r.exp.v !== null && Math.abs(r.exp.v) <= 0.05).length));
  for (let i = 1; i < all.length; i++) if (all[i].day === all[i - 1].day) assert.ok(Math.abs(all[i].exp.v ?? 1) >= Math.abs(all[i - 1].exp.v ?? 1), all[i].id);
});

test('egységes kormányzás rétege: dokumentált csak akkor, ha a kormányzó és mindkét kamara az', () => {
  each((w) => { const L = V.layer(w, 'st', 'tri')!; for (let k = 0; k < L.ix.length; k++) if (V.LAYER_BASES[L.bs[k]] === 'doc') for (const c of ['U', 'L'] as const) assert.notEqual(V.stateChamber(w, L.ix[k], c)?.b, 'sim', w.us!.st[L.ix[k]].id); });
});

test('a ciklus, a cikluskorlát és a választási rend is viseli az eredetét: ellenőrizetlen szabálycella soha nem dokumentált', () => {
  each((w) => {
    const us = w.us!, unk = (st: number, k: string): boolean => { const i = ruleInfo(w, st, k as 'gen.runoff'); return i.src !== 'sim' && i.grade === 'u'; }; let asm = 0;
    us.st.forEach((u, st) => {
      if (u.off.G) { const g = V.officeRow(w, 'G:' + u.id)!; for (const [x, k] of [[g.term.b, 'gov.term'], [g.limit.b, 'gov.limit'], [g.rulesB!.runoffThr, 'gen.runoff'], [g.rulesB!.fusion, 'fusion']] as const) if (unk(st, k)) { asm++; assert.notEqual(x, 'doc', `${u.id} ${k}`); } assert.deepEqual(Object.keys(g.rulesB!).sort(), Object.keys(g.rules!).sort()); }
      for (const [c, q] of [['U', 'u'], ['L', 'l']] as const) { const x = V.stateChamber(w, st, c); if (x) { if (unk(st, `leg.limit.${q}`)) assert.notEqual(x.limit.b, 'doc', u.id + c); if (unk(st, `leg.${q}.term`)) assert.notEqual(x.term.b, 'doc', u.id + c); } }
    }); assert.ok(asm > 40); assert.notEqual(V.stateChamber(w, stOf('DC'), 'U')!.limit.b, 'doc'); assert.equal(V.officeRow(w, 'C:DOS')!.term.b, 'none'); assert.equal(V.officeRow(w, 'M:5')!.term.b, 'asm'); assert.equal(V.officeRow(w, 'G:TX')!.term.b, 'doc');
  });
});

test('dokumentált pillanatfelvétel: a profil és a bíróság adatának éve van, és a szimuláció haladtával magyarázat jelzi, hogy nem mai', () => {
  each((w, y) => { const S = V.stateSheet(w, 43)!, late = y >= 1.75, L = [...S.unit.social.map((r) => r.x), ...V.citySheet(w, 3)!.unit.social.map((r) => r.x), ...S.court.courts.flatMap((c) => [c.seats, c.d, c.r, c.ind])].filter((x) => x.v !== null); assert.ok(L.length > 25); for (const x of L) { assert.ok(x.y! >= 2020 && x.y! <= 2026); assert.equal(!!x.note && /Nem követi a szimulációt/.test(x.note), late); } });
});

test('gyorsítótár naponta: a naponta benéző felület soha nem lát elavult ügyet, intézményi állapotot vagy versenyt', () => {
  const w = copy(at(0)), F: [string, () => unknown][] = [['ügyek', () => V.measures(w)], ['lezárt ügyek', () => V.measures(w, { done: true, n: 20 })], ['intézmények', () => V.institutions(w)], ['szövetségi szakpolitika', () => V.federalPolicy(w)], ['helyi kérdések', () => V.localRefs(w)], ['szavazások', () => V.ballots(w)], ['elnökjelölés', () => V.nominations(w)], ['szövetségi–tagállami viták', () => V.fedState(w)]]; let moved = 0, was = '';
  for (let i = 0; i < 365; i++) {
    labStep(w); const L = V.measures(w); assert.equal(L.length, Math.min(200, w.us!.fed.msr.length)); for (const m of L) assert.equal(m.stHu, V.measureSheet(w, m.id)!.stHu, `${w.day}: ${m.id}`); const s = L.map((m) => m.id + m.st).join(); if (s !== was) moved++; was = s;
    if (i % 3) continue; const a = F.map(([, f]) => JSON.stringify(f())); V.refresh(w); F.forEach(([k, f], j) => assert.ok(JSON.stringify(f()) === a[j], `${k}: elavult kép a(z) ${i}. napon`));
  }
  assert.ok(moved > 40);
});

test('a játékos lapja: kártya, pályaút, verseny, elnökjelölési küzdelem, mérföldkövek', () => {
  const w = copy(at(0)), start = { c: 'start', lv: 'L', st: stOf('PA'), party: 'USA-0', name: 'Teszt Elek', sx: 0, b: 1980 } as const; assert.equal(usExec(w, { ...start, of: 'CC:5-0' }), null); V.refresh(w); const a = V.playerView(w)!; assert.equal(a.card.me, 1); assert.equal(a.card.n, 'Teszt Elek'); assert.equal(a.card.of, 'CC:5-0'); assert.equal(a.race!.me, 1); assert.equal(a.nom, null); assert.equal(a.pend[0].k, 'run'); assert.ok(a.pend[0].opts.some((x) => x.k === a.pend[0].def)); assert.ok(a.log.some((x) => x.m === 1)); assert.ok(a.path.length >= 1 && a.path.every((x) => x.b === 'sim'));
  const v = copy(at(0)); assert.equal(usExec(v, { ...start, lv: 'F', of: 'P', as: 'run' }), null); V.refresh(v); const b = V.playerView(v)!; assert.equal(b.race, null); assert.ok(b.nom!.c.some((c) => c.h.me === 1)); assert.equal(b.card.hb, 'none');
  const z = copy(at(4)), u = z.us!; assert.equal(usExec(z, { ...start, lv: 'F', pid: u.fed.pres.h }), null); vacate(z, 'C:' + u.fed.cab.find((c) => !isReal(c.h) && c.h)!.k, 'resign', { why: ['próba, 1 hely'] }); labStep(z); V.refresh(z); const n = V.playerView(z)!.pend.find((x) => x.k === 'nom')!; assert.ok(n, 'nincs jelölési ügy'); for (const x of n.opts) if (x.k !== 'new' && x.k !== 'auto') { assert.equal(x.h!.tag, 'kitalált'); assert.ok(x.h!.n.length > 3); }
});
