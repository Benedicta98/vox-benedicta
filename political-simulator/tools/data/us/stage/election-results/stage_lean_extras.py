#!/usr/bin/env python3
# Extra stage tables for the `lean` builder (tools/data/us/build-lean.mjs). Python standard library only; run with -I.
#
# usage: python3 -I stage_lean_extras.py <raw dir> <stage dir>
#   <raw dir>   = .../us/raw      (reads election-results/, census-people/dec2020/pl/ak2020.pl.zip, census-geo/codes, census-geo/rel2020)
#   <stage dir> = .../us/stage    (reads census-people/dec2020_pl_cousub.csv and acs5_2024_cousub.csv; writes election-results/lean_*.csv)
#
# Writes (all sorted, deterministic):
#   lean_ak_hd_results.csv            Alaska presidential returns by state house district: 2016 (MEDSL county file, academic),
#                                     2020 and 2024 (tonmcg media-scraped files, tertiary). plan = 2013 (elections 2014-2020) or 2022.
#   lean_ak_borough_hd2013_pop2020.csv 2020 census block population of every (borough, 2013-plan house district) pair, from the
#                                     P.L. 94-171 geographic header (field SLDL18); used to allocate 2016/2020 district returns to boroughs.
#   lean_dc_wards_2024.csv            District of Columbia 2024 presidential returns by ward (tonmcg, tertiary).
#   lean_ct_town_xwalk.csv            Connecticut towns: old county (2020 codes), planning region (2022 codes), 2020 population, 18+ and
#                                     land area (P.L. 94-171), and the ACS 5-year 2020-2024 counts the partisan model uses (town level).
#   lean_sld2024_blockpop.csv         2020 block population of the 2024-vintage legislative districts (the vintage of ACS 2020-2024),
#                                     to detect districts whose lines differ from the 2026 vintage used by the faces.
#   lean_state_total_valid_2000.csv   2000 presidential election, valid ballots per state from the MEDSL state file: the sum of the candidate
#                                     rows without blank/void rows. The staged state table carries max(totalvotes field, sum of rows),
#                                     which has a typo for Nebraska (967019 for 697019) and counts blank ballots in MA, NV and NY.
import csv, io, os, re, sys, zipfile, collections

RAW, STG = sys.argv[1], sys.argv[2]
ER = os.path.join(RAW, 'election-results')
OUT = os.path.join(STG, 'election-results')

def wr(name, header, rows):
    with open(os.path.join(OUT, name), 'w', newline='', encoding='utf8') as fh:
        w = csv.writer(fh, lineterminator='\n'); w.writerow(header); w.writerows(rows)
    print(name, len(rows))

# ---------- Alaska: returns by state house district
ak = []
agg = collections.defaultdict(lambda: [0, 0, 0])
with open(os.path.join(ER, 'medsl-github', 'county-returns_countypres_2000-2016.csv'), encoding='utf8', errors='replace') as fh:
    for r in csv.DictReader(fh):
        if r['state_po'] != 'AK' or r['year'] != '2016': continue
        f = r['FIPS'].strip()
        if f in ('', 'NA'): continue
        hd = int(float(f)) % 100          # MEDSL codes Alaska election districts as 2701..2740 (2000: same pattern)
        v = 0 if r['candidatevotes'] in ('NA', '') else int(float(r['candidatevotes']))
        a = agg[hd]; p = r['party'].lower()
        if p == 'democrat': a[0] += v
        elif p == 'republican': a[1] += v
        if r['totalvotes'] not in ('NA', ''): a[2] = int(float(r['totalvotes']))
for hd in sorted(agg): ak.append([2016, 2013, hd] + agg[hd] + ['MEDSL'])
for year, plan in ((2020, 2013), (2024, 2022)):
    with open(os.path.join(ER, 'github-other', 'tonmcg_%d_US_County_Level_Presidential_Results.csv' % year), encoding='utf8') as fh:
        rows = [r for r in csv.DictReader(fh) if r['county_fips'].zfill(5)[:2] == '02']
    for r in sorted(rows, key=lambda r: int(r['county_fips']) % 100):
        hd = int(r['county_fips']) % 100  # 2020: pseudo-FIPS 029xx, 2024: 020xx; the name says "District n" / "State House District n"
        assert r['county_name'].split()[-1] == str(hd), r
        ak.append([year, plan, hd, int(float(r['votes_dem'])), int(float(r['votes_gop'])), int(float(r['total_votes'])), 'tonmcg'])
for y in (2016, 2020, 2024): assert sum(1 for a in ak if a[0] == y) == 40, y
wr('lean_ak_hd_results.csv', ['year', 'plan', 'hd', 'dem', 'rep', 'total', 'source'], ak)

# ---------- Alaska: 2020 blocks by (borough, 2013-plan house district)
pop = collections.Counter(); blocks = collections.Counter()
with zipfile.ZipFile(os.path.join(RAW, 'census-people', 'dec2020', 'pl', 'ak2020.pl.zip')) as z:
    with z.open('akgeo2020.pl') as f:
        for line in io.TextIOWrapper(f, encoding='latin-1'):
            p = line.rstrip('\n').split('|')
            if p[2] != '750': continue      # SUMLEV 750 = census block
            k = ('02' + p[14], p[72])       # COUNTY, SLDL18 (state legislative district, lower chamber, 2018 vintage = 2013 plan)
            pop[k] += int(p[90]); blocks[k] += 1   # POP100
assert sum(pop.values()) == 733391, sum(pop.values())
assert len({k[1] for k in pop}) == 40
wr('lean_ak_borough_hd2013_pop2020.csv', ['county', 'hd', 'pop2020', 'blocks'], [[c, int(h), pop[(c, h)], blocks[(c, h)]] for (c, h) in sorted(pop)])

# ---------- District of Columbia: 2024 returns by ward
dc = []
with open(os.path.join(ER, 'github-other', 'tonmcg_2024_US_County_Level_Presidential_Results.csv'), encoding='utf8') as fh:
    for r in csv.DictReader(fh):
        if r['state_name'] == 'District of Columbia':
            assert r['county_name'].startswith('Ward '), r
            dc.append([int(r['county_name'].split()[1]), int(float(r['votes_dem'])), int(float(r['votes_gop'])), int(float(r['total_votes'])), 'tonmcg'])
dc.sort(); assert [d[0] for d in dc] == list(range(1, 9))
wr('lean_dc_wards_2024.csv', ['ward', 'dem', 'rep', 'total', 'source'], dc)

# ---------- Connecticut: town -> old county, planning region, 2020 population, ACS 2020-2024 profile counts
town = {}
with open(os.path.join(STG, 'census-people', 'dec2020_pl_cousub.csv'), encoding='utf8') as fh:
    for r in csv.DictReader(fh):
        if r['geoid'][:2] == '09': town[r['geoid']] = (int(r['pop']), int(r['vap']), int(r['arealand_m2']))
acs = {}
with open(os.path.join(STG, 'census-people', 'acs5_2024_cousub.csv'), encoding='utf8') as fh:
    for r in csv.DictReader(fh):
        if r['geoid'][:2] == '09':   # ACS 2020-2024 codes Connecticut towns under the planning regions: 09 + region + town
            acs[r['geoid']] = [int(r['pop']), int(r['edu_pop25']), int(r['edu_ba']) + int(r['edu_grad']), int(r['nh_black']), int(r['hispanic']),
                               int(r['nh_asian']), int(r['nh_aian']), int(r['age_65_74']) + int(r['age_75p']), r['med_hh_income'], r['per_capita_income']]
ct = []
with open(os.path.join(RAW, 'census-geo', 'codes', 'ct_cou_to_cousub_crosswalk.txt'), encoding='utf-8-sig') as fh:
    for line in fh:
        p = line.rstrip('\n').split('|')
        if len(p) != 13 or p[0] != '09': continue      # the header is spread over several lines
        if p[5] == '00000': continue                   # "county subdivisions not defined" (water)
        old = p[6]; new = '09' + p[3] + p[5]; assert old in town and new in acs, (old, new)
        ct.append([old, p[8], '09' + p[1], '09' + p[3]] + list(town[old]) + acs[new])
ct.sort()
assert len(ct) == 169 and sum(t[4] for t in ct) == 3605944, (len(ct), sum(t[4] for t in ct))
wr('lean_ct_town_xwalk.csv', ['cousub', 'name', 'old_county', 'planning_region', 'pop2020', 'vap2020', 'aland_m2', 'acs_pop', 'edu_pop25', 'edu_ba_plus',
                              'nh_black', 'hispanic', 'nh_asian', 'nh_aian', 'age65p', 'med_hh_income', 'per_capita_income'], ct)

# ---------- 2020 block population of the 2024-vintage legislative districts
sld = []
for kind, fn in (('sldl', 'SLDL2024_UR_POPAREA.txt'), ('sldu', 'SLDU2024_UR_POPAREA.txt')):
    with open(os.path.join(RAW, 'census-geo', 'rel2020', fn), encoding='utf-8-sig') as fh:
        rd = csv.reader(fh); next(rd)
        for r in rd: sld.append([kind, r[0], int(r[1])])
sld.sort()
wr('lean_sld2024_blockpop.csv', ['kind', 'geoid', 'pop2020'], sld)

# ---------- MEDSL state file, 2000: valid ballots per state = sum of candidate rows without blank/void rows
# (rows labelled "Blank Vote", "Blank Vote/Scattering", "Over Vote"; the same rule as tools/data/us/build-elections.mjs)
BLANK = re.compile(r'^(Blank Vote|Blank Vote/Scattering|Over Vote)$', re.I)
tv = collections.defaultdict(int); allsum = collections.Counter(); blank = collections.Counter()
with open(os.path.join(ER, 'medsl-github', 'constituency-returns_1976-2016-president.csv'), encoding='utf8', errors='replace') as fh:
    for r in csv.DictReader(fh):
        if r['year'] != '2000': continue
        st = r['state_po']; v = int(r['candidatevotes']) if r['candidatevotes'].isdigit() else 0
        allsum[st] += v; tv[st] = max(tv[st], int(r['totalvotes']))
        if BLANK.match(r['candidate'].strip()): blank[st] += v
assert len(allsum) == 51, len(allsum)
wr('lean_state_total_valid_2000.csv', ['year', 'state', 'total_staged', 'total_valid'],
   [[2000, st, max(tv[st], allsum[st]), allsum[st] - blank[st]] for st in sorted(allsum)])
