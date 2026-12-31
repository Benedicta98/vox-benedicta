/**
 * A Kongresszus gyorsítótárai (congress.ts: üléslap, csoportbeosztás, pártonkénti megoszlás, bizottsági többségi oldal, bizottsági tagok): minden olyan változás után, amelytől az eredményük függ, a régóta futó („meleg”) világ ugyanazt
 * válaszolja és ugyanúgy folytatódik, mint a másolata, amelynek még egyetlen gyorsítótára sincs. A másolat `structuredClone` vagy JSON-kör és betöltés; a próbák közben egy másik világ is lép ugyanabban a folyamatban.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { OF } from '../src/usa/office.ts';
import { DOMAINS, type UsPerson, type UsSeat, type UsSenSeat } from '../src/usa/types.ts';
import { holder, seat, tallyFed, vacate } from '../src/usa/seats.ts';
import { create, die, isFict, setParty } from '../src/usa/people.ts';
import { dissolve } from '../src/usa/parties.ts';
import { castPlayer, groups, pivot, propose, publicPos, signOrVeto, type Proposal } from '../src/usa/congress.ts';

setStrict(true);
const D0 = 'USA-0', R1 = 'USA-1', WHY = ['1 próba'];
const make = (seed: string): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const text = (w: World): string => JSON.stringify(w.us);
const loaded = (w: World): World => { const c = JSON.parse(JSON.stringify(w)) as World; usLoad(c); return c; };
/** Minden olvasható eredmény, amely a gyorsítótárakra támaszkodik. */
function answers(w: World): string {
  const us = w.us!, q = [0.05, 0.2, 0.34, 0.45, 0.5, 0.55, 0.67, 0.8, 0.95], m = { id: 'm?', k: 'law' as const, t: '', ch: 'H' as const, wt: 0.6, d0: w.day, st: 'pres' as const, due: w.day, why: [] };
  return JSON.stringify([(['H', 'S'] as const).map((ch) => [groups(us, ch), q.map((x) => pivot(us, ch, x))]), DOMAINS.map((_, d) => publicPos(us, d)), [D0, R1].flatMap((by) => [0, 5, 8].map((dom) => signOrVeto(w, { ...m, by, dom, to: by === D0 ? 0.35 : 0.8 }))), validate(w).filter((x) => x.startsWith('congress:'))]);
}
function same(a: string, b: string, what: string): void { if (a === b) return; let i = 0; while (i < a.length && a[i] === b[i]) i++; assert.fail(`${what}: eltérés a(z) ${i}. karakternél: …${a.slice(Math.max(0, i - 80), i + 80)}… ≠ …${b.slice(Math.max(0, i - 80), i + 80)}…`); }

const W = make('usa-congress-cache'), OTHER = make('usa-congress-cache~'); let turn = 0;
/** A változás után a meleg világ és friss másolata: azonos válaszok, majd azonos folytatás közben szakaszonként lezajló ügyekkel (bizottsági kapu, szavazás). `day`: eddig a napig. */
function alike(what: string, day = W.day + 12): void {
  const us = W.us!, bill = (i: number): Proposal => ({ k: 'law', t: 'próbajavaslat', by: us.fed.ctl.h[0] ?? D0, ch: i % 2 ? 'H' : 'S', dom: (turn * 3 + i) % DOMAINS.length, to: us.fed.ctl.h[0] === R1 ? 0.75 : 0.4, wt: 0.6, why: ['a próba indoka 1'], due: W.day + 1 + i });
  const c = ++turn % 2 ? structuredClone(W) : loaded(W); same(answers(W), answers(c), what + ' (válaszok)'); for (let i = 0; i < 3; i++) assert.equal(propose(W, bill(i))?.id, propose(c, bill(i))?.id);
  while (W.day < day) { labStep(W); labStep(c); labStep(OTHER); } same(text(W), text(c), what + ' (folytatás)'); same(answers(W), answers(c), what + ' (válaszok a folytatás után)');
}
/** A `kitalált` tag helye a kamarában, aki megfelel a feltételnek. */
function pick(ch: 'H' | 'S', ok: (p: UsPerson, s: UsSeat | UsSenSeat) => boolean = () => true): { of: string; s: UsSeat | UsSenSeat; p: UsPerson } {
  const us = W.us!; for (const s of (ch === 'H' ? us.fed.hou : us.fed.sen) as (UsSeat | UsSenSeat)[]) { const p = isFict(s.h) ? us.ppl.a[s.h] : undefined; if (p && ok(p, s)) return { of: ch === 'H' ? OF.house(s.st, (s as UsSeat).d) : OF.sen(s.st, (s as UsSenSeat).cl), s, p }; } throw new Error('nincs megfelelő kitalált tag');
}
const total = (ch: 'H' | 'S'): number => Object.values(groups(W.us!, ch)).reduce((a, b) => a + b, 0);

test('kezdőnap, a 120. és a 121. Kongresszus megalakulása', () => {
  same(answers(W), answers(structuredClone(W)), 'kezdőnap'); alike('a 120. Kongresszus megalakulása', dayOf(2027, 2, 2)); while (W.day < dayOf(2028, 12, 20)) { labStep(W); if (W.day % 9 === 0) answers(W); }
  const was = answers(W); alike('a 121. Kongresszus megalakulása', dayOf(2029, 1, 25)); assert.notEqual(answers(W), was); assert.equal(W.us!.fed.cong.no, 121);
});
test('egy képviselői, illetve szenátori hely megüresedése és betöltése', () => {
  const us = W.us!; for (const ch of ['H', 'S'] as const) {
    const n = total(ch), t = tallyFed(us, ch).vac, { of, p } = pick(ch), pa = p.p; answers(W); vacate(W, of, 'resign', { why: WHY }); assert.equal(total(ch), n - 1); assert.equal(tallyFed(us, ch).vac, t + 1); alike(ch + ': megüresedés', W.day + 3);
    if (holder(us, of)!.h) continue; const x = create(W, { key: 'SL@próba/' + ch, st: holder(us, of) ? p.st : 0, party: pa === D0 ? R1 : D0 })!, before = total(ch); seat(W, of, x.id, x.p, { by: 'app', why: WHY }); assert.equal(total(ch), before + 1); alike(ch + ': betöltés');
  }
});
test('pártváltás: a másik pártba, függetlenné, frakcióhoz csatlakozás hely és számláló változása nélkül', () => {
  const us = W.us!, a = pick('H', (p) => p.p === D0), g = groups(us, 'H'); setParty(W, a.p.id, R1, WHY); assert.equal(groups(us, 'H')[R1], g[R1] + 1); alike('átlépés');
  const b = pick('H', (p) => p.p === R1), h = answers(W); setParty(W, b.p.id, '', WHY); const lone = answers(W); assert.notEqual(lone, h); alike('független tag', W.day + 2);
  if (b.p.p === '') { const sv = us.sv, r = groups(us, 'H')[D0]; setParty(W, b.p.id, '', WHY, D0); assert.equal(us.sv, sv); assert.equal(groups(us, 'H')[D0], r + 1); alike('frakcióhoz csatlakozás'); }
});
test('halál: a bizottságban ülő, illetve bizottságot vezető kitalált tag', () => {
  const us = W.us!, inCom = (id: string): boolean => us.fed.com.some((c) => c.m[0].split(' ').includes(id)), a = pick('H', (p) => inCom(p.id)), n = total('H'); die(W, a.p.id); assert.equal(total('H'), n - 1); assert.ok(!inCom(a.p.id)); alike('tag halála');
  const b = us.fed.com.find((c) => isFict(c.chair)); if (b) { const id = b.chair!; die(W, id); assert.notEqual(b.chair, id); alike('bizottsági elnök halála'); }
});
test('kézzel szerkesztett állapot a számláló emelésével: a hely pártja, a tag vonásai, a játékos szavazata', () => {
  const us = W.us!, a = pick('S', (p) => p.p === R1), g = groups(us, 'S'); a.s.p = a.p.p = D0; delete a.p.cu; us.sv++; assert.equal(groups(us, 'S')[D0], g[D0] + 1); alike('szerkesztett hely');
  const F = us.fed.sen.map((s) => us.ppl.a[s.h]).filter((p) => p), q = pivot(us, 'S', 0.02); for (const p of F) p.g = p.g.slice(0, 7) + 'AAAA' + p.g.slice(11); us.sv++; assert.ok(pivot(us, 'S', 0.02) < q); alike('szerkesztett vonások');
  const me = pick('H'); me.p.me = 1; us.sv++; const m = propose(W, { k: 'admit', t: 'próbajavaslat', by: D0, ch: 'H', ref: 'próba', wt: 0.5, why: ['a próba indoka 1'], due: W.day + 1 })!; castPlayer(W, m.id, true); alike('a játékos szavazata', W.day + 60); delete me.p.me; us.sv++; alike('a játékosjel törlése');
});
test('a bizottság többségi oldala: változatlan tagsor mellett átírt vonások a következő kapunál már számítanak', () => {
  const us = W.us!, M = us.fed.ctl.s[0] ?? D0, by = M === D0 ? R1 : D0, bill: Proposal = { k: 'law', t: 'próbajavaslat', by, ch: 'S', dom: 0, to: by === D0 ? 0.3 : 0.9, wt: 0.6, why: ['a próba indoka 1'], due: W.day + 1 };
  const ask = (w: World): string => { const m = propose(w, { ...bill, due: w.day + 1 })!; labStep(w); return JSON.stringify([m.st, m.res, m.why]); }, clear = (): void => { for (const m of us.fed.msr) if (m.dom === 0) m.dom = 1; };
  // a tagsorban csak kitalált szenátorok állnak, hogy a középső tag biztosan közülük kerüljön ki; a vezető poszt üres
  const com = us.fed.com.find((c) => c.k === 'SSFI00')!, m = us.fed.sen.filter((s) => isFict(s.h)).slice(0, 5).map((s) => s.h).join(' '); assert.ok(m.includes(' ')); com.m[0] = m; delete com.chair;
  // előbb a saját oldal szélére, majd (változatlan tagsorral) mérsékeltebb irányba állítva: a kapu mindkétszer elutasít, de más mutatóval
  const lean = (ch: string): void => { for (const h of m.split(' ')) { const p = us.ppl.a[h]; p.g = p.g.slice(0, 7) + ch.repeat(4) + p.g.slice(11); } us.sv++; };
  clear(); lean(M === D0 ? 'A' : '_'); const first = ask(W); assert.match(first, /"failed".*illetékes/); clear(); lean(M === D0 ? 'Q' : 'v'); const c = structuredClone(W), after = ask(W); assert.equal(com.m[0], m); assert.notEqual(after, first); assert.equal(after, ask(c));
});
test('független tag frakcióváltása számláló nélkül, majd idegen tisztségváltás: a többség a mai frakciók szerint számolódik', () => {
  const w = make('usa-congress-cache/cau'), us = w.us!; while (w.day < dayOf(2031, 2, 1)) labStep(w); const M = us.fed.ctl.s[0], O = M === D0 ? R1 : D0, ours = (): string[] => us.fed.sen.filter((s) => s.p === M && isFict(s.h)).map((s) => s.h); assert.ok(M);
  // egyetlen helyen múló többség, a döntő tag a többséghez csatlakozott független
  while ((tallyFed(us, 'S').grp[M] ?? 0) > 51) setParty(w, ours()[0], O, WHY); const x = ours()[0], faults = (v: World): string[] => validate(v).filter((s) => s.startsWith('congress:control')); setParty(w, x, '', WHY, M); assert.deepEqual(faults(w), []);
  const sv = us.sv; setParty(w, x, '', WHY, O); assert.equal(us.sv, sv); assert.equal(faults(w).length, 1); assert.deepEqual(faults(w), faults(structuredClone(w)));
  const m = us.loc.city.find((c) => !c.al && isFict(c.m.h))!; die(w, m.m.h); assert.equal(faults(w).length, 1);
  us.sv++; const c = structuredClone(w); // a seats.ts saját összesítése is frissüljön: a folytatás más modulokat is próbál
  assert.deepEqual(faults(w), faults(c)); for (let i = 0; i < 45; i++) { labStep(w); labStep(c); } same(text(w), text(c), 'frakcióváltás (folytatás)');
});
test('ülő tag átírt vonásai és játékosjele a számláló kézi emelése nélkül: a következő, bárhol történt tisztségváltás után számítanak', () => {
  const us = W.us!, elsewhere = (): void => { const sv = us.sv; die(W, us.loc.city.find((c) => !c.al && isFict(c.m.h) && us.ppl.a[c.m.h]?.dead === undefined)!.m.h); assert.ok(us.sv > sv); }, set = (ch: string): void => { for (const s of us.fed.sen) { const p = us.ppl.a[s.h]; if (p) p.g = p.g.slice(0, 7) + ch.repeat(4) + p.g.slice(11); } };
  set('v'); elsewhere(); const q = pivot(us, 'S', 0.02); set('A'); elsewhere(); assert.ok(pivot(us, 'S', 0.02) < q); alike('átírt vonások', W.day + 3);
  const me = pick('H').p; answers(W); me.me = 1; elsewhere(); const m = propose(W, { k: 'admit', t: 'próbajavaslat', by: D0, ch: 'H', ref: 'próba/me', wt: 0.5, why: ['a próba indoka 1'], due: W.day + 1 }); if (m) castPlayer(W, m.id, true); alike('játékosjel', W.day + 60); delete me.me; elsewhere(); alike('a játékosjel törlése', W.day + 2);
});
test('élő párt kézzel lezárása és újranyitása a számlálók változása nélkül', () => {
  const us = W.us!, P = us.par.find((p) => p.end === undefined && !us.env.top.includes(p.id)); assert.ok(P); const a = pick('H'), sv0 = us.sv; setParty(W, a.p.id, P.id, WHY); assert.ok(us.sv > sv0);
  const was = answers(W), sv = us.sv, n = us.x!.congress!.cau; P.end = W.day; const shut = answers(W); assert.notEqual(shut, was); same(shut, answers(structuredClone(W)), 'lezárt párt'); delete P.end; assert.equal(us.sv, sv); assert.equal(us.x!.congress!.cau, n); same(answers(W), was, 'újranyitott párt');
});
test('párt megszűnése', () => {
  const us = W.us!, id = us.par.find((p) => p.end === undefined && !us.env.top.includes(p.id))?.id; if (!id) return; const a = pick('H'); setParty(W, a.p.id, id, WHY); alike('kis párti képviselő', W.day + 2); const was = groups(us, 'H'); dissolve(W, id, { why: WHY }); assert.notDeepEqual([groups(us, 'H'), us.par.length], [was, 0]); alike('megszűnt párt');
});
test('új körzetbeosztás hatálybalépése; az egész idő alatt léptetett másik világ sem tér el a saját másolatától', () => {
  const us = W.us!, map = (): string => us.fed.hou.map((s) => `${s.st}-${s.d}`).join(); while (W.day < dayOf(2032, 12, 20)) { labStep(W); if (W.day % 9 === 0) answers(W); }
  const at = us.el.cal.find((c) => c[1] === 'plan')![0], was = map(); assert.ok(at <= dayOf(2033, 1, 3)); alike('új beosztás', dayOf(2033, 1, 25)); assert.notEqual(map(), was); assert.equal(us.fed.hou.length, 435); assert.equal(us.fed.cong.no, 123);
  const c = structuredClone(OTHER); same(answers(OTHER), answers(c), 'másik világ'); for (let i = 0; i < 40; i++) { labStep(OTHER); labStep(W); labStep(c); } same(text(OTHER), text(c), 'másik világ (folytatás)');
});
