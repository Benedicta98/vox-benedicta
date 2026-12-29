// Behaviour checks of the globe view in a real browser: input, picking, robustness.
//   node tests/visual/globe-behaviour.mjs [port]      (needs node tools/dev-server.js 5311)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const port = process.argv[2] || 5311, OUT = new URL('./out/', import.meta.url).pathname;
const URL_ = `http://localhost:${port}/app/dev/globe.html?date=2030-06-21T10:30:00Z`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const errors = [];
async function open(q = '', opt = {}, before) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, ...opt });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  if (before) await before(page);
  await page.goto(URL_ + q);
  await page.waitForFunction(() => window.__g && window.__g.ready && window.__g.globe.complete, null, { timeout: 60000 });
  return page;
}
async function check(name, fn) {
  try { await fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, '\n    ', e.message.split('\n').slice(0, 6).join('\n     ')); }
}
const cam = (p) => p.evaluate(() => window.__g.globe.getCamera());
const idle = (p) => p.waitForFunction(() => { const c = window.__g.globe.rig; return !c.flight && c.vLon === 0 && c.alt === c.goalAlt; }, null, { timeout: 20000 });

let page = await open('&events=1&lat=47.5&lon=19&alt=4000');
await check('click on a city, event, country, sea and space', async () => {
  const at = (lat, lon) => page.evaluate(([la, lo]) => { const c = Math.cos(la * Math.PI / 180), r = window.__g.globe.rig; r.project(c * Math.cos(lo * Math.PI / 180), Math.sin(la * Math.PI / 180), -c * Math.sin(lo * Math.PI / 180)); return [r.sx, r.sy]; }, [lat, lon]);
  const click = async (lat, lon) => { const [x, y] = await at(lat, lon); await page.mouse.click(x, y); await page.waitForTimeout(450); return page.evaluate(() => window.__g.picks.at(-1)); };
  const ids = await page.evaluate(() => ({ bud: window.__g.city('Budapest'), fr: window.__g.world.byIso3.FRA, etna: window.__g.sim.events.active.find((e) => e.type === 'volcanic_eruption').id }));
  const b = await click(47.5, 19.08); assert.equal(b.cityId, ids.bud); assert.equal(b.kind, 'city');
  const f = await click(46.6, 2.6); assert.equal(f.countryId, ids.fr); assert.equal(f.kind, 'country');
  await page.screenshot({ path: OUT + 'globe-selected-country.png' });
  const e = await click(37.75, 15); assert.equal(e.eventId, ids.etna); assert.equal(e.kind, 'event');
  await page.screenshot({ path: OUT + 'globe-selected-event.png' });
  const s = await click(40, 12); assert.equal(s.countryId, null); assert.equal(s.kind, 'point');
  await page.evaluate(() => window.__g.globe.flyTo({ lat: 0, lon: 0, altitudeKm: 30000, durationMs: 0 }));
  await page.waitForTimeout(400);
  await page.mouse.click(5, 5); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.__g.picks.at(-1)), null);
});
await check('drag moves the ground with the pointer, wheel zooms towards the pointer, double click flies in', async () => {
  await page.evaluate(() => window.__g.globe.flyTo({ lat: 47.5, lon: 19, altitudeKm: 4000, durationMs: 0 }));
  await page.waitForTimeout(300);
  const g0 = await page.evaluate(() => window.__g.globe.rig.unproject(500, 350));
  await page.mouse.move(500, 350); await page.mouse.down(); await page.mouse.move(600, 380, { steps: 6 }); await page.waitForTimeout(150);
  const g1 = await page.evaluate(() => window.__g.globe.rig.unproject(600, 380));
  await page.mouse.up(); await idle(page);
  assert.ok(Math.abs(g0.lat - g1.lat) < 1 && Math.abs(g0.lon - g1.lon) < 1.5, JSON.stringify([g0, g1]));
  const w0 = await page.evaluate(() => window.__g.globe.rig.unproject(700, 200));
  await page.mouse.move(700, 200); for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -200);
  await page.waitForTimeout(100); await idle(page);
  const w1 = await page.evaluate(() => window.__g.globe.rig.unproject(700, 200)), a = (await cam(page)).altitudeKm;
  assert.ok(a < 1500, `altitude ${a}`);
  assert.ok(Math.abs(w0.lat - w1.lat) < 0.8 && Math.abs(w0.lon - w1.lon) < 0.8, JSON.stringify([w0, w1]));
  await page.mouse.dblclick(500, 350); await page.waitForTimeout(100); await idle(page);
  assert.ok((await cam(page)).altitudeKm < a * 0.5);
});
await check('flyTo ends exactly at the target, limits hold', async () => {
  await page.evaluate(() => window.__g.globe.flyTo({ lat: -33.9, lon: 151.2, altitudeKm: 300, durationMs: 600 }));
  await idle(page);
  const c = await cam(page);
  assert.ok(Math.abs(c.lat + 33.9) < 1e-6 && Math.abs(c.lon - 151.2) < 1e-6 && Math.abs(c.altitudeKm - 300) < 1e-6);
  const h = await page.evaluate(() => { const r = window.__g.globe.rig; return (Math.hypot(...r.O) - 1) * 6371.0088; });
  assert.ok(Math.abs(h - 300) < 0.01, `true height ${h}`);
});
await check('placement mode places with the next pick', async () => {
  const n = await page.evaluate(() => { const g = window.__g; g.globe.flyTo({ lat: 30, lon: 20, altitudeKm: 9000, durationMs: 0 }); g.globe.setPlacementMode({ type: 'earthquake', radiusKm: 700 }); return g.picks.length; });
  await page.mouse.move(520, 300); await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + 'globe-placement.png' });
  await page.mouse.click(520, 300); await page.waitForTimeout(200);
  const r = await page.evaluate(() => { window.__g.globe.setPlacementMode(false); return { n: window.__g.picks.length, p: window.__g.picks.at(-1) }; });
  assert.equal(r.n, n + 1); assert.equal(r.p.placement, true); assert.equal(r.p.kind, 'point');
});
await check('every layer and variant draws and has the documented legend shape', async () => {
  const bad = await page.evaluate(async () => {
    const { GLOBE_LAYERS } = await import('/app/src/globe/index.js'), g = window.__g.globe, out = [];
    for (const l of GLOBE_LAYERS) for (const v of [null, ...(l.variants || []).map((x) => x.id)]) {
      g.setLayer(v ? `${l.id}:${v}` : l.id); g.update(16);
      const k = g.getLegend();
      if (k && !(k.title.hu && k.title.en && k.stops.length > 1 && k.stops.every((s) => /^#/.test(s.color) && s.label))) out.push(l.id + ':' + v);
    }
    g.setLayer('natural'); return out;
  });
  assert.deepEqual(bad, []);
});
await check('still scene without live events draws nothing', async () => {
  const s = await page.evaluate(async () => { const g = window.__g.globe; g.setSelection(null); g.setSimulation(window.__g.makeSim()); await new Promise((r) => setTimeout(r, 2500)); const a = g.stats.frames; await new Promise((r) => setTimeout(r, 800)); return g.stats.frames - a; });
  assert.equal(s, 0);
});
await check('null simulation, swapped simulation and unknown names do not throw', async () => {
  await page.evaluate(async () => { const g = window.__g.globe; g.setSimulation(null); g.setLayer('weather'); g.update(16); await new Promise((r) => setTimeout(r, 500)); g.setLayer('nope'); g.setOverlay('nope', true); g.setSelection({ kind: 'city', id: 99999, lat: 0, lon: 0 }); g.update(16); g.setSelection(null); g.setSimulation(window.__g.makeSim('2031-01-01T00:00:00Z')); });
  await page.waitForTimeout(500);
});
await check('time running: sunlight follows the clock, then averages at high speed', async () => {
  const r = await page.evaluate(async () => {
    const g = window.__g.globe, s = window.__g.makeSim('2030-06-21T12:00:00Z'); g.setSimulation(s); await new Promise((q) => setTimeout(q, 500));
    const lon0 = g.sun.lon; s.step(6); await new Promise((q) => setTimeout(q, 4000)); const lon6 = g.sun.lon, avgSlow = g._avg;
    const iv = setInterval(() => s.step(6), 60); await new Promise((q) => setTimeout(q, 5000)); const avg = g._avg; clearInterval(iv); return { lon0, lon6, avg, avgSlow, want: g._lastMs };
  });
  assert.ok(Math.abs(r.lon0) < 2, JSON.stringify(r)); assert.ok(Math.abs(r.lon6 + 90) < 2, JSON.stringify(r));
  assert.ok(r.avg > 0.8, JSON.stringify(r));
});
await check('WebGL context loss and restore', async () => {
  const diff = await page.evaluate(async () => {
    const g = window.__g.globe; g.setSimulation(window.__g.makeSim('2030-06-21T12:00:00Z')); g.flyTo({ lat: 20, lon: 10, altitudeKm: 12000, durationMs: 0 }); await new Promise((r) => setTimeout(r, 1200));
    const px = () => { const a = new Uint8Array(400); g.renderer.readRenderTargetPixels(g.baseRT, g.baseRT.width / 2 | 0, g.baseRT.height / 2 | 0, 10, 10, a); return a.reduce((s, v) => s + v, 0); };
    const a = px(), ext = g.renderer.getContext().getExtension('WEBGL_lose_context');
    ext.loseContext(); await new Promise((r) => setTimeout(r, 400)); if (!g.lost) return 'not lost'; ext.restoreContext(); await new Promise((r) => setTimeout(r, 6000));
    return [a, px()];
  });
  assert.ok(Array.isArray(diff) && Math.abs(diff[0] - diff[1]) < diff[0] * 0.03, String(diff));
  await page.screenshot({ path: OUT + 'globe-restored.png' });
});
await check('dispose removes the view and later calls are harmless', async () => {
  const n = await page.evaluate(() => { const g = window.__g.globe; g.dispose(); g.update(16); g.dispose(); g.resize(); return document.querySelectorAll('#host canvas').length; });
  assert.equal(n, 0);
});
await page.context().close();

await check('missing assets: the globe still starts', async () => {
  const p = await open('&layer=political', {}, (q) => q.route('**/app/assets/**', (r) => r.fulfill({ status: 404, body: '' })));
  await p.waitForTimeout(800); await p.screenshot({ path: OUT + 'globe-no-assets.png' }); await p.context().close();
});
await check('phone: one-finger drag, pinch, tap', async () => {
  const p = await open('&events=1&lat=47&lon=19&alt=6000', { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const cdp = await p.context().newCDPSession(p), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const c0 = await cam(p);
  await T('touchStart', [[200, 450]]); for (let i = 1; i <= 6; i++) await T('touchMove', [[200 - i * 15, 450]]); await T('touchEnd', []);
  await p.waitForTimeout(300); await idle(p);
  const c1 = await cam(p); assert.ok(c1.lon > c0.lon + 2, `${c0.lon} → ${c1.lon}`);
  await T('touchStart', [[180, 450], [240, 450]]); for (let i = 1; i <= 8; i++) await T('touchMove', [[180 - i * 10, 450], [240 + i * 10, 450]]); await T('touchEnd', []);
  await p.waitForTimeout(300); const c2 = await cam(p); assert.ok(c2.altitudeKm < c1.altitudeKm * 0.45, `${c1.altitudeKm} → ${c2.altitudeKm}`);
  const n = await p.evaluate(() => window.__g.picks.length); await p.touchscreen.tap(200, 500); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.__g.picks.length), n + 1);
  await p.screenshot({ path: OUT + 'globe-phone-touch.png' }); await p.context().close();
});
await browser.close();
if (errors.length) { failed++; console.log('page errors:', [...new Set(errors)].slice(0, 5)); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
