import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Scanned scores often use old picture formats; pdf.js reads them with these helpers.
for (const d of ['wasm', 'cmaps', 'standard_fonts']) cpSync(join(import.meta.dirname, 'node_modules/pdfjs-dist', d), join(import.meta.dirname, 'public/pdf', d), { recursive: true });

/** '/' on its own host; '/irz/' when built as a part of the website. */
const BASE = process.env.IRZ_BASE ?? '/';

/** Tells the service worker which files make up this version of the app. */
function precache(): Plugin {
  let out = '';
  return {
    name: 'irz-precache', apply: 'build',
    configResolved(c) { out = resolve(c.root, c.build.outDir); },
    closeBundle() {
      const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
      const files = walk(out).filter(f => !/sw\.js$|\.map$|[\\/]pdf[\\/]/.test(f)).sort();
      const hash = createHash('sha256');
      files.forEach(f => hash.update(readFileSync(f)));
      const list = files.map(f => BASE + relative(out, f).replaceAll('\\', '/')).filter(f => f !== BASE + 'index.html');
      const sw = join(out, 'sw.js');
      writeFileSync(sw, readFileSync(sw, 'utf8').replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12))).replace("['__FILES__']", JSON.stringify([BASE, ...list])));
    },
  };
}

export default defineConfig({
  base: BASE,
  // Shown at the foot of the settings, so that anyone can tell which version a device runs. Raise it in package.json with every release.
  define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync(join(import.meta.dirname, 'package.json'), 'utf8')).version) },
  plugins: [react(), precache()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, assetsInlineLimit: 0 },
  server: { proxy: { [BASE + 'api']: { target: 'http://localhost:8080', rewrite: p => p.slice(BASE.length - 1) } } },
});
