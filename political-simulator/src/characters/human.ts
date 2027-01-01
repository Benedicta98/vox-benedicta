/** Kész szereplő: hálók, anyagok, pózok, arcmozgás. A főszereplők finom, a képviselők tömege egyszerűbb hálóból áll. */
import { BONES, type Camera, DET, KIND, type Mat, type Mesh, type Renderer, ROWS } from '../render/pipeline.ts';
import { hex, type M4, unit, type V3 } from '../render/math.ts';
import { buildBody } from './body.ts';
import { buildHead, EYE, hairRgb, type Look, makeLook, skinRgb } from './head.ts';
import { HEAD0, type Pose, rest, solve } from './rig.ts';
import type { Skin } from './sdf.ts';
import { PLAIN_MAT } from './figure.ts';

export { makeLook, rest, HEAD0 }; export type { Look, Pose };
const SUITS = ['#1d2330', '#23252b', '#2c3038', '#1a1c22', '#34363c', '#2b2f3f', '#3a3532', '#20262b'], WOMEN = ['#22242c', '#6d1f2c', '#1f3f56', '#2f4b3f', '#4a3a55', '#7b6a58', '#8a3f2e', '#dcd3c4', '#26324a'], TIES = ['#7a1c25', '#1f3c66', '#35543f', '#5b2a4c', '#8a6a2a', '#2d3034', '#a14a2b', '#3f6a80'], SHIRTS = ['#e9ebee', '#e9ebee', '#d5e0ec', '#eee6df'];
export function outfit(L: Look, accent?: string): { suit: string; pants: string; shirt: string; tie: string } { const o = L.outfit, s = L.sex ? WOMEN[o % WOMEN.length] : SUITS[o % SUITS.length]; return { suit: s, pants: L.sex && (o >> 3) % 3 === 0 ? '#1d1e23' : s, shirt: L.sex ? ['#ece9e4', '#dfe6ea', '#e8d9d2', '#2a2b30'][(o >> 2) % 4] : SHIRTS[(o >> 2) % 4], tie: accent ?? TIES[(o >> 4) % TIES.length] }; }
const shift = (s: Skin): Skin => { for (let i = 0; i < s.p.length; i += 3) { s.p[i] += HEAD0[0]; s.p[i + 1] += HEAD0[1]; s.p[i + 2] += HEAD0[2]; } return s; };
const cloth = (c: string, o: Partial<Mat> = {}): Mat => ({ base: hex(c), rough: 0.86, det: DET.fabric, ds: 3.4, dn: 0.32, da: 0.42, kind: KIND.cloth, ...o });
let nextRow = 1; const free: number[] = [];
export class Human {
  readonly look: Look; readonly meshes: Mesh[] = []; readonly pose: Pose = rest(); readonly face = new Float32Array(8); readonly row: number; head: M4 = new Float32Array(16); mouth: V3 = [0, 0, 0]; private r: Renderer; private buf = new Float32Array(BONES * 12); private seed: number; private blinkAt = 1; private sacc: [number, number] = [0, 0]; private saccAt = 0; gaze: V3 | null = null; on = true;
  constructor(r: Renderer, look: Look, accent?: string) {
    this.r = r; this.look = look; this.seed = look.seed % 97; this.row = free.pop() ?? nextRow++; const h = buildHead(look, 'hero'), b = buildBody(look, 'hero'), o = outfit(look, accent), hair = hairRgb(look), anat = { eye: [EYE[0], HEAD0[1] + EYE[1], HEAD0[2] + EYE[2]] as V3, mouth: [0, HEAD0[1] + h.mouthY, HEAD0[2] + 0.097] as V3 };
    const add = (s: Skin | null, m: Mat, shadow = true) => { if (!s || !s.ix.length) return; const x = r.mesh(s, m, { anat, shadow }); x.row = this.row; x.face = this.face; this.meshes.push(x); };
    if (look.plain) { this.plainParts(add, h, b, accent); return; }
    const skin: Mat = { base: skinRgb(look), rough: 0.47, det: DET.skin, ds: 9, dn: 0.2, da: 0.28, kind: KIND.skin };
    add(shift(h.skin), skin); if (h.hair) add(shift(h.hair), { base: hair, rough: 0.55, det: DET.hair, ds: 5, dn: 0.55, da: 0.9, kind: KIND.hair }); if (h.beard) add(shift(h.beard), { base: hair.map((x) => x * 0.9) as V3, rough: 0.7, det: DET.hair, ds: 7, dn: 0.6, da: 0.9, kind: KIND.hair }); add(shift(h.bits), { base: hair.map((x) => x * 0.55) as V3, rough: 0.7, kind: KIND.std }, false); add(h.eyes, { base: [1, 1, 1], rough: 0.05, kind: KIND.eye, clear: 1, emis: irisRgb(look.eyeCol) }, false);
    if (h.teeth) add(shift(h.teeth), { base: [0.9, 0.9, 0.9], rough: 0.25, clear: 0.6 }, false); if (h.glass) add(shift(h.glass), look.outfit % 2 ? { base: hex('#17181a'), rough: 0.25, clear: 1 } : { base: hex('#8d8f94'), rough: 0.25, metal: 1 });
    add(b.jacket, cloth(o.suit)); add(b.shirt, cloth(o.shirt, { rough: 0.8, dn: 0.14, da: 0.12, ds: 6 })); add(b.tie, cloth(o.tie, { rough: 0.5, ds: 7, dn: 0.4, da: 0.5 })); add(b.pants, cloth(o.pants)); add(b.hands, { ...skin, dn: 0.3 }); add(b.shoes, { base: hex('#161413'), rough: 0.3, clear: 0.5 }); add(b.bits, { base: hex('#15161a'), rough: 0.35, clear: 0.4 }, false); this.pose.scale = look.height / 1.76;
  }
  /** Semleges alak: egyszínű, festetlen test arcvonások, haj és szem nélkül, semleges öltöny; a párt színe csak a kitűzőn látszik. */
  private plainParts(add: (s: Skin | null, m: Mat, shadow?: boolean) => void, h: ReturnType<typeof buildHead>, b: ReturnType<typeof buildBody>, accent?: string): void {
    const bare = (s: Skin): Skin => { for (let i = 0; i < s.c.length; i += 4) { s.c[i] = s.c[i + 1] = s.c[i + 2] = 1; s.c[i + 3] = 0; } return s; }, stone: Mat = { base: hex(PLAIN_MAT.body), rough: 0.82, kind: KIND.std };
    add(shift(bare(h.skin)), stone); add(bare(b.hands), stone); add(b.jacket, cloth(PLAIN_MAT.suit)); add(b.shirt, cloth(PLAIN_MAT.shirt, { rough: 0.8, dn: 0.14, da: 0.12, ds: 6 })); add(b.pants, cloth(PLAIN_MAT.suit)); add(b.shoes, { base: hex(PLAIN_MAT.shoes), rough: 0.5 });
    if (accent) add(pin(b.jacket), { base: hex(accent), rough: 0.35, clear: 0.6 }, false);
  }
  /** pislogás, apró szemmozgás, légzés; utána csontok kiszámítása */
  update(t: number): void {
    if (t > this.blinkAt + 0.22) this.blinkAt = t + 1.4 + 3.6 * Math.abs(Math.sin(t * 12.9898 + this.seed)); const b = (t - this.blinkAt) / 0.2; this.face[7] = b > 0 && b < 1 ? Math.sin(Math.PI * Math.min(1, b)) ** 0.7 : 0;
    if (t > this.saccAt) { const q = Math.sin(t * 78.233 + this.seed * 3.1) * 43758.5; this.saccAt = t + 0.5 + 1.6 * (q - Math.floor(q)); const u = Math.sin(t * 39.4 + this.seed) * 9999, v = Math.sin(t * 27.1 + this.seed) * 9999; this.sacc = [((u - Math.floor(u)) - 0.5) * 0.05, ((v - Math.floor(v)) - 0.5) * 0.03]; }
    if (this.look.plain) { this.face.fill(0); this.face[7] = 1; } /* nincs arckifejezés: lehunyt, szem nélküli arc */
    const P = this.pose; P.breath = Math.sin(t * 1.5 + this.seed); let g: [number, number] = [0, 0];
    if (this.gaze) { const m = this.head, d: V3 = [this.gaze[0] - m[12], this.gaze[1] - m[13], this.gaze[2] - m[14]], x = d[0] * m[0] + d[1] * m[1] + d[2] * m[2], y = d[0] * m[4] + d[1] * m[5] + d[2] * m[6], z = d[0] * m[8] + d[1] * m[9] + d[2] * m[10]; if (z > 0.05) g = [Math.max(-0.5, Math.min(0.5, Math.atan2(x, z))), Math.max(-0.3, Math.min(0.3, Math.atan2(y, z)))]; }
    P.look = [g[0] + this.sacc[0], g[1] + this.sacc[1]]; const s = solve(P, this.buf); this.head = s.head; this.mouth = s.mouth; this.r.setBones(this.row, this.buf); for (const m of this.meshes) m.on = this.on;
  }
  dispose(): void { free.push(this.row); for (const m of this.meshes) this.r.freeMesh(m); this.meshes.length = 0; }
}
/** Kitűző a hajtókán: a zakó legközelebbi pontjára ültetett kis korong, ugyanazokkal a csontsúlyokkal. */
function pin(j: Skin): Skin {
  let at = 0, best = 1e9; for (let i = 0; i < j.p.length / 3; i++) { if (j.p[i * 3 + 2] < 0.05) continue; const d = Math.hypot(j.p[i * 3] - 0.085, j.p[i * 3 + 1] - 1.33); if (d < best) { best = d; at = i; } }
  const N = 18, c: V3 = [j.p[at * 3], j.p[at * 3 + 1], j.p[at * 3 + 2]], n = unit([j.n[at * 3], j.n[at * 3 + 1], Math.max(0.3, j.n[at * 3 + 2])]), u = unit([n[2], 0, -n[0]]), v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], R = 0.0125, V = N * 2 + 1;
  const o: Skin = { p: new Float32Array(V * 3), n: new Float32Array(V * 3), uv: new Float32Array(V * 2), c: new Float32Array(V * 4).fill(1), ix: new Uint32Array(N * 9), j: new Uint8Array(V * 4), w: new Uint8Array(V * 4), ma: new Uint8Array(V * 4), mb: new Uint8Array(V * 4) };
  for (let i = 0; i < V; i++) { const ring = i === 0 ? 0 : i <= N ? 1 : 2, a = ((i - 1) % N) / N * Math.PI * 2, r = ring ? R : 0, lift = ring === 2 ? -0.004 : 0.006; for (let e = 0; e < 3; e++) { const side = Math.cos(a) * u[e] + Math.sin(a) * v[e]; o.p[i * 3 + e] = c[e] + n[e] * lift + side * r; o.n[i * 3 + e] = ring === 2 ? side : n[e]; } o.c[i * 4 + 3] = 0; for (let e = 0; e < 4; e++) { o.j[i * 4 + e] = j.j[at * 4 + e]; o.w[i * 4 + e] = j.w[at * 4 + e]; } }
  for (let i = 0; i < N; i++) { const q = (i + 1) % N; o.ix.set([0, 1 + i, 1 + q, 1 + i, 1 + N + i, 1 + N + q, 1 + i, 1 + N + q, 1 + q], i * 9); } return o;
}
const irisRgb = (v: number): V3 => (v < 0.35 ? [0.085, 0.04, 0.018] : v < 0.6 ? [0.12, 0.1, 0.045] : v < 0.8 ? [0.1, 0.16, 0.19] : [0.09, 0.15, 0.1]);

/** Tömeg: hat változat példányosítva, előre kiszámolt mozgássorokkal (figyel, jegyzetel, tapsol, feláll). */
export interface CrowdSeat { m: M4; sex: 0 | 1; seed: number; accent: string }
export const CLIPS = { idle: 0, note: 1, clap: 2, stand: 3 } as const; const FR = 24, CROWD0 = ROWS - 4 * FR;
export function crowdClips(r: Renderer): void {
  const data = new Float32Array(4 * FR * BONES * 12); for (let c = 0; c < 4; c++) for (let i = 0; i < FR; i++) {
    const p = rest(), t = i / FR, w = Math.sin(t * Math.PI * 2), w2 = Math.sin(t * Math.PI * 4 + 1); p.sit = c === 3 ? 0 : 1; p.lean = c === 1 ? 0.3 : c === 3 ? 0 : 0.05; p.breath = w; const y = c === 3 ? 1.12 : 0.785, z = c === 3 ? 0.36 : 0.4;
    if (c === 0) { p.head = [0.02 + 0.02 * w, 0.1 * w, 0]; p.handL = [-0.17, 0.79, 0.36]; p.handR = [0.13, 0.79, 0.38]; p.palmL = [0, -1.2, 0]; p.palmR = [0, -1.2, 0]; } if (c === 1) { p.head = [0.35 + 0.02 * w2, -0.05 + 0.03 * w, 0]; p.handL = [-0.18, 0.8, 0.38]; p.handR = [0.12 + 0.012 * w2, 0.8, 0.42]; p.palmL = [0, -1.2, 0]; p.palmR = [0.2, -0.8, 0]; }
    if (c === 2 || c === 3) { const k = 0.045 + 0.06 * (0.5 + 0.5 * Math.cos(t * Math.PI * 2 * 3)); p.head = [0, 0.05 * w, 0]; p.handL = [-k, y + 0.22, z]; p.handR = [k, y + 0.24, z - 0.01]; p.palmL = [0, 0.35, 0.6]; p.palmR = [0, 0.35, 0.6]; p.curlL = p.curlR = 0.1; }
    solve(p, data, (c * FR + i) * BONES * 12);
  } r.setBones(CROWD0, data);
}
/** egy alkatváltozat három részletességgel: közeli, távoli, valamint csak árnyékot vető háló */
interface Kind { ids: number[]; src: Float32Array; tie: Float32Array; near: Mesh[]; far: Mesh[]; cast: Mesh[] }
export class Crowd {
  meshes: Mesh[] = []; private kinds: Kind[] = []; private r: Renderer; clip: Uint8Array; speed: Float32Array; private last = -1; private seats: CrowdSeat[]; private row: Float32Array;
  constructor(r: Renderer, seats: CrowdSeat[], region: 'eu' | 'af' | 'as' | 'me' | 'la' | 'sa') {
    this.r = r; this.seats = seats; crowdClips(r); this.clip = new Uint8Array(seats.length); this.row = new Float32Array(seats.length); this.speed = new Float32Array(seats.length).map((_, i) => 0.14 + 0.1 * ((i * 0.618) % 1)); const V = [0, 1, 2, 3].flatMap((k) => ([0, 1] as const).map((sex) => { const L = makeLook(101 + k * 37 + sex, sex, 38 + k * 9, region); L.style = sex ? k : [0, 1, 2, 5][k]; return L; }));
    V.forEach((L, v) => {
      const ids = seats.map((_, i) => i).filter((i) => seats[i].sex === L.sex && seats[i].seed % 4 === v >> 1), n = ids.length; if (!n) return; const src = new Float32Array(n * 20), tie = new Float32Array(n * 3);
      ids.forEach((i, k) => { const s = seats[i], q = makeLook(s.seed, s.sex, 34 + (s.seed % 35), region), o = outfit(q, s.accent), sc = q.height / 1.76, a = hex(o.suit), c = hairRgb(q); for (let e = 0; e < 3; e++) { src[k * 20 + e * 4] = s.m[e] * sc; src[k * 20 + e * 4 + 1] = s.m[4 + e]; src[k * 20 + e * 4 + 2] = s.m[8 + e] * sc; src[k * 20 + e * 4 + 3] = s.m[12 + e]; } src.set([...a, q.skin, ...c, CROWD0], k * 20 + 12); tie.set(hex(s.accent), k * 3); });
      const K: Kind = { ids, src, tie, near: [], far: [], cast: [] };
      for (const lod of ['near', 'far', 'cast'] as const) { const q = lod === 'near' ? 'crowd' : 'far', h = buildHead(L, q), b = buildBody(L, q), out = K[lod], add = (s: Skin | null, m: Mat, t = false) => { if (!s || !s.ix.length) return; const x = r.mesh(s, m, { inst: src.slice(), gi: false, mirror: false, shadow: lod === 'cast' }); x.cast = lod === 'cast'; out.push(x); (x as Mesh & { tie?: boolean }).tie = t; };
        add(shift(h.skin), { base: [0.68, 0.44, 0.33], rough: 0.5, kind: KIND.skin, tint: 3 }); add(h.hair && shift(h.hair), { base: [1, 1, 1], rough: 0.6, kind: KIND.std, tint: 2 }); add(b.jacket, cloth('#ffffff', { tint: 1, det: undefined })); add(b.pants, cloth('#ffffff', { tint: 1, det: undefined })); if (lod !== 'cast') { add(b.shirt, cloth('#e3e5e8', { det: undefined })); add(b.tie, cloth('#ffffff', { tint: 1, det: undefined, rough: 0.55 }), true); add(b.hands, { base: [0.68, 0.44, 0.33], rough: 0.5, kind: KIND.skin, tint: 3 }); } this.meshes.push(...out); }
      this.kinds.push(K);
    });
  }
  /** mozgásfázis és láthatóság: a kamerán kívüli ülések kimaradnak, a távoliak egyszerűbb hálót kapnak */
  update(t: number, cam?: Camera, aspect = 1.78): void {
    const f = Math.floor(t * 15), step = f !== this.last; if (!step && !cam) return; this.last = f; if (step) this.seats.forEach((s, i) => { const c = this.clip[i], sp = c >= 2 ? 0.8 : this.speed[i]; this.row[i] = CROWD0 + c * FR + Math.floor(((t * sp + ((s.seed * 0.7548) % 1)) % 1) * FR); });
    let vis: ((x: number, y: number, z: number) => number) | null = null; if (cam) { const d = unit([cam.to[0] - cam.eye[0], cam.to[1] - cam.eye[1], cam.to[2] - cam.eye[2]]), th = Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(1, aspect), cs = Math.sqrt(1 + th * th); vis = (x, y, z) => { const a = x - cam.eye[0], b = y + 0.9 - cam.eye[1], c = z - cam.eye[2], q = a * d[0] + b * d[1] + c * d[2], l = Math.sqrt(Math.max(0, a * a + b * b + c * c - q * q)); return q > -1.3 && l < Math.max(0, q) * th + 1.3 * cs ? Math.hypot(a, b, c) * th : -1; }; }
    for (const K of this.kinds) { const near: number[] = [], far: number[] = []; K.ids.forEach((i, k) => { K.src[k * 20 + 19] = this.row[i]; const q = vis ? vis(K.src[k * 20 + 3], K.src[k * 20 + 7], K.src[k * 20 + 11]) : 5; if (q >= 0) (q < 2.6 ? near : far).push(k); });
      const put = (ms: Mesh[], l: number[]): void => { for (const m of ms) { const D = m.inst!.data, T = (m as Mesh & { tie?: boolean }).tie; l.forEach((k, j) => { for (let e = 0; e < 20; e++) D[j * 20 + e] = K.src[k * 20 + e]; if (T) { D[j * 20 + 12] = K.tie[k * 3]; D[j * 20 + 13] = K.tie[k * 3 + 1]; D[j * 20 + 14] = K.tie[k * 3 + 2]; } }); this.r.updateInst(m, l.length); } }; put(K.near, near); put(K.far, far); if (step) put(K.cast, K.ids.map((_, k) => k)); }
  }
}
export const lookRegion = (cont: string, sub: string): 'eu' | 'af' | 'as' | 'me' | 'la' | 'sa' => (/Southern Asia/.test(sub) ? 'sa' : /Western Asia|Northern Africa/.test(sub) ? 'me' : cont === 'Africa' ? 'af' : cont === 'Asia' ? (/Central/.test(sub) ? 'me' : 'as') : /Oceania/.test(cont) && !/Australia/.test(sub) ? 'la' : /South America|Central America|Caribbean/.test(sub) ? 'la' : 'eu');
