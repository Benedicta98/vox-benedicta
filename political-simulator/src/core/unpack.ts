/**
 * A kész oldalba tömörítve beágyazott adatfájlok kibontása. A build (tools/build.mjs) a nagyobb JSON-adatfájlokat nyers DEFLATE-tel (RFC 1951) tömöríti és base64 szövegként ágyazza be;
 * itt egy szinkron, külső függőség nélküli kibontó alakítja vissza őket, még a modulok betöltése közben. A fejlesztés és a tesztek (Node) a JSON-fájlokat közvetlenül olvassák, ez a kód csak az oldalban fut.
 * A kibontó a formátum mindhárom blokkfajtáját ismeri (tárolt, rögzített és dinamikus Huffman-kód); hibás vagy csonka adatnál kivételt dob, soha nem ad vissza részleges eredményt.
 */
const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const bad = (why: string): never => { throw new Error('hibás tömörített adat: ' + why); };

interface Table { t: Uint16Array; mask: number }
/** Kanonikus Huffman-kód keresőtáblája a kódhosszakból: a tábla indexe a beolvasott (fordított bitsorrendű) kód, az érték (jel << 4) | hossz; a 0 érték nem létező kódot jelöl. */
function table(lens: ArrayLike<number>, n: number): Table {
  const count = new Uint16Array(16); let max = 0; for (let i = 0; i < n; i++) { const l = lens[i]; if (l) { count[l]++; if (l > max) max = l; } }
  const next = new Uint16Array(16); let code = 0, left = 1; for (let l = 1; l <= 15; l++) { code = (code + count[l - 1]) << 1; next[l] = code; left = (left << 1) - count[l]; if (left < 0) bad('túl sok kód'); }
  const t = new Uint16Array(1 << max);
  for (let s = 0; s < n; s++) { const l = lens[s]; if (!l) continue; let c = next[l]++, r = 0; for (let k = 0; k < l; k++) { r = (r << 1) | (c & 1); c >>= 1; } for (let k = r; k < t.length; k += 1 << l) t[k] = (s << 4) | l; }
  return { t, mask: (1 << max) - 1 };
}
let FIXED: [Table, Table] | null = null;
function fixed(): [Table, Table] {
  if (!FIXED) { const l = new Uint8Array(288); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288); FIXED = [table(l, 288), table(new Uint8Array(30).fill(5), 30)]; }
  return FIXED;
}

/** Nyers DEFLATE-folyam kibontása pontosan `size` bájtra. */
export function inflateRaw(src: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size), n = src.length; let pos = 0, op = 0, hold = 0, bits = 0, last = 0;
  const need = (k: number): void => { while (bits < k) { if (pos >= n) bad('a folyam idő előtt véget ért'); hold |= src[pos++] << bits; bits += 8; } };
  const take = (k: number): number => { need(k); const v = hold & ((1 << k) - 1); hold >>>= k; bits -= k; return v; };
  while (!last) {
    last = take(1); const kind = take(2);
    if (kind === 0) {
      /* tárolt blokk: bájthatárra igazítva, a már beolvasott egész bájtok visszaadásával */
      pos -= bits >>> 3; hold = 0; bits = 0; if (pos + 4 > n) bad('csonka tárolt blokk');
      const len = src[pos] | (src[pos + 1] << 8), inv = src[pos + 2] | (src[pos + 3] << 8); pos += 4; if ((len ^ inv) !== 0xffff) bad('a tárolt blokk hossza nem egyezik'); if (pos + len > n || op + len > size) bad('a tárolt blokk túlnyúlik');
      out.set(src.subarray(pos, pos + len), op); pos += len; op += len; continue;
    }
    if (kind === 3) bad('ismeretlen blokkfajta');
    let L: Table, D: Table;
    if (kind === 1) [L, D] = fixed();
    else {
      const hlit = take(5) + 257, hdist = take(5) + 1, hclen = take(4) + 4, cl = new Uint8Array(19); if (hlit > 286 || hdist > 30) bad('túl sok kód a fejlécben');
      for (let i = 0; i < hclen; i++) cl[ORDER[i]] = take(3);
      const C = table(cl, 19), lens = new Uint8Array(hlit + hdist); let i = 0;
      while (i < hlit + hdist) {
        while (bits < 7 && pos < n) { hold |= src[pos++] << bits; bits += 8; }
        const e = C.t[hold & C.mask], l = e & 15, s = e >>> 4; if (!l || l > bits) bad('hibás kódhossz-kód'); hold >>>= l; bits -= l;
        if (s < 16) { lens[i++] = s; continue; }
        let rep = 0, val = 0; if (s === 16) { if (!i) bad('ismétlés előzmény nélkül'); val = lens[i - 1]; rep = 3 + take(2); } else if (s === 17) rep = 3 + take(3); else rep = 11 + take(7);
        if (i + rep > hlit + hdist) bad('a kódhosszak túlnyúlnak'); while (rep--) lens[i++] = val;
      }
      if (!lens[256]) bad('nincs blokkvég-kód'); L = table(lens.subarray(0, hlit), hlit); D = table(lens.subarray(hlit), hdist);
    }
    const lt = L.t, lm = L.mask, dt = D.t, dm = D.mask;
    for (;;) {
      /* feltöltés: amíg van bemenet, legalább 25 bit áll rendelkezésre (a leghosszabb kód 15 bit, a hossz kiegészítő bitjei legfeljebb 5) */
      while (bits <= 24 && pos < n) { hold |= src[pos++] << bits; bits += 8; }
      let e = lt[hold & lm], l = e & 15, s = e >>> 4; if (!l || l > bits) bad('hibás jelkód'); hold >>>= l; bits -= l;
      if (s < 256) { if (op >= size) bad('a kimenet hosszabb a vártnál'); out[op++] = s; continue; }
      if (s === 256) break;
      s -= 257; if (s > 28) bad('hibás hosszkód'); let len = LBASE[s]; const xb = LEXT[s]; if (xb) { if (xb > bits) bad('a folyam idő előtt véget ért'); len += hold & ((1 << xb) - 1); hold >>>= xb; bits -= xb; }
      while (bits <= 24 && pos < n) { hold |= src[pos++] << bits; bits += 8; }
      e = dt[hold & dm]; l = e & 15; const ds = e >>> 4; if (!l || l > bits || ds > 29) bad('hibás távolságkód'); hold >>>= l; bits -= l;
      let dist = DBASE[ds]; const db = DEXT[ds]; if (db) { while (bits < db) { if (pos >= n) bad('a folyam idő előtt véget ért'); hold |= src[pos++] << bits; bits += 8; } dist += hold & ((1 << db) - 1); hold >>>= db; bits -= db; }
      if (dist > op) bad('a hivatkozás a kimenet elé mutat'); if (op + len > size) bad('a kimenet hosszabb a vártnál');
      for (let from = op - dist, k = 0; k < len; k++) out[op++] = out[from++];
    }
  }
  if (op !== size) bad(`a kimenet ${op} bájt, a várt ${size}`);
  return out;
}

/** base64 szöveg bájtokká (böngészőben és Node alatt is). */
export function fromBase64(s: string): Uint8Array { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
/** Ellenőrző összeg (FNV-1a, 32 bit) a kibontott bájtokra: a DEFLATE-folyamnak nincs sajátja, ezért a sérült adat enélkül észrevétlen maradhatna. */
export function checksum(b: Uint8Array): number { let h = 0x811c9dc5; for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193); } return h >>> 0; }
/** A build által beágyazott adatfájl visszaállítása: base64 → nyers DEFLATE → (ellenőrző összeg) → UTF-8 szöveg → JSON. */
export function unpack<T>(b64: string, size: number, sum: number): T {
  const out = inflateRaw(fromBase64(b64), size); if (checksum(out) !== sum) bad('az ellenőrző összeg nem egyezik');
  return JSON.parse(new TextDecoder().decode(out)) as T;
}
