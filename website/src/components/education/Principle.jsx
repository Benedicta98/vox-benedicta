'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { pick, tr } from '@/i18n';
import { Rosette, order, perspectives } from './Rosette';

const SAYS = {
  PLAY: tr('Megszólaltatom, és a kezemben is megértem.', 'I make it sound, and come to understand it through my hands as well.'),
  COMPOSE: tr('Továbbírom a gondolatait, másként harmonizálom.', 'I take its ideas further and harmonise it differently.'),
  IMPROVISE: tr('A saját nyelvén szólalok meg, abban a pillanatban.', 'I speak in its own language, in the moment.'),
  LISTEN: tr('Meghallom, miből épül fel, és merre tart.', 'I hear what it is made of and where it is going.'),
};

/**
 * The sign of the four perspectives beside what each of them says. A perspective under the pointer or the focus
 * lights its own petal, and opens the workshop of the platform page from that side (its address knows `perspective`).
 */
export default function Principle({ lang }) {
  const t = pick(lang);
  const [active, setActive] = useState(null);
  return (
    <div className="edu-principle">
      <Rosette size={300} lights={[1, 0.92, 0.82, 1]} active={active} />
      <div>
        <ul onPointerLeave={() => setActive(null)}>
          {order.map((p) => (
            <li key={p} style={{ '--p': perspectives[p].color }}>
              <Link
                prefetch={false}
                href={`/${lang}/education/irz?perspective=${p}#try`}
                aria-describedby="principle-hint"
                data-glow=""
                onPointerEnter={() => setActive(p)}
                onFocus={() => setActive(p)}
                onBlur={() => setActive(null)}
              >
                <span className="edu-principle-name">
                  {perspectives[p].name[lang]}
                  <small>{perspectives[p].long[lang]}</small>
                </span>
                <span className="edu-principle-says">{SAYS[p][lang]}</span>
                <ArrowUpRight size={16} strokeWidth={1.4} className="edu-principle-arrow" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <p className="edu-small" id="principle-hint">
          {t(
            'Bármelyiket kiválasztva a menüett nyolc ütemén rögtön ki is próbálhatod.',
            'Choose any of them to try it straight away on eight bars of a minuet.',
          )}
        </p>
      </div>
    </div>
  );
}
