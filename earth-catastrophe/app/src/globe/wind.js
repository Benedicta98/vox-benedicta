// Moving wind streaks: particles carried by the simulated wind field (windU, windV).
// Speeds are scaled to the zoom level so the flow stays readable; directions are exact.

import { DEG, R_KM, toXyz, wrapLon, clamp } from './mathx.js';

const K = 7, PUSH_S = 0.1, LIFE = 3.6;

export class WindStreaks {
  constructor(batch) {
    this.batch = batch;
    this.max = 1500;
    this.lat = new Float32Array(this.max); this.lon = new Float32Array(this.max); this.age = new Float32Array(this.max);
    this.len = new Uint8Array(this.max); this.spd = new Float32Array(this.max);
    this.hist = new Float32Array(this.max * K * 3);
    this.acc = 0; this.n = 0; this.tmp = [0, 0, 0];
  }

  _spawn(i, rig, first) {
    // uniform over the visible cap
    const r = Math.acos(1 - Math.random() * (1 - Math.cos(Math.min(rig.viewRad, 1.45)))), b = Math.random() * 2 * Math.PI;
    const p = rig.lat * DEG, s = Math.sin(p) * Math.cos(r) + Math.cos(p) * Math.sin(r) * Math.cos(b);
    this.lat[i] = Math.asin(clamp(s, -1, 1)) / DEG;
    this.lon[i] = wrapLon(rig.lon + Math.atan2(Math.sin(b) * Math.sin(r) * Math.cos(p), Math.cos(r) - Math.sin(p) * s) / DEG);
    this.age[i] = first ? Math.random() * LIFE : 0;
    this.len[i] = 0;
  }

  reset() { this.n = 0; }

  /** Returns false when there is no wind to show. */
  update(dt, sim, grid, rig, count) {
    const U = sim && sim.fields && sim.fields.windU, V = sim && sim.fields && sim.fields.windV;
    count = Math.min(count, this.max);
    if (!U || !V) { this.n = 0; return false; }
    if (this.n !== count) { for (let i = this.n; i < count; i++) this._spawn(i, rig, true); this.n = count; }
    this.acc += dt;
    const push = this.acc >= PUSH_S;
    if (push) this.acc = 0;
    const k = (4.6 * rig.kmPerPx) / (R_KM * DEG);          // degrees per second for 1 m/s
    const h = this.hist, t = this.tmp, B = this.batch, T = rig.T, lim = Math.cos(Math.min(3.1, rig.viewRad * 1.15));
    let any = false;
    for (let i = 0; i < count; i++) {
      this.age[i] += dt;
      const c = grid.index(this.lat[i], this.lon[i]), u = U[c], v = V[c], sp = Math.sqrt(u * u + v * v);
      if (sp > 0.05) any = true;
      this.lat[i] += v * k * dt;
      this.lon[i] = wrapLon(this.lon[i] + (u * k * dt) / Math.max(0.1, Math.cos(this.lat[i] * DEG)));
      if (this.age[i] > LIFE || Math.abs(this.lat[i]) > 88 || sp < 0.05) { this._spawn(i, rig, false); continue; }
      toXyz(this.lat[i], this.lon[i], t);
      if (t[0] * T[0] + t[1] * T[1] + t[2] * T[2] < lim) { this._spawn(i, rig, false); continue; }
      const o = i * K * 3;
      let n = this.len[i];
      if (n === 0 || push) {
        if (n === K) { h.copyWithin(o, o + 3, o + K * 3); n = K - 1; }
        h[o + n * 3] = t[0]; h[o + n * 3 + 1] = t[1]; h[o + n * 3 + 2] = t[2];
        this.len[i] = ++n;
      }
      const fade = Math.min(1, this.age[i] * 2.5, (LIFE - this.age[i]) * 1.6), a = 0.75 * fade * clamp(0.35 + sp / 14, 0, 1);
      const hot = clamp((sp - 12) / 22, 0, 1);
      for (let q = 0; q < n; q++) {
        const s = o + q * 3, e = q + 1 < n;
        B.seg(h[s], h[s + 1], h[s + 2], e ? h[s + 3] : t[0], e ? h[s + 4] : t[1], e ? h[s + 5] : t[2], 1, 1 - 0.18 * hot, 1 - 0.45 * hot, a * (q + 1) / n, 1.1 + hot * 0.8);
      }
    }
    
    return any;
  }
}
