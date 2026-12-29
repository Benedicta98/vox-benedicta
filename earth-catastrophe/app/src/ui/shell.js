// Application shell: top bar (clock, speed, key figures), module dock, sliding sheets,
// timeline strip, news picture-in-picture, modals and toasts. Panels are self-contained
// modules that register here; the shell decides where and when they are shown.
//
//   shell.registerPanel({
//     id: 'toolbox', icon: 'zap', title: { hu: 'Katasztrófaeszköztár', en: 'Disaster toolbox' },
//     slot: 'left',            // 'left' (dock sheet) | 'right' (inspector) | 'bottom' | 'pip'
//     group: 1, order: 10,     // dock position (groups are separated by a rule)
//     wide: false,             // left sheets only: use the wide layout
//     badge(ctx) { return 0; },          // optional number shown on the dock button
//     visible(ctx) { return true; },     // 'right' slot only: whether the inspector shows
//     mount(root, ctx) { … return { update(ctx) {}, onShow() {}, onHide() {}, dispose() {} }; },
//   });
//
// ctx = { game, shell, world, globe, local } (globe/local may be null if not available).
// Panels are re-mounted when the language changes, so they can build static text once.

import { h, clear, setText, throttle } from './dom.js';
import { iconSvg } from './icons.js';
import { t, L, registerStrings, setLang, getLang, fmtCompact, fmtDate, fmtInt } from '../i18n.js';
import { SPEEDS } from '../game.js';

registerStrings('shell', {
  hu: {
    fiction: 'Fiktív szimuláció',
    pause: 'Szünet', play: 'Indítás', step: 'Egy nap előre', speed: 'Időgyorsítás', mainBranch: 'Fő idővonal', altBranch: 'elágazás', newBranch: '{n}. elágazás',
    population: 'Népesség', deaths: 'Áldozatok', events: 'Aktív események', branch: 'Idővonal-ág',
    close: 'Bezárás', language: 'Nyelv', fullscreen: 'Teljes képernyő',
    globeView: 'Globális nézet', localView: 'Helyi nézet',
    lagging: 'A szimuláció nem tudja tartani a kért sebességet',
    ok: 'Rendben', cancel: 'Mégse',
    day: '{n}. nap', utc: 'UTC',
    loading: 'Betöltés…',
  },
  en: {
    fiction: 'Fictional simulation',
    pause: 'Pause', play: 'Play', step: 'One day forward', speed: 'Time acceleration', mainBranch: 'Main timeline', altBranch: 'branch', newBranch: 'Branch {n}',
    population: 'Population', deaths: 'Deaths', events: 'Active events', branch: 'Timeline branch',
    close: 'Close', language: 'Language', fullscreen: 'Full screen',
    globeView: 'Global view', localView: 'Local view',
    lagging: 'The simulation cannot keep up with the requested speed',
    ok: 'OK', cancel: 'Cancel',
    day: 'Day {n}', utc: 'UTC',
    loading: 'Loading…',
  },
});

/** Player-facing name of a timeline branch (the engine names them 'main', 'main · alt 2', 'branch 3'). */
function branchName(name) {
  return String(name || '')
    .replace(/^main\b/, t('shell.mainBranch'))
    .replace(/ · alt (\d+)/g, (m, n) => ` · ${t('shell.altBranch')} ${n}`)
    .replace(/^branch (\d+)$/, (m, n) => t('shell.newBranch', { n }));
}

export class Shell {
  /**
   * @param {HTMLElement} root  the #app element
   * @param {object} ctx        { game, world, globe, local } — globe/local may be filled in later
   */
  constructor(root, ctx) {
    this.root = root;
    this.ctx = { ...ctx, shell: this };
    this.game = ctx.game;
    this.panels = new Map();
    this._mounted = new Map(); // id → { root, api }
    this.openLeft = null;
    this._tip = null;

    this.el = {
      topbar: h('header#topbar'),
      dock: h('nav#dock', { 'aria-label': 'Modules' }),
      left: h('aside#sheet-left.sheet', { hidden: true }),
      right: h('aside#sheet-right.sheet', { hidden: true }),
      bottom: h('section#bottom'),
      pip: h('div#pip'),
      toasts: h('div#toasts', { 'aria-live': 'polite' }),
      modalHost: h('div#modal-host', { hidden: true }),
    };
    for (const k of ['topbar', 'dock', 'left', 'right', 'bottom', 'pip', 'toasts', 'modalHost']) root.appendChild(this.el[k]);

    this._buildTopbar();
    this._wire();
  }

  // ---- registry -----------------------------------------------------------------------------

  registerPanel(def) {
    if (this.panels.has(def.id)) throw new Error(`Panel "${def.id}" is already registered`);
    this.panels.set(def.id, { slot: 'left', group: 1, order: 100, ...def });
    this._renderDock();
    if (def.slot === 'bottom' || def.slot === 'pip') this._mountFixed(def.id);
    if (def.slot === 'right') this._syncRight();
  }

  _ordered(slot) {
    return [...this.panels.values()].filter((p) => p.slot === slot).sort((a, b) => a.group - b.group || a.order - b.order);
  }

  // ---- top bar ------------------------------------------------------------------------------

  _buildTopbar() {
    const g = this.game;
    const bar = clear(this.el.topbar);
    this.t = {};
    this.t.date = h('div.clock-date.num', '—');
    this.t.sub = h('div.clock-sub', '');
    this.t.play = h('button.icon-btn', { type: 'button', onclick: () => g.togglePause() });
    this.t.step = h('button.icon-btn', { type: 'button', title: t('shell.step'), 'aria-label': t('shell.step'), html: iconSvg('step-forward'), onclick: () => g.advance(24) });
    this.t.speeds = h('div.seg', { role: 'group', 'aria-label': t('shell.speed') }, SPEEDS.map((s, i) => h('button', { type: 'button', title: L(s.label), dataset: { i: String(i) }, onclick: () => { g.setSpeed(i); g.setPaused(false); } }, L(s.short))));
    this.t.pop = h('div.topstat-value.num', '—');
    this.t.deaths = h('div.topstat-value.num', '—');
    this.t.events = h('div.topstat-value.num', '—');
    this.t.branch = h('span.chip.chip--accent', { hidden: true });
    this.t.view = h('div.seg', { role: 'group' },
      h('button', { type: 'button', dataset: { v: 'globe' }, onclick: () => g.setView('globe'), html: iconSvg('globe', { size: 15 }) + `<span>${t('shell.globeView')}</span>` }),
      h('button', { type: 'button', dataset: { v: 'local' }, onclick: () => g.setView('local'), html: iconSvg('video', { size: 15 }) + `<span>${t('shell.localView')}</span>` }),
    );
    this.t.lang = h('button.btn.btn--ghost.btn--sm', { type: 'button', title: t('shell.language'), onclick: () => this._switchLang() }, getLang() === 'hu' ? 'EN' : 'HU');
    this.t.full = h('button.icon-btn', { type: 'button', title: t('shell.fullscreen'), 'aria-label': t('shell.fullscreen'), html: iconSvg('maximize'), onclick: () => this._fullscreen() });

    bar.append(
      h('div.brand', h('span', 'EARTH:'), h('b', 'CATASTROPHE')),
      h('span.fiction-tag', t('shell.fiction')),
      h('div.topbar-group', this.t.play, this.t.step, this.t.speeds),
      h('div.clock', this.t.date, this.t.sub),
      this.t.branch,
      h('div.topbar-spacer'),
      h('div.topstat.topstat--pop', h('div.topstat-label', t('shell.population')), this.t.pop),
      h('div.topstat.topstat--deaths', h('div.topstat-label', t('shell.deaths')), this.t.deaths),
      h('div.topstat.topstat--events', h('div.topstat-label', t('shell.events')), this.t.events),
      this.t.view,
      this.t.lang,
      this.t.full,
    );
    this._syncSpeed();
    this._syncView();
    this._syncClock();
  }

  _syncSpeed() {
    const g = this.game;
    this.t.play.innerHTML = iconSvg(g.paused ? 'play' : 'pause');
    const label = g.paused ? t('shell.play') : t('shell.pause');
    this.t.play.title = label;
    this.t.play.setAttribute('aria-label', label);
    this.t.play.classList.toggle('is-active', !g.paused);
    for (const b of this.t.speeds.children) b.classList.toggle('is-active', +b.dataset.i === g.speedIndex);
  }

  _syncView() {
    for (const b of this.t.view.children) b.classList.toggle('is-active', b.dataset.v === this.game.view);
  }

  _syncClock() {
    const sim = this.game.sim;
    if (!sim) return;
    setText(this.t.date, fmtDate(sim.date, { short: true }));
    const hh = String(sim.hour).padStart(2, '0');
    setText(this.t.sub, `${hh}:00 ${t('shell.utc')} · ${t('shell.day', { n: fmtInt(Math.floor(sim.elapsedDays) + 1) })}${this.game.lagging ? ' · ⚠' : ''}`);
    this.t.sub.title = this.game.lagging ? t('shell.lagging') : '';
    let pop = 0, deaths = 0;
    const K = sim.countries;
    for (let i = 0; i < K.pop.length; i++) { pop += K.pop[i]; deaths += K.deaths[i] + K.deathsEpi[i]; }
    setText(this.t.pop, fmtCompact(pop));
    setText(this.t.deaths, deaths < 1 ? '0' : fmtCompact(deaths));
    this.t.deaths.classList.toggle('is-bad', deaths >= 1);
    setText(this.t.events, fmtInt(sim.events.active.length));
    const tl = this.game.timeline;
    const multi = tl && tl.branches.length > 1;
    this.t.branch.hidden = !multi;
    if (multi) { this.t.branch.innerHTML = iconSvg('git-branch', { size: 13 }); this.t.branch.append(h('span', branchName(tl.current.name))); this.t.branch.title = t('shell.branch'); }
  }

  _switchLang() {
    const next = getLang() === 'hu' ? 'en' : 'hu';
    setLang(next);
    this.game.setLang(next);
  }

  _fullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else this.root.requestFullscreen().catch(() => {});
    } catch { /* not available in this frame */ }
  }

  // ---- dock & sheets ------------------------------------------------------------------------

  _renderDock() {
    const dock = clear(this.el.dock);
    let group = null;
    for (const p of this._ordered('left')) {
      if (group !== null && p.group !== group) dock.appendChild(h('div.dock-sep'));
      group = p.group;
      const btn = h('button.dock-btn', {
        type: 'button', dataset: { panel: p.id }, 'aria-label': L(p.title), html: iconSvg(p.icon, { size: 20 }),
        onclick: () => this.toggle(p.id),
        onmouseenter: (e) => this._showTip(e.currentTarget, L(p.title)),
        onmouseleave: () => this._hideTip(),
        onfocus: (e) => this._showTip(e.currentTarget, L(p.title)),
        onblur: () => this._hideTip(),
      });
      if (this.openLeft === p.id) btn.classList.add('is-active');
      dock.appendChild(btn);
    }
    this._syncBadges();
  }

  _syncBadges() {
    for (const btn of this.el.dock.querySelectorAll('.dock-btn')) {
      const p = this.panels.get(btn.dataset.panel);
      let badge = btn.querySelector('.dock-badge');
      const n = p && p.badge ? p.badge(this.ctx) : 0;
      if (n > 0) {
        if (!badge) btn.appendChild((badge = h('span.dock-badge')));
        setText(badge, n > 99 ? '99+' : String(n));
      } else if (badge) badge.remove();
    }
  }

  _showTip(target, text) {
    this._hideTip();
    const r = target.getBoundingClientRect();
    this._tip = h('div.dock-tip', { style: { left: `${r.right + 8}px`, top: `${r.top + r.height / 2 - 14}px` } }, text);
    document.body.appendChild(this._tip);
  }

  _hideTip() {
    if (this._tip) { this._tip.remove(); this._tip = null; }
  }

  _mount(id, host) {
    const def = this.panels.get(id);
    const rootEl = h('div.sheet-body');
    let api = null;
    try {
      api = def.mount(rootEl, this.ctx) || {};
    } catch (err) {
      console.error(`[shell] panel "${id}" failed to mount`, err);
      rootEl.appendChild(h('div.note.is-warn', `${L(def.title)}: ${err.message}`));
      api = {};
    }
    host.appendChild(rootEl);
    this._mounted.set(id, { root: rootEl, api });
    return api;
  }

  _unmount(id) {
    const m = this._mounted.get(id);
    if (!m) return;
    try { if (m.api.dispose) m.api.dispose(); } catch (err) { console.error(err); }
    m.root.remove();
    this._mounted.delete(id);
  }

  _mountFixed(id) {
    const def = this.panels.get(id);
    const host = def.slot === 'bottom' ? this.el.bottom : this.el.pip;
    this._unmount(id);
    const rootEl = h('div', { style: { height: '100%' } });
    let api = {};
    try { api = def.mount(rootEl, this.ctx) || {}; } catch (err) { console.error(`[shell] panel "${id}" failed to mount`, err); }
    host.appendChild(rootEl);
    this._mounted.set(id, { root: rootEl, api });
  }

  isOpen(id) {
    return this.openLeft === id;
  }

  /** Opens a dock panel in the left sheet (closing the one that was open). */
  open(id) {
    const def = this.panels.get(id);
    if (!def || def.slot !== 'left') return;
    if (this.openLeft === id) return;
    this.close();
    this.openLeft = id;
    const left = clear(this.el.left);
    left.hidden = false;
    left.classList.toggle('is-wide', !!def.wide);
    left.appendChild(h('div.sheet-header',
      h('span', { html: iconSvg(def.icon, { size: 20 }), style: { color: 'var(--accent)', display: 'inline-flex' } }),
      h('h2', L(def.title)),
      h('button.icon-btn', { type: 'button', title: t('shell.close'), 'aria-label': t('shell.close'), html: iconSvg('x'), onclick: () => this.close() }),
    ));
    const api = this._mount(id, left);
    if (api.onShow) api.onShow();
    if (api.update) api.update(this.ctx);
    this._renderDock();
    this._syncRight();
  }

  close() {
    if (!this.openLeft) return;
    const m = this._mounted.get(this.openLeft);
    if (m && m.api.onHide) m.api.onHide();
    this._unmount(this.openLeft);
    this.openLeft = null;
    this.el.left.hidden = true;
    clear(this.el.left);
    this._renderDock();
  }

  toggle(id) {
    if (this.openLeft === id) this.close();
    else this.open(id);
  }

  /** Sets the expanded state of the picture-in-picture slot (the news channel going full-size). */
  setPipExpanded(on) {
    this.el.pip.classList.toggle('is-expanded', !!on);
  }

  _syncRight() {
    const right = this.el.right;
    const defs = this._ordered('right');
    const def = defs.find((d) => !d.visible || d.visible(this.ctx));
    const current = right.dataset.panel || '';
    if (!def) {
      if (current) { this._unmount(current); right.dataset.panel = ''; right.hidden = true; clear(right); }
      return;
    }
    if (current !== def.id) {
      if (current) this._unmount(current);
      clear(right);
      right.dataset.panel = def.id;
      right.hidden = false;
      this._mount(def.id, right);
    }
    const m = this._mounted.get(def.id);
    if (m && m.api.update) m.api.update(this.ctx);
  }

  // ---- modal, toast ---------------------------------------------------------------------------

  /**
   * Shows a modal sheet. content: Node. Returns a function that closes it.
   * opts: { title, icon, onClose, wide }
   */
  modal(content, opts = {}) {
    const host = this.el.modalHost;
    clear(host);
    const close = () => {
      host.hidden = true;
      clear(host);
      document.removeEventListener('keydown', onKey, true);
      if (opts.onClose) opts.onClose();
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const sheet = h('div.sheet.modal', { role: 'dialog', 'aria-modal': 'true', style: opts.wide ? { width: 'min(980px, calc(100vw - 32px))' } : null },
      h('div.sheet-header',
        opts.icon ? h('span', { html: iconSvg(opts.icon, { size: 20 }), style: { color: 'var(--accent)', display: 'inline-flex' } }) : null,
        h('h2', opts.title || ''),
        h('button.icon-btn', { type: 'button', title: t('shell.close'), 'aria-label': t('shell.close'), html: iconSvg('x'), onclick: close }),
      ),
      h('div.sheet-body', content),
    );
    host.appendChild(sheet);
    host.hidden = false;
    host.onclick = (e) => { if (e.target === host) close(); };
    document.addEventListener('keydown', onKey, true);
    const focusable = sheet.querySelector('button, input, select, textarea');
    if (focusable) focusable.focus();
    return close;
  }

  /** In-page confirmation dialog. Resolves true/false. */
  confirm({ title, text, okLabel, danger = false }) {
    return new Promise((resolve) => {
      let answered = false;
      const done = (v) => { if (!answered) { answered = true; resolve(v); close(); } };
      const body = h('div.stack', { style: { gap: '16px' } },
        h('p', text),
        h('div.cluster', { style: { justifyContent: 'flex-end' } },
          h('button.btn', { type: 'button', onclick: () => done(false) }, t('shell.cancel')),
          h(`button.btn.${danger ? 'btn--danger' : 'btn--primary'}`, { type: 'button', onclick: () => done(true) }, okLabel || t('shell.ok')),
        ),
      );
      const close = this.modal(body, { title, onClose: () => done(false) });
    });
  }

  toast(text, kind = 'info') {
    const el = h(`div.toast${kind !== 'info' ? `.is-${kind}` : ''}`, text);
    this.el.toasts.appendChild(el);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
    setTimeout(() => el.remove(), 4200);
  }

  // ---- wiring -------------------------------------------------------------------------------

  _updatePanels() {
    for (const [, m] of this._mounted) {
      if (m.api.update) {
        try { m.api.update(this.ctx); } catch (err) { console.error('[shell] panel update failed', err); }
      }
    }
    this._syncBadges();
  }

  _wire() {
    const g = this.game;
    const slow = throttle(() => { this._syncClock(); this._updatePanels(); }, 250);
    g.on('tick', slow);
    g.on('speed', () => this._syncSpeed());
    g.on('view', () => this._syncView());
    g.on('sim', () => { this._syncClock(); this._syncRight(); this._updatePanels(); });
    g.on('select', () => { this._syncRight(); this._updatePanels(); });
    g.on('branches', () => this._syncClock());
    g.on('toast', ({ text, kind }) => this.toast(text, kind));
    g.on('command', () => this._updatePanels()); // while paused no tick arrives to refresh the panels
    g.on('lang', () => this._remountAll());

    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
      if (e.code === 'Space') { e.preventDefault(); g.togglePause(); }
      else if (e.key >= '1' && e.key <= String(SPEEDS.length)) { g.setSpeed(+e.key - 1); g.setPaused(false); }
      else if (e.key === 'Escape' && this.el.modalHost.hidden) this.close();
    });
  }

  _remountAll() {
    const open = this.openLeft;
    this.close();
    for (const id of [...this._mounted.keys()]) this._unmount(id);
    this.el.right.dataset.panel = '';
    clear(this.el.right);
    this.el.right.hidden = true;
    clear(this.el.bottom);
    clear(this.el.pip);
    this._buildTopbar();
    this._renderDock();
    for (const p of this.panels.values()) if (p.slot === 'bottom' || p.slot === 'pip') this._mountFixed(p.id);
    this._syncRight();
    if (open) this.open(open);
  }
}
