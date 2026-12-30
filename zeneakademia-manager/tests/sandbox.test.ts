/**
 * Homokozó mód és a megfigyelő mód ki- és bekapcsolása.
 * A homokozó a szabályos utat megkerülő beavatkozásokat engedi; ezek kívül esnek a szabályos játékon, a krónika külön jelzi őket,
 * és valós személy dokumentált álláspontjához, szakmai profiljához, jellem- és képességértékeihez a homokozó sem nyúl.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newWorld } from '../src/sim/newgame.ts';
import { exec, me, roleOf } from '../src/sim/player.ts';
import { toSandbox } from '../src/sim/sandbox.ts';
import { advance, tick } from '../src/sim/tick.ts';
import { liveDepts, teachersOf } from '../src/sim/core.ts';
import { propose } from '../src/sim/gov.ts';
import type { MWorld, P } from '../src/sim/types.ts';

const sb = (m: MWorld, c: Record<string, unknown>) => exec(m, { k: 'sandbox', ...c });
const lines = (m: MWorld): string[] => m.chron.filter((c) => c.kind === 'sandbox').map((c) => c.text);
const jacobs = (m: MWorld): P => Object.values(m.people).find((p) => p.name === 'Paul Jacobs')!;
/** a valós személy mindazon adatai, amelyekhez a homokozó nem nyúlhat */
const fixed = (p: P): string => JSON.stringify([p.tr, p.sk, p.talent, p.taste, p.pos, p.ap, p.q, p.name, p.born]);

test('homokozón kívül a homokozó minden parancsa elutasításra kerül, és a világ nem változik', () => {
  const m = newWorld({ seed: 'hk', year: 2026 }), before = JSON.stringify(m);
  for (const c of [{ op: 'inst', prestige: 0.9 }, { op: 'fin', grant: 1 }, { op: 'enact', kind: 'lesson', data: { v: 60 } }, { op: 'office', office: 'rector', who: jacobs(m).id }, { op: 'hire', who: jacobs(m).id }, { op: 'event', kind: 'protest' }, { op: 'ctx', iso: 'HUN', auton: 0.9 }, { op: 'rel', a: 'HUN', b: 'USA', v: 50 }]) {
    const r = sb(m, c); assert.equal(r.ok, false); assert.equal(r.msg, 'Csak homokozó módban érhető el.');
  }
  assert.equal(JSON.stringify(m), before); assert.equal(m.sandbox, undefined);
});

test('a homokozó jelzője nem változtat a szimuláción: beavatkozás nélkül ugyanaz a világ áll elő', () => {
  const a = newWorld({ seed: 'hk2', year: 2026 }), b = newWorld({ seed: 'hk2', year: 2026, sandbox: true });
  assert.equal(b.sandbox, true); assert.notEqual(a.id, b.id); assert.ok(lines(b)[0].startsWith('Ez a világ homokozó'));
  advance(a, 400); advance(b, 400);
  const strip = (m: MWorld): string => JSON.stringify({ ...m, id: '', sandbox: undefined, chron: m.chron.filter((c) => c.kind !== 'sandbox') });
  assert.equal(strip(a), strip(b));
});

test('az intézmény mutatói és pénzügyei átírhatók, a beavatkozás a krónikába kerül', () => {
  const m = newWorld({ seed: 'hk3', year: 2026, sandbox: true }), i = m.insts.lfze, cash = i.fin.cash;
  assert.ok(sb(m, { op: 'inst', inst: 'lfze', prestige: 0.95, ssat: 0.8, tsat: 0.8 }).ok);
  assert.equal(i.prestige, 0.95); assert.equal(i.ssat, 0.8); assert.ok(Math.abs(i.tsat - 0.8) < 0.03); assert.equal(m.rank[0][0], 'lfze');
  assert.ok(sb(m, { op: 'fin', inst: 'lfze', grant: 0.5, austerity: true }).ok); assert.ok(i.fin.cash > cash); assert.ok(i.fin.austerity);
  assert.ok(sb(m, { op: 'fin', inst: 'lfze', debt: 0.4, austerity: false }).ok); assert.ok(i.fin.debt > 0); assert.equal(i.fin.austerity, undefined);
  assert.equal(sb(m, { op: 'inst', inst: 'lfze', prestige: 0.95 }).ok, false, 'változás nélkül nincs beavatkozás');
  assert.equal(sb(m, { op: 'inst', inst: 'nincs', prestige: 0.5 }).ok, false);
  const L = lines(m); assert.equal(L.length, 4); assert.ok(L.slice(1).every((t) => t.startsWith('Homokozó: '))); assert.equal(m.stats.sandbox, 3);
});

test('szabályok azonnali életbe léptetése szavazás nélkül: ugyanaz a hatás, mint az elfogadott javaslaté', () => {
  const m = newWorld({ seed: 'hk4', year: 2026, sandbox: true }), i = m.insts.lfze, n = i.proposals.length, depts = liveDepts(i).length;
  assert.ok(sb(m, { op: 'enact', inst: 'lfze', kind: 'lesson', data: { v: 60 } }).ok); assert.equal(i.pol.lesson, 60);
  assert.ok(sb(m, { op: 'enact', inst: 'lfze', kind: 'rep', data: { pop: 0.12 } }).ok); assert.equal(i.pol.rep.pop, 0.12);
  assert.ok(sb(m, { op: 'enact', inst: 'lfze', kind: 'dept.new', data: { name: 'Filmzene Tanszék', majors: [] } }).ok); assert.equal(liveDepts(i).length, depts + 1);
  assert.equal(sb(m, { op: 'enact', inst: 'lfze', kind: 'nincs', data: {} }).ok, false);
  assert.equal(i.proposals.length, n, 'nem kerül javaslat a napirendre');
  // másik intézményben is
  assert.ok(sb(m, { op: 'enact', inst: 'juil', kind: 'tuition', data: { v: 0 } }).ok); assert.equal(m.insts.juil.pol.tuition, 0);
});

test('nyitott javaslat szavazás nélkül életbe léptethető vagy levehető a napirendről', () => {
  const m = newWorld({ seed: 'hk5', year: 2026, sandbox: true }), i = m.insts.lfze;
  const a = propose(m, i, 'mc', { v: i.pol.mc + 3 }, null, 30)!, b = propose(m, i, 'exch', { v: 0.3 }, null, 30)!, mc = i.pol.mc, ex = i.pol.exch;
  assert.ok(sb(m, { op: 'vote', inst: 'lfze', id: a.id, pass: true }).ok); assert.equal(a.state, 'passed'); assert.equal(a.forced, true); assert.equal(i.pol.mc, mc + 3); assert.equal(a.votes, undefined);
  assert.ok(sb(m, { op: 'vote', inst: 'lfze', id: b.id, pass: false }).ok); assert.equal(b.state, 'failed'); assert.equal(i.pol.exch, ex);
  assert.equal(sb(m, { op: 'vote', inst: 'lfze', id: a.id, pass: true }).ok, false, 'lezárt javaslat nem dönthető el újra');
});

test('kinevezés választás nélkül és oktató áthívása; valós személynél a krónika jelzi, hogy nem dokumentált tény', () => {
  const m = newWorld({ seed: 'hk6', year: 2026, sandbox: true }), i = m.insts.lfze, j = jacobs(m), before = fixed(j), old = i.rector;
  assert.equal(j.inst, 'juil');
  assert.equal(sb(m, { op: 'office', inst: 'lfze', office: 'rector', who: j.id }).ok, false, 'más intézmény oktatója nem nevezhető ki');
  assert.ok(sb(m, { op: 'hire', inst: 'lfze', who: j.id }).ok); assert.equal(j.inst, 'lfze'); assert.ok(i.teachers.includes(j.id)); assert.ok(!m.insts.juil.teachers.includes(j.id));
  assert.equal(sb(m, { op: 'hire', inst: 'lfze', who: j.id }).ok, false);
  assert.ok(sb(m, { op: 'office', inst: 'lfze', office: 'head', of: j.dept, who: j.id }).ok); assert.equal(liveDepts(i).find((d) => d.id === j.dept)!.head, j.id);
  assert.ok(sb(m, { op: 'office', inst: 'lfze', office: 'rector', who: j.id }).ok); assert.equal(i.rector, j.id); assert.equal(j.t!.office, 'rector');
  assert.equal(liveDepts(i).find((d) => d.id === j.dept)!.head, null, 'egy személy egy tisztséget tölt be');
  assert.equal(m.people[old!].t!.office, undefined); assert.ok(i.elections.at(-1)!.note?.includes('Homokozó'));
  assert.equal(sb(m, { op: 'office', inst: 'lfze', office: 'vice', of: 'edu', who: j.id }).ok, false, 'a hivatalban lévő rektor más tisztséget nem kaphat');
  const L = lines(m).filter((t) => t.includes('Paul Jacobs')); assert.equal(L.length, 3); assert.ok(L.every((t) => t.includes('nem dokumentált tény')));
  assert.equal(fixed(j), before, 'a valós személy jellem-, képesség- és profiladatai nem változtak');
  // a szimuláció a beavatkozás után is hibátlanul fut tovább
  advance(m, 500); assert.ok(m.people[i.rector ?? '']);
});

test('események azonnali indítása és rendkívüli vezetőválasztás', () => {
  const m = newWorld({ seed: 'hk7', year: 2026, sandbox: true }), i = m.insts.lfze, n = i.elections.length;
  for (const k of ['donor', 'protest', 'petition', 'pressure', 'crisis', 'invite']) assert.ok(sb(m, { op: 'event', inst: 'lfze', kind: k }).ok, k);
  assert.equal(sb(m, { op: 'event', inst: 'lfze', kind: 'nincs' }).ok, false);
  assert.ok(sb(m, { op: 'event', inst: 'lfze', kind: 'election' }).ok); assert.equal(i.elections.length, n + 1);
  // a beavatkozás bejegyzése megelőzi az általa kiváltott eseményét
  const k = m.chron.findIndex((c) => c.kind === 'sandbox' && c.text.includes('rendkívüli vezetőválasztás')); assert.equal(m.chron[k + 1].kind, 'elect');
  // rektorként a játékos dönt: az esemény a postaládájába kerül
  const r = newWorld({ seed: 'hk7', year: 2026, sandbox: true, role: 'rector' });
  assert.ok(sb(r, { op: 'event', inst: 'lfze', kind: 'protest' }).ok); assert.equal(r.player!.inbox.length, 1); assert.equal(r.player!.inbox[0].kind, 'protest');
});

test('országkörnyezet: önálló világban átírható, összekapcsolt forrásnál nem', () => {
  const m = newWorld({ seed: 'hk8', year: 2026, sandbox: true });
  assert.ok(sb(m, { op: 'ctx', iso: 'HUN', cult: 0.8, auton: 0.9, infl: 0.12 }).ok); assert.equal(m.ctx.HUN.cult, 0.8); assert.equal(m.ctx.HUN.auton, 0.9); assert.equal(m.ctx.HUN.infl, 0.12);
  assert.ok(sb(m, { op: 'ctx', iso: 'HUN', infl: 9 }).ok); assert.equal(m.ctx.HUN.infl, 0.4, 'a határok érvényesek');
  assert.ok(sb(m, { op: 'rel', a: 'HUN', b: 'USA', v: -80 }).ok);
  m.ctx.AUT.src = 'gps';
  assert.equal(sb(m, { op: 'ctx', iso: 'AUT', auton: 0.9 }).ok, false); assert.equal(sb(m, { op: 'rel', a: 'HUN', b: 'AUT', v: 10 }).ok, false);
});

test('homokozó-ág: a másolat homokozó lesz, az eredeti világ érintetlen', () => {
  const m = newWorld({ seed: 'hk9', year: 2026, role: 'teacher' }); advance(m, 60);
  const orig = JSON.stringify(m), b: MWorld = structuredClone(m); toSandbox(b);
  assert.equal(JSON.stringify(m), orig); assert.equal(b.sandbox, true); assert.equal(b.parent, m.id); assert.notEqual(b.id, m.id); assert.equal(b.day, m.day);
  assert.equal(sb(m, { op: 'inst', prestige: 0.9 }).ok, false); assert.ok(sb(b, { op: 'inst', prestige: 0.9 }).ok);
  assert.equal(me(b)!.name, me(m)!.name);
});

test('megfigyelő mód be és ki: a karakter megmarad, a gép viszi, majd a játékos ott folytatja', () => {
  const m = newWorld({ seed: 'mf', year: 2026, role: 'teacher' }), p = me(m)!;
  assert.ok(exec(m, { k: 'observe', on: true }).ok); assert.equal(m.mode, 'observer'); assert.equal(m.player!.auto, true); assert.equal(m.player!.id, p.id); assert.equal(p.you, true);
  assert.equal(exec(m, { k: 'act', what: 'rest' }).ok, false, 'megfigyelő módban a karakter parancsai nem adhatók ki');
  assert.ok(exec(m, { k: 'watch', inst: 'juil' }).ok); assert.equal(m.focus, 'juil');
  advance(m, 200); assert.equal(m.focus, 'juil', 'a kiemelt intézmény megfigyelő módban nem ugrik vissza a karakterhez'); assert.equal(m.player!.inbox.length, 0);
  assert.equal(m.people[p.id], p); assert.equal(p.inst, 'lfze');
  assert.ok(exec(m, { k: 'observe', on: false }).ok); assert.equal(m.mode, 'play'); assert.equal(m.player!.auto, false); assert.equal(m.focus, 'lfze');
  assert.ok(exec(m, { k: 'act', what: 'rest' }).ok);
  // a gépi döntés korábbi beállítása megmarad
  exec(m, { k: 'auto', on: true }); exec(m, { k: 'observe', on: true }); exec(m, { k: 'observe', on: false }); assert.equal(m.player!.auto, true);
});

test('megfigyelőként bármikor be lehet lépni a játékba, a karakter elengedhető, generált szereplő átvehető, valós személy nem', () => {
  const m = newWorld({ seed: 'mf2', year: 2026 }); advance(m, 90);
  assert.equal(exec(m, { k: 'observe', on: true }).ok, false); assert.equal(exec(m, { k: 'observe', on: false }).ok, false);
  const old = m.insts.mdw.rector!;
  const r = exec(m, { k: 'join', inst: 'mdw', role: 'rector', name: 'Próba Anna', sex: 1, major: 'organ' }); assert.ok(r.ok, r.msg);
  const p = me(m)!; assert.equal(p.name, 'Próba Anna'); assert.equal(roleOf(m), 'rector'); assert.equal(m.mode, 'play'); assert.equal(m.focus, 'mdw'); assert.equal(m.insts.mdw.rector, p.id); assert.equal(p.q, undefined);
  assert.equal(m.people[old].t!.office, undefined); assert.ok(m.chron.at(-1)!.text.startsWith('A játékos belépése'));
  assert.equal(exec(m, { k: 'join', inst: 'lfze', role: 'teacher' }).ok, false, 'egyszerre egy karakter');
  assert.ok(exec(m, { k: 'release' }).ok); assert.equal(m.player, null); assert.equal(m.mode, 'observer'); assert.equal(p.you, undefined); assert.equal(m.insts.mdw.rector, p.id, 'az elengedett szereplő a tisztségében marad');
  const T = teachersOf(m, m.insts.mdw), real = T.find((t) => t.q)!, gen = T.find((t) => !t.q && t.id !== p.id)!;
  assert.equal(exec(m, { k: 'take', who: real.id }).ok, false); assert.equal(m.player, null); assert.equal(real.you, undefined);
  assert.ok(exec(m, { k: 'take', who: gen.id }).ok); assert.equal(me(m), gen); assert.equal(gen.you, true); assert.equal(m.mode, 'play');
  advance(m, 120); assert.equal(m.people[gen.id], gen);
  for (const role of ['student', 'teacher', 'head', 'dean', 'vice'] as const) { const w = newWorld({ seed: 'mf3', year: 2026 }); assert.ok(exec(w, { k: 'join', inst: 'lfze', role }).ok, role); assert.equal(roleOf(w), role); for (let d = 0; d < 40; d++) tick(w); }
});
