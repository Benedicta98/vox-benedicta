// Reads the simulation for one place and turns it into the numbers that drive the local
// view. This is the ONLY place where the cinematic layer touches simulation state, and it
// only reads. Every visual effect takes its intensity from a value computed here, and each
// of those is a function of event parameters, grid fields, city / country columns or
// globals — never of anything invented by the renderer.
//
// The probe is refreshed when the simulation tick changes (or the Simulation object is
// replaced); per-frame animation interpolates between refreshes.

import { clamp, saturate, smoothstep, lerp, DEG, KM_PER_DEG, hash01 } from './mathx.js';

/** Field texture resolution over the patch (grid points, edges included). */
export const FIELD_N = 8;

const PHASE_ACTIVE = { forecast: 0, onset: 0.75, peak: 1, decay: 0.45, recovery: 0, ended: 0 };
const PHASE_LINGER = { forecast: 0, onset: 0.75, peak: 1, decay: 0.6, recovery: 0.15, ended: 0 };

const EARTH_R = 6371.0088;

function haversineKm(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * DEG, p2 = lat2 * DEG;
  const dp = p2 - p1, dl = (lon2 - lon1) * DEG;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(a)));
}

function bearingRad(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * DEG, p2 = lat2 * DEG, dl = (lon2 - lon1) * DEG;
  return Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl));
}

const HAZARD_TYPES = [
  'earthquake', 'volcanic_eruption', 'tsunami', 'landslide', 'subsidence', 'tropical_cyclone', 'tornado_outbreak',
  'thunderstorm', 'heatwave', 'cold_wave', 'blizzard', 'drought', 'wildfire', 'flood', 'meteor_impact', 'solar_storm',
  'geomagnetic_storm', 'cosmic_event', 'blackout', 'industrial_accident', 'epidemic', 'health_system_overload',
  'water_crisis', 'comms_outage',
];
const GLOBAL_TYPES = { solar_storm: 1, geomagnetic_storm: 1, cosmic_event: 1, climate_shift: 1 };
const DEFAULT_RADIUS = {
  earthquake: 250, volcanic_eruption: 60, tsunami: 400, landslide: 15, subsidence: 12, tornado_outbreak: 60, wildfire: 30,
  meteor_impact: 80, industrial_accident: 25, epidemic: 300, health_system_overload: 400, lightning_strike: 5,
};

function makeSlot() {
  return { ev: null, x: 0, z: 0, dist: 0, k: 0, radius: 0, phaseK: 0, ageH: 0, inPatch: false };
}

export class Probe {
  /**
   * @param {import('../../../sim/world/world.js').World} world
   * @param {object} place     from describePlace()
   * @param {object} terrain   TerrainModel (for coast queries)
   */
  constructor(world, place, terrain) {
    this.world = world;
    this.place = place;
    this.terrain = terrain;
    this.sim = null;
    this.lastTick = -1;
    this.eventId = -1;
    this.revision = 0;

    const n = FIELD_N * FIELD_N * 4;
    /** snow (cm), burned (0..1), ash (mm), flood (m) */
    this.fieldA = new Float32Array(n);
    /** fire (0..1), smoke (0..1), soil (0..1), precip (mm/day) */
    this.fieldB = new Float32Array(n);

    this.slots = {};
    for (const t of HAZARD_TYPES) this.slots[t] = makeSlot();
    this.tornadoes = [makeSlot(), makeSlot(), makeSlot()];
    this.craters = [];

    this.cities = place.cities.map((c) => ({
      id: c.id, damage: 0, power: 1, alert: 0, evacuated: 0, displaced: 0, water: 1, comms: 1, transport: 1, health: 1, injured: 0,
    }));

    /** Everything the renderer needs, in one flat object (see refresh()). */
    this.s = {
      tick: 0, epochMs: 0,
      // fields at the focus
      temp: 15, tempAnom: 0, precip: 0, windU: 0, windV: 0, soil: 0.5, snow: 0, flood: 0, fire: 0, burned: 0, smoke: 0,
      ash: 0, ashAir: 0, shake: 0, contam: 0,
      // globals
      sunlight: 1, kp: 1, seaLevelM: 0,
      // country cues
      hospRatio: 0, npi: 0, epiPrev: 0,
      // derived drivers
      windX: 0, windZ: 0, windMs: 0,          // local surface wind vector (scene axes) and speed
      rainMmH: 0, snowCmH: 0, hailCm: 0,
      cloudCover: 0, storminess: 0,
      lightningRate: 0,                         // flashes per second
      quakeMmi: 0, quakeActive: 0, dust: 0,
      fogDensity: 0.012, whiteout: 0,
      heat: 0, cold: 0, dryness: 0,
      aurora: 0,
      surgeM: 0,
      tsuActive: 0, tsuFrontKm: 99, tsuHeightM: 0, tsuDrawdown: 0,
      cycActive: 0, cycX: 0, cycZ: 0, cycRadius: 0, cycEyeKm: 0, cycWindMax: 0, cycCategory: 0, cycHemi: 1,
      stormActive: 0, stormX: 0, stormZ: 0, stormRadius: 0,
      volActive: 0, volX: 0, volZ: 0, volPlumeKm: 0, volVei: 0, volUnrest: 0, volLava: 0, volPyro: 0, volInPatch: 0,
      fireActive: 0, fireX: 0, fireZ: 0, fireRadius: 0, fireFront: 0,
      metActive: 0, metX: 0, metZ: 0, metAgeH: 1e6, metEnergyMt: 0, metAirburst: 0, metCraterKm: 0, metApproach: 0, metBlastKm: 0,
      indActive: 0, indX: 0, indZ: 0, indSeverity: 0, indKind: 0,
      slideActive: 0, slideX: 0, slideZ: 0,
      quiet: 0,
      topType: '', topK: 0,
    };
  }

  setEventId(id) {
    this.eventId = id == null ? -1 : id;
    this.lastTick = -1;
  }

  bind(sim) {
    this.sim = sim;
    this.lastTick = -1;
  }

  /** Bilinear sample of a grid field between cell centres. */
  field(arr, lat, lon) {
    const g = this.world.grid;
    const fy = (90 - lat) / g.cellDeg - 0.5, fx = (lon + 180) / g.cellDeg - 0.5;
    const r0 = Math.floor(fy), c0 = Math.floor(fx);
    const ty = fy - r0, tx = fx - c0;
    const ra = clamp(r0, 0, g.h - 1), rb = clamp(r0 + 1, 0, g.h - 1);
    const ca = ((c0 % g.w) + g.w) % g.w, cb = (ca + 1) % g.w;
    const a = arr[ra * g.w + ca] + (arr[ra * g.w + cb] - arr[ra * g.w + ca]) * tx;
    const b = arr[rb * g.w + ca] + (arr[rb * g.w + cb] - arr[rb * g.w + ca]) * tx;
    return a + (b - a) * ty;
  }

  /** Returns true when the state was recomputed. */
  refresh(force = false) {
    const sim = this.sim;
    if (!sim) return false;
    if (!force && sim.tick === this.lastTick) return false;
    this.lastTick = sim.tick;
    this.revision++;
    const P = this.place, s = this.s, F = sim.fields, G = sim.globals;
    const lat0 = P.lat0, lon0 = P.lon0;
    s.tick = sim.tick;
    s.epochMs = sim.epochMs;

    // ---- fields at the focus ----------------------------------------------------------------
    s.temp = this.field(F.temp, lat0, lon0);
    s.tempAnom = this.field(F.tempAnom, lat0, lon0);
    s.precip = Math.max(0, this.field(F.precip, lat0, lon0));
    s.windU = this.field(F.windU, lat0, lon0);
    s.windV = this.field(F.windV, lat0, lon0);
    s.soil = saturate(this.field(F.soil, lat0, lon0));
    s.snow = Math.max(0, this.field(F.snow, lat0, lon0));
    s.flood = Math.max(0, this.field(F.flood, lat0, lon0));
    s.fire = saturate(this.field(F.fire, lat0, lon0));
    s.burned = saturate(this.field(F.burned, lat0, lon0));
    s.smoke = saturate(this.field(F.smoke, lat0, lon0));
    s.ash = Math.max(0, this.field(F.ash, lat0, lon0));
    s.ashAir = saturate(this.field(F.ashAir, lat0, lon0));
    s.shake = Math.max(0, this.field(F.shake, lat0, lon0));
    s.contam = saturate(this.field(F.contam, lat0, lon0));
    s.sunlight = clamp(G.sunlight ?? 1, 0, 1.2);
    s.kp = G.kp ?? 1;
    s.seaLevelM = G.seaLevelM ?? 0;

    // ---- field textures over the patch --------------------------------------------------------
    const A = this.fieldA, B = this.fieldB;
    let floodMax = 0, floodCoast = 0;
    for (let j = 0; j < FIELD_N; j++) {
      const z = -P.half + (j / (FIELD_N - 1)) * P.sizeKm;
      const lat = P.latOf(z);
      for (let i = 0; i < FIELD_N; i++) {
        const x = -P.half + (i / (FIELD_N - 1)) * P.sizeKm;
        const lon = P.lonOf(x);
        const k = (j * FIELD_N + i) * 4;
        const fl = Math.max(0, this.field(F.flood, lat, lon));
        A[k] = Math.max(0, this.field(F.snow, lat, lon));
        A[k + 1] = saturate(this.field(F.burned, lat, lon));
        A[k + 2] = Math.max(0, this.field(F.ash, lat, lon));
        A[k + 3] = fl;
        B[k] = saturate(this.field(F.fire, lat, lon));
        B[k + 1] = saturate(this.field(F.smoke, lat, lon));
        B[k + 2] = saturate(this.field(F.soil, lat, lon));
        B[k + 3] = Math.max(0, this.field(F.precip, lat, lon));
        if (fl > floodMax) floodMax = fl;
      }
    }
    // Flood water in the raw cells that touch the coast inside the patch (surge / tsunami).
    const grid = this.world.grid, L = this.world.layers;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cell = grid.index(lat0 + j * 0.45, lon0 + i * 0.45 / Math.max(0.2, Math.cos(lat0 * DEG)));
        const lf = L.landFrac[cell];
        if (lf > 8 && lf < 250 || (L.coastDistKm && L.coastDistKm[cell] === 0)) floodCoast = Math.max(floodCoast, F.flood[cell]);
      }
    }

    // ---- cities & country -----------------------------------------------------------------------
    const C = sim.cities;
    for (let i = 0; i < this.cities.length; i++) {
      const c = this.cities[i], id = c.id;
      const pop = Math.max(1, C.pop[id]);
      c.damage = saturate(C.damage[id]);
      c.power = saturate(C.power[id]);
      c.alert = C.alert[id];
      c.evacuated = saturate(C.evacuated[id] / pop);
      c.displaced = saturate(C.displaced[id] / pop);
      c.injured = saturate(C.injured[id] / pop);
      c.water = saturate(C.water[id]);
      c.comms = saturate(C.comms[id]);
      c.transport = saturate(C.transport[id]);
      c.health = saturate(C.health[id]);
    }
    const country = this.cities.length ? P.cities[0].country : P.country;
    if (country >= 0) {
      const K = sim.countries;
      s.hospRatio = K.hospCap[country] > 0 ? K.hospLoad[country] / K.hospCap[country] : 0;
      s.npi = saturate(K.npi[country]);
      s.epiPrev = saturate(K.epiPrev[country]);
    } else {
      s.hospRatio = 0; s.npi = 0; s.epiPrev = 0;
    }

    // ---- events ---------------------------------------------------------------------------------
    for (const t of HAZARD_TYPES) { const sl = this.slots[t]; sl.ev = null; sl.k = 0; sl.inPatch = false; }
    let topK = 0, topType = '';
    const active = sim.events.active;
    for (let n = 0; n < active.length; n++) {
      const ev = active[n];
      const slot = this.slots[ev.type];
      if (!slot) continue;
      let d = 0, x = 0, z = 0, k;
      const R = ev.radiusKm || (ev.params && ev.params.radiusKm) || DEFAULT_RADIUS[ev.type] || 100;
      if (GLOBAL_TYPES[ev.type]) {
        k = Math.max(0.05, ev.severity);
      } else {
        d = haversineKm(lat0, lon0, ev.lat, ev.lon);
        const b = bearingRad(lat0, lon0, ev.lat, ev.lon);
        x = d * Math.sin(b);
        z = -d * Math.cos(b);
        const reach = 1 - smoothstep(R, R + P.half * 1.5 + 20, d);
        if (reach <= 0 && ev.id !== this.eventId) continue;
        k = Math.max(0.02, ev.severity) * Math.max(reach, 0.001);
      }
      if (ev.id === this.eventId) k += 10;       // the event the player came for always wins its slot
      if (ev.type === 'tornado_outbreak' || k > slot.k) {
        if (k > slot.k) {
          slot.ev = ev; slot.x = x; slot.z = z; slot.dist = d; slot.k = k; slot.radius = R;
          slot.phaseK = PHASE_ACTIVE[ev.phase] ?? 0;
          slot.ageH = sim.tick - ev.startTick;
          slot.inPatch = Math.abs(x) < P.half && Math.abs(z) < P.half;
        }
      }
      const kk = k > 10 ? k - 10 : k;
      const shown = kk * (PHASE_LINGER[ev.phase] ?? 0);
      if (shown > topK && ev.type !== 'health_system_overload') { topK = shown; topType = ev.type; }
    }
    s.topType = topType;
    s.topK = topK;

    this._derive(sim, floodMax, floodCoast);
    return true;
  }

  // Turns raw state into effect drivers. Each block names the simulation values it uses.
  _derive(sim, floodMax, floodCoast) {
    const s = this.s, S = this.slots, P = this.place;
    const lat0 = P.lat0;

    // -- wind: fields.windU/V (+ cyclone / storm / blizzard below). Scene: +X east, +Z south.
    let wx = s.windU, wz = -s.windV;
    let rain = s.precip / 24;                      // mm/h mean from fields.precip (mm/day)
    let snowRate = 0, hail = 0, cover = 1 - Math.exp(-s.precip / 9), stormy = 0, lightning = 0, whiteout = 0;

    // -- tropical cyclone: params.maxWindMs / category / radiusKm, event position
    const cy = S.tropical_cyclone;
    s.cycActive = 0;
    if (cy.ev && cy.phaseK > 0) {
      const p = cy.ev.params;
      const cat = p.category ?? 1;
      const vmax = p.maxWindMs ?? (30 + 9 * cat);
      const gale = p.radiusKm || cy.ev.radiusKm || 250;
      const rmw = clamp(12 + gale * 0.07 + (5 - cat) * 3, 14, 60);
      const d = cy.dist;
      const v = d < rmw ? vmax * Math.pow(d / rmw, 1.4) : vmax * Math.pow(rmw / d, 0.6);
      const within = 1 - smoothstep(gale * 0.9, gale * 1.5, d);
      s.cycActive = cy.phaseK;
      s.cycX = cy.x; s.cycZ = cy.z; s.cycRadius = gale; s.cycEyeKm = rmw * 0.55; s.cycWindMax = vmax; s.cycCategory = cat;
      s.cycHemi = lat0 >= 0 ? 1 : -1;
      if (d > 0.5) {
        // tangential flow (counter-clockwise in the north) with some inflow
        const ux = cy.x / d, uz = cy.z / d;          // from the place toward the centre
        const tx = -uz * s.cycHemi, tz = ux * s.cycHemi;
        const vv = v * within * cy.phaseK;
        wx += (tx * 0.9 + ux * 0.35) * vv;
        wz += (tz * 0.9 + uz * 0.35) * vv;
      }
      const eye = smoothstep(s.cycEyeKm * 0.6, s.cycEyeKm * 1.5, d);
      const band = eye * within * cy.phaseK;
      rain += band * (10 + 9 * cat) * (0.35 + 0.65 * Math.exp(-Math.max(0, d - rmw) / (gale * 0.35)));
      cover = Math.max(cover, band);
      stormy = Math.max(stormy, band * (0.5 + 0.1 * cat));
      lightning += band * 0.04 * (1 + cat * 0.3) * Math.exp(-Math.max(0, d - rmw) / 60);
    }

    // -- thunderstorm complex: params.rainMmH / gustMs / hailCm / radiusKm
    const ts = S.thunderstorm;
    s.stormActive = 0;
    if (ts.ev && ts.phaseK > 0) {
      const p = ts.ev.params;
      const R = p.radiusKm || ts.ev.radiusKm || 150;
      const prox = (1 - smoothstep(R * 0.55, R * 1.05, ts.dist)) * ts.phaseK;
      s.stormActive = ts.phaseK * Math.max(0.3, ts.ev.severity * 2);
      s.stormX = ts.x; s.stormZ = ts.z; s.stormRadius = R;
      rain += prox * (p.rainMmH ?? 40) * 0.6;
      hail = prox * (p.hailCm ?? 0) * smoothstep(0.5, 1, prox);
      const gust = (p.gustMs ?? 25) * prox * 0.6;
      const wl = Math.hypot(wx, wz) || 1;
      wx += (wx / wl) * gust; wz += (wz / wl) * gust;
      cover = Math.max(cover, prox);
      stormy = Math.max(stormy, prox * (0.6 + 0.4 * saturate((p.rainMmH ?? 40) / 100)));
      lightning += prox * (0.12 + 0.5 * saturate(ts.ev.severity * 2.5) + 0.25 * saturate((p.gustMs ?? 25) / 60));
    }

    // -- tornado outbreak: params.maxEf / count; funnels at seeded spots inside the footprint
    for (const t of this.tornadoes) { t.ev = null; t.k = 0; }
    const to = S.tornado_outbreak;
    if (to.ev && to.phaseK > 0) {
      const p = to.ev.params;
      const count = Math.max(1, Math.min(3, Math.round(p.count ?? 1)));
      const spread = Math.min(to.radius, P.half * 0.45);
      for (let i = 0; i < count; i++) {
        const t = this.tornadoes[i];
        const a = hash01(to.ev.id, i * 7 + 1, P.seed) * Math.PI * 2;
        const r = i === 0 ? Math.min(spread, 3.5) * (0.6 + 0.4 * hash01(to.ev.id, 5, P.seed)) : spread * (0.35 + 0.6 * hash01(to.ev.id, i * 7 + 2, P.seed));
        t.ev = to.ev;
        t.x = to.x + Math.cos(a) * r; t.z = to.z + Math.sin(a) * r;
        t.k = to.phaseK * saturate(((p.maxEf ?? 2) + 1 - i * 0.8) / 6);
        t.radius = 0.05 + 0.07 * ((p.maxEf ?? 2) - i * 0.5);
        t.inPatch = Math.abs(t.x) < P.half && Math.abs(t.z) < P.half;
        if (!t.inPatch) t.k = 0;
      }
      const prox = (1 - smoothstep(to.radius * 0.6, to.radius * 1.3 + 20, to.dist)) * to.phaseK;
      cover = Math.max(cover, prox * 0.95);
      stormy = Math.max(stormy, prox * 0.9);
      rain += prox * 12;
      lightning += prox * 0.25;
      hail = Math.max(hail, prox * 2);
    }

    // -- blizzard: params.snowCm / windMs / durationDays / radiusKm
    const bz = S.blizzard;
    if (bz.ev && bz.phaseK > 0) {
      const p = bz.ev.params;
      const R = p.radiusKm || bz.ev.radiusKm || 500;
      const prox = (1 - smoothstep(R * 0.7, R * 1.15, bz.dist)) * bz.phaseK;
      snowRate += prox * (p.snowCm ?? 60) / Math.max(12, (p.durationDays ?? 3) * 24) * 2.5;
      const wv = (p.windMs ?? 22) * prox;
      const wl = Math.hypot(wx, wz) || 1;
      wx += (wx / wl) * wv; wz += (wz / wl) * wv;
      cover = Math.max(cover, prox);
      whiteout = prox * saturate((p.windMs ?? 22) / 30) * saturate((p.snowCm ?? 60) / 80 + 0.3);
    }

    // Precipitation falls as snow when the air is cold (fields.temp).
    const snowFrac = 1 - smoothstep(-1.5, 2, s.temp);
    if (snowFrac > 0) { snowRate += rain * snowFrac * 1.0; rain *= 1 - snowFrac; hail *= 1 - snowFrac; }

    s.windX = wx; s.windZ = wz; s.windMs = Math.hypot(wx, wz);
    s.rainMmH = rain; s.snowCmH = snowRate; s.hailCm = hail;
    s.cloudCover = saturate(cover); s.storminess = saturate(stormy);
    s.whiteout = saturate(whiteout);

    // -- earthquake: fields.shake (MMI) at the place; shaking while the event is in onset/peak
    const q = S.earthquake;
    s.quakeMmi = s.shake;
    s.quakeActive = 0;
    if (q.ev) {
      const p = q.ev.params;
      // If the module has not written the shake field yet, estimate MMI from magnitude and distance.
      const est = p.maxMmi != null && q.dist < 15 ? p.maxMmi : 1.5 * (p.magnitude ?? 6) - 0.5 - 3.2 * Math.log10(Math.hypot(q.dist, p.depthKm ?? 15) + 12);
      s.quakeMmi = Math.max(s.shake, clamp(est, 0, 12));
      s.quakeActive = q.ev.phase === 'onset' || q.ev.phase === 'peak' ? 1 : 0;
    }
    // Dust over damaged districts: cities.damage while the ground is (or has just been) moving.
    let dmg = 0;
    for (const c of this.cities) dmg = Math.max(dmg, c.damage);
    const fresh = q.ev ? (q.ev.phase === 'onset' || q.ev.phase === 'peak' ? 1 : q.ev.phase === 'decay' ? 0.5 : q.ev.phase === 'recovery' ? Math.exp(-(sim.tick - q.ev.phaseTick) / 18) * 0.4 : 0) : 0;
    s.dust = dmg * fresh;

    // -- volcano: params.plumeKm / vei, phase; fields.ash / ashAir for fallout and sky
    const vo = S.volcanic_eruption;
    s.volActive = 0; s.volUnrest = 0; s.volLava = 0; s.volPyro = 0; s.volPlumeKm = 0; s.volInPatch = 0;
    if (vo.ev) {
      const p = vo.ev.params;
      const vei = p.vei ?? 3;
      s.volX = vo.x; s.volZ = vo.z; s.volVei = vei; s.volInPatch = vo.inPatch ? 1 : 0;
      // Snap to the listed volcano when the event names one that stands in the patch.
      for (const v of this.terrain.volcanoes) {
        if ((p.volcanoId != null && v.id === p.volcanoId) || Math.hypot(v.x - vo.x, v.z - vo.z) < 6) { s.volX = v.x; s.volZ = v.z; s.volInPatch = 1; break; }
      }
      const act = PHASE_ACTIVE[vo.ev.phase] ?? 0;
      s.volActive = act;
      s.volUnrest = vo.ev.phase === 'forecast' ? 1 : vo.ev.phase === 'recovery' ? 0.4 : 0;
      s.volPlumeKm = (p.plumeKm ?? (2 + vei * 4.2)) * (0.35 + 0.65 * act) * (act > 0 ? 1 : 0);
      s.volLava = act * saturate(0.35 + vei * 0.12);
      s.volPyro = act * saturate((vei - 3) / 3);
      if (act > 0 && vei >= 4) lightning += 0.1 * act * (vo.dist < 60 ? 1 : 0);
    }
    s.lightningRate = lightning;

    // -- tsunami: ev.threats (arrival ticks), params.maxRunupM, fields.flood on the coast
    const tsu = S.tsunami;
    s.tsuActive = 0; s.tsuFrontKm = 99; s.tsuHeightM = 0; s.tsuDrawdown = 0;
    this.tsuEta = NaN; this.tsuLevel = 0;
    if (tsu.ev) {
      const ev = tsu.ev, p = ev.params;
      let eta = NaN, level = 0;
      const threats = ev.threats || [];
      for (let i = 0; i < threats.length; i++) {
        const th = threats[i];
        for (let c = 0; c < this.cities.length; c++) {
          if (this.cities[c].id === th.city && (Number.isNaN(eta) || c === 0)) { eta = th.eta; level = th.level; }
        }
      }
      if (Number.isNaN(eta)) {
        // No per-city forecast: time the wave from the event phase.
        if (ev.phase === 'forecast') eta = sim.tick + 3;
        else if (ev.phase === 'onset') eta = ev.phaseTick + 1;
        else eta = ev.phaseTick - (ev.phase === 'peak' ? 0 : 3);
        level = clamp(ev.severity * 1.6, 0.25, 1);
      }
      const run = p.maxRunupM ?? (p.sourceAmplitudeM ?? 5) * 1.5;
      this.tsuEta = eta;
      this.tsuLevel = level;
      s.tsuHeightM = Math.max(floodCoast, run * clamp(level, 0.15, 1));
      s.tsuActive = ev.phase === 'recovery' ? 0 : 1;
    }

    // -- storm surge: fields.flood on coastal cells, else estimated from the local cyclone wind
    s.surgeM = 0;
    if (s.cycActive > 0) {
      const onshore = s.windMs;
      s.surgeM = Math.max(floodCoast, 0.0022 * onshore * onshore * s.cycActive);
    } else if (!tsu.ev && floodCoast > 0 && S.flood.ev && S.flood.ev.params.kind === 'coastal') {
      s.surgeM = floodCoast;
    }
    s.floodMax = floodMax;

    // -- wildfire: fields.fire / burned (+ event position and params.areaKm2 for the local front)
    const wf = S.wildfire;
    s.fireActive = 0; s.fireRadius = 0; s.fireFront = 0;
    if (wf.ev) {
      const area = wf.ev.params.areaKm2 ?? wf.ev.params.startSizeKm2 ?? 20;
      s.fireX = wf.x; s.fireZ = wf.z;
      s.fireRadius = Math.sqrt(area / Math.PI);
      s.fireFront = PHASE_ACTIVE[wf.ev.phase] ?? 0;
      s.fireActive = 1;
    }

    // -- meteor: params.energyMt / craterKm / airburst; timing from the event phase
    const me = S.meteor_impact;
    s.metActive = 0; s.metApproach = 0; s.metAgeH = 1e6;
    if (me.ev) {
      const p = me.ev.params, ev = me.ev;
      s.metActive = 1;
      s.metX = me.x; s.metZ = me.z;
      s.metEnergyMt = p.energyMt ?? 1;
      s.metAirburst = p.airburst ? 1 : 0;
      s.metCraterKm = p.airburst ? 0 : (p.craterKm ?? 0);
      s.metBlastKm = clamp(2.2 * Math.cbrt(Math.max(0.001, s.metEnergyMt)), 0.5, 400);   // ~5 psi overpressure radius
      if (ev.phase === 'forecast') { s.metApproach = 1; s.metAgeH = -1; }
      else s.metAgeH = sim.tick - ev.phaseTick + (ev.phase === 'onset' ? 0 : ev.phase === 'peak' ? 1 : 6);
    }
    // Craters of finished impacts stay in the landscape.
    this.craters.length = 0;
    if (!me.ev || s.metCraterKm <= 0) {
      const arch = sim.events.archive;
      for (let i = arch.length - 1; i >= 0 && this.craters.length < 1; i--) {
        const ev = arch[i];
        if (ev.type !== 'meteor_impact' || !ev.params || !(ev.params.craterKm > 0)) continue;
        const d = haversineKm(lat0, P.lon0, ev.lat, ev.lon);
        if (d > P.half * 1.3) continue;
        const b = bearingRad(lat0, P.lon0, ev.lat, ev.lon);
        this.craters.push({ x: d * Math.sin(b), z: -d * Math.cos(b), km: ev.params.craterKm });
      }
    }

    // -- industrial accident: params.kind / severity at the event position
    const ind = S.industrial_accident;
    s.indActive = 0;
    if (ind.ev && ind.inPatch) {
      const p = ind.ev.params;
      s.indActive = PHASE_LINGER[ind.ev.phase] ?? 0;
      s.indX = ind.x; s.indZ = ind.z;
      s.indSeverity = p.severity ?? ind.ev.severity;
      s.indKind = ['chemical', 'nuclear', 'dam_failure', 'oil_spill', 'explosion'].indexOf(p.kind || 'chemical');
    }

    // -- landslide: scar position
    const ls = S.landslide;
    s.slideActive = 0;
    if (ls.ev && ls.inPatch) { s.slideActive = PHASE_LINGER[ls.ev.phase] ?? 0; s.slideX = ls.x; s.slideZ = ls.z; }

    // -- heat / cold / drought: fields.temp & tempAnom, soil; heatwave & drought events sharpen them
    const hw = S.heatwave, cw = S.cold_wave, dr = S.drought;
    s.heat = saturate((s.temp - 31) / 12 + (hw.ev ? hw.phaseK * 0.35 * saturate(hw.k > 10 ? 1 : hw.k * 3) : 0) + saturate(s.tempAnom / 25));
    s.cold = saturate((-8 - s.temp) / 20 + (cw.ev ? cw.phaseK * 0.3 : 0));
    s.dryness = saturate(1 - s.soil * 2 + (dr.ev ? (dr.ev.params.soilDeficit ?? dr.ev.params.intensity ?? 0.5) * 0.4 * (PHASE_LINGER[dr.ev.phase] ?? 0) : 0));

    // -- aurora: globals.kp (or the geomagnetic storm's params) and the latitude
    const gm = S.geomagnetic_storm;
    const kp = Math.max(s.kp, gm.ev && gm.phaseK > 0 ? (gm.ev.params.kp ?? 7) * (0.6 + 0.4 * gm.phaseK) : 0);
    const boundary = gm.ev && gm.ev.params.auroraLat != null ? gm.ev.params.auroraLat : 67 - 2.6 * kp;
    s.auroraBoundary = boundary;
    s.aurora = smoothstep(boundary - 5, boundary + 7, Math.abs(lat0)) * saturate((kp - 2) / 6 + 0.15) * (kp > 2.5 ? 1 : 0);

    // -- haze: rain, snow, smoke (fields.smoke), ash (fields.ashAir), blizzard whiteout
    s.fogDensity = 0.021 + 0.012 * s.cloudCover + 0.05 * (1 - Math.exp(-s.rainMmH / 12)) + 0.1 * (1 - Math.exp(-s.snowCmH / 2))
      + 0.55 * s.whiteout + 0.3 * s.smoke + 0.4 * s.ashAir + 0.03 * s.heat + 0.25 * s.dust * 0.3;

    // -- quiet streets: countries.npi and epidemic prevalence; evacuation empties them too
    s.quiet = saturate(s.npi * 0.9 + s.epiPrev * 4 + (this.cities.length ? this.cities[0].evacuated * 0.8 : 0));
  }

  /**
   * Per-frame tsunami kinematics from the smoothed visual clock (ticks, fractional).
   * Front position is in km offshore (negative = already over land).
   */
  tsunamiAt(visTick) {
    const s = this.s;
    if (!s.tsuActive || Number.isNaN(this.tsuEta)) { s.tsuFrontKm = 99; s.tsuDrawdown = 0; return 0; }
    const tau = this.tsuEta - visTick;               // hours until landfall
    s.tsuFrontKm = clamp(tau * 38, -9, 99);
    // The sea withdraws shortly before the first crest.
    s.tsuDrawdown = smoothstep(1.4, 0.35, tau) * smoothstep(-0.05, 0.2, tau);
    // Water level behind the front: full height on arrival, draining over the following hours.
    const level = tau > 0 ? 1 : Math.exp(-Math.max(0, -tau - 1.5) / 4);
    return s.tsuHeightM * level;
  }
}

export { haversineKm };
