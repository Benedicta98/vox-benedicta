/** A földgömb tiszta (rajzolás nélküli) logikája: a fény dátumkövetése, a nyugalmi napállás, a mozgás-beállítások, a vetítés és a folyóvonalak simítása. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Daylight, declination, lampOf, restOffset, smooth, sunHeight, wrap } from '../src/globe/light.ts';
import { GlobeCamera } from '../src/globe/camera.ts';
import { borderLines, curve } from '../src/globe/mesh.ts';
// @ts-expect-error a build segédje sima JavaScript
import { earthFiles } from '../tools/data/earth.mjs';

const day = (s: string): number => Date.parse(s + 'T00:00:00Z') / 864e5, near = (a: number, b: number, e: number, m?: string): void => assert.ok(Math.abs(a - b) <= e, `${m ?? ''} ${a} ≠ ${b}`);

test('a deklináció a szimulált napból következik: napfordulók, napéjegyenlőségek, január eleje', () => {
  near(declination(day('2027-06-21')), 23.43, 0.03); near(declination(day('2027-12-22')), -23.43, 0.03);
  near(declination(day('2027-03-20')), 0, 0.35); near(declination(day('2027-09-23')), 0, 0.35); near(declination(day('2027-01-01')), -23.0, 0.1); near(declination(day('2026-10-01')), -3.3, 0.25);
  // száz évvel később is évszakhelyes
  near(declination(day('2126-06-21')), 23.43, 0.05); near(declination(day('2126-12-22')), -23.43, 0.05);
});
test('a nyugalmi napállás a nézet közepét nappal tartja, de az éjszakai oldalt is a képen hagyja', () => {
  for (let d = day('2027-01-01'); d < day('2028-01-01'); d += 9) for (let lat = -55; lat <= 55; lat += 5) {
    const o = restOffset(lat, declination(d)); assert.ok(o >= 18 && o <= 64, `${lat} ${o}`); assert.ok(sunHeight(lat, declination(d), o) > 0.15, `túl sötét: ${lat}° nap ${d}`);
  }
});
test('a fény: új úti cél, sodródás, csökkentett és kikapcsolt mozgás', () => {
  const D = new Daylight(), d = day('2027-04-01'), o = { day: d, view: { lon: 19, lat: 40 }, spin: 0, ease: 0.1, drift: true, still: false }; D.reset(19, 40, d); const l0 = D.lon;
  for (let i = 0; i < 300; i++) D.step(0.033, o); assert.ok(wrap(l0 - D.lon) > 0.5 && wrap(l0 - D.lon) < 3, 'lassan nyugat felé halad');
  for (let i = 0; i < 40000; i++) D.step(0.033, o); near(wrap(19 - D.lon), 86, 0.5, 'alkonyatnál megáll'); assert.equal(D.drifts(19), false);
  const l1 = D.lon; D.step(1, { ...o, drift: false }); assert.equal(D.lon, l1, 'sodródás nélkül áll');
  D.aim(-160, -20); let busy = true, n = 0; while (busy && n++ < 500) busy = D.step(0.033, { ...o, view: { lon: -160, lat: -20 }, drift: false }); assert.ok(n < 500); assert.ok(sunHeight(-20, D.dec, -160 - D.lon) > 0.3, 'az új úti cél nappal látszik');
  const s = { ...o, day: day('2027-07-01'), still: true, ease: 1, drift: false }; D.step(5, s); D.step(0.01, { ...s }); near(D.dec, declination(s.day), 0.011, 'kikapcsolt mozgásnál ugrik');
  const f = { ...o, day: day('2028-01-01') }; const d0 = D.dec; D.step(0.1, f); assert.ok(Math.abs(D.dec - d0) <= 0.81, 'gyorsított játéknál sem villódzik'); for (let i = 0; i < 400; i++) D.step(0.1, f); near(D.dec, declination(f.day), 0.03);
});
test('éjszakai fények kihagyása csak akkor, ha nem is látszhatnak', () => {
  const D = new Daylight(); D.reset(19, 47, day('2027-06-21')); assert.equal(D.nightIn(19, 47, 1.15), false); assert.equal(D.nightIn(19, 47, 3.4), true); D.lon = 19 - 120; assert.equal(D.nightIn(19, 47, 1.15), true);
});
test('vetítés és visszavetítés egymás inverze minden távolságon', () => {
  class C extends GlobeCamera { at(lon: number, lat: number, dist: number): void { this.w = 722; this.h = 804; this.view = { lon, lat, dist }; this.camera(); } }
  const c = new C(); for (const dist of [3.4, 1.7, 1.15, 1.03]) { c.at(19, 47, dist); const [u, v, ok] = c.project(19.08, 47.1); assert.ok(ok); const p = c.unproject(u, v)!; near(p[0], 19.08, 0.002); near(p[1], 47.1, 0.002); }
});
test('az országnézet: az Egyesült Államok a törzsterületére áll, nem Alaszkára; Magyarország kitölti a képet', () => {
  const c = new GlobeCamera(), u = c.frame('USA'), h = c.frame('HUN'); assert.ok(u.lon > -105 && u.lon < -88 && u.lat > 33 && u.lat < 44, JSON.stringify(u)); near(h.lon, 19.5, 0.5); near(h.lat, 47.2, 0.3); assert.ok(h.dist < 1.25 && u.dist < 2.3);
});
test('a ±180°-os varrat és a sarki vágóél nem partvonal, de a varratnál kettévágott partok megvannak', () => {
  const d = borderLines().d; let east = 0;
  for (let i = 0; i < d.length; i += 7) { const lon = (k: number): number => (Math.atan2(d[i + k], d[i + k + 2]) * 180) / Math.PI, a = lon(0), b = lon(3); assert.ok(!(Math.abs(a) > 179.995 && Math.abs(b) > 179.995 && Math.abs(d[i + 1] - d[i + 4]) > 1e-4), 'varratmenti szakasz'); if (d[i + 6] === 0 && a < -170 && a > -179.9 && d[i + 1] > 0.89 && d[i + 1] < 0.95) east++; }
  assert.ok(east > 8, `Csukcsföld keleti partja: ${east}`);
});
test('a simított folyóvonal átmegy az adatpontokon', () => {
  const p = [0, 0, 10, 0, 10, 10, 20, 12], q = curve(p, 6); for (let i = 0; i < 4; i++) { near(q[i * 12], p[2 * i], 1e-9); near(q[i * 12 + 1], p[2 * i + 1], 1e-9); } assert.deepEqual(curve([1, 2, 3, 4]), [1, 2, 3, 4]);
});
test('a városi fény a népességgel nő; az átmenetfüggvény határai', () => {
  let l = lampOf(0.1); for (const p of [1, 10, 100, 1000, 9000, 35000]) { const n = lampOf(p); assert.ok(n[0] > l[0] && n[1] >= l[1]); l = n; } assert.equal(smooth(1, 2, 0), 0); assert.equal(smooth(1, 2, 3), 1);
});
test('felvételek nélkül az eljárásos felszín marad, a magasságmodell a relief.png', () => {
  const f = earthFiles(new URL('..', import.meta.url).pathname); assert.ok(/(earth-height|relief)\.png$/.test(f.height ?? '')); const e = earthFiles('/nincs-ilyen'); assert.deepEqual(e, { day: null, night: null, height: null });
});
