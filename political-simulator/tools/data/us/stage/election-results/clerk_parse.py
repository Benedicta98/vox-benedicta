#!/usr/bin/env python3
# Clerk of the House "Statistics of the (Presidential and) Congressional Election" PDF (pdftotext -layout output)
# -> tidy candidate rows for Senate / House / Delegates.
# usage: python3 -I clerk_parse.py <year> <statistics.txt> <out csv>
import sys, re, csv, collections
year, txt, out = int(sys.argv[1]), sys.argv[2], sys.argv[3]
STATES = {'ALABAMA':'AL','ALASKA':'AK','ARIZONA':'AZ','ARKANSAS':'AR','CALIFORNIA':'CA','COLORADO':'CO','CONNECTICUT':'CT','DELAWARE':'DE','FLORIDA':'FL','GEORGIA':'GA','HAWAII':'HI','IDAHO':'ID','ILLINOIS':'IL','INDIANA':'IN','IOWA':'IA','KANSAS':'KS','KENTUCKY':'KY','LOUISIANA':'LA','MAINE':'ME','MARYLAND':'MD','MASSACHUSETTS':'MA','MICHIGAN':'MI','MINNESOTA':'MN','MISSISSIPPI':'MS','MISSOURI':'MO','MONTANA':'MT','NEBRASKA':'NE','NEVADA':'NV','NEW HAMPSHIRE':'NH','NEW JERSEY':'NJ','NEW MEXICO':'NM','NEW YORK':'NY','NORTH CAROLINA':'NC','NORTH DAKOTA':'ND','OHIO':'OH','OKLAHOMA':'OK','OREGON':'OR','PENNSYLVANIA':'PA','RHODE ISLAND':'RI','SOUTH CAROLINA':'SC','SOUTH DAKOTA':'SD','TENNESSEE':'TN','TEXAS':'TX','UTAH':'UT','VERMONT':'VT','VIRGINIA':'VA','WASHINGTON':'WA','WEST VIRGINIA':'WV','WISCONSIN':'WI','WYOMING':'WY','PUERTO RICO':'PR','AMERICAN SAMOA':'AS','DISTRICT OF COLUMBIA':'DC','GUAM':'GU','NORTHERN MARIANA ISLANDS':'MP','VIRGIN ISLANDS':'VI','COMMONWEALTH OF THE NORTHERN MARIANA ISLANDS':'MP'}
NONCAND = re.compile(r'^(write-?ins?|blank|void|scatter\w*|total|invalid|over ?votes?|under ?votes?|spoiled|none of th\w+ candidates|no vote|blanks?( and void)?|all others?|others?|miscellaneous|exhausted.*|uncommitted|rejected.*)\b', re.I)
rows = []; st = None; sec = None; dist = ''; term = ''; last = None; pending = ''
for raw in open(txt, encoding='utf8', errors='replace'):
    line = raw.rstrip('\n')
    t = re.sub(r'\s+', ' ', line).strip()
    if not t: continue
    if st is not None and re.search(r'Election of November \d+, \d{4}', t): break   # national recapitulation tables start here
    up = re.sub(r'—Continued$', '', t).strip()
    if up in STATES: st = STATES[up]; sec = None if not t.endswith('Continued') else sec; pending = ''; continue
    m = re.match(r'^FOR (PRESIDENTIAL ELECTORS|UNITED STATES SENATOR|UNITED STATES REPRESENTATIVES?|RESIDENT COMMISSIONER|DELEGATE)(—Continued)?$', t)
    if m:
        k = m.group(1)
        newsec = 'P' if k.startswith('PRES') else 'S' if k.endswith('SENATOR') else 'H'
        if not m.group(2) or newsec != sec:
            sec = newsec; term = ''; last = None
            dist = '98' if k in ('RESIDENT COMMISSIONER', 'DELEGATE') else ''
        pending = ''; continue
    if t.startswith('Recapitulation'): sec = None; continue
    if sec not in ('S', 'H') or st is None: continue
    if re.match(r'^\(For (the )?unexpired term', t, re.I): term = 'unexpired'; continue
    if re.match(r'^\(For (the )?full term', t, re.I): term = 'full'; continue
    if t == 'AT LARGE': dist = '00'; continue
    m = re.match(r'^(?:(\d+)\. ?)?(.*?)\s*\.{3,}\s*([\d,]*|\(\d+\))\s*$', pending + t) if '...' in t else None
    if not m:
        m2 = re.match(r'^(\d+)\. ?(.+)$', t)
        # wrapped candidate line (text continues on the next line): keep it only if it looks like a name line
        pending = (t + ' ') if (re.search(r'[a-z],? ', t) and len(t) < 150 and not re.match(r'^\d+$', t)) else ''
        continue
    pending = ''
    if m.group(1): dist = '%02d' % int(m.group(1))
    label = m.group(2).strip(); votes = int(m.group(3).replace(',', '')) if m.group(3) and m.group(3)[0] != '(' else None   # no figure printed = unopposed / votes not canvassed
    if sec == 'H' and not dist: dist = '00'
    if NONCAND.match(label):
        rows.append([year, st, sec, dist if sec == 'H' else '', term, label, '', votes, 'noncandidate']); continue
    if ',' in label:
        name, party = label.rsplit(',', 1)
        if re.fullmatch(r'\s*(Jr\.?|Sr\.?|II|III|IV)\s*', party) : name, party = label, ''
        last = [year, st, sec, dist if sec == 'H' else '', term, name.strip(), party.strip(), votes, 'candidate']; rows.append(last)
    elif last is not None and last[1] == st and last[2] == sec:
        last[7] = (last[7] or 0) + (votes or 0); last[6] += '+' + label           # fusion: extra party line of the previous candidate
    else:
        rows.append([year, st, sec, dist if sec == 'H' else '', term, label, '', votes, 'unparsed'])
with open(out, 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['year', 'state', 'office', 'district', 'term', 'name', 'party', 'votes', 'kind']); w.writerows(rows)
c = collections.Counter(r[8] for r in rows); print(year, dict(c))
races = collections.defaultdict(set)
for r in rows:
    if r[8] == 'candidate': races[r[2]].add((r[1], r[3], r[4]))
print(' races S', len(races['S']), 'H', len(races['H']), ' votes S', sum(r[7] or 0 for r in rows if r[2] == 'S' and r[8] == 'candidate'), 'H', sum(r[7] or 0 for r in rows if r[2] == 'H' and r[8] == 'candidate'), 'candidates without a printed vote', sum(1 for r in rows if r[8] == 'candidate' and r[7] is None))
print(' unparsed sample', [r[5] for r in rows if r[8] == 'unparsed'][:8])
