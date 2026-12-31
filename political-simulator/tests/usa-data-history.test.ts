import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { iso, parseDay } from '../src/core/calendar.ts';
import { histCabinet, histCountyPop, histCountyPopFlags, histCountyPopGrades, histLeaders, histLegComposition, histPending, histPopYears, histSeatNotes, histSource, histStartAt, histStarts, histStatePop, histVotingAge, historyMeta, historySourcesOf } from '../src/usa/pack-history.ts';
import * as D from '../src/usa/data.ts';

const DAYS = ['2001-01-21', '2009-01-21', '2017-01-21', '2021-01-21', '2025-01-21'].map(parseDay);
const file = readFileSync(new URL('../data/usa/history.json', import.meta.url), 'utf8');
/** Egy `H:CA-32`, `S:CO-3` vagy `D:MP` alakú hely betöltője a napon. */
const holder = (key: string, day: number): number => { const [k, r] = key.split(':'), [u, n] = r.split('-'); return D.fedSeatsOn(day).find((t) => t.st === D.stIdx(u) && t.ch === (k === 'S' ? 'S' : 'H') && (k === 'D' || t.n === +n))?.row ?? -1; };

test('történelmi kezdőnapok: fejléc, keret, az öt nap', () => {
  assert.ok(file.length <= 170000 && Buffer.byteLength(file) <= 170000, 'a fájl a keretben van'); assert.ok(!file.includes('\n') && !/\/tmp\/|\/home\//.test(file));
  const m = historyMeta(); assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  const ids = new Set(m.sources.map((s) => s.id)); assert.equal(ids.size, m.sources.length);
  for (const s of m.sources) { assert.ok(s.pub && s.title && s.lic && s.got === '2026-12-30' && ['official', 'academic', 'tertiary'].includes(s.kind), s.id); assert.ok(s.url.startsWith('https://') || s.id === 'websearch', s.id); }
  for (const c of Object.keys(m.status)) { assert.ok(['doc', 'mixed', 'est'].includes(m.status[c])); const l = historySourcesOf(c); assert.ok(l.length > 0, c); for (const x of l) assert.ok(ids.has(x), `${c}: ${x}`); }
  assert.deepEqual(histStarts().map((s) => [s.iso, s.day, s.congress, s.apportionCensus, s.popYear, s.presYear]), [['2001-01-21', DAYS[0], 107, 1990, 2000, 2000], ['2009-01-21', DAYS[1], 111, 2000, 2008, 2008], ['2017-01-21', DAYS[2], 115, 2010, 2016, 2016], ['2021-01-21', DAYS[3], 117, 2010, 2020, 2020], ['2025-01-21', DAYS[4], 119, 2020, 2024, 2024]]);
  assert.equal(histStartAt(DAYS[2])?.congress, 115); assert.equal(histStartAt(DAYS[2] + 1), null);
  for (const f of [histLegComposition, histLeaders, histCabinet, histPending, histSeatNotes]) assert.equal(f(DAYS[0] + 1).length, 0, 'más napra nincs sor');
});

test('tagállami törvényhozások: teljesség, létszám, pártok, irányítás', () => {
  const codes = new Set(D.partyCodes().map((p) => p.code)); let n = 0; const g: Record<string, number> = {};
  for (const [i, day] of DAYS.entries()) {
    const L = histLegComposition(day), key = new Set(L.map((c) => c.st + c.ch)); n += L.length; assert.equal(key.size, L.length); assert.equal(L.length, [103, 107, 108, 108, 108][i]);
    for (let st = 0; st < 51; st++) if (D.stInfo(st).usps !== 'DC') assert.deepEqual(L.filter((c) => c.st === st).map((c) => c.ch), D.stInfo(st).usps === 'NE' ? ['U'] : ['U', 'L'], `${iso(day)} ${D.stInfo(st).usps}`);
    for (const c of L) {
      const w = `${iso(day)} ${D.stInfo(c.st).usps} ${c.ch}`, sum = Object.values(c.by).reduce((a, b) => a + b, 0); g[c.grade] = (g[c.grade] ?? 0) + 1;
      if (c.note === 'nonpartisan') { assert.deepEqual([c.by, c.vacant, c.control, c.lab], [{}, -1, '', ''], w); assert.ok(['NE', 'AS'].includes(D.stInfo(c.st).usps), w); }
      else { assert.equal(sum + c.vacant, c.seats, w); assert.ok(c.vacant >= 0); }
      for (const p of Object.keys(c.by)) assert.ok(codes.has(p) && c.by[p] > 0, `${w}: ${p}`);
      assert.equal(c.lab ? c.lab.split(';').reduce((a, x) => a + +x.split(':')[1], 0) : 0, c.by.O ?? 0, `${w}: az eredeti címkék összege`);
      assert.ok(codes.has(c.control) || ['', 'coalition', 'split', 'other'].includes(c.control)); if (c.note === 'majority') assert.ok(c.by[c.control] * 2 > c.seats, w); if (c.note === 'majority_of_filled') assert.ok(c.by[c.control] * 2 > c.seats - c.vacant, w);
      assert.match(c.asOf, /^\d{4}(-\d\d(-\d\d)?)?$/); assert.ok(c.asOf <= iso(day).slice(0, c.asOf.length), `${w}: az állapot nem későbbi a kezdőnapnál`);
      assert.ok(c.src.length > 0); for (const s of [...c.src, ...c.conf]) assert.ok(histSource(s), `${w}: ${s}`);
    }
  }
  assert.equal(n, 534); assert.deepEqual(g, { c: 190, t: 308, d: 36 });
  const at = (d: number, u: string, ch: string) => histLegComposition(DAYS[d]).find((c) => D.stInfo(c.st).usps === u && c.ch === ch)!;
  // az akkori, a maitól eltérő méretek
  assert.deepEqual([at(0, 'NY', 'U').seats, at(0, 'ND', 'U').seats, at(0, 'ND', 'L').seats, at(0, 'RI', 'U').seats, at(0, 'RI', 'L').seats, at(1, 'NY', 'U').seats], [61, 49, 98, 50, 100, 62]);
  // kézzel az előkészített táblából
  assert.deepEqual(at(0, 'AL', 'U').by, { D: 23, R: 12 }); assert.deepEqual(at(0, 'VT', 'L').by.PRG, 4); assert.deepEqual(at(4, 'PR', 'L').by, { PD: 1, PIP: 3, PNP: 36, PPD: 13 });
  assert.equal(at(2, 'NY', 'L').lab, 'Independence:1'); assert.equal(at(3, 'OR', 'U').lab, 'Independent Party:1'); assert.equal(at(3, 'WY', 'L').by.L, 1); assert.equal(at(1, 'AR', 'L').by.G, 1);
  // Puerto Rico tíz sora: a teljes pártmegoszlás és a megerősítő források (csak azonos megoszlású forrás erősíthet meg egy sort)
  const pr = DAYS.flatMap((_, d) => ['U', 'L'].map((ch) => { const c = at(d, 'PR', ch); return `${iso(DAYS[d]).slice(0, 4)} ${ch} ${c.seats} ${Object.keys(c.by).sort().map((k) => k + c.by[k]).join(' ')} | ${c.control} ${c.note} | ${c.conf.join(' ')} | ${c.flag.join(' ')}`; }));
  assert.deepEqual(pr, [
    '2001 U 28 PIP1 PNP8 PPD19 | PPD majority | wp-1381924805 | asof_election', '2001 L 51 PIP1 PNP21 PPD29 | PPD majority | wp-1381924805 | asof_election disputed_second_figure',
    '2009 U 31 PNP22 PPD9 | PNP majority | wp-1381924805 | asof_election', '2009 L 54 PNP37 PPD17 | PNP majority | wp-1381924805 | asof_election',
    '2017 U 30 I1 PIP1 PNP21 PPD7 | PNP majority | wp-758784757 wp-1381924805 | asof_election', '2017 L 51 PIP1 PNP34 PPD16 | PNP majority | wp-760064584 wp-758814444 wp-1381924805 | asof_election',
    '2021 U 27 I1 O2 PD1 PIP1 PNP10 PPD12 | PPD plurality | bos2021 wp-1381924805 | ', '2021 L 51 O2 PD1 PIP1 PNP21 PPD26 | PPD majority | wp-1001217031 wp-1000305809 wp-1381924805 | asof_election',
    '2025 U 28 I1 PD1 PIP2 PNP19 PPD5 | PNP majority | wp-1269472177 wp-1381924805 | asof_election', '2025 L 53 PD1 PIP3 PNP36 PPD13 | PNP majority | wp-1387584755 wp-1381924805 | ']);
  // a megjegyzéskód a számokkal egyezik: „tie” csak egyenlő helyszámnál állhat; a vitatott számú és a bizonytalan üresedésű sorok jelzettek
  const every = DAYS.flatMap((d) => histLegComposition(d)); for (const c of every) if (c.note.startsWith('tie')) assert.equal(c.by.D, c.by.R, `${D.stInfo(c.st).usps} ${c.ch}: ${c.note}`);
  assert.deepEqual([at(4, 'MN', 'L').by, at(4, 'MN', 'L').vacant, at(4, 'MN', 'L').note], [{ D: 66, R: 67 }, 1, 'control_disputed_on_the_start_day']); assert.ok(at(4, 'MA', 'L').flag.includes('one_vacancy_possible'));
  assert.deepEqual(['disputed_second_figure', 'one_vacancy_possible'].map((f) => every.filter((c) => c.flag.includes(f)).length), [9, 6]);
  assert.deepEqual([at(3, 'AK', 'L').control, at(3, 'AK', 'L').note], ['', 'not_organised_on_the_start_day']); assert.equal(at(4, 'MN', 'L').control, ''); assert.equal(at(4, 'NE', 'U').seats, 49);
});

test('kongresszusi vezetők: a poszt kamarájában ülnek, és egyeznek a csomag vezetői történetével', () => {
  const posts = new Map(D.fedLeadPosts().map((p) => [p.key, p.ch])), extra: string[] = [];
  for (const [i, day] of DAYS.entries()) {
    const L = histLeaders(day); assert.equal(L.length, [28, 29, 34, 34, 36][i]);
    for (const l of L) {
      const w = `${iso(day)} ${l.key}`; assert.ok(l.gi >= 0, w); assert.ok(l.sinceIso === '' ? l.gradeSince === 'u' && l.since === null : l.sinceIso <= iso(day).slice(0, l.sinceIso.length), w); assert.ok(l.since === null || (l.since <= day && iso(l.since) === l.sinceIso), w);
      assert.ok(l.src.length > 0 && l.src.every((s) => histSource(s)), w); assert.ok(!/realised|_to\b|dates_from/.test(l.flag), w);
      if (l.key === 'pos') { assert.equal(D.fedVicePresidentOn(day)?.row, l.gi); continue; }
      const t = D.fedSeatsOn(day).find((x) => x.row === l.gi); assert.ok(t, w); assert.equal(t.ch, l.key === 'dscc' ? 'S' : posts.get(l.key), w); assert.equal(D.fedTermParty(t, day).party, l.party, w);
      const cur = D.fedLeaderOn(l.key, day); if (cur >= 0 && cur !== l.gi) extra.push(`${iso(day)} ${l.key}`);
    }
    for (const k of ['spk', 'hmaj', 'hmin', 'smaj', 'smin', 'ppt', 'dscc']) assert.equal(L.filter((l) => l.key === k).length, 1, `${iso(day)} ${k}`);
  }
  for (const x of extra) assert.ok(['2025-01-21 sdcv', '2025-01-21 sdds'].includes(x), 'a poszt másik betöltője: ' + x);
  const who = (d: number, k: string): string => D.realKey(histLeaders(DAYS[d]).find((l) => l.key === k)!.gi);
  assert.deepEqual([who(0, 'spk'), who(1, 'spk'), who(2, 'spk'), who(3, 'spk'), who(4, 'spk')], ['H000323', 'P000197', 'R000570', 'P000197', 'J000299']);
  assert.deepEqual([who(0, 'smaj'), who(1, 'smaj'), who(2, 'smaj'), who(3, 'smaj'), who(4, 'smaj')], ['L000447', 'R000146', 'M000355', 'S000148', 'T000250']);
});

test('kormány a kezdőnapokon: állapotok és a megerősített miniszterek', () => {
  const rank = new Map(D.fedCabPosts().map((p) => [p.code, p.rank]));
  for (const [i, day] of DAYS.entries()) {
    const C = histCabinet(day); assert.equal(C.length, 22); assert.equal(new Set(C.map((c) => c.post)).size, 22); const conf: string[] = [];
    for (const c of C) {
      const w = `${iso(day)} ${c.post}`; assert.ok(rank.has(c.post) && ['in', 'cont', 'vac', 'none'].includes(c.status), w); assert.ok(c.src.length && c.src.every((s) => histSource(s)), w);
      if (c.status === 'vac' || c.status === 'none') assert.deepEqual([c.gi, c.since, c.confirmed], [-1, null, null], w);
      else { assert.ok(c.since !== null && c.since <= day && (c.confirmed === null || c.confirmed <= day), w); assert.equal(c.gi < 0, c.flag.split(';').includes('not_in_pack'), `${w}: csak a jelölt sor lehet személy nélkül`); }
      if (c.status === 'in' && c.confirmed !== null && rank.get(c.post)! > 0) conf.push(`${c.post} ${c.gi} ${c.confirmed}`);
    }
    assert.equal(conf.length, [7, 7, 2, 0, 1][i]); assert.deepEqual(conf.sort(), (D.fedLastConfirmedOn(day) ?? []).filter((x) => x.confirmed !== null && !x.holdover && x.row >= 0).map((x) => `${x.post.code} ${x.row} ${x.confirmed}`).sort());
  }
  assert.deepEqual(histCabinet(DAYS[0]).filter((c) => c.status === 'none').map((c) => c.post).sort(), ['DHS', 'DNI']); assert.ok(DAYS.slice(1).every((d) => histCabinet(d).every((c) => c.status !== 'none')));
});

test('függő tények: a döntés megelőzi a kezdőnapot, utólagos nap nincs', () => {
  const all = DAYS.flatMap((day) => histPending(day).map((p) => ({ ...p, day }))); assert.equal(all.length, 44); const eff = (k: string): string[] => all.filter((p) => p.key === k).map((p) => p.effectiveIso);
  for (const p of all) {
    const w = `${iso(p.day)} ${p.key} ${p.stage}`, d0 = iso(p.day);
    if (p.flag.includes('published_after_start')) assert.equal(`${d0} ${p.census}`, '2021-01-21 2020'); else assert.ok(p.decidedIso <= d0.slice(0, p.decidedIso.length || 1), `${w}: a döntés a kezdőnapon ismert`);
    assert.ok(p.decidedIso || p.flag.includes('decided_u') || p.kind === 'contested_election', w); assert.ok(p.effectiveIso ? p.effectiveIso > d0.slice(0, p.effectiveIso.length) : p.flag.includes('effective_u') || p.kind === 'contested_election', w);
    assert.equal(p.decided === null, p.decidedIso.length < 10); assert.equal(p.effective === null, p.effectiveIso.length < 10); for (const x of [p.oath, p.appointed, p.election]) assert.ok(x === null || x <= p.day, w);
    assert.ok(p.src.length && p.src.every((s) => histSource(s)), w); assert.ok(p.st === -1 ? p.key === 'US' : D.stIdx(p.kind === 'state_rule' ? p.key.slice(0, 2) : p.key.slice(2, 4)) === p.st, w);
    // kinevezett szenátornál sem a későbbi választás napja, sem annak hiánya nem szerepel (az a jelölt későbbi indulásától függne)
    if (['appointed_senator', 'announced_departure', 'senate_appointment'].includes(p.kind)) { assert.ok(p.gi >= 0 && p.effective === null && p.flag.includes('effective_u'), w); assert.equal(holder(p.key, p.day), p.kind === 'senate_appointment' ? -1 : p.gi, w); }
    if (['house_special', 'contested_election'].includes(p.kind)) assert.equal(holder(p.key, p.day), -1, w); if (p.kind === 'contested_election') assert.ok(p.flag.includes('undecided_on_start') && p.effectiveIso === '' && p.gi === -1, w);
    if (p.kind === 'state_rule') { assert.ok(D.ruleKeyDef(p.st, p.rule), w); assert.equal(p.value === null, p.key === 'LA:prim.type.house', w); }
  }
  // az egyetlen sor, amelynek döntése a kezdőnap utáni; a fejléc megjegyzése is megnevezi
  assert.deepEqual(all.filter((p) => p.decided !== null && p.decided > p.day).map((p) => [p.kind, p.census, p.decidedIso, p.flag.includes('published_after_start')]), [['apportionment', 2020, '2021-04-26', true]]); assert.match(historyMeta().notes[0], /2021-04-26.*published_after_start/);
  assert.deepEqual(eff('US'), ['2003-01-03', '2023-01-03']); assert.deepEqual(eff('H:IL-5').sort(), ['2009-03-03', '2009-04-07']); assert.deepEqual(eff('H:CA-32'), ['', '']); assert.deepEqual([eff('AK:avr'), eff('CA:avr'), eff('WV:avr'), eff('MS:gen.runoff')].flat(), ['', '', '', '']);
  assert.deepEqual([eff('ME:rcv'), eff('NY:avr'), eff('LA:prim.type.house')].flat(), ['2018', '2023', '2026']); const ri = all.filter((p) => p.key.startsWith('RI:')); assert.deepEqual(ri.map((p) => [p.rule, p.before, p.value]).sort(), [['leg.l.seats', 100, 75], ['leg.u.seats', 50, 38]]);
  // a kezdőnap utáni ismeretre utaló jelző nem maradhat a fájl adatrészében
  const { meta: _m, src: _s, ...rest } = JSON.parse(file) as Record<string, unknown>; assert.doesNotMatch(JSON.stringify(rest), /realised|first_election_in_pack|page_lists|later_rule|first_holder|before_2009|set_after_start|conflict_to|pack_change/);
});

test('szövetségi helyek: betöltetlenek és a pártösszegek a hivatalos számokkal', () => {
  // [képviselőház D, R, I; szenátus D, R, I]: a Clerk és a Szenátus nyitó összesítése a dokumentált kiigazításokkal (2009: két szenátori, 2021 és 2025: egy-egy képviselői hely megüresedése)
  const want = [[211, 221, 2, 50, 50, 0], [256, 178, 0, 54, 41, 2], [194, 241, 0, 46, 52, 2], [221, 211, 0, 48, 50, 2], [215, 218, 0, 45, 53, 2]];
  for (const [i, day] of DAYS.entries()) {
    const T = D.fedSeatsOn(day).filter((t) => t.ch === 'S' || D.stInfo(t.st).kind === 'state'), n = (ch: string, p: string): number => T.filter((t) => t.ch === ch && D.fedTermParty(t, day).party === p).length;
    assert.deepEqual([n('H', 'D'), n('H', 'R'), n('H', 'I'), n('S', 'D'), n('S', 'R'), n('S', 'I')], want[i], iso(day));
    const N = histSeatNotes(day), v = N.filter((s) => s.kind === 'vacant'); assert.equal(v.length, 535 - T.length, `${iso(day)}: minden betöltetlen hely szerepel`);
    for (const s of N) { assert.ok(['vacant', 'doubtful'].includes(s.kind) && (s.since === null || s.since <= day), s.key); assert.ok(s.src.length === 0 ? s.flag === 'no_seat' : s.src.every((x) => histSource(x)), s.key); } for (const s of v) { assert.equal(holder(s.key, day), -1, s.key); assert.ok(s.gi >= 0 && s.since !== null, s.key); }
  }
  assert.deepEqual(histSeatNotes(DAYS[1]).filter((s) => s.kind === 'vacant').map((s) => s.key), ['H:IL-5', 'S:CO-3', 'S:MN-2', 'S:NY-1']);
});

test('népesség: tagállamok, megyék, szavazókorúak; egyezés a csomag többi részével', () => {
  const Y = histPopYears(); assert.deepEqual([Y.state[0], Y.state.at(-1), Y.votingAge[0], Y.votingAge.at(-1)], [2000, 2026, 2000, 2025]); assert.ok(histStarts().every((s) => Y.county.includes(s.popYear) && Y.state.includes(s.popYear)));
  for (const y of D.stateEstimateYears()) assert.deepEqual(histStatePop(y), D.stateEstimate(y), 'átfedés: ' + y); assert.deepEqual(histStatePop(2020, 'census'), D.pop2020('st'));
  assert.equal(histStatePop(2000, 'census')[0], 4447100); assert.equal(histStatePop(2000)[0], 4452173); // Alabama, kézzel a forrásból
  const isl = ['AS', 'GU', 'MP', 'VI'].map(D.stIdx);
  for (const y of Y.state) histStatePop(y).forEach((v, st) => assert.equal(Number.isNaN(v), isl.includes(st), `${y} ${st}`)); for (const y of [2000, 2010, 2020]) assert.ok(histStatePop(y, 'census').every((v) => v > 0));
  // az elosztási népesség (tengerentúli állományúakkal) mindig nagyobb a lakónépességnél
  for (const y of [2000, 2010, 2020]) { const a = D.apportionmentPop(y)!, c = histStatePop(y, 'census'); for (let st = 0; st < 51; st++) if (D.stInfo(st).usps !== 'DC') assert.ok(a[st] >= c[st] && a[st] - c[st] < 130000, `${y} ${st}`); }
  for (const y of Y.county) {
    const c = histCountyPop(y), f = histCountyPopFlags(y), g = histCountyPopGrades(y), s = histStatePop(y); assert.equal(c.length, D.counts().cty);
    c.forEach((v, i) => { assert.equal(Number.isNaN(v), f[i] === 'none'); assert.equal(g[i] === 'u', f[i] === 'none'); assert.ok(f[i] === 'none' || (v > 0 && Number.isInteger(v)) || (v === 0 && f[i] === 'census'), `${y} ${i}`); });
    for (let st = 0; st < 56; st++) if (!isl.includes(st)) { const t = D.ctyOfSt(st).reduce((a, i) => a + c[i], 0); if (y < 2020) assert.equal(t, s[st], `${y} ${st}: a megyék összege`); else assert.ok(Math.abs(t / s[st] - 1) < 0.01, `${y} ${st}: eltérő kiadások`); }
  }
  assert.equal(histCountyPop(2000)[D.ctyIdx('01001')], 44021); assert.equal(histCountyPop(2000)[D.ctyIdx('01003')], 141342);
  assert.equal(histCountyPopFlags(2008).filter((f) => f === 'alloc').length, 4); assert.equal(histCountyPopFlags(2008).filter((f) => f === 'none').length, 13);
  for (const y of Y.votingAge) { const v = histVotingAge(y), s = histStatePop(y); for (let st = 0; st < 56; st++) { if (isl.includes(st)) { assert.ok(Number.isNaN(v.pop18[st]) && Number.isNaN(v.total[st])); continue; } const r = v.pop18[st] / v.total[st]; assert.ok(r > 0.6 && r < 0.9, `${y} ${st}`); if (y < 2020) assert.equal(v.total[st], s[st]); } }
  assert.deepEqual([histVotingAge(2000).pop18[0], histVotingAge(2000).total[1]], [3329900, 627963]); assert.equal(histVotingAge(2020, 'census').total[4], D.pop2020('st')[4]);
  assert.throws(() => histStatePop(1999), RangeError); assert.throws(() => histStatePop(2005, 'census'), RangeError); assert.throws(() => histCountyPop(2005), RangeError); assert.throws(() => histVotingAge(2026), RangeError);
});
