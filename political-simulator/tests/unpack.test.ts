/**
 * A beágyazott adatfájlok kibontója (src/core/unpack.ts): a saját, szinkron DEFLATE-kibontó a rendszer tömörítőjének (zlib) minden kimenetét bájtra pontosan visszaadja –
 * az alkalmazás összes adatfájlján, mindhárom blokkfajtán és véletlen adatokon –, a hibás vagy csonka adatot pedig kivétellel utasítja el.
 */
import { test } from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { checksum, fromBase64, inflateRaw, unpack } from '../src/core/unpack.ts';
import { Rng, seedState } from '../src/core/rng.ts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d: string, o: string[] = []): string[] => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f), s = fs.statSync(p); if (s.isDirectory()) walk(p, o); else if (f.endsWith('.json')) o.push(p); } return o; };
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.length), Buffer.from(b.buffer, b.byteOffset, b.length)) === 0;

test('minden adatfájl: a tömörített alakból bájtra pontosan ugyanaz a JSON áll vissza', () => {
  const files = walk(path.join(root, 'data')); assert.ok(files.length > 40, String(files.length)); let raw = 0, packed = 0;
  for (const f of files) {
    const text = JSON.stringify(JSON.parse(fs.readFileSync(f, 'utf8'))), buf = Buffer.from(text, 'utf8'), z = zlib.deflateRawSync(buf, { level: 9 }), b64 = z.toString('base64');
    assert.ok(same(inflateRaw(new Uint8Array(z), buf.length), buf), path.relative(root, f)); assert.deepEqual(unpack(b64, buf.length, checksum(buf)), JSON.parse(text), path.relative(root, f)); assert.throws(() => unpack(b64, buf.length, (checksum(buf) + 1) >>> 0), /ellenőrző összeg/); raw += buf.length; packed += b64.length;
  }
  /* mért érték: 54% (a már tömör bináris csomagokon – amerikai térkép, egységek – nincs nyereség; ezeket a build nem tömöríti) */
  assert.ok(packed < 0.6 * raw, `a beágyazott alak a nyers méret ${Math.round((100 * packed) / raw)}%-a`);
});

test('mindhárom blokkfajta és minden tömörítési szint: tárolt, rögzített és dinamikus kódolás', () => {
  const r = new Rng(seedState('kibont-1')), words = ['választás', 'kormány', '{"id":', '"seats":', 'Ország', '0.125', 'true', 'null', '[1,2,3]', 'ÁÉÍÓÖŐÚÜŰ'];
  const samples: Buffer[] = [Buffer.alloc(0), Buffer.from('a'), Buffer.from('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), Buffer.alloc(70000, 7)];
  for (const n of [1, 17, 300, 5000, 70000, 300000]) { const b = Buffer.alloc(n); for (let i = 0; i < n; i++) b[i] = r.int(0, 255); samples.push(b); /* nem tömöríthető: tárolt blokkok */
    let t = ''; while (t.length < n) t += words[r.int(0, words.length - 1)] + (r.bool(0.3) ? String(r.int(0, 99999)) : ' '); samples.push(Buffer.from(t, 'utf8')); /* szövegszerű: hosszú hivatkozások */
    const g = Buffer.alloc(n); for (let i = 0; i < n; i++) g[i] = i % 7 === 0 ? r.int(0, 255) : 65 + (i % 3); samples.push(g); }
  let k = 0;
  for (const b of samples) for (const opt of [{ level: 0 }, { level: 1 }, { level: 6 }, { level: 9 }, { level: 9, strategy: zlib.constants.Z_FIXED }, { level: 9, strategy: zlib.constants.Z_HUFFMAN_ONLY }, { level: 6, strategy: zlib.constants.Z_RLE }, { level: 9, memLevel: 1 }, { level: 9, windowBits: 9 }]) {
    const z = zlib.deflateRawSync(b, opt); assert.ok(same(inflateRaw(new Uint8Array(z), b.length), b), `${b.length} bájt, ${JSON.stringify(opt)}`); k++;
  }
  assert.ok(k > 150, String(k));
  /* több ezer kis véletlen folyam: rövid blokkok, ritka kódhosszak */
  for (let i = 0; i < 3000; i++) { const n = r.int(0, 400), b = Buffer.alloc(n), a = r.int(1, 255); for (let j = 0; j < n; j++) b[j] = r.bool(0.6) ? r.int(0, a) : b[Math.max(0, j - r.int(1, 30))]; const z = zlib.deflateRawSync(b, { level: r.int(0, 9) }); assert.ok(same(inflateRaw(new Uint8Array(z), n), b), `kis folyam ${i}`); }
});

test('hibás adat: csonka folyam, rossz méret és elrontott bájtok kivételt adnak, nem részleges eredményt', () => {
  const r = new Rng(seedState('kibont-2')); let t = ''; while (t.length < 20000) t += 'kulcs' + r.int(0, 999) + ':' + r.int(0, 99) + ',';
  const b = Buffer.from(t, 'utf8'), z = new Uint8Array(zlib.deflateRawSync(b, { level: 9 }));
  assert.throws(() => inflateRaw(z, b.length - 1), /hibás tömörített adat/); assert.throws(() => inflateRaw(z, b.length + 1), /hibás tömörített adat/);
  for (const cut of [0, 1, 5, z.length >> 1, z.length - 1]) assert.throws(() => inflateRaw(z.subarray(0, cut), b.length), /hibás tömörített adat/, `csonka: ${cut}`);
  /* elrontott bitek: a kibontó vagy maga dob kivételt, vagy teljes hosszú, de más tartalmú kimenetet ad, amelyet az ellenőrző összeg utasít el; a sérülés észrevétlen csak akkor maradhat, ha a kimenet bájtra azonos (a folyam nem használt bitje) */
  const sum = checksum(b), b64 = (c: Uint8Array): string => Buffer.from(c).toString('base64'), text = JSON.stringify(t); let caught = 0, silent = 0, same0 = 0;
  const zj = new Uint8Array(zlib.deflateRawSync(Buffer.from(text, 'utf8'), { level: 9 })), bj = Buffer.from(text, 'utf8'), sj = checksum(bj);
  for (let i = 0; i < 600; i++) { const c = zj.slice(), at = r.int(0, c.length - 1); c[at] ^= 1 << r.int(0, 7);
    try { const o = unpack<string>(b64(c), bj.length, sj); if (o === t) same0++; else silent++; } catch (e) { assert.match((e as Error).message, /hibás tömörített adat|JSON|Unexpected|Bad|Unterminated/); caught++; } }
  assert.equal(silent, 0, 'sérült adat észrevétlenül más tartalmat adott'); assert.ok(caught > 560 && same0 < 40, `elkapva ${caught}, változatlan kimenet ${same0}`); assert.equal(checksum(b), sum);
  assert.deepEqual([...fromBase64('AAECAwT/')], [0, 1, 2, 3, 4, 255]);
});
