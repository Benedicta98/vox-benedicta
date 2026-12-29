// Sky dome (sun, moon, stars, aurora, cloud deck seen from below), the cloud deck seen from
// above, and lightning bolts. Cloud cover, storm shape and motion come from the shared
// uniforms (fields.precip, cyclone / thunderstorm events, wind); the aurora from the Kp index.

import * as THREE from 'three';
import { COMMON } from './shaders.js';

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const DOME_FRAG = /* glsl */ `
${COMMON}
uniform vec4 uStars;     // visibility, sidereal angle, aurora strength, moon phase
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyColor(d);
  float T = 1.0;
  float cd = 0.0;
  if (d.y > 0.012 && cameraPosition.y < uCloud.y) {
    // three slices through the deck give it some body
    float vis = smoothstep(0.012, 0.09, d.y);
    vec3 lit = vec3(0.0);
    for (int i = 0; i < CLOUD_SLICES; i++) {
      float h = uCloud.y + uCloud.z * float(i) * 0.4 - cameraPosition.y;
      vec2 q = cameraPosition.xz + d.xz * (h / (d.y + 0.02));
      float a = cloudDensity(q);
      if (a > 0.003) {
        float toward = cloudDensity(q + uLightDir.xz * 1.6);
        float bright = mix(1.0, 0.34, a) * (1.0 - 0.45 * toward);
        float mu = max(dot(d, uLightDir), 0.0);
        vec3 c = (uAmbSky * 1.25 + uSkyHorizon * 0.35) * (0.45 + 0.55 * bright) + uSunColor * (0.10 * bright + 0.5 * pow(mu, 12.0) * (1.0 - a) + 0.03);
        c *= 1.0 - 0.55 * uCloud.w * a;
        c += vec3(0.7, 0.8, 1.1) * uFlash.z * exp(-dot(q - uFlash.xy, q - uFlash.xy) / 40.0) * 1.6;
        float aa = a * (CLOUD_SLICES > 1 ? 0.62 : 0.9) * vis;
        lit += T * aa * c;
        T *= 1.0 - aa;
      }
    }
    cd = 1.0 - T;
    // distant cloud melts into the horizon haze
    float hz = 1.0 - smoothstep(0.02, 0.2, d.y);
    col = mix(col * T + lit, col, hz * 0.55);
  }
  if (d.y > -0.02) {
    float clear = T * T;
    float sd = dot(d, uSunDir);
    col += uSunColor * (smoothstep(0.99988, 0.99995, sd) * 26.0 + pow(max(sd, 0.0), 900.0) * 1.6) * clear;
    float md = dot(d, uMoonDir);
    float disc = smoothstep(0.99985, 0.9999, md);
    if (disc > 0.0) {
      vec3 side = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.01)));
      float lx = dot(d, side) / 0.0148;
      float lit = smoothstep(-0.3, 0.3, lx * sign(dot(uSunDir, side)) + (uStars.w * 2.0 - 1.0));
      col += vec3(0.55, 0.56, 0.52) * disc * clear * (0.05 + lit) * (0.75 + 0.35 * texture2D(uNoise, vec2(lx, d.y * 60.0) * 0.18).r) * (0.12 + uStars.x);
    }
    col += vec3(0.05, 0.06, 0.08) * pow(max(md, 0.0), 260.0) * uStars.x * uStars.w * clear;
    if (uStars.x > 0.01 && clear > 0.05) {
      float ca = cos(uStars.y), sa = sin(uStars.y);
      vec3 e = vec3(ca * d.x + sa * d.z, d.y, -sa * d.x + ca * d.z);
      vec2 sp = vec2(atan(e.z, e.x) * 57.0, asin(clamp(e.y, -1.0, 1.0)) * 90.0);
      vec2 id = floor(sp), f = fract(sp) - 0.5;
      float r = hash12(id);
      float st = step(0.965, r) * smoothstep(0.16, 0.02, length(f - (vec2(hash12(id + 3.1), hash12(id + 7.7)) - 0.5) * 0.6));
      col += vec3(0.8, 0.87, 1.0) * st * (0.02 + 0.3 * pow(fract(r * 91.7), 5.0)) * uStars.x * clear * smoothstep(0.02, 0.2, d.y);
    }
    if (uStars.z > 0.01 && d.y > 0.02) {
      vec2 q = d.xz / (d.y + 0.16);
      float w = texture2D(uNoise, q * 0.06 + vec2(uTime * 0.0021, 0.0)).r;
      float curtain = texture2D(uNoise, vec2(q.x * 0.33 + w * 0.9, q.y * 0.05 + uTime * 0.004)).r;
      float rays = 0.6 + 0.4 * texture2D(uNoise, vec2(q.x * 1.7 + w * 2.0, uTime * 0.01)).g;
      float a = smoothstep(0.52, 0.86, curtain) * rays * smoothstep(0.03, 0.25, d.y);
      col += mix(vec3(0.05, 0.42, 0.19), vec3(0.32, 0.06, 0.3), smoothstep(0.3, 0.85, d.y)) * a * uStars.z * uStars.x * clear * 0.42;
    }
  }
  gl_FragColor = vec4(col + vec3(0.7, 0.8, 1.1) * uFlash.z * 0.05, 1.0);
}`;

const TOP_VERT = /* glsl */ `
${COMMON}
varying vec3 vWorld;
void main() {
  vec3 p = position;
  p.y = uCloud.y + uCloud.z;
  vWorld = p;
  p.y -= curveDrop(p.xz);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const TOP_FRAG = /* glsl */ `
${COMMON}
uniform float uTopFade;
varying vec3 vWorld;
void main() {
  float a = cloudDensity(vWorld.xz);
  if (a < 0.01) discard;
  float n0 = cloudNoise(vWorld.xz);
  float n1 = cloudNoise(vWorld.xz + uLightDir.xz * 1.3), n2 = cloudNoise(vWorld.xz + uLightDir.xz * 4.0);
  float relief = clamp(0.62 + (n0 - n1) * 5.0 + (n0 - n2) * 2.0, 0.12, 1.25);
  vec3 c = vec3(0.86) * (uLightColor * (0.2 + 0.32 * max(uLightDir.y, 0.05)) * relief + uAmbSky * 0.9);
#ifdef STORMY
  if (uCyc.w > 0.0) {
    // spiral streaks and the shaded inner wall of the eye
    vec2 dc = vWorld.xz - uCyc.xy;
    float rn = length(dc) / uCyc.z, sp = atan(dc.y, dc.x) * uCyc2.z * 2.0 + 6.5 * log(max(rn, 0.03)) + uCyc2.y;
    float streak = 0.5 + 0.5 * sin(sp) + 0.22 * sin(sp * 3.0 + n0 * 5.0);
    float wall = smoothstep(uCyc2.x * 0.95, uCyc2.x * 2.4, length(dc));
    c *= mix(1.0, (0.5 + 0.62 * streak) * (0.5 + 0.55 * wall), uCyc.w * (1.0 - smoothstep(1.4, 2.0, rn)));
  }
#endif
  c += vec3(0.7, 0.8, 1.1) * uFlash.z * exp(-dot(vWorld.xz - uFlash.xy, vWorld.xz - uFlash.xy) / 60.0) * 2.0;
  gl_FragColor = vec4(applyFog(c, vWorld), a * uTopFade);
}`;

const BOLT_VERT = /* glsl */ `
attribute vec3 aNext;
attribute vec2 aSide;       // -1 / 1, width
uniform float uBoltW;
varying float vS;
void main() {
  vec4 a = viewMatrix * vec4(position, 1.0), b = viewMatrix * vec4(aNext, 1.0);
  vec2 dir = normalize(b.xy - a.xy + vec2(1e-6));
  a.xy += vec2(-dir.y, dir.x) * aSide.x * aSide.y * uBoltW * max(0.02, -a.z * 0.003);
  vS = aSide.x;
  gl_Position = projectionMatrix * a;
}`;
const BOLT_FRAG = /* glsl */ `
uniform vec4 uBoltColor;
varying float vS;
void main() {
  float c = 1.0 - abs(vS);
  gl_FragColor = vec4(uBoltColor.rgb * (0.25 * c + 3.0 * smoothstep(0.62, 1.0, c)) * uBoltColor.a, 1.0);
}`;

const BOLT_SEG = 26, BOLT_BRANCH = 4, BRANCH_SEG = 8;
const BOLT_TOTAL = BOLT_SEG + BOLT_BRANCH * BRANCH_SEG;

/** Ribbon that draws lightning (jagged, branched) or a meteor trail (straight). */
export class Bolt {
  constructor() {
    const n = BOLT_TOTAL * 4;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3);
    this.next = new Float32Array(n * 3);
    this.side = new Float32Array(n * 2);
    const idx = [];
    for (let i = 0; i < BOLT_TOTAL; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aNext', new THREE.BufferAttribute(this.next, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSide', new THREE.BufferAttribute(this.side, 2).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(idx);
    this.uniforms = { uBoltColor: { value: new THREE.Vector4(1, 1, 1, 0) }, uBoltW: { value: 1 } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 8;
  }

  _seg(i, ax, ay, az, bx, by, bz, wa, wb) {
    const P = this.pos, N = this.next, S = this.side;
    for (let k = 0; k < 4; k++) {
      const v = i * 4 + k, end = k >= 2;
      P[v * 3] = end ? bx : ax; P[v * 3 + 1] = end ? by : ay; P[v * 3 + 2] = end ? bz : az;
      N[v * 3] = (end ? bx : ax) + (bx - ax); N[v * 3 + 1] = (end ? by : ay) + (by - ay); N[v * 3 + 2] = (end ? bz : az) + (bz - az);
      S[v * 2] = k & 1 ? 1 : -1; S[v * 2 + 1] = end ? wb : wa;
    }
  }

  _upload() {
    for (const k of ['position', 'aNext', 'aSide']) this.mesh.geometry.attributes[k].needsUpdate = true;
  }

  strike(rng, x, z, groundY, topY) {
    let px = x + rng.range(-1.2, 1.2), pz = z + rng.range(-1.2, 1.2), py = topY, seg = 0;
    const h = topY - groundY, j = h * 0.05;
    const starts = [];
    for (let i = 1; i <= BOLT_SEG; i++) {
      const t = i / BOLT_SEG;
      const nx = px + (x - px) / (BOLT_SEG - i + 1) + rng.range(-j, j) * (1 - t * 0.6), nz = pz + (z - pz) / (BOLT_SEG - i + 1) + rng.range(-j, j) * (1 - t * 0.6);
      const ny = topY - h * t;
      this._seg(seg++, px, py, pz, nx, ny, nz, 1, 1);
      if (i % 5 === 2 && starts.length < BOLT_BRANCH) starts.push([nx, ny, nz]);
      px = nx; py = ny; pz = nz;
    }
    for (let b = 0; b < BOLT_BRANCH; b++) {
      let [bx, by, bz] = starts[b] || [x, topY, z];
      const dx = rng.range(-1, 1), dz = rng.range(-1, 1);
      for (let i = 0; i < BRANCH_SEG; i++) {
        const nx = bx + dx * h * 0.035 + rng.range(-j, j) * 0.7, ny = by - h * 0.035 * rng.range(0.4, 1.2), nz = bz + dz * h * 0.035 + rng.range(-j, j) * 0.7;
        this._seg(seg++, bx, by, bz, nx, Math.max(ny, groundY), nz, 0.5 * (1 - i / BRANCH_SEG), 0.5 * (1 - (i + 1) / BRANCH_SEG));
        bx = nx; by = ny; bz = nz;
      }
    }
    this.uniforms.uBoltW.value = 1;
    this._upload();
    this.mesh.visible = true;
  }

  /** Straight tapering trail from a (tail) to b (head). */
  trail(ax, ay, az, bx, by, bz, width) {
    for (let i = 0; i < BOLT_TOTAL; i++) {
      const t0 = Math.min(1, i / 20), t1 = Math.min(1, (i + 1) / 20);
      this._seg(i, ax + (bx - ax) * t0, ay + (by - ay) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, ay + (by - ay) * t1, az + (bz - az) * t1, t0 * t0, t1 * t1);
    }
    this.uniforms.uBoltW.value = width;
    this._upload();
    this.mesh.visible = true;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

export class Sky {
  constructor(globals, defines = {}) {
    this.uniforms = { ...globals, uStars: { value: new THREE.Vector4() }, uTopFade: { value: 1 } };
    this.dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, defines: { ...defines, CLOUD_SLICES: defines.LITE ? 1 : 3 }, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth,
    }));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 1;          // after the opaque scene: only visible sky pixels are shaded
    const disc = new THREE.PlaneGeometry(900, 900, 24, 24);
    disc.rotateX(-Math.PI / 2);
    this.top = new THREE.Mesh(disc, new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: TOP_VERT, fragmentShader: TOP_FRAG, defines: { ...defines }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.top.frustumCulled = false;
    this.top.renderOrder = 6;
    this.bolt = new Bolt();
    this.group = new THREE.Group();
    this.group.add(this.dome, this.top, this.bolt.mesh);
    this.materials = [this.dome.material, this.top.material];
  }

  update(env, s, camY) {
    const b = env.bodies, st = this.uniforms.uStars.value;
    st.set(env.night * (1 - 0.6 * s.cloudCover), (b.siderealDeg * Math.PI) / 180, s.aurora * env.night, b.moonPhase);
    const cl = this.uniforms.uCloud.value;
    const above = camY > cl.y + cl.z;
    this.top.visible = above;
    // Seen from high above the deck is thinned so that the ground stays readable.
    this.uniforms.uTopFade.value = s.cycActive > 0 ? 0.86 : 0.62;
  }

  dispose() {
    this.dome.geometry.dispose(); this.dome.material.dispose();
    this.top.geometry.dispose(); this.top.material.dispose();
    this.bolt.dispose();
  }
}
