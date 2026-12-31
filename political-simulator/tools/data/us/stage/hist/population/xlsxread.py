"""Minimal stdlib reader for simple .xlsx tables (first sheet): rows(path) -> list of lists of str/number/None."""
import re, zipfile
import xml.etree.ElementTree as ET
N = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
def _col(ref):
    n = 0
    for ch in re.match(r'[A-Z]+', ref).group(0): n = n * 26 + ord(ch) - 64
    return n - 1
def rows(path, sheet='xl/worksheets/sheet1.xml'):
    z = zipfile.ZipFile(path)
    ss = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).iter(N + 'si'):
            ss.append(''.join(t.text or '' for t in si.iter(N + 't')))
    out = []
    for r in ET.fromstring(z.read(sheet)).iter(N + 'row'):
        row = []
        for c in r.iter(N + 'c'):
            i = _col(c.get('r'))
            while len(row) <= i: row.append(None)
            v = c.find(N + 'v')
            if c.get('t') == 's' and v is not None: row[i] = ss[int(v.text)]
            elif c.get('t') == 'inlineStr': row[i] = ''.join(t.text or '' for t in c.iter(N + 't'))
            elif c.get('t') == 'str': row[i] = v.text if v is not None else None
            elif v is not None:
                f = float(v.text); row[i] = int(f) if f == int(f) else f
        out.append(row)
    return out
