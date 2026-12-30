#!/usr/bin/env python3
# Extra stage table for the `people-fed` builder (tools/data/us/build-people-fed.mjs).
# Python standard library only, plus the `pdftotext` program (poppler-utils); run with -I.
#
# usage: python3 -I stage_fed_house_service.py <raw dir> <stage dir>
#   <raw dir>   = .../us/raw     (reads congress/clerk/Terms_of_Service.pdf: Clerk of the House, "Terms of Service for
#                                 Members of the House of Representatives in the 119th Congress", dated December 21, 2026)
#   <stage dir> = .../us/stage   (writes congress/fed_house_service_119.csv)
#
# Output, one row per member in the order of the document (deterministic):
#   section     R = Representatives, D = Delegates, RC = Resident Commissioner
#   last, first name columns as printed (a name wrapped over two lines is joined with a space; the footnote number is removed)
#   terms       "Terms of service" as printed
#   state       two-letter code as printed
#   party       as printed
#   congresses  "Congresses (inclusive)" as printed (wrapped cells joined)
#   since       "Beginning of present service" as an ISO date
#   footnote    footnote number printed after the last name, or empty
# The footnote texts are written to stderr only. Nothing is corrected and nothing is added.
import csv, os, re, subprocess, sys

RAW, STG = sys.argv[1], sys.argv[2]
PDF = os.path.join(RAW, 'congress', 'clerk', 'Terms_of_Service.pdf')
OUT = os.path.join(STG, 'congress', 'fed_house_service_119.csv')
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
PARTIES = ['Republican', 'Democrat', 'Independent']

text = subprocess.run(['pdftotext', '-layout', PDF, '-'], check=True, capture_output=True).stdout.decode('utf8')
lines = text.replace('\f', '\n').split('\n')
if 'Terms of Service for Members of the House of Representatives in the 119th Congress' not in lines[0] or lines[1].strip() != 'December 21, 2026':
    sys.exit('unexpected document: ' + repr(lines[:2]))

ROW = re.compile(r'^(?P<last>\S.*?)\s{2,}(?P<first>\S.*?)\s{2,}(?P<terms>\d+)\s+(?P<state>[A-Z]{2})\s+(?P<party>' + '|'.join(PARTIES) + r')\s+(?P<cong>\S.*?)\s{2,}(?P<date>(?:' + '|'.join(MONTHS) + r') \d{1,2}, \d{4})$')
CONG = re.compile(r'^\d+(?:st|nd|rd|th)\b')

rows, notes = [], []
section = None
pend_last = pend_first = pend_cong = ''
i = 2
while i < len(lines):
    raw = lines[i]; s = raw.strip(); i += 1
    if not s:
        continue
    if s == 'Terms of Service for Representatives': section = 'R'; continue
    if s == 'Terms of Service for Delegates': section = 'D'; continue
    if s == 'Terms of Service for Resident Commissioner': section = 'RC'; continue
    if section is None:
        continue                                              # introduction
    if re.match(r'^(Last name|First name|Terms of|service|Service|present service|Beginning of)', s):
        continue                                              # column headings (repeated on every page, sometimes over three lines)
    if re.fullmatch(r'\d', s):                                # footnote: number on its own line, text on the next non-empty line
        while i < len(lines) and not lines[i].strip(): i += 1
        notes.append((s, lines[i].strip())); i += 1
        continue
    m = ROW.match(s)
    if m:
        d = m.groupdict()
        fn = re.search(r' (\d)$', d['last'])
        last = (pend_last + ' ' + re.sub(r' \d$', '', d['last'])).strip()
        first = (pend_first + ' ' + d['first']).strip()
        cong = (pend_cong + ' ' + d['cong']).strip()
        mon, dd, yy = re.fullmatch(r'(\w+) (\d{1,2}), (\d{4})', d['date']).groups()
        rows.append([section, last, first, d['terms'], d['state'], d['party'], cong, '%s-%02d-%02d' % (yy, MONTHS.index(mon) + 1, int(dd)), fn.group(1) if fn else ''])
        pend_last = pend_first = pend_cong = ''
        continue
    # a fragment of the next row: the first part of a wrapped cell
    indent = len(raw) - len(raw.lstrip())
    if CONG.match(s): pend_cong = s
    elif indent < 10: pend_last = s
    else: pend_first = s

if pend_last or pend_first or pend_cong:
    sys.exit('dangling fragment at the end of the document')
n = {k: sum(1 for r in rows if r[0] == k) for k in ('R', 'D', 'RC')}
if n != {'R': 431, 'D': 5, 'RC': 1}:
    sys.exit('unexpected row counts: %r' % n)
with open(OUT, 'w', newline='', encoding='utf8') as fh:
    w = csv.writer(fh, lineterminator='\n')
    w.writerow(['section', 'last', 'first', 'terms', 'state', 'party', 'congresses', 'since', 'footnote'])
    w.writerows(rows)
print('fed_house_service_119.csv: %d rows (%d representatives, %d delegates, %d resident commissioner)' % (len(rows), n['R'], n['D'], n['RC']))
for k, t in notes:
    print('footnote %s: %s' % (k, t), file=sys.stderr)
