// geo.json építője: az Egyesült Államok „lapjainak” (faces) térképi topológiája a játék ívkódolásával (base64, zigzag-varint, különbségek),
// előre vetített összetett Albers-koordinátákkal (km, y lefelé), a laptábla oszlopaival, címkepontokkal, a betétek kereteivel és a vetület állandóival.
// Bemenet (stage): faces_blocks.csv (a lapok rögzített sora: lapindex = sorindex), spine.json, census-geo/faces_topo.json
// (tools/data/us/stage/census-geo/faces_mosaic.mjs + faces_topo.mjs kimenete), census-geo/mosaic/report.json, census-geo/{states,counties}.csv.
// Használat: node tools/data/us/build-geo.mjs          (néhány másodperc; a kimenet újraépítve bájtra azonos)
//   GEO_REPORT=<fájl>: a részletes ellenőrző számok JSON-ban (tagállami területek, alakzat nélküli lapok)
//   GEO_TOPO=<fájlnév>, GEO_DRY=1: kísérlet más topológiafájllal (stage/census-geo alatt), kimenet írása nélkül (csak a méret és az ellenőrzések)
// Leírás, források, státuszok, eltérések: tools/data/us/README-geo.md
import fs from 'node:fs';
import path from 'node:path';
import { encInts, csv, spine, write, must, STAGE } from './codec.mjs';
import { FRAMES, R, Q, X0, Y0, INSETS, project, frameOf } from './stage/census-geo/frames.mjs';
import { project as scoutProject } from './stage/census-geo/proj.mjs';

const BUDGET = 1_150_000, ISL0 = 20000;
const sp = spine();
const rows = fs.readFileSync(path.join(STAGE, 'faces_blocks.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(','));
const NF = rows.length;
const T = JSON.parse(fs.readFileSync(path.join(STAGE, 'census-geo', process.env.GEO_TOPO ?? 'faces_topo.json'), 'utf8'));
const rep = JSON.parse(fs.readFileSync(path.join(STAGE, 'census-geo/mosaic/report.json'), 'utf8'));
must(T.q === Q && T.x0 === X0 && T.y0 === Y0, 'a topológia rácsa nem a frames.mjs rácsa');
const ISL_ST = ['60', '66', '69', '78'];
const islCty = sp.cty.map((g, i) => [g, i]).filter(([g]) => ISL_ST.includes(g.slice(0, 2)));
const NI = islCty.length, NP = NF + NI;                         // rajzolható darabok: a lapok, utánuk a szigetterületi megyék
const stOfPiece = (p) => (p < NF ? rows[p][0].slice(0, 2) : islCty[p - NF][0].slice(0, 2));

// ------------------------------------------------------------------ 1. topológia újraépítése a gyűrűk pontjaiból
// (a mapshaper ívei helyett saját, maximális ívek: csomópont ott van, ahol egy pontnak kettőnél több különböző szomszédja van)
const key = (x, y) => x * 131072 + y;
const srcRing = (ids) => { const o = []; for (const id of ids) { const a = T.arcs[id < 0 ? ~id : id], n = a.length / 2; for (let k = 0; k < n - 1; k++) { const i = id < 0 ? n - 1 - k : k; o.push([a[2 * i], a[2 * i + 1]]); } } return o; };
/** kétszeres előjeles terület; pozitív = a képernyőn (y lefelé) az óramutató járásával egyező körüljárás */
const area2 = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s; };
/** egymást követő azonos pontok és oda-vissza tüskék eltávolítása (körkörösen); a 3 pontnál rövidebb vagy 0 területű gyűrű eltűnik */
function cleanRing(pts) {
  for (let changed = true; changed && pts.length >= 3;) {
    changed = false; const o = [];
    for (const q of pts) { if (o.length && o[o.length - 1][0] === q[0] && o[o.length - 1][1] === q[1]) { changed = true; continue; } o.push(q); }
    while (o.length > 1 && o[0][0] === o[o.length - 1][0] && o[0][1] === o[o.length - 1][1]) { o.pop(); changed = true; }
    const n = o.length, out = [];
    for (let i = 0; i < n; i++) { const a = o[(i + n - 1) % n], b = o[(i + 1) % n]; if (n >= 3 && a[0] === b[0] && a[1] === b[1]) { changed = true; continue; } out.push(o[i]); }
    pts = out;
  }
  return pts.length >= 3 && area2(pts) !== 0 ? pts : null;
}
const pieceId = (p) => (p < NF ? p : ISL0 + (p - NF));          // darabindex → a topológiafájl azonosítója
const polysOf = [];                                               // darab → sokszögek → gyűrűk (pontlisták; az első a külső)
let droppedRings = 0;
for (let p = 0; p < NP; p++) {
  const polys = [];
  for (const poly of T.faces[pieceId(p)] ?? []) {
    const rings = []; let dead = false;
    poly.forEach((r, ri) => { const c = cleanRing(srcRing(r)); if (!c) { droppedRings++; if (ri === 0) dead = true; return; } if ((area2(c) > 0) !== (ri === 0)) c.reverse(); rings.push(c); });   // külső gyűrű: pozitív, lyuk: negatív
    if (!dead && rings.length) polys.push(rings);
  }
  polysOf.push(polys);
}
// Apró rések bezárása. Rés: a darabok uniójának lyuka, vagyis olyan zárt lánc, amelynek élei mentén csak az egyik oldalon áll darab, és amelyet
// a darabok élei negatív irányban járnak körül. A rácsra kerekítés hagyhat ilyet ott, ahol három lap találkozik. A GAP_MAX-nál kisebb rést az a
// szomszédos darab kapja meg, amelyik a leghosszabb élen határos vele (holtversenyben a kisebb indexű): a gyűrűje a rés túloldalán megy tovább.
const GAP_MAX = 0.02;                                             // km² (ennél kisebb alakzat a legnagyobb nagyításnál sem rajzolható ki)
function unionLoops() {
  const edge = new Map();                                         // irányított él 'x1,y1,x2,y2' → [darab, sokszög, gyűrű, pontindex]
  polysOf.forEach((polys, p) => polys.forEach((rings, pi) => rings.forEach((r, ri) => { for (let i = 0, n = r.length; i < n; i++) { const a = r[i], b = r[(i + 1) % n], k = a[0] + ',' + a[1] + ',' + b[0] + ',' + b[1]; must(!edge.has(k), `két gyűrű ugyanabban az irányban járja be a(z) ${k} élt (átfedő darabok)`); edge.set(k, [p, pi, ri, i]); } })));
  const from = new Map();                                         // kezdőpont → a pár nélküli (csak egy oldalról határolt) élek
  for (const [k, own] of edge) { const [x1, y1, x2, y2] = k.split(',').map(Number); if (edge.has(x2 + ',' + y2 + ',' + x1 + ',' + y1)) continue; const e = { a: [x1, y1], b: [x2, y2], own, used: false }, s = key(x1, y1); (from.get(s) ?? from.set(s, []).get(s)).push(e); }
  const loops = [];
  for (const list of from.values()) for (const e0 of list) {
    if (e0.used) continue;
    const walk = [], at = new Map();                              // a bejárt élek; pont → a belőle induló él helye a bejárásban
    for (let e = e0; e;) {
      e.used = true; at.set(key(e.a[0], e.a[1]), walk.length); walk.push(e);
      const kb = key(e.b[0], e.b[1]);
      if (at.has(kb)) { const loop = walk.splice(at.get(kb)); for (const q of loop) at.delete(key(q.a[0], q.a[1])); loops.push(loop); }   // a visszatérés pontjánál zárul egy egyszerű kör
      e = (from.get(kb) ?? []).find((c) => !c.used);
    }
    must(!walk.length, 'a pár nélküli élek nem zárt láncok');
  }
  return loops.map((l) => ({ edges: l, area: l.reduce((s2, e) => s2 + e.a[0] * e.b[1] - e.b[0] * e.a[1], 0) / 2 * Q * Q }));   // vászon-km², előjeles
}
let gapsClosed = 0, gapKm2 = 0;
for (let round = 0; ; round++) {
  const gap = unionLoops().find((l) => l.area < 0 && -l.area < GAP_MAX);
  if (!gap) break;
  must(round < 100, 'túl sok rés');
  const L = gap.edges, m = L.length, lenOf = new Map();
  for (const e of L) lenOf.set(e.own[0], (lenOf.get(e.own[0]) ?? 0) + Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]));
  let P = -1, bl = -1; for (const [p, l] of lenOf) if (l > bl + 1e-9 || (Math.abs(l - bl) <= 1e-9 && p < P)) { P = p; bl = l; }
  const mine = L.map((e) => e.own[0] === P), k0 = mine.findIndex((v, k) => v && !mine[(k + m - 1) % m]);
  must(k0 >= 0, `a rést egyetlen darab (${P}) zárja körül: valódi lyuk, nem rés`);
  let r = 0; while (r < m && mine[(k0 + r) % m]) r++;
  const [, pi, ri, i0] = L[k0].own, ring = polysOf[P][pi][ri], n = ring.length;
  must(mine.filter(Boolean).length === r && L.every((e, k) => !mine[k] || (e.own[1] === pi && e.own[2] === ri)), `a(z) ${P}. darab több szakaszon határos a réssel`);
  for (let j = 0; j < r; j++) must(L[(k0 + j) % m].own[3] === (i0 + j) % n, 'a rés menti élek nem egymást követik a gyűrűben');
  const next = []; for (let j = r; j <= n; j++) next.push(ring[(i0 + j) % n]);       // a szakasz végpontjától körbe a kezdőpontjáig
  for (let k = m - 1; k > r; k--) next.push(L[(k0 + k) % m].a.slice());              // majd a rés túloldalán vissza
  const before = area2(ring), cleaned = cleanRing(next);
  must(cleaned && Math.sign(area2(cleaned)) === Math.sign(before) && Math.abs(Math.abs(area2(cleaned) - before) / 2 * Q * Q + gap.area) < 1e-9, 'a rés bezárása nem a rés területével növelte a darabot');
  polysOf[P][pi][ri] = cleaned; gapsClosed++; gapKm2 -= gap.area;
}
const unionHoles = unionLoops().filter((l) => l.area < 0);      // ami marad, az valódi lyuk volna a térképben (nincs ilyen)

const nbr = new Map();
const addNb = (k, a) => { const v = nbr.get(k); if (v === undefined) nbr.set(k, [a]); else if (v !== true && !v.includes(a)) { if (v.length === 2) nbr.set(k, true); else v.push(a); } };
for (const polys of polysOf) for (const rings of polys) for (const r of rings) for (let i = 0, n = r.length; i < n; i++) { const k = key(r[i][0], r[i][1]), a = r[(i + n - 1) % n], b = r[(i + 1) % n]; addNb(k, key(a[0], a[1])); addNb(k, key(b[0], b[1])); }
const isNode = (p) => nbr.get(key(p[0], p[1])) === true;
// ívek: az első használat sorrendjében és irányában; a gyűrű az első olyan új ívénél kezdődik, amely régi ívet követ (így az új ívek egy futásban állnak)
const ARC = [], arcByKey = new Map(), uses = [];                // uses[i] = [előre, visszafelé] használatok száma
const flat = (pts) => { const o = new Array(pts.length * 2); for (let i = 0; i < pts.length; i++) { o[2 * i] = pts[i][0]; o[2 * i + 1] = pts[i][1]; } return o; };
const ringsOf = [];                                               // darab → gyűrűk: { ids: [előjeles ívazonosítók], hole }
for (let p = 0; p < NP; p++) {
  const out = [];
  for (const rings of polysOf[p]) rings.forEach((r, ri) => {
    const n = r.length, cuts = []; for (let i = 0; i < n; i++) if (isNode(r[i])) cuts.push(i);
    let segs;
    if (!cuts.length) { let m = 0; for (let i = 1; i < n; i++) if (key(r[i][0], r[i][1]) < key(r[m][0], r[m][1])) m = i; const s = []; for (let i = 0; i <= n; i++) s.push(r[(m + i) % n]); segs = [s]; }
    else segs = cuts.map((c, ci) => { const e = cuts[(ci + 1) % cuts.length], s = []; for (let i = c; ; i = (i + 1) % n) { s.push(r[i]); if (i === e && s.length > 1) break; } return s; });
    const keys = segs.map((s) => flat(s).join(','));
    const look = segs.map((s, i) => { if (arcByKey.has(keys[i])) return arcByKey.get(keys[i]); const b = arcByKey.get(flat(s.slice().reverse()).join(',')); return b === undefined ? null : ~b; });
    let start = 0; for (let i = 0; i < segs.length; i++) if (look[i] === null && look[(i + segs.length - 1) % segs.length] !== null) { start = i; break; }
    const ids = [];
    for (let j = 0; j < segs.length; j++) {
      const i = (start + j) % segs.length; let id = look[i];
      if (id === null) { id = arcByKey.get(keys[i]); if (id === undefined) { id = ARC.length; ARC.push(flat(segs[i])); arcByKey.set(keys[i], id); uses.push([0, 0]); } }
      uses[id < 0 ? ~id : id][id < 0 ? 1 : 0]++; ids.push(id);
    }
    out.push({ ids, hole: ri > 0 });
  });
  ringsOf.push(out);
}
// pontosan egy egyenesbe eső belső ívpontok elhagyása (mindkét oldali lap ugyanazt az ívet látja)
let collinear = 0;
for (let i = 0; i < ARC.length; i++) {
  const a = ARC[i], o = [a[0], a[1]];
  for (let j = 2; j < a.length - 2; j += 2) { const ax = o[o.length - 2], ay = o[o.length - 1], bx = a[j], by = a[j + 1], cx = a[j + 2], cy = a[j + 3]; if ((bx - ax) * (cy - by) - (by - ay) * (cx - bx) === 0 && (bx - ax) * (cx - bx) + (by - ay) * (cy - by) > 0) { collinear++; continue; } o.push(bx, by); }
  o.push(a[a.length - 2], a[a.length - 1]); ARC[i] = o;
}
// minden ívet pontosan egyszer járnak be előre (az első használat) és legfeljebb egyszer visszafelé (a szomszédos darab)
const badUse = uses.filter((u) => u[0] !== 1 || u[1] > 1).length;
must(badUse === 0, `${badUse} ív használata nem „egyszer előre, legfeljebb egyszer visszafelé”`);
const nPts = ARC.reduce((s, a) => s + a.length / 2, 0);
const hasGeo = (p) => ringsOf[p].length > 0;

// ------------------------------------------------------------------ 2. kódolás (a visszafejtés párja: src/usa/pack-geo.ts)
// Ívek: ívszám, majd ívenként fej = pontszám·2 + folytatás, utána (dx, dy) zigzag-párok. A különbséglánc az ívek között nem indul újra:
// az első pont az előző ív utolsó pontjához képest értendő; folytatás = 1 esetén az első pont azonos vele, ezért nincs is leírva.
const bytes = []; const vi = (z) => { while (z >= 128) { bytes.push((z % 128) | 128); z = Math.floor(z / 128); } bytes.push(z); }, zz = (v) => vi(v < 0 ? -2 * v - 1 : 2 * v);
let chained = 0;
vi(ARC.length); { let px = 0, py = 0; ARC.forEach((a, i) => { const cont = i > 0 && a[0] === px && a[1] === py; if (cont) chained++; vi(a.length + (cont ? 1 : 0)); for (let j = cont ? 2 : 0; j < a.length; j += 2) { zz(a[j] - px); zz(a[j + 1] - py); px = a[j]; py = a[j + 1]; } }); }
const arcsB64 = Buffer.from(bytes).toString('base64'), arcBytes = bytes.length;
// Gyűrűk: darabonként fej: páratlan = egyetlen külső gyűrű (ívszám·2 + 1); páros = gyűrűszám·2, utána gyűrűnként (ívszám·2 + lyuk-e).
// A gyűrű ívei jelek sorozata: páros 2n = n új ív a futó számláló szerint (előre irányban); páratlan 2d + 1 = a (számláló − 1 − d). ív megfordítva.
bytes.length = 0; let next = 0, backRefs = 0, nRings = 0;
for (let p = 0; p < NP; p++) {
  const rs = ringsOf[p], single = rs.length === 1 && !rs[0].hole;
  if (!single) vi(rs.length * 2);
  for (const r of rs) {
    vi(r.ids.length * 2 + (single || r.hole ? 1 : 0)); nRings++;
    for (let i = 0; i < r.ids.length;) {
      let n = 0; while (i + n < r.ids.length && r.ids[i + n] === next + n) n++;
      if (n) { vi(2 * n); next += n; i += n; continue; }
      const id = r.ids[i]; must(id < 0 && ~id < next, 'a visszahivatkozás csak korábbi ívre mutathat, megfordítva'); backRefs++;
      vi((next - 1 - ~id) * 2 + 1); i++;
    }
  }
}
must(next === ARC.length, 'nem minden ív szerepel gyűrűben');
const ringsB64 = Buffer.from(bytes).toString('base64'), ringBytes = bytes.length;

// ------------------------------------------------------------------ 3. laptábla
const ixOf = (list) => new Map(list.map((g, i) => [g, i]));
const ctyIx = ixOf(sp.cty), cdIx = ixOf(sp.cd120), suIx = ixOf(sp.sldu), slIx = ixOf(sp.sldl);
must(sp.cd119.join() === sp.cd120.join(), 'a cd119 és a cd120 gerinc eltér (a cd119 ritka kódolása azonos sorrendet feltételez)');
must(sp.del.join() === '11,60,66,69,72,78', 'a küldöttek sorrendje');
const cdOf = (st, code) => (code === '98' ? 435 + sp.del.indexOf(st) : code.includes('Z') ? -1 : cdIx.get(st + code));
const cty = [], cd120 = [], cd119 = [], sldu = [], sldl = [], pop20 = [], areaKm2 = [];
rows.forEach((r, i) => {
  const st = r[0].slice(0, 2);
  cty.push(ctyIx.get(r[0])); cd120.push(cdOf(st, r[1])); cd119.push(cdOf(st, r[4]));
  sldu.push(r[2].includes('Z') ? -1 : suIx.get(st + r[2])); sldl.push(r[3] === '' || r[3].includes('Z') ? -1 : slIx.get(st + r[3]));
  pop20.push(+r[5]); areaKm2.push(+r[7] / 1e6);
  must([cty[i], cd120[i], cd119[i], sldu[i], sldl[i]].every((v) => v !== undefined && v >= -1) && cty[i] >= 0 && (i === 0 || cty[i] >= cty[i - 1]), `hibás kód a(z) ${i}. lapnál: ${r.join(',')}`);
});
const ctyN = new Array(sp.cty.length).fill(0); for (const c of cty) ctyN[c]++;
const x119 = []; for (let i = 0; i < NF; i++) if (cd119[i] !== cd120[i]) x119.push(i);
// a megyék tagállama (a megyék a gerincben tagállamonként összefüggően állnak)
const stCtyN = sp.st.map((s) => sp.cty.filter((g) => g.slice(0, 2) === s.fips).length);
must(stCtyN.reduce((s, v) => s + v, 0) === sp.cty.length && sp.cty.every((g, i) => i === 0 || g > sp.cty[i - 1]) && sp.st.every((s, i) => i === 0 || s.fips > sp.st[i - 1].fips), 'a megyék tagállam szerinti sorrendje');

// gazdalap: az alakzat nélküli lap területét melyik lap alakzata viseli
//  (1) az egyszerűsítés előtt beolvadt apró lap: az a szomszéd, amelybe olvadt (faces_topo.mjs); (2) a többi (sosem volt rajzolható:
//  szárazföld nélküli vagy elenyésző területű lap): ugyanabban a megyében a legtöbb közös körzetkódú, azon belül a legnépesebb rajzolható lap.
const noGeo = []; for (let i = 0; i < NF; i++) if (!hasGeo(i)) noGeo.push(i);
const geoByCty = new Map(); for (let i = 0; i < NF; i++) if (hasGeo(i)) (geoByCty.get(cty[i]) ?? geoByCty.set(cty[i], []).get(cty[i])).push(i);
let hostMerged = 0, hostByCode = 0, popMerged = 0, popByCode = 0;
const host = noGeo.map((f) => {
  let h = T.host[f]; for (let k = 0; k < 8 && h !== undefined && !hasGeo(h); k++) h = T.host[h];
  if (h !== undefined && hasGeo(h)) { hostMerged++; popMerged += pop20[f]; return [f, +h]; }
  let best = -1, bs = -1;
  for (const g of geoByCty.get(cty[f]) ?? []) { const s = (cd120[g] === cd120[f]) + (sldu[g] === sldu[f]) + (sldl[g] === sldl[f]) + (cd119[g] === cd119[f]); if (s > bs || (s === bs && pop20[g] > pop20[best])) { best = g; bs = s; } }
  must(best >= 0, 'nincs gazdalap: ' + rows[f].join(',')); hostByCode++; popByCode += pop20[f]; return [f, best];
});

// címkepont: a darab befoglaló téglalapjának 16×16-os rácsán az a belső pont, amely a legmesszebb van a határtól (1 bájt: v·16 + u);
// ha a rácsnak nincs belső pontja (nagyon keskeny alakzat), a 128×128-as rács legjobb belső pontja kerül a kivételek közé (f.labx)
const ptsOf = (p) => ringsOf[p].map((r) => { const o = []; for (const id of r.ids) { const a = ARC[id < 0 ? ~id : id], n = a.length / 2; for (let k = 0; k < n - 1; k++) { const i = id < 0 ? n - 1 - k : k; o.push(a[2 * i], a[2 * i + 1]); } } return o; });
const inside = (x, y, rings) => { let c = false; for (const r of rings) { const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const yi = r[2 * i + 1], yj = r[2 * j + 1]; if (yi > y !== yj > y && x < ((r[2 * j] - r[2 * i]) * (y - yi)) / (yj - yi) + r[2 * i]) c = !c; } } return c; };
const dist2 = (x, y, rings) => { let m = Infinity; for (const r of rings) { const n = r.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = r[2 * j], ay = r[2 * j + 1], dx = r[2 * i] - ax, dy = r[2 * i + 1] - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0, ex = ax + t * dx - x, ey = ay + t * dy - y, d = ex * ex + ey * ey; if (d < m) m = d; } } return m; };
const bboxOf = (rings) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < y0) y0 = r[i + 1]; if (r[i + 1] > y1) y1 = r[i + 1]; } return [x0, y0, x1, y1]; };
function bestIn(rings, box, N) { let best = -1, bd = -1; for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { const x = box[0] + ((u + 0.5) / N) * (box[2] - box[0]), y = box[1] + ((v + 0.5) / N) * (box[3] - box[1]); if (!inside(x, y, rings)) continue; const d = dist2(x, y, rings); if (d > bd) { bd = d; best = v * N + u; } } return best; }
const lab = Buffer.alloc(NP), labx = [];
const geoArea = new Float64Array(NP);                            // a kódolt alakzat területe, rácsegység²
const allBox = [Infinity, Infinity, -Infinity, -Infinity];
for (let p = 0; p < NP; p++) {
  const rings = ptsOf(p); if (!rings.length) continue;
  rings.forEach((r, i) => { let s = 0; for (let a = 0, n = r.length / 2, b = n - 1; a < n; b = a++) s += r[2 * b] * r[2 * a + 1] - r[2 * a] * r[2 * b + 1]; must(s > 0 !== ringsOf[p][i].hole, 'a gyűrű körüljárása'); geoArea[p] += s / 2; });
  const box = bboxOf(rings); allBox[0] = Math.min(allBox[0], box[0]); allBox[1] = Math.min(allBox[1], box[1]); allBox[2] = Math.max(allBox[2], box[2]); allBox[3] = Math.max(allBox[3], box[3]);
  const b = bestIn(rings, box, 16);
  if (b >= 0) { lab[p] = b; continue; }
  const f = bestIn(rings, box, 128); must(f >= 0, 'nincs belső pont a(z) ' + p + '. darabban');
  lab[p] = 8 * 16 + 8; labx.push([p, Math.round(box[0] + (((f % 128) + 0.5) / 128) * (box[2] - box[0])), Math.round(box[1] + ((Math.floor(f / 128) + 0.5) / 128) * (box[3] - box[1]))]);
}

// ------------------------------------------------------------------ 4. ellenőrzések
must(NF === 14441, `a laptábla ${NF} sor (várt: 14 441)`);
must(pop20.reduce((s, v) => s + v, 0) === 334735155, 'a lapok népességének összege nem 334 735 155');
// minden gerinc-körzetnek van lapja, és van rajzolható lapja is
const layer = (name, col, n) => { const any = new Uint8Array(n), geo = new Uint8Array(n); col.forEach((v, i) => { if (v >= 0) { any[v] = 1; if (hasGeo(i)) geo[v] = 1; } }); const miss = [], missGeo = []; for (let i = 0; i < n; i++) { if (!any[i]) miss.push(i); else if (!geo[i]) missGeo.push(i); } return { name, miss, missGeo }; };
const layers = [layer('cty', cty, sp.cty.length), layer('cd120', cd120, 441), layer('cd119', cd119, 441), layer('sldu', sldu, sp.sldu.length), layer('sldl', sldl, sp.sldl.length)];
const islGeo = islCty.map((_, k) => hasGeo(NF + k));
for (const l of layers) {
  if (l.name === 'cty') must(l.miss.join() === islCty.map(([, i]) => i).join(), 'megye lap nélkül (a 13 szigetterületi megyén kívül): ' + l.miss.map((c) => sp.cty[c]));
  else if (l.name.startsWith('cd')) must(l.miss.join() === '436,437,438,440', `${l.name}: körzet lap nélkül: ${l.miss}`);   // csak a négy szigetterület küldötte
  else must(!l.miss.length, `${l.name}: körzet lap nélkül: ${l.miss.length}`);
  must(!l.missGeo.length, `${l.name}: ${l.missGeo.length} egységnek nincs rajzolható lapja: ${l.missGeo.slice(0, 5)}`);
}
const ctyNoGeo = islCty.filter((_, k) => !islGeo[k]).map(([g]) => g);
must(ctyNoGeo.join() === '60030,60040', 'alakzat nélküli megyék (várt: csak Rose-sziget és Swains-sziget): ' + ctyNoGeo);
// tagállami területek: kódolt alakzat ↔ pontos (egyszerűsítés előtti) mozaik ↔ hivatalos terület (a 2025-ös kartográfiai államfájl ALAND és AWATER mezője: szárazföld, víz)
const official = Object.fromEntries(csv(path.join(STAGE, 'census-geo/states.csv')).map((s) => [s.statefp, { land: +s.aland_m2 / 1e6, water: +s.awater_m2 / 1e6 }]));
const areaRows = sp.st.map((s) => {
  const k2 = frameOf(s.fips).k ** 2; let g = 0, e = 0, b = 0;
  for (let p = 0; p < NP; p++) if (stOfPiece(p) === s.fips) { g += (geoArea[p] * Q * Q) / k2; if (p < NF) b += areaKm2[p]; }
  for (const [id, a] of Object.entries(rep.faceArea)) { const p = +id >= ISL0 ? NF + (+id - ISL0) : +id; if (stOfPiece(p) === s.fips) e += a; }
  return { fips: s.fips, usps: s.usps, geo: g, exact: e, land: official[s.fips].land, water: official[s.fips].water, blockLand: b };
});
// A körvonal a Census kartográfiai határfájlja: szárazföld + belvíz (tavak, folyók), a parti, felségvízi és Nagy-tavak-beli víz nélkül.
// Ezért a tengerpart és Nagy-tavak nélküli tagállamokban (és a fővárosban) a mozaik területe a teljes hivatalos területtel (szárazföld + víz) egyezik,
// a többiben a szárazföld és a teljes terület közé esik. Kivétel lent: a keretből kimaradó szigetek.
const LANDLOCKED = ['04', '05', '08', '11', '16', '19', '20', '21', '29', '30', '31', '32', '35', '38', '40', '46', '47', '49', '50', '54', '56'];
const AREA_EXC = { '69': 'a Pagantól északra fekvő négy lakatlan sziget (Agrihan, Asuncion, Maug, Farallon de Pajaros) nincs a keretben' };
let worstSimpl = 0, worstLocked = 0, within2 = 0;
for (const a of areaRows) {
  worstSimpl = Math.max(worstSimpl, Math.abs(a.geo / a.exact - 1));
  must(Math.abs(a.geo / a.exact - 1) <= 0.02, `${a.usps}: a kódolt alakzat területe ${a.geo.toFixed(0)} km², a pontos mozaiké ${a.exact.toFixed(0)} km² (>2 %)`);
  if (a.blockLand) must(Math.abs(a.blockLand / a.land - 1) <= 0.005, `${a.usps}: a lapok szárazföldi területének összege ${a.blockLand.toFixed(0)} km², a hivatalos ${a.land.toFixed(0)} km²`);
  if (LANDLOCKED.includes(a.fips)) { const d = Math.abs(a.exact / (a.land + a.water) - 1); worstLocked = Math.max(worstLocked, d); must(d <= 0.02, `${a.usps}: a mozaik területe ${a.exact.toFixed(0)} km², a hivatalos teljes terület ${(a.land + a.water).toFixed(0)} km² (>2 %)`); }
  else must(a.exact <= (a.land + a.water) * 1.02 && (a.exact >= a.land * 0.98 || AREA_EXC[a.fips]), `${a.usps}: a mozaik területe ${a.exact.toFixed(0)} km², a hivatalos szárazföld ${a.land.toFixed(0)} km², víz ${a.water.toFixed(0)} km²`);
  a.overLand = a.geo / a.land - 1; if (Math.abs(a.overLand) <= 0.02) within2++;
}
// a vetület a felderítő proj.mjs-ével azonos (Amerikai Szamoa keretének eltolását kivéve)
for (const s of sp.st) for (const [lon, lat] of [[-100, 40], [-70.5, 43.2], [-155.5, 19.6], [-150, 64], [-66.1, 18.2], [144.75, 13.45], [145.7, 15.2], [-170.7, -14.3], [179.5, 52], [-178, 51.5]]) {
  const a = project(s.fips, lon, lat), b = scoutProject(s.fips, lon, lat), d = s.fips === '60' ? Math.hypot(a[0] - b[0] + 60, a[1] - b[1] + 100) : Math.hypot(a[0] - b[0], a[1] - b[1]);
  must(d < 1e-9, `a vetület eltér a proj.mjs-től (${s.fips})`);
}
// a betétek keretei: páronként diszjunktak; minden darab a saját keretében van, a fő keret darabjai egyik betétbe sem lógnak bele
const inPoly = (x, y, poly) => inside(x, y, [poly.flat()]);
const cross = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
for (const f of INSETS) for (const g of INSETS) if (f.id < g.id) {
  must(!f.poly.some((p) => inPoly(p[0], p[1], g.poly)) && !g.poly.some((p) => inPoly(p[0], p[1], f.poly)), `a(z) ${f.id} és ${g.id} keret egymásba lóg`);
  f.poly.forEach((a, i) => g.poly.forEach((c, j) => must(!cross(a, f.poly[(i + 1) % f.poly.length], c, g.poly[(j + 1) % g.poly.length]), `a(z) ${f.id} és ${g.id} keret metszi egymást`)));
}
let insetMargin = Infinity, mainMargin = Infinity;
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y); };
const polyDist = (x, y, poly) => { let m = Infinity; poly.forEach((a, k) => { m = Math.min(m, segDist(x, y, a, poly[(k + 1) % poly.length])); }); return m; };
for (let p = 0; p < NP; p++) {
  if (!hasGeo(p)) continue; const st = stOfPiece(p), own = INSETS.find((f) => f.fips.includes(st));
  for (const r of ptsOf(p)) for (let i = 0; i < r.length; i += 2) {
    const x = r[i] * Q + X0, y = r[i + 1] * Q + Y0;
    if (own) { must(inPoly(x, y, own.poly), `a(z) ${st} egy pontja kilóg a keretéből: ${x.toFixed(0)}, ${y.toFixed(0)}`); insetMargin = Math.min(insetMargin, polyDist(x, y, own.poly)); }
    else for (const f of INSETS) { must(!inPoly(x, y, f.poly), `a fő keret egy pontja (${st}) a(z) ${f.id} betétbe esik: ${x.toFixed(0)}, ${y.toFixed(0)}`); if (y > 300 && (x < -1100 || x > 1400)) mainMargin = Math.min(mainMargin, polyDist(x, y, f.poly)); }
  }
}
// ugyanez az egyszerűsítés előtti mozaik minden pontjára a betétkeretes tagállamokban (az egyszerűsítés apró szigeteket elhagyhat; a keret azokra is érvényes)
let rawMargin = Infinity;
for (const f of INSETS) for (const st of f.fips) {
  const g = JSON.parse(fs.readFileSync(path.join(STAGE, 'census-geo/mosaic', st + '.json'), 'utf8'));
  for (const feat of g.features) for (const poly of feat.geometry.coordinates) for (const [gx, gy] of poly[0]) {
    const x = gx * Q + X0, y = gy * Q + Y0; must(inPoly(x, y, f.poly), `a(z) ${st} mozaikjának egy pontja kilóg a keretéből: ${x.toFixed(0)}, ${y.toFixed(0)}`);
    if ((gx + gy) % 7 === 0) rawMargin = Math.min(rawMargin, polyDist(x, y, f.poly));
  }
}
// síkbeli következetesség: a darabok uniójában nincs lyuk, és az ívek szakaszai csak közös végpontban találkoznak
// (nincs kereszteződés, nincs pont egy másik szakasz belsejében, nincs egymást fedő szakasz) – így a darabok nem fedhetik egymást
must(unionHoles.length === 0, `a darabok uniójában ${unionHoles.length} lyuk maradt (${unionHoles.map((l) => (-l.area).toFixed(3)).join(', ')} km²)`);
let nSeg = 0;
{
  const S = []; for (const a of ARC) for (let i = 0; i + 3 < a.length; i += 2) S.push(a[i], a[i + 1], a[i + 2], a[i + 3]);
  nSeg = S.length / 4;
  const C = 40, cells = new Map();                                // cella: 40 rácsegység (2 km)
  for (let s = 0; s < S.length; s += 4) { const cx0 = Math.floor(Math.min(S[s], S[s + 2]) / C), cx1 = Math.floor(Math.max(S[s], S[s + 2]) / C), cy0 = Math.floor(Math.min(S[s + 1], S[s + 3]) / C), cy1 = Math.floor(Math.max(S[s + 1], S[s + 3]) / C); for (let x = cx0; x <= cx1; x++) for (let y = cy0; y <= cy1; y++) { const k = x * 100000 + y; (cells.get(k) ?? cells.set(k, []).get(k)).push(s); } }
  const sg = (ax, ay, bx, by, px, py) => Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));
  let bad = 0, first = '';
  for (const list of cells.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const s = list[i], t = list[j], ax = S[s], ay = S[s + 1], bx = S[s + 2], by = S[s + 3], cx = S[t], cy = S[t + 1], dx = S[t + 2], dy = S[t + 3];
    if (Math.max(ax, bx) < Math.min(cx, dx) || Math.max(cx, dx) < Math.min(ax, bx) || Math.max(ay, by) < Math.min(cy, dy) || Math.max(cy, dy) < Math.min(ay, by)) continue;
    const o1 = sg(ax, ay, bx, by, cx, cy), o2 = sg(ax, ay, bx, by, dx, dy), o3 = sg(cx, cy, dx, dy, ax, ay), o4 = sg(cx, cy, dx, dy, bx, by);
    let hit = false;
    if (o1 === 0 && o2 === 0 && o3 === 0 && o4 === 0) { const d = Math.abs(bx - ax) >= Math.abs(by - ay) ? 0 : 1, lo = Math.max(Math.min(S[s + d], S[s + 2 + d]), Math.min(S[t + d], S[t + 2 + d])), hi = Math.min(Math.max(S[s + d], S[s + 2 + d]), Math.max(S[t + d], S[t + 2 + d])); hit = hi > lo; }   // egy egyenesen: fedés
    else if (o1 !== o2 && o3 !== o4) hit = (o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0) || !((ax === cx && ay === cy) || (ax === dx && ay === dy) || (bx === cx && by === cy) || (bx === dx && by === dy));   // kereszteződés, vagy érintés nem közös végpontban
    if (hit) { bad++; first ||= `${(ax * Q + X0).toFixed(2)}, ${(ay * Q + Y0).toFixed(2)}`; }
  }
  must(bad === 0, `${bad} szakaszpár metszi, érinti vagy fedi egymást (az első: ${first})`);
}
// visszaolvasás: a kódolt ívek és gyűrűk pontosan a forrást adják (a src/usa/pack-geo.ts logikájával)
{
  const raw = Buffer.from(arcsB64, 'base64'); let o = 0; const rv = () => { let z = 0, m = 1, b; do { b = raw[o++]; z += (b & 127) * m; m *= 128; } while (b & 128); return z; }, rz = () => { const z = rv(); return z % 2 ? -(z + 1) / 2 : z / 2; };
  const n = rv(); must(n === ARC.length, 'ívszám'); let x = 0, y = 0;
  for (let i = 0; i < n; i++) { const h = rv(), l = h >> 1; must(l === ARC[i].length / 2, 'ívhossz'); for (let j = 0; j < l; j++) { if (j > 0 || !(h & 1)) { x += rz(); y += rz(); } must(x === ARC[i][2 * j] && y === ARC[i][2 * j + 1], 'ívpont'); } }
  must(o === raw.length, 'ívfolyam vége');
  const rr = Buffer.from(ringsB64, 'base64'); o = 0; const v2 = () => { let z = 0, m = 1, b; do { b = rr[o++]; z += (b & 127) * m; m *= 128; } while (b & 128); return z; }; let nx = 0;
  for (let p = 0; p < NP; p++) {
    let h = v2(), nr = 1; if (h % 2 === 0) { nr = h / 2; h = -1; } must(nr === ringsOf[p].length, 'gyűrűszám');
    for (let k = 0; k < nr; k++) {
      const rh = h >= 0 ? h : v2(), len = rh >> 1, hole = h >= 0 ? 0 : rh & 1, ids = [];
      while (ids.length < len) { const t = v2(); if (t % 2 === 0) for (let c = t / 2; c > 0; c--) ids.push(nx++); else ids.push(~(nx - 1 - (t - 1) / 2)); }
      must(hole === (ringsOf[p][k].hole ? 1 : 0) && ids.join() === ringsOf[p][k].ids.join(), 'gyűrű');
    }
  }
  must(o === rr.length && nx === ARC.length, 'gyűrűfolyam vége');
}

// ------------------------------------------------------------------ 5. tagállami címkepontok (a tagállam legnagyobb összefüggő darabjának belső pontja)
function outline(pieces) {
  const dir = new Map(); for (const p of pieces) for (const r of ringsOf[p]) for (const id of r.ids) { const a = id < 0 ? ~id : id; dir.set(a, dir.has(a) ? null : id); }
  const left = []; for (const id of dir.values()) if (id !== null) left.push(id);
  const startOf = new Map(), pt = (id, end) => { const a = ARC[id < 0 ? ~id : id], i = (id < 0) !== end ? a.length - 2 : 0; return key(a[i], a[i + 1]); };
  for (const id of left) { const k = pt(id, false); (startOf.get(k) ?? startOf.set(k, []).get(k)).push(id); }
  const used = new Set(), out = [];
  for (const id0 of left) { if (used.has(id0)) continue; const ring = []; let id = id0; while (id !== undefined && !used.has(id)) { used.add(id); ring.push(id); id = (startOf.get(pt(id, true)) ?? []).find((c) => !used.has(c)); } out.push(ring); }
  return out;
}
const idsPts = (ids) => { const o = []; for (const id of ids) { const a = ARC[id < 0 ? ~id : id], n = a.length / 2; for (let k = 0; k < n - 1; k++) { const i = id < 0 ? n - 1 - k : k; o.push(a[2 * i], a[2 * i + 1]); } } return o; };
const stLab = sp.st.map((s) => {
  const pieces = []; for (let p = 0; p < NP; p++) if (hasGeo(p) && stOfPiece(p) === s.fips) pieces.push(p);
  const rings = outline(pieces).map(idsPts); let big = 0, ba = -1;
  rings.forEach((r, i) => { let a = 0; for (let x = 0, n = r.length / 2, y = n - 1; x < n; y = x++) a += r[2 * y] * r[2 * x + 1] - r[2 * x] * r[2 * y + 1]; if (a > ba) { ba = a; big = i; } });
  const box = bboxOf([rings[big]]), b = bestIn(rings, box, 64); must(b >= 0, 'nincs belső pont: ' + s.usps);
  return [Math.round((box[0] + (((b % 64) + 0.5) / 64) * (box[2] - box[0])) * Q + X0), Math.round((box[1] + ((Math.floor(b / 64) + 0.5) / 64) * (box[3] - box[1])) * Q + Y0)];
});

// ------------------------------------------------------------------ 6. kimenet
const ctyArea = Object.fromEntries(csv(path.join(STAGE, 'census-geo/counties.csv')).map((c) => [c.geoid, +c.aland_m2 / 1e6]));
const LIC = 'közkincs (az Egyesült Államok szövetségi kormányának műve); kért forrásmegjelölés: U.S. Census Bureau';
const src = (id, title, url) => ({ id, pub: 'U.S. Census Bureau', title, url, got: '2026-12-30', lic: LIC, kind: 'official' });
const P = T.params;
const ix = INSETS.flatMap((f) => f.poly.map((p) => p[0])), iy = INSETS.flatMap((f) => f.poly.map((p) => p[1]));
const bb = [Math.min(allBox[0] * Q + X0, ...ix), Math.min(allBox[1] * Q + Y0, ...iy), Math.max(allBox[2] * Q + X0, ...ix), Math.max(allBox[3] * Q + Y0, ...iy)];
const out = {
  meta: {
    v: 1, asOf: '2026-12-30',
    sources: [
      src('tiger26', 'TIGER/Line Shapefiles 2026: megyék, a 120. Kongresszus körzetei, tagállami felső- és alsóházi körzetek (2026-os törvényhozási év)', 'https://www2.census.gov/geo/tiger/TIGER2026/'),
      src('tiger25cd', 'TIGER/Line Shapefiles 2025: a 119. Kongresszus körzetei (AL, CA, FL, LA, NC, OH, TN, TX, UT)', 'https://www2.census.gov/geo/tiger/TIGER2025/CD/'),
      src('cb25', 'Cartographic Boundary Files 2025: tagállamok, 1:500 000 (partvonal)', 'https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_state_500k.zip'),
      src('pl2020', '2020 Census Redistricting Data (P.L. 94-171): a tömbök népessége és szárazföldi területe', 'https://www2.census.gov/programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/'),
      src('bef', 'Block Equivalency Files: 119. és 120. Kongresszus, 2026-os tagállami törvényhozási körzetek', 'https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/'),
      src('grfc', 'Geographic Relationship File – Current (GRF-C) 2026, Connecticut: a 2020-as tömbök mai megyéje (tervezési régiója)', 'https://www2.census.gov/geo/docs/maps-data/data/grf/2026/public_grfc_cur26_09.txt'),
    ],
    status: { arcs: 'doc', rings: 'doc', 'f.cty': 'doc', 'f.cd120': 'doc', 'f.cd119': 'doc', 'f.sldu': 'doc', 'f.sldl': 'doc', 'f.pop20': 'doc', 'f.area': 'doc', 'f.lab': 'est', 'f.host': 'est', 'isl.cty': 'doc', 'isl.area': 'doc', 'st.lab': 'est' },
    notes: [
      'A határok hivatalos TIGER/Line vonalak, változó tűréssel egyszerűsítve, a 2025-ös kartográfiai államfájl partvonalára vágva; a belvizek (tavak, folyók) a lapok alakzatának részei, ezért az alakzat területe nem a szárazföldi terület (az f.area a hivatalos szárazföldi terület).',
      `Tűrés laponként: T = clamp(min(gyök(a lapot tartalmazó legkisebb egység vászon-területe)/${P.D}, gyök(a lap legnagyobb darabja)/${P.F}), ${P.A}, ${P.B}) km; a lap ${P.M}·Te²-nél kisebb különálló darabjai a szomszédba olvadtak, a szabadon álló apró szigetek kimaradtak.`,
      `Alakzat nélküli lap: ${noGeo.length} (népességük ${popMerged + popByCode} fő): vízi vagy szárazföld nélküli lap, illetve a legnagyobb nagyításnál sem rajzolható apró lap. A tábla sora megvan; az f.host mondja meg, melyik lap alakzata viseli a területüket (megjelenítési segédadat: a gazda körzetkódjai eltérhetnek).`,
      'Ívek: a src/geo/topology.ts kódolásának (base64, varint, zigzag-különbségek) tömörebb változata: az ívszám és az ívfej sima varint (fej = pontszám·2 + folytatás), a különbséglánc az ívek között nem indul újra, és folytatás = 1 esetén az ív első pontja (az előző ív utolsó pontja) nincs leírva. A gyűrűk ívlistái varint-jelek (új ívek futása / visszahivatkozás). Olvasó: src/usa/pack-geo.ts; a src/geo/topology.ts arcs() függvénye ezt a folyamot nem olvassa.',
      'A szigetterületeknek (AS, GU, MP, VI) nincs sora a laptáblában: megyénként egy darab az isl táblában (darabindex = f.n + sorszám). Rose-sziget (60030) és Swains-sziget (60040) alakzat nélkül.',
      'A keretekből kimaradó szigetek: Niihau, Lehua, Kaula és az Északnyugati Hawaii-szigetek (HI); Agrihan, Asuncion, Maug, Farallon de Pajaros (MP); Rose-atoll, Swains-sziget (AS).',
      'Vetület: gömbi Albers keretenként (albers); Amerikai Szamoa kerete dx=-2210, dy=850 (a felderítő proj.mjs-ében -2150, 950), a többi állandó azonos. Az insets és az albers elrendezési állandó, nem forrásadat.',
    ],
  },
  transform: { scale: [Q, Q], translate: [X0, Y0] },
  bbox: [Math.floor(bb[0] / 10) * 10, Math.floor(bb[1] / 10) * 10, Math.ceil(bb[2] / 10) * 10, Math.ceil(bb[3] / 10) * 10],
  nArcs: ARC.length, nPts,
  arcs: arcsB64,
  rings: ringsB64,
  f: {
    n: NF,
    ctyN: encInts(ctyN),
    cd120: encInts(cd120, { delta: true }),
    cd119x: { i: encInts(x119, { delta: true }), v: encInts(x119.map((i) => cd119[i]), { delta: true }) },
    sldu: encInts(sldu, { delta: true }),
    sldl: encInts(sldl, { delta: true }),
    pop20: encInts(pop20),
    area: encInts(areaKm2, { scale: 0.001 }),
    lab: lab.toString('base64'),
    labx: { i: labx.map((l) => l[0]), x: labx.map((l) => l[1]), y: labx.map((l) => l[2]) },
    host: { i: encInts(host.map((h) => h[0]), { delta: true }), h: encInts(host.map((h) => h[1] - h[0])) },
  },
  isl: { n: NI, cty: islCty.map(([, i]) => i), cd: islCty.map(([g]) => 435 + sp.del.indexOf(g.slice(0, 2))), area: islCty.map(([g]) => Math.round(ctyArea[g] * 1000) / 1000) },
  st: { fips: sp.st.map((s) => s.fips), ctyN: stCtyN, lab: stLab },
  insets: INSETS,
  albers: { R, frames: ['main', '02', '15', '72', '66', '69', '60'].map((id) => ({ id, fips: id === 'main' ? [] : id === '72' ? ['72', '78'] : [id], ...FRAMES[id] })) },
};
must(JSON.stringify(FRAMES['72']) === JSON.stringify(FRAMES['78']) && Object.keys(FRAMES).length === 8, 'Puerto Rico és a Virgin-szigetek közös kerete; nyolc keretkulcs');
const size = process.env.GEO_DRY ? Buffer.byteLength(JSON.stringify(out)) : write('geo.json', out, BUDGET);

// ------------------------------------------------------------------ jelentés
const b64 = (n) => Math.ceil(n / 3) * 4;
const over = areaRows.filter((a) => Math.abs(a.overLand) > 0.02).sort((a, b) => b.overLand - a.overLand).map((a) => `${a.usps} ${a.overLand > 0 ? '+' : ''}${(a.overLand * 100).toFixed(1)}%`);
console.log(`darabok: ${NF} lap + ${NI} szigetterületi megye | rajzolható lap: ${NF - noGeo.length}, szigetterületi megye: ${islGeo.filter(Boolean).length}`);
console.log(`alakzat nélküli lap: ${noGeo.length} | beolvadt a szomszédba: ${hostMerged} (${popMerged} fő) | sosem volt rajzolható, gazda a megyéből: ${hostByCode} (${popByCode} fő)`);
console.log(`ívek: ${ARC.length} (láncolt kezdőpontú: ${chained}), pontok: ${nPts}, gyűrűk: ${nRings}, elhagyott egyenes pont: ${collinear}, eldobott elfajult gyűrű: ${droppedRings}`);
console.log(`bezárt apró rés: ${gapsClosed} (${gapKm2.toFixed(4)} km²); lyuk a darabok uniójában: ${unionHoles.length}; síkbeli következetesség: ${nSeg} szakasz, kereszteződés, érintés, fedés nincs`);
console.log(`bájt: ívek ${arcBytes} (base64 ${b64(arcBytes)}), gyűrűk ${ringBytes} (base64 ${b64(ringBytes)}; visszahivatkozás ${backRefs}), tábla ${JSON.stringify(out.f).length}, fejléc ${JSON.stringify(out.meta).length}`);
console.log(`címkepont-kivétel (keskeny alakzat): ${labx.length}; ráhagyás: a betétek alakzatai és a saját keretük között legalább ${insetMargin.toFixed(1)} km (az egyszerűsítés előtti mozaiknál ${rawMargin.toFixed(1)} km), a fő keret alakzatai és a betétek között legalább ${mainMargin.toFixed(1)} km`);
console.log(`terület: kódolt/pontos mozaik eltérés legfeljebb ${(worstSimpl * 100).toFixed(2)} %; tengerpart nélküli ${LANDLOCKED.length} egység: mozaik/hivatalos teljes terület eltérés legfeljebb ${(worstLocked * 100).toFixed(2)} %`);
console.log(`  a hivatalos szárazföldi terület 2 %-án belül: ${within2} / ${areaRows.length} egység; azon kívül (belvíz a körvonalon belül; MP: kimaradó szigetek): ${over.join(', ')}`);
console.log(`megye alakzat nélkül: ${ctyNoGeo.join(', ')}; keret: ${size} / ${BUDGET} bájt (${((size / BUDGET) * 100).toFixed(1)} %)`);
if (process.env.GEO_REPORT) fs.writeFileSync(process.env.GEO_REPORT, JSON.stringify({ areaRows, noGeo, host, ctyNoGeo, labx, arcs: ARC.length, nPts, arcBytes, ringBytes, size, params: P }, null, 1));
