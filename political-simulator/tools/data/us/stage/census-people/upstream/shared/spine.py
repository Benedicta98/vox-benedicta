import csv, json, sys
S = sys.argv[1]
def rows(f):
    with open(f'{S}/census-geo/{f}.csv', newline='', encoding='utf-8') as h: return list(csv.DictReader(h))
st = sorted(rows('states'), key=lambda r: r['statefp'])
cty = sorted(r['geoid'] for r in rows('counties'))
def cds(f):
    v = sorted(r['geoid'] for r in rows(f) if r['cd'] not in ('ZZ', '98'))
    d = sorted(r['geoid'] for r in rows(f) if r['cd'] == '98')
    return v, d
cd120, del120 = cds('cd120'); cd119, del119 = cds('cd119')
sldu = sorted(r['geoid'] for r in rows('sldu') if r['code'] != 'ZZZ')
sldl = sorted(r['geoid'] for r in rows('sldl') if r['code'] != 'ZZZ')
terr = {'60': 'AS', '66': 'GU', '69': 'MP', '72': 'PR', '78': 'VI', '11': 'DC'}
dele = sorted(terr)  # FIPS order of the six non-voting seats
out = {'note': 'Index spine of the US data pack: every table and every state column uses these orders. st: 56 units in FIPS order; cty: county GEOIDs ascending; cd120/cd119: voting congressional districts (GEOID = state FIPS + district number, 00 = at large) ascending; del: FIPS of the six units with a non-voting House member; sldu/sldl: state legislative district GEOIDs ascending (ZZZ pseudo-districts dropped).',
       'st': [{'fips': r['statefp'], 'usps': r['usps'], 'name': r['name']} for r in st],
       'cty': cty, 'cd120': cd120, 'cd119': cd119, 'del': dele, 'sldu': sldu, 'sldl': sldl}
json.dump(out, open(f'{S}/spine.json', 'w'), separators=(',', ':'))
print(len(st), len(cty), len(cd120), len(cd119), len(del120), len(sldu), len(sldl))
from collections import Counter
c = Counter(g[:2] for g in cd120); print('cd per state ok' if sum(c.values()) == 435 else 'BAD', len(c))
print([s['usps'] for s in st])
