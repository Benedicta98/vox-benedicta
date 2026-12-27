/**
 * Adatcsomag készítése nyílt forrásból (World Bank Open Data), majd ellenőrzése a játék saját szabályaival.
 *   node tools/update-data.mjs [kimenet.json]
 * A kész fájl a játékban az Adatok oldalon illeszthető be. Telepítés előtt minden eltérés látható,
 * a csomag visszavonható, és a már elindított játszmákat nem módosítja.
 */
import { writeFileSync } from 'node:fs';
import { diff, fetchWorldBank, validate } from '../src/data/packages.ts';

const out = process.argv[2] ?? 'adatcsomag.json';
try {
  const pack = await fetchWorldBank((i, n, what) => { if (what) console.log(`${i + 1}/${n} ${what}`); });
  const { ok, errors } = validate(pack);
  for (const e of errors.slice(0, 20)) console.warn('kihagyva:', e);
  if (!ok) throw new Error('a lekért adat nem felel meg az ellenőrzésnek');
  const d = diff(ok);
  writeFileSync(out, JSON.stringify(ok));
  console.log(`${out}: ${ok.patches.length} érték, ebből ${d.length} tér el a beépítettől.`);
  for (const x of d.slice(0, 12)) console.log(`  ${x.label}: ${x.from} → ${x.to}`);
} catch (e) {
  console.error(`Nem készült adatcsomag: ${e.message}${e.cause ? ` (${e.cause.code ?? e.cause.message})` : ''}`);
  process.exitCode = 1;
}
