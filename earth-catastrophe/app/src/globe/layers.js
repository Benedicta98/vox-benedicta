// Map layers: definitions, colour scales, legends, and the small data textures rebuilt from
// live simulation state (1° field image, country palette, surface and air state).

import { hex, clamp, DEG, R_KM } from './mathx.js';

const L = (hu, en) => ({ hu, en });

/** Data layers of the globe. `variants` are the optional sub-views of a layer (setVariant). */
export const GLOBE_LAYERS = [
  { id: 'natural', label: L('Természetes', 'Natural') },
  { id: 'political', label: L('Politikai', 'Political') },
  { id: 'weather', label: L('Időjárás', 'Weather'), variants: [
    { id: 'temp', label: L('Hőmérséklet', 'Temperature') }, { id: 'anom', label: L('Hőmérsékleti eltérés', 'Temperature anomaly') },
    { id: 'precip', label: L('Csapadék', 'Precipitation') }, { id: 'wind', label: L('Szél', 'Wind') }] },
  { id: 'geology', label: L('Geológia', 'Geology'), variants: [
    { id: 'shake', label: L('Rengésintenzitás', 'Ground shaking') }, { id: 'ash', label: L('Lerakódott hamu', 'Ash deposits') }] },
  { id: 'epidemic', label: L('Járvány', 'Epidemic') },
  { id: 'population', label: L('Népsűrűség', 'Population') },
  { id: 'infrastructure', label: L('Infrastruktúra', 'Infrastructure'), variants: [
    { id: 'power', label: L('Áramellátás', 'Power') }, { id: 'comms', label: L('Távközlés', 'Communications') },
    { id: 'water', label: L('Vízellátás', 'Water') }, { id: 'transport', label: L('Közlekedés', 'Transport') }] },
  { id: 'health', label: L('Egészségügy', 'Health care') },
  { id: 'economy', label: L('Gazdaság', 'Economy') },
  { id: 'hazard', label: L('Veszélyek', 'Hazards'), variants: [
    { id: 'all', label: L('Összes', 'All') }, { id: 'flood', label: L('Árvíz', 'Flood') }, { id: 'fire', label: L('Tűz', 'Fire') },
    { id: 'smoke', label: L('Füst', 'Smoke') }, { id: 'ashAir', label: L('Vulkáni hamu', 'Airborne ash') }, { id: 'contam', label: L('Szennyezés', 'Contamination') }] },
];

/** Colour scale: stops [[value, '#rrggbb', alpha?], …]; `f` maps values to an even axis before interpolation. */
class Ramp {
  constructor(stops, f = (x) => x) {
    this.stops = stops; this.f = f;
    this.lo = f(stops[0][0]); this.hi = f(stops[stops.length - 1][0]);
    this.lut = new Uint8Array(1024);          // premultiplied RGBA × 256
    this.flat = new Uint8Array(1024);         // straight RGBA × 256
    const xs = stops.map((s) => (f(s[0]) - this.lo) / (this.hi - this.lo));
    const cs = stops.map((s) => [...hex(s[1]), s[2] ?? 1]);
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let k = 0;
      while (k < xs.length - 2 && t > xs[k + 1]) k++;
      const u = clamp((t - xs[k]) / (xs[k + 1] - xs[k] || 1), 0, 1);
      const a = cs[k][3] + (cs[k + 1][3] - cs[k][3]) * u;
      for (let c = 0; c < 3; c++) {
        const v = cs[k][c] + (cs[k + 1][c] - cs[k][c]) * u;
        this.lut[i * 4 + c] = Math.round(v * a * 255); this.flat[i * 4 + c] = Math.round(v * 255);
      }
      this.lut[i * 4 + 3] = this.flat[i * 4 + 3] = Math.round(a * 255);
    }
    this.k = 255 / (this.hi - this.lo);
  }
  index(v) {
    const x = (this.f(v) - this.lo) * this.k;
    return x <= 0 || x !== x ? 0 : x >= 255 ? 1020 : (x | 0) << 2;
  }
  legend(fmt = String) { return this.stops.map(([value, color, a = 1]) => ({ value, color, label: fmt(value), opacity: a })); }
}

const log1 = (k) => (x) => Math.log(1 + Math.max(0, x) / k);
const pct = (v) => `${Math.round(v * 100)}%`;

const RAMPS = {
  temp: new Ramp([[-40, '#5b3a8c', 0.8], [-20, '#3f62c4', 0.8], [-5, '#58a8dc', 0.75], [5, '#8fd3cf', 0.7], [15, '#d7e3a0', 0.7], [25, '#f2b950', 0.76], [35, '#e0603a', 0.82], [45, '#99173f', 0.88]]),
  anom: new Ramp([[-12, '#2f55c8', 0.9], [-6, '#4f9ade', 0.75], [-2, '#8cc6e8', 0.35], [0, '#c8d2dc', 0.05], [2, '#f4cf86', 0.35], [6, '#ee7d3c', 0.75], [12, '#b3173c', 0.9]]),
  precip: new Ramp([[0, '#2b6ea8', 0], [1, '#2f86c8', 0.28], [5, '#37b3d8', 0.55], [20, '#5fe0c0', 0.72], [50, '#c58cf2', 0.85], [150, '#ff5fa2', 0.95]], log1(1.5)),
  wind: new Ramp([[0, '#1f4a70', 0.1], [5, '#2f7ea8', 0.42], [10, '#4fc0a8', 0.58], [18, '#e6d46a', 0.7], [28, '#ef7e3a', 0.8], [45, '#d12a5a', 0.9]]),
  shake: new Ramp([[2, '#9fc6e8', 0], [4, '#7fd0c8', 0.5], [5, '#a8dc78', 0.65], [6, '#f0dc50', 0.75], [7, '#f5a03a', 0.82], [8, '#ea5a30', 0.88], [10, '#a01024', 0.95]]),
  ash: new Ramp([[0, '#8c7f86', 0], [1, '#a3949a', 0.35], [10, '#c7b2ae', 0.65], [100, '#e8d8cc', 0.85], [1000, '#fff6ec', 0.95]], log1(0.6)),
  popd: new Ramp([[0.1, '#3a2a5c', 0], [1, '#4b3a86', 0.35], [10, '#7a4aa8', 0.6], [50, '#c4569a', 0.75], [200, '#f2806a', 0.85], [1000, '#ffc86a', 0.92], [5000, '#fff6c8', 0.97]], (x) => Math.log(Math.max(x, 1e-3))),
  prev: new Ramp([[0, '#24405a', 0.25], [1e-6, '#2f6a78', 0.6], [1e-5, '#3f9a80', 0.7], [1e-4, '#9cc25a', 0.78], [1e-3, '#f0b440', 0.84], [1e-2, '#ea5f3a', 0.9], [1e-1, '#a3123f', 0.95]], (x) => Math.log10(Math.max(x, 1e-7))),
  service: new Ramp([[0, '#b3173c', 0.9], [0.25, '#e4553a', 0.86], [0.5, '#f0a044', 0.8], [0.75, '#e3d678', 0.66], [0.95, '#5aa88c', 0.5], [1, '#33766c', 0.42]]),
  load: new Ramp([[0, '#2c6e68', 0.4], [0.5, '#4f9e86', 0.5], [0.8, '#d8d272', 0.68], [1, '#f2a03f', 0.82], [1.5, '#e4503a', 0.9], [3, '#99123f', 0.95]], (x) => Math.log(0.35 + x)),
  gdp: new Ramp([[0.5, '#99123f', 0.95], [0.7, '#e4503a', 0.88], [0.85, '#f0a044', 0.8], [0.95, '#e0d684', 0.66], [1, '#4d8f98', 0.45], [1.05, '#5cc0b0', 0.6]]),
  flood: new Ramp([[0, '#2c62c0', 0], [0.1, '#3a78d8', 0.45], [0.5, '#4a9af0', 0.75], [2, '#6cc8ff', 0.88], [6, '#d0f0ff', 0.96]], log1(0.15)),
  fire: new Ramp([[0, '#a0280c', 0], [0.002, '#c83a10', 0.5], [0.02, '#f0641a', 0.8], [0.1, '#ffa030', 0.92], [0.5, '#ffe89a', 1]], log1(0.004)),
  smoke: new Ramp([[0, '#8a6c52', 0], [0.1, '#9c7e62', 0.35], [0.4, '#b89a7c', 0.62], [1, '#dcc6ac', 0.85]]),
  ashAir: new Ramp([[0, '#7c6a94', 0], [0.05, '#8a78a4', 0.35], [0.2, '#a892c0', 0.65], [0.5, '#cbb8dc', 0.82], [1, '#f0e6fa', 0.94]]),
  contam: new Ramp([[0, '#3f9c2a', 0], [0.05, '#52b434', 0.45], [0.3, '#8ede3c', 0.75], [1, '#e4ff70', 0.95]]),
};

const POLITICAL = ['#4c7fa6', '#8a6fae', '#5b9a7c', '#b0895a', '#a86478', '#6f86b8', '#8c9a56', '#4f9aa0'];
const PLATE_LEGEND = [
  { value: 'subduction', color: '#ff6a4d', label: L('Alábukás', 'Subduction') },
  { value: 'collision', color: '#ffb454', label: L('Ütközés', 'Collision') },
  { value: 'ridge', color: '#6cc4ff', label: L('Hátság, hasadék', 'Ridge, rift') },
  { value: 'transform', color: '#a6e06a', label: L('Transzform vető', 'Transform fault') },
  { value: 'volcano', color: '#ff8a5c', label: L('Vulkán', 'Volcano') },
];
/** Boundary type → colour (see docs/WORLD_DATA.md boundaryType). */
export const BOUNDARY_COLORS = { 0: '#8fa3bd', 1: '#ff6a4d', 2: '#ffb454', 3: '#6cc4ff', 4: '#a6e06a' };

/** Legend of a layer, or null for layers without a scale. */
export function legendFor(layer, variant) {
  const mk = (title, unit, stops) => ({ title, unit, stops });
  switch (layer) {
    case 'weather':
      if (variant === 'anom') return mk(L('Eltérés az évszakos átlagtól', 'Anomaly from the seasonal normal'), '°C', RAMPS.anom.legend((v) => (v > 0 ? `+${v}` : String(v)).replace('-', '−')));
      if (variant === 'precip') return mk(L('Csapadék', 'Precipitation'), 'mm/d', RAMPS.precip.legend());
      if (variant === 'wind') return mk(L('Szélsebesség', 'Wind speed'), 'm/s', RAMPS.wind.legend());
      return mk(L('Hőmérséklet (napi közép)', 'Temperature (daily mean)'), '°C', RAMPS.temp.legend((v) => String(v).replace('-', '−')));
    case 'geology':
      return variant === 'ash' ? mk(L('Lerakódott vulkáni hamu', 'Deposited volcanic ash'), 'mm', RAMPS.ash.legend())
        : { ...mk(L('Rengésintenzitás', 'Ground shaking'), 'MMI', RAMPS.shake.legend()), categories: PLATE_LEGEND };
    case 'epidemic': return mk(L('Fertőzők aránya', 'Infectious share of the population'), '%', RAMPS.prev.legend((v) => (v === 0 ? '0' : String(+(v * 100).toPrecision(1)))));
    case 'population': return mk(L('Népsűrűség', 'Population density'), L('fő/km²', 'people/km²'), RAMPS.popd.legend());
    case 'infrastructure': return mk({
      power: L('Áramellátás szintje', 'Electricity service'), comms: L('Távközlés szintje', 'Communications service'),
      water: L('Vízellátás szintje', 'Water service'), transport: L('Közlekedés szintje', 'Transport service') }[variant] || L('Áramellátás szintje', 'Electricity service'), '%', RAMPS.service.legend((v) => String(Math.round(v * 100))));
    case 'health': return mk(L('Kórházi terheltség (szükséges / elérhető ágy)', 'Hospital load (beds needed / available)'), '%', RAMPS.load.legend((v) => String(Math.round(v * 100))));
    case 'economy': return mk(L('Kibocsátás a lehetségeshez képest', 'Output relative to potential'), '%', RAMPS.gdp.legend((v) => String(Math.round(v * 100))));
    case 'hazard': {
      const one = { flood: [L('Vízmélység', 'Water depth'), 'm'], fire: [L('Égő terület aránya', 'Share of area burning'), '%'], smoke: [L('Füstindex', 'Smoke index'), '0–1'],
        ashAir: [L('Levegőben lévő hamu indexe', 'Airborne ash index'), '0–1'], contam: [L('Szennyezettségi index', 'Contamination index'), '0–1'] }[variant];
      if (one) return mk(one[0], one[1], RAMPS[variant].legend(variant === 'fire' ? (v) => String(+(v * 100).toFixed(1)) : String));
      return mk(L('Aktív veszélyek', 'Active hazards'), '', [
        { value: 'flood', color: '#4a9af0', label: L('Árvíz', 'Flood') }, { value: 'fire', color: '#f0641a', label: L('Tűz', 'Fire') },
        { value: 'smoke', color: '#b89a7c', label: L('Füst', 'Smoke') }, { value: 'ashAir', color: '#a892c0', label: L('Vulkáni hamu', 'Volcanic ash') },
        { value: 'contam', color: '#8ede3c', label: L('Szennyezés', 'Contamination') }]);
    }
    default: return null;
  }
}

export const isServiceVariant = (v) => v === 'power' || v === 'comms' || v === 'water' || v === 'transport';
/** Service level 0..1 → [r, g, b] 0..255 at out. */
export function serviceColor(v, out) { const i = RAMPS.service.index(v), f = RAMPS.service.flat; out[0] = f[i]; out[1] = f[i + 1]; out[2] = f[i + 2]; return out; }

const FIELD_OF = { temp: 'temp', anom: 'tempAnom', precip: 'precip', shake: 'shake', ash: 'ash', flood: 'flood', fire: 'fire', smoke: 'smoke', ashAir: 'ashAir', contam: 'contam' };
const HAZARD_ORDER = ['smoke', 'ashAir', 'flood', 'contam', 'fire'];

export class DataTextures {
  constructor(world) {
    this.world = world;
    const g = world.grid;
    this.w = g.w; this.h = g.h; this.size = g.size;
    this.field = new Uint8Array(g.size * 4);
    this.surf = new Uint8Array(g.size * 4);      // snow, burned, flood, fire
    this.air = new Uint8Array(g.size * 4);       // smoke, airborne ash, power service, rain
    this.palette = new Uint8Array(256 * 2 * 4);  // row 0: country colour; row 1: npi hatch, selection
    for (let i = 0; i < g.size; i++) this.air[i * 4 + 2] = 255;
    this._buildPowerMap();
    this._colorCountries();
    this._area = new Float32Array(g.size);
    for (let r = 0; r < g.h; r++) {
      const a = 2 * Math.PI * R_KM * R_KM * (Math.sin((90 - r * g.cellDeg) * DEG) - Math.sin((90 - (r + 1) * g.cellDeg) * DEG)) / g.w;
      for (let c = 0; c < g.w; c++) this._area[r * g.w + c] = a;
    }
  }

  /** For each cell: the city whose power service lights it (nearest within ~4°, large ones reach further), else -1. */
  _buildPowerMap() {
    const { w, h, world } = this, best = new Float32Array(this.size).fill(1e9), id = new Int32Array(this.size).fill(-1);
    for (let i = 0; i < world.cities.length; i++) {
      const c = world.cities[i], reach = clamp(1 + Math.log10(Math.max(c.pop, 1e4) / 1e4), 1.2, 4.2);
      const cl = Math.max(0.2, Math.cos(c.lat * DEG)), k = w / 360;
      const r0 = Math.floor((90 - c.lat - reach) * k), r1 = Math.ceil((90 - c.lat + reach) * k), sp = Math.ceil(reach / cl * k), c0 = Math.floor((c.lon + 180) * k);
      for (let r = Math.max(0, r0); r <= Math.min(h - 1, r1); r++) for (let q = c0 - sp; q <= c0 + sp; q++) {
        const dy = 90 - (r + 0.5) / k - c.lat, dx = ((q + 0.5) / k - 180 - c.lon) * cl, d = Math.hypot(dx, dy);
        const cell = r * w + ((q % w) + w) % w;
        if (d <= reach && d / reach < best[cell]) { best[cell] = d / reach; id[cell] = i; }
      }
    }
    this.powerCity = id;
  }

  /** Greedy map colouring so that neighbours differ. */
  _colorCountries() {
    const cs = this.world.countries, n = cs.length;
    this.countryColor = new Uint8Array(n * 3);
    const pick = new Int8Array(n).fill(-1);
    const order = cs.map((_, i) => i).sort((a, b) => (cs[b].neighbors || []).length - (cs[a].neighbors || []).length || a - b);
    for (const i of order) {
      const used = new Set((cs[i].neighbors || []).map((k) => pick[k]));
      let k = i % POLITICAL.length;
      for (let t = 0; t < POLITICAL.length && used.has(k); t++) k = (k + 1) % POLITICAL.length;
      pick[i] = k;
      const c = hex(POLITICAL[k]);
      for (let j = 0; j < 3; j++) this.countryColor[i * 3 + j] = Math.round(c[j] * 255);
    }
  }

  /** Which data image the layer uses: 'field', 'palette' or neither. */
  static kind(layer, variant) {
    if (layer === 'weather' || layer === 'geology' || layer === 'population' || layer === 'hazard') return 'field';
    if (layer === 'political' || layer === 'epidemic' || layer === 'infrastructure' || layer === 'health' || layer === 'economy') return 'palette';
    return null;
  }

  bakeField(sim, layer, variant) {
    const out = this.field, n = this.size, F = sim && sim.fields;
    if (!F) { out.fill(0); return; }
    if (layer === 'population') { this._bakePopulation(sim); return; }
    if (layer === 'weather' && variant === 'wind') {
      const u = F.windU, v = F.windV, r = RAMPS.wind;
      if (!u || !v) { out.fill(0); return; }
      for (let i = 0; i < n; i++) this._put(i, r.lut, r.index(Math.sqrt(u[i] * u[i] + v[i] * v[i])));
      return;
    }
    if (layer === 'hazard' && !FIELD_OF[variant]) {
      out.fill(0);
      for (const name of HAZARD_ORDER) {
        const f = F[name], r = RAMPS[name];
        if (!f) continue;
        for (let i = 0; i < n; i++) {
          if (!(f[i] > 0)) continue;
          const k = r.index(f[i]), a = 1 - r.lut[k + 3] / 255, o = i * 4;
          for (let c = 0; c < 4; c++) out[o + c] = r.lut[k + c] + out[o + c] * a;
        }
      }
      return;
    }
    const f = F[FIELD_OF[variant]], r = RAMPS[variant];
    if (!f || !r) { out.fill(0); return; }
    const lut = r.lut;
    for (let i = 0; i < n; i++) this._put(i, lut, r.index(f[i]));
  }

  _put(i, lut, k) {
    const o = i * 4, out = this.field;
    out[o] = lut[k]; out[o + 1] = lut[k + 1]; out[o + 2] = lut[k + 2]; out[o + 3] = lut[k + 3];
  }

  _bakePopulation(sim) {
    const w = this.world, r = RAMPS.popd, n = this.size, lut = r.lut;
    const d = this._popCell || (this._popCell = new Float32Array(n));
    const rural = w.cellRuralPop, country = w.layers.country, cp = sim.countries && sim.countries.pop;
    for (let i = 0; i < n; i++) {
      const k = country[i];
      d[i] = rural[i] * (k >= 0 && cp && w.countries[k].pop > 0 ? cp[k] / w.countries[k].pop : 1);
    }
    const pop = sim.cities && sim.cities.pop;
    for (let c = 0; c < w.cities.length; c++) d[w.cityCell[c]] += pop ? pop[c] : w.cities[c].pop;
    for (let i = 0; i < n; i++) this._put(i, lut, d[i] > 0 ? r.index(d[i] / this._area[i]) : 0);
  }

  bakePalette(sim, layer, variant) {
    const p = this.palette, n = Math.min(254, this.world.countries.length), C = sim && sim.countries;
    p.fill(0, 0, 1024);
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      p[1024 + o] = layer === 'epidemic' && C && C.npi ? Math.round(clamp(C.npi[i], 0, 1) * 255) : 0;
      if (layer === 'political') {
        p[o] = this.countryColor[i * 3]; p[o + 1] = this.countryColor[i * 3 + 1]; p[o + 2] = this.countryColor[i * 3 + 2]; p[o + 3] = 158;
        continue;
      }
      if (!C) continue;
      let r, v;
      if (layer === 'epidemic') { r = RAMPS.prev; v = C.epiPrev[i]; }
      else if (layer === 'infrastructure') { r = RAMPS.service; v = (C[variant] || C.power)[i]; }
      else if (layer === 'health') { r = RAMPS.load; v = C.hospCap[i] > 0 ? C.hospLoad[i] / C.hospCap[i] : (C.hospLoad[i] > 0 ? 3 : 0); }
      else if (layer === 'economy') { r = RAMPS.gdp; v = C.gdpPot[i] > 0 ? C.gdp[i] / C.gdpPot[i] : 1; }
      else continue;
      const k = r.index(v);
      p[o] = r.flat[k]; p[o + 1] = r.flat[k + 1]; p[o + 2] = r.flat[k + 2]; p[o + 3] = r.flat[k + 3];
    }
  }

  select(countryId) {
    for (let i = 0; i < 256; i++) this.palette[1024 + i * 4 + 1] = i === countryId ? 255 : 0;
  }

  /** Surface and air state used by the natural view (snow, burnt land, water, fire, smoke, ash, lights, rain). */
  bakeState(sim) {
    const n = this.size, s = this.surf, a = this.air, F = sim && sim.fields;
    if (F) {
      const { snow, burned, flood, fire, smoke, ashAir, precip } = F;
      for (let i = 0, o = 0; i < n; i++, o += 4) {
        s[o] = snow && snow[i] > 0 ? 255 * (1 - 1 / (1 + snow[i] / 8)) : 0;
        s[o + 1] = burned && burned[i] > 0 ? 255 * Math.min(1, Math.sqrt(burned[i])) : 0;
        s[o + 2] = flood && flood[i] > 0.02 ? 255 * Math.min(1, Math.sqrt(flood[i] / 2.5)) : 0;
        s[o + 3] = fire && fire[i] > 1e-4 ? 255 * Math.min(1, Math.sqrt(fire[i]) * 2.2) : 0;
        a[o] = smoke ? 255 * clamp(smoke[i], 0, 1) : 0;
        a[o + 1] = ashAir ? 255 * clamp(ashAir[i], 0, 1) : 0;
        a[o + 3] = precip && precip[i] > 0 ? 255 * Math.min(1, precip[i] / 16) : 0;
      }
    } else { s.fill(0); for (let o = 0; o < n * 4; o += 4) a[o] = a[o + 1] = a[o + 3] = 0; }
    const cp = sim && sim.cities && sim.cities.power, kp = sim && sim.countries && sim.countries.power;
    const country = this.world.layers.country, map = this.powerCity;
    for (let i = 0, o = 2; i < n; i++, o += 4) {
      const c = map[i], k = country[i];
      const v = c >= 0 && cp ? cp[c] : k >= 0 && kp ? kp[k] : 1;
      a[o] = 255 * clamp(v, 0, 1);
    }
  }
}
export { pct };
