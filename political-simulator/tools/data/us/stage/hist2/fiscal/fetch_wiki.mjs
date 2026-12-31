// Fetch Wikipedia pages (current revision) as Special:Export XML -> one JSON per page {title, revid, timestamp, text}. args: outDir title...
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)';
const [out, ...titles] = process.argv.slice(2); const log = path.join(out, 'manifest.csv');
if (!fs.existsSync(log)) fs.writeFileSync(log, 'file,title,revid,rev_timestamp,url,fetched,size,sha256,licence\n');
const q = (s) => /[",]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s, wait = (ms) => new Promise((x) => setTimeout(x, ms));
const un = (s) => s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#039;', "'").replaceAll('&amp;', '&');
for (let t of titles) for (let hop = 0; hop < 3; hop++) {
  const f = path.join(out, t.replace(/[^\w.-]+/g, '_') + '.json'); if (fs.existsSync(f)) { console.log('cached', t); break; }
  const u = 'https://en.wikipedia.org/wiki/Special:Export/' + encodeURIComponent(t.replaceAll(' ', '_'));
  let r; for (let i = 0; i < 4; i++) { r = await fetch(u, { headers: { 'User-Agent': UA } }); await wait(1300); if (r.status !== 429) break; await r.arrayBuffer(); await wait(5000 * (i + 1)); }
  if (!r.ok) { console.log('HTTP', r.status, t); break; }
  const x = await r.text(), title = un(/<title>(.*?)<\/title>/.exec(x)?.[1] ?? ''), rev = /<revision>\s*<id>(\d+)/.exec(x)?.[1];
  if (!rev) { console.log('MISSING', t); break; }
  const text = un(/<text[^>]*>([\s\S]*?)<\/text>/.exec(x)?.[1] ?? ''), ts = /<timestamp>(.*?)</.exec(x)[1], b = JSON.stringify({ title, revid: +rev, timestamp: ts, text });
  fs.writeFileSync(f, b); console.log('ok', title, rev, text.length);
  fs.appendFileSync(log, [path.basename(f), title, rev, ts, `https://en.wikipedia.org/w/index.php?oldid=${rev}`, '2026-12-31', Buffer.byteLength(b), crypto.createHash('sha256').update(b).digest('hex'), 'CC BY-SA 4.0 (facts only)'].map((v) => q(String(v))).join(',') + '\n');
  const rd = /^\s*#redirect\s*\[\[([^\]|#]+)/i.exec(text); if (!rd) break; t = rd[1]; console.log('  redirect ->', t);
}
