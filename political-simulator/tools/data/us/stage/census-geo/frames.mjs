// Az amerikai térkép összetett vetülete: gömbi Albers-féle területtartó kúpvetület keretenként (R = 6371,0088 km),
// kimenet: kilométer egy sík vásznon, x keletre, y DÉLRE nő (képernyő-irány). Egy alakzat a tagállam FIPS-kódja szerint kerül a keretébe.
// A számok a felderítő proj.mjs-ével azonosak (a places.json pontjai is abból készülnek), egyetlen kivétellel:
// Amerikai Szamoa (60) kerete dx=-2210, dy=850 (ott: -2150, 950), mert az eredeti helyen a Manu'a-szigetek az alaszkai
// Szent Lőrinc-szigetre estek volna. A geo.json `albers` táblája ezt a táblát viszi tovább; futásidőben a src/usa/pack-geo.ts `project` számol belőle.
export const R = 6371.0088;
const D = Math.PI / 180;
/** keret: szabványos szélességek, középmeridián, kezdőszélesség, nagyítás, a keret kezdőpontjának helye a vásznon (km) */
export const FRAMES = {
  main: { lat1: 29.5, lat2: 45.5, lon0: -96, lat0: 37.5, k: 1, dx: 0, dy: 0 },
  '02': { lat1: 55, lat2: 65, lon0: -154, lat0: 58.5, k: 0.35, dx: -1750, dy: 1150 },
  '15': { lat1: 8, lat2: 18, lon0: -157.5, lat0: 20.5, k: 1, dx: -950, dy: 1350 },
  '72': { lat1: 17.5, lat2: 18.5, lon0: -66.4, lat0: 18.2, k: 1, dx: 1650, dy: 1500 },
  '78': { lat1: 17.5, lat2: 18.5, lon0: -66.4, lat0: 18.2, k: 1, dx: 1650, dy: 1500 },
  '66': { lat1: 13, lat2: 14, lon0: 144.8, lat0: 13.45, k: 2, dx: -2150, dy: 400 },
  '69': { lat1: 14, lat2: 18, lon0: 145.7, lat0: 16, k: 0.6, dx: -2150, dy: 650 },
  '60': { lat1: -14.5, lat2: -14, lon0: -170.3, lat0: -14.25, k: 1.2, dx: -2210, dy: 850 },
};
const cache = new Map();
function consts(f) {
  let c = cache.get(f);
  if (!c) { const s1 = Math.sin(f.lat1 * D), s2 = Math.sin(f.lat2 * D), n = (s1 + s2) / 2, C = Math.cos(f.lat1 * D) ** 2 + 2 * n * s1; cache.set(f, (c = { n, C, r0: Math.sqrt(C - 2 * n * Math.sin(f.lat0 * D)) / n })); }
  return c;
}
export const frameOf = (fips) => FRAMES[fips] ?? FRAMES.main;
/** (hosszúság, szélesség) → vászon-km a tagállam keretében */
export function project(fips, lon, lat) {
  const f = frameOf(fips), { n, C, r0 } = consts(f);
  let dl = lon - f.lon0; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
  const r = Math.sqrt(C - 2 * n * Math.sin(lat * D)) / n, t = n * dl * D;
  return [R * r * Math.sin(t) * f.k + f.dx, -R * (r0 - r * Math.cos(t)) * f.k + f.dy];
}
// A kimeneti rács: egész rácsegység = Q km; a rács kezdőpontja (X0, Y0) a vászon bal felső sarka előtt van, így minden koordináta nemnegatív.
export const Q = 0.05, X0 = -2520, Y0 = -1570;
export const toGrid = (x, y) => [Math.round((x - X0) / Q), Math.round((y - Y0) / Q)];
// Keretenkénti vágás (fok): a kerettől távol eső szigetek kimaradnak, különben más keretre vagy a vászon szélén túlra esnének.
//  15: az Északnyugati Hawaii-szigetek, továbbá Niihau, Lehua és Kaula: a közös (a places.json-nal egyező) Hawaii- és Alaszka-keretben
//      Niihau pontosan az alaszkai „nyél” déli csücskére (Hyder–Fox-fok) esne; Niihau 84 lakosa a lapjának Kauai szigeti részén jelenik meg;
//  69: a Pagantól északra fekvő lakatlan szigetek (Agrihan, Asuncion, Maug, Farallon de Pajaros); 60: Swains-sziget és Rose-atoll.
export const KEEP = {
  '15': 'this.centroidX > -159.9',
  '69': 'this.centroidY < 18.5',
  '60': 'this.centroidY < -13.5 && this.centroidX < -168.9',
};
// A betétek keretei a felületnek (vászon-km sokszögek, a tényleges alakzatok befoglalói 8–15 km ráhagyással; az építő ellenőrzi őket).
// Alaszkáé lépcsős: a bal felső sarkában áll a három csendes-óceáni terület oszlopa; a lépcső a Szent Máté-szigetet és a Pribilof-szigeteket
// tartja a kereten belül. (Az építő az egyszerűsítés előtti mozaik minden pontjára is ellenőrzi a kereteket.)
export const INSETS = [
  { id: 'AK', fips: ['02'], poly: [[-2080, 640], [-1215, 640], [-1215, 1345], [-2515, 1345], [-2515, 1160], [-2125, 1160], [-2125, 1000], [-2080, 1000]] },
  { id: 'HI', fips: ['15'], poly: [[-1203, 1146], [-655, 1146], [-655, 1537], [-1203, 1537]] },
  { id: 'PR', fips: ['72', '78'], poly: [[1478, 1455], [1852, 1455], [1852, 1566], [1478, 1566]] },
  { id: 'GU', fips: ['66'], poly: [[-2200, 345], [-2105, 345], [-2105, 458], [-2200, 458]] },
  { id: 'MP', fips: ['69'], poly: [[-2200, 470], [-2105, 470], [-2105, 786], [-2200, 786]] },
  { id: 'AS', fips: ['60'], poly: [[-2292, 826], [-2086, 826], [-2086, 878], [-2292, 878]] },
];
