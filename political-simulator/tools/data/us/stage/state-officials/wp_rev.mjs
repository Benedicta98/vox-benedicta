// Fetch the last revision of a Wikipedia page at or before a timestamp. Usage: node wp_rev.mjs "Title" 2026-11-02T00:00:00Z outname
import fs from 'node:fs'; import path from 'node:path'; import { UA } from './wd.mjs'; import { RAWWP } from './wp.mjs';
const [title, ts, out] = process.argv.slice(2); const f = path.join(RAWWP, out + '.wikitext');
if (!fs.existsSync(f)) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let r;
  for (let i = 0; i < 8; i++) { r = await fetch('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'revisions', rvprop: 'ids|timestamp|content', rvslots: 'main', rvlimit: '1', rvstart: ts, rvdir: 'older', redirects: '1', titles: title }), { headers: { 'User-Agent': UA } }); if (r.status !== 429) break; await sleep((+(r.headers.get('retry-after') ?? 30) + 20 + 15 * i) * 1000); }
  if (!r.ok) throw new Error('HTTP ' + r.status); const p = (await r.json()).query.pages[0], rev = p.revisions[0];
  fs.writeFileSync(f, rev.slots.main.content); fs.writeFileSync(path.join(RAWWP, out + '.meta.json'), JSON.stringify({ title: p.title, revid: rev.revid, timestamp: rev.timestamp, url: 'https://en.wikipedia.org/w/index.php?oldid=' + rev.revid }));
}
console.log(fs.readFileSync(path.join(RAWWP, out + '.meta.json'), 'utf8'), fs.statSync(f).size);
