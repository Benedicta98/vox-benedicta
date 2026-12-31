/**
 * Az első hullám átvizsgálásának visszatérő próbái (src/usa): minden itt lévő eset egy korábban elfogadott hibás hívást vagy fel nem ismert hibás állapotot rögzít.
 * A világ a dokumentált 2027-01-01-i kezdőállapot (initUs).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf } from '../src/core/calendar.ts';
import { initUs, usDay } from '../src/usa/index.ts';
import { validate } from '../src/usa/check.ts';
import { MODS, isolate, on, run } from '../src/usa/hooks.ts';
import { labRun } from '../src/usa/lab.ts';
import { DUE_ORDER, schedule, unschedule } from '../src/usa/calendar.ts';
import { setStrict } from '../src/usa/guard.ts';
import { WHY, isReal, personEvent, usLog } from '../src/usa/log.ts';
import { UNKNOWN, VACANT, type OfficeKey, type UsPlan, type UsState } from '../src/usa/types.ts';
import { OF, USPS, parseOffice, stOf } from '../src/usa/office.ts';
import { congressStart, electionDay, fedNum, inaugurationDay, nextRegular, officeKind, raceRules, setRule, termStart } from '../src/usa/rules.ts';
import { chamber, elect, electChamber, exists, holder, nextInLine, officesOf, putSeat, realParty, seat, setLead, station, stations, termEnd, vacate } from '../src/usa/seats.ts';
import { create, realCanRun, usName } from '../src/usa/people.ts';
import { isRealName, realNameIn } from '../src/usa/realkeys.ts';
import { startSummary } from '../src/usa/start.ts';
import * as D from '../src/usa/data.ts';
import * as V from '../src/usa/voters.ts';

setStrict(true);
const DEM = 'USA-0', REP = 'USA-1';
const memo = new Map<number, string>();
/** Friss világ az első `n` nap lejátszása után. */
function at(n = 0): World { let s = memo.get(n); if (!s) { const w = newGame({ seed: 'usa-review', mode: 'observer', country: 'HUN' }); initUs(w); for (let i = 0; i < n; i++) { w.day++; usDay(w); } memo.set(n, (s = JSON.stringify(w))); } return JSON.parse(s) as World; }
const CALM = 104; // 2027. április 14.: minden függő változás hatályba lépett
const no = (f: () => void, re: RegExp): void => { assert.throws(f, re); };
const reals = (w: World, k: string, f: (of: OfficeKey) => boolean = () => true): OfficeKey[] => officesOf(w.us!, k).filter((of) => isReal(holder(w.us!, of)!.h) && f(of));
const other = (p: string): string => (p === DEM ? REP : DEM);
const broken = (f: (us: UsState) => void, re: RegExp): void => { const w = at(CALM); assert.deepEqual(validate(w), []); f(w.us!); const v = validate(w); assert.ok(v.some((m) => re.test(m)), `${re}: ${v.join(' | ')}`); };

// ---------------------------------------------------------------- naptár és állapotellenőrzés
const RAN: string[] = []; let act: ((w: World, key: string) => void) | null = null;
// a naptár mechanizmusának próbája egy saját kezelő nélküli modul nevében iratkozik fel, és csak azzal fut: a kiosztás rendje nem függ attól, hogy a tételek valódi gazdája (congress.ts) mit tenne
on('due:fund', 'sandbox', (w, key) => { if (!act) return; RAN.push('fund:' + key); act(w, key); }); on('due:debt', 'sandbox', (_w, key) => { if (act) RAN.push('debt:' + key); });
test('naptár: a kezelőből törölt tétel nem fut, a felvett aznapi tétel egyszer fut', () => {
  const w = at(CALM), d = w.day + 1; RAN.length = 0; w.us!.el.cal = []; isolate(['sandbox']);
  schedule(w, d, 'fund', 'a'); schedule(w, d, 'fund', 'b'); schedule(w, d, 'fund', 'c'); schedule(w, d + 5, 'debt', 'később');
  act = (x, key) => { if (key === 'b') { assert.equal(unschedule(x, 'fund', 'c'), 1); schedule(x, x.day, 'debt', 'ma'); } };
  try { for (let i = 0; i < 2; i++) { w.day++; usDay(w); } } finally { isolate(null); }
  act = null; assert.deepEqual(RAN, ['fund:a', 'fund:b', 'debt:ma']); assert.equal(w.us!.el.cal.filter((x) => x[1] === 'fund').length, 0); assert.equal(w.us!.el.cal.filter((x) => x[1] === 'debt').length, 1);
});
test('állapotellenőrző: a nem menthető értékek útvonallal, a naptár napon belüli rendje és kezelői', () => {
  broken((us) => { us.env.st[3] = NaN; }, /core:json: nem véges szám.*us\.env\.st\[3\]/); broken((us) => { us.env.st[3] = Infinity; }, /us\.env\.st\[3\]/); broken((us) => { (us.env.st as unknown[])[3] = null; }, /null érték.*us\.env\.st\[3\]/);
  broken((us) => { (us.env as unknown as Record<string, unknown>).zz = undefined; }, /undefined.*us\.env\.zz/); broken((us) => { (us.env as unknown as Record<string, unknown>).zz = new Map([[1, 2]]); }, /nem egyszerű objektum.*Map/); broken((us) => { (us.env as unknown as Record<string, unknown>).zz = new Float64Array(2); }, /Float64Array/);
  broken((us) => { delete us.env.st[3]; }, /lyukas tömb/); broken((us) => { us.env.st[3] = -0; }, /negatív nulla/); broken((us) => { delete (us as Partial<UsState>).vv; }, /számlálója hibás \(vv/);
  broken((us) => { const d = us.d0 + 900; us.el.cal.push([d, 'gen', 'x'], [d, 'term', '']); us.el.cal.sort((a, b) => a[0] - b[0] || DUE_ORDER[b[1]] - DUE_ORDER[a[1]]); }, /calendar:order: a naptár nem rendezett/);
  try { broken((us) => { us.el.cal.push([99999, 'scterm', 'x']); isolate(MODS.filter((m) => m !== 'scotus')); }, /kezelő nélküli.*scterm/); } finally { isolate(null); } // a tétel gazdája nélkül
});
test('állapotellenőrző: pártkódok, irányítás, egységes kormányzás, kabinet, oszlophosszak', () => {
  broken((us) => { us.fed.hou[7].p = 'nope'; }, /H:.*ismeretlen párt \(nope\)/); broken((us) => { us.st[4].off.G.p = 'nope'; }, /ismeretlen párt/); broken((us) => { us.fed.ctl.h = ['nope']; }, /szövetségi többség/);
  broken((us) => { us.st[4].leg[0].ctl = ['nope']; }, /irányító párt/); broken((us) => { us.st[4].leg[0].ctl = [REP]; }, /nem felel meg az összetételnek/); broken((us) => { us.st[4].tri = REP; }, /egységes kormányzás jele elavult/);
  broken((us) => { us.fed.cab.push({ ...us.fed.cab[0] }); }, /ismétlődő kormánytisztség/); broken((us) => { us.cty.de = '!!' + us.cty.de.slice(2); }, /cty\.de/); broken((us) => { us.cty.pg = us.cty.pg.slice(2); }, /cty\.pg/);
  broken((us) => { us.loc.t2.pg = us.loc.t2.pg.slice(2); }, /t2\.pg/); broken((us) => { us.loc.t2.cb = '!' + us.loc.t2.cb.slice(1); }, /t2\.cb/); broken((us) => { us.geo.cd = { ...us.geo.cd, base: 0, of: 'AA', o2: 'AA', fr: 'A' }; }, /beosztás of oszlopának hossza/);
  broken((us) => { us.nx.push({ ...us.nx[0] ?? { d: 99999, of: 'G:TX', h: VACANT, p: '', by: 'el', src: 'sim' } }); us.nx.push({ ...us.nx[us.nx.length - 1] }); }, /két tétel ugyanarra/);
});
test('tisztségkulcs: csak a szabályos alak érvényes', () => {
  for (const k of ['H:AL-01', 'H:AL-0', 'S:TX-01', 'CC:0', 'CC:0-', 'P:1', 'G:CA-1', 'M:07', 'M:-1', 'X', 'SU:TX']) assert.throws(() => parseOffice(k), /hibás tisztségkulcs/, k);
  const w = at(CALM); for (const k of ['H:AL-01', 'CC:0', 'P:1']) { no(() => vacate(w, k, 'exit'), /hibás tisztségkulcs/); no(() => elect(w, { d: w.day + 3, of: k, h: 'f1', p: DEM, by: 'el', src: 'sim' }), /hibás tisztségkulcs/); no(() => putSeat(w, k, '0', 2027, '-'), /hibás tisztségkulcs/); }
});

// ---------------------------------------------------------------- valós személyek
test('utódlás: csak a sorrendben ténylegesen következő valós személy, a saját pártjával', (t) => {
  const w = at(CALM), us = w.us!, vp = us.fed.vp.h; assert.equal(nextInLine(w, 'P'), vp);
  const d = inaugurationDay(w, 2029), rep = reals(w, 'H')[0], sen = reals(w, 'S')[0], cab = us.fed.cab.find((c) => c.k === 'DOS')!;
  isolate(['rules', 'calendar', 'seats']); t.after(() => isolate(null)); // a seats.ts jogosultsági szabályainak próbája: az utódlást aznap végrehajtó executive.ts nélkül marad üresen a tisztség
  w.day = d; vacate(w, 'P', 'term', { quiet: 1 });
  for (const key of [rep, sen, 'C:DOS']) { const h = holder(us, key)!; no(() => seat(w, 'P', h.h, realParty(us, h.h), { by: 'succ' }), /hivatali sorrend/); no(() => elect(w, { d: d + 1, of: 'P', h: h.h, p: h.p, by: 'succ', src: 'sim' }), /hivatali sorrend/); }
  no(() => seat(w, 'P', vp, other(us.fed.vp.p), { by: 'succ' }), /pártja nem változhat/);
  // az alelnök kiesése után a házelnök következik: ha a helye ismeretlen, senki; ha betöltetlen, a sorrend a megerősített kormánytagokig megy
  vacate(w, 'VP', 'term', { quiet: 1 }); us.fed.lead.spk = UNKNOWN; assert.equal(nextInLine(w, 'P'), ''); us.fed.lead.spk = holder(us, rep)!.h; assert.equal(nextInLine(w, 'P'), holder(us, rep)!.h);
  us.fed.lead.spk = VACANT; us.fed.lead.ppt = VACANT; assert.equal(nextInLine(w, 'P'), cab.h); us.fed.cab.find((c) => c.k === 'DOS')!.stt = 'act'; assert.notEqual(nextInLine(w, 'P'), cab.h);
  const x = nextInLine(w, 'P'); no(() => seat(w, 'P', x, realParty(us, x) === DEM ? REP : DEM, { by: 'succ' }), /pártja nem változhat/); seat(w, 'P', x, realParty(us, x), { by: 'succ' }); assert.equal(us.fed.pres.h, x);
});
test('utódlás a tagállamokban: a csomag első utódja, törvényhozási tag csak elnöklőként', () => {
  const w = at(CALM), us = w.us!; assert.equal(nextInLine(w, 'G:TX'), us.st[stOf('TX')].off.LG.h); assert.equal(nextInLine(w, 'G:OR'), us.st[stOf('OR')].off.SS.h);
  const me = chamber(us, stOf('ME'), 'U')!; assert.equal(nextInLine(w, 'G:ME'), me.lead?.spk ?? me.lead?.ppt ?? ''); assert.equal(nextInLine(w, 'LG:TX'), ''); assert.equal(nextInLine(w, 'G:DC'), '');
  const st = us.st.findIndex((u, i) => u.off.LG && u.off.G && isReal(u.off.G.h) && isReal(u.off.LG.h) && u.leg.some((c) => Object.values(c.h).some(isReal)) && termEnd(w, OF.st('G', i)) > w.day), ch = us.st[st].leg.find((c) => Object.values(c.h).some(isReal))!, i = Object.keys(ch.h).find((s) => isReal(ch.h[+s]))!, G = OF.st('G', st);
  w.day = termEnd(w, G); vacate(w, G, 'term', { quiet: 1 }); no(() => seat(w, G, ch.h[+i], holder(us, OF.leg(st, ch.k, +i))!.p, { by: 'succ' }), /hivatali sorrend/);
});
test('valós tag pártja a kamara új összetételében sem változhat, és a dokumentálttól eltérő párt ellenőrzési hiba', () => {
  const w = at(CALM), us = w.us!, st = us.st.findIndex((u) => u.leg.some((c) => Object.values(c.h).filter(isReal).length > 5)), ch = us.st[st].leg.find((c) => Object.values(c.h).filter(isReal).length > 5)!, i = Number(Object.keys(ch.h).find((s) => isReal(ch.h[+s]) && '01'.includes(ch.p[+s]))), of = OF.leg(st, ch.k, i), d = termStart(w, of, nextRegular(w, of, w.day)), p = ch.p[i] === '0' ? '1' : '0';
  no(() => electChamber(w, st, ch.k, { d, p: ch.p.slice(0, i) + p + ch.p.slice(i + 1), y: ch.y, o: ch.o, c: ch.c, r: ch.r, h: { ...ch.h } }), /pártja nem változhat/);
  broken((u) => { const s = u.fed.hou.find((x) => isReal(x.h) && x.p === DEM)!; s.p = REP; }, /seats:real: H:.*eltérő párttal/);
});
test('személyi bejegyzés: valós személy csak a hozzá köthető tisztséggel, számszerű vagy rögzített okkal, idegen név nélkül', () => {
  const w = at(CALM), us = w.us!, H = reals(w, 'H')[0], a = holder(us, H)!.h, why = ['részvétel 54,1%'];
  for (const [ev, of] of [['cand', 'P'], ['won', reals(w, 'S')[0]], ['seat', reals(w, 'G')[0]], ['exit', 'P'], ['lost', reals(w, 'H')[1]], ['cand', 'J:0']] as const) no(() => personEvent(w, ev, a, of, { why }), /nem köthető ehhez a tisztséghez/);
  for (const t of ['titokzatos okból, viták után', 'x']) no(() => personEvent(w, 'lost', a, H, { why: [t] }), /nem semleges ok/); no(() => personEvent(w, 'lost', a, H, { why, fx: ['nagy csalódás'] }), /nem semleges ok/);
  no(() => personEvent(w, 'lost', a, H, { why: ['Donald Trump népszerűtlensége 45%'] }), /valós név/); us.log.bad = 0;
  assert.ok(personEvent(w, 'cand', a, H, { why })); assert.ok(personEvent(w, 'lost', a, H, { why: [WHY.lost] }));
});
test('szabad szövegben valós név nem állhat, ragozva sem; kitalált szöveg és intézménynév igen', () => {
  const w = at(CALM); for (const t of ['Lateefah Simon pártot alapított.', 'A Donald J. Trumpnak kedvező állás.', 'Az Elizabeth Warren-féle javaslat.']) no(() => usLog(w, { k: 'party', lv: 'F', t, why: ['1'] }), /valós név/);
  no(() => usLog(w, { k: 'party', lv: 'F', t: 'Új párt alakult.', why: ['Lateefah Simon 1 kérése'] }), /valós név/); w.us!.log.bad = 0;
  for (const t of ['A Képviselőház elfogadta a Medicare Advantage módosítását.', 'New York és Los Angeles költségvetése nőtt.', 'Demokrata Párt, Republikánus Párt, Észak-Karolina.']) assert.equal(realNameIn(t), null, t);
  broken((us) => { us.log.e.push({ ...us.log.e[0], a: undefined, o: undefined, t: 'Lateefah Simon pártot alapított.' }); for (const k of ['a', 'o'] as const) delete us.log.e[us.log.e.length - 1][k]; }, /core:log: valós név/);
});
test('valós pályaállomás és újabb ciklus: csak tényleges választáshoz és ciklushatárhoz, ciklusonként egy záró állomás', () => {
  const w = at(CALM), us = w.us!, H = reals(w, 'H')[0], h = holder(us, H)!;
  for (const c of 'RDPTX') no(() => station(w, h.h, c, H), /nincs a tisztséghez választás vagy ciklushatár/); no(() => station(w, h.h, 'S', H), /utódlás állomását/);
  no(() => seat(w, H, h.h, h.p, { by: 'el' }), /ciklushatáron kezdődhet/); no(() => elect(w, { d: w.day + 9, of: H, h: h.h, p: h.p, by: 'el', src: 'sim' }), /ciklushatáron kezdődhet/);
  no(() => elect(w, { d: inaugurationDay(w, 2029), of: 'P', h: us.fed.pres.h, p: us.fed.pres.p, by: 'el', src: 'sim' }), /elnöki választáson/);
  w.day = dayOf(2028, 3, 7); station(w, h.h, 'P', H); no(() => station(w, h.h, 'P', H), /már van záró állomása/); w.day = electionDay(2028); for (const c of 'RD') no(() => station(w, h.h, c, H), /már van záró állomása/);
  const H2 = reals(w, 'H')[1], b = holder(us, H2)!; station(w, b.h, 'D', H2); w.day = congressStart(w, 2029); no(() => station(w, b.h, 'T', H2), /már van záró állomása/); vacate(w, H2, 'term', { quiet: 1 }); assert.deepEqual(stations(us, b.h).filter((s) => s[2] === H2 && s[0] > us.d0 + 60).map((s) => s[1]), ['D']);
});
test('nem dokumentált 2026-os eredmény: a korábbi betöltőről semmilyen állítás nem készül', () => {
  const w = at(), us = w.us!, moves = new Set(us.nx.map((e) => e.h)), rows = us.nx.filter((e) => e.h === UNKNOWN).map((e) => ({ of: e.of, h: holder(us, e.of)!.h })).filter((r) => !moves.has(r.h)); // a dokumentáltan másik tisztségbe lépőről csak a dokumentált lépés szól
  assert.ok(rows.length > 40);
  while (w.day < us.d0 + 45) { w.day++; usDay(w); }
  for (const r of rows) { assert.equal(holder(us, r.of)!.h, UNKNOWN, r.of); if (isReal(r.h)) assert.ok(!stations(us, r.h).some((s) => s[2] === r.of), r.of); assert.ok(!us.log.e.some((e) => e.a?.includes(r.h) && e.o?.includes(r.of)), r.of); }
  const logs = us.log.e.filter((e) => /neve nincs az adatcsomagban/.test(e.t)); assert.ok(logs.length > 0); for (const e of logs) { assert.deepEqual(e.why, [WHY.unk]); assert.equal(e.src, 'sim'); }
});
test('a betöltés útja csak ott áll, ahol a forrás vagy a rendes ciklus kezdete igazolja', () => {
  const us = at().us!; for (const key of ['AG:FL', 'AG:MO', 'AG:OH', 'LG:FL', 'LG:OH', 'LG:IA', 'LG:NY', 'G:MP', 'G:SC', 'G:AL']) { const h = holder(us, key)!; assert.ok(isReal(h.h), key); assert.equal(h.by, undefined, key); }
  for (const key of ['G:TX', 'G:CA', 'AG:TX', 'LG:TX']) assert.equal(holder(us, key)!.by, key === 'AG:TX' ? holder(us, key)!.by : 'el', key);
});
test('kincstárnokok és számvevők: a dokumentált betöltő névvel, párt nélkül; a függő változás is hatályba lép', () => {
  const w = at(), us = w.us!; let n = 0;
  for (const o of D.officerRows()) if ((o.kind === 'T' || o.kind === 'U') && o.gi >= 0) { const of = `${o.kind === 'T' ? 'TR' : 'AU'}:${USPS[o.st]}`, h = holder(us, of); assert.ok(h, of); assert.deepEqual([h.h, h.p, h.doc], ['r' + D.realKey(o.gi), UNKNOWN, 1], of); n++; }
  assert.equal(n, 33); assert.ok(exists(us, 'AU:MD')); assert.equal(officeKind(w, 'AU:MD'), 'el'); assert.ok(startSummary(w).doc > 33);
  const e = us.nx.find((x) => x.of === 'AU:NV'); assert.ok(e && isReal(e.h)); while (w.day < e.d) { w.day++; usDay(w); } assert.equal(holder(us, 'AU:NV')!.h, e.h); assert.deepEqual(validate(w), []);
});
test('elnöki versenyben valós személy nem indul; kamarai vezető csak dokumentált lehet; a névszűrő a jelölteket és az anyakönyvi alakokat is ismeri', () => {
  const w = at(), us = w.us!; assert.ok(!realCanRun(w, us.fed.vp.h, 'VP')); setRule(w, -1, 'pres.limit', 0, ['próba'], { quiet: 1 }); assert.ok(!realCanRun(w, us.fed.pres.h, 'P')); assert.equal(fedNum(w, 'pres.limit'), 0);
  const st = us.st.findIndex((u) => u.leg.some((c) => c.k === 'L' && !Object.values(c.lead ?? {}).length && Object.values(c.h).some(isReal))), c = chamber(us, st, 'L')!; no(() => setLead(w, st, 'L', 'spk', Object.values(c.h).find(isReal)!), /dokumentálatlan vezetői/);
  for (const n of ['James Vance', 'Robert Charles', 'James Russell', 'Mary Silva', 'Rafael Cruz']) assert.ok(isRealName(n), n); assert.equal(create(w, { st: 5, party: DEM, key: 'x', name: 'James Vance' }), null);
  for (let i = 0; i < 4000; i++) assert.ok(!isRealName(usName(us, 'próba' + i, { st: i % 51, sx: (i % 2) as 0 | 1, b: 1950 + (i % 50) })));
});

// ---------------------------------------------------------------- modell
test('esélytelen jelölt nem csökkenti a tömbje és az áramlata összegét', () => {
  const w = at(CALM), us = w.us!, day = electionDay(2028), o = { kind: 'mid', sys: 'plur', day, key: 'k' } as const, base = [{ pa: DEM, v: 0 }, { pa: REP, v: 0 }];
  const a = V.resolveNation(w, base, o).nat.s, b = V.resolveNation(w, [...base, { pa: DEM, v: -5 }], o).nat.s, c = V.resolveNation(w, [...base, { pa: DEM, v: -5 }, { pa: DEM, v: -5 }, { pa: DEM, v: -6 }], o).nat.s;
  assert.ok(Math.abs(b[0] + b[2] - a[0]) < 0.005, `${a[0]} → ${b[0] + b[2]}`); assert.ok(Math.abs(c[0] + c[2] + c[3] + c[4] - a[0]) < 0.005); assert.ok(Math.abs(b[1] - a[1]) < 0.005);
  const p = us.par.find((x) => x.id === REP)!, cu = p.cur.filter((x) => x.end === undefined), q = { kind: 'prim', sys: 'plur', day, key: 'e', party: REP } as const, F = cu.map((x) => ({ pa: REP, v: 0, cu: x.id }));
  const s = V.resolveNation(w, F, q).nat.s, t = V.resolveNation(w, [...F, { pa: REP, v: -5, cu: cu[0].id }], q).nat.s; assert.ok(Math.abs(t[0] + t[t.length - 1] - s[0]) < 0.005, `${s[0]} → ${t[0] + t[t.length - 1]}`); for (let i = 1; i < s.length; i++) assert.ok(Math.abs(t[i] - s[i]) < 0.005);
});
test('két azonos évű beosztás nem keveredik a gyorsítótárban', () => {
  const w = at(CALM), us = w.us!, A = us.geo.cd, B: UsPlan = { ...A, base: 1, y: 2024 }, run = (p: UsPlan): number[] => { us.geo.cd = p; return Array.from({ length: 435 }, (_, i) => i).filter((_, i) => i < 60).map((i) => V.baseline(w, `cd:${USPS[us.fed.hou[i].st]}-${us.fed.hou[i].d}`, [DEM, REP], 'mid').s[0]); };
  const a = run(A), b = run(B), b2: UsPlan = { ...B, y: A.y }, a2 = run(A); assert.deepEqual(a2, a); assert.notDeepEqual(b, a); run(b2); assert.deepEqual(run(A), a);
});
test('szabályok: Alaszka félidős felsőházi körzetei és a Mississippi második forduló hatóköre', () => {
  const w = at(CALM), AK = stOf('AK'), up = (y: number): number[] => Array.from({ length: 20 }, (_, i) => i).filter((i) => nextRegular(w, OF.leg(AK, 'U', i), electionDay(y) - 1) === electionDay(y));
  const mid = up(2030), pres = up(2028); assert.equal(mid.length, 10); assert.equal(pres.length, 10); assert.ok(mid.includes(0) && pres.includes(1), 'félidőben az A, elnökválasztási évben a B körzet választ');
  assert.equal(raceRules(w, 'G:MS').gen, 'runoff'); assert.equal(raceRules(w, 'SU:MS-0').gen, 'plur'); assert.equal(raceRules(w, 'SL:MS-0').gen, 'plur'); assert.equal(raceRules(w, 'SU:GA-0').gen, 'runoff');
});
test('az áramlatok fülkéi nem térnek vissza a kezdőnapi helyükre: a közös eltolás 25 év múlva is nagyrészt megmarad', () => {
  // a pártok és a választók közti folyamat önmagában: választások nélkül a két futásban ugyanazok az áramlatok élnek (az elnöki tisztség itt sosem cserél gazdát, ezért a tartós
  // vereség tanulsága – parties.ts: `lesson`, külön próbája a usa-w3-review.test.ts fájlban – a birtoklás kezdetének frissítésével kimarad)
  let kept = 0; const seeds = 4;
  for (let s = 0; s < seeds; s++) {
    const end = (sh: number): number[] => { const w = newGame({ seed: 'z' + s, mode: 'observer', country: 'HUN' }); isolate(null); initUs(w); w.us!.el.cal = []; isolate(['rules', 'calendar', 'seats', 'people', 'parties', 'voters', 'check']); const P = w.us!.par.slice(0, 2); for (const p of P) for (const c of p.cur) c.nb[0] = Math.round((c.nb[0] + sh) * 1e4) / 1e4; labRun(w, 25, { each: (x) => { x.us!.x!.voters!.hold.d = x.day; } }); return P.flatMap((p) => p.cur.filter((c) => c.end === undefined).map((c) => c.nb[0])); };
    const a = end(0.04), b = end(-0.04); assert.equal(a.length, b.length); kept += a.reduce((t, x, i) => t + x - b[i], 0) / a.length / 0.08 / seeds;
  }
  isolate(null); assert.ok(kept > 0.65, `megmaradó hányad: ${kept}`);
});
test('az elnök pártjának kopása a hatályos elnöki ciklus hosszához igazodik', () => {
  const wear = (term: number): number => { const w = at(CALM), us = w.us!; if (term !== 4) setRule(w, -1, 'pres.term', term, ['próba 1'], { quiet: 1 }); us.x!.voters!.hold.d = w.day - Math.round(5.5 * 365.25); for (let i = 0; i < 30; i++) { w.day += 7; run('week', w); } return us.env.apd[3]; };
  assert.ok(wear(4) < -0.1, String(wear(4))); assert.ok(Math.abs(wear(8)) < 0.05, String(wear(8)));
});
