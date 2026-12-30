"""Derive compact Electoral College tables from ec_results_nara_full.json (+ presidents_vps.json, optional Census apportionment.csv).
Usage: python3 -I build_ec_derived.py <stage_dir> [census apportionment.csv]"""
import sys, json, csv, re, collections
S = sys.argv[1]; APP = sys.argv[2] if len(sys.argv) > 2 else None
full = json.load(open(f'{S}/ec_results_nara_full.json'))
ex = json.load(open(f'{S}/presidents_vps.json'))['people']
def elected(year, typ):
    out = []
    for p in ex:
        for t in p['terms']:
            if t['type'] == typ and t['how'] == 'election' and (t['start'][:4] == str(year + 1) or (year == 1789 and t['start'][:4] == '1789')):
                out.append((p['name'], t['party'], t['start']))
    return out
def last(s): return re.sub(r',?\s*(Jr\.?|Sr\.?)$', '', s).split()[-1].lower()
elections = []; matrix = {}; anomalies = []
for r in full:
    y = r['year']; ep = elected(y, 'prez'); ev = elected(y, 'viceprez')
    off = 'PVP' if any(c['office'] == 'PVP' for c in r['candidates']) else 'P'
    pres_c = sorted([c for c in r['candidates'] if c['office'] == off], key=lambda c: -(c['total'] or 0))
    vp_c = sorted([c for c in r['candidates'] if c['office'] == 'VP'], key=lambda c: -(c['total'] or 0))
    st_win = {}
    for s in r['states']:
        v = s['votes'].get(off, {})
        matrix.setdefault(y, {})[s['state']] = s['ev']
        if not v: st_win[s['state']] = None; anomalies.append({'year': y, 'state': s['state'], 'kind': 'no votes counted', 'detail': s.get('ev_raw', '')}); continue
        top = max(v, key=v.get); st_win[s['state']] = top
        cast = sum(v.values()); mult = 2 if off == 'PVP' else 1
        if cast != s['ev'] * mult: anomalies.append({'year': y, 'state': s['state'], 'kind': 'votes cast != electors', 'detail': f'{cast} of {s["ev"] * mult}'})
        if off == 'P' and len(v) > 1: anomalies.append({'year': y, 'state': s['state'], 'kind': 'split presidential vote', 'detail': '; '.join(f'{k} {n}' for k, n in v.items())})
        vv = s['votes'].get('VP', {})
        if off == 'P' and len(vv) > 1: anomalies.append({'year': y, 'state': s['state'], 'kind': 'split vice-presidential vote', 'detail': '; '.join(f'{k} {n}' for k, n in vv.items())})
        if s.get('contested'): anomalies.append({'year': y, 'state': s['state'], 'kind': 'contested votes (shown in parentheses by NARA)', 'detail': ''})
    e = {'year': y, 'electors_total': sum(matrix[y].values()), 'nara_total': r['ev_total'], 'majority': r['ev_majority'],
         'elected_president': ep[0][0] if ep else None, 'elected_president_party': ep[0][1] if ep else None, 'term_start': ep[0][2] if ep else None,
         'elected_vice_president': ev[0][0] if ev else None,
         'nara_president': r['nara_president'], 'nara_president_party': r['nara_president_party'], 'nara_main_opponent': r['nara_main_opponent'], 'nara_main_opponent_party': r['nara_main_opponent_party'],
         'ev_winner': r['ev_winner'], 'ev_main_opponent': r['ev_main_opponent'],
         'candidates_president': [{'name': c['name'], 'home': c['home'], 'ev': c['total']} for c in pres_c if c['total']],
         'candidates_vice_president': [{'name': c['name'], 'home': c['home'], 'ev': c['total']} for c in vp_c if c['total']],
         'state_plurality_winner': st_win, 'ballot_system': r['ballot_system'],
         'decided_by': 'Electoral College', 'summary_notes': r['summary'].get('Notes'), 'source': r['source']}
    notes = (r['summary'].get('Notes') or '')
    if 'decided by the House' in notes: e['decided_by'] = 'House of Representatives (contingent election)'
    if 'Electoral Commission' in notes: e['decided_by'] = 'Electoral College after Electoral Commission ruling on disputed returns'
    if 'decided by the Senate' in notes: e['vp_decided_by'] = 'Senate (contingent election)'
    if y == 1800: e['decided_by'] = 'House of Representatives (contingent election; Jefferson-Burr tie)'
    if ep and r['nara_president'] and last(ep[0][0]) != last(r['nara_president']): e['nara_president_differs_from_elected'] = True
    elections.append(e)
json.dump({'sources': ['https://www.archives.gov/electoral-college/results (one page per election)', 'elected persons and parties: unitedstates/congress-legislators executive.yaml'],
           'notes': 'ev figures are the votes as counted by Congress per NARA tables. NARA pages give no popular vote. elected_* comes from executive.yaml terms with how=election starting the following year.',
           'elections': elections}, open(f'{S}/ec_elections.json', 'w'), ensure_ascii=False, indent=1)
with open(f'{S}/ec_anomalies_from_nara.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=['year', 'state', 'kind', 'detail']); w.writeheader(); w.writerows(anomalies)
# ---- electors matrix + change points
years = [e['year'] for e in elections]; states = sorted({s for y in matrix for s in matrix[y]})
with open(f'{S}/electors_by_state_year.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['state'] + years + ['note: value = "Electoral Vote of Each State" column of the NARA table; blank = state not in table; 0 = listed but no votes counted'])
    for s in states: w.writerow([s] + [matrix[y].get(s, '') for y in years])
changes = {}
for s in states:
    prev = None; ch = []
    for y in years:
        v = matrix[y].get(s)
        if v != prev: ch.append([y, v]); prev = v
    changes[s] = ch
# apportionment periods: which census governs which elections
PERIODS = [(1790, 1792, 1800), (1800, 1804, 1808), (1810, 1812, 1820), (1820, 1824, 1828), (1830, 1832, 1840), (1840, 1844, 1848), (1850, 1852, 1860), (1860, 1864, 1868), (1870, 1872, 1880), (1880, 1884, 1888),
           (1890, 1892, 1900), (1900, 1904, 1908), (1910, 1912, 1928), (1930, 1932, 1940), (1940, 1944, 1948), (1950, 1952, 1960), (1960, 1964, 1968), (1970, 1972, 1980), (1980, 1984, 1988), (1990, 1992, 2000),
           (2000, 2004, 2008), (2010, 2012, 2020), (2020, 2024, 2028)]
by_decade = {}
for cen, a, b in PERIODS:
    ys = [y for y in years if a <= y <= b]
    d = {}
    for s in states:
        vals = [matrix[y].get(s) for y in ys if matrix[y].get(s)]
        if vals: d[s] = max(vals) if len(set(vals)) > 1 else vals[0]   # max: ignores elections where some votes were not counted
    by_decade[str(cen)] = {'elections': ys, 'total_last_election': sum(matrix[ys[-1]].values()), 'electors': d,
                           'varies_within_period': {s: {y: matrix[y].get(s) for y in ys} for s in states if len({matrix[y].get(s) for y in ys}) > 1}}
json.dump({'source': 'derived from NARA results tables (https://www.archives.gov/electoral-college/results); 2024/2028 allocation also at https://www.archives.gov/electoral-college/allocation',
           'notes': '1789 election predates the first census (constitutional allocation). No reapportionment followed the 1920 census, so 1910 figures applied 1912-1928. varies_within_period lists states admitted mid-decade or with uncounted votes.',
           'change_points_by_state': changes, 'by_apportionment_census': by_decade}, open(f'{S}/electors_by_state.json', 'w'), ensure_ascii=False, indent=1)
print('elections', len(elections), '| states in matrix', len(states), '| anomalies', len(anomalies), collections.Counter(a['kind'] for a in anomalies))
print('NARA "President" differs from elected:', [(e['year'], e['nara_president'], e['elected_president']) for e in elections if e.get('nara_president_differs_from_elected')])
print('no elected match:', [e['year'] for e in elections if not e['elected_president'] or not e['elected_vice_president']])
print('totals by year:', {e['year']: e['electors_total'] for e in elections if e['year'] in (1789, 1792, 1804, 1824, 1860, 1864, 1868, 1872, 1876, 1912, 1960, 1964, 2024)})
print('table total != NARA summary total:', [(e['year'], e['electors_total'], e['nara_total']) for e in elections if e['electors_total'] != e['nara_total']])
print('party check (NARA tag vs yaml):', collections.Counter((e['nara_president_party'], e['elected_president_party']) for e in elections))
if APP:
    seats = {}
    for r in csv.DictReader(open(APP, encoding='utf-8-sig')):
        if r['Geography Type'] == 'State' and r['Number of Representatives'].strip(): seats[(r['Name'], int(r['Year']))] = int(r['Number of Representatives'])
    NAME = {v: k for k, v in {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY'}.items()}
    bad = []; n = 0
    for cen, a, b in PERIODS:
        cy = 1910 if cen == 1920 else cen
        for y in [y for y in years if a <= y <= b]:
            for s, v in matrix[y].items():
                if s == 'DC' or (NAME[s], cy) not in seats: continue
                n += 1
                if seats[(NAME[s], cy)] + 2 != v: bad.append((y, s, v, seats[(NAME[s], cy)] + 2))
    print(f'Census apportionment cross-check (electors = representatives + 2), {n} state-elections 1912-2024: mismatches', bad)
