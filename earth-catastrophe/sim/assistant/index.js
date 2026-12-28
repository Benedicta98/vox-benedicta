// The natural-language assistant (observer layer). Rule based, bilingual, fully offline.
//
//   const a = new Assistant({ game });
//   const r = a.ask('Mi a helyzet Japánban?', { lang: 'hu' });
//   // { intent, lang, label, text, blocks[], actions[], suggestions[] }
//
// `ask` answers at once (a plain value). With setBackend(fn) it returns a Promise: fn gets
// { text, lang, context, local } and may return a string or { text }; anything else, or an
// error, falls back to the built-in answer. A backend can only rephrase the text — blocks and
// actions always come from the built-in engine.
//
// intents   help | time | scenario | compare | chart | report | options | order | spawn |
//           navigate | explain | numbers | ranking | news | situation | unknown
// blocks    { type:'table', title, columns, rows } · { type:'chart', title, series:[{label,ticks,values}] }
//           { type:'report', title, lead, sections, markdown } · { type:'list', title, items }
// actions   { type:'focus', lat, lon, altitudeKm } · { type:'focusEvent', id } · { type:'command', command, payload }
//           { type:'spawn', eventType, lat, lon, params } · { type:'scenario', id } · { type:'seek', tick }
//           { type:'speed', index } · { type:'pause' } · { type:'play' } · { type:'fork' }
//           All have `label`. `executed` (and `done`) = already carried out, because the sentence was
//           an explicit order; every other action waits for execute(action) or the user interface.
//
// Questions never change anything. Loading a scenario is always only offered, since it would
// discard the running game; so are jumps far ahead, which take long to simulate.

import { EVENT_TYPES } from '../core/event-types.js';
import { LABEL } from '../news/channel.js';
import { fmtNum, fmtDuration } from '../news/format.js';
import { distanceKm, tollOf } from '../news/facts.js';
import { METRICS } from './lexicon.js';
import { norm, any, findPlaces, findEventType, findMetrics, findTick, plainNumber, numberFor, guessLang } from './understand.js';
import * as A from './answers.js';
import { options, readOrder, commandAction, paramText, targetName, costText, localized } from './crisis.js';

const MAX_JUMP = 60 * 24;
const STORMS = ['tropical_cyclone', 'thunderstorm', 'blizzard', 'tornado_outbreak'];
const SPEED_LABEL = { hu: ['1 óra / mp', '6 óra / mp', '1 nap / mp', '1 hét / mp', '1 hónap / mp'], en: ['1 hour / s', '6 hours / s', '1 day / s', '1 week / s', '1 month / s'] };

const W = {
  question: ['mi$', 'mik$', 'mit$', 'mennyi', 'hany$', 'hanyan', 'miert', 'hogyan', 'hogy$', 'melyik', 'mikor', 'hol$', 'kell e', 'lehet', 'erdemes', 'mi lenne', 'mi lett volna', 'mi tortenne', 'ha$', 'what', 'why', 'how', 'which', 'when', 'where', 'should', 'would', 'could i', 'can i', 'is it', 'if$', 'kellene', 'nem$', 'ne$', 'don t', 'do not', 'not$'],
  help: ['segitseg$', 'sugo', 'help$', 'mit tudsz', 'miben segit', 'hogyan mukod', 'what can you do', 'how do i use', 'mit kerdezhet', 'what can i ask'],
  pause: ['szunet', 'szuneteltes', 'allitsd meg', 'alljon meg', 'allj$', 'allj meg', 'megallit', 'pause', 'stop$', 'freeze', 'halt$'],
  play: ['folytas', 'folytat', 'mehet$', 'indulhat', 'inditsd el', 'inditsd a szimulacio', 'inditsd ujra', 'resume', 'continue', 'unpause', 'play$', 'run the simulation', 'start the simulation', 'start the clock'],
  faster: ['gyorsits', 'gyorsabb', 'faster', 'speed up'],
  slower: ['lassits', 'lassabb', 'slower', 'slow down'],
  speed: ['sebesseg', 'tempo', 'speed', 'masodpercenkent', 'per second'],
  jump: ['ugorj', 'ugorjunk', 'ugras', 'menj', 'menjunk', 'lepj', 'lepjunk', 'tekerj', 'terj', 'vissza', 'jump', 'go to', 'go back', 'rewind', 'skip', 'seek', 'fast forward', 'advance', 'vigyel'],
  scenario: ['forgatokonyv', 'szcenario', 'scenario'],
  load: ['toltsd', 'toltsuk', 'tolts', 'betolt', 'jatsszuk', 'jatszd', 'load'],
  start: ['indits', 'inditsd', 'inditsunk', 'kezdjuk', 'start', 'launch', 'begin', 'okozz', 'csinalj', 'hozz letre', 'legyen egy', 'spawn', 'trigger', 'create', 'cause a', 'cause an', 'unleash', 'szabaditsd'],
  compare: ['hasonlits', 'osszehasonlit', 'osszevet', 'vesd ossze', 'compare', 'comparison', 'versus', 'vs$', 'idovonalak', 'elagazasok', 'branches', 'timelines'],
  chart: ['abra', 'abrazol', 'grafikon', 'diagram', 'gorbe', 'rajzol', 'chart', 'graph', 'plot', 'idosor', 'trend', 'curve'],
  report: ['jelentes', 'riport', 'report', 'briefing', 'write up'],
  options: ['mentsem', 'mentsuk', 'mentheted', 'segithetek', 'how do i save', 'how can i save', 'how can i help', 'how do we save', 'mit tegyek', 'mit tegyunk', 'mit tehet', 'mit lehet tenni', 'mit kell ten', 'mi a teendo', 'teendo', 'mit javasol', 'javasol', 'javaslat', 'lehetosegeim', 'lehetosegek', 'milyen lehetoseg', 'milyen intezked', 'tanacs', 'what should i do', 'what should we do', 'what can i do', 'what can we do', 'options', 'advice', 'advise', 'recommend', 'suggest', 'what are my', 'interventions', 'what now'],
  explain: ['miert', 'mi okoz', 'mi valtott', 'okoz', 'oka$', 'okai', 'okat$', 'minek a kovetkez', 'kovetkezmeny', 'lancolat', 'elozmeny', 'magyarazd', 'hogyan alakult', 'mitol', 'why', 'cause', 'explain', 'chain', 'led to', 'consequence', 'how did', 'triggered', 'because'],
  nav: ['vigyel', 'vidd', 'mutasd', 'mutass', 'ugorj', 'menj', 'repulj', 'replj', 'hol van', 'hol tart', 'kozelits', 'fokuszalj', 'take me', 'show', 'go to', 'fly', 'zoom', 'where is', 'where s', 'focus', 'bring me', 'navigate'],
  news: ['hirek', 'hireket', 'hirado', 'fohir', 'news', 'headline'],
  situation: ['helyzet', 'mi tortenik', 'mi tortent', 'mi zajlik', 'mi ujsag', 'mi van', 'hogy all', 'osszefoglal', 'foglald ossze', 'allapot', 'mi folyik', 'attekint', 'situation', 'what is happening', 'what s happening', 'what happened', 'what is going on', 'what s going on', 'status', 'summary', 'summarise', 'summarize', 'overview', 'tell me about', 'how is', 'mesel'],
  worst: ['legnagyobb', 'legsulyosabb', 'legrosszabb', 'legpusztitobb', 'leghalalosabb', 'worst', 'biggest', 'largest', 'deadliest', 'most serious', 'most severe'],
  latest: ['legutobbi', 'utolso', 'legujabb', 'legfrissebb', 'latest', 'most recent', 'last$', 'newest'],
  past: ['volt$', 'lezarult', 'korabbi', 'elmult', 'previous', 'past$', 'ended', 'was the'],
  here: ['itt$', 'ide$', 'ez$', 'ezt$', 'ennek', 'ez a', 'kivalasztott', 'this$', 'here$', 'selected', 'it$'],
  which: ['melyik orszag', 'mely orszag', 'melyik allam', 'which countr', 'what country', 'orszagok szerint', 'by country', 'rangsor', 'rank', 'legerintettebb', 'hardest hit', 'worst hit', 'most affected', 'legjobban erintett', 'leginkabb erintett'],
};

export class Assistant {
  constructor({ game }) {
    this.game = game;
    this._backend = null;
    this._lastEvent = -1;
  }

  /** Optional external language model; null switches it off (the default). */
  setBackend(fn) {
    this._backend = typeof fn === 'function' ? fn : null;
  }

  ask(text, { lang } = {}) {
    const original = String(text ?? '').slice(0, 1000), n = norm(original);
    const l = lang === 'hu' || lang === 'en' ? lang : this.game.lang === 'hu' || this.game.lang === 'en' ? this.game.lang : guessLang(original, n);
    const local = this._answer(original, n, l);
    if (!this._backend) return local;
    const context = { date: this.game.sim ? this.game.sim.date.toISOString() : null, situation: this.game.sim ? A.worldSituation(A.makeTools(this.game.sim, l)).text : '', label: LABEL[l] };
    return Promise.resolve().then(() => this._backend({ text: original, lang: l, context, local: JSON.parse(JSON.stringify(local)) }))
      .then((r) => { const s = typeof r === 'string' ? r : r && r.text; return typeof s === 'string' && s.trim() ? { ...local, text: s.trim(), external: true } : local; }, () => local);
  }

  /** Carries out an action returned by ask(). Returns true when it was done. */
  execute(a) {
    const g = this.game;
    switch (a && a.type) {
      case 'focus': if (a.selection && g.select) g.select(a.selection); g.focus(a.lat, a.lon, a.altitudeKm); return true;
      case 'focusEvent': { const ev = g.sim.events.get(a.id); if (!ev) return false; g.focusEvent(ev); return true; }
      case 'command': g.command(a.command, a.payload); return true;
      case 'spawn': g.spawn(a.eventType, a.lat, a.lon, a.params || {}, a.name); return true;
      case 'scenario': g.newGame({ scenarioId: a.id, variantId: a.variantId || null }); return true;
      case 'seek': g.seek(a.tick); return true;
      case 'speed': g.setSpeed(a.index); if (a.paused !== undefined) g.setPaused(a.paused); return true;
      case 'pause': g.setPaused(true); return true;
      case 'play': g.setPaused(false); return true;
      case 'fork': g.fork(a.name); return true;
      default: return false;
    }
  }

  // ---- understanding ---------------------------------------------------------------------

  _answer(original, n, lang) {
    const g = this.game, hu = lang === 'hu', T = (h, e) => (hu ? h : e);
    const done = (intent, r) => ({ intent, lang, label: LABEL[lang], text: r.text.replace(/\.\.(?!\.)/g, '.'), blocks: r.blocks || [], actions: r.actions || [], suggestions: r.suggestions || this._suggest(lang, intent) });
    if (!g.sim) {
      const s = this._scenario(n, lang, true);
      return done(s ? 'scenario' : 'unknown', s || { text: T('Még nem fut szimuláció. Indíts új játékot vagy tölts be egy forgatókönyvet.', 'No simulation is running yet. Start a new game or load a scenario.') });
    }
    const sim = g.sim, t = A.makeTools(sim, lang);
    if (!n.trim()) return done('unknown', this._unknown(t));
    const question = /\?/.test(original) || any(n, W.question);
    const places = findPlaces(sim.world, n, original), place = places[0] || null;
    const type = findEventType(n), metrics = findMetrics(n), tick = findTick(n, original, sim);
    const ctx = { original, n, lang, t, T, question, places, place, type, metrics, tick, done };
    if (any(n, W.help) && !place && !type) return done('help', this._help(t));

    if (!place && !type && !metrics.length && any(n, ['kosz$', 'koszon', 'koszi', 'thanks', 'thank you', 'szia', 'hello$', 'hali$', 'udv', 'jo napot', 'hi$', 'good morning'])) return done('help', { text: T('Szia! Kérdezz a szimuláció helyzetéről, az okokról vagy a számokról, vagy kérj tanácsot; alább van néhány ötlet.', 'Hello! Ask about the state of the simulation, its causes or its figures, or ask for advice; a few ideas are below.') });

    const time = this._time(ctx);
    if (time) return done('time', time);

    const wantsScenario = any(n, W.scenario);
    if (wantsScenario || (any(n, W.load) && !metrics.length)) return done('scenario', this._scenario(n, lang, true));

    if (any(n, W.compare)) {
      const areas = places.filter((p) => p.kind !== 'volcano');
      return done('compare', areas.length >= 2 ? A.comparePlaces(t, areas.slice(0, 4), metrics) : A.compareBranches(t, g.timeline, metrics));
    }
    if (any(n, W.chart)) {
      const scopes = places.filter((p) => p.kind !== 'volcano');
      return done('chart', A.chart(t, metrics.length ? metrics : [METRICS.find((m) => m.id === (type === 'epidemic' ? 'infectious' : 'deaths'))], scopes.length ? scopes.slice(0, 4) : [{ kind: 'world' }]));
    }
    if (any(n, W.options)) return done('options', options(t, place || this._selected('place')));

    const start = any(n, W.start) && type && !question;
    const known = any(n, W.start) && !question ? this._scenario(n, lang, false) : null;
    if (known && known.score >= 4) return done('scenario', known);
    if (start && (place || any(n, W.here))) return done('spawn', this._spawn(ctx));
    if (known) return done('scenario', known);
    if (start) return done('spawn', { text: T('Hol történjen? Nevezz meg egy várost vagy országot is, például: „Indíts 7-es földrengést Tokió közelében”.', 'Where should it happen? Name a city or country as well, for example: “Start a magnitude 7 earthquake near Tokyo”.') });

    if (any(n, W.report)) { const ev = type || / #\d/.test(n) ? this._event(ctx) : null; return done('report', type && !ev ? this._noEvent(ctx) : A.report(t, ev ? null : place, ev)); }

    const order = !metrics.some((m) => question && m) || !question ? this._order(ctx) : null;
    if (order) return done(order.intent, order);

    if (any(n, W.explain)) {
      const ev = this._event(ctx) || (!type && !place ? this._selected('event') || sim.events.get(this._lastEvent) || A.topEvents(sim, 1)[0] : null);
      if (!ev) return done('explain', this._noEvent(ctx));
      this._lastEvent = ev.id;
      return done('explain', A.explainEvent(t, ev));
    }
    if (any(n, W.which)) return done('ranking', A.ranking(t, metrics[0] || METRICS.find((m) => m.id === (type === 'epidemic' ? 'infectious' : 'deaths'))));
    if (any(n, W.news)) { const r = this._news(t); if (r) return done('news', r); }

    const nav = any(n, W.nav) && !any(n, W.situation) && !metrics.length;
    if (nav && (place || type || / #\d/.test(n))) return done('navigate', this._navigate(ctx));

    if (metrics.length) {
      let scope = place && place.kind !== 'volcano' ? place : null;
      const ofEvent = metrics.some((m) => ['deaths', 'displaced', 'injured', 'lossUsd', 'infectious'].includes(m.id));
      if ((type || / #\d/.test(n)) && ofEvent) {
        const ev = this._event(ctx);
        if (ev) { scope = { kind: 'event', ev }; this._lastEvent = ev.id; } else if (type !== 'epidemic') return done('numbers', this._noEvent(ctx));
      }
      if (tick !== null && tick > sim.tick + 12) return done('numbers', { text: T(`Ez a nap (${t.date(tick)}) még nincs szimulálva, ezért nem tudok róla adatot mondani. Jövőbeli számot nem találok ki.`, `That day (${t.date(tick)}) has not been simulated yet, so I have no figure for it, and I will not make one up.`), actions: [this._seekAction(t, tick)] });
      return done('numbers', A.numbers(t, metrics, scope || (any(n, W.here) && this._selected('place')) || (metrics.every((m) => m.world === false) && this._playerCountry()) || { kind: 'world' }, tick));
    }
    if (type || / #\d/.test(n)) {
      const ev = this._event(ctx);
      if (!ev) return done('situation', this._noEvent(ctx));
      this._lastEvent = ev.id;
      return done('situation', A.eventSituation(t, ev));
    }
    const named = this._byName(sim, n);
    if (named) { this._lastEvent = named.id; return done('situation', A.eventSituation(t, named)); }
    if (place) {
      if (place.kind === 'country') return done('situation', A.countrySituation(t, place));
      if (place.kind === 'city') return done('situation', A.citySituation(t, place));
      const ev = sim.events.active.find((e) => e.type === 'volcanic_eruption' && distanceKm(e, place) < 60);
      return done('situation', ev ? A.eventSituation(t, ev) : { text: t.S(T(`a vulkán (${t.placeName(place)}) jelenleg nem tör ki a szimulációban`, `the volcano ${t.placeName(place)} is not erupting in the simulation at present`)), actions: [A.focusAction(t, place)] });
    }
    if (any(n, W.situation)) {
      const ev = any(n, W.here) ? this._selected('event') : null, sel = any(n, W.here) ? this._selected('place') : null;
      return done('situation', ev ? A.eventSituation(t, ev) : sel ? (sel.kind === 'country' ? A.countrySituation(t, sel) : A.citySituation(t, sel)) : A.worldSituation(t));
    }
    if (any(n, W.worst)) { const ev = A.topEvents(sim, 1)[0]; if (ev) return done('situation', A.eventSituation(t, ev)); }
    return done('unknown', this._unknown(t));
  }

  /** The current selection as an event or as a place, or null. */
  _selected(what) {
    const s = this.game.selection, sim = this.game.sim;
    if (!s) return null;
    if (what === 'event') return s.kind === 'event' ? sim.events.get(s.id) : null;
    const o = s.kind === 'city' ? sim.world.cities[s.id] : s.kind === 'country' ? sim.world.countries[s.id] : null;
    return o ? { kind: s.kind, id: s.id, lat: o.lat, lon: o.lon } : null;
  }

  _playerCountry() {
    const { config, world } = this.game.sim, p = config.player, id = p && p.kind === 'country' ? p.id : p && p.kind === 'city' ? world.cityCountry[p.id] : -1;
    return id >= 0 ? { kind: 'country', id, lat: world.countries[id].lat, lon: world.countries[id].lon } : null;
  }

  /** Storms, epidemics and volcanoes by their own names. */
  _byName(sim, n) {
    const active = sim.events.active;
    for (const list of [active, sim.events.archive]) for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      for (const x of [e.params.name, e.params.volcanoName, e.type === 'epidemic' ? e.params.pathogenName : '', e.type === 'tropical_cyclone' ? e.name : '']) {
        const k = typeof x === 'string' ? norm(x).trim() : '';
        if (k.length >= 4 && n.includes(` ${k}`)) return e;
      }
    }
    return null;
  }

  /** The event a sentence means, or null. A named place narrows it down strictly. */
  _event({ n, type, place, t }) {
    const sim = t.sim, m = / #(\d+)/.exec(n);
    if (m) return sim.events.get(Number(m[1]));
    const named = this._byName(sim, n);
    if (named && (!type || named.type === type)) return named;
    const types = !type ? null : / (vihar|storm)/.test(n) ? STORMS : [type];
    const near = (e) => {
      if (!place) return true;
      if (place.kind === 'country') return A.inCountry(sim, e, place.id);
      return (e.cityDeaths && e.cityDeaths[place.id] !== undefined) || (e.threats || []).some((x) => x.city === place.id) || distanceKm(e, place) <= Math.max(300, e.radiusKm * 1.5);
    };
    const ok = (e) => (!types || types.includes(e.type)) && near(e);
    const byLatest = any(n, W.latest), weight = (e) => (byLatest ? e.startTick * 10 : 0) + Math.min(1, tollOf(e) / 1000) + e.severity;
    const best = (list) => list.filter(ok).sort((a, b) => weight(b) - weight(a) || b.id - a.id)[0] || null;
    if (!types && !place) return null;
    const sel = this._selected('event');
    if (sel && ok(sel) && !byLatest && !any(n, W.worst)) return sel;
    if (any(n, W.past) || byLatest) return best([...sim.events.active, ...sim.events.archive]);
    return best(sim.events.active) || best(sim.events.archive);
  }

  _noEvent({ t, type, place, T }) {
    const name = type ? (t.hu ? EVENT_TYPES[type].label.hu : EVENT_TYPES[type].label.en).toLowerCase() : T('ilyen esemény', 'such event');
    const where = place ? ` (${t.placeName(place)})` : '', top = A.topEvents(t.sim, 3);
    return {
      text: `${t.S(T(`ilyen eseményt nem találok a szimulációban: ${name}${where}`, `I find no such event in the simulation: ${name}${where}`))}${top.length ? ` ${t.S(T(`ami most zajlik: ${t.join(top.map((e) => t.phrase(e)))}`, `what is happening now: ${t.join(top.map((e) => t.phrase(e)))}`))}` : ''}`,
      actions: top.map((e) => A.focusEventAction(t, e)),
    };
  }

  // ---- acting ------------------------------------------------------------------------------

  /** Runs an action because the sentence ordered it, and marks it. */
  _run(a) {
    const ok = this.execute(a);
    return ok ? { ...a, executed: true, done: true } : a;
  }

  _seekAction(t, tick) {
    return { type: 'seek', tick: Math.max(0, tick), label: t.T(`Ugrás: ${t.date(Math.max(0, tick))}`, `Jump to ${t.date(Math.max(0, tick))}`) };
  }

  _time({ n, t, T, question, tick, metrics, type, place }) {
    const g = this.game, sim = t.sim;
    const calm = !question || any(n, W.jump);
    if (any(n, ['milyen nap', 'hanyadika', 'mennyi az ido', 'mi a datum', 'what date', 'what day', 'what time', 'current date'])) return { text: t.S(T(`a szimulációban most ${t.date(sim.tick)}, a futás ${fmtNum(Math.floor(sim.tick / 24) + 1, 'hu')}. napja`, `the simulation is at ${t.date(sim.tick)}, day ${fmtNum(Math.floor(sim.tick / 24) + 1, 'en')} of the run`)) };
    if (!calm || (metrics.length && !any(n, W.jump) && !any(n, W.speed))) return null;
    const speed = any(n, W.speed), fast = any(n, W.faster), slow = any(n, W.slower);
    if (speed || fast || slow) {
      const units = [['honap', 'month'], ['het', 'week'], ['nap', 'day'], ['ora', 'hour']], u = units.findIndex((w) => any(n, w));
      const i = u === 0 ? 4 : u === 1 ? 3 : u === 2 ? 2 : u === 3 ? ((numberFor(n, ['ora', 'hour']) || 1) >= 4 ? 1 : 0) : any(n, ['maxim', 'legnagyobb sebes', 'leggyorsabb', 'fastest', 'full speed']) ? 4 : any(n, ['leglassabb', 'slowest', 'minim']) ? 0 : fast ? Math.min(4, (g.speedIndex ?? 1) + 1) : slow ? Math.max(0, (g.speedIndex ?? 1) - 1) : -1;
      if (i < 0) return { text: T('Milyen gyorsan teljen az idő?', 'How fast should time pass?'), actions: SPEED_LABEL[t.lang].map((label, index) => ({ type: 'speed', index, label })) };
      const a = this._run({ type: 'speed', index: i, label: SPEED_LABEL[t.lang][i] });
      return { text: T(`A sebesség beállítva: ${SPEED_LABEL.hu[i]}.`, `Speed set to ${SPEED_LABEL.en[i]}.`), actions: [a] };
    }
    if (tick !== null && any(n, W.jump) && !type) {
      const goal = Math.max(0, tick), a = this._seekAction(t, goal);
      if (goal - sim.tick > MAX_JUMP) return { text: T(`Ez ${fmtDuration(goal - sim.tick, 'hu')} előre a mostani naphoz képest; végig kell számolni, ami eltarthat egy ideig. Ha biztosan ezt szeretnéd, indítsd el a gombbal.`, `That is ${fmtDuration(goal - sim.tick, 'en')} ahead; every hour has to be simulated, which may take a while. Use the button if you are sure.`), actions: [{ ...a, confirm: true }] };
      const from = sim.tick, r = this._run(a);
      return { text: `${tick < 0 ? T('A szimuláció ennél később kezdődött, ezért a legelejére ugrottam. ', 'The simulation began later than that, so I went to its very beginning. ') : ''}${T(`Az időpont: ${t.date(goal)}.`, `The date is now ${t.date(goal)}.`)}${goal < from ? T(' Ha innen új döntést hozol, külön idővonal indul, és az eredeti is megmarad.', ' If you decide differently from here, a separate timeline starts and the original is kept.') : ''}`, actions: [r] };
    }
    if (any(n, W.pause) && !type && !place) return { text: T('Megállítottam a szimulációt.', 'The simulation is paused.'), actions: [this._run({ type: 'pause', label: T('Szünet', 'Pause') })] };
    if (any(n, W.play) && !type && !place) return { text: T('Folytatódik a szimuláció.', 'The simulation is running.'), actions: [this._run({ type: 'play', label: T('Folytatás', 'Resume') })] };
    if (any(n, ['agaztasd', 'elagazas indit', 'uj idovonal', 'uj elagazas', 'fork$', 'new branch', 'new timeline'])) return { text: T('Új elágazást indítottam a mostani pillanatból.', 'I forked the timeline at this moment.'), actions: [this._run({ type: 'fork', label: T('Elágazás', 'Fork') })] };
    return null;
  }

  _scenario(n, lang, always) {
    const T = (h, e) => (lang === 'hu' ? h : e), list = this.game.scenarios || [];
    const words = n.trim().split(' ').filter((w) => (w.length >= 4 || /^\d{4}$/.test(w)) && !any(` ${w} `, [...W.scenario, ...W.load, ...W.start]) && !['about', 'with', 'that', 'this', 'legyen', 'kerem', 'please', 'game', 'jatek', 'jatekot'].includes(w));
    const common = ['foldreng', 'earthquake', 'szokoar', 'tsunami', 'cunami', 'kitores', 'eruption', 'hurrik', 'hurric', 'tajfun', 'typhoon', 'mult', 'today', 'vilagjarvany', 'pandemic', 'meteor', 'event', 'esemeny', 'nagy', 'great', 'nyar'];
    let best = null, score = 0;
    for (const s of list) {
      const keys = norm(`${s.title.hu} ${s.title.en} ${s.id}`).trim().split(' ').filter((k) => k.length >= 4);
      let sc = 0;
      for (const w of words) {
        const hit = keys.some((k) => k === w || (k.length >= 4 && w.startsWith(k.slice(0, Math.max(4, k.length - 1)))) || (w.length >= 5 && k.startsWith(w.slice(0, Math.max(5, w.length - 3)))));
        if (hit) sc += common.some((x) => w.startsWith(x)) ? 1 : 2;
      }
      if (sc > score) { score = sc; best = s; }
    }
    const act = (s) => ({ type: 'scenario', id: s.id, label: localized(s.title, lang), describe: localized(s.summary || '', lang), confirm: true });
    if (best && score >= (always ? 1 : 2)) {
      return { score, text: T(`Ezt a forgatókönyvet találtam: ${localized(best.title, 'hu')}. ${localized(best.summary || '', 'hu')} A betöltés lezárja a mostani játékot, ezért csak a gombbal indítom el.`, `I found this scenario: ${localized(best.title, 'en')}. ${localized(best.summary || '', 'en')} Loading it ends the current game, so it starts only when you press the button.`).replace(/\s+/g, ' '), actions: [act(best)], suggestions: this._suggest(lang, 'scenario') };
    }
    if (!always) return null;
    return { text: list.length ? T('Ilyen nevű forgatókönyvet nem találtam. Ezek közül választhatsz:', 'I found no scenario by that name. You can choose from these:') : T('Nincs betölthető forgatókönyv.', 'There is no scenario to load.'), blocks: list.length ? [{ type: 'list', title: T('Forgatókönyvek', 'Scenarios'), items: list.map((s) => localized(s.title, lang)) }] : [], actions: list.slice(0, 5).map(act) };
  }

  _spawn({ n, t, T, type, place }) {
    const sim = t.sim, at = place || this._selected('place');
    if (!at) return { text: T('Hol történjen? Nevezz meg egy várost vagy országot.', 'Where should it happen? Name a city or a country.') };
    const info = EVENT_TYPES[type], params = {}, num = plainNumber(n);
    const main = { earthquake: 'magnitude', volcanic_eruption: 'vei', tropical_cyclone: 'category' }[type], d = main && info.params[main];
    if (d && num !== null && num >= (d.min ?? -Infinity) && num <= (d.max ?? Infinity)) params[main] = num;
    const a = { type: 'spawn', eventType: type, lat: at.lat, lon: at.lon, params, label: `${t.hu ? info.label.hu : info.label.en} – ${t.placeName(at)}` };
    const free = !sim.config.mode || sim.config.mode === 'sandbox';
    if (!free) return { text: T(`Ebben a játékmódban nem indítok magamtól eseményt. Ha mégis ezt szeretnéd, a gombbal megteheted: ${a.label}.`, `In this game mode I do not start events by myself. If you still want it, use the button: ${a.label}.`), actions: [{ ...a, confirm: true }] };
    const extra = main && params[main] !== undefined ? ` (${(t.hu ? d.label.hu : d.label.en).toLowerCase()}: ${fmtNum(params[main], t.lang, Number.isInteger(params[main]) ? 0 : 1)})` : '';
    return { text: T(`Elindítottam: ${a.label}${extra}. A szimuláció következő órájában kezdődik.`, `Started: ${a.label}${extra}. It begins in the next simulated hour.`), actions: [this._run(a), A.focusAction(t, at)] };
  }

  /** A crisis command, or null when the sentence is not about one. */
  _order(ctx) {
    const { n, t, T, question, place } = ctx, o = readOrder(t, n, place);
    if (!o) return null;
    // a noun alone ("kórház", "vakcina") is not an order: that needs a verb asking for it
    const verb = any(n, ['bovits', 'novel', 'nyiss', 'nyissunk', 'epits', 'kitelepit', 'kuldj', 'vezess be', 'vezessunk', 'rendelj', 'rendeld', 'hirdess', 'inditsd', 'indits', 'finanszirozz', 'finanszirozd', 'tamogas', 'adj', 'adjunk', 'kerj', 'legyen', 'allits', 'emeld', 'zard', 'zarj', 'szigorits', 'enyhits', 'oldd', 'evakual', 'telepits', 'uritsd', 'menekits', 'menekitsd', 'riaszd', 'riassz', 'figyelmeztes', 'javitsd', 'javitsuk', 'allitsd helyre', 'terits', 'segits', 'segitsunk', 'hozz', 'vess be', 'koltsunk', 'add', 'expand', 'increase', 'raise', 'open', 'build', 'send', 'impose', 'introduce', 'order', 'declare', 'launch', 'start', 'fund', 'support', 'give', 'request', 'ask for', 'set', 'lift', 'tighten', 'ease', 'evacuate', 'warn', 'alert', 'issue', 'repair', 'restore', 'deflect', 'rebuild', 'help the', 'deploy', 'spend', 'appeal']);
    const offer = question || !verb;
    if (!verb && (question || ctx.metrics.length || ctx.type || any(n, W.nav) || any(n, W.situation) || any(n, W.explain) || any(n, W.news))) return null;
    if (o.unavailable) return offer ? null : { intent: 'order', text: T('Ezt az intézkedést a mostani szerepedben vagy ebben a szimulációban nem lehet elrendelni.', 'This measure is not available in your present role or in this simulation.'), actions: [] };
    const label = localized(o.cmd.label, t.lang);
    if (o.missing) return offer ? null : { intent: 'order', text: o.missing === 'event' ? T(`${label}: most nincs olyan esemény, amelyre vonatkozhatna.`, `${label}: there is no event it could apply to right now.`) : T(`${label}: nevezd meg azt is, hol – ${o.missing === 'city' ? 'melyik városban' : 'melyik országban'}.`, `${label}: tell me where as well – in which ${o.missing}.`), actions: [] };
    const a = commandAction(t, o.cmd, o.payload), set = paramText(t, o.cmd, o.payload), cost = costText(t, o.cmd, o.payload);
    if (offer) return { intent: 'options', text: t.S(T(`${label}, ${targetName(t, o.cmd, o.payload)}: ${localized(o.cmd.describe, 'hu')} ${set ? `Beállítás: ${set}. ` : ''}Költség: ${cost}. Magamtól nem rendelem el; ha szeretnéd, a gombbal megteheted`, `${label}, ${targetName(t, o.cmd, o.payload)}: ${localized(o.cmd.describe, 'en')} ${set ? `Settings: ${set}. ` : ''}Cost: ${cost}. I do not order it on my own; use the button if you want it`)), actions: [a] };
    const g = this.game, before = g.timeline && g.timeline.current ? g.timeline.current.id : null, r = this._run(a);
    const forked = before !== null && g.timeline.current.id !== before;
    return { intent: 'order', text: `${t.S(T(`kiadtam az utasítást: ${a.label}${set ? ` (${set})` : ''}`, `order given: ${a.label}${set ? ` (${set})` : ''}`))} ${T(`Költség: ${cost}. A szimuláció következő órájában lép életbe.`, `Cost: ${cost}. It takes effect in the next simulated hour.`)}${forked ? T(' Mivel a múltban hoztad a döntést, új idővonal indult.', ' As you decided this in the past, a new timeline has started.') : ''}`, actions: [r] };
  }

  _navigate(ctx) {
    const { t, T, type, place, n } = ctx, wantsEvent = type || / #\d/.test(n);
    if (wantsEvent) {
      const ev = this._event(ctx);
      if (!ev) return this._noEvent(ctx);
      this._lastEvent = ev.id;
      return { text: T(`Mutatom: ${t.title(ev)}.`, `Showing: ${t.title(ev)}.`), actions: [this._run(A.focusEventAction(t, ev))] };
    }
    return { text: T(`Odaviszlek: ${t.placeName(place)}.`, `Taking you there: ${t.placeName(place)}.`), actions: [this._run(A.focusAction(t, place))] };
  }

  _news(t) {
    const desk = this.game.desk;
    if (!desk || !desk.latest) return null;
    const list = desk.latest(5).slice().reverse().map((s) => desk.render(s, t.lang));
    if (!list.length) return { text: t.T('A csatornának még nincs híre.', 'The channel has no story yet.') };
    return { text: `${list[0].headline}. ${list[0].lead}`, blocks: [{ type: 'list', title: t.T('Legfrissebb hírek', 'Latest news'), items: list.map((r) => `${r.dateline}: ${r.headline}`) }], actions: list.filter((r) => r.mapFocus).slice(0, 2).map((r) => ({ type: 'focus', lat: r.mapFocus.lat, lon: r.mapFocus.lon, altitudeKm: r.mapFocus.altitudeKm, label: r.lowerThird })) };
  }

  _help(t) {
    return {
      text: t.T('Kérdezhetsz a világ, egy ország, egy város vagy egy esemény helyzetéről, az okokról és a számokról; kérhetsz ábrát, jelentést, összehasonlítást vagy tanácsot válsághelyzetben; és irányíthatod a térképet, az időt, a forgatókönyveket. Kérdésre soha nem változtatok semmin, csak egyértelmű utasításra.', 'You can ask about the state of the world, a country, a city or an event, about causes and figures; ask for a chart, a report, a comparison or advice in a crisis; and control the map, the clock and the scenarios. A question never changes anything, only a clear order does.'),
      blocks: [{ type: 'list', title: t.T('Példák', 'Examples'), items: t.hu ? ['Mi a helyzet a világban?', 'Hány halálos áldozat van Japánban?', 'Miért alakult ki az áramszünet?', 'Mit tegyek most?', 'Vigyél Tokióba', 'Ugorj a 20. napra', 'Rajzolj grafikont a halálos áldozatokról', 'Készíts jelentést', 'Telepítsd ki Manila lakosságának 50 százalékát', 'Töltsd be a Pinatubo forgatókönyvet', 'Hasonlítsd össze az idővonalakat'] : ['What is happening in the world?', 'How many deaths are there in Japan?', 'Why did the blackout happen?', 'What should I do now?', 'Take me to Tokyo', 'Jump to day 20', 'Draw a chart of deaths', 'Write a report', 'Evacuate 50 percent of Manila', 'Load the Pinatubo scenario', 'Compare the timelines'] }],
    };
  }

  _unknown(t) {
    return { text: t.T('Ezt nem értettem, és nem szeretnék találgatni. Próbáld meg másképp, vagy válassz az alábbiak közül.', 'I did not understand that, and I would rather not guess. Try putting it differently, or pick one of these.') };
  }

  _suggest(lang, intent) {
    const hu = lang === 'hu', sim = this.game.sim, out = [];
    const top = sim ? A.topEvents(sim, 1, (e) => !(EVENT_TYPES[e.type] || {}).global)[0] : null;
    if (top) {
      const t = A.makeTools(sim, lang), nm = (hu ? EVENT_TYPES[top.type].label.hu : EVENT_TYPES[top.type].label.en).toLowerCase();
      if (intent !== 'explain') out.push(hu ? `Mi okozta ezt: ${nm} (#${top.id})?` : `What caused the ${nm} (#${top.id})?`);
      if (top.country >= 0 && intent !== 'numbers') out.push(hu ? `Hány halálos áldozat van itt: ${t.country(top.country)}?` : `How many deaths are there in ${t.countryIn(top.country)}?`);
    }
    if (intent !== 'options' && sim) out.push(hu ? 'Mit tegyek most?' : 'What should I do now?');
    if (intent !== 'situation') out.push(hu ? 'Mi a helyzet a világban?' : 'What is happening in the world?');
    if (intent !== 'chart') out.push(hu ? 'Rajzolj grafikont a halálos áldozatokról' : 'Draw a chart of deaths');
    if (intent !== 'help') out.push(hu ? 'Miben segíthetsz? Súgó' : 'Help');
    return out.slice(0, 4);
  }
}


