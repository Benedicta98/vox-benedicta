#!/usr/bin/env python3
# U.S. House and Senate general elections 1976-2024 -> one tidy row per race.
# usage: python3 -I stage_congress.py <stage dir> <medsl house csv> <medsl senate csv> <fec candidates csv> <sitting members csv> <clerk csv> [<clerk csv> ...]
# Source priority per year: MEDSL (compiled from Clerk statistics) for every year it contains; FEC "Federal Elections" for
# years missing there; Clerk statistics PDF for years in neither. Writes house_races_1976_2024.csv, senate_races_1976_2024.csv.
import sys, csv, re, collections, unicodedata
stage, medsl_h, medsl_s, fec, sitting = sys.argv[1:6]; clerks = [a for a in sys.argv[6:] if not a.startswith('--')]
# --medsl-until=YYYY : use MEDSL only up to that year (the 2019 GitHub copy has doubled California 2018 votes); FEC from then on
MEDSL_UNTIL = next((int(a.split('=')[1]) for a in sys.argv[6:] if a.startswith('--medsl-until=')), 9999)
def norm(x): return re.sub(r'[^a-z]', '', unicodedata.normalize('NFKD', x).encode('ascii', 'ignore').decode().lower())
SUF = re.compile(r',?\s+(jr\.?|sr\.?|ii|iii|iv|m\.?d\.?)\s*$', re.I)
def split_name(name, fmt):
    """-> (normalised full-name key, normalised surname-ish tail, first initial)"""
    n = re.sub(r'[#*]+', '', name).strip()
    n = re.sub(r'\s*[\(\["“].*?[\)\]"”]', '', n)
    if fmt == 'FEC' and ',' in n:
        last, rest = n.split(',', 1); rest = SUF.sub('', ' ' + rest).strip(); rest = re.sub(r',.*$', '', rest)
        return norm(rest + last), norm(last), (norm(rest)[:1] or '')
    n = SUF.sub('', n); n = SUF.sub('', n)
    return norm(n), norm(n), (norm(n)[:1] or '')
def pclass(p):
    q = p.lower().strip().replace('*', '')
    if re.search(r'\((democrat|republican)\)', q): return 'D' if '(democrat)' in q else 'R'
    q = re.sub(r'^w\s*\((\w+)\).*$', r'\1', q)
    first = re.split(r'[/+,; ]', q)[0] if q else ''
    if q.startswith('democrat') or first in ('d', 'dem', 'dfl', 'dnl', 'd-npl') or 'democratic-farmer' in q or 'democratic-npl' in q: return 'D'
    if q.startswith('republican') or first in ('r', 'rep', 'gop') or q == 'independent-republican': return 'R'
    return 'O'
C = collections.defaultdict(dict)   # (office, year, state, district, special) -> {namekey: candidate}
SRC = {}
def add(office, year, st, dist, special, name, fmt, party, votes, runoff=None, inc=None, win=None, src=''):
    key = (office, year, st, dist, special)
    nk, tail, fi = split_name(name, fmt)
    c = C[key].setdefault(nk, {'name': re.sub(r'\s+', ' ', name).strip(), 'tail': tail, 'fi': fi, 'cls': 'O', 'party': party, 'votes': None, 'runoff': None, 'inc': None, 'win': None})
    pc = pclass(party)
    if pc != 'O' and c['cls'] == 'O': c['cls'] = pc; c['party'] = party
    if votes is not None: c['votes'] = (c['votes'] or 0) + votes
    if runoff is not None: c['runoff'] = (c['runoff'] or 0) + runoff
    if inc: c['inc'] = 1
    if win: c['win'] = 1
    SRC[key] = src
# ---- MEDSL
years_medsl = {'H': set(), 'S': set()}
for office, path in (('H', medsl_h), ('S', medsl_s)):
    with open(path, encoding='latin-1') as fh:
        for r in csv.DictReader(fh):
            y = int(r['year'])
            if y > MEDSL_UNTIL: continue
            years_medsl[office].add(y)
            # Texas 1996 (13 districts) and 2006 (5 districts): court-ordered open "special general" elections on general
            # election day ARE the regular elections for those seats; MEDSL codes them special=TRUE with stage 'pri' or ''.
            tx_court = office == 'H' and r['state_po'] == 'TX' and r.get('special') == 'TRUE' and y in (1996, 2006) and not (y == 2006 and r['district'] == '22')
            if r.get('stage', 'gen') not in ('gen', 'GEN') and not tx_court: continue
            nm = r['candidate']
            if nm in ('NA', '') or r.get('writein', 'FALSE') == 'TRUE' and nm.lower() in ('writein', 'write-in', 'other', 'scatter', 'scattering', 'blank vote/scattering'): continue
            if re.fullmatch(r'(?i)(other|scatter\w*|write-?in|blank.*|void.*|over ?vote.*|under ?vote.*|none of .*|no vote.*)', nm): continue
            special = 1 if r.get('special', 'FALSE') == 'TRUE' and not tx_court else 0
            dist = '' if office == 'S' else '%02d' % int(float(r['district']))
            cv = r['candidatevotes']; tv = r['totalvotes']
            v = None if cv in ('NA', '') or (tv not in ('NA', '') and int(float(tv)) <= 1) else int(float(cv))
            if r.get('runoff', 'FALSE') == 'TRUE': add(office, y, r['state_po'], dist, special, nm, 'PLAIN', r.get('party', r.get('party_detailed', '')), None, runoff=v, src='MEDSL')
            else: add(office, y, r['state_po'], dist, special, nm, 'PLAIN', r.get('party', r.get('party_detailed', '')), v, src='MEDSL')
# ---- FEC
years_fec = set()
with open(fec, encoding='utf8') as fh:
    for r in csv.DictReader(fh):
        y = int(r['year']); office = r['office']
        if y in years_medsl[office]: continue
        if r['combined_row'] == '1': continue
        if re.fullmatch(r'(?i)(scatter\w*|write-?ins?|none of .*|blank.*|over ?votes?|under ?votes?|other|all others|total.*)', r['name'].strip()): continue
        gv = int(r['general_votes']) if r['general_votes'] else None; gr = int(r['ge_runoff_votes']) if r['ge_runoff_votes'] else None
        if gv is None and gr is None and r['general_unopposed'] != '1' and r['ge_winner'] != '1': continue   # primary-only candidate
        years_fec.add(y)
        add(office, y, r['state'], r['district'], 1 if r['term'] == 'unexpired' else 0, r['name'], 'FEC', r['party'], gv, runoff=gr, inc=r['incumbent'] == '1', win=r['ge_winner'] == '1', src='FEC')
# ---- Clerk
for path in clerks:
    with open(path, encoding='utf8') as fh:
        for r in csv.DictReader(fh):
            y = int(r['year']); office = r['office']
            if y in years_medsl[office] or y in years_fec or r['kind'] != 'candidate': continue
            add(office, y, r['state'], r['district'], 1 if r['term'] == 'unexpired' else 0, r['name'], 'PLAIN', r['party'], int(r['votes']) if r['votes'] else None, src='Clerk')
# ---- sitting members
SIT = collections.defaultdict(list)
with open(sitting, encoding='utf8') as fh:
    for r in csv.DictReader(fh): SIT[(r['chamber'], int(r['year']), r['state'])].append(r)
def sit_cls(p): return 'D' if p.startswith('Democrat') else 'R' if 'Republican' in p else 'O'
TERR = {'DC', 'PR', 'GU', 'VI', 'AS', 'MP'}
def build(office):
    races = []
    for key in sorted(k for k in C if k[0] == office):
        _, y, st, dist, special = key
        cands = list(C[key].values())
        use_run = any(c['runoff'] is not None for c in cands)
        pool = [c for c in cands if c['runoff'] is not None] if use_run else cands
        known = [c for c in pool if (c['runoff'] if use_run else c['votes']) is not None]
        val = lambda c: (c['runoff'] if use_run else c['votes']) or 0
        flagged = [c for c in cands if c['win']]
        if flagged: winner = max(flagged, key=val)
        elif known: winner = max(known, key=val)
        else: winner = pool[0]
        tot = sum(val(c) for c in known)
        ranked = sorted(known, key=val, reverse=True)
        ru = next((c for c in ranked if c is not winner), None)
        wv = val(winner)
        novote = winner not in known or tot == 0
        d = sum(val(c) for c in known if c['cls'] == 'D'); rp = sum(val(c) for c in known if c['cls'] == 'R')
        major_both = any(c['cls'] == 'D' for c in pool) and any(c['cls'] == 'R' for c in pool)
        # sitting member(s)
        sm = SIT.get((office, y, st), [])
        if office == 'H': seat = [m for m in sm if m['district'] == dist]
        else:
            regular_class = {2: '1', 4: '2', 0: '3'}[y % 6]
            if not special: seat = [m for m in sm if m['senate_class'] == regular_class]
            else:
                oth = [m for m in sm if m['senate_class'] != regular_class] or sm
                seat = sorted(oth, key=lambda m: m['term_start'])[-1:]
        held = sit_cls(seat[-1]['party']) if seat else ''
        inc = None
        for c in cands:
            for m in (seat + [m for m in sm if m not in seat]):
                ml = norm(m['last'])
                if ml and c['tail'].endswith(ml) and (m in seat or c['fi'] == norm(m['first'])[:1]):
                    if office == 'H' and m not in seat and any(norm(x['last']) == ml for x in seat): continue
                    c['sit'] = m; inc = inc or c; break
        if winner['cls'] == 'O' and winner.get('sit') is not None and sit_cls(winner['sit']['party']) != 'O' and not winner['party'].strip().lower() in ('independent', 'ind', 'i'):
            winner['cls'] = sit_cls(winner['sit']['party'])   # party label missing in the source row (MEDSL 'NA'): use the sitting member's party
        fec_inc = [c for c in cands if c['inc']]
        inc_final = (fec_inc[0] if fec_inc else None) if SRC[key] == 'FEC' else inc
        races.append({'year': y, 'state': st, 'district': dist, 'special': special, 'winner': winner['name'], 'winner_party': winner['cls'], 'winner_party_raw': winner['party'],
                      'dem_votes': d if not novote else '', 'rep_votes': rp if not novote else '', 'other_votes': tot - d - rp if not novote else '', 'total_votes': tot if not novote else '',
                      'winner_pct': round(100 * wv / tot, 2) if not novote else '', 'margin_pct': (round(100 * (wv - (val(ru) if ru else 0)) / tot, 2) if not novote else ''),
                      'runner_up_party': ru['cls'] if ru else '', 'n_candidates': len(pool), 'major_contested': 1 if major_both else 0, 'no_vote_reported': 1 if novote else 0,
                      'decided_by_runoff': 1 if use_run else 0, 'seat_held_by': held, 'flip': (1 if held and winner['cls'] != held else 0) if held else '',
                      'inc_running': 1 if inc_final else 0, 'inc_name': inc_final['name'] if inc_final else '', 'inc_party': inc_final['cls'] if inc_final else '',
                      'inc_won': (1 if inc_final is winner else 0) if inc_final else '', 'inc_derived': 1 if inc else 0, 'inc_fec': (1 if fec_inc else 0) if SRC[key] == 'FEC' else '',
                      'territory': 1 if st in TERR else 0, 'source': SRC[key]})
    return races
for office, fn in (('H', 'house_races_1976_2024.csv'), ('S', 'senate_races_1976_2024.csv')):
    races = build(office)
    with open(stage + '/' + fn, 'w', newline='', encoding='utf8') as fh:
        w = csv.DictWriter(fh, list(races[0].keys())); w.writeheader(); w.writerows(races)
    print(fn, len(races))
    by = collections.defaultdict(lambda: collections.Counter())
    for r in races:
        if r['special'] or r['territory']: continue
        b = by[r['year']]; b['n'] += 1; b[r['winner_party']] += 1; b['src_' + r['source']] += 1; b['inc'] += r['inc_running']; b['incwon'] += (r['inc_won'] or 0); b['flip'] += (r['flip'] or 0); b['novote'] += r['no_vote_reported']
    for y in sorted(by):
        b = by[y]; print(' ', y, 'races', b['n'], 'D', b['D'], 'R', b['R'], 'O', b['O'], 'inc running', b['inc'], 'won', b['incwon'], 'flips', b['flip'], 'no-vote', b['novote'], [k for k in b if k.startswith('src_')])
