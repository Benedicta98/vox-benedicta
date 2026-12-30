#!/usr/bin/env python3
"""BEA regional accounts -> tidy state-level stage files.

usage: python3 -I parse_bea_state.py <raw/economy/bea dir with x_* extracted archives> <stage/economy dir>

Outputs (all documented BEA facts unless a column is marked "derived"):
  state_gdp_annual.csv          1963-2025  current-dollar GDP, real GDP, real growth (SIC 1963-1997, NAICS 1997-2025)
  state_gdp_industry_naics.csv  1997-2025  GDP by NAICS sector (current $M) + 9 broad groups (derived sums)
  state_gdp_industry_sic.csv    1963-1997  GDP by SIC division + 9 broad groups (derived, bridged mapping)
  state_income_annual.csv       1929-2025  personal income, population, per-capita income, components, employment, taxes
  state_prices.csv              2008-2025  regional price parities, implicit regional price deflator, real income
  state_gdp_quarterly.csv       2005Q1-2026Q3 real and current-dollar GDP (seasonally adjusted annual rates)
  state_transfers.csv           1929-2025  government transfer receipts by programme (Medicaid, Medicare, SNAP, UI...)
  state_pensions.csv            2000-2025  state and local government defined-benefit pension plans (funded ratio...)
  state_earnings_industry_hist.csv 1929-2025 earnings by place of work by industry division (sector history)
  state_public_payroll.csv      1998-2025  compensation of government employees (federal, military, state, local)
  state_profile_latest.csv/.json  one row per state + US for the latest year (compact-extract candidate)
  _checks_state.txt             row counts and sanity checks
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bea_common import Table, STATE_FIPS, BEA_REGION, is_state, fmt, write_csv  # noqa: E402

RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
P = lambda *a: os.path.join(RAW, *a)  # noqa: E731
checks = []


def log(s):
    print(s)
    checks.append(s)


def usps(f):
    return 'US' if f == '00000' else STATE_FIPS[f[:2]]


def pct(a, b):
    return None if a is None or b in (None, 0) else 100.0 * (a / b - 1.0)


# ---------------------------------------------------------------- tables
g1 = Table(P('x_SAGDP', 'SAGDP1__ALL_AREAS_1997_2025.csv'))
g2 = Table(P('x_SAGDP', 'SAGDP2__ALL_AREAS_1997_2025.csv'))
g9 = Table(P('x_SAGDP', 'SAGDP9__ALL_AREAS_1997_2025.csv'))
s2 = Table(P('x_SAGDP_SIC', 'SAGDP2S__ALL_AREAS_1963_1997.csv'))
s9 = Table(P('x_SAGDP_SIC', 'SAGDP9S__ALL_AREAS_1977_1997.csv'))
i1 = Table(P('x_SAINC', 'SAINC1__ALL_AREAS_1929_2025.csv'))
i4 = Table(P('x_SAINC', 'SAINC4__ALL_AREAS_1929_2025.csv'))
i35 = Table(P('x_SAINC', 'SAINC35__ALL_AREAS_1929_2025.csv'))
i50 = Table(P('x_SAINC', 'SAINC50__ALL_AREAS_1948_2025.csv'))
i51 = Table(P('x_SAINC', 'SAINC51__ALL_AREAS_1948_2025.csv'))
i70 = Table(P('x_SAINC', 'SAINC70__ALL_AREAS_2000_2025.csv'))
rpp = Table(P('x_SARPP', 'SARPP_STATE_2008_2025.csv'))
rpi = Table(P('x_SARPP', 'SARPI_STATE_2008_2025.csv'))
ipd = Table(P('x_SARPP', 'SAIRPD_STATE_2008_2025.csv'))
q1 = Table(P('x_SQGDP', 'SQGDP1__ALL_AREAS_2005_2026.csv'))
summ = Table(P('x_SASUMMARY', 'SASUMMARY__ALL_AREAS_1998_2025.csv'))

AREAS = ['00000'] + [f for f in g1.geos() if is_state(f)]
assert len(AREAS) == 52, len(AREAS)
for name, t in [('SAGDP1', g1), ('SAGDP2', g2), ('SAGDP2S', s2), ('SAINC1', i1), ('SAINC4', i4), ('SAINC35', i35),
                ('SAINC50', i50), ('SAINC51', i51), ('SAINC70', i70), ('SARPP', rpp), ('SQGDP1', q1), ('SASUMMARY', summ)]:
    log(f'{name}: periods {t.periods[0]}..{t.periods[-1]}; {t.last_updated}')

# ---------------------------------------------------------------- 1. GDP annual
rows = []
for f in AREAS:
    prev = None
    for y in s2.periods:  # SIC 1963-1997
        cur = s2.get(f, 1, y)
        real = s9.get(f, 1, y)
        rows.append([f, usps(f), y, 'SIC', fmt(cur, 1), fmt(real, 1), '1997' if real is not None else '',
                     fmt(pct(real, prev), 2)])
        prev = real
    prev = None
    for y in g1.periods:  # NAICS 1997-2025
        cur, real = g1.get(f, 3, y), g1.get(f, 1, y)
        rows.append([f, usps(f), y, 'NAICS', fmt(cur, 1), fmt(real, 1), '2017', fmt(pct(real, prev), 2)])
        prev = real
n = write_csv(os.path.join(OUT, 'state_gdp_annual.csv'),
              ['fips', 'usps', 'year', 'basis', 'gdp_cur_musd', 'gdp_real_musd', 'real_base_year', 'real_growth_pct'], rows)
log(f'state_gdp_annual.csv rows {n} (52 areas x (35 SIC + 29 NAICS years))')

# ---------------------------------------------------------------- 2. GDP by industry (NAICS)
DETAIL = [('ag', 3), ('farms', 4), ('mining', 6), ('oil_gas', 7), ('mining_ex_oil', 8), ('mining_support', 9),
          ('utilities', 10), ('construction', 11), ('manufacturing', 12), ('durable', 13), ('nondurable', 25),
          ('computer_electronic', 19), ('motor_vehicles', 21), ('food_bev_tobacco', 26), ('petroleum_coal', 31),
          ('chemical', 32), ('wholesale', 34), ('retail', 35), ('transport_warehousing', 36), ('information', 45),
          ('finance_insurance', 51), ('real_estate', 56), ('prof_sci_tech', 60), ('management', 64),
          ('admin_waste', 65), ('education', 69), ('health_social', 70), ('arts_recreation', 76),
          ('accommodation_food', 79), ('other_services', 82), ('government', 83), ('federal_civilian', 84),
          ('military', 85), ('state_local', 86)]
# 9 broad groups: documented components, the grouping itself is ours (derived)
GROUPS = [('g_agri', [3]), ('g_mining_energy', [6, 10]), ('g_construction', [11]), ('g_manufacturing', [12]),
          ('g_trade_transport', [34, 35, 36]), ('g_info_fin_prof', [45, 50, 59]), ('g_edu_health', [68]),
          ('g_leisure_other', [75, 82]), ('g_government', [83])]


def gsum(t, f, lines, y):
    vals = [t.get(f, ln, y) for ln in lines]
    return None if any(v is None for v in vals) else sum(vals)


rows, worst = [], 0.0
for f in AREAS:
    for y in g2.periods:
        tot = g2.get(f, 1, y)
        grp = [gsum(g2, f, ls, y) for _, ls in GROUPS]
        if all(v is not None for v in grp) and tot:
            worst = max(worst, abs(sum(grp) - tot) / tot)
        rows.append([f, usps(f), y, fmt(tot, 1)] + [fmt(g2.get(f, ln, y), 1) for _, ln in DETAIL] + [fmt(v, 1) for v in grp])
n = write_csv(os.path.join(OUT, 'state_gdp_industry_naics.csv'),
              ['fips', 'usps', 'year', 'total_musd'] + [k for k, _ in DETAIL] + [k for k, _ in GROUPS], rows)
log(f'state_gdp_industry_naics.csv rows {n}; max |sum(9 groups) - all-industry total| / total = {worst:.6f}')

# ---------------------------------------------------------------- 3. GDP by industry (SIC, 1963-1997)
SIC_DIV = [('sic_agri', 3), ('sic_mining', 6), ('sic_construction', 11), ('sic_manufacturing', 12),
           ('sic_transport_utilities', 36), ('sic_wholesale', 47), ('sic_retail', 48), ('sic_fire', 49),
           ('sic_services', 57), ('sic_government', 72), ('sic_oil_gas', 9), ('sic_coal', 8), ('sic_farms', 4),
           ('sic_motor_vehicles', 21), ('sic_federal_civilian', 73), ('sic_military', 74), ('sic_state_local', 75)]


def sic_groups(f, y):
    v = lambda ln: s2.get(f, ln, y)  # noqa: E731
    biz_other = None
    if v(60) is not None and v(70) is not None:
        biz_other = v(60) + v(70)
    elif v(78) is not None:
        biz_other = v(78)  # combined "business services and other services" (footnote 7)
    need = {
        'g_agri': [v(3)],
        'g_mining_energy': [v(6), v(46)],                       # mining + electric, gas, sanitary services
        'g_construction': [v(11)],
        'g_manufacturing': [v(12)],                              # includes printing and publishing (NAICS: information)
        'g_trade_transport': [v(47), v(48), v(37)],              # wholesale + retail + transportation
        'g_info_fin_prof': [v(49), v(45), biz_other, v(66)],     # FIRE + communications + business/other + legal
        'g_edu_health': [v(65), v(67), v(68)],                   # health + educational + social services
        'g_leisure_other': [v(58), v(59), v(61), v(62), v(63), v(64), v(69), v(71)],
        'g_government': [v(72)],
    }
    return [None if any(x is None for x in xs) else sum(xs) for xs in need.values()]


rows, worst, incomplete = [], 0.0, 0
for f in AREAS:
    for y in s2.periods:
        tot = s2.get(f, 1, y)
        grp = sic_groups(f, y)
        if all(x is not None for x in grp) and tot:
            worst = max(worst, abs(sum(grp) - tot) / tot)
        else:
            incomplete += 1
        rows.append([f, usps(f), y, fmt(tot, 1)] + [fmt(s2.get(f, ln, y), 1) for _, ln in SIC_DIV] + [fmt(x, 1) for x in grp])
n = write_csv(os.path.join(OUT, 'state_gdp_industry_sic.csv'),
              ['fips', 'usps', 'year', 'total_musd'] + [k for k, _ in SIC_DIV] + [k for k, _ in GROUPS], rows)
log(f'state_gdp_industry_sic.csv rows {n}; rows with an incomplete group {incomplete}; max group-sum deviation {worst:.6f}')

# ---------------------------------------------------------------- 4. income annual 1929-2025
rows = []
for f in AREAS:
    for y in i1.periods:
        k = lambda v: None if v is None else v / 1000.0  # thousands of dollars -> millions  # noqa: E731
        rows.append([f, usps(f), y, fmt(i1.get(f, 1, y), 1), fmt(i1.get(f, 2, y), 0), fmt(i1.get(f, 3, y), 0),
                     fmt(i4.get(f, 45, y), 1), fmt(i4.get(f, 46, y), 1), fmt(i4.get(f, 47, y), 1), fmt(i4.get(f, 12, y), 1),
                     fmt(i4.get(f, 50, y), 1), fmt(i4.get(f, 7010, y), 0), fmt(i4.get(f, 7020, y), 0),
                     fmt(i51.get(f, 51, y), 1), fmt(i51.get(f, 53, y), 0),
                     fmt(k(i50.get(f, 70, y)), 1), fmt(k(i50.get(f, 120, y)), 1), fmt(k(i50.get(f, 130, y)), 1),
                     fmt(k(i50.get(f, 180, y)), 1), fmt(k(i50.get(f, 230, y)), 1)])
n = write_csv(os.path.join(OUT, 'state_income_annual.csv'),
              ['fips', 'usps', 'year', 'personal_income_musd', 'population', 'pc_income_usd', 'net_earnings_musd',
               'div_int_rent_musd', 'transfers_musd', 'farm_income_musd', 'wages_musd', 'employment_jobs',
               'wage_salary_jobs', 'disposable_income_musd', 'pc_disposable_income_usd', 'pers_tax_federal_musd',
               'pers_tax_state_musd', 'pers_income_tax_state_musd', 'pers_tax_local_musd', 'pers_property_tax_sl_musd'], rows)
log(f'state_income_annual.csv rows {n} (52 x {len(i1.periods)} years; AK/HI empty before 1950, employment from 1969, '
    f'disposable income and taxes from 1948)')

# ---------------------------------------------------------------- 5. prices 2008-2025
rows = []
for f in AREAS:
    for y in rpp.periods:
        rows.append([f, usps(f), y] + [fmt(rpp.get(f, ln, y), 3) for ln in (1, 2, 3, 4, 5)] +
                    [fmt(ipd.get(f, 1, y), 3), fmt(rpi.get(f, 1, y), 1), fmt(rpi.get(f, 2, y), 0), fmt(rpi.get(f, 4, y), 0)])
n = write_csv(os.path.join(OUT, 'state_prices.csv'),
              ['fips', 'usps', 'year', 'rpp_all', 'rpp_goods', 'rpp_housing', 'rpp_utilities', 'rpp_other_services',
               'implicit_regional_price_deflator', 'real_personal_income_musd2017', 'real_pc_income_usd2017',
               'real_pc_pce_usd2017'], rows)
log(f'state_prices.csv rows {n}')

# ---------------------------------------------------------------- 6. quarterly GDP
rows = []
for f in AREAS:
    for p in q1.periods:
        rows.append([f, usps(f), p.replace(':', ''), fmt(q1.get(f, 1, p), 1), fmt(q1.get(f, 3, p), 1)])
n = write_csv(os.path.join(OUT, 'state_gdp_quarterly.csv'),
              ['fips', 'usps', 'quarter', 'gdp_real_musd2017_saar', 'gdp_cur_musd_saar'], rows)
log(f'state_gdp_quarterly.csv rows {n} ({q1.periods[0]}..{q1.periods[-1]})')

# ---------------------------------------------------------------- 7. transfers by programme
TR = [('transfers_total', 1000), ('from_governments', 2000), ('social_security', 2110), ('medicare', 2210),
      ('medicaid', 2221), ('ssi', 2310), ('eitc', 2320), ('snap', 2330), ('family_assistance', 2341),
      ('unemployment_insurance', 2400), ('veterans', 2500), ('education_training', 2600), ('refundable_tax_credits', 5000)]
rows = []
for f in AREAS:
    for y in i35.periods:
        rows.append([f, usps(f), y] + [fmt(None if i35.get(f, ln, y) is None else i35.get(f, ln, y) / 1000.0, 1) for _, ln in TR])
n = write_csv(os.path.join(OUT, 'state_transfers.csv'), ['fips', 'usps', 'year'] + [k + '_musd' for k, _ in TR], rows)
log(f'state_transfers.csv rows {n}')

# ---------------------------------------------------------------- 8. state & local pension plans
rows = []
for f in AREAS:
    for y in i70.periods:
        k = lambda ln: None if i70.get(f, ln, y) is None else i70.get(f, ln, y) / 1000.0  # noqa: E731
        rows.append([f, usps(f), y, fmt(k(29), 1), fmt(k(30), 1), fmt(k(31), 1), fmt(i70.get(f, 32, y), 1),
                     fmt(k(5), 1), fmt(k(20), 1)])
n = write_csv(os.path.join(OUT, 'state_pensions.csv'),
              ['fips', 'usps', 'year', 'benefit_entitlements_musd', 'plan_assets_musd', 'claims_on_employers_musd',
               'funded_ratio_pct', 'actual_employer_contributions_musd', 'benefit_payments_musd'], rows)
log(f'state_pensions.csv rows {n}')

# ---------------------------------------------------------------- 8b. earnings by industry 1929-2025 (sector history)
e_h = Table(P('x_SAINC', 'SAINC5H__ALL_AREAS_1929_1957.csv'))
e_s = Table(P('x_SAINC', 'SAINC5S__ALL_AREAS_1958_2001.csv'))
e_n = Table(P('x_SAINC', 'SAINC5N__ALL_AREAS_1998_2025.csv'))
c_n = Table(P('x_SAINC', 'SAINC6N__ALL_AREAS_1998_2025.csv'))
# ten SIC-division-like columns; for NAICS years the columns are bridged sums (derived, not continuous with SIC)
ECOLS = ['farm', 'agserv_forestry_fishing', 'mining', 'construction', 'manufacturing', 'transport_utilities', 'trade',
         'fire', 'services', 'government', 'federal_civilian', 'military', 'state_local']
EMAP = {
    'SIC-H': (e_h, {'farm': [81], 'agserv_forestry_fishing': [100], 'mining': [200], 'construction': [300],
                    'manufacturing': [400], 'transport_utilities': [500], 'trade': [600], 'fire': [700],
                    'services': [800], 'government': [900], 'federal_civilian': [910], 'military': [920],
                    'state_local': [930]}),
    'SIC': (e_s, {'farm': [81], 'agserv_forestry_fishing': [100], 'mining': [200], 'construction': [300],
                  'manufacturing': [400], 'transport_utilities': [500], 'trade': [610, 620], 'fire': [700],
                  'services': [800], 'government': [900], 'federal_civilian': [910], 'military': [920],
                  'state_local': [930]}),
    'NAICS': (e_n, {'farm': [81], 'agserv_forestry_fishing': [100], 'mining': [200], 'construction': [400],
                    'manufacturing': [500], 'transport_utilities': [300, 800], 'trade': [600, 700], 'fire': [1000, 1100],
                    'services': [900, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900], 'government': [2000],
                    'federal_civilian': [2001], 'military': [2002], 'state_local': [2010]}),
}
rows, blank = [], 0
for f in AREAS:
    for basis, (t, mp) in EMAP.items():
        for y in t.periods:
            tot = t.get(f, 35, y)
            vals = [gsum(t, f, mp[c], y) for c in ECOLS]
            blank += sum(1 for v in vals if v is None)
            rows.append([f, usps(f), y, basis, fmt(None if tot is None else tot / 1000.0, 1)] +
                        [fmt(None if v is None else v / 1000.0, 1) for v in vals])
n = write_csv(os.path.join(OUT, 'state_earnings_industry_hist.csv'),
              ['fips', 'usps', 'year', 'basis', 'earnings_total_musd'] + [c + '_musd' for c in ECOLS], rows)
log(f'state_earnings_industry_hist.csv rows {n} (1929-1957 SIC-H, 1958-2001 SIC, 1998-2025 NAICS bridged); blank cells {blank} '
    f'(AK/HI before 1950, suppressed (D) cells)')

rows = []
for f in AREAS:
    for y in c_n.periods:
        k = lambda ln: None if c_n.get(f, ln, y) is None else c_n.get(f, ln, y) / 1000.0  # noqa: E731
        rows.append([f, usps(f), y] + [fmt(k(ln), 1) for ln in (1, 2000, 2001, 2002, 2010, 2011, 2012)] + [fmt(c_n.get(f, 9, y), 0)])
n = write_csv(os.path.join(OUT, 'state_public_payroll.csv'),
              ['fips', 'usps', 'year', 'compensation_total_musd', 'government_musd', 'federal_civilian_musd', 'military_musd',
               'state_local_musd', 'state_government_musd', 'local_government_musd', 'avg_compensation_per_job_usd'], rows)
log(f'state_public_payroll.csv rows {n} (SAINC6N compensation of employees, 1998-2025)')

# ---------------------------------------------------------------- 9. latest-year profile
Y = g1.periods[-1]
Yi = int(Y)
LQ = q1.periods[-1]
us_tot = g2.get('00000', 1, Y)
us_share = [gsum(g2, '00000', ls, Y) / us_tot for _, ls in GROUPS]


def cagr(t, f, line, y0, y1):
    a, b = t.get(f, line, y0), t.get(f, line, y1)
    return None if not a or b is None else 100.0 * ((b / a) ** (1.0 / (y1 - y0)) - 1.0)


def rnd(v, nd):
    return None if v is None else round(v, nd)


prof = []
for f in AREAS:
    tot = g2.get(f, 1, Y)
    grp = [gsum(g2, f, ls, Y) for _, ls in GROUPS]
    shares = [None if v is None else v / tot for v in grp]
    lq = [None if s is None else s / u for s, u in zip(shares, us_share)]
    top = max(range(9), key=lambda i: shares[i] or 0)
    spec = max(range(9), key=lambda i: lq[i] or 0)
    pop = i1.get(f, 2, Y)
    pi = i1.get(f, 1, Y)
    real_hist = [g1.get(f, 1, y) for y in g1.periods]
    growth_hist = [rnd(pct(b, a), 2) for a, b in zip(real_hist, real_hist[1:])]
    prof.append({
        'fips': f[:2], 'usps': usps(f), 'name': g1.names[f], 'bea_region': BEA_REGION.get(g1.regions[f], ''),
        'year': Yi,
        'gdp_cur_musd': rnd(g1.get(f, 3, Y), 0), 'gdp_real_musd2017': rnd(g1.get(f, 1, Y), 0),
        'gdp_cur_musd_saar_' + LQ.replace(':', ''): rnd(q1.get(f, 3, LQ), 0),
        'gdp_real_musd2017_saar_' + LQ.replace(':', ''): rnd(q1.get(f, 1, LQ), 0),
        'gdp_share_of_us_pct': rnd(100.0 * g1.get(f, 3, Y) / g1.get('00000', 3, Y), 3),
        'gdp_pc_usd': rnd(1e6 * g1.get(f, 3, Y) / pop, 0),
        'real_growth_1y_pct': rnd(pct(g1.get(f, 1, Y), g1.get(f, 1, Yi - 1)), 2),
        'real_growth_5y_cagr_pct': rnd(cagr(g1, f, 1, Yi - 5, Yi), 2),
        'real_growth_10y_cagr_pct': rnd(cagr(g1, f, 1, Yi - 10, Yi), 2),
        'real_growth_1997_2025_cagr_pct': rnd(cagr(g1, f, 1, 1997, Yi), 2),
        'real_growth_by_year_1998_' + Y: growth_hist,
        'population': rnd(pop, 0), 'personal_income_musd': rnd(pi, 0), 'pc_income_usd': rnd(i1.get(f, 3, Y), 0),
        'pc_disposable_income_usd': rnd(i51.get(f, 53, Y), 0),
        'rpp_all': rnd(rpp.get(f, 1, Y), 1), 'rpp_housing': rnd(rpp.get(f, 3, Y), 1),
        'real_pc_income_usd2017': rnd(rpi.get(f, 2, Y), 0),
        'employment_jobs': rnd(i4.get(f, 7010, Y), 0), 'wage_salary_jobs': rnd(i4.get(f, 7020, Y), 0),
        'jobs_per_100_residents': rnd(100.0 * i4.get(f, 7010, Y) / pop, 1),
        'transfers_share_of_income_pct': rnd(100.0 * i4.get(f, 47, Y) / pi, 1),
        'farm_income_share_pct': rnd(100.0 * i4.get(f, 12, Y) / pi, 2),
        'medicaid_musd': rnd(i35.get(f, 2221, Y) / 1000.0, 0), 'medicare_musd': rnd(i35.get(f, 2210, Y) / 1000.0, 0),
        'social_security_musd': rnd(i35.get(f, 2110, Y) / 1000.0, 0), 'snap_musd': rnd(i35.get(f, 2330, Y) / 1000.0, 0),
        'unemployment_insurance_musd': rnd(i35.get(f, 2400, Y) / 1000.0, 0),
        'pers_tax_state_musd': rnd(i50.get(f, 120, Y) / 1000.0, 0),
        'pers_income_tax_state_musd': rnd(i50.get(f, 130, Y) / 1000.0, 0),
        'pers_tax_local_musd': rnd(i50.get(f, 180, Y) / 1000.0, 0),
        'pers_tax_federal_musd': rnd(i50.get(f, 70, Y) / 1000.0, 0),
        'topi_musd': rnd(g1.get(f, 7, Y), 0), 'subsidies_musd': rnd(g1.get(f, 8, Y), 0),
        'compensation_share_of_gdp_pct': rnd(100.0 * g1.get(f, 4, Y) / g1.get(f, 3, Y), 1),
        'state_gov_payroll_musd': rnd(None if c_n.get(f, 2011, Y) is None else c_n.get(f, 2011, Y) / 1000.0, 0),
        'local_gov_payroll_musd': rnd(None if c_n.get(f, 2012, Y) is None else c_n.get(f, 2012, Y) / 1000.0, 0),
        'state_local_gov_payroll_musd': rnd(None if c_n.get(f, 2010, Y) is None else c_n.get(f, 2010, Y) / 1000.0, 0),
        'pension_funded_ratio_pct': rnd(i70.get(f, 32, Y), 1),
        'pension_unfunded_musd': rnd((i70.get(f, 29, Y) - i70.get(f, 30, Y)) / 1000.0, 0),
        'sector_share_pct': {k[2:]: rnd(100.0 * s, 2) for (k, _), s in zip(GROUPS, shares)},
        'sector_lq': {k[2:]: rnd(v, 2) for (k, _), v in zip(GROUPS, lq)},
        'top_sector': GROUPS[top][0][2:], 'specialisation_sector': GROUPS[spec][0][2:],
        'oil_gas_share_pct': rnd(100.0 * (g2.get(f, 7, Y) or 0) / tot, 2),
        'federal_gov_share_pct': rnd(100.0 * ((g2.get(f, 84, Y) or 0) + (g2.get(f, 85, Y) or 0)) / tot, 2),
        'state_local_gov_share_pct': rnd(100.0 * (g2.get(f, 86, Y) or 0) / tot, 2),
        'finance_share_pct': rnd(100.0 * (g2.get(f, 51, Y) or 0) / tot, 2),
        'real_estate_share_pct': rnd(100.0 * (g2.get(f, 56, Y) or 0) / tot, 2),
        'information_share_pct': rnd(100.0 * (g2.get(f, 45, Y) or 0) / tot, 2),
        'health_share_pct': rnd(100.0 * (g2.get(f, 70, Y) or 0) / tot, 2),
    })
with open(os.path.join(OUT, 'state_profile_latest.json'), 'w', encoding='utf-8') as fh:
    json.dump({'source': 'U.S. Bureau of Economic Analysis, Regional Economic Accounts (apps.bea.gov/regional/zip)',
               'vintage': {'SAGDP': g1.last_updated, 'SAINC': i1.last_updated, 'SARPP': rpp.last_updated,
                           'SQGDP': q1.last_updated},
               'derived_fields': ['gdp_share_of_us_pct', 'gdp_pc_usd', 'real_growth_*', 'jobs_per_100_residents',
                                  '*_share_*', 'sector_share_pct', 'sector_lq', 'top_sector', 'specialisation_sector',
                                  'pension_unfunded_musd'],
               'rows': prof}, fh, indent=1)
flat_keys = [k for k in prof[0] if not isinstance(prof[0][k], (dict, list))]
rows = []
for p in prof:
    rows.append([p[k] if p[k] is not None else '' for k in flat_keys] +
                [p['sector_share_pct'][k[2:]] for k, _ in GROUPS] + [p['sector_lq'][k[2:]] for k, _ in GROUPS])
n = write_csv(os.path.join(OUT, 'state_profile_latest.csv'),
              flat_keys + ['share_' + k[2:] for k, _ in GROUPS] + ['lq_' + k[2:] for k, _ in GROUPS], rows)
log(f'state_profile_latest.csv/.json rows {n} (US + 50 states + DC), year {Y}, latest quarter {LQ}')

# ---------------------------------------------------------------- sanity checks
st = [p for p in prof if p['usps'] != 'US']
us = prof[0]
ssum = sum(p['gdp_cur_musd'] for p in st)
log(f'CHECK GDP {Y}: US {us["gdp_cur_musd"]:.0f} $M; sum of 51 = {ssum:.0f} $M; difference {us["gdp_cur_musd"] - ssum:.0f} $M '
    f'(BEA: overseas activity, SAGDP2 line 100 = {g2.get("00000", 100, Y)})')
psum = sum(p['population'] for p in st)
log(f'CHECK population {Y}: US {us["population"]:.0f}; sum of 51 = {psum:.0f}; diff {us["population"] - psum:.0f}')
isum = sum(p['personal_income_musd'] for p in st)
log(f'CHECK personal income {Y}: US {us["personal_income_musd"]:.0f} $M; sum of 51 = {isum:.0f}; diff {us["personal_income_musd"] - isum:.0f}')
log(f'CHECK per-capita income {Y}: US {us["pc_income_usd"]}, recomputed {1e6 * us["personal_income_musd"] / us["population"]:.0f}')
log(f'CHECK SASUMMARY vs SAGDP1 US GDP {Y}: {summ.get("00000", 4, Y)} vs {g1.get("00000", 3, Y)}; '
    f'employment SASUMMARY {summ.get("00000", 15, Y)} vs SAINC4 {i4.get("00000", 7010, Y)}')
log(f'CHECK US real growth: ' + ', '.join(f'{y}:{pct(g1.get("00000", 1, y), g1.get("00000", 1, int(y) - 1)):.2f}' for y in g1.periods[-8:]))
log(f'CHECK 1997 overlap, US current GDP: SIC {s2.get("00000", 1, 1997)} vs NAICS {g1.get("00000", 3, 1997)} (series are not continuous)')
top5 = sorted(st, key=lambda p: -p['gdp_cur_musd'])[:5]
log('TOP5 GDP ' + Y + ': ' + ', '.join(f'{p["usps"]} {p["gdp_cur_musd"] / 1e6:.3f} tn' for p in top5))
log('PC income max/min: ' + ', '.join(f'{p["usps"]} {p["pc_income_usd"]:.0f}' for p in sorted(st, key=lambda p: -p['pc_income_usd'])[:3] + sorted(st, key=lambda p: p['pc_income_usd'])[:3]))
log('RPP max/min: ' + ', '.join(f'{p["usps"]} {p["rpp_all"]}' for p in sorted(st, key=lambda p: -p['rpp_all'])[:3] + sorted(st, key=lambda p: p['rpp_all'])[:3]))
log('US sector shares %: ' + json.dumps(us['sector_share_pct']))
log('specialisation counts: ' + json.dumps({k: sum(1 for p in st if p['specialisation_sector'] == k) for k in sorted({p['specialisation_sector'] for p in st})}))
log('top-sector counts: ' + json.dumps({k: sum(1 for p in st if p['top_sector'] == k) for k in sorted({p['top_sector'] for p in st})}))
with open(os.path.join(OUT, '_checks_state.txt'), 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(checks) + '\n')
