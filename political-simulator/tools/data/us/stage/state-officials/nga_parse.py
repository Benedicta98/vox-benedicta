"""Parse NGA governor pages (current + former, individual) -> stage CSVs.
Usage: python3 -I nga_parse.py RAW_NGA_DIR STAGE_DIR
Outputs: nga_governor_terms.csv (one row per term, exact dates), nga_governors_current.csv, nga_elections.csv (2018-2026 election tables/maps)."""
import sys, re, html, os, csv, json, datetime
raw, stage = sys.argv[1], sys.argv[2]
ABBR = {'alabama':'AL','alaska':'AK','american-samoa':'AS','arizona':'AZ','arkansas':'AR','california':'CA','colorado':'CO','connecticut':'CT','delaware':'DE','florida':'FL','georgia':'GA','guam':'GU','hawaii':'HI','idaho':'ID','illinois':'IL','indiana':'IN','iowa':'IA','kansas':'KS','kentucky':'KY','louisiana':'LA','maine':'ME','maryland':'MD','massachusetts':'MA','michigan':'MI','minnesota':'MN','mississippi':'MS','missouri':'MO','montana':'MT','nebraska':'NE','nevada':'NV','new-hampshire':'NH','new-jersey':'NJ','new-mexico':'NM','new-york':'NY','north-carolina':'NC','north-dakota':'ND','northern-mariana-islands':'MP','ohio':'OH','oklahoma':'OK','oregon':'OR','pennsylvania':'PA','puerto-rico':'PR','rhode-island':'RI','south-carolina':'SC','south-dakota':'SD','tennessee':'TN','texas':'TX','utah':'UT','vermont':'VT','virgin-islands':'VI','virginia':'VA','washington':'WA','west-virginia':'WV','wisconsin':'WI','wyoming':'WY'}
NAME2ABBR = {k.replace('-', ' '): v for k, v in ABBR.items()}
def text_lines(path):
    t = open(path, encoding='utf-8').read()
    b = re.sub(r'<script.*?</script>|<style.*?</style>|<!--.*?-->', '', t, flags=re.S)
    m = re.search(r'<main.*?</main>', b, flags=re.S)
    if m: b = m.group(0)
    b = html.unescape(re.sub(r'<[^>]+>', '\n', b))
    return [l.strip() for l in b.split('\n') if l.strip()]
def d(s):
    s = s.strip().replace('Sept.', 'Sep').replace('.', '')
    if re.fullmatch(r'Current|Present', s, flags=re.I): return ''
    for f in ('%B %d, %Y', '%b %d, %Y', '%d %b %Y', '%d-%b-%Y', '%B %d %Y', '%d %B %Y'):
        try: return datetime.datetime.strptime(s, f).date().isoformat()
        except ValueError: pass
    return '?' + s
LABELS = {'Terms', 'Party', 'Born', 'Birth State', 'School', 'About', 'Staff', 'Spouse', 'Family', 'Military Service', 'Died', 'Passed', 'Awards', 'National Office(s) Served', 'Source', 'Sources', 'Contact Information', 'Additional Information', 'Resigned', 'Succeeded', 'Higher Offices Served', 'Higher Office(s) Served', 'Status'}
def person(path):
    L = text_lines(path)
    i = next(k for k, l in enumerate(L) if l.startswith('Gov. '))
    rec = {'state_name': L[i - 1], 'name': L[i][5:], 'terms': []}
    key = None
    for l in L[i + 1:]:
        if l in LABELS: key = l; continue
        if key == 'Terms':
            m = re.fullmatch(r'(.+?\d{4})\s*[-–]\s*(.+)', l)
            if m: rec['terms'].append((d(m.group(1)), d(m.group(2))))
            else: rec.setdefault('terms_raw', []).append(l)
        elif key in ('Party', 'Born', 'Birth State', 'Died', 'Passed', 'Resigned', 'Succeeded') and key not in rec: rec[key] = l
        elif key == 'About': break
    return rec
terms, cur = [], []
for f in sorted(os.listdir(os.path.join(raw, 'state'))):
    r = person(os.path.join(raw, 'state', f)); st = ABBR[f[:-5]]
    cur.append(dict(st=st, name=r['name'], party=r.get('Party', ''), born=d(r.get('Born', '')) if r.get('Born') else '', birth_state=r.get('Birth State', ''), first_start=min(a for a, b in r['terms']), current_term_start=max(a for a, b in r['terms']), n_terms=len(r['terms']), url=f'https://www.nga.org/governors/{f[:-5]}/'))
    for a, b in r['terms']: terms.append(dict(st=st, slug=f[:-5], name=r['name'], start=a, end=b, party=r.get('Party', ''), born=cur[-1]['born'], died='', current=1, url=cur[-1]['url']))
state_of = {}
for row in csv.DictReader(open(os.path.join(stage, 'nga_former_governors.csv'), encoding='utf-8')): state_of.setdefault(row['slug'], []).append(row)
bad = []
for f in sorted(os.listdir(os.path.join(raw, 'governor'))):
    slug = f[:-5]; r = person(os.path.join(raw, 'governor', f)); st = NAME2ABBR.get(r['state_name'].lower().replace('u.s. ', ''), '')
    if not st: st = ABBR[state_of[slug][0]['slug_state']]
    if not r['terms'] or r.get('terms_raw'): bad.append((slug, r.get('terms_raw'), r['terms']))
    for a, b in r['terms']: terms.append(dict(st=st, slug=slug, name=r['name'], start=a, end=b, party=r.get('Party', ''), born=d(r['Born']) if r.get('Born') else '', died=d(r.get('Died') or r.get('Passed') or '') if (r.get('Died') or r.get('Passed')) else '', current=0, url=f'https://www.nga.org/governor/{slug}/'))
terms.sort(key=lambda r: (r['st'], r['start']))
def w(name, rows):
    with open(os.path.join(stage, name), 'w', newline='', encoding='utf-8') as fh:
        cw = csv.DictWriter(fh, fieldnames=list(rows[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(rows)
w('nga_governor_terms.csv', terms); w('nga_governors_current.csv', cur)
print('current governors', len(cur), 'term rows', len(terms), 'unparsed dates', sum(1 for r in terms if r['start'].startswith('?') or r['end'].startswith('?')), 'pages with odd term lines', len(bad))
for b in bad[:20]: print('  odd:', b)
import collections
print('current party:', collections.Counter(r['party'] for r in cur))
# ---- elections page ----
t = open(os.path.join(raw, 'elections.html'), encoding='utf-8').read()
maps = json.loads(re.search(r'var iMapsData = (\{.*?\});\s*\n', t, flags=re.S).group(1))['data']
el = []
for mp in maps:
    year = re.search(r'\d{4}', mp['title']).group(0)
    for rg in mp.get('regions') or []:
        c = [x.strip() for x in html.unescape(re.sub(r'<[^>]+>', '\n', rg['content'])).split('\n') if x.strip()]
        txt = ' | '.join(c)
        # c = cleaned text lines of the tooltip; walk them as label/value pairs, then candidate lines, then legend lines
        info, cand, legend, i = {}, [], {}, 1
        while i < len(c):
            l = c[i]
            if l.endswith(':') and l[:-1] in ('Primary Date', 'Filing Deadline', 'Incumbent', 'Length of Regular Terms', 'Maximum Terms', 'Maximum Consecutive Terms', 'Maximum Lifetime Terms') and i + 1 < len(c):
                info[l[:-1]] = c[i + 1]; i += 2
                if l == 'Incumbent:' and i < len(c) and c[i] in ('*', '**'): info['Incumbent'] += c[i]; i += 1
                continue
            m = re.match(r'^(\*{1,2})\s*(.+)$', l)
            if m and re.search(r'Winner|[Tt]erm|Elect', m.group(2)): legend[m.group(1)] = m.group(2)
            elif l in ('*', '**') and i + 1 < len(c) and re.search(r'Winner|[Tt]erm|Elect', c[i + 1]): legend[l] = c[i + 1]; i += 1
            elif l.startswith('Inauguration Date'): info['Inauguration Date'] = l.split(':', 1)[1].strip() or (c[i + 1] if i + 1 < len(c) else '')
            elif re.search(r'Candidates:?$|^Independents:$', l): pass
            elif l in ('*', '**') and cand: cand[-1] += l
            else: cand.append(l)
            i += 1
        winmark = next((k for k, v in legend.items() if re.search(r'Winner|Elect', v)), None)
        tlmark = next((k for k, v in legend.items() if re.search(r'[Tt]erm', v)), None)
        clist = []
        for l in cand:
            m = re.match(r'^(?:Gov\.\s*|Lt\. Gov\.\s*)?(.+?)\s*(\*{0,2})\s*(?:\(([^)]+)\))?\s*(\*{0,2})$', l)
            clist.append((m.group(1).strip(), {'Independent': 'I'}.get(m.group(3) or '', m.group(3) or ''), m.group(2) or m.group(4)))
        winner = [x for x in clist if winmark and x[2] == winmark]
        incn = re.sub(r'^Gov\.\s*', '', info.get('Incumbent', '')); incstar = re.search(r'\*+$', incn); incn = incn.rstrip('* ').strip()
        norm = lambda n: re.sub(r'[^a-z]', '', n.lower())
        on_ballot = any(norm(incn) == norm(n) or norm(incn.split()[-1]) == norm(n.split()[-1]) and norm(incn)[:3] == norm(n)[:3] for n, p_, s_ in clist)
        mx = info.get('Maximum Consecutive Terms') or info.get('Maximum Lifetime Terms') or info.get('Maximum Terms') or ''
        el.append(dict(year=year, st=rg['id'][3:], state=rg['name'], incumbent=incn, incumbent_term_limited=int(bool(incstar and tlmark and incstar.group(0) == tlmark)), incumbent_on_ballot=int(on_ballot), term_years=(re.search(r'\d+', info.get('Length of Regular Terms', '')) or [''])[0], max_terms=mx, max_terms_kind='consecutive' if 'Maximum Consecutive Terms' in info else 'lifetime' if 'Maximum Lifetime Terms' in info else 'unspecified' if mx else 'none stated', primary_date=d(info['Primary Date']) if info.get('Primary Date') else '', candidates='; '.join(f'{n} ({p_})' if p_ else n for n, p_, s_ in clist), winner=winner[0][0] if len(winner) == 1 else '', winner_party=winner[0][1] if len(winner) == 1 else '', winner_is_incumbent=int(len(winner) == 1 and on_ballot and norm(winner[0][0].split()[-1]) == norm(incn.split()[-1])), inauguration=d(info['Inauguration Date']) if info.get('Inauguration Date') else '', raw=txt))
# 2018-2021: plain HTML tables (state / governor-elect / party / inauguration date)
blank = dict(incumbent='', incumbent_term_limited='', incumbent_on_ballot='', term_years='', max_terms='', max_terms_kind='', primary_date='', candidates='', winner_is_incumbent='')
for m in re.finditer(r'<table[^>]*id="footable_(\d+)".*?</table>', t, flags=re.S):
    year = {'48644': '2021', '48645': '2020', '48650': '2019', '48653': '2018'}[m.group(1)]
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', m.group(0), flags=re.S):
        td = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>', tr, flags=re.S)]
        if len(td) == 4 and td[0].lower() in NAME2ABBR: el.append(dict(year=year, st=NAME2ABBR[td[0].lower()], state=td[0], **blank, winner=td[1], winner_party={'Democratic': 'D', 'Republican': 'R'}.get(td[2], td[2]), inauguration=d(td[3]), raw=' | '.join(td)))
# 2025: plain text block (New Jersey, Virginia)
L = text_lines(os.path.join(raw, 'elections.html')); i0 = L.index('2025 Elections'); i1 = L.index('2024 Elections'); blk = L[i0:i1]; k = 0
while k < len(blk):
    if blk[k].lower() in NAME2ABBR:
        j = k + 1; seg = []
        while j < len(blk) and blk[j].lower() not in NAME2ABBR and not blk[j].startswith('Incumbent Governor Term'): seg.append(blk[j]); j += 1
        txt = ' | '.join(seg); ci = seg.index('General Election Candidates'); cands = [re.match(r'^(.+?)\s*\(([A-Z])\)(\*{0,2})$', x) for x in seg[ci + 1:]]; cands = [c for c in cands if c]
        win = [c for c in cands if c.group(3) == '**']; inc = seg[seg.index('Incumbent:') + 1].replace('Gov. ', '')
        el.append(dict(year='2025', st=NAME2ABBR[blk[k].lower()], state=blk[k], incumbent=inc, incumbent_term_limited=int(seg[seg.index('Incumbent:') + 2] == '*'), incumbent_on_ballot=0, term_years=re.search(r'Length of Regular Terms: (\d+)', txt).group(1), max_terms=re.search(r'Maximum Terms: (\d+)', txt).group(1), max_terms_kind='unspecified', primary_date=d(re.search(r'Primary Date: ([^|]+)', txt).group(1)), candidates='; '.join(f'{c.group(1)} ({c.group(2)})' for c in cands), winner=win[0].group(1), winner_party=win[0].group(2), winner_is_incumbent=0, inauguration='', raw=txt))
        k = j
    else: k += 1
w('nga_elections.csv', el)
by = collections.Counter(r['year'] for r in el); print('election map regions by year', dict(by))
e26 = [r for r in el if r['year'] == '2026']
print('2026: races', len(e26), 'winners parsed', sum(1 for r in e26 if r['winner']), 'winner party', collections.Counter(r['winner_party'] for r in e26), 'incumbent term-limited', sum(r['incumbent_term_limited'] for r in e26), 'incumbent not on ballot', sum(1 - r['incumbent_on_ballot'] for r in e26), 'incumbents re-elected', sum(r['winner_is_incumbent'] for r in e26), 'incumbents defeated', sum(1 for r in e26 if r['incumbent_on_ballot'] and not r['winner_is_incumbent']))
for r in e26: print(' ', r['st'], '| inc:', r['incumbent'], 'TL' if r['incumbent_term_limited'] else '', 'on-ballot' if r['incumbent_on_ballot'] else 'not-on-ballot', '| max', r['max_terms'], r['max_terms_kind'], '| winner:', r['winner'], r['winner_party'], 'INC' if r['winner_is_incumbent'] else 'NEW', '| cands:', r['candidates'])
for y in ('2025', '2024', '2023', '2022', '2021', '2020', '2019', '2018'):
    ey = [r for r in el if r['year'] == y]; print(y, 'races', len(ey), 'winners', sum(1 for r in ey if r['winner']), collections.Counter(r['winner_party'] for r in ey), 'no winner parsed:', [r['st'] for r in ey if not r['winner']])
