// Camera rig: one pose function per mode, eased transitions between them, hand-held drift,
// ground shaking and the free orbit camera (mouse, wheel, touch).

import * as THREE from 'three';
import { clamp, lerp, smoothstep, damp, saturate } from './mathx.js';
import { City } from './city.js';

const TRANSITION_S = 2.6;
export const MODES = ['satellite', 'aerial', 'street', 'news', 'radar', 'free'];

function makePose() { return { x: 0, y: 1, z: 1, tx: 0, ty: 0, tz: 0, fov: 45 }; }
function copyPose(a, b) { a.x = b.x; a.y = b.y; a.z = b.z; a.tx = b.tx; a.ty = b.ty; a.tz = b.tz; a.fov = b.fov; }

export class CameraRig {
  constructor(dom) {
    this.cam = new THREE.PerspectiveCamera(45, 1, 0.001, 900);
    this.mode = 'aerial';
    this.pose = makePose();
    this.from = makePose();
    this.now = makePose();
    this.blend = 1;
    this.t = 0;
    this.orbit = { x: 0, y: 0, z: 0, yaw: 0.6, pitch: 0.45, dist: 5, vyaw: 0, vpitch: 0 };
    this.street = { x: 0, z: 0, dx: 1, dz: 0, span: 0.06, lift: 0.0022 };
    this.focus = { x: 0, z: 0, radius: 3, alt: 1, yaw: 0, satKm: 40, lookUp: 0 };
    this.ground = () => 0;
    this._v = new THREE.Vector3();
    this._input(dom);
  }

  /** @param {object} o { place, model, groundY, waterY } */
  setScene(o) {
    this.place = o.place;
    this.model = o.model;
    this.ground = o.groundY;
  }

  /**
   * Decides what the cameras look at. Everything is taken from the probe: the event's
   * position when it lies in the patch, otherwise the city.
   */
  frame(s, probe) {
    const P = this.place, c = P.cities[0], f = this.focus;
    f.satX = f.satZ = NaN;
    const type = s.focusType;
    let x = c ? c.x : 0, z = c ? c.z : 0, r = c ? clamp(c.radius * 0.36, 1.5, 3.8) : 6, look = 0, feature = null, sat = c ? clamp(c.radius * 5.2, 16, 62) : 60;
    let alt = r * 0.3;
    if (s.volInPatch && type === 'volcanic_eruption') {
      const H = Math.max(2, s.volPlumeKm);
      feature = [s.volX, s.volZ];
      const d = Math.hypot(s.volX - x, s.volZ - z);
      if (!c || d > 30 || d < 4) { x = s.volX; z = s.volZ; r = clamp(8 + H * 1.1, 10, 34); alt = 3.2 + H * 0.12; look = H * 0.3; }
      else { r = 5; alt = 1.4; look = 1.7; }
      sat = 85;
    } else if (type === 'meteor_impact' && Math.abs(s.metX) < P.half && Math.abs(s.metZ) < P.half) {
      feature = [s.metX, s.metZ];
      const H = clamp(3.2 * Math.pow(Math.max(0.01, s.metEnergyMt), 0.25), 2, 40);
      x = s.metX; z = s.metZ; r = clamp(H * 2.7, 8, 46); alt = r * 0.2; look = H * 0.62; sat = clamp(s.metBlastKm * 3, 40, 120);
    } else if (type === 'wildfire' && s.fireActive && Math.abs(s.fireX) < P.half && Math.abs(s.fireZ) < P.half) {
      feature = [s.fireX, s.fireZ];
      x = s.fireX; z = s.fireZ; r = clamp(s.fireRadius * 1.7 + 2.5, 4, 26); alt = r * 0.36; sat = clamp(s.fireRadius * 5, 36, 110);
    } else if (type === 'tornado_outbreak' && probe.tornadoes[0].k > 0) {
      const t = probe.tornadoes[0];
      feature = [t.x, t.z]; x = t.x; z = t.z; r = 3.6; alt = 0.75; look = 0.5;
    } else if (type === 'industrial_accident' && s.indActive > 0) {
      feature = [s.indX, s.indZ]; x = s.indX; z = s.indZ; r = 3; alt = 0.9; look = 0.2;
    } else if ((type === 'landslide' || type === 'subsidence') && s.slideActive > 0) {
      feature = [s.slideX, s.slideZ]; x = s.slideX; z = s.slideZ; r = 3.4; alt = 1.2;
    } else if (type === 'tropical_cyclone' && s.cycActive > 0) {
      sat = clamp(s.cycRadius * 1.1, 160, 380);
      feature = [s.cycX, s.cycZ];
      f.satX = lerp(x, s.cycX, 0.6); f.satZ = lerp(z, s.cycZ, 0.6);
    } else if (c && c.coastal && (type === 'tsunami' || s.surgeM > 0.5 || type === 'flood')) {
      feature = [x - c.inX * 6, z - c.inZ * 6];
      x = lerp(c.x, c.shoreX, 0.7); z = lerp(c.z, c.shoreZ, 0.7);
    }
    if (!feature && s.aurora > 0.25) look = r * 0.24;           // the sky is the event
    if (!c && !feature && this.model.coastAt(0, 0) <= 0) { r = 4; alt = 0.5; }
    if (!Number.isFinite(f.satX)) { f.satX = x; f.satZ = z; }
    f.x = x; f.z = z; f.radius = r; f.alt = alt; f.lookUp = look; f.satKm = sat; f.feature = feature;
    // Aerial shots start with the feature (or the sea) behind the city.
    let bx = 0, bz = 0;
    if (feature && Math.hypot(feature[0] - x, feature[1] - z) > 0.5) { bx = feature[0] - x; bz = feature[1] - z; } else if (c && c.coastal) { bx = -c.inX; bz = -c.inZ; } else { bx = 0.6; bz = -0.8; }
    f.yaw = Math.atan2(-bz, -bx);
    this._street(c, feature);
  }

  _street(c, feature) {
    const st = this.street, M = this.model, p = [0, 0];
    st.lift = 0.0024;
    if (!c) {
      // open country: the nearest dry ground, looking at the feature
      let x = 0, z = 0;
      if (feature) { const d = Math.hypot(feature[0], feature[1]) || 1; const k = Math.max(0, d - clamp(this.focus.radius * 0.9, 2.5, 16)) / d; x = feature[0] * k; z = feature[1] * k; }
      let best = null;
      for (let r = 0; r < 14 && !best; r += 0.5) for (let a = 0; a < 8; a++) {
        const qx = x + Math.cos(a * 0.785) * r, qz = z + Math.sin(a * 0.785) * r;
        if (M.inside(qx, qz) && M.coastAt(qx, qz) > 0.12 && M.handAt(qx, qz) > 0.6) { best = [qx, qz]; break; }
      }
      const sea = !best;
      if (sea) best = [x, z];
      let dx = feature ? feature[0] - best[0] : 0.6, dz = feature ? feature[1] - best[1] : -0.8;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      Object.assign(st, { x: best[0], z: best[1], dx, dz, span: 0.05, lift: sea ? 0.009 : 0.0028, up: feature ? 0.12 : 0.03 });
      return;
    }
    const cs = Math.cos(c.angle), sn = Math.sin(c.angle);
    const cgx = cs * c.x + sn * c.z, cgz = -sn * c.x + cs * c.z;
    let best = null, bestScore = -1e9;
    for (let axis = 0; axis < 2; axis++) for (let dir = -1; dir <= 1; dir += 2) for (let k = -2; k <= 2; k++) for (let m = -3; m <= 3; m++) {
      const av = (Math.round((axis ? cgz : cgx) / 0.4) + k) * 0.4 + 0.0094;
      const al = (axis ? cgx : cgz) + m * 0.2 + 0.055;
      City.toScene(c, axis ? al : av, axis ? av : al, p);
      const x = p[0], z = p[1];
      if (!M.inside(x, z) || M.coastAt(x, z) < 0.12 || M.handAt(x, z) < 0.4 || M.urbanAt(x, z) < 0.2) continue;
      City.toScene(c, axis ? dir : 0, axis ? 0 : dir, p);
      const dx = p[0], dz = p[1];
      let score = -0.4 * Math.abs(k) - 0.12 * Math.abs(m);
      // look at the feature, else through the centre
      const ax = feature ? feature[0] - x : c.x - x, az = feature ? feature[1] - z : c.z - z, l = Math.hypot(ax, az);
      score += (feature ? 3 : 1.2) * ((ax * dx + az * dz) / Math.max(l, 0.2));
      if (!feature) score -= Math.abs(l - 0.55) * 0.9;
      if (score > bestScore) { bestScore = score; best = [x, z, dx, dz]; }
    }
    if (!best) best = [c.x, c.z, 1, 0];
    Object.assign(st, { x: best[0], z: best[1], dx: best[2], dz: best[3], span: 0.03, lift: 0.0024, up: 0.1 });
  }

  setMode(mode, instant) {
    if (mode === 'free') {
      // continue from the present picture
      const o = this.orbit, n = this.now;
      const f = this.focus;
      if (this.mode === 'radar' || instant) copyPose(n, this._compute('aerial', this.pose));
      const near = Math.hypot(n.tx - n.x, n.ty - n.y, n.tz - n.z);
      const dist = clamp(near, 0.06, 160);
      o.x = n.tx; o.z = n.tz;
      if (near > 60) { o.x = f.x; o.z = f.z; }
      const dx = n.x - o.x, dz = n.z - o.z, dy = n.y - this.ground(o.x, o.z);
      o.yaw = Math.atan2(dz, dx);
      o.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), 0.03, 1.52);
      o.dist = dist; o.vyaw = o.vpitch = 0;
    }
    copyPose(this.from, this.now);
    this.blend = instant || mode === 'radar' ? 1 : 0;
    this.mode = mode;
    this.t = 0;
  }

  _compute(mode, p) {
    const f = this.focus, t = this.t, portrait = this.cam.aspect < 0.8;
    const zoom = portrait ? 1.35 : 1;
    const gy = this.ground(f.x, f.z);
    if (mode === 'satellite') {
      const h = f.satKm * zoom, a = t * 0.045;
      p.tx = f.satX + Math.sin(a) * h * 0.012; p.tz = f.satZ; p.ty = gy;
      p.x = f.satX + Math.sin(a) * h * 0.06; p.z = f.satZ + h * (0.075 + 0.02 * Math.cos(a)); p.y = h;
      p.fov = 42;
    } else if (mode === 'street') {
      const s = this.street, k = Math.sin(t * 0.07) * s.span;
      p.x = s.x + s.dx * k; p.z = s.z + s.dz * k;
      p.y = this.ground(p.x, p.z) + s.lift + 0.00012 * Math.sin(t * 0.9);
      const yaw = Math.sin(t * 0.05) * 0.16;
      const dx = s.dx * Math.cos(yaw) - s.dz * Math.sin(yaw), dz = s.dx * Math.sin(yaw) + s.dz * Math.cos(yaw);
      p.tx = p.x + dx; p.tz = p.z + dz; p.ty = p.y + (s.up || 0.08) + (portrait ? 0.05 : 0);
      p.fov = portrait ? 72 : 58;
    } else if (mode === 'free' ) {
      const o = this.orbit, gy2 = this.ground(o.x, o.z);
      p.tx = o.x; p.tz = o.z; p.ty = gy2 + Math.min(0.02, o.dist * 0.1);
      p.x = o.x + Math.cos(o.yaw) * Math.cos(o.pitch) * o.dist;
      p.z = o.z + Math.sin(o.yaw) * Math.cos(o.pitch) * o.dist;
      p.y = p.ty + Math.sin(o.pitch) * o.dist;
      p.fov = portrait ? 58 : 46;
    } else {
      const news = mode === 'news';
      const r = f.radius * (news ? 0.86 : 1) * zoom, a = f.yaw + (news ? Math.sin(t * 0.045) * 0.3 + 0.12 : t * 0.028);
      const cx = f.x, cz = f.z;
      p.x = cx + Math.cos(a) * r; p.z = cz + Math.sin(a) * r;
      p.y = gy + f.alt * (news ? 0.8 : 1) * zoom * (1 + 0.1 * Math.sin(t * 0.07));
      p.tx = cx; p.tz = cz; p.ty = gy + (f.lookUp || r * 0.1);
      p.fov = news ? 38 : portrait ? 52 : 44;
    }
    return p;
  }

  /**
   * @param {number} dt seconds
   * @param {object} s probe state (quakeMmi, windMs …)
   * @param {number} quake 0..1 envelope of the ground motion right now
   */
  update(dt, s, quake) {
    this.t += dt;
    const o = this.orbit;
    if (this.mode === 'free') {
      if (!this._dragging) { o.yaw += o.vyaw * dt; o.pitch = clamp(o.pitch + o.vpitch * dt, 0.03, 1.52); const k = damp(3.5, dt); o.vyaw -= o.vyaw * k; o.vpitch -= o.vpitch * k; }
    }
    const p = this._compute(this.mode, this.pose), n = this.now, a = this.from;
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / TRANSITION_S);
      const b = this.blend, e = b * b * b * (b * (b * 6 - 15) + 10);
      n.x = lerp(a.x, p.x, e); n.z = lerp(a.z, p.z, e);
      n.y = Math.exp(lerp(Math.log(Math.max(a.y, 0.002)), Math.log(Math.max(p.y, 0.002)), e));
      // look directions blend by angle, not by far-away target points
      const al = Math.hypot(a.tx - a.x, a.ty - a.y, a.tz - a.z) || 1, pl = Math.hypot(p.tx - p.x, p.ty - p.y, p.tz - p.z) || 1;
      const l = Math.exp(lerp(Math.log(al), Math.log(pl), e));
      n.tx = n.x + lerp((a.tx - a.x) / al, (p.tx - p.x) / pl, e) * l;
      n.ty = n.y + lerp((a.ty - a.y) / al, (p.ty - p.y) / pl, e) * l;
      n.tz = n.z + lerp((a.tz - a.z) / al, (p.tz - p.z) / pl, e) * l;
      n.fov = lerp(a.fov, p.fov, e);
    } else copyPose(n, p);
    const g = this.ground(n.x, n.z), minY = g + (this.mode === 'street' ? 0.0016 : 0.004);
    if (n.y < minY) n.y = minY;

    const cam = this.cam, t = this.t, h = n.y - g;
    const low = 1 - smoothstep(0.02, 0.6, h);                   // on the ground you feel more
    const mmi = saturate((s.quakeMmi - 3.5) / 6);
    const q = quake * mmi * (0.25 + 0.75 * low), w = saturate(s.windMs / 45) * 0.3 * (0.3 + 0.7 * low);
    const hand = (this.mode === 'street' || this.mode === 'news' ? 0.0011 : 0.0004) + 0.006 * w;
    const fast = Math.sin(t * 41) * 0.5 + Math.sin(t * 57.3 + 1) * 0.35 + Math.sin(t * 23.7 + 2) * 0.4;
    const fast2 = Math.sin(t * 37.1 + 4) * 0.5 + Math.sin(t * 61.7 + 2) * 0.35 + Math.sin(t * 19.3) * 0.4;
    const rx = hand * (Math.sin(t * 0.9) + 0.5 * Math.sin(t * 2.3 + 1)) + (0.022 * q + 0.004 * w) * fast;
    const ry = hand * (Math.sin(t * 0.7 + 2) + 0.5 * Math.sin(t * 1.9)) + (0.016 * q + 0.004 * w) * fast2;
    cam.position.set(n.x + q * 0.0007 * low * fast2, n.y + q * 0.0005 * low * fast, n.z + q * 0.0007 * low * fast);
    this._v.set(n.tx, n.ty, n.tz);
    cam.up.set(0, 1, 0);
    cam.lookAt(this._v);
    cam.rotateX(rx); cam.rotateY(ry); cam.rotateZ(0.5 * rx * q);
    cam.fov = n.fov;
    cam.near = clamp(h * 0.12, 0.0007, 4);
    cam.far = Math.max(420, n.y * 6);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  // ---- free camera input ------------------------------------------------------------------

  _input(dom) {
    this.dom = dom;
    this.pointers = new Map();
    this._dragging = false;
    const o = this.orbit;
    const active = () => this.mode === 'free';
    const pan = (dx, dy) => {
      const k = o.dist * 0.0014;
      const fx = -Math.cos(o.yaw), fz = -Math.sin(o.yaw);         // forward on the ground
      const lim = (this.place ? this.place.half : 40) * 0.96;
      o.x = clamp(o.x + (fz * dx + fx * dy) * k, -lim, lim);
      o.z = clamp(o.z + (-fx * dx + fz * dy) * k, -lim, lim);
    };
    const zoom = (f) => { o.dist = clamp(o.dist * f, 0.05, 160); };
    this._handlers = {
      pointerdown: (e) => {
        if (!active()) return;
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this._dragging = true;
        o.vyaw = o.vpitch = 0;
        try { dom.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
      },
      pointermove: (e) => {
        const p = this.pointers.get(e.pointerId);
        if (!active() || !p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (this.pointers.size === 1) {
          if (e.buttons & 2 || e.shiftKey) pan(dx, dy);
          else {
            o.yaw += dx * 0.0052; o.pitch = clamp(o.pitch + dy * 0.004, 0.03, 1.52);
            o.vyaw = lerp(o.vyaw, dx * 0.16, 0.35); o.vpitch = lerp(o.vpitch, dy * 0.12, 0.35);
          }
        } else if (this.pointers.size === 2) {
          let q = null;
          for (const [id, v] of this.pointers) if (id !== e.pointerId) q = v;
          const d0 = Math.hypot(p.x - q.x, p.y - q.y), d1 = Math.hypot(e.clientX - q.x, e.clientY - q.y);
          if (d0 > 4 && d1 > 4) zoom(d0 / d1);
          const a0 = Math.atan2(p.y - q.y, p.x - q.x), a1 = Math.atan2(e.clientY - q.y, e.clientX - q.x);
          let da = a1 - a0;
          if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
          o.yaw += da;
          pan(dx * 0.5, dy * 0.5);
        }
        p.x = e.clientX; p.y = e.clientY;
      },
      pointerup: (e) => { this.pointers.delete(e.pointerId); this._dragging = this.pointers.size > 0; },
      wheel: (e) => { if (!active()) return; e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -240, 240) * 0.0016)); },
      contextmenu: (e) => { if (active()) e.preventDefault(); },
    };
    this._handlers.pointercancel = this._handlers.pointerup;
    for (const k of Object.keys(this._handlers)) dom.addEventListener(k, this._handlers[k], k === 'wheel' ? { passive: false } : undefined);
  }

  releaseInput() { this.pointers.clear(); this._dragging = false; }

  dispose() { for (const k of Object.keys(this._handlers)) this.dom.removeEventListener(k, this._handlers[k]); }
}
