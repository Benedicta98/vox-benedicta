import Link from 'next/link';
import { pick, tr, ui } from '@/i18n';
import { doors, DoorLink } from './Doors';
import Intro from './Intro';
import { models, stateOf } from './Models';
import { spoken } from './spoken';
import { Onward } from './Way';

const more = {
  mentorship: {
    lists: [
      [
        tr('Hogyan dolgozunk?', 'How we work'),
        [
          tr('Online találkozunk, élő órákon.', 'We meet online, in live lessons.'),
          tr('A műveket közösen választjuk ki, a céljaidhoz igazítva.', 'We choose the pieces together, to suit your goals.'),
          tr(
            'Két óra között az IRZ-ben kísérem a munkádat, és ott válaszolok a kérdéseidre, felvételeidre.',
            'Between lessons I follow your work in IRZ and reply there to your questions and recordings.',
          ),
          tr(
            'Az előadás mellett a rögtönzés, a zeneszerzés és a hallásfejlesztés is a tanulás része.',
            'Improvisation, composition and ear training are part of the learning too, alongside performance.',
          ),
        ],
      ],
      [
        tr('A saját digitális tered', 'Your own digital space'),
        [
          tr('Személyes repertoártérkép és kottatár', 'A personal repertoire map and score library'),
          tr('Hozzád igazított lépések, több nehézségi szinten', 'Steps tailored to you, at several levels of difficulty'),
          tr('Privát napló: te döntöd el, mit látok belőle', 'A private journal: you decide what I can see'),
          tr('Az adataidat bármikor letöltheted', 'You can download your data at any time'),
        ],
      ],
      [
        tr('Mire lesz szükséged?', 'What you will need'),
        [
          tr(
            'Hangszerre, amelyen gyakorolni tudsz. Ha nincs a közeledben orgona, írd meg a jelentkezésben, min játszol.',
            'An instrument to practise on. If there is no organ near you, tell me in your application what you play on.',
          ),
          tr(
            'Kamerás telefonra, tabletre vagy számítógépre és internetkapcsolatra.',
            'A phone, tablet or computer with a camera, and an internet connection.',
          ),
        ],
      ],
    ],
    note: tr(
      'A jelentkezés nem kötelez semmire. Minden jelentkezést magam olvasok el, és e-mailben válaszolok rá; az időbeosztást, a feltételeket és a díjat ezután beszéljük meg.',
      'Applying does not commit you to anything. I read every application myself and reply by email; we then discuss the schedule, the terms and the fee.',
    ),
  },
  self: {
    lists: [
      [
        tr('Kinek szól?', 'Who it is for'),
        [
          tr('Annak, aki szívesen tanul a saját tempójában.', 'Those who like to learn at their own pace.'),
          tr(
            'Annak, aki már játszik, és mélyebben szeretné érteni a műveit.',
            'Those who already play and would like to understand their pieces more deeply.',
          ),
        ],
      ],
      [
        tr('Miben segít a platform?', 'How the platform helps'),
        [
          tr(
            'Kottanézet, szintek, repertoártérkép és hallásjáték a saját műveidhez',
            'A score view, levels, a repertoire map and a listening game for your own pieces',
          ),
          tr(
            'Az idődhöz igazodó javaslatok, amelyeket bármikor szabadon kicserélhetsz',
            'Suggestions to fit the time you have, always yours to swap',
          ),
          tr(
            'Választható segítség a mesterséges intelligenciától; a platform nélküle is teljes értékű',
            'Optional help from artificial intelligence; everything works without it as well',
          ),
        ],
      ],
    ],
    note: tr(
      'Ez a szolgáltatás még nem indult el, és egyéni órákat nem tartalmaz. Az indulásáról ezen az oldalon adok hírt.',
      'This service has not launched yet, and it does not include one-to-one lessons. I will announce its launch on this page.',
    ),
  },
};

export default function LearningPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  const [open, , invitation, apply] = doors(lang);
  return (
    <article className="chapter ed-chapter edu">
      <Intro
        lang={lang}
        inner
        here="learning"
        title={w.nav.education.learning}
        lead={t(
          'A módszer és a platform mindkét úton ugyanaz. A különbség az, hogy velem együtt dolgozol-e, vagy önállóan haladsz.',
          'The method and the platform are the same on both paths. What differs is whether you work with me one-to-one or make your own way.',
        )}
      />
      <div className="chapter-wrap ed-inner">
        {Object.entries(models).map(([id, m]) => (
          <section className="edu-offer" id={id} key={id} aria-labelledby={`${id}-title`}>
            <div className="edu-offer-head">
              <p className="ed-type">{stateOf(m, lang)}</p>
              <h2 className="section-title" id={`${id}-title`} data-reveal="words">
                {spoken(m.name[lang])}
              </h2>
              <p className="ed-lede">{m.text[lang]}</p>
              <p className="edu-text">{more[id].note[lang]}</p>
              {id === 'mentorship' ? (
                <p className="edu-onward">
                  <DoorLink door={apply} className="gold-button">
                    {apply.name} <span aria-hidden="true">→</span>
                  </DoorLink>
                  <DoorLink door={invitation} className="outline-button">
                    {invitation.name}
                  </DoorLink>
                </p>
              ) : (
                <p className="edu-onward">
                  <Link prefetch={false} className="outline-button" href={`/${lang}/education/irz`}>
                    {w.action.tryIrzMeanwhile}
                  </Link>
                </p>
              )}
            </div>
            <div className="edu-offer-lists">
              {more[id].lists.map(([name, items]) => (
                <div key={name.hu} data-rise="">
                  <h3>{name[lang]}</h3>
                  <ul>
                    {items.map((x) => (
                      <li key={x.hu}>{x[lang]}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
        <p className="edu-text">
          {t('Már a tanítványom vagy? ', 'Already a student of mine? ')}
          <DoorLink door={open} className="ed-link">
            {open.name}
          </DoorLink>
        </p>
        <Onward lang={lang} here="learning" />
      </div>
    </article>
  );
}
