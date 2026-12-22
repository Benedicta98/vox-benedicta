import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { pick } from '@/lib/site';
import { MotionSwitch } from '@/motion/Motion';
import Scene from '@/motion/Scene';

export default function SiteFooter({ lang }) {
  const t = pick(lang);
  return (
    <footer className="site-footer">
      <Scene form="unison" lift={0.1} glow={0.9} />
      <div className="site-width footer-inner">
        <Link
          prefetch={false}
          href={`/${lang}`}
          className="brand-link"
          aria-label={t('Kis Benedek – vissza a kezdőlapra', 'Kis Benedek – back to home')}
        >
          <span className="identity" aria-hidden="true">
            <svg className="monogram" viewBox="0 0 52 43" fill="none">
              <path d="M4 3h12M9 3v36M4 39h12M9 25 31 3m-7 0h12M16 19l17 20m-7 0h13" />
              <path d="M26 4h9c13 0 14 15 2 17 16 0 15 18 0 18h-4M30 7v11m0 7v5" />
            </svg>
            <span>KIS BENEDEK</span>
          </span>
        </Link>
        <nav aria-label={t('Lábléc', 'Footer')}>
          <Link prefetch={false} href={`/${lang}/education`}>
            {t('Oktatás', 'Education')}
          </Link>
          <Link prefetch={false} href={`/${lang}/about`}>
            {t('Bemutatkozás', 'About')}
          </Link>
          <Link prefetch={false} href={`/${lang}/gallery`}>
            {t('Fotógaléria', 'Photo gallery')}
          </Link>
          <Link prefetch={false} href={`/${lang}/videos`}>
            {t('Videótár', 'Video library')}
          </Link>
          <Link prefetch={false} href={`/${lang}/contact#press`}>
            {t('Sajtó', 'Press')}
          </Link>
          <Link prefetch={false} href={`/${lang}/privacy`}>
            {t('Adatkezelés', 'Privacy')}
          </Link>
          <Link prefetch={false} href={`/${lang}/contact`}>
            {t('Kapcsolat', 'Contact')}
            <ArrowUpRight size={13} />
          </Link>
        </nav>
        <div className="footer-end">
          <small>© {new Date().getFullYear()} Kis Benedek</small>
          <MotionSwitch lang={lang} />
        </div>
      </div>
    </footer>
  );
}
