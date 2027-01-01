// Geometry, noise and curve helpers shared by every part of the organ.
// Everything in the scene is built from the few primitives in this file, so that
// all meshes carry the same attributes (position, normal, uv, color) and can be
// merged into a handful of draw calls.
import {
  BufferAttribute,
  BufferGeometry,
  Euler,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix3,
  Matrix4,
  Quaternion,
  Uint16BufferAttribute,
  Uint32BufferAttribute,
  Vector3,
} from 'three';

/** Seeded generator (mulberry32): the journey must give the same picture for the same progress. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Value noise that repeats after (px, py) lattice cells: every texture of the scene is built from it and
 * has to tile without a seam.
 */
export function tileNoise(seed) {
  const r = rng(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    vals[i] = r();
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = perm[i];
    perm[i] = perm[j];
    perm[j] = t;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const at = (ix, iy, px, py) => vals[perm[perm[(((ix % px) + px) % px) & 255] + ((((iy % py) + py) % py) & 255)]];
  const noise = (x, y, px, py) => {
    const xi = Math.floor(x),
      yi = Math.floor(y);
    const xf = x - xi,
      yf = y - yi;
    const u = xf * xf * (3 - 2 * xf),
      v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi, px, py),
      b = at(xi + 1, yi, px, py),
      c = at(xi, yi + 1, px, py),
      d = at(xi + 1, yi + 1, px, py);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  // fractal sum; u, v in 0..1 over the tile, fx and fy are the lattice cells across the tile for the first octave
  noise.fbm = (u, v, fx, fy, octaves = 4, gain = 0.5) => {
    let s = 0,
      amp = 1,
      norm = 0;
    for (let o = 0; o < octaves; o++) {
      s += amp * noise(u * fx, v * fy, fx, fy);
      norm += amp;
      amp *= gain;
      fx *= 2;
      fy *= 2;
    }
    return s / norm;
  };
  return noise;
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const _m3 = new Matrix3();
const _v = new Vector3();

/**
 * A growing triangle soup with per-vertex colour. The colour is baked shading (dark insides of
 * pipes, soot in corners): it is all the contact darkness the low tier has, and on the other tiers
 * the screen-space occlusion only deepens it.
 */
export class Geo {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.col = [];
    this.idx = [];
    // Boards cut from different planks never have quite the same tone: boxes are darkened
    // by up to this share, each by its own fixed amount.
    this.vary = 0;
  }

  get nv() {
    return this.pos.length / 3;
  }

  v(x, y, z, nx = 0, ny = 1, nz = 0, u = 0, w = 0, c = 1) {
    this.pos.push(x, y, z);
    this.nrm.push(nx, ny, nz);
    this.uv.push(u, w);
    if (typeof c === 'number') this.col.push(c, c, c);
    else this.col.push(c[0], c[1], c[2]);
    return this.pos.length / 3 - 1;
  }

  tri(a, b, c) {
    this.idx.push(a, b, c);
  }

  quad(a, b, c, d) {
    this.idx.push(a, b, c, a, c, d);
  }

  /** Triangle whose winding is chosen to agree with the normals already stored on its vertices. */
  triN(a, b, c) {
    const p = this.pos,
      n = this.nrm;
    const ax = p[a * 3],
      ay = p[a * 3 + 1],
      az = p[a * 3 + 2];
    const ux = p[b * 3] - ax,
      uy = p[b * 3 + 1] - ay,
      uz = p[b * 3 + 2] - az;
    const vx = p[c * 3] - ax,
      vy = p[c * 3 + 1] - ay,
      vz = p[c * 3 + 2] - az;
    const cx = uy * vz - uz * vy,
      cy = uz * vx - ux * vz,
      cz = ux * vy - uy * vx;
    const sx = n[a * 3] + n[b * 3] + n[c * 3],
      sy = n[a * 3 + 1] + n[b * 3 + 1] + n[c * 3 + 1],
      sz = n[a * 3 + 2] + n[b * 3 + 2] + n[c * 3 + 2];
    if (cx * sx + cy * sy + cz * sz >= 0) this.idx.push(a, b, c);
    else this.idx.push(a, c, b);
  }

  quadN(a, b, c, d) {
    this.triN(a, b, c);
    this.triN(a, c, d);
  }

  /** Smooth normals for everything added since (v0, i0); separate calls stay hard-edged against each other. */
  computeNormals(v0, i0) {
    const p = this.pos,
      n = this.nrm,
      ix = this.idx;
    for (let i = v0 * 3; i < n.length; i++) n[i] = 0;
    for (let i = i0; i < ix.length; i += 3) {
      const a = ix[i] * 3,
        b = ix[i + 1] * 3,
        c = ix[i + 2] * 3;
      const ux = p[b] - p[a],
        uy = p[b + 1] - p[a + 1],
        uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a],
        vy = p[c + 1] - p[a + 1],
        vz = p[c + 2] - p[a + 2];
      const cx = uy * vz - uz * vy,
        cy = uz * vx - ux * vz,
        cz = ux * vy - uy * vx;
      for (const k of [a, b, c]) {
        n[k] += cx;
        n[k + 1] += cy;
        n[k + 2] += cz;
      }
    }
    for (let i = v0 * 3; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l;
      n[i + 1] /= l;
      n[i + 2] /= l;
    }
  }

  /**
   * Parametric patch. f(u, v, o) fills o.x o.y o.z and may set o.u o.v (texture) and o.c (colour).
   * The normal points along dP/du × dP/dv unless `flip` is set.
   */
  grid(nu, nv, f, { closeU = false, flip = false } = {}) {
    const v0 = this.nv,
      i0 = this.idx.length;
    const o = { x: 0, y: 0, z: 0, u: 0, v: 0, c: 1 };
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        o.u = i / nu;
        o.v = j / nv;
        o.c = 1;
        f(i / nu, j / nv, o);
        this.v(o.x, o.y, o.z, 0, 1, 0, o.u, o.v, o.c);
      }
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = v0 + j * w + i,
          b = a + 1,
          c = b + w,
          d = a + w;
        if (flip) this.quad(a, d, c, b);
        else this.quad(a, b, c, d);
      }
    }
    this.computeNormals(v0, i0);
    if (closeU) {
      // The seam is two columns of vertices (the texture needs both); give them one normal.
      const n = this.nrm;
      for (let j = 0; j <= nv; j++) {
        const a = (v0 + j * w) * 3,
          b = (v0 + j * w + nu) * 3;
        const x = n[a] + n[b],
          y = n[a + 1] + n[b + 1],
          z = n[a + 2] + n[b + 2];
        const l = Math.hypot(x, y, z) || 1;
        n[a] = n[b] = x / l;
        n[a + 1] = n[b + 1] = y / l;
        n[a + 2] = n[b + 2] = z / l;
      }
    }
    return v0;
  }

  /**
   * Box with chamfered edges. The chamfer faces borrow the normals of the faces they join,
   * which shades like a rounded edge and gives every board a thin highlight: square
   * razor-sharp edges are what makes procedural joinery look like a video game.
   * `grain` is the axis the wood fibres run along (0 x, 1 y, 2 z); uv are in metres.
   */
  box(cx, cy, cz, sx, sy, sz, { bevel = 0.003, grain = 1, c = 1, uvOff = null, uvScale = 1 } = {}) {
    const h = [sx / 2, sy / 2, sz / 2];
    const b = Math.min(bevel, h[0] * 0.45, h[1] * 0.45, h[2] * 0.45);
    // Without an explicit offset every board gets its own place in the texture, derived from where it sits,
    // so that two neighbouring boards never show the same figure.
    const off = uvOff || [cx * 1.37 + cy * 0.71 + cz * 0.53, cx * 0.29 + cy * 1.13 + cz * 0.77];
    const ctr = [cx, cy, cz];
    if (this.vary > 0 && typeof c === 'number') {
      const hsh = Math.sin(cx * 127.1 + cy * 311.7 + cz * 74.7 + sx * 19.3 + sy * 7.1) * 43758.5453;
      c *= 1 - this.vary * (hsh - Math.floor(hsh));
    }
    const ids = new Array(24);
    for (let k = 0; k < 8; k++) {
      const s = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
      for (let a = 0; a < 3; a++) {
        const q = [0, 0, 0];
        for (let e = 0; e < 3; e++) q[e] = s[e] * (e === a ? h[e] : h[e] - b);
        const nn = [0, 0, 0];
        nn[a] = s[a];
        // Texture: u along the grain, v across it, in metres, so boards of any size share one scale.
        const o1 = (a + 1) % 3,
          o2 = (a + 2) % 3;
        let uu, vv;
        if (grain === a) {
          uu = q[o1];
          vv = q[o2];
        } else if (grain === o1) {
          uu = q[o1];
          vv = q[o2];
        } else {
          uu = q[o2];
          vv = q[o1];
        }
        ids[k * 3 + a] = this.v(
          ctr[0] + q[0],
          ctr[1] + q[1],
          ctr[2] + q[2],
          nn[0],
          nn[1],
          nn[2],
          (uu + off[0]) * uvScale,
          (vv + off[1]) * uvScale,
          c,
        );
      }
    }
    const id = (k, a) => ids[k * 3 + a];
    for (let a = 0; a < 3; a++) {
      const o1 = (a + 1) % 3,
        o2 = (a + 2) % 3;
      for (const s of [0, 1]) {
        const k0 = s << a;
        this.quadN(id(k0, a), id(k0 | (1 << o1), a), id(k0 | (1 << o1) | (1 << o2), a), id(k0 | (1 << o2), a));
      }
    }
    if (b > 0) {
      for (let c3 = 0; c3 < 3; c3++) {
        // edges running along axis c3
        const a1 = (c3 + 1) % 3,
          a2 = (c3 + 2) % 3;
        for (const s1 of [0, 1])
          for (const s2 of [0, 1]) {
            const k0 = (s1 << a1) | (s2 << a2),
              k1 = k0 | (1 << c3);
            this.quadN(id(k0, a1), id(k1, a1), id(k1, a2), id(k0, a2));
          }
      }
      for (let k = 0; k < 8; k++) this.triN(id(k, 0), id(k, 1), id(k, 2));
    }
    return this;
  }

  /**
   * Surface of revolution about the y axis. The profile is a list of [r, y] read with the
   * outside on the right hand (going up for an outer wall, coming down for an inner wall).
   * Profile corners sharper than `crease` degrees stay hard.
   */
  lathe(profile, segs, { a0 = 0, arc = Math.PI * 2, crease = 40, c = 1, cFn = null, uScale = 1, vScale = 1 } = {}) {
    const ring = expandProfile(profile, crease);
    const v0 = this.nv;
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (arc * i) / segs,
        s = Math.sin(a),
        co = Math.cos(a);
      for (const q of ring) {
        const col = cFn ? cFn(q.o, q.u) : c;
        this.v(q.o * s, q.u, q.o * co, q.no * s, q.nu, q.no * co, (i / segs) * uScale, q.len * vScale, col);
      }
    }
    const w = ring.length;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < w - 1; j++) {
        if (ring[j + 1].dup) continue;
        const a = v0 + i * w + j,
          b = v0 + (i + 1) * w + j;
        if (ring[j].o < 1e-9 && ring[j + 1].o < 1e-9) continue;
        this.quadN(a, b, b + 1, a + 1);
      }
    }
    return this;
  }

  /**
   * A moulding: the profile ([out, up] pairs, read upwards with the outside on the right)
   * carried along a polyline lying in a horizontal plane, mitred at the corners.
   * `side` (+1 or -1) chooses on which side of the path "out" lies.
   */
  sweep(profile, path, { closed = false, side = 1, outHint = null, crease = 40, pathCrease = 28, c = 1, uvScale = 1, uvOff = 0 } = {}) {
    const ring = expandProfile(profile, crease);
    const n = path.length;
    if (outHint) {
      // Let the caller say roughly where "out" is instead of working out the handedness of the path.
      const dx = path[1].x - path[0].x,
        dz = path[1].z - path[0].z;
      side = dz * outHint[0] - dx * outHint[1] >= 0 ? 1 : -1;
    }
    const segCount = closed ? n : n - 1;
    const outOf = (i) => {
      const a = path[i],
        b = path[(i + 1) % n];
      const dx = b.x - a.x,
        dz = b.z - a.z,
        l = Math.hypot(dx, dz) || 1;
      return [(dz / l) * side, (-dx / l) * side];
    };
    const outs = [];
    for (let i = 0; i < segCount; i++) outs.push(outOf(i));
    let dist = uvOff;
    const cosCrease = Math.cos((pathCrease * Math.PI) / 180);
    const cornerAt = (i) => {
      // mitre vector and smoothness at path vertex i
      const prev = closed ? outs[(i - 1 + segCount) % segCount] : i > 0 ? outs[i - 1] : null;
      const next = closed ? outs[i % segCount] : i < segCount ? outs[i] : null;
      if (!prev) return { m: next, smooth: true, nPrev: next, nNext: next };
      if (!next) return { m: prev, smooth: true, nPrev: prev, nNext: prev };
      let mx = prev[0] + next[0],
        mz = prev[1] + next[1];
      const l = Math.hypot(mx, mz) || 1;
      mx /= l;
      mz /= l;
      const k = 1 / Math.max(0.2, mx * prev[0] + mz * prev[1]);
      const dot = prev[0] * next[0] + prev[1] * next[1];
      const smooth = dot > cosCrease;
      return { m: [mx * k, mz * k], smooth, nPrev: smooth ? [mx, mz] : prev, nNext: smooth ? [mx, mz] : next };
    };
    for (let s = 0; s < segCount; s++) {
      const i0 = s,
        i1 = (s + 1) % n;
      const c0 = cornerAt(i0),
        c1 = cornerAt(closed ? i1 : s + 1);
      const p0 = path[i0],
        p1 = path[i1];
      const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
      const v0 = this.nv;
      for (const [pp, cc, nn, d] of [
        [p0, c0, c0.nNext, dist],
        [p1, c1, c1.nPrev, dist + segLen],
      ]) {
        for (const q of ring) {
          this.v(pp.x + cc.m[0] * q.o, pp.y + q.u, pp.z + cc.m[1] * q.o, nn[0] * q.no, q.nu, nn[1] * q.no, d * uvScale, q.len * uvScale, c);
        }
      }
      const w = ring.length;
      for (let j = 0; j < w - 1; j++) {
        if (ring[j + 1].dup) continue;
        this.quadN(v0 + j, v0 + w + j, v0 + w + j + 1, v0 + j + 1);
      }
      dist += segLen;
    }
    return this;
  }

  /**
   * Flat polygon (convex, given as [x, y, z] points) with one normal. `grain` is the axis the
   * wood fibres follow; the texture is laid in metres like on the boxes.
   */
  fan(pts, n, c = 1, grain = 1) {
    const v0 = this.nv;
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    // The second texture axis is whichever of the two remaining axes the polygon spreads along most.
    const o1 = (grain + 1) % 3,
      o2 = (grain + 2) % 3;
    const ext = (a) => Math.max(...pts.map((p) => p[a])) - Math.min(...pts.map((p) => p[a]));
    const other = ext(o1) >= ext(o2) ? o1 : o2;
    for (const p of pts)
      this.v(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, p[grain] + p[3 - grain - other] * 0.7, p[other] + p[3 - grain - other] * 0.3, c);
    for (let i = 1; i < pts.length - 1; i++) this.triN(v0, v0 + i, v0 + i + 1);
    return this;
  }

  /** Apply a matrix to everything added since vertex v0. */
  xform(v0, m) {
    _m3.getNormalMatrix(m);
    const p = this.pos,
      n = this.nrm;
    for (let i = v0 * 3; i < p.length; i += 3) {
      _v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(m);
      p[i] = _v.x;
      p[i + 1] = _v.y;
      p[i + 2] = _v.z;
      _v.set(n[i], n[i + 1], n[i + 2])
        .applyMatrix3(_m3)
        .normalize();
      n[i] = _v.x;
      n[i + 1] = _v.y;
      n[i + 2] = _v.z;
    }
    return this;
  }

  /** Mirror everything added since v0 in the plane x = 0 (and keep the triangles facing outwards). */
  mirrorX(v0, i0) {
    const p = this.pos,
      n = this.nrm,
      ix = this.idx;
    const count = this.nv - v0;
    const iEnd = ix.length;
    for (let i = v0; i < v0 + count; i++) {
      this.pos.push(-p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      this.nrm.push(-n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
      this.uv.push(this.uv[i * 2] + 0.37, this.uv[i * 2 + 1] + 0.11);
      this.col.push(this.col[i * 3], this.col[i * 3 + 1], this.col[i * 3 + 2]);
    }
    for (let i = i0; i < iEnd; i += 3) ix.push(ix[i] + count, ix[i + 2] + count, ix[i + 1] + count);
    return this;
  }

  /** Take in a three.js geometry (used for the extruded carvings). */
  addBufferGeometry(bg, m = null, c = 1) {
    const v0 = this.nv;
    const P = bg.attributes.position,
      N = bg.attributes.normal,
      U = bg.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      this.v(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), U ? U.getX(i) : 0, U ? U.getY(i) : 0, c);
    }
    if (bg.index) for (let i = 0; i < bg.index.count; i++) this.idx.push(v0 + bg.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.idx.push(v0 + i);
    if (m) this.xform(v0, m);
    return v0;
  }

  add(other, m = null) {
    const v0 = this.nv;
    for (const x of other.pos) this.pos.push(x);
    for (const x of other.nrm) this.nrm.push(x);
    for (const x of other.uv) this.uv.push(x);
    for (const x of other.col) this.col.push(x);
    for (const x of other.idx) this.idx.push(x + v0);
    if (m) this.xform(v0, m);
    return v0;
  }

  get triangles() {
    return this.idx.length / 3;
  }

  /**
   * `upright`: the geometry is a body round the y axis whose texture runs round it (a pipe). It
   * then gets tangents worked out from the normals. Without them the shader derives the tangent
   * frame from screen-space differences, which breaks down on a silhouette: there the normal map
   * and the anisotropic sheen turn single pixels into mirrors of the window, and a row of pipes
   * gets an edge of sparks.
   */
  build(upright = false) {
    const steps = this.slowly(upright);
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
    }
  }

  /**
   * build() as a generator that yields after every attribute: the carving of the case is a hundred
   * thousand triangles and more, and copying them into buffers in one go holds the page too long.
   */
  *slowly(upright = false) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    yield;
    g.setAttribute('normal', new Float32BufferAttribute(this.nrm, 3));
    yield;
    if (upright) {
      const n = this.nrm,
        t = new Float32Array((n.length / 3) * 4);
      for (let i = 0, k = 0; i < n.length; i += 3, k += 4) {
        const l = Math.hypot(n[i + 2], n[i]);
        t[k] = l > 1e-4 ? n[i + 2] / l : 1;
        t[k + 2] = l > 1e-4 ? -n[i] / l : 0;
        t[k + 3] = 1;
      }
      g.setAttribute('tangent', new BufferAttribute(t, 4));
    }
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    yield;
    g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
    yield;
    g.setIndex(this.nv > 65535 ? new Uint32BufferAttribute(this.idx, 1) : new Uint16BufferAttribute(this.idx, 1));
    yield;
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/**
 * Turn a 2D profile into vertices with normals: smooth where the line bends gently,
 * doubled (hard) where it turns sharply. Shared by lathe() and sweep().
 */
function expandProfile(profile, creaseDeg) {
  const n = profile.length;
  const segN = [];
  for (let i = 0; i < n - 1; i++) {
    const dO = profile[i + 1][0] - profile[i][0],
      dU = profile[i + 1][1] - profile[i][1];
    const l = Math.hypot(dO, dU) || 1;
    segN.push([dU / l, -dO / l]);
  }
  const cosC = Math.cos((creaseDeg * Math.PI) / 180);
  const out = [];
  let len = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) len += Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]);
    const a = i > 0 ? segN[i - 1] : null,
      b = i < n - 1 ? segN[i] : null;
    const base = { o: profile[i][0], u: profile[i][1], len };
    if (a && b) {
      if (a[0] * b[0] + a[1] * b[1] > cosC) {
        const x = a[0] + b[0],
          y = a[1] + b[1],
          l = Math.hypot(x, y) || 1;
        out.push({ ...base, no: x / l, nu: y / l, dup: false });
      } else {
        out.push({ ...base, no: a[0], nu: a[1], dup: false });
        out.push({ ...base, no: b[0], nu: b[1], dup: true });
      }
    } else {
      const s = a || b;
      out.push({ ...base, no: s[0], nu: s[1], dup: false });
    }
  }
  return out;
}

/** Sample an arc of a moulding curve: quarter rounds, coves and ogees are all built from these. */
export function arcPts(cx, cy, r, a0, a1, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

/**
 * Fill an InstancedMesh from a list of matrices, optional colours, and optional texture places
 * (four numbers per instance: scale and offset, read by the material hook as attribute aUv).
 * The unit geometry is shared between the tiers' instanced meshes only by reference to its own
 * buffers: the instance attribute lives on a shallow copy, so one geometry can serve several meshes.
 */
export function instanced(geometry, material, matrices, colors = null, uvs = null, own = null) {
  let geo = geometry;
  if (uvs) {
    geo = new InstancedBufferGeometry();
    geo.index = geometry.index;
    for (const k of Object.keys(geometry.attributes)) geo.setAttribute(k, geometry.attributes[k]);
    geo.setAttribute('aUv', new InstancedBufferAttribute(new Float32Array(uvs), 4));
    // two numbers of its own for every pipe (pipes.js, PipeSet.put): read by the front pipes' material as aPipe
    if (own) geo.setAttribute('aPipe', new InstancedBufferAttribute(new Float32Array(own), 2));
    geo.instanceCount = matrices.length;
    geo.boundingSphere = geometry.boundingSphere;
    geo.boundingBox = geometry.boundingBox;
  }
  const mesh = new InstancedMesh(geo, material, matrices.length);
  for (let i = 0; i < matrices.length; i++) mesh.setMatrixAt(i, matrices[i]);
  if (colors) for (let i = 0; i < colors.length; i++) mesh.setColorAt(i, colors[i]);
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.computeBoundingBox();
  return mesh;
}

const _q = new Quaternion();
const _s = new Vector3();
const _p = new Vector3();
const _e = new Euler();
/** Matrix from position, y rotation and scale: the common case for pipes, keys and knobs. */
export function trs(x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
  _e.set(rx, ry, rz, 'YXZ');
  return new Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, sy, sz));
}

/**
 * A curve through keys given at uneven times (cubic Hermite, tangents by finite differences, zero at both ends):
 * speed and direction stay continuous through every key and the move starts and stops by itself.
 * keys: [{ t, v: number[] }]. The returned function fills `out` and allocates nothing.
 */
export function makeTrack(keys) {
  const n = keys.length;
  const dim = keys[0].v.length;
  const tan = keys.map((k, i) => {
    if (i === 0 || i === n - 1) return new Array(dim).fill(0);
    const a = keys[i - 1],
      b = keys[i + 1];
    return k.v.map((_, d) => (b.v[d] - a.v[d]) / (b.t - a.t));
  });
  return (t, out) => {
    t = clamp(t, keys[0].t, keys[n - 1].t);
    let i = 0;
    while (i < n - 2 && t > keys[i + 1].t) i++;
    const a = keys[i],
      b = keys[i + 1];
    const h = b.t - a.t,
      s = (t - a.t) / h,
      s2 = s * s,
      s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1,
      h10 = s3 - 2 * s2 + s,
      h01 = -2 * s3 + 3 * s2,
      h11 = s3 - s2;
    for (let d = 0; d < dim; d++) out[d] = h00 * a.v[d] + h10 * h * tan[i][d] + h01 * b.v[d] + h11 * h * tan[i + 1][d];
    return out;
  };
}
