// Fetch English Wikipedia pages (rendered HTML + wikitext + revision id) through the MediaWiki API into the cache.
// usage: node wpfetch.mjs <outDir> <Title 1> <Title 2> ...
import fs from 'node:fs';
import path from 'node:path';
const UA = 'GPS-data-builder/2.0 (https://github.com/Benedicta98/vox-benedicta; open-source political simulation data tool)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const [outDir, ...titles] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
for (const t of titles) {
  const fn = path.join(outDir, t.replace(/[^A-Za-z0-9_.-]+/g, '_') + '.json');
  if (fs.existsSync(fn)) { console.log('cached', t); continue; }
  const url = 'https://en.wikipedia.org/w/api.php?action=parse&format=json&formatversion=2&redirects=1&prop=text%7Cwikitext%7Crevid%7Cdisplaytitle&page=' + encodeURIComponent(t);
  let ok = false;
  for (let i = 0; i < 4 && !ok; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (r.ok) {
      const j = await r.json();
      if (j.error) { console.log('ERR', t, j.error.code); ok = true; break; }
      j.fetched = new Date().toISOString(); j.url = url;
      fs.writeFileSync(fn, JSON.stringify(j));
      console.log('ok', t, '->', j.parse.title, 'rev', j.parse.revid, fs.statSync(fn).size);
      ok = true;
    } else { console.log('HTTP', r.status, t); await sleep(3000 * (i + 1)); }
  }
  await sleep(700);
}
