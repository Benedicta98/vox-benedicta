#!/usr/bin/env python3
# Wikipedia election summary tables (House "USCongressElectionTableHead", Senate and gubernatorial race summaries) -> tidy rows.
# NOT an official source: a tertiary compilation (cites AP / state offices). Each output row keeps page title + revision id.
# usage: python3 -I wiki_race_tables.py <kind: house|senate|governor> <out csv> <page.json> [<page.json> ...]
import sys, json, re, csv, collections
kind, out = sys.argv[1], sys.argv[2]
US = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY','District of Columbia':'DC','Puerto Rico':'PR','Guam':'GU','American Samoa':'AS','Northern Mariana Islands':'MP','United States Virgin Islands':'VI','U.S. Virgin Islands':'VI'}
def clean(x):
    x = re.sub(r'<ref[^>]*/>', '', x); x = re.sub(r'<ref.*?</ref>', '', x, flags=re.S); x = re.sub(r'<!--.*?-->', '', x, flags=re.S)
    x = re.sub(r'\{\{sortname\|([^|}]*)\|([^|}]*)[^}]*\}\}', r'\1 \2', x)
    x = re.sub(r'\{\{efn[^{}]*(\{\{[^{}]*\}\}[^{}]*)*\}\}', '', x)
    x = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', x)
    x = re.sub(r'\{\{[^{}]*\}\}', '', x); x = re.sub(r"'{2,}", '', x); x = re.sub(r'<br\s*/?>', ' ', x); x = re.sub(r'<[^>]+>', '', x)
    return re.sub(r'\s+', ' ', x).strip()
def pcls(p):
    p = p.lower()
    return 'D' if p.startswith('democrat') or p in ('dfl', 'd') or 'democratic' in p else 'R' if p.startswith('republican') or p == 'r' else 'O'
rows = []
for path in sys.argv[3:]:
    j = json.load(open(path)); t = j['wikitext']
    m = re.match(r'(\d{4})', j['title']); year = int(m.group(1))
    for chunk in re.split(r'\n\|-', t):
        chunk = re.sub(r'(\{\{[Pp]lainlist\s*\|?)[ \t]*\*', r'\1\n*', chunk)   # first candidate on the same line as {{Plainlist |
        cands = re.findall(r'^\*+\s*(.*?)\s*$', chunk, flags=re.M)
        cl = []
        for c in cands:
            mm = re.search(r'\(([^()]*)\)\s*([\d.]+)\s*%', clean(c))
            if not mm:
                mm2 = re.search(r'\(([^()]*)\)\s*(?:Uncontested|Unopposed)?\.?\s*$', clean(c))
                if not mm2 or '{{Party stripe' not in c and '{{party stripe' not in c: continue
                cl.append((clean(c)[:mm2.start()].strip(), mm2.group(1), None, '{{Aye}}' in c or '{{aye}}' in c)); continue
            cl.append((clean(c)[:mm.start()].strip(), mm.group(1), float(mm.group(2)), '{{Aye}}' in c or '{{aye}}' in c))
        if not cl: continue
        st = dist = None
        if kind == 'house':
            mh = re.search(r'\{\{ushr\|([A-Z]{2})\|([\w-]+)\|', chunk)
            if not mh: continue
            st = mh.group(1); d = mh.group(2); dist = '00' if d.upper() in ('AL', 'AT-LARGE') else '%02d' % int(d) if d.isdigit() else d
        else:
            pat = r'\[\[\d{4}(?:[–-]\d{2,4})? (?:United States Senate (?:special )?elections? in (?:the )?([A-Z][A-Za-z. ]+?)|([A-Z][A-Za-z. ]+?) (?:gubernatorial|lieutenant gubernatorial) (?:special |recall )?election)(?:\|[^\]]*)?\]\]'
            mh = re.search(pat, chunk.split('\n*')[0])
            if not mh: continue
            nm = (mh.group(1) or mh.group(2)).strip(); st = US.get(nm) or US.get(re.sub(r' \(.*$', '', nm))
            if not st: continue
        head = chunk.split('{{plainlist', 1)[0] if '{{plainlist' in chunk.lower() or '{{Plainlist' in chunk else chunk.split('\n*', 1)[0]
        head = re.split(r'\{\{[Pp]lainlist', chunk, maxsplit=1)[0] if re.search(r'\{\{[Pp]lainlist', chunk) else chunk.split('\n*', 1)[0]
        cells = [c for c in re.split(r'\n[|!]', head) if c.strip()]
        ctext = [clean(re.sub(r'^[^|\[{]*\|(?!\|)', '', c, count=1) if re.match(r'^\s*(style|class|rowspan|colspan|data-sort|nowrap|align|\{\{[Pp]arty shading)', c.strip()) else c) for c in cells]
        result = next((x for x in ctext if re.search(r'(?i)(re-?elected|retired|hold|gain|lost|term-limited|renominat|resigned|died|elected|incumbent)', x) and len(x) > 12), '')
        pvi = re.search(r'\{\{shading PVI\|([DR])\|(\d+)\}\}', chunk); pvi = (pvi.group(1) + '+' + pvi.group(2)) if pvi else ('EVEN' if re.search(r'\{\{shading PVI\|E', chunk) else '')
        inc = re.search(r'\{\{sortname\|([^|}]*)\|([^|}]*)', head); inc = (inc.group(1) + ' ' + inc.group(2)).strip() if inc else ''
        incp = ''
        for x in ctext:
            if x in ('Republican', 'Democratic', 'Independent', 'DFL', 'Democratic (DFL)', 'Democratic–NPL', 'New Progressive', 'Popular Democratic', 'Libertarian') or re.fullmatch(r'(Republican|Democratic|Independent)[A-Za-z ()–-]{0,20}', x): incp = x; break
        win = next((c for c in cl if c[3]), None)
        if win is None and cl and cl[0][2] is not None: win = max((c for c in cl if c[2] is not None), key=lambda c: c[2])
        pc = sorted([c[2] for c in cl if c[2] is not None], reverse=True)
        rows.append({'year': year, 'state': st, 'district': dist or '', 'special': 1 if kind != 'house' and re.search(r'(?i)\(special\)|special election', re.split(r'\n\|', chunk.strip(), maxsplit=1)[0]) else 0, 'pvi': pvi,
                     'incumbent': inc, 'incumbent_party': incp, 'result_text': result.lstrip('| ')[:160], 'winner': win[0] if win else '', 'winner_party': pcls(win[1]) if win else '', 'winner_party_raw': win[1] if win else '',
                     'winner_pct': win[2] if win and win[2] is not None else '', 'margin_pct': round(pc[0] - (pc[1] if len(pc) > 1 else 0), 1) if pc and win and win[2] == pc[0] else '',
                     'candidates': '; '.join('%s (%s) %s' % (c[0], c[1], '' if c[2] is None else c[2]) for c in cl)[:400], 'page': j['title'], 'revid': j['revid'], 'rev_timestamp': j['timestamp']})
# de-duplicate (a race can appear in several tables of a page: keep the row with most candidates)
best = {}
for r in rows:
    k = (r['year'], r['state'], r['district'], r['special'])
    if k not in best or len(r['candidates']) > len(best[k]['candidates']): best[k] = r
rows = [best[k] for k in sorted(best)]
with open(out, 'w', newline='', encoding='utf8') as f:
    w = csv.DictWriter(f, list(rows[0].keys())); w.writeheader(); w.writerows(rows)
by = collections.defaultdict(collections.Counter)
for r in rows: by[r['year']]['n'] += 1; by[r['year']][r['winner_party'] or '?'] += 1
for y in sorted(by): print(y, dict(by[y]))
