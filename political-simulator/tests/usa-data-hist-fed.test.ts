import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { iso, parseDay } from '../src/core/calendar.ts';
import { HIST_FED_FLAG_HU, histCommitteeCodes, histCommitteeLeaders, histCommitteeMembers, histCommitteeRatios, histCommitteeRosters, histFedMeta, histFedSource, histFedSourcesOf, histFiscal, histFiscalLaws, histFiscalPending } from '../src/usa/pack-hist-fed.ts';
import { histStarts } from '../src/usa/pack-history.ts';
import * as D from '../src/usa/data.ts';

const DAYS = histStarts().map((s) => s.day), CONTROL = parseDay('2027-01-01'), ALL = [...DAYS, CONTROL], CONG = [107, 111, 115, 117, 119];
const file = readFileSync(new URL('../data/usa/hist-fed.json', import.meta.url), 'utf8');
const nap = (d: number | null): string => (d === null ? '' : iso(d));
/** Egy személy helye a napon a szövetségi ciklustáblában. */
const seat = (day: number): Map<number, D.FedTerm> => new Map(D.fedSeatsOn(day).map((t) => [t.row, t]));

test('fejléc, keret, források, jelzők; más napra nincs sor', () => {
  assert.ok(Buffer.byteLength(file) <= 90000, 'a fájl a keretben van'); assert.ok(!file.includes('\n') && !/\/tmp\/|\/home\//.test(file));
  const m = histFedMeta(), ids = new Set(m.sources.map((s) => s.id)); assert.equal(m.asOf, '2026-12-31'); assert.equal(ids.size, m.sources.length);
  for (const s of m.sources) assert.ok(s.pub && s.title && s.lic && /^2026-12-3[01]$/.test(s.got) && ['official', 'academic', 'tertiary'].includes(s.kind) && s.url.startsWith('https://'), s.id);
  for (const c of Object.keys(m.status)) { assert.ok(['doc', 'mixed', 'est'].includes(m.status[c])); const l = histFedSourcesOf(c); assert.ok(l.length && l.every((x) => ids.has(x)), c); }
  assert.equal(histFedSource('wp-264550933')?.title, 'United States House Committee on Agriculture'); assert.equal(histFedSource('nincs'), null);
  assert.equal(histFiscal(DAYS[0] + 1), null); for (const f of [histFiscalLaws, histFiscalPending, histCommitteeLeaders, histCommitteeRatios, histCommitteeMembers, histCommitteeRosters]) assert.equal(f(DAYS[0] + 1).length, 0);
  for (const f of [histCommitteeLeaders, histCommitteeRatios, histCommitteeMembers, histCommitteeRosters]) assert.equal(f(CONTROL).length, 0);
  // egy oszlop forráslistája pontosan az, amelyre a sorai hivatkoznak
  const uses = (c: string, l: string[]): void => assert.deepEqual([...histFedSourcesOf(c)].sort(), [...new Set(l.map((x) => (x.startsWith('wp-') ? 'wikipedia' : x)))].sort(), c);
  uses('fis', ALL.flatMap((d) => Object.values(histFiscal(d)!.src).flat())); uses('law', ALL.flatMap((d) => histFiscalLaws(d).flatMap((l) => l.src))); uses('pend', ALL.flatMap((d) => histFiscalPending(d).flatMap((l) => l.src)));
  uses('lead', DAYS.flatMap((d) => histCommitteeLeaders(d).flatMap((l) => l.src))); uses('lead.from', DAYS.flatMap((d) => histCommitteeLeaders(d).flatMap((l) => l.srcSince))); uses('ratio', DAYS.flatMap((d) => histCommitteeRatios(d).flatMap((l) => l.src))); uses('mem', DAYS.flatMap((d) => histCommitteeRosters(d).flatMap((l) => l.src)));
  // minden jelző és forrás feloldható, és nincs használatlan jelzőszöveg
  const used = new Set<string>(), see = (fl: readonly string[], src: readonly string[]): void => { for (const f of fl) { assert.ok(HIST_FED_FLAG_HU[f]?.length > 5, 'jelző: ' + f); used.add(f); } for (const s of src) assert.ok(histFedSource(s), 'forrás: ' + s); };
  for (const d of ALL) { const f = histFiscal(d)!; see(f.flag, Object.values(f.src).flat()); for (const x of [...histFiscalLaws(d), ...histFiscalPending(d), ...histCommitteeRatios(d), ...histCommitteeRosters(d)]) see(x.flag, x.src); for (const x of histCommitteeLeaders(d)) see(x.flag, [...x.src, ...x.srcSince]); }
  assert.deepEqual(Object.keys(HIST_FED_FLAG_HU).filter((k) => !used.has(k)), []);
});

test('költségvetés: a hat nap értékei, belső ellentmondás és későbbi adat nélkül', () => {
  // kézzel az előkészített táblából
  const want: Record<string, unknown[]> = {
    2001: [13, 13, 'ok', '', '106-554', '2000-12-21', 'limit', 5950, '', 5591.625, '2000-09-30', 21], 2009: [12, 3, 'cr', '2009-03-06', '', '', 'limit', 11315, '', 9959.85, '2008-09-30', 1], 2017: [12, 1, 'cr', '2017-04-28', '', '', 'susp', null, '2017-03-15', 19538.456, '2016-09-30', 2],
    2021: [12, 12, 'ok', '', '116-260', '2020-12-27', 'susp', null, '2021-07-31', 26920.38, '2020-09-30', 5], 2025: [12, 0, 'cr', '2025-03-14', '', '', 'limit', 36104, '', 36104, '2025-01-02', 2], 2027: [12, 2, 'cr', '2027-03-19', '', '', 'limit', 41104, '', 37526.321, '2025-09-30', 2] };
  for (const [i, day] of ALL.entries()) {
    const f = histFiscal(day)!, y = iso(day).slice(0, 4), L = histFiscalLaws(day), P = histFiscalPending(day), law = (pl: string) => L.find((l) => l.pl === pl);
    assert.deepEqual([f.regularTotal, f.regularEnacted, f.fund, nap(f.crUntil), f.fullYearPl, nap(f.fullYear), f.debt, f.debtLimitBn, nap(f.debtSuspUntil), f.debtSubjectBn, nap(f.debtSubjectAsOf), f.crCount], want[y], y);
    assert.equal(f.day, day); assert.equal(f.fy, +y); assert.equal(f.congress, [...CONG, 119][i]); assert.equal(f.extraordinary, 'u'); assert.equal(f.grade.extraordinary, 'u');
    for (const [k, v] of Object.entries(f)) { if (['day', 'congress', 'fy', 'grade', 'src', 'flag', 'flagOf'].includes(k)) continue; assert.equal(k in f.grade, v !== null && v !== '', `${y} ${k}: minősítés csak adatnál`); assert.equal(k in f.src, v !== null && v !== '' && k !== 'extraordinary', `${y} ${k}: forrás`); }
    assert.equal(f.crUntil !== null, f.fund === 'cr'); assert.equal(f.fullYear !== null, f.fund === 'ok'); for (const d of [f.crUntil, f.debtSuspUntil]) assert.ok(d === null || d >= day); for (const d of [f.crEnacted, f.fullYear, f.debtEffective, f.debtSubjectAsOf]) assert.ok(d === null || d <= day);
    for (const l of L) { assert.ok(l.enacted <= day && (l.expires === null || l.expires > l.enacted) && l.src.length, l.pl); assert.equal(l.expires === null, l.gradeExpires === ''); }
    if (f.fund === 'cr') { assert.equal(law(f.crPl)!.enacted, f.crEnacted); assert.equal(law(f.crPl)!.expires, f.crUntil); } if (f.fullYearPl) assert.equal(law(f.fullYearPl)!.enacted, f.fullYear); assert.equal(law(f.debtPl)!.kind, 'debt_limit');
    for (const p of P) { assert.ok(p.lastDay > day && p.decided <= day && law(p.pl)!.enacted === p.decided, y); if (p.kind === 'cr_expiry') assert.equal(p.lastDay, f.crUntil); if (p.kind === 'debt_suspension_end') assert.equal(p.lastDay, f.debtSuspUntil); }
    assert.deepEqual(P.map((p) => p.kind).sort(), [...(f.fund === 'cr' ? ['cr_expiry'] : []), ...(f.debt === 'susp' ? ['debt_suspension_end'] : []), ...(f.regularEnacted > 0 ? ['fiscal_year_end'] : [])]);
  }
  assert.deepEqual(ALL.map((d) => histFiscalLaws(d).length), [12, 2, 3, 7, 3, 3]);
});

test('költségvetés: egyezés a csomag adósságplafon-, hézag- és szabálytáblájával', () => {
  let n = 0; const eq = (a: unknown, b: unknown, w: string): void => { n++; assert.equal(a, b, w); };
  for (const day of ALL) { const f = histFiscal(day)!, p = D.debtLimitAt(day), w = iso(day), G = D.fundingGaps(); eq(f.debt === 'susp', p.suspended, w); eq(f.debtLimitBn, p.limit, w); eq(f.debtSuspUntil, p.until, w); eq(f.fund === 'lapse', G.some((g) => g.from !== null && g.from <= day && day < g.to!), w); eq(G.filter((g) => g.fy === f.fy && (g.from === null || g.from < day)).length, 0, w); }
  const c = histFiscal(CONTROL)!, r = (k: 'fund.fy' | 'fund.status' | 'fund.until') => D.ruleAt(-1, k, CONTROL)!.v; eq(c.fy, r('fund.fy'), 'fund.fy'); eq(c.fund, r('fund.status'), 'fund.status'); eq(nap(c.crUntil), r('fund.until'), 'fund.until'); assert.equal(n, 33);
});

test('bizottságok: kódok és korabeli nevek', () => {
  const C = histCommitteeCodes(), pack = new Map(D.fedCommittees().map((k) => [k.code, k])); assert.equal(C.length, 43); assert.deepEqual([C.filter((c) => c.ch === 'H').length, C.filter((c) => c.ch === 'S').length], [23, 20]);
  for (const c of C) { if (c.packCode === '') assert.deepEqual([c.code, Object.keys(c.names)], ['GW00', ['111']]); else { assert.equal(c.packCode, c.code); assert.equal(pack.get(c.code)!.ch, c.ch); assert.equal(pack.get(c.code)!.type, c.type === 'standing' ? 0 : 1); assert.equal(c.hu, pack.get(c.code)!.hu); } assert.ok(c.hu.length > 5); }
  const nm = (code: string) => C.find((c) => c.code === code)!.names; assert.deepEqual(nm('FA00'), { 107: 'International Relations', 111: 'Foreign Affairs', 115: 'Foreign Affairs', 117: 'Foreign Affairs', 119: 'Foreign Affairs' }); assert.equal(nm('ED00')[111], 'Education and Labor'); assert.equal(nm('GO00')[117], 'Oversight and Reform'); assert.equal(nm('HM00')[107], undefined); assert.equal(nm('SSGA00')[107], 'Governmental Affairs'); assert.deepEqual(Object.keys(nm('ZS00')), ['119']);
  for (const [i, day] of DAYS.entries()) assert.deepEqual(histCommitteeRatios(day).map((r) => r.code), C.filter((c) => CONG[i] in c.names).map((c) => c.code), iso(day));
});

test('bizottsági vezetők: a kamarában ülnek, a megfelelő oldalon, a hely pártjával', () => {
  const sum: number[][] = [], indep: string[] = [];
  for (const [i, day] of DAYS.entries()) {
    const L = histCommitteeLeaders(day), S = seat(day), R = new Map(histCommitteeRatios(day).map((r) => [r.code, r])); assert.equal(L.length, R.size * 2); sum.push(['held', 'vacant', 'u'].map((s) => L.filter((l) => l.status === s).length));
    for (const [j, l] of L.entries()) {
      const w = `${iso(day)} ${l.code} ${l.role}`; assert.equal(l.role, j % 2 ? 'rank' : 'chair', w); assert.equal(l.ch, R.get(l.code)!.ch);
      if (l.status !== 'held') { assert.deepEqual([l.gi, l.party, l.since, l.sincePrec, l.gradeSince], [-1, '', '', '', 'u'], w); assert.equal(l.status === 'u', l.flag.includes('holder_u')); continue; }
      const t = S.get(l.gi); assert.ok(t, w); assert.equal(t.ch, l.ch, w); const p = D.fedTermParty(t, day); assert.equal(l.party, p.party, w); assert.equal(p.caucus === R.get(l.code)!.majParty, l.role === 'chair', w); if (p.party !== p.caucus) indep.push(`${iso(day).slice(0, 4)} ${l.code} ${l.role} ${p.party}/${p.caucus}`);
      assert.equal(D.realByKey(D.realKey(l.gi)), l.gi, w); assert.ok(l.since <= iso(day).slice(0, l.since.length) && l.sincePrec === { 0: '', 4: 'y', 10: 'd' }[l.since.length], w); assert.equal(l.since === '', l.gradeSince === 'u', w); assert.ok(l.n >= 1 && l.src.length >= 1, w);
      assert.ok('otu'.includes(l.grade)); if (l.grade === 'u') { assert.ok(i === 0 && l.ch === 'H' && l.role === 'rank' && l.since < '2001' && l.flag.includes('unverified'), w); }
      assert.equal(l.flag.includes('carried_over'), i === 3 && l.ch === 'S', w);
    }
  }
  assert.deepEqual(sum, [[77, 0, 3], [84, 0, 0], [82, 0, 0], [77, 4, 1], [83, 1, 0]]); assert.equal(histCommitteeLeaders(DAYS[0]).filter((l) => l.grade === 'u' && l.status === 'held').length, 13);
  assert.deepEqual(histCommitteeLeaders(DAYS[0]).filter((l) => l.status === 'u').map((l) => l.code + l.role), ['ED00rank', 'FA00rank', 'II00rank']);
  // 2021: a szenátusi hírszerzési bizottságot megbízott vezette: nincs megnevezett elnök; 2017: a költségvetési bizottság elnökét két forrás erősíti meg
  assert.deepEqual(DAYS.slice(1).flatMap((d) => histCommitteeLeaders(d).filter((l) => l.status === 'u').map((l) => [iso(d), l.code, l.role, ...l.flag])), [['2021-01-21', 'SLIN00', 'chair', 'holder_u', 'not_yet_organised', 'carried_over', 'acting_not_stored']]);
  const bu = histCommitteeLeaders(DAYS[2]).find((l) => l.code === 'BU00' && l.role === 'chair')!; assert.deepEqual([bu.status, bu.n, bu.flag.includes('interim_on_one_page')], ['held', 2, true]);
  assert.deepEqual(DAYS.flatMap((d) => histCommitteeLeaders(d).filter((l) => l.status === 'vacant').map((l) => iso(d).slice(0, 4) + ' ' + l.code + ' ' + l.role)), ['2021 SLIA00 rank', '2021 SSAF00 chair', '2021 SSBU00 chair', '2021 SSHR00 chair', '2025 SO00 rank']);
  // a frakcióval együtt ülő függetlenek
  assert.deepEqual(indep, ['2009 SSGA00 chair I/D', '2017 SSBU00 rank I/D', '2021 SSBU00 rank I/D', '2025 SSHR00 rank I/D']);
  // 2021: a Szenátus elnökei az előző Kongresszus republikánusai
  assert.ok(histCommitteeLeaders(DAYS[3]).every((l) => l.ch === 'H' || l.status !== 'held' || l.role === 'rank' || l.party === 'R'));
  const at = (i: number, code: string, role: string) => histCommitteeLeaders(DAYS[i]).find((l) => l.code === code && l.role === role)!, key = (i: number, c: string, r: string) => D.realKey(at(i, c, r).gi);
  assert.deepEqual([key(0, 'AG00', 'chair'), key(1, 'SSGA00', 'chair'), key(2, 'SSRA00', 'chair'), key(3, 'SSJU00', 'chair'), key(4, 'SSHR00', 'rank')], ['C000653', 'L000304', 'S000320', 'G000359', 'S000033']); assert.deepEqual([at(0, 'AG00', 'chair').since, at(0, 'AG00', 'chair').sincePrec, at(2, 'SSRA00', 'chair').since], ['1999', 'y', '2017-01-05']);
});

test('bizottsági arányok: dokumentált, becsült, ismeretlen', () => {
  const n = (k: string) => DAYS.map((d) => histCommitteeRatios(d).filter((r) => r.kind === k).length); assert.deepEqual([n('doc'), n('est'), n('u')], [[0, 26, 29, 19, 23], [0, 13, 12, 2, 0], [40, 3, 0, 20, 19]]);
  for (const [i, day] of DAYS.entries()) for (const r of histCommitteeRatios(day)) {
    const w = `${iso(day)} ${r.code}`; assert.equal(r.grade, { doc: 't', est: 'd', u: 'u' }[r.kind], w); assert.equal(r.majParty, i === 3 ? (r.ch === 'S' ? 'R' : 'D') : i === 1 ? 'D' : 'R', w);
    if (r.kind === 'u') assert.deepEqual([r.maj, r.min, r.majVacant, r.minVacant], [-1, -1, -1, -1], w); else { assert.ok(r.maj >= r.min && r.min > 0 && r.src.length, w); if (r.kind === 'est') { assert.deepEqual([r.majVacant, r.minVacant], [-1, -1], w); assert.ok(r.flag.includes('later_count') !== r.flag.includes('former_congress_count'), w); } else assert.ok(r.majVacant >= 0 && r.minVacant >= 0, w); }
    assert.equal(r.flag.includes('carried_over'), i === 3 && r.ch === 'S' && r.kind === 'doc', w); assert.equal(r.flag.includes('equal'), i === 0 && r.ch === 'S' && r.code !== 'SLET00', w);
  }
  const at = (i: number, c: string) => { const r = histCommitteeRatios(DAYS[i]).find((x) => x.code === c)!; return [r.kind, r.maj, r.min, r.majVacant, r.minVacant]; };
  assert.deepEqual([at(1, 'AP00'), at(1, 'AG00'), at(1, 'ED00'), at(1, 'SSFR00'), at(2, 'BA00'), at(3, 'RU00'), at(3, 'SSHR00'), at(3, 'SSAS00'), at(4, 'AG00'), at(4, 'SSFI00')], [['doc', 37, 23, 0, 0], ['est', 28, 19, -1, -1], ['u', -1, -1, -1, -1], ['doc', 11, 8, 1, 1], ['est', 32, 28, -1, -1], ['doc', 9, 4, 0, 0], ['doc', 12, 11, 4, 1], ['est', 14, 13, -1, -1], ['u', -1, -1, -1, -1], ['doc', 14, 13, 0, 0]]);
});

test('bizottsági névsorok: tagság, oldalak, vezetők, összhang az arányokkal', () => {
  const side: string[] = [], diff: string[] = [], lone: string[] = [];
  for (const [i, day] of DAYS.entries()) {
    const M = histCommitteeMembers(day), S = seat(day), R = new Map(histCommitteeRatios(day).map((r) => [r.code, r])), ro = histCommitteeRosters(day), y = iso(day).slice(0, 4); assert.equal(M.length, [0, 875, 1134, 13, 1145][i]); assert.equal(new Set(M.map((m) => m.code + m.gi)).size, M.length, 'egy tag egyszer');
    for (const m of M) { const t = S.get(m.gi), w = `${y} ${m.code} ${m.side}/${m.rank}`; assert.ok(t && t.ch === m.ch && m.grade === 't', w); if ((D.fedTermParty(t, day).caucus === R.get(m.code)!.majParty) !== (m.side === 0)) side.push(`${w} ${D.realKey(m.gi)}`); }
    assert.deepEqual(ro.map((r) => r.code), [...R.keys()]);
    for (const r of ro) for (const s of [0, 1] as const) {
      const l = M.filter((m) => m.code === r.code && m.side === s), st = s ? r.min : r.maj, w = `${y} ${r.code} ${s}`, q = R.get(r.code)!; assert.equal(l.length, s ? r.minN : r.majN); assert.equal(st === 'u', l.length === 0, w); assert.deepEqual(l.map((m) => m.rank), l.map((_, k) => k + 1), w); assert.ok(l.every((m) => m.partial === (st === 'part')), w); assert.ok(r.asOf === null || r.asOf <= day, w);
      if (!l.length) continue; if (q.kind === 'doc') { const n = l.length + (s ? q.minVacant : q.majVacant); if (n !== (s ? q.min : q.maj)) diff.push(`${w}: ${n}/${s ? q.min : q.maj}`); }
      const h = histCommitteeLeaders(day).find((x) => x.code === r.code && x.role === (s ? 'rank' : 'chair'))!; if (h.status === 'held' && !l.some((m) => m.gi === h.gi)) lone.push(w);
    }
    for (const r of ro) if (r.asOf === null && r.src.length) assert.ok(i === 1 && r.ch === 'S' && r.flag.includes('after_resolution'), `${y} ${r.code}: névsor nap nélkül`);
  }
  // a Demokrata Párttal együtt listázott független küldött (a ciklustáblában frakció nélkül)
  assert.deepEqual(side, ['2009 II00 0/12 S001177']); assert.deepEqual(lone, []);
  // kiegészített lapról vett arányok a hiányos kezdőnapi névsor mellett
  assert.deepEqual(diff, ['2009 IF00 1: 21/23', '2017 FA00 0: 25/26', '2017 WM00 1: 15/16', '2017 IG00 0: 10/13']);
  const so = histCommitteeRosters(DAYS[1]).find((r) => r.code === 'SO00')!; assert.deepEqual([so.maj, so.min, so.minN, so.flag], ['u', 'full', 5, ['former_congress_roster']]); assert.deepEqual([...new Set(histCommitteeMembers(DAYS[3]).map((m) => m.code))], ['RU00']);
});

test('nincs kezdőnap utáni adat, szabad szöveg és személynév az adatrészben', () => {
  const o = JSON.parse(file) as Record<string, unknown> & { law: { t: string }[]; src: unknown; meta: unknown }; const rest = JSON.stringify({ ...o, meta: 0, src: 0 }); assert.doesNotMatch(rest, /2021-02-03|2001-01-31|2009-02|116th|_ratio|revision_differs|differs_from|superseded|stopgap|provides/);
  // minden teljes dátum vagy a kezdőnapig dokumentált, vagy addig rögzített határidő
  const ok = new Set(ALL.flatMap((d) => [...histFiscalLaws(d).flatMap((l) => (l.expires === null ? [] : [iso(l.expires)])), ...histFiscalPending(d).map((p) => iso(p.lastDay))])); for (const m of rest.matchAll(/\d{4}-\d\d-\d\d/g)) assert.ok(m[0] <= '2025-01-21' || ok.has(m[0]) || /^202[56]-/.test(m[0]), m[0]);
  // személy csak kulccsal szerepel: a tagok neve sehol nem áll a fájl adatrészében
  const names = new Set(DAYS.flatMap((d) => histCommitteeLeaders(d).filter((l) => l.gi >= 0).map((l) => D.realAt(l.gi).name))); for (const x of names) assert.ok(!rest.includes(x), 'személynév: a kulcs helyett név');
});

test('lusta visszafejtés: a betöltés semmit nem fejt vissza, az első hívások gyorsak', () => {
  const code = `const o = globalThis.atob; let n = 0; globalThis.atob = (x) => { n++; return o(x); }; const H = await import(${JSON.stringify(new URL('../src/usa/pack-hist-fed.ts', import.meta.url).href)}); const at = n; const F = await import(${JSON.stringify(new URL('../src/usa/pack-people-fed.ts', import.meta.url).href)}); F.fedRowByKey('S000033'); F.fedCommittees();
    const d = ${DAYS[1]}, t = {}; for (const f of ['histFiscal', 'histFiscalLaws', 'histFiscalPending', 'histCommitteeCodes', 'histCommitteeLeaders', 'histCommitteeRatios', 'histCommitteeMembers', 'histCommitteeRosters']) { const c = process.cpuUsage(); H[f](d); const e = process.cpuUsage(c); t[f] = (e.user + e.system) / 1000; } console.log(JSON.stringify({ at, t }));`;
  // a személytár és a mai bizottságok felépítése a szövetségi személyfájl költsége; processzoridő, öt futás legjobbja (a gép terhelt lehet)
  const best: Record<string, number> = {}; for (let k = 0; k < 5; k++) { const p = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' }); assert.equal(p.status, 0, p.stderr); const r = JSON.parse(p.stdout) as { at: number; t: Record<string, number> }; assert.equal(r.at, 0, 'betöltéskor nincs visszafejtés'); for (const f of Object.keys(r.t)) best[f] = Math.min(best[f] ?? Infinity, r.t[f]); }
  for (const f of Object.keys(best)) assert.ok(best[f] <= 5, `${f}: ${best[f].toFixed(1)} ms`);
});
