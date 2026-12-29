// Local cinematic view: a close, film-like picture of one place, built from the world pack
// and driven by the live simulation state (see probe.js for the state → picture mapping).

import * as THREE from 'three';
import { GridRelief, ImageRelief, MarbleTint, loadImageBlob } from './relief.js';
import { describePlace } from './place.js';
import { TerrainModel, VEX } from './terrain-gen.js';
import { Terrain } from './terrain.js';
import { makeGlobalUniforms } from './shaders.js';
import { makeNoiseTexture, makeWaveTexture, makeCityLightsTexture, makePuffTexture } from './textures.js';
import { Probe } from './probe.js';
import { Environment } from './env.js';
import { Sky } from './sky.js';
import { City, CITY_TIERS } from './city.js';
import { Effects, FX_TIERS, emitFromProbe } from './effects.js';
import { Post } from './post.js';
import { Radar, defaultProduct } from './radar.js';
import { CameraRig, MODES } from './camera.js';
import { Hud } from './hud.js';
import { resolveFocus, placeName, eventTitle, collectFacts } from './facts.js';
import { localSolarHours } from './astro.js';
import { clamp, damp, saturate, smoothstep, makeRng, hash01 } from './mathx.js';
import { getLang } from '../i18n.js';

const PATCH_KM = 96;
const SKIRT_KM = 460;
/** Probe values that glide between ticks instead of jumping. */
const SMOOTH = ['snow', 'flood', 'windX', 'windZ', 'windMs', 'rainMmH', 'snowCmH', 'cloudCover', 'storminess', 'whiteout', 'smoke', 'ashAir', 'dust', 'fogDensity',
  'surgeM', 'sunlight', 'heat', 'aurora', 'volPlumeKm', 'volActive', 'volLava', 'volPyro', 'fireFront', 'fireRadius', 'cycX', 'cycZ', 'cycWindMax', 'cycRadius', 'cycEyeKm',
  'quakeMmi', 'dryness', 'tsuHeightM', 'indActive'];
const TIERS = {
  low: { name: 'low', scale: 0.7, max: 1, samples: 0, shadowSteps: 5 },
  mid: { name: 'mid', scale: 1, max: 1.5, samples: 0, shadowSteps: 8 },
  high: { name: 'high', scale: 1, max: 2, samples: 4, shadowSteps: 12 },
};
const SCALES = [0.35, 0.45, 0.55, 0.7, 0.85, 1, 1.25, 1.5, 2];
const TARGET_SLOW_MS = 42, TARGET_FAST_MS = 20;

export class LocalView {
  /**
   * @param {HTMLElement} container
   * @param {{ world: object, assetsBase?: string }} o
   */
  constructor(container, { world, assetsBase = './app/assets/' }) {
    this.container = container;
    this.world = world;
    this.assetsBase = assetsBase;
    this.isOpen = false;
    this.ready = false;             // the scene of the open place is complete
    this.cameraMode = 'aerial';
    this.onExit = null;
    /** Average frame time (ms) and the current quality, for checks. */
    this.stats = { frameMs: 0, tier: '', scale: 0, triangles: 0, calls: 0, buildMs: 0 };
    this.sim = null;
    this._token = 0;
    this._assets = null;
    this._failed = false;
  }

  // ---- public interface ---------------------------------------------------------------------

  open({ sim, lat = 0, lon = 0, eventId, cityId } = {}) {
    if (!sim) return;
    this.close();
    this.isOpen = true;
    this.sim = sim;
    this._request = { lat, lon, eventId, cityId };
    this.target = resolveFocus(this.world, sim, this._request);
    this._eventId = this.target.ev ? this.target.ev.id : -1;
    if (!this.hud) this.hud = new Hud(this.container, { exit: () => this._exit(), camera: (m) => this.setCamera(m), product: (p) => this._setProduct(p) }, MODES);
    this.hud.root.hidden = false;
    this.hud.setMode(this.cameraMode);
    this.hud.progress(0.02);
    this._refreshHud();
    if (!this._keys) {
      this._keys = (e) => {
        if (!this.isOpen || e.defaultPrevented || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target && e.target.tagName)) return;
        if (e.key === 'Escape') this._exit();
      };
      window.addEventListener('keydown', this._keys);
    }
    if (!this._initGl()) { this.hud.progress(1); this.hud.say('noGl'); return; }
    this.hud.say(null);
    this.canvas.style.opacity = '0';
    this.over.style.display = 'none';
    this.resize();
    const token = ++this._token;
    this._build(token).catch((err) => {
      if (token !== this._token) return;
      console.error('[local view] scene failed', err);
      this._disposeScene();
      this.hud.progress(1);
      this.hud.say('failed');
    });
  }

  setSimulation(sim) {
    if (!sim) return;
    this.sim = sim;
    if (!this.isOpen) return;
    if (this.scene) { this.probe.bind(sim); this._pull(true); }
    this._refreshHud();
  }

  setCamera(mode) {
    if (!MODES.includes(mode)) return;
    this.cameraMode = mode;
    if (this.hud) this.hud.setMode(mode);
    if (!this.rig) return;
    this.rig.releaseInput();
    this.rig.setMode(mode, !this.ready);
    this.canvas.style.touchAction = mode === 'free' ? 'none' : '';
    this.canvas.style.cursor = mode === 'free' ? 'grab' : '';
    this.over.style.display = mode === 'radar' && this.ready ? 'block' : 'none';
    if (mode === 'radar' && this.ready) this._refreshRadar();
  }

  /** Coastlines for the radar map, fetched when the radar is first used. */
  async _radarLines() {
    const token = this._token, get = async (f) => { try { const r = await fetch(this.assetsBase + f); return r.ok ? await r.json() : null; } catch { return null; } };
    if (!this._lines) this._lines = Promise.all([get('coast_50m.json'), get('borders_50m.json')]);
    const [coast, borders] = await this._lines;
    if (token !== this._token || !this.radar) return;
    this.radar.setLines(coast, borders);
    if (this.cameraMode === 'radar') this._refreshRadar();
  }

  /** @param {number} dtMs frame time in milliseconds (values below 1 are taken as seconds) */
  update(dtMs) {
    if (!this.isOpen || !this.ready || this._failed) return;
    let dt = (dtMs < 1 ? dtMs : dtMs / 1000) || 0;
    dt = Math.min(dt, 0.25);
    this._quality(dt * 1000);
    this._frame(Math.min(dt, 0.1), dt);
  }

  resize() {
    if (!this.renderer) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth), h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.w = w; this.h = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(this._scale, this.tier.max, Math.max(dpr, this._scale < 1 ? this._scale : 1));
    this.stats.scale = scale;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
    this.post.setSize(w * scale, h * scale, this.tier.samples);
    this.rig.cam.aspect = w / h;
    this.over.width = Math.round(w * dpr); this.over.height = Math.round(h * dpr);
    this._dpr = dpr;
    if (this.ready && this.cameraMode === 'radar') this._refreshRadar();
  }

  close() {
    this._token++;
    this.ready = false;
    if (this.isOpen) {
      this.isOpen = false;
      if (this.hud) this.hud.root.hidden = true;
      if (this.canvas) this.canvas.style.opacity = '0';
      if (this.over) this.over.style.display = 'none';
    }
    this._disposeScene();
  }

  dispose() {
    this.close();
    if (this._keys) window.removeEventListener('keydown', this._keys);
    this._keys = null;
    if (this.hud) { this.hud.dispose(); this.hud = null; }
    if (this.renderer) {
      this.rig.dispose();
      this.post.dispose();
      for (const k of Object.keys(this.shared)) this.shared[k].dispose();
      this.canvas.removeEventListener('webglcontextlost', this._lost);
      this.canvas.removeEventListener('webglcontextrestored', this._restored);
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.canvas.remove(); this.over.remove();
      this.renderer = null;
    }
    this._assets = null; this._lines = null; this._linesFor = null;
  }

  /** What is on screen, from simulation data. */
  describe() {
    const T = this.target;
    if (!T || !this.sim) return { place: { hu: '', en: '' }, lat: 0, lon: 0, event: null, facts: [] };
    const ev = this._event(), nm = placeName(this.world, T.lat, T.lon, T.cityId), title = ev && eventTitle(ev);
    return {
      place: nm.place, region: nm.region, lat: T.lat, lon: T.lon, cityId: T.cityId,
      event: ev ? { id: ev.id, type: ev.type, phase: ev.phase, severity: ev.severity, label: { hu: title.hu, en: title.en }, params: { ...ev.params } } : null,
      facts: collectFacts(this.world, this.sim, T.lat, T.lon, T.cityId, ev),
    };
  }

  // ---- set-up ---------------------------------------------------------------------------------

  _exit() {
    const fn = this.onExit;
    if (fn) fn(); else this.close();
  }

  _initGl() {
    if (this.renderer) return true;
    if (this._noGl) return false;
    try {
      const canvas = document.createElement('canvas');
      canvas.className = 'lv-canvas';
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
      this.canvas = canvas;
      this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;      // the grade writes display values itself
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.renderer.autoClear = true;
      this.renderer.info.autoReset = false;
      this.renderer.setClearColor(0x000000, 1);
      this.over = document.createElement('canvas');
      this.over.className = 'lv-over';
      this.container.insertBefore(this.over, this.container.firstChild);
      this.container.insertBefore(canvas, this.over);
    } catch (err) {
      console.warn('[local view] WebGL unavailable:', err && err.message);
      this.renderer = null;
      this._noGl = true;
      return false;
    }
    this._lost = (e) => { e.preventDefault(); this._failed = true; if (this.hud) this.hud.say('lost'); };
    this._restored = () => {
      this._failed = false;
      if (this.isOpen && this._request) { const m = this.cameraMode; this.open({ sim: this.sim, ...this._request }); this.setCamera(m); }
    };
    this.canvas.addEventListener('webglcontextlost', this._lost);
    this.canvas.addEventListener('webglcontextrestored', this._restored);

    this.tier = TIERS[this._guessTier()];
    this._scale = Math.min(this.tier.scale * Math.max(1, Math.min(window.devicePixelRatio || 1, 1.5)), this.tier.max);
    this.stats.tier = this.tier.name;
    this.shared = { noiseTex: makeNoiseTexture(), waveTex: makeWaveTexture(), lightsTex: makeCityLightsTexture(), puffTex: makePuffTexture() };
    this.post = new Post(this.shared.noiseTex);
    this.rig = new CameraRig(this.canvas);
    this._samples = 0; this._acc = 0; this._cool = 0; this._ups = 0;
    return true;
  }

  _guessTier() {
    const q = new URLSearchParams(location.search).get('localq');
    if (TIERS[q]) return q;
    let gpu = '';
    try {
      const gl = this.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    } catch { /* keep the default */ }
    if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low';
    const mobile = matchMedia('(pointer: coarse)').matches;
    const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
    if (mobile) return mem <= 3 || cores <= 4 ? 'low' : 'mid';
    return cores >= 6 && mem >= 8 ? 'high' : 'mid';
  }

  async _loadAssets() {
    if (!this._assets) {
      this._assets = Promise.all([loadImageBlob(`${this.assetsBase}relief_4096x2048.png`), loadImageBlob(`${this.assetsBase}earth_day.jpg`)]);
    }
    return this._assets;
  }

  async _build(token) {
    const t0 = performance.now(), T = this.target, hud = this.hud;
    const stale = () => token !== this._token;
    const [reliefImg, dayImg] = await this._loadAssets();
    if (stale()) return;
    let relief = null, marble = null;
    try { if (reliefImg) { relief = new ImageRelief(this.world, reliefImg); await relief.prepare(T.lat, T.lon, SKIRT_KM); } } catch (err) { console.warn('[local view] relief image unusable', err); relief = null; }
    try { if (dayImg) { marble = new MarbleTint(dayImg); await marble.prepare(T.lat, T.lon, SKIRT_KM); } } catch { marble = null; }
    if (stale()) return;
    if (!relief) relief = new GridRelief(this.world);
    hud.progress(0.08);

    const place = describePlace(this.world, relief, T.lat, T.lon, { sizeKm: PATCH_KM, cityId: T.cityId });
    const model = new TerrainModel(place, relief, marble);
    // Slices keep the page responsive while the terrain is being computed.
    let slice = performance.now();
    for (const f of model.buildSteps()) {
      if (performance.now() - slice > 26) {
        hud.progress(0.08 + 0.72 * f);
        await new Promise((r) => setTimeout(r));
        if (stale()) return;
        slice = performance.now();
      }
    }
    hud.progress(0.82);
    await new Promise((r) => setTimeout(r));
    if (stale()) return;

    const G = this.globals = makeGlobalUniforms();
    G.uNoise.value = this.shared.noiseTex;
    G.uWaves.value = this.shared.waveTex;
    const scene = this.scene = new THREE.Scene();
    scene.matrixWorldAutoUpdate = false;
    this.place = place; this.model = model;
    const defs = this.tier.name === 'low' ? { LITE: 1 } : {};
    this.terrain = new Terrain(model, G, this.shared, this.tier, defs);
    scene.add(this.terrain.group);
    hud.progress(0.9);
    await new Promise((r) => setTimeout(r));
    if (stale()) return;
    this.city = new City(model, G, this.terrain, this.world, CITY_TIERS[this.tier.name], defs);
    this.env = new Environment(G);
    this.sky = new Sky(G, defs);
    this.fx = new Effects(G, this.shared, FX_TIERS[this.tier.name], defs);
    scene.add(this.city.group, this.sky.group, this.fx.group);
    scene.updateMatrixWorld(true);
    this.city.shadowScene.updateMatrixWorld(true);
    this.radar = new Radar(G, this.shared.noiseTex);

    this.probe = new Probe(this.world, place, model);
    this.probe.setEventId(this._eventId);
    this.probe.bind(this.sim);
    this.v = { ...this.probe.s };
    this.cityVis = this.probe.cities.map((c) => ({ ...c }));
    this.rng = makeRng(place.seed ^ 0x1f1f);
    this.time = 0; this.fade = 0; this.flash = 0; this._bolt = 0; this._quakeT = 0; this._quakeTick = -1; this._drift = [0, 0];
    this.meteor = { t: -1, state: 'none', cloud: 0, cloudH: 1, fade: 1, heat: 0 };
    this._waterY = (x, z) => this._surfaceY(x, z);
    this.rig.setScene({ place, model, groundY: this._waterY });
    this._pull(true);
    this.cityVis = this.probe.cities.map((c) => ({ ...c }));      // open on the present damage, not on a change
    const cyc = this.probe.s.cycActive > 0;
    this.radar.setPlace(this.world, relief, place, this.probe, cyc ? 400 : 200);
    this.radar.setProduct(defaultProduct(this._focusType(), this.probe.s));
    hud.setProduct(this.radar.product);
    this.visMs = this.sim.epochMs;
    this.setCamera(this.cameraMode);         // not ready yet: the first picture is not a transition
    this.ready = true;
    if (this.cameraMode === 'radar') { this.over.style.display = 'block'; this._refreshRadar(); }
    this._frame(0.016, 0.016);
    this.canvas.style.opacity = '1';
    hud.progress(1);
    this.stats.buildMs = Math.round(performance.now() - t0);
  }

  _disposeScene() {
    for (const k of ['terrain', 'city', 'sky', 'fx', 'radar']) { if (this[k]) this[k].dispose(); this[k] = null; }
    this.scene = null; this.globals = null; this.model = null; this.place = null; this.probe = null; this.env = null;
  }

  // ---- simulation → scene ------------------------------------------------------------------------

  _event() {
    const T = this.target;
    if (this._eventId >= 0) { const ev = this.sim.events.get(this._eventId); if (ev) return ev; }
    // Without a chosen event: the strongest one that reaches this place.
    if (this.probe && this.probe.s.topType) { const sl = this.probe.slots[this.probe.s.topType]; if (sl && sl.ev) return sl.ev; }
    if (!this.probe && T.cityId >= 0) { const id = this.sim.cities.lastEvent[T.cityId]; const ev = id >= 0 ? this.sim.events.get(id) : null; if (ev && ev.phase !== 'ended') return ev; }
    return null;
  }

  _focusType() {
    const ev = this._event();
    return ev ? ev.type : this.probe ? this.probe.s.topType : '';
  }

  /** Reads the state of the current tick. */
  _pull(all) {
    if (!this.probe.refresh(all)) return;
    const s = this.probe.s, v = this.v;
    s.focusType = this._focusType();
    const fresh = all && this.time === 0;
    // An effect that just switched on starts at its real place instead of gliding there.
    const snap = fresh || (v.cycActive === 0) !== (s.cycActive === 0) || (v.fireActive === 0) !== (s.fireActive === 0);
    for (const k in s) if (snap || !SMOOTH.includes(k)) v[k] = s[k];
    this.terrain.setFields(this.probe.fieldA, this.probe.fieldB);
    this.rig.frame(s, this.probe);
    // Ground motion: strong at every tick in which the quake is active.
    if (s.quakeActive && s.tick !== this._quakeTick) { this._quakeT = 0; this._quakeTick = s.tick; }
    this._pullMeteor(s);
    this._features(s);
    this._rev = (this._rev || 0) + 1;
    if (this.cameraMode === 'radar' && this.ready) this._refreshRadar();
    this._refreshHud();
  }

  /** Compiles only the parts of the shaders that the present situation needs. */
  _features(s) {
    const set = (mats, name, on) => {
      for (const m of mats) {
        if (!!m.defines[name] === on) continue;
        if (on) m.defines[name] = 1; else delete m.defines[name];
        m.needsUpdate = true;
      }
    };
    const T = this.terrain.materials, A = this.probe.fieldA, B = this.probe.fieldB;
    let burn = s.fireActive > 0;
    for (let i = 0; i < A.length && !burn; i += 4) burn = A[i + 1] > 0.001 || B[i] > 0.001;
    set([...T, ...this.city.materials, ...this.sky.materials, ...this.fx.materials], 'STORMY', s.cycActive > 0 || s.stormActive > 0);
    set(T, 'BURN', burn);
    set(T, 'LAVA', s.volInPatch > 0 && s.volLava > 0);
    set(T, 'IMPACT', s.metActive > 0 || this.probe.craters.length > 0);
  }

  _pullMeteor(s) {
    const m = this.meteor;
    if (!s.metActive) { m.state = 'none'; m.cloud = 0; m.heat = 0; return; }
    m.cloudH = clamp(3.2 * Math.pow(Math.max(0.01, s.metEnergyMt), 0.25), 1.2, 40);
    if (s.metAgeH < 0) m.state = 'approach';
    else if (m.state === 'none' || m.state === 'approach') {
      if (s.metAgeH <= 1.5) { m.state = 'strike'; m.t = -2.2; } else { m.state = 'after'; m.t = 1e4; }
    } else if (s.metAgeH > 3 && m.state === 'strike' && m.t > 30) m.state = 'after';
    m.fade = s.metAgeH < 0 ? 0 : Math.exp(-Math.max(0, s.metAgeH - 2) / 14);
  }

  _refreshHud() {
    if (!this.hud || !this.target || !this.sim) return;
    const T = this.target, ev = this._event();
    let headline = '';
    try {
      // The news desk (if the game runs one) may have a story about this event.
      const desk = window.__ec && window.__ec.game && window.__ec.game.desk;
      if (desk && ev && desk.latest && desk.render) {
        const st = desk.latest(1, { eventId: ev.id })[0];
        const r = st && desk.render(st, getLang());
        headline = (r && (r.lowerThird || r.headline)) || '';
      }
    } catch { /* the headline is optional */ }
    this.hud.update({
      name: placeName(this.world, T.lat, T.lon, T.cityId), event: ev ? { ev, title: eventTitle(ev) } : null,
      facts: collectFacts(this.world, this.sim, T.lat, T.lon, T.cityId, ev), epochMs: this.sim.epochMs, lon: T.lon, headline: typeof headline === 'string' ? headline : '',
    });
  }

  _setProduct(p) {
    if (!this.radar) return;
    this.radar.setProduct(p);
    this.hud.setProduct(p);
    this._refreshRadar();
  }

  _refreshRadar() {
    const r = this.radar;
    if (!r.lines && this._linesFor !== r) { this._linesFor = r; this._radarLines(); }
    r.refresh(this.sim);
    const css = getComputedStyle(document.documentElement);
    const px = (n, d) => { const v = parseFloat(css.getPropertyValue(n)); return Number.isFinite(v) ? v : d; };
    const phone = this.w < 760;
// The HUD box already leaves out the shell's bars and, on phones, an open sheet.
    const box = this.hud.root.getBoundingClientRect(), host = this.container.getBoundingClientRect();
    this._hudH = this.hud.root.clientHeight;
    const low = phone && this._hudH < 480;
    r.layout(this.w, this.h, box.top - host.top + (phone ? (low ? 112 : 130) : 14), host.bottom - box.bottom + (phone ? (low ? 64 : 226) : 66), px('--dock-w', 56));
    const ev = this._event();
    const sl = ev && this.probe.slots[ev.type];
    r.overlay(this.over.getContext('2d'), this._dpr, getLang(), { event: sl && sl.ev === ev && !['heatwave', 'epidemic'].includes(ev.type) ? sl : null });
  }

  /** Water or ground height (m) at a vertex of the terrain mesh; mirrors waterDepth() in shaders.js. */
  _vertexM(k) {
    const m = this.model, e = m.gridElev[k], coast = m.gridCoast[k], sea = this.globals.uSea.value, tsu = this.globals.uTsu.value;
    let lvl = sea.x + sea.y * (coast > 0 ? Math.exp(-coast / sea.z) : 1 / (1 - coast * 0.05));
    if (tsu.w > 0) {
      const behind = -coast - tsu.x, crest = smoothstep(-0.12, 0.3, behind);
      lvl += tsu.y * crest * (0.5 + 0.5 * Math.exp(-Math.max(behind, 0) / 10)) * (coast > 0 ? Math.exp(-coast / 5) : 1);
    }
    return Math.max(e, lvl, e + this.v.flood * 1.7 - m.gridHand[k], e + m.gridRiver[k] * 9 - 3.6);
  }

  /** Scene height (km) of the ground or whatever water stands on it now, as the mesh draws it. */
  _surfaceY(x, z) {
    const m = this.model;
    if (!m.inside(x, z)) return m.groundY(x, z);
    const V = Math.round(Math.sqrt(m.gridElev.length)), N = V - 1;
    const u = clamp(((x + m.half) / m.size) * N, 0, N - 1e-6), w = clamp(((z + m.half) / m.size) * N, 0, N - 1e-6);
    const i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, k = j * V + i;
    const y = (this._vertexM(k) * (1 - a) + this._vertexM(k + 1) * a) * (1 - b) + (this._vertexM(k + V) * (1 - a) + this._vertexM(k + V + 1) * a) * b;
    return (Math.max(y, m.elevAt(x, z)) * VEX) / 1000;
  }

  // ---- frame ------------------------------------------------------------------------------------

  _quality(ms) {
    this.stats.frameMs += (ms - this.stats.frameMs) * 0.08;
    if (this.cameraMode === 'radar' || document.hidden) return;
    this._acc += ms; this._samples++;
    if (this._samples < 24 && this._acc < 2500) return;
    const avg = this._acc / this._samples;
    this._acc = 0; this._samples = 0;
    let i = 0;
    while (i < SCALES.length - 1 && SCALES[i] < this._scale - 0.01) i++;
    const cap = Math.min(this.tier.max, Math.max(1, window.devicePixelRatio || 1));
    if (avg > TARGET_SLOW_MS && i > 0) { this._scale = SCALES[avg > 90 ? Math.max(0, i - 2) : i - 1]; this._ups++; this.resize(); }
    else if (avg < TARGET_FAST_MS && i < SCALES.length - 1 && SCALES[i + 1] <= cap && this._ups < 3) { this._scale = SCALES[i + 1]; this.resize(); }
  }

  _frame(dt, realDt) {
    const sim = this.sim, G = this.globals, P = this.place;
    this._pull(false);
    this.time += dt;
    const time = this.time % 3600, s = this.probe.s, v = this.v;
    G.uTime.value = time;
    const k = damp(1.6, realDt);
    for (let i = 0; i < SMOOTH.length; i++) { const n = SMOOTH[i]; v[n] += (s[n] - v[n]) * k; }
    // The picture's clock glides to the simulation clock; big jumps are taken at once.
    const gap = sim.epochMs - this.visMs;
    this.visMs = Math.abs(gap) > 5 * 3600000 ? sim.epochMs : this.visMs + gap * damp(2.2, realDt);
    const hour = localSolarHours(this.visMs, P.lon0);

    // cities
    const st = this.terrain.cityState;
    for (let i = 0; i < this.cityVis.length; i++) {
      const c = this.probe.cities[i], q = this.cityVis[i], kk = damp(1.1, realDt);
      q.damage += (c.damage - q.damage) * kk; q.power += (c.power - q.power) * damp(2.5, realDt);
      q.displaced += (c.displaced - q.displaced) * kk; q.evacuated += (c.evacuated - q.evacuated) * kk; q.transport += (c.transport - q.transport) * kk;
      q.alert = c.alert;
      // A failing grid flickers.
      const fl = q.power > 0.04 && q.power < 0.85 && hash01(Math.floor(time * 7), i, 5) > 0.93 ? 0.55 : 1;
      st[i].set(q.damage, q.power * fl, c.alert, s.quiet);
    }

    // lightning and flashes
    this.flash *= Math.exp(-dt * 9);
    this._bolt -= dt;
    const bolt = this.sky.bolt;
    if (v.lightningRate > 0 && this.rng() < v.lightningRate * dt) this._strike(v);
    if (this._bolt > 0) bolt.uniforms.uBoltColor.value.set(0.75, 0.85, 1.3, (0.5 + 0.5 * Math.sin(this._bolt * 90)) * saturate(this._bolt * 7) * 5);
    else if (this.meteor.state !== 'strike' || this.meteor.t > 0) bolt.mesh.visible = false;
    const metFlash = this._meteorFrame(dt, v);
    G.uFlash.value.z = this.flash;

    this.env.update(v, this.visMs, P.lat0, P.lon0, this.flash * 0.25 + metFlash * 1.2);

    // air, water, clouds
    const wl = v.windMs || 1, W = G.uWind.value;
    W.set(v.windX / wl, v.windZ / wl, saturate(v.windMs / 34), v.windMs);
    this._drift[0] -= v.windX * 0.006 * dt; this._drift[1] -= v.windZ * 0.006 * dt;
    G.uCloud.value.set(saturate(v.cloudCover), 2.3 + this.model.groundY(0, 0) * 0.8, 1.1 + v.storminess * 1.4, v.storminess);
    G.uCloudMove.value.set(this._drift[0], this._drift[1], v.storminess, 1);
    G.uCyc.value.set(v.cycX, v.cycZ, Math.max(1, v.cycRadius), v.cycActive);
    G.uCyc2.value.set(Math.max(1, v.cycEyeKm), time * 0.04, v.cycHemi, v.cycWindMax);
    G.uStorm.value.set(v.stormX, v.stormZ, Math.max(1, v.stormRadius), v.stormActive);
    // the tsunami front follows the event's arrival time
    const visTick = sim.tick + (this.visMs - sim.epochMs) / 3600000;
    const tsH = this.probe.tsunamiAt(visTick);
    G.uTsu.value.set(s.tsuFrontKm, tsH, s.tsuDrawdown, s.tsuActive);
    G.uSea.value.set(v.seaLevelM, v.surgeM, 3 + v.surgeM * 0.5, VEX / 1000);

    const U = this.terrain.uniforms, night = this.env.night * 0.9 + 0.35 * (1 - this.env.day) + 0.12 * this.env.dim * this.env.day;
    U.uSurface.value.set(saturate(v.rainMmH / 5 + v.flood * 2), v.dryness, night, saturate((-v.temp - 3) / 9));
    if (v.fireActive) U.uFire.value.set(v.fireX, v.fireZ, v.fireRadius, v.fireFront); else U.uFire.value.set(0, 0, 0, 0);
    U.uLava.value.set(v.volX, v.volZ, v.volInPatch ? v.volLava : 0, 2.5 + v.volVei * 0.8);
    const met = this.meteor, hit = met.state === 'after' || (met.state === 'strike' && met.t > 0);
    const front = hit ? clamp(met.t * 1.4 + 0.2, 0.05, v.metBlastKm) : 0;
    U.uBlast.value.set(v.metX, v.metZ, Math.max(front, 0.01), hit ? 1 : 0);
    this.city.uniforms.uBlastB.value.copy(U.uBlast.value);
    let cr = 0, cx = v.metX, cz = v.metZ;
    if (hit) cr = v.metCraterKm; else if (this.probe.craters.length) { const c = this.probe.craters[0]; cr = c.km; cx = c.x; cz = c.z; }
    U.uCrater.value.set(cx, cz, cr / 2, Math.min(cr * 0.16, 2.2) * VEX);

    // matter
    emitFromProbe(this.fx, v, this.probe, P, this._waterY, met);
    for (let i = 0; i < 3; i++) { const t = this.probe.tornadoes[i]; this.fx.funnel(i, t, t.k > 0 ? this.model.groundY(t.x, t.z) : 0, G.uCloud.value.y + 0.2); }

    // camera
    this._quakeT += dt;
    const quake = s.quakeActive ? Math.max(0.16, Math.exp(-Math.pow(Math.max(0, this._quakeT - 5) / 6, 2)) * smoothstep(0, 1.2, this._quakeT)) : 0;
    const blastShake = met.state === 'strike' && met.t > 0 ? Math.exp(-met.t / 5) : 0;
    if (blastShake > quake) v.quakeMmi = Math.max(v.quakeMmi, 8);
    // On phones an open sheet covers the lower half: centre the picture in what is left.
    const free = this.hud.root.clientHeight;
    if (free !== this._freeH || this._freeFor !== this.h) {
      this._freeH = free; this._freeFor = this.h;
      const up = this.w < 760 && free < 480 ? this.h / 2 - (this.hud.root.offsetTop + free / 2) : 0;
      if (up > 0) this.rig.cam.setViewOffset(this.w, this.h, 0, up, this.w, this.h); else this.rig.cam.clearViewOffset();
    }
    this.rig.update(dt, v, Math.max(quake, blastShake));
    const cam = this.rig.cam, cy = cam.position.y;
    this.sky.update(this.env, v, cy);
    this.fx.precipitation(v, cy > G.uCloud.value.y);
    this.city.update(v, this.env, hour, this.cityVis[0], cy - this.model.groundY(0, 0) > 14);

    const R = this.renderer;
    R.info.reset();
    if (this.cameraMode === 'radar') {
      if (this.hud.root.clientHeight !== this._hudH) this._refreshRadar();      // a sheet opened or closed
      R.setRenderTarget(null);
      this.radar.render(R, time);
      return;
    }
    // shadows around what the camera sees
    const n = this.rig.now, gh = cy - this.model.groundY(cam.position.x, cam.position.z), tl = Math.hypot(n.tx - n.x, n.tz - n.z);
    const low = gh < 0.25;
    this.city.uniforms.uClear.value.set(cam.position.x, cam.position.z, gh < 0.04 ? (P.cities.length ? 0.012 : 0.03) : 0, gh < 0.04 ? 0.009 : 0);
    const streets = gh < 2.2 && this.place.cities.length > 0, tm = this.terrain.material;
    if (!!tm.defines.STREETS !== streets) { if (streets) tm.defines.STREETS = 1; else delete tm.defines.STREETS; tm.needsUpdate = true; }
    const reach = low ? 0.75 : clamp(gh * 2.4, 0.8, 9.5), ahead = low ? 0.45 : Math.min(tl, tl > 0 ? 40 : 0);
    const inv = tl > 1e-6 ? 1 / tl : 0;
    this.city.updateShadow(R, n.x + (n.tx - n.x) * inv * ahead, n.z + (n.tz - n.z) * inv * ahead, reach, this.env.shadowLight, Math.round((this.cityVis[0] ? this.cityVis[0].damage : 0) * 60) + (hit ? Math.round(Math.min(front, 60)) : 0) + Math.round((this.probe.cities[0] ? this.probe.cities[0].displaced : 0) * 40));

    R.setRenderTarget(this.post.rt);
    R.clear();
    R.render(this.scene, cam);
    this.stats.triangles = R.info.render.triangles; this.stats.calls = R.info.render.calls;

    this.fade = Math.min(1, this.fade + realDt * 1.1);
    const f = this.post.final.uniforms, e = this.env;
    f.uTime.value = time; f.uFade.value = this.fade;
    f.uGrade.value.set(e.warm, e.dim, v.heat * e.day * (gh < 3 ? 1 : 0.3), metFlash * 1.5 + this.flash * 0.02);
    const pitch = Math.asin(clamp(cam.matrixWorld.elements[9], -1, 1));      // +z axis of the camera
    f.uLens.value.set(0.5, this.cameraMode === 'satellite' ? 0.75 : 0.5, 0.028, 0.5 + pitch / ((cam.fov * Math.PI) / 180));
    this.post.render(R, e.exposure);
  }

  _strike(v) {
    const rng = this.rng, G = this.globals, cam = this.rig.now;
    // Strikes fall where the storm is: around the view, 2–14 km away in front of the camera.
    const a = Math.atan2(cam.tz - cam.z, cam.tx - cam.x) + rng.range(-0.75, 0.75), d = rng.range(2.5, 14);
    let x = clamp(cam.x + Math.cos(a) * d, -46, 46), z = clamp(cam.z + Math.sin(a) * d, -46, 46), top = G.uCloud.value.y + 0.3;
    if (v.volPlumeKm > 0 && v.volInPatch && v.volVei >= 4 && rng() < 0.75) { x = v.volX + rng.range(-1.5, 1.5); z = v.volZ + rng.range(-1.5, 1.5); top = v.volPlumeKm * 0.55; }
    this.flash = rng.range(0.6, 1.3);
    G.uFlash.value.set(x, z, this.flash, top);
    if (rng() < 0.72) { this.sky.bolt.strike(rng, x, z, this._surfaceY(x, z), top); this._bolt = rng.range(0.16, 0.32); }
  }

  /** Impact sequence: trail, flash, fireball, cloud. Returns the white-out of the flash. */
  _meteorFrame(dt, v) {
    const m = this.meteor, ball = this.fx.ball, B = this.fx.ballU;
    ball.visible = false;
    if (m.state === 'none' || m.state === 'approach') { m.cloud = 0; return 0; }
    m.t += dt;
    const H = m.cloudH, gy = this.model.groundY(v.metX, v.metZ), air = v.metAirburst ? H * 0.8 : 0;
    if (m.t < 0) {
      const ev = this.probe.slots.meteor_impact.ev, ang = (((ev && ev.params.angleDeg) || 45) * Math.PI) / 180, az = hash01(ev ? ev.id : 0, 8, this.place.seed) * 6.283;
      const L = 70, u = -m.t / 2.2, ca = Math.cos(ang), sa = Math.sin(ang);
      const hx = v.metX + Math.cos(az) * ca * L * u, hz = v.metZ + Math.sin(az) * ca * L * u, hy = gy + air + sa * L * u;
      const tl = 16;
      this.sky.bolt.trail(hx + Math.cos(az) * ca * tl, hy + sa * tl, hz + Math.sin(az) * ca * tl, hx, hy, hz, 3.5);
      this.sky.bolt.uniforms.uBoltColor.value.set(3, 1.8, 0.9, 1.6);
      ball.visible = true;
      B.uBall.value.set(hx, hy, hz, H * 0.5 + 0.6); B.uBallC.value.set(5, 3, 1.6, 1);
      m.cloud = 0;
      return 0;
    }
    m.cloud = 1 - Math.exp(-m.t / 9);
    m.heat = Math.exp(-m.t / 10);
    if (m.state === 'after') { m.cloud = 1; m.heat = 0; return 0; }
    const fb = Math.exp(-m.t / 3.2);
    if (fb > 0.02) {
      ball.visible = true;
      const r = H * (0.45 + 1.1 * (1 - Math.exp(-m.t * 1.6)));
      B.uBall.value.set(v.metX, gy + air + H * 0.12 + m.t * H * 0.02, v.metZ, r * 1.5);
      B.uBallC.value.set(9 * fb, 4.6 * fb * fb ** 0.3, 1.9 * fb * fb, saturate(1.6 - m.t * 0.35));
    }
    return Math.exp(-m.t * 2.6);
  }
}
