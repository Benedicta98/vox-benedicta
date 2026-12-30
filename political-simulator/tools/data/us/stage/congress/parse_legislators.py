#!/usr/bin/env python3
# usage: python3 -I parse_legislators.py <stage/congress/json dir> <voteview HSall_members.csv> <outdir>
# unitedstates/congress-legislators (current+historical) + Voteview -> people.csv, terms.csv, rosters, party series, compact JSON
import sys, json, csv, collections, datetime, os
jd, vv, out = sys.argv[1:4]
cur = json.load(open(f'{jd}/legislators-current.json')); hist = json.load(open(f'{jd}/legislators-historical.json'))
ST_NONVOTING = {'DC', 'PR', 'GU', 'VI', 'AS', 'MP', 'PI', 'DK', 'OL', 'HI_T'}

# ---- Voteview: one NOMINATE (dim1, dim2) per bioguide; DW-NOMINATE is constant per ICPSR id, party switchers get a new ICPSR
nom = collections.defaultdict(list)
with open(vv, encoding='utf-8') as f:
    for r in csv.DictReader(f):
        if r['bioguide_id'] and r['chamber'] != 'President':
            nom[r['bioguide_id']].append((int(r['congress']), r['chamber'], r['icpsr'], r['party_code'].split('.')[0], r['nominate_dim1'], r['nominate_dim2'], r['nokken_poole_dim1'], r['nokken_poole_dim2']))
def nominate_latest(b):
    rows = sorted(nom.get(b, []))
    if not rows: return ('', '', '', '', '')
    c, ch, icpsr, pc, d1, d2, n1, n2 = rows[-1]
    return (icpsr, d1, d2, c, len({r[2] for r in rows}))

people = []; terms = []
for src, plist in (('current', cur), ('historical', hist)):
    for p in plist:
        b = p['id']['bioguide']; n = p['name']; bio = p.get('bio', {})
        ts = p['terms']
        icpsr, d1, d2, lastc, nicpsr = nominate_latest(b)
        people.append({'bioguide': b, 'last': n.get('last', ''), 'first': n.get('first', ''), 'middle': n.get('middle', ''), 'suffix': n.get('suffix', ''),
                       'official_full': n.get('official_full', ''), 'birthday': bio.get('birthday', ''), 'gender': bio.get('gender', ''),
                       'icpsr': p['id'].get('icpsr', ''), 'wikidata': p['id'].get('wikidata', ''), 'govtrack': p['id'].get('govtrack', ''),
                       'fec': '|'.join(p['id'].get('fec', [])), 'wikipedia': p['id'].get('wikipedia', ''),
                       'first_start': ts[0]['start'], 'last_end': ts[-1]['end'], 'n_terms': len(ts), 'file': src,
                       'vv_icpsr': icpsr, 'nominate_dim1': d1, 'nominate_dim2': d2, 'vv_last_congress': lastc, 'vv_n_icpsr': nicpsr,
                       'leadership_roles': json.dumps(p['leadership_roles'], ensure_ascii=False) if p.get('leadership_roles') else ''})
        for t in ts:
            terms.append({'bioguide': b, 'type': t['type'], 'start': t['start'], 'end': t['end'], 'state': t['state'],
                          'district': t.get('district', ''), 'class': t.get('class', ''), 'party': t.get('party', ''),
                          'caucus': t.get('caucus', ''), 'how': t.get('how', ''), 'end_type': t.get('end-type', ''),
                          'party_affiliations': json.dumps(t['party_affiliations']) if t.get('party_affiliations') else ''})
def wcsv(name, rows):
    with open(f'{out}/{name}', 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
wcsv('people.csv', people); wcsv('terms.csv', terms)
print('people', len(people), 'terms', len(terms), 'rep', sum(t['type'] == 'rep' for t in terms), 'sen', sum(t['type'] == 'sen' for t in terms))
print('no birthday', sum(not p['birthday'] for p in people), '| with nominate', sum(bool(p['nominate_dim1']) for p in people), '| bioguide not in voteview', sum(p['bioguide'] not in nom for p in people))
print('term date range', min(t['start'] for t in terms), max(t['end'] for t in terms))
bad = [t for t in terms if t['end'] < t['start']]; print('terms with end<start', len(bad))

# ---- roster on a date: start <= d < end
pname = {p['bioguide']: (p['official_full'] or (p['first'] + ' ' + p['last'])) for p in people}
pbirth = {p['bioguide']: p['birthday'] for p in people}
byp = collections.defaultdict(list)
for t in terms: byp[t['bioguide']].append(t)
def effective_party(t, d):
    if t['party_affiliations']:
        for a in json.loads(t['party_affiliations']):
            if a['start'] <= d < a['end'] or (a['start'] <= d and a['end'] == t['end']): return a['party']
    return t['party']
def roster(d):
    res = []
    for t in terms:
        if t['start'] <= d < t['end']:
            b = t['bioguide']; first = byp[b][0]['start']
            res.append({'bioguide': b, 'name': pname[b], 'type': t['type'], 'state': t['state'], 'district': t['district'], 'class': t['class'],
                        'party': effective_party(t, d), 'caucus': t['caucus'], 'birthday': pbirth[b], 'first_start': first,
                        'chamber_first_start': min(x['start'] for x in byp[b] if x['type'] == t['type']),
                        'term_start': t['start'], 'term_end': t['end'],
                        'nominate_dim1': next((p['nominate_dim1'] for p in [pmap[b]]), '')})
    return res
pmap = {p['bioguide']: p for p in people}
os.makedirs(f'{out}/rosters', exist_ok=True)
DATES = ['1993-02-01', '2001-02-01', '2009-02-01', '2017-02-01', '2021-02-01', '2025-02-01', '2026-12-30']
for d in DATES:
    r = roster(d); wcsv(f'rosters/roster_{d}.csv', r)
    sen = [x for x in r if x['type'] == 'sen']; rep = [x for x in r if x['type'] == 'rep']
    vot = [x for x in rep if x['state'] not in ST_NONVOTING]
    dup = [k for k, n in collections.Counter((x['state'], x['district']) for x in rep).items() if n > 1]
    print(d, 'sen', len(sen), dict(collections.Counter(x['party'] for x in sen)), '| rep voting', len(vot), dict(collections.Counter(x['party'] for x in vot)),
          '| non-voting', len(rep) - len(vot), '| dup seats', dup, '| no nominate', sum(not x['nominate_dim1'] for x in r))

# ---- party composition per Congress (computed from terms; snapshot ~1 month after the Congress began)
def congress_start(n):
    y = 1789 + 2 * (n - 1)
    return f'{y}-03-04' if n <= 73 else f'{y}-01-03'
series = []
for n in range(1, 120):
    y = 1789 + 2 * (n - 1)
    d = f'{y}-12-15' if n <= 73 else f'{y}-02-01'   # before 1935 the first regular session normally met in December
    r = roster(d)
    for ch in ('sen', 'rep'):
        rows = [x for x in r if x['type'] == ch and (ch == 'sen' or x['state'] not in ST_NONVOTING)]
        for party, cnt in sorted(collections.Counter(x['party'] or '(none)' for x in rows).items(), key=lambda kv: -kv[1]):
            series.append({'congress': n, 'start': congress_start(n), 'snapshot': d, 'chamber': ch, 'party': party, 'seats': cnt, 'total_seated': len(rows)})
wcsv('party_composition_by_congress_computed.csv', series)
for n in (103, 107, 111, 115, 117, 119):
    print('congress', n, [(s['chamber'], s['party'], s['seats']) for s in series if s['congress'] == n])

# ---- compact encodings for the game (size estimates)
# (a) one row per term  (b) merged "service spells": consecutive terms, same chamber/state/party, gap <= 60 days
PARTY = {}
def pid(x):
    return PARTY.setdefault(x or '', len(PARTY))
def days(a, b): return (datetime.date.fromisoformat(b) - datetime.date.fromisoformat(a)).days
spells = []
for i, p in enumerate(people):
    ts = byp[p['bioguide']]; curs = None
    for t in ts:
        if curs and curs['type'] == t['type'] and curs['state'] == t['state'] and curs['party'] == t['party'] and (days(curs['end'], t['start']) <= 60 or (curs['end'][5:] in ('03-03', '03-04') and curs['end'] < '1935' and t['start'][:4] == curs['end'][:4])) and not t['party_affiliations']:
            curs['end'] = t['end']
            if t['district'] != '' and t['district'] != curs['dist'][-1]: curs['dist'].append(t['district'])
        else:
            curs = {'p': i, 'type': t['type'], 'state': t['state'], 'party': t['party'], 'start': t['start'], 'end': t['end'],
                    'dist': [t['district']] if t['type'] == 'rep' else [t['class']]}
            spells.append(curs)
ymd = lambda s: int(s.replace('-', ''))
compact = {
    'note': 'Spell = consecutive terms in the same chamber, state and party (gap <= 60 days, or the pre-1935 March-to-December convening gap); district = first district of the spell. Source: unitedstates/congress-legislators (CC0) + Voteview DW-NOMINATE. people: [bioguide,name,birthYear,gender,dim1x1000|null,dim2x1000|null]; spells: [personIdx,chamber(0=House,1=Senate),state,partyIdx,startYYYYMMDD,endYYYYMMDD,firstDistrictOrClass]',
    'parties': None,
    'people': [[p['bioguide'], pname[p['bioguide']], int(p['birthday'][:4]) if p['birthday'] else None, p['gender'],
                round(float(p['nominate_dim1']) * 1000) if p['nominate_dim1'] else None, round(float(p['nominate_dim2']) * 1000) if p['nominate_dim2'] else None] for p in people],
    'spells': [[s['p'], 1 if s['type'] == 'sen' else 0, s['state'], pid(s['party']), ymd(s['start']), ymd(s['end']), s['dist'][0] if s['dist'][0] != '' else None] for s in spells]}
compact['parties'] = [k for k, v in sorted(PARTY.items(), key=lambda kv: kv[1])]
json.dump(compact, open(f'{out}/history_compact.json', 'w'), ensure_ascii=False, separators=(',', ':'))
# post-1945 subset (people with any service ending after 1947-01-03)
keep = sorted({s['p'] for s in spells if s['end'] > '1947-01-03'}); remap = {o: n for n, o in enumerate(keep)}
c2 = dict(compact); c2['people'] = [compact['people'][i] for i in keep]
c2['spells'] = [[remap[r[0]]] + r[1:] for r, s in zip(compact['spells'], spells) if s['p'] in remap]
json.dump(c2, open(f'{out}/history_compact_since1947.json', 'w'), ensure_ascii=False, separators=(',', ':'))
keep = sorted({s['p'] for s in spells if s['end'] > '1993-01-03'}); remap = {o: n for n, o in enumerate(keep)}
c3 = dict(compact); c3['people'] = [compact['people'][i] for i in keep]
c3['spells'] = [[remap[r[0]]] + r[1:] for r, s in zip(compact['spells'], spells) if s['p'] in remap]
json.dump(c3, open(f'{out}/history_compact_since1993.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('since-1993 people', len(c3['people']), 'spells', len(c3['spells']), 'bytes', os.path.getsize(f'{out}/history_compact_since1993.json'))
print('spells', len(spells), 'parties', len(PARTY), '| compact all bytes', os.path.getsize(f'{out}/history_compact.json'),
      '| since-1947 people', len(c2['people']), 'spells', len(c2['spells']), 'bytes', os.path.getsize(f'{out}/history_compact_since1947.json'))
