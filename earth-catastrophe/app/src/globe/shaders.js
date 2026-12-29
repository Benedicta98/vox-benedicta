// GLSL of the globe view (WebGL 2 / GLSL ES 3.00, used through THREE.RawShaderMaterial).
//
// The planet is not a mesh: a full-screen pass intersects the view ray with the exact unit
// sphere, so there is no tessellation error, no z-fighting and no depth buffer. Everything
// drawn on top (lines, markers, event discs) tests against the same sphere analytically.

const HEAD = `precision highp float;
precision highp int;
precision highp sampler2D;
`;

export const FULLSCREEN_VS = `${HEAD}
in vec3 position;
out vec2 vNdc;
void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const BLIT_FS = `${HEAD}
in vec2 vNdc;
uniform sampler2D uTex;
out vec4 oColor;
void main() { oColor = vec4(texture(uTex, vNdc * 0.5 + 0.5).rgb, 1.0); }
`;

/** True (1) when the segment camera → p is not blocked by the sphere. */
const VISIBLE = `
float globeVisible(vec3 p, vec3 o) {
  vec3 d = p - o;
  float L = length(d);
  float tca = -dot(o, d) / L;
  return (tca >= L * 0.99999 || dot(o, o) - tca * tca >= 1.0) ? 1.0 : 0.0;
}
`;

/** relief_4096x2048.png (16-bit elevation in R,G + land mask) → slopes, land mask, coded height. */
export const RELIEF_BAKE_FS = `${HEAD}
in vec2 vNdc;
uniform sampler2D uRaw;
uniform vec2 uSize;
out vec4 oColor;
vec2 rd(ivec2 p) {
  ivec2 s = ivec2(uSize);
  p.x = (p.x + s.x) % s.x;
  p.y = clamp(p.y, 0, s.y - 1);
  vec4 t = texelFetch(uRaw, p, 0) * 255.0;
  return vec2(floor(t.r + 0.5) * 256.0 + floor(t.g + 0.5) - 11000.0, t.b / 255.0);
}
void main() {
  // row 0 of every data texture is the north edge
  vec2 uv = vNdc * 0.5 + 0.5;
  ivec2 p = ivec2(floor(uv * uSize));
  vec2 c = rd(p);
  float lat = (0.5 - uv.y) * 3.14159265;
  float dy = 20015087.0 / uSize.y, dx = 40030174.0 / uSize.x * max(cos(lat), 0.05);
  float e = rd(p + ivec2(1, 0)).x, w = rd(p - ivec2(1, 0)).x;
  float n = rd(p - ivec2(0, 1)).x, s = rd(p + ivec2(0, 1)).x;
  vec2 slope = vec2(e - w, n - s) / (2.0 * vec2(dx, dy));
  float h = c.x >= 0.0 ? 0.5 + 0.5 * sqrt(min(c.x / 9000.0, 1.0)) : 0.5 - 0.5 * sqrt(min(-c.x / 11000.0, 1.0));
  oColor = vec4(clamp(slope * 2.5 + 0.5, 0.0, 1.0), c.y, h);
}
`;

/** Equirectangular cloud density from the precipitation field. */
export const CLOUD_BAKE_FS = `${HEAD}
in vec2 vNdc;
uniform sampler2D uAir;
uniform float uDrift;
out vec4 oColor;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  float lon = uv.x * 6.2831853, lat = (0.5 - uv.y) * 3.14159265;
  vec3 p = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  float a = uDrift * (0.6 + 0.4 * cos(3.0 * lat));
  p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
  vec3 q = p * 5.0;
  float warp = noise(q * 0.8 + 7.0);
  q += warp * 0.9;
  float f = noise(q) * 0.45 + noise(q * 2.1) * 0.27 + noise(q * 4.3) * 0.16 + noise(q * 9.0) * 0.08 + noise(q * 19.0) * 0.04;
  float rain = texture(uAir, uv).a;              // 0..1, see DataTextures.air
  float cover = smoothstep(0.02, 0.75, rain);
  float d = smoothstep(0.72 - 0.5 * cover, 1.0 - 0.45 * cover, f + 0.12 * cover) * smoothstep(0.0, 0.08, rain);
  oColor = vec4(d, d, d, 1.0);
}
`;

export const GLOBE_FS = `${HEAD}
in vec2 vNdc;
uniform vec3 uRight, uUp, uFwd;       // camera basis; right and up scaled by the half-extent of the view
uniform vec3 uO, uOT;                 // camera position; camera position relative to the look-at point
uniform vec3 uT, uE, uN;              // look-at point and its east / north directions
uniform float uC;                     // |uO|² - 1
uniform vec2 uSC;                     // sin, cos of the look-at latitude
uniform vec2 uUv0;                    // texture coordinates of the look-at point
uniform float uPx;                    // angular size of a pixel
uniform float uAltKm;
uniform vec3 uSun;
uniform float uSunLatSin;
uniform float uAvg;                   // 0 = instantaneous sunlight, 1 = daily mean (time running very fast)
uniform float uSunlight;              // globals.sunlight
uniform float uGmst;
uniform float uMap;                   // 0 imagery … 1 dark chart
uniform float uHasDay, uHasNight;
uniform sampler2D uDay, uNight, uRelief, uSurf, uAir, uField, uIds, uPal, uCloud, uNoise;
uniform vec2 uDaySize, uFieldSize, uIdSize;
uniform float uFieldOn, uPalOn, uCloudOn, uAtmoOn, uLightsInMap;
uniform vec4 uAurora;                 // boundary latitude (deg), strength, geomagnetic pole direction in xy→(lat,lon) rad
uniform float uTime, uSel;
out vec4 oColor;

const float PI = 3.14159265;

vec4 cubic(sampler2D tex, vec2 uv, vec2 size) {
  vec2 st = uv * size - 0.5, i = floor(st), f = st - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / size, h1 = (i + 1.5 + w3 / g1) / size;
  return g0.y * (g0.x * textureLod(tex, h0, 0.0) + g1.x * textureLod(tex, vec2(h1.x, h0.y), 0.0))
       + g1.y * (g0.x * textureLod(tex, vec2(h0.x, h1.y), 0.0) + g1.x * textureLod(tex, h1, 0.0));
}
vec4 smoothTex(sampler2D tex, vec2 uv, vec2 size) { return cubic(tex, uv, size); }

vec3 sky(vec3 d, float b, float h) {
  vec3 col = vec3(0.0);
  // stars: fixed on the celestial sphere (the Earth-fixed frame turns with sidereal time)
  float cg = cos(uGmst), sg = sin(uGmst);
  vec3 s = vec3(cg * d.x + sg * d.z, d.y, -sg * d.x + cg * d.z);
  for (int k = 0; k < 2; k++) {
    float sc = k == 0 ? 38.0 : 85.0;
    vec3 id = floor(s * sc);
    vec3 r = fract(sin(vec3(dot(id, vec3(127.1, 311.7, 74.7)), dot(id, vec3(269.5, 183.3, 246.1)), dot(id, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    if (r.x > 0.86) {
      vec3 sp = normalize(id + 0.3 + 0.4 * r.zxy);
      float a = length(s - sp);
      float w = max(uPx * 0.9, 0.0006);
      float m = pow(r.y, 6.0) * 1.1 + 0.10;
      col += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.7), r.z) * m * exp(-a * a / (w * w)) * (k == 0 ? 1.0 : 0.55);
    }
  }
  if (uAtmoOn > 0.5) {
    float hc = b < 0.0 ? max(h, 0.0) : max(length(uO) - 1.0, 0.0);
    float H = mix(0.0022, 0.016, smoothstep(50.0, 6000.0, uAltKm));
    vec3 q = b < 0.0 ? normalize(uO - b * d) : normalize(uO);
    float sl = mix(smoothstep(-0.22, 0.4, dot(q, uSun)), 0.55, uAvg);
    float dens = exp(-hc / H), wide = exp(-hc / (H * 3.6));
    vec3 blue = mix(vec3(1.0, 0.5, 0.25), vec3(0.32, 0.6, 1.0), smoothstep(-0.18, 0.18, dot(q, uSun) + uAvg));
    col = mix(col, vec3(0.0), clamp(dens * sl, 0.0, 0.9));
    col += blue * (dens * 0.52 + wide * 0.13) * (0.05 + sl) * uSunlight;
  }
  if (uAurora.y > 0.0) {
    vec3 q = normalize(uO - min(b, 0.0) * d);
    vec3 m = vec3(cos(uAurora.z) * cos(uAurora.w), sin(uAurora.z), -cos(uAurora.z) * sin(uAurora.w));
    float ml = abs(asin(clamp(dot(q, m), -1.0, 1.0))) / PI * 180.0;
    float band = exp(-pow((ml - uAurora.x - 3.0) / 5.0, 2.0)) * smoothstep(0.1, -0.15, dot(q, uSun));
    col += vec3(0.15, 0.9, 0.45) * band * uAurora.y * exp(-max(h, 0.0) / 0.02) * 0.8;
  }
  float sd = max(dot(d, uSun), 0.0);
  col += vec3(1.0, 0.93, 0.8) * (smoothstep(0.99996, 0.999985, sd) + 0.35 * pow(sd, 1800.0) + 0.05 * pow(sd, 90.0));
  return col;
}

// Ground point of the ray: lat/lon texture coordinates with seam-free gradients. Uses derivatives, so it
// must run for every pixel; the expensive shading below then runs only where the planet is.
struct Hit { vec3 q; vec2 uv, gx, gy; float cl, sl; };
Hit hitGlobe(vec3 d, float b, float disc) {
  float t = uC / (-b + sqrt(max(disc, 0.0)));
  vec3 q = uOT + t * d;                             // hit point relative to the look-at point (small near the ground)
  float e = dot(q, uE), n = dot(q, uN), u = dot(q, uT) + 1.0;
  float a = u * uSC.y - n * uSC.x;
  float cl = length(vec2(e, a)), sl = u * uSC.x + n * uSC.y;
  float dLon = atan(e, a);
  float dLat = atan(sl * uSC.y - cl * uSC.x, cl * uSC.y + sl * uSC.x);
  vec2 uv = uUv0 + vec2(dLon / (2.0 * PI), -dLat / PI);
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  gx.x -= floor(gx.x + 0.5); gy.x -= floor(gy.x + 0.5);   // no seam opposite the look-at meridian
  gx = clamp(gx, -0.05, 0.05); gy = clamp(gy, -0.05, 0.05);
  return Hit(q, uv, gx, gy, cl, sl);
}

vec3 globe(vec3 d, Hit H) {
  vec3 q = H.q;
  vec2 uv = H.uv, gx = H.gx, gy = H.gy;
  float cl = H.cl, sl = H.sl;
  float foot = max(length(gx * uDaySize), length(gy * uDaySize));   // imagery texels per pixel

  vec3 p = normalize(uT + q);
  float cosl = max(cl, 1e-3);
  vec3 E = vec3(p.z, 0.0, -p.x) / cosl;             // east
  vec3 N = cross(p, E);

  vec4 rel = foot < 0.5 ? cubic(uRelief, uv, uDaySize) : textureGrad(uRelief, uv, gx, gy);
  vec2 slope = (rel.rg - 0.5) / 2.5;
  float land = smoothstep(0.35, 0.65, rel.b);
  float hgt = rel.a * 2.0 - 1.0;                    // sqrt-coded: >0 land height, <0 depth
  float mu = dot(p, uSun);
  float cosView = max(dot(p, -d), 0.0);

  // sunlight: instantaneous, or the daily mean of the season when days fly by
  vec2 sunLocal = vec2(dot(uSun, E), dot(uSun, N));
  float bump = -dot(slope, sunLocal) * 5.0;
  float dayl = smoothstep(-0.10, 0.18, mu + bump * smoothstep(-0.05, 0.2, mu) * 0.6);
  float sunI = max(mu, 0.0) * 0.75 + 0.25;
  if (uAvg > 0.0) {
    float sd = uSunLatSin, cd = sqrt(1.0 - sd * sd);
    float h0 = acos(clamp(-sl * sd / (cosl * cd), -1.0, 1.0));
    float Q = (h0 * sl * sd + cosl * cd * sin(h0)) / PI;
    dayl = mix(dayl, smoothstep(-0.02, 0.22, Q), uAvg);
    sunI = mix(sunI, 0.45 + Q * 1.2, uAvg);
  }
  float relK = mix(10.0, 9.0, smoothstep(0.6, 3.0, foot));
  vec3 nl = normalize(vec3(-slope * relK * mix(0.45, 1.0, land), 1.0));
  float shade = clamp(dot(nl, normalize(vec3(-0.55, 0.6, 1.0))) / 0.776, 0.35, 1.45);

  // small-scale texture noise; the imagery has ~10 km pixels, this only hides the magnification
  vec2 nuv = uv * vec2(2.0, 1.0);
  vec2 ngx = gx * vec2(2.0, 1.0), ngy = gy * vec2(2.0, 1.0);
  float nA = textureGrad(uNoise, nuv * 24.0, ngx * 24.0, ngy * 24.0).r;
  float nB = foot < 0.5 ? textureGrad(uNoise, nuv * 160.0, ngx * 160.0, ngy * 160.0).g : 0.5;
  float nC = foot < 0.12 ? textureGrad(uNoise, nuv * 900.0, ngx * 900.0, ngy * 900.0).g : 0.5;
  float detail = 1.0 + (nC - 0.5) * 0.45 * smoothstep(0.12, 0.03, foot) + (nB - 0.5) * 0.30 * smoothstep(0.5, 0.12, foot) + (nA - 0.5) * 0.12 * smoothstep(1.2, 0.3, foot);

  vec4 surf = textureLod(uSurf, uv, 0.0);           // snow, burned, flood, fire
  vec4 air = textureLod(uAir, uv, 0.0);             // smoke, ash, power service, rain
  float fireV = smoothstep(nA * 0.7, nA * 0.7 + 0.3, surf.a * 1.4) * step(0.004, surf.a);
  float floodV = land * smoothstep(nA * 0.8 - 0.1, nA * 0.8 + 0.25, surf.b) * step(0.004, surf.b);
  vec3 col = vec3(0.0);

  if (uMap < 0.999) {
    vec3 img = uHasDay > 0.5 ? (foot < 0.5 ? cubic(uDay, uv, uDaySize) : textureGrad(uDay, uv, gx, gy)).rgb
                             : mix(vec3(0.25, 0.33, 0.18), vec3(0.6, 0.55, 0.48), max(hgt, 0.0));
    vec3 lin = pow(img, vec3(2.1)) * 1.15;
    lin = mix(vec3(dot(lin, vec3(0.3, 0.6, 0.1))), lin, mix(0.72, 0.92, smoothstep(0.1, 1.5, foot)));
    vec3 sea = mix(vec3(0.020, 0.088, 0.140), vec3(0.008, 0.034, 0.088), smoothstep(0.04, 0.7, -hgt));
    sea *= mix(1.0, shade, 0.75);
    lin = mix(sea, lin * shade * detail, land);
    float burn = smoothstep(nA * 0.6, nA * 0.6 + 0.3, surf.g) * step(0.004, surf.g) * land;
    lin = mix(lin, vec3(0.035, 0.022, 0.016), burn * 0.8);
    float snowV = smoothstep(nA * 0.6, nA * 0.6 + 0.35, surf.r) * step(0.01, surf.r) * land;
    lin = mix(lin, vec3(0.78, 0.83, 0.9) * shade, snowV * 0.88);
    lin = mix(lin, vec3(0.055, 0.11, 0.15), floodV * 0.9);
    // sunlight
    vec3 sunCol = mix(vec3(1.0, 0.55, 0.28), vec3(1.0, 0.97, 0.92), smoothstep(-0.02, 0.35, mu + uAvg));
    vec3 lit = lin * sunCol * dayl * sunI * 1.45 * uSunlight;
    // sun glint on water
    vec3 hv = normalize(uSun - d);
    float gl = pow(max(dot(p, hv), 0.0), 700.0) * (1.0 - land) * dayl * (1.0 - uAvg) * (0.6 + 0.8 * nA);
    lit += vec3(1.0, 0.86, 0.66) * gl * 0.08 * uSunlight;
    // night side: moonlit ground and city lights, dimmed where cities have no power
    vec3 nightC = vec3(0.0);
    if (dayl < 0.995) {
      vec3 ni = uHasNight > 0.5 ? (foot < 0.5 ? cubic(uNight, uv, uDaySize) : textureGrad(uNight, uv, gx, gy)).rgb : vec3(0.0);
      float lights = smoothstep(0.05, 0.75, max(0.0, min(ni.r, ni.g) - ni.b * 0.25));
      float pw = air.b;
      vec3 lc = mix(vec3(1.0, 0.52, 0.16), vec3(1.0, 0.84, 0.58), lights);
      nightC = lin * vec3(0.10, 0.16, 0.30) * 0.13 + vec3(0.0004, 0.0009, 0.0022);
      // magnified: break the smeared 10 km pixels up into points of light, keeping their mean level
      float mg = smoothstep(0.6, 0.12, foot);
      float grain = mix(nB, nC, smoothstep(0.12, 0.05, foot));
      lights *= mix(1.0, 0.30 + 0.75 * smoothstep(0.80 - 0.42 * lights, 0.95 - 0.25 * lights, grain * 1.15), mg);
      nightC += lc * lights * lights * mix(2.4, 1.1, mg) * smoothstep(0.02, 1.0, pw) * mix(0.8, 1.15, nB);
    }
    vec3 c = lit + nightC * (1.0 - dayl);
    // clouds with a soft shadow
    if (uCloudOn > 0.0) {
      float cd = textureGrad(uCloud, uv, gx, gy).r;
      cd *= mix(0.75 + 0.5 * nA, 1.0, smoothstep(1.0, 3.0, foot));
      cd = clamp(cd, 0.0, 1.0) * uCloudOn;
      vec3 cc = mix(vec3(0.003, 0.0045, 0.008), sunCol * sunI * 1.0 * uSunlight, dayl);
      c = mix(c * (1.0 - 0.25 * cd), cc, cd * 0.86);
    }
    // airborne smoke and volcanic ash
    float haze = clamp(air.r * 0.8, 0.0, 0.8), ashV = clamp(air.g * 1.1, 0.0, 0.9);
    c = mix(c, vec3(0.30, 0.24, 0.18) * (dayl * sunI + 0.02), haze * (0.6 + 0.4 * nA));
    c = mix(c, vec3(0.17, 0.16, 0.17) * (dayl * sunI + 0.02), ashV * (0.65 + 0.35 * nA));
    c += vec3(1.0, 0.30, 0.05) * fireV * (0.45 + 0.9 * (1.0 - dayl));
    c = 1.0 - exp(-c * 1.35);
    col = pow(c, vec3(1.0 / 2.2));
  }
  if (uMap > 0.001) {
    vec3 oc = mix(vec3(0.058, 0.110, 0.180), vec3(0.028, 0.056, 0.100), smoothstep(0.0, 0.8, -hgt));
    oc *= mix(1.0, shade, 0.6);
    vec3 ld = mix(vec3(0.125, 0.170, 0.240), vec3(0.255, 0.300, 0.370), smoothstep(0.0, 0.75, hgt)) * mix(1.0, shade, 0.85) * detail;
    vec3 m = mix(oc, ld, land);
    float bright = mix(0.70, 1.0, dayl);
    m *= bright;
    if (uPalOn > 0.0) {
      // country fills: four nearest-neighbour taps give smooth outlines at any zoom
      vec2 hp = max(vec2(0.5) / uIdSize, 0.30 * (abs(gx) + abs(gy)));
      vec2 st = uv * uIdSize - 0.5, f = fract(st), base = (floor(st) + 0.5) / uIdSize;
      bool mag = foot < 1.0;
      vec2 c0 = mag ? base : uv - hp, c1 = mag ? base + 1.0 / uIdSize : uv + hp;
      vec2 w = mag ? smoothstep(0.0, 1.0, f) : vec2(0.5);
      vec4 fill = vec4(0.0), ext = vec4(0.0);
      for (int k = 0; k < 4; k++) {
        vec2 o = vec2(float(k & 1), float(k >> 1));
        float wt = mix(1.0 - w.x, w.x, o.x) * mix(1.0 - w.y, w.y, o.y);
        int id = int(textureLod(uIds, mix(c0, c1, o), 0.0).r * 255.0 + 0.5);
        vec4 pc = texelFetch(uPal, ivec2(id, 0), 0);
        fill += vec4(pc.rgb * pc.a, pc.a) * wt;
        ext += texelFetch(uPal, ivec2(id, 1), 0) * wt;
      }
      m = m * (1.0 - fill.a * uPalOn) + fill.rgb * mix(1.0, shade, 0.45) * bright * uPalOn;
      // public-health measures: diagonal hatch, constant spacing on screen
      if (ext.r > 0.02) {
        float hs = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0) - 0.5) * 2.0;
        m = mix(m, vec3(0.92, 0.96, 1.0), smoothstep(0.62, 0.8, hs) * 0.42 * ext.r);
      }
    }
    if (uFieldOn > 0.0) {
      vec4 fv = cubic(uField, uv, uFieldSize) * uFieldOn;
      m = m * (1.0 - fv.a) + fv.rgb * mix(1.0, shade, 0.4 * land) * mix(0.86, 1.0, dayl);
    }
    if (uLightsInMap > 0.0 && uHasNight > 0.5) {
      vec3 ni = textureGrad(uNight, uv, gx, gy).rgb;
      float lights = smoothstep(0.08, 0.7, max(0.0, min(ni.r, ni.g) - ni.b * 0.25));
      m += vec3(1.0, 0.78, 0.42) * lights * smoothstep(0.02, 1.0, air.b) * uLightsInMap;
    }
    col = mix(col, m, uMap);
  }
  // selected country (works in every layer): amber veil and outline
  if (uSel > 0.5) {
    vec2 hp = max(vec2(0.6) / uIdSize, 0.9 * (abs(gx) + abs(gy)));
    float s = 0.0;
    for (int k = 0; k < 4; k++) {
      vec2 o = vec2(float(k & 1), float(k >> 1)) * 2.0 - 1.0;
      int id = int(textureLod(uIds, uv + hp * o, 0.0).r * 255.0 + 0.5);
      s += texelFetch(uPal, ivec2(id, 1), 0).g * 0.25;
    }
    if (s > 0.0) col = mix(col, vec3(1.0, 0.706, 0.33), s > 0.99 ? 0.10 : 0.75);
  }
  if (uAurora.y > 0.0) {
    vec3 m = vec3(cos(uAurora.z) * cos(uAurora.w), sin(uAurora.z), -cos(uAurora.z) * sin(uAurora.w));
    float ml = abs(asin(clamp(dot(p, m), -1.0, 1.0))) / PI * 180.0;
    float lonm = atan(dot(p, cross(m, vec3(0.0, 1.0, 0.0))), dot(p, vec3(0.0, 1.0, 0.0) - m * m.y));
    float curl = textureLod(uNoise, vec2(lonm * 0.9, ml * 0.012 + uTime * 0.004), 0.0).r;
    float ray = 0.55 + 0.9 * textureLod(uNoise, vec2(lonm * 6.0 + curl * 0.3, uTime * 0.01), 0.0).g;
    float x = (ml - uAurora.x - 2.0 - 5.0 * (curl - 0.5) * 2.0) / 4.0;
    float band = exp(-x * x) * ray * smoothstep(0.12, -0.12, mu) * uAurora.y;
    col += mix(vec3(0.12, 0.95, 0.5), vec3(0.75, 0.2, 0.7), smoothstep(0.2, -1.2, x)) * band * 0.65;
  }
  if (uAtmoOn > 0.5) {
    float rim = pow(1.0 - cosView, 3.2);
    float al = mix(smoothstep(-0.18, 0.35, mu), 0.7, uAvg);
    vec3 ac = mix(vec3(0.85, 0.42, 0.25), vec3(0.36, 0.62, 1.0), smoothstep(-0.12, 0.2, mu + uAvg));
    float k = rim * (0.04 + 0.62 * al) * mix(1.0, 0.75, uMap) * uSunlight;
    col = mix(col, ac * mix(0.85, 1.0, al), clamp(k, 0.0, 0.85));
  }
  return col;
}

void main() {
  vec3 d = normalize(uFwd + vNdc.x * uRight + vNdc.y * uUp);
  float b = dot(uO, d);
  float disc = b * b - uC;
  float h = -disc / (1.0 + sqrt(max(0.0, 1.0 - disc)));   // height of the closest approach over the surface
  float px = max(-b, 1e-4) * uPx;
  float cov = b < 0.0 ? clamp(0.5 - h / px, 0.0, 1.0) : 0.0;
  Hit H = hitGlobe(d, min(b, -1e-6), disc);
  vec3 g = cov > 0.0 ? globe(d, H) : vec3(0.0);
  vec3 c = cov > 0.999 ? g : mix(sky(d, b, h), g, cov);
  // ordered dither against banding in the dark gradients
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  oColor = vec4(c, 1.0);
}
`;

const SCREEN = `
uniform mat4 uVP;
uniform vec3 uO;
uniform vec2 uView;     // drawing-buffer size, px
uniform float uDpr;
`;

/** Constant-width polylines. Per-segment attributes; STYLED adds colour, width and dashes. */
export const LINE_VS = `${HEAD}
${SCREEN}
in vec3 position;       // x: 0 start / 1 end, y: -1 / +1 side
in vec3 aA, aB;
#ifdef STYLED
in vec4 aColor;
in vec4 aMisc;          // width px, dash coordinate at start and end, flow speed
out vec4 vColor;
out vec3 vDash;
#endif
uniform float uWidth;
out vec3 vP;
out float vSide;
out float vHalf;
void main() {
  vec4 a = uVP * vec4(aA, 1.0), b = uVP * vec4(aB, 1.0);
  float w = uWidth;
#ifdef STYLED
  w = aMisc.x;
  vColor = aColor;
  vDash = vec3(mix(aMisc.y, aMisc.z, position.x), aMisc.w, abs(aMisc.z - aMisc.y));
#endif
  w *= uDpr;
  vP = mix(aA, aB, position.x);
  vSide = position.y;
  vHalf = w * 0.5 + 0.8;
  if (a.w < 1e-5 || b.w < 1e-5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 pa = a.xy / a.w * uView, pb = b.xy / b.w * uView;
  vec2 dir = pb - pa;
  float len = length(dir);
  dir = len > 1e-4 ? dir / len : vec2(1.0, 0.0);
  vec2 off = vec2(-dir.y, dir.x) * position.y * vHalf * 2.0;
  off += dir * (position.x * 2.0 - 1.0) * w * 0.35;     // small overlap closes the joints
  vec4 c = position.x < 0.5 ? a : b;
  gl_Position = vec4((c.xy / c.w * uView + off) / uView, 0.0, 1.0);
}
`;

export const LINE_FS = `${HEAD}
uniform vec3 uO;
uniform vec4 uColor;
uniform float uTime;
in vec3 vP;
in float vSide;
in float vHalf;
#ifdef STYLED
in vec4 vColor;
in vec3 vDash;
#endif
out vec4 oColor;
${VISIBLE}
void main() {
  float a = clamp(vHalf - abs(vSide) * vHalf, 0.0, 1.0);
  vec4 c = uColor;
#ifdef STYLED
  c = vColor;
  if (vDash.z > 0.0) a *= smoothstep(0.62, 0.52, abs(fract(vDash.x - uTime * vDash.y) - 0.5) * 2.0);
#endif
  a *= c.a * globeVisible(vP, uO);
  if (a < 0.004) discard;
  oColor = vec4(c.rgb * a, a);
}
`;

export const POINT_VS = `${HEAD}
${SCREEN}
in vec3 position;
in vec4 aColor;
in vec3 aInfo;          // size px, shape, altitude (km) below which the point appears
uniform float uAltKm;
uniform float uScale;
out vec4 vColor;
flat out float vShape;
out float vSize;
${VISIBLE}
void main() {
  gl_Position = uVP * vec4(position, 1.0);
  float vis = smoothstep(aInfo.z, aInfo.z * 0.75, uAltKm) * globeVisible(position, uO);
  vColor = aColor;
  vColor.a *= vis;
  vShape = aInfo.y;
  vSize = (aInfo.x * uScale + 2.0) * uDpr;
  gl_PointSize = vSize;
  if (vColor.a < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const POINT_FS = `${HEAD}
in vec4 vColor;
flat in float vShape;
in float vSize;
out vec4 oColor;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * vSize;          // px, y down
  float r = vSize * 0.5 - 1.0, d;
  if (vShape < 0.5) d = length(p) - r;                                            // disc
  else if (vShape < 1.5) d = max(abs(p.x), abs(p.y)) - r * 0.8;                   // square
  else if (vShape < 2.5) d = max(abs(p.x) * 0.866 - (p.y + r * 0.2) * 0.5, p.y + r * 0.2 - r * 0.25) - r * 0.45;  // triangle, apex up
  else if (vShape < 3.5) d = (abs(p.x) + abs(p.y)) * 0.7071 - r * 0.72;           // diamond
  else d = abs(length(p) - r * 0.72) - max(r * 0.22, 0.7);                        // ring
  float a = clamp(0.5 - d, 0.0, 1.0);
  float edge = vShape > 3.5 ? 0.0 : clamp(d + 1.2, 0.0, 1.0);
  vec3 c = mix(vColor.rgb, vec3(0.02, 0.04, 0.07), edge * 0.75);
  a *= vColor.a;
  if (a < 0.01) discard;
  oColor = vec4(c * a, a);
}
`;

/** Discs lying on the sphere at their true radius: event footprints, reticle, urban areas. */
export const CAP_VS = `${HEAD}
${SCREEN}
in vec3 position;       // x: 0..1 of the rim, y: angle
in vec3 aCenter;
in vec4 aColor;
in vec4 aA;             // angular radius, style, severity, phase
in vec4 aB;             // spin / heading, minimum radius px, seed, extra
uniform float uPxAng;   // angular size of a device pixel
out vec2 vQ;            // position in units of the radius, x east, y north
out vec3 vP;
flat out vec4 vA;
flat out vec4 vB;
flat out vec4 vC;
flat out float vRpx;
flat out float vTrue;
const float OUT = 1.3;
void main() {
  vec3 c = aCenter;
  vec3 e = abs(c.y) > 0.99999 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(c.z, 0.0, -c.x));
  vec3 n = cross(c, e);
  float pxr = length(uO - c) * uPxAng;
  float r = max(aA.x, aB.y * uDpr * pxr);
  vTrue = aA.x / r;
  vRpx = r / pxr;
  float a = min(position.x * OUT * r, 3.1);
  vQ = vec2(cos(position.y), sin(position.y)) * position.x * OUT;
  vP = cos(a) * c + sin(a) * (e * cos(position.y) + n * sin(position.y));
  vA = aA; vB = aB; vC = aColor;
  gl_Position = uVP * vec4(vP, 1.0);
}
`;

export const CAP_FS = `${HEAD}
in vec2 vQ;
in vec3 vP;
flat in vec4 vA;
flat in vec4 vB;
flat in vec4 vC;
flat in float vRpx;
flat in float vTrue;
uniform vec3 uO;
uniform float uTime;
uniform float uDpr;
uniform sampler2D uRelief, uNoise;
out vec4 oColor;
${VISIBLE}
const float TAU = 6.2831853;
float line(float x, float w) { return clamp(w * 0.5 + 0.5 - abs(x) * vRpx / uDpr, 0.0, 1.0); }
void main() {
  float r = length(vQ), an = atan(vQ.y, vQ.x);
  if (r > 1.3) discard;
  int style = int(vA.y + 0.5);
  float sev = vA.z, ph = vA.w;               // phase: 0 forecast 1 onset 2 peak 3 decay 4 recovery 5 ended
  float t = uTime + vB.z * 7.0;
  vec3 col = vC.rgb;
  float inside = clamp((1.0 - r) * vRpx / uDpr, 0.0, 1.0);
  float a = 0.0;
  // rim: dashed while only forecast, dotted in recovery, otherwise solid
  float seg = max(12.0, floor(vRpx / uDpr * 0.45));
  float dash = ph < 0.5 ? smoothstep(0.45, 0.55, abs(fract(an / TAU * seg + t * 0.15) - 0.5) * 2.0)
             : ph > 3.5 ? smoothstep(0.72, 0.8, abs(fract(an / TAU * seg * 1.6) - 0.5) * 2.0) : 1.0;
  float live = ph < 0.5 ? 0.75 : ph < 2.5 ? 1.0 : ph < 3.5 ? 0.7 : 0.4;
  float rim = line(r - 1.0, ph > 1.5 && ph < 2.5 ? 2.4 : 1.6) * dash;
  float speed = 0.22 + 0.5 * sev;
  float wave = 0.0;
  if (ph > 0.5 && ph < 3.5) {
    float k = fract(t * speed * (ph > 2.5 ? 0.5 : 1.0));
    wave = line(r - 1.25 * k, 2.0) * (1.0 - k) * (0.4 + sev);
  }
  if (style == 1) {                                 // tropical cyclone: rain bands turning with the hemisphere
    float lr = log(max(r, 0.02));
    float sp = an * vB.x + lr * 1.7 + t * 0.5;
    float arms = pow(0.5 + 0.5 * cos(sp * 2.0), 1.6) * smoothstep(1.0, 0.25, r);
    float core = smoothstep(0.42, 0.10, r), eye = smoothstep(0.035, 0.075, r);
    a = (arms * 0.62 + core * 0.72) * eye;
    col = mix(vec3(0.93, 0.97, 1.0), vC.rgb, smoothstep(0.35, 0.95, r) * 0.7);
    a = max(a * inside, rim * 0.55);
  } else if (style == 2) {                          // tsunami: wave trains behind the front, open water only
    vec2 uv = vec2(atan(-vP.z, vP.x) / TAU + 0.5, 0.5 - atan(vP.y, length(vP.xz)) / 3.14159265);
    float sea = 1.0 - smoothstep(0.4, 0.6, textureLod(uRelief, uv, 0.0).b);
    float behind = 1.0 - r;
    float tr = (0.5 + 0.5 * cos(behind * 46.0 + t * 2.2)) * exp(-max(behind, 0.0) * 6.0) * step(0.0, behind);
    a = max(tr * 0.55 * inside, line(r - 1.0, 3.0)) * sea + rim * 0.25 * (1.0 - sea);
    col = mix(vC.rgb, vec3(0.75, 0.95, 1.0), 0.55);
  } else if (style == 3) {                          // earthquake: felt area with travelling wavefronts
    a = inside * (0.10 + 0.32 * (1.0 - r) * (1.0 - r)) * vTrue + rim * 0.8;
    float k = r * 5.0 - t * 1.1;
    if (ph < 2.5) a += pow(0.5 + 0.5 * cos(k * TAU * 0.5), 10.0) * inside * (1.0 - r) * 0.5;
    a = max(a, wave);
  } else if (style == 4) {                          // broad weather or drought area: soft veil and hatch
    float hs = abs(fract((gl_FragCoord.x - gl_FragCoord.y) / (10.0 * uDpr)) - 0.5) * 2.0;
    a = inside * (0.16 + 0.16 * smoothstep(1.0, 0.0, r)) * (0.5 + sev) + inside * smoothstep(0.78, 0.9, hs) * 0.16 + rim * 0.65;
  } else if (style == 5) {                          // fire
    float n = texture(uNoise, vQ * 0.55 + vec2(0.0, -t * 0.05)).r;
    float m = smoothstep(0.15, 0.85, n + 0.5 - r * 0.75);
    a = inside * m * 0.6 + rim * 0.7; col = mix(vec3(0.95, 0.24, 0.06), vec3(1.0, 0.75, 0.25), m * n);
    a = max(a, wave * 0.6);
  } else if (style == 6) {                          // eruption
    float n = texture(uNoise, vQ * 0.35 + vec2(t * 0.012, 0.0)).r;
    a = inside * smoothstep(1.05, 0.1, r) * (0.25 + 0.5 * n);
    float core = smoothstep(vB.w, vB.w * 0.15, r);
    col = mix(vec3(0.42, 0.37, 0.36), vec3(1.0, 0.42, 0.12), core);
    a = max(max(a, core * 0.9), rim * 0.7); col = mix(col, vC.rgb, rim); a = max(a, wave * 0.8);
  } else if (style == 7) {                          // service outage: the area goes dark
    float ticks = smoothstep(0.55, 0.65, abs(fract(an / TAU * seg * 0.6) - 0.5) * 2.0);
    a = inside * 0.42 * (0.4 + 0.6 * sev); col = vec3(0.01, 0.015, 0.03);
    float l = max(rim * ticks, 0.0); col = mix(col, vC.rgb, l); a = max(a, l * 0.95);
  } else if (style == 8) {                          // epidemic origin
    float k = fract(t * 0.18), k2 = fract(t * 0.18 + 0.5);
    float dots = smoothstep(0.35, 0.6, abs(fract(an / TAU * 28.0) - 0.5) * 2.0);
    a = max(line(r - k, 2.6) * (1.0 - k), line(r - k2, 2.6) * (1.0 - k2)) * dots + inside * 0.10 * (1.0 - r) + rim * 0.5;
  } else if (style == 9) {                          // impact
    float hot = smoothstep(max(vB.w, 0.06), 0.0, r);
    float shock = pow(0.5 + 0.5 * cos((r * 4.0 - t * 0.8) * TAU), 8.0) * (1.0 - r);
    a = inside * (0.12 + shock * 0.5) + rim * 0.8; col = mix(vC.rgb, vec3(1.0, 0.92, 0.75), hot);
    a = max(max(a, hot * 0.95), wave);
    if (ph < 0.5) { a = max(rim, line(r - 0.5, 1.4) * 0.7); a = max(a, max(line(vQ.x, 1.2), line(vQ.y, 1.2)) * step(r, 1.15) * 0.6); }
  } else if (style == 10) {                         // targeting reticle
    float cross_ = max(line(vQ.x, 1.4), line(vQ.y, 1.4)) * step(0.82, r) * step(r, 1.22);
    float dsh = smoothstep(0.35, 0.45, abs(fract(an / TAU * seg * 0.5 + uTime * 0.12) - 0.5) * 2.0);
    a = max(line(r - 1.0, 2.0) * dsh, cross_) + inside * 0.10;
    a = max(a, 1.0 - smoothstep(2.0, 3.2, r * vRpx / uDpr));
  } else if (style == 11) {                         // urban area, lit by the city's power service (sev), damage in extra
    float n = texture(uNoise, vQ * 0.8 + vB.z).g;
    float body = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.9);
    col = mix(vec3(0.30, 0.34, 0.42), vC.rgb, sev);
    col = mix(col, vec3(0.75, 0.16, 0.10), vB.w * step(0.45, n));
    a = body * (0.10 + 0.32 * n);
    live = 1.0;
  } else if (style == 12) {                         // selection
    float k = 0.5 + 0.5 * sin(uTime * 2.6);
    a = line(r - 0.86, 2.2) + line(r - 1.0 - 0.12 * k, 1.2) * 0.6; live = 1.0;
  } else {
    a = inside * (0.07 + 0.13 * sev) * vTrue + rim * 0.85;
    if (ph > 1.5 && ph < 2.5) a = max(a, line(r - 0.93, 1.2) * 0.6);
    a = max(a, wave);
  }
  a = clamp(a, 0.0, 1.0) * live * vC.a * globeVisible(vP, uO);
  if (a < 0.004) discard;
  oColor = vec4(col * a, a);
}
`;
