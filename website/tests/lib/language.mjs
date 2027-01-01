// Tells which language a short text is written in, well enough to notice Hungarian in the English pages and
// English in the Hungarian ones. No dictionary of the whole language: only the small words every sentence has.
const HU = new Set(
  'a az és vagy hogy egy nem is meg már még csak mint aki ami ahol amikor mert de ha van volt lesz lehet kell minden néhány több között után előtt alatt mellett nélkül szerint által felé óta iránt ez azt ezt ezek azok itt ott így úgy akkor most majd pedig vagyis illetve valamint saját új régi nagy kis első második te én ő mi ti ők neked nekem veled velem rólam tőled hozzám tovább vissza össze külön együtt például azaz tehát igen köszönöm kérlek kérjük'.split(
    ' ',
  ),
);
const EN = new Set(
  'the and or of to in on at for with from by as is are was were be been being this that these those it its his her their our your my you we they he she not no yes but if then than so such which who whom whose what when where why how all any each every some many more most other another into over under between after before during without within through about against also only just can could will would should may might must do does did has have had there here'.split(
    ' ',
  ),
);
const words = (text) => text.toLowerCase().match(/\p{L}+(?:[’'-]\p{L}+)*/gu) ?? [];

/** { hu, en, letters }: how many small words of each language the text has, and whether it has letters only Hungarian uses. */
export function signs(text) {
  const list = words(text);
  let hu = 0;
  let en = 0;
  for (const w of list) {
    if (HU.has(w)) hu++;
    if (EN.has(w)) en++;
  }
  // "a" is an article in both languages: it counts for neither.
  const a = list.filter((w) => w === 'a').length;
  return { hu: hu - a, en, words: list.length, own: /[őűŐŰ]/.test(text) };
}

/** 'hu', 'en' or null when the text is too short or too mixed to tell (names, titles, single words). */
export function language(text) {
  const s = signs(text);
  if (s.own && s.en < 2) return 'hu';
  if (s.words < 3) return null;
  if (s.hu >= 2 && s.hu > s.en * 2) return 'hu';
  if (s.en >= 2 && s.en > s.hu * 2) return 'en';
  return null;
}

/** Every text a person meets in an HTML page: what is between the tags, and the words in labels, alternatives and the head. */
export function texts(html) {
  const out = [];
  const body = html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');
  const decode = (s) =>
    s
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  for (const m of body.matchAll(/\s(aria-label|alt|title|placeholder|content|aria-roledescription|aria-description)="([^"]*)"/g)) {
    const t = decode(m[2]);
    if (t && /\p{L}{2}/u.test(t) && !/^(https?:|\/|width=|#|[\w-]+\/[\w-]+$)/.test(t)) out.push({ where: m[1], text: t });
  }
  for (const m of body.matchAll(/>([^<>]+)</g)) {
    const t = decode(m[1]);
    if (t && /\p{L}{2}/u.test(t)) out.push({ where: 'text', text: t });
  }
  return out;
}
