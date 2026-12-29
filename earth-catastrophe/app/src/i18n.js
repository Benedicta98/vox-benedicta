// Language handling for the presentation layer: Hungarian (default) and English.
// Panels register their own strings under a namespace; simulation data that carries
// { hu, en } labels is picked with L().

const DICT = { hu: {}, en: {} };
let lang = 'hu';
const listeners = new Set();

export function getLang() {
  return lang;
}

export function setLang(next) {
  if (next !== 'hu' && next !== 'en') return;
  if (next === lang) return;
  lang = next;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  for (const fn of [...listeners]) fn(lang);
}

export function onLang(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Registers strings: registerStrings('toolbox', { hu: { title: 'Eszköztár' }, en: { title: 'Toolbox' } })
 * → t('toolbox.title'). Nested objects become dotted keys.
 */
export function registerStrings(ns, tables) {
  for (const l of ['hu', 'en']) {
    const flat = {};
    const walk = (obj, prefix) => {
      for (const k of Object.keys(obj || {})) {
        const v = obj[k];
        if (v && typeof v === 'object') walk(v, `${prefix}${k}.`);
        else flat[`${prefix}${k}`] = String(v);
      }
    };
    walk(tables[l], ns ? `${ns}.` : '');
    Object.assign(DICT[l], flat);
  }
}

/** Translated string with {name} placeholders. Falls back to English, then to the key. */
export function t(key, vars) {
  let s = DICT[lang][key];
  if (s === undefined) s = DICT.en[key];
  if (s === undefined) return key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, name) => (vars[name] !== undefined ? String(vars[name]) : m));
  return s;
}

/** Picks the current language from a { hu, en } object (or returns a plain string unchanged). */
export function L(obj) {
  if (obj == null) return '';
  if (typeof obj === 'string') return obj;
  return obj[lang] ?? obj.en ?? obj.hu ?? '';
}

/** Name of a country / city / volcano record in the current language. */
export function placeName(rec) {
  if (!rec) return '';
  return lang === 'hu' ? rec.nameHu || rec.name : rec.name;
}

const locale = () => (lang === 'hu' ? 'hu-HU' : 'en-US');
const cache = new Map();
function nf(opts) {
  const key = locale() + JSON.stringify(opts);
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.NumberFormat(locale(), opts)));
  return f;
}

/** Whole number with thousands separators. */
export function fmtInt(n) {
  return nf({ maximumFractionDigits: 0 }).format(Math.round(n || 0));
}

/** Number with a fixed number of decimals. */
export function fmtNum(n, digits = 1) {
  return nf({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n || 0);
}

/** Short form: 1,2 M / 3,4 Mrd (hu) · 1.2M / 3.4B (en). */
export function fmtCompact(n) {
  const a = Math.abs(n || 0);
  if (a < 1000) return nf({ maximumFractionDigits: a < 10 && a % 1 ? 1 : 0 }).format(n || 0);
  if (lang === 'hu') {
    // The standard Hungarian short forms ("E", "B") are easy to misread; spell the scale out.
    const [div, unit] = a < 1e6 ? [1e3, 'ezer'] : a < 1e9 ? [1e6, 'M'] : a < 1e12 ? [1e9, 'Mrd'] : [1e12, 'ezer Mrd'];
    const v = n / div, av = Math.abs(v);
    return `${nf({ maximumFractionDigits: av < 10 ? 1 : 0 }).format(v)}\u00a0${unit}`;
  }
  return nf({ notation: 'compact', maximumFractionDigits: a < 1e4 ? 1 : a < 1e6 ? 0 : 1 }).format(n);
}

/** Fraction 0..1 as a percentage. */
export function fmtPct(x, digits = 0) {
  return nf({ style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x || 0);
}

/** US dollars in compact form. */
export function fmtUsd(n) {
  return `${fmtCompact(n)} USD`;
}

/** Simulated date (UTC). opts.time adds hours and minutes. */
export function fmtDate(date, opts = {}) {
  const o = { timeZone: 'UTC', year: 'numeric', month: opts.short ? 'short' : 'long', day: 'numeric' };
  if (opts.time) { o.hour = '2-digit'; o.minute = '2-digit'; o.hourCycle = 'h23'; }
  return new Intl.DateTimeFormat(locale(), o).format(date);
}

/** Duration given in simulated hours, in words. */
export function fmtDuration(hours) {
  const hu = lang === 'hu';
  if (hours < 48) return `${fmtInt(hours)} ${hu ? 'óra' : hours === 1 ? 'hour' : 'hours'}`;
  const days = hours / 24;
  if (days < 60) return `${fmtInt(days)} ${hu ? 'nap' : 'days'}`;
  if (days < 730) return `${fmtInt(days / 30.4)} ${hu ? 'hónap' : 'months'}`;
  return `${fmtNum(days / 365.25, 1)} ${hu ? 'év' : 'years'}`;
}
