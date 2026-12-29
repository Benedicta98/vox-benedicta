// The live broadcast of the fictional news channel (picture-in-picture slot, expandable).
//
// Everything said and shown comes from the news desk (game.desk) and the simulation behind it:
// this file only stages it. Three parts:
//   script   — turns a rundown segment into cues (who says what, over which picture)
//   pictures — canvas painters for the studio, the map wall, on-location and press scenes
//   player   — queue, reading pace, interruptions, read-aloud, and the surrounding panel
//
// Other panels open a story here with game.emit('news:open', { rootId } | { storyId }).

import { h, clear, setText, setChildren, throttle } from '../dom.js';
import { iconSvg } from '../icons.js';
import { t, L, registerStrings, getLang, placeName, fmtDate, fmtInt, fmtNum, fmtCompact, fmtPct } from '../../i18n.js';
import { drawSeriesChart } from '../charts.js';
import { EVENT_TYPES, categoryColor } from './common.js';
import { trackHeads, iconButton, button, tabStrip, dateOf, seekTo } from './media-util.js';
import { CHANNEL, SPEECH_CHARS_PER_SEC } from '../../../../sim/foundation/contract.js';

registerStrings('news', {
  hu: {
    fiction: 'FIKTÍV SZIMULÁCIÓ', live: 'ÉLŐ', replay: 'ARCHÍV', utc: 'UTC',
    expand: 'Nagy nézet', shrink: 'Kis kép', minimise: 'Lecsukás', open: 'A hírcsatorna megnyitása',
    pause: 'Adás szüneteltetése', play: 'Adás folytatása', next: 'Következő hír', prev: 'Előző hír',
    speak: 'Felolvasás', speakOn: 'Felolvasás bekapcsolva', noSpeech: 'Ezen az eszközön nincs elérhető felolvasás.',
    showMap: 'Mutasd a térképen', toLive: 'Vissza az élő adáshoz', watch: 'Megnézem az adásban', jump: 'Ugrás ide',
    programme: 'Műsorrend', stories: 'Hírek', script: 'Elhangzik', thread: 'A történet előzményei és folytatása', back: 'Vissza a hírekhez',
    onAir: 'Adásban', none: 'Egyelőre nincs hír. Indítsd el az időt vagy egy eseményt – a szerkesztőség azonnal jelentkezik.',
    noThread: 'Ehhez az eseményhez nem készült híradás.', all: 'Minden műfaj', more: 'Régebbi hírek',
    quietHead: 'Figyeljük a bolygót', quietLead: 'Jelenleg nincs hírértékű esemény. Amint történik valami, adásunk élőben jelentkezik.',
    offHead: 'Az adás szünetel', offLead: 'A hírszerkesztőség nem érhető el. A mutatók közvetlenül a szimulációból érkeznek.',
    broken: 'Ez a hír nem jeleníthető meg.', location: 'Helyszín', epicentre: 'Az esemény helye',
    eta: '{n} óra múlva', schedule: 'A következő percek', later: '+{t}',
    role: { anchor: 'műsorvezető', second: 'műsorvezető', reporter: 'helyszíni tudósító', weather: 'meteorológus', medical: 'egészségügyi szerkesztő', official: 'kormányzati szóvivő', analyst: 'elemző' },
    kind: {
      breaking: 'Rendkívüli adás', update: 'Híradó', weather: 'Időjárás-jelentés', live_map: 'Élő térkép', epi_briefing: 'Járványügyi tájékoztató',
      press_conference: 'Sajtótájékoztató', studio: 'Stúdióbeszélgetés', field_report: 'Helyszíni tudósítás', daily_summary: 'Napi összefoglaló', weekly_summary: 'Heti összefoglaló',
    },
    card: { active: 'Aktív esemény', population: 'Népesség', temp: 'Hőmérsékleti eltérés', trade: 'Világkereskedelem' },
  },
  en: {
    fiction: 'FICTIONAL SIMULATION', live: 'LIVE', replay: 'ARCHIVE', utc: 'UTC',
    expand: 'Large view', shrink: 'Small picture', minimise: 'Minimise', open: 'Open the news channel',
    pause: 'Pause broadcast', play: 'Resume broadcast', next: 'Next story', prev: 'Previous story',
    speak: 'Read aloud', speakOn: 'Read-aloud is on', noSpeech: 'Read-aloud is not available on this device.',
    showMap: 'Show on map', toLive: 'Back to live', watch: 'Watch in the broadcast', jump: 'Jump there',
    programme: 'Programme', stories: 'Stories', script: 'Transcript', thread: 'How this story developed', back: 'Back to stories',
    onAir: 'On air', none: 'No news yet. Start the clock or an event – the newsroom will report at once.',
    noThread: 'There was no coverage of this event.', all: 'All formats', more: 'Older stories',
    quietHead: 'Watching the planet', quietLead: 'There is nothing newsworthy at the moment. We go live as soon as something happens.',
    offHead: 'Off air', offLead: 'The newsroom is not available. The indicators come straight from the simulation.',
    broken: 'This story cannot be shown.', location: 'Location', epicentre: 'Location of the event',
    eta: 'in {n} h', schedule: 'Coming up', later: '+{t}',
    role: { anchor: 'presenter', second: 'presenter', reporter: 'correspondent', weather: 'meteorologist', medical: 'health editor', official: 'government spokesperson', analyst: 'analyst' },
    kind: {
      breaking: 'Breaking news', update: 'News bulletin', weather: 'Weather report', live_map: 'Live map', epi_briefing: 'Epidemic briefing',
      press_conference: 'Press conference', studio: 'Studio discussion', field_report: 'On location', daily_summary: 'Daily summary', weekly_summary: 'Weekly summary',
    },
    card: { active: 'Active events', population: 'Population', temp: 'Temperature anomaly', trade: 'World trade' },
  },
});

const KIND_ICON = {
  breaking: 'siren', update: 'newspaper', weather: 'cloud-sun', live_map: 'map-pinned', epi_briefing: 'virus', press_conference: 'megaphone',
  studio: 'users', field_report: 'video', daily_summary: 'calendar', weekly_summary: 'calendar-days',
};

// kept across re-mounts (language change)
const ui = { mode: null, paused: false, speak: false, tab: 'programme', filter: '' };

export function register(shell, ctx) {
  trackHeads(ctx.game);
  shell.registerPanel({ id: 'news', icon: 'tv', title: { hu: 'Hírcsatorna', en: 'News channel' }, slot: 'pip', mount });
}

// =================================================================================================
// Script: story → cues
// =================================================================================================

const str = (v) => (v == null ? '' : typeof v === 'object' ? L(v) : String(v)).trim();
const fin = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Splits a paragraph into spoken portions of whole sentences, at most ~max characters each. */
export function portions(text, max = 190) {
  const s = str(text).replace(/\s+/g, ' ');
  if (s.length <= max) return s ? [s] : [];
  const sentences = [];
  const re = /[.!?…]["”»)]?\s+(?=["„“«(]?[A-ZÁÉÍÓÖŐÚÜŰ])/g;
  let from = 0, m;
  while ((m = re.exec(s))) { sentences.push(s.slice(from, m.index + m[0].length).trim()); from = m.index + m[0].length; }
  sentences.push(s.slice(from));
  const out = [];
  for (const x of sentences) {
    const last = out[out.length - 1];
    if (last && last.length + x.length + 1 <= max) out[out.length - 1] = `${last} ${x}`;
    else out.push(x);
  }
  return out;
}

/** Who presents a kind of programme, alternating per portion: [post, post, …]. */
const VOICES = {
  weather: ['weather'], epi_briefing: ['anchor', 'medical'], press_conference: ['anchor', 'official'],
  field_report: ['anchor', 'reporter'], studio: ['anchor', 'analyst'],
};

/** The picture behind the n-th cue when the desk does not prescribe one. */
function pictureFor(kind, i, hasPlace, hasCards, hasChart) {
  const cycle = {
    weather: ['weather', 'map'], live_map: ['map'], field_report: ['studio', 'field', 'field', 'map'],
    press_conference: ['studio', 'press'], studio: ['talk'], epi_briefing: ['studio', 'chart', 'map'],
    daily_summary: ['studio', 'cards', 'chart', 'map'], weekly_summary: ['studio', 'cards', 'chart', 'map'],
  }[kind] || ['studio', 'map', 'cards', 'studio'];
  let p = i < cycle.length ? cycle[i] : cycle.length > 1 ? cycle[1 + ((i - 1) % (cycle.length - 1))] : cycle[0];
  if (p === 'map' && !hasPlace) p = 'studio';
  if (p === 'chart' && !hasChart) p = 'cards';
  if (p === 'cards' && !hasCards) p = 'studio';
  return p;
}

const PLACE_PICTURE = { press: 'press', field: 'field' };

/**
 * The desk formats exact figures as text ("12 345 fő", "8.1 m"). For the count-up the number is
 * taken apart again; the last frame always shows the desk's own text.
 */
function counter(text) {
  const m = /^([^\d]*)(\d[\d\s\u00a0\u202f.,]*\d|\d)(.*)$/s.exec(text);
  if (!m) return null;
  const dec = getLang() === 'hu' ? ',' : '.';
  const [whole, part = ''] = m[2].split(dec);
  const num = +`${whole.replace(/[^\d]/g, '')}.${part.replace(/[^\d]/g, '') || 0}`;
  return Number.isFinite(num) && num > 0 ? { num, fmt: (v) => m[1] + fmtNum(v, part.length) + m[3], text } : null;
}

function deskCards(list) {
  if (!Array.isArray(list)) return [];
  return list.map((c) => {
    if (!c) return null;
    const [label, value, note] = Array.isArray(c) ? c : [c.label, c.value ?? c.text, c.note];
    const text = typeof value === 'number' ? fmtCompact(value) : str(value);
    return { label: str(label), text, note: str(note), count: counter(text) };
  }).filter((c) => c && c.text && c.text !== '0').slice(0, 4); // a bare zero is no graphic
}

/** Whether every word of a already stands in b (the subject line would only repeat the headline). */
function sameWords(a, b) {
  const words = (x) => x.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  const have = new Set(words(b));
  return words(a).every((w) => have.has(w));
}

function safeRender(desk, story) {
  try {
    return (desk && desk.render && desk.render(story, getLang())) || null;
  } catch (err) {
    if (!safeRender.warned) { safeRender.warned = true; console.warn('[news] story could not be rendered', err); }
    return null;
  }
}

/** Identity of a segment; the frame segments (opening, world board, closing) are re-made every tick. */
const segId = (seg) => (seg.story ? seg.story.id : seg.facts ? seg.id : `#${seg.type || seg.headline || ''}`);

/**
 * Prepares a rundown segment (or a bare story) for the player:
 * { id, story, kind, live, programme, kicker, headline, lower, place, cards, chart, cues: [{ text, say, post, name, role, look, sex, picture, cards }] }
 * Returns null when nothing presentable comes out.
 */
export function buildItem(desk, seg) {
  if (!seg) return null;
  const story = seg.story || (seg.kind && seg.facts ? seg : null);
  const r = (story && safeRender(desk, story)) || (seg.headline || seg.lines ? seg : null);
  if (!r) return null;
  const kind = seg.kind || (story && story.kind) || 'update';
  const headline = str(r.headline || r.title);
  const cards = deskCards(seg.cards || r.cards);
  const place = r.mapFocus || (story && story.map) || null;
  const cast = seg.cast || r.cast || [];
  const person = (key) => (key == null ? null : typeof key === 'object' ? key : cast[key] || (Array.isArray(cast) ? cast.find((p) => p && (p.id === key || p.post === key)) : null) || null);

  const chart = seg.chart && Array.isArray(seg.chart.points) && seg.chart.points.length > 1 ? seg.chart : null;
  const scripted = seg.lines || r.lines;
  const raw = [];
  if (Array.isArray(scripted) && scripted.length) {
    for (const c of scripted) {
      if (typeof c === 'string') raw.push({ text: c });
      else if (c) raw.push({ ...c, text: str(c.text || c.say) });
    }
  } else {
    const lead = str(r.lead);
    if (lead) raw.push({ text: lead });
    for (const b of Array.isArray(r.body) ? r.body : r.body ? [r.body] : []) {
      if (b && typeof b === 'object' && !b.hu && !b.en) raw.push({ ...b, text: str(b.text || b.say) });
      else raw.push({ text: str(b) });
    }
    if (!raw.length && headline) raw.push({ text: headline });
  }
  const voices = VOICES[kind] || (kind === 'update' ? ['second'] : ['anchor']);
  const cues = [];
  raw.forEach((c, k) => {
    const p = person(c.speaker) || person(c.post);
    const post = typeof c.speaker === 'string' && !p ? c.speaker : (p && (p.post || p.id)) || voices[Math.min(k, voices.length - 1) === k ? k : voices.length > 1 ? 1 + ((k - 1) % (voices.length - 1)) : 0];
    const own = deskCards(c.cards);
    let picture = PLACE_PICTURE[c.place] || (c.screen === 'map' ? (kind === 'weather' ? 'weather' : 'map') : c.screen === 'cards' && own.length ? 'cards' : pictureFor(kind, k, !!place, cards.length > 0, !!chart));
    if (c.place === 'studio' && (picture === 'press' || picture === 'field')) picture = 'studio'; // the anchor stays in the studio
    const roleKey = `news.role.${post}`;
    const parts = portions(c.text);
    parts.forEach((text, j) => cues.push({
      text, say: parts.length === 1 && c.say ? str(c.say) : text, post,
      name: str(c.lowerName || (p && p.name)), role: str(c.lowerRole || (p && p.role)) || (t(roleKey) === roleKey ? '' : t(roleKey)),
      sex: p && p.sex !== undefined ? (p.sex === 'f' || p.sex === 1 ? 1 : 0) : ['anchor', 'reporter', 'medical'].includes(post) ? 1 : 0,
      look: (p && fin(p.look)) || post.length * 37 + post.charCodeAt(0),
      picture, cards: own,
    }));
  });
  if (!cues.length) return null;
  return {
    id: segId(seg), story, kind, live: !!seg.live, cards, chart, place, headline, cues,
    programme: str(r.programme) || t(`news.kind.${kind}`),
    kicker: str(r.kicker) || t(`news.kind.${kind}`).toUpperCase(),
    lower: str(r.lowerThird),
    eventId: r.eventId ?? (story ? story.eventId : -1), tick: story ? story.tick : -1, rootId: story ? story.rootId : -1,
  };
}

/** What the channel shows when there is no story: planet-wide indicators from the simulation. */
function idleItem(game) {
  const sim = game.sim, off = !game.desk;
  const latest = (n) => fin(sim.metrics.latest(n));
  const card = (key, text) => ({ label: t(`news.card.${key}`), text, note: '', count: counter(text) });
  const anom = fin(sim.globals.globalTempAnom);
  const cards = [
    card('population', fmtCompact(latest('population'))), card('active', fmtInt(sim.events.active.length)),
    card('temp', `${anom > 0 ? '+' : ''}${fmtNum(anom, 1)} °C`), card('trade', fmtPct(fin(sim.globals.tradeIndex))),
  ];
  const text = t(off ? 'news.offLead' : 'news.quietLead');
  return {
    id: 'idle', story: null, kind: 'idle', live: false, idle: true, cards, chart: null, place: null, programme: CHANNEL, kicker: CHANNEL.toUpperCase(), lower: '',
    headline: t(off ? 'news.offHead' : 'news.quietHead'), eventId: -1, rootId: -1, tick: -1,
    cues: [{ text, say: text, post: 'anchor', name: '', role: t('news.role.anchor'), sex: 1, look: 134, picture: 'cards', cards: [] }],
  };
}

// =================================================================================================
// Pictures
// =================================================================================================

const TAU = Math.PI * 2;
const mod = (a, n) => ((a % n) + n) % n;
const lerp = (a, b, f) => a + (b - a) * f;
const mix = (a, b, f) => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

function makeCanvas(w, hgt) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(hgt));
  return c;
}

const TEMP_STOPS = [[-40, [92, 70, 160]], [-20, [66, 96, 190]], [0, [80, 150, 205]], [12, [88, 172, 150]], [22, [196, 186, 96]], [32, [222, 128, 62]], [45, [190, 52, 60]]];
function tempColor(v) {
  for (let i = 1; i < TEMP_STOPS.length; i++) {
    if (v <= TEMP_STOPS[i][0]) {
      const [a, ca] = TEMP_STOPS[i - 1], [b, cb] = TEMP_STOPS[i];
      return mix(ca, cb, Math.max(0, (v - a) / (b - a)));
    }
  }
  return TEMP_STOPS[TEMP_STOPS.length - 1][1];
}

/**
 * Renders a map of the simulated world (coastline from the world model's land fraction,
 * relief shading, optionally air temperature) into an off-screen canvas.
 * view = { lat, lon, spanDeg } — spanDeg is the height of the picture in degrees of latitude.
 */
function renderMap(sim, view, w, hgt, mode) {
  const cv = makeCanvas(w, hgt);
  const c = cv.getContext('2d');
  const img = c.createImageData(cv.width, cv.height);
  const { grid, layers } = sim.world;
  const land = layers.landFrac, elev = layers.elevation, temp = mode === 'temp' && sim.fields ? sim.fields.temp : null;
  const W = grid.w, H = grid.h, cell = grid.cellDeg || 180 / H;
  const kx = mapScale(view, cv.width, cv.height);
  const d = img.data;
  const sample = (arr, gx, gy) => {
    const x0 = Math.floor(gx), y0 = Math.max(0, Math.min(H - 1, Math.floor(gy))), fx = gx - x0, fy = Math.max(0, Math.min(1, gy - y0));
    const xa = mod(x0, W), xb = mod(x0 + 1, W), y1 = Math.min(H - 1, y0 + 1);
    return lerp(lerp(arr[y0 * W + xa], arr[y0 * W + xb], fx), lerp(arr[y1 * W + xa], arr[y1 * W + xb], fx), fy);
  };
  let o = 0;
  for (let y = 0; y < cv.height; y++) {
    const lat = view.lat - (y - cv.height / 2) * kx.degY;
    const gy = (90 - lat) / cell - 0.5;
    for (let x = 0; x < cv.width; x++, o += 4) {
      let col;
      if (lat > 90 || lat < -90) col = [6, 12, 22];
      else {
        const gx = (view.lon + (x - cv.width / 2) * kx.degX + 180) / cell - 0.5;
        const lf = sample(land, gx, gy) / 255;
        const a = Math.max(0, Math.min(1, (lf - 0.42) * 9)); // crisp, anti-aliased coastline
        const sea = lf > 0.12 ? [15, 38, 62] : [11, 28, 48];
        let ground;
        if (temp) ground = mix(tempColor(sample(temp, gx, gy)), [20, 30, 44], 0.12);
        else {
          const e = sample(elev, gx, gy), slope = sample(elev, gx + 0.35, gy + 0.35) - e;
          const shade = Math.max(-0.35, Math.min(0.35, -slope / 900));
          ground = mix([44, 70, 88], [118, 128, 128], Math.max(0, Math.min(1, e / 4200)));
          ground = ground.map((v) => v * (1 + shade));
        }
        col = mix(temp ? mix(sea, tempColor(sample(temp, gx, gy)), 0.35) : sea, ground, a);
        if (a > 0.15 && a < 0.85) col = mix(col, [150, 190, 215], 0.35);
      }
      d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  return cv;
}

function mapScale(view, w, hgt) {
  const degY = view.spanDeg / hgt;
  return { degY, degX: degY / Math.max(0.3, Math.cos((view.lat * Math.PI) / 180)) };
}

function project(view, w, hgt, lat, lon) {
  const k = mapScale(view, w, hgt);
  const dx = mod(lon - view.lon + 180, 360) - 180;
  return [w / 2 + dx / k.degX, hgt / 2 - (lat - view.lat) / k.degY];
}

/** Paints the scenes onto one canvas. set(item, cue) chooses, paint(time, speaking) draws. */
class Stage {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.cache = new Map(); // key → off-screen canvas
    this.item = null;
    this.cue = null;
  }

  set(item, cue) {
    this.item = item;
    this.cue = cue;
  }

  drop() {
    this.cache.clear();
  }

  _cached(key, make) {
    let v = this.cache.get(key);
    if (!v) {
      if (this.cache.size > 14) this.cache.delete(this.cache.keys().next().value);
      v = make();
      this.cache.set(key, v);
    }
    return v;
  }

  _view(item, wide) {
    const p = item && item.place;
    if (wide || !p || typeof p.lat !== 'number') return { lat: 14, lon: p && typeof p.lon === 'number' ? p.lon : 15, spanDeg: 118 };
    const spanDeg = Math.max(7, Math.min(110, ((p.altitudeKm || 3000) * 1.1) / 111));
    const lat = Math.max(-85 + spanDeg / 2, Math.min(85 - spanDeg / 2, p.lat));
    return { lat: spanDeg > 105 ? 14 : lat, lon: p.lon || 0, spanDeg };
  }

  _map(item, w, hgt, wide, mode) {
    const view = this._view(item, wide);
    // half resolution is enough: the picture is soft and is scaled up
    const mw = Math.min(560, Math.round(w * 0.6)), mh = Math.round((mw * hgt) / w);
    const day = mode === 'temp' ? Math.floor(this.game.sim.tick / 24 / 5) : 0;
    const key = `m|${mw}x${mh}|${view.lat.toFixed(1)}|${view.lon.toFixed(1)}|${view.spanDeg.toFixed(1)}|${mode}|${day}`;
    return { view, img: this._cached(key, () => renderMap(this.game.sim, view, mw, mh, mode)) };
  }

  paint(time, talking) {
    const cv = this.canvas;
    const cw = cv.clientWidth, ch = cv.clientHeight;
    if (!cw || !ch || !this.item || !this.game.sim) return;
    const dpr = Math.min(window.devicePixelRatio || 1, cw < 500 ? 2 : 1.5);
    const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    const pic = this.cue.picture;
    const s = { c, W, H, time, talking, u: H / 100 };
    if (pic === 'map') this.mapScene(s, null);
    else if (pic === 'weather') this.mapScene(s, 'temp');
    else if (pic === 'field') this.fieldScene(s);
    else if (pic === 'press') this.pressScene(s);
    else this.studioScene(s, pic === 'talk');
  }

  // ---- map coverage ---------------------------------------------------------------------------

  mapScene(s, mode) {
    const { c, W, H, time } = s;
    const wide = mode === 'temp';
    const { view, img } = this._map(this.item, W, H, wide, mode || '');
    c.drawImage(img, 0, 0, W, H);
    this.overlay(s, view, 0, 0, W, H, true, wide);
    // sweeping scan line and vignette keep the picture from looking like a still
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(4,8,14,0.55)'); g.addColorStop(0.22, 'rgba(4,8,14,0)'); g.addColorStop(0.6, 'rgba(4,8,14,0)'); g.addColorStop(1, 'rgba(4,8,14,0.7)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    const x = ((time * 0.07) % 1.3) * W;
    const sweep = c.createLinearGradient(x - W * 0.14, 0, x, 0);
    sweep.addColorStop(0, 'rgba(108,196,255,0)'); sweep.addColorStop(1, 'rgba(108,196,255,0.08)');
    c.fillStyle = sweep; c.fillRect(x - W * 0.14, 0, W * 0.14, H);
  }

  /** Event footprints, threatened places and city names on a map picture. */
  overlay(s, view, x0, y0, w, hgt, labels, wide) {
    const { c, time, u } = s;
    const sim = this.game.sim, item = this.item, story = item.story;
    const at = (lat, lon) => { const p = project(view, w, hgt, lat, lon); return [x0 + p[0], y0 + p[1]]; };
    const inside = ([x, y], pad = 0) => x > x0 + pad && x < x0 + w - pad && y > y0 + pad && y < y0 + hgt - pad;
    const pxPerKm = 1 / (111.2 * mapScale(view, w, hgt).degY);
    const main = item.eventId >= 0 ? sim.events.get(item.eventId) : null;
    c.save();
    c.beginPath(); c.rect(x0, y0, w, hgt); c.clip();

    // other active events in the picture
    for (const e of sim.events.active) {
      if (e === main || e.severity < 0.08 || (EVENT_TYPES[e.type] || {}).global) continue;
      const p = at(e.lat, e.lon);
      if (!inside(p)) continue;
      c.fillStyle = categoryColor(e.category) + 'cc';
      c.beginPath(); c.arc(p[0], p[1], u * (0.5 + 1.1 * e.severity) * (labels ? 1 : 1.3), 0, TAU); c.fill();
    }

    const boxes = [];
    const label = (text, x, y, color, size, bold) => {
      c.font = `${bold ? 600 : 500} ${size}px 'IBM Plex Sans', sans-serif`;
      const tw = c.measureText(text).width;
      let lx = x + u * 1.6;
      if (lx + tw > x0 + w - u * 2) lx = x - u * 1.6 - tw;
      const box = [lx, y - size * 0.7, lx + tw, y + size * 0.6];
      for (const b of boxes) if (box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]) return false;
      boxes.push(box);
      c.textAlign = 'left'; c.textBaseline = 'middle';
      c.lineWidth = size * 0.28; c.strokeStyle = 'rgba(4,9,16,0.85)'; c.lineJoin = 'round';
      c.strokeText(text, lx, y); c.fillStyle = color; c.fillText(text, lx, y);
      return true;
    };
    // keep clear of the channel bug, clock and lower third
    boxes.push([x0, y0, x0 + w, y0 + u * 14], [x0, y0 + hgt - u * 36, x0 + w, y0 + hgt]);

    if (item.place && !(main && (EVENT_TYPES[main.type] || {}).global) && item.kind !== 'daily_summary' && item.kind !== 'weekly_summary' && !item.idle) {
      const lat = main ? main.lat : item.place.lat, lon = main ? main.lon : item.place.lon;
      const color = main ? categoryColor(main.category) : '#ffb454';
      const p = at(lat, lon);
      const radius = main ? main.radiusKm * pxPerKm : 0;
      if (radius > u * 2) {
        c.fillStyle = color + '2e'; c.strokeStyle = color; c.lineWidth = u * 0.35;
        c.beginPath(); c.arc(p[0], p[1], Math.min(radius, W4(w)), 0, TAU); c.fill(); c.stroke();
      }
      for (let k = 0; k < 2; k++) {
        const f = (time * 0.5 + k / 2) % 1;
        c.strokeStyle = color; c.globalAlpha = (1 - f) * 0.8; c.lineWidth = u * 0.4;
        c.beginPath(); c.arc(p[0], p[1], u * (1.5 + f * 9), 0, TAU); c.stroke();
      }
      c.globalAlpha = 1;
      c.fillStyle = '#fff'; c.beginPath(); c.arc(p[0], p[1], u * 0.9, 0, TAU); c.fill();
      c.strokeStyle = color; c.lineWidth = u * 0.5; c.stroke();
      if (labels) {
        // places the hazard is expected to reach
        const threats = (main && main.threats && main.threats.length ? main.threats.map((x) => ({ city: x.city, h: x.eta - sim.tick })) : ((story && story.facts && story.facts.threats) || []).map((x) => ({ city: x.city, h: x.etaH - (sim.tick - story.tick) }))).filter((x) => x.h >= 0).slice(0, 5);
        for (const th of threats) {
          const city = sim.world.cities[th.city];
          if (!city) continue;
          const q = at(city.lat, city.lon);
          c.strokeStyle = 'rgba(255,180,84,0.75)'; c.setLineDash([u, u]); c.lineDashOffset = -time * u * 4; c.lineWidth = u * 0.3;
          c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); c.setLineDash([]);
          c.fillStyle = '#ffb454'; c.beginPath(); c.arc(q[0], q[1], u * 0.7, 0, TAU); c.fill();
          if (inside(q)) label(`${placeName(city)} · ${t('news.eta', { n: fmtInt(th.h) })}`, q[0], q[1], '#ffd9a0', u * 3.1, true);
        }
      }
    }
    if (labels) {
      let n = 0;
      const limit = wide ? 9 : 8;
      for (const id of this._citiesIn(view, w / hgt)) {
        if (n >= limit) break;
        const city = sim.world.cities[id];
        const p = at(city.lat, city.lon);
        if (!inside(p, u * 2)) continue;
        const text = wide && sim.fields && sim.fields.temp ? `${placeName(city)} ${fmtNum(sim.fields.temp[sim.world.cityCell[id]], 0)}°` : placeName(city);
        if (!label(text, p[0], p[1], '#e7eef7', u * (wide ? 3.2 : 3), false)) continue;
        c.fillStyle = '#e7eef7'; c.beginPath(); c.arc(p[0], p[1], u * 0.5, 0, TAU); c.fill();
        n++;
      }
    }
    c.restore();
  }

  /** Largest cities inside a view (the list is sorted by population in the data pack). */
  _citiesIn(view, aspect) {
    return this._cached(`c|${view.lat.toFixed(1)}|${view.lon.toFixed(1)}|${view.spanDeg.toFixed(1)}`, () => {
      const list = [];
      const k = mapScale(view, aspect * 100, 100);
      const cities = this.game.sim.world.cities;
      for (let i = 0; i < cities.length; i++) {
        const dx = Math.abs(mod(cities[i].lon - view.lon + 180, 360) - 180);
        if (Math.abs(cities[i].lat - view.lat) < k.degY * 50 && dx < k.degX * aspect * 50) list.push(i);
      }
      return list.sort((a, b) => cities[b].pop - cities[a].pop).slice(0, 40);
    });
  }

  // ---- studio ---------------------------------------------------------------------------------

  studioScene(s, talk) {
    const { c, W, H, u, time } = s;
    const hot = this.item.kind === 'breaking';
    const tint = hot ? '255,63,84' : '255,180,84';
    // back wall
    const bg = this._cached(`bg|${W}x${H}|${hot}`, () => {
      const cv = makeCanvas(W, H), b = cv.getContext('2d');
      const g = b.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0a1626'); g.addColorStop(0.62, '#0d1d31'); g.addColorStop(0.63, '#070e19'); g.addColorStop(1, '#03060b');
      b.fillStyle = g; b.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) { // vertical light fins
        const x = W * (i / 8);
        const l = b.createLinearGradient(x - u * 3, 0, x + u * 3, 0);
        l.addColorStop(0, 'rgba(108,196,255,0)'); l.addColorStop(0.5, `rgba(${i % 2 ? '108,196,255' : tint},0.22)`); l.addColorStop(1, 'rgba(108,196,255,0)');
        b.fillStyle = l; b.fillRect(x - u * 3, 0, u * 6, H * 0.63);
      }
      const spot = b.createRadialGradient(W * 0.27, H * 0.3, 0, W * 0.27, H * 0.3, W * 0.36);
      spot.addColorStop(0, 'rgba(160,200,240,0.20)'); spot.addColorStop(1, 'rgba(160,200,240,0)');
      b.fillStyle = spot; b.fillRect(0, 0, W, H);
      return cv;
    });
    c.drawImage(bg, 0, 0);

    // video wall with the map of the story
    const sx = talk ? W * 0.31 : W * 0.44, sy = H * 0.13, sw = talk ? W * 0.38 : W * 0.53, sh = H * 0.5;
    const { view, img } = this._map(this.item, sw, sh, this.item.idle || !this.item.place, '');
    const drift = 1.03 + 0.02 * Math.sin(time * 0.12);
    c.save();
    c.beginPath(); roundRect(c, sx, sy, sw, sh, u * 1.6); c.clip();
    c.drawImage(img, sx - (sw * (drift - 1)) / 2, sy - (sh * (drift - 1)) / 2, sw * drift, sh * drift);
    this.overlay(s, view, sx, sy, sw, sh, false, false);
    const sheen = c.createLinearGradient(sx, sy, sx + sw, sy + sh);
    sheen.addColorStop(0, 'rgba(255,255,255,0.07)'); sheen.addColorStop(0.4, 'rgba(255,255,255,0)'); sheen.addColorStop(1, 'rgba(0,0,0,0.25)');
    c.fillStyle = sheen; c.fillRect(sx, sy, sw, sh);
    if (this.cue.picture === 'cards' || this.cue.picture === 'chart') { c.fillStyle = 'rgba(6,12,22,0.62)'; c.fillRect(sx, sy, sw, sh); }
    c.restore();
    c.strokeStyle = `rgba(${tint},0.55)`; c.lineWidth = u * 0.35;
    c.beginPath(); roundRect(c, sx, sy, sw, sh, u * 1.6); c.stroke();

    const speaker = this.cue;
    if (talk) {
      const guest = speaker.post !== 'anchor' && speaker.post !== 'second';
      const cues = this.item.cues;
      const a = cues.find((q) => q.post === 'anchor' || q.post === 'second') || { sex: 1, look: 134 };
      const b = cues.find((q) => q.post !== 'anchor' && q.post !== 'second') || { sex: 0, look: 517 };
      person(s, W * 0.2, H * 0.8, H * 0.0062, a, s.talking && !guest, 0);
      person(s, W * 0.8, H * 0.8, H * 0.0062, b, s.talking && guest, 1.7);
    } else person(s, W * 0.235, H * 0.82, H * 0.0074, speaker, s.talking, 0);

    // desk
    const dy = H * 0.76;
    const g = c.createLinearGradient(0, dy, 0, H);
    g.addColorStop(0, '#1d3350'); g.addColorStop(0.08, '#122137'); g.addColorStop(1, '#070d17');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, dy + u * 5); c.quadraticCurveTo(W * 0.5, dy - u * 4, W, dy + u * 5); c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();
    c.strokeStyle = `rgba(${tint},0.9)`; c.lineWidth = u * 0.45;
    c.beginPath(); c.moveTo(0, dy + u * 5); c.quadraticCurveTo(W * 0.5, dy - u * 4, W, dy + u * 5); c.stroke();
    if (hot) { // the set breathes red while breaking news is on
      c.fillStyle = `rgba(255,40,70,${0.05 + 0.04 * Math.sin(time * 3)})`; c.fillRect(0, 0, W, H);
    }
  }

  // ---- on location ------------------------------------------------------------------------------
  // Light from the local solar time; skyline, lit windows, damage, rain and snow from the
  // state of the city in the simulation.

  fieldScene(s) {
    const { c, W, H, u, time } = s;
    const sim = this.game.sim, story = this.item.story || {};
    const id = story.local && story.local.cityId >= 0 ? story.local.cityId : story.city >= 0 ? story.city : -1;
    const city = id >= 0 ? sim.world.cities[id] : null;
    const lon = city ? city.lon : fin(story.lon);
    const hour = mod(sim.hour + lon / 15, 24);
    const sun = Math.sin(((hour - 6) / 12) * Math.PI); // > 0 by day
    const day = Math.max(0, Math.min(1, sun * 2.4 + 0.25)), dusk = Math.max(0, 1 - Math.abs(sun) * 3.4);
    const night = sim.cities && id >= 0 ? sim.cities : null;
    const damage = night ? fin(sim.cities.damage[id]) : 0, power = night ? fin(sim.cities.power[id]) : 1;
    const cell = id >= 0 ? sim.world.cityCell[id] : sim.world.grid.index(fin(story.lat), lon);
    const rain = fin(sim.fields.precip && sim.fields.precip[cell]), cold = fin(sim.fields.temp && sim.fields.temp[cell]) < 0;
    const cloud = Math.min(0.75, rain / 25);

    const top = mix(mix([6, 11, 24], [70, 122, 176], day), [86, 96, 108], cloud * day);
    const low = mix(mix(mix([18, 30, 52], [176, 204, 222], day), [226, 128, 76], dusk * 0.8), [128, 136, 144], cloud * day);
    const g = c.createLinearGradient(0, 0, 0, H * 0.72);
    g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(low));
    c.fillStyle = g; c.fillRect(0, 0, W, H);

    const pop = city ? city.pop : 2e5;
    for (let layer = 0; layer < 2; layer++) {
      const n = layer ? 16 : 24;
      const tall = (0.1 + 0.1 * Math.max(0, Math.log10(Math.max(1e4, pop) / 1e4))) * (layer ? 1 : 0.8);
      const shade = mix(mix([10, 16, 28], [72, 88, 106], day), low, layer ? 0.12 : 0.5);
      for (let i = 0; i < n; i++) {
        const r1 = frac(Math.sin((id + 3) * 12.9 + i * 78.2 + layer * 31) * 43758.5), r2 = frac(r1 * 97.13), r3 = frac(r2 * 57.7);
        const bw = (W / n) * (0.75 + r2 * 0.5), x = (i / n) * W;
        let bh = H * (0.05 + tall * r1 * r1 + tall * 0.25);
        const broken = r3 < damage * 1.2;
        if (broken) bh *= 0.55;
        const y = H * 0.72 - bh;
        c.fillStyle = rgb(shade);
        c.beginPath(); c.moveTo(x, H * 0.74); c.lineTo(x, y + (broken ? bh * 0.3 : 0));
        if (broken) { c.lineTo(x + bw * 0.3, y); c.lineTo(x + bw * 0.55, y + bh * 0.35); c.lineTo(x + bw * 0.8, y + bh * 0.1); }
        c.lineTo(x + bw, y + (broken ? bh * 0.4 : 0)); c.lineTo(x + bw, H * 0.74); c.closePath(); c.fill();
        if (layer && !broken) {
          const step = u * 2.6;
          for (let wy = y + step; wy < H * 0.7; wy += step) {
            for (let wx = x + step * 0.7; wx < x + bw - step * 0.6; wx += step) {
              const q = frac(Math.sin(wx * 0.37 + wy * 1.73 + i) * 9173.1);
              if (q > 0.35 + 0.65 * power * (1 - day * 0.85)) continue;
              c.fillStyle = `rgba(255,214,140,${0.75 * (1 - day * 0.7)})`;
              c.fillRect(wx, wy, u * 0.9, u * 1.1);
            }
          }
        }
      }
    }
    if (damage > 0.08) { // smoke over a damaged city
      const plumes = 1 + Math.min(3, Math.floor(damage * 6));
      for (let k = 0; k < plumes; k++) {
        const px = W * (0.12 + 0.24 * k);
        for (let i = 0; i < 9; i++) {
          const f = (i / 9 + time * 0.03) % 1;
          c.fillStyle = `rgba(${day > 0.4 ? '58,60,66' : '26,28,34'},${0.34 * (1 - f)})`;
          c.beginPath(); c.arc(px + f * u * 16 + Math.sin(i * 2.1 + time * 0.4) * u, H * (0.64 - f * 0.5), u * (2.5 + f * 10), 0, TAU); c.fill();
        }
      }
    }
    const ground = c.createLinearGradient(0, H * 0.72, 0, H);
    ground.addColorStop(0, rgb(mix([14, 20, 30], [84, 90, 92], day))); ground.addColorStop(1, rgb(mix([5, 8, 13], [40, 44, 48], day)));
    c.fillStyle = ground; c.fillRect(0, H * 0.72, W, H * 0.28);

    person(s, W * 0.68, H * 0.9, H * 0.0076, this.cue, s.talking, 0, 0.35 + 0.65 * Math.max(day, 0.55), true);

    if (rain > 4) {
      const n = Math.min(160, 30 + rain * 2);
      c.strokeStyle = 'rgba(205,222,240,0.4)'; c.fillStyle = 'rgba(240,246,252,0.75)'; c.lineWidth = u * 0.16;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const r = frac(Math.sin(i * 127.1) * 43758.5), q = frac(r * 311.7);
        const y = frac(q + time * (cold ? 0.09 : 0.9)) * H, x = frac(r + (cold ? Math.sin(time * 0.6 + i) * 0.008 : -y / H * 0.05)) * W;
        if (cold) { c.moveTo(x + u * 0.4, y); c.arc(x, y, u * 0.4, 0, TAU); } else { c.moveTo(x, y); c.lineTo(x - u * 0.6, y + u * 3.4); }
      }
      if (cold) c.fill(); else c.stroke();
    }
  }

  // ---- press conference -------------------------------------------------------------------------

  pressScene(s) {
    const { c, W, H, u } = s;
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#12243f'); g.addColorStop(1, '#0a1528');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(150,185,225,0.13)'; c.lineWidth = u * 0.3;
    for (let row = 0; row < 5; row++) { // neutral backdrop pattern
      for (let i = 0; i < 9; i++) {
        const x = W * ((i + (row % 2 ? 0.5 : 0)) / 8), y = H * (0.08 + row * 0.16);
        c.beginPath(); c.arc(x, y, u * 3, 0, TAU); c.moveTo(x + u * 1.3, y); c.arc(x, y, u * 1.3, 0, TAU); c.stroke();
      }
    }
    const lamp = c.createRadialGradient(W * 0.5, H * 0.32, 0, W * 0.5, H * 0.32, W * 0.42);
    lamp.addColorStop(0, 'rgba(214,230,250,0.25)'); lamp.addColorStop(1, 'rgba(214,230,250,0)');
    c.fillStyle = lamp; c.fillRect(0, 0, W, H);
    person(s, W * 0.5, H * 0.84, H * 0.0074, this.cue, s.talking, 0.4);
    // lectern with microphones
    const lx = W * 0.5, ly = H * 0.71;
    const wood = c.createLinearGradient(0, ly, 0, H);
    wood.addColorStop(0, '#2c4466'); wood.addColorStop(1, '#101d30');
    c.fillStyle = wood;
    c.beginPath(); c.moveTo(lx - u * 27, ly); c.lineTo(lx + u * 27, ly); c.lineTo(lx + u * 23, H); c.lineTo(lx - u * 23, H); c.closePath(); c.fill();
    c.fillStyle = '#3e5c86'; c.fillRect(lx - u * 28, ly - u * 1.2, u * 56, u * 2);
    c.strokeStyle = '#0a0f17'; c.lineWidth = u * 0.7; c.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const mx = lx + i * u * 4.6;
      c.beginPath(); c.moveTo(mx * 0.6 + lx * 0.4, ly); c.lineTo(mx, ly - u * (8 - Math.abs(i))); c.stroke();
      c.fillStyle = i % 2 ? '#1a222e' : '#2b3644';
      c.beginPath(); c.ellipse(mx, ly - u * (9.3 - Math.abs(i)), u * 1.1, u * 1.8, 0, 0, TAU); c.fill();
    }
    c.lineCap = 'butt';
  }
}

const frac = (x) => x - Math.floor(x);
const W4 = (w) => w * 0.45;

function roundRect(c, x, y, w, hgt, r) {
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + hgt, r); c.arcTo(x + w, y + hgt, x, y + hgt, r);
  c.arcTo(x, y + hgt, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

const SKIN = [[232, 190, 160], [214, 164, 130], [190, 136, 100], [142, 96, 68], [104, 70, 50]];
const HAIR = [[38, 28, 24], [74, 48, 32], [122, 84, 50], [24, 22, 26], [132, 132, 138]];
const CLOTH = [[34, 54, 92], [48, 52, 62], [92, 34, 52], [28, 74, 82], [60, 44, 84]];

/**
 * A drawn (invented) presenter, waist up. (x, y) is the middle of the lower edge, k the scale,
 * who = { sex, look }. `light` dims the figure outdoors at night; `mic` adds a hand microphone.
 */
function person(s, x, y, k, who, talking, phase, light = 1, mic = false) {
  const { c, time } = s;
  const look = Math.abs(who.look | 0);
  const lit = (col, f = 1) => rgb(col.map((v) => Math.min(255, v * f * light)));
  const skin = SKIN[look % 5], hair = HAIR[(look >> 2) % 5], cloth = CLOTH[(look >> 3) % 5], female = !!who.sex;
  const sway = Math.sin(time * 0.7 + phase) * 0.5, nod = talking ? Math.sin(time * 2.6 + phase) * 0.7 : Math.sin(time * 0.9 + phase) * 0.25;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.lineJoin = 'round';

  // long hair falls behind the shoulders
  const hx = sway, hy = -68 + nod;
  if (female) {
    c.fillStyle = lit(hair, 0.8);
    c.beginPath(); c.moveTo(hx - 15, hy - 4); c.bezierCurveTo(hx - 20, hy + 14, hx - 19, hy + 27, hx - 12, hy + 31);
    c.lineTo(hx + 12, hy + 31); c.bezierCurveTo(hx + 19, hy + 27, hx + 20, hy + 14, hx + 15, hy - 4); c.closePath(); c.fill();
  }
  // torso
  const tg = c.createLinearGradient(-34, 0, 34, 0);
  tg.addColorStop(0, lit(cloth, 1.35)); tg.addColorStop(0.45, lit(cloth)); tg.addColorStop(1, lit(cloth, 0.62));
  c.fillStyle = tg;
  const sh = female ? 29 : 34;
  c.beginPath(); c.moveTo(-sh - 3, 4);
  c.bezierCurveTo(-sh - 3, -22, -sh + 1, -36, -sh + 12, -39); c.lineTo(-7, -46); c.lineTo(7, -46); c.lineTo(sh - 12, -39);
  c.bezierCurveTo(sh - 1, -36, sh + 3, -22, sh + 3, 4); c.closePath(); c.fill();
  // neck
  c.fillStyle = lit(skin, 0.8);
  c.beginPath(); c.moveTo(-6.5, -58); c.lineTo(-7, -45); c.quadraticCurveTo(0, -36, 7, -45); c.lineTo(6.5, -58); c.closePath(); c.fill();
  // shirt or blouse, lapels
  c.fillStyle = female ? lit([222, 226, 232]) : lit([238, 240, 244]);
  c.beginPath(); c.moveTo(-7.5, -45.5); c.lineTo(0, female ? -28 : -18); c.lineTo(7.5, -45.5); c.quadraticCurveTo(0, -38, -7.5, -45.5); c.closePath(); c.fill();
  if (!female) {
    c.fillStyle = lit(CLOTH[(look >> 4) % 5], 1.6);
    c.beginPath(); c.moveTo(-2.4, -40); c.lineTo(2.4, -40); c.lineTo(3.2, -21); c.lineTo(0, -17); c.lineTo(-3.2, -21); c.closePath(); c.fill();
  }
  c.fillStyle = lit(cloth, 0.78);
  c.beginPath(); c.moveTo(-8, -46); c.lineTo(-14, -34); c.lineTo(-1, female ? -24 : -12); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(8, -46); c.lineTo(14, -34); c.lineTo(1, female ? -24 : -12); c.closePath(); c.fill();

  // head
  c.save();
  c.translate(hx, hy);
  c.fillStyle = lit(skin, 0.86);
  c.beginPath(); c.ellipse(-12.3, 1, 2.2, 3.6, 0, 0, TAU); c.ellipse(12.3, 1, 2.2, 3.6, 0, 0, TAU); c.fill();
  const fg = c.createLinearGradient(-12, 0, 12, 0);
  fg.addColorStop(0, lit(skin, 1.06)); fg.addColorStop(0.55, lit(skin)); fg.addColorStop(1, lit(skin, 0.76));
  c.fillStyle = fg;
  c.beginPath(); c.moveTo(-12, -5); c.bezierCurveTo(-12.6, 7, -8, 16, 0, 17); c.bezierCurveTo(8, 16, 12.6, 7, 12, -5);
  c.bezierCurveTo(11.5, -19, -11.5, -19, -12, -5); c.closePath(); c.fill();
  // features
  const blink = frac(time * 0.23 + phase * 0.37) > 0.965;
  c.strokeStyle = lit(hair, 0.75); c.lineWidth = 1.1; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-7.8, -3.4); c.quadraticCurveTo(-5, -5, -2.6, -3.5); c.moveTo(2.6, -3.5); c.quadraticCurveTo(5, -5, 7.8, -3.4); c.stroke();
  if (blink) {
    c.lineWidth = 0.8;
    c.beginPath(); c.moveTo(-7, 0); c.lineTo(-3, 0); c.moveTo(3, 0); c.lineTo(7, 0); c.stroke();
  } else {
    c.fillStyle = lit([244, 246, 248]);
    c.beginPath(); c.ellipse(-5, 0, 2.3, 1.35, 0, 0, TAU); c.ellipse(5, 0, 2.3, 1.35, 0, 0, TAU); c.fill();
    c.fillStyle = lit([34, 40, 50]);
    c.beginPath(); c.arc(-5, 0, 1.2, 0, TAU); c.arc(5, 0, 1.2, 0, TAU); c.fill();
  }
  c.strokeStyle = lit(skin, 0.68); c.lineWidth = 0.9;
  c.beginPath(); c.moveTo(0.4, 0); c.quadraticCurveTo(2, 4.6, -0.6, 5.2); c.stroke();
  const open = talking ? 0.35 + Math.abs(Math.sin(time * 9.5 + phase) * Math.sin(time * 5.3)) * 2 : 0.25;
  c.fillStyle = female ? lit([164, 62, 66]) : lit(mix(skin, [120, 50, 46], 0.55));
  c.beginPath(); c.ellipse(0, 9.6, 3.7, 0.7 + open * 0.8, 0, 0, TAU); c.fill();
  if (open > 0.9) { c.fillStyle = lit([58, 20, 24]); c.beginPath(); c.ellipse(0, 9.6, 2.7, open * 0.5, 0, 0, TAU); c.fill(); }
  // hair
  const hg = c.createLinearGradient(-13, -16, 13, 0);
  hg.addColorStop(0, lit(hair, 1.5)); hg.addColorStop(1, lit(hair, 0.8));
  c.fillStyle = hg;
  c.beginPath();
  if (female) {
    c.moveTo(-14.5, 10); c.bezierCurveTo(-18, -14, -10, -21, 1, -20.5); c.bezierCurveTo(12, -20, 17, -12, 14.5, 10);
    c.bezierCurveTo(12.5, 2, 12.5, -6, 8, -9.5); c.bezierCurveTo(1, -9, -6, -11, -8, -12); c.bezierCurveTo(-11.5, -8, -12.5, 0, -14.5, 10);
  } else {
    c.moveTo(-12.9, -1); c.bezierCurveTo(-16, -15, -9, -20, 1, -19.6); c.bezierCurveTo(12, -19.5, 15, -12, 12.9, -1);
    c.bezierCurveTo(12, -6, 11, -9, 7.5, -10.5); c.bezierCurveTo(1, -9.5, -5, -10.5, -8.5, -11.5); c.bezierCurveTo(-11.5, -9, -12, -5, -12.9, -1);
  }
  c.closePath(); c.fill();
  c.restore();

  if (mic) {
    c.strokeStyle = lit(cloth, 0.9); c.lineWidth = 9;
    c.beginPath(); c.moveTo(-27, -4); c.quadraticCurveTo(-30, -26, -12, -31); c.stroke();
    c.fillStyle = lit(skin); c.beginPath(); c.arc(-9, -33, 4.4, 0, TAU); c.fill();
    c.strokeStyle = '#11161e'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-9, -29); c.lineTo(-4, -46); c.stroke();
    c.fillStyle = '#ffb454'; c.fillRect(-9.2, -44, 7, 5);
    c.fillStyle = '#1b222c'; c.beginPath(); c.arc(-3.2, -49, 3.6, 0, TAU); c.fill();
  }
  c.restore();
}

// =================================================================================================
// Read-aloud
// =================================================================================================

const speech = {
  get engine() {
    try { return window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null; } catch { return null; }
  },
  stop() {
    speech.token = null;
    try { if (speech.engine) speech.engine.cancel(); } catch { /* not available */ }
  },
  /** Speaks a text; done(ok) is called at the end or on failure (not after stop()). */
  say(text, sex, done) {
    speech.stop();
    const token = speech.token = {};
    const end = (ok) => { if (speech.token === token) { speech.token = null; done(ok); } };
    try {
      const u = new window.SpeechSynthesisUtterance(text);
      u.lang = getLang() === 'hu' ? 'hu-HU' : 'en-US';
      const voice = (speech.engine.getVoices() || []).find((v) => v.lang && v.lang.replace('_', '-').toLowerCase().startsWith(getLang()));
      if (voice) u.voice = voice;
      u.pitch = sex ? 1.05 : 0.85;
      u.onend = () => end(true);
      u.onerror = () => end(false);
      speech.engine.speak(u);
      speech.keep = u; // some browsers collect the utterance before it ends
    } catch { end(false); }
  },
  token: null,
  keep: null,
};

// =================================================================================================
// Player and panel
// =================================================================================================

function mount(root, ctx) {
  const { game, shell } = ctx;
  const offs = [];
  const phone = () => window.innerWidth <= 760;
  if (ui.mode === null) ui.mode = phone() ? 'min' : 'small';

  // ---- picture ----------------------------------------------------------------------------------
  const canvas = h('canvas.nw-canvas');
  const stage = new Stage(canvas, game);
  const liveEl = h('span.nw-live');
  const clockEl = h('span.nw-clock.num');
  const progEl = h('div.nw-programme');
  const gfx = h('div.nw-gfx');
  const placeEl = h('div.nw-place', { hidden: true });
  const kickerEl = h('span.nw-kicker'), headEl = h('div.nw-headline'), nameEl = h('div.nw-name');
  const saidEl = h('span'), restEl = h('span.nw-rest');
  const captionEl = h('div.nw-caption', h('span', saidEl, restEl));
  const lower = h('div.nw-lower', h('div.nw-lower-top', kickerEl, nameEl), headEl, captionEl);
  const tickerA = h('span.nw-ticker-run'), tickerB = h('span.nw-ticker-run', { 'aria-hidden': 'true' });
  const tickerTrack = h('div.nw-ticker-track', tickerA, tickerB);
  const ticker = h('div.nw-ticker', h('b', CHANNEL), h('div.nw-ticker-window', tickerTrack));
  const sting = h('div.nw-sting', { hidden: true }, h('span'));
  const stageEl = h('div.nw-stage', { onclick: () => { if (ui.mode === 'small') setMode('large'); } },
    canvas,
    h('div.nw-bug', h('i'), h('b', CHANNEL)),
    h('div.nw-fiction', t('news.fiction')),
    h('div.nw-onair', liveEl, clockEl),
    progEl, placeEl, gfx, lower, ticker, sting);

  // ---- controls ---------------------------------------------------------------------------------
  const playBtn = iconButton('pause', t('news.pause'), () => setPaused(!ui.paused));
  const speakBtn = iconButton('mic', t('news.speak'), toggleSpeak);
  const mapBtn = button(t('news.showMap'), { sm: true, icon: 'map-pin', onclick: showOnMap });
  const liveBtn = button(t('news.toLive'), { sm: true, icon: 'radio', kind: 'primary', onclick: () => { pinned = null; startNext(true); } });
  const sizeBtn = iconButton('maximize', t('news.expand'), () => setMode(ui.mode === 'large' ? 'small' : 'large'));
  const segs = h('div.nw-segs');
  const controls = h('div.nw-controls',
    iconButton('skip-back', t('news.prev'), () => startPrev()), playBtn, iconButton('skip-forward', t('news.next'), () => startNext(false)),
    segs, liveBtn, mapBtn, speakBtn, sizeBtn,
    iconButton('minus', t('news.minimise'), () => setMode('min')));

  const script = h('div.nw-script');
  const sideBody = h('div.nw-side-body');
  const tabs = tabStrip([{ id: 'programme', label: t('news.programme') }, { id: 'stories', label: t('news.stories') }], ui.tab, (id) => { ui.tab = id; openStory = null; threadRoot = null; renderSide(true); });
  const side = h('div.nw-side', tabs.el, sideBody);
  const pill = h('button.nw-pill', { type: 'button', title: t('news.open'), onclick: () => setMode(phone() ? 'large' : 'small') },
    h('i.nw-pill-dot'), h('b', CHANNEL), h('span.nw-pill-text'), h('span.nw-pill-tag', t('news.fiction')));
  const el = h('div.nw', h('div.nw-main', stageEl, controls, script), side, pill);
  root.append(el);

  // ---- player state -----------------------------------------------------------------------------
  let item = null, cueIdx = 0, elapsed = 0, waiting = false; // waiting: read-aloud still speaks
  let pinned = null;           // item the viewer chose; the live programme resumes after it
  let played = new Set(), history = [];
  let startedAt = 0, stingUntil = 0;
  let openStory = null, threadRoot = null, sideCount = 60;
  let queue = [];              // rundown as prepared items
  let disposed = false;

  function rundown() {
    const desk = game.desk;
    let list = [];
    try {
      if (desk && desk.rundown) list = desk.rundown(game.sim, { lang: getLang() }) || [];
      if (Array.isArray(list)) list = list.filter((x) => x && x.type !== 'ticker' && (x.story || x.lines || x.headline)); else list = [];
      if (!list.length && desk && desk.latest) list = (desk.latest(6) || []).map((story) => ({ story, kind: story.kind }));
    } catch (err) {
      if (!rundown.warned) { rundown.warned = true; console.warn('[news] no rundown', err); }
    }
    return list;
  }

  /** The order of the programme; cheap enough to poll. Full scripts are made when an item goes on air. */
  function refreshQueue() {
    const desk = game.desk;
    if (!desk || !desk.playlist) { queue = rundown(); return; }
    try { queue = desk.playlist(game.sim) || []; } catch { queue = []; }
  }

  function startNext(live) {
    refreshQueue();
    const queue = rundown();
    pinned = null;
    let seg = queue.find((x) => !played.has(segId(x)));
    if (!seg && queue.length) { played = new Set(); seg = queue.find((x) => !item || segId(x) !== item.id) || queue[0]; }
    for (let guard = 0; seg && guard < 40; guard++) {
      const next = buildItem(game.desk, seg);
      played.add(segId(seg));
      if (next) { play(next, !live); return; }
      seg = queue.find((x) => !played.has(segId(x)));
    }
    play(idleItem(game), false);
  }

  function startPrev() {
    // back to the start of this story, or to the one before
    if (item && (cueIdx > 0 || elapsed > 3)) { setCue(0); return; }
    history.pop();
    const prev = history.pop();
    if (prev) { pinned = prev; play(prev, false); } else if (item) { if (!item.idle) history.push(item); setCue(0); }
  }

  function play(next, sound) {
    const cut = next.kind === 'breaking' && next !== item && !next.idle;
    item = next;
    startedAt = performance.now();
    if (!item.idle) { history.push(item); if (history.length > 30) history.shift(); }
    if (cut) {
      stingUntil = startedAt + 1300;
      setText(sting.firstChild, item.kicker);
      sting.hidden = false;
    }
    el.classList.toggle('is-breaking', item.kind === 'breaking');
    setText(kickerEl, item.kicker);
    setText(headEl, item.headline);
    headEl.classList.toggle('is-long', item.headline.length > 70);
    setText(progEl, item.programme);
    renewTicker(cut);
    const focusable = item.place && typeof item.place.lat === 'number';
    mapBtn.hidden = !focusable;
    liveBtn.hidden = !pinned;
    setChildren(segs, item.cues.map((c, i) => h('button', { type: 'button', 'aria-label': `${i + 1}/${item.cues.length}`, onclick: () => setCue(i) }, h('i'))));
    renderScript();
    setCue(0);
    setText(pill.querySelector('.nw-pill-text'), item.headline);
    pill.classList.toggle('is-breaking', item.kind === 'breaking');
    renderSide(false);
  }

  function setCue(i) {
    cueIdx = i;
    elapsed = 0;
    const cue = item.cues[i];
    stage.set(item, cue);
    el.dataset.picture = cue.picture;
    setText(saidEl, '');
    setText(restEl, cue.text);
    setChildren(nameEl, cue.name ? h('b', cue.name) : null, cue.role ? h('span', cue.role) : null);
    const cityId = cue.picture === 'field' && item.story ? (item.story.local ? item.story.local.cityId : item.story.city) : -1;
    const city = cityId >= 0 ? game.sim.world.cities[cityId] : null;
    const subject = city ? placeName(city) : sameWords(item.lower, item.headline) ? '' : item.lower;
    placeEl.hidden = !subject;
    if (subject) setChildren(placeEl, h('span', { html: iconSvg('map-pin', { size: 13 }) }), h('span', subject));
    renderGfx(cue);
    [...segs.children].forEach((b, k) => { b.classList.toggle('is-done', k < i); b.classList.toggle('is-now', k === i); b.firstChild.style.width = k < i ? '100%' : '0%'; });
    [...script.querySelectorAll('.nw-line')].forEach((p, k) => {
      p.classList.toggle('is-now', k === i);
      p.classList.toggle('is-next', k > i);
    });
    const now = script.querySelector('.is-now');
    if (now && ui.mode === 'large') script.scrollTo({ top: Math.max(0, now.offsetTop - script.clientHeight * 0.35), behavior: 'smooth' });
    speakCue();
    paint(performance.now());
  }

  function speakCue() {
    waiting = false;
    if (!ui.speak || ui.paused || ui.mode === 'min' || !speech.engine || item.idle) { speech.stop(); return; }
    waiting = true;
    speech.say(item.cues[cueIdx].say, item.cues[cueIdx].sex, (ok) => {
      waiting = false;
      if (!ok) { ui.speak = false; syncButtons(); }
    });
  }

  // ---- graphics on the video wall -----------------------------------------------------------------

  let counters = [];

  function renderGfx(cue) {
    clear(gfx);
    counters = [];
    gfx.className = 'nw-gfx';
    const pic = cue.picture;
    if (pic === 'chart') {
      const ch = item.chart;
      const cv = h('canvas.nw-chart');
      const series = { ticks: ch.points.map((_, i) => i * 24), values: ch.points, color: '#6cc4ff' };
      const epoch = Date.parse(ch.from) || game.sim.state.startEpochMs;
      gfx.classList.add('is-chart');
      gfx.append(h('div.nw-gfx-title', str(ch.title), str(ch.unit) ? h('small', str(ch.unit)) : null), cv);
      requestAnimationFrame(() => { if (cv.isConnected && cv.clientWidth) drawSeriesChart(cv, { series: [series], startEpochMs: epoch }); });
      return;
    }
    if (pic !== 'cards') return;
    const cards = cue.cards.length ? cue.cards : item.cards;
    cards.forEach((c, i) => {
      const v = h('div.nw-card-value.num', c.text || '');
      const box = h('div.nw-card', { style: { animationDelay: `${i * 0.14}s` } }, h('div.nw-card-label', c.label), v, c.note ? h('div.nw-card-note', c.note) : null);
      if (c.count && elapsed < 1) counters.push({ el: v, ...c.count, delay: i * 0.14 });
      gfx.append(box);
    });
  }

  function runCounters() {
    for (const k of counters) {
      const f = Math.max(0, Math.min(1, (elapsed - k.delay) / 1.1));
      setText(k.el, f >= 1 ? k.text : k.fmt(k.num * (1 - (1 - f) ** 3)));
    }
    if (counters.length && elapsed > 2) counters = [];
  }

  // ---- transcript, programme, stories ---------------------------------------------------------------

  function renderScript() {
    const it = item;
    clear(script).append(
      h('div.nw-script-head',
        h('h3', it.headline),
        h('div.row-sub.num', it.story ? `${it.programme} · ${fmtDate(dateOf(game.sim, it.tick), { short: true, time: true })}` : it.programme)),
      ...it.cues.map((c, i) => {
        const prev = it.cues[i - 1];
        const who = c.name || c.role;
        return h('p.nw-line', { onclick: () => setCue(i) }, who && (!prev || (prev.name || prev.role) !== who) ? h('b.nw-who', who) : null, c.text);
      }));
    script.scrollTop = 0;
  }

  function kindIcon(kind, size = 16) {
    return h('span.nw-kind', { html: iconSvg(KIND_ICON[kind] || 'newspaper', { size }), title: t(`news.kind.${kind}`) });
  }

  function storyRow(story, { onclick, side: right, current } = {}) {
    const r = safeRender(game.desk, story);
    return h(`button.row.nw-row${current ? '.is-selected' : ''}`, { type: 'button', dataset: { kind: story.kind }, onclick },
      kindIcon(story.kind),
      h('span.row-main',
        h('span.row-title', { style: { display: 'block' } }, (r && str(r.headline)) || t('news.broken')),
        h('span.row-sub.num', { style: { display: 'block' } }, `${(r && str(r.programme)) || t(`news.kind.${story.kind}`)} · ${fmtDate(dateOf(game.sim, story.tick), { short: true, time: true })}`)),
      right || null);
  }

  function storyList() {
    const desk = game.desk;
    try {
      let list = desk && desk.stories;
      if (typeof list === 'function') list = list.call(desk);
      if (Array.isArray(list)) return list;
      return desk && desk.latest ? desk.latest(500).slice().reverse() : [];
    } catch { return []; }
  }

  let sideKey = '';
  function renderSide(force) {
    if (ui.mode !== 'large') return;
    const stories = storyList();
    const key = `${ui.tab}|${ui.filter}|${openStory ? openStory.id : ''}|${threadRoot}|${sideCount}|${stories.length}|${stories.length ? stories[stories.length - 1].id : ''}|${item ? item.id : ''}|${queue.length}`;
    if (!force && key === sideKey) return;
    sideKey = key;
    const scroll = sideBody.scrollTop;
    clear(sideBody);
    if (openStory) renderArticle(openStory);
    else if (threadRoot !== null) renderThreadPage(stories);
    else if (ui.tab === 'programme') renderProgramme();
    else renderStories(stories);
    sideBody.scrollTop = force ? 0 : scroll;
  }

  function renderProgramme() {
    const segments = queue.filter((s) => s.story);
    if (!segments.length) { sideBody.append(h('div.empty', t('news.none'))); return; }
    const start = segments.findIndex((s) => item && segId(s) === item.id);
    const order = start > 0 ? segments.slice(start).concat(segments.slice(0, start)) : segments;
    let at = 0;
    const list = h('div.list');
    order.forEach((s, i) => {
      const now = item && segId(s) === item.id;
      const right = now ? h('span.chip.chip--critical', t('news.onAir')) : h('span.row-side.faint.num', t('news.later', { t: `${Math.floor(at / 60)}:${String(Math.round(at % 60)).padStart(2, '0')}` }));
      list.append(storyRow(s.story, { side: right, current: now, onclick: () => watch(s.story, i) }));
      at += fin(s.durationSec) || 30;
    });
    sideBody.append(list);
  }

  function renderStories(stories) {
    if (!stories.length) { sideBody.append(h('div.empty', t('news.none'))); return; }
    const kinds = [...new Set(stories.map((s) => s.kind))];
    const sel = h('select.select', { 'aria-label': t('news.all') }, h('option', { value: '' }, t('news.all')), kinds.map((k) => h('option', { value: k }, t(`news.kind.${k}`))));
    sel.value = kinds.includes(ui.filter) ? ui.filter : '';
    sel.addEventListener('change', () => { ui.filter = sel.value; sideCount = 60; renderSide(true); });
    const list = h('div.list');
    let n = 0, more = false;
    for (let i = stories.length - 1; i >= 0; i--) {
      const s = stories[i];
      if (sel.value && s.kind !== sel.value) continue;
      if (n++ >= sideCount) { more = true; break; }
      list.append(storyRow(s, { current: item && item.id === s.id, onclick: () => { openStory = s; renderSide(true); } }));
    }
    sideBody.append(sel, list);
    if (more) sideBody.append(button(t('news.more'), { block: true, onclick: () => { sideCount += 60; renderSide(false); } }));
  }

  function threadOf(rootId) {
    const desk = game.desk;
    if (!desk || rootId === undefined || rootId < 0) return [];
    try {
      const list = desk.thread ? desk.thread(rootId) : null;
      if (Array.isArray(list)) return list;
    } catch { /* fall through */ }
    return storyList().filter((s) => s.rootId === rootId);
  }

  const backBtn = () => button(t('news.back'), { sm: true, kind: 'ghost', icon: 'arrow-left', onclick: () => { openStory = null; threadRoot = null; ui.tab = 'stories'; tabs.set('stories'); renderSide(true); } });

  function threadList(list, current) {
    return h('div.nw-thread', list.slice(-80).map((s) => storyRow(s, { current: current && s.id === current.id, onclick: () => { openStory = s; threadRoot = null; renderSide(true); } })));
  }

  function renderThreadPage() {
    const list = threadOf(threadRoot);
    sideBody.append(backBtn(), h('h4', t('news.thread')), list.length ? threadList(list) : h('div.empty', t('news.noThread')));
  }

  function renderArticle(story) {
    const r = safeRender(game.desk, story);
    if (!r) { sideBody.append(backBtn(), h('div.empty', t('news.broken'))); return; }
    const thread = threadOf(story.rootId);
    const body = (Array.isArray(r.body) ? r.body : [r.body]).map((b) => (b && typeof b === 'object' && b.text ? str(b.text) : str(b))).filter(Boolean);
    sideBody.append(
      backBtn(),
      h('div.nw-article',
        h('div.nw-article-kicker', str(r.kicker) || t(`news.kind.${story.kind}`)),
        h('h3', str(r.headline)),
        h('div.row-sub.num', fmtDate(dateOf(game.sim, story.tick), { time: true })),
        str(r.lead) ? h('p.nw-article-lead', str(r.lead)) : null,
        body.map((p) => h('p', p)),
        h('p.faint.nw-article-note', t('media.fictionNote'))),
      h('div.cluster',
        button(t('news.watch'), { sm: true, kind: 'primary', icon: 'monitor-play', onclick: () => watch(story) }),
        story.map && typeof story.map.lat === 'number' ? button(t('news.showMap'), { sm: true, icon: 'map-pin', onclick: () => focusOn(r.mapFocus || story.map, story.eventId) }) : null,
        story.tick < game.sim.tick ? button(t('news.jump'), { sm: true, icon: 'clock', onclick: () => seekTo(game, story.tick) }) : null));
    if (thread.length > 1) sideBody.append(h('h4', t('news.thread')), threadList(thread, story));
  }

  function watch(story) {
    const seg = rundown().find((s) => s.story && s.story.id === story.id) || { story, kind: story.kind };
    const next = buildItem(game.desk, seg);
    if (!next) { game.toast(t('news.broken'), 'warn'); return; }
    pinned = next;
    played.add(next.id);
    play(next, true);
    if (ui.paused) setPaused(false);
    if (phone()) el.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---- actions ------------------------------------------------------------------------------------

  function focusOn(place, eventId) {
    if (!place || typeof place.lat !== 'number') return;
    if (ui.mode === 'large') setMode(phone() ? 'min' : 'small');
    if (phone()) shell.close();
    if (game.view !== 'globe') game.setView('globe');
    const ev = eventId >= 0 ? game.sim.events.get(eventId) : null;
    if (ev) game.select({ kind: 'event', id: ev.id, lat: ev.lat, lon: ev.lon });
    game.focus(place.lat, place.lon, place.altitudeKm || 3000, eventId >= 0 ? { eventId } : {});
  }

  function showOnMap() {
    if (item) focusOn(item.place, item.eventId);
  }

  function setPaused(on) {
    ui.paused = on;
    if (on) speech.stop();
    else if (item) { if (ui.speak) elapsed = 0; speakCue(); }
    syncButtons();
  }

  function toggleSpeak() {
    if (!speech.engine) { game.toast(t('news.noSpeech'), 'warn'); return; }
    ui.speak = !ui.speak;
    if (ui.speak) { elapsed = 0; speakCue(); } else { speech.stop(); waiting = false; }
    syncButtons();
  }

  function syncButtons() {
    playBtn.innerHTML = iconSvg(ui.paused ? 'play' : 'pause');
    playBtn.title = t(ui.paused ? 'news.play' : 'news.pause');
    playBtn.setAttribute('aria-label', playBtn.title);
    speakBtn.classList.toggle('is-active', ui.speak);
    speakBtn.setAttribute('aria-pressed', String(ui.speak));
    speakBtn.title = t(ui.speak ? 'news.speakOn' : 'news.speak');
    sizeBtn.innerHTML = iconSvg(ui.mode === 'large' ? 'minimize' : 'maximize');
    sizeBtn.title = t(ui.mode === 'large' ? 'news.shrink' : 'news.expand');
    sizeBtn.setAttribute('aria-label', sizeBtn.title);
    el.classList.toggle('is-paused', ui.paused);
  }

  function setMode(mode) {
    const was = ui.mode;
    ui.mode = mode;
    for (const m of ['min', 'small', 'large']) el.classList.toggle(`is-${m}`, m === mode);
    shell.setPipExpanded(mode === 'large');
    syncButtons();
    stage.drop();
    if (mode === 'min') speech.stop();
    else if (was === 'min' && item) speakCue();
    if (mode === 'large') { refreshQueue(); renderSide(true); }
    if (item) renderGfx(item.cues[cueIdx]);
    lastPaint = 0;
  }

  // ---- clock ---------------------------------------------------------------------------------------

  let lastFrame = performance.now(), lastPaint = 0;
  const reduced = (() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } })();

  function paint(now) {
    if (ui.mode === 'min' || !item) return;
    try {
      stage.paint(now / 1000, !ui.paused && !item.idle && elapsed * SPEECH_CHARS_PER_SEC < item.cues[cueIdx].text.length);
    } catch (err) {
      if (!paint.warned) { paint.warned = true; console.error('[news] picture failed', err); }
    }
  }

  function frame(now) {
    if (disposed) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - lastFrame) / 1000);
    lastFrame = now;
    if (!item || !game.sim) return;
    if (stingUntil && now > stingUntil) { stingUntil = 0; sting.hidden = true; }
    if (!ui.paused && !stingUntil) {
      elapsed += dt;
      const cue = item.cues[cueIdx];
      const len = cue.text.length;
      const need = Math.max(2.6, len / SPEECH_CHARS_PER_SEC + 0.9);
      if (ui.mode !== 'min') {
        let n = Math.min(len, Math.floor(elapsed * SPEECH_CHARS_PER_SEC));
        while (n < len && n > 0 && !/\s/.test(cue.text[n])) n++; // whole words only
        if (saidEl.textContent.length !== n) { saidEl.textContent = cue.text.slice(0, n); restEl.textContent = cue.text.slice(n); }
        const bar = segs.children[cueIdx];
        if (bar) bar.firstChild.style.width = `${Math.min(100, (elapsed / need) * 100).toFixed(1)}%`;
        if (counters.length) runCounters();
      }
      // read-aloud sets the pace while it speaks, but cannot hold the programme up for ever
      if (elapsed >= need && (!waiting || elapsed > need * 2.5 + 4)) {
        const stale = !pinned && item.tick >= 0 && game.sim.tick - item.tick > 240; // the clock ran away from it
        if (cueIdx + 1 < item.cues.length && !stale) setCue(cueIdx + 1);
        else if (item.idle) { if (elapsed > 12 || rundown().length) startNext(true); }
        else startNext(false);
      }
    }
    const gap = reduced ? 250 : ui.mode === 'large' ? 40 : 66;
    if (ui.mode !== 'min' && now - lastPaint >= gap && canvas.clientWidth) { lastPaint = now; paint(now); }
  }

  /** Keeps up with the simulation: clock, ticker, breaking news, story lists. */
  const follow = throttle(() => {
    if (disposed || !game.sim) return;
    setText(clockEl, `${fmtDate(game.sim.date, { short: true })} · ${String(game.sim.hour).padStart(2, '0')}:00`);
    const archive = !!pinned && !!item && item.tick >= 0 && game.sim.tick - item.tick > 48;
    setText(liveEl, t(archive ? 'news.replay' : 'news.live'));
    liveEl.classList.toggle('is-archive', archive);
    if (!item) return;
    refreshQueue();
    // breaking news pre-empts the running programme, but never flickers
    const top = queue[0];
    const age = performance.now() - startedAt;
    if (top && !pinned && !ui.paused && top.kind === 'breaking' && !played.has(segId(top)) && segId(top) !== item.id && age > (item.idle ? 500 : 7000)) startNext(true);
    else if (item.idle && queue.length && age > 1500) startNext(true);
    renderSide(false);
  }, 500);

  let tickerKey = '', tickerTick = 0;
  /** With a new item on air the crawl starts afresh when its figures have grown old. */
  function renewTicker(breaking) {
    if (Math.abs(game.sim.tick - tickerTick) < (breaking ? 1 : 24)) return;
    tickerTrack.style.opacity = '0';
    setTimeout(() => {
      if (disposed) return;
      refreshTicker();
      try { for (const a of tickerTrack.getAnimations()) if (a.animationName) a.currentTime = 0; } catch { /* the crawl goes on where it is */ }
      tickerTrack.style.opacity = '';
    }, 260);
  }

  function refreshTicker() {
    if (game.sim) tickerTick = game.sim.tick;
    let lines = [];
    try {
      const desk = game.desk;
      if (desk && desk.ticker) lines = (desk.ticker(getLang()) || []).map(str).filter(Boolean);
    } catch { lines = []; }
    if (!lines.length) lines = idleItem(game).cards.map((c) => `${c.label}: ${c.text}`);
    const text = lines.join('   ◆   ') + '   ◆   ';
    if (text === tickerKey) return;
    tickerKey = text;
    setText(tickerA, text);
    setText(tickerB, text);
    tickerTrack.style.animationDuration = `${Math.max(14, text.length / 7.5).toFixed(0)}s`;
  }
  // a new text only at the seam of the crawl, so that it never jumps while being read
  tickerTrack.addEventListener('animationiteration', refreshTicker);

  function checkStory() {
    // after a seek or branch switch the story on air may not have happened (yet)
    stage.drop();
    tickerKey = '';
    refreshTicker();
    const known = !item || item.idle || !item.story || storyList().some((s) => s.id === item.story.id);
    if (!known || (item && item.idle)) { history = []; played = new Set(); startNext(true); }
    if (openStory && !storyList().some((s) => s.id === openStory.id)) openStory = null;
    renderSide(true);
    follow();
  }

  offs.push(
    game.on('tick', follow),
    game.on('sim', checkStory),
    game.on('news:open', (o) => {
      const story = o && o.storyId ? storyList().find((s) => s.id === o.storyId) : null;
      openStory = story || null;
      threadRoot = story ? null : o && o.rootId !== undefined ? o.rootId : null;
      ui.tab = 'stories';
      tabs.set('stories');
      setMode('large');
      if (phone()) requestAnimationFrame(() => el.scrollTo({ top: side.offsetTop - 8 }));
    }),
  );
  const onKey = (e) => {
    if (e.key === 'Escape' && ui.mode === 'large' && shell.el.modalHost.hidden) { e.stopPropagation(); setMode(phone() ? 'min' : 'small'); }
  };
  document.addEventListener('keydown', onKey, true);
  const onResize = throttle(() => { stage.drop(); if (item) renderGfx(item.cues[cueIdx]); }, 300);
  window.addEventListener('resize', onResize);
  offs.push(() => document.removeEventListener('keydown', onKey, true), () => window.removeEventListener('resize', onResize), () => speech.stop());

  setMode(ui.mode);
  if (game.sim) { refreshTicker(); startNext(true); follow(); }
  requestAnimationFrame(frame);

  return {
    dispose() {
      disposed = true;
      for (const off of offs) off();
    },
  };
}

