/**
 * A kitalált település bekötve a teljes motorba (src/usa/fiction.ts; terv: D 4, 7, 8 „kifelé”, 9.2, 10.2, 11.2, 11.3, 11.14): kikapcsolva nincs nyoma; felépítés mindkét szereposztással és mindhárom megyében; előtörténet;
 * azonos futás és betöltött másolat (az előtörténet közepén, választási napon, öröklés után, január 1-jén); halálesetek; a településen túli tisztségek; szabályváltozás; horgonynap előtti kezdés; ellenőrzők.
 * A mechanizmusok próbái nevet, kulcsot nem olvasnak: a lakót mindig az állapota választja ki. A kikapcsolt modul bájtazonosságát a szülő fával a labor méri (F/scripts/b2/off-ident.sh), nem ez a fájl.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, iso, ymd } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { wiring } from '../src/usa/hooks.ts';
import type { UsRace } from '../src/usa/types.ts';
import { keys } from '../src/usa/util.ts';
import { OF, kindOf } from '../src/usa/office.ts';
import { countyCols, ctyIdx, legSeats, stateChamberRow } from '../src/usa/data.ts';
import { bodySeats, holder } from '../src/usa/seats.ts';
import { setRule } from '../src/usa/rules.ts';
import { die, isReal, person as personOf, setParty } from '../src/usa/people.ts';
import { raceOf, unitFor } from '../src/usa/race.ts';
import { statePos } from '../src/usa/parties.ts';
import { lean } from '../src/usa/voters.ts';
import { ADULT, EST_MARK, FCAPS, ageOf, inPublic, signOf, type FicState, type Rid } from '../src/usa/fiction-types.ts';
import { FICTIONS, castOf } from '../src/usa/fiction-data.ts';
import { PAIR_RULE_HU } from '../src/usa/fiction-life.ts';
import { ELECTED } from '../src/usa/fiction-town.ts';
import { districts, enterRace, person } from '../src/usa/fiction-bridge.ts';
import { anchorOf } from '../src/usa/fiction-open.ts';
import { before, buildFiction, ctxPre, ficAbout, monthsTo, openLive, openPre, openTown, preMonth, sizeOf, townBad } from '../src/usa/fiction.ts';

setStrict(true);
const IDS = Object.keys(FICTIONS); let base = '';
/** Üres (modul nélküli) világ a kezdőnapon; minden hívás független másolat. */
function bare(seed = 'fic'): World { if (!base) { const w = newGame({ seed: 'fic', mode: 'observer', country: 'HUN' }); initUs(w); base = JSON.stringify(w); } const w = JSON.parse(base) as World; w.us!.seed = seed; usLoad(w); return w; }
const town = (w: World): FicState => w.us!.x!.fiction!;
function built(id = IDS[0], seed = 'fic', o: { host?: string; shift?: number } = {}): World { const w = bare(seed); buildFiction(w, { id, ...o }); return w; }
const copy = (w: World): World => { const c = JSON.parse(JSON.stringify(w)) as World; usLoad(c); return c; };
const ok = (w: World, what = ''): void => assert.deepEqual(validate(w), [], `${iso(w.day)} ${what}`);
const same = (a: World, b: World, what: string): void => assert.ok(JSON.stringify(a) === JSON.stringify(b), what);
/** Léptetés; havonta minden ellenőrző fut. */
function go(w: World, to: number, each?: () => void): void { while (w.day < to) { labStep(w); if (ymd(w.day).d === 1) ok(w); each?.(); } }
const adults = (S: FicState, day: number, lo = ADULT, hi = 99): Rid[] => keys(S.r).filter((i) => S.r[i].loc < 0 && S.r[i].st !== 's' && ageOf(S.r[i], day) >= lo && ageOf(S.r[i], day) <= hi);

test('kikapcsolva: nincs `fiction` kulcs, nincs számláló; bekapcsolva a kezelők a rögzített eseményeken vannak', () => {
  const w = bare(); for (let i = 0; i < 70; i++) labStep(w); assert.equal(w.us!.x?.fiction, undefined); assert.ok(!JSON.stringify(w).includes('fic:')); assert.ok(!keys(w.us!.log.s).some((k) => /^(br|fic)\./.test(k)));
  assert.deepEqual(wiring().filter((x) => x.endsWith(':fiction')).map((x) => x.split(':')[0]), ['census', 'crisis', 'cycle', 'day', 'elected', 'law', 'load', 'month', 'party', 'plan', 'rule', 'seated', 'year']);
});

test('hibás beállítás: magyar hiba, változatlan állapot; a modul leírása tartalmazza a párkapcsolatok szabályát', () => {
  const w = bare(), s = JSON.stringify(w), no = (o: { id: string; host?: string; shift?: number }, re: RegExp): void => { assert.throws(() => buildFiction(w, o), re); assert.equal(JSON.stringify(w), s); };
  no({ id: 'x' }, /ismeretlen kitalált település/); no({ id: IDS[0], host: '06037' }, /nem választható/); no({ id: IDS[0], shift: 0.5 }, /egész szám/); no({ id: IDS[0], shift: 400 }, /egész szám/);
  buildFiction(w, { id: IDS[0] }); assert.throws(() => buildFiction(w, { id: IDS[1] }), /már van/); for (const id of IDS) { const t = ficAbout(id); assert.ok(t.includes(PAIR_RULE_HU) && t.includes(FICTIONS[id].notice)); }
});

test('felépítés: mindkét szereposztás és mindhárom megye – betöltött helyek, személyek, előtörténet, időpontok, érvényes állapot', (t) => {
  for (const id of IDS) for (const host of castOf(id).town.hosts) {
    const w = built(id, 'fic', { host }), us = w.us!, S = town(w), lab = `${id}/${host}`; ok(w, lab); assert.equal(S.o.host, ctyIdx(host)); assert.equal(S.d0, w.day); assert.equal(S.an, anchorOf(castOf(id), 0)); assert.equal(S.base.length, 9); assert.equal(S.c.logBad, undefined);
    // a felépítésben nincs üres hely 90 napnál tovább, és a közéletben tevékeny felnőtteknek van személyük, kiskorúnak nincs
    for (const x in S.of) assert.ok(S.of[x].h || w.day - S.of[x].since <= 90, `${lab} ${x}`); for (const i in S.r) { const r = S.r[i]; if (ageOf(r, w.day) < ADULT) assert.equal(r.pid, undefined); else if (inPublic(us, S, i)) assert.ok(r.pid !== undefined && us.ppl.a[r.pid].fic === 1, `${lab} ${i}`); }
    // előtörténet: jelölt, legfeljebb 15 bejegyzés, tíz évi sor, évi egy költségvetés; valós személy sehol
    const P = S.L.filter((l) => l.pre); assert.ok(P.length > 5 && P.length <= FCAPS.pre, `${lab}: ${P.length}`); assert.ok(S.L.every((l) => (l.d < w.day) <= (l.pre === 1))); assert.equal(S.y.length, 11); assert.equal(S.c.budget, 11); assert.ok((S.c.el ?? 0) >= 26); assert.ok(!/"[^"]*r\d+[^"]*"/.test(JSON.stringify(keys(S.r).map((i) => S.r[i].pid ?? ''))));
    for (const of of ELECTED) assert.ok(S.of[of].until > w.day, of); assert.ok(S.cal.length > 0 && S.cal[0][0] > w.day); assert.ok(sizeOf(S) < FCAPS.bytes); t.diagnostic(`${lab}: ${keys(S.r).length} lakó, ${keys(S.r).filter((i) => S.r[i].pid).length} személy, ${sizeOf(S)} bájt, ${S.c.el} választás, ebből ${S.c['el.contest'] ?? 0} több jelölttel`);
  }
});

test('előtörténet: minden becsült okot jelölés kísér, a tisztségek települési szintűek, a kezdőnapi munkanélküliség az élő értékhez illeszkedik', () => {
  const w = built(IDS[0], 'elo'), S = town(w); for (const l of S.L) if (l.pre) for (const y of l.why) if (/környezetben|tágabb térségben/.test(y)) assert.ok(y.endsWith(EST_MARK), y); for (const i in S.r) for (const c of S.r[i].car) if (c[0] < w.day && 'KEA'.includes(c[1]) && c[2]) assert.match(c[2], /^(?:F[MCSJPH]|b\d)/);
  const e = w.countries.USA!.eco.unemp + w.us!.st[countyCols().st[S.o.host]].eco.u; assert.ok(Math.abs(S.e.un - e) < 0.02, `${S.e.un} ${e}`); assert.ok(Math.abs(S.e.un - S.e.ub) < 0.025);
  // a becsült sor eltolása: a kezdőnapon a két környezet munkanélkülisége egyezik
  const p = before(w, { ...S, an: w.day - 400 }); assert.ok(Math.abs(ctxPre(p, w.day).env.u.v - e) < 0.0005, `${ctxPre(p, w.day).env.u.v} ${e}`);
});

test('azonosság: két felépítés egyezik; az előtörténet közepén mentett és betöltött világ ugyanoda jut', () => {
  for (const id of IDS) {
    const a = built(id, 'azon'), b = built(id, 'azon'); same(a, b, id); assert.notEqual(JSON.stringify(town(built(id, 'mas'))), JSON.stringify(town(a)));
    let w = bare('azon'), p = before(w, openTown(w, { id })); openPre(w, p);
    monthsTo(p.S.an, w.day).forEach((d, i) => { if (i === 61) { w = copy(w); p = before(w, town(w)); } preMonth(w, p, d, d === w.day); }); openLive(w, town(w)); same(w, a, id + ': az előtörténet közepén betöltve');
  }
});

test('azonosság futás közben: választási napon, öröklés után és január 1-jén betöltött másolat bájtra ugyanúgy folytatja; havonta érvényes állapot', () => {
  const w = built(IDS[0], 'fut'), S = town(w), us = w.us!, el = dayOf(2027, 11, 2), end = dayOf(2028, 2, 3), saved: [string, World][] = []; assert.ok(S.cal.some((x) => x[0] === el && x[1] === 'gen'), 'van települési választás');
  go(w, dayOf(2027, 6, 14));
  // öröklés: egy vagyonos, motorbeli személlyel rendelkező cégtulajdonos halála hónap közben
  const own = keys(S.b).flatMap((b) => S.b[b].o.map((o) => o[0])).find((i) => i !== 'x' && S.r[i]?.pid !== undefined) ?? adults(S, w.day).find((i) => S.r[i].pid !== undefined)!, p = S.r[own].pid!; assert.ok(p); const n = keys(S.r).length; die(w, p); go(w, dayOf(2027, 7, 1)); assert.equal(S.r[own], undefined); assert.ok(keys(S.r).length <= n); assert.ok(S.a.some((o) => o.i === own && (o.pid === undefined || o.pid === p))); assert.ok(!keys(S.b).some((b) => S.b[b].o.some((o) => o[0] === own))); saved.push(['öröklés után', copy(w)]);
  go(w, el); assert.ok(S.el.some((e) => e.d === el)); saved.push(['választási napon', copy(w)]); go(w, dayOf(2028, 1, 1)); saved.push(['január 1-jén', copy(w)]); go(w, end); const s = JSON.stringify(w); for (const [k, c] of saved) { go(c, end); assert.ok(JSON.stringify(c) === s, k); } assert.equal(us.log.bad, 0);
});

/** Kényszerített kedvező feltételek (a teszthez): a lakó a terület erősebb pártjának irányát és jelölését viszi, erős, a kitalált ellenfelek gyengék. */
function lined(w: World, i: Rid, unit: string): void {
  const us = w.us!, r = town(w).r[i], pa = us.env.top[lean(w, unit) > 0 ? 0 : 1], st = countyCols().st[town(w).o.host]; if (r.pid === undefined) r.o = [...statePos(us, st, pa), 0.5, 0.5, 0.5].map(signOf).join(''); const p = person(w, town(w), i)!; if (personOf(us, p)!.p !== pa) setParty(w, p, pa, ['1 próba']);
}
const favour = (r: UsRace, pid: string): void => { for (const c of r.c) if (c.p[0] !== 'r') { c.q = c.p === pid ? 1 : -1; c.m = c.p === pid ? 60 : -60; } };

test('kifelé: egy-egy lakó megyei, tagállami és szövetségi versenybe a motoron át lép be, és megválasztva a helyén ül; a települési helye megüresedik; a motor naplójában jelölt sor áll', () => {
  const w = built(IDS[1], 'ki'), us = w.us!, S = town(w), h = S.o.host, st = countyCols().st[h], free = (): Rid => { const i = adults(S, w.day, 31, 60).find((x) => S.r[x].ek === undefined && S.r[x].run === undefined && !keys(S.cd).some((o) => S.cd[o].some((k) => k.r === x)) && x !== used[0] && x !== used[1]); assert.ok(i); used.push(i); return i; }, used: Rid[] = [];
  const enter = (i: Rid, ofs: string[]): string => { for (const of of ofs) if (enterRace(w, S, i, of) === null) { ok(w, of); return of; } assert.fail('egyik versenybe sem lehetett belépni: ' + ofs.join(' ')); }, push = (i: Rid, of: string): void => { const r = raceOf(us, of); if (r && r.stg !== 'done') favour(r, S.r[i].pid!); };
  // megye, 2027: települési helyet betöltő lakó
  const council = S.of['FC-1'].h || S.of['FC-0'].h, a = S.r[council].run === undefined && ageOf(S.r[council], w.day) >= 21 ? council : free(); if (!used.includes(a)) used.push(a); const of1 = enter(a, Array.from({ length: bodySeats('CB', h).n }, (_, i) => OF.board(h, i))); go(w, dayOf(2027, 12, 1), () => push(a, of1));
  assert.equal(S.r[a].ek, of1); assert.equal(holder(us, of1)!.h, S.r[a].pid); assert.ok(!keys(S.of).some((o) => S.of[o].h === a)); assert.ok(S.L.some((l) => l.k === 'career' && l.r?.includes(a))); assert.ok(us.log.e.some((e) => e.a?.includes(S.r[a].pid!) && e.o?.includes(of1)), 'a motor naplója');
  // tagállam és Képviselőház, 2028
  go(w, dayOf(2028, 1, 1)); const b = free(), c = free(), d = districts(w, S), code = us.st[st].id; lined(w, b, 'cty:' + h); lined(w, c, unitFor(`H:${code}-${d.cd}`)); const of2 = enter(b, legSeats(stateChamberRow(st, 'L')).flatMap((x, i) => (x.district === d.sl ? [OF.leg(st, 'L', i)] : []))), of3 = enter(c, [`H:${code}-${d.cd}`]); assert.equal(kindOf(of2), 'SL');
  // a valós hivatalban lévő nem gyengíthető (`favour` kihagyja), ezért az országos hangulat is a lakó pártjának kedvez
  const tilt = personOf(us, S.r[c].pid!)!.p === us.env.top[0] ? 0.6 : -0.6; go(w, dayOf(2029, 1, 10), () => { push(b, of2); push(c, of3); us.x!.voters!.e = tilt; }); for (const [i, of] of [[b, of2], [c, of3]] as const) { assert.equal(S.r[i].ek, of, of); assert.equal(holder(us, of)!.h, S.r[i].pid); assert.equal(personOf(us, S.r[i].pid!)!.of, of); }
  // ha a motor a hivatalba lépést nem naplózta (megyei hely pártváltás nélkül), a modul írja be, jelölt egységgel, egyszer
  { const p = S.r[b].pid!; us.log.e = us.log.e.filter((e) => !e.a?.includes(p)); delete S.r[b].ek; go(w, dayOf(2029, 2, 2)); const L = us.log.e.filter((e) => e.a?.includes(p) && e.o?.includes(of2)); assert.equal(L.length, 1); assert.equal(L[0].u, 'fic:' + S.id); assert.equal(S.r[b].ek, of2); }
  assert.ok(S.el.some((e) => e.of === 'P' && ymd(e.d).y === 2028) && S.L.some((l) => l.k === 'vote')); assert.equal(us.log.bad, 0);
});

test('polgármesterváltás a motor naplójában: egy sor, jelölt egységgel, helyőrzővel', () => {
  const w = built(IDS[0], 'polg'), S = town(w), us = w.us!, m = S.of.FM.h; assert.ok(m && S.r[m].pid); assert.ok(!us.log.e.some((e) => e.u?.startsWith('fic:'))); die(w, S.r[m].pid!); go(w, dayOf(2027, 3, 3)); assert.ok(S.of.FM.h && S.of.FM.h !== m, 'a tanács betöltötte a helyet');
  const L = us.log.e.filter((e) => e.u === 'fic:' + S.id); assert.equal(L.length, 1); assert.deepEqual(L[0].a, [S.r[S.of.FM.h].pid]); assert.match(L[0].t, /\(fiktív település\): \{p0\}/); assert.ok(L[0].why.every((x) => /\d/.test(x)));
});

test('szabályváltozás: a befogadó tagállam választási rendje után a települési időpontok és a pártosság másnap frissülnek; más tagállamé nem érinti', () => {
  const w = built(IDS[1], 'szab'), S = town(w), st = countyCols().st[S.o.host], dates = (): string => JSON.stringify(S.cal.filter((x) => x[1] === 'gen')); go(w, dayOf(2027, 1, 20)); const d0 = dates(); assert.ok(d0.length > 2); const cands = (): Rid[] => Object.values(S.cd).flatMap((L) => L.map((k) => k.r)), inc = cands();
  setRule(w, st === 5 ? 6 : 5, 'muni.time', 'v', ['1 próba']); labStep(w); assert.equal(dates(), d0); setRule(w, st, 'muni.part', 'n', ['1 próba']); assert.equal(S.redo, 1); labStep(w); assert.equal(S.redo, undefined); assert.equal(dates(), d0, 'az időpont nem változott'); for (const i of inc) assert.ok(cands().includes(i) || S.r[i].run !== undefined, 'a jelölt megmarad, vagy magasabb tisztségért indul: ' + i);
  let moved = false; for (const v of ['e', 'v', 'o', 'n']) { try { setRule(w, st, 'muni.time', v, ['1 próba']); } catch { continue; } if (S.redo) { labStep(w); if (dates() !== d0) moved = true; } } assert.ok(moved, 'az új rend időpontjai'); ok(w);
});

test('horgonynap előtti kezdés: a később születők a születésük hónapjában érkeznek, tisztséget csak 25 évesnél idősebb visel, az állapot havonta érvényes', () => {
  for (const id of IDS) {
    const w = built(id, 'kor', { shift: 28 }), S = town(w), C = castOf(id); assert.equal(S.an, w.day); assert.ok(anchorOf(C, 28) > w.day); ok(w, id); assert.deepEqual(townBad(S, w.day), []); assert.equal(S.L.filter((l) => l.pre).length, 0);
    const have = keys(S.r).filter((i) => S.r[i].org === 'c').length; assert.ok(have < C.res.length && have > 5, `${have}`); for (const x in S.of) { const h = S.of[x].h; if (h && S.r[h].org === 'c') assert.ok(ageOf(S.r[h], w.day) >= 25); }
    const born = new Set<Rid>(); go(w, dayOf(2029, 2, 1), () => { for (const i of keys(S.r)) if (S.r[i].org === 'c' && S.r[i].b > dayOf(2027, 1, 1)) born.add(i); }); assert.ok(born.size > 0, 'érkezett gyermek'); for (const i of born) if (S.r[i]) assert.ok(S.r[i].b <= w.day && S.r[i].st === 's');
  }
  const w = built(IDS[0], 'kor', { shift: -5 }), S = town(w); assert.equal(ymd(S.an).y, 2011); ok(w); assert.equal(S.y.length, 16);
});

test('ellenőrzők: túl nagy állapot, valós személy azonosítója, jelöletlen személy, kiskorú tisztsége', () => {
  const w = built(IDS[0], 'ell'), s = JSON.stringify(w), S0 = town(w); const bad = (f: (S: FicState, x: World) => void, re: RegExp): void => { const x = JSON.parse(s) as World; usLoad(x); f(town(x), x); assert.ok(validate(x).some((m) => re.test(m)), `${re}: ${validate(x).slice(0, 3)}`); };
  const who = keys(S0.r).find((i) => S0.r[i].pid)!, kid = keys(S0.r).find((i) => ageOf(S0.r[i], w.day) < 18)!; bad((S) => { S.L[0].t += 'x'.repeat(60000); }, /fiction:size/); bad((S) => { S.r[who].pid = 'r1'; }, /fiction:people.*valós/); bad((S, x) => { delete x.us!.ppl.a[S.r[who].pid!].fic; }, /fiction:people.*nem jelölt/); if (kid) bad((S) => { S.of.FM.h = kid; }, /fiction:rules/);
  assert.ok(!keys(S0.r).some((i) => isReal(S0.r[i].pid)));
});
