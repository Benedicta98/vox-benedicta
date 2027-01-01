// Read by the pages and by server/videos.js alike: plain JavaScript only, and the ids never change.
import { tr, ui } from '../i18n/index.js';

let videoCategories = [
  {
    id: 'organ',
    label: {
      hu: 'Orgona',
      en: 'Organ',
    },
  },
  {
    id: 'baroque',
    label: {
      hu: 'Barokk',
      en: 'Baroque',
    },
  },
  {
    id: 'romantic-modern',
    label: {
      hu: 'Romantikus és modern',
      en: 'Romantic and modern',
    },
  },
  {
    id: 'concert',
    label: {
      hu: 'Koncertfelvételek',
      en: 'Concert recordings',
    },
  },
  {
    id: 'original',
    label: {
      hu: 'Saját művek',
      en: 'Original works',
    },
  },
  {
    id: 'film',
    label: {
      hu: 'Filmzene',
      en: 'Film music',
    },
  },
  {
    id: 'improvisation',
    label: {
      hu: 'Improvizáció',
      en: 'Improvisation',
    },
  },
  {
    id: 'chamber',
    label: {
      hu: 'Kamarazene',
      en: 'Chamber music',
    },
  },
  {
    id: 'experimental',
    label: {
      hu: 'Kísérleti zene',
      en: 'Experimental music',
    },
  },
  {
    id: 'other',
    // Also the heading of its strip in the library, and what a category nobody knows falls back on.
    label: tr(ui('hu').media.video.otherRecordings, ui('en').media.video.otherRecordings),
  },
];

export { videoCategories };

/** What the video library shows before (or without) an answer from the server. */
export const emptyVideoLibrary = {
  count: 0,
  channelUrl: 'https://www.youtube.com/@benedekkis2273',
  featured: [],
  hasFeatured: false,
  categories: [],
  themes: [],
  playlists: [],
  shorts: [],
  replays: [],
  initial: { items: [], count: 0 },
};
