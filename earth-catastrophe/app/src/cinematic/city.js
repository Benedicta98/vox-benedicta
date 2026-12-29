// The built environment and vegetation of the local scene: instanced buildings on the street
// grid of every city in the patch, trees, traffic, camps of displaced people — and the
// shadow map they cast around the view.
//
// Layout is a pure function of the place (seeded). State comes in through uniforms:
//   uCityState[i] = damage, power, alert, quiet     (cities.*, countries.npi)
// so a change of damage or electricity needs no rebuild.

import * as THREE from 'three';
import { COMMON } from './shaders.js';
import { MAX_CITIES } from './terrain.js';
import { hash01, ihash, makeRng, clamp, saturate, smoothstep, DEG } from './mathx.js';

const BLOCK = 0.1;                 // km, same grid as the street pattern in terrain.js / textures.js
const streetKm = (i) => (((i % 4) + 4) % 4 === 0 ? 0.01875 : 0.0125);

const STATE = /* glsl */ `
uniform vec4 uCityState[${MAX_CITIES}];
vec4 cityState(float i) {
  int k = int(i + 0.5);
  for (int n = 0; n < ${MAX_CITIES}; n++) if (n == k) return uCityState[n];
  return vec4(0.0, 1.0, 0.0, 0.0);
}`;

const B_VERT = /* glsl */ `
${COMMON}
${STATE}
attribute vec4 aPos;       // x, base y, z (km), angle
attribute vec4 aDim;       // width, height, depth (m), kind (0 flat, 1 gabled, 2 tower)
attribute vec2 aSeed;      // random, city index
attribute float aSkin;     // 0 side, 1 roof
uniform vec4 uBlastB;      // x, z, radius km, intensity (impact)
varying vec3 vWorld;
varying vec4 vFog;
varying float vCloud;
varying vec3 vRel;
varying vec3 vUv;          // metres along the wall, metres up, skin
flat varying vec4 vInfo;   // random, collapse, crack, kind
varying vec4 vState;
varying vec2 vWH;
varying vec2 vRoof;
varying vec2 vRDim;
void main() {
  vec4 st = cityState(aSeed.y);
  float dmg = st.x;
  if (uBlastB.w > 0.0) dmg = max(dmg, uBlastB.w * (1.0 - smoothstep(0.35, 1.0, length(aPos.xz - uBlastB.xy) / uBlastB.z)));
  float rnd = aSeed.x;
  float r2 = fract(rnd * 17.31), r3 = fract(rnd * 91.7), r4 = fract(rnd * 331.9);
  float collapse = smoothstep(rnd, rnd + 0.02, dmg * 0.88);
  float crack = smoothstep(rnd, rnd + 0.05, dmg * 1.6 + 0.0001) * step(0.001, dmg);
  vec3 p = position;                               // unit box, y 0..1
  vec3 dim = aDim.xyz;
  vRoof = p.xz; vRDim = dim.xz;
  float h = dim.y * mix(1.0, 0.1 + 0.18 * r2, collapse) * mix(1.0, 0.72 + 0.28 * r3, crack * (1.0 - collapse) * step(0.6, r4));
  vec3 q = vec3(p.x * dim.x, p.y * h, p.z * dim.z);
  if (aDim.w > 0.5 && aDim.w < 1.5) {              // gabled roof: the lid folds up into a ridge
    if (aSkin > 0.5) { q.y += (1.0 - abs(p.z) * 2.0) * dim.z * 0.36 * (1.0 - collapse); q.xz *= 1.06; }
  }
  // collapsed: jagged heap; cracked: leaning
  float jag = hash12(vec2(p.x * 3.1 + rnd * 50.0, p.z * 5.7 + rnd * 20.0));
  q.y *= 1.0 - collapse * 0.75 * jag * step(0.5, p.y);
  q.xz *= 1.0 + collapse * 0.22;
  float tilt = (collapse * 0.16 + crack * (1.0 - collapse) * 0.075 * step(0.45, r4));
  q.x += q.y * tilt * (r2 * 2.0 - 1.0) * 1.4;
  q.z += q.y * tilt * (r3 * 2.0 - 1.0) * 1.4;
  float foot = p.y < 0.5 ? -14.0 : 0.0;            // foundations hide small terrain steps
  vUv = vec3(uv.x * mix(dim.z, dim.x, step(0.5, uv.y)), q.y + foot, aSkin);
  vWH = vec2(mix(dim.z, dim.x, step(0.5, uv.y)), h);
  q.y += foot;
  float c = cos(aPos.w), s = sin(aPos.w);
  vec3 w = vec3(c * q.x - s * q.z, q.y, s * q.x + c * q.z) * 0.001 + vec3(aPos.x, aPos.y, aPos.z);
  vWorld = w;
  vInfo = vec4(rnd, collapse, crack, aDim.w);
  vState = st;
#ifdef DEPTH_PASS
  gl_Position = uShadowMat * vec4(w, 1.0);
#else
  vFog = fogAt(w);
  vCloud = cloudShadow(w);
  w.y -= curveDrop(w.xz);
  vRel = w - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
#endif
}`;

const B_FRAG = /* glsl */ `
${COMMON}
uniform vec4 uCityLook;    // share of lit windows, warmth of the walls, glass share, night gain
uniform vec4 uSurface;
varying vec3 vWorld;
varying vec4 vFog;
varying float vCloud;
varying vec3 vRel;
varying vec3 vUv;
flat varying vec4 vInfo;
varying vec4 vState;
varying vec2 vWH;
varying vec2 vRoof;
varying vec2 vRDim;
void main() {
  vec3 N = normalize(cross(dFdx(vRel), dFdy(vRel)));
  vec3 V = -normalize(vRel);
  if (dot(N, V) < 0.0) N = -N;
  float dist = length(vRel);
  float rnd = vInfo.x, collapse = vInfo.y, crack = vInfo.z, kind = vInfo.w;
  float r2 = fract(rnd * 53.7), r3 = fract(rnd * 211.3), r4 = fract(rnd * 787.1);
  bool roof = vUv.z > 0.5;
  bool tower = kind > 1.5;
  vec4 nz = texture2D(uNoise, vec2(vUv.x * 0.021 + rnd * 7.0, vUv.y * 0.017 + r2));
  // ---- materials
  vec3 stucco = mix(vec3(0.27, 0.225, 0.165), vec3(0.37, 0.345, 0.3), r2);
  stucco = mix(stucco, vec3(0.19, 0.105, 0.075), step(0.8, r3));                 // brick
  stucco = mix(stucco, vec3(0.3, 0.21, 0.125), step(0.6, r3) * step(r3, 0.7));   // ochre
  vec3 concrete = mix(vec3(0.17, 0.172, 0.17), vec3(0.29, 0.285, 0.275), r2);
  vec3 wall = mix(concrete, stucco, step(r4, uCityLook.y));
  float glassy = tower ? step(r3, uCityLook.z) : 0.0;
  vec3 col;
  float gloss = 0.0;
  vec3 emissive = vec3(0.0);
  float power = vState.y;
  if (roof) {
    vec3 flatRoof = mix(vec3(0.085, 0.085, 0.09), vec3(0.23, 0.22, 0.205), r2 * r2) * (0.75 + 0.5 * nz.r);
    // parapet, stair heads and plant on flat roofs
    vec2 rp = vRoof * vRDim, rc = floor(rp / 6.5), rf = fract(rp / 6.5) - 0.5;
    float unit = step(0.78, hash12(rc + rnd * 97.0)) * step(max(abs(rf.x), abs(rf.y)), 0.3);
    vec2 edge = vRDim * 0.5 - abs(rp);
    flatRoof *= mix(1.0, 0.6, smoothstep(1.8, 0.7, min(edge.x, edge.y)));
    flatRoof = mix(flatRoof, vec3(0.3), max(unit * 0.7, step(min(edge.x, edge.y), 0.6)) * (1.0 - collapse));
    vec3 tile = mix(vec3(0.2, 0.085, 0.055), vec3(0.11, 0.09, 0.085), step(0.55, r3)) * (0.75 + 0.5 * nz.g);
    col = kind > 0.5 && kind < 1.5 ? tile : flatRoof;
  } else {
    float bay = mix(3.4, 1.9, glassy), flr = mix(3.3, 3.8, glassy);
    vec2 c = vec2(vUv.x / bay, vUv.y / flr);
    vec2 id = floor(c), f = c - id;
    vec2 fw = fwidth(c);
    vec2 mrg = mix(vec2(0.24, 0.26), vec2(0.05, 0.09), glassy);
    vec2 aa = max(fw, vec2(0.001));
    vec2 w2 = smoothstep(mrg - aa * 0.5, mrg + aa * 0.5, f) * (1.0 - smoothstep(1.0 - mrg - aa * 0.5, 1.0 - mrg + aa * 0.5, f));
    float avg = (1.0 - 2.0 * mrg.x) * (1.0 - 2.0 * mrg.y);
    float far = smoothstep(0.3, 0.8, max(fw.x, fw.y));
    float win = mix(w2.x * w2.y, avg, far);
    win *= step(0.0, vUv.y) * step(vUv.y, vWH.y - 0.8) * (1.0 - collapse);
    float h = hash12(id + floor(rnd * 311.0) * 7.0);
    float broken = step(h, crack * 0.75);
    float frame = (1.0 - far) * step(0.45, 1.0 - glassy) * (1.0 - smoothstep(0.016, 0.016 + aa.x, abs(f.x - 0.5)) + step(abs(f.y - mrg.y - 0.02), 0.025));
    // street level: shop fronts
    float shop = step(vUv.y, 3.6) * step(0.45, r2) * step(0.0, vUv.y) * (1.0 - collapse);
    col = wall * (0.82 + 0.3 * nz.r);
    col *= 1.0 - 0.28 * exp(-max(vUv.y, 0.0) / 5.0);                              // grime and occlusion at the foot
    col *= mix(1.0, 0.86, step(f.y, 0.05) * (1.0 - far));                          // floor lines
    vec3 glass = mix(vec3(0.03, 0.036, 0.042), vec3(0.05, 0.08, 0.1), glassy);
    col = mix(col, mix(glass, vec3(0.012), broken), win);
    col = mix(col, wall * 1.15, clamp(frame, 0.0, 1.0) * step(mrg.x, f.x) * step(f.x, 1.0 - mrg.x) * (1.0 - broken) * step(0.0, vUv.y));
    gloss = win * (1.0 - broken) * (1.0 - 0.8 * clamp(frame, 0.0, 1.0));
    // lights: share of windows by local hour × the city's electricity service
    float on = uCityLook.x * mix(1.0, 0.75 + 0.5 * r3, 0.7);
    float lightAvg = on * 0.62;
    float lit = mix(step(h, on) * (0.35 + 0.9 * fract(h * 37.7)), lightAvg, far) * win * power * (1.0 - broken) * (1.0 - 0.9 * crack * step(0.35, r2));
    vec3 lamp = mix(vec3(1.0, 0.62, 0.3), vec3(0.85, 0.92, 1.0), step(0.72 - 0.35 * glassy, fract(h * 91.3 + r3)));
    emissive += lamp * lit * uCityLook.w * 0.34;
    vec3 shopC = 0.5 + 0.5 * cos(6.283 * (vec3(0.0, 0.33, 0.67) + floor(vUv.x / 9.0) * 0.37 + rnd * 9.0));
    emissive += mix(vec3(1.0, 0.75, 0.45), shopC, 0.4) * shop * step(0.5, vUv.y) * step(vUv.y, 3.0) * step(0.08, fract(vUv.x / 9.0)) * power * uCityLook.w * 0.45 * (1.0 - vState.w * 0.85) * (1.0 - crack);
    // street lamps wash the lower walls
    emissive += col * vec3(1.0, 0.6, 0.28) * exp(-max(vUv.y, 0.0) / 7.0) * power * uCityLook.w * 0.2;
    // red obstruction lights on tall roofs
    emissive += vec3(3.0, 0.15, 0.08) * step(90.0, vWH.y) * step(vWH.y - 2.0, vUv.y) * step(0.93, fract(vUv.x / vWH.x + 0.03)) * uCityLook.w * power * 0.6;
  }
  // ---- damage: rubble, soot, dust
  vec4 rub = texture2D(uNoise, vWorld.xz * 9.0 + vUv.y * 0.05);
  vec3 rubble = mix(vec3(0.19, 0.175, 0.155), vec3(0.32, 0.29, 0.25), rub.r) * (0.55 + 0.75 * rub.b);
  col = mix(col, rubble, collapse);
  col = mix(col, col * vec3(0.62, 0.58, 0.52) + vec3(0.035, 0.03, 0.024), crack * 0.8 * (0.4 + 0.6 * nz.b));
  // fallen facade panels: dark rooms behind a ragged edge
  vec2 hq = vUv.xy / vec2(5.5, 3.4) + (nz.rg - 0.5) * 0.7;
  float hole = step(hash12(floor(hq) + floor(rnd * 531.0)), crack * 0.42) * (1.0 - collapse) * step(abs(N.y), 0.5);
  col = mix(col, vec3(0.022, 0.02, 0.018) + rubble * 0.35 * step(fract(hq.y), 0.22), hole);
  gloss *= 1.0 - hole;
  // ---- snow and ash settle on what faces up
  vec2 puv = (vWorld.xz + uPatch.x) * uPatch.y;
  vec4 fa = texture2D(uFieldA, fieldUv(puv));
  float up = smoothstep(0.35, 0.9, N.y);
  col = mix(col, vec3(0.8, 0.84, 0.9), smoothstep(0.4, 6.0, fa.r) * up * 0.92);
  col = mix(col, vec3(0.2, 0.195, 0.19), (1.0 - exp(-fa.b / 6.0)) * (up * 0.9 + 0.35 * (1.0 - up)));
  col = mix(col, vec3(0.03, 0.027, 0.025), clamp(fa.g * 1.5, 0.0, 0.6) * (1.0 - up));
  col *= 1.0 - 0.28 * uSurface.x * up;
  // flood line on the wall
  float muddy = smoothstep(0.02, 0.3, fa.a) * (1.0 - smoothstep(fa.a * 1.7 + 0.4, fa.a * 1.7 + 1.4, vUv.y)) * (1.0 - up);
  col = mix(col, vec3(0.16, 0.12, 0.075), muddy * 0.7);
  // ---- light
  float cs = vCloud;
  float sh = castShadow(vWorld + N * 0.0012 + uLightDir * 0.0006) * cs;
  float ndl = max(dot(N, uLightDir), 0.0);
  float ao = roof ? 1.0 : 0.45 + 0.55 * smoothstep(0.0, 26.0, vUv.y);
  vec3 amb = mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5) * ao;
  vec3 lit = col * (uLightColor * ndl * sh + amb);
  if (gloss > 0.0) {
    vec3 R = reflect(-V, N);
    float fr = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 env = skyColor(vec3(R.x, abs(R.y) + 0.03, R.z));
    env = mix(env, uAmbGround * 1.5 + uAmbSky * 0.25, smoothstep(0.35, -0.15, R.y + (vUv.y - 25.0) * 0.004));
    lit += env * gloss * (fr + 0.22 * glassy);
    lit += uLightColor * pow(max(dot(R, uLightDir), 0.0), 240.0) * gloss * sh * 3.0;
  }
  lit += emissive;
  gl_FragColor = vec4(mix(lit, vFog.rgb, vFog.a), 1.0);
}`;

const T_VERT = /* glsl */ `
${COMMON}
attribute vec4 aPos;     // x, y, z (km), size (m)
uniform vec4 uClear;     // camera x, z; radius kept free of trees, of cars
attribute vec2 aSeed;    // random, conifer 0..1
varying vec3 vWorld;
varying vec4 vFog;
varying float vCloud;
varying vec3 vRel;
varying vec3 vN;
varying vec4 vTree;      // random, conifer, height 0..1, trunk
varying vec3 vL;
uniform vec4 uBlastB;
void main() {
  float con = aSeed.y, rnd = aSeed.x;
  vec3 p = position;                         // crown: unit sphere at y 0.62; trunk marked by uv.x > 1.5
  bool trunk = uv.x > 1.5;
  float t = clamp(p.y, 0.0, 1.0);
  if (!trunk) {
    p.xz *= mix(0.36, 0.3 * (1.45 - 1.35 * smoothstep(0.12, 1.0, t)), con);
    p.xz *= 0.8 + 0.5 * fract(rnd * 13.7);
  }
  float a = rnd * 40.0, c = cos(a), s = sin(a);
  p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);
  float bend = (uWind.w * 0.006 + 0.02 * uWind.z * sin(uTime * (2.0 + rnd) + rnd * 30.0)) * t * t;
  p.xz += uWind.xy * min(bend, 0.35);
  if (uBlastB.w > 0.0) {                     // felled radially by the blast wave
    vec2 rd = aPos.xz - uBlastB.xy;
    float f = uBlastB.w * (1.0 - smoothstep(0.55, 1.1, length(rd) / uBlastB.z));
    p.xz += normalize(rd + 1e-5) * p.y * f; p.y *= 1.0 - 0.92 * f;
  }
  vec3 w = vec3(aPos.x, aPos.y, aPos.z) + p * aPos.w * 0.001 * step(uClear.z, distance(aPos.xz, uClear.xy));
  vN = normalize(vec3(p.x, (p.y - 0.45) * 0.8, p.z));
  vL = position * 3.0 + rnd * 9.0;
  vWorld = w;
  vTree = vec4(rnd, con, t, trunk ? 1.0 : 0.0);
#ifdef DEPTH_PASS
  gl_Position = uShadowMat * vec4(w, 1.0);
#else
  vFog = fogAt(w);
  vCloud = cloudShadow(w);
  w.y -= curveDrop(w.xz);
  vRel = w - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
#endif
}`;

const T_FRAG = /* glsl */ `
${COMMON}
uniform vec4 uSurface;
varying vec3 vWorld;
varying vec4 vFog;
varying float vCloud;
varying vec3 vRel;
varying vec3 vN;
varying vec4 vTree;
varying vec3 vL;
void main() {
  vec4 n = texture2D(uNoise, vL.xz * 0.5 + vL.y * 0.31);
  float dist = length(vRel);
  vec2 puv = (vWorld.xz + uPatch.x) * uPatch.y;
  vec4 fa = texture2D(uFieldA, fieldUv(puv)), fb = texture2D(uFieldB, fieldUv(puv));
  float burnt = step(vTree.x, fa.g * 1.2);
  if (vTree.w < 0.5) {
    float facing = abs(dot(normalize(vN), normalize(vRel)));
    float hole = smoothstep(0.0, 0.6, facing) + n.b * 0.9 - burnt * 0.75;
    if (dist < 1.2 && hole < 0.52) discard;
    if (burnt > 0.5 && dist >= 1.2 && n.b < 0.5) discard;
  }
  float moist = sat(fb.b * 1.7 - uSurface.y * 0.6);
  vec3 leaf = mix(vec3(0.17, 0.14, 0.05), mix(vec3(0.075, 0.13, 0.04), vec3(0.14, 0.18, 0.055), vTree.x), moist);
  leaf = mix(leaf, vec3(0.035, 0.08, 0.04), vTree.y * 0.75);
  leaf *= 0.55 + 0.9 * n.r;
  vec3 col = mix(leaf, vec3(0.09, 0.065, 0.045), vTree.w);
  col = mix(col, vec3(0.02, 0.017, 0.015), burnt);
  vec3 N = normalize(vN + (n.rgb - 0.5) * 0.7);
  col = mix(col, vec3(0.78, 0.82, 0.88), smoothstep(0.5, 6.0, fa.r) * smoothstep(0.0, 0.6, N.y) * 0.85);
  col = mix(col, vec3(0.2, 0.195, 0.19), (1.0 - exp(-fa.b / 6.0)) * 0.85);
  float sh = castShadow(vWorld + uLightDir * 0.011) * vCloud;
  float ndl = max(dot(N, uLightDir) * 0.75 + 0.25, 0.0);
  float ao = 0.4 + 0.6 * vTree.z;
  float back = pow(max(dot(normalize(vRel), uLightDir), 0.0), 4.0) * 0.5;
  vec3 lit = col * (uLightColor * (ndl + back) * sh + mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5) * ao);
  gl_FragColor = vec4(mix(lit, vFog.rgb, vFog.a), 1.0);
}`;

const C_VERT = /* glsl */ `
${COMMON}
${STATE}
attribute vec4 aCar;       // avenue coordinate (km), start along, direction * speed (km/s), axis 0/1
attribute vec4 aCar2;      // random, city index, half length of the avenue (km), role 0 traffic, 1 evacuation
uniform vec4 uClear;
uniform vec4 uTraffic;     // traffic share, evacuation share, headlight gain, -
uniform vec4 uCityPos[${MAX_CITIES}];
varying vec3 vCol;
varying vec3 vWorld;
varying vec4 vFog;
varying float vCloud;
varying vec3 vE;
varying float vUp;
void main() {
  vec4 cp = vec4(0.0);
  int k = int(aCar2.y + 0.5);
  for (int n = 0; n < ${MAX_CITIES}; n++) if (n == k) cp = uCityPos[n];
  float share = aCar2.w > 0.5 ? uTraffic.y : uTraffic.x;
  float show = step(aCar2.x, share);
  float speed = aCar.z * (aCar2.w > 0.5 ? mix(1.0, 0.35, uTraffic.y) : 1.0);   // evacuation columns crawl
  float L = aCar2.z;
  float al = mod(aCar.y + speed * uTime + L, 2.0 * L) - L;
  float dir = sign(aCar.z);
  if (aCar2.w > 0.5) { al = mod(aCar.y + abs(speed) * uTime, L); al *= dir; }   // always away from the centre
  float cc = cos(cp.w), cs = sin(cp.w);
  float g0 = cc * cp.x + cs * cp.y, g1 = -cs * cp.x + cc * cp.y;
  vec2 g = aCar.w < 0.5 ? vec2(aCar.x, g1 + al) : vec2(g0 + al, aCar.x);
  vec2 ax = aCar.w < 0.5 ? vec2(0.0, dir) : vec2(dir, 0.0);
  vec2 wxz = vec2(cc * g.x - cs * g.y, cs * g.x + cc * g.y);
  vec2 wax = vec2(cc * ax.x - cs * ax.y, cs * ax.x + cc * ax.y);
  float big = step(0.9, fract(aCar2.x * 77.0));
  vec3 dim = mix(vec3(1.8, 1.45, 4.4), vec3(2.4, 3.1, 9.5), big);
  vec3 p = position * dim;                        // x across, y up, z along
  if (big < 0.5 && position.y > 0.75) p.z *= 0.55;
  vec2 xz = wxz + (vec2(-wax.y, wax.x) * p.x + wax * p.z) * 0.001;
  float y = meshHeight(wxz) + p.y * 0.001;
  vec2 uvp = (wxz + uPatch.x) * uPatch.y;
  float fl = texture2D(uFieldA, fieldUv(uvp)).a;
  if (fl > 0.35 || abs(wxz.x) > uPatch.x - 0.5 || abs(wxz.y) > uPatch.x - 0.5 || meshHeight(wxz) < 0.0009) show = 0.0;
  if (distance(wxz, uClear.xy) < uClear.w) show = 0.0;
  if (cityState(aCar2.y).x > 0.35 + 0.5 * aCar2.x) show = 0.0;
  vec3 w = vec3(xz.x, y, xz.y);
  vWorld = w;
  vFog = fogAt(w);
  vCloud = cloudShadow(w);
  w.y -= curveDrop(w.xz);
  float r = fract(aCar2.x * 19.7);
  vCol = r < 0.35 ? vec3(0.45) : r < 0.6 ? vec3(0.03) : r < 0.75 ? vec3(0.32, 0.05, 0.04) : r < 0.88 ? vec3(0.05, 0.09, 0.2) : vec3(0.2, 0.2, 0.19);
  vCol *= position.y > 0.5 && position.y < 0.9 ? 0.5 : 1.0;
  float front = step(0.49, position.z), back = step(position.z, -0.49), low = step(position.y, 0.6);
  vE = (vec3(1.0, 0.9, 0.7) * front * 1.1 + vec3(0.42, 0.012, 0.006) * back) * low * uTraffic.z;
  vUp = position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  gl_Position = mix(vec4(2.0, 2.0, 2.0, 1.0), gl_Position, show);
}`;
const C_FRAG = /* glsl */ `
${COMMON}
varying vec3 vCol;
varying vec3 vWorld;
varying vec4 vFog;
varying float vCloud;
varying vec3 vE;
varying float vUp;
void main() {
  float sh = castShadow(vWorld) * vCloud;
  vec3 lit = vCol * (uLightColor * (0.25 + 0.6 * max(uLightDir.y, 0.0) * step(0.8, vUp)) * sh + uAmbSky * (0.5 + 0.5 * vUp)) + uAmbSky * 0.05 + vE;
  gl_FragColor = vec4(mix(lit, vFog.rgb, vFog.a), 1.0);
}`;

const TENT_VERT = /* glsl */ `
${COMMON}
attribute vec4 aPos;       // x, y, z, angle
attribute float aIdx;      // 0..1 order of appearance
uniform float uCamp;
varying vec3 vWorld;
varying vec4 vFog;
varying float vCloud;
varying vec3 vRel;
void main() {
  vec3 p = position * vec3(5.2, 3.2, 8.0);
  float c = cos(aPos.w), s = sin(aPos.w);
  vec3 w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) * 0.001 * step(aIdx, uCamp) + aPos.xyz;
  vWorld = w;
#ifdef DEPTH_PASS
  gl_Position = uShadowMat * vec4(w, 1.0);
#else
  vFog = fogAt(w);
  vCloud = cloudShadow(w);
  w.y -= curveDrop(w.xz);
  vRel = w - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
#endif
}`;
const TENT_FRAG = /* glsl */ `
${COMMON}
uniform vec4 uCityLook;
varying vec3 vWorld;
varying vec4 vFog;
varying float vCloud;
varying vec3 vRel;
void main() {
  vec3 N = normalize(cross(dFdx(vRel), dFdy(vRel)));
  if (dot(N, vRel) > 0.0) N = -N;
  float sh = castShadow(vWorld + N * 0.001) * vCloud;
  vec3 lit = vec3(0.66, 0.68, 0.7) * (uLightColor * max(dot(N, uLightDir), 0.0) * sh + mix(uAmbGround, uAmbSky, N.y * 0.5 + 0.5));
  lit += vec3(1.0, 0.66, 0.32) * 0.1 * uCityLook.w;
  gl_FragColor = vec4(mix(lit, vFog.rgb, vFog.a), 1.0);
}`;
const DEPTH_FRAG = 'void main() { gl_FragColor = vec4(1.0); }';

// ---- geometry ----------------------------------------------------------------------------------

/** Box without floor; uv.x = 0..1 along the wall, uv.y = 1 for walls whose width is the x size. */
function buildingGeometry() {
  const pos = [], uv = [], skin = [], idx = [];
  const quad = (a, b, c, d, wx, sk) => {
    const k = pos.length / 3;
    for (const v of [a, b, c, d]) pos.push(...v);
    uv.push(0, wx, 1, wx, 1, wx, 0, wx);
    skin.push(sk, sk, sk, sk);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const h = 0.5;
  quad([-h, 0, h], [h, 0, h], [h, 1, h], [-h, 1, h], 1, 0);
  quad([h, 0, -h], [-h, 0, -h], [-h, 1, -h], [h, 1, -h], 1, 0);
  quad([h, 0, h], [h, 0, -h], [h, 1, -h], [h, 1, h], 0, 0);
  quad([-h, 0, -h], [-h, 0, h], [-h, 1, h], [-h, 1, -h], 0, 0);
  // the lid in two halves, so that it can fold into a gable
  quad([-h, 1, h], [h, 1, h], [h, 1, 0], [-h, 1, 0], 1, 1);
  quad([-h, 1, 0], [h, 1, 0], [h, 1, -h], [-h, 1, -h], 1, 1);
  // gable ends
  const k = pos.length / 3;
  pos.push(h, 1, h, h, 1, -h, h, 1, 0, -h, 1, -h, -h, 1, h, -h, 1, 0);
  uv.push(0, 0, 1, 0, 0.5, 0, 0, 0, 1, 0, 0.5, 0);
  skin.push(1, 1, 1, 1, 1, 1);
  idx.push(k, k + 1, k + 2, k + 3, k + 4, k + 5);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSkin', new THREE.Float32BufferAttribute(skin, 1));
  g.setIndex(idx);
  return g;
}

function treeGeometry() {
  const ico = new THREE.IcosahedronGeometry(1, 1);
  const src = ico.attributes.position;
  const pos = [], uv = [];
  for (let i = 0; i < src.count; i++) { pos.push(src.getX(i), 0.6 + src.getY(i) * 0.42, src.getZ(i)); uv.push(0, 0); }
  const r = 0.022;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2, b = ((i + 1) / 4) * Math.PI * 2;
    const A = [Math.cos(a) * r, 0, Math.sin(a) * r], B = [Math.cos(b) * r, 0, Math.sin(b) * r];
    for (const v of [B, A, [A[0], 0.5, A[2]], B, [A[0], 0.5, A[2]], [B[0], 0.5, B[2]]]) { pos.push(...v); uv.push(2, 0); }
  }
  ico.dispose();
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

function instanced(geo, attrs, count) {
  for (const [name, arr, n] of attrs) geo.setAttribute(name, new THREE.InstancedBufferAttribute(arr, n));
  geo.instanceCount = count;
  return geo;
}

export const CITY_TIERS = {
  low: { buildings: 5200, trees: 900, cars: 900, shadow: 1024 },
  mid: { buildings: 9500, trees: 2200, cars: 1300, shadow: 1024 },
  high: { buildings: 17000, trees: 4200, cars: 2000, shadow: 2048 },
};

export class City {
  /**
   * @param {object} model   built TerrainModel
   * @param {object} globals shared uniforms
   * @param {object} terrain Terrain (its city uniforms are shared)
   * @param {object} world   World (income level shapes the skyline)
   * @param {object} tier    one of CITY_TIERS
   * @param {object} defines shader defines shared by the whole scene
   */
  constructor(model, globals, terrain, world, tier, defines = {}) {
    this.model = model;
    this.place = model.place;
    this.group = new THREE.Group();
    this.shadowScene = new THREE.Scene();
    this.disposables = [];
    this.materials = [];
    this.defines = defines;
    this.uniforms = {
      ...globals,
      uCityState: terrain.uniforms.uCityState,
      uCityPos: terrain.uniforms.uCityPos,
      uSurface: terrain.uniforms.uSurface,
      uBlastB: { value: new THREE.Vector4() },
      uCityLook: { value: new THREE.Vector4(0.3, 0.6, 0.6, 0) },
      uTraffic: { value: new THREE.Vector4() },
      uClear: { value: new THREE.Vector4() },
      uCamp: { value: 0 },
    };
    this.parks = [];
    this.peak = 0;                    // tallest building, metres
    const main = this.place.cities[0];
    const gdp = main && world.gdpPerCap ? world.gdpPerCap[main.country] : 15000;
    this.wealth = clamp(Math.log10(Math.max(500, gdp || 15000) / 1500) / 1.5, 0.15, 1);
    this.uniforms.uCityLook.value.set(0.3, clamp(0.9 - 0.45 * this.wealth, 0.35, 0.85), 0.35 + 0.45 * this.wealth, 0);

    this._buildings(tier.buildings);
    this._trees(tier.trees);
    this._cars(tier.cars);
    this._tents();
    this._shadow(globals, tier.shadow);
  }

  _add(geo, vert, frag, cast, side = THREE.FrontSide) {
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vert, fragmentShader: frag, side, defines: { ...this.defines } });
    this.materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -2;            // near and dense: drawn first, hides most of the ground
    this.group.add(mesh);
    this.disposables.push(geo, mat);
    if (cast) {
      const dm = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vert, fragmentShader: DEPTH_FRAG, defines: { DEPTH_PASS: 1 }, side: THREE.DoubleSide });
      const sm = new THREE.Mesh(geo, dm);
      sm.frustumCulled = false;
      this.shadowScene.add(sm);
      this.disposables.push(dm);
    }
    return mesh;
  }

  /** Grid coordinates (km) → scene x, z for a city. */
  static toScene(c, gx, gz, out) {
    const cs = Math.cos(c.angle), sn = Math.sin(c.angle);
    out[0] = cs * gx - sn * gz;
    out[1] = sn * gx + cs * gz;
    return out;
  }

  _buildings(budget) {
    const M = this.model, cities = this.place.cities;
    const pos = new Float32Array(budget * 4), dim = new Float32Array(budget * 4), seed = new Float32Array(budget * 2);
    let n = 0;
    const p = [0, 0];
    const put = (c, ci, gx, gz, w, d, h, kind, rnd) => {
      if (n >= budget) return;
      City.toScene(c, gx, gz, p);
      const y = M.groundY(p[0], p[1]);
      pos[n * 4] = p[0]; pos[n * 4 + 1] = y; pos[n * 4 + 2] = p[1]; pos[n * 4 + 3] = c.angle;
      dim[n * 4] = w; dim[n * 4 + 1] = h; dim[n * 4 + 2] = d; dim[n * 4 + 3] = kind;
      seed[n * 2] = rnd; seed[n * 2 + 1] = ci;
      if (h > this.peak) this.peak = h;
      n++;
    };
    // The main city takes most of the budget, the others share the rest.
    const others = Math.min(cities.length - 1, 5);
    for (let ci = 0; ci < cities.length && ci < 6; ci++) {
      const c = cities[ci];
      const share = ci === 0 ? (others > 0 ? 0.8 : 1) : 0.2 / others;
      const limit = Math.min(budget, n + Math.floor(budget * share));
      const s = c.seed;
      const cs = Math.cos(c.angle), sn = Math.sin(c.angle);
      const cgx = cs * c.x + sn * c.z, cgz = -sn * c.x + cs * c.z;
      const bi0 = Math.floor(cgx / BLOCK), bj0 = Math.floor(cgz / BLOCK);
      const R = c.radius * 1.35, nb = Math.ceil(R / BLOCK);
      const popM = c.pop / 1e6;
      const hMax = clamp(22 + 62 * Math.log10(Math.max(1, c.pop / 9e4)) * (0.45 + 0.75 * this.wealth), 14, 290);
      // secondary centres
      const subs = [];
      for (let k = 0; k < Math.min(5, Math.floor(popM / 1.5)); k++) {
        const a = hash01(k, 5, s) * Math.PI * 2, r = c.radius * (0.3 + 0.35 * hash01(k, 6, s));
        subs.push([cgx + Math.cos(a) * r, cgz + Math.sin(a) * r, 0.35 + 0.35 * hash01(k, 7, s)]);
      }
      const blocks = [];
      for (let j = -nb; j <= nb; j++) for (let i = -nb; i <= nb; i++) { const d = Math.hypot(i, j) * BLOCK; if (d <= R) blocks.push([i, j, d]); }
      blocks.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
      // Detail rings are sized so that the budget reaches the edge of what is visible.
      const fine = Math.min(1.7, Math.sqrt((limit - n) * 0.42 / 5 / 314)), mid = Math.min(4.2, Math.sqrt(fine * fine + (limit - n) * 0.33 / 2 / 314));
      for (const [i, j, d] of blocks) {
        if (n >= limit) break;
        const bi = bi0 + i, bj = bj0 + j;
        const sx = streetKm(bi), sz = streetKm(bj);
        const gx = bi * BLOCK, gz = bj * BLOCK;
        const mx = gx + (sx + BLOCK) / 2, mz = gz + (sz + BLOCK) / 2;
        City.toScene(c, mx, mz, p);
        if (!M.inside(p[0], p[1])) continue;
        const u = M.urbanAt(p[0], p[1]);
        const r0 = hash01(bi, bj, s + 11);
        if (u < 0.1 || r0 > u * 1.9 + 0.12) continue;
        if (M.coastAt(p[0], p[1]) < 0.09 || M.elevAt(p[0], p[1]) < 0.8 || (M.handAt(p[0], p[1]) < 0.35)) continue;
        if (hash01(bi, bj, s + 12) < 0.065 && d > 0.15) {
          if (d < 5 && this.parks.length < 60) this.parks.push({ c, gx: gx + sx, gz: gz + sz, w: BLOCK - sx, h: BLOCK - sz, d });
          continue;
        }
        let centre = Math.exp(-(d * d) / (0.045 * c.radius * c.radius + 0.12));
        for (const q of subs) { const dd = (gx - q[0]) ** 2 + (gz - q[1]) ** 2; centre = Math.max(centre, q[2] * Math.exp(-dd / (0.012 * c.radius * c.radius + 0.05))); }
        const base = 7 + 15 * u;                                       // ordinary fabric, metres
        if (d > mid) {                                                  // one mass on some blocks
          if (hash01(bi, bj, s + 13) > 0.42) continue;
          const h = base * (0.6 + 0.8 * r0) + hMax * centre * 0.5 * hash01(bi, bj, s + 14);
          put(c, ci, mx, mz, 40 + 34 * r0, 34 + 36 * hash01(bi, bj, s + 15), h, 0, hash01(bi, bj, s + 16));
          continue;
        }
        const inset = 3.8;
        const W = (BLOCK - sx) * 1000 - inset * 2, D = (BLOCK - sz) * 1000 - inset * 2;
        const suburb = u < 0.42 && centre < 0.12;
        const nx = d < fine ? (centre > 0.45 ? 2 : 3) : 2, nz = d < fine ? 2 : 1;
        for (let q = 0; q < nz; q++) {
          for (let k = 0; k < nx; k++) {
            const h1 = hash01(bi * 4 + k, bj * 4 + q, s + 17), h2 = hash01(bi * 4 + k, bj * 4 + q, s + 18), h3 = hash01(bi * 4 + k, bj * 4 + q, s + 19);
            if (h3 < 0.05) continue;
            const lw = W / nx, ld = D / nz;
            if (suburb) {
              const w = clamp(9 + 7 * h1, 8, lw - 3), dd = clamp(8 + 4 * h2, 7, 14);
              const px = gx + sx + (inset + lw * (k + 0.5)) / 1000;
              const pz = gz + sz + (inset + (nz === 1 ? (h2 < 0.5 ? 9 : D - 9) : q === 0 ? 8 : D - 8)) / 1000;
              put(c, ci, px, pz, w, dd, 4 + 4 * h2, 1, h3);
              continue;
            }
            const pow = Math.pow(h1, 3.2);
            let h = base * (0.7 + 0.75 * h2) + hMax * centre * (0.1 + 0.95 * pow);
            const tower = h > 42;
            let w = lw - (h3 < 0.5 ? 0 : 1.5 + 3 * h2), dd = nz === 2 ? ld * (centre > 0.3 ? 0.92 : 0.62 + 0.2 * h3) : ld * (0.7 + 0.25 * h3);
            const px = gx + sx + (inset + lw * (k + 0.5)) / 1000;
            const front = q === 0 ? dd / 2 : D - dd / 2;
            let pz = gz + sz + (inset + front) / 1000;
            if (nz === 1) pz = gz + sz + (inset + D / 2) / 1000;
            if (tower && h > 60) {                                     // podium + slimmer tower
              put(c, ci, px, pz, w, dd, 10 + 10 * h2, 0, h3);
              w *= 0.62 + 0.22 * h2; dd *= 0.7 + 0.2 * h3;
            }
            const kind = tower ? 2 : h < 15 && h3 > 0.35 && this.wealth < 0.95 ? 1 : 0;
            put(c, ci, px, pz, w, Math.max(8, dd), h, kind, h3);
          }
        }
      }
    }
    this.buildingCount = n;
    if (!n) return;
    const geo = instanced(buildingGeometry(), [['aPos', pos.subarray(0, n * 4), 4], ['aDim', dim.subarray(0, n * 4), 4], ['aSeed', seed.subarray(0, n * 2), 2]], n);
    this._add(geo, B_VERT, B_FRAG, true, THREE.DoubleSide);
  }

  _trees(budget) {
    const M = this.model, place = this.place, s = place.seed;
    const pos = new Float32Array(budget * 4), seed = new Float32Array(budget * 2);
    let n = 0;
    const cold = saturate((Math.abs(place.lat0) - 38) / 22 + M.groundY(0, 0) / 3);
    const rng = makeRng(s ^ 0x5eed);
    const put = (x, z, size, conBias = 0) => {
      if (n >= budget || !M.inside(x, z) || M.coastAt(x, z) < 0.05 || M.elevAt(x, z) < 0.8) return;
      pos[n * 4] = x; pos[n * 4 + 1] = M.groundY(x, z) - 0.0004; pos[n * 4 + 2] = z; pos[n * 4 + 3] = size;
      seed[n * 2] = rng(); seed[n * 2 + 1] = rng() < cold + conBias ? 1 : 0;
      n++;
    };
    const c = place.cities[0], p = [0, 0];
    if (c) {
      // avenues (every fourth street) near the centre, then the parks
      const cs = Math.cos(c.angle), sn = Math.sin(c.angle);
      const cgx = cs * c.x + sn * c.z, cgz = -sn * c.x + cs * c.z;
      const a0 = Math.round(cgx / (4 * BLOCK)), b0 = Math.round(cgz / (4 * BLOCK));
      const cap = budget * 0.35;
      for (let r = 0; r <= 2 && n < cap; r++) {
        for (let i = -r; i <= r; i++) {
          for (let axis = 0; axis < 2; axis++) {
            if (Math.abs(i) !== r) continue;
            for (let t = -34; t <= 34 && n < cap; t++) {
              const along = (axis ? cgx : cgz) + t * 0.025 * (r + 1) + 0.009;
              const frac = ((along / BLOCK) % 1 + 1) % 1;
              if (frac < 0.24) continue;                                // keep junctions clear
              for (const side of [-0.0016, 0.0204]) {
                if (rng() < 0.25) continue;
                const line = (axis ? b0 + i : a0 + i) * 4 * BLOCK + side;
                City.toScene(c, axis ? along : line, axis ? line : along, p);
                if (M.urbanAt(p[0], p[1]) > 0.15) put(p[0], p[1], 5 + 3.5 * rng());
              }
            }
          }
        }
      }
      for (const k of this.parks) {
        for (let i = 0; i < 26 && n < budget * 0.65; i++) {
          City.toScene(c, k.gx + k.w * (0.06 + 0.88 * rng()), k.gz + k.h * (0.06 + 0.88 * rng()), p);
          put(p[0], p[1], 8 + 8 * rng());
        }
      }
    }
    // Woods around the focus: denser where the land cover says forest.
    const reach = c ? c.radius * 0.5 + 7 : 5;
    const o = { elev: 0, coast: 0, hand: 0, river: 0, cone: 0, rug: 0 }, sh = { r: 0, g: 0, b: 0, veg: 0, forest: 0, tint: 0, urban: 0 };
    for (let tries = 0; tries < budget * 2 && n < budget; tries++) {
      const a = rng() * Math.PI * 2, r = Math.pow(rng(), c ? 0.6 : 1.4) * reach;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!M.inside(x, z) || M.coastAt(x, z) < 0.06) continue;
      if (M.urbanAt(x, z) > 0.25) continue;
      M.sample(x, z, o);
      M.shade(x, z, o.elev, 6, o.coast, o.river, o.cone, sh);
      if (rng() > sh.forest * 1.2 + sh.veg * 0.12) continue;
      const cl = 1 + 2 * sh.forest;
      for (let k = 0; k < cl; k++) put(x + rng.range(-0.03, 0.03), z + rng.range(-0.03, 0.03), (9 + 11 * rng()) * (r > 3 ? 1.7 : 1));
    }
    this.treeCount = n;
    if (!n) return;
    const geo = instanced(treeGeometry(), [['aPos', pos.subarray(0, n * 4), 4], ['aSeed', seed.subarray(0, n * 2), 2]], n);
    this._add(geo, T_VERT, T_FRAG, true, THREE.DoubleSide);
  }

  _cars(budget) {
    const c = this.place.cities[0];
    this.carCount = 0;
    if (!c) return;
    const a = new Float32Array(budget * 4), b = new Float32Array(budget * 4), s = c.seed;
    const cs = Math.cos(c.angle), sn = Math.sin(c.angle);
    const cgx = cs * c.x + sn * c.z, cgz = -sn * c.x + cs * c.z;
    const reach = Math.min(c.radius * 0.95, 4.5), lanes = Math.max(1, Math.min(5, Math.floor(reach / 0.8)));
    for (let i = 0; i < budget; i++) {
      const evac = i % 2, axis = ihash(i, 1, s) & 1;
      const spread = evac ? Math.min(2, lanes) : lanes;
      const k = Math.round((hash01(i, 2, s) * 2 - 1) * spread * Math.abs(hash01(i, 9, s)));
      const dir = hash01(i, 3, s) < 0.5 ? -1 : 1;
      const av = Math.round((axis ? cgz : cgx) / (4 * BLOCK)) + k;
      // right-hand traffic: two lanes per direction on an 18.75 m avenue
      const right = axis === 0 ? -dir : dir;
      const lane = 0.009375 + right * (hash01(i, 4, s) < 0.5 ? 0.0026 : 0.0066);
      a[i * 4] = av * 4 * BLOCK + lane;
      a[i * 4 + 1] = (hash01(i, 5, s) * 2 - 1) * reach;
      a[i * 4 + 2] = dir * (0.008 + 0.006 * hash01(i, 6, s));
      a[i * 4 + 3] = axis;
      b[i * 4] = hash01(i, 7, s); b[i * 4 + 1] = 0; b[i * 4 + 2] = evac ? reach * 1.3 : reach; b[i * 4 + 3] = evac;
    }
    const box = new THREE.BoxGeometry(1, 1, 1, 1, 2, 1);
    const g = new THREE.InstancedBufferGeometry();
    const bp = box.attributes.position.array.slice();
    for (let i = 1; i < bp.length; i += 3) bp[i] += 0.5;
    g.setAttribute('position', new THREE.BufferAttribute(bp, 3));
    g.setIndex(box.index.clone());
    box.dispose();
    instanced(g, [['aCar', a, 4], ['aCar2', b, 4]], budget);
    this.carCount = budget;
    this.carMesh = this._add(g, C_VERT, C_FRAG, false, THREE.DoubleSide);
  }

  _tents() {
    const c = this.place.cities[0];
    if (!c || !this.parks.length) return;
    const list = [], p = [0, 0];
    for (const k of this.parks.slice(0, 14)) {
      const nx = Math.floor((k.w * 1000 - 8) / 9), nz = Math.floor((k.h * 1000 - 8) / 13);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        City.toScene(c, k.gx + 0.008 + i * 0.009, k.gz + 0.009 + j * 0.013, p);
        list.push(p[0], this.model.groundY(p[0], p[1]), p[1], c.angle);
      }
    }
    const n = list.length / 4;
    if (!n) return;
    const idx = new Float32Array(n);
    for (let i = 0; i < n; i++) idx[i] = (i + 1) / n;
    const g = new THREE.InstancedBufferGeometry(), h = 0.5;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-h, 0, h, h, 0, h, 0, 1, h, -h, 0, -h, h, 0, -h, 0, 1, -h], 3));
    g.setIndex([0, 1, 2, 4, 3, 5, 0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2]);
    instanced(g, [['aPos', new Float32Array(list), 4], ['aIdx', idx, 1]], n);
    this.tentMesh = this._add(g, TENT_VERT, TENT_FRAG, true, THREE.DoubleSide);
    this.tentMesh.visible = false;
  }

  // ---- shadows ----------------------------------------------------------------------------------

  _shadow(globals, size) {
    this.shadowSize = size;
    const rt = this.shadowRT = new THREE.WebGLRenderTarget(size, size, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
    this.globals = globals;
    this.shadowCam = new THREE.OrthographicCamera();
    this._last = { x: 1e9, z: 0, r: 0, lx: 0, ly: 0, lz: 0, rev: -1 };
    this._right = new THREE.Vector3(); this._up = new THREE.Vector3();
    this._empty = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this._empty.needsUpdate = true;
    globals.uShadowTex.value = this._empty;
  }

  /** Re-renders the shadow map when the light, the covered area or the damage changed. */
  updateShadow(renderer, cx, cz, radius, strength, rev) {
    const G = this.globals, l = G.uLightDir.value, L = this._last, cfg = G.uShadowCfg.value;
    if (strength <= 0.02 || radius > 9 || (!this.buildingCount && !this.treeCount)) { cfg.x = 0; return; }
    cfg.x = strength;
    if (Math.hypot(cx - L.x, cz - L.z) < radius * 0.12 && Math.abs(radius / L.r - 1) < 0.2 && rev === L.rev
      && Math.abs(l.x - L.lx) + Math.abs(l.y - L.ly) + Math.abs(l.z - L.lz) < 0.012) return;
    L.x = cx; L.z = cz; L.r = radius; L.rev = rev; L.lx = l.x; L.ly = l.y; L.lz = l.z;
    // Orthographic light matrix: clip.xy across the light, clip.z along it.
    const right = this._right.set(l.z, 0, -l.x);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = this._up.crossVectors(l, right).normalize();
    const cy = this.model.groundY(cx, cz), depth = radius * 1.6 + 1.2;
    const texel = (2 * radius) / this.shadowSize;                      // snap to texels: no crawling edges
    const du = Math.round((right.x * cx + right.y * cy + right.z * cz) / texel) * texel;
    const dv = Math.round((up.x * cx + up.y * cy + up.z * cz) / texel) * texel;
    const dn = l.x * cx + l.y * cy + l.z * cz;
    const k = 1 / radius, kd = 1 / depth;
    G.uShadowMat.value.set(
      right.x * k, right.y * k, right.z * k, -du * k,
      up.x * k, up.y * k, up.z * k, -dv * k,
      -l.x * kd, -l.y * kd, -l.z * kd, dn * kd,
      0, 0, 0, 1,
    );
    cfg.y = 1 / this.shadowSize;
    cfg.z = (0.7 * texel) / (2 * depth) + 0.00002;
    G.uShadowTex.value = this._empty;                                    // never sample what is being written
    renderer.setRenderTarget(this.shadowRT);
    renderer.clear(true, true, false);
    renderer.render(this.shadowScene, this.shadowCam);
    renderer.setRenderTarget(null);
    G.uShadowTex.value = this.shadowRT.depthTexture;
  }

  /** @param {object} s probe state · env Environment · c city record of the main city */
  update(s, env, hour, city, fade) {
    const look = this.uniforms.uCityLook.value;
    // Share of lit windows over the evening and night (local solar hour).
    const eve = hour > 15 ? 1 - smoothstep(21.5, 24.5, hour) * 0.55 : hour < 4 ? 0.45 - 0.3 * smoothstep(0, 2.5, hour) : 0.15 + 0.4 * smoothstep(4, 7, hour);
    look.x = 0.42 * eve;
    look.w = env.night * 0.9 + 0.35 * (1 - env.day) + 0.12 * env.dim * env.day;
    const tr = this.uniforms.uTraffic.value;
    const flow = hour > 6 && hour < 22 ? 1 : 0.35;
    if (city) {
      tr.x = saturate(flow * city.transport * (1 - s.quiet) * (1 - city.damage));
      tr.y = saturate(city.alert >= 3 || city.evacuated > 0 ? 0.25 + city.evacuated * 2.2 : 0) * (city.evacuated > 0.6 && city.alert < 3 ? 0.4 : 1) * saturate(city.transport * 1.4);
      const camp = saturate(Math.sqrt(city.displaced) * 1.5);
      this.uniforms.uCamp.value = camp;
      if (this.tentMesh) this.tentMesh.visible = camp > 0.01;
    }
    tr.z = saturate(1 - env.day * 1.1 + 0.6 * env.dim) * 1.0;
    if (this.carMesh) this.carMesh.visible = !fade;
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.shadowRT.depthTexture.dispose();
    this.shadowRT.dispose();
    this._empty.dispose();
  }
}
