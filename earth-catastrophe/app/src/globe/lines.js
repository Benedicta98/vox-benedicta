// Polylines on the globe: static reference sets (borders, coasts, rivers …) cut into
// 15° tiles for culling, and a growable styled batch for tracks, links and wind streaks.

import * as THREE from 'three';
import { LINE_VS, LINE_FS } from './shaders.js';
import { toXyz, DEG } from './mathx.js';

const QUAD = new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]);
const QUAD_IDX = [0, 1, 2, 0, 2, 3];

export function lineMaterial(shared, styled, extra = {}) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: LINE_VS, fragmentShader: LINE_FS,
    defines: styled ? { STYLED: 1 } : {},
    uniforms: { ...shared, uWidth: { value: 1 }, uColor: { value: new THREE.Vector4(1, 1, 1, 0.4) }, ...extra },
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
  });
}

function quadGeometry() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(QUAD, 3));
  g.setIndex(QUAD_IDX);
  return g;
}

/** Splits long edges so that straight map edges follow the sphere. */
function eachSegment(lines, fn) {
  for (const ln of lines) {
    for (let i = 0; i + 3 < ln.length; i += 2) {
      const la = ln[i], lo = ln[i + 1], lb = ln[i + 2];
      let l2 = ln[i + 3];
      if (l2 - lo > 180) l2 -= 360; else if (lo - l2 > 180) l2 += 360;
      if (la === lb && lo === l2) continue;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(lb - la), Math.abs(l2 - lo) * Math.cos(la * DEG)) / 1.2));
      for (let k = 0; k < n; k++) {
        fn(la + (lb - la) * (k / n), lo + (l2 - lo) * (k / n), la + (lb - la) * ((k + 1) / n), lo + (l2 - lo) * ((k + 1) / n));
      }
    }
  }
}

export class LineSet {
  /** @param {number[][]} lines polylines as [lat, lon, lat, lon, …] */
  constructor(lines, shared, { color, width = 1, order = 1 }) {
    this.group = new THREE.Group();
    this.material = lineMaterial(shared, false);
    this.material.uniforms.uWidth.value = width;
    this.material.uniforms.uColor.value.set(...color);
    this.baseAlpha = color[3];
    const tiles = new Map();
    eachSegment(lines, (la, lo, lb, l2) => {
      const ty = Math.min(11, Math.floor((la + 90) / 15)), tx = ((Math.floor((lo + 180) / 15) % 24) + 24) % 24;
      const key = ty * 24 + tx;
      let t = tiles.get(key);
      if (!t) tiles.set(key, (t = []));
      const o = t.length;
      t.length = o + 6;
      toXyz(la, lo, t, o); toXyz(lb, l2, t, o + 3);
    });
    this.segments = 0;
    for (const [key, arr] of tiles) {
      const g = quadGeometry();
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(arr), 6, 1);
      g.setAttribute('aA', new THREE.InterleavedBufferAttribute(buf, 3, 0));
      g.setAttribute('aB', new THREE.InterleavedBufferAttribute(buf, 3, 3));
      g.instanceCount = arr.length / 6;
      this.segments += g.instanceCount;
      const m = new THREE.Mesh(g, this.material);
      m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false;
      const c = toXyz((Math.floor(key / 24) + 0.5) * 15 - 90, ((key % 24) + 0.5) * 15 - 180);
      m.userData = { c, r: 0.22 };
      this.group.add(m);
    }
  }

  /** Culls tiles outside the visible area; alpha 0 hides the set. */
  view(rig, alpha, color) {
    this.group.visible = alpha > 0.01;
    if (!this.group.visible) return;
    const u = this.material.uniforms.uColor.value;
    if (color) u.set(color[0], color[1], color[2], color[3] * alpha); else u.w = this.baseAlpha * alpha;
    const T = rig.T;
    for (const m of this.group.children) {
      const c = m.userData.c, d = Math.acos(Math.min(1, Math.max(-1, c[0] * T[0] + c[1] * T[1] + c[2] * T[2])));
      m.visible = d < rig.viewRad + m.userData.r;
    }
  }

  dispose() { for (const m of this.group.children) m.geometry.dispose(); this.material.dispose(); }
}

/** Styled segments rewritten at run time. Colours are [r, g, b, a]. */
export class LineBatch {
  constructor(shared, capacity, order) {
    this.cap = capacity; this.n = 0;
    this.data = new Float32Array(capacity * 14);
    const g = quadGeometry();
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, 14, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.buf, 3, 0));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(this.buf, 3, 3));
    g.setAttribute('aColor', new THREE.InterleavedBufferAttribute(this.buf, 4, 6));
    g.setAttribute('aMisc', new THREE.InterleavedBufferAttribute(this.buf, 4, 10));
    g.instanceCount = 0;
    this.material = lineMaterial(shared, true);
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
  }

  clear() { this.n = 0; }

  seg(ax, ay, az, bx, by, bz, r, g, b, a, w, d0 = 0, d1 = 0, flow = 0) {
    if (this.n >= this.cap) return;
    const d = this.data, o = this.n++ * 14;
    d[o] = ax; d[o + 1] = ay; d[o + 2] = az; d[o + 3] = bx; d[o + 4] = by; d[o + 5] = bz;
    d[o + 6] = r; d[o + 7] = g; d[o + 8] = b; d[o + 9] = a;
    d[o + 10] = w; d[o + 11] = d0; d[o + 12] = d1; d[o + 13] = flow;
  }

  /** Great-circle arc between unit vectors, rising to `lift` earth radii in the middle. dashes = number of dashes (0 solid). */
  arc(p, q, col, width, { lift = 0, dashes = 0, flow = 0, fadeStart = 1 } = {}) {
    const w = Math.acos(Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
    if (w < 1e-5 || w > 3.12) return;
    const n = Math.min(64, Math.max(3, Math.ceil(w / 0.035))), s = Math.sin(w);
    let px = 0, py = 0, pz = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = Math.sin((1 - t) * w) / s, v = Math.sin(t * w) / s, h = 1 + lift * 4 * t * (1 - t);
      const x = (p[0] * u + q[0] * v) * h, y = (p[1] * u + q[1] * v) * h, z = (p[2] * u + q[2] * v) * h;
      if (i) this.seg(px, py, pz, x, y, z, col[0], col[1], col[2], col[3] * (fadeStart + (1 - fadeStart) * t), width, dashes * (t - 1 / n), dashes * t, flow);
      px = x; py = y; pz = z;
    }
  }

  commit() {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.buf.clearUpdateRanges();
    this.buf.addUpdateRange(0, this.n * 14);
    this.buf.needsUpdate = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}
