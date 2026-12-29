// Comparison of timeline branches (and of saved games): the same metrics on shared axes, a
// table of differences at a chosen moment, and a short summary of what diverged and when.

import { h, clear, setText, setChildren, throttle } from '../dom.js';
import { iconSvg } from '../icons.js';
import { t, registerStrings, fmtDate, fmtInt } from '../../i18n.js';
import { drawSeriesChart, SERIES_COLORS } from '../charts.js';
import { eventTitle } from './common.js';
import {
  trackHeads, headSim, allEvents, dateOf, metricInfo, metricSeries, compareMetric, branchLabel, commandLabel, signed, signedPct, button, section,
} from './media-util.js';
import { restoreSimulation } from '../../game.js';

registerStrings('cmp', {
  hu: {
    intro: 'Ugyanaz a világ, más döntésekkel: jelölj ki legalább két futást.', branches: 'Idővonal-ágak', saves: 'Mentett játékok', loadSaves: 'Mentések mutatása', noSaves: 'Nincs mentett játék.',
    loading: 'Mentés beolvasása…', badSave: 'Ez a mentés nem olvasható be.', one: 'Az összehasonlításhoz legalább két futás kell.',
    how: 'Tekerj vissza az idővonalon, ágaztass el egy új történetet, és dönts másként – a két futás itt összevethető.',
    fork: 'Elágaztatás a jelen pillanatból', forkName: 'Összehasonlító ág', forked: 'Elindult az új ág: {name}', base: 'viszonyítási alap', setBase: 'Legyen ez a viszonyítási alap',
    summary: 'Mi változott?', charts: 'Görbék', table: 'Különbségek', at: 'Összevetés napja', metric: 'Mutató', diff: 'Eltérés',
    same: '„{a}” és „{b}” eddig azonosan alakult.', first: '„{b}” elsőként itt tér el: {metric} – {date}.',
    result: '{metric}: {v} („{b}”), {ref} az alapfutásban ({d}).', evs: 'Események száma: {n} („{b}”), {ref} az alapfutásban.',
    onlyB: 'Csak itt történt: {list}.', cmds: 'Eltérő döntések: {list}.', at2: 'Az értékek napja: {date}.', forkAt: 'Elágazás: {date}.',
    until: '{date}-ig', dayN: '{n}. nap', short: 'A futások különböző hosszúak; az értékek a kijelölt napra vagy a futás végére vonatkoznak.', now: 'Legutolsó közös nap', more: 'és még {n}',
  },
  en: {
    intro: 'The same world with different decisions: select at least two runs.', branches: 'Timeline branches', saves: 'Saved games', loadSaves: 'Show saved games', noSaves: 'There are no saved games.',
    loading: 'Reading the save…', badSave: 'This save cannot be read.', one: 'At least two runs are needed for a comparison.',
    how: 'Rewind the timeline, fork a new history and decide differently – the two runs can then be compared here.',
    fork: 'Fork from the present moment', forkName: 'Comparison branch', forked: 'New branch started: {name}', base: 'reference', setBase: 'Use as the reference',
    summary: 'What changed?', charts: 'Curves', table: 'Differences', at: 'Day of comparison', metric: 'Metric', diff: 'Difference',
    same: '“{a}” and “{b}” have been identical so far.', first: '“{b}” first departs here: {metric} – {date}.',
    result: '{metric}: {v} (“{b}”) against {ref} in the reference run ({d}).', evs: 'Number of events: {n} (“{b}”) against {ref} in the reference run.',
    onlyB: 'Happened only here: {list}.', cmds: 'Different decisions: {list}.', at2: 'Values as of {date}.', forkAt: 'Forked: {date}.',
    until: 'until {date}', dayN: 'Day {n}', short: 'The runs differ in length; values refer to the selected day or to the end of the run.', now: 'Last common day', more: 'and {n} more',
  },
});

const CHARTS = ['deathsTotal', 'displaced', 'gdp', 'hospitalLoad', 'infectious', 'activeEvents'];
const TABLE = ['deathsTotal', 'deaths', 'deathsEpi', 'injured', 'displaced', 'lossUsd', 'gdp', 'hospitalLoad', 'infectious', 'activeEvents', 'power', 'food', 'stability', 'tradeIndex', 'foodPriceIndex', 'globalTempAnom'];
/** Smallest difference worth mentioning, per metric (absolute); others: relative only. */
const FLOOR = { deathsTotal: 10, displaced: 500, infectious: 100, activeEvents: 1, hospitalLoad: 0.01 };

const ui = { chosen: null, base: null, loaded: new Map() }; // loaded: save id → { label, sim }

/** Hungarian dates end in a full stop already. */
const sentence = (x) => x.replace(/\.\.$/, '.');

export function register(shell, ctx) {
  trackHeads(ctx.game);
  shell.registerPanel({ id: 'compare', icon: 'git-compare', title: { hu: 'Futások összehasonlítása', en: 'Compare runs' }, slot: 'left', group: 3, order: 20, wide: true, mount });
}

function mount(root, ctx) {
  const { game } = ctx;
  const offs = [];
  let day = null;           // comparison day; null = last common day
  let savesShown = false, disposed = false;
  if (!ui.chosen) ui.chosen = new Set();

  root.classList.add('cp');
  const pickEl = h('div.section');
  const outEl = h('div.stack.cp-out');
  root.append(h('p.dim', t('cmp.intro')), pickEl, outEl);

  /** All selectable runs: { key, label, color, sim, branch? } */
  function sources() {
    const list = game.timeline.branches.map((b) => ({ key: `b${b.id}`, label: branchLabel(b), branch: b, sim: headSim(b) }));
    for (const [id, s] of ui.loaded) list.push({ key: `s${id}`, label: s.label, sim: s.sim, saved: true });
    list.forEach((s, i) => { s.color = SERIES_COLORS[i % SERIES_COLORS.length]; });
    return list;
  }

  function chosen() {
    const list = sources().filter((s) => ui.chosen.has(s.key));
    const i = list.findIndex((s) => s.key === ui.base);
    if (i > 0) list.unshift(...list.splice(i, 1));
    return list;
  }

  function autoChoose() {
    const keys = sources().map((s) => s.key);
    for (const k of [...ui.chosen]) if (!keys.includes(k)) ui.chosen.delete(k);
    if (ui.chosen.size < 2) for (const b of [game.timeline.current, ...game.timeline.branches]) { if (ui.chosen.size < 4) ui.chosen.add(`b${b.id}`); }
    if (!ui.chosen.has(ui.base)) ui.base = keys.find((k) => ui.chosen.has(k)) || null;
  }

  // ---- choosing runs ------------------------------------------------------------------------------

  function renderPick() {
    const row = (s) => {
      const on = ui.chosen.has(s.key);
      const box = h('input', { type: 'checkbox', checked: on, 'aria-label': s.label });
      box.addEventListener('change', () => {
        if (box.checked) ui.chosen.add(s.key); else ui.chosen.delete(s.key);
        if (!ui.chosen.has(ui.base)) ui.base = [...ui.chosen][0] || null;
        render();
      });
      const isBase = s.key === ui.base && on;
      const el = h('label.row.has-sev.cp-run', box,
        h('span.row-main', h('span.row-title.ar-block', s.label), h('span.row-sub.num.ar-block', t('cmp.until', { date: fmtDate(s.sim.date, { short: true }) }))),
        isBase ? h('span.chip.chip--accent', t('cmp.base'))
          : on ? h('button.icon-btn', { type: 'button', title: t('cmp.setBase'), 'aria-label': t('cmp.setBase'), html: iconSvg('flag', { size: 15 }), onclick: (e) => { e.preventDefault(); ui.base = s.key; render(); } }) : null);
      el.style.setProperty('--sev-color', s.color);
      return el;
    };
    const saves = h('div.stack');
    setChildren(pickEl, h('div.cp-runs', sources().map(row)), saves,
      h('div.cluster',
        button(t('cmp.fork'), { sm: true, icon: 'git-fork', onclick: () => {
          const name = `${t('cmp.forkName')} ${game.timeline.branches.length}`;
          game.fork(name);
          game.toast(t('cmp.forked', { name }), 'good');
        } }),
        savesShown ? null : button(t('cmp.loadSaves'), { sm: true, icon: 'save', onclick: () => { savesShown = true; renderPick(); } })));
    if (savesShown) fillSaves(saves);
  }

  async function fillSaves(host) {
    let list = [];
    try { list = await game.saves.list(); } catch { list = []; }
    if (disposed || !host.isConnected) return;
    list = list.filter((s) => !ui.loaded.has(s.id));
    host.append(h('h4', t('cmp.saves')));
    if (!list.length) { host.append(h('p.faint', t('cmp.noSaves'))); return; }
    for (const s of list) {
      const b = h('button.row', { type: 'button' }, h('span.row-main', h('span.row-title.ar-block', s.name || s.id), h('span.row-sub.num.ar-block', s.date ? fmtDate(new Date(s.date), { short: true }) : '')), h('span', { html: iconSvg('plus', { size: 16 }) }));
      b.addEventListener('click', async () => {
        b.disabled = true;
        setText(b.querySelector('.row-sub'), t('cmp.loading'));
        try {
          const rec = await game.saves.get(s.id);
          const tl = rec.bundle.timeline;
          const br = tl.branches.find((x) => x.id === tl.currentId) || tl.branches[0];
          const sim = restoreSimulation(br.save, { world: game.world, modules: game.modules });
          ui.loaded.set(s.id, { label: s.name || s.id, sim });
          ui.chosen.add(`s${s.id}`);
          if (!disposed) render();
        } catch (err) {
          console.warn('[compare] save could not be read', err);
          b.disabled = false;
          setText(b.querySelector('.row-sub'), t('cmp.badSave'));
        }
      });
      host.append(b);
    }
  }

  // ---- data -----------------------------------------------------------------------------------------

  /** Series of one metric for every run, over the full length each run has reached. */
  function seriesOf(runs, id) {
    const branchIds = runs.filter((r) => r.branch).map((r) => r.branch.id);
    const engine = branchIds.length ? compareMetric(game.timeline, id, branchIds) : [];
    return runs.map((r) => {
      // Timeline.compare() reads the live state; a rewound branch is longer than that
      const direct = r.branch && r.sim === r.branch.sim ? engine.find((e) => e.id === r.branch.id) : null;
      const s = direct || metricSeries(r.sim, id);
      return s && s.values.length ? { run: r, ticks: s.ticks, values: s.values } : null;
    });
  }

  const lastDay = (runs) => Math.min(...runs.map((r) => Math.floor(r.sim.tick / 24)));
  const valueAt = (s, d) => (s ? s.values[Math.min(d, s.values.length - 1)] : undefined);

  function firstDifference(a, b, id) {
    const n = Math.min(a.values.length, b.values.length), floor = FLOOR[id] || 0;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(a.values[i] - b.values[i]);
      if (d > floor && d > Math.max(Math.abs(a.values[i]), Math.abs(b.values[i])) * 0.001) return i;
    }
    return -1;
  }

  // ---- output ----------------------------------------------------------------------------------------

  let charts = [];
  let paintTable = null;

  function render() {
    autoBase();
    renderPick();
    renderOut();
  }

  function autoBase() {
    if (!ui.chosen.has(ui.base)) ui.base = [...ui.chosen][0] || null;
  }

  function renderOut() {
    clear(outEl);
    charts = [];
    paintTable = null;
    const runs = chosen();
    if (runs.length < 2) {
      outEl.append(h('div.empty.cp-empty', h('p', t('cmp.one')), h('p', t('cmp.how'))));
      return;
    }
    const sameStart = runs.every((r) => r.sim.state.startEpochMs === runs[0].sim.state.startEpochMs);
    const dayText = (d) => (sameStart ? fmtDate(dateOf(runs[0].sim, d * 24), { short: true }) : t('cmp.dayN', { n: fmtInt(d + 1) }));
    const maxDay = Math.max(...runs.map((r) => Math.floor(r.sim.tick / 24)));
    const common = lastDay(runs);
    const at = () => (day === null ? common : Math.min(day, maxDay));

    // summary
    const sumEl = h('div.cp-summary');
    outEl.append(section(t('cmp.summary'), sumEl));
    const fillSummary = () => {
      clear(sumEl);
      for (const r of runs.slice(1)) sumEl.append(summary(runs[0], r, at(), dayText));
    };

    // charts
    const legend = h('div.legend', runs.map((r) => h('span', h('i', { style: { background: r.color } }), r.label)));
    const grid = h('div.cp-charts');
    for (const id of CHARTS) {
      const info = metricInfo(id);
      const cv = h('canvas.chart', { role: 'img', 'aria-label': `${info.label}: ${runs.map((r) => r.label).join(', ')}` });
      const all = seriesOf(runs, id);
      grid.append(h('div.cp-chart', h('div.cp-chart-title', info.label), cv));
      charts.push(() => {
        if (!cv.clientWidth) return;
        // the reference is drawn last and dashed, so that identical stretches show both runs
        const series = all.filter(Boolean).map((s) => ({ ticks: s.ticks, values: s.values, color: s.run.color, area: false, dashed: s.run === runs[0] })).reverse();
        drawSeriesChart(cv, { series, startEpochMs: sameStart ? runs[0].sim.state.startEpochMs : undefined, format: info.fmt, zeroBased: info.zeroBased, cursorTick: at() * 24 });
      });
    }
    outEl.append(section(t('cmp.charts'), legend, grid));

    // table at a chosen day
    const slider = h('input', { type: 'range', min: 0, max: Math.max(1, maxDay), step: 1, value: at(), 'aria-label': t('cmp.at') });
    const dayEl = h('span.field-value', dayText(at()));
    const body = h('tbody');
    const rows = TABLE.map((id) => ({ id, info: metricInfo(id), series: seriesOf(runs, id) })).filter((r) => r.series.every(Boolean));
    paintTable = () => {
      const d = at();
      setText(dayEl, dayText(d));
      clear(body);
      for (const r of rows) {
        const ref = valueAt(r.series[0], d);
        const vals = r.series.map((s) => valueAt(s, d));
        if (vals.every((v) => !v)) continue;
        const tr = h('tr', h('td', r.info.label), h('td.r', r.info.fmt(ref)));
        vals.slice(1).forEach((v) => {
          const diff = v - ref, rel = ref ? diff / Math.abs(ref) : diff ? Infinity : 0;
          const none = Math.abs(rel) < 0.0005 || diff === 0;
          const tone = none || !r.info.better ? '' : (diff < 0) === (r.info.better === 'low') ? '.is-good' : '.is-bad';
          tr.append(h('td.r', r.info.fmt(v)), h(`td.r.cp-diff${tone}`, none ? '=' : r.info.id !== 'globalTempAnom' && Number.isFinite(rel) && Math.abs(rel) < 10 ? signedPct(rel) : signed(diff, r.info.fmt)));
        });
        body.append(tr);
      }
    };
    slider.addEventListener('input', () => { day = +slider.value; paintTable(); redraw(); });
    slider.addEventListener('change', fillSummary);
    const dot = (r) => h('span.cat-dot', { style: { background: r.color, display: 'inline-block', marginRight: '5px' } });
    outEl.append(section(t('cmp.table'),
      h('label.field', h('span.field-label', h('span', t('cmp.at')), dayEl), slider),
      h('div.table-wrap', h('table.table.cp-table',
        h('thead', h('tr', h('th', t('cmp.metric')), h('th.r', dot(runs[0]), runs[0].label), runs.slice(1).map((r) => [h('th.r', dot(r), r.label), h('th.r', t('cmp.diff'))]))),
        body)),
      runs.some((r) => Math.floor(r.sim.tick / 24) !== common) ? h('p.faint.ar-small', t('cmp.short')) : null));

    fillSummary();
    paintTable();
    requestAnimationFrame(redraw);
  }

  function redraw() {
    for (const fn of charts) fn();
  }

  const someOf = (list, n) => (list.length > n ? `${list.slice(0, n).join(', ')} ${t('cmp.more', { n: list.length - n })}` : list.join(', '));

  /** What diverged between the reference run and another one: generated from the two states. */
  function summary(a, b, d, dayText) {
    const names = { a: a.label, b: b.label };
    const box = h('div.note.cp-note');
    box.style.borderLeftColor = b.color;
    const sameStart = a.sim.state.startEpochMs === b.sim.state.startEpochMs;
    const lines = [];
    // decisions
    const cmdKey = (c) => `${c.tick}|${c.type}|${JSON.stringify(c.payload)}`;
    const mine = new Set(a.sim.state.commands.log.map(cmdKey));
    const cmds = b.sim.state.commands.log.filter((c) => c.tick <= d * 24 && !mine.has(cmdKey(c))).map((c) => commandLabel(b.sim, c));

    let first = null;
    const results = [];
    for (const id of CHARTS) {
      const [sa, sb] = seriesOf([a, b], id);
      if (!sa || !sb) continue;
      const i = firstDifference(sa, sb, id);
      if (i < 0 || i > d) continue;
      const info = metricInfo(id);
      if (!first || i < first.i) first = { i, info };
      const va = valueAt(sa, d), vb = valueAt(sb, d);
      const diff = vb - va;
      if (Math.abs(diff) <= (FLOOR[id] || 0)) continue;
      const rel = va ? diff / Math.abs(va) : Infinity;
      if (Math.abs(rel) < 0.001) continue;
      results.push({ weight: Math.min(5, Math.abs(rel)), text: t('cmp.result', { metric: info.label, v: info.fmt(vb), b: b.label, ref: info.fmt(va), d: info.id !== 'globalTempAnom' && Number.isFinite(rel) && Math.abs(rel) < 10 ? signedPct(rel) : signed(diff, info.fmt) }) });
    }
    // events that exist in one run only, matched by type, place and start
    const evKey = (e) => `${e.type}|${e.startTick}|${e.lat.toFixed(1)}|${e.lon.toFixed(1)}`;
    const upTo = (sim) => allEvents(sim).filter((e) => e.startTick <= d * 24);
    const ea = upTo(a.sim), eb = upTo(b.sim);
    const known = new Set(ea.map(evKey));
    const only = eb.filter((e) => !known.has(evKey(e))).sort((x, y) => y.severity - x.severity);

    const parent = sameStart && b.branch && a.branch && (b.branch.parentId === a.branch.id || a.branch.parentId === b.branch.id) ? (b.branch.parentId === a.branch.id ? b.branch : a.branch) : null;
    if (parent) lines.push(sentence(t('cmp.forkAt', { date: dayText(Math.floor(parent.forkTick / 24)) })));
    if (!first && !only.length && !cmds.length) lines.push(t('cmp.same', names));
    else {
      if (cmds.length) lines.push(t('cmp.cmds', { list: someOf([...new Set(cmds)], 3) }));
      if (first) lines.push(sentence(t('cmp.first', { ...names, metric: first.info.label, date: dayText(first.i) })));
      if (only.length) lines.push(t('cmp.onlyB', { list: someOf(only.map((e) => eventTitle(b.sim, e)), 3) }));
      results.sort((x, y) => y.weight - x.weight);
      for (const r of results.slice(0, 4)) lines.push(r.text);
      if (ea.length !== eb.length) lines.push(t('cmp.evs', { n: fmtInt(eb.length), b: b.label, ref: fmtInt(ea.length) }));
      lines.push(sentence(t('cmp.at2', { date: dayText(d) })));
    }
    box.append(h('b', b.label), h('ul', lines.map((x) => h('li', x))));
    return box;
  }

  // ---- updates ----------------------------------------------------------------------------------------

  let lastKey = '';
  const refresh = throttle((force) => {
    if (disposed) return;
    const key = game.timeline.branches.map((b) => `${b.id}:${Math.floor(headSim(b).tick / 24)}`).join();
    if (!force && key === lastKey) return;
    lastKey = key;
    const scroll = root.scrollTop;
    const focused = document.activeElement && outEl.contains(document.activeElement) && document.activeElement.type === 'range';
    if (focused) return; // do not pull the slider away while it is being moved
    renderOut();
    root.scrollTop = scroll;
  }, 1500);
  const structure = () => { autoChoose(); render(); };
  offs.push(game.on('branches', structure), game.on('sim', ({ reason }) => { if (reason === 'new' || reason === 'load') { ui.loaded.clear(); ui.chosen.clear(); } structure(); }));
  const onResize = throttle(redraw, 200);
  window.addEventListener('resize', onResize);
  offs.push(() => window.removeEventListener('resize', onResize));
  autoChoose();
  render();
  return { update: () => refresh(false), dispose() { disposed = true; for (const off of offs) off(); } };
}
