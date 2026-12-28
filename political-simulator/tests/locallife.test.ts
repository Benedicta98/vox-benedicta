/** Önkormányzati élet: időközi választások, testületi szavazások és koalíciók, éves költségvetés, helyi kampány, kistelepülési modell. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { newGame, type NewGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { exec } from '../src/game/commands.ts'; import { stateHash } from '../src/core/hash.ts';
import { ROWS, isMixed } from '../src/local/data.ts'; import { localElectionDay } from '../src/local/rules.ts';
import { keyOf, projectBlock, PROJECTS } from '../src/local/gov.ts';
import { mayorIsDocumented } from '../src/local/sim.ts';
import { BY_RULES, VACANT, bysOf, callBy, coalOf, majority, partnerPrice, stance, whyText } from '../src/local/life.ts';
import { CAMP_DAYS, campFactors, campLeft, campMult, campScore } from '../src/local/camp.ts';
import { isSmall, smallView } from '../src/local/small.ts';
import { homeCons, natOf } from '../src/career/national.ts';
import type { World } from '../src/world/types.ts';

const town = (name: string): number => ROWS.findIndex((r) => r.n === name && isMixed(r));
const cfg = (name: string, bloc: string, seed = 'life'): NewGame => ({ seed, mode: 'real', country: 'HUN', scenario: 'hu-2026-12', character: { name: 'Próba Anna', sex: 1, age: 36, focus: 'orator', issue: 'health' }, local: { town: town(name), bloc } });
const until = (w: World, d: number): void => { while (w.day < d) tick(w); };
const wd = (d: number): number => (((d + 4) % 7) + 7) % 7, sum = (l: [string, number][]): number => l.reduce((a, x) => a + x[1], 0), E29 = localElectionDay(2029)!;
/** Polgármesteri állás beállítása az egységtesztekhez. */
const mayor = (w: World, known = 0.8, chapter = 0.7): void => { const lc = w.player!.local!, i = lc.town; lc.office = 'mayor'; lc.known = known; lc.chapter = chapter; lc.terms = 1; w.local!.mayor[i] = lc.bloc; w.local!.names[i] = 'Próba Anna'; w.local!.gov![keyOf(i)].you = true; };
const BASE = (() => { const w = newGame(cfg('Szolnok', 'TISZA')); until(w, w.day + 45); return w; })();
const fork = (f?: (w: World) => void): World => { const w = structuredClone(BASE); f?.(w); return w; };

test('lemondás után időközi választás: a tisztség betöltetlen, a szavazás vasárnap van, az eredményt a helyi választási modell adja', () => {
  assert.equal(BY_RULES.reg.v, 34); assert.match(BY_RULES.mayor.url, /^https:\/\/www\.valasztas\.hu\//); assert.equal(BY_RULES.lag.model, true);
  const w = fork((x) => mayor(x)), st = w.local!, lc = w.player!.local!, i = lc.town, key = keyOf(i), bloc0 = st.mayor[i];
  assert.equal(exec(w, { k: 'lresign' }).ok, true); assert.equal(lc.office, ''); assert.equal(exec(w, { k: 'lresign' }).ok, false);
  const b = bysOf(w, key)[0]; assert.ok(b); assert.equal(b.kind, 'mayor'); assert.equal(wd(b.day), 0, 'vasárnap'); assert.ok(b.day - w.day >= 100 && b.day - w.day < 107); assert.match(whyText(b.why), /lemondott/);
  assert.equal(st.names[i], VACANT); assert.equal(st.mayor[i], bloc0, 'a tömb az időközi választásig a megüresedés előtti'); assert.equal(st.gov![key].you, undefined); assert.notEqual(st.gov![key].life?.vacant, undefined); assert.match(w.player!.log.at(-1)!.text, /időközi választás/);
  until(w, b.day + 1); assert.equal(bysOf(w, key).length, 0); const d = st.byDone!.at(-1)!; assert.equal(d.key, key); assert.equal(st.mayor[i], d.win); assert.notEqual(st.names[i], VACANT); assert.ok(st.names[i].length > 4); assert.equal(d.name, st.names[i]);
  assert.ok(d.race.length >= 2 && d.race[0][1] >= d.race[1][1]); assert.equal(st.gov![key].life?.vacant, undefined); assert.ok(w.nation.news.some((x) => /időközi választás/.test(x.title) && /Szimulált/.test(x.body)));
  assert.equal(mayorIsDocumented(st, i), false, 'az időközi választáson megválasztott polgármester kitalált szereplő');
});

test('megüresedő képviselői hely: egyéni kerületben időközi választás, kompenzációs listáról a soron következő lép be', () => {
  const w = fork(), st = w.local!, lc = w.player!.local!, i = lc.town, key = keyOf(i), size = sum(st.council[i]);
  lc.office = 'councillor'; lc.via = 'ward'; lc.ward = 2; assert.ok(exec(w, { k: 'lresign' }).ok); const b = bysOf(w, key)[0]; assert.equal(b.kind, 'ward'); assert.equal(b.ward, 2); assert.equal(b.prev, st.wards[i][2]);
  until(w, b.day + 1); assert.equal(st.wards[i][2], st.byDone!.at(-1)!.win); assert.equal(sum(st.council[i]), size, 'a testület létszáma nem változik'); assert.ok(st.council[i].every((x) => x[1] > 0));
  lc.office = 'councillor'; lc.via = 'list'; assert.ok(exec(w, { k: 'lresign' }).ok); assert.equal(bysOf(w, key).length, 0); assert.match(w.player!.log.at(-1)!.text, /kompenzációs lista/);
});

test('a játékos elindulhat az időközi választáson: az ajánlásoknak a 34. napig kell összegyűlniük, az eredmény a szavazatokból következik', () => {
  const mk = (known: number, chapter: number): { w: World; day: number } => { const w = fork(), lc = w.player!.local!; lc.known = known; lc.chapter = chapter; const b = callBy(w, keyOf(lc.town), 'mayor', 'próba')!; assert.ok(b); return { w, day: b.day }; };
  const a = mk(0.95, 0.9), pa = a.w.player!, la = pa.local!, key = keyOf(la.town); assert.equal(exec(a.w, { k: 'lby', kind: 'ward' }).ok, false, 'nincs kitűzött kerületi választás'); assert.ok(exec(a.w, { k: 'lby', kind: 'mayor' }).ok); assert.equal(la.byRun?.reg, undefined);
  until(a.w, a.day - 34); tick(a.w); assert.equal(la.byRun?.reg, true, 'nyilvántartásba vették'); until(a.w, a.day + 1); const d = a.w.local!.byDone!.at(-1)!; assert.ok(d.you, 'a játékos szerepel az eredményben'); assert.ok(d.you!.share > 250, `a játékos aránya ${d.you!.share}`); assert.equal(la.byRun, undefined);
  if (d.you!.won) { assert.equal(la.office, 'mayor'); assert.equal(a.w.local!.names[la.town], 'Próba Anna'); assert.equal(a.w.local!.gov![key].you, true); assert.equal(d.win, la.bloc); } else { assert.equal(la.office, ''); assert.notEqual(a.w.local!.names[la.town], 'Próba Anna'); }
  const z = mk(0.01, 0.01), lz = z.w.player!.local!; assert.ok(exec(z.w, { k: 'lby', kind: 'mayor' }).ok); until(z.w, z.day - 33); assert.equal(lz.byRun, undefined); assert.match(z.w.player!.log.at(-1)!.text, /Nem gyűlt össze/); assert.equal(exec(z.w, { k: 'lby', kind: 'mayor' }).ok, false, 'a határidő után nem lehet jelentkezni');
  until(z.w, z.day + 1); assert.equal(z.w.local!.byDone!.at(-1)!.you, undefined);
});

test('összeférhetetlenség: a képviselővé választott polgármester helyére időközi választást tartanak; az általános választás előtt nincs időközi', () => {
  const w = fork(), p = w.player!, lc = p.local!, key = keyOf(lc.town), E = w.countries.HUN.nextElection; until(w, E - 75); mayor(w); natOf(p).run = { cons: homeCons(lc), how: 'party', day: w.day, state: 'list', rank: 3 }; until(w, E);
  assert.ok(p.nat!.mp); assert.equal(lc.office, ''); const b = bysOf(w, key)[0]; assert.ok(b, 'a megüresedett polgármesteri tisztségre időközi választás van kitűzve'); assert.match(whyText(b.why), /országgyűlési képviselővé/); assert.equal(w.local!.names[lc.town], VACANT);
  until(w, b.day + 1); assert.notEqual(w.local!.names[lc.town], VACANT);
  // ha az általános választás előbb van, mint az időközi lehetne, a tisztség addig betöltetlen marad
  const v = fork(), lv = v.player!.local!; until(v, E29 - 60); mayor(v); assert.ok(exec(v, { k: 'lresign' }).ok); assert.equal(bysOf(v, keyOf(lv.town)).length, 0); assert.equal(v.local!.names[lv.town], VACANT); assert.match(v.player!.log.at(-1)!.text, /általános választásig betöltetlen/);
  until(v, E29 + 1); assert.notEqual(v.local!.names[lv.town], VACANT); assert.ok(v.local!.mayor[lv.town]); assert.ok(v.local!.names[lv.town].length > 4);
});

test('testület és koalíció: többség nélkül a költségvetés elbukik, a koalíciónak ára van, a megszegett megállapodás felbomlik', () => {
  const w = fork((x) => mayor(x)), st = w.local!, p = w.player!, lc = p.local!, i = lc.town, key = keyOf(i), g = st.gov![key]; p.influence = 40;
  st.council[i] = [['FIDESZ', 6], ['TISZA', 6], ['CIV', 3]]; assert.deepEqual(majority(w, key), { own: 7, partners: 0, tot: 16, has: false }); assert.equal(stance(w, key, 'TISZA'), 1); assert.ok(stance(w, key, 'FIDESZ') < 0.2); assert.equal(stance(w, key, 'CIV'), 0.5);
  assert.equal(partnerPrice(w, key, 'FIDESZ').ok, false, 'az országos ellenfél nem köt megállapodást'); assert.equal(exec(w, { k: 'lsess', what: 'coal', bloc: 'FIDESZ' }).ok, false); assert.equal(p.influence, 40);
  const pr = partnerPrice(w, key, 'CIV'), before = g.spend[pr.a]; assert.ok(pr.ok && pr.share >= 0.02); const r = exec(w, { k: 'lsess', what: 'coal', bloc: 'CIV' }); assert.ok(r.ok, r.text); assert.equal(p.influence, 36); assert.ok(g.spend[pr.a] > before, 'a partner területe többet kap'); assert.ok(Math.abs(g.spend.reduce((a, v) => a + v, 0) - 1) < 1e-9);
  assert.equal(majority(w, key).has, true); assert.equal(stance(w, key, 'CIV'), 0.95); assert.ok(coalOf(w, key).CIV.f > before);
  // a koalícióval a költségvetés átmegy: a saját tömb és a partner egységesen szavaz
  const v = exec(w, { k: 'lsess', what: 'budget' }); assert.ok(v.ok); const fy = g.life!.fy!; assert.equal(fy.ok, true); const cv = g.life!.votes!.at(-1)!; assert.equal(cv.what, 'budget'); assert.ok(cv.ok && cv.yes >= 10 && cv.yes + cv.no === 16); assert.deepEqual(cv.by.find((x) => x[0] === 'CIV'), ['CIV', 3, 3]); assert.equal(exec(w, { k: 'lsess', what: 'budget' }).ok, false, 'az elfogadott költségvetésről nem szavaznak újra');
  // a megállapodás megszegése: a kiemelt terület a megállapodottnál kevesebbet kap
  const s = g.spend.slice(); s[pr.a] = 0.01; const t = s.reduce((a, x) => a + x, 0); g.spend = s.map((x) => x / t); const m0 = Math.floor(w.day / 1); until(w, m0 + 32); assert.equal(coalOf(w, key).CIV, undefined); assert.equal(majority(w, key).has, false); assert.ok(stance(w, key, 'CIV') < 0.5, 'a volt partner egy évig bizalmatlan'); assert.ok(p.log.some((x) => /Megszegted a megállapodást/.test(x.text)));
});

test('költségvetési holtpont: három elutasítás után kényszerű megegyezés, válságban a testület feloszlik és új testületet választanak', () => {
  const mk = (sat: number): World => { const w = fork((x) => mayor(x)), st = w.local!, i = w.player!.local!.town; st.council[i] = [['FIDESZ', 9], ['TISZA', 6]]; st.gov![keyOf(i)].sat = sat; st.gov![keyOf(i)].tax = 2; return w; };
  const a = mk(60), g = a.local!.gov![keyOf(a.player!.local!.town)], key = keyOf(a.player!.local!.town); a.player!.influence = 0;
  const r1 = exec(a, { k: 'lsess', what: 'budget' }); assert.ok(r1.ok); assert.match(r1.text, /elutasította/); assert.equal(g.life!.fy!.ok, false); assert.match(projectBlock(a, key, g, PROJECTS[0].id), /költségvetés nélkül/); assert.equal(exec(a, { k: 'lsess', what: 'budget' }).ok, false, 'egy héten belül nem tárgyalják újra'); assert.equal(exec(a, { k: 'lsess', what: 'budget', push: true }).ok, false, 'az alkuhoz befolyás kell');
  until(a, a.day + 8); exec(a, { k: 'lsess', what: 'budget' }); assert.equal(g.life!.fy!.ok, false); until(a, a.day + 8); exec(a, { k: 'lsess', what: 'budget' });
  assert.equal(g.life!.fy!.ok, true, 'a harmadik elutasítás után kényszerű megegyezés születik'); assert.equal(g.life!.fy!.tries, 3); assert.ok(g.life!.forced, 'a testület módosítása érvényben van'); assert.ok(g.tax <= 1.5, 'az adó nem maradhat a javasolt szinten'); assert.ok(g.spend[g.life!.forced!.a] >= g.life!.forced!.f - 0.005); assert.equal(projectBlock(a, key, g, PROJECTS[0].id).includes('költségvetés nélkül'), false); assert.equal(bysOf(a, key).length, 0);
  // válságban lévő településen a többség a feloszlást választja: időközi választáson új testület és polgármester
  const b = mk(25), kb = keyOf(b.player!.local!.town), lb = b.player!.local!, i = lb.town; for (let k = 0; k < 3; k++) { exec(b, { k: 'lsess', what: 'budget' }); until(b, b.day + 8); }
  const by = bysOf(b, kb)[0]; assert.ok(by, 'a testület kimondta a feloszlását'); assert.equal(by.kind, 'council'); assert.equal(lb.office, 'mayor', 'a polgármester a választásig hivatalban marad'); assert.equal(exec(b, { k: 'lby', kind: 'mayor' }).ok, false, 'hivatalban lévőként külön jelentkezés nélkül indul');
  const shape = ROWS[i].s; until(b, by.day + 1); const d = b.local!.byDone!.at(-1)!; assert.equal(d.kind, 'council'); assert.equal(b.local!.wards[i].length, shape[1]); assert.equal(sum(b.local!.council[i]), shape[0]); assert.ok(d.you, 'a hivatalban lévő polgármester jelölt volt'); assert.equal(lb.office, d.you!.won ? 'mayor' : ''); assert.equal(b.local!.gov![kb].life?.forced, undefined);
});

test('megfigyelt világ tíz évig: a hivatal vezette településeken is zajlik az élet; valós személyhez nem kapcsolódik kitalált haláleset vagy lemondás', () => {
  const run = (days = 3653): { w: World; seen: number; bad: string[] } => { const w = newGame({ seed: 'life-obs', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }), st = w.local!, bad: string[] = []; let seen = 0, doc = new Set<number>();
    for (let d = 0; d < days; d++) { const n0 = st.by?.length ?? 0, t = new Date(w.day * 864e5).getUTCDate(); if (t >= 28 || t === 1) { doc = new Set(); ROWS.forEach((_, i) => { if (mayorIsDocumented(st, i)) doc.add(i); }); } tick(w);
      for (const b of (st.by ?? []).slice(n0)) if (b.called === w.day) { seen++; assert.equal(wd(b.day), 0); if (b.kind === 'mayor' && b.key !== 'bp' && doc.has(+b.key)) bad.push(`${ROWS[+b.key].n}: ${whyText(b.why)}`); } }
    return { w, seen, bad }; };
  const a = run(), st = a.w.local!; assert.ok(a.seen >= 5, `kitűzött időközi választások: ${a.seen}`); assert.deepEqual(a.bad, [], 'dokumentált (valós) polgármesterhez nem tartozhat szimulált megüresedés'); assert.ok(st.byDone!.length > 0 && st.byDone!.length <= 12);
  ROWS.forEach((r, i) => { assert.ok(st.mayor[i], r.n); assert.ok((st.names[i] ?? 'dokumentált').length > 4); if (isMixed(r)) assert.equal(sum(st.council[i]), r.s[0], r.n); });
  const gov = Object.entries(st.gov!), no = gov.filter(([k]) => !majority(a.w, k).has).length, coal = gov.filter(([k]) => Object.keys(coalOf(a.w, k)).length > 0).length; assert.ok(coal > 5, `koalícióban kormányzott települések: ${coal}`); assert.ok(no < gov.length / 2, `többség nélküli polgármesterek: ${no}`);
  for (const [k, g] of gov) { for (const c of Object.values(coalOf(a.w, k))) assert.ok(g.spend[c.a] >= c.f - 0.02, 'a hivatal betartja a megállapodás árát'); assert.ok(Math.abs(g.spend.reduce((x, v) => x + v, 0) - 1) < 1e-9); }
  assert.equal(stateHash(run(800).w), stateHash(run(800).w), 'azonos magból azonos világ');
});

test('helyi kampány: csak a kampányidőben, minden jelöltre ugyanaz a képlet; az erősebb kampány több szavazatot hoz', () => {
  const go = (camp: boolean): World => { const w = fork(), p = w.player!, lc = p.local!; lc.known = 0.45; lc.chapter = 0.5; assert.equal(exec(w, { k: 'lcamp', id: 'door' }).ok, false, 'kampányidőn kívül nincs kampánylépés'); assert.ok(exec(w, { k: 'lrun', office: 'mayor', ward: 0 }).ok); until(w, E29 - CAMP_DAYS + 1); assert.ok(campLeft(w) > 0);
    if (camp) { assert.ok(exec(w, { k: 'lcamp', id: 'msg', area: 1 }).ok); while (w.day < E29 - 1) { if (wd(w.day) === 2) { exec(w, { k: 'lcamp', id: 'fund' }); exec(w, { k: 'lcamp', id: 'door' }); exec(w, { k: 'lcamp', id: 'media' }); exec(w, { k: 'lcamp', id: 'door' }); } tick(w); } } else until(w, E29 - 1);
    return w; };
  const a = go(false), b = go(true), cb = b.player!.local!.camp!, town = b.player!.local!.town; assert.equal(a.player!.local!.camp, undefined); assert.ok(cb.door >= 6 && cb.media >= 2, `kopogtatás ${cb.door}, média ${cb.media}`); assert.ok(cb.fund >= 0);
  const riv = b.local!.rivals!; assert.equal(riv.town, town); assert.ok(Object.keys(riv.c).length >= 2, 'a vetélytársak is kampányolnak'); assert.ok(Object.values(riv.c).some((c) => c.door + c.media > 0)); assert.deepEqual(Object.keys(a.local!.rivals!.c).sort(), Object.keys(riv.c).sort());
  // szimmetria: ugyanaz a kampány ugyanannyit ér a játékosnak és a vetélytársnak
  const f = campFactors(b), any = Object.keys(riv.c)[0]; assert.equal(f.me, campMult(campScore(b, town, cb))); assert.equal(f.of(any), campMult(campScore(b, town, riv.c[any]))); const same = structuredClone(b); same.local!.rivals!.c[any] = { ...cb }; assert.equal(campFactors(same).of(any), campFactors(same).me); assert.ok(f.me > campFactors(a).me);
  assert.equal(exec(b, { k: 'lcamp', id: 'debate' }).ok, b.player!.actions >= 2); until(a, E29 + 1); until(b, E29 + 1); const ya = a.local!.last!.you!, yb = b.local!.last!.you!; assert.equal(ya.office, 'mayor'); assert.ok(yb.share > ya.share, `kampánnyal ${yb.share}, nélküle ${ya.share}`);
});

test('kistelepülések egyszerűsített gazdálkodása: korlátos, településenként eltérő modellértékek, mentett állapot nélkül', () => {
  const w = fork(), all = ROWS.map((_, i) => smallView(w, i)), v = all.filter((x) => x !== null), big = town('Szolnok'); assert.equal(all[big], null, 'a tízezer lakos fölötti település a részletes modellben van'); assert.ok(v.length > 2500); assert.ok(isSmall(ROWS.findIndex((r) => !isMixed(r) && r.m !== '01')));
  for (const x of v) { assert.ok(x.income > 0 && x.spend > 0 && x.debt >= 0 && x.debt <= 0.6 && x.sat >= 5 && x.sat <= 95, JSON.stringify(x)); assert.ok(x.spend <= x.income * 1.031); }
  const sat = v.map((x) => x.sat), mean = sat.reduce((a, x) => a + x, 0) / sat.length; assert.ok(mean > 38 && mean < 60, `átlagos elégedettség ${mean.toFixed(1)}`); assert.ok(Math.max(...sat) - Math.min(...sat) > 12);
  const tiny = v.filter((x) => x.pop < 200), large = v.filter((x) => x.pop > 3000), avg = (l: typeof v): number => l.reduce((a, x) => a + x.debt, 0) / l.length; assert.ok(avg(tiny) > avg(large), 'a kisebb település fajlagosan drágábban működik');
  assert.deepEqual(ROWS.map((_, i) => smallView(structuredClone(w), i)), all, 'ugyanabból az állapotból ugyanaz az érték'); assert.equal(JSON.stringify(w.local).includes('"small"'), false);
});
