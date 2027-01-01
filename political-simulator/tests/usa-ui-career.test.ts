/**
 * Az amerikai képernyő „Saját pálya” füle: a kezdőképernyő beállítása a három módban, a kezdőlap ellenőrzése, egy teljes pálya a valódi parancsúton (`App.us`), a kérdések minden fajtája, az elutasítás nyom nélkül és látható okkal,
 * a megállás szövege és kikapcsolása, a fül hiánya megfigyelőként és háttérben. Ahol a próba egy helyzetre épül (van-e kitalált kormányzó, kap-e kérdést a játékos), a helyzetet a világban megkeresi, nem a magtól várja.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import type { App as AppT } from '../src/app/app.ts';
import type { World } from '../src/world/types.ts';
import type { Child, V } from '../src/ui/vdom.ts';
import type { UsCommand } from '../src/usa/types.ts';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { validate } from '../src/usa/index.ts';
import { setStrict } from '../src/usa/guard.ts';
import { realNames } from '../src/usa/data.ts';
import { canRun } from '../src/usa/career.ts';
import * as US from '../src/usa/view.ts';
import { ymd } from '../src/core/calendar.ts';
import { type Draft, toNewGame, US_ALT, usOffer, usOwn } from '../src/ui/start-opts.ts';
import { blank, dry, formGaps, isOpen, leanOf, memo, optionsIn, partiesIn, percents, rebalance, runRows, say, seatFits, startCmd, unitOfOffice, type Form } from '../src/ui/s-usa-cmd.ts';
// a böngészős csomagoló képként és betűként kezelt fájljai itt üres modulok
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { App } = await import('../src/app/app.ts');
const { usa, usTab } = await import('../src/ui/s-usa.ts');
const { usTabs } = await import('../src/ui/s-usa-kit.ts');
const { usPause } = await import('../src/ui/s-usa-pause.ts');
setStrict(true);

const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const flat = (c: Child, out: (V | string)[] = []): (V | string)[] => { if (Array.isArray(c)) for (const x of c) flat(x, out); else if (c !== null && c !== undefined && c !== false) out.push(typeof c === 'object' ? c : String(c)); return out; };
const text = (c: Child): string => flat(c).map((x) => (typeof x === 'string' ? x : text(x.c))).join(' ').replace(/\s+/g, ' ');
const all = (c: Child, f: (v: V) => boolean, out: V[] = []): V[] => { for (const x of flat(c)) if (typeof x !== 'string') { if (f(x)) out.push(x); all(x.c, f, out); } return out; };
/** Valódi alkalmazásobjektum színpad és rajzolás nélkül, automatikus mentés kikapcsolva. */
const app = (w: World | null): AppT => { const a = new App(); a.stage = { reset: () => {}, quality: 'off', place: 'globe', globe: null, go: async () => {} } as unknown as AppT['stage']; a.settings.autosave = 0; a.w = w; a.screen = 'usa'; return a; };
const BAD = /undefined|NaN|\[object|(?<!\p{L})null(?!\p{L})|\{[a-z]\d\}|a\(z\)|\bUSA-[\dA-Zu]|\b(cty|pl|sd|st|cd|su|sl):\w|\b[A-Z]{1,2}:[A-Z]{2}/u;
/** A fül szövege az összes lenyíló rész kinyitásával; hibás szövegnél megáll. */
function page(a: AppT, at = ''): string {
  const v = a.v.bind(a); (a as { v: unknown }).v = (k: string, d: unknown) => (k.startsWith('o.me') || k.startsWith('usa.o.') ? true : v(k, d)); a.ui['tab.usa'] = 'me';
  try { const p = usa(a), t = text([p.title, p.sub, p.tabs, p.body]); assert.ok(!BAD.test(t), `${at}: ${new RegExp(`.{0,70}(${BAD.source}).{0,40}`, 'u').exec(t)?.[0]}`); return t; } finally { (a as { v: unknown }).v = v; }
}
const button = (a: AppT, label: string): V | undefined => { a.ui['tab.usa'] = 'me'; return all(usa(a).body, (x) => x.t === 'button' && text(x).trim().startsWith(label))[0]; };
const click = (a: AppT, label: string): void => { const b = button(a, label); assert.ok(b, 'nincs ilyen gomb: ' + label); assert.ok(!b.p.disabled, 'letiltott gomb: ' + label); (b.p.onclick as (e: unknown) => void)({ stopPropagation() {} }); };
const ok = (w: World): void => assert.deepEqual(validate(w), []);
/** Elutasított parancs: a világ változatlan, az ok a visszatérési érték és az értesítés is. */
function refused(a: AppT, c: UsCommand, re: RegExp): string { const was = JSON.stringify(a.w), e = a.us(c); assert.ok(e, 'el kellett volna utasítani: ' + JSON.stringify(c)); assert.match(e, re); assert.equal(JSON.stringify(a.w), was, 'az elutasított parancs nyomot hagyott'); assert.equal(a.toasts.at(-1)?.ok, false); return e; }
const draft = (x: Partial<Draft>): Draft => ({ mode: 'real', country: 'USA', scenario: 'hu-2026-12', seed: 'palya', name: '', sex: 1, age: 44, look: 301, focus: 'orator', issue: 'health', own: true, party: '', pname: '', pshort: '', color: '#2f9fb0', urban: 0, pledges: [], events: 1, drift: 1, eco: null, q: '', local: false, town: -1, bloc: 'FUGG', tq: '', us: {}, ...x });
/** Valós közszereplő neve két kiírt szóval (a kezdőbetűs alakokat a motor más okkal is elutasítja). */
const REAL = realNames().find((n) => /^\p{L}{3,} \p{L}{3,}$/u.test(n))!;
const day0 = newGame(toNewGame(draft({})));
/** Kétévnyi világ kitalált elnökkel és kormányzókkal (megfigyelőként léptetve), amelyben karrier indítható. */
const later = ((): World => { const w = copy(day0); w.mode = 'observer'; while (ymd(w.day).y < 2029 || ymd(w.day).m < 3) tick(w); w.mode = 'real'; return w; })();

test('kezdőképernyő: valóságalapú és homokozó módban a részletes modell indul karakter nélkül, alternatív történelemben nem választható', () => {
  for (const mode of ['real', 'sandbox'] as const) { const d = draft({ mode }), g = toNewGame(d); assert.ok(usOwn(d)); assert.equal(g.us, true); assert.equal(g.mode, mode); assert.equal(g.country, 'USA'); assert.equal(g.character, undefined); assert.equal(g.party, undefined); const off = draft({ mode, us: { own: false } }); assert.ok(!usOwn(off)); assert.ok(toNewGame(off).character); }
  const alt = draft({ mode: 'alt' }); assert.deepEqual(usOffer(alt), { ok: false, why: US_ALT }); assert.equal(toNewGame(alt).us, undefined); assert.ok(toNewGame(alt).character); assert.ok(day0.us && !day0.player && day0.mode === 'real');
});
test('a fül csak a játszott Egyesült Államokban, megfigyelőként és háttérben nem; karriermódban ez nyílik elsőként', () => {
  const ids = (w: World): string[] => usTabs(w).map((t) => t.id); assert.equal(ids(day0)[0], 'me'); assert.ok(!ids(day0).includes('sbx')); assert.equal(usTab(app(day0), day0).id, 'me');
  const obs = { ...day0, mode: 'observer' as const }, bg = { ...day0, focus: 'HUN' }; for (const w of [obs, bg]) { assert.ok(!ids(w).includes('me') && !ids(w).includes('sbx')); assert.equal(ids(w)[0], 'map'); assert.equal(usTab(app(w), w).id, 'map'); }
});
test('kezdőlap: hiányok sorrendben, a név szabálya, életkor, pártok tagállamonként, áramlatleírás', () => {
  const w = day0, f: Form = blank(), k = (): string[] => formGaps(w, f).map((g) => g.k); assert.deepEqual(k(), ['name', 'st']); f.name = 'Próba'; assert.match(formGaps(w, f)[0].t, /legalább két kiírt szó/); f.name = REAL; assert.match(formGaps(w, f)[0].t, /valós közszereplő/); f.name = 'Próba Anna Liza'; f.age = 20; assert.deepEqual(k(), ['age', 'st']); f.age = 75; assert.deepEqual(k(), ['age', 'st']); f.age = 21; assert.deepEqual(k(), ['st']);
  f.st = 43; assert.deepEqual(k(), ['party', 'of']); f.party = '-'; assert.deepEqual(k(), ['of']); const only = US.parties(w).find((p) => p.only && p.end === undefined); if (only) { assert.ok(!partiesIn(w, 43).some((p) => p.p.id === only.p.id)); f.party = only.p.id; assert.deepEqual(k(), ['party', 'of']); } f.party = US.overview(w).top[0].id;
  const L = optionsIn(w, 43), s = L.find((o) => o.k === 'seat' && seatFits(w, o, f.party))!; f.of = s.of; f.as = 'seat'; assert.deepEqual(k(), []); const c = startCmd(w, f, ymd(w.day).y); assert.ok(c.c === 'start' && c.b === ymd(w.day).y - 21 && c.as === 'seat' && !('cu' in c)); const ind = startCmd(w, { ...f, party: '-', cu: 'x' }, 2027); assert.ok(ind.c === 'start' && ind.party === '' && !('cu' in ind));
  const tied = L.find((o) => o.k === 'seat' && o.p !== undefined && o.p !== f.party); if (tied) assert.ok(!seatFits(w, tied, f.party));
  assert.equal(optionsIn(w, 43), L, 'a lehetőségek listája változatlan napon nem készül újra'); let n = 0; memo(w, 'proba', () => ++n); memo(w, 'proba', () => ++n); assert.equal(n, 1);
  const v = (x: number[]): { x: US.Val }[] => x.map((y) => ({ x: { v: y, b: 'asm' } })), E = [['a', 'b'], ['c', 'd'], ['e', 'f'], ['g', 'h']] as const; assert.match(leanOf(v([0.1, 0.5, 0.9, 0.52]), v([0.5, 0.5, 0.5, 0.5]), E), /a, f$/); assert.match(leanOf(v([0.5]), v([0.5]), E), /irányához közel/);
});
test('kezdőlap a képernyőn: kattintásokkal kitöltve minden állapota hibátlan; a motor elutasítása a gombnál jelenik meg', () => {
  const a = app(copy(day0)); page(a, 'üres'); assert.ok(button(a, 'A pálya kezdése')!.p.disabled); const list = all(usa(a).body, (x) => x.t === 'button' && String(x.p.class) === 'li'); assert.equal(list.length, 50, 'mind az ötven tagállam választható');
  const f = a.ui['me.f'] as Form; f.q = 'ohi'; assert.equal(all(usa(a).body, (x) => x.t === 'button' && String(x.p.class) === 'li').length, 1); click(a, 'Ohio'); page(a, 'tagállam'); click(a, US.overview(a.w!).top[1].n); page(a, 'párt'); f.name = REAL; assert.match(page(a, 'valós név'), /valós közszereplő/); assert.ok(button(a, 'A pálya kezdése')!.p.disabled); f.name = 'Próba Anna Liza';
  const o = optionsIn(a.w!, f.st).find((x) => x.k === 'seat' && seatFits(a.w!, x, f.party))!; click(a, o.t[0].toUpperCase() + o.t.slice(1)); assert.equal(f.of, o.of); page(a, 'hely');
  /* a motor elutasítása: más párthoz kötött hely (a lista nem kínálja, ezért a próba írja az űrlapba). Álló óránál a gomb már le van tiltva, és az ok ott áll; futó óránál a küldött parancs utasítódik el, és az ok ugyanott jelenik meg */
  const b = app(copy(a.w!)); b.ui['me.f'] = { ...f, party: '-', of: optionsIn(b.w!, f.st).find((x) => x.k === 'seat' && x.p !== undefined && x.p !== '')!.of, as: 'seat' }; const was = JSON.stringify(b.w); assert.match(page(b, 'próba'), /A hely a következő párté/); assert.ok(button(b, 'A pálya kezdése')!.p.disabled); b.speed = 2; click(b, 'A pálya kezdése'); assert.equal(JSON.stringify(b.w), was); assert.match(page(b, 'elutasítva'), /A hely a következő párté/);
  click(a, 'A pálya kezdése'); assert.ok(a.w!.player?.us); assert.equal(a.ui['me.f'], null); const t = page(a, 'elindult'); assert.match(t, /Próba Anna Liza/); assert.match(t, /kitalált/); assert.match(t, /\bte\b/); ok(a.w!);
});

/** Léptetés `n` napig vagy az első új kérdésig; a kérdéseket `pick` válaszolja meg. */
function live(a: AppT, n: number, kinds: Set<string>, pick: (x: US.ChoiceView) => string): void {
  for (let i = 0; i < n && !a.w!.player!.us!.end; i++) { tick(a.w!); for (let x = US.playerView(a.w!)!.pend[0]; x; x = US.playerView(a.w!)!.pend[0]) { const t = page(a, `kérdés ${x.ref}`); assert.ok(t.includes(say(a.w!, x.t)), x.t); /* a tisztség megszűnésének napján feltett kérdés rögtön okafogyott: a felület az okot mutatja, a következő nap leveszi */ const moot = dry(a.w!, { c: 'choose', opt: x.def, ref: x.ref }); if (moot) { assert.ok(t.includes(moot), 'az okafogyott kérdés oka látszik'); break; } for (const o of x.opts) if (!o.h) assert.ok(t.toLowerCase().includes(say(a.w!, o.hu).toLowerCase()), o.hu); else { assert.equal(o.h.tag, 'kitalált'); assert.ok(t.includes(o.h.n)); } kinds.add(x.k); assert.equal(a.us({ c: 'choose', opt: pick(x), ref: x.ref }), null, x.ref); page(a, 'válasz után'); assert.ok(!US.playerView(a.w!)!.pend.some((y) => y.ref === x.ref)); } }
}
test('egy pálya a valódi parancsúton: hely, kérdések, munkarend, indulás, visszalépés, áramlat, visszavonulás, visszatérés', () => {
  const a = app(copy(day0)), w = a.w!, kinds = new Set<string>(), P = US.overview(w).top[1].id, pv = (): NonNullable<ReturnType<typeof US.playerView>> => US.playerView(w)!;
  const st = US.stateList(w).find((s) => s.hu === 'Ohio')!.st, leg = optionsIn(w, st).find((o) => o.k === 'seat' && /^S[UL]:/.test(o.of) && seatFits(w, o, P)) ?? optionsIn(w, st).find((o) => o.k === 'seat' && seatFits(w, o, P))!; assert.equal(a.us({ c: 'start', lv: 'S', as: 'seat', of: leg.of, st, party: P, name: 'Próba Anna Liza', sx: 1, b: 1985 }), null); page(a, 'kezdés');
  // munkarend: a csúszka vázlat, csak az elfogadás küld parancsot
  const n0 = w.commands.length; a.ui['me.eff'] = rebalance(percents(w.player!.us!.eff), 1, 70); page(a, 'vázlat'); assert.equal(w.commands.length, n0); click(a, 'Munkarend elfogadása'); assert.equal(w.commands.length, n0 + 1); assert.deepEqual(w.player!.us!.eff.map((x) => Math.round(x * 100)), [10, 70, 10, 10]); page(a, 'munkarend');
  // elutasítások nyom nélkül
  refused(a, { c: 'withdraw' }, /Nincs futó jelöltség/); refused(a, { c: 'stance', dom: 0, to: 0.2 }, /kormányzó/); refused(a, { c: 'found', name: realNames()[0] }, /valós/); refused(a, { c: 'choose', opt: 'yes' }, /Nincs ilyen/); refused(a, { c: 'run', of: 'VP' }, /[Aa]lelnök/); assert.match(page(a), /Nincs futó jelöltség/, 'a lehetetlen lépés az okával szerepel');
  // áramlat: a felület csak elérhetőt kínál
  const S = US.partySheet(w, P)!, other = S.currents.find((c) => c.end === undefined && c.n !== pv().card.cu)!; if (dry(w, { c: 'current', cu: other.id }) === null) { assert.equal(a.us({ c: 'current', cu: other.id }), null); assert.equal(pv().card.cu, other.n); page(a, 'áramlat'); }
  // két és fél év a kérdések megválaszolásával; közben magasabb tisztségért indul, amikor nyitva áll a nevezés, visszalép, majd újra próbálkozik
  let ran = 0, left = 0, election = 0; const no = new Set<string>(); for (let m = 0; m < 50; m++) {
    live(a, 30, kinds, (x) => (x.k === 'run' ? 'yes' : x.opts[m % x.opts.length].k)); const c = pv().card, row = runRows(w).find((r) => r.ok && (r.of.startsWith('H:') || r.of === 'P' || r.lv === 'F') && !no.has(r.of));
    if (row && !w.player!.us!.race && left === 0) { const e = a.us({ c: 'run', of: row.of }); assert.equal(e, null, `a felület ajánlotta: ${row.of}`); ran++; assert.match(page(a, 'jelölt'), /A versenyem|elnökjelölési küzdelmem/); if (dry(w, { c: 'withdraw' }) === null) { assert.equal(a.us({ c: 'withdraw' }), null); left++; no.add(row.of); page(a, 'visszalépés'); } }
    else if (row && !w.player!.us!.race) { assert.equal(a.us({ c: 'run', of: row.of }), null); ran++; page(a, 'második jelöltség'); no.add(row.of); }
    if (w.player!.us!.race) { page(a, 'verseny'); election++; } void c; if (m % 10 === 0) ok(w);
  }
  assert.ok(ran >= 1 && left >= 1, `indulás ${ran}, visszalépés ${left}`); assert.ok(election > 0); assert.ok(kinds.size >= 1, 'négy év alatt egyetlen kérdés sem érkezett');
  // visszavonulás: kétlépéses megerősítés; utána indulással visszatérhet
  if (dry(w, { c: 'retire' }) === null) { a.ui['o.me.a.ret'] = true; click(a, 'Visszavonulok'); assert.ok(pv().card.out === undefined, 'az első gomb még nem küld parancsot'); page(a, 'megerősítés'); click(a, 'Igen, visszavonulok'); assert.ok(pv().card.out !== undefined); const t = page(a, 'visszavonult'); assert.match(t, /Visszavonult/); assert.match(t, /Új szereplő létrehozása/); ok(w); refused(a, { c: 'sponsor', dom: 0, dir: 1 }, /visszavonult/);
    /* visszatérés: legfeljebb két évig vár az első nyitott nevezésre */ let row = runRows(w).find((r) => r.ok); for (let i = 0; i < 24 && !row && !w.player!.us!.end; i++) { for (let k = 0; k < 30; k++) tick(w); row = runRows(w).find((r) => r.ok); } if (row) { a.ui['o.me.a.run'] = true; click(a, 'Indulok'); assert.equal(pv().card.out, undefined, 'az újabb indulással a pálya folytatódik'); page(a, 'visszatért'); ok(w); } }
});
test('a kérdések többi fajtája: kitalált kormányzó és elnök átvételével kinevezés, aláírás és költségvetés is a kérdés adataiból jelenik meg', () => {
  const kinds = new Set<string>(), takeOver = (w: World, of: string): AppT | null => { const b = US.officeBrief(w.us!, of); if (!b || b.h.tag !== 'kitalált') return null; const c = US.personCard(w, b.h.id)!, a = app(w), e = a.us({ c: 'start', lv: 'S', as: 'seat', st: c.st, party: (c.bg ?? c.p).id, name: 'x', sx: 0, b: 1980, pid: b.h.id }); return e === null ? a : null; };
  /* a kitalált elnök kormányt alakít és törvények elé kerül; ha az elnök ebben a világban nem vehető át, a próba ezt jelzi */
  const p = takeOver(copy(later), 'P'); assert.ok(p, 'két év után kitalált, átvehető elnök kell'); let seen = 0; live(p, 420, kinds, (x) => { seen++; return x.opts[seen % x.opts.length].k; });
  const pr = page(p, 'elnök'); assert.match(pr, /Napirendi cél kitűzése/); ok(p.w!);
  /* kormányzó: az első átvehető kitalált kormányzó; költségvetési kérdés ott várható, ahol a tartalék alacsony, ezért a legkisebb tartalékú tagállamokat nézi előbb */
  const G = US.stateList(later).filter((s) => s.k === 'state').map((s) => ({ s, r: US.stateSheet(later, s.st)!.budget.rows.find((x) => /tartalék/.test(x.hu))?.x.v ?? 1 })).sort((x, y) => x.r - y.r); let done = 0;
  for (const { s } of G) { if (done >= 4 && kinds.has('budget') && kinds.has('sign')) break; if (done >= 12) break; const g = takeOver(copy(later), `G:${s.id}`); if (!g) continue; done++; live(g, 200, kinds, (x) => x.opts[done % x.opts.length].k); page(g, 'kormányzó ' + s.hu); }
  for (const k of ['sign', 'nom']) assert.ok(kinds.has(k), `nem fordult elő: ${k} (${[...kinds].join()})`); assert.ok(done > 0); console.log('kérdésfajták:', [...kinds].sort().join(', '));
});
test('megállás: új kérdésnél a kérdés címével áll meg, a beállítással kikapcsolható; a megválaszolatlan kérdés alapértelmezése a naplóba kerül', () => {
  const start = (): AppT => { const a = app(copy(later)), w = a.w!; const row = US.stateList(w).filter((s) => s.k === 'state').map((s) => ({ s, b: US.officeBrief(w.us!, `G:${s.id}`)! })).find((x) => x.b?.h.tag === 'kitalált' && dry(w, { c: 'start', lv: 'S', as: 'seat', st: US.personCard(w, x.b.h.id)!.st, party: x.b.p.id, name: 'x', sx: 0, b: 1980, pid: x.b.h.id }) === null)!; assert.ok(row, 'kell egy átvehető kitalált kormányzó'); assert.equal(a.us({ c: 'start', lv: 'S', as: 'seat', st: row.s.st, party: row.b.p.id, name: 'x', sx: 0, b: 1980, pid: row.b.h.id }), null); return a; };
  const go = (a: AppT, days: number): void => { const end = a.w!.day + days, S = a as unknown as { sim(dt: number, now: number): void }; a.setSpeed(5); for (let i = 0; i < 4000 && a.speed && a.w!.day < end; i++) S.sim(0.1, performance.now()); };
  const a = start(); a.settings.stops = { ...a.settings.stops, decision: true, election: false }; go(a, 700); assert.equal(a.paused?.why, 'decision'); const x = US.playerView(a.w!)!.pend.find((q) => q.d === a.w!.day)!; assert.ok(x); const box = usPause(a.w!, 'decision', a.w!.day); assert.equal(box.title, say(a.w!, x.t)); assert.equal(box.me, 1); assert.ok(box.body.includes(say(a.w!, x.opts.find((o) => o.k === x.def)!.hu))); assert.ok(!BAD.test(box.title + box.body + box.brief!.title + box.brief!.body));
  const b = start(); b.settings.stops = { ...b.settings.stops, decision: false, election: false }; go(b, 700); assert.equal(b.paused, null); assert.ok(b.w!.day >= later.day + 700); assert.ok(US.playerView(b.w!)!.log.some((q) => /^Határidő után, a játékos döntése nélkül zárult/.test(q.t))); assert.match(page(b, 'napló'), /A pálya naplója/);
  /* futó óra mellett a lépések listája zárva van, mert a válasz naponta változhat */ b.setSpeed(2); assert.match(page(b, 'fut'), /Az óra megállítása/); assert.ok(!/Pártalapítás/.test(page(b, 'fut')));
});
test('megállás a szövetségi választás napján: a játékos saját versenyének eredménye áll elöl, és a doboz a saját pályára vezet', () => {
  /* a helyzetet a próba állítja elő: a játékos a 2028-as képviselőházi választás egyik jelöltje, akit a motor az általános választásig juttat; ezt az első olyan körzetben keresi, ahol a pártnak nincs másik jelöltje */
  const a = app(copy(day0)), w = a.w!, st = US.stateList(w).find((s) => s.hu === 'Ohio')!.st, P = US.overview(w).top[1].id, o = optionsIn(w, st).find((x) => x.k === 'seat' && seatFits(w, x, P))!; assert.equal(a.us({ c: 'start', lv: 'S', as: 'seat', of: o.of, st, party: P, name: 'Próba Anna Liza', sx: 1, b: 1985 }), null); while (w.day < US.cycles(w).sim.length || ymd(w.day).y < 2028) tick(w);
  const row = runRows(w).find((r) => r.ok && /^(H|S):/.test(r.of)); assert.ok(row); assert.equal(a.us({ c: 'run', of: row.of }), null); for (;;) { const p = tick(w), r = US.playerView(w)!.race; if (p === 'election') { const u = usPause(w, 'election', w.day), c = r?.day === w.day ? r.c.find((x) => x.h.me) : undefined; if (c?.g?.v != null) { assert.match(u.body, /^A te versenyed \(/); assert.equal(u.me, 1); } else assert.ok(!/A te versenyed/.test(u.body)); assert.ok(!BAD.test(u.body)); assert.ok(u.y); break; } }
});
test('nevezési határidő: a nézet számítása megegyezik a motor válaszával', () => {
  const a = app(copy(later)), w = a.w!, st = US.stateList(w).find((s) => s.hu === 'Ohio')!.st, seat = optionsIn(w, st).find((o) => o.k === 'seat')!, P = seat.p ?? US.overview(w).top[0].id; assert.equal(a.us({ c: 'start', lv: 'L', as: 'seat', of: seat.of, st, party: P, name: 'Próba Anna Liza', sx: 1, b: 1985 }), null);
  const L = US.electiveOffices(w, st).filter((of) => of !== 'P'); assert.ok(L.length > 50); let shut = 0, open = 0; const o = w.day; for (let i = 0; i < 16; i++) { for (let k = 0; k < 29; k++) tick(w); US.refresh(w); if (!US.playerView(w) || US.playerView(w)!.card.of === '') { /* a tisztség elvesztése a nevezést nem érinti */ } for (const of of L) { const F = US.filing(w, of), r = canRun(w, of); if (!F) continue; if (r.ok) { open++; assert.ok(w.day <= F.until, `${of}: nyitott, de a határidő ${F.until} már elmúlt (${w.day})`); } else if (/nevezési határidő lejárt/.test(r.why)) { shut++; assert.ok(w.day > F.until, `${of}: lejárt, de a határidő ${F.until} (${w.day})`); } } } assert.ok(open > 0 && shut > 0, `nyitott ${open}, lejárt ${shut}, napok ${w.day - o}`);
});
test('munkamegosztás: a négy egész százalék összege mindig 100, a többi csúszka az arányát őrzi', () => {
  let e = [25, 25, 25, 25]; for (const [i, v] of [[0, 60], [1, 100], [2, 35], [3, 0], [0, 7], [1, -5], [2, 140], [3, 50]] as const) { e = rebalance(e, i, v); assert.equal(e.reduce((a, b) => a + b, 0), 100); assert.equal(e[i], Math.max(0, Math.min(100, v))); assert.ok(e.every((x) => x >= 0 && Number.isInteger(x))); } assert.deepEqual(rebalance([40, 20, 20, 20], 0, 70), [70, 10, 10, 10]); assert.deepEqual(percents([0.333, 0.333, 0.334, 0]).reduce((a, b) => a + b, 0), 100);
});
test('a motor szövegeinek igazítása és a tisztségek területe', () => {
  const w = day0; assert.equal(say(w, 'a várható különbség a(z) R javára'), 'a várható különbség az R javára'); assert.equal(say(w, 'a(z) D javára, a(z) Ohio'), 'a D javára, az Ohio'); const t = say(w, 'Kormánytag jelölése: kormánytag (DOS)'); assert.ok(!/DOS/.test(t), t); assert.equal(unitOfOffice('H:TX-7'), 'cd:TX-7'); assert.equal(unitOfOffice('CC:5-0'), 'pl:5'); assert.equal(unitOfOffice('P'), 'us'); for (const k of ['H:TX-7', 'CC:5-0', 'CB:205-1', 'SB:9-0', 'G:OH']) assert.ok(US.unitRef(w, unitOfOffice(k)), k); assert.ok(optionsIn(w, 43).some(isOpen));
});
