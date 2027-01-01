import { tr } from '../i18n/pair.js';

/**
 * What an enquiry can be about and, for a collaboration, the discipline of the partner: [magyarul, in English].
 * The server checks and keeps the keys (server/messages.js), so only the words may change here.
 */
let vp = {
  concert: ['Koncertmeghívás', 'Concert invitation'],
  composition: ['Zeneszerzői megbízás', 'Composition commission'],
  film: ['Filmzenei együttműködés', 'Film music collaboration'],
  publishing: ['Írói és kiadói megkeresés', 'Writing and publishing'],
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
    'Kétnyelvű szakmai életrajz és projektösszefoglaló szerkesztőségek, koncertszervezők és együttműködő partnerek számára.',
    'A bilingual biography and project overview for editors, concert organisers and creative partners.',
  ),
  future: tr(
    'A sajtófotók és a koncertrepertoár a bővített sajtóanyagban kapnak majd helyet.',
    'Press photographs and the concert repertoire will be included in an expanded press kit.',
  ),
};

export { I8 };
export { cI };
export { vp };
