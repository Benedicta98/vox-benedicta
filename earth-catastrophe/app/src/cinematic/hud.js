// Heads-up display of the local view: place card, camera switcher, facts, broadcast graphics
// and the radar legend. Plain DOM; only text that changed is written.

import { iconSvg } from '../ui/icons.js';
import { registerStrings, t, L, getLang, onLang } from '../i18n.js';
import { CHANNEL } from '../../../sim/foundation/contract.js';
import { PHASE_LABEL } from './facts.js';
import { PRODUCTS, rampCss } from './radar.js';

registerStrings('local', {
  hu: {
    back: 'Vissza a földgömbhöz', local: 'helyi idő', quiet: 'Nincs aktív esemény a közelben', building: 'Helyszín felépítése…', cameras: 'Kameranézet',
    mode: { satellite: 'Műhold', aerial: 'Légi', street: 'Utca', news: 'Híradó', radar: 'Radar', free: 'Szabad' },
    live: 'ÉLŐ', fiction: 'FIKTÍV SZIMULÁCIÓ', range: 'Hatótáv', noGl: 'A 3D nézet ezen az eszközön nem indul el (nincs WebGL). A helyszín adatai itt is olvashatók.',
    lost: 'A megjelenítő újraindul…', freeHint: 'Húzás: forgatás · két ujj vagy görgő: közelítés, mozgatás', facts: 'Adatok', failed: 'A helyszín felépítése nem sikerült.',
  },
  en: {
    back: 'Back to the globe', local: 'local time', quiet: 'No active event nearby', building: 'Building the scene…', cameras: 'Camera view',
    mode: { satellite: 'Satellite', aerial: 'Aerial', street: 'Street', news: 'News', radar: 'Radar', free: 'Free' },
    live: 'LIVE', fiction: 'FICTIONAL SIMULATION', range: 'Range', noGl: 'The 3D view cannot start on this device (no WebGL). The data of the place can still be read here.',
    lost: 'The renderer is restarting…', freeHint: 'Drag: rotate · two fingers or wheel: zoom, move', facts: 'Data', failed: 'The scene could not be built.',
  },
});

const MODE_ICON = { satellite: 'satellite', aerial: 'plane', street: 'eye', news: 'tv', radar: 'radar', free: 'move-3d' };

function el(tag, cls, parent) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (parent) parent.appendChild(e);
  return e;
}

/** "2030. jan. 5. 14:00" at the mean solar time zone of the longitude. */
export function clockText(epochMs, lon, lang) {
  const off = lon == null ? 0 : Math.round(lon / 15);
  const d = new Date(epochMs + off * 3600000);
  const date = d.toLocaleDateString(lang === 'hu' ? 'hu-HU' : 'en-GB', { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
  const time = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return { date, time };
}

export class Hud {
  /** @param {HTMLElement} host @param {object} on { exit, camera(mode), product(id) } @param {string[]} modes */
  constructor(host, on, modes) {
    this.on = on;
    this.modes = modes;
    this.root = el('div', 'lv-hud', host);
    this._cache = new Map();

    const card = this.card = el('div', 'lv-card', this.root);
    const back = this.back = el('button', 'lv-back', card);
    back.type = 'button';
    back.innerHTML = `${iconSvg('globe', { size: 17 })}<span></span>`;
    back.addEventListener('click', () => on.exit());
    const id = el('div', 'lv-id', card);
    this.place = el('div', 'lv-place', id);
    this.region = el('div', 'lv-region', id);
    this.clock = el('div', 'lv-region', id);
    const ev = this.evRow = el('div', 'lv-event', card);
    this.evIcon = el('span', 'lv-event-icon', ev);
    this.evText = el('span', 'lv-event-name', ev);
    this.evPhase = el('span', 'lv-event-phase', ev);
    this.facts = el('dl', 'lv-facts', card);

    const nav = this.nav = el('div', 'lv-modes', this.root);
    nav.setAttribute('role', 'group');
    this.btn = {};
    for (const m of modes) {
      const b = this.btn[m] = el('button', '', nav);
      b.type = 'button';
      b.dataset.mode = m;
      b.innerHTML = `${iconSvg(MODE_ICON[m], { size: 17 })}<span></span>`;
      b.addEventListener('click', () => on.camera(m));
    }
    this.hint = el('div', 'lv-hint', this.root);

    // broadcast graphics
    const n = this.news = el('div', 'lv-news', this.root);
    const top = el('div', 'lv-bug', n);
    this.live = el('span', 'lv-live', top);
    el('span', 'lv-channel', top).textContent = CHANNEL;
    this.newsClock = el('span', 'lv-newsclock', top);
    const lt = el('div', 'lv-lower', n);
    this.kicker = el('div', 'lv-kicker', lt);
    this.headline = el('div', 'lv-headline', lt);
    this.numbers = el('div', 'lv-numbers', lt);
    this.fiction = el('div', 'lv-fiction', this.root);

    // radar legend
    const r = this.radar = el('div', 'lv-radar', this.root);
    this.products = el('div', 'lv-products', r);
    this.prodBtn = {};
    for (const p of Object.keys(PRODUCTS)) {
      const b = this.prodBtn[p] = el('button', '', this.products);
      b.type = 'button';
      b.addEventListener('click', () => on.product(p));
    }
    this.scale = el('div', 'lv-scale', r);

    this.load = el('div', 'lv-load', this.root);
    this.loadText = el('div', 'lv-load-text', this.load);
    this.loadBar = el('i', '', el('div', 'lv-load-bar', this.load));
    this.message = el('div', 'lv-message', this.root);
    this.message.hidden = true;
    this._off = onLang(() => this.labels());
    this.labels();
  }

  _set(node, text) { if (this._cache.get(node) !== text) { this._cache.set(node, text); node.textContent = text; } }

  labels() {
    this.back.querySelector('span').textContent = t('local.back');
    this.back.title = t('local.back');
    this.nav.setAttribute('aria-label', t('local.cameras'));
    for (const m of this.modes) { this.btn[m].querySelector('span').textContent = t(`local.mode.${m}`); this.btn[m].title = t(`local.mode.${m}`); }
    for (const p of Object.keys(PRODUCTS)) this.prodBtn[p].textContent = L(PRODUCTS[p].label);
    this.live.textContent = t('local.live');
    this.fiction.textContent = t('local.fiction');
    this.hint.textContent = t('local.freeHint');
    this._cache.clear();
    if (this.data) this.update(this.data);
    if (this.product) this.setProduct(this.product);
  }

  setMode(mode) {
    for (const m of this.modes) { this.btn[m].classList.toggle('is-active', m === mode); this.btn[m].setAttribute('aria-pressed', String(m === mode)); }
    this.root.dataset.mode = mode;
  }

  setProduct(p) {
    this.product = p;
    for (const k of Object.keys(this.prodBtn)) this.prodBtn[k].classList.toggle('is-active', k === p);
    const pr = PRODUCTS[p], lo = pr.min || 0, colors = rampCss(p);
    this.scale.textContent = '';
    const bar = el('div', 'lv-scale-bar', this.scale);
    bar.style.background = `linear-gradient(90deg, ${colors.join(', ')})`;
    const tk = el('div', 'lv-scale-ticks', this.scale);
    for (const v of pr.ticks) {
      let f = (v - lo) / (pr.max - lo);
      if (p === 'precip') f = Math.sqrt(f);
      const s = el('span', '', tk);
      s.style.left = `${f * 100}%`;
      s.textContent = getLang() === 'hu' ? String(v).replace('.', ',') : String(v);
    }
    el('span', 'lv-scale-unit', this.scale).textContent = pr.unit;
  }

  /** @param {object} d { name:{place,region}, event:{title,ev}|null, facts, epochMs, lon, headline } */
  update(d) {
    this.data = d;
    const lang = getLang();
    const c = clockText(d.epochMs, d.lon, lang);
    this._set(this.place, L(d.name.place));
    this._set(this.region, d.name.region ? L(d.name.region) : '');
    this._set(this.clock, `${c.date} ${c.time} ${t('local.local')}`);
    const e = d.event;
    this.evRow.classList.toggle('is-quiet', !e);
    if (e) {
      this.evRow.style.setProperty('--ev', e.title.color);
      if (this._icon !== e.title.icon) { this._icon = e.title.icon; this.evIcon.innerHTML = iconSvg(e.title.icon, { size: 16 }); }
      this._set(this.evText, L(e.title));
      this._set(this.evPhase, L(PHASE_LABEL[e.ev.phase]));
    } else { this._icon = ''; this.evIcon.innerHTML = ''; this._set(this.evText, t('local.quiet')); this._set(this.evPhase, ''); }
    const key = d.facts.map((f) => `${L(f.label)}|${L(f.value)}|${f.tone}`).join(';');
    if (this._cache.get(this.facts) !== key) {
      this._cache.set(this.facts, key);
      this.facts.textContent = '';
      for (const f of d.facts.slice(0, 9)) {
        el('dt', '', this.facts).textContent = L(f.label);
        const dd = el('dd', f.tone ? `is-${f.tone}` : '', this.facts);
        dd.textContent = L(f.value);
      }
      this.numbers.textContent = '';
      const want = ['deaths', 'injured', 'displaced', 'evacuated', 'magnitude', 'vei', 'category', 'maxWindMs', 'maxRunupM', 'areaKm2', 'energyMt', 'plumeKm', 'depthM', 'peopleAffected', 'damage', 'power', 'eta', 'pop', 'temp'];
      const picks = d.facts.filter((f) => want.includes(f.key)).sort((a, b) => want.indexOf(a.key) - want.indexOf(b.key)).slice(0, 3);
      for (const f of picks) {
        const q = el('div', 'lv-number', this.numbers);
        el('b', '', q).textContent = L(f.value);
        el('span', '', q).textContent = L(f.label);
      }
    }
    this._set(this.newsClock, `${c.date} ${c.time}`);
    this._set(this.kicker, `${L(d.name.place)}${d.name.region ? ` · ${L(d.name.region)}` : ''}`);
    this._set(this.headline, d.headline || (e ? `${L(e.title)}: ${L(PHASE_LABEL[e.ev.phase])}` : t('local.quiet')));
  }

  progress(f) {
    this.load.classList.toggle('is-on', f < 1);
    if (f < 1) { this._set(this.loadText, t('local.building')); this.loadBar.style.width = `${Math.round(f * 100)}%`; }
  }

  say(key) { this.message.hidden = !key; if (key) this.message.textContent = t(`local.${key}`); }

  dispose() { this._off(); this.root.remove(); }
}
