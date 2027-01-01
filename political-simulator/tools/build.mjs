/** Egyfájlos build: node tools/build.mjs [--dev] [--usdev] [--out fájl] [--serve [port]] → dist/index.html (külső függőség és hálózat nélkül fut).
 *  --usdev: az alkalmazás az Egyesült Államok-modell fejlesztői kapcsával (src/app/usdev.ts), alapértelmezett kimenete dist/dev.html; --out: más kimeneti fájl; --meta fájl: az esbuild leltára (melyik forrás hány bájt) ebbe a fájlba, a tools/size.mjs olvassa. A kiadási buildbe a kapocs nem kerül be. */
import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { earthAssets } from './data/earth.mjs';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dev = process.argv.includes('--dev'), serve = process.argv.includes('--serve'), usdev = process.argv.includes('--usdev'), outArg = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : '', metaArg = process.argv.includes('--meta') ? process.argv[process.argv.indexOf('--meta') + 1] : '';
/**
 * A nagyobb JSON-adatfájlok tömörített beágyazása: nyers DEFLATE + base64, a kibontó a src/core/unpack.ts (szinkron, függőség nélkül). A fájl csak akkor kerül be tömörítve, ha így legalább ötödével kisebb
 * (a már tömör bináris csomagokon nincs nyereség). A forráskód és a tesztek változatlanul a JSON-fájlokat olvassák; a fejlesztői buildben nincs tömörítés. A méretek a `packed` listába kerülnek.
 */
const PACK_MIN = 32768, PACK_GAIN = 0.8, fnv = (b) => { let h = 0x811c9dc5; for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193); } return h >>> 0; };
const packJson = (packed) => ({ name: 'pack-json', setup(b) {
  b.onLoad({ filter: /\.json$/ }, (args) => {
    const text = JSON.stringify(JSON.parse(fs.readFileSync(args.path, 'utf8'))), raw = Buffer.from(text, 'utf8'), plain = raw.length /* UTF-8 bájtok: a kimenet sem írja át az ékezetes betűket */; if (plain < PACK_MIN) return null;
    const b64 = zlib.deflateRawSync(raw, { level: 9 }).toString('base64'); if (b64.length > PACK_GAIN * plain) return null;
    packed.push({ file: path.relative(root, args.path), plain, b64: b64.length });
    return { contents: `import { unpack } from ${JSON.stringify(path.join(root, 'src/core/unpack.ts'))}; export default unpack(${JSON.stringify(b64)}, ${raw.length}, ${fnv(raw)});`, loader: 'js', resolveDir: path.dirname(args.path) };
  });
} });
export async function make() {
  const t0 = performance.now(), entry = dev && !usdev ? 'src/app/dev.ts' : 'src/app/main.ts', packed = [];
  const js = await build({ entryPoints: [path.join(root, entry)], bundle: true, minify: !dev, format: 'iife', target: 'es2022', write: false, legalComments: 'none', charset: 'utf8' /* az ékezetes betűk UTF-8-ként kerülnek az oldalra, nem hat bájtos \\uXXXX alakban (az oldal fejléce UTF-8-at hirdet) */, define: { __USDEV__: String(usdev) }, loader: { '.png': 'dataurl', '.webp': 'dataurl', '.json': 'json', '.woff2': 'dataurl', '.css': 'text' }, plugins: [earthAssets(root), ...(dev ? [] : [packJson(packed)])], logLevel: 'warning', metafile: !!metaArg }); if (metaArg) fs.writeFileSync(path.resolve(metaArg), JSON.stringify(js.metafile));
  const safe = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'), html = fs.readFileSync(path.join(root, 'src/app/index.html'), 'utf8').replace('<!--APP-->', () => `<script>${safe}</script>`);
  // Az átadott oldal egyetlen HTML-fájl, amelynek mérete legfeljebb 16 MiB lehet: a kiadási build e fölött hibával áll meg (a fejlesztői buildre nem vonatkozik).
  const bytes = Buffer.byteLength(html, 'utf8'), LIMIT = 16777216;
  if (!dev && !usdev && bytes > LIMIT) throw new Error(`a kész oldal ${bytes} bájt, a megengedett legfeljebb ${LIMIT} bájt`);
  const out = outArg ? path.resolve(outArg) : path.join(root, 'dist', dev || usdev ? 'dev.html' : 'index.html'); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html); console.log(`${path.relative(root, out)}  ${(bytes / 1048576).toFixed(2)} MB (${bytes} bájt)  ${Math.round(performance.now() - t0)} ms${packed.length ? `  (tömörítve beágyazott adatfájl: ${packed.length}, ${(packed.reduce((x, p) => x + p.plain, 0) / 1048576).toFixed(2)} → ${(packed.reduce((x, p) => x + p.b64, 0) / 1048576).toFixed(2)} MB)` : ''}`); return html;
}
await make();
if (serve) { const port = +(process.argv[process.argv.indexOf('--serve') + 1] ?? 5178) || 5178; http.createServer(async (_q, r) => { try { const h = await make(); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(h); } catch (e) { r.writeHead(500); r.end(String(e)); } }).listen(port, () => console.log(`http://localhost:${port}`)); }
