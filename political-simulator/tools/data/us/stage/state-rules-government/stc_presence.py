#!/usr/bin/env python3
"""Census Annual Survey of State Government Tax Collections (STC), latest fiscal year: which states collect a general sales tax (T09),
an individual income tax (T40), a corporation net income tax (T41), property tax (T01), severance (T53); amounts in $1,000 and shares.
usage: python3 -I stc_presence.py <stage census-governments stc_historical.csv> <out_csv>"""
import sys, csv
rows = [r for r in csv.DictReader(open(sys.argv[1], encoding='utf8'))]
y = max(int(r['year']) for r in rows)
out = []
def num(v):
    try: return int(v)
    except Exception: return None
for r in rows:
    if int(r['year']) != y: continue
    tot = num(r['C105'])
    rec = {'usps': r['state'], 'fiscal_year': y, 'fy_end_mmddyy': r['fy_end'], 'total_taxes_k': tot}
    for code, name in (('T09', 'general_sales'), ('T40', 'individual_income'), ('T41', 'corporate_income'), ('T01', 'property'), ('T53', 'severance')):
        v = num(r[code])
        rec[name + '_k'] = '' if v is None else v
        rec[name + '_share'] = '' if (v is None or not tot) else round(v / tot, 4)
        rec[name + '_raw'] = r[code]
    out.append(rec)
with open(sys.argv[2], 'w', newline='', encoding='utf8') as f:
    w = csv.DictWriter(f, fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
print('fiscal year', y, 'rows', len(out))
us = [r for r in out if r['usps'] == 'US'][0]; print('US', us)
for k in ('general_sales', 'individual_income', 'corporate_income'):
    print(k, 'not collected (X or 0):', [r['usps'] for r in out if r[k + '_k'] in ('', 0)], '| share<3%:', [(r['usps'], r[k + '_share']) for r in out if r[k + '_share'] != '' and 0 < r[k + '_share'] < 0.03])
print('fy_end', sorted(set((r['fy_end_mmddyy'], ) for r in out)), [(r['usps'], r['fy_end_mmddyy']) for r in out if not str(r['fy_end_mmddyy']).startswith('630')])
