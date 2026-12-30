#!/usr/bin/env python3
# usage: python3 -I parse_senate.py <raw/congress/senate dir> <outdir>
# senate.gov XML/HTML -> senate_roster_119.json, senate_committees_119.json, senate_leadership_119.json
import sys, json, re, html, glob, os, collections, unicodedata, xml.etree.ElementTree as ET
src, out = sys.argv[1:3]
norm = lambda s: re.sub(r'[^a-z]', '', unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower())
ws = lambda s: re.sub(r'\s+', ' ', s or '').strip()

cfm = ET.parse(f'{src}/senators_cfm.xml').getroot()
cvc = ET.parse(f'{src}/cvc_member_data.xml').getroot()
roster = {}
for m in cfm.findall('member'):
    b = m.findtext('bioguide_id')
    roster[b] = {'bioguide': b, 'last': ws(m.findtext('last_name')), 'first': ws(m.findtext('first_name')),
                 'party': m.findtext('party'), 'state': m.findtext('state'),
                 'class': {'Class I': 1, 'Class II': 2, 'Class III': 3}[ws(m.findtext('class'))]}
for s in cvc.findall('senator'):
    b = s.findtext('bioguideId'); r = roster[b]
    r['lis'] = s.get('lis_member_id'); r['state_rank'] = {'1': 'senior', '2': 'junior'}.get(ws(s.findtext('stateRank')))
    r['town'] = ws(s.findtext('homeTown'))
    r['leadership_position'] = ws(s.findtext('leadership_position')) or None
    r['committees'] = [c.get('code') for c in s.find('committees')]
meta = {'senators_cfm_last_updated': cfm.findtext('last_updated'),
        'cvc_last_update': ws(' '.join(cvc.find('lastUpdate').itertext()))}
key = collections.defaultdict(list)
for r in roster.values(): key[(norm(r['last']), r['state'])].append(r['bioguide'])

committees = []; unmatched = []
def members(el):
    res = []
    for m in el.find('members').findall('member'):
        last = ws(m.find('name').findtext('last')); st = m.findtext('state')
        ids = key.get((norm(last), st), [])
        if len(ids) != 1: unmatched.append((last, st)); b = None
        else: b = ids[0]
        res.append({'bioguide': b, 'name': ws(m.find('name').findtext('first')) + ' ' + last, 'state': st,
                    'party': m.findtext('party'), 'position': ws(m.findtext('position'))})
    return res
def stats(c):
    ms = [m for m in c['members'] if m['position'] != 'Ex Officio']
    c['n'] = len(ms); c['n_by_party'] = dict(collections.Counter(m['party'] for m in ms))
    c['chair'] = next((m['bioguide'] for m in c['members'] if m['position'] in ('Chairman', 'Chair', 'Chairwoman')), None)
    c['ranking_or_vice'] = next((m['bioguide'] for m in c['members'] if m['position'] in ('Ranking', 'Vice Chairman', 'Vice Chair')), None)
for f in sorted(glob.glob(f'{src}/committee_memberships_*.xml')):
    root = ET.parse(f).getroot(); c = root.find('committees')
    code = c.findtext('committee_code')
    typ = {'SS': 'standing', 'SL': 'special/select/other', 'SP': 'special/select/other', 'SC': 'caucus', 'JS': 'joint', 'JC': 'joint'}[code[:2]]
    rec = {'code': code, 'type': typ, 'name': ws(c.findtext('committee_name')), 'majority_party': c.findtext('majority_party'),
           'members': members(c), 'subcommittees': []}
    stats(rec)
    for s in c.findall('subcommittee'):
        sr = {'code': s.findtext('committee_code'), 'name': ws(s.findtext('subcommittee_name')), 'members': members(s)}
        stats(sr); rec['subcommittees'].append(sr)
    committees.append(rec)

# leadership page (HTML, text scrape; order: post, "Last, First", "(P-ST)")
h = open(f'{src}/html/senators_leadership.htm', encoding='utf-8', errors='replace').read()
h = h[h.find('<main'):h.find('</main')]; h = re.sub(r'<script.*?</script>|<style.*?</style>', '', h, flags=re.S)
toks = [ws(t) for t in html.unescape(re.sub(r'<[^>]+>', '|', h)).split('|') if ws(t)]
lead = []; section = None
SECTIONS = ('Constitutionally Mandated Officers', 'Republican Leadership', 'Democratic Leadership', 'Standing Committees',
            'Special, Select, and Other Committees', 'Senate-Elected Officers & Officials')
i = 0
while i < len(toks):
    t = toks[i]
    if t in SECTIONS: section = t
    elif t.endswith(',') and len(t) > 2 and i > 0 and i + 1 < len(toks) and section:
        post = toks[i - 1]
        if post == 'Chair' and i > 1: post = 'Chair, ' + toks[i - 2]
        ps = toks[i + 2] if i + 2 < len(toks) and re.match(r'^\([A-Z]+-[A-Z]{2}\)$', toks[i + 2]) else None
        last = t[:-1]; st = ps[1:-1].split('-')[1] if ps else None
        ids = key.get((norm(last), st), []) if st else []
        lead.append({'section': section, 'post': post, 'name': t + ' ' + toks[i + 1], 'party_state': ps, 'bioguide': ids[0] if len(ids) == 1 else None})
    i += 1

# class pages: cross-check class membership and term expiry year
classes = {}
for n, f in ((1, 'Class_I'), (2, 'Class_II'), (3, 'Class_III')):
    t = open(f'{src}/html/senators_{f}.htm', encoding='utf-8', errors='replace').read()
    title = re.search(r'<title>([^<]*)', t).group(1)
    classes[n] = {'title': ws(html.unescape(title)), 'expires': int(re.search(r'Expires? in (\d{4})', title).group(1)),
                  'listed': len(set(re.findall(r'\(([RDI]-[A-Z]{2})\)', t[t.find('<main'):t.find('Article I, section 3')])) ) }

json.dump({'meta': meta, 'class_term_expiry': {k: v['expires'] for k, v in classes.items()},
           'senators': sorted(roster.values(), key=lambda r: (r['state'], r['class']))}, open(f'{out}/senate_roster_119.json', 'w'), ensure_ascii=False, indent=1)
json.dump({'meta': meta, 'committees': committees}, open(f'{out}/senate_committees_119.json', 'w'), ensure_ascii=False, indent=1)
json.dump({'meta': {'source': 'https://www.senate.gov/senators/leadership.htm'}, 'leadership': lead}, open(f'{out}/senate_leadership_119.json', 'w'), ensure_ascii=False, indent=1)

print(meta)
print('senators', len(roster), dict(collections.Counter(r['party'] for r in roster.values())),
      'by class', dict(collections.Counter((r['class'], r['party']) for r in roster.values())))
print('states with !=2 senators', [s for s, n in collections.Counter(r['state'] for r in roster.values()).items() if n != 2])
print('states whose two senators share a class', [s for s in {r['state'] for r in roster.values()} if len({r['class'] for r in roster.values() if r['state'] == s}) != 2])
print('class pages', classes)
print('cvc leadership_position', [(r['last'], r['leadership_position']) for r in roster.values() if r['leadership_position']])
print('unmatched committee names', unmatched)
for c in committees:
    print(' ', c['code'], c['type'], c['name'][:55], 'n', c['n'], c['n_by_party'], 'chair', c['chair'], 'rank/vice', c['ranking_or_vice'], 'subs', len(c['subcommittees']))
print('leadership rows', len(lead)); [print('  ', l['section'][:14], '|', l['post'], '|', l['name'], l['party_state'], l['bioguide']) for l in lead]
