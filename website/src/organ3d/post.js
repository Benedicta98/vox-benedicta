// The air, the lens and the film: everything between the rendered scene and the screen.
//
//   scene (linear light, multisampled, with its depth)
//     -> air        shafts of light by a short ray march through the key light's view, and in the
//                   same pass the darkness where surfaces meet (screen-space occlusion); reduced size
//     -> combine    scene x occlusion x transmittance + light in the air; the blur circle of a real
//                   lens for every pixel
//     -> lens       depth of field (high only), then the dust, each mote as wide as its own blur
//     -> glow       a soft halo round what is brighter than the film can hold: the lamp, the candles
//     -> film       exposure, a breath of distortion and fringing, vignette, tone curve, a grade
//                   whose blacks rest on the page colour, grain
//
// A small hand-written chain, so that each tier runs exactly the passes it can afford: the low tier
// goes scene -> air -> film.
import {
  BufferGeometry,
  Camera,
  Color,
  DepthTexture,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  Mesh,
  NearestFilter,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4( position.xy, 0.0, 1.0 );
  }`;

const DEPTH_FN = /* glsl */ `
  uniform vec2 uNearFar;
  float viewZ( float d ) {
    float z = d * 2.0 - 1.0;
    return 2.0 * uNearFar.x * uNearFar.y / ( uNearFar.y + uNearFar.x - z * ( uNearFar.y - uNearFar.x ) );
  }`;

// A colour a pass may go on working with. A value that is not a number (a graphics card may return one where
// another returns nought) ends as nought in its own pixel: let through, the blurs of the lens and the glow would
// spread it into a black square. The bits are asked, not the number: a compiler may take a comparison with such a
// value to be whatever makes the program shorter.
const SOUND_FN = /* glsl */ `
  float sound( float x ) { return ( floatBitsToUint( x ) & 0x7f800000u ) == 0x7f800000u ? 0.0 : clamp( x, 0.0, 24.0 ); }
  vec3 sound( vec3 c ) { return vec3( sound( c.r ), sound( c.g ), sound( c.b ) ); }`;

// ---------------------------------------------------------------- air and occlusion ----
const AIR_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform sampler2D tKey;
  uniform sampler2D tCookie;
  uniform mat4 uInvProj;
  uniform mat4 uInvView;
  uniform mat4 uKeyMatrix;
  uniform vec3 uCamPos;
  uniform vec3 uKeyPos;
  uniform vec3 uKeyColor;
  uniform vec3 uLampPos;
  uniform vec3 uLampColor;
  uniform vec4 uGate;
  uniform vec4 uFog; // x: density, y: extinction scale, z: boost inside the case, w: time
  uniform vec4 uAo; // x: strength, y: projection scale (uv per metre at distance 1), z: aspect, w: unused
  uniform vec2 uTexel; // one texel of the depth buffer
  uniform float uSeed;

  ${SOUND_FN}
  float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
  float insideCase( vec3 p ) {
    return step( p.z, uGate.y ) * step( abs( p.x ), uGate.z ) * step( uGate.w, p.y );
  }
  // (Lookups inside loops and branches name their level: derivatives are undefined there, and asking
  // for them makes some compilers unroll the whole loop. None of these pictures has smaller copies.)
  vec3 viewPos( vec2 uv ) {
    vec4 v = uInvProj * vec4( uv * 2.0 - 1.0, textureLod( tDepth, uv, 0.0 ).x * 2.0 - 1.0, 1.0 );
    return v.xyz / v.w;
  }

  #ifdef AO_TAPS
  // How much of the hemisphere above this point is closed by what lies near it (after McGuire's
  // scalable ambient obscurance). The radius grows with the distance, so a key sits in its gap in
  // the close shots and a pipe in its row in the wide ones.
  float occlusion( vec3 p, float jitter ) {
    vec3 px1 = viewPos( vUv + vec2( uTexel.x, 0.0 ) ) - p;
    vec3 px0 = p - viewPos( vUv - vec2( uTexel.x, 0.0 ) );
    vec3 py1 = viewPos( vUv + vec2( 0.0, uTexel.y ) ) - p;
    vec3 py0 = p - viewPos( vUv - vec2( 0.0, uTexel.y ) );
    // the smaller step on each axis: it stays on this surface at an edge
    vec3 n = normalize( cross( abs( px1.z ) < abs( px0.z ) ? px1 : px0, abs( py1.z ) < abs( py0.z ) ? py1 : py0 ) );
    float z = - p.z;
    float radius = clamp( 0.05 * z, 0.012, 0.42 );
    float r2 = radius * radius;
    vec2 ruv = radius * uAo.y / z * vec2( 1.0 / uAo.z, 1.0 );
    float sum = 0.0;
    for ( int i = 0; i < AO_TAPS; i ++ ) {
      float fi = ( float( i ) + 0.5 ) / float( AO_TAPS );
      float a = 6.2832 * ( fi * 2.6 + jitter );
      vec3 v = viewPos( vUv + vec2( cos( a ), sin( a ) ) * ruv * sqrt( fi ) ) - p;
      float vv = dot( v, v );
      float f = max( r2 - vv, 0.0 );
      sum += f * f * f * max( ( dot( v, n ) - 0.012 * z ) / ( vv + 1e-4 ), 0.0 );
    }
    return clamp( 1.0 - uAo.x * 5.0 * sum / ( r2 * r2 * r2 * float( AO_TAPS ) ), 0.0, 1.0 );
  }
  #endif

  void main() {
    float depth = texture2D( tDepth, vUv ).x;
    vec3 vp = viewPos( vUv );
    vec3 wp = ( uInvView * vec4( vp, 1.0 ) ).xyz;
    vec3 ray = wp - uCamPos;
    float dist = length( ray );
    vec3 rd = ray / dist;
    dist = min( dist, 34.0 );
    float stepLen = dist / float( STEPS );
    float jitter = ign( gl_FragCoord.xy + uSeed );
    vec3 acc = vec3( 0.0 );
    float trans = 1.0;
    // Dust throws most light forwards: shafts are strongest seen against the sun.
    float hgG = 0.6;
    for ( int i = 0; i < STEPS; i ++ ) {
      vec3 p = uCamPos + rd * ( ( float( i ) + jitter ) * stepLen );
      float inside = insideCase( p );
      float dens = uFog.x * ( 1.0 + uFog.z * inside );
      vec4 lc = uKeyMatrix * vec4( p, 1.0 );
      vec3 l = lc.xyz / lc.w;
      float lit = 0.0;
      if ( lc.w > 0.0 && l.x > 0.0 && l.x < 1.0 && l.y > 0.0 && l.y < 1.0 ) {
        lit = textureLod( tCookie, l.xy, 0.0 ).r;
        #ifdef KEY_DEPTH
          lit *= step( l.z - 0.0006, textureLod( tKey, l.xy, 0.0 ).x );
        #else
          lit *= mix( 1.0, textureLod( tKey, l.xy, 0.0 ).r, inside );
        #endif
      }
      #ifdef NOISE
        // the air is not evenly dusty: slow wisps, drifting
        dens *= 0.8 + 0.2 * sin( p.x * 1.3 + p.y * 0.7 + uFog.w * 0.05 ) * sin( p.z * 1.1 - p.y * 0.9 - uFog.w * 0.03 );
      #endif
      float c = dot( normalize( p - uKeyPos ), - rd );
      float hg = ( 1.0 - hgG * hgG ) / pow( 1.0 + hgG * hgG - 2.0 * hgG * c, 1.5 );
      // no light of its own: outside the beam the air adds nothing, so the blacks stay black
      acc += trans * dens * stepLen * uKeyColor * lit * mix( 1.0, hg, 0.72 ) * 0.25;
      trans *= exp( - dens * uFog.y * stepLen * lit );
    }
    // The lamp's glow in the air has a closed form along the ray; no marching.
    vec3 oc = uCamPos - uLampPos;
    float b = dot( oc, rd );
    float s = sqrt( max( 1e-4, dot( oc, oc ) + 0.02 - b * b ) );
    acc += uLampColor * ( atan( ( dist + b ) / s ) - atan( b / s ) ) / s * uFog.x;
    float shade = trans;
    #ifdef AO_TAPS
      if ( depth < 0.99999 ) shade *= occlusion( vp, jitter );
    #endif
    // no haze and no shade rather than a black patch, should one of them ever not be a number
    gl_FragColor = vec4( sound( acc ), 1.0 - sound( 1.0 - shade ) );
  }`;

// The march has one jittered ray per pixel; a depth-aware blur, run twice, hides the jitter without
// letting bright air bleed across the dark edge of a pipe.
const AIR_BLUR_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tAir;
  uniform sampler2D tDepth;
  uniform vec2 uDir;
  ${DEPTH_FN}
  void main() {
    float z0 = viewZ( texture2D( tDepth, vUv ).x );
    vec4 acc = vec4( 0.0 );
    float wsum = 0.0;
    for ( int i = -3; i <= 3; i ++ ) {
      vec2 uv = vUv + uDir * float( i );
      float z = viewZ( textureLod( tDepth, uv, 0.0 ).x );
      float w = exp( - float( i * i ) / 6.0 ) / ( 1.0 + abs( z - z0 ) * 8.0 / max( 0.05, z0 * 0.1 ) );
      acc += textureLod( tAir, uv, 0.0 ) * w;
      wsum += w;
    }
    gl_FragColor = acc / wsum;
  }`;

// The air is marched at reduced size. Enlarging it with plain interpolation would smear haze and
// occlusion across every edge, so each pixel takes them from the neighbours that lie at its own depth.
const AIR_UP_FN = /* glsl */ `
  uniform sampler2D tAir;
  uniform vec2 uAirSize;
  vec4 airAt( vec2 uv, float z0 ) {
    vec2 f = uv * uAirSize - 0.5;
    vec2 base = floor( f );
    vec2 w = f - base;
    vec4 acc = vec4( 0.0 );
    float wsum = 0.0;
    for ( int i = 0; i < 4; i ++ ) {
      vec2 o = vec2( float( i - ( i / 2 ) * 2 ), float( i / 2 ) );
      vec2 tuv = ( base + o + 0.5 ) / uAirSize;
      float z = viewZ( textureLod( tDepth, tuv, 0.0 ).x );
      vec2 bw = mix( 1.0 - w, w, o );
      float k = bw.x * bw.y / ( 0.02 + abs( z - z0 ) / max( 0.05, z0 * 0.1 ) );
      acc += textureLod( tAir, tuv, 0.0 ) * k;
      wsum += k;
    }
    return acc / max( wsum, 1e-5 );
  }`;

// ---------------------------------------------------------------- combine ----
const COMBINE_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform sampler2D tDepth;
  uniform vec3 uLens; // x: focus distance, y: blur diameter in pixels per unit of ( 1/focus - 1/distance ), z: largest radius
  ${DEPTH_FN}
  ${AIR_UP_FN}
  ${SOUND_FN}
  void main() {
    vec3 col = texture2D( tScene, vUv ).rgb;
    float z = viewZ( texture2D( tDepth, vUv ).x );
    vec4 air = airAt( vUv, z );
    // one bad pixel (a runaway highlight on a sliver) must not be smeared by the lens or the glow
    col = sound( col * air.a + air.rgb );
    // thin lens: the blur circle grows with the difference of the reciprocal distances; negative in front of the focus
    float coc = clamp( 0.5 * uLens.y * ( 1.0 / uLens.x - 1.0 / z ), - uLens.z, uLens.z );
    gl_FragColor = vec4( col, coc );
  }`;

// ---------------------------------------------------------------- depth of field ----
// One gather along a golden-angle spiral. A sample counts if its own blur disc is large enough to
// reach this pixel; samples from behind are held back so that a blurred background does not smear
// over a sharp edge in front of it.
const DOF_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform vec2 uTexel;
  uniform float uMaxCoc;
  uniform float uSeed;
  float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
  void main() {
    vec4 c = texture2D( tColor, vUv );
    float centre = abs( c.a );
    vec3 color = c.rgb;
    float tot = 1.0;
    float rot = ign( gl_FragCoord.xy + uSeed ) * 6.2832;
    for ( int i = 1; i <= TAPS; i ++ ) {
      float fi = float( i );
      float radius = sqrt( fi / float( TAPS ) ) * uMaxCoc;
      float ang = fi * 2.39996323 + rot;
      vec4 s = textureLod( tColor, vUv + vec2( cos( ang ), sin( ang ) ) * uTexel * radius, 0.0 );
      float size = abs( s.a );
      if ( s.a > c.a ) size = clamp( size, 0.0, centre * 2.0 );
      float m = smoothstep( radius - 0.5, radius + 0.5, size );
      color += mix( color / tot, s.rgb, m );
      tot += 1.0;
    }
    gl_FragColor = vec4( color / tot, 1.0 );
  }`;

// ---------------------------------------------------------------- glow ----
const BLOOM_DOWN_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tSrc;
  uniform vec2 uTexel;
  uniform float uThreshold; // < 0: plain downsample
  ${SOUND_FN}
  void main() {
    vec3 c = sound( texture2D( tSrc, vUv ).rgb ) * 4.0;
    c += sound( texture2D( tSrc, vUv + uTexel * vec2( 1.0, 1.0 ) ).rgb );
    c += sound( texture2D( tSrc, vUv + uTexel * vec2( -1.0, 1.0 ) ).rgb );
    c += sound( texture2D( tSrc, vUv + uTexel * vec2( 1.0, -1.0 ) ).rgb );
    c += sound( texture2D( tSrc, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb );
    c /= 8.0;
    if ( uThreshold >= 0.0 ) {
      // only what the film could not hold glows; the threshold sits above the brightest tin
      float l = max( c.r, max( c.g, c.b ) );
      float k = max( 0.0, l - uThreshold );
      c *= k / ( k + uThreshold * 0.5 ) / max( l, 1e-4 ) * min( l, uThreshold * 12.0 );
    }
    gl_FragColor = vec4( c, 1.0 );
  }`;

const BLOOM_UP_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tSrc; // the smaller, already blurred level
  uniform sampler2D tBase; // this level
  uniform vec2 uTexel;
  void main() {
    vec3 c = texture2D( tSrc, vUv + uTexel * vec2( 1.0, 1.0 ) ).rgb;
    c += texture2D( tSrc, vUv + uTexel * vec2( -1.0, 1.0 ) ).rgb;
    c += texture2D( tSrc, vUv + uTexel * vec2( 1.0, -1.0 ) ).rgb;
    c += texture2D( tSrc, vUv + uTexel * vec2( -1.0, -1.0 ) ).rgb;
    gl_FragColor = vec4( texture2D( tBase, vUv ).rgb + c * 0.25, 1.0 );
  }`;

// ---------------------------------------------------------------- film ----
const FILM_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tColor;
  uniform sampler2D tBloom;
  uniform float uExposure;
  uniform float uBloom;
  uniform float uAspect;
  uniform vec4 uFilm; // x: vignette, y: grain, z: seed, w: fringe
  uniform float uFade; // 1: the scene; 0: the page's own darkness

  // Uchimura's curve: a long straight section with a soft shoulder, so warm highlights roll off
  // to ivory instead of clipping to white.
  vec3 film( vec3 x ) {
    const float P = 1.0, a = 1.0, m = 0.22, l = 0.4, c = 1.33, b = 0.0;
    float l0 = ( ( P - m ) * l ) / a;
    float S0 = m + l0;
    float S1 = m + a * l0;
    float C2 = ( a * P ) / ( P - S1 );
    float CP = - C2 / P;
    vec3 w0 = 1.0 - smoothstep( 0.0, m, x );
    vec3 w2 = step( m + l0, x );
    vec3 w1 = 1.0 - w0 - w2;
    vec3 T = m * pow( x / m, vec3( c ) ) + b;
    vec3 S = P - ( P - S1 ) * exp( CP * ( x - S0 ) );
    vec3 L = m + a * ( x - m );
    return T * w0 + L * w1 + S * w2;
  }
  float hash12( vec2 p ) {
    vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
    p3 += dot( p3, p3.yzx + 33.33 );
    return fract( ( p3.x + p3.y ) * p3.z );
  }
  #ifdef INLINE_COMBINE
    uniform sampler2D tDepth;
    ${DEPTH_FN}
    ${AIR_UP_FN}
  #endif
  ${SOUND_FN}
  vec3 fetch( vec2 uv ) {
    #ifdef INLINE_COMBINE
      vec4 air = airAt( uv, viewZ( texture2D( tDepth, uv ).x ) );
      return sound( texture2D( tColor, uv ).rgb * air.a + air.rgb );
    #else
      return sound( texture2D( tColor, uv ).rgb );
    #endif
  }
  void main() {
    vec2 q = vUv - 0.5;
    vec2 qa = vec2( q.x * uAspect, q.y );
    float r2 = dot( qa, qa );
    #ifdef LENS
      // a breath of barrel distortion, and the colours part by a fraction of a pixel towards the corners
      vec2 uv = 0.5 + q * ( 1.0 + 0.02 * r2 - 0.011 );
      vec2 fr = q * r2 * uFilm.w;
      vec3 col = vec3( fetch( uv + fr ).r, fetch( uv ).g, fetch( uv - fr ).b );
    #else
      vec2 uv = vUv;
      vec3 col = fetch( uv );
    #endif
    col *= uExposure;
    col += texture2D( tBloom, uv ).rgb * uBloom * vec3( 1.0, 0.93, 0.85 );
    col *= 1.0 - uFilm.x * smoothstep( 0.08, 1.05, r2 * 1.55 );
    col *= uFade;

    col = film( max( col, 0.0 ) );
    // The toe: what little light the darkest corners hold is let go, so that black is black. A church
    // at dusk photographs like this; a veil of grey over the shadows is what says "rendered".
    col = max( col - 0.0034, 0.0 ) * 1.0034;
    // Grade: shadows lean to the blue-black of the site, highlights stay warm.
    float luma = dot( col, vec3( 0.2126, 0.7152, 0.0722 ) );
    col = mix( vec3( luma ), col, 0.94 );
    col *= mix( vec3( 0.9, 0.98, 1.12 ), vec3( 1.04, 1.0, 0.94 ), smoothstep( 0.0, 0.16, luma ) );
    // the black point is the page colour, #07090b: the frame has no edge against the page
    const vec3 page = vec3( 0.00037, 0.00064, 0.001 ); // 7, 9 and 11 of 255, through the 2.2 curve below
    col = col * ( 1.0 - page ) + page;

    col = pow( max( col, 0.0 ), vec3( 1.0 / 2.2 ) );
    // Grain, strongest in the mid-tones; it also hides banding in the dark gradients.
    vec2 gp = gl_FragCoord.xy + uFilm.z;
    float n = hash12( gp ) + hash12( gp * 1.37 + 17.0 ) - 1.0;
    float gl = dot( col, vec3( 0.3333 ) );
    col += n * uFilm.y * ( 0.3 + 0.7 * smoothstep( 0.0, 0.3, gl ) * ( 1.0 - 0.6 * smoothstep( 0.5, 1.0, gl ) ) );
    gl_FragColor = vec4( col, 1.0 );
  }`;

// How far red and blue part company, as a fraction of the frame per unit of (distance from centre)
// cubed: about two thirds of a pixel in the corners of a 1600 px frame. It softens the corners the
// way glass does; it must never draw coloured outlines.
const FRINGE = 0.0008;

function pass(fragmentShader, uniforms, defines = {}) {
  return new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false });
}

export function createPipeline(renderer, tier, shared, lights, keyView, textures) {
  // Light stays in half floats all the way to the film (index.js refuses a device that cannot draw into them).
  const type = HalfFloatType;
  // As many samples as the tier asks for, if the device multisamples this format that far.
  const gl = renderer.getContext();
  const offered = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
  const samples = Math.min(tier.msaa, offered && offered.length ? Math.max(...offered) : 0);
  // one triangle that covers the screen
  const tri = new Mesh(new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
  tri.frustumCulled = false;
  const quadScene = new Scene();
  quadScene.add(tri);
  const quadCam = new Camera();
  const dustScene = new Scene();

  const rt = (w, h) => {
    const t = new WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type, depthBuffer: false });
    t.texture.minFilter = t.texture.magFilter = LinearFilter;
    t.texture.generateMipmaps = false;
    return t;
  };

  let W = 2,
    H = 2;
  let scene = null,
    airA = null,
    airB = null,
    combine = null,
    dof = null,
    down = [],
    up = [];
  const all = () => [scene, airA, airB, combine, dof, ...down, ...up].filter(Boolean);

  const nearFar = new Vector2(0.05, 90);
  const lens = new Vector3(5, 0, 11);
  const airSize = new Vector2(1, 1);
  const airDefs = { STEPS: tier.fogSteps };
  if (tier.fogNoise) airDefs.NOISE = 1;
  if (tier.shadows) airDefs.KEY_DEPTH = 1;
  if (tier.ao) airDefs.AO_TAPS = tier.ao;

  const mAir = pass(
    AIR_FRAG,
    {
      tDepth: { value: null },
      tKey: { value: keyView.texture },
      tCookie: { value: textures.cookie },
      uInvProj: { value: new Matrix4() },
      uInvView: { value: new Matrix4() },
      uKeyMatrix: shared.uKeyMatrix,
      uCamPos: { value: new Vector3() },
      uKeyPos: { value: lights.key.position.clone() },
      uKeyColor: { value: new Color() },
      uLampPos: { value: lights.lampPos.clone() },
      uLampColor: { value: new Color() },
      uGate: shared.uGate,
      uFog: { value: new Vector4(0.02, 0.5, 1.2, 0) },
      uAo: { value: new Vector4(1, 1, 1, 0) },
      uTexel: { value: new Vector2() },
      uSeed: { value: 0 },
    },
    airDefs,
  );
  const mAirBlur = pass(AIR_BLUR_FRAG, {
    tAir: { value: null },
    tDepth: { value: null },
    uDir: { value: new Vector2() },
    uNearFar: { value: nearFar },
  });
  const mCombine = pass(COMBINE_FRAG, {
    tScene: { value: null },
    tDepth: { value: null },
    tAir: { value: null },
    uNearFar: { value: nearFar },
    uLens: { value: lens },
    uAirSize: { value: airSize },
  });
  const mDof = pass(
    DOF_FRAG,
    { tColor: { value: null }, uTexel: { value: new Vector2() }, uMaxCoc: { value: 16 }, uSeed: { value: 0 } },
    { TAPS: tier.dof || 1 },
  );
  const mDown = pass(BLOOM_DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() }, uThreshold: { value: -1 } });
  const mUp = pass(BLOOM_UP_FRAG, { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new Vector2() } });
  const filmDefs = {};
  if (tier.lens) filmDefs.LENS = 1;
  if (!tier.combine) filmDefs.INLINE_COMBINE = 1;
  const mFilm = pass(
    FILM_FRAG,
    {
      tColor: { value: null },
      tBloom: { value: null },
      tAir: { value: null },
      tDepth: { value: null },
      uExposure: { value: 1 },
      uBloom: { value: 0.5 },
      uAspect: { value: 1 },
      uFilm: { value: new Vector4(0.42, 0.028, 0, FRINGE) },
      uFade: { value: 1 },
      uNearFar: { value: nearFar },
      uAirSize: { value: airSize },
    },
    filmDefs,
  );

  function draw(material, target) {
    tri.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  /** w, h: the drawing buffer in device pixels. */
  function setSize(w, h) {
    w = Math.max(2, w | 0);
    h = Math.max(2, h | 0);
    if (w === W && h === H && scene) return;
    W = w;
    H = h;
    for (const t of all()) t.dispose();
    scene = new WebGLRenderTarget(W, H, { type, samples, depthBuffer: true, depthTexture: new DepthTexture(W, H) });
    scene.texture.minFilter = scene.texture.magFilter = LinearFilter;
    scene.depthTexture.minFilter = scene.depthTexture.magFilter = NearestFilter;
    airA = rt(W / tier.fogScale, H / tier.fogScale);
    airB = rt(W / tier.fogScale, H / tier.fogScale);
    airSize.set(airA.width, airA.height);
    combine = tier.combine ? rt(W, H) : null;
    dof = tier.dof ? rt(W, H) : null;
    down = [];
    up = [];
    for (let i = 0; i < tier.bloomLevels; i++) {
      const s = 2 ** (i + 1);
      down.push(rt(W / s, H / s));
      if (i < tier.bloomLevels - 1) up.push(rt(W / s, H / s));
    }
  }

  /**
   * Draws one frame to the screen. p: { exposure, focus, lensK, shafts, fogDensity, fogInside,
   * lampGlow, ao, bloom, vignette, grain, fade, time, seed }; lensK is the blur diameter in frame
   * heights per unit of (1/focus - 1/distance). dust: the object from buildDust, or null.
   */
  function render(world, camera, p, dust) {
    // 1. the scene itself
    renderer.setRenderTarget(scene);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(world, camera);

    nearFar.set(camera.near, camera.far);
    lens.set(p.focus, tier.dof ? p.lensK * H : 0, (11 * H) / 900);

    // 2. light in the air, and the darkness where things meet
    const u = mAir.uniforms;
    u.tDepth.value = scene.depthTexture;
    u.uInvProj.value.copy(camera.projectionMatrixInverse);
    u.uInvView.value.copy(camera.matrixWorld);
    u.uCamPos.value.setFromMatrixPosition(camera.matrixWorld);
    u.uKeyColor.value.copy(lights.key.color).multiplyScalar(lights.key.intensity * p.shafts);
    u.uLampColor.value.copy(lights.lamp.color).multiplyScalar(lights.lamp.intensity * p.lampGlow);
    u.uFog.value.set(p.fogDensity, 0.5, p.fogInside, p.time);
    // projection scale: half the frame height in uv is 0.5, and one metre at distance 1 covers P[1][1] / 2 of it
    u.uAo.value.set(p.ao, camera.projectionMatrix.elements[5] * 0.5, W / H, 0);
    u.uTexel.value.set(1 / W, 1 / H);
    u.uSeed.value = p.seed;
    draw(mAir, airA);
    const b = mAirBlur.uniforms;
    b.tDepth.value = scene.depthTexture;
    b.tAir.value = airA.texture;
    b.uDir.value.set(1.3 / airA.width, 0);
    draw(mAirBlur, airB);
    b.tAir.value = airB.texture;
    b.uDir.value.set(0, 1.3 / airA.height);
    draw(mAirBlur, airA);

    // 3. scene and air into one image, then the lens
    let image = scene.texture;
    if (combine) {
      const c = mCombine.uniforms;
      c.tScene.value = scene.texture;
      c.tDepth.value = scene.depthTexture;
      c.tAir.value = airA.texture;
      draw(mCombine, combine);
      image = combine.texture;
      if (dof) {
        const d = mDof.uniforms;
        d.tColor.value = combine.texture;
        d.uTexel.value.set(1 / W, 1 / H);
        d.uMaxCoc.value = lens.z;
        d.uSeed.value = p.seed;
        draw(mDof, dof);
        image = dof.texture;
        if (dust && dust.post) {
          // the motes go on top of the focused image, each already as wide as its own blur
          const m = dust.material.uniforms;
          m.tDepth.value = scene.depthTexture;
          m.uViewport.value.set(W, H);
          m.uNearFar.value.copy(nearFar);
          if (dust.points.parent !== dustScene) dustScene.add(dust.points);
          renderer.autoClear = false;
          renderer.setRenderTarget(dof);
          renderer.render(dustScene, camera);
          renderer.autoClear = true;
        }
      }
    }

    // 4. glow: a pyramid down and back up
    let src = image;
    for (let i = 0; i < down.length; i++) {
      mDown.uniforms.tSrc.value = src;
      mDown.uniforms.uTexel.value.set(1 / (i === 0 ? W : down[i - 1].width), 1 / (i === 0 ? H : down[i - 1].height));
      // the image is not exposed yet: the threshold is given for the exposed picture
      mDown.uniforms.uThreshold.value = i === 0 ? p.bloomThreshold / p.exposure : -1;
      draw(mDown, down[i]);
      src = down[i].texture;
    }
    let small = down[down.length - 1].texture;
    for (let i = down.length - 2; i >= 0; i--) {
      mUp.uniforms.tSrc.value = small;
      mUp.uniforms.tBase.value = down[i].texture;
      mUp.uniforms.uTexel.value.set(1 / down[i + 1].width, 1 / down[i + 1].height);
      draw(mUp, up[i]);
      small = up[i].texture;
    }

    // 5. film
    const f = mFilm.uniforms;
    f.tColor.value = image;
    f.tBloom.value = small;
    f.tAir.value = airA.texture;
    f.tDepth.value = scene.depthTexture;
    f.uExposure.value = p.exposure;
    f.uBloom.value = (p.exposure * p.bloom) / down.length;
    f.uAspect.value = W / H;
    f.uFilm.value.set(p.vignette, p.grain, p.seed * 91.7, FRINGE);
    f.uFade.value = p.fade;
    draw(mFilm, null);
  }

  /**
   * Makes the graphics card ready for every pass: each program is used once, on four pixels, with a
   * yield between (linking a program can hold the page, and there are seven of them).
   */
  function* compile(target) {
    for (const m of [mAir, mAirBlur, mCombine, mDof, mDown, mUp, mFilm]) {
      if ((m === mCombine && !tier.combine) || (m === mDof && !tier.dof)) continue;
      draw(m, target);
      yield;
    }
    renderer.setRenderTarget(null);
  }

  function dispose() {
    for (const t of all()) t.dispose();
    if (scene && scene.depthTexture) scene.depthTexture.dispose();
    for (const m of [mAir, mAirBlur, mCombine, mDof, mDown, mUp, mFilm]) m.dispose();
    tri.geometry.dispose();
  }

  return { setSize, render, compile, dispose };
}
