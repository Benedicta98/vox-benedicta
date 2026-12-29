// Screenshots of the local cinematic view, driven through app/dev/local.html.
//
//   node tests/visual/local.mjs                      all shots
//   node tests/visual/local.mjs quake-street,ocean   only shots whose name contains one of these
//
// Starts its own dev server on port 5314 and stops it at the end. Output: tests/visual/out/.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../tools/dev-server.js';

const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });

// name, scenario, camera, size (d desktop / m mobile), seconds of picture time, scenario arguments
const SHOTS = [
  ['calm-aerial', 'calm', 'aerial', 'd', 3], ['calm-street', 'calm', 'street', 'd', 3], ['calm-satellite', 'calm', 'satellite', 'd', 2],
  ['tokyo-aerial', 'calm', 'aerial', 'd', 3, 'Tokyo', 17], ['night-aerial', 'night', 'aerial', 'd', 3], ['night-street', 'night', 'street', 'd', 3],
  ['blackout-aerial', 'blackout', 'aerial', 'd', 3], ['quake-aerial', 'quake', 'aerial', 'd', 8], ['quake-street', 'quake', 'street', 'd', 8],
  ['quake-news', 'quake', 'news', 'd', 8], ['quake-radar', 'quake', 'radar', 'd', 2], ['quake-news-m', 'quake', 'news', 'm', 8],
  ['tsunami-aerial', 'tsunami', 'aerial', 'd', 4, 'Lisbon', 0], ['tsunami-inland', 'tsunami', 'aerial', 'd', 4, 'Lisbon', -1], ['tsunami-before', 'tsunami', 'aerial', 'd', 4, 'Lisbon', 1], ['flood-aerial', 'flood', 'aerial', 'd', 4], ['flood-street', 'flood', 'street', 'm', 4],
  ['cyclone-aerial', 'cyclone', 'aerial', 'd', 5], ['cyclone-satellite', 'cyclone', 'satellite', 'd', 3], ['cyclone-radar', 'cyclone', 'radar', 'd', 2], ['cyclone-radar-m', 'cyclone', 'radar', 'm', 2], ['cyclone-street', 'cyclone', 'street', 'd', 5],
  ['volcano-aerial', 'volcano', 'aerial', 'd', 60], ['volcano-night', 'volcano', 'aerial', 'd', 60, 'Catania', 21], ['volcano-street', 'volcano', 'street', 'm', 60],
  ['wildfire-aerial', 'wildfire', 'aerial', 'd', 45], ['wildfire-night', 'wildfire', 'news', 'd', 45, 'Los Angeles', 21],
  ['mountain-aerial', 'mountain', 'aerial', 'd', 3], ['snow-street', 'snow', 'street', 'd', 4], ['ocean-aerial', 'ocean', 'aerial', 'd', 3], ['ocean-street', 'ocean', 'street', 'm', 3],
  ['wild-street', 'wild', 'street', 'd', 3], ['desert-aerial', 'desert', 'aerial', 'd', 3], ['meteor-flash', 'meteor', 'aerial', 'd', 3.4], ['meteor-cloud', 'meteor', 'aerial', 'd', 22],
  ['tornado-aerial', 'tornado', 'aerial', 'd', 6], ['storm-street', 'storm', 'street', 'd', 5], ['aurora-aerial', 'aurora', 'aerial', 'd', 4], ['free', 'calm', 'free', 'm', 2],
];
const PORT = Number(process.env.LOCAL_PORT || 5314);
const only = (process.argv[2] || '').split(',').filter(Boolean);
const server = await startServer(PORT);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  for (const size of ['d', 'm']) {
    const list = SHOTS.filter((s) => s[3] === size && (!only.length || only.some((o) => s[0].includes(o))));
    if (!list.length) continue;
    const ctx = await browser.newContext(size === 'd' ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/fonts\.g|ERR_|GPU stall/.test(m.text())) { bad++; console.log(`  [${m.type()}]`, m.text().slice(0, 1500)); } });
    page.on('pageerror', (e) => { bad++; console.log('  [pageerror]', e.stack); });
    await page.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
    await page.goto(`http://127.0.0.1:${PORT}/app/dev/local.html${process.env.LOCALQ ? `?localq=${process.env.LOCALQ}` : ''}`);
    await page.waitForFunction(() => window.__h && window.__h.up, null, { timeout: 60000 });
    for (const [name, sc, cam, , secs, ...args] of list) {
      await page.evaluate(() => { window.__h.manual = true; });
      const info = await page.evaluate(async ([a, b, c]) => { const d = await window.__h.show(a, b, ...c); return d; }, [sc, cam, args]);
      // picture time is stepped by hand, so that a slow renderer shows the same moment
      const ms = await page.evaluate(async ([n, scale]) => {
        const v = window.__h.view;
        if (scale) { v._scale = scale; v._quality = () => {}; v.resize(); }
        const steps = Math.min(14, Math.ceil(n * 10)), big = n - steps * 0.1;
        if (big > 0) { v.time += big; if (v.meteor.state === 'strike') v.meteor.t += big; }
        const gl = v.renderer.getContext(), px = new Uint8Array(4), t = [];
        for (let i = 0; i < steps; i++) { const t0 = performance.now(); v.update(100); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - t0); await new Promise((r) => setTimeout(r)); }
        v.fade = 1; v.update(16);
        t.sort((a, b) => a - b);
        return { frame: Math.round(t[t.length >> 1]), ...v.stats };
      }, [secs, Number(process.env.SCALE || 1)]);
      await page.screenshot({ path: `${OUT}local-${name}.png` });
      console.log(name.padEnd(20), info.place.hu, '|', `${ms.frame} ms/frame`, `build ${ms.buildMs} ms`, `tri ${ms.triangles}`, `calls ${ms.calls}`, ms.tier, ms.scale);
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(bad ? `${bad} console problem(s)` : 'no console problems');
