/**
 * A fordulatok bekötése és krónikája (src/polity/regime.ts, court.ts, elite.ts, seed.ts; src/diplomacy/sanctions.ts): a mechanizmusok a havi lépésen keresztül is hatnak, a szövegek azt állítják,
 * ami az állapotból következik, és egy törés utáni rendet a program nem köt valós személyhez. A képletek külön tesztjei: consolidation, openings, environment, dynamics.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import { Rng, seedState } from '../src/core/rng.ts';
import { causeAlive, impose, stepSanctions } from '../src/diplomacy/sanctions.ts';
import { YIELD_REST, yieldOf } from '../src/polity/contest.ts';
import { D, I, NI } from '../src/polity/dims.ts';
import { DRIVERS, OPP, afterElection, annul, attempt, govOf, hardWon, lack, leftOver, logEv, monthly, openUp, stepPolity, trendWhy, whoDid, type Gov } from '../src/polity/regime.ts';
import { LASTING, POLL, resumeHazard, seatOf, stepCourt } from '../src/polity/court.ts';
import { headSince, vdemSuspended } from '../src/polity/seed.ts';
import { changesOf } from '../src/polity/view.ts';
import type { Country, World } from '../src/world/types.ts';

const first = newGame({ seed: 'fordulat', mode: 'observer', country: 'HUN' });
// Nigériában a hivatalos naptár szerint 2027. január 16-án választanak: a fájl nigériai próbái választás nélküli kezdőhónapot tételeznek fel, ezért a választás itt egy évvel később van
first.countries.NGA.nextElection += 365; for (let d = 0; d < 35; d++) tick(first);
const at = (id: string): { w: World; c: Country; P: NonNullable<Country['pol']> } => { const w = structuredClone(first), c = w.countries[id]; return { w, c, P: c.pol! }; };
const last = (c: Country, k: string) => [...c.pol!.log].reverse().find((e) => e.k === k);
const real = (c: Country): boolean => { const E = c.elite!, id = seatOf(c) === 'H' ? E.hos : E.hog; return !!id && !!E.p[id]?.q; };
const flat = (P: NonNullable<Country['pol']>, v: number): void => { for (let k = 0; k < NI; k++) if (k !== I.corr) P.i[k] = v; };

test('a dokumentált felfüggesztett rend csak ott áll fenn a kezdőnapon, ahol az idősor vége óta nem lépett hivatalba új kormányfő; egyszer dől el, később nem hat vissza', () => {
  const n = Object.values(first.countries).filter((c) => c.pol?.sus?.k === 'doc'), all = Object.values(first.countries).filter((c) => vdemSuspended(c.id, first.start)), end = first.start - 365; assert.ok(n.length >= 8);
  for (const c of n) assert.ok(headSince(c.id, first.start) < end, `${c.id}: az idősor vége után új kormányfő`); assert.ok(all.some((c) => headSince(c.id, first.start) >= end), 'van, akit a szabály kizár'); for (const c of all) if (headSince(c.id, first.start) >= end) assert.equal(c.pol!.sus, undefined, c.id);
  // a szabály más formájú országot kihagy; ha a forma évtizedekkel később megváltozik, a dokumentált múlt már nem számít
  const { w, c, P } = at('AFG'); assert.ok(vdemSuspended('AFG', w.start) && !P.sus); assert.equal(w.sus0, 1); c.inst.system = 'transitional'; P.form = 'republic'; w.day += 20 * 365; stepPolity(w); assert.equal(P.sus, undefined);
  const s = n[0], v = structuredClone(first), e = v.countries[s.id]; v.demo3 = [0.5, 0.5]; for (let k = 0; k < 400 && !last(e, 'restore'); k++) { v.rng.resume = seedState('vissza/' + k); v.day = s.pol!.sus!.d + 365 * 12; delete e.pol!.tr; delete e.pol!.rc!.cr; e.pol!.i[I.opp] = 0.6; stepCourt(v, e, govOf(v, e), 0.5); }
  if (last(e, 'restore')) assert.match(last(e, 'restore')!.why[0], /V-Dem szerint \d{4} óta .*utolsó adat: \d{4}/);
});

test('törés valós vezető alatt: a megsemmisített választás és az elhalasztott választás után kitalált személy áll a kormány élén, a kormányoldal ugyanaz marad, a távozás semleges', () => {
  const g: Gov = { dem: 0.12, law: 0.12, pop: 0.6, share: 0.6, tenure: 5, names: 'próba', party: true }; let hit = 0, em = 0;
  const check = (c: Country, was: string): void => { assert.ok(!real(c)); assert.notEqual(c.leader, was); const out = c.elite!.log.filter((e) => /távozott/.test(e.t)); assert.ok(out.length && out.every((e) => /távozott hivatalából \(szimulált esemény\)/.test(e.t) && e.why.every((y) => !y.includes(was)))); };
  for (let s = 0; s < 24; s++) { const { w, c, P } = at('TUR'); assert.ok(real(c)); const was = c.leader, gov = c.parties.filter((p) => p.inGov).map((p) => p.id), no = c.govNo; w.rng.annul = seedState('annul/' + s); P.regime = 1; P.mob = 0; c.stability = 0.7; flat(P, 0.4); delete P.tr; P.dz = { gn: no, l: new Array<number>(NI).fill(0.1) };
    if (!annul(w, c, g)) { assert.equal(c.leader, was); continue; } hit++; check(c, was); assert.deepEqual(c.parties.filter((p) => p.inGov).map((p) => p.id), gov); assert.equal(c.govNo, no); assert.match(last(c, 'annul')!.why[1], /gyengén elkötelezett/); }
  assert.ok(hit >= 3, `${hit}/24`);
  for (let s = 0; s < 80 && !em; s++) { const { w, c, P } = at('TUR'), was = c.leader; w.rng.seize = seedState('seize/' + s); P.regime = 2; for (let m = 0; m < 6 && !last(c, 'emergency'); m++) { delete P.tr; delete P.rc?.cr; flat(P, 0.45); P.mob = 0; for (const p of c.parties) { p.support = p.inGov ? 0.05 : p.support; if (p.inGov) p.seats = 400; if (p.inGov && p.ideo) { p.ideo.v[D.dem] = 0.2; p.ideo.v[D.law] = 0.2; } }
      c.nextElection = w.day + 200; P.dz = { gn: c.govNo, l: new Array<number>(NI).fill(0.12) }; w.day += 30; if (!real(c)) break; stepPolity(w); } if (last(c, 'emergency')) { em++; check(c, was); } }
  assert.ok(em, 'elhalasztott választást találni kell');
});

test('törés parlamentáris köztársaságban: a parlament választotta valós államfő is semlegesen távozik, az utódja kitalált és pártsemleges; az örökletes uralkodó a helyén marad', () => {
  const g: Gov = { dem: 0.12, law: 0.12, pop: 0.6, share: 0.6, tenure: 5, names: 'próba', party: true }; let hit = 0, mon = 0;
  for (let s = 0; s < 40 && hit < 3; s++) { const { w, c, P } = at('IND'), E = c.elite!; assert.equal(seatOf(c), 'G'); assert.ok(c.headQ && c.head && c.head !== c.leader && E.hos && E.p[E.hos].q, 'a kezdőnapi államfő dokumentált személy'); const was = c.head!;
    w.rng.annul = seedState('annul-h/' + s); P.regime = 1; P.mob = 0; c.stability = 0.7; flat(P, 0.4); delete P.tr; P.dz = { gn: c.govNo, l: new Array<number>(NI).fill(0.1) }; if (!annul(w, c, g)) { assert.equal(c.head, was); continue; } hit++;
    assert.equal(c.headQ, undefined); assert.notEqual(c.head, was); const h = E.p[E.hos!]; assert.ok(h && !h.q && h.name === c.head, 'az új államfő kitalált szereplő'); assert.equal(h.party, null, 'a hatalmat nem gyakorló államfő pártsemleges'); assert.ok(!real(c));
    const out = E.log.filter((e) => e.t.includes(was)); assert.ok(out.length === 1 && /távozott hivatalából \(szimulált esemény\)/.test(out[0].t), 'egyetlen, semleges bejegyzés a távozásról'); assert.ok(out[0].why.every((y) => !/megsemmisít|hatalom|választás/.test(y)), 'a távozás oka nem köti a személyt a töréshez'); }
  assert.ok(hit >= 3, `${hit} megsemmisített választás`);
  for (let s = 0; s < 40 && !mon; s++) { const { w, c, P } = at('THA'); assert.equal(c.inst.head.by, 'hereditary'); assert.ok(c.headQ); const was = c.head; w.rng.annul = seedState('annul-m/' + s); P.regime = 1; P.mob = 0; c.stability = 0.7; flat(P, 0.4); delete P.tr; P.dz = { gn: c.govNo, l: new Array<number>(NI).fill(0.1) };
    if (!annul(w, c, g)) continue; mon++; assert.equal(c.head, was); assert.ok(c.headQ, 'az uralkodó személye nem változik'); assert.ok(!real(c), 'a kormányfő kitalált'); }
  assert.ok(mon, 'monarchiában is találni kell megsemmisített választást');
});
test('berendezkedés: amíg a hatalom birtokosa valós személy, nem következik be; kitalált vezetés alatt igen, és a szöveg a választások szintjét számmal mondja meg', () => {
  const run = (fict: boolean): number => { let n = 0; for (let s = 0; s < 60; s++) { const { w, c, P } = at('NER'), rc = P.rc!, E = c.elite!; w.rng.resume = seedState('ent/' + s); w.demo3 = [0.5, 0.5]; if (fict) for (const id of [E.hog, E.hos]) if (id) delete E.p[id].q;
    for (let m = 0; m < 60 && P.sus && !P.tr; m++) { w.day += 30; P.i[I.opp] = 0.05; P.mob = 0; c.satisfaction = 50; rc.g = 0.75; delete rc.cr; (P.last ??= {}).succ = w.day; P.last.cpurge = w.day; stepCourt(w, c, govOf(w, c), 0.1); }
    const e = last(c, 'entrench'); if (e) { n++; assert.doesNotMatch(e.t + e.fx.join(), /ideiglenes/i); assert.match(e.t, /állandósul/); assert.ok(e.fx.some((x) => /választások tisztasága \d+\/100/.test(x))); } } return n; };
  assert.equal(run(false), 0); assert.ok(run(true) >= 10);
});

test('a besorolásváltás oka azt a kormányt nevezi meg, amelyik alatt a változás történt', () => {
  const { c, P } = at('POL'); c.govNo = 3; c.govSince = first.day; P.since = first.day - 900;
  P.gl = [{ gn: 2, n: 'Régi', dn: 0.4, up: 0 }, { gn: 3, n: 'Új', dn: 0.02, up: 0.1 }]; assert.equal(whoDid(c, -1, 'Új'), ' (korábbi kormány: Régi)'); assert.equal(whoDid(c, 1, 'Új'), ' (Új)');
  P.gl[1].dn = 0.3; assert.equal(whoDid(c, -1, 'Új'), ' (korábbi kormány: Régi; a mostani kormány: Új)'); delete P.gl; assert.equal(whoDid(c, -1, 'Új'), '', 'nyilvántartás nélkül, kormányváltás után nincs név'); c.govSince = P.since - 1; assert.equal(whoDid(c, -1, 'Új'), ' (Új)');
  // a havi lépésen át: a leépítő kormány bukása után bekövetkező váltás bejegyzése a leépítőt nevezi meg
  const { w, c: q, P: Q } = at('GRC'); q.govNo = 2; for (const p of q.parties) { if (p.inGov) p.seats = 220; if (p.inGov && p.ideo) { p.ideo.v[D.dem] = 0.1; p.ideo.v[D.law] = 0.1; } } const old = govOf(w, q).names; Q.regime = 1; Q.cg = { gn: 2, a: 2, dir: -1, from: w.day, until: w.day + 400, o: 1, p: 1 }; flat(Q, 0.62);
  for (let m = 0; m < 12; m++) { w.day += 30; stepPolity(w); } assert.ok(Q.gl!.find((x) => x.gn === 2)!.dn > 0.1); const [a, b] = [q.parties.filter((p) => p.inGov), q.parties.filter((p) => !p.inGov && p.ideo)]; for (const p of a) p.inGov = false; b[0].inGov = true; b[0].seats = 160; for (const k of ['dem', 'law'] as const) b[0].ideo!.v[D[k]] = 0.9; q.govNo = 3; q.govSince = w.day; Q.regime = 1; flat(Q, 0.42);
  Q.log = []; for (let m = 0; m < 9 && !last(q, 'down'); m++) { w.day += 30; q.nextElection = w.day + 900; flat(Q, 0.42); stepPolity(w); } const e = last(q, 'down')!; assert.ok(e); const y = e.why.find((x) => /hatalomkoncentráció/.test(x))!; assert.match(y, /korábbi kormány: /); assert.ok(y.includes(old) && !y.includes(b[0].short), y); assert.equal(Q.gl === undefined || Q.gl.every((x) => x.dn < 0.05), true, 'a váltás után újraindul');
});

test('hosszú világ: a besorolásváltások bejegyzése a napló korlátja mellett is megmarad, így az idővonalon minden váltásnak van oka', () => {
  const { w, c, P } = at('PRY'); P.hist = []; P.log = []; for (let i = 0; i < 12; i++) { w.day += 400; const [from, to] = i % 2 ? [2, 1] : [1, 2]; P.hist.push([w.day, from, to]); logEv(w, c, { k: i % 2 ? 'up' : 'down', t: 'v', why: ['ok 1'], fx: ['x'], from, to }); for (let j = 0; j < 6; j++) { w.day += 5; logEv(w, c, { k: 'crack', t: 'm', why: ['1'], fx: ['1'] }); } }
  assert.equal(P.log.length, 40); assert.ok(changesOf(w, 'PRY').every((x) => x.ev?.why.length));
});

test('szankció feloldása a hatalom átadása után, választás előtt: a szöveg nem állít választott kormányt; a megtartott versengő választás után igen', () => {
  const run = (vote: boolean): string => { const { w, c, P } = at('ARG'), s = impose(w, { by: 'USA', on: 'ARG', lvl: 1, why: 'coup' }); assert.ok(causeAlive(w, s)); w.day += 100; (P.last ??= {}).restore = w.day; if (vote) { w.day += 300; c.lastContest = w.day; } assert.ok(!causeAlive(w, s)); s.review = w.day; const n = w.nation.news.length, L0 = w.nation.news[n - 1]; stepSanctions(w, new Rng('sz')); assert.ok(s.ended !== undefined);
    void L0; const e = [...w.nation.news].reverse().find((x) => x.title.includes('feloldja a szankciókat')); return e?.body ?? ''; };
  assert.match(run(false), /átadta a hatalmat, választást írtak ki/); assert.match(run(true), /visszatért a választott, polgári kormányzás/);
});

test('krónika: az alapító és a vitatott választás okai számszerűek; a megnyitás okai között csak a felé ható világirányzat szerepel; üres pártnév nem kerül a szövegbe', () => {
  const { w, c, P } = at('EGY'); openUp(w, c, new Rng('n'), 'pact', ['próba 1']); w.day += 300; afterElection(w, c, new Rng('v'), { change: true, stolen: false, before: {}, wasGov: [] }); assert.match(last(c, 'founding')!.why[0], /^a \d{4}\. évi megegyezéses átmenet után .*ellenzéki jogok \d+\/100/); assert.equal(DRIVERS.onward, 'a megnyitás folytatódása'); void P;
  const t = at('TUR'); t.P.regime = 3; delete t.P.tr; afterElection(t.w, t.c, new Rng('v'), { change: false, stolen: true, before: {}, wasGov: [] }); assert.match(last(t.c, 'disputed')!.why[0], /mintegy \d+%-kal növelő torzítás/);
  const v = { demo3: [0.5, 0.48] } as World; assert.deepEqual(trendWhy(v), []); v.demo3 = [0.5, 0.52]; assert.match(trendWhy(v)[0], /2,0 ponttal nőtt/);
  const b = at('BIH'); for (const p of b.c.parties) p.inGov = p.ideo !== undefined; b.c.parties.find((p) => p.inGov)!.short = ''; assert.doesNotMatch(govOf(b.w, b.c).names, /(^|, )(,|$)/);
});

test('K4 a teljes lánc: a kísérlet havi esélye az elkötelezettség hiányával végig nő, és az erővel is; a jellemző állapotok nem érik el a telítődést', () => {
  // egy átlagos választási demokrácia (az intézmények szintje 75/100): ami e kormányoldal szemében leépíthető, az is az elkötelezettségből következik
  const h = (commit: number, power = 0.6, drive = 0.3, lvl = 0.75, resist = 0.42): number => { const y = yieldOf(commit, power - resist, 0, resist); return monthly(OPP * attempt({ u: Math.max(0, (0.92 - commit) / 0.92), power, drive, left: leftOver(lvl, commit, y.own + YIELD_REST * y.more) })); };
  const v = [0.8, 0.73, 0.65, 0.5, 0.35].map((x) => h(x)), txt = v.map((x) => x.toFixed(4)).join(' '); for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1], txt); assert.ok(v[0] < 0.005 && v[3] > 3 * v[1] && v[2] > 2 * v[1], `az elkötelezettség a fő mozgató: ${txt}`);
  assert.ok(h(0.65, 0.9) > 1.2 * h(0.65), 'erő'); assert.ok(h(0.65, 0.6, 0.6) > 1.3 * h(0.65), 'alkalom'); assert.ok(h(0.4, 0.7, 0.3, 0.32, 0.2) < 0.4 * v[3], 'ahol kevés a leépíthető, ritka'); assert.ok(lack(0) === 0 && lack(1) < 1 && lack(0.5) > lack(0.3));
});

test('kivívott intézmények: a legutóbbi felfelé lépés után hibrid és versengő autoriter rendszerben nagyobb az ellenállás, az évekkel fogy; lefelé lépés után és demokráciában nincs többlet', () => {
  const { w, P } = at('NGA'), h = (from: number, to: number, y: number, regime = to): number => { P.hist = [[w.day - Math.round(y * 365.25), from, to]]; P.regime = regime; return hardWon(w, P); };
  assert.ok(h(4, 3, 0) > 0.1 && h(3, 2, 0) > 0.1 && h(4, 3, 10) < 0.6 * h(4, 3, 0) && h(4, 3, 10) > 0); assert.equal(h(2, 3, 1), 0); assert.equal(h(2, 1, 1), 0); P.hist = []; assert.equal(hardWon(w, P), 0);
  // a havi lépésen át: ugyanaz a leépítő kormány ugyanabból a szintből ennyivel kevesebbet visz le
  const fall = (up: boolean): number => { let s = 0; for (let k = 0; k < 4; k++) { const o = at('NGA'), Q = o.P; Q.regime = 2; Q.hist = [[o.w.day - 200, up ? 3 : 1, 2]]; o.c.govNo = 3; for (const p of o.c.parties) { p.seats = p.inGov ? 260 : 60; if (p.inGov && p.ideo) { p.ideo.v[D.dem] = 0.35; p.ideo.v[D.law] = 0.35; } } delete Q.tr; flat(Q, 0.5); Q.cg = { gn: 3, a: k, dir: -1, from: o.w.day, until: o.w.day + 900, o: 1, p: 1 }; Q.cs = { gn: 3, a: [k] };
      for (let m = 0; m < 6; m++) { o.w.day += 30; o.c.nextElection = o.w.day + 900; Q.regime = 2; stepPolity(o.w); if (Q.junta) break; } s -= (Q.cum?.['gov-w'] ?? []).reduce((x, y) => x + y, 0); } return s; };
  const won = fall(true), lost = fall(false); assert.ok(lost > 1.1 * won && won > 0, `${won} / ${lost}`);
});

test('K12, K8c a havi lépésen át: a megnyitás folytatódása megemeli az intézményeket; a mozgósítás nem nő a leépített területek számával', () => {
  const on = (yes: boolean): number => { const { w, c, P } = at('GRC'); delete P.tr; delete P.cg; flat(P, 0.4); for (const p of c.parties) if (p.ideo) { p.ideo.v[D.dem] = 0.85; p.ideo.v[D.law] = 0.85; } if (yes) P.on = w.day; for (let m = 0; m < 10; m++) { w.day += 30; c.nextElection = w.day + 900; stepPolity(w); } return P.cum?.onward?.[I.press] ?? 0; };
  assert.equal(on(false), 0); assert.ok(on(true) > 0.02, `${on(true)}`);
  const mob = (share: number): number => { const { w, c, P } = at('GRC'); delete P.tr; flat(P, 0.8); for (const p of c.parties) { p.seats = p.inGov ? Math.round(share * 300) : 10; if (p.inGov && p.ideo) { p.ideo.v[D.dem] = 0.2; p.ideo.v[D.law] = 0.2; } } P.cg = { gn: c.govNo, a: 2, dir: -1, from: w.day, until: w.day + 900, o: 1, p: 1 }; P.mob = 0; c.satisfaction = 50; w.day += 30; stepPolity(w); return P.mob; };
  const m = mob(0.9); assert.ok(m > 0.02 && m <= 6 * 0.015 * 1.1 + 0.02, `${m}`); // legfeljebb a telítési érték szorozva a civil társadalom erejével
});

test('K11, K13, K17 a helyreállás esélye a világirányzattal is nő; ahol valódi választás dönt, a választáson kívüli váltás ritkább', () => {
  const { w, c, P } = at('NER'), rc = P.rc!; P.i[I.opp] = 0.5; w.demo3 = [0.5, 0.5]; P.sus!.d = w.day - 800; const a = resumeHazard(w, c, rc); w.demo3 = [0.5, 0.51]; assert.ok(resumeHazard(w, c, rc) > 1.5 * a);
  // ugyanaz a tartós tüntetés választott, versengő rendszerben és zárt rendszerben: a felkelés aránya a POLL szorzó nagyságrendjét követi
  const run = (regime: number): number => { let n = 0; for (let s = 0; s < 120; s++) { const o = at('TUR'), R = o.P.rc!; o.w.rng.court = seedState('poll/' + s); o.P.regime = regime; for (let m = 0; m < LASTING.from + LASTING.span + 2 && !o.P.tr; m++) { o.w.day += 30; o.P.mob = 0.7; R.g = 0.3; o.c.satisfaction = 45; o.c.stability = 0.5; delete R.cr; for (const b of R.b) { b.loy = 0.5; b.m = 0; } (o.P.last ??= {}).crack = o.w.day; for (const k of ['concede', 'palace', 'plot', 'succ', 'defect']) o.P.last[k] = o.w.day; R.stale = 0; stepCourt(o.w, o.c, govOf(o.w, o.c), 0.2); } if (last(o.c, 'revolt')) n++; } return n; };
  const poll = run(3), closed = run(4); assert.ok(POLL < 0.3 && closed >= 15 && poll < 0.55 * closed, `${poll} / ${closed} a 120-ból`);
});

test('elnökválasztás a választási kódon át: a győztes elnök pártja a közel álló kisebb párttal kormányoz együtt, a távoli nagyobb párt ellenzékben marad', () => {
  const { w, c, P } = at('GHA'); delete P.tr; delete P.sus; assert.equal(c.inst.system, 'presidential'); assert.ok(!c.inst.rules); const base = c.parties.find((p) => p.ideo)!, mk = (id: string, sup: number, far: boolean): Country['parties'][number] => { const q = structuredClone(base); q.id = 'GHA-' + id; q.name = q.short = id; q.support = sup; q.seats = 1; q.inGov = id === 'ELN'; delete q.leader; delete q.fac;
    if (far) for (const k of ['econ', 'soc', 'nat', 'dem'] as const) q.ideo!.v[D[k]] = q.ideo!.v[D[k]] > 0.5 ? 0.04 : 0.96; return q; };
  c.parties = [mk('ELN', 0.36, false), mk('TÁV', 0.38, true), mk('KÖZ', 0.26, false)]; delete c.base; c.inst.electoral = { ...c.inst.electoral, kind: 'pr', smcSeats: 0, listSeats: c.inst.lower.seats }; P.regime = 1; flat(P, 0.8); c.nextElection = w.day + 1; const d = w.day; for (let i = 0; i < 40 && c.lastElection <= d; i++) tick(w); assert.ok(c.lastElection > d);
  const gov = c.parties.filter((p) => p.inGov).map((p) => p.short).sort(); assert.deepEqual(gov, ['ELN', 'KÖZ'], c.parties.map((p) => `${p.short} ${p.seats} ${p.inGov}`).join(', '));
});

test('K7 az elhalasztott választás a közeledő választás előtt gyakoribb, mint a ciklus elején', () => {
  const ids = ['GRC', 'POL', 'ESP', 'PRT', 'ROU', 'ITA', 'SRB', 'GEO'], run = (left: number): number => { let n = 0; const w = structuredClone(first); w.rng.seize = seedState('közel'); for (let k = 0; k < 180; k++) { for (const id of ids) { const c = w.countries[id], P = c.pol!; if (last(c, 'emergency')) n++; P.log = []; delete P.last; delete P.tr; delete P.cg; delete P.sus; flat(P, 0.5); P.regime = 1; P.mob = 0; c.orgs = c.orgs.filter((x) => x !== 'EU');
      for (const p of c.parties) { p.support = p.inGov ? 0.05 : p.support; p.seats = p.inGov ? 220 : 40; if (p.inGov && p.ideo) { p.ideo.v[D.dem] = 0.25; p.ideo.v[D.law] = 0.25; } } c.nextElection = w.day + left; P.dz = { gn: c.govNo, l: new Array<number>(NI).fill(0.12) }; } w.day += 30; stepPolity(w); } return n; };
  const near = run(250), far = run(1300); assert.ok(near >= 15 && near > 1.5 * far, `${near} / ${far}`);
});
