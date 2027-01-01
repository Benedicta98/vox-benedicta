/**
 * A kitalált település integrációs csatornái (terv: D 8, 11.8): minden sorhoz ellentétes világpár – ugyanaz a mag, mindkettőben bekapcsolt modul, egyetlen eltérő bemenet –, a mért különbség előjele és nagysága.
 *
 * Két mérési mód:
 *  - „tartott” motor: a motor moduljai állnak (hooks.ts: isolate), csak a település lép; a bemenet a teljes időszakban áll. Így évek hatása mérhető, és a pár két tagja között semmi más nem tér el;
 *  - élő motor: az eseményhez kötött soroknál (elnökválasztás, törvény, szabályváltozás, népszámlálás, körzetbeosztás) a motor saját függvénye és értesítése váltja ki a hatást.
 * A magok száma a készletben kevés; a laborban `FIC_SEEDS=16` környezeti változóval ugyanez a fájl méri a többet, a számokat a `t.diagnostic` sorok adják.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { dlog } from '../src/core/dmath.ts';
import { initUs, usDay, usLoad, usMonth } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isolate, type Mod } from '../src/usa/hooks.ts';
import { DOMAINS, type UsState } from '../src/usa/types.ts';
import { getQ } from '../src/usa/cols.ts';
import { keys } from '../src/usa/util.ts';
import { countyCols, facesOf } from '../src/usa/data.ts';
import { faceMap, planAt } from '../src/usa/plan.ts';
import { applyPolicy } from '../src/usa/congress.ts';
import { CITY_DIMS } from '../src/usa/local.ts';
import { lean, nudge } from '../src/usa/voters.ts';
import { dissolve, found, statePos } from '../src/usa/parties.ts';
import { person as personOf } from '../src/usa/people.ts';
import { ADULT, ageOf, signOf, type FicState, type TownVote } from '../src/usa/fiction-types.ts';
import { FICTIONS } from '../src/usa/fiction-data.ts';
import { popOf } from '../src/usa/fiction-eco.ts';
import { pupilMoney, schoolQ, yearIncome } from '../src/usa/fiction-town.ts';
import { districts, enlist, enterRace, liveVote, townRule } from '../src/usa/fiction-bridge.ts';
import { buildFiction, ctxLive } from '../src/usa/fiction.ts';

setStrict(true);
const N = Math.max(2, Number(process.env.FIC_SEEDS ?? 2)), IDS = Object.keys(FICTIONS); let base = '';
const made = new Map<string, string>(), town = (w: World): FicState => w.us!.x!.fiction!;
/** Felépített világ magonként; a két szereposztás felváltva. Minden hívás független másolat. */
function built(i: number): World {
  if (!base) { const w = newGame({ seed: 'csat', mode: 'observer', country: 'HUN' }); initUs(w); base = JSON.stringify(w); }
  const k = 'cs' + i; let s = made.get(k); if (!s) { const w = JSON.parse(base) as World; w.us!.seed = k; usLoad(w); buildFiction(w, { id: IDS[i % IDS.length] }); made.set(k, (s = JSON.stringify(w))); } const w = JSON.parse(s) as World; usLoad(w); return w;
}
/** Tartott motor: `months` hónap, a havi lépés előtt `each`. A naptári tételek és a várakozó beiktatások állnak. */
function hold(w: World, months: number, each?: (w: World, m: number) => void, mods: readonly Mod[] = ['fiction']): World {
  const cal = w.us!.el.cal, C = town(w).c; w.us!.x!.proba0 ??= { 'm.profit': C['m.profit'] ?? 0, 'eco.close': C['eco.close'] ?? 0 }; w.us!.el.cal = []; isolate(mods); try { for (let m = 0; m < months;) { w.day++; if (ymd(w.day).d === 1) { each?.(w, m); m++; usMonth(w); } usDay(w); } } finally { isolate(null); w.us!.el.cal = cal.filter((x) => x[0] > w.day); } return w;
}
/** Magonként egy pár: alapvilág és módosított világ; a mért érték különbségei. */
function pairs(months: number, set: (w: World, m: number) => void, read: (w: World) => number, both?: (w: World, m: number) => void, n = N): { d: number[]; a: number[]; mean: number; plus: number } {
  const d: number[] = [], a: number[] = []; for (let i = 0; i < n; i++) { const x = read(hold(built(i), months, both)), y = read(hold(built(i), months, (w, m) => { both?.(w, m); set(w, m); })); d.push(y - x); a.push(x); } return { d, a, mean: d.reduce((p, q) => p + q, 0) / n, plus: d.filter((v) => v > 0).length };
}
const host = (w: World): number => town(w).o.host, st = (w: World): number => countyCols().st[host(w)], dom = (k: (typeof DOMAINS)[number]): number => DOMAINS.indexOf(k), f = (x: number): string => x.toFixed(4);
const say = (t: { diagnostic(m: string): void }, k: string, r: ReturnType<typeof pairs>): void => t.diagnostic(`${k}: átlagos különbség ${f(r.mean)}, növekedés ${r.plus}/${r.d.length} magnál; alapérték ${f(r.a.reduce((p, q) => p + q, 0) / r.a.length)}; magonként ${r.d.map(f).join(' ')}`);
/** Az irány állítása a tartás első hónapjában a motor törvényi függvényével, hogy a naplóbejegyzése is elkészüljön. */
const law = (k: (typeof DOMAINS)[number], by: number) => (w: World, m: number): void => { if (m === 0) applyPolicy(w, dom(k), Math.min(1, Math.max(0, w.us!.fed.pol[dom(k)] + by)), 'law', ['1 próba']); };
const equity = (w: World): number => { const S = town(w); let s = 0; for (const b in S.b) if (S.b[b].loc < 0) s += S.b[b].k - S.b[b].d; return s / 1000; }, from = (w: World, k: string): number => (town(w).c[k] ?? 0) - w.us!.x!.proba0![k], profit = (w: World): number => from(w, 'm.profit') / 1000, closed = (w: World): number => from(w, 'eco.close'); // a két számláló az előtörténetet is tartalmazza: itt csak a mért időszak számít

test('szövetségi oktatáspolitika: a tanulónkénti pénz azonnal, az iskolai minőség négy év alatt követi', (t) => {
  const money = (w: World): number => pupilMoney(ctxLive(w, town(w))); for (const by of [0.2, -0.2]) {
    const w = built(0), m0 = money(w), p0 = w.us!.fed.pol[dom('edu')]; law('edu', by)(w, 0); const d = money(w) - m0, moved = w.us!.fed.pol[dom('edu')] - p0; assert.ok(Math.abs(moved) > 0.1); assert.ok(d * by < 0 && Math.abs(d) > 0.004 * Math.abs(moved) / 0.2, `${by}: ${d}`); t.diagnostic(`irány ${f(moved)} → tanulónkénti pénz ${f(d)}`);
    // a helyi iskolaadó és az összevonás a pár mindkét tagjában áll: a szövetségi rész saját hatása
    const lv = (x: World): void => { for (const s of town(x).s) s.lv = 1; }, r = pairs(48, law('edu', by), (x) => schoolQ(town(x)), lv); say(t, `minőség négy év után (${by})`, r); assert.ok(r.mean * by < 0 && r.d.every((v) => v * by <= 1e-9), String(r.mean));
  }
});

test('szövetségi adó, munkaügy, jólét: cégek tőkéje, eredménye és a jövedelmi szint', (t) => {
  // a cégek csak a létszámukhoz szükséges tőkéig tartják vissza a nyereséget, ezért az adó a nyereségen és a tulajdonosok vagyonán biztosan látszik; a tőkén a cégsorsok eltérése nagyobb lehet a hatásnál: ott csak a mért szám szerepel
  const tax = pairs(12, law('tax', 0.4), profit); say(t, 'adó +0,4 → névvel követett cégek adózott eredménye egy év után, millió dollár', tax); assert.ok(tax.mean > 0 && tax.plus === tax.d.length); say(t, 'adó +0,4 → saját tőke öt év után, millió dollár', pairs(60, law('tax', 0.4), equity));
  const lab = pairs(12, law('labor', 0.3), profit); say(t, 'munkaügy +0,3 → névvel követett cégek összesített eredménye egy év után, millió dollár', lab); assert.ok(lab.mean > 0 && lab.plus === lab.d.length);
  const wel = pairs(24, law('welfare', 0.3), (w) => town(w).e.inc); say(t, 'jólét +0,3 → jövedelmi szint két év után', wel); assert.ok(wel.mean < -0.0005 && wel.plus === 0);
});

test('szövetségi leállás: a tartalék csökken, a kereslet visszaesik, a krónika rögzíti; a leállás után a megelőlegezett összeg visszajön', (t) => {
  const shut = (w: World, m: number): void => { const b = w.us!.fed.bud; if (m < 3) b.shut ??= { from: w.day, k: 'full', blame: 0 }; else delete b.shut; }, res = (w: World): number => town(w).g.res / yearIncome(ctxLive(w, town(w)));
  const r = pairs(3, shut, res); say(t, 'három hónapos leállás → tartalék az évi bevétel arányában', r); assert.ok(r.mean < -0.002 && r.plus === 0); const w = hold(built(0), 3, shut); assert.ok(town(w).L.some((l) => l.k === 'policy' && /leállás/.test(l.t))); assert.ok(town(w).g.x!.adv > 0); hold(w, 1, (x) => { delete x.us!.fed.bud.shut; }); assert.equal(town(w).g.x!.adv, 0);
  const p = pairs(3, shut, profit); say(t, 'leállás → cégek összesített eredménye, millió dollár', p); assert.ok(p.mean < 0);
});

test('tagállami támogatás 25%-os csökkentése: rögzített helyi kulcsok mellett rosszabb iskola, szabad kulcsok mellett magasabb adó; késedelmes költségvetésnél apad a tartalék; a helyi adókorlát fékez', (t) => {
  // az adó saját válasza: a megyei szerződés mindkét tagban zárva van (annak külön próbája van), mert a szerződéskötés más úton fedezi a hiányt
  const alone = (w: World): void => { const S = town(w); S.g.ord[2] = 0; if (S.g.x) S.g.x.it.deal = w.day; }, cut = (w: World): void => { w.us!.x!.local!.a[st(w)] = -25; }, fix = (w: World): void => { const S = town(w); S.g.tau = 0.012; for (const s of S.s) s.lv = 1; };
  const q = pairs(48, cut, (w) => schoolQ(town(w)), fix); say(t, 'támogatás −25%, rögzített kulcsok → iskolai minőség négy év után', q); assert.ok(q.mean < -0.005 && q.plus === 0);
  const own = (w: World): number => { const S = town(w); return dlog(S.g.tau) + dlog(S.s[0].lv); }, a = pairs(48, cut, own, alone); say(t, 'támogatás −25%, szabad kulcsok → ln(adókulcs · iskolaadó)', a); assert.ok(a.mean > 0.02 && a.plus === a.d.length);
  const late = pairs(3, (w) => { w.us!.st[st(w)].bud.late = 1; }, (w) => town(w).g.res); say(t, 'három hónapig késedelmes tagállami költségvetés → tartalék', late); assert.ok(late.mean < -0.005 && late.plus === 0);
  // közvetlen hatás: a korlát alatt egyetlen testületi döntés sem emel 2%-nál többet, legfeljebb elfogadott népszavazás (a tűrés a kulcs tárolásának kerekítése); korlát nélkül előfordul nagyobb lépés. (A két év végi kulcs magonként mindkét irányba eltérhet, mert a későbbi szavazások mások.)
  const cap = (w: World): void => { w.us!.x!.local!.pe = [[st(w), CITY_DIMS.indexOf('tax'), w.day, w.us!.env.top[0]]]; }, poor = (w: World): void => { cut(w); alone(w); town(w).g.res = 0; town(w).g.ql = town(w).g.ql.map(() => 0.3); }, yes = (w: World): number => town(w).c['ref.yes'] ?? 0, D: number[] = [];
  const go = (i: number, on: boolean): { w: World; top: number } => { const w = built(i); let top = 0, was = town(w).g.tau, y = yes(w); hold(w, 24, (q) => { const now = town(q).g.tau; if (yes(q) === y) top = Math.max(top, dlog(now / was)); was = now; y = yes(q); poor(q); if (on) cap(q); }); return { w, top }; }; let free = 0;
  for (let i = 0; i < Math.max(6, N); i++) { const a0 = go(i, false), b0 = go(i, true); D.push(dlog(town(b0.w).g.tau / town(a0.w).g.tau)); free = Math.max(free, a0.top); assert.ok(b0.top <= 0.0225, `${i}: ${b0.top}`); } assert.ok(free > 0.025, String(free));
  const c = D.reduce((p, q) => p + q, 0) / D.length; t.diagnostic(`helyi adókorlát (támogatáscsökkentés mellett) → ln(adókulcs) két év után: átlagos különbség ${f(c)}; magonként ${D.map(f).join(' ')}`); assert.ok(c < 0);
});

test('a magasabb ingatlanadó és a támogatás elvonása nem teszi vonzóbbá a települést: tíz év után kisebb a népesség', (t) => {
  const people = (w: World): number => dlog(popOf(town(w))), twice = (w: World): void => { const S = town(w); S.g.tau = 2 * (S.g.x?.t0 ?? S.g.tau); }, n = Math.max(6, N), soon = pairs(48, twice, people, undefined, n); say(t, 'kétszeres adókulcs → ln(népesség) négy év után', soon); assert.ok(soon.mean < -0.01 && soon.plus === 0); const tax = pairs(120, twice, people, undefined, n); say(t, 'kétszeres adókulcs → ln(népesség) tíz év után', tax); assert.ok(tax.mean < 0);
  const aid = pairs(120, (w) => { w.us!.x!.local!.a[st(w)] = -25; }, people, undefined, n); say(t, 'támogatás −25% → ln(népesség) tíz év után', aid); assert.ok(aid.mean < 0);
});

test('visszaesés: két évig −2% növekedés és magasabb munkanélküliség – több megszűnt cég, alacsonyabb lakásár és bevétel', (t) => {
  const n = Math.max(8, N), bust = (w: World, m: number): void => { const e = w.countries.USA!.eco; if (m === 0) { w.us!.x!.probaG = [e.growth, e.unemp]; } const [g0, u0] = w.us!.x!.probaG!; e.growth = m < 24 ? -0.02 : g0; e.unemp = m < 24 ? u0 + 0.03 : u0; };
  const c = pairs(24, bust, closed, undefined, n); say(t, 'visszaesés → megszűnt cégek két év alatt', c); assert.ok(c.mean > 0); const p = pairs(24, bust, (w) => town(w).e.P); say(t, 'visszaesés → lakásár a jövedelemhez', p); assert.ok(p.mean < -0.005 && p.plus === 0);
  const i = pairs(24, bust, (w) => yearIncome(ctxLive(w, town(w))), (w) => { town(w).g.tau = 0.012; }); say(t, 'visszaesés, rögzített adókulcs → a település évi bevétele', i); assert.ok(i.mean < -0.005 && i.plus === 0); const tau = pairs(36, bust, (w) => dlog(town(w).g.tau)); say(t, 'visszaesés → ln(adókulcs) három év után', tau); assert.ok(tau.mean > 0); const u = pairs(24, bust, (w) => town(w).e.un); assert.ok(u.plus === u.d.length && u.mean > 0.015);
  const q = pairs(24, bust, (w) => dlog(popOf(town(w))), undefined, n); say(t, 'visszaesés → ln(népesség) két év után', q); assert.ok(q.mean < 0.0005, 'a közös visszaesés nem vonz új lakókat');
});

test('tagállami adóreform: a társasági teher emelése csökkenti a cégek adózott eredményét; öt év után a saját tőkéjük mért különbsége', (t) => {
  const up = (w: World, m: number): void => { if (m === 0) w.us!.st[st(w)].bud.tax[2] += 0.01; }, r = pairs(12, up, profit); say(t, 'társasági teher +1% GDP → adózott eredmény egy év után, millió dollár', r); assert.ok(r.mean < 0 && r.plus === 0); say(t, 'társasági teher +1% GDP → saját tőke öt év után, millió dollár', pairs(60, up, equity, undefined, Math.max(4, N)));
  const w = hold(built(0), 1, (x, m) => { if (m === 0) x.us!.st[st(x)].bud.tax[2] += 0.01; }); assert.ok(town(w).L.some((l) => l.k === 'policy' && /társasági adó/.test(l.t)));
});

test('elnökválasztás: a helyi eredmény a megyéé és a település eltérése; az országos hangulat öt pontos eltolása a helyi arányt és a párt helyi jelöltjeinek várható arányát is mozdítja', (t) => {
  const w = built(1); while (w.day < dayOf(2028, 11, 6)) labStep(w); const s = JSON.stringify(w), run = (d: number): { town: number; cty: number; seat: number; kn: number; knB: number; w: World } => {
    const x = JSON.parse(s) as World; usLoad(x); const us = x.us!, [A, B] = us.env.top, S = town(x); if (d) nudge(x, { p: { [A]: d / 2, [B]: -d / 2 }, half: 3000 }); enlist(x, S); S.z.dl = 0.4; // a település eltérése jól látható, hogy az előjele is mérhető legyen
    const P = keys(S.r).filter((i) => S.r[i].pid !== undefined && personOf(us, S.r[i].pid!)!.p !== ''), a = P.find((i) => personOf(us, S.r[i].pid!)!.p === A)!, b = P.find((i) => personOf(us, S.r[i].pid!)!.p === B)!; assert.ok(a && b); const vote = (): number => liveVote(x, S)('FC-0', [{ id: a, pa: A, v: 0 }, { id: b, pa: B, v: 0 }] as TownVote[], 'proba', x.day).s[0], seat = vote(), kn = S.r[a].kn, knB = S.r[b].kn;
    labStep(x); labStep(x); const e = S.el.find((q) => q.of === 'P')!; assert.ok(e, 'helyi sor'); const m = getQ('el.cm', us.el.cm!, S.o.host); const share = e.s.find((q) => q[0] === A)![1]; assert.ok(Math.abs(dlog(share / (1 - share)) - dlog((1 + m) / (1 - m)) - S.z.dl) < 0.01, 'a megyei különbség és a település eltérése'); return { town: share, cty: (1 + m) / 2, seat, kn: S.r[a].kn - kn, knB: S.r[b].kn - knB, w: x };
  };
  const lo = run(-0.2), mid = run(0), hi = run(0.2); t.diagnostic(`országos eltolás −5 / 0 / +5 pont: megye ${[lo, mid, hi].map((x) => f(x.cty)).join(' ')}, település ${[lo, mid, hi].map((x) => f(x.town)).join(' ')}, helyi jelölt ${[lo, mid, hi].map((x) => f(x.seat)).join(' ')}`);
  assert.ok(hi.town - lo.town > 0.03 && hi.town > mid.town && mid.town > lo.town); assert.ok(hi.seat - lo.seat > 0.02); assert.ok(town(hi.w).L.some((l) => l.k === 'vote'));
  // a győztes párt helyi tagjainak ismertsége: minden helyben élő tagé eggyel több századdal
  const us = mid.w.us!, S = town(mid.w), e = us.el.ec!, nat = keys(e.ev).reduce((a, b) => (e.ev[b] > e.ev[a] ? b : a)); assert.ok(us.env.top.includes(nat)); const [won, lost] = nat === us.env.top[0] ? [mid.kn, mid.knB] : [mid.knB, mid.kn]; assert.equal(Math.round(won * 100), 1); assert.equal(Math.round(lost * 100), 0); assert.ok(S.r); assert.ok(mid.town > mid.cty + 0.05, 'az első párt felé térő település');
});

test('eszmei eltolódás és pártok: a tagállami párt elmozdulása pártváltást hoz; megszűnt párt helyi listája pártonkívüli lesz', (t) => {
  // a párt minden áramlata elmozdul: a tagállami szervezet iránya a településen élő tagoktól távolodik
  const drift = (w: World, m: number): void => { if (m) return; const us = w.us!; for (const p of us.par) if (p.id === us.env.top[0]) { p.pos = p.pos.map((v) => Math.max(0, v - 0.25)); for (const c of p.cur) c.pos = c.pos.map((v) => Math.max(0, v - 0.25)); } us.sv++; us.vv++; };
  // a lojalitás a pár mindkét tagjában alacsony: a pártváltás így nem néhány lakó vonásán múlik
  const loose = (w: World, m: number): void => { if (m) return; const us = w.us!, S = town(w), low = (g: string): string => g[0] + signOf(0.2) + g.slice(2); for (const i of keys(S.r)) { const q = S.r[i]; q.g = low(q.g); if (q.pid !== undefined) us.ppl.a[q.pid].g = low(us.ppl.a[q.pid].g); } us.sv++; };
  const x = built(0), p0 = statePos(x.us!, st(x), x.us!.env.top[0]); drift(x, 0); assert.ok(statePos(x.us!, st(x), x.us!.env.top[0])[0] < p0[0] - 0.05); const n = Math.max(8, N) /* magonként csak 1–4 pártváltás: három magnál az előjel a véletlenen múlott (12 mag átlaga +1,2, 8 magnál nő) */, r = pairs(37, drift, (w) => town(w).c['br.shift'] ?? 0, loose, n); say(t, 'az egyik párt 0,25-dal távolodik → pártváltások három év alatt', r); assert.ok(r.mean > 0); const m = pairs(37, drift, (w) => keys(town(w).r).filter((i) => { const q = town(w).r[i].pid; return q !== undefined && w.us!.ppl.a[q].p === w.us!.env.top[0]; }).length, loose, n); say(t, 'az egyik párt távolodik → helyi tagjainak száma', m); assert.ok(m.mean < 0);
  const w = built(1), us = w.us!, S = town(w), i = keys(S.r).find((q) => S.r[q].loc < 0 && ageOf(S.r[q], w.day) >= ADULT)!, p = found(w, { n: 'Próba Lista', s: 'PL', pos: [0.5, 0.5, 0.5, 0.5], sty: [0.5, 0.5, 0.5, 0.5], only: st(w), why: ['1 próba'], fic: 1 }); S.mv.push({ i: 1, n: 'Két Negyed Listája', h: i, pos: [0.5, 0.5, 0.5, 0.5], m: [i], since: w.day, w: 0, pa: p.id }); dissolve(w, p.id, { why: ['1 próba'] }); assert.equal(S.mv[0].pa, undefined); assert.ok(us.par.find((q) => q.id === p.id)!.end !== undefined);
});

test('népszámlálás: a megyei arány újraszámolva, a krónika rögzíti; új körzetbeosztás: a település új körzete a hatályos térképből, a következő napon új indulási döntés', (t) => {
  const w = built(0), us = w.us!; for (let i = 0; i < 4; i++) labStep(w); assert.equal(us.geo.nx, undefined, 'a 2026-os beosztás hatályba lépett'); const S = town(w), step = (item: UsState['el']['cal'][number], mods: Mod[]): void => { us.el.cal = [item]; isolate(mods); try { w.day++; usDay(w); } finally { isolate(null); } };
  const n0 = popOf(S); S.z.sh = 0.02; step([w.day + 1, 'census', '2030'], ['census', 'fiction']); assert.ok(Math.abs(S.z.sh - n0 / countyCols().pop25[S.o.host]) < 0.002, String(S.z.sh)); assert.ok(S.L.some((l) => l.k === 'region' && /Népszámlálás/.test(l.t))); assert.equal(us.geo.cen, 2030);
  // bírósági rajzolás a befogadó tagállamban: több rajzból az első, amely a település lapját más számú körzetbe teszi
  const code = us.st[st(w)].id, face = facesOf('st', st(w)).indexOf(S.px.face), was = districts(w, S).cd, kept = JSON.stringify(w); let moved = 0; for (let k = 0; k < 12 && !moved; k++) {
    const x = JSON.parse(kept) as World; usLoad(x); const u = x.us!, T = town(x); u.seed = 'rajz' + k; x.day += k; u.geo.rd = [{ st: st(x), k: 'cd', d0: x.day, due: x.day + 1, a: 'J', pa: '', why: ['1 próba'] }]; u.el.cal = [[x.day + 1, 'redist', `${code}:cd`]]; isolate(['census', 'fiction']); try { x.day++; usDay(x); assert.ok(u.geo.nx, 'elfogadott beosztás'); u.el.cal = [[x.day + 1, 'plan', '']]; x.day++; usDay(x); } finally { isolate(null); }
    assert.equal(u.geo.nx, undefined); assert.equal(T.redo, 1); const d = districts(x, T).cd; assert.equal(d, faceMap(u, planAt(u, x.day), st(x)).d1[face]); if (d === was) continue; moved = d; hold(x, 1); assert.equal(T.redo, undefined);
    // a következő képviselőházi választáson a lakó az új körzetben indulhat
    hold(x, 9); const i = keys(T.r).find((q) => T.r[q].loc < 0 && ageOf(T.r[q], x.day) >= 30 && ageOf(T.r[q], x.day) < 65 && T.r[q].ek === undefined && T.r[q].run === undefined)!; assert.equal(enterRace(x, T, i, `H:${code}-${d}`), null); assert.equal(T.r[i].run, `H:${code}-${d}`);
  } t.diagnostic(`a település körzete ${was} helyett ${moved || 'minden rajzban ugyanaz a szám'}`); assert.ok(moved > 0);
});

test('választási szabályok: a településen a tagállami szabály szerinti pártosság érvényes; a tartott motor maga nem okoz különbséget', () => {
  const w = built(0), S = town(w), before = townRule(w, S, 'FC-0').part; w.us!.st[st(w)].ru['muni.part'] = before ? 'n' : 'p'; assert.notEqual(townRule(w, S, 'FC-0').part, before);
  const a = JSON.stringify(town(hold(built(1), 18))), b = JSON.stringify(town(hold(built(1), 18))); assert.equal(a, b); assert.ok(lean(built(1), 'us') < 1);
});
declare module '../src/usa/types.ts' { interface UsExt { /** csak ennek a fájlnak a próbaértékei: a visszaesés előtti növekedés és munkanélküliség */ probaG?: number[]; /** a számlálók állása a mérés kezdetén */ proba0?: Record<string, number> } }
