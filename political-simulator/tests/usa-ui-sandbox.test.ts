/**
 * Az amerikai képernyő „Homokozó” füle: minden parancscsalád egyszer a valódi úton (gombnyomás → `App.us`), a maradandó jelölés a fejlécben és az Adatok fülön, a letiltott vezérlők a valós, a meg nem nevezett és a játékos által betöltött
 * helyeken a motor indoklásával, a szabályok tartománya a motor válaszával összevetve, a fül hiánya más módban. A próbák a helyzetet (kitalált betöltő, szerkeszthető szabály, indítható felvétel) a világban keresik meg, nem a magtól várják.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import type { App as AppT } from '../src/app/app.ts';
import type { World } from '../src/world/types.ts';
import type { Child, V } from '../src/ui/vdom.ts';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { validate } from '../src/usa/index.ts';
import { setStrict } from '../src/usa/guard.ts';
import { realNames } from '../src/usa/data.ts';
import { SB_EVENTS } from '../src/usa/sandbox.ts';
import * as US from '../src/usa/view.ts';
import { dry, optionsIn, ruleForm, ruleValue, seatFits, shield } from '../src/ui/s-usa-cmd.ts';
// a böngészős csomagoló képként és betűként kezelt fájljai itt üres modulok
registerHooks({ load: (url, ctx, next) => (/\.(png|webp|woff2|css)$/.test(url) ? { format: 'module', source: 'export default ""', shortCircuit: true } : next(url, ctx)) });
const { App } = await import('../src/app/app.ts');
const { usa, usTab } = await import('../src/ui/s-usa.ts');
const { usTabs } = await import('../src/ui/s-usa-kit.ts');
setStrict(true);

const copy = (w: World): World => JSON.parse(JSON.stringify(w)) as World;
const flat = (c: Child, out: (V | string)[] = []): (V | string)[] => { if (Array.isArray(c)) for (const x of c) flat(x, out); else if (c !== null && c !== undefined && c !== false) out.push(typeof c === 'object' ? c : String(c)); return out; };
const text = (c: Child): string => flat(c).map((x) => (typeof x === 'string' ? x : text(x.c))).join(' ').replace(/\s+/g, ' ');
const all = (c: Child, f: (v: V) => boolean, out: V[] = []): V[] => { for (const x of flat(c)) if (typeof x !== 'string') { if (f(x)) out.push(x); all(x.c, f, out); } return out; };
const app = (w: World): AppT => { const a = new App(); a.stage = { reset: () => {}, quality: 'off', place: 'globe', globe: null, go: async () => {} } as unknown as AppT['stage']; a.settings.autosave = 0; a.w = w; a.screen = 'usa'; return a; };
const BAD = /undefined|NaN|\[object|(?<!\p{L})null(?!\p{L})|\{[a-z]\d\}|a\(z\)|\bUSA-[\dA-Zu]|\b(cty|pl|sd|st|cd|su|sl):\w|\b[A-Z]{1,2}:[A-Z]{2}/u;
const body = (a: AppT, tab = 'sbx'): { v: Child; t: string } => { a.ui['tab.usa'] = tab; const p = usa(a), v = [p.sub, p.tabs, p.body], t = text(v); assert.ok(!BAD.test(t), new RegExp(`.{0,70}(${BAD.source}).{0,40}`, 'u').exec(t)?.[0]); return { v, t }; };
const buttons = (a: AppT, label: string): V[] => all(body(a).v, (x) => x.t === 'button' && text(x).trim() === label);
/** Gombnyomás a homokozó egy részén; sikeres parancsot vár: pontosan egy új parancs, ép állapot, megjelölt világ. */
function press(a: AppT, part: string, ui: Record<string, unknown>, label: string): void { Object.assign(a.ui, { 'sb.sec': part, ...ui }); const b = buttons(a, label).find((x) => !x.p.disabled); assert.ok(b, `${part}: nincs használható gomb: ${label}; ${body(a).t.slice(0, 900)}`); const n = a.w!.commands.length; (b.p.onclick as (e: unknown) => void)({ stopPropagation() {} }); assert.equal(a.w!.commands.length, n + 1, `${part}: ${a.toasts.at(-1)?.text}`); assert.equal(a.w!.us!.sb, 1); assert.deepEqual(validate(a.w!), []); body(a); }
const day0 = newGame({ seed: 'homok-ui', mode: 'sandbox', country: 'USA', us: true });
/** Három év múlva a választott helyek többségét kitalált személyek töltik be. */
const later = ((): World => { const w = copy(day0); while (w.day < day0.day + 1100) tick(w); return w; })();

test('a fül homokozó módban látszik (háttérmodellel is), más módban nem; kezdetben nincs jelölés', () => {
  const ids = (w: World): string[] => usTabs(w).map((t) => t.id); assert.ok(ids(day0).includes('sbx') && ids(day0).includes('me')); assert.equal(usTab(app(day0), day0).id, 'sbx'); for (const mode of ['real', 'alt', 'observer'] as const) assert.ok(!ids({ ...day0, mode }).includes('sbx'), mode); const bg = { ...day0, focus: 'HUN' }; assert.ok(ids(bg).includes('sbx') && !ids(bg).includes('me')); assert.equal(usTab(app(bg), bg).id, 'map');
  const a = app(copy(day0)); assert.ok(!/Homokozóban módosított világ/.test(text(usa(a).sub))); assert.ok(!/Homokozóban módosított világ/.test(body(a, 'data').t)); a.w!.mode = 'real'; a.ui['usa.party'] = US.overview(a.w!).top[0].id; assert.ok(!/Szerkesztés a homokozóban/.test(body(a, 'party').t)); a.w!.mode = 'sandbox'; assert.match(body(a, 'party').t, /Szerkesztés a homokozóban/);
});
test('minden rész minden választéka hibátlan szöveggel készül el', () => {
  for (const w of [day0, later]) { const a = app(copy(w)); for (const part of ['rule', 'seat', 'party', 'mood', 'eco', 'adm']) { a.ui['sb.sec'] = part; assert.ok(body(a).t.length > 200, part); } a.ui['sb.sec'] = 'ev'; for (const k of Object.keys(SB_EVENTS)) { a.ui['sb.x.k'] = k; body(a); } a.ui['sb.sec'] = 'seat'; for (const k of ['S', 'H', 'G', 'C', 'J', 'M', 'SL', 'CC']) { a.ui['sb.o.k'] = k; a.ui['sb.o.st'] = k === 'C' ? '' : '43'; body(a); }
    a.ui['sb.sec'] = 'rule'; for (const sc of [-1, 43]) for (const r of US.ruleList(a.w!, sc)) { a.ui['sb.r.sc'] = sc; a.ui['sb.r.k'] = r.k; body(a); } }
});
test('minden parancscsalád egyszer, gombnyomással; a jelölés a fejlécben és az Adatok fülön marad', () => {
  const a = app(copy(later)), w = a.w!, [D, R] = US.overview(w).top.map((t) => t.id);
  /* szabály: az első szerkeszthető felsorolt vagy igen/nem szövetségi szabály másik értéke */
  const r = US.ruleList(w, -1).find((x) => { const e = ruleForm(w, -1, x); return !e.why && (e.opts?.length ?? 0) > 1 && e.opts!.some(([k]) => k !== String(x.raw) && dry(w, { c: 'sb-rule', scope: -1, key: x.k, v: (ruleValue(e, k) as { v: string }).v }) === null); })!, e = ruleForm(w, -1, r), to = e.opts!.find(([k]) => k !== String(r.raw) && dry(w, { c: 'sb-rule', scope: -1, key: r.k, v: (ruleValue(e, k) as { v: string }).v }) === null)![0]; press(a, 'rule', { 'sb.r.sc': -1, 'sb.r.k': r.k, 'sb.r.v': to }, 'Szabály átírása'); assert.equal(String(US.ruleList(w, -1).find((x) => x.k === r.k)!.raw), to);
  assert.match(text(usa(a).sub), /Homokozóban módosított világ/); assert.match(body(a, 'data').t, /Homokozóban módosított világ/); assert.match(body(a, 'map').t, /Homokozóban módosított világ/);
  /* kitalált képviselő helye */ const of = US.officials(w, { k: 'H', n: 500 }).rows.find((x) => x.h.tag === 'kitalált' && !x.h.me)!; assert.equal(shield(w, of), null); const other = of.p.id === D ? R : D; press(a, 'seat', { 'sb.s.of': of.of, 'sb.s.p': other, 'sb.s.pid': '' }, 'A személy tisztségbe ültetése'); tick(w); assert.equal(US.officeBrief(w.us!, of.of)!.p.id, other); assert.equal(US.officeBrief(w.us!, of.of)!.h.tag, 'kitalált');
  const P = US.partySheet(w, D)!, pos = P.pos.map((x) => Math.max(0, Math.round((x.x.v! - 0.05) * 100) / 100)); press(a, 'party', { 'sb.p.id': D, 'sb.p.pos': pos, 'sb.p.org': Math.min(1, P.row.org.v! + 0.1) }, 'A párt módosítása'); assert.equal(a.ui['sb.p.pos'], undefined, 'a vázlat siker után törlődik'); const C = P.currents.filter((c) => c.end === undefined); press(a, 'party', { 'sb.p.cu': C[1].id, 'sb.c.w': C[1].wb.v! > 0.4 ? 0.3 : 0.5, 'sb.c.m': 0.5 }, 'Az áramlat módosítása');
  a.ui['sb.f.n'] = realNames()[0] + ' Párt'; a.ui['sb.sec'] = 'party'; assert.ok(buttons(a, 'A párt megalapítása')[0].p.disabled, 'valós személy nevével a gomb tiltott'); press(a, 'party', { 'sb.f.n': 'Folyóvidéki Összefogás', 'sb.f.pos': [0.4, 0.5, 0.5, 0.5] }, 'A párt megalapítása'); assert.ok(US.parties(w).some((p) => p.p.n === 'Folyóvidéki Összefogás'));
  press(a, 'mood', { 'sb.e.p': R, 'sb.e.x': 0.3 }, 'A hangulat eltolása'); press(a, 'mood', { 'sb.l.st': 43, 'sb.l.p': D, 'sb.l.x': 0.4 }, 'A pártállás eltolása'); const ap = US.overview(w).approval.v!; press(a, 'mood', { 'sb.a.x': ap > 50 ? -15 : 15 }, 'A megítélés eltolása'); press(a, 'eco', { 'sb.g.unemp': 9.5 }, 'A gazdaság átírása'); assert.equal(w.countries.USA.eco.unemp, 0.095);
  const u = US.stateList(w).find((s) => s.k !== 'state' && dry(w, { c: 'sb-admit', st: s.st }) === null); assert.ok(u, 'egyik egység felvétele sem kezdeményezhető'); press(a, 'adm', {}, 'Kezdeményezés'); assert.ok(US.institutions(w).admissions.length > 0);
  const log = US.logView(w, { src: 'user', n: 50 }); assert.ok(log.total >= 10, String(log.total)); assert.match(body(a, 'log').t, /a játékos beavatkozása/); for (let i = 0; i < 60; i++) tick(w); US.refresh(w); assert.deepEqual(validate(w), []); assert.match(text(usa(a).sub), /Homokozóban módosított világ/);
});
test('események: amelyik most kiváltható, az gombbal lefut; amelyik nem, annál a gomb tiltott, és a motor oka olvasható', () => {
  let ran = 0; for (const k of Object.keys(SB_EVENTS)) { const a = app(copy(later)), w = a.w!; a.ui['sb.sec'] = 'ev'; a.ui['sb.x.k'] = k;
    if (k === 'vacancy' || k === 'recall') { const kind = k === 'recall' ? 'M' : 'H', L = US.officials(w, { k: kind, n: 5000 }).rows.filter((x) => x.h.tag === 'kitalált' && !x.h.me), x = L.find((y) => dry(w, { c: 'sb-event', k, of: y.of }) === null); assert.ok(x || L.length === 0 || k === 'recall', k); if (!x) continue; a.ui['sb.x.of'] = x.of; }
    if (k === 'redraw') { const st = US.stateList(w).find((s) => s.k === 'state' && dry(w, { c: 'sb-event', k, st: s.st, sub: 'cd' }) === null); if (st) { a.ui['sb.x.st'] = st.st; a.ui['sb.x.s'] = 'cd'; } }
    const b = buttons(a, 'Esemény kiváltása')[0]; assert.ok(b, k); if (b.p.disabled) { assert.ok(all(body(a).v, (x) => String(x.p.class) === 'uerr').length > 0, `${k}: nincs ok`); continue; } press(a, 'ev', {}, 'Esemény kiváltása'); ran++; }
  assert.ok(ran >= 5, `csak ${ran} esemény futott le`);
});
test('védett helyek: a valós, a meg nem nevezett és a játékos által betöltött hely nem választható, a motor indoklásával', () => {
  const a = app(copy(day0)), w = a.w!; a.ui['sb.sec'] = 'seat'; a.ui['sb.o.k'] = 'S'; const rows = US.officials(w, { k: 'S', n: 15 }).rows; assert.ok(rows.some((r) => r.h.tag === 'valós')); const B = buttons(a, 'Kiválasztás'); assert.equal(B.length, rows.length); rows.forEach((r, i) => assert.equal(!!B[i].p.disabled, r.h.tag !== 'kitalált' && !!r.h.id, r.title)); assert.match(body(a).t, /valós személyt a homokozó nem érinthet/);
  const real = rows.find((r) => r.h.tag === 'valós')!; a.ui['sb.s.of'] = real.of; assert.ok(buttons(a, 'A személy tisztségbe ültetése')[0].p.disabled, 'kívülről előre kiválasztott valós betöltőnél is tiltott'); const was = JSON.stringify(w); assert.match(a.us({ c: 'sb-seat', of: real.of, party: US.overview(w).top[0].id })!, /valós személy/); assert.equal(JSON.stringify(w), was);
  a.ui['usa.person'] = real.h.id; a.ui['sb.s.of'] = ''; assert.ok(!/Szerkesztés a homokozóban/.test(body(a, 'ppl').t), 'valós személy lapján nincs szerkesztő hivatkozás');
  const unk = US.officials(w, { k: 'SL', st: 43, n: 15 }).rows.find((r) => r.h.id && !r.h.tag)!; assert.match(shield(w, unk)!, /nem nevezi meg/);
  const st = 43, P = US.overview(w).top[1].id, o = optionsIn(w, st).find((x) => x.k === 'seat' && seatFits(w, x, P))!; assert.equal(a.us({ c: 'start', lv: 'L', as: 'seat', of: o.of, st, party: P, name: 'Próba Anna Liza', sx: 1, b: 1985 }), null); const mine = US.officeBrief(w.us!, o.of)!; assert.equal(mine.h.me, 1); assert.match(shield(w, mine)!, /játékos/);
});
test('szabályok: a kiírt tartomány két széle érvényes, a rajtuk túli érték nem; a szerkezeti és a kódolt szabály le van tiltva', () => {
  const w = copy(day0); let n = 0, locked = 0; for (const sc of [-1, 43]) for (const r of US.ruleList(w, sc)) { const e = ruleForm(w, sc, r); if (e.why) { locked++; continue; } assert.notEqual(e.t, 'x', r.k); assert.ok(!('bad' in ruleValue(e, String(r.raw))) || e.t !== 'n', `${r.k}: a mostani érték kívül esik: ${r.raw}`);
    if (e.t === 'n' && e.hi !== undefined) { for (const v of [e.lo!, e.hi]) { const x = dry(w, { c: 'sb-rule', scope: sc, key: r.k, v }); assert.ok(x === null || /már most is ez|nem hajtható végre|hibás állapot/.test(x), `${r.k} = ${v}: ${x}`); n++; } for (const v of [e.lo! - 1, e.hi + 1]) { assert.ok('bad' in ruleValue(e, String(v)), r.k); const x = dry(w, { c: 'sb-rule', scope: sc, key: r.k, v }); assert.ok(x && /Érvénytelen|legalább|legfeljebb/.test(x), `${r.k} = ${v}: ${x}`); } } }
  assert.ok(n > 4 && locked > 3, `${n}, ${locked}`); assert.deepEqual(ruleValue({ t: 'n', lo: 0 }, '0,5'), { v: 0.5 }); assert.ok('bad' in ruleValue({ t: 'n', lo: 0, int: 1 }, '1,5')); assert.ok('bad' in ruleValue({ t: 'd' }, '13-01'));
});
