// Cost of the globe's drawing passes in software WebGL (gl.finish + 1-pixel read-back after each), ms.
//   node tests/visual/globe-perf.mjs [port]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const port = process.argv[2] || 5311;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const [w, h] of [[1440, 900], [412, 915]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  for (const [name, q] of [['space', ''], ['events', 'events=1&lat=30&lon=60&alt=16000'], ['europe', 'lat=48&lon=14&alt=2200'], ['weather', 'fields=1&layer=weather']]) {
    await page.goto(`http://localhost:${port}/app/dev/globe.html?date=2030-06-21T10:30:00Z&quality=low&${q}`);
    await page.waitForFunction(() => window.__g && window.__g.ready && window.__g.globe.complete, null, { timeout: 90000 });
    const res = await page.evaluate(async () => {
      const g = window.__g.globe, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4), out = {};
      const sync = () => { gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
      const time = (fn, n = 5) => { sync(); fn(); sync(); const t = performance.now(); for (let i = 0; i < n; i++) { fn(); sync(); } return +((performance.now() - t) / n).toFixed(1); };
      out.planet = time(() => { R.setRenderTarget(g.baseRT); R.render(g.baseScene, g.cam); R.setRenderTarget(null); });
      out.top = time(() => R.render(g.top, g.cam));
      for (const k of ['caps', 'links', 'streaks', 'urban']) { const m = g[k].mesh, v = m.visible; if (!v) continue; m.visible = false; out['top without ' + k] = time(() => R.render(g.top, g.cam)); m.visible = v; }
      out.text = time(() => g._drawText()); out.data = time(() => { g._stateDirty = true; g._dataAt = -1e9; g._refreshData(g.sim, performance.now(), { data: 0, clouds: 512 }); });
      out.events = time(() => g._refreshEvents(g.sim, performance.now()));
      // real frame interval while the camera turns
      const N = 25; let last = 0, sum = 0;
      await new Promise((res) => { let i = 0; const f = (t) => { g.rig.lon += 0.3; g.rig.solve(); g._camDirty = true; if (i > 3) sum += t - last; last = t; if (++i < N + 4) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      out['frame while turning'] = +(sum / N).toFixed(1);
      return out;
    });
    console.log(`${w}×${h}`, name, JSON.stringify(res));
  }
  await page.close();
}
await browser.close();
