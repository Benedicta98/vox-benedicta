#!/usr/bin/env python3
# usage: python3 -I fetch_newcomers.py <wikitext.json> <stage dir> <raw/congress/wikipedia dir> <raw/congress/wikidata dir>
# For incoming members of the 120th Congress who are not in congress-legislators: Wikipedia title -> Wikidata QID (pageprops) -> dob, gender, P39.
import sys, json, re, csv, os, time, urllib.request, urllib.parse, collections
src, st, rawwp, rawwd = sys.argv[1:5]
UA = 'GPS-data-builder/2.0 (https://github.com/Benedicta98/vox-benedicta; open-source political simulation data tool)'
STN = {'Alabama':'AL','Alaska':'AK','Arizona':'AZ','Arkansas':'AR','California':'CA','Colorado':'CO','Connecticut':'CT','Delaware':'DE','Florida':'FL','Georgia':'GA','Hawaii':'HI','Idaho':'ID','Illinois':'IL','Indiana':'IN','Iowa':'IA','Kansas':'KS','Kentucky':'KY','Louisiana':'LA','Maine':'ME','Maryland':'MD','Massachusetts':'MA','Michigan':'MI','Minnesota':'MN','Mississippi':'MS','Missouri':'MO','Montana':'MT','Nebraska':'NE','Nevada':'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND','Ohio':'OH','Oklahoma':'OK','Oregon':'OR','Pennsylvania':'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD','Tennessee':'TN','Texas':'TX','Utah':'UT','Vermont':'VT','Virginia':'VA','Washington':'WA','West Virginia':'WV','Wisconsin':'WI','Wyoming':'WY','American Samoa':'AS','District of Columbia':'DC','Guam':'GU','Northern Mariana Islands':'MP','Puerto Rico':'PR','United States Virgin Islands':'VI'}
t = json.load(open(src))['query']['pages'][0]['revisions'][0]['slots']['main']['content']
sec = t[t.index('===Representatives==='):t.index('==Changes in membership==')]
wp = {}
for m in re.finditer(r'\{\{ushr\|([^|]+)\|(\d+|AL)\|[^}]*\}\}[.:] *\[\[([^\]|]+)(?:\|([^\]]+))?\]\] *\(([A-Za-z/]+)\)', sec):
    stn, dist, page, label, pty = m.groups()
    if stn not in STN and stn not in STN.values(): continue
    seat = STN.get(stn, stn) + ('00' if dist == 'AL' else f'{int(dist):02d}')
    wp[seat] = {'page': page, 'label': label or page, 'party': pty.split('/')[-1]}
clerk = {s['seat']: s for s in json.load(open(f'{st}/house_members_elect_120.json'))['seats']}
print('wikipedia house seats', len(wp), 'clerk seats', len(clerk))
mism = [(k, clerk[k]['name'], clerk[k]['party'], wp[k]['label'], wp[k]['party']) for k in clerk if k in wp and (clerk[k]['party'] != wp[k]['party'] or clerk[k]['last'].split()[-1].lower() not in wp[k]['label'].lower())]
print('party or surname mismatches Clerk vs Wikipedia:', len(mism)); [print('   ', x) for x in mism[:15]]
print('seats missing in wikipedia parse', sorted(set(clerk) - set(wp))[:10])
people = {p['bioguide'] for p in csv.DictReader(open(f'{st}/people.csv', encoding='utf-8'))}
s120 = json.load(open(f'{st}/senate_120_wikipedia.json'))['senators']
need = {}   # wikipedia title -> key
for k, c in clerk.items():
    if c['bioguide'] not in people and k in wp: need[wp[k]['page']] = ('house', k, c['bioguide'])
for r in s120:
    if not r['bioguide']: need[r['wikipedia_page']] = ('senate', r['state_name'], None)
print('newcomers to look up', len(need))
titles = sorted(need); qids = {}
# Wikipedia title -> QID through Wikidata sitelinks (one SPARQL POST; avoids the heavily rate-limited Wikipedia API)
outs = f'{rawwd}/newcomers_120_sitelinks.json'
if not (os.path.exists(outs) and os.path.getsize(outs) > 100):
    vals = ' '.join(json.dumps(x, ensure_ascii=False) + '@en' for x in titles)
    q = f'SELECT ?name ?p WHERE {{ VALUES ?name {{ {vals} }} ?a schema:name ?name ; schema:isPartOf <https://en.wikipedia.org/> ; schema:about ?p . }}'
    open(outs.replace('.json', '.rq'), 'w').write(q)
    req = urllib.request.Request('https://query.wikidata.org/sparql', data=urllib.parse.urlencode({'query': q, 'format': 'json'}).encode(), headers={'User-Agent': UA, 'Accept': 'application/sparql-results+json'})
    with urllib.request.urlopen(req, timeout=120) as r: body = r.read()
    json.loads(body); open(outs, 'wb').write(body); print('OK', outs, len(body)); time.sleep(3)
for b in json.load(open(outs))['results']['bindings']: qids[b['name']['value']] = b['p']['value'].rsplit('/', 1)[1]
print('qids found', len(qids), 'missing', [x for x in titles if x not in qids][:20])
outq = f'{rawwd}/newcomers_120.json'
if not (os.path.exists(outq) and os.path.getsize(outq) > 100):
    vals = ' '.join('wd:' + q for q in sorted(set(qids.values())))
    q = f'''SELECT ?p ?dob ?genderLabel ?bio ?pos ?posLabel ?start ?end WHERE {{ VALUES ?p {{ {vals} }}
  OPTIONAL {{ ?p wdt:P569 ?dob }} OPTIONAL {{ ?p wdt:P21 ?gender }} OPTIONAL {{ ?p wdt:P1157 ?bio }}
  OPTIONAL {{ ?p p:P39 ?st . ?st ps:P39 ?pos . OPTIONAL {{ ?st pq:P580 ?start }} OPTIONAL {{ ?st pq:P582 ?end }} }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }}'''
    open(outq.replace('.json', '.rq'), 'w').write(q)
    req = urllib.request.Request('https://query.wikidata.org/sparql', data=urllib.parse.urlencode({'query': q, 'format': 'json'}).encode(), headers={'User-Agent': UA, 'Accept': 'application/sparql-results+json'})
    with urllib.request.urlopen(req, timeout=120) as r: body = r.read()
    json.loads(body); open(outq, 'wb').write(body); print('OK', outq, len(body))
res = collections.defaultdict(lambda: {'positions': []})
for b in json.load(open(outq))['results']['bindings']:
    q = b['p']['value'].rsplit('/', 1)[1]; r = res[q]
    if 'dob' in b: r['dob'] = b['dob']['value'][:10]
    if 'genderLabel' in b: r['gender'] = {'male': 'M', 'female': 'F'}.get(b['genderLabel']['value'], b['genderLabel']['value'])
    if 'pos' in b:
        rec = {'office': b.get('posLabel', {}).get('value'), 'from': b.get('start', {}).get('value', '')[:4] or None, 'to': b.get('end', {}).get('value', '')[:4] or None, 'qid': b['pos']['value'].rsplit('/', 1)[1]}
        if rec not in r['positions']: r['positions'].append(rec)
outl = []
for title, (ch, key, bio) in sorted(need.items(), key=lambda kv: (kv[1][0], kv[1][1])):
    q = qids.get(title); r = res.get(q, {}) if q else {}
    outl.append({'chamber': ch, 'seat_or_state': key, 'bioguide': bio, 'wikipedia_page': title, 'wikidata': q, 'birthday': r.get('dob'), 'gender': r.get('gender'), 'positions': r.get('positions', [])})
json.dump({'meta': {'source': 'en.wikipedia.org pageprops + Wikidata (P569, P21, P39); SECONDARY, community-maintained', 'seat_cross_check_mismatches': mism}, 'newcomers': outl},
          open(f'{st}/newcomers_120_wikidata.json', 'w'), ensure_ascii=False, indent=1)
print('newcomers', len(outl), 'with qid', sum(bool(x['wikidata']) for x in outl), 'with birthday', sum(bool(x['birthday']) for x in outl), 'with positions', sum(bool(x['positions']) for x in outl))
