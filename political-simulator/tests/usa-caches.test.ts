/**
 * A gyorsítótárak szerződése (src/usa): a WeakMap-ben és modulszintű pufferekben tartott származtatott értékek sohasem változtathatják meg a pályát.
 * Ugyanaz a mag négyféle futtatással – egyhuzamban, JSON-körrel és usLoad hívással, másik világgal összefésülve, structuredClone másolattal usLoad nélkül – szövegre azonos állapotot ad;
 * a nyilvános függvényekkel vagy az intézményi modulok saját útjain (szabály elfogadása, bíró és kormánytag cseréje, új beosztás, új tagállam) menet közben megváltoztatott világ pedig ugyanúgy folytatódik, mint a változtatás után azonnal betöltött JSON-másolata.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { USPS, stOf } from '../src/usa/office.ts';
import { decQ, encQ } from '../src/usa/cols.ts';
import { schedule } from '../src/usa/calendar.ts';
import { ballot } from '../src/usa/states.ts';
import { admit } from '../src/usa/evolution.ts';
import { emerge, heldBy } from '../src/usa/race.ts';
import { fitShift } from '../src/usa/voters.ts';
import { setRule, stRule } from '../src/usa/rules.ts';
import { holder, officesOf, tallyFed, vacate } from '../src/usa/seats.ts';
import { die, isFict, person, setParty } from '../src/usa/people.ts';
import { currents, party } from '../src/usa/parties.ts';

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
let WANT = '', SPRING = '';
/** Az egyhuzamban futó világ végállapota (egyszer készül el, bármelyik próba fut elsőként). */
function want(): string { if (!WANT) { while (START.day < END) { labStep(START); if (START.day === dayOf(2032, 3, 29)) SPRING = JSON.stringify(START); } WANT = text(START); } return WANT; }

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
test('a választás napjának lépése után kért jelölt a folytatódó és a visszatöltött világban ugyanaz a személy (a nap jelöltforrása a lépésen kívül nem él tovább)', () => {
  const w = fresh(); usLoad(w); while (w.day < dayOf(2028, 11, 7)) labStep(w); const us = w.us!, c = loaded(w); same(text(c), text(w), 'betöltés'); let n = 0;
  for (let st = 0; st < 50; st += 2) for (const k of ['AG', 'S', 'LG'] as const) {
    const u = us.st[st], sen = us.fed.sen.find((s) => s.st === st), of = k === 'S' ? `S:${u.id}-${sen?.cl}` : `${k}:${u.id}`; if (u.k !== 'state' || (k !== 'S' && !u.off[k])) continue;
    for (const pa of us.env.top) { assert.deepEqual(emerge(w, of, pa, 1, w.day), emerge(c, of, pa, 1, c.day), `${of} ${pa}`); n++; }
  }
  assert.ok(n > 80, String(n)); same(text(c), text(w), 'a kérések után');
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

/** A `w` (bejáratott gyorsítótárakkal) és a most betöltött másolata a megadott napig szövegre azonosan folytatódik. */
function together(w: World, days: number, what: string): void {
  const c = loaded(w); same(text(c), text(w), what + ': betöltés'); for (let i = 1; i <= days; i++) { labStep(w); labStep(c); if (i === 1 || i % 7 === 0 || i === days) same(text(c), text(w), `${what}: ${i}. nap`); }
}
const until = (w: World, done: () => boolean, max: number, what: string): void => { for (let i = 0; !done(); i++) { assert.ok(i < max, what + ' nem következett be'); labStep(w); } };
test('az intézményi modulok útjain történt változás után a betöltött másolat azonosan folytatódik', () => {
  const w = fresh(); usLoad(w); const us = w.us!; while (w.day < dayOf(2031, 2, 10)) labStep(w);
  // tagállami választási szabály népszavazáson: a states.ts saját útja a hatálybalépésig (a szükséges arányt a próba nullára veszi, hogy a kérdés biztosan átmenjen)
  let st = -1, key: number | string = ''; for (const id of ['OH', 'FL', 'MO', 'NE', 'MI', 'AR', 'OR']) { const s = stOf(id), to = String(stRule(w, s, 'gen.runoff')) === '0' ? 50 : '0', b = ballot(w, { st: s, k: 'ref', t: 'próba', day: w.day + 3, con: 1, rule: ['gen.runoff', to], by: 'leg', need: 0, why: ['1 próba'] }); if (b) { b.need = 0; st = s; key = String(to); break; } }
  assert.ok(st >= 0, 'egyik tagállam sem írhat ki kérdést'); for (let i = 0; i < 3; i++) labStep(w);
  assert.ok(String(stRule(w, st, 'gen.runoff')) === key || us.x!.states!.pr.some((p) => p.st === st && p.k === 'gen.runoff'), 'a szabály elfogadása'); together(w, 25, 'tagállami választási szabály');
  // a Legfelsőbb Bíróság egy tagja meghal: üresedés, jelölés, megerősítés, eskü
  const j = us.fed.sc.j.findIndex((x) => x.h && isFict(x.h)), at = Math.max(0, j), old = us.fed.sc.j[at].h; vacate(w, `J:${at}`, 'dead'); together(w, 15, 'bírói üresedés');
  until(w, () => us.fed.sc.j[at].h !== '' && us.fed.sc.j[at].h !== old, 1800, 'az új bíró hivatalba lépése'); // ellenzéki Szenátus mellett a hely a következő elnökre is maradhat
  together(w, 20, 'új bíró');
  // kormánytag távozása
  const C = us.fed.cab.findIndex((x) => x.stt === 'conf' && isFict(x.h)); assert.ok(C >= 0, 'megerősített kitalált kormánytag'); const post = officesOf(us, 'C').find((of) => holder(us, of)?.h === us.fed.cab[C].h)!; vacate(w, post, 'resign'); together(w, 20, 'kormánytag távozása');
  // új kongresszusi beosztás: elfogadás, majd hatálybalépés
  until(w, () => us.geo.nx !== undefined, 700, 'új beosztás elfogadása'); together(w, 20, 'elfogadott beosztás');
  // új tagállam: a helyi szavazás után (a próba a szavazást sikeresnek veszi) a felvétel napja
  const pr = stOf('PR'), find = () => us.evo.adm.find((x) => x.st === pr && (x.stg === 'vote' || x.stg === 'act')); if (!find()) assert.equal(admit(w, pr, ['1 próba']), true); const a = find()!; a.stg = 'act'; a.yes = 0.6; a.due = w.day + 2000; us.el.cal = us.el.cal.filter((d) => !(d[1] === 'rat' && d[2].startsWith('adm:PR')));
  schedule(w, w.day + 2, 'rat', 'adm:PR:in'); labStep(w); labStep(w); assert.equal(us.st[pr].k, 'state'); together(w, 40, 'új tagállam');
  // két versenyben álló jelölt halála: a jelöltek heti átnézését a személyek sorsának számlálója (people.ts: fateStamp) indítja
  while (w.day < dayOf(2032, 6, 2)) labStep(w); const cand = (): string | undefined => us.el.races.filter((r) => r.stg === 'field' || r.stg === 'gen').flatMap((r) => r.c).find((c) => c.out === undefined && isFict(c.p) && us.ppl.a[c.p] !== undefined && us.ppl.a[c.p].dead === undefined)?.p;
  for (let i = 0; i < 2; i++) { const p = cand(); assert.ok(p, 'nincs kitalált jelölt'); die(w, p); labStep(w); } together(w, 25, 'jelöltek halála');
  const cd = us.geo.cd; until(w, () => us.geo.nx === undefined && us.geo.cd !== cd, 1000, 'a beosztás hatálybalépése'); together(w, 35, 'hatályos új beosztás');
  assert.equal(String(stRule(w, st, 'gen.runoff')), key, 'a szabály a választás után hatályos');
});
test('az elfogadott új beosztás szerinti hivatalban lévők a megyék népességével (`cty.pg`) együtt újraszámolódnak', () => {
  const w = fresh(); usLoad(w); const us = w.us!; until(w, () => us.geo.nx?.cd.base === 0 && Object.keys(us.geo.nx.cd.by ?? {}).length > 30, 2200, 'szimulált beosztás elfogadása'); const P = us.geo.nx!, S = USPS.map((_, i) => i).filter((i) => i < 51 && P.cd.n[i] > 1), ask = (x: World): string => S.map((s) => Array.from({ length: P.cd.n[s] }, (_, d) => heldBy(x.us!, `H:${USPS[s]}-${d + 1}`, P.from).join('+')).join(' ')).join('|');
  const before = ask(w); us.cty.pg = encQ('cty.pg', decQ('cty.pg', us.cty.pg).map((v, i) => v + (i % 2 ? 0.4 : -0.4))); const after = ask(w); assert.ok(after !== before, 'az eltolt népesség más körzeteket ad'); same(after, ask(loaded(w)), 'betöltött másolat');
});
/** Az egyhuzamban futó világ másolata 2032 tavaszán, három hét alatt (egy hónapforduló és több heti lépés) bejáratott gyorsítótárakkal; a választási év versenyei ekkor már nyitva vannak. */
const later = (): World => { want(); const w = JSON.parse(SPRING) as World; usLoad(w); while (w.day < dayOf(2032, 4, 20)) labStep(w); return w; };
test('ülésező független szenátorok frakcióváltása (setParty) azonnal megjelenik a kamara összesítésében, és a többség a betöltött másolattal együtt változik', () => {
  const w = later(), us = w.us!, T = us.env.top, big = us.fed.ctl.s[0], other = T[0] === big ? T[1] : T[0], L = us.fed.sen.filter((s) => isFict(s.h) && s.p === big).slice(0, 8).map((s) => s.h); assert.ok(L.length >= 2, String(L.length));
  for (const p of L) setParty(w, p, '', ['1 próba'], big); labStep(w); const g = (): number => tallyFed(us, 'S').grp[other] ?? 0, before = g();
  for (const p of L) setParty(w, p, '', ['1 próba'], other); assert.equal(g(), before + L.length); assert.deepEqual(tallyFed(us, 'S'), tallyFed(loaded(w).us!, 'S')); together(w, 35, 'frakcióváltás');
});
test('a személyek közvetlen átírását az `us.sv` növelése minden gyorsítótárral közli (jelöltek átnézése, áramlatok összeírása)', () => {
  const w = later(), us = w.us!, T = us.env.top, run = us.el.races.filter((r) => r.stg === 'field').flatMap((r) => r.c.filter((c) => c.out === undefined && isFict(c.p)).map((c) => c.p));
  const sit = us.fed.hou.filter((s) => isFict(s.h) && T.includes(s.p) && run.includes(s.h)).slice(0, 5); assert.ok(sit.length >= 3, String(sit.length)); for (const s of sit) { s.p = T[0] === s.p ? T[1] : T[0]; const q = person(us, s.h)!; q.p = s.p; delete q.cu; }
  const L = run.filter((p) => { const q = person(us, p)!; return q.of === undefined && T.includes(q.p); }), dead = L.slice(0, 4), moved = L.slice(4, 8); assert.equal(moved.length, 4);
  for (const p of dead) { const q = person(us, p)!; q.dead = q.out = w.day; } for (const p of moved) { const q = person(us, p)!; q.p = T[0] === q.p ? T[1] : T[0]; delete q.cu; }
  let n = 0; for (const s of us.fed.hou) { const q = isFict(s.h) ? person(us, s.h) : undefined; if (q?.cu && q.p) { q.cu = currents(party(us, q.p)).at(-1)!.id; n++; } } assert.ok(n > 20, String(n)); us.sv++; together(w, 35, 'közvetlen átírás');
});
