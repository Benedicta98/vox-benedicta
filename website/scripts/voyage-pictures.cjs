/**
 * The three pictures of the journey into the organ (components/Voyage.jsx): node scripts/voyage-pictures.cjs
 *
 * They are photographs of the real-time scene (src/organ3d) at the three places where its acts rest, at the highest
 * quality: once as a wide frame and once upright, for windows held that way. The section shows them wherever the
 * scene itself cannot be drawn, and the scene takes over from them where it can, so they must be the same view.
 * Run it again whenever the scene, its camera or the resting places change. The same scene gives the same pictures:
 * it is drawn without its life in time (no drifting dust, no breath of the camera), in software, on every machine.
 *
 * Needs Playwright (installed on the machine, not a dependency of the project) and sharp (comes with Next).
 */
const { chromium } = require('playwright');
const sharp = require('sharp');
const { createServer } = require('node:http');
const { readFile, stat, mkdir } = require('node:fs/promises');
const { readFileSync } = require('node:fs');
const { extname, join, normalize } = require('node:path');

const root = join(__dirname, '..');
const out = join(root, 'public/voyage');
const ACTS = ['facade', 'pipes', 'console'];
// The resting places are the section's own: read, not repeated.
const AT = JSON.parse(readFileSync(join(root, 'src/components/Voyage.jsx'), 'utf8').match(/const AT = (\[[^\]]+\])/)[1]);
const FRAMES = [
  { suffix: '', width: 1600, height: 900 },
  { suffix: '-p', width: 900, height: 1250 },
];

// A page that holds nothing but the scene, outside the site: three comes from node_modules through an import map.
const STAND = `<!doctype html>
<meta charset="utf-8">
<style>html, body { margin: 0; height: 100%; background: #07090b; overflow: hidden } canvas { position: fixed; inset: 0; width: 100vw; height: 100vh; display: block }</style>
<script type="importmap">{ "imports": { "three": "/node_modules/three/build/three.module.js" } }</script>
<canvas></canvas>
<script type="module">
  import { createOrganJourney } from '/src/organ3d/index.js';
  const journey = createOrganJourney(document.querySelector('canvas'), { quality: 'high', steady: true });
  journey.resize(innerWidth, innerHeight, 1);
  window.shoot = async (p) => {
    await journey.ready;
    journey.setProgress(p);
    journey.frame(0, Infinity);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  };
</script>`;

const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (q, r) => {
  const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (path === '/stand/' || path === '/stand') return r.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(STAND);
  // only the scene's own modules and three are ever asked for
  if (path.includes('..') || !/^\/(src\/organ3d|node_modules\/three)\//.test(path)) return r.writeHead(404).end();
  try {
    const file = join(root, path);
    if (!(await stat(file)).isFile()) throw new Error('not a file');
    r.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(await readFile(file));
  } catch {
    r.writeHead(404).end();
  }
});

(async () => {
  await mkdir(out, { recursive: true });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const address = `http://127.0.0.1:${server.address().port}/stand/`;
  // Software rendering on purpose: the pictures must not depend on the graphics card of whoever runs this.
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    for (const { suffix, width, height } of FRAMES) {
      const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 })).newPage();
      const troubles = [];
      page.on('pageerror', (e) => troubles.push(e.message));
      await page.goto(address, { waitUntil: 'load' });
      for (const [i, act] of ACTS.entries()) {
        await page.evaluate((p) => window.shoot(p), AT[i]);
        if (troubles.length) throw new Error(troubles.join('\n'));
        const file = join(out, `${act}${suffix}.webp`);
        const info = await sharp(await page.screenshot({ type: 'png' }))
          .webp({ quality: 84, effort: 6, smartSubsample: true })
          .toFile(file);
        console.log(`${act}${suffix}.webp  ${width}×${height}  at ${AT[i]}  ${Math.round(info.size / 1024)} kB`);
      }
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
