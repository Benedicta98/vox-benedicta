import meta from '@/content/meta.json';
import labs from '@/content/labs.json';
import topics from '@/content/topics.json';
import { LANGS, pageUrl } from '@/lib/site';

export const dynamic = 'force-static';

/** Every public page in both languages, each pointing at its translation. */
export default function sitemap() {
  const paths = [...Object.keys(meta), ...labs.map((x) => `/innovation/${x.slug}`), ...topics.map((x) => `/philosophy/${x.slug}`)];
  return paths.flatMap((path) =>
    LANGS.map((lang) => ({ url: pageUrl(lang, path), alternates: { languages: { hu: pageUrl('hu', path), en: pageUrl('en', path) } } })),
  );
}
