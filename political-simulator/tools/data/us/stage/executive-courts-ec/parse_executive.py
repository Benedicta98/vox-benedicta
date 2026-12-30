"""executive.yaml (unitedstates/congress-legislators) -> presidents_vps.json + presidential_terms.csv
Usage: python3 -I parse_executive.py <executive.yaml> <stage_dir>"""
import sys, json, csv, yaml, collections
src, S = sys.argv[1], sys.argv[2]
d = yaml.safe_load(open(src, encoding='utf-8'))
people = []; terms = []
for p in d:
    n = p['name']; full = n.get('official_full') or ' '.join(x for x in [n.get('first'), n.get('middle'), n.get('last'), n.get('suffix')] if x)
    rec = {'bioguide': p['id'].get('bioguide'), 'govtrack': p['id'].get('govtrack'), 'wikidata': p['id'].get('wikidata'), 'name': full, 'first': n.get('first'), 'last': n.get('last'),
           'birthday': p.get('bio', {}).get('birthday'), 'gender': p.get('bio', {}).get('gender'), 'terms': []}
    for t in p['terms']:
        tt = {'type': t['type'], 'start': str(t['start']), 'end': str(t['end']), 'party': t.get('party'), 'how': t.get('how')}
        rec['terms'].append(tt); terms.append(dict(tt, name=full, bioguide=rec['bioguide']))
    people.append(rec)
terms.sort(key=lambda t: (t['type'], t['start']))
json.dump({'source': 'https://raw.githubusercontent.com/unitedstates/congress-legislators/main/executive.yaml', 'license': 'CC0-1.0 (public domain dedication, per repository README)', 'people': people},
          open(f'{S}/presidents_vps.json', 'w'), ensure_ascii=False, indent=1)
with open(f'{S}/presidential_terms.csv', 'w', newline='') as f:
    w = csv.DictWriter(f, fieldnames=['type', 'start', 'end', 'name', 'party', 'how', 'bioguide']); w.writeheader(); w.writerows(terms)
pz = [t for t in terms if t['type'] == 'prez']; vp = [t for t in terms if t['type'] == 'viceprez']
print('people', len(people), 'prez terms', len(pz), 'viceprez terms', len(vp))
print('distinct presidents', len({t['bioguide'] or t['name'] for t in pz}), 'distinct VPs', len({t['bioguide'] or t['name'] for t in vp}))
print('how:', collections.Counter(t['how'] for t in terms)); print('party:', collections.Counter(t['party'] for t in terms))
# continuity check of presidential terms
for a, b in zip(pz, pz[1:]):
    if a['end'] != b['start']: print('  gap/overlap prez:', a['name'], a['end'], '->', b['name'], b['start'])
gaps = [(a['name'], a['end'], b['name'], b['start']) for a, b in zip(vp, vp[1:]) if a['end'] != b['start']]
print('VP vacancies (end != next start):', len(gaps)); print(gaps[:30])
print('last:', pz[-1], vp[-1])
