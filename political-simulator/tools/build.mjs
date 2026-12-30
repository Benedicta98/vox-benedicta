/** Egyfájlos build: node tools/build.mjs [--dev] [--serve [port]] → dist/index.html (külső függőség és hálózat nélkül fut). */
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dev = process.argv.includes('--dev'), serve = process.argv.includes('--serve');
export async function make() {
  const t0 = performance.now(), entry = dev ? 'src/app/dev.ts' : 'src/app/main.ts';
  const js = await build({ entryPoints: [path.join(root, entry)], bundle: true, minify: !dev, format: 'iife', target: 'es2022', write: false, legalComments: 'none', loader: { '.png': 'dataurl', '.webp': 'dataurl', '.json': 'json', '.woff2': 'dataurl', '.css': 'text' }, logLevel: 'warning' });
  const safe = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'), html = fs.readFileSync(path.join(root, 'src/app/index.html'), 'utf8').replace('<!--APP-->', () => `<script>${safe}</script>`);
  // Az átadott oldal egyetlen HTML-fájl, amelynek mérete legfeljebb 16 MiB lehet: a kiadási build e fölött hibával áll meg (a fejlesztői buildre nem vonatkozik).
  const bytes = Buffer.byteLength(html, 'utf8'), LIMIT = 16777216;
  if (!dev && bytes > LIMIT) throw new Error(`a kész oldal ${bytes} bájt, a megengedett legfeljebb ${LIMIT} bájt`);
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true }); const out = path.join(root, 'dist', dev ? 'dev.html' : 'index.html'); fs.writeFileSync(out, html); console.log(`${path.relative(root, out)}  ${(bytes / 1048576).toFixed(2)} MB (${bytes} bájt)  ${Math.round(performance.now() - t0)} ms`); return html;
}
await make();
if (serve) { const port = +(process.argv[process.argv.indexOf('--serve') + 1] ?? 5178) || 5178; http.createServer(async (_q, r) => { try { const h = await make(); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(h); } catch (e) { r.writeHead(500); r.end(String(e)); } }).listen(port, () => console.log(`http://localhost:${port}`)); }
