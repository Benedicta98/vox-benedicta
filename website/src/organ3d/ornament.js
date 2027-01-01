// Pipe shades: the pierced, gilded carving that closes the space between the pipe tops and
// the cornice. They are real geometry (scrolls and leaves cut out of a board and bevelled),
// not a texture with holes: the bevels are what catches the window light, and behind the
// piercing lies a dark wooden board (buildGround).
import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import { rng } from './util.js';

/** Outline of a stroke of varying width along a centre line: the basic carved element. */
function stroke(pts, widths, capSegs = 3) {
  const n = pts.length;
  const left = [],
    right = [];
  const tangent = (i) => {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };
  for (let i = 0; i < n; i++) {
    const t = tangent(i),
      w = typeof widths === 'number' ? widths : widths[i];
    left.push([pts[i][0] - t[1] * w, pts[i][1] + t[0] * w]);
    right.push([pts[i][0] + t[1] * w, pts[i][1] - t[0] * w]);
  }
  const out = [...left];
  const cap = (i, dir) => {
    // half circle round the end of the stroke, from the left edge to the right (or back)
    const t = tangent(i),
      w = typeof widths === 'number' ? widths : widths[i];
    const base = Math.atan2(t[0] * dir, -t[1] * dir);
    for (let k = 1; k < capSegs; k++) {
      const a = base - (Math.PI * k) / capSegs;
      out.push([pts[i][0] + Math.cos(a) * w, pts[i][1] + Math.sin(a) * w]);
    }
  };
  cap(n - 1, 1);
  for (let i = n - 1; i >= 0; i--) out.push(right[i]);
  cap(0, -1);
  return out;
}

/** Centre line of a volute: a spiral that tightens towards its eye. */
function spiral(cx, cy, r0, a0, turns, hand, segsPerTurn) {
  const n = Math.max(6, Math.round(turns * segsPerTurn));
  const pts = [],
    ws = [];
  const r1 = r0 * 0.14;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const r = r0 * Math.pow(r1 / r0, t);
    const a = a0 + hand * turns * Math.PI * 2 * t;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    ws.push(r0 * (0.13 - 0.075 * t));
  }
  return { pts, ws, eye: pts[n], eyeR: r0 * 0.1 };
}

/** A leaf: a curved stroke that swells and comes to a point. */
function leaf(bx, by, ang, len, width, bend) {
  const n = 7;
  const pts = [],
    ws = [];
  const prof = [0.25, 0.7, 1, 0.95, 0.72, 0.42, 0.18, 0.02];
  let x = bx,
    y = by,
    a = ang;
  for (let i = 0; i <= n; i++) {
    pts.push([x, y]);
    ws.push(width * prof[i]);
    x += (Math.cos(a) * len) / n;
    y += (Math.sin(a) * len) / n;
    a += bend / n;
  }
  return { pts, ws };
}

const disc = (cx, cy, r, n = 10) =>
  Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cy + r * Math.sin((i / n) * Math.PI * 2)]);

/**
 * Carving for one field.
 *   width     length of the panel along the front (for a tower: along its curve)
 *   edge(u)   height of the lower edge below the cornice (negative numbers), following the pipe tops
 * Returns outlines in panel coordinates: u to the right, y = 0 at the underside of the cornice.
 */
function design(width, edge, seed, detail) {
  const rand = rng(seed);
  const shapes = [];
  const bar = 0.011;
  const segs = detail === 'low' ? 7 : detail === 'medium' ? 11 : 15;
  // frame: a bar under the cornice, a ribbon along the pipe tops, and the two ends
  shapes.push(
    stroke(
      [
        [0, -bar],
        [width, -bar],
      ],
      bar,
      2,
    ),
  );
  const rib = [];
  const nRib = Math.max(8, Math.round(width / 0.04));
  for (let i = 0; i <= nRib; i++) {
    const u = (width * i) / nRib;
    rib.push([u, edge(u) + bar]);
  }
  shapes.push(stroke(rib, bar, 2));
  shapes.push(
    stroke(
      [
        [bar, 0],
        [bar, edge(0) + bar],
      ],
      bar,
      2,
    ),
  );
  shapes.push(
    stroke(
      [
        [width - bar, 0],
        [width - bar, edge(width) + bar],
      ],
      bar,
      2,
    ),
  );

  // Scrolls: a row of volutes standing on the ribbon, with more stacked above where the
  // space is tall. Neighbours touch, as they must in a pierced carving that has to hold together.
  const dMax = detail === 'low' ? 0.22 : 0.17,
    dMin = detail === 'low' ? 0.06 : 0.05;
  const top = -2 * bar;
  let u = 2 * bar;
  let hand = 1;
  let column = 0;
  while (u < width - 2 * bar - dMin * 0.5) {
    const room = width - 2 * bar - u;
    let d = dMax;
    for (let it = 0; it < 4; it++) {
      const h = top - (edge(u + d / 2) + 2 * bar);
      d = Math.min(dMax, Math.max(dMin, h), room);
      if (h > dMax && h < dMax * 1.45) d = Math.min(room, h); // one big scroll rather than a scroll and a crumb
    }
    const cxu = u + d / 2;
    let y = edge(cxu) + 2 * bar;
    let row = 0;
    while (top - y > dMin * 0.8) {
      let dd = Math.min(d, top - y);
      if (top - y - dd < dMin * 0.8) dd = top - y;
      const r0 = dd / 2;
      const cy = y + r0;
      // begin where the scroll touches its neighbour (left for the first row, below for the rest)
      const a0 = row === 0 ? (column === 0 ? -Math.PI / 2 : Math.PI) : -Math.PI / 2;
      const h = row % 2 === 0 ? hand : -hand;
      const sp = spiral(cxu, cy, r0 * 0.9, a0, 1.45 + 0.25 * rand(), h, segs);
      shapes.push(stroke(sp.pts, sp.ws, 3));
      shapes.push(disc(sp.eye[0], sp.eye[1], sp.eyeR, detail === 'low' ? 6 : 9));
      // a bead where two scrolls meet: it is what holds a pierced panel together
      const tie = r0 * 0.16;
      if (column > 0 && row === 0) shapes.push(disc(cxu - r0, cy, tie, detail === 'low' ? 6 : 8));
      if (row > 0) shapes.push(disc(cxu, y, tie, detail === 'low' ? 6 : 8));
      if (top - (y + dd) < 0.012) shapes.push(disc(cxu, y + dd, tie, detail === 'low' ? 6 : 8));
      // leaves springing from the scroll into the corners it leaves open
      if (dd > 0.085) {
        // (the low tier leaves one leaf in three on the tree)
        for (const q of detail === 'low' ? [0.2, 0.65] : [0.2, 0.5, 0.8]) {
          const a = a0 + h * Math.PI * 2 * q + (rand() - 0.5) * 0.3;
          const bx = cxu + Math.cos(a) * r0 * 0.8,
            by = cy + Math.sin(a) * r0 * 0.8;
          const lf = leaf(bx, by, a - h * 0.9, dd * 0.46, dd * 0.095, -h * 1.5);
          const tip = lf.pts[lf.pts.length - 1];
          if (tip[1] < top && tip[1] > edge(Math.min(width, Math.max(0, tip[0]))) + bar && tip[0] > bar && tip[0] < width - bar)
            shapes.push(stroke(lf.pts, lf.ws, 2));
        }
      }
      y += dd;
      row++;
    }
    u += d;
    hand = -hand;
    column++;
  }
  return shapes;
}

/**
 * Cuts a triangle into pieces narrow enough to follow the curve of a tower. A long flat one (the ribbon along the
 * pipe tops, the bar under the cornice) would run straight through the inside of it. An edge is always halved,
 * and only if it is too long itself, so two neighbours cut their common edge at the same points and no gap opens.
 */
function pieces(corners) {
  const WIDEST = 0.05;
  const done = [];
  const open = [corners];
  while (open.length) {
    const t = open.pop();
    const span = [0, 1, 2].map((k) => Math.abs(t[(k + 1) % 3].x - t[k].x));
    const k = span.indexOf(Math.max(...span));
    if (span[k] <= WIDEST) {
      done.push(t);
      continue;
    }
    const a = t[k],
      b = t[(k + 1) % 3],
      c = t[(k + 2) % 3];
    const m = {};
    for (const key of Object.keys(a)) m[key] = (a[key] + b[key]) / 2;
    open.push([a, m, c], [m, b, c]);
  }
  return done;
}

/**
 * Builds the carving as geometry. `place(u, y, out)` maps panel coordinates to the world and
 * returns the angle by which normals have to be turned (towers bend the panel round).
 * A generator: a panel has a hundred outlines and more, and extruding them all at once would hold
 * the page for a tenth of a second, so they go through a few at a time with a yield between.
 */
export function* buildShade(g, { width, edge, seed, detail, place, bend = false }) {
  const outlines = design(width, edge, seed, detail);
  const depth = 0.012;
  const o = { x: 0, y: 0, z: 0, a: 0, sx: 1 };
  place(0, 0, 0, o);
  const mirrored = o.sx < 0;
  const BATCH = 3;
  for (let b = 0; b < outlines.length; b += BATCH) {
    const shapes = outlines.slice(b, b + BATCH).map((ol) => new Shape(ol.map((p) => new Vector2(p[0], p[1]))));
    const geo = new ExtrudeGeometry(shapes, {
      depth,
      steps: 1,
      bevelEnabled: true, // even the low tier keeps the bevel: without it the carving is a paper cut-out
      bevelThickness: 0.0045,
      bevelSize: 0.004,
      bevelOffset: -0.004,
      bevelSegments: detail === 'high' ? 2 : 1,
      curveSegments: 4,
    });
    const P = geo.attributes.position,
      N = geo.attributes.normal;
    const put = (q) => {
      // Height above the ground of the board, 0 to 1: the sunk parts are darker, as gilding is in the hollows.
      const h = Math.min(1, Math.max(0, q.z / depth));
      // Leaf over red bole: the ridges are burnished bright, the hollows keep the dark warmth of the ground.
      const c = [0.3 + 0.7 * h, 0.22 + 0.78 * h, 0.14 + 0.86 * h];
      place(q.x, q.y, q.z, o);
      const ca = Math.cos(o.a),
        sa = Math.sin(o.a);
      const nx = q.nx * (o.sx || 1);
      return g.v(o.x, o.y, o.z, nx * ca + q.nz * sa, q.ny, -nx * sa + q.nz * ca, q.x, q.y, c);
    };
    for (let i = 0; i < P.count; i += 3) {
      // the back of the carving is never seen: leave it out
      if (N.getZ(i) + N.getZ(i + 1) + N.getZ(i + 2) < -0.6) continue;
      // Three corners in one line have no area and no normal, but bent round a tower they have an area. A normal of
      // nought is no number once a graphics card has normalised it, and one such pixel spreads into a black square
      // in the glow. All of them lie on the flat faces of the board: their normal is that of the front.
      const none = Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) < 1e-6;
      if (none && P.getZ(i) < 0) continue;
      const corners = [0, 1, 2].map((k) => {
        // a mirrored panel (the left-hand fields) is wound the other way round, or it would show its back
        const q = i + (mirrored && k ? 3 - k : k);
        return { x: P.getX(q), y: P.getY(q), z: P.getZ(q), nx: none ? 0 : N.getX(q), ny: none ? 0 : N.getY(q), nz: none ? 1 : N.getZ(q) };
      });
      for (const t of bend ? pieces(corners) : [corners]) g.idx.push(put(t[0]), put(t[1]), put(t[2]));
    }
    geo.dispose();
    yield;
  }
}

/**
 * The board the carving lies on: a thin sheet of the case's own timber, one skin facing the nave. Without
 * it one looks through the carving into the dark of the case, and from the aisle the gilding hangs in black
 * holes. It is made apart from the carving because, seen from inside, it is not there: the sun still
 * comes in between the scrolls.
 */
export function buildGround(g, { width, edge, place, lip = 0 }) {
  const o = { x: 0, y: 0, z: 0, a: 0, sx: 1 };
  const columns = Math.max(8, Math.round(width / 0.03));
  const back = -0.006;
  const first = g.nv;
  for (let i = 0; i <= columns; i++) {
    const u = (width * i) / columns;
    // it ends behind the ribbon that runs along the pipe tops
    for (const y of [0, edge(u) + 0.011]) {
      place(u, y, back, o);
      // the wood stands upright: its grain runs along the pipes
      g.v(o.x, o.y, o.z, Math.sin(o.a), 0, Math.cos(o.a), o.y, u, 1);
    }
  }
  for (let i = 0; i < columns; i++) {
    const a = first + i * 2;
    // a mirrored panel (the left-hand fields) is wound the other way round
    if (o.sx < 0) g.quad(a, a + 2, a + 3, a + 1);
    else g.quad(a + 1, a + 3, a + 2, a);
  }
  if (!lip) return;
  // On a tower the cornice stands further out than the carving: a soffit closes the slit between them, into which
  // the camera looks from below.
  const under = g.nv;
  for (let i = 0; i <= columns; i++) {
    const u = (width * i) / columns;
    for (const z of [back, lip]) {
      place(u, 0, z, o);
      g.v(o.x, o.y, o.z, 0, -1, 0, z, u, 0.6);
    }
  }
  for (let i = 0; i < columns; i++) {
    const a = under + i * 2;
    g.quad(a, a + 2, a + 3, a + 1);
  }
}
