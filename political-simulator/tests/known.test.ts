/** A kézi és a hivatalos választási adatok (known.ts, data/world/parline.json, docs/adat/valasztasok-2025-2026.md): a nyilvántartással való egyezés, mandátumösszeg, kormányoldal, a választás napja, az elavult és a meg nem erősített sorok jelölése, vezetők. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import { archiveOf, recDay, startRow } from '../src/world/archive.ts';
import { GOVERNING, GOV_NOTE, KNOWN, NEWER, NOT_HELD } from '../src/world/known.ts';
import { PARLINE, PARLINE_META, parlineSum, parlineUrl } from '../src/world/parline.ts';
import { compositionDay, exactDay, newerVote } from '../src/world/official.ts';
import { ROW } from '../src/world/data.ts';
import { leadersAt } from '../src/people/db.ts';
import { moduleStatus } from '../src/institutions/status.ts';
import { iso, parseDay } from '../src/core/calendar.ts';

/** a hivatalos számok a nyers rekordokból, a data/world/parline.json fájltól függetlenül kivonatolva */
const OFF = JSON.parse(fs.readFileSync(new URL('./fixtures/parline-2027-01.json', import.meta.url), 'utf8')) as { codes: Record<string, string>; stake: Record<string, number>; seats: Record<string, number[]>; votes: Record<string, [string, string, string]> };
const START = '2027-01-01', w = newGame({ seed: 'ismert', mode: 'observer', country: 'DEU' }), row = (id: string) => archiveOf(w, id)[0];
const OLD30 = 'ARM BEN BHS BIH CAF CHL CIV CMR COG COL CPV CRI DZA EGY ETH FJI HTI KOS LAO LBN LCA MAR NIC NPL PER STP UGA UKR VNM ZMB'.split(' ');
const DOC = Object.keys(KNOWN).filter((id) => KNOWN[id].doc), OFFICIAL = DOC.filter((id) => KNOWN[id].parline), UNCONF = Object.keys(KNOWN).filter((id) => KNOWN[id].unconfirmed);
const GOV = 'ARM BEN BHS BIH CAF CHL CIV CMR COG CPV CRI DZA ETH FJI ISR KOS LAO LBN LCA MAR NIC NPL PER STP UGA VEN VNM ZMB'.split(' ');
const sorted = (l: number[]): number[] => [...l].sort((a, b) => b - a), sum = (l: number[]): number => l.reduce((a, b) => a + b, 0);

test('minden dokumentált sor mandátumai kiadják a ház létszámát, a kelet nem későbbi a kezdőnapnál, és van olvasott forrása', () => {
  for (const id of DOC) {
    const k = KNOWN[id], c = w.countries[id]; assert.match(k.date!, /^\d{4}-\d\d-\d\d$/, id); assert.ok(k.date! <= START, id); assert.match(k.url ?? '', /^https:\/\/(api\.data\.ipu\.org\/v1\/elections\/[A-Z]{2}-LC01-E\d{8}$|en\.wikipedia\.org\/wiki\/[^?]+\?oldid=\d+$|github\.com\/factbook\/)/, id);
    const n = sum(k.rows.map((r) => r[2])); assert.equal(c.inst.lower.seats, n, id); assert.equal(sum(c.parties.map((p) => p.seats)), n, id); assert.ok(c.parties.every((p) => p.documented), id); const e = c.inst.electoral; assert.equal(e.smcSeats + e.listSeats, n, id);
    assert.equal(new Set(k.rows.map((r) => r[1])).size, k.rows.length, `${id}: ismétlődő rövid név`); assert.equal(new Set(c.parties.map((p) => p.id)).size, c.parties.length, `${id}: ismétlődő azonosító`); assert.ok(k.rows.every((r) => Number.isInteger(r[2]) && r[2] > 0), id);
    const v = sum(k.rows.map((r) => r[3] ?? 0)); assert.ok(v <= 100.5, `${id}: szavazatarány ${v}`);
  }
});
test('a hivatalos nyilvántartásból vett sorok egyeznek a nyers rekordok számaival: nap, létszám, mandátumok', () => {
  assert.ok(OFFICIAL.length >= 54, `${OFFICIAL.length} hivatalos sor`); assert.equal(PARLINE_META.licence, 'CC BY-NC-SA 4.0'); assert.match(PARLINE_META.notice, /azonos feltételekkel/);
  // a teljes lista minden országra, amelynek a sora ebből készült (Chile pártjai a Wikipédiából valók, de a szövetségeik összege a hivatalos lista)
  for (const id of [...OFFICIAL, 'CHL']) { const P = PARLINE[id]; assert.equal(P.code, OFF.codes[id], id); assert.equal(P.atStake, OFF.stake[id], id); assert.deepEqual(P.seats.map((x) => x[2]), OFF.seats[id], id); if (id !== 'CHL') assert.equal(KNOWN[id].url, parlineUrl(id), id); }
  for (const id of OFFICIAL) {
    const rows = sorted(KNOWN[id].rows.map((r) => r[2])), off = OFF.seats[id], [from, to] = OFF.votes[id], d = KNOWN[id].date!; assert.ok(d >= from && d <= to, `${id}: ${d} / ${from}–${to}`);
    // a megválasztott, de párthoz nem sorolt képviselőkkel együtt is a ház létszáma áll ki: Románia 19 nemzetiségi, Dánia 4 grönlandi és feröeri, Brazília 8 még nem közölt hely
    const extra = { ROU: 19, DNK: 4, BRA: 8 }[id] ?? 0; assert.equal(sum(rows), sum(off) + extra, id); if (extra) assert.equal(sum(rows), OFF.stake[id], id);
    // pártonként: minden önálló sor a hivatalos lista egy tétele, vagy több tétel összege (a szövetségek és a gyűjtősor)
    const left = [...off]; let own = 0; for (const n of rows) { const i = left.indexOf(n); if (i >= 0) { left.splice(i, 1); own++; } } assert.ok(own >= Math.min(off.length, rows.length) - 3, `${id}: ${own} egyező sor`);
  }
  // pontos egyezés tételenként ott, ahol a sor nem von össze pártokat
  for (const id of 'DEU AUT POL SVK CZE USA CAN SVN SWE BGR LVA CYP ISR NZL ARM BEN BHS BIH CMR CPV CRI DZA ETH LAO LCA NPL PER VNM ATG BGD BRB CAF DMA GRD KAZ MLT'.split(' ')) { const r = sorted(KNOWN[id].rows.map((x) => x[2])); if (id === 'BIH') assert.deepEqual(r.slice(0, 9), sorted([...OFF.seats[id].slice(0, 9), 6]).slice(0, 9)); else assert.deepEqual(r, OFF.seats[id], id); }
  // az összevont sorok a hivatalos tételek összegei
  const of = (id: string, ...c: string[]): number => sum(c.map((x) => PARLINE[id].seats.find((s) => s[0].endsWith(x))![2])), mine = (id: string, s: string): number => KNOWN[id].rows.find((r) => r[1] === s)![2];
  assert.equal(mine('BRA', 'PT–PCdoB–PV'), of('BRA', 'workers_party_pt', 'brazil_pc_do_b', 'green_party_pv')); assert.equal(mine('BRA', 'PT–PCdoB–PV'), 87); assert.equal(mine('BRA', 'União–PP'), 84); assert.equal(mine('BRA', 'PL'), 120);
  assert.equal(mine('KOR', 'Demokrata Párt'), 161 + 14); assert.equal(mine('KOR', 'Néphatalom'), 90 + 18); assert.equal(mine('JPN', 'LDP'), 315); assert.equal(mine('THA', 'Bhumjaithai'), 192); assert.equal(mine('UGA', 'NRM'), 371); assert.equal(mine('UGA', 'NUP'), 50); assert.equal(mine('COG', 'Függetlenek'), 4); assert.equal(mine('LAO', 'LPRP'), 175);
  const chl = (...s: string[]): number => sum(s.map((x) => mine('CHL', x))); assert.equal(chl('FA', 'PS', 'PC', 'PPD', 'DC') + 5, 61); assert.equal(chl('PRCh', 'PNL', 'PSC'), 42); assert.equal(chl('UDI', 'RN', 'Evópoli') + 1, 34); assert.equal(sum(KNOWN.CHL.rows.map((r) => r[2])), sum(OFF.seats.CHL));
  for (const id of Object.keys(PARLINE)) { const [f, t, n] = OFF.votes[id]; assert.deepEqual([PARLINE[id].from, PARLINE[id].to, PARLINE[id].next], [f, t, n], id); assert.ok(parlineSum(id) >= 0); } assert.equal(Object.keys(OFF.votes).length, Object.keys(PARLINE).length);
});
test('nincs jelöletlen sor, amelynél a hivatalos nyilvántartás szerint újabb választás volt', () => {
  let newer = 0;
  for (const id of Object.keys(OFF.votes)) {
    const [from, to] = OFF.votes[id], d = compositionDay(id), x = row(id); if (id === 'HUN') { assert.equal(iso(x.day), to); continue; }
    const stale = (d !== null && parseDay(from) > d + 45) || !!NEWER[id]; assert.equal(!!newerVote(id, START), stale, id);
    if (stale) { newer++; assert.equal(x.est, true, id); assert.match(x.note!, /^(elavult|becsült) összetétel: .*(nincs betöltve|nem közli|nem hirdették ki)/, id); assert.equal(moduleStatus(id, START).items.find((i) => i.k === 'result')!.level, 'none', id); } else assert.doesNotMatch(x.note!, /^elavult/, id);
  }
  assert.deepEqual(Object.keys(NEWER).filter((id) => newerVote(id, START)).sort(), Object.keys(NEWER).sort()); assert.equal(newer, Object.keys(NEWER).length, 'minden elavult sorhoz van kézi magyarázat');
  // ha egy újabb nyilvántartás új választást hoz, a program kézi megjegyzés nélkül is jelöli
  const P = PARLINE.NOR, old = { ...P }; P.from = P.to = '2026-12-20'; try { const r = startRow(w.countries.NOR, w.start); assert.equal(r.est, true); assert.match(r.note!, /^elavult összetétel: újabb választás volt \(2026\. december 20\..*az eredménye nincs betöltve$/); assert.equal(iso(r.day), old.to.replace('2026-12-20', '2025-09-08')); } finally { Object.assign(P, old); } assert.equal(startRow(w.countries.NOR, w.start).est, undefined);
});
test('a választás napjaként csak dokumentált nap jelenik meg: a hivatalos nap, vagy jelölés arról, hogy a nap nincs betöltve', () => {
  const none: string[] = [];
  for (const id of Object.keys(w.countries)) {
    const x = row(id), o = OFF.votes[id]; if (x.noday) { none.push(id); assert.equal(recDay(x), 'a napja nincs betöltve'); continue; }
    const d = iso(x.day); if (id !== 'VCT') assert.notEqual(d, '2025-11-27', `${id}: a kezdőnap előtti 400. nap helykitöltő, nem választás (Saint Vincentben valóban aznap volt)`); assert.match(recDay(x), /\d/, id);
    if (o && !NEWER[id]) assert.ok(d >= o[0] && d <= o[1], `${id}: ${d} / ${o[0]}–${o[1]}`); else if (id !== 'HUN') { const k = KNOWN[id]?.date, r = exactDay(ROW.get(id)?.lower?.last); assert.ok((k && d === k) || (r !== null && x.day === r) || (o && d === o[1]), `${id}: ${d}`); }
  }
  assert.deepEqual(none.sort(), ['GNB', 'PSX']);
  // az ország adatában is a hivatalos nap áll, ahol a betöltött összetétel a nyilvántartás szerinti választásé
  for (const [id, d] of [['MUS', '2024-11-10'], ['CHE', '2023-10-22'], ['IRL', '2024-11-29'], ['MDG', '2024-05-29'], ['TKM', '2023-03-26'], ['ZWE', '2023-08-23'], ['SRB', '2026-10-25'], ['NLD', '2025-10-29']] as const) { assert.equal(iso(w.countries[id].lastElection), d, id); assert.equal(iso(row(id).day), d, id); }
  // korábbi kezdőnapnál a későbbi választás napja nem jelenik meg, és a sor nem állítja, hogy korhű
  const x = startRow({ ...w.countries.ZWE, lastElection: parseDay('2018-08-01') }, parseDay('2022-05-24')); assert.equal(x.noday, true); assert.equal(x.est, true); assert.match(x.note!, /^nem korhű: a 2023-08-23-i választás/);
});
test('a megváltozott kamarák: Kazahsztán, Málta, Türkmenisztán, Guinea, Banglades, Peru, Benin', () => {
  const I = (id: string) => w.countries[id].inst;
  assert.deepEqual([I('KAZ').lower.seats, I('KAZ').upper, I('KAZ').electoral.smcSeats, I('KAZ').electoral.listSeats], [145, null, 0, 145]); assert.equal(I('KAZ').lower.name, 'Kurultaj'); assert.equal(I('MLT').lower.seats, 79); assert.equal(I('TKM').lower.seats, 125); assert.equal(sum(w.countries.TKM.parties.map((p) => p.seats)), 125);
  assert.deepEqual([I('GIN').lower.seats, I('GIN').electoral.smcSeats, I('GIN').electoral.listSeats, I('GIN').upper?.seats, I('GIN').lower.elected], [147, 98, 49, 81, true]); assert.ok(I('BGD').lower.elected); assert.equal(I('PER').upper?.seats, 60); assert.equal(I('BEN').upper?.seats, 25); assert.equal(I('BEN').lower.termMonths, 84);
  for (const id of ['KAZ', 'PER', 'BEN', 'GIN']) assert.equal(PARLINE[id].structure, I(id).upper ? 2 : 1, id);
});
test('a következő választás ott is a hivatalosan várható időpont közelében van, ahol a számított nap eltért', () => {
  for (const id of Object.keys(OFF.votes)) { const n = OFF.votes[id][2]; if (!n || n < START || PARLINE[id].status) continue; const d = Math.abs(w.countries[id].nextElection - parseDay(n)); assert.ok(d <= 50, `${id}: ${iso(w.countries[id].nextElection)} / ${n}`); }
  for (const [id, d] of [['CMR', '2027-02-07'], ['FJI', '2027-02-03'], ['HTI', '2027-07-18'], ['NGA', '2027-01-16']] as const) assert.equal(iso(w.countries[id].nextElection), d, id);
});
test('a meg nem erősített számok nem dokumentáltak, és a felület megmondja, mi hiányzik', () => {
  assert.deepEqual(UNCONF.sort(), ['ARG', 'TWN', 'VEN', 'ZAF']);
  for (const id of UNCONF) { const x = row(id); assert.equal(KNOWN[id].doc, false, id); assert.equal(x.est, true, id); assert.ok(x.note!.startsWith('meg nem erősített összetétel: ' + KNOWN[id].unconfirmed), id); assert.ok(w.countries[id].parties.every((p) => !p.documented), id); assert.match(moduleStatus(id, START).items.find((i) => i.k === 'result')!.text, /^Meg nem erősített mandátumszámok/, id); assert.deepEqual(w.countries[id].parties.map((p) => p.seats), KNOWN[id].rows.map((r) => r[2]), id); }
});
test('a rögzített kormányoldalak az ország legalább egy pártjára illenek, és a sor nem levezetett kormányt mutat', () => {
  for (const id of GOV) { const c = w.countries[id]; assert.ok(c.parties.some((p) => GOVERNING[id].test(p.short)), id); assert.equal(row(id).govEst, undefined, id); }
  const isr = w.countries.ISR.parties.filter((p) => p.inGov).map((p) => p.short).sort(); assert.deepEqual(isr, ['Demokraták', 'UTJ', 'Yashar', 'Yisrael Beytenu']); assert.ok(!GOVERNING.CHL.test('PSC')); assert.equal(GOVERNING.COL, undefined); assert.equal(row('COL').govEst, true);
  for (const id of Object.keys(GOV_NOTE)) assert.ok(moduleStatus(id, START).items.find((i) => i.k === 'gov')!.text.includes(GOV_NOTE[id]), id);
});
test('a harminc korábban bizonytalan ország egyikén sem marad „elavult lehet” megjegyzés', () => {
  for (const id of OLD30) { assert.doesNotMatch(row(id).note ?? '', /^elavult lehet/, id); assert.equal([NEWER[id], NOT_HELD[id], !NOT_HELD[id] && !NEWER[id] && KNOWN[id]].filter(Boolean).length, 1, `${id}: pontosan egy besorolás`); }
});
test('a meg nem tartott választások sora megmondja, hogy a választást nem tartották meg, és forrása van', () => {
  for (const [id, h] of Object.entries(NOT_HELD)) { assert.match(h.url, /^https:\/\/(api\.data\.ipu\.org\/|en\.wikipedia\.org\/.*\?oldid=\d+$)/, id); assert.ok(h.date <= START, id); const r = row(id); assert.ok(r.note!.includes(h.note), id); assert.equal(r.est, undefined, id); }
});
test('a kézzel javított vezetők a kezdőnapon: egyetlen hivatalban lévő személy, bizonytalansági jelzés nélkül', () => {
  const hog: Record<string, string> = { BEN: 'Romuald Wadagni', KOS: 'Albin Kurti', LAO: 'Saleumxay Kommasith', NPL: 'Balen Shah', VNM: 'Lê Minh Hưng' };
  for (const [id, n] of Object.entries(hog)) { const L = leadersAt(id, START); assert.equal(L.hog?.n, n, id); assert.equal(L.hogDoubt, undefined, id); assert.equal(w.countries[id].leader, n, id); }
  assert.equal(leadersAt('KOS', START).hos?.n, 'Justina Shiroka Pula'); assert.equal(leadersAt('LAO', START).hos?.n, 'Thongloun Sisoulith'); assert.ok(leadersAt('VEN', START).hosActing); assert.ok(leadersAt('KOS', '2026-06-01').hosActing); assert.equal(leadersAt('KOS', START).hosActing, undefined);
  // a megbízott elnök hivatali ideje a beiktatással kezdődik, nem a kijelöléssel
  assert.equal(leadersAt('VEN', '2026-01-04').hos?.n, undefined); assert.ok(leadersAt('VEN', '2026-01-05').hos);
  // korábbi napra az akkor hivatalban lévő vezető áll
  assert.equal(leadersAt('NPL', '2025-12-01').hog?.n, 'Sushila Karki'); assert.equal(leadersAt('LAO', '2026-05-01').hog?.n, 'Sonexay Siphandone'); assert.ok(parseDay(START) === w.start);
});
