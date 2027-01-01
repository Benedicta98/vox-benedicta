// The console, to the measures an organist's hands and feet know: three manuals of 61 notes
// (octave 164.5 mm), each set back and up from the one below, thumb pistons in the key
// slips, terraced stop jambs turned towards the player, expression shoes and toe studs
// above a radiating concave pedalboard of 32 notes, the bench, the music desk and its lamp.
import { CatmullRomCurve3, Color, CylinderGeometry, Group, Matrix4, Mesh, TubeGeometry, Vector3 } from 'three';
import { Geo, rng, trs, instanced } from './util.js';
import { PLAN } from './plan.js';

const T = (x, y, z) => new Matrix4().makeTranslation(x, y, z);
const RXp = new Matrix4().makeRotationX(Math.PI / 2);

export const KEYS = {
  nat: 0.0235, // width of a natural: seven make the 164.5 mm octave
  y: [0.84, 0.904, 0.968], // key surface of the three manuals above the floor
  z: [0.4, 0.3, 0.2], // front edge of the naturals
  head: 0.05, // the wide front part of a natural
  len: 0.145, // whole visible length of a natural
};
// Where the tails of the naturals and the sharps lie within one octave (mm from its left edge).
const TAILS = [
  [0, 15.17],
  [27.67, 42.83],
  [55.33, 70.5],
  [70.5, 84.625],
  [97.125, 111.25],
  [123.75, 137.875],
  [150.375, 164.5],
];
const SHARPS = [
  [15.17, 27.67],
  [42.83, 55.33],
  [84.625, 97.125],
  [111.25, 123.75],
  [137.875, 150.375],
];
const X0 = -18 * KEYS.nat;

export const PEDAL = {
  focus: 2.9, // z of the point the keys radiate from, behind the player
  rToe: 2.82,
  rHeel: 2.06,
  step: 0.0635 / 2.6, // angle between naturals: 63.5 mm at the front of the sharps
  concave: 2.6, // radius of the hollow across the board
  y: 0.075, // top of the middle naturals above the floor
};

export const JAMB = { x: 0.505, y: 0.8, z: 0.1, angle: (35 * Math.PI) / 180, width: 0.46, rise: 0.072, run: 0.045, steps: 5, perRow: 6 };

export const LAMP = { x: 0, y: 1.665, z: 0.2 };

/** A natural: bone plate with a nosing that overhangs the key front. */
function naturalHead() {
  const g = new Geo();
  // the covering: its edges are eased by a century of fingers, the front one most of all
  g.box(0, -0.0025, -0.0245, 0.0225, 0.005, 0.051, { bevel: 0.0014, grain: 2 });
  // the key front under the nosing, and the sides of the key: always in the shade of the plate
  g.box(0, -0.0125, -0.026, 0.0219, 0.015, 0.048, { bevel: 0.0004, c: 0.5, grain: 2 });
  return g.build();
}
const TAIL_W = 0.0142;
function naturalTail() {
  const g = new Geo();
  g.box(0, -0.008, -(KEYS.head + (KEYS.len - KEYS.head) / 2) + 0.0005, TAIL_W, 0.016, KEYS.len - KEYS.head + 0.001, { bevel: 0.0009, grain: 2 });
  return g.build();
}

/** A sharp: narrower at the top than at the foot, sloped at the front, with eased edges. */
function sharpKey(len, wb, wt, h, slope, below) {
  const g = new Geo();
  const ch = 0.0013;
  const sec = [
    [-wb / 2, -below],
    [-wt / 2, h - ch],
    [-wt / 2 + ch, h],
    [wt / 2 - ch, h],
    [wt / 2, h - ch],
    [wb / 2, -below],
  ];
  const zf = (y) => -slope * Math.max(0, y / h);
  for (let i = 0; i < sec.length - 1; i++) {
    const a = sec[i],
      b = sec[i + 1];
    const n = [b[1] - a[1], -(b[0] - a[0]), 0];
    // flip so that the normal points away from the axis of the key
    const s = n[0] * (a[0] + b[0]) + n[1] * (a[1] + b[1] - h) >= 0 ? 1 : -1;
    g.fan(
      [
        [a[0], a[1], zf(a[1])],
        [b[0], b[1], zf(b[1])],
        [b[0], b[1], -len],
        [a[0], a[1], -len],
      ],
      [n[0] * s, n[1] * s, 0],
      i === 2 ? 1 : 0.9,
    );
  }
  g.fan(
    sec.map((p) => [p[0], p[1], zf(p[1])]),
    [0, slope / h, 1],
    0.95,
  );
  g.fan(
    sec.map((p) => [p[0], p[1], -len]),
    [0, 0, -1],
    0.6,
  );
  return g;
}

/** A drawknob, turned, lying along +z with its face towards the player. */
function knobGeo(segs) {
  const g = new Geo();
  g.lathe(
    [
      [0.0058, -0.025],
      [0.0058, 0.024],
      [0.0085, 0.028],
      [0.0155, 0.0315],
      [0.0186, 0.036],
      [0.0192, 0.041],
      [0.018, 0.0455],
      [0.0148, 0.0468],
      [0.0142, 0.0455],
    ],
    segs,
    { crease: 50 },
  );
  g.xform(0, RXp);
  return g.build();
}

function pistonGeo() {
  const g = new Geo();
  g.lathe(
    [
      [0.0052, -0.002],
      [0.0052, 0.003],
      [0.0044, 0.0042],
      [0, 0.0046],
    ],
    12,
    { crease: 50 },
  );
  g.xform(0, RXp);
  return g.build();
}

/** Mushroom-headed toe stud. */
function studGeo() {
  const g = new Geo();
  g.lathe(
    [
      [0.007, 0],
      [0.007, 0.022],
      [0.016, 0.024],
      [0.0175, 0.029],
      [0.012, 0.0345],
      [0, 0.036],
    ],
    12,
    { crease: 50 },
  );
  return g;
}

/**
 * Builds the console. Returns a group: merged geometries per material and the instanced meshes.
 * materials: { walnutPolished, ivory, ebony, porcelain, maple, brass, misc, score, faces, glow }
 * A generator: it yields between its parts (index.js).
 */
export function* buildConsole(materials, detail) {
  const group = new Group();
  group.name = 'console';
  const rand = rng(4242);
  const wood = new Geo(); // walnut joinery
  wood.vary = 0.12;
  const black = new Geo(); // ebony and rubber
  const brass = new Geo();
  const misc = new Geo(); // coloured by vertex: felt, paper, lamp shade lining
  const faces = new Geo(); // porcelain faces of the drawknobs, textured
  const paper = new Geo(); // the open score
  const low = detail === 'low';
  const nx = PLAN.niche.halfW;

  // ---- the recess: back wall, key table, cabinets under the jambs -----------------------------
  wood.box(0, PLAN.niche.top / 2, -0.12, 2 * nx, PLAN.niche.top, 0.04, { grain: 1, c: 0.75 });
  for (const s of [-1, 1]) wood.box(s * (nx - 0.01), PLAN.niche.top / 2, -0.05, 0.02, PLAN.niche.top, 0.1, { grain: 1, c: 0.8 });
  // key table and the slip in front of it
  wood.box(0, 0.79, 0.19, 1.01, 0.05, 0.42, { grain: 0, bevel: 0.004 });
  wood.box(0, 0.79, 0.404, 1.01, 0.054, 0.014, { grain: 0, bevel: 0.003 });
  // key slips of the upper manuals and the name board behind the top one
  for (const m of [1, 2])
    wood.box(0, (KEYS.y[m - 1] + 0.0155 + KEYS.y[m] - 0.0205) / 2, KEYS.z[m] - 0.008, 0.95, KEYS.y[m] - 0.0205 - (KEYS.y[m - 1] + 0.0155), 0.012, {
      grain: 0,
      bevel: 0.002,
    });
  wood.box(0, 1.0, 0.0425, 1.01, 0.1, 0.025, { grain: 0, bevel: 0.003 });
  // the maker's plate on the name board: a strip of brass, its engraving too fine to read from here
  brass.box(0, 1.012, 0.0556, 0.085, 0.018, 0.0014, { bevel: 0.0005, c: 0.55 });
  for (let i = 0; i < 11; i++) misc.box(-0.03 + i * 0.006, 1.012, 0.0565, 0.0028, i % 3 ? 0.004 : 0.006, 0.0003, { bevel: 0, c: [0.05, 0.04, 0.03] });
  // cheeks: the blocks that close each manual at both ends
  for (let m = 0; m < 3; m++) {
    for (const s of [-1, 1]) {
      wood.box(s * 0.464, KEYS.y[m] - 0.025, KEYS.z[m] - KEYS.len / 2 - 0.004, 0.075, 0.064, KEYS.len + 0.012, { grain: 2, bevel: 0.004 });
    }
    // felt behind the keys, a dark red line under the slip above
    misc.box(0, KEYS.y[m] + 0.0012, KEYS.z[m] - KEYS.len + 0.004, 0.85, 0.003, 0.008, { bevel: 0, c: [0.2, 0.022, 0.02] });
  }
  // knee board with the recess for the shoes
  wood.box(0, 0.47, 0.03, 1.01, 0.6, 0.03, { grain: 1, c: 0.8 });
  for (const s of [-1, 1]) wood.box(s * 0.32, 0.47, 0.048, 0.28, 0.5, 0.012, { grain: 1, bevel: 0.004 });
  wood.box(0, 0.19, 0.06, 1.01, 0.06, 0.09, { grain: 0, bevel: 0.004 });

  yield;
  // ---- stop jambs: five terraces on each side, turned towards the player ------------------------
  const J = JAMB;
  const jamb = new Geo();
  for (let j = 0; j < J.steps; j++) {
    jamb.box(J.width / 2, (j + 0.5) * J.rise, (-0.3 - j * J.run) / 2, J.width, J.rise, 0.3 - j * J.run, { grain: 0, bevel: 0.003 });
  }
  jamb.box(
    J.width / 2,
    J.steps * J.rise + 0.009,
    (-0.3 - (J.steps - 1) * J.run) / 2 - 0.02,
    J.width + 0.02,
    0.018,
    0.3 - (J.steps - 1) * J.run - 0.02,
    { grain: 0, bevel: 0.004 },
  );
  jamb.box(J.width / 2, -J.y / 2, -0.15, J.width, J.y, 0.3, { grain: 1, bevel: 0.004, c: 0.85 });
  // end boards
  for (const u of [-0.011, J.width + 0.011])
    jamb.box(u, (J.steps * J.rise - J.y) / 2, -0.15, 0.022, J.steps * J.rise + J.y, 0.31, { grain: 1, bevel: 0.004 });
  const knobM = [],
    knobC = [];
  const basis = (s) => {
    const c = Math.cos(J.angle),
      sn = Math.sin(J.angle);
    const u = new Vector3(s * c, 0, sn),
      w = new Vector3(-s * sn, 0, c),
      v = new Vector3(0, 1, 0);
    return { u, v, w, o: new Vector3(s * J.x, J.y, J.z) };
  };
  for (const s of [-1, 1]) {
    const b = basis(s);
    // joinery: built for the right side and mirrored for the left
    const m = new Matrix4()
      .makeBasis(new Vector3(Math.cos(J.angle), 0, Math.sin(J.angle)), b.v, new Vector3(-Math.sin(J.angle), 0, Math.cos(J.angle)))
      .setPosition(J.x, J.y, J.z);
    if (s === 1) {
      const v0 = wood.nv,
        i0 = wood.idx.length;
      wood.add(jamb, m);
      wood.mirrorX(v0, i0);
    }
    // knobs: instance matrix turns the knob's +z into the jamb normal, +y stays up
    const right = new Vector3().crossVectors(b.v, b.w);
    const rot = new Matrix4().makeBasis(right, b.v, b.w);
    for (let j = 0; j < J.steps; j++) {
      for (let i = 0; i < J.perRow; i++) {
        const uu = 0.06 + i * ((J.width - 0.12) / (J.perRow - 1));
        const drawn = rand() < 0.22 ? 0.016 : 0; // a few stops are left drawn, as after playing
        const p = b.o
          .clone()
          .addScaledVector(b.u, uu)
          .addScaledVector(b.v, (j + 0.5) * J.rise)
          .addScaledVector(b.w, -j * J.run + drawn);
        const mk = rot.clone().setPosition(p);
        knobM.push(mk);
        const k = 0.75 + 0.25 * rand();
        knobC.push(new Color(k, k * 0.96, k * 0.9));
        // ivory face with its legend
        const cell = Math.floor(rand() * 8);
        const f0 = faces.nv;
        const n = low ? 10 : 18;
        const c0 = faces.v(0, 0, 0.0462, 0, 0, 1, (cell % 4) / 4 + 0.125, 1 - (Math.floor(cell / 4) / 2 + 0.25), 1);
        for (let q = 0; q <= n; q++) {
          const a = (q / n) * Math.PI * 2;
          faces.v(
            0.0143 * Math.cos(a),
            0.0143 * Math.sin(a),
            0.0462,
            0,
            0,
            1,
            (cell % 4) / 4 + 0.125 + 0.11 * Math.cos(a),
            1 - (Math.floor(cell / 4) / 2 + 0.25 - 0.22 * Math.sin(a)),
            1,
          );
          if (q > 0) faces.tri(c0, c0 + q, c0 + q + 1);
        }
        faces.xform(f0, mk);
        // turned rosette round the hole
        const r0 = black.nv;
        black.lathe(
          [
            [0.0075, 0],
            [0.013, 0],
            [0.0125, 0.0022],
            [0.008, 0.003],
          ],
          low ? 8 : 14,
          { crease: 50, c: 0.8 },
        );
        black.xform(r0, new Matrix4().multiplyMatrices(rot.clone().setPosition(p.clone().addScaledVector(b.w, -drawn)), RXp));
      }
    }
  }
  yield;
  const knobs = instanced(knobGeo(low ? 10 : 20), materials.ebony, knobM, knobC);
  knobs.name = 'drawknobs';

  yield;
  // ---- keys -------------------------------------------------------------------------------------
  const headM = [],
    headC = [],
    headU = [],
    tailM = [],
    tailC = [],
    tailU = [],
    sharpM = [],
    pistonM = [];
  for (let m = 0; m < 3; m++) {
    const y = KEYS.y[m],
      z = KEYS.z[m];
    for (let k = 0; k < 36; k++) {
      const oct = Math.floor(k / 7),
        deg = k % 7;
      const x = X0 + (k + 0.5) * KEYS.nat;
      // no keyboard is perfectly level: fractions of a millimetre make it look played
      const dy = (rand() - 0.5) * 0.0005,
        tilt = (rand() - 0.5) * 0.004;
      const tone = 0.9 + 0.1 * rand();
      const col = new Color(tone, tone * (0.97 + 0.02 * rand()), tone * (0.9 + 0.05 * rand()));
      headM.push(trs(x, y + dy, z, 0, 1, 1, 1, tilt));
      headC.push(col);
      // every key has its own strip of ivory: plate and tail are cut from the same piece
      const strip = [5, 6, rand(), rand()];
      headU.push(...strip);
      tailU.push(...strip);
      const t = k === 35 ? [0, 23.5] : TAILS[deg];
      const tw = (t[1] - t[0]) / 1000 - 0.001;
      const tx = X0 + oct * 7 * KEYS.nat + (t[0] + t[1]) / 2000;
      tailM.push(trs(tx, y + dy, z, 0, tw / TAIL_W, 1, 1, tilt));
      tailC.push(col);
    }
    for (let o = 0; o < 5; o++) {
      for (const sh of SHARPS) {
        const x = X0 + o * 7 * KEYS.nat + (sh[0] + sh[1]) / 2000;
        sharpM.push(trs(x, y + (rand() - 0.5) * 0.0004, z - KEYS.head - 0.001, 0, 1, 1, 1, (rand() - 0.5) * 0.004));
      }
    }
    // thumb pistons in the slip under this manual: generals, divisionals, reversibles
    const py = m === 0 ? 0.79 : (KEYS.y[m - 1] + 0.0155 + KEYS.y[m] - 0.0205) / 2;
    const pz = m === 0 ? 0.411 : KEYS.z[m] - 0.002;
    const groups = [
      [-0.37, 5],
      [-0.1, 6],
      [0.2, 3],
      [0.33, 2],
    ];
    for (const [gx, n] of groups) for (let i = 0; i < n; i++) pistonM.push(trs(gx + i * 0.0265, py, pz));
  }
  const heads = instanced(naturalHead(), materials.ivory, headM, headC, headU);
  const tails = instanced(naturalTail(), materials.ivory, tailM, tailC, tailU);
  const sharps = instanced(sharpKey(0.094, 0.0125, 0.0102, 0.0118, 0.006, 0.012).build(), materials.ebony, sharpM);
  const pistons = instanced(pistonGeo(), materials.porcelain, pistonM);
  heads.name = 'naturals';
  tails.name = 'natural-tails';
  sharps.name = 'sharps';
  pistons.name = 'pistons';

  yield;
  // ---- music desk and lamp -------------------------------------------------------------------------
  {
    const d0 = wood.nv;
    wood.box(0, 0.235, 0, 0.94, 0.47, 0.018, { grain: 0, bevel: 0.003, c: 0.9 });
    // frame of the desk, and the ledge the music stands on
    for (const s of [-1, 1]) wood.box(s * 0.455, 0.235, 0.012, 0.035, 0.47, 0.012, { grain: 1, bevel: 0.003 });
    wood.box(0, 0.4525, 0.012, 0.875, 0.035, 0.012, { grain: 0, bevel: 0.003 });
    wood.box(0, 0.012, 0.03, 0.94, 0.024, 0.06, { grain: 0, bevel: 0.004 });
    wood.box(0, 0.03, 0.057, 0.94, 0.02, 0.008, { grain: 0, bevel: 0.002 });
    wood.xform(d0, T(0, 1.05, 0.045).multiply(new Matrix4().makeRotationX(-0.2)));
    // an open score: two leaves, slightly bowed. The texture has staves and note heads and nothing one could read.
    const s0 = paper.nv;
    for (const s of [-1, 1]) {
      paper.grid(
        8,
        2,
        (u, v, o) => {
          o.x = s * (0.004 + u * 0.215);
          o.y = 0.03 + v * 0.31;
          o.z = 0.014 + 0.012 * Math.sin(u * Math.PI) * (1 - 0.4 * v) + (s < 0 ? 0 : 0.0004);
          o.u = 0.5 + s * u * 0.5;
          o.v = v;
          o.c = 0.62;
        },
        { flip: s < 0 },
      );
    }
    // the block of pages under the open leaves
    const m0 = misc.nv;
    misc.box(0, 0.185, 0.008, 0.425, 0.3, 0.008, { bevel: 0.001, c: [0.42, 0.38, 0.3] });
    misc.xform(m0, T(0, 1.05, 0.045).multiply(new Matrix4().makeRotationX(-0.2)));
    paper.xform(s0, T(0, 1.05, 0.045).multiply(new Matrix4().makeRotationX(-0.2)));
  }
  {
    // lamp: a brass trough on two arms; its opening looks down and a little towards the desk
    const L = LAMP;
    const sh = new Geo();
    const r = 0.03,
      half = 0.27,
      n = low ? 8 : 16;
    const shell = (rad, flip, col) => {
      sh.grid(
        n,
        1,
        (u, v, o) => {
          const a = -0.25 + u * (Math.PI + 0.5); // a little more than a half tube
          o.x = -half + v * 2 * half;
          o.y = Math.sin(a) * rad;
          o.z = Math.cos(a) * rad;
          o.c = col;
        },
        { flip },
      );
    };
    shell(r, true, 1);
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const a = -0.25 + (i / n) * (Math.PI + 0.5);
        pts.push([s * half, Math.sin(a) * r, Math.cos(a) * r]);
      }
      sh.fan(pts, [s, 0, 0], 1);
    }
    brass.add(sh, T(L.x, L.y, L.z).multiply(new Matrix4().makeRotationX(0.25)));
    // white enamel inside the trough
    const lin = new Geo();
    lin.grid(
      n,
      1,
      (u, v, o) => {
        const a = -0.25 + u * (Math.PI + 0.5);
        o.x = -half + 0.002 + v * 2 * (half - 0.002);
        o.y = Math.sin(a) * (r - 0.002);
        o.z = Math.cos(a) * (r - 0.002);
        o.c = [0.7, 0.62, 0.48];
      },
      { flip: false },
    );
    misc.add(lin, T(L.x, L.y, L.z).multiply(new Matrix4().makeRotationX(0.25)));
    // arms
    for (const s of [-1, 1]) {
      const curve = new CatmullRomCurve3([
        new Vector3(s * 0.2, 1.5, -0.045),
        new Vector3(s * 0.2, 1.6, -0.04),
        new Vector3(s * 0.2, 1.68, 0.04),
        new Vector3(s * 0.2, L.y + 0.028, L.z - 0.012),
      ]);
      const tube = new TubeGeometry(curve, low ? 8 : 18, 0.0055, low ? 5 : 8, false);
      brass.addBufferGeometry(tube);
      tube.dispose();
      const b0 = brass.nv;
      brass.lathe(
        [
          [0.016, 0],
          [0.016, 0.004],
          [0.009, 0.01],
          [0.0055, 0.018],
        ],
        12,
        { crease: 50 },
      );
      brass.xform(b0, T(s * 0.2, 1.497, -0.045));
    }
  }
  // the tube that gives the light: bright enough to bloom, hidden from the player by the trough
  const glowGeo = new CylinderGeometry(0.008, 0.008, 0.46, 8, 1);
  glowGeo.rotateZ(Math.PI / 2);
  const glow = new Mesh(glowGeo, materials.glow);
  glow.position.set(LAMP.x, LAMP.y - 0.004, LAMP.z);
  glow.name = 'lamp-tube';

  yield;
  // ---- expression shoes and toe studs ----------------------------------------------------------------
  {
    const studs = studGeo();
    for (const [i, x] of [-0.09, 0.045, 0.18].entries()) {
      const s0 = black.nv;
      black.box(0, 0, 0, 0.104, 0.012, 0.27, { bevel: 0.003, c: 0.5 });
      // ribs of the rubber tread
      for (let r = 0; r < 11; r++) black.box(0, 0.008, -0.115 + r * 0.023, 0.09, 0.005, 0.009, { bevel: 0.002, c: 0.75 });
      const tiltA = 0.72 + (i === 2 ? -0.16 : i === 0 ? 0.05 : -0.04); // the crescendo shoe stands a little open
      const mm = T(x, 0.43, 0.165).multiply(new Matrix4().makeRotationX(tiltA));
      black.xform(s0, mm);
      const f0 = brass.nv;
      for (const s of [-1, 1]) brass.box(s * 0.055, -0.002, 0, 0.006, 0.016, 0.275, { bevel: 0.002 });
      brass.box(0, -0.002, 0.136, 0.116, 0.016, 0.006, { bevel: 0.002 });
      brass.box(0, -0.002, -0.136, 0.116, 0.016, 0.006, { bevel: 0.002 });
      brass.xform(f0, mm);
    }
    // toe studs in two rows: five on the left of the shoes, four on the right
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 5; i++) brass.add(studs, T(-0.2 - i * 0.055, 0.27 + row * 0.1, 0.054).multiply(RXp));
      for (let i = 0; i < 4; i++) brass.add(studs, T(0.29 + i * 0.05, 0.27 + row * 0.1, 0.054).multiply(RXp));
    }
  }

  yield;
  // ---- pedalboard -----------------------------------------------------------------------------------------
  const P = PEDAL;
  const natGeo = new Geo();
  natGeo.box(0, -0.02, -(P.rToe + P.rHeel) / 2, 0.022, 0.04, P.rToe - P.rHeel, { bevel: 0.004, grain: 2 });
  const shGeo = new Geo();
  {
    // sharp: a raised block whose heel end slopes down to meet the foot
    const l = 0.15,
      wdt = 0.022,
      h = 0.034;
    const sec = [
      [0, -0.03],
      [0, h],
      [l - 0.035, h],
      [l, h * 0.25],
      [l, -0.03],
    ]; // side view: z towards the heel, y up
    for (const s of [-1, 1])
      shGeo.fan(
        sec.map((p) => [(s * wdt) / 2, p[1], p[0]]),
        [s, 0, 0],
        0.85,
      );
    shGeo.fan(
      [
        [-wdt / 2, h, 0],
        [wdt / 2, h, 0],
        [wdt / 2, h, l - 0.035],
        [-wdt / 2, h, l - 0.035],
      ],
      [0, 1, 0],
      1,
    );
    shGeo.fan(
      [
        [-wdt / 2, h, l - 0.035],
        [wdt / 2, h, l - 0.035],
        [wdt / 2, h * 0.25, l],
        [-wdt / 2, h * 0.25, l],
      ],
      [0, 0.035, h * 0.75],
      0.95,
    );
    shGeo.fan(
      [
        [-wdt / 2, h * 0.25, l],
        [wdt / 2, h * 0.25, l],
        [wdt / 2, -0.03, l],
        [-wdt / 2, -0.03, l],
      ],
      [0, 0, 1],
      0.8,
    );
    shGeo.fan(
      [
        [-wdt / 2, h, 0],
        [wdt / 2, h, 0],
        [wdt / 2, -0.03, 0],
        [-wdt / 2, -0.03, 0],
      ],
      [0, 0, -1],
      0.6,
    );
  }
  const natM = [],
    natC = [],
    natU = [],
    shM = [];
  const place = (theta, extraY) => {
    const sLat = P.concave * theta; // distance across the board
    const lift = P.concave - Math.sqrt(P.concave * P.concave - sLat * sLat);
    const roll = Math.asin(sLat / P.concave);
    return new Matrix4()
      .makeTranslation(0, P.y + lift + extraY, P.focus)
      .multiply(new Matrix4().makeRotationY(-theta))
      .multiply(new Matrix4().makeRotationZ(roll));
  };
  const sharpAfter = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12, 14, 15, 17];
  for (let i = 0; i < 19; i++) {
    const th = (i - 9) * P.step;
    natM.push(place(th, 0));
    const k = 0.8 + 0.2 * rand();
    natC.push(new Color(k, k * 0.97, k * 0.92));
    natU.push(1, 1, rand() * 3, rand() * 3);
  }
  for (const i of sharpAfter) {
    const th = (i + 0.5 - 9) * P.step;
    shM.push(place(th, 0).multiply(T(0, 0, -P.rToe + 0.06)));
  }
  const pedNat = instanced(natGeo.build(), materials.maple, natM, natC, natU);
  const pedSharp = instanced(shGeo.build(), materials.ebony, shM);
  pedNat.name = 'pedal-naturals';
  pedSharp.name = 'pedal-sharps';
  // frame: two cheeks following the outermost keys, heel rail, and the board over the toe ends
  for (const s of [-1, 1]) {
    const th = s * 9.9 * P.step;
    const f0 = wood.nv;
    wood.box(0, 0.0, -(P.rToe + P.rHeel) / 2, 0.04, 0.13, P.rToe - P.rHeel + 0.1, { grain: 2, bevel: 0.006 });
    wood.xform(f0, place(th, -0.02));
  }
  wood.box(0, 0.065, P.focus - P.rHeel + 0.045, 1.02, 0.07, 0.07, { grain: 0, bevel: 0.006 });
  wood.box(0, 0.045, P.focus - P.rHeel + 0.02, 0.96, 0.05, 0.05, { grain: 0, c: 0.5 });
  wood.box(0, 0.1, 0.1, 1.3, 0.14, 0.1, { grain: 0, bevel: 0.006 });
  wood.box(0, 0.02, 0.45, 1.26, 0.02, 0.8, { grain: 0, c: 0.35 }); // dark bed under the keys: the gaps must not show the floor

  yield;
  // ---- bench ------------------------------------------------------------------------------------------------
  {
    const bz = 0.8;
    wood.box(0, 0.565, bz, 1.32, 0.045, 0.37, { grain: 0, bevel: 0.012 });
    for (const s of [-1, 1]) {
      wood.box(s * 0.62, 0.3, bz, 0.04, 0.49, 0.3, { grain: 1, bevel: 0.006 });
      wood.box(s * 0.62, 0.03, bz, 0.06, 0.06, 0.44, { grain: 2, bevel: 0.008 });
      wood.box(s * 0.62, 0.535, bz, 0.05, 0.03, 0.34, { grain: 2, bevel: 0.004 });
    }
    wood.box(0, 0.24, bz + 0.1, 1.2, 0.07, 0.03, { grain: 0, bevel: 0.005 });
    wood.box(0, 0.5, bz + 0.1, 1.2, 0.06, 0.025, { grain: 0, bevel: 0.004 });
  }

  yield;
  const mk = (geo, mat, name) => {
    const mesh = new Mesh(geo.build(), mat);
    mesh.name = name;
    return mesh;
  };
  const meshes = [
    mk(wood, materials.walnutPolished, 'console-wood'),
    mk(black, materials.ebony, 'console-black'),
    mk(brass, materials.brass, 'console-brass'),
    mk(misc, materials.misc, 'console-misc'),
    mk(paper, materials.score, 'score'),
    mk(faces, materials.faces, 'knob-faces'),
    knobs,
    heads,
    tails,
    sharps,
    pistons,
    pedNat,
    pedSharp,
  ];
  for (const m of meshes) {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  group.add(glow);
  return group;
}
