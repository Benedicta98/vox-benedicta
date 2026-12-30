#!/usr/bin/env python3
"""Population Estimates Program (Vintage 2026 states, Vintage 2025 counties/places/characteristics)
and historical series -> tidy CSV.

Usage: python3 -I parse_popest.py <raw_dir (…/raw/census-people)> <stage_dir>
"""
import csv, os, re, sys, collections

RAW, OUT = sys.argv[1], sys.argv[2]
P = os.path.join(RAW, 'popest')
os.makedirs(OUT, exist_ok=True)

def rd(path, enc='latin-1'):
    with open(path, encoding=enc, newline='') as f:
        yield from csv.DictReader(f)

def wr(name, header, rows):
    with open(os.path.join(OUT, name), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(header); n = 0
        for r in rows:
            w.writerow(r); n += 1
    print('%-40s %7d rows' % (name, n))

# ---------------------------------------------------------------- states, Vintage 2026
def states():
    yrs = range(2020, 2027)
    comp = ['BIRTHS', 'DEATHS', 'NATURALCHG', 'INTERNATIONALMIG', 'DOMESTICMIG', 'NETMIG']
    hdr = ['sumlev', 'state_fips', 'name', 'base2020'] + ['pop%d' % y for y in yrs] + \
          ['%s%d' % (c.lower(), y) for c in comp for y in range(2021, 2027)]
    rows = []
    for r in rd(os.path.join(P, '2020-2026/state/totals/NST-EST2026-ALLDATA.csv')):
        rows.append([r['SUMLEV'], r['STATE'], r['NAME'], r['ESTIMATESBASE2020']] +
                    [r['POPESTIMATE%d' % y] for y in yrs] +
                    [r.get('%s%d' % (c, y), '') for c in comp for y in range(2021, 2027)])
    wr('popest_state_2020_2026.csv', hdr, rows)

# ---------------------------------------------------------------- counties, Vintage 2025
def counties():
    yrs = range(2020, 2026)
    comp = ['BIRTHS', 'DEATHS', 'INTERNATIONALMIG', 'DOMESTICMIG']
    hdr = ['fips', 'state_name', 'name', 'base2020'] + ['pop%d' % y for y in yrs] + \
          ['%s_2020_2025' % c.lower() for c in comp] + ['%s2025' % c.lower() for c in comp] + ['gq2025']
    rows = []
    for r in rd(os.path.join(P, '2020-2025/counties/totals/co-est2025-alldata.csv')):
        if r['SUMLEV'] != '050':
            continue
        rows.append([r['STATE'] + r['COUNTY'], r['STNAME'], r['CTYNAME'], r['ESTIMATESBASE2020']] +
                    [r['POPESTIMATE%d' % y] for y in yrs] +
                    [sum(int(r['%s%d' % (c, y)]) for y in yrs) for c in comp] +
                    [r['%s2025' % c] for c in comp] + [r['GQESTIMATES2025']])
    wr('popest_county_2020_2025.csv', hdr, rows)

# ---------------------------------------------------------------- places and MCDs, Vintage 2025
def places():
    yrs = range(2020, 2026)
    src = list(rd(os.path.join(P, '2020-2025/cities/totals/sub-est2025.csv')))
    parts = collections.defaultdict(list)   # (state, place) -> [(pop2025, county)]
    for r in src:
        if r['SUMLEV'] == '157' and r['PLACE'] not in ('99990', '00000'):
            parts[(r['STATE'], r['PLACE'])].append((int(r['POPESTIMATE2025']), r['COUNTY']))
    hdr = ['sumlev', 'geoid', 'state_fips', 'name', 'state_name', 'funcstat', 'primary_county_fips', 'n_counties',
           'base2020'] + ['pop%d' % y for y in yrs]
    rows = []
    for r in src:
        if r['SUMLEV'] in ('162', '170'):
            code = r['PLACE'] if r['SUMLEV'] == '162' else r['CONCIT']
            pp = sorted(parts.get((r['STATE'], r['PLACE']), []), reverse=True)
            rows.append([r['SUMLEV'], r['STATE'] + code, r['STATE'], r['NAME'], r['STNAME'], r['FUNCSTAT'],
                         (r['STATE'] + pp[0][1]) if pp else '', len(pp), r['ESTIMATESBASE2020']] +
                        [r['POPESTIMATE%d' % y] for y in yrs])
    wr('popest_place_2020_2025.csv', hdr, rows)
    hdr = ['geoid', 'county_fips', 'name', 'state_name', 'funcstat', 'base2020'] + ['pop%d' % y for y in yrs]
    wr('popest_mcd_2020_2025.csv', hdr,
       ([r['STATE'] + r['COUNTY'] + r['COUSUB'], r['STATE'] + r['COUNTY'], r['NAME'], r['STNAME'], r['FUNCSTAT'],
         r['ESTIMATESBASE2020']] + [r['POPESTIMATE%d' % y] for y in yrs] for r in src if r['SUMLEV'] == '061'))

# ---------------------------------------------------------------- county age/sex and race, Vintage 2025
def county_chars():
    cols = ['POPESTIMATE', 'POPEST_MALE', 'UNDER5_TOT', 'AGE513_TOT', 'AGE1417_TOT', 'AGE1824_TOT', 'AGE2544_TOT',
            'AGE4564_TOT', 'AGE65PLUS_TOT', 'AGE85PLUS_TOT', 'AGE18PLUS_TOT', 'MEDIAN_AGE_TOT']
    rows = []
    for fn, st in (('cc-est2025-agesex-all.csv', None), ('cc-est2025-agesex-72.csv', '72')):
        src = list(rd(os.path.join(P, '2020-2025/counties/asrh', fn)))
        ymax = max(int(r['YEAR']) for r in src)
        for r in src:
            if int(r['YEAR']) == ymax:
                fips = (r['STATE'] + r['COUNTY']) if st is None else st + r['MUNICIPIO']
                rows.append([fips, r.get('CTYNAME') or r.get('NAME'), ymax] + [r[c] for c in cols])
    wr('popest_county_agesex_2025.csv', ['fips', 'name', 'year_code'] + [c.lower() for c in cols], rows)
    grp = [('nh_white', 'NHWA'), ('nh_black', 'NHBA'), ('nh_aian', 'NHIA'), ('nh_asian', 'NHAA'), ('nh_nhpi', 'NHNA'),
           ('nh_multi', 'NHTOM'), ('hispanic', 'H')]
    rows = []
    with open(os.path.join(P, '2020-2025/counties/asrh/cc-est2025-alldata.csv'), encoding='latin-1', newline='') as f:
        for r in csv.DictReader(f):
            if r['AGEGRP'] == '0' and r['YEAR'] in ('1', '7'):
                rows.append([r['STATE'] + r['COUNTY'], r['CTYNAME'], r['YEAR'], r['TOT_POP']] +
                            [int(r[c + '_MALE']) + int(r[c + '_FEMALE']) for _, c in grp])
    wr('popest_county_race_2020base_2025.csv', ['fips', 'name', 'year_code', 'pop'] + [g for g, _ in grp], rows)

# ---------------------------------------------------------------- state single-year age x sex, and race x age band
def state_chars():
    src = os.path.join(P, '2020-2025/state/asrh/sc-est2025-alldata6.csv')
    age = collections.defaultdict(int); race = collections.defaultdict(int)
    names = {}
    RG = {1: 'white', 2: 'black', 3: 'aian', 4: 'asian', 5: 'nhpi', 6: 'multi'}
    with open(src, encoding='latin-1', newline='') as f:
        for r in csv.DictReader(f):
            if r['SUMLEV'] != '040':
                continue
            names[r['STATE']] = r['NAME']
            v = int(r['POPESTIMATE2025']); a = int(r['AGE'])
            if r['ORIGIN'] == '0' and r['SEX'] in ('1', '2'):
                age[(r['STATE'], r['SEX'], a)] += v
            if r['SEX'] == '0' and r['ORIGIN'] in ('1', '2'):
                g = 'hispanic' if r['ORIGIN'] == '2' else 'nh_' + RG[int(r['RACE'])]
                race[(r['STATE'], g, min(a // 5, 17))] += v
    wr('popest_state_age_sex_2025.csv', ['state_fips', 'name', 'sex(1=m,2=f)', 'age(85=85+)', 'pop2025'],
       ([s, names[s], x, a, v] for (s, x, a), v in sorted(age.items())))
    wr('popest_state_race_ageband_2025.csv', ['state_fips', 'name', 'group', 'ageband5(0=0-4..17=85+)', 'pop2025'],
       ([s, names[s], g, b, v] for (s, g, b), v in sorted(race.items())))

# ---------------------------------------------------------------- state history 1900-2026 (long)
ABBR = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split()
FIPS = '01 02 04 05 06 08 09 10 11 12 13 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36 37 38 39 40 41 42 44 45 46 47 48 49 50 51 53 54 55 56'.split()
A2F = dict(zip(ABBR, FIPS)); A2F['US'] = '00'; A2F['U.S.'] = '00'
NAMES = {}

def state_history():
    out = []
    H = os.path.join(P, 'history/state')
    num = lambda s: int(s.replace(',', ''))
    # 1900-1949: thousands, header line of bare years
    for fn in ('st0009ts', 'st1019ts_v2', 'st2029ts', 'st3039ts', 'st4049ts'):
        cols = None
        for line in open(os.path.join(H, fn + '.txt'), encoding='latin-1'):
            t = line.split()
            if len(t) >= 3 and all(re.fullmatch(r'19\d\d', x) for x in t):
                cols = [int(x) for x in t]
            elif cols and t and t[0] in A2F and len(t) == len(cols) + 1:
                for y, v in zip(cols, t[1:]):
                    out.append([A2F[t[0]], t[0].replace('.', ''), y, 'estimate_jul1', num(v) * 1000, fn])
    # 1950-1969: thousands, explicit column layout (headers span several lines)
    lay = {'st5060ts': [[('census_apr1', 1950)] + [('estimate_jul1', y) for y in range(1950, 1955)],
                        [('estimate_jul1', y) for y in range(1955, 1960)] + [('census_apr1', 1960)]],
           'st6070ts': [[('census_apr1', 1960)] + [('estimate_jul1', y) for y in range(1960, 1965)],
                        [('estimate_jul1', y) for y in range(1965, 1970)] + [('census_apr1', 1970)]]}
    for fn, blocks in lay.items():
        b = -1
        for line in open(os.path.join(H, fn + '.txt'), encoding='latin-1'):
            t = line.split()
            if t and t[0] == 'U.S.' and len(t) == 7:
                b += 1
            if b >= 0 and t and t[0] in A2F and len(t) == 7:
                for (kind, y), v in zip(blocks[b], t[1:]):
                    out.append([A2F[t[0]], t[0].replace('.', ''), y, kind, num(v) * 1000, fn])
    # 1970-1989: persons
    lay = {'st7080ts': [[('census_apr1', 1970)] + [('estimate_jul1', y) for y in range(1971, 1976)],
                        [('estimate_jul1', y) for y in range(1976, 1980)] + [('census_apr1', 1980)]],
           'st8090ts': [[('census_apr1', 1980)] + [('estimate_jul1', y) for y in range(1981, 1985)],
                        [('estimate_jul1', y) for y in range(1985, 1990)] + [('census_apr1', 1990)]]}
    for fn, blocks in lay.items():
        b = -1
        for line in open(os.path.join(H, fn + '.txt'), encoding='latin-1'):
            t = line.split()
            if t and t[0].isdigit() and len(t) > 1 and t[1] in A2F:
                t = t[1:]
            if t and (t[0] in ('AL',) or (t[0] == 'US' and fn == 'st8090ts')) and b < 1 and all(x.isdigit() for x in t[1:]):
                if t[0] == 'US' or fn == 'st7080ts':
                    b += 1
            if b >= 0 and t and t[0] in A2F and len(t) == len(blocks[b]) + 1 and all(x.isdigit() for x in t[1:]):
                for (kind, y), v in zip(blocks[b], t[1:]):
                    out.append([A2F[t[0]], t[0], y, kind, int(v), fn])
    # 1990-1999 (postcensal Vintage 1999 state file: names, two blocks)
    full = {}
    for r in rd(os.path.join(P, '2020-2026/state/totals/NST-EST2026-ALLDATA.csv')):
        if r['SUMLEV'] in ('010', '040'):
            full[r['NAME']] = r['STATE'] if r['SUMLEV'] == '040' else '00'
            NAMES[r['STATE'] if r['SUMLEV'] == '040' else '00'] = r['NAME']
    F2A = {v: k for k, v in A2F.items() if k != 'U.S.'}
    cols = None
    for line in open(os.path.join(H, 'st-99-03.txt'), encoding='latin-1'):
        hd = re.findall(r'(\d)/1/(\d\d)', line)
        if len(hd) >= 4:
            cols = [('census_apr1_base' if m == '4' else 'estimate_jul1', 1900 + int(y)) for m, y in hd]
            continue
        m = re.match(r'\s*\d+\s+(.*?)\s{2,}([\d\s]+)$', line.rstrip())
        if cols and m and m.group(1).strip() in full:
            vals = m.group(2).split()
            if len(vals) == len(cols):
                f = full[m.group(1).strip()]
                for (kind, y), v in zip(cols, vals):
                    out.append([f, F2A.get(f, ''), y, kind, int(v), 'st-99-03'])
    # 2000-2009 intercensal, 2010-2019 Vintage 2020, 2020-2026 Vintage 2026
    for r in rd(os.path.join(P, 'history/county/co-est00int-tot.csv')):
        if r['SUMLEV'] == '40':
            f = '%02d' % int(r['STATE'])
            out.append([f, F2A.get(f, ''), 2000, 'census_apr1_base', int(r['ESTIMATESBASE2000']), 'co-est00int-tot'])
            for y in range(2000, 2010):
                out.append([f, F2A.get(f, ''), y, 'estimate_jul1', int(r['POPESTIMATE%d' % y]), 'co-est00int-tot'])
    for y in range(2000, 2010):
        tot = sum(r[4] for r in out if r[2] == y and r[3] == 'estimate_jul1' and r[5] == 'co-est00int-tot')
        out.append(['00', 'US', y, 'estimate_jul1', tot, 'co-est00int-tot (sum of 50 states + DC)'])
    for r in rd(os.path.join(P, 'history/state/nst-est2020-alldata.csv')):
        if r['SUMLEV'] in ('010', '040'):
            f = r['STATE'] if r['SUMLEV'] == '040' else '00'
            out.append([f, F2A.get(f, 'PR' if f == '72' else ''), 2010, 'census_apr1', int(r['CENSUS2010POP']), 'nst-est2020-alldata'])
            for y in range(2010, 2020):
                out.append([f, F2A.get(f, 'PR' if f == '72' else ''), y, 'estimate_jul1', int(r['POPESTIMATE%d' % y]), 'nst-est2020-alldata'])
    for r in rd(os.path.join(P, '2020-2026/state/totals/NST-EST2026-ALLDATA.csv')):
        if r['SUMLEV'] in ('010', '040'):
            f = r['STATE'] if r['SUMLEV'] == '040' else '00'
            out.append([f, F2A.get(f, 'PR' if f == '72' else ''), 2020, 'census_apr1_base', int(r['ESTIMATESBASE2020']), 'NST-EST2026-ALLDATA'])
            for y in range(2020, 2027):
                out.append([f, F2A.get(f, 'PR' if f == '72' else ''), y, 'estimate_jul1', int(r['POPESTIMATE%d' % y]), 'NST-EST2026-ALLDATA'])
    out.sort(key=lambda r: (r[0], r[2], r[3]))
    wr('popest_state_history_1900_2026.csv', ['state_fips', 'usps', 'year', 'kind', 'population', 'source_file'], out)

# ---------------------------------------------------------------- county decennial anchors 1970-2020
def county_history():
    d = collections.defaultdict(dict); nm = {}
    H = os.path.join(P, 'history/county')
    for fn, col in (('e7079co.txt', 'census1970'), ('e8089co.txt', 'census1980')):
        seen = set(); pend = None
        for line in open(os.path.join(H, fn), encoding='latin-1'):
            m = re.match(r'(\d{5}) (.+?)\s+(\d+)(?:\s+\d+){3,}\s*$', line)
            if not m and pend:                  # long names wrap: numbers follow on the next line
                m2 = re.match(r'\s+(.+?)\s+(\d+)(?:\s+\d+){3,}\s*$', line)
                if m2:
                    m = re.match(r'(\d{5}) (.+?)\s+(\d+)$', '%s %s %s %s' % (pend[0], pend[1], m2.group(1), m2.group(2)))
                pend = None
            if not m:
                mp = re.match(r'(\d{5}) (\D+?)\s*$', line)
                pend = (mp.group(1), mp.group(2)) if mp else None
                continue
            if m.group(1) not in seen and not m.group(1).endswith('000'):
                seen.add(m.group(1))            # first block holds the census column
                d[m.group(1)][col] = int(m.group(3)); nm.setdefault(m.group(1), m.group(2).strip())
    for line in open(os.path.join(H, '99c8_00.txt'), encoding='latin-1'):
        # block 1 = total population; columns 7/1/1999 ... 7/1/1990, then the 4/1/1990 estimates base.
        # Two rows (49041, 50027) carry corrupt bytes in the 1994 column in the source, so only the first
        # and the last numeric column are read.
        m = re.match(r'1  (\d{5})\s+([\d,]+)\s.*\s([\d,]+)\s+([A-Za-z].*)$', line.rstrip())
        if m:
            f = m.group(1)
            d[f]['base1990'] = int(m.group(3).replace(',', '')); d[f]['est1999'] = int(m.group(2).replace(',', ''))
            nm[f] = m.group(4).strip()
    for r in rd(os.path.join(H, 'co-est00int-tot.csv')):
        if r['SUMLEV'] == '50':
            f = '%02d%03d' % (int(r['STATE']), int(r['COUNTY']))
            d[f]['base2000'] = int(r['ESTIMATESBASE2000']); d[f]['census2010'] = int(r['CENSUS2010POP']); nm[f] = r['CTYNAME']
    for r in rd(os.path.join(H, 'co-est2020-alldata.csv')):
        if r['SUMLEV'] == '050':
            f = r['STATE'] + r['COUNTY']
            if r['CENSUS2010POP'].isdigit():
                d[f]['census2010'] = int(r['CENSUS2010POP'])
            d[f]['est2019'] = int(r['POPESTIMATE2019']); nm[f] = r['CTYNAME']
    for r in rd(os.path.join(P, '2020-2025/counties/totals/co-est2025-alldata.csv')):
        if r['SUMLEV'] == '050':
            f = r['STATE'] + r['COUNTY']
            d[f]['base2020'] = int(r['ESTIMATESBASE2020']); d[f]['est2025'] = int(r['POPESTIMATE2025']); nm[f] = r['CTYNAME']
    cols = ['census1970', 'census1980', 'base1990', 'est1999', 'base2000', 'census2010', 'est2019', 'base2020', 'est2025']
    wr('popest_county_history_1970_2025.csv', ['fips', 'name_latest_file'] + cols,
       ([f, nm.get(f, '')] + [d[f].get(c, '') for c in cols] for f in sorted(d)))

# ---------------------------------------------------------------- county race/Hispanic origin, 2000 and 2010
def county_race_history():
    RG = {'1': 'nh_white', '2': 'nh_black', '3': 'nh_aian', '4': 'nh_asian', '5': 'nh_nhpi', '6': 'nh_multi'}
    d = collections.defaultdict(dict); nm = {}
    for r in rd(os.path.join(P, 'history/county/co-est00int-sexracehisp.csv')):
        if r['SUMLEV'] != '050' or r['SEX'] != '0':
            continue
        f = r['STATE'] + r['COUNTY']; nm[f] = r['CTYNAME']
        key = 'pop' if (r['ORIGIN'], r['RACE']) == ('0', '0') else 'hispanic' if (r['ORIGIN'], r['RACE']) == ('2', '0') \
            else RG[r['RACE']] if r['ORIGIN'] == '1' and r['RACE'] in RG else None
        if key:
            d[(f, 2000)][key] = r['ESTIMATESBASE2000']; d[(f, 2010)][key] = r['CENSUS2010POP']
    cols = ['pop', 'nh_white', 'nh_black', 'nh_aian', 'nh_asian', 'nh_nhpi', 'nh_multi', 'hispanic']
    wr('popest_county_race_2000_2010.csv', ['fips', 'name', 'year'] + cols,
       ([f, nm[f], y] + [v.get(c, '') for c in cols] for (f, y), v in sorted(d.items())))

for fn in (states, counties, places, county_chars, state_chars, state_history, county_history, county_race_history):
    fn()
