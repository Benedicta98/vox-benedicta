// The case: frame-and-panel lower case, moulded impost with corbels under the towers,
// posts, rails and cornices of the upper case, and the gilded details (pipe shades,
// a single bead on each cornice). Joinery is modelled piece by piece because it is the
// joints, chamfers and mouldings that tell a cabinet from a box.
import { Matrix4 } from 'three';
import { Geo, arcPts } from './util.js';
import { PLAN } from './plan.js';
import { buildGround, buildShade } from './ornament.js';

const V = (x, y, z) => ({ x, y, z });
const RX = new Matrix4().makeRotationX(Math.PI / 2);
const T = (x, y, z) => new Matrix4().makeTranslation(x, y, z);

/** Classical cornice: frieze, cove, quarter round, soffit, corona, ogee, fillet. Height h, projection p. */
function corniceProfile(h, p) {
  const s = h / 0.44,
    q = p / 0.21;
  const pts = [
    [0, 0],
    [0, 0.1],
    [0.012, 0.1],
    [0.012, 0.115],
    ...arcPts(0.062, 0.115, 0.05, 180, 90, 6).slice(1),
    [0.062, 0.18],
    ...arcPts(0.062, 0.228, 0.048, 270, 360, 6).slice(1),
    [0.16, 0.228],
    [0.16, 0.31],
    [0.168, 0.31],
    [0.168, 0.322],
  ];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    pts.push([0.168 + 0.042 * (0.5 - 0.5 * Math.cos(Math.PI * t)), 0.322 + 0.098 * t]);
  }
  pts.push([0.21, 0.44]);
  return pts.map(([o, u]) => [o * q, u * s]);
}

/** The impost carries the whole front, so its cove is deep and its shelf wide. */
function impostProfile() {
  return [
    [0, 0],
    [0.015, 0],
    [0.015, 0.02],
    ...arcPts(0.105, 0.02, 0.09, 180, 90, 8).slice(1),
    [0.105, 0.125],
    ...arcPts(0.105, 0.17, 0.045, 270, 360, 5).slice(1),
    [0.2, 0.17],
    [0.2, 0.25],
    ...arcPts(0.2, 0.3, 0.05, 270, 360, 5).slice(1),
    [0.25, 0.32],
  ];
}

// Small mouldings, each as [out, up] pairs in metres, read upwards.
const PLINTH = [[0.05, 0], [0.05, 0.19], ...arcPts(0.05, 0.235, 0.038, 270, 180, 5).slice(1), [0.012, 0.275], [0, 0.3]];
const PANEL_MOULD = [[0.028, 0], [0.028, 0.005], ...arcPts(0.004, 0.005, 0.02, 0, 90, 5), [0.004, 0.029], [0, 0.029]];
const POST_BASE = [[0.02, 0], [0.02, 0.05], ...arcPts(0.0, 0.05, 0.02, 0, 90, 4).slice(1), [0, 0.085]];
const POST_CAP = [[0, 0], [0.006, 0], [0.006, 0.012], ...arcPts(0.024, 0.012, 0.018, 180, 90, 4).slice(1), [0.026, 0.03], [0.026, 0.06]];
const BEAD = arcPts(0, 0.009, 0.009, -90, 90, 6);
const SMALL_CORNICE = [[0, 0], [0.008, 0], [0.008, 0.01], ...arcPts(0.038, 0.01, 0.03, 180, 90, 5).slice(1), [0.045, 0.04], [0.045, 0.06]];

/** One raised-and-fielded panel with its bolection moulding, set in the opening (x0, y0)-(x1, y1) of a frame at z = 0. */
function panel(g, x0, y0, x1, y1, mould) {
  const zr = -0.024,
    zf = -0.008,
    b = Math.min(0.055, (x1 - x0) * 0.25, (y1 - y0) * 0.25);
  const k = zf - zr;
  g.fan(
    [
      [x0 + b, y0 + b, zf],
      [x1 - b, y0 + b, zf],
      [x1 - b, y1 - b, zf],
      [x0 + b, y1 - b, zf],
    ],
    [0, 0, 1],
    1,
    1,
  );
  g.fan(
    [
      [x0, y0, zr],
      [x0 + b, y0 + b, zf],
      [x0 + b, y1 - b, zf],
      [x0, y1, zr],
    ],
    [-k, 0, b],
    0.82,
    1,
  );
  g.fan(
    [
      [x1, y0, zr],
      [x1, y1, zr],
      [x1 - b, y1 - b, zf],
      [x1 - b, y0 + b, zf],
    ],
    [k, 0, b],
    0.82,
    1,
  );
  g.fan(
    [
      [x0, y0, zr],
      [x1, y0, zr],
      [x1 - b, y0 + b, zf],
      [x0 + b, y0 + b, zf],
    ],
    [0, -k, b],
    0.78,
    1,
  );
  g.fan(
    [
      [x0, y1, zr],
      [x0 + b, y1 - b, zf],
      [x1 - b, y1 - b, zf],
      [x1, y1, zr],
    ],
    [0, k, b],
    0.86,
    1,
  );
  if (mould) {
    const m0 = g.nv;
    g.sweep(PANEL_MOULD, [V(x0, 0, -y0), V(x1, 0, -y0), V(x1, 0, -y1), V(x0, 0, -y1)], { closed: true, outHint: [0, -1], c: 0.95 });
    g.xform(m0, T(0, 0, zr).multiply(RX));
  }
}

/**
 * A framed wall in its own coordinates: x from 0 to width, facing +z, frame face at z = 0.
 * Rails are set a hair behind the stiles so the joints show as they do in real joinery.
 */
function panelWall(g, width, y0, y1, { bays = 2, tiers = [0.44, 0.56], stile = 0.11, rail = 0.11, mould = true } = {}) {
  g.box(width / 2, (y0 + y1) / 2, -0.04, width, y1 - y0, 0.03, { grain: 1, c: 0.55 });
  const bayW = (width - stile * (bays + 1)) / bays;
  for (let i = 0; i <= bays; i++) g.box(i * (bayW + stile) + stile / 2, (y0 + y1) / 2, -0.0125, stile, y1 - y0, 0.035, { grain: 1, bevel: 0.004 });
  const innerH = y1 - y0 - rail * (tiers.length + 1);
  let y = y0;
  const ys = [];
  for (let j = 0; j <= tiers.length; j++) {
    for (let i = 0; i < bays; i++) g.box(stile + i * (bayW + stile) + bayW / 2, y + rail / 2, -0.014, bayW, rail, 0.032, { grain: 0, bevel: 0.004 });
    y += rail;
    if (j < tiers.length) {
      ys.push([y, y + innerH * tiers[j]]);
      y += innerH * tiers[j];
    }
  }
  for (let i = 0; i < bays; i++) for (const [a, b] of ys) panel(g, stile + i * (bayW + stile), a, stile + i * (bayW + stile) + bayW, b, mould);
}

/** Upright of the upper case with a moulded base and cap. */
function post(g, cx, z0, z1, y0, y1, w) {
  g.box(cx, (y0 + y1) / 2, (z0 + z1) / 2, w, y1 - y0, z1 - z0, { grain: 1, bevel: 0.005 });
  const path = (y) => [V(cx - w / 2, y, z0), V(cx - w / 2, y, z1), V(cx + w / 2, y, z1), V(cx + w / 2, y, z0)];
  g.sweep(POST_BASE, path(y0), { outHint: [-1, 0] });
  g.sweep(POST_CAP, path(y1 - 0.06), { outHint: [-1, 0] });
}

/** Plan of a tower: straight return, half circle, straight return. */
function towerPath(cx, r, zBackL, zBackR, y, n) {
  const pts = [V(cx - r, y, zBackL)];
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / n;
    pts.push(V(cx + r * Math.sin(a), y, PLAN.towerZ + r * Math.cos(a)));
  }
  pts.push(V(cx + r, y, zBackR));
  return pts;
}

/**
 * Corbel under a tower: a pendant, a disc, a long cove and a quarter round, turned as a half
 * solid against the wall. rTop is the radius it has to reach under the impost.
 */
function corbelProfile(yb, yTop, rTop, k) {
  const r1 = rTop - 0.07,
    y1 = yTop - 0.09,
    r0 = 0.15 * k,
    y0 = yb + 0.135;
  const pts = [
    [0.0001, yb],
    [0.045 * k, yb + 0.015],
    [0.065 * k, yb + 0.05],
    [0.04 * k, yb + 0.085],
    [0.13 * k, yb + 0.1],
    [r0, yb + 0.115],
    [r0, y0],
  ];
  for (let i = 1; i <= 8; i++) {
    const t = i / 8;
    pts.push([r0 + (r1 - r0) * (1 - Math.cos((t * Math.PI) / 2)), y0 + (y1 - y0) * Math.sin((t * Math.PI) / 2) ** 0.8]);
  }
  pts.push([r1, y1 + 0.02], ...arcPts(r1, yTop, 0.07, 270, 360, 5).slice(1));
  return pts;
}

/** Turned urn that finishes a tower. */
function finial(g, x, y, z, s) {
  const v0 = g.nv;
  g.lathe(
    [
      [0.075, 0],
      [0.08, 0.02],
      [0.045, 0.045],
      [0.038, 0.085],
      [0.06, 0.12],
      [0.1, 0.18],
      [0.108, 0.235],
      [0.085, 0.3],
      [0.04, 0.345],
      [0.03, 0.385],
      [0.05, 0.4],
      [0.05, 0.415],
      [0.022, 0.45],
      [0.03, 0.5],
      [0, 0.545],
    ],
    20,
    { crease: 50 },
  );
  g.xform(v0, T(x, y, z).multiply(new Matrix4().makeScale(s, s, s)));
}

/**
 * A course of dentils round a tower, under the corona of its cornice: small blocks at a regular
 * beat. They are tiny, but it is exactly this kind of fine, repeated detail that tells the eye how
 * large the case is.
 */
function dentils(g, cx, r, y, h, a1 = Math.PI / 2) {
  const pitch = 0.078;
  const n = Math.floor((2 * a1 * r) / pitch);
  for (let i = 0; i <= n; i++) {
    const a = -a1 + (2 * a1 * i) / n;
    const v0 = g.nv;
    g.box(0, 0, 0, 0.042, h, 0.05, { bevel: 0.0025, grain: 1 });
    g.xform(v0, T(cx + (r + 0.034) * Math.sin(a), y, PLAN.towerZ + (r + 0.034) * Math.cos(a)).multiply(new Matrix4().makeRotationY(a)));
  }
}

/**
 * Builds the case. `fields` comes from facadePipes() and tells where the pipe tops are.
 * Returns three geometries: walnut, gold, and the board behind the carving. A generator: it yields between its parts (index.js).
 */
export function* buildCase(fields, detail) {
  const w = new Geo();
  w.vary = 0.16;
  const gold = new Geo();
  const ground = new Geo();
  const H = PLAN.halfW,
    D = PLAN.depth,
    nx = PLAN.niche.halfW;
  const arcN = detail === 'low' ? 12 : detail === 'medium' ? 18 : 28;
  const lathN = detail === 'low' ? 14 : 28;
  const mould = detail !== 'low';

  // ---- right half, mirrored afterwards -----------------------------------------------------
  const v0 = w.nv,
    i0 = w.idx.length;
  {
    // lower case, front and side
    let s = w.nv;
    panelWall(w, H - nx - 0.08, PLAN.plinthH, PLAN.impostY, { bays: 2, mould });
    w.xform(s, T(nx + 0.08, 0, 0));
    yield;
    s = w.nv;
    panelWall(w, D, PLAN.plinthH, PLAN.impostY, { bays: 3, mould });
    w.xform(s, T(H, 0, 0).multiply(new Matrix4().makeRotationY(Math.PI / 2)));
    yield;
    w.sweep(PLINTH, [V(nx, 0, -0.25), V(nx, 0, 0), V(H, 0, 0), V(H, 0, -D)], { outHint: [-1, 0] });

    // pilaster and lintel that frame the console
    w.box(nx + 0.03, (PLAN.niche.top + 0.3) / 2 + 0.15, 0.0, 0.16, PLAN.niche.top - 0.3, 0.07, { grain: 1, bevel: 0.006 });
    w.sweep(
      POST_CAP,
      [
        V(nx - 0.05, PLAN.niche.top - 0.06, -0.035),
        V(nx - 0.05, PLAN.niche.top - 0.06, 0.035),
        V(nx + 0.11, PLAN.niche.top - 0.06, 0.035),
        V(nx + 0.11, PLAN.niche.top - 0.06, -0.035),
      ],
      { outHint: [-1, 0] },
    );

    // upper case: posts
    post(w, 0.63, -0.04, 0.175, PLAN.toeY, 7.62, PLAN.postW);
    post(w, 1.98, -0.04, 0.175, PLAN.toeY, 6.86, PLAN.postW);
    post(w, 2.885, -0.04, 0.175, PLAN.toeY, 6.86, 0.13);

    // rail between the two storeys of the flat; its top is the toe board of the little pipes
    w.box(1.305, 5.4, 0.05, 1.25, 0.14, 0.22, { grain: 0, bevel: 0.004 });
    w.sweep(SMALL_CORNICE, [V(0.68, 5.41, 0.16), V(1.93, 5.41, 0.16)], { outHint: [0, 1] });
    // cornice of the flat and the plain attic above it
    w.box(1.305, 6.54, 0.02, 1.25, 0.2, 0.16, { grain: 0, bevel: 0.003, c: 0.8 });
    w.sweep(corniceProfile(0.2, 0.11), [V(0.68, 6.44, 0.1), V(1.93, 6.44, 0.1)], { outHint: [0, 1] });
    w.fan(
      [
        [0.68, 6.64, 0.21],
        [1.93, 6.64, 0.21],
        [1.93, 6.64, -0.05],
        [0.68, 6.64, -0.05],
      ],
      [0, 1, 0],
      0.9,
      0,
    );
    w.box(1.305, 6.75, -0.03, 1.25, 0.22, 0.1, { grain: 0, c: 0.7 });
    gold.sweep(BEAD, [V(0.68, 6.452, 0.1), V(1.93, 6.452, 0.1)], { outHint: [0, 1] });

    yield;
    // side of the upper case: plain framed boards
    let s2 = w.nv;
    panelWall(w, D, PLAN.toeY, 6.86, { bays: 3, tiers: [0.5, 0.5], mould: false });
    w.xform(s2, T(H, 0, 0).multiply(new Matrix4().makeRotationY(Math.PI / 2)));

    yield;
    // side tower: cornice, bead, roof, corbel, finial
    const f = fields.find((q) => q.name === 'right tower');
    const r = f.radius + 0.14;
    const cp = corniceProfile(f.corniceH, 0.17);
    const path = towerPath(f.cx, r, -0.03, -D, f.shadeY, arcN);
    w.sweep(cp, path, { outHint: [-1, 0] });
    gold.sweep(
      BEAD,
      path.map((p) => V(p.x, f.shadeY + 0.012, p.z)),
      { outHint: [-1, 0] },
    );
    const top = f.shadeY + f.corniceH;
    w.fan(
      towerPath(f.cx, r + 0.17, -0.1, -D, top, arcN).map((p) => [p.x, p.y, p.z]),
      [0, 1, 0],
      0.9,
      0,
    );
    if (detail !== 'low') dentils(w, f.cx, r, f.shadeY + f.corniceH * 0.325, f.corniceH * 0.12);
    const c0 = w.nv;
    w.lathe(corbelProfile(2.02, PLAN.impostY, f.radius - 0.11, 0.9), lathN, { a0: -Math.PI / 2, arc: Math.PI, crease: 42 });
    w.xform(c0, T(f.cx, 0, 0));
    finial(w, f.cx, top, PLAN.towerZ + 0.12, 0.85);
  }
  yield;
  w.mirrorX(v0, i0);
  gold.mirrorX(0, 0);
  yield;

  // ---- parts on the axis ---------------------------------------------------------------------
  // impost: one moulding across the whole front, swelling round each tower
  const imp = [V(-H, PLAN.impostY, -D), V(-H, PLAN.impostY, 0)];
  for (const f of [
    fields.find((q) => q.name === 'left tower'),
    fields.find((q) => q.name === 'centre'),
    fields.find((q) => q.name === 'right tower'),
  ]) {
    const r = f.radius - 0.11;
    const a1 = Math.acos(-PLAN.towerZ / r); // where the circle meets the wall plane
    for (let i = 0; i <= arcN; i++) {
      const a = -a1 + (2 * a1 * i) / arcN;
      imp.push(V(f.cx + r * Math.sin(a), PLAN.impostY, PLAN.towerZ + r * Math.cos(a)));
    }
  }
  imp.push(V(H, PLAN.impostY, 0), V(H, PLAN.impostY, -D));
  w.sweep(impostProfile(), imp, { outHint: [-1, 0] });
  gold.sweep(
    BEAD.map(([o, u]) => [o + 0.105, u + 0.128]),
    imp,
    { outHint: [-1, 0] },
  );
  // the toe board: flat shelf plus a half disc under each tower
  w.fan(
    [
      [-H - 0.25, PLAN.toeY, 0.25],
      [H + 0.25, PLAN.toeY, 0.25],
      [H + 0.25, PLAN.toeY, -0.2],
      [-H - 0.25, PLAN.toeY, -0.2],
    ],
    [0, 1, 0],
    0.95,
    0,
  );
  // ... and along both sides, or the light would fall into the case behind the moulding
  for (const s of [-1, 1])
    w.fan(
      [
        [s * (H - 0.03), PLAN.toeY, -0.2],
        [s * (H + 0.25), PLAN.toeY, -0.2],
        [s * (H + 0.25), PLAN.toeY, -D],
        [s * (H - 0.03), PLAN.toeY, -D],
      ],
      [0, 1, 0],
      0.95,
      2,
    );
  for (const f of fields.filter((q) => q.kind === 'tower')) {
    const r = f.radius + 0.14;
    const a1 = Math.acos((0.25 - PLAN.towerZ) / r);
    const pts = [];
    for (let i = 0; i <= arcN; i++) {
      const a = -a1 + (2 * a1 * i) / arcN;
      pts.push([f.cx + r * Math.sin(a), PLAN.toeY, PLAN.towerZ + r * Math.cos(a)]);
    }
    w.fan(pts, [0, 1, 0], 0.95, 0);
  }

  yield;
  // central tower: corbel, cornice, body above the roof, finial
  {
    const f = fields.find((q) => q.name === 'centre');
    const r = f.radius + 0.14;
    w.lathe(corbelProfile(2.11, PLAN.impostY, f.radius - 0.11, 1), lathN, { a0: -Math.PI / 2, arc: Math.PI, crease: 42 });
    const cp = corniceProfile(f.corniceH, 0.19);
    const path = towerPath(0, r, -0.9, -0.9, f.shadeY, arcN + 8);
    w.sweep(cp, path, { outHint: [-1, 0] });
    gold.sweep(
      BEAD,
      path.map((p) => V(p.x, f.shadeY + 0.012, p.z)),
      { outHint: [-1, 0] },
    );
    const top = f.shadeY + f.corniceH;
    w.fan(
      towerPath(0, r + 0.19, -1.0, -1.0, top, arcN + 8).map((p) => [p.x, p.y, p.z]),
      [0, 1, 0],
      0.9,
      0,
    );
    if (detail !== 'low') dentils(w, 0, r, f.shadeY + f.corniceH * 0.325, f.corniceH * 0.12);
    for (const s of [-1, 1]) w.box(s * 0.655, (6.86 + 7.62) / 2, -0.43, 0.05, 0.76, 0.96, { grain: 1 });
    w.box(0, (6.86 + 7.62) / 2, -0.9, 1.36, 0.76, 0.05, { grain: 0 });
    finial(w, 0, top, PLAN.towerZ + 0.16, 1);
  }

  yield;
  // lintel and frieze over the console
  w.box(0, PLAN.niche.top + 0.08, 0.0, 2 * nx + 0.22, 0.16, 0.07, { grain: 0, bevel: 0.006 });
  w.sweep(SMALL_CORNICE, [V(-nx - 0.11, PLAN.niche.top + 0.1, 0.035), V(nx + 0.11, PLAN.niche.top + 0.1, 0.035)], { outHint: [0, 1] });
  {
    const s = w.nv;
    panelWall(w, 2 * nx + 0.16, PLAN.niche.top + 0.16, PLAN.impostY, { bays: 3, tiers: [1], stile: 0.09, rail: 0.06, mould });
    w.xform(s, T(-nx - 0.08, 0, 0));
  }

  // back, roof and the board that closes the flats above their cornice
  w.box(0, 6.86 / 2, -D + 0.02, 2 * H, 6.86, 0.04, { grain: 1, c: 0.6 });
  w.box(0, 6.89, -D / 2 + 0.03, 2 * H + 0.1, 0.06, D + 0.06, { grain: 0, c: 0.8 });

  // ---- pipe shades -----------------------------------------------------------------------------
  let seed = 7;
  for (const f of fields) {
    yield;
    seed += 13;
    const drop = 0.075; // the carving hangs a hand's breadth over the ends of the pipes
    if (f.kind === 'tower') {
      const rs = f.radius + f.dias[0] / 2 + 0.018;
      const aMax = (88 * Math.PI) / 180;
      const pts = f.tops.map((t) => ({ u: (t.u / f.radius + aMax) * rs, y: t.y - f.shadeY - drop }));
      const panel = {
        width: 2 * aMax * rs,
        edge: interp(pts),
        seed: f.cx < 0 ? seed + 1 : seed, // the two side towers are a pair, not copies
        detail,
        bend: true,
        lip: f.radius + 0.14 - rs, // as far as the lower edge of the cornice
        place: (u, y, z, o) => {
          const a = u / rs - aMax;
          o.x = f.cx + (rs + z) * Math.sin(a);
          o.y = f.shadeY + y;
          o.z = PLAN.towerZ + (rs + z) * Math.cos(a);
          o.a = a;
          o.sx = 1;
        },
      };
      yield* buildShade(gold, panel);
      buildGround(ground, panel);
    } else {
      const pts = f.tops.map((t) => ({ u: t.u, y: t.y - f.shadeY - drop }));
      const panel = {
        width: f.x1 - f.x0,
        edge: interp(pts),
        seed: seed + (f.side < 0 ? 0 : 3),
        detail,
        place: (u, y, z, o) => {
          o.x = f.side * (f.x0 + u);
          o.y = f.shadeY + y;
          o.z = 0.15 + z;
          o.a = 0;
          o.sx = f.side;
        },
      };
      yield* buildShade(gold, panel);
      buildGround(ground, panel);
    }
  }
  return { wood: w, gold, ground };
}

/** Straight-line interpolation through the pipe tops, held level beyond the outermost pipes. */
function interp(pts) {
  const s = [...pts].sort((a, b) => a.u - b.u);
  return (u) => {
    if (u <= s[0].u) return s[0].y;
    for (let i = 0; i < s.length - 1; i++) {
      if (u <= s[i + 1].u) {
        const t = (u - s[i].u) / (s[i + 1].u - s[i].u);
        return s[i].y + (s[i + 1].y - s[i].y) * t;
      }
    }
    return s[s.length - 1].y;
  };
}
