/**
 * A részletes amerikai modell elérhetősége a felületen: a kezdőképernyő vázlata → indítási beállítás, a menü és a képernyők amerikai játszmában, háttérben és a modell nélkül, a megállások szövege, az amerikai hírek,
 * a parancssegéd elutasító ága, a mentés és a betöltés hibaútjai.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import type { App as AppT, ScreenId } from '../src/app/app.ts';
import type { World } from '../src/world/types.ts';
import type { Child, V } from '../src/ui/vdom.ts';
import { newGame } from '../src/game/newgame.ts';
import { tick, type Pause } from '../src/game/tick.ts';
import { usLoad } from '../src/usa/index.ts';
import { setStrict } from '../src/usa/guard.ts';
import * as US from '../src/usa/view.ts';
import { SCENARIOS } from '../src/institutions/modules/hungary.ts';
import { HIST_SCENARIOS } from '../src/institutions/modules/hu-history.ts';
import { dayOf } from '../src/core/calendar.ts';
import { type Draft, startDayOf, toNewGame, US_ALT, usOffer, usOn, usPick } from '../src/ui/start-opts.ts';
import { usPause } from '../src/ui/s-usa-pause.ts';
// a böngészős csomagoló képként és betűként kezelt fájljai itt üres modulok
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { App } = await import('../src/app/app.ts');
const { navGroups } = await import('../src/ui/shell.ts');
const { US_DORMANT, usScreen } = await import('../src/ui/s-usa-nav.ts');
const S = await import('../src/ui/screens.ts');
const { lead } = await import('../src/ui/globeview.ts');
setStrict(true);

const MODES = ['real', 'alt', 'sandbox', 'observer'] as const;
const draft = (x: Partial<Draft> = {}): Draft => ({ mode: 'real', country: 'HUN', scenario: 'hu-2026-12', seed: 'm', name: 'Próba Anna', sex: 1, age: 44, look: 301, focus: 'orator', issue: 'health', own: true, party: '', pname: '', pshort: '', color: '#2f9fb0', urban: 0, pledges: [], events: 1, drift: 1, eco: null, q: '', local: false, town: -1, bloc: 'FUGG', tq: '', us: {}, ...x });
const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const flat = (c: Child, out: (V | string)[] = []): (V | string)[] => { if (Array.isArray(c)) for (const x of c) flat(x, out); else if (c !== null && c !== undefined && c !== false) out.push(typeof c === 'object' ? c : String(c)); return out; };
const text = (c: Child): string => flat(c).map((x) => (typeof x === 'string' ? x : text(x.c))).join(' ').replace(/\s+/g, ' ');
const all = (c: Child, f: (v: V) => boolean, out: V[] = []): V[] => { for (const x of flat(c)) if (typeof x !== 'string') { if (f(x)) out.push(x); all(x.c, f, out); } return out; };
/** Valódi alkalmazásobjektum színpad és rajzolás nélkül. */
const app = (w: World | null): AppT => { const a = new App(); a.stage = { reset: () => {}, quality: 'off', place: 'globe', globe: null, go: async () => {} } as unknown as AppT['stage']; a.w = w; return a; };
const ids = (w: World): ScreenId[] => navGroups(app(w)).flatMap((g) => g.items.map((x) => x[0]));
const text1 = (w: World, s: 'world' | 'dipl' | 'net' | 'ideo' | 'settings' | 'more', ui: Record<string, unknown> = {}): string => { const a = app(w); a.ui = { ...ui }; a.screen = s; const p = S[s](a); return text([p.title, p.sub, p.tabs, p.body]); };
const play = newGame(toNewGame(draft({ mode: 'observer', country: 'USA' }))), day0 = copy(play), pauses: [Exclude<Pause, null>, number][] = [];
while (play.day < dayOf(2030, 12, 1)) { const p = tick(play); if (p) pauses.push([p, play.day]); }

test('a kapcsoló elérhetősége és alapállása minden módban és országban', () => {
  for (const mode of MODES) {
    const bg = draft({ mode }), us = draft({ mode, country: 'USA' }), other = draft({ mode, country: 'DEU' });
    for (const d of [bg, other]) { assert.equal(usOffer(d).ok, true, mode); assert.equal(usOn(d), false); assert.equal(toNewGame(d).us, undefined); assert.equal('us' in toNewGame(d), false); const on = { ...d, ...usPick(d, true) }; assert.equal(usOn(on), true); assert.equal(toNewGame(on).us, true); }
    if (mode !== 'alt') { assert.deepEqual(usOffer(us), { ok: true, why: '' }); assert.equal(toNewGame(us).us, true); assert.equal(toNewGame({ ...us, ...usPick(us, false) }).us, undefined); }
    else { assert.deepEqual(usOffer(us), { ok: false, why: US_ALT }); assert.equal(usOn({ ...us, us: { own: true, bg: true } }), false); assert.equal(toNewGame({ ...us, us: { own: true } }).us, undefined); }
  }
  // a választás megmarad, és a játszott USA alapállását a háttérre adott választás nem írja át
  let d = draft({ mode: 'observer' }); d = { ...d, ...usPick(d, true) }; d = { ...d, ...usPick(d, false) }; assert.equal(usOn({ ...d, country: 'USA' }), true); d = { ...d, country: 'USA' }; d = { ...d, ...usPick(d, false) }; assert.equal(usOn(d), false); assert.equal(usOn({ ...d, mode: 'real' }), false); assert.equal(usOn({ ...d, country: 'FRA' }), false);
});
test('nem támogatott kezdőnapon a kapcsoló nem érhető el, és az ok a két napot is megnevezi', () => {
  let n = 0; for (const s of [...SCENARIOS, ...HIST_SCENARIOS]) { const d = draft({ mode: 'alt', scenario: s.id, us: { bg: true } }), o = usOffer(d); if (s.start === '2027-01-01') { assert.ok(o.ok, s.id); assert.equal(toNewGame(d).us, true); continue; } n++; assert.equal(o.ok, false, s.id); assert.match(o.why, /2027\. január 1/); assert.ok(o.why.includes(s.start.slice(0, 4)), s.id); assert.equal(toNewGame(d).us, undefined); }
  assert.ok(n >= 4, String(n)); assert.equal(startDayOf({ country: 'USA', scenario: 'hu-2022-05' }), dayOf(2027, 1, 1)); assert.equal(startDayOf({ country: 'HUN', scenario: 'nincs-ilyen' }), startDayOf({ country: 'HUN', scenario: SCENARIOS[0].id }));
});
test('a vázlat többi mezője: amerikai játszmában nincs karakter és párt; magyar játszmában minden a helyén marad', () => {
  const us = toNewGame(draft({ mode: 'observer', country: 'USA' })); assert.equal(us.character, undefined); assert.equal(us.party, undefined); assert.equal(us.local, undefined); assert.equal(us.fic, undefined);
  const g = toNewGame(draft({ us: { bg: true }, pname: 'Próbapárt' })); assert.equal(g.us, true); assert.equal(g.character?.name, 'Próba Anna'); assert.deepEqual([g.party && 'name' in g.party && g.party.name, g.party && 'short' in g.party && g.party.short], ['Próbapárt', 'Próbapárt']);
  for (const mode of ['real', 'sandbox'] as const) { const own = toNewGame(draft({ mode, country: 'USA', local: true, town: 3 })); assert.equal(own.us, true, mode); assert.equal(own.mode, mode); assert.equal(own.character, undefined, mode); assert.equal(own.party, undefined, mode); assert.equal(own.local, undefined, mode); }
  const gen = toNewGame(draft({ country: 'USA', us: { own: false } })); assert.equal(gen.us, undefined); assert.ok(gen.character && gen.party, 'a részletes modell nélküli amerikai karrier változatlan');
  assert.deepEqual(toNewGame(draft({ own: false, party: 'TISZA' })).party, { id: 'TISZA' }); assert.deepEqual(toNewGame(draft({ local: true, town: 3 })).local, { town: 3, bloc: 'FUGG' }); assert.equal(toNewGame(draft({ local: true, town: 3, mode: 'observer' })).local, undefined);
  assert.deepEqual(toNewGame(draft({ mode: 'sandbox', drift: 2, events: 0.5 })).sandbox, { eco: undefined, events: 0.5, drift: 2 });
});
test('menü és képernyők: amerikai játszma, háttér, modell nélkül', () => {
  const bg = newGame(toNewGame(draft({ mode: 'observer', us: { bg: true } }))), plain = newGame(toNewGame(draft({ mode: 'observer' })));
  assert.ok(bg.us && !plain.us); assert.ok(!ids(plain).includes('usa')); assert.deepEqual(ids(bg).filter((x) => x !== 'usa'), ids(plain)); assert.ok(ids(bg).includes('usa'));
  assert.deepEqual(new Set(ids(play)), new Set(['chronicle', 'usa', 'world', 'dipl', 'net', 'ideo', 'settings'])); assert.equal(ids(play)[0], 'usa');
  for (const s of US_DORMANT) { assert.equal(usScreen(play, s), 'usa', s); assert.equal(usScreen(bg, s), s); assert.equal(usScreen(plain, s), s); const a = app(play); a.go(s); assert.equal(a.screen, 'usa', s); }
});
test('amerikai játszmában a megmaradó képernyők az országsorból dolgoznak: az alvó nemzeti réteg egyetlen szereplője és pártja sem látszik', () => {
  /* az alvó réteg szereplőinek nevei; amelyik név az országsorok (kitalált) szereplői között is előfordul, az a képernyőn jogosan látszik, ezért nem számít (ugyanabból a névkészletből több országban is adódhat ugyanaz a név) */
  const legit = new Set(Object.values(play.countries).flatMap((c) => Object.values(c.elite?.p ?? {}).map((x) => x.name))), U = play.countries.USA;
  const sleepers = [...new Set(Object.values(play.nation.actors).map((x) => x.name))].filter((n) => !legit.has(n)); assert.ok(sleepers.length > 10);
  const views: [Parameters<typeof text1>[1], Record<string, unknown>][] = [['world', {}], ['world', { 'tab.world': 'news' }], ['world', { 'tab.world': 'news', 'w.news': 'us' }], ['world', { 'tab.world': 'elect' }], ['world', { 'tab.world': 'mods' }], ['world', { sel: 'USA' }], ['world', { sel: 'DEU' }], ...['rel', 'tr', 'treaty', 'eu', 'log'].map((x): ['dipl', Record<string, unknown>] => ['dipl', { 'tab.dipl': x }]), ['net', {}], ['net', { 'tab.net': 'ppl' }], ['ideo', { 'tab.ideo': 'sys' }], ['ideo', { 'tab.ideo': 'world' }], ['settings', {}], ['more', {}]];
  (globalThis as Record<string, unknown>).innerWidth = 1440; (globalThis as Record<string, unknown>).innerHeight = 860;
  for (const [s, ui] of views) { const t = text1(play, s, ui), at = `${s} ${JSON.stringify(ui)}`; for (const n of sleepers) assert.ok(!t.includes(n), `${at}: ${n}`); assert.ok(!/undefined|NaN|\[object|Saját ország|iniszterelnökként/.test(t), at); }
  const card = text1(play, 'world', { sel: 'USA' }); assert.ok(card.includes(U.leader!)); assert.match(card, /Részletes modell megnyitása/); for (const p of U.parties.filter((x) => x.seats > 30)) assert.ok(card.includes(`${p.short} ${p.seats}`), p.short);
  assert.equal(lead(play, 'USA')!.short, U.parties.filter((p) => p.inGov).sort((x, y) => y.seats - x.seats)[0].short); assert.match(text1(play, 'net', { 'tab.net': 'ppl' }), /Országok/); assert.ok(!/Politikusok/.test(text1(play, 'net', { 'tab.net': 'ppl' })));
});
test('hírek: az amerikai tételek a részletes modellből jönnek, a lapon szűrhetők, az alvó réteg nem ad hírt', () => {
  const N = play.nation.news; assert.ok(N.filter((x) => x.country === 'USA').length > 30); for (const x of N) { assert.ok(x.country === 'USA' || ['world', 'diplomacy', 'economy'].includes(x.topic), `${x.topic}: ${x.title}`); assert.deepEqual(x.actors, [], x.title); }
  assert.equal(JSON.stringify(play.nation.actors), JSON.stringify(day0.nation.actors)); assert.equal(play.nation.elections.length, day0.nation.elections.length);
  const last = N.filter((x) => x.country === 'USA').at(-1)!; assert.ok(text1(play, 'world', { 'tab.world': 'news', 'w.news': 'us' }).includes(last.title)); assert.ok(!text1(play, 'world', { 'tab.world': 'news', 'w.news': 'w' }).includes(last.title)); assert.ok(!/Hírek szűrése/.test(text1(newGame({ seed: 'n', mode: 'observer', country: 'HUN' }), 'world', { 'tab.world': 'news' })));
});
test('megállás: csak a két szövetségi választási nap, a szöveg a szimulált amerikai eredmény', () => {
  assert.deepEqual(pauses, [['election', dayOf(2028, 11, 7)], ['election', dayOf(2030, 11, 5)]]);
  const C = US.cycles(play).sim, c28 = C.find((c) => c.y === 2028 && c.k === 'pres')!, p = usPause(play, 'election', dayOf(2028, 11, 7)), m = usPause(play, 'election', dayOf(2030, 11, 5));
  assert.equal(p.title, '2028. évi elnökválasztás és kongresszusi választás'); assert.match(p.body, /a szimuláció előzetes eredménye/); assert.ok(c28.win && p.body.includes(c28.win.n)); for (const s of c28.ev!.filter((x) => x.n)) assert.ok(p.body.includes(`${s.p.n} ${s.n}`)); assert.equal(p.y, 2028);
  assert.equal(m.title, '2030. évi félidős kongresszusi választás'); assert.ok(!/lnökválasztás|Elektorok/.test(m.body)); assert.match(m.body, /Képviselőház: .* Szenátus: /);
  assert.ok(p.brief!.body.includes(c28.win!.n) && p.brief!.body.length < 130, p.brief!.body); assert.match(m.brief!.body, /^Szimulált, előzetes eredmény\. Képviselőház: /);
  for (const q of [p, m, p.brief!, m.brief!, usPause(play, 'decision', play.day), usPause(play, 'election', 1)]) assert.ok(!/Parlament|Országgyűlés|önkormányzat|undefined|NaN/.test(q.title + q.body));
  /* a választási megállás semleges szövege (a választási éjszaka elé) nem árulja el az eredményt: nincs benne szám, pártnév, győztes; az összefoglaló a `body`-ban marad */
  for (const q of [p, m, p.brief!, m.brief!]) { assert.ok(q.tease && q.tease.length > 40, 'van semleges szöveg'); assert.ok(!/\d/.test(q.tease), q.tease); assert.ok(!q.tease.includes(c28.win!.n) && !/Párt|Elektor|Képviselőház|Szenátus|győz/.test(q.tease), q.tease); assert.notEqual(q.tease, q.body); }
  assert.equal(usPause(play, 'decision', play.day).tease, undefined); assert.equal(usPause(play, 'election', 1).tease, undefined);
});
test('parancssegéd: az elutasítás magyar oka visszatérési érték és értesítés is, a világ nem változik; siker esetén null', () => {
  const w = copy(day0), a = app(w), before = JSON.stringify(w), why = a.us({ c: 'sb-env', party: w.us!.env.top[0], shift: 0.2 }); assert.equal(why, 'Csak homokozó módban érhető el.'); assert.deepEqual(a.toasts.map((t) => [t.text, t.ok]), [[why, false]]); assert.equal(JSON.stringify(w), before);
  assert.equal(app(newGame({ seed: 'x', mode: 'sandbox', country: 'HUN' })).us({ c: 'sb-env', party: 'USA-0', shift: 0.1 }), 'Ebben a világban nincs részletes amerikai modell.'); assert.equal(typeof app(null).us({ c: 'sb-env', party: 'USA-0', shift: 0.1 }), 'string');
  const s = newGame({ seed: 'x', mode: 'sandbox', country: 'HUN', us: true }), b = app(s); let drawn = 0; b.onTick = () => { drawn++; }; assert.equal(b.us({ c: 'sb-env', party: s.us!.env.top[0], shift: 0.2 }), null); assert.equal(b.toasts.length, 0); assert.equal(drawn, 1); assert.equal(s.commands.at(-1)?.c.k, 'us');
});
test('betöltés: amerikai játszma idegen adatcsomaggal olvasható hibát ad, és az addigi játszma marad; háttérben a modell leválik; régi mentés betöltődik', () => {
  const meta = { name: 'p', created: 0, shows: [], notes: [] }, bad = copy(day0), cur = copy(day0), a = app(null); a.settings.autosave = 0; bad.us!.pk.dig = 'mas'; a.open(cur, meta); assert.equal(a.screen, 'usa');
  assert.throws(() => a.open(bad, meta), /adatcsomagjának egy másik változatával készült/); assert.equal(a.w, cur);
  const bg = newGame({ seed: 'b', mode: 'observer', country: 'HUN', us: true }); bg.us!.pk.dig = 'mas'; a.open(bg, meta); assert.equal(a.w, bg); assert.equal(bg.us, undefined); assert.match(a.toasts.at(-1)!.text, /általános országmodell/); assert.ok(!ids(bg).includes('usa'));
  const old = newGame({ seed: 'b', mode: 'observer', country: 'HUN' }); a.open(copy(old), meta); assert.equal(a.screen, 'country'); assert.equal(a.w!.us, undefined);
});
test('következő esemény: amerikai játszmában a következő szövetségi választásig fut, más országnál 400 napig', () => {
  const a = app(copy(day0)); a.nextEvent(); assert.deepEqual([a.speed, a.target], [5, { day: dayOf(2028, 11, 7), stop: true }]); const b = app(newGame({ seed: 'b', mode: 'observer', country: 'HUN' })); b.nextEvent(); assert.equal(b.target?.day, b.w!.day + 400);
});
test('mentés, betöltés és egy hónap: a folytatás azonos', () => {
  const a = copy(play), b = copy(play); usLoad(b); for (let i = 0; i < 31; i++) { tick(a); tick(b); } assert.equal(JSON.stringify(a), JSON.stringify(b));
});
