// 1. lépés: tagállamonként a „lapok” (faces) pontos mozaikja a hivatalos TIGER/Line határokból.
//   megye (TIGER 2026) ∪ 120. kongresszusi körzet (TIGER 2026) ∪ tagállami felsőházi és alsóházi körzet (TIGER 2026, LSY 2026)
//   ∪ 119. kongresszusi körzet (TIGER 2025; csak abban a 9 államban, ahol a blokkok szerint változott) → mozaik,
//   levágva a 2025-ös kartográfiai (500k) államhatár-fájl szárazföldi körvonalára.
// A mozaik minden darabja a (megye, cd120, sldu, sldl, cd119) kódjai alapján kap lapot a stage/faces_blocks.csv-ből
// (lapindex = sorindex). Az a darab, amelynek kódkombinációja a blokktáblában nem létezik (két évjárat eltérő vonalai közti
// szilánk, kerületi vonallal kettévágott blokk), vagy amelynek lapja vízi (ZZ/ZZZ kód, 0 szárazföld), a szomszédjába olvad:
// abba a már besorolt szomszédba, amellyel a legtöbb kódja egyezik (a megye a legerősebb), holtversenyben a hosszabb közös határ dönt.
// Kimenet: stage/census-geo/mosaic/<SS>.json (GeoJSON, a kimeneti rács egész koordinátáiban) és report.json.
// Használat: node --max-old-space-size=7000 tools/data/us/stage/census-geo/faces_mosaic.mjs [SS …]     (alapértelmezés: mind az 56 egység; kb. 1,5 perc)
import fs from 'node:fs';
import path from 'node:path';
import mapshaper from 'mapshaper';
import { STAGE, RAW, spine } from '../../codec.mjs';
import { project, frameOf, toGrid, KEEP } from './frames.mjs';

const X = path.join(RAW, 'census-geo/x'), OUT = path.join(STAGE, 'census-geo/mosaic');
fs.mkdirSync(OUT, { recursive: true });
const sp = spine();
const only = process.argv.slice(2);
const states = sp.st.map((s) => s.fips).filter((f) => !only.length || only.includes(f));
const ISLAND = ['60', '66', '69', '78'];                       // nincs blokktáblájuk: megyénként egy „szigetdarab”
const islCty = sp.cty.filter((g) => ISLAND.includes(g.slice(0, 2)));
export const ISL0 = 20000;                                      // a szigetdarabok azonosítója: 20000 + sorszám
// a 9 állam, ahol a 119. és a 120. kongresszus körzetei eltérnek (a blokktáblából)
const rows = fs.readFileSync(path.join(STAGE, 'faces_blocks.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(','));
const changed = new Set(rows.filter((r) => r[1] !== r[4]).map((r) => r[0].slice(0, 2)));
const face = new Map(rows.map((r, i) => [r.slice(0, 5).join(','), i]));
const drawable = (i) => +rows[i][7] > 0 && !rows[i].slice(1, 5).join('').includes('Z');

// megyék tagállamonként és a szárazföldi körvonal (memóriában)
const shpOf = (dir, name) => path.join(X, dir, name + '.shp');
const split = await mapshaper.applyCommands(`-i ${shpOf('tl_2026_us_county', 'tl_2026_us_county')} -each 'CO=GEOID' -filter-fields CO,STATEFP -split STATEFP -o format=shapefile`);
const land = await mapshaper.applyCommands(`-i ${shpOf('cb_2025_us_state_500k', 'cb_2025_us_state_500k')} -dissolve -o land.shp`);
const landIn = { 'land.shp': land['land.shp'], 'land.dbf': land['land.dbf'], 'land.prj': land['land.prj'] };

const report = { states: {}, faceArea: {}, slivers: [] };
for (const ss of states) {
  const t0 = Date.now(), k2 = frameOf(ss).k ** 2;
  const input = { ...landIn, 'county.shp': split[ss + '.shp'], 'county.dbf': split[ss + '.dbf'], 'county.prj': split[ss + '.prj'] };
  const layers = ['-i county.shp name=county'], targets = ['county'];
  const add = (name, dir, expr) => { const p = shpOf(dir, dir); if (fs.existsSync(p)) { layers.push(`-i ${p} name=${name} -each '${expr}' -filter-fields ${expr.split('=')[0]}`); targets.push(name); } };
  if (!ISLAND.includes(ss)) {
    add('cd', `tl_2026_${ss}_cd120`, 'CD=CD120FP'); add('su', `tl_2026_${ss}_sldu`, 'SU=SLDUST'); add('sl', `tl_2026_${ss}_sldl`, 'SL=SLDLST');
    if (changed.has(ss)) add('c9', `tl_2025_${ss}_cd119`, 'C9=CD119FP');
  }
  const union = targets.length > 1 ? `-union target=${targets.join(',')} name=m -filter 'CO!=null'` : `-rename-layers m target=county`;
  const cmd = `${layers.join(' ')} ${union} -i land.shp name=land -clip target=m source=land -explode target=m ${KEEP[ss] ? `-filter '${KEEP[ss]}' target=m` : ''} -o m.json format=topojson no-quantization target=m`;
  const topo = JSON.parse((await mapshaper.applyCommands(cmd, input))['m.json']);
  const geoms = topo.objects.m.geometries, n = geoms.length;
  // ívek hossza és a darabok területe a vetületben (km, valós méret: a keret nagyítását visszaosztjuk)
  const P = topo.arcs.map((a) => a.map(([lon, lat]) => project(ss, lon, lat)));
  const k = frameOf(ss).k;
  const len = P.map((a) => { let s = 0; for (let i = 1; i < a.length; i++) s += Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]); return s / k; });
  const ringArea = (ids) => { let s = 0; for (const id of ids) { const a = P[id < 0 ? ~id : id], m = a.length; for (let j = 1; j < m; j++) { const p = id < 0 ? a[m - j] : a[j - 1], q = id < 0 ? a[m - 1 - j] : a[j]; s += p[0] * q[1] - q[0] * p[1]; } } return s / 2 / k2; };
  const area = geoms.map((g) => Math.abs(g.arcs.reduce((s, r, i) => s + (i ? -1 : 1) * Math.abs(ringArea(r)), 0)));
  // besorolás
  const codes = geoms.map((g) => { const p = g.properties; return [p.CO, p.CD ?? '', p.SU ?? '', p.SL ?? '', (changed.has(ss) ? p.C9 : p.CD) ?? '']; });
  const F = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    if (ISLAND.includes(ss)) { F[i] = ISL0 + islCty.indexOf(codes[i][0]); continue; }
    const f = face.get(codes[i].join(',')); if (f !== undefined && drawable(f)) F[i] = f;
  }
  // szomszédság: ív → a két oldalán álló darab
  const side = new Map();
  geoms.forEach((g, i) => { for (const r of g.arcs) for (const id of r) { const a = id < 0 ? ~id : id; (side.get(a) ?? side.set(a, []).get(a)).push(i); } });
  const nb = geoms.map(() => new Map());
  for (const [a, ps] of side) if (ps.length === 2 && ps[0] !== ps[1]) { nb[ps[0]].set(ps[1], (nb[ps[0]].get(ps[1]) ?? 0) + len[a]); nb[ps[1]].set(ps[0], (nb[ps[1]].get(ps[0]) ?? 0) + len[a]); }
  const sliver = []; for (let i = 0; i < n; i++) if (F[i] < 0) sliver.push(i);
  let rounds = 0, left = sliver.slice();
  while (left.length) {
    const pend = [];
    for (const i of left) {
      const cand = new Map();                                    // lap → közös határ hossza
      for (const [j, l] of nb[i]) if (F[j] >= 0) cand.set(F[j], (cand.get(F[j]) ?? 0) + l);
      let best = -1, bs = -1, bl = -1;
      for (const [f, l] of cand) { const c = rows[f]; let s = c[0] === codes[i][0] ? 16 : 0; for (let d = 1; d < 5; d++) if (c[d] === codes[i][d]) s++; if (s > bs || (s === bs && (l > bl || (l === bl && f < best)))) { best = f; bs = s; bl = l; } }
      if (best >= 0) pend.push([i, best]);
    }
    if (!pend.length) break;
    for (const [i, f] of pend) F[i] = f;
    left = left.filter((i) => F[i] < 0); rounds++;
  }
  let sliverArea = 0, lostArea = 0;
  for (const i of sliver) { if (F[i] >= 0) sliverArea += area[i]; else lostArea += area[i]; if (area[i] > 0.5) report.slivers.push({ st: ss, codes: codes[i].join(','), km2: +area[i].toFixed(3), to: F[i] }); }
  // összeolvasztás laponként (pontos topológián), majd vetítés és rácsra igazítás
  geoms.forEach((g, i) => { g.properties = { F: F[i] }; });
  const dis = JSON.parse((await mapshaper.applyCommands(`-i m.json -filter 'F>=0' -dissolve F -o d.json format=geojson`, { 'm.json': JSON.stringify(topo) }))['d.json']);
  let pts0 = 0, pts1 = 0; const feats = [];
  for (const f of dis.features) {
    const id = f.properties.F, polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates, outPolys = []; let a = 0;
    for (const poly of polys) {
      const rings = [];
      poly.forEach((ring, ri) => {
        const pr = ring.map(([lon, lat]) => project(ss, lon, lat)); let s = 0;
        for (let i = 1; i < pr.length; i++) s += pr[i - 1][0] * pr[i][1] - pr[i][0] * pr[i - 1][1];
        a += (ri ? -1 : 1) * Math.abs(s / 2 / k2); pts0 += ring.length;
        const g = []; for (const [x, y] of pr) { const q = toGrid(x, y); if (!g.length || g[g.length - 1][0] !== q[0] || g[g.length - 1][1] !== q[1]) g.push(q); }
        if (g.length >= 4) { rings.push(g); pts1 += g.length; } else if (ri === 0) rings.dead = true;
      });
      if (!rings.dead && rings.length) outPolys.push(rings);
    }
    report.faceArea[id] = +a.toFixed(4);
    if (outPolys.length) feats.push({ type: 'Feature', properties: { F: id }, geometry: { type: 'MultiPolygon', coordinates: outPolys } });
  }
  fs.writeFileSync(path.join(OUT, ss + '.json'), JSON.stringify({ type: 'FeatureCollection', features: feats }));
  const tab = rows.filter((r) => r[0].startsWith(ss)).length, got = new Set(F.filter((f) => f >= 0)).size;
  report.states[ss] = { pieces: n, slivers: sliver.length, sliverKm2: +sliverArea.toFixed(3), dropped: left.length, droppedKm2: +lostArea.toFixed(3), rounds, tableFaces: tab, drawn: feats.length, assigned: got, pts: pts0, gridPts: pts1 };
  console.log(ss, JSON.stringify(report.states[ss]), Date.now() - t0, 'ms');     // a futási idő csak a naplóba kerül: a report.json újrafuttatva bájtra azonos
}
if (!only.length) fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report));
