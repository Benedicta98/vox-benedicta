// Dump the pack's state spine, county list and overlapping population figures (read-only import of the facade).
// usage: node --experimental-strip-types dump_pack.mjs <appDir> <out.json>
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [app, out] = process.argv.slice(2);
const D = await import(pathToFileURL(app + '/src/usa/data.ts').href);
const n = a => Array.from(a, x => Number.isFinite(x) ? x : null);
writeFileSync(out, JSON.stringify({
  st: D.stAll().map((s, i) => ({ i, usps: s.usps, fips: s.fips, en: s.en })),
  cty: D.unitGeoids('cty'), ctySt: n(D.unitStates('cty')), ctyName: D.countyShortNames(),
  stEst: Object.fromEntries(D.stateEstimateYears().map(y => [y, n(D.stateEstimate(y))])),
  stBase2020: n(D.stateBase2020()), stPop2020: n(D.pop2020('st')), ctyPop2020: n(D.pop2020('cty')), ctyPop2025: n(D.countyPop2025()),
  appPop: Object.fromEntries(D.apportionmentPopYears().map(y => [y, D.apportionmentPop(y)])),
}));
