/**
 * Kivonat a GPS 2.0 V-Dem-adatcsomagjából a zenei intézmények országaira: állami intézmények autonómiája, civil társadalom,
 * sajtószabadság, polgári szabadságjogok (0…1). Ebből lesz az 1990 utáni kezdőpontok kiinduló autonómia- és szabadságértéke.
 *   node tools/data/vdem-mini.mjs
 * Forrás: political-simulator/data/world/vdem.json (V-Dem v16, CC BY-SA 4.0). Hálózat nem kell hozzá.
 */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), src = JSON.parse(fs.readFileSync(path.join(root, '..', 'political-simulator', 'data', 'world', 'vdem.json'), 'utf8'));
const ISO = ['HUN', 'AUT', 'DEU', 'GBR', 'USA', 'FRA', 'RUS', 'FIN', 'POL', 'CZE', 'JPN', 'ITA', 'ESP', 'KOR', 'CHN', 'CHE', 'NLD', 'BEL', 'SWE', 'NOR', 'DNK', 'ROU', 'SVK', 'UKR', 'CAN', 'AUS'], vars = ['auton', 'civil', 'press', 'rights'];
const rows = {}; for (const k of ISO) { const r = src.rows[k]; if (!r) continue; const n = r.press.length; rows[k] = Array.from({ length: n }, (_, i) => vars.map((v) => (r[v]?.[i] ?? 50) / 100)); }
const out = { source: src.source, url: src.url, cite: src.cite, license: src.license, retrieved: src.retrieved, note: 'Kivonat a GPS 2.0 adatcsomagjából: országonként évenként [intézményi autonómia, civil társadalom, sajtószabadság, polgári szabadságjogok], 0…1.', y0: src.y0, y1: src.y1, vars, rows };
fs.writeFileSync(path.join(root, 'data', 'ctx', 'vdem-mini.json'), JSON.stringify(out).replace(/\],\[/g, '],[').replace(/"rows":\{/, '"rows":{\n').replace(/\]\],"/g, ']],\n"') + '\n');
console.log(Object.keys(rows).length, 'ország,', fs.statSync(path.join(root, 'data', 'ctx', 'vdem-mini.json')).size, 'bájt');
