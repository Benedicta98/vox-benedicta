import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowUpRight } from 'lucide-react';
import AudioPlayer from '@/components/AudioPlayer';
import recordings from '@/content/recordings.json';
import Scene from '@/motion/Scene';
import Title, { Reading } from '@/motion/Title';
import { name, pick, ui } from '@/i18n';

export default function StormPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  return (
    <article className="ap-page ap-storm-page">
      {/* One sky for the whole story: the storm stays in the window and lives on while the words pass in front of it. */}
      <div className="storm-film">
        <Scene name="storm" form="sea" lift={0.1} first />
        <header className="mast mast-whole ap-mast ap-storm-mast">
          <div className="ap-frame ap-mast-copy">
            <Link href={`/${lang}/music#composition`} className="ap-backline">
              <ArrowLeft size={15} aria-hidden="true" />
              {w.nav.composition}
            </Link>
            <p className="ap-overline">{`${name(lang)} · ${w.label.project.original}`}</p>
            <Title text={w.label.music.stormTitle} />
          </div>
          <a className="storm-hint" href="#project">
            <span aria-hidden="true" />
            {w.action.scroll}
            <span className="ap-said">{': ' + w.label.project.aboutProject}</span>
            <ArrowDown size={14} aria-hidden="true" />
          </a>
        </header>
        <section className="storm-beat ap-frame" id="project" aria-labelledby="storm-about">
          <div className="storm-copy" data-parallax="-0.05">
            <p className="ap-overline">{t('Zene és kép', 'Music and image')}</p>
            <h2 id="storm-about" data-reveal="words">
              {w.label.project.aboutProject}
            </h2>
            <div className="storm-lead">
              <Reading
                text={t(
                  'Kis Benedek saját zeneszerzői projektje, amelynek központi képe egy vihar és egy tornádó születése.',
                  'An original composition project by Benedek Kis, centred on the image of a storm and the birth of a tornado.',
                )}
              />
            </div>
          </div>
        </section>
        <div className="storm-beat storm-beat-after ap-frame">
          <div className="storm-copy" data-parallax="-0.05">
            <span className="storm-rule" aria-hidden="true" />
            <p className="storm-prose" data-reveal="rise">
              {t(
                'A zenei dramaturgia és a filmzenei gondolkodás Kis Benedek alkotói érdeklődésének része. Ezekhez társul a szimfonikus hangszínek, az orgona és a kamarazene iránti vonzódása.',
                'Musical dramaturgy and music for film are part of Benedek’s approach to composition, alongside an interest in symphonic colours, the organ and chamber music.',
              )}
            </p>
          </div>
        </div>
      </div>
      <div className="ap-frame ap-body storm-body">
        <section className="ap-section storm-materials" id="materials">
          <div className="ap-split">
            <div>
              <p className="ap-overline">{t('A projekthez kapcsolódó anyagok', 'Project materials')}</p>
              <h2 data-reveal="words">{t('Felvételek és kotta', 'Recordings and score')}</h2>
            </div>
            <div>
              <p className="ap-prose">
                {t(
                  'A hangfelvétel, a videó, a kotta és a műismertető megjelenésük után itt lesz elérhető.',
                  'Audio, video, the score and programme notes will appear here once they are released.',
                )}
              </p>
              <ul className="ap-interest-list storm-kinds">
                <li>{t('Hangfelvétel', 'Audio')}</li>
                <li>{t('Videó', 'Video')}</li>
                <li>{t('Kotta', 'Score')}</li>
                <li>{t('Műismertető', 'Programme notes')}</li>
              </ul>
            </div>
          </div>
          {/* Released recordings are listed in content/recordings.json: { audio, image, duration, waveform, title: { hu, en }, description: { hu, en } } */}
          {recordings.length > 0 && (
            <div className="storm-recordings">
              {recordings.map((recording) => (
                <AudioPlayer recording={recording} lang={lang} key={recording.audio} />
              ))}
            </div>
          )}
        </section>
        <nav className="storm-onward" aria-label={t('Tovább innen', 'Where to next')}>
          <div className="storm-door" data-glow="open" data-reveal="rise">
            <p className="storm-key">{w.nav.chapter.music.eyebrow}</p>
            <h2>
              <Link href={`/${lang}/music`}>{w.pages.music}</Link>
            </h2>
            <p>{w.nav.chapter.music.subtitle}</p>
            <ArrowUpRight size={20} aria-hidden="true" />
          </div>
          <div className="storm-door" data-glow="open" data-reveal="rise">
            <p className="storm-key">{w.nav.contact}</p>
            <h2>{w.label.music.compositionEnquiries}</h2>
            <p>
              <Link href={`/${lang}/contact?topic=composition`}>{w.action.getInTouch}</Link>
            </p>
            <ArrowUpRight size={20} aria-hidden="true" />
          </div>
        </nav>
      </div>
    </article>
  );
}
