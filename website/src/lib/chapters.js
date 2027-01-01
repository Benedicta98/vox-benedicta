import { ui } from '../i18n/index.js';
import { tr } from '../i18n/pair.js';

/** The five worlds in the order of the site: the short name of each (title[lang]) and what it holds ([lang]). */
let chapters = [
  { id: 'music', title: tr('Zene', 'Music'), hu: 'Orgona, zeneszerzés és filmzene', en: 'Organ, composition and film music' },
  { id: 'stories', title: tr('Írás', 'Stories'), hu: 'Irodalom és történetmesélés', en: 'Literature and storytelling' },
  { id: 'innovation', title: tr('Innováció', 'Innovation'), hu: 'Technológia és zenetanulás', en: 'Technology and music learning' },
  { id: 'philosophy', title: tr('Filozófia', 'Philosophy'), hu: 'Gondolatok és esszék', en: 'Ideas and essays' },
  { id: 'education', title: tr('Oktatás', 'Education'), hu: 'Tanítás és zenepedagógia', en: 'Teaching and music pedagogy' },
];
/** What each page is called: the words themselves are in i18n/ui.js. */
let pageNames = { hu: ui('hu').pages, en: ui('en').pages };

export { pageNames };
export { chapters };
