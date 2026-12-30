"""Build the staged state election-rules table (JSON keyed by postal code + long CSV + list of unverified cells).

usage: python3 -I build_state_rules.py <usRoot>
  <usRoot>/raw/state-rules-elections/{wikipedia,crs,fec,websearch}   cached raw sources (read only)
  <usRoot>/stage/state-rules-elections/fec_primary_dates_2012_2026.csv  (made by parse_fec_pdates.py)
  <usRoot>/stage/census-people/apportionment_2020.csv                   (other family; seats -> at-large states)
writes <usRoot>/stage/state-rules-elections/{state_election_rules.json,state_election_rules_long.csv,unverified_cells.csv,build_report.txt}

Cell = {"v": value, "p": proof, "s": [source ids], "n": note, "ch": [dated changes]}
proof: "opened"     the cited document is in the cache and the value was read from it
                    (source kind says whether it is official or a compiled secondary source such as Wikipedia)
       "confirmed"  stated by a web-search summary naming the source (NCSL, Ballotpedia, state office); the page itself not opened
       "unverified" background knowledge or conflicting sources; must be checked before it is shown as fact
"""
import sys, os, re, csv, json, collections, datetime
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from wptables import load, grid
from usstates import STATES, code

ROOT = sys.argv[1]
RAW = os.path.join(ROOT, 'raw', 'state-rules-elections'); WP = os.path.join(RAW, 'wikipedia')
STAGE = os.path.join(ROOT, 'stage', 'state-rules-elections')
NAME = {v: k for k, v in STATES.items()}
ST51 = sorted(NAME)                       # 50 states + DC
TERR = {'AS': 'American Samoa', 'GU': 'Guam', 'MP': 'Northern Mariana Islands', 'PR': 'Puerto Rico', 'VI': 'U.S. Virgin Islands'}
report = []
def log(*a): report.append(' '.join(str(x) for x in a)); print(*a)

SRC = {
 'nara-allocation': {'kind': 'official', 'publisher': 'National Archives (NARA), Office of the Federal Register', 'url': 'https://www.archives.gov/electoral-college/allocation', 'cache': 'raw/executive-courts-ec/archives/ec/allocation.html'},
 'nara-faq': {'kind': 'official', 'publisher': 'NARA', 'url': 'https://www.archives.gov/electoral-college/faq', 'cache': 'raw/executive-courts-ec/archives/ec/faq.html'},
 'nara-key-dates': {'kind': 'official', 'publisher': 'NARA', 'url': 'https://www.archives.gov/electoral-college/key-dates', 'cache': 'raw/executive-courts-ec/archives/ec/key-dates.html'},
 'nara-provisions': {'kind': 'official', 'publisher': 'NARA (text of 3 U.S.C. ch. 1 as amended by the Electoral Count Reform Act of 2022)', 'url': 'https://www.archives.gov/electoral-college/provisions', 'cache': 'raw/executive-courts-ec/archives/ec/provisions.html'},
 'fec-pdates': {'kind': 'official', 'publisher': 'Federal Election Commission', 'url': 'https://www.fec.gov/resources/cms-content/documents/<YEAR>pdates.pdf (2012-2026)', 'cache': 'raw/state-rules-elections/fec/<YEAR>pdates.pdf', 'stage': 'stage/state-rules-elections/fec_primary_dates_2012_2026.csv'},
 'crs-IF11907': {'kind': 'official', 'publisher': 'Congressional Research Service, In Focus IF11907 v5 (16 Jul 2024), via api.congress.gov', 'url': 'https://api.congress.gov/v3/crsreport/IF11907', 'cache': 'raw/state-rules-elections/crs/IF11907.json'},
 'crs-IN11053': {'kind': 'official', 'publisher': 'CRS Insight IN11053 v7 (4 Mar 2026)', 'url': 'https://api.congress.gov/v3/crsreport/IN11053', 'cache': 'raw/state-rules-elections/crs/IN11053.json'},
 'crs-IF13082': {'kind': 'official', 'publisher': 'CRS In Focus IF13082 v5 (23 Dec 2026)', 'url': 'https://api.congress.gov/v3/crsreport/IF13082', 'cache': 'raw/state-rules-elections/crs/IF13082.json'},
 'crs-IF11477': {'kind': 'official', 'publisher': 'CRS In Focus IF11477 v5 (10 Jul 2026)', 'url': 'https://api.congress.gov/v3/crsreport/IF11477', 'cache': 'raw/state-rules-elections/crs/IF11477.json'},
 'bg': {'kind': 'background', 'publisher': 'model background knowledge - NOT a source', 'url': '', 'cache': ''},
}
for i in range(1, 19):
    SRC['ws%02d' % i] = {'kind': 'web-search summary (source page not opened)', 'publisher': 'see raw/state-rules-elections/websearch/notes-2026-12-30.md', 'url': '', 'cache': 'raw/state-rules-elections/websearch/notes-2026-12-30.md'}

_pages = {}
def page(fn):
    if fn not in _pages:
        j, p = load(os.path.join(WP, fn + '.json'))
        sid = 'wp:%s@%s' % (j['parse']['title'], j['parse']['revid'])
        SRC[sid] = {'kind': 'compiled secondary (English Wikipedia, CC BY-SA 4.0)', 'publisher': 'Wikipedia contributors', 'url': 'https://en.wikipedia.org/w/index.php?oldid=%s' % j['parse']['revid'], 'cache': 'raw/state-rules-elections/wikipedia/%s.json' % fn, 'fetched': j.get('fetched', '')}
        txt = re.sub(r'[ \t]+', ' ', ''.join(p.text)); txt = re.sub(r'\n\s*\n+', '\n', txt)
        _pages[fn] = (j, p, sid, txt)
    return _pages[fn]

def cell(v, p, s, n='', ch=None):
    c = {'v': v, 'p': p, 's': s if isinstance(s, list) else [s]}
    if n: c['n'] = n
    if ch: c['ch'] = ch
    return c
def chg(frm, v, p, s, n='', to=''):
    c = {'from': frm, 'v': v, 'p': p, 's': s if isinstance(s, list) else [s]}
    if to: c['to'] = to
    if n: c['n'] = n
    return c

S = {st: {'name': NAME[st]} for st in ST51}
def need(txt, *subs):
    for s in subs:
        if s not in txt: raise SystemExit('ASSERT: text %r not found in source' % s)

# ---------------------------------------------------------------- 1. Electoral College allocation (NARA + Wikipedia)
nara = open(os.path.join(ROOT, 'raw/executive-courts-ec/archives/ec/allocation.html'), encoding='utf-8', errors='replace').read()
need(nara, 'except for Maine and Nebraska', 'winner-take-all')
j, p, sid_ec, txt = page('United_States_Electoral_College')
need(txt, 'Maine since 1972 and in Nebraska since 1992')
for st in ST51:
    S[st]['ec_allocation'] = cell('winner_take_all', 'opened', ['nara-allocation'])
S['ME']['ec_allocation'] = cell('district', 'opened', ['nara-allocation', sid_ec], 'one elector per congressional district + 2 statewide; in use since the 1972 election (year from Wikipedia); split votes 2016, 2020, 2024', [chg('1972', 'district', 'opened', [sid_ec])])
S['NE']['ec_allocation'] = cell('district', 'opened', ['nara-allocation', sid_ec, 'ws12'], 'one elector per congressional district + 2 statewide; in use since the 1992 election; split votes 2008, 2020, 2024; winner-take-all bill LB3 failed on cloture (31 of 33 votes) in April 2025 - no change adopted as of Dec 2026', [chg('1992', 'district', 'opened', [sid_ec]), chg('2025-04-08', 'district (repeal attempt LB3 failed)', 'confirmed', ['ws12'])])

# ---------------------------------------------------------------- 2. National Popular Vote Interstate Compact (Wikipedia table)
j, p, sid, txt = page('National_Popular_Vote_Interstate_Compact')
g = grid(p.tables[3]); tot = 0; n_npv = 0
for st in ST51: S[st]['npvic'] = cell(False, 'opened', [sid])
for r in g[1:]:
    st = code(r[1])
    if not st: continue
    d = datetime.datetime.strptime(r[2], '%B %d, %Y').date().isoformat()
    S[st]['npvic'] = cell(True, 'opened', [sid], r[3] + '; current electoral votes ' + r[5], [chg(d, True, 'opened', [sid])]); tot += int(r[5]); n_npv += 1
log('NPVIC members', n_npv, 'electoral votes', tot, '(table total row says', g[-2][5], ')')
assert tot == 222 and n_npv == 19

# ---------------------------------------------------------------- 3. Primary type for state/congressional offices
j, p, sid_op, txt = page('Open_primaries_in_the_United_States')
lines = txt.split('\n')
def section(a, b):
    i = lines.index(a); k = lines.index(b, i)
    return [l.strip() for l in lines[i + 1:k] if l.strip() and not l.startswith('[edit') and not l.startswith('Voters ')]
ptype = {}
for l in section('Open Primaries', 'Semi-Closed Primaries'):
    if code(l): ptype[code(l)] = 'open'
for l in section('Semi-Closed Primaries', 'Closed Primaries'):
    if code(l): ptype[code(l)] = 'semi_closed'
for l in section('Closed Primaries', 'Top-two primaries'):
    if code(l): ptype[code(l)] = 'closed_party_may_admit_unaffiliated' if 'unaffiliated' in l else 'closed'
need(txt, 'Washington state implemented this Top 2 primary, starting in the 2008 election', 'In California, under Proposition 14', 'In the 2020 Alaska elections, voters approved Measure 2')
ptype.update({'WA': 'top_two', 'CA': 'top_two', 'AK': 'top_four_rcv_general', 'LA': 'majority_vote_all_candidates'})
log('primary types parsed from Wikipedia list:', len(ptype), 'of 51;', dict(collections.Counter(ptype.values())), 'missing:', [s for s in ST51 if s not in ptype])
j, p, sid_pe, txt_pe = page('Primary_elections_in_the_United_States')
need(txt_pe, 'Fourteen states—Alabama, Arkansas, Georgia, Hawaii, Michigan, Minnesota, Missouri, Montana, North Dakota, South Carolina, Texas, Vermont, Virginia, and Wisconsin—have open primaries')
wp_open14 = 'AL AR GA HI MI MN MO MT ND SC TX VT VA WI'.split()
wp_edchange = 'AK AZ CA CO IL IA KS ME NH NJ NC OH OR RI UT WV'.split()   # "semi-closed primaries that allow voters to register or change party preference on election day"
j, p, sid_tr, txt_tr = page('Two-round_system')
j, p, sid_bp, txt_bp = page('Blanket_primary')
j, p, sid_rcv, txt_rcv = page('Ranked-choice_voting_in_the_United_States')
ncsl_note = {'ID': 'NCSL (older table): partially closed', 'SD': 'NCSL (older table): partially closed', 'UT': 'NCSL (older table): partially closed', 'NC': 'NCSL: partially closed until 2024, then open to unaffiliated voters', 'KY': 'NCSL-sourced 2022 testimony: partially closed', 'CT': 'NCSL-sourced 2022 testimony: partially closed', 'OK': 'NCSL 2024 table: partially closed', 'OR': 'NCSL 2024 table: partially closed', 'NY': 'NCSL 2024 table: closed', 'PA': 'NCSL 2024 table: closed', 'CA': 'NCSL 2024 table: top-two', 'WA': 'NCSL 2024 table: top-two', 'AK': 'NCSL 2024 table: top-four (state and congressional offices)', 'NE': 'Ballotpedia/NCSL: legislature elected through a nonpartisan top-two primary; other offices partisan', 'WV': 'Ballotpedia: Republican primary closed from 2026, Democratic primary still open to unaffiliated voters', 'TN': 'NCSL change list as summarised by search: open -> closed in 2023 (wording uncertain; Wikipedia still lists Tennessee as open)', 'WY': 'NCSL change list: partially open -> closed in 2023', 'NM': 'NCSL change list: closed -> open to unaffiliated voters in 2025'}
for st in ST51:
    v = ptype.get(st)
    notes = []
    if st in wp_open14: notes.append('also in the 14-state open list of the Wikipedia "Primary election" article')
    elif v == 'open': notes.append('NOT in the 14-state open list of the Wikipedia "Primary election" article (partisan affiliation is declared/recorded when voting in some of these states)')
    if st in wp_edchange: notes.append('Wikipedia "Primary election": voters may register or change party preference on election day')
    if st in ncsl_note: notes.append(ncsl_note[st])
    srcs = [sid_op] + ([sid_pe] if st in wp_open14 or st in wp_edchange else []) + (['ws01', 'ws02', 'ws03'] if st in ncsl_note else [])
    S[st]['primary_type'] = cell(v, 'opened' if v else 'unverified', srcs, '; '.join(notes))
# dated changes that the cached sources support
S['CA']['primary_type']['ch'] = [chg('2000', 'blanket primary struck down (California Democratic Party v. Jones)', 'opened', [sid_bp, sid_op]), chg('2011', 'top_two', 'opened', [sid_op], 'Proposition 14 (June 2010); first regular use 2012 (FEC dates); not for presidential primaries'), chg('1998', 'blanket', 'unverified', ['bg'], 'Proposition 198 (1996) blanket primary used 1998 and 2000; before that closed', to='2000')]
S['WA']['primary_type']['ch'] = [chg('2008', 'top_two', 'opened', [sid_op], 'Initiative 872 (2004), upheld 18 Mar 2008; not for presidential primaries'), chg('2004', 'open (pick-a-party)', 'opened', [sid_op], to='2007'), chg('1935', 'blanket', 'unverified', ['bg'], to='2003')]
S['AK']['primary_type']['ch'] = [chg('2022', 'top_four_rcv_general', 'opened', [sid_op, sid_rcv], 'Ballot Measure 2 (2020); first used 16 Aug 2022; repeal measures failed in Nov 2024 (by 737 votes) and Nov 2026'), chg('2000', 'blanket primary struck down; party-run ballots until 2020', 'opened', [sid_bp])]
need(txt_tr, 'This system was first implemented for Louisiana federal congressional elections in 1978, having been introduced for state and local elections in 1975', 'a closed primary system was used for congressional races')
S['LA']['primary_type']['ch'] = [chg('1975', 'majority_vote_all_candidates (state and local)', 'opened', [sid_tr]), chg('1978', 'majority_vote_all_candidates (congressional)', 'opened', [sid_tr]), chg('2008', 'closed party primaries for congressional races only', 'opened', [sid_tr], to='2010'), chg('2012', 'majority_vote_all_candidates (congressional again)', 'opened', [sid_tr, 'fec-pdates'], 'FEC: no congressional primary date 2012-2024'), chg('2026', 'party primaries open to unaffiliated voters for U.S. Senate, Supreme Court, PSC, BESE (16 May 2026, runoff 27 Jun); U.S. House kept the open majority-vote primary in 2026 (3 Nov, runoff 12 Dec); all other offices unchanged', 'opened', ['fec-pdates', 'ws11'], 'Act 1 of the 2024 First Extraordinary Session; House exception after Louisiana v. Callais (search-confirmed)')]
S['LA']['primary_type']['n'] = 'value = system for state legislative, local and most statewide offices; see changes for federal offices'
S['NM']['primary_type']['ch'] = [chg('2025', 'semi_closed (open to unaffiliated voters)', 'confirmed', ['ws02'], 'previously closed')]
S['WY']['primary_type']['ch'] = [chg('2023', 'closed', 'confirmed', ['ws02'], 'previously partially open (party change at the polls)')]
S['NC']['primary_type']['ch'] = [chg('2024', 'semi_closed (open to unaffiliated voters by law)', 'confirmed', ['ws02'], 'previously at party option')]
S['CO']['primary_type']['ch'] = [chg('2018', 'semi_closed (unaffiliated voters receive ballots)', 'confirmed', ['ws02'], 'Propositions 107 and 108 approved November 2016; first primary under them assumed 2018 (year of first use unverified)')]
S['WV']['primary_type']['ch'] = [chg('2026', 'Republican primary closed; Democratic primary open to unaffiliated', 'confirmed', ['ws03'])]
S['ID']['primary_type']['ch'] = [chg('2011', 'closed_party_may_admit_unaffiliated', 'opened', ['wp:Voter registration in the United States@1388659482'], 'party-affiliation question on the registration form adopted 2011; before that open (unverified)')]
S['ME']['primary_type']['ch'] = [chg('2024', 'semi_closed', 'unverified', ['bg'], '2021 law opening primaries to unenrolled voters, effective 2024; before that closed')]

# ---------------------------------------------------------------- 4. FEC primary / runoff dates 2012-2026 (official)
fec = list(csv.DictReader(open(os.path.join(STAGE, 'fec_primary_dates_2012_2026.csv'), encoding='utf-8')))
MONTH = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
T = {}
for st, nm in TERR.items(): T[st] = {'name': nm}
def tgt(st): return S.get(st) or T.get(st)
for st in list(S) + list(T):
    cong = {r['year']: r for r in fec if r['state'] == st and r['table'] == 'cong'}
    pres = {r['year']: r for r in fec if r['state'] == st and r['table'] == 'pres'}
    dates = {y: (r['primary_date'] or r['primary_raw']) for y, r in sorted(cong.items())}
    def mode(years):
        ms = [int(cong[y]['primary_date'][5:7]) for y in years if y in cong and cong[y]['primary_date']]
        return MONTH[collections.Counter(ms).most_common(1)[0][0]] if ms else None
    c = cell({'by_year': dates, 'typical_month_midterm': mode(['2014', '2018', '2022', '2026']), 'typical_month_presidential_year': mode(['2012', '2016', '2020', '2024'])}, 'opened', ['fec-pdates'])
    if st == 'AL': c['n'] = '2026: 19 May for CDs 3-5, 11 Aug for CDs 1, 2, 6, 7 (new map)'
    if st == 'LA': c['n'] = 'no party primary 2012-2024 (all-candidate election in November, runoff in December); 2026: Senate party primary 16 May, House 3 Nov'
    tgt(st)['congressional_primary'] = c
    ro = {y: (r['second_date'] or r['second_raw']) for y, r in sorted(cong.items()) if r['second_raw'] and r['second_raw'].upper() not in ('N/A',)}
    tgt(st)['primary_runoff_dates'] = cell(ro if ro else None, 'opened', ['fec-pdates'], 'FEC column "Congressional runoff date (if necessary)"; empty = the FEC lists no runoff')
    pc = {}
    for y, r in sorted(pres.items()):
        a, b = r['primary_raw'], r['second_raw']
        if a.lower().startswith('n/a'): a = ''
        kind = 'primary' if a and not b else 'caucus' if b and not a else 'mixed' if a and b else 'none'
        pc[y] = {'kind': kind, 'primary': a, 'caucus_or_convention': b}
    tgt(st)['presidential_contest'] = cell(pc, 'opened', ['fec-pdates'], 'FEC columns "Presidential primary date" / "Presidential caucus date"; party in parentheses where the parties differ; see pres_nominating_contests_wikipedia.csv for delegates and allocation rules')
n_ro = sorted(st for st in S if S[st]['primary_runoff_dates']['v'])
log('states with an FEC-listed congressional runoff date in any year 2012-2026:', n_ro)

# ---------------------------------------------------------------- 5. Runoff rules
need(txt_tr, 'In the states of Alabama, Arkansas, Georgia, Mississippi, Oklahoma, South Carolina, and Texas. If a candidate fails to receive 50% in a primary election a runoff is held', 'at least 30% of the vote', 'at least 35% of the vote')
for st in ST51: S[st]['primary_runoff'] = cell(None, 'opened', [sid_tr, 'fec-pdates'], 'no primary runoff: not in the Wikipedia list and no FEC runoff date' if st not in n_ro else '')
for st in 'AL AR GA MS OK SC TX'.split():
    S[st]['primary_runoff'] = cell({'threshold_pct': 50, 'scope': 'all partisan primaries'}, 'opened', [sid_tr, 'fec-pdates', 'ws04'], 'runoff between the top two when nobody has a majority')
S['NC']['primary_runoff'] = cell({'threshold_pct': 30, 'scope': 'second primary only if the runner-up requests it'}, 'opened', [sid_tr, 'fec-pdates', 'ws04'], '', [chg('2018', {'threshold_pct': 30}, 'confirmed', ['ws04'], 'lowered from 40% by SB 656 (2017)'), chg('1989', {'threshold_pct': 40}, 'unverified', ['bg'], 'before 1989: 50%', to='2017')])
S['SD']['primary_runoff'] = cell({'threshold_pct': 35, 'scope': 'U.S. Senate, U.S. House and governor only, with 3+ candidates'}, 'opened', [sid_tr, 'fec-pdates', 'ws04'])
S['LA']['primary_runoff'] = cell({'threshold_pct': 50, 'scope': 'general-election runoff under the majority-vote system; party-primary runoff for the closed-primary offices from 2026'}, 'opened', [sid_tr, 'fec-pdates'])
j, p, sid_ga, txt_ga = page('Elections_in_Georgia_U.S._state_')
for st in ST51: S[st]['general_runoff'] = cell(None, 'unverified', ['bg'], 'plurality wins the general election (not individually checked)')
S['GA']['general_runoff'] = cell({'threshold_pct': 50, 'scope': 'congressional, state executive and state legislative general elections', 'weeks_after': 4}, 'confirmed', ['ws18', sid_tr], 'runoff on the 28th day after the general election since SB 202 (2021); previously nine weeks for federal offices', [chg('2021', {'weeks_after': 4}, 'confirmed', ['ws18']), chg('2005', {'threshold_pct': 50}, 'confirmed', ['ws18'], 'majority requirement restored'), chg('1994', {'threshold_pct': 45}, 'confirmed', ['ws18'], 'lowered to 45% after the 1992 Senate runoff; exact first year unverified', to='2005')])
need(txt_tr, 'In Mississippi if a candidate for a statewide office (except for US senate elections) receives less than 50% of the vote a runoff election is triggered')
S['MS']['general_runoff'] = cell({'threshold_pct': 50, 'scope': 'statewide state offices (governor etc.), not U.S. Senate'}, 'opened', [sid_tr, 'ws18'], '2020 ballot measure; first applied November 2023 (search-confirmed); before that a majority of the popular vote and of state House districts was required, else the state House chose (unverified)', [chg('2023-11', {'threshold_pct': 50}, 'confirmed', ['ws18'])])
S['VT']['general_runoff'] = cell(None, 'unverified', ['bg'], 'no runoff, but if no candidate for governor, lieutenant governor or treasurer has a majority the General Assembly elects (background knowledge)')
S['LA']['general_runoff'] = cell({'threshold_pct': 50, 'scope': 'all offices under the majority-vote system'}, 'opened', [sid_tr, 'fec-pdates'], 'FEC lists December runoff dates (5 Dec 2020, 10 Dec 2022, 12 Dec 2026 for the House)')
S['ME']['general_runoff'] = cell(None, 'opened', [sid_rcv], 'instant runoff (ranked-choice) for federal general elections instead of a separate runoff')
S['AK']['general_runoff'] = cell(None, 'opened', [sid_rcv], 'instant runoff (ranked-choice) among the top four')

# ---------------------------------------------------------------- 6. Ranked-choice voting (Wikipedia)
need(txt_rcv, 'On February 28, 2022, Tennessee became the first state to ban ranked-choice voting state-wide', 'In 2026, two more states banned ranked-choice voting: Indiana and Ohio', 'As of March 2026, nineteen states')
ban = {'TN': '2022-02-28', 'FL': '2022-04-25', 'ID': '2023-03-23', 'SD': '2023-03-21', 'MT': '2023-04-26', 'KY': '2024', 'AL': '2024', 'MS': '2024', 'LA': '2024', 'OK': '2024', 'MO': '2024-11', 'AR': '2025', 'KS': '2025', 'ND': '2025', 'WV': '2025', 'WY': '2025', 'IN': '2026', 'OH': '2026'}
for st in ST51: S[st]['rcv'] = cell('none_statewide', 'opened', [sid_rcv], 'no statewide use and no statewide ban named in the article text (local use possible)')
for st, d in ban.items(): S[st]['rcv'] = cell('banned', 'opened', [sid_rcv], 'Missouri: by ballot measure' if st == 'MO' else '', [chg(d, 'banned', 'opened', [sid_rcv])])
S['ME']['rcv'] = cell('statewide', 'opened', [sid_rcv], 'primaries for all state and federal offices and general elections for U.S. Senate and House since 2018; presidential general election since 2020; NOT general elections for governor and legislature (state constitution: plurality)', [chg('2018-06', 'statewide', 'opened', [sid_rcv], 'Question 5 (2016), people\'s veto Question 1 (June 2018)'), chg('2020-11', 'also presidential general election', 'opened', [sid_rcv])])
S['AK']['rcv'] = cell('statewide', 'opened', [sid_rcv], 'general elections for all state and federal offices incl. president (top-four primary); repeal failed 2024 and 2026', [chg('2022', 'statewide', 'opened', [sid_rcv])])
S['HI']['rcv'] = cell('special_elections_only', 'opened', [sid_rcv], 'special elections for federal offices and county councils (SB 2162, signed 17 Jun 2022)', [chg('2023', 'special_elections_only', 'opened', [sid_rcv])])
S['DC']['rcv'] = cell('statewide', 'opened', [sid_rcv], 'Initiative 83 (Nov 2024): ranked-choice voting in all elections and primaries open to independents "by 2026"; implementation not checked', [chg('2026', 'statewide', 'opened', [sid_rcv])])
log('RCV bans listed by name in the article:', len(ban), '(article lead says nineteen -> one state is not named in the text)')

# ---------------------------------------------------------------- 7. Recounts (Wikipedia table)
j, p, sid, txt = page('Election_recount')
g = grid(p.tables[5]); n = 0
for r in g[1:]:
    st = code(r[0])
    if not st: continue
    m = re.search(r'less than (\d+(?:\.\d+)?)%', r[1]); n += 1
    S[st]['recount_automatic'] = cell({'text': r[1], 'margin_pct': float(m.group(1)) if m else None, 'tie_only': r[1].strip().lower() == 'when tied'} if r[1].strip().lower() != 'none' else None, 'opened', [sid])
    S[st]['recount_requested'] = cell(r[2], 'opened', [sid])
log('recount rows', n, '; states with an automatic recount (incl. tie-only):', sum(1 for s in ST51 if S[s].get('recount_automatic', {}).get('v')))
S['DC'].setdefault('recount_automatic', cell(None, 'unverified', ['bg'], 'not in the Wikipedia table')); S['DC'].setdefault('recount_requested', cell(None, 'unverified', ['bg'], 'not in the Wikipedia table'))

# ---------------------------------------------------------------- 8. U.S. Senate vacancies (CRS IF11907) + changes
crs = json.load(open(os.path.join(RAW, 'crs', 'IF11907.json')))['CRSReport']['summary']
need(crs, 'They are Kentucky, North Dakota, Oregon, Rhode Island, and Wisconsin', 'Thirty-four states authorize governors', 'The remaining 11 states')
until_general = 'AZ AR CA CO DE FL GA HI ID IL IN IA KS ME MD MI MN MO NE NV NH NJ NM NY NC OH OK PA SC TN UT VA WV WY'.split()
expedited = 'AL AK CT LA MA MS MT SD TX VT WA'.split()
tab = crs[crs.index('Table 1.'):crs.index('Source: CRS analysis')]
for st in until_general: need(tab, NAME[st])
for st in expedited: need(crs, NAME[st] + ': The governor appoints')
assert len(until_general) == 34 and len(expedited) == 11
same = {'AZ': 'same party as the previous senator', 'MT': 'same party as the previous senator', 'NC': 'same party as the previous senator', 'HI': 'from a list of three submitted by the previous senator\'s party', 'MD': 'from a list of three submitted by the party', 'UT': 'from a list of three submitted by the party', 'WV': 'from a list of three submitted by the party', 'WY': 'from a list of three submitted by the party', 'OK': 'registered voter of the predecessor\'s party for at least five years'}
for st in ST51:
    if st == 'DC': S[st]['senate_vacancy'] = cell('not_applicable', 'opened', ['crs-IF11907'], 'no senators'); continue
    v = 'special_election_only' if st in ('KY', 'ND', 'OR', 'RI', 'WI') else 'appointment_until_next_general' if st in until_general else 'appointment_then_expedited_special'
    S[st]['senate_vacancy'] = cell({'method': v, 'same_party': same.get(st)}, 'opened', ['crs-IF11907'], 'CRS, law as of July 2024')
j, p, sid_lv, txt_lv = page('Legislative_vacancy_United_States_')
j, p, sid_sen, txt_sen = page('United_States_Senate')
need(txt_sen, 'In 2025, Oregon reinstated the gubernatorial power to appoint a successor also of the same party', 'In 2021, Oklahoma permitted its governor again to appoint a successor', 'In September 2009, Massachusetts changed its law')
need(txt_lv, 'except for Kentucky, North Dakota, Rhode Island, and Wisconsin')
S['OR']['senate_vacancy']['ch'] = [chg('2025', {'method': 'appointment_then_expedited_special', 'same_party': 'same party as the senator who vacated'}, 'opened', [sid_sen, sid_lv], 'Wikipedia: Oregon reinstated gubernatorial appointment in 2025; special election within weeks or months')]
S['OR']['senate_vacancy']['n'] += '; changed in 2025 (see ch) - the value shows the CRS 2024 state'
S['OK']['senate_vacancy']['ch'] = [chg('2021', {'same_party': 'five-year same-party registrant; appointee pledges not to run'}, 'opened', [sid_sen])]
S['KY']['senate_vacancy']['ch'] = [chg('2024', {'method': 'special_election_only'}, 'unverified', ['bg'], '2021 law: appointment from a same-party list; 2024 law: special election only (dates from background knowledge; CRS confirms the 2024 end state)')]
S['MA']['senate_vacancy']['ch'] = [chg('2009-09', {'method': 'appointment_then_expedited_special'}, 'opened', [sid_sen], 'interim appointment re-authorised; 2004-2009 special election only (unverified)')]

# ---------------------------------------------------------------- 9. State legislative vacancies (aggregate confirmed; per-state unverified)
lv = {}
for st in 'AL AR CA CT DE FL GA IA KY LA ME MA MI MN MS MO NH NY OK PA RI SC TX VA WI'.split(): lv[st] = 'special_election'
for st in 'AK HI ID KS MD NE NC SD UT VT WV'.split(): lv[st] = 'appointment_governor'
for st in 'AZ MT NV NM OR WA WY'.split(): lv[st] = 'appointment_county_board'
for st in 'CO IL IN ND NJ'.split(): lv[st] = 'appointment_party'
lv['OH'] = 'appointment_chamber_caucus'; lv['TN'] = 'hybrid_county_body_then_election'; lv['DC'] = 'special_election'
assert len(lv) == 51 and sum(1 for v in lv.values() if v == 'special_election') == 26
for st in ST51:
    S[st]['legislative_vacancy'] = cell(lv[st], 'unverified', ['bg', 'ws05', 'ws16'], 'per-state method from background knowledge; only the totals are search-confirmed (NCSL/Ballotpedia: 25 states use special elections, 22-23 appointment, a few hybrids). Same-party rules apply in most appointment states (MD, UT, WV, ID, KS, NC: party committee nominates) - unverified')

# ---------------------------------------------------------------- 10. Redistricting authority
app = {r['name']: int(r['seats_2020']) for r in csv.DictReader(open(os.path.join(ROOT, 'stage/census-people/apportionment_2020.csv'), encoding='utf-8')) if r['name'] in STATES}
atlarge = sorted(STATES[n] for n, s in app.items() if s == 1); log('single-district states (apportionment 2020):', atlarge)
j, p, sid_rc, txt = page('Redistricting_commission')
g0 = grid(p.tables[0]); g2 = grid(p.tables[2])
both = sorted({code(re.sub(r'^(.*?) (Independent|Citizens|Redistricting|State).*', r'\1', r[1])) or code(r[1]) for r in g0[1:] if r[0].startswith('Commissions responsible for congressional')})
legonly = sorted({code(r[1]) for r in g0[1:] if r[0].startswith('Commissions responsible for legislative')})
new21 = {}
for r in g2[1:]:
    if r[0] == 'Commissions': new21.setdefault(code(r[1]), []).append(r[2] + ' - ' + r[6])
log('WP commission table: congressional+legislative', both, '| legislative only', legonly, '| adopted for the 2021 cycle', sorted(new21))
crs_in = json.load(open(os.path.join(RAW, 'crs', 'IN11053.json')))['CRSReport']['summary']
need(crs_in, 'in 11 of the 44 states', 'Maine, Maryland, New Mexico, Rhode Island, and Utah have advisory commissions', 'In Connecticut, Indiana, and Ohio, a commission can serve as a backup', 'Colorado, Michigan, New York, and Virginia')
cong_comm = sorted(set(both) | {'CO', 'MI', 'NY', 'VA'}); assert len(cong_comm) == 11, cong_comm
ncsl15 = 'AK AZ AR CA CO HI ID MI MO MT NJ OH PA VA WA'.split()
leg_comm = sorted(set(both) | set(legonly) | {'CO', 'MI', 'VA'}); assert sorted(leg_comm) == sorted(ncsl15), (leg_comm, ncsl15)
for st in ST51:
    if st == 'DC': S[st]['redistricting_congressional'] = cell('not_applicable', 'opened', ['crs-IN11053'], 'non-voting delegate elected at large'); S[st]['redistricting_legislative'] = cell('not_applicable', 'unverified', ['bg'], 'D.C. Council draws its own wards'); continue
    if st in atlarge: c = cell('single_district', 'opened', ['crs-IN11053'], 'one at-large seat after the 2020 census')
    elif st in cong_comm: c = cell('commission', 'opened', ['crs-IN11053', sid_rc], 'CRS: commissions had primary responsibility in 11 of 44 multi-district states after the 2020 census (states named via the Wikipedia table)' + ('; New York: plan also needs legislative and gubernatorial approval' if st == 'NY' else ''))
    else:
        extra = 'advisory commission' if st in ('ME', 'MD', 'NM', 'RI', 'UT') else 'nonpartisan legislative staff draw, legislature must approve' if st == 'IA' else 'backup commission if the legislature fails' if st in ('CT', 'IN', 'OH') else ''
        c = cell('legislature', 'opened', ['crs-IN11053'], extra)
    S[st]['redistricting_congressional'] = c
    S[st]['redistricting_legislative'] = cell('commission' if st in leg_comm else 'legislature', 'opened' if st in leg_comm else 'confirmed', [sid_rc, 'ws06'] if st in leg_comm else ['ws06'], 'NCSL list of 15 commission states (search-confirmed); all other states: legislature (by exclusion; backup commissions e.g. CT, IL, MS, OK, TX and governor-veto exceptions such as NC, FL, MD not verified)' if st not in leg_comm else '')
for st, v in new21.items():
    S[st]['redistricting_congressional'].setdefault('ch', []).append(chg(re.search(r'\((\d{4})\)', v[0]).group(1), 'commission adopted: ' + ' | '.join(v), 'opened', [sid_rc]))
S['CA']['redistricting_congressional'].setdefault('ch', []).append(chg('2010', 'commission (Citizens Redistricting Commission established 2010 per the table; legislative districts 2008 - unverified)', 'opened', [sid_rc]))
S['OH']['redistricting_congressional'].setdefault('ch', []).append(chg('2018', 'legislature with 60% bipartisan rule, 7-member commission as backup (Issue 1, 2018)', 'opened', [sid_rc]))
S['UT']['redistricting_congressional'].setdefault('ch', []).append(chg('2018', 'advisory commission (Proposition 4, 2018)', 'opened', [sid_rc]))
# mid-decade redistricting
j, p, sid_md, txt = page('2025_2026_United_States_redistricting')
crs_md = json.load(open(os.path.join(RAW, 'crs', 'IF13082.json')))['CRSReport']['summary']
need(crs_md, 'Alabama, California, Florida, Louisiana, North Carolina, Ohio, Tennessee, Texas, and Utah', 'prohibited by neither the U.S. Constitution nor federal law')
md = {}
for r in grid(p.tables[2])[1:]:
    st = code(r[1])
    if st: md[st] = datetime.datetime.strptime(r[0], '%B %d, %Y').date().isoformat()
assert sorted(md) == sorted('AL CA FL LA NC OH TN TX UT'.split()), md
prohib = {'AL': 'legislative', 'AK': 'legislative', 'KS': 'legislative', 'MO': 'legislative', 'NJ': 'legislative', 'NM': 'legislative', 'NC': 'legislative', 'PA': 'legislative', 'NY': 'congressional and legislative (except by court order)', 'TN': 'congressional and legislative', 'UT': 'congressional and legislative'}
court = {'CO': 'congressional (court ruling 2003)', 'CA': 'congressional (court ruling)', 'NE': 'congressional (court ruling)', 'NH': 'legislative (court ruling)', 'SD': 'legislative (court ruling)', 'WI': 'legislative (court ruling)'}
for st in ST51:
    v = {'constitutional_text_prohibits': prohib.get(st), 'court_ruling_prohibits': court.get(st), 'redrawn_2025_2026': md.get(st)}
    n = 'NCSL (Dec 2025, search-confirmed): 11 states prohibit it in constitutional text (which map types per state partly inferred: only NY, TN, UT explicitly cover congressional maps), 6 more by court rulings; most states neither clearly permit nor prohibit it. CRS IF13082: not prohibited by federal law; new maps used in Nov 2026 in AL, CA, FL, LA, NC, OH, TN, TX, UT'
    S[st]['mid_decade_redistricting'] = cell(v, 'confirmed' if (st in prohib or st in court) else 'opened', ['ws10', 'crs-IF13082', sid_md], n if st in ('AL', 'NY') else '')
    if st in md: S[st]['mid_decade_redistricting']['ch'] = [chg(md[st], 'new congressional map enacted', 'opened', [sid_md, 'crs-IF13082'])]
j, p, sid_bm26, txt_bm = page('2026_United_States_ballot_measures')
need(txt_bm, 'Virginia Use of Legislative Congressional Redistricting Map Amendment')
S['VA']['mid_decade_redistricting'].setdefault('ch', []).append(chg('2026-04-21', 'constitutional amendment approved (51.69%) allowing mid-decade congressional redistricting by the legislature in response to other states', 'opened', [sid_bm26], 'Wikipedia lists Virginia among states where redistricting was attempted unsuccessfully for 2026 - the later court history was not checked'))
S['CA']['mid_decade_redistricting']['n'] = 'November 2025 ballot measure (64.42% yes) replaced the commission map with a legislature-drawn map'
S['MD']['mid_decade_redistricting'].setdefault('ch', []).append(chg('2026-11-03', 'Question 3 approved (62.13%): constitutional districting criteria apply only to legislative districts', 'opened', [sid_bm26]))
S['CO']['mid_decade_redistricting'].setdefault('ch', []).append(chg('2026-11-03', 'Amendment 86 (commission and Supreme Court approval for mid-decade plans) failed, 46.88% yes', 'opened', [sid_bm26]))

# ---------------------------------------------------------------- 11. Direct democracy (Wikipedia table) + recall
j, p, sid_ir, txt = page('Initiatives_and_referendums_in_the_United_States')
g = grid(p.tables[1]); n = 0
for r in g[2:]:
    st = code(r[0])
    if st not in S: continue
    n += 1
    for k, i in (('initiative_statute', 1), ('initiative_constitutional', 2), ('veto_referendum', 3), ('legislative_referral_statute', 4), ('legislative_referral_constitutional', 5)):
        S[st][k] = cell(r[i].replace('*', '').strip().lower(), 'opened', [sid_ir], 'footnoted in the table' if '*' in r[i] else '')
cnt = lambda k, f: sum(1 for s in ST51 if s != 'DC' and f(S[s][k]['v']))
log('direct democracy rows', n, '| states with statutory initiative', cnt('initiative_statute', lambda v: v != 'none'), '| constitutional initiative', cnt('initiative_constitutional', lambda v: v in ('direct', 'indirect')), '| veto referendum', cnt('veto_referendum', lambda v: v == 'yes'))
recall = 'AK AZ CA CO GA ID IL KS LA MI MN MT NV NJ ND OR RI WA WI'.split(); assert len(recall) == 19
for st in ST51:
    S[st]['recall_state_officials'] = cell(st in recall or st == 'DC', 'unverified', ['bg', 'ws07', 'ws17'], 'count search-confirmed (NCSL: 19 states and D.C.; Ballotpedia: 20 states for governors, 18 for legislators); the list of states is from background knowledge' + ('; governor only' if st == 'IL' else '; state executives only' if st == 'RI' else ''))
S['CA']['recall_state_officials'].setdefault('ch', []).append(chg('2026-11-03', 'Proposition 5 approved (51.96%): no successor election when a state officer is recalled', 'opened', [sid_bm26]))
for st in ST51: S[st]['ballot_measure_supermajority'] = cell(None, 'unverified', ['bg'], 'simple majority assumed (not individually checked)')
S['FL']['ballot_measure_supermajority'] = cell({'pct': 60, 'scope': 'constitutional amendments'}, 'confirmed', ['ws13'], 'since 2006 (year unverified)')
S['CO']['ballot_measure_supermajority'] = cell({'pct': 55, 'scope': 'constitutional amendments (not repeals)'}, 'unverified', ['bg'], 'Amendment 71 (2016)')
S['NH']['ballot_measure_supermajority'] = cell({'pct': 66.7, 'scope': 'constitutional amendments'}, 'unverified', ['bg'])
S['IL']['ballot_measure_supermajority'] = cell({'pct': 60, 'scope': 'constitutional amendments: 60% of those voting on the question or a majority of all voting in the election'}, 'unverified', ['bg'])
for st, msg in (('ND', 'Nov 2026: 60% requirement for constitutional amendments rejected (43.51% yes); June 2026: single-subject rule approved'), ('SD', 'Nov 2026: Amendment L (60% requirement) rejected (42.41% yes)'), ('UT', 'Nov 2026: Amendment B (60% for tax initiatives) rejected (38.55% yes)'), ('MO', 'Aug 2026: Amendment 4 (majority in every congressional district for initiated amendments) rejected (19.68% yes)')):
    S[st]['ballot_measure_supermajority'].setdefault('ch', []).append(chg('2026', msg, 'opened', [sid_bm26]))

# ---------------------------------------------------------------- 12. Registration and voting rules
j, p, sid_vr, txt = page('Voter_registration_in_the_United_States')
for st in ST51: S[st]['automatic_voter_registration'] = cell(False, 'opened', [sid_vr], 'not in the Wikipedia AVR table'); S[st]['same_day_registration'] = cell(False, 'opened', [sid_vr], 'not in the Wikipedia same-day registration table')
n = 0
for r in grid(p.tables[2])[1:]:
    st = code(r[0])
    if st: S[st]['automatic_voter_registration'] = cell(True, 'opened', [sid_vr], r[2], [chg(r[1], True, 'opened', [sid_vr])]); n += 1
log('AVR jurisdictions', n)
n = 0
for r in grid(p.tables[3])[1:]:
    st = code(r[0])
    if st: S[st]['same_day_registration'] = cell(True, 'opened', [sid_vr], 'early-voting-period registration: ' + r[2] if r[2] not in ('N/A', '', '[data missing]') else '', [chg(r[1], True, 'opened', [sid_vr])]); n += 1
log('same-day registration jurisdictions', n, '(CRS IF11477: 21 states + DC on Election Day as of March 2026, three more states during early voting only)')
need(txt_bm, 'Massachusetts Question 4, Permit Same-Day Voter Registration Initiative')
S['MA']['same_day_registration'] = cell(False, 'opened', [sid_vr, sid_bm26], 'Question 4 approved 3 Nov 2026 (56.70% yes) - same-day registration adopted, effective date not checked', [chg('2026-11-03', 'approved by initiative', 'opened', [sid_bm26])])
S['NC']['same_day_registration']['n'] = 'during the early-voting period only, not on Election Day (background knowledge)'
for r in grid(p.tables[5])[1:]:
    st = code(r[0])
    if st in S: S[st]['party_registration'] = cell(r[1].lower() == 'yes', 'opened', [sid_vr], ('adopted ' + r[2]) if re.match(r'\d{4}', r[2]) else '')
crs_ev = json.load(open(os.path.join(RAW, 'crs', 'IF11477.json')))['CRSReport']['summary']
need(crs_ev, 'CA, CO, DC, HI, NV, OR, UT, and WA) or all general elections (VT)', 'Forty-seven states and DC offered early voting', '37 states and DC offered some form of no-excuse mail voting')
start = {'OR': '1998 (all races from 2000 per CRS)', 'WA': '2011', 'CO': '2013', 'UT': '2019', 'HI': '2019', 'CA': '2021', 'NV': '2021', 'VT': '2021', 'DC': '2021'}
for st in ST51:
    if st in start:
        S[st]['mail_voting'] = cell('all_mail_general_elections' if st == 'VT' else 'all_mail', 'opened', ['crs-IF11477', 'ws08'], 'CRS citing NCSL, June 2026; start year from an NCSL slide deck (search-confirmed; other NCSL material gives Colorado 2014, Hawaii 2020)', [chg(start[st], 'all_mail', 'confirmed', ['ws08'])])
    else:
        S[st]['mail_voting'] = cell('not_all_mail', 'opened', ['crs-IF11477'], 'not in the CRS/NCSL list of all-mail jurisdictions (June 2026); whether absentee voting needs an excuse is NOT recorded: CRS says 37 states + DC offer no-excuse mail voting but the per-state list was not obtained')
    ev = 'none' if st in ('AL', 'NH') else 'excuse_required_or_none' if st == 'MS' else 'available'
    S[st]['early_voting'] = cell(ev, 'confirmed', ['ws15', 'crs-IF11477'], 'CRS/NCSL count: 47 states + DC (April 2026); the three exceptions named by Ballotpedia/Brennan Center via search')
j, p, sid_vid, txt = page('Voter_identification_laws_in_the_United_States')
strict = 'AR GA IN KS MS NH NC OH TN WI'.split(); nonstrict = 'AL FL ID LA MI MO MT NE RI SC SD TX'.split()
for r in grid(p.tables[11])[1:]:
    st = code(r[0])
    if st not in S: continue
    wp = r[2]
    v = 'strict_photo' if st in strict else 'photo_requested' if st in nonstrict else None
    if v: S[st]['voter_id'] = cell(v, 'confirmed', ['ws09', sid_vid], 'NCSL category via search (strict list: 2025 table; non-strict photo list: 2024 categories); Wikipedia table says: ' + wp + (' (first enacted ' + r[1] + ')' if r[1] else ''))
    else:
        w = wp.lower()
        v = 'none' if 'no id' in w or 'mail ballots only' in w else 'strict_non_photo' if 'strict non' in w else 'strict_photo' if 'strict photo' in w or 'photo id (strict)' in w else 'photo_requested' if w.startswith('photo id') else 'non_photo' if 'non' in w or 'multiple' in w or 'id required' in w or 'no photo' in w else w
        S[st]['voter_id'] = cell(v, 'opened', [sid_vid], 'Wikipedia table (often outdated): ' + wp + (' (first enacted ' + r[1] + ')' if r[1] else ''))
S['NV']['voter_id'] = cell('photo_required_from_2026_amendment', 'opened', [sid_bm26, sid_vid], 'Question 7 approved a second time on 3 Nov 2026 (62.14%): photo ID in person, ID number by mail; implementation date not checked; no ID requirement before', [chg('2026-11-03', 'constitutional photo-ID requirement approved', 'opened', [sid_bm26])])
for st, msg in (('NC', 'constitutional amendment approved 3 Nov 2026 (59.61%): photo ID for all voters, not only in person'), ('OH', 'Issue 3 approved 3 Nov 2026 (65.30%): photo ID in the constitution'), ('OK', 'State Question 846 approved 25 Aug 2026 (54.61%): proof of identity in the constitution')):
    S[st]['voter_id'].setdefault('ch', []).append(chg('2026', msg, 'opened', [sid_bm26]))
log('voter ID categories:', dict(collections.Counter(S[s]['voter_id']['v'] for s in ST51)))

# ---------------------------------------------------------------- 13. Calendar: odd-year elections, judicial retention
j, p, sid_oy, txt = page('Off-year_election')
need(txt, 'Five states elect their respective governors to four-year terms during off-year elections: Kentucky, Louisiana, Mississippi, New Jersey, and Virginia', 'Louisiana, Mississippi, New Jersey, and Virginia also hold off-year state legislative elections')
for st in ST51: S[st]['odd_year_state_elections'] = cell(None, 'opened', [sid_oy])
for st, g_, l_ in (('KY', 'year before presidential (2023, 2027)', False), ('LA', 'year before presidential (2023, 2027)', True), ('MS', 'year before presidential (2023, 2027)', True), ('NJ', 'year after presidential (2025, 2029)', True), ('VA', 'year after presidential (2025, 2029)', True)):
    S[st]['odd_year_state_elections'] = cell({'governor': g_, 'legislature': l_}, 'opened', [sid_oy])
j, p, sid_ret, txt = page('Retention_election')
i = txt.index('The following 20 states use retention elections'); blk = txt[i:txt.index('1 Appellate court retention election', i)]
ret = {}
for l in blk.split('\n')[1:]:
    m = re.match(r'([A-Z][A-Za-z ]+?)(1,2|1|2)\b(.*)', l.strip())
    if m and code(m.group(1)): ret[code(m.group(1))] = {'appellate': '1' in m.group(2), 'trial': '2' in m.group(2), 'note': m.group(3).strip(' ().')}
log('judicial retention states parsed', len(ret), sorted(ret), '(article says 20; Pennsylvania is listed twice)')
for st in ST51: S[st]['judicial_retention_elections'] = cell(ret.get(st), 'opened', [sid_ret], '' if st in ret else 'not in the Wikipedia list; selection method per court: see stage/state-officials/wp_state_supreme_courts.csv')

# ---------------------------------------------------------------- output
federal = {
 'electoral_college_timeline': cell({'election_day': 'Tuesday after the first Monday in November', 'certificate_of_ascertainment_deadline': 'at least six days before the electors meet (2024: 11 December)', 'electors_meet': 'first Tuesday after the second Wednesday in December (2024: 17 December)', 'congress_counts': '6 January', 'objection_threshold': 'one fifth of each chamber'}, 'opened', ['nara-key-dates', 'nara-faq', 'nara-provisions'], 'Electoral Count Reform Act of 2022 replaced the old "safe harbor" (six days before the meeting of electors under the 1887 Act) with a mandatory certification deadline and expedited court review (3 U.S.C. 5)'),
 'house_vacancies': cell('special election only (U.S. Const. art. I, sec. 2, cl. 4); no appointments; timing set by state law; within 49 days if more than 100 seats are vacant', 'opened', ['wp:Legislative vacancy (United States)@1393927403'], 'per-state special-election timing rules were not collected'),
 'democratic_delegate_rules': cell({'allocation': 'proportional', 'threshold_pct': 15, 'automatic_delegates': 'party leaders and elected officials (slightly under 15% of delegates); barred from the first ballot since the 25 Aug 2018 reform unless the nomination is already decided'}, 'opened', ['wp:United States presidential primary@1387242952', 'wp:Superdelegate@1388634693']),
 'republican_delegate_rules': cell({'allocation': 'state parties choose: winner-take-all, winner-take-most/hybrid or proportional', 'base': '10 at-large + 3 per congressional district + bonus; 3 RNC members per state are automatic delegates bound by the result on the first ballot'}, 'opened', ['wp:United States presidential primary@1387242952', 'wp:Superdelegate@1388634693'], 'state-by-state allocation for 2012 and 2016: pres_nominating_contests_wikipedia.csv; 2024 allocation rules by state not collected'),
 'npvic_total': cell({'members': n_npv, 'electoral_votes': tot, 'needed': 270}, 'opened', ['wp:National Popular Vote Interstate Compact@1393993194'], 'Virginia joined 13 Apr 2026; takes effect only at 270'),
 'state_certification_deadlines': cell(None, 'confirmed', ['ws14'], 'per-state table not obtained; search summary: 21 states certify in the second week after Election Day, 13 in the third; HI, RI, TN (and NH) have no fixed statutory deadline'),
 'mail_and_early_voting_counts': cell({'no_excuse_mail_states': 37, 'all_mail_states': 8, 'early_voting_states': 47, 'election_day_registration_states': 21}, 'opened', ['crs-IF11477'], 'plus D.C. in each count; NCSL figures quoted by CRS, March-June 2026'),
}
for k in ('wp:Legislative vacancy (United States)@1393927403', 'wp:United States presidential primary@1387242952', 'wp:Superdelegate@1388634693'):
    fn = {'Leg': 'Legislative_vacancy_United_States_', 'Uni': 'United_States_presidential_primary', 'Sup': 'Superdelegate'}[k[3:6]]; page(fn); assert k in SRC, k
ITEMS = ['ec_allocation', 'npvic', 'primary_type', 'party_registration', 'congressional_primary', 'primary_runoff', 'primary_runoff_dates', 'general_runoff', 'presidential_contest', 'rcv', 'recount_automatic', 'recount_requested', 'senate_vacancy', 'legislative_vacancy', 'redistricting_congressional', 'redistricting_legislative', 'mid_decade_redistricting', 'initiative_statute', 'initiative_constitutional', 'veto_referendum', 'legislative_referral_statute', 'legislative_referral_constitutional', 'recall_state_officials', 'ballot_measure_supermajority', 'automatic_voter_registration', 'same_day_registration', 'mail_voting', 'early_voting', 'voter_id', 'odd_year_state_elections', 'judicial_retention_elections']
miss = [(st, k) for st in ST51 for k in ITEMS if k not in S[st]]
log('missing cells:', miss)
for st in ST51:
    for k in ITEMS:
        if k not in S[st]: S[st][k] = cell(None, 'unverified', ['bg'], 'no source found')
out = {'meta': {'built': datetime.date.today().isoformat(), 'reference_date': '2026-12-30', 'proof_levels': {'opened': 'cited document is cached and the value was read from it (see sources[].kind: official vs compiled secondary)', 'confirmed': 'stated by a web-search summary naming NCSL/Ballotpedia/a state office; page not opened', 'unverified': 'background knowledge or conflicting sources'}, 'cell': 'v=value, p=proof, s=source ids, n=note, ch=dated changes (from, to, v, p, s, n)', 'items': ITEMS, 'not_covered': ['presidential electors per decade (census-people / executive-courts-ec families)', 'term lengths and term limits (state-officials family: nga_elections.csv, wp_legislature_composition.csv)', 'signature thresholds for initiatives', 'state certification deadlines', 'state special-election timing']},
       'sources': SRC, 'federal': federal, 'states': S, 'territories': T}
json.dump(out, open(os.path.join(STAGE, 'state_election_rules.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
compact = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
rows = []; unv = []
def flat(v): return v if isinstance(v, str) else json.dumps(v, ensure_ascii=False, separators=(',', ':'))
for st in ST51 + sorted(T):
    d = S.get(st) or T[st]
    for k in ITEMS:
        c = d.get(k)
        if c is None: continue
        rows.append([st, k, '', '', flat(c['v']), c['p'], ' | '.join(c['s']), c.get('n', '')])
        if c['p'] == 'unverified': unv.append([st, k, 'current', flat(c['v']), c.get('n', '')])
        for h in c.get('ch', []):
            rows.append([st, k, h['from'], h.get('to', ''), flat(h['v']), h['p'], ' | '.join(h['s']), h.get('n', '')])
            if h['p'] == 'unverified': unv.append([st, k, 'change ' + h['from'], flat(h['v']), h.get('n', '')])
with open(os.path.join(STAGE, 'state_election_rules_long.csv'), 'w', newline='', encoding='utf-8') as fh:
    w = csv.writer(fh); w.writerow(['state', 'item', 'effective_from', 'effective_to', 'value', 'proof', 'sources', 'note']); w.writerows(rows)
with open(os.path.join(STAGE, 'unverified_cells.csv'), 'w', newline='', encoding='utf-8') as fh:
    w = csv.writer(fh); w.writerow(['state', 'item', 'which', 'value', 'note']); w.writerows(unv)
pc = collections.Counter(r[5] for r in rows); log('long CSV rows', len(rows), dict(pc)); log('unverified cells', len(unv), dict(collections.Counter(u[1] for u in unv)))
log('JSON pretty bytes', os.path.getsize(os.path.join(STAGE, 'state_election_rules.json')), '| minified bytes', len(compact.encode('utf-8')))
open(os.path.join(STAGE, 'build_report.txt'), 'w', encoding='utf-8').write('\n'.join(report) + '\n')
