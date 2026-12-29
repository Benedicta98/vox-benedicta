// GLSL shared by every material of the local view, and the uniforms they have in common.
// One object holds the uniform cells; materials reference the same cells, so a single write
// per frame updates the whole scene.

import * as THREE from 'three';
import { FIELD_N } from './probe.js';

export function makeGlobalUniforms() {
  const v3 = () => new THREE.Vector3();
  const v4 = () => new THREE.Vector4();
  return {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uLightDir: { value: new THREE.Vector3(0, 1, 0) },
    uLightColor: { value: v3() },
    uSunColor: { value: v3() },
    uAmbSky: { value: v3() },
    uAmbGround: { value: v3() },
    uSkyZenith: { value: v3() },
    uSkyHorizon: { value: v3() },
    uSkyGlow: { value: v3() },
    uFog: { value: v4() },          // density /km, height falloff /km, sun in-scatter, flash ambient
    uFogTint: { value: v4() },      // rgb, amount
    uNoise: { value: null },
    uWaves: { value: null },
    uCloud: { value: v4() },        // cover, base altitude km, thickness km, darkness
    uCloudMove: { value: v4() },    // drift x, drift z (km), storminess, cloud top brightness
    uCyc: { value: v4() },          // x, z, gale radius km, intensity
    uCyc2: { value: v4() },         // eye radius km, rotation phase, hemisphere sign, max wind m/s
    uStorm: { value: v4() },        // x, z, radius km, intensity
    uFlash: { value: v4() },        // x, z, intensity, altitude km
    uCurv: { value: 1 / (2 * 6371) },
    uWind: { value: v4() },         // dir x, dir z (unit), roughness 0..1, speed m/s
    uSea: { value: new THREE.Vector4(0, 0, 3, 0.0015) },   // sea level m, surge m, surge inland decay km, VEX/1000
    uTsu: { value: v4() },          // front km offshore, height m, drawdown 0..1, active
    uFieldA: { value: null },       // snow cm, burned, ash mm, flood m
    uFieldB: { value: null },       // fire, smoke, soil, precip mm/day
    uPatch: { value: v4() },        // half size km, 1/size
    uShadowTex: { value: null },
    uShadowMat: { value: new THREE.Matrix4() },
    uShadowCfg: { value: v4() },    // strength, texel size, depth bias, -
    uMeshH: { value: null },        // terrain mesh height relative to uMeshCfg.x (km)
    uMeshCfg: { value: v4() },      // reference height km, grid points per side
  };
}

export const COMMON = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uSunColor;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyGlow;
uniform vec4 uFog;
uniform vec4 uFogTint;
uniform sampler2D uNoise;
uniform sampler2D uWaves;
uniform vec4 uCloud;
uniform vec4 uCloudMove;
uniform vec4 uCyc;
uniform vec4 uCyc2;
uniform vec4 uStorm;
uniform vec4 uFlash;
uniform float uCurv;
uniform vec4 uWind;
uniform vec4 uSea;
uniform vec4 uTsu;
uniform sampler2D uFieldA;
uniform sampler2D uFieldB;
uniform vec4 uPatch;
uniform sampler2D uShadowTex;
uniform mat4 uShadowMat;
uniform vec4 uShadowCfg;
uniform sampler2D uMeshH;
uniform vec4 uMeshCfg;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float sat(float x) { return clamp(x, 0.0, 1.0); }

// ---- sky -------------------------------------------------------------------------------
#ifdef LITE
// the same sky with fewer terms, for software renderers and weak phones
vec3 skyColor(vec3 d) {
  float h = max(d.y, 0.0), a = 1.0 / (1.0 + h * 5.0), mu = max(dot(d, uSunDir), 0.0);
  vec3 col = mix(uSkyZenith, uSkyHorizon, a * a);
  float az = 0.5 + 0.5 * dot(d.xz, uSunDir.xz);
  mu *= mu; mu *= mu; mu *= mu;
  return col + uSkyGlow * a * a * a * (0.22 + 0.78 * az * az * az) + uSunColor * 0.05 * mu;
}
#else
vec3 skyColor(vec3 d) {
  float h = max(d.y, 0.0);
  vec2 dh = normalize(d.xz + vec2(1e-5));
  vec2 sh = normalize(uSunDir.xz + vec2(1e-5));
  float az = 0.5 + 0.5 * dot(dh, sh);
  float mu = max(dot(d, uSunDir), 0.0);
  vec3 col = mix(uSkyHorizon, uSkyZenith, 1.0 - exp(-h * 3.4));
  col += uSkyGlow * exp(-h * 5.5) * (0.22 + 0.78 * az * az * az);
  col += uSunColor * (0.03 * pow(mu, 8.0) + 0.1 * pow(mu, 64.0));
  // below the horizon: ground haze
  col = mix(col, uSkyHorizon * 0.55 + uSkyGlow * 0.1, sat(-d.y * 4.0));
  return col;
}
#endif

// ---- clouds (one field shared by the cloud layer, ground shadows and the radar) ------------
float cloudNoise(vec2 xz) {
  vec2 p = (xz + uCloudMove.xy) * 0.0105;
  float n = texture2D(uNoise, p).r;
  float m = texture2D(uNoise, p * 3.7 + vec2(0.31, 0.77)).g;
#ifdef LITE
  return n * 0.64 + m * 0.36;
#endif
  float w = texture2D(uNoise, p * 11.0 + vec2(0.11, 0.53)).b;
  return n * 0.58 + m * 0.3 + w * 0.12;
}

// Spiral cloud shield of a tropical cyclone: x = cover, y = rain band strength.
vec2 cycloneField(vec2 xz) {
  if (uCyc.w <= 0.0) return vec2(0.0);
  vec2 dc = xz - uCyc.xy;
  float r = length(dc);
  float rn = r / uCyc.z;
  if (rn > 2.0) return vec2(0.0);
  float a = atan(dc.y, dc.x) * uCyc2.z;
  float spiral = 0.5 + 0.5 * sin(2.0 * a + 6.5 * log(max(rn, 0.03)) + uCyc2.y);
  float bands = smoothstep(0.3, 0.85, spiral);
  float shield = 1.0 - smoothstep(0.2, 0.7, rn);
  float outer = 1.0 - smoothstep(0.85, 2.0, rn);
  float eye = smoothstep(uCyc2.x * 0.8, uCyc2.x * 1.45, r);
  float wall = exp(-pow((r - uCyc2.x * 1.7) / (uCyc2.x * 0.8), 2.0));
  float cover = uCyc.w * eye * max(shield, bands * outer);
  float rain = uCyc.w * eye * max(wall, bands * outer * (0.35 + 0.65 * shield));
  return vec2(cover, rain);
}

float cloudCoverAt(vec2 xz) {
  float c = uCloud.x;
#ifdef STORMY
  if (uStorm.w > 0.0) {
    float ds = length(xz - uStorm.xy);
    c = max(c, min(1.0, uStorm.w) * (1.0 - smoothstep(uStorm.z * 0.5, uStorm.z * 1.05, ds)));
  }
  if (uCyc.w > 0.0) {
    // inside a cyclone its own bands decide where the clouds are
    float own = uCyc.w * (1.0 - smoothstep(1.3, 2.0, length(xz - uCyc.xy) / uCyc.z));
    c = max(mix(c, min(c, 0.3), own), cycloneField(xz).x);
  }
#endif
  return c;
}

float cloudDensity(vec2 xz) {
  float c = cloudCoverAt(xz);
  if (c <= 0.002) return 0.0;
  float n = cloudNoise(xz);
  float th = mix(0.86, 0.14, c);
  return smoothstep(th, th + 0.22, n) * min(1.0, c * 6.0);
}

float cloudShadow(vec3 P) {
  if (P.y > uCloud.y) return 1.0;
  float ly = max(uLightDir.y, 0.14);
  vec2 q = P.xz + uLightDir.xz * ((uCloud.y - P.y) / ly);
  return 1.0 - 0.82 * cloudDensity(q);
}

// ---- fog and aerial perspective --------------------------------------------------------------
vec4 fogAt(vec3 P) {              // rgb = colour of the air in between, a = how much of it
  vec3 dv = P - cameraPosition;
  float dist = length(dv);
  vec3 d = dv / max(dist, 1e-4);
  float b = uFog.y;
  float y0 = max(cameraPosition.y, 0.0), y1 = max(P.y, 0.0);
  float dy = abs(y1 - y0);
  float k = dy > 0.002 ? exp(-b * min(y0, y1)) * (1.0 - exp(-b * dy)) / (b * dy) : exp(-b * y0);
  float f = 1.0 - exp(-dist * uFog.x * k);
  vec3 fc = skyColor(normalize(vec3(d.x, max(d.y, 0.0) * 0.35 + 0.012, d.z)));
  fc = mix(fc, uFogTint.rgb, uFogTint.a);
  float mu = max(dot(d, uSunDir), 0.0);
  mu *= mu; mu *= mu;
  fc += uSunColor * uFog.z * mu * mu;
  fc += vec3(0.75, 0.8, 1.0) * uFog.w;
  return vec4(fc, f);
}
vec3 applyFog(vec3 col, vec3 P) {
  vec4 f = fogAt(P);
  return mix(col, f.rgb, f.a);
}

float curveDrop(vec2 xz) {
  vec2 d = xz - cameraPosition.xz;
  return dot(d, d) * uCurv;
}

// ---- water level ---------------------------------------------------------------------------
// Sea surface elevation in metres at a point whose signed coast distance is \`coast\` km
// (positive inland): mean sea level + storm surge + tsunami.
float seaSurfaceM(float coast) {
  float off = -coast;
  float lvl = uSea.x;
  lvl += uSea.y * (coast > 0.0 ? exp(-coast / uSea.z) : 1.0 / (1.0 + off * 0.05));
  if (uTsu.w > 0.0) {
    float behind = off - uTsu.x;
    float crest = smoothstep(-0.12, 0.3, behind);
    float tail = 0.5 + 0.5 * exp(-max(behind, 0.0) / 10.0);
    float inland = coast > 0.0 ? exp(-coast / 5.0) : 1.0;
    lvl += uTsu.y * crest * tail * inland;
    lvl -= uTsu.z * min(uTsu.y * 0.4, 3.0) * (1.0 - crest) * exp(-max(off, 0.0) / 5.0);
  }
  return lvl;
}

// Depth of water standing over the terrain, metres (<= 0: dry).
// x = depth, y = how silty the water is (0 sea .. 1 flood).
vec2 waterDepth(float elevM, float coast, float hand, float river, float floodM) {
  float sea = seaSurfaceM(coast) - elevM;
  float plain = floodM * 1.7 - hand;
  float chan = river * 9.0 - 3.6;
  float inl = max(plain, chan);
  float d = max(sea, inl);
  float silt = inl > sea ? (plain > chan ? 1.0 : 0.42) : (coast > 0.02 ? 0.8 : 0.0);
  return vec2(d, silt);
}

// Height of the terrain mesh (km), usable in vertex shaders.
float meshHeight(vec2 xz) {
  vec2 uv = clamp((xz + uPatch.x) * uPatch.y, 0.0, 1.0);
  return texture2D(uMeshH, (uv * (uMeshCfg.y - 1.0) + 0.5) / uMeshCfg.y).r + uMeshCfg.x;
}

// ---- cast shadows of buildings and trees around the view -----------------------------------
float castShadow(vec3 P) {
  if (uShadowCfg.x <= 0.0) return 1.0;
  vec4 s = uShadowMat * vec4(P, 1.0);
  vec3 q = s.xyz * 0.5 + 0.5;
  vec2 e = abs(s.xy);
  float edge = 1.0 - smoothstep(0.86, 0.98, max(e.x, e.y));
  if (edge <= 0.0 || q.z >= 1.0) return 1.0;
  float z = q.z - uShadowCfg.z, t = uShadowCfg.y;
  vec2 st = q.xy / t - 0.5;
  vec2 f = fract(st);
  vec2 b = (floor(st) + 0.5) * t;
#ifdef LITE
  float lit = step(z, texture2D(uShadowTex, q.xy).r);
#else
  float a00 = step(z, texture2D(uShadowTex, b).r), a10 = step(z, texture2D(uShadowTex, b + vec2(t, 0.0)).r);
  float a01 = step(z, texture2D(uShadowTex, b + vec2(0.0, t)).r), a11 = step(z, texture2D(uShadowTex, b + vec2(t, t)).r);
  float lit = mix(mix(a00, a10, f.x), mix(a01, a11, f.x), f.y);
#endif
  return 1.0 - (1.0 - lit) * edge * uShadowCfg.x;
}

vec2 fieldUv(vec2 uv) {
  return (clamp(uv, 0.0, 1.0) * ${(FIELD_N - 1).toFixed(1)} + 0.5) / ${FIELD_N.toFixed(1)};
}
`;

/** ACES filmic tone mapping (Stephen Hill's fit), as used by the final composite. */
export const ACES = /* glsl */ `
vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 acesFilmic(vec3 color) {
  const mat3 ACESInputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777));
  const mat3 ACESOutputMat = mat3(
    vec3(1.60475, -0.10208, -0.00327),
    vec3(-0.53108, 1.10813, -0.07276),
    vec3(-0.07367, -0.00605, 1.07602));
  color = ACESInputMat * color;
  color = RRTAndODTFit(color);
  color = ACESOutputMat * color;
  return clamp(color, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
`;
