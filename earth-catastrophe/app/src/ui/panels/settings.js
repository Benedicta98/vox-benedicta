// Settings: simulation rules, player role, language, speed, display quality, saves
// (slots plus export / import as text), performance readout, and what this game is.

import { h, clear, setText } from '../dom.js';
import { iconSvg } from '../icons.js';
import { registerStrings, setLang, getLang, fmtNum } from '../../i18n.js';
import { SPEEDS, BUNDLE_FORMAT } from '../../game.js';
import { t, L, fmtInt, fmtDate } from './common.js';
import { add, section, paramControl, effectiveConfig, liveKv, tx, gate } from './layers.js';
import { rolePicker, roleName } from './crisis.js';

registerStrings('settings', {
  hu: {
    game: 'Szimuláció', mode: 'Játékmód', modes: { sandbox: 'Homokozó', crisis: 'Válságkezelés', observer: 'Megfigyelő', historical: 'Történelmi', alternative: 'Alternatív történelem' },
    natural: 'Természeti veszélyek maguktól is jelentkeznek', rate: 'Veszélyek gyakorisága', warming: 'Felmelegedés évtizedenként', ai: 'A kormányok önállóan reagálnak', role: 'Szerep', change: 'Módosítás', none: 'nincs', applies: 'A módosítások a szimuláció következő órájában lépnek életbe.', seed: 'Véletlenmag',
    display: 'Megjelenítés', lang: 'Nyelv', speed: 'Időgyorsítás', quality: 'Képminőség', q: { minimal: 'Minimális', low: 'Takarékos', medium: 'Közepes', high: 'Magas', auto: 'Automatikus' }, noQuality: 'A képminőség ezen az eszközön nem állítható.',
    saves: 'Mentések', saveName: 'A mentés neve', save: 'Mentés', saved: 'Mentve: {name}', saveFail: 'A mentés nem sikerült: {msg}', load: 'Betöltés', del: 'Törlés', noSaves: 'Még nincs mentésed.', loading: 'Mentések beolvasása…', loaded: 'Betöltve: {name}', loadFail: 'A betöltés nem sikerült: {msg}', volatile: 'Ez a böngészőkeret nem enged tartós tárolást: a mentések az oldal bezárásakor elvesznek. Használd a szöveges mentést.', branches: '{n} idővonal-ág',
    loadTitle: 'Mentés betöltése', loadSure: 'A folyamatban lévő szimuláció elvész, ha nem mentetted el. Betöltöd ezt: {name}?', delTitle: 'Mentés törlése', delSure: 'Véglegesen törlöd ezt a mentést: {name}?',
    text: 'Szöveges mentés', textHint: 'A mentés egyetlen szöveg: másold ki, és tedd el bárhová. Beillesztve bármelyik eszközön folytathatod vele a játékot.', make: 'Szöveg készítése', copy: 'Másolás', copied: 'A mentés szövege a vágólapra került.', copyFail: 'A másolás nem sikerült – jelöld ki a szöveget, és másold ki kézzel.', size: '{n} MB', paste: 'Ide illeszd be a mentés szövegét', loadText: 'Betöltés szövegből', working: 'Készül…',
    err: { not_a_save: 'ez nem az Earth: Catastrophe mentése', save_not_found: 'a mentés nem található', bad_json: 'a szöveg hiányos vagy sérült' },
    perf: 'Teljesítmény', fps: 'Képkocka másodpercenként', rate2: 'Szimulált idő másodpercenként', lag: 'Tartja a kért sebességet', modules: 'Futó szimulációs modul', events: 'Aktív / archivált esemény', world: 'Ország / város', hours: '{n} óra', days: '{n} nap', triangles: 'Háromszög a képen', calls: 'Rajzolási hívás',
    sources: 'Adatforrások és licencek', sourcesLoading: 'Betöltés…', sourcesFail: 'A forráslista nem tölthető be; a teljes jegyzék a docs/ADATFORRASOK.md fájlban van.', software: 'Szoftver: three.js (MIT licenc), Lucide ikonok (ISC licenc); betűk: Saira Condensed és IBM Plex (SIL Open Font License 1.1).', sourcesMore: 'A mezőnkénti eredet, az adatok vonatkozási éve és a becsült értékek jegyzéke: docs/ADATFORRASOK.md.',
    about: 'A játékról', a1: 'Minden, amit itt látsz, kitalált szimuláció: az események, a számok, a hírek és a térképek a játék modelljeiből adódnak. Nem előrejelzés, nem valós riasztás, és döntésekhez nem használható.',
    a2: 'A játék a Global Political Simulator magjára épül: közös a véletlenszám-előállítás, a naptár, az országok azonosítása és a Meridián hírcsatorna, így a két világ később egy játékként futhat.', a3: 'A kórokozók kitaláltak, és csak játékmechanikai jellemzőik vannak. A történelmi forgatókönyvek absztrakt, oktatási célú rekonstrukciók; az adatok forrása a forgatókönyveknél olvasható.', real: 'Valódi vészhelyzetben kövesd a helyi hatóságok utasításait.',
  },
  en: {
    game: 'Simulation', mode: 'Game mode', modes: { sandbox: 'Sandbox', crisis: 'Crisis management', observer: 'Observer', historical: 'Historical', alternative: 'Alternative history' },
    natural: 'Natural hazards arise on their own', rate: 'Hazard frequency', warming: 'Warming per decade', ai: 'Governments respond on their own', role: 'Role', change: 'Change', none: 'none', applies: 'Changes take effect in the next simulated hour.', seed: 'Random seed',
    display: 'Display', lang: 'Language', speed: 'Time acceleration', quality: 'Image quality', q: { minimal: 'Minimal', low: 'Economical', medium: 'Medium', high: 'High', auto: 'Automatic' }, noQuality: 'Image quality cannot be set on this device.',
    saves: 'Saves', saveName: 'Name of the save', save: 'Save', saved: 'Saved: {name}', saveFail: 'Saving failed: {msg}', load: 'Load', del: 'Delete', noSaves: 'You have no saves yet.', loading: 'Reading saves…', loaded: 'Loaded: {name}', loadFail: 'Loading failed: {msg}', volatile: 'This browser frame does not allow lasting storage: saves are lost when the page closes. Use the text save.', branches: '{n} timeline branches',
    loadTitle: 'Load a save', loadSure: 'The simulation in progress is lost unless you saved it. Load {name}?', delTitle: 'Delete a save', delSure: 'Permanently delete this save: {name}?',
    text: 'Save as text', textHint: 'The save is a single text: copy it and keep it anywhere. Paste it on any device to go on with the game.', make: 'Make the text', copy: 'Copy', copied: 'The text of the save is on the clipboard.', copyFail: 'Copying failed – select the text and copy it by hand.', size: '{n} MB', paste: 'Paste the text of a save here', loadText: 'Load from text', working: 'Working…',
    err: { not_a_save: 'this is not an Earth: Catastrophe save', save_not_found: 'the save was not found', bad_json: 'the text is incomplete or damaged' },
    perf: 'Performance', fps: 'Frames per second', rate2: 'Simulated time per second', lag: 'Keeps the requested speed', modules: 'Running simulation modules', events: 'Active / archived events', world: 'Countries / cities', hours: '{n} hours', days: '{n} days', triangles: 'Triangles in view', calls: 'Draw calls',
    sources: 'Data sources and licences', sourcesLoading: 'Loading…', sourcesFail: 'The source list could not be loaded; the full register is in docs/ADATFORRASOK.md.', software: 'Software: three.js (MIT licence), Lucide icons (ISC licence); typefaces: Saira Condensed and IBM Plex (SIL Open Font License 1.1).', sourcesMore: 'Per-field provenance, reference years and the list of estimated values: docs/ADATFORRASOK.md.',
    about: 'About the game', a1: 'Everything you see here is a fictional simulation: the events, figures, news and maps come from the game\'s models. It is not a forecast or a real warning and must not be used for decisions.',
    a2: 'The game is built on the kernel of the Global Political Simulator: it shares its random numbers, calendar, country identities and the Meridián news channel, so that the two worlds can later run as one game.', a3: 'Pathogens are invented and have gameplay traits only. Historical scenarios are abstract, educational reconstructions; the sources of the figures are listed with each scenario.', real: 'In a real emergency follow the instructions of your local authorities.',
  },
});

const errText = (err) => { const m = err && err.message ? err.message : String(err); return tx(`settings.err.${m}`, m); };
const defaultName = (sim) => fmtDate(sim.date, { short: true });

// The text form of a save: gzip + base64 where the browser can compress (about a tenth of the
// JSON), plain JSON otherwise. Both are accepted when loading.
const PREFIX = 'EC1:';
async function pack(json) {
  if (typeof CompressionStream !== 'function') return json;
  const bytes = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  const parts = [];
  for (let i = 0; i < bytes.length; i += 24573) parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24573)))); // a multiple of 3: chunks join cleanly
  return PREFIX + parts.join('');
}
async function unpack(text) {
  const s = text.replace(/^\s+/, '');
  if (!s.startsWith(PREFIX)) return JSON.parse(s);
  const bin = atob(s.slice(PREFIX.length).replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}

async function copyText(area) {
  try { await navigator.clipboard.writeText(area.value); return true; } catch { /* blocked in some frames */ }
  try { area.focus(); area.select(); return document.execCommand('copy'); } catch { return false; }
}

function mount(root, ctx) {
  const { game, shell } = ctx;
  const send = (patch) => game.command('config', patch);
  let disposed = false;

  // ---- simulation rules ----
  const cfg = effectiveConfig(game.sim);
  let sendTimer = 0, patch = {};
  const later = (p) => { Object.assign(patch, p); clearTimeout(sendTimer); sendTimer = setTimeout(flush, 350); }; // a dragged slider is one command
  const flush = () => { clearTimeout(sendTimer); if (Object.keys(patch).length) { send(patch); patch = {}; } };
  const modes = ['sandbox', 'crisis', 'observer', 'historical', 'alternative'];
  const mode = h('select.select', { onchange: () => send({ mode: mode.value }) }, modes.map((m) => h('option', { value: m }, t(`settings.modes.${m}`))));
  const natural = paramControl({ kind: 'bool', label: t('settings.natural') }, { value: cfg.naturalHazards, onchange: (v) => send({ naturalHazards: v }) });
  const ai = paramControl({ kind: 'bool', label: t('settings.ai') }, { value: cfg.aiGovernments, onchange: (v) => send({ aiGovernments: v }) });
  const rate = paramControl({ kind: 'number', label: t('settings.rate'), unit: '×', min: 0, max: 5, step: 0.1 }, { value: cfg.hazardRate, onchange: (v) => later({ hazardRate: v }) });
  const warming = paramControl({ kind: 'number', label: t('settings.warming'), unit: '°C', min: 0, max: 2, step: 0.05 }, { value: cfg.warmingPerDecade, onchange: (v) => later({ warmingPerDecade: v }) });
  mode.value = cfg.mode;
  const roleHost = h('div');
  function drawRole(edit) {
    const p = effectiveConfig(game.sim).player;
    clear(roleHost);
    if (edit) roleHost.append(rolePicker(ctx, p, (x) => { send({ player: x, ...(x ? { mode: 'crisis' } : {}) }); if (x) mode.value = 'crisis'; drawRole(false); }, () => drawRole(false)));
    else roleHost.append(h('div.spread', h('span', h('span.dim', `${t('settings.role')}: `), h('strong', p ? roleName(game.world, p) : t('settings.none'))), h('button.btn.btn--sm', { type: 'button', onclick: () => drawRole(true) }, t('settings.change'))));
  }
  drawRole(false);
  const seedKv = liveKv();
  seedKv.set([[t('settings.seed'), String(game.sim.state.seed)]]);

  // ---- display ----
  const langSeg = h('div.seg', { role: 'group' }, [['hu', 'Magyar'], ['en', 'English']].map(([id, name]) => h(`button${getLang() === id ? '.is-active' : ''}`, { type: 'button', lang: id, 'aria-pressed': String(getLang() === id), onclick: () => { if (getLang() !== id) { setLang(id); game.setLang(id); } } }, name)));
  const speed = h('select.select', { onchange: () => game.setSpeed(+speed.value) }, SPEEDS.map((s, i) => h('option', { value: String(i) }, L(s.label))));
  speed.value = String(game.speedIndex);
  const offSpeed = game.on('speed', () => { speed.value = String(game.speedIndex); });
  const quality = qualityField();

  function qualityField() {
    const g = ctx.globe;
    if (!g || typeof g.setQuality !== 'function') return h('p.faint', t('settings.noQuality'));
    const levels = ['auto', 'minimal', 'low', 'medium', 'high'];
    let cur = 'auto';
    try { cur = localStorage.getItem('ec.quality') || 'auto'; } catch { /* storage may be blocked */ }
    const seg = h('div.seg', { role: 'group' }, levels.map((q) => h('button', { type: 'button', dataset: { q }, onclick: () => { try { g.setQuality(q); if (ctx.local && ctx.local.setQuality) ctx.local.setQuality(q); cur = q; try { localStorage.setItem('ec.quality', q); } catch { /* storage may be blocked */ } } catch (err) { console.warn('[settings] quality', err); } sync(); } }, tx(`settings.q.${q}`, q))));
    const sync = () => { for (const b of seg.children) { b.classList.toggle('is-active', b.dataset.q === cur); b.setAttribute('aria-pressed', String(b.dataset.q === cur)); } };
    sync();
    return h('div.field', h('span.field-label', t('settings.quality')), seg);
  }

  // ---- saves ----
  const saveName = h('input.input', { type: 'text', value: defaultName(game.sim), 'aria-label': t('settings.saveName'), maxLength: 60 });
  const saveBtn = h('button.btn.btn--primary', { type: 'button', html: iconSvg('save', { size: 16 }), onclick: async () => {
    saveBtn.disabled = true;
    const name = saveName.value.trim() || defaultName(game.sim);
    try { flush(); await game.saveToSlot(name); game.toast(t('settings.saved', { name }), 'good'); } catch (err) { game.toast(t('settings.saveFail', { msg: errText(err) }), 'bad'); }
    saveBtn.disabled = false;
  } }, t('settings.save'));
  const saveHost = h('div.list'), volatile = h('div.note.is-warn', { hidden: true }, t('settings.volatile'));
  async function drawSaves() {
    let rows = [];
    try { rows = await game.saves.list(); } catch (err) { console.warn('[settings] saves', err); }
    if (disposed) return;
    volatile.hidden = game.saves.persistent !== false;
    clear(saveHost);
    if (!rows.length) saveHost.append(h('div.empty', t('settings.noSaves')));
    for (const r of rows) {
      saveHost.append(h('div.row', h('span.row-main', h('span.row-title', { style: { display: 'block' } }, r.name), h('span.row-sub', { style: { display: 'block' } }, [fmtDate(new Date(r.date), { short: true }), tx(`settings.modes.${r.mode}`, r.mode || ''), r.branches > 1 ? t('settings.branches', { n: fmtInt(r.branches) }) : ''].filter(Boolean).join(' · '))),
        h('button.btn.btn--sm', { type: 'button', onclick: async () => { if (await sure(r.name)) restore(() => game.loadFromSlot(r.id), r.name); } }, t('settings.load')),
        h('button.icon-btn', { type: 'button', title: t('settings.del'), 'aria-label': `${t('settings.del')}: ${r.name}`, html: iconSvg('trash-2', { size: 16 }), onclick: async () => { if (await shell.confirm({ title: t('settings.delTitle'), text: t('settings.delSure', { name: r.name }), okLabel: t('settings.del'), danger: true })) { try { await game.deleteSlot(r.id); } catch (err) { console.warn(err); } } } })));
    }
  }
  const sure = (name) => (game.sim.tick > 24 ? shell.confirm({ title: t('settings.loadTitle'), text: t('settings.loadSure', { name }), okLabel: t('settings.load') }) : Promise.resolve(true));
  async function restore(fn, name) {
    try { await fn(); game.select(null); game.toast(t('settings.loaded', { name }), 'good'); if (!disposed) syncConfig(true); } catch (err) { game.toast(t('settings.loadFail', { msg: errText(err) }), 'bad'); }
  }
  saveHost.append(h('div.empty', t('settings.loading')));
  const offSaves = game.on('saves', drawSaves);

  // ---- save as text ----
  const area = h('textarea.input.ps-text.mono', { rows: 4, spellcheck: false, placeholder: t('settings.paste'), 'aria-label': t('settings.text') });
  const size = h('span.faint.num');
  const makeBtn = h('button.btn', { type: 'button', onclick: () => {
    makeBtn.disabled = true; setText(size, t('settings.working'));
    setTimeout(async () => { // let the button state paint before the synchronous work
      try { flush(); area.value = await pack(JSON.stringify(game.bundle(saveName.value.trim()))); setText(size, t('settings.size', { n: fmtNum(area.value.length / 1e6, 1) })); } catch (err) { setText(size, ''); game.toast(t('settings.saveFail', { msg: errText(err) }), 'bad'); }
      makeBtn.disabled = false;
    }, 30);
  } }, t('settings.make'));
  const copyBtn = h('button.btn', { type: 'button', html: iconSvg('copy', { size: 15 }), onclick: async () => { if (!area.value) return; const ok = await copyText(area); game.toast(t(ok ? 'settings.copied' : 'settings.copyFail'), ok ? 'good' : 'warn'); } }, t('settings.copy'));
  const loadText = h('button.btn', { type: 'button', html: iconSvg('upload', { size: 15 }), onclick: async () => {
    let data;
    try { data = await unpack(area.value); } catch { game.toast(t('settings.loadFail', { msg: t('settings.err.bad_json') }), 'bad'); return; }
    if (!data || data.format !== BUNDLE_FORMAT) { game.toast(t('settings.loadFail', { msg: t('settings.err.not_a_save') }), 'bad'); return; }
    const name = data.name || (data.date || '').slice(0, 10);
    if (await sure(name)) restore(() => game.loadBundle(data), name);
  } }, t('settings.loadText'));

  // ---- performance ----
  const perf = liveKv();
  let frames = 0, raf = 0, t0 = performance.now(), ticks = 0;
  const loop = () => { frames++; raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  const offTick = game.on('tick', (e) => { ticks += e.ticks || 0; });
  const measure = () => {
    const now = performance.now(), dt = (now - t0) / 1000, sim = game.sim;
    const perSec = ticks / dt;
    let info = null;
    try { info = ctx.globe && (ctx.globe.renderer && ctx.globe.renderer.info && ctx.globe.renderer.info.render); } catch { info = null; }
    perf.set([
      [t('settings.fps'), fmtInt(frames / dt)],
      [t('settings.rate2'), perSec >= 48 ? t('settings.days', { n: fmtInt(perSec / 24) }) : t('settings.hours', { n: fmtInt(perSec) })],
      [t('settings.lag'), game.lagging && !game.paused ? t('common.no') : t('common.yes')],
      info && info.triangles ? [t('settings.triangles'), fmtInt(info.triangles)] : null,
      info && info.calls ? [t('settings.calls'), fmtInt(info.calls)] : null,
      [t('settings.modules'), fmtInt(sim.modules.length)],
      [t('settings.events'), `${fmtInt(sim.events.active.length)} / ${fmtInt(sim.events.archive.length)}`],
      [t('settings.world'), `${fmtInt(game.world.countries.length)} / ${fmtInt(game.world.cities.length)}`],
    ]);
    frames = 0; ticks = 0; t0 = now;
  };
  const perfTimer = setInterval(measure, 1000);

  // ---- data sources (several licences require visible attribution) ----
  const credits = h('div.stack', h('p.faint', t('settings.sourcesLoading')));
  fetch(new URL('../../../../data/world/world.meta.json', import.meta.url)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((meta) => {
    if (disposed) return;
    const seen = new Set(), rows = [];
    for (const src of meta.sources || []) {
      const name = src.name || src.id;
      if (!name || seen.has(name)) continue;
      seen.add(name);
      rows.push(h('div.credit', h('div', h('strong', name), src.licence ? h('span.dim', ` — ${src.licence}`) : null), src.attribution ? h('p.faint', src.attribution) : null));
    }
    credits.replaceChildren(...rows, h('p.faint', t('settings.software')), h('p.faint', t('settings.sourcesMore')));
  }).catch(() => { if (!disposed) credits.replaceChildren(h('p.faint', t('settings.sourcesFail')), h('p.faint', t('settings.software'))); });

  add(root,
    section(t('settings.game'), h('label.field', h('span.field-label', t('settings.mode')), mode), roleHost, natural.el, rate.el, warming.el, ai.el, seedKv.el, h('p.faint', t('settings.applies'))),
    section(t('settings.display'), h('div.field', h('span.field-label', t('settings.lang')), langSeg), h('label.field', h('span.field-label', t('settings.speed')), speed), quality),
    section(t('settings.saves'), volatile, h('div.ps-inline', saveName, saveBtn), saveHost),
    section(t('settings.text'), h('p.faint', t('settings.textHint')), area, h('div.cluster', makeBtn, copyBtn, loadText, size)),
    section(t('settings.perf'), perf.el),
    section(t('settings.sources'), credits),
    section(t('settings.about'), h('p', t('settings.a1')), h('p.dim', t('settings.a2')), h('p.dim', t('settings.a3')), h('div.note.is-warn', t('settings.real'))));
  measure();
  drawSaves();

  let simRef = game.sim;
  function syncConfig(force) {
    if (!force && simRef === game.sim) return;
    simRef = game.sim;
    const c = effectiveConfig(game.sim);
    mode.value = c.mode;
    // controls whose value differs are set without issuing a command
    for (const [ctl, k] of [[natural, 'naturalHazards'], [ai, 'aiGovernments'], [rate, 'hazardRate'], [warming, 'warmingPerDecade']]) if (ctl.get() !== c[k]) ctl.set(c[k]);
    clearTimeout(sendTimer); patch = {};
    seedKv.set([[t('settings.seed'), String(game.sim.state.seed)]]);
    drawRole(false);
  }
  const pass = gate(500);
  return {
    update() { if (pass()) syncConfig(false); },
    dispose() { disposed = true; flush(); cancelAnimationFrame(raf); clearInterval(perfTimer); offTick(); offSaves(); offSpeed(); },
  };
}

export function register(shell) {
  shell.registerPanel({ id: 'settings', icon: 'settings', title: { hu: 'Beállítások', en: 'Settings' }, slot: 'left', group: 4, order: 20, mount });
}

export function onReady(shell, ctx) {
  // a stored quality choice is applied once the views exist
  try { const q = localStorage.getItem('ec.quality'); if (q && ctx.globe && typeof ctx.globe.setQuality === 'function') ctx.globe.setQuality(q); } catch { /* storage may be blocked */ }
}
