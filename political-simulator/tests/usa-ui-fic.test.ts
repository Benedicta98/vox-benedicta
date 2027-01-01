/**
 * A fiktív város felülete: a kezdőképernyő kapcsolója → indítási beállítás, a fül láthatósága, minden alfül mindkét szereposztással a kezdőnapon és öt év után, jelölés a modul lapjain kívül, a 18 év alattiak lapja,
 * a parancsok útja az App.us függvényen át (siker és elutasítás), a próbaparancs tisztasága.
 * A próbák a helyzetüket maguk keresik ki az állapotból vagy állítják elő; nevet, számot, folyamatban lévő választást nem feltételeznek a magról.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import type { App as AppT } from '../src/app/app.ts';
import type { World } from '../src/world/types.ts';
import type { Child, V } from '../src/ui/vdom.ts';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { dayOf } from '../src/core/calendar.ts';
import { setStrict } from '../src/usa/guard.ts';
import { validate } from '../src/usa/index.ts';
import { keys } from '../src/usa/util.ts';
import { ADULT, ageOf, setTie, type FicState, type Rid } from '../src/usa/fiction-types.ts';
import { ENTRY_COST, FICTIONS, ficOf } from '../src/usa/fiction-data.ts';
import { ELECTED } from '../src/usa/fiction-town.ts';
import type { FicCommand } from '../src/usa/fiction-cmd.ts';
import { person as enlist } from '../src/usa/fiction-bridge.ts';
import { ficAbout } from '../src/usa/fiction.ts';
import * as F from '../src/usa/fiction-view.ts';
import * as US from '../src/usa/view.ts';
import { HIST_SCENARIOS } from '../src/institutions/modules/hu-history.ts';
import { type Draft, FIC_IDS, FIC_NEEDS, ficHost, ficHosts, ficOffer, ficOn, ficPick, toNewGame, usPick } from '../src/ui/start-opts.ts';
import { birthOf, ficBusy, minCapital, nameWhy, nextWindow, tryFic } from '../src/ui/s-usa-fic-logic.ts';
// a böngészős csomagoló képként és betűként kezelt fájljai itt üres modulok
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { App } = await import('../src/app/app.ts');
const { usa } = await import('../src/ui/screens.ts');
const { ficSubs } = await import('../src/ui/s-usa-fic.ts');
const { startScreen } = await import('../src/ui/start.ts');
const { tabLabel, usTabs } = await import('../src/ui/s-usa-kit.ts');
setStrict(true);

const draft = (x: Partial<Draft> = {}): Draft => ({ mode: 'observer', country: 'USA', scenario: 'hu-2026-12', seed: 'fv', name: 'Próba Anna', sex: 1, age: 44, look: 301, focus: 'orator', issue: 'health', own: true, party: '', pname: '', pshort: '', color: '#2f9fb0', urban: 0, pledges: [], events: 1, drift: 1, eco: null, q: '', local: false, town: -1, bloc: 'FUGG', tq: '', us: {}, ...x });
const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const flat = (c: Child, out: (V | string)[] = []): (V | string)[] => { if (Array.isArray(c)) for (const x of c) flat(x, out); else if (c !== null && c !== undefined && c !== false) out.push(typeof c === 'object' ? c : String(c)); return out; };
const text = (c: Child): string => flat(c).map((x) => (typeof x === 'string' ? x : text(x.c))).join(' ').replace(/\s+/g, ' ');
const all = (c: Child, f: (v: V) => boolean, out: V[] = []): V[] => { for (const x of flat(c)) if (typeof x !== 'string') { if (f(x)) out.push(x); all(x.c, f, out); } return out; };
/** Valódi alkalmazásobjektum színpad és rajzolás nélkül. */
const app = (w: World | null, ui: Record<string, unknown> = {}): AppT => { const a = new App(); a.stage = { reset: () => {}, quality: 'off', place: 'globe', globe: null, go: async () => {} } as unknown as AppT['stage']; a.w = w; a.ui = { ...ui }; a.screen = 'usa'; return a; };
const page = (a: AppT): Child => { const p = usa(a); return [p.title, p.sub, p.tabs, p.body]; };
const body = (a: AppT): Child => all(usa(a).body, (v) => v.p.class === 'usa')[0];
const show = (w: World, ui: Record<string, unknown>): string => text(body(app(w, { 'tab.usa': 'fic', ...ui })));
const town = (w: World): FicState => w.us!.x!.fiction!;
/** Világ a kezdőképernyő beállításával. */
const start = (x: Partial<Draft>, seed = 'fv'): World => newGame(toNewGame(draft({ seed, ...x })));
const run = (w: World, to: number): World => { while (w.day < to) tick(w); return w; };
/** Közös világok: szereposztásonként homokozó amerikai játszma a kezdőnapon és öt év után. */
const W = new Map<string, { y0: World; y5: World }>();
const worlds = (id: string): { y0: World; y5: World } => { let v = W.get(id); if (!v) { const w = start({}, 'fv-' + id); w.mode = 'sandbox'; delete w.us; const g = newGame({ seed: 'fv-' + id, mode: 'sandbox', country: 'USA', us: true, fic: { id } }); W.set(id, (v = { y0: copy(g), y5: run(g, dayOf(2032, 1, 2)) })); } return v; };
const SUB: [string, Record<string, unknown>][] = [['over', {}], ['me', {}], ['me', { 'me.new': true }], ['res', {}], ['res', { 'fic.r.by': 'wealth' }], ['res', { 'fic.r.g': 'kid' }], ['res', { 'fic.r.role': 'office' }], ['fam', {}], ['fam', { 'fic.fam': 'rel', 'fic.rel.all': true }], ['fam', { 'fic.fam': 'net' }], ['eco', {}], ['eco', { 'fic.f.s': '2' }], ['eco', { 'fic.eco': 'home' }], ['city', {}], ['city', { 'fic.city': 'bud' }], ['city', { 'fic.city': 'sch' }], ['city', { 'fic.city': 'saf' }], ['elect', {}], ['elect', { 'fic.el': 'res' }], ['elect', { 'fic.el': 'par' }], ['chron', {}], ['chron', { 'fic.c.pre': 'pre' }]];
/** Egy lap úgy, hogy minden összecsukható szakasza nyitva van, és az ábrák helyén a táblázat is megjelenik. */
const opened = (w: World, sub: string, ui: Record<string, unknown>, tab = false): string => { const a = app(w, { 'tab.usa': 'fic', 'fic.tab': sub, ...ui }), v = a.v.bind(a); a.v = (<T>(k: string, d: T): T => (d === (false as unknown) && /^(usa\.o\.|o\.)/.test(k) ? (true as unknown as T) : tab && /^usa\.t\./.test(k) ? (true as unknown as T) : v(k, d))) as typeof a.v; return text(body(a)); };
const BAD = /undefined|NaN|\[object|Infinity|\{[a-z]\d\}|a\(z\)|(?<![\p{L}\d])(?:[nbh]\d+|F[CS]-\d|USA-\w|County|(?:cty|pl|sd|st):\d+|fic|[a-z]+[A-Z][a-z]+)(?![\p{L}\d])/u;
const adultAt = (w: World, f: (i: Rid) => boolean = () => true): Rid => keys(town(w).r).find((i) => { const r = town(w).r[i]; return r.loc < 0 && r.st === 'a' && ageOf(r, w.day) >= 30 && ageOf(r, w.day) < 60 && f(i); })!;

test('kezdőképernyő: a modul alapból ki van kapcsolva, a részletes modellt kéri, és csak bekapcsolva kerül az indítási beállításba', () => {
  for (const d of [draft(), draft({ country: 'HUN', us: { bg: true } }), draft({ country: 'DEU', mode: 'real', us: { bg: true } })]) {
    assert.deepEqual(ficOffer(d), { ok: true, why: '' }); assert.equal(ficOn(d), false); assert.equal('fic' in toNewGame(d), false);
    for (const id of FIC_IDS) { const on = { ...d, ...ficPick(d, { on: true, id }) }; assert.equal(ficOn(on), true); assert.deepEqual(toNewGame(on).fic, { id, host: ficOf(id).get().town.hosts[0] }); assert.equal('fic' in toNewGame({ ...on, ...ficPick(on, { on: false }) }), false); for (const x of ficHosts(id)) { assert.equal(x.bad, null, x.hu); assert.equal(toNewGame({ ...on, ...ficPick(on, { host: x.h }) }).fic?.host, x.h); } }
    const off = { ...d, ...ficPick(d, { on: true }), ...usPick(d, false) }; assert.deepEqual(ficOffer(off), { ok: false, why: FIC_NEEDS }); assert.equal('fic' in toNewGame(off), false, 'a részletes modell nélkül a modul sem megy tovább');
  }
  const h = ficHosts(FIC_IDS[0])[1].h, other = ficPick({ fic: { on: true, id: FIC_IDS[0], host: h } }, { id: FIC_IDS[1] }); assert.equal(ficHost(other), ficOf(FIC_IDS[1]).get().town.hosts[0]); assert.equal(ficHost({ fic: { host: '99999' } }), ficHosts(FIC_IDS[0])[0].h);
  const late = HIST_SCENARIOS.find((s) => s.start !== '2027-01-01')!; assert.equal(ficOffer(draft({ country: 'HUN', mode: 'alt', scenario: late.id, us: { bg: true }, fic: { on: true } })).ok, false);
});
test('kezdőképernyő: a szakasz szövege; a tájékoztató a bekapcsoláskor látszik, kikapcsolva nem', () => {
  (globalThis as Record<string, unknown>).innerWidth = 1440; (globalThis as Record<string, unknown>).innerHeight = 860; const scr = (x: Partial<Draft>, ui: Record<string, unknown> = {}): string => text(startScreen(app(null, { st: 'where', draft: draft(x), ...ui })));
  const off = scr({}); assert.match(off, /Fiktív város \(választható modul\)/); for (const id of FIC_IDS) assert.ok(!off.includes(ficOf(id).notice)); assert.ok(scr({ us: { own: false } }).includes(FIC_NEEDS));
  for (const id of FIC_IDS) { const t = scr({ fic: { on: true, id } }, { 'st.ficab': true }); assert.ok(t.includes(ficOf(id).notice), id); assert.ok(t.includes(ficOf(id).badge)); for (const l of ficAbout(id)) assert.ok(t.includes(l.replace(/\s+/g, ' ')), l); assert.equal(t.split(ficOf(id).notice).length, 2, 'a tájékoztató egyszer áll ott'); }
});
test('a fül csak a modullal látszik; a modul nélküli világban nincs nyoma', () => {
  const plain = start({}), none = app(plain); assert.ok(!usTabs(plain).some((t) => t.id === 'fic')); assert.ok(!/fiktív|Riverdale|Kestrel/i.test(text(page(none)))); none.ui['tab.usa'] = 'fic'; assert.ok(!/fiktív/i.test(text(page(none))), 'a fül azonosítójával sem nyílik meg'); assert.equal(tryFicSafe(plain), 'Ebben a világban nincs kitalált település.');
  const bg = start({ country: 'HUN', us: { bg: true }, fic: { on: true, id: FIC_IDS[1] } }); assert.ok(usTabs(bg).some((t) => t.id === 'fic')); assert.ok(!ficSubs(bg).some((s) => s.id === 'me'), 'más ország játszmájában nincs saját lakó');
  const obs = start({ fic: { on: true } }), t = usTabs(obs).find((x) => x.id === 'fic')!; assert.equal(tabLabel(t, obs), ficOf(FIC_IDS[0]).get().town.n + ' (fiktív)'); assert.ok(!ficSubs(obs).some((s) => s.id === 'me')); assert.ok(!/Homokozó:/.test(opened(obs, 'city', { 'fic.city': 'bud' })), 'megfigyelőként nincs átíró vezérlő');
  for (const id of FIC_IDS) assert.ok(ficSubs(worlds(id).y0).some((s) => s.id === 'me'));
});
const tryFicSafe = (w: World): string | null => tryFic(w, { c: 'fic-quit' });
for (const id of Object.keys(FICTIONS)) test(`minden alfül kirajzolódik a kezdőnapon és öt év után, hibás érték és belső kulcs nélkül, a modul jelvényével; a lap nem ír a világba (${id})`, () => {
  for (const [y, w] of Object.entries(worlds(id))) { const before = JSON.stringify(w); for (const [s, ui] of SUB) for (const tab of [false, true]) { const t = opened(w, s, ui, tab), at = `${y} ${s} ${JSON.stringify(ui)}`; assert.ok(t.length > 150, at); assert.ok(!BAD.test(t), `${at}: ${t.match(new RegExp('.{0,40}' + BAD.source + '.{0,30}', 'u'))?.[0]}`); assert.ok(t.includes(ficOf(id).badge), at); assert.ok(t.toLowerCase().includes(ficOf(id).grade.slice(0, 20).toLowerCase()), at); assert.equal(t.includes(ficOf(id).notice), s === 'over', at); } assert.equal(JSON.stringify(w), before, y); }
});
for (const id of Object.keys(FICTIONS)) test(`az áttekintés mind a tizennyolc csatornát mutatja mai értékkel, kezdőnapival és hatással (${id})`, () => {
  for (const w of Object.values(worlds(id))) { const E = F.environment(w)!, t = opened(w, 'over', {}); assert.equal(E.rows.length, 18); for (const r of E.rows) { assert.ok(t.toLowerCase().includes(r.hu.toLowerCase()), r.hu); assert.ok(t.includes(r.now.t)); assert.ok(t.includes(`Hatása: ${r.fx}.`)); if (r.start) assert.ok(t.includes(r.start.t)); } assert.match(t, /Amit a település visszaad/); }
});
for (const id of Object.keys(FICTIONS)) test(`minden lakó lapja: a 18 év alattién csak iskola, család, barátság és lakóhely áll (${id})`, () => {
  const KID = new Set(['Család', 'Akikkel jó a viszonya', 'A krónikában']), deny = /vagyon|ismertség|bizalom|jellemrajz|vonás|munkaad|állás|tisztség|jelölt|cég|párt(?!fog)|házas|élettárs|politik|közélet/i; let kids = 0;
  for (const w of Object.values(worlds(id))) for (const i of [...keys(town(w).r), ...town(w).a.map((o) => o.i)]) {
    const a = app(w, { 'tab.usa': 'fic', 'fic.tab': 'res', 'fic.who': i }), b = body(a), t = text(b); assert.ok(!BAD.test(t), `${i}: ${t.match(new RegExp('.{0,40}' + BAD.source + '.{0,30}', 'u'))?.[0]}`); assert.ok(t.includes(ficOf(id).badge)); const r = town(w).r[i]; if (!r || ageOf(r, w.day) >= ADULT) continue; kids++;
    const titles = all(b, (v) => v.t === 'h3').map((v) => text(flat(v.c)[0] as Child)); for (const x of titles.slice(1)) assert.ok([...KID].some((k) => x.startsWith(k)), `18 év alatti lapján tiltott szakasz: ${x}`); const cut = t.indexOf('A krónikában'), own = cut < 0 ? t : t.slice(0, cut); assert.ok(!deny.test(own.replace(/Országos politikus/g, '')), own.match(deny)?.[0]); assert.equal(all(b, (v) => v.t === 'button' && /politikusi/.test(text(v))).length, 0);
  }
  assert.ok(kids > 0, 'volt 18 év alatti lakó'); for (const w of Object.values(worlds(id))) for (const r of F.residents(w, { group: 'kid' })!.rows) assert.ok('kid' in r);
  for (const w of Object.values(worlds(id))) { const kid = F.residents(w, { group: 'kid' })!.rows.map((r) => r.who.n), a = app(w, { 'tab.usa': 'fic', 'fic.tab': 'me' }), t = text(all(body(a), (v) => v.p.class === 'li uzo')); for (const n of kid) assert.ok(!t.includes(n), 'kiskorú nem választható'); }
});
/** Az adott nevek minden előfordulása jelölt-e: a szövegben közvetlenül a név után, vagy a közvetlen környezetében jelvényként. */
function unmarked(c: Child, names: ReadonlySet<string>, up: V[] = [], out: string[] = []): string[] {
  for (const x of flat(c)) { if (typeof x !== 'string') { if (typeof x.p.title === 'string') for (const n of names) if (x.p.title.includes(n) && !x.p.title.includes(n + ' (fiktív)') && !/^Csak a vele|^Szűrés/.test(x.p.title)) out.push('title: ' + x.p.title); unmarked(x.c, names, [...up, x], out); continue; }
    for (const n of names) if (x.includes(n) && !x.split(n).slice(1).every((s) => s.startsWith(' (fiktív)')) && !up.slice(-3).some((v) => /fiktív/.test(text(v)))) out.push(x); } return out;
}
for (const id of Object.keys(FICTIONS)) test(`a modul lapjain kívül minden lakó neve jelölést visel: tisztség, verseny, eredmény, napló, kártya (${id})`, (t) => {
  // a helyzetet a próba állítja elő: egy saját lakó olyan versenybe lép, amelyet a motor enged, majd a mezőny erejét úgy írjuk át, hogy ő nyerjen
  const w = copy(worlds(id).y0), a = app(w); let me = adultAt(w, (i) => town(w).r[i].edu > 0); assert.equal(a.us({ c: 'fic-me', r: me }), null); let of = '';
  for (let m = 0; m < 30 && !of; m++) { for (const o of F.reach(w)!.rows) if (o.of !== 'P' && tryFic(w, { c: 'fic-run', of: o.of }) === null) { of = o.of; break; } if (!of) run(w, w.day + 30); } assert.ok(of, 'két és fél éven belül nyílt verseny'); assert.equal(a.us({ c: 'fic-run', of }), null); const pid = town(w).r[me].pid!; assert.ok(pid);
  const names = new Set(keys(town(w).r).filter((i) => town(w).r[i].pid !== undefined).map((i) => town(w).r[i].n)), look = (ui: Record<string, unknown>, w1 = w): { t: string; bad: string[] } => { const b = body(app(w1, ui)); return { t: text(b), bad: unmarked(b, names) }; }, me1 = town(w).r[me].n;
  const race = w.us!.el.races.find((r) => r.of === of)!; for (const ui of [{ 'tab.usa': 'elect', 'usa.el': 'race', 'usa.race': race.id }, { 'tab.usa': 'ppl', 'usa.person': pid }, { 'tab.usa': 'ppl', 'usa.p.q': me1 }]) { const r = look(ui); assert.ok(r.t.includes(me1), JSON.stringify(ui)); assert.deepEqual(r.bad, [], JSON.stringify(ui)); }
  assert.match(look({ 'tab.usa': 'ppl', 'usa.person': pid }).t, /Lakói lapja: .* \(fiktív\)/); const C = race.c, win = C.find((c) => c.p === pid)!; for (let g = 0; g < 40 && race.stg !== 'done' && w.us!.el.races.includes(race); g++) { for (const c of C) { c.q = c === win ? 1 : -1; c.m = c === win ? 60 : -60; } run(w, w.day + 15); }
  run(w, w.day + 62); t.diagnostic(`${of}: ${w.us!.el.res.some((r) => r.w === pid) ? 'nyert' : 'nem nyert'}; tisztsége ${town(w).r[me]?.ek ?? '–'}`); me = town(w).r[me] ? me : '';
  let seen = 0; for (const ui of [{ 'tab.usa': 'log', 'usa.log': { person: pid } }, { 'tab.usa': 'log' }, { 'tab.usa': 'elect', 'usa.el': 'res' }, { 'tab.usa': 'elect', 'usa.el': 'race' }, { 'tab.usa': 'ppl', 'usa.p.q': me1 }, { 'tab.usa': 'ppl', 'usa.person': pid }, ...(['SL', 'SU', 'CB', 'H', 'DA', 'CE'] as const).map((k) => ({ 'tab.usa': 'ppl', 'usa.p.k': k, 'usa.p.st': String(US.unitRef(w, F.links(w)!.key)!.st) })), { 'tab.usa': 'local', 'usa.loc': F.links(w)!.key }, { 'tab.usa': 'map', 'us.map': { ...{ path: ['us'], lv: 'st', metric: 'lean', party: '', year: 0, dom: 0 }, sel: '' } }, { 'tab.usa': 'party' }, { 'tab.usa': 'fed' }]) { let r; try { r = look(ui); } catch (e) { throw new Error(`${JSON.stringify(ui)}: ${(e as Error).stack}`); } if ([...names].some((n) => r.t.includes(n))) seen++; assert.deepEqual(r.bad, [], JSON.stringify(ui)); } assert.ok(seen >= 3, `${seen} lapon szerepelt lakó`);
});
test('a befogadó megye lapja a város fülére vezet; más megyéé nem', () => {
  const w = worlds(FIC_IDS[0]).y0, key = F.links(w)!.key, a = app(w, { 'tab.usa': 'local', 'usa.loc': key }), B = all(body(a), (v) => v.t === 'button' && / \(fiktív\)/.test(text(v))); assert.equal(B.length, 1); (B[0].p.onclick as () => void)(); assert.equal(a.ui['tab.usa'], 'fic'); assert.match(text(page(a)), /Amit a település kívülről kap/);
  const no = app(w, { 'tab.usa': 'local', 'usa.loc': key === 'cty:0' ? 'cty:1' : 'cty:0' }); assert.ok(!/\(fiktív\)/.test(text(body(no))));
});

// ---------------------------------------------------------------- parancsok a valódi gombokkal
/** Egy gomb megnyomása a felirata szerint; `near`: a gomb szakaszának egy szövegrésze. A kétlépéses gombnál a megerősítés is. */
function press(a: AppT, label: string | RegExp, near = ''): void {
  const hit = (v: V): boolean => v.t === 'button' && (typeof label === 'string' ? text(v).trim() === label : label.test(text(v))), box = near ? all(body(a), (v) => ['section', 'div'].includes(v.t) && text(v).includes(near) && all(v.c, hit).length > 0).at(-1) : body(a), B = box ? all(box, hit) : []; assert.ok(B.length, `nincs ilyen gomb: ${label} (${near}): ${text(all(body(a), (v) => /ficno/.test(String(v.p.class))))}`); assert.notEqual(B[0].p.disabled, true, `letiltott gomb: ${label}`); (B[0].p.onclick as () => void)();
  if (a.ui['fic.sure']) { const y = all(body(a), (v) => v.t === 'button' && text(v).trim() === 'Igen' && String(v.p.class).includes('danger')); assert.equal(y.length, 1); (y[0].p.onclick as () => void)(); }
}
const last = (w: World): FicCommand => { const c = w.commands.at(-1)!.c as unknown as { c: FicCommand }; return c.c; };
/** Elutasított parancs az App.us úton: a világ nem változik, az ok a visszatérési érték és az értesítés. */
function refuse(a: AppT, c: FicCommand, re: RegExp): void { const w = a.w!, s = JSON.stringify(w), n = a.toasts.length, no = a.us(c); assert.match(no ?? 'végrehajtotta', re, JSON.stringify(c)); assert.equal(JSON.stringify(w), s, c.c); assert.ok(a.toasts.at(-1)!.text === no && !a.toasts.at(-1)!.ok, `${n}`); }
/** Játszma tehetős, tanult saját lakóval, a saját lakó lapján. */
function mine(id: string): { w: World; S: FicState; a: AppT; me: Rid } { const w = copy(worlds(id).y0), S = town(w), a = app(w, { 'tab.usa': 'fic', 'fic.tab': 'me' }), i = adultAt(w, (k) => S.r[k].pr === undefined && !keys(S.of).some((o) => S.of[o].h === k) && !keys(S.cd).some((o) => S.cd[o].some((c) => c.r === k)) && !S.mv.some((m) => m.m.includes(k)) && S.r[k].run === undefined && S.r[k].ek === undefined); assert.ok(i); S.r[i].w = 5000; S.r[i].edu = 2; delete S.r[i].until; a.ui['me.q'] = S.r[i].n; press(a, 'Őt választom'); assert.equal(S.me, i); return { w, S, a, me: i }; }
for (const id of Object.keys(FICTIONS)) test(`saját lakó: minden parancs a lap gombjával végrehajtható (${id})`, (t) => {
  const { w, S, a, me } = mine(id), done: string[] = [last(w).c]; const go = (label: string | RegExp, near: string, c: string): void => { press(a, label, near); assert.equal(last(w).c, c, `${c}: ${a.toasts.at(-1)?.text}`); assert.equal(a.v('fic.no', null), null); assert.deepEqual(validate(w), [], c); done.push(c); };
  a.ui['me.e'] = [0, 2, 1, 2, 0]; go('Beosztás mentése', 'Heti idő', 'fic-effort'); assert.deepEqual(S.my!.e, [0, 2, 1, 2, 0]);
  const other = adultAt(w, (k) => k !== me && !!(S.t[`${me}|${k}`] ?? S.t[`${k}|${me}`])) ?? adultAt(w, (k) => k !== me); a.ui['me.meet'] = other; go('Találkozó', 'Havonta egy', 'fic-meet'); assert.match(text(body(a)), /Ebben a hónapban már volt ilyen találkozó/);
  const B0 = new Set(keys(S.b)); a.ui['usa.o.me.found'] = true; a.ui['me.fs'] = '3'; go('Cég alapítása', 'legkisebb saját tőke', 'fic-found'); const b = keys(S.b).find((k) => !B0.has(k))!; assert.ok(S.b[b].o.some((o) => o[0] === me)); go('Tulajdonrész eladásra kínálása', S.b[b].n, 'fic-sell'); assert.ok(!S.b[b]?.o.some((o) => o[0] === me));
  // költözés: nagyvárosba, majd vissza
  go('Költözés', 'Költözés', 'fic-move'); assert.ok(S.r[me].loc >= 0); assert.match(text(body(a)), /Vissza a településre/); go('Költözés', 'Költözés', 'fic-move'); assert.equal(S.r[me].loc, -1); go('Elkezdem', 'Kétéves képzés', 'fic-study'); assert.ok(S.r[me].until);
  // félévi döntés: az első nyitott ablakig lépünk, amelyben van saját döntés
  for (let m = 0; m < 24 && !(F.mine(w)?.window?.open && F.mine(w)!.window!.list.length); m++) run(w, w.day + 31); const W1 = F.mine(w)!.window!; assert.ok(W1.open && W1.list.length); assert.ok(nextWindow(w) > w.day); const t0 = text(body(a)); assert.match(t0, /Félévi döntés modellbecslés/); for (const o of W1.list) assert.ok(t0.toLowerCase().includes(o.hu)); go('Választom', 'Félévi döntés', 'fic-choose'); assert.match(text(body(a)), /Ebben a félévben már volt döntés/);
  // tanácsi hely: a szavazás vezérlői; majd indulás egy nyitott települési tisztségért és visszalépés
  S.r[me].loc = -1; S.of['FC-0'].h = me; assert.match(text(body(a)), /A szavazatodat előre adhatod le/); go('Igen', 'A következő évi költségvetés', 'fic-vote'); assert.deepEqual(S.my!.v, { budget: 1 });
  let of = ''; for (let m = 0; m < 40 && !of; m++) { of = ELECTED.find((o) => tryFic(w, { c: 'fic-run', of: o }) === null) ?? ''; if (!of) { run(w, w.day + 15); if (!S.r[me]) return t.skip('a próba lakója közben meghalt, a többi parancsot ez a futás nem ellenőrzi'); S.r[me].st = 'a'; } } assert.ok(of, 'nyílt települési jelentkezés'); go('Indulok', 'Települési tisztségek', 'fic-run'); assert.ok(keys(S.cd).some((o) => S.cd[o].some((c) => c.r === me))); go('Visszalépés a jelöltségtől', 'Indulás tisztségért', 'fic-quit'); assert.ok(!keys(S.cd).some((o) => S.cd[o].some((c) => c.r === me)));
  // helyi lista: három egyetértő, erős kapcsolat kell; a próba a kapcsolatokat és az irányokat állítja elő
  if (S.mv.length >= 3) S.mv.splice(0); for (const m of S.mv) m.m = m.m.filter((k) => k !== me); const L = keys(S.r).filter((k) => k !== me && S.r[k].loc < 0 && ageOf(S.r[k], w.day) >= ADULT && !S.r[k].ek && !S.mv.some((m) => m.h === k || m.m.includes(k))).slice(0, 4); for (const k of [me, ...L]) { const p = S.r[k].pid; if (p !== undefined) w.us!.ppl.a[p].g = w.us!.ppl.a[p].g.slice(0, 7) + 'VVVVVVV'; else S.r[k].o = 'VVVVVVV'; } for (const k of L) setTie(S, me, k, 0.8, '', w.day);
  w.commands.push({ day: w.day, c: { k: 'us', c: { c: 'fic-quit' } } as never }); a.ui['me.ln'] = 'Közös Ügyeink'; press(a, 'Lista alapítása', 'Helyi lista alapítása'); assert.equal(last(w).c, 'fic-list', a.toasts.at(-1)?.text); assert.ok(S.mv.some((m) => m.h === me)); done.push('fic-list');
  assert.deepEqual([...new Set(done)].sort(), ['fic-choose', 'fic-effort', 'fic-found', 'fic-list', 'fic-me', 'fic-meet', 'fic-move', 'fic-quit', 'fic-run', 'fic-sell', 'fic-study', 'fic-vote']);
});
test('új lakó létrehozása a lapról; valós személy, kizárt és foglalt név a parancs előtt megáll', () => {
  const w = copy(worlds(FIC_IDS[0]).y0), a = app(w, { 'tab.usa': 'fic', 'fic.tab': 'me', 'me.new': true }), S = town(w), real = US.personRef(w.us!, w.us!.fed.pres.h); assert.equal(real.tag, 'valós');
  for (const n of [real.n, S.r[keys(S.r)[0]].n]) { assert.ok(nameWhy(w, n), n); a.ui['me.n'] = n; const b = all(body(a), (v) => v.t === 'button' && text(v).trim() === 'Létrehozás')[0]; assert.equal(b.p.disabled, true, n); refuse(a, { c: 'fic-new', n, sx: 1, b: birthOf(w, 30) }, /valós személyé|ilyen nevű lakó/); }
  a.ui['me.n'] = 'Nora Whitfield'; a.ui['me.age'] = 18; a.ui['me.sx'] = '1'; assert.equal(nameWhy(w, 'Nora Whitfield'), null); assert.equal(ageOf({ b: birthOf(w, 18) }, w.day), 18); assert.equal(ageOf({ b: birthOf(w, 75) }, w.day), 75); press(a, 'Létrehozás'); assert.equal(last(w).c, 'fic-new', a.toasts.at(-1)?.text); assert.equal(S.r[S.me!].n, 'Nora Whitfield'); assert.match(text(body(a)), /Félévi döntés/); assert.deepEqual(validate(w), []);
});
test('elutasított pályaparancsok: a világ változatlan, az ok értesítés is', () => {
  const o = start({ fic: { on: true } }), b = app(o); refuse(b, { c: 'fic-me', r: adultAt(o) }, /Megfigyelő módban/); const h = start({ country: 'HUN', mode: 'real', us: { bg: true }, fic: { on: true } }); refuse(app(h), { c: 'fic-me', r: adultAt(h) }, /Amerikai pálya csak akkor/); refuse(b, { c: 'sb-fic-tax', v: 0.02 }, /homokozó/);
  const { w, S, a, me } = mine(FIC_IDS[0]), kid = keys(S.r).find((i) => ageOf(S.r[i], w.day) < ADULT); refuse(a, { c: 'fic-me', r: me }, /Már van saját lakó/); refuse(a, { c: 'fic-new', n: 'Nora Whitfield', sx: 1, b: birthOf(w, 30) }, /Már van saját lakó/); refuse(a, { c: 'fic-effort', work: 5, study: 1, ties: 0, town: 0, camp: 0 }, /összesen 5/); refuse(a, { c: 'fic-run', of: 'FP' }, /nem választással/); refuse(a, { c: 'fic-quit' }, /nem jelölt/); refuse(a, { c: 'fic-vote', i: 'budget', yes: 1 }, /Szavazni csak/);
  refuse(a, { c: 'fic-choose', i: 'nincs' }, /nem áll nyitva|már volt/); refuse(a, { c: 'fic-found', s: 0, n: '', k: 1 }, /saját tőke kell/); refuse(a, { c: 'fic-sell', b: keys(S.b)[0] }, /nincs tulajdonrészed/); refuse(a, { c: 'fic-meet', r: kid ?? me }, /nagykorú|Más lakót/); refuse(a, { c: 'fic-study', y: 3 as 2 }, /két- vagy négyéves/); refuse(a, { c: 'fic-move', loc: -1 }, /Már ott élsz/); refuse(a, { c: 'fic-list', n: 'Közös Ügyeink' }, /egyetértő/);
});
for (const id of Object.keys(FICTIONS)) test(`homokozó: mind a nyolc parancs a saját lapjának vezérlőjével, utána a lapokon ott a jelölés (${id})`, () => {
  const w = copy(worlds(id).y0), S = town(w), a = app(w, { 'tab.usa': 'fic' }), done = new Set<string>(), at = (ui: Record<string, unknown>, bx: string): void => { Object.assign(a.ui, ui, { ['usa.o.fic.bx.' + bx]: true }); }, go = (label: string, near: string, c: string): void => { press(a, label, near); assert.equal(last(w).c, c, `${c}: ${a.toasts.at(-1)?.text}`); assert.deepEqual(validate(w), [], c); done.add(c); }; assert.ok(!/homokozóban módosított település/.test(text(body(a))));
  at({ 'fic.tab': 'city', 'fic.city': 'off', 'bx.of': 'FM' }, 'seat'); a.ui['bx.r'] = adultAt(w, (i) => S.of.FM.h !== i && !S.r[i].ek); go('Beültetés a tisztségbe', 'Homokozó: tisztség', 'sb-fic-seat'); assert.equal(S.of.FM.h, a.ui['bx.r']);
  at({ 'fic.city': 'bud', 'bx.tax': 2.5 }, 'tax'); go('Kulcs beállítása', 'Homokozó: ingatlanadó', 'sb-fic-tax'); assert.equal(S.g.tau, 0.025); at({ 'bx.share': [40, 30, 20, 20] }, 'share'); assert.match(text(body(a)), /Összesen 110%; a négy aránynak/); assert.throws(() => press(a, 'Arányok beállítása', 'Homokozó: kiadási'), /letiltott/); a.ui['bx.share'] = [40, 30, 20, 10]; go('Arányok beállítása', 'Homokozó: kiadási', 'sb-fic-share'); assert.deepEqual(S.g.sp, [0.4, 0.3, 0.2, 0.1]);
  at({ 'fic.city': 'sch', 'bx.school': 150 }, 'school'); go('Iskolaadó beállítása', 'Homokozó: az iskolák', 'sb-fic-school'); assert.equal(S.s[0].lv, 1.5); at({ 'fic.tab': 'eco', 'fic.eco': 'home', 'bx.permit': 120 }, 'permit'); go('Engedélyek beállítása', 'Homokozó: építési', 'sb-fic-permit'); assert.equal(S.g.ord[0], 1.2);
  const n = keys(S.b).length, B0 = new Set(keys(S.b)); at({ 'fic.eco': 'firms', 'bx.fs': '1' }, 'firm'); go('Cég létrehozása', 'Homokozó: új cég', 'sb-fic-firm'); assert.equal(keys(S.b).length, n + 1); const b = keys(S.b).find((k) => !B0.has(k))!, r = adultAt(w); at({ ['usa.o.fic.fi.' + b]: true, ['bx.g' + b]: r, ['bx.k' + b]: 200 }, 'f' + b); go('Tőke beállítása', 'Homokozó: a cég', 'sb-fic-firm'); assert.equal(S.b[b].k, 200); go('Átadás az új tulajdonosnak', 'Homokozó: a cég', 'sb-fic-firm'); assert.deepEqual(S.b[b].o, [[r, 1]]); go('Cég megszüntetése', 'Homokozó: a cég', 'sb-fic-firm'); assert.equal(S.b[b], undefined);
  const fam = S.r[r].fam; at({ 'fic.tab': 'fam', 'fic.fam': 'rank', 'bx.h': fam, 'bx.hv': '2 500' }, 'wealth'); go('Vagyon beállítása', 'Homokozó: családi', 'sb-fic-wealth'); assert.ok(Math.abs(keys(S.r).filter((i) => S.r[i].fam === fam).reduce((s, i) => s + S.r[i].w, 0) - 2500) < 1);
  const q = adultAt(w, (i) => i !== r && S.r[r].pr !== i && !S.t[[r, i].join('|')]?.[0].includes('p')); at({ 'fic.fam': 'net', 'bx.ta': r, 'bx.tb': q, 'bx.tv': 0.7 }, 'tie'); go('Kapcsolat beállítása', 'Homokozó: két lakó', 'sb-fic-tie'); assert.equal(S.t[r + '|' + q]?.[1] ?? S.t[q + '|' + r]?.[1], 0.7);
  assert.equal(done.size, 8); for (const s of ficSubs(w)) assert.match(show(w, { 'fic.tab': s.id }), /homokozóban módosított település/, s.id); /* a világ egészére szóló jelölés a fejlécben áll (minden amerikai fülön látszik), a település saját jelölése a lap törzsében */ assert.match(text(usa(a).sub as Child), /Homokozóban módosított világ/); assert.match(show(w, { 'fic.tab': 'chron' }), /a játékos beavatkozása/);
});
test('elutasított homokozó-parancsok: a világ változatlan; az ok a szakaszban is olvasható', () => {
  const w = copy(worlds(FIC_IDS[1]).y0), S = town(w), a = app(w, { 'tab.usa': 'fic', 'fic.tab': 'city', 'fic.city': 'off', 'usa.o.fic.bx.seat': true }), i = adultAt(w), kid = keys(S.r).find((k) => ageOf(S.r[k], w.day) < ADULT)!;
  for (const [c, re] of [[{ c: 'sb-fic-seat', of: 'FM', r: kid }, /18 éves kor alatt/], [{ c: 'sb-fic-tax', v: 0.5 }, /között állítható/], [{ c: 'sb-fic-share', v: [1, 0, 0, 0] }, /összegük 100%/], [{ c: 'sb-fic-school', v: 9 }, /között állítható/], [{ c: 'sb-fic-firm', do: 'close', b: 'b999' }, /Nincs ilyen cég/], [{ c: 'sb-fic-wealth', h: 'h999', v: 1 }, /nagykorú tagja/], [{ c: 'sb-fic-tie', a: i, b: kid, v: 0.5 }, /nagykorú/], [{ c: 'sb-fic-permit', v: 3 }, /között állítható/]] as [FicCommand, RegExp][]) refuse(a, c, re);
  const s = JSON.stringify(w); a.ui['bx.of'] = 'FM'; a.ui['bx.r'] = S.of.FM.h; press(a, 'Beültetés a tisztségbe', 'Homokozó: tisztség'); assert.equal(JSON.stringify(w), s); assert.match(text(all(body(a), (v) => v.p.role === 'alert')), /már ő viseli/);
});
test('próbaparancs: a világot nem érinti, a folytatás ugyanaz, mint nélküle; a válasza a valódi parancsé', () => {
  const { w, S, me } = mine(FIC_IDS[0]), u = copy(w), s = JSON.stringify(w); for (const c of [{ c: 'fic-study', y: 2 }, { c: 'fic-move', loc: 1 }, { c: 'fic-found', s: 3, n: '', k: 100 }, { c: 'fic-quit' }, ...ELECTED.map((of) => ({ c: 'fic-run', of })), ...F.reach(w)!.rows.map((o) => ({ c: 'fic-run', of: o.of }))] as FicCommand[]) { const no = tryFic(w, c); assert.equal(JSON.stringify(w), s, JSON.stringify(c)); const v = copy(w); assert.equal(app(v).us(c), no, JSON.stringify(c)); }
  run(w, w.day + 70); run(u, u.day + 70); assert.equal(JSON.stringify(w), JSON.stringify(u)); assert.ok(S.r[me]);
  for (let k = 0; k < ENTRY_COST.length; k++) { const no = app(copy(w)).us({ c: 'fic-found', s: k as 0, n: '', k: minCapital(k) - 1 }); assert.ok(no!.includes(`legalább ${minCapital(k)} ezer dollár`) || !S.r[me], no!); }
});
test('folyamatban lévő országos karrier mellett a lap nem kínál saját lakót', () => {
  const w = copy(worlds(FIC_IDS[0]).y0); assert.equal(ficBusy(w), false); w.player = { us: { p: 'f1' } } as unknown as World['player']; assert.equal(ficBusy(w), true); const t = show(w, { 'fic.tab': 'me' }); assert.match(t, /Egyszerre egy saját szereplő lehet/); assert.ok(!/Őt választom/.test(t));
});
test('felkérés: a párt jelöltsége a lapról elvállalható és visszautasítható', (t) => {
  // a helyzetet a próba állítja elő: a lakó a kiválasztása előtt már jelölt a motor egyik nyitott versenyében
  const w = copy(worlds(FIC_IDS[0]).y0), a = app(w, { 'tab.usa': 'fic', 'fic.tab': 'me' }), S = town(w), i = adultAt(w, (k) => !keys(S.of).some((o) => S.of[o].h === k) && S.r[k].run === undefined); enlist(w, S, i); let ok = false;
  for (let m = 0; m < 30 && !ok; m++) { const v = copy(w), b = app(v), V1 = town(v); if (!V1.r[i]) return t.skip('a próba lakója közben kikerült a névsorból'); if (b.us({ c: 'fic-me', r: i }) === null) for (const o of F.reach(v)!.rows) if (o.of !== 'P' && b.us({ c: 'fic-run', of: o.of }) === null) { delete V1.me; delete V1.my; delete V1.r[i].run; w.us = v.us; ok = true; break; } if (!ok) run(w, w.day + 30); }
  assert.ok(ok); const s = JSON.stringify(w.us), T = town(w); a.ui['me.q'] = T.r[i].n; press(a, 'Őt választom'); assert.ok(F.mine(w)!.asked); assert.match(text(body(a)), /A pártod felkérése/); press(a, 'Elvállalom'); assert.equal(last(w).c, 'fic-run', a.toasts.at(-1)?.text); assert.equal(town(w).ask, undefined);
  w.us = JSON.parse(s) as World['us']; press(a, 'Őt választom'); press(a, 'Visszautasítom'); assert.equal(last(w).c, 'fic-quit', a.toasts.at(-1)?.text); assert.equal(F.mine(w)!.asked, undefined);
});
