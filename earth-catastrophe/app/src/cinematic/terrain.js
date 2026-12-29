// Terrain of the local scene: the detailed patch, a low-detail skirt to the horizon, and
// the water that stands on it (sea, rivers, flood, surge, tsunami) — all in one shader so
// that shorelines are exact and nothing z-fights.
//
// Dynamic inputs (all from the probe):
//   uFieldA / uFieldB   snow, burnt ground, ash, flood depth / fire, smoke, soil moisture, rain
//   uSea, uTsu          sea level, surge, tsunami front and height
//   uCityState          damage, power, alert, quiet streets per city
//   uFire, uLava, uCrater, uBlast   wildfire front, lava, impact crater and scorch

import * as THREE from 'three';
import { COMMON } from './shaders.js';
import { GRID_N, TEX_N, VEX } from './terrain-gen.js';
import { FIELD_N } from './probe.js';

export const MAX_CITIES = 10;       // same limit as place.js

const VERT = /* glsl */ `
${COMMON}
#ifdef SKIRT
attribute vec3 aGround;
attribute vec4 aCover;
attribute vec4 aInfo;
varying vec3 vGround;
varying vec4 vCover;
varying vec4 vInfo;
varying vec3 vNormal;
#else
uniform sampler2D uInfo;
#endif
uniform vec4 uCrater;
varying vec3 vWorld;
#ifdef LITE
varying vec4 vFog;
varying float vCloud;
#endif

float craterY(vec2 xz) {
  if (uCrater.z <= 0.0) return 0.0;
  float r = length(xz - uCrater.xy) / uCrater.z;
  if (r > 2.2) return 0.0;
  float bowl = -uCrater.w * (1.0 - r * r) * (1.0 - smoothstep(0.85, 1.0, r));
  float rim = uCrater.w * 0.3 * exp(-pow((r - 1.02) / 0.2, 2.0));
  return bowl + rim;
}

void main() {
  vec3 p = position;
  vec2 uv = (p.xz + uPatch.x) * uPatch.y;
#ifdef SKIRT
  vec4 info = aInfo;
  vGround = aGround; vCover = aCover; vInfo = aInfo; vNormal = normal;
  float floodM = 0.0;
#else
  vec4 info = texture2D(uInfo, uv);
  float floodM = texture2D(uFieldA, fieldUv(uv)).a;
#endif
  float cy = craterY(p.xz);
  float elevM = (p.y + cy) / uSea.w;
  vec2 wd = waterDepth(elevM, info.g, info.b, info.a, floodM);
  p.y = (elevM + max(wd.x, 0.0)) * uSea.w;
  vWorld = p;
#ifdef LITE
  vFog = fogAt(p);
  vCloud = cloudShadow(p);
#endif
  p.y -= curveDrop(p.xz);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const FRAG = /* glsl */ `
${COMMON}
#ifdef SKIRT
varying vec3 vGround;
varying vec4 vCover;
varying vec4 vInfo;
varying vec3 vNormal;
#else
uniform sampler2D uInfo;
uniform sampler2D uNormalTex;
uniform sampler2D uAlbedoTex;
uniform sampler2D uCoverTex;
#endif
uniform sampler2D uLightsTex;
uniform sampler2D uMarbleTex;
uniform vec4 uCityPos[${MAX_CITIES}];
uniform vec4 uCityState[${MAX_CITIES}];
uniform vec4 uFire;      // x, z, radius km, front intensity
uniform vec4 uLava;      // x, z, intensity, reach km
uniform vec4 uCrater;    // x, z, radius km, depth (scene km)
uniform vec4 uBlast;     // x, z, radius km, intensity
uniform vec4 uSurface;   // wetness, parched, night-light gain, freeze
varying vec3 vWorld;
#ifdef LITE
varying vec4 vFog;
varying float vCloud;
#endif

float craterY(vec2 xz) {
  if (uCrater.z <= 0.0) return 0.0;
  float r = length(xz - uCrater.xy) / uCrater.z;
  if (r > 2.2) return 0.0;
  float bowl = -uCrater.w * (1.0 - r * r) * (1.0 - smoothstep(0.85, 1.0, r));
  float rim = uCrater.w * 0.3 * exp(-pow((r - 1.02) / 0.2, 2.0));
  return bowl + rim;
}

#ifndef SKIRT
float terrainShadow(vec3 P, vec2 uv) {
  float lh = length(uLightDir.xz);
  if (lh < 0.05) return 1.0;
  vec2 dir = uLightDir.xz / lh;
  float slope = uLightDir.y / lh;
  if (slope > 2.5) return 1.0;
  float sh = 1.0;
  float t = 0.22;
  for (int i = 0; i < SHADOW_STEPS; i++) {
    vec2 q = uv + dir * t * uPatch.y;
    float h = texture2D(uInfo, q).r;
    float ray = P.y + 0.006 + slope * t;
    sh = min(sh, clamp((ray - h) / (t * 0.05) + 0.6, 0.0, 1.0));
    t *= 1.62;
  }
  return sh;
}
#endif

void main() {
  vec3 P = vWorld;
  vec2 uv = (P.xz + uPatch.x) * uPatch.y;
  vec3 V = normalize(cameraPosition - P);
  float camDist = length(cameraPosition - P);
#ifdef SKIRT
  vec4 info = vInfo;
  vec3 N = normalize(vNormal);
  float ao = 1.0;
  vec3 ground = vGround;
  vec4 cover = vCover;
  vec4 fa = texture2D(uFieldA, fieldUv(uv));
  vec4 fb = texture2D(uFieldB, fieldUv(uv));
  fa.a = 0.0;
  float shadow = 1.0;
#else
  vec4 info = texture2D(uInfo, uv);
  vec4 nt = texture2D(uNormalTex, uv);
  vec3 N = normalize(nt.xyz * 2.0 - 1.0);
  float ao = 0.45 + 0.55 * nt.a;
  vec3 ground = texture2D(uAlbedoTex, uv).rgb;
  vec4 cover = texture2D(uCoverTex, uv);
  vec4 fa = texture2D(uFieldA, fieldUv(uv));
  vec4 fb = texture2D(uFieldB, fieldUv(uv));
  float shadow = terrainShadow(P, uv);
#endif
  float cy = craterY(P.xz);
  float elevM = info.r / uSea.w + cy / uSea.w;
  float coast = info.g, hand = info.b, river = info.a;
  vec2 wd = waterDepth(elevM, coast, hand, river, fa.a);

  vec4 nz = texture2D(uNoise, P.xz * 0.83);
  vec4 nzBig = texture2D(uNoise, P.xz * 0.061 + 0.37);
  float near = 1.0 - smoothstep(4.0, 30.0, camDist);

  // ---- land cover (static bake, recoloured by soil moisture) -------------------------------
  float moist = sat(fb.b * 1.7 - uSurface.y * 0.6);
  vec3 grass = mix(vec3(0.25, 0.2, 0.1), vec3(0.074, 0.104, 0.04), moist);
  grass *= 0.72 + 0.56 * cover.b;
  // fields: a patchwork of crops on flat, open, watered land
  float farm = cover.r * (1.0 - cover.g) * smoothstep(0.975, 0.995, N.y) * smoothstep(0.12, 0.35, moist) * (1.0 - smoothstep(0.02, 0.2, cover.a));
  vec2 fq = vec2(0.92 * P.x + 0.39 * P.z, -0.39 * P.x + 0.92 * P.z) + (nzBig.rg - 0.5) * 0.9;
  fq = fq * vec2(2.3, 4.1) + vec2(0.5 * floor(fq.y * 4.1), 0.0);
  float fh = hash12(floor(fq)), fd = 1.0 - smoothstep(0.25, 0.9, max(fwidth(fq.x), fwidth(fq.y)));
  vec3 crop = fh < 0.3 ? vec3(0.17, 0.14, 0.062) : fh < 0.5 ? vec3(0.1, 0.078, 0.05) : fh < 0.75 ? vec3(0.055, 0.09, 0.03) : vec3(0.1, 0.125, 0.045);
  vec2 fe = min(fract(fq), 1.0 - fract(fq));
  crop *= 0.75 + 0.25 * smoothstep(0.0, 0.05, min(fe.x, fe.y * 0.6));
  grass = mix(grass, mix(vec3(0.1, 0.105, 0.045), crop, fd), farm * 0.8);
  vec3 forest = mix(vec3(0.11, 0.1, 0.045), vec3(0.024, 0.055, 0.022), moist) * (0.75 + 0.5 * nz.g);
  vec3 col = mix(ground, grass, cover.r * (0.85 + 0.15 * nzBig.r));
  col = mix(col, forest, cover.g);
  // satellite colour of the region (Blue Marble) on whatever grows or lies there
  vec4 mb = texture2D(uMarbleTex, uv);
  float lum = dot(col, vec3(0.3, 0.59, 0.11)), mlum = dot(mb.rgb, vec3(0.3, 0.59, 0.11));
  vec3 mcol = mb.rgb * clamp(lum / max(mlum, 0.01), 0.45, 2.2);
  col = mix(col, mix(mcol, mb.rgb * (0.6 + 2.6 * lum), 0.35), 0.5 * mb.a * (1.0 - smoothstep(0.3, 0.6, lum)));
  lum = dot(col, vec3(0.3, 0.59, 0.11));
  col *= min(1.0, (0.2 + 0.25 * max(lum - 0.2, 0.0)) / max(lum, 0.001));          // no soil is as bright as snow
  col *= 0.86 + 0.28 * mix(nzBig.g, nz.r, near * 0.6);

  vec3 emissive = vec3(0.0);

  // ---- built-up ground ---------------------------------------------------------------------
  float urban = cover.a;
  float cityDamage = 0.0, cityPower = 1.0, cityQuiet = 0.0;
#if NCITY > 0
  if (urban > 0.01) {
    float wBest = 0.0;
    vec2 gridDir = vec2(1.0, 0.0);
    for (int i = 0; i < NCITY; i++) {
      float d = length(P.xz - uCityPos[i].xy);
      float w = 1.0 - d / (uCityPos[i].z * 1.7);
      if (w > wBest) { wBest = w; cityDamage = uCityState[i].x; cityPower = uCityState[i].y; cityQuiet = uCityState[i].w; gridDir = vec2(cos(uCityPos[i].w), sin(uCityPos[i].w)); }
    }
    vec2 g = vec2(gridDir.x * P.x + gridDir.y * P.z, -gridDir.y * P.x + gridDir.x * P.z);
    vec4 lt = texture2D(uLightsTex, g * 0.625);
    vec4 ltFar = texture2D(uLightsTex, g * 0.625, 3.0);
    vec2 bl = floor(g * 10.0), lm = (g * 10.0 - bl) * 100.0;        // block index, metres inside the block
    vec2 av = step(mod(bl, 4.0), vec2(0.5));
    vec2 rw = mix(vec2(12.5), vec2(18.75), av);
    float crisp = 1.0 - smoothstep(0.7, 2.2, camDist);
    vec3 roof = mix(mix(vec3(0.13, 0.125, 0.12), vec3(0.2, 0.185, 0.165), lt.b), grass * 1.1, smoothstep(0.75, 0.2, urban) * step(0.35, fract(lt.b * 7.3)));
    vec3 street = vec3(0.055, 0.056, 0.06);
    vec3 uc = mix(street, roof, lt.g);
#ifdef STREETS
    if (crisp > 0.0) {
      vec2 on = step(lm, rw);
      float road = max(on.x, on.y), aa = 0.05 + fwidth(lm.x) + fwidth(lm.y);
      vec4 fine = texture2D(uNoise, g * 21.0);
      vec3 yard = mix(vec3(0.2, 0.19, 0.175), mix(vec3(0.075, 0.12, 0.04), grass, 0.4), smoothstep(0.45, 0.55, lt.b + 0.25 * (nz.g - 0.5)));
      vec3 cc = yard * (0.75 + 0.5 * fine.g);
      vec2 kerb = max(step(lm, rw + 3.6), step(vec2(96.4), lm));
      cc = mix(cc, vec3(0.24, 0.235, 0.225) * (0.85 + 0.3 * fine.b) * (0.9 + 0.1 * step(0.06, fract((lm.x + lm.y) * 0.5))), max(kerb.x, kerb.y));
      vec3 asphalt = vec3(0.05, 0.051, 0.055) * (0.75 + 0.5 * fine.r);
      vec2 mid = abs(lm - rw * 0.5), qrt = abs(mid - rw * 0.25);
      vec2 dashC = (1.0 - smoothstep(vec2(0.1), vec2(0.1 + aa), mid)) * vec2(1.0 - on.y, 1.0 - on.x) * mix(step(0.45, fract(lm.yx / 9.0)), vec2(1.0), av);
      vec2 dashL = (1.0 - smoothstep(vec2(0.08), vec2(0.08 + aa), qrt)) * vec2(1.0 - on.y, 1.0 - on.x) * av * step(0.55, fract(lm.yx / 7.0));
      float mark = max(dashC.x * on.x, dashC.y * on.y);
      mark = max(mark, max(dashL.x * on.x, dashL.y * on.y));
      vec2 zeb = step(rw + 1.0, lm) * step(lm, rw + 4.5) * step(0.5, fract(lm.yx / 1.1));   // crossings
      mark = max(mark, max(zeb.y * on.x * (1.0 - on.y), zeb.x * on.y * (1.0 - on.x)) * 0.9);
      asphalt = mix(asphalt, vec3(0.5, 0.5, 0.47), mark * 0.75 * (1.0 - cityDamage));
      cc = mix(cc, asphalt, road);
      // debris thrown on pavements and lanes, thickest along the walls
      vec4 deb = texture2D(uNoise, g * 47.0);
      float wall = max(1.0 - smoothstep(0.0, 9.0, min(abs(lm.x - rw.x - 3.6), 100.0 - lm.x)), 1.0 - smoothstep(0.0, 9.0, min(abs(lm.y - rw.y - 3.6), 100.0 - lm.y)));
      float pile = smoothstep(0.66, 0.72, deb.b * 0.45 + 0.15 * texture2D(uNoise, g * 160.0).g + nz.g * 0.35 + 0.3 * wall * cityDamage + 0.32 * cityDamage - 0.12) * smoothstep(0.03, 0.2, cityDamage);
      cc = mix(cc, mix(vec3(0.07, 0.065, 0.06), vec3(0.2, 0.18, 0.155), deb.r) * (0.3 + 1.2 * texture2D(uNoise, g * 160.0).b), pile * 0.9);
      uc = mix(uc, cc, crisp);
    }
#endif
    uc = mix(uc, vec3(0.2, 0.19, 0.175) * (0.6 + 0.8 * nz.r), min(1.0, cityDamage * 1.1) * (0.5 + 0.5 * step(0.4, nz.b)) * (1.0 - 0.7 * crisp));     // rubble and dust
    float dens = smoothstep(0.05, 0.5, urban);
    col = mix(col, uc, dens * 0.92);
    // night lights: street lamps and windows, scaled by the city's electricity service
    float sparkle = mix(ltFar.r * 1.6, lt.r, near);
    float lights = (sparkle * 1.25 + 0.05) * urban * cityPower * (1.0 - 0.75 * cityDamage);
    lights *= 1.0 - 0.45 * cityQuiet * (1.0 - lt.a);
    // pools of light under the street lamps, seen from close by
    vec2 lampD = vec2(min(abs(lm.x - rw.x), abs(lm.x + 1.0)), abs(fract(lm.y / 25.0) - 0.5) * 25.0);
    vec2 lampE = vec2(min(abs(lm.y - rw.y), abs(lm.y + 1.0)), abs(fract(lm.x / 25.0) - 0.5) * 25.0);
    float pool = exp(-dot(lampD, lampD) / 60.0) + exp(-dot(lampE, lampE) / 60.0);
    float closeLight = pool * 0.075 * smoothstep(0.1, 0.4, urban) * cityPower * (1.0 - 0.8 * cityDamage);
    emissive += vec3(1.0, 0.62, 0.28) * mix(lights * 0.5, closeLight * (col.r * 7.0 + 0.15), crisp) * uSurface.z;
  }
#endif

  // ---- snow (fields.snow), ash (fields.ash) -------------------------------------------------
  float snowAmt = smoothstep(0.4, 7.0, fa.r * (0.5 + 1.0 * nzBig.r)) * (0.4 + 0.6 * pow(N.y, 6.0));
  snowAmt *= 1.0 - 0.4 * cover.g - 0.3 * smoothstep(0.2, 0.7, urban);
  col = mix(col, vec3(0.8, 0.84, 0.9), sat(snowAmt));
  float ashAmt = (1.0 - exp(-fa.b / 6.0)) * (0.55 + 0.45 * N.y);
  col = mix(col, vec3(0.2, 0.195, 0.19) * (0.8 + 0.4 * nz.r), ashAmt * 0.94);

#ifdef BURN
  // ---- wildfire: burnt ground and the live front (fields.burned / fields.fire, event footprint)
  float fuel = sat(cover.r * 0.8 + cover.g * 1.2 + 0.15) * step(0.0, coast);
  float pattern = nzBig.r * 0.62 + nz.g * 0.38;
  float burnt = 0.0, front = 0.0;
  if (fa.g > 0.001 || fb.r > 0.001) {
    float edge = fa.g * 1.15;
    burnt = smoothstep(edge + 0.03, edge - 0.03, pattern) ;
    float live = smoothstep(edge + fb.r * 0.6 + 0.05, edge + fb.r * 0.6, pattern) * (1.0 - burnt);
    front = live * smoothstep(0.0, 0.05, fb.r);
  }
  if (uFire.z > 0.0) {
    float dF = length(P.xz - uFire.xy) + (pattern - 0.5) * uFire.z * 0.9;
    float disc = 1.0 - smoothstep(uFire.z * 0.94, uFire.z, dF);
    float ring = exp(-pow((dF - uFire.z) / (0.1 + 0.035 * uFire.z), 2.0));
    burnt = max(burnt, disc);
    front = max(front, ring * uFire.w);
  }
  burnt *= fuel;
  front *= fuel * (1.0 - smoothstep(0.3, 0.8, urban));
  col = mix(col, vec3(0.022, 0.018, 0.016) + 0.02 * nz.r, burnt * 0.93);
  float flick = 0.55 + 0.45 * texture2D(uNoise, P.xz * 2.7 + vec2(uTime * 0.21, -uTime * 0.17)).r;
  emissive += vec3(5.5, 1.5, 0.22) * front * flick;
  emissive += vec3(1.6, 0.25, 0.03) * burnt * fb.r * step(0.86, nz.b) * flick;     // lingering hot spots
#endif

#ifdef LAVA
  // ---- lava and vent glow (volcanic eruption) --------------------------------------------------
  if (uLava.z > 0.0) {
    vec2 dl = P.xz - uLava.xy;
    float rl = length(dl);
    if (rl < uLava.w) {
      float ang = atan(dl.y, dl.x);
      float ch = texture2D(uNoise, vec2(ang * 0.55, 0.3)).r;
      float flow = smoothstep(0.6, 0.72, ch + 0.2 * (1.0 - rl / uLava.w)) * (1.0 - smoothstep(uLava.w * 0.35, uLava.w, rl));
      flow *= 0.6 + 0.4 * texture2D(uNoise, vec2(ang * 3.0, rl * 0.9 - uTime * 0.02)).g;
      float vent = exp(-rl * rl / 0.18);
      emissive += vec3(6.0, 1.3, 0.12) * (flow * 0.8 + vent * 2.0) * uLava.z;
      col = mix(col, vec3(0.03, 0.025, 0.025), flow * uLava.z * 0.8);
    }
  }

#endif
#ifdef IMPACT
  // ---- impact scorch and crater floor ------------------------------------------------------------
  if (uBlast.w > 0.0) {
    float rb = length(P.xz - uBlast.xy) / uBlast.z;
    float scorch = (1.0 - smoothstep(0.25, 1.0, rb)) * uBlast.w;
    col = mix(col, vec3(0.05, 0.043, 0.04) * (0.7 + 0.6 * nz.r), scorch * 0.85);
    emissive *= 1.0 - scorch;
  }
  if (uCrater.z > 0.0) {
    float e = 0.04 * uCrater.z + 0.02;
    vec2 gcr = vec2(craterY(P.xz + vec2(e, 0.0)) - craterY(P.xz - vec2(e, 0.0)), craterY(P.xz + vec2(0.0, e)) - craterY(P.xz - vec2(0.0, e))) / (2.0 * e);
    N = normalize(N + vec3(-gcr.x, 0.0, -gcr.y));
    float rc = length(P.xz - uCrater.xy) / uCrater.z;
    col = mix(col, vec3(0.09, 0.08, 0.075) * (0.7 + 0.6 * nz.g), 1.0 - smoothstep(1.0, 1.7, rc));
  }

#endif
  // ---- light -------------------------------------------------------------------------------------
  vec3 Nd = normalize(N + vec3(nz.r - 0.5, 0.0, nz.g - 0.5) * 0.22 * near * (1.0 - 0.7 * urban));
  float ndl = max(dot(Nd, uLightDir), 0.0);
#ifdef LITE
  float cs = vCloud;
#else
  float cs = cloudShadow(P);
#endif
  shadow *= castShadow(P);
  float wet = uSurface.x * (1.0 - snowAmt);
  col *= 1.0 - 0.32 * wet;
  vec3 amb = mix(uAmbGround, uAmbSky, Nd.y * 0.5 + 0.5) * ao;
  vec3 lit = col * (uLightColor * ndl * shadow * cs + amb);
  // wet ground glints a little
  vec3 H = normalize(V + uLightDir);
  lit += uLightColor * pow(max(dot(Nd, H), 0.0), 40.0) * 0.12 * wet * shadow * cs;
  lit += emissive;

  // ---- water -------------------------------------------------------------------------------------
  if (wd.x > 0.0) {
    float depth = wd.x, silt = wd.y;
    float rough = uWind.z;
    vec2 wdir = uWind.xy;
    vec2 q1 = P.xz * 1.7 + wdir * uTime * 0.05;
    vec2 q2 = P.xz * 0.31 - vec2(wdir.y, -wdir.x) * uTime * 0.012 + wdir * uTime * 0.02;
    vec3 w1 = texture2D(uWaves, q1).rgb, w2 = texture2D(uWaves, q2).rgb;
    vec2 slope = (w1.rg - 0.5) * (0.22 + 0.5 * rough) * (0.35 + 0.65 * near) + (w2.rg - 0.5) * (0.12 + 0.7 * rough);
    float frozen = uSurface.w * (1.0 - smoothstep(0.0, 6.0, depth)) * step(0.02, coast);
    float farW = 1.0 - smoothstep(0.02, 0.11, max(fwidth(q2.x), fwidth(q2.y)));   // no tiling from orbit
    float close = 1.0 - smoothstep(0.05, 0.45, camDist);         // small ripples at eye level
    if (close > 0.0) {
      vec3 w3 = texture2D(uWaves, P.xz * 23.0 + wdir * uTime * 0.12).rgb, w4 = texture2D(uWaves, P.zx * 61.0 - wdir * uTime * 0.2).rgb;
      slope += ((w3.rg - 0.5) * 0.45 + (w4.gr - 0.5) * 0.3) * close * (0.5 + rough);
    }
    slope *= (1.0 - frozen) * farW;
    vec3 Nw = normalize(vec3(-slope.x, 1.0, -slope.y));
    float fres = 0.02 + 0.98 * pow(1.0 - max(dot(Nw, V), 0.0), 5.0);
    vec3 R = reflect(-V, Nw);
    R.y = abs(R.y) + 0.02;
    R = normalize(R);
    vec3 refl = skyColor(R);
    // clouds dull the reflected sky
#ifdef LITE
    refl = mix(refl, (uAmbSky + uAmbGround) * 0.6, 0.5 * uCloud.x);
#else
    refl = mix(refl, (uAmbSky + uAmbGround) * 0.6, 0.6 * cloudDensity(P.xz + R.xz * (uCloud.y / R.y) * 0.3));
#endif
    float spec = pow(max(dot(R, uLightDir), 0.0), mix(700.0, 90.0, rough));
    refl += uLightColor * spec * 5.0 * cs * shadow;
    vec3 shallow = vec3(0.03, 0.13, 0.13), deep = vec3(0.004, 0.026, 0.055);
    vec3 body = mix(shallow, deep, 1.0 - exp(-depth / 10.0));
    body = mix(body, vec3(0.115, 0.088, 0.052) * (0.7 + 0.6 * nz.r), silt * (0.55 + 0.45 * exp(-depth / 6.0)));
    vec3 bodyLit = body * (uLightColor * (0.25 + 0.3 * max(uLightDir.y, 0.0)) * cs * shadow + uAmbSky * 0.95);
    // the bed shows through very shallow water
    bodyLit = mix(lit * 0.55, bodyLit, smoothstep(0.0, 1.6 + 1.5 * (1.0 - silt), depth));
    vec3 wcol = mix(bodyLit, refl, fres * (1.0 - 0.4 * silt));
    // foam: surf on the shore, whitecaps in wind, the tsunami front
    float surfN = texture2D(uNoise, P.xz * 2.3 + wdir * uTime * 0.04).b;
    float surf = (1.0 - smoothstep(0.15, 1.6 + 2.5 * rough, depth)) * smoothstep(0.35 - 0.3 * rough, 0.9, surfN + 0.25 * sin(uTime * 0.7 + coast * 9.0)) * step(coast, 0.4);
    float caps = smoothstep(1.0 - 0.55 * rough, 1.0, w2.b * 0.6 + w1.b * 0.4) * rough * step(coast, 0.0);
    caps = mix(rough * rough * 0.12 * (0.6 + 0.8 * nzBig.g), caps, farW) * step(coast, 0.0);
    float bore = 0.0;
    if (uTsu.w > 0.0) {
      float behind = -coast - uTsu.x;
      bore = exp(-pow((behind - 0.12) / 0.3, 2.0)) * (0.5 + 0.5 * surfN) * sat(uTsu.y / 3.0);
      bore += sat(behind * 2.0) * step(0.0, coast) * 0.35 * surfN * sat(uTsu.y / 4.0);      // churning water over land
    }
    float lace = smoothstep(0.25, 0.75, w1.b * 0.55 + surfN * 0.45);
    float foam = sat((surf * 0.75 + caps) * (0.6 + 0.4 * lace) + bore * (0.25 + 0.75 * lace));
    vec3 foamCol = vec3(0.6, 0.63, 0.64) * (0.7 + 0.3 * w1.b) * (uLightColor * (0.45 + 0.4 * max(uLightDir.y, 0.0)) * cs * shadow + uAmbSky);
    foamCol = mix(foamCol, foamCol * vec3(0.5, 0.42, 0.32), step(0.0, coast) * uTsu.w);     // full of mud and debris
    wcol = mix(wcol, foamCol, foam);
    // lake / river ice in hard frost
    vec3 ice = vec3(0.62, 0.7, 0.76) * (uLightColor * ndl * cs * shadow + amb);
    wcol = mix(wcol, ice, frozen * 0.9);
    lit = mix(lit, wcol, smoothstep(0.0, 0.25, depth));
    // city lights and fire glow bleed onto dark water
    lit += emissive * 0.25;
  }

#ifdef LITE
  gl_FragColor = vec4(mix(lit, vFog.rgb, vFog.a), 1.0);
#else
  gl_FragColor = vec4(applyFog(lit, P), 1.0);
#endif
}
`;

function dataTexture(data, n, type, opts = {}) {
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, type);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = opts.mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.generateMipmaps = !!opts.mips;
  if (opts.srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function toHalf(src) {
  const out = new Uint16Array(src.length);
  for (let i = 0; i < src.length; i++) out[i] = THREE.DataUtils.toHalfFloat(src[i]);
  return out;
}

export class Terrain {
  /**
   * @param {object} model     built TerrainModel
   * @param {object} globals   shared uniforms
   * @param {object} shared    { lightsTex }
   * @param {object} quality   { shadowSteps }
   */
  constructor(model, globals, shared, quality, common = {}) {
    this.model = model;
    this.group = new THREE.Group();
    const half = model.half, size = model.size;

    // ---- textures -----------------------------------------------------------------------
    this.infoTex = dataTexture(toHalf(model.infoData), TEX_N, THREE.HalfFloatType);
    this.normalTex = dataTexture(model.normalData, TEX_N, THREE.UnsignedByteType, { mips: true });
    this.albedoTex = dataTexture(model.albedoData, TEX_N, THREE.UnsignedByteType, { mips: true, srgb: true });
    this.coverTex = dataTexture(model.coverData, TEX_N, THREE.UnsignedByteType, { mips: true });
    this.fieldDataA = new Uint16Array(FIELD_N * FIELD_N * 4);
    this.fieldDataB = new Uint16Array(FIELD_N * FIELD_N * 4);
    this.fieldTexA = dataTexture(this.fieldDataA, FIELD_N, THREE.HalfFloatType);
    this.fieldTexB = dataTexture(this.fieldDataB, FIELD_N, THREE.HalfFloatType);
    globals.uFieldA.value = this.fieldTexA;
    globals.uFieldB.value = this.fieldTexB;
    globals.uPatch.value.set(half, 1 / size, 0, 0);
    globals.uSea.value.w = VEX / 1000;

    const VN = GRID_N + 1, h0 = model.groundY(0, 0), hh = new Uint16Array(VN * VN);
    for (let i = 0; i < hh.length; i++) hh[i] = THREE.DataUtils.toHalfFloat((model.gridElev[i] * VEX) / 1000 - h0);
    this.meshTex = new THREE.DataTexture(hh, VN, VN, THREE.RedFormat, THREE.HalfFloatType);
    this.meshTex.magFilter = this.meshTex.minFilter = THREE.LinearFilter;
    this.meshTex.needsUpdate = true;
    globals.uMeshH.value = this.meshTex;
    globals.uMeshCfg.value.set(h0, VN, 0, 0);

    const cityPos = [], cityState = [];
    for (let i = 0; i < MAX_CITIES; i++) { cityPos.push(new THREE.Vector4(0, 0, 1, 0)); cityState.push(new THREE.Vector4(0, 1, 0, 0)); }
    const cities = model.place.cities;
    for (let i = 0; i < cities.length && i < MAX_CITIES; i++) cityPos[i].set(cities[i].x, cities[i].z, cities[i].radius, cities[i].angle);

    this.uniforms = {
      ...globals,
      uInfo: { value: this.infoTex },
      uNormalTex: { value: this.normalTex },
      uAlbedoTex: { value: this.albedoTex },
      uCoverTex: { value: this.coverTex },
      uLightsTex: { value: shared.lightsTex },
      uCityPos: { value: cityPos },
      uCityState: { value: cityState },
      uFire: { value: new THREE.Vector4() },
      uLava: { value: new THREE.Vector4() },
      uCrater: { value: new THREE.Vector4() },
      uBlast: { value: new THREE.Vector4() },
      uSurface: { value: new THREE.Vector4() },
      uMarbleTex: { value: this.marbleTex = this._marbleTexture() },
    };
    this.cityState = cityState;

    const defines = { SHADOW_STEPS: quality.shadowSteps, NCITY: Math.min(cities.length, MAX_CITIES), ...common };
    this.materials = [];
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, defines });
    this.skirtMaterial = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: { ...defines, SKIRT: 1, NCITY: 0 } });

    this.materials.push(this.material, this.skirtMaterial);

    // ---- patch mesh -----------------------------------------------------------------------
    const N = GRID_N, V = N + 1;
    const pos = new Float32Array(V * V * 3);
    for (let j = 0; j < V; j++) {
      for (let i = 0; i < V; i++) {
        const k = j * V + i;
        pos[k * 3] = -half + (i / N) * size;
        pos[k * 3 + 1] = (model.gridElev[k] * VEX) / 1000;
        pos[k * 3 + 2] = -half + (j / N) * size;
      }
    }
    const idx = new Uint16Array(N * N * 6);
    let p = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
        idx[p++] = a; idx[p++] = c; idx[p++] = b;
        idx[p++] = b; idx[p++] = c; idx[p++] = d;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);

    // ---- skirt ----------------------------------------------------------------------------
    this.skirt = new THREE.Mesh(this._buildSkirt(), this.skirtMaterial);
    this.skirt.frustumCulled = false;
    this.group.add(this.skirt);
    this.triangles = N * N * 2 + this.skirt.geometry.index.count / 3;
  }

  _marbleTexture() {
    const n = 24, data = new Uint16Array(n * n * 4), M = this.model, P = M.place, out = { r: 0.1, g: 0.1, b: 0.1, w: 0 };
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = -M.half + ((i + 0.5) / n) * M.size, z = -M.half + ((j + 0.5) / n) * M.size, k = (j * n + i) * 4;
        if (M.marble) M.marble.sample(P.latOf(z), P.lonOf(x), out);
        data[k] = THREE.DataUtils.toHalfFloat(out.r); data[k + 1] = THREE.DataUtils.toHalfFloat(out.g);
        data[k + 2] = THREE.DataUtils.toHalfFloat(out.b); data[k + 3] = THREE.DataUtils.toHalfFloat(out.w);
      }
    }
    return dataTexture(data, n, THREE.HalfFloatType);
  }

  _buildSkirt() {
    const model = this.model, half = model.half, size = model.size;
    const inner = 8, rings = 22, g = 1.105;
    const coords = [];
    for (let k = rings; k >= 1; k--) coords.push(-half * Math.pow(g, k));
    for (let i = 0; i <= inner; i++) coords.push(-half + (i / inner) * size);
    for (let k = 1; k <= rings; k++) coords.push(half * Math.pow(g, k));
    const n = coords.length;
    const i0 = rings, i1 = rings + inner;        // index range of the patch edges
    const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
    const ground = new Float32Array(n * n * 3), cover = new Float32Array(n * n * 4), info = new Float32Array(n * n * 4);
    const o = { elev: 0, coast: 0, hand: 0, river: 0, cone: 0, rug: 0 };
    const sh = { r: 0, g: 0, b: 0, veg: 0, forest: 0, tint: 0, urban: 0 };
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = coords[i], z = coords[j], k = j * n + i;
        const d = Math.max(0.6, Math.max(Math.abs(x), Math.abs(z)) * 0.03);
        model.sample(x, z, o);
        const e = o.elev, coast = o.coast, river = o.river, cone = o.cone;
        const eL = Math.max(0, model.sample(x - d, z, o).elev), eR = Math.max(0, model.sample(x + d, z, o).elev);
        const eU = Math.max(0, model.sample(x, z - d, o).elev), eD = Math.max(0, model.sample(x, z + d, o).elev);
        const dex = (eR - eL) / (2000 * d), dez = (eD - eU) / (2000 * d);
        let nx = -dex * VEX, nz = -dez * VEX, ny = 1;
        const nl = Math.hypot(nx, ny, nz);
        nx /= nl; ny /= nl; nz /= nl;
        // Sink the part that lies under the detailed patch so it never pokes through.
        const under = i >= i0 && i <= i1 && j >= i0 && j <= i1;
        pos[k * 3] = x;
        pos[k * 3 + 1] = (e * VEX) / 1000 - (under ? 0.12 : 0);
        pos[k * 3 + 2] = z;
        nor[k * 3] = nx; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz;
        model.shade(x, z, e, Math.atan(Math.hypot(dex, dez)) * 57.29578, coast, river, cone, sh);
        ground[k * 3] = sh.r; ground[k * 3 + 1] = sh.g; ground[k * 3 + 2] = sh.b;
        cover[k * 4] = sh.veg; cover[k * 4 + 1] = sh.forest; cover[k * 4 + 2] = sh.tint; cover[k * 4 + 3] = 0;
        info[k * 4] = (e * VEX) / 1000 - (under ? 0.12 : 0);
        info[k * 4 + 1] = under && coast > 0 ? Math.max(coast, 0.01) : coast;
        info[k * 4 + 2] = 200;
        info[k * 4 + 3] = 0;
      }
    }
    const idx = [];
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        // skip cells strictly inside the patch (one ring of overlap is kept under its rim)
        if (i >= i0 + 1 && i < i1 - 1 && j >= i0 + 1 && j < i1 - 1) continue;
        const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('aGround', new THREE.BufferAttribute(ground, 3));
    geo.setAttribute('aCover', new THREE.BufferAttribute(cover, 4));
    geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
    geo.setIndex(idx);
    return geo;
  }

  /** Uploads the probe's field samples. */
  setFields(a, b) {
    const A = this.fieldDataA, B = this.fieldDataB;
    for (let i = 0; i < A.length; i++) { A[i] = THREE.DataUtils.toHalfFloat(a[i]); B[i] = THREE.DataUtils.toHalfFloat(b[i]); }
    this.fieldTexA.needsUpdate = true;
    this.fieldTexB.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.skirt.geometry.dispose();
    this.material.dispose();
    this.skirtMaterial.dispose();
    for (const t of [this.infoTex, this.normalTex, this.albedoTex, this.coverTex, this.fieldTexA, this.fieldTexB, this.meshTex, this.marbleTex]) t.dispose();
  }
}
