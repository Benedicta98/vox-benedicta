// The journey of the camera: where it is, which way it looks and how the lens is set, for every
// progress value between 0 and 1. One shot list, joined by cubic Hermite tracks whose speed is
// continuous through every key, so nothing ever turns suddenly and the same progress always gives
// the same view.
//
//   Act 1 (0 - 0.36)  up the aisle from knee height, rising as it nears the front; it rests at 0.14.
//   Act 2 (0.36 - 0.70)  in between two conical feet of the left-hand flat, onto the passage board
//                     behind the front pipes, turning right: the window is behind the camera now and
//                     its light lies on the ranks ahead, rank behind rank (it rests at 0.50). Then
//                     along the passage, and backwards out between the two middle pipes of the
//                     central tower, still looking in.
//   Act 3 (0.70 - 1)  backing away from the front and down, the view tilting until the console lies
//                     before us, and in over the player's shoulder; it rests at 0.94.
//
// The camera never turns its back on the instrument, and never turns fast: the whole journey is a
// slow look to the right and back.
//
// Position and view direction are separate tracks. The direction is kept as yaw and pitch, not as a
// point looked at: a target close to a moving camera makes the view whip round as the camera passes
// it, and between the pipes everything is close. The two crossings of the pipe front are not typed
// in: they are the middle of a real gap, taken from the plan.
//
// An upright window is not a cropped wide one. It has its own framing on the same keys (`tall`): a
// shorter lens, a camera that stands nearer and looks higher, so that each act is composed for it.
import { Euler, Quaternion, Vector3 } from 'three';
import { makeTrack, clamp, lerp, smoothstep } from './util.js';
import { PLAN } from './plan.js';

const DEG = Math.PI / 180;
/** The picture of the fallback is 16:9; a wider window keeps its width and loses height. */
const WIDE = 16 / 9;
/** Below this aspect the upright framing is used; the fallback pictures change over at the same place. */
const TALL_BELOW = 0.8,
  WIDE_ABOVE = 1.0;

/**
 * The shot list. p: progress · pos: camera, metres · at: the point looked at, or yaw and pitch in
 * degrees (yaw 0 looks at the organ, +90 towards -x along the front, 180 back into the nave) ·
 * fov: vertical angle · focus: metres · f: aperture · ev: exposure, a multiplier · air: how strongly
 * the dust in the key light shows (lit like a set, shot by shot: thick where the picture needs a
 * shaft, thin where it would only grey the blacks).
 */
function shots(g) {
  const E = g.entry,
    X = g.exit;
  const low = PLAN.toeY + 0.135; // height of the passage between the feet, just above the toe board
  // prettier-ignore
  return [
    // --- Act 1: the front, from the aisle
    { p: 0.0, pos: [0.15, 0.42, 19.2], at: [-0.5, 4.4, 0], fov: 26, focus: 19, f: 2.8, ev: 0.9, air: 1.2, tall: { pos: [0.1, 0.5, 19.6], at: [0, 3.7, 0], fov: 46 } },
    { p: 0.14, pos: [-1.0, 1.0, 14.6], at: [-1.3, 4.68, 0], fov: 30, focus: 14.5, f: 2.8, ev: 0.92, air: 1.2, tall: { pos: [0.0, 1.1, 15.8], at: [0, 3.55, 0], fov: 47.5 } },
    { p: 0.24, pos: [-1.0, 2.25, 8.8], at: [-1.0, 4.7, 0], fov: 33, focus: 8.8, f: 2.8, ev: 0.92, air: 1.1, tall: { pos: [-0.4, 2.3, 8.4], at: [-0.5, 4.7, 0], fov: 48 } },
    { p: 0.315, pos: [-1.05, 3.42, 3.5], at: [-1.2, 3.86, 0], fov: 35, focus: 3.5, f: 2.4, ev: 0.92, air: 1.0, tall: { pos: [-1.2, 3.5, 3.6], at: [-1.25, 4.3, 0], fov: 54 } },
    // --- Act 2: in between two feet of the left flat, onto the passage board, turning right: the
    // window is behind us now, and its light lies on the ranks ahead
    { p: 0.362, pos: [E.x - 0.03, low + 0.1, 0.72], yaw: 3, pitch: 2, fov: 38, focus: 1.6, f: 2.0, ev: 1.2, air: 1.0, tall: { fov: 56 } },
    { p: 0.39, pos: [E.x, low, E.z + 0.02], yaw: -14, pitch: 7, fov: 40, focus: 1.8, f: 2.0, ev: 1.6, air: 1.0, tall: { fov: 58 } },
    { p: 0.425, pos: [E.x + 0.04, low + 0.45, -0.36], yaw: -40, pitch: 2, fov: 43, focus: 2.0, f: 2.0, ev: 2.0, air: 1.6, tall: { fov: 60 } },
    // rank behind rank, the sun through the gaps and the carving lying on them
    { p: 0.5, pos: [-0.5, 3.9, -0.46], yaw: -55, pitch: -9, fov: 46, focus: 2.2, f: 2.0, ev: 2.1, air: 2.4, tall: { yaw: -52, pitch: -3, fov: 64 } },
    { p: 0.575, pos: [0.08, 4.0, -0.52], yaw: -62, pitch: -10, fov: 46, focus: 2.0, f: 2.0, ev: 2.1, air: 2.4, tall: { yaw: -60, pitch: -4, fov: 64 } },
    // back towards the front, and out between the two middle pipes of the central tower, still looking in
    { p: 0.625, pos: [0.02, 3.62, -0.1], yaw: -44, pitch: -5, fov: 44, focus: 1.8, f: 2.0, ev: 2.0, air: 1.0, tall: { pitch: 2, fov: 60 } },
    { p: 0.665, pos: [X.x, low + 0.04, X.z], yaw: -26, pitch: -4, fov: 42, focus: 1.8, f: 2.0, ev: 1.75, air: 0.8, tall: { fov: 57 } },
    // --- Act 3: backing away from the front and down, until the console lies before us
    { p: 0.71, pos: [-0.42, 2.82, 1.22], yaw: -27, pitch: -24, fov: 40, focus: 1.15, f: 2.8, ev: 1.5, air: 0.6, tall: { fov: 54 } },
    { p: 0.775, pos: [-0.98, 2.22, 1.8], at: [0.0, 1.08, 0.2], fov: 38, focus: 2.0, f: 2.2, ev: 1.5, air: 0.45, tall: { pos: [-0.72, 2.3, 1.75], at: [0.0, 1.16, 0.2], fov: 52 } },
    { p: 0.87, pos: [-0.86, 1.68, 1.36], at: [0.04, 0.97, 0.22], fov: 36, focus: 1.3, f: 2.4, ev: 1.45, air: 0.4, tall: { pos: [-0.58, 1.88, 1.44], at: [0.02, 0.98, 0.2], fov: 50 } },
    { p: 0.94, pos: [-0.52, 1.42, 0.9], at: [0.07, 0.915, 0.25], fov: 35, focus: 0.86, f: 2.8, ev: 1.5, air: 0.4, tall: { pos: [-0.42, 1.66, 1.1], at: [0.02, 0.9, 0.2], fov: 48, focus: 1.1 } },
    { p: 1.0, pos: [-0.47, 1.39, 0.85], at: [0.08, 0.91, 0.25], fov: 35, focus: 0.8, f: 2.8, ev: 1.5, air: 0.4, tall: { pos: [-0.4, 1.64, 1.07], at: [0.02, 0.89, 0.2], fov: 48, focus: 1.07 } },
  ];
}

/** View direction of a key as [yaw, pitch] in radians, yaw unwrapped so that it never jumps a turn. */
function angles(k, prevYaw) {
  let yaw, pitch;
  if (k.at) {
    const dx = k.at[0] - k.pos[0],
      dy = k.at[1] - k.pos[1],
      dz = k.at[2] - k.pos[2];
    yaw = Math.atan2(-dx, -dz);
    pitch = Math.atan2(dy, Math.hypot(dx, dz));
  } else {
    yaw = k.yaw * DEG;
    pitch = k.pitch * DEG;
  }
  while (yaw - prevYaw > Math.PI) yaw -= 2 * Math.PI;
  while (yaw - prevYaw < -Math.PI) yaw += 2 * Math.PI;
  return [yaw, pitch];
}

function tracks(keys) {
  let prev = 0;
  const dirs = keys.map((k) => {
    const a = angles(k, prev);
    prev = a[0];
    return a;
  });
  return {
    pos: makeTrack(keys.map((k) => ({ t: k.p, v: k.pos }))),
    dir: makeTrack(keys.map((k, i) => ({ t: k.p, v: dirs[i] }))),
    lens: makeTrack(keys.map((k) => ({ t: k.p, v: [k.fov, k.focus, k.f, k.ev, k.air] }))),
  };
}

// Slow sums of sines with no phase: the breath of a hand-held camera, and exactly nothing at time 0,
// which is how the photographs of the resting places are taken.
const drift = (t, a, b, c) => Math.sin(t * a) * 0.5 + Math.sin(t * b) * 0.3 + Math.sin(t * c) * 0.2;

export function makeJourney(gates) {
  const wideKeys = shots(gates);
  // the upright framing: the same keys with their `tall` fields laid over them
  const tallKeys = wideKeys.map((k) => {
    const t = k.tall || {};
    const o = { ...k, ...t };
    if (t.pos || t.at) {
      // a new place or a new target replaces the whole direction of the key
      o.pos = t.pos || k.pos;
      if (t.at) {
        o.at = t.at;
        delete o.yaw;
      }
    }
    return o;
  });
  const wide = tracks(wideKeys),
    tall = tracks(tallKeys);
  const P = new Vector3(),
    A = new Vector3();
  const e = new Euler(),
    q = new Quaternion();
  const w3 = [0, 0, 0],
    w2 = [0, 0],
    w5 = [0, 0, 0, 0, 0],
    t3 = [0, 0, 0],
    t2 = [0, 0],
    t5 = [0, 0, 0, 0, 0];
  const out = { focus: 5, fNumber: 2.8, exposure: 1, air: 1, fov: 35 };

  return {
    keys: wideKeys,
    /**
     * Places the camera for progress p in a window of the given aspect. `time` adds the breath of a
     * hand-held camera (none at 0); lookX and lookY (-1..1) turn the view by a degree or two.
     * Returns the lens settings; allocates nothing.
     */
    apply(camera, p, aspect, time = 0, lookX = 0, lookY = 0) {
      p = clamp(p, 0, 1);
      const k = 1 - smoothstep(TALL_BELOW, WIDE_ABOVE, aspect); // 1: upright framing
      wide.pos(p, w3);
      wide.dir(p, w2);
      wide.lens(p, w5);
      if (k > 0) {
        tall.pos(p, t3);
        tall.dir(p, t2);
        tall.lens(p, t5);
        for (let i = 0; i < 3; i++) w3[i] = lerp(w3[i], t3[i], k);
        for (let i = 0; i < 2; i++) w2[i] = lerp(w2[i], t2[i], k);
        for (let i = 0; i < 5; i++) w5[i] = lerp(w5[i], t5[i], k);
      }
      P.set(w3[0], w3[1], w3[2]);
      // the pointer turns the head a little: less inside the organ, where everything is near
      const reach = 1 - 0.5 * smoothstep(0.34, 0.42, p) * (1 - smoothstep(0.64, 0.72, p));
      const yaw = w2[0] - lookX * 1.6 * DEG * reach,
        pitch = w2[1] - lookY * 1.0 * DEG * reach;
      A.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).add(P);
      camera.position.copy(P);
      camera.up.set(0, 1, 0);
      camera.lookAt(A);
      if (time !== 0) {
        const s = 0.0018;
        e.set(s * drift(time, 0.53, 1.31, 0.23), s * drift(time, 0.41, 1.13, 0.19), 0.4 * s * drift(time, 0.37, 0.29, 0.71));
        camera.quaternion.multiply(q.setFromEuler(e));
        camera.position.x += 0.003 * drift(time, 0.31, 0.83, 0.13);
        camera.position.y += 0.003 * drift(time, 0.27, 0.71, 0.17);
      }
      // The lens: the vertical angle of the shot list holds from a square window to 16:9, so that the
      // 16:9 picture of the fallback, cropped at its sides, is the same view. A wider window keeps the
      // width of 16:9 instead (the picture is then cropped above and below).
      const tanV = Math.tan((w5[0] * DEG) / 2) * Math.min(1, WIDE / aspect);
      camera.fov = (2 * Math.atan(tanV)) / DEG;
      camera.aspect = aspect;
      // Inside the instrument the pipes come within a hand's breadth of the lens.
      camera.near = p > 0.33 && p < 0.72 ? 0.01 : 0.05;
      camera.far = 90;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      out.focus = w5[1];
      out.fNumber = w5[2];
      out.exposure = w5[3];
      out.air = w5[4];
      out.fov = w5[0];
      return out;
    },
  };
}
