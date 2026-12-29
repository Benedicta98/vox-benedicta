// Moving matter: smoke, ash columns, dust, impact clouds, flames, precipitation, tornado
// funnels and the glow of explosions. All motion is stateless (evaluated in the vertex
// shader from a seed and the clock); positions and strength come from emitters that are
// derived from the probe — no emitter exists without a simulation value behind it.

import * as THREE from 'three';
import { COMMON } from './shaders.js';
import { hash01, saturate, clamp } from './mathx.js';

const MAX_EM = 20;
/** Emitter kinds. */
export const PLUME = 0, COLUMN = 1, MUSHROOM = 2, SURGE = 3, FLAME = 4;

const P_VERT = /* glsl */ `
${COMMON}
attribute vec3 aCorner;
attribute vec4 aRnd;
attribute float aEm;
uniform vec4 uEmA[${MAX_EM}];      // x, y, z (km), strength
uniform vec4 uEmB[${MAX_EM}];      // height km, spread km, life s, kind
uniform vec4 uEmC[${MAX_EM}];      // rgb albedo, glow
uniform vec4 uEmD[${MAX_EM}];      // puff size km, wind drift km, progress 0..1, foot radius km
varying vec2 vQ;
varying vec4 vC;
varying vec3 vWorld;
varying vec3 vR;
varying vec3 vU;
varying float vGlow;
void main() {
  int k = int(aEm + 0.5);
  vec4 A = vec4(0.0), B = vec4(1.0), C = vec4(0.0), D = vec4(0.0);
  for (int n = 0; n < ${MAX_EM}; n++) if (n == k) { A = uEmA[n]; B = uEmB[n]; C = uEmC[n]; D = uEmD[n]; }
  float t = fract(aRnd.x + uTime / max(B.z, 0.1));
  float ang = aRnd.y * 6.2832, rr = sqrt(aRnd.z);
  vec3 pos = A.xyz;
  float size = D.x, alpha = A.w;
  vec2 wd = uWind.xy;
  vGlow = 0.0;
  if (B.w < 0.5) {                                             // smoke / steam / dust plume
    float up = 1.0 - pow(1.0 - t, 1.6);
    pos.y += B.x * up;
    pos.xz += vec2(cos(ang), sin(ang)) * (D.w * rr + B.y * rr * t) + wd * D.y * pow(t, 1.35);
    size *= 0.3 + 1.25 * pow(t, 0.75);
    alpha *= smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.45, 1.0, t));
    vGlow = C.w * exp(-t * 26.0);
  } else if (B.w < 1.5) {                                      // eruption column with umbrella
    float tc = 0.42;
    if (t < tc) {
      float u = t / tc;
      pos.y += B.x * (1.0 - pow(1.0 - u, 1.5));
      float wob = B.x * (0.018 + 0.1 * u * u);
      pos.xz += vec2(cos(ang), sin(ang)) * wob * rr + wd * D.y * 0.16 * u * u;
      size *= 0.24 + 0.9 * u;
      alpha *= smoothstep(0.0, 0.02, t);
      vGlow = C.w * exp(-u * 13.0);
    } else {
      float u = (t - tc) / (1.0 - tc);
      pos.y += B.x * (1.0 + 0.07 * (aRnd.w - 0.5) * (1.0 + 3.0 * u) - 0.05 * u);
      pos.xz += vec2(cos(ang), sin(ang)) * B.y * (0.08 + 0.92 * sqrt(u)) * (0.35 + 0.65 * rr) + wd * D.y * (0.16 + 0.84 * u);
      size *= 1.15 + 1.3 * u;
      alpha *= 1.0 - smoothstep(0.35, 1.0, u);
    }
  } else if (B.w < 2.5) {                                      // impact / blast cloud, driven by its age
    float M = D.z, rise = B.x * (1.0 - pow(1.0 - M, 2.2));
    if (aRnd.x < 0.3) {                                        // stem
      float u = fract(aRnd.x * 3.333 + uTime * 0.03);
      pos.y += rise * u * 0.92;
      pos.xz += vec2(cos(ang), sin(ang)) * rr * B.y * (0.16 + 0.12 * abs(u - 0.4));
      size *= 0.6;
      vGlow = C.w * (1.0 - u);
    } else if (aRnd.x < 0.86) {                                // rolling cap
      float roll = aRnd.w * 6.2832 + uTime * 0.35 * (1.0 - 0.7 * M);
      float R = B.y * (0.25 + 0.75 * M), tr = R * 0.42;
      pos.y += rise + sin(roll) * tr * 0.75;
      pos.xz += vec2(cos(ang), sin(ang)) * (R * 0.62 + cos(roll) * tr);
      vGlow = C.w * smoothstep(0.4, -0.8, sin(roll));
    } else {                                                   // base surge
      pos.xz += vec2(cos(ang), sin(ang)) * B.y * (0.4 + 1.6 * M) * (0.6 + 0.4 * rr);
      pos.y += size * 0.25;
      alpha *= 1.0 - 0.6 * M;
    }
    pos.xz += wd * D.y * M * M;
    size *= 0.35 + 0.8 * M;
  } else if (B.w < 3.5) {                                      // ground-hugging density current
    float dirA = D.z * 6.2832 + (aRnd.y - 0.5) * 0.7;
    float run = (0.1 + 0.9 * t) * B.y;
    pos.xz += vec2(cos(dirA), sin(dirA)) * run + vec2(-sin(dirA), cos(dirA)) * (rr - 0.5) * 0.25 * run;
    pos.y = max(meshHeight(pos.xz), 0.0) + size * (0.2 + 0.7 * t) + B.x * t * t * aRnd.w;
    size *= 0.45 + 1.1 * t;
    alpha *= smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.5, 1.0, t));
    vGlow = C.w * exp(-t * 6.0);
  } else {                                                     // flames along the edge of the burnt area
    vec2 dir = vec2(cos(ang), sin(ang));
    float R = D.w;
    for (int i = 0; i < 3; i++) {
      vec2 q = A.xz + dir * R;
      float pattern = texture2D(uNoise, q * 0.061 + 0.37).r * 0.62 + texture2D(uNoise, q * 0.83).g * 0.38;
      R = mix(R, max(D.w * 0.1, D.w - (pattern - 0.5) * D.w * 0.9), 0.75);
    }
    pos.xz = A.xz + dir * R + (vec2(aRnd.z, aRnd.w) - 0.5) * 0.09;
    pos.y = meshHeight(pos.xz) + B.x * t * (0.4 + 0.6 * aRnd.w);
    pos.xz += wd * D.y * t;
    size *= (0.5 + aRnd.w) * (1.0 - 0.7 * t);
    alpha *= smoothstep(0.0, 0.1, t) * (1.0 - t) * step(0.001, meshHeight(pos.xz));
    vGlow = C.w * (1.0 - 0.6 * t);
  }
  vWorld = pos;
  vec3 view = normalize(pos - cameraPosition);
  vec3 right = normalize(cross(view, vec3(0.0, 1.0, 0.001)));
  vec3 up = cross(right, view);
  float ro = aRnd.w * 6.28 + uTime * 0.05 * (aRnd.z - 0.5);
  if (B.w > 3.5) ro = 0.0;
  float c = cos(ro), s = sin(ro);
  vec2 q = vec2(c * aCorner.x - s * aCorner.y, s * aCorner.x + c * aCorner.y);
  vR = c * right + s * up; vU = -s * right + c * up;
  float dcam = length(pos - cameraPosition);
  alpha *= smoothstep(size * 0.25, size * 1.1, dcam);          // never fill the lens
  vec3 w = pos + (right * q.x + up * q.y * (B.w > 3.5 ? 1.6 : 1.0)) * size;
  w.y -= curveDrop(pos.xz);
  vQ = aCorner.xy;
  vC = vec4(C.rgb * (0.85 + 0.3 * aRnd.z), alpha);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  if (alpha < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const P_FRAG = /* glsl */ `
${COMMON}
uniform sampler2D uPuff;
varying vec2 vQ;
varying vec4 vC;
varying vec3 vWorld;
varying vec3 vR;
varying vec3 vU;
varying float vGlow;
void main() {
  vec4 p = texture2D(uPuff, vQ * 0.5 + 0.5);
  float a = p.a * vC.a;
  if (a < 0.004) discard;
  vec3 n = p.xyz * 2.0 - 1.0;
  vec3 N = normalize(vR * n.x + vU * n.y + normalize(cameraPosition - vWorld) * n.z);
  float wrap = max(dot(N, uLightDir) * 0.62 + 0.38, 0.0);
  float thin = pow(max(dot(normalize(vWorld - cameraPosition), uLightDir), 0.0), 6.0) * (1.0 - p.a) * 0.7;
  vec3 lit = vC.rgb * (uLightColor * (wrap * wrap + thin) * 0.62 + mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5) * 1.05);
  lit += vec3(1.0, 0.27, 0.05) * vGlow * (0.35 + p.a);
  lit += vec3(0.7, 0.8, 1.1) * uFlash.z * exp(-distance(vWorld.xz, uFlash.xy) / 6.0) * vC.rgb * 2.0;
  vec3 c = applyFog(lit, vWorld);
  gl_FragColor = vec4(c, a);
}`;

const W_VERT = /* glsl */ `
${COMMON}
attribute vec3 aCorner;
attribute vec4 aRnd;
uniform vec4 uFall;       // share of drops used, fall speed m/s, streak length s, size m
uniform vec4 uFall2;      // box half size m, flutter, -, -
varying float vA;
varying vec2 vQ;
void main() {
  float box = uFall2.x * 0.001;
  vec3 vel = vec3(uWind.x * uWind.w * 0.75, -uFall.y, uWind.y * uWind.w * 0.75) * 0.001;
  vec3 p = (aRnd.xyz * 2.0 - 1.0) * box + vel * uTime * (0.85 + 0.3 * aRnd.w);
  p.xz += uFall2.y * vec2(sin(uTime * 1.7 + aRnd.w * 40.0), cos(uTime * 1.3 + aRnd.w * 70.0)) * 0.0005;
  p = mod(p - cameraPosition + box, 2.0 * box) - box;          // wraps around the camera
  vec3 w = cameraPosition + p;
  vec3 view = normalize(p + 1e-6);
  vec3 ax = normalize(vel);
  vec3 side = normalize(cross(ax, view));
  float d = length(p);
  float len = max(length(vel) * uFall.z, uFall.w * 0.001);
  float wid = uFall.w * 0.001 * (1.0 + d * 9.0);
  if (uFall.z <= 0.0) { ax = normalize(cross(side, view)); len = wid; }
  w += side * aCorner.x * wid + ax * aCorner.y * len;
  vQ = aCorner.xy;
  vA = step(aRnd.w, uFall.x) * smoothstep(0.0006, 0.004, d) * (1.0 - smoothstep(box * 0.6, box, d));
  gl_Position = vA <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const W_FRAG = /* glsl */ `
${COMMON}
uniform vec4 uFallC;      // rgb, alpha
varying float vA;
varying vec2 vQ;
void main() {
  float a = (1.0 - smoothstep(0.3, 1.0, abs(vQ.x))) * (1.0 - smoothstep(0.4, 1.0, abs(vQ.y)));
  vec3 c = uFallC.rgb * (uAmbSky * 1.5 + uLightColor * 0.3 + vec3(0.7, 0.8, 1.0) * uFlash.z * 0.4 + 0.004);
  gl_FragColor = vec4(c, a * vA * uFallC.a);
}`;

const F_VERT = /* glsl */ `
${COMMON}
uniform vec4 uFun;        // x, z, ground radius km, strength
uniform vec2 uFunH;       // ground y, cloud base y
varying vec3 vN;
varying vec3 vWorld;
varying vec2 vUv2;
void main() {
  float h = uv.y;
  float a = uv.x * 6.28318;
  float r = uFun.z * (0.55 + 0.8 * h + 5.5 * pow(h, 4.0));
  float sway = sin(uTime * 0.35 + h * 2.6 + uFun.x) * 0.16 * (1.0 - h) + sin(uTime * 0.21 + h * 5.0) * 0.05;
  vec3 p = vec3(uFun.x + cos(a) * r + sway + uWind.x * 0.25 * h, mix(uFunH.x, uFunH.y, h), uFun.y + sin(a) * r + cos(uTime * 0.27 + h * 2.1) * 0.12 * (1.0 - h) + uWind.y * 0.25 * h);
  vN = vec3(cos(a), 0.0, sin(a));
  vWorld = p;
  vUv2 = uv;
  p.y -= curveDrop(p.xz);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const F_FRAG = /* glsl */ `
${COMMON}
uniform vec4 uFun;
varying vec3 vN;
varying vec3 vWorld;
varying vec2 vUv2;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  float f = abs(dot(normalize(vN), normalize(vec3(V.x, 0.0, V.z))));
  float n = mix(0.5, texture2D(uNoise, vec2(vUv2.x - uTime * 0.22 + vUv2.y * 0.9, vUv2.y * 0.16 + uTime * 0.02), 2.5).b, 0.75);
  float a = smoothstep(0.05, 0.6, f) * (0.5 + 0.7 * n) * (1.0 - 0.35 * vUv2.y) * uFun.w;
  vec3 col = mix(vec3(0.2, 0.17, 0.14), vec3(0.24, 0.25, 0.27), vUv2.y) * (0.55 + 0.7 * n);
  vec3 lit = col * (uAmbSky * 0.95 + uLightColor * 0.35 * max(dot(vN, uLightDir) * 0.6 + 0.4, 0.0));
  gl_FragColor = vec4(applyFog(lit, vWorld), min(a, 0.97));
}`;

const G_VERT = /* glsl */ `
uniform vec4 uBall;       // x, y, z, radius km
varying vec2 vQ;
void main() {
  vQ = position.xy;
  vec4 v = viewMatrix * vec4(uBall.xyz, 1.0);
  v.xy += position.xy * uBall.w;
  gl_Position = projectionMatrix * v;
}`;
const G_FRAG = /* glsl */ `
uniform vec4 uBallC;      // rgb, hardness 0 glow .. 1 ball
varying vec2 vQ;
void main() {
  float r = length(vQ);
  if (r > 1.0) discard;
  float glow = pow(1.0 - r, 2.6);
  float ball = 1.0 - smoothstep(0.24, 0.34, r);
  gl_FragColor = vec4(uBallC.rgb * (glow * 0.55 + ball * uBallC.a * 2.2), 1.0);
}`;

export const FX_TIERS = {
  low: { puffs: 420, drops: 1400 },
  mid: { puffs: 900, drops: 3000 },
  high: { puffs: 1700, drops: 6000 },
};

function quads(n, seed, withEm) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute('aCorner', g.attributes.position);
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const r = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) r[i] = hash01(i, 13, seed);
  g.setAttribute('aRnd', new THREE.InstancedBufferAttribute(r, 4));
  if (withEm) g.setAttribute('aEm', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = n;
  return g;
}

export class Effects {
  constructor(globals, shared, tier, defines = {}) {
    this.group = new THREE.Group();
    this.tier = tier;
    const v4s = () => Array.from({ length: MAX_EM }, () => new THREE.Vector4());
    this.pu = { ...globals, uPuff: { value: shared.puffTex }, uEmA: { value: v4s() }, uEmB: { value: v4s() }, uEmC: { value: v4s() }, uEmD: { value: v4s() } };
    this.puffGeo = quads(tier.puffs, 77, true);
    this.puffs = new THREE.Mesh(this.puffGeo, new THREE.ShaderMaterial({ uniforms: this.pu, vertexShader: P_VERT, fragmentShader: P_FRAG, defines: { ...defines }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.puffs.frustumCulled = false;
    this.puffs.renderOrder = 5;
    this.weights = new Float32Array(MAX_EM);
    this.count = 0;
    this._sig = '';

    this.wu = { ...globals, uFall: { value: new THREE.Vector4() }, uFall2: { value: new THREE.Vector4(40, 0, 0, 0) }, uFallC: { value: new THREE.Vector4() } };
    this.dropGeo = quads(tier.drops, 99, false);
    this.drops = new THREE.Mesh(this.dropGeo, new THREE.ShaderMaterial({ uniforms: this.wu, vertexShader: W_VERT, fragmentShader: W_FRAG, defines: { ...defines }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 9;

    this.funnels = [];
    this.funGeo = new THREE.PlaneGeometry(1, 1, 36, 26);
    for (let i = 0; i < 3; i++) {
      const u = { ...globals, uFun: { value: new THREE.Vector4() }, uFunH: { value: new THREE.Vector2() } };
      const m = new THREE.Mesh(this.funGeo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: F_VERT, fragmentShader: F_FRAG, defines: { ...defines }, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 4;
      this.funnels.push(m);
      this.group.add(m);
    }

    this.ballU = { uBall: { value: new THREE.Vector4() }, uBallC: { value: new THREE.Vector4() } };
    this.ballGeo = new THREE.PlaneGeometry(2, 2);
    this.ball = new THREE.Mesh(this.ballGeo, new THREE.ShaderMaterial({ uniforms: this.ballU, vertexShader: G_VERT, fragmentShader: G_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ball.frustumCulled = false; this.ball.visible = false; this.ball.renderOrder = 7;
    this.group.add(this.puffs, this.drops, this.ball);
    this.materials = [this.puffs.material, this.drops.material, ...this.funnels.map((m) => m.material)];
  }

  begin() { this.count = 0; }

  /** Adds an emitter. o: { kind, x, y, z, k, h, spread, life, size, drift, r, g, b, glow, prog, foot, w } */
  emit(o) {
    if (this.count >= MAX_EM || !(o.k > 0.01)) return;
    const i = this.count++;
    this.pu.uEmA.value[i].set(o.x, o.y, o.z, Math.min(o.k, 1));
    this.pu.uEmB.value[i].set(o.h, o.spread, o.life || 20, o.kind);
    this.pu.uEmC.value[i].set(o.r, o.g, o.b, o.glow || 0);
    this.pu.uEmD.value[i].set(o.size, o.drift || 0, o.prog || 0, o.foot || 0);
    this.weights[i] = o.w || 1;
  }

  /** Distributes the particles over the emitters (only when the set changed). */
  end() {
    let total = 0, sig = '';
    for (let i = 0; i < this.count; i++) { total += this.weights[i]; sig += `${this.weights[i].toFixed(1)},`; }
    this.puffs.visible = this.count > 0;
    if (sig === this._sig) return;
    this._sig = sig;
    const em = this.puffGeo.attributes.aEm, n = this.tier.puffs;
    let k = 0;
    for (let i = 0; i < this.count; i++) {
      const m = i === this.count - 1 ? n - k : Math.round((n * this.weights[i]) / total);
      for (let j = 0; j < m && k < n; j++) em.array[k++] = i;
    }
    this.puffGeo.instanceCount = k;
    em.needsUpdate = true;
  }

  /** Rain, hail, snow or falling ash around the camera, from the probe's rates. */
  precipitation(s, camAboveCloud) {
    const f = this.wu.uFall.value, f2 = this.wu.uFall2.value, c = this.wu.uFallC.value;
    const ashFall = s.ashAir > 0.12 ? saturate(s.ashAir * 1.1) : 0;
    let on = true;
    if (s.snowCmH > 0.03) {
      f.set(0.12 + 0.88 * (1 - Math.exp(-s.snowCmH / 1.2)), 1.5 + s.windMs * 0.05, s.windMs > 14 ? 0.022 : 0, 0.02);
      f2.set(24, 1, 0, 0);
      c.set(0.95, 0.98, 1.05, 0.8);
    } else if (s.rainMmH > 0.35) {
      const k = 1 - Math.exp(-s.rainMmH / 16);
      f.set(0.1 + 0.9 * k, 9, 0.055, 0.0035 + 0.0035 * k);
      f2.set(26, 0, 0, 0);
      c.set(0.75, 0.82, 0.92, 0.2 + 0.24 * k);
    } else if (ashFall > 0) {
      f.set(ashFall, 1.1, 0, 0.018);
      f2.set(26, 1.6, 0, 0);
      c.set(0.42, 0.4, 0.38, 0.85);
    } else on = false;
    this.drops.visible = on && !camAboveCloud;
  }

  funnel(i, t, groundY, topY) {
    const m = this.funnels[i];
    m.visible = t.k > 0.02;
    if (!m.visible) return;
    m.material.uniforms.uFun.value.set(t.x, t.z, clamp(t.radius, 0.04, 0.5), saturate(0.45 + t.k));
    m.material.uniforms.uFunH.value.set(groundY - 0.02, topY);
  }

  dispose() {
    for (const m of [this.puffs, this.drops, this.ball, ...this.funnels]) m.material.dispose();
    this.puffGeo.dispose(); this.dropGeo.dispose(); this.funGeo.dispose(); this.ballGeo.dispose();
  }
}

/**
 * Turns the probe state into emitters. groundY(x, z) gives the scene height.
 * @param {Effects} fx @param {object} s probe state @param {object} probe @param {object} place
 */
export function emitFromProbe(fx, s, probe, place, groundY, meteor) {
  fx.begin();
  const windKm = clamp(s.windMs / 9, 0.15, 5);
  // -- impact cloud (meteor_impact: energyMt, age)
  if (meteor && meteor.cloud > 0.01) {
    const H = meteor.cloudH, y = groundY(s.metX, s.metZ);
    fx.emit({ kind: MUSHROOM, x: s.metX, y, z: s.metZ, k: 0.92 * meteor.fade, h: H, spread: H * 0.55, size: H * 0.24, drift: windKm * H * 0.25, prog: meteor.cloud,
      r: 0.34, g: 0.29, b: 0.25, glow: meteor.heat * 5, w: 6 });
  }
  // -- volcano (volcanic_eruption: plumeKm, vei, phase)
  if (s.volPlumeKm > 0.05 && s.volInPatch) {
    const y = groundY(s.volX, s.volZ), H = s.volPlumeKm;
    fx.emit({ kind: COLUMN, x: s.volX, y: y - 0.05, z: s.volZ, k: 0.97, h: H, spread: H * (0.55 + s.volVei * 0.05), life: 55 + H * 1.5, size: H * 0.13, drift: windKm * H * 0.55,
      r: 0.17, g: 0.155, b: 0.145, glow: 2.6 * s.volActive, w: 7 });
    if (s.volPyro > 0.02) {
      for (let i = 0; i < 2; i++) {
        fx.emit({ kind: SURGE, x: s.volX, y, z: s.volZ, k: 0.9 * saturate(s.volPyro * 2), h: 0.7, spread: 3.5 + s.volPyro * 6, life: 26, size: 0.75, prog: hash01(i, 61, place.seed), r: 0.24, g: 0.215, b: 0.195, glow: 0.9, w: 1.4 });
      }
    }
  } else if (s.volUnrest > 0 && s.volInPatch) {
    fx.emit({ kind: PLUME, x: s.volX, y: groundY(s.volX, s.volZ), z: s.volZ, k: 0.55 * s.volUnrest, h: 1.3, spread: 0.3, life: 40, size: 0.4, drift: windKm * 0.7, r: 0.75, g: 0.76, b: 0.78, w: 1 });
  }
  // -- wildfire (event position, areaKm2, phase)
  if (s.fireActive && s.fireFront > 0.02) {
    const R = clamp(s.fireRadius, 0.25, place.half * 0.9);
    fx.emit({ kind: FLAME, x: s.fireX, y: 0, z: s.fireZ, k: 0.9 * s.fireFront, h: 0.07, spread: 0, life: 1.6, size: 0.032, drift: 0.02 * windKm, foot: R, r: 0.05, g: 0.03, b: 0.02, glow: 5, w: 2.2 });
    for (let i = 0; i < 6; i++) {
      const a = (i + hash01(i, 21, place.seed)) * 1.047, x = s.fireX + Math.cos(a) * R * 0.85, z = s.fireZ + Math.sin(a) * R * 0.85;
      if (Math.abs(x) > place.half || Math.abs(z) > place.half) continue;
      fx.emit({ kind: PLUME, x, y: groundY(x, z), z, k: 0.62 * s.fireFront, h: 1.1 + 0.5 * Math.sqrt(R), spread: 0.35 + R * 0.12, life: 42 + i * 3, size: 0.42 + R * 0.09, drift: windKm * 1.9, foot: R * 0.16,
        r: 0.2, g: 0.17, b: 0.145, glow: 1.6, w: 1 });
    }
  } else if (s.fire > 0.004) {
    for (let i = 0; i < 4; i++) {
      const a = hash01(i, 31, place.seed) * 6.283, d = 5 + 14 * hash01(i, 32, place.seed), x = Math.cos(a) * d, z = Math.sin(a) * d;
      const y = groundY(x, z);
      if (y < 0.002) continue;
      fx.emit({ kind: PLUME, x, y, z, k: 0.5 * saturate(s.fire * 12), h: 1.6, spread: 0.5, life: 45, size: 0.5, drift: windKm * 1.8, foot: 0.3, r: 0.2, g: 0.17, b: 0.15, glow: 1.4, w: 1 });
    }
  }
  // -- dust and small fires over damaged districts (cities.damage, quake phase)
  const c0 = place.cities[0], st = probe.cities[0];
  if (c0 && st) {
    if (s.dust > 0.02) {
      for (let i = 0; i < 4; i++) {
        const a = hash01(i, 41, c0.seed) * 6.283, d = c0.radius * 0.32 * hash01(i, 42, c0.seed), x = c0.x + Math.cos(a) * d, z = c0.z + Math.sin(a) * d;
        fx.emit({ kind: PLUME, x, y: groundY(x, z), z, k: 0.24 * saturate(s.dust * 2.2), h: 0.1, spread: 0.3, life: 30, size: 0.15, drift: windKm * 0.25, foot: 0.45, r: 0.45, g: 0.4, b: 0.33, w: 0.8 });
      }
    }
    const fires = saturate((st.damage - 0.12) * 2.4) * saturate(s.dust * 3 + (s.metAgeH < 60 ? 1 : 0));
    for (let i = 0; i < 4 && fires > 0.03; i++) {
      const a = hash01(i, 51, c0.seed) * 6.283, d = c0.radius * 0.5 * hash01(i, 52, c0.seed), x = c0.x + Math.cos(a) * d, z = c0.z + Math.sin(a) * d;
      if (groundY(x, z) < 0.002) continue;
      fx.emit({ kind: PLUME, x, y: groundY(x, z) + 0.01, z, k: 0.7 * fires, h: 0.62, spread: 0.09, life: 34 + i * 4, size: 0.085, drift: windKm * 0.8, foot: 0.018, r: 0.06, g: 0.056, b: 0.053, glow: 3.2, w: 0.9 });
    }
  }
  // -- industrial accident (kind, severity)
  if (s.indActive > 0.02 && s.indKind !== 2 && s.indKind !== 3) {
    const y = groundY(s.indX, s.indZ), k = s.indActive * (0.45 + 0.55 * s.indSeverity), chem = s.indKind === 0, nuc = s.indKind === 1;
    fx.emit({ kind: PLUME, x: s.indX, y, z: s.indZ, k: 0.8 * k, h: 0.5 + 1.2 * s.indSeverity, spread: 0.22, life: 40, size: 0.26, drift: windKm * 1.2, foot: 0.03,
      r: chem ? 0.42 : nuc ? 0.5 : 0.06, g: chem ? 0.4 : nuc ? 0.5 : 0.055, b: chem ? 0.2 : nuc ? 0.52 : 0.05, glow: s.indKind === 4 ? 4 : chem ? 0.8 : 0, w: 2 });
  }
  // -- landslide dust, tornado debris
  if (s.slideActive > 0.02) fx.emit({ kind: PLUME, x: s.slideX, y: groundY(s.slideX, s.slideZ), z: s.slideZ, k: 0.5 * s.slideActive, h: 0.25, spread: 0.5, life: 28, size: 0.25, drift: windKm * 0.3, foot: 0.4, r: 0.38, g: 0.31, b: 0.23, w: 1 });
  for (const t of probe.tornadoes) {
    if (t.k > 0.05) fx.emit({ kind: PLUME, x: t.x, y: groundY(t.x, t.z), z: t.z, k: 0.8 * saturate(t.k + 0.3), h: 0.16, spread: t.radius * 2.6, life: 3.5, size: t.radius * 1.5, foot: t.radius * 1.2, r: 0.24, g: 0.2, b: 0.16, w: 1 });
  }
  fx.end();
}
