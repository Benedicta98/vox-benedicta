/**
 * Portréatlasz a letöltött bélyegképekből: egységes méret, automatikus kivágás, licenc- és forrásjegyzék.
 *   node tools/data/portraits.mjs && python3 -I tools/data/portraits_faces.py <gyorsítótár> && node tools/data/portraits-atlas.mjs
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
 * @param {Record<string, number[][]> | null} faces az arckeresés eredménye (tools/data/portraits_faces.py); null, ha a lépés kimaradt
 */
export async function buildAtlas(meta, imgDir, outDir, retrieved, faces = null) {
  const items = {}, sets = {}, bad = [];
  for (const set of ['hu', 'w']) {
    const S = SIZE[set], list = meta.filter((m) => m.set === set).sort((a, b) => (a.q < b.q ? -1 : a.q > b.q ? 1 : 0)), tiles = [];
    for (const m of list) {
      const f = path.join(imgDir, m.q + '.jpg'); if (!fs.existsSync(f)) { bad.push(`${m.n}: nincs letöltött kép`); continue; }
      try {
        // csak kivágás és átméretezés; a kivágás a kép legjellemzőbb részére (arc) igazodik
        const im = sharp(f).rotate(), md = await im.metadata(), W = md.width ?? S, H = md.height ?? S, fc = faces?.[m.q];
        let cut;
        if (fc?.length) {
          // talált arc: a kivágás a legnagyobb arcra igazodik; ha egy másik arc hasonló méretű, nem dönthető el, ki a személy, ezért a kép kimarad
          if (fc.length > 1 && fc[1][2] * fc[1][3] >= 0.45 * fc[0][2] * fc[0][3]) { bad.push(`${m.n}: több arc látható a képen`); continue; }
          const [fx, fy, fw, fh] = fc[0], side = Math.round(Math.min(W, H, Math.max(fw * W, fh * H) * 2.2)), cx = (fx + fw / 2) * W, cy = (fy + fh * 0.58) * H;
          const left = Math.round(Math.min(W - side, Math.max(0, cx - side / 2))), top = Math.round(Math.min(H - side, Math.max(0, cy - side / 2)));
          cut = im.extract({ left, top, width: side, height: side }).resize(S, S);
        } else if (faces && W >= H * 1.25) { bad.push(`${m.n}: fekvő kép, amelyen nem található arc`); continue; }
        // arckeresés nélkül vagy találat nélkül: álló képen az arc jellemzően a felső harmadban van, ezért felülről vágunk négyzetet
        else cut = H >= W * 1.12 ? im.extract({ left: 0, top: Math.round((H - W) * 0.1), width: W, height: W }).resize(S, S) : im.resize(S, S, { fit: 'cover', position: W >= H * 1.12 ? sharp.strategy.attention : 'centre' });
        const buf = await cut.flatten({ background: '#d9d6cf' }).toColourspace('srgb').removeAlpha().raw().toBuffer();
        if (buf.length !== S * S * 3) throw new Error('váratlan képméret');
        items[m.q] = [set, tiles.length, m.author, m.lic, m.licUrl, m.page, m.file, m.dep ? 1 : 0]; tiles.push(buf);
      } catch (e) { bad.push(`${m.n}: a kép nem dolgozható fel (${e.message})`); }
    }
    const n = tiles.length, cols = Math.max(1, Math.ceil(Math.sqrt(n))), rows = Math.max(1, Math.ceil(n / cols));
    const atlas = sharp({ create: { width: cols * S, height: rows * S, channels: 3, background: '#d9d6cf' } }).composite(tiles.map((b, i) => ({ input: b, raw: { width: S, height: S, channels: 3 }, left: (i % cols) * S, top: Math.floor(i / cols) * S })));
    fs.writeFileSync(path.join(outDir, FILE[set]), await atlas.webp({ quality: 80, effort: 6 }).toBuffer()); sets[set] = { size: S, cols, rows, n };
  }
  const by = {}; for (const v of Object.values(items)) by[v[3]] = (by[v[3]] ?? 0) + 1;
  const out = { status: Object.keys(items).length ? 'official' : 'empty', source: 'Wikimedia Commons (a személy Wikidata-elemén rögzített arckép, P18)', url: 'https://commons.wikimedia.org/', retrieved,
    note: 'Szabad licencű képek kivágott és átméretezett változata; a képeken más változtatás nincs. A kivágás a képen talált arcra igazodik; ahol több hasonló méretű arc látható, a kép kimarad. A szerző és a licenc képenként szerepel. A kép a személy Wikidata-elemén rögzített arckép; ahol a Commons szerkezeti adata („ábrázolja”) is ugyanazt a személyt nevezi meg, azt a jegyzék jelöli. Kézi ellenőrzés nem történt.',
    sets, licences: by, items };
  fs.writeFileSync(path.join(outDir, 'portraits.json'), JSON.stringify(out)); return { out, bad };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('portraits-atlas.mjs')) {
  const metaFile = path.join(cacheDir, 'portraits-meta.json'); if (!fs.existsSync(metaFile)) { console.error('Nincs letöltött kép: előbb a tools/data/portraits.mjs fusson le.'); process.exit(1); }
  const facesFile = path.join(cacheDir, 'faces.json'), faces = fs.existsSync(facesFile) ? JSON.parse(fs.readFileSync(facesFile, 'utf8')) : null; if (!faces) console.log('Arckeresés nélkül (tools/data/portraits_faces.py nem futott): a kivágás a kép alakja szerint történik.');
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')), { out, bad } = await buildAtlas(meta, path.join(cacheDir, 'img'), 'data/people', new Date().toISOString().slice(0, 10), faces);
  console.log('megerősített azonosítás:', Object.values(out.items).filter((v) => v[7]).length, '/', Object.keys(out.items).length);
  for (const s of ['hu', 'w']) console.log(`${FILE[s]}: ${out.sets[s].n} kép, ${out.sets[s].cols}×${out.sets[s].rows} rács, ${(fs.statSync(path.join('data/people', FILE[s])).size / 1024).toFixed(0)} kB`);
  console.log('licencek:', JSON.stringify(out.licences)); if (bad.length) console.log('kihagyva:\n' + bad.join('\n'));
}
