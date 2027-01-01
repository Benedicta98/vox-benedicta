import Scene from '@/motion/Scene';
import Title from '@/motion/Title';
import { ui } from '@/i18n';

/** What somebody sees at an address that leads nowhere, in the language of that address (see scripts/portal.mjs). */
export default function LostPage({ lang }) {
  const t = ui(lang).lost;
  return (
    <article className="mast mast-whole lost">
      <Scene name="library" form="staff" lift={0.35} first />
      <div className="chapter-wrap">
        <p className="eyebrow">404</p>
        <Title className="chapter-title" text={t.title} />
        <p className="chapter-lead">{t.text}</p>
        <p className="lost-ways">
          <a className="gold-button" href={`/${lang}/`}>
            {t.home}
          </a>
          <a className="outline-button" href={`/${lang}/contact/`}>
            {t.contact}
          </a>
        </p>
      </div>
    </article>
  );
}
