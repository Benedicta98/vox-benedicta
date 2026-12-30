#!/usr/bin/env python3
"""BEA regional accounts -> tidy county-level stage files.

usage: python3 -I parse_bea_county.py <raw/economy/bea dir> <census gazetteer counties .txt> <stage/economy dir>

Outputs:
  bea_county_crosswalk.csv     every 2026 Census county / county equivalent (50 states + DC) -> BEA area code
  county_profile_latest.csv    one row per BEA county area with 2025 data: GDP, income, population, sectors
  county_history.csv           1969-2025 population, personal income, per-capita income; 2001-2025 GDP (current, real)
  county_employment_2022.csv   BEA employment by NAICS sector, 2022 (table discontinued after the Nov 2023 release)
  _checks_county.txt
"""
import csv
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bea_common import Table, STATE_FIPS, fmt, write_csv  # noqa: E402

RAW, GAZ, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)
P = lambda *a: os.path.join(RAW, *a)  # noqa: E731
checks = []


def log(s):
    print(s)
    checks.append(s)


g1 = Table(P('x_CAGDP1', 'CAGDP1__ALL_AREAS_2001_2025.csv'))
g2 = Table(P('x_CAGDP2', 'CAGDP2__ALL_AREAS_2001_2025.csv'))
i1 = Table(P('x_CAINC1', 'CAINC1__ALL_AREAS_1969_2025.csv'))
i4 = Table(P('x_CAINC4', 'CAINC4__ALL_AREAS_1969_2025.csv'))
i30 = Table(P('x_CAINC30', 'CAINC30__ALL_AREAS_1969_2025.csv'))
emp = Table(P('x_CAEMP25N', 'CAEMP25N__ALL_AREAS_2001_2022.csv'))
for name, t in [('CAGDP1', g1), ('CAGDP2', g2), ('CAINC1', i1), ('CAINC4', i4), ('CAINC30', i30), ('CAEMP25N', emp)]:
    log(f'{name}: periods {t.periods[0]}..{t.periods[-1]}; areas {len(t.names)}; {t.last_updated}')
Y = g1.periods[-1]
Yi = int(Y)


def is_county(f):
    return f[:2] in STATE_FIPS and not f.endswith('000')


def clean(nm):
    return nm.rstrip('*').strip()


ACTIVE = [f for f in i1.geos() if is_county(f) and i1.get(f, 2, Y) is not None]
log(f'BEA county areas with {Y} population: {len(ACTIVE)}; with {Y} GDP: '
    f'{sum(1 for f in g1.geos() if is_county(f) and g1.get(f, 3, Y) is not None)}')

# ---------------------------------------------------------------- crosswalk Census county -> BEA area
gaz = []
with open(GAZ, encoding='utf-8') as fh:
    rd = csv.reader(fh, delimiter='|')
    hdr = [h.strip() for h in next(rd)]
    for r in rd:
        d = dict(zip(hdr, [x.strip() for x in r]))
        if d['GEOID'][:2] in STATE_FIPS:
            gaz.append(d)
by_state_name = {(d['GEOID'][:2], d['NAME'].lower()): d['GEOID'] for d in gaz}
combo = {}  # census fips -> bea code
notes = {}
for f in ACTIVE:
    nm = clean(i1.names[f])
    if f.startswith('519'):  # Virginia combination areas: "<county>, <city> + <city>, VA"
        parts = [p.strip() for p in re.split(r',|\+', nm.rsplit(',', 1)[0]) if p.strip()]
        for k, p in enumerate(parts):
            p2 = re.sub(r'\s+City$', '', p) if k > 0 else p
            key = ('51', (p2 + (' County' if k == 0 else ' city')).lower())
            if key not in by_state_name:
                raise SystemExit(f'cannot resolve Virginia component {p!r} of {f} {nm}')
            combo[by_state_name[key]] = f
            notes[by_state_name[key]] = 'Virginia combination area'
    elif f == '15901':
        combo['15009'] = f
        combo['15005'] = f
        notes['15009'] = notes['15005'] = 'Maui + Kalawao combination'
rows, unmatched = [], []
active = set(ACTIVE)
for d in gaz:
    c = d['GEOID']
    b = combo.get(c, c if c in active else '')
    if not b:
        unmatched.append((c, d['NAME']))
    rows.append([c, d['USPS'], d['NAME'], b, clean(i1.names[b]) if b else '', notes.get(c, '')])
n = write_csv(os.path.join(OUT, 'bea_county_crosswalk.csv'),
              ['census_fips', 'usps', 'census_name', 'bea_fips', 'bea_name', 'note'], rows)
used = {r[3] for r in rows if r[3]}
log(f'bea_county_crosswalk.csv rows {n} (Census 2026 gazetteer, 50 states + DC); unmatched Census counties: {unmatched}')
log(f'BEA active areas not referenced by any Census county: {sorted(active - used)}')
log(f'Census counties folded into combination areas: {sum(1 for r in rows if r[5])} -> {len(set(combo.values()))} BEA areas')

# ---------------------------------------------------------------- sector groups with suppression handling
def v2(f, ln, y=None):
    return g2.get(f, ln, y or Y)


LEAVES = [3, 6, 10, 11, 12, 34, 35, 36, 45, 51, 56, 60, 64, 65, 69, 70, 76, 79, 82, 83]
# published additive relations between CAGDP2 lines (line -> leaf lines)
EQS = {1: LEAVES, 2: [x for x in LEAVES if x != 83], 87: [3, 6], 88: [34, 35], 89: [10, 36], 90: [12, 45],
       91: [3, 6, 11, 12], 92: [10, 34, 35, 36, 45, 51, 56, 60, 64, 65, 69, 70, 76, 79, 82],
       50: [51, 56], 59: [60, 64, 65], 68: [69, 70], 75: [76, 79]}
GKEYS = ['agri', 'mining_energy', 'construction', 'manufacturing', 'trade_transport', 'info_fin_prof', 'edu_health',
         'leisure_other', 'government']
GLEAVES = {'agri': [3], 'mining_energy': [6, 10], 'construction': [11], 'manufacturing': [12],
           'trade_transport': [34, 35, 36], 'info_fin_prof': [45, 51, 56, 60, 64, 65], 'edu_health': [69, 70],
           'leisure_other': [76, 79, 82], 'government': [83]}


def groups(f, y=None):
    """9 group sums for one area. Suppressed (D) leaves are recovered only where the published additive
    relations determine the group sum exactly (linear algebra on the disclosed aggregates); such values are
    flagged 'derived'. Returns (values, total, derived group names, missing group names)."""
    val = {ln: v2(f, ln, y) for ln in LEAVES}
    tot = v2(f, 1, y)
    unk = [ln for ln in LEAVES if val[ln] is None]
    if not unk:
        return {k: sum(val[ln] for ln in GLEAVES[k]) for k in GKEYS}, tot, [], []
    idx = {ln: i for i, ln in enumerate(unk)}
    rows = []
    for line, leaves in EQS.items():
        rhs = v2(f, line, y)
        if rhs is None:
            continue
        row = [0.0] * (len(unk) + 1)
        for ln in leaves:
            if val[ln] is None:
                row[idx[ln]] = 1.0
            else:
                rhs -= val[ln]
        if any(row[:-1]):
            row[-1] = rhs
            rows.append(row)
    # reduced row echelon form
    piv, r = [], 0
    for c in range(len(unk)):
        k = next((i for i in range(r, len(rows)) if abs(rows[i][c]) > 1e-9), None)
        if k is None:
            continue
        rows[r], rows[k] = rows[k], rows[r]
        d = rows[r][c]
        rows[r] = [x / d for x in rows[r]]
        for i in range(len(rows)):
            if i != r and abs(rows[i][c]) > 1e-9:
                m = rows[i][c]
                rows[i] = [x - m * y2 for x, y2 in zip(rows[i], rows[r])]
        piv.append(c)
        r += 1
    g, derived, miss = {}, [], []
    for k in GKEYS:
        known = sum(val[ln] for ln in GLEAVES[k] if val[ln] is not None)
        need = [idx[ln] for ln in GLEAVES[k] if val[ln] is None]
        if not need:
            g[k] = known
            continue
        c = [0.0] * (len(unk) + 1)
        for i in need:
            c[i] = 1.0
        acc = 0.0
        for row, pc in zip(rows, piv):  # eliminate with pivot rows; c is in the row space iff it reduces to zero
            if abs(c[pc]) > 1e-9:
                m = c[pc]
                c = [x - m * y2 for x, y2 in zip(c, row)]
                acc += m * row[-1]
        if all(abs(x) < 1e-9 for x in c[:-1]):
            g[k] = known + acc
            derived.append(k)
        else:
            g[k] = None
            miss.append(k)
    return g, tot, derived, miss


us_g, us_tot, _, _ = groups('00000')
us_share = {k: us_g[k] / us_tot for k in GKEYS}
log('US sector shares from CAGDP2 %: ' + ', '.join(f'{k} {100 * us_share[k]:.2f}' for k in GKEYS))

us_pc = i1.get('00000', 3, Y)
hdr = ['bea_fips', 'usps', 'name', 'year', 'population', 'personal_income_kusd', 'pc_income_usd', 'pc_income_rel_us',
       'gdp_cur_kusd', 'gdp_real_kusd2017', 'gdp_pc_usd', 'real_growth_1y_pct', 'real_growth_5y_cagr_pct',
       'pop_growth_5y_pct', 'transfers_share_of_income_pct', 'farm_income_share_pct', 'pc_transfers_usd',
       'net_residence_adjustment_share_pct'] + ['share_' + k for k in GKEYS] + \
      ['sector_status', 'sector_derived', 'top_sector', 'top_sector_certain', 'specialisation_sector', 'private_goods_share']
rows = []
stat = {'complete': 0, 'derived': 0, 'partial': 0}
certain = 0
for f in ACTIVE:
    pop, pi = i1.get(f, 2, Y), i1.get(f, 1, Y)
    cur, real = g1.get(f, 3, Y), g1.get(f, 1, Y)
    r1, r5 = g1.get(f, 1, Yi - 1), g1.get(f, 1, Yi - 5)
    p5 = i1.get(f, 2, Yi - 5)
    tr, farm, adj = i4.get(f, 47, Y), i4.get(f, 12, Y), i4.get(f, 42, Y)
    g, tot, filled, miss = groups(f)
    status = 'partial' if miss else ('derived' if filled else 'complete')
    filled = '+'.join(filled)
    stat[status] += 1
    shares = {k: (None if g[k] is None or not tot else g[k] / tot) for k in GKEYS}
    known = {k: s for k, s in shares.items() if s is not None}
    top = max(known, key=known.get) if known else ''
    unknown_rest = 1.0 - sum(known.values()) if known else 1.0
    top_certain = bool(known) and (not miss or known[top] >= unknown_rest)
    certain += top_certain
    lq = {k: s / us_share[k] for k, s in known.items()}
    spec = max(lq, key=lq.get) if lq else ''
    goods = v2(f, 91)
    rows.append([f, STATE_FIPS[f[:2]], clean(i1.names[f]).rsplit(',', 1)[0], Y, fmt(pop, 0), fmt(pi, 0), fmt(i1.get(f, 3, Y), 0),
                 fmt(None if i1.get(f, 3, Y) is None else i1.get(f, 3, Y) / us_pc, 3), fmt(cur, 0), fmt(real, 0),
                 fmt(None if cur is None or not pop else 1000.0 * cur / pop, 0),
                 fmt(None if real is None or not r1 else 100 * (real / r1 - 1), 2),
                 fmt(None if real is None or not r5 else 100 * ((real / r5) ** 0.2 - 1), 2),
                 fmt(None if not p5 else 100 * (pop / p5 - 1), 2),
                 fmt(None if tr is None or not pi else 100 * tr / pi, 1), fmt(None if farm is None or not pi else 100 * farm / pi, 2),
                 fmt(i30.get(f, 130, Y), 0), fmt(None if adj is None or not pi else 100 * adj / pi, 1)] +
                [fmt(None if shares[k] is None else 100 * shares[k], 2) for k in GKEYS] +
                [status, filled, top, int(top_certain), spec, fmt(None if goods is None or not tot else 100 * goods / tot, 2)])
n = write_csv(os.path.join(OUT, 'county_profile_latest.csv'), hdr, rows)
log(f'county_profile_latest.csv rows {n}; sector groups: {stat}; top sector certain for {certain} areas')

# ---------------------------------------------------------------- history
rows = []
for f in sorted(f for f in i1.geos() if is_county(f)):
    for y in i1.periods:
        pop = i1.get(f, 2, y)
        cur, real = g1.get(f, 3, y), g1.get(f, 1, y)
        if pop is None and cur is None:
            continue
        rows.append([f, y, fmt(pop, 0), fmt(i1.get(f, 1, y), 0), fmt(i1.get(f, 3, y), 0), fmt(cur, 0), fmt(real, 0)])
n = write_csv(os.path.join(OUT, 'county_history.csv'),
              ['bea_fips', 'year', 'population', 'personal_income_kusd', 'pc_income_usd', 'gdp_cur_kusd', 'gdp_real_kusd2017'], rows)
log(f'county_history.csv rows {n} (all BEA areas incl. discontinued codes, {i1.periods[0]}..{Y})')

# ---------------------------------------------------------------- BEA employment 2022 (discontinued)
EL = [('total_jobs', 10), ('wage_salary_jobs', 20), ('proprietors_jobs', 40), ('farm', 70), ('forestry_fishing', 100),
      ('mining', 200), ('utilities', 300), ('construction', 400), ('manufacturing', 500), ('wholesale', 600),
      ('retail', 700), ('transport_warehousing', 800), ('information', 900), ('finance_insurance', 1000),
      ('real_estate', 1100), ('prof_sci_tech', 1200), ('management', 1300), ('admin_waste', 1400), ('education', 1500),
      ('health_social', 1600), ('arts_recreation', 1700), ('accommodation_food', 1800), ('other_services', 1900),
      ('government', 2000), ('federal_civilian', 2001), ('military', 2002), ('state_government', 2011),
      ('local_government', 2012)]
EY = emp.periods[-1]
rows = []
for f in sorted(f for f in emp.geos() if is_county(f) and emp.get(f, 10, EY) is not None):
    rows.append([f, STATE_FIPS[f[:2]], clean(emp.names[f]).rsplit(',', 1)[0], EY] + [fmt(emp.get(f, ln, EY), 0) for _, ln in EL])
n = write_csv(os.path.join(OUT, 'county_employment_2022.csv'), ['bea_fips', 'usps', 'name', 'year'] + [k for k, _ in EL], rows)
sup = sum(1 for r in rows for x in r[4:] if x == '')
log(f'county_employment_2022.csv rows {n}; suppressed (D) cells {sup} of {n * len(EL)}')

# ---------------------------------------------------------------- sanity checks
def csum(t, line, y, areas):
    return sum(t.get(f, line, y) or 0 for f in areas)


log(f'CHECK population {Y}: US {i1.get("00000", 2, Y):.0f}; sum of county areas {csum(i1, 2, Y, ACTIVE):.0f}')
log(f'CHECK personal income {Y} ($K): US {i1.get("00000", 1, Y):.0f}; sum of county areas {csum(i1, 1, Y, ACTIVE):.0f}')
gd = [f for f in g1.geos() if is_county(f) and g1.get(f, 3, Y) is not None]
log(f'CHECK GDP {Y} ($K): US line {g1.get("00000", 3, Y):.0f}; sum of {len(gd)} county areas {csum(g1, 3, Y, gd):.0f}; '
    f'sum of state rows {sum(g1.get(f, 3, Y) for f in g1.geos() if f.endswith("000") and f[:2] in STATE_FIPS):.0f}')
for st in ('06', '48', '09', '51', '02'):
    cs = [f for f in gd if f[:2] == st]
    log(f'CHECK state {STATE_FIPS[st]}: state GDP {g1.get(st + "000", 3, Y):.0f} $K vs sum of {len(cs)} county areas {csum(g1, 3, Y, cs):.0f}')
big = sorted(gd, key=lambda f: -g1.get(f, 3, Y))[:5]
log('TOP5 county GDP: ' + '; '.join(f'{clean(g1.names[f])} {g1.get(f, 3, Y) / 1e6:.1f} bn' for f in big))
with open(os.path.join(OUT, '_checks_county.txt'), 'w', encoding='utf-8') as fh:
    fh.write('\n'.join(checks) + '\n')
