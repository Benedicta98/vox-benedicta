"""Parse NARA Electoral College results pages (grids from tables.py) into tidy JSON/CSV.
Usage: python3 -I parse_ec.py <work_dir_with_ec_YYYY.json> <stage_dir>"""
import sys, json, re, csv
W, S = sys.argv[1], sys.argv[2]
USPS = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','District of Columbia':'DC','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY'}
ALIAS = {'Dist. of Col.':'District of Columbia','D.C.':'District of Columbia','Washington, D.C.':'District of Columbia','District of Columbia':'District of Columbia'}
def split_mark(s):
    """'Florida* ^3' -> ('Florida', ['*','3'])"""
    marks = []
    m = re.search(r'\s*\^(.*)$', s)
    if m: marks += m.group(1).split(); s = s[:m.start()]
    while s.endswith('*'): marks.append('*'); s = s[:-1].rstrip()
    return s.strip(), marks
def num(s):
    """returns (int value, raw) ; '-' or '' -> 0 ; '176 (175)*' -> 176"""
    t, _ = split_mark(s)
    t = t.replace(',', '').strip().lstrip('(')   # '(9)' = Georgia 1868, contested votes
    if t in ('-', '', '–', '—', '- -'): return 0
    m = re.match(r'^(\d+)', t)
    if not m: raise ValueError('not a number: %r' % s)
    return int(m.group(1))
def cand(s):
    t, marks = split_mark(s)
    m = re.match(r'^(.*?),?\s+of\s+(.+)$', t)
    name, home = (m.group(1).strip(' ,'), m.group(2).strip()) if m else (t, None)
    name = re.sub(r',?\s*Esq\.?$', '', name)
    return name, home, marks
def uniq(row):
    return list(dict.fromkeys(row))
years = [1789] + list(range(1792, 2025, 4))
out = []; problems = []
for y in years:
    d = json.load(open(f'{W}/ec_{y}.json'))
    summ = {}
    for r in d[0]['rows']:
        if not r: continue
        k = r[0].rstrip(':*').strip(); vals = uniq(r[1:])
        summ.setdefault(k, []).extend(vals)
    rec = {'year': y, 'source': f'https://www.archives.gov/electoral-college/{y}', 'summary': {k: ' | '.join(v) for k, v in summ.items()}}
    ev = ' | '.join(summ.get('Electoral Vote', []))
    m = re.search(r'Winner:\s*(\d+)', ev); rec['ev_winner'] = int(m.group(1)) if m else None
    m = re.search(r'Main Opponent:\s*\(?(\d+)', ev); rec['ev_main_opponent'] = int(m.group(1)) if m else None
    m = re.search(r'Total/Majority:\s*(\d+)[^/]*/(\d+)', ev); rec['ev_total'], rec['ev_majority'] = (int(m.group(1)), int(m.group(2))) if m else (None, None)
    def person(lbl):
        v = summ.get(lbl, [None])[0]
        if not v: return None, None
        v, _ = split_mark(v)
        m = re.match(r'^(.*?)\s*\[(.+?)\]', v)
        if m: return m.group(1).strip(), m.group(2).strip()
        return re.sub(r'\s*\(?\d+\)?$|\s*\(x\)$', '', v).strip(), None
    rec['nara_president'], rec['nara_president_party'] = person('President')
    rec['nara_main_opponent'], rec['nara_main_opponent_party'] = person('Main Opponent')
    rec['nara_vice_president'], rec['nara_vice_president_party'] = person('Vice President')
    rows = [r for r in d[1]['rows'] if r]
    states = []; notes = []
    if y == 1789:
        hdr = rows[0]; cols = hdr[1:-1]
        cands = []
        totals_by_state = {}
        for r in rows[1:]:
            if r[0].lower().startswith('total'):
                totals_by_state = {c: num(v) for c, v in zip(cols, r[1:-1])}; continue
            name, home, _ = cand(r[0])
            cands.append({'office': 'PVP', 'name': name, 'home': home, 'total': num(r[-1]), 'by_state': {c: num(v) for c, v in zip(cols, r[1:-1])}})
        for c in cols:
            states.append({'state': c, 'ev': totals_by_state[c], 'marks': [], 'votes': {'PVP': {k['name']: k['by_state'][c] for k in cands if k['by_state'][c]}}})
        rec['candidates'] = [{'office': k['office'], 'name': k['name'], 'home': k['home'], 'total': k['total']} for k in cands]
        rec['totals_row'] = {'ev': sum(totals_by_state.values())}
        rec['ballot_system'] = 'pre-12th-amendment (each elector cast two votes for President; runner-up became Vice President)'
    else:
        h0, h1 = rows[0], rows[1]
        groups = [split_mark(x)[0] for x in h0]
        colinfo = []
        for i in range(2, len(h1)):
            g = groups[i] if i < len(groups) else groups[-1]
            off = 'PVP' if 'and' in g else ('VP' if 'Vice' in g else 'P')
            name, home, marks = cand(h1[i])
            colinfo.append((off, name, home, marks))
        # disambiguate repeated "Other(s)" columns: label with preceding named candidate in 2016
        seen = {}
        labels = []
        for off, name, home, marks in colinfo:
            key = (off, name)
            seen[key] = seen.get(key, 0) + 1
            labels.append(name if seen[key] == 1 else f'{name} #{seen[key]}')
        rec['ballot_system'] = ('pre-12th-amendment (each elector cast two votes for President; runner-up became Vice President)' if colinfo[0][0] == 'PVP' else 'separate ballots for President and Vice President (12th Amendment)')
        totals = None
        for r in rows[2:]:
            name, marks = split_mark(r[0])
            if name.lower().startswith('note'):
                notes.extend(uniq(r[1:])); continue
            if r[0].startswith('*'):
                notes.append(r[0]); continue
            if name.lower().startswith('total'):
                if totals is None or 'including' in name.lower(): totals = r
                if '(' in name: rec.setdefault('alt_totals', []).append({'label': name, 'cells': r[1:]})
                continue
            name = ALIAS.get(name, name)
            if name not in USPS:
                problems.append((y, 'unknown state row', r[0])); continue
            try:
                v = {}
                for (off, cn, home, mk), lab, cell in zip(colinfo, labels, r[2:]):
                    n = num(cell)
                    if n: v.setdefault(off, {})[lab] = n
                st = {'state': USPS[name], 'ev': num(r[1]), 'ev_raw': r[1], 'marks': marks, 'votes': v}
                if any('(' in c for c in r[2:]): st['contested'] = True
                states.append(st)
            except ValueError as e:
                problems.append((y, 'bad cell', r[0], str(e)))
        rec['candidates'] = []
        for j, ((off, cn, home, mk), lab) in enumerate(zip(colinfo, labels)):
            tot = None
            if totals is not None:
                try: tot = num(totals[2 + j])
                except ValueError as e: problems.append((y, 'bad total', totals[2 + j]))
            rec['candidates'].append({'office': off, 'name': lab, 'home': home, 'total': tot, 'marks': mk})
        rec['totals_row'] = {'ev': num(totals[1]) if totals else None, 'ev_raw': totals[1] if totals else None}
    # ---- known typos on the NARA pages (the page's own totals row proves the intended value); corrected here and flagged
    ERRATA = {(1800, 'VA', 'PVP', 'Aaron Burr'): (0, 21, "NARA 1800 table shows '-' for Burr in Virginia; totals row (73) and the two-votes-per-elector rule give 21"),
              (1936, 'CO', 'VP', 'John N. Garner'): (9, 6, "NARA 1936 table shows 9 for Garner in Colorado (6 electors); totals row (523) gives 6")}
    for (yy, stc, off, cn), (bad, good, why) in ERRATA.items():
        if yy != y: continue
        for st in states:
            if st['state'] == stc and st['votes'].get(off, {}).get(cn, 0) == bad:
                st['votes'].setdefault(off, {})[cn] = good; st['corrected'] = why
                rec.setdefault('errata_applied', []).append(why)
    rec['states'] = states
    rec['table_notes'] = notes
    # ---- checks
    chk = []
    sum_ev = sum(s['ev'] for s in states)
    if rec['totals_row'].get('ev') is not None and sum_ev != rec['totals_row']['ev']: chk.append(f'sum of state EV {sum_ev} != totals row {rec["totals_row"]["ev"]}')
    if rec['ev_total'] is not None and sum_ev != rec['ev_total']: chk.append(f'sum of state EV {sum_ev} != summary total {rec["ev_total"]}')
    for c in rec['candidates']:
        col = sum(s['votes'].get(c['office'], {}).get(c['name'], 0) for s in states)
        if c['total'] is not None and col != c['total']: chk.append(f'column sum {c["office"]}:{c["name"]} {col} != totals row {c["total"]}')
    for s in states:
        for off, mult in (('P', 1), ('VP', 1), ('PVP', 2)):
            if off in s['votes'] or (off == 'P' and 'PVP' not in s['votes'] and s['ev']):
                tot = sum(s['votes'].get(off, {}).values())
                if tot != s['ev'] * mult: chk.append(f'{s["state"]} {off} votes {tot} != {mult}x EV {s["ev"]}')
    pres = [c for c in rec['candidates'] if c['office'] in ('P', 'PVP') and c['total'] is not None]
    if pres:
        top = max(pres, key=lambda c: c['total'])
        rec['ev_leader'] = top['name']; rec['ev_leader_votes'] = top['total']
        if rec['ev_winner'] is not None and top['total'] != rec['ev_winner']: chk.append(f'top column {top["name"]} {top["total"]} != summary winner {rec["ev_winner"]}')
    rec['checks'] = chk
    out.append(rec)
json.dump(out, open(f'{S}/ec_results_nara_full.json', 'w'), ensure_ascii=False, indent=1)
with open(f'{S}/ec_votes_by_state.csv', 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['year', 'state', 'ev_allotted', 'office', 'candidate', 'votes'])
    n = 0
    for r in out:
        for s in r['states']:
            for off, d in s['votes'].items():
                for c, v in d.items(): w.writerow([r['year'], s['state'], s['ev'], off, c, v]); n += 1
print('years', len(out), 'state-year rows', sum(len(r['states']) for r in out), 'vote rows', n)
for r in out:
    print(r['year'], r['nara_president'], '|', r['nara_president_party'], '|', r['ev_winner'], r['ev_main_opponent'], r['ev_total'], r['ev_majority'], '| states', len(r['states']), '| checks', r['checks'][:6])
print('PROBLEMS', problems)
