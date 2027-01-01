// Országadatok: CIA World Factbook (factbook.json tükör, közkincs) → data/world/countries.json
// Minden mutató mellett ott van az évszáma; a hiányzó értéket null jelzi, sosem találunk ki adatot.
// A kivonat ismert hibáinak forrásolt javításai külön állnak (data/world/corrections.json), a program a betöltéskor alkalmazza őket: ezt a fájlt újra lehet futtatni, a javítások nem vesznek el.
// Használat: node tools/data/countries.mjs <factbook.json klón> <meta.json a geo lépésből>
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.argv[2] ?? '/home/user/factbook/factbook.json';
const meta = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const world = JSON.parse(fs.readFileSync('data/geo/world.json', 'utf8'));
const inGeo = new Set(world.regions.map((r) => r.c));
const commit = execSync(`git -C ${root} log -1 --format=%H,%cs`).toString().trim().split(',');

const ENT = { amp: '&', nbsp: ' ', eacute: 'é', egrave: 'è', aacute: 'á', oacute: 'ó', iacute: 'í', uacute: 'ú', ouml: 'ö', uuml: 'ü', auml: 'ä', ccedil: 'ç', ntilde: 'ñ', atilde: 'ã', ocirc: 'ô', ecirc: 'ê', acirc: 'â', agrave: 'à', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', quot: '"', apos: "'" };
const strip = (t) => (t ?? '').replace(/<br\s*\/?>/g, '; ').replace(/<[^>]+>/g, '').replace(/&([a-zA-Z]+);/g, (a, e) => ENT[e] ?? a).replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(+c)).replace(/\s+/g, ' ').trim();
const num = (t) => { const m = strip(t).replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };
const year = (t) => { const m = strip(t).match(/\((?:[^)]*?)((?:19|20)\d\d)/); return m ? +m[1] : null; };
const money = (t) => { const s = strip(t); const n = num(s); if (n == null) return null; return s.includes('trillion') ? n * 1000 : s.includes('billion') ? n : s.includes('million') ? n / 1000 : n / 1e9; };
/** idősoros mező: { 'X 2024': {text}, 'X 2023': ... } vagy { text } → [[év, érték], ...] */
const series = (o, f = num) => { if (!o) return []; if (o.text) { const v = f(o.text); return v == null ? [] : [[year(o.text), v]]; } return Object.entries(o).filter(([k, v]) => k !== 'note' && v?.text).map(([k, v]) => [year(v.text) ?? +(k.match(/\d{4}/)?.[0] ?? 0), f(v.text)]).filter((x) => x[1] != null); };
const first = (o, f) => series(o, f)[0] ?? null;
const pctOf = (t) => { const m = strip(t).match(/-?\d+(\.\d+)?(?=\s*%)/); return m ? +m[0] : null; };

const byFips = new Map(Object.entries(meta).map(([k, m]) => [m.fips, k]));
const FIPS_FIX = { gz: 'PSX', we: 'PSX', kv: 'KOS', od: 'SDS', tw: 'TWN', no: 'NOR', is: 'ISR' };
const SKIP = new Set(['sv', 'io', 'jn', 'bv']);
const NOT_SOV = new Set(['SAH', 'FLK', 'IOT', 'ALD', 'GRL', 'HKG', 'MAC', 'ABW', 'CUW', 'SXM', 'IMN', 'JEY', 'GGY']);

function chamber(o) {
  if (!o) return null;
  const parties = [];
  const raw = strip(o['parties elected and seats per party']?.text);
  for (const part of raw.split(/;\s*/)) {
    const m = part.match(/^(.*)\((\d+)\)\s*$/);
    if (!m) continue;
    const abbr = m[1].match(/\(([^()]{1,18})\)\s*$/);
    const name = m[1].replace(/\(([^()]{1,18})\)\s*$/, '').trim();
    parties.push([name, abbr ? abbr[1] : '', +m[2]]);
  }
  const s = o['number of seats']?.text;
  return { name: strip(o['chamber name']?.text), seats: num(s), how: strip(s).replace(/^[\d,]+\s*/, ''), sys: strip(o['electoral system']?.text), term: num(o['term in office']?.text), last: strip(o['most recent election date']?.text), next: strip(o['expected date of next election']?.text), parties };
}

function systemOf(t) {
  const s = t.toLowerCase();
  if (/communist|socialist republic|one-party|single-party/.test(s) && !/democratic socialist/.test(s)) return 'oneparty';
  if (/theocra/.test(s)) return /elected|republic/.test(s) ? 'theocratic' : 'absolute';
  if (/federation of monarchies/.test(s)) return 'absolute';
  if (/absolute|traditional monarchy|sultanate/.test(s) && !/constitutional/.test(s)) return 'absolute';
  if (/junta|military|transition|provisional|in transition|former/.test(s) && !/republic.*democra/.test(s)) return 'transitional';
  if (/semi-?presidential/.test(s)) return 'semipresidential';
  if (/monarchy|commonwealth realm|principality|grand duchy|emirate/.test(s)) return 'monarchy';
  if (/parliamentary/.test(s)) return 'parliamentary';
  if (/presidential|federal republic|constitutional federal/.test(s)) return 'presidential';
  if (/directorial/.test(s)) return 'directorial';
  if (/republic|democracy/.test(s)) return 'parliamentary';
  return 'parliamentary';
}

const ORGS = ['UN', 'EU', 'EMU', 'NATO', 'AU', 'ASEAN', 'BRICS', 'G-20', 'G-7', 'OECD', 'Mercosur', 'CIS', 'EAEU', 'SCO', 'AL', 'GCC', 'OPEC', 'ECOWAS', 'CARICOM', 'C', 'WTO', 'CE', 'Schengen Convention', 'CSTO', 'USMCA', 'V4', 'Quad', 'SAARC', 'PIF'];

const rows = [];
const regionsDirs = fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory() && !['meta', 'world', 'oceans', 'antarctica', '.git'].includes(d));
for (const dir of regionsDirs) for (const file of fs.readdirSync(path.join(root, dir))) {
  if (!file.endsWith('.json')) continue;
  const code = file.slice(0, 2);
  if (SKIP.has(code)) continue;
  const id = FIPS_FIX[code] ?? byFips.get(code.toUpperCase());
  if (!id || !inGeo.has(id)) continue;
  const m = meta[id];
  const d = JSON.parse(fs.readFileSync(path.join(root, dir, file), 'utf8'));
  const g = d.Government ?? {}, e = d.Economy ?? {}, p = d['People and Society'] ?? {}, en = d.Energy ?? {}, mil = d['Military and Security'] ?? {}, geo = d.Geography ?? {};
  const govType = strip(g['Government type']?.text);
  const age = p['Age structure'] ?? {};
  const gen = {};
  for (const [k, v] of Object.entries(en['Electricity generation sources'] ?? {})) if (v?.text) gen[k.split(' ')[0]] = pctOf(v.text);
  const lower = chamber(g['Legislative branch - lower chamber']) ?? (g['Legislative branch']?.['number of seats'] ? chamber(g['Legislative branch']) : null);
  const upper = chamber(g['Legislative branch - upper chamber']);
  const pop = first(p.Population?.total ?? p.Population);
  const cap = strip(g.Capital?.['geographic coordinates']?.text).match(/(\d+) (\d+) ([NS]), (\d+) (\d+) ([EW])/);
  const milKey = Object.keys(mil).find((k) => /^Military expenditures/i.test(k));
  const partners = strip(e['Exports - partners']?.text).split(',').map((x) => x.trim().match(/^([A-Za-z .'-]+?)\s+(\d+(?:\.\d+)?)%/)).filter(Boolean).map((x) => [x[1], +x[2]]);
  const orgText = ' ' + strip(g['International organization participation']?.text).replace(/\([^)]*\)/g, (s) => (/observer|candidate|suspended|partner|applicant/.test(s) ? '#NO' : '')) + ',';
  const orgs = ORGS.filter((o) => new RegExp(`[ ,]${o.replace(/[-]/g, '\\-')}(?=\\s*,|;)`).test(orgText));
  if (/[ ,]AL,/.test(orgText) || /\bLAS\b/.test(orgText)) orgs.push('AL');
  rows.push({
    id, iso2: m?.iso2 ?? null, hu: m?.hu ?? m?.en, en: m?.en, cont: m?.cont, sub: m?.sub, lon: m?.lx, lat: m?.ly, rank: m?.rank ?? 7,
    sov: /Sovereign|Country|Indeterminate|Disputed/.test(m?.type ?? '') && !NOT_SOV.has(id) ? 1 : 0, sovOf: m?.sovName, type: m?.type,
    cap: [strip(g.Capital?.name?.text).replace(/;.*|\(.*/g, '').trim(), cap ? +((+cap[4] + +cap[5] / 60) * (cap[6] === 'W' ? -1 : 1)).toFixed(2) : null, cap ? +((+cap[1] + +cap[2] / 60) * (cap[3] === 'S' ? -1 : 1)).toFixed(2) : null],
    gov: govType, sys: systemOf(govType), federal: /federa/i.test(govType) ? 1 : 0, area: num(geo.Area?.['total ']?.text ?? geo.Area?.total?.text),
    pop, age: [pctOf(age['0-14 years']?.text), pctOf(age['15-64 years']?.text), pctOf(age['65 years and over']?.text)],
    birth: first(p['Birth rate']), death: first(p['Death rate']), migr: first(p['Net migration rate']), tfr: first(p['Total fertility rate']), life: first(p['Life expectancy at birth']?.['total population']), urban: pctOf(p.Urbanization?.['urban population']?.text), medAge: first(p['Median age']?.total),
    eduX: first({ x: p['Education expenditure']?.['Education expenditure (% GDP)'] }), healthX: first({ x: p['Health expenditure']?.['Health expenditure (as % of GDP)'] }),
    gdp: first(e['GDP (official exchange rate)'], money), ppp: first(e['Real GDP (purchasing power parity)'], money), pppPc: first(e['Real GDP per capita']),
    growth: series(e['Real GDP growth rate']), infl: series(e['Inflation rate (consumer prices)']), unemp: series(e['Unemployment rate']), debt: series(e['Public debt']),
    rev: first({ x: e.Budget?.revenues }, money), exp: first({ x: e.Budget?.expenditures }, money), tax: first(e['Taxes and other revenues']), ca: first(e['Current account balance'], money),
    expo: first(e.Exports, money), impo: first(e.Imports, money), partners, gini: first(e['Gini Index coefficient - distribution of family income']),
    sectors: ['agriculture', 'industry', 'services'].map((k) => pctOf(e['GDP - composition, by sector of origin']?.[k]?.text)),
    mil: milKey ? first(mil[milKey]) : null, gen, lower, upper, legis: strip(g['Legislative branch']?.['legislative structure']?.text), orgs: [...new Set(orgs)],
  });
}
rows.sort((a, b) => (a.id < b.id ? -1 : 1));
const uniq = rows.filter((r, i) => rows.findIndex((q) => q.id === r.id) === i);
fs.writeFileSync('data/world/countries.json', JSON.stringify({ source: 'CIA World Factbook, factbook.json tükör (közkincs)', url: 'https://github.com/factbook/factbook.json', commit: commit[0], retrieved: commit[1], rows: uniq }));
const have = new Set(uniq.map((r) => r.id));
console.log('országok', uniq.length, 'szuverén', uniq.filter((r) => r.sov).length, 'KB', Math.round(fs.statSync('data/world/countries.json').size / 1024));
console.log('nincs factbook:', [...inGeo].filter((c) => !have.has(c)).join(' '));
const cnt = {}; for (const r of uniq) if (r.sov) (cnt[r.sys] ??= []).push(r.id); for (const k in cnt) console.log(k, cnt[k].length, cnt[k].join(' '));
for (const k of ['gdp', 'growth', 'infl', 'unemp', 'debt', 'rev', 'lower', 'pop', 'birth', 'tfr', 'life']) console.log('hiányzik', k, uniq.filter((r) => r.sov && (r[k] == null || r[k].length === 0)).map((r) => r.id).join(' '));
