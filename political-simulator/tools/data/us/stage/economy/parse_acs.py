#!/usr/bin/env python3
"""ACS table-based summary files (pipe-delimited .dat, one file per table, all geographies) -> tidy economic
indicators per geography level.

usage: python3 -I parse_acs.py <vintage: 1y2025 | 5y2024> <out dir> <geos file> <dir> [<dir> ...]
  <dir>...  directories searched (in order) for acsdt<vintage>-<table>.dat

File format: header "GEO_ID|B19083_E001|B19083_M001|..." (E = estimate, M = margin of error, 90 % level).
GEO_ID = 3-digit summary level + 2-char variant + 2-char component + "US" + code. Used here:
  0100000US nation, 0400000US state (incl. DC 11, PR 72), 0500000US county, 1600000US place,
  5001900US congressional district (119th Congress), 610U900US / 620L900US state legislative district upper / lower.
Negative values (-666666666 etc.) are Census "jam" values = estimate not available.
All outputs are documented ACS estimates; ratios (rates, shares) are computed here from the published counts.
"""
import csv
import os
import sys

VINT, OUT, GEOS = sys.argv[1], sys.argv[2], sys.argv[3]
DIRS = sys.argv[4:]
os.makedirs(OUT, exist_ok=True)
LEVELS = {'0100000US': 'nation', '0400000US': 'state', '0500000US': 'county', '1600000US': 'place',
          '5001900US': 'cd119', '610U900US': 'sldu', '620L900US': 'sldl'}
if VINT.startswith('1y'):
    LEVELS = {k: v for k, v in LEVELS.items() if v in ('nation', 'state', 'county', 'cd119', 'place')}
TABLES = ['b19013', 'b19301', 'b19083', 'b23025', 'c17002', 'c24030', 'b24080', 'b25003', 'b25064', 'b25077', 'b27010']
checks = []


def log(s):
    print(s)
    checks.append(s)


def find(table):
    for d in DIRS:
        p = os.path.join(d, f'acsdt{VINT}-{table}.dat')
        if os.path.exists(p):
            return p
    return None


data = {}  # geo_id -> {var: value}
used = {}
for t in TABLES:
    p = find(t)
    if not p:
        log(f'table {t}: not present for {VINT} (skipped)')
        continue
    used[t] = p
    with open(p, encoding='utf-8', errors='replace') as fh:
        hdr = fh.readline().rstrip('\n').split('|')
        est = [(i, h) for i, h in enumerate(hdr) if '_E' in h]
        n = 0
        for line in fh:
            if line[:9] not in LEVELS:
                continue
            r = line.rstrip('\n').split('|')
            d = data.setdefault(r[0], {})
            for i, h in est:
                try:
                    x = float(r[i])
                except (ValueError, IndexError):
                    x = None
                d[h] = None if x is None or x < 0 else x
            n += 1
    log(f'table {t}: {os.path.getsize(p)} bytes, {n} rows kept, {len(est)} estimate columns  <- {p}')

names = {}
with open(GEOS, encoding='utf-8', errors='replace') as fh:
    hdr = fh.readline().rstrip('\n').split('|')
    gi, ni = hdr.index('GEO_ID'), hdr.index('NAME')
    for line in fh:
        r = line.rstrip('\n').split('|')
        if len(r) > ni and r[gi][:9] in LEVELS:
            names[r[gi]] = r[ni]


def s(d, t, *cells):
    vals = [d.get(f'{t}_E{c:03d}') for c in cells]
    return None if any(v is None for v in vals) else sum(vals)


def ratio(a, b, k=100.0):
    return None if a is None or not b else k * a / b


def f(v, nd=0):
    if v is None:
        return ''
    return str(int(round(v))) if nd == 0 else f'{v:.{nd}f}'


# C24030: male cells 3..28, female = male + 27
IND = {'agri': [4], 'mining': [5], 'construction': [6], 'manufacturing': [7], 'wholesale': [8], 'retail': [9],
       'transport_warehousing': [11], 'utilities': [12], 'information': [13], 'finance_insurance': [15],
       'real_estate': [16], 'prof_sci_tech': [18], 'management': [19], 'admin_waste': [20], 'education': [22],
       'health_social': [23], 'arts_recreation': [25], 'accommodation_food': [26], 'other_services': [27],
       'public_admin': [28]}
GROUPS = {'agri': ['agri'], 'mining_energy': ['mining', 'utilities'], 'construction': ['construction'],
          'manufacturing': ['manufacturing'], 'trade_transport': ['wholesale', 'retail', 'transport_warehousing'],
          'info_fin_prof': ['information', 'finance_insurance', 'real_estate', 'prof_sci_tech', 'management', 'admin_waste'],
          'edu_health': ['education', 'health_social'], 'leisure_other': ['arts_recreation', 'accommodation_food', 'other_services'],
          'government': ['public_admin']}
HDR = ['geoid', 'name', 'median_hh_income_usd', 'pc_income_usd', 'gini', 'pop16plus', 'labor_force', 'civ_labor_force',
       'employed', 'unemployed', 'unemp_rate_pct', 'lfpr_pct', 'emp_pop_ratio_pct', 'poverty_universe', 'poverty_rate_pct',
       'below_150pct_poverty_pct', 'median_home_value_usd', 'median_gross_rent_usd', 'occupied_units', 'homeownership_pct',
       'uninsured_pct', 'gov_worker_pct', 'federal_worker_pct', 'state_worker_pct', 'local_worker_pct', 'self_employed_pct',
       'civ_employed_ind'] + ['emp_' + k for k in IND] + ['empshare_' + k for k in GROUPS] + ['emp_top_group', 'emp_specialisation_group']


def indicators(d):
    out = {}
    out['median_hh_income_usd'] = d.get('B19013_E001')
    out['pc_income_usd'] = d.get('B19301_E001')
    out['gini'] = d.get('B19083_E001')
    p16, lf, clf, emp, un = (d.get(f'B23025_E00{i}') for i in (1, 2, 3, 4, 5))
    out.update(pop16plus=p16, labor_force=lf, civ_labor_force=clf, employed=emp, unemployed=un,
               unemp_rate_pct=ratio(un, clf), lfpr_pct=ratio(lf, p16), emp_pop_ratio_pct=ratio(emp, p16))
    pu = d.get('C17002_E001')
    out.update(poverty_universe=pu, poverty_rate_pct=ratio(s(d, 'C17002', 2, 3), pu),
               below_150pct_poverty_pct=ratio(s(d, 'C17002', 2, 3, 4, 5), pu))
    out['median_home_value_usd'] = d.get('B25077_E001')
    out['median_gross_rent_usd'] = d.get('B25064_E001')
    out['occupied_units'] = d.get('B25003_E001')
    out['homeownership_pct'] = ratio(d.get('B25003_E002'), d.get('B25003_E001'))
    out['uninsured_pct'] = ratio(s(d, 'B27010', 17, 33, 50, 66), d.get('B27010_E001'))
    cw = d.get('B24080_E001')
    out['gov_worker_pct'] = ratio(s(d, 'B24080', 7, 8, 9, 17, 18, 19), cw)
    out['federal_worker_pct'] = ratio(s(d, 'B24080', 9, 19), cw)
    out['state_worker_pct'] = ratio(s(d, 'B24080', 8, 18), cw)
    out['local_worker_pct'] = ratio(s(d, 'B24080', 7, 17), cw)
    out['self_employed_pct'] = ratio(s(d, 'B24080', 5, 10, 15, 20), cw)
    tot = d.get('C24030_E001')
    out['civ_employed_ind'] = tot
    ind = {k: s(d, 'C24030', *(c + [x + 27 for x in c])) for k, c in IND.items()}
    for k, v in ind.items():
        out['emp_' + k] = v
    return out, ind, tot


by_level = {v: [] for v in LEVELS.values()}
for gid in sorted(data):
    by_level[LEVELS[gid[:9]]].append(gid)
nat = data.get('0100000US', {})
_, nat_ind, nat_tot = indicators(nat)
nat_share = {g: (sum(nat_ind[k] for k in ks) / nat_tot if nat_tot and all(nat_ind[k] is not None for k in ks) else None)
             for g, ks in GROUPS.items()}
ND = {'gini': 4, 'unemp_rate_pct': 2, 'lfpr_pct': 2, 'emp_pop_ratio_pct': 2, 'poverty_rate_pct': 2, 'below_150pct_poverty_pct': 2,
      'homeownership_pct': 2, 'uninsured_pct': 2, 'gov_worker_pct': 2, 'federal_worker_pct': 2, 'state_worker_pct': 2,
      'local_worker_pct': 2, 'self_employed_pct': 2}
summary = {}
for level, gids in by_level.items():
    rows = []
    for gid in gids:
        out, ind, tot = indicators(data[gid])
        shares = {}
        for g, ks in GROUPS.items():
            vals = [ind[k] for k in ks]
            shares[g] = None if tot in (None, 0) or any(v is None for v in vals) else sum(vals) / tot
        known = {g: v for g, v in shares.items() if v is not None}
        top = max(known, key=known.get) if known else ''
        lq = {g: v / nat_share[g] for g, v in known.items() if nat_share.get(g)}
        spec = max(lq, key=lq.get) if lq else ''
        row = [gid[9:], names.get(gid, '')]
        for h in HDR[2:27 + len(IND)]:
            row.append(f(out.get(h), ND.get(h, 0)))
        row += [f(None if shares[g] is None else 100 * shares[g], 2) for g in GROUPS] + [top, spec]
        rows.append(row)
    path = os.path.join(OUT, f'acs_{level}_{VINT}.csv')
    with open(path, 'w', newline='', encoding='utf-8') as fh:
        w = csv.writer(fh)
        w.writerow(HDR)
        w.writerows(rows)
    summary[level] = rows
    blanks = {h: sum(1 for r in rows if r[i] == '') for i, h in enumerate(HDR) if h in
              ('median_hh_income_usd', 'gini', 'unemp_rate_pct', 'poverty_rate_pct', 'median_home_value_usd', 'emp_mining')}
    log(f'acs_{level}_{VINT}.csv rows {len(rows)}; blanks {blanks}')

# ---------------------------------------------------------------- sanity checks
ix = {h: i for i, h in enumerate(HDR)}
if summary.get('nation'):
    r = summary['nation'][0]
    log('US: ' + ', '.join(f'{h}={r[ix[h]]}' for h in ('median_hh_income_usd', 'pc_income_usd', 'gini', 'unemp_rate_pct', 'lfpr_pct',
                                                      'poverty_rate_pct', 'median_home_value_usd', 'median_gross_rent_usd',
                                                      'homeownership_pct', 'uninsured_pct', 'gov_worker_pct', 'civ_employed_ind')))
    log('US employment shares %: ' + ', '.join(f'{g} {r[ix["empshare_" + g]]}' for g in GROUPS))
    for lev in ('state', 'county', 'cd119'):
        if lev not in summary:
            continue
        rows = [x for x in summary[lev] if not x[0].startswith('72')]
        tot = sum(int(x[ix['employed']]) for x in rows if x[ix['employed']])
        log(f'CHECK {lev}: sum of employed over {len(rows)} non-PR rows = {tot} vs US {r[ix["employed"]]}; '
            f'PR rows {len(summary[lev]) - len(rows)}')
if 'state' in summary:
    st = [x for x in summary['state']]
    key = lambda h: lambda x: float(x[ix[h]]) if x[ix[h]] else -1  # noqa: E731
    for h in ('median_hh_income_usd', 'unemp_rate_pct', 'poverty_rate_pct', 'gini'):
        o = sorted([x for x in st if x[ix[h]]], key=key(h))
        log(f'{h}: min ' + ', '.join(f'{x[1]} {x[ix[h]]}' for x in o[:2]) + '; max ' + ', '.join(f'{x[1]} {x[ix[h]]}' for x in o[-2:]))
if 'county' in summary:
    from collections import Counter
    log('county emp_top_group: ' + str(Counter(x[ix['emp_top_group']] for x in summary['county']).most_common()))
    log('county emp_specialisation_group: ' + str(Counter(x[ix['emp_specialisation_group']] for x in summary['county']).most_common()))
with open(os.path.join(OUT, f'_checks_acs_{VINT}.txt'), 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(checks) + '\n')
