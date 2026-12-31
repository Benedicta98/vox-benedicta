"""Block-code route: documented district code per 2010 block (block equivalency file) or per 2000 block (Census 2000 SF1 geographic header, field CD106),
carried to 2020 blocks with the Census block relationship files by shared land area (water area where a block has no land).
Set 108c is the control of the two-step 2000 -> 2010 -> 2020 chain: the 2000 blocks get the code of the full-resolution 108th polygons (TIGER 2010) at their internal point,
and the carried result is compared with those polygons at the 2020 internal points (compare.py tl108:br108c).
usage: python3 -I bridge.py <115|116|106|108c> <raw_hist_dir> <blocks_dir> <spine.json> <out_dir> [k/n]
Output <out_dir>/br<set>/<SS>.npz: cd (int16, block order, -1 = no code), top (share of the block's area in that district)"""
import sys, os, io, json, zipfile
import numpy as np
import pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import *
S, raw, bd, spine, out = sys.argv[1:6]; k, n = map(int, (sys.argv[6] if len(sys.argv) > 6 else '0/1').split('/'))
od = os.path.join(out, 'br' + S); os.makedirs(od, exist_ok=True)
sts = [s for s in json.load(open(spine))['st'] if s['usps'] not in ('AS', 'GU', 'MP', 'VI')]
num = lambda v: v.map(lambda c: -1 if c.strip() in ('', 'ZZ', '99') else 0 if c == '98' else int(c)).astype(np.int16)
def rel(path, sep, a, b):
    z = zipfile.ZipFile(path); nm = [x for x in z.namelist() if x.endswith('.txt')][0]
    c = [f'{x}_{y}' for y in (a, b) for x in ('STATE', 'COUNTY', 'TRACT', 'BLK')] + ['AREALAND_INT', 'AREAWATER_INT']
    d = pd.read_csv(z.open(nm), sep=sep, dtype=str, encoding='utf-8-sig', usecols=lambda x: x.strip() in c); d.columns = [x.strip() for x in d.columns]
    r = pd.DataFrame({'a': d[c[0]] + d[c[1]] + d[c[2]] + d[c[3]], 'b': d[c[4]] + d[c[5]] + d[c[6]] + d[c[7]]})
    # land decides; water counts only as a tie-breaker (1e-6)
    r['w'] = d['AREALAND_INT'].astype(float) + 1e-6 * d['AREAWATER_INT'].str.strip().astype(float) + 1e-9
    return r.dropna()
def carry(r, code):
    """r: a, b, w; code: DataFrame (a, cd, p) -> (b, cd, p) normalised per b"""
    m = r.merge(code, on='a'); m['w'] *= m['p']; m = m[m.cd >= 0]
    g = m.groupby(['b', 'cd'], sort=True)['w'].sum().reset_index(); g['p'] = g['w'] / g.groupby('b')['w'].transform('sum')
    return g.rename(columns={'b': 'a'})[['a', 'cd', 'p']]
bef = None
for st in sts[k::n]:
    f = st['fips']
    if S in ('106', '108c'):
        z = zipfile.ZipFile(os.path.join(raw, 'sf1geo2000', st['usps'].lower() + 'geo_uf1.zip')); rows = []
        with z.open(z.namelist()[0]) as fh:
            for l in io.TextIOWrapper(fh, encoding='latin-1'):
                if l[8:11] == '101': rows.append((l[29:34] + l[55:61] + l[62:66], l[136:138], float(l[319:329]) / 1e6, float(l[310:319]) / 1e6))
        c = pd.DataFrame(rows, columns=['a', 'c', 'x', 'y']).drop_duplicates('a'); c['cd'] = num(c['c']); c['p'] = 1.0; dup = len(rows) - len(c)
        if S == '108c':
            P = Points(c['x'].to_numpy(), c['y'].to_numpy()); D = {}; q = np.full(len(c), -1)
            for a, g in read_zip(os.path.join(raw, f'tl2010cd108/tl_2010_{f}_cd108.zip')):
                if a['CD108FP'].isdigit(): D.setdefault(int(a['CD108FP']), []).extend(g)
            for d in sorted(D): q[P.inside(edges(D[d]))] = d
            c['cd'] = np.where(q == 98, 0, q)
        code = carry(rel(os.path.join(raw, f'rel0010/TAB2000_TAB2010_ST_{f}_v2.zip'), ',', '2000', '2010'), c[['a', 'cd', 'p']])
    else:
        if bef is None:
            z = zipfile.ZipFile(os.path.join(raw, f'bef{S}/cd{S}.zip')); nm = [x for x in z.namelist() if x.startswith('National')][0]
            bef = pd.read_csv(z.open(nm), dtype=str); bef.columns = ['a', 'c']; bef['s'] = bef['a'].str[:2]
        code = bef[bef.s == f][['a', 'c']].copy(); dup = 0
        if not len(code): print(S, st['usps'], 'no codes'); continue
        code['cd'] = num(code['c']); code['p'] = 1.0; code = code[['a', 'cd', 'p']]
    r = carry(rel(os.path.join(raw, f'rel1020/TAB2010_TAB2020_ST{f}.zip'), '|', '2010', '2020'), code)
    r = r.sort_values(['a', 'p', 'cd'], ascending=[True, False, True], kind='stable').drop_duplicates('a').set_index('a')
    b = np.load(os.path.join(bd, f + '.npz')); r = r.reindex(b['geoid'].astype('U15'))
    cd = r['cd'].fillna(-1).to_numpy().astype(np.int16); top = r['p'].fillna(0).to_numpy()
    np.savez(os.path.join(od, f + '.npz'), cd=cd, top=top)
    p = b['pop']; print(S, st['usps'], 'codes', len(set(cd[cd >= 0])), 'dup', dup, 'nocode', int((cd < 0).sum()), 'pop', int(p[cd < 0].sum()), 'mixed_pop', int(p[(top < .99) & (cd >= 0)].sum()), flush=True)
