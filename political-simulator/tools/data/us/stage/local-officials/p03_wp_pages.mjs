// Fetch wikitext of English Wikipedia reference/list pages (MediaWiki API, cached, several titles per request)
// -> raw/local-officials/wikipedia/page_<slug>.wikitext + pages_index.tsv (title, revid, timestamp, chars)
// usage: NODE_USE_ENV_PROXY=1 node p03_wp_pages.mjs <batch-name> "Title 1" "Title 2" ...
import fs from 'node:fs'; import { wp, RAW, chunks } from './wd.mjs';
const [batch, ...titles] = process.argv.slice(2); let n = 0;
for (const c of chunks(titles, 8)) {
  const d = await wp(`pages_${batch}_${n++}`, { action: 'query', prop: 'revisions', rvprop: 'content|timestamp|ids', rvslots: 'main', redirects: '1', titles: c.join('|') });
  for (const p of d.query.pages) {
    const rev = p.revisions?.[0]; const slug = p.title.replace(/[^A-Za-z0-9]+/g, '_');
    console.log(p.title, '=>', p.missing ? 'MISSING' : rev ? `rev ${rev.revid} ${rev.timestamp} ${rev.slots.main.content.length} chars` : 'NO CONTENT (continue needed)');
    if (rev) { fs.writeFileSync(`${RAW}/wikipedia/page_${slug}.wikitext`, rev.slots.main.content); fs.appendFileSync(`${RAW}/wikipedia/pages_index.tsv`, [p.title, rev.revid, rev.timestamp, rev.slots.main.content.length, `https://en.wikipedia.org/w/index.php?oldid=${rev.revid}`].join('\t') + '\n'); }
  }
  if (d.continue) console.log('CONTINUE', JSON.stringify(d.continue));
}
