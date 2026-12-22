import { JournalLibrary } from '@/components/Journal';
import topics from '@/content/topics.json';
import Scene from '@/motion/Scene';
import Title, { Reading } from '@/motion/Title';

export default function PhilosophyPage({ lang }) {
  const t = (hu, en) => (lang === 'hu' ? hu : en);
  return (
    <article className="chapter ed-chapter">
      <header className="mast ed-intro">
        <Scene name="library" form="vault" first />
        <div className="chapter-wrap ed-intro-content">
          <p className="eyebrow">{'04 / PHILOSOPHY'}</p>
          <Title className="chapter-title" text={t('Gondolatok és esszék', 'Thoughts & essays')} />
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
            { key: 'mind', text: t('Ember és MI', 'Human & AI') },
            { key: 'attention', text: t('Digitális figyelem', 'Digital attention') },
            { key: 'music', text: t('Alkotás és oktatás', 'Art & education') },
            { key: 'environment', text: t('Élet és környezet', 'Life & environment') },
          ]}
        />
      </div>
    </article>
  );
}
