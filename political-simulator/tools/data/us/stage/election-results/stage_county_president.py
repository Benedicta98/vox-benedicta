#!/usr/bin/env python3
# County-level presidential results -> one tidy row per (year, county unit).
# usage: python3 -I stage_county_president.py <out csv> <medsl countypres csv> [--fallback YEAR=<tonmcg csv> ...]
# Accepts both MEDSL layouts: GitHub 2000-2016 (columns county, FIPS) and Dataverse 2000-2024 (county_name, county_fips, mode).
# Fallback files (media-scraped, NOT official) are only used for years absent from the MEDSL file.
import sys, csv, collections
out, medsl = sys.argv[1], sys.argv[2]
fallback = dict(a.split('=', 1) for a in sys.argv[4:]) if len(sys.argv) > 3 and sys.argv[3] == '--fallback' else {}
STATE_FIPS = {}
# geography harmonisation (applied to every year so that a county keeps one id over 2000-2024)
REMAP = {'36000': '29095',   # Kansas City, MO (reported by its own election board) -> Jackson County
         '51515': '51019',   # Bedford city, VA merged into Bedford County in 2013
         '51560': '51005',   # Clifton Forge city, VA -> Alleghany County (2001)
         '46113': '46102',   # Shannon County, SD renamed Oglala Lakota County (2015)
         '02270': '02158',   # Wade Hampton Census Area, AK renamed Kusilvak (2015)
         '12025': '12086'}   # Dade County, FL -> Miami-Dade (1997), defensive
agg = collections.defaultdict(lambda: [0, 0, 0, 0])   # (year, unit) -> dem, rep, other, total-from-candidates
tot = {}; names = {}; src = {}; notes = collections.Counter()
def unit(year, st, fips, name):
    """returns (unit id, kind). Alaska reports by election (state house) district, not borough -> one statewide unit 02000.
    Rows without a county FIPS (statewide write-ins, UOCAVA, federal precinct) -> <state fips>000."""
    f = fips.strip()
    if f in ('', 'NA'):
        notes['no_fips_rows'] += 1; return None
    f = str(int(float(f))).zfill(5)
    if f[:2] == '02': return '02000'
    return REMAP.get(f, f)
with open(medsl, encoding='utf8', errors='replace') as fh:
    for r in csv.DictReader(fh):
        y = int(r['year']); st = r['state_po']
        fips = r.get('county_fips', r.get('FIPS', '')); nm = r.get('county_name', r.get('county', ''))
        v = r['candidatevotes']
        v = 0 if v in ('NA', '') else int(float(v))
        u = unit(y, st, fips, nm)
        if u is None:
            if v: notes['votes_in_no_fips_rows_%d' % y] += v
            continue
        p = r['party'].lower()
        k = 0 if p == 'democrat' else 1 if p == 'republican' else 2
        a = agg[(y, u)]; a[k] += v; a[3] += v
        tv = r.get('totalvotes', '')
        if tv not in ('NA', ''): tot.setdefault((y, u, fips), int(float(tv)))
        names.setdefault(u, (st, 'Alaska (statewide; reported by election district)' if u == '02000' else nm.title())); src[(y, u)] = 'MEDSL'
years_medsl = sorted({y for y, _ in agg})
for ys, path in fallback.items():
    y = int(ys)
    if y in years_medsl: continue
    with open(path, encoding='utf8') as fh:
        for r in csv.DictReader(fh):
            f = (r.get('county_fips') or r.get('combined_fips')).zfill(5)
            u = '02000' if f[:2] == '02' else '11001' if f[:2] == '11' else REMAP.get(f, f)
            d, g, t = int(float(r['votes_dem'])), int(float(r['votes_gop'])), int(float(r['total_votes']))
            a = agg[(y, u)]; a[0] += d; a[1] += g; a[2] += t - d - g; a[3] += t
            names.setdefault(u, (r.get('state_name', r.get('state_abbr', '')), r['county_name'])); src[(y, u)] = 'fallback:tonmcg(media-scraped)'
# total votes: MEDSL totalvotes is per original county row; sum over merged units
tsum = collections.Counter()
for (y, u, f), t in tot.items(): tsum[(y, REMAP.get(str(int(float(f))).zfill(5), str(int(float(f))).zfill(5)) if not str(int(float(f))).zfill(5).startswith('02') else '02000')] += t
with open(out, 'w', newline='', encoding='utf8') as fh:
    w = csv.writer(fh); w.writerow(['year', 'fips', 'state', 'county', 'dem', 'rep', 'other', 'total', 'dem_2p_pct', 'source'])
    for (y, u) in sorted(agg):
        d, r_, o, t = agg[(y, u)]
        w.writerow([y, u, names[u][0], names[u][1], d, r_, o, t, round(100 * d / (d + r_), 2) if d + r_ else '', src[(y, u)]])
nat = collections.defaultdict(lambda: [0, 0, 0, 0, 0])
for (y, u), a in agg.items():
    for i in range(4): nat[y][i] += a[i]
    nat[y][4] += 1
for y in sorted(nat): print(y, 'units', nat[y][4], 'D', nat[y][0], 'R', nat[y][1], 'other', nat[y][2], 'total', nat[y][3], 'MEDSL totalvotes sum', sum(v for (yy, u), v in tsum.items() if yy == y))
print(dict(notes))
