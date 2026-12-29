// Orbit camera over the unit-sphere Earth plus pointer / touch / wheel / keyboard input.
//
// State: look-at point (lat, lon), camera height above the ground in km, heading and tilt.
// The camera leans over by itself as it comes close to the ground; two-finger vertical drag
// or right-drag adds to that.

import { R_KM, DEG, clamp, lerp, smoothstep, wrapLon, toXyz, toLatLon, distKm } from './mathx.js';

export const MIN_ALT = 28, MAX_ALT = 42000;
const TAP_MS = 450, TAP_PX = 9, DOUBLE_MS = 320;

const maxTilt = (alt) => lerp(72, 14, smoothstep(Math.log(600), Math.log(14000), Math.log(alt)));
const autoTilt = (alt) => 38 * smoothstep(Math.log(1400), Math.log(70), Math.log(alt));

export class CameraRig {
  constructor() {
    this.lat = 25; this.lon = 15; this.alt = 20000; this.heading = 0; this.lean = 0;
    this.goalAlt = this.alt;
    this.vLat = 0; this.vLon = 0;            // inertia, degrees per second
    this.anchor = null;                      // { x, y, lat, lon }: keeps a ground point under the pointer while zooming
    this.flight = null;
    this.width = 1; this.height = 1;
    this.tanV = Math.tan(17.5 * DEG); this.tanH = this.tanV;
    this.T = new Float64Array(3); this.E = new Float64Array(3); this.N = new Float64Array(3);
    this.O = new Float64Array(3); this.OT = new Float64Array(3);
    this.right = new Float64Array(3); this.up = new Float64Array(3); this.fwd = new Float64Array(3);
    this.vp = new Float64Array(16);
    this.tilt = 0; this.range = 1; this.c = 1; this.kmPerPx = 1;
    this.solve();
  }

  resize(w, h) {
    this.width = Math.max(1, w); this.height = Math.max(1, h);
    const aspect = this.width / this.height, base = Math.tan(17.5 * DEG);
    if (aspect >= 1) { this.tanV = base; this.tanH = base * aspect; } else {
      // portrait: keep the globe's width on screen, up to a comfortable vertical field of view
      this.tanV = Math.min(base / aspect, Math.tan(31 * DEG));
      this.tanH = this.tanV * aspect;
    }
    this.solve();
  }

  /** Recomputes all derived vectors from (lat, lon, alt, heading, lean). */
  solve() {
    this.lat = clamp(this.lat, -89.5, 89.5);
    this.lon = wrapLon(this.lon);
    if (Math.abs(this.lon) < 1e-3) this.lon = 1e-3;     // exactly 0 leaves a hairline along the meridian (software GL)
    this.alt = clamp(this.alt, MIN_ALT, MAX_ALT);
    const { T, E, N, O, OT, right, up, fwd } = this;
    const la = this.lat * DEG, lo = this.lon * DEG, sa = Math.sin(la), ca = Math.cos(la), so = Math.sin(lo), co = Math.cos(lo);
    T[0] = ca * co; T[1] = sa; T[2] = -ca * so;
    E[0] = -so; E[1] = 0; E[2] = -co;
    N[0] = -sa * co; N[1] = ca; N[2] = sa * so;
    this.tilt = clamp(autoTilt(this.alt) + this.lean, 0, maxTilt(this.alt));
    const t = this.tilt * DEG, h = this.heading * DEG, st = Math.sin(t), ct = Math.cos(t), sh = Math.sin(h), ch = Math.cos(h);
    const H = this.alt / R_KM;
    const r = 2 * H * (1 + H / 2) / (ct + Math.sqrt(ct * ct + 2 * H + H * H)); // distance giving exactly this height
    this.range = r;
    for (let i = 0; i < 3; i++) {
      const f = N[i] * ch + E[i] * sh;                 // horizontal view direction
      const d = ct * T[i] - st * f;                    // look-at point → camera
      OT[i] = d * r;
      O[i] = T[i] + OT[i];
      fwd[i] = -d;
      up[i] = ct * f + st * T[i];
      right[i] = E[i] * ch - N[i] * sh;
    }
    this.c = 2 * H + H * H;                            // |O|² - 1
    // view-projection without depth range (nothing uses a depth buffer): z = 0, w = distance
    const m = this.vp;
    const tx = -(right[0] * O[0] + right[1] * O[1] + right[2] * O[2]);
    const ty = -(up[0] * O[0] + up[1] * O[1] + up[2] * O[2]);
    const tw = -(fwd[0] * O[0] + fwd[1] * O[1] + fwd[2] * O[2]);
    for (let i = 0; i < 3; i++) {
      m[i * 4] = right[i] / this.tanH; m[i * 4 + 1] = up[i] / this.tanV; m[i * 4 + 2] = 0; m[i * 4 + 3] = fwd[i];
    }
    m[12] = tx / this.tanH; m[13] = ty / this.tanV; m[14] = 0; m[15] = tw;
    this.pxAng = (2 * this.tanV) / this.height;        // radians per CSS pixel at the centre
    this.kmPerPx = r * R_KM * this.pxAng;
    /** Angular radius of the ground area that can be on screen. */
    const horizon = Math.acos(1 / (1 + H));
    const diag = Math.atan(Math.hypot(this.tanH, this.tanV)) + t;
    this.viewRad = diag > 1.35 ? horizon : Math.min(horizon, (r * Math.sin(diag)) / Math.max(0.12, Math.cos(diag)) * 1.4 + 0.004);
  }

  /** Projects a unit-sphere point. Returns false when hidden; result in this.sx, this.sy (CSS px). */
  project(x, y, z) {
    const O = this.O;
    if (x * O[0] + y * O[1] + z * O[2] < 1.0) return false;   // beyond the horizon
    return this.projectFree(x, y, z);
  }

  projectFree(x, y, z) {
    const m = this.vp;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w <= 1e-6) return false;
    this.sx = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * this.width;
    this.sy = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * this.height;
    return true;
  }

  /** Ground point under a CSS pixel, or null when the pixel shows space. */
  unproject(px, py) {
    const nx = (px / this.width * 2 - 1) * this.tanH, ny = (1 - py / this.height * 2) * this.tanV;
    let dx = this.fwd[0] + nx * this.right[0] + ny * this.up[0];
    let dy = this.fwd[1] + nx * this.right[1] + ny * this.up[1];
    let dz = this.fwd[2] + nx * this.right[2] + ny * this.up[2];
    const l = Math.hypot(dx, dy, dz);
    dx /= l; dy /= l; dz /= l;
    const O = this.O, b = O[0] * dx + O[1] * dy + O[2] * dz, disc = b * b - this.c;
    if (b >= 0 || disc < 0) return null;
    const t = this.c / (-b + Math.sqrt(disc));
    return toLatLon(O[0] + t * dx, O[1] + t * dy, O[2] + t * dz);
  }

  // ---- motion

  stop() { this.vLat = this.vLon = 0; this.flight = null; }

  /** Moves the ground by a pixel offset (drag). */
  pan(dx, dy) {
    const h = this.heading * DEG, k = this.kmPerPx / (R_KM * DEG);
    const lim = Math.min(k, 0.45);
    const right = -dx * lim, fwd = (dy * lim) / Math.max(0.35, Math.cos(this.tilt * DEG));
    const n = fwd * Math.cos(h) - right * Math.sin(h), e = fwd * Math.sin(h) + right * Math.cos(h);
    const dLon = e / Math.max(0.22, Math.cos(this.lat * DEG));
    this.lat = clamp(this.lat + n, -89.5, 89.5);
    this.lon += dLon;
    this.solve();
    return [n, dLon];
  }

  zoomTo(alt, x, y) {
    this.flight = null;
    this.goalAlt = clamp(alt, MIN_ALT, MAX_ALT);
    if (x !== undefined) {
      const g = this.unproject(x, y);
      this.anchor = g ? { x, y, lat: g.lat, lon: g.lon } : null;
    }
  }

  setAlt(alt) { // direct (pinch)
    this.goalAlt = clamp(alt, MIN_ALT, MAX_ALT);
    this.alt = this.goalAlt;
    this.solve();
    this._holdAnchor();
  }

  _holdAnchor() {
    const a = this.anchor;
    if (!a || this.alt > 16000) return;
    const g = this.unproject(a.x, a.y);
    if (!g) return;
    const dLat = a.lat - g.lat, dLon = wrapLon(a.lon - g.lon);
    if (Math.abs(dLat) > 25 || Math.abs(dLon) > 60) return;
    this.lat = clamp(this.lat + dLat * 0.9, -88, 88);
    this.lon += dLon * 0.9;
    this.solve();
  }

  fly({ lat, lon, altitudeKm, durationMs, heading, tilt }) {
    const to = {
      lat: Number.isFinite(lat) ? clamp(lat, -89, 89) : this.lat,
      lon: Number.isFinite(lon) ? wrapLon(lon) : this.lon,
      alt: Number.isFinite(altitudeKm) ? clamp(altitudeKm, MIN_ALT, MAX_ALT) : this.alt,
      heading: Number.isFinite(heading) ? heading : 0,
      lean: Number.isFinite(tilt) ? tilt - autoTilt(Number.isFinite(altitudeKm) ? altitudeKm : this.alt) : 0,
    };
    this.stop();
    this.anchor = null;
    const d = distKm(this.lat, this.lon, to.lat, to.lon);
    let ms = Number.isFinite(durationMs) ? durationMs : clamp(700 + d * 0.16 + Math.abs(Math.log(to.alt / this.alt)) * 260, 700, 2800);
    if (ms <= 0) { Object.assign(this, { lat: to.lat, lon: to.lon, alt: to.alt, goalAlt: to.alt, heading: to.heading, lean: to.lean }); this.solve(); return; }
    const a = toXyz(this.lat, this.lon), b = toXyz(to.lat, to.lon);
    const peak = Math.min(16000, d * 0.9);
    const mid = Math.sqrt(this.alt * to.alt);
    this.flight = {
      t: 0, ms, a, b, w: Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)),
      alt0: Math.log(this.alt), alt1: Math.log(to.alt), hump: Math.max(0, Math.log(Math.max(peak, 1) / mid)),
      h0: this.heading, dh: wrapLon(to.heading - this.heading), l0: this.lean, l1: to.lean, to,
    };
    this.goalAlt = to.alt;
  }

  /** Advances inertia, zoom easing and flights. Returns true while the view changes. */
  update(dt) {
    let moving = false;
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + (dt * 1000) / f.ms);
      const k = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10);
      const s = Math.sin(f.w);
      if (s > 1e-6 && f.w < 3.13) {
        const u = Math.sin((1 - k) * f.w) / s, v = Math.sin(k * f.w) / s;
        const g = toLatLon(f.a[0] * u + f.b[0] * v, f.a[1] * u + f.b[1] * v, f.a[2] * u + f.b[2] * v);
        this.lat = g.lat; this.lon = g.lon;
      } else if (k > 0.5 || f.w < 1e-6) { this.lat = f.to.lat; this.lon = f.to.lon; }
      this.alt = Math.exp(lerp(f.alt0, f.alt1, k) + f.hump * Math.sin(Math.PI * k) ** 2);
      this.heading = f.h0 + f.dh * k;
      this.lean = lerp(f.l0, f.l1, k);
      if (f.t >= 1) { this.lat = f.to.lat; this.lon = f.to.lon; this.alt = f.to.alt; this.flight = null; }
      this.solve();
      return true;
    }
    if (Math.abs(Math.log(this.goalAlt / this.alt)) > 0.0008) {
      this.alt *= Math.exp(Math.log(this.goalAlt / this.alt) * (1 - Math.exp(-dt * 9)));
      this.solve();
      this._holdAnchor();
      moving = true;
    } else if (this.alt !== this.goalAlt) { this.alt = this.goalAlt; this.solve(); moving = true; }
    const v = Math.hypot(this.vLat, this.vLon) * R_KM * DEG / this.kmPerPx; // px/s
    if (v > 4) {
      this.lat += this.vLat * dt; this.lon += this.vLon * dt;
      const k = Math.exp(-dt * 3.2);
      this.vLat *= k; this.vLon *= k;
      this.solve();
      moving = true;
    } else this.vLat = this.vLon = 0;
    return moving;
  }

  turn(dHeading, dTilt) {
    this.flight = null;
    this.heading = wrapLon(this.heading + dHeading);
    const lim = maxTilt(this.alt), auto = autoTilt(this.alt);
    this.lean = clamp(this.lean + dTilt, -auto, lim - auto);
    this.solve();
  }
}

/** Binds input on an element to a rig. cb: { tap(x, y), hover(x, y, type), leave(), changed() }. */
export class CameraInput {
  constructor(el, rig, cb) {
    this.el = el; this.rig = rig; this.cb = cb;
    this.pointers = new Map();
    this.lastTap = { t: 0, x: 0, y: 0 };
    this.dragging = false;
    this._pinch = null;
    const on = (type, fn, opt) => { const f = fn.bind(this); el.addEventListener(type, f, opt); this._off.push(() => el.removeEventListener(type, f, opt)); };
    this._off = [];
    on('pointerdown', this.down); on('pointermove', this.move); on('pointerup', this.up);
    on('pointercancel', this.cancel); on('pointerleave', this.leave);
    on('wheel', this.wheel, { passive: false });
    on('keydown', this.key);
    on('contextmenu', (e) => e.preventDefault());
  }

  dispose() { for (const f of this._off) f(); this._off.length = 0; this.pointers.clear(); }

  _pos(e) {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  down(e) {
    if (e.pointerType === 'mouse' && e.button === 1) return;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    const p = this._pos(e);
    this.pointers.set(e.pointerId, { ...p, x0: p.x, y0: p.y, t0: performance.now(), moved: false, rotate: e.button === 2 || e.ctrlKey || e.shiftKey });
    this.rig.stop(); this.rig.goalAlt = this.rig.alt; this.rig.anchor = null;
    this._v = { x: 0, y: 0, t: performance.now() };
    if (this.pointers.size === 2) this._startPinch();
    this.cb.changed();
  }

  _startPinch() {
    const [a, b] = [...this.pointers.values()];
    a.moved = b.moved = true;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    const g = this.rig.unproject(x, y);
    this._pinch = { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), ang: Math.atan2(b.y - a.y, b.x - a.x), x, y, alt: this.rig.alt, turned: 0, twist: false, tiltOn: false, dy: 0 };
    this.rig.anchor = g ? { x, y, lat: g.lat, lon: g.lon } : null;
  }

  move(e) {
    const p = this.pointers.get(e.pointerId), q = this._pos(e);
    if (!p) { if (e.pointerType === 'mouse') this.cb.hover(q.x, q.y); return; }
    const dx = q.x - p.x, dy = q.y - p.y;
    p.x = q.x; p.y = q.y;
    if (this.pointers.size >= 2) { this._movePinch(dy); this.cb.changed(); return; }
    if (!p.moved) {
      if (Math.hypot(p.x - p.x0, p.y - p.y0) < TAP_PX) return;
      p.moved = true; this.dragging = true;
      this.el.classList.add('is-dragging');
    }
    if (p.rotate) this.rig.turn(dx * 0.35, dy * -0.25);
    else {
      const [n, l] = this.rig.pan(dx, dy);
      const now = performance.now(), dt = Math.max(4, now - this._v.t) / 1000, k = Math.min(1, dt * 14);
      this._v.x += (l / dt - this._v.x) * k; this._v.y += (n / dt - this._v.y) * k; this._v.t = now;
    }
    this.cb.changed();
  }

  _movePinch(dy) {
    const [a, b] = [...this.pointers.values()], k = this._pinch, rig = this.rig;
    if (!k) return;
    const d = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    let da = (ang - k.ang) / DEG;
    da = wrapLon(da);
    k.ang = ang; k.turned += da; k.dy += dy;
    if (!k.twist && Math.abs(k.turned) > 9) k.twist = true;
    // both fingers moving together vertically, without pinching: tilt
    if (!k.tiltOn && Math.abs(k.dy) > 40 && Math.abs(Math.log(d / k.d)) < 0.12 && !k.twist) k.tiltOn = true;
    if (k.twist) rig.turn(-da, 0);
    if (k.tiltOn) rig.turn(0, -dy * 0.12);
    else {
      if (rig.anchor) { rig.anchor.x = x; rig.anchor.y = y; }
      if (!rig.anchor || rig.alt > 16000) rig.pan(x - k.x, y - k.y);
    }
    k.x = x; k.y = y;
    rig.setAlt(k.alt * k.d / d);
  }

  up(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) return;
    this.pointers.delete(e.pointerId);
    this.el.classList.remove('is-dragging');
    const now = performance.now();
    if (this._pinch) {
      if (this.pointers.size < 2) { this._pinch = null; this.rig.anchor = null; }
      this._v = { x: 0, y: 0, t: now };
      return;
    }
    this.dragging = false;
    if (!p.moved && now - p.t0 < TAP_MS) {
      const l = this.lastTap;
      if (now - l.t < DOUBLE_MS && Math.hypot(p.x - l.x, p.y - l.y) < 28) {
        l.t = 0;
        this.rig.zoomTo(this.rig.alt * 0.38, p.x, p.y);
      } else {
        l.t = now; l.x = p.x; l.y = p.y;
        this.cb.tap(p.x, p.y, e);
      }
    } else if (p.moved && !p.rotate && now - this._v.t < 70) {
      this.rig.vLon = clamp(this._v.x, -220, 220); this.rig.vLat = clamp(this._v.y, -140, 140);
    }
    this.cb.changed();
  }

  cancel(e) {
    this.pointers.delete(e.pointerId);
    this._pinch = null; this.dragging = false;
    this.el.classList.remove('is-dragging');
  }

  leave(e) { if (e.pointerType === 'mouse' && !this.pointers.size) this.cb.leave(); }

  wheel(e) {
    e.preventDefault();
    const p = this._pos(e);
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? 300 : 1;
    const d = clamp(e.deltaY * unit, -240, 240) * (e.ctrlKey ? 4 : 1);
    this.rig.vLat = this.rig.vLon = 0;
    this.rig.zoomTo(this.rig.goalAlt * Math.exp(d * 0.0016), p.x, p.y);
    this.cb.changed();
  }

  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const s = 70, r = this.rig;
    const go = {
      ArrowLeft: () => r.pan(s, 0), ArrowRight: () => r.pan(-s, 0), ArrowUp: () => r.pan(0, s), ArrowDown: () => r.pan(0, -s),
      '+': () => { r.anchor = null; r.zoomTo(r.goalAlt * 0.7); }, '=': () => { r.anchor = null; r.zoomTo(r.goalAlt * 0.7); },
      '-': () => { r.anchor = null; r.zoomTo(r.goalAlt * 1.43); },
      Home: () => r.fly({ heading: 0, durationMs: 500 }),
    }[e.key];
    if (!go) return;
    e.preventDefault(); e.stopPropagation();
    if (e.key.startsWith('Arrow')) r.stop();
    go();
    this.cb.changed();
  }
}
