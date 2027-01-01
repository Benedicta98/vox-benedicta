/**
 * Híd a kitalált település lakói és a motor között (src/usa/fiction-bridge.ts; terv: D 6.6, 8, 11.13; lead.md L7.1, L8): helyettes sorok és időpontok három befogadó megyére, a motor személyének létrehozása,
 * pártválasztás, települési szavazás, indulás a motor versenyeiben, az évi döntés, a motorbeli helyzet visszavezetése (tisztség, vereség, halál, visszavonulás és visszatérés, költözés, a motor által felvett jelölt).
 * A mechanizmusok szerkesztett településen (`miniTown` lakói) futnak; a szereposztások nevei és kulcsai nem szerepelnek. A település többi havi lépése itt nem fut: a híd függvényeit a teszt közvetlenül hívja.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { dlog } from '../src/core/dmath.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { CAPS, type OfficeKey, type UsPerson, type UsRace, type UsState } from '../src/usa/types.ts';
import { keys } from '../src/usa/util.ts';
import { OF, USPS, kindOf } from '../src/usa/office.ts';
import { nextRegular, officeKind, raceRules, setRule, termStart } from '../src/usa/rules.ts';
import { exists, holder } from '../src/usa/seats.ts';
import { create, die, isReal, ownPos, ownSty, person as personOf, prune, retire, traits } from '../src/usa/people.ts';
import { dist, party, statePos } from '../src/usa/parties.ts';
import { AP_GEN, enter, open, raceOf, unitFor, withdraw } from '../src/usa/race.ts';
import { lean } from '../src/usa/voters.ts';
import { faceMap, planAt } from '../src/usa/plan.ts';
import { countyCols, faceCols, facesOf, legSeats, placeCol, stateChamberRow } from '../src/usa/data.ts';
import { ageOf, inPublic, posOf, signOf, styOf, T, trait, type Cand, type Ctx, type FicState, type Rid } from '../src/usa/fiction-types.ts';
import { ELECTED, REAL_LINES, datesYear, declare, setSeat, townVotes } from '../src/usa/fiction-town.ts';
import { newResident } from '../src/usa/fiction-life.ts';
import { appeal, districts, enlist, enterRace, leavePublic, listReach, liveVote, nextTown, person, proxyOf, seekYear, spanOf, stale, syncPeople, townLink, townRule, townVote } from '../src/usa/fiction-bridge.ts';
import { hostAt, miniTown, stubEnv, townBad } from './usa-fiction-kit.ts';

setStrict(true);
const HOSTS = ['36087', '36019', '25009'], D = 'USA-0', R = 'USA-1';
let base = ''; const worlds = new Map<string, string>();
/** Új világ a kezdőnapon, szerkesztett településsel a megadott megyében; minden hívás független másolat. */
function world(host = HOSTS[0]): { w: World; us: UsState; S: FicState } {
  if (!base) { const w = newGame({ seed: 'hid', mode: 'observer', country: 'HUN' }); initUs(w); base = JSON.stringify(w); }
  let s = worlds.get(host); if (!s) {
    const w = JSON.parse(base) as World, at = hostAt(host, [D, R]), S = miniTown(40, { seed: 'hid', kids: 0.2, an: w.day }).S; S.o.host = at.host; S.px = at.px; S.d0 = w.day; S.z.sh = 12000 / at.pop; (w.us!.x ??= {}).fiction = S; s = JSON.stringify(w); worlds.set(host, s);
  }
  const w = JSON.parse(s) as World; usLoad(w); return { w, us: w.us!, S: w.us!.x!.fiction! };
}
function ctx(w: World): Ctx {
  const us = w.us!, S = us.x!.fiction!, t = ymd(w.day), L = lean(w, 'cty:' + S.o.host);
  return { us, S, day: w.day, y: t.y, m: t.m, pre: false, town: { ...townLink(w), newResident }, env: stubEnv({ y: t.y, margin: { v: dlog((1 + L) / (1 - L)), k: 'sim' }, top: [us.env.top[0], us.env.top[1]], vote: liveVote(w, S) }) };
}
const ok = (w: World, what = ''): void => assert.deepEqual(validate(w), [], `${iso(w.day)} ${what}`);
const same = (a: World, b: World, what: string): void => assert.ok(JSON.stringify(a.us) === JSON.stringify(b.us), what);
/** A motor léptetése; a hónap első napján és a hídnak szóló változáskor a visszavezetés fut. */
function go(w: World, to: number, each?: (o: ReturnType<typeof syncPeople>) => void): void { const S = w.us!.x!.fiction!; while (w.day < to) { labStep(w, { eco: 'flat' }); if (ymd(w.day).d === 1 || stale(w, S)) { const o = syncPeople(w, ctx(w)); each?.(o); if (ymd(w.day).d === 1) ok(w); if (o.dead.length) return; } } }
/** Felnőtt, a megadott korú lakó tisztség nélkül. */
function adult(S: FicState, day: number, lo = 30, hi = 60, skip: Rid[] = []): Rid { const held = new Set(keys(S.of).map((o) => S.of[o].h)); const i = keys(S.r).find((x) => !held.has(x) && !skip.includes(x) && ageOf(S.r[x], day) >= lo && ageOf(S.r[x], day) <= hi); assert.ok(i, 'nincs megfelelő lakó'); return i; }
const minor = (S: FicState, day: number): Rid => keys(S.r).find((i) => ageOf(S.r[i], day) < 18)!;
/** A lakó iránya a megadott párté, így a pártválasztása is (kedvező feltétel a tesztben). */
function lined(w: World, S: FicState, i: Rid, pa: string): void { const st = countyCols().st[S.o.host]; S.r[i].o = [...statePos(w.us!, st, pa), 0.5, 0.5, 0.5].map(signOf).join(''); }
function joined(w: World, S: FicState, i: Rid, pa: string): UsPerson { lined(w, S, i, pa); const p = personOf(w.us!, person(w, S, i)!)!; if (p.p !== pa) { p.p = pa; delete p.cu; delete p.cau; w.us!.sv++; } return p; }
/** Kényszerített kedvező feltételek: a lakó erős és jól finanszírozott, a többi jelölt gyenge. */
function favour(r: UsRace, pid: string): void { for (const c of r.c) { const me = c.p === pid; if (c.p[0] === 'r') continue; c.q = me ? 1 : -1; c.m = me ? 60 : -60; } }

test('helyettes sorok, időpontok és szabályok mindhárom befogadó megyére', () => {
  for (const h of HOSTS) {
    const { w, us, S } = world(h); assert.equal(placeCol('cty')[S.px.pl], S.o.host); assert.ok(S.px.pl >= 387);
    for (const of of ELECTED) {
      const p = proxyOf(S, us, of), g = of.slice(0, 2), k = of.slice(3); assert.equal(p, g === 'FM' || g === 'FJ' ? `M:${S.px.pl}` : g === 'FC' ? `CC:${S.px.pl}-${k}` : S.px.sd >= 0 ? `SB:${S.px.sd}-${k}` : `CC:${S.px.pl}-${k}`);
      let after = w.day; for (let n = 0; n < 3; n++) { const x = nextTown(w, S, of, after); assert.equal(x.day, nextRegular(w, p, after), of); assert.ok(x.day > after && x.start > x.day && x.start >= termStart(w, p, x.day), of); after = x.day; }
      const r = townRule(w, S, of), q = raceRules(w, p); assert.equal(r.part, q.partisan && !(g === 'FS' && S.px.sd < 0)); assert.equal(r.prim, r.part && q.prim !== 'none'); assert.equal(typeof r.recall, 'boolean');
    }
    // a két félcsoport két év eltéréssel választ
    assert.equal(ymd(nextTown(w, S, 'FC-1', w.day).day).y % 4, ymd(nextTown(w, S, 'FC-3', w.day).day).y % 4); assert.notEqual(ymd(nextTown(w, S, 'FC-0', w.day).day).y, ymd(nextTown(w, S, 'FC-1', w.day).day).y);
    assert.deepEqual(nextTown(w, S, 'FP', w.day), { day: 0, start: 0 }); assert.throws(() => proxyOf(S, us, 'FH'), /nem választott/);
  }
  // az alapértelmezett megye (D 6.6 táblája)
  const { w, S } = world(); assert.deepEqual(['FM', 'FJ', 'FC-0', 'FC-1'].map((o) => iso(nextTown(w, S, o, w.day).day)), ['2029-11-06', '2029-11-06', '2029-11-06', '2027-11-02']);
  assert.deepEqual(['FM', 'FC-0', 'FS-0'].map((o) => [townRule(w, S, o).part, townRule(w, S, o).prim]), [[true, true], [true, false], [false, false]]); assert.equal(raceRules(w, proxyOf(S, w.us!, 'FM')).prim, 'closed'); assert.equal(townRule(world(HOSTS[2]).w, world(HOSTS[2]).S, 'FM').part, false);
  // iskolakörzet nélkül a tanács időpontja, pártonkívüli szabállyal
  S.px.sd = -1; assert.equal(nextTown(w, S, 'FS-1', w.day).day, nextTown(w, S, 'FC-1', w.day).day); assert.equal(townRule(w, S, 'FS-1').part, false);
});

test('körzetek: a település lapjáé, a hatályos beosztás szerint', () => {
  for (const h of HOSTS) { const { w, us, S } = world(h), d = districts(w, S), st = countyCols().st[S.o.host], F = faceCols(); assert.equal(F.cty[S.px.face], S.o.host); assert.equal(d.cd, faceMap(us, planAt(us, w.day), st).d1[facesOf('st', st).indexOf(S.px.face)]); assert.ok(d.cd >= 1 && d.cd <= us.st[st].hs); for (const [k, v] of [['U', d.su], ['L', d.sl]] as const) assert.ok(legSeats(stateChamberRow(st, k)).some((s) => s.district === v), h + k); }
});

test('a motor személye: 14 vonásjel változatlanul, jelölés, azonos irány és vonások, egyszeri létrehozás; kiskorú és elhunyt nem', () => {
  const { w, us, S } = world(), kid = minor(S, w.day), n0 = us.ppl.n; assert.equal(person(w, S, kid), null); assert.equal(person(w, S, 'n999'), null); assert.equal(person(w, S, 'f1'), null); assert.equal(us.ppl.n, n0);
  for (const i of keys(S.r).filter((x) => ageOf(S.r[x], w.day) >= 18).slice(0, 8)) {
    const r = S.r[i], pos = posOf(us, r), sty = styOf(us, r), T14 = r.g.split('').map((_, k) => trait(us, r, k)), pid = person(w, S, i)!, p = personOf(us, pid)!;
    assert.equal(r.pid, pid); assert.equal(p.g, r.g.slice(0, 7) + r.o); assert.equal(p.fic, 1); assert.equal(p.n, r.n); assert.equal(p.sx, r.sx); assert.equal(p.b, ymd(r.b).y); assert.equal(p.home, S.o.host); assert.equal(p.st, countyCols().st[S.o.host]);
    assert.deepEqual(ownPos(p), pos); assert.deepEqual(ownSty(p), sty); assert.deepEqual(traits(p), T14.slice(0, 7)); assert.deepEqual(T14, r.g.split('').map((_, k) => trait(us, r, k))); assert.ok(Math.abs(p.fame - (0.02 + 0.18 * r.kn * r.kn)) < 1e-4); assert.equal(person(w, S, i), pid);
  }
  assert.equal(us.ppl.n, n0 + 8); ok(w);
});

test('pártválasztás: az irány dönt, a kapcsolat és a függetlenség is szerepet kap; a lista tagja a listáé; ugyanaz a helyzet ugyanazt adja', () => {
  const cnt = (pa: string): Record<string, number> => { const { w, us, S } = world(), o: Record<string, number> = {}; for (const i of keys(S.r).filter((x) => ageOf(S.r[x], w.day) >= 18)) { lined(w, S, i, pa); const p = personOf(us, person(w, S, i)!)!.p; o[p] = (o[p] ?? 0) + 1; } return o; };
  const a = cnt(D), b = cnt(R); assert.ok((a[D] ?? 0) > (a[R] ?? 0) + 4, JSON.stringify(a)); assert.ok((b[R] ?? 0) > (b[D] ?? 0) + 4, JSON.stringify(b)); assert.deepEqual(cnt(D), a);
  const { w, us, S } = world(), i = adult(S, w.day); S.mv.push({ i: 1, n: 'Két Negyed Listája', h: i, pos: [0.5, 0.5, 0.5, 0.5], m: [i], since: w.day, w: 0 }); assert.equal(personOf(us, person(w, S, i)!)!.p, '');
});

test('települési szavazás: a jelöltlistából és a környezetből azonos eredmény; a versenytárgy nem tárolódik; az eltérés mindhárom megyében a helyes irányba mozdít', () => {
  for (const h of HOSTS) {
    const { w, us, S } = world(h), [a, b] = [adult(S, w.day), ''], c = adult(S, w.day, 30, 60, [a]); void b; joined(w, S, a, D); joined(w, S, c, R); for (const i of [a, c]) { const p = personOf(us, S.r[i].pid!)!; p.q = 0; S.r[i].kn = 0.2; S.r[i].tr = 0.5; }
    const day = nextTown(w, S, 'FM', w.day).day, L: Cand[] = [{ r: a, pa: D, m: 0 }, { r: c, pa: R, m: 0 }], run = (dl: number, L1 = L): { s: number[]; to: number } => { S.z.dl = dl; return townVote(w, S, 'FM', L1, 'FM@' + day, day); }; run(0); const s0 = JSON.stringify(w), mid = run(0), hi = run(0.6), lo = run(-0.6); run(0); assert.equal(JSON.stringify(w), s0, 'a szavazás állapotot írt');
    assert.ok(hi.s[0] > mid.s[0] + 0.05 && mid.s[0] > lo.s[0] + 0.05, `${h}: ${lo.s[0]} ${mid.s[0]} ${hi.s[0]}`); assert.ok(Math.abs(mid.s[0] + mid.s[1] - 1) < 1e-9); assert.ok(mid.to > 0.08 && mid.to < 0.5, `${h}: részvétel ${mid.to}`);
    assert.deepEqual(liveVote(w, S)('FM', townVotes(ctx(w), 'FM', L, 'FM@' + day), 'FM@' + day, day), mid); assert.deepEqual(run(0), mid);
    // hivatalban lét, ismertség: a saját oldalnak segít
    assert.ok(run(0, [{ ...L[0], inc: 1 }, L[1]]).s[0] > mid.s[0]); S.r[a].kn = 0.8; assert.ok(run(0).s[0] > mid.s[0]); S.r[a].kn = 0.2; assert.ok(AP_GEN > 0);
  }
});

test('települési szavazás: azonos párt jelöltjei, zárt előválasztás, személy nélküli jelölt, három jelölt többségi rendszerben', () => {
  const { w, us, S } = world(), i1 = adult(S, w.day), i2 = adult(S, w.day, 30, 65, [i1]), i3 = adult(S, w.day, 25, 72, [i1, i2]); joined(w, S, i1, D); joined(w, S, i2, D); const day = nextTown(w, S, 'FM', w.day).day, L: Cand[] = [i1, i2].map((r) => ({ r, pa: D, m: 0 })), sum = (s: number[]): number => s.reduce((x, y) => x + y, 0);
  personOf(us, S.r[i1].pid!)!.q = 0.8; personOf(us, S.r[i2].pid!)!.q = -0.8; for (const i of [i1, i2]) S.r[i].kn = 0.2; const p = townVote(w, S, 'FM', L, `FM@${day}/p:${D}`, day - 60), g = townVote(w, S, 'FC-0', L, 'FC-0@' + day, day); // az előválasztáson nagyobb az erősebb jelölt előnye; a kampány személyhez és versenyhez kötött sorsolása miatt tizenkét verseny átlaga
  let mp = 0, mg = 0; for (let k = 0; k < 12; k++) { mp += townVote(w, S, 'FM', L, `FM@${day + k}/p:${D}`, day - 60).s[0] / 12; mg += townVote(w, S, 'FC-0', L, 'FC-0@' + (day + k), day).s[0] / 12; } assert.ok(p.s[0] > 0.5 && mp - mg > 0.05, `${mp} ${mg}`); assert.ok(Math.abs(sum(p.s) - 1) < 1e-9 && Math.abs(sum(g.s) - 1) < 1e-9); assert.ok(p.to < 0.5);
  const q = townVote(w, S, 'FM', [L[0], { r: i3, pa: '', m: 0 }], 'FM@' + day, day); assert.equal(S.r[i3].pid, undefined); assert.ok(q.s[0] > 0 && q.s[1] > 0);
  // közös első forduló: a harmadik kiesik, az arányok összege 1
  joined(w, S, i3, R); setRule(w, countyCols().st[S.o.host], 'prim.type', 'j', ['1 teszt']); assert.equal(raceRules(w, proxyOf(S, us, 'FM')).gen, 'jungle'); assert.equal(townRule(w, S, 'FM').prim, false); personOf(us, S.r[i2].pid!)!.q = 0.8; const t = townVote(w, S, 'FM', [...L, { r: i3, pa: R, m: 0 }], 'FM@' + day, day); assert.ok(Math.abs(sum(t.s) - 1) < 1e-9); assert.ok(t.s.filter((x) => x === 0).length === 1 || Math.max(...t.s) >= 0.5);
});

test('indulás: késői, kiskorú, korhatár alatti, ismeretlen, kinevezett, valós betöltésű hely – szöveget ad és semmit nem változtat', () => {
  const { w, us, S } = world(), st = countyCols().st[S.o.host], code = USPS[st], a = adult(S, w.day), d = districts(w, S), senior = adult(S, w.day, 60, 75);
  const no = (i: Rid, of: OfficeKey, re: RegExp): void => { const s = JSON.stringify(w), x = enterRace(w, S, i, of); assert.ok(x !== null && re.test(x), `${of}: ${x}`); assert.equal(JSON.stringify(w), s, of + ': az állapot változott'); };
  no(minor(S, w.day), `CB:${S.o.host}-1`, /18 éves/); no('n999', 'S:NY-1', /Nincs ilyen/); no(a, 'FM', /Ismeretlen|települési/); no(a, 'X:1', /Ismeretlen/); no(a, 'VP', /nem választással/); no(a, 'P', /párttagság/); no(a, 'J:1', /nem választással/); no(senior, `H:${code}-${d.cd}`, /lezárult/); // 2028 novembere 14 hónapon túl van
  // megyei hely, amelyet névvel ismert valós személy tölt be: erre a modul nem nyit versenyt
  const real = Array.from(countyCols().st, (_, c) => ['CE', 'DA'].map((k) => `${k}:${c}`)).flat().find((o) => exists(us, o) && officeKind(w, o) === 'el' && isReal(holder(us, o)?.h)); assert.ok(real, 'nincs valós megyei betöltő'); no(a, real, /nem követhető/);
  // 23 éves lakó: a megyei testületbe indulhat, a Képviselőházba nem
  while (w.day < dayOf(2028, 1, 1)) labStep(w, { eco: 'flat' }); S.r[a].b = dayOf(2004, 6, 1); no(a, `H:${code}-${d.cd}`, /feltétel/); const far = us.st[st].hs > 1 ? `SL:${code}-0` : ''; if (far) no(senior, far, /feltétel|lezárult/); assert.equal(S.r[a].pid, undefined); assert.equal(S.c['br.try'], undefined);
  const row = legSeats(stateChamberRow(st, 'L')), seat = `SL:${code}-${row.findIndex((s) => s.district === d.sl)}`; assert.equal(enterRace(w, S, a, seat), null); assert.equal(S.r[a].run, seat); const r = raceOf(us, seat)!; assert.ok(r.c.some((c) => c.p === S.r[a].pid)); no(a, seat, /már jelölt/); no(a, `SU:${code}-${legSeats(stateChamberRow(st, 'U')).findIndex((s) => s.district === d.su)}`, /feltétel/);
  // a jelöltállítás lezárása után új jelölt nem vehető fel
  const b = adult(S, w.day, 30, 60, [a]); while (r.stg === 'field') labStep(w, { eco: 'flat' }); no(b, seat, /lezárult/); ok(w);
});

test('indulás: betelt versenytár, előválasztás nélküli tisztség, helyi jelöltség feladása', () => {
  const { w, us, S } = world(), st = countyCols().st[S.o.host], code = USPS[st], a = adult(S, w.day), of = `CB:${S.o.host}-1`; assert.equal(nextRegular(w, of, w.day), dayOf(2027, 11, 2));
  const v = JSON.parse(JSON.stringify(w)) as World, V = v.us!.x!.fiction!, one = v.us!.el.races[0]; for (let i = 0; v.us!.el.races.length < CAPS.races; i++) v.us!.el.races.push({ ...(one ?? { lv: 'S', st, u: 'st:' + st, day: dayOf(2027, 11, 2), stg: 'gen', c: [] }), stg: 'gen', c: [], id: 'tele' + i, of: `SL:CA-${i}` } as UsRace);
  assert.match(enterRace(v, V, a, of)!, /nem követhető/); assert.equal(V.r[a].pid, undefined); assert.equal(V.c['br.full'], 1); assert.equal(V.c['br.try'], 1); assert.ok(V.L.some((e) => e.k === 'run' && e.why[0].includes(String(CAPS.races))));
  const c = ctx(w); datesYear(c, (o, x) => nextTown(w, S, o, x)); const t = ELECTED.find((o) => S.cal.some((x) => x[2] === 'P|' + o))!; for (const o of keys(S.cd)) delete S.cd[o]; assert.equal(declare(c, a, t), null); assert.ok(S.r[a].pid); assert.equal(enterRace(w, S, a, of), null); assert.equal(S.cd[t], undefined, 'a helyi jelöltség megmaradt'); assert.match(declare(c, a, t)!, /más versenyben/);
  // pártonkívüli törvényhozás: a motor a versenyt azonnal az általános szakaszba teszi; a lakó ott is teljes értékű jelölt
  setRule(w, st, 'leg.np', 1, ['1 teszt']); while (w.day < dayOf(2028, 1, 1)) labStep(w, { eco: 'flat' }); const seat = `SL:${code}-${legSeats(stateChamberRow(st, 'L')).findIndex((s) => s.district === districts(w, S).sl)}`; assert.equal(raceRules(w, seat).prim, 'none'); const b = adult(S, w.day, 30, 60, [a]); assert.equal(enterRace(w, S, b, seat), null); const r = raceOf(us, seat)!; assert.equal(r.stg, 'gen'); assert.equal(r.c.find((x) => x.p === S.r[b].pid)!.w, 1); ok(w);
});

test('pálya: települési tanács → megyei testület → tagállami alsóház → Képviselőház, kényszerített kedvező feltételekkel; a törvényhozási választás előtt betöltött másolat azonosan folytatja', () => {
  const { w, us, S } = world(), st = countyCols().st[S.o.host], code = USPS[st], i = adult(S, w.day, 32, 45), pa = lean(w, 'cty:' + S.o.host) >= 0 ? D : R, c0 = ctx(w); setSeat(c0, 'FC-0', i, 'el', dayOf(2030, 1, 1)); const p = joined(w, S, i, pa), won: OfficeKey[] = []; p.home = S.o.host; us.sv++;
  assert.ok(inPublic(us, S, i)); const run = (of: OfficeKey): void => { for (const q of us.el.races) if (q.of !== of && q.c.some((c) => c.p === p.id && c.out === undefined)) withdraw(w, q, p.id, ['1 döntés']); const drafted = raceOf(us, of)?.c.some((c) => c.p === p.id && c.out === undefined); assert.equal(enterRace(w, S, i, of), drafted ? 'A lakó már jelölt ebben a versenyben.' : null, of); const r = raceOf(us, of)!; assert.equal(r.c.filter((x) => x.p === p.id).length, 1); r.c = r.c.filter((x) => x.p === p.id || x.p[0] !== 'r'); favour(r, p.id); const x = r.c.find((q) => q.p === p.id)!; const day = r.day;
    // a motor közben más versenybe is felvehette (onnan előbb visszalép); biztos terület: az ellenfelek közül csak a gyenge kitaláltak maradnak, saját pártbeli vetélytárs nélkül
    r.c = r.c.filter((q) => q === x || q.pa !== pa); if (!r.c.some((q) => q.inc)) r.open = 1; const v = of[0] === 'S' ? (JSON.parse(JSON.stringify(w)) as World) : null; if (v) usLoad(v); const to = Math.max(day + 3, termStart(w, of, day) + 3); go(w, to, (o) => { for (const [a, b] of o.won) if (a === i) won.push(b); }); if (v) { go(v, to); same(w, v, `${of}: a betöltött másolat eltér`); } assert.equal(p.of, of); assert.equal(S.r[i].ek, of); assert.equal(holder(us, of)!.h, p.id); assert.equal(S.r[i].run, undefined); ok(w); };
  const cb = `CB:${S.o.host}-1`; run(cb); assert.equal(S.of['FC-0'].h, '', 'a települési hely nem ürült meg'); assert.ok(S.cal.some((x) => x[1] === 'app' && x[2] === 'FC-0'));
  go(w, dayOf(2028, 1, 1)); const sl = `SL:${code}-${legSeats(stateChamberRow(st, 'L')).findIndex((s) => s.district === districts(w, S).sl)}`; run(sl); assert.notEqual(holder(us, cb)?.h, p.id, 'a megyei hely nem szabadult fel');
  go(w, dayOf(2030, 1, 1)); const h = `H:${code}-${districts(w, S).cd}`; run(h); assert.deepEqual(won, [cb, sl, h]); assert.deepEqual(S.r[i].car.filter((x) => x[1] === 'E').map((x) => x[2]).slice(-3), [cb, sl, h]); assert.equal(personOf(us, p.id)!.fic, 1);
  assert.equal(S.L.filter((e) => e.k === 'career' && e.r?.[0] === i && /hivatalba lépett/.test(e.t)).length, 3); assert.deepEqual(townBad(S, w.day).filter((m) => m.includes(i)), []);
  // halál hivatalban: a motor üríti a helyet, a híd jelenti; a lakó hagyatékáról a hívó gondoskodik
  const e0 = us.nx.length; die(w, p.id); assert.equal(e0, us.nx.length); assert.equal(stale(w, S), true); assert.deepEqual(syncPeople(w, ctx(w)).dead, [i]); assert.notEqual(holder(us, h)!.h, p.id); assert.equal(person(w, S, i), null); ok(w);
});

test('a motor által felvett jelölt rögzítése, vereség, és nincs kettős jelentés', () => {
  const { w, S } = world(), i = adult(S, w.day), p = joined(w, S, i, D), of = `CB:${S.o.host}-1`, r = open(w, of, dayOf(2027, 11, 2), { force: 1 })!; if (r.c.some((c) => c.p === p.id)) r.c = r.c.filter((c) => c.p !== p.id); enter(w, r, p.id, D);
  const a = syncPeople(w, ctx(w)); assert.deepEqual(a.drafted, [i]); assert.equal(S.r[i].run, of); assert.equal(S.c['br.draft'], 1); assert.deepEqual(syncPeople(w, ctx(w)), { won: [], lost: [], dead: [], drafted: [] }); assert.equal(stale(w, S), false); assert.ok(S.L.some((e) => e.k === 'run' && e.t.includes('felkérésére')));
  for (const c of r.c) { c.q = c.p === p.id ? -1 : 1; c.m = c.p === p.id ? -60 : 60; } if (!r.c.some((c) => c.pa === R)) { const x = create(w, { st: r.st, party: R, home: S.o.host, key: 'ellenfel', b: 1975 })!; enter(w, r, x.id, R, { q: 1, m: 60 }); } r.c = r.c.filter((c) => c.p === p.id || c.pa === R); S.z.dl = 0;
  go(w, dayOf(2027, 12, 2)); assert.equal(S.r[i].run, undefined); assert.equal(p.of, undefined); assert.equal(S.c['br.lost'], 1); assert.ok(S.L.some((e) => e.k === 'elect' && e.r?.[0] === i)); assert.ok(S.L.every((e) => !REAL_LINES.some((q) => e.t === q)));
});

test('visszavonulás és visszatérés; váró megválasztott nem vonulhat vissza; a települési tisztségviselőt a motor nem tekinti tétlennek', () => {
  const { w, us, S } = world(), a = adult(S, w.day), b = adult(S, w.day, 30, 60, [a]), p = joined(w, S, a, D); setSeat(ctx(w), 'FC-2', b, 'el', dayOf(2036, 1, 1)); const q = joined(w, S, b, R);
  assert.equal(leavePublic(w, S, a, ['1 döntés']), null); assert.equal(p.out, w.day); assert.equal(inPublic(us, S, a), false); assert.equal(person(w, S, a), p.id); assert.equal(p.out, undefined); assert.equal(S.c['br.back'], 1); assert.equal(inPublic(us, S, a), true);
  // kilenc év tétlenség: a motor a tétlent biztosan visszavonultatja, a települési tisztségviselőt a havi érintés megóvja
  p.seen = q.seen = w.day - 9 * 366; syncPeople(w, ctx(w)); assert.equal(q.seen, w.day); assert.equal(p.seen, w.day - 9 * 366); go(w, w.day + 40); assert.ok(p.out !== undefined || p.dead !== undefined); assert.ok(q.out === undefined); if (p.dead === undefined) assert.equal(person(w, S, a), p.id);
  us.nx.push({ d: w.day + 30, of: `CB:${S.o.host}-1`, h: q.id, p: R, by: 'el', src: 'sim' } as UsState['nx'][number]); const s = JSON.stringify(w); assert.match(leavePublic(w, S, b, ['1 döntés'])!, /váró/); assert.equal(JSON.stringify(w), s); us.nx.pop();
});

test('a jelölés a tár ritkítása után is megmarad; a kitalált lakók személyei nem esnek ki', () => {
  const { w, us, S } = world(); S.of.FM.h = S.of.FM.h || adult(S, w.day); const L = enlist(w, S); assert.ok(L.length >= 5); assert.deepEqual(enlist(w, S), []); const st = countyCols().st[S.o.host]; for (let i = 0; i < 700; i++) create(w, { st, party: i % 2 ? D : R, key: 'tomeg' + i }); for (const p of Object.values(us.ppl.a)) if (p.seen !== undefined) p.seen = w.day - 2000;
  const gone = L[0]; retire(w, gone, ['1 döntés']); personOf(us, gone)!.seen = w.day - 4000; assert.ok(prune(w) > 100); for (const x of L) assert.equal(personOf(us, x)?.fic, 1); assert.deepEqual(syncPeople(w, ctx(w)).lost, []); assert.equal(S.c['br.gone'], undefined);
});

test('költözés: a személy lakóhelye követi a lakót, de tisztség és jelöltség alatt nem változik', () => {
  const { w, us, S } = world(), i = adult(S, w.day), p = joined(w, S, i, D), to = 0; S.r[i].loc = to; const of = `CB:${S.o.host}-1`, r = open(w, of, dayOf(2027, 11, 2), { force: 1 })!; if (!r.c.some((c) => c.p === p.id)) enter(w, r, p.id, D); syncPeople(w, ctx(w)); assert.equal(p.home, S.o.host);
  r.c = r.c.filter((c) => c.p !== p.id); syncPeople(w, ctx(w)); assert.equal(p.home, placeCol('cty')[to]); assert.equal(p.st, placeCol('st')[to]); S.r[i].loc = -1; syncPeople(w, ctx(w)); assert.equal(p.home, S.o.host); ok(w); assert.equal(personOf(us, p.id), p);
});

test('évi döntés: ugyanarra a helyzetre ugyanaz; törekvő lakók indulnak, a törekvés és a siker esélye nélkül senki; a játékos nevében nem dönt', () => {
  const run = (o: { amb: number; order?: boolean; me?: boolean }): { w: World; S: FicState } => {
    const { w, S } = world(); if (o.order) { const r: FicState['r'] = {}; for (const k of [...Object.keys(S.r)].reverse()) r[k] = S.r[k]; S.r = r; } for (const i of keys(S.r)) if (ageOf(S.r[i], w.day) >= 21) { S.r[i].g = signOf(o.amb) + S.r[i].g.slice(1); if (!S.r[i].car.some((x) => x[1] === 'P')) S.r[i].car.push([w.day, 'P']); } if (o.me) S.me = keys(S.r).find((i) => ageOf(S.r[i], w.day) > 25)!;
    enlist(w, S); const c = ctx(w); datesYear(c, (x, y) => nextTown(w, S, x, y)); seekYear(w, c); ok(w); return { w, S };
  };
  const hi = run({ amb: 0.95 }), lo = run({ amb: 0 }), n = (S: FicState): number => keys(S.cd).reduce((s, o) => s + S.cd[o].filter((k) => !k.inc).length, 0) + keys(S.r).filter((i) => S.r[i].run !== undefined).length; assert.ok(n(hi.S) > n(lo.S) + 3, `${n(hi.S)} ${n(lo.S)}`); assert.ok(hi.S.c['br.town'] > 0);
  const again = run({ amb: 0.95 }); same(hi.w, again.w, 'azonos helyzet, eltérő döntés'); const rev = run({ amb: 0.95, order: true }); assert.deepEqual(keys(rev.S.cd).map((o) => [o, rev.S.cd[o].map((k) => k.r)]), keys(hi.S.cd).map((o) => [o, hi.S.cd[o].map((k) => k.r)]));
  // egy lakó egyszerre egy versenyben áll
  const all = [...keys(hi.S.cd).flatMap((o) => hi.S.cd[o].map((k) => k.r)), ...keys(hi.S.r).filter((i) => hi.S.r[i].run !== undefined)]; assert.equal(new Set(all).size, all.length); for (const i of keys(hi.S.r)) { const of = hi.S.r[i].run; if (of) assert.ok(raceOf(hi.w.us!, of)!.c.some((c) => c.p === hi.S.r[i].pid), kindOf(of)); }
  const me = run({ amb: 0.95, me: true }).S; assert.equal(me.r[me.me!].run, undefined); assert.ok(keys(me.cd).every((o) => me.cd[o].every((k) => k.r !== me.me)));
  // ismételt döntés ugyanazon a napon: ugyanazok a küszöbök, a már eldöntött nem indulók közül csak új lehetőség hozhat új indulót
  const k0 = n(hi.S); seekYear(hi.w, ctx(hi.w)); assert.equal(n(hi.S), k0);
});

test('felkérés: a motor által felvett lakó az évi döntés mérlegelésével vállalja vagy visszalép; a motor lépése közben a kérdés a következő hónapra marad', () => {
  const draft = (amb: string): { w: World; S: FicState; i: Rid; of: OfficeKey; r: UsRace; p: UsPerson } => {
    const { w, us, S } = world(), i = adult(S, w.day), p = joined(w, S, i, D), of = `CB:${S.o.host}-1`, r = open(w, of, dayOf(2027, 11, 2), { force: 1 })!; S.r[i].g = amb + S.r[i].g.slice(1); p.g = amb + p.g.slice(1); us.sv++; S.r[i].w = 200; if (!r.c.some((c) => c.p === p.id)) enter(w, r, p.id, D); r.c = r.c.filter((c) => c.p === p.id || c.pa !== D); delete S.r[i].run; return { w, S, i, of, r, p };
  };
  const a = draft(signOf(0.97)); assert.ok(trait(a.w.us!, a.S.r[a.i], T.amb) > 0.9); assert.deepEqual(syncPeople(a.w, ctx(a.w), 'later').drafted, []); assert.equal(a.S.r[a.i].run, undefined, 'a motor lépése közben nincs döntés'); assert.ok(a.r.c.some((c) => c.p === a.p.id && c.out === undefined));
  // a küszöb évi sorsolás: tíz magon a törekvő lakó gyakrabban vállalja
  const yes = (amb: string): number => { let n = 0; for (let k = 0; k < 10; k++) { const b = draft(amb); b.w.us!.seed = 'kerik' + k; const d = syncPeople(b.w, ctx(b.w), 'now').drafted.length; n += d; assert.equal(b.S.r[b.i].run, d ? b.of : undefined); assert.equal(b.S.c['br.refuse'] ?? 0, 1 - d); assert.equal(b.r.c.find((c) => c.p === b.p.id)!.out === undefined, d === 1); assert.equal(b.S.L.some((e) => e.k === 'run' && /nem vállalta/.test(e.t)), d === 0); assert.equal(b.p.out, undefined, 'a közéletben marad'); if (k < 2) { ok(b.w); go(b.w, b.w.day + 40); } } return n; };
  const hi = yes(signOf(0.97)), lo = yes(signOf(0.03)); assert.ok(hi >= 8 && lo <= 6 && hi > lo + 2, `${hi} ${lo}`);
});

test('az indulás költsége a választókerület méretével nő; a helyi lista pártalapításához településen kívüli támogatottság kell', () => {
  const { w, us, S } = world(), st = countyCols().st[S.o.host], i = adult(S, w.day), d = districts(w, S), legs = (k: 'L' | 'U'): string => unitFor(OF.leg(st, k, legSeats(stateChamberRow(st, k)).findIndex((x) => x.district === (k === 'U' ? d.su : d.sl))));
  const n = [legs('L'), legs('U'), 'st:' + st, 'us'].map((u) => spanOf(w, S, u)); assert.ok(n[0] > 1 && n[1] > n[0] && n[2] > n[1] && n[3] > n[2], n.join()); assert.ok(Math.abs(spanOf(w, S, 'cty:' + S.o.host) + dlog(S.z.sh)) < 0.01);
  const u = n.map((x) => appeal(us, S.r[i], 'SL', 0.3, 0.2, 0, 0, x)); for (let k = 1; k < u.length; k++) assert.ok(u[k] < u[k - 1]);
  const m = { i: 1, n: 'Két Negyed Listája', h: S.of['FC-0'].h, pos: [0.5, 0.5, 0.5, 0.5], m: [S.of['FC-0'].h, S.of['FC-1'].h, S.of['FS-0'].h], since: w.day, w: 0 }, a = [0, 0.5, 1].map((x) => listReach(w, S, m, x)); assert.ok(a[0].has < a[1].has && a[1].has < a[2].has); assert.ok(a[0].has < a[0].need, 'csak a saját településéből nem elég'); assert.ok(a[2].has > a[2].need, 'kiépült szervezettel a mai szabályok mellett is elérhető');
  const need = a[0].need; setRule(w, st, 'access', 0.1, ['1 próba']); assert.ok(listReach(w, S, m, 0.5).need < need, 'könnyebb jelöltállítás'); const far = { ...m, pos: [0.02, 0.98, 0.02, 0.98] }; assert.ok(listReach(w, S, far, 1).has < listReach(w, S, m, 1).has, 'a körzet választóitól távoli irány');
  const q = world(); setRule(q.w, -1, 'house.sys', 'rcv', ['1 próba']); assert.ok(listReach(q.w, q.S, { ...m, h: q.S.of['FC-0'].h }, 1).has > a[2].has, 'megengedőbb választási rend');
});

test('pártváltás a távolság és a lojalitás szerint; helyi listából tagállami párt', () => {
  const { w, us, S } = world(), st = countyCols().st[S.o.host], L = keys(S.r).filter((i) => ageOf(S.r[i], w.day) >= 21); for (const i of L) { joined(w, S, i, D); const p = personOf(us, S.r[i].pid!)!, far = statePos(us, st, R); p.g = p.g.slice(0, 1) + signOf(0.1) + p.g.slice(2, 7) + far.map(signOf).join('') + p.g.slice(11); } const keep = L[0]; { const p = personOf(us, S.r[keep].pid!)!; p.g = p.g[0] + signOf(0.9) + p.g.slice(2); } us.sv++;
  assert.ok(dist(statePos(us, st, D), statePos(us, st, R)) > 0.2); const c = ctx(w); seekYear(w, c); const moved = L.filter((i) => personOf(us, S.r[i].pid!)!.p === R).length; assert.ok(moved > 0 && moved < L.length, String(moved)); assert.equal(S.c['br.shift'], moved); assert.equal(personOf(us, S.r[keep].pid!)!.p, D); ok(w);
  const v = world(), S2 = v.S, m = keys(S2.r).filter((i) => ageOf(S2.r[i], v.w.day) >= 21).slice(0, 5), q = townLink(v.w).foundState!(ctx(v.w), { i: 1, n: 'Két Negyed Listája', h: m[0], pos: [0.4, 0.5, 0.6, 0.5], m, since: v.w.day, w: 0 }); assert.ok(q); const P = party(v.us, q); assert.equal(P.fic, 1); assert.equal(P.only, st); for (const i of m) assert.equal(personOf(v.us, S2.r[i].pid!)!.p, q); ok(v.w);
});

test('népszavazás és pártok a kapcsolódáson át; az előtörténetben nem készül személy', () => {
  const { w, us, S } = world(), c = ctx(w), T = c.town!, i = adult(S, w.day); const a = T.ask!(c, { base: 0.6, key: 'x', day: w.day }), b = T.ask!(c, { base: 0.4, key: 'x', day: w.day }); assert.ok(a.yes > b.yes && a.to > 0 && a.to < 1); assert.ok(T.parties!(c).length >= 2);
  const n = us.ppl.n, pre = { ...c, pre: true }; assert.equal(T.enrol!(pre, i), null); const pa = T.partyOf!(pre, i); assert.equal(us.ppl.n, n); assert.equal(S.r[i].pid, undefined); assert.equal(T.enrol!(c, i), null); assert.equal(T.partyOf!(c, i), pa); assert.equal(T.enrol!(c, minor(S, w.day)), 'A lakó nem vállalhat közéleti pályát.');
});
