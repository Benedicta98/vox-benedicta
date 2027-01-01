/**
 * A 4b hullám kalibrációs lépésének javításai: a kezdőnapi országos várakozás, a kis pártok tagállami szintje, a valós hivatalban lévők indoklása, a dokumentálatlan kezdetű szolgálat, az egykamarás törvényhozások tagjainak eredete,
 * a függő változások megnevezése, és az elnöki hivatal elleni eljárás előfeltételei.
 */
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { ymd } from '../src/core/calendar.ts';
import { initUs, usDay, usMonth, validate } from '../src/usa/index.ts';
import { labRun } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isolate, run, type Mod } from '../src/usa/hooks.ts';
import { stOf } from '../src/usa/office.ts';
import { expit, logit } from '../src/usa/util.ts';
import { baseShare, lean, resolveNation, type VCand } from '../src/usa/voters.ts';
import { incumbentRuns } from '../src/usa/race.ts';
import { chamber, holder, officesOf, termsServed } from '../src/usa/seats.ts';
import { isReal } from '../src/usa/log.ts';
import { dataView } from '../src/usa/view.ts';
import { electionDay } from '../src/usa/rules.ts';
import * as D from '../src/usa/data.ts';

setStrict(true);
afterEach(() => isolate(null));
const make = (seed = 'w4-javitas'): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const ALL = (us: NonNullable<World['us']>): string[] => us.par.filter((p) => p.only === undefined).map((p) => p.id);

test('kezdőnap: a félidős kilengésnek csak az országos hangulatra eső része kerül az elnökválasztási várakozásba', () => {
  const w = make(), us = w.us!, v = D.leanStateVotes(2024); let d = 0, r = 0; for (let i = 0; i < 51; i++) { d += v.d[i]; r += v.r[i]; }
  const p24 = d / (d + r), h26 = D.leanHouse2026National().share2p, now = (1 + lean(w, 'us')) / 2, e = D.leanEnv2026().e, mine = us.x!.voters!.e;
  assert.ok(mine > 0.4 * e && mine < 0.75 * e, `a környezet ${mine}, a dokumentált félidős elmozdulás ${e}`);
  assert.ok(Math.abs(now - expit(logit(p24) + mine)) < 0.01, `${now}`); // a tagállamok eltérő érzékenysége miatt az országos arány valamivel kevesebbet mozdul
  assert.ok(now > p24 && now < h26 - 0.02, `2024: ${p24}, 2026: ${h26}, a várakozás ${now}`);
});

test('kis pártok: tagállamonként a 2024-es egyéb szavazatok dokumentált arányához igazodnak, és a fővárosban sem nőnek nagy párttá', () => {
  const w = make(), us = w.us!, ids = ALL(us), v = D.leanStateVotes(2024), share = (st: number): number => baseShare(w, 'st:' + st, ids, 'pres').slice(2).reduce((a, b) => a + b, 0);
  assert.equal(us.x!.voters!.os!.length, 51);
  for (let st = 0; st < 51; st++) { const doc = v.o[st] / (v.d[st] + v.r[st] + v.o[st]); assert.ok(share(st) < 2.5 * doc + 0.01, `${us.st[st].id}: ${share(st)} (dokumentált egyéb ${doc})`); }
  const dc = stOf('DC'); assert.ok(share(dc) < 0.05); labRun(w, 9); assert.ok(share(dc) < 0.12, `a fővárosban kilenc év után ${share(dc)}`); assert.ok((us.st[dc].org['USA-G']?.s ?? 0) < 0.3); assert.deepEqual(validate(w), []);
  // egykamarás törvényhozások (Nebraska, a főváros tanácsa): a szimulált tagok eredete nem lehet alsóházi
  for (const s of ['NE', 'DC']) { const c = chamber(us, stOf(s), 'U')!; assert.ok(!c.o.includes('l'), `${s}: ${c.o}`); }
});

test('elnökválasztás: országosan esélytelen párt a rangsorolásos tagállamban sem viszi el az elektorokat, ha ott erős; helyi tisztségnél az ereje megmarad', () => {
  const w = make(), us = w.us!, ak = stOf('AK'), L = 'USA-L', day = electionDay(2028); us.x!.voters!.os![ak] = 4.5; us.vv++; const ids = ['USA-0', 'USA-1', L], C: VCand[] = ids.map((pa) => ({ pa, v: 0 })), nat = baseShare(w, 'us', ids, 'pres');
  assert.ok(nat[2] < 0.03); const o = { kind: 'pres' as const, sys: 'rcv' as const, day, key: 'próba', only: [ak] }, a = resolveNation(w, C, o).st[ak]!, b = resolveNation(w, C, { ...o, nat }).st[ak]!;
  assert.ok(a.s[2] > 0.5, `a helyi erő szerint ${a.s}`); assert.ok(b.s[2] < 0.4 && Math.max(b.s[0], b.s[1]) > b.s[2], `az országos esély szerint ${b.s}`); assert.ok(Math.abs(b.s.reduce((x, y) => x + y, 0) - 1) < 1e-9);
  assert.deepEqual(resolveNation(w, C, { ...o, nat: [0.34, 0.33, 0.33] }).st[ak], a, 'országosan is esélyes pártnál nincs átállás');
});

test('valós hivatalban lévő: az indulás indoklásában nincs esély, és dokumentálatlan kezdetnél nincs ciklusszám', () => {
  const w = make(), us = w.us!; let n = 0, blank = 0;
  for (const k of ['H', 'S', 'G', 'M'] as const) for (const of of officesOf(us, k)) {
    const h = holder(us, of)!; if (!isReal(h.h)) continue; n++; const x = incumbentRuns(w, of, us.d0 + 675), t = x.why.join(' '); assert.ok(!/esély|%/.test(t), t);
    if (!(h.since > 0)) { blank++; assert.equal(termsServed(w, of), 1, of); assert.ok(!/\d+ ciklus után/.test(t), t); }
  }
  assert.ok(n > 500 && blank > 0, `${n} valós betöltő, ${blank} dokumentált kezdet nélkül`);
  for (const r of us.el.races) for (const c of r.c) if (isReal(c.p)) assert.ok(!(r.why ?? []).some((s) => /modellbeli esély/.test(s)));
});

test('függő változások: tisztségnév áll a kulcs helyén', () => { for (const p of dataView(make()).summary.pend) assert.ok(!/^(?:[A-Z]{1,3}:|[A-Z]{2}[/:])|ismeretlen/.test(p.t), p.t); });

/** Kitalált elnök, a két ház irányítása a megadott párté; csak a Kongresszus modulja lép. */
function clashWorld(house: 0 | 1, struck: number, closed = false): { inquiry: boolean; why: string[] } {
  isolate(null); const w = make('utkozes' + struck), us = w.us!, MODS: Mod[] = ['congress', 'check'], P = ['USA-0', 'USA-1']; isolate(MODS);
  const f = us.fed; us.nx = []; us.el.cal = us.el.cal.filter((c) => c[1] === 'fund' || c[1] === 'debt');
  us.ppl.a.f99 = { id: 'f99', n: 'Próba Személy', sx: 0, b: 1970, g: 'g'.repeat(14), st: 1, p: 'USA-0', of: 'P', since: w.day - 900, car: [], fame: 0.5, q: 0 }; f.pres = { h: 'f99', p: 'USA-0', since: w.day - 900 };
  f.hou.forEach((s, i) => { s.p = P[i < 260 ? house : 1 - house]; }); us.sv++; run('seated', w, 'B:cong'); us.x!.congress!.cd = us.x!.congress!.cd.map(() => 1e9);
  (us.x!.executive ??= { n: 0, eo: [], adm: { h: 'f99', p: 'USA-0', d: w.day - 900 }, rej: {} }).ov = Array.from({ length: struck }, () => w.day); if (closed) us.x!.congress!.impd = w.day; // ugyanezekről a rendeletekről már döntött a Kongresszus
  let hit = false, why: string[] = [];
  for (let i = 0; i < 400 && !hit; i++) { w.day++; if (ymd(w.day).d === 1) usMonth(w); usDay(w); delete us.x!.congress!.ob; /* a vizsgálat akadályozása külön alap: itt kizárva */ if (us.fed.imp) { hit = true; why = us.fed.imp.why; } } return { inquiry: hit, why };
}
test('az elnöki hivatal elleni eljárás: ellenzéki Képviselőház és sorozatban megsemmisített rendeletek mellett indulhat; azonos többségnél nem', () => {
  const a = clashWorld(1, 6); assert.ok(a.inquiry, 'hat megsemmisített rendelet mellett egy éven belül eljárás indul'); assert.ok(a.why.some((s) => /rendeletét semmisítette meg/.test(s)) && a.why.some((s) => /ellenzék irányítja/.test(s)));
  assert.equal(clashWorld(0, 6).inquiry, false); assert.equal(clashWorld(1, 2).inquiry, false, 'két elvesztett per még nem alap'); assert.equal(clashWorld(1, 6, true).inquiry, false, 'lezárt ügyből nem indul újabb eljárás');
  // valós elnök ellen ugyanilyen helyzetben sem indul eljárás
  isolate(null); const w = make(), us = w.us!; assert.ok(isReal(us.fed.pres.h)); isolate(['congress', 'check']); us.nx = []; us.el.cal = us.el.cal.filter((c) => c[1] === 'fund' || c[1] === 'debt'); us.fed.hou.forEach((s) => { s.p = s.p === 'USA-1' ? 'USA-0' : s.p; }); us.sv++; (us.x!.executive ??= { n: 0, eo: [], adm: { h: us.fed.pres.h, p: 'USA-1', d: us.fed.pres.since }, rej: {} }).ov = [w.day, w.day, w.day, w.day, w.day];
  for (let i = 0; i < 300; i++) { w.day++; if (ymd(w.day).d === 1) run('month', w); assert.equal(us.fed.imp, undefined); }
});
