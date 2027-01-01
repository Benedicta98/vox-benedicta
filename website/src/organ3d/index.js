// The organ journey: a pipe organ in a dim church, and one camera move from the aisle to the front
// pipes, in between them into the instrument, and out and down to the console.
//
//   const journey = createOrganJourney(canvas, { quality: 'high' | 'medium' | 'low' });
//   await journey.ready;
//   journey.resize(cssWidth, cssHeight, devicePixelRatio);
//   journey.setProgress(0.4);  journey.setPointer(x, y);   // only store values
//   journey.frame(timeSeconds, dtSeconds);                 // eases towards them and draws one frame
//
// The scene never runs a loop of its own: whoever owns the clock calls frame(), and when nobody
// calls it nothing happens at all. The same progress always gives the same composition; time only
// adds quiet life (drifting dust, a barely breathing light, the hint of a hand-held camera).
// frame(0, Infinity) jumps to the stored progress with none of that life: the photographs of the
// fallback are taken that way (scripts/voyage-pictures.cjs).
//
// Building is the expensive part, and the page must not feel it. Everything the processor does
// (textures, geometry) runs a few milliseconds at a time with the page let in between; everything
// the graphics card has to prepare (programs, textures, shadow maps) is done before `ready`
// resolves, one piece per turn, so that the first frame the owner asks for is only a frame.
//
// The scene is static, so shadow maps, reflection rooms and the key light's own view are rendered
// once. What differs between the three tiers is in TIERS below.
import {
  DataTexture,
  Group,
  Matrix4,
  Mesh,
  NoToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { clamp, smoothstep } from './util.js';
import { textureSteps } from './textures.js';
import { makeMaterials } from './materials.js';
import { INSIDE_GATE, facadePipes, gates } from './plan.js';
import { pipeParts, PipeSet } from './pipes.js';
import { buildCase } from './casework.js';
import { buildInterior } from './interior.js';
import { buildConsole } from './console.js';
import { buildRoom } from './room.js';
import { buildEnvironments, buildLights, bakeKeyView, buildDust } from './light.js';
import { makeJourney } from './camera.js';
import { createPipeline } from './post.js';

/**
 * What each tier spends. `pixels` is how large the picture may be drawn, whatever the window and the
 * screen. High is a desktop graphics card: three shadow maps, occlusion, a real lens.
 * Medium (laptops, tablets) keeps the shadows of the sun and the lamp and the occlusion, and has a
 * plainer lens (`soft`: the background goes out of focus by mixing in smaller copies of the picture).
 * Low (phones) has no shadow map at all: a silhouette of the organ front, baked once, stands in for
 * them inside the case and in the air; fewer pipes, fewer segments, the plain lens, and the sun on
 * the nave floor is a patch laid on the stones, not a light.
 * `see`: between which progress values the ranks inside, and the console, are drawn at all.
 */
// prettier-ignore
const TIERS = {
  high: {
    name: 'high', pixels: 2.6e6, pixelRatio: 2, msaa: 4, physical: true,
    shadows: true, keyShadow: 4096, lampShadow: 2048, rimShadow: 1024,
    fogDepth: 2048, fogScale: 2, fogSteps: 28, fogNoise: true, ao: 12,
    dof: 72, soft: false, combine: true, lens: true, bloomLevels: 5,
    hero: 'hero', heroSmall: 'heroMid', rank: 'rank', detail: 'high',
    arcSegments: 32, pewRows: 10, dust: 420, floorSun: true, grain: 0.03,
    see: { inside: [0.1, 0.74], console: [0.4, 0.64] },
  },
  medium: {
    name: 'medium', pixels: 1.6e6, pixelRatio: 1.5, msaa: 4, physical: true,
    shadows: true, keyShadow: 2048, lampShadow: 1024, rimShadow: 0,
    fogDepth: 1024, fogScale: 2, fogSteps: 18, fogNoise: false, ao: 8,
    dof: 0, soft: true, combine: true, lens: true, bloomLevels: 4,
    hero: 'heroMid', heroSmall: 'heroSmall', rank: 'rankMid', detail: 'medium',
    arcSegments: 24, pewRows: 10, dust: 280, floorSun: true, grain: 0.028,
    see: { inside: [0.1, 0.74], console: [0.4, 0.64] },
  },
  low: {
    name: 'low', pixels: 0.9e6, pixelRatio: 1.25, msaa: 4, physical: false,
    shadows: false, keyShadow: 0, lampShadow: 0, rimShadow: 0,
    fogDepth: 1024, fogScale: 3, fogSteps: 12, fogNoise: false, ao: 0,
    dof: 0, soft: true, combine: false, lens: false, bloomLevels: 3,
    hero: 'heroLow', heroSmall: 'heroTiny', rank: 'rankLow', detail: 'low',
    arcSegments: 14, pewRows: 8, dust: 140, floorSun: false, grain: 0.024,
    // never the ranks and the console at once: the two together are what a phone cannot afford
    see: { inside: [0.25, 0.7], console: [0.25, 0.7] },
  },
};

/** The lowest the dynamic resolution goes, as a share of the most the tier allows in this window. */
const FLOOR = 0.6;
/** How fast the camera follows the stored progress: it has weight, like a hand on a crane. */
const FOLLOW = 3.4;
/** A full-frame sensor's height, a little enlarged: what turns an f-number into a blur circle. */
const SENSOR = 0.032;
/** How long the build may work before it lets the page in again, in milliseconds. */
const SLICE = 6;

/**
 * Lets the page paint and answer before the build goes on. A message to oneself comes back as soon
 * as the browser has done what was waiting (a timer would add four idle milliseconds every time).
 */
const breathe = (() => {
  if (typeof MessageChannel === 'undefined') return () => new Promise((resolve) => setTimeout(resolve, 0));
  const channel = new MessageChannel();
  const waiting = [];
  channel.port1.onmessage = () => waiting.shift()?.();
  return () =>
    new Promise((resolve) => {
      waiting.push(resolve);
      channel.port2.postMessage(0);
    });
})();

/**
 * options.steady: no dynamic resolution (a tier fixed by hand, or a photograph being taken).
 * options.software: a renderer without a graphics card is accepted (the stand and the photographs;
 * a visitor's device is refused one, and `ready` fails).
 * options.onLost(reason): the scene has stopped for good after `ready` (context lost, a shader that
 * the device cannot compile); before `ready`, the promise is rejected instead.
 */
export function createOrganJourney(canvas, { quality = 'high', steady = false, software = false, onLost = null } = {}) {
  let tier = TIERS[quality] || TIERS.high; // what is drawn
  let wanted = tier; // what was last asked for
  let renderer = null;
  let assets = null; // textures and reflection rooms: made once, shared by every tier
  let world = null; // what is drawn now
  let journey = null;
  let disposed = false;
  let lost = false;
  let building = 0; // a newer build cancels an older one
  let settle = null; // rejects `ready` while it is pending
  let changing = null; // resolves the promise of the last setQuality()
  let tiny = null; // a render target of four pixels: where the shadow maps are baked from
  const camera = new PerspectiveCamera(35, 16 / 9, 0.05, 90);
  const bufferSize = new Vector2();
  const pixel = new Uint8Array(4);
  // prettier-ignore
  const state = {
    target: 0, shown: -1, // progress: what was asked for, and where the camera is (-1: no frame drawn yet)
    aimX: 0, aimY: 0, lookX: 0, lookY: 0, // pointer: what was asked for, and the eased turn of the head
    width: 1, height: 1, dpr: 1, // the canvas in CSS pixels, and the device's pixel ratio
    ratio: 0, // the pixel ratio now
    dirty: true, // the drawing buffer does not have the wanted size yet: set at the top of the next frame
    time: 0, still: false, // the last frame's time, for a redraw after a resize
    frames: 0, longest: 0, // for the stand: frames drawn, and the longest the build held the page
    override: null, // a free camera, for the stand only
  };
  // The measuring of the frames; see measure().
  // prettier-ignore
  const gov = {
    last: 0, warm: 40, gaps: [], period: 0, avg: 0, slow: 0, fast: 0,
    lid: 0, lidAt: 0, raisedAt: 0, trial: null, capped: false, explored: false,
  };
  // What the passes are told for a frame; one object, filled again each time.
  // prettier-ignore
  const params = {
    exposure: 1, focus: 5, lensK: 0, shafts: 1, fogDensity: 0.02, fogInside: 0.6, lampGlow: 0.2, ao: 1,
    bloom: 0.3, bloomThreshold: 1.6, vignette: 0.44, grain: 0.03, fade: 1, time: 0, seed: 7, soft: 0,
  };

  const gone = (token) => disposed || lost || token !== building;

  /**
   * Runs a generator to its end, a few milliseconds at a time. The generators of the build yield
   * wherever they may be interrupted (after a row of pixels, a rank of pipes, a panel of carving).
   * Returns what the generator returns, or undefined if the build was given up meanwhile.
   */
  async function sliced(gen, token) {
    let t0 = performance.now();
    for (;;) {
      const step = gen.next();
      const now = performance.now();
      if (step.done) {
        state.longest = Math.max(state.longest, now - t0);
        return step.value;
      }
      if (now - t0 >= SLICE) {
        state.longest = Math.max(state.longest, now - t0);
        await breathe();
        if (gone(token)) return undefined;
        t0 = performance.now();
      }
    }
  }
  /** One turn of the page between two pieces of work for the graphics card. False: the build was given up. */
  async function turn(token) {
    await breathe();
    return !gone(token);
  }

  // ------------------------------------------------------------------ building

  async function makeAssets(token) {
    const textures = {};
    const made = { textures, env: null, white: null };
    // Devices that begin on the low tier get half-size maps: a phone should not wait for pixels it cannot show.
    for (const step of textureSteps(renderer, tier.name === 'low' ? 0.5 : 1, textures)) {
      await sliced(step(), token);
      if (gone(token) || !(await turn(token))) {
        textures.dispose();
        return null;
      }
    }
    // The maps go to the graphics card here, two at a time, not all at once inside the first frame.
    const maps = [];
    for (const v of Object.values(textures)) {
      if (v && v.isTexture) maps.push(v);
      else if (v && typeof v === 'object') for (const t of Object.values(v)) if (t && t.isTexture) maps.push(t);
    }
    for (let i = 0; i < maps.length; i++) {
      renderer.initTexture(maps[i]);
      if (i % 2 && !(await turn(token))) {
        textures.dispose();
        return null;
      }
    }
    made.env = await sliced(buildEnvironments(renderer), token);
    made.white = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    made.white.needsUpdate = true;
    if (!made.env || !(await turn(token))) {
      textures.dispose();
      made.env?.dispose();
      made.white.dispose();
      return null;
    }
    return made;
  }

  /** Everything of a tier that the processor makes: geometry, materials, lights, the passes. */
  function* assemble(w) {
    const t = w.tier;
    const { scene, trash, shared } = w;
    const M = makeMaterials(t, assets.textures, assets.env, shared);
    trash.push(M);
    scene.environment = assets.env.church;
    const add = (geo, mat, name, parent = scene, cast = true) => {
      const m = new Mesh(geo, mat);
      m.name = name;
      m.castShadow = cast;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const group = (name) => {
      const g = new Group();
      g.name = name;
      scene.add(g);
      return g;
    };
    const units = (parts) => {
      for (const k of Object.keys(parts)) trash.push(parts[k]);
      return parts;
    };

    // ---- the front: pipes, case, carving
    const { pipes, fields } = facadePipes();
    const big = new PipeSet(7),
      small = new PipeSet(8);
    big.label = 'front';
    small.label = 'front-small';
    // No pipe maker sets sixty-nine mouths dead square: each pipe is turned a degree or two, and
    // each sheet of tin has aged a little differently.
    for (const p of pipes) {
      const set = p.small ? small : big;
      set.flue({ ...p, ry: p.ry + (set.rand() - 0.5) * 0.07, spread: 0.12, ears: p.D > 0.15 });
    }
    const front = group('front');
    front.add(big.build(units(yield* pipeParts(t.hero)), { metal: M.tin }));
    yield;
    front.add(small.build(units(yield* pipeParts(t.heroSmall)), { metal: M.tin }));
    yield;

    const kase = yield* buildCase(fields, t.detail);
    // Each toe stands in a bored hole: a dark ring under every foot ties the pipe to its board.
    for (const p of pipes) {
      const v0 = kase.wood.nv;
      kase.wood.lathe(
        [
          [p.D * 0.09, 0.0012],
          [p.D * 0.27, 0.0012],
        ],
        t.detail === 'low' ? 8 : 14,
        { c: 0.1 },
      );
      kase.wood.xform(v0, new Matrix4().makeTranslation(p.x, p.y, p.z));
    }
    yield;
    add(yield* kase.wood.slowly(), M.walnut, 'case', front);
    yield;
    add(yield* kase.gold.slowly(), M.gold, 'gilding', front);
    // what the low tier's silhouette of the front is made of
    front.traverse((o) => (o.userData.front = true));
    yield;
    // (the board behind the carving throws no shadow into the case, and is no part of that silhouette)
    add(yield* kase.ground.slowly(), M.ground, 'ground', front, false);
    yield;

    // ---- inside
    const inner = yield* buildInterior(t.detail);
    const inside = group('inside');
    add(yield* inner.wood.slowly(), M.pine, 'chest and frame', inside);
    add(inner.iron.build(), M.iron, 'ironwork', inside);
    yield;
    inside.add(inner.pipes.build(units(yield* pipeParts(t.rank)), { metal: M.lead, wood: M.pinePipe }));
    yield;

    // ---- console and room
    const con = yield* buildConsole(M, t.detail);
    scene.add(con);
    yield;
    const room = yield* buildRoom(M, t);
    scene.add(room);
    Object.assign(w.parts, { front, inside, console: con, room });
    yield;

    // ---- light and air
    w.lights = buildLights(scene, t, assets.textures);
    trash.push(w.lights);
    journey ||= makeJourney(gates(pipes));
    return w;
  }

  /**
   * Builds a tier and makes the graphics card ready for it, piece by piece. Nothing of this is seen:
   * the world that is drawn meanwhile (if there is one) goes on being drawn between the pieces.
   */
  async function makeWorld(t, token, first) {
    const scene = new Scene();
    const trash = []; // things with dispose() that the scene graph does not reach
    const w = { tier: t, scene, trash, parts: {}, lights: null, dust: null, pipeline: null, keyView: null };
    w.shared = {
      uKeyMask: { value: assets.white },
      uKeyMatrix: { value: new Matrix4() },
      // x: the baked silhouette replaces shadow maps, y: plane behind the front pipes, z: half width of the case, w: height of the impost
      uGate: { value: new Vector4(t.shadows ? 0 : 1, INSIDE_GATE.z, INSIDE_GATE.halfW, INSIDE_GATE.y) },
      uTime: { value: 0 },
      uLens: { value: new Vector3(5, 0, 1000) },
    };
    const drop = () => {
      dropWorld(w);
      return null;
    };
    if (!(await sliced(assemble(w), token))) return drop();
    if (!(await turn(token))) return drop();

    // ---- from here on, the graphics card
    const gl = renderer.getContext();
    // While an older world is still being drawn its frames set the renderer up for themselves; every
    // piece below sets what it needs and leaves nothing behind.
    const withShadows = (work) => {
      const was = renderer.shadowMap.enabled;
      renderer.shadowMap.enabled = t.shadows;
      try {
        return work();
      } finally {
        renderer.shadowMap.enabled = was;
      }
    };
    withShadows(() => {
      w.keyView = bakeKeyView(renderer, scene, w.lights, t, w.shared);
    });
    trash.push(w.keyView.target);
    if (w.keyView.target.depthTexture) trash.push(w.keyView.target.depthTexture);
    w.dust = buildDust(t, w.shared, w.lights, w.keyView, assets.textures);
    trash.push(w.dust.points.geometry, w.dust.material);
    if (!w.dust.post) scene.add(w.dust.points);
    w.pipeline = createPipeline(renderer, t, w.shared, w.lights, w.keyView, assets.textures);
    trash.push(w.pipeline);
    if (!(await turn(token))) return drop();

    // The programs, one part of the scene at a time. Where the browser can compile beside the page
    // compileAsync waits until they are there. Then the part is drawn once, alone, into four
    // pixels: a program is only really finished when it is first used, and that wait belongs here,
    // not in the first frame.
    tiny ||= new WebGLRenderTarget(2, 2);
    const parts = Object.values(w.parts);
    for (const part of parts) {
      try {
        await withShadows(() => renderer.compileAsync(part, camera, scene));
      } catch {
        // not being able to compile ahead is no reason to give up: the drawing below will do it
      }
      if (gone(token)) return drop();
      for (const other of parts) other.visible = other === part;
      withShadows(() => {
        renderer.setRenderTarget(tiny);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
      });
      for (const other of parts) other.visible = true;
      if (!(await turn(token))) return drop();
    }
    if ((await sliced(w.pipeline.compile(tiny), token)) === undefined && gone(token)) return drop();
    if (!(await turn(token))) return drop();

    // The shadow maps, one light per turn. They are baked by drawing the scene into four pixels:
    // the light's own pass is the work, the rest costs next to nothing.
    for (const light of w.lights.casting) {
      light.shadow.needsUpdate = true;
      withShadows(() => {
        renderer.shadowMap.needsUpdate = true;
        renderer.setRenderTarget(tiny);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
      });
      if (!(await turn(token))) return drop();
    }

    if (first) {
      // The first frame, unseen (the owner shows the canvas when it chooses to). It also tells
      // whether this device draws the scene at all: a frame buffer it cannot make, memory it does
      // not have and a program it cannot link all show here, and the owner keeps its pictures.
      while (gl.getError() !== gl.NO_ERROR);
      world = w;
      tier = t;
      applySize(true);
      if (state.shown < 0) state.shown = state.target;
      draw(0, true);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const error = gl.getError();
      world = null;
      state.shown = -1;
      if (error !== gl.NO_ERROR || gl.isContextLost()) {
        drop();
        throw new Error(`the scene cannot be drawn here (${error})`);
      }
      if (!(await turn(token))) return drop();
    }
    return w;
  }

  function dropWorld(w) {
    w.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      // (an instanced mesh owns the buffers of its instances)
      if (o.isInstancedMesh) o.dispose();
    });
    if (w.dust) {
      w.dust.points.geometry.dispose();
    }
    for (const d of w.trash) d.dispose && d.dispose();
    w.trash.length = 0;
  }

  function use(w) {
    const old = world;
    world = w;
    tier = w.tier;
    resetGovernor();
    applySize(true);
    if (old) dropWorld(old);
  }

  // ------------------------------------------------------------------ size and resolution

  /** The most the pixel ratio may be: the device's own, the tier's, and the tier's budget of pixels for this window. */
  const ceiling = () => Math.max(0.2, Math.min(state.dpr, tier.pixelRatio, Math.sqrt(tier.pixels / (state.width * state.height))));

  function applySize(reset = false) {
    if (!renderer) return;
    const max = ceiling();
    if (reset || !state.ratio) state.ratio = max;
    state.ratio = clamp(state.ratio, max * FLOOR, max);
    renderer.setPixelRatio(state.ratio);
    renderer.setSize(state.width, state.height, false);
    renderer.getDrawingBufferSize(bufferSize);
    if (world) world.pipeline.setSize(bufferSize.x, bufferSize.y);
    state.dirty = false;
  }

  function resetGovernor() {
    Object.assign(gov, { last: 0, warm: 40, gaps: [], period: 0, avg: 0, slow: 0, fast: 0, lid: 0, trial: null, capped: false, explored: false });
  }

  /**
   * Dynamic resolution. The time between frames is measured against the display's own beat, which is
   * learnt from the first frames (a phone saving power and many screens run at 30, some at 120: a
   * fixed idea of 60 is wrong on all of them). Frames that come late take pixels away, early ones
   * give them back, in small steps. Every step down is checked: if fewer pixels did not buy time,
   * something else holds the rate (the display, the processor), the pixels are given back and no
   * more are taken. A ratio that proved too much is remembered for half a minute.
   * A change of size is only noted here; it is made at the top of the next frame, so that no frame
   * is ever shown with a cleared buffer.
   */
  function measure(now) {
    const before = gov.last;
    gov.last = now;
    if (!before) return; // the first frame after a rest
    if (gov.warm > 0) return void gov.warm--; // programs and maps still settling, or a step just made
    // a single stall must not outweigh a second of good frames
    const gap = Math.min(now - before, 250);
    if (!gov.period) {
      gov.gaps.push(gap);
      if (gov.gaps.length < 60) return;
      gov.gaps.sort((a, b) => a - b);
      // the lower quartile: the beat when nothing is late; no display runs slower than 30
      gov.period = clamp(gov.gaps[15], 4, 34);
      gov.avg = gov.gaps[30];
      gov.gaps.length = 0;
      return;
    }
    gov.avg += (gap - gov.avg) * 0.08;
    const max = ceiling(),
      floor = max * FLOOR;
    const step = (ratio) => {
      state.ratio = clamp(ratio, floor, max);
      state.dirty = true;
      gov.slow = gov.fast = 0;
      gov.warm = 20;
    };
    if (gov.trial) {
      if (++gov.trial.frames < 45) return;
      const { from, avg, explore } = gov.trial;
      gov.trial = null;
      if (gov.avg > avg * 0.92) {
        // no gain: back, and (unless this was only a try) no further
        step(from);
        gov.avg = avg;
        if (!explore) gov.capped = true;
      } else if (explore) {
        // the beat was the picture's, not the display's: learn it again
        gov.period = 0;
      }
      return;
    }
    if (gov.lid && now - gov.lidAt > 30000) gov.lid = 0;
    const lower = (explore) => {
      gov.trial = { from: state.ratio, avg: gov.avg, frames: 0, explore };
      if (!explore && now - gov.raisedAt < 4000) {
        // the last step up was the one too many
        gov.lid = state.ratio;
        gov.lidAt = now;
      }
      step(Math.round(state.ratio * 0.88 * 40) / 40);
    };
    if (gov.avg > gov.period * 1.25) {
      gov.fast = 0;
      if (++gov.slow > 24 && !gov.capped && state.ratio > floor + 0.01) lower(false);
    } else if (gov.avg < gov.period * 1.06) {
      gov.slow = 0;
      if (!gov.explored && gov.period > 20 && state.ratio > floor + 0.01 && ++gov.fast > 40) {
        // A steady 30 may be the display's beat, or a picture that takes two beats of a faster
        // display every time. One step down tells which.
        gov.explored = true;
        return lower(true);
      }
      const top = gov.lid ? Math.min(max, gov.lid - 0.05 * max) : max;
      if (++gov.fast > 150 && state.ratio < top - 0.01) {
        gov.raisedAt = now;
        step(Math.min(top, state.ratio + 0.05 * max));
      }
    } else {
      gov.slow = Math.max(0, gov.slow - 1);
      gov.fast = 0;
    }
  }

  // ------------------------------------------------------------------ one frame

  function draw(time, still) {
    const w = world;
    const p = state.shown;
    const aspect = state.width / state.height;
    const t = still ? 0 : time;
    const lens = journey.apply(camera, p, aspect, t, state.lookX, state.lookY);
    if (state.override) {
      const o = state.override;
      camera.position.fromArray(o.pos);
      camera.fov = o.fov ?? 40;
      camera.near = 0.02;
      camera.updateProjectionMatrix();
      camera.lookAt(o.at[0], o.at[1], o.at[2]);
      camera.updateMatrixWorld(true);
      lens.focus = o.focus ?? camera.position.distanceTo(new Vector3().fromArray(o.at));
      lens.fNumber = o.f ?? 8;
      lens.exposure = o.ev ?? lens.exposure;
      lens.air = o.air ?? lens.air;
      lens.fov = camera.fov;
    }
    renderer.getDrawingBufferSize(bufferSize);
    const tanHalf = Math.tan((camera.fov * Math.PI) / 360);
    // thin lens: blur diameter, in frame heights, per unit of ( 1/focus - 1/distance )
    const f = SENSOR / (2 * tanHalf);
    const lensK = (f * f * lens.focus) / (lens.fNumber * SENSOR * Math.max(0.05, lens.focus - f));
    w.shared.uTime.value = t;
    w.shared.uLens.value.set(lens.focus, lensK * bufferSize.y, bufferSize.y / (2 * tanHalf));

    // The organ comes out of the dark: the lamp on the desk is there first, then the sun finds the front.
    const dawn = 0.3 + 0.7 * smoothstep(0.0, 0.09, p);
    const atConsole = smoothstep(0.68, 0.8, p);
    w.lights.set(
      still ? 0 : Math.sin(t * 0.21) + 0.6 * Math.sin(t * 0.057),
      still ? 0 : Math.sin(t * 2.1) + 0.7 * Math.sin(t * 5.3),
      dawn,
      atConsole,
    );
    // the windows the tin mirrors are the same sun
    w.scene.environmentIntensity = 0.25 + 0.75 * dawn;

    // Nothing pops: a part is only switched off while it cannot be seen at all. The ranks are hidden
    // behind the front from the aisle and from the console; the console cannot be seen from inside
    // the case, nor from close before the pipes.
    const see = w.tier.see;
    w.parts.inside.visible = (p > see.inside[0] && p < see.inside[1]) || !!state.override;
    w.parts.console.visible = p < see.console[0] || p > see.console[1] || !!state.override;

    params.exposure = lens.exposure;
    params.focus = lens.focus;
    params.lensK = lensK;
    // (the key light is already dimmed by the dawn; the air takes its brightness from it)
    params.shafts = lens.air;
    params.fogDensity = 0.028 - 0.01 * atConsole;
    params.lampGlow = 0.16;
    params.grain = w.tier.grain;
    params.time = t;
    params.fNumber = lens.fNumber;
    // the grain is alive when the picture is; a photograph has one grain
    params.seed = still ? 7 : state.frames % 1024;
    renderer.shadowMap.enabled = w.tier.shadows;
    renderer.info.reset();
    w.pipeline.render(w.scene, camera, params, w.dust);
    state.frames++;
    state.time = time;
    state.still = still;
  }

  /** Builds the scene of the tier that is wanted, piece by piece, while the present one goes on being drawn. */
  function change() {
    const token = ++building;
    const done = changing;
    makeWorld(wanted, token, false)
      .then((w) => {
        if (w) use(w);
        if (changing === done) changing = null;
        done?.(!!w);
      })
      .catch(() => {
        // the plainer scene could not be built: the present one stays
        if (changing === done) changing = null;
        done?.(false);
      });
  }

  /** The scene stops for good: `ready` fails if it was still pending, otherwise the owner is told. */
  function fail(reason) {
    if (lost || disposed) return;
    lost = true;
    const pending = settle;
    settle = null;
    changing?.(false);
    changing = null;
    if (pending) pending(new Error(reason));
    else if (onLost) onLost(reason);
  }

  // ------------------------------------------------------------------ start

  const ready = new Promise((resolve, reject) => {
    settle = reject;
    const done = () => {
      settle = null;
      resolve();
    };
    const token = ++building;
    // One tick later, so that the page can paint its own darkness first.
    setTimeout(async () => {
      try {
        if (disposed) return done();
        renderer = new WebGLRenderer({
          canvas,
          antialias: false,
          alpha: false,
          depth: false,
          stencil: false,
          powerPreference: 'high-performance',
          // a browser that would draw this without a graphics card gives no context at all: the pictures stay
          failIfMajorPerformanceCaveat: !software,
        });
        const gl = renderer.getContext();
        if (gl.isContextLost()) throw new Error('WebGL context lost');
        // Light is kept in half-float pictures from the scene to the film: without them the lens has
        // no blur circle to read and the blacks break, and that is worse than the pictures.
        if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float'))
          throw new Error('no float render targets');
        renderer.debug.onShaderError = () => fail('a shader did not compile');
        renderer.setClearColor(0x000000, 1);
        renderer.toneMapping = NoToneMapping; // the film curve is in the last pass
        renderer.shadowMap.enabled = tier.shadows;
        renderer.shadowMap.type = PCFShadowMap;
        renderer.shadowMap.autoUpdate = false; // nothing that casts a shadow ever moves
        renderer.info.autoReset = false;
        state.width = state.width > 1 ? state.width : canvas.clientWidth || 1;
        state.height = state.height > 1 ? state.height : canvas.clientHeight || 1;
        if (!(await turn(token))) return lost ? null : done();
        const made = await makeAssets(token);
        if (!made) return lost ? null : done();
        assets = made;
        const w = await makeWorld(wanted, token, true);
        if (!w) return lost ? null : done();
        use(w);
        done();
        // another tier was asked for while this one was being built
        if (wanted !== tier) change();
      } catch (e) {
        settle = null;
        reject(e);
      }
    }, 0);
  });
  // A lost context is not restored here: the scene stops, and the owner goes back to its pictures
  // (it may try once more with a new canvas).
  const onContextLost = () => fail('WebGL context lost');
  canvas.addEventListener('webglcontextlost', onContextLost);

  return {
    ready,
    /** Where the camera should be on its way, 0..1. Only stored; frame() moves towards it. */
    setProgress(p) {
      state.target = clamp(Number(p) || 0, 0, 1);
    },
    /** Where the visitor looks, -1..1 each way: turns the view by a degree or two. Only stored. */
    setPointer(x, y) {
      state.aimX = clamp(Number(x) || 0, -1, 1);
      state.aimY = clamp(Number(y) || 0, -1, 1);
    },
    /**
     * Draws one frame. time and dt in seconds, from the owner's clock; dt is the real time since the
     * last frame, however long (the camera's follow is stable for any step). dt = Infinity jumps to
     * the stored values and leaves out everything that lives in time: the same call always gives
     * the same picture. The first frame after `ready` jumps too: a visitor who arrives in the middle
     * of the journey is not flown there from its beginning.
     */
    frame(time = 0, dt = 0) {
      if (!world || disposed || lost) return;
      const still = dt === Infinity;
      if (state.dirty) applySize();
      const k = still || state.shown < 0 ? 1 : 1 - Math.exp(-Math.max(0, dt) * FOLLOW);
      state.shown = state.shown < 0 ? state.target : state.shown + (state.target - state.shown) * k;
      if (Math.abs(state.target - state.shown) < 2e-5) state.shown = state.target;
      const kl = still ? 1 : 1 - Math.exp(-Math.max(0, dt) * 2.2);
      state.lookX += ((still ? 0 : state.aimX) - state.lookX) * kl;
      state.lookY += ((still ? 0 : state.aimY) - state.lookY) * kl;
      draw(time, still);
      if (!still && !steady) measure(performance.now());
    },
    /**
     * The owner will not ask for frames for a while (the scene is out of sight, the tab is hidden):
     * the gap that follows is a pause, not a slow frame.
     */
    rest() {
      gov.last = 0;
    },
    /**
     * Draws one frame at the stored progress and waits until the graphics card has really finished
     * it. Returns how long that took, in milliseconds: the owner times a few of these, unseen,
     * before it shows the canvas, and chooses a plainer tier or its pictures if they are too slow.
     */
    probe() {
      if (!world || disposed || lost) return Infinity;
      const gl = renderer.getContext();
      if (state.dirty) applySize();
      state.shown = state.target;
      const t0 = performance.now();
      draw(state.time, true);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      return performance.now() - t0;
    },
    /**
     * How the frames are going: the pixel ratio and its floor for this window, the average time
     * between frames and the display's own beat (0 until it is known). `floored` with a slow
     * average means that fewer pixels can no longer help, and a plainer tier is the owner's call.
     */
    load() {
      const max = ceiling();
      return {
        ratio: state.ratio,
        floor: max * FLOOR,
        floored: state.ratio <= max * FLOOR + 0.011,
        avg: gov.avg,
        period: gov.period,
        capped: gov.capped,
      };
    },
    /** The size of the canvas in CSS pixels and the device's pixel ratio; the drawing buffer follows. */
    resize(width, height, pixelRatio = 1) {
      const wd = Math.max(1, Math.floor(width)),
        ht = Math.max(1, Math.floor(height)),
        dpr = Math.max(0.5, Number(pixelRatio) || 1);
      if (wd === state.width && ht === state.height && dpr === state.dpr) return;
      Object.assign(state, { width: wd, height: ht, dpr, dirty: true });
      // what was learnt about the resolution belonged to the old size
      Object.assign(gov, { lid: 0, trial: null, capped: false, slow: 0, fast: 0, warm: 20 });
      state.ratio = ceiling();
      // A canvas that changes size is cleared. If a frame is on show it is drawn again at once,
      // at the new size: the clock's next call may come after the browser has painted.
      if (world && !disposed && !lost && state.shown >= 0 && state.frames > 0) {
        applySize();
        draw(state.time, state.still);
      }
    },
    /**
     * Changes the tier. The new scene is built piece by piece while the old one goes on being drawn,
     * and takes its place between two frames: there is never an empty canvas. The promise resolves
     * with true when the new tier is the one being drawn, with false if it was given up.
     */
    setQuality(q) {
      const next = TIERS[q];
      if (!next || disposed || lost) return Promise.resolve(false);
      if (next === wanted) return Promise.resolve(next === tier);
      wanted = next;
      changing?.(false);
      return new Promise((resolve) => {
        changing = resolve;
        // Before the first scene stands there is nothing to replace: it will be asked for when it does.
        if (world) change();
      });
    },
    /** Frees everything. May be called at any time, also before `ready` has resolved. */
    dispose() {
      if (disposed) return;
      disposed = true;
      building++;
      changing?.(false);
      changing = null;
      canvas.removeEventListener('webglcontextlost', onContextLost);
      if (world) dropWorld(world);
      world = null;
      if (assets) {
        assets.textures.dispose();
        assets.env.dispose();
        assets.white.dispose();
      }
      assets = null;
      tiny?.dispose();
      if (renderer) {
        renderer.renderLists.dispose();
        // The canvas may be given to a new journey later (motion switched off and on again): leave its
        // context as a new renderer expects to find it.
        renderer.resetState();
        renderer.dispose();
      }
    },
    /** For the stand only: numbers of the last frame (all passes), and what the scene holds. */
    stats() {
      if (!world) return null;
      let triangles = 0,
        meshes = 0;
      const parts = {};
      world.scene.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        const g = o.geometry;
        const n = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
        triangles += n;
        const key = o.parent && o.parent.parent && o.parent.parent.name ? o.parent.parent.name : o.parent ? o.parent.name : '';
        parts[key] = (parts[key] || 0) + Math.round(n);
        parts[`${key}/${o.name}`] = Math.round(n);
        meshes++;
      });
      return {
        quality: tier.name,
        drawn: renderer.info.render.triangles,
        calls: renderer.info.render.calls,
        sceneTriangles: Math.round(triangles),
        meshes,
        parts,
        ratio: state.ratio,
        programs: renderer.info.programs.length,
        longest: Math.round(state.longest),
      };
    },
    /** For the stand only: look from anywhere. { pos, at, fov, ev, focus, f, air } or null to return to the journey. */
    inspect(view) {
      state.override = view;
    },
  };
}
