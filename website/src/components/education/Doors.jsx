import Link from 'next/link';
import { ArrowUpRight, DoorOpen, KeyRound, LogIn, PenLine } from 'lucide-react';
import { pick } from '@/lib/site';

/** The four ways in. The platform is an application of its own under /irz, so its addresses are ordinary links. */
export const doors = (lang) => {
  const t = pick(lang);
  return [
    {
      id: 'open',
      Icon: DoorOpen,
      href: `/irz/?lang=${lang}`,
      app: true,
      name: t('IRZ-platform megnyitása', 'Open the IRZ platform'),
      text: t('Folytasd ott, ahol legutóbb abbahagytad.', 'Continue where you left off.'),
    },
    {
      id: 'sign-in',
      Icon: LogIn,
      href: `/irz/belepes?lang=${lang}`,
      app: true,
      name: t('Tanítványi bejelentkezés', 'Student sign-in'),
      text: t('E-mail-címmel és jelszóval a saját tanulási teredbe.', 'To your own learning space, with your email and password.'),
    },
    {
      id: 'invitation',
      Icon: KeyRound,
      href: `/irz/csatlakozas?lang=${lang}`,
      app: true,
      name: t('Meghívó aktiválása', 'Activate an invitation'),
      text: t('Ha tőlem kaptál meghívót, itt hozhatod létre a fiókodat.', 'If you have an invitation from me, create your account here.'),
    },
    {
      id: 'apply',
      Icon: PenLine,
      href: `/${lang}/education/apply`,
      name: t('Jelentkezés személyes oktatásra', 'Apply for personal mentorship'),
      text: t('Írd meg, hol tartasz, és mit szeretnél tanulni.', 'Tell me where you are and what you would like to learn.'),
    },
  ];
};

export const DoorLink = ({ door, children, ...rest }) =>
  door.app ? (
    <a href={door.href} {...rest}>
      {children}
    </a>
  ) : (
    <Link prefetch={false} href={door.href} {...rest}>
      {children}
    </Link>
  );

export default function Doors({ lang, label }) {
  return (
    <nav className="edu-doors" aria-label={label}>
      {doors(lang).map((door) => (
        <DoorLink door={door} key={door.id} className={door.id === 'apply' ? 'edu-door main' : 'edu-door'}>
          <door.Icon size={20} strokeWidth={1.4} aria-hidden="true" />
          <strong>{door.name}</strong>
          <span>{door.text}</span>
          <ArrowUpRight size={16} strokeWidth={1.4} className="edu-door-arrow" aria-hidden="true" />
        </DoorLink>
      ))}
    </nav>
  );
}
