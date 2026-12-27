// Sematikus választókerületi beosztás: a hivatalos poligonok letöltéséig a körzetszékhelyek szerinti
// legközelebbi-pont felosztás a vármegye határán belül. A kimenet `status: "schematic"` jelzést kap.
import fs from 'node:fs';
const world = JSON.parse(fs.readFileSync('data/geo/world.json', 'utf8'));
const cities = JSON.parse(fs.readFileSync('data/geo/cities.json', 'utf8')).rows.filter((r) => r[0] === 'HUN');
const buf = Buffer.from(world.arcs, 'base64'); let o = 0;
const vi = () => { let z = 0, m = 1, b; do { b = buf[o++]; z += (b & 127) * m; m *= 128; } while (b & 128); return z % 2 ? -(z + 1) / 2 : z / 2; };
const arcs = []; const n = vi(); const { scale: [sx, sy], translate: [tx, ty] } = world.transform;
for (let i = 0; i < n; i++) { const l = vi(); let x = 0, y = 0; const a = []; for (let j = 0; j < l; j++) { x += vi(); y += vi(); a.push([x * sx + tx, y * sy + ty]); } arcs.push(a); }
const ring = (ids) => { const r = []; for (const i of ids) { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; r.push(...(r.length ? a.slice(1) : a)); } return r; };
// [vármegye kód, név, [székhely, lon, lat] …] – a körzetszámok a 2024. évi LXXIX. törvény szerint, a pontos határ nem.
const L = {
  BU: ['Budapest', ['V. kerület', 19.05, 47.5], ['XI. kerület', 19.02, 47.462], ['XII. kerület', 18.98, 47.51], ['III. kerület', 19.02, 47.565], ['IV. kerület', 19.1, 47.59], ['XIII. kerület', 19.075, 47.54], ['VII. kerület', 19.075, 47.503], ['VIII. kerület', 19.085, 47.485], ['XIV. kerület', 19.115, 47.515], ['X. kerület', 19.16, 47.488], ['XV. kerület', 19.145, 47.565], ['XVI. kerület', 19.2, 47.525], ['XVII. kerület', 19.27, 47.475], ['XVIII. kerület', 19.2, 47.43], ['XX. kerület', 19.115, 47.44], ['XXIII. kerület', 19.09, 47.39]],
  BK: ['Bács-Kiskun', ['Kecskemét', 19.75, 46.95], ['Kecskemét', 19.55, 46.85], ['Kalocsa', 18.98, 46.53], ['Kiskunfélegyháza', 19.85, 46.71], ['Kiskunhalas', 19.48, 46.43], ['Baja', 18.96, 46.18]],
  BA: ['Baranya', ['Pécs', 18.25, 46.12], ['Pécs', 18.2, 46.0], ['Mohács', 18.6, 45.98], ['Szigetvár', 17.8, 46.05]],
  BE: ['Békés', ['Békéscsaba', 21.09, 46.68], ['Békés', 21.1, 46.95], ['Gyula', 21.28, 46.65], ['Orosháza', 20.67, 46.57]],
  BZ: ['Borsod-Abaúj-Zemplén', ['Miskolc', 20.78, 48.13], ['Miskolc', 20.72, 48.03], ['Ózd', 20.3, 48.22], ['Kazincbarcika', 20.62, 48.28], ['Sátoraljaújhely', 21.55, 48.35], ['Tiszaújváros', 21.05, 47.98], ['Mezőkövesd', 20.55, 47.85]],
  CS: ['Csongrád-Csanád', ['Szeged', 20.18, 46.27], ['Szeged', 20.02, 46.3], ['Szentes', 20.22, 46.65], ['Hódmezővásárhely', 20.4, 46.42]],
  FE: ['Fejér', ['Székesfehérvár', 18.41, 47.2], ['Mór', 18.25, 47.33], ['Bicske', 18.63, 47.45], ['Dunaújváros', 18.9, 46.98], ['Sárbogárd', 18.55, 46.9]],
  GS: ['Győr-Moson-Sopron', ['Győr', 17.65, 47.7], ['Győr', 17.75, 47.6], ['Csorna', 17.25, 47.6], ['Sopron', 16.65, 47.65], ['Mosonmagyaróvár', 17.28, 47.87]],
  HB: ['Hajdú-Bihar', ['Debrecen', 21.63, 47.55], ['Debrecen', 21.75, 47.5], ['Debrecen', 21.6, 47.47], ['Berettyóújfalu', 21.55, 47.2], ['Hajdúszoboszló', 21.3, 47.42], ['Hajdúböszörmény', 21.45, 47.72]],
  HE: ['Heves', ['Eger', 20.38, 47.93], ['Gyöngyös', 19.95, 47.78], ['Hatvan', 19.75, 47.65]],
  JN: ['Jász-Nagykun-Szolnok', ['Szolnok', 20.18, 47.17], ['Jászberény', 19.95, 47.5], ['Karcag', 20.85, 47.35], ['Törökszentmiklós', 20.42, 47.0]],
  KE: ['Komárom-Esztergom', ['Tatabánya', 18.42, 47.55], ['Esztergom', 18.68, 47.75], ['Komárom', 18.12, 47.7]],
  NO: ['Nógrád', ['Salgótarján', 19.75, 48.08], ['Balassagyarmat', 19.3, 48.0]],
  PE: ['Pest', ['Érd', 18.92, 47.37], ['Budakeszi', 18.87, 47.52], ['Szentendre', 19.0, 47.68], ['Vác', 19.15, 47.8], ['Dunakeszi', 19.17, 47.63], ['Gödöllő', 19.36, 47.6], ['Gyál', 19.23, 47.37], ['Szigetszentmiklós', 19.04, 47.32], ['Nagykáta', 19.72, 47.42], ['Monor', 19.45, 47.34], ['Vecsés', 19.32, 47.42], ['Dabas', 19.3, 47.17], ['Ráckeve', 19.0, 47.16], ['Cegléd', 19.78, 47.18]],
  SO: ['Somogy', ['Kaposvár', 17.8, 46.37], ['Barcs', 17.5, 46.05], ['Marcali', 17.4, 46.55], ['Siófok', 18.0, 46.85]],
  SZ: ['Szabolcs-Szatmár-Bereg', ['Nyíregyháza', 21.72, 47.97], ['Nyíregyháza', 21.6, 48.05], ['Kisvárda', 22.05, 48.22], ['Vásárosnamény', 22.4, 48.12], ['Mátészalka', 22.45, 47.92], ['Nyírbátor', 22.05, 47.8]],
  TO: ['Tolna', ['Szekszárd', 18.7, 46.35], ['Dombóvár', 18.2, 46.45], ['Paks', 18.75, 46.65]],
  VA: ['Vas', ['Szombathely', 16.63, 47.25], ['Sárvár', 16.95, 47.25], ['Körmend', 16.55, 47.0]],
  VE: ['Veszprém', ['Veszprém', 17.95, 47.13], ['Balatonfüred', 17.85, 46.98], ['Tapolca', 17.45, 46.95], ['Pápa', 17.48, 47.33]],
  ZA: ['Zala', ['Zalaegerszeg', 16.83, 46.85], ['Keszthely', 17.2, 46.8], ['Nagykanizsa', 16.95, 46.48]],
};
const clip = (poly, a, b, c) => { const out = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; const dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c; if (dp <= 0) out.push(p); if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return out; };
const K = 0.68; // hosszúsági torzítás
const rows = [];
for (const [code, [name, ...seats]] of Object.entries(L)) {
  const reg = world.regions.find((r) => r.id === 'HU-' + code);
  const outer = reg.a.map((p) => ring(p[0])).sort((a, b) => b.length - a.length)[0].slice(0, -1);
  seats.forEach((s, i) => {
    let poly = outer;
    seats.forEach((t, j) => { if (i === j) return; const ax = 2 * (t[1] - s[1]) * K * K, by = 2 * (t[2] - s[2]); const c = (t[1] ** 2 - s[1] ** 2) * K * K + t[2] ** 2 - s[2] ** 2; poly = clip(poly, ax, by, c); });
    rows.push({ id: `${code}${String(i + 1).padStart(2, '0')}`, region: 'HU-' + code, no: i + 1, name: `${name} ${i + 1}.`, seat: s[0], lon: s[1], lat: s[2], electors: null, geo: [poly.map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)])] });
  });
}
fs.writeFileSync('data/hu/oevk.json', JSON.stringify({ status: 'schematic', source: 'A körzetek száma és számozása: 2011. évi CCIII. tv. 2. melléklet (a 2024. évi LXXIX. tv. szerinti létszámokkal). A határvonal sematikus, a székhelyek szerinti felosztás.', validFrom: '2026-01-01', results: null, rows }));
console.log(rows.length, 'körzet', Math.round(fs.statSync('data/hu/oevk.json').size / 1024), 'KB');
