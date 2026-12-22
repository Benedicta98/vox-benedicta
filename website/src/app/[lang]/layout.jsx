import '@/styles/fonts.css';
import '@/styles/base.css';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import { LANGS, SITE_URL, pick } from '@/lib/site';
import Motion from '@/motion/Motion';
import Stage from '@/motion/Stage';
import { BOOT } from '@/motion/state';

export const dynamicParams = false;
export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export const viewport = { themeColor: '#08090c', viewportFit: 'cover' };
export const metadata = { metadataBase: new URL(SITE_URL), icons: { icon: '/icon.svg' } };

export default async function RootLayout({ children, params }) {
  const { lang } = await params;
  return (
    <html lang={lang} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <Stage />
        <a className="skip-link" href="#main-content">
          {pick(lang)('Ugrás a tartalomra', 'Skip to content')}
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
