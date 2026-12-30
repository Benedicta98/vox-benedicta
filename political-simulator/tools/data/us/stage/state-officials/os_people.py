"""Open States current legislators (52 CSV: 50 states + DC + PR) -> stage/legislators_current.csv, chamber_composition.csv
Usage: python3 -I os_people.py RAW_OPENSTATES_DIR STAGE_DIR"""
import sys, os, csv, re, collections, json
raw, stage = sys.argv[1], sys.argv[2]
def pcode(p):
    first = p.split('/')[0].strip()
    return {'Democratic': 'D', 'Democratic-Farmer-Labor': 'D', 'Republican': 'R', 'Independent': 'I', 'Nonpartisan': 'NP', 'Green': 'G', 'Libertarian': 'L', 'Forward': 'FWD', 'Progressive': 'VPP', 'Working Families': 'WFP', 'Partido Nuevo Progresista': 'PNP', 'Partido Popular Democrático': 'PPD', 'Partido Independentista Puertorriqueño': 'PIP', 'Proyecto Dignidad': 'PD', 'Movimiento Victoria Ciudadana': 'MVC'}.get(first, '?' + first)
chs = {(r['st'], r['chamber']): r for r in csv.DictReader(open(os.path.join(stage, 'os_chambers.csv'), encoding='utf-8'))}
dist = collections.defaultdict(dict)
for r in csv.DictReader(open(os.path.join(stage, 'os_districts.csv'), encoding='utf-8')): dist[(r['st'], r['chamber'])][r['district']] = r
out, unknown, lastmod = [], collections.Counter(), {}
for f in sorted(os.listdir(raw)):
    if f.endswith('.hdr'):
        m = re.search(r'last-modified: (.*)', open(os.path.join(raw, f)).read(), flags=re.I); lastmod[f[:2].upper()] = m.group(1).strip() if m else ''
    if not f.endswith('.csv'): continue
    st = f[:2].upper()
    for r in csv.DictReader(open(os.path.join(raw, f), encoding='utf-8', newline='')):
        ch = {'legislature': 'unicameral'}.get(r['current_chamber'], r['current_chamber']); d = dist[(st, ch)].get(r['current_district'])
        if not d: unknown[(st, ch, r['current_district'])] += 1
        src = r['sources'].split(';') + r['links'].split(';')
        wp = next((u for u in src if 'wikipedia.org/wiki/' in u), '')
        out.append(dict(st=st, chamber=ch, district=r['current_district'], division_id=d['division_id'] if d else '', voting=d['voting'] if d else '', name=r['name'], given=r['given_name'], family=r['family_name'], party=pcode(r['current_party']), party_raw=r['current_party'], gender={'Male': 'M', 'Female': 'F'}.get(r['gender'], r['gender'][:1]), birth_date=r['birth_date'], os_id=r['id'].replace('ocd-person/', ''), wikipedia=wp.split('/wiki/')[-1] if wp else '', wikidata=r['wikidata']))
out.sort(key=lambda r: (r['st'], r['chamber'], [int(x) if x.isdigit() else x for x in re.split(r'(\d+)', r['district'])], r['family']))
with open(os.path.join(stage, 'legislators_current.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(out[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(out)
print('legislators', len(out), '| 50 states', sum(1 for r in out if r['st'] not in ('DC', 'PR')), '| DC', sum(1 for r in out if r['st'] == 'DC'), 'PR', sum(1 for r in out if r['st'] == 'PR'))
print('party codes:', dict(collections.Counter(r['party'] for r in out)))
print('unmapped party:', {r['party_raw'] for r in out if r['party'].startswith('?')})
print('district not in Open States metadata:', len(unknown), list(unknown.items())[:25])
print('with birth date', sum(1 for r in out if r['birth_date']), 'gender', dict(collections.Counter(r['gender'] for r in out)), 'wikipedia link', sum(1 for r in out if r['wikipedia']), 'wikidata id', sum(1 for r in out if r['wikidata']))
print('file Last-Modified range:', min(lastmod.values()), '..', max(lastmod.values()))
# ---- composition per chamber, vacancies, comparison with the Wikipedia table ----
wp = {(r['st'], r['chamber']): r for r in csv.DictReader(open(os.path.join(stage, 'wp_legislature_composition.csv'), encoding='utf-8'))}
wpre = {(r['st'], r['chamber']): r for r in csv.DictReader(open(os.path.join(stage, 'wp_legislature_composition_pre.csv'), encoding='utf-8'))} if os.path.exists(os.path.join(stage, 'wp_legislature_composition_pre.csv')) else {}
def match(w, cnt):
    """compare D/R counts of the snapshot with a Wikipedia composition cell; '' when the cell is a coalition/nonpartisan figure"""
    if not w: return ''
    lead = {'DFL': 'D', 'MC': '', 'Coal': ''}.get(w['lead'], w['lead']); other = {'D': 'R', 'R': 'D'}.get(lead, '')
    if not other: return 'n/a'
    return 'same' if cnt.get(lead, 0) == int(w['n1']) and cnt.get(other, 0) == int(w['n2']) else 'near' if abs(cnt.get(lead, 0) - int(w['n1'])) + abs(cnt.get(other, 0) - int(w['n2'])) <= 3 else 'differs'
comp = []
for (st, ch), c in sorted(chs.items()):
    if st == 'US': continue
    mem = [r for r in out if r['st'] == st and r['chamber'] == ch]; voting = [r for r in mem if r['voting'] != '0']
    cnt = collections.Counter(r['party'] for r in voting); seats = int(c['voting_seats'])
    # seats filled per district vs. metadata seats
    over = [(d, n) for d, n in collections.Counter(r['district'] for r in voting).items() if d in dist[(st, ch)] and n > int(dist[(st, ch)][d]['num_seats'])]
    w = wp.get((st, ch)); post = match(w, cnt); pre = match(wpre.get((st, ch)), cnt); wp0 = wpre.get((st, ch))
    changed = bool(w and wp0 and (w['composition'] != wp0['composition']))
    vintage = 'n/a (coalition or nonpartisan figures)' if 'n/a' in (post, pre) else 'no change between tables' if not changed and post in ('same', 'near') else 'post-election (new members seated)' if post == 'same' and pre != 'same' else 'pre-election (outgoing members)' if pre in ('same', 'near') and post != 'same' else 'post-election (near)' if post == 'near' else 'unclear'
    comp.append(dict(st=st, chamber=ch, seats=seats, members=len(voting), vacant=seats - len(voting), D=cnt.get('D', 0), R=cnt.get('R', 0), other=len(voting) - cnt.get('D', 0) - cnt.get('R', 0), other_detail=' '.join(f'{k}:{v}' for k, v in sorted(cnt.items()) if k not in ('D', 'R')), nonvoting_members=len(mem) - len(voting), overfilled_districts=' '.join(f'{d}:{n}' for d, n in over), wp_pre_2026_10_15=wp0['composition'] if wp0 else '', wp_post_2026_12_28=w['composition'] if w else '', vs_pre=pre, vs_post=post, vintage=vintage))
with open(os.path.join(stage, 'chamber_composition.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(comp[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(comp)
S = [c for c in comp if c['st'] not in ('DC', 'PR')]
print('chambers', len(S), 'seats', sum(c['seats'] for c in S), 'members', sum(c['members'] for c in S), 'vacant', sum(c['vacant'] for c in S), '| D', sum(c['D'] for c in S), 'R', sum(c['R'] for c in S), 'other', sum(c['other'] for c in S))
print('upper: D', sum(c['D'] for c in S if c['chamber'] == 'upper'), 'R', sum(c['R'] for c in S if c['chamber'] == 'upper'), '| lower: D', sum(c['D'] for c in S if c['chamber'] == 'lower'), 'R', sum(c['R'] for c in S if c['chamber'] == 'lower'))
print('chamber plurality (Open States snapshot): D', sum(1 for c in S if c['D'] > c['R']), 'R', sum(1 for c in S if c['R'] > c['D']), 'tie/NP', sum(1 for c in S if c['R'] == c['D']))
print('snapshot vintage per chamber:', dict(collections.Counter(c['vintage'] for c in S)))
print('negative vacancies (more members than seats):', [(c['st'], c['chamber'], c['vacant']) for c in comp if c['vacant'] < 0], '| overfilled districts:', [(c['st'], c['chamber'], c['overfilled_districts']) for c in comp if c['overfilled_districts']])
for c in S: print(f"  {c['st']} {c['chamber']:10s} seats {c['seats']:3d} vac {c['vacant']:2d} | OS D {c['D']:3d} R {c['R']:3d} oth {c['other']:2d} {c['other_detail']:10s} | pre {c['wp_pre_2026_10_15']:24s} | post {c['wp_post_2026_12_28']:26s} | {c['vintage']}")
