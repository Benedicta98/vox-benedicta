"""States whose district assignment differs between two consecutive Congresses (107th-119th), and the full long table of face parts.
usage: python3 -I changes.py <faces_blocks.csv> <spine.json> <blocks_dir> <asg_dir> <out_dir>"""
import sys, os, csv, json
import numpy as np
faces, spine, bd, ad, out = sys.argv[1:6]
S = json.load(open(spine))['st']; act = [(i, s) for i, s in enumerate(S) if s['usps'] not in ('AS', 'GU', 'MP', 'VI', 'PR', 'DC')]
al = [(i, s) for i, s in enumerate(S) if s['usps'] not in ('AS', 'GU', 'MP', 'VI')]
def g(k, f): p = os.path.join(ad, k, f + '.npz'); return np.load(p)['cd'] if os.path.exists(p) else None
pop = {s['fips']: np.load(os.path.join(bd, s['fips'] + '.npz'))['pop'] for _, s in al}
# (from, to, line set A, line set B, smallest share counted as a change in %): generalised files (pv) carry up to 0.5 % line noise, full-resolution pairs up to 0.05 %
PAIRS = [(107, 108, 'br106', 'tl108', .5), (108, 109, 'pv108', 'pv109', .5), (109, 110, 'pv109', 'pv110', .5), (110, 111, 'pv110', 'tl111', .5), (111, 112, 'tl111', 'tl112', .05), (112, 113, 'tl112', 'tl113', .05), (113, 114, 'tl113', 'tl114', .05),
    (114, 115, 'tl114', 'tl115', .05), (115, 116, 'tl115', 'tl116', .05), (116, 117, 'tl116', '117', .05), (117, 118, '117', 'tl118', .05), (118, 119, 'tl118', 'tl119', .05)]
BEF = {(114, 115): ('FL', 'MN', 'NC', 'VA'), (115, 116): ('CO', 'MN', 'PA'), (118, 119): ('AL', 'GA', 'LA', 'NC', 'NY')}
rows = []; near = []
for a, b, A, Q, th in PAIRS:
    for i, s in act:
        f, u = s['fips'], s['usps']; k = lambda x: ('lw117' if u == 'NC' else 'tl116') if x == '117' else x
        x, y = g(k(A), f), g(k(Q), f); ok = (x >= 0) & (y >= 0); d = 100 * float(pop[f][ok & (x != y)].sum() / pop[f].sum()); n1, n2 = len(set(x[ok])), len(set(y[ok]))
        bef = u in BEF.get((a, b), ()); ch = d >= th or n1 != n2
        if ch or bef: rows.append([a, b, i, u, 'y' if ch else 'minor', n1, n2, f'{d:.3f}', k(A) + ':' + k(Q), 'y' if bef else ('n' if (a, b) in BEF else ''), 'd'])
        elif d >= .03: near.append((a, b, u, round(d, 3)))
with open(os.path.join(out, 'lines_changed.csv'), 'w', newline='') as fh:
    w = csv.writer(fh, lineterminator='\n'); w.writerow('from_congress,to_congress,st,usps,changed,districts_from,districts_to,pop20_share_reassigned_pct,compared_sets,census_bef_lists_state,grade'.split(',')); w.writerows(rows)
for a, b, *_ in PAIRS: print(a, b, 'changed', sum(r[:2] == [a, b] and r[4] == 'y' for r in rows), ' '.join(f'{r[3]}:{r[7]}' for r in rows if r[:2] == [a, b] and (a, b) not in ((107, 108), (112, 113), (117, 118))), '| least', sorted((float(r[7]), r[3]) for r in rows if r[:2] == [a, b])[:5], 'unchanged>=.03', [n[2:] for n in near if n[:2] == (a, b)])
# all parts of every split face, exact counts (no rounding, nothing dropped)
for c in (107, 111, 115, 117):
    R = []
    for i, s in al:
        f, u = s['fips'], s['usps']; b = np.load(os.path.join(bd, f + '.npz')); cd = g({107: 'br106', 111: 'tl111', 115: 'tl115', 117: 'lw117' if u == 'NC' else 'tl116'}[c], f)
        if c == 107: cd = np.where(cd < 0, g('pv107', f), cd)
        k = b['face'].astype(np.int64) * 100 + cd; v, inv = np.unique(k, return_inverse=True); P = np.bincount(inv, b['pop']); N = np.bincount(inv); L = np.bincount(inv, b['land'].astype(float))
        n = {}
        for q in v: n[q // 100] = n.get(q // 100, 0) + 1
        R += [[int(q // 100), i, u, int(q % 100), int(p), int(m), int(l)] for q, p, m, l in zip(v, P, N, L) if n[q // 100] > 1]
    R.sort()
    with open(os.path.join(out, f'cd{c}_parts.csv'), 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n'); w.writerow('face,st,usps,number,pop20,blocks,land_m2'.split(',')); w.writerows(R)
    print(c, 'parts', len(R))
