// English grammar helpers for generated text: indefinite article, plurals, ordinals,
// and which country names take "the".

const AN_EXCEPTIONS_A = /^(uni([^nmd]|$)|use[drs]?\b|usu|eu|one\b|once\b|u\.?s\b|ubiq|ukr|ura|uta|uga)/i;
const AN_EXCEPTIONS_AN = /^(hour|honest|honou?r|heir|x-ray|mri\b|ef\d|f\d|m\d|x\d|8|11\b|11[.,]|18\b|18[.,]|80|81|82|83|84|85|86|87|88|89)/i;

/** "a" or "an" for the word (or numeral) that follows. */
export function enArticle(next) {
  const s = String(next).trim().replace(/^["“'(]+/, '');
  if (!s) return 'a';
  if (/^\d/.test(s)) {
    // eight, eighteen, eighty…, eleven; 8xx and 8,xxx ("eight hundred / thousand"), 11,xxx, 18,xxx
    const digits = s.match(/^[\d,]+/)[0].replace(/,/g, '');
    const lead = digits.length % 3 === 0 ? digits.slice(0, 3) : digits.slice(0, digits.length % 3);
    if (lead[0] === '8') return 'an';
    if (lead === '11' || lead === '18') return 'an';
    return 'a';
  }
  if (AN_EXCEPTIONS_AN.test(s)) return 'an';
  if (AN_EXCEPTIONS_A.test(s)) return 'a';
  return /^[aeiou]/i.test(s) ? 'an' : 'a';
}

/** Prefixes "a"/"an". */
export function enA(phrase) {
  return `${enArticle(phrase)} ${phrase}`;
}

const IRREGULAR = { person: 'people', child: 'children', man: 'men', woman: 'women', foot: 'feet', crisis: 'crises', analysis: 'analyses' };

/** Plural of a (possibly multi-word) noun phrase — pluralises the last word. */
export function enPlural(noun) {
  const parts = String(noun).split(' ');
  const last = parts[parts.length - 1];
  let pl;
  if (IRREGULAR[last]) pl = IRREGULAR[last];
  else if (/(s|x|z|ch|sh)$/.test(last)) pl = last + 'es';
  else if (/[^aeiou]y$/.test(last)) pl = last.slice(0, -1) + 'ies';
  else pl = last + 's';
  parts[parts.length - 1] = pl;
  return parts.join(' ');
}

/** "1 earthquake", "3 earthquakes". The count is printed as given (already formatted). */
export function enCount(n, countText, noun) {
  return `${countText} ${n === 1 ? noun : enPlural(noun)}`;
}

/** 1st, 2nd, 3rd, 4th, 11th, 21st … */
export function enOrdinal(n) {
  const k = Math.abs(Math.round(n));
  const t = k % 100;
  if (t >= 11 && t <= 13) return `${k}th`;
  return `${k}${['th', 'st', 'nd', 'rd', 'th', 'th', 'th', 'th', 'th', 'th'][k % 10]}`;
}

const THE_END = /(islands|republic|kingdom|states|emirates|federation|territories|territory|union|isles)$/i;
const THE_START = /^(united|republic of|democratic|dominican republic|central african|czech republic|federated|commonwealth of|isle of|state of|people's)/i;
const THE_NAMES = new Set(['netherlands', 'philippines', 'bahamas', 'maldives', 'gambia', 'comoros', 'seychelles', 'vatican', 'congo', 'ivory coast', 'faroes', 'azores', 'solomons']);

/** True for country names used with "the". */
export function enNameNeedsArticle(name) {
  const n = String(name).trim().toLowerCase();
  if (!n || /^the /.test(n)) return false;
  return THE_NAMES.has(n) || THE_END.test(n) || THE_START.test(n);
}

/** Country name as it stands in a sentence: "Japan", "the United States", "the Philippines". */
export function enCountryName(name) {
  return enNameNeedsArticle(name) ? `the ${name}` : String(name);
}
