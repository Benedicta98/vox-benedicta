/**
 * Dates, numbers, lists and quotations as each language writes them. Written out here instead of asking Intl,
 * so that the page built on the server and the page in the browser always say the same.
 */
const MONTHS = {
  hu: ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
/** The twelve months by name. */
export const months = (lang) => MONTHS[lang];
const parts = (iso) => String(iso).split('-').map(Number);

/** '2025', '2025-11' or '2025-11-03' → 2025. / 2025. november / 2025. november 3. · 2025 / November 2025 / 3 November 2025 */
export function date(lang, iso) {
  const [y, m, d] = parts(iso);
  if (lang === 'hu') return !m ? `${y}.` : !d ? `${y}. ${MONTHS.hu[m - 1]}` : `${y}. ${MONTHS.hu[m - 1]} ${d}.`;
  return !m ? `${y}` : !d ? `${MONTHS.en[m - 1]} ${y}` : `${d} ${MONTHS.en[m - 1]} ${y}`;
}

/** From one day, month or year to another, saying what they share only once: 2025. november 3–6. · 3–6 November 2025 */
export function range(lang, from, to) {
  const [y1, m1, d1] = parts(from);
  const [y2, m2, d2] = parts(to);
  if (!m1 || !m2) return y1 === y2 ? `${y1}` : `${y1}–${y2}`;
  if (lang === 'hu') {
    if (!d1 || !d2) return y1 === y2 ? `${y1}. ${MONTHS.hu[m1 - 1]}–${MONTHS.hu[m2 - 1]}` : `${date('hu', from)} – ${date('hu', to)}`;
    if (y1 === y2 && m1 === m2) return `${y1}. ${MONTHS.hu[m1 - 1]} ${d1}–${d2}.`;
    return y1 === y2 ? `${y1}. ${MONTHS.hu[m1 - 1]} ${d1}. – ${MONTHS.hu[m2 - 1]} ${d2}.` : `${date('hu', from)} – ${date('hu', to)}`;
  }
  if (!d1 || !d2) return y1 === y2 ? `${MONTHS.en[m1 - 1]}–${MONTHS.en[m2 - 1]} ${y1}` : `${date('en', from)} – ${date('en', to)}`;
  if (y1 === y2 && m1 === m2) return `${d1}–${d2} ${MONTHS.en[m1 - 1]} ${y1}`;
  return y1 === y2 ? `${d1} ${MONTHS.en[m1 - 1]} – ${d2} ${MONTHS.en[m2 - 1]} ${y1}` : `${date('en', from)} – ${date('en', to)}`;
}

/** 1234,5 and 12 345 · 1,234.5 and 12,345. Hungarian groups only from five digits, with a space that does not break. */
export function number(lang, n, digits = 0) {
  const [whole, rest] = Math.abs(n).toFixed(digits).split('.');
  const grouped = lang === 'hu' && whole.length < 5 ? whole : whole.replace(/\B(?=(\d{3})+$)/g, lang === 'hu' ? '\u00a0' : ',');
  return (n < 0 ? '−' : '') + grouped + (rest ? (lang === 'hu' ? ',' : '.') + rest : '');
}

/** a, b és c · a, b and c */
export function list(lang, items) {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${lang === 'hu' ? 'és' : 'and'} ${items.at(-1)}`;
}

/** „idézet” · “quotation” */
export const quote = (lang, text) => (lang === 'hu' ? `„${text}”` : `“${text}”`);
