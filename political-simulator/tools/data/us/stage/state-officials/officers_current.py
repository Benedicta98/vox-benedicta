"""Current (2026-12-30) statewide officers: Wikidata P39 snapshot vs. Wikipedia 'current' tables. Usage: python3 -I officers_current.py STAGE_DIR
Output: officers_2026-12-30.csv (one row per jurisdiction x office, both sources side by side)"""
import sys, os, csv, re, unicodedata, collections
stage = sys.argv[1]; D = '2026-12-30'
wd = list(csv.DictReader(open(os.path.join(stage, 'wd_office_statements.csv'), encoding='utf-8')))
wp = list(csv.DictReader(open(os.path.join(stage, 'wp_current_officers.csv'), encoding='utf-8')))
sc = list(csv.DictReader(open(os.path.join(stage, 'wp_state_supreme_courts.csv'), encoding='utf-8')))
norm = lambda s: [x for x in re.sub(r'[^a-z ]', '', unicodedata.normalize('NFD', s.lower().replace('-', ' ')).encode('ascii', 'ignore').decode()).split() if x not in ('jr', 'sr', 'ii', 'iii')]
same = lambda a, b: bool(norm(a) and norm(b)) and (norm(a)[-1] == norm(b)[-1] or len(set(norm(a)) & set(norm(b))) >= 2)
JUR = sorted({r['st'] for r in wp}); out = []
for kind in ('gov', 'ltgov', 'ag', 'sos', 'treasurer', 'auditor', 'cj', 'speaker', 'senpres', 'senprotem'):
    for st in JUR:
        h = [r for r in wd if r['kind'] == kind and r['st'] == st and r['s'] and r['s'][:10] <= D and (not r['e'] or r['e'][:10] > D)]
        h = sorted(h, key=lambda r: r['s'])[-1:] if h else []           # latest start wins when several are open-ended
        nopen = len({r['p'] for r in wd if r['kind'] == kind and r['st'] == st and r['s'] and r['s'][:10] <= D and (not r['e'] or r['e'][:10] > D)})
        w = [r for r in wp if r['office'] == kind and r['st'] == st]
        if kind == 'cj': w = [dict(name=r['chief_justice'], party='', start=r['chief_since']) for r in sc if r['st'] == st and r['chief_justice']]
        if not h and not w: continue
        out.append(dict(office=kind, st=st, wd_name=h[0]['pLabel'] if h else '', wd_qid=h[0]['p'] if h else '', wd_start=h[0]['s'][:10] if h else '', wd_open_holders=nopen, wd_born=h[0]['born'][:10] if h else '', wp_name=w[0]['name'] if w else '', wp_party=w[0]['party'] if w else '', wp_start=w[0]['start'] if w else '', agree='' if not (h and w) else int(same(h[0]['pLabel'], w[0]['name']))))
with open(os.path.join(stage, 'officers_2026-12-30.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(out[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(out)
for kind in ('gov', 'ltgov', 'ag', 'sos', 'cj', 'treasurer', 'auditor', 'speaker', 'senpres', 'senprotem'):
    R = [r for r in out if r['office'] == kind]
    print(f"{kind:10s} Wikipedia rows {sum(1 for r in R if r['wp_name']):2d} | Wikidata holder found {sum(1 for r in R if r['wd_name']):2d} | both {sum(1 for r in R if r['agree'] != ''):2d} agree {sum(1 for r in R if r['agree'] == 1):2d} | WD stale/wrong: {[(r['st'], r['wd_name'], '!=', r['wp_name']) for r in R if r['agree'] == 0][:6]}")
