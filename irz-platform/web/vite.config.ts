import { createHash } from 'node:crypto';
import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Scanned scores often use old picture formats; pdf.js reads them with these helpers.
for (const d of ['wasm', 'cmaps', 'standard_fonts']) cpSync(join(import.meta.dirname, 'node_modules/pdfjs-dist', d), join(import.meta.dirname, 'public/pdf', d), { recursive: true });

/** Tells the service worker which files make up this version of the app. */
function precache(): Plugin {
  return {
    name: 'irz-precache', apply: 'build',
    closeBundle() {
      const out = join(import.meta.dirname, 'dist');
      const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
      const files = walk(out).filter(f => !/sw\.js$|\.map$|[\\/]pdf[\\/]/.test(f)).sort();
      const hash = createHash('sha256');
      files.forEach(f => hash.update(readFileSync(f)));
      const list = files.map(f => '/' + relative(out, f).replaceAll('\\', '/')).filter(f => f !== '/index.html');
      const sw = join(out, 'sw.js');
      writeFileSync(sw, readFileSync(sw, 'utf8').replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12))).replace("['__FILES__']", JSON.stringify(['/', ...list])));
    },
  };
}

export default defineConfig({
  plugins: [react(), precache()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1600, assetsInlineLimit: 0 },
  server: { proxy: { '/api': 'http://localhost:8080' } },
});
