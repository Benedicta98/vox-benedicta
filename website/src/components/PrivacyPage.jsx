import Link from 'next/link';
import { name, pick, say, ui } from '@/i18n';
import Scene from '@/motion/Scene';
import Title from '@/motion/Title';

/** What the website itself does with personal data. The learning platform has its own notice, shown before an account is made. */
const parts = [
  [
    ['Ki kezeli az adatokat?', 'Who is responsible for your data?'],
    [
      'Az adatkezelő Kis Benedek. Kérdéseddel vagy kéréseddel a Kapcsolat oldalon érhetsz el.',
      'The data controller is Benedek Kis. You can reach me with any question or request through the Contact page.',
    ],
  ],
  [
    ['Kapcsolatfelvétel', 'Contact form'],
    [
      'Az űrlapon megadott nevet, e-mail-címet, témát és üzenetet azért tárolom, hogy válaszolni tudjak. A jogalap a jogos érdekem: hogy válaszolhassak a megkeresésedre.',
      'I keep the name, email address, topic and message you enter in order to reply. The legal basis is my legitimate interest in answering your enquiry.',
    ],
  ],
  [
    ['Jelentkezés a személyes mentorprogramra', 'Application for personal mentorship'],
    [
      'A nevedet, az e-mail-címedet, a zenei tapasztalatodról és a hangszeredről adott válaszodat, valamint az üzenetedet a hozzájárulásod alapján, a jelentkezés elbírálásához kezelem. A hozzájárulást bármikor visszavonhatod, és kérheted a jelentkezés törlését. 16 év alatti tanuló nevében szülő vagy gondviselő jelentkezhet.',
      'With your consent, I use your name, email address, musical background, your answer about your instrument and your message to consider your application. You can withdraw your consent at any time and ask for the application to be deleted. An application for a student under 16 must be made by a parent or guardian.',
    ],
  ],
  [
    ['Meddig őrzöm meg?', 'How long is it kept?'],
    [
      'Az üzenetek és jelentkezések legfeljebb egy évig maradnak meg, utána automatikusan törlődnek. Kérésedre hamarabb is törlöm őket.',
      'Messages and applications are kept for at most one year and are then deleted automatically. I will delete them sooner if you ask.',
    ],
  ],
  [
    ['Hol tárolom az adatokat?', 'Where is it stored?'],
    [
      'A honlapnak és az űrlapok adatainak a Cloudflare ad tárhelyet, adatfeldolgozóként. Az adatokat nem adom el, és hirdetéshez nem használom fel. Ha a kapcsolatfelvétel végén a saját levelezőprogramodból küldöd el az üzenetet, a levél a szokásos e-mail-szolgáltatókon halad át.',
      'Cloudflare hosts the website and the form data, acting as data processor. I do not sell the data or use it for advertising. When you finish an enquiry by sending the message from your own email app, that email passes through the usual email providers.',
    ],
  ],
  [
    ['Sütik és mérés', 'Cookies and analytics'],
    [
      'A honlap nem használ sem követő sütiket, sem látogatottságmérést. A videótár csak akkor kapcsolódik a YouTube-hoz, ha elindítasz egy videót. Az űrlapok túlterhelés elleni védelméhez az IP-címedből képzett, visszafejthetetlen kódot rövid ideig tárolom. Amit az oldalakon beállítasz vagy félig megírsz (űrlapvázlat, összeállított műsor, megnyitott témák, nemrég megnézett felvételek, a mozgás kikapcsolása), azt a saját böngésződ jegyzi meg. Ez nem jut el hozzám, amíg el nem küldöd, és a böngésződ adatainak törlésével eltűnik.',
      'The website uses no tracking cookies and no visitor analytics. The video library connects to YouTube only when you start a video. To protect the forms from overload, a one-way code derived from your IP address is kept for a short time. What you set or leave half-written on these pages (a draft message, a programme you have put together, topics you have opened, recordings you have watched lately, motion switched off) is remembered by your own browser. None of it reaches me unless you send it, and it is gone when you clear your browser’s data.',
    ],
  ],
  [
    ['Az IRZ-platform', 'The IRZ platform'],
    [
      'A bejelentkezéshez kötött tanulási platformnak külön tájékoztatója van, amelyet a fiók létrehozása előtt elolvashatsz. Egyetlen, a működéshez szükséges sütit használ, hogy bejelentkezve maradhass.',
      'The learning platform behind the sign-in has a notice of its own, which you can read before creating an account. It uses a single cookie, needed to keep you signed in.',
    ],
  ],
  [
    ['A jogaid', 'Your rights'],
    [
      'Kérheted az adataid másolatát, helyesbítését, törlését vagy az adatkezelés korlátozását, és tiltakozhatsz az adatkezelés ellen. Panasszal a Nemzeti Adatvédelmi és Információszabadság Hatósághoz (naih.hu) vagy a lakóhelyed szerinti adatvédelmi hatósághoz fordulhatsz.',
      'You may ask for a copy of your data, its correction, deletion or restriction, and you may object to its use. Complaints can be made to the Hungarian National Authority for Data Protection and Freedom of Information (naih.hu) or to the data protection authority where you live.',
    ],
  ],
];

export default function PrivacyPage({ lang }) {
  const t = pick(lang);
  const w = ui(lang);
  return (
    <article className="chapter ed-chapter edu">
      <div className="chapter-wrap ed-inner edu-legal">
        <Scene form="staff" lift={0.3} glow={0.5} />
        <p className="eyebrow">{name(lang)}</p>
        <Title className="chapter-title" text={w.nav.privacyNotice} />
        <p className="edu-small">{say(w.date.effectiveFrom, { date: t('2026. december 22-től', '22 December 2026') })}</p>
        {parts.map(([title, text]) => (
          <section key={title[0]}>
            <h2>{t(...title)}</h2>
            <p>{t(...text)}</p>
          </section>
        ))}
        <p className="edu-onward">
          <Link prefetch={false} className="outline-button" href={`/${lang}/contact`}>
            {w.pages.contact}
          </Link>
          <a className="outline-button" href={`/irz/adatvedelem?lang=${lang}`}>
            {t('Az IRZ-platform tájékoztatója', 'IRZ platform privacy notice')}
          </a>
        </p>
      </div>
    </article>
  );
}
