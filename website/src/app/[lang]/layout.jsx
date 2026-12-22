import '@/styles/fonts.css';
import '@/styles/base.css';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import { LANGS, SITE_URL, pick } from '@/lib/site';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export const metadata = { metadataBase: new URL(SITE_URL), icons: { icon: '/icon.svg' } };

export default async function RootLayout({ children, params }) {
  const { lang } = await params;
  return (
    <html lang={lang}>
      <body>
        <a className="skip-link" href="#main-content">
          {pick(lang)('Ugrás a tartalomra', 'Skip to content')}
        </a>
        <SiteHeader lang={lang} />
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter lang={lang} />
      </body>
    </html>
  );
}
