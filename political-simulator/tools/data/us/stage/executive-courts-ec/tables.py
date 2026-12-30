"""Generic HTML table -> grid extractor (rowspan/colspan aware). Usage: python3 -I tables.py in.html out.json"""
import sys, json, re
from bs4 import BeautifulSoup
def clean(s): return re.sub(r'\s+', ' ', s.replace('\xa0', ' ')).strip()
def grid(table):
    rows = []; span = {}
    for tr in table.find_all('tr'):
        if tr.find_parent('table') is not table: continue
        row = []; c = 0
        cells = [x for x in tr.find_all(['td', 'th']) if x.find_parent('tr') is tr]
        for cell in cells:
            while (len(rows), c) in span: row.append(span.pop((len(rows), c))); c += 1
            # footnote markers live in <sup>: keep them separately
            sup = ' '.join(clean(x.get_text()) for x in cell.find_all('sup'))
            for x in cell.find_all('sup'): x.extract()
            for br in cell.find_all('br'): br.replace_with(' ')
            txt = clean(cell.get_text(' '))
            v = txt + (' ^' + sup if sup else '')
            def num(a):
                m = re.match(r'\d+', str(a or '1')); return int(m.group()) if m else 1
            rs = num(cell.get('rowspan')); cs = num(cell.get('colspan'))
            for i in range(cs):
                row.append(v)
                for j in range(1, rs): span[(len(rows) + j, c)] = v
                c += 1
        while (len(rows), c) in span: row.append(span.pop((len(rows), c))); c += 1
        rows.append(row)
    return rows
def extract(path):
    soup = BeautifulSoup(open(path, encoding='utf-8', errors='replace').read(), 'lxml')
    out = []
    for t in soup.find_all('table'):
        if t.find_parent('table'): continue
        cap = t.find('caption'); h = t.find_previous(['h1', 'h2', 'h3', 'h4'])
        out.append({'caption': clean(cap.get_text(' ')) if cap else None, 'prev_heading': clean(h.get_text(' ')) if h else None, 'rows': grid(t)})
    return out
if __name__ == '__main__':
    d = extract(sys.argv[1]); json.dump(d, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
    print(sys.argv[1].split('/')[-1], [(len(t['rows']), max(len(r) for r in t['rows']) if t['rows'] else 0) for t in d])
