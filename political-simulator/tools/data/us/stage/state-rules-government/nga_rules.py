#!/usr/bin/env python3
"""NGA sources (cached by the state-officials family): (1) Governors Roster PDF -> term begin/end + maximum consecutive terms;
(2) 'Gubernatorial Elections' page -> per-jurisdiction 'Length of Regular Terms' and 'Maximum (Consecutive|Lifetime) Terms' for the 2026 and 2025 races.
usage: python3 -I nga_rules.py <roster.txt from pdftotext -layout> <elections.html> <out_csv>"""
import sys, re, html, csv
NAMES = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY','American Samoa':'AS','Guam':'GU','Northern Mariana Is.':'MP','Northern Mariana Islands':'MP','Puerto Rico':'PR','Virgin Islands':'VI','U.S. Virgin Islands':'VI'}
rx = re.compile(r'^(' + '|'.join(sorted(map(re.escape, NAMES), key=len, reverse=True)) + r')\s{2,}(.+?)\s{2,}(\d{1,2}-\d\d)\s+(\d{1,2}-\d\d)(?: \((\w)\))?\s*(.*)$')
R = {}
notes = {}
for l in open(sys.argv[1], encoding='utf8'):
    m = rx.match(l.rstrip())
    if m:
        rest = m.group(6).split()
        mx = re.search(r'(—|\d ?\(\w\)|\(\w\)|\d)\s*$', m.group(6))
        R[NAMES[m.group(1)]] = {'roster_term_began': m.group(3), 'roster_term_ends': m.group(4), 'roster_term_note': m.group(5) or '', 'roster_max_consecutive_terms': mx.group(1) if mx else ''}
    m = re.match(r'^\s+(\w)\)\s+(.*)', l)
    if m: notes[m.group(1)] = m.group(2).strip()
for st, r in R.items():
    n = re.search(r'\((\w)\)', r['roster_max_consecutive_terms'])
    r['roster_max_note'] = notes.get(n.group(1), '') if n else ''
    if r['roster_term_note']: r['roster_term_note'] = notes.get(r['roster_term_note'], r['roster_term_note'])
s = open(sys.argv[2], encoding='utf8', errors='replace').read()
s = re.sub(r'(?s)<(script|style|noscript|svg)[^>]*>.*?</\1>', '', s)
s = re.sub(r'<(br|/p|/h\d|/li|/tr|/div|/td|/th)[^>]*>', '\n', s); s = html.unescape(re.sub(r'<[^>]+>', '', s))
lines = [re.sub(r'\s+', ' ', x).strip().replace('🡭', '') for x in s.split('\n')]; lines = [x for x in lines if x]
E = {}
for i, l in enumerate(lines):
    if l.startswith('Primary Date:') and lines[i - 1].strip() in NAMES:
        st = NAMES[lines[i - 1].strip()]; rec = {'elections_primary_date': l.split(':', 1)[1].strip()}
        for x in lines[i + 1:i + 6]:
            m = re.match(r'Length of Regular Terms: (.*)', x)
            if m: rec['elections_term_length'] = m.group(1)
            m = re.match(r'Maximum (Consecutive |Lifetime |)Terms: (.*)', x)
            if m: rec['elections_max_terms'] = m.group(2); rec['elections_max_kind'] = m.group(1).strip().lower() or 'unspecified'
        rec['elections_year'] = '2025' if '2025' in rec['elections_primary_date'] else '2026'
        E[st] = rec
keys = ['roster_term_began', 'roster_term_ends', 'roster_term_note', 'roster_max_consecutive_terms', 'roster_max_note', 'elections_year', 'elections_primary_date', 'elections_term_length', 'elections_max_terms', 'elections_max_kind']
with open(sys.argv[3], 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['usps'] + keys)
    for st in sorted(set(R) | set(E)): w.writerow([st] + [dict(R.get(st, {}), **E.get(st, {})).get(k, '') for k in keys])
print('roster rows', len(R), 'election blocks', len(E))
print('no max terms on elections page:', sorted(st for st, e in E.items() if 'elections_max_terms' not in e))
print('lifetime:', sorted(st for st, e in E.items() if e.get('elections_max_kind') == 'lifetime'))
print('consecutive:', sorted(st for st, e in E.items() if e.get('elections_max_kind') == 'consecutive'))
print('not on elections page:', sorted(set(R) - set(E)))
import collections
print('roster term ends:', collections.Counter(r['roster_term_ends'] for r in R.values()))
