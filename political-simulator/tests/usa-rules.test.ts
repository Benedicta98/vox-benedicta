/** Szabályok és törvényes időpontok: kézzel ellenőrzött tagállami értékek, szövetségi naptár 2028–2040, ciklusok, versenyszabályok, szabálymódosítás. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { dayOf, iso, weekday, ymd } from '../src/core/calendar.ts';
import { buildRoot } from '../src/usa/init.ts';
import { setStrict } from '../src/usa/guard.ts';
import * as D from '../src/usa/data.ts';
import { on, run } from '../src/usa/hooks.ts';
import { validate } from '../src/usa/check.ts';
import { KINDS_OF, stOf, USPS } from '../src/usa/office.ts';
import * as R from '../src/usa/rules.ts';

setStrict(true);
const heard: string[] = []; on('rule', 'check', (_w, k) => { heard.push(k); });
function world() { const w = newGame({ seed: 'usa-rules', mode: 'observer', country: 'HUN' }); buildRoot(w); const n = D.seatsByCensus(2020) ?? []; w.us!.st.forEach((u, i) => { u.hs = n[i] ?? 0; }); return w; }
const w = world(), y = (of: string, after = w.day): number => { const d = R.nextRegular(w, of, after); return d ? ymd(d).y : 0; };
const bad = (x: ReturnType<typeof world>): string[] => validate(x).filter((s) => s.startsWith('rules:'));

test('szövetségi időpontok 2028–2040', () => {
  // ismert választási napok (november első hétfőjét követő kedd)
  assert.deepEqual([2026, 2028, 2030, 2032, 2034, 2036, 2038, 2040].map((x) => iso(R.electionDay(x))), ['2026-11-03', '2028-11-07', '2030-11-05', '2032-11-02', '2034-11-07', '2036-11-04', '2038-11-02', '2040-11-06']);
  for (let k = 2027; k <= 2041; k++) { assert.equal(iso(R.congressStart(w, k)), k + '-01-03'); assert.equal(iso(R.inaugurationDay(w, k)), k + '-01-20'); }
  const pres: string[] = [], h: string[] = []; for (let d = w.day; (d = R.nextRegular(w, 'P', d)) < dayOf(2041, 1, 1); ) pres.push(iso(d));
  assert.deepEqual(pres, ['2028-11-07', '2032-11-02', '2036-11-04', '2040-11-06']);
  for (let d = w.day; (d = R.nextRegular(w, 'H:GA-1', d)) < dayOf(2035, 1, 1); ) h.push(iso(d)); assert.deepEqual(h, ['2028-11-07', '2030-11-05', '2032-11-02', '2034-11-07']);
  assert.equal(iso(R.termStart(w, 'P', R.electionDay(2028))), '2029-01-20'); assert.equal(iso(R.termStart(w, 'S:GA-2', R.electionDay(2032))), '2033-01-03');
  // a választás napján a következő rendes választás már a következő cikluské
  assert.equal(y('P', R.electionDay(2028)), 2032); assert.equal(y('P', R.electionDay(2028) - 1), 2028);
});

test('a szenátusi osztályok 33/33/34 arányban, hatévente', () => {
  const by: Record<number, number> = {}; let n = 0;
  USPS.forEach((s) => { for (const c of [1, 2, 3]) { const of = `S:${s}-${c}`; if (R.officeKind(w, of) !== 'el') continue; n++; const a = y(of); by[a] = (by[a] ?? 0) + 1; assert.equal(y(of, R.nextRegular(w, of, w.day)), a + 6); } });
  assert.equal(n, 100); assert.deepEqual(by, { 2028: 34, 2030: 33, 2032: 33 });
  assert.equal(y('S:GA-3'), 2028); assert.equal(y('S:CA-1'), 2030); assert.equal(y('S:TX-2'), 2032);
});

test('kormányzók: két- és négyéves ciklusok, páratlan évek, a 2030-ig soron lévők száma', () => {
  const G = (s: string): number[] => { const a = R.nextRegular(w, 'G:' + s, w.day); return [ymd(a).y, y('G:' + s, a)]; };
  assert.deepEqual(G('NH'), [2028, 2030]); assert.deepEqual(G('VT'), [2028, 2030]); assert.deepEqual(G('NJ'), [2029, 2033]); assert.deepEqual(G('VA'), [2029, 2033]);
  for (const s of ['KY', 'LA', 'MS']) assert.deepEqual(G(s), [2027, 2031]); assert.deepEqual(G('NC'), [2028, 2032]); assert.deepEqual(G('GA'), [2030, 2034]);
  const up: Record<number, number> = {}; for (let i = 0; i < 56; i++) if (D.stInfo(i).kind === 'state') for (let d = w.day; (d = R.nextRegular(w, 'G:' + USPS[i], d)) < dayOf(2031, 1, 1); ) up[ymd(d).y] = (up[ymd(d).y] ?? 0) + 1;
  // 2028: 11 kormányzói hely (köztük New Hampshire és Vermont), 2030: 36
  assert.deepEqual(up, { 2027: 3, 2028: 11, 2029: 2, 2030: 36 });
  assert.equal(R.termLimit(w, 'G:VA'), 1); assert.equal(R.termLimit(w, 'G:GA'), 2); assert.equal(R.termLimit(w, 'G:TX'), 0); assert.equal(R.termLimit(w, 'P'), 2); assert.equal(R.termYears(w, 'G:NH'), 2);
});

test('beiktatások: a dokumentált 2027-es napok, utána ismert alkotmányos rend', () => {
  let n = 0; for (const g of D.governorRows()) if (g.next) { n++; assert.equal(R.termStart(w, 'G:' + USPS[g.st], R.electionDay(2026)), g.next.day, USPS[g.st]); } assert.ok(n >= 30);
  const at = (s: string, e: number): string => iso(R.termStart(w, 'G:' + s, R.electionDay(e)));
  assert.equal(at('KY', 2027), '2027-12-07'); assert.equal(at('KY', 2031), '2031-12-09'); assert.equal(at('LA', 2027), '2028-01-10'); assert.equal(at('MS', 2027), '2028-01-11');
  assert.equal(at('VA', 2029), '2030-01-12'); assert.equal(at('NJ', 2029), '2030-01-15'); assert.equal(at('ND', 2028), '2028-12-15'); assert.equal(at('NC', 2028), '2029-01-01'); assert.equal(at('MI', 2030), '2031-01-01');
  assert.equal(at('TX', 2030), '2031-01-21'); assert.equal(at('PA', 2030), '2031-01-21'); assert.equal(at('PR', 2028), '2029-01-02'); assert.equal(at('NH', 2028), '2029-01-04');
  for (const s of USPS) for (let e = 2027; e < 2060; e++) { const d = R.termStart(w, 'G:' + s, R.electionDay(e)) - R.electionDay(e); assert.ok(d > 0 && d < 90, `${s} ${e}: ${d}`); }
});

test('a törvényhozások kezdőnapja összhangban áll az adatcsomag névsoraival', () => {
  const ci = D.chamberInfo(), e = R.electionDay(2026); let k = 0;
  D.stateChambers().forEach((c, i) => {
    const s = R.termStart(w, `${c.kind === 'U' ? 'SU' : 'SL'}:${USPS[c.st]}-0`, e), early = s < dayOf(2027, 1, 1), r = String(ci[i].roster); assert.ok(s >= e && s < e + 90, USPS[c.st]);
    if (r === 'elected') { k++; assert.ok(early, USPS[c.st] + c.kind); } else if (r === 'outgoing') { k++; assert.ok(!early, USPS[c.st] + c.kind); }
  });
  assert.ok(k > 60, String(k));
});

test('törvényhozások: egykamarás, pártonkívüli, páratlan évek, lépcsőzetes helyek', () => {
  assert.equal(R.stNum(w, stOf('NE'), 'leg.uni'), 1); assert.equal(R.officeKind(w, 'SL:NE-0'), 'none'); assert.equal(R.officeKind(w, 'SU:NE-48'), 'el'); assert.equal(R.officeKind(w, 'SU:NE-49'), 'none');
  assert.equal(R.raceRules(w, 'SU:NE-0').partisan, false); assert.equal(R.raceRules(w, 'SU:NE-0').gen, 'top2');
  for (const s of ['NJ', 'VA']) assert.deepEqual([y(`SL:${s}-0`), y(`SL:${s}-0`, R.electionDay(2027))], [2027, 2029]);
  for (const s of ['LA', 'MS']) assert.deepEqual([y(`SL:${s}-0`), y(`SL:${s}-0`, R.electionDay(2027))], [2027, 2031]);
  const ups = (of: string): number[] => { const o: number[] = []; for (let d = w.day; (d = R.nextRegular(w, of, d)) < dayOf(2044, 1, 1); ) o.push(ymd(d).y); return o; };
  assert.deepEqual(ups('SU:NJ-3'), [2027, 2031, 2033, 2037, 2041, 2043]); assert.deepEqual(ups('SU:MN-0'), [2030, 2032, 2036, 2040, 2042]);
  assert.deepEqual([0, 1, 2].map((i) => ups('SU:IL-' + i).slice(0, 4)), [[2028, 2032, 2034, 2038], [2028, 2032, 2036, 2038], [2030, 2032, 2036, 2040]]);
  assert.deepEqual(ups('SU:TX-0'), [2028, 2032, 2034, 2038, 2042]); assert.deepEqual(ups('SU:CA-1'), [2030, 2034, 2038, 2042]);
  // lépcsőzetes kamarában kétévente a helyek 40–60 százaléka választ, és minden hely négyévente
  for (const c of D.stateChambers()) {
    const s = USPS[c.st], K = c.kind, code = R.stRule(w, c.st, K === 'U' ? 'leg.u.stagger' : 'leg.l.stagger'), n = D.legSeats(c.row).filter((x) => x.voting).length; if (!n) continue;
    const a = Array.from({ length: n }, (_, i) => y(`S${K}:${s}-${i}`)); assert.ok(a.every((v) => v >= 2027 && v <= 2030), s + K);
    if (code === 'h') { const f = a.filter((v) => v === 2028).length / n; assert.ok(f >= 0.4 && f <= 0.6, `${s}${K}: ${f}`); } else if (code !== '244') assert.equal(new Set(a).size, 1, s + K);
  }
  assert.equal(R.termLimit(w, 'SL:CA-0'), 6); assert.equal(R.termLimit(w, 'SU:CA-0'), 3); assert.equal(R.termLimit(w, 'SL:NV-0'), 6); assert.equal(R.termLimit(w, 'SL:TX-0'), 0);
});

test('más tagállami tisztségek: létezés, kiválasztás, eltérő ciklus', () => {
  const k = (of: string): string => R.officeKind(w, of);
  assert.equal(k('LG:ME'), 'none'); assert.equal(k('LG:DC'), 'none'); assert.equal(k('LG:TN'), 'app'); assert.equal(k('LG:TX'), 'el'); assert.equal(k('AG:NJ'), 'app'); assert.equal(k('AG:DC'), 'el'); assert.equal(k('SS:HI'), 'none');
  assert.equal(y('AG:PA'), 2028); assert.equal(y('AG:DE'), 2030); assert.equal(y('AG:VA'), 2029); assert.equal(y('AG:VT'), 2028); assert.equal(y('SS:KY'), 2027); assert.equal(y('AU:MO'), 2030);
  assert.equal(iso(R.nextRegular(w, 'SP:WI', w.day)), '2029-04-03'); assert.equal(R.raceRules(w, 'SP:WI').partisan, false);
  assert.equal(k('D:DC'), 'el'); assert.equal(k('D:GA'), 'none'); assert.equal(y('D:PR'), 2028); assert.equal(R.termYears(w, 'D:PR'), 4); assert.equal(y('D:DC', R.electionDay(2028)), 2030);
  assert.equal(k('S:DC-1'), 'none'); assert.equal(k('H:DC-1'), 'none'); assert.equal(k('H:WY-1'), 'el'); assert.equal(k('H:WY-2'), 'none'); assert.equal(k('J:8'), 'app'); assert.equal(k('J:9'), 'none'); assert.equal(k('C:state'), 'app');
});

test('a verseny szabályai', () => {
  const r = (of: string) => R.raceRules(w, of);
  assert.deepEqual([r('S:AK-2').gen, r('S:AK-2').prim, r('G:AK').gen], ['rcv', 'top4', 'rcv']);
  assert.deepEqual([r('H:ME-2').gen, r('S:ME-2').gen, r('G:ME').gen], ['rcv', 'rcv', 'plur']);
  for (const s of ['CA', 'WA']) for (const o of [`H:${s}-1`, 'G:' + s, `SL:${s}-0`]) assert.deepEqual([r(o).gen, r(o).prim], ['top2', 'top2']);
  for (const o of ['S:GA-2', 'H:GA-1', 'G:GA', 'SL:GA-0']) assert.deepEqual([r(o).gen, r(o).runoffThr, r(o).primRunoff], ['runoff', 50, 50]);
  assert.deepEqual([r('G:LA').gen, r('G:LA').prim, r('G:LA').primRunoff], ['jungle', 'none', 0]); assert.deepEqual([r('H:LA-1').gen, r('H:LA-1').prim, r('H:LA-1').primRunoff], ['plur', 'semi', 50]);
  assert.deepEqual([r('G:MS').gen, r('S:MS-1').gen], ['runoff', 'plur']); assert.equal(r('G:NC').primRunoff, 30); assert.equal(r('G:NY').prim, 'closed'); assert.equal(r('P').partisan, true);
  assert.equal(r('SL:AZ-0').seats, 2); assert.equal(r('SL:WA-0').seats, 1); assert.equal(r('SU:WV-0').seats, 1); assert.equal(r('SL:GA-0').seats, 1);
  const x = world(); R.setRule(x, -1, 'house.sys', 'pr', ['teszt']); assert.deepEqual([R.raceRules(x, 'H:TX-1').gen, R.raceRules(x, 'H:TX-1').seats, R.raceRules(x, 'H:WY-1').seats, R.raceRules(x, 'S:TX-2').gen], ['pr', 5, 1, 'plur']);
  R.setRule(x, -1, 'house.sys', 'rcv', ['teszt']); assert.deepEqual([R.raceRules(x, 'H:GA-1').gen, R.raceRules(x, 'H:GA-1').runoffThr], ['rcv', 0]); R.setRule(x, stOf('OH'), 'leg.sys', 'pr', ['teszt']); assert.equal(R.raceRules(x, 'SL:OH-0').gen, 'pr');
});

test('helyi tisztségek: létezés, ciklus, a dokumentált polgármester-választási év', () => {
  const st = D.countyCols().st; const kinds = { CE: 0, SH: 0, DA: 0, CB: 0 };
  for (let c = 0; c < st.length; c++) for (const k of ['CE', 'SH', 'DA', 'CB'] as const) if (R.officeKind(w, k === 'CB' ? `CB:${c}-1` : `${k}:${c}`) === 'el') { kinds[k]++; const v = y(k === 'CB' ? `CB:${c}-1` : `${k}:${c}`); assert.ok(v >= 2027 && v <= 2034, `${k}:${c} ${v}`); }
  assert.ok(kinds.SH > 2900 && kinds.DA > 2500 && kinds.CB > 2900 && kinds.CE > 123, JSON.stringify(kinds));
  let n = 0; for (const m of D.mayorRows()) if (m.nextElection >= 2027 && m.place >= 0) { n++; assert.equal(y('M:' + m.place), m.nextElection); } assert.ok(n >= 40);
  const [p] = [D.mayorRows()[0].place]; assert.equal(R.termStart(w, 'M:' + p, R.electionDay(2029)), dayOf(2030, 1, 1)); assert.equal(R.termStart(w, 'SH:0', R.electionDay(2030)), R.electionDay(2030));
  // a tanács és az iskolaszék helyeinek fele-fele kétévente
  assert.equal(Math.abs(y('SB:0-0') - y('SB:0-1')), 2); assert.equal(Math.abs(y(`CC:${p}-0`) - y(`CC:${p}-1`)), 2);
});

test('nextRegular: minden tisztségfajtára, minden egységben determinisztikus, a megadott nap utáni, és csak a választott tisztségeknél nem 0', () => {
  const list: string[] = ['P', 'VP', 'C:state', 'J:0'];
  USPS.forEach((s) => { list.push(`H:${s}-1`, 'D:' + s, `SU:${s}-0`, `SU:${s}-1`, `SL:${s}-0`); for (const c of [1, 2, 3]) list.push(`S:${s}-${c}`); for (const k of ['G', 'LG', 'AG', 'SS', 'TR', 'AU', 'SP']) list.push(k + ':' + s); });
  for (const i of [0, 40, 900, 2500]) list.push('CE:' + i, 'SH:' + i, 'DA:' + i, `CB:${i}-2`, 'M:' + i, `CC:${i}-3`); list.push('SB:0-1', 'SB:800-0');
  assert.equal(new Set(list.map((x) => x.split(':')[0])).size, KINDS_OF.length);
  const other = world(), t0 = dayOf(2031, 3, 1);
  for (const key of list) {
    const of = key;
    const k = R.officeKind(w, of), d = R.nextRegular(w, of, t0); assert.equal(d > 0, k === 'el', of); assert.equal(R.nextRegular(other, of, t0), d);
    if (k !== 'el') continue;
    assert.ok(d > t0 && d <= t0 + 9 * 366, of); assert.equal(R.nextRegular(w, of, d - 1), d); assert.ok(R.termStart(w, of, d) >= d && R.termStart(w, of, d) < d + 100, of); assert.ok(R.termYears(w, of) > 0, of);
    const g = R.nextRegular(w, of, d); assert.ok(g - d < R.termYears(w, of) * 366 + 10, of); assert.ok([2, 6].includes(weekday(d)), of);
  }
});

test('ruleInfo: dokumentált, nem igazolt, modellfeltevés és szimulált érték', () => {
  const g = R.ruleInfo(w, stOf('NH'), 'gov.term'); assert.deepEqual([g.v, g.src, g.grade], [2, 'doc', D.ruleCell(stOf('NH'), 'gov.term')!.grade]); assert.ok(g.sid?.startsWith('rules:')); assert.equal(R.ruleInfo(w, -1, 'house.term').grade, 'o');
  assert.deepEqual(R.ruleInfo(w, stOf('OH'), 'muni.time'), { v: 'o', src: 'est', grade: 'u' }); assert.deepEqual(R.ruleInfo(w, stOf('OH'), 'fusion'), { v: 0, src: 'est', grade: 'u' });
  assert.equal(R.ruleInfo(w, stOf('GU'), 'prim.type').src, 'est'); assert.equal(R.ruleInfo(w, -1, 'cloture.leg').v, '3/5'); assert.equal(R.ruleInfo(w, -1, 'scotus.quorum').grade, 'u');
  for (const k of [...D.stRuleKeys(), ...Object.keys(R.SIM_RULES).filter((x) => (R.SIM_RULES as Record<string, { lv: string }>)[x].lv === 'S')]) for (let i = 0; i < 56; i++) { const x = R.ruleInfo(w, i, k as R.StKey); assert.ok(x.v !== undefined && x.v !== null, k); if (x.src === 'doc') { assert.notEqual(x.grade, 'u'); assert.ok(R.ruleOk(i, k, x.v), `${USPS[i]} ${k} ${x.v}`); } assert.ok(R.ruleLabelOf(i, k as R.StKey, x.v).hu); }
  for (const k of D.fedRuleKeys()) assert.ok(R.ruleOk(-1, k, R.fedRule(w, k)), k);
});

test('setRule: érték, forrás, napló, értesítés, visszaállás, érvénytelen értékek', () => {
  const x = world(), ga = stOf('GA'), u = x.us!.st[ga]; heard.length = 0; const vv = x.us!.vv, before = JSON.stringify(u.ru);
  R.setRule(x, ga, 'rcv', 's', ['a kezdeményezés 54,0%-ot kapott'], { lock: dayOf(2040, 1, 1) });
  assert.equal(R.stRule(x, ga, 'rcv'), 's'); assert.equal(R.raceRules(x, 'G:GA').gen, 'rcv'); assert.deepEqual(R.ruleInfo(x, ga, 'rcv'), { v: 's', src: 'sim', grade: 'd', day: x.day });
  assert.deepEqual(heard, [ga + ':rcv']); assert.equal(x.us!.vv, vv + 1); assert.equal(u.lock?.rcv, dayOf(2040, 1, 1)); assert.deepEqual(bad(x), []);
  const e = x.us!.log.e.at(-1)!; assert.deepEqual([e.k, e.lv, e.u, e.src], ['st.rule', 'S', 'GA', 'sim']);
  R.setRule(x, ga, 'rcv', 's', ['ugyanaz']); assert.equal(heard.length, 1);
  R.setRule(x, ga, 'rcv', '0', ['visszavonás'], { quiet: 1 }); assert.equal(JSON.stringify(u.ru), before); assert.equal(u.lock, undefined); assert.deepEqual(x.us!.x?.rules, {}); assert.equal(R.ruleInfo(x, ga, 'rcv').src, 'doc'); assert.equal(heard.length, 2);
  R.setRule(x, -1, 'cong.limit.h', 6, ['alkotmánymódosítás'], { src: 'user' }); assert.equal(R.termLimit(x, 'H:GA-1'), 6); assert.equal(x.us!.log.e.at(-1)!.k, 'reform'); assert.equal(heard.at(-1), '-1:cong.limit.h');
  R.setRule(x, stOf('NH'), 'gov.term', 4, ['alkotmánymódosítás']); assert.deepEqual([2028, 2030].map((q) => ymd(R.nextRegular(x, 'G:NH', dayOf(q, 1, 1))).y), [2030, 2030]);
  for (const [s, k, v] of [[ga, 'rcv', 'q'], [ga, 'gov.term', 0], [ga, 'gov.term', NaN], [ga, 'recall', 2], [ga, 'access', 1.5], [ga, 'cong.limit.h', 1], [-1, 'rcv', 's'], [-1, 'ec.mode', 'xx'], [-1, 'cong.start', '13-40'], [99, 'rcv', 's'], [ga, 'nincs', 1]] as [number, string, number | string][]) { assert.equal(R.ruleOk(s, k, v), false, k); assert.throws(() => R.setRule(x, s, k as R.StKey, v, ['x'])); }
  assert.deepEqual(bad(x), []); assert.ok(!JSON.stringify(x.us).includes('null'));
  // betöltéskor az ismeretlen kulcsok kiesnek
  u.ru['regi.kulcs'] = 1; u.lock = { 'regi.kulcs': 5 }; assert.ok(bad(x).length > 0); run('load', x); assert.deepEqual(bad(x), []);
});
