#!/usr/bin/env python3
# FEC presidential sheets -> tidy CSVs: general results by state+candidate (2004-2020 + 2024 wide sheet + 1996),
# state summary (D/R/other/total) and presidential primary results (2004-2020).
# usage: python3 -I fec_president.py <pylib> <scriptdir> <fec raw dir> <stage dir>
import sys, csv, re, os, warnings, datetime, collections
warnings.simplefilter('ignore')
sys.path.insert(0, sys.argv[1]); sys.path.insert(0, sys.argv[2])
from fec_common import sheets, s, num
RAW, STG = sys.argv[3], sys.argv[4]
FILES = {2004:'1633_federalelections2004.xls', 2008:'1666_federalelections2008.xls', 2012:'1691_federalelections2012.xls',
         2016:'1890_federalelections2016.xlsx', 2020:'4228_federalelections2020.xlsx'}
DEM = {'D','DEM','DFL','DNL','D-NPL'}; REP = {'R','REP'}
def xdate(v):
    if isinstance(v, datetime.datetime): return v.date().isoformat()
    if isinstance(v, (int, float)) and v > 30000: return (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(v))).isoformat()
    t = s(v); return t[:10] if re.match(r'\d{4}-\d\d-\d\d', t) else ''
gen = []; prim = []
for year, fn in sorted(FILES.items()):
    for name, rows in sheets(os.path.join(RAW, fn)):
        nl = name.lower()
        isg = 'pres general results' in nl; isp = 'pres primary results' in nl
        if not (isg or isp): continue
        H = [re.sub(r'\s+', ' ', s(c).upper()) for c in rows[0]]
        ix = lambda *names: next((i for i, h in enumerate(H) if h in names), None)
        c_id, c_ab, c_dt, c_nm, c_tot, c_party = ix('FEC ID'), ix('STATE ABBREVIATION'), ix('GENERAL ELECTION DATE', 'PRIMARY DATE'), ix('LAST NAME, FIRST'), ix('TOTAL VOTES'), ix('PARTY')
        c_v = ix('GENERAL RESULTS', 'PRIMARY RESULTS'); c_w = ix('WINNER INDICATOR'); c_comb = next((i for i, h in enumerate(H) if h.startswith('COMBINED GE PARTY TOTALS')), None)
        for r in rows[1:]:
            r = list(r) + [None] * 20
            ab, nm, party, v = s(r[c_ab]), s(r[c_nm]), s(r[c_party]), num(r[c_v])
            if s(r[c_tot]) or not nm or len(ab) != 2 or v is None or party.lower().startswith('combined'): continue  # NY fusion: 'Combined Parties:' row repeats the party-line rows
            rec = [year, ab, re.sub(r'\s+', ' ', nm), party, v, s(r[c_id]).replace('n/a', '')]
            if isg: gen.append(rec + [1 if c_w is not None and s(r[c_w]).upper().startswith('W') else ''])
            else: prim.append(rec + [xdate(r[c_dt])])
# 2024: wide sheet (one column per candidate)
for name, rows in sheets(os.path.join(RAW, '5645_2024presgeresults.xlsx')):
    H = [s(c).upper() for c in rows[0]]
    ev24 = {}
    for r in rows[1:]:
        ab = s(r[0])
        if len(ab) != 2: continue
        ev24[ab] = (num(r[2]) or 0, num(r[3]) or 0)
        for i in range(4, len(H) - 1):
            v = num(r[i])
            if v is None: continue
            party = 'R' if H[i] == 'TRUMP' else 'D' if H[i] == 'HARRIS' else 'OTH'
            gen.append([2024, ab, H[i].title(), party, v, '', 1 if (party == 'R' and ev24[ab][0] > ev24[ab][1]) or (party == 'D' and ev24[ab][1] > ev24[ab][0]) else ''])
        gen.append([2024, ab, '__TOTAL__', '', num(r[len(H) - 1]), '', ''])
# 1996: PDF-converted xlsx, state header rows then "Name | party | votes | pct"
STN = {}
for name, rows in sheets(os.path.join(RAW, '4228_federalelections2020.xlsx')):
    if 'pres general' in name.lower():
        for r in rows[1:]:
            if s(r[2]) and len(s(r[3])) == 2: STN[s(r[2]).upper()] = s(r[3])
for name, rows in sheets(os.path.join(RAW, '1721_FederalElections96_PresidentialGeneralElectionResults.xlsx')):
    cur = None
    for r in rows:
        cells = [s(c) for c in r if s(c)]
        if not cells: continue
        up = ' '.join(cells).upper().strip()
        if up in STN: cur = STN[up]; continue
        if cur and len(cells) >= 3 and num(cells[-2]) is not None and re.fullmatch(r'[\d.]+', cells[-1]) and not cells[0].startswith('Total'):
            gen.append([1996, cur, cells[0], cells[1] if len(cells) >= 4 else '', num(cells[-2]), '', ''])
with open(os.path.join(STG, 'fec_president_general_candidates.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['year', 'state', 'name', 'party', 'votes', 'fec_id', 'winner']); w.writerows(gen)
with open(os.path.join(STG, 'fec_president_primaries_2004_2020.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['year', 'state', 'name', 'party', 'votes', 'fec_id', 'primary_date']); w.writerows(prim)
# state summary. Party of a candidate = party of the national ticket: identify the two major candidates by last name per year
MAJ = {1996: ('Clinton', 'Dole'), 2004: ('Kerry', 'Bush'), 2008: ('Obama', 'McCain'), 2012: ('Obama', 'Romney'), 2016: ('Clinton', 'Trump'), 2020: ('Biden', 'Trump'), 2024: ('Harris', 'Trump')}
summ = collections.defaultdict(lambda: [0, 0, 0, 0])
tot24 = {}
for y, ab, nm, party, v, _, _ in gen:
    if nm == '__TOTAL__': tot24[ab] = v; continue
    last = nm.split(',')[0].strip()
    k = 0 if last == MAJ[y][0] else 1 if last == MAJ[y][1] else 2
    summ[(y, ab)][k] += v; summ[(y, ab)][3] += v
with open(os.path.join(STG, 'fec_president_state_summary.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['year', 'state', 'dem', 'rep', 'other', 'total'])
    for (y, ab), v in sorted(summ.items()): w.writerow([y, ab] + v)
nat = collections.defaultdict(lambda: [0, 0, 0, 0, 0])
for (y, ab), v in summ.items():
    for i in range(4): nat[y][i] += v[i]
    nat[y][4] += 1
for y in sorted(nat): print(y, 'states', nat[y][4], 'D', nat[y][0], 'R', nat[y][1], 'other', nat[y][2], 'total', nat[y][3])
print('2024 sum of official TOTAL VOTES column', sum(tot24.values()), 'vs candidate sum', nat[2024][3])
pc = collections.Counter((r[0]) for r in prim); print('primary rows by year', dict(pc))
