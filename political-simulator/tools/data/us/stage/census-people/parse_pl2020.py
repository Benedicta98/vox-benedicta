#!/usr/bin/env python3
"""2020 Census PL 94-171 state files -> tidy per-level CSV (reads zips in place, no extraction).

Usage: python3 -I parse_pl2020.py <dir with xx2020.pl.zip> <stage_dir>
Levels: 040 state, 050 county, 060 county subdivision, 160 place, 500 congressional district
(116th Congress), 610/620 state legislative districts (2018 plans), 155 place-county parts.
"""
import csv, glob, io, os, sys, zipfile

SRC, OUT = sys.argv[1], sys.argv[2]
LEVELS = {'040': 'state', '050': 'county', '060': 'cousub', '160': 'place', '500': 'cd116',
          '610': 'sldu2018', '620': 'sldl2018', '155': 'place_county_part'}
COLS = ['geo_id', 'geoid', 'stusab', 'name', 'funcstat', 'lsadc', 'arealand_m2', 'areawater_m2', 'intptlat', 'intptlon',
        'pop', 'hispanic', 'nh_white', 'nh_black', 'nh_aian', 'nh_asian', 'nh_nhpi', 'nh_other', 'nh_multi',
        'vap', 'vap_hispanic', 'vap_nh_white', 'vap_nh_black', 'vap_nh_aian', 'vap_nh_asian', 'vap_nh_nhpi',
        'vap_nh_other', 'vap_nh_multi', 'housing_units', 'occupied_units',
        'gq_total', 'gq_correctional_adult', 'gq_nursing', 'gq_college', 'gq_military']

def main():
    os.makedirs(OUT, exist_ok=True)
    files = {l: open(os.path.join(OUT, 'dec2020_pl_%s.csv' % n), 'w', newline='', encoding='utf-8') for l, n in LEVELS.items()}
    writers = {l: csv.writer(f) for l, f in files.items()}
    for w in writers.values():
        w.writerow(COLS)
    counts = {l: 0 for l in LEVELS}
    for path in sorted(glob.glob(os.path.join(SRC, '??2020.pl.zip'))):
        st = os.path.basename(path)[:2]
        z = zipfile.ZipFile(path)
        geo = {}
        with z.open('%sgeo2020.pl' % st) as f:
            for line in io.TextIOWrapper(f, encoding='latin-1'):
                p = line.rstrip('\n').split('|')
                if p[2] in LEVELS and p[4] == '00':
                    geo[p[7]] = [p[2], p[8], p[9], p[1], p[87], p[88], p[94], p[84], p[85], p[92], p[93]]
                elif p[2] == '750':
                    pass
        maxrec = max(geo)
        vals = {k: [] for k in geo}
        for seg, idx in (('00001', [5, 77, 80, 81, 82, 83, 84, 85, 86]),
                         ('00002', [5, 77, 80, 81, 82, 83, 84, 85, 86, 149, 150]),
                         ('00003', [5, 7, 9, 12, 13])):
            with z.open('%s%s2020.pl' % (st, seg)) as f:
                for line in io.TextIOWrapper(f, encoding='latin-1'):
                    rec = line[15:22]  # LOGRECNO sits at a fixed offset: PLST|XX|000|0N|NNNNNNN|
                    v = vals.get(rec)
                    if v is not None:
                        p = line.rstrip('\n').split('|')
                        assert p[4] == rec
                        v.extend(p[i] for i in idx)
                    if rec > maxrec:
                        break
        for rec in sorted(geo):
            g = geo[rec]
            writers[g[0]].writerow(g[1:] + vals[rec])
            counts[g[0]] += 1
        print(st, len(geo), flush=True)
    for f in files.values():
        f.close()
    print({LEVELS[l]: c for l, c in counts.items()})

main()
