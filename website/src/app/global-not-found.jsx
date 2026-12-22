import '@/styles/fonts.css';
import '@/styles/base.css';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';

export const metadata = { title: 'Az oldal nem található — Kis Benedek', robots: { index: false }, icons: { icon: '/icon.svg' } };

export default function NotFound() {
  return (
    <html lang="hu">
      <body>
        <SiteHeader lang="hu" />
        <main id="main-content" tabIndex={-1}>
          <article className="chapter chapter-wrap">
            <p className="eyebrow">404</p>
            <h1 className="chapter-title">Az oldal nem található</h1>
            <p lang="en">Page not found.</p>
            <a className="gold-button" href="/hu/">
              Kezdőlap
            </a>{' '}
            <a className="outline-button" href="/en/">
              Home
            </a>
          </article>
        </main>
        <SiteFooter lang="hu" />
      </body>
    </html>
  );
}
