/** Draws the stage: the living pictures, the five lines, the theme that travels on them, and the dust in the light. */
import { cavato, forms } from './forms';

const QUAD = `
attribute vec2 a; varying vec2 v;
void main(){ v = vec2(a.x*.5+.5, .5-a.y*.5); gl_Position = vec4(a,0.,1.); }`;

const PICTURE = `
precision highp float;
varying vec2 v;
uniform sampler2D pic, deep;
uniform vec2 size, fit, focus, eye, band, part;
uniform float time, show, zoom, slide, depth, fade;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float luma(vec3 c){ return dot(c, vec3(.3,.59,.11)); }
// Everything is measured in the whole picture, also where the texture holds only a part of it.
vec2 own(vec2 p){ return clamp(vec2((p.x-part.x)/part.y, p.y), .001, .999); }
vec3 at(vec2 p){ return texture2D(pic, own(p)).rgb; }
vec3 flow(vec2 p, vec2 way, float speed){
  float a = fract(time*speed), b = fract(a+.5);
  return mix(at(p-way*(a-.5)), at(p-way*(b-.5)), abs(a*2.-1.));
}
void main(){
  float y = v.y*size.y;
  float edge = min(size.y*.3, (band.y-band.x)*.42);
  float inside = smoothstep(band.x, band.x+edge, y) * (1.-smoothstep(band.y-edge, band.y, y));
  if (band.x <= 1.) inside = 1.-smoothstep(band.y-edge, band.y, y);
  if (inside*show < .004) discard;
  vec2 p = (v-.5)*fit/zoom + focus; p.y += slide*fit.y; p.x = p.x*part.y+part.x;
  float d = .5;
  if (depth > 0.) {
    vec2 way = eye*vec2(.020*part.y,.013);
    d = texture2D(deep, own(p)).r;
    d = texture2D(deep, own(p - way*(d-.45))).r;
    d = mix(d, texture2D(deep, own(p - way*(d-.45))).r, .5);
    p -= way*(d-.45);
  }
  vec3 c;
#if KIND == 1
  float near = smoothstep(.37,.86,p.y);
  vec2 q = p;
  q.y += near*(.0075*sin(p.x*8.+time*.62+d*7.)+.0028*sin(p.x*21.-time*.95+d*16.));
  q.x += near*.005*cos(p.x*6.+time*.5+p.y*9.);
  vec2 way = p.y < .375 ? vec2(.02*(1.-p.y*2.),0.) : vec2(-.014,.006)*near;
  c = flow(q, way, p.y < .375 ? .035 : .11);
  float g = noise(vec2(p.x*90., p.y*260.-time*1.4));
  c += vec3(1.,.62,.42)*smoothstep(.62,1.,g)*smoothstep(.12,.5,c.r-c.b*.55)*step(.372,p.y)*.5;
#elif KIND == 2
  vec2 r = (p-vec2(.83,.46))*vec2(1.,1.7);
  float far = length(r);
  vec2 turn = vec2(-r.y,r.x/1.7)/max(far,.08);
  float sky = 1.-smoothstep(.80,.88,p.y);
  c = flow(p, turn*.026*sky*(.35+.65*smoothstep(.75,.1,far)) + vec2(.01,0.)*sky, .05);
  float bolt = pow(noise(vec2(time*.23,7.)),9.)*(.6+.4*noise(vec2(time*3.,1.)));
  c += c*vec3(.8,.9,1.15)*bolt*3.2*smoothstep(.62,.05,far)*sky;
#elif KIND == 3
  c = at(p);
  float fl = noise(vec2(time*2.6,3.))*.6+noise(vec2(time*6.1,9.))*.4-.5;
  float by = smoothstep(.95,.0,distance(p,vec2(.93,.05)));
  c *= 1.+fl*(.10+.42*by*by)*smoothstep(.02,.5,luma(c));
  c += vec3(1.,.56,.2)*exp(-pow(distance(p,vec2(.935,.045))*(9.-fl*2.),2.))*(.14+fl*.1);
#elif KIND == 4
  c = at(p);
  float copper = smoothstep(.10,.34,c.r-c.b)*smoothstep(.9,.2,c.r-c.g*1.15+.5);
  float run = p.x*.8+p.y*1.25;
  float wave = pow(.5+.5*sin(run*9.-time*.75),18.)+.7*pow(.5+.5*sin(run*5.3+p.x*4.+time*.5),22.);
  c += c*vec3(1.5,1.12,.7)*wave*copper*1.5;
  c += vec3(1.,.42,.1)*(exp(-pow(distance(p*vec2(1.5,1.),vec2(.62,.095))*30.,2.))*(.16+.14*sin(time*.8))+exp(-pow(distance(p*vec2(1.5,1.),vec2(1.0,.108))*30.,2.))*(.16+.14*sin(time*.6+2.)));
#elif KIND == 5
  c = at(p);
  vec2 w = p-vec2(.31,.24);
  float along = dot(w, normalize(vec2(.36,1.)));
  float across = dot(w, normalize(vec2(1.,-.36)));
  float beam = smoothstep(-.05,.12,along)*exp(-pow(across/(.10+along*.16),2.));
  float mist = noise(vec2(across*16.+time*.05,along*3.-time*.035))*.6+noise(vec2(across*34.-time*.07,along*6.))*.4;
  float cloud = .86+.28*noise(vec2(time*.06,2.));
  c *= mix(1., cloud, smoothstep(.12,.6,luma(c)));
  c += vec3(1.,.84,.6)*beam*(mist-.28)*.34*cloud;
#elif KIND == 6
  c = at(p);
  float at1 = fract(time*.031)*2.2-.6;
  float sheen = exp(-pow((p.x+p.y*.3-at1)*5.5,2.))+.55*exp(-pow((p.x-p.y*.2-(.5+eye.x*.35))*4.,2.));
  c += c*vec3(1.2,1.02,.72)*sheen*smoothstep(.10,.55,luma(c))*.72;
#else
  c = at(p);
#endif
  c += (hash(v*size+fract(time)*61.)-.5)*.022;
  float lit = mix(luma(c), d, .35);
  float a = clamp(show*1.7-(1.-smoothstep(.0,.75,lit))*.7, 0., 1.)*inside*(1.-fade*smoothstep(.72,.98,p.y));
  gl_FragColor = vec4(max(c,0.)*a, a);
}`;
const KINDS = { plain: 0, sea: 1, storm: 2, candle: 3, circuit: 4, beam: 5, gold: 6 };

const LINE = `
attribute vec4 a; attribute vec4 b; attribute vec3 tint; varying vec4 vb; varying vec3 vc;
void main(){ vb = b; vc = tint; gl_Position = vec4(a.xy,0.,1.); }`;
const LINE_F = `
precision mediump float;
varying vec4 vb; varying vec3 vc;
void main(){
  float w = abs(vb.x)*vb.y;
  float c = mix(.75, 3.6, vb.z)*vb.w;
  float core = exp(-w*w/(c*c))*mix(1.,.34,vb.z);
  float halo = exp(-w/(vb.y*.2))*.13*(1.-abs(vb.x));
  gl_FragColor = vec4(mix(vc, vec3(1.,.95,.85), core*.35)*(core+halo), 0.);
}`;

const POINT = `
attribute vec4 a; attribute vec4 b; varying vec4 vb;
void main(){ vb = b; gl_Position = vec4(a.xy,0.,1.); gl_PointSize = a.z; }`;
const POINT_F = `
precision mediump float;
varying vec4 vb;
void main(){
  float r = length(gl_PointCoord-.5)*2.;
  float g = vb.a > .5 ? exp(-r*r*70.)*1.5+exp(-r*r*7.)*.32 : exp(-r*r*5.);
  gl_FragColor = vec4(vb.rgb*g*smoothstep(1.,.6,r), 0.);
}`;

const N = 150;
const DUST = 110;
const THEME = cavato('Kis Benedek').map((h) => 4 - h);

export function createStage(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getShaderInfoLog(gl.getAttachedShaders(p)[1]));
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
      const { name } = gl.getActiveUniform(p, i);
      at[name] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  };
  const pictures = {};
  const picture = (kind) => (pictures[kind] ??= program(QUAD, `#define KIND ${KINDS[kind]}\n${PICTURE}`));
  const line = program(LINE, LINE_F);
  const point = program(POINT, POINT_F);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const stride = 11;
  const ribbon = new Float32Array(5 * (N * 2 + 2) * stride);
  const ribbons = gl.createBuffer();
  const dots = new Float32Array((DUST + 16) * 8);
  const points = gl.createBuffer();
  const bind = (buffer, data, p, parts, size) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    let off = 0;
    for (const [name, n] of parts) {
      const i = gl.getAttribLocation(p, name);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, size * 4, off * 4);
      off += n;
    }
  };

  const texture = (source) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    for (const [k, x] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, x);
    return t;
  };

  let W = 1;
  let H = 1;
  let ratio = 1;
  const seeds = Array.from({ length: DUST }, (_, i) => {
    const r = (k) => {
      const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    return { x: r(1), y: r(2), z: r(3), p: r(4) * 6.28, v: 0.4 + r(5) };
  });

  // The lines: where they come from, where they go, and how they were touched.
  const p = { x: 0, y: 0, z: 0 };
  const q = { x: 0, y: 0, z: 0 };
  const place = new Float32Array(5 * N * 4);
  const pluck = Array.from({ length: 5 }, () => ({ force: 0, at: 0.5, side: 0, since: 0 }));
  const mix = (a, b, x) => a + (b - a) * x;
  const ease = (x) => {
    const u = Math.min(1, Math.max(0, x));
    return u * u * u * (u * (u * 6 - 15) + 10);
  };

  return {
    gl,
    texture,
    forget: (t) => gl.deleteTexture(t),
    size(width, height, dpr) {
      ratio = dpr;
      const w = Math.round(width * dpr);
      const h = Math.round(height * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      W = w;
      H = h;
      gl.viewport(0, 0, W, H);
    },
    clear() {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    },
    /**
     * One picture, fixed to the window and visible between `top` and `bottom` (CSS pixels). With a `span` below 1 it
     * takes only that share of the window's height, from the top, and goes dark towards its own lower edge.
     */
    picture({ kind, pic, deep, w, h, x, y, part = [0, 1], top, bottom, show, zoom = 1, slide = 0, span = 1 }, time, eye) {
      const { p, at } = picture(kind);
      gl.useProgram(p);
      bind(quad, null, p, [['a', 2]], 2);
      const z = zoom * 1.05;
      const upper = span < 1;
      const share = upper ? span / z : 1;
      const wide = W / (H * share) / (w / h);
      const fit = wide > 1 ? [1, 1 / wide] : [wide, 1];
      const tall = fit[1] / share;
      const hold = (f, s) => Math.min(1 - s / 2, Math.max(s / 2, f));
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pic);
      gl.uniform1i(at.pic, 0);
      if (deep) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, deep);
        gl.uniform1i(at.deep, 1);
      }
      gl.uniform2f(at.size, W, H);
      gl.uniform2f(at.fit, fit[0], tall);
      gl.uniform2f(at.focus, hold(x, fit[0]), upper ? tall / 2 / z : hold(y, fit[1]));
      gl.uniform1f(at.fade, upper ? 1 : 0);
      gl.uniform2f(at.part, part[0], part[1]);
      gl.uniform2f(at.eye, eye.x, eye.y);
      gl.uniform2f(at.band, top * ratio, bottom * ratio);
      gl.uniform1f(at.time, time);
      gl.uniform1f(at.show, show);
      gl.uniform1f(at.zoom, z);
      gl.uniform1f(at.slide, slide);
      gl.uniform1f(at.depth, deep ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    /** The five lines on their way from one form to the next, with the theme and the dust. */
    lines({ from, to, step, glow, dust, sound = 0 }, time, dt, eye) {
      const w = W / H;
      const a = forms[from.form];
      const b = forms[to.form];
      const px = (eye.px / (W / ratio)) * 2 - 1;
      const py = 1 - (eye.py / (H / ratio)) * 2;
      let k = 0;
      for (let i = 0; i < 5; i++) {
        const own = pluck[i];
        own.force *= Math.exp(-dt * 1.5);
        own.since += dt;
        let nearest = 9;
        for (let j = 0; j < N; j++) {
          const t = j / (N - 1);
          const u = ease(step * 1.6 - t * 0.45 - i * 0.03);
          b.at(p, i, t, time, w);
          p.y += to.y ?? 0;
          if (u < 1) {
            a.at(q, i, t, time, w);
            q.y += from.y ?? 0;
            // On the way they swing out a little, as if somebody had drawn the bow across them.
            const swing = Math.sin(u * Math.PI);
            p.x = mix(q.x, p.x, u);
            p.y = mix(q.y, p.y, u) + swing * 0.05 * Math.sin(t * 9 + i * 1.9 + time);
            p.z = mix(q.z, p.z, u) + swing * 0.25;
          }
          const s = 3.2 / (3.2 - p.z);
          let x = (p.x + eye.x * -0.05 * p.z) * s;
          let y = (p.y + eye.y * 0.035 * p.z) * s;
          const ring = own.force * Math.exp(-(((t - own.at) * 5) ** 2)) * Math.sin(own.since * 34);
          y += ring * 0.03 + (eye.wind * 0.011 + sound * 0.05) * Math.sin(t * 40 + time * (21 + i * 3) + i * 2) * Math.sin(t * Math.PI);
          x /= w;
          const o = (i * N + j) * 4;
          place[o] = x;
          place[o + 1] = y;
          place[o + 2] = s;
          place[o + 3] = Math.min(1, Math.abs(p.z - 0.15) * 0.95);
          const near = Math.abs(x - px);
          if (near < nearest) {
            nearest = near;
            own.here = y;
            own.t = t;
          }
        }
        // Crossed by the pointer: it sounds.
        const side = eye.px < 0 ? 0 : Math.sign(py - own.here);
        if (own.side && side && side !== own.side && nearest < 0.05) {
          own.force = Math.min(1, own.force + 0.7);
          own.at = own.t;
          own.since = 0;
        }
        own.side = side;

        const c1 = a.colors[i];
        const c2 = b.colors[i];
        const cm = ease(step);
        for (let j = 0; j < N; j++) {
          const o = (i * N + j) * 4;
          const before = Math.max(j - 1, 0) * 4 + i * N * 4;
          const after = Math.min(j + 1, N - 1) * 4 + i * N * 4;
          let nx = -(place[after + 1] - place[before + 1]) * H;
          let ny = (place[after] - place[before]) * W;
          const l = Math.hypot(nx, ny) || 1;
          nx /= l;
          ny /= l;
          const t = j / (N - 1);
          const s = place[o + 2];
          const soft = place[o + 3];
          const half = (15 + soft * 13) * s * ratio;
          // In a tight bend the inner edge ends at the centre of the bend; past it the ribbon would fold over itself.
          const ix = (place[o] - place[before]) * W;
          const iy = (place[o + 1] - place[before + 1]) * H;
          const ox = (place[after] - place[o]) * W;
          const oy = (place[after + 1] - place[o + 1]) * H;
          const turn = Math.atan2(ix * oy - iy * ox, ix * ox + iy * oy);
          const inner = Math.min(1, (0.22 * l) / (Math.abs(turn) * half + 1e-6));
          const touch = eye.px < 0 ? 0 : Math.exp(-(((place[o] - px) * w * 3.2) ** 2) - ((place[o + 1] - py) * 3.2) ** 2);
          const light =
            0.42 +
            0.4 * (0.5 + 0.5 * Math.sin(t * 5.2 - time * 0.33 + i * 1.3)) ** 2 +
            touch * 0.55 +
            own.force * 0.4 * Math.exp(-(((t - own.at) * 4) ** 2)) +
            sound * 0.5;
          const e = glow * light * Math.min(1, t * 26) * Math.min(1, (1 - t) * 26) * (0.55 + 0.45 * Math.min(s, 1.3));
          for (const edge of j === 0 && i > 0 ? [-1, -1, 1] : j === N - 1 && i < 4 ? [-1, 1, 1] : [-1, 1]) {
            const v = edge * turn > 0 ? edge * inner : edge;
            ribbon[k++] = place[o] + ((nx * v * half) / W) * 2;
            ribbon[k++] = place[o + 1] + ((ny * v * half) / H) * 2;
            ribbon[k++] = 0;
            ribbon[k++] = 0;
            ribbon[k++] = v;
            ribbon[k++] = half;
            ribbon[k++] = soft;
            ribbon[k++] = ratio;
            ribbon[k++] = mix(c1[0], c2[0], cm) * e;
            ribbon[k++] = mix(c1[1], c2[1], cm) * e;
            ribbon[k++] = mix(c1[2], c2[2], cm) * e;
          }
        }
      }
      gl.useProgram(line.p);
      bind(
        ribbons,
        ribbon,
        line.p,
        [
          ['a', 4],
          ['b', 4],
          ['tint', 3],
        ],
        stride,
      );
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, k / stride);

      let n = 0;
      const dot = (x, y, r, red, green, blue, note) => {
        dots.set([x, y, r, 0, red, green, blue, note], n++ * 8);
      };
      // The theme goes along the lines, and after a while a second voice answers it one line higher.
      for (let voice = 0; voice < 2; voice++) {
        let gap = 0;
        THEME.forEach((h, m) => {
          const t = ((time / 52 + (voice ? 0.62 : 0.16)) % 1.25) - gap;
          gap += m === 0 ? 0.06 : 0.034;
          if (t <= 0 || t >= 1) return;
          const i = h - voice;
          const f = t * (N - 1);
          const j = Math.floor(f);
          const o = (i * N + j) * 4;
          const x = mix(place[o], place[o + 4], f - j);
          const y = mix(place[o + 1], place[o + 5], f - j);
          const e = glow * Math.min(1, t * 9, (1 - t) * 9) * (voice ? 0.6 : 0.95);
          const c = b.colors[i];
          dot(x, y, 46 * ratio * place[o + 2], c[0] * e, c[1] * e, c[2] * e, 1);
        });
      }
      const many = Math.round(DUST * dust);
      for (let i = 0; i < many; i++) {
        const g = seeds[i];
        const s = 0.35 + g.z;
        const x = ((g.x + time * 0.0035 * g.v + Math.sin(time * 0.13 * g.v + g.p) * 0.02 - eye.x * 0.012 * s) % 1) * 2 - 1;
        const y = ((g.y + time * 0.005 * g.v + eye.scroll * 0.00016 * s + eye.y * 0.01 * s) % 1) * 2 - 1;
        const e = glow * (0.1 + 0.34 * (0.5 + 0.5 * Math.sin(time * 0.7 * g.v + g.p)) ** 3) * (0.5 + g.z * 0.5);
        dot(x < -1 ? x + 2 : x, y, (2.5 + g.z * g.z * 7) * ratio, 0.95 * e, 0.8 * e, 0.56 * e, 0);
      }
      gl.useProgram(point.p);
      bind(
        points,
        dots,
        point.p,
        [
          ['a', 4],
          ['b', 4],
        ],
        8,
      );
      gl.drawArrays(gl.POINTS, 0, n);
    },
    /** Where line [i] is at [t], in window coordinates; for what wants to sit on the lines. */
    where: (i, t) => {
      const o = (i * N + Math.round(t * (N - 1))) * 4;
      return [((place[o] + 1) / 2) * (W / ratio), ((1 - place[o + 1]) / 2) * (H / ratio)];
    },
    plucked: () => pluck,
  };
}
