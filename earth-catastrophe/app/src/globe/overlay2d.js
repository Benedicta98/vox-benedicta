// Text and marker overlay: one transparent 2D canvas over the WebGL canvas. Holds country and
// city names (thinned by rank and collisions), event badges and the targeting read-out.

import { iconSvg } from '../ui/icons.js';
import { getLang } from '../i18n.js';
import { CATEGORIES } from '../../../sim/core/event-types.js';
import { toXyz, clamp, smoothstep } from './mathx.js';

const BODY = "'IBM Plex Sans', 'Segoe UI', system-ui, sans-serif";
const DISPLAY = "'Saira Condensed', 'Arial Narrow', 'Helvetica Neue', sans-serif";
const MONO = "'IBM Plex Mono', ui-monospace, Menlo, monospace";
const HALO = 'rgba(4, 8, 14, 0.85)';
const MAX_BOX = 400;

export class Overlay2D {
  constructor(canvas, world, onIcon) {
    this.canvas = canvas; this.g = canvas.getContext('2d'); this.world = world; this.onIcon = onIcon;
    this.boxes = new Float32Array(MAX_BOX * 4); this.nBox = 0;
    this.widths = new Map(); this.icons = new Map();
    this.cityPos = new Float32Array(world.cities.length * 3);
    world.cities.forEach((c, i) => toXyz(c.lat, c.lon, this.cityPos, i * 3));
    this.countryPos = new Float32Array(world.countries.length * 3);
    world.countries.forEach((c, i) => toXyz(c.lat, c.lon, this.countryPos, i * 3));
    this.countryOrder = world.countries.map((c, i) => i).sort((a, b) => (world.countries[b].areaKm2 || 0) - (world.countries[a].areaKm2 || 0) || a - b);
    this.cityOrder = world.cities.map((c, i) => i).sort((a, b) => world.cities[b].pop - world.cities[a].pop || a - b);
    this.w = this.h = 1; this.dpr = 1;
    this.drawnCities = 0;
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
  }

  fontsChanged() { this.widths.clear(); }

  _icon(name) {
    let im = this.icons.get(name);
    if (!im) {
      im = new Image();
      im.onload = () => { im.ok = true; this.onIcon(); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(iconSvg(name, { size: 48 }).replace(/currentColor/g, '#ffffff').replace(/stroke-width="1.75"/, 'stroke-width="2.1"'));
      this.icons.set(name, im);
    }
    return im.ok ? im : null;
  }

  _width(font, text) {
    const key = font + text;
    let w = this.widths.get(key);
    if (w === undefined) {
      if (this.widths.size > 6000) this.widths.clear();
      this.g.font = font; this.widths.set(key, (w = this.g.measureText(text).width));
    }
    return w;
  }

  _hit(x0, y0, x1, y1) {
    const b = this.boxes;
    for (let i = 0; i < this.nBox; i++) { const o = i * 4; if (x0 < b[o + 2] && x1 > b[o] && y0 < b[o + 3] && y1 > b[o + 1]) return true; }
    return false;
  }

  _box(x0, y0, x1, y1) {
    if (this.nBox >= MAX_BOX) return;
    const o = this.nBox++ * 4, b = this.boxes;
    b[o] = x0; b[o + 1] = y0; b[o + 2] = x1; b[o + 3] = y1;
  }

  _text(font, text, x, y, fill, alpha, halo = 3) {
    const g = this.g;
    g.font = font; g.globalAlpha = alpha;
    g.lineWidth = halo; g.strokeStyle = HALO; g.strokeText(text, x, y);
    g.fillStyle = fill; g.fillText(text, x, y);
  }

  /** o: { rig, markers, layer, labels, cities, events, selection, reticle, mapMode } */
  draw(o) {
    const g = this.g, rig = o.rig, hu = getLang() === 'hu', small = this.w < 700;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.lineJoin = 'round'; g.textBaseline = 'middle'; g.textAlign = 'left';
    this.nBox = 0;
    if (o.events) this._markers(o, hu, small);
    this._selCity = o.selection && o.selection.kind === 'city' ? o.selection.id : -1;
    if (this._selCity >= 0) this._city(o.selection.id, rig, hu, true, small);
    if (o.labels) {
      this._countries(o, rig, hu, small);
      this.drawnCities = 0;
      const cap = small ? 34 : 80, minPop = Math.pow(rig.kmPerPx, 1.45) * (small ? 100000 : 150000);
      if (o.cities) for (const i of this.cityOrder) {
        if (this.world.cities[i].pop < minPop || this.drawnCities >= cap) break;
        this._city(i, rig, hu, false, small);
      }
    }
    if (o.reticle) this._reticle(o.reticle, rig, hu);
    g.globalAlpha = 1;
  }

  _markers(o, hu, small) {
    const g = this.g, rig = o.rig;
    let shown = 0;
    for (const m of o.markers) {
      m.shown = 0;
      if (!rig.project(m.x, m.y, m.z)) continue;
      const x = (m.sx = rig.sx), y = (m.sy = rig.sy);
      if (x < -20 || y < -20 || x > this.w + 20 || y > this.h + 20) continue;
      const color = (CATEGORIES[m.category] || { color: '#9ab' }).color;
      const R = m.selected ? 14 : 9.5 + 3.5 * m.sev;
      g.globalAlpha = m.alpha;
      if (!m.selected && (this._hit(x - R * 0.8, y - R * 0.8, x + R * 0.8, y + R * 0.8) || shown > (small ? 26 : 60))) {
        m.shown = 5;                                  // crowded out: a dot in the category colour
        g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fillStyle = color; g.fill();
        g.lineWidth = 1.2; g.strokeStyle = HALO; g.stroke();
        continue;
      }
      shown++; m.shown = R;
      this._box(x - R - 1, y - R - 1, x + R + 1, y + R + 1);
      g.beginPath(); g.arc(x, y, R, 0, 7);
      g.fillStyle = m.phase >= 4 ? 'rgba(12, 19, 30, 0.8)' : 'rgba(8, 13, 22, 0.93)'; g.fill();
      if (m.phase >= 1 && m.phase < 4) { g.globalAlpha = m.alpha * 0.42; g.fillStyle = color; g.fill(); g.globalAlpha = m.alpha; }
      g.lineWidth = m.selected ? 2.4 : 1.7; g.strokeStyle = m.selected ? '#ffb454' : color;
      if (m.phase === 0) g.setLineDash([3, 2.4]);
      g.stroke();
      if (m.phase === 0) g.setLineDash([]);
      const im = this._icon(m.icon), s = R * 1.3;
      if (im) g.drawImage(im, x - s / 2, y - s / 2, s, s);
    }
    // names of the few most important events
    let n = 0;
    for (const m of o.markers) {
      if (m.shown < 6 || (!m.selected && ((m.sev < 0.22 && m.type !== 'tropical_cyclone') || m.phase >= 4))) continue;
      if (++n > (small ? 5 : 12)) break;
      const base = m.name || (hu ? m.label.hu : m.label.en), text = m.detail && !base.includes(m.detail) ? `${base} · ${m.detail}` : base;
      const font = `600 ${m.selected ? 14 : 13}px ${DISPLAY}`, w = this._width(font, text), x = m.sx + m.shown + 5, y = m.sy;
      if (!m.selected && this._hit(x, y - 8, x + w, y + 8)) continue;
      this._box(x - 2, y - 9, x + w + 3, y + 9);
      this._text(font, text, x, y, m.selected ? '#ffd9a3' : '#f2f6fb', m.alpha, 3.4);
    }
  }

  _countries(o, rig, hu, small) {
    const strong = o.mapMode, fadeNear = smoothstep(160, 420, rig.alt);
    if (fadeNear <= 0) return;
    const P = this.countryPos, cs = this.world.countries;
    let n = 0;
    for (const i of this.countryOrder) {
      const c = cs[i], size = Math.sqrt(c.areaKm2 || 0) / rig.kmPerPx;
      if (size < 26 || n > (small ? 16 : 44)) break;
      if (!rig.project(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])) continue;
      const x = rig.sx, y = rig.sy;
      if (x < 0 || y < 0 || x > this.w || y > this.h || this._limb(P, i * 3, rig, 0.2)) continue;
      const text = (hu ? c.nameHu || c.name : c.name).toLocaleUpperCase(hu ? 'hu' : 'en');
      const px = Math.round(clamp(size / 14, 10.5, 17)), font = `600 ${px}px ${DISPLAY}`;
      const w = this._width(font, text) + text.length * 1.2;
      if (w > size * 1.7 || this._hit(x - w / 2, y - px * 0.6, x + w / 2, y + px * 0.6)) continue;
      this._box(x - w / 2 - 3, y - px * 0.7, x + w / 2 + 3, y + px * 0.7);
      if ('letterSpacing' in this.g) this.g.letterSpacing = '1.2px';
      this._text(font, text, x - w / 2, y, strong ? '#cfdcec' : '#dfe8f3', (strong ? 0.88 : 0.86) * fadeNear, 2.6);
      if ('letterSpacing' in this.g) this.g.letterSpacing = '0px';
      n++;
    }
  }

  /** Whether a point sits in the strongly foreshortened outer edge of the disc. */
  _limb(P, o, rig, share) {
    const O = rig.O;
    return rig.alt > 1500 && P[o] * O[0] + P[o + 1] * O[1] + P[o + 2] * O[2] < 1 + (Math.hypot(O[0], O[1], O[2]) - 1) * share;
  }

  _city(i, rig, hu, selected, small) {
    const P = this.cityPos, c = this.world.cities[i];
    if (!c || (!selected && i === this._selCity) || !rig.project(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])) return;
    const x = rig.sx, y = rig.sy;
    if (x < 4 || y < 4 || x > this.w - 4 || y > this.h - 4) return;
    const text = hu ? c.nameHu || c.name : c.name;
    const px = selected ? 14 : c.pop > 5e6 ? 13 : c.pop > 1e6 ? 12 : 11, font = `${selected || c.capital ? 600 : 500} ${px}px ${BODY}`;
    const w = this._width(font, text), off = 7;
    let lx = x + off;
    const pad = small ? 5 : 3;
    if (!selected) {
      if (this._hit(lx - 1, y - px * 0.6 - pad, lx + w + pad, y + px * 0.6 + pad)) {
        lx = x - off - w;
        if (this._hit(lx - pad, y - px * 0.6 - pad, lx + w + 1, y + px * 0.6 + pad)) return;
      }
      // keep the far limb free of squeezed text
      if (this._limb(P, i * 3, rig, 0.14)) return;
    }
    this._box(lx - 2, y - px * 0.65, lx + w + 2, y + px * 0.65);
    this._box(x - 4, y - 4, x + 4, y + 4);
    this._text(font, text, lx, y, selected ? '#ffd9a3' : '#eef4fb', selected ? 1 : 0.95, 3);
    this.drawnCities++;
  }

  _reticle(r, rig, hu) {
    const p = toXyz(r.lat, r.lon);
    if (!rig.project(p[0], p[1], p[2])) return;
    const x = clamp(rig.sx + 16, 6, this.w - 150), y = clamp(rig.sy + 20, 70, this.h - 90), font = `500 11px ${MONO}`;
    const ns = r.lat >= 0 ? (hu ? 'É' : 'N') : (hu ? 'D' : 'S'), ew = r.lon >= 0 ? (hu ? 'K' : 'E') : (hu ? 'Ny' : 'W');
    const f = (v, d) => { const s = v.toFixed(d); return hu ? s.replace('.', ',') : s; };
    const g = this.g, two = r.radiusKm > 0;
    g.globalAlpha = 0.86; g.fillStyle = '#0c131e'; g.fillRect(x - 7, y - 11, 138, two ? 37 : 22);
    this._text(font, `${f(Math.abs(r.lat), 1)}° ${ns}  ${f(Math.abs(r.lon), 1)}° ${ew}`, x, y, '#ffd9a3', 1);
    if (r.radiusKm > 0) this._text(font, `r = ${f(r.radiusKm, r.radiusKm < 10 ? 1 : 0)} km`, x, y + 15, '#ffd9a3', 1);
  }
}
