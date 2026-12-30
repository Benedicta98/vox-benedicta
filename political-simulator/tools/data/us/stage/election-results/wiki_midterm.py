#!/usr/bin/env python3
# Wikipedia "United States midterm election" table -> csv (year, president, party, house change/before/after, senate change/before/after)
# usage: python3 -I wiki_midterm.py <page.json> <out csv>
import sys, json, re, csv
j = json.load(open(sys.argv[1])); t = j['wikitext']
k = t.find('{| class="wikitable sortable sticky-header-multi"'); tab = t[k:t.find('\n|}', k)]
pres = party = None; out = []
for row in tab.split('\n|-'):
    my = re.search(r'\[\[(\d{4}) United States elections\|', row)
    if not my: continue
    y = int(my.group(1))
    mp = re.search(r'\|\s*(?:rowspan=\d+\s*\|\s*)?\[\[([^\]|]+)(?:\|[^\]]*)?\]\](?:\{\{efn[^\n]*)?\n', row.split('\n', 2)[2] if row.count('\n') > 2 else '')
    lines = [l for l in row.split('\n') if l.startswith('|')]
    for l in lines[1:]:
        m1 = re.match(r'\|\s*(?:rowspan=\d+\s*\|\s*)?\[\[([A-Z][^\]|]+)\]\]', l)
        if m1 and 'elections' not in m1.group(1): pres = m1.group(1)
        m2 = re.search(r'\|\s*(Democratic|Republican|Whig|Federalist|Democratic-Republican|National Union|None)\s*(\{\{efn.*)?$', l)
        if m2: party = m2.group(1)
    ch = re.findall(r'elections\|\s*([+\-−]?\d+):\s*\((\d+)\s*►\s*(\d+)\)', row)
    if len(ch) >= 2:
        f = lambda s: int(s.replace('−', '-').replace('+', ''))
        out.append([y, pres, party, f(ch[0][0]), int(ch[0][1]), int(ch[0][2]), f(ch[1][0]), int(ch[1][1]), int(ch[1][2]), j['revid']])
with open(sys.argv[2], 'w', newline='', encoding='utf8') as fh:
    w = csv.writer(fh); w.writerow(['year', 'president', 'president_party', 'house_change', 'house_before', 'house_after', 'senate_change', 'senate_before', 'senate_after', 'wikipedia_revid']); w.writerows(out)
post = [r for r in out if 1946 <= r[0] <= 2022]
print(len(out), 'rows;', len(post), 'midterms 1946-2022; mean House change', round(sum(r[3] for r in post) / len(post), 1), 'mean Senate change', round(sum(r[6] for r in post) / len(post), 1))
for r in out[-22:]: print(r[:9])
