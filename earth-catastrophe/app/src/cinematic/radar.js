// Radar camera: a weather-radar style picture of the simulation fields around the place.
// The picture is the data — grid fields sampled over the radar's range — plus the position
// of cyclones and storms. A 2D overlay carries range rings, wind arrows, towns and events.

import * as THREE from 'three';
import { COMMON } from './shaders.js';
import { clamp, KM_PER_DEG, saturate } from './mathx.js';

const MAP_N = 192, DATA_N = 40, WIND_N = 9;

/** Products: which field, the value of the scale's upper end, and the scale's ticks. */
export const PRODUCTS = {
  precip: { field: 'precip', max: 60, unit: 'mm/h', ramp: 0, ticks: [1, 5, 20, 50], label: { hu: 'Csapadék', en: 'Precipitation' } },
  wind: { field: 'wind', max: 60, unit: 'm/s', ramp: 1, ticks: [10, 20, 33, 50], label: { hu: 'Szél', en: 'Wind' } },
  shake: { field: 'shake', max: 10, unit: 'MMI', ramp: 1, ticks: [4, 6, 8, 10], label: { hu: 'Rengés erőssége', en: 'Shaking' } },
  flood: { field: 'flood', max: 6, unit: 'm', ramp: 2, ticks: [0.5, 2, 4, 6], label: { hu: 'Elöntés', en: 'Flood depth' } },
  ash: { field: 'ashAir', max: 1, unit: '0–1', ramp: 3, ticks: [0.2, 0.5, 0.8], label: { hu: 'Vulkáni hamu', en: 'Volcanic ash' } },
  smoke: { field: 'smoke', max: 1, unit: '0–1', ramp: 3, ticks: [0.2, 0.5, 0.8], label: { hu: 'Füst', en: 'Smoke' } },
  temp: { field: 'temp', max: 50, min: -30, unit: '°C', ramp: 4, ticks: [-20, 0, 20, 40], label: { hu: 'Hőmérséklet', en: 'Temperature' } },
};
const RAMPS = [
  ['#0a2a3a', '#1f7fbf', '#27c46a', '#f0e04a', '#f0872f', '#e0322f', '#c04ad8'],
  ['#16304a', '#2d7fb0', '#4ec0a0', '#e8d85a', '#f08a3a', '#dc3440', '#a81f6a'],
  ['#0d2436', '#17507e', '#2277b8', '#3aa0e0', '#6cc4ff', '#b0e4ff', '#ffffff'],
  ['#1a1a1c', '#4a443c', '#7a6a50', '#a88a58', '#d0a45c', '#f0c070', '#ffe8b0'],
  ['#5a3aa8', '#3a6ad0', '#3ab0d8', '#58c878', '#e8d850', '#f08838', '#d82838'],
];
const srgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export function rampCss(p) { return RAMPS[PRODUCTS[p].ramp]; }

export function defaultProduct(type, s) {
  if (type === 'earthquake') return 'shake';
  if (type === 'volcanic_eruption') return 'ash';
  if (type === 'wildfire') return 'smoke';
  if (type === 'tsunami' || (type === 'flood' && s.flood > 0.05)) return 'flood';
  if (type === 'heatwave' || type === 'cold_wave') return 'temp';
  return 'precip';
}

const VERT = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = /* glsl */ `
${COMMON}
uniform sampler2D uMap;       // r elevation km, g signed coast km
uniform sampler2D uData;      // r product value, g wind m/s
uniform vec4 uView;           // half width km, half height km, range km, sweep angle
uniform vec2 uOff;
uniform vec4 uProd;           // precipitation product?, 1/max, min, -
uniform vec3 uRamp[7];
varying vec2 vP;
vec3 ramp(float v) {
  v = clamp(v, 0.0, 1.0) * 6.0;
  vec3 c = uRamp[0];
  for (int i = 0; i < 6; i++) c = mix(c, uRamp[i + 1], clamp(v - float(i), 0.0, 1.0));
  return c;
}
void main() {
  vec2 xz = vec2(vP.x * uView.x, -vP.y * uView.y) - uOff;     // the scope is centred in the free area of the screen
  float r = length(xz), R = uView.z;
  vec2 uv = xz / (2.0 * R * 1.15) + 0.5;
  vec4 m = texture2D(uMap, uv);
  float px = uView.x / 500.0;
  vec3 base = m.g > 0.0 ? vec3(0.036, 0.052, 0.058) + vec3(0.03, 0.034, 0.03) * clamp(m.r * 0.5, 0.0, 1.0) : vec3(0.012, 0.024, 0.04);
  float hill = texture2D(uMap, uv + vec2(0.004, 0.004)).r - m.r;
  base += clamp(hill * 0.06, -0.012, 0.02) * step(0.0, m.g);
  base = mix(base, vec3(0.3, 0.42, 0.46), (1.0 - smoothstep(0.0, px * 2.0 + 0.3, abs(m.g))) * 0.8 * (1.0 - uProd.w));
  float inside = 1.0 - smoothstep(R * 0.995, R, r);
  // beams and gates give the echo its grain
  float ang = atan(xz.y, xz.x);
  vec2 polar = vec2(floor(ang * 57.2958 * 1.5) / 85.944, floor(r / (R / 110.0)) * (R / 110.0));
  vec2 g = vec2(cos(polar.x), sin(polar.x)) * polar.y;
  vec2 q = mix(xz, g, 0.85);
  float v = texture2D(uData, q / (2.0 * R * 1.15) + 0.5).r;
  if (uProd.x > 0.5) {
    float tex = texture2D(uNoise, q * 0.0105).r * 0.6 + texture2D(uNoise, q * 0.043).g * 0.4;
    v *= smoothstep(0.3, 0.72, tex) * 1.7;
    vec2 cy = cycloneField(q);
    v = max(v, cy.y * (12.0 + 0.75 * uCyc2.w) * (0.5 + 0.8 * tex));
    if (uStorm.w > 0.0) {
      float ds = length(q - uStorm.xy) / uStorm.z;
      v = max(v, uStorm.w * 45.0 * smoothstep(0.42, 0.75, tex) * (1.0 - smoothstep(0.6, 1.05, ds)));
    }
  }
  float n = (v - uProd.z) * uProd.y;
  float show = uProd.x > 0.5 ? smoothstep(0.006, 0.02, n) : (uProd.z < 0.0 ? 0.75 : smoothstep(0.03, 0.09, n));
  n = uProd.x > 0.5 ? pow(clamp(n, 0.0, 1.0), 0.5) : n;
  float sw = mod(uView.w - ang, 6.28318) / 6.28318;             // 0 just swept
  float glow = 0.72 + 0.34 * exp(-sw * 5.0);
  vec3 c = mix(base, ramp(n) * 0.95 * glow, show * 0.86 * inside);
  c += vec3(0.16, 0.5, 0.42) * (exp(-sw * 26.0) * 0.22 + (1.0 - smoothstep(0.0, 0.004, sw)) * 0.25) * inside;
  c = mix(c * 0.42, c, inside);
  gl_FragColor = vec4(pow(c, vec3(0.86)), 1.0);
}`;

export class Radar {
  constructor(globals, noise) {
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.map = new THREE.DataTexture(new Uint16Array(MAP_N * MAP_N * 4), MAP_N, MAP_N, THREE.RGBAFormat, THREE.HalfFloatType);
    this.data = new THREE.DataTexture(new Uint16Array(DATA_N * DATA_N * 4), DATA_N, DATA_N, THREE.RGBAFormat, THREE.HalfFloatType);
    for (const t of [this.map, this.data]) { t.minFilter = t.magFilter = THREE.LinearFilter; }
    this.uniforms = {
      ...globals, uNoise: { value: noise }, uMap: { value: this.map }, uData: { value: this.data }, uView: { value: new THREE.Vector4(200, 200, 200, 0) },
      uProd: { value: new THREE.Vector4() }, uOff: { value: new THREE.Vector2() }, uRamp: { value: Array.from({ length: 7 }, () => new THREE.Vector3()) },
    };
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false });
    this.scene = new THREE.Scene();
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.range = 200;
    this.product = 'precip';
    this.wind = new Float32Array(WIND_N * WIND_N * 2);
    this._built = false;
  }

  setPlace(world, relief, place, probe, range) {
    this.lines = null;
    this.world = world; this.relief = relief; this.place = place; this.probe = probe;
    this.range = range;
    this._built = false;
  }

  /** Coast and border polylines ({ lines: [[lat, lon, …], …] }) for the overlay. */
  setLines(coast, borders) {
    const P = this.place, lim = this.range * 1.15, clip = (data) => {
      const out = [];
      for (const l of (data && data.lines) || []) {
        let run = null;
        for (let i = 0; i < l.length; i += 2) {
          const z = P.toZ(l[i]);
          const x = Math.abs(z) < lim ? P.toX(l[i + 1]) : 1e9;
          if (Math.abs(x) < lim) { if (!run) { run = []; out.push(run); } run.push(x, z); } else run = null;
        }
      }
      return out;
    };
    this.lines = { coast: clip(coast), borders: clip(borders) };
    this.uniforms.uProd.value.w = 1;
  }

  setProduct(p) { this.product = PRODUCTS[p] ? p : 'precip'; }

  _buildMap() {
    const P = this.place, W = 2 * this.range * 1.15, d = this.map.image.data, o = { elev: 0, coastKm: 0, rugM: 0 }, h = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < MAP_N; j++) for (let i = 0; i < MAP_N; i++) {
      const x = ((i + 0.5) / MAP_N - 0.5) * W, z = ((j + 0.5) / MAP_N - 0.5) * W;
      this.relief.sample(clamp(P.lat0 - z / KM_PER_DEG, -89.9, 89.9), P.lon0 + x / P.kmPerLon, o);
      const k = (j * MAP_N + i) * 4;
      d[k] = h(clamp(o.elev / 1000, -10, 9)); d[k + 1] = h(clamp(o.coastKm, -200, 200)); d[k + 3] = h(1);
    }
    this.map.needsUpdate = true;
    this._built = true;
  }

  /** Samples the product and the wind from the simulation (on every new tick). */
  refresh(sim) {
    if (!this._built) this._buildMap();
    const P = this.place, pr = PRODUCTS[this.product], F = sim.fields, W = 2 * this.range * 1.15, d = this.data.image.data, h = THREE.DataUtils.toHalfFloat;
    const at = (arr, x, z) => this.probe.field(arr, clamp(P.lat0 - z / KM_PER_DEG, -89.9, 89.9), P.lon0 + x / P.kmPerLon);
    const s = this.probe.s;
    const windAt = (x, z, out) => { out.u = at(F.windU, x, z); out.v = at(F.windV, x, z); this._cyclone(s, x, z, out); return out; };
    const w = this._w || (this._w = { u: 0, v: 0 });
    const q = this.probe.slots.earthquake.ev;
    for (let j = 0; j < DATA_N; j++) for (let i = 0; i < DATA_N; i++) {
      const x = ((i + 0.5) / DATA_N - 0.5) * W, z = ((j + 0.5) / DATA_N - 0.5) * W, k = (j * DATA_N + i) * 4;
      let v;
      if (pr.field === 'precip') v = Math.max(0, at(F.precip, x, z)) / 24;
      else if (pr.field === 'wind') { windAt(x, z, w); v = Math.hypot(w.u, w.v); } else v = at(F[pr.field], x, z);
      if (pr.field === 'shake' && q && q.phase !== 'recovery') {
        const sl = this.probe.slots.earthquake, m = q.params.magnitude ?? 6;
        v = Math.max(v, 1.5 * m - 0.5 - 3.2 * Math.log10(Math.hypot(x - sl.x, z - sl.z, q.params.depthKm ?? 15) + 12));
      }
      d[k] = h(v); d[k + 3] = h(1);
    }
    this.data.needsUpdate = true;
    for (let j = 0; j < WIND_N; j++) for (let i = 0; i < WIND_N; i++) {
      const x = ((i + 0.5) / WIND_N - 0.5) * 2 * this.range, z = ((j + 0.5) / WIND_N - 0.5) * 2 * this.range;
      windAt(x, z, w);
      this.wind[(j * WIND_N + i) * 2] = w.u; this.wind[(j * WIND_N + i) * 2 + 1] = w.v;
    }
    const u = this.uniforms;
    u.uProd.value.set(pr.field === 'precip' ? 1 : 0, 1 / (pr.max - (pr.min || 0)), pr.min || 0, this.lines && this.lines.coast.length ? 1 : 0);
    RAMPS[pr.ramp].forEach((c, i) => { u.uRamp.value[i].set(...srgb(c)); });
  }



  _cyclone(s, x, z, out) {
    if (!(s.cycActive > 0)) return;
    const dx = s.cycX - x, dz = s.cycZ - z, d = Math.hypot(dx, dz) || 1, rmw = s.cycEyeKm / 0.55;
    const v = (d < rmw ? s.cycWindMax * Math.pow(d / rmw, 1.4) : s.cycWindMax * Math.pow(rmw / d, 0.6)) * s.cycActive * (1 - saturate((d - s.cycRadius * 0.9) / (s.cycRadius * 0.6)));
    const ux = dx / d, uz = dz / d;
    out.u += (-uz * s.cycHemi * 0.9 + ux * 0.35) * v;
    out.v -= (ux * s.cycHemi * 0.9 + uz * 0.35) * v;
  }

  layout(w, h, top, bottom, left) {
    // the scope fills the free part of the screen
    const cw = w - left, ch = h - top - bottom, km = (2 * this.range * 1.06) / Math.max(80, Math.min(cw, ch));
    this.v = { w, h, km, cx: left + cw / 2, cy: top + ch / 2 };
    this.uniforms.uView.value.x = (km * w) / 2;
    this.uniforms.uView.value.y = (km * h) / 2;
    this.uniforms.uOff.value.set((left + cw / 2 - w / 2) * km, (top + ch / 2 - h / 2) * km);
  }

  render(renderer, time) {
    const u = this.uniforms.uView.value;
    u.z = this.range; u.w = (time * 0.9) % (Math.PI * 2);
    renderer.render(this.scene, this.cam);
  }

  /** Rings, wind, towns and the event on a 2D canvas (redrawn on refresh / resize only). */
  overlay(ctx, dpr, lang, fmt) {
    const v = this.v, P = this.place, R = this.range;
    if (!v) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, v.w, v.h);
    const k = 1 / v.km, X = (x) => v.cx + x * k, Y = (z) => v.cy + z * k;
    ctx.lineWidth = 1;
    ctx.font = '500 10.5px "IBM Plex Mono", monospace';
    ctx.textBaseline = 'middle';
    if (this.lines) {
      ctx.save();
      ctx.beginPath(); ctx.arc(v.cx, v.cy, R * k, 0, Math.PI * 2); ctx.clip();
      const draw = (set, style, w) => { ctx.strokeStyle = style; ctx.lineWidth = w; ctx.beginPath(); for (const l of set) for (let i = 0; i < l.length; i += 2) { if (i) ctx.lineTo(X(l[i]), Y(l[i + 1])); else ctx.moveTo(X(l[i]), Y(l[i + 1])); } ctx.stroke(); };
      draw(this.lines.coast, 'rgba(8,14,20,.55)', 3); draw(this.lines.coast, 'rgba(205,235,235,.9)', 1.2); draw(this.lines.borders, 'rgba(205,225,235,.45)', 1);
      ctx.restore(); ctx.lineWidth = 1;
    }
    const step = R > 300 ? 100 : R > 120 ? 50 : 25;
    for (let r = step; r <= R + 1; r += step) {
      ctx.strokeStyle = r + step > R + 1 ? 'rgba(160,220,215,.5)' : 'rgba(150,200,205,.2)';
      ctx.beginPath(); ctx.arc(v.cx, v.cy, r * k, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(185,220,220,.75)';
      ctx.textAlign = 'center';
      ctx.fillText(`${r} km`, v.cx + r * k * 0.7071, v.cy + r * k * 0.7071);
    }
    ctx.strokeStyle = 'rgba(150,200,205,.16)';
    for (let a = 0; a < 6; a++) { const c = Math.cos((a * Math.PI) / 6) * R * k, s = Math.sin((a * Math.PI) / 6) * R * k; ctx.beginPath(); ctx.moveTo(v.cx - c, v.cy - s); ctx.lineTo(v.cx + c, v.cy + s); ctx.stroke(); }
    ctx.fillStyle = 'rgba(200,230,230,.85)';
    const dirs = lang === 'hu' ? ['É', 'K', 'D', 'Ny'] : ['N', 'E', 'S', 'W'];
    ctx.fillText(dirs[0], v.cx, v.cy - R * k + 10); ctx.fillText(dirs[1], v.cx + R * k - 10, v.cy); ctx.fillText(dirs[2], v.cx, v.cy + R * k - 10); ctx.fillText(dirs[3], v.cx - R * k + 12, v.cy);
    // wind arrows
    for (let j = 0; j < WIND_N; j++) for (let i = 0; i < WIND_N; i++) {
      const x = ((i + 0.5) / WIND_N - 0.5) * 2 * R, z = ((j + 0.5) / WIND_N - 0.5) * 2 * R;
      if (Math.hypot(x, z) > R * 0.94) continue;
      const wu = this.wind[(j * WIND_N + i) * 2], wv = this.wind[(j * WIND_N + i) * 2 + 1], sp = Math.hypot(wu, wv);
      if (sp < 0.7) continue;
      const L = clamp(9 + sp * 0.4, 10, 26), a = Math.atan2(-wv, wu), c = Math.cos(a), s = Math.sin(a), px = X(x), py = Y(z);
      ctx.strokeStyle = `rgba(225,240,255,${clamp(0.28 + sp / 45, 0.3, 0.9)})`;
      ctx.beginPath();
      ctx.moveTo(px - (c * L) / 2, py - (s * L) / 2); ctx.lineTo(px + (c * L) / 2, py + (s * L) / 2);
      ctx.lineTo(px + (c * L) / 2 - Math.cos(a - 0.5) * 5, py + (s * L) / 2 - Math.sin(a - 0.5) * 5);
      ctx.moveTo(px + (c * L) / 2, py + (s * L) / 2); ctx.lineTo(px + (c * L) / 2 - Math.cos(a + 0.5) * 5, py + (s * L) / 2 - Math.sin(a + 0.5) * 5);
      ctx.stroke();
    }
    // towns, largest first, without overlapping labels
    const list = [], taken = [];
    this.world.forCitiesWithin(P.lat0, P.lon0, R * 0.98, (id) => list.push(this.world.cities[id]));
    list.sort((a, b) => b.pop - a.pop || a.id - b.id);
    ctx.font = '500 11.5px "IBM Plex Sans", sans-serif';
    ctx.textAlign = 'left';
    for (const c of list.slice(0, 26)) {
      const px = X(P.toX(c.lon)), py = Y(P.toZ(c.lat)), name = lang === 'hu' ? c.nameHu || c.name : c.name, w = ctx.measureText(name).width;
      if (taken.length > 11 || taken.some((q) => Math.abs(q[1] - py) < 15 && px < q[0] + q[2] + 8 && px + w > q[0] - 8)) continue;
      taken.push([px, py, w + 8]);
      ctx.fillStyle = '#ffb454'; ctx.fillRect(px - 2, py - 2, 4, 4);
      ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
      ctx.fillStyle = 'rgba(240,246,252,.95)'; ctx.fillText(name, px + 7, py);
      ctx.shadowBlur = 0;
    }
    // the event's reference point
    const f = fmt.event;
    if (f && Math.hypot(f.x, f.z) < R) {
      const px = X(f.x), py = Y(f.z);
      ctx.strokeStyle = '#ff7a5c'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.moveTo(px - 14, py); ctx.lineTo(px - 5, py); ctx.moveTo(px + 5, py); ctx.lineTo(px + 14, py); ctx.moveTo(px, py - 14); ctx.lineTo(px, py - 5); ctx.moveTo(px, py + 5); ctx.lineTo(px, py + 14); ctx.stroke();
    }
  }

  dispose() { this.map.dispose(); this.data.dispose(); this.geo.dispose(); this.mat.dispose(); }
}
