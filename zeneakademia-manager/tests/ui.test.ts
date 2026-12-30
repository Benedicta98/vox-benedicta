/** A felület képernyői tiszta függvények: böngésző nélkül is felépíthetők. A teszt minden képernyőt és részletlapot felépít több világban és szerepben. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { App, type Screen } from '../src/ui/app.ts';
import { shell } from '../src/ui/shell.ts';
import { newWorld } from '../src/sim/newgame.ts';
import { tick } from '../src/sim/tick.ts';
import type { Child } from '../src/ui/kit.ts';
import type { NewGame } from '../src/sim/newgame.ts';
import { exec } from '../src/sim/player.ts';

const SCREENS: Screen[] = ['overview', 'depts', 'teachers', 'students', 'senate', 'cur', 'arts', 'fin', 'infra', 'intl', 'map', 'archive', 'career', 'sandbox', 'saves', 'settings'];
const TABS: [string, string[]][] = [['t-tab', ['list', 'schools']], ['c-tab', ['cur', 'adm', 'met']], ['i-tab', ['rank', 'part', 'ctry']], ['a-tab', ['chron', 'doc', 'world', 'data']], ['m-scope', ['world', 'inst']]];
/** a felépített fa szövege: ebből látszik, hogy a képernyő nem üres, és nincs benne „undefined” vagy „NaN” */
const text = (c: Child, out: string[] = []): string[] => { if (c === null || c === undefined || c === false) return out; if (Array.isArray(c)) { for (const x of c) text(x, out); return out; } if (typeof c === 'object') { for (const x of c.c) text(x, out); return out; } out.push(String(c)); return out; };
function tour(o: NewGame, days: number): void {
  const a = new App(null, () => {}); a.m = newWorld(o); for (let d = 0; d < days; d++) tick(a.m);
  const look = (what: string): void => { const t = text(shell(a)).join(' '); assert.ok(t.length > 200, `${what}: üres képernyő`); assert.ok(!/undefined|NaN|\[object/.test(t), `${what}: hibás szöveg: ${(t.match(/.{30}(undefined|NaN|\[object).{30}/) ?? [''])[0]}`); };
  for (const view of [a.m.focus, 'mdw']) { if (!a.m.insts[view] || a.m.insts[view].founded > o.year!) continue; a.view = view;
    for (const s of SCREENS) { a.screen = s; look(`${o.year} ${o.role ?? 'observer'} ${view} ${s}`); }
    for (const [k, vals] of TABS) for (const v of vals) { a.ui[k] = v; a.screen = k === 't-tab' ? 'teachers' : k === 'c-tab' ? 'cur' : k === 'i-tab' ? 'intl' : k === 'a-tab' ? 'archive' : 'map'; look(`${o.year} ${view} ${k}=${v}`); }
    // a „Dokumentált előzmények” öt allapja (a kutatási réteg forrásolt adatai)
    a.screen = 'archive'; a.ui['a-tab'] = 'doc'; for (const v of ['lead', 'org', 'edu', 'hist', 'prof', 'src']) { a.ui['d-tab'] = v; look(`${o.year} ${view} d-tab=${v}`); } a.ui['d-tab'] = 'lead';
  }
  const i = a.i, T = i.teachers.map((id) => a.m!.people[id]), real = T.find((t) => t.q), gen = T.find((t) => !t.q), stu = a.m.people[i.students[0]], alum = Object.values(a.m.people).find((p) => p.kind === 'alum');
  for (const p of [real, gen, stu, alum, a.m.people[i.rector ?? '']]) if (p) { a.sheets = [{ k: 'person', id: p.id }]; look(`személyi lap: ${p.name}`); }
  a.sheets = [{ k: 'dept', id: i.depts[0].id }]; look('tanszéki lap'); a.sheets = [{ k: 'method', id: 'master' }]; look('módszerlap'); const pr = i.proposals[i.proposals.length - 1]; if (pr) { a.sheets = [{ k: 'prop', id: pr.id }]; look('javaslatlap'); }
}
test('minden képernyő felépül megfigyelőként, egy év szimuláció után (2026)', () => tour({ seed: 'ui', year: 2026 }, 420));
test('minden képernyő felépül történelmi kezdőévben (1925) és a kezdőnapon (1875)', () => { tour({ seed: 'ui', year: 1925 }, 200); tour({ seed: 'ui', year: 1875 }, 0); });
test('minden képernyő felépül hallgatóként és rektorként', () => { tour({ seed: 'ui', year: 2026, role: 'student', name: 'Teszt Tímea', major: 'violin' }, 60); tour({ seed: 'ui', year: 2013, role: 'rector', name: 'Teszt Tamás', major: 'piano' }, 60); });
test('a kezdőképernyő felépül, és valós személy lapján külön szerepel a dokumentált és a szimulált rész', () => {
  const a = new App(null, () => {}); assert.ok(text(shell(a)).join(' ').includes('Zeneakadémia Manager'));
  a.m = newWorld({ seed: 'ui', year: 2026 }); const rec = a.m.insts.lfze.teachers.map((id) => a.m!.people[id]).find((p) => p.q)!; assert.ok(rec.q); a.sheets = [{ k: 'person', id: rec.id }]; const t = text(shell(a)).join(' ');
  for (const need of ['Dokumentált pálya', 'A szimulációban', 'Játékértékek (modell)', 'forrás', 'dokumentált valós személy']) assert.ok(t.includes(need), need);
  assert.ok(!t.includes('Szakmai ambíció'), 'valós személy lapján nincs jellemvonás');
  const gen = Object.values(a.m.people).find((p) => !p.q && p.kind === 'teacher')!; a.sheets = [{ k: 'person', id: gen.id }]; const g = text(shell(a)).join(' ');
  assert.ok(g.includes('generált szereplő') && g.includes('Szakmai ambíció') && !g.includes('Dokumentált pálya'));
});
test('a Homokozó képernyő és a megfigyelő-kapcsoló felülete: szabályos játékban ágat kínál, homokozóban minden füle felépül', () => {
  const look = (a: App): string => { const t = text(shell(a)).join(' '); assert.ok(t.length > 200); assert.ok(!/undefined|NaN|\[object/.test(t), (t.match(/.{30}(undefined|NaN|\[object).{30}/) ?? [''])[0]); return t; };
  // szabályos játék: a képernyő ágat kínál, beavatkozó elem nincs rajta
  const a = new App(null, () => {}); a.m = newWorld({ seed: 'uh', year: 2026, role: 'teacher' }); a.screen = 'sandbox'; let t = look(a);
  assert.ok(t.includes('Homokozó-ágat nyitok a mostani állapotból') && !t.includes('Közvetlen szerkesztés')); assert.equal(a.direct, false); a.setDirect(true); assert.equal(a.direct, false, 'szabályos játékban nincs közvetlen szerkesztés');
  // megfigyelő mód karakterrel: a felület megfigyelőként viselkedik, és kínálja a visszatérést
  a.screen = 'career'; assert.ok(look(a).includes('Megfigyelő módba váltok')); a.observe(true); assert.equal(a.me, undefined); assert.ok(a.char); assert.equal(a.free, true); assert.equal(a.member, false);
  t = look(a); assert.ok(t.includes('Vissza a karakteremhez') && t.includes('a karakteredet a gép viszi')); a.observe(false); assert.ok(a.me); assert.equal(a.free, false);
  // karakter nélkül: belépés a játékba, generált szereplő átvehető, valós személy nem
  exec(a.m, { k: 'release' }); t = look(a); assert.ok(t.includes('Belépés a játékba') && t.includes('Belépek:'));
  const T = a.i.teachers.map((id) => a.m!.people[id]), real = T.find((p) => p.q)!, gen = T.find((p) => !p.q)!;
  a.screen = 'overview'; a.sheets = [{ k: 'person', id: gen.id }]; assert.ok(look(a).includes('Ezzel a szereplővel játszom')); a.sheets = [{ k: 'person', id: real.id }]; assert.ok(!look(a).includes('Ezzel a szereplővel játszom')); a.sheets = [];
  a.join({ k: 'join', inst: 'lfze', role: 'dean', name: 'Teszt Dóra', sex: 1, major: 'piano' }); assert.equal(a.m.people[a.m.player?.id ?? '']?.name, 'Teszt Dóra'); assert.equal(a.m.mode, 'play'); assert.equal(a.screen, 'career'); look(a);
  // homokozó: minden fül, két intézményben, megfigyelőként és karakterrel
  for (const role of ['observer', 'rector'] as const) {
    const b = new App(null, () => {}); b.m = newWorld({ seed: 'uh', year: 2026, sandbox: true, role }); b.directOn = role === 'observer'; for (let d = 0; d < 45; d++) tick(b.m);
    for (const view of ['lfze', 'juil']) { b.view = view; b.screen = 'sandbox'; for (const tab of ['inst', 'fin', 'lead', 'staff', 'ev', 'ctx']) { b.ui['sb-tab'] = tab; const x = look(b); assert.ok(x.includes('Beavatkozások a krónikában'), tab); } }
    b.view = 'lfze'; b.ui['sb-tab'] = 'staff'; b.ui['sb-q'] = 'jacobs'; assert.ok(look(b).includes('Paul Jacobs'));
    if (role === 'observer') { assert.equal(b.direct, true); assert.equal(b.member, true); b.screen = 'cur'; assert.ok(look(b).includes('Homokozó – közvetlen szerkesztés')); b.propose('lesson', { v: 60 }); assert.equal(b.m.insts.lfze.pol.lesson, 60); b.setDirect(false); assert.equal(b.member, false); }
    const j = Object.values(b.m.people).find((p) => p.name === 'Paul Jacobs')!; b.sheets = [{ k: 'person', id: j.id }]; const x = look(b); assert.ok(x.includes('Áthívom ide') && x.includes('a homokozóban sem írhatók át'));
  }
  // a kezdőképernyőn választható a játékmód
  const s = new App(null, () => {}); assert.ok(text(shell(s)).join(' ').includes('Játékmód')); s.set('st-sb', true); assert.ok(text(shell(s)).join(' ').includes('Minden beavatkozás „Homokozó:” jelzéssel kerül a krónikába'));
});
