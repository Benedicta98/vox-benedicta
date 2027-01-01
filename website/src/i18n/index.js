/**
 * The one place for language. It knows which languages there are, how the artist's name is written in each,
 * and the words of the interface (ui.js); format.js writes dates, numbers and lists as each language does.
 *
 * Everything is said as a pair, tr('magyarul', 'in English'), so nothing can exist in one language only.
 * The words of the interface live in ui.js and are reached with ui(lang); what a page itself has to say
 * stays next to the page, as pairs too. tests/i18n.test.mjs reads the built pages and refuses a Hungarian
 * sentence in the English version, an English one in the Hungarian version, and a name in the wrong order.
 */
import { tr } from './pair.js';
import { UI } from './ui.js';

export const LANGS = ['hu', 'en'];
export const LOCALE = { hu: 'hu-HU', en: 'en-GB' };
export const OG_LOCALE = { hu: 'hu_HU', en: 'en_GB' };
export const other = (lang) => (lang === 'hu' ? 'en' : 'hu');

/** A pair: the same thing in both languages. */
export { tr };
/** pick(lang)('magyarul', 'in English') */
export const pick = (lang) => (hu, en) => (lang === 'hu' ? hu : en);

// A group may itself be called hu and en (the names of the two languages): a pair is one whose halves are words.
const isPair = (v) =>
  v !== null &&
  typeof v === 'object' &&
  !Array.isArray(v) &&
  Object.keys(v).length === 2 &&
  ['hu', 'en'].every((l) => l in v && typeof v[l] !== 'object');
/** A tree of pairs in one language: every pair becomes its half, everything else keeps its shape. */
export function localize(tree, lang) {
  if (isPair(tree)) return tree[lang];
  if (Array.isArray(tree)) return tree.map((v) => localize(v, lang));
  if (tree !== null && typeof tree === 'object') return Object.fromEntries(Object.entries(tree).map(([k, v]) => [k, localize(v, lang)]));
  return tree;
}

/** Family name first at home, given name first abroad. */
export const NAME = tr('Kis Benedek', 'Benedek Kis');
export const name = (lang) => NAME[lang];

const made = {};
/** The words of the interface in one language: ui(lang).nav.about */
export const ui = (lang) => (made[lang] ??= localize(UI, lang));

/** Fills the words in braces: say('{n} / {total}', { n: 2, total: 5 }) */
export const say = (text, values) => text.replace(/\{(\w+)\}/g, (whole, key) => (key in values ? values[key] : whole));
/** Of { one, other } the form that fits the number, with the number filled in: count(ui(lang).label.count.works, 3) */
export const count = (forms, n) => say(n === 1 ? forms.one : forms.other, { n });

export * as format from './format.js';
