import method from '@/content/method';
import { pick, ui } from '@/i18n';
import Contents from './Contents';
import Intro from './Intro';
import { spoken } from './spoken';
import { Onward } from './Way';

export default function MethodPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  return (
    <article className="chapter ed-chapter edu">
      <Intro
        lang={lang}
        inner
        here="method"
        title={t('A módszer', 'The method')}
        lead={t(
          'Így gondolkodom a zenetanulásról, és így dolgozom a tanítványaimmal. Élő módszer: a tanítás tapasztalataiból formálódik tovább.',
          'This is how I think about learning music and how I work with my students. It is a living method: the experience of teaching keeps shaping it.',
        )}
      />
      <div className="chapter-wrap ed-inner edu-method">
        <Contents label={w.nav.education.contents} items={method.map((s) => ({ id: s.id, title: s.title[lang] }))} />
        <div className="edu-chapters">
          {method.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`}>
              <p className="eyebrow">{String(i + 1).padStart(2, '0')}</p>
              <h2 className="section-title" id={`${s.id}-title`} data-reveal="words">
                {spoken(s.title[lang])}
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
        </div>
      </div>
      <div className="chapter-wrap edu-after">
        <Onward lang={lang} here="method" />
      </div>
    </article>
  );
}
