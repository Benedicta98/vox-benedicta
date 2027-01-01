/** Az önműködő képminőség, a képpontkeret, a láthatóság és az automatikus mentés ütemezésének tiszta logikája. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FrameClock, Governor, pixelRatio, startTier } from '../src/app/adapt.ts';
import { AutoSave, SAVE_GAP } from '../src/app/autosave.ts';
import { ballOf, frustum, seen } from '../src/render/cull.ts';
import { QUALITY } from '../src/render/pipeline.ts';
import { at, ident, lookAt, mmul, perspective, point, scale, type M4, type V3 } from '../src/render/math.ts';

test('kezdő fokozat: telefonon alacsony, és az önműködő mód ott legfeljebb közepesig lép', () => {
  assert.deepEqual(startTier({ phone: true, touch: true, cores: 8, memory: 8 }), { tier: 0, top: 1, scale: 1 });
  assert.equal(startTier({ phone: false, touch: false, cores: 8, memory: 8 }).tier, 1);
  assert.equal(startTier({ phone: false, touch: false }).tier, 1);
  assert.equal(startTier({ phone: false, touch: false, cores: 2 }).tier, 0);
  assert.equal(startTier({ phone: false, touch: false, gpu: 'ANGLE (Google, Vulkan (SwiftShader Device))' }).tier, 0);
  const g = new Governor(startTier({ phone: true, touch: true })); for (let i = 0; i < 20000; i++) g.sample(5); assert.equal(g.tier, 1);
});

test('képpontkeret: a vászon egyik fokozatban sem lépi túl, kis ablakban a sűrűség dönt', () => {
  for (const q of Object.values(QUALITY)) for (const [w, h] of [[390, 300], [1440, 860], [2560, 1440], [3840, 2160]]) for (const d of [1, 2, 3]) { const s = pixelRatio(w, h, d, 1, q); assert.ok(w * s * h * s <= q.px * 1.0001, `${w}×${h}@${d}`); assert.ok(s <= q.dpr); }
  assert.equal(pixelRatio(722, 804, 1, 1, QUALITY.high), 1); assert.equal(pixelRatio(722, 804, 2, 1, QUALITY.high), 2);
  assert.ok(pixelRatio(722, 804, 1, 1, QUALITY.ultra) > pixelRatio(722, 804, 1, 1, QUALITY.high), 'a legmagasabb fokozat valóban részletesebb');
  assert.equal(pixelRatio(722, 804, 3, 0.5, QUALITY.low), 0.625);
});

test('léptető: lassú rajzolásnál csökken, gyorsnál visszatér, és sikertelen kísérlet után ritkábban próbálkozik', () => {
  const g = new Governor({ tier: 1, top: 2, scale: 1 }); for (let i = 0; i < 400; i++) g.sample(120); assert.equal(g.tier, 0); assert.equal(g.scale, 0.5);
  for (let i = 0; i < 20000; i++) g.sample(6); assert.equal(g.tier, 2); assert.equal(g.scale, 1);
  // az eszköz a legfelső fokozatot nem bírja: a próbálkozások száma a képkockák számához képest elenyésző marad
  const k = new Governor({ tier: 1, top: 2, scale: 1 }); let ups = 0; for (let i = 0; i < 40000; i++) { const t = k.tier; k.sample(k.tier === 2 ? 80 : 8); if (k.tier > t) ups++; } assert.ok(ups <= 8, `${ups} fellépés`);
});

test('a rajzolás ideje nem tartalmazza a szimuláció idejét', () => {
  let done = false, t = 0; const real = performance.now.bind(performance), gl = { SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3, fenceSync: () => ({}), flush() {}, deleteSync() {}, getSyncParameter: () => (done ? 3 : 0) } as unknown as WebGL2RenderingContext;
  performance.now = () => t; try {
    const c = new FrameClock(); c.submit(gl, 1); done = true; assert.equal(c.poll(gl, 7), 8); // a következő képkocka elején kész
    done = false; t = 100; c.submit(gl, 1); assert.equal(c.poll(gl, 106), null); c.other(90); done = true; assert.equal(c.poll(gl, 210), 21); // közben 90 ms szimuláció futott
    done = false; t = 300; c.submit(gl, 1); assert.equal(c.poll(gl, 380), null); c.other(60); done = true; assert.equal(c.poll(gl, 400), 81); // a grafikus egység bizonyosan 80 ms-nál tovább dolgozott
    done = false; t = 500; c.submit(gl, 1); assert.equal(c.poll(gl, 4600), 4101); // el nem készülő jelző nem akad be
  } finally { performance.now = real; }
});

test('láthatóság: ami a képen van, azt sosem hagyja ki', () => {
  const V = lookAt([0, 2, 6], [0, 1, 0]), P = perspective(0.8, 1.6, 0.1, 60), M = mmul(P, V), F = frustum(M), rnd = ((s) => () => ((s = (s * 16807) % 2147483647) / 2147483647))(7); let cut = 0;
  const on = (q: V3): boolean => { const w = M[3] * q[0] + M[7] * q[1] + M[11] * q[2] + M[15], r = point(M, q); return w > 0.1 && Math.abs(r[0]) < w && Math.abs(r[1]) < w && Math.abs(r[2]) < w; };
  for (let i = 0; i < 4000; i++) {
    const pts = new Float32Array(24).map(() => (rnd() - 0.5) * 2), m: M4 = mmul(at((rnd() - 0.5) * 60, (rnd() - 0.5) * 20, (rnd() - 0.5) * 60, rnd() * 6), scale(0.3 + rnd() * 3, 0.3 + rnd() * 2, 1)), vis = Array.from({ length: 8 }, (_, k) => on(point(m, [pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]]))).some(Boolean), s = seen(F, ballOf(pts), m);
    if (!s) cut++; assert.ok(s || !vis, `látható háló maradt ki (${i})`);
  }
  assert.ok(cut > 1500, `kihagyva: ${cut}`); assert.ok(seen(F, null, ident())); assert.ok(seen(F, undefined, ident()));
});

test('láthatóság: a példányosított háló gömbje minden példányt tartalmaz', () => {
  const p = [0, 0, 0, 1, 1, 1], inst = new Float32Array(60); [[0, 0, 0], [10, 0, 0], [0, 5, -8]].forEach((c, i) => { inst.set([2, 0, 0, c[0], 0, 1, 0, c[1], 0, 0, 1, c[2]], i * 20); }); const b = ballOf(p, inst)!;
  for (const [x, y, z] of [[0, 0, 0], [2, 1, 1], [12, 1, 1], [2, 6, -7]]) assert.ok(Math.hypot(x - b[0], y - b[1], z - b[2]) <= b[3]);
});

test('automatikus mentés: gyors futásnál valós időben ritkul, az elmaradt mentés megálláskor elkészül', () => {
  const a = new AutoSave(); a.open(0); a.done(0, 0); let n = 0, now = 0;
  // tíz év havi lépésekben, 8 másodperc alatt
  for (let m = 1; m <= 120; m++) { now += 66; const why = a.step(m * 30, true, 0, 3, now); if (why) { n++; a.done(m * 30, now); } }
  assert.equal(n, 0); assert.equal(a.stop(3, 0), 'időszakos'); assert.equal(a.stop(0, 999), '');
  a.done(3600, now); assert.equal(a.stop(3, 3659), ''); assert.equal(a.stop(3, 3660), 'megállás'); assert.equal(a.stop(0, 3999), '');
  // lassú játékban a beállított gyakoriság érvényes
  let day = 3600; const at: number[] = []; for (let m = 1; m <= 12; m++) { day += 30; now += SAVE_GAP / 2; const why = a.step(day, true, 0, 3, now); if (why) { at.push(m); a.done(day, now); } } assert.deepEqual(at, [3, 6, 9, 12]);
});

test('automatikus mentés: országos választás után azonnal, kisebb szavazás után csak szünettel, kikapcsolva soha', () => {
  const a = new AutoSave(); a.open(0); a.done(0, 0); assert.equal(a.step(500, false, 2, 3, 900), 'választás után'); a.done(500, 900);
  assert.equal(a.step(501, false, 2, 3, 1000), ''); assert.equal(a.stop(3, 0), 'választás után'); assert.equal(a.step(502, false, 0, 3, 1400), 'választás után'); a.done(502, 1400);
  assert.equal(a.step(600, false, 1, 3, 3000), ''); assert.equal(a.stop(3, 0), ''); a.cost = 300; assert.equal(a.step(650, false, 1, 3, 9000), ''); a.cost = 40; assert.equal(a.step(700, false, 1, 3, 9000), 'választás után');
  const off = new AutoSave(); off.open(0); assert.equal(off.step(500, true, 2, 0, 1e6), ''); assert.equal(off.stop(0, 999), '');
});
