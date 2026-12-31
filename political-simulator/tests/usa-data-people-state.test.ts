// A people-state.json ellenőrzése az olvasón keresztül: a szerződés kemény összegei és kézzel, a forrástáblákból ellenőrzött értékek.
// Futtatás: node --test tests/usa-data-people-state.test.ts
import { stRuleValue } from '../src/usa/pack-rules.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  peopleStateMeta, stateParties, statePartyIndex, statePersonCount, statePersonNames, statePerson, realNames,
  governorTerms, governorPartyOn, governorPartySwitches, governorsNow, governorsElect, governorsReelected, stateOfficers, officerRuleKey, incomingOfficers,
  stateChambers, stateChamberRow, chamberVintageHu, districtMagnitudes, extraDistricts, chamberSeats, chamberLeaders, stateCourts,
  cityHeads, cityTitles, top50Mayors, countyHeads,
  STATE_PARTY_HU, SELECTION_HU, VINTAGE_HU, COURT_SELECTION_HU, FORM_HU, CITY_TITLE_HU, STATE_OFFICE_HU,
} from '../src/usa/pack-people-state.ts';

/** A közös sorrend 56 egysége (FIPS-sorrend): a teszt saját, kézzel írt listája. */
const USPS = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'AS', 'GU', 'MP', 'PR', 'VI'];
const NOT_STATE = new Set(['DC', 'AS', 'GU', 'MP', 'PR', 'VI']);
const st = (u: string): number => { const i = USPS.indexOf(u); assert.ok(i >= 0, u); return i; };
const isState = (i: number): boolean => !NOT_STATE.has(USPS[i]);
const day = (y: number, m: number, d: number): number => Date.UTC(y, m - 1, d) / 864e5;
const D0 = day(2026, 12, 31);
const P = (code: string): number => { const i = statePartyIndex(code); assert.ok(i >= 0, code); return i; };
const name = (row: number): string => statePersonNames()[row];
const tally = (parties: number[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const p of parties) { const k = p < 0 ? '?' : stateParties()[p]; out[k] = (out[k] ?? 0) + 1; }
  return out;
};
const sum = (a: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
/** Egy kamara adott sorszámú körzetének (a kamarán belül 0-tól) helyei. */
const seatsOf = (u: string, kind: 'U' | 'L', offset: number) => {
  const row = stateChamberRow(st(u), kind), c = stateChambers()[row];
  return chamberSeats(row).filter((s) => s.district === c.dist0 + offset);
};

test('people-state: fejléc, méret, források és státuszok', () => {
  const bytes = readFileSync(new URL('../data/usa/people-state.json', import.meta.url)).length;
  assert.ok(bytes <= 340000, `a fájl ${bytes} bájt`);
  const m = peopleStateMeta();
  assert.equal(m.v, 1);
  assert.equal(m.asOf, '2026-12-30');
  assert.ok(m.sources.length >= 10);
  for (const s of m.sources) {
    assert.ok(s.id && s.pub && s.title && s.url && s.got && s.lic, s.id);
    assert.ok(['official', 'academic', 'tertiary'].includes(s.kind), s.id);
  }
  // minden személyi forrás harmadlagos; hivatalos csak a körzetek és a népességi küszöb forrása
  assert.deepEqual(m.sources.filter((s) => s.kind === 'official').map((s) => s.id).sort(), ['cen', 'tiger']);
  for (const [k, v] of Object.entries(m.status)) assert.ok(['doc', 'est', 'mixed'].includes(v), k);
  assert.equal(m.status['ch.vin'], 'est');
  assert.equal(m.status['gov.el.s'], 'mixed');
  assert.equal(m.status['lead.p'], 'mixed');
  assert.equal(Object.keys(m.status).length, 125);     // minden oszlopnak van státusza
  assert.deepEqual(Object.entries(m.status).filter((e) => e[1] !== 'doc').map((e) => e[0]).sort(),
    ['ch.vin', 'city.c', 'city.cn', 'cx.cf', 'gov.el.s', 'gov.re.s', 'inc.s', 'lead.p', 'lead.pre', 'ppl.k', 'xd.cty']);
  // minden becsült vagy vegyes oszlop módszere szerepel a megjegyzésekben
  for (const k of ['ppl.k', 'ch.vin', 'xd.cty', 'lead.pre', 'lead.p', 'city.c', 'city.cn', 'cx.cf', 'gov.el.s', 'gov.re.s', 'inc.s']) assert.ok(m.notes.some((n) => n.includes(k)), k);
  assert.ok(m.notes.length >= 8);
  for (const code of stateParties()) assert.ok(STATE_PARTY_HU[code], code);
});

test('people-state: személytár – csak név, születési év, nem, azonosító', () => {
  const n = statePersonCount(), names = statePersonNames();
  assert.equal(names.length, n);
  assert.ok(n > 8500 && n < 9500, String(n));
  for (const s of names) assert.ok(s.length > 2 && !s.includes('|') && s.trim() === s, s);
  let born = 0, sexed = 0, qids = 0;
  for (let i = 0; i < n; i++) {
    const p = statePerson(i);
    assert.ok(p.born === 0 || (p.born >= 1897 && p.born <= 2008), `${p.name} ${p.born}`);
    assert.ok([0, 1, 2, 3].includes(p.sex) && [0, 1, 2, 3].includes(p.link));
    if (p.born) born++; if (p.sex < 2) sexed++; if (p.qid) qids++;
  }
  assert.ok(born > 4000 && sexed > 7500 && qids > 1000, `${born} ${sexed} ${qids}`);
  const rn = realNames();
  assert.ok(rn.length > 8500); assert.ok(rn.includes('Skip Henderson') && rn.includes('Ted Green'), 'becenévvel képzett alak');
  for (const p of statePersonNames()) assert.doesNotMatch(p, /^(mayor|dr|hon|rev|mr|mrs|ms|the honorable)\b\.?\s/i, p);
  assert.equal(new Set(rn).size, rn.length);
  for (const who of ['Tommy Tuberville', 'Cindy Holscher', 'Zohran Mamdani', 'Kathy Hochul', 'Janeese Lewis George']) assert.ok(rn.includes(who), who);
});

test('people-state: kormányzók 2026-12-31-én 25 D / 25 R, a megválasztottak beiktatása után 30 D / 20 R', () => {
  const now = governorsNow(), terms = governorTerms();
  assert.equal(now.length, 56);
  assert.equal(terms.length, 405);
  assert.deepEqual(tally(now.filter((g) => isState(g.st)).map((g) => g.party)), { R: 25, D: 25 });
  for (const g of now) {
    const t = terms[g.term];
    assert.equal(t.st, g.st);
    assert.ok(t.start <= D0 && (t.end < 0 || t.end > D0), USPS[g.st]);
  }
  const el = governorsElect();
  assert.equal(el.length, 24);
  assert.equal(el.filter((e) => USPS[e.st] !== 'DC').length, 23);
  assert.equal(el.filter((e) => isState(e.st)).length, 20);
  for (const e of el) assert.ok(e.start > D0 && e.start < day(2027, 2, 1) && e.party >= 0 && e.person >= 0, USPS[e.st]);
  // a 20 tagállami megválasztott kormányzó: 6 republikánus (AL, FL, OK, SC, TN, WY) és 14 demokrata
  assert.deepEqual(tally(el.filter((e) => isState(e.st)).map((e) => e.party)), { R: 6, D: 14 });
  assert.deepEqual(el.filter((e) => isState(e.st) && e.party === P('R')).map((e) => USPS[e.st]), ['AL', 'FL', 'OK', 'SC', 'TN', 'WY']);
  assert.equal(el.filter((e) => e.dateStatus === 'w').length, 20);
  assert.equal(el.filter((e) => e.dateStatus === 'i').length, 3);
  assert.equal(el.filter((e) => e.dateStatus === 'r').length, 1);
  const after = now.filter((g) => isState(g.st)).map((g) => el.find((e) => e.st === g.st)?.party ?? g.party);
  assert.deepEqual(tally(after), { R: 20, D: 30 });

  // kézzel ellenőrzött sorok (governor_terms_reconciled.csv, governors_2026-12-30.csv, a kutatási jegyzet táblája)
  const al = el.find((e) => e.st === st('AL'))!;
  assert.equal(name(al.person), 'Tommy Tuberville');
  assert.equal(al.party, P('R'));
  assert.equal(al.start, day(2027, 1, 18));
  assert.equal(al.dateStatus, 'w');
  assert.equal(terms[al.term].start, day(2027, 1, 18));
  assert.equal(statePerson(al.person).born, 1954);
  const mp = el.find((e) => e.st === st('MP'))!;
  assert.equal(name(mp.person), 'Ralph Torres');
  assert.equal(mp.start, day(2027, 1, 11));
  assert.equal(mp.dateStatus, 'r');
  assert.ok(terms.some((t) => t.person === mp.person && t.st === st('MP') && t.start === day(2015, 12, 29)), 'a megválasztott kormányzó a korábbi kormányzó');
  const dc = el.find((e) => e.st === st('DC'))!;
  assert.equal(name(dc.person), 'Janeese Lewis George');
  assert.equal(dc.start, day(2027, 1, 2));
  assert.equal(dc.dateStatus, 'i');
  const ak = now[st('AK')];
  assert.equal(name(ak.person), 'Jonathan Kreiss-Tomkins');
  assert.equal(ak.party, P('D'));
  assert.equal(ak.since, day(2026, 12, 7));
  assert.equal(ak.termStart, day(2026, 12, 7));
  const ny = now[st('NY')];
  assert.equal(name(ny.person), 'Kathy Hochul');
  assert.equal(ny.since, day(2021, 8, 24));
  assert.equal(ny.termStart, day(2023, 1, 1));
  assert.equal(statePerson(ny.person).sex, 1);
  assert.equal(now[st('DC')].termStart, -1);
  assert.equal(name(now[st('DC')].person), 'Muriel Bowser');
  // Massachusetts: a megbízott, majd megválasztott kormányzó két átfedő sora egy szolgálat
  const cel = terms.filter((t) => t.st === st('MA') && name(t.person) === 'Paul Cellucci');
  assert.equal(cel.length, 1);
  assert.equal(cel[0].start, day(1997, 7, 29));
  assert.equal(cel[0].end, day(2001, 4, 10));
  // pártváltás hivatali időn belül: Jim Justice 2017-08-01-től republikánus
  const jj = terms.findIndex((t) => t.st === st('WV') && name(t.person) === 'Jim Justice');
  assert.equal(governorPartyOn(jj, day(2017, 7, 31)), P('D'));
  assert.equal(governorPartyOn(jj, day(2017, 8, 1)), P('R'));
  // újraválasztottak: 14 jövőbeli ciklus-kezdet (Hawaii kormányzója 2026-12-07-én már letette az esküt)
  const re = governorsReelected();
  assert.equal(re.length, 14);
  assert.ok(!re.some((r) => r.st === st('HI')));
  assert.equal(now[st('HI')].termStart, day(2026, 12, 7));
  assert.equal(re.find((r) => r.st === st('NY'))!.start, day(2027, 1, 1));
  for (const r of re) assert.ok(r.start > D0 && !el.some((e) => e.st === r.st));
  // minden tagállamra vagy megválasztott kormányzó, vagy újraválasztott, vagy 2026-ban nem volt választás
  assert.equal(new Set([...el.map((e) => e.st), ...re.map((r) => r.st)]).size, 38);
});

test('people-state: más tagállami tisztségviselők', () => {
  const off = stateOfficers();
  const by = (k: string) => off.filter((o) => o.kind === k);
  assert.equal(by('L').length, 49);
  assert.equal(by('A').length, 56);
  assert.equal(by('S').length, 56);
  assert.equal(by('T').length, 13);
  assert.equal(by('U').length, 20);
  for (const o of off) {
    assert.ok(o.person >= 0 && o.start > 0 && o.start <= D0 && SELECTION_HU[o.selection] !== undefined && o.title.length > 3, `${o.kind} ${USPS[o.st]}`);
    assert.ok(STATE_OFFICE_HU[o.kind]);
    if (o.kind === 'T' || o.kind === 'U') { assert.equal(o.source, 'w'); assert.equal(o.party, -1); } else { assert.equal(o.source, 'p'); assert.ok(o.party >= 0); }
  }
  // kézzel ellenőrzött sorok a Wikipedia-táblákból (wp_current_officers.csv)
  const lg = (u: string) => by('L').find((o) => o.st === st(u));
  const al = lg('AL')!;
  assert.equal(name(al.person), 'Will Ainsworth');
  assert.equal(al.party, P('R'));
  assert.equal(al.start, day(2019, 1, 14));
  assert.equal(al.selection, 'e');
  assert.equal(al.termEndYear, 2027);
  assert.equal(lg('TN')!.selection, 's');
  assert.equal(name(lg('TN')!.person), 'Randy McNally');
  for (const u of ['AZ', 'ME', 'NH', 'OR', 'WY', 'DC', 'PR']) assert.equal(lg(u), undefined, u);   // nincs kormányzóhelyettes
  const ag = (u: string) => by('A').find((o) => o.st === st(u))!;
  assert.equal(ag('ME').selection, 'l');
  assert.equal(ag('TN').selection, 'c');
  assert.equal(ag('NJ').selection, 'a');
  assert.equal(ag('AK').acting, true);
  assert.equal(name(ag('SC').person), 'Alan Wilson');
  assert.equal(ag('SC').start, day(2011, 1, 12));
  assert.equal(ag('SC').termEndNote, 'r');
  // Utah: az államtitkári feladatot a kormányzóhelyettes látja el – ugyanaz a személysor
  const sosUt = by('S').find((o) => o.st === st('UT'))!;
  assert.equal(sosUt.title, 'Lieutenant Governor');
  assert.equal(sosUt.person, lg('UT')!.person);
  assert.equal(name(sosUt.person), 'Deidre Henderson');
  // megválasztott utódok
  const inc = incomingOfficers();
  assert.equal(inc.length, 25);
  assert.equal(inc.filter((i) => i.kind === 'L').length, 22);
  for (const i of inc) assert.ok(i.start > D0 && i.start < day(2027, 2, 1) && i.person >= 0);
  const az = inc.find((i) => i.kind === 'L' && i.st === st('AZ'))!;
  assert.equal(name(az.person), 'John Giles');
  assert.equal(az.start, day(2027, 1, 4));
  assert.equal(az.dateStatus, 'w');
  const mi = inc.find((i) => i.kind === 'L' && i.st === st('MI'))!;
  assert.equal(name(mi.person), 'Winnie Brinks');
  assert.equal(mi.dateStatus, 'r');
  assert.equal(mi.start, governorsElect().find((e) => e.st === st('MI'))!.start);
  assert.equal(mi.party, P('D'));   // a pártja a szenátusi helyéből dokumentált
});

test('people-state: 99 kamara, 7386 szavazati jogú hely (1973 felsőházi Nebraskával, 5413 alsóházi)', () => {
  const ch = stateChambers();
  assert.equal(ch.length, 108);
  const states = ch.filter((c) => isState(c.st));
  assert.equal(states.length, 99);
  assert.equal(sum(states.filter((c) => c.kind === 'U').map((c) => c.seats)), 1973);
  assert.equal(sum(states.filter((c) => c.kind === 'L').map((c) => c.seats)), 5413);
  assert.equal(sum(states.map((c) => c.seats)), 7386);
  const ne = ch[stateChamberRow(st('NE'), 'U')];
  assert.equal(ne.seats, 49);
  assert.equal(ne.unicameral, true);
  assert.equal(stateChamberRow(st('NE'), 'L'), -1);
  assert.equal(ne.seated[P('NP')], 49);
  // a névsor pártonkénti összegei a 99 kamarában (chamber_composition.csv összegei, kézzel összeadva)
  const tot = new Array<number>(stateParties().length).fill(0); let vac = 0;
  for (const c of states) { c.seated.forEach((n, i) => { tot[i] += n; }); vac += c.vacant; }
  assert.equal(tot[P('D')], 3499);
  assert.equal(tot[P('R')], 3774);
  assert.equal(sum(tot) - tot[P('D')] - tot[P('R')], 74);
  assert.equal(vac, 39);
  assert.equal(sum(tot) + vac, 7386);
  // egyes kamarák a táblából
  const c = (u: string, k: 'U' | 'L') => ch[stateChamberRow(st(u), k)];
  assert.deepEqual([c('PA', 'L').seated[P('D')], c('PA', 'L').seated[P('R')]], [114, 89]);
  assert.deepEqual([c('AK', 'L').seated[P('D')], c('AK', 'L').seated[P('R')], c('AK', 'L').seated[P('I')], c('AK', 'L').seated[P('NP')]], [14, 21, 4, 1]);
  assert.equal(c('HI', 'L').seated[P('G')], 1);
  assert.equal(c('UT', 'U').seated[P('FWD')], 1);
  assert.deepEqual([c('TX', 'L').seated[P('D')], c('TX', 'L').seated[P('R')], c('TX', 'L').vacant], [62, 84, 4]);
  assert.deepEqual([c('PR', 'L').seated[P('PNP')], c('PR', 'L').seated[P('PPD')], c('PR', 'L').seated[P('PIP')], c('PR', 'L').seated[P('PD')]], [36, 13, 3, 1]);
  assert.equal(c('DC', 'U').seats, 13);
  assert.equal(c('ME', 'L').nonVoting, 4);
  // évjárat: 47 kamara névsora a leköszönő tagoké
  const vin: Record<string, number> = {};
  for (const x of states) { vin[x.vintage] = (vin[x.vintage] ?? 0) + 1; assert.ok(VINTAGE_HU[x.vintage]); }
  assert.deepEqual(vin, { p: 22, q: 10, o: 55, s: 10, u: 2 });
  assert.equal(c('WI', 'L').vintage, 'o');
  assert.equal(c('PA', 'L').vintage, 'p');
  // a jelzést a választás tényével együtt kell olvasni: 54 kamara névsora a leköszönő tagoké, 3-é nem dönthető el (Iowa, Wyoming szenátusa, Nebraska)
  assert.equal(states.filter((x) => x.vintage === 'o' && x.electionIn2026 !== 'n').length, 54);
  assert.equal(states.filter((x) => x.electionIn2026 !== 'n' && 'sux'.includes(x.vintage)).length, 3);
  assert.equal(states.filter((x) => x.electionIn2026 !== 'n' && 'pq'.includes(x.vintage)).length, 31);
  // kézzel a legislatures.csv választás előtti és utáni számaihoz mérve: Missouri 50–105 (előtte 52–111, utána 68–95), Texas 62–84 (62–88 / 82–67), Vermont 90–56 (87–56 / 102–38)
  for (const [u, k] of [['MO', 'L'], ['TX', 'L'], ['TX', 'U'], ['VT', 'L'], ['VT', 'U'], ['AK', 'L'], ['AK', 'U']] as const) assert.equal(c(u, k).vintage, 'o', u + k);
  for (const u of ['FL', 'NV', 'TN', 'OK']) assert.equal(c(u, 'U').vintage, 'q', u);
  assert.equal(c('IA', 'U').vintage, 'u');
  assert.equal(states.filter((x) => x.electionIn2026 === 'n').length, 11);
  assert.equal(chamberVintageHu(c('WI', 'L')), 'a leköszönő tagok (a 2026-ban megválasztottak neve nincs dokumentálva)');
  assert.equal(chamberVintageHu(c('PA', 'L')), 'a 2026-ban megválasztott tagok');
  assert.equal(chamberVintageHu(c('MS', 'U')), 'a hivatalban lévő tagok (2026-ban nem volt rendes választás)');   // a jelzés itt „o”, de nem volt választás
  assert.equal(chamberVintageHu(c('WY', 'U')), 'nem dönthető el (a pártmegoszlás nem változott)');
  assert.equal(chamberVintageHu(c('GU', 'U')), 'nincs dokumentált névsor');
  // névsor nélküli területi testületek
  for (const u of ['AS', 'GU', 'MP', 'VI']) for (const x of ch.filter((y) => y.st === st(u))) { assert.equal(x.hasRoster, false); assert.equal(x.vintage, '-'); assert.equal(chamberSeats(x.row).length, 0); }
  assert.equal(c('GU', 'U').seats, 15);
});

test('people-state: a 2027-re megválasztott összetétel (harmadlagos forrás) kiadja a 7386 helyet', () => {
  const ch = stateChambers(), states = ch.filter((c) => isState(c.st));
  const tot: Record<string, number> = {}; let vac = 0;
  for (const c of ch) {
    assert.equal(sum(c.elected.map((e) => e[1])) + c.electedVacant, c.seats, `${USPS[c.st]} ${c.kind}`);
    if (!isState(c.st)) continue;
    for (const [p, n] of c.elected) tot[stateParties()[p]] = (tot[stateParties()[p]] ?? 0) + n;
    vac += c.electedVacant;
  }
  assert.deepEqual(tot, { D: 3860, R: 3486, I: 27, G: 1, PRG: 8 });
  assert.equal(vac, 4);
  assert.equal(states.filter((c) => c.electionIn2026 === 'n').length, 11);
  const c = (u: string, k: 'U' | 'L') => ch[stateChamberRow(st(u), k)];
  const el = (u: string, k: 'U' | 'L', code: string) => c(u, k).elected.find((e) => e[0] === P(code))?.[1] ?? 0;
  // kézzel ellenőrzött sorok a kutatási jegyzet táblájából
  assert.deepEqual([el('WI', 'U', 'D'), el('WI', 'U', 'R')], [18, 15]);
  assert.deepEqual([el('WI', 'L', 'D'), el('WI', 'L', 'R')], [53, 46]);
  assert.deepEqual([el('NH', 'L', 'D'), el('NH', 'L', 'R'), el('NH', 'L', 'I')], [293, 106, 1]);
  assert.deepEqual([el('VT', 'U', 'D'), el('VT', 'U', 'R'), el('VT', 'U', 'I'), el('VT', 'U', 'PRG')], [20, 8, 1, 1]);
  assert.deepEqual([el('TX', 'L', 'D'), el('TX', 'L', 'R'), c('TX', 'L').electedVacant], [82, 67, 1]);
  assert.deepEqual(c('TX', 'L').electedAlt, [83, 67]);
  assert.equal(c('TX', 'L').electedStatus, 'c');
  assert.deepEqual(c('GA', 'L').electedAlt, [91, 89]);
  assert.deepEqual([el('AK', 'L', 'D'), el('AK', 'L', 'R'), el('AK', 'L', 'I')], [17, 16, 7]);
  assert.deepEqual(c('AK', 'L').coalition, [25, 15]);
  assert.equal(c('NE', 'U').electedStatus, 'a');
  assert.equal(c('NE', 'U').electionIn2026, 'h');
  assert.deepEqual([el('GU', 'U', 'R'), el('GU', 'U', 'D')], [8, 7]);
  assert.equal(c('PA', 'L').electedAlt, null);
});

test('people-state: minden hely körzethez rendelve vagy felsorolva; a körzet-megfeleltetés kézi próbái', () => {
  const ch = stateChambers(), mu = districtMagnitudes('U'), ml = districtMagnitudes('L'), xd = extraDistricts();
  assert.equal(mu.length, 1958);
  assert.equal(ml.length, 4873);
  for (const m of mu) assert.ok(m >= 1 && m <= 3);
  for (const m of ml) assert.ok(m >= 1 && m <= 11);
  assert.equal(sum(mu), 1973 + 8 + 16);            // 50 tagállam + a főváros 8 kerülete + Puerto Rico 8 kétfős körzete
  assert.equal(sum(ml), 5413 - 58 + 40);           // New Hampshire 58 lebegő helye nélkül, Puerto Rico 40 körzetével
  let rows = 0, coveredU = 0, coveredL = 0;
  for (const c of ch) {
    const seats = chamberSeats(c.row);
    rows += seats.length;
    if (!c.hasRoster) continue;
    assert.equal(seats.filter((s) => s.voting).length, c.seats, `${USPS[c.st]} ${c.kind}`);
    assert.equal(seats.filter((s) => !s.voting).length, c.nonVoting);
    for (const s of seats) {
      assert.ok((s.district >= 0) !== (s.extra >= 0), 'egy hely vagy körzethez tartozik, vagy felsorolt körzethez');
      assert.ok(s.person >= 0 ? s.party >= 0 : s.party === -1);
      assert.equal(s.since, -1);
      if (s.district >= 0) assert.ok(s.district >= c.dist0 && s.district < c.dist0 + c.nDist);
      else assert.equal(xd[s.extra].chamber, c.row);
    }
    if (c.kind === 'U') coveredU += c.nDist; else coveredL += c.nDist;
  }
  assert.equal(coveredU, 1958);
  assert.equal(coveredL, 4873);
  assert.equal(rows, 7386 + 13 + 28 + 53 + 4);
  // a körzetsorrenden kívüli körzetek: 39 lebegő körzet (58 hely), a főváros elnöke és 4 listás helye, Puerto Rico 12 + 13 listás helye, Maine 4 törzsi helye
  assert.equal(xd.length, 47);
  const kinds: Record<string, [number, number]> = {};
  for (const x of xd) { const k = kinds[x.kind] ?? (kinds[x.kind] = [0, 0]); k[0]++; k[1] += x.seats; }
  assert.deepEqual(kinds, { c: [1, 1], a: [3, 29], t: [4, 4], f: [39, 58] });
  const nh = stateChamberRow(st('NH'), 'L');
  assert.equal(ch[nh].nDist, 164);
  assert.equal(ch[nh].seats, 400);
  const b8 = xd.find((x) => x.label === 'Belknap 8')!;
  assert.equal(b8.chamber, nh);
  assert.equal(b8.seats, 2);
  assert.deepEqual(chamberSeats(nh).filter((s) => s.extra === xd.indexOf(b8)).map((s) => name(s.person)).sort(), ['Cameron Thompson', 'Lisa Freeman']);
  for (const x of xd) assert.equal(x.county >= 0, x.kind === 'f');
  assert.equal(new Set(xd.filter((x) => x.kind === 'f').map((x) => x.county)).size, 10);   // New Hampshire tíz megyéje

  // kézzel ellenőrzött helyek (legislators_current.csv): a sorszámozott körzetek a kamarán belül a szám szerint következnek
  const one = (u: string, k: 'U' | 'L', off: number) => { const s = seatsOf(u, k, off); assert.equal(s.length, 1, `${u} ${k} ${off}`); return s[0]; };
  const ks = one('KS', 'U', 7);                       // Kansas szenátusa, 8. körzet
  assert.equal(name(ks.person), 'Cindy Holscher');
  assert.equal(ks.party, P('D'));
  assert.deepEqual(statePerson(ks.person), { name: 'Cindy Holscher', born: 1969, sex: 1, qid: 60609936, link: 2 });
  assert.equal(governorsElect().find((e) => e.st === st('KS'))!.person, ks.person);   // ő Kansas megválasztott kormányzója
  assert.equal(name(one('TX', 'L', 48).person), 'Gina Hinojosa');                      // Texas, 49. képviselőházi körzet
  assert.equal(name(one('WY', 'U', 22).person), 'Eric Barlow');                         // Wyoming, 23. szenátusi körzet
  assert.equal(name(one('NJ', 'U', 32).person), 'Brian Stack');                         // New Jersey, 33. szenátusi körzet
  const neb = one('NE', 'U', 0);
  assert.equal(name(neb.person), 'Bob Hallstrom');
  assert.equal(neb.party, P('NP'));
  assert.equal(name(one('AK', 'U', 0).person), 'Bert Stedman');                         // Alaszka, A körzet
  assert.equal(name(one('MA', 'U', 0).person), 'Paul Mark');                            // Berkshire, Hampden, Franklin and Hampshire (D01)
  assert.equal(name(one('DC', 'U', 3).person), 'Janeese Lewis George');                 // 4. kerület
  // többfős körzetek: Idaho A és B helye, Arizona és Nyugat-Virginia kétfős, Maryland háromfős körzete
  assert.deepEqual(seatsOf('ID', 'L', 0).map((s) => name(s.person)), ['Jane Sauter', 'Cornel Rasor']);
  assert.deepEqual(seatsOf('ID', 'L', 0).map((s) => s.seatNo), [1, 2]);
  assert.deepEqual(seatsOf('AZ', 'L', 0).map((s) => name(s.person)), ['Selina Bliss', 'Quang Nguyen']);
  assert.deepEqual(seatsOf('WV', 'U', 0).map((s) => name(s.person)), ['Laura Chapman', 'Ryan Weld']);
  assert.deepEqual(seatsOf('MD', 'L', 0).map((s) => name(s.person)), ['Kris Fair', 'Ken Kerr', 'Karen Simpson']);   // a 3. körzet (a „003” kód a sorrend elején áll)
  const md = stateChamberRow(st('MD'), 'L');
  assert.equal(ch[md].nDist, 71);
  assert.equal(ch[md].seats, 141);
  const hin = chamberSeats(md).find((s) => name(s.person) === 'Jim Hinebaugh')!;      // 1A alkörzet: egy hely
  assert.equal(ml[hin.district], 1);
  assert.equal(hin.party, P('R'));
  for (const u of ['AZ', 'NJ', 'WA', 'ID']) { const c = ch[stateChamberRow(st(u), 'L')]; assert.equal(c.seats, 2 * c.nDist, u); }
  assert.equal(ch[stateChamberRow(st('WV'), 'U')].nDist, 17);
  assert.equal(ch[stateChamberRow(st('VT'), 'U')].nDist, 16);
  assert.equal(ch[stateChamberRow(st('VT'), 'U')].seats, 30);
  // Maine: 151 hely és 4 szavazati jog nélküli törzsi képviselő
  const me = chamberSeats(stateChamberRow(st('ME'), 'L'));
  assert.deepEqual(me.filter((s) => !s.voting).map((s) => xd[s.extra].label).sort(), ['Houlton Band of Maliseet Indians', "Mi'kmaq Nation", 'Passamaquoddy Tribe', 'Penobscot Nation']);
  // a képviselők mind különböző személyek
  const seen = new Set<number>();
  for (const c of ch) for (const s of chamberSeats(c.row)) if (s.person >= 0) { assert.ok(!seen.has(s.person), name(s.person)); seen.add(s.person); }
  assert.equal(seen.size, 7445);
});

test('people-state: kamarai vezetők – csak ahol a Wikidata állítása a névsorral egyeztethető', () => {
  const lead = chamberLeaders(), ch = stateChambers();
  assert.equal(lead.length, 47);
  assert.deepEqual([lead.filter((l) => l.role === 'S').length, lead.filter((l) => l.role === 'P').length, lead.filter((l) => l.role === 'T').length], [33, 6, 8]);
  for (const l of lead) {
    const c = ch[l.chamber];
    assert.ok(chamberSeats(l.chamber).some((s) => s.person === l.person), 'a vezető a kamara tagja');
    assert.equal(l.role === 'S', c.kind === 'L');
    assert.ok(statePerson(l.person).link >= 2);
  }
  const find = (u: string, k: 'U' | 'L', role: string) => lead.filter((l) => l.chamber === stateChamberRow(st(u), k) && l.role === role);
  const fl = find('FL', 'L', 'S');
  assert.equal(fl.length, 1);
  assert.equal(name(fl[0].person), 'Sam Garrison');
  assert.equal(fl[0].start, day(2026, 11, 17));
  assert.equal(fl[0].predatesElection, 0);
  const wi = find('WI', 'L', 'S');                       // a leköszönő és a megválasztott házelnök
  assert.deepEqual(wi.map((l) => name(l.person)), ['Robin Vos', 'Greta Neubauer']);
  assert.equal(wi[1].start, day(2027, 1, 4));
  assert.equal(lead.filter((l) => l.start > D0).length, 3);
  assert.equal(find('AL', 'L', 'S')[0].predatesElection, 1);
  assert.equal(find('TX', 'L', 'S')[0].predatesElection, 0);        // a névsor a leköszönő tagoké
  assert.equal(find('LA', 'L', 'S')[0].predatesElection, 0);        // Louisianában 2026-ban nem volt törvényhozási választás
  assert.deepEqual([lead.filter((l) => l.predatesElection === 1).length, lead.filter((l) => l.predatesElection === -1).length], [11, 0]);
  assert.equal(find('NH', 'L', 'S').length, 0);           // a Wikidata házelnöke nem tagja a névsornak: nincs dokumentált adat
  assert.equal(find('OH', 'L', 'S').length, 0);
});

test('people-state: 52 legfelső fokú bíróság', () => {
  const ct = stateCourts();
  assert.equal(ct.length, 52);
  assert.equal(sum(ct.map((c) => c.seats)), 346);
  assert.equal(ct.filter((c) => c.balance).length, 45);
  for (const c of ct) {
    assert.ok(isState(c.st) && COURT_SELECTION_HU[c.selection] && c.seats >= 5 && c.seats <= 9, c.name);
    if (c.balance) assert.equal(c.balance.d + c.balance.r + c.balance.ind + c.balance.vacant, c.seats, c.name);
    assert.ok(c.termYears === -1 || (c.termYears >= 6 && c.termYears <= 14), c.name);
  }
  // Oklahoma és Texas: külön polgári és büntető legfelső bíróság (a Wikipedia-tábla nyers sorából, kézzel ellenőrizve)
  const ok = ct.filter((c) => c.st === st('OK')), tx = ct.filter((c) => c.st === st('TX'));
  assert.deepEqual(ok.map((c) => [c.name, c.seats, c.balance?.r, c.balance?.d, name(c.chief), c.chiefSince]),
    [['Supreme Court of Oklahoma', 9, 6, 3, 'Dustin Rowe', 2025], ['Oklahoma Court of Criminal Appeals', 5, 4, 1, 'Gary Lumpkin', 2025]]);
  assert.deepEqual(tx.map((c) => [c.name, c.seats, c.balance?.r, c.balance?.d, name(c.chief), c.chiefSince]),
    [['Supreme Court of Texas', 9, 8, 1, 'Jimmy Blacklock', 2025], ['Texas Court of Criminal Appeals', 9, 9, 0, 'David Schenck', 2025]]);
  for (const u of USPS.filter((x) => !NOT_STATE.has(x) && x !== 'OK' && x !== 'TX')) assert.equal(ct.filter((c) => c.st === st(u)).length, 1, u);
  const one = (u: string) => ct.find((c) => c.st === st(u))!;
  assert.equal(one('CO').chief, -1);                      // a forrástáblában a név helyén kibontatlan sablon áll
  assert.equal(one('CO').chiefSince, 2024);
  assert.deepEqual([name(one('NJ').chief), one('NJ').chiefSince, one('NJ').termYears, one('NJ').thenUntilRetirement, one('NJ').retirementAge], ['Stuart Rabner', 2007, 7, true, 70]);
  assert.equal(one('MA').termYears, -1);
  assert.equal(one('NH').chiefActing, true);
  assert.deepEqual(one('HI').balance, { d: 4, r: 0, ind: 0, vacant: 1 });
  assert.equal(one('WI').balance, null);
  assert.equal(one('MI').selection, 'S');
  assert.equal(one('VA').selection, 'L');
});

test('people-state: 982 város és település; az 50 legnagyobb város polgármesterei 41 D / 7 R / 2 független', () => {
  const city = cityHeads(), top = top50Mayors();
  assert.equal(city.length, 982);
  assert.equal(city.filter((c) => c.unitKind === 'p').length, 824);
  assert.equal(city.filter((c) => c.unitKind === 'm').length, 158);
  assert.equal(new Set(city.map((c) => c.geoid)).size, 982);
  assert.equal(city.filter((c) => c.person >= 0).length, 874);
  assert.deepEqual(cityTitles().length, CITY_TITLE_HU.length);
  for (const c of city) {
    assert.ok(c.st >= 0 && c.geoid.length === 7 && FORM_HU[c.form] !== undefined && 'hmln'.includes(c.confidence), c.geoid);
    assert.equal(c.person < 0, c.confidence === 'n', c.geoid);
    if (c.person < 0) { assert.equal(c.party, -1); assert.equal(c.start, -1); assert.equal(c.title, -1); }
    assert.equal(c.start < 0, c.startPrecision === 3);
    assert.ok(c.start <= D0);
  }
  assert.equal(top.length, 50);
  // forrásütközések: a felderítő lépés megjegyzéseiből; kézzel ellenőrzött sorok
  const cf = (id: string): string => { const c = city.find((x) => x.geoid === id)!; return c.confidence + c.conflict; };
  assert.equal(city.filter((c) => c.conflict === 'u' && c.confidence === 'm').length, 153); assert.equal(city.filter((c) => c.conflict !== '-').length, 257);
  // felülvizsgált sorok (README-fixes.md, 2. rész): név, kezdet és pontossága, megbízhatóság, ütközés
  const row = (id: string): unknown[] => { const c = city.find((x) => x.geoid === id)!; return [name(c.person), c.start, c.startPrecision, c.confidence + c.conflict]; };
  assert.deepEqual(['0600884', '4738320', '4853388', '4861796', '0681554'].map(row), [['Jeffrey Koji Maloney', -1, 3, 'h-'], ['Todd Fowler', day(2026, 12, 1), 1, 'mr'], ['Cal Hendrick', day(2024, 1, 1), 2, 'mr'], ['Amir Omar', day(2025, 5, 13), 0, 'h-'], ['Sarah Chapman', day(2026, 12, 1), 1, 'mr']]);
  // a személytár korábbi sorai a helyükön maradtak, az új vezetők a végén állnak
  assert.deepEqual([statePersonCount(), statePersonNames()[8351], statePersonNames()[8437], ...statePersonNames().slice(9048)], [9050, 'Javier Joven', 'Ron Rowlett', 'Cal Hendrick', 'Sarah Chapman']);
  for (const id of ['3403580', '0681666', '3456460', '5370000', '1270600', '3702140']) assert.equal(cf(id), 'mu', id);   // Bayonne, Vallejo, Parsippany, Tacoma, Tallahassee, Asheville
  for (const id of ['1342425', '0621712', '2829700']) assert.equal(cf(id), id === '2829700' ? 'mu' : 'mr', id);          // Johns Creek és El Cajon: írásváltozat; Gulfport: más személy
  assert.equal(new Set(top.map((t) => t.city)).size, 50);
  assert.deepEqual(tally(top.map((t) => city[t.city].party)), { D: 41, R: 7, I: 2 });
  for (const t of top) { const c = city[t.city]; assert.ok(c.nonpartisan >= 0 && c.nextElection >= 2027 && c.partySource === 'w' && c.unitKind === 'p' && t.elections.length >= 1, c.geoid); }
  assert.equal(top.filter((t) => city[t.city].nonpartisan === 1).length, 42);
  assert.equal(city.filter((c) => c.nonpartisan >= 0).length, 50);
  // kézzel ellenőrzött sorok (wp_mayors_top50.csv, cities_50k_mayors.csv, a kutatási jegyzet táblája)
  const ny = city[top[0].city];
  assert.equal(ny.geoid, '3651000');
  assert.deepEqual([name(ny.person), ny.party, ny.start, ny.nonpartisan, ny.nextElection, ny.form, ny.confidence], ['Zohran Mamdani', P('D'), day(2026, 1, 1), 0, 2029, 'm', 'h']);
  assert.equal(statePerson(ny.person).born, 1991);
  const hon = city[top[14].city];
  assert.deepEqual([hon.geoid, name(hon.person), hon.party, hon.nextElection, hon.nextNote], ['1571550', 'Rick Blangiardi', P('I'), 2028, 'l']);
  const dallas = city[top[8].city];
  assert.deepEqual([name(dallas.person), dallas.party, dallas.form], ['Eric Johnson', P('R'), 'c']);
  assert.deepEqual(top[4].elections, [{ year: 2019, special: true, elevated: false }, { year: 2020, special: false, elevated: false }, { year: 2024, special: false, elevated: false }]);
  const dc = city[top[23].city];
  assert.deepEqual([dc.geoid, name(dc.person), dc.nextElection, top[23].nextElectionUpdated], ['1150000', 'Muriel Bowser', 2030, true]);
  assert.deepEqual([name(dc.incoming!.person), dc.incoming!.start, dc.incoming!.party, dc.incoming!.source], ['Janeese Lewis George', day(2027, 1, 2), P('D'), 'r']);
  assert.equal(dc.incoming!.person, governorsElect().find((e) => e.st === st('DC'))!.person);
  assert.equal(top.filter((t) => t.nextElectionUpdated).length, 4);
  const prov = city.find((c) => c.geoid === '4459000')!;
  assert.deepEqual([name(prov.person), name(prov.incoming!.person), prov.incoming!.start], ['Brett Smiley', 'David Morales', day(2027, 1, 4)]);
  assert.equal(city.filter((c) => c.incoming).length, 3);
  // Vista (Kalifornia): az egyetlen forrás tévesen kapcsolt Wikidata-elem volt, ezért nincs dokumentált vezető
  const vista = city.find((c) => c.geoid === '0682996')!;
  assert.deepEqual([vista.person, vista.confidence, vista.form], [-1, 'n', 'c']);
  // Union City (New Jersey) polgármestere egyben a 33. körzet szenátora: egy személysor
  const uc = city.find((c) => c.geoid === '3474630')!;
  assert.equal(uc.person, seatsOf('NJ', 'U', 32)[0].person);
  assert.equal(uc.start, day(2000, 10, 24));
});

test('people-state: megyei vezetők – 123 választott megyei vezetői tisztség', () => {
  const cx = countyHeads();
  assert.equal(cx.filter((c) => c.executiveOffice).length, 123);
  assert.equal(cx.filter((c) => c.executiveOffice && c.person >= 0).length, 60);
  assert.equal(cx.filter((c) => !c.executiveOffice).length, 30);
  assert.equal(new Set(cx.map((c) => c.county)).size, cx.length);
  for (let i = 1; i < cx.length; i++) assert.ok(cx[i].county > cx[i - 1].county);
  for (const c of cx) {
    assert.ok(c.county >= 0 && c.county < 3235 && 'hmln'.includes(c.confidence));
    assert.equal(c.executiveOffice, c.officeTitle !== '');
    if (!c.executiveOffice) assert.ok(c.person >= 0 && c.headTitle !== '');
    if (c.person < 0) { assert.equal(c.party, -1); assert.equal(c.start, -1); assert.equal(c.confidence, 'n'); }
  }
  // kézzel ellenőrzött sorok (counties_heads.csv, county_executives.csv)
  const who = (n: string) => cx.find((c) => c.person >= 0 && name(c.person) === n)!;
  const md = who('Daniella Levine Cava');
  assert.deepEqual([md.executiveOffice, md.officeTitle, md.party, md.start, md.confidence], [true, 'Mayor', P('D'), day(2020, 11, 17), 'h']);
  const hc = who('Lina Hidalgo');
  assert.deepEqual([hc.executiveOffice, hc.headTitle, hc.party, hc.start], [false, 'County judge', -1, -1]);
  const kj = who('Ken Jenkins');
  assert.deepEqual([kj.officeTitle, kj.party, kj.start], ['County Executive', P('D'), day(2025, 1, 6)]);
  // Honolulu polgármestere egyben a megye vezetője: ugyanaz a személysor, mint a várostáblában
  assert.equal(who('Rick Blangiardi').person, cityHeads()[top50Mayors()[14].city].person);
});

test('people-state: a körzet- és megyeindexek egyeznek a units csomag sorrendjével (ha az olvasója elérhető)', async (t) => {
  // a másik csomag olvasóját futásidőben, változó útvonallal tölti be: ha hiányzik vagy megváltozott, a próba kimarad
  const path = '../src/usa/pack-units.ts';
  let u: { unitRow?: (lv: string, geoid: string) => number; stateIndex?: (code: string) => number; unitCount?: (lv: string) => number; unitRange?: (lv: string, st: number) => [number, number] };
  try { u = await import(path); } catch { t.skip('a units csomag olvasója nem tölthető be'); return; }
  if (typeof u.unitRow !== 'function' || typeof u.stateIndex !== 'function' || typeof u.unitCount !== 'function') { t.skip('a units csomag olvasója más felületű'); return; }
  const ch = stateChambers();
  for (const code of USPS) assert.equal(u.stateIndex(code), st(code), code);
  assert.equal(u.unitCount('sldu'), districtMagnitudes('U').length);
  assert.equal(u.unitCount('sldl'), districtMagnitudes('L').length);
  // minden névsoros kamara körzettartománya a units csomag tagállami tartománya
  if (typeof u.unitRange === 'function') for (const c of ch) if (c.hasRoster) assert.deepEqual(u.unitRange(c.kind === 'U' ? 'sldu' : 'sldl', c.st), [c.dist0, c.dist0 + c.nDist], `${USPS[c.st]} ${c.kind}`);
  assert.equal(u.unitRow('sldu', '20008'), ch[stateChamberRow(st('KS'), 'U')].dist0 + 7);
  assert.equal(u.unitRow('sldl', '48049'), ch[stateChamberRow(st('TX'), 'L')].dist0 + 48);
  assert.equal(u.unitRow('sldl', '24003'), ch[stateChamberRow(st('MD'), 'L')].dist0);
  assert.equal(u.unitRow('sldu', '25D01'), ch[stateChamberRow(st('MA'), 'U')].dist0);
  assert.equal(u.unitRow('sldu', '11004'), ch[stateChamberRow(st('DC'), 'U')].dist0 + 3);
  assert.equal(u.unitRow('sldl', '33001'), ch[stateChamberRow(st('NH'), 'L')].dist0);
  assert.equal(u.unitRow('cty', '33001'), extraDistricts().find((x) => x.label === 'Belknap 8')!.county);
  assert.equal(u.unitRow('cty', '12086'), countyHeads().find((c) => c.person >= 0 && name(c.person) === 'Daniella Levine Cava')!.county);
});

test('people-state: a városok azonosítói megtalálhatók a places csomagban (ha az olvasója elérhető)', async (t) => {
  // a másik csomag olvasóját futásidőben tölti be: ha hiányzik vagy megváltozott, a próba kimarad
  const path = '../src/usa/pack-places.ts';
  let u: { placeIndexByGeoid?: (geoid: string) => number };
  try { u = await import(path); } catch { t.skip('a places csomag olvasója nem tölthető be'); return; }
  const find = u.placeIndexByGeoid;
  if (typeof find !== 'function') { t.skip('a places csomag olvasója más felületű'); return; }
  assert.deepEqual(cityHeads().filter((c) => find(c.geoid) < 0).map((c) => c.geoid), []);
});

test('people-state: kormányzók pártja az adott napon (README-fixes.md): Puerto Rico, Amerikai Szamoa, Északi-Mariana-szigetek, Arizona, Nyugat-Virginia', () => {
  const T = governorTerms(), on = (u: string, d: number): string => { const i = T.findIndex((t) => t.st === st(u) && t.start <= d && (t.end < 0 || d < t.end)); assert.ok(i >= 0, u); return stateParties()[governorPartyOn(i, d)]; };
  // Puerto Rico: mindig a helyi párt
  assert.ok(T.filter((t) => t.st === st('PR')).every((t) => ['PNP', 'PPD'].includes(stateParties()[t.party])));
  assert.deepEqual([[2001, 'PPD'], [2009, 'PNP'], [2017, 'PNP'], [2021, 'PNP'], [2025, 'PNP']].map(([y]) => on('PR', day(+y, 1, 21))), ['PPD', 'PNP', 'PNP', 'PNP', 'PNP']); assert.equal(stateParties()[governorsNow()[st('PR')].party], 'PNP');
  assert.deepEqual([on('AS', day(2013, 1, 21)), on('AS', day(2017, 1, 21)), on('AS', day(2025, 1, 21))], ['I', 'D', 'R']);
  assert.deepEqual([on('MP', day(2009, 1, 21)), on('MP', day(2011, 1, 5)), on('MP', day(2024, 12, 22)), on('MP', day(2025, 1, 21)), on('MP', D0)], ['O', 'R', 'I', 'R', 'I']);
  assert.deepEqual([on('AZ', day(2009, 1, 20)), on('AZ', day(2009, 1, 21)), on('WV', day(2017, 1, 21))], ['D', 'R', 'D']);
  // a váltás napjának pontossága: napra (0), hónapra (1), évre (2)
  assert.deepEqual(governorPartySwitches().map((s) => `${USPS[T[s.term].st]} ${stateParties()[s.party]} ${s.precision}`), ['RI D 2', 'WV R 1', 'AS D 2', 'MP R 0', 'MP R 1', 'MP R 0']);
});

test('people-state: a futó kormányzói ciklus kezdete és a 2027. januári beiktatások napja', () => {
  const now = governorsNow(), g = (u: string) => now[st(u)];
  assert.deepEqual([g('KY').termStart, g('TN').termStart, g('MS').termStart], [day(2023, 12, 12), day(2023, 1, 21), day(2024, 1, 9)]);
  for (const x of now) if (x.termStart >= 0) assert.ok(D0 - x.termStart <= 4 * 365.25 + 1, `${USPS[x.st]}: a futó ciklus régebbi négy évnél`);
  const el = (u: string) => governorsElect().find((e) => e.st === st(u))!;
  assert.deepEqual([el('TN').start, el('IA').start, el('MP').start, el('MP').dateStatus], [day(2027, 1, 16), day(2027, 1, 12), day(2027, 1, 11), 'r']);
});

test('people-state: részben megújuló kamarák 2026-ban', () => {
  const ch = stateChambers(), states = ch.filter((c) => isState(c.st)), half = states.filter((c) => c.electionIn2026 === 'h');
  assert.equal(half.length, 28); assert.deepEqual(half.filter((c) => c.kind === 'L').map((c) => USPS[c.st]), ['ND']);
  for (const c of states) { if (c.electionIn2026 === 'n') assert.equal(c.seatsUp2026, 0); else if (c.electionIn2026 === 'y') assert.equal(c.seatsUp2026, c.seats); else assert.ok(c.seatsUp2026 > 0.45 * c.seats && c.seatsUp2026 < 0.67 * c.seats, `${USPS[c.st]} ${c.kind} ${c.seatsUp2026}`); }
  const up = (u: string, k: 'U' | 'L') => ch[stateChamberRow(st(u), k)].seatsUp2026;
  assert.deepEqual([up('AK', 'U'), up('AK', 'L'), up('IL', 'U'), up('NE', 'U'), up('MN', 'U'), up('KS', 'U'), up('GU', 'U')], [10, 40, 39, 24, 67, 0, -1]);
});

test('people-state: a tisztségviselő és a szabálykulcs megfeleltetése (számvevő vagy pénzügyi ellenőr)', () => {
  const U = stateOfficers().filter((o) => o.kind === 'U'); assert.deepEqual(U.filter((o) => officerRuleKey(o) === 'exec.comp').map((o) => USPS[o.st]), ['CA', 'CT', 'IL', 'MD', 'NY', 'SC', 'TX']);
  // a sor tisztségének szabálycellája létező tisztséget mond (Marylandben a számvevő `x`, a pénzügyi ellenőr `e`)
  for (const o of U) assert.ok(['e', 'l', 'a'].includes(String(stRuleValue(o.st, officerRuleKey(o) as 'exec.aud' | 'exec.comp'))), o.title);
  assert.equal(stRuleValue(st('MD'), 'exec.aud'), 'x'); assert.equal(stRuleValue(st('MD'), 'exec.comp'), 'e');
  assert.equal(stateOfficers().find((o) => o.kind === 'A' && o.st === st('MP'))!.selection, stRuleValue(st('MP'), 'exec.ag'));
});
