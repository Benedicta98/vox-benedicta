import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  fedAllTerms, fedCabPosts, fedCabinet, fedCabinetHistory, fedCaucuses, fedCaucusesOf, fedCommittees, fedCommitteesOf, fedCongressDay, fedCourtOn, fedDelegates,
  fedExecTerms, fedFirstOffice, fedHouse, fedJustices, fedLastConfirmedOn, fedLeadPosts, fedLeaderOn, fedLeaderRows, fedLeadership, fedLeadershipHistory, fedMembers, fedMeta,
  fedMissing, fedNokkenPoole, fedNominate, fedParties, fedPending, fedPeople, fedPerson, fedPersonCount, fedCabinetRankHolders, fedPersonKey, fedPersonSources, fedPresidentOn, fedRealNames, fedReconciliation,
  fedRowByBioguide, fedRowByKey, fedSeatsOn, fedSenate, fedServiceStart, fedSittingJustices, fedSpecialElections, fedStates, fedTermParty, fedTerms, fedVacancies,
  fedVicePresidentOn, fedVoteviewCitation,
} from '../src/usa/pack-people-fed.ts';
import type { FedSeat } from '../src/usa/pack-people-fed.ts';

/** Napsorszám ISO-dátumból (1970-01-01 = 0). */
const D = (iso: string): number => Math.round(Date.parse(iso + 'T00:00:00Z') / 86400000);
const name = (row: number): string => (row < 0 ? '' : fedPerson(row).name);
const tally = (l: readonly { party: string }[]): Record<string, number> => { const o: Record<string, number> = {}; for (const s of l) o[s.party || 'üres'] = (o[s.party || 'üres'] ?? 0) + 1; return o; };
const seat = (l: readonly FedSeat[], key: string): FedSeat => { const s = l.find((x) => x.key === key); assert.ok(s, `nincs ilyen hely: ${key}`); return s; };
const TERR = new Set(['DC', 'AS', 'GU', 'MP', 'PR', 'VI']);

test('szövetségi személyek: méret, fejléc, források, státuszok, hivatkozás', () => {
  const bytes = readFileSync(new URL('../data/usa/people-fed.json', import.meta.url)).length;
  assert.ok(bytes <= 340000, `people-fed.json ${bytes} bájt, a keret 340 000`);
  const m = fedMeta();
  assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  assert.equal(m.sources.length, 24);
  assert.equal(new Set(m.sources.map((s) => s.id)).size, 24, 'a forrásazonosítók egyediek');
  for (const s of m.sources) {
    assert.ok(['official', 'academic', 'tertiary'].includes(s.kind), `ismeretlen forrásfajta: ${s.id}`);
    assert.ok(s.url.startsWith('https://') && s.pub && s.title && s.lic && s.got === '2026-12-30', `hiányos forrásleírás: ${s.id}`);
  }
  const kind = (id: string): string => m.sources.find((s) => s.id === id)!.kind;
  // a Wikipédia és a Wikidata harmadlagos; a kamarák, a Fehér Ház, a Bíróság és a NARA hivatalos
  for (const id of ['wp120', 'wd', 'wpc', 'wpcab', 'wpj', 'research']) assert.equal(kind(id), 'tertiary', id);
  for (const id of ['clerk', 'clerk120', 'clerksvc', 'senate', 'wh', 'sencab', 'scotus', 'sennom', 'nara']) assert.equal(kind(id), 'official', id);
  assert.equal(kind('vv'), 'academic'); assert.equal(kind('leg'), 'academic');
  assert.ok(Object.values(m.status).every((s) => s === 'doc' || s === 'est' || s === 'mixed'));
  assert.equal(m.status['P.d1'], 'est'); assert.equal(m.status['P.d2'], 'est'); assert.equal(m.status['SC.seat'], 'est'); assert.equal(m.status['TP'], 'est');
  assert.equal(m.status['C119.H'], 'doc'); assert.equal(m.status['PEND'], 'mixed'); assert.equal(m.status['hu'], 'est');
  // minden táblánkénti forrásazonosító létező forrásra mutat
  const ids = new Set(m.sources.map((s) => s.id));
  for (const v of Object.values(m.src)) if (Array.isArray(v)) for (const id of v) assert.ok(ids.has(id), `ismeretlen forrás: ${id}`);
  for (const [a, b] of m.psrc) { assert.ok(ids.has(a)); assert.ok(b === '' || ids.has(b)); }
  // a Voteview kért hivatkozása szó szerint (a forráskatalógusból)
  assert.equal(fedVoteviewCitation(), 'Lewis, Jeffrey B., Keith Poole, Howard Rosenthal, Adam Boche, Aaron Rudkin, and Luke Sonnet (2026). Voteview: Congressional Roll-Call Votes Database. https://voteview.com/');
  assert.ok(m.notes.length >= 10 && m.notes.every((n) => n.length > 20));
  assert.equal(fedStates().length, 56); assert.equal(fedStates()[0], 'AL'); assert.equal(fedStates()[50], 'WY');
  assert.deepEqual(fedParties().map((p) => p.code), ['D', 'R', 'I', 'PPD', 'L', 'DR', 'W', 'F', 'N']);
});

test('szövetségi személyek: személytár, azonosítók, DW-NOMINATE', () => {
  assert.equal(fedPersonCount(), 2310); assert.equal(fedPeople().length, 2310);
  const src = new Array<number>(13).fill(0); for (const p of fedPeople()) src[p.src]++;
  // forráskódok: Kongresszus 1993 óta, új képviselők, új szenátorok, elnökök és alelnökök, kormánytagok (4), bírák, kormánytagok (6, 7)
  // 190 személy csak kormánytagként szerepel: 14 a Fehér Ház oldaláról, 175 a Szenátus kabinetjelölési tábláiból, 1 a Wikipédiáról (kabinetfőnök)
  assert.deepEqual(src, [1803, 109, 11, 75, 14, 115, 175, 1, 3, 1, 1, 1, 1]); // 8–12: a történelmi kezdőnapok hét, máshol nem szereplő kabinetrangú betöltője
  { const cos = fedPeople().filter((p) => p.src === 7); assert.deepEqual(cos.map((p) => [p.name, fedPersonSources(p.row).identity]), [['Stephen Miller', 'wpcab']]);
    const ids = new Set(fedMeta().sources.map((x) => x.id)); assert.equal(fedMeta().psrc.length, 13);
    for (const [a, b] of fedMeta().psrc) { assert.ok(ids.has(a)); assert.ok(b === '' || ids.has(b)); } }
  for (const p of fedPeople()) {
    assert.ok(p.name.length >= 5 && p.name === p.name.trim() && !p.name.includes('|') && !/\s\s/.test(p.name), `hibás név: ${p.name}`);
    assert.ok(p.born === 0 || (p.born >= 1700 && p.born <= 2002), `valószínűtlen születési év: ${p.name}`);
    assert.ok(p.sex === 0 || p.sex === 1 || p.sex === 2);
    assert.ok(p.bioguide === '' || /^[A-Z]\d{6}$/.test(p.bioguide)); assert.ok(p.wikidata === '' || /^Q\d+$/.test(p.wikidata));
    assert.ok(p.formal !== p.name, `fölösleges formális alak: ${p.name}`);
  }
  const bios = fedPeople().filter((p) => p.bioguide).map((p) => p.bioguide);
  assert.equal(new Set(bios).size, bios.length, 'a bioguide-azonosítók egyediek');
  // kézzel a nyers forrásokból: legislators-current.yaml (név, születési nap, nem, wikidata) és a Voteview HS119_members.csv (pontszámok)
  const sanders = fedPerson(fedRowByBioguide('S000033'));
  assert.deepEqual([sanders.name, sanders.formal, sanders.born, sanders.sex, sanders.wikidata], ['Bernie Sanders', 'Bernard Sanders', 1941, 0, 'Q359442']);
  assert.deepEqual(fedNominate(sanders.row), [-0.546, -0.429]);
  assert.deepEqual(fedPersonSources(sanders.row), { identity: 'leg', birth: 'leg' });
  const johnson = fedPerson(fedRowByBioguide('J000299'));
  assert.deepEqual([johnson.name, johnson.born, johnson.sex, johnson.wikidata], ['Mike Johnson', 1972, 0, 'Q19880665']);
  assert.deepEqual(fedNominate(johnson.row), [0.566, 0.033]);
  const aoc = fedPerson(fedRowByBioguide('O000172'));
  assert.deepEqual([aoc.name, aoc.born, aoc.sex], ['Alexandria Ocasio-Cortez', 1989, 1]);
  assert.deepEqual(fedNominate(aoc.row), [-0.331, -0.944]);
  assert.deepEqual(fedNominate(fedRowByBioguide('P000197')), [-0.489, -0.174]);   // Pelosi
  assert.equal(fedRowByBioguide('X999999'), -1);
  // a pontszám −1 és 1 közé esik; a 119. Kongresszus minden tagjának van, az új tagoknak és a nem törvényhozóknak nincs
  let scored = 0;
  for (const p of fedPeople()) { const n = fedNominate(p.row); if (n) { scored++; assert.ok(Math.abs(n[0]) <= 1 && Math.abs(n[1]) <= 1); assert.equal(p.src === 0 || p.src === 3, true, `váratlan pontszám: ${p.name}`); } }
  assert.ok(scored > 1700 && scored <= 1803 + 75, `pontszámmal rendelkezők: ${scored}`);
  for (const r of fedMembers(119)) assert.ok(fedNominate(r), `nincs pontszáma: ${name(r)}`);
  assert.equal(fedNominate(seat(fedHouse(120), 'H:CA-34').row), null);
});

test('119. Kongresszus 2026-12-31-én: a Clerk és a senate.gov névsora', () => {
  assert.equal(fedCongressDay(119), D('2026-12-31'));
  const h = fedHouse(119), d = fedDelegates(119), s = fedSenate(119);
  assert.equal(h.length, 435); assert.equal(d.length, 6); assert.equal(s.length, 100);
  assert.equal(new Set(h.map((x) => x.key)).size, 435); assert.equal(new Set(s.map((x) => x.key)).size, 100);
  // a Clerk saját összesítése (MemberData.xml, 2026-12-22): 217 R, 213 D, 1 I, 4 betöltetlen
  assert.deepEqual(tally(h), { R: 217, D: 213, I: 1, üres: 4 });
  assert.deepEqual(tally(d), { R: 3, D: 3 });
  assert.deepEqual(tally(s), { R: 52, D: 46, I: 2 });
  // frakciók: a független képviselő a republikánusokkal, a két független szenátor a demokratákkal ül
  assert.equal(h.filter((x) => x.caucus === 'R').length, 218); assert.equal(h.filter((x) => x.caucus === 'D').length, 213);
  assert.equal(s.filter((x) => x.caucus === 'R').length, 52); assert.equal(s.filter((x) => x.caucus === 'D').length, 48);
  // osztályok: 33/33/34, tagállamonként két különböző osztály
  assert.deepEqual([1, 2, 3].map((c) => s.filter((x) => x.cls === c).length), [33, 33, 34]);
  const byState = new Map<string, number[]>(); for (const x of s) byState.set(x.usps, [...(byState.get(x.usps) ?? []), x.cls]);
  assert.equal(byState.size, 50);
  for (const [st, cl] of byState) assert.ok(cl.length === 2 && cl[0] !== cl[1], `${st}: ${cl.join(',')}`);
  for (const x of s) { assert.equal(x.key, `S:${x.usps}-${x.cls}`); assert.equal(x.n, x.cls); assert.deepEqual([x.expires, x.next], x.cls === 1 ? [2031, 2030] : x.cls === 2 ? [2027, 2032] : [2029, 2028]); assert.equal(x.special, null); }
  // körzetek: tagállamonként 1…n vagy az egyetlen 0; a hat küldötti hely sorrendje
  assert.equal(h[0].key, 'H:AL-1'); assert.equal(h[434].key, 'H:WY-0'); assert.equal(h.filter((x) => x.usps === 'CA').length, 52); assert.equal(h.filter((x) => x.usps === 'TX').length, 38);
  assert.deepEqual(d.map((x) => x.key), ['D:DC', 'D:AS', 'D:GU', 'D:MP', 'D:PR', 'D:VI']);
  // kézzel a Clerk névsorából: a négy betöltetlen hely, az előd és a megüresedés napja
  assert.deepEqual(fedVacancies().map((v) => [v.key, name(v.prevRow), v.vacated]), [
    ['H:CA-34', 'Jimmy Gomez', D('2026-12-03')], ['H:CO-4', 'Lauren Boebert', D('2026-12-21')],
    ['H:FL-20', 'Sheila Cherfilus-McCormick', D('2026-04-21')], ['H:TX-23', 'Tony Gonzales', D('2026-04-14')]]);
  for (const v of fedVacancies()) { const x = seat(h, v.key); assert.deepEqual([x.row, x.party, x.caucus, x.since, x.termStart, x.termEnd], [-1, '', '', null, null, null]); }
  // kézzel a Clerk névsorából: párt, frakció, eskü napja
  const kiley = seat(h, 'H:CA-3'); assert.deepEqual([name(kiley.row), kiley.party, kiley.caucus], ['Kevin Kiley', 'I', 'R']);
  const spk = seat(h, 'H:LA-4'); assert.deepEqual([name(spk.row), spk.party, spk.termStart, spk.termEnd], ['Mike Johnson', 'R', D('2025-01-03'), D('2027-01-03')]);
  assert.equal(spk.since, D('2017-01-03'));
  // a Clerk „Christian D. Menefee” alakja csak a középső kezdőbetűben tér el a közismerttől, ezért nincs külön formális alak
  const menefee = seat(h, 'H:TX-18'); assert.deepEqual([name(menefee.row), fedPerson(menefee.row).formal, menefee.party, menefee.termStart], ['Christian Menefee', '', 'D', D('2026-02-02')]);
  const tedford = seat(h, 'H:OK-1'); assert.deepEqual([name(tedford.row), tedford.party, tedford.termStart, tedford.since], ['Mark Tedford', 'R', D('2026-11-30'), D('2026-11-30')]);
  assert.equal(name(seat(h, 'H:NY-8').row), 'Hakeem Jeffries');
  assert.deepEqual(d.map((x) => [name(x.row), x.party]), [['Eleanor Holmes Norton', 'D'], ['Amata Coleman Radewagen', 'R'], ['James Moylan', 'R'], ['Kimberlyn King-Hinds', 'R'], ['Pablo Hernández Rivera', 'D'], ['Stacey Plaskett', 'D']]);
  // kézzel a senate.gov névsorából (senators_cfm.xml): párt és osztály
  const sen = (key: string): string[] => { const x = seat(s, key); return [name(x.row), x.party, x.caucus]; };
  assert.deepEqual(sen('S:VT-1'), ['Bernie Sanders', 'I', 'D']); assert.deepEqual(sen('S:ME-1'), ['Angus King', 'I', 'D']);
  assert.deepEqual(sen('S:SD-3'), ['John Thune', 'R', 'R']); assert.deepEqual(sen('S:IA-3'), ['Chuck Grassley', 'R', 'R']);
  assert.deepEqual(sen('S:FL-1'), ['Rick Scott', 'R', 'R']); assert.deepEqual(sen('S:FL-3'), ['Ashley Moody', 'R', 'R']);
  assert.deepEqual(sen('S:OH-3'), ['Sherrod Brown', 'D', 'D']); assert.deepEqual(sen('S:AK-2'), ['Dan Sullivan', 'R', 'R']);
  // a futó ciklus a ciklustáblából: minden betöltött helyen fut 2026-12-31-én, és a hely tagállamában van
  const day = fedCongressDay(119), members = fedMembers(119);
  assert.equal(members.size, 537);
  for (const x of [...h, ...d, ...s]) if (x.row >= 0) {
    assert.ok(x.termStart !== null && x.termEnd !== null && x.since !== null && x.termStart <= day && day < x.termEnd && x.since <= x.termStart, `hibás ciklus: ${x.key}`);
    // Puerto Rico helyén a forrás kongresszusonkénti rekordja 2027-01-03-ig tart, a hely négyéves ciklusa 2029-01-03-ig
    const t = fedTerms(x.row).find((y) => y.start === x.termStart && y.end === (x.key === 'D:PR' ? D('2027-01-03') : x.termEnd));
    assert.ok(t && t.st === x.st && t.ch === (x.ch === 'S' ? 'S' : 'H') && t.n === x.n, `a ciklus nem a helyé: ${x.key}`);
    assert.deepEqual(fedTermParty(t, day), { party: x.party, caucus: x.caucus }, `a ciklus pártja eltér a névsorétól: ${x.key}`);
  }
  // a képviselőházi ciklusok 2027-01-03-án járnak le (Puerto Rico négyéves ciklusa 2029-01-03-án); a szenátusiak az osztály szerinti évben
  for (const x of [...h, ...d]) if (x.row >= 0) assert.equal(x.termEnd, D(x.key === 'D:PR' ? '2029-01-03' : '2027-01-03'), x.key);
  assert.deepEqual([seat(d, 'D:PR').termStart, seat(d, 'D:PR').termEnd, seat(d, 'D:PR').since], [D('2025-01-03'), D('2029-01-03'), D('2025-01-03')]);
  for (const x of s) assert.equal(x.termEnd, D(`${x.expires}-01-03`), x.key);
  // a szenátusi szolgálat kezdete becslés (a cikluslánc eleje a 31 napos hézagszabállyal): az 1993 előtti kezdet is megvan
  assert.equal(seat(s, 'S:IA-3').since, D('1981-01-05')); assert.equal(seat(s, 'S:KY-2').since, D('1985-01-03')); assert.equal(seat(s, 'S:VT-1').since, D('2007-01-04'));
  for (const x of s) assert.equal(x.termCount, 0, x.key);
  // a képviselőházi szolgálat kezdete és a ciklusszám dokumentált: kézzel a Clerk szolgálati táblázatából (Terms of Service, 2026-12-21)
  const svc = (key: string): [string, number | null, number] => { const x = seat([...h, ...d], key); return [name(x.row), x.since, x.termCount]; };
  assert.deepEqual(svc('H:KY-5'), ['Hal Rogers', D('1981-01-03'), 23]); assert.deepEqual(svc('H:MD-5'), ['Steny Hoyer', D('1981-05-19'), 23]);
  assert.deepEqual(svc('H:CA-11'), ['Nancy Pelosi', D('1987-06-02'), 20]); assert.deepEqual(svc('H:NJ-6'), ['Frank Pallone', D('1988-11-08'), 20]);
  assert.deepEqual(svc('H:TX-17'), ['Pete Sessions', D('2021-01-03'), 14]); assert.deepEqual(svc('H:MD-7'), ['Kweisi Mfume', D('2020-04-28'), 9]);
  assert.deepEqual(svc('H:CA-3'), ['Kevin Kiley', D('2023-01-03'), 2]); assert.deepEqual(svc('H:AZ-7'), ['Adelita Grijalva', D('2025-09-23'), 1]);
  assert.deepEqual(svc('H:OK-1'), ['Mark Tedford', D('2026-11-30'), 1]); assert.deepEqual(svc('H:LA-4'), ['Mike Johnson', D('2017-01-03'), 5]);
  assert.deepEqual(svc('D:DC'), ['Eleanor Holmes Norton', D('1991-01-03'), 18]); assert.deepEqual(svc('D:PR'), ['Pablo Hernández Rivera', D('2025-01-03'), 1]);
  assert.deepEqual(svc('D:AS'), ['Amata Coleman Radewagen', D('2015-01-03'), 6]); assert.deepEqual(svc('D:MP'), ['Kimberlyn King-Hinds', D('2025-01-03'), 1]);
  const filled = [...h, ...d].filter((x) => x.row >= 0);
  assert.equal(filled.length, 437); assert.ok(filled.every((x) => x.termCount >= 1 && x.termCount <= 23));
  assert.equal(filled.reduce((a, x) => a + x.termCount, 0), 2311); assert.equal(filled.filter((x) => x.termCount === 1).length, 73);
  for (const v of fedVacancies()) assert.equal(seat(h, v.key).termCount, 0);
  // a ciklustáblából számolt lánckezdet ehhez képest: 289 helyen azonos, 145 helyen legfeljebb 50 nappal későbbi (alakuló ülés vagy eskü), 3 helyen korábbi
  const gap = filled.map((x) => fedServiceStart(fedTerms(x.row).find((t) => t.start <= day && day < t.end && t.ch === 'H')!) - x.since!);
  assert.deepEqual([gap.filter((g) => g === 0).length, gap.filter((g) => g > 0 && g <= 50).length, gap.filter((g) => g > 50).length, gap.filter((g) => g < 0).length], [289, 145, 0, 3]);
  assert.equal(Math.max(...gap), 50);
});

test('120. Kongresszus: a megválasztott névsor (Clerk, Wikipédia)', () => {
  assert.equal(fedCongressDay(120), D('2027-01-03'));
  const h = fedHouse(120), d = fedDelegates(120), s = fedSenate(120);
  assert.equal(h.length, 435); assert.equal(d.length, 6); assert.equal(s.length, 100);
  assert.deepEqual(tally(h), { D: 260, R: 175 });
  assert.deepEqual(tally(d), { D: 4, R: 2 });
  assert.deepEqual(tally(s), { D: 54, I: 2, R: 44 });
  assert.equal(s.filter((x) => x.caucus === 'D').length, 56); assert.equal(s.filter((x) => x.caucus === 'R').length, 44);
  // a helyek sorrendje és kulcsai azonosak a 119. Kongresszuséval
  assert.deepEqual(h.map((x) => x.key), fedHouse(119).map((x) => x.key)); assert.deepEqual(s.map((x) => x.key), fedSenate(119).map((x) => x.key));
  assert.equal(new Set(h.map((x) => x.row)).size, 435); assert.equal(new Set(d.map((x) => x.row)).size, 6); assert.equal(new Set(s.map((x) => x.row)).size, 100);
  assert.equal(fedMembers(120).size, 541);
  // kézzel a Clerk nem hivatalos megválasztott-listájából (2026-12-17)
  const rep = (key: string): string[] => { const x = seat(key.startsWith('D:') ? d : h, key); return [name(x.row), x.party]; };
  assert.deepEqual(rep('H:AL-1'), ['Jerry Carl', 'R']); assert.deepEqual(rep('H:CA-34'), ['Angela Gonzales-Torres', 'D']); assert.deepEqual(rep('H:TN-4'), ['Victoria Broderick', 'D']);
  assert.deepEqual(rep('H:MN-3'), ['Kelly Morrison', 'D']); assert.deepEqual(rep('H:NY-8'), ['Hakeem Jeffries', 'D']); assert.deepEqual(rep('H:OH-4'), ['Jim Jordan', 'R']);
  assert.deepEqual(rep('D:DC'), ['Robert White', 'D']); assert.deepEqual(rep('D:AS'), ['Amata Coleman Radewagen', 'R']);
  // kézzel a Wikipédia 120. Kongresszus oldaláról (változat: 1394052985): az új szenátorok
  const sen = (key: string): string[] => { const x = seat(s, key); return [name(x.row), x.party]; };
  assert.deepEqual(sen('S:AL-2'), ['Barry Moore', 'R']); assert.deepEqual(sen('S:IA-2'), ['Josh Turek', 'D']); assert.deepEqual(sen('S:ME-2'), ['Troy Jackson', 'D']);
  assert.deepEqual(sen('S:KY-2'), ['Andy Barr', 'R']); assert.deepEqual(sen('S:SC-2'), ['Annie Andrews', 'D']); assert.deepEqual(sen('S:MN-2'), ['Peggy Flanagan', 'D']);
  assert.deepEqual(sen('S:OK-2'), ['Kevin Hern', 'R']); assert.deepEqual(sen('S:VT-1'), ['Bernie Sanders', 'I']);
  // a 2. osztály új ciklusa 2027-01-03-tól 2033-01-03-ig tart; a másik két osztály ciklusa folytatódik
  for (const x of s) {
    assert.deepEqual([x.expires, x.next], x.cls === 1 ? [2031, 2030] : x.cls === 2 ? [2033, 2032] : [2029, 2028]);
    assert.equal(x.termEnd, D(`${x.expires}-01-03`), x.key);
    if (x.cls === 2) assert.equal(x.termStart, D('2027-01-03'), x.key); else assert.ok(x.termStart !== null && x.termStart < D('2027-01-03'), x.key);
  }
  // Puerto Rico képviselőjének négyéves ciklusa 2025-től fut (a hely 2026-ban nem volt választáson), a többi hely új ciklust kezd
  for (const x of [...h, ...d]) assert.deepEqual([x.termStart, x.termEnd], [D(x.key === 'D:PR' ? '2025-01-03' : '2027-01-03'), D('2029-01-03')], x.key);
  assert.equal(seat(d, 'D:PR').row, seat(fedDelegates(119), 'D:PR').row);
  // az újraválasztott tag szolgálata folyamatos, az új tagé az alakulás napján kezdődik
  assert.equal(seat(h, 'H:NY-8').since, D('2013-01-03')); assert.equal(seat(h, 'H:CA-34').since, D('2027-01-03')); assert.equal(seat(s, 'S:TN-2').since, D('2021-01-03'));
  // a 2026-12-31-én is tag 326 képviselő és küldött a Clerk szolgálati táblázatának napját viszi tovább, a 115 új (vagy visszatérő) tagé 2027-01-03;
  // a ciklusszám a 120. Kongresszus tábláján nincs dokumentálva
  { const old = new Map([...fedHouse(119), ...fedDelegates(119)].filter((x) => x.row >= 0).map((x) => [x.row, x.since]));
    const all = [...h, ...d], kept = all.filter((x) => old.has(x.row));
    assert.equal(kept.length, 326); assert.ok(kept.every((x) => x.since === old.get(x.row)));
    assert.ok(all.filter((x) => !old.has(x.row)).every((x) => x.since === D('2027-01-03')));
    assert.ok([...all, ...s].every((x) => x.termCount === 0));
    // a visszatérő korábbi képviselő szolgálata újra kezdődik; a Szenátusba átülő képviselőé a Szenátusban kezdődik
    assert.deepEqual([name(seat(h, 'H:CA-38').row), seat(h, 'H:CA-38').since], ['Hilda Solis', D('2027-01-03')]);
    assert.deepEqual([name(seat(s, 'S:KY-2').row), seat(s, 'S:KY-2').since], ['Andy Barr', D('2027-01-03')]);
    // kézzel: az újraválasztott tag (NJ-6), a körzetet váltó tag (CA-3: a Clerk táblázata szerint 2013-01-03 óta képviselő) és egy új tag (MD-5)
    const at = (key: string): [string, number | null] => [name(seat(h, key).row), seat(h, key).since];
    assert.deepEqual(at('H:NJ-6'), ['Frank Pallone', D('1988-11-08')]); assert.deepEqual(at('H:CA-3'), ['Ami Bera', D('2013-01-03')]);
    assert.deepEqual(at('H:MD-5'), ['Adrian Boafo', D('2027-01-03')]); }
  // Minnesota 1. osztályú helyén az alakuláskor még a távozó szenátor ül; az időközi választás bejelentett napja
  assert.equal(name(seat(s, 'S:MN-1').row), 'Amy Klobuchar');
  assert.deepEqual(fedSpecialElections(), [{ key: 'S:MN-1', day: D('2027-11-02') }]);
  assert.equal(s.filter((x) => x.special !== null).length, 1);
});

test('születési év és nem: a Kongresszus minden tagjának megvan, vagy a hiánylistán áll', () => {
  const miss = fedMissing(), mb = new Set(miss.born), mx = new Set(miss.sex);
  const all = new Set([...fedMembers(119), ...fedMembers(120)]);
  assert.equal(all.size, 537 + 541 - [...fedMembers(119)].filter((r) => fedMembers(120).has(r)).length);
  for (const r of all) { const p = fedPerson(r); assert.equal(p.born === 0, mb.has(r), `születési év: ${p.name}`); assert.equal(p.sex === 2, mx.has(r), `nem: ${p.name}`); }
  for (const r of [...mb, ...mx]) assert.ok(all.has(r) && !fedMembers(119).has(r), 'a hiánylistán csak a 120. Kongresszus új tagja állhat');
  for (const r of fedMembers(119)) assert.ok(fedPerson(r).born >= 1930 && fedPerson(r).born <= 2001 && fedPerson(r).sex !== 2);
  assert.deepEqual(miss.born.map(name), ['Chris Gober', 'Patty García', 'Leticia Gutierrez', 'Johnny Garcia', 'Nancy Lacore', 'Austin Rogers', 'Jessica Hart Steinmann']);
  assert.deepEqual(miss.sex.map(name), ['Jessica Hart Steinmann']);
});

test('kongresszusi ciklusok 1993-tól: épség és a történelmi kezdőnapok névsora', () => {
  const all = fedAllTerms(), st = fedStates();
  assert.equal(all.length, 8328);
  let prev = all[0];
  for (const t of all) {
    assert.ok(t.end > t.start && t.end > D('1993-01-03') && t.st >= 0 && t.st < 56 && t.party !== '' && t.caucus !== '', `hibás ciklus: ${t.i}`);
    // a szenátusi ciklus legfeljebb hat, a képviselőházi két év; Puerto Rico képviselőjének négyéves ciklusát a forrás 2021-ig egy rekordban közli
    assert.ok(t.ch === 'S' ? t.n >= 1 && t.n <= 3 && t.end - t.start <= 2193 : t.n >= 0 && t.n <= 53 && t.end - t.start <= (st[t.st] === 'PR' ? 1461 : 732), `hibás hely vagy hossz: ${t.i}`);
    assert.ok(t.row > prev.row || (t.row === prev.row && t.start >= prev.start), 'személy, majd kezdet szerinti sorrend');
    for (const s of t.spans) assert.ok(s.start >= t.start && s.end <= t.end && s.start < s.end);
    prev = t;
  }
  assert.equal(all.filter((t) => t.how === 1).length + all.filter((t) => t.how === 2).length, 53);
  assert.equal(all.filter((t) => t.spans.length > 0).length > 0, true);
  // a ciklusokból előálló névsor: egy helyen egy személy, egy személy egy helyen; a létszámok a korabeli üresedésekkel egyeznek
  const roster = (iso: string): { rep: number; del: number; sen: number; h: Record<string, number>; s: Record<string, number> } => {
    const d = D(iso), on = fedSeatsOn(d);
    assert.equal(new Set(on.map((t) => t.row)).size, on.length, `két helyen ülő személy: ${iso}`);
    assert.equal(new Set(on.map((t) => `${t.ch}${t.st}-${t.n}`)).size, on.length, `kétszer betöltött hely: ${iso}`);
    const rep = on.filter((t) => t.ch === 'H' && !TERR.has(st[t.st])), del = on.filter((t) => t.ch === 'H' && TERR.has(st[t.st])), sen = on.filter((t) => t.ch === 'S');
    return { rep: rep.length, del: del.length, sen: sen.length, h: tally(rep.map((t) => fedTermParty(t, d))), s: tally(sen.map((t) => fedTermParty(t, d))) };
  };
  // a 103. Kongresszus kezdete: 258 D, 176 R, 1 független; Szenátus 57 D, 43 R
  assert.deepEqual(roster('1993-01-06'), { rep: 435, del: 5, sen: 100, h: { D: 258, R: 176, I: 1 }, s: { D: 57, R: 43 } });
  // 1995 júniusa: a cikluson belüli pártváltásokkal 231 R, 203 D, 1 független; Szenátus 54 R, 46 D
  assert.deepEqual(roster('1995-06-01'), { rep: 435, del: 5, sen: 100, h: { D: 203, R: 231, I: 1 }, s: { D: 46, R: 54 } });
  assert.deepEqual(roster('2001-01-01'), { rep: 432, del: 5, sen: 100, h: { D: 208, R: 222, I: 2 }, s: { D: 46, R: 54 } });
  assert.deepEqual(roster('2009-01-01'), { rep: 434, del: 5, sen: 99, h: { D: 236, R: 198 }, s: { D: 48, R: 49, I: 2 } });
  assert.deepEqual(roster('2017-01-01'), { rep: 433, del: 6, sen: 100, h: { R: 246, D: 187 }, s: { R: 54, D: 44, I: 2 } });
  assert.deepEqual(roster('2021-01-01'), { rep: 430, del: 6, sen: 100, h: { R: 195, L: 1, D: 233, I: 1 }, s: { R: 52, D: 46, I: 2 } });
  // 2025-01-01: hat betöltetlen hely (CA-30, FL-1, NJ-3, NJ-9, NC-14, ND); a Szenátusban négy független
  assert.deepEqual(roster('2025-01-01'), { rep: 429, del: 6, sen: 100, h: { R: 219, D: 210 }, s: { D: 47, R: 49, I: 4 } });
  // a 119. Kongresszus kezdete: 219 R, 215 D, egy betöltetlen hely (FL-1); a Szenátusban egy hely még betöltetlen
  assert.deepEqual(roster('2025-01-04'), { rep: 434, del: 6, sen: 99, h: { R: 219, D: 215 }, s: { D: 45, R: 52, I: 2 } });
  // 2026-12-31: a ciklusokból számolt névsor megegyezik a Clerk és a senate.gov névsorával
  const on = new Set(fedSeatsOn(D('2026-12-31')).map((t) => t.row));
  assert.deepEqual([...on].sort((a, b) => a - b), [...fedMembers(119)].sort((a, b) => a - b));
  // a szolgálat kezdete: a lánc eleje ugyanabban a kamarában és tagállamban
  const grassley = fedTerms(fedRowByBioguide('G000386'));
  assert.equal(grassley[0].ch, 'S'); assert.equal(grassley[0].start, D('1993-01-05')); assert.equal(fedServiceStart(grassley[grassley.length - 1]), D('1981-01-05'));
  // a lánc eleje a forrás rekordja: a congress-legislators a 100. Kongresszus első napjától (1987-01-06) közli Pelosi első ciklusát
  const pelosi = fedTerms(fedRowByBioguide('P000197')); assert.equal(pelosi.length, 17); assert.equal(fedServiceStart(pelosi[pelosi.length - 1]), D('1987-01-06'));
  // megszakított szolgálatnál a lánc az utolsó megszakítás után kezdődik: Sherrod Brown 2026-12-15-től ismét szenátor
  const brown = fedTerms(fedRowByBioguide('B000944')); assert.equal(fedServiceStart(brown[brown.length - 1]), D('2026-12-15')); assert.equal(brown[brown.length - 1].how, 2);
});

test('bizottságok a 119. Kongresszusban: Clerk és senate.gov', () => {
  const k = fedCommittees();
  assert.equal(k.length, 54); assert.equal(k.filter((c) => c.ch === 'H').length, 27); assert.equal(k.filter((c) => c.ch === 'S').length, 27);
  assert.equal(new Set(k.map((c) => c.code)).size, 54);
  assert.equal(k.filter((c) => c.ch === 'H').reduce((a, c) => a + c.members.length, 0), 894);
  assert.equal(k.filter((c) => c.ch === 'S').reduce((a, c) => a + c.members.length, 0), 445);
  assert.deepEqual([0, 1, 2, 3].map((t) => k.filter((c) => c.type === t).length), [36, 7, 10, 1]);
  const m119 = fedMembers(119);
  for (const c of k) {
    assert.ok(c.en && c.hu && c.members.length >= 3, c.code);
    assert.equal(new Set(c.members.map((m) => m.row)).size, c.members.length, `ismétlődő tag: ${c.code}`);
    for (const m of c.members) assert.ok(m119.has(m.row), `nem tagja a 119. Kongresszusnak: ${c.code} ${name(m.row)}`);
    for (const r of [c.chair, c.ranking, c.vice]) assert.ok(r === -1 || c.members.some((m) => m.row === r), `a tisztségviselő nem tag: ${c.code}`);
    if (c.pair) { const o = k.find((x) => x.code === c.pair); assert.ok(o && o.pair === c.code && o.ch !== c.ch && c.type === 2, `hibás közös bizottsági pár: ${c.code}`); }
    // a képviselőházi tagok rangsora oldalanként 1-től folyamatos, a Szenátusban nincs rangsor
    for (const side of [0, 1] as const) { const rk = c.members.filter((m) => m.side === side).map((m) => m.rank).sort((a, b) => a - b); if (c.ch === 'S') assert.ok(rk.every((r) => r === 0)); else assert.ok(rk.every((r) => r >= 1) && new Set(rk).size === rk.length, c.code); }
  }
  // kézzel a Clerk bizottsági oldalairól és a senate.gov bizottsági XML-jéből
  const by = (code: string) => k.find((c) => c.code === code)!;
  const ju = by('JU00'); assert.deepEqual([ju.en, ju.maj, ju.min, name(ju.chair), name(ju.ranking), ju.members.length], ['Committee on the Judiciary', 25, 19, 'Jim Jordan', 'Jamie Raskin', 44]);
  const ap = by('AP00'); assert.deepEqual([ap.maj, ap.min, name(ap.chair), name(ap.ranking), name(ap.vice)], [35, 28, 'Tom Cole', 'Rosa DeLauro', 'Mario Díaz-Balart']);
  const wm = by('WM00'); assert.deepEqual([name(wm.chair), name(wm.ranking)], ['Jason Smith', 'Richard Neal']);
  const fi = by('SSFI00'); assert.deepEqual([fi.en, name(fi.chair), name(fi.ranking), fi.maj, fi.min], ['Committee on Finance', 'Mike Crapo', 'Ron Wyden', 14, 13]);
  const sj = by('SSJU00'); assert.deepEqual([name(sj.chair), name(sj.ranking)], ['Chuck Grassley', 'Dick Durbin']);
  const si = by('SLIN00'); assert.deepEqual([name(si.chair), name(si.vice)], ['Tom Cotton', 'Mark Warner']);
  assert.equal(by('EC00').pair, 'JSEC00'); assert.equal(by('JSTX00').pair, 'IT00');
  // a senate.gov névsorából: Sanders öt bizottsága
  assert.deepEqual(fedCommitteesOf(fedRowByBioguide('S000033')).sort(), ['SSBU00', 'SSEV00', 'SSFI00', 'SSHR00', 'SSVA00']);
});

test('vezetői posztok: a 119. Kongresszus tisztségviselői, a 120. bejelentett vezetői, a házelnök csak jelölt', () => {
  const posts = fedLeadPosts();
  assert.equal(posts.length, 38); assert.equal(new Set(posts.map((p) => p.key)).size, 38);
  assert.deepEqual([posts[37].key, posts[37].ch, posts[37].side], ['dscc', 'S', 'D']); // a lista végén: a korábbi posztok sorszáma nem változott
  // a motor kulcsai mind megvannak
  for (const key of ['spk', 'hmaj', 'hmin', 'hwh', 'smaj', 'smin', 'swh', 'ppt']) assert.ok(posts.some((p) => p.key === key), key);
  const l119 = fedLeadership(119), l120 = fedLeadership(120);
  assert.equal(l119.length, 28); assert.equal(l120.length, 38); assert.equal(fedLeadership().length, 66);
  assert.ok(l119.every((l) => l.status === 0 && (l.src === 'clerk' || l.src === 'senate')));
  const one = (c: 119 | 120, key: string): string => fedLeaderRows(c, key).map(name).join(', ');
  // kézzel a Clerk tagoldaláról és a senate.gov vezetői oldaláról
  assert.equal(one(119, 'spk'), 'Mike Johnson'); assert.equal(one(119, 'hmaj'), 'Steve Scalise'); assert.equal(one(119, 'hwh'), 'Tom Emmer');
  assert.equal(one(119, 'hmin'), 'Hakeem Jeffries'); assert.equal(one(119, 'hmwh'), 'Katherine Clark');
  assert.equal(one(119, 'smaj'), 'John Thune'); assert.equal(one(119, 'swh'), 'John Barrasso'); assert.equal(one(119, 'smin'), 'Chuck Schumer');
  assert.equal(one(119, 'smwh'), 'Dick Durbin'); assert.equal(one(119, 'ppt'), 'Chuck Grassley'); assert.equal(one(119, 'pos'), 'JD Vance');
  // a 119. Kongresszus minden vezetője tagja a kamarájának (a Szenátus elnöke az alelnök)
  const h119 = new Set([...fedHouse(119), ...fedDelegates(119)].map((s) => s.row)), s119 = new Set(fedSenate(119).map((s) => s.row));
  for (const l of l119) assert.ok(l.key === 'pos' || (l.ch === 'H' ? h119 : s119).has(l.row), `nem tagja a kamarának: ${l.key} ${name(l.row)}`);
  // a 120. Kongresszus: a házelnököt 2027-01-03-án választják – csak bejelentett jelöltek (állapot 2), a kimenetel nem dokumentált
  assert.deepEqual(fedLeaderRows(120, 'spk'), []);
  assert.deepEqual(l120.filter((l) => l.key === 'spk').map((l) => [name(l.row), l.status, l.src]), [['Hakeem Jeffries', 2, 'research'], ['Jim Jordan', 2, 'research']]);
  assert.equal(l120.filter((l) => l.status === 2).length, 2);
  // az ideiglenes szenátusi elnöknek nincs dokumentált jelöltje
  assert.equal(l120.filter((l) => l.key === 'ppt').length, 0); assert.deepEqual(fedLeaderRows(120, 'ppt'), []);
  // a frakciók megválasztott vezetői (állapot 1)
  assert.equal(one(120, 'smaj'), 'Chuck Schumer'); assert.equal(one(120, 'smin'), 'John Thune'); assert.equal(one(120, 'swh'), 'Brian Schatz'); assert.equal(one(120, 'smwh'), 'John Barrasso');
  assert.equal(one(120, 'hmaj'), 'Katherine Clark'); assert.equal(one(120, 'hwh'), 'Pete Aguilar'); assert.equal(one(120, 'hmin'), 'Jim Jordan'); assert.equal(one(120, 'hmwh'), 'Tom Emmer');
  for (const key of ['smaj', 'smin', 'swh', 'smwh', 'hmaj', 'hwh', 'hmin', 'hmwh']) assert.deepEqual(l120.filter((l) => l.key === key).map((l) => l.status), [1], key);
  assert.deepEqual(l120.filter((l) => l.status === 0).map((l) => [l.key, name(l.row)]), [['pos', 'JD Vance']]);
  // a 120. Kongresszus minden megnevezett vezetője megválasztott tagja a kamarájának
  const h120 = new Set([...fedHouse(120), ...fedDelegates(120)].map((s) => s.row)), s120 = new Set(fedSenate(120).map((s) => s.row));
  for (const l of l120) assert.ok(l.key === 'pos' || (l.ch === 'H' ? h120 : s120).has(l.row), `nem megválasztott tag: ${l.key} ${name(l.row)}`);
  // korábbi vezetők (congress-legislators; hiányos): ahol van adat, ott egyezik a közismert tényekkel, ahol nincs, ott −1
  assert.equal(fedLeadershipHistory().length, 157);
  for (const s of fedLeadershipHistory()) assert.ok(s.end === null || s.end > s.start, `hibás megbízatás: ${s.title}`);
  const on = (key: string, iso: string): string => name(fedLeaderOn(key, D(iso)));
  assert.equal(on('spk', '2012-06-01'), 'John Boehner'); assert.equal(on('spk', '2016-06-01'), 'Paul Ryan'); assert.equal(on('spk', '2020-06-01'), 'Nancy Pelosi');
  assert.equal(on('spk', '2023-10-10'), '', 'a házelnöki szék 2023-10-03 és 2023-10-25 között üres volt');
  assert.equal(on('spk', '2024-06-01'), 'Mike Johnson'); assert.equal(on('spk', '2026-12-31'), 'Mike Johnson');
  assert.equal(on('spk', '2009-06-01'), '', '2011 előttről nincs dokumentált házelnök a forrásban');
  assert.equal(on('spk', '2027-01-03'), '', 'a 120. Kongresszus házelnöke nem dokumentált');
  assert.equal(on('smaj', '2008-01-01'), 'Harry Reid'); assert.equal(on('smaj', '2016-01-01'), 'Mitch McConnell'); assert.equal(on('smaj', '2021-01-10'), 'Mitch McConnell');
  assert.equal(on('smaj', '2021-02-01'), 'Chuck Schumer'); assert.equal(on('smaj', '2026-12-31'), 'John Thune');
  assert.equal(on('ppt', '2022-06-01'), 'Patrick Leahy'); assert.equal(on('ppt', '2024-06-01'), 'Patty Murray'); assert.equal(on('ppt', '2026-06-01'), 'Chuck Grassley');
  assert.equal(on('hmin', '2020-01-01'), 'Kevin McCarthy');
  // a hivatalos névsortól eltérő, nyitva hagyott sor szabállyal lezárva
  assert.equal(on('hrpc', '2026-06-15'), 'Kevin Hern'); assert.equal(on('hrpc', '2026-12-15'), '');
  assert.equal(fedLeadershipHistory().filter((s) => s.endEst).length, 1);
});

test('képviselőházi csoportok: dokumentált (harmadlagos) taglisták', () => {
  const c = fedCaucuses();
  assert.deepEqual(c.map((x) => x.code), ['CPC', 'NDC', 'BDC', 'RSC', 'HFC', 'RGG', 'PSC']);
  assert.deepEqual(c.map((x) => x.side), ['D', 'D', 'D', 'R', 'R', 'R', '']);
  assert.deepEqual(c.map((x) => x.members.length), [100, 117, 25, 150, 34, 47, 49]);
  assert.equal(c.reduce((a, x) => a + x.members.length, 0), 522);
  assert.deepEqual(c.map((x) => x.listPublic), [true, true, true, false, false, false, true]);
  assert.deepEqual(c.map((x) => [x.n119, x.n120]), [[99, 0], [112, 142], [10, 23], [188, 0], [31, 0], [46, 0], [48, 0]]);
  for (const x of c) {
    assert.ok(x.rev > 1380000000 && x.en && x.hu, x.code);
    assert.equal(new Set(x.members).size, x.members.length, `ismétlődő tag: ${x.code}`);
  }
  // a pártcsoportok tagjai a csoport pártjának frakciójában ültek a 119. Kongresszusban, vagy a párt megválasztott új képviselői a 120.-ban
  const h120 = new Map([...fedHouse(120), ...fedDelegates(120)].map((s) => [s.row, s.party]));
  const elect = c.map((x) => x.members.filter((r) => !fedTerms(r).some((t) => t.end > D('2025-01-03'))));
  c.forEach((x, i) => { if (x.side) for (const r of x.members) assert.ok(elect[i].includes(r) ? h120.get(r) === x.side : fedTerms(r).some((t) => t.end > D('2025-01-03') && t.caucus === x.side), `${x.code}: ${name(r)}`); });
  // a Blue Dog Koalíció és a Szabadság Csoport listáján már megválasztott új tagok is állnak (a Wikipédia jelölése szerint pl. Mark Lamb, Steve Toth, Jace Yarbrough)
  assert.deepEqual(elect.map((l) => l.length), [0, 0, 14, 0, 3, 0, 0]);
  assert.deepEqual(elect[4].map(name).sort(), ['Jace Yarbrough', 'Mark Lamb', 'Steve Toth']);
  for (const l of elect) for (const r of l) assert.ok(h120.has(r), `nem megválasztott képviselő: ${name(r)}`);
  // a Kongresszusi Progresszív Csoport listáján szerepel a csoport egyetlen szenátor tagja
  assert.deepEqual(fedCaucusesOf(fedRowByBioguide('S000033')), ['CPC']);
  // a Szabadság Csoport (HFC) listáján: a csoport sajtóból ismert tagjai
  const hfc = c[4].members.map(name);
  for (const n of ['Andy Biggs', 'Chip Roy', 'Scott Perry', 'Andy Harris']) assert.ok(hfc.includes(n), `HFC: ${n}`);
});

test('elnökök és alelnökök 1789–2029 (executive.yaml)', () => {
  const ex = fedExecTerms(), p = ex.filter((x) => x.office === 'P'), v = ex.filter((x) => x.office === 'VP');
  assert.equal(ex.length, 131); assert.equal(p.length, 69); assert.equal(v.length, 62);
  // az elnöki ciklusok hézag és átfedés nélkül követik egymást 1789-04-30-tól 2029-01-20-ig
  assert.equal(p[0].start, D('1789-04-30')); assert.equal(p[p.length - 1].end, D('2029-01-20'));
  for (let i = 1; i < p.length; i++) assert.equal(p[i].start, p[i - 1].end, `hézag vagy átfedés a(z) ${i}. elnöki ciklus előtt`);
  for (let i = 1; i < v.length; i++) assert.ok(v[i].start >= v[i - 1].end, `átfedő alelnöki ciklus: ${i}`);
  assert.equal(new Set(p.map((x) => x.row)).size, 45, '45 különböző személy volt elnök');
  const on = (iso: string): (string | null)[] => { const a = fedPresidentOn(D(iso)), b = fedVicePresidentOn(D(iso)); return [a ? name(a.row) : null, a ? a.party : null, b ? name(b.row) : null]; };
  // kézzel az executive.yaml soraiból
  assert.deepEqual(on('1789-04-29'), [null, null, 'John Adams']);
  assert.deepEqual(on('1789-04-30'), ['George Washington', 'N', 'John Adams']);
  assert.deepEqual(on('1865-04-14'), ['Abraham Lincoln', 'R', 'Andrew Johnson']);
  assert.deepEqual(on('1865-04-15'), ['Andrew Johnson', 'D', null]);
  assert.deepEqual(on('1974-08-09'), ['Gerald Ford', 'R', null]);
  assert.deepEqual(on('1974-12-19'), ['Gerald Ford', 'R', 'Nelson Aldrich Rockefeller']);
  assert.deepEqual(on('2001-01-01'), ['Bill Clinton', 'D', 'Al Gore']);
  assert.deepEqual(on('2009-01-20'), ['Barack Obama', 'D', 'Joe Biden']);
  assert.deepEqual(on('2017-01-20'), ['Donald Trump', 'R', 'Mike Pence']);
  assert.deepEqual(on('2021-01-20'), ['Joe Biden', 'D', 'Kamala Harris']);
  assert.deepEqual(on('2027-01-01'), ['Donald Trump', 'R', 'JD Vance']);
  assert.deepEqual(on('2029-01-20'), [null, null, null]);
  const cur = fedPresidentOn(D('2027-01-01'))!; assert.deepEqual([cur.start, cur.end, cur.how], [D('2025-01-20'), D('2029-01-20'), 'el']);
  const ford = ex.filter((x) => name(x.row) === 'Gerald Ford'); assert.deepEqual(ford.map((x) => [x.office, x.start, x.end, x.how]), [['P', D('1974-08-09'), D('1977-01-20'), 'succ'], ['VP', D('1973-12-06'), D('1974-08-09'), 'app']]);
  const trump = fedPerson(cur.row); assert.deepEqual([trump.born, trump.sex, trump.wikidata, trump.formal], [1946, 0, 'Q22686', 'Donald J. Trump']);
  assert.equal(p.filter((x) => name(x.row) === 'Donald Trump').length, 2);
});

test('kormány 2026-12-31-én és a kabinetjelölések 1977–2026', () => {
  const posts = fedCabPosts(), cab = fedCabinet();
  assert.equal(posts.length, 22); assert.equal(cab.length, 22);
  // a 15 minisztérium a törvényes utódlási sorrendben, utánuk a kabinetrangú posztok
  assert.deepEqual(posts.filter((p) => p.rank > 0).map((p) => p.code), ['DOS', 'TREAS', 'DOD', 'DOJ', 'DOI', 'USDA', 'DOC', 'DOL', 'HHS', 'HUD', 'DOT', 'DOE', 'ED', 'VA', 'DHS']);
  assert.deepEqual(posts.filter((p) => p.rank > 0).map((p) => p.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.deepEqual(posts.filter((p) => p.cabinetRank).map((p) => p.code), ['WHCOS', 'EPA', 'OMB', 'DNI', 'CIA', 'USTR', 'SBA']);
  assert.deepEqual(cab.map((c) => c.post.code), posts.map((p) => p.code));
  for (const c of cab) {
    assert.ok(c.row >= 0 && c.stt === 'conf' && c.post.en && c.post.hu && c.since !== null && c.since >= D('2025-01-20') && c.since <= D('2026-12-30'), c.post.code);
    assert.equal(c.basis === 0, c.confirmed !== null, c.post.code);
    if (c.confirmed !== null && c.tookOffice !== null) assert.ok(c.tookOffice >= c.confirmed && c.tookOffice - c.confirmed <= 7, `a hivatalba lépés a megerősítést követi: ${c.post.code}`);
    if (c.actingFrom !== null) assert.ok(c.confirmed !== null && c.actingFrom < c.confirmed);
  }
  assert.equal(new Set(cab.map((c) => c.row)).size, 22);
  // a minisztériumok vezetőit a Szenátus megerősítette (hivatalos nap és szavazat)
  assert.ok(cab.filter((c) => c.post.rank > 0).every((c) => c.basis === 0 && c.confSrc === 'sencab' && c.src === 'wh' && c.yeas > 0 && c.nays >= 0));
  const get = (code: string) => cab.find((c) => c.post.code === code)!;
  // kézzel a Fehér Ház kabinetoldaláról és a Szenátus Trump_47_cabinet táblájából
  const dos = get('DOS'); assert.deepEqual([name(dos.row), dos.confirmed, dos.yeas, dos.nays], ['Marco Rubio', D('2025-01-20'), 99, 0]);
  const tre = get('TREAS'); assert.deepEqual([name(tre.row), tre.confirmed, tre.yeas, tre.nays], ['Scott Bessent', D('2025-01-27'), 68, 29]);
  const doj = get('DOJ'); assert.deepEqual([name(doj.row), doj.confirmed, doj.yeas, doj.nays, doj.actingFrom], ['Todd Blanche', D('2026-08-08'), 50, 49, D('2026-04-02')]);
  const doi = get('DOI'); assert.deepEqual([name(doi.row), doi.confirmed, doi.yeas, doi.nays], ['Doug Burgum', D('2025-01-30'), 80, 17]);
  const dod = get('DOD'); assert.deepEqual([name(dod.row), dod.post.en, dod.whTitle, dod.yeas, dod.nays], ['Pete Hegseth', 'Secretary of Defense', 'Secretary of War', 51, 50]);
  assert.equal(name(get('HHS').row), 'Robert F. Kennedy Jr.'); assert.equal(name(get('DHS').row), 'Markwayne Mullin');
  // a Fehér Ház kabinetfőnökét nem a Szenátus erősíti meg; a személy forrása harmadlagos
  const cos = get('WHCOS'); assert.deepEqual([name(cos.row), cos.basis, cos.confirmed, cos.src], ['Stephen Miller', 2, null, 'wpcab']);
  // a kongresszusi múlttal rendelkező kormánytag ugyanaz a személysor, mint a ciklustáblában
  assert.equal(fedPerson(dos.row).bioguide, 'R000595'); assert.ok(fedTerms(dos.row).length >= 3);
  // a kabinetjelölések története
  const hist = fedCabinetHistory();
  assert.equal(hist.length, 242); assert.equal(hist.filter((r) => r.result === 1).length, 221); assert.equal(hist.filter((r) => r.result === 5).length, 4);
  assert.deepEqual([...new Set(hist.map((r) => r.adm))], [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...new Set(hist.map((r) => name(r.president)))], ['Jimmy Carter', 'Ronald Reagan', 'George H. W. Bush', 'Bill Clinton', 'George W. Bush', 'Barack Obama', 'Donald Trump', 'Joe Biden']);
  for (const r of hist) {
    assert.ok(r.post.rank > 0 && r.row >= 0, 'csak a 15 minisztérium szerepel');
    if (r.result === 1) { assert.ok(r.decided !== null && r.decided >= D('1977-01-20') && r.decided <= D('2026-12-30'), `megerősítés napja: ${name(r.row)}`); assert.equal(fedPresidentOn(r.decided)!.row, r.president, `a megerősítés az adott elnök idejére esik: ${name(r.row)}`); }
    // név szerinti szavazásnál legfeljebb 100 szenátor szavaz; az alelnök döntő szavazatával 51–50 is lehet (DeVos 2017, Hegseth 2025)
    if (r.vote === 1) assert.ok(r.yeas >= 0 && r.nays >= 0 && (r.yeas + r.nays <= 100 || (r.yeas === 51 && r.nays === 50)), name(r.row)); else assert.deepEqual([r.yeas, r.nays], [-1, -1]);
  }
  // kézzel a Szenátus tábláiból; Vilsack 2021-es napja a forrás elírásának („3021”) javítása
  const row = (adm: number, code: string, who: string) => hist.find((r) => r.adm === adm && r.post.code === code && name(r.row) === who)!;
  const vil = row(7, 'USDA', 'Tom Vilsack'); assert.deepEqual([vil.decided, vil.result, vil.yeas, vil.nays], [D('2021-02-23'), 1, 92, 7]);
  assert.equal(row(5, 'USDA', 'Tom Vilsack').row, vil.row, 'ugyanaz a személy egy sorszámon');
  const bondi = row(8, 'DOJ', 'Pam Bondi'); assert.deepEqual([bondi.decided, bondi.result, bondi.yeas, bondi.nays], [D('2025-02-04'), 1, 54, 46]);
  const gates = row(5, 'DOD', 'Robert Gates'); assert.equal(gates.result, 5);
  assert.deepEqual(hist.filter((r) => r.yeas + r.nays > 100).map((r) => [name(r.row), r.yeas, r.nays]), [['Betsy DeVos', 51, 50], ['Pete Hegseth', 51, 50]]);
  // a mai miniszterek megerősítése a történetben is szerepel, ugyanazzal a nappal
  for (const c of cab) if (c.post.rank > 0) assert.ok(hist.some((r) => r.adm === 8 && r.post === c.post && r.row === c.row && r.result === 1 && r.decided === c.confirmed), c.post.code);
  // az utoljára megerősített miniszterek: 1977-01-20 előtt nincs adat; a hivatalban maradt miniszter jelölve
  assert.equal(fedLastConfirmedOn(D('1977-01-19')), null);
  const lc = fedLastConfirmedOn(D('2009-01-21'))!;
  assert.equal(lc.length, 15);
  assert.deepEqual(lc.filter((x) => x.post.code === 'DOD').map((x) => [name(x.row), x.confirmed, x.holdover]), [['Robert Gates', D('2006-12-06'), true]]);
  assert.deepEqual(lc.filter((x) => x.post.code === 'DOS').map((x) => [name(x.row), x.confirmed, x.holdover]), [['Hillary Clinton', D('2009-01-21'), false]]);
  assert.deepEqual(lc.filter((x) => x.post.code === 'TREAS').map((x) => [x.row, x.confirmed]), [[-1, null]]);
  const now = fedLastConfirmedOn(D('2026-12-31'))!;
  assert.deepEqual(now.map((x) => x.row), cab.filter((c) => c.post.rank > 0).map((c) => c.row));
});

test('Legfelsőbb Bíróság: a kilenc bíró és a történeti lista (supremecourt.gov, Szenátus)', () => {
  const all = fedJustices(), sit = fedSittingJustices();
  // a Szenátus szünetében kinevezett, utóbb megerősített bírák (az eskü megelőzi a jelölést)
  const RECESS = ['Thomas Johnson', 'Bushrod Washington', 'Smith Thompson', 'Levi Woodbury', 'Benjamin Robbins Curtis', 'Earl Warren', 'William J. Brennan Jr.', 'Potter Stewart'];
  assert.equal(all.length, 121); assert.equal(new Set(all.map((j) => j.row)).size, 116); assert.equal(sit.length, 9);
  assert.equal(all.filter((j) => j.chief).length, 17, '17 főbírói megbízatás');
  for (let i = 1; i < all.length; i++) assert.ok(all[i].oath >= all[i - 1].oath, 'az eskü napja szerinti sorrend');
  for (const j of all) {
    assert.ok(j.seat >= 0 && j.seat <= 10 && j.by >= 0 && j.byParty !== '' && (j.end === null || j.end >= j.oath), name(j.row));
    const p = fedPresidentOn(j.nominated ?? j.oath); assert.ok(p, name(j.row));
    // jelölés, megerősítés, eskü – kivéve a Szenátus szünetében kinevezett bírákat, akik a jelölés előtt tettek esküt
    if (j.confirmed !== null && j.nominated !== null) { assert.ok(j.confirmed >= j.nominated, name(j.row)); assert.equal(j.oath < j.confirmed, RECESS.includes(name(j.row)), `jelölés, megerősítés, eskü sorrendje: ${name(j.row)}`); if (j.oath < j.confirmed) assert.ok(j.oath < j.nominated); }
    // a bíráknak van születési évük (harmadlagos forrás); a nemük nincs a forrásokban, kivéve azt, aki elnökként is szerepel (Taft)
    const jp = fedPerson(j.row); assert.ok(jp.born > 0 && (jp.src === 5 ? jp.sex === 2 : jp.src === 3), `születési év és nem: ${jp.name}`);
  }
  // egy helyen a megbízatások nem fedik át egymást
  for (let seatNo = 0; seatNo <= 10; seatNo++) { const l = all.filter((j) => j.seat === seatNo); for (let i = 1; i < l.length; i++) assert.ok(l[i - 1].end !== null && l[i].oath >= l[i - 1].end!, `átfedés a(z) ${seatNo}. helyen`); }
  // kézzel a supremecourt.gov listájáról (eskü) és a Szenátus jelölési táblájából (jelölés, megerősítés, szavazat)
  assert.deepEqual(sit.map((j) => name(j.row)), ['John Roberts', 'Clarence Thomas', 'Samuel Alito', 'Sonia Sotomayor', 'Elena Kagan', 'Neil Gorsuch', 'Brett Kavanaugh', 'Amy Coney Barrett', 'Ketanji Brown Jackson']);
  assert.deepEqual(sit.map((j) => j.oath), ['2005-09-29', '1991-10-23', '2006-01-31', '2009-08-08', '2010-08-07', '2017-04-10', '2018-10-06', '2020-10-27', '2022-06-30'].map(D));
  assert.deepEqual(sit.map((j) => name(j.by)), ['George W. Bush', 'George H. W. Bush', 'George W. Bush', 'Barack Obama', 'Barack Obama', 'Donald Trump', 'Donald Trump', 'Donald Trump', 'Joe Biden']);
  assert.deepEqual(sit.map((j) => j.byParty), ['R', 'R', 'R', 'D', 'D', 'R', 'R', 'R', 'D']);
  assert.deepEqual(sit.map((j) => j.chief), [true, false, false, false, false, false, false, false, false]);
  assert.equal(new Set(sit.map((j) => j.seat)).size, 9);
  const roberts = sit[0]; assert.deepEqual([roberts.nominated, roberts.confirmed, roberts.yeas, roberts.nays, roberts.oathMark, fedPerson(roberts.row).born], [D('2005-09-06'), D('2005-09-29'), 78, 22, '', 1955]);
  const kbj = sit[8]; assert.deepEqual([kbj.nominated, kbj.confirmed, kbj.yeas, kbj.nays, fedPerson(kbj.row).born], [D('2022-02-28'), D('2022-04-07'), 53, 47, 1970]);
  const jay = all.find((j) => name(j.row) === 'John Jay')!; assert.deepEqual([jay.oath, jay.end, jay.chief, jay.oathMark, name(jay.by), jay.byParty], [D('1789-10-19'), D('1795-06-29'), true, 'a', 'George Washington', 'N']);
  const tm = all.find((j) => name(j.row) === 'Thurgood Marshall')!; assert.deepEqual([tm.oath, tm.end, tm.yeas, tm.nays, name(tm.by)], [D('1967-10-02'), D('1991-10-01'), 69, 11, 'Lyndon B. Johnson']);
  // a főbíróvá előléptetett bíró két megbízatása; William Howard Taft ugyanaz a személysor elnökként és főbíróként
  const rehn = all.filter((j) => name(j.row) === 'William Rehnquist'); assert.deepEqual(rehn.map((j) => [j.chief, j.oath, j.end]), [[false, D('1972-01-07'), D('1986-09-26')], [true, D('1986-09-26'), D('2005-09-03')]]);
  const taft = all.find((j) => fedPerson(j.row).formal === 'William Howard Taft')!; assert.ok(taft.chief && fedExecTerms().some((x) => x.office === 'P' && x.row === taft.row));
  assert.deepEqual([name(taft.row), fedPerson(taft.row).born, taft.oath, taft.end], ['William H. Taft', 1857, D('1921-07-11'), D('1930-02-03')]);
  // a Bíróság összetétele egy adott napon
  const court = (iso: string): string[] => fedCourtOn(D(iso)).map((j) => (j.chief ? '*' : '') + name(j.row));
  assert.deepEqual(court('2026-12-31').sort(), sit.map((j) => (j.chief ? '*' : '') + name(j.row)).sort());
  assert.deepEqual(court('1986-09-26'), ['William J. Brennan Jr.', 'Byron White', 'Thurgood Marshall', 'Harry Blackmun', 'Lewis F. Powell Jr.', 'John Paul Stevens', "Sandra Day O'Connor", '*William Rehnquist', 'Antonin Scalia']);
  assert.equal(court('2016-06-01').length, 8); assert.equal(court('2020-10-01').length, 8); assert.equal(court('1864-01-15').length, 10); assert.equal(court('1789-10-19').length, 2);
  for (const iso of ['1950-06-01', '1975-06-01', '2001-01-01', '2009-01-01', '2017-01-01', '2021-01-01', '2025-01-01']) { const c = fedCourtOn(D(iso)); assert.equal(c.length, iso === '2017-01-01' ? 8 : 9, iso); assert.equal(c.filter((j) => j.chief).length, 1, iso); assert.equal(new Set(c.map((j) => j.seat)).size, c.length, iso); }
});

test('Voteview: pótolt pályafutás-pontszámok és kongresszusonkénti Nokken–Poole-pontszám', () => {
  // HSall_members.csv: Paul Mitchell (icpsr 21737) 0,422 / 0,311; Nokken–Poole 116. Kongresszus: 0,421 (a függetlenként leadott néhány szavazás külön sorát nem használjuk)
  const pm = fedRowByBioguide('M001201'); assert.deepEqual(fedNominate(pm), [0.422, 0.311]); assert.deepEqual(fedNokkenPoole(pm).map((x) => x.congress), [115, 116]); assert.equal(fedNokkenPoole(pm)[1].score, 0.421);
  assert.equal(fedPeople().filter((p) => fedNominate(p.row)).length, 1838);
  let n = 0; for (const p of fedPeople()) { const a = fedNokkenPoole(p.row); n += a.length; for (let i = 0; i < a.length; i++) assert.ok(a[i].congress >= 103 && a[i].congress <= 119 && Math.abs(a[i].score) <= 1 && (i === 0 || a[i].congress > a[i - 1].congress), p.name); }
  assert.ok(n > 8000, String(n)); for (const s of fedSenate(119)) assert.ok(s.row < 0 || fedNokkenPoole(s.row).length > 0 || fedPerson(s.row).name === 'Alan Armstrong', fedPerson(s.row).name);
});

test('függőben lévő dokumentált változások 2027-01-01 után', () => {
  const p = fedPending();
  assert.deepEqual(p.map((x) => [x.day, x.kind, x.key, x.office, x.action, name(x.row), x.status, x.conf]), [
    [D('2027-01-03'), 'congress', 'c120', '', 'convene', '', 'doc', 'A'],
    [D('2027-01-03'), 'seat', 's-mn1-out', 'S:MN-1', 'vacate', 'Amy Klobuchar', 'ann', 'B'],
    [D('2027-01-04'), 'seat', 's-mn1-in', 'S:MN-1', 'appoint', 'Kelly Morrison', 'ann', 'B'],
    [D('2027-01-04'), 'seat', 'h-mn3-out', 'H:MN-3', 'vacate', 'Kelly Morrison', 'ann', 'B'],
    [D('2027-01-16'), 'seat', 's-tn1-out', 'S:TN-1', 'vacate', 'Marsha Blackburn', 'exp', 'C'],
  ]);
  const ids = new Set(fedMeta().sources.map((s) => s.id)); for (const x of p) assert.ok(ids.has(x.src), x.key);
  assert.equal(fedPending(D('2027-01-01')).length, 5); assert.equal(fedPending(D('2027-01-04')).length, 3); assert.equal(fedPending(D('2027-01-18')).length, 0);
  // a tisztségkulcsok létező helyekre mutatnak, a távozók ott ülnek a 120. Kongresszus névsorában
  const keys = new Set([...fedHouse(120), ...fedSenate(120)].map((s) => s.key));
  for (const x of p) if (x.kind === 'seat') { assert.ok(keys.has(x.office), x.office); if (x.action === 'vacate') assert.equal(seat([...fedHouse(120), ...fedSenate(120)], x.office).row, x.row, x.key); }
  // a tennessee-i üresedés napja a kormányzói beiktatás napja; a két forrás eltérése a listában áll
  assert.ok(fedReconciliation().some((r) => r.key === 'S:TN-1' && r.a.includes('2027-01-16') && r.b.includes('2027-01-17')));
  // a házelnök megválasztása nem szerepel a változások között: a kimenetele nem dokumentált
  assert.ok(!p.some((x) => x.key.includes('spk') || x.office === 'spk'));
});

test('valós nevek a kitalált szereplők kizárásához és a forráseltérések listája', () => {
  const n = fedRealNames(), set = new Set(n);
  assert.equal(set.size, n.length); assert.ok(n.length > 3000, `névalakok: ${n.length}`);
  assert.deepEqual([...n].sort(), n);
  for (const x of n) assert.ok(x === x.trim() && x.length >= 4, `hibás névalak: «${x}»`);
  // minden személy közismert és formális neve benne van, ékezet nélküli változatban is
  for (const p of fedPeople()) { assert.ok(set.has(p.name), p.name); if (p.formal) assert.ok(set.has(p.formal), p.formal); assert.ok(set.has(p.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')), p.name); }
  for (const x of ['Bernie Sanders', 'Bernard Sanders', 'Donald Trump', 'Donald J. Trump', 'JD Vance', 'Joe Biden', 'Joseph Biden', 'John Roberts', 'Scott Bessent', 'Robert F. Kennedy Jr.', 'Robert Kennedy',
    'Hakeem Jeffries', 'Mike Johnson', 'Nancy Pelosi', 'Chuy García', 'Chuy Garcia', 'Jesús García', 'Jesus Garcia', 'Ketanji Jackson', 'Jessica Steinmann', 'Abraham Lincoln']) assert.ok(set.has(x), `hiányzik: ${x}`);
  // forráseltérések: minden sor megnevezi a kört, a helyet, a mezőt és a két forrás értékét
  const rec = fedReconciliation();
  assert.equal(rec.length, 40);
  for (const r of rec) assert.ok(r.scope && r.key && r.field && r.a && r.b && r.a !== r.b, JSON.stringify(r));
  const count = (scope: string): number => rec.filter((r) => r.scope === scope).length;
  assert.deepEqual(['H119', 'S119', 'S120', 'H120', 'K119', 'L119', 'CM', 'CAB', 'PEND'].map(count), [9, 0, 2, 9, 6, 1, 9, 2, 2]);
  // a 119. Kongresszus névsoraiban a Clerk, a senate.gov és a congress-legislators csak az elődök távozási napjában tér el (6 sor);
  // a Clerk szolgálati táblázatához képest pedig három régi, ciklus közben kezdődött mandátum kezdőnapjában (3 sor)
  assert.deepEqual(rec.filter((r) => r.scope === 'H119').map((r) => r.field).sort(), [...Array(3).fill('a jelenlegi szolgálat kezdete'), ...Array(6).fill('az előd távozása')]);
  assert.deepEqual(rec.filter((r) => r.field === 'a jelenlegi szolgálat kezdete').map((r) => [r.key, r.a, r.b]), [
    ['H:MD-5', 'Clerk (szolgálati táblázat): 1981-05-19', 'congress-legislators (a cikluslánc első napja): 1981-01-05'],
    ['H:CA-11', 'Clerk (szolgálati táblázat): 1987-06-02', 'congress-legislators (a cikluslánc első napja): 1987-01-06'],
    ['H:NJ-6', 'Clerk (szolgálati táblázat): 1988-11-08', 'congress-legislators (a cikluslánc első napja): 1987-01-06']]);
  assert.deepEqual(rec.filter((r) => r.key === 'H:FL-1').map((r) => [r.a, r.b]), [['Clerk: 2025-01-03', 'congress-legislators (ciklusvég): 2024-11-13']]);
  // Puerto Rico négyéves ciklusa: a Clerk megválasztott-listája és a congress-legislators rekordja szemben a kutatási jegyzettel
  assert.equal(rec.filter((r) => r.key === 'D:PR' && r.field === 'a ciklus').length, 1);
});

test('állandó személykulcsok: egyediek, a sorrendtől függetlenek, visszakereshetők', () => {
  const people = fedPeople(), keys = people.map((p) => fedPersonKey(p.row));
  assert.equal(new Set(keys).size, 2310, 'a kulcsok egyediek');
  for (const p of people) { assert.match(keys[p.row], /^([A-Z]\d{6}|Q\d+|x[0-9a-f]{8})$/, p.name); assert.equal(fedRowByKey(keys[p.row]), p.row); }
  // bioguide-azonosító 1 974 személynél, Wikidata-azonosító további 18-nál, számolt kulcs 324-nél (198 kormánytag, 115 bíró, 11 elnök vagy alelnök)
  assert.deepEqual([/^[A-Z]\d{6}$/, /^Q\d+$/, /^x/].map((re) => keys.filter((k) => re.test(k)).length), [1974, 18, 323]);
  for (const p of people) assert.equal(keys[p.row][0] === 'x', !p.bioguide && !p.wikidata, p.name);
  assert.equal(fedRowByKey('nincs ilyen'), -1); assert.equal(fedPersonKey(-1), ''); assert.equal(fedFirstOffice(-1), null);
  const by = (n: string): number => { const l = people.filter((p) => p.name === n); assert.equal(l.length, 1, n); return l[0].row; };
  assert.equal(fedPersonKey(by('Bernie Sanders')), 'S000033'); assert.equal(fedPersonKey(by('George Washington')), 'W000178');
  assert.equal(fedPersonKey(by('Juliana Stratton')), 'Q27787878'); // a Wikidata-szám a newcomers_120_wikidata.json sorából
  // az első dokumentált tisztség: minden személynek van; kézzel a forrásokból
  assert.ok(people.every((p) => fedFirstOffice(p.row) !== null));
  assert.deepEqual(fedFirstOffice(by('Stephen Miller')), { office: 'C:WHCOS', day: D('2026-11-09') });
  assert.deepEqual(fedFirstOffice(by('John Jay')), { office: 'J', day: D('1789-10-19') });
  assert.deepEqual(fedFirstOffice(by('Cyrus Vance')), { office: 'C:DOS', day: D('1977-01-20') });
  assert.deepEqual(fedFirstOffice(by('George Washington')), { office: 'P', day: D('1789-04-30') });
  assert.deepEqual(fedFirstOffice(by('Jessica Hart Steinmann')), { office: 'H:TX', day: D('2027-01-03') });
  assert.deepEqual(fedFirstOffice(by('Juliana Stratton')), { office: 'S:IL', day: D('2027-01-03') });
  assert.deepEqual(fedFirstOffice(by('Bernie Sanders')), { office: 'H:VT', day: D('1993-01-05') });
  // a számolt kulcs receptje egy független megvalósítással: 'x' + FNV-1a-32('<név>|<születési év>|<tisztség>@<nap>|US')
  const fnv = (t: string): string => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, '0'); };
  assert.equal(fedPersonKey(by('Stephen Miller')), 'x' + fnv(`stephen miller|0|C:WHCOS@${D('2026-11-09')}|US`));
  assert.equal(fedPersonKey(by('John Jay')), 'x' + fnv(`john jay|1745|J@${D('1789-10-19')}|US`));
  assert.equal(fedPersonKey(by('Robert F. Kennedy Jr.')), 'x' + fnv(`robert f kennedy jr|0|C:HHS@${D('2025-01-20')}|US`));
});

test('kabinetrangú betöltők a történelmi kezdőnapokon: nyolc poszt, hét új személy a személytábla végén', () => {
  const H = fedCabinetRankHolders(); assert.equal(H.length, 8);
  assert.deepEqual(H.map((h) => [h.post.code, name(h.row), h.day, h.since, h.confirmed, h.src]), [
    ['CIA', 'George Tenet', D('2001-01-21'), D('1997-07-11'), null, 'wpdci'], ['WHCOS', 'Andrew Card Jr.', D('2001-01-21'), D('2001-01-20'), null, 'wpwhcos'],
    ['CIA', 'Michael Hayden', D('2009-01-21'), D('2006-05-30'), null, 'wpcia'], ['OMB', 'Peter Orszag', D('2009-01-21'), D('2009-01-20'), null, 'wpomb'],
    ['WHCOS', 'Reince Priebus', D('2017-01-21'), D('2017-01-20'), null, 'wpwhcos'], ['DNI', 'Avril Haines', D('2021-01-21'), D('2021-01-21'), D('2021-01-20'), 'wpdni'],
    ['WHCOS', 'Ron Klain', D('2021-01-21'), D('2021-01-20'), null, 'wpwhcos'], ['WHCOS', 'Susie Wiles', D('2025-01-21'), D('2025-01-20'), null, 'wpwhcos']]);
  // a sorok a tábla végén állnak: a korábbi 2303 személy sorszáma nem változott
  assert.deepEqual(H.map((h) => h.row), [2303, 2077, 2304, 2305, 2306, 2307, 2308, 2309]); assert.equal(name(2302), 'Ketanji Brown Jackson');
  // a 2001-es kabinetfőnök korábbi miniszterként már szerepelt: egyetlen személy, a régi kulcsával; a másik névalakja is a valós nevek között van
  assert.deepEqual([fedPersonKey(2077), fedPerson(2077).formal, fedFirstOffice(2077)!.office], ['x2fa93c7f', 'Andy Card', 'C:DOT']); assert.equal(fedPeople().filter((p) => / Card( Jr\.)?$/.test(p.name)).length, 1); assert.ok(fedRealNames().includes('Andy Card'));
  for (const h of H.filter((x) => x.row >= 2303)) { const p = fedPerson(h.row); assert.ok(h.since <= h.day && p.src >= 8 && p.born > 1940 && p.sex === 2 && !p.bioguide && !p.wikidata, p.name); assert.deepEqual(fedPersonSources(h.row), { identity: h.src, birth: 'wpbio' });
    assert.deepEqual(fedFirstOffice(h.row), { office: 'C:' + h.post.code, day: h.since }); assert.equal(fedRowByKey(fedPersonKey(h.row)), h.row); }
  assert.ok(H.every((h) => fedRealNames().includes(name(h.row)) && fedMeta().sources.some((s) => s.id === h.src)));
});
