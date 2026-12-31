// node wiki.mjs <outdir> <YYYY-MM-DD|now> <title>... : newest revision not after the end of that day; saves <title>@<date>.wikitext + meta; <=1 request/s
import fs from 'node:fs'; import crypto from 'node:crypto';
const [out, date, ...titles] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)'; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const t of titles) {
  const base = `${out}/${t.replace(/[^\w.-]+/g, '_')}@${date}`; if (fs.existsSync(base + '.meta.json')) continue;
  const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=revisions&rvprop=ids|timestamp|content&rvslots=main&rvlimit=1' + (date === 'now' ? '' : `&rvdir=older&rvstart=${date}T23:59:59Z`) + '&titles=' + encodeURIComponent(t);
  let j, wait = 1500; for (let i = 0; i < 200; i++) { await sleep(wait); wait = 1500; const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (r.ok) { j = await r.json(); break; } await r.text(); wait = (Number(r.headers.get('retry-after')) || 5) * 1000 + 1500; if (r.status !== 429) console.log(r.status, t); }
  const p = j?.query?.pages?.[0], rv = p?.revisions?.[0]; if (!rv) { console.log('MISSING', t, date, p?.missing ? 'no page' : 'no revision'); continue; }
  const txt = rv.slots.main.content; fs.writeFileSync(base + '.wikitext', txt);
  fs.writeFileSync(base + '.meta.json', JSON.stringify({ asked: t, title: p.title, wanted: date, revid: rv.revid, timestamp: rv.timestamp, url: `https://en.wikipedia.org/w/index.php?oldid=${rv.revid}`, downloaded: '2026-12-30', bytes: Buffer.byteLength(txt), sha256: crypto.createHash('sha256').update(txt).digest('hex'), licence: 'CC BY-SA' }, null, 1) + '\n');
  console.log(p.title, rv.revid, rv.timestamp, txt.length);
}
