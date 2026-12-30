import csv, sys, os, collections
d = sys.argv[1]
tot = 0
for f in sorted(os.listdir(d)):
    if not f.endswith('.csv'): continue
    rows = list(csv.DictReader(open(os.path.join(d, f), encoding='utf-8', newline='')))
    tot += len(rows)
    ch = collections.Counter(r['current_chamber'] for r in rows)
    pa = collections.Counter((r['current_chamber'], r['current_party']) for r in rows)
    wd = sum(1 for r in rows if r['wikidata']); bd = sum(1 for r in rows if r['birth_date']); g = sum(1 for r in rows if r['gender'])
    print(f[:2], len(rows), dict(ch), 'wd', wd, 'bd', bd, 'g', g, '|', ' '.join(f'{c[0]}:{p}={n}' for (c, p), n in sorted(pa.items())))
print('total', tot)
