import Link from 'next/link';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import MusicAnchor from '@/components/MusicAnchor';
import PhotoStrip from '@/components/PhotoStrip';
import Repertoire from '@/components/Repertoire';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';
import { pick, ui } from '@/i18n';

export default function MusicPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  return (
    <article className="ap-page">
      <MusicAnchor />
      <header className="mast ap-mast">
        <Scene name="desk" form="overtones" lift={0.14} first />
        <div className="ap-frame ap-mast-copy">
          <p className="ap-overline">
            {'01 '}
            <span>{'/'}</span>
            {' ' + w.nav.chapter.music.title}
          </p>
          <Title text={w.pages.music} />
          <p>{t('Orgonaművészet, zeneszerzés és filmzene.', 'Organ performance, composition and music for film.')}</p>
          <div className="ap-music-links">
            <a className="ap-text-link" href="#repertoire">
              {w.label.repertoire.heading} <ArrowDown size={16} aria-hidden="true" />
            </a>
            <a className="ap-text-link" href="#composition">
              {w.nav.composition} <ArrowDown size={16} aria-hidden="true" />
            </a>
            <Link className="ap-text-link" href={`/${lang}/videos`}>
              {w.nav.videos} <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>
      <div className="ap-frame ap-body">
        <section className="ap-section ap-split">
          <div>
            <p className="ap-overline">{t('Előadóművészet', 'Performance')}</p>
            <h2 data-reveal="words">{t('Az orgonánál', 'At the organ')}</h2>
            <p className="ap-prose">
              {t(
                'Kis Benedek budapesti orgonista és zeneszerző. Zenészi munkájában a szólójáték, az egyházzenei szolgálat és a közös muzsikálás egyaránt jelen van.',
                'Benedek Kis is a Budapest-based organist and composer. His work as a musician brings together solo organ playing, church music and ensemble playing.',
              )}
            </p>
            <Link className="ap-text-link" href={`/${lang}/concerts`}>
              {t('Koncertek és tervek', 'Concerts and future plans')} <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
          <div className="ap-accordions">
            <details data-glow="open">
              <summary>
                {t('Szólóorgona', 'Solo organ')}
                <span aria-hidden="true" />
              </summary>
              <p>
                {t(
                  'Kis Benedek orgonatanulmányait és művészi fejlődését Pálúr János mentorként kísérte. Repertoárján Bach fúgái mellett francia orgonaművek és Kodály Epigrammái is szerepelnek.',
                  'Benedek pursued his organ studies and artistic development under the guidance of János Pálúr. His repertoire includes Bach fugues, French organ works and Kodály’s Epigrams.',
                )}
              </p>
            </details>
            <details data-glow="open">
              <summary>
                {t('Egyházzene', 'Church music')}
                <span aria-hidden="true" />
              </summary>
              <p>
                {t(
                  '2019 óta a csepeli református templom orgonistája és kántora. A gyülekezeti ének kísérete és a liturgikus szolgálat több éve része zenészi munkájának.',
                  'Since 2019 Benedek has served as organist and cantor at Csepel Reformed Church. Accompanying congregational singing and playing for services have been part of his work as a musician for several years.',
                )}
              </p>
            </details>
            <details data-glow="open">
              <summary>
                {t('Kamarazene és kórus', 'Chamber and choral music')}
                <span aria-hidden="true" />
              </summary>
              <p>
                {t(
                  'A szólójáték mellett kamarazenei együttműködésekben szerzett tapasztalatot. A közös muzsikálás másik fontos közege számára a kóruszene.',
                  'Alongside his solo playing, Benedek has gained experience as a chamber musician. Choral music is another important setting in which he makes music with others.',
                )}
              </p>
            </details>
            <details data-glow="open">
              <summary>
                {t('Szakmai kapcsolatok', 'Professional connections')}
                <span aria-hidden="true" />
              </summary>
              <p>
                {t(
                  '2025. november 3. és 6. között szakmai látogatáson járt New Yorkban. A Juilliard Schoolban egyéni orgonaórán vett részt Paul Jacobsnál.',
                  'During a professional visit to New York (3–6 November 2025), Benedek had a one-to-one organ lesson with Paul Jacobs at The Juilliard School.',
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
          <p className="ap-overline">{w.nav.composition}</p>
          <h2 data-reveal="words">{t('Zene és történet', 'Music and storytelling')}</h2>
          <p className="ap-prose">
            {t(
              'Az orgona és a zenekar hangszínei, a kamarazene intimitása és a filmzenei történetmesélés egyaránt foglalkoztatják Kis Benedeket. Zeneszerzői gondolkodásában a hagyományos technikák mellett a kortárs alkotói eszközöknek is helyük van.',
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
            <div data-parallax="-0.06">
              <p className="ap-overline">{t('Kiemelt saját projekt', 'Featured original project')}</p>
              <h3>{t('Vihar és tornádó születése', 'The Storm and the Birth of a Tornado')}</h3>
              <span className="ap-text-link">
                {w.action.exploreProject} <ArrowUpRight size={18} aria-hidden="true" />
              </span>
            </div>
          </Link>
        </div>
      </section>
      <div className="ap-frame ap-body">
        <section className="ap-section ap-callout">
          <div>
            <p className="ap-overline">{t('Közös alkotás', 'Collaboration')}</p>
            <h2 data-reveal="words">{t('Zeneszerzői felkérések', 'Composition enquiries')}</h2>
            <p className="ap-prose">
              {t(
                'Zeneszerzői megbízások, filmzenei projektek és műfajközi együttműködések.',
                'Commissions for new works, film scores and cross-genre collaborations.',
              )}
            </p>
          </div>
          <Link className="ap-text-link" href={`/${lang}/contact?topic=composition`}>
            {w.action.getInTouch} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </article>
  );
}
