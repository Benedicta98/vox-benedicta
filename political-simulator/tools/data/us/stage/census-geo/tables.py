#!/usr/bin/env python3
"""Tidy reference tables for the census-geo family (stdlib only).
usage: python3 -I tables.py <raw_root> <stage_dir>     (raw_root = .../raw/census-geo, with archives extracted under raw_root/x)
Needs stage_dir/overlaps/*.csv (overlaps.py) for the population columns; they are left empty if missing."""
import sys, os, csv, struct, collections
RAW, OUT = sys.argv[1:3]; X = os.path.join(RAW, 'x'); os.makedirs(OUT, exist_ok=True)
def dbf(path):
    with open(path, 'rb') as f:
        h = f.read(32); n, hl, rl = struct.unpack('<IHH', h[4:12]); fields = []
        while True:
            d = f.read(32)
            if d[0] == 0x0D: break
            fields.append((d[:11].split(b'\0')[0].decode(), d[16]))
        f.seek(hl)
        for _ in range(n):
            r = f.read(rl); o = 1; row = {}
            for name, ln in fields: row[name] = r[o:o + ln].decode('utf-8', 'replace').strip(); o += ln
            yield row
def psv(path, delim='|'):
    with open(path, encoding='utf-8-sig', newline='') as f:
        r = csv.reader(f, delimiter=delim); h = [c.strip() for c in next(r)]
        for row in r:
            if row: yield dict(zip(h, [c.strip() for c in row]))
def ov(name):
    p = os.path.join(OUT, 'overlaps', name)
    return list(csv.DictReader(open(p))) if os.path.exists(p) else []
def write(name, hdr, rows):
    rows = list(rows)
    with open(os.path.join(OUT, name), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(hdr); w.writerows(rows)
    print(f'{name}: {len(rows)} rows'); return rows
gaz = lambda n: os.path.join(X, f'gaz_{n}_national', f'{n}_national.txt')
# ---- districts and their 2020 population (block based)
pop = {k: {r[f'{k}_geoid']: int(r['pop2020']) for r in ov(f'{k}_pop2020.csv')} for k in ('cd119', 'cd120', 'sldu26', 'sldl26')}
co_parts = {k: collections.defaultdict(list) for k in pop}
for k in pop:
    for r in ov(f'county_{k}_pop2020.csv'): co_parts[k][r['county_geoid']].append((r[f'{k}_geoid'], int(r['pop2020'])))
co_pop = {c: sum(p for _, p in v) for c, v in co_parts['cd120'].items()}
# ---- states
gs = {r['GEOID']: r for r in psv(gaz('2026_Gaz_state'))}
ncount = collections.Counter(); counties = list(dbf(os.path.join(X, 'tl_2026_us_county', 'tl_2026_us_county.dbf')))
for r in counties: ncount[r['STATEFP']] += 1
cd120 = list(psv(gaz('2026_Gaz_120CDs'))); cd119 = list(psv(gaz('2025_Gaz_119CDs')))
sldu = list(psv(gaz('2026_Gaz_sldu'))); sldl = list(psv(gaz('2026_Gaz_sldl')))
cnt = lambda rows: collections.Counter(r['GEOID'][:2] for r in rows if not r['GEOID'].endswith('ZZ') and not r['GEOID'].endswith('ZZZ'))
n120, nu, nl = cnt(cd120), cnt(sldu), cnt(sldl)
st_pop = {r['statefp']: int(r['pop2020']) for r in ov('state_pop2020_from_blocks.csv')}
states = sorted(dbf(os.path.join(X, 'cb_2025_us_state_500k', 'cb_2025_us_state_500k.dbf')), key=lambda r: r['STATEFP'])
write('states.csv', ['statefp', 'usps', 'name', 'statens', 'aland_m2', 'awater_m2', 'intptlat', 'intptlon', 'pop2020_blocks', 'counties_2026', 'cd120_seats_or_delegate', 'sldu_2026', 'sldl_2026'],
      ([r['STATEFP'], r['STUSPS'], r['NAME'], r['STATENS'], r['ALAND'], r['AWATER'], gs.get(r['STATEFP'], {}).get('INTPTLAT', ''), gs.get(r['STATEFP'], {}).get('INTPTLONG', ''), st_pop.get(r['STATEFP'], ''), ncount[r['STATEFP']], n120[r['STATEFP']], nu[r['STATEFP']], nl[r['STATEFP']]] for r in states))
# ---- counties (TIGER/Line 2026: includes the island areas; CLASSFP/FUNCSTAT/LSAD explain county equivalents)
write('counties.csv', ['geoid', 'statefp', 'name', 'namelsad', 'lsad', 'classfp', 'funcstat', 'aland_m2', 'awater_m2', 'intptlat', 'intptlon', 'cbsafp', 'pop2020_blocks', 'n_cd119', 'n_cd120', 'main_cd120', 'main_cd120_share', 'n_sldu26', 'n_sldl26'],
      ([r['GEOID'], r['STATEFP'], r['NAME'], r['NAMELSAD'], r['LSAD'], r['CLASSFP'], r['FUNCSTAT'], r['ALAND'], r['AWATER'], r['INTPTLAT'].lstrip('+'), r['INTPTLON'].lstrip('+'), r['CBSAFP'], co_pop.get(r['GEOID'], ''),
        len(co_parts['cd119'].get(r['GEOID'], [])) or '', len(co_parts['cd120'].get(r['GEOID'], [])) or '',
        (max(co_parts['cd120'][r['GEOID']], key=lambda t: t[1])[0] if r['GEOID'] in co_parts['cd120'] else ''),
        (round(max(p for _, p in co_parts['cd120'][r['GEOID']]) / max(1, co_pop[r['GEOID']]), 4) if r['GEOID'] in co_parts['cd120'] else ''),
        len(co_parts['sldu26'].get(r['GEOID'], [])) or '', len(co_parts['sldl26'].get(r['GEOID'], [])) or ''] for r in sorted(counties, key=lambda r: r['GEOID'])))
# ---- congressional districts
ur = {r['GEOID_CD11820']: r for r in psv(os.path.join(RAW, 'rel2020', 'CD119_UR_POPAREA.txt'), ',')}
for name, rows, k in (('cd119.csv', cd119, 'cd119'), ('cd120.csv', cd120, 'cd120')):
    write(name, ['geoid', 'usps', 'statefp', 'cd', 'aland_m2', 'awater_m2', 'intptlat', 'intptlon', 'pop2020_blocks'] + (['pop2020_official_ur_file', 'urban_pop_pct'] if k == 'cd119' else []),
          ([r['GEOID'], r['USPS'], r['GEOID'][:2], r['GEOID'][2:], r['ALAND'], r['AWATER'], r['INTPTLAT'], r['INTPTLONG'], pop[k].get(r['GEOID'], '')] + ([ur.get(r['GEOID'], {}).get('BLK_POP_CD', ''), ur.get(r['GEOID'], {}).get('URBAN_BLK_POP_PCT', '')] if k == 'cd119' else []) for r in rows))
# ---- state legislative districts (2026 vintage)
for name, rows, k in (('sldu.csv', sldu, 'sldu26'), ('sldl.csv', sldl, 'sldl26')):
    write(name, ['geoid', 'usps', 'statefp', 'code', 'name', 'aland_m2', 'awater_m2', 'intptlat', 'intptlon', 'pop2020_blocks'],
          ([r['GEOID'], r['USPS'], r['GEOID'][:2], r['GEOID'][2:], r['NAME'], r['ALAND'], r['AWATER'], r['INTPTLAT'], r['INTPTLONG'], pop[k].get(r['GEOID'], '')] for r in rows))
# ---- places (2026 Gazetteer) + 2020 class codes + 2020 population by 2020 place code + main county / main district
cls = {r['STATEFP'] + r['PLACEFP']: r for r in psv(os.path.join(RAW, 'codes', 'national_place2020.txt'))}
pc = collections.defaultdict(list)
for r in ov('place_county_pop2020.csv'): pc[r['place_geoid_2020']].append((r['county_geoid'], int(r['pop2020'])))
pcd = collections.defaultdict(list)
for r in ov('place_cd120_pop2020.csv'): pcd[r['place_geoid_2020']].append((r['cd120_geoid'], int(r['pop2020'])))
def place_row(r):
    g = r['GEOID']; parts = pc.get(g, []); cds = pcd.get(g, []); c = cls.get(g, {})
    return [g, r['USPS'], r['NAME'], r['LSAD'], r['FUNCSTAT'], c.get('CLASSFP', ''), r['ALAND'], r['AWATER'], r['INTPTLAT'], r['INTPTLONG'], sum(p for _, p in parts) if parts else '',
            max(parts, key=lambda t: t[1])[0] if parts else '', len(parts) or '', max(cds, key=lambda t: t[1])[0] if cds else '', len(cds) or '']
write('places.csv', ['geoid', 'usps', 'name', 'lsad', 'funcstat', 'classfp_2020', 'aland_m2', 'awater_m2', 'intptlat', 'intptlon', 'pop2020_blocks', 'main_county', 'n_counties', 'main_cd120', 'n_cd120'], (place_row(r) for r in psv(gaz('2026_Gaz_place'))))
# ---- county adjacency (undirected pairs, 2026 vintage)
seen = set(); adj = []
for r in psv(os.path.join(RAW, 'codes', 'county_adjacency2026.txt')):
    a, b = r['County GEOID'], r['Neighbor GEOID']
    if a != b and (b, a) not in seen: seen.add((a, b)); adj.append([a, b, r.get('Length', '')])
write('county_adjacency.csv', ['county_a', 'county_b', 'shared_length_m'], adj)
# ---- land-area relationship tables published by the Census Bureau (119th Congress / 2024 legislative districts x 2020 counties)
for name, fn, key in (('rel_cd119_county_area.csv', 'tab20_cd11920_county20_natl.txt', 'CD119'), ('rel_sldu2024_county_area.csv', 'tab20_sldu202420_county20_natl.txt', 'SLDU2024'), ('rel_sldl2024_county_area.csv', 'tab20_sldl202420_county20_natl.txt', 'SLDL2024')):
    write(name, ['district_geoid', 'county_geoid_2020', 'aland_part_m2', 'awater_part_m2', 'aland_district_m2', 'aland_county_m2'],
          ([r[f'GEOID_{key}_20'], r['GEOID_COUNTY_20'], r['AREALAND_PART'], r['AREAWATER_PART'], r[f'AREALAND_{key}_20'], r['AREALAND_COUNTY_20']] for r in psv(os.path.join(RAW, 'rel2020', fn)) if r[f'GEOID_{key}_20'] and r['GEOID_COUNTY_20']))
# ---- sanity checks
print('CHECK counties by class:', dict(collections.Counter(r['CLASSFP'] for r in counties)))
print('CHECK counties by LSAD:', dict(collections.Counter(r['LSAD'] for r in counties)))
c20 = {r['STATEFP'] + r['COUNTYFP'] for r in psv(os.path.join(RAW, 'codes', 'national_county2020.txt'))}; c26 = {r['GEOID'] for r in counties}
print('CHECK county codes only in 2020 list:', sorted(c20 - c26), '| only in 2026:', sorted(c26 - c20))
if pop['cd119']:
    bad = [(g, pop['cd119'].get(g), r['BLK_POP_CD']) for g, r in ur.items() if str(pop['cd119'].get(g)) != r['BLK_POP_CD']]
    print('CHECK cd119 block pop vs official CD119_UR_POPAREA: districts compared', len(ur), 'mismatches', len(bad), bad[:5])
    print('CHECK totals: 50 states + DC', sum(v for s, v in st_pop.items() if s != '72'), '(official 331,449,281) | PR', st_pop.get('72'), '(official 3,285,874)')
    for k in pop: print('CHECK', k, 'districts', len(pop[k]), 'pop sum', sum(pop[k].values()), 'min', min(pop[k].values()), 'max', max(pop[k].values()))
    print('CHECK county x district pieces:', {k: sum(len(v) for v in co_parts[k].values()) for k in co_parts}, '| counties split by cd120:', sum(1 for v in co_parts['cd120'].values() if len(v) > 1))
