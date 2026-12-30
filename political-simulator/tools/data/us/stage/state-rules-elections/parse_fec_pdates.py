"""Parse FEC 'Primary Dates and Candidate Filing Deadlines' PDFs (2012-2026) into a tidy CSV.
usage: python3 -I parse_fec_pdates.py <rawFecDir> <outCsv>
Needs pdftotext (poppler). One row per state x year x table (pres|cong).
"""
import sys, os, re, csv, subprocess, datetime
raw, out = sys.argv[1], sys.argv[2]
STATES = {'Alabama':'AL','Alaska':'AK','American Samoa':'AS','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','D.C.':'DC','District of Columbia':'DC','Florida':'FL','Georgia':'GA','Guam':'GU','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','N. Mariana Islands':'MP','N. Mariana Is.':'MP','Northern Mariana Islands':'MP','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Puerto Rico':'PR','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Virgin Islands':'VI','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY'}
NAMES = sorted(STATES, key=len, reverse=True)
PAD = {2020, 2024, 2026}  # years whose PDFs zero-pad the day (2026 does not, handled by generic rule)

def fields(line):
    return [(m.start(), m.end(), m.group()) for m in re.finditer(r'\S+(?: \S+)*', line)]

def iso(tok, year, padded=False):
    """first date in a cell -> ISO; trailing footnote digits are glued to the day in the PDF text (e.g. 8/132 = 8/13 note 2, 3/612 = 3/6 note 12)."""
    m = re.match(r'^(\d{1,2})/(\d{1,4})(?:/(\d{2,4}))?', tok)
    if not m: return ''
    mo, d, y = int(m.group(1)), m.group(2), m.group(3)
    yr = year if y is None else (int(y) if len(y) == 4 else 2000 + int(y))
    for cand in ([d] if y is not None else [d[:2], d[:1]]):
        try: return datetime.date(yr, mo, int(cand)).isoformat()
        except ValueError: pass
    return ''

rows = []
def flush(sec):
    """classify the fields of one page section by column position (headers are not aligned with the data)."""
    if not sec: return
    firsts = sorted((a + b) / 2 for r in sec for (a, b, t) in r['f'][:1])
    mids = sorted((r['f'][1][0] + r['f'][1][1]) / 2 for r in sec if len(r['f']) == 3 and not r['cont'])
    if not firsts or not mids: return
    P = firsts[len(firsts) // 4]; F = mids[len(mids) // 2]
    lo, hi = P + (F - P) * 0.33, F - (F - P) * 0.22
    for r in sec:
        for a, b, t in r['f']:
            c = (a + b) / 2
            if c < lo: r['rec']['c1'].append(t)
            elif c < hi: r['rec']['c2'].append(t)

for year in range(2012, 2028, 2):
    fn = os.path.join(raw, f'{year}pdates.pdf')
    if not os.path.exists(fn): continue
    txt = subprocess.run(['pdftotext', '-layout', fn, '-'], capture_output=True, text=True, check=True).stdout
    asof = re.search(r'Data as of ([0-9/]+)', txt); asof = asof.group(1) if asof else ''
    table = None; sec = []; cur = None; pend = None; inrows = False
    for line in txt.split('\n'):
        if 'CHRONOLOGICAL' in line or 'PRESIDENTIAL AND CONGRESSIONAL PRIMARY' in line:
            flush(sec); sec = []; table = 'chrono'; cur = None; continue
        m = re.search(r'\d{4} (PRESIDENTIAL|CONGRESSIONAL) PRIMARY (ELECTION )?DATES', line)
        if m:
            flush(sec); sec = []; table = 'pres' if m.group(1) == 'PRESIDENTIAL' else 'cong'; cur = None; inrows = False; continue
        if table in (None, 'chrono'): continue
        if re.match(r'^\s*STATE\b', line): inrows = True; cur = None; continue
        if re.match(r'^\s*(Notes?:|\d+\.\s|-\s?\d+\s?-\s*$)', line): cur = None; inrows = False; continue
        if not inrows or not line.strip(): continue
        f = fields(line)
        lead = len(line) - len(line.lstrip()); name = None
        if lead < 12:
            first = f[0][2]
            for n in NAMES:
                if first == n or re.match(re.escape(n) + r'\s?\d?$', first): name = n; break
            if name is None and first in ('American', 'N. Mariana', 'Northern Mariana', 'District of', 'Virgin', 'Puerto', 'N.'):
                name = {'American': 'American Samoa', 'N. Mariana': 'N. Mariana Islands', 'Northern Mariana': 'N. Mariana Islands', 'District of': 'D.C.', 'Virgin': 'Virgin Islands', 'Puerto': 'Puerto Rico', 'N.': 'N. Mariana Islands'}[first]
            elif name is None and first in ('Samoa', 'Is.', 'Islands', 'Columbia', 'Rico', 'Mariana Is.', 'Mariana Islands'):
                f = f[1:]  # second half of a wrapped territory name
            elif name is None and len(first) > 3 and not re.match(r'[\d(n]', first):
                pass
        if name:
            cur = {'year': year, 'table': table, 'state': STATES[name], 'senate': '', 'c1': [], 'c2': [], 'asof': asof}
            rows.append(cur); f = f[1:]
            if f and f[0][2] == 'S': cur['senate'] = 'S'; f = f[1:]
            f = [x for x in f if not re.fullmatch(r'\d', x[2])]
            sec.append({'rec': cur, 'f': f, 'cont': False})
        elif cur is not None and f:
            sec.append({'rec': cur, 'f': f, 'cont': True})
    flush(sec)
with open(out, 'w', newline='', encoding='utf-8') as fh:
    w = csv.writer(fh)
    w.writerow(['year', 'table', 'state', 'senate_seat_up', 'primary_raw', 'primary_date', 'second_col_kind', 'second_raw', 'second_date', 'data_as_of', 'source_file'])
    for r in rows:
        c1, c2 = ' ; '.join(r['c1']), ' ; '.join(r['c2'])
        padded = r['year'] in (2020, 2024)
        w.writerow([r['year'], r['table'], r['state'], r['senate'], c1, iso(c1, r['year'], padded), 'caucus' if r['table'] == 'pres' else 'runoff', c2, iso(c2, r['year'], padded), r['asof'], f"{r['year']}pdates.pdf"])
print('rows', len(rows))
