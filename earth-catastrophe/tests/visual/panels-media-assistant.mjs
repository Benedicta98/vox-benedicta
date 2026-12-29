// The assistant panel with the real assistant: asks questions, taps an offered action, shows both languages.
//   node tests/visual/panels-media-assistant.mjs   (dev server on 5313)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const OUT = fileURLToPath(new URL('./out/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const phone = process.argv[2] === 'phone';
const page = await (await browser.newContext({ viewport: phone ? { width: 412, height: 915 } : { width: 1440, height: 900 }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone })).newPage();
let bad = 0;
page.on('pageerror', (e) => { bad++; console.log('pageerror', e.stack); });
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) { bad++; console.log('console', m.text().slice(0, 300)); } });
await page.goto(`${process.env.EC_URL || 'http://127.0.0.1:5313/index.html'}?seed=7`);
await page.waitForFunction(() => window.__ec && window.__ec.ready, null, { timeout: 120000 });
const has = await page.evaluate(() => {
  const { game, shell } = window.__ec;
  game.advance(48);
  game.command('spawn', { eventType: 'earthquake', lat: 14.4, lon: 120.9, params: { magnitude: 7.8, depthKm: 18 } });
  game.advance(24 * 6);
  shell.open('assistant');
  return !!game.assistant;
});
if (!has) { console.log('no assistant in this build'); await browser.close(); process.exit(1); }
let n = 0;
for (const q of ['Mi a helyzet a világban?', 'Rajzolj grafikont a halálos áldozatokról', 'Írj jelentést a manilai földrengésről', 'Mit tegyek most?', 'Ugorj 3 nappal előre']) {
  await page.fill('.as-input', q);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('.as-wait'), null, { timeout: 30000 });
  await page.waitForTimeout(500);
  console.log(q, '→', await page.evaluate(() => { const m = [...document.querySelectorAll('.as-msg.is-bot')].pop(); return JSON.stringify({ failed: m.classList.contains('is-failed'), blocks: m.querySelectorAll('.as-block').length, actions: [...m.querySelectorAll('.as-actions .btn')].map((b) => b.textContent).slice(0, 4), tick: window.__ec.game.sim.tick }); }));
  await page.screenshot({ path: `${OUT}media-assistant-${phone ? 'phone' : 'desktop'}-${++n}.png` });
}
await browser.close();
process.exit(bad ? 1 : 0);
