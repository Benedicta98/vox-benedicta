import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { tr, ui } from '@/i18n';

/** The two ways of learning with IRZ. The mentorship is taught online; no price is named anywhere. */
export const models = {
  mentorship: {
    name: tr('IRZ Személyes mentorprogram', 'IRZ Personal Mentorship'),
    state: 'applicationsOpen',
    text: tr(
      'Egyénre szabott, online orgonaoktatás, amelyben személyesen kísérem a tanulásodat. Egyszerre kevés tanítványt vállalok, hogy mindenkire valódi figyelem jusson.',
      'One-to-one online organ teaching in which I guide your learning personally. I take only a small number of students at a time, so that everyone receives real attention.',
    ),
  },
  self: {
    name: tr('IRZ Önálló tanulás', 'IRZ Self-Directed Learning'),
    state: 'comingLater',
    text: tr(
      'Digitálisan támogatott önálló tanulás egyéni órák nélkül. A saját műveiddel, a saját tempódban dolgozol, a platform pedig segít megtalálni a következő lépést.',
      'Digitally supported self-directed learning without one-to-one lessons. You work with your own pieces at your own pace, and the platform helps you find the next step.',
    ),
  },
};
/** Whether a way is open yet: a word of the interface. */
export const stateOf = (m, lang) => ui(lang).label.education[m.state];

export default function Models({ lang }) {
  return (
    <div className="edu-models">
      {Object.entries(models).map(([id, m]) => (
        <Link prefetch={false} href={`/${lang}/education/learning#${id}`} className="edu-model" key={id} data-glow="" data-tilt="2.5">
          <span className="ed-type">{stateOf(m, lang)}</span>
          <h3>{m.name[lang]}</h3>
          <p>{m.text[lang]}</p>
          <span className="ed-link">
            {ui(lang).action.details} <ArrowUpRight size={14} aria-hidden="true" />
          </span>
        </Link>
      ))}
    </div>
  );
}
