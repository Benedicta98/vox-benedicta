"""OMB Historical Tables (FY2027 Budget) CSV grids -> federal_budget_timeseries.json, federal_budget_annual.csv, debt_limit_history.csv
Usage: python3 -I parse_omb.py <stage_dir>   (expects <stage_dir>/omb_csv/ from omb_dump.py)"""
import sys, csv, json, re
S = sys.argv[1]; D = f'{S}/omb_csv'
def grid(n): return list(csv.reader(open(f'{D}/{n}.csv')))
def val(c):
    c = str(c).strip()
    if c in ('', '..........', '*', '-*', 'N/A') or set(c) <= {'.'}: return None
    try: return float(c)
    except ValueError: return None
def yr(c):
    """'2026 estimate' -> ('2026', True); 'TQ' -> ('TQ', False); '1789-1849' -> None"""
    c = str(c).strip(); m = re.match(r'^(\d{4})(\.0)?(\s+estimate)?$', c)
    if m: return m.group(1), bool(m.group(3))
    if c == 'TQ': return 'TQ', False
    return None
Y = {}   # fiscal year -> dict
EST = set()
def put(y, k, v):
    if v is not None: Y.setdefault(y, {})[k] = v
def rows_table(name, cols):
    """tables with fiscal years down the rows; cols = {col_index: key}"""
    n = 0
    for r in grid(name):
        t = yr(r[0]) if r else None
        if not t: continue
        if t[1]: EST.add(t[0])
        for i, k in cols.items():
            if i < len(r): put(t[0], k, val(r[i]))
        n += 1
    return n
def cols_table(name, labels, section_end=None):
    """tables with fiscal years across the columns; labels = {row label (first match after start): key}"""
    g = grid(name); hdr = next(r for r in g if sum(1 for c in r if yr(c)) > 10)
    ycols = [(i, yr(c)) for i, c in enumerate(hdr) if yr(c)]
    seen = set(); n = 0
    for r in g:
        lab = re.sub(r'\s+', ' ', str(r[0])).strip()
        if section_end and lab.startswith(section_end): break
        if lab in labels and lab not in seen:
            seen.add(lab); n += 1
            for i, (y, est) in ycols:
                if est: EST.add(y)
                put(y, labels[lab], val(r[i]))
    missing = set(labels) - seen
    if missing: print('  !! labels not found in', name, missing)
    return n
print('T1.1 rows', rows_table('hist01z1', {1: 'receipts_m', 2: 'outlays_m', 3: 'surplus_m', 4: 'on_budget_receipts_m', 5: 'on_budget_outlays_m', 6: 'on_budget_surplus_m', 7: 'off_budget_receipts_m', 8: 'off_budget_outlays_m', 9: 'off_budget_surplus_m'}))
print('T1.2 rows', rows_table('hist01z2', {1: 'gdp_bn', 2: 'receipts_pct_gdp', 3: 'outlays_pct_gdp', 4: 'surplus_pct_gdp'}))
print('T2.1 rows', rows_table('hist02z1', {1: 'rcpt_individual_income_m', 2: 'rcpt_corporate_income_m', 3: 'rcpt_social_insurance_m', 6: 'rcpt_excise_m', 7: 'rcpt_other_m', 8: 'rcpt_total_m'}))
print('T7.1 rows', rows_table('hist07z1', {1: 'debt_gross_m', 2: 'debt_held_by_gov_accounts_m', 3: 'debt_held_by_public_m', 4: 'debt_held_by_fed_reserve_m', 6: 'debt_gross_pct_gdp', 8: 'debt_public_pct_gdp'}))
print('T8.1 rows', rows_table('hist08z1', {1: 'bea_total_outlays_bn', 2: 'bea_discretionary_bn', 3: 'bea_disc_defense_bn', 4: 'bea_disc_nondefense_bn', 6: 'bea_mandatory_bn', 8: 'bea_social_security_bn', 9: 'bea_medicare_bn', 10: 'bea_medicaid_bn',
                                           11: 'bea_other_means_tested_bn', 12: 'bea_other_mandatory_bn', 13: 'bea_undistributed_offsetting_receipts_bn', 14: 'bea_net_interest_bn'}))
print('T10.1 rows', rows_table('hist10z1', {1: 'gdp_bn_t10', 2: 'gdp_price_index_fy2017'}))
print('T12.1 rows', rows_table('hist12z1', {1: 'grants_state_local_m', 2: 'grants_payments_for_individuals_m', 9: 'grants_pct_outlays', 13: 'grants_pct_gdp'}))
print('T14.2 rows', rows_table('hist14z2', {1: 'total_gov_expenditures_bn', 6: 'state_local_expenditures_own_sources_bn'}))
print('T16.1 rows', rows_table('hist16z1', {1: 'fte_exec_branch_thousands', 2: 'fte_defense_civilian_thousands', 3: 'fte_civilian_agencies_thousands'}))
F31 = {'National Defense': 'fn_national_defense_m', 'Human resources': 'fn_human_resources_m', 'Education, Training, Employment, and Social Services': 'fn_education_training_m', 'Health': 'fn_health_m', 'Medicare': 'fn_medicare_m',
       'Income Security': 'fn_income_security_m', 'Social Security': 'fn_social_security_m', 'Veterans Benefits and Services': 'fn_veterans_m', 'Physical resources': 'fn_physical_resources_m', 'Energy': 'fn_energy_m',
       'Natural Resources and Environment': 'fn_natural_resources_m', 'Commerce and Housing Credit': 'fn_commerce_housing_m', 'Transportation': 'fn_transportation_m', 'Community and Regional Development': 'fn_community_dev_m',
       'Net interest': 'fn_net_interest_m', 'Other functions': 'fn_other_functions_m', 'International Affairs': 'fn_international_affairs_m', 'General Science, Space, and Technology': 'fn_science_space_m', 'Agriculture': 'fn_agriculture_m',
       'Administration of Justice': 'fn_justice_m', 'General Government': 'fn_general_government_m', 'Undistributed offsetting receipts': 'fn_undistributed_offsetting_receipts_m', 'Total, Federal outlays': 'fn_total_outlays_m'}
print('T3.1 series', cols_table('hist03z1', F31, section_end='As percentages of outlays'))
g = grid('hist04z1'); hdr = next(r for r in g if sum(1 for c in r if yr(c)) > 10); ycols = [(i, yr(c)) for i, c in enumerate(hdr) if yr(c)]
agency = {}
for r in g:
    lab = re.sub(r'\s+', ' ', str(r[0])).strip()
    if lab and not lab.startswith(('Table', '(in ', 'Department or other unit', '*', 'Note', '(On-budget)', '(Off-budget)')) and any(val(r[i]) is not None for i, _ in ycols):
        agency[lab] = {y: val(r[i]) for i, (y, e) in ycols if val(r[i]) is not None}
print('T4.1 agencies', len(agency))
# ---- debt limit history (T7.3)
dl = []; cur = None
for r in grid('hist07z3')[3:]:
    if not any(str(c).strip() for c in r): continue
    if str(r[0]).strip().startswith(('Note', '(', '*')): continue
    if str(r[0]).strip(): cur = (str(r[0]).strip(), str(r[1]).strip())
    if cur: dl.append({'statute': cur[0], 'date': cur[1], 'description': re.sub(r'\s+', ' ', str(r[2])).strip(), 'limit_bn': val(r[3])})
with open(f'{S}/debt_limit_history.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=['statute', 'date', 'description', 'limit_bn']); w.writeheader(); w.writerows(dl)
print('T7.3 debt-limit rows', len(dl), '| suspensions', sum('uspended' in d['description'] for d in dl), '| last', dl[-1])
# ---- write
keys = sorted({k for v in Y.values() for k in v})
order = sorted(Y, key=lambda y: (1976.5 if y == 'TQ' else int(y)))
with open(f'{S}/federal_budget_annual.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['fiscal_year', 'is_estimate'] + keys)
    for y in order: w.writerow([y, int(y in EST)] + [Y[y].get(k, '') for k in keys])
json.dump({'source': 'OMB Historical Tables, Budget of the U.S. Government FY2027 (published April 2026): https://www.whitehouse.gov/omb/information-resources/budget/historical-tables/',
           'units': {'_m': 'millions of current dollars', '_bn': 'billions of current dollars', '_pct_gdp': 'percent of GDP', 'fte_*': 'thousands of FTE'},
           'notes': 'Fiscal year ends 30 Sep since FY1977 (30 Jun before); TQ = transition quarter Jul-Sep 1976. Years flagged in estimates are Administration projections, not outturns. T1.1 pre-1901 values are multi-year aggregates and are omitted here.',
           'estimates': sorted(EST), 'by_fiscal_year': {y: Y[y] for y in order}, 'outlays_by_agency_m': agency}, open(f'{S}/federal_budget_timeseries.json', 'w'), indent=0)
# ---- sanity
def chk(msg, ok): print(('  OK  ' if ok else '  FAIL ') + msg)
print('fiscal years', len(order), order[0], '..', order[-1], '| estimates', sorted(EST))
y = Y['2025']; print('  FY2025 actual: receipts', y['receipts_m'], 'outlays', y['outlays_m'], 'surplus', y['surplus_m'], '| GDP bn', y['gdp_bn'], '| debt public m', y['debt_held_by_public_m'])
bad = [k for k in order if 'receipts_m' in Y[k] and abs(Y[k]['receipts_m'] - Y[k]['outlays_m'] - Y[k].get('surplus_m', 0)) > 1.5]  # '*' (under $500 thousand) parses as missing
chk(f'T1.1 receipts - outlays = surplus for all years (violations: {bad})', not bad)
bad = [k for k in order if 'rcpt_total_m' in Y[k] and 'receipts_m' in Y[k] and abs(Y[k]['rcpt_total_m'] - Y[k]['receipts_m']) > 1.5]
chk(f'T2.1 total receipts = T1.1 receipts 1934-2025 (violations: {bad})', not bad)
bad = [k for k in order if 'fn_total_outlays_m' in Y[k] and 'outlays_m' in Y[k] and abs(Y[k]['fn_total_outlays_m'] - Y[k]['outlays_m']) > 1.5]
chk(f'T3.1 total outlays = T1.1 outlays 1940-2025 (violations: {bad})', not bad)
SUP = ['fn_national_defense_m', 'fn_human_resources_m', 'fn_physical_resources_m', 'fn_net_interest_m', 'fn_other_functions_m', 'fn_undistributed_offsetting_receipts_m']
bad = [k for k in order if 'fn_total_outlays_m' in Y[k] and abs(sum(Y[k].get(s, 0) for s in SUP) - Y[k]['fn_total_outlays_m']) > 3]
chk(f'T3.1 six superfunctions sum to total (violations: {bad})', not bad)
bad = [k for k in order if 'bea_total_outlays_bn' in Y[k] and 'outlays_m' in Y[k] and abs(Y[k]['bea_total_outlays_bn'] * 1000 - Y[k]['outlays_m']) > 60]
chk(f'T8.1 total outlays (bn) = T1.1 outlays 1962-2025 (violations: {bad})', not bad)
bad = [k for k in order if 'bea_total_outlays_bn' in Y[k] and abs(Y[k]['bea_discretionary_bn'] + Y[k]['bea_mandatory_bn'] + Y[k]['bea_net_interest_bn'] - Y[k]['bea_total_outlays_bn']) > 0.25]
chk(f'T8.1 discretionary + mandatory + net interest = total (violations: {bad})', not bad)
bad = [k for k in order if k in agency.get('Total outlays', {}) and 'outlays_m' in Y[k] and abs(agency['Total outlays'][k] - Y[k]['outlays_m']) > 1.5]
chk(f'T4.1 total outlays = T1.1 outlays 1962-2025 (violations: {bad})', not bad)
