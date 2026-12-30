#!/usr/bin/env python3
"""2020 Census P.L. 94-171 block records aggregated to the faces of the US data pack.

A face is one distinct combination (county, CD120, SLDU 2026, SLDL 2026, CD119) of 2020 tabulation blocks - exactly the rows of
stage/faces_blocks.csv. For every face this script sums the 2020 Census counts that the `units` builder uses as starting weights
when it re-aggregates ACS profiles to districts redrawn after the ACS vintage:
  pop2020 (P2 total), hispanic, nh_white, nh_black, nh_aian, nh_asian (P2: Hispanic or Latino; not Hispanic, one race alone),
  vap (P3 total: population 18 years and over), occupied_units (H1 occupied housing units).

Usage: python3 -I faces_pl2020.py <pl_dir> <bef_split_dir> <grfc_ct.txt> <faces_blocks.csv> <out_csv>
  <pl_dir>          .../raw/census-people/dec2020/pl            (xx2020.pl.zip, read in place)
  <bef_split_dir>   block equivalency files split by state ("<kind>_<SS>.txt": blockGEOID,district; kinds cd120, sldu26, sldl26, cd119)
  <grfc_ct.txt>     GRF-C for Connecticut (2020 block -> planning region)
  <faces_blocks.csv> the shared face table; the output has the same rows in the same order and must reproduce its population

The face key is built exactly as in the shared face table (same inputs, same rules). Standard library only.
"""
import csv, io, os, sys, zipfile

pl_dir, bef_dir, grf_ct, faces_csv, out = sys.argv[1:6]
KINDS = ['cd120', 'sldu26', 'sldl26', 'cd119']
FIELDS = ['pop2020', 'hispanic', 'nh_white', 'nh_black', 'nh_aian', 'nh_asian', 'vap', 'occupied_units']
SEG1 = (76, 77, 80, 81, 82, 83)     # P0020001, P0020002, P0020005..P0020008 (after FILEID, STUSAB, CHARITER, CIFSN, LOGRECNO and 71 cells of P1)
SEG2 = (5, 150)                     # P0030001 and H0010002 (after 71 cells of P3 and 73 cells of P4, H0010001)

ct = {}
with open(grf_ct, encoding='utf-8-sig') as f:
    h = next(f).rstrip('\r\n').split('|'); ix = {k: i for i, k in enumerate(h)}
    for line in f:
        p = line.rstrip('\r\n').split('|')
        ct[p[ix['TABBLKST']] + p[ix['TABBLKCOU']] + p[ix['TABTRACTCE']] + p[ix['TABBLK']]] = p[ix['CURSTATE']] + p[ix['CURCOUNTY']]

agg = {}
for zn in sorted(os.listdir(pl_dir)):
    if not zn.endswith('2020.pl.zip'):
        continue
    ab = zn[:2]
    z = zipfile.ZipFile(os.path.join(pl_dir, zn))
    blocks = {}                                    # LOGRECNO (bytes) -> (block GEOID, POP100)
    with z.open('%sgeo2020.pl' % ab) as fh:
        for line in io.BufferedReader(fh, 1 << 20):
            p = line.split(b'|', 91)
            if p[2] == b'750':
                blocks[p[7]] = (p[9].decode('ascii'), int(p[90]))
    st = next(iter(blocks.values()))[0][:2]
    bef = {}
    for k in KINDS:
        fn = os.path.join(bef_dir, '%s_%s.txt' % (k, st)); d = {}
        if os.path.exists(fn):
            with open(fn) as f:
                for line in f:
                    g, c = line.rstrip('\n').split(','); d[g] = c
        bef[k] = d
    rec = {}                                       # LOGRECNO -> the face's running sums (only blocks with people)
    geo_pop = 0
    for r, (g, pop) in blocks.items():
        key = (ct[g] if st == '09' else g[:5],) + tuple(bef[k].get(g, '') for k in KINDS)
        a = agg.get(key)
        if a is None:
            a = agg[key] = [0] * len(FIELDS)
        if pop:
            rec[r] = a; geo_pop += pop
    seen = [0, 0]
    for si, (seg, idx, off) in enumerate((('00001', SEG1, 0), ('00002', SEG2, len(SEG1)))):
        with z.open('%s%s2020.pl' % (ab, seg)) as fh:
            for line in io.BufferedReader(fh, 1 << 20):
                a = rec.get(line[15:22])           # LOGRECNO sits at a fixed offset: PLST|XX|000|0N|NNNNNNN|
                if a is not None:
                    p = line.split(b'|')
                    assert p[4] == line[15:22]
                    for j, i in enumerate(idx):
                        a[off + j] += int(p[i])
                    seen[si] += 1
    assert seen[0] == len(rec) and seen[1] == len(rec), (ab, seen, len(rec))
    print(st, ab, len(blocks), 'blocks,', len(rec), 'with people,', geo_pop, flush=True)

rows = []
with open(faces_csv, newline='') as f:
    for r in csv.DictReader(f):
        key = (r['county'], r['cd120'], r['sldu'], r['sldl'], r['cd119'])
        a = agg.pop(key, None)
        assert a is not None, ('face missing from the block files', key)
        assert a[0] == int(r['pop2020']), ('face population differs', key, a[0], r['pop2020'])
        assert a[1] + a[2] + a[3] + a[4] + a[5] <= a[0] and a[6] <= a[0], ('inconsistent counts', key, a)
        rows.append(list(key) + a)
assert not agg, ('faces not in the shared table', list(agg)[:5])
with open(out, 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['county', 'cd120', 'sldu', 'sldl', 'cd119'] + FIELDS)
    w.writerows(rows)
tot = [sum(r[5 + i] for r in rows) for i in range(len(FIELDS))]
print('faces', len(rows), dict(zip(FIELDS, tot)))
