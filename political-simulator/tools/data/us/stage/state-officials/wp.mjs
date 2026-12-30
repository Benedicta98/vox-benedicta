// Wikipedia (en) fetch helper: wikitext of a page via the MediaWiki API, cached as RAW/wikipedia/<safe title>.wikitext (+ .meta.json with revision id/timestamp).
// Usage: NODE_USE_ENV_PROXY=1 node wp.mjs "Title 1" "Title 2" ...   |  node wp.mjs --search "query"
import fs from 'node:fs'; import path from 'node:path'; import { UA } from './wd.mjs';
export const RAWWP = '/tmp/claude-0/s/897627055868/scratchpad/us/raw/state-officials/wikipedia';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = async (params) => { for (let i = 0; ; i++) { const r = await fetch('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params }), { headers: { 'User-Agent': UA } }); if (r.ok) { await sleep(1500); return r.json(); } if (i >= 5 || ![429, 503].includes(r.status)) throw new Error('HTTP ' + r.status); const ra = +(r.headers.get('retry-after') ?? 0); await sleep(Math.max(ra * 1000, 15000 * (i + 1))); } };
export const safe = (t) => t.replace(/[^A-Za-z0-9._-]+/g, '_');
export async function page(title) {
  const f = path.join(RAWWP, safe(title) + '.wikitext');
  if (!fs.existsSync(f)) {
    const j = await api({ action: 'query', prop: 'revisions', rvprop: 'ids|timestamp|content', rvslots: 'main', redirects: '1', titles: title });
    const p = j.query.pages[0]; if (p.missing) { fs.writeFileSync(f + '.missing', ''); return null; }
    const rev = p.revisions[0]; fs.writeFileSync(f, rev.slots.main.content); fs.writeFileSync(f.replace(/\.wikitext$/, '.meta.json'), JSON.stringify({ title: p.title, requested: title, revid: rev.revid, timestamp: rev.timestamp, url: 'https://en.wikipedia.org/w/index.php?oldid=' + rev.revid }));
  }
  return fs.readFileSync(f, 'utf8');
}
if (process.argv[1].endsWith('wp.mjs')) {
  if (process.argv[2] === '--search') { const j = await api({ action: 'query', list: 'search', srsearch: process.argv[3], srlimit: '12' }); console.log(j.query.search.map((s) => s.title).join('\n')); }
  else for (const t of process.argv.slice(2)) { const w = await page(t); const m = w && JSON.parse(fs.readFileSync(path.join(RAWWP, safe(t) + '.meta.json'), 'utf8')); console.log(t, '->', w ? `${m.title} | ${w.length} bytes | rev ${m.revid} ${m.timestamp}` : 'MISSING'); }
}
