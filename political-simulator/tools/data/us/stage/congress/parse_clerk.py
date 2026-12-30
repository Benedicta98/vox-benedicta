#!/usr/bin/env python3
# usage: python3 -I parse_clerk.py <MemberData.xml> <member-elect-120.xml> <Members.html> <outdir>
# Clerk of the House XML -> tidy JSON (119th roster + committees, 120th members-elect, leadership)
import sys, json, re, html, collections, xml.etree.ElementTree as ET
src119, src120, members_html, out = sys.argv[1:5]
NONVOTING = {'DC', 'PR', 'GU', 'VI', 'AS', 'MP'}

def dist_num(sd):
    return int(sd[2:])  # AK00 -> 0 (at large / delegate), AL01 -> 1

def parse_members(path):
    root = ET.parse(path).getroot()
    ti = root.find('title-info')
    meta = {'publish_date': root.get('publish-date'), 'congress': int(ti.findtext('congress-num')),
            'congress_text': ti.findtext('congress-text'), 'session': ti.findtext('session'),
            'majority': ti.findtext('majority'), 'minority': ti.findtext('minority')}
    seats = []
    for m in root.find('members'):
        mi = m.find('member-info'); sd = m.findtext('statedistrict')
        st = mi.find('state').get('postal-code')
        ed = mi.find('elected-date').get('date') or None
        sw = mi.find('sworn-date').get('date') or None
        iso = lambda d: f'{d[:4]}-{d[4:6]}-{d[6:]}' if d else None
        seat = {'seat': sd, 'state': st, 'district': dist_num(sd), 'district_label': mi.findtext('district'),
                'voting': st not in NONVOTING,
                'bioguide': mi.findtext('bioguideID') or None,
                'name': mi.findtext('official-name') or None, 'last': mi.findtext('lastname') or None,
                'first': mi.findtext('firstname') or None, 'middle': mi.findtext('middlename') or None,
                'suffix': mi.findtext('suffix') or None,
                'party': mi.findtext('party') or None, 'caucus': mi.findtext('caucus') or None,
                'town': mi.findtext('townname') or None,
                'prior_congress': int(mi.findtext('prior-congress') or 0),
                'elected': iso(ed), 'sworn': iso(sw),
                'footnote': mi.findtext('footnote') or None,
                'vacant': not mi.findtext('bioguideID')}
        pi = m.find('predecessor-info')
        if pi is not None:
            vd = pi.find('pred-vacate-date')
            seat['predecessor'] = {'name': pi.findtext('pred-official-name'), 'party': pi.findtext('pred-party'),
                                   'bioguide': pi.findtext('pred-memindex') or None,
                                   'cause': pi.get('cause'),
                                   'vacated': iso(vd.get('date')) if vd is not None and vd.get('date') else (vd.text if vd is not None else None)}
        ca = m.find('committee-assignments'); coms = []; subs = []
        if ca is not None:
            for e in ca:
                code = e.get('comcode') or e.get('subcomcode')
                if not code: continue
                rec = {'code': code, 'rank': int(e.get('rank')) if e.get('rank') else None}
                if e.get('leadership'): rec['role'] = e.get('leadership')
                (coms if e.tag == 'committee' else subs).append(rec)
        seat['committees'] = coms; seat['subcommittees'] = subs
        seats.append(seat)
    committees = []
    cr = root.find('committees')
    if cr is not None:
        for c in cr:
            r = c.find('ratio')
            rec = {'code': c.get('comcode'), 'type': c.get('type'), 'name': re.sub(r'\s+', ' ', c.findtext('committee-fullname')),
                   'ratio_majority': int(r.findtext('majority') or 0) if r is not None else None,
                   'ratio_minority': int(r.findtext('minority') or 0) if r is not None else None, 'subcommittees': []}
            for s in c.findall('subcommittee'):
                sr = s.find('ratio')
                rec['subcommittees'].append({'code': s.get('subcomcode'), 'name': re.sub(r'\s+', ' ', s.findtext('subcommittee-fullname')),
                                             'ratio_majority': int(sr.findtext('majority') or 0) if sr is not None else None,
                                             'ratio_minority': int(sr.findtext('minority') or 0) if sr is not None else None})
            committees.append(rec)
    return meta, seats, committees

meta, seats, committees = parse_members(src119)
maj = meta['majority']
# attach members to committees; side = caucus (majority/minority); chair = role Chair*, ranking member = minority rank 1
bycode = {c['code']: c for c in committees}
for c in committees:
    c['members'] = []
    for s in c['subcommittees']: s['members'] = []; bycode[s['code']] = s
for s in seats:
    if s['vacant']: continue
    for a in s['committees'] + s['subcommittees']:
        c = bycode.get(a['code'])
        if c is None: continue
        side = 'majority' if s['caucus'] == maj else 'minority'
        c['members'].append({'bioguide': s['bioguide'], 'name': s['name'], 'party': s['party'], 'side': side,
                             'rank': a['rank'], 'role': a.get('role')})
for c in bycode.values():
    c['members'].sort(key=lambda m: (m['side'] != 'majority', m['rank'] or 999))
    c['n_majority'] = sum(1 for m in c['members'] if m['side'] == 'majority')
    c['n_minority'] = sum(1 for m in c['members'] if m['side'] == 'minority')
    ch = [m for m in c['members'] if m['role'] and re.match(r'Chair', m['role'])]
    c['chair'] = ch[0]['bioguide'] if ch else None
    rm = [m for m in c['members'] if m['side'] == 'minority' and m['rank'] == 1]
    c['ranking_member'] = rm[0]['bioguide'] if rm else None   # derived: first-ranked minority member

# leadership from Members.html (text section "Republican Leadership" ... "Additional Resources")
s = open(members_html, encoding='utf-8', errors='replace').read()
s = re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S)
i = s.find('Republican Leadership'); j = s.find('Additional Resources', i)
seg = html.unescape(re.sub(r'<[^>]+>', '|', s[i:j])); toks = [t.strip() for t in seg.split('|') if t.strip()]
lead = []; side = None; k = 0
while k < len(toks):
    t = toks[k]
    if t.endswith('Leadership'): side = t.split()[0]; k += 1; continue
    if t.startswith('Rep.') and k + 1 < len(toks):
        lead.append({'name': t[5:], 'post': toks[k + 1], 'party_side': side}); k += 2; continue
    k += 1
byname = {x['name']: x['bioguide'] for x in seats if x['name']}
for l in lead: l['bioguide'] = byname.get(l['name'])
# demographics counts as printed by the Clerk
dm = re.search(r'Republicans\|+\s*(\d+).*?Democrats\|+\s*(\d+).*?Independents\|+\s*(\d+).*?Vacancies\|+\s*(\d+)', re.sub(r'\s+', '', html.unescape(re.sub(r'<[^>]+>', '|', s))), re.S)
clerk_counts = dict(zip(['R', 'D', 'I', 'vacant'], map(int, dm.groups()))) if dm else None

json.dump({'meta': meta, 'clerk_party_counts_voting': clerk_counts, 'leadership': lead, 'seats': seats}, open(f'{out}/house_roster_119.json', 'w'), ensure_ascii=False, indent=1)
json.dump({'meta': meta, 'committees': committees}, open(f'{out}/house_committees_119.json', 'w'), ensure_ascii=False, indent=1)

meta120, seats120, _ = parse_members(src120)
for x in seats120: x.pop('committees'); x.pop('subcommittees')
json.dump({'meta': meta120, 'seats': seats120}, open(f'{out}/house_members_elect_120.json', 'w'), ensure_ascii=False, indent=1)

def summary(tag, seats):
    v = [x for x in seats if x['voting']]; nv = [x for x in seats if not x['voting']]
    cv = collections.Counter(x['party'] or 'vacant' for x in v); cn = collections.Counter(x['party'] or 'vacant' for x in nv)
    print(tag, 'seats', len(seats), 'voting', len(v), dict(cv), 'non-voting', len(nv), dict(cn))
print('119 meta', meta, 'clerk counts', clerk_counts)
summary('119', seats); print('independents:', [(x['seat'], x['name'], x['caucus']) for x in seats if x['party'] == 'I'])
print('leadership', [(l['post'], l['name'], l['bioguide']) for l in lead])
print('committees', len(committees), 'subcommittees', sum(len(c['subcommittees']) for c in committees))
for c in committees:
    print(' ', c['code'], c['type'], c['name'][:50], 'ratio', c['ratio_majority'], c['ratio_minority'], 'listed', c['n_majority'], c['n_minority'], 'chair', c['chair'], 'RM', c['ranking_member'])
print('120 meta', meta120); summary('120', seats120)
ret = {x['bioguide'] for x in seats if x['bioguide']}
new = [x for x in seats120 if x['bioguide'] not in ret]
print('120: members-elect not sitting in 119th at publish date:', len(new), '; prior_congress==0:', sum(1 for x in seats120 if x['prior_congress'] == 0))
flips = collections.Counter()
m119 = {x['seat']: x for x in seats}
for x in seats120:
    o = m119.get(x['seat'])
    op = (o['party'] if o and o['party'] else (o.get('predecessor', {}).get('party') if o else None))
    if o and op and op != x['party']: flips[(op, x['party'])] += 1
print('120 seat label party changes vs 119 (NOT comparable where districts were redrawn):', dict(flips))
