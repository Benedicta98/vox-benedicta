// Az amerikai adatcsomag közös kódolása (az építők ezt használják, a játék a src/usa/pack.ts-sel olvassa vissza).
//  - egész oszlop: zigzag-varint, base64 (`e: 'i'`), vagy az előző értékhez képesti különbséggel (`e: 'd'`); `s`: szorzó (érték = egész × s)
//  - szöveges oszlop: `|` jellel összefűzve (`e: 's'`)
// Az építők egyetlen sorban, szóköz nélkül írják a JSON-t; időbélyeg nem kerül a kimenetbe (a kimenet újraépítve bájtra azonos).
import fs from 'node:fs';
import path from 'node:path';

// Bemeneti könyvtárak: az előkészített és a nyers táblák helyi munkakönyvtárban vannak (nincsenek verziókezelve), a kézzel gyűjtött kutatási táblák a tárolóban.
export const STAGE = process.env.US_STAGE ?? path.join(import.meta.dirname, '.work/stage');
export const RAW = process.env.US_RAW ?? path.join(import.meta.dirname, '.work/raw');
export const RESEARCH = process.env.US_RESEARCH ?? path.join(import.meta.dirname, 'research');
export const OUT = path.resolve(import.meta.dirname, '../../../data/usa');

export function encInts(a, { delta = false, scale = 1 } = {}) {
  const out = []; let prev = 0;
  for (const x of a) {
    const q = Math.round(x / scale); if (!Number.isFinite(q) || Math.abs(q) > 2 ** 50) throw new Error('nem kódolható szám: ' + x);
    const v = delta ? q - prev : q; prev = q; let z = v < 0 ? -2 * v - 1 : 2 * v;
    while (z >= 128) { out.push((z % 128) | 128); z = Math.floor(z / 128); } out.push(z);
  }
  const o = { e: delta ? 'd' : 'i', n: a.length, d: Buffer.from(out).toString('base64') }; if (scale !== 1) o.s = scale; return o;
}
export function decInts(o) {
  const raw = Buffer.from(o.d, 'base64'), out = new Array(o.n), s = o.s ?? 1; let p = 0, prev = 0;
  for (let i = 0; i < o.n; i++) { let z = 0, m = 1, b; do { b = raw[p++]; z += (b & 127) * m; m *= 128; } while (b & 128); let v = z % 2 ? -(z + 1) / 2 : z / 2; if (o.e === 'd') { v += prev; prev = v; } out[i] = v * s; }
  if (p !== raw.length) throw new Error('hibás oszlophossz'); return out;
}
export function encStrs(a) { for (const x of a) if (String(x).includes('|')) throw new Error('a szöveg | jelet tartalmaz: ' + x); return { e: 's', n: a.length, d: a.join('|') }; }
export function decStrs(o) { return o.n ? o.d.split('|') : []; }

/** CSV beolvasása fejléccel (idézőjeles mezőkkel), objektumok tömbjeként. */
export function csv(file) {
  const t = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''), rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur); cur = ''; rows.push(row); row = []; } else if (c !== '\r') cur += c; }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  const h = rows.shift(); return rows.filter((r) => r.length > 1 || r[0] !== '').map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ''])));
}
/** A közös sorrendek (tagállam, megye, körzetek): lásd stage/spine.json. */
export function spine() { return JSON.parse(fs.readFileSync(path.join(STAGE, 'spine.json'), 'utf8')); }
/** Kimenet írása ellenőrzött mérettel; `max` bájtnál nagyobb fájlt nem ír ki. */
export function write(name, obj, max) {
  const s = JSON.stringify(obj); if (max && Buffer.byteLength(s) > max) throw new Error(`${name}: ${Buffer.byteLength(s)} bájt, a keret ${max}`);
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, name), s); console.log(`${name}: ${Buffer.byteLength(s)} bájt`); return Buffer.byteLength(s);
}
export function must(ok, msg) { if (!ok) throw new Error('ELLENŐRZÉS: ' + msg); }
