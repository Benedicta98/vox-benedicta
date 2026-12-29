/**
 * Egyfájlos build: node tools/build.mjs [--dev] [--serve [port]]
 *   dist/index.html  – önálló változat (a politikai szimuláció kódja nélkül)
 *   dist/kozos.html  – összekapcsolt változat (a Global Political Simulator 2.0 világával közös naptárban is indítható)
 * Külső függőség és hálózat nélkül futnak. A GPS forrását a build csak olvassa: a közös motor a ../political-simulator/src mappából jön.
 */
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dev = process.argv.includes('--dev'), serve = process.argv.includes('--serve');
/** A GPS moduljai mellékhatás nélküliek: amit a Zeneakadémia Manager nem használ belőlük, az nem kerül a csomagba. */
const pure = { name: 'gps-pure', setup(b) { b.onResolve({ filter: /political-simulator\/src\/.*\.ts$/ }, async (a) => { if (a.pluginData?.seen) return null; const r = await b.resolve(a.path, { resolveDir: a.resolveDir, kind: a.kind, pluginData: { seen: true } }); return r.errors.length ? r : { ...r, sideEffects: false }; }); } };
export async function make(entry, outName) {
  const t0 = performance.now();
  const js = await build({ entryPoints: [path.join(root, entry)], bundle: true, minify: !dev, format: 'iife', target: 'es2022', write: false, legalComments: 'none', plugins: [pure], nodePaths: [path.join(root, 'node_modules')], loader: { '.png': 'dataurl', '.webp': 'dataurl', '.json': 'json', '.woff2': 'dataurl', '.css': 'text' }, logLevel: 'warning' });
  const safe = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'), html = fs.readFileSync(path.join(root, 'src/app/index.html'), 'utf8').replace('<!--APP-->', () => `<script>${safe}</script>`);
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true }); const out = path.join(root, 'dist', outName); fs.writeFileSync(out, html); console.log(`${path.relative(root, out)}  ${(html.length / 1048576).toFixed(2)} MB  ${Math.round(performance.now() - t0)} ms`); return html;
}
if (!serve) { await make('src/app/main.ts', 'index.html'); if (!process.argv.includes('--solo')) await make('src/app/main-linked.ts', 'kozos.html'); }
else { const port = +(process.argv[process.argv.indexOf('--serve') + 1] ?? 5179) || 5179; http.createServer(async (q, r) => { try { const linked = (q.url ?? '').includes('kozos'), h = await make(linked ? 'src/app/main-linked.ts' : 'src/app/main.ts', linked ? 'kozos.html' : 'index.html'); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(h); } catch (e) { r.writeHead(500); r.end(String(e)); } }).listen(port, () => console.log(`http://localhost:${port}  (összekapcsolt változat: /kozos)`)); }
