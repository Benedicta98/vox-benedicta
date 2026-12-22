/** The one place that knows the public address. Set SITE_URL at build time to use another one. */
export const SITE_URL = (process.env.SITE_URL ?? 'https://benedekkis.pages.dev').replace(/\/$/, '');
export const LANGS = ['hu', 'en'];
export const pick = (lang) => (hu, en) => (lang === 'hu' ? hu : en);

/** Address of a page in one language; `path` is '/' or '/music'. */
export const pageUrl = (lang, path) => `${SITE_URL}/${lang}${path === '/' ? '' : path}/`;

/** Title, description, canonical address, language alternates and share card of one page. */
export function pageMetadata(lang, path, { title, description, image, imageAlt }) {
  return {
    title,
    description,
    applicationName: 'Kis Benedek',
    alternates: { canonical: pageUrl(lang, path), languages: { hu: pageUrl('hu', path), en: pageUrl('en', path), 'x-default': pageUrl('hu', path) } },
    openGraph: {
      title,
      description,
      url: pageUrl(lang, path),
      siteName: 'Kis Benedek',
      locale: lang === 'hu' ? 'hu_HU' : 'en_GB',
      type: 'website',
      images: [{ url: `${SITE_URL}${image}`, alt: imageAlt }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [`${SITE_URL}${image}`] },
  };
}
