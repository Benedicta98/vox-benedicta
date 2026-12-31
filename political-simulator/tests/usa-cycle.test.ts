/**
 * Az amerikai választási ciklus önálló futása a teljes modellel, 2027–2040: minden törvényes választás a törvényes napján, minden választott tisztség a törvényes első napján betöltve; az elektori lánc,
 * a szenátusi osztályok rotációja, a páratlan évi, helyi és időközi választások, a második fordulók; a megüresedések leghosszabb ideje; azonosság és mentés a kampány közben.
 * A várt napokat a teszt a szabálymodulból (rules.ts) kérdezi tisztségenként, a naptártól és a választási moduloktól függetlenül.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { UNKNOWN, VACANT, type OfficeKey, type UsState } from '../src/usa/types.ts';
import { OF, USPS, kindOf, parseOffice } from '../src/usa/office.ts';
import { congressStart, electionDay, fedNum, fedRule, inaugurationDay, nextRegular, officeKind, raceRules, stNum, stRule, termStart } from '../src/usa/rules.ts';
import { bodySeats, chamber, electOf, exists, holder, officesOf, stations } from '../src/usa/seats.ts';
import { isFict, person } from '../src/usa/people.ts';
import { isReal } from '../src/usa/log.ts';
import { planAt } from '../src/usa/plan.ts';
import { countyCols, placeCount, placeTierCount, ruleDate, schoolCount } from '../src/usa/data.ts';
import { ABSENT } from '../src/usa/cols.ts';

setStrict(true);
const fresh = (seed: string): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const TRACKED = ['P', 'S', 'H', 'D', 'G', 'LG', 'AG', 'SS', 'M'] as const;
/** A névvel követett, önálló szavazással betöltött tisztségek (a közös jelöléssel választott helyettes a kormányzóval együtt). */
const offices = (w: World): OfficeKey[] => TRACKED.flatMap((k) => officesOf(w.us!, k)).filter((of) => officeKind(w, of) === 'el');
/** A képviselőházi helyek a megadott napon tartott választáson: az akkorra elfogadott beosztás körzetei (népszámlálás vagy felvétel után a számuk tagállamonként változik). */
const districts = (w: World, day: number): OfficeKey[] => { const us = w.us!, n = planAt(us, day).n; return us.st.flatMap((u, st) => (u.k === 'state' ? Array.from({ length: n[st] ?? 0 }, (_, i) => OF.house(st, i + 1)) : [])); };
/** A tömörített helyi tisztségek kulcsai (a tier-1 városok polgármestere nélkül). */
function local(us: UsState): OfficeKey[] {
  const o: OfficeKey[] = [], n1 = placeTierCount(1), C = countyCols().name.length;
  for (let i = n1; i < placeCount(); i++) if (us.loc.t2.m[i - n1] !== ABSENT) o.push(OF.mayor(i));
  for (let i = 0; i < n1; i++) for (let s = 0; s < bodySeats('CC', i).n; s++) o.push(OF.council(i, s));
  for (const [k, f] of [['CE', 'ex'], ['SH', 'sh'], ['DA', 'da']] as const) for (let i = 0; i < C; i++) if (us.cty[f][i] !== ABSENT) o.push(OF.cty(k, i));
  for (let i = 0; i < C; i++) for (let s = 0; s < bodySeats('CB', i).n; s++) o.push(OF.board(i, s)); for (let i = 0; i < schoolCount(); i++) for (let s = 0; s < bodySeats('SB', i).n; s++) o.push(OF.school(i, s));
  return o;
}
/** Tisztségek a következő rendes választásuk napja szerint. */
function byDay(w: World, L: readonly OfficeKey[], after: number): Map<number, OfficeKey[]> { const m = new Map<number, OfficeKey[]>(); for (const of of L) { const d = nextRegular(w, of, after); if (!(d > 0)) continue; const a = m.get(d); if (a) a.push(of); else m.set(d, [of]); } return m; }

test('2027–2040: minden választás a törvényes napján, minden tisztség a törvényes első napján betöltve; elektori lánc, rotáció, időközi választások, második fordulók', (t) => {
  const w = fresh('usa-cycle'), us = w.us!, end = dayOf(2041, 2, 1), loc = local(us), cnt = (k: string): number => us.log.s[k] ?? 0;
  let L = offices(w), plan = us.geo.cd; const rest = (): OfficeKey[] => L.filter((of) => kindOf(of) !== 'H'), sizes = new Map<number, number>();
  let next = byDay(w, rest(), w.day), nextLoc = byDay(w, loc, w.day); const due: { of: OfficeKey; day: number; start: number; h: string }[] = [], open = new Map<OfficeKey, { day: number }>(), sen = new Map<number, Set<number>>();
  const vac = new Map<OfficeKey, number>(), held = { n: 0, run: 0, sp: 0, leg: 0, lo: 0, days: new Set<string>() }, legs = us.st.flatMap((u, st) => u.leg.map((c) => ({ st, k: c.k }))), wait: { st: number; k: 'U' | 'L'; d: number; day: number }[] = [], rounds = new Map<string, number>(), specials = new Map<OfficeKey, number>(); let monthly = 0, chain = 0;
  while (w.day < end) {
    const d = w.day + 1, H = nextRegular(w, OF.house(0, 1), w.day) === d ? districts(w, d) : [], up = [...(next.get(d) ?? []), ...H], upLoc = nextLoc.get(d) ?? [], legUp = new Map<string, number>(); let nLeg = 0;
    const y = ymd(d).y; if (d === electionDay(y)) for (const { st, k } of legs) { const n = chamber(us, st, k)!.n; let c = 0; for (let i = 0; i < n; i++) if (nextRegular(w, OF.leg(st, k, i), d - 1) === d) c++; if (c) { legUp.set(st + k, c); nLeg += c; } }
    const lo0 = cnt('lo.n'), leg0 = cnt('leg.up'), sp = [...us.fed.hou, ...us.fed.del, ...us.fed.sen].filter((s) => s.sp === d); labStep(w); assert.equal(w.day, d); if (H.length) sizes.set(y, H.length); if (us.geo.cd !== plan || us.st.some((u, i) => u.hs !== us.geo.cd.n[i])) { plan = us.geo.cd; L = offices(w); next = byDay(w, rest(), w.day); for (const of of [...vac.keys()]) if (!exists(us, of)) vac.delete(of); }
    // ---- a mai rendes választások: mindegyik eldőlt, vagy második fordulóra, újraszámlálásra vár
    if (up.length) {
      held.n += up.length; held.days.add(iso(d));
      for (const of of up) {
        const k = kindOf(of); if (k === 'S') { const s = sen.get(y) ?? new Set<number>(); sen.set(y, s); s.add(parseOffice(of).i); }
        if (k === 'P') { assert.equal(us.el.ec!.d, d); assert.equal(us.el.ec!.stg, 'count'); continue; }
        if (termStart(w, of, d) <= d && !electOf(us, of) && !us.el.races.some((x) => x.of === of && x.day === d && (x.stg === 'run' || x.stg === 'rec'))) { const h = holder(us, of)!.h; assert.ok(stations(us, h).some((x) => x[0] === d && x[2] === of && 'ER'.includes(x[1])), `${iso(d)}: ${of}: a ma megválasztott nem lépett hivatalba`); continue; } // tavaszi városi választás: a hivatalba lépés napja maga a választásé
        const e = electOf(us, of), own = k === 'LG' && String(stRule(w, parseOffice(of).st, 'gov.lg.elect')) === 'j' ? 'G' + of.slice(2) : of, r = us.el.races.find((x) => x.of === own && x.day === d && (x.stg === 'run' || x.stg === 'rec')); // a közös jelöléssel választott helyettes a kormányzó versenyével együtt dől el
        assert.ok(e || r, `${iso(d)}: ${of} választása elmaradt`);
        if (e) { const s = Math.max(d, termStart(w, of, d)); assert.equal(e.d, s, of); due.push({ of, day: d, start: s, h: e.h }); } else open.set(of, { day: d });
      }
      next = byDay(w, rest(), w.day);
    }
    if (upLoc.length) { const n = cnt('lo.n') - lo0, tier1 = up.filter((of) => kindOf(of) === 'M').length; assert.equal(n, upLoc.length + tier1, `${iso(d)}: a helyi választások száma`); held.lo += n; held.days.add(iso(d)); nextLoc = byDay(w, loc, w.day); }
    if (nLeg) { assert.equal(cnt('leg.up') - leg0, nLeg, `${iso(d)}: a törvényhozási helyek száma`); held.leg += nLeg; for (const { st, k } of legs) if (legUp.has(st + k)) { const c = chamber(us, st, k)!; assert.ok(c.nx || termStart(w, OF.leg(st, k, 0), d) === d, `${USPS[st]}/${k}`); wait.push({ st, k, d: termStart(w, OF.leg(st, k, 0), d), day: d }); } }
    for (const r of us.el.races) if (r.stg === 'run' && !rounds.has(r.id)) { rounds.set(r.id, r.rd!); const wk = stNum(w, r.st, 'gen.runoff.wk'); assert.ok(['runoff', 'jungle'].includes(raceRules(w, r.of).gen), r.id); if (wk > 0) assert.equal(r.rd, r.day + 7 * wk, r.id); held.run++; }
    for (const [id, rd] of rounds) if (rd === d) { const r = us.el.races.find((x) => x.id === id); assert.ok(!r || r.stg === 'done' || r.stg === 'rec', `${id}: a második forduló elmaradt`); }
    for (const [of, o] of open) { const e = electOf(us, of); if (e && e.by === 'el') { due.push({ of, day: o.day, start: Math.max(d, termStart(w, of, o.day)), h: e.h }); open.delete(of); } else assert.ok(d < termStart(w, of, o.day), `${of}: a hivatalba lépésig nincs eredmény`); }
    // ---- hivatalba lépés a törvényes napon
    for (let i = due.length - 1; i >= 0; i--) {
      const x = due[i]; if (x.start > d) continue; assert.equal(x.start, d, x.of); due.splice(i, 1); const h = holder(us, x.of)!, p = isFict(x.h) ? person(us, x.h) : undefined;
      if (isFict(x.h) && (!p || p.dead !== undefined || p.out !== undefined || electOf(us, x.of))) continue; // a megválasztott a hivatalba lépés előtt kiesett: a megüresedés szabálya szerint
      if (p?.of !== undefined && p.of !== x.of && p.since! >= x.day && stations(us, x.h).some((s) => s[0] >= x.day && s[0] <= d && s[1] === 'S' && s[2] === p.of)) continue; // a megválasztott a hivatalba lépés előtt a törvényes utódlás rendjén magasabb tisztségbe került
      assert.equal(h.h, x.h, `${iso(d)}: ${x.of}: nem a megválasztott lépett hivatalba`);
    }
    for (let i = wait.length - 1; i >= 0; i--) if (wait[i].d <= d) { const x = wait[i]; wait.splice(i, 1); assert.equal(chamber(us, x.st, x.k)!.nx, undefined, `${USPS[x.st]}/${x.k}: a törvényhozás nem alakult meg`); }
    // ---- időközi kongresszusi választások
    for (const s of sp) { const of = 'cl' in s ? OF.sen(s.st, s.cl) : us.fed.del.includes(s) ? OF.del(s.st) : OF.house(s.st, s.d); held.sp++; specials.set(of, d); } for (const [of, day] of specials) { const h = holder(us, of)!; if (h.h !== VACANT && h.by !== 'app') specials.delete(of); else assert.ok(d - day <= 14 + 21 + 35 || (electOf(us, of)?.d ?? 0) >= d, `${of}: az időközi választás után is betöltetlen`); }
    // ---- az elektori lánc napjai
    if (us.el.ec) {
      const E = us.el.ec, meet = ruleDate(fedRule(w, 'ec.meet'), E.y), days: [string, number][] = [['count', E.d], ['cert', meet - fedNum(w, 'ec.cert')], ['meet', meet], ['done', ruleDate(fedRule(w, 'ec.count'), E.y + 1)]];
      assert.equal(E.d, electionDay(E.y)); if (E.stg !== 'cont' && !us.x!['elect-federal']!.vp) assert.equal(E.stg, days.filter((x) => x[1] <= d).at(-1)![0], `${iso(d)}: az elektori eljárás szakasza`); if (d === days[3][1]) chain++;
      if (d === inaugurationDay(w, E.y + 1)) { assert.equal(E.stg, 'done'); assert.equal(us.fed.pres.p, E.win); const tk = E.tk.find((x) => x.pa === E.win)!, sen = us.x!['elect-federal']!.vp; if (sen) assert.ok(Object.values(E.ev).every((n) => n < fedNum(w, 'ec.maj')), 'a Szenátus csak többség hiányában választ alelnököt'); const vt = sen ? E.tk.find((x) => x.pa === sen)! : tk; for (const [h, x] of [[us.fed.pres.h, tk.p], [us.fed.vp.h, vt.vp]] as const) { assert.equal(h, x); assert.ok(!isReal(h)); } }
    }
    if (d === congressStart(w, y) && y % 2 === 1) { assert.equal(us.fed.hou.length, us.st.reduce((s, u) => s + (u.k === 'state' ? u.hs : 0), 0)); const f = (s: { h: string }): boolean => s.h !== VACANT; assert.ok(us.fed.hou.filter(f).length >= 430 && us.fed.sen.filter(f).length >= 98, `${iso(d)}: ${us.fed.hou.filter(f).length}, ${us.fed.sen.filter(f).length}`); }
    // ---- a megüresedések hossza (napok): kongresszusi hely a kiírt időközi vagy a rendes választásig, tagállami és városi vezető azonnal vagy a már megválasztott utódig
    if (d >= dayOf(2027, 2, 1)) for (const of of L) {
      const h = holder(us, of)!; if (h.h !== VACANT) { vac.delete(of); continue; } const from = vac.get(of) ?? d, k = kindOf(of); vac.set(of, from); const max = k === 'H' || k === 'D' ? 330 : k === 'S' ? (stRule(w, parseOffice(of).st, 'sen.vac') === 's' ? 300 : electOf(us, of) ? 91 : 60) : k === 'P' ? 3 : 91; // az elnöki tisztséget az utódlási rend még aznap betölti (executive.ts)
      assert.ok(d - from <= max, `${iso(d)}: ${of} ${d - from} napja betöltetlen`);
    }
    if (ymd(d).d === 1) { monthly++; assert.deepEqual(validate(w), [], iso(d)); }
  }
  // Szenátus: hatévente váltakozó osztályok
  assert.deepEqual([...sen].map(([y, s]) => [y, [...s].join()]), [[2028, '3'], [2030, '1'], [2032, '2'], [2034, '3'], [2036, '1'], [2038, '2'], [2040, '3']]);
  for (let y = 2027; y <= 2040; y++) assert.ok(held.days.has(iso(electionDay(y))), String(y)); assert.ok(held.days.has('2027-04-06') && held.days.has('2027-05-01'), 'tavaszi helyi választások');
  const H = us.el.hist.filter((c) => c.k !== 'sp'); assert.deepEqual(H.map((c) => c.y), Array.from({ length: 14 }, (_, i) => 2027 + i)); assert.deepEqual(H.filter((c) => c.k === 'pres').map((c) => c.y), [2028, 2032, 2036, 2040]);
  for (const c of H) if (c.h) assert.equal(Object.values(c.h).reduce((a, b) => a + b, 0), sizes.get(c.y)); assert.equal(sizes.get(2028), 435);
  assert.ok(held.sp >= 10 && held.run >= 2, `${held.sp} időközi választás, ${held.run} második forduló`); assert.equal(us.log.bad, 0); assert.equal(monthly, 169); assert.equal(chain, 4, 'négy elektori eljárás'); for (const of of L) assert.ok(exists(us, of) && holder(us, of)!.h !== UNKNOWN, of);
  t.diagnostic(`${held.n} névvel követett választás, ${held.leg} törvényhozási és ${held.lo} helyi hely, ${held.sp} időközi kongresszusi választás, ${held.run} második forduló, ${held.days.size} választási nap`);
});

test('azonos világok hat évig bájtra azonosak; mentés és visszatöltés a kampány, a második forduló előtti és a hivatalba lépés előtti hetekben ugyanúgy folytatódik', () => {
  const a = fresh('usa-cycle-2'), b = fresh('usa-cycle-2'), marks: [string, World, number][] = [], end = dayOf(2033, 1, 10), at = (y: number): number => electionDay(y); let run = false;
  while (a.day < end) {
    labStep(a); labStep(b);
    const add = (what: string, days: number): void => { marks.push([what, copy(a), a.day + days]); };
    if (a.day === at(2028) - 7 || a.day === at(2030) - 7) add('egy héttel a választás előtt', 100); if (a.day === at(2028) + 35) add('a választás és a hivatalba lépés között', 70);
    if (!run && a.us!.el.races.some((r) => r.stg === 'run') && a.us!.el.races.every((r) => r.day !== a.day)) { run = true; add('a választás és a második forduló között', 60); }
    for (let i = marks.length - 1; i >= 0; i--) { const [what, w, to] = marks[i]; if (to !== a.day) continue; const v = copy(w); usLoad(v); assert.equal(JSON.stringify(v.us), JSON.stringify(w.us), `${what}: a pótlás ép állapoton nem változtat`); while (v.day < to) labStep(v); assert.equal(JSON.stringify(v.us), JSON.stringify(a.us), what); marks.splice(i, 1); }
    if (ymd(a.day).d === 1 && ymd(a.day).m % 3 === 1) assert.equal(JSON.stringify(a.us), JSON.stringify(b.us), iso(a.day));
  }
  assert.ok(run, 'nem volt második forduló'); assert.equal(marks.length, 0); assert.equal(JSON.stringify(a), JSON.stringify(b)); assert.equal(a.us!.log.bad, 0);
});
