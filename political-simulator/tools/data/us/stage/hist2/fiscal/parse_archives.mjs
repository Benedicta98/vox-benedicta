// Parse the National Archives (OFR) public-law lists into CSV: pl,bill,title,date,stat,file. args: dir out
import fs from 'node:fs'; import path from 'node:path';
const [dir, out] = process.argv.slice(2), M = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const iso = (s) => { const m = /([A-Z][a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s); return m ? `${m[3]}-${String(M[m[1].toLowerCase()] ?? M[m[1].slice(0, 3).toLowerCase()]).padStart(2, '0')}-${m[2].padStart(2, '0')}` : ''; };
const q = (s) => /[",]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s, rows = [];
for (const f of fs.readdirSync(dir).sort()) {
  const b = fs.readFileSync(path.join(dir, f), 'latin1');
  if (f.endsWith('.txt')) {
    const re = /((?:H|S)\.[A-Z.a-z ]*?\s*\d+)\s*\/\s*(?:P\.L\.|Public Law)\s*(\d+-\d+)\s*([\s\S]*?)\(([A-Z][a-z]+\.? +\d+, +\d{4});\s*([^;)]*)/g; let m;
    while ((m = re.exec(b))) rows.push([m[2], m[1].replace(/\s+/g, ' '), m[3].replace(/\s+/g, ' ').trim(), iso(m[4]), m[5].replace(/\s+/g, ' ').trim(), f]);
  }
}
rows.sort((a, b) => { const [c, n] = a[0].split('-').map(Number), [d, o] = b[0].split('-').map(Number); return c - d || n - o; });
fs.writeFileSync(out, 'pl,bill,title,enacted,stat,file\n' + rows.map((r) => r.map(q).join(',')).join('\n') + '\n'); console.log(rows.length);
