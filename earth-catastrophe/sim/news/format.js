// Locale-aware formatting of numbers, quantities, money, dates and durations for the news
// desk and the assistant. Pure functions, no Intl (so the output is identical in every
// JS engine and does not depend on the ICU data that happens to be installed).
//
// Hungarian conventions (AkH. 12): decimal comma, groups of three separated by a
// (non-breaking) space from five digits upwards — "8500", "12 000", "3,2 millió".
// English: decimal point, comma groups from four digits — "8,500", "3.2 million".

import { dlog10 } from '../core/dmath.js';
import { huNumCase, huScaleCase } from './grammar-hu.js';

export const NBSP = '\u00a0';
export const MINUS = '\u2212';

const LOCALES = {
  hu: { dec: ',', group: NBSP, groupMin: 5 },
  en: { dec: '.', group: ',', groupMin: 4 },
};

/** Exact power of ten for a whole exponent. */
export function pow10(e) {
  let p = 1;
  for (let i = Math.abs(e); i > 0; i--) p *= 10;
  return e < 0 ? 1 / p : p;
}

/** Decimal order of magnitude of a positive number: 1 → 0, 999 → 2, 1000 → 3. */
export function orderOf(n) {
  let e = Math.floor(dlog10(n) + 1e-12);
  if (pow10(e + 1) <= n) e++;
  else if (pow10(e) > n) e--;
  return e;
}

/** Fixed-decimals number with locale separators. */
export function fmtNum(n, lang, decimals = 0) {
  if (!Number.isFinite(n)) n = 0;
  const L = LOCALES[lang] || LOCALES.en;
  const s = Math.abs(n).toFixed(decimals);
  const dot = s.indexOf('.');
  let int = dot < 0 ? s : s.slice(0, dot);
  const frac = dot < 0 ? '' : s.slice(dot + 1);
  const zero = /^0+$/.test(int) && (!frac || /^0+$/.test(frac));
  if (int.length >= L.groupMin) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, L.group);
  return (n < 0 && !zero ? MINUS : '') + int + (frac ? L.dec + frac : '');
}

/** Number with at most `maxDecimals` decimals, trailing zeros dropped ("3", "3,2"). */
export function fmtDec(n, lang, maxDecimals = 1) {
  if (!Number.isFinite(n)) n = 0;
  const p = pow10(maxDecimals);
  const r = Math.round(n * p) / p;
  let d = 0;
  while (d < maxDecimals && Math.abs(r * pow10(d) - Math.round(r * pow10(d))) > 1e-9) d++;
  return fmtNum(r, lang, d);
}

/** Share 0..1 as a whole percentage number (no sign). */
export function pctInt(x) {
  if (!Number.isFinite(x)) return 0;
  return Math.round(x * 100);
}

// ---- rounded quantities -----------------------------------------------------------------

/**
 * Language-free rounding of a count to a "newsroom" figure.
 * Returns { q, v, scale, m, dec }:
 *   q      'exact' | 'over' | 'nearly' | 'about'
 *   v      the rounded value
 *   scale  0 | 3 | 6 | 9 | 12 — power of ten of the scale word used (3 = thousand …)
 *   m      mantissa (v / 10^scale)
 *   dec    decimals to print for the mantissa (0 or 1)
 */
export function approx(n) {
  if (!Number.isFinite(n) || n < 0.5) return { q: 'exact', v: 0, scale: 0, m: 0, dec: 0 };
  let q = 'exact', v;
  if (n < 100) {
    v = Math.round(n);
  } else {
    const mag = orderOf(n);
    const step = pow10(mag - 1);
    const down = Math.floor(n / step + 1e-9) * step;
    const frac = (n - down) / step;
    if (frac < 0.03) { v = down; q = Math.abs(n - down) < 0.5 ? 'exact' : 'over'; }
    else if (frac <= 0.35) { v = down; q = 'over'; }
    else if (frac >= 0.65) { v = down + step; q = 'nearly'; }
    else { v = Math.round(n / step) * step; q = 'about'; }
  }
  let scale = 0;
  if (v >= 1e12) scale = 12;
  else if (v >= 1e9) scale = 9;
  else if (v >= 1e6) scale = 6;
  else if (v >= 1e4) scale = 3;
  const m = v / pow10(scale);
  const dec = scale > 0 && m < 10 && Math.abs(m - Math.round(m)) > 1e-9 ? 1 : 0;
  return { q, v, scale, m, dec };
}

const SCALE_WORD = {
  hu: { 3: 'ezer', 6: 'millió', 9: 'milliárd', 12: 'billió' },
  en: { 6: 'million', 9: 'billion', 12: 'trillion' },
};
const QUAL = {
  hu: { exact: '', over: 'több mint', nearly: 'közel', about: 'mintegy', atLeast: 'legalább' },
  en: { exact: '', over: 'more than', nearly: 'nearly', about: 'about', atLeast: 'at least' },
};

/**
 * A count in words and digits: "közel 12 ezer", "több mint 3,2 millió", "nearly 12,000".
 * opts:
 *   atLeast  use "legalább / at least" with the figure rounded down (for provisional tolls)
 *   bare     no qualifier word
 *   exact    print the exact rounded integer (no approximation)
 *   case     Hungarian only: 'ra' | 'rol' | 'ig' | 'tol' | 'nal' | 'ban' | 'hoz' | 'an' | 'acc' | 'val'
 */
export function quantity(n, lang, opts = {}) {
  if (!Number.isFinite(n) || n < 0) n = 0;
  let a;
  if (opts.exact) {
    a = { q: 'exact', v: Math.round(n), scale: 0, m: Math.round(n), dec: 0 };
  } else {
    a = approx(n);
    if (opts.atLeast && n >= 10) {
      if (a.q === 'nearly' || a.q === 'about') {
        // round down instead: "at least 1,100" is always true, "nearly 1,200" may not have been reached
        const mag = orderOf(Math.max(n, 1));
        const step = n < 100 ? 1 : pow10(mag - 1);
        const v = Math.floor(n / step + 1e-9) * step;
        const scale = v >= 1e12 ? 12 : v >= 1e9 ? 9 : v >= 1e6 ? 6 : v >= 1e4 ? 3 : 0;
        const m = v / pow10(scale);
        a = { q: 'atLeast', v, scale, m, dec: scale > 0 && m < 10 && Math.abs(m - Math.round(m)) > 1e-9 ? 1 : 0 };
      } else {
        a = { ...a, q: 'atLeast' };
      }
    }
  }
  const l = lang === 'hu' ? 'hu' : 'en';
  let body;
  if (l === 'hu') {
    if (a.scale > 0) {
      const num = fmtNum(a.m, 'hu', a.dec);
      body = `${num}${NBSP}${opts.case ? huScaleCase(SCALE_WORD.hu[a.scale], opts.case) : SCALE_WORD.hu[a.scale]}`;
    } else {
      const num = fmtNum(a.v, 'hu', 0);
      body = opts.case ? huNumCase(num, opts.case) : num;
    }
  } else if (a.scale >= 6) {
    body = `${fmtNum(a.m, 'en', a.dec)} ${SCALE_WORD.en[a.scale]}`;
  } else {
    body = fmtNum(a.v, 'en', 0);
  }
  const qual = opts.bare ? '' : QUAL[l][a.q];
  return qual ? `${qual} ${body}` : body;
}

/** Rounded value only (what quantity() would print), for consistency checks and tests. */
export function roundedValue(n) {
  return approx(n).v;
}

/** US dollars: "mintegy 3,2 milliárd dollár" / "about $3.2 billion". */
export function money(usd, lang, opts = {}) {
  if (!Number.isFinite(usd) || usd < 0) usd = 0;
  if (lang === 'hu') {
    const unit = { acc: 'dollárt', ra: 'dollárra', rol: 'dollárról', nom: 'dollár', adj: 'dolláros', val: 'dollárral' }[opts.unitCase || 'nom'];
    return `${quantity(usd, 'hu', { bare: opts.bare })} ${unit}`;
  }
  const a = approx(usd);
  const body = a.scale >= 6 ? `$${fmtNum(a.m, 'en', a.dec)} ${SCALE_WORD.en[a.scale]}` : `$${fmtNum(a.v, 'en', 0)}`;
  const qual = opts.bare ? '' : QUAL.en[a.q];
  return qual ? `${qual} ${body}` : body;
}

// ---- dates and times --------------------------------------------------------------------

const MONTHS = {
  hu: ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const WEEKDAYS = {
  hu: ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

/** UTC calendar parts of an epoch-millisecond time. */
export function dateParts(epochMs) {
  const d = new Date(epochMs);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), dow: d.getUTCDay() };
}

/** Hungarian day-of-month with the "-án/-én" suffix: 1-jén, 2-án, 14-én, 23-án … */
export function huDayOn(day) {
  if (day === 1) return '1-jén';
  const last = day % 10;
  let back;
  if (day === 10) back = false;
  else if (day === 20 || day === 30) back = true;
  else back = last === 3 || last === 6 || last === 8 || day === 2;
  return `${day}-${back ? 'án' : 'én'}`;
}

/**
 * Calendar date. style:
 *   'full'  2030. március 14. / 14 March 2030
 *   'day'   március 14. / 14 March
 *   'on'    március 14-én / on 14 March
 *   'onFull' 2030. március 14-én / on 14 March 2030
 */
export function fmtDate(epochMs, lang, style = 'full') {
  const p = dateParts(epochMs);
  if (lang === 'hu') {
    const m = MONTHS.hu[p.mo];
    if (style === 'day') return `${m} ${p.d}.`;
    if (style === 'on') return `${m} ${huDayOn(p.d)}`;
    if (style === 'onFull') return `${p.y}. ${m} ${huDayOn(p.d)}`;
    return `${p.y}. ${m} ${p.d}.`;
  }
  const m = MONTHS.en[p.mo];
  if (style === 'day') return `${p.d} ${m}`;
  if (style === 'on') return `on ${p.d} ${m}`;
  if (style === 'onFull') return `on ${p.d} ${m} ${p.y}`;
  return `${p.d} ${m} ${p.y}`;
}

/** Clock time, always UTC: "16:00". */
export function fmtTime(epochMs) {
  const p = dateParts(epochMs);
  return `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
}

export function weekdayName(epochMs, lang) {
  return WEEKDAYS[lang === 'hu' ? 'hu' : 'en'][dateParts(epochMs).dow];
}

export function monthName(index, lang) {
  return MONTHS[lang === 'hu' ? 'hu' : 'en'][((index % 12) + 12) % 12];
}

/** Dateline shown with every broadcast item: "2030. március 14., 16:00 UTC". */
export function fmtDateline(epochMs, lang) {
  return lang === 'hu' ? `${fmtDate(epochMs, 'hu')}, ${fmtTime(epochMs)} UTC` : `${fmtDate(epochMs, 'en')}, ${fmtTime(epochMs)} UTC`;
}

// ---- durations --------------------------------------------------------------------------

const UNIT_FORMS = {
  hu: {
    hour: { nom: 'óra', acc: 'órát', ig: 'óráig', ago: 'órája', within: 'órán belül', adj: 'órás', val: 'órával', alatt: 'óra alatt' },
    day: { nom: 'nap', acc: 'napot', ig: 'napig', ago: 'napja', within: 'napon belül', adj: 'napos', val: 'nappal', alatt: 'nap alatt' },
    week: { nom: 'hét', acc: 'hetet', ig: 'hétig', ago: 'hete', within: 'héten belül', adj: 'hetes', val: 'héttel', alatt: 'hét alatt' },
    month: { nom: 'hónap', acc: 'hónapot', ig: 'hónapig', ago: 'hónapja', within: 'hónapon belül', adj: 'hónapos', val: 'hónappal', alatt: 'hónap alatt' },
    year: { nom: 'év', acc: 'évet', ig: 'évig', ago: 'éve', within: 'éven belül', adj: 'éves', val: 'évvel', alatt: 'év alatt' },
  },
  en: {
    hour: ['hour', 'hours'], day: ['day', 'days'], week: ['week', 'weeks'], month: ['month', 'months'], year: ['year', 'years'],
  },
};

/** Splits a duration in hours into a sensible { n, unit } pair. */
export function durationParts(hours) {
  const h = Math.max(0, hours);
  if (h < 48) return { n: Math.max(1, Math.round(h)), unit: 'hour' };
  const days = h / 24;
  if (days < 21) return { n: Math.round(days), unit: 'day' };
  if (days < 60) return { n: Math.round(days / 7), unit: 'week' };
  if (days < 700) return { n: Math.round(days / 30.44), unit: 'month' };
  return { n: Math.round((days / 365.25) * 10) / 10, unit: 'year' };
}

/**
 * Duration in words. form (Hungarian): 'nom' (3 óra), 'acc' (3 órát), 'ig' (3 óráig),
 * 'ago' (3 órája), 'within' (3 órán belül), 'adj' (3 órás), 'val' (3 órával), 'alatt'.
 * English ignores the form and prints "3 hours".
 */
export function fmtDuration(hours, lang, form = 'nom') {
  const { n, unit } = durationParts(hours);
  if (lang === 'hu') return `${fmtDec(n, 'hu', 1)} ${UNIT_FORMS.hu[unit][form] || UNIT_FORMS.hu[unit].nom}`;
  return `${fmtDec(n, 'en', 1)} ${UNIT_FORMS.en[unit][n === 1 ? 0 : 1]}`;
}

/** Part of the day at a longitude, from the UTC hour (local solar time): index 0..7. */
export function dayPartIndex(epochMs, lon) {
  const p = dateParts(epochMs);
  let h = (p.h + p.mi / 60 + (lon || 0) / 15) % 24;
  if (h < 0) h += 24;
  if (h < 4) return 0;   // night
  if (h < 7) return 1;   // dawn
  if (h < 10) return 2;  // morning
  if (h < 12) return 3;  // late morning
  if (h < 14) return 4;  // midday
  if (h < 18) return 5;  // afternoon
  if (h < 22) return 6;  // evening
  return 7;              // late evening
}

// ---- text utilities ---------------------------------------------------------------------

/** FNV-1a hash of a string → uint32 (deterministic variety without random numbers). */
export function hashStr(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic pick from a list by a hash key. */
export function pick(list, key) {
  return list[hashStr(String(key)) % list.length];
}

/** Upper-cases the first letter (after an optional opening quote / bracket). */
export function capFirst(s) {
  if (!s) return '';
  const m = s.match(/^([„"“'(«»]*)(.)([\s\S]*)$/);
  return m ? m[1] + m[2].toUpperCase() + m[3] : s;
}

/** Collapses whitespace and fixes spacing around punctuation. */
export function tidy(s) {
  if (!s) return '';
  return String(s)
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([,.;:!?])/g, '$1')
    .replace(/,\s*([.;:!?])/g, '$1')
    .replace(/([.!?])\s*\./g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

/** Builds a sentence from parts: joins the non-empty ones, capitalises, adds a full stop. */
export function sentence(...parts) {
  const text = tidy(parts.filter((p) => p !== null && p !== undefined && p !== false && p !== '').join(' '));
  if (!text) return '';
  const capped = capFirst(text);
  return /[.!?…]["”'»)]?$/.test(capped) ? capped : capped + '.';
}

/** Joins non-empty sentences into a paragraph. */
export function paragraph(...sentences) {
  return tidy(sentences.flat().filter(Boolean).join(' '));
}

/** "A, B és C" / "A, B and C". */
export function joinList(items, lang) {
  const list = items.filter(Boolean);
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  const and = lang === 'hu' ? 'és' : 'and';
  return `${list.slice(0, -1).join(', ')} ${and} ${list[list.length - 1]}`;
}

/** Roman numeral for 1..12 (Mercalli intensity). */
export function roman(n) {
  const R = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  return R[Math.max(1, Math.min(12, Math.round(n))) - 1];
}
