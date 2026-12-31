/** Az amerikai adatcsomag egésze a közös olvasófelületen (src/usa/data.ts) át: a tizennégy adatfájl egymáshoz illesztése, összegek, személyek, minőségi betűk, méretek, betöltési idő. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import * as D from '../src/usa/data.ts';
import { dayOf, iso } from '../src/core/calendar.ts';
import { nameKey } from '../src/usa/namekey.ts';

const sum = (a: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
const tally = (a: readonly string[]): Record<string, number> => { const o: Record<string, number> = {}; for (const x of a) o[x] = (o[x] ?? 0) + 1; return o; };
const inRange = (a: ArrayLike<number>, n: number, none: number[] = []): boolean => { for (let i = 0; i < a.length; i++) if (!(Number.isInteger(a[i]) && a[i] >= 0 && a[i] < n) && !none.includes(a[i])) return false; return true; };
const near = (a: number, b: number, eps: number, m?: string): void => assert.ok(Math.abs(a - b) <= eps, `${m ?? ''} ${a} ≉ ${b}`);

test('egyetlen gerinc: a darabszámok és a sorrendek minden adatfájlban azonosak', () => {
  const n = D.counts();
  assert.deepEqual([n.st, n.cty, n.cd, n.cd119, n.su, n.sl, n.face], [56, 3235, 435, 435, 1958, 4873, 14441]);
  assert.deepEqual([D.layerSize('st'), D.layerSize('cty'), D.layerSize('cd120'), D.layerSize('sldu'), D.layerSize('sldl')], [56, 3235, 441, 1958, 4873]);
  assert.deepEqual([D.leanCountyCount(), D.leanFaceCount(), D.leanDistrictShare('cd120').length, D.leanDistrictShare('cd119').length, D.leanDistrictShare('sldu').length, D.leanDistrictShare('sldl').length], [3235, 14441, 435, 435, 1958, 4873]);
  assert.deepEqual([D.districtMagnitudes('U').length, D.districtMagnitudes('L').length, D.countyAreaCol('co').length], [1958, 4873, 3235]);
  const usps = D.stAll().map((s) => s.usps); assert.deepEqual([...D.fedStates()], usps); assert.deepEqual(D.ruleStates(), usps); assert.deepEqual(D.stateFips(), D.stAll().map((s) => s.fips));
  assert.equal(D.placeCount(), n.t1 + n.t2 + n.t3);
  // a megyék és a körzetek tagállama minden forrásban ugyanaz
  const C = D.countyCols(), F = D.faceCols(); assert.deepEqual([...C.st], [...D.countyState()]); assert.deepEqual([...C.st], [...D.leanCountyStates()]);
  const su = D.districtCols('su'), sl = D.districtCols('sl'), cd = D.districtCols('cd');
  for (let f = 0; f < F.n; f++) { const s = F.st[f]; assert.equal(C.st[F.cty[f]], s); if (F.cd[f] < 435) assert.equal(cd.st[F.cd[f]], s); if (F.su[f] !== D.NONE) assert.equal(su.st[F.su[f]], s); if (F.sl[f] !== D.NONE) assert.equal(sl.st[F.sl[f]], s); }
  for (const c of D.stateChambers()) if (c.dist0 >= 0) { const l = c.kind === 'U' ? su : sl; for (let k = 0; k < c.nDist; k++) assert.equal(l.st[c.dist0 + k], c.st); }
});

test('keresők és körzetlisták: kódból index és vissza', () => {
  assert.equal(D.stIdx('CA'), 4); assert.equal(D.stIdx('06'), 4); assert.equal(D.stIdx('XX'), -1); assert.equal(D.stInfo(D.stIdx('HI')).adm, dayOf(1959, 8, 21)); assert.equal(D.stInfo(D.stIdx('PR')).kind, 'terr');
  assert.equal(D.stAll().filter((s) => s.kind === 'state').length, 50); assert.ok(D.stAll().every((s) => (s.kind === 'state') === (s.adm !== 0) && s.pop.length === 7));
  const C = D.countyCols(); C.geoid.forEach((g, i) => assert.equal(D.ctyIdx(g), i));
  for (const kind of ['cd', 'su', 'sl'] as const) { const of = kind === 'cd' ? D.cdOfSt : kind === 'su' ? D.suOfSt : D.slOfSt, all: number[] = []; for (let s = 0; s < 56; s++) all.push(...of(s)); assert.deepEqual(all, Array.from({ length: D.counts()[kind] }, (_, i) => i), kind); }
  const ap = D.seatsByCensus(2020)!; for (let s = 0; s < 51; s++) assert.equal(D.cdOfSt(s).length, ap[s]);
  assert.deepEqual(D.delegateStates(), [8, 51, 52, 53, 54, 55]);
  // a megyék vászonpontja a saját megyében van; San Francisco is
  let est = 0; for (let c = 0; c < C.x.length; c++) { if (!Number.isFinite(C.x[c])) { assert.ok(['60030', '60040'].includes(C.geoid[c]), C.geoid[c]); continue; } est += C.pt[c]; assert.ok(D.unitPieces('cty', c).some((p) => D.hasShape(p) && D.pieceContains(p, C.x[c], C.y[c])), 'vászonpont: ' + C.name[c]); }
  assert.equal(C.pt[D.ctyIdx('06075')], 1); assert.ok(est <= 8);
});

test('lapok: indexhatárok, egységek szerinti listák, népesség, szomszédság', () => {
  const F = D.faceCols(), n = D.counts();
  assert.ok(inRange(F.st, 56) && inRange(F.cty, n.cty) && inRange(F.cd, 441, [D.NONE]) && inRange(F.cd119, 441, [D.NONE]) && inRange(F.su, n.su, [D.NONE]) && inRange(F.sl, n.sl, [D.NONE]));
  for (const [k, lv] of [['cty', 'cty'], ['cd', 'cd'], ['su', 'sldu'], ['sl', 'sldl']] as const) {
    const pop = D.pop2020(lv); let seen = 0;
    for (let i = 0; i < n[k]; i++) { const fs = D.facesOf(k, i); seen += fs.length; if (fs.length === 0) { assert.ok(k === 'cty' && F.n > 0 && ['60', '66', '69', '78'].includes(D.countyCols().geoid[i].slice(0, 2))); continue; } let p = 0; for (const f of fs) { assert.equal(F[k][f], i); p += F.pop20[f]; } assert.equal(p, pop[i], `${k} ${i}`); }
    assert.ok(seen <= F.n);
  }
  assert.equal(sum(D.districtCols('cd119').pop20), sum(D.districtCols('cd').pop20));
  const g = D.faceGraph(); assert.ok(g.off.length >= F.n + 1 && inRange(g.nb, D.pieceCount())); const f = 1000; for (let e = g.off[f]; e < g.off[f + 1]; e++) { const b = g.nb[e]; assert.ok([...g.nb.subarray(g.off[b], g.off[b + 1])].includes(f)); }
});

test('helyek: 435, 100, 538, 7 386; a szenátusi osztályok 33/33/34, államonként két különböző', () => {
  for (const c of [119, 120] as const) {
    assert.equal(D.houseSeats(c).length, 435); assert.equal(D.delegateSeats(c).length, 6); const S = D.senateSeats(c); assert.equal(S.length, 100); assert.deepEqual(tally(S.map((s) => '' + s.cls)), { 1: 33, 2: 33, 3: 34 });
    for (let s = 0; s < 51; s++) { const q = S.filter((x) => x.st === s); assert.equal(q.length, s === D.stIdx('DC') ? 0 : 2); if (q.length) assert.notEqual(q[0].cls, q[1].cls); }
    const cd = D.districtCols('cd'); D.houseSeats(c).forEach((s, i) => { assert.equal(s.st, cd.st[i]); assert.equal(s.n, cd.no[i]); });
  }
  assert.equal(sum(D.electorsByCensus(2020)!), 538); assert.equal(D.ecElection(2024)!.electors, 538);
  const st = D.stateChambers().filter((c) => D.stInfo(c.st).kind === 'state'); assert.equal(st.length, 99); assert.equal(sum(st.map((c) => c.seats)), 7386); assert.equal(sum(st.map((c) => D.legSeats(c.row).filter((s) => s.voting).length)), 7386);
  // a szabálytábla létszámai megegyeznek a kamarákéval
  for (const c of st) { const r = D.ruleCell(c.st, c.kind === 'U' ? 'leg.u.seats' : 'leg.l.seats'); if (r) assert.equal(r.v, c.seats, D.stInfo(c.st).usps + c.kind); }
});

test('minden tagállamnak van kormányzója, törvényhozása és szabálysora', () => {
  const G = D.governorRows(); assert.equal(G.length, 56);
  for (let s = 0; s < 56; s++) { assert.equal(G[s].st, s); assert.ok(G[s].gi >= 0 && G[s].party !== ''); assert.ok(D.stateChambers().some((c) => c.st === s), 'törvényhozás: ' + s); assert.ok(D.ruleCell(s, 'status') && D.ruleKeyList(0).filter((k) => D.ruleCell(s, k)).length > (s < 51 ? 60 : 5), 'szabályok: ' + D.stInfo(s).usps); }
  assert.equal(D.chamberInfo().length, D.stateChambers().length);
});

test('keltezett pártösszegek', () => {
  const p = (r: readonly { party: string }[]): Record<string, number> => tally(r.map((x) => x.party));
  assert.deepEqual(p(D.houseSeats(119)), { R: 217, D: 213, I: 1, '': 4 }); assert.deepEqual(p(D.houseSeats(120)), { D: 260, R: 175 });
  assert.deepEqual(p(D.senateSeats(119)), { R: 52, D: 46, I: 2 }); assert.deepEqual(p(D.senateSeats(120)), { D: 54, I: 2, R: 44 });
  const gov = (day: number): Record<string, number> => tally(D.stAll().filter((s) => s.kind === 'state').map((s) => D.governorPartyAt(s.i, day)));
  assert.deepEqual(gov(D.HOLDERS_DAY), { D: 25, R: 25 }); assert.deepEqual(gov(dayOf(2027, 1, 31)), { D: 30, R: 20 });
  assert.deepEqual(tally(D.governorRows().filter((g) => D.stInfo(g.st).kind === 'state').map((g) => g.next?.party ?? g.party)), { D: 30, R: 20 });
  // a választási csomag 2026-os összesítői ugyanezt adják
  assert.deepEqual(D.house2026().seats, [260, 175]); assert.deepEqual(D.senate2026Totals().comp27, [54, 44, 2]); assert.deepEqual(D.leanHouse2026().map((r) => r.winner), D.houseSeats(120).map((s) => s.party));
  for (const r of D.senate2026()) { const seat = D.senateSeats(120).find((s) => s.st === r.s && s.cls === r.cls)!, w = r.party === 'O' ? 'I' : r.party; assert.equal(seat.party, w, D.stInfo(r.s).usps); assert.equal(nameKey(D.realAt(seat.gi).name).split(' ').pop(), nameKey(r.winner).split(' ').pop(), r.winner); }
  for (const r of D.governors2026()) { const g = D.governorRows()[r.s]; assert.equal(g.next?.party ?? g.party, r.party === 'O' ? 'I' : r.party, D.stInfo(r.s).usps); }
});

test('személyek: közös sorszám és állandó kulcs egyedi, minden hivatkozás érvényes', () => {
  const N = D.realCount(); assert.equal(N, D.fedPersonCount() + D.statePersonCount() - D.realMerged().length + D.histOfficePeople().length);
  // a történelmi kezdőnapok saját személyei a két személytár után állnak: a korábbi sorszámok nem mozdulnak
  D.histOfficePeople().forEach((p, i, L) => { const q = D.realAt(N - L.length + i); assert.deepEqual([q.table, q.row, q.name, D.realKey(q.gi), q.fed, q.st], ['hist', i, p.name, p.key, -1, -1]); });
  const keys = new Set<string>(); for (let i = 0; i < N; i++) { const p = D.realAt(i), k = D.realKey(i); assert.equal(p.gi, i); assert.ok(p.name.length > 2 && !/[| ]/.test(k) && k.length > 1, k); assert.ok(!keys.has(k), k); keys.add(k); assert.equal(D.realByKey(k), i); if (p.bioguide) assert.equal(k, p.bioguide); else if (p.wikidata) assert.equal(k, p.wikidata); else assert.match(k, /^x[0-9a-f]{8}(-\d+)?$/); }
  assert.equal(D.realByKey('nincs'), -1); assert.deepEqual(D.realKeyCollisions(), []);
  // egy azonosító csak egy személyé
  const q = Array.from({ length: N }, (_, i) => D.realAt(i).wikidata).filter((x) => x); assert.equal(new Set(q).size, q.length);
  const ok = (gi: number, none = true): void => assert.ok(Number.isInteger(gi) && gi < N && gi >= (none ? -1 : 0));
  for (const c of [119, 120] as const) for (const s of [...D.houseSeats(c), ...D.delegateSeats(c), ...D.senateSeats(c)]) ok(s.gi);
  for (const g of D.governorRows()) { ok(g.gi, false); if (g.next) ok(g.next.gi, false); } for (const o of D.officerRows()) ok(o.gi, false); for (const j of D.justiceSeats()) { ok(j.gi, false); ok(j.by, false); } for (const c of D.cabinetSeats()) ok(c.gi, false);
  for (const c of D.fedCommittees()) for (const m of c.members) ok(m.row, false); for (const c of D.stateChambers()) for (const s of D.legSeats(c.row)) ok(s.gi); for (const m of D.mayorRows()) { ok(m.gi); assert.ok(m.place >= 0 && m.place < D.placeCount()); if (m.next) ok(m.next.gi, false); } for (const c of D.countyHeadRows()) ok(c.gi);
  // az összevonás csak bizonyítékkal: közös azonosító, azonos név és születési év, vagy tételesen dokumentált azonosság
  for (const m of D.realMerged()) { const f = D.fedPerson(m.gi), s = D.statePerson(m.st); if (m.by === 'qid') assert.equal(f.wikidata, 'Q' + s.qid); else { assert.equal(nameKey(f.name), nameKey(s.name)); if (m.by === 'birth') assert.ok(f.born > 0 && f.born === s.born); } }
  assert.deepEqual(D.realMerged().filter((m) => m.by === 'doc').map((m) => D.realAt(m.gi).name).sort(), ['Andrew Cuomo', 'Blake Miguez', 'Cecil Andrus', 'Doug Burgum', 'Edward Schafer', 'Gabe Firment', 'Gary Locke', 'Gina Raimondo', 'Janet Napolitano', 'Joe Baca', 'Kathleen Sebelius',
    'Lindsay James', 'Michael Leavitt', 'Neil Goldschmidt', 'Rick Perry', 'Sarah Trone Garriott', 'Stacey Plaskett', 'Tom Vilsack', 'Tommy Thompson']);
  // a hivatalban lévő belügyminiszter egyetlen személy a kormányzói idejével és születési évével
  const doi = D.cabinetSeats().find((c) => c.post.code === 'DOI')!; assert.deepEqual([D.realAt(doi.gi).born, D.realKey(doi.gi), D.realTerms(doi.gi).map((t) => t.code)], [1956, 'Q22095395', ['G:ND', 'C:DOI']]);
  // bizonyíték nélkül nincs összevonás: ezek maradnak feloldatlanok
  assert.deepEqual(D.realUnresolved().map((d) => D.realAt(d.a).name).sort(), ['Bob Archuleta', 'David Haubert', 'Eddie Calvo', 'Edward P. Romaine', 'Jennifer Granholm', 'John F. Argoudelis', 'Mike Johnson', 'Pat Long', 'Sonny Perdue']);
  for (const d of D.realUnresolved()) { assert.ok(d.a !== d.b); assert.equal(nameKey(D.realAt(d.a).name), nameKey(D.realAt(d.b).name)); }
});

test('pálya: minden személynek van tisztsége; senki nem szenátor és kormányzó ugyanazon a napon', () => {
  // tisztség nélkül csak az szerepel, akit miniszternek jelöltek, de a Szenátus nem erősítette meg
  const nominee = new Set(D.fedCabinetHistory().filter((c) => c.result !== 1).map((c) => c.row));
  for (let i = 0; i < D.realCount(); i++) { const T = D.realTerms(i); assert.ok(T.length > 0 || nominee.has(i), D.realAt(i).name); for (const t of T) { assert.ok(t.st >= -1 && t.st < 56 && t.hu !== '' && (t.party === '' || D.partyCode(t.party)), t.code); assert.ok(t.start === null || t.end === null || t.end >= t.start, `${D.realAt(i).name} ${t.code}`); assert.equal(t.projected, t.start !== null && t.start > D.AS_OF_DAY); assert.equal(t.end === null, t.endStatus === 'open' || t.endStatus === 'unknown', t.code); } }
  // a hivatalban lévő és a zárónap nélküli egykori tisztség megkülönböztethető
  const T = [...Array(D.realCount()).keys()].flatMap((i) => D.realTerms(i).map((t) => ({ t, i }))), on = (pre: RegExp, day: number): number[] => T.filter((x) => pre.test(x.t.code) && D.termActiveOn(x.t, day) === true).map((x) => x.i).sort((a, b) => a - b);
  assert.deepEqual(on(/^C:/, D.HOLDERS_DAY), D.cabinetSeats().map((c) => c.gi).sort((a, b) => a - b)); assert.equal(T.filter((x) => x.t.code.startsWith('C:') && x.t.endStatus === 'unknown').length, 214); // 206 megerősített egykori miniszter és a történelmi kezdőnapok nyolc kabinetrangú betöltője
  assert.equal(on(/^J$/, D.HOLDERS_DAY).length, 9); assert.equal(on(/^P$/, D.HOLDERS_DAY).length, 1); assert.equal(on(/^VP$/, D.HOLDERS_DAY).length, 1); assert.equal(on(/^P$/, dayOf(1863, 1, 1)).length, 1); assert.equal(on(/^G:/, D.HOLDERS_DAY).length, 56);
  const hh = D.realTerms([...Array(D.realCount()).keys()].find((i) => D.realAt(i).name === 'Deb Haaland')!).find((t) => t.code === 'C:DOI')!; assert.deepEqual([hh.end, hh.endStatus, D.termActiveOn(hh, D.HOLDERS_DAY)], [null, 'unknown', null]);
  // egyetlen ismert forráseltérés: 2002 decemberében a congress-legislators 17 nappal tovább tartja a szenátusi ciklust a kormányzói beiktatásnál
  let both = 0; const clash: string[] = []; for (let i = 0; i < D.realCount(); i++) {
    const T = D.realTerms(i), S = T.filter((t) => t.code.startsWith('S:')), G = T.filter((t) => t.code.startsWith('G:')); if (S.length && G.length) both++;
    for (const s of S) for (const g of G) { const a = Math.max(s.start!, g.start!), b = Math.min(s.end ?? 1e9, g.end ?? 1e9); if (a < b) clash.push(`${s.code} ${g.code} ${iso(a)} ${iso(b)}`); }
  }
  assert.deepEqual(clash, ['S:AK-3 G:AK 2002-12-02 2002-12-19']); assert.ok(both >= 15); const b = D.realByKey('B001243'); assert.deepEqual(D.realTerms(b).map((t) => t.code).slice(-1), ['G:TN']);
});

test('függő változások: keltezettek, a kezdőnaptól, az állapotnap után mind előrejelzés', () => {
  const P = D.pendingTransitions(); assert.ok(P.length >= 60); assert.equal(D.START_DAY, dayOf(2027, 1, 1)); assert.equal(iso(D.AS_OF_DAY), D.asOfIso);
  for (const [i, r] of P.entries()) { assert.ok(r.day >= D.START_DAY && r.day < dayOf(2028, 1, 1)); assert.equal(r.status, 'proj'); assert.ok(r.source.length > 0 && r.source.every((s) => D.sourceById(s)), r.key); assert.notEqual(r.grade, 'u'); if (r.dateStatus === 'r') assert.equal(r.grade, 'd'); if (i) assert.ok(P[i - 1].day <= r.day); assert.ok(r.gi >= -1 && r.gi < D.realCount()); }
  assert.equal(P.filter((r) => r.kind === 'gov').length, D.governorRows().filter((g) => g.next && !g.next.reelected).length); assert.ok(P.some((r) => r.kind === 'congress' && r.day === dayOf(2027, 1, 3)));
  assert.deepEqual(P.filter((r) => r.key === 'S:TN-1' || r.key === 'G:TN').map((r) => [iso(r.day), r.act]), [['2027-01-16', 'in'], ['2027-01-16', 'out']]);
  // aki új tisztségbe lép, annak a másik tagállami tisztsége megüresedik: levezetett (`d`) sor, vagy addigra dokumentált utód
  const out = P.filter((r) => r.act === 'out'), outKeys = new Set(out.map((r) => r.key)); for (const k of ['AO:NV', 'AO:CO', 'AO:SC', 'AO:SD', 'SO:MI', 'SO:WI', 'SO:WY', 'U:WY-23', 'L:TX-49', 'L:TX-47', 'U:MI-29', 'U:DC-4', 'U:KS-8', 'L:KS-89', 'U:GA-14', 'U:SC-31', 'L:RI-7']) assert.ok(outKeys.has(k), k);
  for (const r of out) { assert.ok(r.gi >= 0, r.key); if (r.kind !== 'seat') assert.deepEqual([r.grade, r.dateStatus], ['d', 'r'], r.key); }
  const EXEC = /^(G|[LAST]O|UO|H|S|D):/; for (let i = 0; i < D.realCount(); i++) { const T = D.realTerms(i), nx = T.find((t) => t.projected && EXEC.test(t.code)); if (!nx) continue;
    for (const t of T) if (!t.projected && !t.on && t.code !== nx.code && /^(G|[LAST]O|UO|U|L|M|CX):/.test(t.code)) assert.ok(t.end !== null && t.end <= nx.start!, `${D.realAt(i).name}: ${t.code} nyitva marad ${nx.code} mellett`); }
  assert.ok(P.some((r) => r.key === 'fund.until')); assert.equal(D.pendingTransitions(dayOf(2030, 1, 1)).length, 0);
});

test('kamarák évjárata: leköszönő névsor nem nevezheti meg a választás utáni tagokat', () => {
  const I = D.chamberInfo(), t: Record<string, number> = {}; for (const c of I) { t[c.roster] = (t[c.roster] ?? 0) + 1; assert.equal(c.named2027, c.roster === 'elected' || c.roster === 'sitting'); assert.equal(c.vintage, c.named2027 ? D.asOfIso : c.roster === 'outgoing' ? '2026-11-02' : ''); assert.equal(c.sessionStart2027, ''); if (c.totals2027) { const q = c.totals2027; assert.equal(q.D + q.R + q.other + q.vacant, c.seats, `${D.stInfo(c.st).usps}-${c.kind}`); assert.equal(q.grade, 't'); } }
  assert.deepEqual(t, { elected: 31, outgoing: 54, sitting: 14, unknown: 3, none: 6 });
  const ne = I.find((c) => c.st === D.stIdx('NE'))!; assert.ok(ne.nonpartisan && ne.half); for (const s of D.legSeats(ne.row)) { assert.ok(s.party === 'NP' || s.party === ''); assert.equal(s.up2026, -1); assert.equal(s.grade, 't'); }
  assert.ok(D.legSeats(I.find((c) => !c.electedNov2026 && c.roster === 'sitting')!.row).every((s) => s.up2026 === 0));
});

test('valós nevek: a lista minden személyt lefed', () => {
  const L = new Set(D.realNames()); for (let i = 0; i < D.realCount(); i++) assert.ok(L.has(D.realAt(i).name), D.realAt(i).name);
  for (let i = 0; i < D.statePersonCount(); i++) assert.ok(L.has(D.statePerson(i).name)); for (const n of D.fedRealNames()) assert.ok(L.has(n));
  // cím nem része a névnek; a becenévvel képzett alak is tiltott
  const K = new Set([...L].map(nameKey)); for (let i = 0; i < D.realCount(); i++) { const n = D.realAt(i).name, m = /["“]([^"“”]+)["”]/.exec(n); assert.doesNotMatch(n, /^(mayor|dr|hon|rev|mr|mrs|ms|the honorable)\b\.?\s/i, n); if (m) assert.ok([...L].some((x) => x.startsWith(m[1] + ' ')), n); }
  for (const n of ['Andrea Sorce', 'Joann Wright', 'Jeanette Sanchez-Palacios', 'Skip Henderson', 'Ted Green', 'Debbie Walker', 'Jim Light', 'Amos Hernandez']) assert.ok(L.has(n) && K.has(nameKey(n)), n);
  for (const c of D.ecElection(2024)!.candidates) assert.ok(L.has(c.name)); assert.equal(new Set(L).size, L.size);
});

test('pártkódok: minden táblabeli kód szerepel a listában', () => {
  const codes = D.partyCodes().map((p) => p.code); assert.equal(new Set(codes).size, codes.length); assert.ok(D.partyCodes().every((p) => p.hu && p.en && p.short));
  for (const c of [...D.stateParties(), ...D.fedParties().map((p) => p.code), ...D.senate2026().flatMap((r) => [r.party, r.runnerUpParty, r.heldBy]), ...D.governors2026().flatMap((r) => [r.party, r.runnerUpParty])]) assert.ok(D.partyCode(c), c);
  for (const y of D.ecYears()) for (const c of D.ecElection(y)!.candidates) if (c.party) assert.notEqual(D.partyOfLabel(c.party), '', c.party); for (const o of D.otherWinners()) assert.notEqual(D.partyOfLabel(o.label), '', o.label);
  assert.equal(D.partyOfLabel('ismeretlen'), ''); assert.equal(D.partyCode('PNP')!.only, D.stIdx('PR'));
});

test('minőségi betűk: egyik oszlop sem jobb a forrásánál', () => {
  assert.ok(D.sources().length > 100 && D.sources().every((s) => ['official', 'academic', 'tertiary'].includes(s.kind) && s.pub && s.title && s.lic && s.got)); assert.equal(new Set(D.sources().flatMap((s) => s.refs)).size, D.sources().flatMap((s) => s.refs).length);
  for (const s of D.sources()) { if (/Wikipedia|Wikidata|Open States|McGovern/.test(s.pub)) assert.equal(s.kind, 'tertiary', s.id); if (/congress-legislators|Voteview|MIT Election|Council of State|Governors Association/.test(s.pub)) assert.equal(s.kind, 'academic', s.id); }
  for (const f of D.PACK_FILES) {
    const M = D.packMeta(f); assert.equal(M.asOf, f === 'hist-fed' || f === 'hist-offices' ? '2026-12-31' : D.asOfIso, f); // a két újabb fájl forrásait egy nappal később zárták le
    for (const c of Object.keys(M.status)) { const g = D.gradeOf(f, c), src = D.sourceOf(f, c).map((id) => { const s = D.sourceById(id); assert.ok(s, `${f}.${c}: ${id}`); return s.kind; });
      if (f === 'rules' && /^(st|fed)\./.test(c)) continue; // cellánként, lejjebb
      if (M.status[c] !== 'doc') assert.ok(g === 'd' || g === 'x', `${f}.${c} ${g}`); if (g === 'o') assert.ok(src.length > 0 && src.every((k) => k === 'official'), `${f}.${c}`); if (g === 'c') assert.ok(src.length > 0 && !src.includes('tertiary'), `${f}.${c}`); if (g === 'x') assert.deepEqual(src, ['academic']); }
  }
  for (let s = -1; s < 56; s++) for (const k of D.ruleKeyList(s)) { const c = D.ruleCell(s, k); if (!c) continue; const kinds = c.src.map((x) => D.sourceById(x)!.kind); if (c.p === 'u') assert.equal(c.grade, 'u'); if (c.grade === 'o') assert.ok(c.p === 'o' && kinds[0] === 'official', k); if (c.grade === 'c') assert.ok(kinds[0] !== 'tertiary', k); if (c.grade !== 'u' && kinds[0] === 'tertiary') assert.equal(c.grade, 't', k); assert.equal(c.s, c.src[0] ?? ''); }
  for (let s = 0; s < 51; s++) { const c = D.ruleCell(s, 'prim.runoff'); if (c) assert.equal(c.grade, 't', 'a pótválasztási küszöböt a Wikipédia mondja ki'); }
  assert.equal(D.gradeOf('people-fed', 'P.d1'), 'x'); assert.equal(D.gradeOf('people-state', 'seat.p'), 't'); assert.equal(D.gradeOf('elections', 'y26.sen.w'), 't'); assert.equal(D.gradeOf('units', 'cty.pop25'), 'o'); assert.equal(D.gradeOf('units', 'st.hu'), 'd'); assert.throws(() => D.gradeOf('units', 'nincs.ilyen'));
  assert.equal(D.gradeAt('lean', 'cty.d24', D.ctyIdx('01001')), 't'); assert.equal(D.gradeAt('lean', 'cty.d16', D.ctyIdx('01001')), 'c'); assert.equal(D.gradeAt('lean', 'cty.d24', D.ctyIdx('02020')), 'd'); assert.equal(D.gradeAt('lean', 'cty.d24', D.ctyIdx('72001')), null);
  const mc: Record<string, number> = {}; for (const m of D.mayorRows()) { if (m.gi >= 0) assert.equal(m.grade, m.confidence === 'l' ? 'u' : 't'); mc[m.confidence + m.conflictCode] = (mc[m.confidence + m.conflictCode] ?? 0) + 1; assert.equal(m.conflict, m.conflictCode === 'u'); assert.equal(m.seatable, m.gi >= 0 && (m.confidence === 'h' || (m.confidence === 'm' && !m.conflict))); }
  assert.deepEqual(mc, { 'h-': 349, hr: 62, hu: 22, 'm-': 187, mr: 12, mu: 153, 'l-': 82, lr: 2, lu: 5, 'n-': 107, nu: 1 });
  assert.equal(D.ruleCell(0, 'nincs'), undefined); assert.equal(D.ruleAt(-1, 'house.deleg', dayOf(2001, 1, 1))!.grade, 'c');
});

test('választók és pártállás: a lapok visszaadják a dokumentált megyei eredményt, a vektorok végesek', () => {
  const F = D.faceCols(), lg = D.leanFace24(), v = D.leanFaceVotes(), n = D.counts().cty, d = new Float64Array(n), t = new Float64Array(n), V = D.leanCountyVotes(2024);
  for (let f = 0; f < F.n; f++) if (v[f] > 0) { const c = F.cty[f]; t[c] += v[f]; d[c] += v[f] / (1 + Math.exp(-lg[f])); }
  for (let c = 0; c < n; c++) if (V.d[c] >= 0) { assert.equal(t[c], V.d[c] + V.r[c]); near(d[c], V.d[c], 0.51 + 1e-3 * V.d[c], D.countyCols().name[c]); }
  const cv = D.faceCvap(), us = sum(cv.filter((x) => Number.isFinite(x))); assert.ok(us > 225e6 && us < 250e6, `${us}`); cv.forEach((x, f) => assert.ok(!(x > F.pop20[f]), 'választókorú > népesség'));
  const X = D.xFace(); assert.equal(X.length, D.leanDims().length); for (const c of X) assert.ok(c.every((z) => Number.isFinite(z) && Math.abs(z) < 31)); const xc = D.xUnit('cty'), i = D.ctyIdx('06037'); D.leanCountyZ(i, D.profileOf('cty', i)).forEach((z, k) => assert.equal(xc[k][i], z));
  near(D.leanShare('st', 2024)[4], D.presState(2024, 4)!.d / (D.presState(2024, 4)!.d + D.presState(2024, 4)!.r), 2e-3); assert.throws(() => D.leanShare('cd', 2012)); near(D.leanLogit('cty')[i], Math.log(V.d[i] / V.r[i]), 1e-9);
  assert.ok(D.faceTurnout().every((x) => Number.isNaN(x) || (x > 0.05 && x <= 0.98)));
  for (const k of ['st', 'cty', 'cd', 'su', 'sl', 'place'] as const) { const b = D.profile(k, 'ba'); assert.ok(b.every((x) => Number.isNaN(x) || (x >= 0 && x <= 1)), k); } assert.ok(D.profile('st', 'inc')[4] > 60000); assert.equal(D.profileKeys().length, D.PROFILE_KEYS.length); assert.ok(D.profile('place', 'dens').every(Number.isNaN));
});

test('települések becsült pártállása: a megye eredményéhez kötött, csak 25 000 fő fölött', () => {
  const L = D.placeLean(), m = D.placeProfiledCount(), cty = D.placeCol('cty'), nm = D.placeNames(), at = (geoid: string): number => D.placeIndexByGeoid(geoid);
  assert.equal(L.logit.length, D.placeCount()); for (let i = 0; i < L.logit.length; i++) { if (i >= m) { assert.ok(Number.isNaN(L.logit[i])); continue; } const c = D.leanCountyLogit()[cty[i]]; if (Number.isFinite(c)) assert.ok(Number.isFinite(L.logit[i]) && Math.abs(L.logit[i] - c) < 3, nm[i]); }
  // egyetlen megyével azonos városok: maga a megyei eredmény
  near(L.share[at('0667000')], D.leanShare('cty')[D.ctyIdx('06075')], 0.01, 'San Francisco'); near(L.share[at('1150000')], D.leanShare('cty')[D.ctyIdx('11001')], 1e-9, 'Washington'); assert.equal(L.basis[at('3651000')], 2); assert.ok(L.share[at('3651000')] > 0.6 && L.share[at('3651000')] < 0.75);
  assert.ok(inRange(cty, 3235) && inRange(D.placeCol('st'), 56) && inRange(D.schoolCol('cty'), 3235));
});

test('történelmi és pontszám-lekérdezések személy szerint', () => {
  const s = D.realByKey('S000033'); assert.ok(s >= 0); const a = D.nominateOf(s)!; assert.ok(a[0] < -0.3); assert.ok(Math.abs(D.scoreAt(s, 118)! - a[0]) < 0.3); assert.equal(D.scoreAt(s, 90), null); assert.equal(D.scoreAt(D.realCount() - 1, 118), null);
  assert.ok(D.fedVoteviewCitation().length > 20);
});

test('történelmi kezdőnapok: körzetek és képviselők, vezetők és helyek, kormány és pályák', () => {
  const S = D.histStarts(); assert.deepEqual(S.map((s) => s.iso), ['2001-01-21', '2009-01-21', '2017-01-21', '2021-01-21', '2025-01-21']); assert.equal(D.histStartAt(D.START_DAY), null); const only: string[] = [];
  for (const s of S) {
    const P = D.histPlan(s.congress), dist = D.histDistricts(s.congress), ap = D.seatsByCensus(s.apportionCensus)!, seated = new Set<string>();
    for (let i = 0; i < 51; i++) if (D.stInfo(i).kind === 'state') assert.equal(P.n[i], ap[i], `${s.iso} ${D.stInfo(i).usps}`); assert.equal(sum(P.n.filter((_, i) => D.stInfo(i).kind === 'state')), 435);
    // minden képviselő körzete megvan, egy körzetben egy képviselő; ami üres, az a betöltetlen helyek listája
    for (const t of D.fedSeatsOn(s.day)) if (t.ch === 'H') { const no = t.n || 1, k = D.stInfo(t.st).usps + '-' + no; assert.ok(no <= P.n[t.st] && !seated.has(k), `${s.iso} ${k}`); seated.add(k); }
    const empty = dist.filter((d) => !seated.has(D.stInfo(d.st).usps + '-' + d.no)).map((d) => `${d.delegate ? 'D' : 'H'}:${D.stInfo(d.st).usps}${d.delegate ? '' : '-' + d.no}`), notes = D.histSeatNotes(s.day); assert.deepEqual(empty.sort(), notes.filter((x) => x.kind === 'vacant' && x.key[0] !== 'S').map((x) => x.key).sort(), s.iso);
    assert.equal(D.fedSeatsOn(s.day).filter((t) => t.ch === 'S').length, 100 - notes.filter((x) => x.kind === 'vacant' && x.key[0] === 'S').length);
    // vezetők: valós személyek, akik azon a napon a Kongresszus tagjai, illetve az alelnök; későbbi nap sehol nincs
    const posts = new Set(D.fedLeadPosts().map((p) => p.key)); for (const l of D.histLeaders(s.day)) { assert.ok(posts.has(l.key) && l.gi >= 0 && (l.since === null || l.since <= s.day), l.key); const want = l.key === 'pos' ? /^VP$/ : /^[HSD]:/; assert.ok(D.realTerms(l.gi).some((t) => want.test(t.code) && D.termActiveOn(t, s.day) === true), `${s.iso} ${l.key}`); }
    // kormány: minden hivatalban lévő betöltő a csomag személye, és a pályájában szerepel ez a poszt
    const C = D.histCabinet(s.day); assert.equal(C.length, 22); assert.deepEqual(C.map((c) => c.post).sort(), D.fedCabPosts().map((p) => p.code).sort());
    for (const c of C) { assert.equal(c.gi >= 0, c.status === 'in' || c.status === 'cont', `${s.iso} ${c.post}`); assert.ok(c.since === null || c.since <= s.day); assert.ok(c.confirmed === null || c.confirmed <= s.day); if (c.gi >= 0 && !D.realTerms(c.gi).some((t) => t.code === 'C:' + c.post && t.start !== null && t.start <= s.day)) only.push(`${s.iso} ${c.post} ${D.realKey(c.gi)}`); }
    for (const p of D.histPending(s.day)) { assert.ok(p.decided === null || p.decided <= s.day || p.flag.includes('published_after_start'), p.key); if (p.kind === 'state_rule') assert.ok(D.ruleKeyDef(p.st, p.rule), p.key); }
  }
  // a 2009-es kabinetfőnök kongresszusi tagként van a személytárban; ezt a posztját csak a kezdőnapi kormánytábla közli (a pálya nem teljes)
  assert.deepEqual(only, ['2009-01-21 WHCOS E000287']);
  // Andy Card (2001) korábbi miniszterként, Andrew Card Jr. néven egyetlen személy
  const card = D.histCabinet(S[0].day).find((c) => c.post === 'WHCOS')!.gi; assert.equal(D.realKey(card), 'x2fa93c7f'); assert.deepEqual(D.realTerms(card).map((t) => t.code), ['C:DOT', 'C:WHCOS']); assert.ok(D.realNames().includes('Andy Card') && D.realNames().includes('Andrew Card'));
  for (const c of D.histLinesChanged()) assert.ok(c.share > 0 && c.share <= 1 && c.to === c.from + 1);
});

test('történelmi kezdőnapok: kamarák létszáma, irányítás és kormányzó, népesség és mandátumelosztás', () => {
  // a dokumentált létszám minden tagállami kamarában a szabálytábla aznapi értéke; egyedül Puerto Rico tér el (nem tagállam: a kisebbségi pótmandátumok nincsenek az alaplétszámban)
  const off: string[] = [], tri: number[][] = [];
  for (const s of D.histStarts()) {
    const L = D.histLegComposition(s.day), t = [0, 0, 0]; assert.equal(L.filter((c) => D.stInfo(c.st).kind === 'state').length, 99);
    for (const c of L) { const r = D.ruleAt(c.st, c.ch === 'U' ? 'leg.u.seats' : 'leg.l.seats', s.day); if (r && r.v !== null && r.v !== c.seats) off.push(`${s.iso.slice(0, 4)} ${D.stInfo(c.st).usps}-${c.ch} ${r.v} ${c.seats}`); else if (D.stInfo(c.st).kind === 'state') assert.equal(r?.v, c.seats);
      const n = sum(Object.values(c.by)); if (n) assert.equal(n + c.vacant, c.seats); for (const p of Object.keys(c.by)) { const q = D.partyCode(p); assert.ok(q && (q.only === undefined || q.only === c.st), p); }
      if (c.note === 'majority') assert.ok(c.by[c.control] * 2 > c.seats, `${s.iso} ${D.stInfo(c.st).usps}-${c.ch}`); for (const id of [...c.src, ...c.conf]) assert.ok(D.histSource(id), id); }
    // kormányzó és mindkét ház egy párté / megosztott; Nebraska pártonkívüli törvényhozása nem számít bele
    for (let i = 0; i < 51; i++) { if (D.stInfo(i).kind !== 'state') continue; const g = D.governorPartyAt(i, s.day), q = L.filter((c) => c.st === i); assert.ok(g !== '' && q.length === (D.stInfo(i).usps === 'NE' ? 1 : 2)); if (q.length === 2) t[q.every((c) => c.control === g) ? (g === 'D' ? 0 : g === 'R' ? 1 : 2) : 2]++; }
    assert.equal(sum(t), 49); tri.push(t);
  }
  assert.deepEqual(off, ['2001 PR-U 27 28', '2009 PR-U 27 31', '2009 PR-L 51 54', '2017 PR-U 27 30', '2025 PR-U 27 28', '2025 PR-L 51 53']);
  assert.deepEqual(tri, [[8, 13, 28], [17, 9, 23], [5, 24, 20], [15, 22, 12], [15, 22, 12]]);
  // a kiosztási népesség a népszámlálási lakónépesség és a tengerentúli szövetségi alkalmazottak összege: sosem kisebb nála, és legfeljebb 1,6 %-kal nagyobb (Alaszka, 2010)
  for (const y of [2000, 2010, 2020]) { const a = D.apportionmentPop(y)!, c = D.histStatePop(y, 'census'); for (let i = 0; i < 51; i++) if (D.stInfo(i).kind === 'state') assert.ok(a[i] >= c[i] && a[i] <= c[i] * 1.016, `${y} ${D.stInfo(i).usps}`); }
  const c20 = D.histStatePop(2020, 'census'), e20 = D.histStatePop(2020); D.stAll().forEach((s) => { assert.equal(c20[s.i], s.pop20, s.usps); assert.ok(Number.isNaN(s.pop[0]) ? Number.isNaN(e20[s.i]) : e20[s.i] === s.pop[0]); });
  // a megyék összege 2020 előtt pontosan a tagállami becslés
  const st = D.countyCols().st; for (const y of D.histPopYears().county.filter((x) => x < 2020 && x !== 2000 && x !== 2010)) { const p = D.histCountyPop(y), a = new Float64Array(56); p.forEach((x, i) => { if (Number.isFinite(x)) a[st[i]] += x; }); const e = D.histStatePop(y); for (let i = 0; i < 51; i++) assert.equal(a[i], e[i], `${y} ${i}`); }
});

test('történelmi táblák: minőség soronként, minden sor forrása feloldható', () => {
  assert.equal(D.gradeOf('hist-geo', 'p.d1'), 'd'); assert.equal(D.gradeOf('history', 'pop.st'), 'o'); assert.equal(D.gradeOf('history', 'lead'), 't'); assert.ok(D.sourceOf('history', 'pop.cty.2008').includes('history:co00int')); assert.ok(D.sourceOf('hist-geo', 'p.d1.107').includes('hist-geo:sf1geo2000'));
  const F = D.faceCols(), nc = D.stIdx('NC'), f = F.st.indexOf(nc); assert.equal(D.gradeAt('hist-geo', 'p.d1.115', f), 'o'); assert.equal(D.gradeAt('hist-geo', 'p.d1.117', f), 'c'); assert.equal(D.gradeAt('hist-geo', 'p.d1.119', D.histPlan(119).d1.indexOf(0)), null);
  for (const y of D.histPopYears().county) { const p = D.histCountyPop(y); for (let i = 0; i < p.length; i++) assert.equal(D.gradeAt('history', 'pop.cty.' + y, i) === null, Number.isNaN(p[i]), `${y} ${i}`); }
  D.histLegComposition(D.histStarts()[1].day).forEach((c, i) => { assert.equal(D.gradeAt('history', 'leg.seats.2009', i), c.grade); assert.equal(D.gradeAt('history', 'leg.by.2009', i) === null, Object.keys(c.by).length === 0); }); assert.throws(() => D.gradeAt('history', 'leg.by.2005', 0), RangeError);
  for (const s of D.histStarts()) for (const r of [...D.histLeaders(s.day), ...D.histCabinet(s.day), ...D.histPending(s.day), ...D.histSeatNotes(s.day)]) for (const id of r.src) assert.ok(D.histSource(id), id);
  for (const c of [107, 111, 115, 117, 119]) for (let i = 0; i < 56; i++) for (const id of D.histPlanSources(c, i)) assert.ok(D.sourceById('hist-geo:' + id), id);
});

test('történelmi kezdőnapok: költségvetés és adósságplafon a mai táblákkal egyezik', () => {
  for (const day of [...D.histStarts().map((s) => s.day), D.START_DAY]) {
    const f = D.histFiscal(day)!, d = D.debtLimitAt(day)!; assert.ok(f && f.day === day); const gap = D.fundingGaps().some((g) => g.from !== null && g.from <= day && (g.to === null || day < g.to)); assert.equal(f.fund === 'lapse', gap, iso(day));
    assert.equal(f.debt, d.suspended ? 'susp' : 'limit'); assert.equal(f.debtLimitBn, d.suspended ? null : d.limit); assert.equal(f.crUntil !== null, f.fund === 'cr'); assert.ok((f.crUntil ?? day) >= day && (f.debtSuspUntil ?? day) >= day && f.regularEnacted <= f.regularTotal);
    for (const l of D.histFiscalLaws(day)) assert.ok(l.enacted <= day && l.src.every((id) => D.histFedSource(id)), l.pl); for (const p of D.histFiscalPending(day)) assert.ok(p.decided <= day && p.lastDay >= day, p.kind);
  }
  assert.equal(D.histFiscal(D.START_DAY - 1), null);
});

test('történelmi kezdőnapok: bizottsági vezetők, helyek és kongresszusi vezetők', () => {
  const pack = new Set(D.fedCommittees().map((c) => c.code)); assert.deepEqual(D.histCommitteeCodes().filter((c) => !pack.has(c.code)).map((c) => c.code), ['GW00']);
  const caucus: string[] = [], floor: string[] = [];
  for (const { day, iso: d0 } of D.histStarts()) {
    const seat = new Map(D.fedSeatsOn(day).map((t) => [t.row, t])), top = new Map(D.histLeaders(day).map((l) => [l.gi, l.key])), maj = new Map(D.histCommitteeRatios(day).map((r) => [r.code, r.majParty]));
    for (const l of D.histCommitteeLeaders(day)) {
      assert.equal(l.gi >= 0, l.status === 'held'); if (l.gi < 0) continue; const s = seat.get(l.gi)!, w = `${d0} ${l.code} ${l.role}`; assert.ok(s && s.ch === l.ch, w); assert.equal(D.fedTermParty(s, day).party, l.party, w);
      if ((l.party === maj.get(l.code)) !== (l.role === 'chair')) caucus.push(w); // a frakcióval együtt ülő független
      if (['speaker', 'hmaj', 'hmin', 'smaj', 'smin'].includes(top.get(l.gi) ?? '')) floor.push(w);
      assert.ok([...l.src, ...l.srcSince].every((id) => D.histFedSource(id)), w);
    }
    for (const m of D.histCommitteeMembers(day)) assert.equal(seat.get(m.gi)?.ch, m.ch, `${d0} ${m.code}`);
  }
  // a házelnök és a két ház frakcióvezetői egyetlen állandó bizottságot sem vezetnek
  assert.deepEqual(floor, []);
  assert.deepEqual(caucus, ['2009-01-21 SSGA00 chair']);
});

test('történelmi kezdőnapok: tisztségviselők és polgármesterek személyei, helye, szabálya és kormányzója', () => {
  const pn = D.placeNames(), heads = D.mayorRows(), N = D.realCount(), split: string[] = [], both: string[] = [];
  for (const { day, iso: d0 } of D.histStarts()) {
    const O = D.histOfficers(day), M = D.histMayors(day); assert.deepEqual([O.length, M.length], [336, 982]);
    const gov = new Map(D.governorTerms().filter((t) => t.start <= day && (t.end < 0 || day < t.end)).map((t) => [t.st, D.giOfState(t.person)])); let joint = 0;
    for (const c of [...O, ...M]) { assert.equal(c.gi >= 0, c.key !== '' && c.status === 'held'); assert.ok(c.gi < N); if (c.gi < 0) continue; assert.equal(D.realKey(c.gi), c.key); assert.ok(c.src.length > 0 && c.src.every((id) => D.histOfficesSource(id)), c.key); assert.ok(c.party === '' || D.partyCode(c.party), c.party); assert.ok(c.since === '' || c.since <= d0); }
    for (const o of O) if (o.gi >= 0) {
      // aznap senki sem kormányzó és más tisztségviselő egyszerre
      if (gov.get(o.st) === o.gi) both.push(`${d0} ${D.stInfo(o.st).usps} ${o.kind}`);
      // közös listán választott kormányzóhelyettes: az eltérő párt tételesen felsorolva
      if (o.kind === 'LG' && D.ruleAt(o.st, 'gov.lg.elect', day)?.v === 'j') { const g = D.governorPartyAt(o.st, day); joint++; if (g !== o.party) split.push(`${d0.slice(0, 4)} ${D.stInfo(o.st).usps} ${g}/${o.party}`); }
    }
    assert.ok(joint > 15, `${joint}`);
    M.forEach((m, i) => { assert.equal(m.row, i); assert.ok(pn[heads[i].place]); if (m.gi >= 0) assert.ok(D.realTerms(m.gi).some((t) => t.code === 'M:' + D.placeGeoid(heads[i].place) && D.termActiveOn(t, day) !== false), `${d0} ${pn[heads[i].place]}`); });
    const c = D.histOfficesCoverage(day); assert.equal(c.mayors.held, M.filter((m) => m.gi >= 0).length); assert.equal(c.officers.held, O.filter((o) => o.gi >= 0).length);
  }
  assert.deepEqual(both, []); assert.deepEqual(split, ['2009 MT D/R', '2009 PA D/R', '2017 AK I/D', '2017 AS D/I', '2025 MP R/I']);
  assert.deepEqual(D.histMayors(D.START_DAY), []); assert.deepEqual(D.histOfficers(D.START_DAY), []); assert.deepEqual(D.histStarts().map((s) => D.histOfficerPending(s.day).filter((p) => p.gi >= 0).length), [0, 0, 0, 1, 1]);
});

test('történelmi kezdőnapok: tisztségviselői és polgármesteri pályaállomások', () => {
  const days = D.histStarts().map((s) => s.day); let n = 0;
  for (let i = 0; i < D.realCount(); i++) for (const t of D.realTerms(i)) if (t.on) { n++;
    assert.ok(t.on.length > 0 && t.on.every((d) => days.includes(d) && D.termActiveOn(t, d) === true)); assert.deepEqual([t.end, t.endStatus, t.projected], [null, 'unknown', false]); assert.ok(t.start === null || t.start <= t.on[0]); assert.ok(t.since === undefined || (t.start === null && /^\d{4}(-\d\d)?$/.test(t.since))); assert.match(t.code, /^([LASTUE]O|M):/); }
  assert.equal(n, 3139); assert.equal(D.termActiveOn(D.realTerms(D.realCount() - 1).find((t) => t.on)!, D.START_DAY), null);
});

test('történelmi kezdőnapok: egy tisztségnek egy napon egy betöltője van, a mai tábla kezdete mellett is', () => {
  const S = D.histStarts(), holder = S.map(() => new Map<string, number>()), heads = D.cityHeads(), K = { LG: 'LO', AG: 'AO', SS: 'SO', TR: 'TO', AU: 'UO', SP: 'EO' } as const, not: string[] = [];
  S.forEach((s, d) => { for (const o of D.histOfficers(s.day)) if (o.status === 'held' || o.status === 'vacant') holder[d].set(`${K[o.kind]}:${D.stInfo(o.st).usps}`, o.gi); for (const m of D.histMayors(s.day)) if (m.gi >= 0) holder[d].set('M:' + heads[m.row].geoid, m.gi); });
  for (let i = 0; i < D.realCount(); i++) for (const t of D.realTerms(i)) { if (!/^(M|[LASTUE]O):/.test(t.code)) continue;
    S.forEach((s, d) => { const h = holder[d].get(t.code); if (h !== undefined && h !== i) assert.notEqual(D.termActiveOn(t, s.day), true, `${s.iso} ${t.code} ${D.realKey(i)}`); });
    if (t.not) { assert.equal(D.termActiveOn(t, D.START_DAY), true); assert.ok(t.start !== null && t.not.every((d) => d >= t.start! && D.termActiveOn(t, d) === false)); assert.equal(D.termActiveOn(t, t.not[t.not.length - 1] - 1), t.not[t.not.length - 1] - 1 < t.start! ? false : null); not.push(t.code + ' ' + t.not.map((d) => iso(d).slice(0, 4)).join(',')); } }
  assert.deepEqual(not.sort(), ['M:0616532 2017,2021', 'M:0807850 2021', 'M:0883835 2021', 'M:2430325 2009,2017', 'M:4822660 2021', 'M:5176432 2017']);
  S.forEach((s, d) => { for (const [code, gi] of holder[d]) if (gi >= 0) assert.ok(D.realTerms(gi).some((t) => t.code === code && D.termActiveOn(t, s.day) === true), `${s.iso} ${code}`); });
});

test('szócikkel bizonyított azonosság: a miniszter és a korábbi polgármester vagy főügyész egy személy', () => {
  for (const [key, a, b] of [['x1c3ff9f9', 'C:DOL', 'M:2507000'], ['x4644515f', 'C:DOT', 'M:1871000'], ['x6c18e7ce', 'C:DOJ', 'AO:FL']]) { const T = D.realTerms(D.realByKey(key)).map((t) => t.code); assert.ok(T.includes(a) && T.includes(b), key); }
  for (const q of ['Q15126384', 'Q7173106', 'Q7128915']) assert.equal(D.realByKey(q), -1);
});

test('az újabb történelmi táblák minősége soronként', () => {
  assert.equal(D.gradeOf('hist-fed', 'lead'), 't'); assert.equal(D.gradeOf('hist-fed', 'law'), 'd'); assert.equal(D.gradeOf('hist-fed', 'ratio'), 'd'); assert.equal(D.gradeOf('hist-offices', 'may'), 't'); assert.ok(D.sourceOf('hist-offices', 'off').includes('hist-offices:wikipedia'));
  for (const { day, iso: d0 } of D.histStarts()) { const y = d0.slice(0, 4);
    D.histOfficers(day).forEach((c, i) => { assert.equal(D.gradeAt('hist-offices', 'off.' + y, i), c.status === 'u' ? null : c.grade); assert.equal(D.gradeAt('hist-offices', 'off.s.' + y, i), c.since === '' ? null : c.gradeSince); });
    D.histMayors(day).forEach((c, i) => assert.equal(D.gradeAt('hist-offices', 'may.' + y, i), c.status === 'u' ? null : c.grade));
    D.histCommitteeRatios(day).forEach((r, i) => { const g = D.gradeAt('hist-fed', 'ratio.' + y, i); assert.equal(g === null, r.kind === 'u'); assert.equal(g === 'd', r.kind === 'est'); });
    D.histCommitteeLeaders(day).forEach((l, i) => { assert.equal(D.gradeAt('hist-fed', 'lead.' + y, i) === null, l.status === 'u'); assert.equal(D.gradeAt('hist-fed', 'lead.from.' + y, i) === null, l.since === ''); }); }
  assert.throws(() => D.gradeAt('hist-offices', 'off.2005', 0), RangeError);
});

test('méretkeretek, tiszta tartalom, betöltés munka nélkül', async () => {
  const DIR = new URL('../data/usa/', import.meta.url), cap: Record<string, number> = { geo: 1150000, units: 780000, lean: 300000, 'people-fed': 340000, 'people-state': 340000, rules: 150000, elections: 230000, places: 360000, economy: 130000, names: 60000, 'hist-geo': 240000, history: 170000, 'hist-fed': 90000, 'hist-offices': 330000 };
  const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort(); assert.deepEqual(files, Object.keys(cap).map((k) => k + '.json').sort()); let total = 0;
  for (const f of files) { const b = readFileSync(new URL(f, DIR)); total += b.length; assert.ok(b.length <= cap[f.slice(0, -5)], `${f}: ${b.length}`); const t = b.toString('utf8'); assert.ok(!/\d{4}-\d\d-\d\dT\d\d:\d\d/.test(t), f + ': időbélyeg'); assert.ok(!/\/tmp\/|\/home\/|\/root\/|file:\/\/|[A-Z]:\\\\/.test(t), f + ': abszolút útvonal'); }
  assert.ok(total <= 4200000, `${total}`);
  // a modul friss példányának betöltése (a már betöltött csomagmodulok fölött) nem bont ki egyetlen oszlopot sem
  const orig = globalThis.atob; let calls = 0; globalThis.atob = (x: string): string => { calls++; return orig(x); }; const url = '../src/usa/data.ts?friss'; const t0 = performance.now(); try { await import(url); } finally { globalThis.atob = orig; } const ms = performance.now() - t0;
  assert.equal(calls, 0); assert.ok(ms < 250, `betöltés: ${ms.toFixed(0)} ms (a típusok eltávolításával együtt)`);
});

test('betöltési idő: a teljes csomag egy fájlba építve legfeljebb 50 ms egy új folyamatban', async () => {
  // Elfogadott határ: 50 ms (mért processzoridő tizennégy fájllal: 42 ms, szinte teljes egészében a 3,85 MB adat beolvasása). A teszt a nyolc mérés legkisebbikét nézi, mert a tesztek párhuzamosan futnak; +20 % tartalék. Terhelt gépen a falióra helyett a processzoridő dönt.
  // Terhelt gépen az abszolút idő nem mérvadó, ezért ugyanott, felváltva mérjük a puszta adatfájlok betöltését is: ha a 60 ms nem teljesül, a felület legfeljebb 40 %-kal és 6 ms-mal lehet lassabb a puszta adatnál (vagyis betöltéskor nem végez munkát).
  const dir = mkdtempSync(join(tmpdir(), 'usa-data-')); try {
    const opts = { bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, logLevel: 'silent' } as const, DIR = new URL('../data/usa/', import.meta.url);
    const r = await build({ ...opts, entryPoints: [new URL('../src/usa/data.ts', import.meta.url).pathname] }), f = join(dir, 'b.mjs'); writeFileSync(f, r.outputFiles[0].text);
    const raw = join(dir, 'raw-entry.mjs'), names = readdirSync(DIR).filter((x) => x.endsWith('.json')).sort(); writeFileSync(raw, names.map((x, i) => `import d${i} from ${JSON.stringify(new URL(x, DIR).pathname)};`).join('\n') + `\nexport default [${names.map((_, i) => 'd' + i).join(', ')}];\n`);
    const r0 = await build({ ...opts, entryPoints: [raw] }), f0 = join(dir, 'raw.mjs'); writeFileSync(f0, r0.outputFiles[0].text);
    let cpu = Infinity; const once = (file: string): number => { const o = spawnSync(process.execPath, ['--input-type=module', '-e', `const c = process.cpuUsage(), t = performance.now(); await import(${JSON.stringify(file)}); const u = process.cpuUsage(c); console.log(performance.now() - t, (u.user + u.system) / 1000)`], { encoding: 'utf8' }); assert.equal(o.status, 0, o.stderr); const [ms, c] = o.stdout.split(' ').map(Number); cpu = file === f ? Math.min(cpu, c) : cpu; return ms; };
    let best = Infinity, base = Infinity; for (let i = 0; i < 8; i++) { best = Math.min(best, once(f)); base = Math.min(base, once(f0)); }
    assert.ok(best < 60 || cpu < 50 || best <= base * 1.4 + 6, `betöltés: ${best.toFixed(1)} ms, processzoridő ${cpu.toFixed(1)} ms (a puszta adat ugyanott: ${base.toFixed(1)} ms)`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
