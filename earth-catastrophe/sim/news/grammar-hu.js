// Hungarian grammar helpers for generated text.
//
// The news desk never glues case endings onto arbitrary proper nouns (vowel harmony and
// irregular stems make that error-prone); names stay in the nominative and are followed by
// postpositions or possessed nouns ("Tokió térségében", "Japán területén", "Chile
// partjainál"). What does need morphology is handled here, where it is fully predictable:
//
//   * the definite article a / az before any word or numeral,
//   * endings on numerals written with digits ("7,2-es", "850-ről", "1200-ra", "5-ös"),
//   * endings on the scale words ezer / millió / milliárd / billió,
//   * which country names take an article ("az Egyesült Államok", "a Fülöp-szigetek").

const UNITS = ['', 'egy', 'kettő', 'három', 'négy', 'öt', 'hat', 'hét', 'nyolc', 'kilenc'];
const TENS = ['', 'tíz', 'húsz', 'harminc', 'negyven', 'ötven', 'hatvan', 'hetven', 'nyolcvan', 'kilencven'];

/**
 * Per number word: vowel harmony class (back / front / round = front rounded), the
 * adjective-forming ending (7,2-es, 3-as, 5-ös, 6-os, 0-s), the accusative and the
 * instrumental ending as written after digits.
 */
const WORDS = {
  nulla: { h: 'back', adj: 's', acc: 't', val: 'val' },
  egy: { h: 'front', adj: 'es', acc: 'et', val: 'gyel' },
  kettő: { h: 'round', adj: 'es', acc: 't', val: 'vel' },
  három: { h: 'back', adj: 'as', acc: 'at', val: 'mal' },
  négy: { h: 'front', adj: 'es', acc: 'et', val: 'gyel' },
  öt: { h: 'round', adj: 'ös', acc: 'öt', val: 'tel' },
  hat: { h: 'back', adj: 'os', acc: 'ot', val: 'tal' },
  hét: { h: 'front', adj: 'es', acc: 'et', val: 'tel' },
  nyolc: { h: 'back', adj: 'as', acc: 'at', val: 'cal' },
  kilenc: { h: 'front', adj: 'es', acc: 'et', val: 'cel' },
  tíz: { h: 'front', adj: 'es', acc: 'et', val: 'zel' },
  húsz: { h: 'back', adj: 'as', acc: 'at', val: 'szal' },
  harminc: { h: 'back', adj: 'as', acc: 'at', val: 'cal' },
  negyven: { h: 'front', adj: 'es', acc: 'et', val: 'nel' },
  ötven: { h: 'front', adj: 'es', acc: 'et', val: 'nel' },
  hatvan: { h: 'back', adj: 'as', acc: 'at', val: 'nal' },
  hetven: { h: 'front', adj: 'es', acc: 'et', val: 'nel' },
  nyolcvan: { h: 'back', adj: 'as', acc: 'at', val: 'nal' },
  kilencven: { h: 'front', adj: 'es', acc: 'et', val: 'nel' },
  száz: { h: 'back', adj: 'as', acc: 'at', val: 'zal' },
  ezer: { h: 'front', adj: 'es', acc: 'et', val: 'rel' },
  millió: { h: 'back', adj: 's', acc: 't', val: 'val' },
  milliárd: { h: 'back', adj: 'os', acc: 'ot', val: 'dal' },
  billió: { h: 'back', adj: 's', acc: 't', val: 'val' },
};

/** Harmony-dependent endings: [back, front, round]. */
const CASES = {
  ra: ['ra', 're', 're'],
  rol: ['ról', 'ről', 'ről'],
  tol: ['tól', 'től', 'től'],
  nal: ['nál', 'nél', 'nél'],
  ban: ['ban', 'ben', 'ben'],
  ba: ['ba', 'be', 'be'],
  hoz: ['hoz', 'hez', 'höz'],
  an: ['an', 'en', 'en'],
  szor: ['szor', 'szer', 'ször'],
  ig: ['ig', 'ig', 'ig'],
  kor: ['kor', 'kor', 'kor'],
};
const H_INDEX = { back: 0, front: 1, round: 2 };

/** Written-out scale words with endings. */
const SCALE_FORMS = {
  ezer: { ra: 'ezerre', rol: 'ezerről', tol: 'ezertől', ig: 'ezerig', nal: 'ezernél', ban: 'ezerben', hoz: 'ezerhez', an: 'ezren', acc: 'ezret', val: 'ezerrel', adj: 'ezres' },
  millió: { ra: 'millióra', rol: 'millióról', tol: 'milliótól', ig: 'millióig', nal: 'milliónál', ban: 'millióban', hoz: 'millióhoz', an: 'millióan', acc: 'milliót', val: 'millióval', adj: 'milliós' },
  milliárd: { ra: 'milliárdra', rol: 'milliárdról', tol: 'milliárdtól', ig: 'milliárdig', nal: 'milliárdnál', ban: 'milliárdban', hoz: 'milliárdhoz', an: 'milliárdan', acc: 'milliárdot', val: 'milliárddal', adj: 'milliárdos' },
  billió: { ra: 'billióra', rol: 'billióról', tol: 'billiótól', ig: 'billióig', nal: 'billiónál', ban: 'billióban', hoz: 'billióhoz', an: 'billióan', acc: 'billiót', val: 'billióval', adj: 'billiós' },
};

/** Last spoken word of a non-negative integer ("1200" → száz, "850" → ötven, "7" → hét). */
export function huLastWordOfInt(n) {
  n = Math.abs(Math.round(n));
  if (n === 0) return 'nulla';
  const u = n % 10;
  if (u) return UNITS[u];
  const t = Math.floor(n / 10) % 10;
  if (t) return TENS[t];
  if (n % 1000) return 'száz';
  if (n % 1e6) return 'ezer';
  if (n % 1e9) return 'millió';
  if (n % 1e12) return 'milliárd';
  return 'billió';
}

/**
 * Last spoken word of a number as written in running text: "7,2" → kettő, "6,0" → nulla,
 * "12 000" → ezer. Decimals are read digit-group-wise ("hét egész kettő").
 */
export function huLastNumWord(numText) {
  const s = String(numText).replace(/[\s\u00a0\u2212-]/g, '');
  const comma = s.indexOf(',');
  if (comma >= 0) {
    const frac = s.slice(comma + 1).replace(/\D/g, '');
    if (!frac || /^0+$/.test(frac)) return 'nulla';
    return huLastWordOfInt(parseInt(frac, 10));
  }
  const digits = s.replace(/\D/g, '');
  return huLastWordOfInt(digits ? Number(digits) : 0);
}

/** Adjective ending for a numeral: "7,2" → "es", "6,3" → "as", "5" → "ös", "6,0" → "s". */
export function huAdjSuffix(numText) {
  return WORDS[huLastNumWord(numText)].adj;
}

/** Numeral + adjective ending: "7,2-es", "8-as", "5-ös", "6,0-s". */
export function huNumAdj(numText) {
  return `${numText}-${huAdjSuffix(numText)}`;
}

/**
 * Numeral written with digits + case ending.
 * kase: 'ra' (-ra/-re) | 'rol' | 'tol' | 'nal' | 'ban' | 'ba' | 'hoz' | 'an' | 'szor' | 'ig' | 'kor' | 'acc' | 'val' | 'adj'
 */
export function huNumCase(numText, kase) {
  const w = WORDS[huLastNumWord(numText)];
  if (kase === 'acc') return `${numText}-${w.acc}`;
  if (kase === 'val') return `${numText}-${w.val}`;
  if (kase === 'adj') return `${numText}-${w.adj}`;
  const forms = CASES[kase];
  if (!forms) return String(numText);
  let i = H_INDEX[w.h];
  // "kétszer", "ketten": kettő behaves like an unrounded front word except before -höz
  if (kase === 'szor' && huLastNumWord(numText) === 'kettő') i = 1;
  return `${numText}-${forms[i]}`;
}

/** Scale word (ezer, millió, milliárd, billió) with a case ending. */
export function huScaleCase(word, kase) {
  const f = SCALE_FORMS[word];
  return (f && f[kase]) || word;
}

const VOWEL = /^[aáeéiíoóöőuúüű]/i;
const NO_VOWEL = /^[^aáeéiíoóöőuúüűAÁEÉIÍOÓÖŐUÚÜŰ]+$/;

/**
 * The definite article that goes before a word or a numeral: "a" or "az".
 * Numerals follow their pronunciation: az 1 (egy), az 5 (öt), az 1000 (ezer), a 100 (száz),
 * a 12 (tizenkettő), az 5,8 (öt egész nyolc), az 1,5 millió (egy egész öt).
 */
export function huArticle(text) {
  const s = String(text).replace(/^[\s„"“”'(«»\u2212-]+/, '');
  if (!s) return 'a';
  const num = s.match(/^\d(?:[\d\u00a0 ]*\d)?/);
  if (num) {
    const digits = num[0].replace(/\D/g, '');
    const first = digits[0];
    if (first === '5') return 'az';
    if (first === '1') return digits.length % 3 === 1 ? 'az' : 'a';
    return 'a';
  }
  // Acronyms without vowels are spelled out: "az FM", "az SMS", "az MMI"
  const word = s.match(/^[^\s,.;:!?()-]+/);
  if (word && word[0].length <= 5 && word[0] === word[0].toUpperCase() && NO_VOWEL.test(word[0]) && /^[A-Z]+$/.test(word[0])) {
    return 'FLMNRSXY'.includes(word[0][0]) ? 'az' : 'a';
  }
  return VOWEL.test(s) ? 'az' : 'a';
}

/** Prefixes the right definite article unless the phrase already starts with one. */
export function huThe(text) {
  const s = String(text).trim();
  if (!s) return '';
  if (/^(a|az|egy)\s/i.test(s)) return s;
  return `${huArticle(s)} ${s}`;
}

const ARTICLE_NAME_END = /(szigetek|sziget|köztársaság|közösség|bailiffség|gleccser|államok|királyság|emírségek|föderáció|unió|területek|terület|övezet|antarktisz|vatikán|szentszék)$/i;
const ARTICLE_NAME_START = /^egyesült /i;
const ARTICLE_NAMES = new Set(['bahamák', 'seychellek', 'maldívok', 'antillák', 'holland antillák']);
const NO_ARTICLE_NAMES = new Set(['elefántcsontpart']);

/** True for country / territory names that are used with a definite article in Hungarian. */
export function huNameNeedsArticle(name) {
  const n = String(name).trim().toLowerCase();
  if (!n || NO_ARTICLE_NAMES.has(n) || /^(saint|são|szent) /.test(n)) return false;
  if (ARTICLE_NAMES.has(n)) return true;
  return ARTICLE_NAME_END.test(n) || ARTICLE_NAME_START.test(n);
}

/** Country name as it stands in a sentence: "Japán", "az Egyesült Államok", "a Fülöp-szigetek". */
export function huCountryName(name) {
  return huNameNeedsArticle(name) ? `${huArticle(name)} ${name}` : String(name);
}

/** Multiplier ending: "2-szer", "3-szor", "5-ször"; with possessive: "1,4-szerese". */
export function huTimes(numText, possessive = false) {
  const w = huLastNumWord(numText);
  const h = w === 'kettő' ? 'front' : WORDS[w].h;
  if (!possessive) return `${numText}-${CASES.szor[H_INDEX[h]]}`;
  return `${numText}-${['szorosa', 'szerese', 'szöröse'][H_INDEX[h]]}`;
}

export const HU_NUM_WORDS = WORDS;
