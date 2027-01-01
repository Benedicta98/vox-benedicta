/** The one place that knows the public address. Set SITE_URL at build time to use another one. */
import share from '../content/share.json';
import { LANGS, OG_LOCALE, name, other, pick } from '../i18n/index.js';

export { LANGS, pick };
export const SITE_URL = (process.env.SITE_URL ?? 'https://benedekkis.pages.dev').replace(/\/$/, '');

/** Address of a page in one language; `path` is '/' or '/music'. */
export const pageUrl = (lang, path) => `${SITE_URL}/${lang}${path === '/' ? '' : path}/`;
/** For someone whose language is neither: the bare address chooses by the browser (functions/index.js), elsewhere the English page. */
export const neutralUrl = (path) => (path === '/' ? `${SITE_URL}/` : pageUrl('en', path));
export const alternates = (path) => ({ hu: pageUrl('hu', path), en: pageUrl('en', path), 'x-default': neutralUrl(path) });

/**
 * Title, description, canonical address, language alternates and share card of one page. `title` is the page's own
 * name: the artist's name is added here, in the order of the language (or put where the title says {name}). `image` is one of content/share.json, which
 * also says what is on the picture and where its share card lies.
 */
export function pageMetadata(lang, path, { title, description, image }) {
  // A title may place the name itself (“About {name}”); otherwise it stands first on the home page and last elsewhere.
  const whole = title.includes('{name}')
    ? title.replace('{name}', name(lang))
    : path === '/'
      ? `${name(lang)} – ${title}`
      : `${title} – ${name(lang)}`;
  const picture = share[image];
  // The card is the same picture cut to the shape and format every network shows (1200 × 630, JPEG).
  const images = [{ url: `${SITE_URL}${picture.card}`, width: 1200, height: 630, type: 'image/jpeg', alt: picture.alt[lang] }];
  return {
    title: whole,
    description,
    applicationName: name(lang),
    alternates: { canonical: pageUrl(lang, path), languages: alternates(path) },
    openGraph: {
      title: whole,
      description,
      url: pageUrl(lang, path),
      siteName: name(lang),
      locale: OG_LOCALE[lang],
      alternateLocale: [OG_LOCALE[other(lang)]],
      type: 'website',
      images,
    },
    twitter: { card: 'summary_large_image', title: whole, description, images },
  };
}
