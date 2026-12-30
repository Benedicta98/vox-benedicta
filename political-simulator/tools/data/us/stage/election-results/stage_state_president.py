#!/usr/bin/env python3
# State-level presidential results 1976-2024: one row per (year, state) with D / R / largest third candidate / other / total.
# usage: python3 -I stage_state_president.py <out csv> <medsl president csv> <fec_president_state_summary.csv> <fec_president_general_candidates.csv>
# MEDSL (source: Clerk of the House statistics) is used for 1976-2000; FEC official results for 2004-2024.
import sys, csv, collections, re
out, medsl, fecsum, feccand = sys.argv[1:5]
MAJ_RAW = {1976: ('Carter', 'Ford'), 1980: ('Carter', 'Reagan'), 1984: ('Mondale', 'Reagan'), 1988: ('Dukakis', 'Bush'), 1992: ('Clinton', 'Bush'),
       1996: ('Clinton', 'Dole'), 2000: ('Gore', 'Bush'), 2004: ('Kerry', 'Bush'), 2008: ('Obama', 'McCain'), 2012: ('Obama', 'Romney'),
       2016: ('Clinton', 'Trump'), 2020: ('Biden', 'Trump'), 2024: ('Harris', 'Trump')}
MAJ = {y: (a.title(), b.title()) for y, (a, b) in MAJ_RAW.items()}  # compare title-cased surnames (McCain -> Mccain)
EV = {}  # electoral votes are not in these files; see the executive-courts-ec family (NARA)
def last(n):
    n = n.strip()
    if ',' in n: return n.split(',')[0].strip().title()
    return n.split()[-1].title() if n else ''
rows = collections.defaultdict(lambda: {'dem': 0, 'rep': 0, 'oth': collections.Counter(), 'total': 0, 'src': ''})
with open(medsl, encoding='utf8', errors='replace') as fh:
    for r in csv.DictReader(fh):
        y = int(r['year'])
        if y >= 2004: continue   # FEC official compilation preferred from 2004 (exact national totals)
        st = r['state_po']; v = int(float(r['candidatevotes'])) if r['candidatevotes'] not in ('NA', '') else 0
        ln = last(r['candidate']) if r['candidate'] not in ('NA', '') else ''
        p = r.get('party', r.get('party_detailed', '')).lower()
        e = rows[(y, st)]; e['src'] = 'MEDSL(Clerk)'
        # party label first (unpledged/other-named electors), candidate surname second (fusion lines: e.g. NY Conservative for Reagan)
        if ln == MAJ[y][0] or (p in ('democrat', 'democratic-farmer-labor') and not ln == MAJ[y][1]): e['dem'] += v
        elif ln == MAJ[y][1] or p == 'republican': e['rep'] += v
        else: e['oth'][ln or 'Other'] += v
        e['total'] = int(float(r['totalvotes']))
have = {y for y, _ in rows}
cand = collections.defaultdict(collections.Counter)
for r in csv.DictReader(open(feccand, encoding='utf8')):
    y = int(r['year'])
    if y in have or y < 2004 or r['name'] == '__TOTAL__': continue
    ln = last(r['name'])
    if ln not in MAJ[y]: cand[(y, r['state'])][ln] += int(r['votes'])
for r in csv.DictReader(open(fecsum, encoding='utf8')):
    y = int(r['year'])
    if y in have or y < 2004: continue
    e = rows[(y, r['state'])]; e['dem'], e['rep'], e['total'], e['src'] = int(r['dem']), int(r['rep']), int(r['total']), 'FEC'
    e['oth'] = cand[(y, r['state'])]
with open(out, 'w', newline='', encoding='utf8') as fh:
    w = csv.writer(fh); w.writerow(['year', 'state', 'dem', 'rep', 'third_name', 'third', 'other', 'total', 'dem_pct', 'rep_pct', 'dem_2p_pct', 'winner', 'source'])
    for (y, st) in sorted(rows):
        e = rows[(y, st)]; t3 = e['oth'].most_common(1)[0] if e['oth'] else ('', 0)
        tot = max(e['total'], e['dem'] + e['rep'] + sum(e['oth'].values()))
        best = max([('D', e['dem']), ('R', e['rep']), ('O', t3[1])], key=lambda x: x[1])[0]
        w.writerow([y, st, e['dem'], e['rep'], t3[0], t3[1], tot - e['dem'] - e['rep'] - t3[1], tot, round(100 * e['dem'] / tot, 2), round(100 * e['rep'] / tot, 2),
                    round(100 * e['dem'] / (e['dem'] + e['rep']), 2), best, e['src']])
nat = collections.defaultdict(lambda: [0, 0, 0, 0, collections.Counter()])
for (y, st), e in rows.items():
    n = nat[y]; n[0] += e['dem']; n[1] += e['rep']; n[2] += max(e['total'], e['dem'] + e['rep'] + sum(e['oth'].values())); n[3] += 1
    best = 'D' if e['dem'] > e['rep'] else 'R'; n[4][best] += 1
for y in sorted(nat): print(y, 'states', nat[y][3], 'D', nat[y][0], 'R', nat[y][1], 'total', nat[y][2], 'D%%=%.2f R%%=%.2f' % (100 * nat[y][0] / nat[y][2], 100 * nat[y][1] / nat[y][2]), 'states carried', dict(nat[y][4]))
