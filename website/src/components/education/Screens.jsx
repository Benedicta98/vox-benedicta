'use client';
import { pick, ui } from '@/i18n';
import { useAddress } from '@/lib/keep';

export function Shot({ name, lang, alt, phone, caption }) {
  const src = `/images/education/irz-${name}-${lang}.webp`;
  const [w, h] = phone ? [768, 1600] : [1920, 1200];
  return (
    <figure className={phone ? 'edu-shot phone' : 'edu-shot'} data-reveal={phone ? undefined : 'mask'}>
      <a href={src} target="_blank" rel="noopener" aria-label={`${alt} (${ui(lang).a11y.fullSizeNewTab})`} data-tilt={phone ? 5 : 2.5} data-glow="">
        <img src={src} width={w} height={h} alt={alt} loading="lazy" decoding="async" data-reveal={phone ? 'zoom' : undefined} />
      </a>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Real screens of the platform, filled with fictitious people and sample data. */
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
          'The student’s Today page: a time selector, the steps of today’s thread, the teacher’s message and the goals',
        ),
      ],
    },
    {
      id: 'teacher',
      name: t('Tanár', 'Teacher'),
      text: t(
        'Tanárként a várakozó kérdésekkel kezdem, és azzal, ami a tanítványokkal történt. A privátnak jelölt bejegyzéseket én sem látom.',
        'As the teacher I begin with the questions waiting for me and with what has been happening with my students. Entries marked private are hidden even from me.',
      ),
      shot: [
        'teacher',
        t(
          'A tanár áttekintő oldala: várakozó kérdések, friss naplóbejegyzések és a tanítványok listája',
          'The teacher’s overview: questions waiting for a reply, recent journal entries and the list of students',
        ),
      ],
    },
    {
      id: 'phone',
      name: t('Telefon', 'Phone'),
      text: t(
        'Ugyanaz a felület telefonon is használható a hangszernél. Internetkapcsolat nélkül is írhatsz a naplódba; a bejegyzések később szinkronizálódnak.',
        'The same interface works on a phone at the instrument. You can write in your journal offline; entries are synchronised later.',
      ),
      phones: [
        ['phone-today', t('A mai oldal telefonon', 'The Today page on a phone')],
        ['phone-map', t('A repertoártérkép telefonon', 'The repertoire map on a phone')],
        ['phone-talk', t('Beszélgetés a tanárral, telefonos nézetben', 'A conversation with the teacher, shown on a phone')],
      ],
    },
  ];
  // Which view is open stays in the address, so the other language shows the same one.
  const [kept, setId] = useAddress('view', 'student');
  const view = views.find((v) => v.id === kept) ?? views[0];
  const id = view.id;
  return (
    <div>
      <div className="lab-switches" role="group" aria-label={t('Melyik nézetet mutassam?', 'Which view would you like to see?')}>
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
