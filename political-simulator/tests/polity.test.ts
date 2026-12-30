/**
 * Pártprofilok, intézményi mutatók és rezsimtípusok: a kiinduló értékek forrása jelölt, a besorolás a mutatókból következik,
 * a változás mindkét irányban lehetséges és okokkal naplózott, valós személyhez a program nem rendel jellemvonást vagy egyéni irányvonalat.
 */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { AREAS } from '../src/polity/contest.ts';
import { newGame } from '../src/game/newgame.ts'; import { tick } from '../src/game/tick.ts'; import { stateHash } from '../src/core/hash.ts';
import { ROW, VDEM, VPARTY } from '../src/world/data.ts'; import { electionWhy } from '../src/world/diplomacy.ts';
import { classify, D, DIMS, FORMS, I, INDS, isDem, label, ND, NI, REGIMES, scores } from '../src/polity/dims.ts';
import { ensurePolity, validIdeo, validPolity, vdemAt } from '../src/polity/seed.ts';
import { annul, blame, govOf, noContest, openUp, regimeCounts, tilt, wear } from '../src/polity/regime.ts'; import { rngOf } from '../src/game/context.ts';
import { billLean, deviation, docDeviation, ideoCompat, PERSONA, persona, policyLean, posOf } from '../src/polity/ideology.ts'; import { partyStanceOfReal, STANCES, stanceOfReal } from '../src/polity/stances.ts';
import { POLICY } from '../src/gov/policies.ts';
import { polityRun } from '../tools/polity.ts';
import { changesOf, countryRows, dimTrail, factionHead, partiesOf, regimeYears, track, worldChanges } from '../src/polity/view.ts'; import { ymd } from '../src/core/calendar.ts';
import type { Country, Party, World } from '../src/world/types.ts';

const hun = (seed = 'rend'): World => newGame({ seed, mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' });
const world = (seed = 'rend', country = 'DEU'): World => newGame({ seed, mode: 'observer', country });
const run = (w: World, days: number): World => { const end = w.day + days; while (w.day < end) tick(w); return w; };
const sov = (w: World): Country[] => Object.values(w.countries).filter((c) => ROW.get(c.id)?.sov);
const lump = (name: string): boolean => /^(Other|Independent|Egyéb)/i.test(name);
let R12: ReturnType<typeof polityRun> | undefined; const run12 = (): ReturnType<typeof polityRun> => (R12 ??= polityRun('HUN', 12, 'tizenkét', 'hu-2026-12')); // egy közös 12 éves futás két teszthez

test('a forrásadatok épek: intézményi idősorok 0–100 között, pártprofilok a megadott dimenziókkal', () => {
  assert.match(VDEM.source, /V-Dem/); assert.match(VDEM.license, /CC BY-SA/); assert.match(VPARTY.source, /V-Party/);
  assert.ok(Object.keys(VDEM.rows).length >= 170); const len = VDEM.y1 - VDEM.y0 + 1;
  for (const [id, row] of Object.entries(VDEM.rows)) for (const k of INDS) { const a = (row as Record<string, (number | null)[]>)[k]; assert.equal(a.length, len, `${id}/${k}`); for (const v of a) assert.ok(v === null || (v >= 0 && v <= 100), `${id}/${k}: ${v}`); }
  assert.deepEqual(VPARTY.dims.slice(0, 7), ['econ', 'soc', 'nat', 'dem', 'law', 'rad', 'pop']);
  for (const id of ['FIDESZ', 'MSZP', 'DK', 'JOBBIK', 'LMP', 'KDNP']) assert.ok(VPARTY.hu[id]?.t.length, id);
  for (const id of ['TISZA', 'MH', 'MKKP']) assert.equal(VPARTY.hu[id], undefined, `${id}: a felmérés 2019-ig tart, ez a párt nem szerepelhet benne`);
  assert.equal(vdemAt('HUN', 'row', 2025), 1, 'a V-Dem 2025-re választási autokráciának sorolja Magyarországot');
});

test('a besorolás a mutatók együtteséből következik, és egyezik a forrás demokrácia–autokrácia határával', () => {
  assert.equal(classify(new Array(NI).fill(0.95).map((v, k) => (k === I.corr ? 0.05 : v))), 0);
  assert.equal(classify(new Array(NI).fill(0.02).map((v, k) => (k === I.corr ? 0.9 : v))), 5);
  // egyetlen terület leépülése is számít: szabad választás mellett is hibrid a rendszer, ha az ellenzék és a sajtó mozgástere szűk
  const mixed = new Array(NI).fill(0.85); mixed[I.press] = 0.3; mixed[I.opp] = 0.35; mixed[I.corr] = 0.2; assert.ok(classify(mixed) >= 2, REGIMES[classify(mixed)].name);
  // a romló mutató nem javíthat a besoroláson
  for (const k of [I.press, I.courts, I.elect, I.opp, I.rights, I.checks]) { const hi = new Array(NI).fill(0.8); hi[I.corr] = 0.2; let last = classify(hi); for (let v = 0.8; v >= 0; v -= 0.05) { hi[k] = v; const r = classify(hi); assert.ok(r >= last, `${INDS[k]} ${v.toFixed(2)}: ${r} < ${last}`); last = r; } }
  assert.ok(classify(new Array(NI).fill(0.9), true) >= 3, 'ahol a végrehajtó hatalom nem választáson dől el, a besorolás legfeljebb versengő autoriter');
  const w = hun(); let ok = 0, n = 0; const M = [0, 0, 0, 0];
  for (const c of sov(w)) { const P = c.pol!; assert.ok(validPolity(P), c.id); if (P.row == null) continue; n++; M[P.row]++; if ((P.row >= 2) === isDem(P.regime)) ok++; }
  assert.ok(n >= 170, `forrásból: ${n}`); assert.ok(ok / n >= 0.92, `egyezés a demokrácia–autokrácia határon: ${(100 * ok / n).toFixed(1)}%`);
  assert.equal(REGIMES[w.countries.HUN.pol!.regime].id, 'hybrid'); assert.equal(w.countries.HUN.pol!.y, 2025);
  for (const [id, exp] of [['DEU', 0], ['SWE', 0], ['PRK', 5], ['CHN', 4], ['SAU', 4]] as [string, number][]) assert.equal(w.countries[id].pol!.regime, exp, id);
  const cnt = regimeCounts(w); assert.equal(cnt.reduce((a, b) => a + b, 0), sov(w).length); for (const k of [0, 1, 2, 3, 4]) assert.ok(cnt[k] >= 10, `${REGIMES[k].name}: ${cnt[k]}`);
});

test('az államforma, a kormányforma és a rezsimtípus külön változó', () => {
  const w = hun();
  for (const c of sov(w)) assert.ok(c.pol!.form in FORMS, `${c.id}: ${c.pol!.form}`);
  assert.equal(w.countries.GBR.pol!.form, 'monarchy'); assert.equal(w.countries.GBR.pol!.regime, 0);
  assert.equal(w.countries.SAU.pol!.form, 'monarchy'); assert.ok(w.countries.SAU.pol!.regime >= 4);
  assert.equal(w.countries.FRA.pol!.form, 'republic'); assert.equal(w.countries.CHN.pol!.form, 'republic');
  const combos = new Set(sov(w).map((c) => `${c.pol!.form}/${c.inst.system}/${c.pol!.regime}`)); assert.ok(combos.size >= 20, `kombinációk: ${combos.size}`);
});

test('az államforma is változhat: tömegmozgalom kikényszerítette megnyitás uralkodói kormányzás alatt köztársaságot hoz, felülről indított megnyitás nem', () => {
  const w = world('forma'), r = rngOf(w, 'polity'), sau = w.countries.SAU, omn = w.countries.OMN, tur = w.countries.TUR;
  assert.equal(sau.pol!.form, 'monarchy'); assert.equal(sau.inst.system, 'absolute'); const reg = sau.pol!.regime;
  openUp(w, sau, r, 'revolt', ['próba: tartós tömegtüntetések']);
  assert.equal(sau.pol!.form, 'republic'); assert.equal(sau.pol!.f0, 'monarchy'); assert.equal(sau.pol!.fd, w.day); assert.equal(sau.inst.system, 'parliamentary'); assert.ok(sau.inst.lower.elected);
  const e = sau.pol!.log[sau.pol!.log.length - 1]; assert.equal(e.k, 'revolt'); assert.ok(e.fx.some((x) => /köztársaság/.test(x)), e.fx.join('; ')); assert.ok(e.why.length > 0);
  // a rezsimtípus ettől független: a besorolás továbbra is a tíz mutatóból jön, tehetetlenséggel (a megnyitás napján még nem vált)
  assert.equal(sau.pol!.regime, reg); assert.ok(classify(sau.pol!.i) <= reg, 'a mutatók javultak, a besorolás ezekből számolódik');
  // felülről indított megnyitás: az uralkodó marad, alkotmányos monarchia jön létre
  openUp(w, omn, r, 'opening', ['próba: legitimációs válság']); assert.equal(omn.pol!.form, 'monarchy'); assert.equal(omn.pol!.f0, undefined); assert.equal(omn.inst.system, 'monarchy');
  assert.ok(omn.pol!.log[omn.pol!.log.length - 1].fx.some((x) => /államforma nem változik/.test(x)));
  // köztársaságban a megnyitás nem érinti az államformát
  openUp(w, tur, r, 'revolt', ['próba']); assert.equal(tur.pol!.form, 'republic'); assert.equal(tur.pol!.f0, undefined);
  for (const c of [sau, omn, tur]) assert.ok(validPolity(c.pol), c.id);
});

test('uralkodói kormányzásból alkotmányos monarchia: a reformot a nyomás hozza el, nem az idő; elkötelezett kormányoldal nélkül nyomás alatt sincs reform', () => {
  const setup = (seed: string, commit: number): World => { const w = world(seed), c = w.countries.JOR, P = c.pol!; assert.equal(P.unel, 1); assert.equal(P.form, 'monarchy');
    INDS.forEach((k, n) => { P.i[n] = k === 'corr' ? 0.25 : 0.8; }); P.i0 = [...P.i]; delete P.c0; // a kiinduló szint is ez: a mutatók nem a régi szint felé húznak vissza
    for (const p of c.parties) if (p.ideo) { p.ideo.v[D.dem] = commit; p.ideo.v[D.law] = commit; p.ideo.v0[D.dem] = commit; p.ideo.v0[D.law] = commit; } return w; };
  // tíz év, havonta beállított közhangulattal: nyomás = tartós elégedetlenség (a legitimációs válság küszöbe fölött) és utódlás utáni enyhülés;
  // nyomás nélkül a harmadik csatorna, a tiltakozó mozgósítás is nulla (különben a „nyomás nélküli” futásban is gyűlnek a nyomáshónapok, és a kimenetel egy véletlen választási eredményen múlik)
  const years = (w: World, pressure: boolean): World => { const c = w.countries.JOR, P = c.pol!; for (let m = 0; m < 120; m++) { c.satisfaction = pressure ? 36.5 : 60; if (pressure) (P.last ??= {}).thaw = w.day; else P.mob = 0; run(w, 30); } return w; };
  // Tartós nyomás alatt a kinevezett kormányzás tíz éven belül véget ér: vagy a kormányoldal alkotmányreformjával, vagy – ha az előbb érkezik – a hatalmi kör átmenetével
  // (felkelés, megegyezés, megnyitás). A reform részleteit abban a világban nézzük, ahol a reform érkezett előbb (legfeljebb két mag).
  const turned = (W: World): boolean => W.countries.JOR.pol!.log.some((e) => e.k === 'reform' || e.k === 'revolt' || e.k === 'pact' || e.k === 'opening');
  let a = years(setup('reform', 0.9), true); assert.ok(turned(a), `nyomás alatt változás tíz éven belül: ${a.countries.JOR.pol!.log.map((e) => e.k).join(' ')}`);
  if (!a.countries.JOR.pol!.log.some((e) => e.k === 'reform')) a = years(setup('reform2', 0.9), true);
  const A = a.countries.JOR.pol!, ev = A.log.find((e) => e.k === 'reform');
  assert.ok(ev, `nyomás alatt reform tíz éven belül (rf ${A.rf}, mutatók ${A.i.map((x) => Math.round(x * 100)).join(' ')})`); assert.equal(A.unel, undefined); assert.equal(A.form, 'monarchy'); assert.equal(A.f0, undefined);
  assert.ok(ev!.why.length >= 3 && ev!.fx.some((x) => /monarchia marad/.test(x))); assert.ok(ev!.d - a.start >= 365 * 2, 'a reformhoz évekig tartó nyomás kell');
  assert.ok(A.regime <= 1, `a besorolás a reform után a mutatókat követi: ${REGIMES[A.regime].id}`); assert.ok(A.hist.some(([, from, to]) => from >= 3 && to <= 1));
  // ugyanez nyomás nélkül: az elkötelezett kormányoldal és a szabad verseny önmagában nem hoz reformot
  const b = years(setup('reform', 0.9), false), B = b.countries.JOR.pol!; assert.ok(!B.log.some((e) => e.k === 'reform'), 'nyomás nélkül nincs reform'); assert.equal(B.unel, 1); assert.ok(B.regime >= 3);
  // nyomás alatt, de el nem kötelezett kormányoldallal: nincs reform, a besorolás plafonja megmarad
  const c = years(setup('reform', 0.3), true), C = c.countries.JOR.pol!; assert.ok(!C.log.some((e) => e.k === 'reform')); // (a hatalmi kör modellje ettől függetlenül hozhat fordulatot: megnyitás, megegyezéses átmenet vagy felkelés; ez nem a kormányoldal alkotmányreformja)
  assert.ok(C.unel === 1 || C.log.some((e) => e.k === 'opening' || e.k === 'revolt' || e.k === 'pact'), `reform nélkül: ${C.log.map((e) => e.k).join(' ')}`);
});
test('minden pártnak van tizenegy dimenziós profilja, és az értékek eredete jelölt', () => {
  const w = hun(); let doc = 0, est = 0;
  for (const c of sov(w)) for (const p of c.parties) { if (lump(p.name) || c.id === w.focus) continue; assert.ok(validIdeo(p.ideo), `${c.id}/${p.name}`); const x = p.ideo!; assert.ok(x.ref && x.ref.length > 5, `${c.id}/${p.name}: nincs forrásmegjelölés`);
    for (const v of x.v) assert.ok(v >= 0 && v <= 1); assert.match(x.s, /^[dce]{11}$/); if (/^V-Party/.test(x.ref)) { doc++; assert.ok(x.s.includes('d')); } else { est++; assert.ok(!x.s.includes('d'), `${c.id}/${p.name}: becsült profil nem jelölhető dokumentáltnak`); } }
  assert.ok(doc >= 300, `dokumentált: ${doc}`); assert.ok(est >= 100);
  const P = (id: string): Party => w.nation.parties.find((p) => p.id === id)!;
  assert.match(P('FIDESZ').ideo!.ref!, /^V-Party: Fidesz/); assert.match(P('DK').ideo!.ref!, /^V-Party/);
  for (const id of ['TISZA', 'MH', 'MKKP']) { assert.match(P(id).ideo!.ref!, /^becslés pártcsalád alapján/, id); assert.equal(P(id).ideo!.s, 'e'.repeat(ND)); }
  // a dokumentált értékek a forrásból jönnek
  const f = VPARTY.hu.FIDESZ.t[VPARTY.hu.FIDESZ.t.length - 1]; assert.ok(Math.abs(P('FIDESZ').ideo!.v[D.econ] - (f[1] ?? 0) / 100) < 0.011); assert.ok(Math.abs(P('FIDESZ').ideo!.v[D.nat] - (f[3] ?? 0) / 100) < 0.011);
  assert.ok(P('MH').ideo!.v[D.nat] > P('DK').ideo!.v[D.nat] + 0.3); assert.ok(P('DK').ideo!.v[D.soc] < P('FIDESZ').ideo!.v[D.soc]);
  for (const p of w.nation.parties) if (p.ideo) assert.equal(p.ideo.lab, label(p.ideo.v));
  // név szerint félrevezető párt: a portugál PSD jobbközép
  assert.ok(w.countries.PRT.parties[0].ideo!.v[D.econ] > 0.55, 'PSD');
});

test('valós személyhez a program nem rendel jellemvonást; egyéni eltérése csak dokumentált besorolásból van; a kitalált szereplőnek van saját profilja', () => {
  const w = run(hun(), 200), n = w.nation; let real = 0, fict = 0, own = 0, doc = 0;
  for (const a of Object.values(n.actors)) {
    if (a.q) { real++; assert.equal(a.pos, undefined, `${a.name}: valós személyhez a program nem tárol kitalált egyéni álláspontot`); assert.equal(persona(n, a), null);
      // egyéni eltérése csak annak van, akiről a forrás a pártjáétól eltérő besorolást közöl
      const dd = docDeviation(a.q), dv = deviation(n, a); if (!dd) assert.deepEqual(dv, [0, 0, 0, 0], a.name); else { doc++; const P = n.parties.find((p) => p.id === a.party); if (P?.ideo) dv.forEach((d, j) => assert.ok(Math.abs(d - dd[j]) < 0.02 || Math.abs(d) < Math.abs(dd[j]), `${a.name}: ${d} ≠ ${dd[j]}`)); } }
    else if (a.party && a.active) { fict++; const p = persona(n, a)!; for (const k of PERSONA) assert.ok(p[k] >= 0 && p[k] <= 1, `${a.name}/${k}`); const q = posOf(n, a); if (q) { assert.equal(q.length, 4); if (deviation(n, a).some((d) => Math.abs(d) > 0.02)) own++; } }
  }
  assert.ok(real >= 30, `valós: ${real}`); assert.ok(fict >= 5, `kitalált: ${fict}`); assert.ok(doc <= 0.1 * real, `dokumentált egyéni eltérés: ${doc}/${real} (a forrás keveset közöl)`);
  // a dokumentált eltérés szabályai: forrás nélkül nincs; a besorolás a lekérdezés idejét írja le, ezért korábbi kezdőnapra nem alkalmazzuk; a pártja címkéinek részhalmazával leírt személynél nincs különbség
  assert.equal(docDeviation(null), null); assert.equal(docDeviation('Q0'), null);
  { const all = Object.keys(STANCES.people), withDev = all.filter((q) => docDeviation(q)); assert.ok(withDev.length >= 5 && withDev.length < all.length, `dokumentált eltérés: ${withDev.length}/${all.length}`);
    for (const q of withDev) { const d = docDeviation(q)!; assert.equal(d.length, 4); assert.ok(d.every((x) => x === 0 || (Math.abs(x) >= 0.05 && Math.abs(x) <= 0.4)), `${q}: ${d}`); assert.equal(docDeviation(q, '1998-05-01'), null, 'korábbi időpontra nem alkalmazható'); assert.deepEqual(docDeviation(q, '2031-01-01'), d);
      const o = stanceOfReal(q)!, p = partyStanceOfReal(q)!, shared = new Set(p.src.map((e) => e.id)); assert.ok(o.src.some((e) => !shared.has(e.id)), `${q}: van a pártjáétól eltérő besorolása`); } } assert.ok(own >= fict * 0.5, `saját álláspont: ${own}/${fict}`);
  // olyan országban, ahol a szereplők kitaláltak, a politikusok többségének saját, a párt vonalától eltérő álláspontja van
  const g = run(world('szereplők'), 200), m = g.nation, fl = Object.values(m.actors).filter((x) => !x.q && x.party && x.active); let dev = 0;
  for (const x of fl) { const pr = persona(m, x)!; assert.ok(pr.influence >= 0 && pr.influence <= 1); if (deviation(m, x).some((d) => Math.abs(d) > 0.02)) dev++; }
  assert.ok(fl.length >= 20, `kitalált politikus: ${fl.length}`); assert.ok(dev >= fl.length * 0.6, `eltérő álláspont: ${dev}/${fl.length}`);
  // áramlat élén a felület csak kitalált, a pártban tevékeny szereplőt nevez meg: valós személyhez nem tartozik áramlat
  let realHeads = 0; for (const P of n.parties) for (const f of P.factions) { const a = n.actors[f.head], hd = factionHead(n, P, f); if (a?.q) { realHeads++; assert.equal(hd, undefined, `${P.short}/${f.name}: valós személy nem jelenhet meg áramlat élén`); } else if (hd) assert.ok(!hd.q && hd.active && hd.party === P.id); }
  assert.ok(realHeads >= 3, `a valós adatokból felépített pártok áramlatainak nincs megnevezhető vezetője: ${realHeads}`);
  let shown = 0; for (const P of m.parties) for (const f of P.factions) { const hd = factionHead(m, P, f); if (hd) { shown++; assert.equal(hd.id, f.head); } }
  assert.ok(shown >= 3, `kitalált szereplőkkel van megnevezett áramlatvezető: ${shown}`);
  { const P = m.parties.find((p) => p.factions.some((f) => factionHead(m, p, f)))!, f = P.factions.find((x) => factionHead(m, P, x))!, a = m.actors[f.head]; a.active = false; assert.equal(factionHead(m, P, f), undefined, 'a visszavonult szereplő nem vezet áramlatot'); a.active = true; a.party = null; assert.equal(factionHead(m, P, f), undefined, 'a pártból kilépett szereplő sem'); }
});

test('a profil ténylegesen hat a koalíciós hajlandóságra, a programra és a szavazásra', () => {
  const w = hun(), n = w.nation, base = n.parties.find((p) => p.id === 'TISZA')!;
  const mk = (ch: Partial<Record<(typeof DIMS)[number], number>>): Party => { const v = [...base.ideo!.v]; for (const [k, x] of Object.entries(ch)) v[D[k as (typeof DIMS)[number]]] = x!; return { ...base, ideo: { ...base.ideo!, v } }; };
  const near = mk({ econ: base.ideo!.v[D.econ] + 0.05 }), far = mk({ econ: 0.1, soc: 0.1, nat: 0.1 }), anti = mk({ dem: 0.2, law: 0.2, rad: 0.85 }), deal = mk({ comp: 0.9 }), rigid = mk({ comp: 0.1 });
  assert.ok(ideoCompat(base, near) > ideoCompat(base, far) + 0.2, 'a közeli párt jobb partner'); assert.ok(ideoCompat(base, anti) < ideoCompat(base, near) - 0.3, 'a rendszerellenes partner elutasítása');
  assert.ok(ideoCompat(deal, deal) > ideoCompat(rigid, rigid), 'a kompromisszumkészség számít');
  const tax = [...POLICY.values()].find((d) => (d.axis?.econ ?? 0) < 0)!, lib = [...POLICY.values()].find((d) => (d.axis?.soc ?? 0) > 0)!, courts = POLICY.get('courts')!;
  assert.ok(policyLean(mk({ econ: 0.1 }).ideo, tax) > 0 && policyLean(mk({ econ: 0.9 }).ideo, tax) < 0, 'gazdasági tengely'); assert.ok(policyLean(mk({ soc: 0.1, auth: 0.1 }).ideo, lib) > policyLean(mk({ soc: 0.9, auth: 0.9 }).ideo, lib), 'kulturális tengely');
  assert.ok(policyLean(mk({ law: 0.9, dem: 0.9 }).ideo, courts) > 0 && policyLean(mk({ law: 0.1, dem: 0.2 }).ideo, courts) < 0, 'jogállami elkötelezettség');
  const bill = [{ policy: courts.id, from: 0, to: 2 * courts.step }]; assert.ok(billLean(mk({ law: 0.9 }), bill) > billLean(mk({ law: 0.1 }), bill) + 0.5);
});

test('a változás mindkét irányban a kormányoldal elkötelezettségéből és az intézmények ellenállásából következik', () => {
  // A többi országban az intézményi változás vitatott átalakításokban megy végbe, amelyek el is bukhatnak (contest.ts): egy-egy világ pályája ezért a véletlenen is múlik.
  // A teszt három világ együttes képét nézi. Mindegyikben elszánt leépítő kormányoldal van a többségi kormányú Egyesült Királyságban és a kisebbségi kormányú Svédországban,
  // és elkötelezett helyreállító kormányoldal Törökországban. A negyedik világ változatlan (összehasonlítási alap).
  const set = (w: World, id: string, dem: number, law: number): void => { for (const p of w.countries[id].parties) if (p.inGov && p.ideo) { p.ideo.v[D.dem] = dem; p.ideo.v[D.law] = law; p.ideo.v0[D.dem] = dem; p.ideo.v0[D.law] = law; } };
  const IDS = ['GBR', 'SWE', 'TUR'], hold = (w: World): void => { for (const id of IDS) { const c = w.countries[id]; c.nextElection = w.day + 99999; c.stability = Math.max(c.stability, 0.7); } };
  const dem = (w: World, id: string): number => scores(w.countries[id].pol!.i).dem, mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
  const ctl = world('irány'), T = ['irány', 'irány2', 'irány3'].map((s) => world(s)); for (const w of [ctl, ...T]) { run(w, 40); hold(w); }
  const c0 = Object.fromEntries(IDS.map((id) => [id, dem(ctl, id)])), D0 = T.map((w) => Object.fromEntries(IDS.map((id) => [id, dem(w, id)]))), i0 = T.map((w) => [...w.countries.GBR.pol!.i]);
  assert.equal(ctl.countries.GBR.pol!.regime, 0); assert.ok(govOf(ctl, ctl.countries.GBR).share > 0.55); assert.ok(govOf(ctl, ctl.countries.SWE).share < 0.5);
  for (const w of T) { set(w, 'GBR', 0.3, 0.1); set(w, 'SWE', 0.3, 0.1); set(w, 'TUR', 0.9, 0.9); }
  for (const w of [ctl, ...T]) { const end = w.day + 365 * 7; while (w.day < end) { tick(w); hold(w); } }
  assert.equal(ctl.countries.GBR.pol!.regime, 0, 'változatlan kormányoldallal a stabil demokrácia stabil marad'); assert.ok(Math.abs(dem(ctl, 'GBR') - c0.GBR) < 0.05 && Math.abs(dem(ctl, 'SWE') - c0.SWE) < 0.05, `GBR ${c0.GBR.toFixed(2)} → ${dem(ctl, 'GBR').toFixed(2)}, SWE ${c0.SWE.toFixed(2)} → ${dem(ctl, 'SWE').toFixed(2)}`);
  // leépülés a többségi kormány alatt: átlagosan érdemi, a legmélyebb világban rezsimváltásig jut, naplózott okokkal
  const fall = T.map((w, k) => D0[k].GBR - dem(w, 'GBR')), small = T.map((w, k) => D0[k].SWE - dem(w, 'SWE')), txt = `többségi: ${fall.map((x) => x.toFixed(2)).join(', ')}; kisebbségi: ${small.map((x) => x.toFixed(2)).join(', ')}`;
  assert.ok(mean(fall) > 0.08 && Math.max(...fall) > 0.1 && Math.min(...fall) > 0, `leépülés – ${txt}`);
  const deep = fall.indexOf(Math.max(...fall)), bs = T[deep].countries.GBR.pol!; assert.ok(bs.regime >= 1, REGIMES[bs.regime].name);
  const down = bs.log.find((e) => e.k === 'down')!; assert.ok(down, 'a leépülés naplózott'); assert.match(down.why.join(' '), /hatalomkoncentráció/); assert.ok(down.fx.length > 0);
  const hit = new Set<number>(); AREAS.forEach((A, a) => { if (A.ks.some((k) => bs.i[k] < i0[deep][k] - 0.05)) hit.add(a); }); assert.ok(hit.size >= 2, `több terület is romlik: ${[...hit].map((a) => AREAS[a].key).join(', ')}`);
  for (const w of T) assert.equal(w.countries.GBR.pol!.form, 'monarchy', 'az államforma a rezsimváltástól független');
  // kisebbségi kormány ugyanazzal a szándékkal sokkal kevesebbet tud leépíteni: a parlamenti többség hiánya fék, a kísérletei gyakrabban akadnak el
  assert.ok(mean(small) < 0.6 * mean(fall), txt);
  // helyreállítás az elkötelezett kormányoldal alatt
  const rise = T.map((w, k) => dem(w, 'TUR') - D0[k].TUR); assert.ok(mean(rise) > 0.04 && Math.max(...rise) > 0.06, `helyreállítás: ${rise.map((x) => x.toFixed(2)).join(', ')}`);
  const best = rise.indexOf(Math.max(...rise)), ct = T[best].countries.TUR.pol!; assert.ok(ct.regime < ct.r0, 'a rezsim besorolása javult'); const up = ct.log.find((e) => e.k === 'up')!; assert.match(up.why.join(' '), /intézmény-helyreállítás/);
  // minden átalakításnak és minden bukásnak van oka és következménye; a három világ útja nem azonos; a játszott országban a mechanizmus nem működik
  const ev = T.map((w) => IDS.flatMap((id) => w.countries[id].pol!.log.filter((e) => /^drive|^stall/.test(e.k)))); assert.ok(ev.every((l) => l.length >= 2));
  for (const e of ev.flat()) assert.ok(e.why.length >= 2 && e.why.every((x) => x.length > 8) && e.fx.length >= 1, `${e.t}: ${e.why.join(' | ')}`);
  assert.ok(ev.flat().some((e) => e.k === 'stall') && ev.flat().some((e) => e.k === 'drive-') && ev.flat().some((e) => e.k === 'drive+'));
  assert.equal(new Set(T.map((w) => w.countries.GBR.pol!.log.filter((e) => /^drive|^stall/.test(e.k)).map((e) => e.k + e.t).join())).size, 3, 'három világ, három út');
  for (const w of T) assert.ok(!w.countries.DEU.pol!.cg && !w.countries.DEU.pol!.log.some((e) => /^drive|^stall/.test(e.k)));
});

test('egyenlőtlen feltételek: a hivatalban lévők előnye a választás tisztaságától és a sajtótól függ', () => {
  const w = hun();
  assert.equal(tilt(w.countries.DEU), 1); assert.ok(tilt(w.countries.TUR) > 1.15); assert.ok(tilt(w.countries.RUS) > tilt(w.countries.TUR));
  assert.equal(blame(w.countries.SWE), 1); assert.ok(blame(w.countries.RUS) < 0.75);
  assert.equal(noContest(w.countries.DEU), false); assert.equal(noContest(w.countries.CHN), true);
  const g = govOf(w, w.countries.HUN); assert.ok(g.party && g.names.includes('Tisza')); assert.ok(g.share > 0.5 && g.dem > 0.7);
});

test('vesztes választás egyenlőtlen feltételek mellett: az elkötelezett kormányoldal átadja a hatalmat, a gyengén elkötelezett, ellensúlyok nélküli hatalom nem mindig', () => {
  const w = hun(), c = w.countries.TUR, P = c.pol!; assert.equal(P.regime, 3);
  // ugyanaz az állapot negyvenszer, kétféle kormányoldallal: a kimenetel esélye az állapotból jön
  const trial = (commit: number): number => { let n = 0; const v0 = c.parties.map((p) => p.ideo && [...p.ideo.v]);
    for (const p of c.parties) if (p.inGov && p.ideo) { p.ideo.v[D.dem] = commit; p.ideo.v[D.law] = commit; }
    for (let k = 0; k < 40; k++) { const keep = structuredClone(P), st = c.stability, shocks = structuredClone(c.shocks);
      if (annul(w, c)) { n++; const ev = P.log[P.log.length - 1]; assert.equal(ev.k, 'annul'); assert.ok(ev.why.length >= 3 && ev.fx.length >= 2);
        assert.ok(!c.parties.some((p) => (ev.t + ev.why.join() + ev.fx.join()).includes(p.short)), 'az esemény országszintű, pártot nem nevez meg'); assert.ok(P.i[I.elect] < keep.i[I.elect] - 0.2 && P.mob > keep.mob); }
      Object.assign(P, keep); for (const key of Object.keys(P) as (keyof typeof P)[]) if (!(key in keep)) delete P[key]; c.stability = st; c.shocks = shocks; }
    c.parties.forEach((p, i) => { if (p.ideo && v0[i]) p.ideo.v = v0[i] as number[]; }); return n; };
  assert.equal(trial(0.8), 0, 'elkötelezett kormányoldal átadja a hatalmat'); const weak = trial(0.1); assert.ok(weak >= 8 && weak <= 32, `gyengén elkötelezett hatalom: néha igen, néha nem (${weak}/40)`);
  // demokráciában és zárt diktatúrában a szabály nem lép működésbe (ott a hatalom nem ezen a választáson dől el)
  assert.equal(annul(w, w.countries.FRA), false); assert.equal(annul(w, w.countries.RUS), false);
  assert.equal(wear(w.countries.SWE), 1); assert.ok(wear(w.countries.RUS) < 0.7, 'ahol a nyilvánosság nem szabad, a kormányzás lassabban kopik');
});

test('megsemmisített választás a választási kódon át: a távozó kormányoldal elkötelezettsége dönt, nem a győztesé', () => {
  // Törökország (versengő autoriter): az ellenzék nagy fölénnyel nyer, a győztes elkötelezett. Tíz mag, kétféle távozó kormányoldal.
  const trial = (commit: number, seed: string): 'annul' | 'change' | 'stay' => { const w = hun(seed), c = w.countries.TUR, P = c.pol!; assert.equal(P.regime, 3);
    const gov = c.parties.filter((p) => p.inGov), opp = c.parties.filter((p) => !p.inGov && p.ideo).sort((a, b) => b.support - a.support), ids = gov.map((p) => p.id).join();
    for (const p of gov) { if (p.ideo) { p.ideo.v[D.dem] = commit; p.ideo.v[D.law] = commit; } p.support *= 0.25; }
    for (const p of opp) { p.ideo!.v[D.dem] = 0.9; p.ideo!.v[D.law] = 0.9; } opp[0].support += 0.45; c.stability = 0.7; c.nextElection = w.day + 2; const d0 = w.day, e0 = P.i[I.elect];
    for (let i = 0; i < 45; i++) tick(w); // a külföldi politika havonta lép
    const ev = P.log.filter((e) => e.d >= d0).map((e) => e.k), now = c.parties.filter((p) => p.inGov).map((p) => p.id).join();
    if (ev.includes('annul')) { assert.ok(now.split(',').every((id) => ids.split(',').includes(id)) && now.includes(gov[0].id), `megsemmisítés után a régi kormányoldal marad (${ids} → ${now})`); assert.ok(P.i[I.elect] < e0 - 0.2); return 'annul'; }
    return now === ids ? 'stay' : 'change'; };
  const S = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10'], weak = S.map((s) => trial(0.05, s)), firm = S.map((s) => trial(0.8, s));
  assert.ok(firm.every((x) => x === 'change'), `elkötelezett távozó kormányoldal átadja a hatalmat (${firm.join(' ')})`);
  const n = weak.filter((x) => x === 'annul').length; assert.ok(n >= 1 && n <= 9 && weak.every((x) => x !== 'stay'), `gyengén elkötelezett távozó hatalom: néha megsemmisíti, néha átadja (${weak.join(' ')})`);
});

test('új pártelnök (kitalált szereplő) idővel a saját irányába húzza a pártot; az esemény naplózott', () => {
  const w = run(hun('elnök'), 60), n = w.nation;
  // a vizsgált párt a legerősebb olyan ellenzéki párt, amelyben van kitalált politikus: egy törpepárt a három év alatt megszűnhet, és akkor nem a vezető hatását mérnénk
  const a = Object.values(n.actors).filter((x) => !x.q && x.active && x.party && x.party !== 'TISZA' && n.parties.some((p) => p.id === x.party && p.active && p.ideo && p.leader !== x.id)).sort((x, y) => (n.support[y.party!] ?? 0) - (n.support[x.party!] ?? 0))[0]; assert.ok(a, 'kell kitalált politikus egy ellenzéki pártban');
  const P = n.parties.find((p) => p.id === a.party)!;
  const e0 = P.ideo!.v[D.econ]; a.pos = [0.08, P.ideo!.v[D.soc], P.ideo!.v[D.auth], P.ideo!.v[D.nat]]; a.traits.loyalty = 0; P.leader = a.id;
  const end = w.day + 365 * 3; let alive = 0; while (w.day < end) { tick(w); if (P.active) alive++; if (P.active && n.actors[a.id].active) { P.leader = a.id; a.pos[0] = 0.08; } }
  assert.ok(P.ideo!.log.some((e) => e.k === 'leader'), 'a vezetőváltás bekerül a párt történetébe');
  assert.ok(P.ideo!.v[D.econ] < e0 - 0.04, `gazdasági tengely: ${e0.toFixed(2)} → ${P.ideo!.v[D.econ].toFixed(2)}`);
  // évente egy pillanatkép, amíg a párt létezik (egy törpepárt a három év alatt megszűnhet: akkor a megszűnésig)
  assert.ok(P.ideo!.hist.length >= Math.min(3, 1 + Math.floor(alive / 366)), `évenkénti pillanatkép az ideológiai történethez (${P.ideo!.hist.length}, a párt ${alive} napig létezett)`);
});

test('valós pártelnök: csak a szimulációban hivatalba lépő, a pártjáétól dokumentáltan eltérő besorolású személy húzza a pártot; a kezdőnapi elnök nem', () => {
  const w = run(hun('valós-elnök'), 60), n = w.nation;
  // a kezdőnapon hivatalban lévő elnökök: akkor sincs célpont, ha a személyről van dokumentált eltérés (a párt dokumentált profilja már az ő vezetése alatt készült)
  for (const P of n.parties) if (P.ideo) assert.equal(P.ideo.lt, undefined, P.short);
  const withDev = Object.values(n.actors).filter((x) => x.q && x.active && x.party && docDeviation(x.q)); assert.ok(withDev.length >= 1, 'kell olyan valós szereplő, akiről a forrás a pártjáétól eltérő besorolást közöl');
  const a = withDev[0], P = n.parties.find((p) => p.id === a.party)!, x = P.ideo!, dd = docDeviation(a.q)!, was = P.leader;
  // egy másik valós párttag veszi át az elnökséget (róla a forrás nem közöl eltérő besorolást), majd a vizsgált személy tér vissza: mindkettő szimulált esemény
  const other = Object.values(n.actors).find((y) => y.q && y.active && y.party === P.id && y.id !== a.id && !docDeviation(y.q))!; assert.ok(other, 'kell másik valós párttag');
  P.leader = other.id; for (let i = 0; i < 40; i++) tick(w);
  assert.equal(x.lt, undefined, 'dokumentált eltérés nélkül nincs húzás'); assert.match(x.log.filter((e) => e.k === 'leader').at(-1)!.why!.join(' '), /nem közöl/);
  const line = [x.v[D.econ], x.v[D.soc], x.v[D.auth], x.v[D.nat]]; P.leader = a.id; for (let i = 0; i < 40; i++) { tick(w); P.leader = a.id; }
  const lt = (P.ideo as { lt?: number[] }).lt; assert.ok(lt, 'a dokumentált eltérésből célpont lesz'); lt.forEach((v, j) => assert.ok(Math.abs(v - Math.min(0.98, Math.max(0.02, line[j] + dd[j]))) < 0.03, `${j}. tengely: ${v} a várt ${(line[j] + dd[j]).toFixed(3)} helyett`));
  const ev = x.log.filter((e) => e.k === 'leader').at(-1)!; assert.match(ev.why!.join(' '), /dokumentált besorolása eltér.*Wikidata.*becslések/); assert.doesNotMatch(ev.t + ev.why!.join(' '), /jellem|személyiség/);
  assert.notEqual(was, undefined);
});

test('determinisztikus, és a korábbi mentés (profilok nélkül) betöltéskor kiegészül', () => {
  const a = run(hun('azonos'), 500), b = run(hun('azonos'), 500), c = run(hun('más'), 500);
  assert.equal(stateHash(a), stateHash(b)); assert.notEqual(stateHash(a), stateHash(c));
  const old = hun('régi'); for (const x of Object.values(old.countries)) { delete x.pol; for (const p of x.parties) delete p.ideo; } for (const p of old.nation.parties) { delete p.ideo; for (const f of p.factions) delete f.lean; } for (const q of Object.values(old.nation.actors)) delete q.pos;
  ensurePolity(old); const fresh = hun('régi');
  for (const id of ['HUN', 'DEU', 'RUS', 'BRA']) assert.deepEqual(old.countries[id].pol!.i, fresh.countries[id].pol!.i, id);
  assert.deepEqual(old.nation.parties.find((p) => p.id === 'FIDESZ')!.ideo!.v, fresh.nation.parties.find((p) => p.id === 'FIDESZ')!.ideo!.v);
  run(old, 400); for (const x of sov(old)) assert.ok(validPolity(x.pol), x.id); for (const p of old.nation.parties) if (p.active && p.id !== 'EGYEB' && p.id !== 'NEMZ') assert.ok(validIdeo(p.ideo), p.id);
});

test('tizenkét év játékos nélkül: érvényes állapot, nincs tömeges átrendeződés, a változásoknak oka és következménye van', () => {
  const r = run12(), w = r.w;
  for (const c of sov(w)) { const P = c.pol!; assert.ok(validPolity(P), c.id); for (const v of P.i) assert.ok(v >= 0 && v <= 1); for (const e of P.log) { assert.ok(e.t.length > 5); if (e.k === 'up' || e.k === 'down') { assert.ok(e.why.length > 0, `${c.id}: ok nélküli rendszerváltás`); assert.ok(e.fx.length > 0, `${c.id}: következmény nélküli rendszerváltás`); assert.ok(e.from !== undefined && e.to !== undefined); } }
    for (const p of c.parties) if (p.ideo) { assert.ok(validIdeo(p.ideo), `${c.id}/${p.name}`); for (const v of p.ideo.v) assert.ok(v >= 0 && v <= 1); } }
  // A dokumentált múltban (V-Dem v16, a játék besorolásával) tizenkét év alatt az országok 50–62%-ának nem változott a besorolása (1990–2002: 50%, 2001–2013: 62%, 2013–2025: 61%).
  // A korábbi elvárás (legalább 150 változatlan ország, 76%) a dokumentáltnál jóval mozdulatlanabb világot írt elő; az elvárás most a dokumentált sáv köré húzott tartomány.
  { const n = r.moved + r.stable; assert.ok(r.stable / n >= 0.45 && r.stable / n <= 0.8, `változatlan rezsimű ország: ${r.stable}/${n}`); } assert.ok(Math.abs(r.dem[2] - r.dem[0]) < 0.06, `átlagos demokráciaindex: ${r.dem.map((x) => x.toFixed(3)).join(' → ')}`);
  assert.ok(r.changes.length >= 3, 'tizenkét év alatt van rendszerváltás a világban'); assert.equal(r.focus.regime.length, 13);
  assert.ok(Math.abs(w.nation.democracy - scores(w.countries.HUN.pol!.i).dem) < 1e-9, 'a játszott ország demokráciamutatója az intézményi mutatókból számolódik');
  for (const p of w.nation.parties) if (p.ideo) for (const e of p.ideo.log) { assert.ok(e.t.length > 3); if (e.k === 'drift' || e.k === 'defeat') assert.ok((e.why ?? []).length > 0, `${p.short}: ${e.t}`); }
});

test('külföldi választás: a vezető kormánypárt támogatottságának változása okokra bontható, és az okok összege a tényleges változást adja', () => {
  // a bontás számtana: a tagok pontértékének összege a kezdő és a záró támogatottság különbsége
  const lead = { short: 'A', support: 0.4 * Math.exp(0.1 - 0.3 + 0.05 + 0.02) }, c = { acc: [0.1, -0.3, 0, 0, 0.05, 0.02, 0.4, 3], govNo: 3, govSince: 0, satisfaction: 44 } as unknown as Country;
  const why = electionWhy(c, lead as never, 365 * 6)!; assert.match(why[0], /40,0% → 35,1%/);
  const sum = why.slice(1).reduce((x, t) => x + Number(/([+−])(\d+,\d) pont$/.exec(t)!.slice(1).join('').replace('−', '-').replace(',', '.')), 0);
  assert.ok(Math.abs(sum - 100 * (lead.support - 0.4)) < 0.25, `a tagok összege ${sum.toFixed(2)}, a változás ${(100 * (lead.support - 0.4)).toFixed(2)} pont`);
  assert.equal(electionWhy({ ...c, govNo: 4 } as Country, lead as never, 1), undefined, 'kormányváltás után a korábbi kormány bontása nem öröklődik');
  // tizenkét év alatt a világ választásainak túlnyomó többségéhez tartozik bontás (kivétel: a játék első hónapjának választása és a félidős választás)
  const w = run12().w; let n = 0, m = 0;
  for (const [id, l] of Object.entries(w.archive ?? {})) { if (id === w.focus) continue; assert.equal(l[0].why, undefined);
    for (const r of l.slice(1)) if (r.kind === 'lower' && r.sim && r.note !== 'félidős választás') { n++; if (r.why) { m++; assert.ok(r.why.length >= 2 && r.why.every((t) => t.length > 8), `${id}: ${r.why.join(' | ')}`); } } }
  assert.ok(n > 300 && m >= 0.97 * n, `külföldi választás: ${n}, okbontással: ${m}`);
  // a kezdő sor a kezdőnapi összetételt mutatja, nem az első szimulált választásét
  const w0 = newGame({ seed: 'arch', mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' }), before = Object.fromEntries(Object.values(w0.countries).map((x) => [x.id, x.parties.filter((q) => q.seats > 0).length]));
  for (let i = 0; i < 400; i++) tick(w0);
  for (const [id, l] of Object.entries(w0.archive ?? {})) if (id !== w0.focus && before[id] !== undefined) { assert.equal(l[0].sim, false, id); assert.equal(l[0].seats!.length, before[id], `${id}: a kezdő sor a kezdőnapi összetétel`); }
});

test('a felület nézetrétege: a dokumentált múlt és a szimuláció külön idősor, a számlálások egyeznek az állapottal', () => {
  const w = run12().w, all = sov(w), y0 = ymd(w.start).y;
  // pártok: csak profillal rendelkező, nem gyűjtő tételek, támogatottság szerint; a játszott országé teljes értékű
  const hp = partiesOf(w, 'HUN'), dp = partiesOf(w, 'DEU'); assert.ok(hp.length >= 2 && dp.length >= 4);
  assert.ok(hp.every((p) => p.full && !lump(p.name)) && dp.every((p) => !p.full && !lump(p.name)));
  for (const l of [hp, dp]) for (let i = 1; i < l.length; i++) assert.ok(l[i - 1].support >= l[i].support);
  // útvonal: időrendben, a vége a mostani érték (a pillanatképek egész százalékra kerekítettek)
  for (const p of [...hp, ...dp]) for (const k of [D.econ, D.rad, D.dem]) { const t = dimTrail(p.ideo, k, w.day); assert.ok(t.length >= 1); for (let i = 1; i < t.length; i++) assert.ok(t[i][0] >= t[i - 1][0]); assert.ok(Math.abs(t[t.length - 1][1] - p.ideo.v[k]) < 0.011, `${p.short}: ${t[t.length - 1][1]} / ${p.ideo.v[k]}`); assert.ok(t[t.length - 1][0] <= w.day); }
  // idősor: a dokumentált rész a kiinduló évig tart, a szimulált a kezdőnapon indul; a kettő nem keveredik
  for (const key of ['dem', I.press, I.corr] as const) { const T = track(w, 'HUN', key), P = w.countries.HUN.pol!;
    assert.ok(T.doc.length >= 30, 'dokumentált múlt'); assert.ok(T.doc.every(([y, v]) => y <= (T.y0 ?? y0) && y <= y0 && v >= 0 && v <= 1)); assert.equal(Math.floor(T.sim[0][0]), y0);
    assert.ok(T.sim.every(([y, v], i) => y >= y0 && v >= 0 && v <= 1 && (i === 0 || y > T.sim[i - 1][0])), 'a szimulált szakasz a kezdőnaptól, időrendben'); assert.ok(T.sim.length >= 12);
    const now = key === 'dem' ? scores(P.i).dem : P.i[key], first = key === 'dem' ? scores(P.i0).dem : P.i0[key]; assert.ok(Math.abs(T.sim[0][1] - first) < 1e-9); assert.ok(Math.abs(T.sim[T.sim.length - 1][1] - now) < 0.011); }
  const est = all.find((c) => c.pol!.src === 'est'); if (est) { const T = track(w, est.id, 'dem'); assert.equal(T.doc.length, 0, 'becsült kiindulású országnak nincs dokumentált idősora'); assert.ok(T.sim.length >= 1); }
  // évenkénti megoszlás: minden évben minden szuverén ország pontosan egy rezsimtípusban van; az utolsó év a mostani állapot
  const Y = regimeYears(w); assert.equal(Y.years.length, 13); assert.equal(Y.years[0], y0); assert.equal(Y.n.length, REGIMES.length);
  Y.years.forEach((_, i) => assert.equal(Y.n.reduce((s, r) => s + r[i], 0), all.length)); REGIMES.forEach((_, r) => assert.equal(Y.n[r][12], all.filter((c) => c.pol!.regime === r).length));
  // váltások: a legfrissebb elöl, országonként összefüggő lánc a kiinduló besorolástól a mostaniig
  const ch = worldChanges(w); assert.equal(ch.length, all.reduce((s, c) => s + c.pol!.hist.length, 0)); assert.ok(ch.length >= 3);
  for (let i = 1; i < ch.length; i++) assert.ok(ch[i - 1].d >= ch[i].d); for (const x of ch) { assert.notEqual(x.from, x.to); assert.ok(x.name.length > 1 && x.d > w.start && x.d <= w.day); if (x.ev) assert.ok(x.ev.why.length > 0 && x.ev.fx.length > 0, `${x.c}: ok és következmény`); }
  assert.ok(ch.filter((x) => x.ev).length >= ch.length * 0.8, 'a váltások túlnyomó többségéhez megvan a naplóbejegyzés');
  for (const c of all) { const l = changesOf(w, c.id), P = c.pol!; let r = P.r0; for (const x of l) { assert.equal(x.from, r, c.id); r = x.to; } assert.equal(r, P.regime, c.id); }
  // országlista: minden szuverén ország egyszer, index szerint csökkenő sorban
  const rows = countryRows(w); assert.equal(rows.length, all.length); assert.equal(new Set(rows.map((x) => x.c)).size, all.length);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].dem >= rows[i].dem); for (const x of rows) { assert.equal(x.regime, w.countries[x.c].pol!.regime); assert.equal(x.est, w.countries[x.c].pol!.src !== 'vdem'); }
});
