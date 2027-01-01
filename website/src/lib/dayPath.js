import { tr } from '../i18n/index.js';

/**
 * The website's small stand-in for the platform's daily suggestion: a few steps around one work,
 * within the time and the energy somebody has today. Every step can be swapped; nothing is required.
 */
const step = (id, p, minutes, effort, hu, en, whyHu, whyEn) => ({ id, p, minutes, effort, text: tr(hu, en), why: tr(whyHu, whyEn) });
export const steps = [
  step(
    'peak',
    'LISTEN',
    5,
    1,
    'Hallgasd meg az első nyolc ütemet, és jelöld meg a hangot, amelyik felé minden halad.',
    'Listen to the first eight bars and mark the note everything is moving towards.',
    'Hallgatással könnyű elkezdeni.',
    'Listening is an easy way to begin.',
  ),
  step(
    'sing',
    'LISTEN',
    8,
    1,
    'Énekeld a dallamot, és közben lépkedj az ütemek súlyára.',
    'Sing the melody, stepping on the first beat of each bar.',
    'Amit a tested ért, azt a kezed is könnyebben megtalálja.',
    'What the body understands, the hands find more easily.',
  ),
  step(
    'dictation',
    'LISTEN',
    12,
    3,
    'Írd le hallás után az 1–4. ütem basszusát.',
    'Write down the bass of bars 1–4 by ear.',
    'A basszus mutatja meg, merre tart a harmónia.',
    'The bass shows where the harmony is going.',
  ),
  step(
    'frame',
    'PLAY',
    5,
    1,
    'Játszd el a harmóniavázat, ütemenként egyetlen akkorddal.',
    'Play the harmonic outline with a single chord in each bar.',
    'Fáradtan is végig lehet menni rajta, és szól a mű.',
    'You can get through it even when you are tired, and you still hear the piece.',
  ),
  step(
    'outer',
    'PLAY',
    12,
    2,
    'Játszd a dallamot az egyszerűsített basszussal, lassan.',
    'Play the melody with the simplified bass, slowly.',
    'A két szélső szólam már az egész zenét hordozza.',
    'The two outer parts already carry the whole piece.',
  ),
  step(
    'hands',
    'PLAY',
    18,
    3,
    'Az eredeti kottában dolgozz a 7–8. ütemen, ahol a bal kéz önállósodik.',
    'Work on bars 7–8 of the original score, where the left hand becomes independent.',
    'Ma van erőd a legnehezebb helyhez.',
    'Today you have the energy for the hardest passage.',
  ),
  step(
    'one',
    'IMPROVISE',
    5,
    1,
    'Rögtönözz a harmóniák fölé, ütemenként csak egy hanggal.',
    'Improvise over the harmonies with just one note in each bar.',
    'Kevés hanggal nem lehet eltévedni.',
    'With so few notes you cannot get lost.',
  ),
  step(
    'home',
    'IMPROVISE',
    10,
    2,
    'Tartsd meg a nyitó ugrást, és keress három másik utat vissza a kezdőhangra.',
    'Keep the opening leap and find three other ways back to the first note.',
    'A mű saját mozdulatával beszélsz tovább.',
    'You carry on speaking in the piece’s own gesture.',
  ),
  step(
    'swap',
    'COMPOSE',
    5,
    1,
    'Cserélj ki egyetlen akkordot, és hallgasd meg, mi változott.',
    'Swap a single chord and listen for what has changed.',
    'Egy apró döntés is alkotás.',
    'One small decision is already an act of creation.',
  ),
  step(
    'phrase',
    'COMPOSE',
    15,
    2,
    'Írj négy saját ütemet: ugrás, lépések vissza, záró basszuslépés.',
    'Write four bars of your own: a leap, steps back, a closing step in the bass.',
    'Most játszottad, most hallottad, most a legkönnyebb továbbírni.',
    'You have just played and heard it, so this is the easiest moment to continue it.',
  ),
];
const ORDER = ['LISTEN', 'PLAY', 'IMPROVISE', 'COMPOSE'];

export function dayPath(time, strength, without = []) {
  const fits = (p, room) => steps.filter((s) => s.p === p && s.effort <= strength && s.minutes <= room && !without.includes(s.id));
  const last = (list) => list.at(-1);
  const chosen = {};
  const spent = () => Object.values(chosen).reduce((n, s) => n + s.minutes, 0);
  // The instrument first, then a little of everything there is room for, then more of each.
  const main = last(fits('PLAY', time * 0.75));
  if (main) chosen.PLAY = main;
  for (const p of ORDER) if (!chosen[p] && fits(p, time - spent())[0]) chosen[p] = fits(p, time - spent())[0];
  for (const p of ['IMPROVISE', 'COMPOSE', 'LISTEN', 'PLAY']) {
    const now = chosen[p];
    if (now) chosen[p] = last(fits(p, time - spent() + now.minutes)) ?? now;
  }
  return ORDER.flatMap((p) => chosen[p] ?? []);
}
