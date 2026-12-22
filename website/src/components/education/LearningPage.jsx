import Link from 'next/link';
import { pick } from '@/lib/site';
import { doors, DoorLink } from './Doors';
import Intro from './Intro';
import { models } from './Models';

const more = {
  mentorship: {
    lists: [
      [
        ['Hogyan dolgozunk?', 'How we work'],
        [
          ['Online találkozunk, élő órákon.', 'We meet online, in live lessons.'],
          ['A műveket közösen választjuk ki, a céljaidhoz.', 'We choose the pieces together, to suit your aims.'],
          [
            'Két óra között az IRZ-ben kísérem a munkádat, és ott válaszolok a kérdéseidre, felvételeidre.',
            'Between lessons I follow your work in IRZ and reply there to your questions and recordings.',
          ],
          [
            'Az előadás mellett a rögtönzés, a zeneszerzés és a hallás is a tanulás része.',
            'Alongside performance, improvisation, composition and hearing are part of the learning.',
          ],
        ],
      ],
      [
        ['A saját digitális tered', 'Your own digital space'],
        [
          ['Személyes repertoártérkép és kottatár', 'A personal repertoire map and score library'],
          ['Hozzád igazított lépések, több nehézségi szinten', 'Steps adapted to you, at several levels'],
          ['Privát napló: te döntöd el, mit látok belőle', 'A private journal: you decide what I can see'],
          ['Az adataidat bármikor letöltheted', 'Your data can be downloaded at any time'],
        ],
      ],
      [
        ['Mire lesz szükséged?', 'What you will need'],
        [
          [
            'Hangszerre, amelyen gyakorolni tudsz. Ha nincs a közeledben orgona, írd meg a jelentkezésben, min játszol.',
            'An instrument to practise on. If there is no organ near you, tell me in your application what you play.',
          ],
          [
            'Kamerás telefonra, tabletre vagy számítógépre és internetkapcsolatra.',
            'A phone, tablet or computer with a camera, and an internet connection.',
          ],
        ],
      ],
    ],
    note: [
      'A jelentkezés nem kötelez semmire. Elolvasom, és személyesen válaszolok; a menetrendet, a feltételeket és a díjazást ezután beszéljük meg.',
      'Applying does not commit you to anything. I read every application and reply personally; we then discuss the schedule, the terms and the fee.',
    ],
  },
  self: {
    lists: [
      [
        ['Kinek szól?', 'Who it is for'],
        [
          ['Annak, aki szívesen tanul a saját tempójában.', 'Those who like to learn at their own pace.'],
          [
            'Annak, aki már játszik, és mélyebben szeretné érteni a műveit.',
            'Those who already play and would like to understand their pieces more deeply.',
          ],
        ],
      ],
      [
        ['Miben segít a platform?', 'How the platform helps'],
        [
          [
            'Kottanézet, szintek, repertoártérkép és hallásjáték a saját műveidhez',
            'Score view, levels, repertoire map and listening game for your own pieces',
          ],
          ['Javaslatok a rendelkezésre álló időhöz, mindig szabadon cserélhetően', 'Suggestions for the time you have, always yours to exchange'],
          [
            'Választható mesterségesintelligencia-segítség; nélküle is teljes értékűen használható',
            'Optional help from artificial intelligence; everything works without it as well',
          ],
        ],
      ],
    ],
    note: [
      'Ez a szolgáltatás még nem indult el, és személyes órákat nem tartalmaz. Az indulásáról ezen az oldalon adok hírt.',
      'This service has not started yet, and it does not include personal lessons. I will announce its start on this page.',
    ],
  },
};

export default function LearningPage({ lang }) {
  const t = pick(lang);
  const [open, , invitation, apply] = doors(lang);
  return (
    <article className="chapter ed-chapter edu">
      <Intro
        lang={lang}
        inner
        title={t('Tanulási lehetőségek', 'Ways to learn')}
        lead={t(
          'A módszer és a platform mindkét úton ugyanaz. A különbség az, hogy velem dolgozol-e személyesen, vagy önállóan haladsz.',
          'The method and the platform are the same on both paths. What differs is whether you work with me in person or make your own way.',
        )}
      />
      <div className="chapter-wrap ed-inner">
        {Object.entries(models).map(([id, m]) => (
          <section className="edu-offer" id={id} key={id} aria-labelledby={`${id}-title`}>
            <div className="edu-offer-head">
              <p className="ed-type">{t(...m.state)}</p>
              <h2 className="section-title" id={`${id}-title`}>
                {t(...m.name)}
              </h2>
              <p className="ed-lede">{t(...m.text)}</p>
              <p className="edu-text">{t(...more[id].note)}</p>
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
                    {t('Addig is: az IRZ kipróbálása', 'In the meantime: try IRZ')}
                  </Link>
                </p>
              )}
            </div>
            <div className="edu-offer-lists">
              {more[id].lists.map(([name, items]) => (
                <div key={name[0]}>
                  <h3>{t(...name)}</h3>
                  <ul>
                    {items.map((x) => (
                      <li key={x[0]}>{t(...x)}</li>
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
      </div>
    </article>
  );
}
