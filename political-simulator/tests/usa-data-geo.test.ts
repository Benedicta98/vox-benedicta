import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GEO_LAYERS, NONE, adjacency, arcCount, arcSides, arcs, borderArcs, countyState, faceCount, faceHost, faceLandKm2, facePolys, facePop20, faceRings, faceUnits,
  frames, geoBounds, geoMeta, geoTransform, hasShape, hostedFaces, insetAt, insets, islandPieces, labelPoint, layerSize, outline, pieceAt, pieceBoxes, pieceContains,
  pieceCount, pieceScale, pieceUnits, project, ringArea, ringHoles, ringPoints, shapeKm2, shapelessFaces, stateFips, stateLabel, unitOutline, unitPieces, unproject,
} from '../src/usa/pack-geo.ts';
import type { GeoLayer } from '../src/usa/pack-geo.ts';

const NF = faceCount(), NP = pieceCount();
const st = (fips: string): number => { const i = stateFips().indexOf(fips); assert.ok(i >= 0, 'nincs ilyen tagállam: ' + fips); return i; };
/** A lapok egy oszlopának összege egységenként az adott rétegben. */
const sumBy = (layer: GeoLayer, val: ArrayLike<number>): Float64Array => { const u = faceUnits(layer), o = new Float64Array(layerSize(layer)); for (let f = 0; f < NF; f++) if (u[f] !== NONE) o[u[f]] += val[f]; return o; };
/** A földrajzi pont darabja (a tagállam keretében vetítve). */
const at = (lon: number, lat: number, fips: string): number => { const [x, y] = project(lon, lat, fips); return pieceAt(x, y); };
const near = (a: number, b: number, rel: number, msg: string): void => assert.ok(Math.abs(a / b - 1) <= rel, `${msg}: ${a} ↔ ${b}`);

test('amerikai térkép: méret, fejléc, státuszok, elrendezés', () => {
  const bytes = readFileSync(new URL('../data/usa/geo.json', import.meta.url)).length;
  assert.ok(bytes <= 1150000, `geo.json ${bytes} bájt, a keret 1 150 000`);
  const m = geoMeta();
  assert.equal(m.v, 1); assert.equal(m.asOf, '2026-12-30');
  assert.deepEqual(m.sources.map((s) => s.id), ['tiger26', 'tiger25cd', 'cb25', 'pl2020', 'bef', 'grfc']);
  assert.ok(m.sources.every((s) => s.kind === 'official' && s.pub === 'U.S. Census Bureau' && s.url.startsWith('https://www2.census.gov/') && s.got <= m.asOf && s.lic.length > 5));
  assert.ok(Object.values(m.status).every((s) => s === 'doc' || s === 'est'));
  assert.deepEqual(Object.entries(m.status).filter(([, s]) => s === 'est').map(([k]) => k), ['f.lab', 'f.host', 'st.lab']);
  assert.ok(m.notes.length >= 5);
  // rács: 0,05 km; a vászon bal felső sarka (−2520, −1570) km
  assert.deepEqual(geoTransform(), { scale: [0.05, 0.05], translate: [-2520, -1570] });
  assert.deepEqual(geoBounds(), [-2520, -1570, 2250, 1570]);
  assert.deepEqual(frames().map((f) => f.id), ['main', '02', '15', '72', '66', '69', '60']);
  assert.deepEqual(frames().map((f) => f.fips.join('+')), ['', '02', '15', '72+78', '66', '69', '60']);
  assert.deepEqual(insets().map((f) => f.id), ['AK', 'HI', 'PR', 'GU', 'MP', 'AS']);
  assert.equal(stateFips().length, 56); assert.equal(stateFips()[0], '01'); assert.equal(stateFips()[55], '78');
});

test('laptábla: sorok, népesség- és területösszegek, rétegek', () => {
  assert.equal(NF, 14441); assert.equal(NP, 14454);
  const pop = facePop20(), land = faceLandKm2();
  assert.equal(pop.length, NF); assert.equal(land.length, NF);
  assert.equal(pop.reduce((s, v) => s + v, 0), 334735155, 'az 50 tagállam, Columbia kerület és Puerto Rico 2020-as népessége');
  assert.deepEqual(GEO_LAYERS.map((l) => layerSize(l)), [56, 3235, 441, 441, 1958, 4873]);
  for (const l of GEO_LAYERS) { assert.equal(pieceUnits(l).length, NP); assert.equal(faceUnits(l).length, NF); }
  // a lapok megye szerint rendezettek; a megyék tagállama: Texas 254, Delaware 3, Louisiana 64, Connecticut 9 (tervezési régió), Virginia 133, Puerto Rico 78, DC 1
  const cty = faceUnits('cty'); for (let f = 1; f < NF; f++) assert.ok(cty[f] >= cty[f - 1]);
  const perState = new Array(56).fill(0); for (const s of countyState()) perState[s]++;
  assert.deepEqual(['48', '10', '22', '09', '51', '72', '11', '02'].map((f) => perState[st(f)]), [254, 3, 64, 9, 133, 78, 1, 30]);
  assert.equal(countyState().length, 3235);
  // hivatalos 2020-as népszámlálási népesség (Census Bureau, 2020. április 1.)
  const ps = sumBy('st', pop);
  const official: Record<string, number> = { '06': 39538223, '48': 29145505, '56': 576851, '11': 689545, '72': 3285874, '50': 643077, '02': 733391, '15': 1455271, '44': 1097379, '20': 2937880 };
  for (const [f, v] of Object.entries(official)) assert.equal(ps[st(f)], v, 'népesség: ' + f);
  for (const f of ['60', '66', '69', '78']) assert.equal(ps[st(f)], 0, 'a szigetterületeknek nincs lapjuk');
  // megyék, a térképen megkeresve: Los Angeles megye (városháza), Loving megye (Mentone, az ország legkisebb népességű megyéje), Kalawao (Kalaupapa), Autauga (Prattville: az első megye)
  const pc = sumBy('cty', pop), ctyOf = (p: number): number => pieceUnits('cty')[p];
  const la = at(-118.2437, 34.0537, '06'); assert.equal(ctyOf(la), 205, 'Los Angeles megye a 206. a GEOID-sorrendben (AL 67 + AK 30 + AZ 15 + AR 75 megye után Kalifornia 19. megyéje)');
  assert.equal(pc[205], 10014009);
  assert.equal(pc[ctyOf(at(-103.6, 31.705, '48'))], 64);
  assert.equal(pc[ctyOf(at(-156.98, 21.19, '15'))], 82);
  assert.equal(ctyOf(at(-86.47, 32.46, '01')), 0); assert.equal(pc[0], 58805);
  // kézzel ellenőrzött sorok (faces_blocks.csv): az első lap Autauga megye 6. kongresszusi, 30. szenátusi, 42. alsóházi körzetbeli része, 11 390 fő, 453,141 km²;
  // az utolsó lap Yauco (Puerto Rico) vízi lapja; New York megye 39, Laramie megye (Wyoming) 12 lapból áll, utóbbi népessége 100 512 fő
  assert.equal(pop[0], 11390); assert.ok(Math.abs(land[0] - 453.141) < 1e-9); assert.equal(faceUnits('cty')[0], 0); assert.equal(faceUnits('cd120')[0], 5);
  assert.equal(pop[NF - 1], 0); assert.equal(land[NF - 1], 0); assert.equal(faceUnits('cty')[NF - 1], 3231); assert.equal(faceUnits('cd120')[NF - 1], 439); assert.equal(faceUnits('sldu')[NF - 1], NONE);
  assert.equal(unitPieces('cty', ctyOf(at(-73.9855, 40.758, '36'))).length, 39);
  const laramie = ctyOf(at(-104.82, 41.14, '56')); assert.equal(unitPieces('cty', laramie).length, 12); assert.equal(pc[laramie], 100512);
  assert.equal(pc[ctyOf(at(-73.9855, 40.758, '36'))], 1694251, 'New York megye (Manhattan)');
  assert.equal(pc[ctyOf(at(-95.369, 29.76, '48'))], 4731145, 'Harris megye (Houston)');
  // kongresszusi körzetek: Wyoming egyetlen körzete az utolsó szavazati jogú (434); Montana két körzete; a küldöttek: 435 DC, 439 Puerto Rico
  const pcd = sumBy('cd120', pop), cd = pieceUnits('cd120');
  assert.equal(cd[at(-104.82, 41.14, '56')], 434); assert.equal(pcd[434], 576851);
  const mt = new Set<number>(); for (let f = 0; f < NF; f++) if (pieceUnits('st')[f] === st('30')) mt.add(cd[f]);
  assert.deepEqual([...mt].map((d) => pcd[d]).sort(), [542112, 542113], 'Montana 1 084 225 lakosa két körzetben');
  assert.equal(pcd[435], 689545); assert.equal(pcd[439], 3285874);
  assert.deepEqual([436, 437, 438, 440].map((d) => pcd[d]), [0, 0, 0, 0]);
  assert.equal(pcd[cd[at(-95.369, 29.76, '48')]], 766987, 'egy texasi körzet népessége (29 145 505 / 38)');
  // a 119. és a 120. Kongresszus körzete kilenc tagállamban tér el (2025–2026-os újrarajzolások): AL, CA, FL, LA, NC, OH, TN, TX, UT
  const c9 = pieceUnits('cd119'), dif = new Set<string>(); let nDif = 0;
  for (let f = 0; f < NF; f++) if (cd[f] !== c9[f]) { nDif++; dif.add(stateFips()[pieceUnits('st')[f]]); }
  assert.equal(nDif, 1752); assert.deepEqual([...dif].sort(), ['01', '06', '12', '22', '37', '39', '47', '48', '49']);
  assert.deepEqual(Array.from(sumBy('cd119', pop)).filter((v) => v === 0).length, 4, 'a 119. Kongresszus minden szavazati jogú körzetének van népessége');
  // NONE: alsóház nélküli Nebraska (1 961 504 fő) és Columbia kerület (689 545 fő), továbbá lakatlan víztömbök
  const none = (l: GeoLayer): [number, number] => { const u = faceUnits(l); let n = 0, p = 0; for (let f = 0; f < NF; f++) if (u[f] === NONE) { n++; p += pop[f]; } return [n, p]; };
  assert.deepEqual(none('sldl'), [224, 1961504 + 689545]); assert.deepEqual(none('sldu'), [75, 0]); assert.deepEqual(none('cd120'), [8, 0]); assert.deepEqual(none('cd119'), [8, 0]);
  assert.deepEqual(none('cty'), [0, 0]); assert.deepEqual(none('st'), [0, 0]);
  assert.equal(pieceUnits('sldl')[at(-96.7, 40.81, '31')], NONE, 'Lincoln, Nebraska: nincs alsóház');
  assert.equal(pieceUnits('sldl')[at(-77.0365, 38.8977, '11')], NONE, 'Washington: nincs alsóházi körzet');
  // hivatalos szárazföldi terület (TIGER 2026, km²): Wyoming, Kansas, Colorado, Rhode Island, Texas
  const ls = sumBy('st', land);
  for (const [f, v] of [['56', 251458], ['20', 211754], ['08', 268419], ['44', 2678], ['48', 676660]] as [string, number][]) near(ls[st(f)], v, 0.001, 'szárazföldi terület ' + f);
  // minden egységnek van lapja (a küldötteknél: DC és Puerto Rico); a négy szigetterület küldöttének körzete szigetterületi darabokból áll
  for (const l of GEO_LAYERS) for (let u = 0; u < layerSize(l); u++) assert.ok(unitPieces(l, u).length > 0, `${l} ${u}: nincs darabja`);
  assert.deepEqual([436, 437, 438, 440].map((d) => Array.from(unitPieces('cd120', d)).every((p) => p >= NF)), [true, true, true, true]);
  assert.equal(GEO_LAYERS.reduce((s, l) => s + (l === 'sldu' || l === 'sldl' ? 0 : unitPieces(l, pieceUnits(l)[NP - 1]).length), 0) > 0, true);
});

test('topológia: ívek, gyűrűk, körüljárás, alakzat nélküli lapok', () => {
  const A = arcs(), [bx0, by0, bx1, by1] = geoBounds();
  assert.equal(A.length, arcCount()); assert.equal(arcCount(), 46647);
  let pts = 0; for (const a of A) { assert.ok(a.length >= 4 && a.length % 2 === 0); pts += a.length / 2; for (let i = 0; i < a.length; i += 2) assert.ok(a[i] >= bx0 && a[i] <= bx1 && a[i + 1] >= by0 && a[i + 1] <= by1); }
  assert.equal(pts, 263573);
  // minden ívet pontosan egy darab jár be előre, és legfeljebb egy (másik) visszafelé
  const S = arcSides(), fwd = new Uint8Array(arcCount()), back = new Uint8Array(arcCount());
  let rings = 0, holes = 0;
  for (let p = 0; p < NP; p++) {
    const rs = faceRings(p), hs = ringHoles(p); assert.equal(rs.length, hs.length); assert.equal(hasShape(p), rs.length > 0);
    assert.equal(facePolys(p).reduce((s, poly) => s + poly.length, 0), rs.length);
    if (rs.length) assert.equal(hs[0], false, 'az első gyűrű külső');
    rs.forEach((r, k) => {
      rings++; if (hs[k]) holes++;
      // a gyűrű ívei láncot alkotnak: mindegyik ott kezdődik, ahol az előző véget ért
      const ends = r.map((id) => { const a = A[id < 0 ? ~id : id], n = a.length; return id < 0 ? [a[n - 2], a[n - 1], a[0], a[1]] : [a[0], a[1], a[n - 2], a[n - 1]]; });
      ends.forEach((e, i) => { const nx = ends[(i + 1) % ends.length]; assert.ok(e[2] === nx[0] && e[3] === nx[1], `a(z) ${p}. darab gyűrűje nem zárt`); });
      for (const id of r) { if (id < 0) { back[~id]++; assert.equal(S[2 * ~id + 1], p); } else { fwd[id]++; assert.equal(S[2 * id], p); } }
      // körüljárás: a külső gyűrű területe pozitív, a lyuké negatív
      const area = ringArea(ringPoints(r)); assert.ok(hs[k] ? area < 0 : area > 0, `a(z) ${p}. darab ${k}. gyűrűjének körüljárása`);
    });
  }
  assert.ok(fwd.every((v) => v === 1) && back.every((v) => v <= 1));
  for (let a = 0; a < arcCount(); a++) assert.notEqual(S[2 * a], S[2 * a + 1]);
  assert.equal(rings, 16346); assert.equal(holes, 29);
  // alakzat nélküli lapok: 290 (összesen 1 421 lakos); mindegyiknek van rajzolható gazdalapja
  const sl = shapelessFaces(), host = faceHost(), pop = facePop20();
  assert.equal(sl.length, 290); assert.equal(sl.reduce((s, f) => s + pop[f], 0), 1421);
  for (let f = 0; f < NF; f++) { assert.equal(hasShape(f), !sl.includes(f)); if (hasShape(f)) assert.equal(host[f], f); else assert.ok(host[f] !== f && hasShape(host[f])); }
  for (const f of sl) assert.equal(pieceUnits('st')[host[f]], pieceUnits('st')[f], 'a gazdalap ugyanabban a tagállamban van');
  // a gazda → vendégek fordított táblája: minden alakzat nélküli lap pontosan egy gazdánál szerepel
  let guests = 0; for (let f = 0; f < NF; f++) { const g = hostedFaces(f); guests += g.length; for (const q of g) assert.equal(host[q], f); if (!hasShape(f)) assert.equal(g.length, 0); }
  assert.equal(guests, 290);
  // kézzel ellenőrzött sor (faces_blocks.csv 9010. sora): a legnépesebb alakzat nélküli lap egy 330 lakosú, 0,02 km²-es manhattani tömb (36061, 12. körzet),
  // a szomszédos 9009. lap alakzatában jelenik meg (ugyanaz a megye, kongresszusi és szenátusi körzet; más alsóházi körzet)
  assert.equal(pop[9008], 330); assert.equal(host[9008], 9009); assert.deepEqual(hostedFaces(9009), [9008]); assert.equal(pop[9009], 2510);
  assert.equal(faceUnits('cty')[9008], faceUnits('cty')[9009]); assert.equal(faceUnits('sldu')[9008], faceUnits('sldu')[9009]); assert.notEqual(faceUnits('sldl')[9008], faceUnits('sldl')[9009]);
  assert.equal(Math.max(...sl.map((f) => pop[f])), 330);
  // szigetterületi megyék: 13 darab; Rose-sziget és Swains-sziget (Amerikai Szamoa 3. és 4. megyéje) alakzat nélkül
  const isl = islandPieces(); assert.equal(isl.county.length, 13); assert.equal(isl.landKm2.length, 13);
  assert.deepEqual(isl.county.map((_, k) => hasShape(NF + k)), [true, true, false, false, true, true, true, true, true, true, true, true, true]);
  near(isl.landKm2[5], 543.6, 0.002, 'Guam szárazföldi területe'); assert.equal(isl.county[12], 3234, 'az utolsó megye: St. Thomas');
  // minden megyének van rajzolható darabja, e kettő kivételével; minden körzetnek van rajzolható darabja
  const shaped = (l: GeoLayer, u: number): boolean => Array.from(unitPieces(l, u)).some((p) => hasShape(p));
  const bare: number[] = []; for (let c = 0; c < 3235; c++) if (!shaped('cty', c)) bare.push(c);
  assert.deepEqual(bare, [isl.county[2], isl.county[3]]);
  for (const l of ['st', 'cd120', 'cd119', 'sldu', 'sldl'] as GeoLayer[]) for (let u = 0; u < layerSize(l); u++) assert.ok(shaped(l, u), `${l} ${u}: nincs rajzolható darabja`);
});

test('területek, határkioltás, határívek', () => {
  const stOf = pieceUnits('st'), K = pieceScale(), land = sumBy('st', faceLandKm2());
  const shape = new Float64Array(56); for (let p = 0; p < NP; p++) shape[stOf[p]] += shapeKm2(p);
  // az alakzat a kartográfiai körvonalat követi (szárazföld + belvíz): kevés belvizű tagállamokban 2 %-on belül van a hivatalos szárazföldi területtől
  for (const [f, v] of [['56', 251458], ['20', 211754], ['08', 268419], ['35', 314199], ['48', 676660], ['15', 16634], ['72', 8869]] as [string, number][]) near(shape[st(f)], v, 0.02, 'az alakzat területe ' + f);
  // sehol sem kisebb a szárazföldnél 2 %-nál jobban, és sehol sem nagyobb 12 %-nál (a legtöbb belvíz: Columbia kerület +11,8 %, Louisiana +9,0 %, Florida +8,6 %)
  let within = 0;
  for (let s = 0; s < 56; s++) if (land[s] > 0) { const r = shape[s] / land[s]; assert.ok(r >= 0.98 && r <= 1.12, `tagállam ${stateFips()[s]}: alakzat/szárazföld = ${r.toFixed(3)}`); if (Math.abs(r - 1) <= 0.02) within++; }
  assert.equal(within, 25);
  near(shape[st('02')], 1479893, 0.025, 'Alaszka (0,35-szörös keretből visszaszámolva)'); near(shape[st('66')], 543.6, 0.04, 'Guam (kétszeres keretből visszaszámolva)');
  // határkioltás: a tagállam körvonalának előjeles területe pontosan a darabok területének összege; Wyoming egyetlen gyűrű
  for (const f of ['26', '15', '48', '02', '56', '36']) {
    const o = unitOutline('st', st(f)); let a = 0, b = 0;
    for (const r of o) { const p = ringPoints(r); a += ringArea(p); const first = arcs()[r[0] < 0 ? ~r[0] : r[0]]; assert.ok(first.length >= 4); }
    for (const p of unitPieces('st', st(f))) b += shapeKm2(p) * K[p] * K[p];
    near(a, b, 1e-9, 'körvonal és darabok területe ' + f);
  }
  const wy = unitOutline('st', st('56')); assert.equal(wy.length, 1);
  const wp = ringPoints(wy[0]); let y0 = Infinity, y1 = -Infinity; for (let i = 1; i < wp.length; i += 2) { y0 = Math.min(y0, wp[i]); y1 = Math.max(y1, wp[i]); }
  // Wyoming északi határa a 45., déli a 41. szélességi kör: a sarokpontok vetülete
  assert.ok(Math.abs(y0 - project(-111.05, 45, '56')[1]) < 1.5 && Math.abs(y1 - project(-104.05, 41, '56')[1]) < 1.5);
  assert.equal(unitOutline('st', st('26')).length > 5, true, 'Michigan: két félsziget és szigetek');
  // az egész térkép körvonala pontosan a szemközti darab nélküli (parti és külső) ívekből áll
  const all = Array.from({ length: NP }, (_, i) => i), coast = borderArcs(new Uint8Array(NP));
  const whole = outline(all); assert.equal(whole.reduce((s, r) => s + r.length, 0), coast.length); assert.equal(coast.length, 1512);
  // a térképben nincs lyuk: a teljes körvonal mind a 352 gyűrűje külső (pozitív területű) – szárazföldek és szigetek
  assert.equal(whole.length, 352); assert.ok(whole.every((r) => ringArea(ringPoints(r)) > 0));
  assert.deepEqual(outline(all.concat(all)).length, whole.length, 'az ismételt darab nem oltja ki önmagát');
  // két szomszédos lap uniója: a közös ívek kiesnek
  const adj = adjacency(), a0 = at(-104.82, 41.14, '56'), b0 = adj.list[adj.start[a0]];
  const na = faceRings(a0).reduce((s, r) => s + r.length, 0), nb = faceRings(b0).reduce((s, r) => s + r.length, 0), S = arcSides();
  let shared = 0; for (let a = 0; a < arcCount(); a++) if ((S[2 * a] === a0 && S[2 * a + 1] === b0) || (S[2 * a] === b0 && S[2 * a + 1] === a0)) shared++;
  assert.ok(shared > 0); assert.equal(outline([a0, b0]).reduce((s, r) => s + r.length, 0), na + nb - 2 * shared);
  // határívek: tagállamhatár ⊂ megyehatár ⊂ laphatár; a belső tagállamhatárok két oldalán más tagállam áll
  const bs = borderArcs(stOf), bc = new Set(borderArcs(pieceUnits('cty'))), bf = borderArcs(all);
  assert.equal(bf.length, arcCount()); assert.ok(bs.every((a) => bc.has(a))); assert.ok(bs.length < bc.size && bc.size < bf.length);
  const inner = borderArcs(stOf, false); assert.equal(inner.length, bs.length - coast.length);
  for (const a of inner) assert.notEqual(stOf[S[2 * a]], stOf[S[2 * a + 1]]);
});

test('pontkeresés és címkepontok', () => {
  const stOf = pieceUnits('st'), cty = pieceUnits('cty'), cd = pieceUnits('cd120');
  const where = (lon: number, lat: number, fips: string): string => { const p = at(lon, lat, fips); return p < 0 ? '-' : stateFips()[stOf[p]]; };
  // ismert pontok: Anchorage, Honolulu, San Juan, a Fehér Ház, Key West, Attu (a 180. hosszúsági körön túl)
  assert.equal(where(-149.9, 61.22, '02'), '02'); assert.equal(where(-157.858, 21.307, '15'), '15'); assert.equal(where(-66.105, 18.466, '72'), '72');
  assert.equal(where(-77.0365, 38.8977, '11'), '11'); assert.equal(where(-81.78, 24.555, '12'), '12'); assert.equal(where(172.9, 52.9, '02'), '02');
  assert.equal(cd[at(-77.0365, 38.8977, '11')], 435); assert.equal(cd[at(-66.105, 18.466, '72')], 439);
  // szigetterületek: Hagåtña (Guam), Pago Pago és Ta‘ū (Amerikai Szamoa), Saipan és Rota (Északi-Mariana-szigetek), St. Thomas, St. John, St. Croix
  const island = (lon: number, lat: number, fips: string): number => { const p = at(lon, lat, fips); assert.ok(p >= NF, 'szigetterületi darab'); assert.equal(stateFips()[stOf[p]], fips); return p - NF; };
  assert.equal(island(144.75, 13.47, '66'), 5); assert.equal(island(-170.7, -14.28, '60'), 0); assert.equal(island(-169.47, -14.23, '60'), 1);
  assert.equal(island(145.75, 15.19, '69'), 8); assert.equal(island(145.2, 14.15, '69'), 7);
  assert.equal(island(-64.93, 18.35, '78'), 12); assert.equal(island(-64.75, 18.33, '78'), 11); assert.equal(island(-64.75, 17.73, '78'), 10);
  assert.deepEqual([436, 437, 438, 440], [0, 5, 8, 12].map((k) => cd[NF + k]));
  assert.ok([0, 5, 8, 12].every((k) => pieceUnits('sldu')[NF + k] === NONE && pieceUnits('sldl')[NF + k] === NONE && pieceUnits('cd119')[NF + k] === cd[NF + k]));
  // víz: a Mexikói-öböl és a Michigan-tó nem része a térképnek; a belvíz (Okeechobee-tó) a megyéjének lapjaihoz tartozik
  assert.equal(at(-90, 26, '22'), -1); assert.equal(at(-87, 43, '55'), -1); assert.equal(where(-80.8, 26.95, '12'), '12');
  assert.equal(pieceAt(-5000, 0), -1); assert.equal(pieceAt(0, 5000), -1); assert.equal(pieceAt(2249.9, 1569.9), -1);
  // minden rajzolható darab címkepontja a darab belsejében van, és a pontkeresés ugyanazt a darabot adja; a befoglaló téglalap a vásznon belül van
  const B = pieceBoxes(), [bx0, by0, bx1, by1] = geoBounds();
  for (let p = 0; p < NP; p++) {
    const [x, y] = labelPoint(p);
    if (!hasShape(p)) { if (p < NF) assert.deepEqual([x, y], labelPoint(faceHost()[p])); else assert.ok(Number.isNaN(x) && Number.isNaN(y) && Number.isNaN(B[4 * p])); continue; }
    assert.ok(pieceContains(p, x, y), `a(z) ${p}. darab címkepontja kívül esik`); assert.equal(pieceAt(x, y), p);
    assert.ok(B[4 * p] >= bx0 && B[4 * p + 1] >= by0 && B[4 * p + 2] <= bx1 && B[4 * p + 3] <= by1 && x >= B[4 * p] && x <= B[4 * p + 2] && y >= B[4 * p + 1] && y <= B[4 * p + 3]);
  }
  // a tagállamok címkepontja a tagállamban van
  for (let s = 0; s < 56; s++) { const [x, y] = stateLabel(s), p = pieceAt(x, y); assert.ok(p >= 0 && stOf[p] === s, 'tagállami címkepont: ' + stateFips()[s]); }
  assert.equal(cty[at(-118.2437, 34.0537, '06')], 205);
});

test('vetület és betétkeretek', () => {
  // a keretek kezdőpontja a vászon rögzített pontjára kerül
  const origin: [number, number, string, number, number][] = [[-96, 37.5, '20', 0, 0], [-154, 58.5, '02', -1750, 1150], [-157.5, 20.5, '15', -950, 1350], [-66.4, 18.2, '72', 1650, 1500], [-66.4, 18.2, '78', 1650, 1500], [144.8, 13.45, '66', -2150, 400], [145.7, 16, '69', -2150, 650], [-170.3, -14.25, '60', -2210, 850]];
  for (const [lon, lat, f, x, y] of origin) { const p = project(lon, lat, f); assert.ok(Math.abs(p[0] - x) < 1e-9 && Math.abs(p[1] - y) < 1e-9, 'a keret kezdőpontja: ' + f); }
  // független számítás (Snyder: Map Projections – A Working Manual, 14-1…14-6 képlet, gömb, R = 6371,0088 km)
  const indep: [number, number, string, number, number][] = [[-74.006, 40.7128, '36', 1821.602937, -572.345851], [-122.4194, 37.7749, '06', -2269.94552, -348.404802], [-149.9, 61.22, '02', -1673.51034, 1041.389962], [-157.858, 21.307, '15', -987.346238, 1260.770068], [-170.7, -14.28, '60', -2261.723983, 854.047504]];
  for (const [lon, lat, f, x, y] of indep) { const p = project(lon, lat, f); assert.ok(Math.abs(p[0] - x) < 1e-5 && Math.abs(p[1] - y) < 1e-5, 'vetített pont: ' + f); }
  // ismeretlen kód a fő keretbe kerül; egy szélességi fok a délkör mentén kb. 111,2 km (Alaszkában ennek 0,35-szöröse)
  assert.deepEqual(project(-100, 40, 'XX'), project(-100, 40, '31'));
  const d = (a: [number, number], b: [number, number]): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  near(d(project(-96, 38, '20'), project(-96, 37, '20')), 111.195, 0.015, 'egy fok a fő keretben');
  near(d(project(-154, 60, '02'), project(-154, 59, '02')), 0.35 * 111.195, 0.015, 'egy fok Alaszkában');
  assert.deepEqual(frames().map((f) => f.k), [1, 0.35, 1, 1, 2, 0.6, 1.2]);
  // oda-vissza: a vászon pontjából a keret a pont helye alapján adódik
  for (const [lon, lat, f] of [[-104.82, 41.14, '56'], [-149.9, 61.22, '02'], [172.9, 52.9, '02'], [-157.858, 21.307, '15'], [-66.105, 18.466, '72'], [-64.75, 17.73, '78'], [144.75, 13.47, '66'], [145.75, 15.19, '69'], [-170.7, -14.28, '60'], [-68.0, 46.5, '23']] as [number, number, string][]) {
    const [x, y] = project(lon, lat, f), [lo, la] = unproject(x, y); assert.ok(Math.abs(lo - lon) < 1e-9 && Math.abs(la - lat) < 1e-9, 'oda-vissza vetítés: ' + f);
  }
  // betétek: a betétkeretes tagállamok minden darabja a saját keretében van, a többi darab egyikben sem
  const own = new Map<string, string>(); for (const f of insets()) for (const s of f.fips) own.set(s, f.id);
  assert.deepEqual([...own.entries()].map((e) => e.join(':')).sort(), ['02:AK', '15:HI', '60:AS', '66:GU', '69:MP', '72:PR', '78:PR']);
  const stOf = pieceUnits('st'), K = pieceScale();
  for (let p = 0; p < NP; p++) {
    if (!hasShape(p)) continue; const want = own.get(stateFips()[stOf[p]]) ?? null;
    const [lx, ly] = labelPoint(p); assert.equal(insetAt(lx, ly)?.id ?? null, want, `a(z) ${p}. darab címkepontjának kerete`);
    for (const r of faceRings(p)) { const pts = ringPoints(r); for (let i = 0; i < pts.length; i += 2) assert.equal(insetAt(pts[i], pts[i + 1])?.id ?? null, want, `a(z) ${p}. darab kerete`); }
  }
  assert.deepEqual(['02', '15', '72', '66', '69', '60', '06'].map((f) => K[Array.from(unitPieces('st', st(f))).find((p) => hasShape(p)) as number]), [0.35, 1, 1, 2, 0.6, 1.2, 1]);
});

test('szomszédság', () => {
  const adj = adjacency(), stOf = pieceUnits('st');
  assert.equal(adj.start.length, NP + 1); assert.equal(adj.list.length, adj.km.length); assert.equal(adj.start[NP], adj.list.length);
  // szimmetrikus, rendezett, önmagával senki sem szomszédos
  const km = new Map<number, number>();
  for (let p = 0; p < NP; p++) for (let q = adj.start[p]; q < adj.start[p + 1]; q++) { const o = adj.list[q]; assert.notEqual(o, p); if (q > adj.start[p]) assert.ok(o > adj.list[q - 1]); km.set(p * NP + o, adj.km[q]); }
  for (const [k, v] of km) assert.equal(km.get((k % NP) * NP + Math.floor(k / NP)), v);
  // az alakzat nélküli lap egyetlen szomszédja a gazdalapja
  for (const f of shapelessFaces()) { assert.equal(adj.start[f + 1] - adj.start[f], 1); assert.equal(adj.list[adj.start[f]], faceHost()[f]); assert.equal(adj.km[adj.start[f]], 0); }
  // tagállamok szomszédsága a lapokból: Missouri és Tennessee nyolc-nyolc tagállammal határos; Arizona és Colorado csak egy pontban érintkezik (Four Corners)
  const nb = (fips: string): string[] => { const s = st(fips), o = new Set<string>(); for (let p = 0; p < NP; p++) if (stOf[p] === s) for (let q = adj.start[p]; q < adj.start[p + 1]; q++) if (stOf[adj.list[q]] !== s) o.add(stateFips()[stOf[adj.list[q]]]); return [...o].sort(); };
  assert.deepEqual(nb('29'), ['05', '17', '19', '20', '21', '31', '40', '47']);
  assert.deepEqual(nb('47'), ['01', '05', '13', '21', '28', '29', '37', '51']);
  assert.deepEqual(nb('04'), ['06', '32', '35', '49']); assert.deepEqual(nb('23'), ['33']); assert.deepEqual(nb('11'), ['24', '51']);
  for (const f of ['02', '15', '72', '60', '66', '69', '78']) assert.deepEqual(nb(f), []);
  // a közös határ hossza valós kilométer: Wyoming–Colorado a 41. szélességi körön 5 hosszúsági fok (≈ 420 km), Colorado–Kansas 3 szélességi fok (≈ 334 km)
  const border = (a: string, b: string): number => { const sa = st(a), sb = st(b); let s = 0; for (let p = 0; p < NP; p++) if (stOf[p] === sa) for (let q = adj.start[p]; q < adj.start[p + 1]; q++) if (stOf[adj.list[q]] === sb) s += adj.km[q]; return s; };
  near(border('56', '08'), 5 * 111.195 * Math.cos((41 * Math.PI) / 180), 0.02, 'Wyoming–Colorado határ');
  near(border('08', '20'), 3 * 111.195, 0.02, 'Colorado–Kansas határ');
});
