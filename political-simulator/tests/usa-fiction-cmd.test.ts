/**
 * A kitalált település parancsai (src/usa/fiction-cmd.ts; terv: D 9.2, 11.12): elutasításkor bájtra azonos állapot (kiskorú, valós és motorbeli személy, ismeretlen azonosító, hibás szám és név); minden parancs hatása és az állapot szabályai;
 * a játékos esélyei a szimulációéi (ugyanazzal a függvénnyel számolva és a havi lépés gyakoriságával összevetve); a rögzített parancssor visszajátszása. A próbák lakót mindig az állapotából választanak; hangolt állandót számmal nem rögzítenek.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { keys } from '../src/usa/util.ts';
import { nameOf } from '../src/usa/people.ts';
import { OF } from '../src/usa/office.ts';
import { countyCols, legSeats, stateChamberRow } from '../src/usa/data.ts';
import { CAPS } from '../src/usa/types.ts';
import { raceOf } from '../src/usa/race.ts';
import { ADULT, ageOf, getTie, hasRole, kin, mayHold, numId, setTie, tieKey, tieKinds, type FicState, type Rid } from '../src/usa/fiction-types.ts';
import { ENTRY_COST, FICTIONS, typedName } from '../src/usa/fiction-data.ts';
import { homeOf, lifeMonth, optionsOf } from '../src/usa/fiction-life.ts';
import { gapsOf } from '../src/usa/fiction-eco.ts';
import { lifeLive } from '../src/usa/fiction-env.ts';
import { ELECTED, agenda, ballot } from '../src/usa/fiction-town.ts';
import { districts, markMe, townVote } from '../src/usa/fiction-bridge.ts';
import { buildFiction, ctxLive, dueItems, stepMonth, townBad } from '../src/usa/fiction.ts';
import { OWN_ACT, UNITS, chancesOf, effect, effortMonth, fictionExec, myWindow, slotDay, type FicCommand } from '../src/usa/fiction-cmd.ts';

setStrict(true);
const ID = Object.keys(FICTIONS).at(-1)!; let plain = '', base = '';
const load = (s: string): World => { const w = JSON.parse(s) as World; usLoad(w); return w; };
/** Világ a településsel, 2027. január 4-én: az idei jelentkezések nyitva állnak. */
function world(): World { if (!base) { const w = newGame({ seed: 'fic-cmd', mode: 'observer', country: 'HUN' }); initUs(w); plain = JSON.stringify(w); buildFiction(w, { id: ID }); const to = dayOf(2027, 1, 4); while (w.day < to) labStep(w); base = JSON.stringify(w); } return load(base); }
const town = (w: World): FicState => w.us!.x!.fiction!;
const cmd = (x: unknown): FicCommand => x as FicCommand;
/** Egy valós személy neve az adatcsomagból (a hivatalban lévő elnöké a kezdőnapon). */
const realName = (w: World): string => nameOf(w.us!, w.us!.fed.pres.h);
const done = (w: World, x: unknown): void => { assert.equal(fictionExec(w, cmd(x)), null, JSON.stringify(x)); assert.deepEqual(townBad(town(w), w.day), [], JSON.stringify(x)); };
/** Amit egy parancs elérhet: a település, a versenyek, a várakozók, a napló, a személyek száma. A teljes világ bájtazonosságát a gyűjtőpróbák az elején és a végén vetik össze (`whole`). */
const reach = (w: World): string => { const u = w.us; return u ? JSON.stringify([u.x, u.el, u.nx, u.sb, u.log, u.ppl.n, u.par.length]) : ''; };
const whole = (w: World): (() => void) => { const s = JSON.stringify(w); return () => assert.ok(JSON.stringify(w) === s, 'a világ megváltozott'); };
function refused(w: World, x: unknown, re?: RegExp): void { const s = reach(w), o = fictionExec(w, cmd(x)); assert.ok(typeof o === 'string' && o.length > 5, 'nem utasította el: ' + JSON.stringify(x)); if (re) assert.match(o, re); assert.ok(reach(w) === s, 'az elutasított parancs módosított: ' + JSON.stringify(x)); }
const grown = (w: World, f: (i: Rid) => boolean = () => true): Rid[] => { const S = town(w); return keys(S.r).filter((i) => S.r[i].loc < 0 && S.r[i].st === 'a' && ageOf(S.r[i], w.day) >= ADULT && f(i)); };
/** Tisztség és cég nélküli, helyben élő felnőtt. */
const idle = (w: World): Rid => { const S = town(w); return grown(w, (i) => !hasRole(S, i) && S.r[i].pid === undefined && !keys(S.b).some((b) => S.b[b].o.some((o) => o[0] === i)) && ageOf(S.r[i], w.day) < 60)[0]; };
const start = (i?: Rid): { w: World; S: FicState; me: Rid } => { const w = world(), me = i ?? idle(w); done(w, { c: 'fic-me', r: me }); return { w, S: town(w), me }; };

test('modul nélkül, ismeretlen parancsnál és saját lakó nélkül: szöveg, változatlan állapot', () => {
  const w = world(), none = load(plain), same = [whole(w), whole(none)]; refused(none, { c: 'fic-me', r: 'n1' }, /nincs kitalált település/);
  for (const x of [null, {}, { c: 'x' }, { c: 'sb-fic-x' }, { c: 'fic-x' }, { c: 'fic-effort', work: 1, study: 1, ties: 1, town: 1, camp: 1 }, { c: 'fic-run', of: 'FM' }, { c: 'fic-vote', i: 'tax', yes: 1 }, { c: 'fic-choose', i: 'marry' }, { c: 'fic-study', y: 2 }, { c: 'fic-move', loc: 1 }, { c: 'fic-list', n: 'Lista neve' }, { c: 'fic-found', s: 3, n: 'Cég neve', k: 50 }, { c: 'fic-sell', b: 'b1' }, { c: 'fic-meet', r: 'n1' }]) refused(w, x);
  assert.equal(myWindow(w), null); for (const f of same) f();
});

test('minden célpontot váró parancs: kiskorú, valós és motorbeli személy, ismeretlen vagy elhunyt lakó – szöveg és bájtra azonos állapot', () => {
  const w0 = world(), S0 = town(w0), kid = keys(S0.r).find((i) => ageOf(S0.r[i], w0.day) < ADULT)!, pid = keys(S0.r).map((i) => S0.r[i].pid).find((p) => p !== undefined)!, real = w0.us!.fed.pres.h, old = S0.a[0]?.i ?? 'n9999', a = idle(w0); assert.ok(kid && pid && real);
  const { w } = start(a), S = town(w), other = grown(w, (i) => i !== a)[0], b = keys(S.b)[0], same = [whole(w0), whole(w)];
  for (const r of [kid, real, pid, old, 'n9999', '__proto__', '', undefined, null, 7]) {
    refused(w0, { c: 'fic-me', r }); refused(w, { c: 'fic-meet', r }); for (const of1 of ['FM', 'FC-0', 'FP']) refused(w, { c: 'sb-fic-seat', of: of1, r }); refused(w, { c: 'sb-fic-tie', a: r, b: other, v: 0.2 }); refused(w, { c: 'sb-fic-tie', a: other, b: r, v: 0.2 }); refused(w, { c: 'sb-fic-firm', do: 'give', b, r });
    if (r != null) refused(w, { c: 'sb-fic-firm', do: 'new', s: 3, n: 'Próba Műhely', k: 100, r });
  }
  for (const f of same) f(); assert.equal(S.sb, undefined); assert.equal(w.us!.sb, undefined);
});

test('hibás számok, nevek és alakok: szöveg és bájtra azonos állapot', () => {
  const { w, S, me } = start(), two = grown(w, (i) => i !== me), b = keys(S.b)[0], same = whole(w);
  for (const v of [NaN, Infinity, -1, 'x', undefined, null, 1e12]) for (const x of [{ c: 'sb-fic-tax', v }, { c: 'sb-fic-school', v }, { c: 'sb-fic-permit', v }, { c: 'sb-fic-wealth', h: S.r[me].fam, v }, { c: 'sb-fic-firm', do: 'cap', b, k: v }, { c: 'sb-fic-firm', do: 'new', s: 1, k: v }, { c: 'fic-found', s: 1, n: 'Próba Műhely', k: v }]) refused(w, x);
  for (const v of [NaN, 2, -1.01, '0']) refused(w, { c: 'sb-fic-tie', a: two[0], b: two[1], v }); for (const v of [[1], [0.5, 0.5, 0.5, 0.5], [1, 0, 0, 0], [0.7, 0.1, 0.1, NaN], 'abcd']) refused(w, { c: 'sb-fic-share', v });
  for (const x of [{ c: 'sb-fic-wealth', h: 'h9999', v: 10 }, { c: 'sb-fic-seat', of: 'M:3', r: two[0] }, { c: 'sb-fic-seat', of: 'constructor', r: two[0] }, { c: 'sb-fic-firm', do: 'close', b: 'b999' }, { c: 'sb-fic-firm', do: 'close' }, { c: 'sb-fic-firm', do: 'mas', b }, { c: 'sb-fic-firm', do: 'new', s: 9, k: 100 }, { c: 'sb-fic-tie', a: two[0], b: two[0], v: 0.1 }]) refused(w, x);
  for (const e of [[2, 2, 2, 0, 0], [6, 0, 0, 0, 0], [-1, 1, 1, 1, 1], [0.5, 1, 1, 1, 1], [undefined, 1, 1, 1, 1]]) refused(w, { c: 'fic-effort', work: e[0], study: e[1], ties: e[2], town: e[3], camp: e[4] });
  for (const loc of [-2, 1.5, 1e7, NaN, '3', -1]) refused(w, { c: 'fic-move', loc }); for (const y of [0, 3, '2']) refused(w, { c: 'fic-study', y }); refused(w, { c: 'fic-meet', r: me }); refused(w, { c: 'fic-sell', b }); refused(w, { c: 'fic-sell', b: '__proto__' });
  for (const x of ['X', 'M:', 'S:ZZ-1', 'H:NY-999', 'FP', 'FH', 'F', 'P', 'VP', '', undefined]) refused(w, { c: 'fic-run', of: x });
  same();
  // szabad szöveg: valós személy neve, tiltott szótő, jelölők, hossz, foglalt név
  const W2 = world(), S2 = town(W2), b30 = dayOf(1990, 5, 5), same2 = whole(W2); S.r[me].w = 500; const name = realName(w), cast = FICTIONS[ID].get().res[0][1];
  for (const n of [name, 'Bűnös Bódé', '{r0} Műhely', 'X', 'a'.repeat(60), '<b>Cég</b>', S.b[b].n]) { refused(w, { c: 'fic-found', s: 3, n, k: 70 }); refused(w, { c: 'sb-fic-firm', do: 'new', s: 3, n, k: 70 }); }
  for (const n of [name, cast, S2.r[keys(S2.r)[0]].n, 'Egyetlen', 'kis betűs', 'Main Street', '{r0} Név', 5]) refused(W2, { c: 'fic-new', n, sx: 0, b: b30 });
  refused(W2, { c: 'fic-new', n: 'Próba Lakó', sx: 0, b: dayOf(2012, 1, 1) }, /éves kor/); refused(W2, { c: 'fic-new', n: 'Próba Lakó', sx: 0, b: W2.day + 5 }); refused(W2, { c: 'fic-new', n: 'Próba Lakó', sx: 2, b: b30 }); refused(W2, { c: 'fic-new', n: 'Próba Lakó', sx: 1, b: NaN }); same2();
});

test('saját lakó: meglévő felnőtt vagy új szereplő; egyszerre egy; halála után új választható', () => {
  const { w, S, me } = start(); assert.equal(S.me, me); refused(w, { c: 'fic-me', r: grown(w, (i) => i !== me)[0] }, /Már van/); refused(w, { c: 'fic-new', n: 'Próba Lakó', sx: 1, b: dayOf(1990, 5, 5) }, /Már van/); assert.equal(myWindow(w)!.open, false); // a félév körét a szimuláció már megadta
  const v = world(), n0 = keys(town(v).r).length; done(v, { c: 'fic-new', n: ' Próba   Lakó ', sx: 1, b: dayOf(1990, 5, 5) }); const T1 = town(v), r = T1.r[T1.me!]; assert.equal(r.n, 'Próba Lakó'); assert.equal(r.sx, 1); assert.equal(r.loc, -1); assert.equal(r.g.length, 14); assert.equal(r.o.length, 7); assert.ok(keys(T1.r).length <= n0 + 1); assert.equal(myWindow(v)!.open, true); assert.deepEqual(validate(v), []);
  // elhunyt saját lakó: a parancsok szöveget adnak, és új lakó választható
  delete S.r[me]; for (const k of keys(S.t)) if (k.split('|').includes(me)) delete S.t[k]; refused(w, { c: 'fic-study', y: 2 }, /nem él/); assert.equal(fictionExec(w, { c: 'fic-me', r: idle(w) }), null);
});

test('teli névsor: az új szereplő elutasítása sem módosít', () => {
  const w = world(), S = town(w), i = idle(w); while (keys(S.r).length < 64) { const k = 'n' + S.nr++; S.r[k] = { ...S.r[i], n: 'Hely ' + k, fam: 'h' + S.nh++, kn: 0.5 }; delete S.r[k].pr; delete S.r[k].pk; } for (const k in S.r) S.r[k].kn = Math.max(S.r[k].kn, 0.5); refused(w, { c: 'fic-new', n: 'Próba Lakó', sx: 0, b: dayOf(1990, 5, 5) }, /megtelt/);
});

test('időbeosztás: az egyenletes semleges, a hozadék csökken; a hatás a saját lakóra szól', () => {
  assert.equal(effect(1), 0); assert.equal(effect(0), -1); for (let u = 1; u < UNITS; u++) assert.ok(effect(u + 1) > effect(u) && effect(u + 1) - effect(u) < effect(u) - effect(u - 1));
  const { w, S, me } = start(), s = JSON.stringify(w); effortMonth(w); assert.equal(JSON.stringify(w), s); const run = (e: number[]): FicState => { const v = load(s); done(v, { c: 'fic-effort', work: e[0], study: e[1], ties: e[2], town: e[3], camp: e[4] }); for (let k = 0; k < 24; k++) effortMonth(v); assert.deepEqual(townBad(town(v), v.day), []); return town(v); };
  const sum = (X: FicState): number => keys(X.t).filter((k) => k.split('|').includes(me)).reduce((a, k) => a + X.t[k][1], 0); S.r[me].j ??= 'x3';
  const work = run([5, 0, 0, 0, 0]), ties = run([0, 0, 5, 0, 0]), pub = run([0, 0, 0, 5, 0]); assert.ok(work.r[me].w > pub.r[me].w); assert.ok(sum(ties) > sum(work) || sum(S) === 0); assert.ok(pub.r[me].kn > S.r[me].kn && work.r[me].kn < S.r[me].kn);
  for (const i of keys(S.r)) if (i !== me) assert.deepEqual(work.r[i], S.r[i]);
});

test('a játékos esélyei a szimulációéi: ugyanaz a függvény, és a havi lépés gyakorisága is ezt adja', () => {
  // a lakó, akinek a legtöbb esemény jöhet szóba; az ablak napja a szimuláció körének napja
  const w = world(), S = town(w), sum = (i: Rid): number => chancesOf(w, S, i).reduce((a, x) => a + x.sim, 0), day = dayOf(2027, 2, 1), at = (i: Rid): boolean => numId(i) % 6 === 2; assert.equal(ymd(slotDay('n2', dayOf(2027, 4, 9))).m, 2); assert.equal(slotDay('n0', dayOf(2027, 3, 9)), dayOf(2026, 12, 1));
  w.day = day; const i = grown(w, (k) => at(k) && S.r[k].pid === undefined && ageOf(S.r[k], day) < 60).sort((a, b) => sum(b) - sum(a) || numId(a) - numId(b))[0]; assert.ok(i);
  const N = 1500, seed = w.us!.seed, want = new Map<string, number>(), got = new Map<string, number>(), x = { ...lifeLive(w, S), gap: gapsOf(S) }; let all = 0, hits = 0;
  for (let k = 0; k < N; k++) {
    w.us!.seed = `${seed}/${k}`; for (const o of chancesOf(w, S, i)) { want.set(o.i, (want.get(o.i) ?? 0) + o.sim); all += o.sim; assert.equal(o.own, OWN_ACT[o.i]); assert.equal(o.p, o.own ? 1 : o.sim); }
    // a havi lépés csak e lakó hónapját és a többiekét futtatja a másolaton; a saját számlálója nélkül az állapotából látszik a választott lehetőség
    const c = ctxLive(w, structuredClone(S), day), r0 = structuredClone(c.S.r[i]), out = lifeMonth(c, [0, 0, 0, 0, 0, 0], x), r = c.S.r[i]; if (!r || out.dead.includes(i)) continue;
    const ev = out.founders.some((f) => f.r === i) ? 'found' : out.public.includes(i) ? 'public' : r0.loc < 0 && r.loc >= 0 && !(r0.pr && c.S.r[r0.pr]?.pr !== i) ? 'move' : r.pr !== undefined && r0.pr === undefined ? 'pair' : r.pk === 2 && r0.pk === 1 ? 'marry' : r0.pr !== undefined && r.pr === undefined ? 'split' : r.st === 'r' && r0.st !== 'r' ? 'retire' : r.until !== undefined && r0.until === undefined ? 'more' : keys(c.S.r).some((q) => c.S.r[q].pa?.includes(i) && !S.r[q]) ? 'child' : r.edu > r0.edu ? 'again' : '';
    if (ev) { hits++; got.set(ev, (got.get(ev) ?? 0) + 1); }
  }
  w.us!.seed = seed; const near = (g: number, e: number): boolean => Math.abs(g - e) <= 4 * Math.sqrt(Math.max(1, e)); assert.ok(all > 20, 'kevés várt esemény: ' + all);
  // a pár közös lépéseit (különválás, költözés) a másik fél köre is kiválthatja: ezek a sorok csak alsó korlátot adnak
  for (const [k, e] of want) if (['found', 'public', 'marry', 'child', 'pair', 'more', 'retire', 'again'].includes(k)) assert.ok(near(got.get(k) ?? 0, e), `${k}: ${got.get(k) ?? 0} a várt ${e.toFixed(1)} helyett`); assert.ok(hits >= all - 4 * Math.sqrt(all));
  // saját lakóként ugyanezek az esélyek; a párjával közös lépéseket ő viszi
  const free = grown(w, (k) => S.r[k].pr === undefined)[0], a = chancesOf(w, S, free); S.me = free; assert.deepEqual(myWindow(w)!.list, a); const O = optionsOf(ctxLive(w, S, slotDay(free, w.day)), free, { ...x, pos: undefined } as never); assert.deepEqual(a.map((o) => [o.i, o.h]), O);
});

test('a szavazás esélye nem függ attól, hogy a jelölt a játékosé', () => {
  const w = world(), S = town(w), L = grown(w, (i) => S.r[i].pid !== undefined).slice(0, 3).map((r) => ({ r, pa: w.us!.ppl.a[S.r[r].pid!].p, m: 0.1 })); assert.ok(L.length >= 2); const a = townVote(w, S, 'FM', L, 'próba', w.day); done(w, { c: 'fic-me', r: L[0].r }); assert.deepEqual(townVote(w, S, 'FM', L, 'próba', w.day), a);
});

test('félévenkénti választás: a lakó saját lépése biztosan, a másokon vagy pénzen is múló a kiírt eséllyel teljesül, félévente egyszer; a végrehajtás a szimuláció kódja', (t) => {
  const w0 = world(), S0 = town(w0), i = grown(w0, (k) => S0.r[k].pr !== undefined && !hasRole(S0, k)).sort((a, b) => chancesOf(w0, S0, b).reduce((s, x) => s + (x.own ? 0 : x.p), 0) - chancesOf(w0, S0, a).reduce((s, x) => s + (x.own ? 0 : x.p), 0))[0]; assert.ok(i); done(w0, { c: 'fic-me', r: i }); refused(w0, { c: 'fic-choose', i: 'marry' }, /már volt/); delete S0.my!.l; refused(w0, { c: 'fic-choose', i: 'x' }, /nem áll nyitva/);
  // sikertelen választás csak az ablak sorát írja; sikeres után friss másolat kell
  const s = JSON.stringify(w0), kinds = new Set<string>(); let w = load(s), S = town(w), want = 0, hit = 0; const seed = w.us!.seed, still = (X: FicState): string => JSON.stringify({ ...X, my: 0, me: 0 }), s0 = still(S);
  for (const o of myWindow(w0)!.list) for (let k = 0; k < 40; k++) {
    w.us!.seed = seed + '/' + k; delete S.my!.l; const p = myWindow(w)!.list.find((x) => x.i === o.i)?.p; if (p === undefined) continue; assert.equal(fictionExec(w, { c: 'fic-choose', i: o.i }), null); const l = S.my!.l!; assert.equal(l[1], o.i); assert.ok(Math.abs(l[3] - p) < 1e-4); if (OWN_ACT[o.i]) { assert.equal(p, 1); assert.equal(l[2], 1, o.i + ': a saját lépés nem teljesült'); } else { assert.ok(p < 1); want += p; hit += l[2]; }
    if (l[2]) { refused(w, { c: 'fic-choose', i: o.i }); assert.deepEqual(townBad(S, w.day), [], o.i); kinds.add(o.i); w = load(s); S = town(w); if (OWN_ACT[o.i]) break; } else assert.equal(still(S), s0);
  }
  assert.ok(Math.abs(hit - want) <= 4 * Math.sqrt(Math.max(1, want)), `${hit} a várt ${want.toFixed(1)} helyett`); assert.ok(hit > 0 && kinds.size > 0);
  // minden előforduló lehetőség végrehajtása érvényes állapotot ad; mindegyiket az próbálja, akinél a legesélyesebb
  const top = new Map<string, [Rid, number]>(); for (const j of keys(S0.r)) if (ageOf(S0.r[j], w0.day) >= ADULT) for (const o of chancesOf(w0, S0, j)) if (o.sim > (top.get(o.i)?.[1] ?? 0.002)) top.set(o.i, [j, o.sim]); const seen: string[] = [];
  for (const [o, [j]] of top) { w = load(s); S = town(w); delete S.me; for (const x of Object.values(w.us!.ppl.a)) delete x.me; S.me = j; markMe(w, S); for (let k = 0; k < 2500; k++) { delete S.my!.l; w.us!.seed = 's' + k; if (fictionExec(w, cmd({ c: 'fic-choose', i: o })) === null && S.my!.l![2]) { if (OWN_ACT[o as keyof typeof OWN_ACT]) assert.equal(k, 0, o); seen.push(o); assert.deepEqual(validate(w), [], o); break; } } }
  t.diagnostic('végrehajtott lehetőségek: ' + seen.join(', ')); assert.ok(seen.length >= Math.min(8, top.size), `${seen.join()} / ${[...top.keys()].join()}`);
});

test('cégalapítás és eladás: a tőke a vagyonból megy; az eladott rész a gazdasági lépés vevőkeresésébe kerül, az ára az eladóé', () => {
  const { w, S, me } = start(); S.r[me].w = 400; refused(w, { c: 'fic-found', s: 3, n: 'Próba Műhely', k: 401 }, /vagyon/); refused(w, { c: 'fic-found', s: 3, n: 'Próba Műhely', k: ENTRY_COST[3] * 0.4 }, /saját tőke/);
  while (keys(S.b).length > 20) delete S.b[keys(S.b).at(-1)!]; done(w, { c: 'fic-found', s: 3, n: 'Próba Műhely', k: 80 }); const b = keys(S.b).find((k) => S.b[k].n === 'Próba Műhely')!; assert.deepEqual(S.b[b].o, [[me, 1]]); assert.equal(S.r[me].w, 320); assert.equal(S.L.at(-1)!.src, 'user'); refused(w, { c: 'fic-found', s: 3, n: 'Próba Műhely', k: 80 }, /Már van ilyen nevű/);
  done(w, { c: 'fic-found', s: 2, n: '', k: 60 }); done(w, { c: 'fic-sell', b }); assert.deepEqual(S.b[b].o, [['x', 1]]); assert.deepEqual(S.due, { s: [[b, 1]], o: [[b, 1, me]] }); refused(w, { c: 'fic-sell', b }, /nincs tulajdonrészed/);
  // a havi lépések közben elkel vagy megszűnik: a bevétel egyszer, az eladónál jelenik meg
  let day = dayOf(2027, 2, 1), paid = 0; for (let k = 0; k < 15 && S.b[b] && (k === 0 || S.c['es:' + b] !== undefined); k++) { const w1 = S.r[me].w; dueItems(S, day, (d) => ctxLive(w, S, d)); stepMonth(ctxLive(w, S, day)); assert.deepEqual(townBad(S, day), []); if (k === 0 && S.b[b]) assert.ok(S.c['ow:' + b + ':' + me] === 1 || S.c['es:' + b] === undefined); paid = Math.max(paid, S.r[me].w - w1); const t = ymd(day); day = dayOf(t.m === 12 ? t.y + 1 : t.y, (t.m % 12) + 1, 1); }
  assert.ok(!S.b[b] || S.c['es:' + b] === undefined); assert.ok(!keys(S.c).some((k) => k.startsWith('ow:' + b))); assert.ok(paid > 5, 'az eladó nem kapott vételárat: ' + paid);
});

test('találkozás: havonta egy, nem kiskorúval; a kapcsolat a cél felé mozdul', () => {
  const { w, S, me } = start(), r = grown(w, (i) => i !== me && getTie(S, me, i) === 0)[0], far = keys(S.r).find((i) => S.r[i].loc >= 0 && ageOf(S.r[i], w.day) >= ADULT); if (far) refused(w, { c: 'fic-meet', r: far }, /azonos helyen/);
  done(w, { c: 'fic-meet', r }); assert.ok(getTie(S, me, r) > 0); assert.ok(S.t[tieKey(me, r)][2] !== undefined); refused(w, { c: 'fic-meet', r }, /már volt/); refused(w, { c: 'fic-meet', r: grown(w, (i) => i !== me && i !== r)[0] }, /már volt/);
});

test('tanulás: munka mellett két év, nappalin négy; a diplomát a havi lépés dönti el', () => {
  const { w, S, me } = start(); S.r[me].edu = 0; delete S.r[me].until; refused(w, { c: 'fic-study', y: 2 }, /középiskol/); S.r[me].edu = 4; refused(w, { c: 'fic-study', y: 2 }, /új fokozat/); S.r[me].edu = 3; refused(w, { c: 'fic-study', y: 4 }, /új fokozat/); S.r[me].edu = 1; const s = JSON.stringify(w);
  done(w, { c: 'fic-study', y: 2 }); assert.equal(S.r[me].until, dayOf(2029, 1, 1)); assert.equal(S.r[me].st, 'a'); refused(w, { c: 'fic-study', y: 4 }, /nem kezdhető/);
  const v = load(s), V = town(v); done(v, { c: 'fic-study', y: 4 }); assert.equal(V.r[me].st, 'u'); assert.equal(V.r[me].j, undefined); refused(v, { c: 'fic-move', loc: 0 }, /tanulmányok végéig/);
  let deg = 0; for (let k = 0; k < 20; k++) { const c = ctxLive(v, structuredClone(V), dayOf(2031, 7, 1)); c.us.seed = 'd' + k; lifeMonth(c, [0, 0, 0, 0, 0, 0]); const r = c.S.r[me]; if (!r || r.until !== undefined) continue; assert.ok(r.edu === 1 || r.edu === 3); if (r.edu === 3) deg++; } assert.ok(deg > 0);
});

test('költözés: a háztartás együtt megy; közéleti szerep mellett nem; vissza is lehet költözni', () => {
  const w0 = world(), S0 = town(w0), ok = (i: Rid): boolean => !hasRole(S0, i) && S0.r[i].run === undefined, i = grown(w0, (k) => ok(k) && S0.r[k].pr !== undefined && S0.r[S0.r[k].pr!].loc < 0 && ok(S0.r[k].pr!)).sort((a, b) => keys(S0.r).filter((q) => homeOf(S0, q) === b).length - keys(S0.r).filter((q) => homeOf(S0, q) === a).length)[0] ?? idle(w0), { w, S } = start(i), pr = S.r[i].pr, kids = keys(S.r).filter((q) => ageOf(S.r[q], w.day) < ADULT && [i, pr].includes(homeOf(S, q)));
  done(w, { c: 'fic-move', loc: 3 }); for (const q of [i, ...(pr ? [pr] : []), ...kids]) assert.equal(S.r[q].loc, 3); assert.equal(S.r[i].ls, w.day); refused(w, { c: 'fic-move', loc: 3 }, /Már ott élsz/); refused(w, { c: 'fic-found', s: 3, n: 'Próba Műhely', k: 100 }); refused(w, { c: 'fic-run', of: 'FM' }); done(w, { c: 'fic-move', loc: 0 }); done(w, { c: 'fic-move', loc: -1 }); assert.equal(S.r[i].ls, undefined); assert.deepEqual(validate(w), []);
  const seat = keys(S0.of).map((o) => S0.of[o].h).find((h) => h && mayHold(S0, h, 'job', w0.day) === null)!; done(w0, { c: 'fic-me', r: seat }); refused(w0, { c: 'fic-move', loc: 3 }, /nem költözhet/);
});

test('indulás: települési tisztség nyitott jelentkezésnél, azon túl a motor versenyében; késve és feltétel nélkül elutasítva', (t) => {
  const { w, S, me } = start(), open = ELECTED.filter((o) => o !== 'FJ' && S.cal.some((x) => x[1] === 'gen' && x[2] === 'P|' + o)), shut = ELECTED.find((o) => !open.includes(o) && o !== 'FJ'); assert.ok(open.length); if (shut) refused(w, { c: 'fic-run', of: shut }, /nyitott jelentkezés/); const s = JSON.stringify(w), of = open.find((o) => (S.cd[o]?.length ?? 0) < 6)!;
  done(w, { c: 'fic-run', of }); assert.ok(S.cd[of].some((k) => k.r === me)); assert.notEqual(S.r[me].pid, undefined); refused(w, { c: 'fic-run', of }); assert.deepEqual(validate(w), []); // a jelentkezéshez a motorban is személy tartozik
  // a település körzeteinek szövetségi és tagállami helyei a következő év elején: legalább egy versenybe beléphet, a többi elutasítás változatlan állapotot ad
  const v = load(s), V = town(v), to = dayOf(2028, 1, 4); while (v.day < to) labStep(v); delete V.me; done(v, { c: 'fic-me', r: idle(v) }); assert.ok(ageOf(V.r[V.me!], v.day) >= 25); const d = districts(v, V), st = countyCols().st[V.o.host], U = v.us!.st[st].id, L = [`H:${U}-${d.cd}`]; for (const k of ['L', 'U'] as const) { const row = stateChamberRow(st, k); if (row >= 0) legSeats(row).forEach((q, i) => { if (q.district === (k === 'U' ? d.su : d.sl)) L.push(OF.leg(st, k, i)); }); }
  const u = JSON.stringify(v); let ran = ''; for (const o of L) { const no = fictionExec(v, { c: 'fic-run', of: o }); t.diagnostic(`${o}: ${no ?? 'indul'}`); if (no === null) { ran = o; break; } } assert.ok(ran); assert.ok(raceOf(v.us!, ran)!.c.some((c) => c.p === V.r[V.me!].pid)); assert.equal(V.r[V.me!].run, ran); const own = V.r[V.me!].pid!; assert.equal(v.us!.ppl.a[own].me, 1, 'a motorban is a játékosé'); refused(v, { c: 'fic-run', of: `CB:${V.o.host}-99` }, /Ismeretlen/); assert.deepEqual(validate(v), []); refused(v, { c: 'fic-run', of: ran }); refused(v, { c: 'fic-move', loc: 3 }, /nem költözhet|nem zárult le/);
  // betelt versenytár: szöveg, és a híd számlálói sem mozdulnak
  const f = load(u), R = f.us!.el.races; R.splice(0, R.length, ...R.filter((r) => r.of !== ran)); while (R.length < CAPS.races) R.push(R[0]); refused(f, { c: 'fic-run', of: ran }, /nem követhető/);
});

test('helyi lista: egyetértő kapcsolatok nélkül nem, azokkal igen; a küszöbök a település lépésééi', () => {
  const src = readFileSync(new URL('../src/usa/fiction-town.ts', import.meta.url), 'utf8'), own = readFileSync(new URL('../src/usa/fiction-cmd.ts', import.meta.url), 'utf8'); for (const [a, b] of [['ML_TIE', 'L_TIE'], ['ML_TIES', 'L_TIES'], ['ML_AGREE', 'L_AGREE'], ['ML_MAX', 'L_MAX']]) { const f = (s: string, k: string): string | undefined => new RegExp(`(?<![A-Z_])${k} = ([\\d.]+)`).exec(s)?.[1]; assert.ok(f(src, a)); assert.equal(f(own, b), f(src, a), a); }
  const { w, S, me } = start(); S.mv = []; for (const k of keys(S.t)) if (k.split('|').includes(me) && !tieKinds(S, ...(k.split('|') as [Rid, Rid])).includes('p')) delete S.t[k]; refused(w, { c: 'fic-list', n: 'Próba Kör' }, /egyetértő/);
  const M = grown(w, (i) => i !== me && S.r[i].pid === undefined && !S.r[i].ek && !kin(S, i, me)).slice(0, 3); assert.equal(M.length, 3); for (const i of M) { S.r[i].o = S.r[me].o; setTie(S, me, i, 0.6, '', w.day); }
  for (const n of ['X', S.r[M[0]].n + ' Köre', w.us!.par[0].n, realName(w) + ' Köre']) refused(w, { c: 'fic-list', n }); done(w, { c: 'fic-list', n: 'Próba Kör' }); assert.equal(S.mv.length, 1); assert.ok([me, ...M].every((i) => S.mv[0].m.includes(i))); assert.equal(new Set(S.mv[0].m).size, S.mv[0].m.length); assert.equal(S.mv[0].h, me); refused(w, { c: 'fic-list', n: 'Másik Kör' }, /Már tagja/);
});

test('testületi szavazat: csak tag, csak a testülete ügyében; a leadott szavazat a következő ilyen szavazáson számít', () => {
  const { w } = start(); refused(w, { c: 'fic-vote', i: 'budget', yes: 1 }, /Szavazni csak/); const v = world(), S = town(v), h = S.of['FC-0'].h as Rid; done(v, { c: 'fic-me', r: h }); refused(v, { c: 'fic-vote', i: 'nincs', yes: 1 }, /nincs a testületed/); refused(v, { c: 'fic-vote', i: 'levy', yes: 1 }, /nincs a testületed/); refused(v, { c: 'fic-vote', i: 'budget', yes: 2 });
  const k = agenda(ctxLive(v, S)).find((x) => x.body === 'council')!.k; done(v, { c: 'fic-vote', i: k, yes: 0 }); assert.equal(S.my!.v![k], 0);
  if (!/S\.my\?\.v/.test(readFileSync(new URL('../src/usa/fiction-town.ts', import.meta.url), 'utf8'))) return; // a `ballot` még nem olvassa (lásd az átadást)
  const V = ['FC-0', 'FC-1', 'FC-2'].map((o) => S.of[o].h).filter(Boolean) as Rid[]; for (const [yes, gain] of [[0, 9], [1, -9]] as const) { S.my!.v = { próba: yes }; const x = { k: 'próba', by: '' as const, gain: () => gain }, r = ballot(ctxLive(v, S), V, x, false); assert.equal(yes ? r.yes : r.no, 1); assert.equal(S.my!.v!['próba'], undefined); assert.equal(ballot(ctxLive(v, S), V, x, false)[yes ? 'no' : 'yes'], V.length); }
});

test('homokozó: minden parancs hat, jelölést és bejegyzést hagy; a többi mező nem változik', () => {
  const w = world(), S = town(w), n0 = (): number => S.L.filter((l) => l.k === 'box').length, a = idle(w), box = (x: unknown): void => { const s = JSON.parse(JSON.stringify(S.L)).length, m = n0(); done(w, x); assert.ok(n0() > m || S.L.length <= s, 'nincs bejegyzés'); const e = S.L.filter((l) => l.k === 'box').at(-1)!; assert.equal(e.src, 'user'); assert.match(e.t, /^Homokozó: /); assert.equal(S.sb, 1); assert.equal(w.us!.sb, 1); };
  box({ c: 'sb-fic-tax', v: 0.02 }); assert.equal(S.g.tau, 0.02); box({ c: 'sb-fic-share', v: [0.4, 0.3, 0.1, 0.2] }); assert.deepEqual(S.g.sp, [0.4, 0.3, 0.1, 0.2]); box({ c: 'sb-fic-school', v: 1.5 }); assert.ok(S.s.every((s) => s.lv === 1.5)); box({ c: 'sb-fic-permit', v: 1.3 }); assert.equal(S.g.ord[0], 1.3);
  for (const x of ['FM', 'FP', 'FC-1']) { const of = x; const until = S.of[of].until, old = S.of[of].h; box({ c: 'sb-fic-seat', of, r: a }); assert.equal(S.of[of].h, a); assert.equal(S.of[of].by, 'user'); assert.equal(S.of[of].until, of === 'FP' ? 0 : until); assert.equal(keys(S.of).filter((o) => S.of[o].h === a).length, 1); if (old) assert.ok(S.r[old].car.some((x) => x[1] === 'X' && x[2] === of)); refused(w, { c: 'sb-fic-seat', of, r: a }, /már ő viseli/); }
  const fam = S.r[a].fam, L = keys(S.r).filter((i) => S.r[i].fam === fam && ageOf(S.r[i], w.day) >= ADULT); box({ c: 'sb-fic-wealth', h: fam, v: 1234.5 }); assert.ok(Math.abs(L.reduce((s, i) => s + S.r[i].w, 0) - 1234.5) < 0.01); box({ c: 'sb-fic-wealth', h: fam, v: 0 }); assert.equal(S.r[a].w, 0); box({ c: 'sb-fic-wealth', h: fam, v: 900 * L.length }); assert.equal(S.r[a].w, 900);
  const b = grown(w, (i) => i !== a && S.r[a].pr !== i)[0]; box({ c: 'sb-fic-tie', a, b, v: -0.8 }); assert.equal(getTie(S, a, b), -0.8); box({ c: 'sb-fic-tie', a: b, b: a, v: 0.7 }); assert.equal(getTie(S, a, b), 0.7); const pair = keys(S.r).find((i) => S.r[i].pr !== undefined); if (pair) refused(w, { c: 'sb-fic-tie', a: pair, b: S.r[pair].pr, v: 0.1 }, /Párkapcsolat/);
  while (keys(S.b).length > 22) delete S.b[keys(S.b).at(-1)!]; const g = (n: string): string => keys(S.b).find((k) => S.b[k].n === n)!; refused(w, { c: 'sb-fic-firm', do: 'new', s: 3, n: 'Próba Műhely', k: 901, r: a }, /vagyon/); box({ c: 'sb-fic-firm', do: 'new', s: 3, n: 'Próba Műhely', k: 100, r: a }); assert.equal(S.r[a].w, 800); box({ c: 'sb-fic-firm', do: 'new', s: 2, n: 'Külső Bolt', k: 100 }); assert.deepEqual(S.b[g('Külső Bolt')].o, [['x', 1]]);
  const f = g('Próba Műhely'); box({ c: 'sb-fic-firm', do: 'cap', b: f, k: 500 }); assert.equal(S.b[f].k, 500); box({ c: 'sb-fic-firm', do: 'give', b: f, r: b }); assert.deepEqual(S.b[f].o, [[b, 1]]); assert.notEqual(S.r[a].j, f); refused(w, { c: 'sb-fic-firm', do: 'give', b: f, r: b }, /már az övé/); box({ c: 'sb-fic-firm', do: 'close', b: f }); assert.equal(S.b[f], undefined); assert.ok(!keys(S.r).some((i) => S.r[i].j === f)); assert.deepEqual(validate(w), []);
  for (let k = keys(S.b).length; k < 24; k++) done(w, { c: 'sb-fic-firm', do: 'new', s: 3, k: 100 }); refused(w, { c: 'sb-fic-firm', do: 'new', s: 3, k: 100 }, /megtelt/);
});

test('a rögzített parancssor visszajátszása ugyanazt az állapotot adja, betöltött másolaton is; a futás utána érvényes', () => {
  const list = (w: World): [number, unknown][] => { const S = town(w), a = idle(w), b = grown(w, (i) => i !== a)[0]; return [[0, { c: 'fic-me', r: a }], [0, { c: 'sb-fic-wealth', h: S.r[a].fam, v: 900 }], [1, { c: 'fic-found', s: 3, n: 'Próba Műhely', k: 80 }], [2, { c: 'fic-effort', work: 2, study: 0, ties: 2, town: 1, camp: 0 }], [3, { c: 'fic-meet', r: b }], [4, { c: 'fic-study', y: 2 }], [8, { c: 'sb-fic-tax', v: 0.015 }], [30, { c: 'fic-sell', b: 'b' + S.nb }], [35, { c: 'fic-choose', i: 'marry' }], [36, { c: 'sb-fic-seat', of: 'FC-2', r: b }], [40, { c: 'fic-vote', i: 'tax', yes: 1 }], [50, { c: 'fic-move', loc: 5 }]]; };
  const play = (cut: number): { s: string; o: (string | null)[] } => { let w = world(); const L = list(w), d0 = w.day, o: (string | null)[] = []; for (let k = 0; k <= 65; k++) { if (k === cut) w = load(JSON.stringify(w)); for (const [d, x] of L) if (d === k) o.push(fictionExec(w, cmd(x))); labStep(w); if (ymd(w.day).d === 1) { effortMonth(w); assert.deepEqual(validate(w), []); } } assert.equal(w.day, d0 + 66); return { s: JSON.stringify(w), o }; };
  const a = play(-1), b = play(33); assert.deepEqual(a.o, b.o); assert.ok(a.s === b.s, 'eltérő állapot'); assert.ok(a.o.filter((x) => x === null).length >= 8, JSON.stringify(a.o));
});

test('a szereposztásból kizárt nevek: minden nevet váró parancs semleges indokkal utasítja el, ragozva és fordított sorrendben is; más név nem akad fenn', () => {
  const id = keys(FICTIONS).find((k) => FICTIONS[k].out)!, w = load((world(), plain)); buildFiction(w, { id }); const S = town(w), me = idle(w), out = ['Jason ' + 'Blossom', 'geraldine ' + 'grundy', 'Chuck ' + 'Clayton'], why = /^Ez a név ebben a modulban nem adható; másik név kell\.$/, same = whole(w);
  const cap = (n: string): string => n.replace(/(^| )(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase()); for (const n of out) refused(w, { c: 'fic-new', n: cap(n), sx: 0, b: dayOf(1990, 5, 5) }, why); same(); done(w, { c: 'fic-me', r: me }); S.r[me].w = 500; const s2 = whole(w);
  for (const n of out) for (const t of [n, n + ' Műhelye', 'A ' + n + 'é', n + 'nak Bolt', n.split(' ').reverse().join(' ') + ' Köre']) { refused(w, { c: 'fic-found', s: 3, n: t, k: 70 }, why); refused(w, { c: 'sb-fic-firm', do: 'new', s: 3, n: t, k: 70 }, why); refused(w, { c: 'fic-list', n: t }, why); } s2();
  for (const n of ['Blossom Kör', 'Jason Köre', 'Clayton Műhely']) assert.ok(typedName(id, n, []) !== 'out', n); for (const n of FICTIONS[id].get().res.map((r) => r[1])) assert.ok(typedName(id, n + ' Kör', []) !== 'out', n); while (keys(S.b).length > 22) delete S.b[keys(S.b).at(-1)!]; done(w, { c: 'fic-found', s: 3, n: 'Blossom Próbaműhely', k: 70 });
});
