#!/usr/bin/env python3
"""Face table of the US data pack: every distinct combination (county, CD120, SLDU 2026, SLDL 2026, CD119) of 2020 tabulation blocks,
with exact 2020 Census population, block count and land area. Official inputs only (P.L. 94-171 geographic headers, block equivalency files, GRF-C for Connecticut).
usage: python3 -I faces.py <pl_dir> <bef_split_dir> <grfc_ct.txt> <out_csv>"""
import sys, os, zipfile, io, collections, csv
pl_dir, bef_dir, grf_ct, out = sys.argv[1:5]
KINDS = ['cd120', 'sldu26', 'sldl26', 'cd119']
ct = {}
with open(grf_ct, encoding='utf-8-sig') as f:
    h = next(f).rstrip('\r\n').split('|'); ix = {k: i for i, k in enumerate(h)}
    for line in f:
        p = line.rstrip('\r\n').split('|')
        ct[p[ix['TABBLKST']] + p[ix['TABBLKCOU']] + p[ix['TABTRACTCE']] + p[ix['TABBLK']]] = p[ix['CURSTATE']] + p[ix['CURCOUNTY']]
agg = collections.defaultdict(lambda: [0, 0, 0]); tot = 0; miss = collections.Counter()
for zn in sorted(os.listdir(pl_dir)):
    if not zn.endswith('2020.pl.zip'): continue
    z = zipfile.ZipFile(os.path.join(pl_dir, zn)); geo = [n for n in z.namelist() if 'geo2020' in n][0]
    blocks = {}
    with z.open(geo) as fh:
        for line in io.TextIOWrapper(fh, encoding='latin-1'):
            p = line.split('|')
            if p[2] != '750': continue
            blocks[p[9]] = (int(p[90]), int(p[84]))
    st = next(iter(blocks))[:2]
    bef = {}
    for k in KINDS:
        fn = os.path.join(bef_dir, f'{k}_{st}.txt'); d = {}
        if os.path.exists(fn):
            with open(fn) as f:
                for line in f:
                    g, c = line.rstrip('\n').split(','); d[g] = c
        bef[k] = d
    for g, (pop, land) in blocks.items():
        county = ct[g] if st == '09' else g[:5]
        key = [county]
        for k in KINDS:
            c = bef[k].get(g)
            if c is None: miss[k + ':' + st] += 1; c = ''
            key.append(c)
        a = agg[tuple(key)]; a[0] += pop; a[1] += 1; a[2] += land; tot += pop
    print(st, len(blocks), flush=True)
with open(out, 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['county', 'cd120', 'sldu', 'sldl', 'cd119', 'pop2020', 'blocks', 'aland_m2'])
    for k in sorted(agg): w.writerow(list(k) + agg[k])
print('faces', len(agg), 'pop', tot); print('missing', dict(miss))
