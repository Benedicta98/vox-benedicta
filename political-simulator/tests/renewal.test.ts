/**
 * A pártrendszer megújulása a játszott országon kívül (src/polity/renewal.ts): új párt csak az állapotból következően jelenik meg
 * (hiteltelenség, betöltetlen irányzat, átjárhatóság), az okai visszakövethetők, és a tartósan életképtelen párt megszűnik.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/game/newgame.ts';
import { tick } from '../src/game/tick.ts';
import type { Country, LightParty, World } from '../src/world/types.ts';
import type { Rng } from '../src/core/rng.ts';
import { afterElectionRenewal, discredit, entryChance, niches, permeability, stepDiscredit, stepRenewal } from '../src/polity/renewal.ts';
import { eligible } from '../src/polity/elite.ts';
import { electionWhy } from '../src/world/diplomacy.ts';
import { D } from '../src/polity/dims.ts';

const game = (seed: string): World => newGame({ seed, mode: 'observer', country: 'HUN', scenario: 'hu-2026-12' });
const run = (w: World, years: number): void => { const end = w.day + Math.round(years * 365.25); while (w.day < end) tick(w); };
/** rögzített „véletlen”: a megjelenés biztosan bekövetkezik (r.f() = 0), a választások az első elemre esnek */
const sure = { f: () => 0, int: (a: number) => a } as unknown as Rng, never = { f: () => 0.999999, int: (a: number) => a } as unknown as Rng;
const sum = (c: Country): number => c.parties.reduce((a, p) => a + p.support, 0);
const leadOf = (c: Country): LightParty | undefined => [...c.parties].filter((p) => p.inGov).sort((a, b) => b.seats - a.seats)[0];

test('átjárhatóság: a rögzült, egyéni körzetes rendszer zártabb, a képlékeny arányos rendszer nyitottabb', () => {
  const w = game('megujul-a'), P = (id: string): number => permeability(w.countries[id]);
  assert.ok(P('USA') < 0.2, `USA ${P('USA')}`); assert.ok(P('USA') < P('DEU') && P('DEU') < P('ITA'), `USA ${P('USA')}, DEU ${P('DEU')}, ITA ${P('ITA')}`);
  for (const c of Object.values(w.countries)) { const p = permeability(c); assert.ok(p >= 0.05 && p <= 1, `${c.id}: ${p}`); }
});

test('hiteltelenség: kormányon a rossz megítélés építi, ellenzékben lassan halványul, a jól kormányzó pártot nem terheli', () => {
  const w = game('megujul-b'), c = w.countries.SWE, gov = c.parties.filter((p) => p.inGov && eligible(p)), opp = c.parties.filter((p) => !p.inGov && eligible(p));
  assert.ok(gov.length && opp.length); c.satisfaction = 28; for (const p of c.parties) delete p.dc;
  for (let m = 0; m < 48; m++) stepDiscredit(c, w.day + 30 * m, w.start);
  const g4 = gov[0].dc!; assert.ok(g4 > 0.5, `négy év rossz kormányzás után: ${g4}`); assert.ok(opp.every((p) => p.dc === 0), 'az ellenzéket a kormány megítélése nem terheli');
  const d4 = discredit(c); assert.ok(d4 > 0.1 && d4 < g4, `az egész kínálat hitelvesztése a kormánypártok súlyával arányos: ${d4}`);
  // ellenzékbe kerülve: a rossz emlék évekig megmarad, de halványul
  for (const p of c.parties) p.inGov = !p.inGov; c.satisfaction = 60; for (let m = 0; m < 60; m++) stepDiscredit(c, w.day + 30 * (48 + m), w.start);
  assert.ok(gov[0].dc! < g4 * 0.75 && gov[0].dc! > g4 * 0.4, `öt év ellenzékben: ${g4} → ${gov[0].dc}`); assert.ok(opp.every((p) => (p.dc ?? 0) < 0.02), 'a jó megítélésű kormány pártjai nem vesztenek hitelt');
});

test('betöltetlen irányzatok: ahol erős párt áll, ott nincs hely; ha eltűnik, hely nyílik, és a kereslet az ország helyzetéből jön', () => {
  const w = game('megujul-c'), c = w.countries.DEU, all = niches(w, c);
  assert.ok(all.length >= 8 && all.every((n) => n.vac >= 0 && n.vac <= 1 && n.demand >= 0 && n.demand <= 1 && n.why.length > 5));
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].score >= all[i].score, 'pontszám szerint rendezve');
  // a legnagyobb párthoz legközelebb eső irányzat foglalt
  const big = [...c.parties].filter((p) => p.ideo && eligible(p)).sort((a, b) => b.support - a.support)[0], near = [...all].sort((a, b) => dist3(a.v, big.ideo!.v) - dist3(b.v, big.ideo!.v))[0];
  assert.ok(near.vac < 0.35, `${near.fam}: ${near.vac}`);
  const s0 = big.support; big.support = 0.004; const freed = niches(w, c).find((n) => n.key === near.key)!; big.support = s0; assert.ok(freed.vac > near.vac + 0.2, `a párt nélkül: ${near.vac} → ${freed.vac}`);
  // a hitelét vesztett párt rosszul tölti be a helyét: kihívónak nyílik tér mellette
  const d0 = big.dc; big.dc = 1; const worn = niches(w, c).find((n) => n.key === near.key)!; big.dc = d0; assert.ok(worn.vac > near.vac + 0.1 || near.vac > 0.9, `hitelvesztett párt mellett: ${near.vac} → ${worn.vac}`);
  // nagyobb egyenlőtlenség: nagyobb kereslet a rendszert balról bíráló irányzatra
  const b0 = all.find((n) => n.key === 'balpop')!.demand, g0 = c.eco.gini; c.eco.gini = Math.min(0.62, g0 + 0.2); const b1 = niches(w, c).find((n) => n.key === 'balpop')!.demand; c.eco.gini = g0; assert.ok(b1 > b0 + 0.05, `${b0} → ${b1}`);
});
const dist3 = (a: number[], b: number[]): number => Math.hypot(a[D.econ] - b[D.econ], a[D.soc] - b[D.soc], a[D.nat] - b[D.nat]);

test('a megjelenés esélye az állapotból következik: hitelvesztés növeli, a friss pártok jelenléte és a verseny hiánya kizárja', () => {
  const w = game('megujul-d'), c = w.countries.ITA; for (const p of c.parties) p.dc = 0; const calm = entryChance(w, c);
  for (const p of c.parties) if (eligible(p)) p.dc = 0.6; const crisis = entryChance(w, c);
  assert.ok(crisis.h > 3 * calm.h && crisis.h < 0.7 && calm.h < 0.1, `nyugodt: ${calm.h}, hitelvesztett kínálat: ${crisis.h}`); assert.ok(crisis.D > 0.5 && calm.D === 0);
  // rögzült pártrendszerben nyugodt időben évtizedenként legfeljebb néhány új párt jelenik meg
  { const g = w.countries.DEU; for (const p of g.parties) p.dc = 0; const h = entryChance(w, g).h; assert.ok(h < 0.012 && h < calm.h / 2, `DEU nyugodt időben: ${h}, ITA: ${calm.h}`); }
  // ugyanaz a hitelvesztés zárt pártrendszerben sokkal kevesebb új pártot szül
  const u = w.countries.USA; for (const p of u.parties) if (eligible(p)) p.dc = 0.6; assert.ok(entryChance(w, u).h < crisis.h / 8, `USA ${entryChance(w, u).h}, ITA ${crisis.h}`);
  // friss, megerősödött új párt mellett nincs hely még egynek
  const young = c.parties.filter(eligible)[1], b0 = young.born, h0 = entryChance(w, c).h; young.born = w.day - 400; const s0 = young.support; young.support = Math.max(s0, 0.15); assert.ok(entryChance(w, c).h < 0.75 * h0, 'friss párt mellett kisebb a hely'); young.support = 0.45; assert.equal(entryChance(w, c).h, 0); young.born = b0; young.support = s0;
  // verseny nélkül nincs pártalapítás
  const x = Object.values(w.countries).find((k) => k.pol && k.pol.regime >= 4 && k.id !== w.focus)!; for (const p of x.parties) p.dc = 0.9; assert.equal(entryChance(w, x).h, 0, `${x.id}: zárt rendszerben nincs új párt`);
});

test('új párt: kitalált alapítóval, okokkal és következményekkel jelenik meg, a szavazóit a hitelüket vesztett, hozzá közel álló pártoktól veszi', () => {
  const w = game('megujul-e'); run(w, 0.1); const c = w.countries.ITA; for (const p of [...c.parties]) if (p.born) { c.parties.splice(c.parties.indexOf(p), 1); delete c.base![p.id]; } // a mérés előtt esetleg megjelent új párt nélkül
  { const t = sum(c); for (const p of c.parties) p.support /= t; } const n0 = c.parties.length, lead = leadOf(c)!; for (const p of c.parties) if (eligible(p)) p.dc = p.inGov ? 0.7 : 0.1;
  const before = new Map(c.parties.map((p) => [p.id, p.support])), known = new Set<string>(); for (const k of Object.values(w.countries)) for (const p of k.parties) if (k === c || p.documented) known.add(p.name); // ugyanaz a kör, mint a névadásban: valós párt nevét egyik új párt sem kapja, két ország kitalált pártja viszont viselhet azonos nevet
  c.acc = [0, 0, 0, 0, 0, 0, lead.support, c.govNo, 0, 0]; stepRenewal(w, c, sure); assert.equal(c.parties.length, n0 + 1, 'a párt megjelent');
  const p = c.parties[c.parties.length - 1], E = c.elite!, L = E.p[p.leader!];
  assert.ok(!p.documented && p.born === w.day && p.dc === 0 && p.seats === 0 && !p.inGov && p.support >= 0.01); assert.ok(!known.has(p.name), `a név nem egyezik egyetlen ismert pártéval sem: ${p.name}`);
  assert.ok(L && !L.q && L.role === 'L' && L.party === p.id && L.t, 'az alapító kitalált szereplő'); assert.ok(p.ideo && (p.ideo.lab ?? '').length > 3);
  assert.ok(Math.abs(sum(c) - 1) < 1e-9, `a támogatottságok összege: ${sum(c)}`); assert.ok(c.base![p.id] > 0 && Math.abs(c.base![p.id] - (0.4 + 0.6 * permeability(c)) * p.support) < 1e-9, 'az új párt tartós tábora az átjárhatósággal arányos része az induló támogatottságnak');
  { const g = w.countries.DEU; for (const q of g.parties) if (eligible(q)) q.dc = q.inGov ? 0.7 : 0.1; stepRenewal(w, g, sure); const q = g.parties[g.parties.length - 1]; assert.ok(q.born === w.day && g.base![q.id] < 0.75 * q.support, 'rögzült rendszerben az új párt tábora jóval gyengébb a pillanatnyi támogatottságánál'); }
  const ev = c.pol!.log[c.pol!.log.length - 1]; assert.equal(ev.k, 'newparty'); assert.ok(ev.why.length >= 3 && ev.why.every((x) => x.length > 8) && ev.fx.length >= 2, JSON.stringify(ev));
  assert.ok(/hitelvesztése: \d+\/100/.test(ev.why[0]) && /betöltetlen irányzat/.test(ev.why[1]) && /átjárhatósága: \d+\/100/.test(ev.why[2]));
  // a kormánypártok (nagyobb hitelvesztés) arányosan többet vesztettek, mint a hasonló távolságra álló ellenzékiek összessége
  let gl = 0, gs = 0, ol = 0, os = 0; for (const q of c.parties) { const b = before.get(q.id); if (b === undefined || !eligible(q)) continue; if (q.inGov) { gl += b - q.support; gs += b; } else { ol += b - q.support; os += b; } }
  assert.ok(gl / gs > ol / os, `kormánypártok vesztesége ${(100 * gl / gs).toFixed(1)}%, ellenzéké ${(100 * ol / os).toFixed(1)}%`);
  // a választási okbontás külön tagként mutatja
  assert.ok(c.acc[9] < 0); const why = electionWhy(c, lead, w.day + 30); if (Math.abs(100 * (before.get(lead.id)! - lead.support)) >= 0.5) assert.ok(why!.some((x) => /új párt megjelenése/.test(x)), JSON.stringify(why));
  // ha a sorsolás nem kedvez, semmi nem történik (a hiteltelenség könyvelésén kívül)
  const n1 = c.parties.length; stepRenewal(w, c, never); assert.equal(c.parties.length, n1);
});

test('áttörés és felnövés: a képviselethez jutó új párt tábora megszilárdul; a betöltetlen irányzat pártja lassan nő, a betöltötté nem', () => {
  const w = game('megujul-h'); run(w, 0.1); const c = w.countries.NLD; for (const p of c.parties) if (eligible(p)) p.dc = p.inGov ? 0.6 : 0.1;
  stepRenewal(w, c, sure); const p = c.parties[c.parties.length - 1], B = c.base!; assert.ok(p.born === w.day && !p.in);
  const bsum = (): number => c.parties.reduce((a, q) => a + (B[q.id] ?? 0), 0);
  // a tábor a betöltetlen irányzat keresletéből épül, sorsolás nélkül
  const b0 = B[p.id]; for (let i = 0; i < 12; i++) stepRenewal(w, c, never); const b1 = B[p.id]; assert.ok(b1 > b0, `egy év alatt: ${b0} → ${b1}`); assert.ok(b1 - b0 < 0.03, 'lassú folyamat'); assert.ok(Math.abs(bsum() - 1) < 1e-6, `a táborok összege: ${bsum()}`);
  // ha a helyén hiteles nagy párt áll, nincs minek nőnie
  const big = [...c.parties].filter((q) => q !== p && q.ideo && eligible(q)).sort((a, b) => b.support - a.support)[0], v0 = [...big.ideo!.v], dc0 = big.dc; big.ideo!.v = [...p.ideo!.v]; big.dc = 0;
  const b2 = B[p.id]; for (let i = 0; i < 12; i++) stepRenewal(w, c, never); assert.ok(B[p.id] - b2 < 0.25 * (b1 - b0) + 1e-9, `foglalt helyen: ${b2} → ${B[p.id]}`); big.ideo!.v = v0; big.dc = dc0;
  // választás: képviselői hely nélkül a tábor nem változik, hellyel a megszerzett szavazatok felé épül, és az esemény okokkal a naplóba kerül
  const s = c.parties.reduce((a, q) => a + q.support, 0), take = 0.09 - p.support; for (const q of c.parties) if (q !== p) q.support *= (s - p.support - take) / (s - p.support); p.support = 0.09;
  const b3 = B[p.id], n0 = c.pol!.log.filter((e) => e.k === 'inparl').length; p.seats = 0; afterElectionRenewal(w, c, sure); assert.equal(B[p.id], b3); assert.ok(!p.in);
  p.seats = 13; afterElectionRenewal(w, c, sure); assert.ok(Math.abs(B[p.id] - (b3 + 0.5 * (0.09 - b3))) < 1e-9, `${b3} → ${B[p.id]}`); assert.equal(p.in, w.day); assert.ok(Math.abs(bsum() - 1) < 1e-6);
  const ev = c.pol!.log.filter((e) => e.k === 'inparl'); assert.equal(ev.length, n0 + 1); assert.ok(ev[ev.length - 1].why.length >= 2 && ev[ev.length - 1].fx.length >= 2 && ev[ev.length - 1].t.includes(p.name));
  afterElectionRenewal(w, c, sure); assert.equal(c.pol!.log.filter((e) => e.k === 'inparl').length, n0 + 1, 'az áttörés egyszeri esemény');
});
test('megszűnés: két egymást követő választás képviselői hely nélkül, elenyésző támogatottsággal – beolvadás vagy megszűnés, okkal', () => {
  const w = game('megujul-f'); run(w, 0.1); const c = w.countries.SWE, E = c.elite!, small = [...c.parties].filter((p) => eligible(p) && !p.inGov).sort((a, b) => a.support - b.support)[0], n0 = c.parties.length, log0 = E.s.merge ?? 0;
  small.seats = 0; small.support = 0.012; afterElectionRenewal(w, c, sure); assert.equal(small.low, 1); assert.equal(c.parties.length, n0, 'egy rossz választás még nem a vég');
  small.seats = 3; afterElectionRenewal(w, c, sure); assert.equal(small.low, 0, 'ha újra bejut, a számláló nullázódik');
  small.seats = 0; afterElectionRenewal(w, c, sure); afterElectionRenewal(w, c, sure); assert.equal(c.parties.length, n0 - 1); assert.ok(!c.parties.includes(small));
  assert.equal((E.s.merge ?? 0) - log0, 1); const ev = E.log[E.log.length - 1]; assert.equal(ev.k, 'merge'); assert.ok(ev.why.some((x) => /két egymást követő választáson/.test(x)), JSON.stringify(ev));
  assert.ok(Object.values(E.p).every((a) => a.party !== small.id || a.role === 'X'), 'a megszűnt párt szereplői visszavonultak vagy átléptek'); assert.ok(!(small.id in c.base!));
  // kormánypárt és a „többi párt” gyűjtősora nem szűnik meg így
  const gov = c.parties.find((p) => p.inGov && eligible(p))!; gov.seats = 0; gov.support = 0.01; gov.low = 5; const n1 = c.parties.length; afterElectionRenewal(w, c, sure); assert.equal(c.parties.length, n1);
});

test('tizenöt év: az új pártok megjelenése nem menetrend szerinti, minden esemény okokkal áll, a régi mentés pótlódik', () => {
  const w = game('megujul-g'); for (const c of Object.values(w.countries)) for (const p of c.parties) { delete p.dc; delete p.low; delete p.born; } // régi mentés: a mezők hiányoznak
  run(w, 15); let born = 0, alive = 0, with5 = 0; const per: number[] = [], years = new Map<number, number>();
  for (const c of Object.values(w.countries)) { if (c.id === w.focus) continue; let n = 0;
    // a hónap közben megszűnt törpepárt szavazói a következő havi lépésben oszlanak szét
    assert.ok(Math.abs(sum(c) - 1) < 0.035, `${c.id}: a támogatottságok összege ${sum(c)}`); assert.ok(c.parties.length <= 12, `${c.id}: ${c.parties.length} párt`);
    for (const p of c.parties) { if (eligible(p) && c.elite && c.pol) assert.ok(p.dc !== undefined && p.dc >= 0 && p.dc <= 1, `${c.id}/${p.short}: hiteltelenség ${p.dc}`); if (p.born) { alive++; n++; if (p.support >= 0.05) with5++; } }
    for (const e of c.pol?.log ?? []) if (e.k === 'inparl') assert.ok(e.why.length >= 2 && e.fx.length >= 2, `${c.id}: ${e.t}`);
    for (const e of c.pol?.log ?? []) if (e.k === 'newparty') { born++; assert.ok(e.why.length >= 3 && e.fx.length >= 1, `${c.id}: ${e.t}`); const y = Math.floor((e.d - w.start) / 365.25); years.set(y, (years.get(y) ?? 0) + 1); }
    per.push(n); }
  assert.ok(born > 20, `tizenöt év alatt a világban megjelent új pártok (a naplókban még látható): ${born}`); assert.ok(alive > 10 && with5 >= 3, `él: ${alive}, legalább 5%-os: ${with5}`);
  // (a mérce 30% volt, amíg a pártadat nélküli és az egyetlen párttal induló országokban soha nem születhetett új párt: a párt nélkül maradó 67 országból 45 ilyen volt)
  assert.ok(per.filter((n) => n === 0).length > per.length * 0.15, 'sok országban egyetlen új párt sem marad meg: a megújulás nem kötelező'); assert.ok(years.size >= 8, 'az új pártok nem egy-egy évben, hullámban jelennek meg');
  // a rögzült kétpártrendszerben a két nagy párt együttes súlya megmarad
  const u = w.countries.USA, two = [...u.parties].sort((a, b) => b.seats - a.seats).slice(0, 2); assert.ok(two.every((p: LightParty) => p.documented) && two[0].seats + two[1].seats > 0.9 * u.inst.lower.seats, 'USA: a két nagy párt a helyén');
});
