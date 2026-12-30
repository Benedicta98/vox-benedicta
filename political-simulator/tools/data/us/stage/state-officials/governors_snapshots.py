"""Governor snapshots on the game's start dates from NGA terms, cross-checked with Wikidata.
Usage: python3 -I governors_snapshots.py STAGE_DIR
Output: governors_by_date.csv (55 jurisdictions x dates), prints disagreements."""
import sys, csv, os, re, unicodedata, collections
stage = sys.argv[1]
DATES = ['1993-01-20', '2001-01-20', '2009-01-20', '2017-01-20', '2021-01-20', '2025-01-20', '2026-12-30']
nga = list(csv.DictReader(open(os.path.join(stage, 'nga_governor_terms.csv'), encoding='utf-8')))
wd = [r for r in csv.DictReader(open(os.path.join(stage, 'wd_office_statements.csv'), encoding='utf-8')) if r['kind'] == 'gov']
PARTY = {'Republican': 'R', 'Democratic': 'D', 'Democrat': 'D', 'Independent': 'I', 'Democratic-Farmer-Labor': 'D', 'New Progressive Party': 'PNP', 'New Progressive': 'PNP', 'New Progressive Party of Puerto Rico (PNP)': 'PNP', 'Popular Democratic Party': 'PPD', 'Alaska Independence Party': 'AIP', 'Minnesota Independence Party': 'IPM'}
def norm(s): return re.sub(r'[^a-z ]', '', unicodedata.normalize('NFD', s.lower().replace('-', ' ')).encode('ascii', 'ignore').decode())
def same(a, b):
    A, B = norm(a).split(), norm(b).split(); A = [x for x in A if x not in ('jr', 'sr', 'ii', 'iii')]; B = [x for x in B if x not in ('jr', 'sr', 'ii', 'iii')]
    return bool(A and B) and (A[-1] == B[-1] or len(set(A) & set(B)) >= 2 or A[-1] in B or B[-1] in A)
states = sorted({r['st'] for r in nga})
out, dis = [], []
for dt in DATES:
    for st in states:
        h = [r for r in nga if r['st'] == st and r['start'] <= dt and (not r['end'] or r['end'] > dt)]
        w = {r['p']: r for r in wd if r['st'] == st and r['s'] and r['s'][:10] <= dt and (not r['e'] or r['e'][:10] > dt)}
        wn = '; '.join(sorted({r['pLabel'] for r in w.values()}))
        if len(h) != 1: dis.append((dt, st, 'NGA holders=%d' % len(h), [(x['name'], x['start'], x['end']) for x in h], wn)); 
        g = h[-1] if h else None
        agree = int(bool(g) and len(w) == 1 and same(g['name'], wn))
        if g and not agree: dis.append((dt, st, 'NGA: ' + g['name'], (g['start'], g['end']), 'WD: ' + (wn or '-') + ' ' + ';'.join((r['s'] or '')[:10] + '..' + (r['e'] or '')[:10] for r in w.values())))
        wq = next(iter(w.values())) if len(w) == 1 else None
        out.append(dict(date=dt, st=st, name=g['name'] if g else '', party_nga=g['party'] if g else '', party=PARTY.get(g['party'], '?') if g else '', term_start=g['start'] if g else '', term_end=g['end'] if g else '', born=g['born'] if g else '', nga_url=g['url'] if g else '', wikidata=wq['p'] if wq and agree else '', wd_name=wn, wd_agrees=agree))
with open(os.path.join(stage, 'governors_by_date.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(out[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(out)
for dt in DATES:
    rows = [r for r in out if r['date'] == dt]
    print(dt, 'filled', sum(1 for r in rows if r['name']), '/ 55 | WD agrees', sum(r['wd_agrees'] for r in rows), '| 50 states party:', dict(collections.Counter(r['party'] for r in rows if r['st'] not in ('AS', 'GU', 'MP', 'PR', 'VI'))), '| territories:', dict(collections.Counter(r['party'] for r in rows if r['st'] in ('AS', 'GU', 'MP', 'PR', 'VI'))))
print('disagreements / problems:', len(dis))
for x in dis: print('  ', x)
