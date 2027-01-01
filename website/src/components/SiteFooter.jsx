import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { name, ui } from '@/i18n';
import { chapters } from '@/lib/chapters';
import { MotionSwitch } from '@/motion/Motion';
import Scene from '@/motion/Scene';

export default function SiteFooter({ lang }) {
  const t = ui(lang);
  return (
    <footer className="site-footer">
      <Scene form="unison" lift={0.1} glow={0.9} />
      <div className="site-width footer-inner">
        <Link prefetch={false} href={`/${lang}`} className="brand-link" aria-label={`${name(lang)} – ${t.nav.backHome}`}>
          <span className="identity" aria-hidden="true">
            <svg className="monogram" viewBox="0 0 52 43" fill="none">
              <path d="M4 3h12M9 3v36M4 39h12M9 25 31 3m-7 0h12M16 19l17 20m-7 0h13" />
              <path d="M26 4h9c13 0 14 15 2 17 16 0 15 18 0 18h-4M30 7v11m0 7v5" />
            </svg>
            <span>{name(lang).toUpperCase()}</span>
          </span>
        </Link>
        <nav aria-label={t.nav.footer}>
          <Link prefetch={false} href={`/${lang}/education`}>
            {chapters.find((c) => c.id === 'education').title[lang]}
          </Link>
          <Link prefetch={false} href={`/${lang}/about`}>
            {t.pages.about}
          </Link>
          <Link prefetch={false} href={`/${lang}/gallery`}>
            {t.pages.gallery}
          </Link>
          <Link prefetch={false} href={`/${lang}/videos`}>
            {t.pages.videos}
          </Link>
          <Link prefetch={false} href={`/${lang}/contact#press`}>
            {t.nav.press}
          </Link>
          <Link prefetch={false} href={`/${lang}/privacy`}>
            {t.pages.privacy}
          </Link>
          <Link prefetch={false} href={`/${lang}/contact`}>
            {t.pages.contact}
            <ArrowUpRight size={13} />
          </Link>
        </nav>
        <div className="footer-end">
          <small>
            © {new Date().getFullYear()} {name(lang)}
          </small>
          <MotionSwitch lang={lang} />
        </div>
      </div>
    </footer>
  );
}
