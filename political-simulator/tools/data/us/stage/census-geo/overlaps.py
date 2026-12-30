#!/usr/bin/env python3
"""Exact 2020-Census population overlaps between counties, places and districts, from 2020 tabulation blocks.
Inputs (all official Census Bureau files):
  - P.L. 94-171 geographic header files (<st>geo2020.pl inside <st>2020.pl.zip): block GEOCODE, POP100, PLACE, AREALAND
  - block equivalency files split by state (work/bef/<kind>_<SS>.txt: "blockGEOID,district"), kinds cd119, cd120, sldu26, sldl26
  - GRF-C for Connecticut (2020 block -> current county = planning region)
usage: python3 -I overlaps.py <pl_dir> <bef_split_dir> <grfc_ct.txt> <out_dir>"""
import sys, os, csv, zipfile, io, collections
pl_dir, bef_dir, grf_ct, out = sys.argv[1:5]
os.makedirs(out, exist_ok=True)
KINDS = ['cd119', 'cd120', 'sldu26', 'sldl26']
ct = {}
with open(grf_ct, encoding='utf-8-sig') as f:
    h = next(f).rstrip('\r\n').split('|'); ix = {k: i for i, k in enumerate(h)}
    for line in f:
        p = line.rstrip('\r\n').split('|')
        ct[p[ix['TABBLKST']] + p[ix['TABBLKCOU']] + p[ix['TABTRACTCE']] + p[ix['TABBLK']]] = p[ix['CURSTATE']] + p[ix['CURCOUNTY']]
agg = {k: collections.defaultdict(lambda: [0, 0, 0]) for k in KINDS}       # (county, district) -> [pop, blocks, land m2]
placeagg = collections.defaultdict(lambda: [0, 0, 0])                         # (place GEOID, county) -> [pop, blocks, land]
place_cd = {k: collections.defaultdict(lambda: [0, 0]) for k in ('cd119', 'cd120')}  # (place GEOID, cd GEOID) -> [pop, blocks]
cdx = collections.defaultdict(lambda: [0, 0])                                 # (cd119, cd120) -> [pop, blocks]
dist_tot = {k: collections.Counter() for k in KINDS}
state_pop = collections.Counter(); nblocks = 0; nomatch = collections.Counter()
for zn in sorted(os.listdir(pl_dir)):
    if not zn.endswith('2020.pl.zip'): continue
    z = zipfile.ZipFile(os.path.join(pl_dir, zn)); geo = [n for n in z.namelist() if 'geo2020' in n][0]
    blocks = {}
    with z.open(geo) as fh:
        for line in io.TextIOWrapper(fh, encoding='latin-1'):
            p = line.split('|')
            if p[2] != '750': continue
            blocks[p[9]] = (int(p[90]), p[29], int(p[84]))      # GEOCODE -> POP100, PLACE (FIPS, field 30), AREALAND
    st = next(iter(blocks))[:2]
    bef = {}
    for k in KINDS:
        fn = os.path.join(bef_dir, f'{k}_{st}.txt'); d = {}
        if os.path.exists(fn):
            with open(fn) as f:
                for line in f:
                    g, c = line.rstrip('\n').split(','); d[g] = c
        bef[k] = d
    for g, (pop, place, land) in blocks.items():
        nblocks += 1; state_pop[st] += pop
        county = ct[g] if st == '09' else g[:5]
        for k in KINDS:
            c = bef[k].get(g)
            if c is None:
                if bef[k]: nomatch[k] += 1
                continue
            a = agg[k][(county, st + c)]; a[0] += pop; a[1] += 1; a[2] += land; dist_tot[k][st + c] += pop
        pg = st + place if place != '99999' else st + '99999'
        a = placeagg[(pg, county)]; a[0] += pop; a[1] += 1; a[2] += land
        for k in ('cd119', 'cd120'):
            c = bef[k].get(g)
            if c is not None: a = place_cd[k][(pg, st + c)]; a[0] += pop; a[1] += 1
        c1, c2 = bef['cd119'].get(g), bef['cd120'].get(g)
        if c1 is not None and c2 is not None: a = cdx[(st + c1, st + c2)]; a[0] += pop; a[1] += 1
    print(st, zn, len(blocks), state_pop[st], flush=True)
def dump(name, hdr, rows):
    with open(os.path.join(out, name), 'w', newline='') as f:
        w = csv.writer(f); w.writerow(hdr); n = 0
        for r in rows: w.writerow(r); n += 1
    print(name, n, 'rows')
for k in KINDS:
    dump(f'county_{k}_pop2020.csv', ['county_geoid', f'{k}_geoid', 'pop2020', 'blocks2020', 'aland_m2'], ([c, d, *v] for (c, d), v in sorted(agg[k].items())))
    dump(f'{k}_pop2020.csv', [f'{k}_geoid', 'pop2020'], sorted(dist_tot[k].items()))
dump('place_county_pop2020.csv', ['place_geoid_2020', 'county_geoid', 'pop2020', 'blocks2020', 'aland_m2'], ([p, c, *v] for (p, c), v in sorted(placeagg.items())))
for k in ('cd119', 'cd120'):
    dump(f'place_{k}_pop2020.csv', ['place_geoid_2020', f'{k}_geoid', 'pop2020', 'blocks2020'], ([p, c, *v] for (p, c), v in sorted(place_cd[k].items())))
dump('cd119_cd120_pop2020.csv', ['cd119_geoid', 'cd120_geoid', 'pop2020', 'blocks2020'], ([a, b, *v] for (a, b), v in sorted(cdx.items())))
dump('state_pop2020_from_blocks.csv', ['statefp', 'pop2020'], sorted(state_pop.items()))
print('blocks', nblocks, 'total pop', sum(state_pop.values()), 'pop excl PR', sum(v for s, v in state_pop.items() if s != '72'), 'blocks missing from BEF', dict(nomatch))
