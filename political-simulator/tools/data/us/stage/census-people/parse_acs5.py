#!/usr/bin/env python3
"""ACS table-based summary file (2020-2024 5-year by default, or 2025 1-year) -> tidy per-level CSV.

Usage: python3 -I parse_acs5.py <raw_acs_dir> <stage_dir> [5y2024|1y2025]
Reads acsdt5y2024-<table>.dat (pipe-delimited, GEO_ID + E/M columns) and Geos20245YR.txt.
Writes acs5_2024_<level>.csv for us, state, county, cousub, place, cd, sldu, sldl.
All output columns are COUNTS or published medians (documented ACS estimates); ratios are
left to the builder so that nothing is derived twice.
"""
import csv, os, sys

RAW, OUT = sys.argv[1], sys.argv[2]
PROD = sys.argv[3] if len(sys.argv) > 3 else '5y2024'      # e.g. 5y2024 or 1y2025
YEAR, SPAN = PROD[2:], PROD[0]
LEVELS = {'010': 'us', '040': 'state', '050': 'county', '060': 'cousub', '160': 'place',
          '500': 'cd', '610': 'sldu', '620': 'sldl'}
JAM = {'-666666666', '-999999999', '-888888888', '-222222222', '-333333333', '-555555555', ''}

def S(*idx):  # sum of cells
    return ('sum', idx)
def R(a, b):  # inclusive range
    return ('sum', tuple(range(a, b + 1)))
def V(i):     # single published value (median etc.)
    return ('val', (i,))

# table -> list of (output column, spec). Cell numbers are the line numbers in the table shells.
SPEC = {
 'b01001': [('pop', S(1)), ('male', S(2)), ('age_0_4', S(3, 27)), ('age_5_17', S(4, 5, 6, 28, 29, 30)),
            ('age_18_24', S(7, 8, 9, 10, 31, 32, 33, 34)), ('age_25_34', S(11, 12, 35, 36)),
            ('age_35_44', S(13, 14, 37, 38)), ('age_45_54', S(15, 16, 39, 40)),
            ('age_55_64', S(17, 18, 19, 41, 42, 43)), ('age_65_74', S(20, 21, 22, 44, 45, 46)),
            ('age_75p', S(23, 24, 25, 47, 48, 49))],
 'b01002': [('median_age', V(1))],
 'b03002': [('nh_white', S(3)), ('nh_black', S(4)), ('nh_aian', S(5)), ('nh_asian', S(6)),
            ('nh_nhpi', S(7)), ('nh_other', S(8)), ('nh_multi', S(9)), ('hispanic', S(12))],
 'b15003': [('edu_pop25', S(1)), ('edu_hs', S(17, 18)), ('edu_somecol', S(19, 20, 21)),
            ('edu_ba', S(22)), ('edu_grad', S(23, 24, 25))],
 'b19013': [('med_hh_income', V(1)), ('med_hh_income_moe', ('moe', (1,)))],
 'b19301': [('per_capita_income', V(1))],
 'b19083': [('gini', V(1))],
 'c17002': [('pov_universe', S(1)), ('pov_below', S(2, 3)), ('pov_below_200', S(2, 3, 4, 5, 6, 7))],
 'b23025': [('pop16', S(1)), ('labor_force', S(2)), ('civ_labor_force', S(3)), ('employed', S(4)),
            ('unemployed', S(5)), ('armed_forces', S(6))],
 'c24050': [('emp_total', S(1)), ('ind_agri_mining', S(2)), ('ind_construction', S(3)),
            ('ind_manufacturing', S(4)), ('ind_wholesale', S(5)), ('ind_retail', S(6)),
            ('ind_transport_util', S(7)), ('ind_information', S(8)), ('ind_finance_re', S(9)),
            ('ind_prof_admin', S(10)), ('ind_edu_health', S(11)), ('ind_arts_food', S(12)),
            ('ind_other_services', S(13)), ('ind_public_admin', S(14)),
            ('occ_mgmt_prof', S(15)), ('occ_service', S(29)), ('occ_sales_office', S(43)),
            ('occ_natres_constr', S(57)), ('occ_prod_transport', S(71))],
 'b24080': [('cow_total', S(1)), ('cow_private_forprofit', S(3, 13)), ('cow_nonprofit', S(6, 16)),
            ('cow_local_gov', S(7, 17)), ('cow_state_gov', S(8, 18)), ('cow_federal_gov', S(9, 19)),
            ('cow_selfemp_uninc', S(10, 20))],
 'b05012': [('nativity_universe', S(1)), ('foreign_born', S(3))],
 'b05012pr': [('nativity_universe', S(1)), ('foreign_born', S(3))],
 'b05001': [('naturalized', S(5)), ('noncitizen', S(6))],
 'b05001pr': [('naturalized', S(5)), ('noncitizen', S(6))],
 'b21001': [('civ_pop18', S(1)), ('veterans', S(2))],
 'b27020': [('hi_universe', S(1)), ('uninsured', S(6, 12, 17)), ('public_coverage', S(5, 11, 16))],
 'b25001': [('housing_units', S(1))],
 'b25003': [('occupied_units', S(1)), ('owner_occ', S(2)), ('renter_occ', S(3))],
 'b25077': [('med_home_value', V(1))],
 'b25064': [('med_gross_rent', V(1))],
 'b29001': [('cvap', S(1)), ('cvap_18_29', S(2)), ('cvap_30_44', S(3)), ('cvap_45_64', S(4)), ('cvap_65p', S(5))],
 'c16001': [('pop5', S(1)), ('lang_english_only', S(2)), ('lang_spanish', S(3))],
 'b11001': [('households', S(1)), ('hh_family', S(2)), ('hh_married', S(3)), ('hh_alone', S(8))],
}
# sanity: label fragments that must be found at the given shell line (guards against layout drift)
CHECK = {('B03002', 12): 'Hispanic or Latino', ('B23025', 5): 'Unemployed',
         ('C24050', 14): 'Public administration', ('C24050', 71): 'Production, transportation',
         ('B24080', 19): 'Federal government', ('B27020', 17): 'No health insurance', ('B21001', 2): 'Veteran',
         ('C17002', 3): '.50 to .99', ('B25003', 3): 'Renter occupied', ('B29001', 5): '65 years and over',
         ('C16001', 3): 'Spanish', ('B11001', 8): 'living alone', ('B01001', 26): 'Female', ('B05012', 3): 'Foreign-born',
         ('B05001', 6): 'Not a U.S. citizen', ('B05001PR', 6): 'Not a U.S. citizen'}

def check_shells():
    seen = {}
    with open(os.path.join(RAW, 'ACS%s%sYR_Table_Shells.txt' % (YEAR, SPAN)), encoding='latin-1') as f:
        next(f)
        for line in f:
            p = line.rstrip('\n').split('|')
            seen[(p[0], int(float(p[1])))] = p[4]
    for k, frag in CHECK.items():
        assert frag in seen.get(k, ''), (k, frag, seen.get(k))
    # B15003 was renumbered between the 2024 and 2025 products (25 -> 23 lines): resolve its cells by label.
    lab = {v: k[1] for k, v in seen.items() if k[0] == 'B15003'}
    g = lambda *names: S(*[lab[n] for n in names])
    SPEC['b15003'] = [('edu_pop25', g('Total:')),
                      ('edu_hs', g('Regular high school diploma', 'GED or alternative credential')),
                      ('edu_somecol', g('Some college, less than 1 year', 'Some college, 1 or more years, no degree', "Associate's degree")),
                      ('edu_ba', g("Bachelor's degree")),
                      ('edu_grad', g("Master's degree", 'Professional school degree', 'Doctorate degree'))]

def main():
    check_shells()
    names = {}
    with open(os.path.join(RAW, 'Geos%s%sYR.txt' % (YEAR, SPAN)), encoding='latin-1') as f:
        hdr = next(f).rstrip('\n').split('|')
        gi, ni = hdr.index('GEO_ID'), hdr.index('NAME')
        for line in f:
            if line[9:12] in LEVELS or True:
                p = line.rstrip('\n').split('|')
                g = p[gi]
                if g[:3] in LEVELS and g[5:7] == '00':
                    names[g] = p[ni]
    data = {g: {} for g in names}
    cols = []
    for table, spec in SPEC.items():
        path = os.path.join(RAW, 'acsdt%s-%s.dat' % (PROD, table))
        n = 0
        with open(path, encoding='latin-1') as f:
            hdr = next(f).rstrip('\n').split('|')
            pos_e, pos_m = {}, {}
            for i, h in enumerate(hdr[1:], 1):
                kind, num = h.rsplit('_', 1)[1][0], int(h.rsplit('_', 1)[1][1:])
                (pos_e if kind == 'E' else pos_m)[num] = i
            for line in f:
                if line[:3] not in LEVELS or line[5:7] != '00':
                    continue
                p = line.rstrip('\n').split('|')
                d = data.get(p[0])
                if d is None:
                    continue
                n += 1
                for col, (kind, idx) in spec:
                    if kind == 'sum':
                        vals = [p[pos_e[i]] for i in idx]
                        d[col] = '' if any(v in JAM for v in vals) else str(sum(int(v) for v in vals))
                    elif kind == 'val':
                        v = p[pos_e[idx[0]]]
                        d[col] = '' if v in JAM else v
                    else:
                        v = p[pos_m[idx[0]]]
                        d[col] = '' if v in JAM else v
        for col, _ in spec:
            if col not in cols:
                cols.append(col)
        print('%-9s rows kept %6d' % (table, n), flush=True)
    os.makedirs(OUT, exist_ok=True)
    for lev, lname in LEVELS.items():
        rows = sorted(g for g in names if g[:3] == lev)
        if not rows:
            continue
        with open(os.path.join(OUT, 'acs%s_%s_%s.csv' % (SPAN, YEAR, lname)), 'w', newline='', encoding='utf-8') as f:
            w = csv.writer(f)
            w.writerow(['geo_id', 'geoid', 'name'] + cols)
            for g in rows:
                d = data[g]
                w.writerow([g, g.split('US', 1)[1], names[g]] + [d.get(c, '') for c in cols])
        print(lname, len(rows))

main()
