import Link from 'next/link';
import method from '@/content/method';
import { pick } from '@/lib/site';
import Intro from './Intro';

export default function MethodPage({ lang }) {
  const t = pick(lang);
  return (
    <article className="chapter ed-chapter edu">
      <Intro
        lang={lang}
        inner
        title={t('A módszer', 'The method')}
        lead={t(
          'Így gondolkodom a zenetanulásról, és így dolgozom a tanítványaimmal. Élő módszer: a tanítás tapasztalataiból formálódik tovább.',
          'This is how I think about learning music and how I work with my students. The method is alive, and teaching keeps shaping it.',
        )}
      />
      <div className="chapter-wrap ed-inner edu-method">
        <nav className="edu-toc" aria-label={t('Tartalom', 'Contents')}>
          <p className="ed-type">{t('Tartalom', 'Contents')}</p>
          <ol>
            {method.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.title[lang]}</a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="edu-chapters">
          {method.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
              <p className="eyebrow">{String(i + 1).padStart(2, '0')}</p>
              <h2 className="section-title" id={`${s.id}-title`}>
                {s.title[lang]}
              </h2>
              <p className="ed-lede">{s.lead[lang]}</p>
              {s.quote && <blockquote>{s.quote[lang]}</blockquote>}
              {s.body[lang].map((block, n) =>
                Array.isArray(block) ? (
                  <dl key={n}>
                    {block.map(([name, text]) => (
                      <div key={name}>
                        <dt>{name}</dt>
                        <dd>{text}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p key={n}>{block}</p>
                ),
              )}
            </section>
          ))}
          <p className="edu-onward">
            <Link prefetch={false} className="gold-button" href={`/${lang}/education/irz`}>
              {t('Az IRZ kipróbálása', 'Try IRZ')} <span aria-hidden="true">→</span>
            </Link>
            <Link prefetch={false} className="outline-button" href={`/${lang}/education/learning`}>
              {t('Tanulási lehetőségek', 'Ways to learn')}
            </Link>
          </p>
        </div>
      </div>
    </article>
  );
}
