// Final image: HDR scene target → bloom → film-like grade (exposure, ACES, tint, vignette,
// grain, heat shimmer). The internal resolution follows the quality tier.

import * as THREE from 'three';
import { ACES } from './shaders.js';

const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const BRIGHT = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uExposure; varying vec2 vUv;
vec3 s(vec2 o) { vec3 c = min(texture2D(tSrc, vUv + o * uTexel).rgb * uExposure, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(0.75, 2.2, l) / (1.0 + l * 0.12); }
void main() { gl_FragColor = vec4((s(vec2(-1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0))) * 0.25, 1.0); }`;
const BLUR = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
  c += (texture2D(tSrc, vUv + uTexel * 1.385).rgb + texture2D(tSrc, vUv - uTexel * 1.385).rgb) * 0.316;
  c += (texture2D(tSrc, vUv + uTexel * 3.231).rgb + texture2D(tSrc, vUv - uTexel * 3.231).rgb) * 0.0703;
  gl_FragColor = vec4(c, 1.0);
}`;
const FINAL = /* glsl */ `
uniform sampler2D tSrc, tBloom, uNoise;
uniform float uExposure, uTime, uFade;
uniform vec4 uGrade;      // warm, dim, heat shimmer, flash
uniform vec4 uLens;       // bloom, vignette, grain, horizon v
varying vec2 vUv;
${ACES}
void main() {
  vec2 uv = vUv;
  if (uGrade.z > 0.01) {
    float band = exp(-abs(uv.y - uLens.w) * 7.0);
    vec2 n = texture2D(uNoise, vec2(uv.x * 2.5, uv.y * 3.0 - uTime * 0.16)).rg - 0.5;
    uv += n * vec2(0.0045, 0.0028) * band * uGrade.z;
  }
  vec3 c = texture2D(tSrc, uv).rgb * uExposure;
  c += texture2D(tBloom, uv).rgb * uLens.x;
  vec2 q = vUv - 0.5;
  c *= 1.0 - uLens.y * smoothstep(0.12, 0.62, dot(q, q) * 1.35);
  // split toning: cool shadows, warm highlights
  float l = dot(c, vec3(0.25, 0.6, 0.15));
  c = mix(c, c * mix(vec3(0.88, 0.98, 1.12), vec3(1.07, 1.0, 0.9), smoothstep(0.02, 0.7, l)), 0.65);
  c *= mix(vec3(1.0), vec3(1.1, 1.0, 0.88), uGrade.x * 0.6);
  c = mix(c, vec3(l) * vec3(0.95, 1.0, 1.06), uGrade.y * 0.35);
  c += vec3(0.8, 0.88, 1.0) * uGrade.w;
  c = toSRGB(acesFilmic(c));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c += g * uLens.z;
  gl_FragColor = vec4(c * uFade, 1.0);
}`;

export class Post {
  constructor(noiseTex) {
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mk = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.bright = mk(BRIGHT, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 } });
    this.blur = mk(BLUR, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.final = mk(FINAL, {
      tSrc: { value: null }, tBloom: { value: null }, uNoise: { value: noiseTex }, uExposure: { value: 1 }, uTime: { value: 0 }, uFade: { value: 0 },
      uGrade: { value: new THREE.Vector4() }, uLens: { value: new THREE.Vector4(0.55, 0.5, 0.03, 0.5) },
    });
    this.mesh = new THREE.Mesh(this.geo, this.final);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.w = this.h = this.samples = 0;
    this.rt = this.b1 = this.b2 = null;
  }

  setSize(w, h, samples) {
    w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h));
    if (w === this.w && h === this.h && samples === this.samples) return;
    this._free();
    this.w = w; this.h = h; this.samples = samples;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true, samples };
    this.rt = new THREE.WebGLRenderTarget(w, h, o);
    const bw = Math.max(4, w >> 2), bh = Math.max(4, h >> 2), bo = { ...o, depthBuffer: false, samples: 0 };
    this.b1 = new THREE.WebGLRenderTarget(bw, bh, bo);
    this.b2 = new THREE.WebGLRenderTarget(bw, bh, bo);
  }

  _pass(renderer, mat, target) {
    this.mesh.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.cam);
  }

  render(renderer, exposure) {
    const b = this.bright.uniforms, l = this.blur.uniforms, f = this.final.uniforms;
    b.tSrc.value = this.rt.texture; b.uTexel.value.set(1 / this.w, 1 / this.h); b.uExposure.value = exposure;
    this._pass(renderer, this.bright, this.b1);
    for (let i = 0; i < 2; i++) {
      const k = i + 1;
      l.tSrc.value = this.b1.texture; l.uTexel.value.set(k / this.b1.width, 0);
      this._pass(renderer, this.blur, this.b2);
      l.tSrc.value = this.b2.texture; l.uTexel.value.set(0, k / this.b1.height);
      this._pass(renderer, this.blur, this.b1);
    }
    f.tSrc.value = this.rt.texture; f.tBloom.value = this.b1.texture; f.uExposure.value = exposure;
    this._pass(renderer, this.final, null);
  }

  _free() { for (const k of ['rt', 'b1', 'b2']) { if (this[k]) this[k].dispose(); this[k] = null; } }
  dispose() { this._free(); this.geo.dispose(); this.bright.dispose(); this.blur.dispose(); this.final.dispose(); }
}
