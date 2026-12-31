/** Az amerikai mély modell tagállami kormányzása: vétószereplők, szakpolitika, költségvetés, népszavazások, szabályreformok, bíróságok, a valós személyekre vonatkozó szabály. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import type { World } from '../src/world/types.ts';
import { initUs, validate } from '../src/usa/index.ts';
import { labRun, labStep } from '../src/usa/lab.ts';
import { isolate, note, run } from '../src/usa/hooks.ts';
import { setStrict } from '../src/usa/guard.ts';
import { CAPS, DOMAINS, type UsState } from '../src/usa/types.ts';
import { OF, USPS, stOf } from '../src/usa/office.ts';
import { isReal } from '../src/usa/log.ts';
import { chOf } from '../src/usa/cols.ts';
import { dueList, unscheduleIf } from '../src/usa/calendar.ts';
import { electionDay, setRule, stNum, stRule, termLimit } from '../src/usa/rules.ts';
import { create, isFict } from '../src/usa/people.ts';
import { seat, holder, vacate } from '../src/usa/seats.ts';
import { statePos } from '../src/usa/parties.ts';
import { DOMAIN_AXES, question } from '../src/usa/voters.ts';
import { logit } from '../src/usa/util.ts';
import * as D from '../src/usa/data.ts';
import * as S from '../src/usa/states.ts';

setStrict(true);
const A = 'USA-0', B = 'USA-1';
const BASE = newGame({ seed: 'usa-states', mode: 'observer', country: 'HUN' }); initUs(BASE);
const world = (): { w: World; us: UsState } => { const w = structuredClone(BASE); return { w, us: w.us! }; };
const st = (code: string): number => { const i = stOf(code); assert.ok(i >= 0); return i; };
/** A tagállami modul önálló léptetése hónapról hónapra (a naptár állami népszavazásaival), a többi modul nélkül. */
const nextMonth = (d: number): number => { const t = ymd(d); return t.m === 12 ? dayOf(t.y + 1, 1, 1) : dayOf(t.y, t.m + 1, 1); };
function alone(w: World, months: number, each?: () => void): void {
  isolate(['states', 'rules']);
  try {
    for (let i = 0; i < months; i++) {
      const next = nextMonth(w.day);
      for (const d of dueList(w.us!, 0, next - 1, ['ballot'])) { w.day = Math.max(w.day, d[0]); unscheduleIf(w, 'ballot', (_d, k) => k === d[2]); run('due:ballot', w, d[2], d[0]); }
      w.day = next; run('month', w); w.us!.at.m = w.day; if (ymd(w.day).m === 1) run('year', w); each?.();
    }
  } finally { isolate(null); }
}
/** Kamara és kormányzó megadott összetétellel (csak a próba szerkezeti olvasásához). */
function setGov(us: UsState, i: number, gov: string, legs: [string, number][]): void {
  const u = us.st[i]; u.off.G.p = gov; u.leg.forEach((c, k) => { const [p, share] = legs[k], n = Math.round(share * c.n), o = p === A ? B : A; c.ctl = [p]; c.m = { [chOf(us, p)]: n, [chOf(us, o)]: c.n - n }; });
  u.tri = u.leg.every((c) => c.ctl[0] === gov) ? gov : '';
}
const own = (w: World): string[] => validate(w).filter((e) => e.startsWith('states:') || e.startsWith('rules:'));
const proj = (p: readonly number[], d: number): number => DOMAIN_AXES[d].reduce((s, x, i) => s + x * p[i], 0);

test('a kezdőállapot teljes és érvényes: 12 terület, költségvetés, gazdaság mind az 56 egységben; a becslések követik a dokumentált irányítást', () => {
  const { w, us } = world(); assert.deepEqual(validate(w), []); assert.equal(us.st.length, 56);
  for (const u of us.st) { assert.equal(u.pol.length, DOMAINS.length); assert.ok(u.bud.exp > 0.04 && u.bud.exp < 0.35, u.id); assert.equal(u.ap, 50); }
  const med = (p: string, d: number): number => { const a = us.st.filter((u) => u.tri === p).map((u) => u.pol[d]).sort((x, y) => x - y); return a[a.length >> 1]; };
  for (let d = 0; d < 12; d++) assert.ok(med(A, d) < med(B, d) - 0.05, DOMAINS[d]);
  assert.equal(S.polBasis(us, 0, 0), 'ind'); assert.equal(S.polBasis(us, 0, 7), 'hist'); assert.equal(S.polBasis(us, 54, 0), 'none');
  // a legfelsőbb bíróságok kezdőnapi aránya a dokumentált összetételből
  const c = D.stateCourts().find((x) => x.st === st('AL'))!; assert.equal(us.st[st('AL')].ct, Math.round((c.balance!.d / (c.balance!.d + c.balance!.r)) * 1e4) / 1e4);
});

test('a választók visszaszámolt álláspontja egyezik a választói modell népszavazási válaszával minden területen', () => {
  const { w, us } = world(); let worst = 0;
  for (const i of [0, 4, 23, 43, 45]) for (let d = 0; d < 12; d++) {
    const ask = (a: number, b: number): number => logit(question(w, 'st:' + i, { dom: d, from: a, to: b, key: 'próba', day: 1 }).yes), h = (ask(0.35, 0.65) - ask(0.5, 0.5)) / 6 + 0.5; worst = Math.max(worst, Math.abs(h - S.publicPos(us, i, d)));
  }
  assert.ok(worst < 0.004, 'legnagyobb eltérés: ' + worst);
});

test('kormányzási képlet: egységes, megosztott, felülbírálható vétó, pártonkívüli törvényhozás', () => {
  const { us } = world(), i = st('OH');
  setGov(us, i, B, [[B, 0.6], [B, 0.6]]); let g = S.stateGov(us, i); assert.equal(g.tri, B); assert.equal(g.override, false);
  setGov(us, i, A, [[B, 0.58], [B, 0.7]]); g = S.stateGov(us, i); assert.equal(g.tri, ''); assert.equal(g.override, false, 'a háromötöd az egyik házban nincs meg');
  setGov(us, i, A, [[B, 0.62], [B, 0.7]]); assert.equal(S.stateGov(us, i).override, true);
  setGov(us, i, A, [[A, 0.7], [B, 0.7]]); assert.equal(S.stateGov(us, i).override, false, 'a kormányzó pártja az egyik házban többségben van');
  const k = st('KY'); setGov(us, k, A, [[B, 0.55], [B, 0.52]]); assert.equal(stRule({ us } as unknown as World, k, 'veto.override'), '1/2'); assert.equal(S.stateGov(us, k).override, true, 'egyszerű többség is elég');
  assert.equal(S.stateGov(us, st('NE')).np, true); assert.equal(S.stateGov(us, st('NE')).tri, '');
});

test('megosztott kormányzásban a politika nem léphet ki a szereplők céljai közé eső sávból; egységes kormányzásban a párt tagállami célja felé tart', () => {
  const gapTo = (gov: string, leg: string): { start: number; end: number } => {
    const { w, us } = world(), i = st('PA'); let a = 0, b = 0; const goal = (): number => DOMAINS.reduce((s, _, d) => s + Math.abs(us.st[i].pol[d] - proj(statePos(us, i, B), d)), 0);
    setGov(us, i, gov, [[leg, 0.55], [leg, 0.55]]); a = goal(); alone(w, 72); b = goal(); return { start: a, end: b };
  };
  const uni = gapTo(B, B), div = gapTo(A, B); assert.ok(uni.end < 0.6 * uni.start, `egységes: ${uni.start} → ${uni.end}`); assert.ok(div.end > uni.end + 0.4, `megosztott: ${div.end}, egységes: ${uni.end}`);
  // a felülbírálható vétó kiiktatja a kormányzót
  const { w, us } = world(), i = st('PA'); setGov(us, i, A, [[B, 0.7], [B, 0.7]]); alone(w, 72); const ov = DOMAINS.reduce((s, _, d) => s + Math.abs(us.st[i].pol[d] - proj(statePos(us, i, B), d)), 0); assert.ok(ov < div.end - 0.3);
});

test('azonos pártú tagállamok eltérő irányba fejlődnek, ha a tagállami szervezetük áramlatai mások', () => {
  const { w, us } = world(), [i, j] = [st('GA'), st('TN')], p = us.par.find((x) => x.id === B)!, live = p.cur.map((c, k) => (c.end === undefined ? k : -1)).filter((k) => k >= 0);
  for (const k of [i, j]) { setGov(us, k, B, [[B, 0.6], [B, 0.6]]); us.st[k].pol = us.st[i].pol.slice(); us.st[k].mood = us.st[i].mood.slice(); }
  for (let a = 0; a < 4; a++) us.x!.states!.h[4 * j + a] = us.x!.states!.h[4 * i + a];
  const by = live.slice().sort((x, y) => p.cur[x].pos[1] - p.cur[y].pos[1]), mix = (k: number): number[] => p.cur.map((_, n) => (n === k ? 1 : 0)); us.st[i].org[B].c = mix(by[0]); us.st[j].org[B].c = mix(by[by.length - 1]);
  const goal = Math.abs(proj(statePos(us, i, B), 7) - proj(statePos(us, j, B), 7)); assert.ok(goal > 0.02); assert.equal(S.policyDist(us, i, j), 0);
  alone(w, 96, () => { for (let a = 0; a < 4; a++) us.x!.states!.h[4 * j + a] = us.x!.states!.h[4 * i + a]; });
  assert.ok(S.policyDist(us, i, j) > 0.01, 'távolság: ' + S.policyDist(us, i, j)); assert.ok(Math.sign(us.st[j].pol[7] - us.st[i].pol[7]) === Math.sign(proj(statePos(us, j, B), 7) - proj(statePos(us, i, B), 7)));
});

test('visszaesésben a kiegyensúlyozott költségvetés szabálya tartalékfelhasználást, megszorítást vagy adóemelést vált ki; a kormányzó erők programja dönti el az arányt', () => {
  const go = (growth: number, unemp: number, p: string): { w: World; us: UsState; res: number; cut: number; tax: number } => {
    const { w, us } = world(), e = w.countries.USA!.eco; e.growth = growth; e.unemp = e.nairu + unemp; const tax0 = us.st.map((u) => u.bud.tax.reduce((s, x) => s + x, 0)); let cut = 0;
    for (let i = 0; i < 51; i++) if (us.st[i].k === 'state' && us.st[i].leg.length === 2) setGov(us, i, p, [[p, 0.8], [p, 0.8]]);
    alone(w, 18, () => { for (const u of us.st) if (u.k === 'state' && ymd(w.day).m === 12) cut += u.bud.cut ?? 0; }); const S0 = us.st.filter((u) => u.k === 'state');
    assert.deepEqual(own(w), []); return { w, us, res: S0.reduce((s, u) => s + u.bud.res, 0) / 50, cut: cut / 50, tax: us.st.reduce((s, u, i) => s + (u.k === 'state' ? u.bud.tax.reduce((q, x) => q + x, 0) / tax0[i] - 1 : 0), 0) / 50 };
  };
  const good = go(0.028, -0.004, A), badA = go(-0.03, 0.045, A), badB = go(-0.03, 0.045, B);
  assert.ok(badA.res < good.res - 0.04, `tartalék: ${good.res} → ${badA.res}`); assert.ok(badA.cut > good.cut + 0.005 && badB.cut > badA.cut, `megszorítás: ${good.cut}, ${badA.cut}, ${badB.cut}`); assert.ok(badA.tax > badB.tax, `adóteher: ${badA.tax}, ${badB.tax}`);
  // ahol nincs ilyen szabály, hiány is maradhat; másutt a tartalék nem mehet nulla alá
  for (const u of badA.us.st) if (stNum(badA.w, USPS.indexOf(u.id as (typeof USPS)[number]), 'budget.bal') === 1) assert.ok(u.bud.res >= 0, u.id);
  assert.ok(badA.us.log.e.some((e) => e.k === 'st.budget' && e.why.length >= 3 && /\d/.test(e.why[0])));
});

test('a népszavazás szükséges aránya és engedélyezése a tagállam szabályaiból', () => {
  const { w, us } = world(), day = electionDay(2028);
  assert.equal(S.needOf(w, st('CA'), true), 0.5); assert.equal(S.needOf(w, st('FL'), true), 0.6); assert.equal(S.needOf(w, st('CO'), true), 0.55); assert.equal(S.needOf(w, st('NH'), true), 0.6667); assert.equal(S.needOf(w, st('FL'), false), 0.5);
  assert.ok(S.needOf(w, st('MN'), true) > 0.5 && S.needOf(w, st('MN'), true) < 0.56, 'a választáson szavazók többsége');
  assert.equal(S.amendShare(w, st('GA')), 2 / 3);
  const q = { t: 'próba', day, dom: 0, to: 0.4, need: 0, why: ['1 próba'] };
  assert.equal(S.ballot(w, { ...q, st: st('NY'), k: 'init' }), null, 'New Yorkban nincs választói kezdeményezés'); assert.equal(S.ballot(w, { ...q, st: st('DE'), k: 'ref', con: 1 }), null, 'Delaware-ben az alkotmány népszavazás nélkül módosul');
  assert.equal(S.ballot(w, { ...q, st: st('CA'), k: 'init', day: w.day }), null, 'múltbeli vagy mai nap');
  const b = S.ballot(w, { ...q, st: st('CA'), k: 'init', con: 1 })!; assert.ok(b && b.need === 0.5 && b.sup > 0 && b.sup < 1); assert.equal(S.ballot(w, { ...q, st: st('CA'), k: 'init' }), null, 'azonos tárgy');
  assert.equal(S.ballot(w, { ...q, dom: undefined, to: undefined, st: st('CA'), k: 'init', rule: ['sdr', stRule(w, st('CA'), 'sdr')] }), null, 'változatlan szabály');
  assert.ok(S.ballot(w, { ...q, st: st('CA'), k: 'init', dom: 1 }) && S.ballot(w, { ...q, st: st('CA'), k: 'init', dom: 2 })); assert.equal(us.st[st('CA')].bm.length, CAPS.bm); assert.equal(S.ballot(w, { ...q, st: st('CA'), k: 'init', dom: 3 }), null, 'betelt keret'); assert.deepEqual(own(w), []);
});

/** Biztosan elfogadott vagy elutasított kérdés: a szavazás napjáig a kulcsot addig léptetjük, amíg a kívánt eredmény kijön (a sorsolás a kulcstól függ, a mechanizmust nem érinti). */
function voteUntil(code: string, make: (w: World) => Parameters<typeof S.ballot>[1], want: boolean): { w: World; us: UsState } {
  for (let n = 0; n < 60; n++) {
    const { w, us } = world(); us.x!.states!.n = 1000 * n; const b = S.ballot(w, make(w)); assert.ok(b); w.day = b.day; unscheduleIf(w, 'ballot', () => true); isolate(['states', 'rules']); try { run('due:ballot', w, `${code}:${b.id}`, b.day); } finally { isolate(null); }
    assert.equal(us.st[b.st].bm.length, 0); assert.equal(us.el.bh.length, 1); if ((us.el.bh[0].ok === 1) === want) return { w, us };
  }
  throw new Error('a kívánt eredmény 60 sorsolásból sem jött ki');
}
test('elfogadott szabályreform: kifejezett szavazás, a soron lévő választás utáni hatály, alkotmányos zárolás; elutasított kérdésnél semmi sem változik', () => {
  const day = electionDay(2028), i = USPS.findIndex((_, k) => stRule(BASE, k, 'red.leg') === 'l' && stRule(BASE, k, 'red.cong') === 'l' && stRule(BASE, k, 'init.con') === 'd' && S.needOf(BASE, k, true) === 0.5), code = USPS[i], mk = () => ({ st: i, k: 'init' as const, t: 'független bizottság', con: 1 as const, day, rule: ['red.leg', 'c'] as [string, string], need: 0, why: ['1 próba'] });
  const no = voteUntil(code, () => ({ ...mk(), rule: ['leg.sys', 'pr'] as [string, string] }), false); assert.equal(no.us.x!.states!.pr.length, 0); assert.equal(no.us.st[i].am, 0); assert.equal(stRule(no.w, i, 'leg.sys'), 'smd');
  const { w, us } = voteUntil(code, mk, true); assert.equal(us.st[i].am, 1); assert.equal(stRule(w, i, 'red.leg'), 'l', 'a választás napján még a régi szabály él'); assert.equal(us.x!.states!.pr.length, 1); assert.ok(us.x!.states!.pr[0].d > day);
  assert.ok(us.log.e.some((e) => e.k === 'st.amend' && /elfogadva/.test(e.t) && /szükséges arány/.test(e.why[0])));
  w.day = dayOf(2028, 12, 1); alone(w, 1); assert.equal(stRule(w, i, 'red.leg'), 'c'); assert.equal(stRule(w, i, 'red.cong'), 'c'); assert.equal(us.x!.states!.pr.filter((p) => p.st === i && p.k === 'red.leg').length, 0); assert.equal(us.st[i].lock?.['red.leg'], w.day + 36525); assert.deepEqual(own(w), []);
});
test('a zárolt szabályt törvényi szavazás nem módosítja, alkotmányos igen', () => {
  const { w, us } = world(), i = st('CA'), v = stRule(w, i, 'rcv') === 's' ? '0' : 's'; setRule(w, i, 'rcv', v, ['1 próba'], { lock: w.day + 36525 }); assert.ok(us.st[i].lock?.rcv);
  const back = { st: i, k: 'init' as const, t: 'próba', day: electionDay(2028), rule: ['rcv', v === 's' ? 'b' : 's'] as [string, string], need: 0, why: ['1 próba'] };
  assert.equal(S.ballot(w, back), null); assert.ok(S.ballot(w, { ...back, con: 1 }));
});
test('a cikluskorlát csak a korlát hosszának letelte után köt: futó megbízatást nem rövidít és nem hosszabbít', () => {
  const day = electionDay(2028), i = st('WA'); const { w, us } = voteUntil('WA', () => ({ st: i, k: 'init', t: 'cikluskorlát', day, rule: ['leg.limit.l', 'y12'], need: 0, why: ['1 próba'] }), true);
  const p = us.x!.states!.pr[0]; assert.equal(p.k, 'leg.limit.l'); assert.ok(p.d > electionDay(2040) && p.d < dayOf(2041, 1, 1), 'hatály: ' + ymd(p.d).y); assert.equal(termLimit(w, OF.leg(i, 'L', 0)), 0, 'az elfogadás évében még nincs korlát');
  assert.match(us.log.e.at(-1)!.fx!.join(' '), /2041\. évtől/); const end = us.st[i].off.G.until; w.day = dayOf(2040, 12, 1); alone(w, 1); assert.equal(termLimit(w, OF.leg(i, 'L', 0)), 6); assert.equal(termLimit(w, OF.leg(i, 'U', 0)), 3); assert.equal(us.st[i].off.G.until, end);
});

test('visszahívás: valós tisztségviselő és kormányzó ellen nem írható ki; a tisztség gazdájának változása tárgytalanná teszi', () => {
  const { w, us } = world(), day = electionDay(2028), q = { k: 'recall' as const, t: 'visszahívás', day, need: 0, why: ['1 próba'] }; let real = 0;
  us.st.forEach((u, i) => { for (const k of ['G', 'LG', 'AG', 'SS'] as const) if (isReal(u.off[k]?.h)) { real++; assert.equal(S.ballot(w, { ...q, st: i, of: OF.st(k, i) }), null); } }); assert.ok(real > 100);
  isolate(['seats', 'people', 'states']); try {
    const i = us.st.findIndex((u, k) => stNum(w, k, 'recall') === 1 && !!u.off.AG && !isReal(u.off.AG.h)) , at = i >= 0 ? i : st('CA'), of = OF.st('AG', at); if (i < 0) return;
    if (!isFict(us.st[at].off.AG.h)) { const p = create(w, { st: at, party: A, key: 'próba' } as Parameters<typeof create>[1])!; seat(w, of, p.id, A, { by: 'app', why: ['1 próba'] }); }
    assert.ok(S.ballot(w, { ...q, st: at, of })); vacate(w, of, 'resign', { why: ['1 próba'] }); assert.equal(us.st[at].bm.length, 0); assert.equal(dueList(us, 0, Infinity, ['ballot']).length, 0); assert.notEqual(isFict(holder(us, of)?.h), true);
  } finally { isolate(null); }
});

test('a tagállami bíróság döntése az összetételtől és az iránytól függ, ismételt kérdésre azonos, és nem ír az állapotba', () => {
  const { w, us } = world(), i = st('WI'), before = JSON.stringify(us), rate = (ct: number, dir: number): number => { us.st[i].ct = ct; let n = 0; for (let k = 0; k < 400; k++) if (S.stateCourt(w, i, dir, 'ügy' + k)) n++; return n / 400; }, ct = us.st[i].ct;
  assert.ok(rate(1, -1) > 0.65 && rate(1, 1) < 0.25 && rate(0, 1) > 0.65 && rate(0, -1) < 0.25); assert.equal(rate(0.5, 1), rate(0.5, 1)); us.st[i].ct = ct; assert.equal(JSON.stringify(us), before);
});

test('szövetségi törvény a hatáskör arányában közelíti a távol álló tagállamokat; bírósági döntés a tagállam politikáját mozdítja', () => {
  const { w, us } = world(), d = 5, pol = us.st.map((u) => u.pol[d]); us.fed.pw[d] = 0.8;
  us.fed.done.push({ id: 'próba', k: 'law', t: 'környezetvédelmi előírások', by: A, ch: 'H', dom: d, to: 0.2, wt: 1, d0: w.day, st: 'done', due: w.day, res: 'law', d1: w.day, why: ['1 próba'] });
  isolate(['states']); try { note(w, 'law', 'próba'); } finally { isolate(null); } us.st.forEach((u, i) => { if (pol[i] > 0.4) assert.ok(u.pol[d] < pol[i] && u.pol[d] > pol[i] - 0.06, u.id); if (Math.abs(pol[i] - 0.2) < 0.1) assert.equal(u.pol[d], pol[i]); });
  assert.equal(us.log.e.at(-1)!.k, 'fedst');
  const i = st('TX'), x = us.st[i].pol[7]; S.applyPolicy(w, i, 7, x - 0.1, 'court', ['a döntés 1 területet érint']); assert.ok(Math.abs(us.st[i].pol[7] - (x - 0.1)) < 1e-4); assert.equal(us.log.e.at(-1)!.k, 'st.court'); assert.throws(() => S.applyPolicy(w, i, 12, 0.5, 'law', ['1']));
});

test('a szövetségi hatáskör szűkíti a tagállami törvény mozgásterét', () => {
  const at = (pw: number): number => { const { w, us } = world(), i = st('CA'); us.fed.pw[8] = pw; us.fed.pol[8] = 0.5; us.st[i].pol[8] = 0.45; S.applyPolicy(w, i, 8, 0, 'law', ['1 próba']); return us.st[i].pol[8]; }; assert.ok(at(1) > at(0) + 0.1);
});

test('önálló futás 24 éven át: érvényes állapot, okok, korlátok, a szórás nem omlik össze, valós személy sehol', () => {
  const { w, us } = world(), s0 = DOMAINS.map((_, d) => S.spread(us, d)).reduce((a, b) => a + b, 0) / 12; let ap = 0, n = 0;
  alone(w, 288, () => { if (ymd(w.day).m === 1) assert.deepEqual(own(w), []); for (const u of us.st) if (u.k === 'state') { ap += u.ap; n++; } });
  const s1 = DOMAINS.map((_, d) => S.spread(us, d)).reduce((a, b) => a + b, 0) / 12; assert.ok(s1 > 0.6 * s0 && s1 < 2 * s0, `szórás ${s0} → ${s1}`); assert.ok(ap / n > 42 && ap / n < 60, 'átlagos megítélés ' + ap / n);
  const mine = us.log.e.filter((e) => /^(st\.(law|veto|budget|ballot|court|rule|amend)|fedst)$/.test(e.k)); assert.ok(mine.length > 60); for (const e of mine) { assert.ok(e.why.length > 0 && e.why.some((x) => /\d/.test(x)), e.t); assert.ok(!(e.a ?? []).some(isReal)); }
  assert.ok(us.el.bh.length <= CAPS.bh && us.el.bh.length > 20); assert.ok(us.x!.states!.pr.length < 120); const c = us.log.s, laws = (c['st.law.n'] ?? 0) / 50 / 24; assert.ok(laws > 1.2 && laws < 6, 'törvény tagállamonként és évente: ' + laws);
  const okI = c['st.bm.init.ok'] / (c['st.bm.init.ok'] + c['st.bm.init.no']), okR = c['st.bm.ref.ok'] / (c['st.bm.ref.ok'] + c['st.bm.ref.no']); assert.ok(okI > 0.35 && okI < 0.7, 'kezdeményezések elfogadási aránya: ' + okI); assert.ok(okR > 0.45 && okR < 0.85, 'kiírt kérdések elfogadási aránya: ' + okR);
});

test('ugyanaz a mag és ugyanaz a mentés azonos pályát ad', () => {
  const a = world(), b = world(); alone(a.w, 30); alone(b.w, 17); const c = { w: JSON.parse(JSON.stringify(b.w)) as World }; alone(b.w, 13); alone(c.w, 13);
  assert.equal(JSON.stringify(a.us), JSON.stringify(b.us)); assert.equal(JSON.stringify(a.us), JSON.stringify(c.w.us));
});

test('a havi lépés költsége 56 egységre: legfeljebb 1,5 ms processzoridő (vagy a gép mért alapsebességéhez arányos)', () => {
  const { w } = world(); alone(w, 24); const loop = (): number => { const t = process.cpuUsage(); let s = 0; for (let i = 0; i < 4e6; i++) s += Math.sqrt(i ^ (s | 0)); const u = process.cpuUsage(t); assert.ok(s !== 0); return u.user / 1000; }, ref = Math.min(loop(), loop(), loop());
  const t = process.cpuUsage(); alone(w, 120); const u = process.cpuUsage(t), ms = u.user / 1000 / 120; assert.ok(ms < 1.5 || ms < 0.15 * ref, `havi lépés: ${ms.toFixed(2)} ms, viszonyítási kör: ${ref.toFixed(1)} ms`);
});

test('a teljes modellben a tagállami lépések hibátlanul futnak a választásokon és az első ciklusváltáson át', () => {
  const { w, us } = world(); labRun(w, 1.1); while (ymd(w.day).y < 2029 || ymd(w.day).m < 3) labStep(w);
  assert.deepEqual(validate(w), []); assert.equal(us.log.bad, 0); assert.ok(us.el.bh.length > 0); assert.ok((us.log.s['st.law.n'] ?? 0) > 60);
});

test('a választást érintő szabály változása nem lép hatályba olyan verseny közben, amely az előválasztáson már túl van; más szabály és az eldőlt verseny nem vár', () => {
  const { w, us } = world(), tx = st('TX'), pr = us.x!.states!.pr, cur = String(stRule(w, tx, 'prim.type')), to = cur === 't2' ? 'o' : 't2', day = nextMonth(nextMonth(w.day)) + 17, hr = stNum(w, tx, 'home.rule') > 0.5 ? 0.25 : 0.75;
  // időközi választás a tagállamban: az előválasztás megvolt, a választás napja a harmadik hónapba esik
  us.el.races.push({ id: `H:TX-1@${day}`, of: 'H:TX-1', lv: 'F', st: tx, u: 'cd0:TX-1', day, stg: 'gen', sp: 1, c: [{ p: 'f1', pa: A, q: 0, m: 0, pr: 0.46, w: 1 }, { p: 'f2', pa: A, q: 0, m: 0, pr: 0.32, w: 1 }] });
  pr.push({ d: w.day, st: tx, k: 'prim.type', v: to, why: ['1 próba'] }, { d: w.day, st: tx, k: 'home.rule', v: hr, why: ['1 próba'] });
  alone(w, 1); assert.equal(String(stRule(w, tx, 'prim.type')), cur, 'a futó verseny alatt a régi szabály él'); assert.equal(String(stRule(w, tx, 'prim.type.house')), String(stRule(BASE, tx, 'prim.type.house')));
  assert.equal(stNum(w, tx, 'home.rule'), hr, 'a választást nem érintő szabály nem vár'); const mine = (): number[] => us.x!.states!.pr.filter((p) => p.st === tx && p.k === 'prim.type').map((p) => p.d); assert.deepEqual(mine(), [day + 1]); assert.deepEqual(own(w), []);
  alone(w, 1); assert.equal(String(stRule(w, tx, 'prim.type')), cur); assert.deepEqual(mine(), [day + 1]);
  // a verseny a harmadik hónapban eldől: a következő havi lépés hatályba lépteti a változást, a társszabályokkal együtt
  us.el.races.find((r) => r.id === `H:TX-1@${day}`)!.stg = 'done'; alone(w, 1); assert.equal(String(stRule(w, tx, 'prim.type')), to); assert.equal(String(stRule(w, tx, 'prim.type.house')), to); assert.deepEqual(mine(), []); assert.deepEqual(own(w), []);
  // második forduló előtt álló verseny ugyanígy véd; a még csak mezőnyt gyűjtő és az előválasztás nélküli, szavazás előtt álló verseny nem
  const v = world(), d2 = nextMonth(v.w.day) + 20; v.us.el.races.push({ id: `H:TX-2@${d2 - 30}`, of: 'H:TX-2', lv: 'F', st: tx, u: 'cd0:TX-2', day: d2 - 30, rd: d2, stg: 'run', c: [] }, { id: `H:TX-3@${d2 + 200}`, of: 'H:TX-3', lv: 'F', st: tx, u: 'cd0:TX-3', day: d2 + 200, stg: 'field', c: [] }, { id: `H:TX-4@${d2 + 200}`, of: 'H:TX-4', lv: 'F', st: tx, u: 'cd0:TX-4', day: d2 + 200, stg: 'gen', c: [{ p: 'f3', pa: A, q: 0, m: 0 }] });
  v.us.x!.states!.pr.push({ d: v.w.day, st: tx, k: 'prim.type', v: to, why: ['1 próba'] }); alone(v.w, 1); assert.equal(String(stRule(v.w, tx, 'prim.type')), cur); assert.deepEqual(v.us.x!.states!.pr.filter((p) => p.st === tx && p.k === 'prim.type').map((p) => p.d), [d2 + 1]);
  alone(v.w, 1); assert.equal(String(stRule(v.w, tx, 'prim.type')), to, 'a második forduló napja után a mezőnyt gyűjtő verseny már nem tartja vissza');
});
