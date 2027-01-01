/**
 * A földgömb képei a buildben. A src/globe/earth-assets.ts helyére azt a modult teszi, amely a data/geo mappában meglévő képeket ágyazza be; a hiányzó helyén null áll, és a játék ott az eljárásos felszínt rajzolja.
 *   earth-day.webp     nappali felszín, négyzetes hengervetület (2:1, bal szél −180°, felső szél +90°), sRGB; most: NASA, The Blue Marble (2002), 2048×1024
 *   earth-night.webp   éjszakai fények, szürkeárnyalatos, ugyanebben a vetületben
 *   earth-height.png   magasság, 8 bites szürke: 0 = tengerszint, 255 ≈ 6250 m (mint a relief.png, amelyet ilyenkor kivált)
 * Ellenőrzés: node tools/data/earth.mjs – kiírja, mi van meg, és mekkora.
 */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const FILES = { day: ['earth-day.webp'], night: ['earth-night.webp'], height: ['earth-height.png', 'relief.png'] };
/** a ténylegesen beágyazandó fájlok */
export const earthFiles = (root) => Object.fromEntries(Object.entries(FILES).map(([k, l]) => [k, l.map((f) => path.join(root, 'data/geo', f)).find((f) => fs.existsSync(f)) ?? null]));
/** esbuild-bővítmény */
export const earthAssets = (root) => ({ name: 'earth-assets', setup(b) {
  b.onLoad({ filter: /[\\/]globe[\\/]earth-assets\.ts$/ }, () => {
    const f = earthFiles(root); if (!f.day && !f.night && /relief\.png$/.test(f.height ?? '')) return null; // az alapállapotot maga a modul tartalmazza
    return { loader: 'js', resolveDir: root, contents: Object.entries(f).map(([k, x]) => (x ? `export { default as ${k} } from ${JSON.stringify(x)};` : `export const ${k} = null;`)).join('\n') };
  });
} });
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'); for (const [k, f] of Object.entries(earthFiles(root))) console.log(`${k.padEnd(7)} ${f ? `${path.relative(root, f)}  ${fs.statSync(f).size} bájt` : 'nincs: eljárásos'}`);
}
