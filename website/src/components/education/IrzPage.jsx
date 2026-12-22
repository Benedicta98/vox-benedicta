import { pick } from '@/lib/site';
import DayPath from './DayPath';
import Doors from './Doors';
import Intro, { Section } from './Intro';
import Models from './Models';
import RepertoireMap from './RepertoireMap';
import Screens, { Shot } from './Screens';
import Workshop from './Workshop';

export default function IrzPage({ lang }) {
  const t = pick(lang);
  const Text = ({ children }) => <p className="edu-text">{children}</p>;
  return (
    <article className="chapter ed-chapter edu">
      <Intro
        lang={lang}
        inner
        eyebrow={t('05 / EDUCATION · A platform', '05 / EDUCATION · The platform')}
        title="IRZ"
        quote={t('Egy mű – négy nézőpont.', 'One work, four perspectives.')}
        lead={t(
          'Az Integrált Repertoáralapú Zenetanulás digitális tere. Ami ezen az oldalon szól és mozog, azt bejelentkezés nélkül kipróbálhatod.',
          'The digital space of Integrated Repertoire-Based Music Learning. You can try everything that sounds and moves on this page without signing in.',
        )}
      />
      <div className="chapter-wrap ed-inner">
        <Section
          id="try"
          eyebrow={t('A négy nézőpont', 'The four perspectives')}
          title={t('Nyolc ütem, négy irányból', 'Eight bars from four directions')}
        >
          <Text>
            {t(
              'Válassz nézőpontot a menüetthez. A zene ugyanaz marad, csak te lépsz máshová. A hangokat a böngésződ szólaltatja meg, egyszerű orgonahangon.',
              'Choose a perspective on the minuet. The music stays the same, only your standpoint changes. Your browser produces the sound, on a simple organ tone.',
            )}
          </Text>
          <Workshop lang={lang} />
        </Section>
        <Section id="map" eyebrow={t('Repertoártérkép', 'Repertoire map')} title={t('Műveid beszélnek egymással', 'Your pieces speak to each other')}>
          <Text>
            {t(
              'Minden virág egy mű. Arra húz, amerről a legtöbbet jártál benne, a szirmai pedig azt mutatják, melyik oldaláról ismered már. A vonalak közös zenei gondolatokat kötnek össze: amit az egyik darabban megértettél, a másikban már ismerősként vár.',
              'Every flower is a piece. It leans towards the side you have explored most, and its petals show how well you know it from each perspective. The lines join shared musical ideas: what you have understood in one piece is already waiting for you in another.',
            )}
          </Text>
          <RepertoireMap lang={lang} />
        </Section>
        <Section
          id="score"
          eyebrow={t('Interaktív kottanézet', 'Interactive score view')}
          title={t('A kotta a középpontban', 'The score at the centre')}
        >
          <Text>
            {t(
              'A munkaasztalon a kotta és a feladat egymás mellett van. A mű több szinten is megnyitható, a harmóniaváztól az eredetiig, és szintváltáskor ugyanannál az ütemnél maradsz. Egy kijelölt helyet lassabban és ismételve is meghallgathatsz.',
              'On the workbench, the score and the task stand side by side. A piece can be opened at several levels, from its harmonic frame to the original, and you stay at the same bar when you change level. You can listen to a chosen place more slowly and on repeat.',
            )}
          </Text>
          <Shot
            name="bench"
            lang={lang}
            alt={t(
              'Az IRZ munkaasztala: a menüett kottája kijelölt ütemekkel, mellette a lépés leírása és a napló',
              'The IRZ workbench: the score of the minuet with bars marked, beside it the step and the journal',
            )}
          />
        </Section>
        <Section id="day" eyebrow={t('Adaptív gyakorlás', 'Adaptive practice')} title={t('Mennyi időd van most?', 'How much time do you have now?')}>
          <Text>
            {t(
              'A napi út az időhöz és az erődhöz igazodik. Minden javaslatnál látszik, miért kerül eléd, és bármelyiket kicserélheted. Kimaradt nap után sem halmozódik fel semmi.',
              'The path of the day adapts to your time and energy. Each suggestion tells you why it is there, and you can exchange any of them. Nothing piles up after a day you have missed.',
            )}
          </Text>
          <DayPath lang={lang} />
          <p className="edu-small">
            {t(
              'Egyszerűsített bemutató. A platform a tanár által összeállított szálakat, a céljaidat és a naplódat is figyelembe veszi.',
              'A simplified demonstration. The platform also takes into account the threads prepared by the teacher, your goals and your journal.',
            )}
          </p>
        </Section>
        <Section
          id="ear"
          eyebrow={t('Repertoáralapú hallásfejlesztés', 'Repertoire-based ear training')}
          title={t('A saját műveid kérdeznek', 'Your own pieces ask the questions')}
          className="edu-split"
        >
          <div>
            <Text>
              {t(
                'A hallásjáték abból a kottából kérdez, amelyen éppen dolgozol. Amit felismersz, azt másnap a hangszernél is meghallod.',
                'The listening game asks about the score you are working on, so what you learn to recognise is what you will meet again at the instrument.',
              )}
            </Text>
            <ul className="ed-features edu-one">
              {t(
                ['Melyik ütem szólt?', 'Melyik részből szólt?', 'Melyik szint szólt?', 'Melyik akkord szólt?', 'Mekkora ez a hangköz?'],
                ['Which bar was it?', 'Which part was it from?', 'Which level was it?', 'Which chord was it?', 'How large is this interval?'],
              ).map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </div>
          <Shot
            name="ear"
            lang={lang}
            alt={t('Hallásjáték az IRZ-ben a menüett kottája mellett', 'The listening game in IRZ beside the score of the minuet')}
          />
        </Section>
        <Section
          id="views"
          eyebrow={t('Tanári és tanítványi felület', 'Teacher and student interfaces')}
          title={t('Két ember, egy közös munkaasztal', 'Two people, one shared workbench')}
        >
          <Screens lang={lang} />
        </Section>
        <Section
          id="progress"
          eyebrow={t('Fejlődéskövetés', 'Progress')}
          title={t('A zenei fejlődés többféle', 'Musical growth takes many forms')}
          className="edu-split"
        >
          <div>
            <Text>
              {t(
                'A technika, a folyamatosság, a harmóniai értés, a hallás és a rögtönzés külön látszik. Nem lesz belőlük egyetlen pontszám.',
                'Technique, continuity, harmonic understanding, hearing and improvisation are shown separately. They are never added up into a single score.',
              )}
            </Text>
            <Text>
              {t(
                'Az is látszik, honnan tudjuk: te érzed így, a tanárod hallotta, vagy a naplódból következik. Ha ketten másként halljátok, abból jó beszélgetés lehet.',
                'You also see where the knowledge comes from: your own feeling, what your teacher has heard, or your journal. When the two of you hear it differently, it can become a good conversation.',
              )}
            </Text>
            <Text>
              {t(
                'A gyakorlással töltött idő a naplódban marad, de nem fejlődésnek számít.',
                'Time spent practising stays in your journal, but it does not count as progress.',
              )}
            </Text>
          </div>
          <Shot
            name="progress"
            lang={lang}
            alt={t(
              'A fejlődés dimenziói egy műnél, külön jelölve, kitől származik a megállapítás',
              'Dimensions of progress in one piece, each marked with who said it',
            )}
          />
        </Section>
        <p className="edu-small edu-samples">
          {t(
            'A képernyőképek a működő alkalmazásból származnak. A rajtuk szereplő személyek és bejegyzések kitaláltak.',
            'The screenshots come from the working application. The people and entries in them are invented.',
          )}
        </p>
        <Section id="ways" eyebrow={t('Önállóan vagy mentorral', 'On your own or with a mentor')} title={t('Két út az IRZ-vel', 'Two ways with IRZ')}>
          <Models lang={lang} />
        </Section>
        <Section id="enter" eyebrow={t('Belépés', 'Enter')} title={t('Merre tovább?', 'Where next?')}>
          <Doors lang={lang} label={t('Belépés és jelentkezés', 'Sign in and apply')} />
        </Section>
      </div>
    </article>
  );
}
