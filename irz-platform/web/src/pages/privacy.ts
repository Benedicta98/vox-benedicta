import type { Locale } from '../i18n';

/** Describes what the software really does. Whoever runs it completes it with their own details (see docs/ADATVEDELEM.md). */
export function privacyText(l: Locale, controller: string, contact: string): string[][] {
  const who = controller || (l === 'hu' ? 'a platformot működtető tanár' : 'the teacher who runs this platform');
  if (l === 'en') return [
    ['Who looks after your data', `The controller is ${who}.${contact ? ` Contact: ${contact}.` : ' You can reach them in the way you usually do.'}`],
    ['What is kept', 'Your name, e-mail address and the seal of your password (never the password itself). Your works, tasks, goals, journal and assessments. The scores, recordings and messages that you or your teacher put here. For security: when and from what kind of device you signed in.', 'There is no advertising, no visitor tracking and no outside analytics. The only cookie keeps you signed in.'],
    ['What it is for', 'Only for your learning: to give you a path, to keep your work, and so that your teacher can help. The legal basis is the teaching agreement between you, and for recordings and journal entries your own choice to add them.'],
    ['Who can see it', 'You and your own teacher. Other students never. Entries, drafts and recordings marked “Only I can see it” are not visible to your teacher either.', 'Whoever runs the server can technically reach the database and its backups, and is bound to confidentiality.'],
    ['Artificial intelligence', 'If it is switched on, only the details of a work (title, composer, bars, levels) and your teacher’s own request are sent to the provider to draft tasks. Your name, journal, recordings and messages are never sent.'],
    ['How long it is kept', 'Until you delete it, or delete your account. Backups are overwritten within the time set by the operator, 14 days by default. Security records are kept for at most a year.'],
    ['Your rights', 'In Settings you can download all your data and delete your account at any time. You can correct your own entries wherever you see them. You may ask for information, object, or turn to your data protection authority (in Hungary: NAIH, naih.hu).'],
    ['Under 16', 'The consent of a parent or guardian is needed. They may ask for the data to be shown or deleted.'],
  ];
  return [
    ['Ki kezeli az adataidat', `Az adatkezelő: ${who}.${contact ? ` Elérhetőség: ${contact}.` : ' A megszokott módon érheted el.'}`],
    ['Mit őrzünk', 'A nevedet, az e-mail-címedet és a jelszavad lenyomatát (magát a jelszót soha). A műveidet, feladataidat, céljaidat, naplódat és értékeléseidet. A kottákat, felvételeket és üzeneteket, amelyeket te vagy a tanárod ide tett. A biztonság miatt azt is, hogy mikor és milyen eszközről léptél be.', 'Nincs hirdetés, látogatókövetés vagy külső statisztika. Az egyetlen süti arra való, hogy bejelentkezve maradj.'],
    ['Mire használjuk', 'Csak a tanulásodhoz: hogy utat kapj, megmaradjon a munkád, és a tanárod segíteni tudjon. A jogalap a köztetek lévő tanítási megállapodás, a felvételeknél és naplóbejegyzéseknél pedig a saját döntésed, hogy ide teszed őket.'],
    ['Ki láthatja', 'Te és a saját tanárod. Más tanítvány soha. Amit „Csak én látom” jelöléssel vagy vázlatként mentesz, azt a tanárod sem látja.', 'A szerver működtetője műszakilag hozzáfér az adatbázishoz és a mentésekhez; őt titoktartás köti.'],
    ['Mesterséges intelligencia', 'Ha be van kapcsolva, feladatvázlatokhoz csak a mű adatai (cím, szerző, ütemek, szintek) és a tanárod saját kérése jut el a szolgáltatóhoz. A neved, a naplód, a felvételeid és az üzeneteid soha.'],
    ['Meddig őrizzük', 'Amíg nem törlöd, vagy nem törlöd a fiókodat. A biztonsági mentések a működtető által beállított idő után felülíródnak, ez alapesetben 14 nap. A biztonsági naplót legfeljebb egy évig őrizzük.'],
    ['A jogaid', 'A Beállításokban bármikor letöltheted minden adatodat, és törölheted a fiókodat. A saját bejegyzéseidet ott javíthatod, ahol látod őket. Kérhetsz tájékoztatást, tiltakozhatsz, és fordulhatsz a felügyeleti hatósághoz (NAIH, naih.hu).'],
    ['16 év alatt', 'Szülő vagy gondviselő hozzájárulása szükséges. Ők is kérhetik az adatok megmutatását vagy törlését.'],
  ];
}
