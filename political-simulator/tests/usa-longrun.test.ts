/**
 * Rövid hosszú futás (két mag, 24-24 év a mérőkörnyezetben) a tools/usa-longrun.ts mérőivel: a jogi és folytonossági szabályok hibátlanok, a statisztikák a hosszú mérés mintavételi terjedelmén belül maradnak.
 * A teljes mérés (24 mag × 100 év) a tools/usa-montecarlo.ts dolga. Itt minden sáv ebből származik: a 24 futás első 24 évéből képzett összes magpár (276) legkisebb és legnagyobb összevont értéke, kifelé kerekítve; ahol van
 * elfogadási sáv (decisions.md D2), a sáv és a terjedelem közül a tágabb áll. Két mag 24 éve hat elnök- és hat félidős választás magonként, ezért ezek a tűrések tágabbak a száz évre érvényes sávoknál.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setStrict } from '../src/usa/guard.ts';
import { CAPS } from '../src/usa/types.ts';
import { longRun, rowsOf } from '../tools/usa-longrun.ts';
import { aggregate, seedsOf, table } from '../tools/usa-montecarlo.ts';

setStrict(true);
const YEARS = 24, R = ['lr1', 'lr2'].map((s) => longRun(s, YEARS)), C = R.flatMap((r) => r.e.cyc), sum = (a: readonly number[]): number => a.reduce((s, x) => s + x, 0), mean = (a: readonly number[]): number => sum(a) / a.length, sd = (a: readonly number[]): number => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const within = (x: number, a: number, b: number, what: string): void => assert.ok(x >= a && x <= b, `${what}: ${x} (várt ${a}–${b})`);

test('jogi naptár és folytonosság: minden választás a napján, nincs lejárt megbízatás, mindig van elnök, szervezett a Kongresszus, ép a napló', () => {
  for (const { e, i, c } of R) {
    assert.equal(i.err, undefined); assert.deepEqual([...e.bad, ...i.bad], []); assert.deepEqual(c.miss, []); assert.equal(c.el, YEARS / 2); assert.deepEqual(c.stale, []); assert.equal(c.nop, 0, 'nap elnök és ügyvezető elnök nélkül'); assert.equal(c.off, 0);
    assert.equal(c.spk[1], 0, 'a Képviselőház elnöke nélküli napok'); assert.equal(c.noWhy, 0); assert.equal(c.logBad, 0); assert.ok(!c.seatMiss.some((s) => /elnök/.test(s)), c.seatMiss.join());
    // képviselőházi hely legfeljebb a rendes választásig, szenátusi és tagállami tisztség a kinevezésig vagy az időközi választásig lehet üres
    assert.ok((c.vac.H ?? 0) < 400 && (c.vac.S ?? 0) < 400 && (c.vac.VP ?? 0) < 400, JSON.stringify(c.vac)); assert.ok((c.vac.G ?? 0) < 35, 'kormányzó nélküli hónap');
    assert.ok(i.jan[0] <= CAPS.bytesJan1 && i.any[0] <= CAPS.bytesAny, `${i.jan[0]}, ${i.any[0]}`); assert.ok(i.cr.every((x) => !x.open || x.len < 730), 'nincs nyitva maradó válság');
    assert.ok(e.real.filter((x) => x[0] >= 2043).every((x) => x[1] <= 0.005), 'tizenhat év után nincs valós személy a követett tisztségekben');
  }
});

// magpárok mért terjedelme (24 mag, 2027–2050): újraválasztott képviselők 0,920–0,942; pártot váltó helyek 0,058–0,083; ellenjelölt nélkül 0,054–0,133; nyitott helyek 0,147–0,164; újraválasztott szenátorok 0,813–0,889; a kilengés szórása 2,9–5,9;
// a félidős mérleg átlaga −39…−6; tagállamok közti szórás 9,7–13,4; négyéves korreláció 0,926–0,974; részvétel (jogosultak) 0,595–0,644 és 0,400–0,457
test('választási statisztikák a hosszú mérés mintavételi terjedelmén belül', () => {
  const P = R.map((r) => r.e.cyc.filter((c) => c.stm).map((c) => c.stm!.slice(0, 51).map((m) => (m * (c.dem ? 1 : -1)) / 2))), cor = (a: number[], b: number[]): number => { const x = mean(a), y = mean(b); return mean(a.map((v, i) => (v - x) * (b[i] - y))) / (sd(a) * sd(b)); };
  within(sum(C.map((c) => c.inc[1])) / sum(C.map((c) => c.inc[0])), 0.9, 0.97, 'újraválasztott képviselők'); within(sum(C.map((c) => c.fl[0])) / (435 * C.length), 0.04, 0.14, 'pártot váltó képviselőházi helyek'); within(sum(C.map((c) => c.unc)) / (435 * C.length), 0.04, 0.22, 'ellenjelölt nélküli helyek');
  within(sum(C.map((c) => c.open)) / (435 * C.length), 0.08, 0.18, 'nyitott helyek (az első évtizedben a valós képviselők távozása miatt több)'); within(sum(C.map((c) => c.inc[3])) / sum(C.map((c) => c.inc[2])), 0.79, 0.91, 'újraválasztott szenátorok');
  within(sd(R.flatMap((r) => r.e.cyc.slice(1).map((c, i) => 100 * (c.two - r.e.cyc[i].two)))), 2.5, 6.2, 'az országos kilengés szórása'); within(mean(P.flatMap((p) => p.map((x) => 100 * sd(x)))), 7.5, 14, 'tagállamok közti szórás'); within(mean(P.flatMap((p) => p.slice(1).map((x, i) => cor(p[i], x)))), 0.9, 0.98, 'négyéves korreláció');
  within(0.93 * mean(C.filter((c) => c.k === 'pres').map((c) => c.to)), 0.5, 0.62, 'részvétel elnökválasztáskor (választókorúak)'); within(0.93 * mean(C.filter((c) => c.k === 'mid').map((c) => c.to)), 0.33, 0.45, 'részvétel félidőben');
  const mid = R.flatMap((r) => r.e.cyc.map((c, i) => [c, r.e.cyc[i - 1]] as const).filter(([c, p]) => p && c.k === 'mid' && c.h[c.pres] !== undefined).map(([c, p]) => c.h[c.pres] - (p.h[c.pres] ?? 0))); assert.ok(mid.length >= 10); within(mean(mid), -45, 0, 'az elnök pártjának átlagos félidős mérlege');
});

// magpárok mért terjedelme: áramlatok 2,65–3,07; programtávolság 0,22–0,37; egyéb szavazat 0,011–0,022; korábbi tisztség 0,779–0,816; életkor 52,8–53,7; leállás évente 0,15–0,40; a teljes létszámú bíróság hosszú távú aránya magonként 0,83–0,91
test('pártrendszer, intézmények, pályák', () => {
  const cur = R.flatMap((r) => r.e.par.flatMap((p) => [p[2], p[3]])).sort((a, b) => a - b); within(cur[cur.length >> 1], 2, 4, 'áramlatok effektív száma'); for (const r of R) for (const p of r.e.par) within(p[4], 0.15, 0.42, 'a két nagy párt programtávolsága'); // a kezdőnapi 0,34 0,45–1,2-szerese
  assert.ok(C.every((c) => Object.keys(c.h).length >= 2 && Math.max(...Object.values(c.h)) < 435)); within(mean(C.map((c) => c.oth)), 0, 0.05, 'egyéb pártok szavazataránya');
  const news = R.flatMap((r) => r.e.news.filter((n) => n[1] === 'H')); within(news.filter((n) => n[2] >= 0).length / news.length, 0.72, 0.87, 'új képviselők korábban választott tisztségben'); within(mean(news.map((n) => n[3])), 50, 57, 'új képviselők életkora');
  const full = sum(R.map((r) => r.i.full[0])) / sum(R.map((r) => r.i.full[1])); within(full, 0.75, 1, 'teljes létszámú bíróság'); within(sum(R.map((r) => r.i.shut.length)) / (2 * YEARS), 0.05, 0.5, 'leállás évente');
  for (const r of R) { assert.ok(Object.keys(r.i.first).length >= 20, 'tagállamok, amelyek választási szabályt módosítottak'); for (const q of r.i.cen) within(q[1], 1, 20, 'népszámláláskor gazdát cserélő helyek'); }
});

test('a mérőprogramok: minden mutatónak van sora, az összesítés magonként is kiszámolja, a motor valódi napi lépésével is fut', () => {
  const { rows } = rowsOf(R); assert.ok(rows.length > 100); assert.equal(new Set(rows.map((r) => r.name)).size, rows.length, 'egyedi sornevek'); const { agg } = aggregate(R); assert.equal(agg.length, rows.length); assert.ok(agg.every((a) => a.n >= 1)); assert.ok(table(agg).includes('részvétel félidőben'));
  assert.deepEqual(seedsOf('a1-3,b'), ['a1', 'a2', 'a3', 'b']); const m = longRun('lr-motor', 1, { motor: true }); assert.equal(m.c.mode, 'motor'); assert.equal(m.i.err, undefined); assert.deepEqual([...m.e.bad, ...m.i.bad, ...m.c.miss, ...m.c.stale], []); assert.equal(m.c.nop, 0);
});
