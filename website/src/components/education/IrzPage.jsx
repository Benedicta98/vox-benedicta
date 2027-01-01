import { pick, ui } from '@/i18n';
import DayPath from './DayPath';
import Doors from './Doors';
import Intro, { Section } from './Intro';
import Models from './Models';
import RepertoireMap from './RepertoireMap';
import Screens, { Shot } from './Screens';
import { Onward } from './Way';
import Workshop from './Workshop';

export default function IrzPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  const Text = ({ children }) => <p className="edu-text">{children}</p>;
  return (
    <article className="chapter ed-chapter edu">
      <Intro
        lang={lang}
        inner
        here="irz"
        eyebrow={`${w.nav.chapter.education.eyebrow} · ${t('A platform', 'The platform')}`}
        title="IRZ"
        quote={t('Egy mű – négy nézőpont.', 'One work, four perspectives.')}
        lead={t(
          'Az Integrált Repertoáralapú Zenetanulás digitális tere. Ami ezen az oldalon szól és mozog, azt bejelentkezés nélkül kipróbálhatod.',
          'The digital home of Integrated Repertoire-Based Music Learning. Everything on this page that sounds or moves can be tried without signing in.',
        )}
      />
      <div className="chapter-wrap ed-inner">
        <Section
          id="try"
          eyebrow={t('A négy nézőpont', 'The four perspectives')}
          title={t('Nyolc ütem, négy irányból', 'Eight bars from four angles')}
        >
          <Text>
            {t(
              'Válassz nézőpontot a menüetthez. A zene ugyanaz marad, csak te lépsz máshová. A hangokat a böngésződ szólaltatja meg, egyszerű orgonahangon.',
              'Choose a perspective on the minuet. The music stays the same; only where you stand changes. The sound is made by your browser, in a simple organ tone.',
            )}
          </Text>
          <Workshop lang={lang} />
        </Section>
        <Section
          id="map"
          eyebrow={t('Repertoártérkép', 'Repertoire map')}
          title={t('A műveid beszélgetnek egymással', 'Your pieces talk to each other')}
        >
          <Text>
            {t(
              'Minden virág egy mű. Arrafelé húzódik, amerről a legtöbbet dolgoztál rajta, a szirmai pedig azt mutatják, melyik oldaláról mennyire ismered már. A vonalak azokat a műveket kötik össze, amelyekben közös zenei gondolat van: amit az egyik darabban megértettél, a másikban már ismerősként vár.',
              'Every flower is a piece. It leans towards the side you have explored most, and its petals show how well you know it from each perspective. The lines link pieces that share a musical idea: what you have understood in one piece is already waiting for you in another.',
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
              'On the workbench, the score and the task sit side by side. A piece can be opened at several levels, from its harmonic outline to the original, and you stay at the same bar when you change level. You can also listen to a selected passage more slowly and on a loop.',
            )}
          </Text>
          <Shot
            name="bench"
            lang={lang}
            alt={t(
              'Az IRZ munkaasztala: a menüett kottája kijelölt ütemekkel, mellette a lépés leírása és a napló',
              'The IRZ workbench: the score of the minuet with selected bars highlighted; beside it, the description of the step and the journal',
            )}
          />
        </Section>
        <Section id="day" eyebrow={t('Adaptív gyakorlás', 'Adaptive practice')} title={t('Mennyi időd van most?', 'How much time do you have now?')}>
          <Text>
            {t(
              'A napi út az idődhöz és az erődhöz igazodik. Minden javaslatnál látszik, miért kerül eléd, és bármelyiket kicserélheted. Kimaradt nap után sem halmozódik fel semmi.',
              'Your daily path adapts to the time and energy you have. Each suggestion tells you why it is there, and you can swap any of them. Nothing piles up when you miss a day.',
            )}
          </Text>
          <DayPath lang={lang} />
          <p className="edu-small">
            {t(
              'Egyszerűsített bemutató. A platform a tanárod által összeállított szálakat, a céljaidat és a naplódat is figyelembe veszi.',
              'A simplified demo. The platform also takes into account the threads your teacher has put together, your goals and your journal.',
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
                'The listening game asks about the score you are working on. What you recognise here, you will hear at the instrument the next day too.',
              )}
            </Text>
            <ul className="ed-features edu-one">
              {t(
                ['Melyik ütem szólt?', 'Melyik részből szólt?', 'Melyik szint szólt?', 'Melyik akkord szólt?', 'Mekkora ez a hangköz?'],
                ['Which bar was it?', 'Which section was it from?', 'Which level was it?', 'Which chord was it?', 'What interval is this?'],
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
          eyebrow={t('Tanári és tanítványi nézet', 'Teacher and student views')}
          title={t('Két ember, egy közös munkaasztal', 'Two people, one shared workbench')}
        >
          <Screens lang={lang} />
        </Section>
        <Section
          id="progress"
          eyebrow={t('Fejlődéskövetés', 'Tracking progress')}
          title={t('A zenei fejlődés többféle', 'Musical growth takes many forms')}
          className="edu-split"
        >
          <div>
            <Text>
              {t(
                'A technika, a folyamatosság, a harmóniai megértés, a hallás és a rögtönzés külön látszik. Nem lesz belőlük egyetlen pontszám.',
                'Technique, fluency, harmonic understanding, listening and improvisation are shown separately. They are never added up into a single mark.',
              )}
            </Text>
            <Text>
              {t(
                'Az is látszik, honnan tudjuk: te érzed így, a tanárod hallotta, vagy a naplódból következik. Ha ketten másként halljátok, abból jó beszélgetés lehet.',
                'You can also see where each judgement comes from: your own sense of it, what your teacher has heard, or your journal. If the two of you hear it differently, that can be the start of a good conversation.',
              )}
            </Text>
            <Text>
              {t(
                'A gyakorlással töltött idő a naplódban marad, de nem számít fejlődésnek.',
                'Time spent practising stays in your journal, but it does not count as progress.',
              )}
            </Text>
          </div>
          <Shot
            name="progress"
            lang={lang}
            alt={t(
              'A fejlődés dimenziói egy műnél, külön jelölve, kitől származik a megállapítás',
              'The dimensions of progress for one piece, each labelled with whose assessment it is',
            )}
          />
        </Section>
        <p className="edu-small edu-samples">
          {t('A képernyőképek a működő alkalmazásból származnak.', 'The screenshots are taken from the live platform.')}{' '}
          {w.label.education.fictionalData}
        </p>
        <Section
          id="ways"
          eyebrow={t('Önállóan vagy mentorral', 'On your own or with a mentor')}
          title={t('Két út az IRZ-vel', 'Two ways to learn with IRZ')}
        >
          <Models lang={lang} />
        </Section>
        <Section id="enter" eyebrow={t('Belépés', 'Ways in')} title={t('Merre tovább?', 'Where next?')}>
          <Doors lang={lang} label={w.a11y.signInAndApply} />
        </Section>
        <Onward lang={lang} here="irz" />
      </div>
    </article>
  );
}
