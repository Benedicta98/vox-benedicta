#!/usr/bin/env python3
# congress-legislators YAML (github.com/unitedstates/congress-legislators, CC0) -> members sitting on each general election day 1976-2024
# usage: python3 -I sitting_members.py <pylib> <legislators-historical.yaml> <legislators-current.yaml> <out csv>
import sys, csv, datetime
sys.path.insert(0, sys.argv[1])
import yaml
try: Loader = yaml.CSafeLoader
except AttributeError: Loader = yaml.SafeLoader
def eday(y):   # Tuesday after the first Monday of November
    d = datetime.date(y, 11, 1)
    while d.weekday() != 0: d += datetime.timedelta(days=1)
    return d + datetime.timedelta(days=1)
rows = []
for fn in sys.argv[2:4]:
    for p in yaml.load(open(fn, encoding='utf8'), Loader=Loader):
        for t in p['terms']:
            if t['end'] < '1976-01-01': continue
            for y in range(1976, 2026, 2):
                e = eday(y).isoformat()
                if t['start'] <= e <= t['end']:
                    rows.append([y, t['state'], 'S' if t['type'] == 'sen' else 'H', '' if t['type'] == 'sen' else '%02d' % int(t.get('district', 0) if t.get('district', 0) not in (None, -1) else 0),
                                 t.get('class', ''), p['id'].get('bioguide', ''), p['name'].get('last', ''), p['name'].get('first', ''), t.get('party', ''), t['start'], t['end']])
with open(sys.argv[4], 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['year', 'state', 'chamber', 'district', 'senate_class', 'bioguide', 'last', 'first', 'party', 'term_start', 'term_end']); w.writerows(sorted(rows))
import collections
c = collections.Counter((r[0], r[2]) for r in rows)
print({k: c[k] for k in sorted(c) if k[0] in (1976, 1994, 2010, 2024)})
