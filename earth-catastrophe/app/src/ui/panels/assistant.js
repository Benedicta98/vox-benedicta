// Chat panel of the natural-language assistant (game.assistant). The assistant only proposes
// actions; they run through the game controller, and only when the user taps them.

import { h, clear, setChildren } from '../dom.js';
import { iconSvg } from '../icons.js';
import { t, L, registerStrings, getLang, fmtCompact, fmtNum, fmtPct, fmtUsd } from '../../i18n.js';
import { drawSeriesChart, drawBars, SERIES_COLORS } from '../charts.js';
import { runCommand } from './common.js';
import { trackHeads, metricInfo, metricSeries, seekTo, iconButton, button } from './media-util.js';
import { SPEEDS } from '../../game.js';

registerStrings('asst', {
  hu: {
    hello: 'Kérdezz a szimulált világról, vagy kérj egy eseményt, elemzést, forgatókönyvet – magyarul, a saját szavaiddal.',
    placeholder: 'Írj ide…', send: 'Küldés', thinking: 'Dolgozom rajta…', clear: 'Beszélgetés törlése', you: 'Te', name: 'Asszisztens',
    off: 'Az asszisztens nem érhető el ebben a változatban. A többi panel ettől függetlenül működik.', failed: 'Erre most nem tudtam válaszolni.',
    act: 'Végrehajtás', done: 'Végrehajtva', actFailed: 'A művelet nem hajtható végre.', unknown: 'Ez a művelet itt nem támogatott.',
    newQ: 'Új játék indítása?', newText: 'A jelenlegi futás és minden ága elvész, ha nincs elmentve.', newOk: 'Új játék',
    tapNote: 'A javasolt műveletek csak akkor futnak le, ha rájuk koppintasz.', empty: 'Nincs adat.',
    ex1: 'Mi történik most a világban?', ex2: 'Hol a legsúlyosabb a helyzet?', ex3: 'Indíts egy 8-as földrengést Japánnál', ex4: 'Mutasd az áldozatok számát grafikonon',
  },
  en: {
    hello: 'Ask about the simulated world, or ask for an event, an analysis or a scenario – in your own words.',
    placeholder: 'Type here…', send: 'Send', thinking: 'Working on it…', clear: 'Clear conversation', you: 'You', name: 'Assistant',
    off: 'The assistant is not available in this build. The other panels work without it.', failed: 'I could not answer that.',
    act: 'Run', done: 'Done', actFailed: 'The action could not be carried out.', unknown: 'This action is not supported here.',
    newQ: 'Start a new game?', newText: 'The current run and all its branches are lost unless saved.', newOk: 'New game',
    tapNote: 'Suggested actions run only when you tap them.', empty: 'No data.',
    ex1: 'What is happening in the world now?', ex2: 'Where is the situation worst?', ex3: 'Start a magnitude 8 earthquake near Japan', ex4: 'Show a chart of the death toll',
  },
});

const STORE = 'ec.assistant';
const MAX_MESSAGES = 80;
let messages = load(); // [{ from: 'user'|'bot', text, blocks, actions: [{…, done}], suggestions, failed }]

function load() {
  try {
    const list = JSON.parse(sessionStorage.getItem(STORE) || '[]');
    return Array.isArray(list) ? list.filter((m) => m && (m.from === 'user' || m.from === 'bot')) : [];
  } catch { return []; }
}

function save() {
  if (messages.length > MAX_MESSAGES) messages = messages.slice(-MAX_MESSAGES);
  try { sessionStorage.setItem(STORE, JSON.stringify(messages)); } catch { /* storage blocked or full: kept in memory */ }
}

const str = (v) => (v == null ? '' : typeof v === 'object' ? L(v) : String(v));
const arr = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const FORMATS = { pct: fmtPct, percent: fmtPct, usd: fmtUsd, money: fmtUsd, number: (v) => fmtNum(v, Math.abs(v) < 10 && v % 1 ? 1 : 0), compact: fmtCompact };

export function register(shell, ctx) {
  trackHeads(ctx.game);
  shell.registerPanel({ id: 'assistant', icon: 'message-circle', title: { hu: 'Asszisztens', en: 'Assistant' }, slot: 'left', group: 3, order: 30, mount });
}

function mount(root, ctx) {
  const { game, shell } = ctx;
  let busy = false, disposed = false;
  const ready = () => !!(game.assistant && typeof game.assistant.ask === 'function');

  root.classList.add('as');
  const log = h('div.as-log', { 'aria-live': 'polite' });
  const chips = h('div.as-chips');
  const input = h('textarea.input.as-input', { rows: 1, placeholder: t('asst.placeholder'), 'aria-label': t('asst.placeholder'), maxLength: 600, enterKeyHint: 'send' });
  const sendBtn = h('button.btn.btn--primary.as-send', { type: 'submit', title: t('asst.send'), 'aria-label': t('asst.send'), html: iconSvg('send', { size: 17 }) });
  const form = h('form.as-form', input, sendBtn, iconButton('trash-2', t('asst.clear'), () => { messages = []; save(); render(); }, { size: 16 }));
  root.append(log, chips, form);

  const grow = () => { input.style.height = 'auto'; input.style.height = `${Math.min(120, input.scrollHeight + 2)}px`; };
  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); } });
  form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });

  async function ask(text) {
    const q = String(text || '').trim();
    if (!q || busy || !ready()) return;
    messages.push({ from: 'user', text: q });
    input.value = '';
    grow();
    busy = true;
    render();
    const reply = { from: 'bot', text: '', blocks: [], actions: [], suggestions: [] };
    try {
      const r = (await game.assistant.ask(q, { lang: getLang() })) || {};
      reply.text = str(r.text);
      reply.blocks = arr(r.blocks);
      reply.actions = arr(r.actions).filter((a) => a && typeof a === 'object');
      reply.suggestions = arr(r.suggestions).map((s) => str(s && s.text !== undefined ? s.text : s && s.label !== undefined ? s.label : s)).filter(Boolean).slice(0, 5);
      if (!reply.text && !reply.blocks.length && !reply.actions.length) { reply.text = t('asst.failed'); reply.failed = true; }
    } catch (err) {
      console.error('[assistant] question failed', err);
      reply.text = t('asst.failed');
      reply.failed = true;
    }
    messages.push(reply);
    busy = false;
    save();
    if (!disposed) render();
  }

  // ---- messages -------------------------------------------------------------------------------------

  let charts = [];

  function render() {
    charts = [];
    clear(log);
    if (!ready()) log.append(h('div.note.is-warn', t('asst.off')));
    else if (!messages.length) log.append(h('div.as-hello', h('span', { html: iconSvg('message-circle', { size: 26 }) }), h('p', t('asst.hello')), h('p.faint', t('asst.tapNote'))));
    for (const m of messages) log.append(bubble(m));
    if (busy) log.append(h('div.as-msg.is-bot', h('div.as-bubble.as-wait', h('i'), h('i'), h('i'), h('span', t('asst.thinking')))));
    const last = messages[messages.length - 1];
    const ideas = !ready() || busy ? [] : last && last.from === 'bot' && last.suggestions.length ? last.suggestions : messages.length ? [] : [1, 2, 3, 4].map((i) => t(`asst.ex${i}`));
    setChildren(chips, ideas.map((s) => h('button.chip', { type: 'button', onclick: () => ask(s) }, s)));
    chips.hidden = !ideas.length;
    input.disabled = sendBtn.disabled = !ready();
    sendBtn.disabled = sendBtn.disabled || busy;
    requestAnimationFrame(() => {
      for (const draw of charts) draw();
      // show the start of a long answer rather than its end
      const el = log.lastElementChild;
      if (el) log.scrollTop = Math.min(log.scrollHeight, el.offsetHeight > log.clientHeight ? el.offsetTop - 8 : log.scrollHeight);
    });
  }

  function bubble(m) {
    const el = h(`div.as-msg.is-${m.from === 'user' ? 'user' : 'bot'}${m.failed ? '.is-failed' : ''}`);
    const box = h('div.as-bubble');
    for (const p of String(m.text || '').split(/\n{2,}/)) if (p.trim()) box.append(h('p', p.trim()));
    for (const b of m.blocks || []) {
      let node = null;
      try { node = block(b); } catch (err) { console.warn('[assistant] block could not be shown', err); }
      if (node) box.append(node);
    }
    if (m.actions && m.actions.length) {
      box.append(h('div.as-actions', m.actions.map((a) => {
        const b = button(str(a.label || a.title) || t('asst.act'), { sm: true, icon: a.done ? 'check' : actionIcon(a), onclick: () => run(m, a, b) });
        if (a.describe || a.description) b.title = str(a.describe || a.description);
        if (a.done) { b.classList.add('is-done'); b.title = t('asst.done'); }
        return b;
      })));
    }
    el.append(box);
    return el;
  }

  function block(b) {
    if (!b) return null;
    if (typeof b === 'string') return h('p', b);
    const kind = b.type || b.kind;
    const d = b.data && typeof b.data === 'object' && !Array.isArray(b.data) ? { ...b.data, ...b } : b;
    const title = str(d.title) ? h('div.as-block-title', str(d.title)) : null;
    if (kind === 'chart') return h('div.as-block', title, ...chart(d));
    if (kind === 'table') return h('div.as-block', title, table(d));
    if (kind === 'list') return h('div.as-block', title, h('ul', arr(d.items).map((x) => h('li', str(x && x.text !== undefined ? x.text : x)))));
    if (kind === 'report') return h('div.as-block.as-report', title, reportParts(d));
    const text = str(d.text);
    return title || text ? h('div.as-block', title, text ? h('p', text) : null) : null;
  }

  function reportParts(d) {
    const out = [];
    if (str(d.lead || d.summary)) out.push(h('p.as-lead', str(d.lead || d.summary)));
    for (const p of arr(d.text || d.body || d.paragraphs)) if (str(p)) out.push(h('p', str(p)));
    for (const s of arr(d.sections)) {
      if (!s) continue;
      if (str(s.title || s.heading)) out.push(h('h4', str(s.title || s.heading)));
      for (const p of arr(s.text || s.body || s.paragraphs)) if (str(p)) out.push(h('p', str(p)));
      if (s.items) out.push(h('ul', arr(s.items).map((x) => h('li', str(x)))));
      if (s.rows) out.push(table(s));
      for (const sub of arr(s.blocks)) { const n = block(sub); if (n) out.push(n); }
    }
    return out;
  }

  /** 1234, "1,2 M", "−3%", "12 Mrd USD" – but not a date or a sentence. */
  const isNumeric = (v) => typeof v === 'number' || /^[−+-]?\d+([\s.,]\d+)*\s?(\S{1,4}(\s\S{1,4})?)?$/.test(str(v));

  function table(d) {
    const cols = arr(d.columns || d.head || d.headers).map((c) => (c && typeof c === 'object' && !c.hu && !c.en ? { key: c.key || c.id, label: str(c.label || c.title || c.key), num: c.align === 'right' || c.numeric } : { label: str(c) }));
    const rows = arr(d.rows);
    if (!rows.length) return h('div.faint', t('asst.empty'));
    // wide tables with sentences in them do not fit the panel: one card per row
    const wide = cols.length > 3 && rows.some((r) => Array.isArray(r) && r.some((v) => typeof v === 'string' && v.length > 28));
    if (wide) {
      return h('div.list', rows.map((r) => h('div.as-item', h('b', str(r[0])),
        r.slice(1).map((v, i) => (str(v) ? h('div', h('span.faint', `${cols[i + 1] ? cols[i + 1].label : ''}: `), typeof v === 'number' ? fmtCompact(v) : str(v)) : null)))));
    }
    const cell = (v) => (typeof v === 'number' ? h('td.r', fmtCompact(v)) : v && typeof v === 'object' && v.value !== undefined ? cell(v.value) : h(isNumeric(v) ? 'td.r' : 'td', str(v)));
    return h('div.table-wrap', h('table.table',
      cols.length ? h('thead', h('tr', cols.map((c, i) => h(`th${c.num || (rows[0] && isNumeric(Array.isArray(rows[0]) ? rows[0][i] : rows[0][c.key])) ? '.r' : ''}`, c.label)))) : null,
      h('tbody', rows.map((r) => h('tr', (Array.isArray(r) ? r : cols.length && cols[0].key ? cols.map((c) => r[c.key]) : Object.values(r)).map(cell))))));
  }

  function chart(d) {
    const cv = h('canvas.chart', { role: 'img', 'aria-label': str(d.title) });
    const bars = d.bars || (d.chart === 'bars' || d.chartType === 'bars' || d.chartType === 'bar' ? d.rows || d.items : null);
    const metric = typeof d.metric === 'string' ? metricInfo(d.metric) : null;
    const fmt = FORMATS[d.format] || (metric ? metric.fmt : fmtCompact);
    if (bars) {
      const rows = arr(bars).map((r, i) => ({ label: str(r.label || r.name), value: +r.value || 0, color: r.color || SERIES_COLORS[i % SERIES_COLORS.length] }));
      cv.style.height = `${Math.max(60, rows.length * 24 + 8)}px`;
      cv.classList.add('as-bars');
      charts.push(() => cv.clientWidth && drawBars(cv, rows, { format: fmt }));
      return [cv];
    }
    let series = arr(d.series).map((s, i) => {
      if (typeof s === 'string') { const x = metricSeries(game.sim, s); return x && { ...x, label: metricInfo(s).label, color: metricInfo(s).color }; }
      if (!s) return null;
      const values = arr(s.values || (s.points && s.points.map((p) => (Array.isArray(p) ? p[1] : p.value ?? p.y ?? p))));
      const ticks = s.ticks || d.ticks || (s.points && Array.isArray(s.points[0]) ? s.points.map((p) => p[0]) : values.map((_, k) => k * 24));
      return { label: str(s.label || s.name), ticks, values, color: s.color || SERIES_COLORS[i % SERIES_COLORS.length], dashed: !!s.dashed };
    }).filter((s) => s && s.values.length);
    if (!series.length && metric) { const x = metricSeries(game.sim, metric.id); if (x) series = [{ ...x, label: metric.label, color: metric.color }]; }
    if (!series.length) return [h('div.faint', t('asst.empty'))];
    charts.push(() => cv.clientWidth && drawSeriesChart(cv, { series, startEpochMs: d.startEpochMs ?? game.sim.state.startEpochMs, format: fmt, zeroBased: d.zeroBased ?? (metric ? metric.zeroBased : true) }));
    const legend = series.length > 1 || !str(d.title) ? h('div.legend', series.map((s) => h('span', h('i', { style: { background: s.color } }), s.label))) : null;
    return [cv, legend].filter(Boolean);
  }

  // ---- actions ---------------------------------------------------------------------------------------

  const ICONS = { focus: 'crosshair', focusEvent: 'crosshair', command: 'zap', spawn: 'zap', newGame: 'play', scenario: 'play', seek: 'clock', speed: 'fast-forward', pause: 'pause', play: 'play', fork: 'git-fork', layer: 'layers', open: 'arrow-up-right', news: 'newspaper' };
  const actionIcon = (a) => { const i = ICONS[a.type || a.kind]; return i || 'arrow-right'; };

  async function run(m, a, btn) {
    btn.disabled = true;
    let ok = false;
    try {
      ok = await perform({ ...(a.payload && typeof a.payload === 'object' && (a.type || a.kind) !== 'command' ? a.payload : {}), ...(a.args || {}), ...a });
    } catch (err) {
      console.error('[assistant] action failed', err);
      game.toast(t('asst.actFailed'), 'bad');
    }
    btn.disabled = false;
    if (!ok) return;
    a.done = true;
    save();
    btn.classList.add('is-done');
    btn.title = t('asst.done');
    const icon = btn.querySelector('.icon');
    if (icon) icon.outerHTML = iconSvg('check', { size: 14 });
  }

  /** Carries out one proposed action through the game controller. Resolves true when it was done. */
  async function perform(a) {
    const small = window.innerWidth <= 760;
    switch (a.type || a.kind) {
      case 'focus':
        if (typeof a.lat !== 'number' || typeof a.lon !== 'number') break;
        if (small) shell.close();
        game.setView('globe');
        if (a.selection) game.select(a.selection);
        game.focus(a.lat, a.lon, a.altitudeKm || 3000);
        return true;
      case 'focusEvent': {
        const id = a.eventId ?? a.id;
        const ev = game.sim.events.get(id);
        if (!ev) break;
        if (small) shell.close();
        game.setView('globe');
        game.focusEvent(ev);
        return true;
      }
      case 'command': {
        const c = a.command && typeof a.command === 'object' ? a.command : { type: typeof a.command === 'string' ? a.command : a.commandType || a.name, payload: a.payload };
        if (!c.type) break;
        runCommand(ctx, c.type, c.payload || {});
        return true;
      }
      case 'spawn':
        runCommand(ctx, 'spawn', { eventType: a.eventType, lat: a.lat, lon: a.lon, params: a.params || {}, name: a.name });
        return true;
      case 'newGame':
      case 'scenario': {
        if (!(await shell.confirm({ title: t('asst.newQ'), text: t('asst.newText'), okLabel: t('asst.newOk'), danger: true }))) return false;
        const o = a.options || a;
        const pick = {};
        for (const k of ['seed', 'startDate', 'config', 'scenarioId', 'variantId']) if (o[k] !== undefined && o[k] !== null) pick[k] = o[k];
        if (!pick.scenarioId && (a.type || a.kind) === 'scenario' && a.id) pick.scenarioId = a.id;
        game.newGame(pick);
        const f = game.scenario && game.scenario.focus;
        if (f) game.focus(f.lat, f.lon, f.altitudeKm);
        return true;
      }
      case 'seek': {
        const tick = a.tick ?? (a.day !== undefined ? a.day * 24 : undefined);
        if (tick === undefined) break;
        // beyond the known history the clock has to run there; the assistant knows how far is sensible
        if (tick > game.timeline.current.headTick && game.assistant && game.assistant.execute) { await game.assistant.execute(a); return game.sim.tick >= tick; }
        return seekTo(game, tick);
      }
      case 'speed': {
        const i = a.speedId ? SPEEDS.findIndex((s) => s.id === a.speedId) : a.index ?? a.speed ?? a.speedIndex;
        if (typeof i === 'number' && i >= 0) game.setSpeed(i);
        if (a.paused !== undefined) game.setPaused(a.paused); else if (i !== undefined) game.setPaused(false);
        return true;
      }
      case 'pause': game.setPaused(true); return true;
      case 'play': game.setPaused(false); return true;
      case 'fork': game.fork(str(a.name) || undefined); return true;
      case 'layer': game.setLayer(a.layer || a.id); return true;
      case 'panel':
      case 'open': shell.open(a.panel || a.id); return true;
      case 'news': game.emit('news:open', { rootId: a.rootId, storyId: a.storyId }); return true;
      default:
        game.toast(t('asst.unknown'), 'warn');
        return false;
    }
    game.toast(t('asst.actFailed'), 'warn');
    return false;
  }

  // the assistant may appear later (it loads separately)
  let was = ready();
  render();
  return {
    update() { if (ready() !== was) { was = ready(); render(); } },
    onShow() { if (window.innerWidth > 760 && ready()) input.focus(); requestAnimationFrame(render); },
    dispose() { disposed = true; },
  };
}
