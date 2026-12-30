#!/usr/bin/env python3
# usage: python3 -I parse_wiki120.py <120th_United_States_Congress.wikitext.json> <people.csv> <senate_roster_119.json> <outdir>
# SECONDARY SOURCE (en.wikipedia.org, CC BY-SA 4.0): composition of the Senate of the 120th Congress as listed on the article.
import sys, json, re, csv, collections
src, people_csv, sen119, out = sys.argv[1:5]
d = json.load(open(src)); pg = d['query']['pages'][0]; rev = pg['revisions'][0]; t = rev['slots']['main']['content']
people = list(csv.DictReader(open(people_csv, encoding='utf-8')))
bywiki = {p['wikipedia']: p for p in people if p['wikipedia']}
byname = collections.defaultdict(list)
for p in people: byname[p['official_full'] or (p['first'] + ' ' + p['last'])].append(p)
cur = {s['bioguide']: s for s in json.load(open(sen119))['senators']}
STATES = {}
a = t.index('=== Senate ==='); b = t.index('===Representatives===')
sec = t[a:b]; rows = []; state = None
for line in sec.split('\n'):
    m = re.match(r'^==== \[\[List of United States senators from ([^|]+)\|', line)
    if m: state = m.group(1); continue
    m = re.match(r'^(:+) *\{\{Party stripe\|([^}]*)\}\} *(?:(\d)\. *)?\[\[([^\]|]+)(?:\|([^\]]+))?\]\] *\(([A-Za-z]+)\)(.*)$', line)
    if not m: continue
    depth, stripe, cls, page, label, pty, rest = m.groups()
    note = re.search(r'\{\{small\|\(([^)]*)\)\}\}', rest)
    p = bywiki.get(page) or (byname[label or page][0] if len(byname.get(label or page, [])) == 1 else None)
    if cls is None and rows: cls = rows[-1]['class']       # successor line under the same seat
    rows.append({'state_name': state, 'class': int(cls), 'name': label or page, 'wikipedia_page': page, 'party_label': pty,
                 'party': {'DFL': 'D', 'D': 'D', 'R': 'R', 'I': 'I'}.get(pty, pty), 'note': note.group(1) if note else None,
                 'bioguide': p['bioguide'] if p else None,
                 'in_119th_senate': bool(p and p['bioguide'] in cur),
                 'previous_congress_service': bool(p)})
# leadership bullets (announced; secondary)
la = t.index('==Leadership=='); lb = t.index('== Members ==')
lead = []
clean = lambda s: re.sub(r'\s+', ' ', re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r'\1', re.sub(r'<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->|\{\{efn.*?\}\}', '', s, flags=re.S))).strip()
sect = None
for line in t[la:lb].split('\n'):
    h = re.match(r'^====(.+?)====', line)
    if h: sect = h.group(1).strip(); continue
    if line.startswith('*') and ':' in line:
        post, who = clean(line.lstrip('* ')).split(':', 1)
        lead.append({'section': sect, 'post': post.strip(), 'holder': who.strip()})
summary = re.search(r'Begin\]\] \(January 3, 2027\)\n\|\{\{[^}]*\}\} \|(\d+)\n\|\{\{[^}]*\}\} \|(\d+)\n\|(\d+)', t)
res = {'meta': {'source': 'https://en.wikipedia.org/wiki/120th_United_States_Congress', 'revid': rev['revid'], 'revision_timestamp': rev['timestamp'],
                'licence': 'CC BY-SA 4.0', 'status': 'SECONDARY SOURCE - not an official roster; verify against senate.gov after 3 January 2027',
                'senate_party_summary_begin_2027': dict(zip(['D', 'I', 'R'], map(int, summary.groups()))) if summary else None},
       'senators': rows, 'announced_leadership': lead}
json.dump(res, open(f'{out}/senate_120_wikipedia.json', 'w'), ensure_ascii=False, indent=1)
start = [r for r in rows if not (r['note'] or '').startswith('from')]
print('rev', rev['revid'], rev['timestamp'], '| rows', len(rows), '| seats at start', len(start), dict(collections.Counter(r['party'] for r in start)), '| summary table', res['meta']['senate_party_summary_begin_2027'])
print('per class', dict(collections.Counter(r['class'] for r in start)))
print('states with !=2', [s for s, n in collections.Counter(r['state_name'] for r in start).items() if n != 2])
print('new to the Senate (not in 119th roster):'); [print('   ', r['state_name'], r['class'], r['name'], r['party'], r['bioguide'], r['note'] or '') for r in rows if not r['in_119th_senate']]
gone = set(cur) - {r['bioguide'] for r in start}
print('119th senators not in the 120th list:', sorted((cur[b]['last'], cur[b]['state'], cur[b]['party'], cur[b]['class']) for b in gone))
# class consistency vs official class for returning senators
print('class mismatches', [(r['name'], r['class'], cur[r['bioguide']]['class']) for r in rows if r['in_119th_senate'] and cur[r['bioguide']]['class'] != r['class']])
print('leadership rows', len(lead)); [print('   ', l['section'], '|', l['post'], '|', l['holder'][:90]) for l in lead]
