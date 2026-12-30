// economy.json építője: tagállami gazdasági idősorok (BEA), ágazati szerkezet, tagállami és helyi közpénzügyek (Census),
// adónemek és adókulcsok, a szövetségi költségvetés története (OMB) és az országos népesség-előreszámítás rátái (Census 2023).
// Minden tagállami tábla a közös gerinc (stage/spine.json) 56 soros sorrendjében áll; ahol egy területre nincs dokumentált adat
// (Puerto Rico és a szigetterületek a BEA- és a Census-pénzügyi táblákban, a főváros a tagállami kormányzati táblákban), ott −1 áll.
// Becsült érték nincs a fájlban: az arányok és az egy főre jutó értékek dokumentált számok hányadosai.
// Futtatás: node tools/data/us/build-economy.mjs   (bemenet: $US_STAGE és $US_RAW, lásd README-places.md)
import fs from 'node:fs';
import path from 'node:path';
import { STAGE, RAW, encInts, csv, spine, write, must } from './codec.mjs';

const MAX = 130000;
const ST = spine().st, NST = ST.length;
const iF = new Map(ST.map((s, i) => [s.fips, i])), iU = new Map(ST.map((s, i) => [s.usps, i]));
must(NST === 56 && ST[8].usps === 'DC' && ST[54].usps === 'PR', 'a gerinc 56 tagállami sora (DC a 8., PR az 54. helyen)');
const E = (f) => path.join(STAGE, 'economy', f), G = (f) => path.join(STAGE, 'census-governments', f);
/** Kötelezően számként értelmezhető mező. */
const num = (v, what) => { must(v !== '' && v !== undefined && Number.isFinite(+v), 'nem szám (' + what + '): ' + v); return +v; };
const R = Math.round;
/** Az 50 tagállam és a főváros sorszámai (ezekre van BEA-adat). */
const BEA51 = ST.map((s, i) => i).filter((i) => +ST[i].fips <= 56);
must(BEA51.length === 51, '51 BEA-terület');
const st5 = (fips5) => { must(/^\d\d000$/.test(fips5), 'váratlan BEA-területkód: ' + fips5); const i = iF.get(fips5.slice(0, 2)); must(i !== undefined, 'ismeretlen terület: ' + fips5); return i; };

// =====================================================================================================================
// 1. Tagállami éves sorok 1998–2025 (BEA SAGDP1, SAINC1, SAINC4; Census STC)
// =====================================================================================================================
const Y0 = 1998, Y1 = 2025, NY = Y1 - Y0 + 1;
const grid = (n = NST * NY) => new Array(n).fill(-1);
const ser = { gdp: grid(), rgdp: grid(), pci: grid(), pop: grid(), jobs: grid(), tax: grid() };
const usSer = { gdp: grid(NY), rgdp: grid(NY), pci: grid(NY), pop: grid(NY), jobs: grid(NY), tax: grid(NY) };
for (const r of csv(E('state_gdp_annual.csv'))) {
  const y = +r.year; if (r.basis !== 'NAICS' || y < Y0 || y > Y1) continue;
  must(r.real_base_year === '2017', 'a reál GDP bázisa 2017');
  const a = R(num(r.gdp_cur_musd, 'gdp')), b = R(num(r.gdp_real_musd, 'rgdp'));
  if (r.fips === '00000') { usSer.gdp[y - Y0] = a; usSer.rgdp[y - Y0] = b; } else { const i = st5(r.fips); ser.gdp[i * NY + y - Y0] = a; ser.rgdp[i * NY + y - Y0] = b; }
}
for (const r of csv(E('state_income_annual.csv'))) {
  const y = +r.year; if (y < Y0 || y > Y1) continue;
  const v = { pci: num(r.pc_income_usd, 'pci'), pop: num(r.population, 'pop'), jobs: num(r.employment_jobs, 'jobs') };
  must(Number.isInteger(v.pci) && Number.isInteger(v.pop) && Number.isInteger(v.jobs), 'egész értékek a jövedelemtáblában');
  if (r.fips === '00000') for (const k in v) usSer[k][y - Y0] = v[k]; else { const i = st5(r.fips); for (const k in v) ser[k][i * NY + y - Y0] = v[k]; }
}
// tagállami adóbevétel (STC, pénzügyi év, ezer USD → millió USD); DC csak a 2025-ös nyers táblában szerepel
const stcRows = csv(G('stc_historical.csv'));
const kNum = (v) => (v === 'X' || v === '' ? 0 : num(v, 'stc'));
const stcBy = new Map();
for (const r of stcRows) { const y = +r.year; if (y >= Y0 && y <= Y1) stcBy.set(r.state + y, r); }
for (let y = Y0; y <= Y1; y++) {
  const u = stcBy.get('US' + y); must(u, 'STC országos sor: ' + y); let sum = 0, n = 0;
  for (const s of ST) { const r = stcBy.get(s.usps + y); if (!r) continue; n++; sum += kNum(r.C105); ser.tax[iU.get(s.usps) * NY + y - Y0] = R(kNum(r.C105) / 1000); }
  must(n === 50 && sum === kNum(u.C105), `STC ${y}: az 50 tagállam összege megegyezik az országos sorral`);
  usSer.tax[y - Y0] = R(kNum(u.C105) / 1000);
}
// A 2025-ös nyers tábla (FY2025-Flat-File.txt) tételsorai: ebből jön a főváros (a történeti adatbázisban nincs benne)
const flat = fs.readFileSync(path.join(RAW, 'census-governments/stc/FY2025-Flat-File.txt'), 'latin1').trim().split(/\r?\n/).map((l) => l.split(','));
must(flat[0][0] === 'ITEM' && flat[0].length === 53, 'az STC 2025-ös nyers tábla 52 területi oszlopa');
const flatCol = (usps) => { const j = flat[0].indexOf(usps); must(j > 0, 'nincs ilyen oszlop az STC nyers táblában: ' + usps); return Object.fromEntries(flat.slice(1).map((r) => [r[0], r[j]])); };
{ // a nyers tábla és a kiemelt (stage) tábla egyezése Kalifornián és az országos soron
  const ca = flatCol('CA'), us = flatCol('US'), s = stcBy.get('CA2025'), u = stcBy.get('US2025');
  for (const k of ['T01', 'T09', 'T13', 'T40', 'T41', 'T53']) must(ca[k] === s[k] && us[k] === u[k], 'STC nyers és kiemelt tábla eltér: ' + k);
}
const dcFlat = flatCol('DC');
const dcTot = Object.values(dcFlat).reduce((a, v) => a + kNum(v), 0);
ser.tax[iU.get('DC') * NY + 2025 - Y0] = R(dcTot / 1000);

// ellenőrzések: teljesség, országos összegek
for (const k of Object.keys(ser)) for (let i = 0; i < NST; i++) for (let t = 0; t < NY; t++) {
  const v = ser[k][i * NY + t], has = BEA51.includes(i) && (k !== 'tax' || ST[i].usps !== 'DC' || t === NY - 1);
  must(has ? v > 0 : v === -1, `${k} ${ST[i].usps} ${Y0 + t}: ${has ? 'hiányzó érték' : 'váratlan érték'}`);
}
let gdpGap = 0;
for (let t = 0; t < NY; t++) {
  const sum = (k) => BEA51.reduce((a, i) => a + ser[k][i * NY + t], 0);
  must(sum('pop') === usSer.pop[t], `népesség ${Y0 + t}: a tagállamok összege megegyezik az országos számmal`);
  must(sum('jobs') === usSer.jobs[t], `foglalkoztatás ${Y0 + t}: a tagállamok összege megegyezik az országos számmal`);
  const d = (usSer.gdp[t] - sum('gdp')) / usSer.gdp[t]; gdpGap = Math.max(gdpGap, Math.abs(d));
  must(d > 0 && d < 0.01, `GDP ${Y0 + t}: a tagállamok összege 1 %-on belül van az országos értéktől (${(d * 100).toFixed(3)} %)`);
  must(Math.abs((usSer.rgdp[t] - sum('rgdp')) / usSer.rgdp[t]) < 0.01, `reál GDP ${Y0 + t}: 1 %-on belül`);
}
const CA = iU.get('CA'), at = (k, i, y) => ser[k][i * NY + y - Y0];
must(at('gdp', CA, 2025) === 4297450 && usSer.gdp[NY - 1] === 30861292 && at('pci', CA, 2025) === 90957 && at('pop', CA, 2025) === 39355309 && at('jobs', CA, 2025) === 25407891, 'Kalifornia 2025-ös BEA-értékei');
must(usSer.tax[NY - 1] === 1535844 && at('tax', CA, 2025) === 275041, 'STC 2025: országos 1 535 844, Kalifornia 275 041 millió USD');

// =====================================================================================================================
// 2. Ágazati szerkezet: a GDP megoszlása (BEA SAGDP2, 1998–2025), a foglalkoztatás megoszlása (BEA CAEMP25N tagállami sorai,
//    2001–2022 – a tábla megszűnt, 2022 az utolsó év) és az ACS 2025 szerinti foglalkoztatási megoszlás
// =====================================================================================================================
const SEC = ['agri', 'mining_energy', 'construction', 'manufacturing', 'trade_transport', 'info_fin_prof', 'edu_health', 'leisure_other', 'government'], NS = SEC.length;
// index: (terület × 9 + ágazat) × évek + év
const gsh = grid(NST * NS * NY), gshUS = grid(NS * NY); let gWorst = 0;
for (const r of csv(E('state_gdp_industry_naics.csv'))) {
  const y = +r.year; if (y < Y0 || y > Y1) continue;
  const tot = num(r.total_musd, 'gdp total'), v = SEC.map((k) => num(r['g_' + k], 'g_' + k));
  must(v.every((x) => x >= 0) && Math.abs(v.reduce((a, b) => a + b, 0) - tot) / tot < 1e-4, `GDP ágazatok összege ≠ összes: ${r.usps} ${y}`);
  const sh = v.map((x) => R(1000 * x / tot)); gWorst = Math.max(gWorst, Math.abs(sh.reduce((a, b) => a + b, 0) - 1000));
  if (r.fips === '00000') sh.forEach((x, k) => { gshUS[k * NY + y - Y0] = x; }); else { const i = st5(r.fips); sh.forEach((x, k) => { gsh[(i * NS + k) * NY + y - Y0] = x; }); }
}
must(gWorst <= 4, 'a GDP-arányok összege kerekítésen belül 100 %');
for (const i of BEA51) for (let j = 0; j < NS * NY; j++) must(gsh[i * NS * NY + j] >= 0, 'hiányzó GDP-ágazati arány: ' + ST[i].usps);
must(gshUS.every((x) => x >= 0), 'hiányzó országos GDP-ágazati arány');

const EY0 = 2001, EY1 = 2022, NE = EY1 - EY0 + 1;
const ELINES = { agri: [70, 100], mining_energy: [200, 300], construction: [400], manufacturing: [500], trade_transport: [600, 700, 800], info_fin_prof: [900, 1000, 1100, 1200, 1300, 1400], edu_health: [1500, 1600], leisure_other: [1700, 1800, 1900], government: [2000] };
/** Egy CSV-sor mezői (idézőjeles mezőkkel). */
function fields(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c; }
  out.push(cur); return out;
}
const empRaw = new Map();   // 'SS000:sor' → 22 mező
{
  const lines = fs.readFileSync(path.join(RAW, 'economy/bea/x_CAEMP25N/CAEMP25N_US_2001_2022.csv'), 'latin1').split(/\r?\n/);
  const h = fields(lines[0]); must(h[0] === 'GeoFIPS' && h[8] === String(EY0) && h[h.length - 1] === String(EY1) && h.length === 8 + NE, 'CAEMP25N fejléc: 2001–2022');
  must(lines.some((l) => l.includes('Last updated: November 16, 2023')), 'CAEMP25N: az utolsó, 2023. november 16-i kiadás');
  for (const l of lines.slice(1)) { const f = fields(l); if (f.length !== 8 + NE) continue; empRaw.set(f[0].trim() + ':' + f[4].trim(), f.slice(8).map((x) => x.trim())); }
}
const esh = grid(NST * NS * NE), eshUS = grid(NS * NE); let eSupp = 0; const eSuppSt = new Set();
for (const [fips5, put] of [['00000', (k, t, x) => { eshUS[k * NE + t] = x; }], ...BEA51.map((i) => [ST[i].fips + '000', (k, t, x) => { esh[(i * NS + k) * NE + t] = x; }])]) {
  const tot = empRaw.get(fips5 + ':10'); must(tot, 'CAEMP25N: hiányzó terület: ' + fips5);
  for (let t = 0; t < NE; t++) {
    const T = num(tot[t], 'jobs total'); let sum = 0, all = true;
    SEC.forEach((k, ki) => {
      const cells = ELINES[k].map((ln) => { const row = empRaw.get(fips5 + ':' + ln); must(row, `CAEMP25N: hiányzó sor ${fips5}:${ln}`); return row[t]; });
      if (cells.every((c) => /^\d+$/.test(c))) { const v = cells.reduce((a, c) => a + +c, 0); sum += v; put(ki, t, R(1000 * v / T)); }
      else { must(cells.every((c) => /^\d+$/.test(c) || c === '(D)'), 'CAEMP25N: váratlan cella: ' + cells.join(' ')); all = false; eSupp++; eSuppSt.add(fips5.slice(0, 2)); }
    });
    if (all) must(Math.abs(sum - T) <= 1, `CAEMP25N: az ágazatok összege ≠ összes foglalkoztatás (${fips5} ${EY0 + t})`);
  }
}
must(eshUS.every((x) => x >= 0), 'az országos foglalkoztatási arányok hiánytalanok');
must(eSupp > 0 && eSupp < 0.02 * 51 * NS * NE, 'a titkosított (D) tagállami cellák aránya 2 % alatt marad');
must(esh[(CA * NS + 8) * NE + 2022 - EY0] === 110, 'Kalifornia 2022: a kormányzati szektor a foglalkoztatás 11,0 %-a (2 779 431 / 25 300 974)');

// ACS 2025 (egyéves): a foglalkoztatott lakosok megoszlása ugyanabban a kilenc csoportban (50 tagállam, DC, Puerto Rico)
const acs = csv(E('acs_state_1y2025.csv')); must(acs.length === 52, 'ACS 2025: 52 terület');
const ash = grid(NST * NS);
for (const r of acs) { const i = iF.get(r.geoid); must(i !== undefined, 'ACS: ismeretlen terület ' + r.geoid); const sh = SEC.map((k) => R(num(r['empshare_' + k], 'empshare') * 10)); must(Math.abs(sh.reduce((a, b) => a + b, 0) - 1000) <= 4, 'ACS-arányok összege: ' + r.name); sh.forEach((x, k) => { ash[i * NS + k] = x; }); }

// =====================================================================================================================
// 3. Friss tagállami helyzetkép (BEA 2025 és 2026. III. negyedév, ACS 2025, SAIPE 2025)
// =====================================================================================================================
const now = {}; const nowUS = {};
const colN = (k) => (now[k] ??= new Array(NST).fill(-1));
const prof = csv(E('state_profile_latest.csv')); must(prof.length === 52, 'BEA-helyzetkép: 52 sor');
const PROF = [   // [kulcs, forrásoszlop, szorzó]
  ['gq', 'gdp_cur_musd_saar_2026Q3', 1], ['rq', 'gdp_real_musd2017_saar_2026Q3', 1], ['rpp', 'rpp_all', 10], ['rph', 'rpp_housing', 10],
  ['mcaid', 'medicaid_musd', 1], ['mcare', 'medicare_musd', 1], ['ss', 'social_security_musd', 1], ['snap', 'snap_musd', 1], ['ui', 'unemployment_insurance_musd', 1],
  ['psl', 'state_local_gov_payroll_musd', 1], ['pst', 'state_gov_payroll_musd', 1],
  ['og', 'oil_gas_share_pct', 100], ['fg', 'federal_gov_share_pct', 100],
];
for (const r of prof) {
  must(r.year === '2025', 'a BEA-helyzetkép éve 2025');
  for (const [k, c, m] of PROF) { if (r[c] === '') continue; const v = R(num(r[c], c) * m); must(v >= 0, `negatív érték: ${c} ${r.usps}`); if (r.usps === 'US') nowUS[k] = v; else colN(k)[iU.get(r.usps)] = v; }
}
// összes transzfer (BEA SAINC35, 2025)
for (const r of csv(E('state_transfers.csv'))) { if (r.year !== '2025') continue; const v = R(num(r.transfers_total_musd, 'transfers')); if (r.fips === '00000') nowUS.tr = v; else colN('tr')[st5(r.fips)] = v; }
// tagállami és helyi nyugdíjalapok (BEA SAINC70, 2025): kötelezettség és eszközök (a fedezetlen rész a kettő különbsége, lehet negatív is)
for (const r of csv(E('state_pensions.csv'))) {
  if (r.year !== '2025') continue; const v = { pbe: R(num(r.benefit_entitlements_musd, 'pension')), pas: R(num(r.plan_assets_musd, 'pension')) };
  must(Math.abs(num(r.benefit_entitlements_musd) - num(r.plan_assets_musd) - num(r.claims_on_employers_musd)) < 0.2, 'nyugdíjalapok: kötelezettség − eszközök = fedezetlen rész');
  if (r.fips === '00000') Object.assign(nowUS, v); else { const i = st5(r.fips); for (const k in v) colN(k)[i] = v[k]; }
}
const ACS = [['mhi', 'median_hh_income_usd', 1], ['une', 'unemp_rate_pct', 10], ['lfp', 'lfpr_pct', 10], ['pov', 'poverty_rate_pct', 10], ['gini', 'gini', 1000], ['mhv', 'median_home_value_usd', 1], ['rent', 'median_gross_rent_usd', 1], ['own', 'homeownership_pct', 10], ['unins', 'uninsured_pct', 10], ['govw', 'gov_worker_pct', 10]];
for (const r of acs) for (const [k, c, m] of ACS) colN(k)[iF.get(r.geoid)] = R(num(r[c], c) * m);
let nSaipe = 0;
for (const r of csv(E('saipe_2025.csv'))) {
  if (r.level === 'county') continue;
  const v = { spov: R(num(r.poverty_all_pct, 'saipe') * 10), spovc: R(num(r.poverty_0_17_pct, 'saipe') * 10), smhi: num(r.median_hh_income_usd, 'saipe'), spovn: num(r.poverty_all, 'saipe') };
  if (r.level === 'nation') Object.assign(nowUS, v); else { nSaipe++; const i = st5(r.fips); for (const k in v) colN(k)[i] = v[k]; }
}
must(nSaipe === 51, 'SAIPE: 51 tagállami sor');
for (const k of Object.keys(now)) for (let i = 0; i < NST; i++) {
  const acsCol = ACS.some((a) => a[0] === k), need = acsCol ? (BEA51.includes(i) || ST[i].usps === 'PR') : BEA51.includes(i) && !(k === 'pst' && now[k][i] === -1);
  must(need ? now[k][i] >= 0 : now[k][i] === -1, `helyzetkép ${k} ${ST[i].usps}`);
}
must(now.pst.filter((x) => x >= 0).length === 47 && ['DE', 'DC', 'SD', 'WY'].every((u) => now.pst[iU.get(u)] === -1), 'a tagállami bértömeg 47 tagállamra ismert (DE, DC, SD, WY: a BEA nem bontja meg)');
must(now.gq[CA] === 4594547 && now.mhi[CA] === 102159 && now.spov[iU.get('AL')] === 148 && nowUS.smhi === 84780 && now.mhi[iU.get('PR')] === 29272, 'helyzetkép: kézzel ellenőrzött értékek');
must(Math.abs(BEA51.reduce((a, i) => a + now.spovn[i], 0) - nowUS.spovn) <= 100, 'SAIPE: a szegénységben élők tagállami összege (39 264 186) kerekítésen belül megegyezik az országos számmal (39 264 183)');

// =====================================================================================================================
// 4. Tagállami és helyi közpénzügyek, 2024-es pénzügyi év (Census, Annual Survey of State and Local Government Finances)
// =====================================================================================================================
const FY = 2024;
const FS = [['rev', 'gen_rev'], ['fed', 'ig_from_federal'], ['own', 'own_source_gen_rev'], ['tax', 'taxes'], ['exp', 'exp_total_ex_instrust'], ['igx', 'ig_exp'], ['dgx', 'direct_gen_exp'],
  ['edu', 'f_education'], ['hed', 'f_higher_ed'], ['k12', 'f_k12'], ['wel', 'f_public_welfare'], ['hos', 'f_hospitals'], ['hea', 'f_health'], ['hwy', 'f_highways'], ['pol', 'f_police'], ['cor', 'f_correction'],
  ['int', 'f_interest_general_debt'], ['debt', 'debt_outstanding'], ['ret', 'ins_employee_retirement_exp'], ['cap', 'capital_outlay']];
const FL = [['rev', 'gen_rev'], ['fed', 'ig_from_federal'], ['sta', 'ig_from_state'], ['tax', 'taxes'], ['ptx', 'tax_property'], ['stx', 'tax_general_sales'], ['itx', 'tax_indiv_income'], ['dgx', 'direct_gen_exp'],
  ['edu', 'f_education'], ['wel', 'f_public_welfare'], ['hos', 'f_hospitals'], ['hea', 'f_health'], ['hwy', 'f_highways'], ['pol', 'f_police'], ['cor', 'f_correction'], ['int', 'f_interest_general_debt'], ['debt', 'debt_outstanding']];
const finS = Object.fromEntries(FS.map(([k]) => [k, new Array(NST).fill(-1)])), finL = Object.fromEntries(FL.map(([k]) => [k, new Array(NST).fill(-1)]));
const finUS = { s: {}, l: {} }, kSum = { s: {}, l: {} }, kUS = { s: {}, l: {} }; let nS = 0, nL = 0, dirS = 0, dirL = 0, dirA = 0;
for (const r of csv(G('sl_finance_wide_selected.csv'))) {
  if (+r.year !== FY) continue;
  const k0 = (c) => (r[c] === '' ? 0 : num(r[c], c));     // üres mező = nincs ilyen tétel (az országos sor így adja ki a tagállamok összegét)
  if (r.govtype === '001' && r.st_fips === '00') dirA = k0('direct_gen_exp');
  const lv = r.govtype === '002' ? 's' : r.govtype === '003' ? 'l' : null; if (!lv) continue;
  const defs = lv === 's' ? FS : FL, tgt = lv === 's' ? finS : finL;
  if (r.st_fips === '00') { for (const [k, c] of defs) { finUS[lv][k] = R(k0(c) / 1000); kUS[lv][k] = k0(c); } if (lv === 's') dirS = k0('direct_gen_exp'); else dirL = k0('direct_gen_exp'); continue; }
  const i = iF.get(r.st_fips); must(i !== undefined, 'pénzügyi tábla: ismeretlen terület ' + r.st_fips); if (lv === 's') nS++; else nL++;
  for (const [k, c] of defs) { const v = k0(c); must(v >= 0, 'negatív pénzügyi tétel: ' + c); tgt[k][i] = R(v / 1000); kSum[lv][k] = (kSum[lv][k] ?? 0) + v; }
}
must(nS === 50 && nL === 51, 'pénzügyi tábla: 50 tagállami kormányzat, 51 terület helyi önkormányzatai');
for (const lv of ['s', 'l']) for (const k of Object.keys(kUS[lv])) must(Math.abs(kSum[lv][k] - kUS[lv][k]) <= 5, `pénzügyek ${lv}.${k}: a területek összege megegyezik az országos sorral (kerekítésen belül)`);
must(kUS.s.tax === kNum(stcBy.get('US2024').C105), 'a tagállami adóbevétel (pénzügyi felmérés, 2024) megegyezik az STC 2024-es országos összegével');
must(dirS + dirL === dirA, 'a tagállami és a helyi közvetlen általános kiadás összege megegyezik az együttes (001) sorral');
must(finS.rev[CA] === 477707 && finS.wel[CA] === 156706 && finS.debt[CA] === 166391 && finL.rev[iU.get('DC')] === 21580 && finS.rev[iU.get('DC')] === -1, 'pénzügyek: kézzel ellenőrzött értékek');

// =====================================================================================================================
// 5. Tagállami adóbevétel adónemenként (Census STC): horgonyévek millió USD-ben és az adónem megléte 2025-ben
// =====================================================================================================================
const TFY = [2000, 2008, 2016, 2020, 2024, 2025], NT = TFY.length;
const TK = ['prop', 'gsal', 'fuel', 'sin', 'osel', 'lic', 'iinc', 'cinc', 'sev', 'oth'], NK = TK.length;
/** A tíz adócsoport ezer USD-ben egy STC-sorból (X = nem vetik ki → 0). */
function taxGroups(r) {
  const sel = kNum(r.T10) + kNum(r.T11) + kNum(r.T12) + kNum(r.T13) + kNum(r.T14) + kNum(r.T15) + kNum(r.T16) + kNum(r.T18) + kNum(r.T19);
  const lic = kNum(r.T20) + kNum(r.T21) + kNum(r.T22) + kNum(r.T23) + kNum(r.T24) + kNum(r.T25) + kNum(r.T27) + kNum(r.T28) + kNum(r.T29);
  const oth = kNum(r.T50) + kNum(r.T51) + kNum(r.T99);
  const g = [kNum(r.T01), kNum(r.T09), kNum(r.T13), kNum(r.T10) + kNum(r.T16), sel - kNum(r.T13) - kNum(r.T10) - kNum(r.T16), lic, kNum(r.T40), kNum(r.T41), kNum(r.T53), oth];
  return { g, tot: g.reduce((a, b) => a + b, 0) };
}
const stcV = grid(NST * NK * NT), stcUS = grid(NK * NT), lev = new Array(NST).fill(-1);
const LEVBITS = ['T09', 'T40', 'T41', 'T01', 'T53'];
TFY.forEach((y, t) => {
  for (const [key, put] of [['US', (k, x) => { stcUS[k * NT + t] = x; }], ...ST.map((s, i) => [s.usps, (k, x) => { stcV[(i * NK + k) * NT + t] = x; }])]) {
    let r = stcBy.get(key + y);
    if (!r && key === 'DC' && y === 2025) r = { ...dcFlat, T14: 'X' };
    if (!r) continue;
    const { g, tot } = taxGroups(r);
    if (r.C105 !== undefined) must(Math.abs(tot - kNum(r.C105)) <= 2, `STC ${key} ${y}: az adónemek összege megegyezik az összes adóval`);
    must(g.every((x) => x >= 0), `STC ${key} ${y}: negatív adónem`);
    g.forEach((x, k) => put(k, R(x / 1000)));
    if (y === 2025 && key !== 'US') lev[iU.get(key)] = LEVBITS.reduce((a, c, b) => a + (r[c] === 'X' ? 0 : 1 << b), 0);
  }
});
for (const i of BEA51) for (let j = 0; j < NK * NT; j++) { const v = stcV[i * NK * NT + j], dc = ST[i].usps === 'DC', has = !dc || j % NT === NT - 1; must(has ? v >= 0 : v === -1, 'STC adónem-tábla: ' + ST[i].usps); }
must(lev.filter((x) => x >= 0).length === 51, 'adónemek megléte: 51 terület');
// keresztellenőrzés a tagállami szabályok családjának kiemelt táblájával (ugyanaz az X jelölés)
for (const r of csv(path.join(STAGE, 'state-rules-government/census_stc_fy2025_tax_presence.csv'))) {
  if (r.usps === 'US') continue; const i = iU.get(r.usps); must(i !== undefined, 'adójelenlét: ismeretlen terület ' + r.usps);
  const want = [r.general_sales_raw, r.individual_income_raw, r.corporate_income_raw, r.property_raw, r.severance_raw].reduce((a, c, b) => a + (c === 'X' ? 0 : 1 << b), 0);
  must(lev[i] === want, 'adójelenlét eltér a kiemelt táblától: ' + r.usps);
}
const noSales = ST.filter((s, i) => lev[i] >= 0 && !(lev[i] & 1)).map((s) => s.usps).join(' '), noInc = ST.filter((s, i) => lev[i] >= 0 && !(lev[i] & 2)).map((s) => s.usps).join(' ');
// Oregon nem szerepel: a Census a 2020 óta szedett bruttó árbevételi adót (Corporate Activity Tax) a T09 sorba sorolja, a forgalmiadó-kulcs táblában viszont „none”
must(noSales === 'AK DE MT NH', 'általános forgalmi adó sora nélküli tagállamok (STC 2025): ' + noSales);
must(stcV[(CA * NK + 6) * NT + NT - 1] === 128687 && stcUS[6 * NT + NT - 1] === 517448, 'STC 2025: személyi jövedelemadó, Kalifornia 128 687, országos 517 448 millió USD');

// =====================================================================================================================
// 6. Adókulcsok: 2021-es állapot (The Book of the States 2021, 7.23/7.26/7.28. tábla – harmadlagos forrás) és öt 2026-os érték
//    ezred százalékban; −2 = a forrás szerint nincs ilyen adó, −1 = nincs dokumentált kulcs
// =====================================================================================================================
const rate = { il: new Array(NST).fill(-1), ih: new Array(NST).fill(-1), sl: new Array(NST).fill(-1), cl: new Array(NST).fill(-1), ch: new Array(NST).fill(-1) };
const r26 = [];
/** „2.0 - 5.0”, „4.9 (b)”, „No state income tax”, „none”, „(t)” → [alsó, felső] ezred százalékban. */
function parseRate(v) {
  if (/^no(ne)?\b/i.test(v.trim())) return [-2, -2];
  const s = v.replace(/\([a-z]\)/g, ' ').trim();
  const m = s.match(/^(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?$/); if (!m) return [-1, -1];
  const lo = R(+m[1] * 1000), hi = m[2] === undefined ? lo : R(+m[2] * 1000); must(lo <= hi && hi <= 20000, 'váratlan adókulcs: ' + v); return [lo, hi];
}
let nRate = 0;
for (const r of csv(path.join(STAGE, 'state-rules-government/state_rules_long.csv'))) {
  if (!r.key.startsWith('tax.')) continue; const i = iU.get(r.usps); must(i !== undefined, 'adókulcs: ismeretlen terület ' + r.usps);
  if (r.key.endsWith('.rate_2021')) {
    must(r.sources === 'bos21', 'a 2021-es kulcsok forrása a Book of the States 2021'); nRate++; const [lo, hi] = parseRate(r.value);
    if (r.key === 'tax.income.rate_2021') { rate.il[i] = lo; rate.ih[i] = hi; } else if (r.key === 'tax.corporate.rate_2021') { rate.cl[i] = lo; rate.ch[i] = hi; } else { must(r.key === 'tax.sales.rate_2021' && lo === hi, 'forgalmiadó-kulcs: ' + r.value); rate.sl[i] = lo; }
  } else if (r.key === 'tax.income.rate_2026' || r.key === 'tax.corporate.rate_2026') {
    const m = r.value.match(/^(\d+(?:\.\d+)?) \((flat|top rate|lowest)/); must(m, 'váratlan 2026-os kulcs: ' + r.value);
    const v = R(+m[1] * 1000), flat = m[2] !== 'top rate'; r26.push({ s: i, t: r.key === 'tax.income.rate_2026' ? 'i' : 'c', lo: flat ? v : -1, hi: v });
  } else if (r.key === 'tax.income.note_2026') { must(r.usps === 'NH' && /repealed/.test(r.value), 'váratlan 2026-os megjegyzés'); r26.push({ s: i, t: 'i', lo: -2, hi: -2 }); }
}
must(nRate === 153, 'adókulcsok: 3 × 51 cella'); r26.sort((a, b) => a.s - b.s || (a.t < b.t ? -1 : 1)); must(r26.length === 6, 'hat 2026-os adókulcs-cella');
must(rate.ih[CA] === 12300 && rate.il[CA] === 1000 && rate.sl[CA] === 7250 && rate.ch[CA] === 8840 && rate.ih[iU.get('TX')] === -2 && rate.ch[iU.get('TX')] === -1 && rate.sl[iU.get('OR')] === -2 && rate.ih[iU.get('NH')] === -1, 'adókulcsok: kézzel ellenőrzött értékek');

// =====================================================================================================================
// 7. Szövetségi költségvetés, 1977–2027-es pénzügyi évek (OMB Historical Tables, a 2027-es költségvetés kiadása)
// =====================================================================================================================
const F0 = 1977, F1 = 2027, NF = F1 - F0 + 1;
const fb = new Map(csv(path.join(STAGE, 'executive-courts-ec/federal_budget_annual.csv')).map((r) => [r.fiscal_year, r]));
const FN = [['def', 'fn_national_defense_m'], ['intl', 'fn_international_affairs_m'], ['sci', 'fn_science_space_m'], ['ener', 'fn_energy_m'], ['natr', 'fn_natural_resources_m'], ['agr', 'fn_agriculture_m'],
  ['comm', 'fn_commerce_housing_m'], ['tran', 'fn_transportation_m'], ['cdev', 'fn_community_dev_m'], ['educ', 'fn_education_training_m'], ['hlth', 'fn_health_m'], ['mcar', 'fn_medicare_m'],
  ['insec', 'fn_income_security_m'], ['socs', 'fn_social_security_m'], ['vet', 'fn_veterans_m'], ['just', 'fn_justice_m'], ['ggov', 'fn_general_government_m'], ['nint', 'fn_net_interest_m'], ['uor', 'fn_undistributed_offsetting_receipts_m']];
const RC = [['rin', 'rcpt_individual_income_m'], ['rco', 'rcpt_corporate_income_m'], ['rsi', 'rcpt_social_insurance_m'], ['rex', 'rcpt_excise_m'], ['rot', 'rcpt_other_m']];
const BEAc = [['dd', 'bea_disc_defense_bn'], ['dn', 'bea_disc_nondefense_bn'], ['mn', 'bea_mandatory_bn'], ['mc', 'bea_medicaid_bn']];
const fed = { est: [], rc: [], ot: [], dg: [], dp: [], gdp: [], grants: [], fte: [], defl: [], alw: [] };
for (const [k] of [...FN, ...RC, ...BEAc]) fed[k] = [];
for (let y = F0; y <= F1; y++) {
  const r = fb.get(String(y)); must(r, 'OMB: hiányzó pénzügyi év ' + y); const f = (c) => num(r[c], c + ' ' + y);
  const est = f('is_estimate'); must(est === (y >= 2026 ? 1 : 0), 'OMB: a 2026–2027-es évek becslések, a korábbiak tények');
  const rc = f('rcpt_total_m'), ot = f('fn_total_outlays_m');
  fed.est.push(est); fed.rc.push(rc); fed.ot.push(ot);
  if (!est) {
    must(f('receipts_m') === rc && f('outlays_m') === ot, `OMB ${y}: az 1.1. tábla megegyezik a 2.1. és a 3.1. tábla összegével`);
    must(Math.abs(f('surplus_m') - (rc - ot)) <= 1, `OMB ${y}: egyenleg = bevétel − kiadás`);
    fed.dg.push(f('debt_gross_m')); fed.dp.push(f('debt_held_by_public_m'));
  } else { must(r.debt_gross_m === '' && r.debt_held_by_public_m === '' && r.surplus_m === '', `OMB ${y}: a becslési évekre nincs adósságadat az 1.1. és a 7.1. táblában`); fed.dg.push(-1); fed.dp.push(-1); }
  fed.gdp.push(R(f('gdp_bn_t10') * 1000)); fed.grants.push(f('grants_state_local_m')); fed.defl.push(R(f('gdp_price_index_fy2017') * 10000));
  fed.fte.push(r.fte_exec_branch_thousands === '' ? -1 : R(f('fte_exec_branch_thousands')));
  let s = 0; for (const [k, c] of FN) { const v = f(c); fed[k].push(v); s += v; } fed.alw.push(ot - s);
  must(Math.abs(ot - s) <= (est ? 8000 : 2), `OMB ${y}: a funkciók összege megegyezik az összes kiadással`);
  let q = 0; for (const [k, c] of RC) { const v = f(c); must(v >= 0, 'negatív bevétel'); fed[k].push(v); q += v; } must(Math.abs(q - rc) <= 1, `OMB ${y}: a bevételi források összege megegyezik az összes bevétellel`);
  for (const [k, c] of BEAc) fed[k].push(R(f(c) * 1000));
  must(Math.abs(f('bea_discretionary_bn') + f('bea_mandatory_bn') + f('bea_net_interest_bn') - f('bea_total_outlays_bn')) < 0.25 && Math.abs(f('bea_total_outlays_bn') * 1000 - ot) <= 51, `OMB ${y}: a 8.1. tábla kategóriái kiadják az összes kiadást`);
}
const fy = (k, y) => fed[k][y - F0];
must(fy('ot', 2024) === 6735261 && fy('rc', 2024) === 4919884 && fy('rc', 2024) - fy('ot', 2024) === -1815377, 'OMB: 2024-es kiadás 6 735 261, bevétel 4 919 884, hiány 1 815 377 millió USD');
must(fy('ot', 2025) === 7011105 && fy('rc', 2025) === 5236421 && fy('dp', 2025) === 30167224 && fy('dg', 2025) === 37374964, 'OMB: 2025-ös tényadatok');
must(fy('ot', 2026) === 7540434 && fy('ot', 2027) === 8092860 && fy('rc', 2027) === 5920951, 'OMB: 2026–2027-es becslések');

// =====================================================================================================================
// 8. Országos népesség-előreszámítás (Census Bureau, 2023 National Population Projections): ráták és forgatókönyvek
// =====================================================================================================================
const P0 = 2023, P1 = 2100, NP = P1 - P0 + 1, CP = (f) => path.join(STAGE, 'census-people', f);
const proj = { tfr: grid(NP), e0: grid(NP), e0m: grid(NP), e0f: grid(NP), b: grid(NP), d: grid(NP), nim: grid(NP), pop: grid(NP), a0: grid(NP), a1: grid(NP), a2: grid(NP), a3: grid(NP), popHi: grid(NP), popLo: grid(NP), popZero: grid(NP), bHi: grid(NP), bLo: grid(NP), bZero: grid(NP) };
let pop22 = -1;
for (const r of csv(CP('popproj2023_tfr.csv'))) proj.tfr[+r.year - P0] = R(num(r.total, 'tfr') * 10000);
for (const r of csv(CP('popproj2023_life_expectancy.csv'))) { if (r.nativity !== '0' || r.group !== '0') continue; proj[['e0', 'e0m', 'e0f'][+r.sex]][+r.year - P0] = R(num(r.e0, 'e0') * 10); }
for (const r of csv(CP('popproj2023_components.csv'))) {
  const t = +r.year - P0;
  if (r.series === 'mid') { proj.b[t] = num(r.births, 'births'); proj.d[t] = num(r.deaths, 'deaths'); proj.nim[t] = num(r.net_international_migration, 'nim'); }
  else { must(r.deaths === '' && r.net_international_migration === '', 'a nem fő változatokra csak a születések száma van kiemelve'); proj[{ hi: 'bHi', low: 'bLo', zero: 'bZero' }[r.series]][t] = num(r.births, 'births'); }
}
for (const r of csv(CP('popproj2023_national.csv'))) {
  if (r.group !== 'total') continue; const y = +r.year;
  if (y === 2022) { must(pop22 === -1 || pop22 === +r.pop, 'a 2022-es bázis minden változatban azonos'); pop22 = num(r.pop, 'pop'); continue; }
  const t = y - P0;
  if (r.series === 'mid') { proj.pop[t] = num(r.pop, 'pop'); proj.a0[t] = num(r.age_0_17, 'age'); proj.a1[t] = num(r.age_18_64, 'age'); proj.a2[t] = num(r.age_65p, 'age'); proj.a3[t] = num(r.age_85p, 'age'); must(proj.a0[t] + proj.a1[t] + proj.a2[t] === proj.pop[t], 'a korcsoportok összege megegyezik a népességgel: ' + y); }
  else proj[{ hi: 'popHi', low: 'popLo', zero: 'popZero' }[r.series]][t] = num(r.pop, 'pop');
}
for (const k of Object.keys(proj)) must(proj[k].every((x) => x > 0), 'hiányos előreszámítási sor: ' + k);
must(pop22 === 333287557 && proj.tfr[0] === 16356 && proj.e0[0] === 798 && proj.e0m[0] === 773 && proj.e0f[0] === 822 && proj.b[0] === 3627038 && proj.d[0] === 2861510 && proj.nim[0] === 853220, 'előreszámítás: 2023-as kiinduló értékek');
must(R(proj.pop[2030 - P0] / 1e5) === 3451 && R(proj.pop[2050 - P0] / 1e5) === 3606 && R(proj.pop[NP - 1] / 1e5) === 3656 && R(proj.popHi[NP - 1] / 1e5) === 4353 && R(proj.popLo[NP - 1] / 1e5) === 3190 && R(proj.popZero[NP - 1] / 1e5) === 2260, 'előreszámítás: a változatok 2030/2050/2100-as népessége');
// a fő változat mérlege: népesség(t) = népesség(t−1) + születés − halálozás + nemzetközi vándorlás (a forrás saját összefüggése)
for (let t = 0; t < NP; t++) { const prev = t ? proj.pop[t - 1] : pop22; must(Math.abs(proj.pop[t] - (prev + proj.b[t] - proj.d[t] + proj.nim[t])) <= 2, 'előreszámítás: a népességmérleg nem zár: ' + (P0 + t)); }
const AY = [2023, 2030, 2040, 2050, 2060, 2080, 2100];
const asfr = [], asdr = [];
{
  const a = csv(CP('popproj2023_asfr_total_anchor_years.csv')); must(a.length === AY.length && a.every((r, j) => +r.year === AY[j]), 'termékenységi horgonyévek');
  for (const r of a) for (let age = 14; age <= 54; age++) asfr.push(R(num(r['asfr_' + age], 'asfr') * 10000));
  const d = csv(CP('popproj2023_asdr_total_anchor_years.csv')); must(d.length === 3 * AY.length, 'halandósági horgonyévek: 3 nem × 7 év');
  for (let sex = 0; sex < 3; sex++) for (const y of AY) { const r = d.find((x) => +x.sex === sex && +x.year === y); must(r, 'hiányzó halandósági sor'); for (let age = 0; age <= 100; age++) { const v = R(num(r['asdr_' + age], 'asdr') * 10000); must(v >= 0 && v <= 10000, 'halálozási ráta a 0–1 tartományon kívül'); asdr.push(v); } }
}
// a korspecifikus termékenységi ráták összege a teljes termékenységi arányszám (a forrás saját összefüggése, kerekítésen belül)
AY.forEach((y, j) => { const s = asfr.slice(j * 41, j * 41 + 41).reduce((a, b) => a + b, 0); must(Math.abs(s - proj.tfr[y - P0]) <= 25, `a korspecifikus ráták összege (${s}) ≈ TFR (${proj.tfr[y - P0]}) ${y}-ben`); });
must(asdr[0] === 55 && asfr[0] === 9, 'előreszámítás: 2023-as csecsemőhalandóság 0,0055, 14 évesek termékenysége 0,0009');

// =====================================================================================================================
// Kimenet
// =====================================================================================================================
const d = (a) => encInts(a, { delta: true }), p = (a) => encInts(a);
const gov = (id, title, url, extra = {}) => ({ id, pub: 'U.S. Census Bureau', title, url, got: '2026-12-30', lic: 'US government work, public domain (17 U.S.C. 105)', kind: 'official', ...extra });
const status = {};
for (const k of Object.keys(ser)) status['ser.' + k] = 'doc';
status['sec.g'] = status['sec.e'] = status['sec.a'] = 'doc';
for (const k of Object.keys(now)) status['now.' + k] = 'doc';
for (const k of Object.keys(finS)) status['fin.s.' + k] = 'doc';
for (const k of Object.keys(finL)) status['fin.l.' + k] = 'doc';
status['stc.v'] = status['stc.lev'] = 'doc';
for (const k of Object.keys(rate)) status['rate.' + k] = 'doc';
status['rate.r26'] = 'doc';
for (const k of Object.keys(fed)) status['fed.' + k] = k === 'est' ? 'doc' : 'mixed';
for (const k of Object.keys(proj)) status['proj.' + k] = 'doc';
status['proj.asfr'] = status['proj.asdr'] = 'doc';
// oszlop → forrásazonosítók (a leghosszabb illeszkedő előtag érvényes); ebből tudja a homlokzat, melyik oszlop mögött áll harmadlagos forrás
const src = {
  ser: ['bea'], 'ser.tax': ['stc'], 'sec.g': ['bea'], 'sec.e': ['beaemp'], 'sec.a': ['acs1'],
  now: ['bea'], ...Object.fromEntries(ACS.map(([k]) => ['now.' + k, ['acs1']])), 'now.spov': ['saipe'], 'now.spovc': ['saipe'], 'now.smhi': ['saipe'], 'now.spovn': ['saipe'],
  fin: ['slf'], stc: ['stc'], rate: ['bos21'], 'rate.r26': ['tf26'], fed: ['omb'], proj: ['np2023'],
};
const srcOf = (k) => { let best = ''; for (const q of Object.keys(src)) if ((k === q || k.startsWith(q + '.')) && q.length > best.length) best = q; return best ? src[best] : []; };
const out = {
  meta: {
    v: 1, asOf: '2026-12-30',
    sources: [
      { id: 'bea', pub: 'U.S. Bureau of Economic Analysis', title: 'Regional Economic Accounts: SAGDP1/SAGDP2 (annual GDP by state, 1997–2025, 2026-09-30), SQGDP1 (quarterly, to 2026 Q3, 2026-12-23), SAINC1/4/35/6N/70 (personal income, population, employment, transfers, compensation, pensions, 2026-09-30), SARPP (regional price parities 2008–2025, 2026-12-10)', url: 'https://apps.bea.gov/regional/zip/', got: '2026-12-30', lic: 'US government work, public domain (17 U.S.C. 105)', kind: 'official' },
      { id: 'beaemp', pub: 'U.S. Bureau of Economic Analysis', title: 'CAEMP25N Total full-time and part-time employment by NAICS industry, state rows 2001–2022 (discontinued table, last release 2023-11-16)', url: 'https://apps.bea.gov/regional/zip/CAEMP25N.zip', got: '2026-12-30', lic: 'US government work, public domain (17 U.S.C. 105)', kind: 'official' },
      gov('acs1', '2025 American Community Survey 1-Year Estimates, summary file tables B19013, B19083, B23025, C17002, C24030, B25003, B25064, B25077, B27010, B24080', 'https://www2.census.gov/programs-surveys/acs/summary_file/2025/table-based-SF/data/1YRData/'),
      gov('saipe', 'Small Area Income and Poverty Estimates 2025, state and county estimates (est25all.txt)', 'https://www2.census.gov/programs-surveys/saipe/datasets/2025/2025-state-and-county/est25all.txt'),
      gov('stc', 'Annual Survey of State Government Tax Collections: historical database (April 2026) and FY2025 flat file', 'https://www2.census.gov/programs-surveys/stc/datasets/'),
      gov('slf', 'Annual Survey of State and Local Government Finances, bulk table GS00LOCALFIN (fiscal years 2017–2024, dated 2026-09-24)', 'https://www2.census.gov/programs-surveys/gov-finances/data/GS00LOCALFIN.zip'),
      { id: 'omb', pub: 'Office of Management and Budget', title: 'Historical Tables, Budget of the U.S. Government, Fiscal Year 2027 (Tables 1.1, 2.1, 3.1, 7.1, 8.1, 10.1, 12.1, 16.1; April 2026)', url: 'https://www.whitehouse.gov/wp-content/uploads/2026/04/hist_fy2027.zip', got: '2026-12-30', lic: 'US government work, public domain (17 U.S.C. 105)', kind: 'official' },
      gov('np2023', '2023 National Population Projections (main, high, low and zero-immigration series, 2022–2100; assumption tables a1–a5; released 2023-11-09)', 'https://www2.census.gov/programs-surveys/popproj/datasets/2023/2023-popproj/'),
      { id: 'bos21', pub: 'The Council of State Governments', title: 'The Book of the States 2021, Tables 7.23, 7.26, 7.28 (state sales, individual income and corporate income tax rates, 2021; data of the Federation of Tax Administrators) – facts only', url: 'https://www.nga.org/wp-content/uploads/2022/10/CSG-book-of-the-states-2021.pdf', got: '2026-12-30', lic: 'copyright CSG 2021; individual facts cited, no text copied', kind: 'tertiary' },
      { id: 'tf26', pub: 'Tax Foundation (2026 state tax rate tables), via press summaries', title: 'Five state income and corporate tax rates in force in 2026 (IN, MT, NC, NJ) and the repeal of the New Hampshire interest and dividends tax', url: 'https://taxfoundation.org/', got: '2026-12-30', lic: 'facts only', kind: 'tertiary' },
    ],
    status, src,
    notes: [
      'src: oszlop → forrásazonosítók; egy oszlopra a leghosszabb illeszkedő előtag érvényes. A rate.* oszlopok forrása harmadlagos (kind: tertiary), ezért hivatalos adatként nem mutathatók.',
      'Tagállami oszlopok: a közös gerinc 56 sora; −1 = nincs dokumentált adat (BEA és Census-pénzügyek: Puerto Rico és a szigetterületek; tagállami kormányzati táblák: DC). Az oszlopok egysége és indexelése: src/usa/pack-economy.ts.',
      'ser: 1998–2025, index = tagállam × 28 + (év − 1998); millió USD (gdp folyó áras, rgdp 2017-es láncolt, tax pénzügyi év), pci USD, pop fő, jobs állások száma. Az országos GDP a külföldi szövetségi tevékenységgel több a tagállamok összegénél (0,5–0,7 %).',
      'sec: kilenc ágazatcsoport aránya 0,1 %-ban; g = GDP 1998–2025, e = foglalkoztatás 2001–2022 (megszűnt BEA-tábla; −1 = titkosított cella), index = (tagállam × 9 + ágazat) × évek + év; a = ACS 2025, index = tagállam × 9 + ágazat. Az arányok dokumentált számok hányadosai.',
      'fin: 2024-es pénzügyi év, millió USD; a funkciók közvetlen kiadások (az önkormányzatoknak átadott tagállami pénz: igx). Tartalékalapokról (rainy day fund) nincs dokumentált adat.',
      'stc: index = (tagállam × 10 + adócsoport) × 6 + pénzügyi év; lev bitjei: 1 általános forgalmi, 2 személyi jövedelem-, 4 társasági nyereség-, 8 vagyon-, 16 bányajáradék-adó (a Census besorolása szerinti beszedés 2025-ben).',
      'rate: ezred százalék, 2021-es állapot; −2 = nincs ilyen adó, −1 = nincs dokumentált kulcs; r26 = 2026-ban hatályos dokumentált értékek.',
      'fed: millió USD; est = 1: az OMB 2026. áprilisi becslése (2026–2027), nem tényadat; a becslési évekre nincs adósságadat (−1). proj: hivatalos előreszámítás, nem tény.',
    ],
  },
  ser: { y0: Y0, n: NY, ...Object.fromEntries(Object.keys(ser).map((k) => [k, d(ser[k])])), us: usSer },
  sec: { k: SEC, g: { y0: Y0, n: NY, v: d(gsh), us: gshUS }, e: { y0: EY0, n: NE, v: d(esh), us: eshUS }, a: p(ash) },
  now: { ...Object.fromEntries(Object.keys(now).map((k) => [k, p(now[k])])), us: nowUS },
  fin: { fy: FY, s: Object.fromEntries(Object.keys(finS).map((k) => [k, p(finS[k])])), l: Object.fromEntries(Object.keys(finL).map((k) => [k, p(finL[k])])), us: finUS },
  stc: { fy: TFY, k: TK, v: d(stcV), us: stcUS, lev },
  rate: { yr: 2021, ...rate, r26 },
  fed: { y0: F0, n: NF, ...Object.fromEntries(Object.keys(fed).map((k) => [k, k === 'est' ? fed[k] : d(fed[k])])) },
  proj: { y0: P0, n: NP, pop22, ...Object.fromEntries(Object.keys(proj).map((k) => [k, d(proj[k])])), ay: AY, asfr: d(asfr), asdr: d(asdr) },
};
{ const ids = new Set(out.meta.sources.map((x) => x.id)); for (const k of Object.keys(status)) must(srcOf(k).length > 0 && srcOf(k).every((id) => ids.has(id)), 'forrás nélküli oszlop: ' + k); for (const v of Object.values(src)) must(v.every((id) => ids.has(id)), 'ismeretlen forrásazonosító'); must([...ids].every((id) => Object.values(src).some((v) => v.includes(id))), 'minden forrás legalább egy oszlophoz tartozik'); }
const bytes = write('economy.json', out, MAX);
const sz = (o) => JSON.stringify(o).length;
console.log(`éves sorok: 51 terület × ${NY} év (${Y0}–${Y1}); a tagállami GDP-összeg legfeljebb ${(gdpGap * 100).toFixed(2)} %-kal marad el az országostól`);
console.log(`ágazatok: GDP ${NY} év, foglalkoztatás ${NE} év (${EY0}–${EY1}); titkosított (D) cella: ${eSupp} / ${51 * NS * NE} (${[...eSuppSt].sort().map((f) => ST[iF.get(f)].usps).join(' ')})`);
console.log(`helyzetkép: ${Object.keys(now).length} oszlop; pénzügyek ${FY}: ${FS.length} tagállami és ${FL.length} helyi oszlop; adónemek: ${NK} csoport × ${NT} pénzügyi év`);
console.log(`jövedelemadó nélkül (STC 2025, X): ${noInc}; általános forgalmi adó nélkül: ${noSales}`);
console.log(`szövetségi költségvetés: ${F0}–${F1}; 2024-es kiadás ${fy('ot', 2024)} M USD, 2025: bevétel ${fy('rc', 2025)}, kiadás ${fy('ot', 2025)}, egyenleg ${fy('rc', 2025) - fy('ot', 2025)} M USD`);
console.log(`előreszámítás: ${P0}–${P1}; 2100-as népesség ${proj.pop[NP - 1]} (fő változat)`);
console.log('méretek (bájt): ' + Object.keys(out).map((k) => `${k} ${sz(out[k])}`).join(', '));
console.log(`ellenőrzések rendben; economy.json ${bytes} bájt (keret ${MAX})`);
