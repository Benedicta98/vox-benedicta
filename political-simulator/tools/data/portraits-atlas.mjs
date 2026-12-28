/**
 * Portréatlasz a letöltött bélyegképekből: egységes méret, automatikus kivágás, licenc- és forrásjegyzék.
 *   node tools/data/portraits.mjs && node tools/data/portraits-atlas.mjs
 * Bemenet: <gyorsítótár>/portraits-meta.json és <gyorsítótár>/img/<azonosító>.jpg (a portraits.mjs kimenete).
 * Kimenet: data/people/portraits-hu.webp (96 képpont), data/people/portraits-world.webp (64 képpont), data/people/portraits.json.
 * A képen a kivágáson és az átméretezésen kívül semmi nem változik: nincs retusálás, színezés, arccsere vagy generált tartalom.
 * A személyazonosság ellenőrzése: a kép a személy Wikidata-elemén rögzített arckép (P18); más forrásból nem kerül be kép.
 */
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
import { cacheDir } from './wikidata.mjs';

export const SIZE = { hu: 96, w: 64 }, FILE = { hu: 'portraits-hu.webp', w: 'portraits-world.webp' };
/**
 * @param {{ q: string, n: string, set: 'hu' | 'w', file: string, author: string, lic: string, licUrl: string, page: string }[]} meta
 * @param {string} imgDir a letöltött képek mappája  @param {string} outDir a kimenet mappája  @param {string} retrieved a letöltés napja
 */
export async function buildAtlas(meta, imgDir, outDir, retrieved) {
  const items = {}, sets = {}, bad = [];
  for (const set of ['hu', 'w']) {
    const S = SIZE[set], list = meta.filter((m) => m.set === set).sort((a, b) => (a.q < b.q ? -1 : a.q > b.q ? 1 : 0)), tiles = [];
    for (const m of list) {
      const f = path.join(imgDir, m.q + '.jpg'); if (!fs.existsSync(f)) { bad.push(`${m.n}: nincs letöltött kép`); continue; }
      try {
        // csak kivágás és átméretezés; a kivágás a kép legjellemzőbb részére (arc) igazodik
        const buf = await sharp(f).rotate().resize(S, S, { fit: 'cover', position: sharp.strategy.attention }).flatten({ background: '#d9d6cf' }).toColourspace('srgb').removeAlpha().raw().toBuffer();
        if (buf.length !== S * S * 3) throw new Error('váratlan képméret');
        items[m.q] = [set, tiles.length, m.author, m.lic, m.licUrl, m.page, m.file]; tiles.push(buf);
      } catch (e) { bad.push(`${m.n}: a kép nem dolgozható fel (${e.message})`); }
    }
    const n = tiles.length, cols = Math.max(1, Math.ceil(Math.sqrt(n))), rows = Math.max(1, Math.ceil(n / cols));
    const atlas = sharp({ create: { width: cols * S, height: rows * S, channels: 3, background: '#d9d6cf' } }).composite(tiles.map((b, i) => ({ input: b, raw: { width: S, height: S, channels: 3 }, left: (i % cols) * S, top: Math.floor(i / cols) * S })));
    fs.writeFileSync(path.join(outDir, FILE[set]), await atlas.webp({ quality: 80, effort: 6 }).toBuffer()); sets[set] = { size: S, cols, rows, n };
  }
  const by = {}; for (const v of Object.values(items)) by[v[3]] = (by[v[3]] ?? 0) + 1;
  const out = { status: Object.keys(items).length ? 'official' : 'empty', source: 'Wikimedia Commons (a személy Wikidata-elemén rögzített arckép, P18)', url: 'https://commons.wikimedia.org/', retrieved,
    note: 'Szabad licencű képek kivágott és átméretezett változata; a képeken más változtatás nincs. A szerző és a licenc képenként szerepel. A kép a Wikidata szerint az adott személyt ábrázolja; ezt kézzel nem ellenőriztük.',
    sets, licences: by, items };
  fs.writeFileSync(path.join(outDir, 'portraits.json'), JSON.stringify(out)); return { out, bad };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('portraits-atlas.mjs')) {
  const metaFile = path.join(cacheDir, 'portraits-meta.json'); if (!fs.existsSync(metaFile)) { console.error('Nincs letöltött kép: előbb a tools/data/portraits.mjs fusson le.'); process.exit(1); }
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')), { out, bad } = await buildAtlas(meta, path.join(cacheDir, 'img'), 'data/people', new Date().toISOString().slice(0, 10));
  for (const s of ['hu', 'w']) console.log(`${FILE[s]}: ${out.sets[s].n} kép, ${out.sets[s].cols}×${out.sets[s].rows} rács, ${(fs.statSync(path.join('data/people', FILE[s])).size / 1024).toFixed(0)} kB`);
  console.log('licencek:', JSON.stringify(out.licences)); if (bad.length) console.log('kihagyva:\n' + bad.join('\n'));
}
