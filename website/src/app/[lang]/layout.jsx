import '@/styles/fonts.css';
import '@/styles/base.css';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import { LANGS, SITE_URL, pageUrl } from '@/lib/site';
import { LOCALE, NAME, name, other, ui } from '@/i18n';
import Motion from '@/motion/Motion';
import Stage from '@/motion/Stage';
import { BOOT } from '@/motion/state';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export const viewport = { themeColor: '#08090c', viewportFit: 'cover' };
export const metadata = { metadataBase: new URL(SITE_URL), icons: { icon: '/icon.svg' } };

/** Who the site is about, for search engines: the name as this language writes it, and as the other one does. */
const person = (lang) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Person',
      '@id': `${SITE_URL}/#person`,
      name: name(lang),
      alternateName: NAME[other(lang)],
      givenName: 'Benedek',
      familyName: 'Kis',
      jobTitle: ui(lang).roles,
      homeLocation: { '@type': 'City', name: 'Budapest' },
      url: pageUrl(lang, '/'),
      sameAs: ['https://www.youtube.com/@benedekkis2273'],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: name(lang),
      alternateName: NAME[other(lang)],
      url: pageUrl(lang, '/'),
      inLanguage: LOCALE[lang],
      about: { '@id': `${SITE_URL}/#person` },
    },
  ],
});

export default async function RootLayout({ children, params }) {
  const { lang } = await params;
  return (
    <html lang={lang} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(person(lang)).replace(/</g, '\\u003c') }} />
        <Stage />
        <a className="skip-link" href="#main-content">
          {ui(lang).a11y.skip}
        </a>
        <SiteHeader lang={lang} />
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter lang={lang} />
        <Motion />
      </body>
    </html>
  );
}
