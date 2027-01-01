import '@/styles/fonts.css';
import '@/styles/base.css';
import Motion from '@/motion/Motion';
import Scene from '@/motion/Scene';
import Stage from '@/motion/Stage';
import Title from '@/motion/Title';
import { BOOT } from '@/motion/state';
import { ui } from '@/i18n';

// Only for an address that names no language at all (/something): it speaks both. Under /hu/ and /en/ the host
// shows that language's own page instead (app/[lang]/lost).
const hu = ui('hu').lost;
const en = ui('en').lost;
export const metadata = { title: `${hu.title} · ${en.title}`, robots: { index: false }, icons: { icon: '/icon.svg' } };

export const viewport = { themeColor: '#08090c', viewportFit: 'cover' };

export default function NotFound() {
  return (
    <html lang="hu" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <Stage />
        <main id="main-content" tabIndex={-1}>
          <article className="mast mast-whole lost">
            <Scene name="library" form="staff" lift={0.35} first />
            <div className="chapter-wrap">
              <p className="eyebrow">404</p>
              <Title className="chapter-title" text={hu.title} />
              <p className="chapter-lead">{hu.text}</p>
              <p className="chapter-lead" lang="en">
                {en.title}. {en.text}
              </p>
              <p className="lost-ways">
                <a className="gold-button" href="/hu/" hrefLang="hu">
                  {hu.home}
                </a>
                <a className="outline-button" href="/en/" lang="en" hrefLang="en">
                  {en.home}
                </a>
              </p>
            </div>
          </article>
        </main>
        <Motion />
      </body>
    </html>
  );
}
