// Layout and cost of the news picture next to the inspector, the phone sizes and the news thread.
//   node tests/visual/panels-media-layout.mjs   (dev server on 5313)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
for (const [name, width, height] of [['desktop', 1440, 900], ['phone', 412, 915]]) {
  const phone = name === 'phone';
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone })).newPage();
  page.on('pageerror', (e) => { bad++; console.log('pageerror', e.stack); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) { bad++; console.log('console', m.text().slice(0, 300)); } });
  await page.goto(`${process.env.EC_URL || 'http://127.0.0.1:5313/index.html'}?seed=7`);
  await page.waitForFunction(() => window.__ec && window.__ec.ready, null, { timeout: 120000 });
  await page.evaluate(() => {
    const { game } = window.__ec;
    game.advance(48);
    game.command('spawn', { eventType: 'earthquake', lat: 14.4, lon: 120.9, params: { magnitude: 7.8, depthKm: 18 } });
    game.advance(30);
    const ev = game.sim.events.active.find((e) => e.type === 'earthquake' && e.impact.deaths > 0) || game.sim.events.active[0];
    game.select({ kind: 'event', id: ev.id, lat: ev.lat, lon: ev.lon });
    window.__root = ev.rootId ?? ev.id;
  });
  const overlap = () => page.evaluate(() => {
    const vis = (e) => e && !e.hidden && e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none';
    const a = document.querySelector('.nw'), b = document.querySelector('#sheet-right');
    if (!vis(a) || !vis(b)) return `not both visible (news ${vis(a)}, inspector ${vis(b)})`;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    return p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom ? 'OVERLAP' : 'clear';
  });
  await page.waitForTimeout(4000);
  let o = await overlap(); if (o === 'OVERLAP') bad++;
  console.log(name, 'inspector and default news size:', o);
  await page.screenshot({ path: `${OUT}media-layout-${name}-inspector.png` });
  if (phone) {
    await page.click('.nw-pill'); await page.waitForTimeout(300);
    await page.evaluate(() => { const { game } = window.__ec; game.select(null); document.querySelectorAll('.nw-controls > .icon-btn')[4].click(); });
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}media-layout-phone-small.png` });
  }
  await page.evaluate(() => window.__ec.game.emit('news:open', { rootId: window.__root }));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}media-layout-${name}-thread.png` });
  await page.evaluate(() => document.querySelector('.nw-side .nw-row')?.click());
  await page.waitForTimeout(300);
  await page.evaluate(() => [...document.querySelectorAll('.nw-side .btn--primary')][0]?.click());
  await page.waitForTimeout(1800);
  await page.screenshot({ path: `${OUT}media-layout-${name}-replay.png` });

  // main-thread cost of the media panels while the clock runs, from a CPU profile
  await page.evaluate((p) => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); const { game } = window.__ec; if (p) document.querySelector('.nw-pill').click(); game.setSpeed(2); game.setPaused(false); }, phone);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.start');
  await page.waitForTimeout(6000);
  const { profile } = await cdp.send('Profiler.stop');
  const nodes = new Map(profile.nodes.map((n) => [n.id, n])), parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const mine = {}; let total = 0;
  profile.samples.forEach((id, i) => {
    const dt = profile.timeDeltas[i] / 1000; total += dt;
    for (let k = id; k; k = parent.get(k)) {
      const m = /panels\/(timeline|news|archive|compare|assistant|media-util)\.js/.exec(nodes.get(k).callFrame.url);
      if (m) { mine[m[1]] = (mine[m[1]] || 0) + dt; break; }
    }
  });
  console.log(name, `cost over ${(total / 1000).toFixed(1)} s [ms]:`, JSON.stringify(Object.fromEntries(Object.entries(mine).map(([k, v]) => [k, Math.round(v)]))));
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
