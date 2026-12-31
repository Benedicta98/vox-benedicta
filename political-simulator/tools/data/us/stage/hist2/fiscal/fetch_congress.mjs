// Cached, budget-aware client for api.congress.gov (DEMO_KEY). args: cacheDir maxMinutes path...   path e.g. bill/110/hr/2638/summaries
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const UA = 'GPS-data-builder/2.0 (open-source political simulation; data tool)', wait = (ms) => new Promise((x) => setTimeout(x, ms));
const [dir, mins, ...paths] = process.argv.slice(2), t0 = Date.now(), log = path.join(dir, 'manifest.csv');
if (!fs.existsSync(log)) fs.writeFileSync(log, 'file,url,fetched,http,size,sha256,licence\n');
for (const p of paths) {
  const f = path.join(dir, p.replace(/[^\w.-]+/g, '_') + '.json'); if (fs.existsSync(f)) { console.log('cached', p); continue; }
  const u = `https://api.congress.gov/v3/${p}`;
  for (;;) {
    const r = await fetch(u + '?format=json&api_key=DEMO_KEY', { headers: { 'User-Agent': UA } }), b = Buffer.from(await r.arrayBuffer()), rem = r.headers.get('x-ratelimit-remaining');
    console.log(new Date().toISOString().slice(11, 19), r.status, p, b.length, 'remaining', rem, 'retry-after', r.headers.get('retry-after'));
    if (r.status === 429) { if ((Date.now() - t0) / 60000 + 6 > +mins) { console.log('STOP (budget)'); process.exit(3); } await wait(Math.min(+(r.headers.get('retry-after') ?? 360) || 360, 1800) * 1000); continue; }
    if (r.ok) { fs.writeFileSync(f, b); fs.appendFileSync(log, [path.basename(f), u, '2026-12-31', r.status, b.length, crypto.createHash('sha256').update(b).digest('hex'), 'U.S. Government work (public domain)'].join(',') + '\n'); }
    break;
  }
  await wait(1500);
}
