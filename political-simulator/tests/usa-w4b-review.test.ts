/**
 * A 4b hullám átvizsgálásának leletei: rövid ciklusok és januári előválasztás a homokozóból, a választás és a beiktatás közötti leválás, a szövetségi választási napot átfogó felfüggesztés, más országok valós vezetőinek neve, a fiktív
 * szereplők jelölése a motor híreiben, a leállás arányos hatása, a költségvetési irányvonal eredete, a kis pártok eltérésének hatóköre, a felelősségre vonás alapjai, a normák nyugalmi szintje és a pártok saját szavazóihoz való kötődése.
 */
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { rngOf } from '../src/game/context.ts';
import type { World } from '../src/world/types.ts';
import { iso, parseDay, ymd } from '../src/core/calendar.ts';
import { militaryCoup } from '../src/polity/court.ts';
import { openUp } from '../src/polity/regime.ts';
import { HU, WORLD } from '../src/people/db.ts';
import { knownRealNames } from '../src/people/realnames.ts';
import { initUs, usDetach, usExec, usLoad, usOn, validate } from '../src/usa/index.ts';
import { labRun, labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isolate, run, type Mod } from '../src/usa/hooks.ts';
import { stOf } from '../src/usa/office.ts';
import { nameKey } from '../src/usa/namekey.ts';
import { isRealName } from '../src/usa/realkeys.ts';
import { create, nameOf, usName } from '../src/usa/people.ts';
import { found, polarisation } from '../src/usa/parties.ts';
import { baseShare } from '../src/usa/voters.ts';
import { normRest } from '../src/usa/evolution.ts';
import { electionDay } from '../src/usa/rules.ts';
import { FIC_MARK, usLog } from '../src/usa/log.ts';
import * as D from '../src/usa/data.ts';

setStrict(true);
afterEach(() => isolate(null));
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const lab = (seed: string): World => { const w = newGame({ seed, mode: 'sandbox', country: 'HUN' }); initUs(w); return w; };
const ok = (w: World, what = ''): void => assert.deepEqual(validate(w), [], `${iso(w.day)} ${what}`);
const go = (w: World, to: string, each?: () => void): void => { const e = parseDay(to); while (w.day < e) { tick(w); each?.(); } };
const deep = (seed: string, country = 'HUN'): World => newGame({ seed, mode: 'observer', country, us: true });

test('homokozó: egyéves megbízatás és januári előválasztás mellett a valós hivatalban lévők egymást követő ciklusai nem akasztják meg a léptetést', () => {
  // minden tagállamban a szélső érték: a kormányzói és törvényhozói ciklus 1 év, az előválasztás januárban; két szövetségi választáson át
  for (const [seed, rules] of [['rv1', { 'gov.term': 1, 'leg.l.term': 1 }], ['rv2', { 'prim.month.mid': 1, 'prim.month.pres': 1 }]] as const) {
    const w = lab(seed); let n = 0; for (let st = 0; st < 50; st++) for (const [key, v] of Object.entries(rules)) if (usExec(w, { c: 'sb-rule', scope: st, key, v }) === null) n++; assert.ok(n > 60, `${n} elfogadott parancs`);
    const end = parseDay('2030-12-01'); while (w.day < end) { labStep(w); if (ymd(w.day).d === 1) ok(w, seed); } assert.ok(w.us!.el.hist.filter((c) => c.h).length === 2);
  }
});

test('kitalált amerikai szereplő nem viselheti más ország valós vezetőjének vagy magyar közszereplőnek a nevét sem', () => {
  const w = deep('nv1', 'GBR'), us = w.us!, keys = new Set(WORLD.people.flatMap((p) => [p.n, p.en, p.an]).map((n) => nameKey(n ?? '')).filter(Boolean)); assert.ok(keys.size > 500);
  for (const p of HU.people.slice(0, 60)) { assert.ok(isRealName(p.n), p.n); assert.equal(create(w, { st: 3, party: '', key: 'H/' + p.n, name: p.n }), null, p.n); }
  for (const n of ['Mark Carney', 'Pedro Sanchez', 'Lawrence Wong', 'Philip Davis']) { assert.ok(isRealName(n), n); assert.equal(create(w, { st: 3, party: '', key: 'T/' + n, name: n }), null, n); }
  for (let i = 0; i < 40_000; i++) { const n = usName(us, 'minta/' + i, { st: i % 51, sx: (i % 2) as 0 | 1, b: 1940 + ((i * 7) % 70) }); assert.ok(!keys.has(nameKey(n)), n); }
  // fordítva: a motor kitalált szereplői névkulcs szerint sem egyeznek az adatcsomag személyeivel
  for (const c of Object.values(w.countries)) for (const a of Object.values(c.elite?.p ?? {})) if (!a.q) assert.ok(!knownRealNames().has(a.name), `${c.id}: ${a.name}`);
});

test('leválás a választás és a beiktatás között: a megválasztott elnök és a megválasztott Kongresszus kerül az országsorba, a valós elnök megbízatása nem nyúlik túl a cikluson', () => {
  const w = deep('d2'); go(w, '2028-11-20'); const at = ['2028-11-20', '2028-12-20', '2029-01-12'];
  for (const d of at) {
    go(w, d); const us = w.us!, c = w.countries.USA, e = us.el.ec!, cyc = us.el.hist.find((h) => h.k === 'pres' && h.y === 2028)!, won = us.nx.find((x) => x.of === 'P')?.h ?? cyc.pw!, pa = us.nx.find((x) => x.of === 'P')?.p ?? e.win ?? e.tk.find((t) => t.p === won)!.pa; assert.ok(c.leaderQ, 'a beiktatásig a valós elnök van hivatalban');
    const v = copy(w); v.us!.pk.dig = 'más'; usLoad(v); const r = v.countries.USA; assert.equal(v.us, undefined); assert.equal(r.leader, nameOf(us, won), d); assert.equal(r.leaderQ, undefined); assert.equal(r.headQ, undefined); assert.equal(iso(r.headUntil!), '2033-01-20'); assert.equal(r.headTerms, 1);
    assert.deepEqual(r.parties.filter((p) => p.inGov).map((p) => p.id), [pa]); assert.equal(r.headParty, pa); assert.equal(r.nextElection, electionDay(2030)); assert.equal(r.parties.reduce((s, p) => s + p.seats, 0), 435); assert.equal(Object.values(r.upper!.seats).reduce((s, n) => s + n, 0), 100); assert.equal(r.upper!.classes!.length, 3);
    for (const id of ['USA-0', 'USA-1']) assert.equal(r.parties.find((p) => p.id === id)!.seats, cyc.h![id], `${d} ${id}: a megválasztott összetétel`); assert.ok(r.elite!.p[r.elite!.hog!].name === r.leader && !r.elite!.p[r.elite!.hog!].q);
    if (d === at[1]) { go(v, '2030-12-01'); const rows = v.archive!.USA.filter((q) => q.sim && q.day > w.day); assert.deepEqual(rows.filter((q) => q.kind === 'head'), [], 'félidős évben nincs elnökválasztás'); assert.ok(rows.some((q) => q.kind === 'lower' && iso(q.day) === '2030-11-05')); go(v, '2032-11-10'); assert.ok(v.archive!.USA.some((q) => q.sim && q.kind === 'head' && iso(q.day) === '2032-11-02')); }
  }
  // ciklus közben a leválás nem cserél elnököt
  const z = deep('d2'); go(z, '2027-03-01'); const l = z.countries.USA.leader; usDetach(z, 'próba'); assert.equal(z.countries.USA.leader, l); assert.equal(iso(z.countries.USA.headUntil!), '2029-01-20');
});

test('felfüggesztés szövetségi választási napon át: nincs üres összesítés, nincs ellentmondó országos választás, és az újraindulás után sincs téves megüresedési jelzés', () => {
  const w = deep('l4'), c = w.countries.USA; go(w, '2028-08-10'); militaryCoup(w, c, rngOf(w, 'próba')); assert.equal(usOn(w), false); go(w, '2029-02-01'); const back = w.day; openUp(w, c, rngOf(w, 'próba'), 'restore', ['próba']);
  assert.ok(!w.us!.el.hist.some((h) => h.d === electionDay(2028) && (h.h ?? h.s ?? h.ev ?? h.pv) !== undefined), 'a meg nem tartott szövetségi választásról nem készül összesítés (a tagállami választásoké megmarad)');
  go(w, '2030-11-04', () => { if (ymd(w.day).d === 1 && w.day > back + 35) assert.equal(c.nextElection, electionDay(2030), 'a következő választás a törvényes szövetségi nap'); });
  assert.equal(w.us!.on, 1); ok(w, 'újraindulás'); const A = w.archive!.USA.filter((r) => r.sim && r.day > back && r.day < w.day && r.kind !== 'upper'); assert.deepEqual(A, [], 'a motor nem tart saját alapító választást');
  const e = w.us!.log.e.find((x) => x.k === 'succ' && x.d === w.day)!; assert.ok(e && /megbízottként/.test(e.t) && !/utódlási rend/.test(e.t + e.why.join()));
  go(w, '2030-11-05'); ok(w); assert.equal(w.archive!.USA.filter((r) => r.sim && r.day === w.day && r.kind === 'lower').length, 1); for (const d of ['2030-12-01', '2031-01-01', '2031-02-01', '2031-03-01', '2031-04-01', '2031-05-01']) { go(w, d); ok(w); }
});

test('hírek és kezdő sor: fiktív szereplő jelöléssel, küldött a tisztségével, a kezdő sor annak az eredménynek nevezve, ami', () => {
  const w = deep('h1', 'USA'); assert.match(w.archive!.USA[0].note!, /választás dokumentált eredménye.*2027\. 1\. 3\./); let del = 0;
  const p = create(w, { st: 5, party: 'USA-0', key: 'fiktív próba', fic: 1 })!; usLog(w, { k: 'person', lv: 'F', t: '{p0} próbabejegyzésben szerepel.', a: [p.id], why: ['próba 1'], wt: 1 }); tick(w);
  const n = w.nation.news.find((x) => x.title.includes(p.n)); assert.ok(n && n.title.includes(p.n + FIC_MARK), n?.title); go(w, '2027-01-06', () => { for (const x of w.nation.news) if (x.day === w.day && /küldött a Képviselőházban \([A-Z]{2}\)/.test(x.title)) del++; }); assert.ok(del > 0); assert.ok(!w.nation.news.some((x) => /: amerikai tisztségviselő/.test(x.title)));
});

test('a kormányzati leállás a napjai arányában hat, akkor is, ha két havi lépés között kezdődik és ér véget', () => {
  const at = (days: number, k: 'full' | 'part'): { demand: number; n: number } => { const w = deep('s1'); go(w, '2027-02-03'); const c = w.countries.USA; w.us!.fed.bud.shut = { from: w.day, k, blame: 0 }; for (let i = 0; i < days; i++) { w.day++; run('day', w); } delete w.us!.fed.bud.shut; const was = c.shocks.length; w.day = parseDay('2027-03-01'); run('month', w); const s = c.shocks.slice(was).filter((x) => x.key === 'demand'); return { demand: s.reduce((a, x) => a + x.v, 0), n: s.length }; };
  const a = at(12, 'full'), b = at(24, 'full'), h = at(12, 'part'), z = at(0, 'full'); assert.equal(z.n, 0); assert.ok(a.n === 1 && a.demand < 0, 'tizenkét napos leállás hatás nélkül maradt'); assert.ok(Math.abs(b.demand / a.demand - 2) < 0.01); assert.ok(Math.abs(h.demand / a.demand - 0.5) < 0.01);
});

test('költségvetési irányvonal: a hatályos szabályozás és az új elnök pártjának programja éri el a világmodellt, nem csak véletlen', () => {
  const base = deep('p1'); go(base, '2027-06-02'); const stance = (p: string): number => { const w = copy(base); w.us!.x!.voters!.hold = { p, d: w.day }; w.us!.fed.pres.p = p; run('month', w); return w.countries.USA.policyStance.fiscal; };
  assert.notEqual(stance('USA-0'), stance('USA-1')); const w = copy(base); w.countries.USA.policyStance.fiscal = 0; /* semleges kiindulás: a mutató −1 és 1 közé szorított, a kezdőérték közelében a változás csonkulna */ const f0 = w.countries.USA.policyStance.fiscal; isolate(['link', 'check']); w.us!.fed.pol[0] -= 0.05; run('month', w); const up = w.countries.USA.policyStance.fiscal - f0; assert.ok(up > 0.4 && up < 0.5, `magasabb adó, kisebb hiány: ${up}`);
  run('month', w); assert.ok(Math.abs(w.countries.USA.policyStance.fiscal - f0 - up) < 1e-9, 'ugyanaz a változás egyszer számít');
});

test('a kis pártok tagállami eltérése csak a dokumentált kis pártokra áll, a hivatalos eredménytáblából, és a 2024-es választás egyedi része elhalványul', () => {
  const w = lab('os1'), us = w.us!, x = us.x!.voters!, ny = stOf('NY'), dc = stOf('DC'), off = D.presOthers(2024); assert.ok(off.st[ny] > 0.005, 'New York hivatalos egyéb szavazatai');
  const ids = us.par.filter((p) => p.only === undefined).map((p) => p.id), small = (st: number): number => baseShare(w, 'st:' + st, ids, 'pres').slice(2).reduce((a, b) => a + b, 0); assert.ok(small(ny) > 0.002 && small(ny) < 0.015, `${small(ny)}`);
  const cu = us.par[0].cur.find((c) => c.end === undefined)!, p = found(w, { n: 'Próba Párt', s: 'Próba', pos: cu.pos, sty: cu.sty, from: 'USA-0', cu: cu.id, why: ['próba 1'] }); const all = ['USA-0', 'USA-1', p.id], share = (): number[] => { us.vv++; return [ny, dc].map((st) => baseShare(w, 'st:' + st, all)[2]); };
  const a = share(), keep = x.os!.slice(); x.os = x.os!.map(() => 0); const b = share(); assert.deepEqual(a, b, 'új párt erejét az eltérés nem érinti'); x.os = keep; us.vv++;
  const z = lab('os2'), q = z.us!.x!.voters!, was = q.os!.slice(); labRun(z, 3); const moved = q.os!.map((v, s) => Math.abs(v - was[s])); assert.ok(Math.max(...moved) > 0.02 && moved.filter((v) => v > 0).length > 45);
});

/** Kitalált elnök, ellenzéki Képviselőház; csak a Kongresszus modulja lép. */
function opposed(seed: string): World {
  isolate(null); const w = lab(seed), us = w.us!, MODS: Mod[] = ['congress', 'check']; isolate(MODS); const f = us.fed; us.nx = []; us.el.cal = us.el.cal.filter((c) => c[1] === 'fund' || c[1] === 'debt'); w.day = parseDay('2027-02-01');
  us.ppl.a.f99 = { id: 'f99', n: 'Próba Személy', sx: 0, b: 1970, g: 'g'.repeat(14), st: 1, p: 'USA-0', of: 'P', since: w.day - 900, car: [], fame: 0.5, q: 0 }; f.pres = { h: 'f99', p: 'USA-0', since: w.day - 900 };
  f.hou.forEach((s, i) => { s.p = i < 260 ? 'USA-1' : 'USA-0'; }); us.sv++; run('seated', w, 'B:cong'); us.x!.congress!.cd = us.x!.congress!.cd.map(() => 1e9); (us.x!.executive ??= { n: 0, eo: [], adm: { h: 'f99', p: 'USA-0', d: w.day - 900 }, rej: {} }).ov = []; return w;
}
/** Havi lépések `n` hónapon át; az első eljárás indoklása, ha indult. */
const proceed = (w: World, n: number, each?: () => void): string[] | null => { const us = w.us!; for (let i = 0; i < n; i++) { w.day += 31; each?.(); run('month', w); if (us.fed.imp) return us.fed.imp.why; } return null; };
test('felelősségre vonás: egy elvesztett per nem ad alapot, a döntés megtagadása és a vizsgálat akadályozása igen; a már eldöntött ügy nem használható újra', () => {
  const X = (w: World): NonNullable<NonNullable<World['us']>['x']> => w.us!.x!, mute = (w: World) => (): void => { delete X(w).congress!.ob; }; // az akadályozás kizárása
  const one = opposed('im1'); X(one).executive!.ov = [one.day]; assert.equal(proceed(one, 24, mute(one)), null, 'egyetlen megsemmisített rendelet');
  const df = (w: World, d0: number): void => { (X(w).federalism ??= { pol: [], mv: [], ref: [], md: [], d: [], s: [] }).df = { u: 'US', of: 'P', h: 'f99', sev: 0.9, d0, dom: 0, to: 0.5, dir: 1, why: ['próba 1'] }; };
  const two = opposed('im2'); df(two, two.day); const why = proceed(two, 36, mute(two)); assert.ok(why && /nem hajt végre egy bírósági döntést/.test(why[0]), String(why));
  const ob = opposed('im3'); X(ob).congress!.ob = [ob.day, 0.7]; const w3 = proceed(ob, 24); assert.ok(w3 && w3.some((s) => /akadályozás súlya/.test(s)));
  // lezárt eljárás után ugyanaz a megtagadás és ugyanaz a botrány nem indít újat, a súlyosbodó botrány igen
  const old = opposed('im4'); df(old, old.day - 100); X(old).congress!.impd = old.day; assert.equal(proceed(old, 36, mute(old)), null, 'a lezárás előtt kezdődött megtagadás');
  const sc = opposed('im5'); sc.us!.ppl.a.f99.sc = 0.5; X(sc).congress!.impd = sc.day; X(sc).congress!.imps = 0.5; assert.equal(proceed(sc, 36, mute(sc)), null, 'a már eldöntött botrány'); sc.us!.ppl.a.f99.sc = 0.95; assert.ok(proceed(sc, 48, mute(sc)), 'a súlyosbodó ügy');
  // ellenzéki vizsgálat nélkül (azonos többség) akadályozás sincs; valós elnöknél soha
  const own = opposed('im6'); own.us!.fed.hou.forEach((s, i) => { s.p = i < 260 ? 'USA-0' : 'USA-1'; }); own.us!.sv++; run('seated', own, 'B:cong'); proceed(own, 120); assert.equal(X(own).congress!.ob, undefined);
});

test('a normák nyugalmi szintje az állapotból következik: a kormányzó pártok elkötelezettsége és a közbizalom mozdítja', () => {
  const w = lab('nr1'), us = w.us!, r0 = normRest(w); assert.ok(Math.abs(us.x!.evolution!.np - r0) < 1e-4); for (const p of us.par.slice(0, 2)) { p.sty[0] = 0.2; p.sty[3] = 0.1; } assert.ok(normRest(w) < r0 - 0.15); const a = copy(w); a.countries.USA.eco.trust = 0.1; assert.ok(normRest(a) < normRest(w) - 0.04);
});

test('a két nagy párt programját a saját szavazóik tartják: összeérő programok szétválnak, a túl távoliak közelednek, rögzített küszöb nélkül', () => {
  const end = (k: number): [number, number] => { const w = lab('pp1'), us = w.us!; labRun(w, 1); const [a, b] = us.env.top.map((id) => us.par.find((p) => p.id === id)!), mid = a.pos.map((v, i) => (v + b.pos[i]) / 2); for (const p of [a, b]) { const to = p.pos.map((v, i) => mid[i] + k * (v - mid[i])), d = to.map((v, i) => v - p.pos[i]); for (const c of p.cur) { c.pos = c.pos.map((v, i) => Math.min(0.98, Math.max(0.02, v + d[i]))); c.nb = c.nb.map((v, i) => Math.min(0.97, Math.max(0.03, v + d[i]))); } p.pos = to; } us.vv++; const s = polarisation(us); labRun(w, 16); return [s, polarisation(us)]; };
  const near = end(0.2), far = end(1.5); assert.ok(near[1] > near[0] + 0.1, near.join(' → ')); assert.ok(far[1] < far[0] - 0.1, far.join(' → '));
});

test('a túlsúlyos áramlat kettéválik, ha van eltérő irányú ismert tagja; kiegyensúlyozott pártban nem', () => {
  const go1 = (big: number): number => { isolate(null); const w = lab('kv1'), us = w.us!, p = us.par[0], L = p.cur.filter((c) => c.end === undefined), n0 = us.log.s['par.curSplit'] ?? 0; for (let i = 0; i < 6; i++) create(w, { st: 3 + i, party: p.id, cu: L[0].id, key: 'távoli' + i, fame: 0.9, g: '____999' + (i % 2 ? '8AAA' : 'A888') + 'aaa' }); isolate(['parties', 'check']); for (let i = 0; i < 120; i++) { L.forEach((c, j) => { c.wb = j === 0 ? big : (1 - big) / (L.length - 1); }); w.day += 30; run('month', w); if ((us.log.s['par.curSplit'] ?? 0) > n0) return 1; } return 0; };
  assert.equal(go1(0.4), 0); assert.equal(go1(0.85), 1);
});
