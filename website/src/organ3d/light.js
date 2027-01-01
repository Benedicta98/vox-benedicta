// Light design. One motivated key per act:
//   1. the front: late sun through a high window on the left (a spot with a soft-edged pool of light; the
//      window's own stencil only parts the light in the air),
//   2. inside: the same sun, but only what squeezes between the front pipes and through the carving,
//   3. the console: the small lamp on the music desk.
// Everything else (a cool rim from the right, what the lit floor and the lit boards throw back, a
// breath of sky) only keeps the shadows from closing completely: key to fill stays above 8 to 1.
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DepthTexture,
  DirectionalLight,
  HemisphereLight,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  PMREMGenerator,
  PointLight,
  Points,
  RedFormat,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import { rng } from './util.js';
import { FLOOR_SUN, KEY, PLAN } from './plan.js';
import { LAMP } from './console.js';

// ---------------------------------------------------------------- what the metal reflects
//
// Polished pipes are vertical mirrors: across the visible half of a pipe the reflection sweeps once
// round the whole horizon. What they show is therefore the church itself, and a believable church
// in the reflections matters more than any other single thing for the tin to look real. Each map is
// a small analytic picture painted on the inside of a sphere and prefiltered once. Directions:
// azimuth 0 looks down the nave (+z), +90 is the right wall, 180 is behind the organ.

const ENV_COMMON = /* glsl */ `
  varying vec3 vDir;
  float box( vec2 ae, vec2 c, vec2 h, float soft ) {
    vec2 d = abs( ae - c ) - h;
    return ( 1.0 - smoothstep( 0.0, soft, d.x ) ) * ( 1.0 - smoothstep( 0.0, soft, d.y ) );
  }
  float spot( vec2 ae, vec2 c, float r ) {
    vec2 d = ae - c;
    return exp( - dot( d, d ) / ( r * r ) );
  }`;

const ENV_CHURCH = /* glsl */ `
  ${ENV_COMMON}
  void main() {
    vec3 d = normalize( vDir );
    float az = degrees( atan( d.x, d.z ) );
    float el = degrees( asin( clamp( d.y, -1.0, 1.0 ) ) );
    vec2 ae = vec2( az, el );
    // Everything behind the plane of the front is the organ itself: as good as black.
    float nave = 1.0 - smoothstep( 80.0, 112.0, abs( az ) );
    // vault: nearly black, a little cooler than the walls
    vec3 c = vec3( 0.006, 0.008, 0.012 ) * mix( 0.2, 1.0, nave );
    // nave walls in dim, diffuse light; the arcade is a row of darker piers before them
    float wall = smoothstep( -12.0, 0.0, el ) * ( 1.0 - smoothstep( 22.0, 62.0, el ) );
    float piers = 0.55 + 0.45 * smoothstep( 0.25, 0.4, abs( fract( abs( az ) / 19.0 + 0.2 ) - 0.5 ) );
    c += vec3( 0.02, 0.018, 0.016 ) * wall * nave * piers;
    // the splays and the wall round the lit windows glow softly: this gives the pipes a broad,
    // soft band round the hard image of the window
    c += vec3( 0.055, 0.045, 0.032 ) * spot( ae, vec2( -30.0, 24.0 ), 22.0 ) * nave;
    c += vec3( 0.02, 0.03, 0.05 ) * spot( ae, vec2( 70.0, 24.0 ), 26.0 ) * nave;
    // floor, with the patch where the window light lands
    float fl = 1.0 - smoothstep( -16.0, -3.0, el );
    c = mix( c, vec3( 0.012, 0.011, 0.010 ) * mix( 0.2, 1.0, nave ), fl );
    c += vec3( 0.3, 0.25, 0.18 ) * fl * spot( ae, vec2( -10.0, -38.0 ), 22.0 ) * 0.5 * nave;
    // three tall lancets on the left: the nearest is the one the key light comes through. They
    // reach low, so that a pipe seen from the aisle still finds them.
    vec3 warm = vec3( 1.0, 0.86, 0.66 );
    c += warm * 5.2 * box( ae, vec2( -20.0, 26.0 ), vec2( 3.4, 21.0 ), 2.0 );
    c += warm * 2.4 * box( ae, vec2( -44.0, 24.0 ), vec2( 3.0, 18.0 ), 2.0 );
    c += warm * 1.2 * box( ae, vec2( -66.0, 21.0 ), vec2( 2.4, 15.0 ), 2.0 );
    // cooler windows on the shaded right wall: the second edge of every pipe
    vec3 cool = vec3( 0.46, 0.64, 1.0 );
    c += cool * 2.6 * box( ae, vec2( 62.0, 25.0 ), vec2( 3.4, 19.0 ), 2.0 );
    c += cool * 1.3 * box( ae, vec2( 84.0, 23.0 ), vec2( 2.8, 16.0 ), 2.0 ) * nave;
    c += cool * 0.9 * box( ae, vec2( 40.0, 27.0 ), vec2( 3.0, 19.0 ), 2.0 );
    // far end of the nave: dusk in the east windows, candles
    c += vec3( 0.2, 0.32, 0.6 ) * 0.5 * box( ae, vec2( 0.0, 8.0 ), vec2( 2.2, 5.0 ), 1.5 );
    vec3 flame = vec3( 1.0, 0.56, 0.2 );
    c += flame * 4.0 * spot( ae, vec2( 6.0, -1.5 ), 1.4 );
    c += flame * 3.0 * spot( ae, vec2( -5.0, -1.0 ), 1.2 );
    gl_FragColor = vec4( c, 1.0 );
  }`;

// Inside the case there is no church to reflect: darkness, the warm boards where the light lands,
// and the bright slits between the front pipes.
const ENV_INSIDE = /* glsl */ `
  ${ENV_COMMON}
  void main() {
    vec3 d = normalize( vDir );
    float az = degrees( atan( d.x, d.z ) );
    float el = degrees( asin( clamp( d.y, -1.0, 1.0 ) ) );
    vec3 c = vec3( 0.005, 0.0045, 0.004 );
    c += vec3( 0.008, 0.009, 0.012 ) * smoothstep( 35.0, 80.0, el );
    c += vec3( 0.11, 0.075, 0.042 ) * ( 1.0 - smoothstep( -60.0, -12.0, el ) ) * ( 1.0 - smoothstep( 30.0, 110.0, abs( az ) ) );
    float front = ( 1.0 - smoothstep( 40.0, 80.0, abs( az ) ) ) * smoothstep( -30.0, -10.0, el ) * ( 1.0 - smoothstep( 25.0, 50.0, el ) );
    float slit = smoothstep( 0.7, 0.95, abs( fract( az / 6.0 ) * 2.0 - 1.0 ) );
    c += vec3( 1.0, 0.86, 0.66 ) * 4.0 * front * ( 0.03 + slit ) * ( 1.0 - 0.5 * smoothstep( -40.0, 20.0, az ) );
    gl_FragColor = vec4( c, 1.0 );
  }`;

/** Both reflection rooms, prefiltered. Made once per journey. A generator: it yields between the two. */
export function* buildEnvironments(renderer) {
  const pmrem = new PMREMGenerator(renderer);
  const geo = new SphereGeometry(10, 48, 24);
  const targets = [];
  const make = (fragmentShader) => {
    const scene = new Scene();
    const mat = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader,
    });
    scene.add(new Mesh(geo, mat));
    const rt = pmrem.fromScene(scene, 0, 0.1, 50);
    mat.dispose();
    targets.push(rt);
    return rt.texture;
  };
  const church = make(ENV_CHURCH);
  yield;
  const inside = make(ENV_INSIDE);
  geo.dispose();
  pmrem.dispose();
  return { church, inside, dispose: () => targets.forEach((t) => t.dispose()) };
}

// ---------------------------------------------------------------- lamps

const col = (r, g, b) => new Color().setRGB(r, g, b);

export function buildLights(scene, tier, textures) {
  // The sun through the window. It is the first spot light of the scene: the material hook and the
  // air both take its matrix, and three puts lights that cast shadows and carry a map first.
  // Its edge is that of the pool of light (the map), so the cone itself ends hard, outside it.
  const key = new SpotLight(col(1.0, 0.8, 0.54), 3.0, 0, KEY.angle, 0.06, 0);
  key.name = 'key';
  key.position.fromArray(KEY.position);
  key.target.position.fromArray(KEY.target);
  key.map = textures.sun;
  key.castShadow = tier.shadows;
  // The map size must never be zero, even on the tier that renders no shadow map: three takes the
  // aspect of the light's camera from it, and that camera also projects the pool of light, the
  // light in the air and the baked mask.
  const size = tier.keyShadow || 1024;
  key.shadow.mapSize.set(size, size);
  key.shadow.camera.near = 9;
  key.shadow.camera.far = 34;
  key.shadow.bias = -0.00022;
  key.shadow.normalBias = tier.keyShadow >= 4096 ? 0.008 : 0.014;
  key.shadow.radius = tier.keyShadow >= 4096 ? 1.8 : 1.4;
  scene.add(key, key.target);

  // The lamp on the music desk: a tube under a brass trough, the only source of the third act.
  const lampPos = new Vector3(LAMP.x, LAMP.y - 0.02, LAMP.z - 0.005);
  // A warm lamp, but not an amber one: ivory under it must stay ivory, and paper paper.
  const lamp = new SpotLight(col(1.0, 0.77, 0.53), 1.6, 5, 1.08, 0.75, 2);
  lamp.name = 'lamp';
  lamp.position.copy(lampPos);
  lamp.target.position.set(0, 0.86, 0.38);
  lamp.castShadow = tier.lampShadow > 0;
  if (lamp.castShadow) {
    lamp.shadow.mapSize.set(tier.lampShadow, tier.lampShadow);
    lamp.shadow.camera.near = 0.03;
    lamp.shadow.camera.far = 4;
    lamp.shadow.bias = -0.0008;
    lamp.shadow.normalBias = 0.0015;
    lamp.shadow.radius = 2.5;
  }
  scene.add(lamp, lamp.target);

  // The lit keys and the open score throw the lamp's light back up: without this soft return the
  // stop jambs beside the keys would be black holes.
  const keysBounce = new PointLight(col(1.0, 0.8, 0.6), 0.18, 1.9, 2);
  keysBounce.position.set(0, 1.08, 0.46);
  scene.add(keysBounce);

  // Sun lying on the nave floor, across the aisle before the dais: gives the wide shot a ground to
  // stand on, and the pews something to be dark against. (The low tier has the same patch as a
  // picture laid on the stones: room.js.)
  let floorSun = null;
  if (tier.floorSun) {
    floorSun = new SpotLight(col(1.0, 0.84, 0.62), 1.5, 0, FLOOR_SUN.angle, 0.3, 0);
    floorSun.position.fromArray(FLOOR_SUN.position);
    floorSun.target.position.fromArray(FLOOR_SUN.target);
    floorSun.map = textures.floorCookie;
    scene.add(floorSun, floorSun.target);
  }

  // Cool light from the right wall's windows: it only draws the second edge of things.
  const rim = new DirectionalLight(col(0.46, 0.64, 1.0), 0.26);
  rim.name = 'rim';
  rim.position.set(11, 7.5, 2.2);
  rim.target.position.set(0, 4.5, 0);
  rim.castShadow = tier.rimShadow > 0;
  if (rim.castShadow) {
    rim.shadow.mapSize.set(tier.rimShadow, tier.rimShadow);
    const c = rim.shadow.camera;
    c.left = -6;
    c.right = 6;
    c.top = 6;
    c.bottom = -6;
    c.near = 1;
    c.far = 26;
    rim.shadow.bias = -0.0006;
    rim.shadow.normalBias = 0.02;
    rim.shadow.radius = 2;
  }
  scene.add(rim, rim.target);

  // What the lit surfaces give back. The walkboard behind the front pipes, where the sun lands
  // between the feet, glows up against the first ranks; the dais before the case lifts the panels
  // of the lower case out of the dark from below.
  // (Kept low and short: it is a return, not a lamp. Anything stronger fills the ranks evenly, and
  // the inside of an organ lit evenly is a model, not a place.)
  const boards = new PointLight(col(1.0, 0.7, 0.42), 0.26, 2.6, 2);
  boards.position.set(-0.9, PLAN.toeY + 0.2, -0.45);
  scene.add(boards);
  if (tier.shadows) {
    const boards2 = new PointLight(col(1.0, 0.7, 0.42), 0.2, 2.6, 2);
    boards2.position.set(1.3, PLAN.toeY + 0.2, -0.45);
    scene.add(boards2);
  }
  let dais = null;
  if (tier.floorSun) {
    // (held well above the stones: a point close to a surface paints a hot disc on it)
    dais = new PointLight(col(1.0, 0.76, 0.5), 2.2, 8, 2);
    dais.position.set(-1.3, 1.5, 3.6);
    scene.add(dais);
  }

  const sky = new HemisphereLight(col(0.24, 0.32, 0.5), col(0.16, 0.12, 0.08), 0.07);
  scene.add(sky);

  // Nothing that casts a shadow ever moves: every map is rendered once, when the build asks for it
  // (index.js bakes them one light at a time), and never again.
  const casting = [key, lamp, rim].filter((l) => l.castShadow);
  for (const l of casting) l.shadow.autoUpdate = false;

  const base = { key: key.intensity, lamp: lamp.intensity };
  return {
    key,
    lamp,
    rim,
    sky,
    lampPos,
    casting,
    /**
     * `breath` and `flicker` are the slow life of the light: thin cloud passing the sun, a lamp that
     * is not quite steady. `dawn` (0..1) is how far the sun has found the front at the start of the journey.
     */
    set(breath, flicker, dawn = 1, atConsole = 0) {
      key.intensity = base.key * (1 + 0.035 * breath) * dawn;
      lamp.intensity = base.lamp * (1 + 0.012 * flicker);
      // At the console the sun is far above; what is left in the shadows there is the dusk of the nave, and it is cool.
      sky.intensity = 0.07 + 0.09 * atConsole;
    },
    dispose() {
      for (const l of [key, lamp, rim]) if (l.shadow && l.shadow.map) l.shadow.map.dispose();
      for (const l of [key, lamp, rim, floorSun]) if (l && l.shadow) l.shadow.dispose();
    },
  };
}

// ---------------------------------------------------------------- the key light's own view

/**
 * The scene as the key light sees it, rendered once. On the tiers with shadow maps this is a depth
 * map for the shafts in the air (the surfaces use three's own shadow maps); on the low tier it is
 * a plain black-and-white silhouette of the organ front, which stands in for shadows both in the
 * air and on the surfaces inside the case: the same slivers of light, at the price of one texture.
 */
export function bakeKeyView(renderer, scene, lights, tier, shared) {
  const { key } = lights;
  scene.updateMatrixWorld(true);
  key.shadow.updateMatrices(key);
  shared.uKeyMatrix.value.copy(key.shadow.matrix);

  const hidden = [];
  const size = tier.fogDepth;
  let target;
  const prevEnabled = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  if (tier.shadows) {
    // Only the depth is wanted. three gives every target a colour picture of the same size, so it
    // gets the smallest there is: one byte a pixel.
    target = new WebGLRenderTarget(size, size, { format: RedFormat, depthTexture: new DepthTexture(size, size, UnsignedIntType) });
    target.texture.minFilter = target.texture.magFilter = NearestFilter;
    target.depthTexture.minFilter = target.depthTexture.magFilter = NearestFilter;
    scene.traverse((o) => {
      if ((o.isPoints || !o.castShadow) && (o.isMesh || o.isPoints) && o.visible) {
        o.visible = false;
        hidden.push(o);
      }
    });
    scene.overrideMaterial = new MeshBasicMaterial({ colorWrite: false });
  } else {
    target = new WebGLRenderTarget(size, size, { depthBuffer: true });
    target.texture.minFilter = target.texture.magFilter = LinearFilter;
    scene.traverse((o) => {
      if ((o.isMesh || o.isPoints) && o.visible && !o.userData.front) {
        o.visible = false;
        hidden.push(o);
      }
    });
    scene.overrideMaterial = new MeshBasicMaterial({ color: 0x000000 });
  }
  const prevTarget = renderer.getRenderTarget();
  const prevColor = renderer.getClearColor(new Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(target);
  renderer.setClearColor(0xffffff, 1);
  renderer.clear();
  renderer.render(scene, key.shadow.camera);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevColor, prevAlpha);
  scene.overrideMaterial.dispose();
  scene.overrideMaterial = null;
  renderer.shadowMap.enabled = prevEnabled;
  for (const o of hidden) o.visible = true;
  if (!tier.shadows) shared.uKeyMask.value = target.texture;
  return { target, texture: tier.shadows ? target.depthTexture : target.texture };
}

// ---------------------------------------------------------------- dust

/**
 * Motes that only show where light passes through them: in the window beam (each asks the key
 * light's view whether it stands in a shaft) and under the lamp. Few, small, never outside the
 * light: brighter or more of them and the air turns to snow.
 *
 * With `post` (the tier that has a lens) they are drawn after the depth of field, each as a disc
 * as wide as the lens would blur it at its distance, and they test themselves against the scene's
 * depth; otherwise they are ordinary points inside the scene.
 */
export function buildDust(tier, shared, lights, keyView, textures) {
  const rand = rng(2024);
  const n = tier.dust;
  const pos = new Float32Array(n * 3),
    seed = new Float32Array(n * 4);
  const keyPos = new Vector3().fromArray(KEY.position),
    keyAt = new Vector3().fromArray(KEY.target);
  const dir = new Vector3().subVectors(keyPos, keyAt).normalize();
  const side = new Vector3().crossVectors(dir, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(side, dir).normalize();
  const v = new Vector3();
  for (let i = 0; i < n; i++) {
    const r = rand();
    if (r < 0.46) {
      // along the shafts in front of the organ
      v.copy(keyAt)
        .addScaledVector(dir, 0.3 + rand() * rand() * 11)
        .addScaledVector(side, (rand() - 0.5) * 7)
        .addScaledVector(up, (rand() - 0.5) * 7);
    } else if (r < 0.84) {
      // inside the case
      v.set((rand() - 0.5) * 2 * (PLAN.halfW - 0.2), PLAN.toeY + 0.15 + rand() * 3.2, -0.12 - rand() * 2.4);
    } else {
      // round the lamp
      v.copy(lights.lampPos).add(new Vector3((rand() - 0.5) * 1.5, -0.75 + rand() * 0.8, (rand() - 0.5) * 1.3 + 0.2));
    }
    pos.set([v.x, v.y, v.z], i * 3);
    seed.set([rand(), rand(), rand(), rand()], i * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(pos, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 4));
  const post = !!tier.dof;
  const defines = {};
  if (post) defines.DUST_POST = 1;
  if (tier.shadows) defines.KEY_DEPTH = 1;
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: !post,
    blending: AdditiveBlending,
    defines,
    uniforms: {
      uTime: shared.uTime,
      uKeyMatrix: shared.uKeyMatrix,
      uGate: shared.uGate,
      tKey: { value: keyView.texture },
      tCookie: { value: textures.cookie },
      uLampPos: { value: lights.lampPos.clone() },
      uLens: shared.uLens, // x: focus distance, y: blur diameter in pixels per unit of |1/focus - 1/distance|, z: pixels per metre at distance 1
      uAmount: { value: 1 },
      tDepth: { value: null },
      uViewport: { value: new Vector2(1, 1) },
      uNearFar: { value: new Vector2(0.05, 90) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform mat4 uKeyMatrix;
      uniform vec4 uGate;
      uniform sampler2D tKey;
      uniform sampler2D tCookie;
      uniform vec3 uLampPos;
      uniform vec3 uLens;
      uniform float uAmount;
      varying vec3 vColor;
      varying float vDist;
      void main() {
        // a slow wander; at uTime = 0 (the photographs) every mote is at its seeded place
        vec3 p = position + 0.14 * vec3(
          sin( uTime * 0.11 + aSeed.x * 6.283 ) - sin( aSeed.x * 6.283 ),
          0.6 * ( sin( uTime * 0.07 + aSeed.y * 6.283 ) - sin( aSeed.y * 6.283 ) ),
          cos( uTime * 0.09 + aSeed.z * 6.283 ) - cos( aSeed.z * 6.283 ) );
        vec4 mv = viewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        float dist = max( 0.03, - mv.z );
        vDist = dist;

        vec4 lc = uKeyMatrix * vec4( p, 1.0 );
        vec3 l = lc.xyz / lc.w;
        float lit = step( 0.0, lc.w ) * step( 0.0, l.x ) * step( l.x, 1.0 ) * step( 0.0, l.y ) * step( l.y, 1.0 );
        lit *= texture2D( tCookie, l.xy ).r;
        #ifdef KEY_DEPTH
          lit *= step( l.z - 0.0008, texture2D( tKey, l.xy ).r );
        #else
          float inside = step( p.z, uGate.y ) * step( abs( p.x ), uGate.z ) * step( uGate.w, p.y );
          lit *= mix( 1.0, texture2D( tKey, l.xy ).r, inside );
        #endif
        vec3 toLamp = p - uLampPos;
        float lampD = length( toLamp );
        // under the trough only
        float lamp = 0.04 / ( 0.04 + lampD * lampD ) * ( 1.0 - smoothstep( -0.6, -0.15, toLamp.y / lampD ) );

        // a mote is a millimetre or so across; off the focal plane it swells to the lens's blur disc
        float phys = ( 0.0012 + 0.0016 * aSeed.y ) * uLens.z / dist;
        float size = phys;
        #ifdef DUST_POST
          float coc = uLens.y * abs( 1.0 / uLens.x - 1.0 / dist );
          size = sqrt( phys * phys + coc * coc );
        #endif
        float px = clamp( size, 1.6, 7.0 );
        gl_PointSize = px;
        // the same light spread over more pixels is dimmer
        float spread = ( phys * phys + 0.25 ) / ( px * px );
        float near = smoothstep( 0.08, 0.35, dist ) * ( 1.0 - smoothstep( 4.0, 11.0, dist ) );
        vColor = ( vec3( 1.0, 0.82, 0.58 ) * lit * 0.8 + vec3( 1.0, 0.64, 0.32 ) * lamp * 0.6 ) * uAmount * spread * near * ( 0.25 + 0.75 * aSeed.w * aSeed.w );
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vDist;
      #ifdef DUST_POST
        uniform sampler2D tDepth;
        uniform vec2 uViewport;
        uniform vec2 uNearFar;
      #endif
      void main() {
        float a = 1.0 - smoothstep( 0.3, 0.5, length( gl_PointCoord - 0.5 ) );
        #ifdef DUST_POST
          float d = texture2D( tDepth, gl_FragCoord.xy / uViewport ).x * 2.0 - 1.0;
          float sceneZ = 2.0 * uNearFar.x * uNearFar.y / ( uNearFar.y + uNearFar.x - d * ( uNearFar.y - uNearFar.x ) );
          a *= smoothstep( 0.0, 0.03, sceneZ - vDist );
        #endif
        gl_FragColor = vec4( vColor * a, 1.0 );
      }`,
  });
  const points = new Points(geometry, material);
  points.name = 'dust';
  points.frustumCulled = false;
  points.renderOrder = 10;
  return { points, material, post };
}
