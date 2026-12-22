import '@/styles/fonts.css';
import '@/styles/base.css';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import Motion from '@/motion/Motion';
import Scene from '@/motion/Scene';
import Stage from '@/motion/Stage';
import Title from '@/motion/Title';
import { BOOT } from '@/motion/state';

export const metadata = { title: 'Az oldal nem található — Kis Benedek', robots: { index: false }, icons: { icon: '/icon.svg' } };

export const viewport = { themeColor: '#08090c', viewportFit: 'cover' };

export default function NotFound() {
  return (
    <html lang="hu" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <Stage />
        <SiteHeader lang="hu" />
        <main id="main-content" tabIndex={-1}>
          <article className="mast mast-whole lost">
            <Scene name="library" form="staff" lift={0.35} first />
            <div className="chapter-wrap">
              <p className="eyebrow">404</p>
              <Title className="chapter-title" text="Az oldal nem található" />
              <p className="chapter-lead" lang="en">
                Page not found.
              </p>
              <p className="lost-ways">
                <a className="gold-button" href="/hu/">
                  Kezdőlap
                </a>
                <a className="outline-button" href="/en/">
                  Home
                </a>
              </p>
            </div>
          </article>
        </main>
        <SiteFooter lang="hu" />
        <Motion />
      </body>
    </html>
  );
}
