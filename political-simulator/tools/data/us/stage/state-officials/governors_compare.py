"""Monthly cross-check of governor holders 1990-01..2026-12: NGA term pages vs Wikidata P39. Usage: python3 -I governors_compare.py STAGE_DIR
Writes governors_nga_vs_wikidata.csv (one row per disagreement interval)."""
import sys, csv, os, re, unicodedata
stage = sys.argv[1]
nga = list(csv.DictReader(open(os.path.join(stage, 'nga_governor_terms.csv'), encoding='utf-8')))
wd = [r for r in csv.DictReader(open(os.path.join(stage, 'wd_office_statements.csv'), encoding='utf-8')) if r['kind'] == 'gov']
def norm(s): return [x for x in re.sub(r'[^a-z ]', '', unicodedata.normalize('NFD', s.lower().replace('-', ' ')).encode('ascii', 'ignore').decode()).split() if x not in ('jr', 'sr', 'ii', 'iii')]
def same(a, b):
    A, B = norm(a), norm(b)
    return bool(A and B) and (A[-1] == B[-1] or len(set(A) & set(B)) >= 2 or A[-1] in B or B[-1] in A)
months = [f'{y}-{m:02d}-15' for y in range(1990, 2027) for m in range(1, 13)]
states = sorted({r['st'] for r in nga}); tot = ok = 0; iv = []
for st in states:
    cur = None
    for dt in months:
        h = sorted({r['name'] for r in nga if r['st'] == st and r['start'] <= dt and (not r['end'] or r['end'] > dt)})
        w = sorted({r['pLabel'] for r in wd if r['st'] == st and r['s'] and r['s'][:10] <= dt and (not r['e'] or r['e'][:10] > dt)})
        good = len(h) == 1 and len(w) == 1 and same(h[0], w[0]); tot += 1; ok += good
        key = None if good else ('; '.join(h) or '-', '; '.join(w) or '-')
        if key and cur and cur[1] == key: cur[3] = dt
        elif key: cur = [st, key, dt, dt]; iv.append(cur)
        else: cur = None
print('state-months compared', tot, 'agree', ok, f'({100*ok/tot:.2f}%)', 'disagreement intervals', len(iv))
with open(os.path.join(stage, 'governors_nga_vs_wikidata.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.writer(fh, lineterminator='\n'); cw.writerow(['st', 'from_month', 'to_month', 'nga_holder', 'wikidata_holder'])
    for st, (h, w), a, b in iv: cw.writerow([st, a[:7], b[:7], h, w]); print(f'  {st} {a[:7]}..{b[:7]}  NGA: {h}  |  WD: {w}')
