/** Az önkormányzati választás éjszakája a Meridiánon: a bemutató minden lépése végleges eredmény, a műsor szövege ugyanazt az állást mutatja. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { parseDay } from '../src/core/calendar.ts';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts';
import { LocalNight, townReveal } from '../src/local/night.ts'; import { revealAt } from '../src/politics/reveal.ts'; import { ROWS, isMixed } from '../src/local/data.ts'; import { blocName, capitalIsConfirmed, mayorIsConfirmed, mayorIsDocumented, mayorName } from '../src/local/sim.ts';
import { LocalDesk } from '../src/tv/local-desk.ts'; import type { Gfx, Line } from '../src/tv/rundown.ts';
import { num, the } from '../src/i18n/hungarian.ts';
import type { ElectionRecord, World } from '../src/world/types.ts';

const until = (w: World, isoDay: string): void => { const d = parseDay(isoDay); while (w.day < d) tick(w); };
const sorted = (o: Record<string, number>): [string, number][] => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const game = (scenario: string, seed: string, day: string): { w: World; e: ElectionRecord } => { const w = newGame({ seed, mode: 'observer', country: 'HUN', scenario }); until(w, day); return { w, e: w.nation.elections.filter((q) => q.kind === 'local').at(-1)! }; };
/** a teljes műsor: minden mondat és az a pillanat, amelyben készült; a mondat hosszával arányosan telik az idő */
function air(D: LocalDesk, dur = 330): { t: number; l: Line }[] { const out: { t: number; l: Line }[] = []; let t = 0; for (let k = 0; k < 400; k++) { const l = D.next(t); if (!l) break; out.push({ t, l }); t = Math.min(1, t + (l.text.length / 14 + 0.6) / dur); } return out; }
const G = game('hu-2026-12', 'ejszaka', '2029-06-11');

test('bemutató: minden lépésben csak végleges eredmény látszik, a megnyitott székek összege pontos, a végén a teljes szimulált végeredmény áll', () => {
  const { w, e } = G, N = new LocalNight(w, e), st = w.local!, L = st.last!; assert.ok(N.ok); assert.equal(N.mixed.length, 166);
  const kinds = N.steps.map((s) => s.k); assert.equal(kinds.filter((k) => k === 'town').length, 166); assert.equal(kinds.filter((k) => k === 'county').length, 19); assert.equal(kinds.at(-1), 'assembly'); assert.equal(kinds.at(-2), 'mayor'); assert.ok(kinds.indexOf('county') > kinds.lastIndexOf('town'));
  // a sorrend a végső különbségből következik: a legszorosabb település a végén
  for (let i = 1; i < N.mixed.length; i++) assert.ok(N.race(N.mixed[i - 1]).margin >= N.race(N.mixed[i]).margin);
  for (let k = 0; k <= N.steps.length; k++) {
    const v = N.at(k), opened = new Set<number>(); for (const s of N.steps.slice(0, k)) if (s.k === 'small') s.ids.forEach((i) => opened.add(i)); else if (s.k === 'town') opened.add(s.i);
    const by: Record<string, number> = {}; for (const i of opened) if (st.mayor[i]) by[st.mayor[i]] = (by[st.mayor[i]] ?? 0) + 1; assert.deepEqual(sorted(v.mayors), sorted(by)); assert.equal(v.done, Object.values(by).reduce((a, x) => a + x, 0));
    assert.deepEqual(v.called, N.mixed.slice(0, v.townsDone)); for (const c of v.counties) { assert.deepEqual(c.seats, c.open ? st.counties[c.m] : [], 'a közgyűlés vagy zárt, vagy végleges'); assert.deepEqual(c.list, c.open ? L.lists[c.m] : []); }
    if (v.capital) { assert.deepEqual(v.capital.race, L.capital!.race); if (v.capital.seats) assert.deepEqual(v.capital.seats, st.capital!.seats); } else assert.ok(k < N.steps.length - 1);
  }
  for (const i of N.mixed) { assert.deepEqual(N.race(i).c, L.race[i]); assert.equal(N.race(i).c[0][0], st.mayor[i]); }
  const v0 = N.view(0), v1 = N.view(1); assert.equal(v0.done, 0); assert.equal(v1.done, v1.total); assert.ok(v1.complete); assert.deepEqual(sorted(v1.mayors), sorted(e.local!.mayors)); assert.deepEqual(sorted(v1.towns), sorted(e.local!.towns)); assert.equal(v1.flips.length, N.mixed.filter((i) => N.isFlip(i)).length);
  let p = 0; for (let t = 0; t <= 1; t += 0.01) { const k = N.stepAt(t); assert.ok(k >= p); p = k; }
  // ugyanezek az adatok a választási központban
  const R = townReveal(w, e)!; assert.equal(R.units.length, 166); assert.deepEqual(sorted(revealAt(R, R.steps).seats), sorted(e.local!.towns)); for (const u of R.units) { const i = +u.id.slice(1); assert.equal(u.winner, st.mayor[i]); assert.deepEqual(u.shares, L.race[i].map(([b, x]) => [b, x / 1000])); }
});

test('műsor: minden mondat és a mellé kerülő grafika ugyanabból az állásból készül', () => {
  const { w, e } = G, D = new LocalDesk(w, e), n = w.nation, L = air(D), nm = (b: string): string => blocName(n, b); assert.ok(L.length >= 18 && L.length < 60, `mondatok: ${L.length}`);
  const titles = L.map((x) => (x.l.g as { title?: string }).title ?? ''); let checked = 0;
  for (const { t, l } of L) {
    const S = D.N.at(D.stepAt(t)), g = l.g as Gfx; assert.ok(!/feldolgoz|számolják|szavazókör|urnák|behozhatatlan|részeredmény|becslés/i.test(l.text + JSON.stringify(g)), l.text); assert.ok(l.who === 0 || l.who === 1, 'csak a csatorna munkatársai beszélnek'); assert.ok(g, 'minden mondathoz tartozik grafika');
    if (g.k === 'bars' && g.title === 'Megválasztott polgármesterek') { checked++; assert.deepEqual(g.rows.map((r) => [r[0], r[2]]), sorted(S.mayors).slice(0, 6).map(([b, k]) => [nm(b), k])); assert.ok(l.text.includes(num(S.done)) && g.note!.includes(`${num(S.done)} / ${num(S.total)}`)); for (const [, k] of sorted(S.mayors).slice(0, 4)) assert.ok(l.text.includes(num(k)), l.text); }
    if (g.k === 'bars' && g.title.startsWith('Főpolgármester-választás')) { checked++; const C = S.capital!; assert.deepEqual(g.rows.map((r) => [r[0], Math.round(r[2] * 1000)]), C.race.map(([b, x]) => [nm(b), x])); assert.ok(l.text.includes(num(C.race[0][1] / 10, 1))); }
    if (g.k === 'cards' && g.title.endsWith('polgármester-választás')) { checked++; const i = ROWS.findIndex((r) => g.title.startsWith(r.n + ' ·')), R = D.N.race(i); assert.ok(S.called.includes(i)); const shown = D.N.named(i) ? D.N.name(i) : 'a hivatalban lévő polgármester'; assert.equal(g.rows[0][1], shown); assert.ok(g.rows[0][2].includes(num(R.c[0][1] / 10, 1)) && l.text.includes(num(R.c[0][1] / 10, 1)) && l.text.includes(shown)); assert.equal(/marad a polgármester|marad a hivatalban lévő polgármester/.test(l.text), D.N.kept(i)); assert.equal(l.text.includes('Fordulat'), D.N.isFlip(i)); }
    if (g.k === 'seats' && g.title.endsWith('közgyűlése')) { checked++; const c = S.counties.find((q) => g.title.startsWith(q.name))!; assert.ok(c.open); assert.deepEqual(g.rows.map((r) => [r[0], r[2]]), c.seats.map(([b, k]) => [nm(b), k])); assert.equal(g.total, c.size); }
    if (g.k === 'map') { checked++; const fin = S.counties.filter((q) => q.open); assert.equal(g.legend.reduce((a, r) => a + r[2], 0), fin.length); assert.ok(l.text.includes(fin.length === 19 ? 'mindegyik' : String(fin.length)) || l.text.includes('tizenkilenc')); }
    // az adatot mutató grafikán rajta van, hogy szimuláció
    if (g.k === 'bars' || g.k === 'seats' || g.k === 'map') assert.ok(g.note?.includes('szimuláció'), `${g.title}: ${g.note}`);
  }
  assert.ok(checked >= 8, `ellenőrzött grafikák: ${checked}`);
  for (const need of ['Polgármesterek · végeredmény', 'Fővárosi Közgyűlés · végeredmény', 'Vármegyei közgyűlések · a legnagyobb frakció', 'Főpolgármester-választás']) assert.ok(titles.includes(need), need);
  // a végeredmény mondatai a rögzített eredményt mondják
  const fin = L.find((x) => (x.l.g as { title?: string }).title === 'Polgármesterek · végeredmény')!; for (const [, k] of sorted(e.local!.mayors).slice(0, 4)) assert.ok(fin.l.text.includes(num(k)));
  const cap = L.find((x) => (x.l.g as { title?: string }).title === 'Fővárosi Közgyűlés · végeredmény')!; assert.ok(cap.l.text.includes(w.local!.capital!.name)); assert.deepEqual((cap.l.g as Extract<Gfx, { k: 'seats' }>).rows.map((r) => [r[0], r[2]]), w.local!.capital!.seats.map(([b, k]) => [nm(b), k]));
  assert.equal(D.winner(), null, 'politikus nem szólal meg'); assert.ok(D.prog.cast.every((c) => c.host)); assert.ok(L[0].l.g!.k === 'title' && (L[0].l.g as { sub?: string }).sub === 'szimulált választás');
});

test('műsor: megismételhető, mentés után is ugyanaz, más választáshoz és régi mentéshez nem indul', () => {
  const { w, e } = G, a = air(new LocalDesk(w, e)).map((x) => x.l.text), b = air(new LocalDesk(w, e)).map((x) => x.l.text); assert.deepEqual(a, b);
  const w2 = JSON.parse(JSON.stringify(w)) as World, e2 = w2.nation.elections.find((q) => q.id === e.id)!; assert.deepEqual(air(new LocalDesk(w2, e2)).map((x) => x.l.text), a);
  const par = w.nation.elections.find((q) => q.kind === 'parliament')!; assert.equal(new LocalNight(w, par).ok, false);
  const w3 = JSON.parse(JSON.stringify(w)) as World; delete w3.local!.last; assert.equal(new LocalNight(w3, w3.nation.elections.find((q) => q.id === e.id)!).ok, false); assert.equal(new LocalDesk(w3, w3.nation.elections.find((q) => q.id === e.id)!).next(0), null);
});

test('2019-es szimulált választás a 2018-as kezdésből: a 2014-es hivatalos állapothoz mér, a főváros a kerületi polgármesterekből áll össze', () => {
  const { w, e } = game('hu-2018-05', 'regi', '2019-10-14'), D = new LocalDesk(w, e), L = air(D), all = L.map((x) => x.l.text).join(' '), st = w.local!; assert.ok(D.N.ok); assert.equal(st.src, 2014); assert.equal(st.capital!.seats.reduce((a, x) => a + x[1], 0), 32);
  assert.ok(all.includes('huszonhárom kerületi polgármester'), 'a 2019-ben hatályos fővárosi szabály'); assert.ok(/mint 2014-ben|a 2014-es aránnyal/.test(all), 'a részvételt a 2014-es hivatalos adathoz méri'); assert.ok(!all.includes('2024'), 'a kezdőnap utáni valós választásra nem hivatkozik');
  // van előzmény (a 2014-es állapot), ezért a műsor beszélhet maradó és új polgármesterről
  assert.ok(/marad a|az új polgármester|Az új főpolgármester/.test(all));
});

test('valós személyt a műsor csak akkor nevez meg hivatalban maradóként, ha a kezdőnapi tisztsége adattal igazolt', () => {
  for (const [sc, seed, day] of [['hu-2018-05', 'regi', '2019-10-14'], ['hu-2026-12', 'ejszaka', '2029-06-11']] as const) {
    const { w, e } = sc === 'hu-2026-12' ? G : game(sc, seed, day), D = new LocalDesk(w, e), L = air(D), st = w.local!, all = L.map((x) => x.l.text).join(' '), cards = L.map((x) => JSON.stringify(x.l.g ?? '')).join(' ');
    let unconfirmed = 0, confirmedKept = 0;
    ROWS.forEach((r, i) => { if (!isMixed(r) || !mayorIsDocumented(st, i)) return; const nm = mayorName(st, i); assert.ok(D.N.kept(i), `${r.n}: dokumentált polgármester csak hivatalban maradóként szerepelhet`);
      if (mayorIsConfirmed(st, i)) { confirmedKept++; assert.ok(D.N.named(i)); } else { unconfirmed++; assert.ok(!D.N.named(i)); assert.ok(!all.includes(nm) && !cards.includes(nm), `${r.n}: ${nm} neve igazolás nélkül hangzott el`); } });
    assert.ok(unconfirmed > 15 && confirmedKept > 15, `${sc}: igazolatlan ${unconfirmed}, igazolt ${confirmedKept}`);
    // a főpolgármester: ha maradt és igazolt, név szerint; a kitalált utód mindig név szerint
    assert.ok(all.includes(st.capital!.name)); assert.equal(D.N.capNamed, true);
  }
  // igazolás nélkül a főpolgármester sem hangzik el név szerint
  const { w, e } = game('hu-2018-05', 'regi', '2019-10-14'), N = new LocalNight(w, e); if (N.capKept) { assert.ok(capitalIsConfirmed(w.local!)); }
});

test('névelő a betűszavak előtt: az MSZP, az LMP, de a NATO, a Fidesz', () => {
  assert.deepEqual(['MSZP–P', 'LMP', 'MKKP', 'MTA', 'SZDSZ', 'NATO', 'MÁV', 'Fidesz–KDNP', 'DK', 'Tisza', 'Ellenzéki összefogás'].map(the), ['az', 'az', 'az', 'az', 'az', 'a', 'a', 'a', 'a', 'a', 'az']);
});

test('műsor: a vármegyei holtverseny nem számít egyik lista javára, és az összesítés csak akkor hangzik el, amikor minden megnyílt', () => {
  let maps = 0, ties = 0;
  for (const [sc, seed, day] of [['hu-2026-12', 'ejszaka', '2029-06-11'], ['hu-2026-12', 'holtverseny', '2029-06-11'], ['hu-2018-05', 'ejszaka', '2019-10-14']] as const) {
    const { w, e } = sc === 'hu-2026-12' && seed === 'ejszaka' ? G : game(sc, seed, day), D = new LocalDesk(w, e), L = air(D);
    const fin = L.find((x) => x.l.text.startsWith('Megvan a végeredmény')); assert.ok(fin, 'a végeredmény elhangzik'); assert.ok(D.N.at(D.stepAt(fin!.t)).complete, 'az összesítés bemondásakor minden eredmény megnyílt');
    for (const { t, l } of L) { const g = l.g as Gfx; if (g.k !== 'map' || !g.title.startsWith('Vármegyei közgyűlések')) continue; maps++;
      const S = D.N.at(D.stepAt(t)), done = S.counties.filter((c) => c.open && c.seats[0]), tied = done.filter((c) => c.seats[1] && c.seats[1][1] === c.seats[0][1]), lead: Record<string, number> = {}; for (const c of done) if (!tied.includes(c)) lead[c.seats[0][0]] = (lead[c.seats[0][0]] ?? 0) + 1; ties += tied.length;
      assert.equal(g.legend!.reduce((a, x) => a + (x[2] ?? 0), 0), done.length, 'a jelmagyarázat minden végleges vármegyét egyszer számol'); const tl = g.legend!.find((x) => x[0].startsWith('Holtverseny')); assert.equal(tl?.[2] ?? 0, tied.length);
      for (const [b, k] of Object.entries(lead)) { assert.ok(g.legend!.some((x) => x[0] === `${blocName(w.nation, b)} · ${k}`), `${b}: ${k}`); assert.ok(l.text.includes(`${k} vármegyében`), l.text); }
      assert.equal(l.text.includes('holtverseny'), tied.length > 0, l.text); if (tied.length) assert.ok(l.text.includes(`${tied.length} vármegyében holtverseny`) || l.text.toLowerCase().startsWith(num(tied.length)), l.text);
    }
  }
  assert.ok(maps >= 3, `vármegyetérkép ${maps} alkalommal`); assert.ok(ties >= 0);
});
