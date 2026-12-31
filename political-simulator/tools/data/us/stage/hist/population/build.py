#!/usr/bin/env python3
"""Stage state and county populations 2000-2026 for the historical start years.
usage: python3 -I build.py <scratch root U> <pack.json from dump_pack.mjs>
Same input -> byte-identical output. All logic for changed counties is in county_july()/county_census()."""
import csv, json, os, sys, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from xlsxread import rows as xl
U, PACK = sys.argv[1].rstrip('/'), sys.argv[2]
RP = U + '/raw/census-people/popest/'; H = RP + 'history/'; N = U + '/raw/hist/census-popest/'; ST = U + '/stage/census-people/'
OUT = U + '/stage/hist/population/'; os.makedirs(OUT, exist_ok=True)
P = json.load(open(PACK)); STS = P['st']; FI = {s['fips']: s['i'] for s in STS}; USPS = {s['fips']: s['usps'] for s in STS}
CTY = P['cty']; ISL = {'60': 'AS', '66': 'GU', '69': 'MP', '78': 'VI'}
BASE = 'https://www2.census.gov/'; PE = BASE + 'programs-surveys/popest/'
# id: (local path, url, usedFor)
SRC = {
 'co00int': (H + 'county/co-est00int-tot.csv', PE + 'datasets/2000-2010/intercensal/county/co-est00int-tot.csv', 'state and county 1 July 2000-2009; estimates base 2000; census 2010'),
 'sub00int': (H + 'place/sub-est00int.csv', PE + 'datasets/2000-2010/intercensal/cities/sub-est00int.csv', 'Connecticut towns, Alaska cities 2000-2009'),
 'sub20int': (N + 'place/sub-est2020int.csv', PE + 'datasets/2010-2020/intercensal/cities/sub-est2020int.csv', 'county and Connecticut town 1 July 2010-2019'),
 'nst20int': (N + 'state/nst-est2020int-pop.xlsx', PE + 'tables/2010-2020/intercensal/national/nst-est2020int-pop.xlsx', 'state, DC and Puerto Rico 1 July 2010-2019'),
 'nst26': (RP + '2020-2026/state/totals/NST-EST2026-ALLDATA.csv', PE + 'datasets/2020-2026/state/totals/NST-EST2026-ALLDATA.csv', 'state, DC and Puerto Rico 1 July 2020-2026'),
 'co25': (RP + '2020-2025/counties/totals/co-est2025-alldata.csv', PE + 'datasets/2020-2025/counties/totals/co-est2025-alldata.csv', 'county 1 July 2020-2025'),
 'prm00int': (N + 'pr/prm-est00int-agesex-5yr.csv', PE + 'datasets/2000-2010/intercensal/puerto-rico/prm-est00int-agesex-5yr.csv', 'Puerto Rico municipios and total 1 July 2000-2009, census 2010'),
 'prm20int': (N + 'pr/prm-est2020int-pop-72.xlsx', PE + 'tables/2010-2020/intercensal/municipios/prm-est2020int-pop-72.xlsx', 'Puerto Rico municipios 1 July 2010-2019'),
 'prm25': (N + 'pr/prm-est2025-pop.xlsx', PE + 'tables/2020-2025/municipios/totals/prm-est2025-pop.xlsx', 'Puerto Rico municipios 1 July 2020-2025'),
 'co09': (N + 'county/co-est2009-alldata.csv', PE + 'datasets/2000-2009/counties/totals/co-est2009-alldata.csv', 'census 2000 counts of states and counties'),
 'sub09ct': (N + 'place/sub-est2009_9.csv', PE + 'datasets/2000-2009/cities/totals/sub-est2009_9.csv', 'census 2000 counts of Connecticut towns'),
 'pl00ak': (N + 'dec/akgeo2000.upl.zip', BASE + 'census_2000/datasets/redistricting_file--pl_94-171/Alaska/akgeo.upl.zip', 'census 2000 counts of Alaska census subareas'),
 'pl00pr': (N + 'dec/prgeo2000.upl.zip', BASE + 'census_2000/datasets/redistricting_file--pl_94-171/Puerto_Rico/prgeo.upl.zip', 'census 2000 counts of Puerto Rico and its municipios'),
 'pl10ak': (N + 'dec/ak2010.pl.zip', BASE + 'census_2010/01-Redistricting_File--PL_94-171/Alaska/ak2010.pl.zip', 'census 2010 counts of Alaska census subareas'),
 'pl20': (ST + 'dec2020_pl_county.csv', BASE + 'programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/', 'census 2020 counts of counties (staged earlier from the P.L. 94-171 files in raw/census-people/dec2020/pl)'),
 'pl20st': (ST + 'dec2020_pl_state.csv', BASE + 'programs-surveys/decennial/2020/data/01-Redistricting_File--PL_94-171/', 'census 2020 counts and 18+ of states (staged earlier from the same files)'),
 'ctx': (U + '/stage/election-results/lean_ct_town_xwalk.csv', BASE + 'geo/docs/reference/ct_change/ct_cou_to_cousub_crosswalk.txt', 'Connecticut town -> planning region (staged earlier from raw/census-geo/codes/ct_cou_to_cousub_crosswalk.txt)'),
 'gcn': (U + '/raw/census-geo/bndrychange/national_gcn_2014_2020.txt', BASE + 'geo/docs/reference/bndrychange/national_gcn_2014_2020.txt', 'dates of county changes (Connecticut: national_gcn_2022.txt in the same directory)'),
 'cc20int': (H + 'county/cc-est2020int-alldata.csv', PE + 'datasets/2010-2020/intercensal/county/asrh/cc-est2020int-alldata.csv', 'check only: county totals 2010-2019'),
 'ag00': (H + 'state/st-est00int-agesex.csv', PE + 'datasets/2000-2010/intercensal/state/st-est00int-agesex.csv', 'state population by single year of age 2000-2009'),
 'ag20': (H + 'state/sc-est2020int-alldata6.csv', PE + 'datasets/2010-2020/intercensal/state/asrh/sc-est2020int-alldata6.csv', 'state population by single year of age 2010-2019'),
 'ag25': (RP + '2020-2025/state/asrh/sc-est2025-alldata6.csv', PE + 'datasets/2020-2025/state/asrh/sc-est2025-alldata6.csv', 'state population by single year of age 2020-2025'),
 'agpr00': (N + 'pr/prc-est00int-agesex.csv', PE + 'datasets/2000-2010/intercensal/puerto-rico/prc-est00int-agesex.csv', 'Puerto Rico by single year of age 2000-2009'),
 'agpr20': (N + 'pr/prc-est2020int-syasex.xlsx', PE + 'tables/2010-2020/intercensal/puerto-rico/asrh/prc-est2020int-syasex.xlsx', 'Puerto Rico by single year of age 2010-2019'),
 'agpr25': (RP + '2020-2025/counties/asrh/cc-est2025-agesex-72.csv', PE + 'datasets/2020-2025/puerto-rico/asrh/cc-est2025-agesex-72.csv', 'Puerto Rico municipios, 18 and over 2020-2025'),
}
IA = {'60': ('American_Samoa', 'as', 'american-samoa'), '66': ('Guam', 'gu', 'guam'), '69': ('CNMI', 'mp', 'commonwealth-northern-mariana-islands'), '78': ('Virgin_Islands', 'vi', 'us-virgin-islands')}
for f, (d, a, t) in IA.items():
    SRC['ia00' + a] = (N + f'dec/island2000/{a}geo_sfia.dat', BASE + f'census_2000/datasets/Island_Areas/{d}/{a}geo_sfia.dat', f'census 2000 counts, {a.upper()}')
    SRC['ia20' + a] = (U + f'/raw/census-people/island-areas/{t}-phc-table01.csv', BASE + f'programs-surveys/decennial/2020/data/island-areas/{t.replace('commonwealth-', 'commonwealth-of-the-')}/population-and-housing-unit-counts/{t}-phc-table01.csv', f'census 2010 and 2020 counts, {a.upper()}')

def rd(sid):
    with open(SRC[sid][0], encoding='utf-8-sig' if sid.startswith('pl20') or sid == 'ctx' else 'latin-1', newline='') as f: yield from csv.DictReader(f)
Z = lambda s, n: str(int(s)).zfill(n)
I = lambda x: int(str(x).replace(',', ''))

# ---------- load ----------
Y0, Y1, Y2 = range(2000, 2010), range(2010, 2020), range(2020, 2027)
co0, st0, base00, cen10 = {}, {}, {}, {}
for r in rd('co00int'):
    g = Z(r['STATE'], 2) + (Z(r['COUNTY'], 3) if r['SUMLEV'] == '50' else '')
    if r['SUMLEV'] not in ('40', '50'): continue
    v = {y: I(r[f'POPESTIMATE{y}']) for y in range(2000, 2011)}
    (co0 if len(g) == 5 else st0)[g] = v; base00[g] = I(r['ESTIMATESBASE2000']); cen10[g] = I(r['CENSUS2010POP'])
for r in rd('prm00int'):
    if r['SEX'] == '0' and r['AGEGRP'] == '0' and int(r['SUMLEV']) == 50:
        g = '72' + Z(r['MUNICIPIO'], 3); co0[g] = {y: I(r[f'POPESTIMATE{y}']) for y in range(2000, 2011)}; cen10[g] = I(r['CENSUS2010POP']); base00[g] = I(r['ESTIMATESBASE2000'])
pr = [g for g in co0 if g[:2] == '72']; assert len(pr) == 78
st0['72'] = {y: sum(co0[g][y] for g in pr) for y in range(2000, 2011)}; cen10['72'] = sum(cen10[g] for g in pr); base00['72'] = sum(base00[g] for g in pr)
co1, base10, ctt1, st1s = {}, {}, {}, {}
for r in rd('sub20int'):
    v = lambda: {y: I(r[f'POPESTIMATE{y}']) for y in Y1}
    if r['SUMLEV'] == '050': g = r['STATE'] + r['COUNTY']; co1[g] = v(); base10[g] = I(r['ESTIMATESBASE2010'])
    elif r['SUMLEV'] == '040': st1s[r['STATE']] = v()
    elif r['SUMLEV'] == '061' and r['STATE'] == '09' and r['COUSUB'] != '00000': ctt1['09' + r['COUNTY'] + r['COUSUB']] = dict(v(), base=I(r['ESTIMATESBASE2010']), c20=I(r['CENSUS2020POP']))
st1 = {}; name2f = {s['en']: s['fips'] for s in STS}; stb10 = {}
for r in xl(SRC['nst20int'][0]):
    n = str(r[0] or '').lstrip('.')
    if n in name2f and len(r) >= 12 and isinstance(r[2], int): st1[name2f[n]] = {y: r[2 + y - 2010] for y in Y1}; stb10[name2f[n]] = r[1]
assert len(st1) == 52
names25 = {}
def prx(sid, y0, n):
    d, tot = {}, None; nm = {r['NAME']: '72' + Z(r['MUNICIPIO'], 3) for r in rd('agpr25')}
    names = {k.encode('latin-1', 'ignore').decode('utf-8', 'ignore') if 'Ã' in k else k: v for k, v in nm.items()}
    for r in xl(SRC[sid][0]):
        a = str(r[0] or '')
        if a == 'Puerto Rico': tot = {y0 + k: r[2 + k] for k in range(n)}
        elif a.startswith('.') and a.endswith(', Puerto Rico'): d[names[a[1:-13]]] = {y0 + k: r[2 + k] for k in range(n)}
    assert len(d) == 78, len(d); return d, tot
d, prt1 = prx('prm20int', 2010, 10); co1.update(d); co2, prt2 = prx('prm25', 2020, 6)
assert prt1 == st1['72']
st2, base20 = {}, {}
for r in rd('nst26'):
    if r['STATE'].zfill(2) in FI and r['SUMLEV'] == '040': st2[r['STATE'].zfill(2)] = {y: I(r[f'POPESTIMATE{y}']) for y in Y2}
assert len(st2) == 52
st25 = {'72': prt2}
for r in rd('co25'):
    f = Z(r['STATE'], 2)
    v = {y: I(r[f'POPESTIMATE{y}']) for y in range(2020, 2026)}
    if int(r['SUMLEV']) == 50: co2[f + Z(r['COUNTY'], 3)] = v; base20[f + Z(r['COUNTY'], 3)] = I(r['ESTIMATESBASE2020'])
    else: st25[f] = v
# Connecticut towns
REG = {r['cousub'][-5:]: r['planning_region'] for r in rd('ctx')}; OLD = {r['cousub'][-5:]: r['old_county'] for r in rd('ctx')}; assert len(REG) == 169
akc, ctt0 = {}, {}
for r in rd('sub00int'):
    if r['SUMLEV'] == '061' and r['STATE'] == '09' and r['COUSUB'] != '00000': ctt0['09' + r['COUNTY'] + r['COUSUB']] = dict({y: I(r[f'POPESTIMATE{y}']) for y in Y0}, c10=I(r['CENSUS2010POP']))
    if r['SUMLEV'] == '162' and r['STATE'] == '02': akc[r['NAME']] = dict({y: I(r[f'POPESTIMATE{y}']) for y in Y0}, c10=I(r['CENSUS2010POP']), base=I(r['ESTIMATESBASE2000']))
ctc00 = {r['COUSUB']: I(r['POPCENSUS_2000']) for r in rd('sub09ct') if r['sumlev'] == '061' and r['COUSUB'] != '00000'}
def ct(vals):  # {full code: value} -> planning region sums
    o = {}; seen = 0
    for k, v in vals.items():
        t = k[-5:]
        if t not in REG: assert v == 0, (k, v); continue
        if len(k) == 10: assert OLD[t] == k[:5], k
        seen += 1; o[REG[t]] = o.get(REG[t], 0) + v
    assert seen == 169 and len(o) == 9, (seen, len(o)); return o
# Alaska and Puerto Rico geographic headers
import zipfile
def geo(sid, member, off, c, nm, pop, sl):
    with zipfile.ZipFile(SRC[sid][0]) as z:
        with z.open(member) as f:
            for l in f:
                l = l.decode('latin-1')
                if l[8:11] in sl: yield l[8:11], l[c[0]:c[1]], l[nm[0]:nm[1]].strip(), int(l[pop[0]:pop[1]])
ak00 = {n: v for s, c, n, v in geo('pl00ak', 'akgeo.upl', 0, (31, 34), (200, 290), (292, 301), ('060',))}
ak10 = {n: v for s, c, n, v in geo('pl10ak', 'akgeo2010.pl', 0, (29, 32), (226, 316), (318, 327), ('060',))}
CH, CR = 'Chugach census subarea', 'Copper River census subarea'
assert ak00[CH] + ak00[CR] == base00['02261'] and ak10[CH] + ak10[CR] == cen10['02261']
s00, s10 = ak00[CH] / base00['02261'], ak10[CH] / cen10['02261']
pr00 = {}
for s, c, n, v in geo('pl00pr', 'prgeo.upl', 0, (31, 34), (200, 290), (292, 301), ('040', '050')): pr00['72' + (c if s == '050' else '')] = v
assert len(pr00) == 79 and sum(v for k, v in pr00.items() if len(k) == 5) == pr00['72']
# Island areas: pack units are districts / Guam / municipalities / islands
isl = {}
for f, (d, a, t) in IA.items():
    t0 = {}
    for l in open(SRC['ia00' + a][0], encoding='latin-1'):
        if l[8:11] in ('040', '050') and l[11:13] == '00': t0[f + (l[31:34] if l[8:11] == '050' else '')] = (l[200:290].strip(), int(l[292:301]))
    tab = {r[0].strip(): r for r in csv.reader(open(SRC['ia20' + a][0], encoding='utf-8-sig')) if len(r) > 2 and r[1].replace(',', '').isdigit()}
    for g, (n, v) in t0.items():
        n2 = {'60': 'American Samoa', '66': 'Guam', '69': 'Commonwealth of the Northern Mariana Islands', '78': 'United States Virgin Islands'}[f] if len(g) == 2 or g == '66010' else n
        isl[g] = {2000: v, 2010: I(tab[n2][1]), 2020: I(tab[n2][2])}
    kids = [g for g in isl if len(g) == 5 and g[:2] == f]
    assert set(kids) == {g for g in CTY if g[:2] == f}, kids
    for y in (2000, 2010, 2020): assert sum(isl[g][y] for g in kids) == isl[f][y], (f, y)

# ---------- county, 1 July ----------
def july0(y):
    v = {g: (x[y], 'co00int' if g[:2] != '72' else 'prm00int', 'o', '') for g, x in co0.items()}
    o = {g: x for g, x in v.items() if g[:2] != '09' and g not in ('02261', '02270', '46113', '51515', '02195', '02198', '51019')}
    g = lambda k: co0[k][y]
    o['02158'] = (g('02270'), 'co00int', 'o', 'recode'); o['46102'] = (g('46113'), 'co00int', 'o', 'recode')
    o['51019'] = (g('51019') + g('51515'), 'co00int', 'd', 'sum')
    k = akc['Kake city'][y] + akc['Port Alexander city'][y]
    o['02195'] = (g('02195') - k, 'co00int+sub00int', 'd', 'alloc'); o['02198'] = (g('02198') + k, 'co00int+sub00int', 'd', 'alloc')
    t = (y + 0.25 - 2000) / 10; c = round(g('02261') * (s00 + (s10 - s00) * t))
    o['02063'] = (c, 'co00int+pl00ak+pl10ak', 'd', 'alloc'); o['02066'] = (g('02261') - c, 'co00int+pl00ak+pl10ak', 'd', 'alloc')
    for r, x in ct({a: b[y] for a, b in ctt0.items()}).items(): o[r] = (x, 'sub00int+ctx', 'd', 'sum')
    return o
def july(y):
    if y in Y0: o = july0(y)
    elif y in Y1:
        o = {g: (x[y], 'sub20int' if g[:2] != '72' else 'prm20int', 'o', '') for g, x in co1.items() if g[:2] != '09'}
        for r, x in ct({a: b[y] for a, b in ctt1.items()}).items(): o[r] = (x, 'sub20int+ctx', 'd', 'sum')
    else: o = {g: (x[y], 'co25' if g[:2] != '72' else 'prm25', 'o', '') for g, x in co2.items()}
    for g in CTY:
        if g[:2] in ISL:
            a = ISL[g[:2]].lower()
            o[g] = (isl[g][y], ('ia00' if y == 2000 else 'ia20') + a, 'o', 'census') if y in (2000, 2010, 2020) else ('', '', 'u', 'none')
    assert set(o) == set(CTY), (y, sorted(set(o) ^ set(CTY))[:9]); return o
YC = [2000, 2001, 2008, 2009, 2010, 2016, 2017, 2020, 2021, 2024, 2025]
# ---------- county, census counts ----------
c00 = {}; c00s = {}; b09 = {}
for r in rd('co09'):
    f = Z(r['STATE'], 2)
    b09[f + Z(r['COUNTY'], 3)] = I(r['ESTIMATESBASE2000'])
    if int(r['SUMLEV']) == 40: c00s[f] = I(r['CENSUS2000POP'])
    else: c00[f + Z(r['COUNTY'], 3)] = None if r['CENSUS2000POP'] == 'X' else I(r['CENSUS2000POP'])
# counties whose territory changed between 1 Apr 2000 and the 2010 geography: the count is for the old territory, so the official estimates base of Vintage 2009 (current geography) is used
MOVED00 = ['02105', '02130', '02195', '02198', '02230', '02275', '08001', '08013', '08014', '08059', '08123', '51005']
def census(y):
    o = {}
    if y == 2000:
        src = {g: (v, 'co09', 'o', '') for g, v in c00.items() if v is not None and g not in MOVED00}
        for g in MOVED00: src[g] = (b09[g], 'co09', 'o', 'base')
        src.update({g: (v, 'pl00pr', 'o', '') for g, v in pr00.items() if len(g) == 5})
        cts = ct({'09' + OLD[t][2:] + t: v for t, v in ctc00.items() if t in REG}); cx = 'sub09ct+ctx'
        kk = akc['Kake city']['base'] + akc['Port Alexander city']['base']; aa, asrc = ak00, 'pl00ak'
    elif y == 2010:
        src = {g: (v, 'co00int' if g[:2] != '72' else 'prm00int', 'o', '') for g, v in cen10.items() if len(g) == 5}
        cts = ct({k: v['c10'] for k, v in ctt0.items()}); cx = 'sub00int+ctx'
        kk = akc['Kake city']['c10'] + akc['Port Alexander city']['c10']; aa, asrc = ak10, 'pl10ak'
    else:
        src = {r['geoid']: (I(r['pop']), 'pl20', 'o', '') for r in rd('pl20') if r['geoid'][:2] != '09'}
        cts = None
    if y != 2020:
        o = {g: x for g, x in src.items() if g[:2] != '09' and g not in ('02261', '02270', '46113', '51515')}
        o['02158'] = src['02270'][:3] + ('recode',); o['46102'] = src['46113'][:3] + ('recode',)
        o['51019'] = (src['51019'][0] + src['51515'][0], src['51019'][1], 'd', 'sum')
        o['02195'] = (src['02195'][0] - kk, src['02195'][1] + '+sub00int', 'd', 'alloc'); o['02198'] = (src['02198'][0] + kk, src['02198'][1] + '+sub00int', 'd', 'alloc')
        o['02063'] = (aa[CH], asrc, 'o', 'recode'); o['02066'] = (aa[CR], asrc, 'o', 'recode')
        for r, v in cts.items(): o[r] = (v, cx, 'd', 'sum')
    else:
        o = dict(src)
        for r, v in ct({'09' + OLD[x['cousub'][-5:]][2:] + x['cousub'][-5:]: I(x['pop2020']) for x in rd('ctx')}).items(): o[r] = (v, 'ctx', 'd', 'sum')
    for g in CTY:
        if g[:2] in ISL: o[g] = (isl[g][y], ('ia00' if y == 2000 else 'ia20') + ISL[g[:2]].lower(), 'o', '')
    miss = set(CTY) ^ set(o); assert not miss, (y, sorted(miss)[:9]); return o

def wr(name, head, rs):
    with open(OUT + name, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f, lineterminator='\n'); w.writerow(head); w.writerows(rs)
    print(name, len(rs))
cj = {y: july(y) for y in range(2000, 2026)}
rows = [(y, g, *cj[y][g]) for y in YC for g in CTY]
wr('county.csv', ['year', 'geoid', 'pop', 'source', 'grade', 'flag'], rows)
wr('county_all_years.csv', ['year', 'geoid', 'pop', 'source', 'grade', 'flag'], [(y, g, *cj[y][g]) for y in cj for g in CTY])
cc = {y: census(y) for y in (2000, 2010, 2020)}
wr('county_census.csv', ['year', 'geoid', 'pop', 'source', 'grade', 'flag'], [(y, g, *cc[y][g]) for y in cc for g in CTY])
# ---------- state ----------
cs20 = {r['geoid']: r for r in rd('pl20st')}
sr = []
def se(f, y):
    if y in Y0: return st0[f][y], 'co00int' if f != '72' else 'prm00int'
    if y in Y1: return st1[f][y], 'nst20int'
    return st2[f][y], 'nst26'
def sc(f, y):
    if f in ISL: return isl[f][y], ('ia00' if y == 2000 else 'ia20') + ISL[f].lower()
    if y == 2000: return (pr00['72'], 'pl00pr') if f == '72' else (c00s[f], 'co09')
    if y == 2010: return cen10[f], 'prm00int' if f == '72' else 'co00int'
    return I(cs20[f]['pop']), 'pl20st'
for y in range(2000, 2027):
    for s in STS:
        f = s['fips']
        if y in (2000, 2010, 2020): v, k = sc(f, y); sr.append((y, s['i'], s['usps'], v, 'census', k, 'o'))
        if f not in ISL: v, k = se(f, y); sr.append((y, s['i'], s['usps'], v, 'estimate', k, 'o'))
        elif y not in (2000, 2010, 2020): sr.append((y, s['i'], s['usps'], '', 'estimate', '', 'u'))
wr('state.csv', ['year', 'st', 'usps', 'pop', 'kind', 'source', 'grade'], sr)
# ---------- 18 and over ----------
va = {}
def add(f, y, v, k): a = va.setdefault((y, f), [0, k]); a[0] += v
tot18 = {}
for r in rd('ag00'):
    f = Z(r['STATE'], 2)
    if f != '00' and r['SEX'] == '0' and r['AGE'] != '999':
        for y in Y0:
            tot18[y, f] = tot18.get((y, f), 0) + I(r[f'POPESTIMATE{y}'])
            if int(r['AGE']) >= 18: add(f, y, I(r[f'POPESTIMATE{y}']), 'ag00')
for r in rd('agpr00'):
    if r['SEX'] == '0' and r['AGE'] != '999':
        for y in Y0:
            tot18[y, '72'] = tot18.get((y, '72'), 0) + I(r[f'POPESTIMATE{y}'])
            if int(r['AGE']) >= 18: add('72', y, I(r[f'POPESTIMATE{y}']), 'agpr00')
for sid, ys in (('ag20', Y1), ('ag25', range(2020, 2026))):
    for r in rd(sid):
        if r['SUMLEV'].lstrip('0') == '40' and r['SEX'] == '0' and r['ORIGIN'] == '0':
            for y in ys:
                v = I(r[f'POPESTIMATE{y}']); f = r['STATE'].zfill(2); tot18[y, f] = tot18.get((y, f), 0) + v
                if int(r['AGE']) >= 18: add(f, y, v, sid)
for r in xl(SRC['agpr20'][0]):
    a = str(r[0] or '').lstrip('.').rstrip('+').split(' ')[0]
    if str(r[0] or '').startswith('.') and a.isdigit():
        for y in Y1:
            v = r[4 + 3 * (y - 2010)]; tot18[y, '72'] = tot18.get((y, '72'), 0) + v
            if int(a) >= 18: add('72', y, v, 'agpr20')
YR = {}
for r in rd('agpr25'): YR.setdefault(r['YEAR'], []).append(r)
for k in sorted(YR, key=int):
    y = 2018 + int(k)  # 1 = 1 April 2020 base, 2 = 1 July 2020 ... 7 = 1 July 2025
    t = sum(I(r['POPESTIMATE']) for r in YR[k])
    if int(k) >= 2: assert t == prt2[y], (k, t, prt2[y]); tot18[y, '72'] = t; add('72', y, sum(I(r['AGE18PLUS_TOT']) for r in YR[k]), 'agpr25')
vr = [(y, FI[f], USPS[f], v, tot18[y, f], 'estimate', k, 'd') for (y, f), (v, k) in va.items()]
vr += [(2020, FI[f], USPS[f], I(r['vap']), I(r['pop']), 'census', 'pl20st', 'o') for f, r in cs20.items() if f in FI]
vr.sort(key=lambda r: (r[0], r[1], r[5])); wr('voting_age.csv', ['year', 'st', 'usps', 'pop18', 'pop_same_file', 'kind', 'source', 'grade'], vr)
# ---------- mapping, breaks, conflicts, sources, checks ----------
CHG = [('02270', '02158', '2015-01-01', 'gcn', 'recode', 'same area, new name and code'), ('46113', '46102', '2015-05-01', 'gcn', 'recode', 'same area, new name and code'),
 ('51515', '51019', '', '', 'sum', 'independent city became part of the county; old city + old county'),
 ('02261', '02063', '2019-01-02', 'gcn', 'alloc', 'July estimates: share of Chugach census subarea in the old area at census 2000 and census 2010, linear between 1 Apr 2000 and 1 Apr 2010; census counts: the subarea itself (exact)'),
 ('02261', '02066', '2019-01-02', 'gcn', 'alloc', 'old area minus 02063 (census counts: Copper River census subarea, exact)'),
 ('02195', '02195', '', '', 'alloc', 'old census area minus Kake city and Port Alexander city (outside the new borough)'),
 ('02195', '02198', '', '', 'alloc', 'old 02198 plus Kake city and Port Alexander city')]
CHG += [(o, r, '2022-01-01', 'gcn', 'sum', 'sum of whole towns') for o, r in sorted({(OLD[t], REG[t]) for t in REG})]
wr('county_mapping.csv', ['old_geoid', 'pack_geoid', 'documented_date', 'date_source', 'flag', 'rule'], CHG)
wr('ct_towns.csv', ['cousub', 'old_county', 'pack_geoid', 'census2000', 'pop2001', 'pop2009', 'census2010', 'pop2016', 'census2020'], [('09' + OLD[t][2:] + t, OLD[t], REG[t], ctc00[t], *(ctt0['09' + OLD[t][2:] + t][k] for k in (2001, 2009, 'c10')), *(ctt1['09' + OLD[t][2:] + t][k] for k in (2016, 'c20'))) for t in sorted(REG)])
nm = dict(zip(CTY, P['ctyName']))
br = []
for g in CTY:
    if g[:2] in ISL: continue
    a, b = cc[2010][g][0], (ct({k: v['base'] for k, v in ctt1.items()})[g] if g[:2] == '09' else base10.get(g))
    if b and abs(a - b) > max(100, .005 * a): br.append((g, nm[g], 2010, a, b, b - a))
    a, b = cc[2020][g][0], base20.get(g)
    if b and abs(a - b) > max(100, .005 * a): br.append((g, nm[g], 2020, a, b, b - a))
wr('series_breaks.csv', ['geoid', 'name', 'census', 'census_count', 'next_series_base', 'difference'], sorted(br, key=lambda r: (r[2], r[0])))
cf = []
for f in st0:
    cf.append((2010, 'st', f, st1[f][2010], 'nst20int', st0[f][2010], 'co00int' if f != '72' else 'prm00int'))
    for y in range(2020, 2026): cf.append((y, 'st', f, st2[f][y], 'nst26', st25[f][y], 'co25' if f != '72' else 'prm25'))
j10 = {g: x for g, x in cj[2010].items()}
for g, x in co0.items():
    if g in co1 and g[:2] != '09' and g not in ('02195', '02198', '51019'): cf.append((2010, 'cty', g, co1[g][2010], 'prm20int' if g[:2] == '72' else 'sub20int', x[2010], 'prm00int' if g[:2] == '72' else 'co00int'))
cf += [(2020, 'cty_census', CTY[i], cc[2020][CTY[i]][0], cc[2020][CTY[i]][1], v, 'pack units.json pop2020') for i, v in enumerate(P['ctyPop2020']) if v is not None and v != cc[2020][CTY[i]][0]]
cf = [(*r, r[5] - r[3]) for r in cf if r[3] != r[5]]
wr('conflicts.csv', ['year', 'level', 'key', 'chosen', 'chosen_source', 'other', 'other_source', 'difference'], sorted(cf, key=lambda r: (r[1], r[0], r[2])))
rs = []
for y in cj:
    for f in FI:
        if f in ISL: continue
        t = sum(cj[y][g][0] for g in CTY if g[:2] == f); s = se(f, y)[0]; sv = st25[f][y] if y >= 2020 else s
        rs.append((y, FI[f], USPS[f], t, sv, t - sv, s, t - s))
wr('residuals.csv', ['year', 'st', 'usps', 'county_sum', 'state_same_vintage', 'residual_same_vintage', 'state_staged', 'residual_staged'], rs)
s_ = []
for k in sorted(SRC):
    p, u, w = SRC[k]; b = open(p, 'rb').read()
    s_.append((k, u, p.replace(U + '/', ''), len(b), hashlib.sha256(b).hexdigest(), 'public domain (U.S. Government work)', 'o', w))
wr('sources.csv', ['id', 'url', 'local_path', 'bytes', 'sha256', 'licence', 'grade', 'used_for'], s_)

# ---------- checks ----------
C = {}
C['same_vintage_residual_nonzero'] = [r[:6] for r in rs if r[5]]
C['staged_state_vs_county_residual_max_by_year'] = {y: max((abs(r[7]), r[2], r[7]) for r in rs if r[0] == y) for y in cj}
n = lambda x: [i for i, v in enumerate(x) if v is not None]
C['pack_stateEstimate_diff'] = sum(P['stEst'][y][i] != st2[STS[i]['fips']][int(y)] for y in P['stEst'] for i in n(P['stEst'][y]))
C['pack_pop2020_state_diff'] = [STS[i]['usps'] for i in n(P['stPop2020']) if P['stPop2020'][i] != sc(STS[i]['fips'], 2020)[0]]
C['pack_pop2020_county_diff'] = [(CTY[i], P['ctyPop2020'][i], cc[2020][CTY[i]][0]) for i in n(P['ctyPop2020']) if P['ctyPop2020'][i] != cc[2020][CTY[i]][0]]
C['pack_pop2025_county_diff'] = [(CTY[i], P['ctyPop2025'][i], cj[2025][CTY[i]][0]) for i in n(P['ctyPop2025']) if P['ctyPop2025'][i] != cj[2025][CTY[i]][0]]
ah = {(r['name'], int(r['year'])): I(r['resident_pop']) for r in csv.DictReader(open(ST + 'apportionment_history_1910_2020.csv', encoding='utf-8')) if r['geo_type'] == 'State' or r['name'] in ('District of Columbia', 'Puerto Rico')}
C['census_vs_apportionment_history'] = [(s['usps'], y, sc(s['fips'], y)[0], ah.get((s['en'], y))) for s in STS for y in (2000, 2010, 2020) if (s['en'], y) in ah and sc(s['fips'], y)[0] != ah[s['en'], y]]
C['census_vs_apportionment_history_compared'] = sum((s['en'], y) in ah for s in STS for y in (2000, 2010, 2020))
C['apportionment_pop_minus_resident_range'] = {y: [f(P['appPop'][str(y)][i] - sc(STS[i]['fips'], y)[0] for i in range(51) if P['appPop'][str(y)][i]) for f in (min, max)] for y in (2000, 2010, 2020)}
C['county_census_sum_vs_state'] = [(y, USPS[f], sum(cc[y][g][0] for g in CTY if g[:2] == f) - sc(f, y)[0]) for y in cc for f in FI if sum(cc[y][g][0] for g in CTY if g[:2] == f) != sc(f, y)[0]]
bk = {}
for r in csv.DictReader(open(H + 'county/cc-est2020int-alldata.csv', encoding='latin-1')):
    if r['AGEGRP'] == '0' and 2 <= int(r['YEAR']) <= 11: bk[r['STATE'] + r['COUNTY'], 2008 + int(r['YEAR'])] = I(r['TOT_POP'])
C['cc_est2020int_compared'] = len(bk); C['cc_est2020int_diff'] = sum(co1[g][y] != v for (g, y), v in bk.items())
C['ct_region_town_sum_vs_v2025_base'] = {r: [v, base20[r]] for r, v in ct({k: v['c20'] for k, v in ctt1.items()}).items()}
C['ct_old_county_town_sum_diff'] = sum(sum(v[y] for k, v in t.items() if k[:5] == o) != c[o][y] for t, c, ys in ((ctt0, co0, Y0), (ctt1, co1, Y1)) for y in ys for o in sorted(set(OLD.values())))
C['ak_seam_2009_2010'] = {g: [cj[y][g][0] for y in range(2000, 2026)] for g in ('02063', '02066', '02105', '02158', '02195', '02198')}
C['ak_chugach_minus_city_sum'] = {y: cj[y]['02063'][0] - sum(akc[c][y] for c in ('Valdez city', 'Cordova city', 'Whittier city')) for y in Y0}
C['ak_2010_census_rule_vs_official_base'] = {g: [cc[2010][g][0], base10[g]] for g in ('02063', '02066', '02195', '02198')}
C['voting_age_total_vs_state_diff'] = [(y, USPS[f], tot18[y, f], se(f, y)[0]) for (y, f) in sorted(va) if y < 2020 and tot18[y, f] != se(f, y)[0]] + [(y, USPS[f], tot18[y, f], st25[f][y]) for (y, f) in sorted(va) if y >= 2020 and tot18[y, f] != st25[f][y]]
C['us_total_50+DC'] = {y: sum(se(s['fips'], y)[0] for s in STS[:51]) for y in range(2000, 2027)}
C['us_18plus_50+DC'] = {y: sum(va[y, s['fips']][0] for s in STS[:51]) for y in range(2000, 2026)}
C['moved00_census_vs_base'] = {g: [c00.get(g), b09[g], base00[g]] for g in MOVED00}
C['other_2000_count_vs_base_large'] = [(g, v, base00.get(g)) for g, v in c00.items() if v and g not in MOVED00 and abs(v - base00.get(g, 0)) > max(100, .005 * v)]
C['largest_yoy_jumps'] = sorted(((round(abs(cj[y + 1][g][0] / cj[y][g][0] - 1), 3), g, y + 1, cj[y][g][0], cj[y + 1][g][0]) for g in CTY if g[:2] not in ISL for y in range(2000, 2025) if cj[y][g][0] > 2000), reverse=True)[:25]
C['flags_county'] = {}
for r in rows: C['flags_county'][r[4] + ':' + (r[5] or '-')] = C['flags_county'].get(r[4] + ':' + (r[5] or '-'), 0) + 1
json.dump(C, open(OUT + 'checks.json', 'w'), indent=1); print(json.dumps(C)[:9000])
