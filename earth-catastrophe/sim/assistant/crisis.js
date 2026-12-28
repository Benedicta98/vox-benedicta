// Crisis advice and orders: reads the command catalogues of the modules (ARCHITECTURE §9),
// picks targets, ranks what makes sense right now, and turns sentences into command payloads.

import { cityFacts, countryFacts, tollOf } from '../news/facts.js';
import { fmtDuration, money, fmtNum, capFirst } from '../news/format.js';
import { ORDER_WORDS } from './lexicon.js';
import { any, numberFor } from './understand.js';
import { threatsTo, inCountry, topEvents } from './answers.js';

export function catalogue(sim) {
  const out = [];
  for (const m of sim.modules || []) {
    if (!m.queries || !m.queries.commands) continue;
    let list = null;
    try { list = sim.query(m.id, 'commands'); } catch { list = null; }
    if (Array.isArray(list)) out.push(...list);
  }
  const role = sim.config.player && sim.config.player.kind;
  // entries without `roles` belong to governments; a mayor gets the city ones, an organisation the rest but policy
  return role ? out.filter((c) => (c.roles ? c.roles.includes(role) : role === 'country' || (role === 'city' ? c.target === 'city' : c.target !== 'city' && c.type !== 'epi:setPolicy'))) : out;
}

const L = (x, lang) => (x && typeof x === 'object' ? x[lang] || x.en || x.hu || '' : String(x ?? ''));

/** Who and what an order would concern when the question does not say. */
export function pickTargets(sim, place) {
  const pl = sim.config.player, world = sim.world;
  let country = -1, city = -1;
  if (place && place.kind === 'city') { city = place.id; country = world.cityCountry[city]; } else if (place && place.kind === 'country') country = place.id;
  else if (pl && pl.kind === 'country') country = pl.id;
  else if (pl && pl.kind === 'city') { city = pl.id; country = world.cityCountry[city]; }
  if (country < 0) {
    const w = topEvents(sim, 1, (e) => (e.params && e.params.country >= 0) || e.country >= 0)[0];
    const by = w && w.countries ? Object.entries(w.countries).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] : null;
    if (w) country = by ? Number(by[0]) : w.country;
  }
  let threat = null;
  if (city < 0) {
    const mine = (id) => country < 0 || world.cityCountry[id] === country;
    threat = threatsTo(sim, mine).sort((a, b) => b.level - a.level || a.eta - b.eta || a.city - b.city)[0] || null;
    if (threat) city = threat.city;
    else if (country >= 0) {
      let best = 0;
      for (const id of world.countryCities[country] || []) { const w = sim.cities.damage[id] * sim.cities.pop[id]; if (sim.cities.damage[id] > 0.01 && w > best) { best = w; city = id; } }
      if (city < 0) city = (world.countryCities[country] || [])[0] ?? -1;
    }
  } else threat = threatsTo(sim, (id) => id === city)[0] || null;
  const ev = sim.events.ofType('meteor_impact').find((e) => e.phase === 'forecast') || null;
  return { country, city, threat, event: ev };
}

export function defaults(cmd) {
  const p = {};
  for (const [k, d] of Object.entries(cmd.params || {})) if (cmd.type === 'epi:setPolicy' && k !== 'npi') continue; // leaves the country's other settings alone
  else if (d && d.default !== undefined && d.default !== null) p[k] = d.default;
  return p;
}

function withTarget(cmd, params, tg) {
  if (cmd.target === 'city') return tg.city >= 0 ? { city: tg.city, ...params } : null;
  if (cmd.target === 'country') return tg.country >= 0 ? { country: tg.country, ...params } : null;
  if (cmd.target === 'event') return tg.event ? { event: tg.event.id, ...params } : null;
  return { ...params };
}

/** Cost as text; null = depends on circumstances. */
export function costText(t, cmd, payload) {
  const usd = Number.isFinite(payload.usd) ? payload.usd : cmd.costUsd;
  if (Number.isFinite(usd)) return usd > 0 ? money(usd, t.lang) : t.T('nincs közvetlen költsége', 'no direct cost');
  return t.T('a mérettől függ', 'depends on the scale');
}

export function paramText(t, cmd, payload) {
  const out = [];
  for (const [k, d] of Object.entries(cmd.params || {})) {
    const v = payload[k];
    if (v === undefined || v === null || (typeof v === 'string' && !(d.optionLabels || {})[v])) continue;
    let s = typeof v === 'number' ? fmtNum(v, t.lang, Number.isInteger(v) ? 0 : 2) : typeof v === 'boolean' ? (v ? t.T('igen', 'yes') : t.T('nem', 'no')) : L((d.optionLabels || {})[v] || v, t.lang);
    if (k === 'usd') s = money(v, t.lang);
    else if (typeof v === 'number' && d.max === 1 && d.min === 0) s = `${Math.round(v * 100)}%`;
    else if (d.unit && typeof v === 'number') s += ` ${d.unit === 'h' ? t.T('óra', 'hours') : d.unit === 'd' ? t.T('nap', 'days') : L(d.unit, t.lang)}`;
    out.push(`${L(d.label, t.lang).toLowerCase()}: ${s}`);
  }
  return out.join(', ');
}

export function targetName(t, cmd, payload) {
  if (cmd.target === 'city' && payload.city !== undefined) return t.city(payload.city);
  if (cmd.target === 'country' && payload.country !== undefined) return t.country(payload.country);
  if (cmd.target === 'event' && payload.event !== undefined) { const e = t.sim.events.get(payload.event); return e ? t.title(e) : ''; }
  return t.T('világ', 'world');
}

export function commandAction(t, cmd, payload) {
  return { type: 'command', command: cmd.type, payload, label: `${L(cmd.label, t.lang)} – ${targetName(t, cmd, payload)}`, describe: L(cmd.describe, t.lang), costUsd: Number.isFinite(payload.usd) ? payload.usd : cmd.costUsd ?? null };
}

/** How much sense a command makes now: { score, why } — score 0 = leave it out. */
function relevance(t, cmd, tg, k, c) {
  const { sim, T } = t, epi = sim.events.ofType('epidemic').length > 0, th = tg.threat, hrs = th ? Math.max(1, th.eta - sim.tick) : 0;
  const soon = th ? T(`${capFirst(t.pack.subj(t.facts(th.ev)))} ${fmtDuration(hrs, 'hu', 'within')} elérheti a várost.`, `${capFirst(t.pack.subj(t.facts(th.ev)))} may reach the city within ${fmtDuration(hrs, 'en')}.`) : '';
  switch (cmd.type) {
    case 'impactor:deflect': return tg.event ? { score: 95, why: T('Egy égitest tart a Föld felé.', 'A body is heading for the Earth.') } : { score: 0 };
    case 'crisis:warn': return th && sim.cities.alert[tg.city] < 2 ? { score: 90, why: soon } : { score: 0 };
    case 'crisis:evacuate': return th && th.level >= 0.3 ? { score: 60 + 30 * th.level, why: soon } : { score: 0 };
    case 'health:surge': return k && (k.hospRatio > 0.85 || k.injured > 2000) ? { score: k.hospRatio > 0.85 ? 82 : 58, why: T(`A kórházak terheltsége ${Math.round(k.hospRatio * 100)}%, ellátásra szoruló sérült: ${t.n0(k.injured)}.`, `Hospitals are at ${Math.round(k.hospRatio * 100)}% of capacity; injured needing care: ${t.n0(k.injured)}.`) } : { score: 0 };
    case 'epi:setPolicy': return k && k.infectious >= 100 && epi ? { score: k.epiPrev > 2e-3 ? 74 : 42, why: T(`Fertőzőképes betegek az országban: ${t.n0(k.infectious)}.`, `Infectious people in the country: ${t.n0(k.infectious)}.`) } : { score: 0 };
    case 'epi:fundVaccine': return epi ? { score: 50, why: T('Járvány van folyamatban.', 'An epidemic is under way.') } : { score: 0 };
    case 'crisis:deploy': return k && (k.injured > 100 || k.displaced > 1000) ? { score: 66, why: T(`${capFirst(t.q(k.displaced))} ember él az otthonán kívül.`, `${capFirst(t.q(k.displaced))} people are away from home.`) } : { score: 0 };
    case 'crisis:cityRelief': return c && c.damage > 0.01 ? { score: 56, why: T(`Az épületállomány károsodása ${Math.round(c.damage * 100)}%.`, `Damage to the building stock: ${Math.round(c.damage * 100)}%.`) } : { score: 0 };
    case 'grid:priority': return c && Math.min(c.power, c.water, c.comms) < 0.9 ? { score: 60, why: T(`Áram: ${Math.round(c.power * 100)}%, víz: ${Math.round(c.water * 100)}%.`, `Power ${Math.round(c.power * 100)}%, water ${Math.round(c.water * 100)}%.`) } : { score: 0 };
    case 'crisis:requestAid': return k && (k.displaced > 1e5 || k.lossUsd > k.budget) ? { score: 52, why: T(`A kár ${t.usd(k.lossUsd)}, a válságkeret ${t.usd(k.budget)}.`, `Damage is ${t.usd(k.lossUsd)}, the emergency budget ${t.usd(k.budget)}.`) } : { score: 0 };
    case 'crisis:appropriate': return k && k.lossUsd > 2 * k.budget ? { score: 40, why: T(`A válságkeret ${t.usd(k.budget)}.`, `The emergency budget is ${t.usd(k.budget)}.`) } : { score: 0 };
    case 'recovery:priority': return c && c.damage > 0.05 ? { score: 30, why: T(`Az épületállomány károsodása ${Math.round(c.damage * 100)}%.`, `Damage to the building stock: ${Math.round(c.damage * 100)}%.`) } : { score: 0 };
    case 'crisis:sendAid': return k && k.displaced > 1e4 && !(sim.config.player && sim.config.player.kind === 'country' && sim.config.player.id === tg.country) ? { score: 48, why: T(`${capFirst(t.q(k.displaced))} ember él az otthonán kívül.`, `${capFirst(t.q(k.displaced))} people are away from home.`) } : { score: 0 };
    case 'crisis:setPriorities': return k && k.displaced > 1000 ? { score: 22, why: '' } : { score: 0 };
    default: return { score: 21, why: '' };
  }
}

/** Options for the player, best first, with executable actions. */
export function options(t, place) {
  const { sim, T } = t, tg = pickTargets(sim, place), list = catalogue(sim);
  if (!list.length) return { text: T('Ebben a szimulációban nincs betöltve olyan modul, amely beavatkozást kínálna.', 'No module offering interventions is loaded in this simulation.'), blocks: [], actions: [] };
  const k = tg.country >= 0 ? countryFacts(sim, tg.country) : null, c = tg.city >= 0 ? cityFacts(sim, tg.city) : null, rows = [];
  for (const cmd of list) {
    const r = relevance(t, cmd, tg, k, c), payload = r.score > 0 ? withTarget(cmd, defaults(cmd), tg) : null;
    if (payload) rows.push({ cmd, payload, ...r });
  }
  rows.sort((a, b) => b.score - a.score);
  const top = rows.slice(0, 6), where = tg.country >= 0 ? t.country(tg.country) : '', whereIn = tg.country >= 0 ? t.countryIn(tg.country) : '';
  if (!top.length) return { text: T(`Most nincs sürgős teendő${where ? ` (${where})` : ''}: nincs közeledő veszély, és a kórházak bírják a terhelést.`, `Nothing is urgent right now${where ? ` (${where})` : ''}: no approaching hazard, and hospitals are coping.`), blocks: [], actions: [] };
  const evs = tg.country >= 0 ? topEvents(sim, 3, (e) => inCountry(sim, e, tg.country)) : [];
  const text = [T(`Összegyűjtöttem a lehetőségeket${where ? ` (${where})` : ''}.`, `Here are the options${where ? ` for ${whereIn}` : ''}.`),
    evs.length ? t.S(T(`a helyzetet most ez határozza meg: ${t.join(evs.map((e) => t.phrase(e)))}`, `what defines the situation now: ${t.join(evs.map((e) => t.phrase(e)))}`)) : '',
    k ? t.S(T(`a válságkeretben ${t.usd(k.budget)} van`, `the emergency budget holds ${t.usd(k.budget)}`)) : '',
    t.S(T(`az első javaslat: ${L(top[0].cmd.label, 'hu')} – ${targetName(t, top[0].cmd, top[0].payload)}`, `first suggestion: ${L(top[0].cmd.label, 'en')} – ${targetName(t, top[0].cmd, top[0].payload)}`)), top[0].why,
    T('Magamtól semmit nem hajtok végre, a döntés a tiéd.', 'I carry out nothing on my own; the decision is yours.')].filter(Boolean).join(' ');
  return {
    text,
    blocks: [{ type: 'table', title: T('Beavatkozási lehetőségek', 'Possible interventions'), columns: t.hu ? ['Intézkedés', 'Cél', 'Beállítás', 'Költség', 'Indok'] : ['Measure', 'Target', 'Settings', 'Cost', 'Reason'], rows: top.map((r) => [L(r.cmd.label, t.lang), targetName(t, r.cmd, r.payload), paramText(t, r.cmd, r.payload), costText(t, r.cmd, r.payload), r.why || '–']) }],
    actions: top.map((r) => commandAction(t, r.cmd, r.payload)),
  };
}

/** The command a sentence asks for: { cmd, payload, explicitTarget } | { missing } | null. */
export function readOrder(t, text, place) {
  const { sim } = t, hit = ORDER_WORDS.find(([, w]) => any(text, w));
  if (!hit) return null;
  let cmd = catalogue(sim).find((c) => c.type === hit[0]);
  if (hit[0] === 'crisis:deploy' && place && place.kind === 'city') cmd = catalogue(sim).find((c) => c.type === 'crisis:cityRelief') || cmd;
  if (!cmd) return { unavailable: hit[0] };
  const pl = sim.config.player, tg = { country: -1, city: -1, event: null };
  if (place && place.kind === 'city') { tg.city = place.id; tg.country = sim.world.cityCountry[place.id]; } else if (place && place.kind === 'country') tg.country = place.id;
  else if (pl && pl.kind === 'country') tg.country = pl.id;
  else if (pl && pl.kind === 'city') { tg.city = pl.id; tg.country = sim.world.cityCountry[pl.id]; }
  tg.event = pickTargets(sim, place).event;
  const params = defaults(cmd), P = cmd.params || {}, pc = numberFor(text, ['%', 'szazalek', 'percent']);
  const clamp = (k, v) => { const d = P[k]; params[k] = Math.max(d.min ?? v, Math.min(d.max ?? v, v)); };
  if (pc !== null) for (const k of ['fraction', 'npi', 'boost']) if (P[k]) { clamp(k, pc / 100); break; }
  if (P.fraction && pc === null && any(text, ['mindenki', 'teljes', 'egesz', 'everyone', 'everybody', 'entire', 'whole'])) clamp('fraction', 1);
  if (P.gdpPct && pc !== null) clamp('gdpPct', pc);
  if (P.travel && any(text, ['hatar', 'border', 'utaz', 'travel'])) {
    delete params.npi;
    clamp('travel', any(text, ['nyisd', 'nyissuk', 'nyit', 'open', 'reopen']) ? 1 : pc !== null ? 1 - pc / 100 : 0);
  } else if (P.npi && pc === null) {
    const now = tg.country >= 0 ? sim.countries.npi[tg.country] : 0;
    if (any(text, ['enyhits', 'ease', 'relax'])) clamp('npi', now * 0.5);
    else if (any(text, ['szigorits', 'tighten'])) clamp('npi', now + 0.25);
    else if (any(text, ['felold', 'vege a', 'lift', 'no restriction', 'end the'])) clamp('npi', 0); else if (any(text, ['lezaras', 'zard le', 'zarjuk le', 'lockdown', 'teljes'])) clamp('npi', 0.8); }
  const beds = numberFor(text, ['agy', 'ferohely', 'bed']), days = numberFor(text, ['nap', 'day']), hours = numberFor(text, ['ora', 'hour']), usd = numberFor(text, ['dollar', 'usd']);
  if (P.beds && beds) clamp('beds', beds);
  if (P.days && days) clamp('days', days);
  if (P.hours && (hours || days)) clamp('hours', hours || days * 24);
  if (P.usd && usd) clamp('usd', usd);
  if (P.system) { const s = [['water', ['viz', 'water']], ['comms', ['hirkozles', 'internet', 'comms', 'communication']], ['transport', ['kozleked', 'ut$', 'transport', 'road']], ['health', ['korhaz', 'hospital']]].find(([, w]) => any(text, w)); if (s) params.system = s[0]; }
  const payload = withTarget(cmd, params, tg);
  return payload ? { cmd, payload } : { cmd, missing: cmd.target };
}

export { L as localized, tollOf };
