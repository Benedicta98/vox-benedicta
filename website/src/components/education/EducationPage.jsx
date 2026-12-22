import Link from 'next/link';
import method from '@/content/method';
import { pick } from '@/lib/site';
import Doors from './Doors';
import Intro, { Section } from './Intro';
import Models from './Models';
import { Rosette, order, perspectives } from './Rosette';
import { Shot } from './Screens';

const SAYS = {
  PLAY: ['Megszólaltatom, és a kezemben is megértem.', 'I bring it to sound and understand it in my hands as well.'],
  COMPOSE: ['Továbbírom a gondolatait, másként harmonizálom.', 'I continue its ideas and harmonise it in another way.'],
  IMPROVISE: ['A saját nyelvén szólalok meg, abban a pillanatban.', 'I speak in its own language, in the moment.'],
  LISTEN: ['Meghallom, miből épül fel, és merre tart.', 'I hear what it is made of and where it is going.'],
};

export default function EducationPage({ lang }) {
  const t = pick(lang);
  return (
    <article className="chapter ed-chapter edu">
      <Intro
        lang={lang}
        title={t('Oktatás és zenepedagógia', 'Teaching & music pedagogy')}
        lead={t(
          'Orgonát és zenei gondolkodást tanítok, mindig egy konkrét művön keresztül. Itt mutatom be a szemléletemet, az IRZ-módszert és a hozzá készült tanulási platformot.',
          'I teach the organ and musical thinking, always through one particular work. Here I introduce my approach, the IRZ method and the learning platform made for it.',
        )}
      />
      <div className="chapter-wrap ed-inner">
        <Doors lang={lang} label={t('Belépés és jelentkezés', 'Sign in and apply')} />
        <Section id="four" eyebrow={t('Az alapelv', 'The principle')} title={t('Egy mű – négy nézőpont', 'One work, four perspectives')}>
          <div className="edu-principle">
            <Rosette size={300} lights={[1, 0.92, 0.82, 1]} />
            <dl>
              {order.map((p) => (
                <div key={p} style={{ '--p': perspectives[p].color }}>
                  <dt>
                    {t(...perspectives[p].name)}
                    <small>{t(...perspectives[p].long)}</small>
                  </dt>
                  <dd>{t(...SAYS[p])}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>
        <Section id="method" eyebrow={t('A módszer', 'The method')} title={t('Kilenc gondolat a tanításról', 'Nine thoughts on teaching')}>
          <ol className="edu-topics">
            {method.map((s, i) => (
              <li key={s.id}>
                <Link prefetch={false} href={`/${lang}/education/method#${s.id}`}>
                  <span className="menu-number">{String(i + 1).padStart(2, '0')}</span>
                  <span>
                    <strong>{s.title[lang]}</strong>
                    {s.lead[lang]}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Section>
        <Section id="platform" eyebrow={t('A platform', 'The platform')} title={t('Az IRZ a gyakorlatban', 'IRZ in practice')} className="edu-split">
          <div>
            <p className="edu-text">
              {t(
                'A módszerhez saját alkalmazást készítettem. A tanítvány itt találja a kottáit, a mai lépéseit és a naplóját, én pedig itt követem a munkáját és válaszolok a kérdéseire.',
                'I made an application of its own for the method. Students find their scores, today’s steps and their journal here, and this is where I follow their work and answer their questions.',
              )}
            </p>
            <p className="edu-text">
              {t(
                'A bemutatóoldalon bejelentkezés nélkül is kipróbálhatod: nyolc ütemet játszhatsz, harmonizálhatsz, rögtönözhetsz hozzá, és a hallásodat is próbára teheted.',
                'You can try it on the demonstration page without signing in: play eight bars, harmonise them, improvise over them and put your ear to the test.',
              )}
            </p>
            <Link prefetch={false} className="gold-button" href={`/${lang}/education/irz`}>
              {t('Kipróbálom', 'Try it')} <span aria-hidden="true">→</span>
            </Link>
          </div>
          <Shot
            name="map"
            lang={lang}
            alt={t(
              'Az IRZ repertoártérképe: hat mű, közös zenei gondolatokkal összekötve',
              'The repertoire map in IRZ: six works joined by the musical ideas they share',
            )}
            caption={t('Valódi képernyőkép, kitalált tanítvánnyal.', 'A real screenshot with an invented student.')}
          />
        </Section>
        <Section id="learning" eyebrow={t('Tanulás', 'Learning')} title={t('Két út', 'Two ways')}>
          <Models lang={lang} />
        </Section>
      </div>
    </article>
  );
}
