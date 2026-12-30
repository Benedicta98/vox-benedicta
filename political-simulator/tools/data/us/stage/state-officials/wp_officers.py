"""Parse 'current officeholder' tables of en.wikipedia list pages -> stage/wp_current_officers.csv, wp_state_supreme_courts.csv
Usage: python3 -I wp_officers.py RAW_WIKIPEDIA_DIR STAGE_DIR
Tertiary source (CC BY-SA 4.0): used for offices where NGA/Wikidata have no reliable current data."""
import sys, os, re, csv, json, collections
raw, stage = sys.argv[1], sys.argv[2]
STATES = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY','District of Columbia':'DC','Washington, D.C.':'DC','Puerto Rico':'PR','Guam':'GU','American Samoa':'AS','Northern Mariana Islands':'MP','U.S. Virgin Islands':'VI','United States Virgin Islands':'VI','Virgin Islands':'VI'}
def clean(s):
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S); s = re.sub(r'<ref[^>]*/>|<ref[^>]*>.*?</ref>', '', s, flags=re.S)
    s = re.sub(r'\{\{(?:efn|refn|sfn)[^{}]*(?:\{\{[^{}]*\}\}[^{}]*)*\}\}', '', s)
    s = re.sub(r'\{\{sortname\|([^|}]*)\|([^|}]*)(?:\|([^|}=]*))?(?:\|[^}]*)?\}\}', lambda m: (m.group(3) if m.group(3) and '=' not in m.group(3) and m.group(3).strip() else m.group(1) + ' ' + m.group(2)), s)
    s = re.sub(r'\{\{dts\|(?:format=\w+\|)?(\d{4})\|(\d{1,2})\|(\d{1,2})[^}]*\}\}', lambda m: f'{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}', s)
    s = re.sub(r'\{\{dts\|(?:format=\w+\|)?(\d{4})\|?(\d{1,2})?\}\}', lambda m: m.group(1) + (f'-{int(m.group(2)):02d}' if m.group(2) else ''), s)
    s = re.sub(r'\{\{(?:birth date and age|bda|birth date)\|(?:[a-z]+=\w+\|)?(\d{4})\|(\d{1,2})\|(\d{1,2})[^}]*\}\}', lambda m: f'{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}', s)
    s = re.sub(r'\[\[File:[^\]]*\]\]', '', s); s = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', s)
    s = re.sub(r'\{\{[Pp]arty (?:shading|cell|color)[^}]*\}\}\s*\|?', '', s); s = re.sub(r'\{\{[^{}]*\}\}', '', s); s = re.sub(r"'{2,}", '', s); s = re.sub(r'<[^>]+>', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()
def tables(text):
    for tb in re.findall(r'\{\|.*?\n\|\}', text, flags=re.S):
        rows = []
        for blk in re.split(r'\n\|-[^\n]*', tb):
            cells = []
            for line in re.split(r'\n(?=[|!])', blk):
                if not line or line[0] not in '|!' or line.startswith('|+') or line.startswith('{|') or line.startswith('|}'): continue
                for c in re.split(r'\|\||!!', line[1:]):
                    # drop cell attributes (text before a single pipe that is not inside a link/template)
                    depth = 0; cut = -1
                    for i, ch in enumerate(c):
                        if c[i:i + 2] in ('[[', '{{'): depth += 1
                        elif c[i:i + 2] in (']]', '}}'): depth -= 1
                        elif ch == '|' and depth == 0: cut = i; break
                    attr = c[:cut] if cut >= 0 else ''
                    cells.append(clean(c[cut + 1:] if cut >= 0 and re.search(r'=|\{\{[Pp]arty', attr) else c))
            if cells: rows.append(cells)
        yield rows
def load(name):
    return open(os.path.join(raw, name + '.wikitext'), encoding='utf-8').read(), json.load(open(os.path.join(raw, name + '.meta.json')))
def st_of(s):
    s = re.sub(r'\s*\(list\)|\s*\(.*?\)$', '', s).strip()
    return STATES.get(s) or next((v for k, v in STATES.items() if s.startswith(k)), '')
P = lambda s: 'D' if re.search(r'Democrat', s) else 'R' if re.search(r'Republican', s) else 'I' if re.search(r'Independent', s) else 'NP' if re.search(r'[Nn]on-?partisan', s) else 'PNP' if 'New Progressive' in s else 'PPD' if 'Popular Democratic' in s else s
out = []
def add(office, st, name, party, start, end, extra, m): out.append(dict(office=office, st=st, name=name, party=P(party), party_raw=party, start=start, term_end=end, extra=extra, wp_rev=m['revid'], wp_rev_date=m['timestamp'][:10]))
t, m = load('List_of_current_United_States_governors')
for rows in tables(t):
    for r in rows:
        st = st_of(r[0]) if r else ''
        if st and len(r) >= 8: r2 = [x for x in r if x != '']; add('gov', st, r2[1], r2[2], r2[-2] if re.match(r'\d{4}-', r2[-2]) else r2[-3], r2[-1] if re.match(r'\d{4}', r2[-1]) else r2[-2], 'born ' + next((x for x in r2 if re.match(r'\d{4}-\d\d-\d\d$', x)), ''), m)
t, m = load('List_of_current_United_States_lieutenant_governors')
for rows in tables(t):
    for r in rows:
        st = st_of(r[0]) if r else ''; r2 = [x for x in r if x != '']
        if st and len(r2) >= 6 and re.match(r'\d{4}', r2[-3]): add('ltgov', st, r2[1], r2[2], r2[-3], r2[-2], 'selection: ' + r2[-1], m)
t, m = load('State_attorney_general')
for rows in tables(t[t.index('==Current attorneys general=='):]):
    for r in rows:
        if len(r) >= 5 and st_of(r[1]): add('ag', st_of(r[1]), r[0], r[2], r[3], r[4], 'term limits: ' + (r[6] if len(r) > 6 else ''), m)
t, m = load('Secretary_of_state_U.S._state_government_')
for rows in tables(t[t.index('==Current secretaries of state=='):]):
    for r in rows:
        if len(r) >= 6 and st_of(r[1]): add('sos', st_of(r[1]), r[0], r[2], r[3], '', f'title: {r[4]}; type: {r[5]}', m)
with open(os.path.join(stage, 'wp_current_officers.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(out[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(out)
for o in ('gov', 'ltgov', 'ag', 'sos'):
    R = [r for r in out if r['office'] == o]; S = [r for r in R if r['st'] not in ('DC', 'PR', 'GU', 'AS', 'MP', 'VI')]
    print(o, 'rows', len(R), 'jurisdictions', len({r['st'] for r in R}), '| 50 states party', dict(collections.Counter(r['party'] for r in S)), '| bad start', [r['st'] for r in R if not re.match(r'\d{4}', r['start'])][:8], '| missing states', sorted(set(STATES.values()) - {r['st'] for r in R}))
# state supreme courts
t, m = load('State_supreme_court'); sc = []
for rows in tables(t[t.index('==List of state and territorial supreme courts=='):t.index('==Tribal supreme courts==')]):
    for r in rows:
        if len(r) >= 8 and re.match(r'\d+', r[1]):
            st = next((v for k, v in sorted(STATES.items(), key=lambda kv: -len(kv[0])) if k in r[0]), '')
            sc.append(dict(st=st, court=r[0], members=re.match(r'\d+', r[1]).group(0), selection=r[2], term_years=r[3], retirement_age=r[4], partisan_breakdown=r[5], chief_justice=r[6], chief_since=r[7], wp_rev=m['revid'], wp_rev_date=m['timestamp'][:10]))
with open(os.path.join(stage, 'wp_state_supreme_courts.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(sc[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(sc)
print('supreme courts', len(sc), 'jurisdictions', len({r['st'] for r in sc}), 'justices total (50 states, one court per state except OK/TX with two):', sum(int(r['members']) for r in sc if r['st'] not in ('DC', 'PR', 'GU', 'AS', 'MP', 'VI')), '| selection:', dict(collections.Counter(r['selection'] for r in sc)))
for r in sc[:6] + [x for x in sc if x['st'] in ('OK', 'TX', 'DC', 'PR')]: print('  ', r['st'], r['court'], r['members'], r['selection'], r['term_years'], r['retirement_age'], r['partisan_breakdown'], '|', r['chief_justice'], r['chief_since'])
