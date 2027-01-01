import Link from 'next/link';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import AudioPlayer from '@/components/AudioPlayer';
import recordings from '@/content/recordings.json';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';
import { name, pick, ui } from '@/i18n';

export default function StormPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  return (
    <article className="ap-page ap-storm-page">
      <header className="mast mast-whole ap-mast ap-storm-mast">
        <Scene name="storm" form="sea" lift={0.1} first />
        <div className="ap-frame ap-mast-copy">
          <Link href={`/${lang}/music#composition`} className="ap-backline">
            <ArrowLeft size={15} aria-hidden="true" />
            {w.nav.composition}
          </Link>
          <p className="ap-overline">{`${name(lang)} · ${t('Saját projekt', 'Original project')}`}</p>
          <Title text={t('Vihar és tornádó születése', 'The Storm and the Birth of a Tornado')} />
        </div>
      </header>
      <div className="ap-frame ap-body">
        <section className="ap-section ap-split">
          <div>
            <p className="ap-overline">{t('Zene és kép', 'Music and image')}</p>
            <h2>{w.label.project.aboutProject}</h2>
          </div>
          <div>
            <p className="ap-storm-lead">
              {t(
                'Kis Benedek saját zeneszerzői projektje, amelynek központi képe egy vihar és egy tornádó születése.',
                'An original composition project by Benedek Kis, centred on the image of a storm and the birth of a tornado.',
              )}
            </p>
            <p className="ap-prose">
              {t(
                'A zenei dramaturgia és a filmzenei gondolkodás Kis Benedek alkotói érdeklődésének része. Ezekhez társul a szimfonikus hangszínek, az orgona és a kamarazene iránti vonzódása.',
                'Musical dramaturgy and music for film are part of Benedek’s approach to composition, alongside an interest in symphonic colours, the organ and chamber music.',
              )}
            </p>
          </div>
        </section>
        <section className="ap-section">
          <p className="ap-overline">{t('A projekthez kapcsolódó anyagok', 'Project materials')}</p>
          <h2>{t('Felvételek és kotta', 'Recordings and score')}</h2>
          <p className="ap-prose">
            {t(
              'A hangfelvétel, a videó, a kotta és a műismertető megjelenésük után itt lesz elérhető.',
              'Audio, video, the score and programme notes will appear here once they are released.',
            )}
          </p>
          {/* Released recordings are listed in content/recordings.json: { audio, image, duration, waveform, title: { hu, en }, description: { hu, en } } */}
          {recordings.map((recording) => (
            <AudioPlayer recording={recording} lang={lang} key={recording.audio} />
          ))}
        </section>
        <section className="ap-section ap-callout">
          <div>
            <p className="ap-overline">{w.nav.contact}</p>
            <h2>{t('Zeneszerzői felkérések', 'Composition enquiries')}</h2>
          </div>
          <Link className="ap-text-link" href={`/${lang}/contact?topic=composition`}>
            {w.action.getInTouch} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </article>
  );
}
