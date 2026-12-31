/** Az amerikai mély modell alapfájljai: eseménysorrend és értesítések, tömörített oszlopok, naptár, oksági napló és tartalmi őr, névkulcs, tisztségkulcsok, állapotellenőrző. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { buildRoot } from '../src/usa/init.ts';
import { MODS, hooked, note, on, resetQueue, run, wiring } from '../src/usa/hooks.ts';
import { ABSENT, COLS, EMPTY, IND, NODATA, NONPART, chOf, decQ, emptySeats, encQ, fillQ, freeCh, getQ, idAt, partyAt, tally } from '../src/usa/cols.ts';
import { A64, dec1, dec2, enc1, enc2, encYear, enp, get2, hashClose, hashOpen, r4, rngFor, set1, set2, softmax, stoch, usOn, yearAt } from '../src/usa/util.ts';
import { DUE_ORDER, dueList, nextDue, schedule, unschedule } from '../src/usa/calendar.ts';
import { KINDS, count, counted, entries, isReal, personEvent, render, setRealOffice, usLog } from '../src/usa/log.ts';
import { badIn, isStrict, setStrict } from '../src/usa/guard.ts';
import { nameKey } from '../src/usa/namekey.ts';
import { OF, RUNG, USPS, isBody, kindOf, levelOf, parseOffice, stOf } from '../src/usa/office.ts';
import { checker, validate } from '../src/usa/check.ts';
import { CAPS, PCH, type UsParty, type UsState } from '../src/usa/types.ts';
import { SIM_RULES } from '../src/usa/rules.ts';
import { Rng, hashString } from '../src/core/rng.ts';

const world = (): World => { const w = newGame({ seed: 'usa-core', mode: 'observer', country: 'HUN' }); buildRoot(w); return w; };
const party = (id: string, ch: string): UsParty => ({ id, n: id, s: id, col: '#888', ch, eng: 1, real: 1, since: 0, pos: [0.5, 0.5, 0.5, 0.5], sty: [0.8, 0.2, 0.2, 0.8], cur: [], org: 0.5, dis: 0, v: 0.5 });
const withParties = (w: World): World => { w.us!.par.push(party('USA-0', '0'), party('USA-1', '1')); return w; };

test('eseménykapcsolók: a futási sorrend a rögzített táblából jön, nem a feliratkozás sorrendjéből', () => {
  const w = world(), seen: string[] = [];
  on('week', 'career', () => { seen.push('career'); });
  on('week', 'voters', () => { seen.push('voters'); });
  on('week', 'congress', () => { seen.push('congress'); });
  assert.equal(run('week', w), 3);
  assert.deepEqual(seen, ['voters', 'congress', 'career']);
  assert.throws(() => on('week', 'voters', () => {}), /kettős feliratkozás/);
  assert.throws(() => on('week', 'rules', () => {}), /nem iratkozhat fel/);
  assert.equal(hooked('week'), 3);
  assert.ok(wiring().includes('week:voters'));
  assert.equal(new Set(MODS).size, MODS.length);
});

test('értesítések: sorba állnak, és a futó kezelő visszatérése után kerülnek kiosztásra', () => {
  const w = world(), seen: string[] = [];
  on('month', 'parties', (ww) => { seen.push('parties:start'); note(ww, 'party', 'USA-u1'); seen.push('parties:end'); });
  on('month', 'voters', () => { seen.push('voters'); });
  on('party', 'voters', (_w, key) => { seen.push('note:' + key); });
  run('month', w);
  assert.deepEqual(seen, ['parties:start', 'parties:end', 'note:USA-u1', 'voters']);
  // lépésen kívül azonnal kiosztódik
  seen.length = 0; note(w, 'party', 'x'); assert.deepEqual(seen, ['note:x']);
  // kezelő nélküli esemény: 0
  assert.equal(run('due:rat', w, 'a1'), 0);
  resetQueue();
});

test('tömörített oszlopok: kvantálás, jelek, pártkódok, összesítés', () => {
  const w = withParties(world()), us = w.us!;
  // egy- és kétkarakteres kódolás oda-vissza
  const a = [0, 1, 17, 63], b = [0, 1, 64, 4095];
  assert.deepEqual([...dec1(enc1(a))], a); assert.deepEqual([...dec2(enc2(b))], b);
  assert.equal(enc1([-1]), '?'); assert.equal(dec1('?')[0], -1);
  assert.equal(set1('AAAA', 2, 5), 'AAFA'); assert.equal(get2(set2('AAAA', 1, 4095), 1), 4095);
  assert.equal(A64.length, 64); assert.equal(new Set(A64).size, 64);
  // kvantált oszlop: a hiba legfeljebb fél lépcső; a tartomány szélein vág
  const def = COLS['cty.de'], step = (def.hi - def.lo) / 4095, x = [-1.6, -0.3333, 0, 0.71, 1.6, 9];
  const back = decQ('cty.de', encQ('cty.de', x));
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(back[i] - x[i]) <= step / 2 + 1e-12, `elem ${i}`);
  assert.ok(Math.abs(back[5] - 1.6) < 1e-9);
  assert.ok(Math.abs(getQ('cty.de', fillQ('cty.de', 3, 0.25), 2) - 0.25) <= step / 2);
  // valószínűségi kerekítés: a várható érték megmarad
  let s = 0; const r = rngFor(us, 'test', 'stoch'); for (let i = 0; i < 4000; i++) s += stoch(2.25, r.f()); assert.ok(Math.abs(s / 4000 - 2.25) < 0.03);
  // „nincs adat” csak ott megengedett, ahol az oszlop engedi
  assert.equal(encQ('cty.bd', [NaN, 0.5]).charAt(0), '?'); assert.ok(Number.isNaN(decQ('cty.bd', '?')[0]));
  assert.throws(() => encQ('cty.de', [NaN]), /nincs adat/);
  // fokozatosan változó mennyiség mindig kétkarakteres
  for (const k of ['cty.de', 'cty.ds', 'cty.dx', 'cty.pg', 'cty.fis', 'cty.pol', 't2.fis', 'sb.fis', 'sb.ten', 'plan.ln', 'el.cm'] as const) assert.equal(COLS[k].w, 2, k);
  // pártkódok és jelek
  assert.equal(chOf(us, 'USA-0'), '0'); assert.equal(idAt(us, '1'), 'USA-1'); assert.equal(idAt(us, IND), null);
  assert.equal(partyAt(us, IND).k, 'ind'); assert.equal(partyAt(us, NONPART).k, 'np'); assert.equal(partyAt(us, EMPTY).k, 'vac'); assert.equal(partyAt(us, NODATA).k, 'unk'); assert.equal(partyAt(us, ABSENT).k, 'none');
  assert.throws(() => chOf(us, 'USA-9'));
  const t = tally(us, '0011' + IND + NONPART + EMPTY + NODATA + ABSENT + '0');
  assert.deepEqual(t.seats, { 'USA-0': 3, 'USA-1': 2 }); assert.deepEqual([t.ind, t.np, t.vacant, t.unknown, t.none, t.n], [1, 1, 1, 1, 1, 10]);
  const free = freeCh(us, '0101'); assert.ok(PCH.includes(free) && free !== '0' && free !== '1');
  const e = emptySeats(3); assert.deepEqual([e.p, e.y.length, e.o], ['---', 6, '???']);
  // évek: 0 = nincs adat
  assert.equal(yearAt(encYear(2026) + encYear(0) + encYear(1899), 0), 2026); assert.equal(yearAt(encYear(2026) + encYear(0), 1), 0);
  // segédek
  assert.equal(r4(0.123456), 0.1235); assert.ok(Math.abs(softmax([0, 0])[0] - 0.5) < 1e-12); assert.ok(Math.abs(enp([0.5, 0.5]) - 2) < 1e-12);
  assert.equal(rngFor(us, 'a', 'b', 3).f(), rngFor(us, 'a', 'b', 3).f()); assert.notEqual(rngFor(us, 'a', 'b', 3).f(), rngFor(us, 'a', 'c', 3).f());
});

test('naptár: rendezett beszúrás, azonos napon a fajták rendje, ismétlés kiszűrése, törlés', () => {
  const w = world(), us = w.us!, d = w.day;
  schedule(w, d + 30, 'gen', '2028'); schedule(w, d + 5, 'fund', '2027'); schedule(w, d + 30, 'term', ''); schedule(w, d + 30, 'plan', '2033'); schedule(w, d + 30, 'gen', '2028');
  schedule(w, d + 30, 'special', 'S:MN-1'); schedule(w, d + 30, 'special', 'H:FL-1'); schedule(w, d - 3, 'pend', 'x');
  assert.deepEqual(us.el.cal.map((x) => `${x[0] - d}:${x[1]}:${x[2]}`), ['0:pend:x', '5:fund:2027', '30:plan:2033', '30:term:', '30:gen:2028', '30:special:H:FL-1', '30:special:S:MN-1']);
  assert.equal(nextDue(us, 'gen'), d + 30); assert.equal(nextDue(us, 'special', 'S:MN-1'), d + 30); assert.equal(nextDue(us, 'rat'), 0);
  assert.equal(dueList(us, d + 2, d + 10).length, 1); assert.equal(dueList(us, 0, Infinity, ['special']).length, 2);
  assert.equal(unschedule(w, 'special', 'H:FL-1'), 1); assert.equal(unschedule(w, 'special'), 1); assert.equal(us.el.cal.length, 5);
  // a hatályba lépő beosztás megelőzi a hivatalba lépést, az a választást, az a hitelesítést
  assert.ok(DUE_ORDER.plan < DUE_ORDER.pend && DUE_ORDER.pend < DUE_ORDER.term && DUE_ORDER.term < DUE_ORDER.gen && DUE_ORDER.gen < DUE_ORDER.cert && DUE_ORDER.cert < DUE_ORDER.ecmeet);
});

test('oksági napló: helyőrzők, rögzített sablonok, tartalmi őr, korlátok', () => {
  const w = world(), us = w.us!;
  const was = isStrict();
  try {
    setStrict(true);
    const e = usLog(w, { k: 'law', lv: 'F', t: 'A Képviselőház elfogadta a javaslatot; előterjesztője {p0}.', why: ['igen 221, nem 210'], a: ['f12'], p: ['USA-0', 'USA-0'] })!;
    assert.equal(e.src, 'sim'); assert.deepEqual(e.a, ['f12']); assert.deepEqual(e.p, ['USA-0']); assert.equal(e.wt, KINDS.law.wt);
    assert.equal(render(e.t, e, (p) => 'Minta Anna (' + p + ')', () => ''), 'A Képviselőház elfogadta a javaslatot; előterjesztője Minta Anna (f12).');
    // valós személyt megnevező bejegyzés csak rögzített sablonból készülhet
    assert.throws(() => usLog(w, { k: 'person', lv: 'F', t: '{p0} bejelentette, hogy indul.', why: ['x'], a: ['rQ1'] }), /tartalmi szabály/);
    // valós személy csak a hozzá köthető tisztséggel nevezhető meg: bekötött ellenőrző nélkül semmilyen ilyen bejegyzés nem készülhet (a valódi ellenőrző próbái: usa-seats, usa-review)
    assert.throws(() => personEvent(w, 'won', 'rQ1', 'S:MN-1', { why: ['részvétel 61,0%'] }), /nem köthető ehhez a tisztséghez/); us.log.bad = 0;
    setRealOffice(() => null);
    const pe = personEvent(w, 'won', 'rQ1', 'S:MN-1', { why: ['a különbség 6,2 százalékpont', 'részvétel 61,0%'] })!;
    assert.equal(pe.t, '{p0} megnyerte a választást: {o0}.'); assert.equal(pe.lv, 'F'); assert.deepEqual(pe.o, ['S:MN-1']);
    assert.equal(render(pe.t, pe, () => 'N. N.', () => 'szenátor, Minnesota'), 'N. N. megnyerte a választást: szenátor, Minnesota.');
    assert.equal(personEvent(w, 'pend', 'rQ2', 'G:MN')!.src, 'pend');
    assert.equal(personEvent(w, 'exit', 'rQ3', 'M:12', { why: ['a megbízatás a törvényes időpontban véget ért'] })!.lv, 'L');
    assert.equal(personEvent(w, 'seat', 'f3', 'SL:TX-4', { why: ['megválasztották'] })!.lv, 'S');
    // valós személynél az okok csak semleges tények lehetnek
    assert.throws(() => personEvent(w, 'exit', 'rQ1', 'P', { why: ['betegsége miatt'] }), /tartalmi szabály/);
    assert.throws(() => personEvent(w, 'lost', 'rQ1', 'P', { why: ['botrány árnyékolta be a kampányt'] }), /tartalmi szabály/);
    // valós személy nem lehet felelősségre vonás, visszahívás, válság vagy pártesemény megnevezett szereplője
    assert.throws(() => personEvent(w, 'exit', 'rQ1', 'P', { k: 'imp', why: ['a megbízatás a törvényes időpontban véget ért'] }), /tartalmi szabály/);
    assert.throws(() => personEvent(w, 'exit', 'rQ1', 'G:CA', { k: 'st.recall', why: ['x'] }), /tartalmi szabály/);
    // kitalált személynél a szabad szöveg megengedett
    assert.ok(personEvent(w, 'lost', 'f3', 'G:TX', { why: ['a jelölt körüli botrány 4,1 pontot vitt el'] }));
    assert.throws(() => usLog(w, { k: 'person', lv: 'S', t: 'Esemény ok nélkül.', why: [] }), /ok nélküli/);
    // élesben a sértő bejegyzés semlegesítve kerül be, és a számláló nő
    setStrict(false);
    const bad0 = us.log.bad;
    const n = usLog(w, { k: 'person', lv: 'F', t: '{p0} bejelentette, hogy indul.', why: ['x'], a: ['rQ1'] })!;
    assert.equal(us.log.bad, bad0 + 1); assert.ok(!(n.a ?? []).some(isReal)); assert.ok(n.t.includes('a tisztségviselő'));
    const m = personEvent(w, 'exit', 'rQ1', 'P', { why: ['betegsége miatt'] })!;
    assert.equal(us.log.bad, bad0 + 2); assert.deepEqual(m.why, ['az okot a modell számszerűen nem rögzítette']);
    us.log.bad = 0;
    // korlát: szintenként a legkisebb súlyú, legrégebbi bejegyzések hullanak ki; a számlálók megmaradnak
    for (let i = 0; i < 400; i++) usLog(w, { k: 'lo.budget', lv: 'L', t: 'Helyi költségvetés ' + i, why: ['próba'], wt: (i % 10) / 10, d: w.day + i });
    const L = entries(us, { lv: 'L', n: 1000 });
    assert.ok(L.length <= CAPS.logL && L.length >= CAPS.logL - 30); assert.equal(L[0].t, 'Helyi költségvetés 399');
    assert.equal(counted(us, 'lo.budget'), 400);
    count(w, 'flip.house', 3); assert.equal(counted(us, 'flip.house'), 3);
    assert.equal(entries(us, { a: 'rQ1' }).length, 2); assert.ok(entries(us, { k: 'elect' }).length >= 2);
  } finally { setStrict(was); }
});

test('tartalmi őr: a tiltott tövek szó elején akadnak fenn, a hasonló hangzású ártalmatlan szavak nem', () => {
  for (const s of ['betegsége miatt', 'elhunyt', 'halála után', 'idős kora', '82 éves', 'életkora', 'botrány', 'vádat emeltek', 'korrupció', 'visszaélés', 'lemondott', 'visszalépett', 'kizárták', 'vizsgálat indult',
    'a per lezárult', 'perbe fogták', 'csalással', 'hazudott', 'alkalmatlan', 'gyenge teljesítmény', 'becsvágya', 'nézeteltérés', 'azt ígérte', 'a jelölt szerint', 'kijelentette', '„idézet”', 'elmozdították', 'letartóztatták', 'kórházba került'])
    assert.ok(badIn(s), 'át kellene akadnia: ' + s);
  for (const s of ['a különbség 6,2 százalékpont', 'négyéves megbízatás', 'félidős választás', 'időszak', 'kizárólag a szabály alapján', 'a család', 'persze', 'vallási megoszlás', 'peremkerület', 'a megbízatás lejárt',
    'részvétel 54,1%', 'a körzet alapértéke +12,3 pont', 'cikluskorlát miatt', 'egészségügyi kiadások', 'a párt szervezettsége 0,62', 'pártszakadás után', 'az utódlási rend alapján', 'megerősítette a Szenátus'])
    assert.equal(badIn(s), null, 'nem kellene fennakadnia: ' + s);
});

test('névkulcs: ugyanannak a névnek a változatai egy kulcsot adnak', () => {
  const k = nameKey('John Quincy Public');
  assert.equal(k, 'john public');
  for (const v of ['Public, John Q.', 'John Q. Public Jr.', 'JOHN PUBLIC', 'John “Jack” Public', 'J. John Public', 'Jóhn Públic'])
    assert.equal(nameKey(v), k, v);
  assert.equal(nameKey('Bill Public'), nameKey('William Public'));
  assert.equal(nameKey('Madonna'), ''); assert.equal(nameKey(''), '');
  assert.notEqual(nameKey('John Public'), nameKey('Jane Public'));
});

test('tisztségkulcsok: előállítás és felbontás', () => {
  assert.equal(USPS.length, 56); assert.equal(stOf('TX'), USPS.indexOf('TX')); assert.equal(stOf('XX'), -1);
  const tx = stOf('TX');
  assert.equal(OF.house(tx, 12), 'H:TX-12'); assert.deepEqual(parseOffice('H:TX-12'), { k: 'H', st: tx, i: 12 });
  assert.deepEqual(parseOffice(OF.sen(tx, 2)), { k: 'S', st: tx, i: 2 }); assert.deepEqual(parseOffice(OF.st('G', tx)), { k: 'G', st: tx, i: -1 });
  assert.deepEqual(parseOffice(OF.leg(tx, 'L', 149)), { k: 'SL', st: tx, i: 149 }); assert.deepEqual(parseOffice(OF.leg(tx, 'U', 0)), { k: 'SU', st: tx, i: 0 });
  assert.deepEqual(parseOffice(OF.board(77, 3)), { k: 'CB', st: -1, i: 77, seat: 3 }); assert.deepEqual(parseOffice(OF.council(5, 0)), { k: 'CC', st: -1, i: 5, seat: 0 });
  assert.deepEqual(parseOffice(OF.school(1200, 6)), { k: 'SB', st: -1, i: 1200, seat: 6 }); assert.deepEqual(parseOffice(OF.cty('SH', 9)), { k: 'SH', st: -1, i: 9 });
  assert.deepEqual(parseOffice(OF.mayor(3)), { k: 'M', st: -1, i: 3 }); assert.deepEqual(parseOffice(OF.cab('STATE')), { k: 'C', st: -1, i: -1, code: 'STATE' });
  assert.deepEqual(parseOffice('P'), { k: 'P', st: -1, i: -1 }); assert.deepEqual(parseOffice(OF.just(0)), { k: 'J', st: -1, i: 0 });
  assert.equal(levelOf('P'), 'F'); assert.equal(levelOf('SU:TX-3'), 'S'); assert.equal(levelOf('SB:1-0'), 'L'); assert.equal(kindOf('D:DC'), 'D');
  assert.ok(isBody(OF.bodyCong) && isBody(OF.bodyLeg(tx)) && !isBody('H:TX-1'));
  assert.ok(RUNG.SB < RUNG.M && RUNG.M < RUNG.SL && RUNG.SL < RUNG.H && RUNG.H < RUNG.S && RUNG.S < RUNG.P);
});

test('állapotellenőrző: az üres gyökér hibái megnevezettek, a pótlás után rendben van; a szabályjegyzék következetes', () => {
  const w = world();
  assert.ok(validate(w).some((m) => m.startsWith('core:parties')));
  withParties(w);
  assert.deepEqual(validate(w), []);
  // új szabály regisztrálható, kétszer nem
  checker('test:always', (_w, _us, bad) => { bad('próba'); });
  assert.throws(() => checker('test:always', () => {}), /kettős ellenőrző/);
  assert.ok(validate(w).includes('test:always: próba'));
  // a múltba csúszott naptári tétel és a túl sok élő áramlat hiba
  w.us!.el.cal.push([w.day - 1, 'gen', 'x']); assert.ok(validate(w).some((m) => m.startsWith('core:calendar')));
  // a felfüggesztés élő feltétele: ebben a világban van amerikai ország elnöki rendszerrel
  assert.equal(usOn(w), true); w.us!.on = 0; assert.equal(usOn(w), false);
  // szabályjegyzék: a felsorolt értékű szabályok alapértéke a felsoroltak közül való
  for (const [k, r] of Object.entries(SIM_RULES)) { const d: { vals?: Record<string, string>; def: number | string } = r; if (d.vals) assert.ok(String(d.def) in d.vals, k); }
});

test('sorsolás: az előtag gyorsítótárazása nem változtat a magból képzett állapoton; a tisztségkulcsok szigorú alakja', () => {
  const us = { seed: 'próba-ő/1' } as unknown as UsState;
  for (const [k, key, day] of [['person', '~SU:TX-3@2031', 0], ['field', 'H:CA-12|USA-0|', 21_000], ['x', '', -5]] as const) assert.deepEqual(rngFor(us, k, key, day).s, new Rng(`${us.seed}/us/${k}/${key}/${day}`).s);
  for (const s of ['', 'a', 'SL:GA-179', 'árvíztűrő']) assert.equal(hashClose(hashOpen('elő/'), s), hashString('elő/' + s));
  for (const k of ['H:AL-01', 'CC:0', 'P:1', 'H:XX', 'M:', 'M:1a', 'SH:-1', 'C']) assert.throws(() => parseOffice(k), k); assert.equal(kindOf('SU:TX-3'), 'SU'); assert.equal(kindOf('B:cong'), 'B'); assert.equal(stOf('tx'), -1); assert.equal(stOf('TX') >= 0, true);
});
