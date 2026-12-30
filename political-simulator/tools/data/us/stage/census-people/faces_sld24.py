#!/usr/bin/env python3
"""Sub-faces for the states whose state legislative districts were redrawn between the 2024 plans and the 2026 plans.

The ACS 2020-2024 tabulates the 2024 state legislative districts; the data pack uses the 2026 districts. For a state where the
two plans differ, the `units` builder needs to know where the OLD districts lie, so that their published ACS counts can be used
as margins when the profiles of the NEW districts are estimated. This script compares the 2024 and 2026 block equivalency files
of every state, and for each state with at least one differing block it splits the faces of stage/faces_blocks.csv by the 2024
upper and lower district of their blocks:

  one output row = one distinct (face, SLDU 2024, SLDL 2024) combination of 2020 tabulation blocks, with the same 2020 Census
  counts as faces_pl2020.csv (P2 total, Hispanic, not Hispanic one race alone: White, Black, AIAN, Asian; P3 total 18+; H1 occupied units).

Usage: python3 -I faces_sld24.py <pl_dir> <bef_split_dir> <sldu24.zip> <sldl24.zip> <faces_blocks.csv> <out_csv>
  <pl_dir>           .../raw/census-people/dec2020/pl      (xx2020.pl.zip, read in place)
  <bef_split_dir>    2026 block equivalency files split by state ("<kind>_<SS>.txt": blockGEOID,district; kinds cd120, sldu26, sldl26, cd119)
  <sldu24.zip>, <sldl24.zip>  2024 block equivalency files (NationalSLDU24.txt / NationalSLDL24.txt are read in place)
  <faces_blocks.csv> the shared face table (face index = row index)

Standard library only. Connecticut (whose county key needs the GRF-C) must not be among the changed states; the script stops if it is.
"""
import csv, io, os, sys, zipfile

pl_dir, bef_dir, zu, zl, faces_csv, out = sys.argv[1:7]
KINDS = ['cd120', 'sldu26', 'sldl26', 'cd119']
FIELDS = ['pop2020', 'hispanic', 'nh_white', 'nh_black', 'nh_aian', 'nh_asian', 'vap', 'occupied_units']
SEG1 = (76, 77, 80, 81, 82, 83)     # P0020001, P0020002, P0020005..P0020008
SEG2 = (5, 150)                     # P0030001 and H0010002


def split_file(kind, st):
    d = {}
    fn = os.path.join(bef_dir, '%s_%s.txt' % (kind, st))
    if os.path.exists(fn):
        with open(fn) as f:
            for line in f:
                g, c = line.rstrip('\n').split(','); d[g] = c
    return d


def national(zip_path, member):
    """(block GEOID, district) pairs of a national 2024 block equivalency file, read in place."""
    with zipfile.ZipFile(zip_path) as z, z.open(member) as fh:
        head = fh.readline().decode('ascii').strip().split(',')
        assert head[0] == 'GEOID' and len(head) == 2, head
        for line in io.TextIOWrapper(fh, encoding='ascii', newline=''):
            g, c = line.rstrip('\r\n').split(',')
            yield g, c


def old_plan(zip_path, member, kind26):
    """block -> 2024 district for every state whose 2024 file differs from the 2026 split file; plus a per-state summary.
    The rows of one state are not always contiguous in the national file, so the comparison keeps running totals per state."""
    rows, diff, size26 = {}, {}, {}
    cur, d26 = None, {}
    for g, c in national(zip_path, member):
        st = g[:2]
        if st != cur:
            cur, d26 = st, split_file(kind26, st)
            size26[st] = len(d26)
        assert g in d26, ('block of the 2024 file missing from the 2026 file', kind26, g)
        rows[st] = rows.get(st, 0) + 1
        if d26[g] != c:
            diff[st] = diff.get(st, 0) + 1
    have26 = {f[len(kind26) + 1:-4] for f in os.listdir(bef_dir) if f.startswith(kind26 + '_')}
    assert have26 == set(rows), ('states with a 2026 file but no 2024 rows, or the reverse', kind26, sorted(have26 ^ set(rows)))
    for st, n in rows.items():
        assert n == size26[st], ('the 2024 and 2026 files do not list the same number of blocks', kind26, st, n, size26[st])
    keep = {st: {} for st in diff}
    if keep:
        for g, c in national(zip_path, member):
            d = keep.get(g[:2])
            if d is not None:
                d[g] = c
        for st, d in keep.items():
            assert len(d) == rows[st], ('duplicate blocks in the 2024 file', kind26, st)
    return keep, {st: (rows[st], diff.get(st, 0)) for st in rows}


old_u, sum_u = old_plan(zu, 'NationalSLDU24.txt', 'sldu26')
old_l, sum_l = old_plan(zl, 'NationalSLDL24.txt', 'sldl26')
changed = sorted(set(old_u) | set(old_l))
print('states compared: upper', len(sum_u), 'lower', len(sum_l))
for st in changed:
    print('changed', st, 'upper blocks differing:', sum_u.get(st, (0, 0))[1], 'of', sum_u.get(st, (0, 0))[0],
          '| lower blocks differing:', sum_l.get(st, (0, 0))[1], 'of', sum_l.get(st, (0, 0))[0])
assert '09' not in changed, 'Connecticut changed: the county key would need the GRF-C'

face_ix, face_pop = {}, []
with open(faces_csv, newline='') as f:
    for i, r in enumerate(csv.DictReader(f)):
        face_ix[(r['county'], r['cd120'], r['sldu'], r['sldl'], r['cd119'])] = i
        face_pop.append(int(r['pop2020']))

agg = {}
for zn in sorted(os.listdir(pl_dir)):
    if not zn.endswith('2020.pl.zip'):
        continue
    ab = zn[:2]
    z = zipfile.ZipFile(os.path.join(pl_dir, zn))
    with z.open('%sgeo2020.pl' % ab) as fh:
        st = fh.readline().split(b'|', 14)[12].decode('ascii')       # STATE (FIPS) of the first record
    if st not in changed:
        continue
    blocks = {}                                    # LOGRECNO (bytes) -> (block GEOID, POP100)
    with z.open('%sgeo2020.pl' % ab) as fh:
        for line in io.BufferedReader(fh, 1 << 20):
            p = line.split(b'|', 91)
            if p[2] == b'750':
                blocks[p[7]] = (p[9].decode('ascii'), int(p[90]))
    assert next(iter(blocks.values()))[0][:2] == st
    bef = {k: split_file(k, st) for k in KINDS}
    # a state whose plan did not change in one chamber keeps its 2026 codes there
    ou, ol = old_u.get(st, bef['sldu26']), old_l.get(st, bef['sldl26'])
    rec, geo_pop = {}, 0
    for r, (g, pop) in blocks.items():
        face = face_ix[(g[:5],) + tuple(bef[k].get(g, '') for k in KINDS)]
        key = (face, ou.get(g, ''), ol.get(g, ''))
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

keys = sorted(agg)
by_face = {}
for k in keys:
    by_face[k[0]] = by_face.get(k[0], 0) + agg[k][0]
for face, pop in by_face.items():
    assert pop == face_pop[face], ('sub-faces do not add up to the face', face, pop, face_pop[face])
names = {i: k for k, i in face_ix.items()}
with open(out, 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['face', 'county', 'cd120', 'sldu', 'sldl', 'cd119', 'sldu24', 'sldl24'] + FIELDS)
    for k in keys:
        w.writerow([k[0]] + list(names[k[0]]) + [k[1], k[2]] + agg[k])
tot = [sum(agg[k][i] for k in keys) for i in range(len(FIELDS))]
print('sub-faces', len(keys), 'of', len(by_face), 'faces in', len(changed), 'states', dict(zip(FIELDS, tot)))
