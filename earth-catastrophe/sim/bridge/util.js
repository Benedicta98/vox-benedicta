// Small shared helpers of the bridge layer: wire number formatting and JSON validation.
// Pure; no I/O.

import { isTypedArray } from '../core/codec.js';

// ---- number formatting -----------------------------------------------------------------

const POW10 = [1, 10, 100, 1000, 10000, 100000, 1000000];

/** Rounds to `d` (0..6) decimals; never returns -0. */
export function roundTo(x, d) {
  const m = POW10[d];
  return Math.round(x * m) / m + 0;
}

/**
 * Quantises a state value for the wire: whole numbers from 1000 up (people, money),
 * four decimals below (ratios, levels). Non-finite input becomes 0.
 */
export function q(x) {
  if (!Number.isFinite(x)) return 0;
  return (Math.abs(x) >= 1000 ? Math.round(x) : Math.round(x * 1e4) / 1e4) + 0;
}

function sig6(x) {
  if (!Number.isFinite(x)) return 0;
  if (Number.isInteger(x)) return x + 0;
  return Number(x.toPrecision(6)) + 0;
}

/** Deep copy into plain JSON with numbers cut to 6 significant digits. Unknown things become null. */
export function toPlain(v, depth = 0) {
  if (v === null || v === undefined) return null;
  switch (typeof v) {
    case 'number': return sig6(v);
    case 'string':
    case 'boolean': return v;
    case 'object': {
      if (depth > 6) return null;
      if (isTypedArray(v)) {
        const n = Math.min(v.length, 256), out = new Array(n);
        for (let i = 0; i < n; i++) out[i] = sig6(v[i]);
        return out;
      }
      if (Array.isArray(v)) {
        const n = Math.min(v.length, 256), out = new Array(n);
        for (let i = 0; i < n; i++) out[i] = toPlain(v[i], depth + 1);
        return out;
      }
      const out = {};
      for (const k of Object.keys(v)) {
        const x = v[k];
        if (x === undefined || typeof x === 'function') continue;
        out[k] = toPlain(x, depth + 1);
      }
      return out;
    }
    default: return null;
  }
}

/**
 * Checks that a message is plain JSON. Returns a list of problems (empty = valid):
 * typed arrays, non-finite numbers, undefined, functions, Map/Set/class instances.
 */
export function validateMessage(msg, path = '$', problems = []) {
  if (problems.length > 20) return problems;
  if (msg === null || typeof msg === 'string' || typeof msg === 'boolean') return problems;
  if (typeof msg === 'number') {
    if (!Number.isFinite(msg)) problems.push(`${path}: non-finite number`);
    return problems;
  }
  if (msg === undefined) { problems.push(`${path}: undefined`); return problems; }
  if (typeof msg !== 'object') { problems.push(`${path}: ${typeof msg}`); return problems; }
  if (ArrayBuffer.isView(msg) || msg instanceof ArrayBuffer) { problems.push(`${path}: binary buffer`); return problems; }
  if (Array.isArray(msg)) {
    for (let i = 0; i < msg.length; i++) validateMessage(msg[i], `${path}[${i}]`, problems);
    return problems;
  }
  const proto = Object.getPrototypeOf(msg);
  if (proto !== Object.prototype && proto !== null) { problems.push(`${path}: not a plain object`); return problems; }
  for (const k of Object.keys(msg)) validateMessage(msg[k], `${path}.${k}`, problems);
  return problems;
}

/** Throws if the message is not plain JSON. Returns the message. */
export function assertPlainJson(msg) {
  const problems = validateMessage(msg);
  if (problems.length) throw new Error(`Bridge message is not plain JSON: ${problems.slice(0, 5).join('; ')}`);
  return msg;
}
