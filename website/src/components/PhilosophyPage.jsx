import IdeaMap from '@/components/IdeaMap';
import { layIdeas } from '@/components/ideaMapLayout';
import { JournalLibrary } from '@/components/Journal';
import topics from '@/content/topics.json';
import { pick, ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title, { Reading } from '@/motion/Title';

export default function PhilosophyPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  return (
    <article className="chapter ed-chapter">
      <header className="mast ed-intro">
        <Scene name="library" form="vault" first />
        <div className="chapter-wrap ed-intro-content">
          <p className="eyebrow">{w.nav.chapter.philosophy.eyebrow}</p>
          <Title className="chapter-title" text={w.pages.philosophy} />
          <p className="chapter-lead">
            {t(
              'Emberi mozgástér a zene, a technológia és az oktatás találkozásánál.',
              'Human agency at the intersection of music, technology and education.',
            )}
          </p>
        </div>
      </header>
      <div className="chapter-wrap ed-inner">
        <blockquote className="ed-main-quote">
          <Reading
            text={t(
              '„A technológiai fejlődés valódi sikere nem az, hogy az ember mennyivel többet képes dolgozni, hanem az, hogy mennyivel szabadabban képes élni.”',
              '“The true success of technological progress lies not in how much more people can work, but in how much more freely they can live.”',
            )}
          />
        </blockquote>
        {/* The map is worked out here, while the page is built: the browser gets the places of the stars, not the sums. */}
        <IdeaMap
          lang={lang}
          base={`/${lang}/philosophy`}
          map={layIdeas(
            topics,
            topics.map((topic) => topic.title[lang]),
            topics.map((topic) => topic.theme[lang]),
          )}
          items={topics.map((topic) => ({
            title: topic.title[lang],
            theme: topic.theme[lang],
            lead: topic.lead[lang],
            body: topic.body[lang],
          }))}
        />
        <JournalLibrary
          lang={lang}
          rows={topics.map((topic) => ({
            slug: topic.slug,
            format: 'topic',
            title: topic.title[lang],
            lead: topic.lead[lang],
            searchText: topic.body[lang],
            topic: topic.topic,
            type: topic.theme[lang],
          }))}
          topics={[
            { key: 'mind', text: w.label.theme.humansAndAi },
            { key: 'attention', text: w.label.theme.digitalAttention },
            { key: 'music', text: w.label.theme.creativeWorkAndEducation },
            { key: 'environment', text: w.label.theme.lifeAndEnvironment },
          ]}
        />
      </div>
    </article>
  );
}
