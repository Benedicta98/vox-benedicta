// The replayable timeline (bottom slot): the whole run on one axis — event marks by category
// and severity, player commands, keyframes, a metric curve and the branches. Dragging or
// clicking seeks; "fork from here" starts an alternative history from the present moment.

import { h, clear, setText, throttle } from '../dom.js';
import { iconSvg } from '../icons.js';
import { t, registerStrings, fmtDate, fmtInt, fmtCompact, fmtPct } from '../../i18n.js';
import { CATEGORIES, categoryColor, eventTitle, severityLabel } from './common.js';
import {
  metricInfo, metricSeries, iconButton, button, trackHeads, headSim, allEvents, dateOf, branchLabel, commandLabel,
  seekTo, onSeek, currentSeek,
} from './media-util.js';
import { SERIES_COLORS } from '../charts.js';

registerStrings('tl', {
  hu: {
    title: 'Idővonal', play: 'Lejátszás / szünet', start: 'Ugrás az elejére', head: 'Ugrás a legkésőbbi pillanatra',
    back: 'Egy nap vissza', fwd: 'Egy nap előre', prevEvent: 'Előző esemény', nextEvent: 'Következő esemény',
    fork: 'Elágaztatás innen', forkShort: 'Elágazás', branches: 'Idővonal-ágak', metric: 'Görbe',
    zoomIn: 'Nagyítás', zoomOut: 'Kicsinyítés', fit: 'Teljes időszak', collapse: 'Összecsukás', expand: 'Idővonal kibontása',
    rewound: 'Visszatekerve', live: 'Jelen', later: 'később', forkTitle: 'Alternatív történelem',
    forkText: 'Új idővonal-ág indul innen: {date}. Az eredeti futás megmarad, a két ág később összehasonlítható.',
    forkName: 'Az ág neve', forkOk: 'Ág indítása', forkDone: 'Elindult az új ág: {name}', altDefault: 'Mi lett volna, ha – {date}',
    show: 'Megnézem', jump: 'Ugrás ide', current: 'jelenlegi', from: 'Elágazás: {date}', until: 'Eddig jutott: {date}',
    root: 'Eredeti futás', switchTo: 'Váltás', remove: 'Törlés', compare: 'Összehasonlítás', removeQ: 'Törlöd ezt az ágat?',
    removeText: 'A(z) „{name}” ág teljes története elvész.', deaths: 'áldozatok', noEvents: 'Még nem történt esemény – indítsd el az időt.',
    command: 'Utasítás', more: '+{n} további', slider: 'Idővonal – nyilakkal léptethető', day: '{n}. nap',
  },
  en: {
    title: 'Timeline', play: 'Play / pause', start: 'Jump to the start', head: 'Jump to the latest moment',
    back: 'One day back', fwd: 'One day forward', prevEvent: 'Previous event', nextEvent: 'Next event',
    fork: 'Fork from here', forkShort: 'Fork', branches: 'Timeline branches', metric: 'Curve',
    zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Whole period', collapse: 'Collapse', expand: 'Expand timeline',
    rewound: 'Rewound', live: 'Present', later: 'later', forkTitle: 'Alternative history',
    forkText: 'A new timeline branch starts here: {date}. The original run is kept, and the two can be compared later.',
    forkName: 'Name of the branch', forkOk: 'Start branch', forkDone: 'New branch started: {name}', altDefault: 'What if – {date}',
    show: 'Show', jump: 'Jump here', current: 'current', from: 'Forked: {date}', until: 'Reached: {date}',
    root: 'Original run', switchTo: 'Switch', remove: 'Delete', compare: 'Compare', removeQ: 'Delete this branch?',
    removeText: 'The whole history of the branch “{name}” will be lost.', deaths: 'deaths', noEvents: 'No events yet – start the clock.',
    command: 'Order', more: '+{n} more', slider: 'Timeline – use the arrow keys to step', day: 'Day {n}',
  },
});

const METRICS = ['deathsTotal', 'gdp', 'activeEvents', 'displaced', 'infectious'];
const HEIGHT = { slim: 44, open: 134, openPhone: 176 };
const MAX_MARKS = 1500;
const CAT_KEYS = Object.keys(CATEGORIES);

// kept across re-mounts (language change)
const ui = { open: null, metric: 'deathsTotal', t0: 0, t1: 0, fit: true };

const isPhone = () => window.innerWidth <= 760;

export function register(shell, ctx) {
  trackHeads(ctx.game);
  shell.registerPanel({
    id: 'timeline', icon: 'history', title: { hu: 'Idővonal', en: 'Timeline' }, slot: 'bottom',
    mount: (root, c) => mount(root, c),
  });
}

function mount(root, ctx) {
  const { game, shell } = ctx;
  const offs = [];
  if (ui.open === null) ui.open = !isPhone();

  // ---- controls ---------------------------------------------------------------------------------
  const playBtn = iconButton('play', t('tl.play'), () => game.togglePause(), { cls: '.tl-play' });
  const dateEl = h('div.tl-date.num', '—');
  const stateEl = h('span.tl-state', '');
  const sliderHost = h('div.tl-canvas-wrap');
  const canvas = h('canvas.tl-canvas', { tabIndex: 0, role: 'slider', 'aria-label': t('tl.slider'), 'aria-valuemin': '0' });
  const empty = h('div.tl-empty', t('tl.noEvents'));
  const tip = h('div.tl-tip', { hidden: true });
  const progress = h('div.tl-progress', { hidden: true }, h('i'), h('span'));
  sliderHost.append(canvas, empty, progress);

  const branchBtn = h('button.btn.btn--sm.tl-branch', { type: 'button', title: t('tl.branches'), 'aria-haspopup': 'true', onclick: () => toggleBranches() });
  const metricSel = h('select.select.tl-metric', { 'aria-label': t('tl.metric'), title: t('tl.metric') },
    METRICS.map((id) => h('option', { value: id }, metricInfo(id).short)));
  metricSel.value = ui.metric;
  metricSel.addEventListener('change', () => { ui.metric = metricSel.value; draw(); });

  const expandBtn = h('button.icon-btn.tl-toggle', { type: 'button', onclick: () => setOpen(!ui.open) });
  const bar = h('div.tl-bar',
    h('div.tl-group.tl-steps',
      iconButton('skip-back', t('tl.start'), () => seekTo(game, 0), { cls: '.tl-opt' }),
      iconButton('rewind', t('tl.prevEvent'), () => stepEvent(-1), { cls: '.tl-opt' }),
      iconButton('chevron-left', t('tl.back'), () => stepDays(-1), { cls: '.tl-opt' }),
      playBtn,
      iconButton('chevron-right', t('tl.fwd'), () => stepDays(1), { cls: '.tl-opt' }),
      iconButton('fast-forward', t('tl.nextEvent'), () => stepEvent(1), { cls: '.tl-opt' }),
      iconButton('skip-forward', t('tl.head'), () => seekTo(game, game.timeline.current.headTick), { cls: '.tl-opt' }),
    ),
    h('div.tl-now', dateEl, stateEl),
    h('div.tl-group.tl-tools.tl-opt',
      branchBtn,
      button(t('tl.forkShort'), { icon: 'git-fork', sm: true, title: t('tl.fork'), onclick: openFork }),
      metricSel,
      h('div.tl-group.tl-zoom',
        iconButton('zoom-out', t('tl.zoomOut'), () => zoom(1.8), { size: 16 }),
        iconButton('maximize', t('tl.fit'), () => { ui.fit = true; draw(); }, { size: 16 }),
        iconButton('zoom-in', t('tl.zoomIn'), () => zoom(1 / 1.8), { size: 16 }),
      ),
    ),
    expandBtn,
  );
  const el = h('div.tl', bar, sliderHost);
  root.append(el, tip);

  let popover = null;

  function setOpen(on) {
    ui.open = on;
    el.classList.toggle('is-open', on);
    expandBtn.innerHTML = iconSvg(on ? 'chevron-down' : 'chevron-up');
    const label = t(on ? 'tl.collapse' : 'tl.expand');
    expandBtn.title = label;
    expandBtn.setAttribute('aria-label', label);
    expandBtn.setAttribute('aria-expanded', String(on));
    const height = on ? (isPhone() ? HEIGHT.openPhone : HEIGHT.open) : HEIGHT.slim;
    document.documentElement.style.setProperty('--bottom-h', `${height}px`);
    closePopover();
    hideTip();
    requestAnimationFrame(draw);
  }

  // ---- model ------------------------------------------------------------------------------------
  // View window [t0, t1] in ticks. In "fit" mode it always spans the whole known history.

  const known = () => Math.max(game.timeline.current.headTick, game.sim.tick);

  function view() {
    const end = Math.max(known() * 1.04, 24 * 14);
    if (ui.fit) return { t0: 0, t1: end };
    let { t0, t1 } = ui;
    const span = Math.min(t1 - t0, end);
    const now = drag ? null : game.sim.tick;
    if (!game.paused && now !== null && (now > t1 - span * 0.08 || now < t0)) t0 = now - span * 0.8; // follow the clock
    t0 = Math.max(0, Math.min(t0, end - span));
    ui.t0 = t0; ui.t1 = t0 + span;
    return { t0, t1: t0 + span };
  }

  function zoom(factor, atTick) {
    const v = view();
    const end = Math.max(known() * 1.04, 24 * 14);
    const c = atTick === undefined ? Math.min(Math.max(game.sim.tick, v.t0), v.t1) : atTick;
    const span = Math.max(48, (v.t1 - v.t0) * factor);
    if (span >= end) { ui.fit = true; draw(); return; }
    const f = (c - v.t0) / (v.t1 - v.t0);
    ui.fit = false;
    ui.t0 = c - f * span;
    ui.t1 = ui.t0 + span;
    draw();
  }

  function pan(ticks) {
    if (ui.fit) return;
    ui.t0 += ticks; ui.t1 += ticks;
    draw();
  }

  function stepDays(n) {
    const sim = game.sim;
    if (n > 0 && sim.tick >= game.timeline.current.headTick) { game.advance(24); return; }
    seekTo(game, sim.tick + n * 24);
  }

  function stepEvent(dir) {
    const now = game.sim.tick;
    let best = null;
    for (const e of allEvents(headSim(game.timeline.current))) {
      if (e.severity < 0.1) continue;
      const s = e.startTick;
      if (dir > 0 ? s > now && (best === null || s < best) : s < now && (best === null || s > best)) best = s;
    }
    if (best !== null) seekTo(game, best);
    else seekTo(game, dir > 0 ? game.timeline.current.headTick : 0);
  }

  // ---- drawing ----------------------------------------------------------------------------------

  let marks = [];   // { x, y, r, ev } of the last draw, for hit testing
  let cmdMarks = []; // { x, cmd }
  let drag = null;  // { tick, moved }
  let hover = null; // tick under the pointer

  function geometry() {
    const w = canvas.clientWidth || 300, hgt = canvas.clientHeight || 40;
    const v = view();
    const x0 = 10, x1 = w - 10;
    const X = (tick) => x0 + ((tick - v.t0) / (v.t1 - v.t0)) * (x1 - x0);
    const T = (x) => v.t0 + ((x - x0) / (x1 - x0)) * (v.t1 - v.t0);
    return { w, h: hgt, v, x0, x1, X, T };
  }

  function draw() {
    if (!canvas.isConnected || !game.sim) return;
    const g = geometry();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(g.w * dpr) || canvas.height !== Math.round(g.h * dpr)) {
      canvas.width = Math.round(g.w * dpr);
      canvas.height = Math.round(g.h * dpr);
    }
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, g.w, g.h);
    const { v, X, x0, x1 } = g;
    const branch = game.timeline.current;
    const head = headSim(branch);
    const nowTick = game.sim.tick;
    const headTick = Math.max(branch.headTick, nowTick);
    const slim = !ui.open;
    const axisH = slim ? 0 : 15;
    const stripH = slim ? 0 : Math.min(4, game.timeline.branches.length > 1 ? game.timeline.branches.length : 0) * 4 + 2;
    const top = 3, base = g.h - axisH - stripH;
    const plotH = base - top;

    // the part of history that lies after the rewound present
    if (headTick > nowTick) {
      const a = Math.max(x0, X(nowTick)), b = Math.min(x1, X(headTick));
      if (b > a) { c.fillStyle = 'rgba(108,196,255,0.07)'; c.fillRect(a, top, b - a, plotH); }
    }
    // not simulated yet
    const xh = Math.max(x0, X(headTick));
    if (xh < x1) {
      c.strokeStyle = 'rgba(150,180,215,0.10)';
      c.lineWidth = 1;
      c.beginPath();
      for (let x = xh + 4; x < x1; x += 7) { c.moveTo(x, base); c.lineTo(Math.min(x + 5, x1), base - 5); }
      c.stroke();
    }

    if (!slim) drawAxis(c, g, base, stripH, head);
    drawCurve(c, g, head, top, base, nowTick);

    // baseline up to the head
    c.strokeStyle = 'rgba(162,179,201,0.5)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(x0, base + 0.5); c.lineTo(Math.min(x1, xh), base + 0.5); c.stroke();

    // keyframes: small notches — moments that can be reached without replaying
    if (!slim) {
      c.fillStyle = 'rgba(162,179,201,0.55)';
      for (const k of branch.keyframes || []) {
        if (k.tick < v.t0 || k.tick > v.t1) continue;
        c.fillRect(Math.round(X(k.tick)), base - 3, 1, 3);
      }
    }

    drawEvents(c, g, head, top, base, nowTick, slim);
    if (!slim) drawValue(c, g, head, top, nowTick);
    drawCommands(c, g, head, top, base, slim);
    if (!slim && stripH > 2) drawBranches(c, g, base + 3);

    // playhead
    const px = X(drag ? drag.tick : nowTick);
    if (drag) line(c, X(nowTick), top, base, 'rgba(255,180,84,0.35)');
    if (px >= x0 - 1 && px <= x1 + 1) {
      line(c, px, 0, base, '#ffb454', 1.5);
      c.fillStyle = '#ffb454';
      c.beginPath(); c.moveTo(px - 5, 0); c.lineTo(px + 5, 0); c.lineTo(px, 7); c.closePath(); c.fill();
    }
    if (hover !== null && !drag) line(c, X(hover), top, base, 'rgba(231,238,247,0.25)');

    empty.hidden = marks.length > 0 || nowTick > 0 || slim;
    canvas.setAttribute('aria-valuemax', String(headTick));
    canvas.setAttribute('aria-valuenow', String(nowTick));
    canvas.setAttribute('aria-valuetext', fmtDate(game.sim.date, { short: true }));
  }

  function line(c, x, y0, y1, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke();
  }

  function drawAxis(c, g, base, stripH, sim) {
    const { v, X, x0, x1 } = g;
    const days = (v.t1 - v.t0) / 24;
    c.font = "10px 'IBM Plex Mono', monospace";
    c.fillStyle = '#8496ad';
    c.strokeStyle = 'rgba(150,180,215,0.10)';
    c.lineWidth = 1;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    const room = Math.max(1, Math.floor((x1 - x0) / 84));
    const steps = [1, 2, 7, 14, 30.4375, 91.3125, 182.625, 365.25, 730.5, 1826.25, 3652.5, 18262.5];
    const step = steps.find((s) => days / s <= room) || steps[steps.length - 1];
    for (let k = Math.ceil(v.t0 / 24 / step); k * step * 24 <= v.t1; k++) {
      const tick = Math.round(k * step) * 24;
      const x = Math.round(X(tick)) + 0.5;
      line(c, x, 3, base, 'rgba(150,180,215,0.10)');
      const text = fmtDate(dateOf(sim, tick), { short: true });
      if (x + c.measureText(text).width < x1 + 8) c.fillText(text, x - 0.5, base + stripH + 12);
    }
  }

  function drawCurve(c, g, sim, top, base, nowTick) {
    const s = metricSeries(sim, ui.metric);
    if (!s || s.values.length < 2) return;
    const info = metricInfo(ui.metric);
    const { v, X, x0, x1 } = g;
    const n = s.values.length;
    const i0 = Math.max(0, Math.floor(v.t0 / 24) - 1), i1 = Math.min(n - 1, Math.ceil(v.t1 / 24) + 1);
    if (i1 <= i0) return;
    let lo = Infinity, hi = -Infinity;
    for (let i = i0; i <= i1; i++) { const y = s.values[i]; if (y < lo) lo = y; if (y > hi) hi = y; }
    if (info.zeroBased) lo = Math.min(0, lo);
    const flat = !(hi - lo > Math.abs(hi) * 1e-9);
    const H = (base - top) * 0.82;
    const Y = (y) => (flat ? base - 1 : base - 1 - ((y - lo) / (hi - lo)) * H);
    const stride = Math.max(1, Math.floor((i1 - i0) / 900));
    c.save();
    c.beginPath(); c.rect(x0, 0, x1 - x0, base); c.clip();
    c.beginPath();
    c.moveTo(X(s.ticks[i0]), Y(s.values[i0]));
    for (let i = i0; i <= i1; i += stride) c.lineTo(X(s.ticks[i]), Y(s.values[i]));
    c.lineTo(X(s.ticks[i1]), Y(s.values[i1]));
    c.strokeStyle = info.color + 'b0';
    c.lineWidth = 1.4;
    c.lineJoin = 'round';
    c.stroke();
    c.lineTo(X(s.ticks[i1]), base); c.lineTo(X(s.ticks[i0]), base); c.closePath();
    c.fillStyle = info.color + '20';
    c.fill();
    c.restore();
  }

  /** The value of the curve at the present, on top of the event marks. */
  function drawValue(c, g, sim, top, nowTick) {
    const s = metricSeries(sim, ui.metric);
    if (!s || !s.values.length) return;
    const info = metricInfo(ui.metric);
    const idx = Math.min(s.values.length - 1, Math.round((drag ? drag.tick : nowTick) / 24));
    const label = `${info.short}: ${info.fmt(s.values[idx])}`;
    c.font = "10px 'IBM Plex Mono', monospace";
    c.textAlign = 'left';
    c.fillStyle = 'rgba(6,10,17,0.86)';
    c.fillRect(g.x0, top - 1, c.measureText(label).width + 6, 13);
    c.fillStyle = info.color;
    c.fillText(label, g.x0 + 2, top + 9);
  }

  function drawEvents(c, g, sim, top, base, nowTick, slim) {
    const { v, X } = g;
    let list = [];
    for (const e of allEvents(sim)) {
      const end = e.endTick >= 0 ? e.endTick : sim.tick;
      if (end < v.t0 || e.startTick > v.t1) continue;
      list.push(e);
    }
    if (list.length > MAX_MARKS) list = list.sort((a, b) => b.severity - a.severity).slice(0, MAX_MARKS);
    list.sort((a, b) => a.severity - b.severity); // the gravest on top
    marks = [];
    const laneH = (base - top - 8) / CAT_KEYS.length;
    for (const e of list) {
      const x = X(e.startTick);
      const lane = Math.max(0, CAT_KEYS.indexOf(e.category));
      const y = slim ? base - 9 : top + 8 + laneH * (lane + 0.5);
      const r = (slim ? 1.5 : 1.8) + 5 * Math.pow(Math.max(0, Math.min(1, e.severity || 0)), 0.8) * (slim ? 0.8 : 1);
      const color = categoryColor(e.category);
      const later = e.startTick > nowTick;
      c.globalAlpha = later ? 0.4 : 0.95;
      if (!slim) {
        const end = Math.min(e.endTick >= 0 ? e.endTick : sim.tick, v.t1);
        const xe = X(end);
        if (xe - x > r + 2) {
          c.globalAlpha = later ? 0.12 : 0.24;
          c.fillStyle = color;
          c.fillRect(Math.max(x, g.x0), y - 1, xe - Math.max(x, g.x0), 2);
          c.globalAlpha = later ? 0.4 : 0.95;
        }
        if (e.severity >= 0.5 && x >= g.x0) line(c, x, y, base, color + '66');
      }
      if (x < g.x0 - 2) continue;
      c.fillStyle = color;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      if (r > 3) { c.strokeStyle = 'rgba(6,10,17,0.8)'; c.lineWidth = 1; c.stroke(); }
      marks.push({ x, y, r, ev: e });
    }
    c.globalAlpha = 1;
  }

  function drawCommands(c, g, sim, top, base, slim) {
    cmdMarks = [];
    const { v, X } = g;
    const C = sim.state.commands;
    for (const cmd of C.log.concat(C.pending)) {
      if (cmd.type === 'link:political' || cmd.tick < v.t0 || cmd.tick > v.t1) continue;
      const x = X(cmd.tick);
      cmdMarks.push({ x, cmd });
      c.fillStyle = cmd.by === 'scenario' ? 'rgba(162,179,201,0.8)' : '#ffc97d';
      const y = base - 1, s = slim ? 3 : 4;
      c.beginPath(); c.moveTo(x - s, y); c.lineTo(x + s, y); c.lineTo(x, y - s * 1.6); c.closePath(); c.fill();
    }
  }

  function branchColor(b) {
    return SERIES_COLORS[game.timeline.branches.indexOf(b) % SERIES_COLORS.length];
  }

  function drawBranches(c, g, y0) {
    const tl = game.timeline;
    const { X, x0, x1 } = g;
    const list = tl.branches.slice(-4);
    if (!list.includes(tl.current)) list[0] = tl.current;
    list.forEach((b, i) => {
      const y = y0 + i * 4 + 1;
      const a = Math.max(x0, X(b.forkTick)), e = Math.min(x1, X(b.headTick));
      c.globalAlpha = b === tl.current ? 1 : 0.5;
      c.fillStyle = branchColor(b);
      if (e >= a) c.fillRect(a, y - 1, Math.max(2, e - a), b === tl.current ? 3 : 2);
      const fx = X(b.forkTick);
      if (b.parentId && fx >= x0 && fx <= x1) { c.beginPath(); c.arc(fx, y, 3, 0, Math.PI * 2); c.fill(); }
      c.globalAlpha = 1;
    });
  }

  // ---- pointer ----------------------------------------------------------------------------------

  const pointers = new Map();
  let pinch = null;

  const local = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const clampTick = (tick) => Math.max(0, Math.min(known(), Math.round(tick)));

  function hit(x, y, touch) {
    const tol = touch ? 13 : 6;
    let best = null, bd = Infinity;
    for (const m of marks) {
      const d = Math.hypot(m.x - x, ui.open ? m.y - y : 0) - m.r;
      if (d < tol && d <= bd) { best = m; bd = d; }
    }
    if (best) return { ev: best.ev, x: best.x, y: best.y, n: marks.filter((m) => Math.abs(m.x - best.x) < 4 && Math.abs(m.y - best.y) < 4).length };
    if (ui.open && y > canvas.clientHeight - 40) {
      const cm = cmdMarks.find((m) => Math.abs(m.x - x) < tol);
      if (cm) return { cmd: cm.cmd, x: cm.x, y: canvas.clientHeight - 24, n: 1 };
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    hideTip();
    closePopover();
    if (pointers.size === 2) {
      drag = null;
      const [a, b] = [...pointers.values()];
      const g = geometry();
      pinch = { dist: Math.max(20, Math.abs(a.x - b.x)), mid: g.T((a.x + b.x) / 2), span: g.v.t1 - g.v.t0 };
    } else if (pointers.size === 1) {
      drag = { startX: p.x, startY: p.y, moved: false, tick: clampTick(geometry().T(p.x)), touch: e.pointerType === 'touch' };
      drag.over = hit(p.x, p.y, drag.touch);
      if (drag.over) drag.tick = game.sim.tick;
    }
    draw();
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const end = Math.max(known() * 1.04, 24 * 14);
      const span = Math.max(48, pinch.span * (pinch.dist / Math.max(20, Math.abs(a.x - b.x))));
      if (span >= end) ui.fit = true;
      else {
        const g = geometry();
        const f = ((a.x + b.x) / 2 - g.x0) / (g.x1 - g.x0);
        ui.fit = false;
        ui.t0 = pinch.mid - f * span; ui.t1 = ui.t0 + span;
      }
      draw();
      return;
    }
    if (drag) {
      if (!drag.moved && Math.abs(p.x - drag.startX) < (drag.touch ? 8 : 3)) return;
      drag.moved = true;
      const g = geometry();
      if (!ui.fit && p.x > g.x1 - 8) pan((g.v.t1 - g.v.t0) * 0.02);
      else if (!ui.fit && p.x < g.x0 + 8) pan(-(g.v.t1 - g.v.t0) * 0.02);
      drag.tick = clampTick(geometry().T(p.x));
      showDragDate();
      draw();
      return;
    }
    if (e.pointerType === 'touch') return;
    hover = clampTick(geometry().T(p.x));
    const over = hit(p.x, p.y, false);
    canvas.style.cursor = over ? 'pointer' : 'ew-resize';
    if (over) showTip(over, false);
    else if (!tip.classList.contains('is-pinned')) {
      tipContent([h('div.tl-tip-title.num', fmtDate(dateOf(game.sim, hover), { short: true }))], p.x, 0);
    }
    draw();
  });

  const release = (e) => {
    pointers.delete(e.pointerId);
    if (pinch) { if (pointers.size < 2) pinch = null; drag = null; return; }
    const d = drag;
    drag = null;
    if (!d || e.type === 'pointercancel') { syncDate(); draw(); return; }
    if (!d.moved && d.over) { showTip(d.over, true); draw(); return; }
    let target = d.tick;
    const g = geometry();
    if (Math.abs(g.X(known()) - g.X(target)) < 5) target = known(); // snap to the latest moment
    hideTip();
    seekTo(game, target);
    draw();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    if (!tip.classList.contains('is-pinned') && !drag) hideTip();
    draw();
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const g = geometry();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) pan(((e.deltaX || e.deltaY) / g.w) * (g.v.t1 - g.v.t0));
    else zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), g.T(local(e).x));
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft') stepDays(e.shiftKey ? -7 : -1);
    else if (k === 'ArrowRight') stepDays(e.shiftKey ? 7 : 1);
    else if (k === 'Home') seekTo(game, 0);
    else if (k === 'End') seekTo(game, known());
    else if (k === '+') zoom(1 / 1.8);
    else if (k === '-') zoom(1.8);
    else return;
    e.preventDefault();
  });

  // ---- tooltip ----------------------------------------------------------------------------------

  function tipContent(nodes, x, y) {
    clear(tip).append(...nodes);
    tip.hidden = false;
    const cr = canvas.getBoundingClientRect(), rr = root.getBoundingClientRect();
    const w = tip.offsetWidth, left = cr.left - rr.left + x - w / 2;
    tip.style.left = `${Math.max(6, Math.min(rr.width - w - 6, left))}px`;
    tip.style.top = `${cr.top - rr.top + y - tip.offsetHeight - 10}px`;
  }

  function hideTip() {
    tip.hidden = true;
    tip.classList.remove('is-pinned');
  }

  function showDragDate() {
    const g = geometry();
    tip.classList.remove('is-pinned');
    tipContent([
      h('div.tl-tip-title.num', fmtDate(dateOf(game.sim, drag.tick), { short: true })),
      h('div.tl-tip-sub', t('tl.day', { n: fmtInt(Math.floor(drag.tick / 24) + 1) })),
    ], g.X(drag.tick), 0);
    setText(dateEl, fmtDate(dateOf(game.sim, drag.tick), { short: true }));
  }

  function showTip(target, pinned) {
    if (!pinned && tip.classList.contains('is-pinned')) return;
    tip.classList.toggle('is-pinned', pinned);
    const sim = game.sim;
    if (target.cmd) {
      tipContent([
        h('div.tl-tip-title', commandLabel(sim, target.cmd)),
        h('div.tl-tip-sub.num', `${t('tl.command')} · ${fmtDate(dateOf(sim, target.cmd.tick), { short: true, time: true })}`),
        pinned ? h('div.cluster', button(t('tl.jump'), { sm: true, icon: 'clock', onclick: () => { hideTip(); seekTo(game, target.cmd.tick); } })) : null,
      ].filter(Boolean), target.x, target.y);
      return;
    }
    const ev = target.ev;
    const im = ev.impact || {};
    const bits = [severityLabel(ev.severity), fmtDate(dateOf(sim, ev.startTick), { short: true })];
    if (im.deaths >= 1) bits.push(`${fmtCompact(im.deaths)} ${t('tl.deaths')}`);
    if (target.n > 1) bits.push(t('tl.more', { n: target.n - 1 }));
    const nodes = [
      h('div.tl-tip-title', h('span.cat-dot', { style: { background: categoryColor(ev.category) } }), eventTitle(headSim(game.timeline.current), ev)),
      h('div.tl-tip-sub.num', bits.join(' · ')),
    ];
    if (pinned) {
      const here = sim.events.get(ev.id);
      nodes.push(h('div.cluster',
        here ? button(t('tl.show'), { sm: true, icon: 'crosshair', kind: 'primary', onclick: () => { hideTip(); game.focusEvent(here); } }) : null,
        button(t('tl.jump'), { sm: true, icon: 'clock', onclick: () => { hideTip(); seekTo(game, ev.startTick); } }),
      ));
    }
    tipContent(nodes, target.x, ui.open ? target.y : 0);
  }

  // ---- branches ---------------------------------------------------------------------------------

  function closePopover() {
    if (popover) { popover.remove(); popover = null; branchBtn.setAttribute('aria-expanded', 'false'); }
  }

  function toggleBranches() {
    if (popover) { closePopover(); return; }
    hideTip();
    popover = h('div.tl-pop');
    fillBranches();
    root.append(popover);
    branchBtn.setAttribute('aria-expanded', 'true');
  }

  function fillBranches() {
    const tl = game.timeline;
    clear(popover).append(h('div.section-title', h('h4', t('tl.branches')), iconButton('x', t('tl.collapse'), closePopover, { size: 16 })));
    const list = h('div.list');
    for (const b of tl.branches) {
      const cur = b === tl.current;
      const deaths = metricSeries(headSim(b), 'deathsTotal');
      const last = deaths && deaths.values.length ? deaths.values[deaths.values.length - 1] : 0;
      const parent = tl.branch(b.parentId);
      const removable = !cur && !tl.branches.some((x) => x.parentId === b.id);
      list.append(h(`div.row.has-sev.tl-brow${cur ? '.is-selected' : ''}`,
        h('div.row-main',
          h('div.row-title', branchLabel(b), cur ? h('span.chip.chip--accent.tl-cur', t('tl.current')) : null),
          h('div.row-sub.num',
            parent ? `${t('tl.from', { date: fmtDate(dateOf(b.sim, b.forkTick), { short: true }) })} · ${branchLabel(parent)}` : t('tl.root')),
          h('div.row-sub.num', `${t('tl.until', { date: fmtDate(dateOf(b.sim, b.headTick), { short: true }) })} · ${fmtCompact(last)} ${t('tl.deaths')}`),
        ),
        cur ? null : button(t('tl.switchTo'), { sm: true, kind: 'primary', onclick: () => { closePopover(); game.switchBranch(b.id); } }),
        removable ? iconButton('trash-2', t('tl.remove'), () => removeBranch(b), { size: 15 }) : null,
      ));
      list.lastChild.style.setProperty('--sev-color', branchColor(b));
    }
    popover.append(list, h('div.cluster',
      button(t('tl.fork'), { sm: true, icon: 'git-fork', onclick: () => { closePopover(); openFork(); } }),
      tl.branches.length > 1 ? button(t('tl.compare'), { sm: true, icon: 'git-compare', onclick: () => { closePopover(); shell.open('compare'); } }) : null,
    ));
  }

  async function removeBranch(b) {
    closePopover();
    const ok = await shell.confirm({ title: t('tl.removeQ'), text: t('tl.removeText', { name: branchLabel(b) }), okLabel: t('tl.remove'), danger: true });
    if (!ok) return;
    try {
      game.timeline.remove(b.id);
      game.emit('branches', { timeline: game.timeline });
    } catch (err) { game.toast(String(err.message || err), 'bad'); }
  }

  let forkWaiting = false;
  async function openFork() {
    // a rewind under way finishes first: the branch must start at the date shown in the dialog
    if (forkWaiting) return;
    forkWaiting = true;
    while (currentSeek()) await new Promise((r) => setTimeout(r, 60));
    forkWaiting = false;
    game.setPaused(true);
    const date = fmtDate(game.sim.date, { short: true });
    const input = h('input.input', { type: 'text', maxLength: 60, value: t('tl.altDefault', { date }) });
    const form = h('form.stack', { style: { gap: '14px' } },
      h('p', t('tl.forkText', { date }).replace('..', '.')),
      h('label.field', h('span.field-label', t('tl.forkName')), input),
      h('div.cluster', { style: { justifyContent: 'flex-end' } }, h('button.btn.btn--primary', { type: 'submit' }, t('tl.forkOk'))),
    );
    const close = shell.modal(form, { title: t('tl.forkTitle'), icon: 'git-fork' });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = input.value.trim() || t('tl.altDefault', { date });
      close();
      game.fork(name);
      game.toast(t('tl.forkDone', { name }), 'good');
    });
    input.select();
  }

  // ---- updates ----------------------------------------------------------------------------------

  function syncPlay() {
    playBtn.innerHTML = iconSvg(game.paused ? 'play' : 'pause');
    playBtn.classList.toggle('is-active', !game.paused);
  }

  function syncDate() {
    if (drag && drag.moved) return;
    const sim = game.sim;
    if (!sim) return;
    setText(dateEl, `${fmtDate(sim.date, { short: true })}`);
    const back = game.timeline.current.headTick > sim.tick;
    setText(stateEl, back ? t('tl.rewound') : t('tl.live'));
    stateEl.classList.toggle('is-back', back);
  }

  function syncBranch() {
    const b = game.timeline.current;
    branchBtn.innerHTML = iconSvg('git-branch', { size: 14 });
    branchBtn.append(h('span', branchLabel(b)));
    if (game.timeline.branches.length > 1) branchBtn.append(h('b.num', String(game.timeline.branches.length)));
    branchBtn.style.setProperty('--branch-color', branchColor(b));
    if (popover) fillBranches();
  }

  const redraw = throttle(() => { syncDate(); draw(); }, 180);
  offs.push(
    game.on('tick', redraw),
    game.on('speed', syncPlay),
    game.on('sim', () => { hideTip(); syncBranch(); redraw(); }),
    game.on('branches', () => { syncBranch(); redraw(); }),
    onSeek((s) => {
      progress.hidden = !s.active;
      if (!s.active) { redraw(); return; }
      progress.firstChild.style.width = `${Math.round(s.fraction * 100)}%`;
      setText(progress.lastChild, t('media.replaying', { pct: fmtPct(s.fraction) }));
    }),
  );
  const onResize = throttle(() => setOpen(ui.open), 150);
  const onDocDown = (e) => {
    if (root.contains(e.target)) return;
    closePopover();
    hideTip();
  };
  const onKey = (e) => { if (e.key === 'Escape') { closePopover(); hideTip(); } };
  window.addEventListener('resize', onResize);
  const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null; // the slot can change size on its own
  if (watcher) { watcher.observe(canvas); offs.push(() => watcher.disconnect()); }
  document.addEventListener('pointerdown', onDocDown);
  document.addEventListener('keydown', onKey);
  offs.push(() => window.removeEventListener('resize', onResize), () => document.removeEventListener('pointerdown', onDocDown), () => document.removeEventListener('keydown', onKey));

  syncPlay();
  if (game.sim) { syncBranch(); syncDate(); }
  setOpen(ui.open);

  return { dispose() { for (const off of offs) off(); } };
}
