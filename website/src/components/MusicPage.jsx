import Link from 'next/link';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import PhotoStrip from '@/components/PhotoStrip';
import Repertoire from '@/components/Repertoire';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

export default function MusicPage({ lang }) {
  const t = (hu, en) => (lang === 'hu' ? hu : en);
  return (
    <article className="ap-page">
      <header className="mast ap-mast">
        <Scene name="desk" form="overtones" lift={0.14} first />
        <div className="ap-frame ap-mast-copy">
          <p className="ap-overline">
            {'01 '}
            <span>{'/'}</span>
            {' Music'}
          </p>
          <Title text={t('Zenei világ', 'The music')} />
          <p>{t('Orgonaművészet, zeneszerzés és filmzene.', 'Organ performance, composition and music for film.')}</p>
          <div className="ap-music-links">
            <a className="ap-text-link" href="#repertoire">
              {t('Orgonarepertoár', 'Organ repertoire')} <ArrowDown size={16} aria-hidden="true" />
            </a>
            <a className="ap-text-link" href="#composition">
              {t('Zeneszerzés', 'Composition')} <ArrowDown size={16} aria-hidden="true" />
            </a>
            <Link className="ap-text-link" href={`/${lang}/videos`}>
              {t('Videótár', 'Video library')} <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>
      <div className="ap-frame ap-body">
        <section className="ap-section ap-split">
          <div>
            <p className="ap-overline">{t('Előadóművészet', 'Performance')}</p>
            <h2>{t('Az orgona mellett', 'At the organ')}</h2>
            <p className="ap-prose">
              {t(
                'Kis Benedek budapesti orgonista és zeneszerző. Zenészként a szólójátékot, az egyházzenei szolgálatot és az együttes muzsikálást egyaránt gyakorolja.',
                'Kis Benedek is a Budapest-based organist and composer. His musical practice brings together solo organ playing, church music and work in ensembles.',
              )}
            </p>
            <Link className="ap-text-link" href={`/${lang}/concerts`}>
              {t('Koncertek és tervek', 'Concerts and plans')} <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
          <div className="ap-accordions">
            <details>
              <summary>
                {t('Szólóorgona', 'Solo organ')}
                <span aria-hidden="true" />
              </summary>
              <p>
                {t(
                  'Kis Benedek orgonatanulmányait és művészi fejlődését Pálúr János kísérte. Műjegyzékében Bach fúgái mellett francia orgonaművek és Kodály Epigrammái is szerepelnek.',
                  'János Pálúr guided Benedek’s organ studies and artistic development. His organ catalogue includes Bach fugues, French organ works and the Epigrams by Zoltán Kodály.',
                )}
              </p>
            </details>
            <details>
              <summary>
                {t('Egyházzene', 'Church music')}
                <span aria-hidden="true" />
              </summary>
              <p>
                {t(
                  '2019 óta a csepeli református templom orgonistája és kántora. A gyülekezeti ének kísérete és a liturgikus szolgálat több éve része zenészi munkájának.',
                  'Since 2019 Benedek has served as organist and cantor at the Reformed church in Csepel. Accompanying congregational singing and playing for worship are part of his regular musical work.',
                )}
              </p>
            </details>
            <details>
              <summary>
                {t('Kamarazene és kórus', 'Chamber and choral music')}
                <span aria-hidden="true" />
              </summary>
              <p>
                {t(
                  'A szólójáték mellett kamarazenei együttműködésekben szerzett tapasztalatot. A közös muzsikálás másik fontos közege számára a kóruszene.',
                  'Alongside solo playing, Benedek has experience in chamber collaborations. Choral music is another part of his work in ensembles.',
                )}
              </p>
            </details>
            <details>
              <summary>
                {t('Szakmai kapcsolatok', 'Professional exchange')}
                <span aria-hidden="true" />
              </summary>
              <p>
                {t(
                  '2025. november 3–6. között szakmai látogatáson vett részt New Yorkban. A The Juilliard Schoolban egyéni orgonaórán dolgozott Paul Jacobsszal.',
                  'During a professional visit to New York on 3–6 November 2025, Benedek took an individual organ lesson with Paul Jacobs at The Juilliard School.',
                )}
              </p>
            </details>
          </div>
        </section>
      </div>
      <PhotoStrip lang={lang} placement="music" />
      <div className="ap-frame ap-body">
        <Repertoire lang={lang} />
      </div>
      <section className="ap-composition-section" id="composition">
        <div className="ap-frame">
          <p className="ap-overline">{t('Zeneszerzés', 'Composition')}</p>
          <h2>{t('Zene és történet', 'Music and story')}</h2>
          <p className="ap-prose">
            {t(
              'Az orgona és a zenekar hangszínei, a kamarazene intimitása és a filmzenei történetmesélés egyaránt foglalkoztatják Kis Benedeket. Zeneszerzői érdeklődésében a hagyományos technikák mellett a kortárs alkotói eszközöknek is helyük van.',
              'Benedek’s compositional interests range from the colours of the organ and orchestra to the intimacy of chamber music and the narrative possibilities of film scoring. Traditional techniques sit alongside contemporary tools in his approach to composition.',
            )}
          </p>
          <ul className="ap-interest-list">
            <li>{t('Orgonazene', 'Organ music')}</li>
            <li>{t('Szimfonikus zene', 'Symphonic music')}</li>
            <li>{t('Filmzene', 'Film music')}</li>
            <li>{t('Kamarazene', 'Chamber music')}</li>
            <li>{t('Zenei dramaturgia', 'Musical dramaturgy')}</li>
            <li>{t('Ellenpont és fúga', 'Counterpoint and fugue')}</li>
            <li>{t('Műfajközi kísérletek', 'Cross-genre experiments')}</li>
            <li>{t('MI-vel támogatott zeneszerzés', 'AI-assisted composition')}</li>
          </ul>
        </div>
        <div className="chapter-scene ap-storm-scene">
          <Scene name="storm" form="sea" lift={0.05} />
          <Link href={`/${lang}/music/vihar-es-tornado-szuletese`} className="ap-storm-feature ap-frame">
            <div>
              <p className="ap-overline">{t('Kiemelt saját projekt', 'Featured original project')}</p>
              <h3>{t('Vihar és tornádó születése', 'The Storm and the Birth of a Tornado')}</h3>
              <span className="ap-text-link">
                {t('A projekthez', 'Explore the project')} <ArrowUpRight size={18} aria-hidden="true" />
              </span>
            </div>
          </Link>
        </div>
      </section>
      <div className="ap-frame ap-body">
        <section className="ap-section ap-callout">
          <div>
            <p className="ap-overline">{t('Közös alkotás', 'Collaboration')}</p>
            <h2>{t('Zeneszerzői felkérések', 'Composition enquiries')}</h2>
            <p className="ap-prose">
              {t(
                'Zeneszerzői megbízások, filmzenei projektek és műfajközi együttműködések.',
                'Composition commissions, film scores and collaborations across disciplines.',
              )}
            </p>
          </div>
          <Link className="ap-text-link" href={`/${lang}/contact?topic=composition`}>
            {t('Kapcsolatfelvétel', 'Get in touch')} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </article>
  );
}
