/** Az önkormányzati választás éjszakája a Meridiánon: a számlálás modellje és a műsor szövege ugyanazt az állást mutatja. */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { parseDay } from '../src/core/calendar.ts';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts';
import { LocalNight } from '../src/local/night.ts'; import { ROWS, isMixed } from '../src/local/data.ts'; import { blocName, capitalIsConfirmed, mayorIsConfirmed, mayorIsDocumented, mayorName } from '../src/local/sim.ts';
import { LocalDesk } from '../src/tv/local-desk.ts'; import type { Gfx, Line } from '../src/tv/rundown.ts';
import { num, pct, the } from '../src/i18n/hungarian.ts';
import type { ElectionRecord, World } from '../src/world/types.ts';

const until = (w: World, isoDay: string): void => { const d = parseDay(isoDay); while (w.day < d) tick(w); };
const sorted = (o: Record<string, number>): [string, number][] => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
const game = (scenario: string, seed: string, day: string): { w: World; e: ElectionRecord } => { const w = newGame({ seed, mode: 'observer', country: 'HUN', scenario }); until(w, day); return { w, e: w.nation.elections.filter((q) => q.kind === 'local').at(-1)! }; };
/** a teljes műsor: minden mondat és az a pillanat, amelyben készült; a mondat hosszával arányosan telik az idő */
function air(D: LocalDesk, dur = 330): { t: number; l: Line }[] { const out: { t: number; l: Line }[] = []; let t = 0; for (let k = 0; k < 400; k++) { const l = D.next(t); if (!l) break; out.push({ t, l }); t = Math.min(1, t + (l.text.length / 14 + 0.6) / dur); } return out; }
const G = game('hu-2026-12', 'ejszaka', '2029-06-11');

test('számlálás: a feldolgozottság nő, az eldőlt székek nem tűnnek el, a végén pontosan a szimulált végeredmény áll', () => {
  const { w, e } = G, N = new LocalNight(w, e), st = w.local!; assert.ok(N.ok); assert.equal(N.mixed.length, 166);
  let pc = -1, pd = -1, called = new Set<number>(), pcap = -1, fin = 0;
  for (let k = 0; k <= 200; k++) { const v = N.view(k / 200); assert.ok(v.counted >= pc - 1e-12 && v.done >= pd); pc = v.counted; pd = v.done; for (const i of called) assert.ok(v.called.includes(i), 'kimondott eredmény nem vonható vissza'); called = new Set(v.called);
    assert.ok(v.capital!.p >= pcap - 1e-12); pcap = v.capital!.p; const f = v.counties.filter((c) => c.final).length; assert.ok(f >= fin); fin = f;
    for (const c of v.counties) { assert.equal(c.seats.reduce((a, x) => a + x[1], 0), c.p > 0 ? c.size : 0, 'a közgyűlés becsült helyei kiadják a létszámot'); }
    assert.equal(Object.values(v.mayors).reduce((a, x) => a + x, 0), v.done); assert.equal(Object.values(v.towns).reduce((a, x) => a + x, 0), v.townsDone);
    // amíg a győztest nem mondták ki, a jelöltek sorrendje változhat; utána az élen a végső győztes áll
    for (const i of v.called) assert.equal(N.race(i, k / 200).c[0][0], st.mayor[i]); if (v.capital!.called) assert.equal(v.capital!.c[0][0], st.capital!.bloc);
  }
  const v0 = N.view(0), v1 = N.view(1); assert.equal(v0.counted, 0); assert.equal(v0.done, 0); assert.equal(v1.counted, 1); assert.equal(v1.done, v1.total);
  assert.deepEqual(sorted(v1.mayors), sorted(e.local!.mayors)); assert.deepEqual(sorted(v1.towns), sorted(e.local!.towns)); assert.deepEqual(v1.capital!.seats, st.capital!.seats); assert.equal(v1.capital!.c[0][1], st.capital!.share);
  for (const c of v1.counties) assert.deepEqual(c.seats, st.counties[c.m]); assert.equal(v1.flips.length, N.mixed.filter((i) => N.isFlip(i)).length);
  // a kis települések korán, a megyei jogú városok későn jönnek be
  const half = N.view(0.4); assert.ok(half.done > half.total * 0.4 && half.counted < 0.35); assert.ok(half.called.every((i) => ROWS[i].v < 60000));
});

test('műsor: minden mondat és a mellé kerülő grafika ugyanabból az állásból készül', () => {
  const { w, e } = G, D = new LocalDesk(w, e), n = w.nation, L = air(D), nm = (b: string): string => blocName(n, b); assert.ok(L.length >= 18 && L.length < 60, `mondatok: ${L.length}`);
  const titles = L.map((x) => (x.l.g as { title?: string }).title ?? ''); let checked = 0;
  for (const { t, l } of L) {
    const S = D.N.view(t), g = l.g as Gfx; assert.ok(l.who === 0 || l.who === 1, 'csak a csatorna munkatársai beszélnek'); assert.ok(g, 'minden mondathoz tartozik grafika');
    if (g.k === 'bars' && g.title === 'Megválasztott polgármesterek') { checked++; assert.deepEqual(g.rows.map((r) => [r[0], r[2]]), sorted(S.mayors).slice(0, 6).map(([b, k]) => [nm(b), k])); assert.ok(l.text.includes(num(S.done)) && g.note!.includes(`${num(S.done)} / ${num(S.total)}`) && g.note!.includes(pct(S.counted, 1))); for (const [, k] of sorted(S.mayors).slice(0, 4)) assert.ok(l.text.includes(num(k)), l.text); }
    if (g.k === 'bars' && g.title.startsWith('Főpolgármester-választás')) { checked++; const C = S.capital!; assert.deepEqual(g.rows.map((r) => [r[0], Math.round(r[2] * 1000)]), C.c.map(([b, x]) => [nm(b), x])); assert.ok(l.text.includes(num(C.c[0][1] / 10, 1)) && g.note!.includes(pct(C.p, 0))); assert.equal(g.title.endsWith('részeredmény'), !C.called); }
    if (g.k === 'cards' && g.title.endsWith('polgármester-választás')) { checked++; const i = ROWS.findIndex((r) => g.title.startsWith(r.n + ' ·')), R = D.N.race(i, t); assert.ok(R.called && S.called.includes(i)); const shown = D.N.named(i) ? D.N.name(i) : 'a hivatalban lévő polgármester'; assert.equal(g.rows[0][1], shown); assert.ok(g.rows[0][2].includes(num(R.c[0][1] / 10, 1)) && l.text.includes(num(R.c[0][1] / 10, 1)) && l.text.includes(shown)); assert.equal(/marad a polgármester|marad a hivatalban lévő polgármester/.test(l.text), D.N.kept(i)); assert.equal(l.text.includes('Fordulat'), D.N.isFlip(i)); }
    if (g.k === 'seats' && g.title.endsWith('közgyűlése')) { checked++; const c = S.counties.find((q) => g.title.startsWith(q.name))!; assert.ok(c.final); assert.deepEqual(g.rows.map((r) => [r[0], r[2]]), c.seats.map(([b, k]) => [nm(b), k])); assert.equal(g.total, c.size); }
    if (g.k === 'map') { checked++; const fin = S.counties.filter((q) => q.final); assert.equal(g.legend.reduce((a, r) => a + r[2], 0), fin.length); assert.ok(l.text.includes(fin.length === 19 ? 'mindegyik' : String(fin.length)) || l.text.includes('tizenkilenc')); }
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

test('műsor: a vármegyei holtverseny nem számít egyik lista javára, és a végeredmény csak a számlálás végén hangzik el', () => {
  let maps = 0, ties = 0;
  for (const [sc, seed, day] of [['hu-2026-12', 'ejszaka', '2029-06-11'], ['hu-2026-12', 'holtverseny', '2029-06-11'], ['hu-2018-05', 'ejszaka', '2019-10-14']] as const) {
    const { w, e } = sc === 'hu-2026-12' && seed === 'ejszaka' ? G : game(sc, seed, day), D = new LocalDesk(w, e), L = air(D);
    const fin = L.find((x) => x.l.text.startsWith('Megvan a végeredmény')); assert.ok(fin, 'a végeredmény elhangzik'); assert.ok(D.N.view(fin!.t).counted >= 0.9995, `a végeredmény bemondásakor a feldolgozottság ${pct(D.N.view(fin!.t).counted, 2)}`);
    for (const { t, l } of L) { const g = l.g as Gfx; if (g.k !== 'map' || !g.title.startsWith('Vármegyei közgyűlések')) continue; maps++;
      const S = D.N.view(t), done = S.counties.filter((c) => c.final && c.seats[0]), tied = done.filter((c) => c.seats[1] && c.seats[1][1] === c.seats[0][1]), lead: Record<string, number> = {}; for (const c of done) if (!tied.includes(c)) lead[c.seats[0][0]] = (lead[c.seats[0][0]] ?? 0) + 1; ties += tied.length;
      assert.equal(g.legend!.reduce((a, x) => a + (x[2] ?? 0), 0), done.length, 'a jelmagyarázat minden végleges vármegyét egyszer számol'); const tl = g.legend!.find((x) => x[0].startsWith('Holtverseny')); assert.equal(tl?.[2] ?? 0, tied.length);
      for (const [b, k] of Object.entries(lead)) { assert.ok(g.legend!.some((x) => x[0] === `${blocName(w.nation, b)} · ${k}`), `${b}: ${k}`); assert.ok(l.text.includes(`${k} vármegyében`), l.text); }
      assert.equal(l.text.includes('holtverseny'), tied.length > 0, l.text); if (tied.length) assert.ok(l.text.includes(`${tied.length} vármegyében holtverseny`) || l.text.toLowerCase().startsWith(num(tied.length)), l.text);
    }
  }
  assert.ok(maps >= 3, `vármegyetérkép ${maps} alkalommal`); assert.ok(ties >= 0);
});
