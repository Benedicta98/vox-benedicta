/**
 * Which version somebody gets who asked for no language. Hungarian for those whose browser prefers Hungarian to
 * English, and for those who say nothing (as it always was: old links and crawlers keep arriving where they did);
 * English for everybody else.
 */
export function preferred(accept) {
  if (!accept) return 'hu';
  // What is wished more wins; of two equal wishes, the one named first.
  const wish = {};
  let known = false;
  accept.split(',').forEach((part, place) => {
    const [tag, ...rest] = part.trim().split(';');
    const lang = tag.toLowerCase().split('-')[0];
    const q = Number(rest.find((r) => r.trim().startsWith('q='))?.split('=')[1] ?? 1);
    if (!(q > 0)) return;
    known = true;
    if ((lang === 'hu' || lang === 'en') && !(q <= wish[lang]?.q)) wish[lang] = { q, place };
  });
  if (!known) return 'hu';
  if (!wish.hu) return 'en';
  if (!wish.en) return 'hu';
  return wish.hu.q > wish.en.q || (wish.hu.q === wish.en.q && wish.hu.place < wish.en.place) ? 'hu' : 'en';
}
