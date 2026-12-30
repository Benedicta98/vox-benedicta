"""Parse NGA former-governor archive pages -> stage/nga_former_governors.csv (year-level terms). Usage: python3 -I nga_former_list.py RAW_NGA_DIR OUT_CSV"""
import sys, re, html, os, csv
raw, out = sys.argv[1], sys.argv[2]
rows = []
for f in sorted(os.listdir(os.path.join(raw, 'former'))):
    t = open(os.path.join(raw, 'former', f), encoding='utf-8').read()
    for m in re.finditer(r'<tr[^>]*>(.*?)</tr>', t, flags=re.S):
        tds = re.findall(r'<td[^>]*>(.*?)</td>', m.group(1), flags=re.S)
        if len(tds) < 4: continue
        a = re.search(r'href="https://www\.nga\.org/governor/([^"/]+)/?"', tds[0])
        if not a: continue
        clean = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
        years = re.findall(r'(\d{4})\s*-\s*(\d{4}|Current|Present)?', clean(tds[2]))
        rows.append(dict(slug_state=f[:-5], state=clean(tds[1]), slug=a.group(1), name=re.sub(r'^Gov\.\s*', '', clean(tds[0])), terms=';'.join(f'{a}-{b}' for a, b in years), last_year=max([int(b) if b.isdigit() else 9999 for a, b in years] or [0]), party=clean(tds[3])))
with open(out, 'w', newline='', encoding='utf-8') as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()), lineterminator='\n'); w.writeheader(); w.writerows(rows)
print('rows', len(rows), 'states', len({r['slug_state'] for r in rows}), 'last_year>=1989:', sum(1 for r in rows if r['last_year'] >= 1989), 'no terms:', sum(1 for r in rows if not r['terms']))
