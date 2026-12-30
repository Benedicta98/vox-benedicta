"""Size estimates for shipping current state legislators in the game bundle. Usage: python3 -I size_estimate.py STAGE_DIR"""
import sys, os, csv, json, gzip, collections, re
stage = sys.argv[1]
L = list(csv.DictReader(open(os.path.join(stage, 'legislators_current.csv'), encoding='utf-8')))
D = list(csv.DictReader(open(os.path.join(stage, 'os_districts.csv'), encoding='utf-8')))
def sz(o): s = json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode('utf-8'); return len(s), len(gzip.compress(s, 9))
PART = ['D', 'R', 'I', 'NP', 'G', 'FWD', 'PNP', 'PPD', 'PIP', 'PD']
# A: full display name, per state/chamber, district order; [district, name, party, sex, birthYear]
A = collections.defaultdict(lambda: collections.defaultdict(list))
for r in L: A[r['st']][r['chamber'][0]].append([r['district'], r['name'], PART.index(r['party']), {'M': 0, 'F': 1}.get(r['gender'], 2), int(r['birth_date'][:4]) if r['birth_date'][:4].isdigit() else 0])
# B: positional encoding: seats ordered by the district list; one string per chamber "Name|pXY" joined by ';' ; districts implicit when numbered
B = {}
for st in A:
    for ch in A[st]:
        B.setdefault(st, {})[ch] = ';'.join(f"{d}~{n}~{p}{s}{(y % 100 if y else ''):}" for d, n, p, s, y in A[st][ch])
# C: name dictionaries (given / family tokens) + indices
giv = collections.Counter(r['given'] for r in L); fam = collections.Counter(r['family'] for r in L)
gl = [k for k, v in giv.most_common()]; fl = [k for k, v in fam.most_common()]; gi = {k: i for i, k in enumerate(gl)}; fi = {k: i for i, k in enumerate(fl)}
C = {'g': gl, 'f': fl, 'm': {st: {ch: [[d, gi[r_g], fi[r_f], p, s] for (d, n, p, s, y), (r_g, r_f) in zip(A[st][ch], [(r['given'], r['family']) for r in L if r['st'] == st and r['chamber'][0] == ch])] for ch in A[st]} for st in A}}
# D: party only per seat (string of party letters per chamber in district order)
Dd = {st: {ch: ''.join('DRINGFPQXY'[x[2]] for x in A[st][ch]) for ch in A[st]} for st in A}
# E: composition only
E = {st: {ch: dict(collections.Counter(PART[x[2]] for x in A[st][ch])) for ch in A[st]} for st in A}
# F: leaders-only style subset: upper chambers only with names
F = {st: {ch: v for ch, v in A[st].items() if ch != 'l'} for st in A}
# district metadata: names of non-numeric districts + seats per district
nonnum = [d for d in D if not d['district'].isdigit()]
G = {}
for d in D: G.setdefault(d['st'], {}).setdefault(d['chamber'][0], []).append(d['district'] if int(d['num_seats']) == 1 else [d['district'], int(d['num_seats'])])
for k, o in [('A full names [district,name,party,sex,birthYear]', A), ('B compact strings', B), ('C name dictionaries + indices', C), ('D party letter per seat (no names)', Dd), ('E composition counts only', E), ('F names for upper chambers only', F), ('G district lists (names + seats per district)', G)]:
    a, b = sz(o); print(f'{k:50s} raw {a/1024:7.1f} KB   gzip {b/1024:6.1f} KB')
print('legislators', len(L), 'avg name length', sum(len(r['name']) for r in L) / len(L), 'distinct given', len(gl), 'distinct family', len(fl), '| non-numeric district names', len(nonnum), 'of', len(D))
print('upper', sum(1 for r in L if r['chamber'] == 'upper'), 'lower', sum(1 for r in L if r['chamber'] == 'lower'), 'unicameral', sum(1 for r in L if r['chamber'] == 'unicameral'))

# sample of the recommended compact layout (B): per state and chamber one string, records separated by ';', fields by '~': district~name~<partyIndex><sexIndex><birthYY or empty>
open(os.path.join(stage, 'legislators_compact_sample.json'), 'w', encoding='utf-8').write(json.dumps({'status': 'documented', 'source': 'Open States people CSV (CC0), snapshot 2026-12-29; mixed pre/post November 2026 election, see chamber_composition.csv', 'parties': PART, 'sex': ['M', 'F', 'X'], 'chambers': {'l': 'lower', 'u': 'upper'}, 'data': B}, ensure_ascii=False, separators=(',', ':')))
print('sample written:', os.path.getsize(os.path.join(stage, 'legislators_compact_sample.json')), 'bytes')
