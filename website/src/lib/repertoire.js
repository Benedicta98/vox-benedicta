import { tr, ui } from '../i18n/index.js';

/** How far a work has got. The words are the dictionary's, so the public page and the studio call each the same. */
const stage = (key) => tr(ui('hu').label.repertoire[key], ui('en').label.repertoire[key]);
let Yq = {
  concert: stage('statusConcert'),
  learned: stage('statusLearnt'),
  studying: stage('statusInPreparation'),
  planned: stage('statusPlanned'),
};
let a = 'Johann Sebastian Bach';
function r(e, t, s, i = s, a = t) {
  return {
    id: e,
    composer: {
      hu: t,
      en: a,
    },
    title: {
      hu: s,
      en: i,
    },
    status: null,
    published: true,
    revision: 1,
  };
}
r('bach-bwv-542', a, 'g-moll fantázia és fúga, BWV 542', 'Fantasia and Fugue in G minor, BWV 542');
r('bach-bwv-543', a, 'a-moll prelúdium és fúga, BWV 543', 'Prelude and Fugue in A minor, BWV 543');
r('bach-bwv-546', a, 'c-moll prelúdium és fúga, BWV 546', 'Prelude and Fugue in C minor, BWV 546');
r('bach-bwv-547', a, 'C-dúr fúga, BWV 547', 'Fugue in C major, BWV 547');
r('franck-piece-heroique', 'César Franck', 'Pièce héroïque');
r('gigout-toccata', 'Eugène Gigout', 'Toccata');
r('mendelssohn-a-major', 'Felix Mendelssohn', 'A-dúr orgonaszonáta', 'Organ Sonata in A major');
r('fletcher-festival-toccata', 'Percy Fletcher', 'Festival Toccata');
r('messiaen-le-verbe', 'Olivier Messiaen', 'Le Verbe');
r('borodin-au-couvent', 'Alekszandr Borogyin', 'Au Couvent', 'Au Couvent', 'Alexander Borodin');
r('kodaly-epigrammak', 'Kodály Zoltán', 'Epigrammák', 'Epigrams', 'Zoltán Kodály');
let Or = (e) =>
  e
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/bwv\s*(\d)/g, 'bwv $1')
    .replace(/[^\p{N}\p{L}]+/gu, ' ')
    .trim();

export { Or };
export { Yq };
