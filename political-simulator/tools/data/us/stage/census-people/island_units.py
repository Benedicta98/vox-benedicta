#!/usr/bin/env python3
"""2020 Island Areas Censuses, Demographic Profile summary files -> one row per territory (summary level 040)
and per county equivalent (050) with the cells the `units` builder needs for its profile vector.

Usage: python3 -I island_units.py <raw_dir (.../raw/census-people)> <stage_dir (.../stage/census-people)>

Inputs:  <raw>/island-areas/{as,gu,mp,vi}2020.dp.zip           (geo header + 4 data segments, pipe-delimited, no header rows)
         <stage>/island_areas_2020_profile.csv                  (written by parse_misc.py: the cell dictionary - table, field, label -
                                                                 in file order, with the territory-level values)
Output:  <stage>/island_areas_2020_units.csv

The cell dictionary is taken from the staged territory-level profile (which parse_misc.py labelled from the Census table
matrices). This script re-reads the territory row of every segment and requires all of its values to be identical to the
staged ones before it trusts the positions for the county-equivalent rows. Cells are picked by table number and label,
never by a hard-coded position. Standard library only.
"""
import csv, io, os, re, sys, zipfile

RAW, OUT = sys.argv[1], sys.argv[2]
AREAS = (('as', 'AS'), ('gu', 'GU'), ('mp', 'MP'), ('vi', 'VI'))

# key -> (table number, label test, which match). Labels are compared after stripping blanks and a trailing colon.
eq = lambda s: (lambda lab: lab == s)
sw = lambda s: (lambda lab: lab.startswith(s))
CELLS = [
    ('pop',              1, eq('Total'), 0),
    ('median_age',       2, eq('Both sexes'), 0),
    ('pop18',            4, eq('Total'), 0),
    ('pop65',            7, eq('Total'), 0),
    ('white_alone',      8, eq('White'), 0),
    ('black_alone',      8, eq('Black or African American'), 0),
    ('asian_alone',      8, eq('Asian'), 0),
    ('aian_alone',       8, eq('American Indian and Alaska Native'), 0),
    ('hispanic',         9, sw('Hispanic or Latino (of any race)'), 0),
    ('nh_white_alone',   9, eq('White'), 0),                       # only the U.S. Virgin Islands table has it
    ('nh_black_alone',   9, eq('Black or African American'), 0),   # only the U.S. Virgin Islands table has it
    ('edu_pop25',       18, eq('Total'), 0),
    ('edu_ba',          18, sw("Bachelor's degree"), 0),           # CNMI label reads "Bachelor's degree or higher" but the cell is the bachelor's line (checked below)
    ('edu_grad',        18, eq('Graduate or professional degree'), 0),
    ('ba_pct_published', 20, sw("Bachelor's degree or higher (percent)"), 0),
    ('vet_universe',    36, eq('Total'), 0),
    ('veterans',        36, eq('Civilian veterans'), 0),
    ('nativity_universe', 41, eq('Total'), 0),
    ('born_elsewhere',  41, eq('Born elsewhere'), 0),
    ('pop16_universe',  49, eq('Total'), 0),
    ('civ_labor_force', 49, eq('Civilian labor force'), 0),
    ('unemployed',      49, eq('Unemployed'), 0),
    ('unemp_pct_published', 51, sw('Unemployed civilian labor force (percent)'), 0),
    ('emp_total',       58, eq('Total'), 0),
    ('ind_agri_mining', 58, sw('Agriculture, forestry, fishing and hunting, and mining'), 0),
    ('ind_manufacturing', 58, eq('Manufacturing'), 0),
    ('cow_total',       59, eq('Total'), 0),
    ('cow_gov',         59, eq('Government workers'), 0),
    ('hi_universe',     60, eq('Total'), 0),
    ('uninsured',       60, eq('No health insurance coverage'), 0),
    ('med_hh_income_2019', 63, sw('Median household income in 2019'), 0),
    ('pov_universe',    90, eq('Total'), 0),
    ('pov_below',       90, sw('Income in 2019 below poverty level'), 0),
    ('occupied_units',  96, eq('Total'), 0),
    ('owner_occ',       96, eq('Owner-occupied housing units'), 0),
]
OPTIONAL = {'nh_white_alone', 'nh_black_alone'}

norm = lambda s: re.sub(r'\s+', ' ', s).strip().rstrip(':').strip()

dictionary = {}
with open(os.path.join(OUT, 'island_areas_2020_profile.csv'), encoding='utf-8', newline='') as f:
    for r in csv.DictReader(f):
        dictionary.setdefault(r['area'], []).append(r)

header = ['area', 'sumlev', 'geoid', 'name', 'namelsad', 'funcstat', 'aland_m2', 'awater_m2', 'intptlat', 'intptlon',
          'pop100', 'hu100'] + [c[0] for c in CELLS]
rows = []
for lo, up in AREAS:
    cells = dictionary[up]
    z = zipfile.ZipFile(os.path.join(RAW, 'island-areas/%s2020.dp.zip' % lo))
    geo = {}                      # logrecno -> header fields
    with z.open('%sgeo2020.dp' % lo) as f:
        for line in io.TextIOWrapper(f, encoding='latin-1'):
            p = line.rstrip('\n').split('|')
            if p[2] in ('040', '050'):
                geo[p[7]] = p
    values = {k: [] for k in geo}   # logrecno -> all cells in dictionary order
    seg = 1
    while '%s%05d2020.dp' % (lo, seg) in z.namelist():
        with z.open('%s%05d2020.dp' % (lo, seg)) as f:
            for line in io.TextIOWrapper(f, encoding='latin-1'):
                p = line.rstrip('\n').split('|')
                if p[4] in values:
                    values[p[4]].extend(p[5:])
        seg += 1
    top = [k for k, p in geo.items() if p[2] == '040']
    assert len(top) == 1, (up, top)
    for k, v in values.items():
        assert len(v) == len(cells), (up, k, len(v), len(cells))
    # the territory row must reproduce the staged dictionary values cell by cell
    bad = [(c['field'], c['value'], v) for c, v in zip(cells, values[top[0]]) if c['value'] != v]
    assert not bad, (up, bad[:5])
    pick = {}
    for key, tno, test, which in CELLS:
        hits = [i for i, c in enumerate(cells) if c['table'] == '%s%d' % (lo, tno) and test(norm(c['label']))]
        if len(hits) <= which:
            assert key in OPTIONAL, (up, key, 'cell not found')
            pick[key] = None
        else:
            pick[key] = hits[which]
    for k in sorted(geo):
        p, v = geo[k], values[k]
        row = [up, p[2], p[9], p[86], p[87], p[88], p[84], p[85], p[92], p[93], p[90], p[91]]
        got = {key: ('' if pick[key] is None else v[pick[key]]) for key, *_ in CELLS}
        num = lambda s: float(s) if re.fullmatch(r'-?\d+(\.\d+)?', s or '') else None
        # guards: the profile total is the census count; education lines add up; published percentages agree
        assert got['pop'] == p[90], (up, p[9], got['pop'], p[90])
        if num(got['edu_pop25']):
            share = 100 * (num(got['edu_ba']) + num(got['edu_grad'])) / num(got['edu_pop25'])
            assert num(got['ba_pct_published']) is None or abs(share - num(got['ba_pct_published'])) < 0.051, (up, p[9], share, got['ba_pct_published'])
        if num(got['civ_labor_force']):
            share = 100 * num(got['unemployed']) / num(got['civ_labor_force'])
            assert num(got['unemp_pct_published']) is None or abs(share - num(got['unemp_pct_published'])) < 0.051, (up, p[9], share, got['unemp_pct_published'])
        rows.append(row + [got[key] for key, *_ in CELLS])

with open(os.path.join(OUT, 'island_areas_2020_units.csv'), 'w', newline='', encoding='utf-8') as f:
    w = csv.writer(f)
    w.writerow(header)
    w.writerows(rows)
print('island_areas_2020_units.csv %d rows (%d territories, %d county equivalents)' % (
    len(rows), sum(1 for r in rows if r[1] == '040'), sum(1 for r in rows if r[1] == '050')))
