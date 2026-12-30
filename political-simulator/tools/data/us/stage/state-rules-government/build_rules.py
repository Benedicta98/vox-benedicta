#!/usr/bin/env python3
"""Merge the staged sources into one rule table per jurisdiction with a proof level and source ids per cell.
usage: python3 -I build_rules.py <stage_dir of this family> <census-geo stage dir> <out_dir>
Proof levels: opened = value read by this tool chain from a primary/official document held in the cache;
confirmed = stated by a secondary compilation (Wikipedia revision, Open States metadata) or by a web-search result page;
unverified = background knowledge of the model only (must be checked before it is shown to the player as documented)."""
import sys, os, json, csv, re, collections
stage, geo, outdir = sys.argv[1:4]
ORDER = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC AS GU MP PR VI'.split()
NAME = dict(zip(ORDER, ['Alabama','Alaska','Arizona','Arkansas','California','Colorado','Connecticut','Delaware','Florida','Georgia','Hawaii','Idaho','Illinois','Indiana','Iowa','Kansas','Kentucky','Louisiana','Maine','Maryland','Massachusetts','Michigan','Minnesota','Mississippi','Missouri','Montana','Nebraska','Nevada','New Hampshire','New Jersey','New Mexico','New York','North Carolina','North Dakota','Ohio','Oklahoma','Oregon','Pennsylvania','Rhode Island','South Carolina','South Dakota','Tennessee','Texas','Utah','Vermont','Virginia','Washington','West Virginia','Wisconsin','Wyoming','District of Columbia','American Samoa','Guam','Northern Mariana Islands','Puerto Rico','U.S. Virgin Islands']))
USPS = {v: k for k, v in NAME.items()}
SRC = collections.OrderedDict([
 ('bos21', {'title': 'The Book of the States 2021 (vol. 53)', 'publisher': 'The Council of State Governments (PDF hosted by the National Governors Association)', 'url': 'https://www.nga.org/wp-content/uploads/2022/10/CSG-book-of-the-states-2021.pdf', 'date': 'tables dated Jan-Aug 2021', 'kind': 'official association of the states; primary compilation'}),
 ('nga26', {'title': 'Governors Roster (PDF) and Gubernatorial Elections page', 'publisher': 'National Governors Association', 'url': 'https://www.nga.org/governors/elections/ ; roster PDF cached by the state-officials family', 'date': 'fetched 2026-12-30', 'kind': 'official association of governors'}),
 ('stc25', {'title': 'Annual Survey of State Government Tax Collections, FY2025', 'publisher': 'U.S. Census Bureau', 'url': 'https://www2.census.gov/programs-surveys/stc/ (cached by the census-governments family)', 'date': 'fiscal year 2025', 'kind': 'official'}),
 ('asfin', {'title': 'Annual Survey of State Government Finances, technical documentation 2024', 'publisher': 'U.S. Census Bureau', 'url': 'statetechdoc2024.pdf on www2.census.gov (cached by the census-governments family)', 'date': '2024', 'kind': 'official'}),
 ('tiger26', {'title': 'TIGER/Gazetteer 2026 state legislative districts (district counts)', 'publisher': 'U.S. Census Bureau', 'url': 'stage/census-geo/sldu.csv, sldl.csv', 'date': '2026 vintage, 2024 legislative session year', 'kind': 'official'}),
 ('osmeta', {'title': 'Open States metadata (openstates-core, openstates/metadata/data/*.py)', 'publisher': 'Open States / Plural Policy (MIT licence)', 'url': 'https://raw.githubusercontent.com/openstates/openstates-core/ (cached by the state-officials family)', 'date': 'fetched 2026-12-30', 'kind': 'secondary compilation'}),
 ('wpcmp', {'title': 'Wikipedia: Comparison of U.S. state and territory governments', 'publisher': 'English Wikipedia (CC BY-SA 4.0)', 'url': 'https://en.wikipedia.org/w/index.php?oldid=1388590579', 'date': 'revision fetched 2026-12-30', 'kind': 'secondary compilation'}),
 ('wptl', {'title': 'Wikipedia: Term limits in the United States', 'publisher': 'English Wikipedia (CC BY-SA 4.0)', 'url': 'https://en.wikipedia.org/w/index.php?oldid=1393114582', 'date': 'revision fetched 2026-12-30 (cache of the state-rules-elections family)', 'kind': 'secondary compilation'}),
 ('ws', {'title': 'Web search result pages (KFF, CBPP, Tax Foundation, Ballotpedia, NBER, state sites) - see raw/state-rules-government/search/searches.md', 'publisher': 'various', 'url': 'see search log', 'date': '2026-12-30', 'kind': 'search-confirmed'}),
 ('bg', {'title': 'Model background knowledge - NOT documented', 'publisher': '-', 'url': '-', 'date': '-', 'kind': 'unverified'}),
])
bos = json.load(open(os.path.join(stage, 'bos2021', 'bos2021_state_rules.json'), encoding='utf8'))
B = bos['states']; SEL = bos['selection_methods_4_10']
FN = json.load(open(os.path.join(stage, 'bos2021', 'bos2021_footnotes.json'), encoding='utf8'))
def rd(path):
    with open(path, encoding='utf8') as f: return list(csv.DictReader(f))
def wp(n):
    with open(os.path.join(stage, 'wikipedia', 'Comparison_of_U.S._state_and_territory_governments__t%02d.csv' % n), encoding='utf8') as f:
        return [r for r in csv.reader(f)][1:]
OS = collections.defaultdict(dict)
for r in rd(os.path.join(stage, 'openstates_chambers.csv')): OS[r['usps']][r['chamber']] = r
NGA = {r['usps']: r for r in rd(os.path.join(stage, 'nga_governor_rules.csv'))}
STC = {r['usps']: r for r in rd(os.path.join(stage, 'census_stc_fy2025_tax_presence.csv'))}
TG = {'upper': collections.Counter(), 'lower': collections.Counter()}
for ch, fn in (('upper', 'sldu.csv'), ('lower', 'sldl.csv')):
    for r in rd(os.path.join(geo, fn)):
        if not re.search(r'not defined|ZZZ', r['name'] + r['code']): TG[ch][r['usps']] += 1
W1 = {}; W3 = {}; W4 = {}
for r in wp(1)[2:]:
    st = next((USPS[n] for n in sorted(USPS, key=len, reverse=True) if n in r[0] or n.split()[-1] in r[0] and n in r[5]), None)
    if r[0].startswith('General Court of Massachusetts'): st = 'MA'
    if st: W1[st] = r
for r in wp(3)[1:]:
    if r[0] in USPS: W3[USPS[r[0]]] = r
for r in wp(4)[1:]:
    if r[0] in USPS: W4[USPS[r[0]]] = r
OUT = {st: collections.OrderedDict() for st in ORDER}
def put(st, key, v, p, s, asof=None, note=None, alt=None):
    if v is None or v == '': return
    c = {'v': v, 'p': p, 's': s if isinstance(s, list) else [s]}
    if asof: c['asof'] = asof
    if note: c['note'] = note
    if alt: c['alt'] = alt
    OUT[st][key] = c
def num(x):
    m = re.match(r'^\s*(\d+)', str(x or '')); return int(m.group(1)) if m else None
def fnote(tid, v):
    """expand '(a)' markers of a BOS cell with the footnote text"""
    out = []
    for k in re.findall(r'\(([a-z]{1,3})\)', v or ''):
        t = FN.get(tid, {}).get(k)
        if t: out.append('(%s) %s' % (k, t[:400]))
    return ' '.join(out) or None
def strip(v): return re.sub(r'\s*\([a-z]{1,3}\)', '', v or '').strip()
LIMIT = {'2-4': 'two consecutive terms, re-eligible after four years', '2A': 'two terms, absolute (lifetime)', '2-A': 'two terms, absolute (lifetime)', '2-12': 'two terms; eight years out of any twelve', '2-16': 'two terms; eight years out of any sixteen', '1-4': 'one term, re-eligible after four years (no consecutive terms)', '…': 'none'}
SELCODE = {'PE': 'partisan election', 'NP': 'non-partisan election', 'GU': 'gubernatorial appointment', 'GN': 'gubernatorial appointment from judicial nominating commission', 'GL': 'gubernatorial appointment with consent of the legislature', 'GNL': 'gubernatorial appointment from nominating commission with consent of the legislature', 'GE': 'gubernatorial appointment with approval of elected executive council', 'GNE': 'gubernatorial appointment from nominating commission with approval of elected executive council', 'LA': 'legislative appointment (election by the legislature)', 'RE': 'retention election', 'JN': 'judicial nominating commission appoints', 'CS': 'court selection', 'SC': 'court of last resort appoints'}
def sel(v):
    parts = [SELCODE.get(strip(x), strip(x)) for x in (v or '').split(' + ')]
    return ' + '.join(dict.fromkeys(parts))
for st in ORDER:
    b = B.get(st, {}); kind = 'state' if st in ORDER[:50] else ('federal district' if st == 'DC' else 'territory')
    put(st, 'name', NAME[st], 'opened', 'bos21'); put(st, 'kind', kind, 'opened', 'bos21')
    w1 = W1.get(st); w3 = W3.get(st); w4 = W4.get(st); o = OS.get(st, {})
    # ---------------- legislature ----------------
    full = (o.get('upper') or o.get('legislature') or {}).get('legislature_name') or (w1[0] if w1 else None)
    put(st, 'leg.name', full or b.get('leg_name'), 'confirmed' if full else 'opened', (['osmeta'] if o else []) + (['wpcmp'] if w1 else []) or ['bos21'], note='BOS 3.1 generic name: ' + b.get('leg_name', '-'))
    uni = b.get('unicameral') == 'Yes'
    put(st, 'leg.unicameral', 'yes' if uni else 'no', 'opened', 'bos21', '2021')
    if b.get('nonpartisan_legislature'): put(st, 'leg.nonpartisan', 'yes', 'opened', 'bos21', '2021', note=fnote('3.3', b.get('upper_seats', '')))
    for ch, bn, wi in (('upper', 'upper', (5, 6, 7, 8)), ('lower', 'lower', (1, 2, 3, 4))):
        if uni and ch == 'lower': continue
        seats = num(b.get(bn + '_seats')); term = strip(b.get(bn + '_term', ''))
        nm = b.get(bn + '_name')
        if nm and not nm.startswith('('): put(st, 'leg.%s.name' % ch, nm, 'opened', 'bos21', '2021')
        elif uni: put(st, 'leg.upper.name', b.get('leg_name') if st != 'DC' else 'Council of the District of Columbia', 'opened', 'bos21', '2021', note='unicameral; members titled ' + ((o.get('legislature') or {}).get('member_title') or '?') + ' (Open States)')
        alt = []; src = ['bos21']; val = seats; asof = '2021'; note = fnote('3.3', b.get(bn + '_seats', ''))
        ws = num(w1[wi[1]]) if w1 and w1[wi[1]] not in ('—N/a',) else None
        osr = o.get(ch) or (o.get('legislature') if uni else None)
        oss = num(osr['seats_in_districts']) if osr else None
        tg = TG[ch].get(st)
        for label, x in (('wpcmp', ws), ('osmeta', oss)):
            if x is not None and x != seats: alt.append({'v': x, 's': label})
            elif x is not None: src.append(label)
        if seats is not None and alt and all(a['v'] == alt[0]['v'] for a in alt) and len(alt) == 2:
            # both later compilations agree on a different number -> the 2021 figure is superseded
            note = ((note + ' ') if note else '') + 'BOS 2021 value was %s; superseded by the value that Wikipedia and Open States both give' % seats
            val = alt[0]['v']; src = ['wpcmp', 'osmeta']; alt = [{'v': seats, 's': 'bos21'}]; asof = '2026'; proof = 'confirmed'
        else: proof = 'opened'
        put(st, 'leg.%s.seats' % ch, val, proof, src, asof, note, alt or None)
        if tg: put(st, 'leg.%s.districts' % ch, tg, 'opened', 'tiger26', '2026', note=('multi-member or at-large seats: %d seats in %d districts' % (val, tg)) if val and tg != val else None)
        wt = w1[wi[2]] if w1 else None
        put(st, 'leg.%s.term_years' % ch, term, 'opened', ['bos21'] + (['wpcmp'] if wt and wt.split()[0] == term.split('/')[0] else []), '2021', fnote('3.3', b.get(bn + '_term', '')), [{'v': wt, 's': 'wpcmp'}] if wt and wt not in ('—N/a',) and wt.split()[0] != term else None)
        if w1 and w1[wi[3]] not in ('—N/a', ''):
            put(st, 'leg.%s.term_limit' % ch, w1[wi[3]].lower() if w1[wi[3]] == 'None' else w1[wi[3]], 'confirmed', ['wpcmp', 'wptl'], '2026')
        if osr and osr['max_magnitude'] not in ('', '1'):
            put(st, 'leg.%s.multi_member' % ch, osr['districts_x_magnitude'], 'confirmed', 'osmeta', '2026', note='districts x seats per district')
    # staggering and election years, derived from BOS 6.2 (members to be elected 2021-2025)
    for ch in ('upper', 'lower'):
        if uni and ch == 'lower': continue
        S = num(OUT[st].get('leg.%s.seats' % ch, {}).get('v')) or 0
        y = {yy: num(b.get('%s_elected_%s' % (ch, yy))) for yy in ('2021', '2022', '2023', '2024', '2025')}
        raw = ' '.join('%s:%s' % (yy, b.get('%s_elected_%s' % (ch, yy), '?')) for yy in y)
        if not any(y.values()): continue
        odd = any(y[k] for k in ('2021', '2023', '2025')); S0 = num(b.get(ch + '_seats')) or S
        if odd: pat = 'odd-year elections (' + ', '.join(k for k in y if y[k]) + ')'
        elif y['2022'] and y['2024'] and y['2022'] >= S0 * 0.9 and y['2024'] >= S0 * 0.9: pat = 'all seats every two years (even years)'
        elif y['2022'] and y['2024']: pat = 'staggered: about half of the seats every two years (even years)'
        elif y['2022']: pat = 'all seats together in midterm years (2022, 2026, ...)'
        else: pat = 'all seats together in presidential years (2024, 2028, ...)'
        note = 'derived from BOS 2021 Table 6.2 row: ' + raw
        if st in ('NJ', 'MN', 'IL') and ch == 'upper': note += ' | CAUTION: this senate uses a 2-4-4 year cycle tied to redistricting (BOS 3.3 footnote); the Table 6.2 row does not show it reliably'
        put(st, 'leg.%s.election_pattern' % ch, pat, 'opened', 'bos21', '2021', note)
    sf = strip(b.get('session_frequency', ''))
    put(st, 'leg.session', 'biennial (regular session in odd-numbered years only)' if sf.startswith('Biennial') else {'Annual': 'annual', 'Biennium': 'annual meetings within a two-year legislature (biennium)'}.get(sf, 'see note ' + b.get('session_frequency', '')), 'opened', 'bos21', '2021', fnote('3.2', b.get('session_frequency', '')))
    put(st, 'leg.session_length_limit', b.get('session_length_limit'), 'opened', 'bos21', '2021', 'L = legislative days, C = calendar days. ' + (fnote('3.2', b.get('session_length_limit', '')) or ''))
    v44 = b.get('veto_override_44')
    def frac(x):
        x = (x or '').lower().replace('two-thirds', '2/3').replace('three-fifths', '3/5').replace('three-fourths', '3/4')
        m = re.search(r'\d/\d|majority', x); return m.group(0) if m else x
    put(st, 'leg.veto_override', b.get('veto_override'), 'opened', 'bos21', '2021', fnote('3.16', b.get('veto_override', '')), [{'v': v44, 's': 'bos21 Table 4.4'}] if v44 and v44 != 'No' and frac(v44) != frac(b.get('veto_override')) else None)
    put(st, 'leg.budget_vote', b.get('budget_votes_required'), 'opened', 'bos21', '2021', 'NASBO, Budget Processes in the States 2021 (BOS Table 7.14). ' + (fnote('7.14', b.get('budget_votes_required', '')) or ''))
    # ---------------- governor ----------------
    if st == 'DC':
        put(st, 'gov.title', 'Mayor', 'opened', 'bos21', '2021', 'BOS Table 4.9 footnote (p)')
        put(st, 'gov.term_limit', 'none', 'opened', 'bos21', '2021', 'BOS Table 4.9: N = no provision')
    n = NGA.get(st, {})
    if b.get('gov_term'):
        put(st, 'gov.term_years', b['gov_term'], 'opened', ['bos21'] + (['nga26'] if n.get('elections_term_length', '').startswith(b['gov_term']) else []), '2026' if n.get('elections_term_length') else '2021')
        code = strip(b.get('gov_term_limit', '')); alt = []
        rmax = n.get('roster_max_consecutive_terms', '')
        nga_txt = ('none' if rmax == '—' else (rmax + ' ' + n.get('roster_max_note', '')).strip()) if rmax else None
        if nga_txt: alt.append({'v': 'NGA roster 2026, maximum consecutive terms: ' + nga_txt, 's': 'nga26'})
        if n.get('elections_max_terms'): alt.append({'v': 'NGA elections page: maximum %s terms: %s' % (n.get('elections_max_kind'), n['elections_max_terms']), 's': 'nga26'})
        if w3: alt.append({'v': w3[2], 's': 'wpcmp'})
        val = LIMIT.get(code, code); proof = 'opened'; src = ['bos21']; asof = '2021'; note = 'BOS code ' + code
        if code == '…' and rmax and rmax != '—':  # a limit introduced after 2021 (North Dakota)
            val = nga_txt; src = ['nga26']; asof = '2026'; note = 'BOS 2021 showed no limit; the NGA roster now shows a limit'
        def cls(x):
            x = (x or '').lower()
            if re.search(r'\bnone\b|no lifetime limit on the number', x) and 'consecutive' not in x: return '0'
            if 'cannot' in x or 'one term' in x or 'successive' in x: return '1'
            return '2' if re.search(r'two|\b2\b|eight', x) else '?'
        me = cls(val)
        real = [a for a in alt if cls(a['v'].split(':', 1)[-1]) not in (me, '?')]
        if code in ('2A', '2-A') and n.get('elections_max_kind') == 'consecutive': real.append({'v': 'NGA elections page calls the limit "consecutive", BOS says absolute', 's': 'nga26'})
        if code == '2-4' and (n.get('elections_max_kind') == 'lifetime' or '(a)' in rmax): real.append({'v': 'NGA calls the limit lifetime/absolute, BOS says consecutive', 's': 'nga26'})
        note += '; cross-checks: ' + ' | '.join(a['v'] for a in alt)
        put(st, 'gov.term_limit', val, proof, src + (['nga26'] if not real and nga_txt and 'nga26' not in src else []), asof, note, real or None)
        yrs = [yy for yy in ('2021', '2022', '2023', '2024', '2025') if re.match(r'^G\b', b.get('exec_elected_' + yy, ''))]
        cyc = {('2022',): 'midterm years (2022, 2026, 2030, ...)', ('2024',): 'presidential years (2024, 2028, ...)', ('2023',): 'odd years before the presidential election (2023, 2027, ...)', ('2021', '2025'): 'odd years after the presidential election (2021, 2025, 2029, ...)', ('2022', '2024'): 'every two years (even years)'}.get(tuple(yrs))
        put(st, 'gov.election_cycle', cyc, 'opened', ['bos21'] + (['nga26'] if n.get('roster_term_ends') else []), '2021', 'derived from BOS Table 6.1 (governor on the ballot in: %s); NGA roster 2026: present term ends %s' % (', '.join(yrs), n.get('roster_term_ends', '?')))
        put(st, 'gov.lg_exists', b.get('lg_exists', '').lower(), 'opened', 'bos21', '2021')
        j = b.get('gov_lg_joint_election', '')
        put(st, 'gov.lg_election', {'Yes': 'joint ticket with the governor in the general election', 'No': 'elected separately', '(b)': 'no lieutenant governor'}.get(j, j), 'opened', 'bos21', '2021', 'BOS 4.1 footnote (a): ' + FN['4.1'].get('a', '')[:300] if j == 'Yes' else None, [{'v': w3[4], 's': 'wpcmp'}] if w3 and w3[4] and {'Yes': 'Same', 'No': 'Sepa'}.get(j, '?') != w3[4][:4] else None)
        succ = b.get('gov_successor', '')
        put(st, 'gov.successor', {'LG': 'Lieutenant Governor', 'SS': 'Secretary of State', 'PS': 'President of the Senate', 'SpS': 'Speaker of the Senate (titled Lieutenant Governor)'}.get(strip(succ), succ), 'opened', ['bos21'] + (['wpcmp'] if w3 and w3[3][:9] == {'LG': 'Lieutenan', 'SS': 'Secretary', 'PS': 'President'}.get(strip(succ), '?') else []), '2021', fnote('4.1', succ), [{'v': w3[3], 's': 'wpcmp'}] if w3 and w3[3][:9] != {'LG': 'Lieutenan', 'SS': 'Secretary', 'PS': 'President', 'SpS': 'Lieutenan'}.get(strip(succ), '?') else None)
        put(st, 'gov.veto.item_amounts', b.get('item_veto_amounts', '').lower() or None, 'opened', 'bos21', '2021', fnote('3.16', b.get('item_veto_amounts', '')), None)
        put(st, 'gov.veto.item_language', b.get('item_veto_language', '').lower() or None, 'opened', 'bos21', '2021', fnote('3.16', b.get('item_veto_language', '')))
        anyv = b.get('item_veto_any_44', '')[:3].strip().lower(); nov = b.get('no_item_veto_44', '')[:3].strip().lower()
        a316 = 'yes' if (b.get('item_veto_amounts', '').startswith('Yes') or b.get('item_veto_language', '').startswith('Yes')) else 'no'
        iv = 'no' if nov == 'yes' else ('yes' if (anyv == 'yes' or b.get('item_veto_amounts_44', '').startswith('Yes')) else a316)
        put(st, 'gov.veto.item_veto', iv, 'opened', 'bos21', '2021', 'BOS Table 4.4 (has line-item veto / has no item veto), cross-checked with Table 3.16', [{'v': a316, 's': 'bos21 Table 3.16'}] if a316 != iv else None)
        put(st, 'gov.veto.days', b.get('veto_days'), 'opened', 'bos21', '2021', 'during session / after session; A = days after adjournment, P = days after presentation; a third value = bill dies unless signed (pocket veto)')
        put(st, 'gov.budget_power', 'full responsibility' if b.get('budget_gov_full', '').startswith('Yes') else ('shared' if b.get('budget_gov_shared', '').startswith('Yes') else None), 'opened', 'bos21', '2021')
    # ---------------- other elected executives ----------------
    if st in SEL:
        el = [f for f, v in SEL[st].items() if re.match(r'^(CE|SE)\b', v) and f != 'Governor']
        put(st, 'exec.elected', '; '.join(el) if el else 'none', 'opened', 'bos21', '2021', 'BOS Table 4.10: functions whose head is CE/SE = elected by the public (constitutional/statutory). Elected boards and commissions (e.g. public service commissions, boards of education) are not in this list.')
        for key, fun in (('ag', 'Attorney general'), ('sos', 'Secretary of state'), ('treasurer', 'Treasurer'), ('auditor', 'Auditor'), ('comptroller', 'Comptroller'), ('education', 'Education'), ('agriculture', 'Agriculture'), ('insurance', 'Insurance'), ('labor', 'Labor'), ('utility', 'Public utility regulation')):
            code = SEL[st].get(fun, '')
            wv = w3[{'sos': 5, 'ag': 6, 'treasurer': 7}[key]] if w3 and key in ('sos', 'ag', 'treasurer') else None
            if code == '?': continue
            v = 'elected' if re.match(r'^(CE|SE)\b', code) else ('elected by legislature' if re.match(r'^(CL|L)\b', code) else 'not elected (' + code + ')')
            alt = [{'v': wv, 's': 'wpcmp'}] if wv and (wv == 'Elected') != (v == 'elected') else None
            put(st, 'exec.' + key, v, 'opened', ['bos21'] + (['wpcmp'] if wv and not alt else []), '2021', 'BOS 4.10 code ' + code + ('; BOS 4.9 term limit code: ' + b.get('tl49_' + {'ag': 'attorney_general', 'sos': 'secretary_of_state'}.get(key, key), '-') if key != 'utility' else ''), alt)
    # ---------------- judiciary ----------------
    if b.get('colr_name'):
        wn = w4[1] if w4 else None
        put(st, 'court.name', wn or b['colr_name'], 'confirmed' if wn else 'opened', ['wpcmp'] if wn else ['bos21'], '2026' if wn else '2021', 'BOS 2021 (Table 5.1): ' + b['colr_name'])
        alt = [{'v': w4[2], 's': 'wpcmp'}] if w4 and str(num(w4[2])) != b['colr_judges'].split(' + ')[0] else None
        put(st, 'court.seats', b['colr_judges'], 'opened', ['bos21'] + (['wpcmp'] if w4 and not alt else []), '2021', None, alt)
        alt = [{'v': w4[3], 's': 'wpcmp'}] if w4 and str(num(w4[3])) != b['colr_term'].split(' + ')[0].split('/')[0] else None
        put(st, 'court.term_years', b['colr_term'], 'opened', ['bos21'] + (['wpcmp'] if w4 and not alt else []), '2021', fnote('5.1', b['colr_term']), alt)
        put(st, 'court.selection', sel(b.get('colr_sel_full_term')), 'opened', 'bos21', '2021', 'NCSC via BOS Table 5.6, code ' + b.get('colr_sel_full_term', '?') + '. ' + (fnote('5.6', b.get('colr_sel_full_term', '')) or ''))
        if w4: put(st, 'court.selection_label_wp', w4[4], 'confirmed', 'wpcmp', '2026', 'Wikipedia label; "Missouri Plan" = commission nomination + gubernatorial appointment + retention election')
        put(st, 'court.vacancy', sel(b.get('colr_sel_unexpired')), 'opened', 'bos21', '2021', 'code ' + b.get('colr_sel_unexpired', '?') + '. ' + (fnote('5.6', b.get('colr_sel_unexpired', '')) or ''))
        put(st, 'court.retention', sel(b.get('colr_retention')), 'opened', 'bos21', '2021', 'code ' + b.get('colr_retention', '?') + '. ' + (fnote('5.6', b.get('colr_retention', '')) or ''))
        put(st, 'court.basis', b.get('colr_geo_basis'), 'opened', 'bos21', '2021', 'SW = statewide, DS = district. ' + (fnote('5.6', b.get('colr_geo_basis', '')) or ''))
        put(st, 'court.chief_justice', b.get('colr_cj_selection'), 'opened', 'bos21', '2021')
        if w4: put(st, 'court.retirement_age', w4[5] or 'none listed', 'confirmed' if w4[5] else 'unverified', 'wpcmp', '2026', 'Wikipedia table only; an empty cell there is read as "none listed", which is not proof of absence')
    # ---------------- constitution ----------------
    if b.get('const_n'):
        dates = re.findall(r'\d{4}', b.get('const_adoption_dates', ''))
        put(st, 'const.adopted_year', dates[-1] if dates else None, 'opened', 'bos21', '2021', 'all adoption dates: ' + b.get('const_adoption_dates', '') + '. ' + (fnote('1.3', b.get('const_adoption_dates', '') + b.get('const_n', '')) or ''))
        put(st, 'const.effective', b.get('const_effective'), 'opened', 'bos21', '2021')
        put(st, 'const.count', b.get('const_n'), 'opened', 'bos21', '2021')
        put(st, 'const.amendments_adopted', b.get('const_amend_adopted'), 'opened', 'bos21', '2021', 'as of 1 Jan 2021')
        put(st, 'amend.leg_vote', b.get('amend_leg_vote'), 'opened', 'bos21', '2021', fnote('1.4', b.get('amend_leg_vote', '')))
        put(st, 'amend.two_sessions', b.get('amend_two_sessions'), 'opened', 'bos21', '2021', fnote('1.4', b.get('amend_two_sessions', '')))
        put(st, 'amend.ratification', b.get('amend_ratification'), 'opened', 'bos21', '2021', fnote('1.4', b.get('amend_ratification', '')))
        if b.get('amend_initiative'): put(st, 'amend.initiative', b['amend_initiative'].lower(), 'opened', 'bos21', '2021', ('signatures: ' + b.get('amend_init_signatures', '') + ' | distribution: ' + b.get('amend_init_distribution', '') + ' | vote: ' + b.get('amend_init_vote', '')) if b.get('amend_init_signatures') else None)
        put(st, 'conv.provision', b.get('conv_provision'), 'opened', 'bos21', '2021', fnote('1.6', b.get('conv_provision', '')))
        put(st, 'conv.leg_vote_to_call', b.get('conv_leg_vote'), 'opened', 'bos21', '2021', fnote('1.6', b.get('conv_leg_vote', '')))
        put(st, 'conv.popular_vote_to_call', b.get('conv_popular_vote_to_call'), 'opened', 'bos21', '2021', 'MP = majority voting on the proposal, ME = majority voting in the election. ' + (fnote('1.6', b.get('conv_popular_vote_to_call', '')) or ''))
        put(st, 'conv.periodic_question', b.get('conv_periodic_question'), 'opened', 'bos21', '2021', 'interval; year of the most recent submission. ' + (fnote('1.6', b.get('conv_periodic_question', '')) or ''))
    for k, kk in (('init_statute_direct', 'dd.initiative_statute_direct'), ('init_statute_indirect', 'dd.initiative_statute_indirect'), ('init_const_direct', 'dd.initiative_const_direct'), ('init_const_indirect', 'dd.initiative_const_indirect'), ('ref_statute_citizen', 'dd.referendum_citizen'), ('ref_statute_legislative', 'dd.referendum_legislative'), ('recall_state_officials', 'dd.recall')):
        if b.get(k): put(st, kk, b[k].lower(), 'opened', 'bos21', '2021', fnote('6.9' if k != 'recall_state_officials' else '6.18', b[k]))
    # ---------------- budget and taxes ----------------
    if b.get('fiscal_year_begins'):
        fy = STC.get(st, {}).get('fy_end_mmddyy', '')
        put(st, 'budget.fiscal_year_begins', b['fiscal_year_begins'], 'opened', ['bos21'] + (['stc25', 'asfin'] if fy else []), '2025' if fy else '2021', ('Census STC FY2025 fiscal year end (MMDDYY): ' + fy) if fy else None)
        cyc = 'annual' if b.get('budget_annual', '').startswith('Yes') else ('biennial (first fiscal year of the biennium: %s)' % b.get('budget_biennial_first_fy', '?').lower() if b.get('budget_biennial_first_fy') not in (None, 'No') else None)
        put(st, 'budget.cycle', cyc, 'opened', 'bos21', '2021', 'NASBO via BOS Table 7.14. ' + (fnote('7.14', b.get('budget_biennial_first_fy', '')) or ''))
    t = STC.get(st)
    for key, col, b21 in (('income', 'individual_income', 'income_tax_2021'), ('sales', 'general_sales', 'sales_tax_rate_2021'), ('corporate', 'corporate_income', 'corporate_tax_2021')):
        if t:
            amt = t[col + '_k']; sh = t[col + '_share']
            put(st, 'tax.%s.collected_fy2025' % key, 'yes' if amt not in ('', '0') else 'no', 'opened', 'stc25', '2025', ('$%s thousand, %.1f%% of state taxes' % (amt, float(sh) * 100)) if amt not in ('', '0') else 'Census code X / zero: tax not levied')
        if b.get(b21): put(st, 'tax.%s.rate_2021' % key, b[b21], 'opened', 'bos21', '2021', ('lowest - highest marginal rate, percent. ' if key != 'sales' else 'state rate, percent. ') + (fnote({'income': '7.26', 'sales': '7.23', 'corporate': '7.28'}[key], b[b21]) or ''))
# ---------------- documented later changes and items outside the Book of the States ----------------
def upd(st, key, v, p, s, asof, note): 
    old = OUT[st].get(key)
    alt = ([{'v': old['v'], 's': '+'.join(old['s']) + ' (' + old.get('asof', '') + ')'}] + old.get('alt', [])) if old else None
    put(st, key, v, p, s, asof, note, alt)
upd('AL', 'const.adopted_year', '2022', 'confirmed', 'ws', '2026', 'Constitution of Alabama of 2022 (recompilation), ratified 8 Nov 2022 - the state\'s seventh constitution (Ballotpedia via search)')
upd('AL', 'const.count', '7', 'confirmed', 'ws', '2026', 'see const.adopted_year')
upd('AZ', 'gov.lg_exists', 'yes, from January 2027', 'confirmed', 'ws', '2027', 'Proposition 131 (2022, 55.16% yes) created the office; first elected on a joint ticket on 3 Nov 2026; takes office January 2027 and becomes first in the line of succession (Ballotpedia, Axios via search)')
upd('AZ', 'gov.lg_election', 'joint ticket with the governor (first used in 2026)', 'confirmed', ['ws', 'wpcmp'], '2026', 'Proposition 131 (2022)')
upd('AZ', 'gov.successor', 'Lieutenant Governor (from January 2027; Secretary of State until then)', 'confirmed', ['ws', 'wpcmp'], '2027', 'Proposition 131 (2022)')
upd('MD', 'court.name', 'Supreme Court of Maryland', 'confirmed', ['ws', 'wpcmp'], '2026', 'renamed from Court of Appeals, effective 14 Dec 2022 (Maryland Judiciary release via search); intermediate court renamed Appellate Court of Maryland')
upd('SC', 'gov.lg_election', 'joint ticket with the governor', 'confirmed', 'wpcmp', '2026', 'BOS 2021 Table 4.1 still says "No"; Wikipedia says same ticket (joint ticket first used in 2018 - that year is background knowledge)')
upd('MS', 'gov.lg_election', 'elected separately', 'confirmed', 'wpcmp', '2026', 'BOS 2021 Table 4.1 says joint election; Wikipedia says separate election (Mississippi elects the two offices separately - background knowledge agrees)')
upd('NJ', 'court.seats', '7', 'confirmed', 'wpcmp', '2026', 'BOS 2021 Table 5.1 prints 5; Wikipedia gives 7 (chief justice + six associate justices - background knowledge agrees)')
NB = 'older compilation found by search (NBER working paper by Ash and MacLeod, data before 2016); check against the current state constitution'
for st in 'AR CA DE GA ID KY ME MS MT ND NE NM NV OK RI TN WI WV'.split():
    upd(st, 'court.retirement_age', 'none', 'confirmed', ['ws'] + (['wpcmp'] if st == 'RI' else []), None, NB + '; the Wikipedia table lists no age either')
for st, v in (('AK', '70'), ('LA', '70'), ('MO', '70'), ('NC', '72'), ('UT', '75')):
    upd(st, 'court.retirement_age', v, 'confirmed', 'ws', None, NB + '; the Wikipedia table has an empty cell')
upd('PA', 'court.retirement_age', '75', 'confirmed', 'ws', '2016', 'raised from 70 to 75 by constitutional amendment in 2016 (Ballotpedia via search); the Wikipedia table prints 78')
upd('VA', 'court.retirement_age', '73', 'confirmed', 'ws', '2016', 'statute raised the age from 70 to 73 in 2016 (search); the Wikipedia table prints 70')
OUT['IA']['court.retirement_age']['alt'] = [{'v': '78 (raised from 72 by a 2025 statute, per search result)', 's': 'ws'}]
OUT['IL']['court.retirement_age']['alt'] = [{'v': '75 in the older NBER list; Ballotpedia says the compulsory-retirement statute was struck down in 2009', 's': 'ws'}]
for st in ORDER[:50] + ['DC']:
    non = st in ('AL', 'FL', 'GA', 'KS', 'MS', 'SC', 'TN', 'TX', 'WI', 'WY')
    put(st, 'medicaid.expansion', 'not adopted' if non else 'adopted', 'confirmed', 'ws', '2026', 'KFF tracker (page dated August 2026) via search: 41 states incl. DC adopted, 10 not; Georgia and Wisconsin cover some adults through waivers without adopting the expansion')
for st, v in (('DE', '3/5'), ('MS', '3/5'), ('OR', '3/5'), ('AZ', '2/3'), ('CA', '2/3'), ('NV', '2/3'), ('LA', '2/3')):
    put(st, 'leg.tax_supermajority', v + ' of each house for all tax increases', 'confirmed', 'ws', '2026', 'CBPP "State Supermajority Rules to Raise Revenues" via search (16 states have some rule; only these seven were named in the result)')
for st, v in (('AR', '3/4 (most taxes)'), ('OK', '3/4 (or a vote of the people)'), ('FL', '2/3 (new or increased taxes and fees, since 2018)'), ('KY', '3/5 (revenue bills in odd-year sessions)'), ('MO', '2/3 (increases above a constitutional threshold)'), ('SD', '2/3'), ('MI', '3/4 (state property tax only)'), ('WI', '2/3 (statutory; income, sales, franchise tax rates)')):
    put(st, 'leg.tax_supermajority', v, 'unverified', 'bg', None, 'background knowledge; NCSL/CBPP list not opened')
for st in ('AL', 'IL', 'MA', 'MT', 'NJ', 'SD', 'VA'):
    put(st, 'gov.veto.amendatory', 'yes', 'unverified', 'bg', None, 'background knowledge: governor may return a bill with recommended amendments; not in BOS Table 3.16/4.4')
for st in ORDER[:50]:
    put(st, 'budget.balanced_requirement', 'no' if st == 'VT' else 'yes', 'unverified', ['ws', 'bg'], None, 'search confirms only the count (49 states have a requirement); that the exception is Vermont is background knowledge; strength (constitutional/statutory, may carry a deficit) not documented here')
put('NH', 'tax.income.note_2026', 'interest and dividends tax repealed from tax year 2025: no individual income tax', 'confirmed', 'ws', '2026', 'Tax Foundation 2026 page via search; FY2025 Census collections still show residual receipts')
for st, k, v in (('IN', 'income', '2.95 (flat)'), ('NC', 'income', '3.99 (flat)'), ('MT', 'income', '5.65 (top rate)'), ('NJ', 'corporate', '11.5 (top rate, highest in the US)'), ('NC', 'corporate', '2.0 (lowest; phase-out by 2030)')):
    put(st, 'tax.%s.rate_2026' % k, v, 'confirmed', 'ws', '2026', 'Tax Foundation / CBS News via search; the full 2026 table is on a blocked host')
# DC and territories: status cells (background knowledge unless stated)
ST = {
 'DC': [('status.type', 'federal district; home rule under the District of Columbia Home Rule Act of 1973 (Congress may review and overturn local laws and controls the budget process)', 'unverified'), ('status.congress', 'one non-voting Delegate in the House; no senators', 'unverified'), ('status.president', '3 electors (Twenty-third Amendment, 1961)', 'unverified'), ('gov.term_years', '4', 'unverified'), ('gov.election_cycle', 'midterm years (2022, 2026, ...)', 'unverified')],
 'PR': [('status.type', 'unincorporated territory, Commonwealth (constitution of 1952)', 'unverified'), ('status.congress', 'one non-voting Resident Commissioner, four-year term', 'unverified'), ('status.president', 'no electors (primaries only)', 'unverified')],
 'GU': [('status.type', 'unincorporated organized territory (Organic Act of 1950); no constitution', 'unverified'), ('status.congress', 'one non-voting Delegate', 'unverified'), ('status.president', 'no electors (non-binding straw poll)', 'unverified')],
 'VI': [('status.type', 'unincorporated organized territory (Revised Organic Act of 1954); no constitution', 'unverified'), ('status.congress', 'one non-voting Delegate', 'unverified'), ('status.president', 'no electors', 'unverified')],
 'AS': [('status.type', 'unincorporated, unorganized territory (constitution of 1967; residents are U.S. nationals)', 'unverified'), ('status.congress', 'one non-voting Delegate', 'unverified'), ('status.president', 'no electors', 'unverified')],
 'MP': [('status.type', 'unincorporated territory, Commonwealth in political union with the U.S. (Covenant; constitution effective 1978)', 'unverified'), ('status.congress', 'one non-voting Delegate (since 2009)', 'unverified'), ('status.president', 'no electors', 'unverified')],
}
for st, cells in ST.items():
    for k, v, p in cells:
        if k in OUT[st]: continue
        put(st, k, v, p, 'bg', None, 'background knowledge; the congress and executive-courts-ec families hold the official member lists (clerk.house.gov) and the Electoral College allocation (archives.gov)')
# ---------------- write ----------------
os.makedirs(outdir, exist_ok=True)
json.dump({'meta': {'generated': '2026-12-30', 'game_start': '2026-12-30', 'proof_levels': {'opened': 'read from a primary/official document in the cache', 'confirmed': 'stated by a secondary compilation or a web-search result', 'unverified': 'model background knowledge only'}, 'cell': 'v = value, p = proof level, s = source ids, asof = reference year of the value, note, alt = other values found (conflicts or superseded values)', 'sources': SRC}, 'states': OUT}, open(os.path.join(outdir, 'state_rules.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
with open(os.path.join(outdir, 'state_rules_long.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['usps', 'key', 'value', 'proof', 'sources', 'asof', 'note', 'alt'])
    for st in ORDER:
        for k, c in OUT[st].items(): w.writerow([st, k, c['v'], c['p'], '+'.join(c['s']), c.get('asof', ''), c.get('note', ''), ' || '.join('%s [%s]' % (a['v'], a['s']) for a in c.get('alt', []))])
keys = []
for st in ORDER:
    for k in OUT[st]:
        if k not in keys: keys.append(k)
with open(os.path.join(outdir, 'state_rules_wide.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['usps'] + keys)
    for st in ORDER: w.writerow([st] + [OUT[st].get(k, {}).get('v', '') for k in keys])
with open(os.path.join(outdir, 'state_rules_proof_wide.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['usps'] + keys)
    for st in ORDER: w.writerow([st] + [OUT[st].get(k, {}).get('p', '') for k in keys])
cnt = collections.Counter(c['p'] for st in ORDER for c in OUT[st].values())
with open(os.path.join(outdir, 'unverified_cells.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['usps', 'key', 'value', 'why'])
    for st in ORDER:
        for k, c in OUT[st].items():
            if c['p'] == 'unverified': w.writerow([st, k, c['v'], c.get('note', '')])
    for st in ORDER:  # cells that are simply missing
        for k in keys:
            if k not in OUT[st] and (st in ORDER[:50]) and not re.match(r'^(status|gov\.title|leg\.nonpartisan|leg\..*multi_member|leg\.tax_super|gov\.veto\.amendatory|tax\..*2026|tax\.income\.note|leg\.lower|amend\.initiative)', k):
                w.writerow([st, k, '', 'MISSING: no source parsed'])
conf = [(st, k, c) for st in ORDER for k, c in OUT[st].items() if c.get('alt')]
with open(os.path.join(outdir, 'conflicts.csv'), 'w', newline='', encoding='utf8') as f:
    w = csv.writer(f); w.writerow(['usps', 'key', 'value', 'sources', 'other_values'])
    for st, k, c in conf: w.writerow([st, k, c['v'], '+'.join(c['s']), ' || '.join('%s [%s]' % (a['v'], a['s']) for a in c['alt'])])
print('keys', len(keys), 'cells', sum(len(v) for v in OUT.values()), dict(cnt), 'cells with alt values', len(conf))
print('seats total upper', sum(num(OUT[s]['leg.upper.seats']['v']) for s in ORDER[:50]), 'lower', sum(num(OUT[s].get('leg.lower.seats', {}).get('v')) or 0 for s in ORDER[:50]))
print('districts TIGER upper', sum(TG['upper'][s] for s in ORDER[:50]), 'lower', sum(TG['lower'][s] for s in ORDER[:50]))
for k in keys: print('%-34s %2d' % (k, sum(1 for s in ORDER if k in OUT[s])), end='   ' if keys.index(k) % 3 != 2 else '\n')
