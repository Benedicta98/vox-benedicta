"""supremecourt.gov members_text + senate.gov Supreme Court nominations (+ Wikipedia cross-check) ->
justices.json, justices.csv, scotus_nominations.csv.  Usage: python3 -I parse_scotus.py <raw_family_dir> <stage_dir>"""
import sys, os, re, json, csv, datetime, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tables import grid, clean, extract
from bs4 import BeautifulSoup
R, S = sys.argv[1], sys.argv[2]
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
def iso(s):
    m = re.search(r'([A-Z][a-z]+)\.?\s+(\d{1,2}),?\s*(\d{4})', s or '')  # comma optional: source has 'December 10 1877'
    if not m: return None
    mon = [i for i, x in enumerate(MONTHS) if x.startswith(m.group(1)[:3])]
    return datetime.date(int(m.group(3)), mon[0] + 1, int(m.group(2))).isoformat() if mon else None
# ---------- official list
t = extract(f'{R}/supremecourt/members_text.html')
rows = []
for tab, role in ((t[1], 'Chief Justice'), (t[2], 'Associate Justice')):
    for r in tab['rows'][1:]:
        name, state, pres, oath, end = r[1:6]
        if not name: continue
        mk = re.match(r'\(([abc])\)', oath)
        last, _, first = name.partition(', ')
        rows.append({'role': role, 'name_raw': name, 'last': last.strip(), 'given': first.strip(), 'state_appointed_from': state, 'appointed_by': pres,
                     'oath': iso(oath), 'oath_source_mark': mk.group(1) if mk else '', 'service_end': iso(end) if end.strip() else None})
print('official rows: chiefs', sum(r['role'] == 'Chief Justice' for r in rows), 'associates', sum(r['role'] != 'Chief Justice' for r in rows), 'distinct name strings', len({r['name_raw'] for r in rows}), '(two different John Marshall Harlans share one string -> 116 persons)')
print(' unparsed oath', [r['name_raw'] for r in rows if not r['oath']], '| sitting', [r['last'] for r in rows if not r['service_end']])
# ---------- Senate nominations
soup = BeautifulSoup(open(f'{R}/senate/SupremeCourtNominations1789present.html', encoding='utf-8').read(), 'lxml')
g = max((grid(x) for x in soup.find_all('table') if x.find_parent('table')), key=len)
noms = []; pres = None
for r in g[1:]:
    u = list(dict.fromkeys(r))
    if len(u) == 1:
        if u[0].startswith('President'): pres = u[0].replace('President ', '').strip(' ,')
        continue
    name, _, fn = r[0].partition(' ^')
    vote = r[6].strip(); m = re.match(r'(\d+)\s*-\s*(\d+)', vote)
    noms.append({'president': pres, 'nominee': name.strip(), 'footnote': fn, 'to_replace': r[2].strip(), 'nominated': iso(r[4]), 'nominated_raw': r[4], 'vote_raw': vote,
                 'yeas': int(m.group(1)) if m else None, 'nays': int(m.group(2)) if m else None, 'result': r[8].strip(), 'result_date': iso(r[10]), 'result_date_raw': r[10]})
noms.reverse()  # chronological
with open(f'{S}/scotus_nominations.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=list(noms[0].keys())); w.writeheader(); w.writerows(noms)
print('senate nominations', len(noms), collections.Counter(n['result'] for n in noms))
# ---------- join official rows with confirmed nominations
def key(s): return re.sub(r'[^a-z]', '', s.lower())
def same_person(official_last, nominee):
    """surname match tolerant of 'Stanley Matthews' and 'Devanter, Willis Van' in the Senate table"""
    a = set(re.findall(r'[a-z]+', official_last.lower())); b = set(re.findall(r'[a-z]+', nominee.lower()))
    return key(nominee.split(',')[0]) == key(official_last) or a <= b
conf = [n for n in noms if n['result'] == 'C']
used = set()
for r in sorted(rows, key=lambda r: r['oath']):
    cands = [(abs((datetime.date.fromisoformat(r['oath']) - datetime.date.fromisoformat(n['result_date'] or n['nominated'])).days), i, n) for i, n in enumerate(conf)
             if i not in used and same_person(r['last'], n['nominee']) and (n['result_date'] or n['nominated'])]
    cands = [c for c in cands if c[0] < 800]
    if cands:
        _, i, n = min(cands, key=lambda c: c[0]); used.add(i); r['nomination'] = n; continue
    # no confirmed nomination: recess appointee whose nomination later failed (John Rutledge as Chief Justice, 1795)
    other = [n for n in noms if n['result'] != 'C' and same_person(r['last'], n['nominee']) and n['nominated'] and abs((datetime.date.fromisoformat(r['oath']) - datetime.date.fromisoformat(n['nominated'])).days) < 400]
    r['nomination'] = dict(other[0], unconfirmed=True) if other else None
print(' official rows without confirmed nomination:', [(r['name_raw'], r['oath'], (r['nomination'] or {}).get('result')) for r in rows if not r['nomination'] or r['nomination'].get('unconfirmed')])
print(' confirmed nominations not matched to an official row:', [(n['nominee'], n['result_date'], n['footnote']) for i, n in enumerate(conf) if i not in used])
# ---------- seat chains from "To Replace"
rows.sort(key=lambda r: (r['oath'], r['role'] != 'Chief Justice'))
seat_of = {}   # last-name key -> seat currently/last held (most recent holder with that surname)
nseat = 0; issues = []
for r in rows:
    n = r['nomination']; rep = n['to_replace'] if n else ''
    if r['role'] == 'Chief Justice':
        r['seat'] = 'CJ'
    elif rep and key(rep) in seat_of:
        r['seat'] = seat_of[key(rep)]
    else:
        nseat += 1; r['seat'] = f'AJ{nseat}'
        r['seat_origin'] = 'new seat created by statute' if 'new seat' in rep else ('original 1789 seat' + (f' (first nominee {rep} declined)' if rep else ''))
        if rep and 'new seat' not in rep and not any(x['nominee'].startswith(rep) and x['result'] == 'D' for x in noms): issues.append((r['name_raw'], 'to_replace not found', rep))
    r['replaces'] = rep or None
    if r['role'] != 'Chief Justice': seat_of[key(r['last'])] = r['seat']
    else:
        # a sitting associate elevated to chief keeps the surname key pointing at the associate seat he vacated
        pass
print(' associate seats created:', nseat, '| issues', issues)
chains = collections.defaultdict(list)
for r in rows: chains[r['seat']].append(r)
for s, c in chains.items():
    for a, b in zip(c, c[1:]):
        if a['service_end'] is None or a['service_end'] > b['oath']: issues.append((s, 'overlap', a['name_raw'], a['service_end'], b['name_raw'], b['oath']))
print(' chain overlaps:', [i for i in issues if i[1] == 'overlap'])
for s in sorted(chains, key=lambda x: (x != 'CJ', int(x[2:]) if x != 'CJ' else 0)):
    c = chains[s]; print(f'  {s}: {len(c)} holders, {c[0]["oath"]} -> {c[-1]["service_end"] or "sitting (" + c[-1]["last"] + ")"}')
# ---------- Wikipedia cross-check (non-official): "Succeeded" column
try:
    j = json.load(open(f'{R}/wikipedia/List_of_justices_of_the_Supreme_Court_of_the_United_States.json'))
    wsoup = BeautifulSoup(j['parse']['text'], 'lxml')
    wt = max((grid(x) for x in wsoup.find_all('table')), key=len)
    wp = []
    for r in wt[1:]:
        if len(r) < 10 or not r[0].strip().split()[0].isdigit(): continue
        nm = re.sub(r'\s*\(.*', '', r[2]).strip(); wp.append({'no': int(r[0].split()[0]), 'name': nm, 'position': r[4], 'succeeded': re.sub(r'\s*\^.*', '', r[5]).strip(), 'term': r[7]})
    diff = []
    for r in rows:
        if r['role'] == 'Chief Justice' and r['nomination'] and r['nomination']['footnote']: pass
        cand = [w for w in wp if key(w['name'].split()[-1].replace('Jr.', '')) == key(r['last']) or key(r['last']) in key(w['name'])]
        cand = [w for w in cand if iso(w['term']) and abs((datetime.date.fromisoformat(iso(w['term'])) - datetime.date.fromisoformat(r['oath'])).days) < 400 and (('Chief' in w['position']) == (r['role'] == 'Chief Justice'))]
        if not cand: diff.append((r['name_raw'], r['role'], 'no wikipedia row')); continue
        w = cand[0]; r['wikipedia_no'] = w['no']
        ws = w['succeeded']; mine = r['replaces'] or 'Inaugural'
        if key(ws.split()[-1]) != key(mine.split()[-1]) and not (ws in ('Inaugural', 'New seat') and r['replaces'] is None): diff.append((r['name_raw'], 'senate:', mine, 'wikipedia:', ws))
        if iso(w['term']) != r['oath']: r['wikipedia_start_differs'] = iso(w['term'])
    print(' wikipedia rows', len(wp), '| succession differences vs Senate "To Replace":', diff)
    print(' start-date differences vs Wikipedia:', [(r['name_raw'], r['oath'], r['wikipedia_start_differs']) for r in rows if r.get('wikipedia_start_differs')])
except Exception as e:
    print('wikipedia cross-check failed', repr(e))
# ---------- write
out = []
for r in rows:
    n = r.pop('nomination')
    r.update({'senate_result': n['result'] if n else None, 'nominated': n['nominated'] if n else None, 'confirmed': (n['result_date'] if n and n['result'] == 'C' else None), 'vote_raw': n['vote_raw'] if n else None, 'yeas': n['yeas'] if n else None, 'nays': n['nays'] if n else None,
              'nominating_president_senate': n['president'] if n else None})
    out.append(r)
json.dump({'sources': ['https://www.supremecourt.gov/about/members_text.aspx', 'https://www.senate.gov/legislative/nominations/SupremeCourtNominations1789present.htm',
                       'cross-check only: https://en.wikipedia.org/wiki/List_of_justices_of_the_Supreme_Court_of_the_United_States'],
           'notes': 'oath = date judicial oath taken (supremecourt.gov); oath_source_mark a/b/c as defined on that page (c = questionable authority). seat = CJ or AJ1..AJ10, chained through the Senate table\'s "To Replace" column; AJ seat numbers are this parser\'s labels in order of creation, not official numbers.',
           'justices': out}, open(f'{S}/justices.json', 'w'), ensure_ascii=False, indent=1)
with open(f'{S}/justices.csv', 'w', newline='') as f:
    cols = ['seat', 'seat_origin', 'role', 'name_raw', 'state_appointed_from', 'appointed_by', 'oath', 'oath_source_mark', 'service_end', 'replaces', 'senate_result', 'nominated', 'confirmed', 'vote_raw', 'yeas', 'nays']
    w = csv.DictWriter(f, fieldnames=cols, extrasaction='ignore'); w.writeheader(); w.writerows(out)
cur = [r for r in out if not r['service_end']]
print('current court:', [(r['last'], r['role'][:5], r['appointed_by'], r['oath'], r['seat']) for r in cur])
