// Organ pipes, built the way a pipe maker thinks of them: a conical foot, a mouth, a body
// and a top. Each of these four is one unit-sized geometry drawn with instancing, so that
// a mouth keeps the proportions that belong to the pipe's diameter while the body takes
// the length: scaling one whole pipe would stretch the mouths of the long ones.
import { Color, Group, Matrix4 } from 'three';
import { Geo, trs, instanced, rng } from './util.js';

const R = 0.5; // every part is modelled for a pipe of diameter 1
const TAU = Math.PI * 2;

/**
 * Proportions of a principal mouth, in pipe diameters. The flattened lips take a quarter of the
 * circumference; the upper lip is a bay leaf about one and a third mouth widths tall, the lower
 * one a shorter half round; the opening (cut-up) is a quarter as high as it is wide.
 */
export const MOUTH = {
  half: (45 * Math.PI) / 180,
  cutUp: 0.18,
  lipUp: 0.96,
  lipDown: 0.4,
  below: 0.6, // how much of the foot belongs to the mouth part
  above: 1.26, // how much of the body belongs to the mouth part
  taper: 0.1333, // the foot narrows by this share of the radius per diameter
};
export const TOP_LEN = 1.5;
export const CAP_LEN = 0.6;

/** Ring strips with exact (analytic) normals: the silhouette of a pipe must be perfectly smooth. */
function rings(g, angles, rows, skip = null, uOff = 0) {
  const v0 = g.nv;
  for (const a of angles) {
    const s = Math.sin(a),
      c = Math.cos(a);
    for (const q of rows) {
      const l = Math.hypot(q.nr, q.ny) || 1;
      g.v(q.r * s, q.y, q.r * c, (q.nr / l) * s, q.ny / l, (q.nr / l) * c, a / TAU + uOff, q.v ?? q.y, q.c ?? 1);
    }
  }
  const w = rows.length;
  for (let i = 0; i < angles.length - 1; i++) {
    for (let j = 0; j < w - 1; j++) {
      if (skip && skip(i, j)) continue;
      g.quadN(v0 + i * w + j, v0 + (i + 1) * w + j, v0 + (i + 1) * w + j + 1, v0 + i * w + j + 1);
    }
  }
}

const circle = (n, a0 = 0, arc = TAU) => Array.from({ length: n + 1 }, (_, i) => a0 + (arc * i) / n);

/**
 * The mouth. Pipe makers press the metal flat above and below the opening, and the flats run
 * out into the round wall along a crease: a pointed leaf above, a half round below. Here the
 * flats are real surfaces and the rows of the mesh follow the crease, so that it stays clean at
 * any size; the normals along it are shared between flat and wall, which shades it as the soft
 * fold it is rather than as a cut. The two lips are not alike. The upper one keeps a little of
 * the pipe's round and mirrors a strip of the church; the lower one is pressed in hard, a true
 * plane that leans with the cone of the foot, and what it mirrors is the floor of the nave: one
 * calm tone, darker than the pipe. Through the opening one sees the bevelled front edge of the
 * languid as a narrow lighter band low in the mouth, and above it the shaded inside of the pipe.
 */
function mouthGeo({ seg, flat, rows, inner }) {
  const g = new Geo();
  const { half: tm, cutUp: cu, lipUp: Hu, lipDown: Hl, below: LB, above: UT, taper: k } = MOUTH;
  const z0 = R * Math.cos(tm);
  const hw0 = R * Math.sin(tm);
  const rad = (y) => (y < 0 ? R * (1 + k * y) : R);
  const vOf = (y) => (y + LB) / (LB + UT);
  // rows of the two lips: height, and the half-angle at which the flat ends and the wall begins
  const lower = [],
    upper = [];
  for (let j = 0; j <= rows; j++) {
    // half round: even steps along the arc
    const f = ((Math.PI / 2) * j) / rows;
    const y = -Hl * Math.cos(f);
    lower.push({ y, tc: Math.asin(Math.min(1, (hw0 * Math.sin(f)) / rad(y))) });
  }
  for (let j = 0; j <= rows; j++) {
    // bay leaf: upright sides at the mouth, a soft point at the top
    const t = j / rows;
    const sW = 1 - t * t;
    upper.push({ y: cu + Hu * Math.pow(1 - Math.pow(sW, 1.25), 0.72), tc: Math.asin(sW * Math.sin(tm)) });
  }
  upper[0].y = cu;

  // The flats first: their normals are worked out from the surface itself.
  const edge = []; // [vertex of the flat's edge, angle on the wall] pairs, for the shared normals
  const flatPart = (list, lower) => {
    const f0 = g.nv,
      i0 = g.idx.length;
    for (const row of list) {
      const r = rad(row.y),
        hw = r * Math.sin(row.tc),
        z = r * Math.cos(row.tc);
      for (let i = 0; i <= flat; i++) {
        const x = -hw + (2 * hw * i) / flat;
        const id = g.v(x, row.y, z, 0, 0, 1, 0.5 + x * 0.3, vOf(row.y), 1);
        if (i === 0) edge.push([id, -row.tc, row.y]);
        if (i === flat) edge.push([id, row.tc, row.y]);
      }
    }
    for (let j = 0; j < list.length - 1; j++)
      for (let i = 0; i < flat; i++)
        g.quad(f0 + j * (flat + 1) + i, f0 + j * (flat + 1) + i + 1, f0 + (j + 1) * (flat + 1) + i + 1, f0 + (j + 1) * (flat + 1) + i);
    g.computeNormals(f0, i0);
    let k = f0;
    for (const row of list) {
      for (let i = 0; i <= flat; i++, k++) {
        if (lower) {
          // the lower lip: a plane, leaning a few degrees towards the floor
          const ny = g.nrm[k * 3 + 1] - 0.13;
          const l = Math.hypot(g.nrm[k * 3], ny, g.nrm[k * 3 + 2]);
          g.nrm[k * 3] /= l;
          g.nrm[k * 3 + 1] = ny / l;
          g.nrm[k * 3 + 2] /= l;
          continue;
        }
        // The upper lip is never a true plane: it keeps a little of the pipe's round. Turning the
        // normals by a share of the wall's angle makes it mirror a strip of the church instead of
        // one flat tone like a card.
        const a = (-1 + (2 * i) / flat) * row.tc * 0.5;
        const nx = g.nrm[k * 3],
          nz = g.nrm[k * 3 + 2];
        g.nrm[k * 3] = nx * Math.cos(a) + nz * Math.sin(a);
        g.nrm[k * 3 + 2] = -nx * Math.sin(a) + nz * Math.cos(a);
      }
    }
  };
  flatPart(lower, true);
  flatPart(upper, false);
  const blend = new Map();
  for (const [id, a, y] of edge) {
    const ny = y < 0 ? -R * k : 0,
      l = Math.hypot(1, ny);
    const n = [
      g.nrm[id * 3] * 0.55 + (Math.sin(a) / l) * 0.45,
      g.nrm[id * 3 + 1] * 0.55 + (ny / l) * 0.45,
      g.nrm[id * 3 + 2] * 0.55 + (Math.cos(a) / l) * 0.45,
    ];
    const ll = Math.hypot(n[0], n[1], n[2]);
    n[0] /= ll;
    n[1] /= ll;
    n[2] /= ll;
    g.nrm[id * 3] = n[0];
    g.nrm[id * 3 + 1] = n[1];
    g.nrm[id * 3 + 2] = n[2];
    blend.set(`${a.toFixed(5)}|${y.toFixed(5)}`, n);
  }

  // The round wall: every row starts where the flat ends and runs round the back.
  const list = [{ y: -LB, tc: 0 }, ...lower, ...upper, { y: UT, tc: 0 }];
  const v0 = g.nv;
  for (const row of list) {
    const r = rad(row.y);
    for (let i = 0; i <= seg; i++) {
      const a = row.tc + ((TAU - 2 * row.tc) * i) / seg;
      const s = Math.sin(a),
        c = Math.cos(a);
      const ny = row.y < 0 ? -R * k : 0,
        l = Math.hypot(1, ny);
      const shared =
        i === 0 ? blend.get(`${row.tc.toFixed(5)}|${row.y.toFixed(5)}`) : i === seg ? blend.get(`${(-row.tc).toFixed(5)}|${row.y.toFixed(5)}`) : null;
      if (shared && row.tc > 1e-4) g.v(r * s, row.y, r * c, shared[0], shared[1], shared[2], a / TAU, vOf(row.y), 1);
      else g.v(r * s, row.y, r * c, s / l, ny / l, c / l, a / TAU, vOf(row.y), 1);
    }
  }
  for (let j = 0; j < list.length - 1; j++)
    for (let i = 0; i < seg; i++)
      g.quadN(v0 + j * (seg + 1) + i, v0 + j * (seg + 1) + i + 1, v0 + (j + 1) * (seg + 1) + i + 1, v0 + (j + 1) * (seg + 1) + i);

  const th = 0.03; // thickness of the metal at the lips, a little generous so that it reads
  // edges of the opening: under the upper lip and on top of the lower lip
  g.fan(
    [
      [-hw0, cu, z0],
      [hw0, cu, z0],
      [hw0, cu + 0.01, z0 - th],
      [-hw0, cu + 0.01, z0 - th],
    ],
    [0, -1, 0.25],
    0.7,
  );
  g.fan(
    [
      [-hw0, 0, z0],
      [hw0, 0, z0],
      [hw0, -0.004, z0 - th],
      [-hw0, -0.004, z0 - th],
    ],
    [0, 1, 0.15],
    0.8,
  );
  // ... and its two sides, where the wall is cut through
  for (const s of [-1, 1])
    g.fan(
      [
        [s * hw0, 0, z0],
        [s * hw0, cu, z0],
        [s * hw0 * 0.96, cu, z0 - th],
        [s * hw0 * 0.96, 0, z0 - th],
      ],
      [-s, 0, 0.2],
      0.55,
    );
  if (inner) {
    const ri = R - th;
    const zl = z0 - th;
    // The dark line right behind the lower lip is the flue the wind comes through.
    g.fan(
      [
        [-hw0, -0.006, zl],
        [hw0, -0.006, zl],
        [hw0, -0.006, zl - 0.02],
        [-hw0, -0.006, zl - 0.02],
      ],
      [0, 1, 0],
      0.03,
    );
    // The languid closes the foot. Its front edge is bevelled, and that narrow sloping face is what
    // one sees of it through the mouth: a lighter band in the lower third of the opening.
    const zb = zl - 0.02,
      zt = zl - 0.085,
      yt = cu * 0.4;
    g.fan(
      [
        [-hw0 * 0.97, -0.006, zb],
        [hw0 * 0.97, -0.006, zb],
        [hw0 * 0.97, yt, zt],
        [-hw0 * 0.97, yt, zt],
      ],
      [0, zb - zt, yt + 0.006],
      0.5,
    );
    const lang = [];
    const aL = Math.acos(zt / ri);
    for (let i = 0; i <= 12; i++) {
      const a = aL + ((TAU - 2 * aL) * i) / 12;
      lang.push([ri * Math.sin(a), yt, ri * Math.cos(a)]);
    }
    const lv = g.nv;
    for (const p of lang) g.v(p[0], p[1], p[2], 0, 1, 0, 0.5, 0.5, p[2] > 0 ? 0.3 : 0.12);
    for (let i = 1; i < lang.length - 1; i++) g.triN(lv, lv + i, lv + i + 1);
    // Inside wall and a dark lid: what one sees through the mouth is the shaded inside of the pipe,
    // dim but not a hole.
    rings(g, circle(Math.max(8, seg >> 1), tm * 0.9, TAU - 1.8 * tm), [
      { r: ri, y: -0.006, nr: -1, ny: 0, c: 0.22 },
      { r: ri, y: cu + 0.1, nr: -1, ny: 0, c: 0.15 },
      { r: ri, y: UT - 0.02, nr: -1, ny: 0, c: 0.08 },
    ]);
    const lid = circle(Math.max(8, seg >> 1)).map((a) => [ri * Math.sin(a), UT - 0.02, ri * Math.cos(a)]);
    g.fan(lid, [0, -1, 0], 0.05);
  }
  return g;
}

/**
 * The mouth of a small pipe far inside the organ, on the tier that counts its triangles: the round
 * wall, and the opening as a dark slot laid on it.
 */
function plainMouthGeo({ seg }) {
  const g = new Geo();
  const { half: tm, cutUp: cu, below: LB, above: UT, taper: k } = MOUTH;
  rings(g, circle(seg), [
    { r: R * (1 - k * LB), y: -LB, nr: 1, ny: -R * k, v: 0 },
    { r: R, y: 0, nr: 1, ny: 0, v: LB / (LB + UT) },
    { r: R, y: UT, nr: 1, ny: 0, v: 1 },
  ]);
  const hw = R * Math.sin(tm),
    z = R * 1.01;
  g.fan(
    [
      [-hw, 0, z],
      [hw, 0, z],
      [hw, cu, z],
      [-hw, cu, z],
    ],
    [0, 0, 1],
    0.04,
  );
  g.fan(
    [
      [-hw, cu, z],
      [hw, cu, z],
      [0, cu + 0.7, z],
    ],
    [0, 0.1, 1],
    0.8,
  );
  return g;
}

/**
 * Ears: the thin plates soldered to both sides of the mouth of a large pipe to steady the sheet of
 * wind. They stand on the crease itself, within the outline of the pipe, and from the front one
 * sees them edge-on: two fine lines beside the opening, not brackets. Small pipes have none.
 */
function earsGeo() {
  const g = new Geo();
  const { half: tm, cutUp: cu } = MOUTH;
  const z0 = R * Math.cos(tm),
    hw0 = R * Math.sin(tm);
  for (const s of [-1, 1]) {
    const e0 = g.nv;
    g.box(0, cu / 2, 0.03, 0.006, cu + 0.09, 0.07, { bevel: 0.002, c: 0.8 });
    g.xform(e0, new Matrix4().makeTranslation(s * (hw0 + 0.001), 0, z0 - 0.012).multiply(new Matrix4().makeRotationY(s * 0.06)));
  }
  return g;
}

/**
 * The foot: a plain cone that stands in the toe board on a toe a little under a third of the
 * pipe's width (narrower, and a row of feet reads as a row of sharpened pencils). Darkened
 * towards the board, where little light reaches and where a century of hands has dulled the metal.
 */
const TOE = 0.15;
function footGeo({ seg, plain }) {
  const g = new Geo();
  const top = R * (1 - MOUTH.taper * MOUTH.below);
  if (plain) {
    // the many small pipes of the low tier: a cone is a cone
    rings(g, circle(seg), [
      { r: TOE, y: 0, nr: 1, ny: -0.35, c: 0.45, v: 0 },
      { r: top, y: 1, nr: 1, ny: -0.32, c: 1, v: 1 },
    ]);
    return g;
  }
  rings(g, circle(seg), [
    { r: TOE - 0.025, y: 0, nr: 1, ny: -1.2, c: 0.35, v: 0 },
    { r: TOE, y: 0.02, nr: 1, ny: -0.35, c: 0.45, v: 0.02 },
    { r: TOE + (top - TOE) * 0.12, y: 0.13, nr: 1, ny: -0.32, c: 0.62, v: 0.13 },
    { r: TOE + (top - TOE) * 0.3, y: 0.314, nr: 1, ny: -0.32, c: 0.8, v: 0.31 },
    { r: TOE + (top - TOE) * 0.6, y: 0.61, nr: 1, ny: -0.32, c: 0.93, v: 0.61 },
    { r: top, y: 1, nr: 1, ny: -0.32, c: 1, v: 1 },
  ]);
  return g;
}

function bodyGeo({ seg }) {
  const g = new Geo();
  rings(g, circle(seg), [
    { r: R, y: 0, nr: 1, ny: 0, v: 0 },
    { r: R, y: 1, nr: 1, ny: 0, v: 1 },
  ]);
  return g;
}

/**
 * The top of an open pipe: a rim with real thickness, the dark inside, and (for the front
 * pipes) the tuning slot at the back with its rolled-down tongue of metal.
 */
function topGeo({ seg, slot, slide }) {
  const g = new Geo();
  const th = 0.035,
    ri = R - th,
    TS = TOP_LEN;
  const rim = [];
  for (const deg of [30, 90, 150]) {
    const a = (deg * Math.PI) / 180;
    rim.push({ r: R - th / 2 + (th / 2) * Math.cos(a), y: -0.02 + 0.02 * Math.sin(a), nr: Math.cos(a), ny: Math.sin(a), v: 0.98 });
  }
  const rows = [
    { r: R, y: -TS, nr: 1, ny: 0, v: 0 },
    { r: R, y: -1.2, nr: 1, ny: 0, v: 0.2 },
    { r: R, y: -0.32, nr: 1, ny: 0, v: 0.8 },
    { r: R, y: -0.02, nr: 1, ny: 0, v: 0.97 },
    ...rim,
    { r: ri, y: -0.02, nr: -1, ny: 0, c: 0.7, v: 0.97 },
    { r: ri, y: -0.32, nr: -1, ny: 0, c: 0.3, v: 0.8 },
    { r: ri, y: -1.2, nr: -1, ny: 0, c: 0.06, v: 0.2 },
    { r: ri, y: -TS, nr: -1, ny: 0, c: 0.03, v: 0 },
  ];
  if (slot) {
    const as = 0.3;
    rings(g, circle(seg, Math.PI + as, TAU - 2 * as), rows);
    rings(g, [Math.PI - as, Math.PI, Math.PI + as], rows, (i, j) => j === 1 || j === 8);
    // the four cut edges of the slot
    for (const s of [-1, 1]) {
      const a = Math.PI + s * as,
        sn = Math.sin(a),
        cs = Math.cos(a);
      g.fan(
        [
          [R * sn, -1.2, R * cs],
          [R * sn, -0.32, R * cs],
          [ri * sn, -0.32, ri * cs],
          [ri * sn, -1.2, ri * cs],
        ],
        [-s * cs, 0, s * sn],
        0.75,
      );
    }
    for (const [y, ny] of [
      [-0.32, -1],
      [-1.2, 1],
    ]) {
      const e = [Math.PI - as, Math.PI, Math.PI + as];
      g.fan(
        [...e.map((a) => [R * Math.sin(a), y, R * Math.cos(a)]), ...e.reverse().map((a) => [ri * Math.sin(a), y, ri * Math.cos(a)])],
        [0, ny, 0],
        0.7,
      );
    }
    // The tongue cut out of the slot is rolled down into a scroll; rolling it further raises the pitch.
    const sc = new Geo();
    const rs = 0.075,
      hl = R * Math.sin(as) * 0.96;
    sc.lathe(
      [
        [0, -hl],
        [rs, -hl],
        [rs, hl],
        [0, hl],
      ],
      Math.max(8, seg >> 2),
      { c: 0.9 },
    );
    g.add(sc, new Matrix4().makeTranslation(0, -1.2 - rs * 0.2, -(R + rs * 0.8)).multiply(new Matrix4().makeRotationZ(Math.PI / 2)));
  } else {
    // pipes of the inner ranks are many and small: the rim and a short dark throat are enough
    rings(g, circle(seg), [rows[0], rows[3], rim[1], rows[7], { r: ri, y: -0.6, nr: -1, ny: 0, c: 0.05, v: 0.6 }]);
  }
  if (slide) {
    // Inside pipes are tuned with a sprung collar that slides on the top of the pipe.
    const ro = R * 1.05;
    rings(g, circle(seg), [
      { r: R, y: -0.95, nr: 0, ny: -1, c: 0.6 },
      { r: ro, y: -0.95, nr: 0, ny: -1, c: 0.6 },
      { r: ro, y: -0.95, nr: 1, ny: 0, c: 0.9 },
      { r: ro, y: 0.14, nr: 1, ny: 0, c: 0.95 },
      { r: ro - 0.012, y: 0.15, nr: 0, ny: 1, c: 0.9 },
      { r: ro - 0.03, y: 0.14, nr: -1, ny: 0, c: 0.5 },
      { r: ro - 0.03, y: 0.0, nr: -1, ny: 0, c: 0.25 },
    ]);
  }
  // Nothing of the world may be seen through a pipe: a black floor deep inside closes it.
  g.fan(
    circle(Math.max(6, seg >> 1)).map((a) => [ri * Math.sin(a), slot ? -TS + 0.01 : -0.59, ri * Math.cos(a)]),
    [0, 1, 0],
    0.02,
  );
  return g;
}

/** Cap of a stopped pipe (Gedackt), with the little felt-packed lid that is moved to tune it. */
function capGeo({ seg }) {
  const g = new Geo();
  const ro = R * 1.07;
  rings(g, circle(seg), [
    { r: R, y: -CAP_LEN, nr: 0, ny: -1, c: 0.5 },
    { r: ro, y: -CAP_LEN, nr: 0, ny: -1, c: 0.5 },
    { r: ro, y: -CAP_LEN, nr: 1, ny: 0, c: 0.85 },
    { r: ro, y: -0.03, nr: 1, ny: 0 },
    { r: ro - 0.03, y: 0, nr: 0.3, ny: 1 },
    { r: 0.0001, y: 0.025, nr: 0, ny: 1 },
  ]);
  return g;
}

/** Chimney of a Rohrflöte: the small open tube soldered into the cap. */
function chimneyGeo({ seg }) {
  const g = new Geo();
  const n = Math.max(6, seg >> 1);
  rings(g, circle(n), [
    { r: 0.13, y: 0, nr: 1, ny: 0 },
    { r: 0.13, y: 0.85, nr: 1, ny: 0 },
    { r: 0.115, y: 0.86, nr: 0, ny: 1 },
    { r: 0.1, y: 0.85, nr: -1, ny: 0, c: 0.4 },
    { r: 0.1, y: 0.3, nr: -1, ny: 0, c: 0.03 },
  ]);
  g.fan(
    circle(n).map((a) => [0.1 * Math.sin(a), 0.31, 0.1 * Math.cos(a)]),
    [0, 1, 0],
    0.02,
  );
  return g;
}

/** Boot of a reed pipe: the socket that holds the reed, with its block and the tuning wire. */
function bootGeo({ seg }) {
  const g = new Geo();
  const n = Math.max(8, seg);
  rings(g, circle(n), [
    { r: 0.1, y: 0, nr: 1, ny: -1, c: 0.4 },
    { r: 0.16, y: 0.05, nr: 1, ny: -0.5, c: 0.5 },
    { r: 0.42, y: 1.2, nr: 1, ny: -0.25, c: 0.9 },
    { r: 0.5, y: 1.5, nr: 1, ny: -0.1 },
    { r: 0.5, y: 4.2, nr: 1, ny: 0 },
    { r: 0.5, y: 4.2, nr: 0, ny: -1, c: 0.7 },
    { r: 0.56, y: 4.2, nr: 0, ny: -1, c: 0.7 },
    { r: 0.56, y: 4.2, nr: 1, ny: 0, c: 0.8 },
    { r: 0.56, y: 4.75, nr: 1, ny: 0, c: 0.8 },
    { r: 0.5, y: 4.85, nr: 0.3, ny: 1, c: 0.8 },
    { r: 0.14, y: 4.9, nr: 0, ny: 1, c: 0.6 },
  ]);
  // tuning wire: a thin rod bent over at the top
  const w0 = g.nv;
  g.box(0, 5.5, 0, 0.045, 1.3, 0.045, { bevel: 0.01, c: 0.7 });
  g.box(0.1, 6.13, 0, 0.24, 0.045, 0.045, { bevel: 0.01, c: 0.7 });
  g.xform(w0, new Matrix4().makeTranslation(0.36, 0, 0));
  return g;
}

/** Resonator of a trumpet: a long inverted cone, open at the top. */
function resonatorGeo({ seg }) {
  const g = new Geo();
  const th = 0.03;
  rings(g, circle(seg), [
    { r: 0.09, y: 0, nr: 1, ny: -0.2, v: 0 },
    { r: R, y: 1, nr: 1, ny: -0.2, v: 2 },
    { r: R - th / 2, y: 1.001, nr: 0, ny: 1, v: 2 },
    { r: R - th, y: 1, nr: -1, ny: 0.2, c: 0.55, v: 2 },
    { r: 0.3, y: 0.55, nr: -1, ny: 0.2, c: 0.05, v: 1 },
  ]);
  g.fan(
    circle(Math.max(8, seg >> 1)).map((a) => [0.3 * Math.sin(a), 0.551, 0.3 * Math.cos(a)]),
    [0, 1, 0],
    0.02,
  );
  return g;
}

// ---- wooden pipes -------------------------------------------------------------------------

export const WOOD = { foot: 0.9, mouth: 2.0, depth: 1.2 };

/**
 * Lower end of a wooden pipe, for a pipe of width 1: turned foot, block, cap, mouth with
 * its bevelled upper lip. The bevel is cut on the outside, as on a real Gedackt.
 */
function woodMouthGeo(plain = false) {
  const g = new Geo();
  const t = 0.09,
    b0 = WOOD.foot,
    dz = WOOD.depth,
    zf = dz / 2;
  g.lathe(
    [
      [0.1, 0],
      [0.15, 0.04],
      [0.21, b0 - 0.12],
      [0.26, b0 - 0.1],
      [0.26, b0],
    ],
    plain ? 6 : 10,
    { c: 0.85, cFn: (r, y) => 0.45 + 0.5 * Math.min(1, y / 0.5) },
  );
  const o = { bevel: plain ? 0 : 0.012, grain: 1 };
  g.box(0, b0 + 0.375, 0, 1, 0.75, dz, o); // block
  for (const s of [-1, 1]) g.box(s * (0.5 - t / 2), b0 + 0.9, 0, t, 0.3, dz, o); // cheeks of the mouth
  g.box(0, b0 + 0.9, -zf + t / 2, 1 - 2 * t, 0.3, t, { ...o, c: 0.12 }); // back wall seen through the mouth
  g.fan(
    [
      [-0.5 + t, b0 + 0.752, zf - 0.02],
      [0.5 - t, b0 + 0.752, zf - 0.02],
      [0.5 - t, b0 + 0.752, -zf + t],
      [-0.5 + t, b0 + 0.752, -zf + t],
    ],
    [0, 1, 0],
    0.16,
  );
  g.box(0, b0 + 1.525, -0.065, 1, 0.95, dz - 0.13, o); // pipe above the mouth, less the front board
  // front board with the lip bevel
  const y0 = b0 + 1.05,
    y1 = b0 + 1.6,
    y2 = b0 + WOOD.mouth,
    zi = zf - 0.13;
  g.fan(
    [
      [-0.5, y0, zi],
      [0.5, y0, zi],
      [0.5, y1, zf],
      [-0.5, y1, zf],
    ],
    [0, -0.13, 0.55],
    0.92,
    1,
  );
  g.fan(
    [
      [-0.5, y1, zf],
      [0.5, y1, zf],
      [0.5, y2, zf],
      [-0.5, y2, zf],
    ],
    [0, 0, 1],
    1,
    1,
  );
  for (const s of [-1, 1])
    g.fan(
      [
        [s * 0.5, y0, zi],
        [s * 0.5, y1, zf],
        [s * 0.5, y2, zf],
        [s * 0.5, y2, zi],
      ],
      [s, 0, 0],
      1,
      1,
    );
  g.fan(
    [
      [-0.5, y0, zi],
      [0.5, y0, zi],
      [0.5, y0, zi - 0.03],
      [-0.5, y0, zi - 0.03],
    ],
    [0, -1, 0],
    0.5,
  );
  g.box(0, b0 + 0.36, zf + 0.045, 1.0, 0.7, 0.09, { ...o, bevel: plain ? 0 : 0.02 }); // the cap, screwed to the block
  // four screws hold the cap: it has to come off when the pipe is voiced
  for (const sx of plain ? [] : [-0.36, 0.36]) {
    for (const sy of [0.12, 0.6]) {
      const s0 = g.nv;
      g.lathe(
        [
          [0.04, 0],
          [0.04, 0.012],
          [0, 0.022],
        ],
        6,
        { c: 0.45 },
      );
      g.xform(s0, new Matrix4().makeTranslation(sx, b0 + sy, zf + 0.09).multiply(new Matrix4().makeRotationX(Math.PI / 2)));
    }
  }
  return g;
}

function woodBodyGeo() {
  const g = new Geo();
  g.box(0, 0.5, 0, 1, 1, WOOD.depth, { bevel: 0.012, grain: 1 });
  return g;
}

/** Stopper with its turned handle: pulling or pushing it tunes the pipe. */
function woodStopperGeo(plain = false) {
  const g = new Geo();
  g.box(0, -0.04, 0, 0.8, 0.12, WOOD.depth - 0.2, { bevel: plain ? 0 : 0.01, c: 0.8 });
  g.box(0, -0.12, 0, 0.84, 0.05, WOOD.depth - 0.16, { bevel: 0.0, c: 0.25 });
  g.lathe(
    [
      [0.075, 0.02],
      [0.075, 0.26],
      [0.13, 0.32],
      [0.15, 0.4],
      [0.11, 0.5],
      [0, 0.53],
    ],
    plain ? 6 : 10,
    { c: 0.85 },
  );
  return g;
}

/** Unit geometries for one level of detail. A generator: it yields after every part, so that the build can be interrupted (index.js). */
export function* pipeParts(detail) {
  const d = {
    hero: { seg: 44, flat: 8, rows: 8, inner: true, slot: true },
    heroMid: { seg: 28, flat: 6, rows: 6, inner: true, slot: true },
    heroSmall: { seg: 20, flat: 4, rows: 4, inner: true, slot: true },
    heroLow: { seg: 12, flat: 3, rows: 3, inner: true, slot: false },
    heroTiny: { seg: 10, flat: 2, rows: 3, inner: false, slot: false },
    rank: { seg: 14, flat: 2, rows: 2, inner: true, slide: true },
    rankMid: { seg: 10, flat: 2, rows: 2, inner: true, slide: false },
    rankLow: { seg: 6, flat: 1, rows: 1, inner: false, slide: false, plain: true },
  }[detail];
  const hero = detail.startsWith('hero');
  const plain = detail === 'rankLow';
  const out = {};
  out.foot = footGeo(d).build(true);
  yield;
  // The wall of the mouth part needs fewer segments than the body: its rows are dense already,
  // and its silhouette is hidden between the foot and the body.
  out.mouth = (plain ? plainMouthGeo(d) : mouthGeo({ ...d, seg: hero ? Math.max(8, Math.round(d.seg * 0.64)) : d.seg })).build(true);
  yield;
  out.body = bodyGeo(d).build(true);
  out.top = topGeo(d).build(true);
  yield;
  if (hero) out.ears = earsGeo().build(true);
  else {
    out.woodMouth = woodMouthGeo(plain).build();
    out.woodBody = woodBodyGeo().build();
    out.woodStopper = woodStopperGeo(plain).build();
    yield;
    out.cap = capGeo(d).build(true);
    out.chimney = chimneyGeo(d).build(true);
    yield;
    out.boot = bootGeo(d).build(true);
    out.resonator = resonatorGeo(d).build(true);
  }
  return out;
}

/**
 * Collects pipes and turns them into one InstancedMesh per part.
 * A pipe is given by where its toe stands, which way its mouth looks, its diameter,
 * the length of its foot and the length of its body.
 */
export class PipeSet {
  constructor(seed = 1) {
    this.m = {};
    this.col = {};
    this.uv = {};
    this.own = {};
    this.rand = rng(seed);
    this.count = 0;
  }

  /**
   * uv: [scale u, scale v, offset u, offset v] of this part's place on the sheet of metal (or the plank).
   * own: [height of the board the pipe stands on, a number between 0 and 1 that is this pipe's alone]:
   * the front pipes use them to be duller near their feet and to differ from their neighbours.
   */
  put(part, matrix, color, uv, own) {
    (this.m[part] ||= []).push(matrix);
    (this.col[part] ||= []).push(color);
    (this.uv[part] ||= []).push(uv[0], uv[1], uv[2], uv[3]);
    (this.own[part] ||= []).push(own[0], own[1]);
  }

  tint(spread, tone = 1) {
    const k = tone * (1 - spread * this.rand());
    return new Color(k, k, k * (1 - 0.03 * this.rand()));
  }

  /** Metal flue pipe. top: 'open' | 'cap' | 'chimney'. ears: the big front pipes have them. */
  flue({ x, y, z, ry = 0, D, foot, len, top = 'open', spread = 0.1, tone = 1, ears = false }) {
    const c = this.tint(spread, tone);
    // Every pipe is cut from its own sheet: its own place in the texture, at the true size of the
    // metal (the texture is one turn round the pipe and 1.4 m along it, whatever the pipe).
    const ou = this.rand(),
      ov = this.rand() * 7;
    const sheet = (len0, at) => [1, len0 / 1.4, ou, ov + at / 1.4];
    const own = [y, this.rand()];
    const footLen = Math.max(0.02, foot - MOUTH.below * D);
    this.put('foot', trs(x, y, z, ry, D, footLen, D), c, sheet(footLen, 0), own);
    this.put('mouth', trs(x, y + foot, z, ry, D), c, sheet((MOUTH.below + MOUTH.above) * D, footLen), own);
    if (ears) this.put('ears', trs(x, y + foot, z, ry, D), c, sheet(D, footLen), own);
    const endLen = top === 'open' ? TOP_LEN : CAP_LEN;
    const bodyLen = Math.max(0.001, len - (MOUTH.above + endLen) * D);
    this.put('body', trs(x, y + foot + MOUTH.above * D, z, ry, D, bodyLen, D), c, sheet(bodyLen, foot + MOUTH.above * D), own);
    const yTop = y + foot + MOUTH.above * D + bodyLen + endLen * D;
    const end = sheet(endLen * D, foot + len);
    if (top === 'open') this.put('top', trs(x, yTop, z, ry, D), c, end, own);
    else {
      this.put('cap', trs(x, yTop, z, ry, D), c, end, own);
      if (top === 'chimney') this.put('chimney', trs(x, yTop, z, ry, D), c, end, own);
    }
    this.count++;
    return yTop;
  }

  /** Reed pipe: boot of fixed proportions, resonator of the given length and top diameter. */
  reed({ x, y, z, ry = 0, D, len, boot = 0.045, tone = 1 }) {
    const c = this.tint(0.1, tone);
    const uv = [1, len / 1.4, this.rand(), this.rand() * 7];
    const own = [y, this.rand()];
    this.put('boot', trs(x, y, z, ry, boot), c, uv, own);
    this.put('resonator', trs(x, y + boot * 4.88, z, ry, D, len, D), c, uv, own);
    this.count++;
  }

  /** Stopped wooden pipe of square section. */
  wood({ x, y, z, ry = 0, W, len }) {
    const c = this.tint(0.22);
    const uv = [1, 1, this.rand() * 5, this.rand() * 5];
    const own = [y, this.rand()];
    this.put('woodMouth', trs(x, y, z, ry, W), c, uv, own);
    const y0 = y + (WOOD.foot + WOOD.mouth) * W;
    this.put('woodBody', trs(x, y0, z, ry, W, len, W), c, uv, own);
    this.put('woodStopper', trs(x, y0 + len, z, ry, W), c, uv, own);
    this.count++;
  }

  /** materials: { metal, wood }. Returns a group of InstancedMeshes, one per part. */
  build(parts, materials, { castShadow = true, receiveShadow = true } = {}) {
    const group = new Group();
    for (const part of Object.keys(this.m)) {
      const mat = part.startsWith('wood') ? materials.wood : materials.metal;
      const mesh = instanced(parts[part], mat, this.m[part], this.col[part], this.uv[part], this.own[part]);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.name = `${this.label || 'pipes'}-${part}`;
      group.add(mesh);
    }
    return group;
  }
}
