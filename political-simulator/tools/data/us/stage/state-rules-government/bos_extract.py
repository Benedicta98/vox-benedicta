#!/usr/bin/env python3
"""Turn the generic Book of the States 2021 row dump (bos_rows.py) + per-table text into tidy per-state fields.
usage: python3 -I bos_extract.py <bos2021_rows.json> <tables_dir> <out_json> <out_csv> <out_notes_json>
Every value is the book's own wording (trimmed); footnote markers such as "(a)" are kept in the value and the
footnote texts are written to <out_notes_json> keyed by table id. Reference date of the book: January-August 2021."""
import sys, json, re, csv, os, collections
rows = json.load(open(sys.argv[1], encoding='utf8'))
tdir = sys.argv[2]
ORDER = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC AS GU MP PR VI'.split()
S = {s: collections.OrderedDict() for s in ORDER}
warn = []
def R(t, st, pages=None):
    return [r for r in rows[t]['rows'].get(st, []) if pages is None or r['page'] in pages]
def put(st, k, v):
    if v is None: return
    v = re.sub(r'\s+', ' ', str(v)).strip()
    if v != '': S[st][k] = v
def yn(c):  # book glyphs
    c = c.strip()
    if c.startswith('*Y*'): return ('Yes ' + c[3:].strip()).strip()
    if c.startswith('…'): return ('No ' + c[1:].strip()).strip()
    return c
# ---------- notes (two-column footnote blocks) ----------
def notes_of(tid):
    txt = open(os.path.join(tdir, 't%s.txt' % tid.replace('.', '_')), encoding='utf8').read()
    out = collections.OrderedDict()
    for page in txt.split('=====PAGE ')[1:]:
        lines = page.split('\n')[1:]
        # the notes start at the first "Source"/"Key" line of the page, or at the top of a pure-notes page
        st = None
        for i, l in enumerate(lines):
            if re.match(r'^\s*(Sources?:|Key:|Note:)', l): st = i; break
        has_rows = any(r['page'] == int(page.split('=')[0]) for rs in rows[tid]['rows'].values() for r in rs)
        if st is None:
            if has_rows: continue
            st = 0
        blk = [l for l in lines[st:] if l.strip() and not re.search(r'T ?h ?e ?(B ?ook|Co ?unc)', l) and not re.match(r'^\s*TA ?BLE', l)]
        cnt = collections.Counter()
        for l in blk:
            for m in re.finditer(r' {2,}(\S)', l):
                if m.start(1) > 40: cnt[m.start(1)] += 1
        left, right = [], []
        if cnt:
            P = min(p for p, c in cnt.items() if c >= max(2, 0.25 * max(cnt.values())))
            for l in blk:
                cut = None
                for p in range(P - 1, P + 5):
                    if len(l) > p and l[p] != ' ' and l[max(0, p - 2):p].strip() == '' and p >= 2: cut = p; break
                if cut is None or len(l) <= P - 1: left.append(l.rstrip())
                else:
                    if l[:cut].strip(): left.append(l[:cut].rstrip())
                    right.append(l[cut:].rstrip())
        else: left = blk
        cur = None
        for l in left + ['<<<COLBREAK>>>'] + right:
            if l == '<<<COLBREAK>>>': continue
            m = re.match(r'^\s?\(([a-z]{1,3}(?:-\d+)?)\)\s*(.*)', l)
            if m and not l.startswith('   '):
                cur = m.group(1); out[cur] = out.get(cur, '') + ' ' + m.group(2) if cur in out else m.group(2)
            elif re.match(r'^\S', l) and not m:
                k = re.match(r'^(Sources?|Key|Note)', l)
                cur = '_' + k.group(1).lower() if k else (cur if cur else '_misc')
                out[cur] = (out.get(cur, '') + ' ' + l.strip()).strip()
            elif cur:
                out[cur] = (out[cur] + ' ' + l.strip()).strip()
    return {k: re.sub(r'(\w)- (\w)', r'\1\2', v) for k, v in out.items()}
NOTES = {}
for tid in rows:
    try: NOTES[tid] = notes_of(tid)
    except Exception as e: warn.append('notes %s: %r' % (tid, e))
# ---------- 1.3 constitutions ----------
for st in ORDER:
    r = R('1.3', st)
    if not r: continue
    c = r[0]['cells']
    put(st, 'const_n', c[0]); put(st, 'const_amend_adopted', c[-1]); put(st, 'const_amend_submitted', c[-2]); put(st, 'const_words', c[-3]); put(st, 'const_effective', c[-4])
    dates = c[1] if len(c) == 6 else ' '.join(x for cc in rows['1.3']['cont'].get(st, []) for x in cc['cells'] if re.match(r'^1[5-9]\d\d', x))
    if len(c) != 6:
        # wrapped rows put the first date line before the state line (attached to the previous state)
        prev = ORDER[ORDER.index(st) - 1]
        pre = [x for cc in rows['1.3']['cont'].get(prev, []) for x in cc['cells'] if re.match(r'^1[5-9]\d\d', x)]
        own = [x for cc in rows['1.3']['cont'].get(st, []) for x in cc['cells'] if re.match(r'^1[5-9]\d\d', x)]
        # of the two wrapped lines around this state, the one before belongs to it, the one after too
        dates = ' '.join(pre[-1:] + own[:1])
    put(st, 'const_adoption_dates', dates)
# ---------- 1.4 amendment by legislature ----------
for st in ORDER:
    r = R('1.4', st)
    if not r: continue
    c = r[0]['cells']
    if len(c) != 4: warn.append('1.4 %s %r' % (st, c))
    put(st, 'amend_leg_vote', c[0]); put(st, 'amend_two_sessions', c[1]); put(st, 'amend_ratification', c[2]); put(st, 'amend_limit_per_election', c[3] if len(c) > 3 else None)
# ---------- 1.5 amendment by initiative (text block) ----------
t15 = open(os.path.join(tdir, 't1_5.txt'), encoding='utf8').read()
cur = None; blocks = collections.OrderedDict()
NAMES15 = {'Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Florida':'FL','Illinois':'IL','Massachusetts':'MA','Michigan':'MI','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','South Dakota':'SD'}
for l in t15.split('\n'):
    if re.match(r'^\s*(Source|Key|See footnotes)', l): cur = None; continue
    m = re.match(r'^(' + '|'.join(NAMES15) + r')\b', l)
    if m: cur = NAMES15[m.group(1)]; blocks[cur] = []
    if cur and l.strip(): blocks[cur].append(l)
for st, ls in blocks.items():
    # three text columns: split every line at the two column starts found on the first line
    first = ls[0]; segs = [m for m in re.finditer(r'\S+(?: \S+)*', first)]
    cols = [[], [], []]
    starts = [s.start() for s in segs[1:4]] if len(segs) >= 4 else None
    if starts is None:  # a column gap collapsed to one space on the first line: fall back to the modal starts
        starts = [21, 80, 134]
    for l in ls:
        l = l.ljust(starts[2] + 1)
        a = l[(len(re.match(r'^\S+(?: \S+)*(?: \([a-z]\))*', l).group(0)) if l is ls[0] else 0):starts[1] - 0]
        cols[0].append(l[:starts[1]] if l is not ls[0] else l[starts[0] - 3:starts[1]] if starts[0] > 3 else a)
        cols[1].append(l[starts[1]:starts[2]]); cols[2].append(l[starts[2]:])
    txt = [re.sub(r'\s+', ' ', ' '.join(c)).strip() for c in cols]
    txt[0] = re.sub(r'^(?:\([a-z]\))+\s*', '', re.sub(r'^(' + '|'.join(NAMES15) + r')\s*', '', txt[0])).strip()
    put(st, 'amend_initiative', 'Yes'); put(st, 'amend_init_signatures', txt[0]); put(st, 'amend_init_distribution', txt[1]); put(st, 'amend_init_vote', txt[2])
for st in ORDER[:50]:
    if 'amend_initiative' not in S[st]: put(st, 'amend_initiative', 'No')
# ---------- 1.6 conventions ----------
for st in ORDER:
    r = R('1.6', st)
    if not r: continue
    c = r[0]['cells']
    put(st, 'conv_provision', c[0]); put(st, 'conv_by_initiative', c[1])
    if len(c) >= 6:
        put(st, 'conv_leg_vote', c[2]); put(st, 'conv_popular_vote_to_call', c[3]); put(st, 'conv_periodic_question', c[4]); put(st, 'conv_ratification_vote', c[5])
    elif len(c) == 5: put(st, 'conv_leg_vote', c[2]); put(st, 'conv_popular_vote_to_call', c[3]); put(st, 'conv_periodic_question', c[4])
    elif len(c) == 3: put(st, 'conv_periodic_question', c[2])
    else: warn.append('1.6 %s %r' % (st, c))
# ---------- 3.1 names ----------
for st in ORDER:
    r = R('3.1', st)
    if not r: continue
    c = r[0]['cells']
    if len(c) == 4: put(st, 'leg_name', c[0]); put(st, 'upper_name', c[1]); put(st, 'lower_name', c[2])
    else:
        put(st, 'leg_name', c[0] if not c[0].startswith('-') else 'Council'); put(st, 'upper_name', '(unicameral)'); put(st, 'lower_name', '(unicameral)')
# ---------- 3.2 sessions ----------
for st in ORDER:
    r = R('3.2', st)
    if not r: continue
    reg = [x for x in r if x['page'] in (45, 46)]; spe = [x for x in r if x['page'] in (47, 48)]
    if reg: put(st, 'session_frequency', reg[0]['cells'][0]); put(st, 'session_length_limit', reg[0]['cells'][-1])
    if spe: put(st, 'special_session_leg_may_call', spe[0]['cells'][0])
# ---------- 3.3 numbers and terms ----------
for st in ORDER:
    r = R('3.3', st)
    if not r: continue
    c = r[0]['cells']; j = ' '.join(c)
    uni = 'Unicameral' in j; nonp = 'Nonpartisan' in j
    if not uni and not nonp and len(c) == 13:
        put(st, 'upper_seats', c[4]); put(st, 'upper_term', c[5]); put(st, 'lower_seats', c[10]); put(st, 'lower_term', c[11]); put(st, 'leg_seats', c[12])
    elif uni:
        k = [i for i, x in enumerate(c) if 'Unicameral' in x][0]
        put(st, 'upper_seats', c[k - 2]); put(st, 'upper_term', c[k - 1]); put(st, 'leg_seats', c[-1]); put(st, 'unicameral', 'Yes')
    else:  # American Samoa: both houses non-partisan
        nums = [x for x in c if not x.startswith('-')]
        put(st, 'upper_seats', nums[0]); put(st, 'upper_term', nums[1]); put(st, 'lower_seats', nums[2]); put(st, 'lower_term', nums[3]); put(st, 'leg_seats', nums[4])
    if nonp: put(st, 'nonpartisan_legislature', 'Yes')
# ---------- 3.16 veto ----------
for st in ORDER:
    a = R('3.16', st, (87,)); b = R('3.16', st, (88,))
    if a:
        cells = list(zip(a[0]['cells'], a[0]['pos']))
        amt = [c for c, p in cells if p < 50]; oth = [c for c, p in cells if 60 <= p < 78]
        put(st, 'item_veto_amounts', yn(amt[0]) if amt else None); put(st, 'item_veto_language', yn(oth[0]) if oth else None)
        days = [c for c, p in cells if p >= 80]
        put(st, 'veto_days', ' / '.join(days))
    if b: put(st, 'veto_override', re.sub(r'\s+Date of signature$', '', b[0]['cells'][0]))
# ---------- 4.1 governors ----------
for st in ORDER:
    r = R('4.1', st, (126,))
    if not r: continue
    c = r[0]['cells']
    put(st, 'gov_term', c[1]); put(st, 'gov_term_limit', c[-5]); put(st, 'gov_lg_joint_election', c[-4]); put(st, 'gov_successor', c[-3])
# ---------- 4.4 powers ----------
for st in ORDER:
    r = R('4.4', st, (131,))
    if not r: continue
    c = r[0]['cells']
    if len(c) != 8: warn.append('4.4 %s %r' % (st, c)); continue
    for k, v in zip(['budget_gov_full', 'budget_gov_shared', 'item_veto_any_44', 'item_veto_amounts_44', 'item_veto_language_44', 'no_item_veto_44', 'veto_override_44', 'reorg_by_exec_order'], c): put(st, k, yn(v))
# ---------- 4.9 term limits of elected officials ----------
OFF49 = ['governor', 'lt_governor', 'secretary_of_state', 'attorney_general', 'treasurer', 'auditor', 'comptroller', 'education', 'agriculture', 'labor', 'insurance']
for st in ORDER:
    r = R('4.9', st, (141,))
    if not r: continue
    c = r[0]['cells']
    if len(c) != 11: warn.append('4.9 %s %r' % (st, c)); continue
    for k, v in zip(OFF49, c): put(st, 'tl49_' + k, v)
# ---------- 4.10 methods of selection ----------
FUN = ['Governor', 'Lieutenant governor', 'Secretary of state', 'Attorney general', 'Treasurer', 'Adjutant general', 'Administration', 'Agriculture', 'Auditor', 'Banking',
       'Budget', 'Civil rights', 'Commerce', 'Community affairs', 'Comptroller', 'Consumer affairs', 'Corrections', 'Economic development', 'Education', 'Election administration',
       'Emergency management', 'Employment services', 'Energy', 'Environmental protection', 'Finance', 'Fish & wildlife', 'General services', 'Health', 'Higher education', 'Highways',
       'Information systems', 'Insurance', 'Labor', 'Licensing', 'Mental health & developmental disabilities', 'Natural resources', 'Parks & recreation', 'Personnel', 'Planning', 'Post audit',
       'Pre-audit', 'Public library development', 'Public utility regulation', 'Purchasing', 'Revenue', 'Social services', 'Solid waste management', 'State police', 'Tourism', 'Transportation', 'Welfare']
SEL = {}
for st in ORDER:
    allc = []
    ok = True
    for pg, n in ((143, 10), (144, 10), (145, 10), (146, 10), (147, 11)):
        r = R('4.10', st, (pg,))
        if not r and allc: warn.append('4.10 %s: row missing on page %d of the book (filled with ?)' % (st, pg)); allc += ['?'] * n; continue
        if not r: ok = False; break
        c = r[0]['cells']
        if len(c) != n: warn.append('4.10 %s p%d has %d cells (expected %d): %r' % (st, pg, len(c), n, c)); c = (c + ['?'] * n)[:n]
        allc += c
    if not ok: continue
    SEL[st] = dict(zip(FUN, allc))
    el = [f for f, v in SEL[st].items() if re.match(r'^(CE|SE|CE/SE)\b', v)]
    put(st, 'elected_executives_410', '; '.join(el))
# ---------- 4.13 lieutenant governors ----------
for st in ORDER:
    r = R('4.13', st, (161,))
    if not r: continue
    c = r[0]['cells']
    put(st, 'lg_exists', 'No' if c[0].startswith('---') else 'Yes')
# ---------- 5.1 courts of last resort ----------
t51 = open(os.path.join(tdir, 't5_1.txt'), encoding='utf8').read().split('=====PAGE 211')[0]
COURT = {'S.C.': 'Supreme Court', 'S.J.C.': 'Supreme Judicial Court', 'C.A.': 'Court of Appeals', 'S.C.A.': 'Supreme Court of Appeals', 'C.C.A.': 'Court of Criminal Appeals'}
import importlib
NM = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY','Dist. of Columbia':'DC','Puerto Rico':'PR'}
rx_name = re.compile(r'^(' + '|'.join(sorted(NM, key=len, reverse=True)) + r')\b')
rx_court = re.compile(r'(S\.C\.A\.|S\.J\.C\.|C\.C\.A\.|S\.C\.|C\.A\.)\s+(★\S*)?\s*(★\S*)?\s+(\d+)(?:\s{1,24}(To age \d+|Life|\d+))?(?:\s|$)')
lines51 = t51.split('\n'); pend = []; last = None; C51 = collections.defaultdict(list)
for i, l in enumerate(lines51):
    m = rx_name.match(l); mc = rx_court.search(l)
    if mc:
        left_star = mc.group(2); right_star = mc.group(3)
        seg = l[mc.start():]
        # is the star in the 'at large' or 'by district' column? compare its offset with the court-name offset
        stars = [(mm.start(), mm.group(0)) for mm in re.finditer(r'★\S*', seg[:40])]
        basis = []
        for off, s in stars:
            basis.append(('at large' if off < 16 else 'by district') + (' ' + s[1:] if len(s) > 1 else ''))
        tail = l[mc.end():]
        cells = [x.group(0) for x in re.finditer(r'\S+(?: \S+)*', tail)]
        rec = {'court': COURT[mc.group(1)], 'judges': mc.group(4), 'term': mc.group(5) or '7/To age 70 (j)',  # New Jersey: the wrapped cell reads '7/To age' + '70 (j)'
                'chosen': ' and '.join(basis), 'cj_selection': cells[0] if cells else '', 'cj_term': cells[-1] if len(cells) > 1 else '', 'line': i}
        if m: last = NM[m.group(1)]; C51[last].append(rec)
        else: pend.append(rec)
    elif m:
        last = NM[m.group(1)]
        # a name-only line sits between the two court rows of Oklahoma / Texas: previous court row + next one
        if pend: C51[last].append(pend.pop())
    if mc and not m and last and pend and len(C51[last]) == 1 and lines51[i - 1].strip() and rx_name.match(lines51[i - 1]) and not rx_court.search(lines51[i - 1]):
        C51[last].append(pend.pop())
for st, recs in C51.items():
    recs.sort(key=lambda r: r['line'])
    put(st, 'colr_name', ' + '.join(r['court'] for r in recs)); put(st, 'colr_judges', ' + '.join(r['judges'] for r in recs)); put(st, 'colr_term', ' + '.join(r['term'] for r in recs))
    put(st, 'colr_chosen', recs[0]['chosen']); put(st, 'colr_cj_selection', recs[0]['cj_selection']); put(st, 'colr_cj_term', recs[0]['cj_term'])
# wrapped chief-justice selection text (Delaware, Hawaii, New York, Rhode Island, Vermont) is on the lines around the row
for st, recs in C51.items():
    if recs[0]['cj_selection'] == '' or True:
        i = recs[0]['line']
        up = lines51[i - 1].strip() if i > 0 else ''; dn = lines51[i + 1].strip() if i + 1 < len(lines51) else ''
        if up.startswith('Gubernatorial appointment from') and not rx_court.search(lines51[i - 1]):
            put(st, 'colr_cj_selection', up.split('   ')[0].strip() + ' ' + dn.split('   ')[0].strip())
# ---------- 5.6 selection and retention ----------
t56 = open(os.path.join(tdir, 't5_6.txt'), encoding='utf8').read()
t56 = re.sub(r'(?m)^District of\s*\n\s{10,}(.*)\nColumbia\s*$', lambda m: 'Dist. of Columbia              ' + m.group(1), t56)
rx56 = re.compile(r'^(?P<name>.*?)\s{2,}(?P<court>[A-Z][A-Za-z\.,\' ]+?)\s{2,}(?P<type>SC|IA)\s{2,}(?P<unexp>\S+(?: \(\w\))?)\s{2,}(?P<full>\S+(?: \(\w\))?)\s{2,}(?P<ret>\S+(?: \(\w\))?)\s{2,}(?P<geo>.+?)\s*$')
blk = []; C56 = collections.defaultdict(list)
def flush(name_idx, blk):
    pass
seq = []  # ('row', rec, name or None) / ('name', st)
for l in t56.split('\n'):
    if not l.strip() or l.startswith('=====') or re.match(r'^\s*(TABLE|Selection and|State or other|jurisdiction|STATE CO)', l): continue
    if re.match(r'^\s*(Sources?:|Key:)', l): seq.append(('end',)); continue
    m = rx_name.match(l)
    mm = rx56.match(('  ' + l) if not m else l)
    if mm and mm.group('type'):
        rec = {k: mm.group(k).strip() for k in ('court', 'type', 'unexp', 'full', 'ret', 'geo')}
        seq.append(('row', rec, NM[m.group(1)] if m else None))
    elif m and len(l.strip()) < 30: seq.append(('name', NM[m.group(1)]))
# group: the state label is vertically centred in its block -> k rows before a name-only line => block of 2k rows; k rows before a named row => 2k+1 rows
i = 0; buf = []
flat = [s for s in seq if s[0] != 'end']
i = 0
while i < len(flat):
    k = 0; j = i
    while j < len(flat) and flat[j][0] == 'row' and flat[j][2] is None: j += 1; k += 1
    if j >= len(flat): break
    if flat[j][0] == 'name':
        st = flat[j][1]; block = [x[1] for x in flat[i:j]] + [x[1] for x in flat[j + 1:j + 1 + k] if x[0] == 'row']; i = j + 1 + k
    else:
        st = flat[j][2]; block = [x[1] for x in flat[i:j + 1]] + [x[1] for x in flat[j + 1:j + 1 + k] if x[0] == 'row']; i = j + 1 + k
    C56[st] += block
for st, recs in C56.items():
    sc = [r for r in recs if r['type'] == 'SC']
    sc = sc[:1] + [r for r in sc[1:] if 'Criminal' in r['court']]  # Oklahoma, Texas; the book marks Tennessee's Court of Appeals 'SC' by mistake
    if not sc: warn.append('5.6 no SC row for ' + st); continue
    put(st, 'colr_sel_unexpired', ' + '.join(r['unexp'] for r in sc) if len(set(r['unexp'] for r in sc)) > 1 else sc[0]['unexp'])
    put(st, 'colr_sel_full_term', ' + '.join(r['full'] for r in sc) if len(set(r['full'] for r in sc)) > 1 else sc[0]['full'])
    put(st, 'colr_retention', ' + '.join(r['ret'] for r in sc) if len(set(r['ret'] for r in sc)) > 1 else sc[0]['ret'])
    put(st, 'colr_geo_basis', sc[0]['geo']); put(st, 'colr_name_56', ' + '.join(r['court'] for r in sc))
    put(st, 'intermediate_appellate_courts', ' + '.join(r['court'] for r in recs if r['type'] == 'IA'))
# ---------- 6.1 executive officials to be elected 2021-2025 ----------
def by_anchor(t, st, page, anchors):
    r = R(t, st, (page,))
    if not r: return None
    out = [''] * len(anchors)
    for c, p in zip(r[0]['cells'], r[0]['pos']):
        mid = p + len(c) / 2
        k = min(range(len(anchors)), key=lambda i: abs(anchors[i] - mid))
        out[k] = (out[k] + ' ' + c).strip()
    return out
def anchors_of(t, page, labels):
    txt = open(os.path.join(tdir, 't%s.txt' % t.replace('.', '_')), encoding='utf8').read().split('=====PAGE %d=====' % page)[1]
    for l in txt.split('\n'):
        if all(x in l for x in labels):
            return [l.index(x) + len(x) / 2 for x in labels]
for st in ORDER:
    for pg in (234, 235):
        a = anchors_of('6.1', pg, ['2021', '2022', '2023', '2024', '2025'])
        v = by_anchor('6.1', st, pg, a)
        if v:
            for y, x in zip(('2021', '2022', '2023', '2024', '2025'), v): put(st, 'exec_elected_' + y, x.replace('…', '').strip() or '-')
# ---------- 6.2 legislators to be elected ----------
for st in ORDER:
    r = R('6.2', st, (236,))
    if not r: continue
    c = r[0]['cells']
    if len(c) != 12: warn.append('6.2 %s %r' % (st, c)); continue
    for i, y in enumerate(('2021', '2022', '2023', '2024', '2025')):
        put(st, 'upper_elected_' + y, c[2 + 2 * i].replace('…', '-')); put(st, 'lower_elected_' + y, c[3 + 2 * i].replace('…', '-'))
# ---------- 6.9 initiative and referendum ----------
for st in ORDER:
    r = R('6.9', st, (257,))
    if not r: continue
    c = r[0]['cells']
    if len(c) != 7: warn.append('6.9 %s %r' % (st, c)); continue
    for k, v in zip(['init_const_direct', 'init_const_indirect', 'ref_const_legislative', 'init_statute_direct', 'init_statute_indirect', 'ref_statute_legislative', 'ref_statute_citizen'], c):
        put(st, k, 'Yes' + v[1:] if v.startswith('★') else ('No' + v[1:] if v.startswith('…') else v))
# ---------- 6.18 recall ----------
for st in ORDER:
    r = R('6.18', st)
    if not r: continue
    c = r[0]['cells']; put(st, 'recall_state_officials', c[0]); put(st, 'recall_scope', c[1] if len(c) > 1 else None)
# ---------- 7.14 budget calendars (NASBO, Budget Processes in the States 2021) ----------
for st in ORDER:
    a = R('7.14', st, (336,)); b = R('7.14', st, (337, 338))
    if a:
        fy = [c for c in a[0]['cells'] if re.match(r'^(July|Oct\.|April|Sept\.|Jan\.) 1\b', c)]
        put(st, 'fiscal_year_begins', fy[-1] if fy else '?')
        if not fy: warn.append('7.14 FY %s %r' % (st, a[0]['cells']))
    if b:
        cells = list(zip(b[0]['cells'], b[0]['pos']))
        v = [c for c, p in cells if 76 <= p < 100]; put(st, 'budget_votes_required', v[0] if v else None)
        v = [c for c, p in cells if 104 <= p < 120]; put(st, 'legislative_cycle', v[0] if v else None)
        v = [c for c, p in cells if 132 <= p < 146]; put(st, 'budget_annual', yn(v[0]) if v else None)
        v = [c for c, p in cells if 156 <= p < 175]; put(st, 'budget_biennial_first_fy', yn(v[0]) if v else None)
# ---------- 7.23 / 7.26 / 7.28 taxes, tax year 2021 ----------
for st in ORDER:
    r = R('7.23', st)
    if r: put(st, 'sales_tax_rate_2021', r[0]['cells'][0])
    r = R('7.26', st, (375,))
    if r:
        j = ' '.join(r[0]['cells'])
        m = re.search(r'\((No state income tax|State income tax[^)]*)\)\s*(\(\w\))?', j)
        if m: put(st, 'income_tax_2021', m.group(1) + (' ' + m.group(2) if m.group(2) else ''))
        else:
            nums = re.findall(r'\d+\.\d+(?: \(\w+\))?', ' '.join(r[0]['cells'][:3]))
            cont = [x for cc in rows['7.26']['cont'].get(st, []) + rows['7.26']['cont'].get(ORDER[ORDER.index(st) - 1], []) for x in cc['cells']]
            put(st, 'income_tax_2021', ' - '.join(nums[:2]))
    r = R('7.28', st, (378,))
    if r:
        c0 = r[0]['cells'][0]
        put(st, 'corporate_tax_2021', 'No corporate income tax' if c0.startswith('---') else c0)
json.dump({'meta': {'source': 'The Council of State Governments, The Book of the States 2021 (vol. 53), PDF hosted by the National Governors Association',
                    'url': 'https://www.nga.org/wp-content/uploads/2022/10/CSG-book-of-the-states-2021.pdf', 'reference': 'tables dated January-August 2021', 'proof': 'opened'},
           'states': S, 'selection_methods_4_10': SEL, 'courts_5_6': C56}, open(sys.argv[3], 'w', encoding='utf8'), ensure_ascii=False, indent=1)
keys = []
for st in ORDER:
    for k in S[st]:
        if k not in keys: keys.append(k)
with open(sys.argv[4], 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['usps'] + keys)
    for st in ORDER: w.writerow([st] + [S[st].get(k, '') for k in keys])
json.dump(NOTES, open(sys.argv[5], 'w', encoding='utf8'), ensure_ascii=False, indent=1)
print('fields', len(keys), 'states', len(S)); print('\n'.join(warn))
for k in keys: print('%-32s %d' % (k, sum(1 for s in ORDER if k in S[s])))
