/** A dokumentált amerikai kezdőállapot (2027. január 1.): a pillanatkép számai, a függő változások napról napra, a megnevezetlen helyek szabályai, a valós személyek szabálya, az adatcsomag ujjlenyomata. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { iso, parseDay } from '../src/core/calendar.ts';
import { initUs, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { packDigest, rakeSeats, startDays, startSummary, supported } from '../src/usa/start.ts';
import { holder, tallyFed, tallyStates } from '../src/usa/seats.ts';
import { DC, OF, USPS, stOf } from '../src/usa/office.ts';
import { isReal } from '../src/usa/log.ts';
import * as D from '../src/usa/data.ts';
import type { UsState } from '../src/usa/types.ts';

setStrict(true);
const DEM = 'USA-0', REP = 'USA-1';
const day = (s: string): number => parseDay(s);
const fresh = (seed = 'usa-start'): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const upTo = (w: World, s: string): World => { while (w.day < day(s)) labStep(w); return w; };
const who = (us: UsState, of: string): string => { const h = holder(us, of)?.h ?? 'nincs'; return isReal(h) ? D.realAt(D.realByKey(h.slice(1))).name : h; };
const fed = (us: UsState): { H: number[]; S: number[]; del: number[] } => {
  const h = tallyFed(us, 'H'), s = tallyFed(us, 'S');
  return { H: [h.seats[DEM] ?? 0, h.seats[REP] ?? 0, h.ind, h.vac], S: [s.seats[DEM] ?? 0, s.seats[REP] ?? 0, s.ind, s.vac], del: [DEM, REP].map((p) => us.fed.del.filter((d) => d.h && d.p === p).length) };
};
const govs = (us: UsState): number[] => { const g = tallyStates(us).gov; return [g[DEM] ?? 0, g[REP] ?? 0]; };

test('kezdőnapi pillanatkép: Kongresszus, kormányzók, bíróság, kormány', () => {
  const us = fresh().us!;
  assert.deepEqual(validate(fresh()), []);
  assert.deepEqual(fed(us), { H: [213, 217, 1, 4], S: [46, 52, 2, 0], del: [3, 3] });
  assert.deepEqual(us.fed.hou.filter((s) => !s.h).map((s) => us.st[s.st].id + s.d).sort(), ['CA34', 'CO4', 'FL20', 'TX23']);
  for (const s of us.fed.hou) if (!s.h) assert.ok(s.vac && s.vac < us.d0 && s.p !== '?', 'betöltetlen hely napja és utolsó pártja');
  assert.deepEqual(govs(us), [25, 25]);
  assert.ok(isReal(us.fed.pres.h) && us.fed.pres.p === REP && us.fed.pres.until === day('2029-01-20'));
  assert.equal(us.fed.sc.j.length, 9); assert.equal(us.fed.sc.j[0].cj, 1);
  assert.deepEqual([us.fed.sc.j.filter((j) => j.by === REP).length, us.fed.sc.j.filter((j) => j.by === DEM).length], [6, 3]);
  assert.equal(us.fed.cab.length, 22); assert.ok(us.fed.cab.every((c) => isReal(c.h) && c.stt === 'conf' && c.doc === 1));
  // a kezdőállapot dokumentált jelű, naplóbejegyzés és pályaállomás nélkül
  for (const o of [us.fed.pres, us.fed.vp, ...us.fed.sen, ...us.fed.hou.filter((s) => s.h)]) assert.equal(o.doc, 1);
  assert.deepEqual(us.ppl.r, {}); assert.equal(us.log.e.length, 0);
});

/**
 * A dokumentált számok naponta, a kutatási jegyzetekből (facts-federal-2026.md: 1.1, 1.5 és 2. szakasz; facts-states-2026.governors.csv: next_term_starts). Soronként az a nap, amelytől a sor érvényes:
 * képviselőház és Szenátus [demokrata, republikánus, független, betöltetlen], küldöttek [D, R], kormányzók [D, R]. A megválasztott 120. Kongresszus: 260 D és 175 R, illetve 54 D, 44 R és 2 független.
 *  - január 3.: az új Kongresszus; Klobuchar szenátor lemond (a helye egy napig üres); január 4.: a kinevezett utódja lép be, ezért a képviselőházi helye (MN-3) megüresedik;
 *  - január 16.: a megválasztott tennesseei kormányzó beiktatása, a szenátusi helye megüresedik (az utód nincs dokumentálva). A tagállami jegyzet és az adatcsomag napja január 16., a szövetségi jegyzeté január 17.;
 *  - kormányzói pártváltások: Nevada (4.), Ohio (11.), Georgia és Iowa (12.), Texas (19.).
 */
const DAYS: readonly { from: string; H: number[]; S: number[]; del: number[]; gov: number[] }[] = [
  { from: '2027-01-01', H: [213, 217, 1, 4], S: [46, 52, 2, 0], del: [3, 3], gov: [25, 25] },
  { from: '2027-01-03', H: [260, 175, 0, 0], S: [53, 44, 2, 1], del: [4, 2], gov: [25, 25] },
  { from: '2027-01-04', H: [259, 175, 0, 1], S: [54, 44, 2, 0], del: [4, 2], gov: [26, 24] },
  { from: '2027-01-11', H: [259, 175, 0, 1], S: [54, 44, 2, 0], del: [4, 2], gov: [27, 23] },
  { from: '2027-01-12', H: [259, 175, 0, 1], S: [54, 44, 2, 0], del: [4, 2], gov: [29, 21] },
  { from: '2027-01-16', H: [259, 175, 0, 1], S: [54, 43, 2, 1], del: [4, 2], gov: [29, 21] },
  { from: '2027-01-19', H: [259, 175, 0, 1], S: [54, 43, 2, 1], del: [4, 2], gov: [30, 20] },
];
/** Az új kormányzók (és a fővárosi polgármester) a dokumentált kezdőnapjuk szerint. A január 1-jén kezdődő ciklusokat az első szimulált nap (január 2.) hajtja végre. */
const GOVS: Readonly<Record<string, string>> = {
  '2027-01-02': 'DC MI NM', '2027-01-04': 'CA GU MN NV VI WI WY', '2027-01-05': 'FL RI', '2027-01-06': 'ME', '2027-01-11': 'KS MP OH OK', '2027-01-12': 'CO GA IA', '2027-01-13': 'SC', '2027-01-16': 'TN', '2027-01-18': 'AL', '2027-01-19': 'TX',
};

test('a függő változások napról napra (2027. január 1. – február 1.): minden nap a dokumentált számok', () => {
  const w = fresh(), us = w.us!, holders = (): string[] => us.st.map((u) => u.off.G?.h ?? ''); let prev = holders(), days = 0;
  for (;;) {
    const d = iso(w.day), e = DAYS.filter((x) => x.from <= d).at(-1)!; assert.deepEqual({ ...fed(us), gov: govs(us) }, { H: e.H, S: e.S, del: e.del, gov: e.gov }, d); days++;
    assert.equal(e.H[0] + e.H[1] + e.H[2] + e.H[3], 435); assert.deepEqual(validate(w), [], d);
    const now = holders(); assert.equal(us.st.filter((_, i) => now[i] !== prev[i]).map((u) => u.id).sort().join(' '), GOVS[d] ?? '', d + ': új kormányzók'); prev = now;
    if (w.day >= day('2027-02-01')) break; labStep(w);
  }
  assert.equal(days, 32);
  assert.equal(us.fed.cong.no === 0 || us.fed.cong.no === 120, true);
  assert.equal(who(us, 'S:MN-1'), 'Kelly Morrison'); assert.equal(us.fed.sen.find((s) => s.st === stOf('MN') && s.cl === 1)!.app, 1);
  assert.equal(us.fed.sen.find((s) => s.st === stOf('MN') && s.cl === 1)!.sp, day('2027-11-02'), 'a minnesotai időközi választás napja');
  assert.equal(holder(us, 'H:MN-3')!.h, ''); assert.equal(who(us, 'G:MN'), 'Amy Klobuchar'); assert.equal(who(us, 'G:TN'), 'Marsha Blackburn'); assert.equal(holder(us, 'S:TN-1')!.h, '');
  assert.equal(us.nx.filter((e) => e.src === 'pend' && e.d <= w.day).length, 0, 'minden esedékes tétel hatályba lépett');
});

test('nem megnevezett győztes: a tisztség nem marad a korábbi betöltőnél, és senki nem kerül a helyére kitaláltként', () => {
  const w = upTo(fresh(), '2027-02-01'), us = w.us!;
  const named = new Set(D.pendingTransitions(us.d0).filter((r) => r.kind === 'officer' && r.act === 'in').map((r) => r.key));
  for (const o of D.officerRows()) {
    if (o.kind !== 'A' || o.selection !== 'e' || o.termEndYear !== 2026 || named.has('AO:' + USPS[o.st])) continue;
    if (o.st === stOf('ND')) continue; // az új ciklus december 15-én, a kezdőnap előtt megkezdődött: a névsor már ezt tükrözi
    const h = holder(us, OF.st('AG', o.st))!; assert.ok(h.h === '?' && h.p === '?', USPS[o.st] + ' ' + JSON.stringify(h));
  }
  for (const e of us.log.e) if (e.k === 'st.off') assert.ok(!e.p?.length, 'az összesítő sor nem nevez meg személyt');
});

test('kamarák: létszám, dokumentált összesítés, megnevezett tag csak dokumentált névsorból', () => {
  const w = fresh(), us = w.us!, C = D.stateChambers(), I = D.chamberInfo(); let up = 0, low = 0;
  const check = (after: boolean): void => C.forEach((c, row) => {
    const ch = us.st[c.st].leg.find((x) => x.k === c.kind)!; assert.equal(ch.n, c.seats); assert.equal(ch.p.length, c.seats); assert.equal(ch.r.length, c.seats); assert.equal(ch.y.length, 2 * c.seats);
    if (!I[row].named2027 && !after) { assert.deepEqual(ch.h, {}, ch.k + us.st[c.st].id); assert.ok(!ch.r.includes('1')); }
    if (I[row].named2027 && !after) for (const i of Object.keys(ch.h)) assert.equal(ch.r[Number(i)], '1');
    if (after && c.hasRoster && !I[row].named2027 && I[row].totals2027 && !I[row].nonpartisan) {
      const m = (x: string): number => [...ch.p].filter((q) => q === x).length, t = I[row].totals2027!; assert.equal(m('0'), t.D, us.st[c.st].id + c.kind); assert.equal(m('1'), t.R, us.st[c.st].id + c.kind); assert.equal(m('-'), t.vacant);
    }
  });
  for (const c of C) { if (c.kind === 'U') up += c.seats; else low += c.seats; }
  assert.deepEqual([up, low], [2071, 5507]);
  check(false);
  const ne = us.st[stOf('NE')].leg; assert.equal(ne.length, 1); assert.equal(ne[0].p, '~'.repeat(49));
  for (const t of ['GU', 'MP', 'VI']) for (const ch of us.st[stOf(t)].leg) assert.match(ch.p, /^\?+$/);
  assert.deepEqual(us.st[stOf('AK')].leg.length, 2);
  upTo(w, '2027-03-01'); check(true);
  for (const ch of us.st[stOf('AK')].leg) assert.deepEqual(ch.ctl, [DEM, REP], 'alaszkai koalíció');
});

test('a helyek pártjának igazítása a dokumentált összesítéshez', () => {
  const p = rakeSeats([2, -1, 0.1, NaN, -3, 1], { D: 2, R: 2, I: 1 }, 1);
  assert.deepEqual(p, ['D', 'R', 'I', '', 'R', 'D']);
  assert.throws(() => rakeSeats([0, 0], { D: 1 }, 0), /nem egyezik/);
});

test('városok és megyék: név csak megbízható forrásjelöléssel, a főváros egyszer szerepel', () => {
  const w = fresh(), us = w.us!, n1 = D.placeTierCount(1), rows = new Map(D.mayorRows().map((m) => [m.place, m])); let named = 0;
  assert.equal(us.loc.city.length, n1); assert.equal(us.loc.t2.m.length, D.placeCount() - n1);
  us.loc.city.forEach((c, i) => { if (c.al) return; const r = rows.get(i); if (isReal(c.m.h)) { named++; assert.ok(r?.seatable); } else assert.equal(c.m.h, '?'); });
  assert.ok(named > 250, String(named));
  for (const k of Object.keys(us.loc.h)) assert.ok(rows.get(Number(k.slice(2)))!.seatable);
  const dc = us.loc.city.findIndex((c) => c.al === OF.st('G', DC)); assert.ok(dc >= 0);
  assert.equal(us.cty.ex.length, 3235); assert.match(us.cty.sh, /^[?!]+$/); assert.match(us.cty.da, /^[?!]+$/); assert.match(us.cty.bd, /^\?+$/);
  for (const c of Object.keys(us.cty.h)) { assert.deepEqual(Object.keys(us.cty.h[Number(c)]), ['CE']); assert.ok(D.countyHeadRows().find((x) => x.county === Number(c))!.executiveOffice); }
  // egy személy legfeljebb egy követett tisztséget tölt be
  const all: string[] = [us.fed.pres, us.fed.vp, ...us.fed.cab, ...us.fed.sc.j, ...us.fed.hou, ...us.fed.del, ...us.fed.sen, ...us.loc.city.filter((c) => !c.al).map((c) => c.m)].map((x) => x.h);
  for (const u of us.st) { for (const k of Object.keys(u.off)) all.push(u.off[k].h); for (const ch of u.leg) all.push(...Object.values(ch.h)); }
  all.push(...Object.values(us.loc.h)); for (const c of Object.values(us.cty.h)) all.push(...Object.values(c));
  const real = all.filter(isReal), dup = real.filter((x, i) => real.indexOf(x) !== i); assert.deepEqual(dup, []);
});

test('azonos magból azonos kezdőállapot; a mentés körbeér; két világ nem hat egymásra', () => {
  const a = fresh(), s = JSON.stringify(a.us), b = fresh(); assert.equal(JSON.stringify(b.us), s);
  labStep(a); labStep(a); labStep(a); assert.equal(JSON.stringify(b.us), s);
  const c = JSON.parse(JSON.stringify(b)) as World; for (let i = 0; i < 40; i++) { labStep(b); labStep(c); }
  assert.equal(JSON.stringify(c.us), JSON.stringify(b.us));
});

test('az adatcsomag ujjlenyomata: a táblák első n sorára számolható újra', () => {
  const us = fresh().us!, full = packDigest(); assert.deepEqual(us.pk, full); assert.equal(full.n.length, 8); assert.match(full.dig, /^[0-9a-f]{16}$/);
  assert.deepEqual(full.n.slice(1, 6), [3235, 4477, 876, 14441, full.n[5]]);
  assert.equal(packDigest(full.n).dig, full.dig);
  const less = full.n.map((x) => x - 1), p = packDigest(less); assert.notEqual(p.dig, full.dig); assert.deepEqual(p.n, less); assert.equal(packDigest(less).dig, p.dig);
  assert.deepEqual(packDigest(full.n.map((x) => x + 5)).n, full.n, 'a mentésnél rövidebb tábla a hosszból kiderül');
});

test('támogatott kezdőnapok és összefoglaló', () => {
  assert.ok(supported(day('2027-01-01'))); assert.ok(!supported(day('2025-01-20')));
  const s = startDays(); assert.equal(s.length, 1); assert.equal(s[0].day, D.START_DAY);
  const w = fresh(), a = startSummary(w); assert.ok(a.doc > 3000, String(a.doc)); assert.ok(a.est > 3000, String(a.est));
  assert.ok(a.pend.length > 40); assert.ok(a.pend.every((p, i) => p.d >= w.day && (!i || p.d >= a.pend[i - 1].d)));
  assert.ok(a.pend.some((p) => p.d === day('2027-01-03') && p.t.includes('Kongresszus')));
  // az összefoglaló nem nevez meg személyt
  const names = new Set(D.realNames()); for (const p of a.pend) for (const n of names) if (n.length > 9 && n.includes(' ') && p.t.includes(n)) assert.fail(n);
});

test('három év: érvényes állapot havonta, valós személyek csak dokumentált úton', () => {
  const w = fresh('usa-start-3y'), us = w.us!; let months = 0;
  const real0 = new Set(D.pendingTransitions(us.d0).filter((r) => r.act === 'in' && r.gi >= 0).map((r) => 'r' + D.realKey(r.gi)));
  for (const s of D.houseSeats(120)) if (s.gi >= 0) real0.add('r' + D.realKey(s.gi)); for (const s of D.senateSeats(120)) if (s.gi >= 0) real0.add('r' + D.realKey(s.gi)); for (const s of D.delegateSeats(120)) if (s.gi >= 0) real0.add('r' + D.realKey(s.gi));
  const ofs = [...us.fed.hou.map((s) => OF.house(s.st, s.d)), ...us.fed.sen.map((s) => OF.sen(s.st, s.cl)), ...us.st.flatMap((u, i) => Object.keys(u.off).map((k) => OF.st(k as 'G', i)))];
  const before = new Map(ofs.map((of) => [of, holder(us, of)!.h]));
  while (w.day < us.d0 + 3 * 365) { const m = iso(w.day).slice(0, 7); labStep(w); if (iso(w.day).slice(0, 7) !== m) { months++; assert.deepEqual(validate(w), [], iso(w.day)); } }
  assert.equal(months, 35); assert.equal(us.log.bad, 0);
  for (const of of ofs) { const h = holder(us, of)!.h; if (isReal(h) && h !== before.get(of)) assert.ok(real0.has(h) || (holder(us, of)!.by === 'succ' && us.ppl.r[h].car.some((s) => s[1] === 'S' && s[2] === of)), `${of}: nem dokumentált úton hivatalba lépett valós személy (${h})`); }
  for (const id of Object.keys(us.ppl.r)) for (const s of us.ppl.r[id].car) assert.match(s[1], /^[ERDPTXS]$/);
});
