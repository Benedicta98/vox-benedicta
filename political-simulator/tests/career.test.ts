/** Helyi politikai pálya: indulás, jelöltség, választás, polgármesteri döntések, helyi ügyek és az országos pályára lépés. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec } from '../src/game/commands.ts'; import { stateHash } from '../src/core/hash.ts';
import { ROWS, isMixed } from '../src/local/data.ts'; import { localElectionDay } from '../src/local/rules.ts';
import { LOCAL_EVENTS, canStartIn, collects, councilSupport, ledKey, recommendations, wardRecommendations } from '../src/local/career.ts';
import { TAX_MAX, govOf, keyOf } from '../src/local/gov.ts';
import { party } from '../src/game/context.ts';
import type { LocalCareer, World } from '../src/world/types.ts';

const town = (name: string): number => ROWS.findIndex((r) => r.n === name && isMixed(r));
const cfg = (name: string, bloc: string, seed = 'career'): NewGame => ({ seed, mode: 'real', country: 'HUN', scenario: 'hu-2026-12', character: { name: 'Próba Anna', sex: 1, age: 41, focus: 'organiser', issue: 'health' }, local: { town: town(name), bloc } });
const until = (w: World, d: number): void => { while (w.day < d) tick(w); };
const E29 = localElectionDay(2029)!;
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);

test('helyi pályán a játékos országos tisztség nélkül indul, csak ott, ahol a modell ezt támogatja', () => {
  const w = newGame(cfg('Gödöllő', 'FUGG')), p = w.player!, me = w.nation.actors[p.actor]; assert.equal(p.party, null); assert.ok(p.local); assert.equal(p.local!.office, ''); assert.equal(p.local!.town, town('Gödöllő')); assert.equal(me.role, 'helyi politikus'); assert.equal(me.party, null);
  assert.ok(!w.nation.parties.some((x) => x.leader === p.actor), 'nem pártelnök'); assert.equal(ledKey(w), null);
  const small = ROWS.findIndex((r) => !isMixed(r)); assert.equal(canStartIn(small), false); assert.throws(() => newGame({ ...cfg('Gödöllő', 'FUGG'), local: { town: small, bloc: 'FUGG' } }));
  const m = newGame(cfg('Szeged', 'TISZA')); assert.equal(m.player!.local!.bloc, 'TISZA'); assert.equal(m.player!.party, null); assert.ok(m.player!.local!.chapter > w.player!.local!.chapter, 'a párttag kész helyi szervezetre támaszkodhat');
  assert.equal(newGame(cfg('Szeged', 'NINCSILYEN')).player!.local!.bloc, 'FUGG');
  // országos parancs párt nélkül nem hajtható végre, de nem is omlik össze
  assert.equal(exec(w, { k: 'act', id: 'speech', issue: 'health', region: 'HU-PE' }).ok, false);
});

test('a jelöltséghez a törvény szerinti számú ajánlás kell, amelyet ismertséggel és szervezettel lehet összegyűjteni', () => {
  assert.equal(recommendations(-1), 5000); assert.equal(recommendations(town('Szeged')), 500); assert.equal(recommendations(town('Gödöllő')), 300);
  const g = ROWS[town('Gödöllő')]; assert.equal(wardRecommendations(town('Gödöllő')), Math.ceil((0.01 * g.v) / g.s[1]));
  const w = newGame(cfg('Gödöllő', 'FUGG')), lc = w.player!.local!; assert.ok(collects(lc, lc.town, true) < wardRecommendations(lc.town)); assert.equal(exec(w, { k: 'lrun', office: 'councillor', ward: 2 }).ok, false); assert.equal(lc.run, ''); assert.equal(exec(w, { k: 'lrun', office: 'capital' }).ok, false, 'főpolgármesternek csak fővárosi indulhat');
  let weeks = 0; while (collects(lc, lc.town, true) < wardRecommendations(lc.town) && weeks < 60) { for (let d = 0; d < 7; d++) tick(w); exec(w, { k: 'lact', id: 'door' }); exec(w, { k: 'lact', id: 'chapter' }); exec(w, { k: 'lact', id: 'forum' }); weeks++; }
  assert.ok(weeks > 0 && weeks < 30, `${weeks} hét munka után megvan az ajánlás`); const o = exec(w, { k: 'lrun', office: 'councillor', ward: 2 }); assert.ok(o.ok, o.text); assert.equal(lc.run, 'councillor'); assert.equal(lc.ward, 2);
  assert.equal(exec(w, { k: 'lrun', office: 'mayor', ward: 99 }).ok, collects(lc, lc.town) >= 300); assert.ok(lc.ward < g.s[1]); exec(w, { k: 'lrun', office: '' }); assert.equal(lc.run, '');
  // a heti idő véges, és a teendők hozama csökken, ha ugyanazt ismétlik
  const k0 = lc.known; exec(w, { k: 'lact', id: 'forum' }); const d1 = lc.known - k0; for (let n = 0; n < 12; n++) exec(w, { k: 'lact', id: 'forum' }); assert.ok(w.player!.actions >= 0); assert.equal(exec(w, { k: 'lact', id: 'forum' }).ok, false); assert.ok(d1 > 0);
  assert.equal(exec(w, { k: 'lact', id: 'govt' }).ok, false, 'a kormánnyal csak a polgármester egyeztet');
});

test('a választáson a játékos valódi jelölt: az ismertség számít, a győztes hivatalba lép, a vesztes nem', () => {
  const base = newGame(cfg('Gödöllő', 'FUGG', 'career-el')), i = town('Gödöllő'); until(base, E29 - 1);
  const run = (known: number, chapter: number, office: string): World => { const w = structuredClone(base), lc = w.player!.local!; lc.known = known; lc.chapter = chapter; lc.run = office as 'mayor'; lc.ward = 1; tick(w); return w; };
  const A = run(0.95, 0.9, 'mayor'), B = run(0.03, 0.05, 'mayor'), ra = A.local!.last!.you!, rb = B.local!.last!.you!; assert.equal(ra.office, 'mayor'); assert.ok(ra.share > rb.share + 150, `ismert jelölt ${ra.share}‰, ismeretlen ${rb.share}‰`); assert.equal(rb.won, false); assert.ok(rb.place > 1); assert.ok(ra.alt && rb.alt, 'a polgármesterjelölt a választókerületében is indult');
  assert.equal(B.player!.local!.office, rb.alt!.won ? 'councillor' : ''); assert.notEqual(B.local!.names[i], 'Próba Anna'); assert.equal(B.local!.gov![keyOf(i)].you, undefined);
  if (ra.won) { assert.equal(A.player!.local!.office, 'mayor'); assert.equal(A.local!.mayor[i], 'FUGG'); assert.equal(A.local!.names[i], 'Próba Anna'); assert.equal(A.local!.gov![keyOf(i)].you, true); assert.equal(ledKey(A), keyOf(i)); assert.equal(A.local!.share[i], ra.share); }
  assert.equal(A.player!.local!.run, ''); assert.match(A.player!.log.at(-1)!.text, /polgármester/);
  // képviselőjelöltként: a kerület eredménye a játékosé, és a testületben megjelenik a mandátum
  const C = run(0.95, 0.9, 'councillor'), rc = C.local!.last!.you!; assert.equal(rc.office, 'councillor'); if (rc.won) { assert.equal(C.player!.local!.office, 'councillor'); assert.equal(C.local!.wards[i][1], 'FUGG'); assert.ok((C.local!.council[i].find((x) => x[0] === 'FUGG')?.[1] ?? 0) >= 1); } else assert.equal(C.player!.local!.office, '');
  // aki nem jelentkezik, nem szerepel a választáson, és a világ többi része ugyanaz marad, mint játékos nélkül
  const D = run(0.5, 0.5, ''); assert.equal(D.local!.last!.you!.office, ''); assert.equal(D.player!.local!.office, '');
});

test('pártjelöltként a párt jelöltjének helyén indul, és hivatalban lévő polgármesterként külön jelentkezés nélkül újraindul', () => {
  const base = newGame(cfg('Szeged', 'TISZA', 'career-p')), i = town('Szeged'); until(base, E29 - 1);
  const w = structuredClone(base), lc = w.player!.local!; lc.known = 0.9; lc.chapter = 0.9; lc.run = 'mayor'; tick(w); const r = w.local!.last!.you!; assert.equal(r.office, 'mayor'); assert.ok(r.share > 0);
  const n = w.local!.last!.race[i].filter(([b]) => b === 'TISZA').length; assert.equal(n, 1, 'a pártnak egy jelöltje van, nem kettő');
  // hivatalban lévő polgármester: beállítjuk, majd a következő választásig futtatjuk
  const m = structuredClone(base), ml = m.player!.local!, st = m.local!; ml.office = 'mayor'; ml.known = 0.9; ml.chapter = 0.8; st.mayor[i] = 'TISZA'; st.names[i] = 'Próba Anna'; st.since[i] = 2028; st.gov![keyOf(i)].you = true; st.gov![keyOf(i)].sat = 70; tick(m);
  const rm = m.local!.last!.you!; assert.equal(rm.office, 'mayor', 'külön jelentkezés nélkül is indul'); assert.equal(m.player!.local!.office, rm.won ? 'mayor' : rm.alt?.won ? 'councillor' : ''); if (rm.won) { assert.equal(m.local!.names[i], 'Próba Anna'); assert.equal(m.local!.since[i], 2028, 'a hivatalba lépés éve megmarad'); assert.equal(m.player!.local!.terms, 1); }
});

test('polgármesteri döntések: a törvényi korlátok érvényesülnek, és többség nélkül csak részben mennek át', () => {
  const w = newGame(cfg('Gödöllő', 'TISZA', 'career-m')), i = town('Gödöllő'), lc = w.player!.local!, st = w.local!, g = govOf(st, i)!; assert.equal(exec(w, { k: 'lbudget', tax: 1 }).ok, false, 'csak a polgármester dönthet');
  lc.office = 'mayor'; st.mayor[i] = 'TISZA'; g.you = true; st.council[i] = [['TISZA', 14]]; assert.ok(councilSupport(w, i) > 0.9);
  assert.ok(exec(w, { k: 'lbudget', tax: 5, res: 2, spend: [3, 1, 1, 1, 1, 1, 2] }).ok); assert.equal(g.tax, TAX_MAX, 'az iparűzési adó kulcsa nem lehet 2% felett'); assert.equal(g.res, 1); assert.ok(Math.abs(sum(g.spend) - 1) < 1e-9); assert.ok(Math.abs(g.spend[0] - 0.3) < 1e-9);
  exec(w, { k: 'lbudget', tax: 1, res: 0.5 }); assert.equal(g.tax, 1); const opp = w.nation.parties.find((p) => p.active && !w.nation.government!.parties.includes(p.id) && p.id !== 'TISZA')!.id; st.council[i] = [[opp, 14]]; const s = councilSupport(w, i); assert.ok(s < 0.5);
  exec(w, { k: 'lbudget', tax: 2 }); assert.ok(g.tax > 1 && g.tax < 2, `többség nélkül csak részben: ${g.tax}`);
  const inf = w.player!.influence; g.proj = []; g.wait = {}; g.done = {}; assert.ok(exec(w, { k: 'lproj', id: 'park', fin: 'own' }).ok); assert.equal(w.player!.influence, inf - 6, 'többség nélkül a beruházáshoz alku kell'); assert.ok(g.proj.some((p) => p.id === 'park'));
  w.player!.influence = 2; assert.equal(exec(w, { k: 'lproj', id: 'roads', fin: 'own' }).ok, false);
  // egyeztetés a kormánnyal: javítja a viszonyt
  w.player!.actions = 9; assert.ok(exec(w, { k: 'lact', id: 'govt' }).ok); assert.ok((g.relBoost ?? 0) > 0);
});

test('helyi ügyek: a polgármester dönt, határidő után a hivatal az alapértelmezett megoldást választja', () => {
  const w = newGame(cfg('Gödöllő', 'FUGG', 'career-ev')), i = town('Gödöllő'), lc = w.player!.local!, st = w.local!, g = govOf(st, i)!; lc.office = 'mayor'; st.mayor[i] = 'FUGG'; st.names[i] = 'Próba Anna'; g.you = true;
  assert.equal(exec(w, { k: 'levent', opt: 0 }).ok, false); for (const e of LOCAL_EVENTS) { assert.ok(e.options.length >= 2 && e.title && e.body); for (const o of e.options) { const c = structuredClone(g), l = structuredClone(lc); c.proj = [{ id: 'park', left: 5, fin: 'own' }]; o.fx(c, l); assert.ok(c.q.every((v) => v >= 0 && v <= 1) && c.debt >= 0 && c.tax >= 0 && c.sat >= 5 && c.sat <= 95 && Math.abs(sum(c.spend) - 1) < 1e-9, `${e.kind}/${o.label}`); } }
  lc.pending = { kind: 'pipe', day: w.day, due: w.day + 21 }; const d0 = g.debt; assert.ok(exec(w, { k: 'levent', opt: 1 }).ok); assert.equal(lc.pending, undefined); assert.ok(g.debt > d0); assert.match(g.log.at(-1)!.text, /Csőtörés/);
  lc.pending = { kind: 'storm', day: w.day, due: w.day + 3 }; const q3 = g.q[3]; for (let d = 0; d < 5; d++) tick(w); assert.equal(lc.pending, undefined); assert.ok(g.q[3] < q3); assert.match(w.player!.log.at(-1)!.text, /a hivatal döntött helyetted/);
  // hosszabb távon maguktól is érkeznek ügyek, és a játék megáll miattuk
  let seen = 0, paused = 0; for (let d = 0; d < 900; d++) { const p = tick(w), pe = (lc as LocalCareer).pending; if (pe && pe.day === w.day) { seen++; if (p === 'decision') paused++; exec(w, { k: 'levent', opt: 0 }); } } assert.ok(seen >= 1, 'két és fél év alatt legalább egy helyi ügy'); assert.equal(paused, seen);
});

test('országos pályára lépés: pártalapítás helyi bázissal, illetve a saját párt elnöksége', () => {
  const w = newGame(cfg('Szeged', 'FUGG', 'career-n')), p = w.player!, lc = p.local!, i = town('Szeged'); assert.equal(exec(w, { k: 'lnational', how: 'found', party: { name: 'Városok Szövetsége' } }).ok, false, 'polgármesteri múlt vagy ismertség nélkül nem megy');
  lc.office = 'mayor'; lc.known = 0.8; w.local!.mayor[i] = 'FUGG'; w.local!.names[i] = 'Próba Anna'; w.local!.gov![keyOf(i)].you = true; p.influence = 5; assert.equal(exec(w, { k: 'lnational', how: 'found', party: {} }).ok, false, 'befolyás kell hozzá'); p.influence = 40;
  const o = exec(w, { k: 'lnational', how: 'found', party: { name: 'Városok Szövetsége', short: 'Városok', color: '#2f8f6b' } }); assert.ok(o.ok, o.text); const P = party(w.nation, p.party!)!; assert.equal(P.leader, p.actor); assert.equal(P.name, 'Városok Szövetsége'); assert.equal(p.founded, true); assert.equal(lc.office, 'mayor', 'a helyi tisztség megmarad');
  const home = w.nation.cons[ROWS[i].o], other = w.nation.cons.find((c) => c.region !== home.region)!; assert.ok(home.base[P.id] > other.base[P.id], 'a saját választókerületben erősebb a kiinduló bázis');
  for (let d = 0; d < 120; d++) tick(w); assert.ok((w.nation.support[P.id] ?? 0) > 0); p.actions = 9; assert.ok(exec(w, { k: 'act', id: 'fundraise' }).ok, 'az országos teendők elérhetők'); assert.equal(exec(w, { k: 'lnational', how: 'found', party: {} }).ok, false);
  // miniszterelnökként a polgármesteri tisztség megszűnik
  w.nation.government!.pm = p.actor; tick(w); assert.equal(lc.office, ''); assert.equal(w.local!.gov![keyOf(i)].you, undefined); assert.notEqual(w.local!.names[i], 'Próba Anna');
  // pártelnökség: a tisztújítás kimenetele bizonytalan, de következetes, és évente egyszer próbálható
  const m = newGame(cfg('Szeged', 'TISZA', 'career-l')), mp = m.player!, ml = mp.local!; mp.influence = 60; ml.office = 'mayor'; ml.chapter = 1; m.nation.actors[mp.actor].fame = 0.95; const T = party(m.nation, 'TISZA')!, old = T.leader, r = exec(m, { k: 'lnational', how: 'lead' }); assert.ok(r.ok, r.text);
  if (mp.party) { assert.equal(mp.party, 'TISZA'); assert.equal(T.leader, mp.actor); assert.equal(m.nation.actors[old].role, m.nation.actors[old].q ? 'volt pártelnök' : 'alelnök'); /* valós elődnek a program nem ad új párttisztséget */ } else { assert.equal(T.leader, old); assert.match(r.text, /alulmaradtál/); assert.equal(exec(m, { k: 'lnational', how: 'lead' }).ok, false, 'egy éven belül nem ismételhető'); }
  assert.equal(mp.influence, 45);
});

test('a helyi pálya visszajátszható, és évtizedeken át hibátlanul fut', () => {
  const play = (w: World, days: number): void => { for (let d = 0; d < days; d++) { tick(w); const lc = w.player!.local!; if (d % 7 === 3) { exec(w, { k: 'lact', id: d % 14 === 3 ? 'door' : 'chapter' }); exec(w, { k: 'lact', id: 'cause', area: d % 5 }); } if (d % 211 === 40 && !lc.run) exec(w, { k: 'lrun', office: lc.office === 'councillor' || lc.known > 0.6 ? 'mayor' : 'councillor', ward: 0, county: true }); if (lc.pending) exec(w, { k: 'levent', opt: d % 2 }); if (d % 365 === 200 && ledKey(w)) { exec(w, { k: 'lbudget', tax: 1.4 + (d % 3) * 0.2 }); exec(w, { k: 'lproj', id: d % 2 ? 'park' : 'roads', fin: 'grant' }); } } };
  const a = newGame(cfg('Vác', 'TISZA', 'career-r')); play(a, 1100); const b = newGame(cfg('Vác', 'TISZA', 'career-r')), q = [...a.commands]; assert.ok(q.some((x) => (x.c as { k: string }).k === 'lrun'));
  for (let d = 0; d < 1100; d++) { tick(b); while (q.length && q[0].day === b.day) exec(b, q.shift()!.c); } assert.equal(stateHash(a), stateHash(b), 'a parancsnaplóból ugyanaz a világ áll elő');
  const c = JSON.parse(JSON.stringify(a)) as World; for (let d = 0; d < 200; d++) { tick(a); tick(c); } assert.equal(stateHash(a), stateHash(c), 'mentésből folytatva ugyanoda jut');
  play(a, 365 * 22); const lc = a.player!.local!; assert.ok(lc.known >= 0 && lc.known <= 1 && lc.chapter >= 0 && lc.chapter <= 1); assert.ok(['', 'councillor', 'mayor', 'capital'].includes(lc.office)); assert.ok(a.nation.elections.filter((e) => e.kind === 'local').length >= 5, 'öt önkormányzati választás lezajlott');
  const led = Object.values(a.local!.gov!).filter((g) => g.you).length; assert.equal(led, ledKey(a) ? 1 : 0, 'legfeljebb egy települést vezet a játékos');
});
