// Serialisation of simulation state to plain JSON (typed arrays ↔ base64) and state hashing.
// Works unchanged in Node and in the browser.

const DTYPES = {
  int8: Int8Array, uint8: Uint8Array, int16: Int16Array, uint16: Uint16Array,
  int32: Int32Array, uint32: Uint32Array, float32: Float32Array, float64: Float64Array,
};

export function dtypeOf(arr) {
  for (const name in DTYPES) if (arr instanceof DTYPES[name]) return name;
  throw new Error('Unsupported typed array');
}

export function newTyped(dtype, length) {
  const Ctor = DTYPES[dtype];
  if (!Ctor) throw new Error(`Unknown dtype "${dtype}"`);
  return new Ctor(length);
}

export function isTypedArray(v) {
  return ArrayBuffer.isView(v) && !(v instanceof DataView);
}

const hasBuffer = typeof Buffer !== 'undefined' && typeof Buffer.from === 'function';

export function bytesToBase64(bytes) {
  if (hasBuffer) return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  if (hasBuffer) {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Encodes one typed array as a JSON-safe object. All-zero arrays are stored without payload. */
export function encodeTyped(arr) {
  const dtype = dtypeOf(arr);
  let zero = true;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] !== 0) { zero = false; break; }
  }
  if (zero) return { $t: dtype, n: arr.length };
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  return { $t: dtype, n: arr.length, d: bytesToBase64(bytes) };
}

export function decodeTyped(obj) {
  const dtype = obj.$t || obj.dtype;
  const Ctor = DTYPES[dtype];
  if (!Ctor) throw new Error(`Unknown dtype "${dtype}"`);
  const payload = obj.d !== undefined ? obj.d : obj.data;
  if (payload === undefined) return new Ctor(obj.n);
  const bytes = base64ToBytes(payload);
  const arr = new Ctor(bytes.buffer, 0, bytes.byteLength / Ctor.BYTES_PER_ELEMENT);
  if (obj.n !== undefined && arr.length !== obj.n) throw new Error('Typed array length mismatch');
  return arr;
}

/** Deep-copies a state value into plain JSON, encoding typed arrays. */
export function toJSONValue(v, path = '') {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`Non-finite number in state at ${path || '<root>'}`);
    return v;
  }
  if (v === undefined) throw new Error(`undefined in state at ${path || '<root>'}`);
  if (isTypedArray(v)) return encodeTyped(v);
  if (Array.isArray(v)) {
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = toJSONValue(v[i], `${path}[${i}]`);
    return out;
  }
  if (typeof v === 'object') {
    if (v instanceof Map || v instanceof Set) throw new Error(`Map/Set is not allowed in state at ${path}`);
    const out = {};
    for (const k of Object.keys(v)) {
      if (v[k] === undefined) continue;
      out[k] = toJSONValue(v[k], path ? `${path}.${k}` : k);
    }
    return out;
  }
  throw new Error(`Unsupported value of type ${typeof v} in state at ${path}`);
}

/** Inverse of toJSONValue. */
export function fromJSONValue(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(fromJSONValue);
  if (typeof v.$t === 'string' && typeof v.n === 'number') return decodeTyped(v);
  const out = {};
  for (const k of Object.keys(v)) out[k] = fromJSONValue(v[k]);
  return out;
}

/** Structural deep clone that understands typed arrays. */
export function cloneValue(v) {
  if (v === null || typeof v !== 'object') return v;
  if (isTypedArray(v)) return v.slice();
  if (Array.isArray(v)) return v.map(cloneValue);
  const out = {};
  for (const k of Object.keys(v)) if (v[k] !== undefined) out[k] = cloneValue(v[k]);
  return out;
}

// ---- hashing ---------------------------------------------------------------------------

const f64 = new Float64Array(1);
const f64bytes = new Uint8Array(f64.buffer);

class Hasher {
  constructor() {
    this.a = 0x811c9dc5;
    this.b = 0x01234567;
  }
  byte(x) {
    this.a = Math.imul(this.a ^ x, 0x01000193);
    this.b = Math.imul(this.b ^ x, 0x5bd1e995) + 0x9e3779b9 | 0;
  }
  bytes(u8) {
    let a = this.a, b = this.b;
    for (let i = 0; i < u8.length; i++) {
      const x = u8[i];
      a = Math.imul(a ^ x, 0x01000193);
      b = Math.imul(b ^ x, 0x5bd1e995) + 0x9e3779b9 | 0;
    }
    this.a = a; this.b = b;
  }
  str(s) {
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      this.byte(c & 0xff);
      if (c > 0xff) this.byte(c >>> 8);
    }
    this.byte(0xff);
  }
  num(x) {
    f64[0] = x === 0 ? 0 : x; // -0 and +0 hash alike
    this.bytes(f64bytes);
  }
  walk(v) {
    if (v === null || v === undefined) { this.byte(0); return; }
    switch (typeof v) {
      case 'number': this.byte(1); this.num(v); return;
      case 'string': this.byte(2); this.str(v); return;
      case 'boolean': this.byte(v ? 4 : 3); return;
    }
    if (isTypedArray(v)) {
      this.byte(5);
      this.num(v.length);
      this.bytes(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
      return;
    }
    if (Array.isArray(v)) {
      this.byte(6);
      this.num(v.length);
      for (let i = 0; i < v.length; i++) this.walk(v[i]);
      return;
    }
    this.byte(7);
    const keys = Object.keys(v).sort();
    for (const k of keys) {
      if (v[k] === undefined) continue;
      this.str(k);
      this.walk(v[k]);
    }
    this.byte(8);
  }
  hex() {
    return (this.a >>> 0).toString(16).padStart(8, '0') + (this.b >>> 0).toString(16).padStart(8, '0');
  }
}

/** 64-bit (two independent 32-bit lanes) structural hash of a state value, as 16 hex digits. */
export function hashValue(v) {
  const h = new Hasher();
  h.walk(v);
  return h.hex();
}
