// The live news channel (observer layer): simulation facts → stories → broadcast.
//
//   const desk = new NewsDesk({ world, lang: 'hu' });
//   desk.attach(sim);            // again after every seek / fork / load
//   desk.update(sim);            // after the simulation advanced
//   desk.stories                 // language-free fact records, newest last
//   desk.render(story, 'en')     // { kicker, headline, lead, body[], lowerThird, mapFocus, … label }
//   desk.rundown(sim)            // the live programme as segments (broadcast.js)
//   desk.ticker('hu')            // crawl lines
//   desk.thread(story)           // earlier stories of the same causal chain (or thread(rootId))
//   desk.studioShow(sim, 'news') // gps-studio v1 release; kind: 'news' or one of KINDS
//   desk.serialize() / desk.restore(data)
//
// Story record: { id, key, tick, kind, priority, eventId, rootId, lat, lon, country, city,
//   facts, map, local, lin }. `facts` holds numbers and ids only (plus proper names).

export { NewsDesk, NEWS_FORMAT, NEWS_VERSION } from './desk.js';
export { KINDS, PRIORITY } from './planner.js';
export { studioFileName } from './studio.js';
export { CHANNEL, LABEL, DISCLAIMER, PROGRAMMES, staff } from './channel.js';
