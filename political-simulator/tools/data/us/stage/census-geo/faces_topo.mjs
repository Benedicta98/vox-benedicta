// 2. lépés: az 56 tagállami mozaik (faces_mosaic.mjs kimenete) egyetlen országos, közös élű topológiává olvad,
// majd változó tűréssel egyszerűsödik. Minden koordináta a kimeneti rács egész egysége (frames.mjs: Q km).
//   a) egyesítés és tisztítás (mapshaper -clean): a rácsra igazítás hibái (összecsukódott sávok, átfedések) eltűnnek;
//   b) apró darabok beolvasztása: egy lap különálló darabja a szomszédjába olvad (a legtöbb közös kódú – elsőként azonos megyéjű –
//      szomszédba, holtversenyben a leghosszabb közös határ dönt), ha vászon-területe kisebb, mint
//        – a lap legnagyobb darabjánál: N·A² (ennél kisebb lapot a legnagyobb nagyításnál sem lehet kirajzolni);
//        – a többi darabnál: M·Te², ahol Te = clamp(√(a lapot tartalmazó legkisebb egység vászon-területe)/D, A, B) km.
//      Ha a legnagyobb darab olvadt be, a lap rajzolható alakzat nélkül marad, és a `host` megmondja, melyik lap alakzata viseli
//      a területét. A szabadon álló apró szigetek (nincs szomszédjuk) kimaradnak;
//   c) egyszerűsítés (mapshaper, súlyozott Visvalingam, lapfüggő tűrés, közös íven a finomabb érték győz, `keep-shapes`):
//      T(lap) = clamp(min(Te, √(a lap legnagyobb darabjának vászon-területe)/F), A, B) km – sűrű városi körzetben finom,
//      ritkán lakott vidéken durva, de egy kis lap a saját méretéhez képest is felismerhető marad.
// Kimenet: stage/census-geo/faces_topo.json  { q, x0, y0, params, arcs: [[x,y,…]…], faces: {<lap vagy 20000+sziget>: [[[ívek…]…]…]}, host: {lap: lap}, stats }
// Használat: node --max-old-space-size=7000 tools/data/us/stage/census-geo/faces_topo.mjs [D=40] [A=0.1] [B=0.8] [M=1] [F=6] [N=2]   (kb. 1 perc, ~2 GB memória)
//   TOPO_OUT=<fájlnév>: más kimeneti név (kísérletekhez); TOPO_CACHE=<fájl>: az a) lépés eredményének gyorsítótára (kísérletekhez)
import fs from 'node:fs';
import path from 'node:path';
import mapshaper from 'mapshaper';
import { STAGE } from '../../codec.mjs';
import { frameOf, Q, X0, Y0 } from './frames.mjs';

const [D = 40, TA = 0.1, TB = 0.8, M = 1, FD = 6, N = 2] = process.argv.slice(2).map(Number);
const DIR = path.join(STAGE, 'census-geo'), MOS = path.join(DIR, 'mosaic');
const files = fs.readdirSync(MOS).filter((f) => /^\d\d\.json$/.test(f)).sort().map((f) => path.join(MOS, f));
const rows = fs.readFileSync(path.join(STAGE, 'faces_blocks.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(','));
const ISL0 = 20000;
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', ...a);
// A mapshaper a vetület nélküli adat koordináta-rendszerét alakzatonként újra kitalálná (a változó tűrésű egyszerűsítés így percekig futna);
// a `-proj init` csak megjelöli síkbelinek az adatot, a koordinátákhoz nem nyúl.
const PLANAR = `-proj init='+proj=merc +units=m'`;
/** egészre kerekít minden koordinátát (a tisztítás metszéspontjai nem rácspontok), és kiszedi az egymást követő azonos pontokat */
function snap(arcs) {
  let off = 0;
  const out = arcs.map((a) => { const o = []; for (const p of a) { const x = Math.round(p[0]), y = Math.round(p[1]); if (x !== p[0] || y !== p[1]) off++; if (!o.length || o[o.length - 1][0] !== x || o[o.length - 1][1] !== y) o.push([x, y]); } if (o.length < 2) o.push([o[0][0], o[0][1]]); return o; });
  return [out, off];
}

// ---- tűrés laponként: a lapot tartalmazó legkisebb egység (megye, cd120, sldu, sldl, cd119) szárazföldi területe a vásznon
const ua = [new Map(), new Map(), new Map(), new Map(), new Map()];
const keysOf = (r) => { const st = r[0].slice(0, 2); return [r[0], r[1] && st + r[1], r[2] && st + r[2], r[3] && st + r[3], r[4] && st + r[4]]; };
rows.forEach((r) => { const a = (+r[7] / 1e6) * frameOf(r[0].slice(0, 2)).k ** 2; keysOf(r).forEach((key, d) => { if (key) ua[d].set(key, (ua[d].get(key) ?? 0) + a); }); });
const TISL = 0.15;                              // szigetterületek: nincs körzetük, egységes finom tűrés
const tolUnit = (f) => {
  if (f >= ISL0) return TISL;
  let m = Infinity; keysOf(rows[f]).forEach((key, d) => { if (key) m = Math.min(m, ua[d].get(key)); });
  return Math.max(TA, Math.min(TB, Math.sqrt(m) / D));
};

// ---- a) egyesítés, tisztítás, darabokra bontás
const CACHE = process.env.TOPO_CACHE;
let topo = CACHE && fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8'))
  : JSON.parse((await mapshaper.applyCommands(`-i ${files.join(' ')} combine-files -merge-layers name=f -clean gap-width=0 -explode -o t.json format=topojson no-quantization`))['t.json']);
if (CACHE && !fs.existsSync(CACHE)) fs.writeFileSync(CACHE, JSON.stringify(topo));
let geoms = topo.objects.f.geometries, off;
[topo.arcs, off] = snap(topo.arcs);
let A = topo.arcs;
log('egyesítve: darab', geoms.length, 'ív', A.length, 'pont', A.reduce((s, a) => s + a.length, 0), '| rácsra kerekített metszéspont', off);

// ---- b) apró darabok beolvasztása
const len = A.map((a) => { let s = 0; for (let i = 1; i < a.length; i++) s += Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]); return s; });
const ringArea = (ids) => { let s = 0; for (const id of ids) { const a = A[id < 0 ? ~id : id], m = a.length; for (let j = 1; j < m; j++) { const p = id < 0 ? a[m - j] : a[j - 1], q = id < 0 ? a[m - 1 - j] : a[j]; s += p[0] * q[1] - q[0] * p[1]; } } return s / 2; };
const n = geoms.length, F0 = geoms.map((g) => g.properties.F);
const area = geoms.map((g) => Math.abs(g.arcs.reduce((s, r, i) => s + (i ? -1 : 1) * Math.abs(ringArea(r)), 0)) * Q * Q);   // vászon-km²
const side = new Map();
geoms.forEach((g, i) => { for (const r of g.arcs) for (const id of r) { const a = id < 0 ? ~id : id; (side.get(a) ?? side.set(a, []).get(a)).push(i); } });
const nb = geoms.map(() => new Map());
for (const [a, ps] of side) if (ps.length === 2 && ps[0] !== ps[1]) { nb[ps[0]].set(ps[1], (nb[ps[0]].get(ps[1]) ?? 0) + len[a]); nb[ps[1]].set(ps[0], (nb[ps[1]].get(ps[0]) ?? 0) + len[a]); }
const biggest = new Map();                                       // lap → legnagyobb darabja
for (let i = 0; i < n; i++) { const b = biggest.get(F0[i]); if (b === undefined || area[i] > area[b]) biggest.set(F0[i], i); }
const small = new Uint8Array(n);
for (let i = 0; i < n; i++) { const t = tolUnit(F0[i]), main = biggest.get(F0[i]) === i; if (main ? F0[i] < ISL0 && area[i] < N * TA * TA : area[i] < M * t * t) small[i] = 1; }
const tolOf = (f) => (f >= ISL0 ? TISL : Math.max(TA, Math.min(TB, tolUnit(f), Math.sqrt(area[biggest.get(f)]) / FD)));
const F = Int32Array.from(F0); for (let i = 0; i < n; i++) if (small[i]) F[i] = -1;
let left = []; for (let i = 0; i < n; i++) if (small[i]) left.push(i);
const nSmall = left.length;
const score = (f, i) => { if (f >= ISL0 || F0[i] >= ISL0) return 0; const c = rows[f], d = rows[F0[i]]; let s = c[0] === d[0] ? 16 : 0; for (let k = 1; k < 5; k++) if (c[k] === d[k]) s++; return s; };
while (left.length) {
  const pend = [];
  for (const i of left) {
    const cand = new Map(); for (const [j, l] of nb[i]) if (F[j] >= 0) cand.set(F[j], (cand.get(F[j]) ?? 0) + l);
    let best = -1, bs = -1, bl = -1; for (const [f, l] of cand) { const s = score(f, i); if (s > bs || (s === bs && (l > bl || (l === bl && f < best)))) { best = f; bs = s; bl = l; } }
    if (best >= 0) pend.push([i, best]);
  }
  if (!pend.length) break;
  for (const [i, f] of pend) F[i] = f;
  left = left.filter((i) => F[i] < 0);
}
const host = {}; let hostless = 0, hostPop = 0;
for (const [f, i] of biggest) if (small[i]) { if (F[i] >= 0 && F[i] !== f) { host[f] = F[i]; hostPop += +rows[f][5]; } else hostless++; }
const dropped = left.length, droppedArea = left.reduce((s, i) => s + area[i], 0);
geoms.forEach((g, i) => { g.properties = { F: F[i], T: +(tolOf(F[i] >= 0 ? F[i] : 0) / Q).toFixed(3) }; });
log('apró darab', nSmall, '| beolvadt', nSmall - dropped, '| kimaradt (sziget)', dropped, droppedArea.toFixed(1) + ' km²', '| alakzat nélkül maradó lap', Object.keys(host).length + hostless, '(gazdátlan:', hostless + ')');

// ---- c) összeolvasztás laponként, egyszerűsítés, tisztítás
const cmd = `-i t.json ${PLANAR} -filter 'F>=0' -dissolve F copy-fields=T -simplify weighted keep-shapes variable interval=T -clean gap-width=0 -o s.json format=topojson no-quantization`;
topo = JSON.parse((await mapshaper.applyCommands(cmd, { 't.json': JSON.stringify(topo) }))['s.json']);
geoms = topo.objects[Object.keys(topo.objects)[0]].geometries;
[A, off] = snap(topo.arcs);
log('egyszerűsítve: lap', geoms.length, 'ív', A.length, 'pont', A.reduce((s, a) => s + a.length, 0), '| rácsra kerekített pont', off);
const faces = {};
for (const g of geoms) { if (!g.arcs) continue; faces[g.properties.F] = g.type === 'Polygon' ? [g.arcs] : g.arcs; }
const out = { q: Q, x0: X0, y0: Y0, params: { D, A: TA, B: TB, M, F: FD, N }, arcs: A.map((a) => a.flat()), faces, host, stats: { small: nSmall, dropped, droppedKm2: +droppedArea.toFixed(1), hostless, hostPop } };
fs.writeFileSync(path.join(DIR, process.env.TOPO_OUT ?? 'faces_topo.json'), JSON.stringify(out));
log('kész:', Object.keys(faces).length, 'alakzat; a gazdalaphoz csatolt lapok népessége', hostPop);
