// The church around the instrument, reduced to what the camera can ever see: a stone floor that
// takes the window light, the dais the organ stands on, the west wall behind it, the piers of the
// arcade, pews either side of the aisle (the dark foreground of the opening shot), and a far east
// end with three windows of dusk and a few candles for the lens to turn into soft discs.
import { Group, Matrix4, Mesh, Shape, ShapeGeometry, SphereGeometry } from 'three';
import { Geo, rng, trs, instanced } from './util.js';
import { ROOM } from './plan.js';

/** A pointed window, for the far end. */
function lancetShape(w, h) {
  const s = new Shape();
  const spring = h - w * 0.866;
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, spring);
  s.absarc(w / 2, spring, w, Math.PI, (Math.PI * 2) / 3, true);
  s.absarc(-w / 2, spring, w, Math.PI / 3, 0, true);
  s.lineTo(w / 2, 0);
  s.closePath();
  return s;
}

/** A generator: it yields between its parts (index.js). */
export function* buildRoom(materials, tier) {
  const group = new Group();
  group.name = 'room';
  const R = ROOM;
  const y0 = R.naveY;
  const mesh = (geo, mat, name, cast = false) => {
    const m = new Mesh(geo.build(), mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // ---- floor: the nave, and the dais with one step and a worn nosing
  const floor = new Geo();
  floor.fan(
    [
      [-22, y0, R.eastZ],
      [22, y0, R.eastZ],
      [22, y0, R.wallZ],
      [-22, y0, R.wallZ],
    ],
    [0, 1, 0],
    1,
    0,
  );
  const zc = (R.daisFront + R.wallZ) / 2,
    zl = R.daisFront - R.wallZ;
  floor.box(0, y0 / 2, zc, R.daisHalf * 2, -y0, zl, { bevel: 0.014, grain: 0 });
  floor.box(0, y0 * 0.75, zc + 0.19, R.daisHalf * 2 + 0.76, -y0 / 2, zl + 0.38, { bevel: 0.014, grain: 0, c: 0.92 });
  mesh(floor, materials.floor, 'floor');
  yield;

  // ---- walls and piers
  const wall = new Geo();
  // The west wall is kept dark by its own tone: it takes no shadow (see below), so the sun reaches all of it.
  wall.fan(
    [
      [-22, y0, R.wallZ],
      [22, y0, R.wallZ],
      [22, 24, R.wallZ],
      [-22, 24, R.wallZ],
    ],
    [0, 0, 1],
    0.2,
    0,
  );
  wall.fan(
    [
      [22, y0, R.eastZ],
      [-22, y0, R.eastZ],
      [-22, 24, R.eastZ],
      [22, 24, R.eastZ],
    ],
    [0, 0, -1],
    0.6,
    0,
  );
  // a string course gives the wall a scale
  wall.sweep(
    [
      [0, 0],
      [0.05, 0.02],
      [0.07, 0.06],
      [0.07, 0.1],
      [0.03, 0.13],
      [0, 0.14],
    ],
    [
      { x: -22, y: 1.3, z: R.wallZ },
      { x: 22, y: 1.3, z: R.wallZ },
    ],
    { outHint: [0, 1], c: 0.5 },
  );
  for (const z of R.piers) {
    for (const s of [-1, 1]) {
      const v0 = wall.nv;
      const onDais = z < R.daisFront && R.pierX < R.daisHalf;
      wall.lathe(
        [
          [0.66, 0],
          [0.66, 0.16],
          [0.6, 0.2],
          [0.56, 0.3],
          [0.6, 0.36],
          [0.52, 0.44],
          [0.47, 0.5],
          [0.45, 0.56],
          [0.44, 17],
        ],
        tier.arcSegments,
        { crease: 50, vScale: 0.6, c: 0.5 },
      );
      wall.xform(v0, new Matrix4().makeTranslation(s * R.pierX, onDais ? 0 : y0, z));
    }
  }
  // (They throw no shadow: that of the second pier would lie across the left-hand tower. And they take none: that
  // of the case would stand beside the organ as a hard black shape.)
  mesh(wall, materials.wall, 'walls').receiveShadow = false;
  yield;

  // ---- pews on both sides of the aisle. They face the altar, so from the west end the camera
  // looks over their backs: a dark rhythm that gives the floor a scale and the first shot a foreground.
  const pews = new Geo();
  pews.vary = 0.14;
  for (const s of [-1, 1]) {
    const xc = s * (R.aisle + 1.6);
    for (let r = 0; r < tier.pewRows; r++) {
      const z = R.pewZ + r * 0.98;
      pews.box(xc, y0 + 0.44, z, 3.2, 0.04, 0.38, { grain: 0, bevel: 0.006 });
      const b0 = pews.nv;
      pews.box(0, 0, 0, 3.2, 0.56, 0.032, { grain: 0, bevel: 0.005 });
      pews.xform(b0, new Matrix4().makeTranslation(xc, y0 + 0.7, z - 0.2).multiply(new Matrix4().makeRotationX(-0.1)));
      pews.box(xc, y0 + 0.995, z - 0.235, 3.2, 0.045, 0.06, { grain: 0, bevel: 0.008 });
      pews.box(xc, y0 + 0.2, z - 0.1, 3.1, 0.05, 0.04, { grain: 0, c: 0.6 });
      for (const e of [R.aisle, R.aisle + 3.2]) pews.box(s * e, y0 + 0.51, z - 0.04, 0.05, 1.02, 0.52, { grain: 1, bevel: 0.008 });
    }
  }
  mesh(pews, materials.pew, 'pews', true);
  yield;

  // ---- three lancets of dusk at the far end; they are never in focus
  for (const [x, w, h] of [
    [-2.1, 1.3, 7.5],
    [0, 1.5, 9],
    [2.1, 1.3, 7.5],
  ]) {
    const m = new Mesh(new ShapeGeometry(lancetShape(w, h), 10), materials.dusk);
    m.position.set(x, 3.2, R.eastZ - 0.3);
    m.rotation.y = Math.PI;
    m.name = 'east-window';
    group.add(m);
  }

  // ---- candles: small flames on two stands near the crossing
  const rand = rng(77);
  const flames = [];
  for (let i = 0; i < 9; i++) {
    const side = i < 5 ? -1 : 1;
    const s = 0.022 + rand() * 0.012;
    flames.push(trs(side * (2.6 + rand() * 1.6) + (i === 4 ? 2.2 : 0), 0.7 + rand() * 0.7, 26 + rand() * 9, 0, s, s * 1.8, s));
  }
  const candles = instanced(new SphereGeometry(1, 8, 6), materials.flame, flames);
  candles.name = 'candles';
  group.add(candles);
  return group;
}
