// The interactive 3D Earth of the browser preview.
//
// Drawing happens in two steps. The planet itself (imagery or chart, data layer, light, clouds,
// atmosphere, stars) is ray-cast in one full-screen pass into an off-screen image, and only when
// the camera, the light or the data changed. Lines, points, event discs and wind streaks are
// drawn over that image at full resolution; names and badges go to a 2D canvas on top. A still
// scene costs nothing: update() returns without drawing.
//
// This view only reads simulation state (docs/ARCHITECTURE.md §12).

import * as THREE from 'three';
import { CameraRig, CameraInput } from './camera.js';
import { LineSet, LineBatch } from './lines.js';
import { CapBatch, EventVisuals, STYLE_RETICLE, STYLE_URBAN, STYLE_SELECT, urbanRadiusKm } from './events.js';
import { WindStreaks } from './wind.js';
import { Overlay2D } from './overlay2d.js';
import { DataTextures, GLOBE_LAYERS, BOUNDARY_COLORS, legendFor, isServiceVariant, serviceColor } from './layers.js';
import { rasterizeCountries, rasterFromGrid, idIndex, ID_W, ID_H, NONE } from './countryraster.js';
import { FULLSCREEN_VS, BLIT_FS, GLOBE_FS, RELIEF_BAKE_FS, CLOUD_BAKE_FS, POINT_VS, POINT_FS } from './shaders.js';
import { clamp, lerp, smoothstep, solar, toXyz, hex, wrapLon, distKm, DEG } from './mathx.js';
import { getLang } from '../i18n.js';

export { GLOBE_LAYERS };

/** Quality tiers: planet-pass scale (of CSS px), overlay pixel ratio cap, streak count, animation rate, state refresh (ms). */
const TIERS = [
  { name: 'minimal', scale: 0.4, dpr: 1, wind: 220, fps: 12, data: 600, clouds: 512 },
  { name: 'low', scale: 0.62, dpr: 1, wind: 380, fps: 18, data: 450, clouds: 512 },
  { name: 'medium', scale: 1, dpr: 1.5, wind: 800, fps: 30, data: 250, clouds: 1024 },
  { name: 'high', scale: 1.5, dpr: 2, wind: 1400, fps: 60, data: 180, clouds: 1024 },
];

const DEFAULT_OVERLAYS = {
  borders: true, labels: true, cities: true, events: true, links: true, rivers: true, atmosphere: true, clouds: true,
  // null: shown by the layers they belong to
  plates: null, volcanoes: null, airports: null, ports: null, powerPlants: null, wind: null, grid: false,
};
const FUEL = { nuclear: '#c78cff', hydro: '#5cb8ff', gas: '#f0b060', coal: '#b8a89a', oil: '#d08a5a', wind: '#8fe0d0', solar: '#ffe070', geothermal: '#ff8a70' };
const GEO_POLE = { lat: 80.7 * DEG, lon: -72.7 * DEG };

const texture = (img, o = {}) => {
  const t = new THREE.Texture(img);
  t.flipY = false; t.premultiplyAlpha = false; t.unpackAlignment = 1; t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.minFilter = o.nearest ? THREE.NearestFilter : o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  t.magFilter = o.nearest ? THREE.NearestFilter : THREE.LinearFilter;
  t.generateMipmaps = !o.nearest && o.mip !== false;
  if (o.aniso) t.anisotropy = o.aniso;
  t.needsUpdate = true;
  return t;
};
const dataTexture = (data, w, h, format, filter, wrapS = THREE.RepeatWrapping) => {
  const t = new THREE.DataTexture(data, w, h, format, THREE.UnsignedByteType);
  t.wrapS = wrapS; t.wrapT = THREE.ClampToEdgeWrapping; t.minFilter = t.magFilter = filter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
};

/** Tileable value-noise texture: R several octaves, G fine grain. */
function noiseTexture() {
  const N = 256, d = new Uint8Array(N * N * 4);
  let s = 12345;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) / 16777216;
  const oct = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, rnd), k = cells / N;
    return (x, y) => {
      const fx = x * k, fy = y * k, ix = Math.floor(fx), iy = Math.floor(fy);
      let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const a = g[(iy % cells) * cells + (ix % cells)], b = g[(iy % cells) * cells + ((ix + 1) % cells)];
      const c = g[((iy + 1) % cells) * cells + (ix % cells)], e = g[((iy + 1) % cells) * cells + ((ix + 1) % cells)];
      return lerp(lerp(a, b, u), lerp(c, e, u), v);
    };
  };
  const a = oct(8), b = oct(16), c = oct(32), e = oct(64), f = oct(128);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    d[o] = 255 * clamp((a(x, y) * 0.45 + b(x, y) * 0.27 + c(x, y) * 0.17 + e(x, y) * 0.11 - 0.5) * 1.5 + 0.5, 0, 1);
    d[o + 1] = 255 * (c(x, y) * 0.3 + e(x, y) * 0.35 + f(x, y) * 0.35);
    d[o + 2] = 0; d[o + 3] = 255;
  }
  const t = dataTexture(d, N, N, THREE.RGBAFormat, THREE.LinearFilter);
  t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  return t;
}

export class GlobeView {
  /**
   * @param {HTMLElement} container
   * @param {{ world: object, assetsBase?: string, quality?: 'auto'|'minimal'|'low'|'medium'|'high' }} o
   */
  constructor(container, { world, assetsBase = './app/assets/', quality = 'auto' }) {
    this.container = container; this.world = world; this.assets = assetsBase;
    /** Called with { lat, lon, cityId, countryId, eventId, kind, id, placement? } on click / tap, or null for space. */
    this.onPick = null;
    this.sim = null;
    this.layer = 'natural'; this.variant = '';
    this.overlays = { ...DEFAULT_OVERLAYS };
    this.selection = null; this.placement = null; this._pointer = null;
    this.disposed = false; this.lost = false;

    this.root = document.createElement('div');
    this.root.className = 'globe-view';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'globe-gl'; this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'application');
    this.canvas.setAttribute('aria-label', getLang() === 'hu' ? 'Interaktív földgömb' : 'Interactive globe');
    const text = document.createElement('canvas');
    text.className = 'globe-text';
    this.root.append(this.canvas, text);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.setPixelRatio(1);
    container.appendChild(this.root);

    const gl = this.renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    /** GPU name as reported by the browser ('' if hidden). */
    this.gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(this.gpu);
    const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.autoQuality = quality === 'auto';
    const fixed = TIERS.findIndex((t) => t.name === quality);
    this.tierIndex = fixed >= 0 ? fixed : this.software ? 1 : coarse ? 2 : 3;
    this.maxTier = this.software ? 1 : 3;
    this.lowMemory = (navigator.deviceMemory && navigator.deviceMemory <= 3) || this.renderer.capabilities.maxTextureSize < 4096;

    this.rig = new CameraRig();
    this.input = new CameraInput(this.canvas, this.rig, {
      tap: (x, y, e) => this._tap(x, y, e), hover: (x, y) => this._hover(x, y), leave: () => this._leave(), changed: () => { this._camDirty = true; },
    });
    this.data = new DataTextures(world);
    this._build();
    this.overlay = new Overlay2D(text, world, () => { this._textDirty = true; });

    this._last = 0; this._time = 0; this._drawnAt = 0; this._dataAt = -1e9; this._eventsAt = -1e9;
    this._mapMix = 0; this._sunMs = null; this._rate = 0; this._avg = 0;
    this._camDirty = this._baseDirty = this._topDirty = this._textDirty = this._stateDirty = this._eventsDirty = true;
    this._ema = 0; this._streak = 0; this._tierLog = null;
    /** Rendering statistics: planet passes, frames drawn, frames skipped, average frame interval while moving. */
    this.stats = { base: 0, frames: 0, skipped: 0, frameMs: 0, tier: TIERS[this.tierIndex].name };

    this._onLost = (e) => { e.preventDefault(); this.lost = true; this.root.classList.add('is-lost'); };
    this._onRestored = () => { this.lost = false; this.root.classList.remove('is-lost'); this._afterRestore(); };
    this.canvas.addEventListener('webglcontextlost', this._onLost);
    this.canvas.addEventListener('webglcontextrestored', this._onRestored);
    if (typeof ResizeObserver === 'function') { this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(container); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!this.disposed) { this.overlay.fontsChanged(); this._textDirty = true; } });
    this.resize();
    this.ready = this._load();
  }

  // ---- construction ----------------------------------------------------------------------

  _build() {
    const w = this.world, D = this.data;
    const blank = (r, g, b, a = 255) => dataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat, THREE.LinearFilter);
    this.tex = {
      day: blank(40, 60, 40), night: blank(0, 0, 0), relief: blank(128, 128, 255, 128), noise: noiseTexture(),
      surf: dataTexture(D.surf, D.w, D.h, THREE.RGBAFormat, THREE.LinearFilter), air: dataTexture(D.air, D.w, D.h, THREE.RGBAFormat, THREE.LinearFilter),
      field: dataTexture(D.field, D.w, D.h, THREE.RGBAFormat, THREE.LinearFilter), pal: dataTexture(D.palette, 256, 2, THREE.RGBAFormat, THREE.NearestFilter),
      ids: dataTexture(new Uint8Array([NONE]), 1, 1, THREE.RedFormat, THREE.NearestFilter),
    };
    this.ids = null;
    this.shared = {
      uVP: { value: new THREE.Matrix4() }, uO: { value: new THREE.Vector3() }, uView: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 },
      uAltKm: { value: 1 }, uTime: { value: 0 }, uPxAng: { value: 0.001 }, uScale: { value: 1 },
    };
    const V3 = () => ({ value: new THREE.Vector3() }), V2 = (a = 1, b = 1) => ({ value: new THREE.Vector2(a, b) }), F = (v = 0) => ({ value: v }), T = (t) => ({ value: t });
    const X = this.tex;
    this.u = {
      uRight: V3(), uUp: V3(), uFwd: V3(), uO: this.shared.uO, uOT: V3(), uT: V3(), uE: V3(), uN: V3(), uC: F(1), uSC: V2(), uUv0: V2(), uPx: F(0.001),
      uAltKm: this.shared.uAltKm, uSun: V3(), uSunLatSin: F(), uAvg: F(), uSunlight: F(1), uGmst: F(), uMap: F(), uHasDay: F(), uHasNight: F(),
      uDay: T(X.day), uNight: T(X.night), uRelief: T(X.relief), uSurf: T(X.surf), uAir: T(X.air), uField: T(X.field), uIds: T(X.ids), uPal: T(X.pal), uCloud: T(blank(0, 0, 0)), uNoise: T(X.noise),
      uDaySize: V2(4096, 2048), uFieldSize: V2(D.w, D.h), uIdSize: V2(ID_W, ID_H), uFieldOn: F(), uPalOn: F(), uCloudOn: F(), uAtmoOn: F(1), uLightsInMap: F(),
      uSel: F(), uAurora: { value: new THREE.Vector4(65, 0, GEO_POLE.lat, GEO_POLE.lon) }, uTime: this.shared.uTime,
    };
    this.cam = new THREE.Camera();
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this._quad = quad;
    const pass = (fs, uniforms) => {
      const m = new THREE.Mesh(quad, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
      m.frustumCulled = false; m.renderOrder = -10;
      return m;
    };
    this.baseScene = new THREE.Scene(); this.baseScene.add(pass(GLOBE_FS, this.u));
    this.baseRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.top = new THREE.Scene();
    this.top.add(pass(BLIT_FS, { uTex: { value: this.baseRT.texture } }));
    this.cloudU = { uAir: T(X.air), uDrift: F() };
    this.cloudScene = new THREE.Scene(); this.cloudScene.add(pass(CLOUD_BAKE_FS, this.cloudU));
    this.reliefU = { uRaw: T(null), uSize: V2() };
    this.reliefScene = new THREE.Scene(); this.reliefScene.add(pass(RELIEF_BAKE_FS, this.reliefU));
    this.cloudRT = null; this.reliefRT = null;

    const capTex = { uRelief: this.u.uRelief, uNoise: this.u.uNoise };
    this.urban = new CapBatch(this.shared, 60, 2, capTex);
    this.caps = new CapBatch(this.shared, 260, 6, capTex);
    this.marks = new CapBatch(this.shared, 4, 9, capTex);
    this.links = new LineBatch(this.shared, 9000, 7);
    this.arcs = new LineBatch(this.shared, 5000, 7);
    this.streaks = new LineBatch(this.shared, 1400 * 7, 5);
    this.wind = new WindStreaks(this.streaks);
    this.events = new EventVisuals(w, this.caps, this.links);
    for (const b of [this.urban, this.caps, this.marks, this.links, this.arcs, this.streaks]) this.top.add(b.mesh);

    this.lines = {};
    this._addLines('grid', gridLines(), { color: [0.62, 0.74, 0.88, 0.16], order: 1 });
    const byType = {};
    for (const b of w.plateBoundaries) (byType[b.type] || (byType[b.type] = [])).push(b.points.flat());
    for (const t of Object.keys(byType)) this._addLines('plate' + t, byType[t], { color: [...hex(BOUNDARY_COLORS[t] || '#8fa3bd'), 0.9], width: 1.9, order: 4 });

    this.points = {
      cities: this._points(w.cities, 8, (c) => ({ size: 2.4 + 1.5 * Math.log10(Math.max(c.pop, 1e4) / 1e4) * 0.9, shape: 0, alt: c.pop >= 5e6 ? 1e6 : clamp(1500 + c.pop / 1e6 * 5200, 1500, 24000), color: [1, 0.96, 0.88], a: 0.95 })),
      airports: this._points(w.airports, 5, (a) => ({ size: 10.5 - Math.min(5, a.rank) * 0.7, shape: 3, alt: a.rank <= 2 ? 26000 : a.rank <= 4 ? 7000 : 3200, color: [0.55, 0.85, 1], a: 0.95 })),
      ports: this._points(w.ports, 5, (a) => ({ size: 9.5 - Math.min(5, a.rank) * 0.6, shape: 1, alt: a.rank <= 1 ? 26000 : a.rank <= 3 ? 6500 : 2600, color: [0.45, 0.95, 0.8], a: 0.95 })),
      powerPlants: this._points(w.powerPlants, 5, (a) => ({ size: 8 + Math.min(4, a.mw / 2500), shape: 2, alt: a.mw > 3500 || a.fuel === 'nuclear' ? 9000 : a.mw > 1200 ? 3800 : 1900, color: hex(FUEL[a.fuel] || '#c8c8c8'), a: 0.95 })),
      volcanoes: this._points(w.volcanoes, 5, () => ({ size: 9, shape: 2, alt: 60000, color: hex('#ff8a5c'), a: 0.9 })),
    };
  }

  _addLines(name, lines, o) {
    if (this.disposed) return;
    const s = new LineSet(lines, this.shared, o);
    if (this.lines[name]) { this.top.remove(this.lines[name].group); this.lines[name].dispose(); }
    this.lines[name] = s;
    s.group.visible = false;
    this.top.add(s.group);
    this._camDirty = true;
  }

  _points(list, order, fn) {
    const n = list.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 4), info = new Float32Array(n * 3);
    list.forEach((it, i) => {
      const s = fn(it);
      toXyz(it.lat, it.lon, pos, i * 3);
      col.set([...s.color, s.a], i * 4); info.set([s.size, s.shape, s.alt], i * 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
    const m = new THREE.Points(g, this._pointMat || (this._pointMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: POINT_VS, fragmentShader: POINT_FS, uniforms: this.shared, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    })));
    m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; m.visible = false;
    this.top.add(m);
    return m;
  }

  // ---- assets ------------------------------------------------------------------------------

  async _bitmap(name, o) {
    const res = await fetch(this.assets + name);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    return createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...o });
  }

  async _json(name) {
    const res = await fetch(this.assets + name);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    return res.json();
  }

  _warn(what) { return (err) => { console.warn(`[globe] ${what} not available:`, err && err.message); return null; }; }

  async _loadImages() {
    const small = this.lowMemory ? { resizeWidth: 2048, resizeHeight: 1024, resizeQuality: 'medium' } : {};
    if (this.lowMemory) this.u.uDaySize.value.set(2048, 1024);
    const aniso = this.software ? 1 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    const put = (key, uni, flag) => (bmp) => {
      if (!bmp) return;
      if (this.disposed) { bmp.close(); return; }
      const old = this.tex[key];
      this.tex[key] = texture(bmp, { aniso });
      this.renderer.initTexture(this.tex[key]);     // upload now, then free the decoded copy
      bmp.close();
      this.u[uni].value = this.tex[key]; this.u[flag].value = 1;
      old.dispose();
      this._baseDirty = true;
    };
    await Promise.all([
      this._bitmap('earth_day.jpg', small).then(put('day', 'uDay', 'uHasDay')).catch(this._warn('day imagery')),
      this._bitmap('earth_night.jpg', small).then(put('night', 'uNight', 'uHasNight')).catch(this._warn('night imagery')),
      this._bitmap('relief_4096x2048.png').catch(this._warn('relief')).then((bmp) => this._bakeRelief(bmp)),
    ]);
  }

  /** Turns the packed elevation image into slopes, land mask and coded height (on the GPU). */
  _bakeRelief(bmp) {
    if (this.disposed) { if (bmp) bmp.close(); return; }
    let raw, w, h;
    if (bmp) { w = bmp.width; h = bmp.height; raw = texture(bmp, { nearest: true }); } else {
      // coarse stand-in from the world pack
      const g = this.world.grid, el = this.world.layers.elevation, lf = this.world.layers.landFrac, d = new Uint8Array(g.size * 4);
      w = g.w; h = g.h;
      for (let i = 0; i < g.size; i++) { const e = clamp(Math.round(el[i]) + 11000, 0, 65535); d[i * 4] = e >> 8; d[i * 4 + 1] = e & 255; d[i * 4 + 2] = lf ? lf[i] : el[i] > 0 ? 255 : 0; d[i * 4 + 3] = 255; }
      raw = dataTexture(d, w, h, THREE.RGBAFormat, THREE.NearestFilter);
    }
    this.renderer.initTexture(raw);
    if (bmp) bmp.close();
    if (this.reliefRT) this.reliefRT.dispose();
    const rt = new THREE.WebGLRenderTarget(this.lowMemory ? Math.min(w, 2048) : w, this.lowMemory ? Math.min(h, 1024) : h, {
      depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping,
    });
    this.reliefU.uRaw.value = raw; this.reliefU.uSize.value.set(w, h);
    this.renderer.setRenderTarget(rt); this.renderer.render(this.reliefScene, this.cam); this.renderer.setRenderTarget(null);
    raw.dispose(); this.reliefU.uRaw.value = null;
    this.reliefRT = rt; this.u.uRelief.value = rt.texture;
    this._baseDirty = true;
  }

  async _load() {
    const line = (file, name, o) => this._json(file).then((j) => { if (j && j.lines) this._addLines(name, j.lines, o); }).catch(this._warn(file));
    const B = [0.86, 0.92, 1, 0.42], C = [0.70, 0.84, 1, 0.38];
    await Promise.all([
      this._loadImages(),
      line('borders_110m.json', 'borders110', { color: B, width: 1, order: 3 }),
      line('coast_110m.json', 'coast110', { color: C, width: 1, order: 3 }),
    ]);
    // Finer geometry follows in the background, one file after the other.
    (async () => {
      const polys = await this._json('countries_50m.json').catch(this._warn('country polygons'));
      if (this.disposed) return;
      this.ids = polys && polys.countries ? await rasterizeCountries(polys.countries, this.world) : rasterFromGrid(this.world);
      if (this.disposed) return;
      const old = this.tex.ids;
      this.tex.ids = dataTexture(this.ids, ID_W, ID_H, THREE.RedFormat, THREE.NearestFilter);
      this.u.uIds.value = this.tex.ids; old.dispose(); this._baseDirty = true;
      await line('borders_50m.json', 'borders50', { color: B, width: 1.15, order: 3 });
      await line('coast_50m.json', 'coast50', { color: C, width: 1.1, order: 3 });
      await line('rivers.json', 'rivers', { color: [0.42, 0.70, 0.95, 0.55], width: 1, order: 2 });
      await this._json('lakes.json').then((j) => this._addLines('lakes', j.polygons.map((p) => p.flat()), { color: [0.42, 0.70, 0.95, 0.5], width: 1, order: 2 })).catch(this._warn('lakes.json'));
      await line('admin1_lines.json', 'admin1', { color: [0.80, 0.86, 0.95, 0.24], width: 1, order: 2 });
      /** True once every optional asset has been tried. */
      this.complete = true;
    })().catch((err) => console.warn('[globe] background loading failed:', err));
  }

  _afterRestore() {
    // three.js re-creates its own objects; render targets and freed images must be made again
    this.cloudKey = null;
    this._loadImages().then(() => { this._baseDirty = this._topDirty = true; });
    this._baseDirty = this._topDirty = this._textDirty = this._stateDirty = true;
  }

  // ---- public interface ----------------------------------------------------------------------

  setSimulation(sim) {
    this.sim = sim || null;
    this.events.reset(); this.wind.reset();
    this._sunMs = null; this._rate = 0; this._tick = undefined;
    this._stateDirty = this._eventsDirty = true;
    this._dataAt = this._eventsAt = -1e9;
  }

  /** Accepts a layer id, or 'layer:variant' (for example 'weather:precip'). */
  setLayer(id) {
    const [name, variant] = String(id || 'natural').split(':');
    const def = GLOBE_LAYERS.find((l) => l.id === name) || GLOBE_LAYERS[0];
    this.layer = def.id;
    const vs = def.variants || [];
    this.variant = vs.some((v) => v.id === variant) ? variant : vs.length ? vs[0].id : '';
    this._stateDirty = this._eventsDirty = this._camDirty = true;
    this._dataAt = this._eventsAt = -1e9;
  }

  /** Sub-view of the current layer, see GLOBE_LAYERS[].variants. */
  setVariant(id) { this.setLayer(`${this.layer}:${id}`); }

  /** Switches an overlay on or off; null returns it to automatic (shown by the layers it belongs to). */
  setOverlay(name, on) {
    const key = name === 'power' || name === 'plants' ? 'powerPlants' : name;
    this.overlays[key] = on === null || on === undefined ? null : !!on;
    this._camDirty = this._eventsDirty = this._baseDirty = true;
    this._eventsAt = -1e9;
  }

  getOverlays() {
    const out = {};
    for (const k of Object.keys(this.overlays)) out[k] = this._shows(k);
    return out;
  }

  _shows(name) {
    const v = this.overlays[name];
    if (v !== null && v !== undefined) return v;
    if (name === 'plates' || name === 'volcanoes') return this.layer === 'geology';
    if (name === 'airports') return this.layer === 'infrastructure' && (this.variant === 'transport' || this.variant === 'power');
    if (name === 'ports') return this.layer === 'infrastructure' && this.variant === 'transport';
    if (name === 'powerPlants') return this.layer === 'infrastructure' && this.variant === 'power';
    if (name === 'wind') return this.layer === 'weather';
    return false;
  }

  flyTo(o) { this.rig.fly(o || {}); this._camDirty = true; }

  getCamera() {
    const r = this.rig;
    return { lat: r.lat, lon: r.lon, altitudeKm: r.alt, heading: (r.heading + 360) % 360, tilt: r.tilt };
  }

  setSelection(sel) {
    this.selection = sel || null;
    this.data.select(sel && sel.kind === 'country' ? sel.id : -1);
    this.tex.pal.needsUpdate = true;
    this.u.uSel.value = sel && sel.kind === 'country' ? 1 : 0;
    this._baseDirty = this._eventsDirty = true;
    this._eventsAt = -1e9;
  }

  setPlacementMode(mode) {
    this.placement = mode ? { type: mode.type || '', radiusKm: Math.max(0, Number(mode.radiusKm) || 0) } : null;
    this.root.classList.toggle('is-placing', !!mode);
    if (mode && !this._pointer) this._pointer = { x: this.rig.width / 2, y: this.rig.height / 2 };
    this._topDirty = this._textDirty = true;
  }

  getLegend() { return legendFor(this.layer, this.variant); }

  /** Fixes the quality tier ('minimal' | 'low' | 'medium' | 'high') or returns to 'auto'. */
  setQuality(name) {
    const i = TIERS.findIndex((t) => t.name === name);
    this.autoQuality = i < 0;
    if (i >= 0) this._setTier(i);
  }

  resize() {
    if (this.disposed) return;
    const w = Math.round(this.container.clientWidth), h = Math.round(this.container.clientHeight);
    if (!w || !h) return;
    const T = TIERS[this.tierIndex], dpr = Math.min(window.devicePixelRatio || 1, T.dpr);
    const tdpr = Math.min(window.devicePixelRatio || 1, 2);
    if (this._size && this._size.w === w && this._size.h === h && this._size.dpr === dpr && this._size.tier === this.tierIndex && this._size.tdpr === tdpr) return;
    this._size = { w, h, dpr, tdpr, tier: this.tierIndex };
    this.renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
    const s = Math.min(T.scale, dpr);
    this.baseRT.setSize(Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s)));
    this.shared.uView.value.set(Math.round(w * dpr), Math.round(h * dpr));
    this.shared.uDpr.value = dpr;
    this.overlay.resize(w, h, tdpr);
    this.rig.resize(w, h);
    this._camDirty = this._baseDirty = this._topDirty = this._textDirty = this._eventsDirty = true;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this._ro) this._ro.disconnect();
    this.input.dispose();
    this.canvas.removeEventListener('webglcontextlost', this._onLost);
    this.canvas.removeEventListener('webglcontextrestored', this._onRestored);
    for (const s of Object.values(this.lines)) s.dispose();
    for (const p of Object.values(this.points)) p.geometry.dispose();
    for (const b of [this.urban, this.caps, this.marks, this.links, this.arcs, this.streaks]) b.dispose();
    if (this._pointMat) this._pointMat.dispose();
    for (const t of Object.values(this.tex)) t.dispose();
    for (const s of [this.baseScene, this.top, this.cloudScene, this.reliefScene]) s.traverse((o) => { if (o.material) o.material.dispose(); });
    this._quad.dispose();
    for (const rt of [this.baseRT, this.cloudRT, this.reliefRT]) if (rt) rt.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.root.remove();
    this.sim = null; this.onPick = null;
  }

  // ---- frame -----------------------------------------------------------------------------------

  /**
   * Called every animation frame. Time is measured here rather than taken from the argument,
   * so that a caller passing seconds or milliseconds gets the same motion.
   */
  update() {
    if (this.disposed || this.lost) return;
    const now = performance.now();
    const gap = now - this._last;
    const dt = Math.min(0.1, gap / 1000);
    this._last = now;
    if (document.hidden || !this.root.offsetParent || !this._size) return;
    this._time = (this._time + dt) % 3600;
    const T = TIERS[this.tierIndex], sim = this.sim;

    if (this.rig.update(dt)) this._camDirty = true;
    const target = this.layer === 'natural' ? 0 : 1;
    if (this._mapMix !== target) { this._mapMix = clamp(this._mapMix + Math.sign(target - this._mapMix) * dt * 3.2, 0, 1); this.u.uMap.value = this._mapMix; this._baseDirty = true; }

    this._updateSun(sim, dt);
    this._refreshData(sim, now, T);

    const camera = this._camDirty;
    const zoomed = this._evAlt && Math.abs(Math.log(this.rig.alt / this._evAlt)) > 0.35;
    if ((this._eventsDirty || zoomed) && now - this._eventsAt > (camera ? 160 : 90)) this._refreshEvents(sim, now);

    const windOn = this._shows('wind') && !!sim;
    const animated = this.events.lively && this.overlays.events || windOn || !!this.selection || !!this.placement || this.arcs.n > 0;
    const due = animated && now - this._drawnAt >= 1000 / T.fps - 3;
    if (this._auroraOn && due && now - (this._aurAt || 0) > T.data * 0.6) { this._baseDirty = true; this._aurAt = now; }
    if (!camera && !this._baseDirty && !this._topDirty && !due) {
      if (this._textDirty) this._drawText();
      this.stats.skipped++; this._streak = 0;
      return;
    }

    const R = this.renderer, sdt = Math.min(0.12, (now - this._drawnAt) / 1000);
    if (camera) this._applyCamera();
    this.shared.uTime.value = this._time;
    if (camera || this._baseDirty) {
      R.setRenderTarget(this.baseRT);
      R.render(this.baseScene, this.cam);
      R.setRenderTarget(null);
      this.stats.base++;
    }
    this.streaks.clear();
    if (windOn) this.wind.update(sdt, sim, this.world.grid, this.rig, T.wind);
    this.streaks.commit();
    this._marks();
    R.render(this.top, this.cam);
    this.stats.frames++;
    if (camera || this._textDirty || this.placement) this._drawText();
    this._drawnAt = now;
    this._camDirty = this._baseDirty = this._topDirty = false;
    if (camera) this._measure(gap);
  }

  _applyCamera() {
    const r = this.rig, u = this.u, S = this.shared;
    S.uVP.value.fromArray(r.vp); S.uO.value.fromArray(r.O); S.uAltKm.value = r.alt; S.uPxAng.value = r.pxAng / S.uDpr.value;
    S.uScale.value = lerp(1.5, 0.95, smoothstep(Math.log(300), Math.log(9000), Math.log(r.alt)));
    u.uRight.value.set(r.right[0] * r.tanH, r.right[1] * r.tanH, r.right[2] * r.tanH);
    u.uUp.value.set(r.up[0] * r.tanV, r.up[1] * r.tanV, r.up[2] * r.tanV);
    u.uFwd.value.fromArray(r.fwd); u.uOT.value.fromArray(r.OT); u.uT.value.fromArray(r.T); u.uE.value.fromArray(r.E); u.uN.value.fromArray(r.N);
    u.uC.value = r.c; u.uSC.value.set(Math.sin(r.lat * DEG), Math.cos(r.lat * DEG));
    u.uUv0.value.set((r.lon + 180) / 360, (90 - r.lat) / 180);
    u.uPx.value = (2 * r.tanV) / this.baseRT.height;
    u.uCloudOn.value = this._shows('clouds') && this.cloudRT ? lerp(0.18, 1, smoothstep(500, 5000, r.alt)) : 0;
    u.uAtmoOn.value = this._shows('atmosphere') ? 1 : 0;
    // level of detail of the reference lines
    const L = this.lines, a = r.alt, map = this.layer !== 'natural', show = (n, v, c) => { if (L[n]) L[n].view(r, v, c); };
    const near = smoothstep(8200, 6600, a), fine = L.borders50 ? near : 0, fineC = L.coast50 ? near : 0;
    const b = this._shows('borders') ? (map ? 1.15 : 0.55) : 0, c = map ? 1.1 : lerp(0.15, 0.8, smoothstep(6000, 1800, a));
    show('borders110', b * (fine >= 1 ? 0 : 1 - fine)); show('borders50', b * fine);
    show('coast110', c * (fineC >= 1 ? 0 : 1 - fineC)); show('coast50', c * fineC);
    show('admin1', this._shows('borders') ? smoothstep(1800, 1100, a) : 0);
    const rv = this._shows('rivers') ? smoothstep(4200, 2400, a) * (map ? 0.8 : 0.65) : 0;
    show('rivers', rv); show('lakes', rv);
    show('grid', this._shows('grid') ? 1 : 0);
    const pl = this._shows('plates') ? 1 : 0;
    for (const n in L) if (n.startsWith('plate')) show(n, pl);
    for (const k of ['cities', 'airports', 'ports', 'powerPlants', 'volcanoes']) this.points[k].visible = !!this._shows(k);
    this._urban();
  }

  /** Built-up areas of the cities near the look-at point, lit by their power service. */
  _urban() {
    const B = this.urban, r = this.rig;
    B.clear();
    if (r.alt < 900 && this._shows('cities')) {
      const P = this.overlay.cityPos, cs = this.world.cities, C = this.sim && this.sim.cities, T = r.T, lim = Math.cos(Math.min(1, r.viewRad + 0.01));
      const fade = smoothstep(900, 450, r.alt), sun = this.u.uSun.value;
      for (let i = 0; i < cs.length && B.n < B.cap; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
        if (x * T[0] + y * T[1] + z * T[2] < lim) continue;
        const pw = C && C.power ? C.power[i] : 1, night = this.layer === 'natural' ? smoothstep(0.15, -0.1, x * sun.x + y * sun.y + z * sun.z) : 0.5;
        B.add(x, y, z, night > 0.5 ? [1, 0.80, 0.50] : [0.80, 0.77, 0.72], fade * lerp(0.75, 1, night), urbanRadiusKm(cs[i].pop), STYLE_URBAN, clamp(pw, 0, 1), 1, 0, 0, (i * 0.377) % 1, C && C.damage ? clamp(C.damage[i], 0, 1) : 0);
      }
    }
    B.commit();
  }

  _updateSun(sim, dt) {
    const ms = sim && Number.isFinite(sim.epochMs) ? sim.epochMs : sim && sim.date ? +sim.date : Date.UTC(2030, 2, 20, 12);
    if (this._sunMs === null) { this._sunMs = ms; this._rate = 0; this._lastMs = ms; this._sunDrawn = NaN; }
    // simulated days per real second, smoothed
    const step = ms - this._lastMs;
    this._lastMs = ms;
    this._rate += ((dt > 0 ? step / 86400000 / dt : 0) - this._rate) * Math.min(1, dt * 1.6);
    if (Math.abs(ms - this._sunMs) > 0) {
      // glide between the hourly ticks instead of jumping 15°
      if (Math.abs(ms - this._sunMs) > 4 * 86400000) this._sunMs = ms;
      else { this._sunMs += (ms - this._sunMs) * Math.min(1, dt * 5); if (Math.abs(ms - this._sunMs) < 20000) this._sunMs = ms; }
    }
    // Above roughly half a day per second a terminator would only flicker: show the daily mean light.
    const avg = smoothstep(0.4, 0.95, Math.abs(this._rate));
    if (avg !== this._avg) { this._avg = Math.abs(avg - this._avg) < 0.002 ? avg : this._avg + (avg - this._avg) * Math.min(1, dt * 4); this._sunDrawn = NaN; }
    if (this._sunDrawn === this._sunMs) return;
    this._sunDrawn = this._sunMs;
    const s = solar(this._sunMs), p = toXyz(s.lat, s.lon);
    this.sun = s;
    this.u.uSun.value.set(p[0], p[1], p[2]); this.u.uSunLatSin.value = p[1]; this.u.uGmst.value = s.gmst * DEG; this.u.uAvg.value = this._avg;
    this._baseDirty = true;
  }

  _refreshData(sim, now, T) {
    const tick = sim ? sim.tick : -1;
    if (tick !== this._tick) { this._tick = tick; this._stateDirty = this._eventsDirty = true; }
    if (!this._stateDirty || now - this._dataAt < T.data) return;
    this._stateDirty = false; this._dataAt = now;
    const D = this.data, X = this.tex, kind = DataTextures.kind(this.layer, this.variant), u = this.u;
    D.bakeState(sim);
    X.surf.needsUpdate = X.air.needsUpdate = true;
    if (kind === 'field') { D.bakeField(sim, this.layer, this.variant); X.field.needsUpdate = true; }
    if (kind === 'palette') { D.bakePalette(sim, this.layer, this.variant); D.select(this.selection && this.selection.kind === 'country' ? this.selection.id : -1); X.pal.needsUpdate = true; }
    u.uFieldOn.value = kind === 'field' ? 1 : 0; u.uPalOn.value = kind === 'palette' ? 1 : 0;
    u.uLightsInMap.value = this.layer === 'infrastructure' && this.variant === 'power' ? 0.5 : 0;
    const G = sim && sim.globals;
    u.uSunlight.value = G && Number.isFinite(G.sunlight) ? clamp(G.sunlight, 0.05, 1.1) : 1;
    this._bakeClouds(sim, T);
    this._colorPoints(sim);
    this._baseDirty = true;
  }

  _bakeClouds(sim, T) {
    if (!sim || !sim.fields || !sim.fields.precip || !this._shows('clouds') || this.layer !== 'natural') return;
    if (!this.cloudRT || this.cloudRT.width !== T.clouds) {
      if (this.cloudRT) this.cloudRT.dispose();
      this.cloudRT = new THREE.WebGLRenderTarget(T.clouds, T.clouds / 2, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
      this.u.uCloud.value = this.cloudRT.texture; this.cloudKey = null; this._camDirty = true;
    }
    if (this.cloudKey === sim.tick) return;
    this.cloudKey = sim.tick;
    this.cloudU.uDrift.value = (sim.tick / 24 * 0.045) % (2 * Math.PI);
    this.renderer.setRenderTarget(this.cloudRT); this.renderer.render(this.cloudScene, this.cam); this.renderer.setRenderTarget(null);
  }

  /** Colours of cities and facilities from live state. */
  _colorPoints(sim) {
    const w = this.world, C = sim && sim.cities, K = sim && sim.countries, rgb = [0, 0, 0];
    const A = this.points.cities.geometry.attributes.aColor, a = A.array;
    const service = this.layer === 'infrastructure' && C && isServiceVariant(this.variant) ? C[this.variant] : null;
    for (let i = 0; i < w.cities.length; i++) {
      const o = i * 4, dmg = C && C.damage ? clamp(C.damage[i] * 1.6, 0, 1) : 0;
      if (service) { serviceColor(service[i], rgb); a[o] = Math.min(1, rgb[0] / 255 * 1.25); a[o + 1] = Math.min(1, rgb[1] / 255 * 1.25); a[o + 2] = Math.min(1, rgb[2] / 255 * 1.25); } else {
        const pw = C && C.power ? clamp(C.power[i], 0, 1) : 1;       // dim without power, red with damage
        a[o] = lerp(lerp(0.55, 1, pw), 1, dmg); a[o + 1] = lerp(lerp(0.58, 0.95, pw), 0.28, dmg); a[o + 2] = lerp(lerp(0.64, 0.84, pw), 0.22, dmg);
      }
    }
    A.needsUpdate = true;
    const tint = (pts, list, base, level) => {
      if (!pts.visible && !this._camDirty) return;
      const at = pts.geometry.attributes.aColor, d = at.array;
      list.forEach((it, i) => {
        const c = base(it), l = clamp(level(it), 0, 1), o = i * 4;
        d[o] = lerp(0.80, c[0], l); d[o + 1] = lerp(0.16, c[1], l); d[o + 2] = lerp(0.24, c[2], l);
      });
      at.needsUpdate = true;
    };
    const ctry = (it) => (it.country >= 0 ? it.country : it.city >= 0 ? w.cityCountry[it.city] : -1);
    const cityCol = (col, it) => (C && C[col] && it.city >= 0 ? C[col][it.city] : 1);
    const natCol = (col, it) => { const k = ctry(it); return K && K[col] && k >= 0 ? K[col][k] : 1; };
    const sky = [0.55, 0.85, 1], sea = [0.45, 0.95, 0.8];
    tint(this.points.airports, w.airports, () => sky, (it) => Math.min(natCol('airTraffic', it), cityCol('transport', it)));
    tint(this.points.ports, w.ports, () => sea, (it) => Math.min(natCol('trade', it), cityCol('transport', it)));
    this._fuel || (this._fuel = Object.fromEntries(Object.entries(FUEL).map(([k, v]) => [k, hex(v)])));
    tint(this.points.powerPlants, w.powerPlants, (it) => this._fuel[it.fuel] || [0.78, 0.78, 0.78], (it) => natCol('power', it));
  }

  _refreshEvents(sim, now) {
    this._eventsDirty = false; this._eventsAt = now; this._evAlt = this.rig.alt;
    this.caps.clear(); this.links.clear();
    this.events.rebuild(sim, { selection: this.selection, rig: this.rig, sun: this.sun || { lat: 0, lon: 0 }, show: this._shows('events'), links: this._shows('links') });
    this.caps.commit(); this.links.commit();
    this._mobility(sim);
    const au = this.u.uAurora.value, on = this.events.auroraK > 0;
    if (on || this._auroraOn) { au.x = this.events.auroraLat; au.y = this.events.auroraK; this._baseDirty = true; }
    this._auroraOn = on;
    this._topDirty = this._textDirty = true;
  }

  /**
   * Epidemic spread between countries: the query `mobilityArcs` → [{ from, to, weight 0..1 }]
   * if the epidemic module offers it, otherwise the recorded routes of the live outbreaks
   * (`ev.data.routes`: [tick, from, to], country ids), newest strongest.
   */
  _mobility(sim) {
    if (this.layer !== 'epidemic' || !sim || !sim.query) { if (this.arcs.n) { this.arcs.clear(); this.arcs.commit(); } return; }
    if (this._arcTick === sim.tick && this.arcs.n) return;
    this._arcTick = sim.tick;
    this.arcs.clear();
    let list = null;
    try { list = sim.query('epidemic.core', 'mobilityArcs'); } catch (err) { if (!this._arcErr) { this._arcErr = true; console.warn('[globe] mobilityArcs query failed:', err); } }
    if (!Array.isArray(list)) {
      list = [];
      const live = (sim.events && sim.events.active) || [];
      for (const ev of live) {
        const r = ev.data && ev.data.routes;
        if (!Array.isArray(r)) continue;
        for (let i = r.length - 1; i >= 0; i--) if (r[i][0] <= sim.tick) list.push({ from: r[i][1], to: r[i][2], weight: 0.15 + 0.85 * Math.exp((r[i][0] - sim.tick) / 1440) });
      }
      list.sort((a, b) => b.weight - a.weight);
    }
    for (let i = 0; i < Math.min(list.length, 110); i++) {
      const f = this.world.countries[list[i].from], t = this.world.countries[list[i].to];
      if (!f || !t) continue;
      const d = distKm(f.lat, f.lon, t.lat, t.lon), k = clamp(list[i].weight ?? 0.5, 0, 1);
      this.arcs.arc(toXyz(f.lat, f.lon), toXyz(t.lat, t.lon), [1, 0.62, 0.45, 0.25 + 0.6 * k], 1 + 1.4 * k, { lift: clamp(d / 6371 * 0.07, 0.01, 0.14), dashes: Math.max(2, Math.round(d / 450)), flow: 1.2, fadeStart: 0.4 });
    }
    this.arcs.commit();
  }

  /** Selection ring and targeting reticle. */
  _marks() {
    const M = this.marks, s = this.selection;
    M.clear();
    if (s && s.kind !== 'country' && Number.isFinite(s.lat)) {
      let lat = s.lat, lon = s.lon, r = 0;
      if (s.kind === 'city') { const c = this.world.cities[s.id]; if (c) { lat = c.lat; lon = c.lon; r = urbanRadiusKm(c.pop) * 1.25; } }
      if (s.kind === 'event') { const m = this.events.markers.find((q) => q.id === s.id); if (m) { lat = m.lat; lon = m.lon; } }
      const p = toXyz(lat, lon);
      M.add(p[0], p[1], p[2], [1, 0.706, 0.33], 1, r, STYLE_SELECT, 1, 1, 0, s.kind === 'event' ? 19 : 11);
    }
    this._reticle = null;
    if (this.placement && this._pointer) {
      const g = this.rig.unproject(this._pointer.x, this._pointer.y);
      if (g) {
        const p = toXyz(g.lat, g.lon);
        M.add(p[0], p[1], p[2], [1, 0.706, 0.33], 1, this.placement.radiusKm, STYLE_RETICLE, 1, 1, 0, 16);
        this._reticle = { lat: g.lat, lon: g.lon, radiusKm: this.placement.radiusKm };
      }
    }
    M.commit();
  }

  _drawText() {
    this._textDirty = false;
    this.overlay.draw({
      rig: this.rig, markers: this.events.markers, events: this._shows('events'), labels: this._shows('labels'), cities: this._shows('cities'),
      selection: this.selection, reticle: this.placement ? this._reticle : null, mapMode: this.layer !== 'natural',
    });
  }

  // ---- quality -----------------------------------------------------------------------------------

  /** Follows the interval between consecutive full redraws and moves between tiers. */
  _measure(gap) {
    if (gap > 400) { this._streak = 0; return; }
    if (this._streak === 0) this._ema = gap;
    this._streak++;
    this._ema += (gap - this._ema) * 0.08;
    this.stats.frameMs = this._ema;
    if (!this.autoQuality || this._streak < 30) return;
    if (this._ema > 40 && this.tierIndex > 0) {
      // Not helped by the last step down: the bottleneck is elsewhere (simulation), keep the picture.
      if (this._tierLog && this._tierLog.down && this._ema > this._tierLog.ms * 0.88) { this._setTier(this.tierIndex + 1); this.autoQuality = false; return; }
      this._tierLog = { down: true, ms: this._ema };
      this._setTier(this.tierIndex - 1);
    } else if (this._ema < 19 && this._streak > 150 && this.tierIndex < this.maxTier && !this._tierLog) this._setTier(this.tierIndex + 1);
  }

  _setTier(i) {
    this.tierIndex = clamp(i, 0, TIERS.length - 1);
    this.stats.tier = TIERS[this.tierIndex].name;
    this._streak = 0;
    this.resize();
  }

  // ---- picking -----------------------------------------------------------------------------------

  /** Country at a point: exact outline when loaded, else the 1° grid. −1 over open sea. */
  _countryAt(lat, lon) {
    if (this.ids) { const k = this.ids[idIndex(lat, lon)]; return k === NONE ? -1 : k; }
    return this.world.countryAt ? this.world.countryAt(lat, lon) : -1;
  }

  /** Everything under a CSS pixel, or null over space. */
  pickAt(x, y, touch = false) {
    const g = this.rig.unproject(x, y);
    const out = { lat: 0, lon: 0, cityId: null, countryId: null, eventId: null, kind: 'point', id: null };
    const reach = touch ? 24 : 14;
    if (this._shows('events')) {
      let best = Infinity;
      for (const m of this.events.markers) {
        if (!m.shown) continue;
        const d = Math.hypot(m.sx - x, m.sy - y) - m.shown;
        if (d < (touch ? 12 : 4) && d < best) { best = d; out.eventId = m.id; out.lat = m.lat; out.lon = m.lon; }
      }
    }
    if (!g && out.eventId === null) return null;
    if (g) {
      out.lat = g.lat; out.lon = wrapLon(g.lon);
      const k = this._countryAt(g.lat, g.lon);
      if (k >= 0) out.countryId = k;
      const P = this.overlay.cityPos, cs = this.world.cities, a = this.rig.alt;
      let best = reach;
      for (let i = 0; i < cs.length; i++) {
        const alt = this.points.cities.geometry.attributes.aInfo.array[i * 3 + 2];
        if (a > alt) continue;
        if (!this.rig.project(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])) continue;
        const d = Math.hypot(this.rig.sx - x, this.rig.sy - y) - Math.min(4, cs[i].pop / 5e6);
        if (d < best) { best = d; out.cityId = i; }
      }
    }
    if (out.eventId !== null) {
      const m = this.events.markers.find((q) => q.id === out.eventId);
      out.kind = 'event'; out.id = out.eventId; out.lat = m.lat; out.lon = m.lon;
    } else if (out.cityId !== null) {
      const c = this.world.cities[out.cityId];
      out.kind = 'city'; out.id = out.cityId; out.lat = c.lat; out.lon = c.lon; out.countryId = c.country;
    } else if (out.countryId !== null) { out.kind = 'country'; out.id = out.countryId; }
    return out;
  }

  _tap(x, y, e) {
    const touch = e && e.pointerType !== 'mouse';
    if (this.placement) {
      this._pointer = { x, y };
      const g = this.rig.unproject(x, y);
      this._topDirty = true;
      if (!g || !this.onPick) return;
      const under = this.pickAt(x, y, touch) || {};
      this.onPick({ lat: g.lat, lon: wrapLon(g.lon), cityId: under.cityId ?? null, countryId: under.countryId ?? null, eventId: under.eventId ?? null, kind: 'point', id: null, placement: true });
      return;
    }
    if (this.onPick) this.onPick(this.pickAt(x, y, touch));
  }

  _hover(x, y) {
    if (this.placement) { this._pointer = { x, y }; this._topDirty = true; return; }
    const now = performance.now();
    if (now - (this._hoverAt || 0) < 80) return;
    this._hoverAt = now;
    const p = this.pickAt(x, y);
    this.canvas.style.cursor = p && (p.kind === 'event' || p.kind === 'city') ? 'pointer' : '';
  }

  _leave() { this.canvas.style.cursor = ''; }
}

/** Parallels and meridians every 15°. */
function gridLines() {
  const out = [];
  for (let lon = -180; lon < 180; lon += 15) { const l = []; for (let lat = -90; lat <= 90; lat += 3) l.push(lat, lon); out.push(l); }
  for (let lat = -75; lat <= 75; lat += 15) { const l = []; for (let lon = -180; lon <= 180; lon += 3) l.push(lat, lon); out.push(l); }
  return out;
}
