/** Állapot-ujjlenyomat kulcssorrendtől függetlenül (mentések és visszajátszás ellenőrzéséhez). */
export function stateHash(x: unknown): string {
  let a = 2166136261 >>> 0, b = 0x9e3779b9;
  const eat = (s: string) => { for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 2246822519) >>> 0; b = (b ^ (b >>> 13)) >>> 0; } };
  const go = (v: unknown): void => {
    if (v === null || v === undefined) eat('~'); else if (typeof v === 'object') { if (Array.isArray(v)) { eat('['); for (const q of v) { go(q); eat(','); } } else { eat('{'); for (const k of Object.keys(v as object).sort()) { const q = (v as Record<string, unknown>)[k]; if (q === undefined) continue; eat(k + ':'); go(q); } } } else eat(typeof v + String(v));
  };
  go(x); return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
