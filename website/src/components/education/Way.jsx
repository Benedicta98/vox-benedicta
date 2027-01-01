import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { pick, tr, ui } from '@/i18n';
import { models } from './Models';

/**
 * The five pages of the chapter in the order they are meant to be read: what the teaching is about, how it thinks,
 * what it looks like in practice, how to take part, and the form. Every page shows the way (Rail) and ends with the
 * next step (Onward). What a stop says about itself is a heading or a name the chapter already has.
 */
const STOPS = [
  { id: 'overview', path: '', name: tr('Áttekintés', 'Overview'), says: (w) => w.pages.education },
  { id: 'method', path: '/method', name: (w) => w.nav.education.method, says: () => tr('Kilenc gondolat a tanításról', 'Nine thoughts on teaching') },
  { id: 'irz', path: '/irz', name: (w) => w.nav.education.platform, says: () => tr('Nyolc ütem, négy irányból', 'Eight bars from four angles') },
  {
    id: 'learning',
    path: '/learning',
    name: (w) => w.nav.education.learning,
    says: () => tr(`${models.mentorship.name.hu} · ${models.self.name.hu}`, `${models.mentorship.name.en} · ${models.self.name.en}`),
  },
  { id: 'apply', path: '/apply', name: tr('Jelentkezés', 'Apply'), says: () => models.mentorship.name },
];
const word = (v, w, lang) => {
  const said = typeof v === 'function' ? v(w) : v;
  return typeof said === 'string' ? said : said[lang];
};
export const stops = (lang) => {
  const w = ui(lang);
  return STOPS.map((s, i) => ({
    id: s.id,
    n: String(i + 1).padStart(2, '0'),
    href: `/${lang}/education${s.path}`,
    name: word(s.name, w, lang),
    says: word(s.says, w, lang),
  }));
};
const LABEL = tr('A fejezet oldalai', 'Pages of this chapter');

/** Where this page stands among the five. */
export function Rail({ lang, here }) {
  return (
    <nav className="edu-rail" aria-label={LABEL[lang]}>
      <ol>
        {stops(lang).map((s) => (
          <li key={s.id}>
            <Link prefetch={false} href={s.href} aria-current={s.id === here ? 'page' : undefined}>
              <span className="menu-number" aria-hidden="true">
                {s.n}
              </span>
              {s.name}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The end of a page: the next one, large; under it the one before and, for whoever reads ahead, the one after next. */
export function Onward({ lang, here }) {
  const t = pick(lang);
  const all = stops(lang);
  const i = all.findIndex((s) => s.id === here);
  const before = all[i - 1];
  const next = all[i + 1];
  const after = all[i + 2];
  return (
    <nav className="edu-onward-way" aria-label={t('Tovább a fejezetben', 'Onward in this chapter')}>
      {next && (
        <Link prefetch={false} href={next.href} className="edu-next-page" data-glow="" data-reveal="">
          <span className="ed-type">
            {t('Következő', 'Next')} · {next.n} / {String(all.length).padStart(2, '0')}
          </span>
          <strong>{next.name}</strong>
          <span className="edu-next-says">{next.says}</span>
          <span className="edu-next-arrow" aria-hidden="true">
            <ArrowRight size={22} strokeWidth={1.3} />
          </span>
        </Link>
      )}
      <div className="edu-other-pages">
        {before && (
          <Link prefetch={false} href={before.href} className="edu-other-page">
            <ArrowLeft size={15} strokeWidth={1.4} aria-hidden="true" />
            <span>
              <small>{t('Előző', 'Previous')}</small>
              {before.name}
            </span>
          </Link>
        )}
        {after && (
          <Link prefetch={false} href={after.href} className="edu-other-page later">
            <span>
              <small>{t('Utána', 'After that')}</small>
              {after.name}
            </span>
            <ArrowRight size={15} strokeWidth={1.4} aria-hidden="true" />
          </Link>
        )}
      </div>
    </nav>
  );
}
