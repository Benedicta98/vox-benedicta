/** Az amerikai mély modell mérete, korlátai és tizenkét éves önálló futása: bájtok tárolónként, minden CAPS-korlát, havi ellenőrzés, a valós személyekre vonatkozó napló- és pályaszabály, azonosság és mentés. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { iso, ymd } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { bytes } from '../src/usa/check.ts';
import { labRun, labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isReal } from '../src/usa/log.ts';
import { CAPS, type UsState } from '../src/usa/types.ts';

setStrict(true);
const fresh = (seed: string): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
/** A méretkorlátok UTF-8 bájtban értendők (az ékezetes betű két bájt). */
const size = (x: unknown): number => Buffer.byteLength(JSON.stringify(x) ?? '');
/** Bájtok tárolónként (a gyökér mezői), csökkenő sorrendben. */
function table(us: UsState): [string, number][] { return Object.entries(us).map(([k, v]): [string, number] => [k, size(v)]).sort((a, b) => b[1] - a[1]); }
/** Minden darabszámkorlát a CAPS táblából: [név, érték, korlát]. */
function counts(w: World): [string, number, number][] {
  const us = w.us!, run = new Set<string>(us.nx.map((e) => e.h)); for (const r of us.el.races) if (r.stg !== 'done') for (const c of r.c) if (c.out === undefined) run.add(c.p);
  for (const n of us.el.nom) if (n.stg !== 'done') { for (const c of n.c) if (c.out === undefined) run.add(c.p); } for (const t of us.el.ec && us.el.ec.stg !== 'done' ? us.el.ec.tk : []) { run.add(t.p); run.add(t.vp); }
  const P = Object.values(us.ppl.a), max = (a: number[]): number => a.reduce((m, v) => Math.max(m, v), 0), lv = (k: string): number => us.log.e.filter((e) => e.lv === k).length, live = us.par.filter((p) => p.end === undefined);
  return [
    ['held', P.filter((p) => p.of !== undefined && p.dead === undefined).length, CAPS.held], ['cand', P.filter((p) => p.of === undefined && p.dead === undefined && p.out === undefined && run.has(p.id)).length, CAPS.cand], ['bench', P.filter((p) => p.of === undefined && p.dead === undefined && p.out === undefined && !run.has(p.id)).length, CAPS.bench],
    ['retired', P.filter((p) => p.of === undefined && (p.dead !== undefined || p.out !== undefined)).length, CAPS.retired], ['stubs', Object.keys(us.ppl.r).length, CAPS.stubs],
    ['car', max([...P.map((p) => p.car.length), ...Object.values(us.ppl.r).map((r) => r.car.length)]), CAPS.car],
    ['parties', live.length, CAPS.parties], ['engParties', live.filter((p) => p.eng === 1).length, CAPS.engParties], ['currents', max(live.map((p) => p.cur.filter((c) => c.end === undefined).length)), CAPS.currents],
    ['done', us.fed.done.length, CAPS.done], ['msr', us.fed.msr.length, CAPS.msr], ['dec', us.fed.sc.dec.length, CAPS.dec], ['docket', us.fed.sc.doc.length, CAPS.docket],
    ['races', us.el.races.length, CAPS.races], ['res', us.el.res.length, CAPS.res], ['hist', us.el.hist.length, CAPS.hist], ['cal', us.el.cal.length, CAPS.cal], ['bh', us.el.bh.length, CAPS.bh],
    ['evoH', us.evo.h.length, CAPS.evoH], ['am', us.evo.am.length, CAPS.am], ['mv', us.evo.mv.length, CAPS.mv],
    ['logF', lv('F'), CAPS.logF], ['logS', lv('S'), CAPS.logS], ['logL', lv('L'), CAPS.logL], ['why', max(us.log.e.map((e) => e.why.length)), CAPS.why], ['fx', max(us.log.e.map((e) => e.fx?.length ?? 0)), CAPS.fx],
    ['refs', us.loc.refs.length, CAPS.refs], ['envH', us.env.h.length, CAPS.envH], ['careerLog', w.player?.us?.log.length ?? 0, CAPS.careerLog], ['bm', max(us.st.map((s) => s.bm.length)), CAPS.bm],
  ];
}
const inCaps = (w: World, at: string): void => { for (const [k, n, cap] of counts(w)) assert.ok(n <= cap, `${at}: ${k} = ${n} (korlát: ${cap})`); };

test('méret és korlátok: induláskor és tizenkét év alatt; havonta érvényes állapot; a tartalmi őr semmit nem tart vissza', (t) => {
  // minden korlátnak van mérése (a bájtkorlátok lent külön)
  const w = fresh('usa-size'), us = w.us!, keys = counts(w).map((c) => c[0]); for (const k of Object.keys(CAPS)) assert.ok(k.startsWith('bytes') || keys.includes(k), 'nem mért korlát: ' + k);
  const n0 = size(us), a = table(us); assert.ok(n0 <= CAPS.bytesStart, String(n0)); assert.deepEqual(validate(w), []); inCaps(w, 'induláskor');
  const end = w.day + Math.round(12 * 365.25); let months = 0, top = n0; const seen = new Set<string>();
  while (w.day < end) {
    labStep(w); const d = ymd(w.day); if (d.d !== 1) continue; months++; assert.deepEqual(validate(w), [], iso(w.day)); inCaps(w, iso(w.day)); const n = size(us); top = Math.max(top, n);
    if (d.m === 1) assert.ok(n <= CAPS.bytesJan1, `${iso(w.day)}: ${n}`);
    // valós személy a naplóban csak rögzített sablonnal, a pályacsonkon csak a megengedett állomásokkal
    for (const e of us.log.e) for (const p of e.a ?? []) if (p && isReal(p)) { seen.add(e.k); assert.match(e.t, /^\{p0\} [^{}]*\{o0\}[^{}]*\.$/); }
  }
  for (const id of Object.keys(us.ppl.r)) for (const s of us.ppl.r[id].car) assert.match(s[1], /^[ERDPTXS]$/);
  for (const k of seen) assert.ok(/^(person|doc|succ|inaug|cab|court\.seat|cong\.org|elect\..+|st\.(gov|leg|off)|lo\..+)$/.test(k), 'valós személyt megnevező bejegyzés fajtája: ' + k);
  assert.equal(months, 144); assert.equal(us.log.bad, 0); const n12 = size(us), b = new Map(table(us)); assert.ok(n12 <= CAPS.bytesJan1, String(n12)); assert.ok(top <= CAPS.bytesAny);
  t.diagnostic(`bájt: induláskor ${n0}, 12 év után ${n12}, a havi legnagyobb ${top}`); for (const [k, n] of a) t.diagnostic(`${k.padEnd(6)} ${String(n).padStart(8)} ${String(b.get(k) ?? 0).padStart(8)}`);
  t.diagnostic('korlátok 12 év után: ' + counts(w).map(([k, n, c]) => `${k} ${n}/${c}`).join(', ')); t.diagnostic('valós személyt megnevező bejegyzések fajtái: ' + [...seen].sort().join());
});

test('a méretellenőrző bájtot számol, nem karaktert', () => {
  for (const s of ['', 'abc', 'árvíztűrő tükörfúrógép', '−2,6 pont – „idézet”', 'őű€😀𐍈', '\u07ff\u0800\uffff']) assert.equal(bytes(s), Buffer.byteLength(s), s);
  // a karakterszám a korláton belül, a bájtszám fölötte: az ellenőrző jelzi
  const w = fresh('usa-size'), us = w.us!, e = us.log.e[0] ?? { d: w.day, k: 'doc', lv: 'F', t: '', why: ['1'], src: 'sim', wt: 0 }; us.log.e = [{ ...e, t: 'á'.repeat(CAPS.bytesAny - JSON.stringify(us).length - 1000) }]; assert.ok(JSON.stringify(us).length < CAPS.bytesAny && size(us) > CAPS.bytesAny); assert.ok(validate(w).some((m) => /core:json: az állapot mérete/.test(m)));
});

test('negyven év: a teljes állapot és minden tároló a korlátján belül', (t) => {
  const w = fresh('usa-size-40'), us = w.us!, end = w.day + Math.round(40 * 365.25); let any = 0, jan = 0;
  while (w.day < end) { labStep(w); const d = ymd(w.day); if (d.d !== 1 && !(d.m === 11 && d.d < 12)) continue; const n = size(us); any = Math.max(any, n); if (d.d !== 1) continue; if (d.m === 1) jan = Math.max(jan, n); inCaps(w, iso(w.day)); if (d.m === 2) assert.deepEqual(validate(w), [], iso(w.day)); }
  assert.ok(jan <= CAPS.bytesJan1 && any <= CAPS.bytesAny, `${jan} ${any}`); assert.equal(us.log.bad, 0); t.diagnostic(`bájt: január 1-jén legfeljebb ${jan}, a mért napokon ${any}`);
});

test('azonos világok bájtra azonosak három évig; mentés, visszatöltés és pótlás után a futás ugyanúgy folytatódik', () => {
  const a = fresh('usa-size-2'), b = fresh('usa-size-2'); assert.equal(JSON.stringify(a.us), JSON.stringify(b.us));
  labRun(a, 1.4); labRun(b, 1.4); assert.equal(JSON.stringify(a.us), JSON.stringify(b.us));
  const c = JSON.parse(JSON.stringify(b)) as World; usLoad(c); assert.equal(JSON.stringify(c.us), JSON.stringify(b.us), 'a pótlás ép állapoton nem változtat');
  labRun(a, 1.6); labRun(b, 1.6); labRun(c, 1.6); const s = JSON.stringify(a); assert.equal(JSON.stringify(b), s); assert.equal(JSON.stringify(c), s); assert.equal(a.us!.log.bad, 0); assert.deepEqual(validate(a), []);
});
