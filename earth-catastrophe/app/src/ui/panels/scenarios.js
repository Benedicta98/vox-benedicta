// Scenario browser and new-game form: sandbox presets, crisis management, observer,
// historical reconstructions (with documented facts, sources and the disclaimer),
// alternative histories, and a free new game with its own seed and date.

import { h, clear } from '../dom.js';
import { iconSvg } from '../icons.js';
import { registerStrings } from '../../i18n.js';
import { t, L, fmtDate, countryName } from './common.js';
import { add, section, paramControl, tx, isNarrow } from './layers.js';
import { rolePicker, roleName } from './crisis.js';

registerStrings('scen', {
  hu: {
    kinds: { free: 'Szabad játék', sandbox: 'Homokozó', crisis: 'Válságkezelés', observer: 'Megfigyelő', historical: 'Történelmi', althistory: 'Alternatív történelem' },
    about: {
      sandbox: 'Szabadon indíthatsz bármilyen eseményt a Föld bármely pontján.', crisis: 'Ország, város vagy nemzetközi szervezet élén kezeled a kibontakozó válságot.', observer: 'A világ magától él; te csak figyeled.',
      historical: 'Dokumentált katasztrófák absztrakt, oktatási célú rekonstrukciója a mai világmodellen.', althistory: 'Mi történne, ha egy történelmi esemény ma, vagy másképp következne be?',
      free: 'Új világ saját kezdődátummal és véletlenmaggal. Ugyanaz a mag és ugyanazok a döntések mindig ugyanazt a történetet adják.',
    },
    empty: 'Nincs betöltött forgatókönyv.', emptyText: 'A forgatókönyvek gyűjteménye most nem érhető el. Szabad játékot így is indíthatsz.', toFree: 'Szabad játék indítása',
    back: 'Vissza a forgatókönyvekhez', briefing: 'A helyzet', goals: 'Célok', facts: 'Dokumentált adatok', sources: 'Források', variant: 'Változat', base: 'Alapváltozat', role: 'Szereped', starts: 'Kezdete', region: 'Helyszín', running: 'Ez fut most',
    seed: 'Véletlenmag', seedHint: 'Üresen hagyva a forgatókönyv saját magja.', date: 'Kezdő dátum', newSeed: 'Új mag', start: 'Játék indítása',
    sureTitle: 'Új játék indítása', sure: 'A folyamatban lévő szimuláció elvész, ha nem mentetted el. Elindítod az új játékot?', sureOk: 'Új játék', started: 'Új játék indult: {name}', failed: 'A játék nem indult el: {msg}', badDate: 'A dátum nem érvényes.',
    mode: 'Játékmód', natural: 'Természeti veszélyek maguktól is jelentkeznek', rate: 'Veszélyek gyakorisága', warming: 'Felmelegedés évtizedenként', ai: 'A kormányok önállóan reagálnak', variants: '{n} változat',
  },
  en: {
    kinds: { free: 'Free game', sandbox: 'Sandbox', crisis: 'Crisis management', observer: 'Observer', historical: 'Historical', althistory: 'Alternative history' },
    about: {
      sandbox: 'Trigger any event anywhere on Earth.', crisis: 'Lead a country, a city or an international organisation through an unfolding crisis.', observer: 'The world runs by itself; you watch.',
      historical: 'Abstract, educational reconstructions of documented disasters on today\'s world model.', althistory: 'What if a historical event happened today, or differently?',
      free: 'A new world with its own start date and random seed. The same seed and the same decisions always give the same story.',
    },
    empty: 'No scenario is loaded.', emptyText: 'The scenario collection is not available at the moment. You can still start a free game.', toFree: 'Start a free game',
    back: 'Back to the scenarios', briefing: 'The situation', goals: 'Goals', facts: 'Documented facts', sources: 'Sources', variant: 'Version', base: 'Base version', role: 'Your role', starts: 'Starts', region: 'Place', running: 'Running now',
    seed: 'Random seed', seedHint: 'Leave empty for the scenario\'s own seed.', date: 'Start date', newSeed: 'New seed', start: 'Start the game',
    sureTitle: 'Start a new game', sure: 'The simulation in progress is lost unless you saved it. Start the new game?', sureOk: 'New game', started: 'New game started: {name}', failed: 'The game did not start: {msg}', badDate: 'The date is not valid.',
    mode: 'Game mode', natural: 'Natural hazards arise on their own', rate: 'Hazard frequency', warming: 'Warming per decade', ai: 'Governments respond on their own', variants: '{n} versions',
  },
});

const KINDS = ['crisis', 'historical', 'althistory', 'sandbox', 'observer'];
const ICONS = { crisis: 'shield-alert', historical: 'history', althistory: 'git-branch', sandbox: 'zap', observer: 'telescope', free: 'globe' };
const ui = { kind: 'crisis', id: null };

/** Starts a game after asking when progress would be lost. */
async function begin(ctx, opts, name, after) {
  const { game, shell } = ctx;
  if (game.sim && game.sim.tick > 24 && !(await shell.confirm({ title: t('scen.sureTitle'), text: t('scen.sure'), okLabel: t('scen.sureOk') }))) return;
  try {
    game.select(null);
    game.newGame(opts);
    if (after) after();
  } catch (err) {
    console.error('[scenarios] start failed', err);
    game.toast(t('scen.failed', { msg: err && err.message ? err.message : String(err) }), 'bad');
    return;
  }
  game.toast(t('scen.started', { name }), 'good');
  const def = game.scenario;
  if (opts.scenarioId && def) {
    const v = (def.variants || []).find((x) => x.id === opts.variantId);
    const f = (v && v.focus) || def.focus;
    if (f) game.focus(f.lat, f.lon, f.altitudeKm || 4000);
  }
  if (game.sim.config.player) { shell.close(); if (!isNarrow()) shell.open('crisis'); } else shell.close();
}

const randomSeed = () => String(1 + Math.floor(Math.random() * 999999));

function mount(root, ctx) {
  const { game } = ctx;
  const world = game.world;

  function list() {
    ui.id = null;
    clear(root); root.scrollTop = 0;
    const all = game.scenarios || [];
    const kinds = KINDS.filter((k) => all.some((s) => s.kind === k));
    for (const s of all) if (!kinds.includes(s.kind)) kinds.push(s.kind);
    if (ui.kind !== 'free' && !kinds.includes(ui.kind)) ui.kind = kinds[0] || 'free';
    const tabs = h('div.ps-chips', { role: 'tablist' }, [...kinds, 'free'].map((k) => h(`button.ps-chip${k === ui.kind ? '.is-active' : ''}`, { type: 'button', role: 'tab', 'aria-selected': String(k === ui.kind), html: iconSvg(ICONS[k] || 'map', { size: 14 }), onclick: () => { ui.kind = k; list(); } }, tx(`scen.kinds.${k}`, k))));
    add(root, all.length ? null : h('div.note.is-warn', h('strong', t('scen.empty')), ' ', t('scen.emptyText')), tabs, h('p.dim', tx(`scen.about.${ui.kind}`, '')));
    if (ui.kind === 'free') { freeForm(); return; }
    root.append(h('div.ps-cards', all.filter((s) => s.kind === ui.kind).map((s) => {
      const role = s.player ? (s.player.kind === 'org' ? t('crisis.orgName') : s.player.kind === 'country' ? countryName(world, world.countries.findIndex((c) => c.iso3 === s.player.iso3)) : s.player.city) : '';
      return h('button.ps-card', { type: 'button', onclick: () => detail(s) },
        h('span.ps-card-meta', s.year ? h('span.num', String(s.year)) : h('span', { html: iconSvg(ICONS[s.kind] || 'map', { size: 15 }) }), h('span', L(s.region) || ''), game.scenario && game.scenario.id === s.id ? h('span.chip.chip--accent', t('scen.running')) : null),
        h('strong', L(s.title)), h('span.dim', L(s.summary)),
        h('span.ps-card-foot', role ? h('span.chip', role) : null, s.variants && s.variants.length ? h('span.chip', t('scen.variants', { n: s.variants.length + 1 })) : null));
    })));
  }

  function detail(s) {
    ui.id = s.id;
    clear(root); root.scrollTop = 0;
    let variantId = null;
    const seed = h('input.input', { type: 'text', inputMode: 'numeric', placeholder: String(s.seed ?? ''), 'aria-label': t('scen.seed') });
    const options = [{ id: null, title: t('scen.base'), summary: L(s.summary) }, ...(s.variants || []).map((v) => ({ id: v.id, title: L(v.title), summary: L(v.summary) }))];
    const name = `v-${s.id}`;
    const variants = options.length > 1 ? h('fieldset.ps-variants', h('legend', t('scen.variant')), options.map((o) => h('label', h('input', { type: 'radio', name, checked: o.id === null, onchange: () => { variantId = o.id; } }), h('span', h('strong', o.title), h('span.dim', o.summary))))) : null;
    const player = s.player ? (s.player.kind === 'org' ? { kind: 'org' } : s.player.kind === 'country' ? { kind: 'country', id: world.countries.findIndex((c) => c.iso3 === s.player.iso3) } : null) : null;
    const start = s.startDate ? new Date(s.startDate) : null;
    const meta = [[t('scen.region'), L(s.region)], start && !Number.isNaN(+start) ? [t('scen.starts'), fmtDate(start)] : null, s.player ? [t('scen.role'), player ? roleName(world, player) : s.player.city] : null].filter((r) => r && r[1]);
    add(root,
      h('div.ps-form-head', h('button.icon-btn', { type: 'button', title: t('scen.back'), 'aria-label': t('scen.back'), html: iconSvg('arrow-left'), onclick: list }), h('h3', L(s.title)), s.year ? h('span.chip.num', String(s.year)) : null),
      meta.length ? h('dl.kv.ps-kv-left', meta.flatMap(([a, b]) => [h('dt', a), h('dd', b)])) : null,
      s.briefing ? section(t('scen.briefing'), h('p.ps-prose', L(s.briefing))) : h('p.ps-prose', L(s.summary)),
      s.goals && s.goals.length ? section(t('scen.goals'), h('ul.ps-goals-list', s.goals.map((g) => h('li', L(g))))) : null,
      variants,
      h('div.ps-start', h('label.field', h('span.field-label', t('scen.seed'), h('span.faint', t('scen.seedHint'))), seed),
        h('button.btn.btn--primary', { type: 'button', html: iconSvg('play', { size: 16 }), onclick: () => begin(ctx, { scenarioId: s.id, variantId, ...(seed.value.trim() ? { seed: seed.value.trim() } : { seed: s.seed }) }, L(s.title)) }, t('scen.start'))),
      L(s.disclaimer) ? h('div.note', L(s.disclaimer)) : null,
      s.facts && s.facts.length ? section(t('scen.facts'), h('dl.ps-facts', s.facts.flatMap((f) => [h('dt', L(f.label)), h('dd', L(f.value))]))) : null,
      s.sources && s.sources.length ? section(t('scen.sources'), h('ul.ps-sources', s.sources.map((x) => h('li', x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener noreferrer' }, L(x.title)) : L(x.title))))) : null);
  }

  function freeForm() {
    const cfg = { mode: 'sandbox', naturalHazards: true, hazardRate: 1, aiGovernments: true, warmingPerDecade: 0 };
    let player = null;
    const seed = h('input.input', { type: 'text', value: randomSeed(), 'aria-label': t('scen.seed') });
    const date = h('input.input', { type: 'date', value: '2030-01-01', min: '1900-01-01', max: '2200-12-31', 'aria-label': t('scen.date') });
    const roleHost = h('div.stack');
    const seg = h('div.seg', { role: 'group' }, ['sandbox', 'crisis', 'observer'].map((k) => h('button', { type: 'button', dataset: { k }, onclick: () => setMode(k) }, t(`scen.kinds.${k}`))));
    function drawRole() {
      clear(roleHost);
      if (cfg.mode !== 'crisis') return;
      if (player) roleHost.append(h('div.row', h('span.row-main', h('strong', roleName(world, player))), h('button.btn.btn--sm', { type: 'button', onclick: () => { player = null; drawRole(); } }, t('crisis.change'))));
      else roleHost.append(rolePicker(ctx, null, (p) => { player = p; drawRole(); }));
    }
    function setMode(k) { cfg.mode = k; for (const b of seg.children) { b.classList.toggle('is-active', b.dataset.k === k); b.setAttribute('aria-pressed', String(b.dataset.k === k)); } drawRole(); }
    setMode('sandbox');
    root.append(h('div.ps-free',
      h('div.field', h('span.field-label', t('scen.mode')), seg), roleHost,
      h('div.ps-two', h('div.field', h('span.field-label', t('scen.seed')), h('div.ps-inline', seed, h('button.icon-btn', { type: 'button', title: t('scen.newSeed'), 'aria-label': t('scen.newSeed'), html: iconSvg('rotate-ccw'), onclick: () => { seed.value = randomSeed(); } }))),
        h('label.field', h('span.field-label', t('scen.date')), date)),
      paramControl({ kind: 'bool', label: t('scen.natural') }, { value: cfg.naturalHazards, onchange: (v) => { cfg.naturalHazards = v; } }).el,
      paramControl({ kind: 'number', label: t('scen.rate'), unit: '×', min: 0, max: 5, step: 0.1 }, { value: 1, onchange: (v) => { cfg.hazardRate = v; } }).el,
      paramControl({ kind: 'number', label: t('scen.warming'), unit: '°C', min: 0, max: 2, step: 0.05 }, { value: 0, onchange: (v) => { cfg.warmingPerDecade = v; } }).el,
      paramControl({ kind: 'bool', label: t('scen.ai') }, { value: cfg.aiGovernments, onchange: (v) => { cfg.aiGovernments = v; } }).el,
      h('button.btn.btn--primary', { type: 'button', html: iconSvg('play', { size: 16 }), onclick: () => {
        const ms = Date.parse(`${date.value}T00:00:00Z`);
        if (!Number.isFinite(ms)) { game.toast(t('scen.badDate'), 'warn'); return; }
        begin(ctx, { seed: seed.value.trim() || randomSeed(), startDate: new Date(ms).toISOString(), config: { ...cfg, player: cfg.mode === 'crisis' ? player : null } }, t('scen.kinds.free'));
      } }, t('scen.start'))));
  }

  const open = ui.id && (game.scenarios || []).find((s) => s.id === ui.id);
  if (open) detail(open); else list();
  return {};
}

export function register(shell) {
  shell.registerPanel({ id: 'scenarios', icon: 'book-open', title: { hu: 'Forgatókönyvek és új játék', en: 'Scenarios & new game' }, slot: 'left', group: 4, order: 10, wide: true, mount });
}
