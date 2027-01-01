// The measured drawing of the instrument, in metres. Case, pipes, interior, console and
// camera all read from here, so that a pipe always stands on its toe board and the
// camera always finds the gap it is meant to pass through.
//
// Axes: x to the right, y up, z towards the nave. The floor is y = 0, the front of the
// lower case is the plane z = 0, the inside of the organ is z < 0.

const deg = Math.PI / 180;

export const PLAN = {
  halfW: 2.95,
  depth: 3.05, // the case reaches from z = 0 back to z = -depth
  plinthH: 0.3,
  impostY: 2.54, // underside of the impost moulding
  toeY: 2.86, // top of the impost: the toe board of the front pipes
  flatZ: 0.07, // centre line of the pipes in the flats
  towerZ: 0.05, // centre of the tower circles
  postW: 0.1,
  roofY: 6.64,
  niche: { halfW: 1.06, top: 2.1 }, // the opening of the console
};

/**
 * The five fields of the front. Lengths follow the habit of organ fronts rather than
 * the notes of a stop: tallest pipe in the middle of a tower, feet growing longer as
 * the pipes grow shorter so that the mouths draw a line of their own.
 */
export const FIELDS = [
  {
    name: 'centre',
    kind: 'tower',
    cx: 0,
    half: 0.58,
    radius: 0.54,
    step: 22 * deg,
    lens: [3.75, 3.55, 3.35, 3.15],
    feet: [0.7, 0.76, 0.82, 0.88],
    dias: [0.195, 0.19, 0.185, 0.178],
    toeY: PLAN.toeY,
    shadeY: 7.62,
    corniceH: 0.38,
  },
  ...[-1, 1].map((s) => ({
    name: s < 0 ? 'left tower' : 'right tower',
    kind: 'tower',
    cx: s * 2.42,
    half: 0.41,
    radius: 0.4,
    step: 27 * deg,
    lens: [3.05, 2.88, 2.71],
    feet: [0.66, 0.72, 0.78],
    dias: [0.172, 0.166, 0.16],
    toeY: PLAN.toeY,
    shadeY: 6.86,
    corniceH: 0.34,
  })),
  ...[-1, 1].map((s) => ({
    name: s < 0 ? 'left flat' : 'right flat',
    kind: 'flat',
    side: s,
    x0: 0.68,
    x1: 1.93, // |x| range; pipes are listed from the centre outwards
    n: 9,
    len: [1.86, 1.3],
    foot: [0.48, 0.6],
    // slimmer than the field would hold: two fingers of air between neighbours, through which the
    // sun reaches the inside of the organ in sheets
    dia: [0.13, 0.098],
    toeY: PLAN.toeY,
    shadeY: 5.33,
  })),
  ...[-1, 1].map((s) => ({
    name: s < 0 ? 'left upper flat' : 'right upper flat',
    kind: 'flat',
    side: s,
    x0: 0.68,
    x1: 1.93,
    n: 15,
    len: [0.44, 0.66],
    foot: [0.24, 0.2],
    dia: [0.0708, 0.0708],
    toeY: 5.47,
    shadeY: 6.44,
    upper: true,
  })),
];

/**
 * Works out every front pipe. Returns the pipes and, per field, the line of the pipe tops
 * that the carved shade has to follow.
 */
export function facadePipes() {
  const pipes = [];
  const fields = [];
  for (const f of FIELDS) {
    const tops = [];
    if (f.kind === 'tower') {
      const n = f.lens.length * 2 - 1;
      const mid = f.lens.length - 1;
      for (let i = 0; i < n; i++) {
        const k = Math.abs(i - mid);
        const a = (i - mid) * f.step;
        const p = {
          x: f.cx + f.radius * Math.sin(a),
          y: f.toeY,
          z: PLAN.towerZ + f.radius * Math.cos(a),
          ry: a,
          D: f.dias[k],
          foot: f.feet[k],
          len: f.lens[k],
          field: f.name,
          index: i,
        };
        pipes.push(p);
        tops.push({ u: a * f.radius, y: p.y + p.foot + p.len, D: p.D });
      }
    } else {
      const w = f.x1 - f.x0;
      let sum = 0;
      const ds = [];
      for (let i = 0; i < f.n; i++) {
        const t = f.n > 1 ? i / (f.n - 1) : 0;
        ds.push(f.dia[0] + (f.dia[1] - f.dia[0]) * t);
        sum += ds[i];
      }
      const gap = (w - sum) / (f.n + 1);
      let x = f.x0 + gap;
      for (let i = 0; i < f.n; i++) {
        const t = f.n > 1 ? i / (f.n - 1) : 0;
        const p = {
          x: f.side * (x + ds[i] / 2),
          y: f.toeY,
          z: PLAN.flatZ,
          ry: 0,
          D: ds[i],
          foot: f.foot[0] + (f.foot[1] - f.foot[0]) * t,
          len: f.len[0] + (f.len[1] - f.len[0]) * t,
          field: f.name,
          index: i,
          small: !!f.upper,
        };
        pipes.push(p);
        tops.push({ u: x + ds[i] / 2 - f.x0, y: p.y + p.foot + p.len, D: p.D });
        x += ds[i] + gap;
      }
    }
    fields.push({ ...f, tops });
  }
  return { pipes, fields };
}

/**
 * The two places where the camera crosses the line of the front pipes: both between two
 * conical feet, just above the toe board, where the gap is widest.
 */
export function gates(pipes) {
  const between = (field, i) => {
    const a = pipes.find((p) => p.field === field && p.index === i),
      b = pipes.find((p) => p.field === field && p.index === i + 1);
    return {
      x: (a.x + b.x) / 2,
      z: (a.z + b.z) / 2,
      y: a.y,
      nx: Math.sin((a.ry + b.ry) / 2),
      nz: Math.cos((a.ry + b.ry) / 2),
      gap: Math.hypot(a.x - b.x, a.z - b.z),
    };
  };
  return {
    // The camera enters on the left, the side the light comes from: inside it turns right and has the sun behind it.
    entry: between('left flat', 1), // between the second and third pipe from the central tower
    exit: between('centre', 2), // between the two pipes left of the tallest: straight out of the front
  };
}

/**
 * The church around the instrument: a nave seen from its west end. The organ stands on a dais one
 * step above the nave floor, against the west wall. (The second pier on the left stands in the way of
 * the sun from the high window: the piers throw no shadow, see room.js.)
 */
export const ROOM = {
  naveY: -0.32,
  daisFront: 3.5,
  daisHalf: 4.7,
  wallZ: -3.7,
  pierX: 4.85,
  piers: [2.2, 9.8, 17.4, 25.0, 32.6],
  aisle: 1.15,
  pewZ: 6.9,
  eastZ: 46,
};

/** The window the key light comes through, high on the left of the nave, and where it is aimed. */
export const KEY = { position: [-6.4, 14.0, 18.0], target: [-0.3, 5.35, 0], angle: 0.27 };

/** The second light of the same window: the patch of sun that lies across the aisle, between the first pews and the dais. */
export const FLOOR_SUN = { position: [-8.5, 13, 28], target: [-0.5, ROOM.naveY, 5.4], angle: 0.1 };

/** Everything behind this plane, between the case sides and above the impost, is the inside of the organ. */
export const INSIDE_GATE = { z: -0.02, halfW: PLAN.halfW, y: PLAN.impostY };
