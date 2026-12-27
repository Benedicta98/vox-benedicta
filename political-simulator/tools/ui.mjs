/** Felületi segédprogram: megnyitja a dist/index.html-t, lefuttatja a megadott lépésfájlt. node tools/ui.mjs lepesek.mjs [szélesség] [magasság] [kimeneti mappa] */
import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL, fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const [, , file, W = '1440', H = '860', out = '.'] = process.argv, root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), ctx = await b.newContext({ viewport: { width: +W, height: +H }, hasTouch: +W < 800, deviceScaleFactor: +(process.env.DSF ?? 1) }), page = await ctx.newPage(), errs = []; page.setDefaultTimeout(9000);
page.on('pageerror', (e) => { errs.push(e.message); console.log('HIBA:', e.message, (e.stack ?? '').split('\n').slice(1, 4).join(' | ')); }); page.on('console', (m) => { if (m.type() === 'error') { errs.push(m.text()); console.log('konzol:', m.text().slice(0, 300)); } });
await page.addInitScript(() => { try { if (!localStorage.getItem('gps.settings')) localStorage.setItem('gps.settings', JSON.stringify({ quality: 'low', voice: 'off' })); } catch { /* */ } });
await page.goto(pathToFileURL(path.join(root, 'dist/index.html')).href); await page.waitForFunction(() => window.sim && !window.sim.boot, null, { timeout: 90000 });
const shot = async (n) => { await page.screenshot({ path: path.join(out, n + '.png'), timeout: 40000 }); }, wait = (ms) => page.waitForTimeout(ms), ready = async () => { await page.waitForFunction(() => !window.sim.stage.loading, null, { timeout: 90000 }); await wait(900); };
try { await (await import(pathToFileURL(path.resolve(file)).href)).default({ page, shot, wait, ready, ctx, errs }); } catch (e) { console.log('LÉPÉSHIBA:', e.message.split('\n').slice(0, 6).join('\n')); await shot('hiba'); process.exitCode = 1; }
console.log(`hibák: ${errs.length}`); if (errs.length) process.exitCode = 1; await b.close();
