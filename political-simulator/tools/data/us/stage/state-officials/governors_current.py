"""Governors in office on 2026-12-30 + governors-elect of November 2026. Usage: python3 -I governors_current.py STAGE_DIR
Inputs: nga_governors_current.csv, nga_elections.csv, governor_terms_reconciled.csv. Output: governors_2026-12-30.csv"""
import sys, csv, os, re, unicodedata, collections
stage = sys.argv[1]; rd = lambda f: list(csv.DictReader(open(os.path.join(stage, f), encoding='utf-8')))
cur, el, rec = rd('nga_governors_current.csv'), rd('nga_elections.csv'), rd('governor_terms_reconciled.csv')
norm = lambda s: [x for x in re.sub(r'[^a-z ]', '', unicodedata.normalize('NFD', s.lower().replace('-', ' ')).encode('ascii', 'ignore').decode()).split() if x not in ('jr', 'sr', 'ii', 'iii')]
same = lambda a, b: bool(norm(a) and norm(b)) and (norm(a)[-1] == norm(b)[-1] or len(set(norm(a)) & set(norm(b))) >= 2)
P = {'Republican': 'R', 'Democratic': 'D', 'Democrat': 'D'}
NAME = {'AL':'Alabama','AK':'Alaska','AS':'American Samoa','AZ':'Arizona','AR':'Arkansas','CA':'California','CO':'Colorado','CT':'Connecticut','DE':'Delaware','FL':'Florida','GA':'Georgia','GU':'Guam','HI':'Hawaii','ID':'Idaho','IL':'Illinois','IN':'Indiana','IA':'Iowa','KS':'Kansas','KY':'Kentucky','LA':'Louisiana','ME':'Maine','MD':'Maryland','MA':'Massachusetts','MI':'Michigan','MN':'Minnesota','MS':'Mississippi','MO':'Missouri','MT':'Montana','NE':'Nebraska','NV':'Nevada','NH':'New Hampshire','NJ':'New Jersey','NM':'New Mexico','NY':'New York','NC':'North Carolina','ND':'North Dakota','MP':'Northern Mariana Is.','OH':'Ohio','OK':'Oklahoma','OR':'Oregon','PA':'Pennsylvania','PR':'Puerto Rico','RI':'Rhode Island','SC':'South Carolina','SD':'South Dakota','TN':'Tennessee','TX':'Texas','UT':'Utah','VT':'Vermont','VI':'Virgin Islands','VA':'Virginia','WA':'Washington','WV':'West Virginia','WI':'Wisconsin','WY':'Wyoming'}
ros = {r['jurisdiction']: r for r in rd('nga_roster.csv')}
out = []
for g in cur:
    st = g['st']; e = sorted([r for r in el if r['st'] == st], key=lambda r: r['year'])
    last = [r for r in e if r['max_terms_kind']][-1]          # latest election entry carrying the term rules
    e26 = next((r for r in e if r['year'] == '2026'), None)
    prev_inaug = sorted([r['inauguration'] for r in e if r['inauguration']])
    w = [r for r in rec if r['st'] == st and r['start'] <= '2026-12-30' and (not r['end'] or r['end'] > '2026-12-30')]
    fut = [r for r in rec if r['st'] == st and r['start'] > '2026-12-30']
    o = dict(st=st, governor=g['name'], party=P.get(g['party'], g['party']), born=g['born'], first_took_office=g['first_start'], current_term_start=g['current_term_start'], qid=w[0]['qid'] if len(w) == 1 and same(w[0]['name'], g['name']) else '',
             term_years=last['term_years'], max_terms=last['max_terms'], max_terms_kind=last['max_terms_kind'], rules_from_nga_election_year=last['year'],
             roster_term_ends=ros[NAME[st]]['term_ends'] if same(ros[NAME[st]]['governor'], g['name']) else '', roster_previous_terms=ros[NAME[st]]['previous_terms'] if same(ros[NAME[st]]['governor'], g['name']) else '', roster_max_consecutive_terms=ros[NAME[st]]['max_consecutive_terms'], roster_notes=ros[NAME[st]]['note_text'],
             election_2026=int(bool(e26)), incumbent_2026_term_limited=e26['incumbent_term_limited'] if e26 else '', incumbent_2026_on_ballot=e26['incumbent_on_ballot'] if e26 else '',
             winner_2026=e26['winner'] if e26 else '', winner_2026_party=e26['winner_party'] if e26 else '', winner_2026_is_incumbent=e26['winner_is_incumbent'] if e26 else '',
             already_inaugurated=int(bool(e26) and same(e26['winner'], g['name']) and g['current_term_start'] > '2026-11-03') if e26 else '',
             governor_elect=e26['winner'] if e26 and not same(e26['winner'], g['name']) else '', governor_elect_party=e26['winner_party'] if e26 and not same(e26['winner'], g['name']) else '',
             governor_elect_start_wikidata=fut[0]['start'] if fut else '', governor_elect_qid=fut[0]['qid'] if fut else '', governor_elect_wd_name=fut[0]['name'] if fut else '',
             previous_inaugurations_nga=' '.join(prev_inaug), next_regular_election=str(int(last['year']) + int(last['term_years'] or 4)) if last['year'] != '2026' else str(2026 + int(last['term_years'] or 4)), nga_url=g['url'])
    out.append(o)
with open(os.path.join(stage, 'governors_2026-12-30.csv'), 'w', newline='', encoding='utf-8') as fh:
    cw = csv.DictWriter(fh, fieldnames=list(out[0].keys()), lineterminator='\n'); cw.writeheader(); cw.writerows(out)
S = [r for r in out if r['st'] not in ('AS', 'GU', 'MP', 'PR', 'VI')]
print('rows', len(out), '| 50 states now:', dict(collections.Counter(r['party'] for r in S)), '| territories now:', {r['st']: r['party'] for r in out if r not in S})
print('qid matched', sum(1 for r in out if r['qid']), '| governors-elect', sum(1 for r in out if r['governor_elect']), 'with WD start date', sum(1 for r in out if r['governor_elect'] and r['governor_elect_start_wikidata']), '| WD/NGA elect name mismatch:', [(r['st'], r['governor_elect'], r['governor_elect_wd_name']) for r in out if r['governor_elect_wd_name'] and not same(r['governor_elect'] or r['governor'], r['governor_elect_wd_name'])])
after = collections.Counter((r['governor_elect_party'] or r['party']) for r in S); print('50 states after the January 2027 inaugurations (NGA winners applied):', dict(after))
print('elect without WD date:', [(r['st'], r['governor_elect']) for r in out if r['governor_elect'] and not r['governor_elect_start_wikidata']])
print('roster/election-map max-terms disagreement:', [(r['st'], r['roster_max_consecutive_terms'], r['max_terms'] or 'none') for r in out if (r['roster_max_consecutive_terms'] or 'none') != (r['max_terms'].rstrip('*') or 'none')])
print('roster term_ends not after 2026-12 (stale roster row or term ending now):', [(r['st'], r['roster_term_ends']) for r in out if r['roster_term_ends'] and r['roster_term_ends'] <= '2026-12'])
print('max_terms kinds:', dict(collections.Counter(r['max_terms_kind'] for r in out)), '| term years:', dict(collections.Counter(r['term_years'] for r in out)))
for r in out: print(' ', r['st'], r['governor'], r['party'], r['current_term_start'], '| max', r['max_terms'] or '-', r['max_terms_kind'], '| elect:', r['governor_elect'], r['governor_elect_party'], r['governor_elect_start_wikidata'])
