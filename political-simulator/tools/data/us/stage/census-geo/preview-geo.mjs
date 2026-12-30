// Ellenőrző képek a geo.json-ból, a játék olvasóján (src/usa/pack-geo.ts) keresztül: ugyanazt a visszafejtést, határkioltást és
// pontkeresést használja, amit a játék. Kimenet: stage/geo-preview/*.png (SVG-ből a sharp csomaggal).
// Használat: node tools/data/us/stage/census-geo/preview-geo.mjs [névszűrő]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { STAGE, spine } from '../../codec.mjs';
import * as G from '../../../../../src/usa/pack-geo.ts';

const OUT = path.join(STAGE, 'geo-preview'); fs.mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
const sp = spine(), NP = G.pieceCount(), NF = G.faceCount(), B = G.pieceBoxes(), A = G.arcs();
const hue = (k) => { let h = (k + 1) * 2654435761 % 4294967296; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return h; };
const color = (k) => { if (k === G.NONE) return '#555'; const h = hue(k); return `hsl(${h % 360},${45 + (h >>> 9) % 30}%,${48 + (h >>> 17) % 22}%)`; };
const fmt = (v) => (Math.round(v * 10) / 10).toString();

/** egy nézet: ablak (vászon-km), szélesség képpontban, kitöltés rétege, vonalrétegek [réteg, szín, vastagság képpontban] */
async function view(name, box, W, fill, lines, extra = () => '') {
  if (only && !name.includes(only)) return;
  const [x0, y0, x1, y1] = box, k = W / (x1 - x0), H = Math.round((y1 - y0) * k), X = (x) => fmt((x - x0) * k), Y = (y) => fmt((y - y0) * k);
  const units = fill === 'face' ? null : G.pieceUnits(fill);
  const groups = new Map(); let drawn = 0;
  for (let p = 0; p < NP; p++) {
    if (!(B[4 * p] <= x1 && B[4 * p + 2] >= x0 && B[4 * p + 1] <= y1 && B[4 * p + 3] >= y0)) continue;
    let d = ''; for (const r of G.faceRings(p)) { const pts = G.ringPoints(r); d += 'M' + X(pts[0]) + ' ' + Y(pts[1]); for (let i = 2; i < pts.length; i += 2) d += 'L' + X(pts[i]) + ' ' + Y(pts[i + 1]); d += 'Z'; }
    const c = color(units ? units[p] : p); groups.set(c, (groups.get(c) ?? '') + d); drawn++;
  }
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#0d1117"/>`;
  for (const [c, d] of groups) svg += `<path d="${d}" fill="${c}" fill-rule="evenodd"/>`;
  const inWin = (a) => { const q = A[a]; let ax0 = Infinity, ay0 = Infinity, ax1 = -Infinity, ay1 = -Infinity; for (let i = 0; i < q.length; i += 2) { ax0 = Math.min(ax0, q[i]); ax1 = Math.max(ax1, q[i]); ay0 = Math.min(ay0, q[i + 1]); ay1 = Math.max(ay1, q[i + 1]); } return ax0 <= x1 && ax1 >= x0 && ay0 <= y1 && ay1 >= y0; };
  for (const [layer, stroke, w] of lines) {
    const list = layer === 'face' ? G.borderArcs(Array.from({ length: NP }, (_, i) => i)) : G.borderArcs(G.pieceUnits(layer)); let d = '';
    for (const a of list) { if (!inWin(a)) continue; const q = A[a]; d += 'M' + X(q[0]) + ' ' + Y(q[1]); for (let i = 2; i < q.length; i += 2) d += 'L' + X(q[i]) + ' ' + Y(q[i + 1]); }
    svg += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  svg += extra({ X, Y, k, box }) + '</svg>';
  await sharp(Buffer.from(svg), { limitInputPixels: false, unlimited: true }).png().toFile(path.join(OUT, name + '.png'));
  console.log(`${name}.png  ${W}×${H}  darab: ${drawn}`);
}
const around = (lon, lat, fips, w, h = w * 0.62) => { const [x, y] = G.project(lon, lat, fips); return [x - w / 2, y - h / 2, x + w / 2, y + h / 2]; };
const insetBox = (id, m = 5) => { const f = G.insets().find((i) => i.id === id), xs = f.poly.map((p) => p[0]), ys = f.poly.map((p) => p[1]); return [Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m, Math.max(...ys) + m]; };
const frames = ({ X, Y }) => G.insets().map((f) => `<polygon points="${f.poly.map((p) => X(p[0]) + ',' + Y(p[1])).join(' ')}" fill="none" stroke="#e6edf3" stroke-width="1" stroke-dasharray="6 4"/>`).join('');
const dots = (pts, r, c) => ({ X, Y }) => pts.map((p) => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="${r}" fill="${c}" stroke="#000" stroke-width="0.5"/>`).join('');
const labels = (box) => { const o = []; for (let p = 0; p < NP; p++) if (G.hasShape(p) && B[4 * p] <= box[2] && B[4 * p + 2] >= box[0] && B[4 * p + 1] <= box[3] && B[4 * p + 3] >= box[1]) o.push(G.labelPoint(p)); return o; };
const strokeRings = (rings, c, w) => ({ X, Y }) => { let d = ''; for (const r of rings) { const pts = G.ringPoints(r); d += 'M' + X(pts[0]) + ' ' + Y(pts[1]); for (let i = 2; i < pts.length; i += 2) d += 'L' + X(pts[i]) + ' ' + Y(pts[i + 1]); d += 'Z'; } return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`; };
const both = (...fs2) => (ctx) => fs2.map((f) => f(ctx)).join('');

const nat = G.geoBounds();
await view('national-state', nat, 2400, 'st', [['cty', 'rgba(0,0,0,0.35)', 0.4], ['st', '#0d1117', 1.2]], both(frames, dots(sp.st.map((_, i) => G.stateLabel(i)), 3, '#fff')));
await view('national-cd120', nat, 2400, 'cd120', [['cd120', '#0d1117', 0.7], ['st', '#000', 1.3]], frames);
await view('national-faces', nat, 3600, 'cty', [['face', 'rgba(0,0,0,0.5)', 0.3]], frames);
for (const [name, lon, lat, fips, w] of [['houston', -95.37, 29.76, '48', 150], ['losangeles', -118.2, 34.0, '06', 150], ['newyork', -73.95, 40.72, '36', 70], ['chicago', -87.75, 41.85, '17', 90]]) {
  const box = around(lon, lat, fips, w);
  await view(`metro-${name}-sldl`, box, 1800, 'sldl', [['face', 'rgba(0,0,0,0.35)', 0.5], ['sldl', '#0d1117', 1.4], ['cty', '#fff', 1.6]], dots(labels(box), 1.6, '#fff'));
}
await view('metro-houston-centre-sldl', around(-95.37, 29.76, '48', 40), 1800, 'sldl', [['face', 'rgba(0,0,0,0.35)', 0.6], ['sldl', '#0d1117', 1.8], ['cty', '#fff', 2]], dots(labels(around(-95.37, 29.76, '48', 40)), 2.2, '#fff'));
await view('metro-houston-cd119', around(-95.37, 29.76, '48', 150), 1800, 'cd119', [['cd119', '#0d1117', 1.4], ['cty', '#fff', 1.2]]);
await view('metro-houston-cd120', around(-95.37, 29.76, '48', 150), 1800, 'cd120', [['cd120', '#0d1117', 1.4], ['cty', '#fff', 1.2]]);
await view('inset-alaska-sldl', insetBox('AK'), 1800, 'sldl', [['face', 'rgba(0,0,0,0.3)', 0.4], ['cty', '#0d1117', 1]], frames);
await view('inset-hawaii-sldl', insetBox('HI'), 1600, 'sldl', [['face', 'rgba(0,0,0,0.3)', 0.4], ['cty', '#0d1117', 1.2]], frames);
await view('inset-puertorico-vi-sldl', insetBox('PR'), 1800, 'sldl', [['face', 'rgba(0,0,0,0.3)', 0.4], ['cty', '#0d1117', 1]], frames);
{ const g = insetBox('GU'), m = insetBox('MP'), a = insetBox('AS'); await view('inset-guam-cnmi-samoa-county', [Math.min(g[0], m[0], a[0]), g[1], Math.max(g[2], m[2], a[2]), a[3]], 900, 'cty', [['cty', '#0d1117', 1]], frames); }
await view('rural-kansas-sldl', around(-99.3, 38.6, '20', 420), 1800, 'sldl', [['face', 'rgba(0,0,0,0.3)', 0.5], ['sldl', '#0d1117', 1.2], ['cty', '#fff', 0.8]]);
await view('rural-county-zoom-sldl', around(-90.9, 34.6, '05', 110), 1800, 'sldl', [['face', 'rgba(0,0,0,0.3)', 0.5], ['sldl', '#0d1117', 1.2], ['cty', '#fff', 1.2]]);
await view('newengland-sldl', around(-71.6, 43.3, '33', 260), 1800, 'sldl', [['face', 'rgba(0,0,0,0.3)', 0.4], ['sldl', '#0d1117', 0.9], ['cty', '#fff', 1]]);
// határkioltás: Michigan (két félsziget, szigetek) és Texas 18. körzete körvonala a lapok fölött
{ const mi = sp.st.findIndex((s) => s.usps === 'MI'), box = around(-85.6, 44.6, '26', 760, 620); await view('outline-michigan', box, 1500, 'cty', [['face', 'rgba(0,0,0,0.25)', 0.3]], strokeRings(G.unitOutline('st', mi), '#fff', 2)); }
{ const cd = sp.cd120.indexOf('4818'), box = around(-95.37, 29.8, '48', 90); await view('outline-tx18-cd120', box, 1500, 'sldl', [['face', 'rgba(0,0,0,0.25)', 0.4]], strokeRings(G.unitOutline('cd120', cd), '#fff', 2.5)); }
// pontkeresés: a képpontok színe a pieceAt eredménye (megye szerint színezve), fölötte a megyehatárok az ívekből – a kettőnek egybe kell esnie
if (!only || 'pick-houston'.includes(only)) {
  const box = around(-95.37, 29.76, '48', 150), W = 900, k = W / (box[2] - box[0]), H = Math.round((box[3] - box[1]) * k), buf = Buffer.alloc(W * H * 3), cty = G.pieceUnits('sldl');
  const t0 = Date.now(); let hits = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = G.pieceAt(box[0] + (i + 0.5) / k, box[1] + (j + 0.5) / k); if (p < 0) continue; hits++; const h = hue(cty[p]); buf[(j * W + i) * 3] = 60 + h % 160; buf[(j * W + i) * 3 + 1] = 60 + (h >>> 8) % 160; buf[(j * W + i) * 3 + 2] = 60 + (h >>> 16) % 160; }
  const ms = Date.now() - t0; let d = '';
  for (const a of G.borderArcs(cty)) { const q = A[a]; d += 'M' + fmt((q[0] - box[0]) * k) + ' ' + fmt((q[1] - box[1]) * k); for (let i = 2; i < q.length; i += 2) d += 'L' + fmt((q[i] - box[0]) * k) + ' ' + fmt((q[i + 1] - box[1]) * k); }
  const over = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path d="${d}" fill="none" stroke="#000" stroke-width="0.6"/></svg>`);
  await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).composite([{ input: over }]).png().toFile(path.join(OUT, 'pick-houston.png'));
  console.log(`pick-houston.png  ${W}×${H}  ${W * H} pontkeresés ${ms} ms alatt, találat: ${hits}`);
}
