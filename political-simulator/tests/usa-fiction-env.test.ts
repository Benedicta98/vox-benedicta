/** A kitalált település környezete: a dokumentált előtörténet (minden hónap, adatállapot, jelölés), az élő csatornák előjele, az alapértékek, a szavazás. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { dlog, sigmoid } from '../src/core/dmath.ts';
import { newGame } from '../src/game/newgame.ts';
import { countyCols, ctyIdx, leanLogit, seriesYears, stSeriesAt } from '../src/usa/data.ts';
import { CHANNELS, envBase, envDoc, envLive, lifeDoc, lifeLive } from '../src/usa/fiction-env.ts';
import { EST_MARK, ficLog, type Env, type EnvVal, type TownVote } from '../src/usa/fiction-types.ts';
import { setStrict } from '../src/usa/guard.ts';
import { initUs } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { electionDay } from '../src/usa/rules.ts';
import { DOMAINS } from '../src/usa/types.ts';
import { lean } from '../src/usa/voters.ts';
import { usOf } from '../src/usa/util.ts';
import { cityIdx, monthTown, openState, openTown, monthDays } from './usa-fiction-kit.ts';

setStrict(true);
const HOSTS = ['36087', '36019', '25009'], VALS = ['g', 'u', 'hou', 'rinc', 'margin'] as const, NUMS = ['taxF', 'taxS', 'eduF', 'eduS', 'labF', 'welF', 'jusS', 'cor', 'aid', 'mig'] as const;
const close = (a: number, b: number, tol: number, m: string): void => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} ≠ ${b}`);
const finite = (e: Env, at: string): void => { for (const k of VALS) assert.ok(Number.isFinite(e[k].v), `${at} ${k}`); for (const k of NUMS) assert.ok(Number.isFinite(e[k]), `${at} ${k}`); };

test('előtörténet: 2016-09 és 2026-12 között minden hónap véges, hihető, a megfelelő adatállapottal', () => {
  for (const h of HOSTS) {
    const { us, S } = openState('kestrel', { host: h }), before = JSON.stringify(us); let n = 0;
    for (const d of monthDays(dayOf(2016, 8, 1), 124)) {
      const e = envDoc(us, S, d), t = ymd(d), at = `${h} ${t.y}-${t.m}`; finite(e, at); n++; assert.equal(e.y, t.y);
      // a dokumentált évek közepe közti egyenes: 2025. július 1-jéig dokumentált, utána továbbvitt növekedés
      const k: EnvVal['k'] = d <= dayOf(2025, 7, 1) ? 'doc' : 'est'; assert.equal(e.g.k, k, at); assert.equal(e.rinc.k, k, at); assert.equal(e.u.k, 'est'); assert.equal(e.hou.k, 'est'); assert.equal(e.margin.k, 'est');
      assert.ok(e.g.v > -0.08 && e.g.v < 0.1 && e.rinc.v > -0.06 && e.rinc.v < 0.1, at); assert.ok(e.u.v >= 0.03 && e.u.v <= 0.12, at); assert.ok(Math.abs(e.mig) < 25 && Math.abs(e.margin.v) < 1.5, at);
      for (const q of NUMS) if (q !== 'mig') assert.equal(e[q], 0); assert.ok(!e.late && !e.capped && !e.shut); assert.deepEqual(e.top, S.z.top);
    }
    assert.equal(n, 124); assert.equal(JSON.stringify(us), before, 'a környezet nem ír állapotot');
  }
});

test('előtörténet: az értékek a csomag soraiból számolhatók vissza', () => {
  const { us, S } = openState('kestrel'), st = countyCols().st[S.o.host], v = (k: 'gdp' | 'rgdp' | 'pci', y: number): number => stSeriesAt(k, st, y) / stSeriesAt(k, st, y - 1), last = seriesYears().y0 + seriesYears().n - 1; assert.equal(last, 2025);
  close(envDoc(us, S, dayOf(2019, 7, 1)).g.v, v('rgdp', 2019) - 1, 1e-12, 'évközép'); const d = dayOf(2020, 1, 1), k = (d - dayOf(2019, 7, 1)) / 366; close(envDoc(us, S, d).g.v, (1 - k) * (v('rgdp', 2019) - 1) + k * (v('rgdp', 2020) - 1), 1e-12, 'két évközép közti egyenes');
  close(envDoc(us, S, dayOf(2022, 7, 1)).rinc.v, v('pci', 2022) * v('rgdp', 2022) / v('gdp', 2022) - 1, 1e-12, 'reáljövedelem'); close(envDoc(us, S, dayOf(2026, 7, 1)).g.v, v('rgdp', 2025) - 1, 1e-12, 'a 2026-os év a 2025-ös növekedést viszi tovább');
  // a munkanélküliség becslése a tíz előző év egyenesétől: 2020-ban jóval magasabb, mint 2019-ben
  const L = Array.from({ length: 10 }, (_, i) => dlog(stSeriesAt('jobs', st, 2010 + i))), mx = 4.5, my = L.reduce((a, b) => a + b) / 10; let sxy = 0, sxx = 0; L.forEach((q, i) => { sxy += (i - mx) * (q - my); sxx += (i - mx) ** 2; }); const dev = dlog(stSeriesAt('jobs', st, 2020)) - (my + (sxy / sxx) * (10 - mx));
  close(envDoc(us, S, dayOf(2020, 7, 1)).u.v, 0.045 - 0.6 * dev, 1e-9, 'munkanélküliség'); close(lifeDoc(S, d).u(-1), envDoc(us, S, d).u.v, 1e-12, 'a saját tagállam'); assert.notEqual(lifeDoc(S, d).u(cityIdx('Chicago')), envDoc(us, S, d).u.v);
  // a sorok tartományán kívül: első évek és a jövő is véges, becslésként
  for (const y of [1990, 1998, 1999, 2040]) { const e = envDoc(us, S, dayOf(y, 3, 1)); finite(e, String(y)); assert.equal(e.g.k, 'est'); assert.equal(e.rinc.k, 'est'); }
});

test('előtörténet: a megye pártállása csak a választás napján dokumentált, közte log-esélyben egyenes', () => {
  for (const f of HOSTS) {
    const { us, S } = openState('kestrel', { host: f }), c = ctyIdx(f), at = (y: number): number => leanLogit('cty', y)[c], m = (d: number): EnvVal => envDoc(us, S, d).margin;
    for (const y of [2016, 2020, 2024]) { const e = m(electionDay(y)); assert.equal(e.k, 'doc'); close(e.v, at(y), 1e-12, f); assert.equal(m(electionDay(y) + 1).k, 'est'); assert.equal(m(electionDay(y) - 1).k, 'est'); }
    const a = electionDay(2020), b = electionDay(2024), d = a + 500; close(m(d).v, at(2020) + ((at(2024) - at(2020)) * 500) / (b - a), 1e-12, 'egyenes'); close(m(dayOf(2026, 12, 1)).v, at(2024), 1e-12, 'állandó 2024 után');
  }
});

test('előtörténet: minden becsült értéket használó ok jelölve van, a dokumentált és a jelöletlen ok nem', () => {
  const { us, S } = openState('kestrel'), e = envDoc(us, S, dayOf(2019, 3, 1)), f = envDoc(us, S, dayOf(2026, 3, 1)); ficLog(S, { d: S.an, k: 'eco', t: 'Próba.', why: [['növekedés 1%', e.g], ['munkanélküliség 5%', e.u], ['növekedés 2%', f.g], 'arány 3'], wt: 1 });
  assert.deepEqual(S.L[0].why, ['növekedés 1%', 'munkanélküliség 5%' + EST_MARK, 'növekedés 2%' + EST_MARK, 'arány 3']);
  // összekapcsolt futás a dokumentált környezettel: aki a környezet munkanélküliségére vagy 2026-os növekedésére hivatkozik, jelölést kap
  for (const id of ['riverdale', 'kestrel']) { let seen = 0, marked = 0; const T = openTown(id, 'elo'), S1 = T.o.S, got = new Set<object>(); T.x.env = (d) => envDoc(T.o.us, S1, d); for (const d of monthDays(S1.an, 124)) { monthTown(T, d); for (const l of S1.L) { if (got.has(l)) continue; got.add(l); for (const w of l.why) { seen++; if (/környezetben|tágabb térségben/.test(w)) { marked++; assert.ok(w.endsWith(EST_MARK), w); } if (/^gazdasági növekedés/.test(w)) assert.equal(w.endsWith(EST_MARK), l.d > dayOf(2025, 7, 1), `${ymd(l.d).y}: ${w}`); } } } assert.ok(seen > 60 && marked > 0, `${seen}, ${marked}`); }
});

test('előtörténeti szavazás: a megye pártállása, a település tagjai, a hivatalban lét és az azonos pártúak osztozása', () => {
  const { us, S } = openState('kestrel', { host: '25009' }), d = dayOf(2017, 11, 7), e = envDoc(us, S, d), [A, B] = S.z.top, c = (id: string, pa: string, v = 0, inc = false): TownVote => ({ id, v, pa, ...(inc ? { inc: 1 as const } : {}) }), sum = (s: number[]): number => s.reduce((a, b) => a + b, 0);
  const two = e.vote('FM', [c('x', A), c('y', B)], 'FM@1', d); close(two.s[0], sigmoid(e.margin.v), 1e-9, 'egyenlő jelöltek: a megye aránya'); assert.ok(two.s[0] > 0.5); close(sum(two.s), 1, 1e-9, 'összeg');
  assert.ok(e.vote('FM', [c('x', A, 0.6), c('y', B)], 'FM@1', d).s[0] > two.s[0] && e.vote('FM', [c('x', A), c('y', B, 0, true)], 'FM@1', d).s[1] > two.s[1]); const three = e.vote('FM', [c('x', A), c('z', A), c('y', B)], 'FM@1', d); close(three.s[0] + three.s[1], two.s[0], 1e-9, 'a párt aránya nem nő két jelölttől');
  const np = e.vote('FS-0', [c('x', ''), c('y', '')], 'FS-0@1', d); close(np.s[0], 0.5, 1e-9, 'pártonkívüli'); assert.ok(np.to < two.to); close(e.vote('FM', [c('x', B), c('y', B)], 'FM@1/p:' + B, d).s[0], 0.5, 1e-9, 'előválasztás'); assert.ok(e.vote('FM', [c('x', A), c('y', '')], 'FM@1', d).s[1] < 0.2, 'független a pártjelölt ellen');
  assert.ok(e.vote('FM', [c('x', A), c('y', B)], 'q', electionDay(2020)).to > e.vote('FM', [c('x', A), c('y', B)], 'q', electionDay(2018)).to); const i = Object.keys(S.r)[2]; S.r[i].g = '_'.repeat(14); assert.ok(e.vote('FS-0', [c(i, ''), c('y', '')], 'q', d).s[0] > 0.52, 'felkészültség');
});

test('élő környezet: véges, szimulált; az alapértékekhez képest 0; a csatornák előjele; országsor nélkül is működik', () => {
  const w = newGame({ seed: 'env', mode: 'observer', country: 'HUN' }); initUs(w); const us = usOf(w); for (let i = 0; i < 40; i++) labStep(w); const { S } = openState('kestrel'), st = countyCols().st[S.o.host], vote: Env['vote'] = (_o, c) => ({ s: c.map(() => 1 / c.length), to: 0.2 });
  const kept = JSON.stringify(w), a = envLive(w, S, vote); finite(a, 'alap nélkül'); for (const k of NUMS) if (k !== 'mig' && k !== 'aid') assert.equal(a[k], 0, k); S.base = envBase(w, S); assert.equal(S.base.length, CHANNELS.length); const e = envLive(w, S, vote); assert.equal(JSON.stringify(w), kept, 'a világ változatlan');
  for (const k of VALS) assert.equal(e[k].k, 'sim'); assert.equal(e.vote, vote); assert.deepEqual(e.top, us.env.top); const E = w.countries.USA!.eco, u = us.st[st]; close(e.g.v, E.growth + u.eco.g, 1e-12, 'növekedés'); close(e.u.v, E.unemp + u.eco.u, 1e-12, 'munkanélküliség'); close(sigmoid(e.margin.v), (lean(w, 'cty:' + S.o.host) + 1) / 2, 1e-9, 'log-esély'); { const n = e.g.v - e.rinc.v - u.eco.mig / 1000; assert.ok(n > 0.0005 && n < 0.012, `egy főre jutó növekedés: az ország népességének évi növekedése ${n}`); }
  close(e.margin.v, envDoc(us, S, w.day).margin.v, 0.25, 'az élő és a dokumentált pártállás a kezdőnap közelében azonos előjelű és nagyságrendű');
  const F = us.fed.pol, D = (d: (typeof DOMAINS)[number]): number => DOMAINS.indexOf(d), x = (f: () => void, g: () => void): Env => { f(); const r = envLive(w, S, vote); g(); return r; };
  for (const [k, P, d] of [['taxF', F, 'tax'], ['eduF', F, 'edu'], ['labF', F, 'labor'], ['welF', F, 'welfare'], ['taxS', u.pol, 'tax'], ['eduS', u.pol, 'edu'], ['jusS', u.pol, 'justice']] as const) { const i = D(d), p0 = P[i], q = x(() => { P[i] = p0 + 0.1; }, () => { P[i] = p0; }); close(q[k], 0.1, 1e-9, k); for (const z of NUMS) if (z !== k && z !== 'mig') close(q[z], e[z], 1e-12, `${k} → ${z}`); }
  const t0 = u.bud.tax[2], h0 = E.housing; close(x(() => { u.bud.tax[2] += 0.004; }, () => { u.bud.tax[2] = t0; }).cor, 0.004, 1e-9, 'társasági adó'); assert.ok(x(() => { E.housing -= 0.1; }, () => { E.housing = h0; }).hou.v > 0.02, 'romló lakhatás: magasabb ár'); assert.equal(e.hou.v, 0);
  const lx = us.x!.local!, a0 = lx.a[st], pe = lx.pe; close(x(() => { lx.a[st] = -25; }, () => { lx.a[st] = a0; }).aid, -0.25, 1e-9, 'támogatás'); assert.equal(e.capped, false); assert.equal(x(() => { lx.pe = [[st, 2, w.day, us.env.top[0]]]; }, () => { lx.pe = pe; }).capped, true); assert.equal(x(() => { lx.pe = [[st, 1, w.day, us.env.top[0]]]; }, () => { lx.pe = pe; }).capped, false);
  const l0 = u.bud.late; assert.equal(x(() => { u.bud.late = 1; }, () => { if (l0) u.bud.late = l0; else delete u.bud.late; }).late, true); const sh = us.fed.bud.shut; assert.equal(x(() => { (us.fed.bud as { shut?: unknown }).shut = { d: w.day }; }, () => { if (sh === undefined) delete us.fed.bud.shut; else us.fed.bud.shut = sh; }).shut, true);
  const L = lifeLive(w, S), il = cityIdx('Chicago'); close(L.u(-1), e.u.v, 1e-12, 'helyben'); assert.ok(Number.isFinite(L.u(il))); assert.ok(L.pol.length === 3 && L.pol.every((v) => v >= 0 && v <= 1));
  assert.equal(JSON.stringify(w), kept); const c = w.countries.USA; delete (w.countries as Record<string, unknown>).USA; finite(envLive(w, S, vote), 'országsor nélkül'); w.countries.USA = c;
});
