/**
 * A kitalált település modul bírálati körének regressziós próbái: a megtalált hibák (elveszett előválasztás utáni költözés, közös sokk a népességben, elöregedő névsor, kizárt nevek, hiányos vagy félrevezető szövegek),
 * és azok az állandók, amelyek megváltoztatását a korábbi próbák nem vették észre (indulási döntés, pártválasztás, népszavazás, ritkítás, tanácsi ellentét). Szereplő neve és kulcsa a mechanizmusok próbáiban nem szerepel.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame } from '../src/game/newgame.ts';
import type { World } from '../src/world/types.ts';
import { dayOf, ymd } from '../src/core/calendar.ts';
import { initUs, usDay, usLoad, usMonth, validate } from '../src/usa/index.ts';
import { labStep } from '../src/usa/lab.ts';
import { setStrict } from '../src/usa/guard.ts';
import { isolate } from '../src/usa/hooks.ts';
import { bytes } from '../src/usa/check.ts';
import { keys } from '../src/usa/util.ts';
import { OF, RUNG } from '../src/usa/office.ts';
import { DOMAINS } from '../src/usa/types.ts';
import { countyCols } from '../src/usa/data.ts';
import { raceOf, unitFor } from '../src/usa/race.ts';
import { electionDay } from '../src/usa/rules.ts';
import { person as personOf } from '../src/usa/people.ts';
import { live, statePos } from '../src/usa/parties.ts';
import { fitBase } from '../src/usa/voters.ts';
import { T, ageOf, getTie, hasRole, pct, posOf, signOf, theHu, trait, type Ctx, type FicState, type Movement, type Res, type Rid, type TownVote } from '../src/usa/fiction-types.ts';
import { barredName, castNames } from '../src/usa/fiction-data.ts';
import { popOf } from '../src/usa/fiction-eco.ts';
import { ALONE, ballot, datesYear, townDay } from '../src/usa/fiction-town.ts';
import { foldPeople, newResident } from '../src/usa/fiction-life.ts';
import { appeal, chance, choosePart, districts, enterRace, liveVote, person, seekYear, spanOf, townLink, type Offer } from '../src/usa/fiction-bridge.ts';
import { ctxLive, ficAbout, sizeOf, stepMonth, stepYear } from '../src/usa/fiction.ts';
import { ctxOf, miniTown, monthDays, nextStub, openState } from './usa-fiction-kit.ts';

setStrict(true);
let base = ''; const town = (w: World): FicState => w.us!.x!.fiction!;
function world(): { w: World; S: FicState } { if (!base) { const w = newGame({ seed: 'biralat', mode: 'observer', country: 'HUN' }); initUs(w, { fic: { id: 'kestrel' } }); base = JSON.stringify(w); } const w = JSON.parse(base) as World; usLoad(w); return { w, S: town(w) }; }
const grown = (S: FicState, day: number): Rid[] => keys(S.r).filter((i) => S.r[i].loc < 0 && ageOf(S.r[i], day) >= 30 && ageOf(S.r[i], day) < 65);
const with1 = (r: Res, k: number, v: number): Res => ({ ...r, g: r.g.slice(0, k) + signOf(v) + r.g.slice(k + 1) });

test('előválasztáson kiesett és elköltözött lakó: a motorbeli lakóhelye a verseny végéig marad, utána követi; a szimuláció nem áll le', () => {
  const { w, S } = world(); while (w.day < dayOf(2028, 2, 2)) labStep(w); const st = countyCols().st[S.o.host], of = `H:${w.us!.st[st].id}-${districts(w, S).cd}`, L = grown(S, w.day).filter((i) => !S.r[i].ek && !hasRole(S, i)); let n = 0; for (const i of L) if (enterRace(w, S, i, of) === null) n++; assert.ok(n >= 3, 'több induló');
  let who = ''; while (!who && w.day < dayOf(2028, 11, 1)) { labStep(w); const r = raceOf(w.us!, of); if (r?.stg === 'gen') who = L.find((i) => r.c.some((c) => c.p === S.r[i].pid && c.w !== 1 && c.out === undefined) && !hasRole(S, i)) ?? '-'; } assert.ok(who && who !== '-', 'kiesett jelölt');
  const r = S.r[who], p = personOf(w.us!, r.pid!)!, home = p.home; r.loc = 0; r.ls = w.day; delete r.j; delete r.own; const end = dayOf(2028, 11, 1); while (w.day < end) labStep(w); assert.equal(p.home, home, 'a verseny alatt'); assert.deepEqual(validate(w), []);
  while (w.day < dayOf(2029, 2, 2)) labStep(w); if (S.r[who] && S.r[who].loc === 0 && p.of === undefined) assert.notEqual(p.home, home, 'a verseny után');
});

test('közös sokk nem növeli a települést: magasabb országos munkanélküliség mellett a népesség nem nő, alacsonyabbnál nem fogy; saját helyi munkanélküliségnél fogy', () => {
  const go = (i: number, d: number, own = 0): number => { const w = JSON.parse(base || (world(), base)) as World; usLoad(w); w.us!.seed = 'nep' + i; const cal = w.us!.el.cal; w.us!.el.cal = []; isolate(['fiction']); try { w.countries.USA!.eco.unemp += d; for (let m = 0; m < 24;) { w.day++; if (ymd(w.day).d === 1) { m++; if (own) town(w).e.un += own; usMonth(w); } usDay(w); } } finally { isolate(null); w.us!.el.cal = cal; } return popOf(town(w)); };
  const up: number[] = [], down: number[] = [], loc: number[] = []; for (let i = 0; i < 5; i++) { const b = go(i, 0); up.push(go(i, 0.03) / b - 1); down.push(go(i, -0.015) / b - 1); loc.push(go(i, 0, 0.004) / b - 1); } const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(mean(up) < 0.0015, 'országos emelkedés: ' + up); assert.ok(mean(down) > -0.0015, 'országos csökkenés: ' + down); assert.ok(mean(loc) < -0.003 && loc.every((x) => x < 0), 'csak helyi emelkedés: ' + loc);
});

test('összevonás: ismeretlenek közt az idősebb kerül ki előbb, a frissen felnőtt fiatal marad', () => {
  const o = miniTown(40, { seed: 'kor', kids: 0 }), S = o.S, d = S.an, tpl = newResident(ctxOf(o.us, S, d), 'minta', { b: d - 30 * 366, w: 1, st: 'a' })!; assert.ok(tpl); for (let k = 0; keys(S.r).length < 63; k++) { const i = 'n' + S.nr++, old = k % 2 === 0; S.r[i] = { ...S.r[tpl], n: 'Minta Lakó' + k, fam: 'h' + S.nh++, b: d - Math.round((old ? 80 : 19) * 365.25), kn: old ? 0.03 : 0 }; }
  const young = keys(S.r).filter((i) => ageOf(S.r[i], d) < 25), old = keys(S.r).filter((i) => ageOf(S.r[i], d) > 75); foldPeople(ctxOf(o.us, S, d)); assert.ok(young.every((i) => S.r[i]), 'a fiatalok maradnak'); assert.equal(old.filter((i) => !S.r[i]).length, 3);
  // a szerep nélküli nyugdíjas hajdani közszereplő nem foglalja a fiatal helyét, a még dolgozó igen
  const T1 = JSON.parse(JSON.stringify(S)) as FicState, busy = keys(T1.r).filter((i) => !hasRole(T1, i) && !keys(T1.b).some((b) => T1.b[b].o.some((q) => q[0] === i)) && !T1.r[i].pr); const [a, b] = busy; Object.assign(T1.r[a], { kn: 0.4, st: 'r', b: d - 85 * 366 }); Object.assign(T1.r[b], { kn: 0.4, st: 'a' }); T1.t = {}; for (let k = 0; k < 2; k++) { const i = 'n' + T1.nr++; T1.r[i] = { ...T1.r[young[0]], n: 'Másik Lakó' + k, fam: 'h' + T1.nh++ }; } foldPeople(ctxOf(o.us, T1, d)); assert.equal(T1.r[a], undefined); assert.ok(T1.r[b]);
});

test('nevek: a szereposztásból kizárt szereplő neve sorsolt lakónak nem adható, a listában csak kivonat áll', () => {
  const out = ['Jason ' + 'Blossom', 'Geraldine ' + 'Grundy', 'Charles ' + 'Smith', 'Chuck ' + 'Clayton']; for (const n of out) { assert.ok(barredName('riverdale', n), n); assert.ok(!castNames('riverdale').has(n)); assert.ok(!barredName('kestrel', n)); }
  assert.ok(![...castNames('riverdale')].some((n) => barredName('riverdale', n))); const src = readFileSync(new URL('../src/usa/fiction-data.ts', import.meta.url), 'utf8'); for (const n of out) assert.ok(!src.includes(n));
  // a gyermek nevét ugyanaz a próba szűri: a kizárt név egyetlen sorsolásból sem jön ki
  assert.match(readFileSync(new URL('../src/usa/fiction-life.ts', import.meta.url), 'utf8'), /const freeName = [^\n]*barredName\(S\.id, n\)/);
});

test('szövegek: ellenjelölt nélküli győztes, döntő szavazat és vétó, százalék előjele, névelő, a leírás évszáma', () => {
  const o = openState('kestrel', { seed: 'szoveg', fill: true }), S = o.S, c = ctxOf(o.us, S, dayOf(ymd(S.an).y + 1, 1, 1)); datesYear(c, nextStub); const h = grown(S, c.day).find((i) => !hasRole(S, i))!, day = c.day;
  S.cd.FM = [{ r: h, pa: '', m: 0 }]; townDay(ctxOf(o.us, S, day + 5), 'gen', `FM|${day + 40}|${day + 1500}`); townDay(ctxOf(o.us, S, day + 40), 'seat', `FM|${h}|${day + 1500}`); const L = S.L.filter((l) => l.k === 'seat'); assert.equal(L.length, 1); assert.deepEqual(L[0].why, [ALONE]);
  // páros testület és ellentétes polgármester: a döntetlent a polgármester dönti el, a vétó a szavazatban látszik
  const V = keys(S.of).filter((x) => x.startsWith('FC')).map((x) => S.of[x].h).filter((x) => x && x !== h).slice(0, 6); let tie = 0, veto = 0; for (let n = 0; n < 400 && !(tie && veto); n++) { const v = ballot(ctxOf(o.us, S, day + 50 + n), V, { k: 'land', by: V[0], gain: (r) => (r === S.r[h] ? -1.5 : 0.1) }, true); if (v.yes === v.no) { tie++; assert.equal(v.may, v.pass ? 1 : 0); } else assert.equal(v.may, undefined); if (v.veto) { veto++; assert.equal(v.pass, v.yes >= 5); } } assert.ok(tie && veto, `${tie} ${veto}`);
  assert.equal(pct(-0.0001), '0,0%'); assert.equal(pct(-0.102), '−10,2%'); assert.equal(pct(0.5, 0), '50%'); assert.equal(theHu('Republikánus Párt'), 'a Republikánus Párt'); assert.equal(theHu('Egyesült Lista'), 'az Egyesült Lista'); for (const id of ['riverdale', 'kestrel']) assert.match(ficAbout(id).join(' '), /\(a \d{4}\. évtől\)/);
});

test('indulási döntés: a kihagyott pályafok, a költség és a friss vereség visszatart, a jobb esély vonz; a magasabb tisztség költsége nagyobb', () => {
  const { w, S } = world(), us = w.us!, i = grown(S, w.day)[0], r = S.r[i], st = countyCols().st[S.o.host], x: Offer = { of: OF.leg(st, 'L', 0), k: 'SL', u: 'st:' + st, pol: 0.5 }, D = us.env.top[0], at = (top: number): number => chance(w, us, x, D, 0, top, new Map());
  assert.ok(at(-1) < 0.35 * at(1) && at(1) <= 1 && at(0) < at(1), `${at(-1)} ${at(0)} ${at(1)}`); assert.ok(chance(w, us, { ...x, inc: D }, D, 0, 1, new Map()) < at(1), 'saját párti hivatalban lévő ellen');
  assert.ok(appeal(us, r, 'FC', 0.5, 0) - appeal(us, r, 'FC', 0.1, 0) > 0.3); assert.ok(appeal(us, r, 'FC', 0.5, 0) - appeal(us, r, 'FC', 0.5, 0, 0, 1) >= 0.3, 'friss vereség'); const poor = { ...r, w: 0 };
  // azonos vonzerejű helyek: a drágább kevésbé vonzó; becsvágy nélkül csak a költség marad
  // a költség a tisztség saját részéből és a választókerület méretéből áll (spanOf): itt mindkettő szerepel
  const sizes: Record<string, number> = { CB: spanOf(w, S, 'cty:' + S.o.host), CE: spanOf(w, S, 'cty:' + S.o.host), SL: spanOf(w, S, unitFor(x.of)), SU: spanOf(w, S, unitFor(OF.leg(st, 'U', 0))), H: spanOf(w, S, unitFor(`H:${us.st[st].id}-${districts(w, S).cd}`)), AG: spanOf(w, S, 'st:' + st), S: spanOf(w, S, 'st:' + st), G: spanOf(w, S, 'st:' + st), P: spanOf(w, S, 'us') }, n = (g: string): number => sizes[g] ?? 0;
  const flat = with1(poor, T.amb, 0), cost = (g: string): number => -appeal(us, flat, g, 1, 0, 0, 0, n(g)); for (const [lo, hi] of [['FS', 'FC'], ['FC', 'FM'], ['FM', 'CB'], ['CB', 'CE'], ['SL', 'SU'], ['SU', 'H'], ['H', 'AG'], ['AG', 'G'], ['G', 'P']]) assert.ok(cost(hi) > cost(lo), `${lo} ${hi}`); assert.ok(cost('CB') > 0.6);
  // általános rend: ha egy tisztség szintje és választókerülete sem kisebb a másikénál, és legalább az egyik nagyobb, akkor az összköltsége is nagyobb (egyik tisztség sem kivétel)
  const L = ['CB', 'CE', 'SL', 'SU', 'H', 'AG', 'G', 'S', 'P']; for (const a of L) for (const b of L) { const ra = RUNG[a as keyof typeof RUNG]!, rb = RUNG[b as keyof typeof RUNG]!; if (rb >= ra && n(b) >= n(a) && (rb > ra || n(b) > n(a) + 0.05)) assert.ok(cost(b) > cost(a), `${a} ${b}`); }
  // a becsült esély is csökken a választókerület méretével, minden tisztségnél
  for (const k of ['CB', 'SL', 'H', 'G'] as const) assert.ok(chance(w, us, { ...x, k }, D, 0, 3, new Map(), 4) < 0.9 * chance(w, us, { ...x, k }, D, 0, 3, new Map(), 0), k);
});

test('pártválasztás: azonos távolságból a helyben nagy pártot sokkal többen választják; a pártváltás évi esély, nem azonnali', () => {
  const { w, S } = world(), us = w.us!, st = countyCols().st[S.o.host], D = us.env.top[0], small = live(us).find((p) => !us.env.top.includes(p.id) && (p.only === undefined || p.only === st))!, a = statePos(us, st, D), b = statePos(us, st, small.id), mid = a.map((v, k) => signOf((v + b[k]) / 2)).join('') + 'ggg'; let big = 0, few = 0;
  for (const i of grown(S, w.day)) { S.r[i].o = mid; const p = choosePart(w, S, i).p; if (p === D) big++; if (p === small.id) few++; } assert.ok(big > 4 * Math.max(1, few), `${big} ${few}`);
  // messze került, alacsony lojalitású tagok évi döntése: egy részük vált, a többi marad
  let n = 0, all = 0; for (let k = 0; k < 3; k++) { const x = world(), X = x.S, far = statePos(x.w.us!, st, x.w.us!.env.top[1]); x.w.us!.seed = 'valt' + k; for (const i of grown(X, x.w.day)) { const id = person(x.w, X, i); if (!id) continue; const p = personOf(x.w.us!, id)!; if (p.p !== D || p.of !== undefined) continue; p.g = p.g.slice(0, 1) + signOf(0.05) + p.g.slice(2, 7) + far.map((v) => signOf(v > 0.5 ? 0.95 : 0.05)).join('') + p.g.slice(11); assert.equal(trait(x.w.us!, X.r[i], T.loy) < 0.4, true); all++; } const was = X.c['br.shift'] ?? 0; seekYear(x.w, ctxLive(x.w, X)); n += (X.c['br.shift'] ?? 0) - was; } assert.ok(all >= 6 && n > 0 && n < 0.7 * all, `${n}/${all}`);
});

test('az új lakó iránya a megye választóinak közepe köré esik; élő környezetben a vándorlás és az igazságügyi csatorna a tagállamé', () => {
  // két névtelen eredetű, szerep nélküli lakó helyét felszabadítjuk: a névsor a kezdőnapon tele lehet
  const spare = (S: FicState, day: number): void => { for (const i of grown(S, day).filter((k) => S.r[k].org === 'g' && !hasRole(S, k)).slice(0, 5)) delete S.r[i]; };
  const { w, S } = world(); spare(S, w.day); const mid = fitBase(w, 'cty:' + S.o.host, w.us!.env.top[0])!.H, c = ctxLive(w, S), t = JSON.stringify(S), o = { b: dayOf(1985, 1, 1) }, i = c.town!.newResident!(c, 'k', o)!, got = S.r[i].o; assert.ok(i); const w2 = world().w, S2 = town(w2); spare(S2, w2.day); assert.equal(JSON.stringify(S2), t);
  const j = newResident(ctxLive(w2, S2), 'k', o, undefined, mid)!; assert.equal(got, S2.r[j].o); const far = world(); spare(far.S, far.w.day); const k = newResident(ctxLive(far.w, far.S), 'k', o, undefined, [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1])!; assert.ok(posOf(far.w.us!, far.S.r[k])[0] < posOf(w2.us!, S2.r[j])[0]);
  const u = w.us!.st[countyCols().st[S.o.host]]; assert.equal(c.env.mig, u.eco.mig); u.pol[DOMAINS.indexOf('justice')] += 0.2; assert.ok(Math.abs(ctxLive(w, S).env.jusS - c.env.jusS - 0.2) < 1e-9);
});

test('tagállami igazságügyi politika: szigorúbb irány mellett nő a települési bíróság terhe', () => {
  const run = (v: number): number => { const { w, S } = world(); for (const d of monthDays(w.day, 24)) { const c = ctxLive(w, S, d); c.env.jusS = v; stepMonth({ ...c, pre: true }); S.cal = S.cal.filter((x) => x[0] > d); } return S.q.load; }, a = run(0), b = run(0.4); assert.ok(b - a > 0.04 && b - a < 0.15, `${a} ${b}`);
});

test('helyi választás országos választás napján: a részvétel az országoséhoz közelít; páratlan évben a helyi becslés marad', () => {
  const { w, S } = world(), L = grown(S, w.day).slice(0, 2).map((id): TownVote => ({ id, pa: '', v: 0 })), at = (d: number): number => liveVote(w, S)('FS-0', L, 'nap', d).to, odd = at(electionDay(2027)), mid = at(electionDay(2030)), pres = at(electionDay(2028)); assert.ok(odd > 0.05 && mid > 1.2 * odd && pres > mid && pres < 0.9, `${odd} ${mid} ${pres}`); assert.ok(Math.abs(at(dayOf(2028, 5, 2)) - odd) < 0.1);
});

test('népszavazás: a nagyobb hiány növeli az igen alaparányát; a megítélés emeli az újraindulás esélyét', () => {
  const ask = (ql: number): number => { const o = openState('kestrel', { seed: 'nsz', fill: true }), S = o.S, d = S.an + 60; let base1 = -1; const c: Ctx = { ...ctxOf(o.us, S, d), town: { ask: (_c, q) => { base1 = q.base; return { yes: 0.4, to: 0.2 }; } } }; S.g.ql[1] = ql; townDay(c, 'ref', 'bond|0.12'); return base1; }; assert.ok(ask(0.35) - ask(0.5) > 0.1, 'kötvény');
  const run = (ap: number): number => { let n = 0; for (let k = 0; k < 30; k++) { const o = openState('kestrel', { seed: 'ujra' + k, fill: true }), S = o.S; S.g.ap = ap; datesYear(ctxOf(o.us, S, dayOf(ymd(S.an).y + 1, 1, 1)), nextStub); n += S.c['inc.run'] ?? 0; } return n; }, lo = run(10), hi = run(90); assert.ok(hi > 1.15 * lo, `${lo} ${hi}`);
});

test('januári ritkítás: a puha méretkorlát fölött a krónika legkisebb értékű sorai esnek ki, a legfontosabb marad', () => {
  const { w, S } = world(), c = ctxLive(w, S, dayOf(2028, 1, 1)); for (let k = 0; S.L.length < 40; k++) S.L.push({ d: w.day - k, k: 'eco', t: 'Próba bejegyzés a ritkításhoz.', why: ['1 ok'], wt: 0.05 + k / 1000, src: 'sim' }); S.L.sort((a, b) => a.d - b.d); let n = 0; while (sizeOf(S) < 53600) S.c['tolt.' + n++] = 0.1234; const top = [...S.L].sort((a, b) => b.wt - a.wt)[0], was = S.L.length; stepYear(c); assert.ok((S.c.thin ?? 0) > 0 && S.L.length < was && S.L.length >= 24); assert.ok(S.L.includes(top)); assert.ok(bytes(JSON.stringify(S)) <= 54000);
});

test('havi ritkítás: év közben sem marad a település állapota a kemény méretkorlát fölött', () => {
  /* Megépített helyzet (nem a mag pályájának véletlen részlete): tele krónika és a korlát fölé töltött állapot. Mért előzmény: egy 100 éves világmotoros futás 91. évében a januári ritkítás után újra megtelő krónika
     három hónapra 54 014–54 174 bájtra vitte az állapotot (korlát: 54 000). */
  const { w, S } = world(); for (let k = 0; S.L.length < 40; k++) S.L.push({ d: w.day - k, k: 'eco', t: 'Próba bejegyzés a ritkításhoz.', why: ['1 ok'], wt: 0.05 + k / 1000, src: 'sim' }); S.L.sort((a, b) => a.d - b.d); let n = 0; while (sizeOf(S) < 54300) S.c['tolt.' + n++] = 0.1234;
  const top = [...S.L].sort((a, b) => b.wt - a.wt)[0]; assert.ok(validate(w).some((b) => /bájt/.test(b)), 'a próba állapota a korlát fölött van');
  do labStep(w); while (ymd(w.day).d !== 1);
  assert.equal(ymd(w.day).m, 2, 'a következő hónap első napja februári (januárban az évi ritkítás is fut)'); assert.ok(sizeOf(S) <= 54000, String(sizeOf(S))); assert.ok(S.L.length >= 24 && S.L.includes(top)); assert.ok((S.c.thin ?? 0) > 0); assert.deepEqual(validate(w).filter((b) => /bájt/.test(b)), []);
  /* a korlát alatti állapothoz a havi lépés nem nyúl */
  const v = world().w, V = town(v), was = V.L.length; do labStep(v); while (ymd(v.day).d !== 1); assert.ok(V.L.length >= was && !(V.c.thin ?? 0));
});

test('tanácsi ellentét: az egymás ellen szavazók kapcsolata gyengébb lesz, mint az együtt szavazóké', () => {
  const run = (split: boolean): number => { let s = 0, n = 0; for (let k = 0; k < 6; k++) { const { w, S } = world(); w.us!.seed = 'ell' + k; const V = keys(S.of).filter((o) => o.startsWith('FC')).map((o) => S.of[o].h).filter((h) => h); for (const d of monthDays(w.day, 30)) { S.g.x!.vt = Object.fromEntries(V.map((h, i) => [h, split ? ((i % 2) as 0 | 1) : 1])); stepMonth({ ...ctxLive(w, S, d), pre: true }); S.cal = S.cal.filter((x) => x[0] > d); } V.forEach((a, i) => V.slice(i + 1).forEach((b, j) => { if ((j + 1) % 2 && S.r[a] && S.r[b]) { s += getTie(S, a, b); n++; } })); } return s / n; }, same = run(false), opp = run(true); assert.ok(same - opp > 0.008, `${same} ${opp}`);
});

test('a listából lett tagállami párt a motor naplójában is a modul egységével áll', () => {
  const { w, S } = world(), c = ctxLive(w, S), L = grown(S, w.day).slice(0, 5), m: Movement = { i: 99, n: 'Próba Közös Kör', h: L[0], pos: [0.5, 0.5, 0.5, 0.5], m: L, since: w.day, w: 0 }; S.mv.push(m); const id = townLink(w).foundState!(c, m); assert.ok(id); m.pa = id;
  const E = w.us!.log.e.filter((e) => e.d === w.day && e.p?.includes(id)); assert.ok(E.length > 0); assert.ok(E.every((e) => e.u === 'fic:' + S.id)); assert.deepEqual(validate(w), []);
});

test('nyitó politikai eltérés: magonként más, a megyéé körül szór, és egyik irányba sem húz', () => {
  const L: number[] = []; for (let k = 0; k < 60; k++) L.push(openState('kestrel', { seed: 'elter' + k }).S.z.dl); const m = L.reduce((a, b) => a + b, 0) / L.length, sd = Math.sqrt(L.reduce((a, b) => a + (b - m) ** 2, 0) / L.length); assert.ok(sd > 0.12 && sd < 0.3 && Math.abs(m) < 0.1, `${m} ${sd}`);
});
