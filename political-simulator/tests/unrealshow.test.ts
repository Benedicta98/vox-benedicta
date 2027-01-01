/** Az önkormányzati választási éjszaka kiadása az Unreal-stúdiónak: a szerződés alakja, és hogy a szöveg, a grafika és az állás ugyanazt mondja. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROWS } from '../src/local/data.ts';
import { LocalNight } from '../src/local/night.ts';
import { blocName, capitalIsDocumented, mayorIsConfirmed, mayorIsDocumented, mayorName } from '../src/local/sim.ts';
import { buildLocalShow, simulateLocal } from '../tools/unreal/local-show.ts';

const { w, e } = simulateLocal({ seed: 'unreal-onk', scenario: 'hu-2018-05' }), S = buildLocalShow(w, e);

test('Unreal-kiadás: a szerződés mezői megvannak, a fájl szimulációként jelölt és ismételhető', () => {
  assert.equal(S.format, 'gps-studio'); assert.equal(S.version, 2); assert.match(S.versionNote, /kitalált részeredményei/); assert.match(S.label, /nem szavazatszámlálás/); assert.ok(S.order.length > 10); assert.ok(!/"(counted|count|finalAt)"/.test(JSON.stringify(S)), 'a régi, részeredményt hordozó mezők megszűntek'); assert.equal(S.kind, 'local-election-night');
  assert.equal(S.source.status, 'simulated'); assert.equal(S.source.label, 'SZIMULÁCIÓ'); assert.match(S.source.note, /Nem előrejelzés/);
  assert.equal(S.date, '2019-10-13'); assert.match(S.title, /önkormányzati választás/i); assert.equal(S.units.seats, 'polgármester');
  // a 2018-as kezdés előzménye a 2014-es hivatalos eredmény
  assert.equal(S.previous.status, 'documented'); assert.equal(S.previous.date, '2014');
  assert.deepEqual(JSON.parse(JSON.stringify(S)), S, 'nincs benne JSON-ban elvesző érték');
  assert.equal(JSON.stringify(buildLocalShow(w, e)), JSON.stringify(S), 'ugyanabból az állapotból ugyanaz a fájl');
  // csak a csatorna kitalált munkatársai szerepelnek, politikus nem szólal meg
  assert.equal(S.cast.length, 2); assert.ok(S.cast.every((c) => c.partyId === '')); assert.ok(S.cues.every((c) => c.speaker < S.cast.length && c.place === 'studio'));
  const ids = new Set(S.parties.map((p) => p.id)); for (const r of [...S.result, ...S.frames.flatMap((f) => f.rows)]) assert.ok(ids.has(r.partyId), r.partyId); for (const c of S.calls) assert.ok(ids.has(c.partyId)); for (const t of S.constituencies) assert.ok(!t.previous || ids.has(t.previous));
});

test('Unreal-kiadás: a megszólalások egymás után következnek, a bemutató nulláról az utolsó lépésig jut, a végeredmény a játék állapota', () => {
  assert.ok(S.cues.length >= 20, `megszólalások: ${S.cues.length}`);
  for (let i = 1; i < S.cues.length; i++) assert.ok(S.cues[i].t >= S.cues[i - 1].t + S.cues[i - 1].dur - 0.011, `átfedés a ${i}. megszólalásnál`);
  assert.ok(S.cues.at(-1)!.t + S.cues.at(-1)!.dur <= S.duration);
  assert.equal(S.frames[0].step, 0); assert.equal(S.frames.at(-1)!.step, S.steps);
  for (let i = 1; i < S.frames.length; i++) { assert.ok(S.frames[i].step >= S.frames[i - 1].step); assert.ok(S.frames[i].mayorsDone >= S.frames[i - 1].mayorsDone); assert.ok(S.frames[i].townsDone >= S.frames[i - 1].townsDone); }
  const st = w.local!, fin = S.frames.at(-1)!;
  assert.deepEqual(fin.rows, S.result); assert.equal(S.result.reduce((a, r) => a + r.seats, 0), S.seatsTotal); assert.equal(S.seatsTotal, st.mayor.filter((b) => b).length);
  const by: Record<string, number> = {}; for (const b of st.mayor) if (b) by[b] = (by[b] ?? 0) + 1; for (const r of S.result) assert.equal(r.seats, by[r.partyId]);
  // minden nagyobb település pontosan egyszer nyílik meg
  assert.equal(S.calls.length, S.constituencies.length); assert.equal(new Set(S.calls.map((c) => c.seatId)).size, S.calls.length); assert.equal(fin.townsDone, S.constituencies.length);
  for (const c of S.calls) { const i = ROWS.findIndex((r) => `${r.m}-${r.t}` === c.seatId); assert.equal(c.partyId, st.mayor[i]); assert.ok(c.share > 0 && c.share <= 1 && c.margin >= 0); }
  assert.equal(S.capital!.partyId, st.capital!.bloc); assert.equal(S.capital!.seats.reduce((a, x) => a + x.seats, 0), st.capital!.seats.reduce((a, x) => a + x[1], 0)); assert.equal(fin.capital!.assembly, true);
  // minden képkocka a tárolt végeredmény megnyitott része: a főváros és a polgármesterek száma is
  const N = new LocalNight(w, e); for (const f of S.frames) { const V = N.at(f.step); assert.equal(f.mayorsDone, V.done); assert.deepEqual(Object.fromEntries(f.rows.map((r) => [r.partyId, r.seats])), V.mayors); if (f.capital) { assert.deepEqual(f.capital.rows, st.last!.capital!.race.map(([b, v]) => ({ partyId: b, share: v / 1000 }))); assert.deepEqual(f.capital.seats, f.capital.assembly ? st.capital!.seats.map(([b, k]) => ({ partyId: b, seats: k })) : []); } }
  assert.equal(S.counties.length, 19); for (const c of S.counties) assert.equal(c.seats.reduce((a, x) => a + x.seats, 0), c.size);
});

test('Unreal-kiadás: a bemondott számok és a grafika ugyanahhoz a lépéshez tartoznak, mint az állás', () => {
  const N = new LocalNight(w, e); let checked = 0;
  for (const c of S.cues) {
    const V = N.at(c.step); assert.ok(!/feldolgoz|részeredmény|behozhatatlan/i.test(JSON.stringify(c)), c.text);
    if (c.title === 'Megválasztott polgármesterek') {
      // a kártyák a pillanatnyi állás legnagyobb tömbjei, ugyanazokkal a darabszámokkal
      const all = Object.entries(V.mayors).sort((a, b) => b[1] - a[1]);
      assert.deepEqual(c.cards.map((x) => +x.value).sort((a, b) => b - a), all.slice(0, c.cards.length).map((x) => x[1])); for (const x of c.cards) assert.ok(all.some(([b, k]) => blocName(w.nation, b) === x.label && k === +x.value), `${x.label} ${x.value}`); checked++;
    }
    // a feliraton álló megnyitott településszám a képkocka értéke
    const m = /megnyitva: ([\d\s\u00a0\u202f]+) \/ [\d\s\u00a0\u202f]+ település/.exec(c.sub); if (m) { assert.equal(+m[1].replace(/\D/g, ''), V.done, c.sub); checked++; }
  }
  // A menet közbeni összefoglalók nem kötelező elemek, ezért a darabszámuk a világ állapotával változik; az őr azt biztosítja, hogy az ellenőrzés nem üres.
  assert.ok(checked >= 3, `ellenőrzött grafikák: ${checked}`);
});

test('Unreal-kiadás: a meg nem erősített valós polgármester neve sem a szövegben, sem a grafikán, sem az adatokban nem szerepel', () => {
  const st = w.local!, all = JSON.stringify(S); let hidden = 0;
  S.constituencies.forEach((t) => { const i = ROWS.findIndex((r) => `${r.m}-${r.t}` === t.id), c = S.calls.find((x) => x.seatId === t.id)!; if (mayorIsDocumented(st, i) && !mayorIsConfirmed(st, i)) { hidden++; assert.equal(c.shown, 'a hivatalban lévő polgármester'); assert.ok(!all.includes(mayorName(st, i)), `${t.name}: ${mayorName(st, i)}`); } else assert.equal(c.shown, mayorName(st, i)); });
  assert.ok(hidden > 0, 'van meg nem erősített, hivatalban maradt polgármester a mintában');
});

test('Unreal-kiadás: a vármegyék megnyílásának időpontja és a holtverseny az adatokból kiolvasható, az összesítés az utolsó lépés után hangzik el', () => {
  assert.equal(S.counties.length, 19); for (const c of S.counties) { assert.ok(c.openAt > 0 && c.openAt <= S.duration, `${c.name}: ${c.openAt}`); assert.equal(c.tied, c.seats.length > 1 && c.seats[0].seats === c.seats[1].seats); }
  for (const f of S.frames) assert.equal(f.countiesOpen, S.counties.filter((c) => c.openAt <= f.t).length, `t = ${f.t}`);
  const fin = S.cues.find((c) => c.text.startsWith('Megvan a végeredmény')); assert.ok(fin); assert.equal(fin!.step, S.steps);
  // a vármegyetérkép mondata ugyanannyi holtversenyt említ, amennyi abban a pillanatban az adatok szerint fennáll
  for (const c of S.cues.filter((q) => q.screen === 'map' && (q.title ?? '').startsWith('Vármegyei közgyűlések'))) { const done = S.counties.filter((q) => q.openAt <= c.t), tied = done.filter((q) => q.tied).length; assert.equal(c.text.includes('holtverseny'), tied > 0, c.text); if (tied) assert.ok(c.text.includes(`${tied} vármegyében holtverseny`), c.text); }
});

test('Unreal-kiadás nevek nélkül: egyetlen dokumentált (valós) polgármester neve sem szerepel, a számok változatlanok', () => {
  const st = w.local!, P = buildLocalShow(w, e, { names: 'none' }), all = JSON.stringify(P); let real = 0;
  ROWS.forEach((r, i) => { if (!mayorIsDocumented(st, i)) return; const nm = mayorName(st, i); if (nm.length < 6) return; real++; assert.ok(!all.includes(nm), `${r.n}: ${nm}`); });
  assert.ok(real > 1000, `dokumentált polgármester a mintában: ${real}`);
  // a főpolgármester neve csak akkor marad ki, ha dokumentált (valós) személy: a szimulációban megválasztott, kitalált főpolgármestert mindkét kiadás megnevezi
  if (P.capital && S.capital?.named && capitalIsDocumented(st)) { assert.equal(P.capital.named, false); assert.ok(!all.includes(S.capital.name)); assert.ok(P.cues.some((c) => /hivatalban lévő főpolgármester/.test(c.text))); }
  else if (P.capital && !capitalIsDocumented(st)) assert.equal(P.capital.named, true);
  for (const c of P.calls) if (c.kept && mayorIsDocumented(st, ROWS.findIndex((r) => `${r.m}-${r.t}` === c.seatId))) assert.equal(c.shown, 'a hivatalban lévő polgármester');
  // ugyanaz a választás: a végeredmény egyezik az alapkiadással (a mondatok hossza más, ezért a műsor ideje eltérhet)
  assert.deepEqual(P.result, S.result); assert.deepEqual(P.counties.map((c) => [c.id, c.seats, c.tied]), S.counties.map((c) => [c.id, c.seats, c.tied]));
  // a műsor szerkezete ugyanaz; mivel a mondatok hossza más, egy-egy menet közbeni (nem kötelező) összefoglaló megszólalás kimaradhat vagy bekerülhet, a kötelező elemek mindkét kiadásban megvannak
  assert.ok(Math.abs(P.cues.length - S.cues.length) <= 1, `megszólalások: ${P.cues.length} és ${S.cues.length}`); for (const X of [P, S]) for (const re of [/Megvan a végeredmény/, /Köszönjük, hogy velünk tartottak/, /vármegyei közgyűlés összetétele megnyílt/]) assert.ok(X.cues.some((c) => re.test(c.text)), String(re));
  assert.deepEqual(P.frames.at(-1)!.rows, S.frames.at(-1)!.rows); assert.deepEqual(P.calls.map((c) => [c.seatId, c.partyId, c.share]).sort(), S.calls.map((c) => [c.seatId, c.partyId, c.share]).sort());
  for (const c of P.cues) { const f = P.frames.reduce((a, x) => (Math.abs(x.t - c.t) < Math.abs(a.t - c.t) ? x : a)); assert.ok(Math.abs(f.step - c.step) <= 12, `t = ${c.t}: ${f.step} és ${c.step}`); }
});

test('Unreal-kiadás: a tárolt mintafájlok a jelenlegi motorból pontosan újra előállíthatók', async () => {
  const fs = await import('node:fs'), dir = new URL('../tools/unreal/sample/', import.meta.url), { w: w2, e: e2 } = simulateLocal({ seed: 'onk-este', scenario: 'hu-2026-12' });
  for (const [file, names] of [['show_local_night.json', 'documented'], ['show_local_night_nevek_nelkul.json', 'none']] as const)
    assert.equal(JSON.stringify(buildLocalShow(w2, e2, { names })), fs.readFileSync(new URL(file, dir), 'utf8'), `${file} elavult: futtasd újra a tools/unreal/local-show.ts kiadást`);
});
