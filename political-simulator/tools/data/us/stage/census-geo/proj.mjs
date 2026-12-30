// Composite "Albers USA + territories" projection used for the experiments (spherical Albers equal-area conic).
// Output units: kilometres on a flat canvas, x to the east, y to the SOUTH (screen orientation).
// A feature is assigned to a frame by its state FIPS code (never by bounding box), so islands cannot land in the wrong frame.
const R = 6371.0088, D = Math.PI / 180;
function albers(lat1, lat2, lon0, lat0) {
  const s1 = Math.sin(lat1 * D), s2 = Math.sin(lat2 * D), n = (s1 + s2) / 2, C = Math.cos(lat1 * D) ** 2 + 2 * n * s1, r0 = Math.sqrt(C - 2 * n * Math.sin(lat0 * D)) / n;
  return (lon, lat) => { let dl = lon - lon0; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360; const r = Math.sqrt(C - 2 * n * Math.sin(lat * D)) / n, t = n * dl * D; return [R * r * Math.sin(t), -R * (r0 - r * Math.cos(t))]; };
}
// frame: projection, scale factor, placement of the frame origin on the canvas (km)
export const FRAMES = {
  main: { p: albers(29.5, 45.5, -96, 37.5), k: 1, dx: 0, dy: 0 },
  '02': { p: albers(55, 65, -154, 58.5), k: 0.35, dx: -1750, dy: 1150 },   // Alaska, shrunk
  '15': { p: albers(8, 18, -157.5, 20.5), k: 1, dx: -950, dy: 1350 },      // Hawaii
  '72': { p: albers(17.5, 18.5, -66.4, 18.2), k: 1, dx: 1650, dy: 1500 },  // Puerto Rico
  '78': { p: albers(17.5, 18.5, -66.4, 18.2), k: 1, dx: 1650, dy: 1500 },  // US Virgin Islands share the PR frame
  '66': { p: albers(13, 14, 144.8, 13.45), k: 2, dx: -2150, dy: 400 },     // Guam, enlarged 2x
  '69': { p: albers(14, 18, 145.7, 16), k: 0.6, dx: -2150, dy: 650 },      // Northern Marianas (500 km chain), shrunk
  '60': { p: albers(-14.5, -14, -170.3, -14.25), k: 1.2, dx: -2150, dy: 950 }, // American Samoa (Swains Island and Rose Atoll far off: drop or clamp)
};
export function project(statefp, lon, lat) { const f = FRAMES[statefp] ?? FRAMES.main, [x, y] = f.p(lon, lat); return [x * f.k + f.dx, y * f.k + f.dy]; }
/** Projects every coordinate of a GeoJSON geometry in place. */
export function projectGeometry(g, statefp) {
  const walk = (c) => { if (typeof c[0] === 'number') { const [x, y] = project(statefp, c[0], c[1]); c[0] = Math.round(x * 1000) / 1000; c[1] = Math.round(y * 1000) / 1000; } else c.forEach(walk); };
  if (g) walk(g.coordinates); return g;
}
