// Who is on air: the channel's identity, programme names, the permanent simulation label
// and the invented staff. The channel is the political simulator's Meridián (CHANNEL).
// Every presenter, correspondent and analyst is fictional; the names are combined from
// invented surnames, chosen by the seed of the run, so a run always has the same faces.

import { CHANNEL } from '../foundation/contract.js';
import { hashStr } from './format.js';

export { CHANNEL };

/** The label that every render, segment and release carries. */
export const LABEL = { hu: 'FIKTÍV SZIMULÁCIÓ', en: 'FICTIONAL SIMULATION' };

export const DISCLAIMER = {
  hu: 'Fiktív szimuláció: a híradásban szereplő minden esemény és adat egy számítógépes modell kitalált eredménye. Nem valós hír és nem előrejelzés.',
  en: 'Fictional simulation: every event and figure in this broadcast is the invented output of a computer model. Not real news and not a forecast.',
};

export const TAGLINE = {
  hu: `${CHANNEL} – hírek egy szimulált bolygóról`,
  en: `${CHANNEL} – news from a simulated planet`,
};

/** Programme names per story kind. */
export const PROGRAMMES = {
  breaking: { hu: 'Rendkívüli adás', en: 'Breaking news' },
  update: { hu: `${CHANNEL} Híradó`, en: `${CHANNEL} News` },
  weather: { hu: 'Időjárás-jelentés', en: 'Weather report' },
  live_map: { hu: 'Élő térkép', en: 'Live map' },
  epi_briefing: { hu: 'Járványügyi tájékoztató', en: 'Epidemic briefing' },
  press_conference: { hu: 'Sajtótájékoztató', en: 'Press conference' },
  studio: { hu: 'Súlypont', en: 'In Focus' },
  field_report: { hu: 'Helyszíni tudósítás', en: 'On location' },
  daily_summary: { hu: 'A nap összefoglalója', en: 'The day in review' },
  weekly_summary: { hu: 'A hét összefoglalója', en: 'The week in review' },
};

export const KICKERS = {
  breaking: { hu: 'RENDKÍVÜLI', en: 'BREAKING' },
  update: { hu: 'FRISS', en: 'UPDATE' },
  weather: { hu: 'IDŐJÁRÁS', en: 'WEATHER' },
  live_map: { hu: 'ÉLŐ TÉRKÉP', en: 'LIVE MAP' },
  epi_briefing: { hu: 'JÁRVÁNYHELYZET', en: 'EPIDEMIC' },
  press_conference: { hu: 'SAJTÓTÁJÉKOZTATÓ', en: 'PRESS CONFERENCE' },
  studio: { hu: 'STÚDIÓBESZÉLGETÉS', en: 'STUDIO DISCUSSION' },
  field_report: { hu: 'HELYSZÍN', en: 'ON LOCATION' },
  daily_summary: { hu: 'NAPI ÖSSZEFOGLALÓ', en: 'DAILY SUMMARY' },
  weekly_summary: { hu: 'HETI ÖSSZEFOGLALÓ', en: 'WEEKLY SUMMARY' },
};

const SURNAMES = ['Harmatligeti', 'Borókavári', 'Verőfényi', 'Nádaskerti', 'Kőrisvölgyi', 'Zúgóhegyi', 'Galagonyási', 'Rekettyevári', 'Fűzligeti', 'Hollókerti', 'Csillagvölgyi', 'Patakvári', 'Zsombékosi', 'Gyöngyvirági', 'Szélkapui', 'Mohakerti'];
const FEMALE = ['Eszter', 'Nóra', 'Lilla', 'Réka', 'Júlia', 'Dorka'];
const MALE = ['Márton', 'Bálint', 'Gergely', 'Ádám', 'Dániel', 'Kristóf'];

/** Positions: sex (1 = female), age and job title. */
const POSTS = {
  anchor: { sex: 1, age: 41, role: { hu: 'műsorvezető', en: 'presenter' } },
  second: { sex: 0, age: 47, role: { hu: 'műsorvezető', en: 'presenter' } },
  reporter: { sex: 1, age: 33, role: { hu: 'tudósító', en: 'correspondent' } },
  weather: { sex: 0, age: 38, role: { hu: 'meteorológus', en: 'meteorologist' } },
  medical: { sex: 1, age: 45, role: { hu: 'egészségügyi szerkesztő', en: 'health editor' } },
  analystA: { sex: 0, age: 56, role: { hu: 'katasztrófaelemző', en: 'disaster analyst' } },
  analystB: { sex: 1, age: 49, role: { hu: 'gazdasági elemző', en: 'economic analyst' } },
};

/**
 * The channel's staff for a run: { [post]: { id, name, role, sex, age, host, look } }.
 * Hungarian name order in Hungarian, given name first in English.
 */
export function staff(seed, lang) {
  const l = lang === 'en' ? 'en' : 'hu';
  const h = hashStr(`${seed}/meridian/staff`);
  const out = {};
  Object.keys(POSTS).forEach((id, i) => {
    const p = POSTS[id];
    const sur = SURNAMES[(h + i * 5) % SURNAMES.length];            // 5 and 16 are coprime: no repeats
    const given = (p.sex ? FEMALE : MALE)[((h >>> 8) + i) % 6];
    out[id] = {
      id, name: l === 'hu' ? `${sur} ${given}` : `${given} ${sur}`, role: p.role[l], sex: p.sex, age: p.age,
      host: id !== 'analystA' && id !== 'analystB', look: (h % 9000) + 200 + i * 41,
    };
  });
  return out;
}
