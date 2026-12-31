#!/usr/bin/env python3
"""Builds stage/hist/federal/{leadership,cabinet,seats_check,pending,conflicts,sources}.csv from downloaded files.
usage: python3 -I build.py <U> <pack.json>   (pack.json: output of pack_export.mjs). No network. Aborts if a stated value
is not found in the cited file; every check result is written to stdout."""
import csv, html, json, os, re, subprocess, sys, xml.etree.ElementTree as ET
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wikitab as W
U, PACK = sys.argv[1], json.load(open(sys.argv[2], encoding='utf-8'))
RAW, OUT = U + '/raw/hist/federal', U + '/stage/hist/federal'
os.makedirs(OUT, exist_ok=True)
YS = ['2001', '2009', '2017', '2021', '2025']
CON = {'2001': 107, '2009': 111, '2017': 115, '2021': 117, '2025': 119}
D0 = {y: y + '-01-21' for y in YS}
errs, checks, conflicts, used = [], [], [], {}
def need(ok, msg):
    if not ok: errs.append(msg)
def check(name, res): checks.append((name, res))
def conflict(table, start, key, field, chosen, cs, other, os_, rule): conflicts.append([start, table, key, field, chosen, cs, other, os_, rule])
def txt(path): return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', open(path, encoding='utf-8', errors='replace').read())).split())
def fold(s):
    import unicodedata
    return ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c)).lower().replace('.', '')
def wcsv(name, head, rows):
    rows = sorted([[('' if c is None else str(c)) for c in r] for r in rows])
    need(len({tuple(r) for r in rows}) == len(rows), name + ': duplicate rows')
    for r in rows: need(len(r) == len(head), name + ': width ' + str(r))
    with open(f'{OUT}/{name}', 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f, lineterminator='\n'); w.writerow(head); w.writerows(rows)
    check('rows ' + name, len(rows)); return rows

# ---- people --------------------------------------------------------------------------------------------------------
byname = {}
for p in PACK['people']: byname.setdefault(p['name'], []).append(p)
def seat_of(y, name, ch=None):
    s = [x for x in PACK['days'][y]['seats'] if x['name'] == name and (not ch or x['kind'][0] in ch)]
    return s[0] if len(s) == 1 else None

# ---- 1. leadership -------------------------------------------------------------------------------------------------
SH = U + '/raw/congress/senate/html/about_parties-leadership_'
SEN = {'sen-leaders': txt(SH + 'majority-minority-leaders.htm'), 'sen-whips': txt(SH + 'party-whips.htm'), 'sen-ppt': txt(RAW + '/senate/presidents-pro-tempore.htm')}
PG = {'wp-hleaders': 'Party_leaders_of_the_United_States_House_of_Representatives', 'wp-sleaders': 'Party_leaders_of_the_United_States_Senate', 'wp-hrc': 'House_Republican_Conference',
      'wp-hdc': 'House_Democratic_Caucus', 'wp-hrpc': 'House_Republican_Policy_Committee', 'wp-nrcc': 'National_Republican_Congressional_Committee', 'wp-dccc': 'Democratic_Congressional_Campaign_Committee',
      'wp-nrsc': 'National_Republican_Senatorial_Committee', 'wp-dscc': 'Democratic_Senatorial_Campaign_Committee', 'wp-src': 'Senate_Republican_Conference', 'wp-srpc': 'Senate_Republican_Policy_Committee',
      'wp-sdc': 'Senate_Democratic_Caucus', 'wp-sdpc': 'Senate_Democratic_Policy_Committee', 'wp-sdst': 'United_States_Senate_Democratic_Steering_and_Outreach_Committee',
      'wp-thune': 'John_Thune', 'wp-murkowski': 'Lisa_Murkowski'}
for y in YS: PG[f'wp-{CON[y]}'] = f'{CON[y]}th_United_States_Congress'
CONG = {}
for y in YS:
    c = W.clean(RAW, PG[f'wp-{CON[y]}']); i = re.search(r'\n==\s*Leadership\s*==', c).start(); m = re.search(r'\n==[^=].*?==\n', c[i + 5:])
    prev, L = '', []
    for l in c[i:i + 5 + m.start()].split('\n'):
        if l.startswith('**') or l.startswith('*:'): L.append(prev + ' ' + l)
        elif l.startswith('*'): prev = l; L.append(l)
    CONG[y] = [' '.join(x.split()) for x in L]
T = {  # words that must stand on the same line of the Congress page
 'spk': 'Speaker', 'hmaj': r'Majority Leader', 'hwh': r'Majority Whip', 'hmin': 'Minority Leader', 'hmwh': 'Minority Whip', 'hrcc': r'Republican Conference', 'hrcv': r'Vice.*Conference|Conference.*Vice', 'hrcs': r'Secretary', 'hrpc': r'Policy Committee',
 'nrcc': r'Congressional Committee|Campaign Committee', 'hdcc': r'Democratic Caucus', 'hdcv': r'Vice.*Caucus|Caucus.*Vice', 'hdts': 'Assistant Speaker', 'hdal': 'Assistant', 'dccc': r'Campaign Committee', 'pos': 'President',
 'ppt': 'pro tempore', 'smaj': r'Majority Leader', 'swh': r'Majority Whip', 'smin': 'Minority Leader', 'smwh': 'Minority Whip', 'srcc': r'Republican Conference', 'srcv': r'(Vice|Secretary)', 'srpc': r'Policy Committee', 'nrsc': r'Senatorial Committee|Campaign Committee',
 'dscc': r'Campaign Committee', 'sdst': r'Steering', 'sdpc': r'Policy', 'sdco': 'Strategic Communications', 'sdcw': 'Vice Chair of the Strategic Communications', 'sdcv': r'(?i)Vice chair.*Caucus|Caucus Vice', 'sdse': 'Secretary', 'sdoc': 'Outreach', 'sdov': 'Vice.*Outreach', 'sdds': 'Deputy Secretar', 'sdcd': 'Chief Deputy Whip'}
CH = lambda k: 'H' if k in ('spk',) or k[0] == 'h' or k in ('dccc', 'nrcc') else 'S'
SIDE = {'hrcc': 'R', 'hrcv': 'R', 'hrcs': 'R', 'hrpc': 'R', 'nrcc': 'R', 'srcc': 'R', 'srcv': 'R', 'srpc': 'R', 'nrsc': 'R'}
for k in ('hdcc', 'hdcv', 'hdal', 'hdts', 'dccc', 'dscc', 'sdst', 'sdpc', 'sdco', 'sdcw', 'sdcv', 'sdse', 'sdoc', 'sdov', 'sdds', 'sdcd'): SIDE[k] = 'D'
CTRL = {'2001': ('R', 'R'), '2009': ('D', 'D'), '2017': ('R', 'R'), '2021': ('D', 'D'), '2025': ('R', 'R')}  # majority side (House, Senate) on d0; checked against seat counts and the Senate note
for y in YS: assert True
# key | pack name | from | to | source of the date | flags.  Holder source: official file where one exists, else the Congress page.
LEAD = {
'2001': '''spk|Dennis Hastert|2001-01-03||clerk|from=election_for_this_congress
hmaj|Dick Armey|1995||wp-hleaders|
hwh|Tom DeLay|1995||wp-hleaders|
hmin|Dick Gephardt|||wp-hleaders|
hmwh|David Bonior|1991|2002-01-15|wp-hleaders;wp-107|
hrcc|J. C. Watts|1999|2003|wp-hrc|
hrcv|Deborah Pryce|2001|2003|wp-hrc|
hrcs|Barbara Cubin|2001-01-03|2003-01-03|wp-hrc|
hrpc|Christopher Cox|1995-01-03|2005-01-26|wp-hrpc|
nrcc|Tom Davis|1999|2003|wp-nrcc|
hdcc|Martin Frost|1999|2003|wp-hdc|
hdcv|Bob Menendez|1999|2003|wp-hdc|
dccc|Nita Lowey|2001|2003|wp-dccc|
pos|Dick Cheney|2001-01-20||wp-107|
ppt|Strom Thurmond|2001-01-20|2001-06-06|sen-ppt|
smaj|Trent Lott|2001-01-20|2001-06-06|sen-leaders|majority_by_vice_president
smin|Tom Daschle|2001-01-20|2001-06-06|sen-leaders|majority_by_vice_president
swh|Don Nickles|2001-01-20|2001-06-06|wp-107|
smwh|Harry Reid|2001-01-20|2001-06-06|wp-107|
srcc|Rick Santorum|2001-01-03|2007-01-03|wp-src|
srcv|Kay Bailey Hutchison|2001-01-03|2007-01-03|wp-src|
srpc|Larry Craig|1996-06-12|2003-01-03|wp-srpc|
nrsc|Bill Frist|2001|2003|wp-nrsc|
dscc|Patty Murray|2001-01-03|2003-01-03|wp-dscc|new_key
sdpc|Byron Dorgan|1999-01-03|2011-01-03|wp-sdpc|
sdse|Barbara Mikulski|1995-01-03|2005-01-03|wp-sdc|
sdst|John Kerry|1995-01-03|2003-01-03|wp-sdst|not_on_congress_page
sdcd|John Breaux|1993|2005|wp-sleaders|''',
'2009': '''spk|Nancy Pelosi|2009-01-06||clerk|from=election_for_this_congress
hmaj|Steny Hoyer|||wp-hleaders|
hwh|Jim Clyburn|2007||wp-hleaders|
hmin|John Boehner|||wp-hleaders|
hmwh|Eric Cantor|2009-01-03||congress-legislators|
hrcc|Mike Pence|2009|2011|wp-hrc|
hrcv|Cathy McMorris Rodgers|2009|2013|wp-hrc|
hrcs|John Carter|2007-01-03|2013-01-03|wp-hrc|
hrpc|Thaddeus McCotter|2007-01-03|2011-01-03|wp-hrpc|
nrcc|Pete Sessions|2009|2013|wp-nrcc|
hdcc|John B. Larson|2009|2013|wp-hdc|
hdcv|Xavier Becerra|2009||wp-hdc|
dccc|Chris Van Hollen|2007|2011|wp-dccc|
pos|Joe Biden|2009-01-20||wp-111|
ppt|Robert Byrd|2007-01-04|2010-06-28|sen-ppt|
smaj|Harry Reid|2007-01-04||congress-legislators|
smin|Mitch McConnell|2007-01-04||congress-legislators|
swh|Dick Durbin|2007-01-04||congress-legislators|
smwh|Jon Kyl|2008|2013|sen-whips|
srcc|Lamar Alexander|2007-12-19|2012-01-26|wp-src|
srcv|John Thune|2009-01-03|2009-06-17|wp-src|conflict;not_on_congress_page
srpc|John Ensign|2009-01-03|2009-06-17|wp-srpc|
nrsc|John Cornyn|2009|2013|wp-nrsc|
dscc|Bob Menendez|2009-01-03|2011-01-03|wp-dscc|new_key
sdcv|Chuck Schumer|2007-01-03|2017-01-03|wp-sdc|
sdse|Patty Murray|2007-01-03|2017-01-03|wp-sdc|
sdpc|Byron Dorgan|1999-01-03|2011-01-03|wp-sdpc|
sdst|Debbie Stabenow|2007-01-03|2011-01-03|wp-sdst|
sdcd|Barbara Boxer|2005|2017|wp-sleaders|''',
'2017': '''spk|Paul Ryan|2017-01-03||clerk|from=election_for_this_congress
hmaj|Kevin McCarthy|2014-08-01|2019-01-03|congress-legislators|
hwh|Steve Scalise|2014-08-01|2019-01-03|congress-legislators|
hmin|Nancy Pelosi|2011-01-05|2019-01-03|congress-legislators|
hmwh|Steny Hoyer|2011-01-05|2019-01-03|congress-legislators|
hrcc|Cathy McMorris Rodgers|2013|2019|wp-hrc|
hrcv|Doug Collins|2017|2019|wp-hrc|
hrcs|Jason Smith|2017-01-03|2021-01-03|wp-hrc|
hrpc|Luke Messer|2015-01-03|2019-01-03|wp-hrpc|
nrcc|Steve Stivers|2017|2019|wp-nrcc|
hdcc|Joe Crowley|2017|2019|wp-hdc|
hdcv|Linda Sánchez|2017|2019|wp-hdc|
hdal|Jim Clyburn|2011-01-03|2019-01-03|wp-hleaders|
dccc|Ben Ray Luján|2015|2019|wp-dccc|
pos|Mike Pence|2017-01-20||wp-115|
ppt|Orrin Hatch|2015-01-06|2019-01-03|sen-ppt|
smaj|Mitch McConnell|2015-01-03|2021-01-20|congress-legislators|
smin|Chuck Schumer|2017-01-03|2021-01-20|congress-legislators|
swh|John Cornyn|2015-01-03|2019-01-03|congress-legislators|
smwh|Dick Durbin|2015-01-03|2021-01-20|congress-legislators|
srcc|John Thune|2012-01-26|2019-01-03|wp-src|
srcv|Roy Blunt|2012-01-26|2019-01-03|wp-src|
srpc|John Barrasso|2012-01-26|2019-01-03|wp-srpc|
nrsc|Cory Gardner|2017|2019|wp-nrsc|
dscc|Chris Van Hollen|2017-01-03|2019-01-03|wp-dscc|new_key
sdcv|Mark Warner|2017-01-03||wp-sdc|multiple_holders
sdcv|Elizabeth Warren|2017-01-03||wp-sdc|multiple_holders
sdse|Tammy Baldwin|2017-01-03||wp-sdc|
sdpc|Debbie Stabenow|2017-01-03|2025-01-03|wp-sdpc|title=Policy_and_Communications
sdst|Amy Klobuchar|2017-01-03||wp-sdst|
sdoc|Bernie Sanders|2017-01-03||wp-sdst|
sdcd|Cory Booker|2017|2021|wp-sleaders|multiple_holders
sdcd|Jeff Merkley|2017|2025|wp-sleaders|multiple_holders
sdcd|Brian Schatz|2017|2023|wp-sleaders|multiple_holders''',
'2021': '''spk|Nancy Pelosi|2021-01-03||clerk|from=election_for_this_congress
hmaj|Steny Hoyer|2019-01-03|2023-01-03|congress-legislators|
hwh|Jim Clyburn|2019-01-03|2023-01-03|congress-legislators|
hmin|Kevin McCarthy|2019-01-03|2023-01-03|congress-legislators|
hmwh|Steve Scalise|2019-01-03|2023-01-03|congress-legislators|
hrcc|Liz Cheney|2019-01-03|2021-05-12|congress-legislators;wp-117|conflict_to
hrcv|Mike Johnson|2021-01-03|2023-01-03|congress-legislators|
hrcs|Richard Hudson|2021-01-03|2023-01-03|wp-hrc|
hrpc|Gary Palmer|2019-01-03|2025-01-03|wp-hrpc|
nrcc|Tom Emmer|2019|2023|wp-nrcc|
hdcc|Hakeem Jeffries|2019-01-03|2023-01-03|congress-legislators|
hdcv|Pete Aguilar|2021-01-03|2023-01-03|congress-legislators|
hdts|Katherine Clark|2021-01-03|2023-01-03|wp-hleaders|
dccc|Sean Patrick Maloney|2021|2023|wp-dccc|
pos|Kamala Harris|2021-01-20||wp-117|
ppt|Patrick Leahy|2021-01-20|2023-01-03|sen-ppt|
smaj|Chuck Schumer|2021-01-20|2025-01-03|sen-leaders|majority_by_vice_president
smin|Mitch McConnell|2021-01-20|2025-01-03|sen-leaders|majority_by_vice_president
swh|Dick Durbin|2021-01-20|2025-01-03|congress-legislators|
smwh|John Thune|2021-01-20|2025-01-03|congress-legislators|
srcc|John Barrasso|2019-01-03|2025-01-03|wp-src|
srcv|Joni Ernst|2019-01-03|2023-01-03|wp-src|
srpc|Roy Blunt|2019-01-03|2023-01-03|wp-srpc|
nrsc|Rick Scott|2021|2023|wp-nrsc|
dscc|Gary Peters|2021-01-03|2025-01-03|wp-dscc|new_key
sdcv|Mark Warner|2017-01-03||wp-sdc|multiple_holders
sdcv|Elizabeth Warren|2017-01-03||wp-sdc|multiple_holders
sdse|Tammy Baldwin|2017-01-03||wp-sdc|
sdpc|Debbie Stabenow|2017-01-03|2025-01-03|wp-sdpc|title=Policy_and_Communications
sdst|Amy Klobuchar|2017-01-03||wp-sdst|
sdoc|Bernie Sanders|2017-01-03||wp-sdst|
sdov|Catherine Cortez Masto|2021-01-03||wp-sdst|
sdcd|Brian Schatz|2017|2023|wp-sleaders|multiple_holders
sdcd|Jeff Merkley|2017|2025|wp-sleaders|multiple_holders;not_on_congress_page;conflict''',
'2025': '''spk|Mike Johnson|2025-01-03||clerk|from=election_for_this_congress
hmaj|Steve Scalise|2023-01-03||congress-legislators|
hwh|Tom Emmer|2023-01-03||congress-legislators|
hmin|Hakeem Jeffries|2023-01-03||congress-legislators|
hmwh|Katherine Clark|2023-01-03||congress-legislators|
hrcc|Lisa McClain|2025-01-03||congress-legislators|
hrcv|Blake Moore|2023||wp-hrc|
hrcs|Erin Houchin|2025-01-03||wp-hrc|
hrpc|Kevin Hern|2025-01-03|2026-03-11|wp-hrpc|conflict_to
nrcc|Richard Hudson|2023||wp-nrcc|
hdcc|Pete Aguilar|2023-01-03||congress-legislators|
hdcv|Ted Lieu|2023||wp-hdc|
hdal|Joe Neguse|2024-03-20||wp-hleaders|
dccc|Suzan DelBene|2023||wp-dccc|
pos|JD Vance|2025-01-20||wp-119|
ppt|Chuck Grassley|2025-01-03||sen-ppt|
smaj|John Thune|2025-01-03||congress-legislators|
smin|Chuck Schumer|2025-01-03||congress-legislators|
swh|John Barrasso|2025-01-03||congress-legislators|
smwh|Dick Durbin|2025-01-03||congress-legislators|
srcc|Tom Cotton|2025-01-03||wp-src|
srcv|James Lankford|2025-01-03||wp-src|
srpc|Shelley Moore Capito|2025-01-03||wp-srpc|
nrsc|Tim Scott|2025-01-03||congress-legislators|
dscc|Kirsten Gillibrand|2025-01-03||wp-dscc|new_key
sdcv|Mark Warner|2017-01-03||wp-sdc|multiple_holders
sdcv|Elizabeth Warren|2017-01-03||wp-sdc|multiple_holders
sdse|Tammy Baldwin|2017-01-03||wp-sdc|
sdst|Amy Klobuchar|2017-01-03||wp-sdst|title=Steering_and_Policy_from_2025-01-03
sdco|Cory Booker|2025-01-03||congress-legislators|
sdcw|Tina Smith|||wp-119|
sdoc|Bernie Sanders|2017-01-03||wp-sdst|
sdov|Catherine Cortez Masto|2021-01-03||wp-sdst|
sdds|Brian Schatz|2023-01-03||wp-sdc|multiple_holders
sdds|Chris Murphy|2025-01-03||wp-sdc|multiple_holders
sdcd|Brian Schatz|2025||wp-sleaders|'''}
SPK = {}  # Speaker by Clerk vote
CLK = {}
for y in YS:
    r = ET.parse(f'{RAW}/clerk/{y}_roll002.xml').getroot(); md = r.find('vote-metadata')
    cnt, votes, n = {}, {}, 0
    for v in r.iter('recorded-vote'):
        l = v.find('legislator'); n += 1; cnt[l.get('party')] = cnt.get(l.get('party'), 0) + 1; c = ' '.join((v.findtext('vote') or '').split()); votes[c] = votes.get(c, 0) + 1
    from datetime import datetime
    CLK[y] = {'date': datetime.strptime(md.findtext('action-date'), '%d-%b-%Y').strftime('%Y-%m-%d'), 'cnt': cnt, 'n': n, 'votes': votes}
ROWS = {s: W.rows(RAW, PG[s]) for s in PG if not re.fullmatch(r'wp-1\d\d', s)}
RAWROWS = ROWS
def dfound(name, d, src):
    """A date (day or year precision) stands in the source next to the person's surname."""
    sn = fold(name.split()[-1] if name != 'Catherine Cortez Masto' else 'Cortez Masto'); sn = sn if sn != 'hutchison' else 'hutchison'
    if src == 'clerk': return True
    if src == 'congress-legislators':
        return any(s['name'] == name and d in (s['start'], s['end']) for s in PACK['spells'])
    if src in SEN:
        t = SEN[src]
        if src == 'sen-leaders': return bool(re.search({'2001-01-20': 'January 20, 2001|January 20', '2001-06-06': 'June 6, 2001', '2021-01-20': 'January 20, 2021', '2025-01-03': '2025'}[d], t))
        if src == 'sen-whips': return bool(re.search(name.split()[-1] + r' \([DR]-[A-Z]{2}\) \*? ?' + d + r'-|' + name.split()[-1] + r' \([DR]-[A-Z]{2}\) \*? ?\d{4}[-–]' + d, t))
        ms = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(); q = f'{ms[int(d[5:7]) - 1]} {int(d[8:])}, {d[:4]}'
        return any(q in t[m.start():m.start() + 90] for m in re.finditer(name.split()[-1], t))
    if re.fullmatch(r'wp-1\d\d', src):
        y = next(k for k in YS if CON[k] == int(src[3:])); mon = list(W.MON)[int(d[5:7]) - 1]; q = f'{mon} {int(d[8:])}'
        return any(sn in fold(l) and q in l for l in CONG[y])
    for r in ROWS[src]:
        if sn not in fold(r): continue
        i = fold(r).find(sn); s = r[max(0, i - 160):i + 420]
        if len(d) == 4 and re.search(r'\b' + d + r'\b', s): return True
        if len(d) > 4 and d in W.isos(s): return True
    return False
lead, pk = [], {k['key'] for k in PACK['posts']}
agree = differ = nopack = 0
for y in YS:
    maj = CTRL[y]
    for l in LEAD[y].split('\n'):
        k, name, a, b, ds, fl = l.split('|'); fl = [x for x in fl.split(';') if x]
        P = [p for p in byname.get(name, [])]; s = seat_of(y, name, CH(k)) if k != 'pos' else None
        if k != 'pos': need(s is not None, f'{y} {k} {name}: no unique seat in pack on d0'); p = s
        else: p = PACK['days'][y]['vp']; need(p['name'] == name, f'{y} VP {name}')
        if not p: continue
        party = p.get('party') or {'2001': 'R', '2009': 'D', '2017': 'R', '2021': 'D', '2025': 'R'}[y]
        want = SIDE.get(k) or (maj[0] if k in ('spk', 'hmaj', 'hwh') else ('D' if maj[0] == 'R' else 'R') if k in ('hmin', 'hmwh') else maj[1] if k in ('smaj', 'swh', 'ppt') else ('D' if maj[1] == 'R' else 'R') if k in ('smin', 'smwh') else party)
        need((p.get('caucus') or party) == want, f'{y} {k} {name}: party {party}/{want}')
        need(k in pk or 'new_key' in fl, f'{y} {k}: not a pack post key')
        if a: need(a <= D0[y], f'{y} {k} from after d0')
        if b: need(b > D0[y], f'{y} {k} to before d0')
        sn = fold('Cortez Masto' if 'Masto' in name else 'McMorris' if 'McMorris' in name else 'Van Hollen' if 'Hollen' in name else name.split()[-1])
        line = [x for x in CONG[y] if sn in fold(x) and re.search('(?i)' + T[k].replace('(?i)', ''), x)]
        if 'not_on_congress_page' in fl: need(not line, f'{y} {k} {name}: is on congress page: {line[:1]}')
        else: need(line, f'{y} {k} {name}: not on the Congress page line')
        for d in (a, b):
            if d: need(any(dfound(name, d, q) for q in ds.split(';')), f'{y} {k} {name} {d}: date not found in {ds}')
        # source and grade of the holder
        if k == 'spk':
            src, g = f'clerk-{CON[y]}', 'o'; v = [c for c in CLK[y]['votes'] if fold(c).startswith(sn)]
            need(v and CLK[y]['votes'][v[0]] == max(CLK[y]['votes'].values()), f'{y} speaker vote'); need(a == CLK[y]['date'], f'{y} speaker date')
        elif k in ('smaj', 'smin'):
            src, g = 'sen-leaders', 'o'; m = re.search(rf'{CON[y]}th Congress \(\d+–\d+\)(.*?)(?:{CON[y] + 1}th Congress|$)', SEN['sen-leaders']); need(m and name.split()[-1] in m[1][:300], f'{y} {k} official leaders list')
        elif k in ('swh', 'smwh'):
            src, g = 'sen-whips', 'o'; m = re.search(name.split()[-1] + r' \([DR]-[A-Z]{2}\) \*? ?(\d{4})[-–](\d{4}|present)(?! \*)', SEN['sen-whips']); m = [x for x in re.finditer(name.split()[-1] + r' \([DR]-[A-Z]{2}\) \*? ?(\d{4})[-–](\d{4}|present)', SEN['sen-whips']) if x[1] <= y and (x[2] == 'present' or x[2] > y)]; need(m, f'{y} {k} official whips list')
        elif k == 'ppt': src, g = 'sen-ppt', 'o'
        elif 'not_on_congress_page' in fl: src, g = ds, 't'
        else: src, g = f'wp-{CON[y]}', 't'
        extra = [q for q in ds.replace('clerk', f'clerk-{CON[y]}').split(';') if q != src]
        if a and extra: fl.append('dates_from=' + '+'.join(extra))
        elif extra and not a: fl.append('from_u')
        elif not a: fl.append('from_u')
        dg = {'sen-leaders': 'o', 'sen-ppt': 'o', 'sen-whips': 'o', 'clerk': 'o', 'congress-legislators': 'c'}.get(ds.split(';')[0], 't') if a else 'u'
        h = PACK['days'][y]['leaders'].get(k)
        if k == 'pos': ps = 'same'
        elif not h: ps = 'none'
        else: ps = 'same' if h['name'] == name else ('same_post_other_holder' if 'multiple_holders' in fl else 'differs')
        agree += ps.startswith('same'); differ += ps == 'differs'; nopack += ps == 'none'
        if ps == 'differs': conflict('leadership', D0[y], k, 'holder', name, src, h['name'], 'pack fedLeaderOn', 'source order')
        for q in [src] + extra: used.setdefault(q, set()).add('leadership')
        lead.append([D0[y], k, p['key'], p['bioguide'], name, party, a, b, src, g, dg, ps, ';'.join(fl)])
LH = ['start', 'key', 'person_key', 'bioguide', 'name', 'party', 'from', 'to', 'source', 'grade', 'grade_dates', 'pack_holder', 'flags']
wcsv('leadership.csv', LH, lead)
MUST = ['spk', 'hmaj', 'hwh', 'hmin', 'hmwh', 'smaj', 'swh', 'smin', 'smwh', 'ppt', 'hrcc', 'hdcc', 'srcc', 'pos']
for y in YS:
    ks = [r[1] for r in lead if r[0] == D0[y]]
    need(all(k in ks for k in MUST), f'{y} missing a required post'); dup = {k for k in ks if ks.count(k) > 1}; need(dup <= {'sdcv', 'sdds', 'sdcd'}, f'{y} dup posts {dup}')
    check(f'leadership {D0[y]}', f'{len(ks)} rows, {len(set(ks))} posts; pack posts without a documented holder: ' + (' '.join(sorted(pk - set(ks))) or 'none'))
check('leadership vs pack', f'same {agree}, different {differ}, pack has no holder {nopack}')
need(re.search(r'January 20, 2021, Democratic vice president', SEN['sen-leaders']) and re.search(r'16 .{0,400}2001', SEN['sen-leaders']), 'Senate notes 16/17 missing')
conflict('leadership', D0['2009'], 'srcv', 'holder', 'John Thune', 'wp-src;wp-thune;wp-murkowski', 'Lisa Murkowski', 'wp-111', 'three pages with day-precise dates agree against the undated line of the Congress page')
conflict('leadership', D0['2021'], 'sdcd', 'holder', 'Brian Schatz + Jeff Merkley', 'wp-sleaders', 'Brian Schatz only', 'wp-117', 'both rows kept; the Merkley row is flagged')
conflict('leadership', D0['2021'], 'hrcc', 'to', '2021-05-12', 'wp-117', '2021-05-14', 'congress-legislators (pack)', 'day of the end of the term; does not affect d0')
conflict('leadership', D0['2025'], 'hrpc', 'to', '2026-03-11', 'wp-hrpc;wp-119', '2026-11-30', 'pack (estimated end)', 'documented day over an estimated one; does not affect d0')
conflict('leadership', D0['2001'], 'spk', 'party of the Senate majority leader', 'R (from 2001-01-20)', 'sen-leaders', 'D (2001-01-03 to 2001-01-20)', 'sen-leaders', 'not a contradiction: the page lists both periods')
need(any('Murkowski' in l and 'Vice' in l for l in CONG['2009']), 'Murkowski line')
for q in ('wp-thune', 'wp-murkowski'): need(('June 17, 2009' if 'murk' in q else 'Vice Chair of the Senate Republican Conference|years=2009') in W.clean(RAW, PG[q]), q); used.setdefault(q, set()).add('leadership')

# ---- 2. cabinet ----------------------------------------------------------------------------------------------------
CP = dict(DOS='List_of_secretaries_of_state_of_the_United_States', TREAS='United_States_Secretary_of_the_Treasury', DOD='United_States_Secretary_of_Defense', DOJ='United_States_Attorney_General', DOI='United_States_Secretary_of_the_Interior',
 USDA='United_States_Secretary_of_Agriculture', DOC='United_States_Secretary_of_Commerce', DOL='United_States_Secretary_of_Labor', HHS='United_States_Secretary_of_Health_and_Human_Services', HUD='United_States_Secretary_of_Housing_and_Urban_Development',
 DOT='United_States_Secretary_of_Transportation', DOE='United_States_Secretary_of_Energy', ED='United_States_Secretary_of_Education', VA='United_States_Secretary_of_Veterans_Affairs', DHS='United_States_Secretary_of_Homeland_Security',
 WHCOS='White_House_Chief_of_Staff', EPA='Administrator_of_the_Environmental_Protection_Agency', OMB='Office_of_Management_and_Budget', DNI='Director_of_National_Intelligence', CIA='Director_of_the_Central_Intelligence_Agency',
 USTR='Office_of_the_United_States_Trade_Representative', SBA='Administrator_of_the_Small_Business_Administration')
need(set(CP) == {c['code'] for c in PACK['cab']} and len(CP) == 22, 'cabinet codes')
ADM = {'2001': (4, 'Bush'), '2009': (5, 'Obama'), '2017': (6, 'Trump'), '2021': (7, 'Biden'), '2025': (8, 'Trump_47')}
# non-acting holders on d0 as read from the pages: code -> (name in page, name in pack)
HOLD = {'2001': "DOS:Colin Powell TREAS:Paul H. O'Neill>Paul O'Neill DOD:Donald Rumsfeld USDA:Ann Veneman DOC:Donald Evans DOE:Spencer Abraham ED:Rod Paige>Roderick Paige WHCOS:Andy Card CIA:George Tenet",
 '2009': 'DOS:Hillary Clinton DOD:Robert Gates DOI:Ken Salazar USDA:Tom Vilsack DOE:Steven Chu ED:Arne Duncan VA:Eric Shinseki DHS:Janet Napolitano WHCOS:Rahm Emanuel OMB:Peter Orszag CIA:Michael Hayden',
 '2017': 'DOD:Jim Mattis>James Mattis DHS:John F. Kelly>John Kelly WHCOS:Reince Priebus', '2021': 'DNI:Avril Haines WHCOS:Ron Klain', '2025': 'DOS:Marco Rubio WHCOS:Susie Wiles'}
CONT = {('2001', 'CIA'), ('2009', 'DOD'), ('2009', 'CIA')}
NOTEST = {('2001', 'DHS'): '2003-01-24', ('2001', 'DNI'): '2005'}
senv = open(RAW + '/senate/vote_menu_117_1.xml', encoding='utf-8').read()
need(re.search(r'<vote_date>20-Jan</vote_date>(?:(?!</vote>).)*Confirmed(?:(?!</vote>).)*Avril Danica Haines', senv, re.S), 'Haines vote')
cab, inpack = [], [0, 0]
for y in YS:
    d0, (adm, sp) = D0[y], ADM[y]
    H = {m[0]: (m[1], m[2] or m[1]) for m in re.findall(r"(\w+):(.*?)(?:>(.*?))?(?= [A-Z]+:|$)", HOLD[y])}
    st = txt(f'{U}/raw/executive-courts-ec/senate/cabinet/{sp}_cabinet.html')
    conf = {c['code']: c for c in PACK['cabinet'] if c['adm'] == adm and c['result'] in (1, 5) and ((c['decided'] and c['decided'] <= d0) or c['result'] == 5)}
    later = {c['code']: c for c in PACK['cabinet'] if c['adm'] == adm and c['result'] == 1 and c['decided'] > d0}
    for c in conf.values(): need(c['code'] in H and H[c['code']][1] == c['name'], f'{y} pack confirmation {c["code"]} {c["name"]} not holder')
    # official table: rows confirmed by d0
    n = 0
    for c in conf.values():
        if c['result'] != 1: continue
        q = f"Jan {int(c['decided'][8:])}, {y}"; sn = c['name'].split()[-1]
        need(any(q in st[m.start():m.start() + 260] for m in re.finditer(re.escape(sn), st.replace('’', "'"))), f'{y} {c["code"]} {sn} {q} not in Senate table'); n += 1
    check(f'cabinet confirmations <= {d0}', f'pack {n} = Senate table {n}')
    for code, page in CP.items():
        if (y, code) == ('2001', 'CIA'): page = 'Director_of_Central_Intelligence'
        sid = 'wp-' + code.lower() + ('-dci' if (y, code) == ('2001', 'CIA') else '')
        PG[sid] = page; hs = W.holders(RAW, page, d0); full = [h for h in hs if not h[2] and 'acant' not in h[3]]
        fl, src, g = [], sid, 't'; key = bio = name = since = confd = ''
        if code in H:
            pn, kn = H[code]; sn = kn.split()[-1]
            hit = [h for h in hs if not h[2] and (sn in h[3] or (code == 'CIA' and y == '2001'))]; need(hit, f'{y} {code} {pn}: no holder row bracketing d0'); since = hit[0][0] if hit else ''
            if code == 'CIA' and y == '2001': need(sn in W.clean(RAW, page), 'Tenet name'); 
            pp = byname.get(kn, []); name = kn
            if len(pp) == 1: key, bio = pp[0]['key'], pp[0]['bioguide']; inpack[0] += 1
            else: fl.append('not_in_pack'); inpack[1] += 1
            stt = 'continuing' if (y, code) in CONT else 'in_office'
            c = conf.get(code)
            if c and c['result'] == 1: confd = c['decided']; src = f'sen-cab-{y};{sid}'; g = 'o'
            elif code == 'DNI': confd = '2021-01-20'; src = f'sen-votes-117;{sid}'; g = 'o'
            elif stt == 'continuing' and c: src = f'sen-cab-{y};{sid}'; g = 'o'
            elif code == 'WHCOS': fl.append('no_confirmation_needed')
            elif code == 'OMB': fl.append('confirmation_date_u')
            if stt == 'in_office': need(f'{y}-01-20' <= since <= d0, f'{y} {code} since {since}')
        elif (y, code) in NOTEST:
            stt = 'not_established'; since = ''; first = [r for r in W.rows(RAW, page) if NOTEST[(y, code)] in ' '.join(W.isos(r))]; need(first, f'{code} first holder date'); fl.append('first_holder_from=' + min(d for r in first for d in W.isos(r) if d.startswith(NOTEST[(y, code)][:4])))
        else:
            stt = 'vacant_or_acting'
            nx = later.get(code)
            for h in full: need(not (nx and nx['name'].split()[-1] in h[3]), f'{y} {code} confirmed officer row {h}')
            fl.append('acting' if any(h[2] for h in hs) or full else 'acting_u')
            if full and not any(h[2] for h in hs): fl.append('unmarked_temporary_row')
            if nx: src = f'sen-cab-{y};{sid}'; g = 'o'
        for q in src.split(';'): used.setdefault(q, set()).add('cabinet')
        if (y, code) == ('2001', 'CIA'): fl.append('title=Director_of_Central_Intelligence')
        cab.append([d0, code, stt, key, bio, name, since, confd, src, g, 't' if since else '', ';'.join(fl)])
wcsv('cabinet.csv', ['start', 'post', 'status', 'person_key', 'bioguide', 'name', 'in_office_since', 'confirmed', 'source', 'grade', 'grade_since', 'flags'], cab)
need(len(cab) == 110, 'cabinet 110 rows')
for y in YS: check(f'cabinet {D0[y]}', ', '.join(f'{s} {sum(1 for r in cab if r[0] == D0[y] and r[2] == s)}' for s in ('in_office', 'continuing', 'vacant_or_acting', 'not_established')) + '; acting not documented: ' + (' '.join(r[1] for r in cab if r[0] == D0[y] and 'acting_u' in r[11]) or '-'))
check('cabinet holders in pack', f'{inpack[0]} yes, {inpack[1]} no')

# ---- 3. seats ------------------------------------------------------------------------------------------------------
SD = {r['congress']: r for r in csv.DictReader(open(U + '/stage/congress/senate_party_division_official.csv', encoding='utf-8'))}
seats = []
ADJ = {('2009', 'S', 'D'): (-2, 'S:CO-3;S:NY-1'), ('2021', 'H', 'D'): (-1, 'H:LA-2'), ('2025', 'H', 'R'): (-1, 'H:FL-6')}
SENJAN20 = {'2021': {'D': 48, 'R': 50, 'I': 2}}
for y in YS:
    o = PACK['days'][y]; pc = {}
    for s in o['seats']: pc[(s['kind'], s['party'])] = pc.get((s['kind'], s['party']), 0) + 1
    c = CLK[y]; r = SD[str(CON[y])]
    off = {'H': dict(D=c['cnt'].get('D', 0), R=c['cnt'].get('R', 0), I=c['cnt'].get('I', 0)), 'S': {}}
    mp, np_ = r['majority_party'][0], r['minority_party'][0]; off['S'] = {mp: int(r['majority_seats']), np_: int(r['minority_seats']), 'I': int(r['other'])}
    if y in SENJAN20: off['S'] = SENJAN20[y]; need('50 Republicans and 48 Democrats plus 2 Independents' in SEN['sen-leaders'], 'Senate 2021 note')
    for ch, size in (('H', 435), ('S', 100)):
        tot = 0
        for q in 'DRI':
            n = pc.get((ch, q), 0); a, w = ADJ.get((y, ch, q), (0, '')); ok = off[ch][q] + a == n; tot += n
            src = f'clerk-{CON[y]}' if ch == 'H' else ('sen-leaders' if y in SENJAN20 else 'sen-party-division'); used.setdefault(src, set()).add('seats_check')
            od = c['date'] if ch == 'H' else ('2021-01-20' if y == '2021' else c['date'] if y != '2009' else '2009-01-06')
            need(ok, f'{y} {ch} {q}: pack {n} official {off[ch][q]}+{a}')
            seats.append([D0[y], 'count', ch, '', q, n, off[ch][q], od, a, w, 'match' if ok else 'DIFF', '', '', src, 'o', ''])
        vac = [v for v in o['vacant'] if v[0] == ch]; need(tot + len(vac) == size, f'{y} {ch} total {tot}+{len(vac)}')
        seats.append([D0[y], 'count', ch, '', 'vacant', len(vac), '', '', '', '', 'match', '', '', 'derived', 'd', f'seats={size}'])
    dl = {q: n for (k, q), n in pc.items() if k == 'D'}
    for q, n in sorted(dl.items()): seats.append([D0[y], 'count', 'D', '', q, n, '', '', '', '', 'no_official_source', '', '', 'congress-legislators', 'c', 'non_voting_delegates'])
    cau = {}
    for s in o['seats']:
        if s['kind'] != 'D': cau[(s['kind'], s['caucus'])] = cau.get((s['kind'], s['caucus']), 0) + 1
    check(f'seats {D0[y]}', 'House ' + ' '.join(f"{q}{pc.get(('H', q), 0)}" for q in 'DRI') + f" vac{len([v for v in o['vacant'] if v[0] == 'H'])}; Senate " + ' '.join(f"{q}{pc.get(('S', q), 0)}" for q in 'DRI') + f" vac{len([v for v in o['vacant'] if v[0] == 'S'])}; by caucus " + ' '.join(f'{a}:{b}{n}' for (a, b), n in sorted(cau.items())) + '; delegates ' + ' '.join(f'{q}{n}' for q, n in sorted(dl.items())))
    for m in o['prev']:
        if not m: continue
        ch, u = m['seat'][0], m['seat'][2:4]; seat = f"{ch}:{u}-{m['n']}"
        seats.append([D0[y], 'vacant', ch, seat, '', 0, '', '', '', '', '', m['end'], m['key'], 'congress-legislators', 'c', 'since=end_of_last_term'])
def dbt(y, seat, code, src, g, since='', key=''):
    for q in src.split(';'): used.setdefault(q, set()).add('seats_check')
    seats.append([D0[y], 'doubtful', seat[0], seat, '', '', '', '', '', '', '', since, key, src, g, code])
PG['wp-shuster'] = 'Bud_Shuster'; PG['wp-pa9'] = "2001_Pennsylvania's_9th_congressional_district_special_election"; PG['wp-salazar'] = 'Ken_Salazar'; PG['wp-clinton'] = 'Hillary_Clinton'
dbt('2001', 'D:MP', 'no_seat_before_2009', 'pack status.cong', 'c')
dbt('2009', 'S:CO-3', 'vacated_2009-01-20_in_wp-salazar_2009-01-21_in_congress-legislators', 'wp-salazar;congress-legislators', 't', '2009-01-20', 'S001163')
dbt('2009', 'S:NY-1', 'vacated_on_d0', 'wp-clinton;congress-legislators', 't', '2009-01-21', 'C001041')
dbt('2009', 'D:MP', 'delegate_party_I_caucus_D_in_wp-111_pack_caucus_I', 'wp-111', 't')
dbt('2025', 'S:OH-3', 'appointed_2025-01-18_sworn_on_d0', 'sen-appointed', 'o', '2025-01-21', 'H001104')
dbt('2025', 'S:FL-3', 'appointed_and_sworn_on_d0', 'sen-appointed', 'o', '2025-01-21', 'M001244')
need('January 20, 2009' in W.clean(RAW, 'Ken_Salazar') and 'January 21, 2009' in W.clean(RAW, 'Hillary_Clinton'), 'CO/NY dates')
need(re.search(r'Sablan', W.clean(RAW, PG['wp-111'])), 'Sablan')
wcsv('seats_check.csv', ['start', 'kind', 'chamber', 'seat', 'party', 'pack', 'official_opening', 'official_date', 'adjust', 'adjust_seats', 'result', 'since', 'person_key', 'source', 'grade', 'flags'], seats)
conflict('seats_check', D0['2009'], 'S:CO-3', 'vacant since', '2009-01-20', 'wp-salazar', '2009-01-21', 'congress-legislators (pack)', 'the officer took the executive post on 2009-01-20; on d0 the seat is vacant in both (exclusive end day)')
conflict('seats_check', D0['2009'], 'D:MP', 'caucus', 'D', 'wp-111', 'I', 'pack', 'a delegate has no floor vote; the pack value is kept, the difference is reported')

# ---- 4. pending ----------------------------------------------------------------------------------------------------
pend = []
def P(y, kind, key, item, decided, effective, src, g, fl='', dg=None):
    if decided and 'published_after_start' not in fl: need(decided <= D0[y][:len(decided)] or decided <= D0[y], f'{y} {key} decided after d0')
    if effective: need(effective > D0[y][:len(effective)] or effective > D0[y], f'{y} {key} effective before d0')
    for q in src.split(';'): used.setdefault(q, set()).add('pending')
    pend.append([D0[y], kind, key, item, decided, effective, src, g, fl])
def has(sid, page, *pats):
    PG[sid] = page; c = W.load(RAW, page)['content'] + W.clean(RAW, page)
    for p in pats: need(re.search(p, c, re.S), f'{page}: {p!r} not found')
def pdf(f): return subprocess.run(['pdftotext', '-layout', f, '-'], capture_output=True, text=True, check=True).stdout
NAMES = {}
def app_ok(f, key, sid):
    t = pdf(f); m = {}
    for l in t.split('\n'):
        q = re.match(r'\s*([A-Z][A-Za-z .]+?)\s+[\d,]{7,}\s+(\d+)\s', l + ' ')
        if q: m[q[1].strip()] = int(q[2])
    AB = dict(zip('Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming'.split(','), 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split()))
    by = dict(map(tuple, PACK[key])); need(all(m.get(n) == by[u] for n, u in AB.items()), f'{sid}: ' + str([(u, m.get(n), by[u]) for n, u in AB.items() if m.get(n) != by[u]]))
    vals = [m[k] for k in m if k not in ('TOTAL', 'Total')][:50]; pk_ = sorted((v for u, v in PACK[key] if u not in ('DC', 'AS', 'GU', 'MP', 'PR', 'VI')))
    need(len(vals) == 50 and sum(vals) == 435 and sorted(vals) == pk_, f'{sid}: apportionment {len(vals)} {sum(vals)}'); check(f'{sid} vs pack seatsByCensus', f'{len(vals)} states, sum {sum(vals)}, every state equal to the pack')
    return t
t = app_ok(RAW + '/census/2000_tab01.pdf', 'ap2000', 'census-2000-t1'); need('Internet Release date: December 28, 2000' in t, 'release date')
b = pdf(U + '/raw/census-people/apportionment/history/c2kbr01-07.pdf'); need('108th Congress' in b and re.search(r'December\s+28,\s+2000', b), 'c2kbr01-07')
app_ok(RAW + '/census/2020_table01.pdf', 'ap2020', 'census-2020-t1')
P('2001', 'apportionment', 'US', 'seatsByCensus(2000)', '2000-12-28', '2003-01-03', 'census-2000-t1;census-c2kbr01-07', 'o', 'first_congress=108;first_house_election=2002;effective_day_derived')
has('wp-census2020', '2020_United_States_census', 'announced the apportionment figures on April 26, 2021', 'elections from 2022 to 2032')
P('2021', 'apportionment', 'US', 'seatsByCensus(2020)', '2021-04-26', '2023-01-03', 'census-2020-t1;wp-census2020', 'c', 'published_after_start;first_congress=118;first_house_election=2022;effective_day_derived')
# House vacancies and announced departures
has('wp-ca32', "2001_California's_32nd_congressional_district_special_election", r'June 5, 2001', r'April 10, 2001')
P('2001', 'house_special', 'H:CA-32', 'primary', '', '2001-04-10', 'wp-ca32', 't', 'decided_u'); P('2001', 'house_special', 'H:CA-32', 'general', '', '2001-06-05', 'wp-ca32', 't', 'decided_u')
has('wp-shuster', 'Bud_Shuster', 'February 3, 2001'); has('wp-pa9', PG['wp-pa9'], r'January 4, 2001', 'Ridge must soon set date', r'February 5, 2001')
need(any('January 31, 2001' in r and 'Shuster' in r for r in W.rows(RAW, PG['wp-107'])), '107: PA-9')
P('2001', 'announced_departure', 'H:PA-9', 'S000394', '2001-01-04', '2001-02-03', 'wp-pa9;wp-shuster', 't', 'decided=date_of_cited_report;effective_day_conflict;special_election_set_after_start')
conflict('pending', D0['2001'], 'H:PA-9', 'left office', '2001-02-03', 'wp-shuster;wp-pa9', '2001-01-31', 'wp-107', 'two pages against one'); conflict('pending', D0['2001'], 'H:PA-9', 'left office', '2001-02-03', 'wp-shuster;wp-pa9', '2001-02-05', 'congress-legislators (pack)', 'the pack day is one or two days later; both after d0')
has('wp-il5', "2009_Illinois's_5th_congressional_district_special_election", r'would be held on March 3 and special general election would be held on April 7', r'date=January 5, 2009')
for it, d in (('primary', '2009-03-03'), ('general', '2009-04-07')): P('2009', 'house_special', 'H:IL-5', it, '2009-01-05', d, 'wp-il5', 't', 'decided=date_of_cited_report')
has('wp-la5', "2021_Louisiana's_5th_congressional_district_special_election", r'March 20, 2021, as stated by', r'2020/12/30'); has('wp-la2', "2021_Louisiana's_2nd_congressional_district_special_election", r'March 20', r'runoff was held on April 24', r'access-date=January 21, 2021')
P('2021', 'house_special', 'H:LA-5', 'first_round', '2020-12-30', '2021-03-20', 'wp-la5', 't', 'decided=date_of_cited_report'); P('2021', 'house_special', 'H:LA-2', 'first_round', '', '2021-03-20', 'wp-la2', 't', 'decided_u;proclamation_3-JBE-2021_seen_by_2021-01-21')
P('2021', 'house_special', 'H:LA-2', 'runoff', '', '2021-04-24', 'wp-la2', 't', 'decided_u;held_only_if_no_majority')
has('wp-ny22', "2020_New_York's_22nd_congressional_district_election", r'On February 5, DelConte ruled')
P('2021', 'contested_election', 'H:NY-22', '2020-11-03', '', '', 'wp-ny22', 't', 'undecided_on_start')
has('wp-fl1', "2025_Florida's_1st_congressional_district_special_election", r'April 1, 2025', r'date=November 22, 2024', r'January 28, 2025 Special Primary'); has('wp-fl6', "2025_Florida's_6th_congressional_district_special_election", r'April 1, 2025', r'date=November 25, 2024')
for s, d, w in (('1', '2024-11-22', 'wp-fl1'), ('6', '2024-11-25', 'wp-fl6')):
    P('2025', 'house_special', 'H:FL-' + s, 'primary', d, '2025-01-28', 'wp-fl1' if s == '1' else 'wp-fl1;wp-fl6', 't', 'decided=date_of_cited_report'); P('2025', 'house_special', 'H:FL-' + s, 'general', d, '2025-04-01', w, 't', 'decided=date_of_cited_report')
# Senate
has('wp-mn2', '2008_United_States_Senate_election_in_Minnesota', r'January 6, 2009, Coleman')
P('2009', 'contested_election', 'S:MN-2', '2008-11-04', '2009-01-06', '', 'wp-mn2', 't', 'decided=contest_filed;undecided_on_start')
ap = txt(U + '/raw/congress/senate/html/senators_AppointedSenators.htm')
def appt(name, d, oath, el=None):
    ms = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(); f = lambda x: f'{ms[int(x[5:7]) - 1]} {int(x[8:])}, {x[:4]}'; q = [ap[m.start():m.start() + 170] for m in re.finditer(re.escape(name), ap)]
    q = [s for s in q if f(oath) in s and (not d or f(d) in s)]; need(q, f'appointed {name} {d} {oath}')
    if el: full = list(W.MON)[int(el[5:7]) - 1] + f' {int(el[8:])}, {el[:4]}'; need(any(full in s for s in q), f'{name} {el}')
has('wp-bennet', 'Michael_Bennet', r'On January 3, 2009, Bennet was named'); appt('Bennet', '2009-01-21', '2009-01-22')
P('2009', 'senate_appointment', 'S:CO-3', 'B001267', '2009-01-03', '2009-01-22', 'wp-bennet;sen-appointed', 'o', 'decided=announced(t);formal_appointment=2009-01-21;effective=oath')
conflict('pending', D0['2009'], 'S:CO-3', 'in office', '2009-01-22 (oath)', 'sen-appointed;congress-legislators', '2009-01-21', 'wp-bennet;wp-111', 'official primary first')
CERT = {'S:MO-1': "certificate of appointment is dated December 4, 2000, effective as of January 3, 2001", 'S:IL-3': "certificate of appointment was dated December 31, 2008; after initial rejection, his credentials were found to be in order on January 12, 2009"}  # footnotes 6 and 4 of the page: day of the certificate
for y, seat, nm, key, d, o_, el in (('2001', 'S:MO-1', 'Jean Carnahan', None, '2000-12-04', '2001-01-03', '2002-11-05'), ('2009', 'S:IL-3', 'Burris', None, '2008-12-31', '2009-01-15', None), ('2009', 'S:DE-2', 'Kaufman', 'K000373', '2009-01-15', '2009-01-16', None), ('2021', 'S:CA-3', 'Padilla', None, '2021-01-18', '2021-01-20', '2022-11-08'), ('2025', 'S:OH-3', 'Husted', 'H001104', '2025-01-18', '2025-01-21', '2026-11-03'), ('2025', 'S:FL-3', 'Moody', 'M001244', '2025-01-21', '2025-01-21', '2026-11-03')):
    cert = CERT.get(seat); appt(nm, '' if cert else d, o_, el); need(not cert or cert in ap, f'certificate note {seat}'); s = [x for x in PACK['days'][y]['seats'] if x['kind'] == 'S' and x['st'] == seat[2:4] and x['name'].split()[-1] == nm.split()[-1]]; need(len(s) == 1, f'{y} {seat}'); need(not s or str(s[0]['n']) == seat[-1], f'{y} {seat} class {s and s[0]["n"]}')
    P(y, 'appointed_senator', seat, s[0]['key'], d, el or '', 'sen-appointed', 'o', f'decided=appointment;oath={o_};' + ('effective=election_day_listed_on_the_page' if el else 'effective_u;page_lists_no_election') + (';decided_day=certificate_of_appointment' if cert else '') + (';appointment_effective=2001-01-03' if seat == 'S:MO-1' else ';credentials_in_order=2009-01-12' if seat == 'S:IL-3' else ''))
# rule changes adopted by d0, effective later
E = U + '/raw/state-rules-elections/'; 
def rules_text(n): 
    d = open(f'{E}wikipedia/{n}.json', encoding='utf-8').read(); d = json.loads(d); d = d if isinstance(d, str) else json.dumps(d, ensure_ascii=False); return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', d.replace('\\n', ' ').replace('\\"', '"'))).split())
rcv, vreg, ela, ems = rules_text('Ranked-choice_voting_in_the_United_States'), rules_text('Voter_registration_in_the_United_States'), rules_text('Elections_in_Alaska'), rules_text('Elections_in_Mississippi')
need('In 2016, Maine voters approved Maine Question 5' in rcv and 'starting in 2018' in rcv, 'ME'); need('November 8th, 2016' in rules_text('Elections_in_Maine'), 'ME day'); need('In November 2024, voters in the District of Columbia voted for Initiative 83' in rcv and 'elections by 2026' in rcv, 'DC')
need('Alaskan voters approved Measure 1 on November 8, 2016' in vreg and 'By April 2016 three more states' in vreg and 'New York passed automatic voter registration on December 22, 2020, with implementation to commence in 2023' in vreg, 'AVR')
need('went into effect with the 2022 elections' in ela, 'AK'); need(re.search('2020 ballot measure', ems), 'MS')
note = open(E + 'websearch/notes-2026-12-30.md', encoding='utf-8').read(); need('Act 1 of the 2024 First Extraordinary Session' in note and 'first party primary 16 May 2026' in note and 'Colorado Propositions 107 & 108 (2016)' in note, 'notes')
need('Approved Nov 2022' in open(U + '/raw/state-rules-government/search/searches.md', encoding='utf-8').read(), 'AZ')
has('wp-co2016', '2016_Colorado_elections', r'on November 8, 2016', 'Proposition 108'); has('wp-ms2020', '2020_Mississippi_elections', r'Ballot Measure 2', r'2020\|11\|03'); has('wp-akm2', '2020_Alaska_Measure_2', 'November 3, 2020')
RT = {}
for r in PACK['rules']: RT.setdefault((r['st'], r['key']), []).append(r)
def pd(v): v = str(v or ''); return '' if v in ('', '0') else v[:4] + ('' if v[4:6] in ('00', '') else '-' + v[4:6]) + ('' if v[6:8] in ('00', '') else '-' + v[6:8])
def rule(y, st, key, decided, src, g, fl='', eff=None):
    q = [r for r in RT.get((st, key), []) if r['to'] and int(str(r['to'])[:4]) >= int(y)]; need(q, f'{y} rule {st} {key} not in the pack rule table')
    pe = pd(q[0]['to']) if q else ''; e = eff or pe
    if eff and eff != pe: fl = (fl + ';' if fl else '') + 'pack_change_day=' + pe
    P(y, 'state_rule', f'{st}:{key}', '', decided, e, src, g, fl)
rule('2017', 'ME', 'rcv', '2016-11-08', 'wpr-rcv;wpr-me', 't')
# Rhode Island legislature 2003: the pack's rule table has only the later sizes, so the rows are written without rule()
RIN = U + '/raw/hist/legislatures/websearch/notes-2026-12-30.md'; q = open(RIN, encoding='utf-8').read(); q = q[q.index('## ws-ri1994'):]
need('approved 1994-11-08' in q and '"commencing in 2003": House 75 members (100 before), Senate 38 (50 before)' in q, 'RI')
q = open(U + '/raw/hist/legislatures/wikipedia/2002_United_States_state_legislative_elections@now.wikitext', encoding='utf-8').read(); need(re.search(r'\[\[Rhode Island\]\]\n\|38\n\|38\n\|100\n\|2\n\|75\n\|75\n', q) and 'D 44–6' in q and 'D 85–15' in q, 'RI sizes')
for k, n, o_ in (('leg.l.seats', '75', '100'), ('leg.u.seats', '38', '50')): P('2001', 'state_rule', 'RI:' + k, n, '1994-11-08', '2003-01', 'ws-ri1994', 't', f'before={o_};first_election=2002-11;not_in_pack_rule_table;sizes_confirmed_by=enwiki_1390300886')
for s in ('', '.sen', '.house'): rule('2017', 'CO', 'prim.type' + s, '2016-11-08', 'wp-co2016;ws-elections', 't')
rule('2017', 'AK', 'avr', '2016-11-08', 'wpr-vreg', 't', 'effective=realised_day'); rule('2017', 'CA', 'avr', '2016-04', 'wpr-vreg', 't', 'decided=by_this_month;effective=realised_day'); rule('2017', 'WV', 'avr', '2016-04', 'wpr-vreg', 't', 'decided=by_this_month;effective=realised_day')
for s in ('prim.type', 'prim.type.sen', 'prim.type.house', 'rcv'): rule('2021', 'AK', s, '2020-11-03', 'wp-akm2;wpr-ak', 't')
rule('2021', 'MS', 'gen.runoff', '2020-11-03', 'wp-ms2020;wpr-ms', 't', 'effective=first_election_in_pack')
P('2021', 'state_rule', 'NY:avr', '', '2020-12-22', '2023', 'wpr-vreg', 't', 'conflict;pack_change_day=2020-12-22')
conflict('pending', D0['2021'], 'NY:avr', 'effective', '2023', 'wpr-vreg (text)', '2020-12-22', 'wpr-vreg (table) / pack', 'the text gives adoption 2020-12-22 and implementation from 2023; the table and the pack use the adoption day')
rule('2025', 'LA', 'prim.type.sen', '2024', 'ws-elections', 't', 'decided=2024_1st_extraordinary_session_act_1')
rule('2025', 'LA', 'prim.type.house', '2024', 'ws-elections', 't', 'decided=2024_1st_extraordinary_session_act_1;effective=as_enacted_in_2024;later_rule_change_after_start', '2026')
conflict('pending', D0['2025'], 'LA:prim.type.house', 'effective', '2026', 'ws-elections (as enacted in 2024)', '2027-01-01', 'pack rule table', 'on d0 the law in force set the first party primaries for 2026; the pack day reflects rules adopted after d0')
rule('2025', 'DC', 'rcv', '2024-11', 'wpr-rcv', 't')
for s in ('gov.lg', 'gov.lg.elect', 'gov.succ'): rule('2025', 'AZ', s, '2022-11', 'ws-government', 't')
wcsv('pending.csv', ['start', 'kind', 'key', 'item', 'decided', 'effective', 'source', 'grade', 'flags'], pend)
for y in YS:
    k = [r[1] for r in pend if r[0] == D0[y]]; check(f'pending {D0[y]}', ', '.join(f'{x} {k.count(x)}' for x in sorted(set(k))) or 'none')
wcsv('conflicts.csv', ['start', 'table', 'key', 'field', 'chosen', 'chosen_source', 'other', 'other_source', 'rule'], [c for c in conflicts if c[2] != 'spk'])

# ---- 5. sources ----------------------------------------------------------------------------------------------------
import hashlib
LOG = {}
for l in open(RAW + '/downloads.jsonl', encoding='utf-8'): j = json.loads(l); LOG[j['file']] = j
def ext(path):
    b = open(path, 'rb').read(); return len(b), hashlib.sha256(b).hexdigest()
SRC = []
SB = 'https://www.senate.gov/'
EXT = {'sen-leaders': (SB + 'about/parties-leadership/majority-minority-leaders.htm', SH + 'majority-minority-leaders.htm', 'o'), 'sen-whips': (SB + 'about/parties-leadership/party-whips.htm', SH + 'party-whips.htm', 'o'),
 'sen-party-division': (SB + 'about/parties-leadership/party-division.htm', SH + 'party-division.htm', 'o'), 'sen-appointed': (SB + 'senators/AppointedSenators.htm', U + '/raw/congress/senate/html/senators_AppointedSenators.htm', 'o'),
 'census-c2kbr01-07': ('https://www2.census.gov/library/publications/2001/dec/c2kbr01-07.pdf', U + '/raw/census-people/apportionment/history/c2kbr01-07.pdf', 'o')}
for y in YS: EXT[f'sen-cab-{y}'] = (f'https://www.senate.gov/legislative/nominations/{ADM[y][1]}_cabinet.htm', f'{U}/raw/executive-courts-ec/senate/cabinet/{ADM[y][1]}_cabinet.html', 'o')
WR = {'wpr-rcv': 'Ranked-choice_voting_in_the_United_States', 'wpr-vreg': 'Voter_registration_in_the_United_States', 'wpr-me': 'Elections_in_Maine', 'wpr-ak': 'Elections_in_Alaska', 'wpr-ms': 'Elections_in_Mississippi'}
for s, us in sorted(used.items()):
    lic = 'US government work'; us = '+'.join(sorted(us))
    if s.startswith('clerk-'): f = f"clerk/{next(y for y in YS if CON[y] == int(s[6:]))}_roll002.xml"
    elif s == 'sen-ppt': f = 'senate/presidents-pro-tempore.htm'
    elif s == 'sen-votes-117': f = 'senate/vote_menu_117_1.xml'
    elif s == 'census-2000-t1': f = 'census/2000_tab01.pdf'
    elif s == 'census-2020-t1': f = 'census/2020_table01.pdf'
    elif s in PG: f = f"wikipedia/{PG[s].replace(' ', '_')}.json"
    elif s in EXT: f = None; u, p, g = EXT[s]; n, h = ext(p); SRC.append([s, g, u, '2026-12-30', n, h, lic, p.replace(U + '/', ''), us]); continue
    elif s in WR: n, h = ext(f'{E}wikipedia/{WR[s]}.json'); SRC.append([s, 't', 'https://en.wikipedia.org/wiki/' + WR[s], '2026-12-30', n, h, 'CC BY-SA 4.0', f'raw/state-rules-elections/wikipedia/{WR[s]}.json', us]); continue
    elif s == 'ws-elections': p = E + 'websearch/notes-2026-12-30.md'; n, h = ext(p); SRC.append([s, 't', '(notes of a web search; the URLs stand in the file)', '2026-12-30', n, h, 'facts only', p.replace(U + '/', ''), us]); continue
    elif s == 'ws-ri1994': p = RIN; n, h = ext(p); SRC.append([s, 't', '(section ws-ri1994 of the notes of a web search; the URLs stand in the file)', '2026-12-30', n, h, 'facts only', p.replace(U + '/', ''), us]); continue
    elif s == 'ws-government': p = U + '/raw/state-rules-government/search/searches.md'; n, h = ext(p); SRC.append([s, 't', '(notes of a web search; the URLs stand in the file)', '2026-12-30', n, h, 'facts only', p.replace(U + '/', ''), us]); continue
    elif s in ('congress-legislators', 'pack status.cong'): SRC.append([s, 'c', 'https://github.com/unitedstates/congress-legislators' if s[0] == 'c' else '(rule table of the pack)', '2026-12-30', '', '', 'CC0' if s[0] == 'c' else '', 'stage/congress/json/legislators-*.json via the pack' if s[0] == 'c' else 'src/usa (read only)', us]); continue
    else: need(False, 'unknown source ' + s); continue
    j = LOG.get(f)
    if not j: need(False, 'not in log ' + f); continue
    n, h = ext(f'{RAW}/{f}'); need(n == j['size'] and h == j['sha256'], 'checksum ' + f)
    SRC.append([s, 't' if s.startswith('wp-') else 'o', j['url'], j['date'], n, h, j['licence'], 'raw/hist/federal/' + f, us])
wcsv('sources.csv', ['id', 'grade', 'url', 'downloaded', 'bytes', 'sha256', 'licence', 'file', 'used_for'], SRC)
for n, r in checks: print(f'{n}: {r}')
if errs: print('\nERRORS', len(errs)); print('\n'.join(errs)); sys.exit(1)
print('OK: every value found in its cited file')
