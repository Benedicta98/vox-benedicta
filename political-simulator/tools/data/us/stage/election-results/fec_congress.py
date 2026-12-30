#!/usr/bin/env python3
# FEC "Federal Elections YYYY" workbooks -> tidy candidate-level CSV for U.S. House and Senate (2002-2022).
# usage: python3 -I fec_congress.py <pylib> <scriptdir> <fec raw dir> <out csv>
import sys, csv, re, os, warnings
warnings.simplefilter('ignore')
sys.path.insert(0, sys.argv[1]); sys.path.insert(0, sys.argv[2])
from fec_common import sheets, s, num
RAW, OUT = sys.argv[3], sys.argv[4]
FILES = {2002:'1620_2002fedresults.xls', 2004:'1633_federalelections2004.xls', 2006:'1642_federalelections2006.xls',
         2008:'1666_federalelections2008.xls', 2010:'1675_federalelections2010.xls', 2012:'1691_federalelections2012.xls',
         2014:'1700_federalelections2014.xls', 2016:'1890_federalelections2016.xlsx', 2018:'2706_federalelections2018.xlsx',
         2020:'4228_federalelections2020.xlsx', 2022:'5676_federalelections2022.xlsx'}
ST = {}  # state name -> abbreviation, learnt from sheets that have both
def col(H, *pred):
    for i, h in enumerate(H):
        if any(p(h) for p in pred): return i
    return None
out = []; totals = []
for year, fn in sorted(FILES.items()):
    for name, rows in sheets(os.path.join(RAW, fn)):
        nl = name.lower()
        if not (('house' in nl or 'senate' in nl) and ('result' in nl or 'resut' in nl)): continue
        H = [re.sub(r'\s+', ' ', s(c).upper()) for c in rows[0]]
        c_ab = col(H, lambda h: h == 'STATE ABBREVIATION'); c_st = col(H, lambda h: h == 'STATE')
        c_d = col(H, lambda h: h in ('DISTRICT', 'D')); c_id = col(H, lambda h: h.startswith('FEC ID'))
        c_inc = col(H, lambda h: h.startswith('(I)') or h.startswith('INCUMBENT'))
        c_first = col(H, lambda h: h in ('FIRST NAME', 'CANDIDATE NAME (FIRST)')); c_last = col(H, lambda h: h in ('LAST NAME', 'CANDIDATE NAME (LAST)'))
        c_name = col(H, lambda h: h.startswith('LAST NAME, FIRST') or h == 'CANDIDATE NAME' or h.startswith('CANDIDATE NAME (LAST, FIRST'))
        c_tot = col(H, lambda h: h == 'TOTAL VOTES'); c_party = col(H, lambda h: h == 'PARTY')
        c_pv = col(H, lambda h: h in ('PRIMARY', 'PRIMARY VOTES', 'PRIMARY RESULTS')); c_rv = col(H, lambda h: h in ('RUNOFF', 'RUNOFF VOTES', 'RUNOFF RESULTS'))
        c_gv = col(H, lambda h: h in ('GENERAL', 'GENERAL VOTES', 'GENERAL RESULTS'))
        c_grv = col(H, lambda h: (h.startswith('GE RUNOFF') or h.startswith('GENERAL RUNOFF')) and '%' not in h)
        c_cv = col(H, lambda h: h.startswith('COMBINED GE PARTY TOTALS'))
        c_w = col(H, lambda h: h == 'GE WINNER INDICATOR'); c_pw = col(H, lambda h: h == 'PE WINNER INDICATOR')
        c_fn = col(H, lambda h: h.startswith('NOTES') or h == 'FOOTNOTES')
        g = lambda r, c: (r[c] if c is not None and c < len(r) else None)
        if c_ab is not None and c_st is not None:
            for r in rows[1:]:
                a, n = s(g(r, c_ab)), s(g(r, c_st))
                if len(a) == 2 and n: ST[n.upper()] = a
        for r in rows[1:]:
            ab = s(g(r, c_ab)) if c_ab is not None else ''
            stname = s(g(r, c_st))
            if not ab and stname: ab = stname if len(stname) == 2 else ST.get(stname.upper(), '')
            d = s(g(r, c_d)).upper(); tot = s(g(r, c_tot)); nm = s(g(r, c_name)); party = s(g(r, c_party))
            if tot:
                if 'DISTRICT VOTES' in tot.upper() or 'STATE VOTES' in tot.upper() or 'SENATE VOTES' in tot.upper():
                    totals.append([year, ab, d, tot, num(g(r, c_gv))])
                continue
            if not nm or not d or not ab: continue
            if re.fullmatch(r'DISTRICT \d+|AT LARGE|FULL TERM.*|UNEXPIRED TERM.*', nm.upper()): continue
            if d.startswith('S'): office, dist = 'S', ''
            elif re.match(r'\d+', d): office, dist = 'H', '%02d' % int(re.match(r'\d+', d).group())
            else: continue
            term = 'unexpired' if re.search(r'UN', d[1:] if office == 'S' else d[2:]) else ('full' if 'FULL' in d else '')
            gv_raw = s(g(r, c_gv)); pv_raw = s(g(r, c_pv))
            out.append({'year': year, 'state': ab, 'office': office, 'district': dist, 'term': term,
                        'fec_id': s(g(r, c_id)).replace('n/a', ''), 'incumbent': 1 if '(I)' in s(g(r, c_inc)).upper() else 0,
                        'name': re.sub(r'\s+', ' ', nm).strip(), 'party': party,
                        'primary_votes': num(g(r, c_pv)), 'primary_unopposed': 1 if pv_raw.lower() == 'unopposed' else 0,
                        'runoff_votes': num(g(r, c_rv)), 'general_votes': num(g(r, c_gv)),
                        'general_unopposed': 1 if gv_raw.lower() == 'unopposed' else 0,
                        'ge_runoff_votes': num(g(r, c_grv)), 'combined_party_votes': num(g(r, c_cv)),
                        'ge_winner': 1 if s(g(r, c_w)).upper().startswith('W') else 0 if c_w is not None else '',
                        'pe_winner': 1 if s(g(r, c_pw)).upper().startswith('W') else 0 if c_pw is not None else '',
                        'sheet': name})
# fusion states (NY, CT, SC ...): a candidate has one row per party line plus, in some years, a 'combined' row.
# Mark the combined row so that vote sums do not double count: party label has '/' or 'Combined', and the same
# candidate has other rows in the same race.
import collections as _c
grp = _c.defaultdict(list)
for r in out: grp[(r['year'], r['state'], r['office'], r['district'], r['term'], re.sub(r'[#*\s]+$', '', r['name']))].append(r)
for k, rs in grp.items():
    for r in rs:
        marked = len(rs) > 1 and ('/' in r['party'] or 'combined' in r['party'].lower() or not r['party'])
        others = sum(x['general_votes'] or 0 for x in rs if x is not r and not ('/' in x['party'] or 'combined' in x['party'].lower() or not x['party']))
        # combined row = repeats the party-line rows: it has no own general vote, or its vote equals the sum of the other lines
        r['combined_row'] = 1 if marked and (r['general_votes'] is None or (others and abs(others - r['general_votes']) <= 1)) else 0
        r['name'] = k[5]
F = ['year', 'state', 'office', 'district', 'term', 'fec_id', 'incumbent', 'name', 'party', 'primary_votes', 'primary_unopposed',
     'runoff_votes', 'general_votes', 'general_unopposed', 'ge_runoff_votes', 'combined_party_votes', 'ge_winner', 'pe_winner', 'combined_row', 'sheet']
with open(OUT, 'w', newline='', encoding='utf8') as f:
    w = csv.DictWriter(f, F); w.writeheader()
    for r in out: w.writerow({k: ('' if r[k] is None else r[k]) for k in F})
with open(OUT.replace('.csv', '_totals.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['year', 'state', 'district_raw', 'label', 'general_votes']); w.writerows(totals)
import collections
by = collections.Counter((r['year'], r['office']) for r in out)
gen = collections.defaultdict(int)
for r in out:
    if r['general_votes'] and r['term'] != 'unexpired' and not r['combined_row']: gen[(r['year'], r['office'])] += r['general_votes']
races = collections.defaultdict(set)
for r in out:
    if r['general_votes'] or r['general_unopposed']: races[(r['year'], r['office'])].add((r['state'], r['district'], r['term']))
for k in sorted(by): print(k, 'rows', by[k], 'general votes (full-term races)', gen[k], 'races with a general result', len(races[k]))
