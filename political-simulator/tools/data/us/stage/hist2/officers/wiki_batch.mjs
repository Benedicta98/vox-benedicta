// node wiki_batch.mjs <outdir> <titles file> [batch=20] : current revisions + Wikidata item of many pages per request (cached; redirects followed); index in _index.jsonl
import fs from 'node:fs'; import crypto from 'node:crypto';
const [out, list, bs = '20'] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)', sleep = (ms) => new Promise((r) => setTimeout(r, ms)), IX = out + '/_index.jsonl';
const fn = (t) => t.replace(/[^\w.-]+/g, '_') + '-' + crypto.createHash('sha1').update(t).digest('hex').slice(0, 6);
const have = new Set(fs.existsSync(IX) ? fs.readFileSync(IX, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).asked) : []);
const todo = [...new Set(fs.readFileSync(list, 'utf8').split('\n').map((s) => s.trim()).filter((t) => t && !have.has(t)))];
for (let k = 0; k < todo.length; k += +bs) {
  const T = todo.slice(k, k + +bs);
  const u = 'https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=revisions|pageprops&ppprop=wikibase_item&rvprop=ids|timestamp|content&rvslots=main&titles=' + encodeURIComponent(T.join('|'));
  let j; for (let i = 0; i < 60; i++) { await sleep(i ? 5000 + Math.min(i, 10) * 2000 : 1500); let r; try { r = await fetch(u, { headers: { 'User-Agent': UA } }); } catch (e) { console.log(String(e)); continue; } if (r.ok) { j = await r.json(); break; } await r.text(); if (r.status !== 429) console.log(r.status, T[0]); }
  if (!j) { console.log('GAVE UP', T.join(' | ')); continue; }
  if (j.continue) console.log('CONTINUE', JSON.stringify(j.continue), T.length);
  const step = new Map([...(j.query.normalized ?? []), ...(j.query.redirects ?? [])].map((x) => [x.from, x.to])), P = new Map(j.query.pages.map((p) => [p.title, p]));
  for (const t of T) {
    let c = t; for (let i = 0; i < 5 && step.has(c); i++) c = step.get(c); const p = P.get(c), rv = p?.revisions?.[0];
    if (!rv) { if (p?.missing || p?.invalid) fs.appendFileSync(IX, JSON.stringify({ asked: t, title: c, missing: true }) + '\n'); else console.log('NO CONTENT', t, c); continue; }
    const txt = rv.slots.main.content, f = fn(c) + '.wikitext'; fs.writeFileSync(out + '/' + f, txt);
    fs.appendFileSync(IX, JSON.stringify({ asked: t, title: c, qid: p.pageprops?.wikibase_item ?? '', file: f, revid: rv.revid, timestamp: rv.timestamp, url: 'https://en.wikipedia.org/w/index.php?oldid=' + rv.revid, downloaded: '2026-12-31', bytes: Buffer.byteLength(txt), sha256: crypto.createHash('sha256').update(txt).digest('hex'), licence: 'CC BY-SA 4.0' }) + '\n');
  }
  console.log(k + T.length, '/', todo.length);
}
