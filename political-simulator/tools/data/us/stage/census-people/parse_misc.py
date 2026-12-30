#!/usr/bin/env python3
"""Apportionment tables, urban/rural, Island Areas 2020, national projections 2023 -> tidy CSV.

Usage: python3 -I parse_misc.py <raw_dir (…/raw/census-people)> <stage_dir>
Needs openpyxl (present in the system Python here).
"""
import csv, io, os, re, sys, zipfile, collections
import openpyxl

RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

def wr(name, header, rows):
    with open(os.path.join(OUT, name), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(header); n = 0
        for r in rows:
            w.writerow(r); n += 1
    print('%-44s %7d rows' % (name, n))

def sheet(path, idx=0):
    wb = openpyxl.load_workbook(os.path.join(RAW, path), read_only=True, data_only=True)
    ws = wb.worksheets[idx] if isinstance(idx, int) else wb[idx]
    blank = 0
    for row in ws.iter_rows(values_only=True):
        if not any(c is not None for c in row):
            blank += 1
            if blank > 50:      # some sheets declare a million formatted-but-empty rows
                break
            continue
        blank = 0
        yield row

clean = lambda s: re.sub(r'\d+$', '', str(s)).strip() if s is not None else ''

# ------------------------------------------------------------------ apportionment
def apportionment():
    # 1) historical resident population + seats, 1910-2020 (apportionment.csv)
    rows = []
    with open(os.path.join(RAW, 'apportionment/apportionment.csv'), encoding='utf-8-sig', newline='') as f:
        for r in csv.DictReader(f):
            n = lambda k: r[k].replace(',', '').strip()
            rows.append([r['Name'], r['Geography Type'], r['Year'], n('Resident Population'), n('Number of Representatives'),
                         n('Change in Number of Representatives'), n('Average Apportionment Population Per Representative'),
                         r['Resident Population Density']])
    wr('apportionment_history_1910_2020.csv', ['name', 'geo_type', 'year', 'resident_pop', 'seats', 'seat_change',
                                                'avg_apportionment_pop_per_seat', 'density_per_sq_mi'], rows)
    # 2) 2020 and 2010 apportionment / resident / overseas population (Table A) + seats (Table 1)
    seats = {}
    for row in sheet('apportionment/apportionment-2020-table01.xlsx'):
        if isinstance(row[1], (int, float)) and isinstance(row[2], (int, float)):
            seats[clean(row[0])] = (int(row[2]), '' if row[3] is None else int(row[3]))
    rows = []
    for row in sheet('apportionment/apportionment-2020-tableA.xlsx'):
        if isinstance(row[1], (int, float)):
            nm = clean(row[0]); s = seats.get(nm, ('', ''))
            rows.append([nm] + [int(x) for x in row[1:7]] + list(s))
    wr('apportionment_2020.csv', ['name', 'apportionment_pop_2020', 'resident_pop_2020', 'overseas_pop_2020',
                                  'apportionment_pop_2010', 'resident_pop_2010', 'overseas_pop_2010', 'seats_2020',
                                  'seat_change_from_2010'], rows)
    # 3) apportionment population and seats per state 1910-2020 (Table C2, wide panels)
    out = []; hdr = None
    for row in sheet('apportionment/apportionment-2020-tableC2.xlsx'):
        if row[0] == 'State':
            continue
        if row[0] is None and row[1] and 'Apportionment population' in str(row[1]):
            hdr = row; continue
        if hdr and row[0] and isinstance(row[1], (int, float)):
            for i, h in enumerate(hdr):
                if h and 'Apportionment population' in str(h):
                    yr = int(str(h)[:4])
                    ap, st = row[i], row[i + 1]
                    out.append([clean(row[0]), yr, '' if ap in (None, 'X') else int(ap), '' if st in (None, 'X') else st])
    out.sort(key=lambda r: (r[0], r[1]))
    wr('apportionment_pop_seats_1910_2020.csv', ['name', 'census_year', 'apportionment_pop', 'seats'], out)
    # 4) priority values 2020 (seats 51..440)
    wr('apportionment_priority_values_2020.csv', ['state', 'house_seat', 'state_seat', 'priority_value'],
       ([r[0], r[1], r[2], r[3]] for r in sheet('apportionment/2020PriorityValues.xlsx') if isinstance(r[1], (int, float))))

# ------------------------------------------------------------------ urban / rural
def urban():
    rows = []
    for r in sheet('urban/State_Urban_Rural_Pop_2020_2010.xlsx', 0):
        if r[0] and str(r[0]).isdigit():
            rows.append([r[0], r[1], r[2], r[3], r[4], r[6], r[8], r[9], r[11]])
    wr('urban_rural_state_2020_2010.csv', ['state_fips', 'usps', 'name', 'pop2020', 'urban2020', 'rural2020',
                                          'pop2010', 'urban2010', 'rural2010'], rows)
    rows = []
    for sh, tag in (('2020_UA_COUNTY', '2020 counties'), ('CT_2022', 'CT planning regions 2022')):
        for r in sheet('urban/2020_UA_COUNTY.xlsx', sh):
            if r[0] and str(r[0]).isdigit():
                rows.append([str(r[0]).zfill(2) + str(r[1]).zfill(3), r[3], r[4], r[5], r[6], r[11], r[13], r[15], r[21], tag])
    wr('urban_rural_county_2020.csv', ['fips', 'name', 'pop2020', 'housing_units2020', 'land_m2', 'urban_pop',
                                      'urban_housing_units', 'urban_land_m2', 'rural_pop', 'vintage'], rows)

# ------------------------------------------------------------------ Island Areas 2020
def islands():
    rows = []
    for fn, area in (('american-samoa', 'AS'), ('commonwealth-northern-mariana-islands', 'MP'), ('guam', 'GU'),
                     ('us-virgin-islands', 'VI')):
        for t, what in (('01', 'population'), ('03', 'housing_units')):
            with open(os.path.join(RAW, 'island-areas/%s-phc-table%s.csv' % (fn, t)), encoding='utf-8-sig', newline='') as f:
                for r in csv.reader(f):
                    if len(r) >= 3 and r[0].strip() and re.fullmatch(r'[\d,]+', r[1].strip() or 'x') and re.fullmatch(r'[\d,]+', r[2].strip() or 'x'):
                        rows.append([area, what, r[0].strip(), r[1].replace(',', ''), r[2].replace(',', '')])
    wr('island_areas_2020_counts.csv', ['area', 'measure', 'geography', 'census2010', 'census2020'], rows)
    # full demographic profile, territory level (sumlev 040), labelled via the table matrix
    rows = []
    for area, mx in (('as', 'american-samoa'), ('mp', 'cnmi'), ('gu', 'guam'), ('vi', 'usvi')):
        bytable = collections.defaultdict(list); title = {}
        for r in sheet('island-areas/docs/2020-iac-%s-table-matrix.xlsx' % mx, 0):
            if r[0] and re.fullmatch(r'[a-z]{2}\d+', str(r[0])):
                if r[2] is None:
                    title[r[0]] = str(r[1])
                elif re.fullmatch(r'DP[A-Z]{2}\d{7}', str(r[2])):
                    bytable[str(r[0]).lower()].append((r[0], str(r[2]), str(r[1])))
        # segment membership comes from the "Table Segments" sheet (the per-field segment column of the
        # USVI matrix is wrong for table vi86)
        order = sorted((int(r[0]), int(r[1]), str(r[2]).lower()) for r in sheet('island-areas/docs/2020-iac-%s-table-matrix.xlsx' % mx, 1)
                       if isinstance(r[0], (int, float)))
        fields = collections.defaultdict(list)
        for seg, _, tb in order:
            fields[seg].extend(bytable[tb])
        z = zipfile.ZipFile(os.path.join(RAW, 'island-areas/%s2020.dp.zip' % area))
        with z.open('%sgeo2020.dp' % area) as f:
            geo = {}
            for line in io.TextIOWrapper(f, encoding='latin-1'):
                p = line.rstrip('\n').split('|')
                if p[2] == '040':
                    geo[p[7]] = p[87]
        for seg in sorted(fields):
            with z.open('%s%05d2020.dp' % (area, seg)) as f:
                for line in io.TextIOWrapper(f, encoding='latin-1'):
                    p = line.rstrip('\n').split('|')
                    if p[4] in geo:
                        assert len(p) - 5 == len(fields[seg]), (area, seg, len(p) - 5, len(fields[seg]))
                        for (tb, ref, label), v in zip(fields[seg], p[5:]):
                            rows.append([area.upper(), geo[p[4]], tb, title.get(tb, ''), ref, label, v])
    wr('island_areas_2020_profile.csv', ['area', 'name', 'table', 'table_title', 'field', 'label', 'value'], rows)

# ------------------------------------------------------------------ national projections 2023
def projections():
    D = os.path.join(RAW, 'popproj/2023')
    grp = {('0', '0'): 'total', ('2', '0'): 'hispanic', ('1', '1'): 'nh_white', ('1', '2'): 'nh_black', ('1', '3'): 'nh_aian',
           ('1', '4'): 'nh_asian', ('1', '5'): 'nh_nhpi', ('1', '6'): 'nh_multi'}
    rows = []
    for s in ('mid', 'hi', 'low', 'zero'):
        with open(os.path.join(D, 'np2023_d1_%s.csv' % s), encoding='utf-8-sig', newline='') as f:
            for r in csv.DictReader(f):
                if r['SEX'] == '0' and (r['ORIGIN'], r['RACE']) in grp:
                    a = [int(r['POP_%d' % i]) for i in range(0, 101)]
                    rows.append([s, r['YEAR'], grp[(r['ORIGIN'], r['RACE'])], r['TOTAL_POP'], sum(a[:18]), sum(a[18:65]),
                                 sum(a[65:]), sum(a[85:])])
    wr('popproj2023_national.csv', ['series', 'year', 'group', 'pop', 'age_0_17', 'age_18_64', 'age_65p', 'age_85p'], rows)
    comp = collections.defaultdict(dict)
    for s in ('mid', 'hi', 'low', 'zero'):
        p = os.path.join(D, 'np2023_d2_%s.csv' % s)
        if os.path.exists(p):
            for r in csv.DictReader(open(p, encoding='utf-8-sig', newline='')):
                if r['RACE_HISP'] == '0' and r['SEX'] == '0':
                    comp[(s, r['YEAR'])]['births'] = r['BIRTHS']
        for k, col, key in (('d3', 'TOTAL_DEATHS', 'deaths'), ('d4', 'TOTAL_NIM', 'net_international_migration')):
            p = os.path.join(D, 'np2023_%s_%s.csv' % (k, s))
            if os.path.exists(p):
                for r in csv.DictReader(open(p, encoding='utf-8-sig', newline='')):
                    if r['RACE_HISP'] == '0' and r['SEX'] == '0':
                        comp[(s, r['YEAR'])][key] = r[col]
    wr('popproj2023_components.csv', ['series', 'year', 'births', 'deaths', 'net_international_migration'],
       ([s, y, v.get('births', ''), v.get('deaths', ''), v.get('net_international_migration', '')] for (s, y), v in sorted(comp.items())))
    wr('popproj2023_tfr.csv', None or ['year', 'total', 'fb_hispanic', 'fb_nh_api', 'fb_nh_other', 'nb_api', 'nb_white', 'nb_other'],
       (list(r.values()) for r in csv.DictReader(open(os.path.join(D, 'np2023_a5.csv'), encoding='utf-8-sig', newline=''))))
    wr('popproj2023_life_expectancy.csv', ['nativity', 'sex', 'group', 'year', 'e0'],
       (list(r.values()) for r in csv.DictReader(open(os.path.join(D, 'np2023_a3.csv'), encoding='utf-8-sig', newline=''))))
    years = {'2023', '2030', '2040', '2050', '2060', '2080', '2100'}
    wr('popproj2023_asfr_total_anchor_years.csv', ['year'] + ['asfr_%d' % a for a in range(14, 55)],
       ([r['YEAR']] + [r.get('ASFR_%d' % a, '') for a in range(14, 55)]
        for r in csv.DictReader(open(os.path.join(D, 'np2023_a1.csv'), encoding='utf-8-sig', newline=''))
        if r['GROUP'] == '0' and r['YEAR'] in years))
    wr('popproj2023_asdr_total_anchor_years.csv', ['sex', 'year'] + ['asdr_%d' % a for a in range(0, 101)],
       ([r['SEX'], r['YEAR']] + [r.get('ASDR_%d' % a, '') for a in range(0, 101)]
        for r in csv.DictReader(open(os.path.join(D, 'np2023_a2.csv'), encoding='utf-8-sig', newline=''))
        if r['GROUP'] == '0' and r['NATIVITY'] == '0' and r['YEAR'] in years))

# ------------------------------------------------------------------ apportionment 1789-2010 (CPH-2-1 Table 3, PDF)
def apportionment_1789():
    """Needs the text of 2010-cph-2-1-table-3.pdf: run  pdftotext -layout <pdf> <txt>  first (poppler)."""
    txt = os.path.join(RAW, 'apportionment/history/2010-cph-2-1-table-3.txt')
    if not os.path.exists(txt):
        print('SKIP apportionment_1789: %s missing (pdftotext -layout the pdf first)' % txt); return
    y1 = [2010, 2000, 1990, 1980, 1970, 1960, 1950, 1940, 1930, 1920, 1910, 1900]
    y2 = [1890, 1880, 1870, 1860, 1850, 1840, 1830, 1820, 1810, 1800, 1790, 1789]
    tok = r'(?:\(X\)|[\dl]+)'
    seats = collections.defaultdict(dict); flags = []
    def put(name, years, vals):
        name = name.replace('\ufb01', 'fi').strip()
        if 'Region' in name or 'Division' in name or name == 'State':
            return
        for y, v in zip(years, vals):
            if v == '(X)':
                seats[name][y] = ''
            else:
                if not v.isdigit():
                    flags.append((name, y, v)); v = v.replace('l', '1')   # OCR-like glyph in the PDF text layer
                seats[name][y] = int(v)
    for line in open(txt, encoding='utf-8'):
        m = re.match(r'\s*([A-Z][A-Za-z\ufb01 ]+?)\s*(?:\. ?)+\s*((?:%s\s+){11}%s)\s*$' % (tok, tok), line)
        if m:
            put(m.group(1), y1, m.group(2).split()); continue
        m = re.match(r'\s*((?:%s\s+){12})([A-Z][A-Za-z\ufb01 ]+?)\s*$' % tok, line)
        if m:
            put(m.group(2), y2, m.group(1).split())
    rows = [[n, y, seats[n].get(y, '')] for n in sorted(seats) for y in sorted(y1 + y2)]
    wr('apportionment_seats_1789_2010.csv', ['name', 'apportionment_year(1789=Constitution)', 'seats'], rows)
    print('   states parsed: %d; glyph fixes: %s' % (len(seats), flags))
    for y in sorted(y1 + y2):
        us = seats.get('United States', {}).get(y)
        tot = sum(v[y] for n, v in seats.items() if n != 'United States' and isinstance(v.get(y), int))
        if us != tot:
            print('   CHECK %d: United States row %s vs sum of states %s' % (y, us, tot))

for fn in (apportionment, apportionment_1789, urban, islands, projections):
    fn()
