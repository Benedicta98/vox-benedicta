import { tr } from '../i18n/pair.js';

/**
 * What an enquiry can be about and, for a collaboration, the discipline of the partner: [magyarul, in English].
 * The server checks and keeps the keys (server/messages.js), so only the words may change here.
 */
let vp = {
  concert: ['Koncertmeghívás', 'Concert invitation'],
  composition: ['Zeneszerzői megbízás', 'Composition commission'],
  film: ['Filmzenei együttműködés', 'Film music collaboration'],
  publishing: ['Irodalmi és kiadói megkeresés', 'Writing and publishing'],
  press: ['Interjú és sajtó', 'Press and interviews'],
  technology: ['Technológiai és innovációs együttműködés', 'Technology and innovation'],
  collaboration: ['Művészeti együttműködés', 'Artistic collaboration'],
};
let I8 = {
  vocalist: ['Ének', 'Voice'],
  instrumentalist: ['Hangszeres zene', 'Instrumental music'],
  filmmaker: ['Film', 'Film'],
  artist: ['Más művészeti terület', 'Another discipline'],
};
/** What only the contact page says. The words of the form itself (labels, buttons, states, errors) are in i18n/ui.js. */
let cI = {
  kicker: tr('Sajtó és kapcsolat', 'Press and enquiries'),
  intro: tr(
    'Koncertmeghívás, közös filmzene vagy egy születőben lévő projekt. Írd meg, min dolgozol, és milyen együttműködésre gondolsz.',
    'A concert invitation, a film score or a project taking shape. Share what you are working on and the collaboration you have in mind.',
  ),
  form: tr('Írj üzenetet', 'Send a message'),
  privacy: tr(
    'A megadott nevet, e-mail-címet, témát és üzenetet a honlap a nyilvánosság elől elzárva őrzi meg, hogy a megkeresésedre válaszolni lehessen.',
    'Your name, email address, topic and message are stored privately so that your enquiry can be answered.',
  ),
  acceptedNote: tr('Az üzeneted megérkezett, és eljut Kis Benedekhez.', 'Your message has been received and will reach Benedek Kis.'),
  draftNote: tr(
    'A honlap elmentette a megkeresésedet. Nyisd meg a piszkozatot, majd a levelezőprogramodban kattints a Küldés gombra, hogy az e-mail eljusson Kis Benedekhez.',
    'Your enquiry has been saved. Open the draft and press Send in your email app so that it reaches Benedek Kis.',
  ),
  press: tr('Sajtószoba', 'Press room'),
  pack: tr('Elektronikus sajtóanyag', 'Electronic press kit'),
  desc: tr(
    'Kétnyelvű szakmai életrajz és projekt-összefoglaló szerkesztőségek, koncertszervezők és együttműködő partnerek számára.',
    'A bilingual biography and project overview for editors, concert organisers and creative partners.',
  ),
  future: tr(
    'A sajtófotók és a koncertrepertoár a bővített sajtóanyagban kapnak majd helyet.',
    'Press photographs and the concert repertoire will be included in an expanded press kit.',
  ),
  // A concert invitation is asked about line by line; none of it is required.
  guide: tr('A koncert adatai', 'About the concert'),
  guideNote: tr(
    'Egyik sem kötelező. Amit kitöltesz, rendezett sorokként kerül az üzeneted elejére.',
    'None of these is required. Whatever you fill in is set out in tidy lines at the top of your message.',
  ),
  occasion: tr('Alkalom', 'Occasion'),
  occasionHint: tr('pl. orgonaest, fesztivál', 'e.g. organ recital, festival'),
  when: tr('Időpont vagy időszak', 'Date or period'),
  whenHint: tr('pl. 2027 ősze', 'e.g. autumn 2027'),
  place: tr('Helyszín', 'Venue'),
  placeHint: tr('Város, templom vagy terem', 'Town, church or hall'),
  instrument: tr('Az ottani hangszer', 'The instrument there'),
  instrumentHint: tr('pl. kétmanuálos orgona', 'e.g. two-manual organ'),
  wish: tr('Műsorelképzelés', 'Programme in mind'),
  wishHint: tr('pl. Bach és francia romantika, mintegy 60 perc', 'e.g. Bach and French Romantic music, about 60 minutes'),
  works: tr('Kért művek', 'Works requested'),
  more: tr('További művek a repertoárból', 'More works from the repertoire'),
  remove: tr('Eltávolítás: {name}', 'Remove: {name}'),
  removed: tr('Kikerült a műsorból: {name}', 'Removed from the programme: {name}'),
  moved: tr('{name}: {place}', '{name}: {place}'),
  undo: tr('Visszavonás', 'Undo'),
  headNote: tr('A fenti mezőkből', 'From the fields above'),
  byHand: tr('Átírom kézzel', 'Edit it by hand'),
  count: tr('{n} / {total}', '{n} / {total}'),
  // Under the message while lines from the fields stand above it: they count towards the length too. And under a text
  // that has come back into the field whole, lines and all.
  lengthWithLines: tr('A fenti sorokkal együtt legfeljebb {total} karakter', 'Up to {total} characters, including the lines above'),
  lengthWhole: tr('Legfeljebb {total} karakter', 'Up to {total} characters'),
  // What is said next to a field that cannot be sent as it is.
  wrong: {
    name: tr('Írd be a neved: legalább két betű kell.', 'Please enter your name: at least two characters.'),
    emailMissing: tr('Add meg az e-mail-címed, hogy válaszolni lehessen.', 'Please enter your email address so that you can be answered.'),
    emailWrong: tr(
      'Ez még nem teljes e-mail-cím. Ilyen formájú legyen: nev@pelda.hu',
      'This is not a complete email address yet. It should look like name@example.com',
    ),
    topic: tr('Válaszd ki, miről szól a megkeresésed.', 'Please choose what your enquiry is about.'),
    message: tr('Írj legalább 10 karaktert az üzenetbe.', 'Please write at least 10 characters.'),
    messageGuided: tr(
      'Írj néhány szót, vagy tölts ki legalább egyet a koncert adatai közül.',
      'Please write a few words, or fill in at least one of the concert details.',
    ),
    long: tr('Az üzenet {n} karakterrel hosszabb a megengedettnél.', 'Your message is {n} characters too long.'),
  },
  // The receipt.
  dated: tr('Kelt', 'Dated'),
  yourMessage: tr('Az üzeneted szövege', 'The text of your message'),
  orByMail: tr('A saját levelezőprogramodból is elküldheted:', 'You can also send it from your own email app:'),
};

/** The shortest and the longest message the server takes (server/messages.js). */
const SHORTEST = 10;
const LONGEST = 6000;
/** The same test of an address as the server's. */
const EMAIL = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/;

/**
 * An enquiry written out in a tidy form: what is known line by line ([[label, value], …]), the works asked for as a
 * numbered programme under their heading, then the visitor's own words. Only what has been filled in gets a line.
 */
function enquiryText({ lines = [], heading = '', works = [], message = '' }) {
  const parts = [];
  const known = lines.filter(([, value]) => value.trim()).map(([label, value]) => `${label}: ${value.trim().replace(/\s+/g, ' ')}`);
  if (known.length) parts.push(known.join('\n'));
  if (works.length) parts.push([`${heading}:`, ...works.map((work, i) => `${i + 1}. ${work}`)].join('\n'));
  if (message.trim()) parts.push(message.trim());
  return parts.join('\n\n');
}

export { I8 };
export { cI };
export { vp };
export { EMAIL, LONGEST, SHORTEST, enquiryText };
