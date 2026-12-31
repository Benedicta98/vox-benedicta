// node wiki_batch.mjs <outdir> <file with titles, one per line> [batch=10] : current revisions of many pages, several per request; same file layout as wiki.mjs (<title>@now)
import fs from 'node:fs'; import crypto from 'node:crypto';
const [out, list, bs = '10'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)'; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fn = (t) => `${out}/${t.replace(/[^\w.-]+/g, '_')}@now`;
const todo = fs.readFileSync(list, 'utf8').split('\n').map((s) => s.trim()).filter((t) => t && !fs.existsSync(fn(t) + '.meta.json'));
for (let k = 0; k < todo.length; k += +bs) {
  const T = todo.slice(k, k + +bs);
  const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=revisions&rvprop=ids|timestamp|content&rvslots=main&titles=' + encodeURIComponent(T.join('|'));
  let j; for (let i = 0; i < 60; i++) { await sleep(i ? 4000 + Math.min(i, 8) * 1500 : 1500); const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) { j = await r.json(); break; } await r.text(); if (r.status !== 429) console.log(r.status, T[0]); }
  if (!j) { console.log('GAVE UP', T.join(' | ')); continue; }
  if (j.continue) console.log('CONTINUE', JSON.stringify(j.continue));
  const back = new Map(); for (const x of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) back.set(x.to, back.get(x.from) ?? x.from);
  for (const p of j.query.pages) {
    const asked = back.get(p.title) ?? p.title, rv = p.revisions?.[0]; if (!rv) { console.log('MISSING', p.title); continue; }
    const txt = rv.slots.main.content, base = fn(asked); fs.writeFileSync(base + '.wikitext', txt);
    fs.writeFileSync(base + '.meta.json', JSON.stringify({ asked, title: p.title, wanted: 'now', revid: rv.revid, timestamp: rv.timestamp, url: `https://en.wikipedia.org/w/index.php?oldid=${rv.revid}`, downloaded: '2026-12-30', bytes: Buffer.byteLength(txt), sha256: crypto.createHash('sha256').update(txt).digest('hex'), licence: 'CC BY-SA' }, null, 1) + '\n');
    console.log(p.title, rv.revid, rv.timestamp, txt.length);
  }
}
