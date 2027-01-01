/**
 * A kitalált település megjelenítő rétege (src/usa/fiction-view.ts; lead.md L9.14): minden nézet mindkét szereposztással a kezdőnapon, 5 és 25 év után a teljes motorral; befagyasztott állapot, tiszta JSON kimenet,
 * eredetjelzés minden értéken, a 18 év alattiak zárt mezőlistája, szövegőr, azonosság mentés és betöltés után, futásidő. A próbák lakót mindig az állapotából választanak, nevet nem rögzítenek.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf } from '../src/core/calendar.ts';
import { initUs, usLoad } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { keys } from '../src/usa/util.ts';
import { realNameIn } from '../src/usa/realkeys.ts';
import { FIC_BAD, FIC_KINDS, OLD_NAME, ageOf, setTie, type FicState, type Rid } from '../src/usa/fiction-types.ts';
import { FICTIONS, ficOf, kindOf } from '../src/usa/fiction-data.ts';
import { houseTie, influenceOf } from '../src/usa/fiction-life.ts';
import { popOf, shareTable } from '../src/usa/fiction-eco.ts';
import { ELECTED, agenda, officeWeight } from '../src/usa/fiction-town.ts';
import { ctxLive } from '../src/usa/fiction.ts';
import { chancesOf, fictionExec, myWindow } from '../src/usa/fiction-cmd.ts';
import * as V from '../src/usa/fiction-view.ts';

setStrict(true);
type Obj = Record<string, unknown>;
const IDS = Object.keys(FICTIONS), town = (w: World): FicState => w.us!.x!.fiction!, load = (s: string): World => { const w = JSON.parse(s) as World; usLoad(w); return w; };
const YEARS = [2027, 2032, 2052] as const;
interface Case { id: string; y: number; s: string; w: World }
/** A közös világok: szereposztásonként egy futás, három mentett állapottal; a próbák a betöltött, befagyasztott példányt olvassák. */
const CASES: Case[] = []; let plain = '';
function cases(): Case[] {
  if (CASES.length) return CASES; const bare = newGame({ seed: 'nezet', mode: 'observer', country: 'HUN' }); initUs(bare); plain = JSON.stringify(bare); for (const id of IDS) {
    const u = newGame({ seed: 'nezet', mode: 'observer', country: 'HUN' }); initUs(u, { fic: { id } });
    for (const y of YEARS) { while (u.day < dayOf(y, 1, 1)) labStep(u); const s = JSON.stringify(u); CASES.push({ id, y, s, w: freeze(load(s)) }); }
  } return CASES;
}
function freeze<X>(o: X): X { if (o && typeof o === 'object' && !ArrayBuffer.isView(o) && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) freeze(v); } return o; }
const minor = (w: World, i: Rid): boolean => { const r = town(w).r[i]; return r !== undefined && ageOf(r, w.day) < 18; };
/** Világ kiválasztott saját lakóval: tanácstag, ha van ilyen (neki testületi ügyei is vannak). */
function played(c: Case): World { const w = load(c.s), S = town(w), i = keys(S.of).filter((o) => o.startsWith('FC')).map((o) => S.of[o].h).find((h) => h !== '')!; assert.equal(fictionExec(w, { c: 'fic-me', r: i }), null); return freeze(w); }
/** Minden nézet név szerint; a szűrős nézetek több szűrővel, a lakólapok minden élő és archivált lakóra. */
const VIEWS: Readonly<Record<string, (w: World) => unknown>> = {
  townSheet: V.townSheet, residents: V.residents, known: (w) => V.residents(w, { by: 'known' }), wealth: (w) => V.residents(w, { by: 'wealth', at: 'town' }), office: (w) => V.residents(w, { role: 'office', by: 'age' }), kids: (w) => V.residents(w, { group: 'kid' }), archive: V.archive,
  families: V.families, relations: V.relations, firms: V.firms, shops: (w) => V.firms(w, { s: 2 }), housing: V.housing, budget: V.budget, schools: V.schools, safety: V.safety, press: V.press, offices: V.offices, electionCalendar: V.electionCalendar, candidates: V.candidates, results: V.results, parties: V.parties,
  chronicle: V.chronicle, pre: (w) => V.chronicle(w, { pre: true }), yearSeries: V.yearSeries, environment: V.environment, mine: V.mine, links: V.links, cities: V.cities, reach: V.reach,
};
const cards = (w: World): V.ResidentCard[] => { const S = town(w); return [...keys(S.r), ...S.a.map((o) => o.i)].map((i) => V.residentCard(w, i)!); };
const all = (w: World): [string, unknown][] => [...Object.keys(VIEWS).map((k): [string, unknown] => [k, VIEWS[k](w)]), ['cards', cards(w)]];
function walk(v: unknown, f: (o: Obj, path: string) => void, path = ''): void { if (Array.isArray(v)) v.forEach((x, i) => walk(x, f, `${path}[${i}]`)); else if (v && typeof v === 'object') { f(v as Obj, path); for (const k in v) walk((v as Obj)[k], f, path + '.' + k); } }
const isVal = (o: Obj): boolean => 'hu' in o && 't' in o && 'p' in o, isWho = (o: Obj): boolean => 'ini' in o && 'i' in o;

test('a nézet fájlja nem ír és nem sorsol; minden kiadott függvénye szerepel a próbák listájában', () => {
  const s = readFileSync(new URL('../src/usa/fiction-view.ts', import.meta.url), 'utf8'); assert.ok(!/rngFor|new Rng|Math\.random|ficLog|setTie|setSeat|fictionExec/.test(s));
  const out = [...s.matchAll(/^export function (\w+)/gm)].map((m) => m[1]); for (const n of out) assert.ok(n in VIEWS || n === 'residentCard', 'próba nélküli nézet: ' + n);
  // valós szereposztásnév vagy kulcs a forrásban nem állhat
  for (const id of IDS) for (const r of ficOf(id).get().res) assert.ok(!s.includes(r[1]), 'szereplő neve a forrásban');
});

test('minden nézet befagyasztott állapoton fut, egyszerű JSON, és viseli a modul jelvényét, tájékoztatóját, forrásszövegét', () => {
  for (const c of cases()) {
    const d = ficOf(c.id); for (const [k, o] of all(c.w)) {
      if (k === 'mine') { assert.equal(o, null); continue; } assert.deepEqual(JSON.parse(JSON.stringify(o)), o, `${c.id}/${c.y} ${k}`);
      for (const v of k === 'cards' ? (o as Obj[]) : [o as Obj]) { const m = v.mod as V.Mark; assert.deepEqual([m.badge, m.notice, m.grade], [d.badge, d.notice, d.grade], k); }
      walk(o, (x, p) => { for (const q in x) assert.ok(x[q] !== undefined && x[q] !== null && !(typeof x[q] === 'number' && !Number.isFinite(x[q])), `${c.id}/${c.y} ${k}${p}.${q}`); });
    }
    assert.ok(JSON.stringify(load(c.s)) === JSON.stringify(c.w), 'az állapot változatlan');
  }
});

test('minden érték eredete ismert, a szereplők és a modul pártjai jelöltek, valós személy azonosítója sehol nem áll', () => {
  const S0 = new Set(Object.keys(V.SRC_HU)); for (const c of cases()) for (const [k, o] of all(c.w)) walk(o, (x, p) => {
    const at = `${c.id}/${c.y} ${k}${p}`; if (isVal(x)) { assert.ok(S0.has(x.s as string) && (x.p as string).length > 3 && (x.t as string).length > 0 && (x.hu as string).length > 1, at + ' ' + JSON.stringify(x)); }
    if (isWho(x)) { assert.equal(x.fic, 1, at); assert.equal(x.mark, ficOf(c.id).badge, at); assert.match(x.i as string, /^n\d+$/, at); } if ('ab' in x) { const q = c.w.us!.par.find((y) => y.id === x.id); assert.equal(x.fic, q?.fic, at); if (q?.fic) assert.equal(x.mark, ficOf(c.id).badge); }
    for (const q in x) if (typeof x[q] === 'string') assert.doesNotMatch(x[q] as string, /^[rf]\d+$/, `${at}.${q}: a motor személyazonosítója`);
  });
});

test('az eredet a szereposztásból való, amíg az adat a nyitó értékkel egyezik, különben szimulált; a két szereposztás fajtája eltér', () => {
  for (const id of IDS) {
    const c = cases().find((x) => x.id === id && x.y === 2027)!, S = town(c.w), C = ficOf(id).get(), i = keys(S.r).find((k) => S.r[k].org === 'c' && !minor(c.w, k) && C.res[Number(k.slice(1)) - 1][5] !== '')!, key = C.res[Number(i.slice(1)) - 1][0], a = V.residentCard(c.w, i) as V.AdultCard;
    assert.equal(a.who.s, kindOf(id, 'res.n', key)); assert.equal(a.traits[0].s, kindOf(id, 'res.g', key)); assert.equal(a.born.s, 'assumption'); assert.equal(a.w.s, 'simulated'); assert.equal(V.townSheet(c.w)!.n.s, ficOf(id).own);
    const g = keys(S.r).find((k) => S.r[k].org === 'g' && !minor(c.w, k))!, b = V.residentCard(c.w, g) as V.AdultCard; for (const v of [b.born, b.edu, b.work, ...b.traits]) assert.equal(v.s, 'simulated'); assert.notEqual(b.traitsHu, ficOf(id).traits);
    // megváltoztatott érték eredete: szimulált
    const w = load(c.s), r = town(w).r[i]; r.edu = r.edu === 1 ? 2 : 1; r.g = (r.g[0] === 'A' ? 'B' : 'A') + r.g.slice(1); const z = V.residentCard(w, i) as V.AdultCard; assert.equal(z.edu.s, 'simulated'); if (r.pid === undefined) assert.equal(z.traits[0].s, 'simulated'); assert.equal(z.traits[1].s, a.traits[1].s);
  }
});

/** A 18 év alattiakról adható mezők zárt listája alakonként, és azok az alakok, amelyekben ilyen lakó más mezők mellett állhat. */
const KID_WHO = new Set(['i', 'n', 'ini', 'fic', 'mark', 's', 'age', 'kid']), KID_OWN = new Set(['mod', 'kid', 'who', 'fam', 'born', 'school', 'home', 'family', 'friends', 'events']), BESIDE = [new Set(['who', 'kinds', 'v']), new Set(['who', 'hu']), new Set(['who', 'fam'])];
test('18 év alatti lakóról csak iskola, család, barátság és lakóhely: az összes objektum bejárásával', () => {
  let n = 0; for (const c of cases()) for (const [k, o] of all(c.w)) walk(o, (x, p) => {
    const at = `${c.id}/${c.y} ${k}${p}`; if (isWho(x)) { assert.equal(x.kid === 1, minor(c.w, x.i as string), at); if (x.kid) { n++; for (const q in x) assert.ok(KID_WHO.has(q), at + '.' + q); } }
    if (x.kid === 1 && !isWho(x)) for (const q in x) assert.ok(KID_OWN.has(q), at + '.' + q);
    for (const q in x) { const y = x[q] as Obj; if (!y || typeof y !== 'object' || !isWho(y) || y.kid !== 1 || x.kid === 1) continue; if (q === 'guardian') continue; assert.ok(BESIDE.some((B) => Object.keys(x).every((z) => B.has(z))), `${at}.${q} mellett: ${Object.keys(x)}`); if (x.kinds) assert.ok((x.kinds as string[]).every((z) => z === 'család' || z === 'barátság'), at); }
    // a krónika sora csak az engedett tárgyú bejegyzésben nevez meg 18 év alattit
    if ('kind' in x && Array.isArray(x.who) && (x.who as V.Who[]).some((y) => y.kid)) assert.equal(FIC_KINDS[x.k as string].kid, 1, at);
    // a kapcsolati háló élei: nem negatív család vagy barátság
    if ('kinds' in x && typeof x.a === 'string' && (minor(c.w, x.a) || minor(c.w, x.b as string))) { assert.ok((x.v as number) >= 0 && (x.kinds as string[]).every((z) => z === 'család' || z === 'barátság'), at); }
  }); assert.ok(n > 100, String(n));
  // vagyonnal, ismertséggel vagy párttal szűrt lista nem ad 18 év alattit; örökölt vagyona sehol nem jelenik meg
  const c = cases()[0], w = load(c.s), S = town(w), i = keys(S.r).find((k) => minor(w, k))!; S.r[i].w = 98765; S.r[i].kn = 0.4321; for (const f of [{ by: 'known' }, { by: 'wealth' }, { role: 'public' }, { party: '' }] as const) assert.ok(V.residents(w, f)!.rows.every((r) => !('kid' in r)));
  for (const k of ['residents', 'kids', 'relations', 'press']) assert.ok(!/98.765|98765|43,2%|0\.4321/.test(JSON.stringify(VIEWS[k](w))), k); assert.ok(!/98.765|98765|43,2%|0\.4321/.test(JSON.stringify(V.residentCard(w, i))));
});

test('minden szöveg átmegy a modul szövegőrén: nincs valós személynév, tiltott szótő, feloldatlan helyőrző, angol vagy hibás szám', () => {
  const seen = new Set<string>(); for (const c of cases()) for (const [k, o] of all(c.w)) walk(o, (x) => { for (const q in x) for (const s of Array.isArray(x[q]) ? (x[q] as unknown[]) : [x[q]]) if (typeof s === 'string' && !seen.has(s)) {
    seen.add(s); assert.equal(realNameIn(s), null, `${k}: ${s}`); assert.ok(!FIC_BAD.test(s), `${k}: ${s}`); assert.ok(!/[{}]|undefined|NaN|null|\[object/.test(s), `${k}: ${s}`); if (q === 't' || q === 'last') assert.ok(!/\d\.\d|-\d/.test(s.replace(/\b[A-Z]{2}-\d+/g, '')), `${k}: ${s}`);
  } }); assert.ok(seen.size > 1000);
});

test('mentés és betöltés után, valamint ismételt hívásra ugyanaz az eredmény', () => { for (const c of cases()) { const w = load(JSON.stringify(c.w)); for (const [k, f] of Object.entries(VIEWS)) { const a = f(c.w); assert.deepEqual(f(w), a, `${c.id}/${c.y} ${k}`); assert.deepEqual(f(c.w), a, k); } assert.deepEqual(cards(w), cards(c.w)); } });

test('a nézet számai a modul függvényeié: népesség, befolyás, családok viszonya, napirend, évi sorok, krónika', () => {
  for (const c of cases()) {
    const w = c.w, S = town(w), x = ctxLive(w, S), F = V.families(w)!, R = V.relations(w)!, near = (a: number, b: number, m: string): void => assert.ok(Math.abs(a - b) < 1e-3, `${c.id}/${c.y} ${m}: ${a} ${b}`);
    near(V.townSheet(w)!.pop.v, popOf(S), 'népesség'); const I = new Map(influenceOf(x, { share: shareTable(S), office: officeWeight }).map((z) => [z.h, z])); for (const f of F.rows) { near(f.now.v, I.get(f.h)?.I ?? 0, 'mai befolyás'); near(f.inf.v, S.h[f.h]?.inf ?? 0, 'befolyás'); near(f.parts.reduce((s, p) => s + p.v, 0), f.inf.v, 'öt rész'); if (S.h[f.h]) assert.equal(f.rank, F.rows.indexOf(f) + 1); }
    assert.equal(F.rows.filter((f) => f.main).length, 5); assert.equal(R.pairs.filter((p) => p.main).length, 10, 'az öt fő család minden párja'); for (const p of R.pairs) near(p.v.v, houseTie(x, p.a, p.b), 'családok viszonya'); for (const f of keys(S.h)) assert.ok(F.rows.some((r) => r.h === f));
    assert.equal(V.budget(w)!.agenda.length + V.schools(w)!.agenda.length, agenda(x).length); for (const a of [...V.budget(w)!.agenda, ...V.schools(w)!.agenda]) assert.notEqual(a.hu, V.itemHu('?'), 'névtelen ügy: ' + a.k);
    const Y = V.yearSeries(w)!.series; assert.equal(Y.length, S.y[0].length - 1); Y.forEach((s, k) => assert.deepEqual(s.pts, S.y.map((r) => [r[0], r[k + 1]])));
    const L = V.chronicle(w)!; assert.equal(L.rows.length, S.L.length); assert.equal(V.chronicle(w, { pre: true })!.rows.length, S.L.filter((e) => e.pre).length); assert.ok(L.rows.every((r, k) => k === 0 || r.d <= L.rows[k - 1].d)); assert.equal(L.kinds.reduce((s, k) => s + k.n, 0), S.L.length);
    const kd = S.L[0]?.k; if (kd) assert.ok(V.chronicle(w, { kinds: [kd] })!.rows.every((r) => r.k === kd)); const e = S.L.find((l) => l.r?.length); if (e) assert.ok(V.chronicle(w, { who: e.r![0], n: 1 })!.rows.length === 1); assert.equal(V.residents(w)!.rows.length, keys(S.r).length);
    assert.equal(V.offices(w)!.rows.length, keys(S.of).length); const E = V.electionCalendar(w)!; assert.equal(E.rows.length, S.cal.length); assert.equal(new Set([...E.later.flatMap((q) => q.of.map((o) => o.of)), ...E.rows.filter((q) => q.k === 'vote').map((q) => q.of!.of)]).size, ELECTED.length, 'minden választott tisztségnek van időpontja'); assert.ok(E.later.every((q) => q.d > w.day)); assert.equal(V.environment(w)!.rows.length, 18); if (c.y === 2027) assert.ok(V.chronicle(w)!.rows.some((r) => r.pre));
  }
});

test('elnökválasztás: a település eredménye mellett a megyéé, és a megye dokumentált múltja', () => {
  for (const c of cases()) {
    const R = V.results(c.w)!, P = R.rows.filter((r) => r.pres); assert.ok(R.past.length >= 7); for (const p of R.past) { assert.ok(Math.abs(p.rows[0].v.v + p.rows[1].v.v - 1) < 1e-3); assert.ok(['documented', 'estimated'].includes(p.rows[0].v.s)); } if (c.y === 2027) { assert.equal(P.length, 0); continue; }
    const a = P[0]; if (a.d === c.w.us!.el.ec?.d) { const s = a.rows.map((r) => r.county!.v); assert.ok(Math.abs(s[0] + s[1] - 1) < 1e-3); if (a.note.length > 1) assert.ok(a.note[1].includes(a.rows[0].county!.t), `${a.note[1]} / ${a.rows[0].county!.t}`); } for (const b of P) { const s = b.rows.map((r) => r.county!.v); assert.ok(Math.abs(s[0] + s[1] - 1) < 1e-3, 'régebbi elnökválasztásnál is áll a megyei arány'); }
  } assert.ok(cases().some((c) => V.results(c.w)!.rows.some((r) => r.pres && r.rows[0].county)));
});

test('a játékos lakója: ablak a motor esélyeivel, heti idő, testületi ügyek; elhunyt lakónál is értelmes', () => {
  // több lakó ablaka: a csak rajta múló lehetőség biztos, a többi esélye a szimulációé
  { const w = load(cases()[0].s), S = town(w); let own = 0, rest = 0; for (const i of keys(S.r)) { if (minor(w, i)) continue; S.me = i; const L = chancesOf(w, S, i); V.mine(w)!.window!.list.forEach((o, k) => { assert.ok(Math.abs(o.p.v - L[k].p) < 1e-3 && Math.abs(o.sim.v - L[k].sim) < 1e-3, `${i} ${o.i}`); assert.equal(o.own === 1, L[k].own === 1); if (o.own) { own++; assert.equal(o.p.v, 1); } else rest++; }); } assert.ok(own > 0 && rest > 0); }
  for (const c of cases().filter((x) => x.y !== 2032)) {
    const w = played(c), S = town(w), M = V.mine(w)!, W = myWindow(w)!; assert.ok(M.alive && M.card?.me && M.seat); assert.deepEqual(M.window!.list.map((o) => [o.i, o.p.v]), chancesOf(w, S, S.me!).map((o) => [o.i, Math.round(o.p * 1e4) / 1e4])); assert.equal(M.window!.open, W.open); assert.equal(M.effort.total, 5); assert.ok(M.votes.some((v) => v.k === 'budget' && v.p === undefined));
    const u = load(JSON.stringify(w)), T = town(u); assert.deepEqual(V.mine(u), M); assert.equal(fictionExec(u, { c: 'fic-vote', i: 'budget', yes: 0 }), null); assert.equal(V.mine(u)!.votes.find((v) => v.k === 'budget')!.said, 'nem');
    const r = T.r[T.me!]; T.a.push({ i: T.me!, n: r.n, b: r.b, d: u.day, fam: r.fam, car: [] }); delete T.r[T.me!]; const D = V.mine(u)!; assert.equal(D.alive, false); assert.equal(D.who.n, r.n); assert.equal(D.window, undefined);
    for (const [k, f] of Object.entries(VIEWS)) walk(f(w), (x, p) => { if (isWho(x) && x.kid) for (const q in x) assert.ok(KID_WHO.has(q), k + p); });
  }
});

test('ritka helyzetek: modul nélkül `null`, ismeretlen lakó, betöltetlen tisztség, eladó cégrész, helyi lista, nevesincs régi lakó, 18 év alatti negatív kapcsolata', () => {
  const none = load((cases(), plain)); for (const [k, f] of Object.entries(VIEWS)) assert.equal(f(none), null, k); assert.equal(V.residentCard(none, 'n1'), null);
  const c = cases()[0], w = load(c.s), S = town(w), G = keys(S.r).filter((i) => !minor(w, i) && S.r[i].loc < 0), kid = keys(S.r).find((i) => minor(w, i))!; assert.equal(V.residentCard(w, 'n99999'), null); assert.equal(V.residentCard(w, '__proto__'), null);
  S.of.FM = { ...S.of.FM, h: '' }; const b = keys(S.b).find((k) => S.b[k].loc < 0)!; S.b[b].o = [['x', 1]]; S.c['es:' + b] = w.day; S.c['eq:' + b] = 1; S.c[`ow:${b}:${kid}`] = 0.5; S.mv.push({ i: 1, n: 'Két Negyed Listája', h: G[0], pos: [0.5, 0.5, 0.5, 0.5], m: G.slice(0, 4), since: w.day, w: 0 }); S.el.push({ d: w.day, of: 'FM', s: [['n9999', 0.6], [G[1], 0.4]], to: 0.2, m: 0.2 }); S.r[G[1]].car.push([w.day, 'Z', 'b999'], [w.day, 'M', '0'], [w.day, 'X', 'G:NY']);
  setTie(S, kid, G[2], -0.4); const F = V.firms(w)!.rows.find((r) => r.b === b)!; assert.equal(F.seeking?.v, 1); assert.ok(!JSON.stringify(F).includes(`"${kid}"`), 'a kiskorú örökös nem szerepel'); assert.equal(F.owners[0].hu, 'külső tulajdonos');
  const o = V.offices(w)!.rows.find((r) => r.of === 'FM')!; assert.equal(o.who, undefined); assert.equal(V.townSheet(w)!.mayor, undefined); assert.equal(V.results(w)!.rows[0].rows[0].who!.n, OLD_NAME); assert.equal(V.parties(w)!.lists[0].members.length, 4); assert.equal(V.residents(w, { role: 'list' })!.rows.length, 4); assert.ok(V.relations(w)!.people.edges.every((e) => !(e.a === kid || e.b === kid) || e.v >= 0)); assert.ok(!(V.residentCard(w, kid) as V.KidCard).friends.some((f) => f.who.i === G[2]));
  // sérült állapot sem adhat ki tiltott adatot 18 év alattiról; a modul pártja jelölt; megyei adat nélküli régebbi elnökválasztás mellett nem áll becslés
  S.r[kid].j = b; const n0 = V.chronicle(w)!.rows.length; S.L.push({ d: w.day, k: 'job', t: '{r0} munkát kapott.', why: ['1 ok'], r: [kid], wt: 1, src: 'sim' }); assert.ok(!V.firms(w)!.rows.some((r) => r.known.some((p) => p.i === kid))); assert.equal(V.chronicle(w)!.rows.length, n0); assert.ok(!(V.residentCard(w, kid) as V.KidCard).events.some((e) => e.k === 'job')); S.L.pop(); delete S.r[kid].j;
  const pa = { ...w.us!.par[2], id: 'USA-u99', fic: 1 as const, real: 0 as const }; w.us!.par.push(pa); S.mv[0].pa = pa.id; const l = V.parties(w)!.lists[0].party!; assert.equal(l.fic, 1); assert.equal(l.mark, ficOf(c.id).badge); assert.equal(l.s, 'simulated');
  const late = cases().find((x) => x.y === 2032)!, z = load(late.s), P = town(z).el.find((e) => e.of === 'P')!; { const { c: _, ...old } = P; town(z).el.unshift({ ...old, d: P.d - 1461 }); } const Q = V.results(z)!.rows.filter((r) => r.pres); assert.ok(Q[0].rows[0].county && !Q[1].rows[0].county);
  for (const [k, v] of all(w)) if (k !== 'mine') assert.deepEqual(JSON.parse(JSON.stringify(v)), v, k); S.sb = 1; assert.equal(V.budget(w)!.mod.sandbox, 1);
});

test('szűrők: a lakók listája család, hely, korcsoport, szerep és szöveg szerint', () => {
  for (const c of cases()) {
    const w = c.w, S = town(w), fam = S.r[keys(S.r)[0]].fam, ids = (f: V.ResidentFilter): Rid[] => V.residents(w, f)!.rows.map((r) => r.who.i), want = (f: (i: Rid) => boolean): Rid[] => keys(S.r).filter(f), same = (a: Rid[], b: Rid[], m: string): void => assert.deepEqual([...a].sort(), [...b].sort(), m);
    same(ids({ fam }), want((i) => S.r[i].fam === fam), 'család'); same(ids({ at: 'away' }), want((i) => S.r[i].loc >= 0), 'máshol'); same(ids({ role: 'office' }), want((i) => S.r[i].ek !== undefined || keys(S.of).some((o) => S.of[o].h === i)), 'tisztség'); same(ids({ role: 'owner' }), want((i) => !minor(w, i) && keys(S.b).some((b) => S.b[b].o.some((o) => o[0] === i))), 'tulajdonos');
    same(ids({ group: 'kid' }), want((i) => minor(w, i)), 'gyerek'); const n = S.r[keys(S.r)[2]].n; assert.ok(ids({ q: n.toUpperCase() }).includes(keys(S.r)[2])); const K = V.residents(w, { by: 'wealth' })!.rows as V.AdultRow[]; assert.ok(K.every((r, i) => i === 0 || r.w.v <= K[i - 1].w.v));
  }
});

test('futásidő: a 25 éves világon bemelegítve minden nézet legkisebb mért ideje a célérték (2 ms) tágított határa alatt', (t) => {
  for (const c of cases().filter((x) => x.y === 2052)) {
    const w = played(c), S = town(w), A = keys(S.r).find((i) => !minor(w, i))!, K = keys(S.r).find((i) => minor(w, i)), F: Record<string, () => unknown> = Object.fromEntries(Object.entries(VIEWS).map(([k, f]) => [k, () => f(w)])); F.adult = () => V.residentCard(w, A); if (K) F.kid = () => V.residentCard(w, K); const out: string[] = [];
    for (const k in F) { for (let i = 0; i < 20; i++) F[k](); let b = Infinity; for (let i = 0; i < 40; i++) { const t0 = performance.now(); F[k](); b = Math.min(b, performance.now() - t0); } out.push(`${k} ${b.toFixed(2)}`); assert.ok(b < 10, `${c.id} ${k}: ${b.toFixed(2)} ms`); }
    t.diagnostic(`${c.id}: ${out.join(', ')} ms`);
  }
});
