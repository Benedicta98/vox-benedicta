"""Builds the staged tables from the block assignments.
usage: python3 -I build.py <faces_blocks.csv> <facts.json> <blocks_dir> <asg_dir> <raw_hist_dir> <out_dir>"""
import sys, os, csv, json, zipfile
import numpy as np
faces, factsf, bd, ad, raw, out = sys.argv[1:7]
F = list(csv.reader(open(faces)))[1:]; NF = len(F); facts = json.load(open(factsf)); ST = facts['st']
fpop = np.array([int(r[5]) for r in F]); ISL = ('AS', 'GU', 'MP', 'VI'); AP = {107: '1990', 111: '2000', 115: '2010', 117: '2010', 119: '2020'}
L = {s['fips']: s for s in ST}; act = [s for s in ST if s['usps'] not in ISL]
B = {s['fips']: np.load(os.path.join(bd, s['fips'] + '.npz')) for s in act}; B = {f: {k: z[k] for k in z.files} for f, z in B.items()}
def asg(S, f, k='cd'):
    p = os.path.join(ad, S, f + '.npz'); return np.load(p)[k] if os.path.exists(p) else None
SRC = {107: 'sf1geo2000', 111: 'tl2010_cd111', 115: 'tl2016_cd115', 117: 'tl2020_cd116', 119: 'tl2025_cd119'}
def primary(c, s):
    """(district per block, how per block 0 direct / 1 nearest or fallback, source, grade, flag)"""
    f, u = s['fips'], s['usps']
    if c == 107:
        a = asg('br106', f).copy(); m = a < 0; a[m] = asg('pv107', f)[m]; return a, m, SRC[c], 'o', ('header_field_cd106_equals_107_lines' if u == 'NC' else '')
    if c == 117 and u == 'NC': return asg('lw117', f), asg('lw117', f, 'how') > 0, 'lewis_nc117', 'c', 'redrawn_for_2020'
    S = {111: 'tl111', 115: 'tl115', 117: 'tl116', 119: 'tl119'}[c]; return asg(S, f), asg(S, f, 'how') > 0, SRC[c], 'o', ''
summ = {}; PR = {}
for c in (107, 111, 115, 117):
    rows = []; drow = []; per = {}; tot_split = 0; mr = (0, None); restpop = 0; zero = 0; dropped = 0; unm = [0, 0]; errs = []
    seats = {(ST[x['st']]['usps'], x['n']) for x in facts['seats'][str(c)] if x['ch'] == 'H'}; have = set(); dev = {}
    for s in act:
        f, u, i = s['fips'], s['usps'], s['i']; b = B[f]; cd, how, src, gr, fl = primary(c, s); PR[c, f] = cd
        assert (cd >= 0).all(); unm[0] += int(how.sum()); unm[1] += int(b['pop'][how].sum())
        ds = np.unique(cd); per[u] = len(ds); ix = {d: j for j, d in enumerate(ds)}; col = np.array([ix[d] for d in cd])
        fs = np.unique(b['face']); g = np.searchsorted(fs, b['face']); K = len(ds)
        P, A, N = (np.bincount(g * K + col, w, len(fs) * K).reshape(-1, K) for w in (b['pop'].astype(float), b['land'].astype(float), np.ones(len(cd))))
        W_ = b['water'].astype(float); A2 = np.bincount(g * K + col, W_, len(fs) * K).reshape(-1, K)
        HD = np.bincount(g, ~how, len(fs)); rec = np.zeros(K); nf = np.zeros(K, int)
        for j, fc in enumerate(fs):
            v, flag = P[j], []
            if v.sum() == 0:
                zero += 1; v, flag = (A[j], ['zero_pop_land']) if A[j].sum() else (A2[j], ['zero_pop_water']) if A2[j].sum() else (N[j], ['zero_pop_blocks'])
            sh = v / v.sum(); o = np.lexsort((ds, -sh)); d1 = ds[o[0]]; f2 = round(float(sh[o[1]]), 4) if K > 1 else 0; rest = float(sh[o[2:]].sum()) if K > 2 else 0
            p = int(fpop[fc])
            if K > 1 and 0 < sh[o[1]] and f2 == 0: dropped += p * float(sh[o[1]])
            d2 = ds[o[1]] if f2 > 0 else ''; rest = round(rest, 4)
            if HD[j] == 0: flag.append('no_direct_match')
            rows.append([fc, i, u, d1, d2, f'{f2:.4f}' if f2 > 0 else '', p, f'{rest:.4f}' if rest > 0 else '0', ';'.join(flag)])
            if p:
                if f2 > 0: tot_split += p
                restpop += p * rest
                if rest > mr[0]: mr = (rest, int(fc), p)
            rec[o[0]] += p * (1 - f2); nf[o[0]] += 1
            if f2 > 0: rec[o[1]] += p * f2; nf[o[1]] += 1
        dp = np.bincount(col, b['pop'], K); mean = dp.mean()
        for j, d in enumerate(ds):
            have.add((u, int(d))); dvs = round(100 * (dp[j] / mean - 1), 2); errs.append((abs(rec[j] - dp[j]), f'{u}-{d}', int(round(rec[j] - dp[j])), int(dp[j])))
            drow.append([i, u, int(d), int(dp[j]), int(nf[j]), src, gr, fl, dvs if K > 1 else ''])
        if K > 1: dev[u] = [round(100 * (dp.min() / mean - 1), 1), round(100 * (dp.max() / mean - 1), 1)]
    for s in ST:
        if s['usps'] in ISL and (s['usps'], 0) in seats:
            have.add((s['usps'], 0)); drow.append([s['i'], s['usps'], 0, s['pop20'], '', 'pack_seat_list', 'd', 'delegate;island_pieces_no_faces', ''])
    for r in drow:
        if r[1] in ('DC', 'PR'): r[7] = 'delegate'
    rows.sort(key=lambda r: r[0]); assert [r[0] for r in rows] == list(range(NF)); assert [r[6] for r in rows] == fpop.tolist()
    with open(os.path.join(out, f'cd{c}_faces.csv'), 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n'); w.writerow('face,st,usps,d1,d2,f2,pop20,rest,flag'.split(',')); w.writerows(rows)
    with open(os.path.join(out, f'cd{c}_districts.csv'), 'w', newline='') as fh:
        w = csv.writer(fh, lineterminator='\n'); w.writerow('st,usps,number,pop20,faces,source,grade,flag,dev20_pct'.split(',')); w.writerows(sorted(drow, key=lambda r: (r[0], r[2])))
    ap = {ST[j]['usps']: n for j, n in enumerate(facts['apport'][AP[c]]) if n > 0}; mine = {u: n for u, n in per.items() if u not in ('DC', 'PR')}
    errs.sort(reverse=True)
    summ[str(c)] = dict(districts_total=sum(mine.values()), delegates=sorted(r[1] for r in drow if 'delegate' in r[7]), districts_per_state=mine, apportionment_census=AP[c], apportionment_match=mine == ap,
        split_face_pop=tot_split, split_face_pop_share=round(tot_split / int(fpop.sum()), 5), split_faces=sum(1 for r in rows if r[4] != '' and r[6]), rest_pop=round(restpop), rest_pop_share=round(restpop / int(fpop.sum()), 7), largest_rest=dict(share=mr[0], face=mr[1], face_pop=mr[2] if len(mr) > 2 else 0),
        second_share_rounded_away_pop=round(dropped), zero_pop_faces=zero, blocks_without_direct_match=unm[0], pop_without_direct_match=unm[1],
        face_model_vs_blocks_worst=[dict(district=e[1], diff=e[2], pop=e[3]) for e in errs[:5]], deviation_pct_min_max=dev,
        seat_check=dict(members_without_district=sorted(map(list, seats - have)), districts_without_member=sorted(map(list, have - seats)), members=len([1 for x in facts['seats'][str(c)] if x['ch'] == 'H'])))
# cross-check (b): Census lists of congressional districts by county (all pairs with any land/water, no population shares)
def pairs(p):
    q = set()
    for l in open(p, encoding='utf-8-sig'):
        r = l.strip().split(',')
        if len(r) == 3 and r[0].isdigit(): q.add((r[0] + r[1], 0 if r[2] in ('00', '98') else int(r[2])))
    return q
def cshare(f, cd): # county -> district -> pop share
    b = B[f]; k = b['geoid'].astype('U5'); u, g = np.unique(k, return_inverse=True); M = np.bincount(g * 100 + cd, b['pop'], len(u) * 100).reshape(-1, 100); return u, M
REN = {'46113': ('46102',), '02270': ('02158',), '51515': ('51019',), '02261': ('02063', '02066')}
for c, fn, alt in ((115, 'cdsld16', ['br115', 'lw115']), (117, 'cdsld18', ['br116', 'lw117'])):
    q = {(a2, d) for a, d in pairs(os.path.join(raw, fn, 'natl_cocd_delim.txt')) for a2 in REN.get(a, (a,))}; mine = {}; r = {}
    for s in act:
        u, M = cshare(s['fips'], PR[c, s['fips']]); b = B[s['fips']]; k = b['geoid'].astype('U5')
        for x, d in set(zip(k.tolist(), PR[c, s['fips']].tolist())): mine[x, d] = int(M[list(u).index(x), d])
    skip = {'02', '10', '11', '30', '38', '46', '50', '56', '72'} | ({'37'} if c == 117 else set());  # the Census list has no at-large states; its 2018 edition has the earlier North Carolina lines
    q = {p for p in q if p[0][:2] not in skip and p[0][:2] not in ('60', '66', '69', '78')}; m = {p: v for p, v in mine.items() if p[0][:2] not in skip}
    r['county_pairs_census_list'] = len(q); r['county_pairs_mine'] = len(m); r['in_list_not_mine'] = sorted(q - set(m)); r['mine_not_in_list'] = sorted((a, d, m[a, d]) for a, d in set(m) - q); r['mine_not_in_list_pop'] = sum(x[2] for x in r['mine_not_in_list'])
    for a in alt:
        W = T = 0; big = []
        for s in act:
            cd = asg(a, s['fips'])
            if cd is None or (a == 'br116' and s['usps'] == 'NC'): continue
            ok = cd >= 0; u, M = cshare(s['fips'], PR[c, s['fips']]); _, Q = cshare(s['fips'], np.where(ok, cd, PR[c, s['fips']])); t = M.sum(1); e = np.abs(M - Q).sum(1) / 2; W += e.sum(); T += t.sum()
            big += [(round(100 * e[j] / t[j], 3), u[j], int(e[j])) for j in range(len(u)) if t[j]]
        big.sort(reverse=True); r['vs_' + a] = dict(pop=int(T), moved_pop=int(W), moved_share_pct=round(100 * W / T, 4), counties=len(big), counties_over_1pct=sum(x[0] > 1 for x in big), worst=big[:6])
    summ[str(c)]['county_check'] = r
json.dump(summ, open(os.path.join(out, 'summary.json'), 'w'), indent=1, default=lambda o: o.item() if hasattr(o, 'item') else str(o)); open(os.path.join(out, 'summary.json'), 'a').write('\n')
with open(os.path.join(out, 'labels.csv'), 'w', newline='') as fh:
    w = csv.writer(fh, lineterminator='\n'); w.writerow('congress,st,usps,number,label,geoid,kind'.split(','))
    for c in (107, 111, 115, 117):
        for r in csv.DictReader(open(os.path.join(out, f'cd{c}_districts.csv'))):
            n = int(r['number']); dl = 'delegate' in r['flag']; w.writerow([c, r['st'], r['usps'], n, f"{r['usps']}-{n:02d}" if n else r['usps'] + '-AL', ST[int(r['st'])]['fips'] + ('98' if dl else f'{n:02d}'), 'delegate' if dl else 'at_large' if n == 0 else 'district'])
for c in summ: print(c, json.dumps({k: v for k, v in summ[c].items() if k not in ('districts_per_state', 'deviation_pct_min_max')}, default=str)[:3500])
