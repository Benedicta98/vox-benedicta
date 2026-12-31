#!/usr/bin/env python3
"""Second correction of the staged hist2 tables, after the independent check of the finished pack files.
Usage: python3 -I review.py <U>   (<U>/stage/hist2 = staged tables, <U>/raw/hist2 = cached page revisions; no network)
Always starts from <table>.before-review, so it can be repeated. Writes:
  mayors/mayors.csv, committees/committee_leaders.csv   corrected rows
  mayors/party_dated.csv, officers/party_dated.csv      the dated party labels of the cited biographies, read for the start day
  mayors/name_variants.csv                              other spellings of holders in the cited revisions
Rule for the party: a biography label with years that cover the start day decides, whatever a label without years, a list or Wikidata says.
If a label begins or ends in the year of the start day and no other dated label covers the day, the day is open: a mayor gets no party
(flag party_conflict); an officer keeps the party of the office list (flag party_conflict)."""
import collections, csv, glob, gzip, io, json, os, re, shutil, sys
U = sys.argv[1].rstrip('/') + '/'; S = U + 'stage/hist2/'; R = U + 'raw/hist2/'

def load(f):
    p = S + f; b = p + '.before-review'
    if not os.path.exists(b): shutil.copyfile(p, b)
    rd = csv.DictReader(open(b, newline='')); return rd.fieldnames, list(rd)
def save(f, head, rows):
    o = io.StringIO(); w = csv.DictWriter(o, head, lineterminator='\n'); w.writeheader(); w.writerows(rows); open(S + f, 'w').write(o.getvalue()); print(f, len(rows))

# ---- 1. the text of every cited biography
bio = {}
for f in sorted(glob.glob(R + 'mayors/biopages/*.gz')):
    for p in json.loads(gzip.open(f, 'rt', errors='replace').read()).get('query', {}).get('pages', []) or []:
        for v in p.get('revisions', []) or []: bio[str(v['revid'])] = v['slots']['main'].get('content', '')
for r in csv.DictReader(open(S + 'officers/sources.csv')):
    if 'officers-people' in r['file'] and os.path.exists(U + r['file']): bio[r['id'][3:]] = open(U + r['file'], errors='replace').read()

def field(x, key):
    m = re.search(r'^\|\s*(?:' + key + r')\s*=\s*(.*?)(?=^\|\s*[a-z_0-9]+\s*=|^\}\})', x, re.S | re.M)
    if not m: return ''
    s = re.sub(r'<!--.*?-->|<ref[^>/]*>.*?</ref>|<ref[^>]*/>|\{\{(?:efn|cite|better|citation)[^{}]*\}\}', '', m.group(1), flags=re.S | re.I)
    s = re.sub(r'\{\{(?:nbnd|endash|ndash)\}\}|&ndash;|–|—', '-', s); s = re.sub(r'\[\[(?:[^\]|]*\|)?([^\]]*)\]\]', r'\1', s)
    return re.sub(r'\s+', ' ', re.sub(r"<[^>]*>|\{\{(?:plainlist|unbulleted list|ubl|small|nowrap)\s*\||[{}']+", ' ; ', s, flags=re.I)).strip(' ;')

# one pass, so a word inside a longer party name is not read again; '*' = a party without a code of its own in the pack
CODE = [('D', r'Democratic-Farmer-Labor|DFL|Democrat(?:ic)?(?! Socialist)'), ('*', r'Democratic Socialist|Lincoln Party|Independence|Conservative|[A-Z]\w+ Progressive Alliance|Alliance|Buffalo Party|Justice|Forward|Serve America|Liberal\b|Covenant|Reform|Independent Party of \w+'), ('R', 'Republican'), ('I', r'Independent|Un ?affiliated'), ('NP', 'Nonpartisan'), ('L', 'Libertarian'), ('G', 'Green'), ('PRG', 'Progressive')]
FIND = re.compile('|'.join(f'(?P<c{i}>{q})' for i, (_, q) in enumerate(sorted(CODE, key=lambda c: c[0] != '*'))))
NAME = [c for c, _ in sorted(CODE, key=lambda c: c[0] != '*')]
def labels(s):
    """[(code, ranges)]: a range is [first year, last year], both possibly open; an empty list = no years given."""
    out = []; at = [(m.start(), NAME[int(m.lastgroup[1:])]) for m in FIND.finditer(s)]
    for i, (p, c) in enumerate(at):
        part = s[p:at[i + 1][0] if i + 1 < len(at) else None]; rng = []
        m = re.search(r'\(([^)]*\d{4}[^)]*)\)', part)
        for t in re.split(r'[,;]| and ', m.group(1)) if m else []:
            y = [int(v) for v in re.findall(r'\d{4}', t)]
            if not y: continue
            if re.search(r'before|until|pre-', t, re.I) and len(y) == 1: rng.append((None, y[0]))
            elif re.search(r'since|after|from|post-|present|current', t, re.I) and len(y) == 1: rng.append((y[0], None))
            else: rng.append((y[0], y[-1]))
        out.append((c, rng))
    return out
def on(ranges, year):
    """2 = the years cover the start day (21 January), 1 = only the change of the start year itself touches it, 0 = no."""
    best = 0
    for a, b in ranges:
        if (a is None or a < year) and (b is None or b > year): best = 2
        elif (a is None or a <= year) and (b is None or b >= year): best = max(best, 1)
    return best
def dated(x, year):
    p, o = field(x, 'party'), ' ; '.join(filter(None, (field(x, k) for k in ('other_?party', 'otherparty1')))); L = labels(p) + labels(o)
    if not any(r for _, r in L): return None
    return {'party': p[:300], 'other': o[:300], 'covers': sorted({c for c, r in L if on(r, year) == 2}), 'touches': sorted({c for c, r in L if on(r, year) == 1}), 'plain': sorted({c for c, r in L if not r})}

PH = ['day', 'unit', 'office', 'person_key', 'revision', 'party_label', 'other_label', 'covers', 'touches', 'no_years', 'before', 'after', 'note']
log = []
def review(rows, find, unit, office, officer):
    out = []
    for r in rows:
        if r['status'] != 'held': continue
        for rev in dict.fromkeys(re.findall(find, r['sources'])):
            d = dated(bio.get(rev, ''), int(r['day'][:4]))
            if not d: continue
            was = r['party']; now = was; note = ''; cov = [c for c in d['covers'] if c != '*']
            if was and not (officer and was == 'NP'):
                if cov: now = was if was in cov else (was if was in d['plain'] else cov[0] if len(cov) == 1 else '')
                elif not d['covers'] and d['touches']:
                    note = 'change in the start year'; now = was if officer else ''
            if officer: now = was    # the officer rows were decided one by one; only the flag is completed
            fl = [f for f in re.split(r'[ ;]', r['flags']) if f]
            if now != was:
                r['party'] = now; r['party_source'] = 'BIO' if now else ''; log.append((r['day'], unit(r), r['name'], was, now, rev)); fl.append('party_from_dated_label' if now else 'party_undetermined')
            if (now != was or note) and 'party_conflict' not in fl and (note or r.get('n_sources', '1') != '1'): fl.append('party_conflict')
            r['flags'] = (';' if officer else ' ').join(sorted(set(fl)) if (now != was or note) else fl)
            out.append(dict(zip(PH, [r['day'], unit(r), office(r), r['person_key'], rev, d['party'], d['other'], ' '.join(d['covers']), ' '.join(d['touches']), ' '.join(d['plain']), was, now, note]))); break
    return out

# ---- 2. mayors: party, identity, spelling
mh, may = load('mayors/mayors.csv')
oh, off = load('officers/officers.csv')
# The cited biography lists the cabinet post that the pack stores under its own hash key: the same person.
SAME = {'rQ15126384': ('rx1c3ff9f9', 'Secretary of Labor'), 'rQ7173106': ('rx4644515f', 'Secretary of Transportation'), 'rQ7128915': ('rx6c18e7ce', 'United States Attorney General')}
used = collections.Counter()
for rows, find, col, sep in ((may, r'BIO:[^@|]*@(\d+)', 'key_type', ' '), (off, r'wp:(\d+)', 'key_kind', ';')):
    for r in rows:
        if r['person_key'] in SAME:
            key, post = SAME[r['person_key']]; assert any(re.search(r'^\|\s*office\d*\s*=[^\n]*' + post, bio.get(v, ''), re.M) for v in re.findall(find, r['sources'])), r['name']
            used[key] += 1; r['person_key'] = key; r[col] = 'pack' if col == 'key_type' else 'pack_same_person_article'
            if col == 'key_type': r['flags'] = sep.join(sorted({f for f in r['flags'].split(sep) if f} | {'pack_key_by_article'}))
assert len(used) == 3, used
save('mayors/party_dated.csv', PH, review(may, r'BIO:[^@|]*@(\d+)', lambda r: r['geoid'], lambda r: 'mayor', False))
save('officers/party_dated.csv', PH, review(off, r'wp:(\d+)', lambda r: r['usps'], lambda r: r['office'], True))
for l in log: print('  party', *map(lambda x: x or '-', l), sep=' | ')
save('mayors/mayors.csv', mh, may); save('officers/officers.csv', oh, off)
var = [r for r in may if r['day'] == '2009-01-21' and r['name'] == 'Don McKay']; assert len(var) == 1
save('mayors/name_variants.csv', ['day', 'geoid', 'person_key', 'variant', 'revision'], [{'day': var[0]['day'], 'geoid': var[0]['geoid'], 'person_key': var[0]['person_key'], 'variant': 'Don McCay', 'revision': '292729517'}])

# ---- 3. committee leaders
ch, com = load('committees/committee_leaders.csv'); n = 0
for r in com:
    if (r['day'], r['code'], r['role']) == ('2021-01-21', 'SLIN00', 'chair'):    # both cited committee pages: "Acting Chairman"
        r['flags'] += ';acting'; n += 1
    if (r['day'], r['code'], r['role']) == ('2017-01-21', 'BU00', 'chair'):      # the page that says acting does not confirm a regular chair
        assert r['n_sources'] == '3'; r['n_sources'] = '2'; n += 1
assert n == 2; save('committees/committee_leaders.csv', ch, com)
