#!/usr/bin/env python3
"""Prototype of the COMPACT game extract, built only from the stage files, to measure real JSON sizes.

usage: python3 -I build_compact_preview.py <stage/economy dir>
writes <stage>/compact_preview.json and prints the size of every block (minified JSON, bytes).
This is a size/shape prototype for the later data builder, not the final game data.
"""
import csv
import json
import os
import sys

ST = sys.argv[1]
G = ['agri', 'mining_energy', 'construction', 'manufacturing', 'trade_transport', 'info_fin_prof', 'edu_health',
     'leisure_other', 'government']


def rd(name):
    with open(os.path.join(ST, name), encoding='utf-8') as fh:
        return list(csv.DictReader(fh))


def n(v, k=1.0, nd=0):
    if v in ('', None):
        return None
    x = float(v) * k
    return int(round(x)) if nd == 0 else round(x, nd)


def size(o):
    return len(json.dumps(o, separators=(',', ':'), ensure_ascii=False).encode('utf-8'))


prof = json.load(open(os.path.join(ST, 'state_profile_latest.json'), encoding='utf-8'))['rows']
acs_s = {r['geoid']: r for r in rd('acs_state_1y2025.csv')}
acs_n = rd('acs_nation_1y2025.csv')[0]
lq = [k for k in prof[0] if k.startswith('gdp_cur_musd_saar_')][0]

# ---- states: latest-year table
scols = ['usps', 'gdp_bn', 'gdp_bn_latest_q_saar', 'real_growth_1y', 'real_growth_5y', 'real_growth_10y', 'pc_income', 'rpp',
         'jobs_k', 'unemp', 'lfpr', 'median_hh_income', 'poverty', 'gini', 'home_value_k', 'rent', 'homeown', 'uninsured',
         'gov_workers', 'transfers_share', 'medicaid_m', 'state_personal_tax_m', 'topi_m', 'pension_funded',
         'gdp_shares9', 'emp_shares9']
srows = []
for p in prof:
    a = acs_n if p['usps'] == 'US' else acs_s[p['fips']]
    srows.append([p['usps'], n(p['gdp_cur_musd'], 1e-3, 1), n(p[lq], 1e-3, 1), p['real_growth_1y_pct'], p['real_growth_5y_cagr_pct'],
                  p['real_growth_10y_cagr_pct'], n(p['pc_income_usd']), p['rpp_all'], n(p['employment_jobs'], 1e-3),
                  n(a['unemp_rate_pct'], 1, 1), n(a['lfpr_pct'], 1, 1), n(a['median_hh_income_usd']), n(a['poverty_rate_pct'], 1, 1),
                  n(a['gini'], 1, 3), n(a['median_home_value_usd'], 1e-3), n(a['median_gross_rent_usd']), n(a['homeownership_pct'], 1, 1),
                  n(a['uninsured_pct'], 1, 1), n(a['gov_worker_pct'], 1, 1), p['transfers_share_of_income_pct'], n(p['medicaid_musd']),
                  n(p['pers_tax_state_musd']), n(p['topi_musd']), p['pension_funded_ratio_pct'],
                  [n(p['sector_share_pct'][g], 1, 1) for g in G], [n(a['empshare_' + g], 1, 1) for g in G]])
pr = acs_s.get('72')
territory = {'PR_acs_1y2025': {k: pr[k] for k in ('median_hh_income_usd', 'unemp_rate_pct', 'lfpr_pct', 'poverty_rate_pct', 'gini')}} if pr else {}

# ---- states: history
inc = rd('state_income_annual.csv')
gdp = rd('state_gdp_annual.csv')
ind_n = rd('state_gdp_industry_naics.csv')
ind_s = rd('state_gdp_industry_sic.csv')
us_pc = {r['year']: float(r['pc_income_usd']) for r in inc if r['usps'] == 'US'}
years_inc = sorted(us_pc)
hist_pcrel, hist_pop, hist_jobs = {}, {}, {}
for r in inc:
    u = r['usps']
    hist_pcrel.setdefault(u, []).append(n(r['pc_income_usd'], 1000.0 / us_pc[r['year']]) if u != 'US' else n(r['pc_income_usd']))
    hist_pop.setdefault(u, []).append(n(r['population'], 1e-3))
    if int(r['year']) >= 1969:
        hist_jobs.setdefault(u, []).append(n(r['employment_jobs'], 1e-3))
hist_gdp, hist_growth = {}, {}
for r in gdp:
    y = int(r['year'])
    if (r['basis'] == 'SIC' and y <= 1996) or r['basis'] == 'NAICS':
        hist_gdp.setdefault(r['usps'], []).append(n(r['gdp_cur_musd']))
    if (r['basis'] == 'SIC' and 1978 <= y <= 1997) or (r['basis'] == 'NAICS' and y >= 1998):
        hist_growth.setdefault(r['usps'], []).append(n(r['real_growth_pct'], 1, 1))
snap_years = ['1963', '1970', '1975', '1980', '1985', '1990', '1995', '2000', '2005', '2010', '2015', '2020', '2025']
hist_sector = {y: {} for y in snap_years}
for src, last in ((ind_s, 1996), (ind_n, 9999)):
    for r in src:
        if r['year'] in hist_sector and int(r['year']) <= last and (src is ind_s or int(r['year']) >= 1997):
            tot = float(r['total_musd'])
            hist_sector[r['year']][r['usps']] = [n(r['g_' + g], 100.0 / tot, 1) for g in G]

# ---- counties (Census county FIPS -> BEA area + ACS 5-year)
xw = rd('bea_county_crosswalk.csv')
bea = {r['bea_fips']: r for r in rd('county_profile_latest.csv')}
acs_c = {r['geoid']: r for r in rd('acs_county_5y2024.csv')}
ccols_full = ['fips', 'bea_gdp_m (BEA area)', 'pc_income', 'gdp_real_growth_5y', 'unemp', 'poverty', 'median_hh_income',
              'gini', 'home_value_k', 'gov_workers', 'spec_group_idx', 'emp_shares9']
ccols_lean = ['fips', 'pc_income_rel_us_x100', 'unemp_x10', 'poverty_x10', 'spec_group_idx']
cfull, clean_ = [], []
for r in xw:
    b, a = bea[r['bea_fips']], acs_c.get(r['census_fips'])
    if a is None:
        raise SystemExit('no ACS row for ' + r['census_fips'])
    spec = G.index(a['emp_specialisation_group']) if a['emp_specialisation_group'] else None
    cfull.append([r['census_fips'], n(b['gdp_cur_kusd'], 1e-3), n(b['pc_income_usd']), n(b['real_growth_5y_cagr_pct'], 1, 1),
                  n(a['unemp_rate_pct'], 1, 1), n(a['poverty_rate_pct'], 1, 1), n(a['median_hh_income_usd']), n(a['gini'], 1, 3),
                  n(a['median_home_value_usd'], 1e-3), n(a['gov_worker_pct'], 1, 1), spec, [n(a['empshare_' + g]) for g in G]])
    clean_.append([r['census_fips'], n(b['pc_income_rel_us'], 100), n(a['unemp_rate_pct'], 10), n(a['poverty_rate_pct'], 10), spec])

# ---- districts (economic profile of every CD and state legislative district)
dcols = ['geoid', 'median_hh_income', 'unemp_x10', 'poverty_x10', 'spec_group_idx']


def lean(name):
    out = []
    for a in rd(name):
        spec = G.index(a['emp_specialisation_group']) if a['emp_specialisation_group'] else None
        out.append([a['geoid'], n(a['median_hh_income_usd']), n(a['unemp_rate_pct'], 10), n(a['poverty_rate_pct'], 10), spec])
    return out


blocks = {
    'states_latest': {'cols': scols, 'rows': srows},
    'territories': territory,
    'state_hist_pc_income_rel_us_x1000_1929_2025': hist_pcrel,
    'state_hist_population_k_1929_2025': hist_pop,
    'state_hist_jobs_k_1969_2025': hist_jobs,
    'state_hist_gdp_musd_1963_2025': hist_gdp,
    'state_hist_real_growth_1978_2025': hist_growth,
    'state_hist_sector_shares_13_snapshots': hist_sector,
    'counties_full': {'cols': ccols_full, 'rows': cfull},
    'counties_lean': {'cols': ccols_lean, 'rows': clean_},
    'cd119_lean': {'cols': dcols, 'rows': lean('acs_cd119_5y2024.csv')},
    'sldu_lean': {'cols': dcols, 'rows': lean('acs_sldu_5y2024.csv')},
    'sldl_lean': {'cols': dcols, 'rows': lean('acs_sldl_5y2024.csv')},
}
out = {'note': 'size prototype only; documented values from BEA and ACS, ratios derived', 'sectors': G}
out.update(blocks)
with open(os.path.join(ST, 'compact_preview.json'), 'w', encoding='utf-8') as fh:
    json.dump(out, fh, separators=(',', ':'), ensure_ascii=False)
tot = 0
for k, v in blocks.items():
    s = size(v)
    tot += s
    cnt = len(v['rows']) if isinstance(v, dict) and 'rows' in v else len(v)
    print(f'{k:48s} {cnt:6d} records {s:9d} bytes')
print(f'{"TOTAL (all blocks)":48s} {"":6s}         {tot:9d} bytes')
print('sample state row:', json.dumps(srows[5]))
print('sample county row:', json.dumps(cfull[0]), json.dumps(clean_[0]))
