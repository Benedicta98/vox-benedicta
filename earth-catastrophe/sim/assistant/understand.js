// Reading a question: accent-free tokens, places (own gazetteer with Hungarian case endings),
// event types, metrics, numbers and dates. Everything here is a pure function of the text and
// the world model; deciding what to answer is index.js's job.

import { EVENT_WORDS, METRICS, PLACE_ALIASES, NOT_PLACES, HU_ENDINGS, NUMBER_WORDS, MONTHS, METRIC_COVERS } from './lexicon.js';

const LETTERS = { đ: 'd', ø: 'o', ł: 'l', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i', þ: 'th', ð: 'd' };

/** Lower case, no accents, punctuation to spaces; decimals and signs that matter are kept. */
export function norm(s) {
  return ` ${String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đøłßæœıþð]/g, (c) => LETTERS[c])
    .replace(/(\d)[\u00a0\u202f ](?=\d{3}(\D|$))/g, '$1').replace(/(\d),(?=\d{3}(\D|$))(?!\d{3}\d)/g, '$1').replace(/(\d)[.,](?=\d)/g, '$1.')
    .replace(/[^a-z0-9.%#]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/(^|\D)\./g, '$1 ').replace(/\s+/g, ' ').trim()} `;
}

/** Does the text contain a word starting with the stem ("stem$" = the whole word)? */
export function has(text, stem) {
  if (stem.includes('+')) return stem.split('+').every((s) => has(text, s));
  return stem.endsWith('$') ? text.includes(` ${stem.slice(0, -1)} `) : text.includes(` ${stem}`);
}
export const any = (text, stems) => stems.some((s) => has(text, s));

const gazetteers = new WeakMap();

function gazetteer(world) {
  let g = gazetteers.get(world);
  if (g) return g;
  g = new Map();
  const add = (name, entry) => {
    const k = norm(name || '').trim();
    if (!k) return;
    const old = g.get(k);
    if (!old || entry.w > old.w) g.set(k, entry);
  };
  world.countries.forEach((c, id) => { const e = { kind: 'country', id, w: 3e9 + c.pop }; add(c.name, e); add(c.nameHu, e); });
  world.cities.forEach((c, id) => { const e = { kind: 'city', id, w: c.pop }; add(c.name, e); add(c.nameHu, e); });
  (world.volcanoes || []).forEach((v, id) => { const e = { kind: 'volcano', id, w: 1 }; add(v.name, e); add(v.nameHu, e); });
  for (const [alias, target] of Object.entries(PLACE_ALIASES)) if (g.has(target) && !(g.has(alias) && g.get(alias).kind === 'country')) g.set(alias, g.get(target));
  gazetteers.set(world, g);
  return g;
}

/** Possible base forms of an inflected last word: "tokioba" → "tokio", "budapesttel" → "budapest". */
function bases(word) {
  const out = [[word, 0]];
  const m = /^(.{2,})([bcdfghjklmnpqrstvwxz])\2[ae]l$/.exec(word);
  if (m) out.push([m[1] + m[2], 2]);
  for (const e of HU_ENDINGS) if (word.length - e.length >= (e.length === 1 ? 4 : 3) && word.endsWith(e)) out.push([word.slice(0, -e.length), e.length === 1 ? 1 : 2]);
  return out;
}

/** Places named in the text, in order: [{ kind, id, lat, lon, from, to }] (token positions). */
export function findPlaces(world, text, original = '') {
  const g = gazetteer(world), tok = text.trim().split(' '), out = [];
  const capital = new Set(String(original).split(/[.!?]\s+/).flatMap((s) => s.trim().split(/\s+/).slice(1)).filter((w) => /^\p{Lu}/u.test(w)).map((w) => norm(w).trim().split(' ')[0]));
  for (let i = 0; i < tok.length;) {
    let hit = null;
    for (let len = Math.min(5, tok.length - i); len >= 1 && !hit; len--) {
      const head = tok.slice(i, i + len - 1).join(' '), last = tok[i + len - 1];
      if (/^\d/.test(tok[i])) break;
      for (const [b, cut] of bases(last)) {
        const key = head ? `${head} ${b}` : b;
        const e = g.get(key);
        if (!e) continue;
        if (len === 1) {
          const common = NOT_PLACES.has(b) || NOT_PLACES.has(last) || EVENT_WORDS.some(([, w]) => w.some((x) => !x.includes(' ') && last.startsWith(x.replace('$', ''))));
          if (last.length <= 3 && e.kind !== 'country' && !capital.has(last)) continue;
          if (common && !(capital.has(last) && cut === 0 && !NUMBER_WORDS[last])) continue;
          // short stems of lower-case words are too ambiguous unless written as a name
          if (cut && b.length < 4 && !capital.has(last)) continue;
          // a one-letter ending is only believed for bigger places
          if (cut === 1 && e.kind !== 'country' && e.w < 3e5 && !capital.has(last)) continue;
          if (e.kind === 'volcano' && b.length < 5 && !capital.has(last)) continue;
        }
        hit = { kind: e.kind, id: e.id, from: i, to: i + len };
        break;
      }
    }
    if (hit) {
      const o = hit.kind === 'country' ? world.countries[hit.id] : hit.kind === 'city' ? world.cities[hit.id] : world.volcanoes[hit.id];
      out.push({ ...hit, lat: o.lat, lon: o.lon });
      i = hit.to;
    } else i++;
  }
  return out;
}

export function findEventType(text) {
  for (const [type, words] of EVENT_WORDS) if (any(text, words)) return type;
  return null;
}

export function findMetrics(text) {
  const hit = METRICS.filter((m) => any(text, m.w));
  return hit.filter((m) => !hit.some((x) => METRIC_COVERS[x.id] === m.id));
}

/** First number in front of (or, for %, attached to) one of the unit stems, or null. */
export function numberFor(text, units) {
  const tok = text.trim().split(' ');
  for (let i = 0; i < tok.length; i++) {
    const m = /^#?(\d+(?:\.\d+)?)(%?)$/.exec(tok[i]);
    const v = m ? Number(m[1]) : NUMBER_WORDS[tok[i]];
    if (v === undefined) continue;
    if (m && m[2] && units.includes('%')) return v;
    const scale = { ezer: 1e3, thousand: 1e3, millio: 1e6, million: 1e6, milliard: 1e9, billion: 1e9 };
    let j = i + 1, k = 1;
    while (tok[j] && Object.keys(scale).some((s) => tok[j].startsWith(s) && !tok[j].startsWith(`${s}l`) ? (k *= scale[tok[j].startsWith('milliard') ? 'milliard' : s], true) : false)) j++;
    // "5000 beds", but also "5000 hospital beds"
    for (const w of [tok[j], /^[a-z]/.test(tok[j] || '') ? tok[j + 1] : '']) if (w && units.some((u) => w === u || (u.length > 1 && w.startsWith(u)))) return v * k;
  }
  return null;
}

/** Any plain number of the text (a magnitude, a category), or null. */
export function plainNumber(text) {
  const m = / (\d+(?:\.\d+)?)(?= )/.exec(text);
  return m ? Number(m[1]) : null;
}

/**
 * A point in time as a tick of the simulation, or null. Knows ISO dates, "2030. március 14.",
 * "14 March", "20. nap" / "day 20", and offsets ("3 nap múlva", "two weeks ago", "tegnap").
 */
export function findTick(text, original, sim) {
  const start = sim.state.startEpochMs, at = (y, m, d) => Math.round((Date.UTC(y, m, d) - start) / 3600000);
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(original);
  if (iso) return at(+iso[1], +iso[2] - 1, +iso[3]);
  const now = new Date(sim.epochMs);
  for (let mo = 0; mo < 12; mo++) for (const name of MONTHS[mo]) {
    const m = new RegExp(` (?:(\\d{4}) )?(?:(\\d{1,2})(?:st|nd|rd|th)? (?:of )?)?${name}[a-z]{0,3}(?: (\\d{1,2})(?:st|nd|rd|th|an|en|jen|ig|re|ra)?(?= ))?(?: (\\d{4}))?`).exec(text);
    if (!m || (name.length <= 3 && !m[2] && !m[3])) continue;
    if (!m[1] && !m[2] && !m[3] && !m[4] && name === 'may') continue;
    const day = Number(m[3] || m[2] || 1);
    if (day < 1 || day > 31) continue;
    let year = Number(m[1] || m[4] || 0);
    if (!year) year = now.getUTCFullYear();
    return at(year, mo, day);
  }
  let m = / (\d+) (?:nap|napra|napjara|naphoz|napig|napjahoz|napon|napjan)(?= )/.exec(text);
  const ago = any(text, ['ezelott', 'ago$', 'korabban', 'vissza', 'back$', 'earlier']) || / (?:napja|hete|honapja|oraja|eve) /.test(text);
  const ahead = any(text, ['mulva', 'elore', 'ahead', 'forward', 'later$', 'tovabb', 'in$', 'lepj', 'advance']);
  if (m && !ago && !ahead) return (Number(m[1]) - 1) * 24;
  m = / day (\d+)/.exec(text);
  if (m) return (Number(m[1]) - 1) * 24;
  if (any(text, ['tegnap', 'yesterday'])) return sim.tick - 24;
  if (any(text, ['holnap', 'tomorrow'])) return sim.tick + 24;
  if (any(text, ['mult het', 'last week'])) return sim.tick - 168;
  if (any(text, ['jovo het', 'next week'])) return sim.tick + 168;
  if (any(text, ['kezdetere', 'kezdetehez', 'elejere', 'to the start', 'to the beginning', 'the beginning'])) return 0;
  if (ago || ahead) {
    const h = numberFor(text, ['ora', 'hour']), d = numberFor(text, ['nap', 'day']), w = numberFor(text, ['het', 'week']), mo = numberFor(text, ['honap', 'month']), y = numberFor(text, ['ev', 'year']);
    const n = y !== null ? y * 8760 : mo !== null ? mo * 720 : w !== null ? w * 168 : d !== null ? d * 24 : h !== null ? h
      : any(text, ['a year', 'egy ev']) ? 8760 : any(text, ['a month']) ? 720 : any(text, ['a week']) ? 168 : any(text, ['a day']) ? 24 : null;
    if (n !== null && n !== undefined) return Math.round(sim.tick + (ago ? -n : n));
  }
  return null;
}

const HU_HINT = /[őűáíóúéöü]| (hogy|van|mi|mit|mik|mennyi|hany|hanyan|az|es|mutasd|vigyel|miert|legyen|kerem|segits|helyzet|orszag|varos|most|allitsd|toltsd|ugorj|jelentes|mekkora|hol|melyik|ban|egy|szunet|folytasd) /;
/** Language guess for a caller that gives none. */
export function guessLang(original, text) {
  return HU_HINT.test(String(original).toLowerCase()) || HU_HINT.test(text) ? 'hu' : 'en';
}
