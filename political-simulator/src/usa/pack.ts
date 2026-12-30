/** Az amerikai adatcsomag oszlopainak visszaolvasása (a kódolás párja: tools/data/us/codec.mjs). Böngészőben és Node alatt is fut. */
/** Egész oszlop: zigzag-varint, base64; `e: 'd'` esetén az előző értékhez képesti különbség; `s`: szorzó. */
export interface IntCol { e: string; n: number; d: string; s?: number }
/** Szöveges oszlop `|` jellel összefűzve. */
export interface StrCol { e: string; n: number; d: string }

export function ints(o: IntCol): Float64Array {
  const raw = atob(o.d), out = new Float64Array(o.n), s = o.s ?? 1, delta = o.e === 'd'; let p = 0, prev = 0;
  for (let i = 0; i < o.n; i++) {
    let z = 0, m = 1, b: number; do { b = raw.charCodeAt(p++); z += (b & 127) * m; m *= 128; } while (b & 128);
    let v = z % 2 ? -(z + 1) / 2 : z / 2; if (delta) { v += prev; prev = v; } out[i] = v * s;
  }
  return out;
}
export function strs(o: StrCol): string[] { return o.n ? o.d.split('|') : []; }
/** Ugyanaz gyorsítótárral: egy oszlopot csak egyszer fejt vissza (a kulcs maga az oszlop objektuma). */
const seen = new WeakMap<object, Float64Array | string[]>();
export function col(o: IntCol): Float64Array { let v = seen.get(o) as Float64Array | undefined; if (!v) seen.set(o, (v = ints(o))); return v; }
export function txt(o: StrCol): string[] { let v = seen.get(o) as string[] | undefined; if (!v) seen.set(o, (v = strs(o))); return v; }

const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv)$/i;
/** Egy név alakjai a valós nevek szűrőjéhez: a teljes alak, a „keresztnév vezetéknév” rövidítés (középső név és utótag nélkül) és az idézőjeles becenévvel képzett alak, mind ékezet nélkül is. */
export function nameForms(full: string): string[] {
  const out = new Set<string>(), add = (s: string): void => { const t = s.trim(); if (t) { out.add(t); out.add(t.normalize('NFD').replace(/[\u0300-\u036f]/g, '')); } };
  add(full); const nick = /["“]([^"“”]+)["”]/.exec(full), tok = full.replace(/["“][^"“”]*["”]/g, ' ').replace(/,/g, ' ').split(/\s+/).filter((t) => t && !SUFFIX.test(t));
  if (tok.length >= 2) { add(tok[0] + ' ' + tok[tok.length - 1]); if (nick) add(nick[1] + ' ' + tok[tok.length - 1]); }
  return [...out];
}

/** Kormányok egyesületeinek gondozott kiadványai: a csomagfájlok `official` jelet adnak nekik, a motor betűi szerint viszont nem kormányzati kiadók, ezért `academic` a besorolásuk. */
const CURATED = /^(The )?Council of State Governments|^National Governors Association/;
/** Egy forrás egységes fajtája (a közös olvasó és a szabálycellák minősítése is ezt használja). */
export function sourceKind(s: { pub: string; kind: string }): 'official' | 'academic' | 'tertiary' { return CURATED.test(s.pub) ? 'academic' : (s.kind as 'official' | 'academic' | 'tertiary'); }
