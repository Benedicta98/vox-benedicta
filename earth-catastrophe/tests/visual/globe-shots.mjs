// Screenshots of the globe view through app/dev/globe.html (test events and test patterns).
//   node tests/visual/globe-shots.mjs [filter] [--port 5311] [--phone]
// Needs a dev server: node tools/dev-server.js 5311. Output: tests/visual/out/globe-*.png
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');

const args = process.argv.slice(2);
const port = args.includes('--port') ? args[args.indexOf('--port') + 1] : 5311;
const filter = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--port') || '';
const OUT = new URL('./out/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const NOON = '2030-06-21T10:30:00Z', NIGHT = '2030-12-10T23:00:00Z';
const SHOTS = {
  day: `date=${NOON}`,
  'day-fields': `date=${NOON}&fields=1`,
  night: `date=${NIGHT}&lat=35&lon=20`,
  'night-power': `date=${NIGHT}&lat=35&lon=20&fields=1`,
  terminator: 'date=2030-03-20T17:00:00Z&lat=20&lon=5',
  antimeridian: 'date=2030-06-21T00:00:00Z&lat=10&lon=180&layer=political',
  pole: 'date=2030-06-21T12:00:00Z&lat=82&lon=0&alt=9000',
  'pole-37': 'date=2030-06-21T12:00:00Z&lat=82&lon=37&alt=9000',
  europe: `date=${NOON}&lat=48&lon=14&alt=3000`,
  'europe-political': `date=${NOON}&lat=48&lon=14&alt=3000&layer=political`,
  region: `date=${NOON}&lat=47.5&lon=19.05&alt=500`,
  city: `date=${NOON}&lat=47.5&lon=19.05&alt=45`,
  'city-night': `date=2030-12-10T14:00:00Z&lat=35.68&lon=139.75&alt=160`,
  'layer-temp': `date=${NOON}&fields=1&layer=weather:temp`,
  'layer-anom': `date=${NOON}&fields=1&layer=weather:anom`,
  'layer-precip': `date=${NOON}&fields=1&layer=weather:precip&lon=-60`,
  'layer-wind': `date=${NOON}&fields=1&layer=weather:wind`,
  'layer-geology': 'date=2030-06-21T03:00:00Z&fields=1&layer=geology&lat=30&lon=140',
  'layer-epidemic': `date=${NOON}&fields=1&layer=epidemic&lon=60`,
  'layer-population': `date=${NOON}&fields=1&layer=population&lon=70`,
  'layer-infra': `date=${NOON}&fields=1&layer=infrastructure:power&alt=9000&lat=45`,
  'layer-infra-transport': `date=${NOON}&fields=1&layer=infrastructure:transport&alt=5000&lat=48`,
  'layer-health': `date=${NOON}&fields=1&layer=health`,
  'layer-economy': `date=${NOON}&fields=1&layer=economy`,
  'layer-hazard': 'date=2030-06-21T05:00:00Z&fields=1&layer=hazard&lon=105&lat=5',
  'events-atlantic': 'date=2030-06-21T16:00:00Z&events=1&lat=22&lon=-60&alt=9000',
  'events-cyclone': 'date=2030-06-21T16:00:00Z&events=1&lat=23&lon=-72&alt=3200',
  'events-pacific': 'date=2030-06-21T02:00:00Z&events=1&lat=25&lon=150&alt=16000',
  'events-europe': `date=${NOON}&events=1&lat=40&lon=18&alt=7000`,
  'events-aurora': `date=${NIGHT}&events=1&lat=55&lon=20&alt=9000`,
  'events-etna': `date=${NOON}&events=1&fields=1&lat=37.75&lon=15&alt=250`,
};

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const phone = args.includes('--phone');
const page = await browser.newPage({ viewport: phone ? { width: 412, height: 915 } : { width: 1440, height: 900 }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/fonts\.g/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); });
for (const [name, q] of Object.entries(SHOTS)) {
  if (filter && !new RegExp(filter).test(name)) continue;
  await page.goto(`http://localhost:${port}/app/dev/globe.html?${q}`);
  await page.waitForFunction(() => window.__g && window.__g.ready && window.__g.globe.complete, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}globe-${phone ? 'phone-' : ''}${name}.png` });
  console.log(name, JSON.stringify(await page.evaluate(() => window.__g.globe.stats)));
}
await browser.close();
