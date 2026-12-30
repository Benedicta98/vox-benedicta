#!/usr/bin/env python3
"""Generic row extractor for Book of the States 2021 tables (pdftotext -layout text, one file per table).
usage: python3 -I bos_rows.py <tables_dir> <out_json>
Output: {table_id: {title, pages:[...], rows: {USPS: [ {page, cells:[...], pos:[...], line} , ...]}, cont: {USPS: [...]}, notes: "..."}}
Cells are split on runs of 2+ spaces; pos = 0-based character offset of each cell in the layout line.
U+F0AB (the book's star glyph, 'Yes') is mapped to '*Y*'; the ellipsis '…' / '...' is kept as '…' ('No' / not applicable, see each table's key)."""
import sys, os, re, json
NAMES = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY','Dist. of Columbia':'DC','District of Columbia':'DC','American Samoa':'AS','Guam':'GU','CNMI':'MP','No. Mariana Islands':'MP','Northern Mariana Islands':'MP','Puerto Rico':'PR','U.S. Virgin Islands':'VI'}
ALT = sorted(NAMES, key=len, reverse=True)
RX = re.compile(r'^ {0,3}(' + '|'.join(re.escape(n) for n in ALT) + r')((?: ?\*+| ?\([a-z]{1,3}\))*)(?=\s{2,}|\s*$|\s*\.{3,}|\s+-{3,})')
def split(line):
    cells, pos = [], []
    for m in re.finditer(r'\S+(?: \S+)*', line):
        cells.append(m.group(0)); pos.append(m.start())
    return cells, pos
out = {}
d = sys.argv[1]
for fn in sorted(os.listdir(d)):
    if not fn.endswith('.txt'): continue
    tid = fn[1:-4].replace('_', '.')
    txt = open(os.path.join(d, fn), encoding='utf8').read().replace('\uf0ab', '*Y*').replace('...', '…').replace('. . .', '…')
    T = {'title': None, 'pages': [], 'rows': {}, 'cont': {}, 'header': {}, 'notes': ''}
    page = None; last = None; innotes = False; hdr = []
    for line in txt.split('\n'):
        m = re.match(r'=====PAGE (\d+)=====', line)
        if m:
            page = int(m.group(1)); T['pages'].append(page); last = None; innotes = False; hdr = []; T['header'][page] = hdr; continue
        if not line.strip(): continue
        if re.match(r'^\s*(Sources?:|Key:|See footnotes|Note:)', line): innotes = True
        if innotes:
            T['notes'] += line.rstrip() + '\n'; continue
        m = RX.match(line)
        if m:
            st = NAMES[m.group(1)]
            cells, pos = split(line[m.end():])
            pos = [p + m.end() for p in pos]
            T['rows'].setdefault(st, []).append({'page': page, 'mark': m.group(2).strip(), 'cells': cells, 'pos': pos})
            last = st
        else:
            if last is None:
                hdr.append(line.rstrip())
                if T['title'] is None and len(hdr) >= 3 and re.match(r'^\s*TA ?BLE', hdr[-2]): T['title'] = line.strip()
            else:
                cells, pos = split(line)
                T['cont'].setdefault(last, []).append({'page': page, 'cells': cells, 'pos': pos})
    out[tid] = T
    print(tid, T['title'], 'pages', T['pages'], 'states', len(T['rows']), 'missing', sorted(set(NAMES.values()) - set(T['rows'])))
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
