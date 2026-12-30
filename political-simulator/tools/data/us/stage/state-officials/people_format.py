"""Governors 1989-2027 in the game's people-file layout (data/people/world.json style). Usage: python3 -I people_format.py STAGE_DIR"""
import sys, os, csv, json, gzip
stage = sys.argv[1]
rec = list(csv.DictReader(open(os.path.join(stage, 'governor_terms_reconciled.csv'), encoding='utf-8')))
offices, people = {}, {}
for r in rec:
    row = ['gov', r['qid'], r['start'], r['end'] or None, r['party']]
    if r['party_switch_in_term']: row.append({'sw': r['party_switch_in_term']})
    offices.setdefault(r['st'], []).append(row)
    people[r['qid']] = {'q': r['qid'], 'n': r['name'], **({'b': r['born']} if r['born'] else {}), **({'x': 1 if r['sex'] == 'F' else 0} if r['sex'] else {})}
doc = {'status': 'documented', 'source': 'Wikidata (CC0) P39 statements with start/end dates, cross-checked against National Governors Association governor pages', 'url': 'https://www.wikidata.org', 'retrieved': '2026-12-30', 'offices': offices, 'people': sorted(people.values(), key=lambda p: p['q'])}
s = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
open(os.path.join(stage, 'us_governors_people_format.json'), 'wb').write(s)
print('jurisdictions', len(offices), 'terms', len(rec), 'people', len(people), '| size', round(len(s) / 1024, 1), 'KB raw,', round(len(gzip.compress(s, 9)) / 1024, 1), 'KB gzip')
since2009 = {st: [r for r in l if not r[3] or r[3] >= '2009-01-01'] for st, l in offices.items()}; ids = {r[1] for l in since2009.values() for r in l}
s2 = json.dumps({'offices': since2009, 'people': [p for p in doc['people'] if p['q'] in ids]}, ensure_ascii=False, separators=(',', ':')).encode('utf-8'); print('subset: terms ending 2009 or later:', sum(len(l) for l in since2009.values()), 'terms', len(ids), 'people', round(len(s2) / 1024, 1), 'KB')
