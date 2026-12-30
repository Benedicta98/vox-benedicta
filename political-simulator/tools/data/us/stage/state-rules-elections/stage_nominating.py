"""Stage presidential nominating-contest calendars from cached Wikipedia pages.
usage: python3 -I stage_nominating.py <wikipediaRawDir> <outCsv>"""
import sys, os, re, csv
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wptables import load, grid
from usstates import code
W, out = sys.argv[1], sys.argv[2]
rows = []
def page(name): return load(os.path.join(W, name + '.json'))
def add(year, party, st, date, contest, alloc_al='', alloc_cd='', thr='', deleg='', rev='', title=''):
    rows.append([year, party, st, date, contest, alloc_al, alloc_cd, thr, deleg, f'enwiki:{title}@{rev}'])
# 2024 D / R and 2020 R: Date | total | delegates | "<State> primary|caucuses"
for year, party, fn, ti in ((2024, 'D', '2024_Democratic_Party_presidential_primaries', 12), (2024, 'R', '2024_Republican_Party_presidential_primaries', 14), (2020, 'R', '2020_Republican_Party_presidential_primaries', 10)):
    j, p = page(fn)
    for r in grid(p.tables[ti])[1:]:
        if len(r) < 4: continue
        st = code(r[3]);
        if not st: continue
        m = re.search(r'(primary|caucus(?:es)?|convention)', r[3], re.I)
        add(year, party, st, re.sub(r' / .*', '', r[0]), (m.group(1).lower() if m else '') + (' (cancelled)' if 'ancel' in r[0] else ''), deleg=r[2], rev=j['parse']['revid'], title=j['parse']['title'])
# 2016 R: Date State RNC AL CD Total U B Contest AllocAL AllocCD ... Threshold ; 2012 R similar without threshold
for year, fn, ti in ((2016, '2016_Republican_Party_presidential_primaries', 23), (2012, '2012_Republican_Party_presidential_primaries', 18)):
    j, p = page(fn)
    for r in grid(p.tables[ti])[2:]:
        st = code(r[1]) if len(r) > 10 else ''
        if not st: continue
        add(year, 'R', st, r[0], r[8], r[9], r[10], r[15] if year == 2016 and len(r) > 15 else '', r[5], j['parse']['revid'], j['parse']['title'])
# 2016 D: Date State P U T Type
j, p = page('2016_Democratic_Party_presidential_primaries')
for r in grid(p.tables[23])[3:]:
    st = code(r[1]) if len(r) > 5 else ''
    if st: add(2016, 'D', st, r[0], r[5], '', '', '', r[2], j['parse']['revid'], j['parse']['title'])
# 2020 D: Date | pledged | "State / votes"
j, p = page('2020_Democratic_Party_presidential_primaries')
for r in grid(p.tables[8])[3:]:
    st = code(r[2]) if len(r) > 2 else ''
    if st: add(2020, 'D', st, re.sub(r' / .*', '', r[0]), '', '', '', '', r[1], j['parse']['revid'], j['parse']['title'])
with open(out, 'w', newline='', encoding='utf-8') as fh:
    w = csv.writer(fh); w.writerow(['year', 'party', 'state', 'date_text', 'contest', 'alloc_at_large', 'alloc_district', 'threshold', 'delegates', 'source']); w.writerows(rows)
import collections
c = collections.Counter((r[0], r[1]) for r in rows); print(sorted(c.items()))
for (y, pa) in sorted(c):
    tot = 0
    for r in rows:
        if (r[0], r[1]) == (y, pa):
            m = re.match(r'\d+', r[8].replace(',', '')); tot += int(m.group()) if m else 0
    print(y, pa, 'delegate sum', tot)
