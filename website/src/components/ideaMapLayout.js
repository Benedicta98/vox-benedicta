/**
 * Where the stars of the map of ideas stand. Everything comes from the topics' own `related` links and is worked
 * out the same way every time: no chance, no clock. It runs while the page is built; the browser only gets numbers.
 *
 * layIdeas(topics, titles, themes) → { width, height, stars, lines, row }
 *   stars   [{ slug, x, y, links, place, wide, near }] in the order of `topics`
 *             x, y    in a field of width × height
 *             links   how many lines meet in the star
 *             place   where the name stands beside its star: e, w, s, n, at a corner (se, sw, ne, nw), or under or
 *                     over it but begun (s-e, n-e) or ended (s-w, n-w) just past it
 *             wide    how much width the name may take, so that it breaks as it was measured here
 *             near    the indexes of the stars it is joined to
 *   lines   [[a, b]] pairs of indexes, each link once, whichever of the two topics names the other
 *   row     the order for a narrow window, where the stars stand under each other: related ones as near as can be
 */
const WIDTH = 1000;
const HEIGHT = 470;
/* How much room is kept free beside the figure for the names at its ends: the margin that leaves the names clearest wins. */
const EDGES = [150, 165, 180, 195];
const EDGE = { top: 46, bottom: 80 };
/* A name in the serif of the site at 1.62 % of the field's width (editorial.css), measured in the units of the field;
   the small line under it as wide as it gets in the narrowest field that is still a sky. */
const LETTER = 7.1;
const LINE = 18.5;
const THEME = 17;
const THEME_LETTER = 7.3;
const THEME_MOST = 200;
const NAME = 150;
/* How far the name begins from the middle of its star: straight beside it, and at a corner. */
const GAP = 15;
const NEAR = 9;
/* Under or over the star a name can also begin, or end, a little way past it instead of standing centred. */
const INSET = 14;
const SPARE = 14;
const PLACES = ['s', 'e', 'w', 'n', 's-e', 's-w', 'n-e', 'n-w', 'se', 'sw', 'ne', 'nw'];

/** Liang–Barsky: does the stretch from a to b pass through the box? */
function crosses([ax, ay, bx, by], [left, top, right, bottom]) {
  let from = 0;
  let to = 1;
  const dx = bx - ax;
  const dy = by - ay;
  for (const [p, q] of [
    [-dx, ax - left],
    [dx, right - ax],
    [-dy, ay - top],
    [dy, bottom - ay],
  ]) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const u = q / p;
    if (p < 0) {
      if (u > to) return false;
      if (u > from) from = u;
    } else {
      if (u < from) return false;
      if (u < to) to = u;
    }
  }
  return true;
}

export function layIdeas(topics, titles, themes) {
  const n = topics.length;
  const at = new Map(topics.map((t, i) => [t.slug, i]));
  const known = new Set();
  const lines = [];
  topics.forEach((t, i) =>
    t.related.forEach((slug) => {
      const j = at.get(slug);
      if (j === undefined || j === i) return;
      const [a, b] = i < j ? [i, j] : [j, i];
      if (known.has(`${a}-${b}`)) return;
      known.add(`${a}-${b}`);
      lines.push([a, b]);
    }),
  );
  const links = Array(n).fill(0);
  for (const [a, b] of lines) {
    links[a]++;
    links[b]++;
  }

  // Springs along the links, and every star keeps the others away: begun on a ring, in the order of the file.
  const p = topics.map((_, i) => ({ x: Math.cos((i / n) * 2 * Math.PI + 0.4), y: Math.sin((i / n) * 2 * Math.PI + 0.4) }));
  const k = 0.62;
  const STEPS = 700;
  for (let s = 0; s < STEPS; s++) {
    const heat = 0.12 * (1 - s / STEPS) + 0.002;
    const f = p.map(() => ({ x: 0, y: 0 }));
    const act = (a, b, force) => {
      const dx = p[a].x - p[b].x;
      const dy = p[a].y - p[b].y;
      const d = Math.max(0.02, Math.hypot(dx, dy));
      const size = force(d) / d;
      f[a].x += dx * size;
      f[a].y += dy * size;
      f[b].x -= dx * size;
      f[b].y -= dy * size;
    };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) act(i, j, (d) => (k * k) / d);
    // A star with many links holds them on a slightly longer rein, so that the names around it find room.
    for (const [a, b] of lines) act(a, b, (d) => -(d * d) / (k * (1 + 0.06 * (links[a] + links[b] - 4))));
    p.forEach((q, i) => {
      const fx = f[i].x - q.x * 0.35;
      const fy = f[i].y - q.y * 0.35;
      const size = Math.max(1e-6, Math.hypot(fx, fy));
      q.x += (fx / size) * Math.min(size, heat);
      q.y += (fy / size) * Math.min(size, heat);
    });
  }
  // The figure is turned so that its longest stretch lies along the width, then fitted into the field.
  const mid = { x: p.reduce((s, q) => s + q.x, 0) / n, y: p.reduce((s, q) => s + q.y, 0) / n };
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const q of p) {
    sxx += (q.x - mid.x) ** 2;
    syy += (q.y - mid.y) ** 2;
    sxy += (q.x - mid.x) * (q.y - mid.y);
  }
  const turn = -0.5 * Math.atan2(2 * sxy, sxx - syy);
  const turned = p.map((q) => ({
    x: (q.x - mid.x) * Math.cos(turn) - (q.y - mid.y) * Math.sin(turn),
    y: (q.x - mid.x) * Math.sin(turn) + (q.y - mid.y) * Math.cos(turn),
  }));
  const span = (key) => [Math.min(...turned.map((q) => q[key])), Math.max(...turned.map((q) => q[key]))];
  const [x0, x1] = span('x');
  const [y0, y1] = span('y');
  const near = topics.map(() => []);
  for (const [a, b] of lines) {
    near[a].push(b);
    near[b].push(a);
  }
  const sizes = titles.map((title, i) => {
    const long = [...title].length * LETTER;
    const rows = Math.ceil(long / NAME);
    // The small line under the name stays in one piece, so a short name above a long one is as wide as that.
    const under = Math.min(THEME_MOST, [...themes[i]].length * THEME_LETTER);
    return { w: Math.ceil(Math.max(under, Math.min(NAME, long / rows + (rows > 1 ? 16 : 6)))), h: rows * LINE + THEME };
  });
  const heavyFirst = [...topics.keys()].sort((a, b) => links[b] - links[a] || a - b);

  /** The figure fitted into the field with this much room at its sides, and every name put where it is least in the way. */
  const fit = (edge) => {
    const stars = turned.map((q, i) => ({
      slug: topics[i].slug,
      x: Math.round(edge + ((q.x - x0) / (x1 - x0 || 1)) * (WIDTH - 2 * edge)),
      y: Math.round(EDGE.top + ((q.y - y0) / (y1 - y0 || 1)) * (HEIGHT - EDGE.top - EDGE.bottom)),
      links: links[i],
      near: near[i],
    }));
    const box = (i, place) => {
      const { w, h } = sizes[i];
      const { x, y } = stars[i];
      const off = place.length === 2 ? NEAR : GAP;
      const left =
        place.length === 3
          ? place[2] === 'e'
            ? x - INSET
            : x + INSET - w
          : place.includes('e')
            ? x + off
            : place.includes('w')
              ? x - off - w
              : x - w / 2;
      const top = place[0] === 's' ? y + off : place[0] === 'n' ? y - off - h : y - h / 2;
      return [left, top, left + w, top + h];
    };
    // A name crosses no line and covers no other star or name, if that can be had.
    const placed = Array(n).fill(null);
    const cost = (i, place) => {
      const [left, top, right, bottom] = box(i, place);
      const wide = [left - 4, top - 4, right + 4, bottom + 4];
      let c = PLACES.indexOf(place) * 0.4;
      for (const [a, b] of lines) if (crosses([stars[a].x, stars[a].y, stars[b].x, stars[b].y], wide)) c += 10;
      stars.forEach((s, j) => {
        if (j === i) return;
        if (s.x > wide[0] - 8 && s.x < wide[2] + 8 && s.y > wide[1] - 8 && s.y < wide[3] + 8) c += 60;
        if (!placed[j]) return;
        const [l, t, r, b] = box(j, placed[j]);
        if (left < r + 6 && right > l - 6 && top < b + 4 && bottom > t - 4) c += 40;
      });
      // A name may lean a little way out of the field to the side: the page has a margin there.
      return c + Math.max(0, -SPARE - left, right - (WIDTH + SPARE), 6 - top, bottom - (HEIGHT - 6)) * 6;
    };
    for (let round = 0; round < 3; round++)
      for (const i of heavyFirst) {
        placed[i] = null;
        placed[i] = PLACES.reduce((best, place) => (cost(i, place) < cost(i, best) ? place : best), PLACES[0]);
      }
    let trouble = 0;
    stars.forEach((s, i) => {
      const place = placed[i];
      placed[i] = null;
      trouble += cost(i, place);
      placed[i] = place;
      s.place = place;
      s.wide = sizes[i].w;
    });
    return { stars, trouble };
  };
  const { stars } = EDGES.map(fit).reduce((best, next) => (next.trouble < best.trouble ? next : best));

  // For a narrow window: one under the other, so ordered that related ones stand as near to each other as can be.
  const weight = (order) => {
    const where = [];
    order.forEach((i, r) => (where[i] = r));
    return lines.reduce((sum, [a, b]) => sum + (where[a] - where[b]) ** 2, 0);
  };
  let row = [...stars.keys()].sort((a, b) => stars[a].x - stars[b].x || a - b);
  for (let better = true; better;) {
    better = false;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const next = [...row];
        next.splice(j, 0, ...next.splice(i, 1));
        if (weight(next) < weight(row)) {
          row = next;
          better = true;
        }
      }
  }
  return { width: WIDTH, height: HEIGHT, stars, lines, row };
}
