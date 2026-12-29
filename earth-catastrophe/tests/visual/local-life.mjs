// Behaviour checks of the local view: life cycle, leaks, missing assets, language, touch, the real app.
//   node tests/visual/local-life.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../tools/dev-server.js';

const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const OUT = fileURLToPath(new URL('./out/', import.meta.url));
const PORT = Number(process.env.LOCAL_PORT || 5314), base = `http://127.0.0.1:${PORT}/`;
const server = await startServer(PORT);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, info); };
async function open(opts, block) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  if (block) await page.route(block, (r) => r.fulfill({ status: 404, body: '' }));
  return { ctx, page, errors };
}
const harness = async (page) => { await page.goto(`${base}app/dev/local.html`); await page.waitForFunction(() => window.__h && window.__h.up, null, { timeout: 60000 }); };
const DESK = { viewport: { width: 1440, height: 900 } }, PHONE = { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true };
try {
  {
    const { ctx, page, errors } = await open(DESK);
    await harness(page);
    const r = await page.evaluate(async () => {
      const h = window.__h, v = h.view, mem = [];
      h.manual = true;
      for (const id of ['quake', 'ocean', 'quake', 'ocean', 'quake']) { await h.show(id, 'aerial'); v.update(50); v.update(50); mem.push(`${v.renderer.info.memory.geometries}/${v.renderer.info.memory.textures}`); }
      const d = v.describe();
      const other = h.S.quake('Lisbon', 'aftermath').sim;
      v.setSimulation(other); v.update(50);
      const swapped = v.probe.sim === other || v.sim === other;
      for (const m of ['satellite', 'street', 'radar', 'news', 'free', 'aerial']) { v.setCamera(m); for (let i = 0; i < 3; i++) v.update(50); }
      // closing in the middle of a build must cancel it
      v.open(h.S.calm()); await new Promise((r2) => setTimeout(r2, 150)); v.close(); await new Promise((r2) => setTimeout(r2, 2500));
      const cancelled = !v.ready && !v.scene && !v.isOpen;
      await h.show('calm'); v.update(50);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      const exits = h.exits;
      v.dispose();
      const gone = document.querySelectorAll('#local-host *').length;
      await h.show('calm'); v.update(50);
      return { mem, d, swapped, cancelled, exits, gone, reopened: v.ready };
    });
    check('no GPU leak between scenes', r.mem[0] === r.mem[2] && r.mem[2] === r.mem[4], r.mem.join(' '));
    check('describe()', r.d.place.hu && r.d.event && r.d.facts.length > 3, JSON.stringify(r.d).slice(0, 220));
    check('setSimulation', r.swapped); check('cancelled build', r.cancelled); check('onExit by Escape', r.exits === 1);
    check('dispose removes the DOM', r.gone === 0, String(r.gone)); check('reopens after dispose', r.reopened);
    const lang = await page.evaluate(async () => { const { setLang } = await import('/app/src/i18n.js'); window.__h.view.setCamera('news'); setLang('en'); return document.querySelector('.lv-hud').innerText.replace(/\s+/g, ' '); });
    check('language switch', /FICTIONAL SIMULATION/.test(lang) && /LIVE/.test(lang), lang.slice(0, 160));
    check('no errors', !errors.length, errors.join(' | ')); await ctx.close();
  }
  {
    const { ctx, page, errors } = await open(DESK, /relief_4096|earth_day|coast_50m|borders_50m/);
    await harness(page);
    const ok = await page.evaluate(async () => { const h = window.__h; h.manual = true; await h.show('quake', 'aerial'); h.view.update(50); h.view.fade = 1; h.view.update(16); h.view.setCamera('radar'); h.view.update(50); h.view.setCamera('aerial'); for (let i = 0; i < 40; i++) h.view.update(100); return h.view.ready; });
    await page.screenshot({ path: `${OUT}local-noassets.png` });
    check('missing assets', ok && !errors.length, errors.join(' | ')); await ctx.close();
  }
  for (const [label, o] of [['desktop', DESK], ['phone', PHONE]]) {
    const { ctx, page, errors } = await open(o);
    await harness(page);
    const res = {};
    for (const cam of ['aerial', 'street', 'radar', 'free']) {
      await page.evaluate((c) => window.__h.show('quake', c), cam);
      await page.waitForTimeout(9000);
      res[cam] = await page.evaluate(() => { const s = window.__h.view.stats; return `${Math.round(s.frameMs)} ms at scale ${s.scale}`; });
    }
    console.log(`     natural frame time, ${label}:`, JSON.stringify(res));
    if (label === 'phone') {
      const b = await page.evaluate(() => window.__h.view.rig.orbit.yaw);
      const cdp = await ctx.newCDPSession(page);
      const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
      await T('touchStart', [{ x: 200, y: 450 }]); for (let i = 1; i < 8; i++) await T('touchMove', [{ x: 200 + i * 14, y: 450 }]); await T('touchEnd', []);
      await page.waitForTimeout(800);
      const a = await page.evaluate(() => ({ yaw: window.__h.view.rig.orbit.yaw, dist: window.__h.view.rig.orbit.dist }));
      check('touch rotates', Math.abs(a.yaw - b) > 0.05, `${b.toFixed(2)} → ${a.yaw.toFixed(2)}`);
      await T('touchStart', [{ x: 180, y: 450, id: 0 }, { x: 230, y: 450, id: 1 }]); for (let i = 1; i < 8; i++) await T('touchMove', [{ x: 180 - i * 9, y: 450, id: 0 }, { x: 230 + i * 9, y: 450, id: 1 }]); await T('touchEnd', []);
      await page.waitForTimeout(800);
      const z = await page.evaluate(() => window.__h.view.rig.orbit.dist);
      check('pinch zooms', z < a.dist * 0.9, `${a.dist.toFixed(2)} → ${z.toFixed(2)}`);
    }
    check(`${label}: no errors`, !errors.length, errors.join(' | ')); await ctx.close();
  }
  for (const [label, o] of [['desktop', DESK], ['phone', PHONE]]) {
    const { ctx, page, errors } = await open(o);
    await page.goto(base);
    await page.waitForFunction(() => window.__ec, null, { timeout: 60000 }).catch(() => {});
    console.log('     app keys:', await page.evaluate(() => window.__ec ? Object.keys(window.__ec).join(',') : 'no __ec'));
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${OUT}local-app-before-${label}.png` });
    const r = await page.evaluate(async () => {
      const ec = window.__ec; if (!ec) return 'no __ec';
      const c = ec.world.cities.find((x) => x.name === 'Lisbon');
      ec.game.selection = { kind: 'city', id: c.id, lat: c.lat, lon: c.lon };
      ec.game.setView('local');
      const t0 = performance.now(), v = ec.local;
      while (v && !v.ready && performance.now() - t0 < 25000) await new Promise((q) => setTimeout(q, 100));
      return v ? `ready=${v.ready}` : 'no view';
    }).catch((e) => e.message);
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${OUT}local-app-${label}.png` });
    check(`real app, ${label}`, r === 'ready=true' && !errors.length, `${r} ${errors.join(' | ')}`);
    if (label === 'phone') {
      await page.evaluate(() => { const ec = window.__ec; ec.game.select({ ...ec.game.selection }); });
      for (const m of ['aerial', 'news', 'radar']) {
        await page.locator(`.lv-modes [data-mode=${m}]`).click();
        await page.waitForTimeout(3500);
        await page.screenshot({ path: `${OUT}local-app-sheet-${m}.png` });
      }
      const g = await page.evaluate(() => { const b = (q) => { const e = document.querySelector(q); return e && !e.hidden ? e.getBoundingClientRect() : null; }; const m = b('.lv-modes'), c = b('.lv-card'), s = b('#sheet-right'), p = b('#pip'); return { sheet: s && Math.round(s.top), pip: p && Math.round(p.top), card: Math.round(c.bottom), modes: [Math.round(m.top), Math.round(m.bottom)] }; });
      check('phone sheet leaves card and camera bar free', g.sheet && g.modes[1] <= g.sheet && g.card <= g.modes[0], JSON.stringify(g));
    }
    await page.locator('.lv-back').click();
    check(`back button returns to the globe, ${label}`, await page.evaluate(() => window.__ec.game.view === 'globe' && !window.__ec.local.isOpen && document.getElementById('local-host').hidden));
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
console.log(failed ? `${failed} failed` : 'all passed');
