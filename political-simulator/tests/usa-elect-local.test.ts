/** Helyi választások: időpontok és pártjelleg, naptár, egy választási nap hatása az oszlopokra, valós személyek zárt eseménylistája, megüresedés, meghatározottság, hosszú távú statisztika, sebesség. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, weekday, ymd } from '../src/core/calendar.ts';
import { initUs, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { counted, isReal } from '../src/usa/log.ts';
import { DC, OF, USPS, parseOffice, stOf } from '../src/usa/office.ts';
import { schedule } from '../src/usa/calendar.ts';
import { ABSENT } from '../src/usa/cols.ts';
import { yearAt } from '../src/usa/util.ts';
import { electionDay, nextRegular, setRule } from '../src/usa/rules.ts';
import { bodySeats, holder, putSeat, schoolOffset, vacate } from '../src/usa/seats.ts';
import { rebaseTop } from '../src/usa/voters.ts';
import { countyCols, mayorRows, placeCol, placeIndexByGeoid, schoolCount } from '../src/usa/data.ts';
import { localElectionDay, nextMayoral, partisan } from '../src/usa/elect-local.ts';

setStrict(true);
const fresh = (seed: string): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const to = (w: World, day: number): World => { while (w.day < day) labStep(w); return w; };
const localKind = (of: string): boolean => !of.startsWith('B:') && ['M', 'CE', 'SH', 'DA', 'CB', 'CC', 'SB'].includes(parseOffice(of).k);
const NOV27 = electionDay(2027), APR27 = dayOf(2027, 4, 6);
const START = fresh('usa-elect-local');
const AFTER = to(copy(START), NOV27 + 1); // két tavaszi nap és az első novemberi helyi választás után

test('időpontok: dokumentált városi évek, tavaszi, páros és páratlan évi tagállamok', () => {
  const w = START, city = (g: string): number => placeIndexByGeoid(g), d = (g: string): string => { const t = ymd(nextMayoral(w, city(g), w.day)); return `${t.y}-${t.m}-${t.d}`; };
  assert.equal(d('3651000'), '2029-11-6'); // New York
  assert.equal(d('1714000'), '2027-4-6'); // Chicago
  assert.equal(d('0644000'), '2030-11-5'); // Los Angeles
  assert.equal(d('1150000'), '2030-11-5'); // a főváros a G:DC kulcs ciklusával
  for (const m of mayorRows()) if (m.nextElection > 0 && m.place >= 0) assert.equal(ymd(nextMayoral(w, m.place, w.day)).y, m.nextElection);
  const day = (st: string, y: number): number => localElectionDay(w, stOf(st), y);
  assert.equal(day('IL', 2027), APR27); assert.equal(weekday(day('WI', 2029)), 2); assert.equal(ymd(day('TX', 2027)).m, 5); assert.equal(weekday(day('TX', 2027)), 6);
  assert.equal(day('CA', 2028), electionDay(2028)); assert.equal(day('CA', 2027), 0, 'Kaliforniában páratlan évben nincs rendes helyi választás');
  assert.equal(day('OH', 2027), electionDay(2027)); assert.equal(day('TX', 2028), electionDay(2028), 'városi választás híján a megyei tisztségek napja');
  for (let st = 0; st < USPS.length; st++) for (let y = 2027; y < 2032; y++) { const x = localElectionDay(w, st, y); assert.ok(x === 0 || ymd(x).y === y); }
});

test('pártjelleg: a szabályból, a nagyvárosoknál a dokumentált jellegből', () => {
  const w = START, C = countyCols(), cty = (st: string): number => C.st.findIndex((s) => s === stOf(st));
  assert.equal(partisan(w, OF.mayor(placeIndexByGeoid('3651000'))), true); assert.equal(partisan(w, OF.mayor(placeIndexByGeoid('1714000'))), false);
  assert.equal(partisan(w, OF.cty('SH', cty('TX'))), true); assert.equal(partisan(w, OF.cty('SH', cty('CA'))), false);
});

test('naptár: nincs ismétlés, nincs általános választási napra eső helyi tétel; szabályváltozás után újraépül', () => {
  const w = copy(START), us = w.us!, items = (): string[] => us.el.cal.filter((d) => d[1] === 'local').map((d) => d[0] + '/' + d[2]);
  assert.equal(new Set(items()).size, items().length); assert.ok(items().includes(APR27 + '/IL')); assert.ok(us.el.cal.every((d) => d[1] !== 'local' || (d[0] > w.day && d[0] <= w.day + 800)));
  assert.ok(items().some((x) => x.includes('/pl:')), 'a tagállam rendjétől eltérő évben választó városok külön tételt kapnak');
  const before = items(); run('year', w); assert.deepEqual(items(), before, 'az újraépítés nem változtat');
  const tx = stOf('TX'), may = localElectionDay(w, tx, 2027), i = us.loc.city.findIndex((_, k) => placeCol('st')[k] === tx && us.loc.city[k].up === may);
  setRule(w, tx, 'muni.time', 'e', ['a próba szabályváltozása']);
  assert.ok(!items().includes(may + '/TX')); assert.equal(us.loc.city[i].up, nextMayoral(w, i, w.day)); assert.ok(us.loc.city[i].up > may); assert.deepEqual(validate(w), []);
  // általános választási nap kiírása után a rá eső helyi tételek megszűnnek
  schedule(w, electionDay(2028), 'gen', '2028'); schedule(w, electionDay(2028), 'local', 'CA'); run('year', w);
  assert.ok(!items().includes(electionDay(2028) + '/CA')); assert.ok(us.el.cal.some((d) => d[0] === electionDay(2028) && d[1] === 'gen'));
});

test('egy év választásai: csak a soron lévő helyek változnak, a nem létező tisztségek nem', () => {
  const a = START.us!, b = AFTER.us!, C = countyCols(), n1 = a.loc.city.length; let moved = 0;
  assert.deepEqual(validate(AFTER), []); assert.deepEqual(validate(to(copy(AFTER), dayOf(2028, 2, 1))), []);
  const last = (of: string): boolean => { const d = nextRegular(START, of, START.day); return d > 0 && d <= NOV27; };
  for (const [k, f] of [['CE', 'ex'], ['SH', 'sh'], ['DA', 'da']] as const) for (let i = 0; i < C.st.length; i++) {
    assert.equal(a.cty[f][i] === ABSENT, b.cty[f][i] === ABSENT); const y = yearAt(b.cty.y[f], i);
    if (y === 2027) { moved++; assert.ok(last(OF.cty(k, i)), `${k}:${i}`); } else assert.equal(b.cty[f][i], a.cty[f][i]);
  }
  for (let j = 0; j < a.loc.t2.m.length; j += 7) if (last(OF.mayor(n1 + j))) { if (!a.loc.h[OF.mayor(n1 + j)]) { assert.equal(yearAt(b.loc.t2.y, j), 2027); assert.notEqual(b.loc.t2.o[j], '?'); moved++; } } else { assert.equal(yearAt(b.loc.t2.y, j), yearAt(a.loc.t2.y, j)); assert.equal(b.loc.t2.m[j], a.loc.t2.m[j]); }
  for (let i = 0; i < schoolCount(); i += 5) for (let s = 0; s < bodySeats('SB', i).n; s++) { const y = yearAt(b.loc.sb.y, schoolOffset(i) + s); assert.equal(y === 2027, last(OF.school(i, s))); }
  for (let i = 0; i < n1; i++) for (let s = 0; s < b.loc.city[i].cs.p.length; s++) if (yearAt(b.loc.city[i].cs.y, s) === 2027 && !last(OF.council(i, s))) assert.equal(b.loc.city[i].cs.o[s], '-', 'soron kívül csak a feljebb lépett tag helye változhat');
  assert.ok(moved > 300);
  // a városvezetők helyén mindenütt áll valaki, és pártonkívüli tisztségre választott új betöltő helye nem kap pártot
  b.loc.city.forEach((c, i) => { if (c.al) return; assert.notEqual(c.m.h, ''); if (c.m.h[0] === 'f') assert.equal(c.m.p === '~', !partisan(AFTER, OF.mayor(i)), 'M:' + i); });
});

test('a pártonkívüli testületek aránya becslés marad, a helyenként vezetett testület és az összesített arány egyezik', () => {
  const us = to(copy(AFTER), electionDay(2028) + 1).us!; let n = 0;
  for (const k of Object.keys(us.cty.bs)) { const p = us.cty.bs[+k].p; assert.equal(p.length, bodySeats('CB', +k).n); n++; }
  assert.ok(n > 400, `${n} megyei testület`); assert.ok(/[A-Za-z0-9]/.test(us.cty.bd));
});

test('valós személy: csak a betöltött tisztségében marad, onnan csak ciklushatáron és megengedett állomással távozik', () => {
  const at = (w: World): Map<string, string> => { const m = new Map<string, string>(), us = w.us!; us.loc.city.forEach((c, i) => { if (!c.al && isReal(c.m.h)) m.set('M:' + i, c.m.h); }); for (const k of Object.keys(us.loc.h)) if (isReal(us.loc.h[k])) m.set(k, us.loc.h[k]); for (const c of Object.keys(us.cty.h)) for (const k of Object.keys(us.cty.h[+c])) if (isReal(us.cty.h[+c][k])) m.set(k + ':' + c, us.cty.h[+c][k]); return m; };
  const w = to(copy(AFTER), dayOf(2032, 1, 2)), a = at(START), b = at(w), pend = new Set(START.us!.nx.map((e) => e.of + e.h)); let kept = 0, re = 0, lost = 0;
  for (const [of, pid] of b) { assert.ok(a.get(of) === pid || pend.has(of + pid), `${of}: ${pid}`); kept++; }
  assert.ok(kept > 0.3 * a.size && kept < 0.9 * a.size, `${kept}/${a.size}`);
  for (const id of Object.keys(w.us!.ppl.r)) for (const s of w.us!.ppl.r[id].car) if (localKind(s[2])) {
    assert.ok('ERDPTXS'.includes(s[1])); if (s[1] === 'R') re++; if (s[1] === 'D' || s[1] === 'P') lost++;
    if (s[1] === 'P') assert.ok(partisan(w, s[2]), 'pártonkívüli tisztségnél nincs előválasztás');
  }
  assert.ok(re > 5 * lost && lost > 0, `${re} újraválasztás, ${lost} vereség`); assert.equal(w.us!.log.bad, 0); assert.deepEqual(validate(w), []);
});

test('megüresedés: a tanács tagja lép a polgármester helyére, a tömörített hely kinevezettet kap', () => {
  const w = to(copy(AFTER), electionDay(2029) + 60), us = w.us!, y = ymd(w.day).y;
  const i = us.loc.city.findIndex((c, k) => !c.al && c.m.h[0] === 'f' && !us.nx.some((e) => e.of === 'M:' + k) && [0, 1, 2, 3, 4].some((s) => yearAt(c.cs.y, s) > 0) && !partisan(w, OF.mayor(k))), old = us.loc.city[i].m.h, y0 = us.loc.city[i].cs.y;
  vacate(w, OF.mayor(i), 'resign', { why: ['próba'] }); const m = us.loc.city[i].m;
  assert.ok(m.h[0] === 'f' && m.h !== old); assert.equal(m.p, '~'); assert.equal(m.by, 'succ'); assert.match(us.ppl.a[m.h].lk ?? '', new RegExp(`^~CC:${i}-`));
  const s = Number(us.ppl.a[m.h].lk!.split('-')[1].split('@')[0]); assert.notEqual(us.loc.city[i].cs.y, y0); assert.ok(yearAt(us.loc.city[i].cs.y, s) === y);
  const c = [...us.cty.sh].findIndex((ch, k) => ch !== '!' && !us.cty.h[k]?.SH); putSeat(w, OF.cty('SH', c), '-', 0, '?');
  const h = holder(us, OF.cty('SH', c))!; assert.ok(h.h); assert.equal(yearAt(us.cty.y.sh, c), y); assert.deepEqual(validate(w), []);
  // a főváros vezetőjének utódlása nem ennek a modulnak a dolga
  assert.equal(us.loc.city.findIndex((x) => x.al === 'G:DC'), [...placeCol('st')].findIndex((x) => x === DC));
});

test('időközi választás egyetlen helyi tisztségre', () => {
  const w = to(copy(AFTER), NOV27 + 40), us = w.us!, C = countyCols(), c = [...C.st].findIndex((s, i) => USPS[s] === 'OH' && us.cty.sh[i] !== '!' && !us.cty.h[i]?.SH), before = us.cty.sh;
  schedule(w, w.day + 5, 'special', OF.cty('SH', c)); schedule(w, w.day + 5, 'special', 'M:200'); assert.equal(nextMayoral(w, 200, w.day), w.day + 5); const real = us.loc.city[200].m.h;
  to(w, w.day + 6); assert.ok(yearAt(us.cty.y.sh, c) >= 2027); for (let i = 0; i < before.length; i++) if (i !== c) assert.equal(us.cty.sh[i], before[i]);
  if (isReal(real)) assert.equal(us.loc.city[200].m.h, real); assert.deepEqual(validate(w), []);
});

test('a két országos tömb helycseréje után az egyszemélyes tisztségek tömbjelei is fordulnak', () => {
  const w = copy(AFTER), us = w.us!, m0 = us.loc.t2.m, sh = us.cty.sh, [a, b] = us.env.top; rebaseTop(w, b, a); run('year', w);
  let n = 0; for (let i = 0; i < m0.length; i++) if (m0[i] === 'A' || m0[i] === 'B') { n++; assert.equal(us.loc.t2.m[i], m0[i] === 'A' ? 'B' : 'A'); } else assert.equal(us.loc.t2.m[i], m0[i]);
  assert.ok(n > 100); assert.equal(us.cty.sh.replace(/[AB]/g, ''), sh.replace(/[AB]/g, ''));
});

test('meghatározottság: két futás és a mentésen átvitt futás egyezik; a tagállamok feldolgozási sorrendje közömbös', () => {
  const b = to(copy(to(copy(START), NOV27 - 1)), NOV27 + 1); assert.equal(JSON.stringify(b.us), JSON.stringify(AFTER.us));
  const go = (order: string[]): string => { const w = copy(to(copy(START), APR27 - 1)); w.day = APR27; for (const s of order) run('due:local', w, s); const u = w.us!; return JSON.stringify([u.loc.t2, u.loc.sb, u.loc.city.map((c) => [c.cs, c.m.p, c.up]), u.nx.map((e) => [e.of, e.p, e.m])]); };
  assert.equal(go(['IL', 'MO', 'OK', 'WI']), go(['WI', 'OK', 'MO', 'IL']));
});

test('negyven év: a hivatalban lévők helyben maradása, eredetek, ellenőrzők, a választási nap költsége', () => {
  const w = copy(AFTER), us = w.us!, ms: number[] = [], ref: number[] = [], K = ['lo.known', 'lo.ran', 'lo.kept', 'lo.m.known', 'lo.m.ran', 'lo.m.kept']; let base: number[] | null = null;
  while (w.day < dayOf(2067, 1, 10)) {
    const day = us.el.cal.some((x) => x[0] === w.day + 1 && x[1] === 'local'), t = performance.now(); labStep(w); const d = ymd(w.day); if (day && d.y > 2030 && d.m < 6) { ms.push(performance.now() - t); const t2 = performance.now(); JSON.parse(JSON.stringify(us)); ref.push(performance.now() - t2); }
    if (d.y === 2033 && !base) base = K.map((k) => counted(us, k));
    if (d.d === 9 && d.m === 11 && d.y % 4 === 1) assert.deepEqual(validate(w), []);
  }
  const [known, ran, kept, mKnown, mRan, mKept] = K.map((k, i) => counted(us, k) - base![i]);
  // modellfeltevés: az induló polgármesterek 80–90%-át választják újra; a visszavonulókkal együtt a helyek nagyobbik fele, de nem szinte mindegyike marad ugyanannál a betöltőnél
  assert.ok(mKept / mRan > 0.8 && mKept / mRan < 0.95, `újraválasztott polgármesterek: ${mKept / mRan}`); assert.ok(kept / ran > 0.8 && kept / ran < 0.97, `újraválasztott helyi tisztségviselők: ${kept / ran}`);
  assert.ok(kept / known > 0.6 && kept / known < 0.88, `helyben maradás: ${kept / known}`); assert.ok(mKept / mKnown > 0.6 && mKept / mKnown < 0.88, `polgármesterek: ${mKept / mKnown}`);
  assert.ok(!us.loc.city.some((c) => !c.al && isReal(c.m.h))); assert.equal(Object.keys(us.loc.h).filter((k) => isReal(us.loc.h[k])).length, 0);
  // eredet: a polgármesterek jelentős része a tanácsból, a seriffek túlnyomó része a közéleten kívülről jön
  const share = (s: string, c: string): number => { let n = 0; for (const x of s) if (x === c) n++; return n / s.length; };
  assert.ok(share(us.loc.t2.o, 'c') > 0.35 && share(us.loc.t2.o, 'c') < 0.6); assert.ok(share(us.cty.o.sh, '-') > 0.75);
  assert.ok(us.loc.city.some((c) => us.ppl.a[c.m.h]?.lk?.startsWith('~CC:')), 'van a tanácsból feljebb lépett nagyvárosi polgármester');
  // a tavaszi választási nap költsége ugyanabban a folyamatban mért viszonyítási munkához (az állapot JSON-köre) képest: terhelt gépen az abszolút korlát nem mérvadó
  const mid = (a: number[]): number => a.sort((x, y) => x - y)[a.length >> 1]; assert.ok(mid(ms) < 3 * mid(ref), `helyi választási nap mediánja ${mid(ms).toFixed(1)} ms, viszonyítás ${mid(ref).toFixed(1)} ms`);
});
