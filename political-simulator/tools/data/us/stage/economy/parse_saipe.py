#!/usr/bin/env python3
"""SAIPE (Census Small Area Income and Poverty Estimates) fixed-width est25all.txt -> CSV.

usage: python3 -I parse_saipe.py <est25all.txt> <stage dir>
Layout: 2025-estimate-layout.txt (1-based columns). One record for the US, each state + DC, each county (3,144).
SAIPE values are official MODEL-BASED single-year estimates (not survey tabulations); keep that label.
"""
import csv
import os
import sys

SRC, OUT = sys.argv[1], sys.argv[2]
F = [('st', 1, 2), ('co', 4, 6), ('poverty_all', 8, 15), ('poverty_all_pct', 35, 38), ('poverty_all_pct_lo', 40, 43),
     ('poverty_all_pct_hi', 45, 48), ('poverty_0_17_pct', 77, 80), ('median_hh_income_usd', 134, 139),
     ('median_hh_income_lo', 141, 146), ('median_hh_income_hi', 148, 153), ('name', 194, 238), ('usps', 240, 241)]
rows = []
with open(SRC, encoding='latin-1') as fh:
    for line in fh:
        d = {k: line[a - 1:b].strip() for k, a, b in F}
        if not d['st']:
            continue
        fips = d['st'].zfill(2) + d['co'].zfill(3)
        level = 'nation' if fips == '00000' else ('state' if fips.endswith('000') else 'county')
        rows.append([fips, level, d['usps'], d['name']] + [d[k] if d[k] != '.' else '' for k, _, _ in F[2:10]])
with open(os.path.join(OUT, 'saipe_2025.csv'), 'w', newline='', encoding='utf-8') as fh:
    w = csv.writer(fh)
    w.writerow(['fips', 'level', 'usps', 'name'] + [k for k, _, _ in F[2:10]])
    w.writerows(rows)
lv = {}
for r in rows:
    lv[r[1]] = lv.get(r[1], 0) + 1
us = rows[0]
cs = sum(int(r[4]) for r in rows if r[1] == 'county' and r[4])
ss = sum(int(r[4]) for r in rows if r[1] == 'state' and r[4])
msg = [f'saipe_2025.csv rows {len(rows)} {lv}',
       f'US: people in poverty {us[4]} ({us[5]} %), median household income {us[9]}',
       f'CHECK people in poverty: US {us[4]}; sum of states {ss}; sum of counties {cs}',
       f'blank county poverty {sum(1 for r in rows if r[1] == "county" and not r[5])}, blank county income {sum(1 for r in rows if r[1] == "county" and not r[9])}']
print('\n'.join(msg))
open(os.path.join(OUT, '_checks_saipe.txt'), 'w', encoding='utf-8').write('\n'.join(msg) + '\n')
