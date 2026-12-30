"""Shared helpers for the BEA regional CSV files (apps.bea.gov/regional/zip/*.zip).

File layout (all tables): header
  GeoFIPS,GeoName,Region,TableName,LineCode,IndustryClassification,Description,Unit,<year or year:Qn>...
followed by 3-4 trailer lines (note, table title, "Last updated: ...", publisher).
GeoFIPS is quoted with a leading blank (' "06000"'). County files are Latin-1 (names such as Dona Ana).
Markers: (NA) not available, (D) suppressed, (NM) not meaningful, (L) below 50 000 dollars -> 0.
"""
import csv
import io

STATE_FIPS = {
    '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC',
    '12': 'FL', '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY',
    '22': 'LA', '23': 'ME', '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT',
    '31': 'NE', '32': 'NV', '33': 'NH', '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND', '39': 'OH',
    '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI', '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
    '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI', '56': 'WY',
}
BEA_REGION = {'1': 'New England', '2': 'Mideast', '3': 'Great Lakes', '4': 'Plains', '5': 'Southeast',
              '6': 'Southwest', '7': 'Rocky Mountain', '8': 'Far West'}


def num(v):
    v = v.strip()
    if v == '(L)':
        return 0.0
    try:
        return float(v)
    except ValueError:
        return None


class Table:
    """rows[(fips, line)] -> {period: value}; also names, regions, periods, last_updated."""

    def __init__(self, path):
        text = open(path, 'rb').read().decode('latin-1')
        rd = list(csv.reader(io.StringIO(text)))
        self.header = rd[0]
        self.periods = [p.strip() for p in rd[0][8:]]
        self.rows, self.names, self.regions, self.lines, self.raw = {}, {}, {}, {}, {}
        self.trailer = []
        n = len(rd[0])
        for r in rd[1:]:
            if len(r) != n:
                if r and r[0].strip():
                    self.trailer.append(r[0].strip())
                continue
            fips = r[0].strip().strip('"').strip()
            line = int(r[4])
            self.names[fips] = r[1].strip()
            self.regions[fips] = r[2].strip()
            self.lines[line] = (r[5].strip(), r[6].strip(), r[7].strip())
            self.rows[(fips, line)] = [num(v) for v in r[8:]]
            self.raw[(fips, line)] = [v.strip() for v in r[8:]]
        self.last_updated = next((t for t in self.trailer if t.startswith('Last updated')), '')

    def get(self, fips, line, period):
        row = self.rows.get((fips, line))
        if row is None:
            return None
        try:
            return row[self.periods.index(str(period))]
        except ValueError:
            return None

    def series(self, fips, line):
        row = self.rows.get((fips, line))
        return dict(zip(self.periods, row)) if row else {}

    def geos(self):
        return sorted(self.names)


def is_state(fips):
    return fips.endswith('000') and fips[:2] in STATE_FIPS


def fmt(v, nd=1):
    if v is None:
        return ''
    if nd == 0:
        return str(int(round(v)))
    s = f'{v:.{nd}f}'
    return s


def write_csv(path, header, rows):
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)
    return len(rows)
