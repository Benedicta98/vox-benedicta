/**
 * Az intézményi hullám bírálatának megállapításaihoz tartozó próbák: a rendes elnökváltás naplója, a vezetők eredetjelölése, az egyhangú szavazási cellák, a kezdőértékek eredete, az egymást fedő válságok,
 * az ellenőrzők érzékenysége, az elfogadott módosítások tényleges hatása, a helyi pénzügyek emlékezete, a megtagadás feladásának feltételei, a lezárt ügyek ritkítása és a pártok tanulása.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { DOMAINS, type UsMeasure, type UsState } from '../src/usa/types.ts';
import { dayOf } from '../src/core/calendar.ts';
import { initUs, usLoad, validate } from '../src/usa/index.ts';
import { labRun, labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isolate, note, run } from '../src/usa/hooks.ts';
import { isReal } from '../src/usa/log.ts';
import { BASIS_HU } from '../src/usa/util.ts';
import { cityFin, decQ } from '../src/usa/cols.ts';
import { USPS } from '../src/usa/office.ts';
import { setRule } from '../src/usa/rules.ts';
import { isFict } from '../src/usa/people.ts';
import { publicIdeal } from '../src/usa/parties.ts';
import * as D from '../src/usa/data.ts';
import * as C from '../src/usa/congress.ts';
import * as F from '../src/usa/federalism.ts';
import * as S from '../src/usa/states.ts';
import * as L from '../src/usa/local.ts';
import * as E from '../src/usa/evolution.ts';
import { valence } from '../src/usa/race.ts';
import { startDays } from '../src/usa/start.ts';

setStrict(true);
const make = (seed: string): World => { const w = newGame({ seed, mode: 'observer', country: 'HUN' }); initUs(w); return w; };
const copy = (w: World): World => { const c = JSON.parse(JSON.stringify(w)) as World; usLoad(c); return c; };
const START = make('w3-biralat'), START_TXT = JSON.stringify(START), fresh = (): World => copy(JSON.parse(START_TXT) as World);
const mean = (a: readonly number[]): number => a.reduce((s, x) => s + x, 0) / a.length, sd = (a: readonly number[]): number => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const corr = (a: readonly number[], b: readonly number[]): number => { const x = mean(a), y = mean(b); return mean(a.map((v, i) => (v - x) * (b[i] - y))) / (sd(a) * sd(b) || 1); };

/** Egy két évig futó világ: közben a szavazási cellák ellenőrzése, és pillanatképek az új Kongresszus, illetve a beiktatás előtti napról. */
let CONG = '', INAUG = '', CELLS = 0, STALL = 0; const FLAT: string[] = [], GONE: string[] = [];
function term(): void {
  if (INAUG) return; const w = fresh(), us = w.us!, seen = new Set<string>(), stuck = new Map<string, number>(), hung = (m: UsMeasure): boolean => !m.nom && (m.res === 'blocked' || m.res === 'failed');
  while (w.day < dayOf(2029, 1, 19)) {
    labStep(w); if (w.day === dayOf(2029, 1, 2)) CONG = JSON.stringify(w);
    for (const m of us.fed.done) if (hung(m) && !stuck.has(m.id)) { stuck.set(m.id, m.d1!); STALL++; }
    if (w.day % 30 === 0) { const have = new Set(us.fed.done.map((m) => m.id)), other = us.fed.done.some((m) => !hung(m) && m.d1! < w.day - 60); for (const [id, d] of stuck) if (other && d > w.day - C.STALL_DAYS && !have.has(id)) { GONE.push(id); stuck.delete(id); } }
    for (const m of [...us.fed.msr, ...us.fed.done]) for (const s of Object.keys(m.v ?? {})) {
      const k = m.id + '/' + s; if (seen.has(k)) continue; seen.add(k); const v = m.v![s], G = Object.keys(v), ch = s === 'hf' || s === 'ov.h' ? us.fed.hou : us.fed.sen, own = new Set(G);
      if (m.d1 !== undefined && m.d1 < w.day) continue; // csak az aznapi szavazás vethető össze a mai összetétellel
      for (const g of G) { const real = ch.some((x) => isReal(x.h) && (g === 'oth' ? !own.has(x.p) : x.p === g)); if (!real) continue; CELLS++; if (G.length > 1 && (v[g][0] === 0 || v[g][1] === 0)) FLAT.push(`${k}/${g} ${v[g].join('–')}`); }
    }
  }
  INAUG = JSON.stringify(w);
}

test('rendes elnökváltás: egyetlen beiktatási bejegyzés, a kabinet egyszer zárul, és az ügyvezető elnökről szóló szöveg nem jelenik meg', () => {
  term(); let other = 0;
  for (const swap of [false, true]) {
    const w = copy(JSON.parse(INAUG) as World), us = w.us!, was = us.fed.pres.p; assert.equal(us.el.ec?.stg, 'done', 'az elektori eljárás lezárult'); const win = us.nx.find((e) => e.of === 'P')!.p, adm = us.x!.executive!.adm;
    // a másik futásban a leköszönő kormányzat a győztes ellenfeléé, illetve a győztesé: így mindkét szövegváltozat előáll
    if (swap) { const p = was === win ? us.env.top.find((x) => x !== win)! : win; us.fed.pres.p = p; adm.p = p; us.sv++; } const before = us.fed.pres.p;
    labStep(w); const I = us.log.e.filter((e) => e.d === w.day && e.k === 'inaug' && !e.a?.length); assert.equal(I.length, 1, I.map((e) => e.t).join(' | '));
    assert.ok(!/Képviselőház által megválasztott|ügyvezető/.test(I[0].t), I[0].t); assert.equal(/másik párthoz került/.test(I[0].t), before !== win, I[0].t); if (before !== win) other++; else assert.match(I[0].t, /azonos párt/);
    assert.ok(us.log.e.filter((e) => e.d === w.day && e.k === 'cab' && /megbízatása lejárt/.test(e.t) && !e.a?.length).length <= 1); assert.equal(us.log.e.filter((e) => e.d === w.day && e.k === 'cab' && /jelölést a Szenátusnak/.test(e.t)).length, 1);
    assert.equal(us.x!.executive!.adm.p, win); assert.deepEqual(validate(w), []);
  }
  assert.equal(other, 1);
});

test('a posztját a 121. Kongresszusban megtartó valós vezető szimulált folytatás, nem a kezdőnap előtti bejelentés vetítése', () => {
  term(); const w = copy(JSON.parse(CONG) as World), us = w.us!, next = us.nx.filter((e) => e.of.startsWith('H:')), n: Record<string, number> = {}; for (const e of next) n[e.p] = (n[e.p] ?? 0) + 1;
  const maj = Object.keys(n).sort((a, b) => n[b] - n[a])[0], keep = next.find((e) => isReal(e.h) && e.p === maj && us.fed.hou.some((s) => s.h === e.h)); assert.ok(keep, 'újraválasztott valós képviselő'); us.fed.lead.spk = keep.h; us.x!.congress!.lead.spk = { p: maj, s: 'pend', d: us.fed.cong.from };
  labStep(w); assert.equal(us.fed.cong.no, 121); assert.equal(us.fed.lead.spk, keep.h); assert.equal(C.leadInfo(us, 'spk')!.s, 'cont'); for (const k of Object.keys(us.fed.lead)) { const i = C.leadInfo(us, k); if (i) { assert.equal(isReal(us.fed.lead[k]), i.s === 'cont', k); assert.ok(C.LEADBY_HU[i.s]); } }
  const e = us.log.e.find((x) => x.d === w.day && x.t.startsWith('Házelnök-választás'))!; assert.match(e.t, /hivatalban lévő házelnöke marad/); assert.notEqual(e.src, 'pend'); assert.deepEqual(validate(w), []);
  us.x!.congress!.lead.spk.s = 'pend'; assert.ok(validate(w).some((x) => x.includes('nem lehet az eredet')));
});

test('valós tagot tartalmazó szavazási cella soha nem egyhangú (kivéve, ha a teljes kamara az)', () => { term(); assert.ok(CELLS > 40, String(CELLS)); assert.deepEqual(FLAT, []); });

test('minden intézményi kezdőértéknek van eredetjelölése; a jelölés megegyezik az adatcsomag tényleges adataival, és szimulált változás után „sim”', () => {
  const w = fresh(), us = w.us!, ok = (b: string): void => assert.ok(Object.hasOwn(BASIS_HU, b), b);
  for (let d = 0; d < DOMAINS.length; d++) { assert.equal(C.polSrc(us, d), 'asm'); assert.equal(F.pwSrc(us, d), 'asm'); }
  for (const k of ['rev', 'out', 'debt', 'lim'] as const) assert.equal(C.budSrc(w, k), 'est'); assert.equal(C.budSrc(w, 'until'), 'doc');
  const court = D.stateCourts(); us.st.forEach((u, st) => {
    const b = court.find((c) => c.st === st)?.balance; assert.equal(S.courtBasis(us, st), b && b.d + b.r + b.ind > 0 ? 'doc' : 'est', u.id); assert.equal(S.budBasis(us, st, 'res'), 'asm'); for (const k of ['rev', 'exp', 'tax', 'sh'] as const) ok(S.budBasis(us, st, k));
    // a mutatóra hivatkozó címke csak ott áll, ahol a mutató létezik (a főváros jóléti kiadása nincs az adatcsomagban)
    if (st < 51) { assert.equal(S.polBasis(us, st, 1), D.stFinState('wel')[st] > 0 ? 'ind' : 'hist', u.id + ' jólét'); assert.equal(S.polBasis(us, st, 7), 'hist'); assert.equal(S.polBasis(us, st, 0), 'ind'); } else for (let d = 0; d < 12; d++) assert.equal(S.polBasis(us, st, d), 'none');
  });
  assert.ok(us.st.some((_, st) => S.courtBasis(us, st) === 'est') && us.st.some((_, st) => S.budBasis(us, st, 'rev') === 'doc'));
  us.loc.city.forEach((_, i) => { const s = L.cityFinance(i).src; assert.equal(L.cityBasis(us, i, 'debt'), s === 'none' ? 'asm' : s); for (const f of ['bal', 'pol', 'ap', 'cf'] as const) ok(L.cityBasis(us, i, f)); });
  for (const [c, n] of [['cty.fis', us.cty.fis.length / 2], ['cty.pol', us.cty.pol.length / 2], ['t2.fis', us.loc.t2.fis.length / 2], ['sb.fis', us.loc.sb.fis.length / 2], ['sb.ten', us.loc.sb.ten.length / 2]] as const) for (let i = 0; i < n; i++) ok(L.colBasis(us, c, i));
  const lay = Object.values(startDays()[0].layers); assert.ok(lay.filter((v) => v === 'asm').length >= 5); assert.ok(Object.keys(startDays()[0].layers).some((k) => k.includes('hatásköri')));
  C.applyPolicy(w, 3, us.fed.pol[3] + 0.03, 'court', ['1 próba']); assert.equal(C.polSrc(us, 3), 'sim'); F.shift(w, 2, 0.05, ['1 próba']); assert.equal(F.pwSrc(us, 2), 'sim');
  while (w.day < dayOf(2028, 1, 2)) labStep(w); assert.equal(C.budSrc(w, 'rev'), 'sim'); assert.equal(S.courtBasis(us, 0), 'sim'); assert.equal(L.colBasis(us, 'cty.fis', 0), 'sim'); assert.equal(S.budBasis(us, 4, 'rev'), 'sim');
});

/** Három év után: kitalált elnök és kormányzók. */
let LATER = ''; const later = (): World => { if (!LATER) { term(); const w = copy(JSON.parse(INAUG) as World); while (w.day < dayOf(2030, 3, 5)) labStep(w); LATER = JSON.stringify(w); } return copy(JSON.parse(LATER) as World); };

test('másik válság mögött várakozó megtagadási válság a megtagadás idején újra megnyílik, a valódi döntő tisztséggel', () => {
  const w0 = later(), g0 = w0.us!.st.findIndex((u) => u.k === 'state' && isFict(u.off.G!.h)); assert.ok(isFict(w0.us!.fed.pres.h) && g0 >= 0);
  for (const office of ['P', 'G:' + w0.us!.st[g0].id]) {
    const of = office, w = later(), us = w.us!, X = us.x!.evolution!, h = of === 'P' ? us.fed.pres.h : us.st[g0].off.G!.h; delete us.evo.cr; delete X.cr; X.wait = [];
    us.x!.federalism!.df = { u: of === 'P' ? 'US' : us.st[g0].id, of, h, sev: 0.9, d0: w.day, dom: 0, to: 0.5, dir: 1, why: ['1 próba'] };
    E.crisis(w, 'debt', 0.5, ['1 próba']); note(w, 'crisis', 'court:' + of); assert.equal((us.evo as { cr?: { k: string } }).cr?.k, 'debt'); assert.equal(X.wait.length, 1);
    const ap = us.env.ap; E.endCrisis(w, ['1 próba']); assert.equal((us.evo as { cr?: { k: string } }).cr?.k, 'court', of); assert.ok(X.cr!.startsWith(of + '|'), X.cr); assert.equal(us.env.ap < ap, of === 'P', 'a kormányzó megtagadása nem az elnököt terheli'); assert.deepEqual(validate(w), []);
    // ha a megtagadás megszűnt, a sorban álló ügy nem nyílik meg
    delete us.evo.cr; delete X.cr; E.crisis(w, 'debt', 0.5, ['1 próba']); note(w, 'crisis', 'court:' + of); delete us.x!.federalism!.df; E.endCrisis(w, ['1 próba']); assert.equal(us.evo.cr, undefined);
  }
});

test('a megtagadás feladásának esélye az állapotból következik: a megítélés, a törvényhozás és a bíróság szerint változik, és a naplóban számszerű oka van', () => {
  const w = later(), us = w.us!, q = (sev = 0.5, d0 = w.day): F.FsDefiance => ({ u: 'US', of: 'P', h: us.fed.pres.h, sev, d0, dom: 0, to: 0.5, dir: 1, why: ['1 próba'] }), p = (x = q()): number => F.complyChance(us, x, w.day).p;
  const at = (ap: number): number => { us.env.ap = ap; return p(); }; assert.ok(at(30) > at(50) && at(50) > at(65)); us.env.ap = 45; const own = us.fed.pres.p, opp = us.env.top.find((x) => x !== own)!, keep = us.fed.ctl;
  us.fed.ctl = { h: [own], s: [own] }; const lone = p(); us.fed.ctl = { h: [opp], s: [opp] }; const two = p(); us.fed.ctl = keep; assert.ok(two > lone * 1.5, `${lone} ${two}`); assert.ok(p(q(0.9)) < p(q(0.3))); assert.ok(p(q(0.5, w.day - 900)) > p());
  us.env.ap = 20; us.fed.ctl = keep; us.x!.federalism!.df = q(0.2, w.day - 800); let e; for (let i = 0; i < 900 && us.x!.federalism!.df; i++) { labStep(w); e = us.log.e.filter((x) => x.d === w.day && /véget ért a bírósági döntés/.test(x.t)).at(-1); }
  assert.ok(e && (/havi esélye \d+%/.test(e.why.join()) || /más tölti be/.test(e.why.join())), e?.why.join(' | '));
});

test('az ellenőrzők jelzik a körzeteltolás, a népszámlálás, a gazdátlan naptári tételek, a vonzerőoszlop és a leállások hibáit', () => {
  const w0 = fresh(); assert.equal(w0.us!.x!.states!.va.length, 56, 'a vonzerőoszlop már a kezdőnapon létezik'); assert.deepEqual(validate(w0), []); const old = JSON.parse(START_TXT) as World; delete (old.us!.x!.states as Partial<S.StatesExt>).va; usLoad(old); assert.deepEqual(old.us!.x!.states!.va, new Array(56).fill(0));
  const w = later(); assert.deepEqual(validate(w), []); const T = JSON.stringify(w);
  const bad = (what: string, f: (us: UsState, w: World) => void): void => { const v = JSON.parse(T) as World; f(v.us!, v); assert.ok(validate(v).length > 0, 'nem jelzett hiba: ' + what); };
  const ch = (us: UsState) => us.st[USPS.indexOf('PA')].leg[0], n = ((): number => { const [a, b] = D.unitRange(ch(w.us!).k === 'U' ? 'sldu' : 'sldl', USPS.indexOf('PA')); return b - a; })();
  { const v = JSON.parse(T) as World; ch(v.us!).ln = 'f'.repeat(n); assert.deepEqual(validate(v), [], 'ép eltolásoszlop'); }
  bad('rövid ln', (us) => { ch(us).ln = 'f'.repeat(n - 1); }); bad('idegen jel az ln-ben', (us) => { ch(us).ln = '~' + 'f'.repeat(n - 1); });
  bad('elmaradt népszámlálás', (us) => { us.geo.cen = 2010; us.el.cal = us.el.cal.filter((c) => c[1] !== 'census'); });
  bad('gazdátlan redist', (us) => { us.geo.rd = us.geo.rd.filter((r) => r.st !== 4); us.el.cal.push([99999, 'redist', 'CA:cd']); }); bad('gazdátlan rat', (us) => { us.el.cal.push([99999, 'rat', 'am999']); }); bad('gazdátlan szabály', (us) => { us.el.cal.push([99999, 'rat', 'rule:cfin']); });
  bad('rövid va', (us) => { us.x!.states!.va = [1]; }); bad('nagy va', (us) => { us.x!.states!.va[2] = 900; }); bad('hosszú leálláslista', (us) => { while (us.fed.bud.hist.length < 200) us.fed.bud.hist.push([2030, 1]); });
});

const CUTS: string[][] = [];
test('a kiegyensúlyozott költségvetés módosítása a hiányt ténylegesen leépíti, visszaesésben felmentés adható, és nem az elnök megítélését terheli', () => {
  const go = (on: boolean): { w: World; gap: number; debt: number } => {
    const w = later(), us = w.us!; if (on) { const ap = us.env.apd[6]; assert.ok(E.startAmendment(w, 'bba', 'convention', '', ['1 próba'])); const a = us.evo.am.at(-1)!; a.stg = 'rat'; delete a.app; a.rat = us.st.map((_, i) => i).filter((i) => us.st[i].k === 'state').slice(0, 40); a.due = w.day + 2000; for (let i = 0; i < 40 && a.stg === 'rat'; i++) labStep(w, { eco: 'flat' }); assert.equal(a.stg, 'ok'); assert.ok(a.fx!.join().includes('egyensúly'), a.fx!.join()); assert.ok(us.env.apd[6] > ap - 3); }
    labRun(w, 9, { eco: 'flat', each: (x) => { for (const e of x.us!.log.e) if (e.d >= x.day - 1 && e.t.startsWith('Költségvetési kiigazítás') && on) CUTS.push(e.why); } }); return { w, gap: us.fed.bud.out - us.fed.bud.rev, debt: us.fed.bud.debt };
  };
  const a = go(false), b = go(true);
  assert.ok(a.gap > 0.035, String(a.gap)); assert.ok(b.gap < 0.012, String(b.gap)); assert.ok(b.debt < a.debt - 0.1, `${a.debt} ${b.debt}`); assert.ok(CUTS.length >= 4 && CUTS.every((y) => y.length >= 2), String(CUTS.length));
  // mély visszaesés: háromötödös felmentés a pénzügyi év végéig; a lépést csak a Kongresszus havi kezelője viszi
  const w = b.w, us = w.us!, eco = w.countries.USA.eco; eco.unemp = eco.nairu + 0.05; eco.growth = -0.03; isolate(['congress']); try { run1(w); } finally { isolate(null); }
  assert.ok((us.x!.congress!.wv ?? 0) > w.day, 'felmentés a pénzügyi év végéig'); assert.ok(us.log.e.some((x) => /felmentést adott/.test(x.t)));
});
function run1(w: World): void { w.day += 30; run('month', w); }

test('a kampányfinanszírozási rend hat a szövetségi versenyekre: a korlát szűkíti a kampánykasszák hatását és a hivatali előnyt, a közfinanszírozás alsó határt ad', () => {
  const w = later(), us = w.us!; let n = 0, less = 0; const of = (v: string, r: (typeof us.el.races)[number], c: (typeof r.c)[number]): Record<string, number> => { setRule(w, -1, 'cfin', v, ['1 próba'], { quiet: 1 }); return valence(w, r, c, 'gen').parts; };
  for (const r of us.el.races.filter((x) => x.lv === 'F' && x.stg !== 'done')) for (const c of r.c) { if (c.out !== undefined) continue; const o = of('open', r, c), l = of('limits', r, c), p = of('public', r, c); if (o.money !== undefined && Math.abs(o.money) > 1e-4) { n++; if (Math.abs(l.money) < Math.abs(o.money) && Math.abs(p.money) <= Math.abs(o.money) + 1e-9) less++; } if (c.inc) assert.ok(l.inc < o.inc && p.inc < o.inc && p.inc > 0.5 * o.inc); }
  assert.ok(n > 20 && less === n, `${less}/${n}`); const go = (v: string): string => { const x = later(); setRule(x, -1, 'cfin', v, ['1 próba'], { quiet: 1 }); while (x.day < dayOf(2030, 11, 12)) labStep(x); return JSON.stringify(x.us!.el.hist.at(-1)); }; assert.notEqual(go('limits'), go('public'));
});

test('a helyi pénzügyek nem térnek vissza örökké a kezdőnapi térképhez, de a szórásuk nem tűnik el', () => {
  const w = fresh(), us = w.us!, gov = D.countyCols().gov, read = (): number[][] => [us.loc.city.map((c) => cityFin(c).debt), Array.from(decQ('cty.fis', us.cty.fis)).filter((_, i) => gov[i] === 1), Array.from(decQ('t2.fis', us.loc.t2.fis)), Array.from(decQ('sb.fis', us.loc.sb.fis))], a = read();
  isolate(['local']); let at20: number[][] = []; try { for (let y = 2028; y < 2098; y++) { for (let m = 1; m <= 12; m++) { w.day = dayOf(y, m, 1); run('month', w); if (m === 1) run('year', w); us.el.cal = us.el.cal.filter((c) => c[1] !== 'ballot'); us.x!.local!.rq = {}; } if (y === 2047) at20 = read(); } } finally { isolate(null); }
  const b = read(); a.forEach((x, i) => { const c1 = corr(x, at20[i]), c2 = corr(x, b[i]), k = sd(b[i]) / sd(x); assert.ok(c2 < 0.5 && c2 < c1, `${i}: ${c1.toFixed(2)} → ${c2.toFixed(2)}`); assert.ok(k > 0.55 && k < 1.8, `${i}: szórásarány ${k.toFixed(2)}`); });
});

test('a lezárt ügyek ritkítása nem törli a két éven belül elakadt szakpolitikai ügyeket, amíg más tétel van', () => { term(); assert.ok(STALL > 5, String(STALL)); assert.deepEqual(GONE, []); });

test('a tartósan ellenzékben lévő nagy párt az átlagos választó felé mozdul, a hivatalt tartósan birtokló távolodik; a hatás a tisztség gazdacseréjével megszűnik', () => {
  const go = (yrs: number): number[] => { const w = later(), us = w.us!, h = us.x!.voters!.hold, m = publicIdeal(us), far = (id: string): number => { const p = us.par.find((x) => x.id === id)!; return Math.sqrt([1, 1, 0.6, 0.8].reduce((s, k, a) => s + k * (p.pos[a] - m[a]) ** 2, 0)); }; const out = us.env.top.find((x) => x !== h.p)!; isolate(['parties']); try { for (let i = 0; i < 48; i++) { w.day += 30; if (yrs) h.d = w.day - Math.round(yrs * 365.25); else h.d = w.day; run('month', w); } } finally { isolate(null); } return [far(out), far(h.p)]; };
  const now = go(0), long = go(16); assert.ok(long[0] < now[0] - 0.01, `ellenzék: ${now[0]} → ${long[0]}`); assert.ok(long[1] > now[1], `kormánypárt: ${now[1]} → ${long[1]}`);
});
