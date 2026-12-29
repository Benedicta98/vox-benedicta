// Light, sky and air of the local scene. Input: sun / moon position (simulation time and
// latitude), globals.sunlight, and the probe's cloud, haze, smoke, ash and dust values.
// Output: the shared uniforms every shader reads, plus the exposure for the final grade.

import { clamp, saturate, smoothstep, lerp } from './mathx.js';
import { skyBodies, makeSkyBodies } from './astro.js';

export class Environment {
  constructor(uniforms) {
    this.u = uniforms;
    this.bodies = makeSkyBodies();
    this.day = 1;         // 0 night .. 1 day
    this.night = 0;
    this.exposure = 1;
    this.shadowLight = 1; // how directional the light is
    this.warm = 0;
    this.dim = 0;
  }

  /** @param {object} s probe state · @param {number} epochMs smoothed simulation time */
  update(s, epochMs, lat, lon, flash) {
    const u = this.u, b = skyBodies(epochMs, lat, lon, this.bodies);
    const el = b.sunElevDeg;
    const day = this.day = smoothstep(-7, 8, el);
    const night = this.night = 1 - smoothstep(-10, -1, el);
    const twilight = Math.exp(-((el + 1) * (el + 1)) / 38);
    const over = saturate(s.cloudCover * 1.05);                          // overcast
    const veil = saturate(s.smoke * 0.75 + s.ashAir * 0.95 + s.dust * 0.4);  // smoke, ash, dust between us and the sun
    const sun = clamp(s.sunlight, 0.02, 1.1);

    // Sunlight through the air mass.
    const m = 1 / (Math.max(0.015, Math.sin((Math.max(el, -1) * Math.PI) / 180)) + 0.05);
    const up = smoothstep(-1.2, 3, el) * sun;
    const sr = 4.6 * Math.exp(-0.045 * m) * up, sg = 4.4 * Math.exp(-0.095 * m) * up, sb = 4.1 * Math.exp(-0.2 * m) * up;
    const direct = (1 - 0.86 * over * (0.65 + 0.35 * s.storminess)) * (1 - 0.92 * veil);
    const vr = 1, vg = 1 - 0.45 * veil, vb = 1 - 0.72 * veil;
    u.uSunColor.value.set(sr * direct * vr, sg * direct * vg, sb * direct * vb);
    u.uSunDir.value.set(b.sun.x, b.sun.y, b.sun.z);
    u.uMoonDir.value.set(b.moon.x, b.moon.y, b.moon.z);

    const moon = night * smoothstep(-2, 12, b.moonElevDeg) * (0.15 + 0.85 * b.moonPhase) * direct;
    if (el > -3.5) {
      u.uLightDir.value.set(b.sun.x, Math.max(b.sun.y, 0.035), b.sun.z).normalize();
      u.uLightColor.value.copy(u.uSunColor.value);
    } else {
      u.uLightDir.value.set(b.moon.x, Math.max(b.moon.y, 0.12), b.moon.z).normalize();
      u.uLightColor.value.set(0.05, 0.066, 0.1).multiplyScalar(moon * 1.5);
    }
    this.shadowLight = saturate(direct * 1.15);

    // Sky.
    const grey = over * 0.88;
    const dd = day * sun * (1 - 0.6 * veil);
    let zr = 0.05 * dd + 0.0016, zg = 0.13 * dd + 0.0026, zb = 0.36 * dd + 0.0062;
    let hr = 0.42 * dd + 0.003, hg = 0.55 * dd + 0.0044, hb = 0.72 * dd + 0.0088;
    // overcast: even grey, darker under storms
    const gl = (0.36 - 0.24 * s.storminess) * dd + 0.0035;
    zr = lerp(zr, gl * 0.8, grey); zg = lerp(zg, gl * 0.86, grey); zb = lerp(zb, gl * 0.95, grey);
    hr = lerp(hr, gl * 1.12, grey); hg = lerp(hg, gl * 1.17, grey); hb = lerp(hb, gl * 1.24, grey);
    // smoke is orange-brown, ash is grey-brown
    const sm = saturate(s.smoke * 0.9), as = saturate(s.ashAir * 1.05);
    const L = 0.3 * dd + 0.002;
    zr = lerp(zr, L * 0.95, sm); zg = lerp(zg, L * 0.52, sm); zb = lerp(zb, L * 0.22, sm);
    hr = lerp(hr, L * 1.5, sm); hg = lerp(hg, L * 0.82, sm); hb = lerp(hb, L * 0.36, sm);
    const A = 0.13 * dd + 0.0012;
    zr = lerp(zr, A * 0.62, as); zg = lerp(zg, A * 0.55, as); zb = lerp(zb, A * 0.48, as);
    hr = lerp(hr, A * 1.15, as); hg = lerp(hg, A * 0.98, as); hb = lerp(hb, A * 0.8, as);
    u.uSkyZenith.value.set(zr, zg, zb);
    u.uSkyHorizon.value.set(hr, hg, hb);
    const tw = twilight * (1 - 0.75 * over) * (1 - 0.7 * as) * sun;
    u.uSkyGlow.value.set(0.95 * tw, 0.36 * tw, 0.12 * tw);

    // Ambient light from sky and ground; city glow is emissive and handled per surface.
    const amb = 0.95 + 0.35 * over;
    u.uAmbSky.value.set((zr * 1.7 + hr * 0.62 + 0.1 * tw) * amb + 0.008 * night, (zg * 1.5 + hg * 0.56 + 0.05 * tw) * amb + 0.0112 * night, (zb * 1.05 + hb * 0.5 + 0.05 * tw) * amb + 0.019 * night);
    u.uAmbGround.value.set(hr * 0.27 + sr * direct * 0.05, hg * 0.27 + sg * direct * 0.046, hb * 0.24 + sb * direct * 0.036);
    const fl = flash;
    u.uAmbSky.value.x += fl * 0.9; u.uAmbSky.value.y += fl; u.uAmbSky.value.z += fl * 1.25;

    // Air.
    u.uFog.value.set(s.fogDensity, 0.42, 0.035 * (1 - over), fl * 0.12);
    const tint = saturate(sm * 0.55 + as * 0.75 + s.whiteout * 0.85 + s.dust * 0.5);
    const ga = (hr + hg + hb) / 3;
    if (s.whiteout > 0.2) u.uFogTint.value.set(ga * 1.02, ga * 1.05, ga * 1.1, tint);
    else if (as > sm) u.uFogTint.value.set(ga * 1.05, ga, ga * 0.93, tint);
    else u.uFogTint.value.set(ga * 1.25, ga * 0.95, ga * 0.66, tint);

    this.exposure = lerp(lerp(3.4, 1.55, smoothstep(-9, 1, el)), 0.92, smoothstep(-1, 14, el)) * (1 + 0.5 * over * day) * (1 + 1.1 * veil * day) * (1 + 0.9 * (1 - sun) * day);
    this.warm = saturate(twilight * (1 - over) + sm);
    this.dim = Math.max(over * s.storminess, as);
  }
}
