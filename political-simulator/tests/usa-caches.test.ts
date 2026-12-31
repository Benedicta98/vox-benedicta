/**
 * A gyorsítótárak szerződése (src/usa): a WeakMap-ben és modulszintű pufferekben tartott származtatott értékek sohasem változtathatják meg a pályát.
 * Ugyanaz a mag négyféle futtatással – egyhuzamban, JSON-körrel és usLoad hívással, másik világgal összefésülve, structuredClone másolattal usLoad nélkül – szövegre azonos állapotot ad;
 * a nyilvános függvényekkel menet közben megváltoztatott világ pedig ugyanúgy folytatódik, mint a változtatás után azonnal betöltött JSON-másolata.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { stOf } from '../src/usa/office.ts';
import { encQ } from '../src/usa/cols.ts';
import { fitShift } from '../src/usa/voters.ts';
import { setRule } from '../src/usa/rules.ts';
import { holder, officesOf, vacate } from '../src/usa/seats.ts';
import { isFict } from '../src/usa/people.ts';

setStrict(true);
const make = (seed: string): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const text = (w: World): string => JSON.stringify(w.us);
const loaded = (w: World): World => { const c = JSON.parse(JSON.stringify(w)) as World; usLoad(c); return c; };
/** Rövid eltérésjelentés a több mint egymegabájtos szövegek kiírása helyett. */
function same(a: string, b: string, what: string): void {
  if (a === b) return; let i = 0; while (i < a.length && a[i] === b[i]) i++;
  assert.fail(`${what}: eltérés a(z) ${i}. karakternél: …${a.slice(Math.max(0, i - 60), i + 60)}… ≠ …${b.slice(Math.max(0, i - 60), i + 60)}…`);
}
const START = make('usa-caches'), END = START.day + 2192, FIRST = JSON.stringify(START);
/** A kezdőállapot friss példánya: betöltetlen, tehát minden gyorsítótára üres. */
const fresh = (): World => JSON.parse(FIRST) as World;
/** A töréspontok kényelmetlen napok: hónap és év első napja, választás napja és előtte-utána, ciklusváltás, valamint egy semleges nap. */
const BREAKS = new Set([dayOf(2027, 11, 2), dayOf(2028, 1, 1), dayOf(2028, 3, 7), dayOf(2028, 11, 6), dayOf(2028, 11, 7), dayOf(2028, 11, 8), dayOf(2029, 1, 3), dayOf(2029, 1, 20), dayOf(2030, 2, 1), dayOf(2030, 6, 17), dayOf(2030, 11, 5), dayOf(2031, 1, 3), dayOf(2032, 1, 1)]);
let WANT = '';
/** Az egyhuzamban futó világ végállapota (egyszer készül el, bármelyik próba fut elsőként). */
function want(): string { if (!WANT) { while (START.day < END) labStep(START); WANT = text(START); } return WANT; }

test('az egyhuzamban futó világ hat év után érvényes állapotban van', () => {
  assert.ok(want().length > 500000); assert.deepEqual(validate(START), []);
});
test('JSON-kör és usLoad kényelmetlen napokon nem változtat a pályán', () => {
  let w = fresh(), n = 0; usLoad(w); while (w.day < END) { labStep(w); if (BREAKS.has(w.day)) { w = loaded(w); n++; } } assert.ok(n >= 12, String(n)); same(text(w), want(), 'JSON-kör');
});
test('naponta összefésült másik világ nem változtat a pályán', () => {
  const w = fresh(), v = make('usa-caches~'); usLoad(w); while (w.day < END) { labStep(w); labStep(v); } same(text(w), want(), 'két világ'); assert.notEqual(text(v), want());
});
test('structuredClone másolat usLoad nélkül nem változtat a pályán', () => {
  let w = fresh(), n = 0; usLoad(w); while (w.day < END) { labStep(w); if (BREAKS.has(w.day)) { w = structuredClone(w); n++; } } assert.ok(n >= 12, String(n)); same(text(w), want(), 'másolat');
});
test('nyilvános függvényekkel menet közben megváltoztatott világ és a változtatás után betöltött másolata azonosan folytatódik', () => {
  const w = fresh(); usLoad(w); const us = w.us!; while (w.day < dayOf(2031, 12, 30)) labStep(w); const before = text(w);
  setRule(w, stOf('NH'), 'gov.term', 4, ['1 teszt']); setRule(w, -1, 'senate.term', 4, ['1 teszt']); setRule(w, stOf('PA'), 'gov.cycle', 'p', ['1 teszt']);
  let n = 0; for (const kind of ['H', 'M', 'G'] as const) { const of = officesOf(us, kind).find((o) => { const h = holder(us, o); return !!h?.h && isFict(h.h); }); if (of) { vacate(w, of, 'dead'); n++; } } assert.ok(n >= 2, String(n));
  // a 2030-as népszámlálás után elfogadott, még nem hatályos beosztás ekkor már az állapot része (census.ts): a betöltött másolatnak ezzel együtt kell azonosan folytatódnia
  assert.ok(us.geo.nx && us.geo.nx.from === dayOf(2032, 1, 1) && us.el.cal.some((d) => d[1] === 'plan'), 'elfogadott, még nem hatályos beosztás'); us.vv++; assert.notEqual(text(w), before);
  const c = loaded(w); same(text(c), text(w), 'betöltés'); for (const day of [dayOf(2032, 1, 2), dayOf(2032, 3, 2), dayOf(2032, 11, 3), dayOf(2033, 1, 4), dayOf(2033, 3, 2)]) { while (w.day < day) { labStep(w); labStep(c); } same(text(c), text(w), `${day}. nap`); }
});
test('a törvényhozási körzetek eltolásának (`ln`) átírása és a `us.vv` növelése után a körzet eszménypontja is újraszámolódik', () => {
  const w = fresh(); usLoad(w); const us = w.us!, st = stOf('PA'), ch = us.st[st].leg.find((c) => c.k === 'U')!, pos = [0.7, 0.3, 0.5, 0.6], ask = (x: World): number => fitShift(x, 'su:PA-0', 'USA-0', pos);
  const before = ask(w); ch.ln = encQ('ch.ln', new Array<number>(ch.n).fill(0.4)); us.vv++; const after = ask(w); assert.notEqual(after, before); assert.equal(after, ask(loaded(w)));
});
