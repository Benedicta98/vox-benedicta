import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { pick } from '@/lib/site';

export const models = {
  mentorship: {
    name: ['IRZ Személyes mentorprogram', 'IRZ Personal Mentorship'],
    state: ['Jelentkezés nyitva', 'Applications open'],
    text: [
      'Egyénre szabott, online orgonaoktatás, amelyben személyesen kísérem a tanulásodat. Egyszerre kevés tanítványt vállalok, hogy mindenkire valódi figyelem jusson.',
      'Individual online organ teaching in which I accompany your learning personally. I take only a small number of students at a time, so that everyone receives real attention.',
    ],
  },
  self: {
    name: ['IRZ Önálló tanulás', 'IRZ Self-directed Learning'],
    state: ['Később indul', 'Starting later'],
    text: [
      'Digitálisan támogatott önálló tanulás személyes órák nélkül. A saját műveiddel, a saját tempódban dolgozol, a platform pedig segít megtalálni a következő lépést.',
      'Digitally supported self-study without personal lessons. You work with your own pieces at your own pace, and the platform helps you find the next step.',
    ],
  },
};

export default function Models({ lang }) {
  const t = pick(lang);
  return (
    <div className="edu-models">
      {Object.entries(models).map(([id, m]) => (
        <Link prefetch={false} href={`/${lang}/education/learning#${id}`} className="edu-model" key={id}>
          <span className="ed-type">{t(...m.state)}</span>
          <h3>{t(...m.name)}</h3>
          <p>{t(...m.text)}</p>
          <span className="ed-link">
            {t('Részletek', 'Details')} <ArrowUpRight size={14} aria-hidden="true" />
          </span>
        </Link>
      ))}
    </div>
  );
}
