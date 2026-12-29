// Event visuals, all derived from the event records of the simulation: footprint discs at
// the true radius, tracks and forecast cones, threat links, causal-chain links, and the
// marker list the 2D overlay draws and picking uses.

import * as THREE from 'three';
import { CAP_VS, CAP_FS } from './shaders.js';
import { EVENT_TYPES, CATEGORIES } from '../../../sim/core/event-types.js';
import { hex, toXyz, clamp, R_KM, distKm, bearing, destination } from './mathx.js';

const PHASE = { forecast: 0, onset: 1, peak: 2, decay: 3, recovery: 4, ended: 5 };
const STYLE = {
  tropical_cyclone: 1, tsunami: 2, earthquake: 3, heatwave: 4, cold_wave: 4, blizzard: 4, drought: 4, thunderstorm: 4, flood: 4,
  wildfire: 5, volcanic_eruption: 6, blackout: 7, comms_outage: 7, epidemic: 8, meteor_impact: 9, water_crisis: 4, supply_chain_disruption: 4,
};
const AREA_COLOR = { heatwave: '#f0863c', cold_wave: '#9bd4ff', drought: '#d9a856', blizzard: '#dcebfa', flood: '#4a9af0' };
const ENDED_TICKS = 240;          // a finished event stays visible, fading, for ten simulated days
const MAX_EVENTS = 160, MAX_THREAT_ARCS = 60;
const FALLBACK = [0.6, 0.7, 0.8];
const RGB = Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, hex(v.color)]));
const AREA_RGB = Object.fromEntries(Object.entries(AREA_COLOR).map(([k, v]) => [k, hex(v)]));
const AMBER = [1, 0.706, 0.33];

export const STYLE_RETICLE = 10, STYLE_URBAN = 11, STYLE_SELECT = 12;

/** Instanced discs on the sphere. */
export class CapBatch {
  constructor(shared, capacity, order, textures) {
    this.cap = capacity; this.n = 0;
    this.data = new Float32Array(capacity * 15);
    const SEG = 48, RINGS = [0.06, 0.18, 0.34, 0.52, 0.7, 0.85, 1];
    const pos = [0, 0, 0], idx = [];
    for (const r of RINGS) for (let s = 0; s < SEG; s++) pos.push(r, (s / SEG) * Math.PI * 2, 0);
    for (let s = 0; s < SEG; s++) idx.push(0, 1 + s, 1 + ((s + 1) % SEG));
    for (let k = 0; k + 1 < RINGS.length; k++) for (let s = 0; s < SEG; s++) {
      const a = 1 + k * SEG + s, b = 1 + k * SEG + ((s + 1) % SEG);
      idx.push(a, a + SEG, b + SEG, a, b + SEG, b);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, 15, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aCenter', new THREE.InterleavedBufferAttribute(this.buf, 3, 0));
    g.setAttribute('aColor', new THREE.InterleavedBufferAttribute(this.buf, 4, 3));
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.buf, 4, 7));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(this.buf, 4, 11));
    g.instanceCount = 0;
    this.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: CAP_VS, fragmentShader: CAP_FS, uniforms: { ...shared, ...textures },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }
  clear() { this.n = 0; }
  add(x, y, z, rgb, alpha, radiusKm, style, sev, phase, spin = 0, minPx = 0, seed = 0, extra = 0) {
    if (this.n >= this.cap) return;
    const d = this.data, o = this.n++ * 15;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = rgb[0]; d[o + 4] = rgb[1]; d[o + 5] = rgb[2]; d[o + 6] = alpha;
    d[o + 7] = Math.min(3.0 / 1.3, radiusKm / R_KM); d[o + 8] = style; d[o + 9] = sev; d[o + 10] = phase;
    d[o + 11] = spin; d[o + 12] = minPx; d[o + 13] = seed; d[o + 14] = extra;
  }
  commit() {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * 15);
    this.buf.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}

/** Accepts the point formats the modules use: {lat, lon}, [lat, lon], [tick, lat, lon], or a flat list. */
export function readTrack(raw) {
  if (!raw || !raw.length) return null;
  const ok = (p) => Number.isFinite(p.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lon) && Math.abs(p.lon) <= 360;
  let pts;
  if (typeof raw[0] === 'number') {
    pts = [];
    for (let i = 0; i + 1 < raw.length; i += 2) pts.push({ lat: raw[i], lon: raw[i + 1] });
  } else if (typeof raw[0] === 'object' && raw[0] && 'length' in raw[0]) {
    let tf = raw[0].length >= 3;
    for (let i = 0; tf && i < raw.length; i++) tf = Number.isInteger(raw[i][0]) && (i === 0 || raw[i][0] >= raw[i - 1][0]) && Math.abs(raw[i][1]) <= 90;
    pts = Array.from(raw, (p) => (tf ? { lat: p[1], lon: p[2], r: p[4] } : { lat: p[0], lon: p[1] }));
  } else pts = Array.from(raw, (p) => (p ? { lat: p.lat, lon: p.lon ?? p.lng, r: p.radiusKm ?? p.errKm } : {}));
  pts = pts.filter(ok);
  return pts.length > 1 ? pts : null;
}

export class EventVisuals {
  constructor(world, caps, lines) {
    this.world = world; this.caps = caps; this.lines = lines;
    this.markers = [];               // { id, type, icon, color, x, y, z, lat, lon, sev, phase, alpha, name, selected, radiusKm }
    this.history = new Map();        // event id → [{ tick, lat, lon }] observed positions of moving storms
    this.lively = false;             // something animated is on screen
    this.auroraLat = 0; this.auroraK = 0;
  }

  reset() { this.history.clear(); this.markers.length = 0; }

  /** Rebuilds everything from the event store. o: { selection, rig, sun, show, links } */
  rebuild(sim, o) {
    const caps = this.caps, lines = this.lines;
    this.markers.length = 0;
    this.lively = false; this.auroraK = 0;
    this._threatArcs = 0;
    const store = sim && sim.events;
    if (!store || !store.active || !o.show) return;
    const tick = sim.tick, sel = o.selection, selEv = sel && sel.kind === 'event' ? store.get(sel.id) : null;
    const selRoot = selEv ? selEv.rootId : -2;
    let list = store.active;
    if (list.length > MAX_EVENTS) {
      list = list.slice().sort((a, b) => (b.rootId === selRoot) - (a.rootId === selRoot) || b.severity - a.severity || a.id - b.id).slice(0, MAX_EVENTS);
    }
    for (const ev of list) this._event(sim, ev, 1, selEv, selRoot, o);
    const arch = store.archive || [];
    for (let i = arch.length - 1, k = 0; i >= 0 && k < 50; i--, k++) {
      const ev = arch[i];
      if (!ev) continue;
      const age = tick - ev.endTick;
      if (age > ENDED_TICKS && ev !== selEv) break;
      if (age >= 0 && age <= ENDED_TICKS && ev.severity >= 0.02) this._event(sim, ev, 1 - age / ENDED_TICKS, selEv, selRoot, o);
    }
    if (selEv && !this.markers.some((m) => m.id === selEv.id)) this._event(sim, selEv, 0.5, selEv, selRoot, o);
    if (this.history.size > 60) for (const id of this.history.keys()) { const e = store.get(id); if (!e || e.endTick >= 0) this.history.delete(id); }
    this.markers.sort((a, b) => b.selected - a.selected || b.weight - a.weight || a.id - b.id);
    void lines; void caps;
  }

  _event(sim, ev, alpha, selEv, selRoot, o) {
    const info = EVENT_TYPES[ev.type];
    if (!info) return;
    const ph = PHASE[ev.phase] ?? 1, col = RGB[ev.category] || FALLBACK, params = ev.params || {};
    let lat = ev.lat, lon = ev.lon;
    if (info.global) {
      if (ev.type === 'geomagnetic_storm' && ph > 0 && ph < 4) {
        const k = clamp(((sim.globals && sim.globals.kp) || params.kp || 5) - 3, 0, 6) / 6;
        if (k > this.auroraK) { this.auroraK = k; this.auroraLat = Number.isFinite(params.auroraLat) ? params.auroraLat : 68 - 22 * k; }
        this.lively = true;
      }
      if (ev.type !== 'solar_storm') return;       // no place on the map
      lat = o.sun.lat; lon = o.sun.lon;            // the Sun is overhead there
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const p = toXyz(lat, lon), selected = selEv === ev, inChain = ev.rootId === selRoot;
    const sev = clamp(ev.severity || 0, 0, 1), r = Math.max(0, ev.radiusKm || 0);
    const style = STYLE[ev.type] ?? 0;
    const dim = selEv && !inChain ? 0.6 : 1;
    const minPx = style === 1 ? 15 : 13;
    if (!info.global && !(style === 4 && ph >= 4 && !selected)) {
      const spin = style === 1 ? (lat >= 0 ? 1 : -1) : 0;
      const extra = style === 9 ? clamp((params.craterKm || 1) / Math.max(1, r), 0.05, 0.5) : style === 6 ? clamp(8 / Math.max(1, r), 0.01, 0.16) : 0;
      this.caps.add(p[0], p[1], p[2], AREA_RGB[ev.type] || col, alpha * dim, r, style, sev, ph, spin, minPx, (ev.id * 0.618) % 1, extra);
    }
    if (ph < 4) this.lively = true;
    this.markers.push({
      id: ev.id, type: ev.type, icon: info.icon, category: ev.category, label: info.label, name: ev.name || params.name || params.volcanoName || '',
      x: p[0], y: p[1], z: p[2], lat, lon, sev, phase: ph, alpha: alpha * (ph === 4 ? 0.6 : 1) * dim, selected, radiusKm: r,
      weight: sev + (inChain ? 1 : 0) - (ph >= 4 ? 0.3 : 0), sx: 0, sy: 0, shown: 0,
      detail: ev.type === 'earthquake' && params.magnitude ? `M ${params.magnitude.toFixed(1)}` : ev.type === 'tropical_cyclone' && params.category !== undefined ? `C${Math.round(params.category)}`
        : ev.type === 'volcanic_eruption' && params.vei ? `VEI ${Math.round(params.vei)}` : '',
    });
    if (!o.links || info.global || ph === 5) return;

    if (ev.type === 'tropical_cyclone') this._cyclone(sim, ev, p, col, ph, dim, o);
    if (ev.type === 'volcanic_eruption' && ph > 0 && ph < 4 && params.plumeKm > 0 && o.rig.alt < 4000) {
      const top = 1 + params.plumeKm / R_KM;       // true height: visible when the camera leans over
      this.lines.seg(p[0], p[1], p[2], p[0] * top, p[1] * top, p[2] * top, 0.72, 0.66, 0.64, 0.7, 6);
    }
    // places under threat
    const th = ev.threats;
    if (th && th.length && ph < 4 && (selected || sev >= 0.2 || ph === 0)) {
      const lim = selected ? 40 : 8;
      for (let i = 0, k = 0; i < th.length && k < lim && this._threatArcs < MAX_THREAT_ARCS; i++) {
        const c = this.world.cities[th[i].city];
        if (!c || !(th[i].level > 0.04)) continue;
        const q = toXyz(c.lat, c.lon), lv = clamp(th[i].level, 0, 1);
        const px = (distKm(lat, lon, c.lat, c.lon) / o.rig.kmPerPx);
        if (px < 14) continue;
        this.lines.arc(p, q, [1, 0.62 - 0.35 * lv, 0.36, (0.35 + 0.5 * lv) * dim], 1.1 + lv, { dashes: clamp(Math.round(px / 9), 3, 90), flow: 0.8 });
        k++; this._threatArcs++;
      }
    }
    // causal chain
    if (ev.causeId >= 0 && (inChain || sev >= 0.08)) {
      const pa = sim.events.get(ev.causeId);
      if (pa && !EVENT_TYPES[pa.type]?.global && (inChain || pa.endTick < 0)) {
        const px = distKm(lat, lon, pa.lat, pa.lon) / o.rig.kmPerPx;
        if (px > 16) this.lines.arc(toXyz(pa.lat, pa.lon), p, inChain ? [...AMBER, 0.95] : [0.8, 0.87, 0.96, 0.32], inChain ? 2 : 1.2, { lift: 0.05, dashes: inChain ? clamp(Math.round(px / 16), 2, 50) : 0, flow: 1, fadeStart: 0.35 });
      }
    }
  }

  _cyclone(sim, ev, p, col, ph, dim, o) {
    let track = readTrack(ev.data && (ev.data.track || ev.data.path));
    let h = this.history.get(ev.id);
    if (!h) this.history.set(ev.id, (h = []));
    const last = h[h.length - 1];
    if (last && last.tick > sim.tick) h.length = 0;
    if (!last || distKm(last.lat, last.lon, ev.lat, ev.lon) > 15) { h.push({ tick: sim.tick, lat: ev.lat, lon: ev.lon }); if (h.length > 200) h.shift(); }
    if (!track) track = h;
    let a = null;
    for (const q of track) {
      const b = toXyz(q.lat, q.lon);
      if (a) this.lines.arc(a, b, [0.85, 0.94, 1, 0.75 * dim], 1.8);
      a = b;
    }
    if (a) this.lines.arc(a, p, [0.85, 0.94, 1, 0.75 * dim], 1.8);
    if (ph > 2) return;
    // forecast: the module's own forecast track if it publishes one, otherwise straight on along the heading
    const pub = ev.data && (ev.data.forecast || ev.data.forecastTrack);
    let fc = readTrack(pub);
    if (!fc && pub) return;                                   // the module itself expects no further track
    if (fc) { fc = fc.filter((q, i) => i > 0 || distKm(q.lat, q.lon, ev.lat, ev.lon) > 15); if (!fc.length) return; }
    else {
      let brg = ev.params && Number.isFinite(ev.params.headingDeg) ? ev.params.headingDeg : null, kmh = 18;
      const n = track.length;
      if (h.length > 1) {
        const f = h[Math.max(0, h.length - 6)], l = h[h.length - 1], d = distKm(f.lat, f.lon, l.lat, l.lon);
        if (d > 20) { brg = bearing(f.lat, f.lon, l.lat, l.lon); kmh = clamp(d / Math.max(1, l.tick - f.tick), 5, 60); }
      } else if (n > 1) brg = bearing(track[n - 2].lat, track[n - 2].lon, track[n - 1].lat, track[n - 1].lon);
      if (brg === null) return;
      fc = [];
      for (let i = 1; i <= 6; i++) fc.push(destination(ev.lat, ev.lon, brg, kmh * 10 * i));
    }
    const pts = [{ lat: ev.lat, lon: ev.lon }, ...fc];
    let along = 0, L = null, R = null, prev = null;
    const err = pts.map((c, i) => {                            // typical growth of track error with lead distance
      if (i) along += distKm(pts[i - 1].lat, pts[i - 1].lon, c.lat, c.lon);
      return c.r > 0 ? c.r : 25 + along * 0.22;
    });
    // edge points inside another position's circle would fold the outline over itself at bends
    const inside = (q, i) => pts.some((c, k) => k !== i && distKm(c.lat, c.lon, q.lat, q.lon) < err[k] * 0.98);
    for (let i = 0; i < pts.length; i++) {
      const c = pts[i], n = pts[Math.min(pts.length - 1, i + 1)], b0 = i + 1 < pts.length ? bearing(c.lat, c.lon, n.lat, n.lon) : bearing(pts[i - 1].lat, pts[i - 1].lon, c.lat, c.lon);
      const e = err[i], last = i === pts.length - 1;
      const x = toXyz(c.lat, c.lon), dl = destination(c.lat, c.lon, b0 - 90, e), dr = destination(c.lat, c.lon, b0 + 90, e);
      const l = L && !last && inside(dl, i) ? L : toXyz(dl.lat, dl.lon), r = R && !last && inside(dr, i) ? R : toXyz(dr.lat, dr.lon);
      if (prev) {
        const px = distKm(pts[i - 1].lat, pts[i - 1].lon, c.lat, c.lon) / o.rig.kmPerPx;
        this.lines.arc(prev, x, [1, 1, 1, 0.8 * dim], 1.5, { dashes: Math.max(1, Math.round(px / 9)) });
        if (l !== L) this.lines.arc(L, l, [...col, 0.7 * dim], 1.3);
        if (r !== R) this.lines.arc(R, r, [...col, 0.7 * dim], 1.3);
      }
      prev = x; L = l; R = r;
      if (last) {
        let q = l;
        for (let k = 1; k <= 8; k++) { const d = destination(c.lat, c.lon, b0 - 90 + k * 22.5, e), y = toXyz(d.lat, d.lon); this.lines.arc(q, y, [...col, 0.7 * dim], 1.3); q = y; }
      }
    }
  }
}

/** Urban-area radius in km from population (built-up area grows a little slower than population). */
export const urbanRadiusKm = (pop) => clamp(0.012 * Math.pow(Math.max(pop, 1), 0.47), 2.5, 40);
