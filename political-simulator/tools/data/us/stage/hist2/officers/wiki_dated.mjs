// node wiki_dated.mjs <outdir> : revision of national list pages in force at the end of each start day
import fs from 'node:fs'; import crypto from 'node:crypto';
const [out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)', sleep = (ms) => new Promise((r) => setTimeout(r, ms)), IX = out + '/_index.jsonl';
const have = new Set(fs.existsSync(IX) ? fs.readFileSync(IX, 'utf8').split('\n').filter(Boolean).map((l) => { const r = JSON.parse(l); return r.asked + '@' + r.wanted; }) : []);
const T = ['List of U.S. statewide elected officials', 'State treasurer', 'State auditor', 'State attorney general', 'Secretary of state (U.S. state government)', 'List of current United States lieutenant governors', 'Superintendent (education)', 'State education agency'];
for (const t of T) for (const d of ['2009-01-21', '2017-01-21', '2021-01-21', '2025-01-21']) {
  if (have.has(t + '@' + d)) continue;
  const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=revisions&rvprop=ids|timestamp|content&rvslots=main&rvlimit=1&rvdir=older&rvstart=' + d + 'T23:59:59Z&titles=' + encodeURIComponent(t);
  let j; for (let i = 0; i < 40; i++) { await sleep(i ? 5000 + i * 1500 : 1500); const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) { j = await r.json(); break; } await r.text(); if (r.status !== 429) console.log(r.status, t); }
  const p = j?.query?.pages?.[0], rv = p?.revisions?.[0]; if (!rv) { console.log('none', t, d); if (j) fs.appendFileSync(IX, JSON.stringify({ asked: t, wanted: d, missing: true }) + '\n'); continue; }
  const txt = rv.slots.main.content, f = t.replace(/[^\w.-]+/g, '_') + '@' + d + '.wikitext'; fs.writeFileSync(out + '/' + f, txt);
  fs.appendFileSync(IX, JSON.stringify({ asked: t, title: p.title, wanted: d, file: f, revid: rv.revid, timestamp: rv.timestamp, url: 'https://en.wikipedia.org/w/index.php?oldid=' + rv.revid, downloaded: '2026-12-31', bytes: Buffer.byteLength(txt), sha256: crypto.createHash('sha256').update(txt).digest('hex'), licence: 'CC BY-SA 4.0' }) + '\n');
  console.log(t, d, rv.timestamp, txt.length);
}
