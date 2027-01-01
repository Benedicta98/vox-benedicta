// The materials of the scene, and the one shader patch they all go through.
//
// The patch (hook) does the small things that three's lights cannot:
//  * it knows where the inside of the case is: the sky does not reach in there, the cool rim light
//    does not either, and on the tier without shadow maps the key light only enters where a baked
//    silhouette of the front (light.js, bakeKeyView) lets it through;
//  * it widens the highlight that the key and the lamp leave on metal: both stand in for broad
//    sources (a window, a tube under a shade), and a point light on polished tin is a hair-thin streak;
//  * instanced pipes and keys may shift and scale their texture per instance (attribute aUv), so that
//    every pipe has its own sheet of metal and every key its own strip of ivory;
//  * front pipes stand shoulder to shoulder: what one reflects towards its sides is its neighbour and
//    the dark between them, not the church, so reflections are dimmed as they turn away from the
//    direction the pipe faces. That dark edge is what makes a row read as separate round bodies;
//  * no two front pipes are the same pipe: each has its own polish, mirrors the church a few degrees
//    off its neighbour (none is perfectly round or perfectly upright), and is duller and darker for
//    the two hand's breadths above the toe board, where dust settles and hands reach (attribute aPipe);
//  * the nave is a place, not a void: its stone and wood get a little light of their own, cool from
//    the windows of the right-hand wall and fainter from everywhere else, that no lamp of the scene
//    throws on the organ (`room`);
//  * the wood of the case does not mirror the church where it faces the inside of the organ (`shell`).
import { AdditiveBlending, Color, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, ShaderChunk, Vector2 } from 'three';

const WPOS_VERTEX = /* glsl */ `
  {
    vec4 organWp = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
      organWp = instanceMatrix * organWp;
    #endif
    vWPos = ( modelMatrix * organWp ).xyz;
  }`;

const UV_VERTEX = /* glsl */ `
  #ifdef USE_MAP
    vMapUv = vMapUv * aUv.xy + aUv.zw;
  #endif
  #ifdef USE_ROUGHNESSMAP
    vRoughnessMapUv = vRoughnessMapUv * aUv.xy + aUv.zw;
  #endif
  #ifdef USE_NORMALMAP
    vNormalMapUv = vNormalMapUv * aUv.xy + aUv.zw;
  #endif`;

const GATE_PARS = /* glsl */ `
  varying vec3 vWPos;
  uniform sampler2D uKeyMask;
  uniform mat4 uKeyMatrix;
  uniform vec4 uGate; // x: 1 when the baked mask replaces the key's shadow map, y: plane behind the front pipes, z: half width of the case, w: height of the impost
  float insideCase( vec3 p ) {
    return step( p.z, uGate.y ) * step( abs( p.x ), uGate.z ) * step( uGate.w, p.y );
  }
  float keyGate( vec3 p ) {
    if ( uGate.x < 0.5 ) return 1.0;
    if ( insideCase( p ) < 0.5 ) return 1.0;
    vec4 c = uKeyMatrix * vec4( p, 1.0 );
    vec2 uv = c.xy / c.w;
    vec2 e = vec2( 0.0012, 0.0 );
    return texture2D( uKeyMask, uv ).r * 0.4
      + ( texture2D( uKeyMask, uv + e.xy ).r + texture2D( uKeyMask, uv - e.xy ).r
      + texture2D( uKeyMask, uv + e.yx ).r + texture2D( uKeyMask, uv - e.yx ).r ) * 0.15;
  }`;

// What the nave holds besides the sun: dusk from the windows of the right-hand wall, a fainter return
// from the sunlit side, and what comes down the nave from the east end. It fades towards the west wall
// behind the organ (a fifth of it is left there: enough that the corners the sun does not reach are dim
// stone, not black holes) and up into the vault.
const ROOM_PARS = /* glsl */ `
  vec3 organRoomFill( vec3 p, vec3 n ) {
    float right = max( dot( n, vec3( 0.889, 0.346, 0.296 ) ), 0.0 );
    float left = max( dot( n, vec3( - 0.902, 0.251, 0.351 ) ), 0.0 );
    float east = max( dot( n, vec3( 0.0, 0.196, 0.981 ) ), 0.0 );
    float reach = mix( 0.2, 1.0, smoothstep( - 3.7, 1.6, p.z ) ) * ( 1.0 - 0.75 * smoothstep( 18.0, 44.0, p.z ) ) * ( 1.0 - smoothstep( 7.0, 19.0, p.y ) );
    return ( vec3( 0.4, 0.55, 0.92 ) * ( 0.95 * right + 0.5 * east ) + vec3( 0.8, 0.66, 0.52 ) * 0.22 * left + vec3( 0.32, 0.4, 0.58 ) * 0.05 ) * reach;
  }`;

function lightsChunk(room) {
  let lights = ShaderChunk.lights_fragment_begin;
  // The key is always the first spot light (three sorts lights that cast shadows and carry a map first).
  lights = lights.replace(
    'getSpotLightInfo( spotLight, geometryPosition, directLight );',
    `getSpotLightInfo( spotLight, geometryPosition, directLight );
    #if ( UNROLLED_LOOP_INDEX == 0 )
      directLight.color *= keyGate( vWPos );
    #endif`,
  );
  lights = lights.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
    directLight.color *= 1.0 - 0.92 * insideCase( vWPos );`,
  );
  lights = lights.replace(
    'IncidentLight directLight;',
    'IncidentLight directLight;\nfloat organPolish = material.roughness;\nmaterial.roughness = max( material.roughness, 0.32 * metalnessFactor );',
  );
  lights += '\nmaterial.roughness = organPolish;\n';
  lights += '\n#if defined( RE_IndirectDiffuse )\n irradiance *= 1.0 - 0.9 * insideCase( vWPos );\n';
  if (room) lights += ' irradiance += organRoomFill( vWPos, transformDirectionByInverseViewMatrix( geometryNormal, viewMatrix ) );\n';
  lights += '#endif\n';
  return lights;
}

const LIGHTS = {};
let PIPE_REFLECTION = null;

/** Returns hook(material, { instanceUv, pipe, room, shell, soft }): patches the material and returns it. */
export function makeHook(shared) {
  LIGHTS.plain ||= lightsChunk(false);
  LIGHTS.room ||= lightsChunk(true);
  PIPE_REFLECTION ||= ShaderChunk.envmap_physical_pars_fragment
    // each pipe mirrors the church a few degrees off its neighbour
    .replace(
      'envMapRotation * reflectVec',
      'envMapRotation * vec3( organTurn.x * reflectVec.x + organTurn.y * reflectVec.z, reflectVec.y, organTurn.x * reflectVec.z - organTurn.y * reflectVec.x )',
    )
    .replace(
      'return envMapColor.rgb * envMapIntensity;',
      `#ifdef ORGAN_SOFT
        // (the plain material has no lengthwise sheen to soften the cool windows of the right wall: they are held back here)
        envMapColor.rgb *= 1.0 - 0.4 * smoothstep( 0.0, 0.7, reflectVec.x );
      #endif
      return envMapColor.rgb * envMapIntensity * ( 0.9 + 0.2 * vPipe.y ) * mix( 0.06, 1.0, smoothstep( -0.3, 0.5, dot( reflectVec, normalize( vPipeOut ) ) ) );`,
    );
  return function hook(material, { instanceUv = false, pipe = false, room = false, shell = false, soft = false } = {}) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uKeyMask = shared.uKeyMask;
      shader.uniforms.uKeyMatrix = shared.uKeyMatrix;
      shader.uniforms.uGate = shared.uGate;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vWPos;\n${instanceUv ? 'attribute vec4 aUv;\n' : ''}${pipe ? 'attribute vec2 aPipe;\nvarying vec3 vPipeOut;\nvarying vec2 vPipe;\n' : ''}`,
        )
        .replace('#include <uv_vertex>', `#include <uv_vertex>\n${instanceUv ? UV_VERTEX : ''}`)
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>\n${WPOS_VERTEX}${pipe ? '\nvPipeOut = normalize( mat3( modelMatrix ) * mat3( instanceMatrix ) * vec3( 0.0, 0.0, 1.0 ) );\nvPipe = aPipe;' : ''}`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\n${GATE_PARS}${room ? ROOM_PARS : ''}${
            pipe
              ? `\n${soft ? '#define ORGAN_SOFT\n' : ''}varying vec3 vPipeOut;\nvarying vec2 vPipe; // x: height of the toe board this pipe stands on, y: a number of its own, 0..1
                #define organTurn vec2( cos( ( vPipe.y - 0.5 ) * 0.3 ), sin( ( vPipe.y - 0.5 ) * 0.3 ) )`
              : ''
          }`,
        )
        // With multisampling a pixel centre can lie outside a triangle that only touches one of its
        // samples; on the edge-on facets of a pipe the vertex colours are then extrapolated far out
        // of range, and a negative or huge albedo times a bright reflection is one saturated pixel.
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\ndiffuseColor.rgb = clamp( diffuseColor.rgb, 0.0, 1.0 );${
            pipe ? '\nfloat organLow = 1.0 - smoothstep( 0.03, 0.44, vWPos.y - vPipe.x );\ndiffuseColor.rgb *= 1.0 - 0.24 * organLow;' : ''
          }`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nif ( ! ( dot( normal, normal ) > 0.5 ) ) normal = normalize( vViewPosition );',
        )
        .replace('#include <lights_fragment_begin>', room ? LIGHTS.room : LIGHTS.plain)
        // A shoulder for everything that is lit rather than a light itself. Polished tin mirrors a
        // window many times brighter than the rest of the church: on film that band comes out a
        // luminous grey, close to white but never burnt out, and so it does here. It also keeps one
        // of the four samples of a pixel from outshining the other three into a spark on an edge.
        .replace(
          '#include <opaque_fragment>',
          `{
            // a value that is not a number would take all four samples of its pixel with it, and then its neighbours in the glow
            if ( ! ( dot( outgoingLight, vec3( 1.0 ) ) >= 0.0 ) ) outgoingLight = diffuseColor.rgb * 0.05;
            float organPeak = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) );
            if ( organPeak > 0.55 ) outgoingLight *= ( 0.55 + 0.5 * ( 1.0 - exp( - ( organPeak - 0.55 ) / 0.5 ) ) ) / organPeak;
          }
          #include <opaque_fragment>`,
        );
      if (pipe)
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <envmap_physical_pars_fragment>', PIPE_REFLECTION)
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\nroughnessFactor = clamp( roughnessFactor * ( 0.8 + 0.4 * vPipe.y ) + 0.2 * organLow, 0.04, 1.0 );',
          );
      if (shell)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <lights_fragment_maps>',
          `#include <lights_fragment_maps>
          #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
            radiance *= 1.0 - 0.94 * insideCase( vWPos );
          #endif`,
        );
    };
    material.customProgramCacheKey = () => `organ${instanceUv ? 'U' : ''}${pipe ? 'P' : ''}${room ? 'R' : ''}${shell ? 'S' : ''}${soft ? 'L' : ''}`;
    return material;
  };
}

const lin = (r, g, b) => new Color().setRGB(r, g, b);
const v2 = (s) => new Vector2(s, s);

/**
 * All materials. `tier.physical` gives tin its anisotropic sheen and the polished surfaces their
 * clear coat; without it (low) the same parameters go into the cheaper standard material.
 * `env` holds the two reflection rooms: the church, and the dark inside of the case.
 */
export function makeMaterials(tier, textures, env, shared) {
  const hook = makeHook(shared);
  const list = [];
  const keep = (m) => (list.push(m), m);
  const S = (params, opts) => keep(hook(new MeshStandardMaterial({ vertexColors: true, shadowSide: DoubleSide, ...params }), opts));
  const P = (params, opts) => {
    if (tier.physical) return keep(hook(new MeshPhysicalMaterial({ vertexColors: true, shadowSide: DoubleSide, ...params }), opts));
    const { clearcoat, clearcoatRoughness, anisotropy, ...rest } = params;
    return S(rest, opts);
  };
  const T = textures;
  const inside = { envMap: env.inside, envMapIntensity: 1 };

  const M = {
    // Front pipes: burnished tin, close to a mirror. What one sees on it is the church: a narrow
    // bright band of window, a broad dark band of nave. The roughness map (mean 0.75) times this
    // value lands near 0.2; the normal map is only the faint waviness of a rolled sheet. The plain
    // material of the low tier has no sheen along the pipe to soften the image of the windows, so it
    // is duller there: a soft grey that rolls off, never stripes of chrome.
    tin: P(
      {
        color: lin(0.83, 0.82, 0.79),
        metalness: 1,
        roughness: tier.physical ? 0.27 : 0.44,
        map: T.tin.map,
        roughnessMap: T.tin.roughnessMap,
        normalMap: T.tin.normalMap,
        normalScale: v2(tier.physical ? 0.07 : 0.05),
        anisotropy: 0.2,
        envMapIntensity: 1,
      },
      { instanceUv: true, pipe: true, soft: !tier.physical },
    ),
    // Pipes inside the case: spotted metal under dust, still metal: a clear sheen runs down each
    // pipe where it faces the slits of light. Tone per rank comes from instance colours.
    lead: S(
      {
        color: lin(0.8, 0.8, 0.8),
        metalness: 1,
        roughness: 0.42,
        map: T.spotted.map,
        roughnessMap: T.spotted.roughnessMap,
        normalMap: T.spotted.normalMap,
        normalScale: v2(0.06),
        envMap: env.inside,
        envMapIntensity: 1.25,
      },
      { instanceUv: true },
    ),
    // Case: dark walnut, waxed rather than varnished: a low sheen broken by the grain.
    walnut: S(
      {
        color: lin(0.82, 0.8, 0.78),
        map: T.walnut.map,
        roughnessMap: T.walnut.roughnessMap,
        roughness: 0.7,
        normalMap: T.walnut.normalMap,
        normalScale: v2(0.5),
        envMapIntensity: 0.45,
      },
      { shell: true },
    ),
    // The board behind the gilded carving: the same timber, oiled to a warmer, redder tone.
    ground: S({
      color: lin(1.0, 0.62, 0.42),
      map: T.walnut.map,
      roughnessMap: T.walnut.roughnessMap,
      roughness: 0.8,
      normalMap: T.walnut.normalMap,
      normalScale: v2(0.4),
      envMapIntensity: 0.5,
    }),
    // Console: the same timber, French polished; a thin clear coat over the grain catches the lamp.
    walnutPolished: P({
      color: lin(0.9, 0.87, 0.84),
      map: T.walnut.map,
      roughnessMap: T.walnut.roughnessMap,
      roughness: 0.55,
      normalMap: T.walnut.normalMap,
      normalScale: v2(0.3),
      clearcoat: 0.4,
      clearcoatRoughness: 0.3,
      envMapIntensity: 0.5,
    }),
    // Inside nothing is finished: bare pine, warm where the light finds it.
    pine: S({
      color: lin(0.8, 0.78, 0.75),
      map: T.pine.map,
      roughnessMap: T.pine.roughnessMap,
      roughness: 0.9,
      normalMap: T.pine.normalMap,
      normalScale: v2(0.5),
      ...inside,
    }),
    pinePipe: S(
      { color: lin(0.74, 0.72, 0.69), map: T.pine.map, roughnessMap: T.pine.roughnessMap, roughness: 0.86, ...inside },
      { instanceUv: true },
    ),
    iron: S({ color: lin(0.05, 0.05, 0.055), roughness: 0.55, metalness: 0.6, ...inside }),
    // Gilding: leaf over red bole. The colour is that of the metal itself (what gold gives back of
    // white light); the map only varies it from leaf to leaf, and the bole shows in the hollows
    // (the vertex tone of the carving). Burnished: the ridges pick the window up as small bright
    // points, and what is turned away from it mirrors the dark church, which is what makes leaf
    // look like metal and not like paint.
    gold: S({
      color: lin(1.0, 0.77, 0.36),
      map: T.gold.map,
      roughnessMap: T.gold.roughnessMap,
      roughness: 0.5,
      metalness: 1,
      normalMap: T.gold.normalMap,
      normalScale: v2(0.9),
      envMapIntensity: 1.7,
    }),
    ivory: P(
      { map: T.ivory.map, roughnessMap: T.ivory.roughnessMap, roughness: 0.52, clearcoat: 0.25, clearcoatRoughness: 0.3, envMapIntensity: 0.5 },
      { instanceUv: true },
    ),
    ebony: P({ color: lin(0.022, 0.018, 0.016), roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.25, envMapIntensity: 0.6 }),
    // pistons: each takes one of a few creams from its instance colour
    porcelain: S({ color: lin(0.52, 0.48, 0.41), roughness: 0.3, envMapIntensity: 0.5 }),
    maple: S(
      { color: lin(1.0, 0.95, 0.88), map: T.pine.map, roughnessMap: T.pine.roughnessMap, roughness: 0.6, envMapIntensity: 0.4 },
      { instanceUv: true },
    ),
    brass: S({ color: lin(0.78, 0.56, 0.26), metalness: 1, roughness: 0.32 }),
    // felt, paper edges, the enamel inside the lamp: coloured by vertex
    misc: S({ roughness: 0.9, side: DoubleSide, envMapIntensity: 0.2 }),
    score: S({ map: T.score, roughness: 0.85, side: DoubleSide, envMapIntensity: 0.2 }),
    // the tread of the expression shoes: ribbed rubber, a warm black that mirrors nothing
    rubber: S({ color: lin(0.03, 0.028, 0.026), roughness: 0.62, envMapIntensity: 0.15 }),
    faces: S({ color: lin(0.78, 0.76, 0.72), map: T.knobs, roughness: 0.3, envMapIntensity: 0.5 }),
    floor: S(
      {
        color: lin(0.86, 0.84, 0.8),
        map: T.floor.map,
        roughnessMap: T.floor.roughnessMap,
        roughness: 0.8,
        normalMap: T.floor.normalMap,
        normalScale: v2(0.28),
        envMapIntensity: 0.3,
      },
      { room: true },
    ),
    wall: S(
      {
        color: lin(0.8, 0.78, 0.75),
        map: T.wall.map,
        roughnessMap: T.wall.roughnessMap,
        roughness: 0.95,
        normalMap: T.wall.normalMap,
        normalScale: v2(0.6),
        envMapIntensity: 0.12,
      },
      { room: true },
    ),
    // Pews: old oak, nearly black in this light. They are the dark foreground of the opening, shapes against the floor.
    pew: S({ color: lin(0.42, 0.39, 0.36), map: T.oak.map, roughnessMap: T.oak.roughnessMap, roughness: 0.7, envMapIntensity: 0.25 }, { room: true }),
    // the sun lying on the stones, where the tier cannot afford it as a light (room.js): it only adds
    sunPatch: keep(
      new MeshBasicMaterial({
        map: T.floorCookie,
        color: lin(0.085, 0.066, 0.043),
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
      }),
    ),
    // the tube of the desk lamp, far candle flames, the dusk in the east windows: they only glow
    glow: keep(new MeshBasicMaterial({ color: lin(5, 2.9, 1.2) })),
    flame: keep(new MeshBasicMaterial({ color: lin(9, 4.6, 1.3) })),
    dusk: keep(new MeshBasicMaterial({ color: lin(0.045, 0.075, 0.14) })),
  };
  // One metre of texture: how long a tile is along the grain and across it, on geometry whose uv are metres.
  const metres = (maps, u, v) => {
    for (const t of [maps.map, maps.roughnessMap, maps.normalMap]) t.repeat.set(1 / u, 1 / v);
  };
  metres(T.walnut, 1.3, 0.65);
  metres(T.pine, 1.1, 0.55);
  metres(T.oak, 1.2, 0.6);
  metres(T.floor, 3.4, 3.4);
  metres(T.wall, 3.6, 3.6);
  metres(T.gold, 0.5, 0.5);
  M.dispose = () => list.forEach((m) => m.dispose());
  return M;
}
