'use client';
import { useState } from 'react';
import { pick } from '@/lib/site';

export function Shot({ name, lang, alt, phone, caption }) {
  const src = `/images/education/irz-${name}-${lang}.webp`;
  const [w, h] = phone ? [768, 1600] : [1920, 1200];
  return (
    <figure className={phone ? 'edu-shot phone' : 'edu-shot'}>
      <a href={src} target="_blank" rel="noopener" aria-label={`${alt} (${lang === 'hu' ? 'nagy méretben, új lapon' : 'full size, in a new tab'})`}>
        <img src={src} width={w} height={h} alt={alt} loading="lazy" decoding="async" />
      </a>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Real screens of the platform, filled with invented people and sample data. */
export default function Screens({ lang }) {
  const t = pick(lang);
  const views = [
    {
      id: 'student',
      name: t('Tanítvány', 'Student'),
      text: t(
        'A tanítvány azt látja, ami most fontos: mennyi ideje van, mi a következő lépés, mit írt a tanára. A többi egy kattintásnyira van.',
        'Students see what matters now: how much time they have, what the next step is and what their teacher wrote. Everything else is one click away.',
      ),
      shot: [
        'today',
        t(
          'A tanítvány mai oldala: időválasztó, a mai szál lépései, a tanár üzenete és a célok',
          'The student’s page for today: choice of time, the steps of today’s thread, the teacher’s message and goals',
        ),
      ],
    },
    {
      id: 'teacher',
      name: t('Tanár', 'Teacher'),
      text: t(
        'Tanárként a várakozó kérdésekkel kezdem, és azzal, ami a tanítványokkal történt. A privátnak jelölt bejegyzéseket én sem látom.',
        'As the teacher I begin with the questions waiting for me and with what has happened since. Entries marked private are hidden even from me.',
      ),
      shot: [
        'teacher',
        t(
          'A tanár áttekintő oldala: várakozó kérdések, friss naplóbejegyzések és a tanítványok listája',
          'The teacher’s overview: waiting questions, recent journal entries and the list of students',
        ),
      ],
    },
    {
      id: 'phone',
      name: t('Telefon', 'Phone'),
      text: t(
        'Ugyanaz a felület telefonon is használható a hangszernél. Kapcsolat nélkül is lehet naplózni; a bejegyzések később szinkronizálódnak.',
        'The same interface works on a phone at the instrument. You can keep your journal without a connection; entries are synchronised later.',
      ),
      phones: [
        ['phone-today', t('A mai oldal telefonon', 'The page for today on a phone')],
        ['phone-map', t('A repertoártérkép telefonon', 'The repertoire map on a phone')],
        ['phone-talk', t('Beszélgetés a tanárral telefonon', 'A conversation with the teacher on a phone')],
      ],
    },
  ];
  const [id, setId] = useState('student');
  const view = views.find((v) => v.id === id);
  return (
    <div>
      <div className="lab-switches" role="group" aria-label={t('Melyik felületet mutassam?', 'Which interface would you like to see?')}>
        {views.map((v) => (
          <button type="button" key={v.id} aria-pressed={v.id === id} onClick={() => setId(v.id)}>
            {v.name}
          </button>
        ))}
      </div>
      <p className="edu-text" aria-live="polite">
        {view.text}
      </p>
      {view.shot && <Shot key={view.id} name={view.shot[0]} alt={view.shot[1]} lang={lang} />}
      {view.phones && (
        <div className="edu-phones">
          {view.phones.map(([name, alt]) => (
            <Shot key={name} name={name} alt={alt} lang={lang} phone />
          ))}
        </div>
      )}
    </div>
  );
}
