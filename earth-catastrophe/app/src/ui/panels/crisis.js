// Crisis management: the player's role (country, city or international organisation), the
// situation board (threats with arrival times, alerts, hospitals, money), the measures the
// simulation modules offer (their command catalogues, grouped by target) and the log of
// issued orders with their outcomes.

import { h, clear, setText } from '../dom.js';
import { iconSvg } from '../icons.js';
import { registerStrings, fmtNum } from '../../i18n.js';
import {
  t, L, fmtInt, fmtCompact, fmtPct, fmtUsd, placeName, countryName, cityName, countrySelect, severityInfo, eventTitle,
  runCommand, commandCatalogue, tryQuery, tickDateText, EVENT_TYPES, eventTypeLabel,
} from './common.js';
import {
  add, section, statGrid, keyedList, paramControl, paramText, placeSearch, commandTracker, commandHistory, effectiveConfig, etaText,
  hazardLabel, setChip, gate, goCity, goCountry, goEvent, hospRatio, sumOf, popMean, tx, activeOf, topK,
} from './layers.js';

registerStrings('crisis', {
  hu: {
    title: 'Válságkezelés', tabs: { situation: 'Helyzet', actions: 'Intézkedések', log: 'Napló' },
    role: { country: 'Ország kormánya', city: 'Városvezetés', org: 'Nemzetközi szervezet', none: 'Nincs szerep' },
    orgName: 'Nemzetközi segélyszervezet', pickRole: 'Kinek a nevében döntesz?',
    roleText: 'A választott ország vagy város döntéseit te hozod meg; a többi kormány önállóan cselekszik. Nemzetközi szervezetként bármely országnak segíthetsz.',
    take: 'Szerep átvétele', change: 'Szerepváltás', leave: 'Szerep leadása', cancel: 'Mégse', chooseCity: 'Válassz várost: írd be a nevét.',
    ai: 'A többi kormány önállóan reagál', aiHint: 'Kikapcsolva egyetlen kormány sem riaszt és nem hoz intézkedést magától.',
    threats: 'Veszélyek a hatáskörödben', noThreats: 'Jelenleg nincs előre jelzett veszély a hatáskörödbe tartozó városokban.', moreThreats: 'További {n} veszélyeztetett helyszín',
    events: 'Események a hatáskörödben', noEvents: 'A hatáskörödben most nincs aktív esemény.',
    goals: 'Célok', hospital: 'Kórházi terhelés', budget: 'Vészhelyzeti keret', aid: 'Kapott segély', aidGlobal: 'Segélyek összesen', injured: 'Ellátandó sérült', displaced: 'Otthonát elhagyta', power: 'Áramellátás', threatened: 'Fenyegetett város',
    alertLevel: 'Riasztás', evacuated: 'Kitelepítve', damage: 'Épületkár',
    alert: { 0: 'nincs riasztás', 1: 'figyelmeztetés', 2: 'riasztás', 3: 'kitelepítés' },
    warn: 'Riasztás', evacuate: 'Kitelepítés', warned: 'Riasztva', beds: '{n} ágy szükséges',
    target: { city: 'Városi intézkedések', country: 'Országos intézkedések', event: 'Eseményhez kötött intézkedések', global: 'Általános intézkedések', abroad: 'Más országok segítése' },
    debt: 'Adósság (GDP)', quality: 'Reagálás minősége', need: 'Napi igény', fund: 'Nemzetközi alap', appeals: 'Segélykérések', noAppeals: 'Jelenleg egyetlen ország sem kér segítséget.', appealText: 'kér {need}, eddig kapott {got}', refusedToast: '{name}: elutasítva – {error}.', okToast: '{name}: végrehajtva.', queuedToast: '{name}: rögzítve, az idő indításakor lép életbe.',
    noCommands: 'A betöltött szimulációs modulok most nem kínálnak intézkedést.', noEventTarget: 'Nincs olyan aktív esemény, amelyre az intézkedés vonatkozhatna.',
    targetCity: 'Melyik városban?', targetCountry: 'Melyik országban?', targetEvent: 'Melyik eseménynél?',
    options: 'Beállítások', run: 'Elrendelés', cost: 'Költség: {v}', free: 'Külön költség nélkül', costVaries: 'A költség a beállításoktól függ', overBudget: 'Meghaladja a rendelkezésre álló keretet ({v}).',
    status: { pending: 'Végrehajtásra vár', ok: 'Végrehajtva', failed: 'Elutasítva' }, waitClock: 'Rögzítve – az idő indításakor lép életbe.',
    logEmpty: 'Még nem adtál ki utasítást ebben a játékban.', configChange: 'Szimulációs beállítás módosítása', spawn: 'Esemény indítása: {name}',
    error: { no_such_event: 'az esemény már nem aktív', too_late: 'ehhez már túl késő', limit_reached: 'ebből több nem adható ki', bad_amount: 'érvénytelen mennyiség', bad_days: 'érvénytelen időtartam', bad_payload: 'hiányos vagy hibás adatok', bad_priority: 'érvénytelen elsőbbség', bad_system: 'érvénytelen rendszer', debt_limit: 'az ország nem vehet fel több hitelt', no_funds: 'nincs elég pénz a keretben', no_need: 'erre most nincs szükség', no_programme: 'nincs futó oltóanyag-program', nothing_to_set: 'nincs mit beállítani', too_many_units: 'nem telepíthető több tábori kórház', unknown_command: 'ismeretlen intézkedés', not_spawned: 'az esemény itt nem jöhet létre', bad_city: 'érvénytelen város', bad_country: 'érvénytelen ország', unknown_city: 'ismeretlen város', unknown_country: 'ismeretlen ország', no_budget: 'nincs elég pénz a keretben', budget: 'nincs elég pénz a keretben', insufficient_funds: 'nincs elég pénz a keretben', unknown_event: 'az esemény már nem aktív', bad_event: 'az esemény már nem aktív' },
  },
  en: {
    title: 'Crisis management', tabs: { situation: 'Situation', actions: 'Measures', log: 'Log' },
    role: { country: 'National government', city: 'City leadership', org: 'International organisation', none: 'No role' },
    orgName: 'International relief organisation', pickRole: 'On whose behalf do you decide?',
    roleText: 'You take the decisions of the chosen country or city; other governments act on their own. As an international organisation you can help any country.',
    take: 'Take the role', change: 'Change role', leave: 'Give up the role', cancel: 'Cancel', chooseCity: 'Choose a city: type its name.',
    ai: 'Other governments respond on their own', aiHint: 'When off, no government issues warnings or takes measures by itself.',
    threats: 'Threats in your area', noThreats: 'No forecast threat to the cities in your area at the moment.', moreThreats: '{n} more threatened places',
    events: 'Events in your area', noEvents: 'No active event in your area at the moment.',
    goals: 'Goals', hospital: 'Hospital load', budget: 'Emergency funds', aid: 'Aid received', aidGlobal: 'Total aid', injured: 'Injured needing care', displaced: 'Displaced', power: 'Electricity', threatened: 'Threatened cities',
    alertLevel: 'Alert', evacuated: 'Evacuated', damage: 'Building damage',
    alert: { 0: 'no alert', 1: 'advisory', 2: 'warning', 3: 'evacuation' },
    warn: 'Warn', evacuate: 'Evacuate', warned: 'Warned', beds: '{n} beds needed',
    target: { city: 'City measures', country: 'National measures', event: 'Event measures', global: 'General measures', abroad: 'Helping other countries' },
    debt: 'Debt (GDP)', quality: 'Quality of response', need: 'Daily need', fund: 'International fund', appeals: 'Appeals for aid', noAppeals: 'No country is asking for help at the moment.', appealText: 'asks for {need}, received {got}', refusedToast: '{name}: refused – {error}.', okToast: '{name}: carried out.', queuedToast: '{name}: recorded, takes effect when time starts running.',
    noCommands: 'The loaded simulation modules offer no measures at the moment.', noEventTarget: 'There is no active event this measure could apply to.',
    targetCity: 'In which city?', targetCountry: 'In which country?', targetEvent: 'For which event?',
    options: 'Options', run: 'Order', cost: 'Cost: {v}', free: 'No separate cost', costVaries: 'The cost depends on the options', overBudget: 'More than the funds available ({v}).',
    status: { pending: 'Waiting', ok: 'Carried out', failed: 'Refused' }, waitClock: 'Recorded – takes effect when time starts running.',
    logEmpty: 'You have not issued any order in this game yet.', configChange: 'Simulation setting changed', spawn: 'Event started: {name}',
    error: { no_such_event: 'the event is no longer active', too_late: 'it is too late for this', limit_reached: 'no more of these can be issued', bad_amount: 'invalid amount', bad_days: 'invalid duration', bad_payload: 'incomplete or invalid data', bad_priority: 'invalid priority', bad_system: 'invalid system', debt_limit: 'the country cannot borrow more', no_funds: 'not enough funds', no_need: 'not needed at the moment', no_programme: 'no vaccine programme is running', nothing_to_set: 'nothing to set', too_many_units: 'no more field hospitals can be deployed', unknown_command: 'unknown measure', not_spawned: 'the event cannot occur here', bad_city: 'invalid city', bad_country: 'invalid country', unknown_city: 'unknown city', unknown_country: 'unknown country', no_budget: 'not enough funds', budget: 'not enough funds', insufficient_funds: 'not enough funds', unknown_event: 'the event is no longer active', bad_event: 'the event is no longer active' },
  },
});

export const errorText = (e) => (e && typeof e === 'object' ? L(e) : tx(`crisis.error.${e}`, String(e || '').replace(/_/g, ' ')));
export const alertChipTone = (lv) => (lv >= 3 ? 'chip--critical' : lv === 2 ? 'chip--bad' : lv === 1 ? 'chip--warn' : '');
export const alertText = (lv) => t(`crisis.alert.${Math.max(0, Math.min(3, lv || 0))}`);

const commandLabel = (sim, type) => { const c = commandCatalogue(sim).find((x) => x.type === type); return c ? L(c.label) : type; };

/** Issues an order. The outcome toast comes from the tracker (see register), with localised reasons. */
export function order(ctx, type, payload) {
  const cmd = runCommand(ctx, type, payload, { silent: true });
  if (ctx.game.paused) ctx.game.toast(t('crisis.queuedToast', { name: commandLabel(ctx.game.sim, type) }));
  return cmd;
}

let tab = 'situation';
const targets = { city: -1, country: -1, event: -1, abroad: -1 };

/** Is this city within the player's responsibility? */
function inCharge(world, role, city) {
  if (!role) return false;
  if (role.kind === 'org') return true;
  if (role.kind === 'city') return role.id === city;
  return world.cityCountry[city] === role.id;
}

/** Threatened cities (soonest first) accepted by the filter: [{ key, ev, city, eta, level, hazard }]. */
const HORIZON_H = 30 * 24; // a projection further out than this is an outlook, not something to act on

export function threatsFor(sim, accept) {
  const out = [];
  for (const ev of sim.events.active) {
    for (const th of ev.threats || []) if (th.city >= 0 && th.eta - sim.tick < HORIZON_H && accept(th.city)) out.push({ key: `${ev.id}:${th.city}:${th.hazard || ''}`, ev, ...th });
  }
  return out.sort((a, b) => a.eta - b.eta || b.level - a.level || a.city - b.city);
}

/** One threatened city with its warning state and quick orders (reused by the inspector). */
export function threatList(ctx, { empty, showEvent = true } = {}) {
  const { game } = ctx;
  const types = new Set(commandCatalogue(game.sim).map((c) => c.type));
  return keyedList(h('div.list'), {
    key: (x) => x.key,
    empty: empty || t('crisis.noThreats'),
    create(x0) {
      let x = x0;
      const eta = h('span.ps-eta.num'), sev = h('span.chip'), alert = h('span.chip'), sub = h('span.row-sub');
      const warn = types.has('crisis:warn') ? h('button.btn.btn--sm', { type: 'button', onclick: () => order(ctx, 'crisis:warn', { city: x.city, level: 2 }) }, t('crisis.warn')) : null;
      const evac = types.has('crisis:evacuate') ? h('button.btn.btn--sm', { type: 'button', onclick: () => order(ctx, 'crisis:evacuate', { city: x.city, fraction: 0.6 }) }, t('crisis.evacuate')) : null;
      const el = h('div.row.ps-threat',
        h('button.ps-threat-main', { type: 'button', onclick: () => goCity(ctx, x.city) }, h('span.row-title', cityName(game.world, x.city)), sub),
        h('div.ps-threat-side', eta, sev), h('div.ps-threat-foot', alert, h('span.ps-spring'), warn, evac));
      return {
        el,
        update(n) {
          x = n;
          const sim = game.sim;
          setText(eta, etaText(sim, x.eta));
          setText(sub, showEvent ? `${hazardLabel(x.hazard || '')} · ${eventTitle(sim, x.ev)}` : hazardLabel(x.hazard || ''));
          const s = severityInfo(x.level);
          setChip(sev, t(`common.severity.${s.key}`), s.chip);
          const lv = sim.cities.alert[x.city], ev = sim.cities.evacuated[x.city];
          setChip(alert, ev >= 1 ? `${alertText(lv)} · ${t('crisis.evacuated')}: ${fmtCompact(ev)}` : alertText(lv), alertChipTone(lv));
          if (warn) { warn.disabled = lv >= 2; setText(warn, lv >= 2 ? t('crisis.warned') : t('crisis.warn')); }
          if (evac) evac.disabled = lv >= 3;
        },
      };
    },
  });
}

/**
 * Card of one catalogue command: description, cost, options, one-tap execution and the
 * outcome in place. getTarget() returns the target id (or null when there is none).
 */
export function commandCard(ctx, cmd, getTarget, { budget } = {}) {
  const { game } = ctx;
  const tracker = commandTracker(game);
  const controls = Object.keys(cmd.params || {}).map((k) => ({ k, c: paramControl(cmd.params[k], { onchange: () => sync() }) }));
  const cost = h('span.ps-cmd-cost.num'), result = h('div.ps-cmd-result', { hidden: true, role: 'status' });
  const btn = h('button.btn.btn--primary.btn--sm', { type: 'button', onclick: () => issue() }, t('crisis.run'));
  const summary = h('span.faint');
  const opts = controls.length ? h('details.ps-cmd-opts', h('summary', t('crisis.options'), summary), h('div.stack', controls.map((x) => x.c.el))) : null;
  const el = h('div.ps-cmd', h('div.ps-cmd-head', h('div.row-main', h('div.row-title', L(cmd.label) || cmd.type), h('div.row-sub', L(cmd.describe) || '')), btn), opts, cost, result);
  let sent = null;
  function payload() {
    const p = {};
    if (cmd.target && cmd.target !== 'global') p[cmd.target] = getTarget();
    for (const { k, c } of controls) p[k] = c.get();
    return p;
  }
  function issue() {
    const id = cmd.target && cmd.target !== 'global' ? getTarget() : 0;
    if (id == null || id < 0) return;
    sent = order(ctx, cmd.type, payload());
    sync();
  }
  function sync() {
    const id = cmd.target && cmd.target !== 'global' ? getTarget() : 0;
    btn.disabled = id == null || id < 0;
    setText(summary, controls.length ? controls.slice(0, 3).map(({ k, c }) => paramText(cmd.params[k], c.get(), game.world)).join(' · ') : '');
    const p = payload();
    let usd = typeof cmd.costUsd === 'number' ? cmd.costUsd : typeof p.usd === 'number' ? p.usd : null;
    if (cmd.type === 'health:surge' && id >= 0) { const q = tryQuery(game.sim, cmd.moduleId, 'surgeCost', p, null); if (typeof q === 'number') usd = q; }
    const b = budget ? budget() : null;
    const over = usd != null && b != null && usd > b;
    setText(cost, over ? `${t('crisis.cost', { v: fmtUsd(usd) })} · ${t('crisis.overBudget', { v: fmtUsd(b) })}` : usd == null ? t('crisis.costVaries') : usd > 0 ? t('crisis.cost', { v: fmtUsd(usd) }) : t('crisis.free'));
    cost.classList.toggle('is-bad', over);
    result.hidden = !sent;
    if (sent) {
      const r = tracker.result(sent);
      setText(result, !r ? t('crisis.waitClock') : r.ok === false ? `${t('crisis.status.failed')}: ${errorText(r.error)}` : t('crisis.status.ok'));
      result.className = `ps-cmd-result${!r ? '' : r.ok === false ? ' is-bad' : ' is-good'}`;
    }
  }
  sync();
  return { el, update: sync };
}

/** Log of the player's orders: .update(). */
function orderLog(ctx) {
  const { game } = ctx;
  const tracker = commandTracker(game);
  const catalogue = new Map(commandCatalogue(game.sim).map((c) => [c.type, c]));
  const describe = (c) => {
    const def = catalogue.get(c.type), p = c.payload || {};
    if (c.type === 'spawn') return [t('crisis.spawn', { name: eventTypeLabel(p.eventType) }), ''];
    if (c.type === 'config') return [t('crisis.configChange'), ''];
    const where = p.city != null ? cityName(game.world, p.city) : p.country != null ? countryName(game.world, p.country) : p.event != null ? ((e) => (e ? eventTitle(game.sim, e) : ''))(game.sim.events.get(p.event)) : '';
    const parts = def ? Object.keys(def.params || {}).filter((k) => p[k] != null).map((k) => `${L(def.params[k].label)}: ${paramText(def.params[k], p[k], game.world)}`) : [];
    return [`${def ? L(def.label) : c.type}${where ? ` – ${where}` : ''}`, parts.join(' · ')];
  };
  const list = keyedList(h('div.list'), {
    key: (r) => `${r.cmd.seq}:${r.cmd.tick}`,
    empty: t('crisis.logEmpty'),
    create(item) {
      const [title, detail] = describe(item.cmd);
      const chip = h('span.chip'), sub = h('span.row-sub');
      const el = h('div.row', h('span.row-main', h('span.row-title', { style: { display: 'block' } }, title), sub), chip);
      return {
        el,
        update(r) {
          const res = tracker.result(r.cmd);
          const failed = res && res.ok === false;
          setChip(chip, t(`crisis.status.${r.pending ? 'pending' : failed ? 'failed' : 'ok'}`), r.pending ? 'chip--accent' : failed ? 'chip--bad' : 'chip--good');
          setText(sub, [tickDateText(game.sim, r.cmd.tick), detail, failed ? errorText(res.error) : ''].filter(Boolean).join(' · '));
        },
      };
    },
  });
  return { el: list.el, update: (force) => list.update(commandHistory(game.sim, (c) => c.by === 'player', 60), force) };
}

/** Player-role chooser. onpick(player | null). */
export function rolePicker(ctx, current, onpick, oncancel) {
  const world = ctx.game.world;
  let kind = current ? current.kind : 'country';
  let id = current && current.id != null ? current.id : -1;
  const host = h('div.stack');
  const btn = h('button.btn.btn--primary', { type: 'button', onclick: () => onpick(kind === 'org' ? { kind: 'org' } : { kind, id }) }, t('crisis.take'));
  const seg = h('div.seg', { role: 'group' }, ['country', 'city', 'org'].map((k) => h('button', { type: 'button', dataset: { k }, onclick: () => { if (kind !== k) { kind = k; id = -1; } draw(); } }, t(`crisis.role.${k}`))));
  const picked = h('div.ps-where');
  function sync() {
    btn.disabled = kind !== 'org' && !(id >= 0);
    const rec = kind === 'city' ? world.cities[id] : null;
    setText(picked, rec ? `${placeName(rec)}, ${countryName(world, rec.country)}` : t('crisis.chooseCity'));
    picked.classList.toggle('is-set', !!rec);
  }
  function draw() {
    for (const b of seg.children) { b.classList.toggle('is-active', b.dataset.k === kind); b.setAttribute('aria-pressed', String(b.dataset.k === kind)); }
    clear(host);
    if (kind === 'country') {
      const home = id >= 0 ? id : world.countries.findIndex((c) => c.iso3 === 'HUN');
      id = home >= 0 ? home : world.countries.findIndex((c) => c.pop > 0);
      host.append(countrySelect(world, { value: id, includeAll: false, onchange: (v) => { id = v; sync(); } }));
    } else if (kind === 'city') host.append(placeSearch(ctx, { kinds: ['city'], placeholder: t('kit.findCity'), onpick: (p) => { id = p.id; sync(); } }).el, picked);
    sync();
  }
  draw();
  return h('div.stack', h('h3', t('crisis.pickRole')), h('p.dim', t('crisis.roleText')), seg, host,
    h('div.cluster', btn, current ? h('button.btn', { type: 'button', onclick: () => onpick(null) }, t('crisis.leave')) : null, oncancel ? h('button.btn.btn--ghost', { type: 'button', onclick: oncancel }, t('crisis.cancel')) : null));
}

export function roleName(world, role) {
  if (!role) return t('crisis.role.none');
  if (role.kind === 'org') return t('crisis.orgName');
  return role.kind === 'city' ? cityName(world, role.id) : countryName(world, role.id);
}

function mount(root, ctx) {
  const { game } = ctx;
  const world = game.world;
  let parts = [];
  let choosing = false;
  let signature = '';
  const role = () => effectiveConfig(game.sim).player || null;
  const setRole = (p) => { game.command('config', { player: p, ...(p ? { mode: 'crisis' } : {}) }); choosing = false; targets.city = targets.country = -1; build(); };

  const aiBox = h('input', { type: 'checkbox', onchange: () => game.command('config', { aiGovernments: aiBox.checked }) });

  function build() {
    clear(root); parts = [];
    const r = role();
    signature = JSON.stringify([r, game.sim.config.player, tab, choosing]);
    if (!r || choosing) {
      root.append(rolePicker(ctx, r, setRole, r ? () => { choosing = false; build(); } : null));
      if (!r) root.append(aiToggle());
      return;
    }
    root.append(
      h('div.ps-role', h('span', { html: iconSvg(r.kind === 'org' ? 'hand-helping' : r.kind === 'city' ? 'building-2' : 'landmark', { size: 22 }) }),
        h('button.ps-role-main', { type: 'button', disabled: r.kind === 'org', onclick: () => (r.kind === 'city' ? goCity(ctx, r.id) : goCountry(ctx, r.id)) }, h('strong', roleName(world, r)), h('span.row-sub', t(`crisis.role.${r.kind}`))),
        h('button.btn.btn--sm', { type: 'button', onclick: () => { choosing = true; build(); } }, t('crisis.change'))),
      h('div.tabs', { role: 'tablist' }, ['situation', 'actions', 'log'].map((k) => h(`button${k === tab ? '.is-active' : ''}`, { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => { tab = k; build(); } }, t(`crisis.tabs.${k}`)))),
    );
    if (tab === 'situation') situation(r); else if (tab === 'actions') actions(r); else log();
    update(true);
  }

  const aiToggle = () => { aiBox.checked = effectiveConfig(game.sim).aiGovernments; return h('div.stack', h('label.check', aiBox, t('crisis.ai')), h('p.faint', t('crisis.aiHint'))); };

  function situation(r) {
    const K = () => game.sim.countries, C = () => game.sim.cities;
    const c = r.kind === 'country' ? r.id : r.kind === 'city' ? world.cityCountry[r.id] : -1;
    const n = (col) => (c >= 0 ? K()[col][c] : sumOf(K()[col]));
    const hosp = { label: t('crisis.hospital'), get: () => { const cap = n('hospCap'), load = n('hospLoad'), x = cap > 0 ? load / cap : 0; return { v: fmtPct(x), tone: x > 1 ? 'bad' : x > 0.8 ? 'warn' : '', note: t('crisis.beds', { n: fmtCompact(load) }) }; } };
    const org = () => tryQuery(game.sim, 'crisis.response', 'appeals', undefined, null);
    const status = () => tryQuery(game.sim, 'crisis.response', 'status', { country: c }, null);
    const threatened = { label: t('crisis.threatened'), get: (sim) => { const m = new Set(threatsFor(sim, (x) => inCharge(world, r, x)).map((x) => x.city)).size; return { v: fmtInt(m), tone: m ? 'warn' : '' }; } };
    const defs = r.kind === 'city'
      ? [
        { label: t('crisis.alertLevel'), get: () => ({ v: alertText(C().alert[r.id]), tone: C().alert[r.id] >= 2 ? 'bad' : C().alert[r.id] ? 'warn' : '' }) },
        { label: t('crisis.evacuated'), get: () => ({ v: fmtCompact(C().evacuated[r.id]) }) },
        { label: t('crisis.damage'), get: () => ({ v: fmtPct(C().damage[r.id]), tone: C().damage[r.id] > 0.15 ? 'bad' : C().damage[r.id] > 0.02 ? 'warn' : '' }) },
        { label: t('crisis.injured'), get: () => ({ v: fmtCompact(C().injured[r.id]) }) },
        { label: t('crisis.displaced'), get: () => ({ v: fmtCompact(C().displaced[r.id]) }) },
        { label: t('crisis.power'), get: () => ({ v: fmtPct(C().power[r.id]), tone: C().power[r.id] < 0.5 ? 'bad' : C().power[r.id] < 0.8 ? 'warn' : '' }) },
        hosp, { label: t('crisis.budget'), get: () => ({ v: fmtUsd(n('budget')) }) },
      ]
      : [
        threatened, hosp,
        r.kind === 'org' && org() ? { label: t('crisis.fund'), get: () => ({ v: fmtUsd(org().fundUsd) }) } : { label: t('crisis.budget'), get: () => ({ v: fmtUsd(n('budget')) }) },
        { label: c >= 0 ? t('crisis.aid') : t('crisis.aidGlobal'), get: () => ({ v: fmtUsd(n('aid')) }) },
        { label: t('crisis.injured'), get: () => ({ v: fmtCompact(n('injured')) }) },
        { label: t('crisis.displaced'), get: () => ({ v: fmtCompact(n('displaced')) }) },
        { label: t('crisis.power'), get: (sim) => { const v = c >= 0 ? K().power[c] : popMean(sim, 'power'); return { v: fmtPct(v), tone: v < 0.5 ? 'bad' : v < 0.8 ? 'warn' : '' }; } },
      ];
    if (r.kind === 'country' && status()) defs.push(
      { label: t('crisis.need'), get: () => ({ v: fmtUsd(status().needPerDayUsd) }) },
      { label: t('crisis.debt'), get: () => ({ v: `${fmtNum(status().debtGdpPct, 1)}%` }) });
    const stats = statGrid(defs);
    const threats = threatList(ctx), more = h('div.ps-more', { hidden: true });
    const events = keyedList(h('div.list'), { key: (e) => e.id, empty: t('crisis.noEvents'), create: (ev0) => {
      let ev = ev0;
      const title = h('span.row-title'), chip = h('span.chip');
      return { el: h('button.row', { type: 'button', onclick: () => goEvent(ctx, ev) }, h('span.ps-row-icon', { html: iconSvg((EVENT_TYPES[ev.type] || {}).icon || 'triangle-alert', { size: 18 }) }), h('span.row-main', title), chip),
        update(e) { ev = e; setText(title, eventTitle(game.sim, ev)); const s = severityInfo(ev.severity); setChip(chip, t(`common.severity.${s.key}`), s.chip); } };
    } });
    const appeals = r.kind === 'org' && org() ? keyedList(h('div.list'), { key: (a) => a.country, empty: t('crisis.noAppeals'), create: (a0) => {
      const sub = h('span.row-sub');
      return { el: h('div.row', h('button.ps-role-main', { type: 'button', onclick: () => goCountry(ctx, a0.country) }, h('span.row-title', countryName(world, a0.country)), sub), h('button.btn.btn--sm', { type: 'button', onclick: () => { targets.country = a0.country; tab = 'actions'; build(); } }, t('crisis.tabs.actions'))),
        update(a) { setText(sub, t('crisis.appealText', { need: fmtUsd(a.needUsd), got: fmtUsd(a.receivedUsd) })); } };
    } }) : null;
    const goals = game.scenario && game.scenario.goals;
    add(root,
      goals && goals.length ? h('details.ps-goals', { open: game.sim.tick < 24 * 7 }, h('summary', t('crisis.goals')), h('ul', goals.map((g) => h('li', L(g))))) : null,
      stats.el, section(t('crisis.threats'), threats.el, more), section(t('crisis.events'), events.el), appeals ? section(t('crisis.appeals'), appeals.el) : null, aiToggle());
    const local = (ev) => (r.kind === 'org' ? ev.severity >= 0.2 : r.kind === 'country' ? ev.country === r.id || (ev.countries && ev.countries[r.id] > 0) : !!(ev.hits && Object.values(ev.hits).some((x) => x[r.id] !== undefined)) || (ev.threats || []).some((x) => x.city === r.id));
    parts.push((force) => {
      const sim = game.sim;
      stats.update(sim);
      const all = threatsFor(sim, (x) => inCharge(world, r, x));
      threats.update(all.slice(0, 12), force);
      more.hidden = all.length <= 12;
      if (all.length > 12) setText(more, t('crisis.moreThreats', { n: fmtInt(all.length - 12) }));
      if (appeals && org()) appeals.update(org().appeals.slice(0, 8), force);
      events.update(activeOf(sim, local).slice(0, 8), force);
    });
  }

  function actions(r) {
    const cmds = commandCatalogue(game.sim).filter((c) => (c.roles ? c.roles.includes(r.kind) : r.kind === 'country' || (r.kind === 'city' ? c.target === 'city' : c.target !== 'city' && c.type !== 'epi:setPolicy')));
    if (!cmds.length) { root.append(h('div.empty', t('crisis.noCommands'))); return; }
    const budget = () => { const c = r.kind === 'country' ? r.id : r.kind === 'city' ? world.cityCountry[r.id] : targets.country; return c >= 0 ? game.sim.countries.budget[c] : null; };
    const cards = [];
    for (const group of ['city', 'country', 'abroad', 'event', 'global']) {
      const target = group === 'abroad' ? 'country' : group;
      const abroad = (c) => r.kind === 'country' && c.type === 'crisis:sendAid';
      const list = cmds.filter((c) => (c.target || 'global') === target && abroad(c) === (group === 'abroad'));
      if (!list.length) continue;
      let chooser = null;
      const refresh = () => { for (const c of cards) c.update(); };
      if (target === 'city') chooser = cityChooser(r, refresh);
      if (group === 'abroad') {
        const others = (id) => id !== r.id && world.countries[id].pop > 0;
        if (!(targets.abroad >= 0) || !others(targets.abroad)) targets.abroad = topK(world.countries.length, (i) => (others(i) ? game.sim.countries.displaced[i] + 1 : 0), 1)[0].id;
        const sel = countrySelect(world, { value: targets.abroad, includeAll: false, filter: others, onchange: (v) => { targets.abroad = v; refresh(); } });
        chooser = h('label.field', h('span.field-label', t('crisis.targetCountry')), sel);
      } else if (target === 'country') {
        if (r.kind === 'country') targets.country = r.id;
        else {
          if (!(targets.country >= 0)) { const s = game.selection; targets.country = s && s.kind === 'country' ? s.id : world.countries.findIndex((c) => c.iso3 === 'HUN'); }
          const sel = countrySelect(world, { value: targets.country, includeAll: false, onchange: (v) => { targets.country = v; refresh(); } });
          chooser = h('label.field', h('span.field-label', t('crisis.targetCountry')), sel);
        }
      }
      if (target === 'event') chooser = eventChooser(refresh);
      const made = list.map((c) => commandCard(ctx, c, () => targets[group], { budget: target === 'event' || target === 'global' ? null : budget }));
      cards.push(...made);
      root.append(section(t(`crisis.target.${group}`), chooser, h('div.list', made.map((m) => m.el))));
    }
    parts.push(() => { for (const c of cards) c.update(); });
  }

  function cityChooser(r, refresh) {
    if (r.kind === 'city') { targets.city = r.id; return null; }
    if (r.kind === 'org') {
      const s = game.selection;
      if (s && s.kind === 'city') targets.city = s.id;
      const name = h('div.ps-where');
      const show = () => { setText(name, targets.city >= 0 ? cityName(world, targets.city) : t('crisis.chooseCity')); name.classList.toggle('is-set', targets.city >= 0); };
      show();
      return h('div.field', h('span.field-label', t('crisis.targetCity')), placeSearch(ctx, { kinds: ['city'], placeholder: t('kit.findCity'), onpick: (p) => { targets.city = p.id; show(); refresh(); } }).el, name);
    }
    // own cities: threatened ones first, then by population
    const threat = new Map();
    for (const x of threatsFor(game.sim, (c) => world.cityCountry[c] === r.id)) if (!threat.has(x.city)) threat.set(x.city, x);
    const ids = [...world.countryCities[r.id]].sort((a, b) => (threat.has(b) ? 1 : 0) - (threat.has(a) ? 1 : 0) || world.cities[b].pop - world.cities[a].pop);
    if (!ids.includes(targets.city)) targets.city = ids.length ? ids[0] : -1;
    const s = game.selection;
    if (s && s.kind === 'city' && ids.includes(s.id)) targets.city = s.id;
    const sel = h('select.select', { onchange: () => { targets.city = +sel.value; refresh(); } }, ids.map((id) => h('option', { value: String(id) }, `${cityName(world, id)}${threat.has(id) ? ` – ${hazardLabel(threat.get(id).hazard)}, ${etaText(game.sim, threat.get(id).eta)}` : ''}`)));
    sel.value = String(targets.city);
    return h('label.field', h('span.field-label', t('crisis.targetCity')), sel);
  }

  function eventChooser(refresh) {
    const evs = activeOf(game.sim, () => true).slice(0, 40);
    const s = game.selection;
    if (s && s.kind === 'event' && evs.some((e) => e.id === s.id)) targets.event = s.id;
    if (!evs.some((e) => e.id === targets.event)) targets.event = evs.length ? evs[0].id : -1;
    if (!evs.length) return h('div.empty', t('crisis.noEventTarget'));
    const sel = h('select.select', { onchange: () => { targets.event = +sel.value; refresh(); } }, evs.map((e) => h('option', { value: String(e.id) }, eventTitle(game.sim, e))));
    sel.value = String(targets.event);
    return h('label.field', h('span.field-label', t('crisis.targetEvent')), sel);
  }

  function log() {
    const l = orderLog(ctx);
    root.append(l.el);
    parts.push((force) => l.update(force));
  }

  function update(force) {
    if (!choosing && JSON.stringify([role(), game.sim.config.player, tab, choosing]) !== signature) { build(); return; }
    for (const p of parts) p(force);
  }
  build();
  const pass = gate(400);
  let seq = game.sim.state.commands.seq;
  const poll = setInterval(() => { const s = game.sim.state.commands.seq; if (s !== seq) { seq = s; update(true); } }, 300);
  return { update() { if (pass()) update(false); }, dispose() { clearInterval(poll); } };
}

export function register(shell, ctx) {
  ctx.game.on('sim', ({ reason }) => { if (reason === 'new' || reason === 'load') tab = 'situation'; });
  commandTracker(ctx.game).on((cmd, res) => {
    if (cmd.by !== 'player' || cmd.type === 'spawn' || cmd.type === 'config' || !cmd.type.includes(':')) return;
    const name = commandLabel(ctx.game.sim, cmd.type);
    if (res.ok === false) ctx.game.toast(t('crisis.refusedToast', { name, error: errorText(res.error) }), 'bad');
    else ctx.game.toast(t('crisis.okToast', { name }), 'good');
  });
  shell.registerPanel({
    id: 'crisis', icon: 'shield-alert', title: { hu: 'Válságkezelés', en: 'Crisis management' }, slot: 'left', group: 1, order: 20, mount,
    badge(ctx) {
      const sim = ctx.game.sim, r = sim && sim.config.player;
      if (!r || r.kind === 'org') return 0;
      return threatsFor(sim, (c) => inCharge(sim.world, r, c)).filter((x) => sim.cities.alert[x.city] < 2).length;
    },
  });
}
